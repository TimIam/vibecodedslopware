// What goes over the wire. Everything here is pure (no DOM, no clock) and trusts nobody: every unpack function
// checks lengths and ranges and returns null for anything that is not exactly what we would have sent.
//
//   packSnap(sim, ackBySlot, { slot, epoch, throws }) -> ArrayBuffer    unpackSnap(buf, out?) -> snap | null
//       all sixteen bodies in 19 bytes each, the match header, recent throws in full, and for `slot` its own
//       body at full precision plus how its inputs are arriving. About 450 to 600 bytes.
//   packThrows(balls, tick, epoch) / unpackThrows(buf)      the same throw records on their own, sent the moment they happen
//   packInputs(list, epoch, gen) / unpackInputs(buf)             the last few inputs, one per tick, seq = the tick they are meant for
//   quantInput(input)         what an input looks like after the trip. Guests predict with this, so both ends use the same numbers.
//   packEvents(list, n, epoch) -> string                    unpackMessage(string) -> hello | welcome | ev | key | seats | null
//   packKey(key) / squeeze / unsqueeze                      whole-match keyframes, deflated when the browser can
//
// Channel 'u' (may be lost): binary, first byte says what it is. Channel 'r' (reliable, in order): JSON text, or a deflated
// keyframe as binary. `epoch` counts hosts: anything from a host who has been replaced is ignored.
import { TICK, MAX_PLAYERS, AIM, WALL, PACK, MATCH } from './tune.js';
import { gradeIndex, makeBall } from './physics.js';
import { PHASES, ACTS, LOOKS } from './sim.js';
import { LEVELS } from './levels/index.js';

export const KIND = { snap: 0x51, throws: 0x52, input: 0x53, key: 0x54 };
export const MAX_SEQ = 0x7fffffff, MAX_INPUTS = 24, MAX_THROWS = 24;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fin = v => typeof v === 'number' && Number.isFinite(v);
export const wrap = a => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };

// ------------------------------------------------------------------------------------------------- bytes

class Out {
  constructor(size) { this.b = new ArrayBuffer(size); this.v = new DataView(this.b); this.at = 0; }
  u8(x) { this.v.setUint8(this.at, x); this.at += 1; }
  i8(x) { this.v.setInt8(this.at, clamp(Math.round(x), -127, 127)); this.at += 1; }
  u16(x) { this.v.setUint16(this.at, clamp(Math.round(x), 0, 65535), true); this.at += 2; }
  i16(x) { this.v.setInt16(this.at, clamp(Math.round(x), -32767, 32767), true); this.at += 2; }
  u32(x) { this.v.setUint32(this.at, x >>> 0, true); this.at += 4; }
  f32(x) { this.v.setFloat32(this.at, x, true); this.at += 4; }
  f64(x) { this.v.setFloat64(this.at, x, true); this.at += 8; }
  done() { return this.b.slice(0, this.at); }
}
const BAD = new Error('bad packet');
class In {
  constructor() { this.v = null; this.at = 0; this.n = 0; }
  open(buf) {
    if (buf instanceof ArrayBuffer) this.v = new DataView(buf);
    else if (ArrayBuffer.isView(buf)) this.v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    else throw BAD;
    this.at = 0; this.n = this.v.byteLength; return this;
  }
  need(k) { const a = this.at; if (a + k > this.n) throw BAD; this.at = a + k; return a; }
  u8() { return this.v.getUint8(this.need(1)); }
  i8() { return this.v.getInt8(this.need(1)); }
  u16() { return this.v.getUint16(this.need(2), true); }
  i16() { return this.v.getInt16(this.need(2), true); }
  u32() { return this.v.getUint32(this.need(4), true); }
  f32(lo, hi) { const x = this.v.getFloat32(this.need(4), true); if (!(x >= lo && x <= hi)) throw BAD; return x; }
  f64(lo, hi) { const x = this.v.getFloat64(this.need(8), true); if (!(x >= lo && x <= hi)) throw BAD; return x; }
  below(x, n) { if (x >= n) throw BAD; return x; }
  end() { if (this.at !== this.n) throw BAD; }
}
const rd = new In(), sharedOut = new Out(4096);
// For receivers that want to know what a packet is before unpacking it. -1 = not binary.
export const kindOf = buf => (buf instanceof ArrayBuffer && buf.byteLength ? new Uint8Array(buf, 0, 1)[0] : -1);

