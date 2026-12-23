// A guest's side of a match that runs on somebody else's machine.
//
// Two clocks, both in the host's ticks:
//   ahead   the tick our next input will be used at. Our own body and every ball are computed up to here, so what is on the
//           screen when we dodge is what the host will compute when it judges. Kept just early enough that inputs are in time.
//   behind  about 110 ms before the newest news. Other people are drawn here, between two snapshots.
//
// Our body: stepPlayer with our own inputs at once; every snapshot brings the host's version of some earlier tick, and if ours
// was different we take theirs and replay the inputs since. The picture slides over to the corrected place.
// Balls: thrown by the host's word (or by our own hand at once, matched up later), flown here with the same maths.
// Who gets hit is the host's decision alone; a ball that reaches somebody here vanishes and waits for it.
import { TICK, DT, MAX_PLAYERS, MOVE, THROW, MATCH, NET, NEAR } from './shared/tune.js';
import { stepPlayer, cleanInput, emptyInput, bodyHeight, aimThrow, aimLoft, flyBall, DID } from './shared/sim.js';
import { ballProps, throwSpeed, makeBall, impact } from './shared/physics.js';
import { hash } from './shared/rng.js';
import { makeWorld } from './shared/world.js';
import { LEVELS } from './shared/levels/index.js';
import * as P from './shared/protocol.js';
import { TICK_MS, Marks, BallViews, newViews, finishView, whoIs, fillBall } from './session-common.js';

const HIST = 256, SNAPS = 40, PATH = 64, WINDOW = 60;
const INTERP = NET.interpMs / TICK_MS, SEND_EVERY = Math.max(1, Math.round(TICK / NET.inputHz)), SEND_LAST = 10;
const SILENT = 1000;                 // ms without a snapshot: stop pretending and wait
const LOOK_AHEAD = 9;                // ticks other people are carried on in a straight line when nothing new comes
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const isLive = ph => ph === 'fight' || ph === 'whiteout';

// ------------------------------------------------------------------------------------------------- small helpers

const newMotion = () => ({ slot: 0, tick: -1, team: 0, alive: true, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, act: 'free', actT: 0, stamina: 0, charge: 0, q: 0,
  rollX: 0, rollZ: 1, cool: 0, rollBuf: 0, lock: 0, crouch: 0, ammo: [], builds: 0, view: 0, seq: 0, did: 0 });
function copyMotion(d, s) {
  d.team = s.team; d.alive = s.alive; d.x = s.x; d.y = s.y; d.z = s.z; d.vx = s.vx; d.vz = s.vz; d.yaw = s.yaw; d.pitch = s.pitch; d.act = s.act; d.actT = s.actT;
  d.stamina = s.stamina; d.charge = s.charge; d.q = s.q; d.rollX = s.rollX; d.rollZ = s.rollZ; d.cool = s.cool; d.rollBuf = s.rollBuf; d.lock = s.lock;
  d.crouch = s.crouch; d.builds = s.builds; d.view = s.view; d.ammo.length = s.ammo.length;
  for (let i = 0; i < s.ammo.length; i++) d.ammo[i] = s.ammo[i];
  return d;
}
const TOL = 1e-4;
function sameMotion(a, b) {
  if (a.act !== b.act || a.alive !== b.alive || a.lock !== b.lock || a.crouch !== b.crouch || a.builds !== b.builds || a.team !== b.team || a.ammo.length !== b.ammo.length) return false;
  if (Math.abs(a.x - b.x) > TOL || Math.abs(a.y - b.y) > TOL || Math.abs(a.z - b.z) > TOL || Math.abs(a.vx - b.vx) > TOL || Math.abs(a.vz - b.vz) > TOL) return false;
  if (a.act !== 'free' && a.act !== 'out' && Math.abs(a.actT - b.actT) > TOL) return false;
  if (Math.abs(a.stamina - b.stamina) > 1e-3 || Math.abs(a.cool - b.cool) > TOL || Math.abs(a.rollBuf - b.rollBuf) > TOL || Math.abs(a.charge - b.charge) > TOL) return false;
  for (let i = 0; i < a.ammo.length; i++) if (Math.abs(a.ammo[i] - b.ammo[i]) > TOL) return false;
  return a.act !== 'roll' || Math.abs(a.rollX - b.rollX) + Math.abs(a.rollZ - b.rollZ) < TOL;
}

// First touch of a moving sphere on an upright capsule at the origin: the same test the sim makes. 0..1 along the way, or -1.
function sweepCapsule(x0, y0, z0, x1, y1, z1, R, lo, hi) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, a = dx * dx + dz * dz, mid = clamp(y0, lo, hi);
  if (x0 * x0 + z0 * z0 + (y0 - mid) * (y0 - mid) <= R * R) return 0;
  let best = 2;
  if (a > 1e-12) {
    const b = x0 * dx + z0 * dz, c = x0 * x0 + z0 * z0 - R * R, disc = b * b - a * c;
    if (disc < 0) return -1;
    const t = (-b - Math.sqrt(disc)) / a, y = y0 + dy * t;
    if (t >= 0 && t <= 1 && y >= lo && y <= hi) best = t;
  }
  const aa = a + dy * dy;
  if (aa > 1e-12) for (let k = 0; k < 2; k++) {
    const cy = y0 - (k ? hi : lo), b = x0 * dx + cy * dy + z0 * dz, c = x0 * x0 + cy * cy + z0 * z0 - R * R, disc = b * b - aa * c;
    if (disc < 0) continue;
    const t = (-b - Math.sqrt(disc)) / aa;
    if (t >= 0 && t <= 1 && t < best) best = t;
  }
  return best <= 1 ? best : -1;
}

// The ball sim.js makes when the arm comes round (throwBall there; keep the two alike: tools/session-check.mjs compares them).
function launchBall(p, world, seed, tick, id) {
  const q = p.q, r = ballProps(q).radius, a = aimThrow(p), block = world.sweep(p.x, a.y, p.z, a.x, a.y, a.z, r + 0.02);
  if (block) {
    const t = Math.max(0, block.t - 0.03);
    a.x = p.x + (a.x - p.x) * t; a.z = p.z + (a.z - p.z) * t;
    const dx = a.tx - a.x, dy = a.ty - a.y, dz = a.tz - a.z;
    const yaw = Math.atan2(dx, dz), pitch = Math.min(1.5, Math.atan2(dy, Math.sqrt(dx * dx + dz * dz)) + aimLoft(q, p.charge) * Math.cos(p.pitch)), c = Math.cos(pitch);
    a.dx = Math.sin(yaw) * c; a.dy = Math.sin(pitch); a.dz = Math.cos(yaw) * c;
  }
  const h = hash(seed, tick, p.slot), v = throwSpeed(q, p.charge), tilt = ((h & 1023) / 1023 - 0.5) * 8;
  return makeBall({ id, owner: p.slot, team: p.team, tick, x: a.x, y: a.y, z: a.z, vx: a.dx * v, vy: a.dy * v, vz: a.dz * v, wy: tilt, q, seed: h });
}

