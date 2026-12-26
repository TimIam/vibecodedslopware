// Looking ahead: where this path ends, the last moment the engine can still stop her, and what a planned burn does to the route.
import { MOONS, JUP, moonPos, coast, copy, rk4, stepSize, autoframe, elements, hyp, clamp, DAY } from "./phys.js"; import { burn } from "./nav.js";
const floor = (f) => (f < 0 ? JUP.R + 3e5 : MOONS[f].R);
// ---- danger ----
// Coast on and see whether the path meets the ground. {hit: {t, f, v} | null, track, until}: good until that time if nobody touches the engine.
export function fall(s0, H = 3 * DAY) {
  const m = MOONS[s0.f], now = s0.t; let until = now + H - 130000;
  if (m) { const e = elements(m.mu, s0.x, s0.y, s0.u, s0.v); if (e.E < 0 && e.ra < m.soi * 0.35) { if (e.rp > m.R + 15e3) return { hit: null, track: [], until: now + 3600 }; H = Math.min(H, e.T * 3); until = now + e.T * 0.5; } }
  const s = copy(s0), track = [copy(s)]; let n = 0; while (s.t < now + H && n++ < 9000) { rk4(s, Math.min(stepSize(s, 0.03), now + H - s.t + 1e-6)); if (hyp(s.x, s.y) < floor(s.f)) { // walk the last step again in small pieces
      const p = copy(track.at(-1)), h = (s.t - p.t) / 64; for (let i = 0; i < 64; i++) { rk4(p, h); if (hyp(p.x, p.y) < floor(p.f)) break; } return { hit: { t: p.t, f: p.f, v: hyp(p.u, p.v) }, track, until: Infinity }; }
    autoframe(s); track.push(copy(s)); if (track.length > 1500) track.shift(); } return { hit: null, track: [], until };
}
// Full throttle against the motion over the ground from state s. How it ends: "stop" (above ground), "ground", or "fuel".
export function brake(s, ship) {
  const m = MOONS[s.f]; if (!m) return "ground"; let { x, y, u, v } = s, M = ship.mass, thr = 0; for (let i = 0; i < 4000; i++) {
    const r = hyp(x, y); if (r < m.R) return "ground"; const du = u + m.n * y, dv = v - m.n * x, sp = hyp(du, dv); if (sp < 4) return "stop"; if (M <= ship.empty) return "fuel"; const a = ship.thrust / M, h = clamp(sp / a / 60, 0.05, 2), g = m.mu / (r * r * r); thr = Math.min(1, thr + 1.4 * h);
    u += (-g * x - a * thr * du / sp) * h; v += (-g * y - a * thr * dv / sp) * h; x += u * h; y += v * h; M -= ship.thrust * thr / ship.ve * h; } return "stop";
}
// The last moment to light the engine: {t, why: "" | "late" | "fuel"}
export function lastChance(F, now, ship) {
  const T = F.track, hit = F.hit, at = (t) => { let lo = 0, hi = T.length - 1; while (lo < hi) { const k = (lo + hi + 1) >> 1; if (T[k].t <= t) lo = k; else hi = k - 1; } return coast(copy(T[lo]), t); }; if (hit.f < 0) return { t: now, why: "jupiter" };
  let lo = Math.max(now, hit.t - 2400, T.find((s) => s.f === hit.f).t), hi = hit.t; const first = brake(at(lo), ship); if (first !== "stop") return { t: lo, why: first === "fuel" ? "fuel" : "late" };
  while (hi - lo > 0.5) { const k = (lo + hi) / 2; if (brake(at(k), ship) === "stop") lo = k; else hi = k; } return { t: lo, why: "" };
}

