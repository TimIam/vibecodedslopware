// Physics. SI units, double precision, planar (the Galilean orbits are within half a degree of one plane).
// The ship feels Jupiter and all four moons at once; its state is kept relative to the body it is nearest, so a landing keeps micrometre precision.
import { skyAt, julian } from "./sky.js";
export const G0 = 9.80665, DAY = 86400, AU_NOTE = "Values: JPL SSD / NASA fact sheets";
export const JUP = { name: "Jupiter", mu: 1.26686534e17, R: 7.1492e7, spin: 2 * Math.PI / 35729.7 };
const moon = (id, name, mu, R, periodDays, th0, extra) => { const n = 2 * Math.PI / (periodDays * DAY), a = Math.cbrt((JUP.mu + mu) / (n * n)); return { id, name, mu, R, n, a, th0, g: mu / (R * R), soi: a * (mu / JUP.mu) ** 0.4, period: periodDays * DAY, ...extra }; };
// Starting phases are the real ones for the date (setEpoch below). They obey the Laplace relation: Io - 3 Europa + 2 Ganymede = 180 degrees.
export const MOONS = [
  moon(0, "Io", 5.959916e12, 1.8216e6, 1.769137786, 0, { dose: 36 }),
  moon(1, "Europa", 3.202739e12, 1.5608e6, 3.551181041, 0, { dose: 5.4 }),
  moon(2, "Ganymede", 9.887834e12, 2.6341e6, 7.15455296, 0, { dose: 0.08 }),
  moon(3, "Callisto", 7.179289e12, 2.4103e6, 16.6890184, 0, { dose: 1e-4 }),
];
export const SUN = 2.2; // the game keeps its Sun in this direction; the real sky is turned to match
export const EPOCH = { year: 0 };
export function setEpoch(year) { if (EPOCH.year === year) return; Object.assign(EPOCH, skyAt(julian(year, 1, 7), SUN), { year }); MOONS.forEach((m, k) => { m.th0 = ((EPOCH.moons[k] % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); }); }
setEpoch(2210);
export const moonAngle = (k, t) => MOONS[k].th0 + MOONS[k].n * t;
export function moonPos(k, t) { const m = MOONS[k], a = m.th0 + m.n * t; return [m.a * Math.cos(a), m.a * Math.sin(a)]; }
export function moonVel(k, t) { const m = MOONS[k], a = m.th0 + m.n * t, v = m.a * m.n; return [-v * Math.sin(a), v * Math.cos(a)]; }
export const bodyMu = (f) => (f < 0 ? JUP.mu : MOONS[f].mu), bodyR = (f) => (f < 0 ? JUP.R : MOONS[f].R);
export const hyp = Math.hypot, wrap = (a) => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a; }, wrap2 = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;

