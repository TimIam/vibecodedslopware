// The Lincoln Test (/lincoln-test/): visitors rate and rank marble Lincolns without knowing who carved them.
//
//   GET  /api/lincoln   {"ballots":n, "pairs":[[lo,hi,loWins,hiWins],...], "busts":{"<id>":[ballots, stars in all, first places]}}
//   POST /api/lincoln   {"op":"ballot","voter":"<random id>","picks":[["<id>",stars,placed],...],"duels":[["<winner>","<loser>"],...]}
//                       → {"counted":true}   (picks best first)
//
// One ballot per visitor; sending again replaces it. See the migration for how a ballot becomes votes.
import entries from "../lincoln-test/entries.json" with { type: "json" };
import { ApiError, fail, json, sameOrigin } from "../lib/crowd.js";
import { backend, ballot, hash } from "../lib/lincoln.js";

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
    return json(await (await store(request)).call("totals"), 200, { "cache-control": "public, max-age=0, s-maxage=10, stale-while-revalidate=60" });
  } catch (err) { return fail(err); }
}

export async function POST(request) {
  try {
    if (!sameOrigin(request)) throw new ApiError(403, "not from here");
    const text = await request.text();
    let q = null;
    if (text.length < 20000) try { q = JSON.parse(text); } catch { /* answered below */ }
    if (!q || typeof q !== "object" || !/^[0-9a-f-]{32,36}$/.test(q.voter || "") || q.op !== "ballot") throw new ApiError(400, "bad request");
    const { picks, duels } = ballot(ids, q.picks, q.duels), be = await store(request);
    const addr = hash(be.key, `addr:${new Date().toISOString().slice(0, 10)}:${address(request)}`);
    return json(await be.call("ballot", { voter: hash(be.key, `voter:${q.voter}`), addr, picks, duels }));
  } catch (err) { return fail(err); }
}