// ------------------------------------------------------------------------------------------------- inputs

const YAW = 65536 / TAU, PITCH16 = 32767 / AIM.maxPitch;
const qAxis = v => clamp(Math.round((fin(v) ? v : 0) * 127), -127, 127);
const qYaw = v => (Math.round((fin(v) ? wrap(v) : 0) * YAW) & 0xffff);
const unYaw = u => (u > 32767 ? u - 65536 : u) / YAW;
const qPitch = v => clamp(Math.round((fin(v) ? v : 0) * PITCH16), -32767, 32767);

export function quantInput(i, out = {}) {
  out.seq = i.seq; out.mx = qAxis(i.mx) / 127; out.mz = qAxis(i.mz) / 127;
  out.yaw = unYaw(qYaw(i.yaw)); out.pitch = qPitch(i.pitch) / PITCH16; out.btn = i.btn & 0xffff;
  return out;
}

// list: consecutive seqs, oldest first. Only what changed from one to the next is written. `gen` goes up whenever the guest
// sets its clock back and numbers the same ticks again.
export function packInputs(list, epoch = 0, gen = 0) {
  const n = Math.min(list.length, MAX_INPUTS), o = new Out(17 + n * 9), first = list.length - n;
  o.u8(KIND.input); o.u8(epoch & 255); o.u8(gen & 255); o.u8(n); o.u32(n ? list[first].seq : 0);
  let mx = 0, mz = 0, yaw = 0, pitch = 0, btn = 0;
  for (let k = first; k < list.length; k++) {
    const i = list[k], a = qAxis(i.mx), b = qAxis(i.mz), y = qYaw(i.yaw), p = qPitch(i.pitch), t = i.btn & 0xffff;
    const m = (a !== mx || b !== mz ? 1 : 0) | (y !== yaw ? 2 : 0) | (p !== pitch ? 4 : 0) | (t !== btn ? 8 : 0);
    o.u8(m);
    if (m & 1) { o.i8(a); o.i8(b); }
    if (m & 2) o.u16(y);
    if (m & 4) o.i16(p);
    if (m & 8) o.u16(t);
    mx = a; mz = b; yaw = y; pitch = p; btn = t;
  }
  return o.done();
}
export function unpackInputs(buf) {
  try {
    const r = rd.open(buf);
    if (r.u8() !== KIND.input) return null;
    const epoch = r.u8(), gen = r.u8(), n = r.u8(), seq = r.u32();
    if (n > MAX_INPUTS || seq + n > MAX_SEQ) return null;
    const list = [];
    let mx = 0, mz = 0, yaw = 0, pitch = 0, btn = 0;
    for (let k = 0; k < n; k++) {
      const m = r.u8();
      if (m > 15) return null;
      if (m & 1) { mx = r.i8(); mz = r.i8(); if (mx < -127 || mz < -127) return null; }
      if (m & 2) yaw = r.u16();
      if (m & 4) { pitch = r.i16(); if (pitch < -32767) return null; }
      if (m & 8) btn = r.u16();
      list.push({ seq: seq + k, mx: mx / 127, mz: mz / 127, yaw: unYaw(yaw), pitch: pitch / PITCH16, btn });
    }
    r.end();
    list.epoch = epoch; list.gen = gen;
    return list;
  } catch { return null; }
}

// ------------------------------------------------------------------------------------------------- throws