// Gravity at p (relative to frame body f; -1 is Jupiter) at time t. `skip` leaves one moon's pull out (for aiming at its B-plane).
export function gravity(f, t, px, py, skip = -1) {
  let ax = 0, ay = 0;
  if (f < 0) {
    const r2 = px * px + py * py, k = JUP.mu / (r2 * Math.sqrt(r2)); ax = -k * px; ay = -k * py;
    for (let j = 0; j < 4; j++) { if (j === skip) continue; const m = MOONS[j], th = m.th0 + m.n * t, mx = m.a * Math.cos(th), my = m.a * Math.sin(th), dx = px - mx, dy = py - my, d2 = dx * dx + dy * dy, c = m.mu / (d2 * Math.sqrt(d2)), i = m.mu / (m.a * m.a * m.a); ax -= c * dx + i * mx; ay -= c * dy + i * my; }
    return [ax, ay];
  }
  const m = MOONS[f], r2 = px * px + py * py, th = m.th0 + m.n * t, mx = m.a * Math.cos(th), my = m.a * Math.sin(th);
  if (f !== skip) { const k = m.mu / (r2 * Math.sqrt(r2)); ax = -k * px; ay = -k * py; }
  // Jupiter's tide, written so that the large nearly equal terms never get subtracted
  const X = mx + px, Y = my + py, R2 = X * X + Y * Y, R3 = R2 * Math.sqrt(R2), q = (2 * (mx * px + my * py) + r2) / (m.a * m.a), g = q * (3 + 3 * q + q * q) / (1 + (1 + q) ** 1.5);
  ax -= JUP.mu / R3 * (px - 0) - JUP.mu * mx * g / R3; ay -= JUP.mu / R3 * (py - 0) - JUP.mu * my * g / R3;
  for (let j = 0; j < 4; j++) { if (j === f || j === skip) continue; const o = MOONS[j], ph = o.th0 + o.n * t, ox = o.a * Math.cos(ph), oy = o.a * Math.sin(ph), dx = X - ox, dy = Y - oy, ex = mx - ox, ey = my - oy, d = hyp(dx, dy) ** 3, e = hyp(ex, ey) ** 3; ax -= o.mu * (dx / d - ex / e); ay -= o.mu * (dy / d - ey / e); }
  return [ax, ay];
}
// One RK4 step of s = {f, t, x, y, u, v} under gravity and a constant extra acceleration.
export function rk4(s, h, ax = 0, ay = 0, skip = -1) {
  const { f, t, x, y, u, v } = s, a1 = gravity(f, t, x, y, skip), h2 = h / 2;
  const u1 = u + h2 * (a1[0] + ax), v1 = v + h2 * (a1[1] + ay), a2 = gravity(f, t + h2, x + h2 * u, y + h2 * v, skip);
  const u2 = u + h2 * (a2[0] + ax), v2 = v + h2 * (a2[1] + ay), a3 = gravity(f, t + h2, x + h2 * u1, y + h2 * v1, skip);
  const u3 = u + h * (a3[0] + ax), v3 = v + h * (a3[1] + ay), a4 = gravity(f, t + h, x + h * u2, y + h * v2, skip);
  s.x = x + h / 6 * (u + 2 * u1 + 2 * u2 + u3); s.y = y + h / 6 * (v + 2 * v1 + 2 * v2 + v3);
  s.u = u + h * (ax + (a1[0] + 2 * a2[0] + 2 * a3[0] + a4[0]) / 6); s.v = v + h * (ay + (a1[1] + 2 * a2[1] + 2 * a3[1] + a4[1]) / 6); s.t = t + h; return s;
}
// Change the body the state is measured from.
export function reframe(s, f) { if (s.f === f) return s; if (s.f >= 0) { const p = moonPos(s.f, s.t), q = moonVel(s.f, s.t); s.x += p[0]; s.y += p[1]; s.u += q[0]; s.v += q[1]; } if (f >= 0) { const p = moonPos(f, s.t), q = moonVel(f, s.t); s.x -= p[0]; s.y -= p[1]; s.u -= q[0]; s.v -= q[1]; } s.f = f; return s; }
export function autoframe(s) {
  if (s.f >= 0) { if (hyp(s.x, s.y) > MOONS[s.f].soi * 1.05) reframe(s, -1); return s; }
  const r = hyp(s.x, s.y); for (let k = 0; k < 4; k++) { const m = MOONS[k]; if (Math.abs(r - m.a) > m.soi) continue; const p = moonPos(k, s.t); if (hyp(s.x - p[0], s.y - p[1]) < m.soi) return reframe(s, k); } return s;
}
export const copy = (s) => ({ f: s.f, t: s.t, x: s.x, y: s.y, u: s.u, v: s.v });
// Largest step that keeps RK4 honest here: a fixed slice of the local free-fall time, over every body.
export function stepSize(s, k = 0.03) { let X = s.x, Y = s.y; if (s.f >= 0) { const p = moonPos(s.f, s.t); X += p[0]; Y += p[1]; } let h = Math.sqrt(hyp(X, Y) ** 3 / JUP.mu); for (let j = 0; j < 4; j++) { const p = moonPos(j, s.t); h = Math.min(h, Math.sqrt(Math.max(hyp(X - p[0], Y - p[1]), MOONS[j].R * 0.8) ** 3 / MOONS[j].mu)); } return h * k; }
// Coast to time t1. onStep(s) may return true to stop early.
export function coast(s, t1, { skip = -1, onStep, k = 0.03 } = {}) { let n = 0; while (s.t < t1 - 1e-6 && n++ < 200000) { rk4(s, Math.min(stepSize(s, k), t1 - s.t), 0, 0, skip); if (skip < 0) autoframe(s); if (onStep?.(s)) break; } return s; }
export function inJup(s) { return s.f < 0 ? copy(s) : reframe(copy(s), -1); }

// Orbit about a body from relative state.
export function elements(mu, x, y, u, v) { const r = hyp(x, y), w2 = u * u + v * v, E = w2 / 2 - mu / r, a = -mu / (2 * E), h = x * v - y * u, ex = (v * h) / mu - x / r, ey = (-u * h) / mu - y / r, e = hyp(ex, ey), p = h * h / mu; return { r, a, e, h, E, w: Math.atan2(ey, ex), rp: p / (1 + e), ra: e < 1 ? p / (1 - e) : Infinity, T: E < 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) : Infinity, nu: wrap(Math.atan2(y, x) - Math.atan2(ey, ex)) * Math.sign(h || 1) }; }
// Seconds until periapsis (negative when it has passed, for escapes).
export function toPeri(mu, el) {
  if (el.e < 1) { const E = 2 * Math.atan2(Math.sqrt(1 - el.e) * Math.sin(el.nu / 2), Math.sqrt(1 + el.e) * Math.cos(el.nu / 2)), M = wrap2(E - el.e * Math.sin(E)); return (2 * Math.PI - M) / Math.sqrt(mu / el.a ** 3); }
  const H = 2 * Math.atanh(clamp(Math.sqrt((el.e - 1) / (el.e + 1)) * Math.tan(el.nu / 2), -0.999999999, 0.999999999)); return -(el.e * Math.sinh(H) - H) / Math.sqrt(mu / (-el.a) ** 3);
}

