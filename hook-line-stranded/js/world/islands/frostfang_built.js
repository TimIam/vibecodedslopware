// What people built at Frostfang: the chandlery, the boathouse, the log pier with its jawbone gate, racks and clutter.
import * as THREE from 'three';
import { rng, noise2, clamp, lerp, smooth } from '../../core/util.js';
import { heightAt } from './frostfang_land.js';

const RED = [0.92, 0.9, 0.9];
// a wall of upright boards in the local xy plane, facing +z, with openings and a gable
function wall(K, w, h, gable, open, mat, tint = RED) {
  const n = Math.round(w / 0.19), bw = w / n;
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + (k + 0.5) * bw, top = h + gable * (1 - Math.abs(x) / (w / 2)) - 0.02, cuts = open.filter(o => x > o.x0 - bw * 0.45 && x < o.x1 + bw * 0.45).sort((a, b) => a.y0 - b.y0);
    let y = -0.02 - K.r(0.012); const v = 0.86 + K.r(0, 0.26), t = tint.map(c => c * v), seg = (a, b) => { if (b - a > 0.04) K.beam(mat, [x, a, 0], [x, b, 0], bw * 0.985, 0.032, { tint: t, up: [0, 0, 1], bevel: 0.005, segs: 1, wob: 0.0025 }); };
    for (const c of cuts) { seg(y, c.y0); y = c.y1; } seg(y, top);
    if (k && !cuts.length && !open.some(o => Math.abs(x - bw / 2 - (o.x0 + o.x1) / 2) < (o.x1 - o.x0) / 2 + 0.12)) K.beam(mat, [x - bw / 2, 0, 0.026], [x - bw / 2, top - 0.03, 0.026], 0.042, 0.022, { tint: t.map(c => c * 0.94), up: [0, 0, 1], bevel: 0.004, segs: 1, wob: 0.002 });
  }
}
function quad(K, mat, w, h, u = [0, 0, 1, 1], tint = 1) { K.raw(mat, { p: [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], u: [u[0], u[1], u[2], u[1], u[2], u[3], u[0], u[3]], i: [0, 1, 2, 0, 2, 3] }, tint); }
function windowAt(K, x, y, w, h, { snow = true, pane = 0 } = {}) {
  K.push(x, y, 0); const f = 0.085, W = [0.95, 0.95, 0.93];
  K.push(0, 0, -0.24); quad(K, 'glow', w + 0.9, h + 0.7, [pane, 0, pane + 0.5, 1]); K.pop();
  K.push(0, 0, -0.012); quad(K, 'pane', w, h); K.pop();
  for (const s of [-1, 1]) K.beam('white', [s * (w / 2 + f / 2 - 0.01), -h / 2 - 0.05, 0.035], [s * (w / 2 + f / 2 - 0.01), h / 2 + 0.05, 0.035], f, 0.05, { tint: W, up: [0, 0, 1] });
  K.beam('white', [-w / 2 - 0.13, h / 2 + 0.07, 0.045], [w / 2 + 0.13, h / 2 + 0.07, 0.045], 0.07, 0.12, { tint: W }); K.beam('white', [-w / 2 - 0.13, -h / 2 - 0.06, 0.06], [w / 2 + 0.13, -h / 2 - 0.06, 0.06], 0.12, 0.05, { tint: W });
  K.beam('white', [0, -h / 2, 0.012], [0, h / 2, 0.012], 0.034, 0.03, { tint: W, up: [0, 0, 1], bevel: 0.006 }); for (const q of [-0.17, 0.17]) K.beam('white', [-w / 2, q * h * 1.0, 0.01], [w / 2, q * h * 1.0, 0.01], 0.028, 0.026, { tint: W, bevel: 0.005 });
  if (snow) K.snowAt(0, -h / 2 - 0.035, 0.07, w + 0.24, 0.13, 0.07, 0, { res: 0.07, over: 0.01 });
  K.pop();
}
// one roof slope: from the ridge down along +z of the local frame; frame is already tilted
function slope(K, w, run, { snow = 0.26, boards = true, trim = 0 } = {}) {
  const n = Math.round(w / 0.2); if (boards) for (let k = 0; k < n; k++) { const x = -w / 2 + (k + 0.5) * w / n; K.beam('plank', [x, -0.03, 0.01], [x, -0.03, run + K.r(0.02)], w / n * 0.97, 0.035, { tint: 0.5 + K.r(0, 0.2), segs: 2, wob: 0.003 }); }
  K.beam('slate', [0, 0.01, 0.0], [0, 0.01, run + 0.03], w - 0.04, 0.035, { bevel: 0.01, segs: 1, wob: 0, up: [0, 1, 0] });
  K.push(0, 0.025, run / 2 + 0.04 - trim / 2); K.snow(w, run + 0.07 - trim, snow, { over: 0.06, res: 0.17, droop: trim ? 0 : 0.1 }); K.pop();
}
function house(K, { w, d, h, peak, over = 0.42, side = 0.4, open = {}, snow = 0.28 }) { // ridge along local x
  const tilt = Math.atan2(peak, d / 2);
  K.push(0, 0, d / 2); wall(K, w, h, 0, open.front || [], 'red'); K.pop(); K.push(0, 0, -d / 2, Math.PI); wall(K, w, h, 0, open.back || [], 'red'); K.pop();
  K.push(w / 2, 0, 0, Math.PI / 2); wall(K, d, h, peak, open.right || [], 'red'); K.pop(); K.push(-w / 2, 0, 0, -Math.PI / 2); wall(K, d, h, peak, open.left || [], 'red'); K.pop();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { K.beam('white', [sx * (w / 2 + 0.03), -0.05, sz * (d / 2 - 0.05)], [sx * (w / 2 + 0.03), h, sz * (d / 2 - 0.05)], 0.05, 0.15, { up: [1, 0, 0] }); K.beam('white', [sx * (w / 2 - 0.05), -0.05, sz * (d / 2 + 0.03)], [sx * (w / 2 - 0.05), h, sz * (d / 2 + 0.03)], 0.15, 0.05, { up: [0, 0, 1] }); }
  const eave = over; for (const s of [1, -1]) { const over = s > 0 && open.porch ? 0.03 : eave, len = (d / 2 + over) / Math.cos(tilt); // under a porch the main roof stops at the wall
    K.push(0, h + peak + 0.06, 0, s > 0 ? 0 : Math.PI, tilt); slope(K, w + side * 2, len, { snow, trim: s > 0 && open.porch ? 0.4 : 0 });
    for (const e of [-1, 1]) K.beam('white', [e * (w / 2 + side - 0.02), -0.09, 0], [e * (w / 2 + side - 0.02), -0.09, len + 0.02], 0.04, 0.17, {});
    for (let k = 0; k <= Math.round(w / 0.8); k++) K.beam('plank', [-w / 2 + k * w / Math.round(w / 0.8), -0.1, len - eave - 0.35], [-w / 2 + k * w / Math.round(w / 0.8), -0.1, len - 0.03], 0.07, 0.11, { tint: 0.6 });
    const a = K.world(-w / 2 - side, -0.07, len + 0.09), b = K.world(w / 2 + side, -0.07, len + 0.09); K.pop();
    const keep = K.stack; K.stack = [new THREE.Matrix4()]; if (s < 0 || !open.porch) K.icicles([a.x, a.y, a.z], [b.x, b.y, b.z], Math.round(w * 5), 0.42); K.stack = keep;
  }
  K.push(0, h + peak + 0.08, 0); K.snow(w + side * 2 - 0.04, 0.8, snow * 0.72, { res: 0.14, droop: 0.2 }); K.pop();
}
function barrel(K, x, y, z, s = 1, { snow = true, tint = 1, tilt = 0 } = {}) {
  K.push(x, y, z, K.r(3), tilt); const prof = [[0.001, 0.02], [0.24, 0.02], [0.245, 0.0], [0.262, 0.0], [0.285, 0.14], [0.305, 0.3], [0.31, 0.42], [0.305, 0.54], [0.285, 0.7], [0.262, 0.84], [0.245, 0.84], [0.24, 0.81], [0.001, 0.81]].map(p => [p[0] * s, p[1] * s]);
  K.lathe('wood', [[0.0005, 0.03], [0.235, 0.03], [0.294, 0.3], [0.299, 0.42], [0.294, 0.54], [0.235, 0.8], [0.0005, 0.8]].map(p => [p[0] * s, p[1] * s]), 0, 0, 0, { seg: 16, tint: 0.28 * tint });
  // staves
  const n = 16; for (let k = 0; k < n; k++) { const g = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0] * (0.985 + K.r(0, 0.02)), p[1])), 2, k / n * 6.2832 + 0.012, 6.2832 / n - 0.024); K.geo('wood', g, (0.62 + K.r(0, 0.3)) * tint, 0.13, 1.3 * s); }
  for (const [yy, r] of [[0.09, 0.281], [0.25, 0.305], [0.59, 0.304], [0.75, 0.281]]) K.lathe('iron', [[r * s, (yy - 0.022) * s], [(r + 0.007) * s, (yy - 0.02) * s], [(r + 0.007) * s, (yy + 0.02) * s], [r * s, (yy + 0.022) * s]], 0, 0, 0, { seg: 24 });
  if (snow) K.lathe('snow', [[0.265 * s, 0.82 * s], [0.272 * s, 0.86 * s], [0.24 * s, 0.93 * s], [0.13 * s, 0.965 * s], [0.0005, 0.97 * s]], 0, 0, 0, { seg: 14 }); K.pop();
}
function crate(K, x, y, z, w, h, d, ry = 0, { snow = 0.08, fill = null } = {}) {
  K.push(x, y, z, ry); const t = 0.02, rows = Math.max(2, Math.round(h / 0.12)); for (const s of [-1, 1]) for (let k = 0; k < rows; k++) { const yy = (k + 0.5) * h / rows, c = 0.75 + K.r(0, 0.35); K.beam('wood', [-w / 2, yy, s * (d / 2)], [w / 2, yy, s * (d / 2)], t, h / rows * 0.93, { tint: c }); K.beam('wood', [s * (w / 2), yy, -d / 2 + t], [s * (w / 2), yy, d / 2 - t], t, h / rows * 0.93, { tint: c * 0.95 }); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) K.beam('wood', [a * (w / 2 - 0.03), 0, b * (d / 2 - 0.03)], [a * (w / 2 - 0.03), h - 0.01, b * (d / 2 - 0.03)], 0.04, 0.04, { tint: 0.7 });
  K.beam('wood', [-w / 2, 0.02, 0], [w / 2, 0.02, 0], d - 0.05, 0.02, { tint: 0.5 });
  if (fill) fill(K, w, h, d); else { for (let k = 0; k < 4; k++) K.beam('wood', [-w / 2 - 0.01, h + 0.01, -d / 2 + (k + 0.5) * d / 4], [w / 2 + 0.01, h + 0.01, -d / 2 + (k + 0.5) * d / 4], d / 4 * 0.94, 0.02, { tint: 0.8 + K.r(0, 0.3) }); if (snow) K.snowAt(0, h + 0.015, 0, w, d, snow); }
  K.pop();
}
function lantern(K, x, y, z, s = 1) { // storm lantern hanging from its ring; origin at the ring
  K.push(x, y, z); const I = 'lampiron', L = p => p.map(q => [q[0] * s, q[1] * s]);
  K.lathe(I, L([[0.0005, -0.07], [0.03, -0.075], [0.045, -0.1], [0.085, -0.14], [0.09, -0.15], [0.05, -0.155]]), 0, 0, 0, { seg: 14 }); K.lathe('lamp', L([[0.034, -0.15], [0.058, -0.19], [0.066, -0.24], [0.058, -0.3], [0.036, -0.33]]), 0, 0, 0, { seg: 14 });
  K.lathe(I, L([[0.04, -0.325], [0.075, -0.33], [0.085, -0.35], [0.085, -0.41], [0.075, -0.42], [0.0005, -0.42]]), 0, 0, 0, { seg: 14 });
  const ring = []; for (let k = 0; k <= 12; k++) { const a = k / 12 * 6.283; ring.push(new THREE.Vector3(Math.cos(a) * 0.035 * s, -0.035 * s + Math.sin(a) * 0.035 * s, 0)); } K.tube(I, ring, 0.005 * s, { sides: 5 });
  for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.4, c = Math.cos(a), q = Math.sin(a); K.tube(I, [[0.08, -0.15], [0.088, -0.24], [0.082, -0.34]].map(p => new THREE.Vector3(c * p[0] * s, p[1] * s, q * p[0] * s)), 0.004 * s, { sides: 4 }); }
  K.lathe('snow', L([[0.075, -0.125], [0.06, -0.09], [0.03, -0.062], [0.0005, -0.058]]), 0, 0, 0, { seg: 10 }); K.pop();
}
function net(K, pts, drop, tint = 1) { // hanging net between points, sagging, gathered at the foot
  const n = 26, m = 9, d = { p: [], n: [], u: [], c: [], i: [] }, sd = K.r(9); let u = 0; const at = t => { const f = t * (pts.length - 1), i = Math.min(pts.length - 2, f | 0), q = f - i; return [0, 1, 2].map(k => pts[i][k] + (pts[i + 1][k] - pts[i][k]) * q).map((v, k) => k === 1 ? v - 0.5 * q * (1 - q) : v); };
  const dx = pts[pts.length - 1][0] - pts[0][0], dz = pts[pts.length - 1][2] - pts[0][2], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
  for (let i = 0; i <= n; i++) { const p = at(i / n); for (let j = 0; j <= m; j++) { const t = j / m, f = Math.sin(i * 1.05 + sd) * 0.09 * t + (noise2(i * 0.7 + sd, t * 3) - 0.5) * 0.25 * t; d.p.push(p[0] + nx * f, p[1] - drop * t * (0.85 + 0.25 * noise2(i * 0.3, sd)), p[2] + nz * f); d.n.push(nx, 0.2, nz); d.u.push(i / n * L * 1.35, t * drop * 1.1); d.c.push(1 - t * 0.25); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const o = i * (m + 1) + j; d.i.push(o, o + 1, o + m + 1, o + 1, o + m + 2, o + m + 1); } K.raw('net', d, tint);
  const top = []; for (let i = 0; i <= n; i++) top.push(new THREE.Vector3(...at(i / n))); K.tube('rope', top, 0.013, { sides: 5 }); for (let i = 1; i < n; i += 2) { K.push(top[i].x, top[i].y - 0.02, top[i].z, 0, 0, 1.57); K.lathe('wood', [[0.0005, -0.05], [0.028, -0.04], [0.034, 0], [0.028, 0.04], [0.0005, 0.05]], 0, 0, 0, { seg: 8, tint: [1.0, 0.62, 0.34] }); K.pop(); }
}

export const SHOP = { yaw: -1.22, x: 14.6, z: 18.96, w: 7.4, d: 5 };
export function buildShop(K, gy, ground) {
  const { w, d } = SHOP, h = 2.65, peak = 2.0, f = 0.26; K.push(SHOP.x, gy, SHOP.z, SHOP.yaw); const lie = (x, z) => { const p = K.world(x, 0, z); return ground(p.x, p.z) - gy; }; // height of the land under a local point
  // dry stone footing
  for (const [a, b, c, e] of [[-w / 2, d / 2, w / 2, d / 2], [w / 2, d / 2, w / 2, -d / 2], [w / 2, -d / 2, -w / 2, -d / 2], [-w / 2, -d / 2, -w / 2, d / 2]]) { const L = Math.hypot(c - a, e - b), n = Math.round(L / 0.42); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; K.push(a + (c - a) * t, 0, b + (e - b) * t, Math.atan2(c - a, e - b)); K.beam('stone', [0, -0.31, -L / n / 2 + 0.01], [0, -0.31 + K.r(0.02), L / n / 2 - 0.01], 0.34 + K.r(0.04), 1.16, { bevel: 0.06, segs: 2, wob: 0.03, tint: 0.7 + K.r(0, 0.35) }); K.pop(); } }
  K.push(0, f, 0);
  house(K, { w, d, h, peak, side: 0.42, open: { porch: true, front: [{ x0: 1.75, x1: 2.75, y0: 0, y1: 2.08 }, { x0: -2.75, x1: -1.45, y0: 0.95, y1: 2.0 }, { x0: -0.35, x1: 0.95, y0: 0.95, y1: 2.0 }], left: [{ x0: -0.6, x1: 0.6, y0: 0.95, y1: 2.0 }], right: [{ x0: -0.6, x1: 0.6, y0: 0.95, y1: 2.0 }] } });
  K.push(0, 0, d / 2); windowAt(K, -2.1, 1.475, 1.24, 1.0); windowAt(K, 0.3, 1.475, 1.24, 1.0, { pane: 0.5 });
  // door, ajar in colour: deep green, strap hinges, a small lit pane
  K.push(2.25, 0, -0.03); for (let k = 0; k < 5; k++) K.beam('green', [-0.4 + k * 0.2, 0.03, 0], [-0.4 + k * 0.2, 2.04, 0], 0.195, 0.05, { up: [0, 0, 1], tint: 0.85 + K.r(0, 0.2) }); for (const y of [0.35, 1.75]) { K.beam('iron', [-0.48, y, 0.032], [0.3, y, 0.032], 0.012, 0.05, {}); } K.push(0, 1.45, 0.03); quad(K, 'glow', 0.3, 0.32, [0.1, 0.4, 0.3, 0.7]); for (const s of [-1, 1]) { K.beam('white', [s * 0.17, -0.2, 0.01], [s * 0.17, 0.2, 0.01], 0.04, 0.03, { up: [0, 0, 1] }); K.beam('white', [-0.19, s * 0.18, 0.012], [0.19, s * 0.18, 0.012], 0.03, 0.04, {}); } K.beam('white', [0, -0.17, 0.008], [0, 0.17, 0.008], 0.02, 0.02, { up: [0, 0, 1] }); K.pop(); K.lathe('brass', [[0.0005, 0], [0.018, 0], [0.012, 0.03], [0.028, 0.045], [0.028, 0.06], [0.0005, 0.07]].map(p => p), 0.38, 0.98, 0.03, { seg: 12 }); K.pop();
  for (const s of [-1, 1]) K.beam('white', [2.25 + s * 0.55, 0, 0.03], [2.25 + s * 0.55, 2.16, 0.03], 0.11, 0.05, { up: [0, 0, 1] }); K.beam('white', [1.62, 2.16, 0.04], [2.88, 2.16, 0.04], 0.07, 0.14, {}); K.pop();
  for (const s of [-1, 1]) { K.push(s * w / 2, 0, 0, s * Math.PI / 2); windowAt(K, 0, 1.475, 1.14, 1.0, { pane: s > 0 ? 0.5 : 0 }); K.pop(); }
  // porch
  const pd = 2.35, pz = d / 2, n = Math.round((w + 0.3) / 0.19); for (let k = 0; k < n; k++) { const x = -w / 2 - 0.15 + (k + 0.5) * (w + 0.3) / n; K.beam('deck', [x, -0.03, pz + 0.02], [x, -0.03, pz + pd + K.r(0.02)], (w + 0.3) / n * 0.95, 0.05, { tint: 0.85 + K.r(0, 0.3) }); } K.beam('plank', [-w / 2 - 0.16, -0.13, pz + pd - 0.08], [w / 2 + 0.16, -0.13, pz + pd - 0.08], 0.1, 0.16, { tint: 0.55 });
  for (let k = 0; k < 3; k++) K.beam('plank', [-w / 2 - 0.1, -0.3 - k * 0.17, pz + pd - 0.16], [w / 2 + 0.1, -0.3 - k * 0.17, pz + pd - 0.16], 0.03, 0.155, { tint: 0.42 + K.r(0, 0.12) }); K.driftAt(-1.6, -f, pz + pd + 0.02, 5.6, 1.7, 0.27, 0, { ground, seg: 40 }); K.driftAt(-w / 2 - 0.3, -f, pz + pd - 0.3, 1.6, 2.2, 0.24, 0, { ground });
  const posts = [-w / 2 + 0.05, 0.78, w / 2 - 0.05]; for (const x of posts) { K.log('timber', [x, -1.2, pz + pd - 0.14], [x, 2.12, pz + pd - 0.14], 0.085, 0.075, { sides: 9, tint: 0.95 }); for (const s of [-1, 1]) if (Math.abs(x + s * 0.5) < w / 2) K.beam('timber', [x, 1.68, pz + pd - 0.14], [x + s * 0.42, 2.1, pz + pd - 0.14], 0.07, 0.07, {}); }
  K.beam('timber', [-w / 2 - 0.3, 2.16, pz + pd - 0.14], [w / 2 + 0.3, 2.16, pz + pd - 0.14], 0.13, 0.15, {}); const pt = Math.atan2(0.52, pd + 0.3), pl = (pd + 0.3) / Math.cos(pt);
  K.push(0, 2.78, pz - 0.03, 0, pt); slope(K, w + 0.8, pl, { snow: 0.24 }); K.beam('white', [-w / 2 - 0.41, -0.08, pl], [w / 2 + 0.41, -0.08, pl], 0.035, 0.16, {}); const a = K.world(-w / 2 - 0.38, -0.12, pl + 0.05), b = K.world(w / 2 + 0.38, -0.12, pl + 0.05); K.pop(); { const s = K.stack; K.stack = [new THREE.Matrix4()]; K.icicles([a.x, a.y, a.z], [b.x, b.y, b.z], 46, 0.5, 0.019); K.stack = s; }
  // counter, on the left of the porch
  const cz = pz + 1.86, c0 = -3.35, c1 = 0.55; for (let k = 0; k < 20; k++) K.beam('blue', [c0 + (k + 0.5) * (c1 - c0) / 20, 0, cz], [c0 + (k + 0.5) * (c1 - c0) / 20, 0.92, cz], (c1 - c0) / 20 * 0.96, 0.035, { up: [0, 0, 1], tint: 0.85 + K.r(0, 0.25) }); for (const q of [-0.13, 0.1]) K.beam('wood', [c0 - 0.08, 0.95, cz + q], [c1 + 0.08, 0.95, cz + q], 0.225, 0.05, { tint: 0.9 + K.r(0, 0.15) });
  // things for sale on it: line spools, a scale, a tin mug, lures in a tray
  for (let k = 0; k < 5; k++) { K.push(c0 + 0.3 + k * 0.17, 0.975, cz + 0.04 + K.r(0.03)); K.lathe('wood', [[0.0005, 0], [0.055, 0], [0.055, 0.012], [0.026, 0.014], [0.026, 0.02]], 0, 0, 0, { seg: 14 }); K.lathe('white', [[0.03, 0.013], [0.046, 0.018], [0.047, 0.07], [0.03, 0.075]], 0, 0, 0, { seg: 14, tint: [[0.9, 0.25, 0.15], [0.95, 0.8, 0.3], [0.2, 0.5, 0.6], [0.85, 0.85, 0.8], [0.25, 0.55, 0.25]][k] }); K.lathe('wood', [[0.026, 0.074], [0.055, 0.076], [0.055, 0.088], [0.0005, 0.088]], 0, 0, 0, { seg: 14 }); K.pop(); }
  K.push(-0.05, 0.975, cz); K.lathe('iron', [[0.0005, 0.0], [0.13, 0], [0.13, 0.03], [0.05, 0.06], [0.04, 0.16], [0.0005, 0.17]], 0, 0, 0, { seg: 16 }); K.lathe('brass', [[0.0005, 0.175], [0.1, 0.18], [0.16, 0.215], [0.165, 0.21], [0.1, 0.17], [0.0005, 0.165]], 0, 0, 0, { seg: 22 }); K.pop(); K.lathe('white', [[0.0005, 0.004], [0.036, 0], [0.04, 0.09], [0.036, 0.09], [0.032, 0.07], [0.0005, 0.068]], -0.62, 0.975, cz + 0.1, { seg: 14, tint: [0.5, 0.62, 0.75] });
  // hanging from the porch beam: stockfish, floats, coils, lanterns
  lantern(K, -2.35, 2.06, pz + pd - 0.02, 1.15); lantern(K, 1.35, 2.06, pz + pd - 0.02, 1.15);
  const floats = [[2.95, 1.25, [0.16, 0.5, 0.4]], [3.2, 1.1, [0.1, 0.4, 0.5]], [3.05, 0.92, [0.2, 0.45, 0.22]]]; for (const [x, y, t] of floats) { K.push(x, y, pz + pd - 0.2); const pr = []; for (let k = 0; k <= 10; k++) pr.push([Math.max(0.0005, 0.12 * Math.sin(k / 10 * Math.PI)), -0.12 * Math.cos(k / 10 * Math.PI)]); K.lathe('float', pr, 0, 0, 0, { seg: 18, tint: t }); for (let k = 0; k < 3; k++) { const c = []; for (let q = 0; q <= 14; q++) { const a = q / 14 * 6.283; const v = new THREE.Vector3(Math.cos(a) * 0.125, Math.sin(a) * 0.125, 0); v.applyAxisAngle(new THREE.Vector3(0, 1, 0), k * 1.05); c.push(v); } K.tube('rope', c, 0.007, { sides: 4 }); } K.rope('rope', [0, 0.12, 0], [K.r(0.05), 2.1 - y, 0.05], 0, 0.008); K.pop(); }
  K.coil('rope', 3.15, 0, pz + 0.55, 0.26, 0.022, 6); barrel(K, 3.2, 0, pz + 1.35, 0.95, { snow: false }); barrel(K, -4.3, lie(-4.3, pz + 1.5) - f - 0.11, pz + 1.5, 1); barrel(K, -4.42, lie(-4.42, pz + 0.78) - f - 0.1, pz + 0.78, 0.92); crate(K, 1.05, 0, pz + 0.36, 0.7, 0.42, 0.48, 0.08, { snow: 0 }); crate(K, 1.0, 0.44, pz + 0.34, 0.55, 0.32, 0.42, -0.14, { snow: 0 });
  // skis and an oar against the wall
  K.beam('wood', [3.45, 0, pz + 0.3], [3.38, 2.1, pz + 0.06], 0.09, 0.02, { up: [0, 0, 1], tint: 1.1 }); K.beam('wood', [3.57, 0, pz + 0.32], [3.52, 2.05, pz + 0.06], 0.09, 0.02, { up: [0, 0, 1], tint: 1.0 });
  // sign over the porch edge
  K.push(-1.0, 2.76, pz + pd + 0.12, 0, -0.06); K.beam('dark', [-1.62, 0, -0.03], [1.62, 0, -0.03], 0.05, 0.5, { bevel: 0.015 }); K.push(0, 0, 0.0); quad(K, 'sign', 3.1, 0.44); K.pop(); K.snowAt(0, 0.25, -0.03, 3.24, 0.08, 0.07, 0, { res: 0.07, over: 0.01 }); K.pop();
  // steps
  { let k = 0; const foot = lie(2.3, pz + pd + 0.7) - f; for (; k < 5 && -0.16 - k * 0.15 > foot + 0.02; k++) K.beam('deck', [1.5, -0.16 - k * 0.15, pz + pd + 0.17 + k * 0.27], [3.1, -0.16 - k * 0.15, pz + pd + 0.17 + k * 0.27], 0.29, 0.055, { tint: 0.9 + K.r(0.06) });
    for (const x of [1.62, 2.98]) K.beam('plank', [x, -0.13, pz + pd - 0.02], [x, -0.17 - k * 0.15 - 0.12, pz + pd + 0.1 + k * 0.27 + 0.16], 0.06, 0.2, { tint: 0.6 }); }
  // chimney: stacked stone
  K.push(2.3, h + 0.6, -0.9); for (let y = 0, r = 0; y < 2.5; y += 0.17, r++) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, o = r % 2 ? 0.1 : -0.1; K.push(0, y, 0, a); K.beam('stone', [-0.33 + (r % 2 ? 0.12 : 0), 0.08, 0.24], [0.24 + (r % 2 ? 0.1 : -0.02), 0.08, 0.24], 0.2, 0.162, { bevel: 0.025, segs: 2, wob: 0.012, tint: 0.62 + K.r(0, 0.4) }); K.pop(); } for (const a of [0, 1]) K.beam('stone', a ? [-0.4, 2.62, 0] : [-0.4, 2.62, 0], [0.4, 2.62, 0], 0.82, 0.1, { tint: 0.7, bevel: 0.03 }); K.lathe('iron', [[0.12, 2.6], [0.13, 2.95], [0.11, 2.95], [0.1, 2.6]], 0, 0, 0, { seg: 14 }); for (const s of [-1, 1]) K.snowAt(s * 0.27, 2.66, 0, 0.24, 0.78, 0.12, 0, { res: 0.08 }); const smoke = K.world(0, 3.0, 0); K.pop();
  // drifts against the walls
  K.pop(); for (const [x, z, a, b, q] of [[-1.7, -d / 2 - 0.05, 5.4, 3.0, 0.72], [2.2, -d / 2 - 0.1, 4.2, 2.4, 0.55], [-w / 2 - 0.05, -0.9, 2.6, 4.6, 0.6], [w / 2 + 0.1, -1.1, 2.8, 4.0, 0.62], [w / 2 + 0.2, 1.7, 2.2, 2.6, 0.42]]) K.driftAt(x, 0, z, a, b, q, 0, { ground, seg: 40, rings: 9 });
  // firewood by the right wall
  K.push(w / 2 + 0.42, lie(w / 2 + 0.42, 0.5) - 0.03, 0.9, 0); for (let r = 0; r < 7; r++) for (let k = 0; k < 9 - (r % 2); k++) K.log('bark', [-0.22 + K.r(0.02), 0.08 + r * 0.135, -0.95 + k * 0.155 + (r % 2) * 0.075], [0.24 + K.r(0.02), 0.08 + r * 0.135, -0.95 + k * 0.155 + (r % 2) * 0.075], 0.07 + K.r(0.009), undefined, { sides: 7, segs: 1, endMat: 'cut' }); K.snowAt(0.01, 0.985, -0.33, 0.5, 1.36, 0.17, 0, { droop: 0.09, res: 0.1, over: 0.02 }); K.pop();
  const lamps = [K.world(-2.35, f + 1.4, pz + pd + 0.25), K.world(1.35, f + 1.4, pz + pd + 0.25)]; K.pop(); return { smoke, lamps, floor: gy + f };
}