// Everything makeBall needs. Single precision: after four seconds of flight that is still thousandths of a millimetre.
function writeThrows(o, balls, tick) {
  const n = Math.min(balls.length, MAX_THROWS);
  o.u8(n);
  for (let k = balls.length - n; k < balls.length; k++) {
    const b = balls[k];
    o.u32(b.id); o.u8(b.owner | b.team << 4); o.u8(clamp(tick - b.tick, 0, 255));
    o.f32(b.x); o.f32(b.y); o.f32(b.z); o.f32(b.vx); o.f32(b.vy); o.f32(b.vz); o.f32(b.wx); o.f32(b.wy); o.f32(b.wz);
    o.f32(b.q); o.u32(b.seed);
  }
}
function readThrows(r, tick) {
  const n = r.below(r.u8(), MAX_THROWS + 1), out = [];
  for (let k = 0; k < n; k++) {
    const id = r.u32(), who = r.below(r.u8(), 32), t = tick - r.u8();
    out.push(makeBall({
      id, owner: who & 15, team: who >> 4, tick: t,
      x: r.f32(-200, 200), y: r.f32(-60, 200), z: r.f32(-200, 200), vx: r.f32(-60, 60), vy: r.f32(-60, 60), vz: r.f32(-60, 60),
      wx: r.f32(-400, 400), wy: r.f32(-400, 400), wz: r.f32(-400, 400), q: r.f32(0, 1), seed: r.u32(),
    }));
  }
  return out;
}
export function packThrows(balls, tick, epoch = 0) {
  const o = new Out(8 + 50 * Math.min(balls.length, MAX_THROWS));
  o.u8(KIND.throws); o.u8(epoch & 255); o.u32(tick);
  writeThrows(o, balls, tick);
  return o.done();
}
export function unpackThrows(buf) {
  try {
    const r = rd.open(buf);
    if (r.u8() !== KIND.throws) return null;
    const epoch = r.u8(), tick = r.below(r.u32(), MAX_SEQ), throws = readThrows(r, tick);
    r.end();
    return { epoch, tick, throws };
  } catch { return null; }
}

// ------------------------------------------------------------------------------------------------- snapshots

const POS = 700;                       // steps per metre: +-46 m to about a millimetre
const VEL = 11, PITCH8 = 127 / AIM.maxPitch, DIR = 256 / TAU;
export const GRADE_Q = [0.35, 0.6, 1]; // a ball of each grade, for hands we only know the grade of

function packAmmo(a) { let v = Math.min(a.length, PACK.carry); for (let i = 0; i < v; i++) v |= gradeIndex(a[i]) << (3 + i * 2); return v; }

function writeBody(o, p) {
  o.u8(ACTS.indexOf(p.act) | (p.alive ? 16 : 0) | (p.crouch ? 32 : 0) | (p.view & 3) << 6);
  o.i16(p.x * POS); o.i16(p.y * POS); o.i16(p.z * POS);
  o.i8(p.vx * VEL); o.i8(p.vz * VEL);
  o.u16(qYaw(p.yaw)); o.i8(p.pitch * PITCH8);
  o.u16(p.actT * TICK);
  o.u8(clamp(Math.round(p.charge * 255), 0, 255)); o.u8(clamp(Math.round(p.stamina * 60), 0, 255));
  o.u16(packAmmo(p.ammo));
  o.u8(Math.round(Math.atan2(p.rollX, p.rollZ) * DIR) & 255);
}
export const newBody = () => ({ act: 'free', alive: false, crouch: 0, view: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, actT: 0, charge: 0, stamina: 0, ammoN: 0, ammoG: 0, rollX: 0, rollZ: 1 });
function readBody(r, p) {
  const f = r.u8();
  p.act = ACTS[r.below(f & 15, ACTS.length)]; p.alive = !!(f & 16); p.crouch = f & 32 ? 1 : 0; p.view = r.below(f >> 6, 3);
  p.x = r.i16() / POS; p.y = r.i16() / POS; p.z = r.i16() / POS;
  p.vx = r.i8() / VEL; p.vz = r.i8() / VEL;
  p.yaw = unYaw(r.u16()); p.pitch = r.i8() / PITCH8;
  p.actT = r.u16() / TICK; p.charge = r.u8() / 255; p.stamina = r.u8() / 60;
  const a = r.u16();
  p.ammoN = r.below(a & 7, PACK.carry + 1); p.ammoG = a >> 3;
  for (let i = 0; i < p.ammoN; i++) r.below(p.ammoG >> (i * 2) & 3, 3);
  const d = r.u8() / DIR;
  p.rollX = Math.sin(d); p.rollZ = Math.cos(d);
}
export const ammoOf = (p, out = []) => { out.length = p.ammoN; for (let i = 0; i < p.ammoN; i++) out[i] = GRADE_Q[p.ammoG >> (i * 2) & 3]; return out; };