// A clock that is pulled towards where it should be, never yanked unless it is hopeless.
class Clock {
  constructor(fast, slow) { this.off = 0; this.want = 0; this.fast = fast; this.slow = slow; }
  at(now) { return now / TICK_MS + this.off; }
  aim(want) { this.want = want; }
  jump(off) { this.off = this.want = off; }
  slew(dt) { const d = this.want - this.off, n = dt / TICK_MS; this.off += clamp(d * Math.min(1, dt / 250), -this.slow * n, this.fast * n); }
  get far() { return Math.abs(this.want - this.off) > 24; }
}
class Recent {                       // the last WINDOW samples and their order statistics
  constructor() { this.a = new Float64Array(WINDOW); this.s = new Float64Array(WINDOW); this.n = 0; this.k = 0; }
  add(v) { this.a[this.k] = v; this.k = (this.k + 1) % WINDOW; if (this.n < WINDOW) this.n++; }
  // part 0 = smallest, 1 = largest
  rank(part) { const s = this.s.subarray(0, this.n); s.set(this.a.subarray(0, this.n)); s.sort(); return s[Math.round((this.n - 1) * part)]; }
  clear() { this.n = this.k = 0; }
}

// ------------------------------------------------------------------------------------------------- the guest

export class GuestSide {
  constructor({ net, name, look, slot = -1, sampler, emit, now }) {
    Object.assign(this, { net, name, look, sampler, emit, wish: slot });
    this.me = -1; this.epoch = -1; this.state = null; this.level = null; this.world = null; this.keyFrame = null; this.seats = {}; this.frozen = false; this.dead = false;
    this.ahead = new Clock(0.08, 0.04); this.behind = new Clock(0.05, 0.05); this.late = new Recent(); this.trip = new Recent(); this.sentOff = new Float64Array(HIST);
    this.snaps = []; this.spare = Array.from({ length: SNAPS + 2 }, P.newSnap); this.base = null; this.lastSnapAt = 0;
    this.body = newMotion(); this.hist = Array.from({ length: HIST }, newMotion); this.inputs = Array.from({ length: HIST }, () => emptyInput()); this.raw = emptyInput(); this.wire = Array.from({ length: HIST }, () => emptyInput());
    this.slip = { x: 0, y: 0, z: 0 }; this.rolledAt = -9999;
    this.tracks = []; this.known = new Map(); this.done = new Map();
    this.marks = new Marks(); this.views = newViews(); this.ballViews = new BallViews(); this.actEnd = new Float64Array(MAX_PLAYERS); this.deadAt = new Float64Array(MAX_PLAYERS).fill(-1);
    this.shown = { phase: '', round: 0, matchNo: 0 }; this.log = []; this.last = this.now = now; this.time = now; this.helloAt = -1e9; this.greeted = false; this.ghost = { x: 0, y: 0, z: 0 };
    this.stats = { snaps: 0, compared: 0, wrong: 0, sum: 0, max: 0, up: 0, down: 0, held: 0, freed: 0, retro: 0, lost: 0, throwsMatched: 0, throwsExact: 0, throwsUnmatched: 0 };
    this.odd = 0; this.again = 0; this.stood = -1; this.gen = 0; this.settled = 0; this.probe = null;               // tests put a function here: (kind, data)
  }
  get isHost() { return false; }
  get walls() { return this.state ? this.state.walls : []; }
  get rtt() { return (this.net.rtt && this.net.rtt(this.net.hostId)) || 0; }

  // ------------------------------------------------------------------------------------------------ messages
  open(now) { this.frozen = true; this.greeted = false; this.hello(now); }
  hello(now) { this.helloAt = now; this.net.sendTo(this.net.hostId, 'r', P.packHello({ name: this.name, look: this.look, slot: this.me >= 0 ? this.me : this.wish })); }
  freeze() { this.frozen = true; this.greeted = false; }

  onMessage(id, channel, data, now) {
    if (id !== this.net.hostId || this.dead) return;
    this.stats.down += data.byteLength ?? data.length;
    if (typeof data === 'string') return this.onText(P.unpackMessage(data), now);
    const kind = P.kindOf(data);
    if (kind === P.KIND.snap) this.onSnap(data, now);
    else if (kind === P.KIND.throws) { const m = P.unpackThrows(data); if (m && m.epoch === this.epoch && this.greeted) for (const b of m.throws) this.onThrow(b); }
    else if (kind === P.KIND.key) { const from = this.epoch; P.unsqueeze(data).then(t => { if (!this.dead && t && from === this.epoch) this.onText(P.unpackMessage(t), this.now); }); }
  }
  onText(m, now) {
    if (!m) return;
    if (m.t === 'welcome') { this.epoch = m.epoch; this.me = m.slot; this.greeted = false; this.waiting = true; this.log.length = 0; this.no = 0; return; }
    if (m.epoch !== this.epoch) return;
    if (m.t === 'seats') this.seats = m.seats;
    else if (m.t === 'key') this.onKey(m, now);
    else if (m.t === 'ev') {
      this.no = m.no; this.log.push(m); if (this.log.length > 80) this.log.shift();
      if (this.greeted) for (const e of m.list) this.onEvent(e, true, now);
    }
  }
  onKey(k, now) {
    if (this.keyFrame && !this.waiting && k.sim.state.tick < this.keyFrame.sim.state.tick) return;
    this.keyFrame = k; this.seats = k.seats;
    const st = k.sim.state;
    if (this.waiting || st.matchNo !== this.state.matchNo) { this.install(k, now); return; }
    if (k.no !== this.no) return;                       // we know of something it does not: the next one will do
    for (let i = 0; i < MAX_PLAYERS; i++) {             // scores and names, which no snapshot carries
      const p = this.state.players[i], n = st.players[i];
      for (const f in n) if (f !== 'ammo' && !(f in this.body)) p[f] = n[f];
      p.team = n.team;
    }
    for (const b of st.balls) this.known.has(b.id) || this.done.has(b.id) || this.onThrow({ ...b }, b.age);
  }