// Lambert's problem by universal variables: the prograde path from r1 to r2 in `dt` seconds. Returns {v1, v2} or null.
export function lambert(mu, r1, r2, dt) {
  const R1 = hyp(...r1), R2 = hyp(...r2); let th = wrap2(Math.atan2(r2[1], r2[0]) - Math.atan2(r1[1], r1[0])); if (Math.abs(th - Math.PI) < 1e-4) { th = Math.PI - 1e-4; const a = Math.atan2(r1[1], r1[0]) + th; r2 = [R2 * Math.cos(a), R2 * Math.sin(a)]; } if (th < 1e-4 || th > 2 * Math.PI - 1e-4) return null;
  const A = Math.sin(th) * Math.sqrt(R1 * R2 / (1 - Math.cos(th))), sm = Math.sqrt(mu);
  const CS = (z) => (z > 1e-6 ? [(1 - Math.cos(Math.sqrt(z))) / z, (Math.sqrt(z) - Math.sin(Math.sqrt(z))) / Math.sqrt(z) ** 3] : z < -1e-6 ? [(Math.cosh(Math.sqrt(-z)) - 1) / -z, (Math.sinh(Math.sqrt(-z)) - Math.sqrt(-z)) / Math.sqrt(-z) ** 3] : [0.5, 1 / 6]);
  const F = (z) => { const [C, S] = CS(z), y = R1 + R2 + A * (z * S - 1) / Math.sqrt(C); return y < 0 ? [-1, y] : [((y / C) ** 1.5 * S + A * Math.sqrt(y)) / sm, y]; };
  let lo = -400, hi = 4 * Math.PI * Math.PI - 1e-6, T, y, z; for (let i = 0; i < 80; i++) { z = (lo + hi) / 2; [T, y] = F(z); if (T < dt) lo = z; else hi = z; if (hi - lo < 1e-11) break; }
  if (!(Math.abs(T - dt) < dt * 1e-3) || y <= 0) return null; const f = 1 - y / R1, g = A * Math.sqrt(y / mu), gd = 1 - y / R2;
  return { v1: [(r2[0] - f * r1[0]) / g, (r2[1] - f * r1[1]) / g], v2: [(gd * r2[0] - r1[0]) / g, (gd * r2[1] - r1[1]) / g], th };
}
export const rocket = (ve, m0, m1) => ve * Math.log(m0 / m1), burnMass = (ve, m0, dv) => m0 * (1 - Math.exp(-dv / ve));

// Radiation: rem-per-day figures measured at the moons, joined log-log. Returns Sv/day behind no shielding at all.
const BELT = [[7.2e7, 400], [2.2e8, 180], [4.218e8, 36], [6.711e8, 5.4], [1.0704e9, 0.08], [1.8827e9, 1e-4], [4e9, 2e-5]];
export function radiation(rJ) { if (rJ <= BELT[0][0]) return BELT[0][1]; for (let i = 1; i < BELT.length; i++) if (rJ <= BELT[i][0]) { const [a, A] = BELT[i - 1], [b, B] = BELT[i]; return Math.exp(lerp(Math.log(A), Math.log(B), Math.log(rJ / a) / Math.log(b / a))); } return BELT.at(-1)[1]; }

// Jupiter's atmosphere below and above the 1 bar level, integrated once. Matches the Galileo probe: 22 bar and 153 C about 132 km down.
export const ATM = (() => {
  const g = 23.1, Rs = 8314.5 / 2.3, cp = Rs * 3.28, top = 700, bot = -1200, step = 0.5, n = (top - bot) / step + 1, T = new Float64Array(n), P = new Float64Array(n), i0 = -bot / step;
  const temp = (z) => (z <= 0 ? 166 - z * 1000 * g / cp : z < 28 ? 166 - 1.95 * z : z < 60 ? 111 : z < 130 ? 111 + (z - 60) * 0.75 : z < 320 ? 163.5 : 163.5 + (z - 320) * 1.6);
  for (let i = 0; i < n; i++) T[i] = temp(bot + i * step); P[i0] = 1; for (let i = i0 + 1; i < n; i++) P[i] = P[i - 1] * Math.exp(-g * step * 1000 / (Rs * (T[i] + T[i - 1]) / 2)); for (let i = i0 - 1; i >= 0; i--) P[i] = P[i + 1] * Math.exp(g * step * 1000 / (Rs * (T[i] + T[i + 1]) / 2));
  const at = (A, z) => { const k = clamp((z / 1000 - bot) / step, 0, n - 1.001), i = Math.floor(k); return A[i] + (A[i + 1] - A[i]) * (k - i); };
  return { g, Rs, T: (z) => at(T, z), P: (z) => at(P, z), rho: (z) => at(P, z) * 1e5 / (Rs * at(T, z)), sound: (z) => Math.sqrt(1.45 * Rs * at(T, z)), depthOf: (bar) => { for (let i = n - 1; i >= 0; i--) if (P[i] >= bar) return (bot + i * step) * 1000; return bot * 1000; } };
})();
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
