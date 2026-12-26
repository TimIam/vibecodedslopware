// The whole simulation: no graphics, runs in Node. Metres, kilograms, seconds. x along the bridge, y up, z towards the attackers.
// Body axes: x forward, y up, z right. Fixed step DT.
import { ARSENAL, SEAS } from "./arsenal.js";
export const DT = 1 / 120, G = 9.81, RHO = 1025, SEABED = -12, SHORE = 1060;
export const RAIL = 0, ROAD = -54;
const { sin, cos, hypot, max, min, abs, sqrt, PI, exp, sign, atan2, cbrt } = Math;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const wrap = (a) => a - 2 * PI * Math.round(a / (2 * PI));
export const V = { add, sub, mul, dot, cross, len, norm, wrap };
// quaternion [x,y,z,w]
export const rot = (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, t, q[3]), cross(u, t)); };
const unrot = (q, v) => rot([-q[0], -q[1], -q[2], q[3]], v);
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qaxis = (ax, a) => { const s = sin(a / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, cos(a / 2)]; };
const qnorm = (q) => { const l = hypot(...q); return q.map((v) => v / l); };
// heading 0 = towards -z (the bridge), positive = to the right (+x); then pitch up, then bank right
export const qEuler = (hdg, pitch, bank) => qmul(qmul(qaxis([0, 1, 0], PI / 2 - hdg), qaxis([0, 0, 1], pitch)), qaxis([1, 0, 0], bank));
export const headingOf = (f) => atan2(f[0], -f[2]);

// ---------- textbook physics ----------
export const airDensity = (h) => 1.225 * exp(-max(0, h) / 8500);
export const airBlast = (W, R) => { const Z = max(0.25, R / cbrt(W)); return 0.085 / Z + 0.3 / (Z * Z) + 0.8 / (Z ** 3); }; // Sadovsky, MPa
export const waterShock = (W, R) => 52.4 * (cbrt(W) / max(R, 0.3)) ** 1.13;                                             // Cole, MPa

export function makeWaves(seaIndex, windDir, rnd) { // long-crested deep-water components
  const Hs = SEAS[seaIndex][1], out = [], L0 = 10 + Hs * 16, parts = [1.5, 1, 0.62, 0.38, 0.22], a0 = [0.3, 0.55, 0.45, 0.28, 0.16];
  const norm2 = sqrt(a0.reduce((s, a) => s + a * a, 0) / 2);
  parts.forEach((p, i) => { const k = 2 * PI / (L0 * p), th = windDir + (rnd() - 0.5) * 1.1; out.push({ a: a0[i] / norm2 * Hs / 4, k, w: sqrt(G * k), dx: sin(th), dz: cos(th), ph: rnd() * 6.28 }); });
  return out;
}

