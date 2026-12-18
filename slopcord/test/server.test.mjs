// node --test test/server.test.mjs      Real server, throwaway data folder, several signed-in people.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import WebSocket from "ws";
import { createApp } from "../server/app.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "slopcord-test-"));
let app, base, host;

before(async () => {
  app = createApp({ dir, env: { SLOPCORD_MIN_FREE_GB: "0" }, log: (e) => console.error(e) });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  host = `localhost:${app.server.address().port}`;
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => { for (const p of people) p.ws?.terminate(); await app.close(); fs.rmSync(dir, { recursive: true, force: true }); });

// fetch() won't let us set Host, Origin or Sec-Fetch-Site, and those are part of what's being tested.
function raw(method, p, { headers = {}, body } = {}) {
  return new Promise((done, bad) => {
    const r = http.request(base + p, { method, headers: { Host: host, ...headers } }, (res) => {
      const parts = [];
      res.on("data", (c) => parts.push(c)).on("end", () => {
        const buf = Buffer.concat(parts);
        let json; try { json = JSON.parse(buf); } catch {}
        done({ status: res.statusCode, headers: res.headers, buf, json });
      });
    }).on("error", bad);
    r.end(body);
  });
}

const people = [];
class Person {
  constructor() { people.push(this); this.events = []; }
  async call(method, p, body, headers = {}) {
    const r = await raw(method, "/api" + p, {
      headers: { ...(this.cookie && { Cookie: this.cookie }), ...(body && { "Content-Type": "application/json" }), Origin: `http://${host}`, ...headers },
      body: body && JSON.stringify(body),
    });
    const c = r.headers["set-cookie"]?.[0];
    if (c) this.cookie = c.split(";")[0];
    return r;
  }
  async ok(...a) { const r = await this.call(...a); assert.equal(r.status, 200, `${a[0]} ${a[1]} → ${r.status} ${r.buf}`); return r.json; }
  async no(status, ...a) { const r = await this.call(...a); assert.equal(r.status, status, `${a[0]} ${a[1]} → ${r.status} ${r.buf}`); return r.json.error; }
  connect() {
    this.ws = new WebSocket(base.replace("http", "ws") + "/live", { headers: { Cookie: this.cookie, Origin: `http://${host}`, Host: host } });
    this.ws.on("message", (m) => this.events.push(JSON.parse(m)));
    return this.next("hello");
  }
  send(ev) { this.ws.send(JSON.stringify(ev)); }
  async next(t, test = () => true) {           // first matching event, past or future; consumed once seen
    for (let i = 0; i < 200; i++) {
      const at = this.events.findIndex((e) => e.t === t && test(e));
      if (at >= 0) return this.events.splice(at, 1)[0];
      await new Promise((r) => setTimeout(r, 10));
    }
    assert.fail(`no "${t}" event arrived`);
  }
  async never(t, test = () => true) { await new Promise((r) => setTimeout(r, 120)); assert.ok(!this.events.some((e) => e.t === t && test(e)), `unexpected "${t}"`); }
  async upload(buf, name = "a.bin", type = "application/octet-stream") {
    const { id } = await this.ok("POST", "/uploads", { name, type, size: buf.length });
    const r = await raw("PUT", `/api/uploads/${id}?at=0`, { headers: { Cookie: this.cookie, Origin: `http://${host}` }, body: buf });
    assert.equal(r.status, 200, String(r.buf));
    return id;
  }
  file(id, headers = {}, q = "") { return raw("GET", `/f/${id}/x${q}`, { headers: { Cookie: this.cookie || "", ...headers } }); }
}

const ann = new Person(), bob = new Person(), cat = new Person(), eve = new Person();
let guild, general, voice, code;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("the first account can only be made at the computer itself", async () => {
  const me = { username: "ann", password: "correct horse", name: "Ann" };
  await ann.no(403, "POST", "/register", me, { "X-Forwarded-For": "8.8.8.8" });
  await ann.no(403, "POST", "/register", me, { "CF-Connecting-IP": "8.8.8.8" });
  const evil = await raw("POST", "/api/register", { headers: { Host: "evil.example", Origin: "http://evil.example", "Content-Type": "application/json" }, body: JSON.stringify(me) });
  assert.equal(evil.status, 403);
  ann.id = (await ann.ok("POST", "/register", me)).id;
  assert.match(ann.cookie, /^slop_sid=/);
});

test("after that, an invite is needed", async () => {
  await eve.no(404, "POST", "/register", { username: "eve", password: "password1" });
  guild = (await ann.ok("POST", "/guilds", { name: "The Shed" })).id;
  const hello = await ann.connect();
  const g = hello.guilds[0];
  assert.equal(g.role, "owner");
  general = g.channels.find((c) => c.type === "text").id;
  voice = g.channels.find((c) => c.type === "voice").id;
  code = (await ann.ok("POST", `/guilds/${guild}/invites`, {})).code;
  assert.equal((await eve.ok("GET", `/invites/${code}`)).name, "The Shed");
  bob.id = (await bob.ok("POST", "/register", { username: "Bob", password: "password1", name: "Bob", invite: code })).id;
  assert.equal((await ann.next("message", (e) => e.message.kind === "join")).message.author, bob.id);
  await eve.no(409, "POST", "/register", { username: "BOB", password: "password1", invite: code });
  await eve.no(400, "POST", "/register", { username: "eve", password: "short", invite: code });
  await bob.connect();
});

test("sign in, wrong passwords, and guessing too often", async () => {
  const p = new Person();
  await p.ok("POST", "/login", { username: "BOB", password: "password1" });
  for (let i = 0; i < 7; i++) await p.no(401, "POST", "/login", { username: "bob", password: "nope" + i });
  await p.no(429, "POST", "/login", { username: "bob", password: "password1" });
  await new Person().ok("POST", "/login", { username: "bob", password: "password1" }, { "X-Forwarded-For": "9.9.9.9" });
});

test("other websites can't act as you", async () => {
  await bob.no(403, "POST", "/guilds", { name: "x" }, { Origin: "https://evil.example" });
  const ws = new WebSocket(base.replace("http", "ws") + "/live", { headers: { Cookie: bob.cookie, Origin: "https://evil.example", Host: host } });
  await assert.rejects(new Promise((r, x) => ws.on("open", r).on("error", x)));
  const form = await raw("POST", "/api/guilds", { headers: { Cookie: bob.cookie, "Content-Type": "text/plain" }, body: "{}" });
  assert.equal(form.status, 415);
});

test("messages arrive live, with mentions, replies, edits and deletes", async () => {
  const { id } = await ann.ok("POST", `/channels/${general}/messages`, { body: `hi <@${bob.id}>`, nonce: "n1" });
  const got = await bob.next("message", (e) => e.message.id === id);
  assert.equal(got.ping, true);
  assert.equal(got.nonce, undefined);
  assert.equal((await ann.next("message", (e) => e.message.id === id)).nonce, "n1");

  const re = (await bob.ok("POST", `/channels/${general}/messages`, { body: "yo", reply: id })).id;
  const r = await ann.next("message", (e) => e.message.id === re);
  assert.equal(r.message.reply.id, id);
  assert.equal(r.ping, true);

  await bob.no(403, "PATCH", `/messages/${id}`, { body: "hacked" });
  await ann.ok("PATCH", `/messages/${id}`, { body: "hello all" });
  assert.equal((await bob.next("edit")).message.body, "hello all");
  await bob.no(403, "DELETE", `/messages/${id}`);
  await ann.ok("DELETE", `/messages/${re}`);             // the owner can remove anyone's
  assert.equal((await bob.next("delete")).id, re);
  await bob.no(400, "POST", `/channels/${general}/messages`, { body: "   " });
});

test("long messages are free", async () => {
  await bob.ok("POST", `/channels/${general}/messages`, { body: "x".repeat(20_000) });
  await bob.no(400, "POST", `/channels/${general}/messages`, { body: "x".repeat(20_001) });
});

test("someone outside the server sees none of it", async () => {
  const other = (await ann.ok("POST", "/guilds", { name: "Elsewhere" })).id;
  const c2 = (await ann.ok("POST", `/guilds/${other}/invites`, {})).code;
  eve.id = (await eve.ok("POST", "/register", { username: "eve", password: "password1", invite: c2 })).id;
  const hello = await eve.connect();
  assert.deepEqual(hello.guilds.map((g) => g.id), [other]);
  assert.ok(!hello.users[bob.id], "strangers aren't listed");
  await eve.no(404, "GET", `/channels/${general}/messages`);
  await eve.no(404, "POST", `/channels/${general}/messages`, { body: "boo" });
  await eve.no(404, "GET", `/search?q=hello&channel=${general}`);
  await eve.no(404, "GET", `/search?q=hello&guild=${guild}`);
  await eve.no(404, "PATCH", `/guilds/${guild}`, { name: "mine" });
  await eve.no(403, "POST", "/dms", { users: [bob.id] });
  const { id } = await ann.ok("POST", `/channels/${general}/messages`, { body: "secret" });
  await eve.never("message", (e) => e.message.channel === general);
  await eve.no(404, "PUT", `/messages/${id}/react`, { emoji: "👍", on: true });
});

test("members can't do mod things; mods can; only the owner hands out roles", async () => {
  await bob.no(403, "POST", `/guilds/${guild}/channels`, { type: "text", name: "x" });
  await bob.no(403, "PATCH", `/guilds/${guild}/members/${bob.id}`, { role: "owner" });
  await bob.no(403, "DELETE", `/guilds/${guild}/members/${ann.id}`);
  await bob.no(403, "DELETE", `/guilds/${guild}`);
  await ann.ok("PATCH", `/guilds/${guild}/members/${bob.id}`, { role: "mod" });
  const made = (await bob.ok("POST", `/guilds/${guild}/channels`, { type: "text", name: "Mod Talk", private: true })).id;
  assert.equal((await ann.next("guild", (e) => e.guild.channels.some((c) => c.id === made))).guild.channels.find((c) => c.id === made).name, "mod-talk");
  await bob.no(403, "DELETE", `/guilds/${guild}/members/${ann.id}?ban=1`);
  await ann.ok("PATCH", `/guilds/${guild}/members/${bob.id}`, { role: "member" });
  await bob.no(404, "GET", `/channels/${made}/messages`);
  const { id } = await ann.ok("POST", `/channels/${made}/messages`, { body: `psst <@${bob.id}>` });
  await bob.never("message", (e) => e.message.id === id);
  assert.equal(app.ctx.db.get("SELECT count(*) AS n FROM mentions WHERE message = ?", id).n, 0);
});

test("locked channels: everyone reads, mods write", async () => {
  const { id } = await ann.ok("POST", `/guilds/${guild}/channels`, { type: "text", name: "news", locked: true });
  await bob.ok("GET", `/channels/${id}/messages`);
  await bob.no(403, "POST", `/channels/${id}/messages`, { body: "hi" });
  await ann.ok("POST", `/channels/${id}/messages`, { body: "news!" });
});

test("files: pieces, resuming, ranges, and only for people in the channel", async () => {
  const data = Buffer.alloc(3_000_000, "slop");
  const { id } = await bob.ok("POST", "/uploads", { name: "démo \"1\".bin", type: "text/html", size: data.length });
  const put = (at, buf, who = bob) => raw("PUT", `/api/uploads/${id}?at=${at}`, { headers: { Cookie: who.cookie, Origin: `http://${host}` }, body: buf });
  assert.equal((await put(0, data.subarray(0, 1_000_000), eve)).status, 404);
  assert.equal((await put(0, data.subarray(0, 1_000_000))).json.got, 1_000_000);
  const again = await put(0, data.subarray(0, 1_000_000));
  assert.deepEqual([again.status, again.json.got], [409, 1_000_000]);
  await bob.no(400, "POST", `/channels/${general}/messages`, { files: [id] });       // not finished
  assert.equal((await put(1_000_000, Buffer.concat([data.subarray(1_000_000), Buffer.from("!")]))).status, 400);
  assert.equal((await put(1_000_000, data.subarray(1_000_000))).json.done, true);
  await ann.no(400, "POST", `/channels/${general}/messages`, { files: [id] });       // someone else's
  assert.equal((await ann.file(id)).status, 404);                                     // not sent yet
  const msg = (await bob.ok("POST", `/channels/${general}/messages`, { files: [id] })).id;

  const r = await ann.file(id);
  assert.ok(r.buf.equals(data));
  assert.equal(r.headers["content-type"], "application/octet-stream", "a web page must never open in place");
  assert.match(r.headers["content-disposition"], /^attachment/);
  const part = await ann.file(id, { Range: "bytes=4-7" });
  assert.deepEqual([part.status, String(part.buf), part.headers["content-range"]], [206, "slop", `bytes 4-7/${data.length}`]);
  assert.equal((await eve.file(id)).status, 404);
  assert.equal((await new Person().file(id)).status, 404);

  await bob.ok("DELETE", `/messages/${msg}`);
  assert.equal((await ann.file(id)).status, 404);
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(!fs.existsSync(path.join(dir, "files", id)), "deleting the message frees the disk");
});

test("custom emoji and stickers work in every server and DM, like the paid tier", async () => {
  const pic = await ann.upload(PNG, "blob.png", "image/png");
  await bob.no(403, "POST", `/guilds/${guild}/emoji`, { kind: "emoji", name: "blob", file: pic });
  await ann.ok("POST", `/guilds/${guild}/emoji`, { kind: "emoji", name: "blob", file: pic });
  const html = await ann.upload(Buffer.from("<script>"), "x.html", "text/html");
  await ann.no(400, "POST", `/guilds/${guild}/emoji`, { kind: "emoji", name: "bad", file: html });
  const sheet = await ann.upload(PNG, "s.png", "image/png");
  await ann.ok("POST", `/guilds/${guild}/emoji`, { kind: "sticker", name: "wave", file: sheet });

  const dm = (await bob.ok("POST", "/dms", { users: [ann.id] })).id;
  const { id } = await bob.ok("POST", `/channels/${dm}/messages`, { sticker: sheet });
  assert.deepEqual((await ann.next("message", (e) => e.message.id === id)).message.sticker, { name: "wave", file: sheet });
  await ann.ok("PUT", `/messages/${id}/react`, { emoji: `<:blob:${pic}>`, on: true });
  assert.equal((await bob.next("reactions")).reactions[0].users[0], ann.id);

  const theirs = (await ann.call("GET", `/guilds/${guild}/invites`)).json && app.ctx.db.get("SELECT c.id FROM channels c JOIN guilds g ON g.id = c.guild WHERE g.name = 'Elsewhere' AND c.type = 'text'").id;
  await eve.no(403, "POST", `/channels/${theirs}/messages`, { sticker: sheet });
  const m = (await eve.ok("POST", `/channels/${theirs}/messages`, { body: "x" })).id;
  await eve.no(403, "PUT", `/messages/${m}/react`, { emoji: `<:blob:${pic}>`, on: true });
  await ann.ok("PUT", `/messages/${m}/react`, { emoji: `<:blob:${pic}>`, on: true });   // Ann carries it over
  await eve.ok("PUT", `/messages/${m}/react`, { emoji: `<:blob:${pic}>`, on: true });   // and then Eve can join in
  assert.equal((await eve.file(pic)).status, 200);
  for (const bad of ["<script>", "hello", "12", "", "<:blob:nope>"]) assert.ok((await ann.call("PUT", `/messages/${m}/react`, { emoji: bad, on: true })).status >= 400, bad);
});

test("direct messages: reused, countable, blockable", async () => {
  const a = (await ann.ok("POST", "/dms", { users: [bob.id] })).id;
  assert.equal((await bob.ok("POST", "/dms", { users: [ann.id] })).id, a);
  await bob.ok("POST", `/channels/${a}/messages`, { body: "one" });
  const hello = app.ctx.hello(ann.id);
  assert.ok(hello.pings[a] >= 1);
  ann.send({ t: "read", channel: a, last: 1e9 });
  assert.equal((await ann.next("read", (e) => e.channel === a)).pings, 0);
  await ann.ok("PUT", `/blocks/${bob.id}`);
  await bob.no(403, "POST", `/channels/${a}/messages`, { body: "two" });
  await ann.ok("DELETE", `/blocks/${bob.id}`);
  await bob.ok("POST", `/channels/${a}/messages`, { body: "three" });
  await eve.no(404, "GET", `/channels/${a}/messages`);
});

test("group messages: add, rename, leave", async () => {
  cat.id = (await cat.ok("POST", "/register", { username: "cat", password: "password1", invite: code })).id;
  await cat.connect();
  const g = (await ann.ok("POST", "/dms", { users: [bob.id, cat.id], name: "trio" })).id;
  await cat.next("dm", (e) => e.dm.id === g);
  await cat.ok("PATCH", `/channels/${g}`, { name: "the trio" });
  await cat.ok("POST", `/dms/${g}/leave`);
  await cat.no(404, "GET", `/channels/${g}/messages`);
  await bob.no(403, "POST", `/dms/${g}/people`, { user: eve.id });
});

test("search only finds what you can see, and survives odd input", async () => {
  await ann.ok("POST", `/channels/${general}/messages`, { body: "the zeppelin lands at noon" });
  const hit = await bob.ok("GET", `/search?guild=${guild}&q=${encodeURIComponent("zepp noon")}`);
  assert.equal(hit.messages.length, 1);
  const hidden = await bob.ok("GET", `/search?guild=${guild}&q=psst`);
  assert.equal(hidden.messages.length, 0, "private channel");
  for (const q of ['"', "a OR b*", "NEAR(", "'; drop table users", "-"]) await bob.ok("GET", `/search?guild=${guild}&q=${encodeURIComponent(q)}`);
});

test("history pages in both directions", async () => {
  const c = (await ann.ok("POST", `/guilds/${guild}/channels`, { type: "text", name: "long" })).id;
  for (let i = 0; i < 120; i++) app.ctx.db.run("INSERT INTO messages (channel, author, body, at) VALUES (?,?,?,?)", c, ann.id, "m" + i, i);
  const last = await bob.ok("GET", `/channels/${c}/messages`);
  assert.deepEqual([last.messages.length, last.messages.at(-1).body, last.older, last.newer], [50, "m119", true, false]);
  const prev = await bob.ok("GET", `/channels/${c}/messages?before=${last.messages[0].id}`);
  assert.equal(prev.messages.at(-1).body, "m69");
  const mid = await bob.ok("GET", `/channels/${c}/messages?around=${prev.messages[20].id}`);
  assert.deepEqual([mid.older, mid.newer, mid.messages.some((m) => m.id === prev.messages[20].id)], [true, true, true]);
});

test("calls: join, signalling stays inside the call, kicked means out", async () => {
  bob.send({ t: "voice-join", channel: voice, sid: "b1", state: { mic: "s1" } });
  await ann.next("voice", (e) => e.people[bob.id]?.sid === "b1");
  ann.send({ t: "signal", to: bob.id, data: { x: 1 } });                             // not in the call yet
  await bob.never("signal");
  ann.send({ t: "voice-join", channel: voice, sid: "a1", state: {} });
  await bob.next("voice", (e) => e.people[ann.id]);
  ann.send({ t: "signal", to: bob.id, data: { x: 2 } });
  const s = await bob.next("signal");
  assert.deepEqual([s.from, s.sid, s.data.x], [ann.id, "a1", 2]);
  eve.send({ t: "voice-join", channel: voice, sid: "e1", state: {} });
  await ann.never("voice", (e) => e.people[eve.id]);

  // A dropped connection keeps its seat, and the same tab can sit back down.
  bob.ws.terminate();
  await new Promise((r) => setTimeout(r, 100));
  const back = await bob.connect();
  assert.equal(back.voice[voice][bob.id].sid, "b1");
  bob.send({ t: "voice-join", channel: voice, sid: "b1", state: { mute: true } });
  await ann.next("voice", (e) => e.people[bob.id]?.mute === true);

  await ann.ok("DELETE", `/guilds/${guild}/members/${bob.id}?ban=1`);
  await bob.next("voice-out");
  await bob.next("guild-gone");
  await bob.no(403, "POST", `/invites/${code}`);
  await ann.ok("DELETE", `/guilds/${guild}/bans/${bob.id}`);
  await bob.ok("POST", `/invites/${code}`);
});

test("profiles are free to dress up, and replaced pictures are cleaned away", async () => {
  const a1 = await bob.upload(PNG, "a.gif", "image/gif"), a2 = await bob.upload(PNG, "b.png", "image/png");
  await bob.ok("PATCH", "/me", { avatar: a1, c1: "#FF0000", c2: "#00ff00", status: "eating", bio: "hello" });
  const u = (await ann.next("user", (e) => e.user.id === bob.id)).user;
  assert.deepEqual([u.avatar, u.c1, u.status, u.pass], [a1, "#ff0000", "eating", undefined]);
  await bob.no(400, "PATCH", "/me", { c1: "red;}" });
  await bob.ok("PATCH", "/me", { avatar: a2 });
  app.ctx.db.run("UPDATE files SET created = 0");
  app.sweep();
  assert.equal((await ann.file(a1)).status, 404);
  assert.equal((await ann.file(a2)).status, 200);
});

test("invisible looks offline to everyone else", async () => {
  await cat.ok("PATCH", "/me", { presence: "invisible" });
  assert.equal((await ann.next("presence", (e) => e.user === cat.id && e.presence === "offline")).presence, "offline");
  assert.ok(!app.ctx.hello(ann.id).online[cat.id]);
});

test("invites: limits, custom codes, revoking", async () => {
  const one = (await ann.ok("POST", `/guilds/${guild}/invites`, { max: 1, code: "the-shed" })).code;
  await cat.no(403, "POST", `/guilds/${guild}/invites`, { code: "cats" });
  await ann.no(409, "POST", `/guilds/${guild}/invites`, { code: "THE-SHED" });
  await eve.ok("POST", `/invites/${one}`);
  await new Person().no(404, "POST", "/register", { username: "late", password: "password1", invite: one });
  await cat.no(403, "DELETE", `/invites/${code}`);
  await ann.ok("DELETE", `/invites/${code}`);
  await new Person().no(404, "GET", `/invites/${code}`);
});

test("changing a password signs out everywhere else", async () => {
  const p = new Person();
  await p.ok("POST", "/login", { username: "cat", password: "password1" });
  await cat.no(403, "POST", "/me/password", { current: "wrong", next: "password2" });
  await cat.ok("POST", "/me/password", { current: "password1", next: "password2" });
  await p.no(401, "GET", `/guilds/${guild}/bans`);
  await cat.ok("GET", `/channels/${general}/messages`);
});

test("handing over and deleting a server", async () => {
  await ann.no(400, "POST", `/guilds/${guild}/leave`);
  await ann.ok("PATCH", `/guilds/${guild}/members/${bob.id}`, { role: "owner" });
  await ann.no(403, "DELETE", `/guilds/${guild}`);
  await bob.ok("DELETE", `/guilds/${guild}`);
  await ann.next("guild-gone", (e) => e.guild === guild);
  assert.equal(app.ctx.db.get("SELECT count(*) AS n FROM messages WHERE channel = ?", general).n, 0);
});

test("static files: no climbing out of the folder", async () => {
  for (const p of ["/../server/app.mjs", "/..%2fserver%2fapp.mjs", "/%2e%2e/package.json", "/js/..%5c..%5cpackage.json", "/%"]) assert.ok((await raw("GET", p)).status >= 400, p);
});
