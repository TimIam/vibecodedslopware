// Navigation: which windows exist, what they cost, and how to steer for them.
import { JUP, MOONS, moonPos, moonVel, lambert, hyp, reframe, copy, coast, rk4, stepSize, autoframe, radiation, elements, clamp, wrap2, DAY } from "./phys.js";
export const PARK = 60e3, HIGH = 120e3;
export const parkAlt = (dest) => PARK, destMoon = (d) => (d === "ship" ? 3 : d);
const vesc = (k, r) => 2 * MOONS[k].mu / r, vc = (k, r) => Math.sqrt(MOONS[k].mu / r);
export const depDv = (k, vinf, alt = PARK) => { const r = MOONS[k].R + alt; return Math.sqrt(vinf * vinf + vesc(k, r)) - vc(k, r); };
// Ascent and landing with the gravity losses the guidance really pays, measured by tools/flight-check.mjs.
export const UP = [2000, 1690, 2120, 1935], DOWN = [2030, 1700, 2060, 1870], RDV = 260;
export const surfDv = (k, down) => (down ? DOWN : UP)[k];
// One transfer between moons: leave at t, take `tof` seconds.
export function transfer(A, B, t, tof, altA = PARK, altB = PARK) { const L = lambert(JUP.mu, moonPos(A, t), moonPos(B, t + tof), tof); if (!L) return null; const a = moonVel(A, t), b = moonVel(B, t + tof), i = [L.v1[0] - a[0], L.v1[1] - a[1]], o = [L.v2[0] - b[0], L.v2[1] - b[1]]; const d1 = depDv(A, hyp(...i), altA), d2 = depDv(B, hyp(...o), altB); return { A, B, t, tof, vinf: i, vin: o, d1, d2, dv: d1 + d2, v1: L.v1, th: L.th }; }
export const tofRange = (A, B) => { const h = Math.PI * Math.sqrt(((MOONS[A].a + MOONS[B].a) / 2) ** 3 / JUP.mu); return [h * 0.38, h * 1.7]; };
// The porkchop plot: departure time across, flight time up, cost in the cells.
export function porkchop(A, B, t0, span, nx = 72, ny = 40, altA = PARK, altB = PARK) {
  const [lo, hi] = tofRange(A, B), cells = new Float32Array(nx * ny), best = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const w = transfer(A, B, t0 + (i + 0.5) / nx * span, lo + (j + 0.5) / ny * (hi - lo), altA, altB); cells[j * nx + i] = w && !crosses(w) ? w.dv : Infinity; }
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const c = cells[j * nx + i]; if (!isFinite(c)) continue; let ok = true; for (let a = -2; a <= 2 && ok; a++) for (let b = -2; b <= 2; b++) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < nx && y < ny && cells[y * nx + x] < c) { ok = false; break; } } if (ok) best.push(refine(transfer(A, B, t0 + (i + 0.5) / nx * span, lo + (j + 0.5) / ny * (hi - lo), altA, altB), span / nx, (hi - lo) / ny, t0, altA, altB)); }
  best.sort((a, b) => a.dv - b.dv); return { A, B, t0, span, lo, hi, nx, ny, cells, best: best.slice(0, 6) };
}
const crosses = (w) => { const p = moonPos(w.A, w.t), el = elements(JUP.mu, p[0], p[1], w.v1[0], w.v1[1]); return el.rp < 2.5e8 && w.A > 0 && w.B > 0; };
function refine(w, dt, df, t0, a, b) { for (let k = 0; k < 14; k++) { let hit = false; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = w.t + x * dt < t0 ? null : transfer(w.A, w.B, w.t + x * dt, w.tof + y * df, a, b); if (q && q.dv < w.dv) { w = q; hit = true; } } if (!hit) { dt /= 2; df /= 2; } } return w; }
// Dose along the way, unshielded, Sv.
export function pathDose(w, stormAt = () => 1) { const p = moonPos(w.A, w.t), s = { f: -1, t: w.t, x: p[0], y: p[1], u: w.v1[0], v: w.v1[1] }, n = 40, h = w.tof / n; let D = 0; for (let i = 0; i < n; i++) { D += radiation(hyp(s.x, s.y)) * stormAt(s.t) * h / DAY; for (let q = 0; q < 6; q++) kep(s, h / 6); } return D; }
function kep(s, h) { const g = (x, y) => { const r = hyp(x, y) ** 3; return [-JUP.mu * x / r, -JUP.mu * y / r]; }; const a = g(s.x, s.y); s.u += a[0] * h / 2; s.v += a[1] * h / 2; s.x += s.u * h; s.y += s.v * h; const b = g(s.x, s.y); s.u += b[0] * h / 2; s.v += b[1] * h / 2; s.t += h; }