export function buildBoathouse(K) { // a naust: gable doors open on the fjord, on log piles, slip running into the water
  const X = -14, Z = 33.5, f = 0.95, w = 8.6, d = 5.6; K.push(X, f, Z, -Math.PI / 2); // ridge along world z; local +x -> world +z
  house(K, { w, d, h: 2.5, peak: 2.35, side: 0.55, over: 0.5, open: { right: [{ x0: -1.45, x1: 1.45, y0: -0.1, y1: 2.45 }], front: [{ x0: -2.2, x1: -1.2, y0: 1.0, y1: 1.8 }, { x0: 0.7, x1: 1.7, y0: 1.0, y1: 1.8 }], back: [{ x0: -0.5, x1: 0.5, y0: 1.0, y1: 1.8 }] }, snow: 0.32 });
  K.push(0, 0, d / 2); windowAt(K, -1.7, 1.4, 0.94, 0.76); windowAt(K, 1.2, 1.4, 0.94, 0.76, { pane: 0.5 }); K.pop(); K.push(0, 0, -d / 2, Math.PI); windowAt(K, 0, 1.4, 0.94, 0.76); K.pop();
  for (let k = 0; k < 30; k++) K.beam('deck', [-w / 2 + (k + 0.5) * w / 30, -0.06, -d / 2], [-w / 2 + (k + 0.5) * w / 30, -0.06, d / 2], w / 30 * 0.95, 0.06, { tint: 0.65 + K.r(0, 0.25) });
  for (const s of [-1, 1]) K.beam('plank', [-w / 2, -0.17, s * (d / 2 - 0.2)], [w / 2 + 0.1, -0.17, s * (d / 2 - 0.2)], 0.2, 0.2, { tint: 0.5 });
  for (let k = 0; k < 5; k++) for (const s of [-1, 0, 1]) K.log('timber', [-w / 2 + 0.2 + k * (w - 0.4) / 4, -3.6, s * (d / 2 - 0.25)], [-w / 2 + 0.2 + k * (w - 0.4) / 4, -0.2, s * (d / 2 - 0.25)], 0.15, 0.13, { sides: 9, tint: 0.7 });
  // door leaves folded back against the gable, white cross-braces; hoist beam
  for (const s of [-1, 1]) { K.push(w / 2 + 0.05, 0, s * 1.5, Math.PI / 2); K.push(0, 0, 0, s * 0.3); for (let k = 0; k < 7; k++) K.beam('red', [-s * (0.1 + k * 0.2), 0.04, 0.04], [-s * (0.1 + k * 0.2), 2.38, 0.04], 0.19, 0.04, { up: [0, 0, 1], tint: 0.85 + K.r(0, 0.2) }); for (const y of [0.3, 2.05]) K.beam('white', [-s * 0.02, y, 0.07], [-s * 1.38, y, 0.07], 0.03, 0.12, {}); K.beam('white', [-s * 0.08, 0.36, 0.068], [-s * 1.32, 2.0, 0.068], 0.03, 0.11, {}); K.pop(); K.pop(); }
  K.beam('timber', [w / 2 - 0.3, 4.1, 0], [w / 2 + 0.95, 4.1, 0], 0.15, 0.18, {}); K.rope('rope', [w / 2 + 0.82, 4.0, 0], [w / 2 + 0.82, 2.75, 0], 0, 0.014); K.tube('iron', [[0, 0], [0.0, -0.1], [0.06, -0.17], [0.0, -0.23], [-0.06, -0.18]].map(p => new THREE.Vector3(w / 2 + 0.82 + p[0], 2.76 + p[1], 0)), 0.013, { sides: 6 });
  for (const s of [-1, 1]) K.beam('timber', [w / 2 - 0.6, -0.1, s * 0.75], [w / 2 + 5.2, -2.6, s * 0.75], 0.17, 0.17, { tint: 0.75 }); for (let k = 0; k < 11; k++) K.log('timber', [w / 2 - 0.2 + k * 0.5, -0.17 - k * 0.216, -1.05], [w / 2 - 0.2 + k * 0.5, -0.17 - k * 0.216, 1.05], 0.055, 0.05, { sides: 7, segs: 2, tint: 0.7 });
  // net and floats on the landward long wall (faces the pier)
  net(K, [[-0.6, 2.3, d / 2 + 0.1], [0.4, 2.35, d / 2 + 0.12]], 0, 1); net(K, [[2.05, 2.3, d / 2 + 0.12], [3.0, 2.34, d / 2 + 0.12], [4.1, 2.28, d / 2 + 0.12]], 1.75, 1);
  for (const [x, y, t] of [[-0.55, 1.5, [0.9, 0.35, 0.12]], [-0.25, 1.35, [0.9, 0.86, 0.8]], [0.05, 1.55, [0.95, 0.4, 0.14]], [0.3, 1.3, [0.92, 0.72, 0.2]]]) { K.push(x, y, d / 2 + 0.16); K.lathe('white', [[0.0005, -0.26], [0.03, -0.25], [0.1, -0.14], [0.125, 0], [0.11, 0.12], [0.04, 0.2], [0.02, 0.24], [0.0005, 0.24]], 0, 0, 0, { seg: 14, tint: t }); K.rope('rope', [0, 0.22, 0], [0, 2.32 - y, -0.03], 0, 0.009); K.pop(); }
  const lamp = K.world(w / 2 + 0.6, 2.1, -1.9); K.beam('iron', [w / 2, 2.85, -1.9], [w / 2 + 0.36, 2.85, -1.9], 0.02, 0.03, {}); lantern(K, w / 2 + 0.35, 2.84, -1.9, 1.1); K.pop();
  return { lamp };
}

