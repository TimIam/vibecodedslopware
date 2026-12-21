// The Endgame is We: one world, two machines. Both run the same rules on the same inputs in the same order, so all that
// goes down the wire is what the two of you pressed. The host (whoever has been in the room longer) puts the two sets
// of inputs together into numbered frames; the guest runs exactly those frames. Anything that is not a direction or a
// button (buying, saying you are ready, a cutscene watched) travels in the frames too, as a command, so it lands on the
// same step on both sides. Every second the guest sends a fingerprint of its world, and if it is ever wrong the host
// sends a whole one across. No DOM here.
import * as W from './world.js';
import { exactly } from './dmath.js';
import { pairUp } from './pair.js';
import { byId } from './levels/index.js';

export const DT = 1 / 60;
const BITS = ['slot0', 'slot1', 'slot2', 'slot3', 'slot4', 'space', 'shake', 'duo'];

// ------------------------------------------------------------------------------------------------ inputs

export const idle = () => [0, 0, 0, 0, 0, 0];
export function packInput(i) {
  let p = 0; BITS.forEach((k, n) => { if (i.press?.[k]) p |= 1 << n; });
  return [Math.round((i.ax || 0) * 8), Math.round((i.ay || 0) * 8), Math.round(i.mx || 0), Math.round(i.my || 0), p, i.hold?.slot0 ? 1 : 0];
}
export function readInput(a) {
  const press = {}; if (a[4]) BITS.forEach((k, n) => { if (a[4] & 1 << n) press[k] = true; });
  return { ax: a[0] / 8, ay: a[1] / 8, mx: a[2], my: a[3], press, hold: { slot0: !!a[5] } };
}
// nothing that comes down the wire is trusted to be what it should be
const clean = a => Array.isArray(a) && a.length === 6 && a.every(Number.isFinite) ? [clampI(a[0], 8), clampI(a[1], 8), clampI(a[2], 1e4), clampI(a[3], 1e4), a[4] & 255, a[5] ? 1 : 0] : null;
const clampI = (v, m) => Math.max(-m, Math.min(m, Math.round(v)));
const cleanCmd = c => Array.isArray(c) && typeof c[0] === 'string' && c.length <= 4 && c.slice(1).every(v => v == null || typeof v === 'number' || (typeof v === 'string' && v.length < 40) || typeof v === 'boolean') ? c : null;

// ------------------------------------------------------------------------------------------------ one frame

export function newWorld(seed, looks, names, o = {}) {
  return exactly(() => {
    const g = W.createGame(seed, looks, names);
    if (o.kits) o.kits.forEach((k, i) => { g.who = i; W.loadKit(g, k); });
    g.who = 0; g.ng = o.ng || 0; g.ready = [false, false]; g.foundCow = !!o.foundCow; g.tick = 0;
    if (o.level > 1) W.nextMap(g, null, { n: o.level });
    if (o.level === 0) { g.map.n = 5; W.nextMap(g, W.SECRET_LEVEL, {}); }
    hold(g, o.scene ?? (g.map.level.secret ? null : 's' + g.map.n));
    g.check = snapKits(g);
    return g;
  });
}
const LINES = ['OVER HERE', 'HELP', 'TOGETHER NOW', 'I LIKE YOUR FACE'];
const snapKits = g => ({ n: g.map.level.secret ? 0 : g.map.n, score: g.score, kits: g.kits.map(k => ({ owned: [...k.owned], lvl: { ...k.lvl }, slots: [...k.slots], points: k.points, hp: k.boss.hp })) });
// the world waits on a cutscene until both have seen it (or skipped it)
const hold = (g, id) => { g.hold = id ? { id, ok: [false, false] } : null; };