// ---------- bridge: a node-and-stick structure, frozen until something fails ----------
// tough = charge in kg that would fell the part on its own in contact. Invented, tuned for play.
const TOUGH = { pier: 2600, archpier: 4200, railspan: 1500, roadspan: 900, rib: 1500, bay: 750 };
export const ARCH = { L: 227, BASE: 35, RISE: 45, N: 12 }, SPAN = 63;
const deckY = (x) => { const d = max(0, abs(x) - 300); return 35 - 24 * (d / 760) ** 1.3; };
export class Bridge {
  constructor(rnd) {
    this.rnd = rnd; this.nodes = []; this.sticks = []; this.parts = []; this.cut = { road: false, rail: false }; this.live = false;
    const X = ARCH.L / 2;
    for (const line of ["rail", "road"]) {
      const z = line === "rail" ? RAIL : ROAD, w = line === "rail" ? 6.5 : 13.5;
      const pier = (x, kind) => { const top = deckY(x) - 3.6; return this.part({ kind, line, name: `${line} ${kind === "archpier" ? "arch support" : "pier"}`, x, z, top, tough: TOUGH[kind], box: kind === "archpier" ? [5, 0, 15] : [3, 0, line === "rail" ? 4.5 : 7] }); };
      const ends = {};
      for (const e of [-1, 1]) {
        ends[e] = pier(e * (X + 3), "archpier"); let prev = ends[e];
        for (let x = X + 3 + SPAN; prev.x * e < SHORE - 20; x += SPAN) {
          const p = pier(e * x, "pier"), a = prev, xa = a.x, xb = p.x, ya = deckY(xa), yb = deckY(xb);
          const s = this.part({ kind: "span", line, name: `${line} span`, x: (xa + xb) / 2, z, w, tough: TOUGH[line + "span"], ends: [a, p] });
          const A = this.node([xa, ya, z]), M = this.node([(xa + xb) / 2, (ya + yb) / 2, z]), M2 = this.node(M.p), B = this.node([xb, yb, z]);
          s.n = [A, M, B, M2]; s.halves = [this.stick(A, M, s), this.stick(M2, B, s)]; s.joint = this.stick(M, M2, null); s.bend = this.stick(A, B, null);
          a.spans.push([s, A]); p.spans.push([s, B]); prev = p;
        }
      }
      // tied arch: ribs as one chain, deck bays hang on their own
      const N = ARCH.N, rn = []; const arch = { line, ribs: [], bays: [], down: false, ends: [ends[-1], ends[1]] }; ends[-1].arch = ends[1].arch = arch;
      for (let i = 0; i <= N; i++) { const u = i / N; rn.push(this.node([-X + ARCH.L * u, ARCH.BASE + ARCH.RISE * 4 * u * (1 - u), z])); }
      for (let i = 0; i < N; i++) {
        const xa = -X + ARCH.L * i / N, xb = -X + ARCH.L * (i + 1) / N;
        const r = this.part({ kind: "rib", line, name: `${line} arch rib`, x: (xa + xb) / 2, z, w: line === "rail" ? 8.5 : 14, tough: TOUGH.rib, arch }); r.halves = [this.stick(rn[i], rn[i + 1], r)]; arch.ribs.push(r);
        const b = this.part({ kind: "bay", line, name: `${line} arch deck`, x: (xa + xb) / 2, z, w, tough: TOUGH.bay * (line === "rail" ? 1.4 : 1), arch }); b.n = [this.node([xa, 35, z]), this.node([xb, 35, z])]; b.halves = [this.stick(b.n[0], b.n[1], b)]; arch.bays.push(b);
      }
      arch.nodes = rn; this[line + "Arch"] = arch;
    }
  }
  part(o) { const p = { id: this.parts.length, dmg: 0, down: false, spans: [], ...o }; this.parts.push(p); return p; }
  node(p) { const n = { p: [...p], o: [...p], fix: true }; this.nodes.push(n); return n; }
  stick(a, b, part) { const s = { a, b, L: len(sub(a.p, b.p)), on: true, part }; this.sticks.push(s); return s; }
  free(n) { if (!n.fix) return; n.fix = false; n.o = [n.p[0] + (this.rnd() - 0.5) * 0.006, n.p[1], n.p[2] + (this.rnd() - 0.5) * 0.006]; this.live = true; this.still = 0; }
  aimPoint(p) { return p.kind.includes("pier") ? [p.x, 1, p.z] : p.kind === "rib" ? mul(add(p.halves[0].a.p, p.halves[0].b.p), 0.5) : [p.x, deckY(p.x) - 1, p.z]; }
  dist(part, p) { // distance from a point to the part's surface, 0 inside
    if (part.kind.includes("pier")) { if (part.down && p[1] > -4) return 1e9; const b = part.box; const footing = p[1] < 3 ? 2.5 : 0;
      return hypot(max(0, abs(p[0] - part.x) - b[0] - footing), max(0, p[1] - part.top), max(0, abs(p[2] - part.z) - b[2] - footing)); }
    let best = 1e9;
    for (const h of part.halves) { const a = h.a.p, d = sub(h.b.p, a), L2 = dot(d, d), t = clamp(dot(sub(p, a), d) / L2, 0, 1), c = add(a, d, t), q = sub(p, c);
      if (part.kind === "rib") best = min(best, hypot(q[0], q[1], max(0, abs(abs(q[2]) - part.w)) - 1) - 1.3);
      else best = min(best, hypot(max(0, abs(dot(q, norm(d)))), max(0, q[1] - 0.8, -q[1] - 3.2), max(0, abs(q[2]) - part.w))); }
    return max(0, best);
  }
  hit(p, r) { // part touched by a sphere, if any
    const z = p[2]; if (z > 22 || z < -76 || p[1] > 86) return null;
    for (const q of this.parts) if (abs(q.x - p[0]) < 48 && this.dist(q, p) <= r) return q;
    return null;
  }
  blast(p, W, wet) {
    const report = [];
    for (const q of this.parts) {
      if (abs(q.x - p[0]) > 80) continue;
      const R = this.dist(q, p); if (R > 40) continue;
      const Z = (R + 0.4) / cbrt(W), pier = q.kind.includes("pier");
      const couple = pier ? (wet ? 1.35 : 0.55) : wet ? 0.15 : 1;
      const d = couple * (W / q.tough) ** (2 / 3) / (1 + (Z / 0.32) ** 2.4);
      if (d < 0.004) continue;
      q.dmg += d; report.push({ part: q, d, R });
      if (q.dmg >= 1 && !q.down) this.fail(q, p);
    }
    this.check(); return report.sort((a, b) => b.d - a.d);
  }
  fail(q, at) {
    if (q.down) return; q.down = true; this.events?.push({ type: "fail", part: q, p: this.aimPoint(q) });
    if (q.kind === "span") { q.bend.on = q.joint.on = false; this.free(q.n[1]); this.free(q.n[3]); } // breaks in two, each half still resting on its pier
    else if (q.kind === "pier" || q.kind === "archpier") { for (const [s, n] of q.spans) { this.free(n); this.free(s.n[1]); this.free(s.n[3]); s.down = true; } if (q.arch) this.dropArch(q.arch, q); }
    else if (q.kind === "bay") { this.free(q.n[0]); this.free(q.n[1]); }
    else if (q.kind === "rib") { q.halves[0].on = false; this.dropArch(q.arch); }
  }
  dropArch(a, pier) {
    if (!a.down) { a.down = true; a.nodes.forEach((n) => this.free(n)); for (const b of a.bays) { b.down = true; this.free(b.n[0]); this.free(b.n[1]); } a.ribs.forEach((r) => r.down = true); }
    if (pier) this.free(pier === a.ends[0] ? a.nodes[0] : a.nodes.at(-1));
  }
  check() { for (const l of ["road", "rail"]) if (!this.cut[l] && this.parts.some((p) => p.line === l && p.down && p.kind !== "rib")) { this.cut[l] = true; this.events?.push({ type: "cut", line: l }); } }
  step(dt, splash) {
    if (!this.live) return; let moving = 0;
    for (const n of this.nodes) if (!n.fix) {
      const wet = n.p[1] < 0, d = wet ? 1 - 2.2 * dt : 1 - 0.02 * dt, g = wet ? G * 0.8 : G, v = [(n.p[0] - n.o[0]) * d, (n.p[1] - n.o[1]) * d, (n.p[2] - n.o[2]) * d];
      if (!wet && n.p[1] + v[1] - g * dt * dt < 0) { splash(n.p, -v[1] / dt); v[1] *= 0.45; }
      n.o = n.p; n.p = [n.p[0] + v[0], n.p[1] + v[1] - g * dt * dt, n.p[2] + v[2]];
      if (n.p[1] < SEABED + 1) { n.p[1] = SEABED + 1; n.o = [n.p[0] - v[0] * 0.3, n.p[1], n.p[2] - v[2] * 0.3]; }
      moving = max(moving, abs(v[1]) / dt);
    }
    for (let k = 0; k < 8; k++) for (const s of this.sticks) if (s.on && !(s.a.fix && s.b.fix)) {
      const d = sub(s.b.p, s.a.p), l = len(d) || 1, e = (l - s.L) / l, wa = s.a.fix ? 0 : 1, wb = s.b.fix ? 0 : 1, f = e / (wa + wb);
      if (wa) s.a.p = add(s.a.p, d, f); if (wb) s.b.p = add(s.b.p, d, -f);
    }
    for (const s of this.sticks) if (s.on && s.part && s.a.fix !== s.b.fix && abs(s.a.p[1] - s.b.p[1]) > s.L * 0.72) this.free(s.a.fix ? s.a : s.b); // too steep: slides off its pier
    this.still = moving < 0.08 ? this.still + dt : 0; if (this.still > 3) this.live = false;
  }
}

