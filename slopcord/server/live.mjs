// Live events over WebSocket, and the switchboard for calls. The server only introduces callers to
// each other: voice, cameras and screens go straight between browsers and never pass through here.
import { WebSocketServer } from "ws";

const VOICE_GRACE = 10_000;    // a dropped connection keeps its place in a call this long

export function createLive(ctx) {
  const { db } = ctx;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  const conns = new Map();     // user id → Set of sockets
  let closing = false;
  const voice = new Map();     // channel id → Map(user id → { sid, ws, state, timer })

  const send = (ws, ev) => { if (ws?.readyState === 1) ws.send(JSON.stringify(ev)); };
  const toUser = (uid, ev) => { for (const ws of conns.get(uid) || []) send(ws, ev); };
  const toUsers = (uids, ev) => {
    const s = JSON.stringify(ev);
    for (const u of uids) for (const ws of conns.get(u) || []) if (ws.readyState === 1) ws.send(s);
  };
  const toChannel = (channel, ev) => toUsers(ctx.viewers(channel), ev);

  // --- presence ------------------------------------------------------------------------------------
  const presenceOf = (uid) => {
    if (!conns.get(uid)?.size) return "offline";
    const p = db.get("SELECT presence FROM users WHERE id = ?", uid)?.presence;
    if (p === "invisible") return "offline";
    if (p === "online" && [...conns.get(uid)].every((ws) => ws.idle)) return "idle";
    return p || "offline";
  };
  const shown = new Map();
  const announce = (uid) => {
    const p = presenceOf(uid);
    if ((shown.get(uid) || "offline") === p) return;
    p === "offline" ? shown.delete(uid) : shown.set(uid, p);
    toUsers(ctx.peersOf(uid), { t: "presence", user: uid, presence: p });
  };

  // --- calls ---------------------------------------------------------------------------------------
  const voiceView = (channel) => Object.fromEntries([...(voice.get(channel) || [])].map(([u, v]) => [u, { sid: v.sid, ...v.state }]));
  const voiceChanged = (ch) => toChannel(ch, { t: "voice", channel: ch.id, people: voiceView(ch.id) });
  const callOf = (uid) => { for (const [ch, m] of voice) if (m.has(uid)) return ch; return null; };

  function leaveVoice(uid, only) {
    const id = callOf(uid);
    if (!id || (only && only !== id)) return;
    const m = voice.get(id), v = m.get(uid);
    clearTimeout(v.timer);
    m.delete(uid);
    if (!m.size) voice.delete(id);
    const ch = ctx.channel(id);
    if (ch) voiceChanged(ch);
    send(v.ws, { t: "voice-out", channel: id });
  }

  const bool = (x) => !!x;
  const cleanState = (s = {}) => ({
    mute: bool(s.mute), deaf: bool(s.deaf),
    mic: String(s.mic || "").slice(0, 64), cam: String(s.cam || "").slice(0, 64), screen: String(s.screen || "").slice(0, 64),
  });

  function joinVoice(ws, id, sid, state) {
    const ch = ctx.channel(id);
    if (!ch || ch.type === "text" || !ctx.canSee(ws.user, ch)) return;
    const cur = callOf(ws.user);
    const same = cur === id && voice.get(id).get(ws.user);
    if (same && same.sid === sid) {            // the same tab came back after a blip
      clearTimeout(same.timer);
      same.ws = ws;
      same.state = cleanState(state);
    } else {
      if (cur) leaveVoice(ws.user);
      if (!voice.has(id)) voice.set(id, new Map());
      const ring = ch.type === "dm" && !voice.get(id).size;
      voice.get(id).set(ws.user, { sid, ws, state: cleanState(state), timer: null });
      if (ring) for (const u of ctx.viewers(ch)) if (u !== ws.user && !ctx.blocked(u, ws.user)) toUser(u, { t: "ring", channel: id, from: ws.user });
    }
    voiceChanged(ch);
  }

  const MESSAGES = {
    typing(ws, m) {
      const ch = ctx.channel(m.channel);
      if (!ch || !ctx.canPost(ws.user, ch)) return;
      toUsers(ctx.viewers(ch).filter((u) => u !== ws.user && !ctx.blocked(u, ws.user)), { t: "typing", channel: ch.id, user: ws.user });
    },
    read(ws, m) {
      const ch = ctx.channel(m.channel);
      const last = Number(m.last);
      if (!ch || !Number.isSafeInteger(last) || !ctx.canSee(ws.user, ch)) return;
      db.run("INSERT INTO reads (user, channel, last) VALUES (?,?,?) ON CONFLICT DO UPDATE SET last = excluded.last", ws.user, ch.id, last);
      toUser(ws.user, { t: "read", channel: ch.id, last, pings: ctx.pings(ws.user, ch) });
    },
    idle(ws, m) { ws.idle = !!m.idle; announce(ws.user); },
    "voice-join"(ws, m) { joinVoice(ws, String(m.channel), String(m.sid).slice(0, 40), m.state); },
    "voice-leave"(ws) { const id = callOf(ws.user); if (id && voice.get(id).get(ws.user).ws === ws) leaveVoice(ws.user); },
    "voice-state"(ws, m) {
      const id = callOf(ws.user), v = id && voice.get(id).get(ws.user);
      if (!v || v.ws !== ws) return;
      v.state = cleanState(m.state);
      voiceChanged(ctx.channel(id));
    },
    signal(ws, m) {                            // offers, answers and addresses, only inside one call
      const id = callOf(ws.user), room = id && voice.get(id), me = room?.get(ws.user), to = room?.get(String(m.to));
      if (!me || me.ws !== ws || !to) return;
      send(to.ws, { t: "signal", from: ws.user, sid: me.sid, data: m.data });
    },
    sound(ws, m) {
      const id = callOf(ws.user);
      if (!id || !ctx.mayUseEmoji(ws.user, String(m.id), "sound")) return;
      ctx.limit("sound:" + ws.user, 8, 10_000);
      for (const v of voice.get(id).values()) send(v.ws, { t: "sound", from: ws.user, id: String(m.id) });
    },
    ping(ws) { send(ws, { t: "pong" }); },
  };

  function connect(ws, session) {
    ws.user = session.user;
    ws.session = session.hash;
    ws.alive = true;
    ws.idle = false;
    if (!conns.has(ws.user)) conns.set(ws.user, new Set());
    conns.get(ws.user).add(ws);
    let budget = 60, at = Date.now();          // 20 a second sustained; a call setup is a short burst
    ws.on("pong", () => (ws.alive = true));
    ws.on("error", () => {});
    ws.on("message", (raw) => {
      const now = Date.now();
      budget = Math.min(300, budget + ((now - at) / 1000) * 20);
      at = now;
      if (--budget < -300) return ws.close(1008, "too fast");
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== "object" || !Object.hasOwn(MESSAGES, m.t)) return;
      try { MESSAGES[m.t](ws, m); } catch (e) { if (!e.status) ctx.log(e); }
    });
    ws.on("close", () => {
      if (closing) return;
      const set = conns.get(ws.user);
      set?.delete(ws);
      if (!set?.size) conns.delete(ws.user);
      for (const m of voice.values()) {
        const v = m.get(ws.user);
        if (v?.ws === ws) { v.ws = null; v.timer = setTimeout(() => { if (!v.ws) leaveVoice(ws.user); }, VOICE_GRACE); }
      }
      announce(ws.user);
    });
    send(ws, ctx.hello(ws.user));
    announce(ws.user);
  }

  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, 30_000);
  beat.unref();

  return {
    send, toUser, toUsers, toChannel, presenceOf, announce, leaveVoice, voiceView, callOf,
    attach(server) {
      server.on("upgrade", (req, socket, head) => {
        socket.on("error", () => {});
        const s = req.url === "/live" && ctx.sameOrigin(req) && req.headers.origin && ctx.sessionOf(req);
        if (!s) { socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n"); return socket.destroy(); }
        wss.handleUpgrade(req, socket, head, (ws) => connect(ws, s));
      });
    },
    // Signing out (or being signed out from elsewhere) closes the sockets that session opened.
    dropSession(uid, match) { for (const ws of [...(conns.get(uid) || [])]) if (match(ws.session)) ws.close(4001, "signed out"); },
    // Anyone who can no longer see a channel stops being in its call.
    recheckVoice(id) {
      const ch = ctx.channel(id);
      for (const u of [...(voice.get(id)?.keys() || [])]) if (!ch || !ctx.canSee(u, ch)) leaveVoice(u);
    },
    calls: () => [...voice.keys()],
    close() { closing = true; clearInterval(beat); for (const m of voice.values()) for (const v of m.values()) clearTimeout(v.timer); for (const ws of wss.clients) ws.terminate(); },
  };
}
