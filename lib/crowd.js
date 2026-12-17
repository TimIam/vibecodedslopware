// Crowd Slop plumbing for api/crowd.js: which backend answers, who the caller is, input checks.
// The database (supabase/migrations/…_crowd.sql) is reachable only with the server's secret key.
import crypto from "node:crypto";
import { bearer as jwtBearer, supabaseBackend } from "./storefront/auth.js";
import { userDb } from "./storefront/db.js";
import { ApiError, streamEnv, unwrap } from "./stream/core.js";

export { ApiError };

const HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};
export const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...extra } });

// How many upvotes an open idea needs before Tim is nudged to decide on it.
export const threshold = (env = process.env) => Math.max(1, Number.parseInt(env.CROWD_THRESHOLD, 10) || 1);

function rpc(cfg, fetchImpl = fetch) {
  const headers = { apikey: cfg.secret, "content-type": "application/json", accept: "application/json" };
  if (cfg.secret.split(".").length === 3) headers.authorization = `Bearer ${cfg.secret}`;
  return unwrap(async (op, a) => {
    let res;
    try {
      res = await fetchImpl(`${cfg.url}/rest/v1/rpc/slop_crowd`, { method: "POST", headers, body: JSON.stringify({ op, a }) });
    } catch { throw new ApiError(503, "database unavailable"); }
    if (!res.ok) {
      console.error("crowd: database answered", res.status, op);
      throw new ApiError(503, "database unavailable");
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  });
}

// Local development: PGlite and fixture accounts. Never on Vercel, never for a request that is not to
// localhost, and only when asked for (CROWD_DEV=pglite).
function devMode(request, env = process.env) {
  if (env.CROWD_DEV !== "pglite" || env.VERCEL || env.VERCEL_ENV) return false;
  const host = new URL(request.url).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

export async function backend(request) {
  if (devMode(request)) {
    const mod = await import(new URL(["..", "tools", "crowd", "dev-backend.mjs"].join("/"), import.meta.url).href);
    return mod.devBackend();
  }
  const cfg = streamEnv();
  if (!cfg) return null;
  const auth = supabaseBackend(cfg);
  return {
    mode: "supabase", cfg, call: rpc(cfg), getUser: auth.getUser,
    pickupSecret: process.env.CROWD_PICKUP_SECRET || null,
    async roleOf(token) {
      try { const r = await userDb(cfg, token).rpc("member_role"); return r === "owner" || r === "admin" ? r : null; } catch { return null; }
    },
  };
}

export function fail(err) {
  if (err instanceof ApiError) return json({ error: err.message }, err.status);
  if (err?.status && err?.name === "AuthError") return json({ error: err.message }, err.status);
  console.error("crowd: request failed", err?.name, err?.message);
  return json({ error: "request failed" }, 500);
}

// A browser on another site must not be able to drive this API with a visitor's connection.
export function sameOrigin(request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (origin) return origin === new URL(request.url).origin;
  return !site || site === "same-origin" || site === "none";
}

// The display name shown on cards: the Google name, else the part of the email before the @.
export function nameOf(user) {
  const m = user.user_metadata || {};
  const raw = String(m.full_name || m.name || (user.email || "").split("@")[0] || "someone");
  const clean = raw.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
  return (clean || "someone").slice(0, 40);
}

export async function account(be, request) {
  const token = jwtBearer(request) ?? (be.mode === "dev" ? (request.headers.get("authorization") || "").replace(/^Bearer /, "") : null);
  if (!token) throw new ApiError(401, "sign in required");
  const user = await be.getUser(token);
  if (!user?.id || user.is_anonymous || !(user.email_confirmed_at || user.phone_confirmed_at)) throw new ApiError(401, "sign in required");
  const me = await be.call("hello", { user_id: user.id, name: nameOf(user), email: user.email || "" });
  return { userId: user.id, token, ...me };
}

export async function moderator(be, request) {
  const who = await account(be, request);
  if (!(await be.roleOf(who.token))) throw new ApiError(403, "not authorized");
  return who;
}

// Tim's own Claude Code asks with the pickup secret (CROWD_PICKUP_SECRET, also in his local config).
export function pickup(be, request) {
  const m = (request.headers.get("authorization") || "").match(/^Bearer (\S{20,200})$/);
  const want = be.pickupSecret;
  if (!m || !want) throw new ApiError(401, "not authorized");
  const a = Buffer.from(crypto.createHash("sha256").update(m[1]).digest());
  const b = Buffer.from(crypto.createHash("sha256").update(want).digest());
  if (!crypto.timingSafeEqual(a, b)) throw new ApiError(401, "not authorized");
}

export function cleanText(v, max, min = 0) {
  const s = String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (s.length < min || s.length > max) throw new ApiError(400, min ? `needs ${min}–${max} characters` : `at most ${max} characters`);
  return s;
}

export function cleanId(v) {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 1) throw new ApiError(400, "bad idea id");
  return n;
}

export function cleanUrl(v) {
  if (v == null || v === "") return v === "" ? "" : undefined;
  const s = String(v).trim();
  if (!/^https:\/\/[^\s<>"]{1,300}$/.test(s)) throw new ApiError(400, "links must start with https://");
  return s;
}
