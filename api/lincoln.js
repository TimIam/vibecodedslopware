// The Lincoln Test (/lincoln-test/): which of two marble Lincolns is better?
//
//   GET  /api/lincoln            {"pairs":[[lo,hi,loWins,hiWins],...]}: every vote so far, as totals
//   POST /api/lincoln            {"op":"next","voter":"<random id>","avoid":[[a,b]]} → {"a","b","ticket"} or {"done":true}
//   POST /api/lincoln            {"op":"vote","voter","ticket","pick":"a"|"b"} → {"counted":true|false}
//
// The server picks the pair and signs it, so nobody can choose which bust to vote for. A visitor counts once per pair.
import entries from "../lincoln-test/entries.json" with { type: "json" };
import { ApiError, fail, json, sameOrigin } from "../lib/crowd.js";
import { backend, choose, hash, open, sign } from "../lib/lincoln.js";

const ids = entries.map((e) => e.id);

const address = (request) => (request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for") || "local").split(",")[0].trim();

async function store(request) {
  // Local development: votes in memory (tools/dev.mjs with LINCOLN_DEV=1). Never on Vercel.
  if (process.env.LINCOLN_DEV && !process.env.VERCEL && ["localhost", "127.0.0.1"].includes(new URL(request.url).hostname)) {
    return (await import(new URL(["..", "tools", "lincoln-dev.mjs"].join("/"), import.meta.url).href)).devBackend();
  }
  const be = backend();
  if (!be) throw new ApiError(503, "votes are unavailable");
  return be;
}

export async function GET(request) {
  try {
    const { pairs } = await (await store(request)).call("pairs");
    return json({ pairs }, 200, { "cache-control": "public, max-age=0, s-maxage=10, stale-while-revalidate=60" });
  } catch (err) { return fail(err); }
}

export async function POST(request) {
  try {
    if (!sameOrigin(request)) throw new ApiError(403, "not from here");
    const text = await request.text();
    let q = null;
    if (text.length < 4000) try { q = JSON.parse(text); } catch { /* answered below */ }
    if (!q || typeof q !== "object" || !/^[0-9a-f-]{32,36}$/.test(q.voter || "")) throw new ApiError(400, "bad request");
    const be = await store(request), voter = hash(be.key, `voter:${q.voter}`);

    if (q.op === "next") {
      const { pairs, seen } = await be.call("next", { voter });
      const avoid = (Array.isArray(q.avoid) ? q.avoid : []).slice(0, 4).filter((p) => Array.isArray(p) && p.length === 2).map((p) => p.map(String));
      const pair = choose(ids, pairs, seen, avoid);
      if (!pair) return json({ done: true });
      return json({ a: pair[0], b: pair[1], ticket: sign(be.key, { a: pair[0], b: pair[1], voter }) });
    }
    if (q.op === "vote") {
      const t = open(be.key, q.ticket);
      if (t.voter !== voter) throw new ApiError(400, "that pairing is not yours");
      if (q.pick !== "a" && q.pick !== "b") throw new ApiError(400, "pick a or b");
      const [lo, hi] = [t.a, t.b].sort(), won = q.pick === "a" ? t.a : t.b;
      const addr = hash(be.key, `addr:${new Date().toISOString().slice(0, 10)}:${address(request)}`);
      return json(await be.call("vote", { nonce: t.nonce, voter, addr, lo, hi, lo_won: won === lo }));
    }
    throw new ApiError(400, "unknown request");
  } catch (err) { return fail(err); }
}