export const PIER = { z0: 30, z1: 62, w: 3.4, y: 1.15, head: { x: 0, z: 65.8, w: 9, l: 7.6 } };
export function buildPier(K, ground) {
  const { z0, z1, y, w } = PIER, H = PIER.head, colliders = [], pile = (x, z, top, r = 0.17, collar = true) => { const g = ground(x, z); if (g > top - 0.2) return; K.log('timber', [x + K.r(0.06), Math.max(g - 0.6, -9), z + K.r(0.06)], [x, top, z], r * 1.12, r, { sides: 12, tint: 0.62 + K.r(0, 0.2), endMat: 'cut' }); if (collar && g < -0.2) { const p = [], c = r * 1.1; for (const [a, b] of [[0.0, 0.34], [0.03, 0.26], [0.055, 0.12], [0.12, 0.05], [0.16, 0.0], [0.13, -0.07], [0.0, -0.13]]) p.push([c + a, b]); p.reverse(); K.push(x, 0, z, K.r(3)); K.lathe('ice', p, 0, 0, 0, { seg: 12 }); K.pop(); } };
  // deck planks: heavy, uneven, worn pale down the middle
  for (let z = z0 - 0.4; z < z1;) { const pw = 0.19 + K.r(0, 0.075); if (K.R() > 0.012) K.beam('deck', [-w / 2 - K.r(0, 0.09), y - 0.045 + K.r(0.007), z + pw / 2], [w / 2 + K.r(0, 0.09), y - 0.045 + K.r(0.007), z + pw / 2], pw * 0.95, 0.085, { tint: [0.72, 0.75, 0.8][K.R() * 3 | 0] + K.r(0, 0.3), segs: 4, wob: 0.007, bevel: 0.014 }); z += pw; }
  for (let x = -H.w / 2; x < H.w / 2;) { const pw = 0.2 + K.r(0, 0.07); K.beam('deck', [x + pw / 2, y - 0.045 + K.r(0.006), H.z - H.l / 2 - K.r(0, 0.06)], [x + pw / 2, y - 0.045 + K.r(0.006), H.z + H.l / 2 + K.r(0, 0.09)], pw * 0.95, 0.085, { tint: 0.75 + K.r(0, 0.32), segs: 5, wob: 0.007, bevel: 0.014 }); x += pw; }
  for (const x of [-1.35, 0, 1.35]) K.log('timber', [x, y - 0.25, z0 - 0.2], [x, y - 0.25, z1], 0.15, 0.14, { segs: 14, sides: 9, tint: 0.7 }); for (const z of [-3.4, -1.1, 1.1, 3.4]) K.log('timber', [-H.w / 2 - 0.1, y - 0.25, H.z + z], [H.w / 2 + 0.1, y - 0.25, H.z + z], 0.15, 0.15, { segs: 6, sides: 9, tint: 0.7 });
  // pile bents, every other one standing proud as a bollard with a rope rail
  let i = 0, prev = [null, null]; for (let z = z0 + 0.8; z < z1 - 0.5; z += 3.0, i++) { for (const s of [0, 1]) { const x = (s ? 1 : -1) * (w / 2 + 0.16), tall = true, top = y + (tall ? 0.98 + K.r(0.06) : 0.05); pile(x, z, top); if (ground(x, z) > top - 0.2) continue; K.cap(x, top, z, 0.175, 0.13 + K.r(0, 0.07)); colliders.push({ x, z, r: 0.12 }); const c = [x, top - 0.16, z]; if (prev[s]) K.rope('rope', prev[s], c, 0.2 + K.r(0, 0.09), 0.021); for (let q = 0; q < 3; q++) K.lathe('rope', [[0.172, -0.02], [0.197, 0], [0.172, 0.02]], x, top - 0.2 + q * 0.04, z, { seg: 12 }); prev[s] = c; }
    K.log('timber', [-w / 2 - 0.5, y - 0.48, z], [w / 2 + 0.5, y - 0.48, z], 0.13, 0.13, { sides: 9, tint: 0.65 }); const g = ground(0, z); if (g < -1.6 && i % 2) { K.beam('timber', [-w / 2 - 0.1, y - 0.6, z + 0.18], [w / 2 + 0.1, Math.max(g + 0.4, -2.6), z + 0.18], 0.09, 0.15, { tint: 0.6 }); } }
  for (const x of [-H.w / 2 + 0.1, -1.5, 1.5, H.w / 2 - 0.1]) for (const z of [-H.l / 2 + 0.25, 0, H.l / 2 - 0.2]) { if (Math.abs(x) < 2 && z < 0) continue; const edge = z > 1 || Math.abs(x) > 2, bol = Math.abs(x) > 2, top = y + (bol ? 0.62 : -0.1); pile(x, H.z + z, top, bol ? 0.21 : 0.17, edge); if (bol) { K.cap(x, top, H.z + z, 0.21, 0.13); colliders.push({ x, z: H.z + z, r: 0.2 }); K.lathe('iron', [[0.215, 0], [0.228, 0.01], [0.228, 0.05], [0.215, 0.06]], x, top - 0.12, H.z + z, { seg: 14 }); for (let q = 0; q < 4; q++) K.lathe('rope', [[0.21, -0.022], [0.242, 0], [0.21, 0.022]], x, y + 0.16 + q * 0.043, H.z + z, { seg: 14 }); } }
  // kerb logs round the head
  K.log('timber', [-H.w / 2 + 0.35, y + 0.09, H.z + H.l / 2 - 0.05], [H.w / 2 - 0.35, y + 0.09, H.z + H.l / 2 - 0.05], 0.1, 0.09, { sides: 9, tint: 0.85 }); K.log('timber', [-H.w / 2 + 0.05, y + 0.09, H.z - H.l / 2 + 0.6], [-H.w / 2 + 0.05, y + 0.09, H.z - 0.4], 0.1, 0.09, { sides: 9, tint: 0.85 });
  // icicles under the edge, snow swept to both sides
  for (const s of [-1, 1]) { K.icicles([s * (w / 2 + 0.06), y - 0.09, 37], [s * (w / 2 + 0.06), y - 0.09, z1 - 0.3], 90, 0.34); K.snowAt(s * (w / 2 - 0.33), y - 0.01, (z0 + z1) / 2, 0.6, z1 - z0 - 0.8, 0.15, 0, { patch: 0.55, res: 0.15 }); } K.icicles([-H.w / 2, y - 0.09, H.z + H.l / 2 + 0.06], [H.w / 2, y - 0.09, H.z + H.l / 2 + 0.06], 40, 0.34);
  for (const [x, z, a, b, q] of [[-3.65, -0.6, 1.7, 3.4, 0.17], [-3.3, 1.5, 2.2, 2.6, 0.15], [3.85, -2.7, 1.3, 2.3, 0.15], [-0.6, 3.4, 3.4, 0.75, 0.08], [2.3, 3.45, 2.4, 0.6, 0.07], [-2.3, -3.3, 2.8, 0.9, 0.12]]) K.driftAt(x, y, H.z + z, a, b, q, 0, { sharp: 0.75 });
  // clutter at the end
  barrel(K, -3.75, y, H.z - 2.6, 1); barrel(K, -3.1, y, H.z - 3.0, 0.94); barrel(K, -3.85, y, H.z - 1.85, 0.9); colliders.push({ x: -3.6, z: H.z - 2.4, r: 0.75 });
  crate(K, -3.4, y, H.z + 1.6, 0.9, 0.36, 0.6, 1.4, { fill: (k, a, b, c) => { for (let q = 0; q < 26; q++) { const s = 0.05 + k.r(0, 0.05); k.push(k.r(a * 0.4), b * 0.72 + k.r(0.05), k.r(c * 0.38), k.r(3), k.r(1)); k.beam('ice', [0, 0, -s], [0, 0, s], s * 1.6, s * 1.4, { segs: 1, bevel: s * 0.3 }); k.pop(); } for (let q = 0; q < 5; q++) fishAt(k, -0.3 + q * 0.15, b * 0.84, k.r(0.06), k.r(0.5), 0.44); } });
  crate(K, -3.35, y, H.z + 0.5, 0.8, 0.4, 0.55, 1.7); colliders.push({ x: -3.4, z: H.z + 1.05, r: 0.8 }); K.coil('rope', 3.35, y, H.z + 2.6, 0.32, 0.026, 6);
  // derrick: mast, boom, tackle; small colour of red on the head
  { const x = -3.7, z = H.z + 3.0; K.log('timber', [x, y, z], [x, y + 3.6, z], 0.13, 0.1, { sides: 10 }); K.log('timber', [x, y + 0.9, z], [x + 1.0, y + 3.5, z + 1.7], 0.075, 0.055, { sides: 8 }); K.rope('rope', [x, y + 3.45, z], [x + 1.0, y + 3.45, z + 1.7], 0.04, 0.013); K.rope('rope', [x + 1.0, y + 3.4, z + 1.7], [x + 1.0, y + 3.0, z + 1.7], 0, 0.013); K.push(x + 1.0, y + 2.95, z + 1.7, 0.5); /* hauled up: at head height it hung across the angler's view */ K.lathe('wood', [[0.0005, -0.1], [0.06, -0.08], [0.075, 0], [0.06, 0.08], [0.0005, 0.1]], 0, 0, 0, { seg: 12 }); K.tube('iron', [[0, -0.09], [0.0, -0.19], [0.07, -0.27], [0.0, -0.34], [-0.07, -0.28]].map(p => new THREE.Vector3(p[0], p[1], 0)), 0.014, { sides: 6 }); K.pop(); K.cap(x, y + 3.6, z, 0.1, 0.1); K.lathe('red', [[0.132, 0], [0.138, 0.01], [0.13, 0.4], [0.122, 0.41]], x, y + 2.6, z, { seg: 12 }); K.lathe('iron', [[0.0005, 0], [0.2, 0], [0.2, 0.05], [0.14, 0.09], [0.0005, 0.09]], x, y, z, { seg: 14 }); colliders.push({ x, z, r: 0.2 }); }
  // lamp post at the boat side
  const lx = 4.15, lz = H.z + 3.2; K.log('timber', [lx, y - 0.5, lz], [lx, y + 2.5, lz], 0.085, 0.07, { sides: 9 }); K.beam('timber', [lx + 0.1, y + 2.36, lz], [lx - 0.62, y + 2.4, lz], 0.07, 0.08, {}); K.beam('timber', [lx, y + 2.0, lz], [lx - 0.36, y + 2.36, lz], 0.05, 0.05, {}); K.cap(lx, y + 2.5, lz, 0.08, 0.08); lantern(K, lx - 0.52, y + 2.36, lz, 1.25); colliders.push({ x: lx, z: lz, r: 0.12 });
  return { colliders, lamp: new THREE.Vector3(lx - 0.62, y + 1.6, lz) };
}
export function fishAt(K, x, y, z, ry, L, mat = 'fish') { K.push(x, y, z, ry); const pts = [], n = mat === 'x' ? 5 : 8; for (let k = 0; k <= n; k++) pts.push(new THREE.Vector3(Math.sin(k / n * 3) * 0.012, 0, (k / n - 0.5) * L)); const r = t => L * (0.012 + 0.105 * Math.pow(Math.sin(Math.min(1, t * 1.04 + 0.05) * Math.PI), 0.8) * (1 - t * 0.35)); K.tube(mat, pts, r, { sides: mat === 'x' ? 5 : 8, caps: mat, shade: (t, a) => 0.62 + 0.5 * smooth(0.6, -0.8, Math.sin(a)) }); K.raw(mat, { p: [0, 0, L * 0.45, 0.01, L * 0.0, L * 0.47, L * 0.11, 0.01, L * 0.62, -L * 0.11, 0.01, L * 0.62], n: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], u: [0, 0, 0.1, 0, 0.1, 0.1, 0, 0.1], i: [0, 2, 3, 0, 3, 2] }, 0.8); K.pop(); }