  // A whole match arrives: on joining, after a change of host, and at every new match.
  install(k, now) {
    const first = this.waiting, st = this.state = JSON.parse(JSON.stringify(k.sim.state));
    this.level = LEVELS[st.levelId]; this.world = makeWorld(this.level, st.walls);
    this.base = { tick: st.tick, phase: st.phase, end: st.phaseEnd, storm: st.storm, round: st.round };
    this.shown = { phase: st.phase, round: st.round, matchNo: st.matchNo };
    for (const s of this.snaps) this.spare.push(s);
    this.snaps.length = 0; this.tracks.length = 0; this.known.clear(); this.done.clear(); this.marks.clear(); this.actEnd.fill(-1); this.deadAt.fill(-1);
    copyMotion(this.body, st.players[this.me]); this.body.slot = this.me; this.body.seq = 0;
    for (const h of this.hist) h.tick = -1;
    this.slip.x = this.slip.y = this.slip.z = 0;
    if (first) {
      this.late.clear(); this.trip.clear(); this.waiting = false; this.greeted = true; this.frozen = false; this.last = now; this.lastSnapAt = now;
      this.behind.jump(st.tick - now / TICK_MS - INTERP);
      this.ahead.jump(st.tick - now / TICK_MS + clamp(this.rtt || 120, 10, 600) / TICK_MS + 3);
    }
    this.body.tick = Math.max(st.tick, Math.floor(this.ahead.at(now)));
    this.keep(this.body.tick);
    for (const b of st.balls) this.onThrow({ ...b }, b.age, true);
    for (const m of this.log) if (m.no > k.no) for (const e of m.list) this.onEvent(e, false, now);
    this.mirror(); st.tick = this.body.tick;
    if (this.onReady) this.onReady();
  }
  keep(tick) { const h = copyMotion(this.hist[tick % HIST], this.body); h.tick = tick; h.slot = this.me; h.did = this.body.did; return h; }
  past(tick) { const h = this.hist[((tick % HIST) + HIST) % HIST]; return h.tick === tick ? h : null; }

  onSnap(buf, now) {
    if (!this.greeted || !this.spare.length) return;
    const s = P.unpackSnap(buf, this.spare[this.spare.length - 1]);
    if (!s || s.epoch !== this.epoch || s.slot !== this.me) return;
    // Clocks first: also a late snapshot says something about the line.
    if (now > this.settled && now - this.last < 300) this.setClocks(s, now);
    if (s.matchNo !== (this.state.matchNo & 0xffff)) return;       // the next match has begun; its keyframe is on the way
    this.stats.snaps++; this.lastSnapAt = now;
    for (const b of s.throws) this.onThrow(b);

    const list = this.snaps, top = list.length ? list[list.length - 1].tick : -1;
    if (list.some(o => o.tick === s.tick) || s.tick < top - 60) return;
    this.spare.pop();
    let at = list.length; while (at > 0 && list[at - 1].tick > s.tick) at--;
    list.splice(at, 0, s);
    if (list.length > SNAPS) this.spare.push(list.shift());
    if (s.tick <= top) return;                                     // late: good for filling the gap, no news
    const b = this.base;
    if (s.tick >= b.tick) { b.tick = s.tick; b.phase = s.phase; b.end = s.phaseEnd; b.storm = s.storm; b.round = s.round; }
    this.mirror(); this.correct(s, now);
  }
  setClocks(s, now) {
    const trip = s.tick - now / TICK_MS;
    // The host stood still for a while (a level loading, say): its clock is behind for good, so forget what we knew of it.
    this.odd = this.trip.n && this.trip.rank(1) - trip > 20 ? this.odd + 1 : 0;
    // It then catches up in a rush, so what we measure in the first moments is wrong as well: once more when that is over.
    const again = this.again && now > this.again, stood = this.odd >= 4 || again;
    if (stood) { this.again = again ? 0 : now + 400; this.odd = 0; this.trip.clear(); }
    this.trip.add(trip);
    const soonest = this.trip.rank(1), worst = soonest - this.trip.rank(0.05);
    this.behind.aim(soonest - Math.max(INTERP, TICK / NET.snapHz + worst + 1));
    if (this.behind.far || stood) this.behind.jump(this.behind.want);
    const guess = trip + clamp(this.rtt || 120, 10, 600) / TICK_MS + 4;
    if (stood) { if (Math.abs(guess - this.ahead.off) > 6) this.setAhead(guess, now); else this.late.clear(); }
    else if (s.slack !== P.NO_ACK && s.gen === (this.gen & 255) && s.ack > this.body.tick - HIST && s.ack <= this.body.tick) {
      this.late.add(this.sentOff[s.ack % HIST] - s.slack);
      this.ahead.aim(this.late.rank(this.late.n < 12 ? 1 : 0.97) + 0.4);
      if (this.ahead.far) this.setAhead(this.ahead.want, now);
    }
  }
  // Our clock was hopelessly wrong. Forwards the next step will jump; backwards means doing some ticks again.
  setAhead(off, now) {
    this.ahead.jump(off); this.late.clear();
    const goal = Math.floor(this.ahead.at(now)), b = this.body;
    if (goal >= b.tick) return;
    const h = this.past(goal);
    if (h) copyMotion(b, h);
    b.tick = goal; this.gen++;
    for (const o of this.hist) if (o.tick > goal) o.tick = -1;
    this.keep(goal); this.tracks = this.tracks.filter(k => { if (k.b.tick > goal || k.stopped) return false; this.refly(k, goal); return !k.stopped; });
  }
  // state.players for whoever looks at the plain state (scoreboard, spectating, aim helpers)
  mirror() {
    const st = this.state, s = this.snaps[this.snaps.length - 1];
    if (s) {
      st.round = s.round; st.score[0] = s.score[0]; st.score[1] = s.score[1];
      for (let i = 0; i < MAX_PLAYERS; i++) {
        const p = st.players[i], n = s.players[i];
        if (i === this.me) continue;
        p.x = n.x; p.y = n.y; p.z = n.z; p.vx = n.vx; p.vz = n.vz; p.yaw = n.yaw; p.pitch = n.pitch; p.act = n.act; p.actT = n.actT; p.charge = n.charge; p.crouch = n.crouch;
        p.rollX = n.rollX; p.rollZ = n.rollZ; p.view = n.view; p.stamina = n.stamina; P.ammoOf(n, p.ammo);
        if (s.tick >= this.deadAt[i]) p.alive = n.alive;
      }
    }
    copyMotion(st.players[this.me], this.body);
  }

