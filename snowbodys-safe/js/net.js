// Getting people together: the queue, the room, who hosts, and a direct line from every guest to the host.
//
//   const net = createNet({ name, look, code, private: false, local: false });
//     code     join this private room        private  open a private room        neither: any public room
//     local    everything inside this browser profile (BroadcastChannel instead of the internet); for tests
//   It starts by itself right after the current piece of code has run: attach handlers at once, without an await before.
//
//   net.on(event, fn) -> off()
//     'state'    's'        'entering' | 'queue' | 'linking' (guest, no line yet) | 'online' | 'lost' (host gone, a new one is coming) | 'closed'
//     'queue'    { place, waiting, rooms, max }      waiting for a seat; place counts from 1
//     'room'     { id, code, private } | null        seated in a room (again with another room if the first could not be reached)
//     'roster'   [{ id, name, look }]                everyone with a seat, me included, longest seated first
//     'host'     { id, isHost, previous }            who hosts. Comes after 'room', and again when the host is replaced: if isHost, take over
//     'open'     (id)                                a line is up. The host gets one for each guest, a guest only for the host
//     'close'    (id, reason)                        it is down. Only ever after 'open'. A line to the same id may open again
//     'message'  (id, channel, data)                 data: ArrayBuffer or string, as sent
//     'error'    { code, message, fatal }            fatal: net has closed itself. Codes: no_room room_full version too_many busy
//                                                    offline signal no_webrtc no_line server (message is ready to show)
//   net.sendTo(id, channel, data) -> sent?           channel 'u': may be lost or late, never waits. 'r': arrives, in order. Up to 200 KB
//   net.broadcast(channel, data, exceptId) -> how many
//   net.leave()                                      say goodbye and close (also happens by itself when the page goes away)
//   net.resign()                                     host only: hand the room to the next in line and stay as a guest
//   net.id .state .room .hostId .isHost .roster .queue      the last known values        net.linked(id)   net.links() -> ids   net.rtt(id) -> ms
//
// Also here: ticker(ms, fn) -> stop(), a timer that keeps its pace in a background tab (a hosting tab must not
// stop when its owner looks at something else), and status({ local }) -> { rooms, players, waiting, max } for the menu.
//
// How it works, why it is built this way and how it was tested: docs/NET.md.

export const PROTO = 1;              // raise it when old and new pages cannot play together
const URL_ = 'https://rnvbhpuuefctidhzckzd.supabase.co', KEY = 'sb_publishable_62M8DbLWk6FHGopl4NLiXg_j08SGsqj';
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const LINE_MS = 12000;               // no line to the host after this long: try another room
const ATTEMPT_MS = 6500;             // one try at a line
const CTRL = '\x01';                 // first character of this file's own messages on the lines

const TEXT = {
  no_room: 'No room with that code. Check the letters, or ask your friend for a new one.',
  room_full: 'That room is full: sixteen is all the snow it can take.',
  version: 'There is a newer version of the game. Reload the page and try again.',
  too_many: 'Too many players or private rooms from this address already.',
  busy: 'The whole neighbourhood is here. Try again in a minute.',
  offline: 'Cannot reach the matchmaker. Check your connection.',
  signal: 'Cannot set up the connection. A firewall or blocker may be in the way.',
  no_webrtc: 'This browser cannot open direct connections (WebRTC is off).',
  no_line: 'Could not open a line to that room. A strict firewall may be in the way.',
  server: 'The matchmaker is having a moment. Try again shortly.',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const clock = () => performance.now();
const rid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);

