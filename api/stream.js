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
//   GET  ?view=chat&handle=h&after=<id>     a channel's chat since that message
// Signed in (Authorization: Bearer <Supabase access token>, confirmed email):
//   GET  ?view=me        GET ?view=admin (storefront owner/admin only)
//   POST {action:"accept-terms", version, agree:true, adult:true}   recorded; needed before anything below
//   POST {action:"channel-save", handle, display_name, bio, obs_title?}
//   POST {action:"chat-send", handle, body}      POST {action:"chat-mod", handle, id, do:"delete"|"timeout"|"ban"}
//   GET  ?view=chat-bans     POST {action:"chat-unban", target}     (your own channel's chat)
//   POST {action:"key-rotate"}  → the new stream key, shown this once     POST {action:"key-revoke"}
//   POST {action:"admin-set", handle, approved?, banned?, end?}   (storefront owner/admin only)
// Broadcasting (Bearer <Supabase access token> OR Bearer <stream key>):
//   POST {action:"go-live", title, mode:"single"|"multi", monitors:[{label}], audio}
//   POST {action:"beat", live_id, thumb?}   heartbeat every few seconds; returns waiting viewer offers
//   POST {action:"answer", signal_id, answer}
//   POST {action:"sfu-publish", live_id, offer, tracks:[{mid, monitor, kind}]}
//   POST {action:"end"}
// OBS and other WHIP encoders broadcast through api/whip.js.
//
// The database (supabase/migrations/…_stream.sql) is reachable only with the server's secret key.
// This file decides who the caller is; nothing a browser sends is trusted to say so.
import {
  ApiError, cleanHandle, cleanMonitors, cleanSdp, cleanText, cleanThumb, ipHash, isUuid, isViewerId,
  newKey, p2pCap, TERMS_VERSION,
} from "../lib/stream/core.js";
import { account, backend, broadcaster, clientIp, fail, json, limit, moderator, sameOrigin, tend } from "../lib/stream/server.js";

// ---------------------------------------------------------------------------------------------
export async function GET(request) {
  const url = new URL(request.url), view = url.searchParams.get("view");
  try {
    const be = await backend(request);
    if (view === "config") {
      if (!be) return json({ mode: "unconfigured" });
      const base = { relay: !!be.sfu, open: !!be.open, terms: TERMS_VERSION };
      return json(be.mode === "dev" ? { mode: "dev", users: be.devUsers, ...base } : { mode: "supabase", supabaseUrl: be.cfg.url, publishableKey: be.cfg.publishable, ...base });
    }
    if (!be) return view === "live" ? json({ live: [], configured: false }) : json({ error: "not configured" }, 503);

    if (view === "live") {
      // The home page asks this on every load, so the CDN answers most of them.
      await tend(be);
      return json(await be.call("live_list"), 200, { "cache-control": "public, max-age=0, s-maxage=5, stale-while-revalidate=20" });
    }
    if (view === "channel") {
      const handle = String(url.searchParams.get("handle") || "").toLowerCase();
      if (!/^[a-z0-9_]{3,24}$/.test(handle)) throw new ApiError(404, "no such channel");
      await tend(be);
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
      await tend(be);
      const me = await be.call("me", { user_id: who.userId, terms: TERMS_VERSION });
      return json({ ...me, moderator: !!(await be.roleOf(who.token)) });
    }
    if (view === "chat") {
      const handle = String(url.searchParams.get("handle") || "");
      const after = url.searchParams.get("after") || "0";
      if (!/^[a-z0-9_]{3,24}$/.test(handle) || !/^\d{1,15}$/.test(after)) throw new ApiError(404, "no such channel");
      // Everyone in a room asks for the same thing every couple of seconds, so the CDN answers most of them.
      return json(await be.call("chat_list", { handle, after: Number(after) }), 200, { "cache-control": "public, max-age=0, s-maxage=2" });
    }
    if (view === "chat-bans") {
      const who = await account(be, request);
      return json(await be.call("chat_bans", { user_id: who.userId }));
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
        await tend(be);
        return json(await be.call("viewer_ping", { live_id: b.live_id, viewer: b.viewer }));
      }
      case "report": {
        const reason = cleanText(b.reason, 500);
        if (!reason || typeof b.handle !== "string" || !/^[a-z0-9_]{3,24}$/.test(b.handle)) throw new ApiError(400, "say what is wrong");
        await limit(be, request, "report", 5, 3600);
        return json(await be.call("report", { handle: b.handle, reason, reporter: ipHash(be.hashSecret, clientIp(request)) }));
      }

      // ---- signed in ----
      case "accept-terms": {
        const who = await account(be, request);
        // The box has to have been ticked: agreement and the age statement are both part of the request.
        if (b.agree !== true || b.adult !== true || b.version !== TERMS_VERSION) throw new ApiError(400, "tick both boxes to continue");
        await limit(be, request, "terms", 10, 3600);
        return json(await be.call("accept_terms", { user_id: who.userId, terms: TERMS_VERSION, who: ipHash(be.hashSecret, clientIp(request)) }));
      }
      case "chat-send": {
        const who = await account(be, request);
        const body = cleanText(b.body, 300);
        if (!body || typeof b.handle !== "string" || !/^[a-z0-9_]{3,24}$/.test(b.handle)) throw new ApiError(400, "say something");
        await limit(be, request, "chat", 40, 60);
        return json(await be.call("chat_send", { user_id: who.userId, handle: b.handle, body, terms: TERMS_VERSION }));
      }
      case "chat-mod": {
        const who = await account(be, request);
        if (typeof b.handle !== "string" || !Number.isSafeInteger(b.id) || !["delete", "timeout", "ban"].includes(b.do)) throw new ApiError(400, "bad request");
        const a = { user_id: who.userId, handle: b.handle, id: b.id, do: b.do };
        try { return json(await be.call("chat_mod", a)); }
        catch (err) {
          // Not their room: a site moderator may still tidy it.
          if (err.status !== 403 || !(await be.roleOf(who.token))) throw err;
          return json(await be.call("chat_mod", { ...a, site_mod: true }));
        }
      }
      case "chat-unban": {
        const who = await account(be, request);
        if (typeof b.target !== "string") throw new ApiError(400, "bad request");
        return json(await be.call("chat_unban", { user_id: who.userId, target: b.target }));
      }
      case "channel-save": {
        const who = await account(be, request);
        await limit(be, request, "channel", 20, 3600);
        const display = cleanText(b.display_name, 40);
        if (!display) throw new ApiError(400, "pick a display name");
        const a = { user_id: who.userId, handle: cleanHandle(b.handle), display_name: display, bio: cleanText(b.bio, 300), auto_approve: !!be.open, terms: TERMS_VERSION };
        if (typeof b.obs_title === "string") a.obs_title = cleanText(b.obs_title, 100);
        return json(await be.call("channel_save", a));
      }
      case "key-rotate": {
        const who = await account(be, request);
        await limit(be, request, "rotate", 10, 3600);
        const k = newKey();
        await be.call("key_rotate", { user_id: who.userId, key_hash: k.hash, hint: k.hint, terms: TERMS_VERSION });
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
        for (const k of ["approved", "banned", "end", "strike"]) if (typeof b[k] === "boolean") a[k] = b[k];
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
        const out = await be.call("go_live", { user_id: who.userId, title, mode, monitors, audio: b.audio === true, transport, terms: TERMS_VERSION });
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
