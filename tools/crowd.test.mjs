// Crowd Slop API tests: the real api/crowd.js handlers against PGlite with the real migration.
//   node --test tools/crowd.test.mjs
import test from "node:test";
import assert from "node:assert/strict";

process.env.CROWD_DEV = "pglite";
process.env.CROWD_DEV_SEED = "0";
delete process.env.VERCEL; delete process.env.VERCEL_ENV; delete process.env.CROWD_THRESHOLD;

const { GET, POST } = await import("../api/crowd.js");
const { DEV_PICKUP_SECRET, DEV_USERS, makeCrowdDb } = await import("./crowd/dev-backend.mjs");

const ORIGIN = "http://localhost:3131";
const TIM = "dev.owner.fixture", FAN = "dev.fan.fixture", TROLL = "dev.troll.fixture";

async function get(query, token) {
  const res = await GET(new Request(`${ORIGIN}/api/crowd?${query}`, { headers: token ? { authorization: `Bearer ${token}` } : {} }));
  return { status: res.status, body: await res.json() };
}
async function post(body, token, headers = { origin: ORIGIN }) {
  const res = await POST(new Request(`${ORIGIN}/api/crowd`, {
    method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json", ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) },
  }));
  return { status: res.status, body: await res.json() };
}

let golf;

test("config and board are open to anyone", async () => {
  assert.equal((await get("view=config")).body.mode, "dev");
  assert.equal((await get("view=config")).body.threshold, 1);
  assert.deepEqual((await get("view=board")).body.ideas, []);
});

test("posting needs a sign-in and a same-site request", async () => {
  assert.equal((await post({ action: "submit", title: "Hello there" })).status, 401);
  assert.equal((await post({ action: "submit", title: "Hello there" }, FAN, { origin: "https://evil.example" })).status, 403);
  assert.equal((await post({ action: "submit", title: "no" }, FAN)).status, 400);
  assert.equal((await post({ action: "submit", title: "x".repeat(81) }, FAN)).status, 400);
});

test("post, vote, unvote", async () => {
  const r = await post({ action: "submit", title: "  A golf   game where the ball fears holes ", body: "Coax it in." }, FAN);
  assert.equal(r.status, 200);
  golf = r.body;
  assert.equal(golf.title, "A golf game where the ball fears holes");
  assert.equal(golf.author, "Brother Bear");
  assert.equal(golf.votes, 0);
  assert.equal(golf.mine, true);
  const self = await post({ action: "vote", id: golf.id }, FAN);
  assert.equal(self.body.votes, 1, "you may ladle your own idea");
  assert.equal((await post({ action: "vote", id: golf.id, up: false }, FAN)).body.votes, 0);
  assert.equal((await post({ action: "submit", title: "a golf game where the ball fears holes" }, TIM)).status, 409, "duplicates refused");

  const v = await post({ action: "vote", id: golf.id, up: true }, TIM);
  assert.equal(v.body.votes, 1);
  assert.equal(v.body.voted, true);
  assert.equal((await post({ action: "vote", id: golf.id, up: true }, TIM)).body.votes, 1, "one vote each");
  assert.equal((await post({ action: "vote", id: golf.id, up: false }, TIM)).body.votes, 0);
  await post({ action: "vote", id: golf.id }, TIM);
  const board = (await get("view=board")).body.ideas;
  assert.equal(board.length, 1);
  assert.equal(board[0].votes, 1);
  assert.equal(board[0].voted, false, "signed-out board has no vote state");
  assert.equal(board[0].author_email, undefined, "emails are never public");
  const me = (await get("view=me", TIM)).body;
  assert.equal(me.moderator, true);
  assert.equal(me.ideas[0].voted, true);
  assert.equal((await get("view=me", FAN)).body.moderator, false);
});