export function buildGate(K, gy) { // two jawbones of a whale set over the head of the pier
  for (const s of [-1, 1]) { const pts = [], n = 18; for (let k = 0; k <= n; k++) { const t = k / n; pts.push(new THREE.Vector3(s * (2.35 * Math.pow(Math.cos(t * Math.PI / 2 * 0.985), 0.62) * (1 + 0.1 * Math.sin(t * Math.PI)) - 0.02), gy - 0.5 + 5.1 * Math.pow(Math.sin(t * Math.PI / 2), 0.92), 30.1 + s * 0.05 * t)); }
    K.tube('bone', pts, t => 0.205 - 0.115 * t + 0.05 * Math.exp(-(((t - 0.05) / 0.09) ** 2)) + 0.022 * Math.sin(t * 9 + s), { sides: 13, bump: (a, t) => 1 + 0.16 * Math.cos(a * 2) + (noise2(Math.cos(a) * 2 + 5, t * 22 + s * 5) - 0.5) * 0.16, caps: 'bone', shade: (t, a) => 0.62 + 0.4 * smooth(0, 0.28, t) - 0.12 * noise2(a * 2, t * 30) });
    for (let k = 9; k < n - 1; k++) { const a = pts[k], b = pts[k + 1], q = new THREE.Vector3().subVectors(b, a), m = a.clone().add(b).multiplyScalar(0.5); if (Math.abs(q.y) > q.length() * 0.75) continue; K.push(m.x, m.y + 0.085, m.z, 0, 0, Math.atan2(q.y * -s, Math.abs(q.x))); K.drift(q.length() * 2.3, 0.2, 0.085, { sharp: 0.6, rings: 4, seg: 12 }); K.pop(); }
    K.driftAt(s * 2.45, gy, 30.1, 1.7, 1.6, 0.34, 0, { ground: heightAt }); }
  for (let q = 0; q < 6; q++) K.lathe('rope', [[0.1, -0.022], [0.128, 0], [0.1, 0.022]], 0, 0, 0, { seg: 4, tint: 0 });
  for (let q = 0; q < 5; q++) { const c = []; for (let k = 0; k <= 12; k++) { const a = k / 12 * 6.283; c.push(new THREE.Vector3(-0.16 + q * 0.08, gy + 4.6 + Math.sin(a) * 0.145, 30.1 + Math.cos(a) * 0.145)); } K.tube('rope', c, 0.022, { sides: 5 }); }
  K.rope('rope', [0, gy + 4.45, 30.1], [0, gy + 3.86, 30.1], 0, 0.012); lantern(K, 0, gy + 3.88, 30.1, 1.7); return new THREE.Vector3(0, gy + 2.75, 30.1);
}
export function buildRack(K, x, z, ry, ground, fishOut) { // hjell: poles on A-frames, cod hung in pairs by the tail
  const gy = ground(x, z), L = 5.2; K.push(x, gy, z, ry); for (const e of [-L / 2, 0, L / 2]) { for (const s of [-1, 1]) K.log('timber', [e, -0.4, s * 1.35], [e + K.r(0.04), 2.75, -s * 0.12], 0.06, 0.045, { sides: 8, tint: 0.9 }); K.log('timber', [e + 0.07, 1.35, -0.95], [e + 0.07, 1.35, 0.95], 0.04, 0.036, { sides: 7 }); }
  for (const [y, q] of [[2.5, 0], [2.2, -0.34], [2.2, 0.34], [1.62, -0.66], [1.62, 0.66]]) { K.log('timber', [-L / 2 - 0.3, y, q], [L / 2 + 0.3, y, q], 0.036, 0.03, { sides: 7, segs: 6 }); for (let e = 0; e < 5; e++) K.driftAt((e - 2) * L / 5 + K.r(0.12), y + 0.024, q, L / 5 * K.r(0.75, 1.2), 0.085, 0.05, 0, { sharp: 0.6, rings: 3, seg: 14 }); if (y < 2.4) for (let k = 0; k < 24; k++) { if (K.R() < 0.12) continue; for (const s of [-1, 1]) { const p = K.world(-L / 2 + 0.2 + k * (L - 0.4) / 23 + K.r(0.02), y + 0.03, q + s * 0.05); fishOut.push({ x: p.x, y: p.y, z: p.z, ry: ry + K.r(0.35), s: 0.85 + K.r(0, 0.3), t: s * 0.09 + K.r(0.04) }); } } }
  K.pop(); }
