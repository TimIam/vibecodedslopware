// Aisle of the Damned: how the computer-run members of a group walk with you. Each has a place of its own beside or behind
// you, so that they no longer all stand on the one spot nearest you.
//
//   march(w, leader, dt, { others, bodies })  ->  the formation, or null with nobody in it. Once a step, before anybody walks.
//     others: the players about ({ id, x, z }) who are not in w.ents. bodies: who walks in it; left out, the hired help and
//     the agents of your group in w.ents (kind 'ally', and not another player's: puppet)
//   F.walk(a, dt, move)            one step of a toward its place. move: the game's collision-aware mover
//   F.spread(a, dt, move, target)  in a fight: round the target, away from whoever stands too near, as far from it as before
//
// How it goes:
//   - the formation points where the leader TRAVELS, not where they look, and turns at a limited rate. A spin on the spot does
//     nothing. Turned right round, it is mirrored: whoever was on your west side stays there and falls in as you pass.
//   - a place is good when a body can stand there and walk to it from the leader in a straight line. If not, it moves in
//     closer, and if that is no good either, into the file: metres back along the way the leader really came. That way goes
//     through every door and over every bridge. Nothing solid is ever put in anybody's way: with no room at all they overlap.
//   - standing: everybody keeps a spot near their place until you walk off, or somebody stands on it.
//   - what is in the way of one of them is js/steer.js's business, as before.
// Pure: no DOM, no three. Everything it remembers hangs on the leader's own object, and that is a new one in every zone.
import * as C from './combat.js';
import { steer, navReset } from './steer.js';

export const FORM = {
  on: true,
  side: 1.9, near: 1.0, side2: 1.5, row: 3.0, tail: 3.9, tailPet: 5,       // the places, in metres: two beside you, two behind them, one at the back (the pet walks 3 m behind you)
  narrow: 0.6, file: 1.5,                                                   // drawn in; and one behind the other
  turn: 1.6, ease: 2.4,                                                     // how fast it turns: radians a second at most
  back: 0.7,                                                                // metres you go the other way before it is mirrored
  go: 0.8, still: 0.4, settle: 0.2,                                         // they set off once you are this far from where you stood
  room: 1.25, touch: 0.8,                                                   // what a body likes around it; nearer than touch they step aside
  pull: 2.5, hurry: [1.15, 1.35, 1.6], fastest: 14,                         // catching up: near, some way off, far behind
  lost: 48, stuck: 5, stuckAt: 12,                                          // hopelessly behind: put back beside you, like the pet
  ring: [2.1, 1.6], slide: 3.2,                                             // in a fight: from each other at arm's length, and at range
};
const H = Math.hypot, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), forms = new WeakMap();
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/** The place of number k of n: metres to the side, and back. */
export function placeOf(k, n, pet = false) {
  const s = k % 2 ? -1 : 1;
  if (k < 2) return [s * FORM.side, FORM.near];
  if (k < 4) return [s * FORM.side2, FORM.row];
  return k === 4 ? [0, pet ? FORM.tailPet : FORM.tail] : [s * FORM.side2, FORM.row + 2 * ((k >> 1) - 1)];
}

class Formation {
  constructor(w, h) { this.w = w; this.h = h; this.men = new Map(); this.around = []; this.list = []; this.reset(); this.fresh = true; }
  reset() {
    const h = this.h;
    this.x = h.x; this.z = h.z; this.vx = this.vz = this.speed = 0; this.dir = h.face || 0; this.mirror = 1; this.gone = 0; this.stood = 1;
    this.run = false; this.ax = h.x; this.az = h.z; this.trail = [];
    for (const m of this.men.values()) { m.rest = null; m.vx = m.vz = 0; m.level = 0; m.okSince = 0; }
  }