test("only moderators see emails and can approve or ban", async () => {
  assert.equal((await get("view=admin", FAN)).status, 403);
  assert.equal((await post({ action: "set", id: golf.id, status: "approved" }, FAN)).status, 403);
  const admin = (await get("view=admin", TIM)).body;
  assert.equal(admin.ideas[0].author_email, "brother@example.com");

  const bad = await post({ action: "submit", title: "Something hateful" }, TROLL);
  assert.equal(bad.status, 200);
  assert.equal((await post({ action: "ban", target: DEV_USERS[TROLL].id, reason: "hate" }, TIM)).status, 200);
  assert.equal((await get("view=board")).body.ideas.some((i) => i.id === bad.body.id), false, "a banned person's ideas vanish");
  assert.equal((await post({ action: "submit", title: "Something else" }, TROLL)).status, 403);
  assert.equal((await post({ action: "vote", id: golf.id }, TROLL)).status, 403);
  assert.equal((await get("view=admin", TIM)).body.banned.length, 1);
});

test("the pickup queue: waiting → approved → claimed once → shipped", async () => {
  assert.equal((await get("view=queue")).status, 401);
  assert.equal((await get("view=queue", "wrong-secret-wrong-secret")).status, 401);
  let q = (await get("view=queue", DEV_PICKUP_SECRET)).body;
  assert.deepEqual(q.waiting.map((i) => i.id), [golf.id], "one upvote meets the threshold");
  assert.equal(q.approved.length, 0);

  assert.equal((await post({ action: "set", id: golf.id, status: "approved", note: "yes" }, TIM)).body.status, "approved");
  assert.equal((await post({ action: "vote", id: golf.id, up: false }, TIM)).status, 409, "voting closes on approval");
  q = (await get("view=queue", DEV_PICKUP_SECRET)).body;
  assert.equal(q.approved[0].id, golf.id);
  assert.equal(q.waiting.length, 0);

  assert.equal((await post({ action: "claim", id: golf.id }, null)).status, 401);
  assert.equal((await post({ action: "claim", id: golf.id, note: "on it" }, DEV_PICKUP_SECRET, {})).body.status, "building");
  assert.equal((await post({ action: "claim", id: golf.id }, DEV_PICKUP_SECRET, {})).status, 409, "only one session wins");
  assert.equal((await post({ action: "progress", id: golf.id, status: "shipped", url: "javascript:alert(1)" }, DEV_PICKUP_SECRET, {})).status, 400);
  const shipped = await post({ action: "progress", id: golf.id, status: "shipped", url: "https://vibecodedslopware.com/golf/" }, DEV_PICKUP_SECRET, {});
  assert.equal(shipped.body.status, "shipped");
  assert.equal(shipped.body.url, "https://vibecodedslopware.com/golf/");
});

test("people can change their display name", async () => {
  assert.equal((await post({ action: "rename", name: "Slop Lord" })).status, 401);
  assert.equal((await post({ action: "rename", name: "x" }, FAN)).status, 400);
  assert.equal((await post({ action: "rename", name: "tim" }, FAN)).status, 409, "names are unique, ignoring case");
  const r = await post({ action: "rename", name: "  Slop   Lord <b> " }, FAN);
  assert.equal(r.body.name, "Slop Lord b");
  assert.equal((await get("view=board")).body.ideas.find((i) => i.id === golf.id).author, "Slop Lord b");
  assert.equal((await get("view=me", FAN)).body.name, "Slop Lord b");
  await post({ action: "rename", name: "Brother Bear" }, FAN);
});

test("the author can withdraw an open idea, nobody else can", async () => {
  const r = (await post({ action: "submit", title: "Second thoughts" }, FAN)).body;
  assert.equal((await post({ action: "withdraw", id: r.id }, TIM)).status, 404);
  assert.equal((await post({ action: "withdraw", id: r.id }, FAN)).status, 200);
  assert.equal((await get("view=board")).body.ideas.some((i) => i.id === r.id), false);
});

test("the browser roles cannot reach the crowd schema or its door", async () => {
  const { db } = await makeCrowdDb();
  for (const role of ["anon", "authenticated"]) {
    await assert.rejects(db.as(role, { role }, (tx) => tx.query("select public.slop_crowd('board', '{}'::jsonb)")));
    await assert.rejects(db.as(role, { role }, (tx) => tx.query("select * from crowd.ideas")));
  }
});