// The recipient's own body: every field stepPlayer uses (MOTION in sim.js), so the guest can carry on from it exactly.
function writeExact(o, p) {
  o.f64(p.x); o.f64(p.y); o.f64(p.z); o.f64(p.vx); o.f64(p.vz);
  o.f32(p.yaw); o.f32(p.pitch); o.f32(p.actT); o.f32(p.stamina); o.f32(p.charge); o.f32(p.q); o.f32(p.rollX); o.f32(p.rollZ); o.f32(p.cool); o.f32(p.rollBuf);
  o.u16(p.lock); o.u8(p.builds); o.u8(p.team); o.u8(p.ammo.length);
  for (const q of p.ammo) o.f32(q);
}
function readExact(r, p, body) {
  p.x = r.f64(-100, 100); p.y = r.f64(-60, 100); p.z = r.f64(-100, 100); p.vx = r.f64(-60, 60); p.vz = r.f64(-60, 60);
  p.yaw = r.f32(-7, 7); p.pitch = r.f32(-2, 2); p.actT = r.f32(0, 1e5); p.stamina = r.f32(0, 100); p.charge = r.f32(0, 1); p.q = r.f32(0, 1);
  p.rollX = r.f32(-1.001, 1.001); p.rollZ = r.f32(-1.001, 1.001); p.cool = r.f32(0, 60); p.rollBuf = r.f32(0, 60);
  p.lock = r.u16(); p.builds = r.u8(); p.team = r.below(r.u8(), 2);
  p.ammo.length = r.below(r.u8(), PACK.carry + 1);
  for (let i = 0; i < p.ammo.length; i++) p.ammo[i] = r.f32(0, 1);
  p.act = body.act; p.alive = body.alive; p.crouch = body.crouch; p.view = body.view;
}

// ackBySlot[slot] = { seq, slack, gen }: the newest input we held when we were shortest of inputs since the last snapshot, and how
// many ticks it was ahead of the one we needed (negative: too late). The guest sets its clock by it. NO_ACK: nothing to say.
export const NO_ACK = 32767;
export function packSnap(sim, ackBySlot, { slot = -1, epoch = 0, throws = [] } = {}) {
  const s = sim.state, o = sharedOut; o.at = 0;
  o.u8(KIND.snap); o.u8(epoch & 255); o.u32(s.tick); o.u8(slot < 0 ? 255 : slot);
  o.u8(PHASES.indexOf(s.phase)); o.u32(s.phaseEnd); o.u8(s.round & 255); o.u8(s.score[0]); o.u8(s.score[1]); o.f32(s.storm); o.u16(s.matchNo & 0xffff);
  for (const p of s.players) writeBody(o, p);
  writeThrows(o, throws, s.tick);
  if (slot >= 0) {
    const a = ackBySlot && ackBySlot[slot];
    o.u32(a ? a.seq : 0); o.i16(a ? a.slack : NO_ACK); o.u8(a ? a.gen & 255 : 0);
    writeExact(o, s.players[slot]);
  }
  return o.done();
}
export const newSnap = () => ({ epoch: 0, tick: 0, slot: -1, phase: 'warmup', phaseEnd: 0, round: 0, score: [0, 0], storm: 0, matchNo: 0,
  players: Array.from({ length: MAX_PLAYERS }, newBody), throws: [], ack: 0, slack: 0, gen: 0, own: { ammo: [] } });
// Fills `out` (from newSnap) if given, so nothing much is allocated. After a null, `out` holds rubbish.
export function unpackSnap(buf, out = newSnap()) {
  try {
    const r = rd.open(buf);
    if (r.u8() !== KIND.snap) return null;
    out.epoch = r.u8(); out.tick = r.below(r.u32(), MAX_SEQ);
    const slot = r.u8(); out.slot = slot === 255 ? -1 : r.below(slot, MAX_PLAYERS);
    out.phase = PHASES[r.below(r.u8(), PHASES.length)]; out.phaseEnd = r.below(r.u32(), MAX_SEQ); out.round = r.u8();
    out.score[0] = r.u8(); out.score[1] = r.u8(); out.storm = r.f32(0, 1); out.matchNo = r.u16();
    for (let i = 0; i < MAX_PLAYERS; i++) readBody(r, out.players[i]);
    out.throws = readThrows(r, out.tick);
    if (out.slot >= 0) { out.ack = r.u32(); out.slack = r.i16(); out.gen = r.u8(); readExact(r, out.own, out.players[out.slot]); }
    r.end();
    return out;
  } catch { return null; }
}