  step(dt, bodies, others) {
    const { h, w } = this; this.list = bodies; this.dt = dt;
    let dx = h.x - this.x, dz = h.z - this.z, d = H(dx, dz);
    if (d > Math.max(3, dt * 45)) { this.reset(); this.fresh = d > 15; dx = dz = d = 0; }      // a charge, a leap, a trip home
    this.x = h.x; this.z = h.z;
    const k = 1 - Math.exp(-14 * dt); this.vx += (dx / dt - this.vx) * k; this.vz += (dz / dt - this.vz) * k; this.speed = Math.min(FORM.fastest, H(this.vx, this.vz));
    if (d > 0.3 * dt) this.head(dx, dz, d, dt);
    this.sin = Math.sin(this.dir); this.cos = Math.cos(this.dir);
    const p = this.trail[this.trail.length - 1];
    if (!p || H(p[0] - h.x, p[1] - h.z) > 0.4) { this.trail.push([h.x, h.z]); if (this.trail.length > 70) this.trail.splice(0, 20); }
    // walking, or standing about
    if (this.run) { this.stood = this.speed < FORM.still ? this.stood + dt : 0; if (this.stood > FORM.settle) { this.run = false; this.ax = h.x; this.az = h.z; for (const m of this.men.values()) m.rest = null; } }
    else if (H(h.x - this.ax, h.z - this.az) > FORM.go) { this.run = true; this.stood = 0; }
    this.roll(bodies, others);
    if (this.fresh) { this.fresh = false; this.lineUp(); }
  }
  // where it points: after the leader's feet
  head(dx, dz, d, dt) {
    const a = wrap(Math.atan2(dx, dz) - this.dir);
    if (Math.abs(a) > 2.1) { if ((this.gone += d) < FORM.back) return; this.dir = wrap(this.dir + Math.PI); this.mirror = -this.mirror; this.gone = 0; return; }
    this.gone = Math.max(0, this.gone - d);
    this.dir = wrap(this.dir + clamp(a * (1 - Math.exp(-FORM.ease * dt)), -FORM.turn * dt, FORM.turn * dt));
  }
  // who is in it, and who has which place: the same one for as long as they are here (the fallen keep theirs). A newcomer
  // takes the free place nearest to them. Where somebody left, the last one moves up.
  roll(bodies, others) {
    const men = this.men, h = this.h, w = this.w;
    let changed = bodies.length !== men.size; for (const a of bodies) if (men.get(a)?.a !== a) changed = true;
    this.around.length = 0; this.pet = false;
    for (const e of w.ents) if (e !== h && e.alive && !men.has(e) && (e.kind === 'ally' || e.kind === 'pet' || e.kind === 'agent' || e.kind === 'player') && Math.abs(e.x - h.x) < 24 && Math.abs(e.z - h.z) < 24 && !bodies.includes(e)) { this.around.push(e); if (e.ownerId === h.id && !e.stationary) this.pet = true; }
    for (const o of others) if (Math.abs(o.x - h.x) < 12 && Math.abs(o.z - h.z) < 12 && !bodies.some(b => b.key === o.id)) this.around.push(o);
    if (!changed) return;
    for (const a of men.keys()) if (!bodies.includes(a)) men.delete(a);
    const n = bodies.length, taken = new Set(); for (const m of men.values()) taken.add(m.k);
    const free = () => { const l = []; for (let k = 0; k < n; k++) if (!taken.has(k)) l.push(k); return l; };
    for (const m of [...men.values()].sort((a, b) => b.k - a.k)) if (m.k >= n) { const k = free()[0]; taken.delete(m.k); m.k = k; taken.add(k); m.rest = null; }
    for (const k of free()) {
      const [x, z] = this.spot(k, n, 1); let best = null, bd = Infinity;
      for (const a of bodies) if (!men.has(a)) { const d = H(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
      if (best) men.set(best, { a: best, k, level: 0, okSince: 0, checkAt: 0, vx: 0, vz: 0, rest: null, free: true, freeAt: 0, lookAt: 0, seen: w.t });
    }
  }
  // just come in, and all in a heap: straight to their places
  lineUp() {
    const l = this.list;
    for (const m of this.men.values()) {
      const a = m.a; if (!a.alive || H(a.x - this.h.x, a.z - this.h.z) > 7) continue;
      if (H(a.x - this.h.x, a.z - this.h.z) > 0.9 && !l.some(o => o !== a && H(o.x - a.x, o.z - a.z) < 0.9)) continue;
      const s = this.pick(m); if (this.reach(s[0], s[1])) { a.x = s[0]; a.z = s[1]; a.face = this.dir; navReset(a); m.rest = s; }
    }
  }

  // ---------------------------------------------------------------- the places
  spot(k, n, wide) {
    const [s, b] = placeOf(k, n, this.pet), side = s * this.mirror * wide, sin = Math.sin(this.dir), cos = Math.cos(this.dir);
    return [this.h.x + cos * side - sin * b, this.h.z - sin * side - cos * b];
  }
  // the ground the leader is on: beside a bridge there is no place, unless they swim themselves
  get ground() { const w = this.w; return w.swim && !(this.h.wet > 0) ? w.canWalk : w.canStand; }
  line(x, z, tx, tz) { const g = this.ground; return !g || (g(tx, tz) && (g.clearLine ? g.clearLine(x, z, tx, tz) : g((x + tx) / 2, (z + tz) / 2))); }
  reach(x, z) { return this.line(this.h.x, this.h.z, x, z); }
  // metres back along the way the leader came: [x, z, and which way it goes there]
  file(m) {
    let left = FORM.file * (m.k + 1 + (this.pet && m.k ? 1 : 0)), x = this.h.x, z = this.h.z, ux = this.sin, uz = this.cos;
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const [px, pz] = this.trail[i], d = H(px - x, pz - z); if (d < 1e-6) continue;
      ux = (x - px) / d; uz = (z - pz) / d; if (d >= left) return [x - ux * left, z - uz * left, ux, uz];
      left -= d; x = px; z = pz;
    }
    while (left > 0.3 && !this.line(x, z, x - ux * left, z - uz * left)) left -= 0.7;
    return left > 0.3 ? [x - ux * left, z - uz * left, ux, uz] : [x, z, ux, uz];
  }
  // how wide it may walk: 0 its own place, 1 drawn in, 2 in the file. In at once, out again after a while of room
  widen(m) {
    const t = this.w.t; if (t < m.checkAt) return; m.checkAt = t + 0.12 + 0.03 * m.k;
    const good = wide => { const [x, z] = this.spot(m.k, this.men.size, wide); return this.reach(x, z) && (this.speed < 1 || this.line(x, z, x + this.vx * 0.35, z + this.vz * 0.35)); };
    let to = good(1) ? 0 : good(FORM.narrow) ? 1 : 2;
    if (m.k === 4) for (const o of this.men.values()) if (o.level === 2 && o !== m) to = 2;      // the one at the back does not walk into the file in front of it
    if (to >= m.level) { m.level = to; m.okSince = t; } else if (t - m.okSince > 0.6) { m.level = to; m.okSince = t; }
  }
  goal(m) { this.widen(m); if (m.level === 2) return this.file(m); const [x, z] = this.spot(m.k, this.men.size, m.level ? FORM.narrow : 1); return [x, z, this.sin, this.cos]; }
  // is (x, z) far enough from everybody, and from the spots the others keep?
  roomy(x, z, m, r = FORM.room) {
    if (H(x - this.h.x, z - this.h.z) < r) return false;
    for (const o of this.around) if (H(x - o.x, z - o.z) < r) return false;
    for (const o of this.men.values()) if (o !== m && o.a.alive && o.rest && H(x - o.rest[0], z - o.rest[1]) < r) return false;      // (whoever has none yet will look for one)
    return true;
  }
  // where to stand: at its place, a little out of line; drawn in; in the file if that is near; else the nearest spot with room
  // that is not in front of you; else in the file, on whoever is there
  pick(m) {
    const n = this.men.size, id = m.k * 12 + 5, full = this.spot(m.k, n, 1), g = this.file(m), ok = (x, z) => this.roomy(x, z, m) && this.reach(x, z);
    for (const [x, z] of [[full[0] + Math.cos(id) * 0.35, full[1] + Math.sin(id) * 0.35], full, this.spot(m.k, n, FORM.narrow)]) if (ok(x, z)) return [x, z];
    if (H(g[0] - this.h.x, g[1] - this.h.z) < 4.6 && this.roomy(g[0], g[1], m)) return [g[0], g[1]];
    let best = null, bd = Infinity;
    for (const r of [1.7, 2.5, 3.3, 4.2]) for (let i = 2; i < 13; i++) { const q = this.dir + i * Math.PI / 7, x = this.h.x + Math.sin(q) * r, z = this.h.z + Math.cos(q) * r, d = H(x - g[0], z - g[1]) + 0.3 * H(x - m.a.x, z - m.a.z); if (d < bd && ok(x, z)) { bd = d; best = [x, z]; } }
    return best || [g[0], g[1]];
  }

  // ---------------------------------------------------------------- one step of one of them
  walk(a, dt, move) {
    const m = this.men.get(a), w = this.w, h = this.h, t = w.t; if (!m) return;
    if (t - m.seen > 0.25) { m.rest = null; m.vx = m.vz = 0; }      // it was in a fight, or held
    m.seen = t;
    const own = a.cc ? C.moveSpeed(w, a) : 6; if (!(own > 0)) { m.vx = m.vz = 0; return; }
    let g, rest = !this.run;
    if (rest) {
      if (m.rest && t > m.lookAt) {      // somebody came to stand on it
        m.lookAt = t + 0.4; const [x, z] = m.rest, on = o => H(x - o.x, z - o.z) < FORM.touch;
        if (on(h) || this.around.some(on)) { const s = this.pick(m); if (this.roomy(s[0], s[1], m)) m.rest = s; }
      }
      g = m.rest ||= this.pick(m);
    } else g = this.goal(m);
    const ex = g[0] - a.x, ez = g[1] - a.z, d = H(ex, ez);
    if (!h.calm && (d > FORM.lost || (d > FORM.stuckAt && (a.nav?.stuck || 0) > FORM.stuck))) {      // (calm: on a horse. They are fetched where it stops)
      [a.x, a.z] = this.reach(g[0], g[1]) ? g : w.besideOwner?.(h) || [h.x, h.z]; navReset(a); m.vx = m.vz = 0; return;
    }
    if (rest && d < 0.12) {
      m.vx = m.vz = 0; m.still = (m.still || 0) + dt;
      if (m.still > 0.45 && !m.faced) { m.faced = true; const s = placeOf(m.k, 9)[0] * this.mirror; a.face = wrap(this.dir + clamp(s, -1, 1) * (0.3 + 0.12 * (m.k % 3)) + (s ? 0 : 0.15)); }      // half an eye on what is out there
      return;
    }
    m.still = 0; m.faced = false;
    // as fast as you, or its own pace, and a little more to catch up. A snare is a snare; in the water nobody runs
    const slowed = a.cc && own < a.speed * (a.waterPace || 1) * 0.97, wet = a.waterPace < 1;
    const top = (slowed || wet ? own : Math.max(own, this.speed)) * (slowed ? 1 : FORM.hurry[d < 1.5 ? 0 : d < 6 ? 1 : 2]);
    let vx, vz;
    if (rest) { const s = Math.min(top, d * 4); vx = ex / d * s; vz = ez / d * s; }
    else {
      const f = this.speed;
      vx = g[2] * f; vz = g[3] * f; if (m.level < 2) { vx = this.vx; vz = this.vz; }
      const along = f > 0.5 ? [vx / f, vz / f] : null; vx += ex * FORM.pull; vz += ez * FORM.pull;
      if (along && d < 6) { const b = vx * along[0] + vz * along[1]; if (b < 0) { vx -= along[0] * b; vz -= along[1] * b; } }      // ahead of its place: it waits for you, it does not run back
      const push = (o, r, k) => { const x = a.x - o.x, z = a.z - o.z, l = H(x, z); if (l >= r) return; const s = (1 - l / r) * k, q = m.k * 2.4; vx += (l > 0.01 ? x / l : Math.cos(q)) * s; vz += (l > 0.01 ? z / l : Math.sin(q)) * s; };
      push(h, FORM.room, 5); for (const o of this.around) push(o, FORM.room, 3); for (const o of this.men.values()) if (o !== m && o.a.alive) push(o.a, FORM.room, 4);
    }
    const s0 = H(vx, vz); if (s0 > top) { vx *= top / s0; vz *= top / s0; }
    const k = 1 - Math.exp(-12 * dt); m.vx += (vx - m.vx) * k; m.vz += (vz - m.vz) * k;
    const s = H(m.vx, m.vz); if (s < 0.05) return;
    if (t >= m.freeAt) { m.freeAt = t + 0.1; m.free = this.line(a.x, a.z, g[0], g[1]) && this.line(a.x, a.z, a.x + m.vx * 0.3, a.z + m.vz * 0.3); }
    if (m.free) { if (a.nav) a.nav.stuck = 0; if (s > 0.6) a.face = Math.atan2(m.vx, m.vz); move(a, m.vx * dt, m.vz * dt); return; }
    const x = a.x, z = a.z, go = Math.min(d, clamp(d * 3, s, top) * dt); a.face = Math.atan2(ex, ez);
    const stuck = steer(w, a, g[0], g[1], go, move, 0.3); m.vx = (a.x - x) / dt; m.vz = (a.z - z) / dt;
    if (rest && stuck > 1.5 && d < FORM.stuckAt) m.rest = [a.x, a.z];      // near enough
  }

  // In a fight the simulation says how far from the target it stands (js/fight.js stepCompanion) and this only moves it round
  // the target, so nothing about who can hit whom changes.
  spread(a, dt, move, tgt) {
    const m = this.men.get(a), w = this.w; if (!m) return;
    const rx = a.x - tgt.x, rz = a.z - tgt.z, r = H(rx, rz); if (r < 0.5 || r > 30) return;
    const own = a.cc ? C.moveSpeed(w, a) : 6; if (!(own > 0)) return;
    const tx = -rz / r, tz = rx / r, R = FORM.ring[r < 4 ? 0 : 1]; let push = 0;
    const from = (o, k, i) => { const dx = a.x - o.x, dz = a.z - o.z, l = H(dx, dz); if (l >= R) return; let s = l > 0.01 ? (dx * tx + dz * tz) / l : 0; if (Math.abs(s) < 0.3) s = m.k < i ? -1 : 1; push += s * (1 - l / R) * k; };
    from(this.h, 1.6, -1); for (const o of this.around) if (o !== tgt) from(o, 1.4, -1);
    for (const o of this.men.values()) if (o !== m && o.a.alive) from(o.a, 1, o.k);
    if (Math.abs(push) < 0.05) return;
    const q = clamp(push * 6, -1, 1) * Math.min(FORM.slide, own * 0.6) * Math.min(1, Math.abs(push) * 6) * dt / r, s = Math.sin(q), c = Math.cos(q);
    move(a, rx * c - rz * s - rx, rx * s + rz * c - rz);
  }
}

export function march(w, h, dt, { others = [], bodies = w.ents.filter(e => e.kind === 'ally' && !e.puppet) } = {}) {
  if (!FORM.on || !bodies.length || !h || !(dt > 0)) return null;
  let f = forms.get(h); if (!f || f.w !== w) forms.set(h, f = new Formation(w, h));
  f.step(dt, bodies, others); return f;
}
/** Tests and debugging: the formation behind this leader. */
export const formOf = h => forms.get(h) || null;
