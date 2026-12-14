// Slop TV request plumbing shared by api/stream.js and api/whip.js: which backend answers, who the
// caller is, rate limits and the JSON reply shape.
import { bearer as jwtBearer, supabaseBackend } from "../storefront/auth.js";
import { userDb } from "../storefront/db.js";
import { ApiError, hashKey, ipHash, KEY_RE, rpcDb, sfuEnv, streamEnv } from "./core.js";
import { sfuClient } from "./sfu.js";

const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};
export const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...extra } });

// Local development: PGlite and fixture accounts instead of Supabase. Never on Vercel, never for a
// request that is not to localhost, and only when asked for (STREAM_DEV=pglite).
function devMode(request, env = process.env) {
  if (env.STREAM_DEV !== "pglite" || env.VERCEL || env.VERCEL_ENV) return false;
  const host = new URL(request.url).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

export async function backend(request) {
  if (devMode(request)) {
    // tools/ is never deployed; building the path at runtime keeps the bundler from following it.
    const mod = await import(new URL(["..", "..", "tools", "stream", "dev-backend.mjs"].join("/"), import.meta.url).href);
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

export function fail(err) {
  if (err instanceof ApiError) return json({ error: err.message }, err.status);
  if (err?.status && err?.name === "AuthError") return json({ error: err.message }, err.status);
  console.error("stream: request failed", err?.name, err?.message);
  return json({ error: "request failed" }, 500);
}

export const clientIp = (request) => (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "local").split(",")[0].trim().slice(0, 64);

export async function limit(be, request, name, max, secs) {
  const ok = await be.call("rate", { bucket: `${name}:${ipHash(be.hashSecret, clientIp(request))}`, limit: max, secs });
  if (!ok) throw new ApiError(429, "slow down a little");
}

// A browser on another site must not be able to drive this API with a visitor's connection.
export function sameOrigin(request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (origin) return origin === new URL(request.url).origin;
  return !site || site === "same-origin" || site === "none";
}

export async function account(be, request) {
  const token = jwtBearer(request);
  if (!token) throw new ApiError(401, "sign in required");
  const user = await be.getUser(token);
  if (!user?.id || user.is_anonymous || !(user.email_confirmed_at || user.phone_confirmed_at)) throw new ApiError(401, "sign in required");
  return { userId: user.id, token };
}

// Whose stream key is this? Null when the request carries none.
export async function keyHolder(be, request) {
  const m = (request.headers.get("authorization") || "").match(/^Bearer (\S{1,8192})$/);
  if (!m || !KEY_RE.test(m[1])) return null;
  const who = await be.call("key_auth", { key_hash: hashKey(m[1]) });
  if (!who?.user_id) {
    await limit(be, request, "keyfail", 10, 60);   // wrong keys are counted; right ones are not
    throw new ApiError(401, "that stream key is not valid");
  }
  return { userId: who.user_id };
}

// A broadcaster proves who they are with their session or with their stream key.
export async function broadcaster(be, request) {
  return (await keyHolder(be, request)) ?? account(be, request);
}

// Streams from OBS send no heartbeat, so whenever somebody looks, the server asks the relay whether
// the ones it has not checked lately are still connected, and closes those that are not.
export async function tend(be) {
  if (!be.sfu) return;
  let due;
  try { due = await be.call("whip_due"); } catch { return; }
  await Promise.all((due || []).map(async (d) => {
    try { const s = await be.sfu.state(d.session); await be.call("whip_mark", { live_id: d.id, alive: s.alive }); }
    catch { /* the relay did not answer: leave the stream as it is and ask again next time */ }
  }));
}

export async function moderator(be, request) {
  const who = await account(be, request);
  const role = await be.roleOf(who.token);
  if (!role) throw new ApiError(403, "not authorized");
  return who;
}