// ---------- floating booms with nets hung under them ----------
export class Boom {
  constructor(z, o) {
    Object.assign(this, { z, ds: 8, m: 260, k: 3e5, limit: 220e3, depth: 6 }, o); this.n = []; this.whole = [];
    for (let x = -SHORE; x <= SHORE; x += this.ds) this.n.push({ x, z: z + sin(x * 0.02) * 4, vx: 0, vz: 0, fx: 0, fz: 0, x0: x, z0: z + sin(x * 0.02) * 4, moor: this.n.length % 3 === 0 });
    this.whole = this.n.slice(1).map(() => true); this.rest = this.ds * 1.03; this.busy = 0;
  }
  gaps() { const out = []; let a = -1; for (let i = 0; i <= this.whole.length; i++) { if (i < this.whole.length && !this.whole[i]) { if (a < 0) a = i; } else if (a >= 0) { out.push({ x: -SHORE + (a + i) / 2 * this.ds, w: (i - a) * this.ds }); a = -1; } } return out; }
  tear(i, ev) { if (this.whole[i]) { this.whole[i] = false; const n = this.n[i]; ev.push({ type: "boom", p: [n.x + 4, 0, n.z] }); this.busy = 6; } }
  blast(p, W, ev) { const r = 1.9 * cbrt(W); for (let i = 0; i < this.whole.length; i++) { const a = this.n[i], b = this.n[i + 1]; if (hypot((a.x + b.x) / 2 - p[0], (a.z + b.z) / 2 - p[2], p[1]) < r) this.tear(i, ev); }
    if (abs(p[2] - this.z) < 80) { this.busy = 6; for (const n of this.n) { const d = hypot(n.x - p[0], n.z - p[2]); if (d < 60) { const v = W * 0.02 / (1 + d * d / 60); n.vx += (n.x - p[0]) / (d + 1) * v; n.vz += (n.z - p[2]) / (d + 1) * v; } } } }
  touch(v, wave, dt, ev) { // hull against net: equal and opposite forces
    if (abs(v.p[2] - this.z) > 45 && !v.snag) return 0;
    const f = rot(v.q, [1, 0, 0]), bow = add(v.p, f, v.a.L / 2), stern = add(v.p, f, -v.a.L / 2), top = v.p[1] + (v.a.type === "sub" ? v.a.H / 2 : 0.2), keel = v.p[1] - v.a.H / 2;
    let force = 0; const w = wave(v.p[0], v.p[2]);
    if (keel > w + 0.45 || top < w - this.depth) return 0;   // over the top, or underneath
    const i0 = clamp(Math.floor((v.p[0] + SHORE) / this.ds) - 4, 0, this.whole.length - 1), i1 = min(i0 + 9, this.whole.length);
    for (let i = i0; i < i1; i++) if (this.whole[i]) {
      const a = this.n[i], b = this.n[i + 1]; let sx = b.x - a.x, sz = b.z - a.z; const L2 = sx * sx + sz * sz;
      const u = ((bow[0] - a.x) * sx + (bow[2] - a.z) * sz) / L2; if (u < 0 || u > 1) continue;
      const l = sqrt(L2), nx = -sz / l, nz = sx / l, s = (v.side ??= {})[this.z] ??= sign((v.p[0] - a.x) * nx + (v.p[2] - a.z) * nz) || 1;
      const pen = -s * ((bow[0] - a.x) * nx + (bow[2] - a.z) * nz);
      if (pen <= 0 || pen > v.a.L + 6) continue;
      this.busy = 4; const vn = -s * (v.v[0] * nx + v.v[2] * nz) + s * ((a.vx + b.vx) / 2 * nx + (a.vz + b.vz) / 2 * nz);
      const F = clamp(1.6e5 * pen + 2500 * vn, 0, 6e5); force += F;
      const px = -s * nx * F, pz = -s * nz * F; a.fx += px * (1 - u); a.fz += pz * (1 - u); b.fx += px * u; b.fz += pz * u;
      v.f = add(v.f, [-px, 0, -pz]); v.tau[1] += F * v.a.L * 0.12 * (u - 0.5);
      if (stern) v.netted = 0.25;
    }
    return force;
  }
  step(dt, ev) {
    if (this.busy <= 0) return; this.busy -= dt;
    const N = this.n;
    for (let i = 0; i < this.whole.length; i++) if (this.whole[i]) {
      const a = N[i], b = N[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = hypot(dx, dz), e = l - this.rest; if (e <= 0) continue;
      const T = this.k * e; if (T > this.limit) { this.tear(i, ev); continue; }
      const c = 2500 * ((b.vx - a.vx) * dx + (b.vz - a.vz) * dz) / l, fx = (T + c) * dx / l, fz = (T + c) * dz / l; a.fx += fx; a.fz += fz; b.fx -= fx; b.fz -= fz;
    }
    for (const n of N) {
      const k = n.moor ? 9000 : 250; n.fx += (n.x0 - n.x) * k; n.fz += (n.z0 - n.z) * k;
      const s = hypot(n.vx, n.vz), drag = (300 + 0.5 * RHO * this.ds * this.depth * 0.03 * s) / this.m, q = 1 / (1 + drag * dt);
      n.vx = (n.vx + n.fx / this.m * dt) * q; n.vz = (n.vz + n.fz / this.m * dt) * q; n.x += n.vx * dt; n.z += n.vz * dt; n.fx = n.fz = 0;
    }
  }
}

// ---------- defence layout, by level. Invented: not a copy of the real one. ----------
export const LINES = { outer: 440, inner: 240, barge: 640 };
function layout(level) {
  const guns = [], sams = [], jam = [], smoke = [], barges = [], patrol = [];
  if (level) for (let x = -900; x <= 900; x += 200) barges.push({ x: x + (level > 2 ? 0 : 20), z: LINES.barge, L: 55, W: 7, dmg: 0, p: [x + (level > 2 ? 0 : 20), 1, LINES.barge] });
  const hmg = (x, y, z) => guns.push({ kind: "hmg", p: [x, y, z] }), aa = (x, y, z) => guns.push({ kind: "aa", p: [x, y, z] });
  if (level >= 1) { hmg(-240, 38.5, 5); hmg(240, 38.5, 5); hmg(0, 3.6, LINES.barge); aa(-116, 38.5, 11); patrol.push({ x0: -300, x1: 300, z: 340, s: 0 }); }
  if (level >= 2) { aa(116, 38.5, 11); hmg(-500, 34, 5); hmg(500, 34, 5); sams.push({ kind: "short", p: [-1120, 16, 20], ammo: 8 }, { kind: "short", p: [1120, 16, 20], ammo: 8 }); smoke.push([-180, 3, LINES.barge], [220, 3, LINES.barge]); jam.push([-55, 37, 9]); }
  if (level >= 3) { sams.push({ kind: "long", p: [-1200, 18, -60], ammo: 6 }); aa(-370, 36.5, 5); aa(370, 36.5, 5); hmg(-400, 3.6, LINES.barge); hmg(400, 3.6, LINES.barge); smoke.push([-580, 3, LINES.barge], [620, 3, LINES.barge], [0, 36, 12]); jam.push([180, 37, 6]); patrol.push({ x0: 700, x1: -200, z: 540, s: 0.5 }); }
  return { guns, sams, jam, smoke, barges, patrol };
}
const BOAT_AIM = 1.8; // how much worse gunners are against a boat bouncing in the waves. The main dial for the boat operations.
const GUN = { hmg: { v0: 860, k: 0.0011, rof: 9, range: 1300, disp: 0.004, dmg: 2.6, slew: 1.2, burst: 1.6, rest: 1.1 }, aa: { v0: 960, k: 0.00042, rof: 26, range: 2600, disp: 0.0028, dmg: 6, slew: 1.5, burst: 1.1, rest: 1.5 } };
const SAM = { short: { v: 1100, boost: 2.2, g: 32, range: 11000, det: 15000, react: 5, chan: 2, gap: 2.2, W: 5 }, long: { v: 1700, boost: 5, g: 38, range: 40000, det: 60000, react: 5, chan: 2, gap: 3, W: 24 } };

export class World {
  constructor({ level = 2, sea = 1, wind = 5, night = true, seed = 1 } = {}) {
    let s = seed * 7919 + 13; this.rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    this.t = 0; this.level = level; this.sea = sea; this.night = night; this.events = []; this.acc = 0;
    const dir = (this.rnd() - 0.5) * 5; this.windDir = dir; this.wind = [sin(dir) * wind, 0, cos(dir) * wind]; this.gust = [0, 0, 0];
    this.waves = makeWaves(sea, dir, this.rnd); this.wave = (x, z) => { let h = 0; for (const w of this.waves) h += w.a * sin(w.k * (x * w.dx + z * w.dz) - w.w * this.t + w.ph); return h; };
    this.bridge = new Bridge(this.rnd); this.bridge.events = this.events;
    this.booms = [new Boom(LINES.inner, { limit: 260e3, depth: 8, m: 480 }), new Boom(LINES.outer, { limit: 26e3, depth: 6 })];
    const l = layout(level); this.barges = l.barges;
    this.guns = l.guns.map((g, i) => ({ ...g, id: i, ...GUN[g.kind], hp: 1, az: 0, el: 0.1, tgt: null, seen: 0, cd: 0, phase: this.rnd() * 2, ex: 0, ey: 0 }));
    this.sams = l.sams.map((g) => ({ ...SAM[g.kind], ...g, hp: 1, track: new Map(), cd: 0 }));
    this.jam = l.jam.map((p) => ({ p, hp: 1 })); this.gens = l.smoke.map((p) => ({ p, hp: 1, cd: 0 }));
    this.patrol = l.patrol.map((b, i) => { const p = { ...b, x: b.x0 + (b.x1 - b.x0) * b.s, dir: 1, hp: 1, charge: 0, p: [0, 1.8, b.z] }; const g = { kind: "hmg", id: 100 + i, ...GUN.hmg, p: p.p, hp: 1, az: 0, el: 0, tgt: null, seen: 0, cd: 0, phase: 0, ex: 0, ey: 0, boat: p }; this.guns.push(g); p.gun = g; return p; });
    this.vehicles = []; this.shells = []; this.missiles = []; this.bombs = []; this.puffs = []; this.alarm = 0;
  }
  launch(key, { x = 0, target = null, ai = false, delay = 0 } = {}) {
    const a = ARSENAL[key], z = a.start, q = qEuler(0, 0, 0);
    const v = { key, a, ai, target, delay, p: [x, 0, z], v: [0, 0, 0], q, w: [0, 0, 0], f: [0, 0, 0], tau: [0, 0, 0], hp: a.hp, t: 0, foul: 0, alive: true, speed: 0, c: { x: 0, y: 0, thr: 0, up: 0, yaw: 0 }, snag: 0, link: 1, id: this.vid = (this.vid || 0) + 1 };
    if (a.type === "boat") { v.p[1] = 0.2; v.v = [0, 0, -a.vmax * 0.5]; v.c.thr = 1; v.I = [a.mass * a.B ** 2 / 9, a.mass * a.L ** 2 / 11, a.mass * a.L ** 2 / 11]; }
    if (a.type === "sub") { v.p[1] = -4; v.depth = 4; v.hdg = 0; v.pitch = 0; v.v = [0, 0, -2]; v.c.thr = 0.7; }
    if (a.type === "wing") { v.p[1] = a.h0; v.v = [0, 0, -a.v0]; v.bank = 0; v.alpha = 0.03; v.hold = a.h0; v.thr = 0.8; }
    if (a.type === "ballistic") { v.p[1] = a.h0; v.aim = target ? this.aimOf(target) : [x, 20, 0]; v.v = mul(norm(sub(add(v.aim, [0, 4500, 0]), v.p)), a.v0); v.drift = [(this.rnd() - 0.5) * 2, (this.rnd() - 0.5) * 2]; v.lat = [0, 0, 0]; }
    if (a.type === "quad") { v.p[1] = a.h0; v.pitch = v.bank = v.hdg = 0; v.T = G; v.hold = a.h0; v.bombs = a.bombs || 0; v.batt = 1; }
    this.vehicles.push(v); return v;
  }
  aimOf(t) { return t.halves || t.box ? this.bridge.aimPoint(t) : t.p; }