// ------------------------------------------------------------------------------------------------- events, as compact JSON

// What each event may carry: s slot, n number, i integer, k one of a list, t text, b yes/no. Anything else is dropped.
const s = 's', n = 'n', i = 'i', b = 'b', vec = { x: n, y: n, z: n }, vel = { vx: n, vy: n, vz: n };
const FIELDS = {
  splat: { id: i, ...vec, nx: n, ny: n, nz: n, kind: ['ground', 'prop', 'wall', 'player'], splat: n, energy: n, ...vel, q: n },
  hit: { slot: s, by: s, ball: i, ...vec, ...vel, part: ['head', 'body', 'legs'], dist: n, speed: n, q: n },
  friendly: { slot: s, by: s, ball: i, ...vec, ...vel, q: n },
  burst: { id: i, ...vec, ...vel },
  near: { slot: s, by: s, rolled: b },
  roll: { slot: s }, packed: { slot: s, q: n }, empty: { slot: s }, emote: { slot: s, n: i },
  wallUp: { wall: 'wall' }, wallHit: { id: i, hp: i, ...vec }, wallDown: { id: i, ...vec },
  phase: { phase: PHASES, round: i, end: i, levelId: Object.keys(LEVELS), matchNo: i },
  roundWon: { team: i, score: 'score', mvp: i },
  matchWon: { team: i, score: 'score', mvp: i, awards: 'awards' },
  join: { slot: s, name: 't', look: LOOKS, team: i }, leave: { slot: s, name: 't', bot: 't' },
};
export const cleanText = (v, max = 16) => {
  const t = typeof v === 'string' ? v.slice(0, max * 4).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, '').trim() : '';
  return [...t].slice(0, max).join('').trim();
};
const isSlot = v => Number.isInteger(v) && v >= 0 && v < MAX_PLAYERS;
const isInt = v => Number.isInteger(v) && Math.abs(v) <= MAX_SEQ * 2;
const isNum = v => fin(v) && Math.abs(v) < 1e5;
const cleanScore = v => (Array.isArray(v) && v.length === 2 && v.every(x => isInt(x) && x >= 0 && x < 100) ? [v[0], v[1]] : null);
export function cleanWall(w) {
  if (!w || !isInt(w.id) || !isSlot(w.slot) || (w.team !== 0 && w.team !== 1) || !isInt(w.hp) || w.hp < 0 || w.hp > WALL.hp) return null;
  for (const k of ['x', 'y', 'z', 'ry']) if (!isNum(w[k]) || Math.abs(w[k]) > 100) return null;
  return { id: w.id, slot: w.slot, team: w.team, x: w.x, y: w.y, z: w.z, ry: w.ry, hp: w.hp };
}
export function cleanEvent(e) {
  if (!e || typeof e !== 'object' || typeof e.type !== 'string' || !Object.hasOwn(FIELDS, e.type) || !isInt(e.tick) || e.tick < 0) return null;
  const out = { type: e.type, tick: e.tick }, f = FIELDS[e.type];
  for (const k in f) {
    const v = e[k], t = f[k];
    if (t === 's') { if (!isSlot(v)) return null; out[k] = v; }
    else if (t === 'n') { if (!isNum(v)) return null; out[k] = v; }
    else if (t === 'i') { if (!isInt(v)) return null; out[k] = v; }
    else if (t === 'b') out[k] = !!v;
    else if (t === 't') out[k] = cleanText(v) || 'Snowbody';
    else if (t === 'score') { if (!(out[k] = cleanScore(v))) return null; }
    else if (t === 'wall') { if (!(out[k] = cleanWall(v))) return null; }
    else if (t === 'awards') {
      out[k] = (Array.isArray(v) ? v.slice(0, 8) : []).filter(a => a && isSlot(a.slot)).map(a => ({
        id: cleanText(a.id, 16), title: cleanText(a.title, 48), line: cleanText(a.line, 160), slot: a.slot, name: cleanText(a.name), value: isNum(a.value) ? a.value : 0 }));
    } else { if (!t.includes(v)) return null; out[k] = v; }
  }
  return out;
}
// Three digits after the point: nobody sees more, and JSON gets a third shorter. Except walls: people lean on those, and
// a wall half a millimetre off means a guest who is corrected twenty times a second.
function short(k, v) { return typeof v === 'number' && !Number.isInteger(v) && !(k !== 'hp' && 'ry' in this) ? Math.round(v * 1e3) / 1e3 : v; }
export const packEvents = (list, no = 0, epoch = 0) => JSON.stringify({ t: 'ev', p: epoch & 255, n: no, e: list }, short);