function command(g, who, c) {
  g.who = who;
  const [k, a, b] = c;
  if (k === 'seen') { if (g.hold && g.hold.id === a) { g.hold.ok[who] = true; if (g.hold.ok[0] && g.hold.ok[1]) { const id = g.hold.id; g.hold = null; if (id === 'end') g.credits = true; } } }
  // a word to the other one, over your head where everybody can see it
  else if (k === 'say') { const b = g.kits[who].boss, line = LINES[a]; if (line && !(g.sayT?.[who] > g.t) && g.t >= 0) { (g.sayT ||= [0, 0])[who] = g.t + 0.8; g.texts.push({ x: b.x, y: b.y - 24, s: line, col: 'pink', t: 0, life: 2.2 }); g.events.push('menuMove'); } }
  else if (k === 'fur') { if (g.kits[who]) g.kits[who].look = { ...g.kits[who].look, fur: typeof a === 'number' ? a : null }; }
  else if (g.store && !g.ready[who]) {
    if (k === 'buy') W.buyAbility(g, a); else if (k === 'up') W.upgradeAbility(g, a); else if (k === 'slot') W.setSlot(g, a, b); else if (k === 'heal') W.healBoss(g);
    // what is mine is yours
    else if (k === 'gift') { const n = Math.min(g.points, 2000); if (n > 0) { g.points -= n; g.kits[1 - who].points += n; g.events.push('gift'); } }
    else if (k === 'ready') {
      g.ready[who] = true;
      if (g.ready[0] && g.ready[1]) { g.ready = [false, false]; W.nextMap(g, null, g.map.level.secret ? { n: 6 } : {}); g.check = snapKits(g); hold(g, 's' + g.map.n); }
    }
  } else if (k === 'unready' && g.store) g.ready[who] = false;
  else if (k === 'retry' && g.over) {
    g.ready[who] = true;
    if (g.ready[0] && g.ready[1]) restart(g);
  }
  g.who = 0;
}
// the level again from its start, with what you walked into it with (and full health: you have suffered enough)
function restart(g) {
  const c = g.check, fresh = W.createGame((g.rng() * 2 ** 32) >>> 0, g.kits.map(k => k.look), g.kits.map(k => k.boss.name));
  c.kits.forEach((k, i) => { fresh.who = i; W.loadKit(fresh, { ...k, hp: 0 }); }); fresh.who = 0;
  Object.assign(fresh, { ng: g.ng, score: c.score, ready: [false, false], tick: g.tick, foundCow: g.foundCow, tries: (g.tries || 0) + 1 });
  if (c.n === 0) { fresh.map.n = 5; W.nextMap(fresh, W.SECRET_LEVEL, {}); } else if (c.n > 1) W.nextMap(fresh, null, { n: c.n });
  fresh.check = c; fresh.hold = null; fresh.events.push('retry');
  for (const k of Object.keys(g)) delete g[k];
  Object.assign(g, fresh);
}

// f: [input 1, input 2, commands?]. The only way the world ever moves
export function advance(g, f) {
  exactly(() => {
    g.tick++;
    if (f[2]) for (const [who, c] of f[2]) command(g, who, c);
    if (g.hold || g.store || g.over || g.credits) return;
    const was = g.map;
    W.step(g, [readInput(f[0]), readInput(f[1])], DT);
    if (g.map !== was && g.map.level.secret) g.check = snapKits(g);                      // (down the hole)
    else if (g.map !== was) { g.check = snapKits(g); hold(g, 's' + g.map.n); }            // (and back up)
    if (g.won && g.winT > 5 && !g.hold && !g.credits) hold(g, 'end');
  });
}

export function fingerprint(g) {
  let h = 2166136261;
  const f = new Float64Array(1), u = new Uint32Array(f.buffer);
  const add = v => { f[0] = v || 0; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); };
  add(g.tick); add(g.rng.s); add(g.t); add(g.score); add(g.units.length); add(g.love);
  for (const k of g.kits) { add(k.boss.x); add(k.boss.y); add(k.boss.hp); add(k.points); }
  for (const x of g.units) { add(x.x); add(x.y); add(x.hp); }
  return h >>> 0;
}

// ------------------------------------------------------------------------------------------------ a whole world as text

