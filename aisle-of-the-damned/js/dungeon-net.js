// Sharing a dungeon run, the wire (js/dungeon-share.js is what travels over it and what it does to the world).
//
// A run is a small mesh: every player in it has a line to every other. The first choice is a WebRTC data channel
// (unordered, nothing sent twice: a late picture is worthless), as in puck-around/js/net.js, with /api/turn for the ones
// behind strict routers. Until it is open, and wherever it cannot be opened, the same packets go over the group's own
// realtime channel at a gentler rate; only members of the group can use that channel, and it also carries the
// handshake ("dun" messages: run, ask, join, ok, no, gone, bye, rtc, pk).
//
// Nothing here trusts what comes in: sizes and rates are capped, and a packet only counts as from whoever's line it
// came over. What the fields may hold is checked where they are read (num, word, ref ... below). No DOM.
import { hashStr } from './rng.js';

export const PROTO = 2;                                   // raise it when the messages change: other versions refuse politely
export const FAST = 80, SLOW = 210;                       // ms between packets on a direct line / over the channel
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const MAX_PACKET = 60000, MAX_RATE = 60;                  // characters a packet, packets a second from one player

// The same seed must have made the same dungeon: both sides work this out from what they built. What is in it has to match
// exactly; where it stands only nearly, since browsers round sines and cosines differently in the last digit.
export function layoutSig(inst) {
  const f = inst.floor, sum = (l, k) => Math.round(l.reduce((n, s) => n + s[k], 0));
  return [hashStr([PROTO, inst.id, inst.overtime ? 1 : 0, f.w, f.h, f.chests.length, inst.finalBoss, ...inst.spawns.map(s => [s.nid, s.def, s.level, s.hp || 0].join(':'))].join('|')),
    sum(inst.spawns, 'x'), sum(inst.spawns, 'z')].join('.');
}
export function sameLayout(a, b) {
  const [x, y] = [a, b].map(s => String(s).split('.').map(Number));
  return x.length === 3 && y.length === 3 && x[0] === y[0] && Math.abs(x[1] - y[1]) <= 3 && Math.abs(x[2] - y[2]) <= 3;
}

