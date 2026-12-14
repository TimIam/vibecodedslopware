// /api/stream — Slop TV (the live streaming pages under /live/).
//
// Anyone:
//   GET  ?view=config                       how the pages sign in, and whether the media relay is on
//   GET  ?view=live                         who is live right now (CDN-cached for a few seconds)
//   GET  ?view=channel&handle=h             a channel and its current stream
//   GET  ?view=thumb&live=<id>              the stream's latest snapshot (JPEG)
//   GET  ?view=signal&id=<id>               a viewer collecting the broadcaster's answer (peer-to-peer)
//   POST {action:"watch", live_id, viewer, offer}        ask to watch (peer-to-peer)
//   POST {action:"sfu-watch", live_id, viewer}           ask to watch (through the relay)
//   POST {action:"sfu-answer", session, answer}
//   POST {action:"ping", live_id, viewer}                still watching; counts viewers
//   POST {action:"report", handle, reason}
// Signed in (Authorization: Bearer <Supabase access token>, confirmed email):
//   GET  ?view=me        GET ?view=admin (storefront owner/admin only)
//   POST {action:"channel-save", handle, display_name, bio}
//   POST {action:"key-rotate"}  → the new stream key, shown this once     POST {action:"key-revoke"}
//   POST {action:"admin-set", handle, approved?, banned?, end?}   (storefront owner/admin only)
// Broadcasting (Bearer <Supabase access token> OR Bearer <stream key>):
//   POST {action:"go-live", title, mode:"single"|"multi", monitors:[{label}], audio}
//   POST {action:"beat", live_id, thumb?}   heartbeat every few seconds; returns waiting viewer offers
//   POST {action:"answer", signal_id, answer}
//   POST {action:"sfu-publish", live_id, offer, tracks:[{mid, monitor, kind}]}
//   POST {action:"end"}
//
// The database (supabase/migrations/…_stream.sql) is reachable only with the server's secret key.
// This file decides who the caller is; nothing a browser sends is trusted to say so.
import { bearer as jwtBearer, supabaseBackend } from "../lib/storefront/auth.js";
import { userDb } from "../lib/storefront/db.js";
import {
  ApiError, cleanHandle, cleanMonitors, cleanSdp, cleanText, cleanThumb, hashKey, ipHash, isUuid, isViewerId,
  KEY_RE, newKey, p2pCap, rpcDb, sfuEnv, streamEnv,
} from "../lib/stream/core.js";
import { sfuClient } from "../lib/stream/sfu.js";

const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};
const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...extra } });