  // ------------------------------------------------------------------------------------------------ what time it is, and what that means
  phaseAt(t) {
    const b = this.base;
    if (t < b.end) return b.phase;
    const n = P.NEXT_PHASE[b.phase];
    return n ? n[0] : b.phase === 'whiteout' ? 'roundEnd' : b.phase;
  }
  stormAt(t) {
    const b = this.base; let end = b.end;
    if (b.phase !== 'whiteout') {
      if (b.phase !== 'fight' || t < end) return clamp(b.storm - (t - b.tick) / (MATCH.stormFade * TICK), 0, 1);
      end += MATCH.whiteout * TICK;
    }
    return clamp((MATCH.whiteout * TICK - (end - t)) / (MATCH.stormRise * TICK), 0, 1);
  }

  advance(now) {
    const dt = clamp(now - this.last, 0, 250); this.last = now; this.now = now;
    if (dt >= 250) this.settled = now + 200;                          // we were stuck ourselves: what comes in now has been lying about
    if (this.dead) return;
    if (!this.greeted) { if (now - this.helloAt > 4000 && this.net.linked(this.net.hostId)) this.hello(now); return; }
    if (this.frozen || now - this.lastSnapAt > SILENT) return;
    this.ahead.slew(dt); this.behind.slew(dt);
    const goal = Math.floor(this.ahead.at(now)), b = this.body;
    if (goal - b.tick > 40) { b.tick = goal - 1; this.keep(b.tick); }          // asleep for a while: the next snapshot puts us right
    let stepped = false;
    while (b.tick < goal) { this.step(b.tick + 1, now); stepped = true; }
    this.time = now;
    const fade = Math.exp(-dt / 90), s = this.slip;
    s.x *= fade; s.y *= fade; s.z *= fade;
    if (stepped) {
      const st = this.state;
      copyMotion(st.players[this.me], b); st.tick = b.tick; st.storm = this.stormAt(b.tick);
      st.phase = this.shown.phase; st.phaseEnd = this.phaseEnd();
      st.balls = this.tracks.filter(t => !t.stopped && !t.hold).map(t => t.b);
      for (const [id, t] of this.known) if (t < b.tick - 1500) this.known.delete(id);
      for (const [id, t] of this.done) if (t < b.tick - 1500) this.done.delete(id);
    }
  }
  phaseEnd() { const b = this.base, n = P.NEXT_PHASE[b.phase]; return this.shown.phase !== b.phase && n && n[0] === this.shown.phase ? b.end + n[1] * TICK : b.end; }

  step(t, now) {
    const b = this.body, phase = this.phaseAt(t), input = this.inputs[t % HIST];
    this.sampler.take(now, b.yaw, this.raw); this.raw.seq = t;
    Object.assign(input, cleanInput(P.quantInput(this.raw, this.wire[t % HIST]), input));      // we use what the host will make of what we send
    this.sentOff[t % HIST] = this.ahead.off;
    stepPlayer(b, input, this.world, phase, DT, t); b.tick = t;
    this.keep(t);
    if (phase !== this.shown.phase && P.NEXT_PHASE[this.shown.phase] && P.NEXT_PHASE[this.shown.phase][0] === phase) {
      this.shown.phase = phase;
      this.emit({ type: 'phase', tick: t, phase, round: this.shown.round, end: this.phaseEnd(), levelId: this.state.levelId, matchNo: this.state.matchNo });
    }
    this.tellDid(b.did, t, now);
    this.flyAll(t);
    if (b.did & DID.throw) this.ownThrow(t);
    if (t % SEND_EVERY === 0) {
      const list = [];
      for (let k = SEND_LAST - 1; k >= 0; k--) if (this.past(t - k) && this.wire[(t - k) % HIST].seq === t - k) list.push(this.wire[(t - k) % HIST]); else list.length = 0;
      const buf = P.packInputs(list, this.epoch, this.gen);
      if (this.net.sendTo(this.net.hostId, 'u', buf)) this.stats.up += buf.byteLength;
    }
  }
  // Things we do are heard and seen at once; the host's word for them is dropped when it comes.
  tellDid(did, t, now) {
    if (this.body.act === 'roll') this.rolledAt = t;
    if (!did) return;
    const slot = this.me, say = e => { this.marks.event(e, now); this.emit(e); };
    if (did & DID.roll) say({ type: 'roll', tick: t, slot });
    if (did & DID.packed) say({ type: 'packed', tick: t, slot, q: this.body.ammo[this.body.ammo.length - 1] });
    if (did & DID.empty) say({ type: 'empty', tick: t, slot });
    if (did >= DID.e1) say({ type: 'emote', tick: t, slot, n: did & DID.e1 ? 1 : did & DID.e2 ? 2 : did & DID.e3 ? 3 : 4 });
  }

