// Slop TV from OBS: the real api/whip.js and api/stream.js against PGlite, with a pretend media relay.
//   node --test tools/stream-whip.test.mjs
import test from "node:test";
import assert from "node:assert/strict";

process.env.STREAM_DEV = "pglite";
delete process.env.VERCEL; delete process.env.VERCEL_ENV; delete process.env.STREAM_OPEN_SIGNUP;

const whip = await import("../api/whip.js");
const { GET, POST } = await import("../api/stream.js");
const { setDevSfu } = await import("./stream/dev-backend.mjs");

const ORIGIN = "http://localhost:3131";
const STREAMER = "dev.streamer.fixture", NEWBIE = "dev.newbie.fixture";
const section = (kind, mid, dir = "sendonly") => `m=${kind} 9 UDP/TLS/RTP/SAVPF 96\r\nc=IN IP4 0.0.0.0\r\na=mid:${mid}\r\na=${dir}\r\n`;
const OFFER = `v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n${section("audio", "0")}${section("video", "1")}`;

// What Cloudflare would be: remembers sessions, and whether each publisher is still connected.
const relay = { sessions: new Map(), n: 0 };
const fakeSfu = {
  async newSession() { const id = `sess${String(++relay.n).padStart(28, "0")}`; relay.sessions.set(id, { alive: true, tracks: [] }); return id; },
  async publish(id, offer, tracks) { relay.sessions.get(id).tracks = tracks; return "v=0\r\no=- 9 9 IN IP4 127.0.0.1\r\ns=relay-answer\r\nt=0 0\r\n" + "a=x\r\n".repeat(5); },
  async pull(id, from, names) { return { offer: OFFER, tracks: names.map((trackName, i) => ({ trackName, mid: String(i) })) }; },
  async answer() {},
  async state(id) { return { alive: !!relay.sessions.get(id)?.alive }; },
};

const api = async (body, token) => {
  const res = await POST(new Request(`${ORIGIN}/api/stream`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", origin: ORIGIN, ...(token ? { authorization: `Bearer ${token}` } : {}) } }));
  return { status: res.status, body: await res.json() };
};
const view = async (q, token) => (await GET(new Request(`${ORIGIN}/api/stream?${q}`, { headers: token ? { authorization: `Bearer ${token}` } : {} }))).json();
const obs = (key, sdp = OFFER, type = "application/sdp") => whip.POST(new Request(`${ORIGIN}/api/whip`, { method: "POST", body: sdp, headers: { "content-type": type, ...(key ? { authorization: `Bearer ${key}` } : {}) } }));

let key;

test("the offer is read for what the encoder sends", () => {
  assert.deepEqual(whip.offeredTracks(OFFER), [{ kind: "audio", mid: "0" }, { kind: "video", mid: "1" }]);
  assert.deepEqual(whip.offeredTracks(OFFER + section("video", "2", "recvonly")).length, 2);
});

test("OBS needs the relay, a stream key, and an SDP offer", async () => {
  key = (await api({ action: "key-rotate" }, STREAMER)).body.key;
  setDevSfu(null);
  assert.equal((await obs(key)).status, 503);
  setDevSfu(fakeSfu);
  assert.equal((await obs(null)).status, 401);
  assert.equal((await obs(STREAMER)).status, 401);                           // a sign-in session is not a stream key
  assert.equal((await obs("slop_live_" + "x".repeat(43))).status, 401);
  assert.equal((await obs(key, OFFER, "application/json")).status, 415);
  assert.equal((await obs(key, "v=0\r\n" + "a=nothing\r\n".repeat(10))).status, 400);   // no video
  assert.equal((await view("view=live")).live.length, 0);
});

test("OBS goes live, viewers pull from the relay, and stopping OBS ends the stream", async () => {
  await api({ action: "channel-save", handle: "slopsmith", display_name: "Slopsmith", obs_title: "Vibe coding from OBS" }, STREAMER);
  const res = await obs(key);
  assert.equal(res.status, 201);
  assert.equal(res.headers.get("content-type"), "application/sdp");
  assert.match(await res.text(), /relay-answer/);
  const resource = res.headers.get("location");
  assert.match(resource, /^http:\/\/localhost:3131\/api\/whip\?r=[0-9a-f-]{36}$/);

  const live = (await view("view=channel&handle=slopsmith")).live;
  assert.equal(live.title, "Vibe coding from OBS");
  assert.equal(live.ingest, "whip");
  assert.equal(live.transport, "sfu");
  assert.equal(live.audio, true);
  assert.deepEqual(live.monitors, [{ id: 1, label: "Main" }]);
  assert.equal(live.sfu, undefined);                                         // the relay session never leaves the server

  const w = await api({ action: "sfu-watch", live_id: live.id, viewer: "viewer-0001-abcdefgh" });
  assert.equal(w.status, 200);
  assert.deepEqual(w.body.tracks.map((t) => t.kind).sort(), ["audio", "video"]);

  // Someone else's key cannot end it, and neither can a DELETE for an older stream.
  const del = (k, url = resource) => whip.DELETE(new Request(url, { method: "DELETE", headers: { authorization: `Bearer ${k}` } }));
  assert.equal((await del("slop_live_" + "y".repeat(43))).status, 401);
  await del(key, `${ORIGIN}/api/whip?r=00000000-0000-4000-8000-000000000000`);
  assert.ok((await view("view=channel&handle=slopsmith")).live);
  assert.equal((await del(key)).status, 200);
  assert.equal((await view("view=channel&handle=slopsmith")).live, null);
});

test("a stream whose encoder vanished is closed the next time somebody looks", async () => {
  const { devBackend } = await import("./stream/dev-backend.mjs");
  const be = await devBackend();
  const later = () => be.db.pg.query("update stream.lives set checked_at = now() - interval '1 minute', last_beat_at = now() - interval '10 minutes' where ended_at is null");
  await obs(key);
  // Nobody looked for ten minutes, but OBS is still sending: the stream stays up.
  await later();
  assert.ok((await view("view=channel&handle=slopsmith")).live);
  assert.ok((await view("view=live")).live.length === 1);
  // OBS crashed. The relay says the publisher is gone, so the next look closes the stream.
  for (const s of relay.sessions.values()) s.alive = false;
  assert.ok((await view("view=channel&handle=slopsmith")).live);              // asked the relay moments ago: not again yet
  await later();
  assert.equal((await view("view=channel&handle=slopsmith")).live, null);
  assert.equal((await view("view=live")).live.length, 0);
});

test("a channel that may not stream cannot stream from OBS either", async () => {
  const { TERMS_VERSION } = await import("../lib/stream/core.js");
  await api({ action: "accept-terms", version: TERMS_VERSION, agree: true, adult: true }, NEWBIE);
  await api({ action: "channel-save", handle: "newbie_slop", display_name: "Newbie" }, NEWBIE);
  const k = (await api({ action: "key-rotate" }, NEWBIE)).body.key;
  const res = await obs(k);
  assert.equal(res.status, 403);
  assert.match(await res.text(), /approval/);
});
