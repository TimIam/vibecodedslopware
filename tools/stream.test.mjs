// Slop TV API tests: the real api/stream.js handlers against PGlite with the real migration.
//   node --test tools/stream.test.mjs
import test from "node:test";
import assert from "node:assert/strict";

process.env.STREAM_DEV = "pglite";
delete process.env.VERCEL; delete process.env.VERCEL_ENV;
delete process.env.CLOUDFLARE_SFU_APP_ID; delete process.env.STREAM_OPEN_SIGNUP;
process.env.STREAM_P2P_VIEWERS = "2";

const { GET, POST } = await import("../api/stream.js");
const { makeStreamDb } = await import("./stream/dev-backend.mjs");
const { cleanThumb, cleanHandle, newKey, hashKey, KEY_RE, TERMS_VERSION } = await import("../lib/stream/core.js");

const ORIGIN = "http://localhost:3131";
const OWNER = "dev.owner.fixture", STREAMER = "dev.streamer.fixture", NEWBIE = "dev.newbie.fixture";
const SDP = "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n";
const viewer = (n) => `viewer-${String(n).padStart(4, "0")}-abcdefgh`;

async function get(query, token) {
  const res = await GET(new Request(`${ORIGIN}/api/stream?${query}`, { headers: token ? { authorization: `Bearer ${token}` } : {} }));
  return { status: res.status, body: res.headers.get("content-type")?.startsWith("application/json") ? await res.json() : null, res };
}
async function post(body, token, headers = {}) {
  const res = await POST(new Request(`${ORIGIN}/api/stream`, {
    method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json", origin: ORIGIN, ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  }));
  return { status: res.status, body: await res.json() };
}

test("config says how to sign in and nothing else", async () => {
  const { body } = await get("view=config");
  assert.equal(body.mode, "dev");
  assert.equal(body.relay, false);
});

test("the account views need a sign-in", async () => {
  assert.equal((await get("view=me")).status, 401);
  assert.equal((await get("view=me", "not.a.user")).status, 401);
  assert.equal((await get("view=admin", STREAMER)).status, 403);
  assert.equal((await post({ action: "key-rotate" })).status, 401);
  assert.equal((await post({ action: "go-live", title: "x", mode: "single", monitors: [{}] })).status, 401);
});

test("another site cannot drive the API", async () => {
  const r = await post({ action: "key-rotate" }, STREAMER, { origin: "https://evil.example" });
  assert.equal(r.status, 403);
});

test("handles are checked", () => {
  assert.equal(cleanHandle(" SlopKing_9 "), "slopking_9");
  assert.throws(() => cleanHandle("ab"));
  assert.throws(() => cleanHandle("admin"));
  assert.throws(() => cleanHandle("<script>"));
});

test("only a JPEG is accepted as a snapshot", () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]).toString("base64");
  assert.equal(cleanThumb(jpeg), jpeg);
  assert.equal(cleanThumb(Buffer.from("<svg onload=alert(1)>".repeat(10)).toString("base64")), null);
  assert.equal(cleanThumb("x".repeat(90000)), null);
});

test("nothing happens before the terms are agreed to, and agreeing is recorded", async () => {
  let r = await get("view=me", NEWBIE);
  assert.equal(r.body.terms, false);
  assert.equal((await post({ action: "channel-save", handle: "fresh_slop", display_name: "Fresh" }, NEWBIE)).status, 403);
  assert.equal((await post({ action: "accept-terms", version: TERMS_VERSION, agree: true }, NEWBIE)).status, 400);            // no age statement
  assert.equal((await post({ action: "accept-terms", version: "2020-01-01", agree: true, adult: true }, NEWBIE)).status, 400); // an old version
  assert.equal((await post({ action: "accept-terms", version: TERMS_VERSION, agree: true, adult: true })).status, 401);
  assert.equal((await post({ action: "accept-terms", version: TERMS_VERSION, agree: true, adult: true }, NEWBIE)).status, 200);
  assert.equal((await get("view=me", NEWBIE)).body.terms, true);
  assert.equal((await get("view=config")).body.terms, TERMS_VERSION);
});

