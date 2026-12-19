// Everything the client knows, the connection that keeps it current, and questions to ask of it.
import { store, toast } from "./util.js";

export const S = {
  me: null, users: {}, guilds: [], dms: [], online: {}, reads: {}, pings: {}, voice: {}, blocks: new Set(), ice: [], maxUpload: null, myPresence: "online",
  view: { guild: null, channel: null },        // guild null is the direct messages home
  connected: false,
};

// --- events: on("message", fn); emit("paint", "side") ------------------------------------------------
const subs = new Map();
export const on = (t, fn) => { for (const k of t.split(" ")) subs.set(k, [...(subs.get(k) || []), fn]); };
export const emit = (t, ...a) => { for (const fn of subs.get(t) || []) fn(...a); };
// Several changes in one go repaint a region once.
const dirty = new Set();
export const paint = (...regions) => { if (!dirty.size) queueMicrotask(() => { const d = [...dirty]; dirty.clear(); d.forEach((r) => emit("paint:" + r)); }); regions.forEach((r) => dirty.add(r)); };

// --- requests --------------------------------------------------------------------------------------------
export async function api(method, path, body) {
  let r;
  try { r = await fetch("/api" + path, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body && JSON.stringify(body) }); }
  catch { throw new Error("Can't reach the server."); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || "Something went wrong."), { status: r.status });
  return d;
}