// ---- planned burns ---- a node is {id, t, pro, rad, kind}: metres a second forward and outward, measured from the body whose space she is in
export function basis(s) { const v = hyp(s.u, s.v) || 1, p = [s.u / v, s.v / v]; let q = [-p[1], p[0]]; if (q[0] * s.x + q[1] * s.y < 0) q = [-q[0], -q[1]]; return [p, q]; }
export function resolve(s0, mass, spec, k, n) {
  const s = coast(copy(s0), n.t), [p, q] = basis(s), d = [p[0] * n.pro + q[0] * n.rad, p[1] * n.pro + q[1] * n.rad], dv = hyp(...d), small = dv < 9, tb = small ? dv / spec.rcs : mass * (1 - Math.exp(-dv / spec.ve)) * spec.ve / spec.thrust / k;
  return { id: n.id, t: n.t, t0: Math.max(s0.t + 1, n.t - tb / 2), tb, dir: dv > 0 ? Math.atan2(d[1], d[0]) : Math.atan2(p[1], p[0]), dv, kind: n.kind, small, k, at: s, p, q };
}
// The other way round: what a burn in direction dir amounts to in those terms.
export function measure(s0, b) { const s = coast(copy(s0), b.t), [p, q] = basis(s), c = Math.cos(b.dir) * b.dv, d = Math.sin(b.dir) * b.dv; return { t: b.t, pro: c * p[0] + d * p[1], rad: c * q[0] + d * q[1] }; }
// Follow s to t1, collecting points [X, Y, t, frame] measured from Jupiter, and the places worth a label.
export function trace(s, t1, { pts = [], marks = [], k = 0.05, passes = 9 } = {}) {
  let lx = 1e99, ly = 0, rv = null, frame = s.f, entered = 0, n = 0; const put = (o, force) => { if (!force && hyp(o.x - lx, o.y - ly) < hyp(o.x, o.y) * 0.02) return; lx = o.x; ly = o.y; const p = o.f < 0 ? [0, 0] : moonPos(o.f, o.t); pts.push([p[0] + o.x, p[1] + o.y, o.t, o.f]); }; put(s, true);
  while (s.t < t1 - 1e-6 && n++ < 9000) {
    const was = copy(s); rk4(s, Math.min(stepSize(s, k), t1 - s.t)); if (hyp(s.x, s.y) < floor(s.f)) { put(s, true); marks.push({ type: "hit", f: s.f, t: s.t, p: pts.at(-1) }); return "hit"; } const q = s.x * s.u + s.y * s.v;
    if (rv != null && s.f === was.f) { const lo = rv < 0 && q >= 0; if (lo || (rv > 0 && q <= 0)) { const w = Math.abs(rv) / (Math.abs(rv) + Math.abs(q) || 1), r = hyp(was.x + (s.x - was.x) * w, was.y + (s.y - was.y) * w), e = elements(s.f < 0 ? JUP.mu : MOONS[s.f].mu, s.x, s.y, s.u, s.v); put(s, true); marks.push({ type: lo ? "low" : "high", f: s.f, t: was.t + (s.t - was.t) * w, alt: (lo ? e.rp : isFinite(e.ra) ? e.ra : r) - (s.f < 0 ? JUP.R : MOONS[s.f].R), v: hyp(s.u, s.v), p: pts.at(-1) }); } }
    rv = q; autoframe(s); if (s.f !== frame) { put(s, true); if (s.f >= 0) { marks.push({ type: "in", f: s.f, t: s.t, p: pts.at(-1) }); entered++; } else if (entered >= passes) return "out"; frame = s.f; rv = null; lx = 1e99; } put(s);
  } put(s, true); return "end";
}
// How far to draw a path with nothing planned on it: once round if she is in orbit, else on to the next meeting.
export function reach(s, tArr) { const m = MOONS[s.f], e = elements(m ? m.mu : JUP.mu, s.x, s.y, s.u, s.v); if (m && e.E < 0 && e.ra < m.soi * 0.9) return e.T * 1.003; return tArr && tArr > s.t ? tArr - s.t + DAY * 0.5 : m ? 6 * DAY : Math.min(16 * DAY, isFinite(e.T) ? e.T * 1.01 : 16 * DAY); }
// The whole route with every burn on it, in order: {legs: [{pts, marks}], burns: [resolved]}
export function route(f, nodes) {
  let s = copy(f.s), mass = f.mass; const legs = [], burns = []; for (const n of nodes) {
    const b = resolve(s, mass, f.spec, f.limit(mass), n); burns.push(b); const L = { pts: [], marks: [] }; legs.push(L); if (trace(copy(s), b.t, L) === "hit") { b.dead = true; return { legs, burns, left: f.spec.ve * Math.log(mass / (f.spec.dry + f.cargo)) }; } coast(s, b.t0);
    if (b.dv > 0) { const T = b.small ? f.spec.rcs * mass : f.spec.thrust * b.k; burn(s, b.dir, b.dv, { mass, thrust: T, ve: b.small ? f.spec.ve * 0.42 : f.spec.ve }); mass *= Math.exp(-b.dv / (b.small ? f.spec.ve * 0.42 : f.spec.ve)); autoframe(s); }
  } const L = { pts: [], marks: [] }; legs.push(L); trace(s, s.t + reach(s, f.tArr), { ...L, passes: 1 }); return { legs, burns, left: f.spec.ve * Math.log(Math.max(mass, 1) / (f.spec.dry + f.cargo)) };
}