  // ---------- step ----------
  step(dt) { this.acc = min(this.acc + dt, 0.5); while (this.acc >= DT) { this.tick(DT); this.acc -= DT; } }
  tick(dt) {
    this.t += dt; const r = this.rnd;
    for (let i = 0; i < 3; i += 2) this.gust[i] += -this.gust[i] * dt / 4 + (r() - 0.5) * sqrt(dt) * 0.55 * hypot(this.wind[0], this.wind[2]) * 0.6;
    for (const v of this.vehicles) if (v.alive) {
      if (v.delay > 0) { v.delay -= dt; continue; }
      v.t += dt; if (v.ai) this.autopilot(v, dt); v.f = [0, 0, 0]; v.tau = [0, 0, 0];
      this[v.a.type](v, dt); if (v.alive) this.contact(v);
    }
    for (const b of this.booms) b.step(dt, this.events);
    this.bridge.step(dt, (p, s) => { if (s > 4 && r() < 0.5) this.events.push({ type: "splash", p: [p[0], 0, p[2]], size: min(14, s * 0.5) }); });
    this.defend(dt); this.fly(dt);
    if ((this.tk = (this.tk || 0) + 1) % 240 === 0) this.vehicles = this.vehicles.filter((v) => v.alive || v.keep);
  }
  boat(v, dt) {
    const a = v.a, f = rot(v.q, [1, 0, 0]), up = rot(v.q, [0, 1, 0]), right = rot(v.q, [0, 0, 1]), pts = 8, area = a.L * a.B * 0.72 / pts; let F = [0, -a.mass * G, 0], T = [0, 0, 0], wet = 0;
    const vf = dot(v.v, f), vl = dot(v.v, right), sp = clamp(vf / a.vmax, 0, 1.2), lift = a.mass * G * 0.62 * sp * sp / pts, wBody = rot(v.q, v.w);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const o = rot(v.q, [(-0.42 + i * 0.28) * a.L, -a.H * 0.45 + (i === 3 ? 0.16 : 0), s * a.B * 0.38]), p = add(v.p, o), d = this.wave(p[0], p[2]) - p[1]; if (d <= 0) continue;
      wet++; const vy = v.v[1] + cross(wBody, o)[1], c = a.mass * 3.2 / pts;
      const fy = RHO * G * area * min(d, a.H) + lift * min(d / 0.18, 1) - c * vy - (vy < 0 ? 0.35 * RHO * area * vy * abs(vy) : 0), P = [0, fy, 0];
      F = add(F, P); T = add(T, cross(o, P));
    }
    const w = wet / pts, jet = v.p[1] - a.H * 0.45 < this.wave(v.p[0] - f[0] * a.L * 0.4, v.p[2] - f[2] * a.L * 0.4) ? 1 : 0;
    const eng = v.foul >= 1 ? 0 : 1 - v.foul * 0.5, thr = clamp(v.c.thr, -0.35, 1); v.pow = (v.pow ?? 0.6) + (thr * eng - (v.pow ?? 0.6)) * dt * 2.2;
    F = add(F, f, v.pow * a.thrust * jet);
    const flat = norm([f[0], 0, f[2]]); F = add(F, flat, -(a.thrust / a.vmax ** 2) * vf * abs(vf) * (0.15 + 0.85 * w) - a.mass * 0.012 * vf * w);
    F = add(F, right, -vl * a.mass * 2.4 * w);
    const wind = sub(add(this.wind, this.gust), v.v); F = add(F, [wind[0], 0, wind[2]], 0.6 * a.B * a.H * len(wind));
    const wb = v.w, turn = v.c.x * a.turn * clamp(abs(vf) / 6, 0, 1) * (vf < -0.5 ? -1 : 1), tb = unrot(v.q, add(T, v.tau));
    tb[1] += v.I[1] * (-turn - wb[1]) * 3.5 * w; tb[0] += v.I[0] * (turn * vf * 0.35 - wb[0] * 4 - 0); tb[2] -= v.I[2] * wb[2] * 1.6 * w;
    this.touchBooms(v, dt); F = add(F, v.f); tb[1] += v.tau[1];
    for (let i = 0; i < 3; i++) v.w[i] = clamp(v.w[i] + tb[i] / v.I[i] * dt, -5, 5);
    v.v = add(v.v, F, dt / a.mass); v.p = add(v.p, v.v, dt); this.spin(v, dt); v.speed = vf; v.wet = w;
    if (up[1] < -0.2) { v.over = (v.over || 0) + dt; if (v.over > 3) this.lose(v, "capsized"); } else v.over = 0;
    if (w > 0.4 && v.wasAir > 0.35) this.events.push({ type: "slam", p: [...v.p] }); v.wasAir = w < 0.13 ? (v.wasAir || 0) + dt : 0;
  }
  spin(v, dt) { const w = v.w, a = hypot(...w); if (a > 1e-5) v.q = qnorm(qmul(v.q, qaxis(mul(w, 1 / a), a * dt))); }
  touchBooms(v, dt) {
    let F = 0; for (const b of this.booms) F += b.touch(v, this.wave, dt, this.events);
    v.netted = max(0, (v.netted || 0) - dt); const caught = v.netted > 0;
    if (caught && !v.snag) this.events.push({ type: "snag", v }); v.snag = caught ? v.snag + dt : 0;
    if (caught && v.c.thr > 0.05) { const old = v.foul; v.foul = min(1, v.foul + dt * 0.13 * (v.a.type === "sub" ? 1.6 : 1)); if (old < 1 && v.foul >= 1) this.events.push({ type: "foul", v }); }
    v.load = F;
  }
  sub(v, dt) {
    const a = v.a, thr = v.foul >= 1 ? 0 : clamp(v.c.thr, -0.4, 1), f0 = rot(v.q, [1, 0, 0]);
    v.depth = clamp(v.depth - v.c.y * dt * 1.3, 0.5, -SEABED - 1);
    const sp = dot(v.v, f0), err = -v.depth - v.p[1], want = clamp(err * 0.16, -0.32, 0.32) * clamp(sp / 2, 0, 1); v.pitch += (want - v.pitch) * dt * 1.1;
    v.rate = (v.rate || 0) + (v.c.x * a.turn * clamp(abs(sp) / 2, 0, 1) - (v.rate || 0)) * dt * 1.4; v.hdg += v.rate * dt; v.q = qEuler(v.hdg, v.pitch, v.rate * 0.6);
    const f = rot(v.q, [1, 0, 0]), rel = v.v, vf = dot(rel, f), side = add(rel, f, -vf), m = a.mass * 1.35; // added mass of the water
    let F = mul(f, thr * a.thrust - (a.thrust / a.vmax ** 2) * vf * abs(vf)); F = add(F, side, -m * 1.1);
    F[1] += clamp(err * 260 - v.v[1] * 900, -900, 900); if (v.p[1] > -0.7) F[1] -= 3500;
    this.touchBooms(v, dt); F = add(F, v.f); v.v = add(v.v, F, dt / m); v.p = add(v.p, v.v, dt); v.speed = vf; v.noise = 0.12 + abs(thr) ** 2.2;
    if (v.p[1] < SEABED + 0.7) { v.p[1] = SEABED + 0.7; v.v[1] = max(0, v.v[1]); }
  }
  wing(v, dt) {
    const a = v.a, w = add(this.wind, this.gust), air = sub(v.v, w), V = max(5, len(air)), u = mul(air, 1 / V), rho = airDensity(v.p[1]), q = 0.5 * rho * V * V;
    const ground = max(this.wave(v.p[0], v.p[2]), 0), gam = Math.asin(clamp(u[1], -1, 1)), h = v.p[1];
    let gc; if (v.lock) { const d = sub(this.aimOf(v.lock), v.p), e = wrap(headingOf(d) - headingOf(u)); gc = atan2(d[1] , hypot(d[0], d[2])); v.c.x = clamp(e * 5, -1, 1); v.hold = h; }
    else if (abs(v.c.y) > 0.05) { gc = v.c.y * 0.42; v.hold = max(3.5, h); } else gc = clamp((v.hold - (h - ground * 0.6)) / (V * 1.1), -0.3, 0.3);
    const bankC = clamp(v.c.x, -1, 1) * a.bank; v.bank += clamp((bankC - v.bank) * 3, -2.4, 2.4) * dt;
    const n = clamp((V * (gc - gam) * 1.8 / G + cos(gam)) / max(0.3, cos(v.bank)), -1.5, a.nmax), need = n * a.mass * G / (q * a.S * a.cla);
    v.alpha += (clamp(need, -0.12, 0.27) - v.alpha) * min(1, dt * 6); v.stall = need > 0.27;
    const L = q * a.S * a.cla * v.alpha, cl = a.cla * v.alpha, cruise = 0.5 * 1.225 * a.vmax ** 2 * a.S * (a.cd0 + a.k * (a.mass * G / (0.5 * 1.225 * a.vmax ** 2 * a.S)) ** 2);
    const D = q * a.S * (a.cd0 + a.k * cl * cl); v.thr += (clamp(v.c.thr || 1, 0.3, 1) - v.thr) * dt;
    const rt = norm(cross(u, [0, 1, 0])), up0 = cross(rt, u), up = add(mul(up0, cos(v.bank)), rt, sin(v.bank));
    let F = add(mul(up, L), u, v.thr * cruise - D); F[1] -= a.mass * G;
    v.v = add(v.v, F, dt / a.mass); v.p = add(v.p, v.v, dt); v.speed = V; v.n = L / (a.mass * G); v.q = qEuler(headingOf(u), gam + v.alpha, v.bank); v.heat = 1;
    if (v.p[1] < this.wave(v.p[0], v.p[2]) + a.B / 2) { this.events.push({ type: "splash", p: [v.p[0], 0, v.p[2]], size: 12 }); this.detonate(v, "hit the sea"); }
  }
  ballistic(v, dt) {
    const a = v.a, V = len(v.v), rho = airDensity(v.p[1]), q = 0.5 * rho * V * V; v.aim[0] += v.c.x * 45 * dt; v.aim[2] -= v.c.y * 45 * dt; v.aim[1] = v.aim[2] < 20 && v.aim[2] > -75 ? 34 : 0;
    const j = this.jam.filter((x) => x.hp > 0).length, off = 13 * j * clamp((6000 - v.p[1]) / 6000, 0, 1), aim = add(v.aim, [v.drift[0] * off, 0, v.drift[1] * off]);
    const r = sub(aim, v.p), R2 = dot(r, r), rel = mul(v.v, -1), tgo = max(0.05, sqrt(R2) / V), zem = add(add(r, v.v, -tgo), [0, 0.5 * G * tgo * tgo, 0]), acc = mul(zem, 3 / (tgo * tgo)), u = mul(v.v, 1 / V);
    let lat = add(acc, u, -dot(acc, u)); const lim = min(a.nmax * G, q * a.S * 3.4 / a.mass), m = len(lat); if (m > lim) lat = mul(lat, lim / m); v.lat = add(v.lat, sub(lat, v.lat), min(1, dt * 7));
    let F = mul(u, -q * a.S * (V > 340 ? a.cd0 : 0.18)); F[1] -= a.mass * G; v.v = add(add(v.v, F, dt / a.mass), v.lat, dt); v.p = add(v.p, v.v, dt); v.speed = V; v.n = len(v.lat) / G; v.q = qEuler(headingOf(u), Math.asin(u[1]), 0); v.off = off;
    if (v.p[1] < 0) this.detonate(v, "hit the sea");
  }
  quad(v, dt) {
    const a = v.a, w = add(this.wind, this.gust), rel = sub(w, v.v), c = v.c; let k = 1;
    if (v.key === "vampire") { let near = 1e9; for (const j of this.jam) if (j.hp > 0) near = min(near, len(sub(j.p, v.p))); v.link = clamp((near - 90) / 330, 0.12, 1); k = v.link; }
    v.batt -= dt / 420; v.hdg += c.yaw * 1.5 * k * dt;
    const f = [sin(v.hdg), 0, -cos(v.hdg)], r = [cos(v.hdg), 0, sin(v.hdg)];
    let pc = c.y * a.tilt * k, bc = c.x * a.tilt * k; if (!c.y && !c.x || k < 0.3) { const s = v.v; pc = clamp(-dot(s, f) * 0.09, -0.4, 0.4); bc = clamp(-dot(s, r) * 0.09, -0.4, 0.4); }
    v.pitch += (pc - v.pitch) * min(1, dt * 7); v.bank += (bc - v.bank) * min(1, dt * 7);
    if (abs(c.up) > 0.05) v.hold = v.p[1]; const vc = abs(c.up) > 0.05 ? c.up * (a.vmax * 0.35) : clamp((v.hold - v.p[1]) * 1.2, -4, 4);
    const q = qEuler(v.hdg, -v.pitch, v.bank), up = rot(q, [0, 1, 0]), want = clamp((G + (vc - v.v[1]) * 3) / max(0.35, up[1]), 0, a.twr * G * (0.75 + 0.25 * v.batt)); v.T += (want - v.T) * min(1, dt * 14);
    const cd = (G * Math.tan(a.tilt)) / a.vmax ** 2; v.v = add(add(add(v.v, up, v.T * dt), rel, cd * len(rel) * dt), [0, -G, 0], dt);
    v.p = add(v.p, v.v, dt); v.q = q; v.speed = len(v.v); if (v.p[1] < this.wave(v.p[0], v.p[2]) + 0.1) this.lose(v, "ditched"); if (v.batt <= 0) this.lose(v, "battery flat");
  }
  drop(v) { if (!v.bombs || !v.alive) return; v.bombs--; this.bombs.push({ p: add(v.p, [0, -0.6, 0]), v: [...v.v], W: v.a.bombW, m: 15, cda: 0.011, own: v }); this.events.push({ type: "drop", p: [...v.p] }); }
  impactPoint(v) { let p = [...v.p], u = [...v.v]; for (let t = 0; t < 14; t += 0.05) { const r = sub(this.wind, u), s = len(r); u = add(add(u, r, 0.5 * 1.225 * 0.011 / 15 * s * 0.05), [0, -G, 0], 0.05); p = add(p, u, 0.05); if (p[1] < 0 || this.bridge.hit(p, 0.1)) break; } return p; }