// ---- steering ----
// Aim point beside moon B so that its gravity bends the path to a counter-clockwise pass at radius rp.
const aimOffset = (B, rp, vin) => { const w = hyp(...vin), b = rp * Math.sqrt(1 + 2 * MOONS[B].mu / (rp * w * w)); return [vin[1] / w * b, -vin[0] / w * b]; };
// Velocity (Jupiter frame) that brings state s to moon B at time tArr, passing at altitude alt. Returns the change to make.
export function aim(s0, B, tArr, alt) {
  const s = reframe(copy(s0), -1), rp = MOONS[B].R + alt, T = moonPos(B, tArr), vb = moonVel(B, tArr); let off = [0, 0], fix = [0, 0], L = null; const shoot = () => lambert(JUP.mu, [s.x, s.y], [T[0] + off[0] + fix[0], T[1] + off[1] + fix[1]], tArr - s.t), at = () => ({ ...s, u: L.v1[0], v: L.v1[1] });
  for (let k = 0; k < 9; k++) { L = shoot(); if (!L) return null; off = aimOffset(B, rp, [L.v2[0] - vb[0], L.v2[1] - vb[1]]); const q = coast(at(), tArr, { skip: B }), ex = q.x - T[0] - off[0], ey = q.y - T[1] - off[1]; fix[0] -= ex; fix[1] -= ey; if (k && hyp(ex, ey) < 300) break; }
  if (!alt) return { dv: [L.v1[0] - s.u, L.v1[1] - s.v], vin: hyp(L.v2[0] - vb[0], L.v2[1] - vb[1]) };
  // That was the textbook answer. Now fly it through the moon's real field and adjust until the pass is where we want it.
  const base = off, vin = hyp(L.v2[0] - vb[0], L.v2[1] - vb[1]), goal = rp * Math.sqrt(vin * vin + 2 * MOONS[B].mu / rp), H = (k) => { off = [base[0] * k, base[1] * k]; const q = shoot(); if (!q) return null; L = q; return pass(at(), B, tArr + DAY)?.h ?? null; }; let k0 = 1, h0 = H(1), k1 = 1.1, h1 = H(1.1);
  for (let i = 0; i < 7 && h0 != null && h1 != null && Math.abs(h1 - goal) > goal * 2e-4 && h1 !== h0; i++) { const k = clamp(k1 + (goal - h1) * (k1 - k0) / (h1 - h0), k1 - 2, k1 + 2); k0 = k1; h0 = h1; k1 = k; h1 = H(k1); }
  return { dv: [L.v1[0] - s.u, L.v1[1] - s.v], vin };
}
// Fly on to the closest approach of moon B: {h: angular momentum there, r, t}.
export function pass(s, B, t1) { let out = null, was = -1; coast(s, t1, { onStep: (q) => { if (q.f !== B) return false; const rv = q.x * q.u + q.y * q.v; if (was < 0 && rv >= 0) { out = { h: q.x * q.v - q.y * q.u, E: (q.u * q.u + q.v * q.v) / 2 - MOONS[B].mu / hyp(q.x, q.y), r: elements(MOONS[B].mu, q.x, q.y, q.u, q.v).rp, t: q.t }; return true; } was = rv; return false; } }); return out; }
// Already inside the moon's sphere: turn the velocity so the pass is at altitude alt, counter-clockwise.
// Smallest change of velocity that puts the closest pass at altitude alt. The time of the pass is left free. Null if this path never meets the moon.
export function steer(s0, B, alt, t1 = s0.t + 6 * DAY) {
  const rp = MOONS[B].R + alt; let d = [0, 0], at = null; const fly = (a, b) => { const q = pass({ ...copy(s0), u: s0.u + a, v: s0.v + b }, B, t1); return q && { ...q, e: q.h - rp * Math.sqrt(Math.max(0, 2 * (q.E + MOONS[B].mu / rp))) }; };
  for (let i = 0; i < 8; i++) { const q = fly(...d); if (!q) return null; at = q.t; if (Math.abs(q.r - rp) < 400 && q.h > 0) break; const k = 0.05, a = fly(d[0] + k, d[1]), b = fly(d[0], d[1] + k); if (!a || !b) return null; const g = [(a.e - q.e) / k, (b.e - q.e) / k], n = g[0] ** 2 + g[1] ** 2; d = [d[0] - g[0] * q.e / n, d[1] - g[1] * q.e / n]; }
  return { dv: d, t: at };
}
export function trimPeri(s, alt) { return steer(s, s.f, alt)?.dv ?? [0, 0]; }
// The burn that leaves a circular orbit for transfer w: found by flying it, with the finite burn, and correcting.
export function departure(s0, w, ship) {
  const k = s0.f, m = MOONS[k], r = hyp(s0.x, s0.y), n = Math.sqrt(m.mu / r ** 3), a0 = Math.atan2(s0.y, s0.x), T = 2 * Math.PI / n, B = w.B, tArr = w.t + w.tof; let base = null;
  const shot = (vi) => {
    const V2 = vi[0] ** 2 + vi[1] ** 2, e = 1 + r * V2 / m.mu, dv = Math.sqrt(V2 + 2 * m.mu / r) - Math.sqrt(m.mu / r), phi = Math.atan2(vi[1], vi[0]) - Math.acos(-1 / e), tb = ship.mass * (1 - Math.exp(-dv / ship.ve)) * ship.ve / ship.thrust; let t = s0.t + wrap2(phi - a0) / n;
    if (base == null) { while (t - tb / 2 < s0.t + 90) t += T; t += Math.max(0, Math.round((w.t - t) / T)) * T; base = t; } else { t = base + ((t - base + T / 2) % T + T) % T - T / 2; if (t - tb / 2 < s0.t + 30) t += T; }
    const dir = phi + Math.PI / 2, t0 = t - tb / 2, end = burn(coast(copy(s0), t0), dir, dv, ship), q = coast(end, t + Math.min(w.tof * 0.3, 2.2 * m.soi / Math.sqrt(V2))), fix = q.f === k && hyp(q.x, q.y) < m.soi * 0.6 ? null : aim(q, B, tArr, 0); return { t, t0, tb, dir, dv, tArr, vin: fix?.vin, miss: fix ? fix.dv : [900, 900], tcm: fix ? hyp(...fix.dv) : 1300 };
  };
  // Broyden's method on the leftover correction, starting from "push the exit velocity by what was missing"
  let x = [...w.vinf], f = shot(x), best = f, J = [[1, 0], [0, 1]]; for (let i = 0; i < 14 && best.tcm > 3; i++) { let d = [J[0][0] * f.miss[0] + J[0][1] * f.miss[1], J[1][0] * f.miss[0] + J[1][1] * f.miss[1]]; const c = Math.min(1, 250 / hyp(...d)); d = [d[0] * c, d[1] * c]; const y = [x[0] + d[0], x[1] + d[1]], q = shot(y), g = [f.miss[0] - q.miss[0], f.miss[1] - q.miss[1]], Jg = [J[0][0] * g[0] + J[0][1] * g[1], J[1][0] * g[0] + J[1][1] * g[1]], den = d[0] * Jg[0] + d[1] * Jg[1]; if (Math.abs(den) > 1e-9) { const u = [(d[0] - Jg[0]) / den, (d[1] - Jg[1]) / den], dJ = [d[0] * J[0][0] + d[1] * J[1][0], d[0] * J[0][1] + d[1] * J[1][1]]; J = [[J[0][0] + u[0] * dJ[0], J[0][1] + u[0] * dJ[1]], [J[1][0] + u[1] * dJ[0], J[1][1] + u[1] * dJ[1]]]; } x = y; f = q; if (q.tcm < best.tcm) best = q; }
  return best;
}
export function burn(s, dir, dv, ship) { let m = ship.mass, got = 0; const c = Math.cos(dir), q = Math.sin(dir); while (got < dv) { const a = ship.thrust / m, h = Math.min(4, (dv - got) / a + 1e-9); rk4(s, h, a * c, a * q); m -= ship.thrust / ship.ve * h; got += a * h; } return s; }
// From anywhere in free flight: cheapest way to reach moon B.
export function rescue(s0, B, alt = PARK) { const s = reframe(copy(s0), -1), [lo, hi] = [0.25 * DAY, MOONS[Math.max(B, 1)].period * 1.1]; let best = null; for (let i = 0; i < 160; i++) { const tof = lo + (hi - lo) * i / 159, T = moonPos(B, s.t + tof), vb = moonVel(B, s.t + tof), L = lambert(JUP.mu, [s.x, s.y], T, tof); if (!L) continue; const el = elements(JUP.mu, s.x, s.y, ...L.v1); if (el.rp < 1.5e8 && B > 0) continue; const d1 = hyp(L.v1[0] - s.u, L.v1[1] - s.v), d2 = depDv(B, hyp(L.v2[0] - vb[0], L.v2[1] - vb[1]), alt); if (!best || d1 + d2 < best.dv) best = { B, tArr: s.t + tof, dv: d1 + d2, d1, d2 }; } return best; }
// Meeting the transport: Lambert about Callisto over the next few orbits.
export function rendezvous(s, tgt, below = 1500, orbits = 9) {
  const mu = MOONS[s.f].mu, r = hyp(s.x, s.y), T = 2 * Math.PI * Math.sqrt(r ** 3 / mu), n1 = 2 * Math.PI / T, a1 = Math.atan2(s.y, s.x), R2 = hyp(tgt.x, tgt.y), n2 = Math.sqrt(mu / R2 ** 3), a2 = Math.atan2(tgt.y, tgt.x) + n2 * (s.t - tgt.t); let best = null; const E = R2 - below;
  for (let i = 0; i < 240; i++) for (let j = 0; j < 36; j++) { const w = 240 + i / 239 * orbits * T, tof = T * (0.25 + 0.68 * j / 35), p = a1 + n1 * w, q = a2 + n2 * (w + tof), L = lambert(mu, [r * Math.cos(p), r * Math.sin(p)], [E * Math.cos(q), E * Math.sin(q)], tof); if (!L) continue; const v1 = r * n1, v2 = R2 * n2, d1 = hyp(L.v1[0] + v1 * Math.sin(p), L.v1[1] - v1 * Math.cos(p)), d2 = hyp(L.v2[0] + v2 * Math.sin(q), L.v2[1] - v2 * Math.cos(q)), rp = elements(mu, r * Math.cos(p), r * Math.sin(p), ...L.v1).rp; if (rp < MOONS[s.f].R + 25e3) continue; const c = d1 + d2 + w / T * 12; if (!best || c < best.c) best = { c, t: s.t + w, tArr: s.t + w + tof, dv: d1 + d2, below }; }
  return best;
}
// Correction toward the point `below` metres under the transport at tArr, flown in the real field.
export function rdvAim(s, tgt, tArr, below) { const T = coast(copy(tgt), tArr), r = hyp(T.x, T.y), P = [T.x * (1 - below / r), T.y * (1 - below / r)]; let fix = [0, 0], L; for (let k = 0; k < 6; k++) { L = lambert(MOONS[s.f].mu, [s.x, s.y], [P[0] + fix[0], P[1] + fix[1]], tArr - s.t); if (!L) return null; const q = coast({ ...copy(s), u: L.v1[0], v: L.v1[1] }, tArr), e = [q.x - P[0], q.y - P[1]]; if (hyp(...e) < 1) break; fix[0] -= e[0]; fix[1] -= e[1]; } return [L.v1[0] - s.u, L.v1[1] - s.v]; }
