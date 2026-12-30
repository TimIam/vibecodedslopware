// The Lincoln Test plumbing for api/lincoln.js: the database door and the check of a ballot.
import crypto from "node:crypto";
import { ApiError, streamEnv, unwrap } from "./stream/core.js";

export const LEAST = 3; // ratings and matches together; the page says so too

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
        res = await fetchImpl(`${cfg.url}/rest/v1/rpc/slop_lincoln_ballots`, { method: "POST", headers, body: JSON.stringify({ op, a }) });
      } catch { throw new ApiError(503, "votes are unavailable"); }
      if (!res.ok) { console.error("lincoln: database answered", res.status, op); throw new ApiError(503, "votes are unavailable"); }
      return res.json();
    }),
  };
}

export const hash = (key, text) => crypto.createHmac("sha256", key).update(text).digest("hex").slice(0, 32);

// picks: [[id, stars, placed], ...], best first: known busts, each once, stars (5 to 0) that never rise on the way down.
// duels: [[winner, loser], ...] in the order they were judged: whoever has lost is out.
export function ballot(ids, picks, duels) {
  const known = new Set(ids), seen = new Set(), out = new Set();
  if (!Array.isArray(picks) || !Array.isArray(duels) || picks.length > ids.length || duels.length >= ids.length) throw new ApiError(400, "bad ballot");
  if (picks.length + duels.length < LEAST) throw new ApiError(400, `rate at least ${LEAST} busts`);
  let last = 5;
  return {
    picks: picks.map((p) => {
      const [id, stars, placed] = Array.isArray(p) ? p : [];
      if (!known.has(id) || seen.has(id)) throw new ApiError(400, "no such bust");
      if (!Number.isInteger(stars) || stars < 0 || stars > last) throw new ApiError(400, "stars and order do not agree");
      seen.add(id); last = stars;
      return [id, stars, placed === true];
    }),
    duels: duels.map((d) => {
      const [win, lose] = Array.isArray(d) ? d : [];
      if (!known.has(win) || !known.has(lose) || win === lose || out.has(win) || out.has(lose)) throw new ApiError(400, "that knockout does not add up");
      out.add(lose);
      return [win, lose];
    }),
  };
}