test("a new channel waits for approval, then streams", async () => {
  let r = await post({ action: "channel-save", handle: "Fresh_Slop", display_name: "Fresh  Slop‮", bio: "hi" }, NEWBIE);
  assert.equal(r.status, 200);
  r = await get("view=me", NEWBIE);
  assert.deepEqual(r.body.channel, { handle: "fresh_slop", display_name: "Fresh Slop", bio: "hi", obs_title: "", approved: false, banned: false });
  assert.equal(r.body.moderator, false);

  r = await post({ action: "channel-save", handle: "slopsmith", display_name: "Thief" }, NEWBIE);
  assert.equal(r.status, 409);

  r = await post({ action: "go-live", title: "First", mode: "single", monitors: [{ label: "Main" }] }, NEWBIE);
  assert.equal(r.status, 403);
  assert.match(r.body.error, /approval/);

  assert.equal((await post({ action: "admin-set", handle: "fresh_slop", approved: true }, NEWBIE)).status, 403);
  assert.equal((await post({ action: "admin-set", handle: "fresh_slop", approved: true }, OWNER)).status, 200);
  r = await post({ action: "go-live", title: "First", mode: "single", monitors: [{ label: "Main" }] }, NEWBIE);
  assert.equal(r.status, 200);
  assert.equal(r.body.transport, "p2p");
  assert.equal((await post({ action: "end" }, NEWBIE)).status, 200);
});

test("stream keys: shown once, stored hashed, rotate and revoke", async () => {
  let r = await post({ action: "key-rotate" }, STREAMER);
  assert.equal(r.status, 200);
  const key1 = r.body.key;
  assert.match(key1, KEY_RE);
  r = await get("view=me", STREAMER);
  assert.equal(r.body.key.hint, key1.slice(-4));
  assert.ok(!JSON.stringify(r.body).includes(key1));

  // The key alone is enough to go live, with no session.
  r = await post({ action: "go-live", title: "Keyed", mode: "multi", monitors: [{ label: "Code" }, { label: "Game" }], audio: true }, key1);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.monitors, [{ id: 1, label: "Code" }, { id: 2, label: "Game" }]);

  // Rotating kills the old key at once.
  const key2 = (await post({ action: "key-rotate" }, STREAMER)).body.key;
  assert.notEqual(key1, key2);
  assert.equal((await post({ action: "end" }, key1)).status, 401);
  assert.equal((await post({ action: "end" }, key2)).status, 200);
  assert.equal((await post({ action: "key-revoke" }, STREAMER)).status, 200);
  assert.equal((await post({ action: "end" }, key2)).status, 401);
  assert.equal((await post({ action: "end" }, newKey().key)).status, 401);
});

test("a single-monitor stream has one monitor; multi has two to four", async () => {
  const go = (mode, n) => post({ action: "go-live", title: "t", mode, monitors: Array.from({ length: n }, () => ({})) }, STREAMER);
  assert.equal((await go("single", 2)).status, 400);
  assert.equal((await go("multi", 1)).status, 400);
  assert.equal((await go("multi", 5)).status, 400);
  assert.equal((await go("cinema", 1)).status, 400);
});

test("watching: offer in, answer out, viewers counted, cap enforced", async () => {
  let r = await post({ action: "go-live", title: "Building <b>slop</b>", mode: "multi", monitors: [{ label: "Left" }, { label: "Right" }] }, STREAMER);
  const live = r.body.live_id;

  r = await get("view=live");
  const row = r.body.live.find((l) => l.handle === "slopsmith");
  assert.equal(row.title, "Building <b>slop</b>");      // stored as text; the pages render it with textContent
  assert.equal(row.monitors.length, 2);
  assert.equal(row.sfu, undefined);

  r = await get("view=channel&handle=slopsmith");
  assert.equal(r.body.live.id, live);
  assert.equal(r.body.live.cap, 2);
  assert.equal((await get("view=channel&handle=nobody_here")).status, 404);

  r = await post({ action: "watch", live_id: live, viewer: viewer(1), offer: SDP });
  assert.equal(r.status, 200);
  const signal = r.body.signal_id;
  assert.equal((await get(`view=signal&id=${signal}`)).body.answer, null);

  // Only the broadcaster collects offers, and each offer is handed over once.
  assert.equal((await post({ action: "beat", live_id: live }, NEWBIE)).status, 404);
  r = await post({ action: "beat", live_id: live }, STREAMER);
  assert.deepEqual(r.body.signals.map((s) => s.id), [signal]);
  assert.deepEqual((await post({ action: "beat", live_id: live }, STREAMER)).body.signals, []);

  assert.equal((await post({ action: "answer", signal_id: signal, answer: SDP }, NEWBIE)).body.ok, false);
  assert.equal((await post({ action: "answer", signal_id: signal, answer: SDP }, STREAMER)).body.ok, true);
  assert.equal((await get(`view=signal&id=${signal}`)).body.answer, SDP);

  assert.equal((await post({ action: "ping", live_id: live, viewer: viewer(1) })).body.viewers, 1);
  assert.equal((await post({ action: "ping", live_id: live, viewer: viewer(2) })).body.viewers, 2);
  assert.equal((await post({ action: "watch", live_id: live, viewer: viewer(3), offer: SDP })).status, 503);
  assert.equal((await post({ action: "watch", live_id: live, viewer: viewer(1), offer: SDP })).status, 200);   // a reconnect is not a new viewer
  assert.equal((await post({ action: "watch", live_id: live, viewer: "short", offer: SDP })).status, 400);
  assert.equal((await post({ action: "watch", live_id: live, viewer: viewer(1), offer: "hello" })).status, 400);
});

