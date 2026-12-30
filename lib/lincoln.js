// The Lincoln Test plumbing for api/lincoln.js: the database door, signed pairings and the choice of pairs.
import crypto from "node:crypto";
import { ApiError, streamEnv, unwrap } from "./stream/core.js";

const TICKET_MS = 3 * 60 * 60 * 1000;

export function backend(env = process.env, fetchImpl = fetch) {
  const cfg = streamEnv(env); // the storefront's Supabase project
  if (!cfg) return null;
  const headers = { apikey: cfg.secret, "content-type": "application/json", accept: "application/json" };
  if (cfg.secret.split(".").length === 3) headers.authorization = `Bearer ${cfg.secret}`;
  return {
    key: crypto.createHmac("sha256", cfg.secret).update("lincoln-test").digest(),
    call: unwrap(async (op, a) => {
      let res;
      try {
        res = await fetchImpl(`${cfg.url}/rest/v1/rpc/slop_lincoln`, { method: "POST", headers, body: JSON.stringify({ op, a }) });
      } catch { throw new ApiError(503, "votes are unavailable"); }
      if (!res.ok) { console.error("lincoln: database answered", res.status, op); throw new ApiError(503, "votes are unavailable"); }
      return res.json();
    }),
  };
}

export const hash = (key, text) => crypto.createHmac("sha256", key).update(text).digest("hex").slice(0, 32);

export function sign(key, { a, b, voter }, now = Date.now()) {
  const body = Buffer.from(JSON.stringify([a, b, voter, now + TICKET_MS, crypto.randomBytes(12).toString("hex")])).toString("base64url");
  return `${body}.${crypto.createHmac("sha256", key).update(body).digest("base64url")}`;
}

export function open(key, ticket, now = Date.now()) {
  const [body, mac, more] = String(ticket).slice(0, 1000).split(".");
  const want = crypto.createHmac("sha256", key).update(body || "").digest(), got = Buffer.from(mac || "", "base64url");
  if (more !== undefined || got.length !== want.length || !crypto.timingSafeEqual(got, want)) throw new ApiError(400, "that pairing is not ours");
  const [a, b, voter, exp, nonce] = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (now > exp) throw new ApiError(410, "that pairing has expired");
  return { a, b, voter, nonce };
}

// The least-compared pair this visitor has not judged, ties broken by chance, sides by chance. `avoid` (the pair
// on screen now) keeps the page's look-ahead from fetching the same pair twice.
export function choose(ids, pairs, seen, avoid = [], rnd = Math.random) {
  const k = (x, y) => (x < y ? `${x}|${y}` : `${y}|${x}`);
  const count = new Map(pairs.map(([lo, hi, w, l]) => [k(lo, hi), w + l])), done = new Set([...seen, ...avoid].map(([x, y]) => k(x, y)));
  const total = new Map(ids.map((id) => [id, 0]));
  for (const [lo, hi, w, l] of pairs) for (const id of [lo, hi]) if (total.has(id)) total.set(id, total.get(id) + w + l);
  let best = null;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    if (done.has(k(ids[i], ids[j]))) continue;
    // Newcomers first (their total is low), then pairs rarely shown.
    const cost = total.get(ids[i]) + total.get(ids[j]) + 3 * (count.get(k(ids[i], ids[j])) || 0) + rnd() * 6;
    if (!best || cost < best.cost) best = { cost, pair: [ids[i], ids[j]] };
  }
  if (!best) return null;
  return rnd() < 0.5 ? best.pair : best.pair.reverse();
}