export function buildBeacon(K, gy, x, z) { // cairn light on the crown of the hill
  K.push(x, gy - 0.3, z); for (let y = 0, r = 0; y < 3.1; y += 0.24, r++) { const R0 = lerp(1.05, 0.62, y / 3.1), n = Math.round(R0 * 2 * Math.PI / 0.5); for (let k = 0; k < n; k++) { const a = (k + (r % 2) * 0.5) / n * 6.283; K.push(Math.cos(a) * (R0 - 0.16), y + 0.12, Math.sin(a) * (R0 - 0.16), -a); const l = R0 * 6.283 / n * 0.5; K.beam('stone', [K.r(0.03), K.r(0.015), -l * 0.97], [K.r(0.03), K.r(0.015), l * 0.97], 0.36, 0.235, { bevel: 0.05, segs: 2, wob: 0.025, tint: 0.5 + K.r(0, 0.45) }); K.pop(); if (K.R() < 0.4) { K.push(Math.cos(a) * (R0 - 0.01), y + 0.235, Math.sin(a) * (R0 - 0.01), -a); K.drift(0.17, 0.42, 0.05, { sharp: 0.6, rings: 4, seg: 12 }); K.pop(); } } }
  K.lathe('stone', [[0.7, 3.1], [0.74, 3.16], [0.7, 3.26], [0.0005, 3.27]], 0, 0, 0, { seg: 14 }); for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.5; K.beam('iron', [Math.cos(a) * 0.42, 3.2, Math.sin(a) * 0.42], [Math.cos(a) * 0.4, 4.0, Math.sin(a) * 0.4], 0.04, 0.04, {}); } K.lathe('iron', [[0.6, 3.98], [0.6, 4.02], [0.3, 4.26], [0.06, 4.36], [0.05, 4.5], [0.0005, 4.52]], 0, 0, 0, { seg: 16 }); K.lathe('lamp', [[0.16, 3.28], [0.24, 3.5], [0.24, 3.7], [0.14, 3.92]], 0, 0, 0, { seg: 14 }); K.lathe('snow', [[0.58, 4.03], [0.34, 4.29], [0.12, 4.42], [0.0005, 4.46]], 0, 0, 0, { seg: 14 }); const p = K.world(0, 3.6, 0); K.pop(); return p; }