// Local development: PGlite and fixture accounts instead of Supabase. Never on Vercel, never for a
// request that is not to localhost, and only when asked for (STREAM_DEV=pglite).
function devMode(request, env = process.env) {
  if (env.STREAM_DEV !== "pglite" || env.VERCEL || env.VERCEL_ENV) return false;
  const host = new URL(request.url).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

async function backend(request) {
  if (devMode(request)) {
    // tools/ is never deployed; building the path at runtime keeps the bundler from following it.
    const mod = await import(new URL(["..", "tools", "stream", "dev-backend.mjs"].join("/"), import.meta.url).href);
    return mod.devBackend();
  }
  const cfg = streamEnv();
  if (!cfg) return null;
  const auth = supabaseBackend(cfg);
  return {
    mode: "supabase", cfg, call: rpcDb(cfg), getUser: auth.getUser, hashSecret: cfg.secret,
    sfu: sfuEnv() ? sfuClient(sfuEnv()) : null,
    open: process.env.STREAM_OPEN_SIGNUP === "1",
    // Moderators are the storefront dashboard's members; Postgres answers as that user.
    async roleOf(token) {
      try { const r = await userDb(cfg, token).rpc("member_role"); return r === "owner" || r === "admin" ? r : null; } catch { return null; }
    },
  };
}

function fail(err) {
  if (err instanceof ApiError) return json({ error: err.message }, err.status);
  if (err?.status && err?.name === "AuthError") return json({ error: err.message }, err.status);
  console.error("stream: request failed", err?.name, err?.message);
  return json({ error: "request failed" }, 500);
}

const clientIp = (request) => (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "local").split(",")[0].trim().slice(0, 64);

async function limit(be, request, name, max, secs) {
  const ok = await be.call("rate", { bucket: `${name}:${ipHash(be.hashSecret, clientIp(request))}`, limit: max, secs });
  if (!ok) throw new ApiError(429, "slow down a little");
}

// A browser on another site must not be able to drive this API with a visitor's connection.
function sameOrigin(request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (origin) return origin === new URL(request.url).origin;
  return !site || site === "same-origin" || site === "none";
}

async function account(be, request) {
  const token = jwtBearer(request);
  if (!token) throw new ApiError(401, "sign in required");
  const user = await be.getUser(token);
  if (!user?.id || user.is_anonymous || !(user.email_confirmed_at || user.phone_confirmed_at)) throw new ApiError(401, "sign in required");
  return { userId: user.id, token };
}

// A broadcaster proves who they are with their session or with their stream key.
async function broadcaster(be, request) {
  const m = (request.headers.get("authorization") || "").match(/^Bearer (\S{1,8192})$/);
  if (m && KEY_RE.test(m[1])) {
    const who = await be.call("key_auth", { key_hash: hashKey(m[1]) });
    if (!who?.user_id) {
      await limit(be, request, "keyfail", 10, 60);   // wrong keys are counted; right ones are not
      throw new ApiError(401, "that stream key is not valid");
    }
    return { userId: who.user_id };
  }
  return account(be, request);
}

async function moderator(be, request) {
  const who = await account(be, request);
  const role = await be.roleOf(who.token);
  if (!role) throw new ApiError(403, "not authorized");
  return who;
}

// ---------------------------------------------------------------------------------------------
export async function GET(request) {
  const url = new URL(request.url), view = url.searchParams.get("view");
  try {
    const be = await backend(request);
    if (view === "config") {
      if (!be) return json({ mode: "unconfigured" });
      const base = { relay: !!be.sfu, open: !!be.open };
      return json(be.mode === "dev" ? { mode: "dev", users: be.devUsers, ...base } : { mode: "supabase", supabaseUrl: be.cfg.url, publishableKey: be.cfg.publishable, ...base });
    }
    if (!be) return view === "live" ? json({ live: [], configured: false }) : json({ error: "not configured" }, 503);

    if (view === "live") {
      // The home page asks this on every load, so the CDN answers most of them.
      return json(await be.call("live_list"), 200, { "cache-control": "public, max-age=0, s-maxage=5, stale-while-revalidate=20" });
    }
    if (view === "channel") {
      const handle = String(url.searchParams.get("handle") || "").toLowerCase();
      if (!/^[a-z0-9_]{3,24}$/.test(handle)) throw new ApiError(404, "no such channel");
      const out = await be.call("channel_view", { handle });
      if (out.live?.transport === "p2p") out.live.cap = p2pCap();
      return json(out, 200, { "cache-control": "public, max-age=0, s-maxage=3, stale-while-revalidate=10" });
    }
    if (view === "thumb") {
      const id = url.searchParams.get("live");
      if (!isUuid(id)) throw new ApiError(404, "no snapshot");
      const { thumb } = await be.call("thumb", { live_id: id });
      const clean = cleanThumb(thumb);
      if (!clean) throw new ApiError(404, "no snapshot");
      return new Response(Buffer.from(clean, "base64"), { headers: { "content-type": "image/jpeg", "x-content-type-options": "nosniff", "cache-control": "public, max-age=0, s-maxage=15, stale-while-revalidate=30" } });
    }
    if (view === "signal") {
      const id = url.searchParams.get("id");
      if (!isUuid(id)) throw new ApiError(404, "expired");
      return json(await be.call("signal_get", { signal_id: id }));
    }
    if (view === "me") {
      const who = await account(be, request);
      const me = await be.call("me", { user_id: who.userId });
      return json({ ...me, moderator: !!(await be.roleOf(who.token)) });
    }
    if (view === "admin") {
      await moderator(be, request);
      return json(await be.call("admin_list"));
    }
    return json({ error: "unknown view" }, 400);
  } catch (err) { return fail(err); }
}

export async function POST(request) {
  try {
    const be = await backend(request);
    if (!be) return json({ error: "not configured" }, 503);
    if (!sameOrigin(request)) return json({ error: "not for other sites" }, 403);
    if (!/^application\/json(\s*;|$)/i.test(request.headers.get("content-type") || "")) return json({ error: "send application/json" }, 415);
    const text = await request.text();
    if (text.length > 200_000) return json({ error: "too big" }, 413);
    let b;
    try { b = JSON.parse(text); } catch { return json({ error: "not JSON" }, 400); }
    if (!b || typeof b !== "object" || Array.isArray(b)) return json({ error: "not JSON" }, 400);

    switch (b.action) {
      // ---- anyone ----
      case "watch": {
        if (!isUuid(b.live_id) || !isViewerId(b.viewer)) throw new ApiError(400, "bad request");
        await limit(be, request, "watch", 40, 60);
        return json(await be.call("watch", { live_id: b.live_id, viewer: b.viewer, offer: cleanSdp(b.offer, "offer"), cap: p2pCap() }));
      }
      case "sfu-watch": {
        if (!isUuid(b.live_id) || !isViewerId(b.viewer)) throw new ApiError(400, "bad request");
        if (!be.sfu) throw new ApiError(503, "the media relay is not configured");
        await limit(be, request, "watch", 40, 60);
        const live = await be.call("sfu_get", { live_id: b.live_id });
        if (live.transport !== "sfu" || !live.sfu?.session) throw new ApiError(404, "that stream is not live");
        // Every picture, and the one mixed sound track.
        const want = live.sfu.tracks.filter((t) => t.kind === "video" || t.name === "a");
        const session = await be.sfu.newSession();
        const pulled = await be.sfu.pull(session, live.sfu.session, want.map((t) => t.name));
        const byName = new Map(want.map((t) => [t.name, t]));
        return json({ session, offer: pulled.offer, tracks: pulled.tracks.map((t) => ({ mid: t.mid, kind: byName.get(t.trackName)?.kind, monitor: byName.get(t.trackName)?.monitor ?? null })) });
      }
      case "sfu-answer": {
        if (typeof b.session !== "string" || !/^[A-Za-z0-9]{16,64}$/.test(b.session)) throw new ApiError(400, "bad request");
        if (!be.sfu) throw new ApiError(503, "the media relay is not configured");
        await limit(be, request, "watch", 40, 60);
        await be.sfu.answer(b.session, cleanSdp(b.answer, "answer"));
        return json({ ok: true });
      }
      case "ping": {
        if (!isUuid(b.live_id) || !isViewerId(b.viewer)) throw new ApiError(400, "bad request");
        await limit(be, request, "ping", 30, 60);
        return json(await be.call("viewer_ping", { live_id: b.live_id, viewer: b.viewer }));
      }
      case "report": {
        const reason = cleanText(b.reason, 500);
        if (!reason || typeof b.handle !== "string" || !/^[a-z0-9_]{3,24}$/.test(b.handle)) throw new ApiError(400, "say what is wrong");
        await limit(be, request, "report", 5, 3600);
        return json(await be.call("report", { handle: b.handle, reason, reporter: ipHash(be.hashSecret, clientIp(request)) }));
      }

      // ---- signed in ----
      case "channel-save": {
        const who = await account(be, request);
        await limit(be, request, "channel", 20, 3600);
        const display = cleanText(b.display_name, 40);
        if (!display) throw new ApiError(400, "pick a display name");
        return json(await be.call("channel_save", { user_id: who.userId, handle: cleanHandle(b.handle), display_name: display, bio: cleanText(b.bio, 300), auto_approve: !!be.open }));
      }
      case "key-rotate": {
        const who = await account(be, request);
        await limit(be, request, "rotate", 10, 3600);
        const k = newKey();
        await be.call("key_rotate", { user_id: who.userId, key_hash: k.hash, hint: k.hint });
        return json({ key: k.key, hint: k.hint });
      }
      case "key-revoke": {
        const who = await account(be, request);
        return json(await be.call("key_revoke", { user_id: who.userId }));
      }
      case "admin-set": {
        await moderator(be, request);
        if (typeof b.handle !== "string") throw new ApiError(400, "bad request");
        const a = { handle: b.handle };
        for (const k of ["approved", "banned", "end"]) if (typeof b[k] === "boolean") a[k] = b[k];
        return json(await be.call("admin_set", a));
      }

      // ---- broadcasting ----
      case "go-live": {
        const who = await broadcaster(be, request);
        await limit(be, request, "golive", 20, 600);
        const title = cleanText(b.title, 100);
        if (!title) throw new ApiError(400, "give the stream a title");
        const mode = b.mode, monitors = cleanMonitors(mode, b.monitors);
        const transport = be.sfu ? "sfu" : "p2p";
        const out = await be.call("go_live", { user_id: who.userId, title, mode, monitors, audio: b.audio === true, transport });
        return json({ ...out, transport, monitors, cap: transport === "p2p" ? p2pCap() : null });
      }
      case "beat": {
        const who = await broadcaster(be, request);
        if (!isUuid(b.live_id)) throw new ApiError(400, "bad request");
        const a = { user_id: who.userId, live_id: b.live_id };
        const thumb = b.thumb == null ? null : cleanThumb(b.thumb);
        if (thumb) a.thumb = thumb;
        return json(await be.call("beat", a));
      }
      case "answer": {
        const who = await broadcaster(be, request);
        if (!isUuid(b.signal_id)) throw new ApiError(400, "bad request");
        return json(await be.call("answer", { user_id: who.userId, signal_id: b.signal_id, answer: cleanSdp(b.answer, "answer") }));
      }
      case "sfu-publish": {
        const who = await broadcaster(be, request);
        if (!be.sfu) throw new ApiError(503, "the media relay is not configured");
        const mine = await be.call("my_live", { user_id: who.userId });
        if (!mine || mine.live_id !== b.live_id || mine.transport !== "sfu") throw new ApiError(404, "no such stream");
        if (!Array.isArray(b.tracks) || b.tracks.length < 1 || b.tracks.length > 5) throw new ApiError(400, "bad tracks");
        const ids = new Set(mine.monitors.map((m) => m.id));
        const tracks = b.tracks.map((t) => {
          if (typeof t?.mid !== "string" || !/^[A-Za-z0-9]{1,16}$/.test(t.mid)) throw new ApiError(400, "bad tracks");
          if (t.kind === "audio") return { mid: t.mid, kind: "audio", monitor: null, name: "a" };
          if (t.kind !== "video" || !ids.has(t.monitor)) throw new ApiError(400, "bad tracks");
          return { mid: t.mid, kind: "video", monitor: t.monitor, name: `v${t.monitor}` };
        });
        if (new Set(tracks.map((t) => t.name)).size !== tracks.length) throw new ApiError(400, "bad tracks");
        const session = await be.sfu.newSession();
        const answer = await be.sfu.publish(session, cleanSdp(b.offer, "offer"), tracks.map((t) => ({ mid: t.mid, trackName: t.name })));
        await be.call("sfu_set", { user_id: who.userId, live_id: mine.live_id, sfu: { session, tracks: tracks.map(({ name, kind, monitor }) => ({ name, kind, monitor })) } });
        return json({ answer });
      }
      case "end": {
        const who = await broadcaster(be, request);
        return json(await be.call("end_live", { user_id: who.userId }));
      }
      default:
        return json({ error: "unknown action" }, 400);
    }
  } catch (err) { return fail(err); }
}