// Browsers slow the timers of hidden tabs down to one a second or worse; those of a worker keep their pace.
export function ticker(ms, fn) {
  let w = null, t = 0;
  const plain = () => { if (!t) t = setInterval(fn, ms); };
  try {
    const u = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${+ms})`], { type: 'text/javascript' }));
    w = new Worker(u); w.onmessage = () => fn();
    w.onerror = () => { w.terminate(); w = null; plain(); };
    setTimeout(() => URL.revokeObjectURL(u), 10000);
  } catch { plain(); }
  return () => { if (w) { w.onmessage = null; w.terminate(); w = null; } clearInterval(t); t = -1; };
}

// ---------------------------------------------------------------- the matchmaker

async function rpcOnline(fn, args, { timeout = 7000, keepalive = false } = {}) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(args), keepalive, cache: 'no-store',
    signal: keepalive ? undefined : AbortSignal.timeout(timeout),
  });
  if (!r.ok) throw Object.assign(new Error(`${fn}: ${r.status}`), { status: r.status });
  return r.json();
}

// The same rules as the SQL (supabase/migrations/20261222200000_snowbodys_safe.sql), in localStorage.
const L_KEY = 'snow-net-local';
function rpcLocal(fn, a) {
  return navigator.locks.request(L_KEY, () => {
    const t = Date.now();
    let d; try { d = JSON.parse(localStorage.getItem(L_KEY)); } catch { }
    d ||= { line: 1, players: [], rooms: [] };
    const seats = id => d.players.filter(p => p.room === id);
    const code = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), n => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[n % 31]).join('');
    const tidy = () => {
      d.players = d.players.filter(p => p.beat > t - 17000);
      d.rooms = d.rooms.filter(r => seats(r.id).length);
      for (const r of d.rooms) {
        const h = d.players.find(p => p.pub === r.host && p.room === r.id), heard = h ? Math.max(h.beat, r.since) : 0;
        const others = seats(r.id).filter(p => p !== h && p.beat > t - 8000), reports = seats(r.id).filter(p => p !== h && p.lost === r.host && p.lostAt > t - 4000).length;
        if (h && heard > t - 12000 && !(heard < t - 4500 && reports) && !(reports >= 2 && reports * 2 > others.length) && h.lost !== r.host) continue;
        const heir = (h ? others : seats(r.id)).sort((x, y) => (y.beat > t - 8000) - (x.beat > t - 8000) || !!x.demoted - !!y.demoted || x.place - y.place)[0];
        if (heir) { if (h) h.demoted = t; heir.lost = null; r.host = heir.pub; r.since = t; r.term++; }
      }
      for (const p of d.players.filter(p => !p.room && p.beat > t - 8000).sort((x, y) => x.queued - y.queued)) {
        let r = p.priv ? null : d.rooms.filter(r => !r.private && r.proto === p.proto && seats(r.id).length < 16 && !p.avoid.includes(r.id))
          .sort((x, y) => (y.id === p.back) - (x.id === p.back) || seats(y.id).length - seats(x.id).length)[0];
        if (!r && d.rooms.length < 10) {
          r = { id: p.back && !d.rooms.some(r => r.id === p.back) ? p.back : crypto.randomUUID(), code: p.priv ? (p.code && !d.rooms.some(r => r.code === p.code) ? p.code : code()) : null, private: p.priv, proto: p.proto, host: p.pub, since: t, term: 1 };
          d.rooms.push(r);
        }
        if (r) { p.room = r.id; p.seated = t; p.place = d.line++; p.lost = null; p.demoted = 0; }
      }
    };
    const view = p => {
      const r = d.rooms.find(r => r.id === p.room), w = d.players.filter(q => !q.room);
      return { me: p.pub, room: r ? { id: r.id, code: r.code, private: r.private, host: r.host, term: r.term } : null,
        roster: r ? seats(r.id).sort((x, y) => x.place - y.place).map(q => ({ id: q.pub, name: q.name, look: q.look })) : [],
        queue: r ? null : w.filter(q => q.queued <= p.queued).length, waiting: w.length, rooms: d.rooms.length, max: 10 };
    };
    const answer = () => {
      let me = d.players.find(p => p.id === a.p_id);
      if (me) me.beat = t;
      if (fn === 'snow_status') { const w = d.players.filter(p => p.beat > t - 17000), s = w.filter(p => p.room); return { rooms: new Set(s.map(p => p.room)).size, players: s.length, waiting: w.length - s.length, max: 10 }; }
      if (fn === 'snow_leave') { d.players = d.players.filter(p => p !== me); tidy(); return { ok: true }; }
      if (fn === 'snow_beat') {
        if (!me) return { error: 'gone' };
        me.lost = a.p_lost || null; me.lostAt = t; tidy(); return view(me);
      }
      tidy();
      const c = String(a.p_code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), avoid = (a.p_avoid || []).slice(0, 8), priv = !!a.p_private;
      const refuse = e => { d.players = d.players.filter(p => p !== me); tidy(); return { error: e }; };
      const room4 = r => r && seats(r.id).filter(p => p !== me).length < 16;
      let r = null;
      if (c || priv) {
        if (c && !/^[A-HJKMNP-Z2-9]{5}$/.test(c)) return refuse('no_room');
        r = c ? d.rooms.find(r => r.code === c) : null;
        if (r) { if (r.proto !== a.p_proto) return refuse('version'); if (!room4(r)) return refuse('room_full'); } else if (!priv) return refuse('no_room');
      } else if (a.p_back) { r = d.rooms.find(r => r.id === a.p_back && !r.private && r.proto === a.p_proto && !avoid.includes(r.id)); if (!room4(r)) r = null; }
      const was = me && d.rooms.find(r => r.id === me.room);
      const props = { name: String(a.p_name || '').replace(/[\u0000-\u001f<>&"`\\]/g, '').trim().slice(0, 16) || 'Snowbody', look: String(a.p_look || '').slice(0, 16) };
      if (was && !avoid.includes(was.id) && was.proto === a.p_proto && (r === was || (!r && was.private === priv && (!c || was.code === c)))) { Object.assign(me, props); return view(me); }
      if (!me) d.players.push(me = { id: a.p_id, pub: rid().slice(0, 10), queued: d.line++, place: 0, demoted: 0, lost: null });
      else if (me.room && me.seated < t - 40000) me.queued = d.line++;
      Object.assign(me, props, { beat: t, proto: a.p_proto, room: r ? r.id : null, seated: t, place: d.line++, priv, code: priv ? c : null, back: avoid.includes(a.p_back) ? null : a.p_back, avoid, lost: null, demoted: 0 });
      tidy(); return view(me);
    };
    const out = answer();
    localStorage.setItem(L_KEY, JSON.stringify(d));
    return JSON.parse(JSON.stringify(out));
  });
}

