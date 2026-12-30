// The Lincoln Test: ranking, pairing and the real API handlers against PGlite with the real migration.
//   node --test tools/lincoln.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
process.env.LINCOLN_DEV = "1"; delete process.env.VERCEL;
const { GET, POST } = await import("../api/lincoln.js");
const { choose, open, sign } = await import("../lib/lincoln.js");
const { devBackend } = await import("./lincoln-dev.mjs");
const { standings } = await import("../lincoln-test/rank.js");
const ids = JSON.parse(fs.readFileSync(new URL("../lincoln-test/entries.json", import.meta.url))).map((e) => e.id);

const O = "http://localhost:3131";
const V = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
async function post(body, ip = "1.1.1.1", origin = O) {
  const r = await POST(new Request(`${O}/api/lincoln`, { method: "POST", body: JSON.stringify(body), headers: { origin, "x-real-ip": ip } }));
  return { status: r.status, body: await r.json() };
}
const pairs = async () => (await (await GET(new Request(`${O}/api/lincoln`))).json()).pairs;

test("a vote counts once and shows in the totals", async () => {
  assert.deepEqual(await pairs(), []);
  const n = (await post({ op: "next", voter: V(1) })).body;
  assert.ok(ids.includes(n.a) && ids.includes(n.b) && n.a !== n.b);
  assert.deepEqual((await post({ op: "vote", voter: V(1), ticket: n.ticket, pick: "a" })).body, { counted: true });
  assert.deepEqual((await post({ op: "vote", voter: V(1), ticket: n.ticket, pick: "a" })).body, { counted: false });
  const [p] = await pairs();
  assert.deepEqual([p[0], p[1]], [n.a, n.b].sort());
  assert.equal(p[2] + p[3], 1);
  assert.equal(p[n.a < n.b ? 2 : 3], 1, "the side picked is the side credited");
});

test("forged, borrowed and foreign votes are refused", async () => {
  const n = (await post({ op: "next", voter: V(2) })).body;
  assert.equal((await post({ op: "vote", voter: V(3), ticket: n.ticket, pick: "a" })).status, 400);
  assert.equal((await post({ op: "vote", voter: V(2), ticket: n.ticket.slice(0, -3) + "AAA", pick: "a" })).status, 400);
  assert.equal((await post({ op: "vote", voter: V(2), ticket: "x", pick: "a" })).status, 400);
  assert.equal((await post({ op: "vote", voter: V(2), ticket: n.ticket, pick: "c" })).status, 400);
  assert.equal((await post({ op: "vote", voter: V(2), ticket: n.ticket, pick: "a" }, "1.1.1.1", "https://evil.example")).status, 403);
  assert.equal((await post({ op: "next", voter: "nope" })).status, 400);
  assert.equal((await post({ op: "next" })).status, 400);
});

test("old pairings expire", () => {
  const key = Buffer.from("k"), t = sign(key, { a: "aa", b: "bb", voter: "v" }, 0);
  assert.equal(open(key, t, 1000).a, "aa");
  assert.throws(() => open(key, t, 4 * 3600e3), /expired/);
});

test("one visitor meets every pair once, then is done", async () => {
  const seen = new Set(); let done = false;
  for (let i = 0; i < ids.length * ids.length && !done; i++) {
    const n = (await post({ op: "next", voter: V(9) }, "9.9.9.9")).body;
    if (n.done) { done = true; break; }
    const k = [n.a, n.b].sort().join(); assert.ok(!seen.has(k)); seen.add(k);
    await post({ op: "vote", voter: V(9), ticket: n.ticket, pick: "b" }, "9.9.9.9");
  }
  assert.ok(done); assert.equal(seen.size, ids.length * (ids.length - 1) / 2);
});

test("one address cannot settle a pair by making up visitors", async () => {
  const be = await devBackend(); let counted = 0;
  for (let i = 0; i < 10; i++) {
    const r = await be.call("vote", { nonce: `nonce-nonce-nonce-${i}`, voter: String(i).padStart(32, "0"), addr: "f".repeat(32), lo: "aa", hi: "bb", lo_won: true });
    counted += r.counted;
  }
  assert.equal(counted, 4);
});

test("nobody but the server can reach the votes", async () => {
  const { db } = await devBackend();
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select public.slop_lincoln('pairs')"), /permission denied/);
    await assert.rejects(db.query("select * from lincoln.votes"), /permission denied/);
    await db.exec("reset role");
  }
});

test("newcomers are shown first", () => {
  const got = new Set();
  for (let i = 0; i < 40; i++) for (const x of choose(["aa", "bb", "cc", "dd"], [["aa", "bb", 40, 40], ["aa", "cc", 40, 40], ["bb", "cc", 40, 40]], [])) got.add(x);
  assert.ok(got.has("dd"));
  assert.ok(choose(["aa", "bb", "dd"], [["aa", "bb", 50, 0]], []).includes("dd"));
  assert.equal(choose(["aa", "bb"], [], [["aa", "bb"]]), null);
});

test("ratings", () => {
  const even = standings(["a", "b"], []);
  assert.deepEqual(even.map((r) => r.score), [1000, 1000]);
  const r = standings(["a", "b", "c", "d"], [["a", "b", 30, 10], ["b", "c", 30, 10], ["c", "d", 30, 10], ["gone", "a", 5, 0]]);
  assert.deepEqual(r.map((x) => x.id), ["a", "b", "c", "d"]);
  assert.equal(r[0].wins, 30); assert.equal(r[0].losses, 10);
  assert.ok(r[0].give > 0 && standings(["a", "b"], [["a", "b", 300, 100]])[0].give < standings(["a", "b"], [["a", "b", 3, 1]])[0].give);
});
