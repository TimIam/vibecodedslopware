// The Lincoln Test: ranking, ballots and the real API handlers against PGlite with the real migrations.
//   node --test tools/lincoln.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
process.env.LINCOLN_DEV = "1"; delete process.env.VERCEL;
const { GET, POST } = await import("../api/lincoln.js");
const { ballot } = await import("../lib/lincoln.js");
const { devBackend, makeLincolnDb } = await import("./lincoln-dev.mjs");
const { standings } = await import("../lincoln-test/rank.js");
const { rate, move, place, crown, standing } = await import("../lincoln-test/ballot.js");
const ids = JSON.parse(fs.readFileSync(new URL("../lincoln-test/entries.json", import.meta.url))).map((e) => e.id);

const O = "http://localhost:3131", [A, B, C, D] = ids;
const V = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
async function post(body, ip = "1.1.1.1", origin = O) {
  const r = await POST(new Request(`${O}/api/lincoln`, { method: "POST", body: JSON.stringify({ op: "ballot", duels: [], ...body }), headers: { origin, "x-real-ip": ip } }));
  return { status: r.status, body: await r.json() };
}
const totals = async () => (await GET(new Request(`${O}/api/lincoln`))).json();
const pair = (t, x, y) => { const p = t.pairs.find((q) => q[0] === (x < y ? x : y) && q[1] === (x < y ? y : x)); return p ? (x < y ? [p[2], p[3]] : [p[3], p[2]]) : null; };

test("a ballot counts once, and sending again replaces it", async () => {
  assert.deepEqual(await totals(), { ballots: 0, pairs: [], busts: {} });
  assert.deepEqual((await post({ voter: V(1), picks: [[C, 5, false], [A, 3, false], [B, 3, false]] })).body, { counted: true });
  let t = await totals();
  assert.equal(t.ballots, 1);
  assert.deepEqual(t.busts, { [C]: [1, 5, 1], [A]: [1, 3, 0], [B]: [1, 3, 0] });
  assert.deepEqual(pair(t, C, A), [0.667, 0]);
  assert.equal(pair(t, A, B), null, "the same stars, not placed by hand: no winner");
  await post({ voter: V(1), picks: [[B, 5, true], [C, 5, false], [A, 3, false], [D, 1, false]] });
  t = await totals();
  assert.equal(t.ballots, 1);
  assert.deepEqual(pair(t, B, C), [0.5, 0], "placed by hand: counts");
  assert.deepEqual(t.busts[B], [1, 5, 1]);
});

test("votes of the first form still count", async () => {
  const { db, raw } = await makeLincolnDb();
  await db.query("select public.slop_lincoln('vote', $1::jsonb)", [JSON.stringify({ nonce: "n".repeat(20), voter: "v".repeat(32), addr: "a".repeat(32), lo: "aa", hi: "bb", lo_won: false })]);
  await raw("ballot", { voter: "w".repeat(32), addr: "a".repeat(32), picks: [["bb", 5, false], ["cc", 4, false], ["aa", 1, false], ["dd", 1, false]], duels: [["bb", "aa"]] });
  assert.deepEqual(pair(await raw("totals"), "bb", "aa"), [2.5, 0]);
});

test("bad ballots are refused", async () => {
  const good = [[A, 5, false], [B, 4, false], [C, 1, false]];
  const status = async (body, ...more) => (await post({ voter: V(2), picks: good, ...body }, ...more)).status;
  assert.equal(await status({ picks: good.slice(1) }), 400);
  assert.equal(await status({ picks: [...good, [C, 1, false]] }), 400);
  assert.equal(await status({ picks: [...good, ["claude-nobody", 1, false]] }), 400);
  assert.equal(await status({ picks: [[A, 4, false], [B, 5, false], [C, 1, false]] }), 400);
  assert.equal(await status({ picks: [[A, 6, false], [B, 5, false], [C, 1, false]] }), 400);
  assert.equal(await status({ picks: [[A, 5, false], [B, 4.5, false], [C, -1, false]] }), 400);
  assert.equal(await status({ picks: "x" }), 400);
  assert.equal(await status({ duels: undefined, picks: good }), 400);
  assert.equal(await status({ duels: [[A, B], [B, C]] }), 400, "a loser is out");
  assert.equal(await status({ duels: [[A, A]] }), 400);
  assert.equal(await status({ voter: "nope" }), 400);
  assert.equal(await status({ op: "vote" }), 400);
  assert.equal(await status({}, "1.1.1.1", "https://evil.example"), 403);
  assert.deepEqual(ballot(ids, [[A, 5, "yes"], [B, 5, true], [C, 0]], []).picks.map((p) => p[2]), [false, true, false]);
});