export const status = ({ local = false } = {}) => (local ? rpcLocal : rpcOnline)('snow_status', {});

// ---------------------------------------------------------------- signalling
// Everyone listens on a channel of their own, named by the room (which only its members know) and their
// public id. So a message costs one delivery and not sixteen, which matters: the project has 500 a second for
// everybody, and after a host change fifteen people call the new one at the same moment.

let clientP = null;
function getClient() {
  return clientP ||= new Promise((res, rej) => {
    if (window.supabase?.createClient) return res();
    const s = document.createElement('script');
    s.src = new URL('../vendor/realtime/supabase.js', import.meta.url).href;
    s.onload = () => res(); s.onerror = () => { s.remove(); rej(new Error('supabase.js did not load')); };
    document.head.append(s);
  }).then(() => window.supabase.createClient(URL_, KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { worker: true, timeout: 10000 },
  })).catch(e => { clientP = null; throw e; });
}

function signalOnline(onMessage) {
  let ch = null, gen = 0, tokens = 40, filled = clock();
  const drop = () => { if (ch) { const c = ch; ch = null; getClient().then(k => k.removeChannel(c)).catch(() => { }); } };
  return {
    warm: () => getClient().catch(() => { }),
    async listen(room, me) {
      const g = ++gen; drop();
      const client = await getClient();
      if (g !== gen) return false;
      const c = ch = client.channel(`snow:${room}:${me}`, { config: { broadcast: { self: false } } });
      c.on('broadcast', { event: 'm' }, ({ payload }) => { if (g === gen) onMessage(payload); });
      // once subscribed the library mends a broken connection by itself
      await new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('signalling timed out')), 12000);
        c.subscribe(s => {
          if (s === 'SUBSCRIBED') { clearTimeout(t); res(); }
          else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { clearTimeout(t); rej(new Error('signalling ' + s)); }
        });
      }).catch(e => { if (g === gen) drop(); throw e; });
      return g === gen;
    },
    // Plain HTTP: no need to join the other's channel first. A host may answer 40 at once, then 15 a second.
    async send(room, to, m) {
      const g = gen;
      for (let k = 0; k < 4; k++) {
        for (; ;) {
          const now = clock(); tokens = Math.min(40, tokens + (now - filled) * 0.015); filled = now;
          if (tokens >= 1) { tokens--; break; }
          await sleep(80);
        }
        if (g !== gen) return;
        try {
          const r = await fetch(`${URL_}/realtime/v1/api/broadcast`, {
            method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, signal: AbortSignal.timeout(5000),
            body: JSON.stringify({ messages: [{ topic: `snow:${room}:${to}`, event: 'm', payload: m, private: false }] }),
          });
          if (r.ok) return;
          if (r.status !== 429 && r.status < 500) { console.warn('[net] signalling refused:', r.status); return; }
        } catch { }
        await sleep(300 * 2 ** k * (0.7 + Math.random() * 0.6));
      }
    },
    close() { gen++; drop(); },
  };
}