export function pack(g) {
  const seen = new Map(), out = [];
  const val = v => {
    if (v === undefined) return { u: 1 };
    if (typeof v === 'number') return Number.isFinite(v) ? v : { n: String(v) };
    if (v === null || typeof v !== 'object' && typeof v !== 'function') return v;
    if (seen.has(v)) return { r: seen.get(v) };
    const i = out.length; seen.set(v, i); out.push(0);
    if (typeof v === 'function') { if (!('s' in v)) throw new Error('a function in the world: ' + v); out[i] = ['f', v.s]; }
    else if (v.build && v.id && v.mode) out[i] = ['l', v.id];
    else if (Array.isArray(v)) { const a = ['a']; out[i] = a; for (const x of v) a.push(val(x)); }
    else if (v instanceof Set) { const a = ['s']; out[i] = a; for (const x of v) a.push(val(x)); }
    else if (v instanceof Map) { const a = ['m']; out[i] = a; for (const [k, x] of v) a.push(val(k), val(x)); }
    else if (ArrayBuffer.isView(v)) out[i] = ['t', v.constructor.name, ...v];
    else { const a = ['o']; out[i] = a; for (const k of Object.keys(v)) { if (v === g && (k === 'pgrid')) continue; a.push(k, val(v[k])); } }
    return { r: i };
  };
  val(g);
  return JSON.stringify(out);
}
export function unpack(s) {
  const src = JSON.parse(s), done = new Array(src.length);
  const T = { Uint8Array, Float32Array, Float64Array, Int32Array, Uint16Array, Int16Array, Int8Array, Uint32Array };
  src.forEach((n, i) => { const k = n[0]; done[i] = k === 'f' ? W.rngFrom(n[1]) : k === 'l' ? byId(n[1]) : k === 'a' ? [] : k === 's' ? new Set() : k === 'm' ? new Map() : k === 't' ? T[n[1]].from(n.slice(2)) : {}; });
  const val = v => v && typeof v === 'object' ? 'r' in v ? done[v.r] : 'n' in v ? Number(v.n) : undefined : v;
  src.forEach((n, i) => {
    const o = done[i];
    if (n[0] === 'a') for (let j = 1; j < n.length; j++) o.push(val(n[j]));
    else if (n[0] === 's') for (let j = 1; j < n.length; j++) o.add(val(n[j]));
    else if (n[0] === 'm') for (let j = 1; j < n.length; j += 2) o.set(val(n[j]), val(n[j + 1]));
    else if (n[0] === 'o') for (let j = 1; j < n.length; j += 2) if (n[j] !== '__proto__') o[n[j]] = val(n[j + 1]);
  });
  const g = done[0]; g.pgrid = null; g.propsDirty = true;
  return pairUp(g);
}

// ------------------------------------------------------------------------------------------------ the two ends