  // ---------- touching things ----------
  contact(v) {
    const a = v.a, step = v.speed * DT, n = max(1, Math.ceil(step / 1.2)), f = norm(v.v), nose = add(v.p, rot(v.q, [1, 0, 0]), a.type === "quad" ? 0 : a.L * 0.5);
    for (let i = n - 1; i >= 0; i--) {
      const p = add(nose, f, -step * i / n);
      const part = this.bridge.hit(p, a.B / 2); if (part) { if ((a.type === "boat" || a.type === "sub") && abs(v.speed) < 1.5) { v.v = mul(v.v, -0.3); return; } v.p = p; return this.detonate(v, `hit the ${part.name}`, part); }
      for (const b of this.barges) if (b.dmg < 1 && abs(p[0] - b.x) < b.L / 2 && abs(p[2] - b.z) < b.W / 2 + a.B / 2 && p[1] < 3.2 && p[1] > -3) { v.p = p; return this.detonate(v, "hit a barge"); }
      for (const g of [...this.guns, ...this.sams, ...this.jam, ...this.gens]) if (g.hp > 0 && len(sub(g.p, p)) < 2.4 + a.B / 2) { v.p = p; return this.detonate(v, g.boat ? "hit a patrol boat" : "hit a defence post"); }
      if (abs(p[0]) > SHORE + 8 && p[1] < 14) return this.detonate(v, "hit the shore");
    }
    if ((a.type === "boat" || a.type === "sub") && (abs(v.p[0]) > SHORE + 2 || v.p[2] < -900)) this.lose(v, "ran aground");
    if (a.type !== "boat" && a.type !== "sub" && (v.p[2] < -2500 || abs(v.p[0]) > 7000)) this.lose(v, "flew past");
  }
  detonate(v, why = "detonated on command", part = null) {
    if (!v.alive) return; v.alive = false; v.end = why; const W = v.a.W + (v.bombs || 0) * (v.a.bombW || 0); if (!W) return this.lose(v, why);
    v.report = this.explode(v.p, W, v); v.endPart = part; this.events.push({ type: "end", v });
  }
  lose(v, why) { if (!v.alive && v.end) return; v.alive = false; v.end = why; v.report = []; this.events.push({ type: "end", v }); }
  explode(p, W, own = null) {
    const wet = p[1] < 1.2 + this.wave(p[0], p[2]) && abs(p[0]) < SHORE; this.events.push({ type: "blast", p: [...p], W, wet, deep: p[1] < -1.5 });
    const report = this.bridge.blast(p, W, wet); if (wet) for (const b of this.booms) b.blast(p, W, this.events);
    for (const b of this.barges) { const R = hypot(max(0, abs(p[0] - b.x) - b.L / 2), max(0, abs(p[2] - b.z) - b.W / 2), p[1] - 1); if (b.dmg < 1) { b.dmg += (W / 420) ** 0.67 / (1 + (R / cbrt(W) / 0.5) ** 2.5); if (b.dmg >= 1) { this.events.push({ type: "sunk", p: [b.x, 0, b.z] }); for (const g of [...this.guns, ...this.gens]) if (g.p[1] < 5 && g.p[2] === b.z && abs(g.p[0] - b.x) < b.L / 2) g.hp = 0; } } }
    for (const g of [...this.guns, ...this.sams, ...this.jam, ...this.gens]) if (g.hp > 0) { const P = airBlast(W, len(sub(g.p, p))); if (P > 0.12) g.hp -= P / 0.45; if (g.hp <= 0) { if (g.boat) g.boat.hp = 0; this.events.push({ type: "kill", p: [...g.p] }); } }
    for (const v of this.vehicles) if (v.alive && v !== own && !(v.delay > 0)) { const R = len(sub(v.p, p)), under = v.a.type === "sub" && wet; const P = under ? (waterShock(W, R) / 13) ** 2 : airBlast(W, R) / 0.25; if (P > 0.25) { v.hp -= P * v.a.hp * 0.8; if (v.hp <= 0) this.lose(v, "caught in a blast"); } }
    return report;
  }
  hurt(v, d, why) { if (!v.alive) return; v.hp -= d; this.events.push({ type: "hit", v, p: [...v.p] }); if (v.hp <= 0) { if (v.a.W && this.rnd() < 0.35) this.detonate(v, why + ", warhead went off"); else { this.events.push({ type: "wreck", p: [...v.p] }); this.lose(v, why); } } }