const CHUNK = 8 * 1024 * 1024, RETRIES = 6;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// Sends a file in pieces and picks up where it left off after a dropped connection. Resolves to its id.
export function upload(file, { type = file.type, w, h, progress = () => {} } = {}) {
  let xhr, id, stopped = false;
  const piece = (at) => new Promise((done, bad) => {
    xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/uploads/${id}?at=${at}`);
    xhr.upload.onprogress = (e) => progress((at + e.loaded) / file.size);
    xhr.onload = () => { let d = {}; try { d = JSON.parse(xhr.responseText); } catch {} (xhr.status === 200 || (xhr.status === 409 && d.got != null) ? done(d.got) : bad(Object.assign(new Error(d.error || "Upload failed."), { fatal: xhr.status >= 400 && xhr.status < 500 && xhr.status !== 409 }))); };
    xhr.onerror = xhr.onabort = () => bad(new Error("Upload interrupted."));
    xhr.send(file.slice(at, at + CHUNK));
  });
  const run = (async () => {
    ({ id } = await api("POST", "/uploads", { name: file.name || "file", type, size: file.size, w, h }));
    let at = 0, tries = 0;
    while (at < file.size) {
      if (stopped) throw new Error("Cancelled");
      try { at = await piece(at); tries = 0; }
      catch (e) {
        if (stopped || e.fatal || ++tries > RETRIES) throw e;
        await pause(500 * 2 ** tries);
        at = await api("GET", "/uploads/" + id).then((r) => r.got, () => at);
      }
    }
    progress(1);
    return id;
  })();
  return { done: run, cancel() { stopped = true; xhr?.abort(); if (id) api("DELETE", "/uploads/" + id).catch(() => {}); } };
}

// --- the live connection ------------------------------------------------------------------------------------
let ws = null, backoff = 500, closing = false, waiting = 0;
export const send = (ev) => { if (ws?.readyState === 1) ws.send(JSON.stringify(ev)); };
export function connect() {
  clearTimeout(waiting);
  closing = false;
  ws = new WebSocket(location.origin.replace(/^http/, "ws") + "/live");
  const mine = ws;
  ws.onmessage = (e) => { const ev = JSON.parse(e.data); if (ev.t === "hello") backoff = 500; receive(ev); };
  ws.onclose = async () => {
    if (closing || mine !== ws) return;
    if (S.connected) { S.connected = false; emit("offline"); }
    waiting = setTimeout(async () => {
      const s = await api("GET", "/start").catch(() => null);
      if (s && !s.signedIn) location.reload(); else connect();
    }, backoff * (0.7 + Math.random() * 0.6));
    backoff = Math.min(15_000, backoff * 1.8);
  };
}
export const disconnect = () => { closing = true; ws?.close(); };
addEventListener("online", () => { if (!S.connected && !closing && S.me) { backoff = 500; clearTimeout(waiting); ws?.close(); connect(); } });

// --- applying events ----------------------------------------------------------------------------------------
const learn = (users) => Object.assign(S.users, users);
const everyChannel = () => [...S.guilds.flatMap((g) => g.channels), ...S.dms];
const R = {
  hello(e) {
    Object.assign(S, { me: e.me, guilds: e.guilds, dms: e.dms, online: e.online, reads: e.reads, pings: e.pings, voice: e.voice, blocks: new Set(e.blocks), ice: e.ice, maxUpload: e.maxUpload, myPresence: e.presence, connected: true });
    learn(e.users);
    emit("hello");
    paint("all");
  },
  guild(e) {
    learn(e.users);
    const i = S.guilds.findIndex((g) => g.id === e.guild.id);
    if (i < 0) S.guilds.push(e.guild); else S.guilds[i] = e.guild;
    emit("guild", e.guild);
    paint("all");
  },
  "guild-gone"(e) { S.guilds = S.guilds.filter((g) => g.id !== e.guild); emit("guild-gone", e.guild); paint("all"); },
  dm(e) {
    learn(e.users);
    const i = S.dms.findIndex((d) => d.id === e.dm.id);
    if (i < 0) S.dms.push(e.dm); else S.dms[i] = e.dm;
    paint("all");
  },
  "dm-gone"(e) { S.dms = S.dms.filter((d) => d.id !== e.channel); emit("dm-gone", e.channel); paint("all"); },
  user(e) { learn({ [e.user.id]: e.user }); emit("user", e.user); paint("all"); },
  presence(e) { if (e.presence === "offline") delete S.online[e.user]; else S.online[e.user] = e.presence; paint("members", "side"); },
  "my-presence"(e) { S.myPresence = e.presence; paint("me"); },
  block(e) { e.on ? S.blocks.add(e.user) : S.blocks.delete(e.user); emit("blocks"); paint("members", "side"); },
  message(e) {
    learn(e.users);
    const c = channelById(e.message.channel);
    if (!c) return;
    c.last = Math.max(c.last, e.message.id);
    if (e.message.author === S.me) { S.reads[c.id] = e.message.id; delete S.pings[c.id]; }
    else if (e.ping || !c.guild) S.pings[c.id] = (S.pings[c.id] || 0) + 1;
    emit("message", e);
    paint("side", "rail");
  },
  edit(e) { learn(e.users); emit("edit", e.message); },
  delete(e) { emit("delete", e); },
  reactions(e) { emit("reactions", e); },
  read(e) { S.reads[e.channel] = e.last; e.pings ? (S.pings[e.channel] = e.pings) : delete S.pings[e.channel]; emit("read", e.channel); paint("side", "rail"); },
  typing(e) { emit("typing", e); },
  voice(e) { const before = S.voice[e.channel] || {}; if (Object.keys(e.people).length) S.voice[e.channel] = e.people; else delete S.voice[e.channel]; emit("voice", e, before); paint("side", "stage", "rail"); },
};
function receive(ev) { R[ev.t] ? R[ev.t](ev) : emit(ev.t, ev); }

// --- questions ------------------------------------------------------------------------------------------------
export const guildById = (id) => S.guilds.find((g) => g.id === id) || null;
export const channelById = (id) => everyChannel().find((c) => c.id === id) || null;
export const here = () => channelById(S.view.channel);
export const member = (gid, uid) => guildById(gid)?.members.find((m) => m.user === uid) || null;
export const nameOf = (uid, gid = S.view.guild) => (gid && member(gid, uid)?.nick) || S.users[uid]?.name || "Someone";
export const fileUrl = (id, name = "x") => `/f/${id}/${encodeURIComponent(name)}`;
export const avatarOf = (uid, gid = S.view.guild) => { const a = (gid && member(gid, uid)?.avatar) || S.users[uid]?.avatar; return a ? fileUrl(a) : null; };
export const isMod = (gid) => ["owner", "mod"].includes(guildById(gid)?.role);
export const unread = (c) => c.last > (S.reads[c.id] || 0);
export const peopleIn = (c) => !c ? [] : c.guild ? guildById(c.guild).members.filter((m) => !c.private || m.role !== "member").map((m) => m.user) : c.people;
export const dmOther = (c) => c.people.find((u) => u !== S.me) || S.me;
export const titleOf = (c) => c.guild ? c.name : c.name || (c.group ? c.people.filter((u) => u !== S.me).map((u) => nameOf(u, null)).join(", ") || "Just you" : nameOf(dmOther(c), null));
export const label = (c) => (c.guild && c.type === "text" ? "#" : "") + titleOf(c);
export const canPost = (c) => !!c && (c.guild ? !c.locked || isMod(c.guild) : true);
export const canPin = (c) => !c.guild || isMod(c.guild);

// Per-device choices about noise: "all", "mentions" (the default) or "none", by channel then by server.
export const notifyLevel = (c) => { const n = store.get("notify", {}); return n[c.id] || (c.guild && n[c.guild]) || (c.guild ? "mentions" : "all"); };
export const setNotify = (id, v) => { const n = store.get("notify", {}); v ? (n[id] = v) : delete n[id]; store.set("notify", n); paint("side", "rail"); };

export const openDm = async (uid) => { try { const { id } = await api("POST", "/dms", { users: [uid] }); emit("go", id); } catch (e) { toast(e.message, true); } };