test("a knockout alone is a ballot too", async () => {
  const before = await totals(), duels = ids.slice(1).map((id) => [A, id]);
  assert.equal((await post({ voter: V(50), picks: [[A, 5, true]], duels }, "5.5.5.5")).status, 200);
  const t = await totals(), was = pair(before, A, D) || [0, 0];
  assert.deepEqual(pair(t, A, D), [was[0] + 1, was[1]]);
  assert.equal(t.busts[A][2], (before.busts[A]?.[2] || 0) + 1, "its winner is a favourite");
  assert.equal(t.busts[A][0], before.busts[A]?.[0] || 0, "but was not given stars");
});

test("one address cannot fill the box by making up visitors", async () => {
  const got = [];
  for (let i = 0; i < 7; i++) got.push((await post({ voter: V(100 + i), picks: ids.map((id) => [id, 3, true]) }, "7.7.7.7")).status);
  assert.deepEqual(got, [200, 200, 200, 200, 200, 429, 429]);
  assert.equal((await post({ voter: V(100), picks: [[A, 5, true], [B, 4, true], [C, 3, true]] }, "7.7.7.7")).status, 200, "changing one's own ballot is always fine");
});

test("nobody but the server can reach the votes", async () => {
  const { db } = await devBackend();
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    for (const q of ["select public.slop_lincoln_ballots('totals')", "select * from lincoln.ballots", "select lincoln.totals()", "select public.slop_lincoln('pairs')"]) await assert.rejects(db.query(q), /permission denied/);
    await db.exec("reset role");
  }
});

test("stars and order always agree on the page", () => {
  const show = (p) => p.map(([id, s, m]) => id + s + (m ? "!" : "")).join(" ");
  let p = [];
  for (const [id, s] of [["a", 3], ["b", 5], ["c", 3], ["d", 1]]) p = rate(p, id, s);
  assert.equal(show(p), "b5 a3 c3 d1");
  assert.equal(show(rate(p, "c", 5)), "b5 c5 a3 d1", "a tie goes behind the ones already there");
  assert.equal(show(rate(p, "a", null)), "b5 c3 d1", "no rating: off the list");
  assert.equal(show(move(p, "d", 0)), "d5! b5 a3 c3", "dragged above five stars: becomes five stars");
  assert.equal(show(move(p, "b", 3)), "a3 c3 d1 b1!");
  assert.equal(show(move(p, "c", 1)), "b5 c3! a3 d1");
  assert.equal(show(crown(p, "x")), "x5! b5 a3 c3 d1");
  assert.equal(show(rate(p, "b", 0)), "a3 c3 d1 b0", "no stars at all is a rating too");
  assert.equal(show(place(p, "x", 3, 1)), "b5 a3 x3! c3 d1", "dropped into a tier, second place");
  assert.equal(show(place(p, "b", 0, 0)), "a3 c3 d1 b0!");
  assert.equal(show(place(p, "a", 3, 1)), "b5 c3 a3! d1");
  let r = p;
  for (let i = 0; i < 500; i++) {
    const id = "abcdefgh"[Math.floor(Math.random() * 8)], x = Math.random();
    r = x < 0.5 ? rate(r, id, Math.floor(Math.random() * 6)) : x < 0.7 ? place(r, id, Math.floor(Math.random() * 6), Math.floor(Math.random() * 9)) : x < 0.9 && r.some((q) => q[0] === id) ? move(r, id, Math.floor(Math.random() * r.length)) : crown(r, id);
    assert.equal(new Set(r.map((q) => q[0])).size, r.length);
    r.reduce((last, q) => { assert.ok(q[1] <= last && q[1] >= 0); return q[1]; }, 5);
  }
});

test("a knockout leaves one bust, and newcomers can still challenge it", () => {
  assert.deepEqual(standing(["a", "b", "c", "d"], []), ["a", "b", "c", "d"]);
  assert.deepEqual(standing(["a", "b", "c", "d"], [["b", "a"]]), ["c", "d", "b"], "the winner goes to the back");
  const duels = []; let q;
  while ((q = standing(ids, duels)).length > 1) duels.push([q[1], q[0]]);
  assert.equal(duels.length, ids.length - 1);
  assert.deepEqual(standing([...ids, "new"], duels), [q[0], "new"]);
});

test("ratings", () => {
  const even = standings(["a", "b"], []);
  assert.deepEqual(even.map((r) => r.score), [1000, 1000]);
  const r = standings(["a", "b", "c", "d"], [["a", "b", 30, 10], ["b", "c", 30, 10], ["c", "d", 30, 10], ["gone", "a", 5, 0]]);
  assert.deepEqual(r.map((x) => x.id), ["a", "b", "c", "d"]);
  assert.ok(r[0].give > 0 && standings(["a", "b"], [["a", "b", 300, 100]])[0].give < standings(["a", "b"], [["a", "b", 3, 1]])[0].give);
});