test("snapshots are served as JPEG", async () => {
  const me = (await get("view=me", STREAMER)).body;
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]).toString("base64");
  await post({ action: "beat", live_id: me.live.id, thumb: jpeg }, STREAMER);
  const { res } = await get(`view=thumb&live=${me.live.id}`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/jpeg");
});

test("reports reach moderators; a ban ends the stream and kills the key", async () => {
  const key = (await post({ action: "key-rotate" }, STREAMER)).body.key;
  assert.equal((await post({ action: "report", handle: "slopsmith", reason: "  not slop enough " })).status, 200);
  assert.equal((await post({ action: "report", handle: "slopsmith", reason: "" })).status, 400);
  let r = await get("view=admin", OWNER);
  assert.equal(r.body.reports[0].reason, "not slop enough");
  assert.ok(r.body.channels.find((c) => c.handle === "slopsmith").live);

  assert.equal((await post({ action: "admin-set", handle: "slopsmith", banned: true }, OWNER)).status, 200);
  const me = (await get("view=me", STREAMER)).body;
  assert.equal(me.live, null);
  assert.equal(me.key, null);
  assert.equal((await post({ action: "end" }, key)).status, 401);
  assert.equal((await post({ action: "go-live", title: "t", mode: "single", monitors: [{}] }, STREAMER)).status, 403);
  assert.equal((await get("view=channel&handle=slopsmith")).status, 404);
  assert.ok(!(await get("view=live")).body.live.some((l) => l.handle === "slopsmith"));
  await post({ action: "admin-set", handle: "slopsmith", banned: false }, OWNER);
});

test("chat: signed-in people talk while the stream is live; the streamer moderates", async () => {
  const say = (body, token, handle = "slopsmith") => post({ action: "chat-send", handle, body }, token);
  assert.equal((await say("hello", NEWBIE)).status, 409);                    // not live yet
  await post({ action: "go-live", title: "Chatty", mode: "single", monitors: [{}] }, STREAMER);
  assert.equal((await say("hello")).status, 401);                             // signed out
  assert.equal((await say("hello", OWNER)).status, 403);                      // no handle yet
  assert.equal((await say("   ", NEWBIE)).status, 400);

  let r = await say("  <img src=x onerror=alert(1)>  hi\u202e ", NEWBIE);
  assert.equal(r.status, 200);
  assert.equal(r.body.handle, "fresh_slop");
  assert.equal(r.body.body, "<img src=x onerror=alert(1)> hi");               // kept as text; pages use textContent
  const first = r.body.id;
  r = await say("welcome", STREAMER);
  assert.equal(r.body.owner, true);

  r = await get("view=chat&handle=slopsmith&after=0");
  assert.deepEqual(r.body.messages.map((m) => m.handle), ["fresh_slop", "slopsmith"]);
  assert.equal(r.body.live, true);
  assert.equal((await get(`view=chat&handle=slopsmith&after=${first}`)).body.messages.length, 1);
  assert.equal((await get("view=chat&handle=slopsmith&after=x")).status, 404);

  // Only the streamer (or a site moderator) removes messages.
  assert.equal((await post({ action: "chat-mod", handle: "slopsmith", id: r.body.messages[1].id, do: "delete" }, NEWBIE)).status, 403);
  assert.equal((await post({ action: "chat-mod", handle: "slopsmith", id: first, do: "timeout" }, STREAMER)).status, 200);
  r = await get("view=chat&handle=slopsmith&after=0");
  assert.deepEqual(r.body.messages.map((m) => m.handle), ["slopsmith"]);
  assert.deepEqual(r.body.gone, [first]);
  assert.equal((await say("still here?", NEWBIE)).status, 403);
  assert.deepEqual((await get("view=chat-bans", STREAMER)).body.bans.map((b) => b.handle), ["fresh_slop"]);
  assert.equal((await post({ action: "chat-unban", target: "fresh_slop" }, STREAMER)).body.ok, true);
  r = await say("back", NEWBIE);
  assert.equal(r.status, 200);
  assert.equal((await post({ action: "chat-mod", handle: "slopsmith", id: r.body.id, do: "delete" }, OWNER)).status, 200);   // site moderator

  // Five messages in ten seconds, then wait.
  const burst = [];
  for (let i = 0; i < 6; i++) burst.push((await say(`spam ${i}`, STREAMER)).status);
  assert.ok(burst.includes(429));
  await post({ action: "end" }, STREAMER);
});