  // The host's version of us at an earlier tick.
  correct(s, now0) {
    const b = this.body, T = s.tick, own = s.own, st = this.stats, h = this.past(T), round = s.phase === 'prep' ? s.matchNo * 100 + s.round : this.stood, reborn = round !== this.stood;
    this.stood = round;                                              // first news of a new round: everybody is back at the start
    if (T > b.tick) {
      copyMotion(b, own); b.tick = T; this.keep(T);
      // The host is ahead of where our clock says we should be. Waiting would last for ever: no step, no input, no answer.
      if (this.ahead.at(now0) < T + 1) this.setAhead(T - now0 / TICK_MS + clamp(this.rtt || 120, 10, 600) / TICK_MS + 4, now0);
      return;
    }
    st.compared++;
    if (h && sameMotion(h, own)) return;
    st.wrong++;
    if (this.probe) this.probe('wrong', { h, own });
    const ox = b.x, oy = b.y, oz = b.z, now = b.tick, was = [];
    for (let t = T + 1; t <= now; t++) { const p = this.past(t); if (p && p.did & DID.throw) was.push(t); }
    copyMotion(b, own); b.did = h ? h.did : 0; this.keep(T);
    for (let t = T + 1; t <= now; t++) {
      const i = this.inputs[t % HIST];
      if (i.seq !== t) continue;
      stepPlayer(b, i, this.world, this.phaseAt(t), DT, t); this.keep(t);
      if (b.did & DID.throw) { const k = was.indexOf(t); if (k >= 0) was.splice(k, 1); else this.ownThrow(t); }
    }
    b.tick = now;
    for (const t of was) this.tracks = this.tracks.filter(k => !(k.mine && !k.sure && k.launch.tick === t));    // that throw never happened
    const dx = ox - b.x, dy = oy - b.y, dz = oz - b.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), sl = this.slip;
    if (this.probe) this.probe('fix', { tick: T, d, alive: b.alive, act: own.act, reborn });
    if (d < 2 && !reborn) { st.sum += d; st.max = Math.max(st.max, d); sl.x += dx; sl.y += dy; sl.z += dz; if (Math.hypot(sl.x, sl.y, sl.z) > 2) sl.x = sl.y = sl.z = 0; }
    else sl.x = sl.y = sl.z = 0;                                     // a new round: be there, do not slide
  }

  // ------------------------------------------------------------------------------------------------ balls
  track(ball, mine, id) {
    return { id, b: ball, launch: { ...ball }, mine, sure: !mine, stopped: false, hold: 0, holdBy: -1, passed: 0, owed: null, lag: 0, lagFor: 1, from: 0, path: new Float64Array(PATH * 3), ex: 0, ey: 0, ez: 0, eAt: 0 };
  }
  spot(k, t) { const i = (t % PATH) * 3; k.path[i] = k.b.x; k.path[i + 1] = k.b.y; k.path[i + 2] = k.b.z; }

  ownThrow(t) {
    const h = this.past(t);
    if (!h) return;
    const k = this.track(launchBall(h, this.world, this.state.seed, t, -t), true, -t);
    this.emit({ type: 'throw', tick: t, slot: this.me, ball: { ...k.b } });
    this.launch(k, 0);
  }
  // age > 0: from a keyframe, already on its way
  onThrow(ball, age = 0, quiet = false) {
    if (this.known.has(ball.id) || this.done.has(ball.id) || !this.greeted) return;
    if (age > 600 || this.body.tick - ball.tick > 600) return;
    this.known.set(ball.id, this.body.tick);
    if (ball.owner === this.me) {
      const k = this.tracks.find(o => o.mine && !o.sure && Math.abs(o.launch.tick - ball.tick) <= 4);
      if (k) { this.stats.throwsMatched++; this.confirm(k, ball); return; }
      this.stats.throwsUnmatched++;
    }
    const k = this.track(ball, ball.owner === this.me, ball.id);
    k.sure = true;
    if (!quiet) this.emit({ type: 'throw', tick: ball.tick, slot: ball.owner, ball: { ...ball } });
    this.launch(k, age);
  }
  // Brings a ball up to the present. Somebody else's throw reaches us when it has already flown for a round trip: the picture
  // starts at the hand all the same and catches up quickly, quicker still if it is coming for us.
  launch(k, age) {
    const now = this.body.tick, start = k.b.tick + age, b = this.body;
    this.tracks.push(k);
    k.from = start; this.spot(k, start);
    k.retro = true;
    for (let t = start + 1; t <= now && !k.stopped; t++) this.fly(k, t);
    k.retro = false;
    const lag = Math.min(now - start, PATH - 8);
    if (lag <= 0 || k.mine || age > 0) return;
    const away = Math.max(0, Math.hypot(k.b.x - b.x, k.b.z - b.z) - 1) / (Math.hypot(k.b.vx, k.b.vz) + 1) * TICK;
    k.lag = lag; k.lagFor = clamp(Math.min(lag * 1.2, away * 0.6), 1, 18); k.lagAt = now;
  }
  confirm(k, ball) {
    const l = k.launch; k.sure = true; k.real = ball.id;
    if (k.stopped) this.done.set(ball.id, this.body.tick);
    const same = l.tick === ball.tick && Math.abs(l.x - ball.x) + Math.abs(l.y - ball.y) + Math.abs(l.z - ball.z) < 1e-3 && Math.abs(l.vx - ball.vx) + Math.abs(l.vy - ball.vy) + Math.abs(l.vz - ball.vz) < 1e-2 && Math.abs(l.wx - ball.wx) + Math.abs(l.wy - ball.wy) + Math.abs(l.wz - ball.wz) < 1e-2;
    if (same) this.stats.throwsExact++;
    k.launch = { ...ball };
    if (same || k.stopped) return;
    // Not quite what we thought: fly the true one, and let the picture drift over to it.
    const x = k.b.x, y = k.b.y, z = k.b.z, now = this.body.tick;
    this.refly(k, now);
    k.ex = x - k.b.x; k.ey = y - k.b.y; k.ez = z - k.b.z; k.eAt = this.time;
    if (Math.hypot(k.ex, k.ey, k.ez) > 3) k.ex = k.ey = k.ez = 0;
  }

  // From the hand again, up to tick `to`.
  refly(k, to) {
    k.b = { ...k.launch }; k.from = k.b.tick + k.b.age; k.hold = 0; k.passed = 0; k.owed = null; k.lag = 0; this.spot(k, k.from);
    k.retro = true; for (let t = k.from + 1; t <= to && !k.stopped; t++) this.fly(k, t); k.retro = false;
  }

  flyAll(t) {
    const news = this.snaps.length ? this.snaps[this.snaps.length - 1].tick : 0;
    let gone = false;
    for (const k of this.tracks) {
      if (!k.stopped) this.fly(k, t);
      if (k.hold && news > k.hold + 14) {                            // the host has seen that moment and said nothing: it missed
        k.hold = 0; k.passed |= 1 << k.holdBy; this.stats.freed++;
        if (k.owed) { const e = k.owed; k.owed = null; this.finish(k, e, t); }
      }
      if (k.mine && !k.sure && news > k.launch.tick + 25) k.drop = true;          // the host knows nothing of this throw
      if (k.drop || (k.stopped && !k.owed && (k.sure || !k.mine))) gone = true;
    }
    if (gone) this.tracks = this.tracks.filter(k => !(k.drop || (k.stopped && !k.owed && (k.sure || !k.mine))));
  }
  finish(k, e, t) {
    k.stopped = true;
    this.done.set(k.real ?? k.id, t);
    this.emit(e);
  }

  // One tick of one ball: what sim.js does in moveBall, except that touching a player settles nothing.
  fly(k, t) {
    const b = k.b, x0 = b.x, y0 = b.y, z0 = b.z, phase = this.phaseAt(t);
    flyBall(b, this.level, t, this.stormAt(t));
    this.spot(k, t);
    const stop = this.world.sweep(x0, y0, z0, b.x, b.y, b.z, b.radius), dx = b.x - x0, dy = b.y - y0, dz = b.z - z0;
    let first = stop ? stop.t : 1.000001, who = -1;
    const now = this.past(t), was = this.past(t - 1) || now;
    if (now && now.alive && b.owner !== this.me && this.state.players[this.me].alive) {
      const h = bodyHeight(now), ax = x0 - was.x, ay = y0 - was.y, az = z0 - was.z, bx = b.x - now.x, by = b.y - now.y, bz = b.z - now.z;
      if (Math.abs(ax) < 3 && Math.abs(az) < 3) {
        const u = sweepCapsule(ax, ay, az, bx, by, bz, MOVE.hitRadius + b.radius, MOVE.hitRadius, Math.max(MOVE.hitRadius, h - MOVE.hitRadius));
        if (u >= 0 && u < first) { first = u; who = this.me; }
        else if (isLive(phase) && b.team !== now.team) this.nearMiss(k, now, ax, ay, az, bx, by, bz, h, t);
      }
    }
    const news = this.snaps[this.snaps.length - 1];
    if (news && !k.hold) {
      for (let i = 0; i < MAX_PLAYERS; i++) {
        const p = news.players[i];
        if (i === this.me || i === b.owner || !p.alive || this.deadAt[i] >= 0 && news.tick < this.deadAt[i] || k.passed >> i & 1) continue;
        const f = clamp(t - news.tick, -20, LOOK_AHEAD) / TICK, px = p.x + p.vx * f, pz = p.z + p.vz * f;
        if (Math.abs(x0 - px) > 3 || Math.abs(z0 - pz) > 3) continue;
        const h = bodyHeight(p), r = MOVE.hitRadius * 0.8;           // a bit slim: better to wait for a sure thing than to blink
        const u = sweepCapsule(x0 - px, y0 - p.y, z0 - pz, b.x - px, b.y - p.y, b.z - pz, r + b.radius, r, Math.max(r, h - r));
        if (u < 0 || u >= first) continue;
        // Where the others are is only nearly right. A ball that would come for us next must stay in sight: better seen
        // passing through a neighbour's sleeve than not seen at all.
        if (this.threat(b)) { k.passed |= 1 << i; continue; }
        first = u; who = i;
      }
    }
    if (who >= 0 && !k.hold) {
      k.hold = t; k.holdBy = who; this.stats.held++;
      if (who === this.me && this.probe) this.probe('touch', { id: k.real ?? k.id, tick: t, late: k.retro, live: isLive(phase) && b.team !== this.body.team });
    }
    if (who < 0 && stop) {
      const x = x0 + dx * stop.t, y = y0 + dy * stop.t, z = z0 + dz * stop.t, i = impact(b, stop.nx, stop.ny, stop.nz, stop.kind);
      const e = { type: 'splat', tick: t, id: k.id, x, y, z, nx: stop.nx, ny: stop.ny, nz: stop.nz, kind: stop.kind, splat: i.splat, energy: i.energy, vx: b.vx, vy: b.vy, vz: b.vz, q: b.q };
      b.x = x; b.y = y; b.z = z;
      if (k.hold) { k.stopped = true; k.owed = e; } else this.finish(k, e, t);
    } else if (b.burst || t - b.tick > 10 * TICK || b.y < -30) {
      const e = { type: 'burst', tick: t, id: k.id, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz };
      if (k.hold) { k.stopped = true; k.owed = e; } else this.finish(k, e, t);
    }
  }
  // Is it on its way to us, give or take a metre?
  threat(b) {
    const m = this.body, dx = m.x - b.x, dz = m.z - b.z, v = Math.hypot(b.vx, b.vz);
    if (!m.alive || b.owner === this.me || v < 0.5) return false;
    const along = (dx * b.vx + dz * b.vz) / v, off = Math.abs(dx * b.vz - dz * b.vx) / v;
    return along > -0.8 && along < 12 && off < 1.2;
  }
  nearMiss(k, p, x0, y0, z0, x1, y1, z1, h, t) {
    if (k.felt || k.hold) return;
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, dd = dx * dx + dy * dy + dz * dz;
    if (dd < 1e-12) return;
    const my = clamp((y0 + y1) / 2, MOVE.hitRadius, Math.max(MOVE.hitRadius, h - MOVE.hitRadius)), u0 = -(x0 * dx + (y0 - my) * dy + z0 * dz) / dd;
    if (u0 > 1 || u0 < -1) return;
    const u = clamp(u0, 0, 1), cx = x0 + dx * u, cy = y0 + dy * u - my, cz = z0 + dz * u;
    if (cx * cx + cy * cy + cz * cz > (NEAR.dist + MOVE.hitRadius) ** 2) return;
    k.felt = true;
    this.emit({ type: 'near', tick: t, slot: this.me, by: k.b.owner, rolled: p.act === 'roll' || t - this.rolledAt <= NEAR.rollGrace * TICK });
  }
  // The host is done with this ball. Returns the id the renderer knows it by, or null if we have already shown its end.
  settle(id) {
    const had = this.done.has(id);
    this.done.set(id, this.body.tick);
    const k = this.tracks.find(o => (o.real ?? o.id) === id);
    if (k) this.tracks = this.tracks.filter(o => o !== k);
    return had ? null : k ? k.id : id;
  }

  // ------------------------------------------------------------------------------------------------ events from the host
  // show = false: only bring the state up to date (it happened between the keyframe and our being ready for it)
  onEvent(e, show, now) {
    const st = this.state, say = x => { if (show) { this.marks.event(x, now); this.emit(x); } };
    switch (e.type) {
      case 'hit': {
        const k = this.tracks.find(o => (o.real ?? o.id) === e.ball), id = k ? k.id : e.ball, v = st.players[e.slot], by = st.players[e.by];
        if (this.probe && e.slot === this.me) this.probe('hit', { id: e.ball, tick: e.tick, held: !!(k && k.hold && k.holdBy === this.me), k });
        this.settle(e.ball);
        v.alive = false; v.outs = (v.outs || 0) + 1; v.outBy = e.by; by.hits = (by.hits || 0) + 1; this.deadAt[e.slot] = e.tick;
        if (e.slot === this.me) { const b = this.body; b.alive = false; b.act = 'out'; b.actT = 0; b.vx = b.vz = 0; b.charge = 0; }
        say({ ...e, ball: id });
        break;
      }
      case 'friendly': { const id = this.settle(e.ball); say({ ...e, ball: id ?? e.ball }); break; }
      case 'splat': case 'burst': { const id = this.settle(e.id); if (id !== null) say({ ...e, id }); break; }
      case 'roll': case 'packed': case 'emote': if (e.slot !== this.me) say(e); break;
      case 'near': case 'empty': break;
      case 'wallUp': if (!st.walls.some(w => w.id === e.wall.id)) { st.walls = st.walls.concat(e.wall); this.world.setWalls(st.walls); } say(e); break;
      case 'wallHit': { const w = st.walls.find(o => o.id === e.id); if (w) w.hp = e.hp; say(e); break; }
      case 'wallDown': st.walls = st.walls.filter(w => w.id !== e.id); this.world.setWalls(st.walls); say(e); break;
      case 'phase': {
        const b = this.base, same = e.phase === this.shown.phase && e.round === this.shown.round && e.matchNo === this.shown.matchNo;
        if (e.matchNo === st.matchNo && e.tick >= b.tick) { b.tick = e.tick; b.phase = e.phase; b.end = e.end; b.round = e.round; }
        this.shown = { phase: e.phase, round: e.round, matchNo: e.matchNo };
        if (e.matchNo === st.matchNo) {
          st.phase = e.phase; st.phaseEnd = e.end; st.round = e.round;
          if (e.phase === 'prep' && !same) {                         // everybody back to the start, fresh snow
            st.walls = []; this.world.setWalls(st.walls); this.tracks.length = 0; this.marks.clear(); this.deadAt.fill(-1);
            for (const p of st.players) { p.alive = true; p.outBy = -1; }
          }
        }
        if (!same) say(e);
        break;
      }
      case 'roundWon': case 'matchWon': st.score[0] = e.score[0]; st.score[1] = e.score[1]; say(e); break;
      case 'join': { const p = st.players[e.slot]; p.name = e.name; p.look = e.look; p.bot = false; for (const f of ['outs', 'hits', 'throws', 'rollsDodged']) p[f] = 0; say(e); break; }
      case 'leave': { const p = st.players[e.slot]; p.bot = true; p.name = e.bot; say(e); break; }
      default: say(e);
    }
  }

  // ------------------------------------------------------------------------------------------------ for the renderer
  view(slot) {
    const st = this.state;
    if (!st) return null;
    const v = this.views[slot], p = st.players[slot];
    if (slot === this.me) this.viewMe(v); else if (!this.viewOther(v, slot)) this.viewStill(v, p);
    whoIs(v, p, this.me); this.marks.put(v, this.now);
    return finishView(v, this.level);
  }
  viewMe(v) {
    const b = this.body, f = clamp(this.ahead.at(this.time) - b.tick, 0, 1), a = this.past(b.tick - 1), back = a && Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 1 ? 1 - f : 0, s = this.slip;
    v.x = b.x + s.x; v.y = b.y + s.y; v.z = b.z + s.z;
    if (back) { v.x -= (b.x - a.x) * back; v.y -= (b.y - a.y) * back; v.z -= (b.z - a.z) * back; }
    v.vx = b.vx; v.vz = b.vz; v.yaw = b.yaw; v.pitch = b.pitch; v.act = b.act; v.actT = Math.max(0, b.actT - back * DT); v.charge = b.charge; v.crouch = b.crouch;
    v.rollX = b.rollX; v.rollZ = b.rollZ; v.alive = b.alive; v.view = b.view; v.q = b.q; v.ammo = b.ammo; v.stamina = b.stamina; v.builds = b.builds; v.cool = b.cool;
  }
  viewStill(v, p) {                  // no snapshot yet: as the keyframe has them
    v.x = p.x; v.y = p.y; v.z = p.z; v.vx = v.vz = 0; v.yaw = p.yaw; v.pitch = p.pitch; v.act = p.act; v.actT = p.actT; v.charge = p.charge; v.crouch = p.crouch;
    v.rollX = p.rollX; v.rollZ = p.rollZ; v.alive = p.alive; v.view = p.view || 0; v.q = p.q || 0; v.ammo = p.ammo; v.stamina = p.stamina; v.builds = 0; v.cool = 0;
  }
  viewOther(v, slot) {
    const list = this.snaps, n = list.length;
    if (!n) return false;
    const R = this.behind.at(this.time);
    let i = n - 1; while (i > 0 && list[i].tick > R) i--;
    const A = list[i], a = A.players[slot], B = i < n - 1 ? list[i + 1] : null, b = B && B.players[slot], since = Math.max(0, R - A.tick), old = st => (st.actT);
    let pick = a, actT = a.actT + since * DT;
    if (b) {
      const span = B.tick - A.tick, u = Math.min(1, since / span), dx = b.x - a.x, dz = b.z - a.z;
      if (dx * dx + dz * dz > 9 || (B.phase !== A.phase && B.phase === 'prep')) { v.x = a.x; v.y = a.y; v.z = a.z; if (u > 0.5) { v.x = b.x; v.y = b.y; v.z = b.z; } }      // back to the spawn, not across the yard
      else {
        // A curve through both places that leaves and arrives at the right speed
        const T = span * DT, u2 = u * u, u3 = u2 * u, h1 = u3 - 2 * u2 + u, h2 = u3 - u2, w = 3 * u2 - 2 * u3;
        v.x = a.x + dx * w + (h1 * a.vx + h2 * b.vx) * T; v.z = a.z + dz * w + (h1 * a.vz + h2 * b.vz) * T; v.y = a.y + (b.y - a.y) * u;
      }
      v.vx = a.vx + (b.vx - a.vx) * u; v.vz = a.vz + (b.vz - a.vz) * u; v.yaw = a.yaw + P.wrap(b.yaw - a.yaw) * u; v.pitch = a.pitch + (b.pitch - a.pitch) * u;
      v.charge = a.act === b.act ? a.charge + (b.charge - a.charge) * u : a.charge;
      const began = B.tick - old(b) * TICK;                          // when the next act started, somewhere in between
      if ((b.act !== a.act || b.actT < a.actT) && R >= began) { pick = b; actT = (R - began) * DT; v.charge = b.charge; }
    } else {
      const f = Math.min(since, LOOK_AHEAD) * DT;
      v.x = a.x + a.vx * f; v.y = a.y; v.z = a.z + a.vz * f; v.vx = since > LOOK_AHEAD ? 0 : a.vx; v.vz = since > LOOK_AHEAD ? 0 : a.vz; v.yaw = a.yaw; v.pitch = a.pitch; v.charge = a.charge;
    }
    let act = pick.act, alive = pick.alive; const N = list[n - 1], z = N.players[slot], lead = N.tick - R;
    // The arm is shown as soon as we know of it, not 110 ms later: the ball is already in the air. The feet are planted anyway.
    if (z.act === 'release' || z.act === 'follow') { act = z.act; actT = z.actT + Math.max(0, INTERP - lead) * DT; if (act === 'follow') actT = Math.min(actT, THROW.follow); v.charge = z.charge; this.actEnd[slot] = N.tick; }
    else if (this.actEnd[slot] > 0 && R <= this.actEnd[slot] + 2 && (act === 'windup' || act === 'release' || act === 'follow')) { act = 'free'; actT = 0; }
    if (this.deadAt[slot] >= 0 && R < this.deadAt[slot] + 3) { alive = false; act = 'out'; actT = (this.now - this.marks.hitAt[slot]) / 1000; }
    v.act = act; v.actT = Math.max(0, actT); v.alive = alive; v.crouch = pick.crouch; v.rollX = pick.rollX; v.rollZ = pick.rollZ; v.view = pick.view; v.stamina = z.stamina;
    P.ammoOf(pick, v.ammo); v.q = v.ammo.length ? v.ammo[0] : 0.6; v.builds = 0; v.cool = 0;
    return true;
  }
  balls() {
    const out = this.ballViews, now = this.body.tick, f = clamp(this.ahead.at(this.time) - now, 0, 1) - 1; let n = 0;
    for (const k of this.tracks) {
      if (k.stopped || k.hold) continue;
      let t = now + f;
      if (k.lag) { const u = (t - k.lagAt + 1) / k.lagFor; if (u >= 1) k.lag = 0; else t -= k.lag * (1 - Math.max(0, u)); }
      t = Math.max(k.from, now - PATH + 2, t);
      const i = Math.min(Math.floor(t), now), w = t - i, a = (i % PATH) * 3, b = (Math.min(i + 1, now) % PATH) * 3, p = k.path;
      let x = p[a] + (p[b] - p[a]) * w, y = p[a + 1] + (p[b + 1] - p[a + 1]) * w, z = p[a + 2] + (p[b + 2] - p[a + 2]) * w;
      if (k.ex || k.ey || k.ez) { const e = Math.max(0, 1 - (this.time - k.eAt) / 150); x += k.ex * e; y += k.ey * e; z += k.ez * e; if (!e) k.ex = k.ey = k.ez = 0; }
      fillBall(out.take(n++), k.b, k.id, x, y, z, k.mine);
    }
    return out.trim(n);
  }
  close() { this.dead = true; }

  // ------------------------------------------------------------------------------------------------ taking over
  // The host is gone and it is our turn: the last keyframe, brought up to the last snapshot when both are of the same
  // phase (the host sends a keyframe at every change of phase, so they nearly always are). null = we never had one.
  legacy() {
    const k = this.keyFrame;
    if (!k || this.me < 0) return null;
    const sim = JSON.parse(JSON.stringify(k.sim)), st = sim.state, s = this.snaps[this.snaps.length - 1], mine = this.state;
    if (s && s.tick > st.tick && s.matchNo === (st.matchNo & 0xffff) && s.phase === st.phase && s.round === (st.round & 255) && mine.matchNo === st.matchNo) {
      st.tick = s.tick; st.phaseEnd = s.phaseEnd; st.storm = s.storm; st.score = [s.score[0], s.score[1]];
      for (let i = 0; i < MAX_PLAYERS; i++) {
        const p = st.players[i], n = s.players[i], m = mine.players[i];
        for (const f in m) if (!(f in this.body)) p[f] = m[f];       // names, scores
        if (i === this.me) copyMotion(p, s.own);
        else {
          const ammo = p.ammo;
          for (const f of ['x', 'y', 'z', 'vx', 'vz', 'yaw', 'pitch', 'act', 'actT', 'alive', 'crouch', 'charge', 'stamina', 'rollX', 'rollZ', 'view']) p[f] = n[f];
          p.ammo = P.ammoOf(n); if (ammo.length === p.ammo.length) p.ammo = ammo;
          if (p.act === 'windup') p.q = p.ammo.length ? p.ammo[0] : 0.6;
          if ((p.act === 'windup' || p.act === 'release') && !p.ammo.length) { p.act = 'free'; p.charge = 0; }
          p.lock = 0; p.rollBuf = 0;
        }
        if (this.deadAt[i] >= s.tick) { p.alive = false; p.act = 'out'; p.actT = 0; p.vx = p.vz = 0; }
      }
      st.walls = mine.walls.map(w => ({ ...w }));
      // Balls in the air: thrown again from the same hand and flown up to that tick.
      st.balls = [];
      for (const t of this.tracks) {
        if (!t.sure || t.launch.tick > s.tick) continue;
        const b = { ...t.launch }; if (t.real !== undefined) b.id = t.real;
        let ok = true;
        for (let u = b.tick + b.age + 1; u <= s.tick && ok; u++) { const x = b.x, y = b.y, z = b.z; flyBall(b, this.level, u, this.stormAt(u)); ok = !b.burst && !this.world.sweep(x, y, z, b.x, b.y, b.z, b.radius); }
        if (!ok) continue;
        b.ox = t.launch.x; b.oz = t.launch.z; b.near = 0; st.balls.push(b);
      }
    }
    let top = st.nextId;
    for (const id of this.known.keys()) if (id >= top) top = id + 1;
    for (const w of st.walls) if (w.id >= top) top = w.id + 1;
    st.nextId = top + 20;
    return { sim, me: this.me, seats: { ...this.seats }, epoch: this.epoch + 1 };
  }
}