// ------------------------------------------------------------------------------------------------- the match as a whole

const STAT_MAX = 1e6, plainName = /^[A-Za-z][A-Za-z0-9]{0,15}$/;
// A saved match from a stranger: right shape, sane numbers, and nothing that is not plain data. Returns a clean copy or null.
export function cleanSim(j) {
  const st = j && j.state;
  if (!st || typeof st !== 'object' || !Object.hasOwn(LEVELS, String(st.levelId)) || !PHASES.includes(st.phase) || !Array.isArray(st.players) || st.players.length !== MAX_PLAYERS) return null;
  for (const k of ['tick', 'phaseEnd', 'seed', 'round', 'matchNo', 'nextId', 'draws']) if (!Number.isInteger(st[k]) || st[k] < 0 || st[k] > 0xffffffff) return null;
  if (st.tick > MAX_SEQ || st.phaseEnd > st.tick + TICK * 600 || !fin(st.storm) || st.storm < 0 || st.storm > 1) return null;
  const score = cleanScore(st.score);
  if (!score) return null;
  const players = [];
  for (let k = 0; k < MAX_PLAYERS; k++) {
    const p = st.players[k];
    if (!p || p.slot !== k || (p.team !== 0 && p.team !== 1) || !ACTS.includes(p.act) || !Array.isArray(p.ammo) || p.ammo.length > PACK.carry || !p.ammo.every(q => q >= 0 && q <= 1)) return null;
    const c = {};
    for (const f of Object.keys(p)) {
      if (!plainName.test(f)) return null;
      const v = p[f];
      if (typeof v === 'number') { if (!(Math.abs(v) < 5e9)) return null; c[f] = v; } else if (typeof v === 'boolean') c[f] = v;
    }
    if (Math.abs(p.x) > 100 || Math.abs(p.z) > 100 || Math.abs(p.y) > 100 || !(c.outs <= STAT_MAX && c.hits <= STAT_MAX)) return null;
    for (const f of ['x', 'y', 'z', 'vx', 'vz', 'yaw', 'pitch', 'actT', 'stamina', 'charge', 'q', 'rollX', 'rollZ', 'cool', 'rollBuf', 'lock', 'builds']) if (!fin(c[f])) return null;
    c.name = cleanText(p.name) || 'Snowbody'; c.look = LOOKS.includes(p.look) ? p.look : LOOKS[k % LOOKS.length]; c.act = p.act; c.ammo = p.ammo.slice();
    players.push(c);
  }
  const balls = [];
  for (const b0 of (Array.isArray(st.balls) ? st.balls.slice(0, 200) : [])) {
    const c = {};
    if (!b0 || !isInt(b0.id) || !isSlot(b0.owner) || (b0.team !== 0 && b0.team !== 1)) return null;
    for (const f of Object.keys(b0)) if (plainName.test(f) && (fin(b0[f]) || typeof b0[f] === 'boolean')) c[f] = b0[f];
    for (const f of ['tick', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz', 'q', 'seed', 'mass', 'radius', 'body', 'cohesion', 'shape', 'shed', 'limit', 'strain']) if (!fin(c[f])) return null;
    if (!(c.radius > 0 && c.radius < 1 && c.mass > 0 && c.body > 0)) return null;
    balls.push(c);
  }
  const walls = (Array.isArray(st.walls) ? st.walls.slice(0, 64) : []).map(cleanWall).filter(Boolean);
  const inputs = Array.isArray(j.inputs) ? j.inputs.slice(0, MAX_PLAYERS).map(v => (v && typeof v === 'object' ? { seq: +v.seq || 0, mx: +v.mx || 0, mz: +v.mz || 0, yaw: +v.yaw || 0, pitch: +v.pitch || 0, btn: +v.btn || 0 } : {})) : [];
  return { v: 1, state: { tick: st.tick, levelId: String(st.levelId), seed: st.seed, phase: st.phase, phaseEnd: st.phaseEnd, round: st.round, score, players, balls, walls, storm: st.storm, matchNo: st.matchNo, nextId: st.nextId, draws: st.draws }, inputs };
}
// seats: { netId: slot } of everyone who is a person.
function cleanSeats(v) {
  const out = {}; let k = 0;
  if (v && typeof v === 'object') for (const id of Object.keys(v)) if (k++ < MAX_PLAYERS && id.length <= 40 && id !== '__proto__' && isSlot(v[id])) out[id] = v[id];
  return out;
}

export const packHello = h => JSON.stringify({ t: 'hello', name: h.name, look: h.look, slot: h.slot });
export const packWelcome = (slot, epoch) => JSON.stringify({ t: 'welcome', p: epoch & 255, slot });
export const packSeats = (seats, epoch) => JSON.stringify({ t: 'seats', p: epoch & 255, seats });
// key = { epoch, no, seats, sim: sim.serialize() }. `no` = events messages sent before it was taken.
const keep = (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e10) / 1e10 : v);
export const packKey = key => JSON.stringify({ t: 'key', p: key.epoch & 255, n: key.no, seats: key.seats, sim: key.sim }, keep);

export const MAX_TEXT = 200000;
export function unpackMessage(text) {
  if (typeof text !== 'string' || text.length > MAX_TEXT) return null;
  let j; try { j = JSON.parse(text); } catch { return null; }
  if (!j || typeof j !== 'object') return null;
  const epoch = Number.isInteger(j.p) ? j.p & 255 : 0;
  switch (j.t) {
    case 'hello': return { t: 'hello', name: cleanText(j.name) || 'Snowbody', look: LOOKS.includes(j.look) ? j.look : null, slot: isSlot(j.slot) ? j.slot : -1 };
    case 'welcome': return isSlot(j.slot) ? { t: 'welcome', epoch, slot: j.slot } : null;
    case 'seats': return { t: 'seats', epoch, seats: cleanSeats(j.seats) };
    case 'ev': return Array.isArray(j.e) && j.e.length <= 200 && isInt(j.n) ? { t: 'ev', epoch, no: j.n, list: j.e.map(cleanEvent).filter(Boolean) } : null;
    case 'key': { const sim = cleanSim(j.sim); return sim && isInt(j.n) ? { t: 'key', epoch, no: j.n, seats: cleanSeats(j.seats), sim } : null; }
    default: return null;
  }
}

// Keyframes shrink to a third or less. Resolves to an ArrayBuffer starting with KIND.key, or to the text itself if this
// browser cannot deflate.
export async function squeeze(text) {
  if (typeof CompressionStream !== 'function') return text;
  try {
    const body = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
    const out = new Uint8Array(body.byteLength + 1); out[0] = KIND.key; out.set(new Uint8Array(body), 1);
    return out.buffer;
  } catch { return text; }
}
export async function unsqueeze(buf) {
  if (typeof buf === 'string') return buf;
  if (kindOf(buf) !== KIND.key || buf.byteLength > 65536) return null;
  try {
    const rs = new Blob([new Uint8Array(buf, 1)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = [];
    let size = 0;
    for (; ;) { const { done, value } = await rs.read(); if (done) break; size += value.length; if (size > MAX_TEXT) { rs.cancel().catch(() => { }); return null; } parts.push(value); }
    const all = new Uint8Array(size); let at = 0;
    for (const p of parts) { all.set(p, at); at += p.length; }
    return new TextDecoder().decode(all);
  } catch { return null; }
}

// What follows when the clock runs out and nothing else happens. null = somebody has to decide, so ask the host.
export const NEXT_PHASE = { warmup: ['prep', MATCH.prep], prep: ['fight', MATCH.fight], fight: ['whiteout', MATCH.whiteout] };