test("three copyright strikes suspend a channel", async () => {
  const strike = () => post({ action: "admin-set", handle: "fresh_slop", strike: true }, OWNER);
  assert.equal((await post({ action: "admin-set", handle: "fresh_slop", strike: true }, STREAMER)).status, 403);
  await post({ action: "go-live", title: "Borrowed film", mode: "single", monitors: [{}] }, NEWBIE);
  await strike();
  let me = (await get("view=me", NEWBIE)).body;
  assert.equal(me.live, null);                 // a strike ends the stream
  assert.equal(me.channel.banned, false);
  await strike(); await strike();
  me = (await get("view=me", NEWBIE)).body;
  assert.equal(me.channel.banned, true);
  assert.equal((await get("view=admin", OWNER)).body.channels.find((c) => c.handle === "fresh_slop").strikes, 3);
  await post({ action: "admin-set", handle: "fresh_slop", banned: false }, OWNER);
  assert.equal((await get("view=admin", OWNER)).body.channels.find((c) => c.handle === "fresh_slop").strikes, 0);
});

test("the database refuses everyone but the server", async () => {
  const { db, call } = await makeStreamDb();
  const as = (role, sql) => db.as(role, { role, sub: "00000000-0000-4000-8000-0000000000b1" }, (tx) => tx.query(sql));
  for (const role of ["anon", "authenticated"]) {
    await assert.rejects(as(role, "select public.slop_stream('live_list', '{}'::jsonb)"), /permission denied/);
    await assert.rejects(as(role, "select * from stream.keys"), /permission denied/);
    await assert.rejects(as(role, "select stream.api('live_list', '{}'::jsonb)"), /permission denied/);
  }
  assert.deepEqual(await call("live_list"), { live: [] });
});

test("a stream with no heartbeat is closed", async () => {
  const { db, call } = await makeStreamDb();
  const id = "00000000-0000-4000-8000-0000000000c1";
  await db.addUser({ id });
  await call("accept_terms", { user_id: id, terms: TERMS_VERSION });
  await call("channel_save", { user_id: id, handle: "ghost", display_name: "Ghost", auto_approve: true, terms: TERMS_VERSION });
  const { live_id } = await call("go_live", { user_id: id, title: "boo", mode: "single", monitors: [{ id: 1, label: "M" }], transport: "p2p", terms: TERMS_VERSION });
  assert.equal((await call("live_list")).live.length, 1);
  await db.pg.query("update stream.lives set last_beat_at = now() - interval '2 minutes' where id = $1", [live_id]);
  assert.equal((await call("live_list")).live.length, 0);
  assert.deepEqual(await call("beat", { user_id: id, live_id }), { ended: true, reason: "timeout" });
});

test("rate limits count per bucket", async () => {
  const { call } = await makeStreamDb();
  const hits = [];
  for (let i = 0; i < 4; i++) hits.push(await call("rate", { bucket: "t:x", limit: 3, secs: 3600 }));
  assert.deepEqual(hits, [true, true, true, false]);
  assert.equal(await call("rate", { bucket: "t:y", limit: 3, secs: 3600 }), true);
  assert.equal(hashKey("a").length, 64);
});