  // ---------- defence ----------
  smokeBetween(a, b) { let s = 0; const d = sub(b, a), L2 = dot(d, d); for (const q of this.puffs) { const t = clamp(dot(sub(q.p, a), d) / L2, 0, 1); if (len(sub(add(a, d, t), q.p)) < q.r) s += q.o; } return s; }
  defend(dt) {
    const r = this.rnd, live = this.vehicles.filter((v) => v.alive && !(v.delay > 0)); this.look = (this.look || 0) - dt; const scan = this.look <= 0; if (scan) this.look = 0.25;
    if (scan && this.level && !this.alarm) for (const v of live) if (v.a.type !== "sub" && v.p[2] < 5000 && (v.seen || v.p[2] < 1500)) { this.alarm = this.t || 0.01; this.events.push({ type: "alarm" }); break; }
    for (const g of this.guns) {
      if (g.boat) { g.p = g.boat.p; } if (g.hp <= 0) continue; g.phase += dt;
      if (scan) { let best = null, bd = 1e9;
        for (const v of live) { if (v.a.type === "sub" || v.a.type === "ballistic") continue; const d = len(sub(v.p, g.p)), size = clamp(v.a.L / 6, 0.15, 1.3), low = v.a.type === "boat" ? 1 - this.sea * 0.12 : v.a.type === "quad" ? 0.55 : 1;
          const eye = (v.a.type === "boat" ? min(g.range, 1700) : g.range) * (this.night ? 0.75 : 1) * low * (0.35 + 0.65 * size); if (d < eye && d < bd) { bd = d; best = v; } }
        if (best !== g.tgt) { g.tgt = best; g.seen = 0; } if (best) { best.seen = true; g.fog = min(3, this.smokeBetween(g.p, best.p)); } }
      const v = g.tgt; if (!v || !v.alive) { g.tgt = null; continue; } g.seen += dt; if (g.seen < (g.kind === "aa" ? 1.6 : 2.4)) continue;
      const wander = (g.kind === "aa" ? 0.006 : 0.013) * (v.a.type === "boat" ? BOAT_AIM : v.a.type === "quad" ? 4 : 1) * (this.night ? 1.25 : 1) * (1 + (g.fog || 0) * 1.4) * (this.level > 2 ? 0.8 : 1); // slow aiming error, radians
      g.ex += -g.ex * dt * 0.9 + (r() - 0.5) * wander * sqrt(dt) * 4; g.ey += -g.ey * dt * 0.9 + (r() - 0.5) * wander * sqrt(dt) * 2.6;
      const d0 = sub(v.p, g.p), D = len(d0); let t = (exp(g.k * D) - 1) / (g.k * g.v0); const lead = add(d0, v.v, t); t = (exp(g.k * len(lead)) - 1) / (g.k * g.v0); lead[1] += 0.5 * G * t * t * 0.8;
      const az = atan2(lead[2], lead[0]) + g.ex, el = atan2(lead[1], hypot(lead[0], lead[2])) + g.ey, da = wrap(az - g.az); g.az = wrap(g.az + clamp(da, -g.slew * dt, g.slew * dt)); g.el += clamp(el - g.el, -g.slew * dt, g.slew * dt);
      g.cd -= dt; if (g.phase % (g.burst + g.rest) > g.burst || abs(da) > 0.03 || g.cd > 0) continue; g.cd = 1 / g.rof;
      const A = g.az + (r() + r() - 1) * g.disp, E = g.el + (r() + r() - 1) * g.disp; this.shells.push({ p: [...g.p], v: [cos(E) * cos(A) * g.v0, sin(E) * g.v0, cos(E) * sin(A) * g.v0], k: g.k, t: 0, d: g.dmg, aa: g.kind === "aa" }); this.events.push({ type: "shot", p: g.p, aa: g.kind === "aa" });
    }
    for (const s of this.sams) {
      if (s.hp <= 0) continue; s.cd -= dt;
      if (scan) for (const v of live) { if (v.a.type === "boat" || v.a.type === "sub") continue; const d = len(sub(v.p, s.p)), h = v.p[1];
        const horizon = 4120 * (sqrt(s.p[1] + 12) + sqrt(max(1, h))), clutter = clamp(0.24 + 0.76 * h / 45, 0, 1), det = min(horizon, s.det * v.a.rcs ** 0.25 * clutter);
        if (d < det && (s.kind === "short" ? h < 12000 : h > 60)) { s.track.set(v, (s.track.get(v) || 0) + 0.25); v.seen = true; v.tracked = this.t; } else s.track.delete(v); }
      for (const [v] of s.track) if (!v.alive) s.track.delete(v);
      const flying = this.missiles.filter((m) => m.from === s).length; if (s.cd > 0 || !s.ammo || flying >= s.chan) continue;
      let pick = null, bd = 1e9; for (const [v, t] of s.track) { if (t < s.react) continue; const d = len(sub(v.p, s.p)), on = this.missiles.filter((m) => m.tgt === v).length; if (d < s.range && d > 300 && on < 2 && d + on * 3000 < bd) { bd = d + on * 3000; pick = v; } }
      if (pick) { s.ammo--; s.cd = s.gap; const d = norm(add(sub(pick.p, s.p), [0, bd * 0.12, 0])); this.missiles.push({ p: add(s.p, [0, 3, 0]), v: mul(d, 60), tgt: pick, from: s, t: 0, miss: 1e9, n: [0, 0, 0] }); this.events.push({ type: "sam", p: [...s.p], tgt: pick }); }
    }
    for (const b of this.patrol) {
      if (b.hp <= 0) { b.sink = (b.sink || 0) + dt; b.p = [b.x, 1.8 - min(12, b.sink * 0.5), b.z]; continue; }
      const lo = min(b.x0, b.x1), hi = max(b.x0, b.x1); b.x += b.dir * 7 * dt; if (b.x > hi) b.dir = -1; if (b.x < lo) b.dir = 1; b.p = [b.x, this.wave(b.x, b.z) + 1.8, b.z];
    }
    // listening posts on the piers: noise and distance decide, then depth charges are lobbed at a guess
    if (scan && this.level > 0) for (const v of live) if (v.a.type === "sub") { const d = abs(v.p[2] - 60), R = (160 + 420 * v.noise) * (this.level > 2 ? 1.25 : 1) * (1 - this.sea * 0.1); v.heard = clamp((v.heard || 0) + (d < R ? 0.25 : -0.12), 0, 12); if (v.heard > 5 && (v.dc = (v.dc || 0) - 0.25) <= 0) { v.dc = 13 - this.level * 1.7; if (!v.told) { v.told = 1; this.events.push({ type: "heard", v }); } const e = 56 - this.level * 6; this.bombs.push({ p: [v.p[0] + v.v[0] * 3 + (r() + r() - 1) * e, 40, v.p[2] + v.v[2] * 3 + (r() + r() - 1) * e], v: [0, 0, 0], W: 20, m: 60, cda: 0.05, sinkTo: -5 - r() * 5 }); } }
    if (this.alarm) for (const g of this.gens) if (g.hp > 0 && (g.cd -= dt) <= 0 && this.puffs.length < 150) { g.cd = 0.8; this.puffs.push({ p: [...g.p], r: 4, o: 1, t: 0, s: r() }); }
    for (const p of this.puffs) { p.t += dt; p.p = add(p.p, [this.wind[0] * 0.8 + this.gust[0] * 0.4, 0.5 * exp(-p.t / 12), this.wind[2] * 0.8 + this.gust[2] * 0.4], dt); p.r = 4 + 7.5 * sqrt(p.t); p.o = max(0, 1 - p.t / 48); } if (this.puffs[0]?.o <= 0) this.puffs.shift();
  }
  fly(dt) {
    const r = this.rnd;
    for (const s of this.shells) { s.t += dt; const V = len(s.v), o = s.p; s.v = [s.v[0] * (1 - s.k * V * dt), s.v[1] * (1 - s.k * V * dt) - G * dt, s.v[2] * (1 - s.k * V * dt)]; s.p = add(o, s.v, dt);
      for (const v of this.vehicles) { if (!v.alive || v.delay > 0 || abs(v.p[2] - s.p[2]) > 14 || abs(v.p[0] - s.p[0]) > 14) continue; const d = sub(s.p, o), t = clamp(dot(sub(v.p, o), d) / dot(d, d), 0, 1), c = sub(add(o, d, t), v.p), b = unrot(v.q, c), wide = v.a.type === "wing" ? v.a.B * 0.7 + 0.2 : v.a.B * 0.6;
        if (abs(b[0]) < v.a.L / 2 && hypot(b[1], b[2]) < wide + 0.15) { s.t = 99; this.hurt(v, s.d, "shot to pieces"); break; } }
      if (s.t < 90 && s.p[1] < this.wave(s.p[0], s.p[2])) { s.t = 99; if (r() < 0.5) this.events.push({ type: "plip", p: [s.p[0], 0, s.p[2]] }); } if (s.aa && s.t > 4.5 && s.t < 90) { s.t = 99; this.events.push({ type: "flak", p: s.p }); } }
    this.shells = this.shells.filter((s) => s.t < 8);
    for (const m of this.missiles) { m.t += dt; const S = m.from, V = len(m.v), u = mul(m.v, 1 / V), T = m.tgt;
      const rr = sub(T.p, m.p), R = len(rr), vr = sub(T.v, m.v), vc = -dot(rr, vr) / R; let acc = [0, 0, 0];
      if (T.alive) { const om = mul(cross(rr, vr), 1 / (R * R)), low = clamp(1 - T.p[1] / 28, 0, 1); for (let i = 0; i < 3; i++) m.n[i] += -m.n[i] * dt * 5 + (r() - 0.5) * sqrt(dt) * (18 + 520 * low); // multipath off the water
        acc = add(mul(cross(om, u), 4 * max(200, vc)), m.n); acc[1] += G; acc = add(acc, u, -dot(acc, u)); const lim = S.g * G * clamp(V / 500, 0.2, 1), l = len(acc); if (l > lim) acc = mul(acc, lim / l); }
      const boost = m.t < S.boost ? S.v / S.boost : -0.00022 * V * V * airDensity(m.p[1]) / 1.225; m.v = add(add(add(m.v, u, boost * dt), acc, dt), [0, -G, 0], dt); m.p = add(m.p, m.v, dt); m.boost = m.t < S.boost;
      const near = len(sub(T.p, m.p)); if (T.alive && near < 9 + V * dt && near > m.last) { m.t = 99; this.events.push({ type: "burst", p: [...m.p], W: S.W }); const miss = m.last; if (r() < clamp(1.15 - miss / 13, 0, 0.92)) this.hurt(T, 12 + 60 * S.W / (miss + 3) / 5, "hit by a surface-to-air missile"); } m.last = near;
      if (m.p[1] < 0 || m.t > 40 || !T.alive && m.t > S.boost + 3 || m.t > 6 && V < 260) { if (m.t < 90) this.events.push({ type: "burst", p: [...m.p], W: S.W }); m.t = 99; } }
    this.missiles = this.missiles.filter((m) => m.t < 90);
    for (const b of this.bombs) { const V = sub(this.wind, b.v), s = len(V), wet = b.p[1] < 0; if (wet) { b.v = [b.v[0] * (1 - 3 * dt), b.v[1] + (-3.2 - b.v[1]) * 3 * dt, b.v[2] * (1 - 3 * dt)]; } else b.v = add(add(b.v, V, 0.5 * 1.225 * b.cda / b.m * s * dt), [0, -G, 0], dt); const was = b.p[1]; b.p = add(b.p, b.v, dt);
      if (was >= 0 && b.p[1] < 0) this.events.push({ type: "splash", p: [b.p[0], 0, b.p[2]], size: 4 });
      const post = [...this.guns, ...this.jam, ...this.gens, ...this.sams].some((g) => g.hp > 0 && len(sub(g.p, b.p)) < 2.2);
      if (b.sinkTo !== undefined ? b.p[1] < b.sinkTo : b.p[1] < 0 || post || this.bridge.hit(b.p, 0.15)) { b.done = true; const rep = this.explode(b.p, b.W); if (b.own) this.events.push({ type: "bomb", report: rep, p: b.p }); } }
    this.bombs = this.bombs.filter((b) => !b.done);
  }