// ---- reading what others sent: a value in range, or the fallback
export const num = (v, lo, hi, or = null) => (typeof v === 'number' && v === v ? Math.max(lo, Math.min(hi, v)) : or);
export const entry = (t, k) => (typeof k === 'string' && Object.hasOwn(t, k) ? t[k] : null);      // a table entry somebody else names: 'constructor' is not one
export const word = (v, max = 40) => (typeof v === 'string' && v.length <= max && /^[a-z0-9_:-]+$/i.test(v) && !(v in {}) ? v : null);
export const plain = (v, max = 60) => (typeof v === 'string' ? v.replace(/[<>&"\\\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, '').slice(0, max) : '');
export const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);

/**
 * The line to the others. ch: the group's channel ({ on, send }); me: my id (what the channel signs with).
 *   ok(id)      may this player talk to us (a member of the group)
 *   direct      make a direct link, or null where there is none (Node, an old browser): rtcLink by default
 *   onPacket(from, packet), onLobby(from, message)
 */
export function createLine({ ch, me, ok, now = () => performance.now(), direct = rtcLink, onPacket, onLobby }) {
  const peers = new Map();          // id -> { link, open, tries, at }
  const budget = new Map();
  let run = null, closed = false, fastAt = -1e9, slowAt = -1e9;
  const say = (k, d = {}, to) => { if (!closed) ch.send('dun', { k, ...d, ...(to ? { to } : {}) }); };
  const allowed = id => {           // a flood from one player does not become a flood of work here
    const t = now(), b = budget.get(id) || { t, n: MAX_RATE };
    b.n = Math.min(MAX_RATE, b.n + (t - b.t) * MAX_RATE / 1000); b.t = t; budget.set(id, b);
    if (b.n < 1) return false;
    b.n--; return true;
  };
  const take = (id, p) => { if (p && typeof p === 'object' && p.run === run && p.v === PROTO && allowed(id)) onPacket(id, p); };
  ch.on('dun', m => {
    if (closed || !m || typeof m !== 'object' || typeof m.c !== 'string' || m.c === me || (m.to && m.to !== me) || !ok(m.c)) return;
    if (m.k === 'pk') { if (peers.has(m.c)) take(m.c, m.p); return; }
    if (m.k === 'rtc') { if (m.run === run && peers.has(m.c)) signal(m.c, m); return; }
    if (allowed(m.c)) onLobby(m.c, m);
  });
  // A direct line is one we hear them on: the other end may be gone long before the browser says so.
  const DEAF = 2600, up = p => !!p?.open && now() - p.got < DEAF;
  function open(id, caller) {
    const p = peers.get(id);
    if (!p || !direct) return null;
    p.link?.close(); p.open = false; p.at = now(); p.tries++;
    return p.link = direct({
      caller, signal: d => say('rtc', { run, ...d }, id),
      onData: s => { if (typeof s !== 'string' || s.length > MAX_PACKET || !ok(id)) return; if (peers.get(id) === p) { p.got = now(); p.tries = 1; } let m; try { m = JSON.parse(s); } catch { return; } take(id, m); },
      onState: on => { if (peers.get(id) === p) { p.open = on; if (on) p.got = now(); } }, peer: id,
    });
  }
  function signal(id, d) {
    const p = peers.get(id);
    if (d.sdp?.type === 'offer') open(id, false);
    p.link?.signal(d);
  }
  return {
    say, now,
    get peers() { return [...peers.keys()]; },
    isDirect: id => up(peers.get(id)),
    // who is in the run with us; of two players the one with the smaller id makes the call
    connect(id, ids) {
      if (run !== id) { for (const p of peers.values()) p.link?.close(); peers.clear(); run = id; }
      const want = new Set(ids.filter(x => x !== me));
      for (const [k, p] of peers) if (!want.has(k)) { p.link?.close(); peers.delete(k); }
      for (const k of want) if (!peers.has(k)) { peers.set(k, { link: null, open: false, tries: 0, at: -1e9, got: -1e9 }); if (me < k) open(k, true); }
    },
    // make(slow): the packet for the direct lines (slow false) or for the channel (true: what happened lately goes back further)
    pump(make, force = false) {
      const t = now(), all = [...peers.entries()];
      if (!all.length || closed) return 0;
      let sent = 0;
      if (force || t - fastAt >= FAST - 4) {
        const l = all.filter(([, p]) => up(p));
        if (l.length) { fastAt = t; const s = JSON.stringify(make(false)); for (const [, p] of l) if (!p.link.send(s)) p.jam = t; else sent++; }
      }
      if ((force || t - slowAt >= SLOW) && all.some(([, p]) => !up(p) || t - (p.jam ?? -1e9) < 1000)) { slowAt = t; say('pk', { p: make(true) }); sent++; }
      // no answer to the call: ring again a few times, then leave it to the channel
      for (const [k, p] of all) if (!up(p) && me < k && p.tries < 4 && t - p.at > 9000 * p.tries) open(k, true);
      return sent;
    },
    close() { closed = true; for (const p of peers.values()) p.link?.close(); peers.clear(); },
  };
}

// ---- one direct line
let iceP = null;
const getIce = () => iceP ||= Promise.race([
  fetch('/api/turn').then(r => (r.ok ? r.json() : null)).then(j => STUN.concat(Array.isArray(j?.iceServers) ? j.iceServers : [])).catch(() => STUN),
  new Promise(r => setTimeout(() => r(STUN), 2500)),
]);
export function rtcLink({ caller, signal, onData, onState }) {
  if (typeof RTCPeerConnection !== 'function') return null;
  let pc = null, dc = null, dead = false, queue = [];
  const wire = c => {
    dc = c;
    c.onopen = () => { if (!dead) onState(true); };
    c.onclose = () => { if (!dead) onState(false); };
    c.onmessage = e => { if (!dead) onData(e.data); };
  };
  const ready = getIce().then(async iceServers => {
    if (dead) return;
    pc = new RTCPeerConnection({ iceServers });
    pc.onicecandidate = e => { if (e.candidate && !dead) signal({ ice: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (!dead && (pc.connectionState === 'failed' || pc.connectionState === 'disconnected')) onState(false); else if (!dead && pc.connectionState === 'connected' && dc?.readyState === 'open') onState(true); };
    if (!caller) { pc.ondatachannel = e => wire(e.channel); return; }
    wire(pc.createDataChannel('d', { ordered: false, maxRetransmits: 0 }));
    await pc.setLocalDescription(await pc.createOffer());
    signal({ sdp: pc.localDescription.toJSON() });
  }).catch(e => console.warn('[aotd] direct line:', e?.message || e));
  const drain = async () => { for (const c of queue.splice(0)) await pc.addIceCandidate(c).catch(() => { }); };
  return {
    async signal(d) {
      await ready;
      if (dead || !pc) return;
      try {
        if (d.sdp) {
          await pc.setRemoteDescription(d.sdp);
          if (d.sdp.type === 'offer') { await pc.setLocalDescription(await pc.createAnswer()); signal({ sdp: pc.localDescription.toJSON() }); }
          await drain();
        } else if (d.ice) { if (pc.remoteDescription) await pc.addIceCandidate(d.ice).catch(() => { }); else if (queue.length < 40) queue.push(d.ice); }
      } catch (e) { console.warn('[aotd] direct line:', e?.message || e); }
    },
    send(s) { if (dc?.readyState !== 'open' || dc.bufferedAmount > 60000) return false; try { dc.send(s); return true; } catch { return false; } },
    close() { dead = true; try { dc?.close(); } catch { } try { pc?.close(); } catch { } },
  };
}
