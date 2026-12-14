// Slop TV server pieces shared by api/stream.js and its tests: configuration, the database door,
// stream keys and input cleaning. No request handling here.
//
// Env (Vercel project settings; never sent to a browser):
//   STREAM_SUPABASE_URL / _PUBLISHABLE_KEY / _SECRET_KEY   optional; each falls back to the
//       STOREFRONT_SUPABASE_* value, because the stream schema lives in the same project
//   CLOUDFLARE_SFU_APP_ID, CLOUDFLARE_SFU_APP_SECRET       optional; with both set, video goes through
//       Cloudflare's Realtime SFU instead of straight from the broadcaster to each viewer
//   STREAM_OPEN_SIGNUP=1                                   optional; new channels may go live without approval
//   STREAM_P2P_VIEWERS                                     optional; viewer cap without the SFU (default 8)
import crypto from "node:crypto";

export function streamEnv(env = process.env) {
  const pick = (name) => env[`STREAM_SUPABASE_${name}`] || env[`STOREFRONT_SUPABASE_${name}`] || null;
  const url = pick("URL"), publishable = pick("PUBLISHABLE_KEY"), secret = pick("SECRET_KEY");
  if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !publishable || !secret) return null;
  return { url, publishable, secret };
}

export function sfuEnv(env = process.env) {
  const appId = env.CLOUDFLARE_SFU_APP_ID, secret = env.CLOUDFLARE_SFU_APP_SECRET;
  return appId && secret && /^[0-9a-f]{32}$/i.test(appId) ? { appId, secret } : null;
}

// The version of the terms people agree to (live/legal/). Change it when the terms change in a way
// people must agree to again; everyone is then asked once more before they stream or chat.
export const TERMS_VERSION = "2026-12-14";

export const p2pCap = (env = process.env) => Math.max(1, Math.min(20, Number(env.STREAM_P2P_VIEWERS) || 8));

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// call(op, args) → whatever stream.api returned. A returned {error, status} becomes a thrown ApiError,
// so handlers read as straight-line code.
export function rpcDb(cfg, fetchImpl = fetch) {
  // New-style secret keys (sb_secret_...) go in `apikey` only; a legacy service_role JWT is also the bearer.
  const headers = { apikey: cfg.secret, "content-type": "application/json", accept: "application/json" };
  if (cfg.secret.split(".").length === 3) headers.authorization = `Bearer ${cfg.secret}`;
  return unwrap(async (op, a) => {
    let res;
    try {
      res = await fetchImpl(`${cfg.url}/rest/v1/rpc/slop_stream`, { method: "POST", headers, body: JSON.stringify({ op, a }) });
    } catch { throw new ApiError(503, "database unavailable"); }
    if (!res.ok) {
      console.error("stream: database answered", res.status, op);
      throw new ApiError(503, "database unavailable");
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  });
}

export function unwrap(raw) {
  return async (op, a = {}) => {
    const out = await raw(op, a);
    if (out && typeof out === "object" && !Array.isArray(out) && typeof out.error === "string" && Number.isInteger(out.status)) {
      throw new ApiError(out.status, out.error);
    }
    return out;
  };
}

// ---------------------------------------------------------------------------------------------
// Stream keys: 32 random bytes. Only the SHA-256 is stored, so a database leak gives nobody a key,
// and a fast hash is enough because there is nothing to guess (256 bits of randomness).
export const KEY_RE = /^slop_live_[A-Za-z0-9_-]{43}$/;
export const hashKey = (key) => crypto.createHash("sha256").update(key).digest("hex");
export function newKey() {
  const key = `slop_live_${crypto.randomBytes(32).toString("base64url")}`;
  return { key, hash: hashKey(key), hint: key.slice(-4) };
}

// Addresses are never stored: rate limits and reports see only this keyed hash.
export const ipHash = (secret, ip) => crypto.createHmac("sha256", secret).update(`slop-tv\n${ip}`).digest("base64url").slice(0, 22);

// ---------------------------------------------------------------------------------------------
// Input cleaning. Everything a person types is stored as plain text and shown with textContent.
const RESERVED = new Set(["admin", "administrator", "mod", "moderator", "staff", "support", "official", "slopware", "vibecodedslopware", "slop_tv", "sloptv", "live", "api", "studio", "watch", "null", "undefined", "anthropic", "claude", "system", "root"]);

export function cleanText(v, max) {
  if (typeof v !== "string") return "";
  // Drop control characters and the invisible direction marks used to spoof names.
  return v.normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export function cleanHandle(v) {
  const h = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!/^[a-z0-9_]{3,24}$/.test(h)) throw new ApiError(400, "handles are 3 to 24 letters, numbers or underscores");
  if (RESERVED.has(h)) throw new ApiError(400, "that handle is reserved");
  return h;
}

export function cleanMonitors(mode, list) {
  if (mode !== "single" && mode !== "multi") throw new ApiError(400, "mode must be single or multi");
  if (!Array.isArray(list) || list.length < 1 || list.length > 4) throw new ApiError(400, "a stream has 1 to 4 monitors");
  if (mode === "single" && list.length !== 1) throw new ApiError(400, "a single-monitor stream has one monitor");
  if (mode === "multi" && list.length < 2) throw new ApiError(400, "a multi-monitor stream has at least two monitors");
  return list.map((m, i) => ({ id: i + 1, label: cleanText(m?.label, 30) || `Monitor ${i + 1}` }));
}

export function cleanSdp(v, type) {
  if (typeof v !== "string" || v.length < 50 || v.length > 30000 || !v.startsWith("v=0")) throw new ApiError(400, `bad ${type}`);
  return v;
}

// A small JPEG as base64, or null. Checked by its magic number, so nothing else can be stored and served.
export function cleanThumb(v) {
  if (typeof v !== "string" || v.length < 100 || v.length > 80000 || !/^[A-Za-z0-9+/]+=*$/.test(v)) return null;
  const head = Buffer.from(v.slice(0, 8), "base64");
  return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff ? v : null;
}

export const isUuid = (v) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const isViewerId = (v) => typeof v === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(v);