  // ---------- autopilot: wingmen, seeker lock and the test bot ----------
  lane(x) { // way in for a boat: between barges, then through any hole already blown in the booms
    const pts = []; if (this.barges.some((b) => b.dmg < 1 && abs(b.x - x) < b.L / 2 + 14)) { let best = x, bd = 1e9; for (let c = -950; c <= 950; c += 10) if (!this.barges.some((b) => b.dmg < 1 && abs(b.x - c) < b.L / 2 + 22) && abs(c - x) < bd) { bd = abs(c - x); best = c; } pts.push([best, LINES.barge + 60], [best, LINES.barge - 25]); } else pts.push([x, LINES.barge]);
    for (const b of [this.booms[1], this.booms[0]]) { const g = b.gaps().filter((g) => g.w >= 16).sort((a, c) => abs(a.x - pts.at(-1)[0]) - abs(c.x - pts.at(-1)[0]))[0]; if (g && abs(g.x - x) < 420) pts.push([g.x, b.z + 22], [g.x, b.z - 14]); }
    return pts;
  }
  autopilot(v, dt) {
    const c = v.c, T = v.target; if (!T) return; const aim = this.aimOf(T), f = rot(v.q, [1, 0, 0]);
    if (v.a.type === "boat" || v.a.type === "sub") {
      if (v.a.type === "sub") { const deep = v.p[2] > LINES.inner - 30 ? 10.3 : 5; c.y = clamp(v.depth - deep, -1, 1); c.thr = 0.5; }
      if (!v.way || (v.re = (v.re || 0) - dt) < 0) { v.re = 1; v.way = v.a.type === "sub" ? [] : this.lane(aim[0]).filter((p) => p[1] < v.p[2] - 4); }
      if (v.job === "breach") { const b = this.booms.find((b) => b.z === v.line); aim[2] = b.z; aim[0] = v.lane ?? aim[0]; v.way = v.way.filter((p) => p[1] > b.z + 40); if (v.p[2] < b.z + 6 || v.snag > 0.15) return this.detonate(v); }
      const g = v.way[0] || [aim[0], aim[2]], e = wrap(atan2(g[0] - v.p[0], -(g[1] - v.p[2])) - headingOf(f)); c.x = clamp(e * 2.6, -1, 1);
      if (v.a.type === "boat") { c.thr = abs(e) > 0.5 ? 0.6 : 1; if (v.wpn !== "ram" && v.t < 0) c.thr = 0; if (v.p[2] > 700 && v.p[2] < 1700) c.x = clamp(c.x + 0.35 * sin(v.t * 0.9 + v.id), -1, 1); }
      if (v.foul >= 1) this.detonate(v); if (v.a.type === "sub" && hypot(v.p[0] - aim[0], v.p[2] - aim[2]) < 8) this.detonate(v);
    } else if (v.a.type === "wing") {
      const d = sub(aim, v.p), R = len(d), term = v.a.vmax * 5.5 + 250;
      if (R < term) v.lock = T; else { v.lock = null; const e = wrap(headingOf(d) - headingOf(v.v)); c.x = clamp(e * 4, -1, 1); const low = v.key === "liutyi" ? 60 : v.key === "neptune" ? 7 : 22; c.y = 0; v.hold += clamp(low - v.hold, -9 * dt, 9 * dt); }
    } else if (v.a.type === "ballistic") { c.x = c.y = 0; v.aim = [...aim]; }
    else { const d = sub(aim, v.p), R = hypot(d[0], d[2]), fall = v.a.bombs ? v.speed * sqrt(max(0, 2 * -d[1]) / G) * 0.9 : 0; if (R > 40) c.yaw = clamp(wrap(headingOf(d) - v.hdg) * 3, -1, 1); else c.yaw = 0;
      const want = min(v.a.vmax * 0.95, max(0, R - fall) * (v.a.bombs ? 0.45 : 1) + (v.a.bombs ? 0 : 14)), ex = d[0] / (R || 1) * want - v.v[0], ez = d[2] / (R || 1) * want - v.v[2], s = sin(v.hdg), k = cos(v.hdg), ff = want / v.a.vmax;
      c.y = clamp((ex * s - ez * k) * 0.16 + ff * ff * cos(wrap(headingOf(d) - v.hdg)), -1, 1); c.x = clamp((ex * k + ez * s) * 0.16, -1, 1); if (!c.x) c.x = 1e-6;
      const vy = R > 350 ? (14 - v.p[1]) * 0.6 : d[1] / max(3, R) * max(4, v.speed);
      if (v.a.bombs) { c.up = clamp((70 - v.p[1]) * 0.1, -1, 1); if (!(v.wait > v.t)) { const ip = this.impactPoint(v); if (hypot(ip[0] - aim[0], ip[2] - aim[2]) < 6) { this.drop(v); v.wait = v.t + 1.5; } } if (!v.bombs) this.lose(v, "went home empty"); } else c.up = clamp(vy / (v.a.vmax * 0.35), -1, 1) || 0.06; }
  }
}