export function buildIcefall(K, ground, F) { // frozen falls: one thick sheet draped over the two steps of the gully, fluted into columns
  const [[z0, y0], [z1, y1]] = F.lips, f = F.foot, path = new THREE.CatmullRomCurve3([[y0 + 0.5, z0 - 3.0], [y0 + 0.2, z0 - 1.6], [y0 + 0.12, z0 - 0.45], [y0 - 0.35, z0 + 0.12], [y0 - 2.4, z0 + 0.42], [y1 + 0.75, z0 + 0.72], [y1 + 0.2, z0 + 1.35], [y1 + 0.1, z1 - 0.4], [y1 - 0.35, z1 + 0.14], [y1 - 1.9, z1 + 0.42], [f + 0.6, z1 + 0.72], [f + 0.13, z1 + 1.5], [f + 0.04, z1 + 2.6], [f - 0.12, z1 + 3.5]].map(([y, z]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const nx = 104, ns = 104, L = path.getLength(), cols = []; for (let k = 0; k < 30; k++) cols.push([-1.1 + 2.2 * K.R(), 0.035 + 0.17 * K.R() ** 2, K.r(0, 9), 0.45 + K.r(0, 0.85)]);
  const pts = [], nor = []; for (let s = 0; s <= ns; s++) { const t = path.getTangentAt(s / ns); pts.push(path.getPointAt(s / ns)); nor.push([-t.z, t.y].map(v => -v)); }
  const P = (i, s) => { // i, s may be fractional neighbours
    const u = i / nx * 2 - 1, q = s / ns, p = pts[s], [ny, nz] = nor[s], wall = (1 - smooth(0.35, 0.85, ny)) * lerp(0.2, 1, smooth(0.1, 1.5, p.y - (p.z < z1 ? y1 : f))), foot = smooth(0.8, 0.95, q), hw = 1.75 + 0.35 * q + 0.7 * foot + 0.35 * (noise2(q * 9, u > 0 ? 3 : 8) - 0.5), x = u * hw;
    let c = 0; for (const [cx, r, sd, k] of cols) { const d = (u - cx - 0.05 * Math.sin(q * 7 + sd)) / (r * (0.75 + 0.5 * noise2(q * 6 + sd, sd))); if (d * d < 1) c = Math.max(c, k * Math.sqrt(1 - d * d) * (0.65 + 0.6 * noise2(q * 11 + sd, sd * 2))); }
    const edge = smooth(1.0, 0.72, Math.abs(u) + 0.12 * (noise2(q * 26, u > 0 ? 1 : 6) - 0.5)), lump = noise2(x * 1.3 + 4, q * 17), fine = noise2(x * 7, q * 60) - 0.5;
    const th = edge * (0.1 + c * (0.08 + 0.5 * wall) + 0.34 * lump * (0.4 + 0.6 * wall) + fine * 0.05) - 0.3 * (1 - edge);
    let y = p.y + ny * th, z = p.z + nz * th; if (wall < 0.4) y = Math.max(y, lerp(-99, ground(F.x + x, z) + 0.05 * edge - 0.12 * (1 - edge), 1)); return [F.x + x, y, z, c * wall, wall, edge, lump]; };
  const V = []; for (let s = 0; s <= ns; s++) for (let i = 0; i <= nx; i++) V.push(P(i, s));
  const d = { p: [], n: [], u: [], c: [], i: [] }, C = [], at = (i, s) => V[clamp(s, 0, ns) * (nx + 1) + clamp(i, 0, nx)];
  for (let s = 0; s <= ns; s++) for (let i = 0; i <= nx; i++) { const v = at(i, s), a = at(i - 1, s), b = at(i + 1, s), e = at(i, s - 1), g = at(i, s + 1), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = g[0] - e[0], wy = g[1] - e[1], wz = g[2] - e[2]; let X = wy * uz - wz * uy, Y = wz * ux - wx * uz, Z = wx * uy - wy * ux; const q = Math.hypot(X, Y, Z) || 1, m = Y < 0 && Z < 0 ? -1 : 1; d.p.push(v[0], v[1], v[2]); d.n.push(X / q * m, Y / q * m, Z / q * m); d.u.push(v[0] * 0.8, s / ns * L * 0.4);
    const k = clamp(v[3] * 1.1 + 0.12), fr = clamp(smooth(0.45, 0.8, Y / q) * 0.9 + smooth(0.5, 0.85, v[6]) * 0.5); C.push(lerp(lerp(0.4, 0.84, k), 0.97, fr), lerp(lerp(0.62, 0.94, k), 0.98, fr), lerp(lerp(0.72, 0.98, k), 1, fr)); }
  for (let s = 0; s < ns; s++) for (let i = 0; i < nx; i++) { const o = s * (nx + 1) + i, e = o + nx + 1; d.i.push(o, e, o + 1, o + 1, e, e + 1); }
  K.raw('icefall', d); const b = K.buckets.get('icefall'), base = b.c.length - C.length; for (let k = 0; k < C.length; k++) b.c[base + k] = C[k];
  const rowAt = z => { let s = 0; while (s < ns && !(pts[s].z > z && nor[s][0] < 0.45)) s++; return s; }; // where each step turns over
  for (const [z, n, len] of [[z0 - 0.4, 34, 1.7], [z1 - 0.4, 30, 1.25]]) { const s = rowAt(z); for (let k = 0; k < n; k++) { const v = at(Math.round((0.09 + 0.82 * K.R()) * nx), s + (K.R() * 5 | 0)), q = [v[0], v[1] + 0.05, v[2] + 0.02]; K.icicles(q, q, 1, len * (0.4 + K.R()), 0.045 + K.r(0, 0.03), 'icefall'); } }
  for (const s of [-1, 1]) K.driftAt(F.x + s * 2.3, f, z1 + 2.5, 2.6, 2.4, 0.36, 0.3 * s, { ground, rise: 0.25, rings: 9, seg: 44 }); }