// link: { fast(kind, data), send(kind, data) } to the other player; both calls may lose things except send, mostly.
// With no link this is one machine playing on its own (partner(g, who) gives the other one's input).
export function createSession({ g, me = 0, host = true, link = null, partner = null, onState }) {
  const S = {
    g, me, host, paused: false, away: false, stats: { resyncs: 0, late: 0 },
    mine: idle(), cmds: [], theirs: idle(), theirCmds: [], theirSeq: 0, seq: 0, ack: 0, peerAck: 0,
    log: new Map(), sums: new Map(), buf: new Map(), acc: 0, sinceSend: 0, waiting: 0,
  };
  // local controls: directions as they are now, presses kept until a frame takes them
  S.input = i => { const p = packInput(i), k = S.mine[4]; S.mine = p; S.mine[4] |= k; };
  S.command = (...c) => { S.cmds.push(c); S.seq++; };
  S.frame = 0;

  function hostStep() {
    const a = S.mine.slice(), b = (partner ? packInput(partner(g(), 1 - S.me)) : S.theirs.slice());
    S.mine[4] = 0; S.theirs[4] = 0;
    const cmds = S.cmds.splice(0).map(c => [S.me, c]).concat(S.theirCmds.splice(0).map(c => [1 - S.me, c]));
    if (partner) for (const c of partner.commands?.(g(), 1 - S.me) || []) cmds.push([1 - S.me, c]);
    const f = S.me === 0 ? [a, b] : [b, a]; if (cmds.length) f.push(cmds);
    advance(g(), f);
    S.frame = g().tick;
    if (link) { S.log.set(S.frame, f); if (S.frame % 60 === 0) { S.sums.set(S.frame, fingerprint(g())); S.sums.delete(S.frame - 1200); } }
  }
  const g_ = { v: g }; g = () => g_.v;
  Object.defineProperty(S, 'g', { get: () => g_.v, set: v => { g_.v = v; } });

  function hostSend() {
    if (!link) return;
    for (const k of S.log.keys()) if (k <= S.peerAck) S.log.delete(k);
    if (S.log.size > 1800) { S.log.clear(); S.needState = true; }                    // (a very long silence: a fresh copy instead)
    const L = [...S.log.entries()].slice(0, 90); if (!L.length) return;
    let pa = null, pb = null; const fr = L.map(([, f]) => { const x = String(f[0]), y = String(f[1]), r = [x === pa ? 0 : f[0], y === pb ? 0 : f[1]]; if (f[2]) r.push(f[2]); pa = x; pb = y; return r; });
    link.fast('fr', { t: L[0][0], f: fr, a: S.theirSeq, n: S.frame, p: S.paused ? 1 : 0 });
  }
  function guestSend() { if (S.mine[4]) { S.pn = (S.pn || 0) + 1; (S.pl ||= []).push(S.mine[4]); if (S.pl.length > 8) S.pl.shift(); }   // (presses go eight times over: one lost would be maddening)
    link.fast('in', { i: S.mine, p: [S.pn || 0, S.pl || []], s: S.seq, c: S.cmds.slice(-20), a: g() ? g().tick : 0 }); }

  S.receive = (k, d) => {
    if (!d || typeof d !== 'object') return;
    if (S.host) {
      if (k === 'in') {
        const i = clean(d.i); if (i) { const p = S.theirs[4]; S.theirs = i; S.theirs[4] = p; }
        if (Array.isArray(d.p) && Array.isArray(d.p[1]) && d.p[0] > (S.theirP || 0)) { for (const m of d.p[1].slice(-Math.min(8, d.p[0] - (S.theirP || 0)))) S.theirs[4] |= m & 255; S.theirP = d.p[0]; }
        // its commands come again and again until it hears they arrived
        if (Array.isArray(d.c) && Number.isFinite(d.s)) { const fresh = d.s - S.theirSeq; if (fresh > 0) { for (const c of d.c.slice(-Math.min(fresh, d.c.length))) if (cleanCmd(c)) S.theirCmds.push(c); S.theirSeq = d.s; } }
        if (Number.isFinite(d.a) && d.a <= S.frame) S.peerAck = Math.max(S.peerAck, d.a);
        S.heard = 0;
      } else if (k === 'sum') { const mine = S.sums.get(d.t); if (mine != null && mine !== d.h) { S.stats.resyncs++; S.needState = true; } }
      else if (k === 'want') S.needState = true;
    } else if (k === 'fr' && Array.isArray(d.f)) {
      let a = null, b = null;
      d.f.forEach((f, i) => { a = f[0] || a; b = f[1] || b; const t = d.t + i; if (g() && t > g().tick && !S.buf.has(t)) { const A = clean(a), B = clean(b); if (A && B) S.buf.set(t, f[2] ? [A, B, f[2]] : [A, B]); } });
      if (d.a > S.ack) { S.cmds.splice(0, Math.min(S.cmds.length, d.a - S.ack)); S.ack = d.a; }
      S.newest = Math.max(S.newest || 0, d.n || 0); S.paused = !!d.p; S.heard = 0;
      // asked for frames it no longer has
      if (g() && d.t > g().tick + 1 && !S.buf.has(g().tick + 1)) { if (++S.stats.late > 40) { S.stats.late = 0; link.send('want', {}); } } else S.stats.late = 0;
    } else if (k === 'state' && typeof d.s === 'string') {
      try { const n = unpack(d.s); g_.v = n; S.frame = n.tick; for (const t of S.buf.keys()) if (t <= n.tick) S.buf.delete(t); onState?.(n); } catch (e) { console.warn('bad state', e); link.send('want', {}); }
    }
  };

  // call with real seconds since last time; returns how many frames ran
  S.run = dt => {
    let n = 0;
    S.heard = (S.heard || 0) + dt;
    if (S.host) {
      S.acc = Math.min(S.acc + dt, 0.25);
      while (S.acc >= DT) { S.acc -= DT; if (S.paused || S.away) continue; hostStep(); n++; }
      if (link) {
        S.sinceSend += dt; if (S.sinceSend > 0.03) { S.sinceSend = 0; hostSend(); }
        if (S.needState) { S.needState = false; S.log.clear(); S.peerAck = S.frame; link.send('state', { s: pack(g()) }); }
      }
    } else if (g()) {
      const have = () => S.buf.has(g().tick + 1);
      let ahead = 0; while (S.buf.has(g().tick + 1 + ahead)) ahead++;
      // a couple of frames kept in hand against jitter; behind by more than that, it hurries
      S.acc += dt * (ahead > 24 ? 3 : ahead > 7 ? 1.25 : ahead < 2 ? 0.9 : 1); S.acc = Math.min(S.acc, 0.4);
      while (S.acc >= DT) {
        if (!have()) { S.acc = Math.min(S.acc, DT); break; }
        S.acc -= DT;
        const t = g().tick + 1, f = S.buf.get(t); S.buf.delete(t);
        advance(g(), f); S.frame = t; n++;
        if (t % 60 === 0) link.send('sum', { t, h: fingerprint(g()) });
      }
      S.sinceSend += dt; if (S.sinceSend > 0.03) { S.sinceSend = 0; guestSend(); S.mine[4] = 0; }
    }
    return n;
  };
  // the other player went, and this one carries the world on
  S.takeOver = () => { S.host = true; S.log.clear(); S.sums.clear(); S.buf.clear(); S.peerAck = S.frame = g().tick; S.theirSeq = 0; S.theirP = 0; S.theirs = idle(); };
  S.peerBack = () => { S.theirSeq = 0; S.theirP = 0; S.theirCmds.length = 0; S.theirs = idle(); S.needState = true; S.away = false; };
  return S;
}