function signalLocal(onMessage) {
  let bc = null, topic = '';
  return {
    warm() { },
    async listen(room, me) {
      topic = `${room}:${me}`;
      if (!bc) { bc = new BroadcastChannel('snow-net-local'); bc.onmessage = e => { if (e.data.topic === topic) onMessage(e.data.m); }; }
      return true;
    },
    async send(room, to, m) { bc?.postMessage({ topic: `${room}:${to}`, m }); },
    close() { topic = ''; bc?.close(); bc = null; },
  };
}

// The relay for people behind strict firewalls (credentials last four hours). Without it most homes still connect.
let iceP = null, iceAt = 0;
function getIce(local) {
  if (local) return Promise.resolve([]);
  if (iceP && clock() - iceAt < 3600e3) return iceP;
  iceAt = clock();
  return iceP = Promise.race([
    fetch('/api/turn').then(r => (r.ok ? r.json() : null)).then(j => STUN.concat(Array.isArray(j?.iceServers) ? j.iceServers : [])),
    sleep(3000).then(() => { throw 0; }),
  ]).catch(() => { iceP = null; return STUN; });
}

// ---------------------------------------------------------------- the whole thing

export function createNet({ name = '', look = '', code = '', private: priv = false, local = false, proto = PROTO } = {}) {
  const secret = crypto.randomUUID(), rpc = local ? rpcLocal : rpcOnline;
  const handlers = new Map(), links = new Map(), early = new Map(), offers = new Map(), avoid = [];
  const emit = (k, ...a) => { for (const f of [...(handlers.get(k) || [])]) { try { f(...a); } catch (e) { console.error(`[net] '${k}' handler:`, e); } } };
  let me = null, state = 'entering', room = null, hostId = null, roster = [], queue = null;
  let closed = false, begun = false, seatedOnce = false, entering = false, beating = false, fails = 0, warned = false;
  let nextBeat = 0, lastBeat = -1e9, resigning = false, lostHost = null, lostAt = 0;
  let sigReady = false, sigTries = 0, lineSince = 0, lastTry = 0, answered = false, rounds = 0, lastTick = clock(), stopTick = null;

  const setState = s => { if (state !== s && state !== 'closed') { state = s; emit('state', s); } };
  const isHost = () => !!me && hostId === me;
  const fail = (c, fatal = true) => {
    if (closed) return;
    const e = { code: c, message: TEXT[c] || TEXT.server, fatal };
    if (fatal) close();
    emit('error', e);
  };

  // ---- lines
  class Link {
    constructor(id, attempt) {
      Object.assign(this, { id, a: attempt, up: false, dead: false, born: clock(), heard: clock(), sentAt: 0, answered: false, ice: [], out: [], wait: [], rtt: null, reply: null, flush: 0, pulseAt: 0, pulseFrom: 0, bytes: -1 });
    }
    // Both ends make both channels themselves (negotiated), so there is no moment where only one side has them.
    make(iceServers) {
      const pc = this.pc = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle' });
      this.u = pc.createDataChannel('u', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
      this.r = pc.createDataChannel('r', { negotiated: true, id: 1 });
      for (const [k, dc] of [['u', this.u], ['r', this.r]]) {
        dc.binaryType = 'arraybuffer';
        dc.onopen = () => { if (this.u.readyState === 'open' && this.r.readyState === 'open') this.opened(); };
        dc.onclose = () => { this.dead = true; tick(); };
        dc.onmessage = e => { this.heard = clock(); this.up ? this.got(k, e.data) : this.wait.push([k, e.data]); };
      }
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') { this.dead = true; tick(); } };
      pc.onicecandidate = e => {
        if (!e.candidate || !this.sentAt) return;             // before the first message they travel inside it
        this.out.push(e.candidate.toJSON());
        this.flush ||= setTimeout(() => { this.flush = 0; if (links.get(this.id) === this) say(this.id, { t: 'ice', a: this.a, c: this.out.splice(0) }); }, 200);
      };
    }
    // One message with the addresses in it beats ten small ones. Wait for the first public address, 300 ms at most.
    gathered() {
      const pc = this.pc;
      return new Promise(res => {
        const done = () => { clearTimeout(t); pc.removeEventListener('icecandidate', on); res(); };
        const on = e => { if (!e.candidate || e.candidate.type === 'srflx' || e.candidate.type === 'relay') done(); };
        const t = setTimeout(done, 300);
        if (pc.iceGatheringState === 'complete') done(); else pc.addEventListener('icecandidate', on);
      });
    }
    async remote(desc) {
      await this.pc.setRemoteDescription(desc);
      const k = `${this.id}:${this.a}`, list = this.ice.splice(0).concat(early.get(k)?.c || []); early.delete(k);
      for (const c of list) this.pc.addIceCandidate(c).catch(() => { });
    }
    opened() {
      if (this.up || this.dead || links.get(this.id) !== this) return;
      this.up = true; this.heard = clock();
      if (!isHost()) { lostHost = null; rounds = 0; setState('online'); }
      this.ping();
      emit('open', this.id);
      for (const [k, d] of this.wait.splice(0)) if (this.up) this.got(k, d);
    }
    // Silence can mean a dead host or one that is busy loading. A busy page still acknowledges our pings,
    // because the browser does that outside the page: watch whether any bytes at all come in.
    pulse(now) {
      if (!this.pulseFrom || now - this.pulseFrom > 2000) { this.pulseAt = now; this.bytes = -1; }
      this.pulseFrom = now;
      this.pc.getStats().then(st => { for (const x of st.values()) if (x.type === 'transport' && x.bytesReceived !== this.bytes) { this.bytes = x.bytesReceived; this.pulseAt = clock(); } }).catch(() => { });
    }
    ping() { this.pingAt = clock(); this.send('u', CTRL + 'p' + Math.round(clock())); }
    got(k, d) {
      if (typeof d === 'string' && d[0] === CTRL) {
        if (d[1] === 'p') this.send('u', CTRL + 'q' + d.slice(2));
        else if (d[1] === 'q') { const ms = clock() - +d.slice(2); if (ms >= 0 && ms < 60000) this.rtt = this.rtt === null ? ms : this.rtt + (ms - this.rtt) * 0.2; }
        else if (d[1] === 'b') lose(this, 'left');
        return;
      }
      emit('message', this.id, k, d);
    }
    send(k, d) {
      const dc = this[k];
      if (!this.up || dc.readyState !== 'open') return false;
      if (k === 'u' && dc.bufferedAmount > 48000) return false;                 // old news is worse than no news
      if (k === 'r' && dc.bufferedAmount > 6e6) { this.dead = true; return false; }   // hopeless line
      try { dc.send(d); return true; } catch (e) { console.warn('[net] send:', e.message); return false; }
    }
    shut(gently) {
      this.dead = true; this.up = false; clearTimeout(this.flush);
      const pc = this.pc; if (!pc) return;
      for (const dc of [this.u, this.r]) { dc.onopen = dc.onclose = dc.onmessage = null; try { dc.close(); } catch { } }
      pc.onconnectionstatechange = pc.onicecandidate = null;
      if (gently) setTimeout(() => pc.close(), 400); else pc.close();
    }
  }

  function drop(l, why, gently) {
    if (links.get(l.id) !== l) return;
    links.delete(l.id);
    const was = l.up; l.shut(gently);
    if (was) emit('close', l.id, why);
  }
  // A line that was up is gone. A guest says so to the matchmaker (which decides whether the host is
  // finished or only this line) and calls the host again meanwhile.
  function lose(l, why) {
    if (links.get(l.id) !== l) return;
    const mine = !isHost() && l.id === hostId, was = l.up;
    if (mine && was) { lostHost = hostId; lostAt = lineSince = clock(); answered = false; lastTry = why === 'left' ? clock() + 1500 : 0; }
    drop(l, why);
    if (mine && was && !closed) { setState('lost'); poke(why === 'left' ? 150 : 0); }
  }

  const say = (to, m) => { if (room && !closed) signal.send(room.id, to, { ...m, f: me }); };

  async function call() {
    const id = hostId, old = links.get(id);
    if (old) drop(old, 'retry');
    const l = new Link(id, rid()); links.set(id, l); lastTry = clock();
    try {
      const ice = await getIce(local);
      if (links.get(id) !== l) return;
      l.make(ice);
      await l.pc.setLocalDescription(await l.pc.createOffer());
      await l.gathered();
      if (links.get(id) !== l) return;
      l.sentAt = clock(); l.offer = { t: 'offer', a: l.a, sdp: l.pc.localDescription.sdp };
      say(id, l.offer);
    } catch (e) { console.warn('[net] call:', e); l.dead = true; }
  }

  async function answer(from, a, sdp) {
    const old = links.get(from);
    if (old?.a === a) { if (old.reply) say(from, old.reply); return; }
    if (old) drop(old, 'replaced');
    if (links.size >= 15) {               // sixteen seats: someone the matchmaker has forgotten makes way
      const out = [...links.values()].find(l => !roster.some(p => p.id === l.id));
      if (!out) return;
      drop(out, 'full');
    }
    const l = new Link(from, a); links.set(from, l);
    try {
      const ice = await getIce(local);
      if (links.get(from) !== l) return;
      l.make(ice);
      await l.remote({ type: 'offer', sdp });
      await l.pc.setLocalDescription(await l.pc.createAnswer());
      await l.gathered();
      if (links.get(from) !== l) return;
      l.sentAt = clock(); l.reply = { t: 'answer', a, sdp: l.pc.localDescription.sdp };
      say(from, l.reply);
    } catch (e) { console.warn('[net] answer:', e); drop(l, 'failed'); }
  }

  // An offer may be here before the matchmaker has told us that we host, or that this player has a seat.
  function takeOffers() {
    for (const [from, o] of offers) {
      if (clock() - o.at > 8000) offers.delete(from);
      else if (isHost() && roster.some(p => p.id === from)) { offers.delete(from); answer(from, o.a, o.sdp); }
    }
  }

  function onSignal(m) {
    if (closed || !room || !m || typeof m.f !== 'string' || m.f === me || typeof m.a !== 'string') return;
    const l = links.get(m.f);
    if (m.t === 'offer' && typeof m.sdp === 'string') {
      if (offers.size > 32) return;
      offers.set(m.f, { a: m.a, sdp: m.sdp, at: clock() });
      takeOffers();
      if (offers.has(m.f)) poke(0);
    } else if (m.t === 'answer' && l?.a === m.a && l.pc?.signalingState === 'have-local-offer' && !l.answered) {
      l.answered = answered = true;
      l.remote({ type: 'answer', sdp: m.sdp }).catch(e => { console.warn('[net] answer refused:', e); l.dead = true; });
    } else if (m.t === 'ice' && Array.isArray(m.c)) {
      const list = m.c.slice(0, 30);
      if (l?.a === m.a) { if (l.pc?.remoteDescription) for (const c of list) l.pc.addIceCandidate(c).catch(() => { }); else if (l.ice.length < 60) l.ice.push(...list); }
      else {
        const k = `${m.f}:${m.a}`, e = early.get(k) || { c: [] };
        if (e.c.length < 60) e.c.push(...list);
        early.delete(k); early.set(k, e); if (early.size > 40) early.delete(early.keys().next().value);
      }
    }
  }
  const signal = (local ? signalLocal : signalOnline)(onSignal);

  // ---- the room
  function dropRoom() {
    for (const l of [...links.values()]) { if (isHost()) l.send('r', CTRL + 'b'); drop(l, 'moved', true); }
    offers.clear(); early.clear(); signal.close();
    sigReady = false; lostHost = null; hostId = null; roster = [];
    if (room) { room = null; emit('room', null); emit('roster', roster); }
  }

  async function openSignal() {
    const id = room.id;
    try {
      if (!await signal.listen(id, me)) return;
      if (room?.id !== id) return;
      sigReady = true; sigTries = 0; lineSince = clock(); answered = false;
      tick();
    } catch (e) {
      console.warn('[net]', e.message);
      if (closed || room?.id !== id) return;
      // A host without signalling can play on with bots, but nobody can join. A guest cannot do anything.
      if (++sigTries >= 3 && !isHost()) return fail('signal');
      if (sigTries === 3) fail('signal', false);
      await sleep(Math.min(1000 * sigTries, 8000));
      if (!closed && room?.id === id && !sigReady) openSignal();
    }
  }

  function apply(j) {
    const renamed = me && j.me !== me && !!room, hosted = isHost(); me = j.me;
    if (!j.room) {
      dropRoom();
      queue = { place: j.queue, waiting: j.waiting, rooms: j.rooms, max: j.max };
      setState('queue'); emit('queue', queue);
      return;
    }
    seatedOnce = true; queue = null;
    const fresh = room?.id !== j.room.id;
    if (fresh) {
      dropRoom();
      room = { id: j.room.id, code: j.room.code, private: j.room.private };
      emit('room', { ...room });
      openSignal();
    }
    // The matchmaker had forgotten us (20 s of sleep will do it) and gave us a new id. Nobody knows that one: whoever hosts has
    // given our seat away, and answers to our calls go to the name we listen on. So listen anew and call as if we had just come.
    if (renamed && !fresh) {
      for (const l of [...links.values()]) drop(l, 'renamed', true);
      offers.clear(); early.clear(); signal.close(); sigReady = false; answered = false; lostHost = null; lineSince = clock(); lastTry = 0;
      if (!hosted && j.room.host === hostId) setState('lost');
      openSignal();
    }
    if (closed) return;
    if (JSON.stringify(roster) !== JSON.stringify(j.roster)) { roster = j.roster; emit('roster', roster); }
    if (j.room.host !== hostId) {
      const previous = hostId;
      // Everything hung on the old host: a new one starts with no lines, and so does everybody else.
      for (const l of [...links.values()]) drop(l, 'host changed', true);
      hostId = j.room.host; lostHost = null; resigning = false; answered = false; lineSince = clock(); lastTry = 0;
      setState(isHost() ? 'online' : previous && !fresh ? 'lost' : 'linking');
      emit('host', { id: hostId, isHost: isHost(), previous });
      tick();
    }
    takeOffers();
  }

  // ---- talking to the matchmaker
  const poke = ms => { nextBeat = Math.min(nextBeat, Math.max(clock() + ms, lastBeat + 400)); };

  async function enter() {
    if (entering || closed) return;
    entering = true; let tries = 0;
    while (!closed) {
      let j = null;
      try {
        j = await rpc('snow_enter', { p_id: secret, p_name: String(name).slice(0, 64), p_look: String(look).slice(0, 32), p_proto: proto,
          p_private: room ? room.private : !!priv, p_code: room?.code || code || null, p_avoid: avoid, p_back: room && !room.private ? room.id : null });
      } catch (e) { console.warn('[net] enter:', e.message); }
      if (closed) { rpc('snow_leave', { p_id: secret }).catch(() => { }); break; }
      if (j && !j.error) { fails = 0; warned = false; entering = false; lastBeat = clock(); apply(j); schedule(); return; }
      if (j && j.error !== 'slow_down' && j.error !== 'busy') { fail(j.error); break; }
      if (++tries >= 5 && !seatedOnce) { fail(j ? 'busy' : 'offline'); break; }
      if (tries === 3 && seatedOnce && !warned) { warned = true; fail('offline', false); }
      await sleep(j ? 3000 : Math.min(500 * 2 ** tries, 6000));
    }
    entering = false;
  }

  function schedule() {
    const every = !room ? 3000 : offers.size ? 500 : lostHost ? (clock() - lostAt < 6000 ? 500 : 1000) : isHost() ? 2000 : 5000;
    nextBeat = clock() + every * (0.9 + Math.random() * 0.2) * Math.min(1 + fails, 3);
  }

  async function beat() {
    if (beating || entering || closed) return;
    beating = true; lastBeat = clock(); nextBeat = Infinity;
    let j = null;
    try { j = await rpc('snow_beat', { p_id: secret, p_lost: resigning && isHost() ? me : lostHost }, { timeout: lostHost ? 3000 : 7000 }); }
    catch (e) { if (!closed) console.warn('[net] beat:', e.message); }
    beating = false;
    if (closed || entering) return;
    if (!j) { if (++fails === 4 && !warned) { warned = true; fail('offline', false); } }
    else if (j.error === 'gone') { fails = 0; enter(); return; }      // out of touch too long
    else if (!j.error) { fails = 0; warned = resigning = false; apply(j); }
    if (!closed) { const want = nextBeat; schedule(); nextBeat = Math.min(nextBeat, want); }
  }

  // Nobody could open a line. Somewhere else, then; a friend's room is worth a second try.
  function giveUp() {
    if (room.private) {
      if (++rounds >= 2) return fail('no_line');
      lineSince = clock(); return;
    }
    avoid.unshift(room.id); avoid.length = Math.min(avoid.length, 8);
    dropRoom(); setState('entering'); enter();
  }

  function tick() {
    if (closed) return;
    const now = clock(), gap = now - lastTick; lastTick = now;
    // The page itself was stuck (loading a level, a sleeping laptop): the silence was ours, not theirs.
    if (gap > 1200) { lineSince += gap; for (const l of links.values()) { l.heard = Math.min(now, l.heard + gap); l.born += gap; l.pulseAt += gap; l.sentAt &&= l.sentAt + gap; } }
    for (const l of [...links.values()]) {
      const quiet = now - l.heard, cs = l.pc?.connectionState;
      if (l.up) {
        if (!isHost() && quiet > 900) l.pulse(now);
        if (l.dead || (cs === 'disconnected' && quiet > (isHost() ? 4000 : 1500)) || quiet > 9000
          || (!isHost() && quiet > 2800 && now - l.pulseAt > 1800)) lose(l, 'lost');
        else if (now - l.pingAt > (quiet > 900 ? 300 : 1000)) l.ping();
      } else if (isHost() && (l.dead || now - l.born > ATTEMPT_MS + 4000)) drop(l, 'failed');
    }
    if (closed) return;
    if (offers.size) takeOffers();
    if (room && !isHost() && hostId && sigReady && !entering) {
      const l = links.get(hostId);
      if (!l?.up) {
        if (now - lineSince > LINE_MS) return giveUp();
        // A host that never answers at all is probably dead. (One that answers but cannot be reached is not.)
        if (!answered && !lostHost && now - lineSince > 4500) { lostHost = hostId; lostAt = now; poke(0); }
        if (!l || l.dead || now - l.born > ATTEMPT_MS) { if (now - lastTry > 700) call(); }
        else if (l.sentAt && !l.answered && now - l.sentAt > 2200) { l.sentAt = now; say(hostId, l.offer); }
      }
    }
    if (now >= nextBeat) beat();
  }

  // ---- coming and going
  const awake = () => { if (!document.hidden) poke(0); };
  const hide = () => close();
  function close() {
    if (closed) return;
    closed = true;
    stopTick?.(); removeEventListener('pagehide', hide); removeEventListener('online', awake); document.removeEventListener('visibilitychange', awake);
    if (begun) rpc('snow_leave', { p_id: secret }, { keepalive: true }).catch(() => { });
    for (const l of [...links.values()]) { l.send('r', CTRL + 'b'); drop(l, 'left', true); }
    signal.close();
    room = null; hostId = null; roster = []; queue = null; state = 'closed'; emit('state', 'closed');
  }

  queueMicrotask(() => {
    if (closed) return;
    begun = true;
    if (typeof RTCPeerConnection !== 'function') return fail('no_webrtc');
    addEventListener('pagehide', hide); addEventListener('online', awake); document.addEventListener('visibilitychange', awake);
    nextBeat = Infinity; stopTick = ticker(200, tick);
    signal.warm(); getIce(local);
    enter();
  });

  return {
    on(k, f) { if (!handlers.has(k)) handlers.set(k, new Set()); handlers.get(k).add(f); return () => handlers.get(k).delete(f); },
    off(k, f) { handlers.get(k)?.delete(f); },
    sendTo: (id, k, d) => links.get(id)?.send(k, d) || false,
    broadcast(k, d, except) { let n = 0; for (const l of links.values()) if (l.id !== except && l.send(k, d)) n++; return n; },
    leave: () => close(),
    resign() { if (isHost()) { resigning = true; poke(0); } },
    linked: id => !!links.get(id)?.up,
    links: () => [...links.values()].filter(l => l.up).map(l => l.id),
    rtt: id => { const r = links.get(id)?.rtt; return r === undefined ? null : r; },
    get id() { return me; }, get state() { return state; }, get room() { return room; }, get hostId() { return hostId; },
    get isHost() { return isHost(); }, get roster() { return roster; }, get queue() { return queue; },
  };
}
