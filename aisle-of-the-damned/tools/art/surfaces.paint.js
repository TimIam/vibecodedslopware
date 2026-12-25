// How every surface tile is painted. One recipe per name in js/surface-list.js; the brushes are in surfaces.kit.js.
// Heights are 0..1 of `depth` metres. A recipe paints shape first (H), then colour that belongs to the shape (V, W,
// G), then a few accents. finish() adds what a painter adds by habit: worn light edges, dirt in the hollows, a little
// light from above, and flattens stray grain into brush planes.
import { Tile, blur, planes, clamp, mix, ss, hash, rng } from './surfaces.kit.js';
import { SURFACES, GROUND } from '../../js/surface-list.js';
import { groundRecipes } from './surfaces.ground.js';

const S = 1024;
const rint = (r, a, b) => a + Math.floor(r() * (b - a + 1));
// signed distance inside a rounded rectangle, metres (positive inside)
const rrect = (x, y, hw, hh, rad) => { const qx = Math.abs(x) - hw + rad, qy = Math.abs(y) - hh + rad; return rad - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0); };
// split a course into lengths between a and b that add up to the whole
function lengths(r, total, a, b) { const out = []; let left = total; while (left > b * 1.45) { const w = a + r() * (b - a); out.push(w); left -= w; } if (left > b) out.push(left / 2, left / 2); else out.push(left); return out; }
// every pixel's course and block: calls fn(i, x, y, lx, ly, hw, hh, id row..) with coordinates from the block's middle
function courses(t, h, a, b, seed, fn, vary = 0) {
  const n = Math.round(t.sy / h), r = rng(seed), rows = [];
  let y = 0; const hs = Array.from({ length: n }, () => 1 + (r() - 0.5) * vary), sum = hs.reduce((p, q) => p + q, 0);
  for (let j = 0; j < n; j++) { const hh = hs[j] / sum * t.sy, ws = lengths(r, t.sx, a, b), off = r() * t.sx; let x = off; rows.push({ y0: y, y1: y + hh, list: ws.map((w, k) => { const c = { x0: x, w, id: j * 64 + k }; x += w; return c; }) }); y += hh; }
  let row = 0;
  t.each((x, y2, i) => {
    if (i % S === 0) while (row < n - 1 && y2 >= rows[row].y1) row++;
    const R = rows[row]; let c = R.list[0], lx = 0;
    for (const q of R.list) { lx = x - q.x0; lx -= Math.floor(lx / t.sx) * t.sx; if (lx < q.w) { c = q; break; } }
    fn(i, x, y2, lx - c.w / 2, y2 - (R.y0 + R.y1) / 2, c.w / 2, (R.y1 - R.y0) / 2, c.id, row);
  });
}
const h3 = (id, s) => hash(id, 77, s);

// ---------------------------------------------------------------- recipes: { depth, paint(t), and finish options }
const P = {};

// dressed blocks in courses: chisel planes, broken corners, sandy joints
P.stone_block = { depth: 0.05, edge: 0.9, cav: 1.5, r: 0.035, top: 0.35, k: 5, paint(t) {
  const c = {};
  courses(t, 0.4, 0.42, 0.85, 11, (i, x, y, lx, ly, hw, hh, id) => {
    const wob = t.fbm(x, y, 0.16, 0.16, 1) * 0.012 + t.n(x, y, 0.05, 0.05, 2) * 0.004, e = rrect(lx, ly, hw - 0.012, hh - 0.012, 0.035 + h3(id, 9) * 0.03) + wob;
    t.cell(x, y, 0.17, 0.13, 0.95, 4, c);
    const chip = ss(0.62, 0.95, t.n(x, y, 0.13, 0.13, 8)) * ss(0.07, 0.0, e) * 0.5;                                      // corners knocked off
    const f = ss(0.0, 0.028, e - chip * 0.06), facet = (c.id - 0.5) * 0.16 + (c.cx * (c.id2 - 0.5) + c.cy * (c.id3 - 0.5)) * 1.6;
    const face = 0.7 + (h3(id, 1) - 0.5) * 0.22 + facet * 0.6 + (lx * (h3(id, 2) - 0.5) + ly * (h3(id, 3) - 0.5)) * 0.45 - chip * 0.4;
    t.H[i] = f * face + (1 - f) * (0.1 + 0.05 * t.n(x, y, 0.03, 0.03, 5));
    t.V[i] = f * ((h3(id, 4) - 0.5) * 0.62 + facet * 0.9 + t.fbm(x, y, 0.3, 0.3, 6) * 0.2 - ss(0.0, 1, (ly / hh + 0.55)) * 0.16) + (1 - f) * -0.75;
    t.W[i] = f * ((h3(id, 5) - 0.45) * 0.17 + t.fbm(x, y, 0.5, 0.5, 9) * 0.07) + (1 - f) * 0.12;
    t.G[i] = f * (h3(id, 6) - 0.5) * 0.04;
    t.R[i] = mix(0.97, 0.82 + (h3(id, 7) - 0.5) * 0.12, f);
    t.M[i] = ss(0.62, 1.0, t.fbm(x, y, 0.42, 0.42, 12) * 0.8 + (1 - f) * 0.75 + ss(-0.4, 1, -ly / hh) * 0.12) * 0.75;   // moss creeping out of the joints
  });
  t.scatter(240, (x, y, r) => t.dab(x, y, 0.05 + r() * 0.09, 0.012 + r() * 0.014, -0.9 + (r() - 0.5) * 0.7, { h: -0.05, v: r() < 0.5 ? 0.16 : -0.18 }, 0, 0.3));      // chisel marks
  t.scatter(7, (x, y, r) => t.crack(x, y, r() * 6.3, 0.18 + r() * 0.25, 0.004, { dark: 1.1, cut: 0.25 }));
} };

// field stone of every size bedded in mortar
P.stone_rubble = { depth: 0.07, edge: 0.7, cav: 1.5, r: 0.05, top: 0.4, k: 5, paint(t) {
  const a = {}, b = {}, c = {};
  t.each((x, y, i) => {
    const wx = x + t.fbm(x, y, 0.3, 0.3, 1) * 0.045, wy = y + t.fbm(x, y, 0.3, 0.3, 2) * 0.045;
    t.cell(wx, wy, 0.42, 0.3, 0.9, 3, a); t.cell(wx, wy, 0.27, 0.2, 0.8, 4, b);
    const small = a.id3 < 0.2, e = small ? Math.min(a.e, b.e) : a.e, q = small ? b : a, id = Math.floor(q.id * 1e6);
    t.cell(x, y, 0.15, 0.12, 0.95, 5, c);
    const rag = t.n(x, y, 0.06, 0.06, 6) * 0.006, f = ss(0.012, 0.045, e + rag), dome = ss(0, small ? 0.08 : 0.14, e), facet = (c.id - 0.5) * 0.14 + c.cy * (c.id2 - 0.5) * 1.3;
    t.H[i] = f * (0.38 + dome * 0.34 + h3(id, 1) * 0.2 + facet) + (1 - f) * (0.12 + 0.05 * t.n(x, y, 0.035, 0.035, 7));
    t.V[i] = f * ((h3(id, 2) - 0.5) * 0.95 + facet * 1.3 + t.fbm(x, y, 0.2, 0.2, 8) * 0.2) + (1 - f) * -0.45;
    t.W[i] = f * ((h3(id, 3) - 0.45) * 0.26) + (1 - f) * 0.1; t.G[i] = f * (h3(id, 4) - 0.5) * 0.06;
    t.R[i] = mix(0.98, 0.84, f); t.M[i] = ss(0.55, 0.95, t.fbm(x, y, 0.5, 0.5, 12) + (1 - f) * 0.55) * 0.8;
  });
  t.scatter(5, (x, y, r) => t.crack(x, y, r() * 6.3, 0.2, 0.004, { dark: 1 }));
} };

// one worked face: long soft planes, a few tool strokes, pits
P.stone_smooth = { depth: 0.022, edge: 0.7, cav: 1.1, r: 0.04, top: 0.25, k: 6, paint(t) {
  const c = {}, d = {};
  t.each((x, y, i) => {
    const wx = x + t.fbm(x, y, 0.5, 0.5, 1) * 0.1, wy = y + t.fbm(x, y, 0.5, 0.5, 2) * 0.1;
    t.cell(wx, wy, 0.55, 0.38, 0.95, 3, c); t.cell(wx, wy, 0.2, 0.14, 0.95, 4, d);
    const plane = (c.id - 0.5) * 0.5 + (c.cx * (c.id2 - 0.5) + c.cy * (c.id3 - 0.5)) * 0.9, small = (d.id - 0.5) * 0.3 + d.cy * (d.id2 - 0.5) * 1.2, big = t.fbm(x, y, 0.8, 0.8, 5);
    t.H[i] = 0.55 + plane * 0.35 + small * 0.4;
    t.V[i] = plane * 0.36 + small * 0.4 + big * 0.26; t.W[i] = t.fbm(x, y, 0.7, 0.7, 6) * 0.11 + (c.id2 - 0.5) * 0.06; t.G[i] = t.n(x, y, 0.9, 0.9, 7) * 0.02;
    t.R[i] = 0.78 + small * 0.2 + big * 0.06; t.M[i] = 0;
  });
  t.scatter(150, (x, y, r) => t.dab(x, y, 0.1 + r() * 0.16, 0.014 + r() * 0.02, -0.7 + (r() - 0.5) * 0.5, { h: -0.07, v: r() < 0.55 ? 0.13 : -0.14 }, 0.008, 0.4));
  t.scatter(110, (x, y, r) => { const q = 0.006 + r() * 0.012; t.dab(x, y, q * 2.4, q * 1.6, r() * 3, { h: -0.4, v: -0.5 }, 0, 0); });
  t.scatter(8, (x, y, r) => t.crack(x, y, r() * 6.3, 0.25 + r() * 0.5, 0.005, { dark: 1.2, cut: 0.4 }));
} };

// river cobbles, set by hand
P.cobble = { depth: 0.05, edge: 0.5, cav: 1.5, r: 0.03, top: 0.35, k: 4, paint(t) {
  const a = {}, c = {};
  t.each((x, y, i) => {
    const wx = x + t.n(x, y, 0.25, 0.25, 1) * 0.02, wy = y + t.n(x, y, 0.25, 0.25, 2) * 0.02;
    t.cell(wx, wy, 0.24, 0.2, 0.62, 103, a); t.cell(x, y, 0.09, 0.08, 0.95, 4, c);
    const id = Math.floor(a.id * 1e6), f = ss(0.008, 0.026, a.e + t.n(x, y, 0.05, 0.05, 5) * 0.004), dome = 1 - Math.pow(1 - clamp(a.e / 0.09), 2.4), facet = (c.id - 0.5) * 0.09;
    t.H[i] = f * (0.25 + dome * 0.5 + h3(id, 1) * 0.2 + facet) + (1 - f) * 0.08;
    t.V[i] = f * ((h3(id, 2) - 0.5) * 0.8 + facet * 1.6 + dome * 0.12) + (1 - f) * -1.0; t.W[i] = f * (h3(id, 3) - 0.45) * 0.24 + (1 - f) * 0.1; t.G[i] = f * (h3(id, 4) - 0.5) * 0.05 + (1 - f) * 0.05;
    t.R[i] = mix(0.98, 0.7 + h3(id, 5) * 0.14, f);
  });
  t.scatter(9, (x, y, r) => t.crack(x, y, r() * 6.3, 0.13, 0.004, { dark: 1, wander: 0.4 }));
} };

// hand-made brick, no two alike, struck joints
P.brick = { depth: 0.025, edge: 0.8, cav: 1.3, r: 0.02, top: 0.35, k: 3, paint(t) {
  const c = {};
  courses(t, 0.15, 0.28, 0.4, 5, (i, x, y, lx, ly, hw, hh, id) => {
    const e = rrect(lx + t.n(x, y, 0.4, 0.05, 1) * 0.004, ly + (h3(id, 8) - 0.5) * lx * 0.05, hw - 0.009, hh - 0.009, 0.014) + t.fbm(x, y, 0.07, 0.07, 2) * 0.007;
    t.cell(x, y, 0.09, 0.06, 0.95, 4, c);
    const miss = h3(id, 6) > 0.955 ? 0.5 : 0, f = ss(0, 0.013, e), burnt = h3(id, 5) > 0.87 ? 1 : 0, facet = (c.id - 0.5) * 0.14;
    t.H[i] = f * (0.74 + (h3(id, 1) - 0.5) * 0.3 + facet - miss + lx * (h3(id, 2) - 0.5) * 0.7) + (1 - f) * (0.22 + 0.06 * t.n(x, y, 0.03, 0.03, 5));
    t.V[i] = f * ((h3(id, 3) - 0.5) * 0.66 + facet * 1.3 - burnt * 0.6 + t.fbm(x, y, 0.12, 0.12, 6) * 0.18) + (1 - f) * 0.18; t.W[i] = f * ((h3(id, 4) - 0.4) * 0.22 - burnt * 0.22 + 0.05) + (1 - f) * -0.3; t.G[i] = f * (h3(id, 7) - 0.55) * 0.05 + (1 - f) * 0.05;
    t.R[i] = mix(0.98, 0.88 - burnt * 0.2, f);
  });
  t.scatter(260, (x, y, r) => t.dab(x, y, 0.03 + r() * 0.05, 0.01, (r() - 0.5) * 0.8, { h: -0.08, v: r() < 0.5 ? 0.2 : -0.24 }, 0, 0.3));
} };

// lime plaster: sweeps of the trowel, damp clouds, a hairline or two
P.plaster = { depth: 0.016, edge: 0.55, cav: 0.9, r: 0.05, top: 0.25, k: 7, paint(t) {
  t.each((x, y, i) => {
    const a = t.fbm(x, y, 0.9, 0.7, 1), b = t.fbm(x + a * 0.1, y, 0.34, 0.24, 2), patch = ss(0.18, 0.24, t.fbm(x, y, 0.8, 0.6, 5, 4));     // a second coat, thicker, with an edge
    t.H[i] = 0.45 + b * 0.18 + patch * 0.22 + t.n(x, y, 0.05, 0.04, 3) * 0.03;
    t.V[i] = a * 0.18 + b * 0.12 + patch * 0.09; t.W[i] = t.fbm(x, y, 1.1, 1.1, 4) * 0.09 - patch * 0.02; t.G[i] = t.n(x, y, 1.2, 1.2, 6) * 0.015; t.R[i] = 0.92 - patch * 0.05;
  });
  t.scatter(230, (x, y, r) => { const a = (r() - 0.5) * 2.2; t.dab(x, y, 0.35 + r() * 0.45, 0.07 + r() * 0.09, a, { h: (r() - 0.45) * 0.2, v: (r() - 0.5) * 0.2, w: (r() - 0.5) * 0.04 }, (r() - 0.5) * 0.14, 0.7); });
  t.scatter(60, (x, y, r) => { const q = 0.008 + r() * 0.016; t.dab(x, y, q * 2, q * 1.5, r() * 3, { h: -0.35, v: -0.3 }, 0, 0); });
  t.scatter(6, (x, y, r) => t.crack(x, y, 1.57 + (r() - 0.5) * 2, 0.4 + r() * 0.6, 0.004, { dark: 1, cut: 0.35, wander: 1.1 }));
} };

// grain that runs along x, flowing round knots. base: offset of the grain field
function grain(t, x, y, s, knots, fx = 0.9, fy = 0.018) {
  let yy = y + t.fbm(x, y, 1.0, 0.25, s) * 0.03, k = 0;
  for (const q of knots) { let dx = x - q.x, dy = y - q.y; dx -= Math.round(dx / t.sx) * t.sx; dy -= Math.round(dy / t.sy) * t.sy; const d = Math.hypot(dx / 2.4, dy) / q.r; if (d < 5) { yy += Math.sign(dy || 1) * q.r * 0.9 * Math.exp(-d * d * 0.35); if (d < 1.15) k = Math.max(k, ss(1.15, 0.75, d)); } }
  const rings = t.n(x, yy, fx, fy, s + 3) * 0.6 + t.n(x, yy, fx * 0.6, fy * 2.6, s + 4) * 0.6;
  return [rings, k];
}
// a hewn beam: adze scallops, deep checks, knots
P.timber = { depth: 0.022, edge: 0.7, cav: 1.3, r: 0.025, top: 0.3, k: 3, paint(t) {
  const c = {}, kn = Array.from({ length: 6 }, () => ({ x: t.r() * t.sx, y: t.r() * t.sy, r: 0.022 + t.r() * 0.02 }));
  t.each((x, y, i) => {
    const [g, k] = grain(t, x, y, 1, kn, 0.9, 0.03); t.cell(x + t.n(x, y, 0.4, 0.4, 9) * 0.06, y, 0.24, 0.12, 0.9, 6, c, 1.6);
    const scoop = 0.5 - Math.min(1, c.d / 0.13) * 0.5, big = t.fbm(x, y, 0.9, 0.2, 7);
    t.H[i] = 0.55 - scoop * 0.26 + g * 0.13 - k * 0.16 + (c.id - 0.5) * 0.12;
    t.V[i] = g * 0.36 + big * 0.24 + (c.id - 0.5) * 0.22 - k * 0.5 - scoop * 0.12; t.W[i] = g * 0.05 + t.fbm(x, y, 0.8, 0.3, 8) * 0.08 + k * 0.08; t.R[i] = 0.8 - g * 0.06;
  });
  t.scatter(24, (x, y, r, q) => t.crack((q % 4 + r()) * t.sx / 4, (Math.floor(q / 4) + r()) * t.sy / 6, (r() - 0.5) * 0.1 + (r() < 0.5 ? Math.PI : 0), 0.2 + r() * 0.5, 0.004 + r() * 0.004, { dark: 1.3, cut: 0.8, wander: 0.14, fork: 0 }));
  t.scatter(150, (x, y, r) => t.dab(x, y, 0.12 + r() * 0.3, 0.008 + r() * 0.012, (r() - 0.5) * 0.1, { v: r() < 0.5 ? 0.26 : -0.26, h: 0.03 }, 0, 0.5));
} };
// sawn boards, nailed, each its own tone; joints dark
P.planks = { depth: 0.02, edge: 0.75, cav: 1.3, r: 0.02, top: 0.35, k: 3, paint(t) {
  const kn = Array.from({ length: 9 }, () => ({ x: t.r() * t.sx, y: t.r() * t.sy, r: 0.012 + t.r() * 0.014 })), nails = [];
  courses(t, 0.2, 0.9, 1.7, 8, (i, x, y, lx, ly, hw, hh, id) => {
    const [g, k] = grain(t, x + h3(id, 1) * 5, y + h3(id, 2) * 3, 1, kn, 1.0, 0.02), e = rrect(lx, ly + t.n(x, 0.1, 0.5, 1, 4) * 0.003, hw - 0.004, hh - 0.005, 0.008) + t.n(x, y, 0.09, 0.05, 5) * 0.0025;
    const f = ss(0, 0.011, e), end = ss(0.1, 0, hw - Math.abs(lx)), cup = 1 - (ly / hh) ** 2, worn = t.fbm(x, y, 0.6, 0.12, 7);
    t.H[i] = f * (0.66 + (h3(id, 3) - 0.5) * 0.3 + g * 0.09 + cup * 0.06 - k * 0.12) + (1 - f) * 0.05;
    t.V[i] = f * ((h3(id, 4) - 0.5) * 0.6 + g * 0.3 + worn * 0.22 - k * 0.7 - end * 0.18) + (1 - f) * -1.5; t.W[i] = f * ((h3(id, 5) - 0.5) * 0.14 + g * 0.04 + worn * 0.05); t.G[i] = f * (h3(id, 6) - 0.5) * 0.035; t.R[i] = 0.82 - f * h3(id, 7) * 0.1;
    if (hw - Math.abs(lx) > 0.045 && hw - Math.abs(lx) < 0.047 && Math.abs(Math.abs(ly) - hh * 0.5) < 0.001) nails.push([x, y]);
  });
  const seen = []; for (const [x, y] of nails) { if (seen.some(q => Math.hypot(q[0] - x, q[1] - y) < 0.03)) continue; seen.push([x, y]); t.dab(x, y + 0.008, 0.026, 0.02, 0, { v: -0.8, h: -0.1 }, 0, 0); t.stamp(x, y, 0.009, 0.009, 0, (lx, ly, o) => { const d = Math.hypot(lx, ly) / 0.009; if (d > 1) return null; o.v = -0.5 + (ly < 0 ? 0.5 : -0.2); o.w = -0.15; o.r = 0.5; return 0.98 - d * d * 0.1; }); }
  t.scatter(20, (x, y, r) => t.crack(x, y, r() < 0.5 ? 0 : Math.PI, 0.1 + r() * 0.3, 0.004, { dark: 1.1, cut: 0.5, wander: 0.08, fork: 0 }));
} };

// old bark: long plates with deep furrows, running up the trunk
P.bark = { depth: 0.05, edge: 0.75, cav: 1.5, r: 0.03, top: 0.3, k: 4, paint(t) {
  const a = {}, c = {};
  t.each((x, y, i) => {
    const wx = x + t.fbm(x, y, 0.24, 0.6, 1) * 0.05 + t.n(x, y, 0.06, 0.12, 8) * 0.006, wy = y + t.fbm(x, y, 0.3, 0.4, 2) * 0.12;
    t.cell(wx, wy, 0.1, 0.45, 0.95, 3, a, 0.2); t.cell(wx, wy, 0.05, 0.11, 0.95, 4, c, 0.6);
    const id = Math.floor(a.id * 1e6), f = ss(0.0, 0.026, a.e), crown = ss(0, 0.045, a.e), fib = t.n(wx, wy, 0.02, 0.3, 6), tear = ss(0.55, 0.75, t.n(wx, wy, 0.14, 0.09, 7)) * f;                         // plates torn across
    t.H[i] = 0.06 + f * 0.36 + crown * 0.3 + (h3(id, 4) - 0.5) * 0.2 * f + (c.id - 0.5) * 0.16 * f + fib * 0.06 - tear * 0.22;
    t.V[i] = -0.75 + f * 0.5 + crown * 0.42 + (h3(id, 1) - 0.5) * 0.5 * f + (c.id - 0.5) * 0.3 * f + fib * 0.18 - tear * 0.35; t.W[i] = (1 - f) * 0.16 + (h3(id, 2) - 0.5) * 0.14 + tear * 0.1; t.G[i] = (h3(id, 3) - 0.5) * 0.04; t.R[i] = 0.95 - f * 0.1;
    t.M[i] = ss(0.35, 0.8, t.fbm(x, y, 0.45, 0.6, 9)) * f * 0.5;
  });
  t.scatter(140, (x, y, r) => t.dab(x, y, 0.06 + r() * 0.14, 0.009, 1.57 + (r() - 0.5) * 0.25, { v: r() < 0.6 ? 0.35 : -0.3, h: 0.05 }, 0.004, 0.3));
} };

// one leaf shape for leaf / moss clover
const leafZ = (lx, ly, L, w) => { const u = (ly + L) / (2 * L), half = w * Math.pow(Math.sin(Math.PI * clamp(Math.pow(u, 0.75))), 0.8); return half > 0 ? Math.abs(lx) / half : 9; };
P.leaf = { depth: 0.06, edge: 0.5, cav: 1.3, r: 0.035, top: 0.45, k: 2, paint(t) {
  t.each((x, y, i) => { t.H[i] = 0.02; t.V[i] = -1.7; t.R[i] = 0.95; t.W[i] = -0.12; });
  for (let lay = 0; lay < 3; lay++) t.scatter([420, 340, 210][lay], (x, y, r) => {
    const L = 0.05 + r() * 0.035, w = L * (0.52 + r() * 0.2), ang = (r() - 0.5) * 2.6, z0 = 0.1 + lay * 0.24 + r() * 0.16, v0 = -0.62 + lay * 0.38 + (r() - 0.5) * 0.5, wm = (r() - 0.45) * 0.24, gr = (r() - 0.5) * 0.08, tilt = (r() - 0.5) * 0.12;
    t.stamp(x, y, w * 1.05, L, ang, (lx, ly, o) => {
      const d = leafZ(lx, ly, L, w); if (d > 1) return null;
      const mid = Math.abs(lx) < 0.0035 ? 1 : 0, vein = Math.abs(((ly + Math.abs(lx) * 0.9) / 0.018 + 100) % 1 - 0.5) < 0.13 ? 1 : 0, side = lx > 0 ? 0.1 : -0.08;
      o.v = v0 + side + (1 - d) * 0.05 + (d > 0.84 ? 0.2 : 0) + mid * 0.3 + vein * 0.1 + (ly / L) * 0.22; o.w = wm + (ly / L) * 0.05; o.g = gr; o.r = 0.62 + d * 0.1;
      return z0 + (1 - d) * 0.05 - mid * 0.03 + (ly / L) * 0.07 + lx / w * tilt;
    });
  });
} };
// moss: fat cushions of tiny stars
P.moss = { depth: 0.06, edge: 0.5, cav: 1.5, r: 0.05, top: 0.45, k: 2, paint(t) {
  t.each((x, y, i) => { t.V[i] = -1.1; t.R[i] = 0.98; t.W[i] = -0.05; });
  const c = {}, b = {};
  t.scatter(420, (x, y, r, q) => {                                                            // cushions, big ones first, sunk into each other
    const R = 0.035 + Math.pow(r(), 1.6) * 0.1, sq = 0.75 + r() * 0.25, id = q * 31, z0 = r() * 0.22, v0 = (r() - 0.5) * 0.5, wm = (r() - 0.45) * 0.2;
    t.stamp(x, y, R * 1.15, R * 1.15, r() * 3, (lx, ly, o) => {
      const an = Math.atan2(ly, lx), wob = 1 + 0.07 * Math.sin(an * 3 + id) + 0.05 * Math.sin(an * 7 + id * 2), d = Math.hypot(lx, ly / sq) / (R * wob); if (d > 1) return null;
      const dome = Math.sqrt(1 - d * d * 0.95); o.v = v0 - 0.55 + dome * 0.75; o.w = wm + dome * 0.06; o.r = 0.97; return z0 + dome * (0.25 + R * 4);
    });
  });
  t.each((x, y, i) => { t.cell(x, y, 0.016, 0.015, 0.95, 5, c); t.cell(x, y, 0.045, 0.04, 0.95, 6, b); const tip = 1 - clamp(c.d / 0.0095); t.H[i] += tip * 0.07 + (b.id - 0.5) * 0.05; t.V[i] += (tip - 0.4) * 0.42 + (b.id - 0.5) * 0.3 + t.fbm(x, y, 0.45, 0.45, 7) * 0.22; t.W[i] += tip * 0.05 + (b.id2 - 0.5) * 0.08; });
  t.scatter(70, (x, y, r) => t.dab(x, y, 0.05 + r() * 0.03, 0.006, -1.57 + (r() - 0.5) * 1.2, { v: 0.5, w: 0.16, h: 0.1 }, 0.006, 0));
} };

// thatch: three thick courses of straw, each with a combed, ragged hem that throws a shadow on the one below
P.thatch = { depth: 0.09, edge: 0.5, cav: 1.5, r: 0.04, top: 0.35, k: 2, paint(t) {
  t.each((x, y, i) => { t.H[i] = 0; t.V[i] = -1.6; t.R[i] = 0.97; t.W[i] = 0.1; });
  const rows = 3, rh = t.sy / rows;
  for (let j = 0; j < rows; j++) for (let q = 0; q < 1900; q++) {
    const r = t.r, x = r() * t.sx, u = Math.pow(r(), 0.8), hem = t.n(x, 0.3 + j, 0.3, 9, 3 + j) * 0.05, y1 = (j + 1) * rh + hem - (1 - u) * rh * 0.95 + (r() - 0.5) * 0.04, L = 0.09 + r() * 0.13, w = 0.0045 + r() * 0.005, ang = (r() - 0.5) * 0.22 + t.n(x, 0.5 + j, 0.45, 9, 9) * 0.2;
    const clump = t.n(x, j + 0.5, 0.11, 9, 11), v0 = clump * 0.42 + (r() - 0.5) * 0.7, wm = (r() - 0.5) * 0.16, dark = r() < 0.08 ? -0.6 : 0, z0 = 0.18 + u * 0.55 + clump * 0.07 + r() * 0.1;
    t.stamp(x, y1 - L, w, L, ang, (lx, ly, o) => { const d = Math.abs(lx) / w; o.v = v0 + dark + (1 - d) * 0.2 - 0.12 + ss(-0.4, 1, ly / L) * 0.25 - (1 - u) * 0.5; o.w = wm + u * 0.05; o.r = 0.9; return z0 + (1 - d * d) * 0.05 + ly / L * 0.03; });
  }
  for (let j = 0; j < rows; j++) for (let s = 0; s < 2; s++) for (let x = 0; x < t.sx; x += 0.1) { const y = j * rh + 0.2 + s * 0.1 + t.n(x, 1, 0.3, 9, 5) * 0.012; t.dab(x + 0.05, y, 0.125, 0.014, (s ? 1 : -1) * 0.12 * (Math.round(x * 10) % 2 ? 1 : -1), { h: 0.14, v: 0.3, w: 0.06 }, 0.004, 0.2); t.dab(x + 0.05, y + 0.014, 0.12, 0.014, 0, { v: -0.45 }, 0, 0); }   // the hazel rods that peg each course
} };

// overlapping rows. shape(id) -> { hw, foot: fn(lx) metres the lower edge is raised }, paint per pixel
function shingles(t, { rh, wMin, wMax, thick, seed, over = 1.35, gap = 0.006, tilt = 0.05, face, foot }) {
  const rows = Math.round(t.sy / rh);
  for (let j = 0; j < rows; j++) {
    const r = rng(seed + j * 7), ws = lengths(r, t.sx, wMin, wMax); let x = r() * t.sx;
    for (let k = 0; k < ws.length; k++) {
      const w = ws[k], id = seed * 1000 + j * 50 + k, hw = w / 2 - gap / 2, L = rh * over / 2, drop = (h3(id, 1) - 0.5) * rh * 0.14, cx = x + w / 2, cy = (j + 1) * rh - L + drop, ang = (h3(id, 2) - 0.5) * tilt, lift = h3(id, 3) * 0.16;
      t.stamp(cx, cy, hw, L, ang, (lx, ly, o, i) => {
        const fromFoot = L - ly - foot(id, lx, hw); if (fromFoot < 0) return null;
        const side = hw - Math.abs(lx), u = 1 - fromFoot / (rh * over), ed = Math.min(side, fromFoot);
        const wx = cx + lx, wy = cy + ly; face(id, lx, ly, u, ed, side, fromFoot, wx, wy, o, hw);
        return 0.06 + u * thick + lift * u + (o.h || 0) - ss(0.012, 0, ed) * 0.1;
      });
      x += w;
    }
  }
}
P.shingle_wood = { depth: 0.07, edge: 0.6, cav: 1.7, r: 0.035, top: 0.35, k: 2, paint(t) {
  t.each((x, y, i) => { t.V[i] = -1.8; t.R[i] = 0.95; });
  shingles(t, { rh: 0.3, wMin: 0.16, wMax: 0.31, thick: 0.62, seed: 21, gap: 0.009, foot: (id, lx, hw) => 0.012 * (h3(id, 20) * Math.sin(lx * 60 + id) + 0.6 * Math.sin(lx * 137 + id * 3)) + 0.012 + lx / hw * (h3(id, 21) - 0.5) * 0.03 + (h3(id, 22) > 0.86 && lx * (h3(id, 23) - 0.5) > 0 ? 0.045 * Math.abs(lx / hw) : 0),
    face(id, lx, ly, u, ed, side, foot, x, y, o, hw) {
      const g = t.n(x + lx * 0.1, y + h3(id, 8) * 3, 0.016, 0.5, 2) * 0.6 + t.n(x, y + h3(id, 8) * 3, 0.045, 0.6, 3) * 0.6, split = Math.abs(lx - (h3(id, 9) - 0.5) * hw + 0.01 * Math.sin(ly * 25 + id)) < 0.0035 && h3(id, 10) > 0.45 && foot < 0.05 + h3(id, 11) * 0.16;
      const silver = ss(0.4, 1, u) * 0.24;
      o.v = (h3(id, 4) - 0.5) * 0.95 + g * 0.32 + silver + ss(0.02, 0.006, foot) * 0.25 - ss(0.45, 0, u) * 0.7 - (split ? 1.1 : 0); o.w = (h3(id, 5) - 0.45) * 0.24 - silver * 0.18; o.g = (h3(id, 6) - 0.5) * 0.05; o.r = 0.88; o.h = g * 0.035 - (split ? 0.18 : 0) + (lx / hw) * (h3(id, 7) - 0.5) * 0.1;
    } });
} };
P.shingle_slate = { depth: 0.055, edge: 0.7, cav: 1.6, r: 0.03, top: 0.35, k: 3, paint(t) {
  const c = {}; t.each((x, y, i) => { t.V[i] = -1.7; t.R[i] = 0.95; });
  shingles(t, { rh: 0.3, wMin: 0.24, wMax: 0.36, thick: 0.55, seed: 33, gap: 0.007, tilt: 0.03, foot: (id, lx, hw) => { const s = Math.abs(lx) / hw, cor = h3(id, 20 + (lx > 0 ? 1 : 0)); return 0.004 + 0.004 * Math.sin(lx * 80 + id) + ss(0.62, 1, s) * (cor > 0.55 ? 0.05 * cor : 0.014) + ss(0.93, 1, s) * 0.02; },
    face(id, lx, ly, u, ed, side, foot, x, y, o, hw) {
      t.cell(x + h3(id, 9) * 3, y + t.n(x, y, 0.2, 0.2, 7) * 0.03, 0.19, 0.12, 0.95, 4, c);
      const lay = (c.id - 0.5) * 0.12;                                   // it splits in sheets
      o.v = (h3(id, 4) - 0.5) * 0.66 + lay * 2.4 + t.fbm(x, y, 0.25, 0.25, 5) * 0.15 + ss(0.016, 0.004, foot) * 0.3 - ss(0.45, 0, u) * 0.7; o.w = (h3(id, 5) - 0.6) * 0.2; o.g = (h3(id, 6) - 0.5) * 0.06; o.r = 0.62 + lay + h3(id, 8) * 0.12; o.h = lay * 0.5 + (lx / hw) * (h3(id, 7) - 0.5) * 0.07;
    } });
  t.scatter(26, (x, y, r) => { const q = 0.02 + r() * 0.03; t.dab(x, y, q * 2.4, q * 1.7, r() * 3, { v: 0.5, w: 0.1, g: 0.06, r: 0.2 }, 0, 0.6); });              // lichen
} };
// barrel tiles: a round back, a shadowed valley, a thick lip
P.tile_clay = { depth: 0.1, edge: 0.45, cav: 1.3, r: 0.045, top: 0.35, k: 3, paint(t) {
  t.each((x, y, i) => { t.V[i] = -1.9; t.R[i] = 0.95; });
  const cols = 8, cw = t.sx / cols, rows = 5, rh = t.sy / rows, L = rh * 1.25 / 2;
  for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) for (const back of [0, 1]) {
    const id = 500 + j * 40 + k * 2 + back, cx = (k + (back ? 0 : 0.5)) * cw + (h3(id, 1) - 0.5) * 0.012, drop = (h3(id, 2) - 0.5) * 0.035, cy = (j + 1) * rh - L + drop, hw = cw * (back ? 0.33 : 0.36), chip = h3(id, 9) > 0.86;
    t.stamp(cx, cy, hw, L, (h3(id, 3) - 0.5) * 0.04, (lx, ly, o) => {
      const s = lx / hw, foot = L - ly - (back ? 1 - Math.sqrt(1 - s * s * 0.8) : 0) * 0.018 - 0.004 * Math.sin(lx * 70 + id) - (chip && s > 0.2 ? 0.035 * s : 0); if (foot < 0) return null;
      const u = 1 - foot / (2 * L), arch = Math.sqrt(1 - s * s * 0.92), x = cx + lx, y = cy + ly, blot = t.fbm(x, y, 0.16, 0.2, 4);
      o.v = (h3(id, 4) - 0.5) * 0.7 + blot * 0.22 + ss(0.02, 0.006, foot) * 0.26 - ss(0.35, 0, u) * 0.6 + (back ? 0.1 : -0.45); o.w = (h3(id, 5) - 0.4) * 0.22 + blot * 0.04; o.g = (h3(id, 6) - 0.55) * 0.05; o.r = 0.8 + blot * 0.08;
      return back ? 0.36 + arch * 0.4 + u * 0.18 : 0.08 + (1 - arch) * 0.16 + u * 0.16;
    });
  }
  t.scatter(40, (x, y, r) => t.dab(x, y, 0.05 + r() * 0.08, 0.02 + r() * 0.02, 1.57 + (r() - 0.5) * 0.4, { v: r() < 0.5 ? 0.24 : -0.35, w: -0.04 }, 0, 0.7));
} };

// ---------------------------------------------------------------- metals
const hammered = (t, x, y, f, s, c) => { t.cell(x, y, f, f * 0.92, 0.85, s, c); return Math.min(1, c.d / (f * 0.62)); };
P.copper = { depth: 0.022, edge: 0.55, cav: 1.1, r: 0.03, top: 0.3, k: 4, paint(t) {
  const cols = 3, cw = t.sx / cols, rh = t.sy / 2, sheet = {};                                   // sheets 0.6 x 0.9 m, standing seams up the fall, a flat welt across, staggered
  t.each((x, y, i) => {
    const wx = x + t.n(x, y, 0.6, 0.6, 1) * 0.006, c = Math.floor(wx / cw), lx = wx - (c + 0.5) * cw, ci = ((c % cols) + cols) % cols, yo = y + ci * 0.31 + t.n(x, y, 0.4, 0.4, 2) * 0.006, r = Math.floor(yo / rh), ly = yo - r * rh, id = ci * 7 + (((r % 2) + 2) % 2);
    const seam = ss(0.02, 0.011, cw / 2 - Math.abs(lx)), lee = ss(0.055, 0.02, cw / 2 - Math.abs(lx)) * (1 - seam), welt = ss(0.0, 0.006, ly) * ss(0.032, 0.026, ly), below = ss(0.75, 0.0, ly / rh);
    const dent = t.fbm(x, y, 0.42, 0.42, 3), small = t.fbm(x, y, 0.17, 0.17, 4), run = t.n(x, y, 0.045, 1.8, 5) * 0.6 + t.n(x, y, 0.13, 1.8, 6) * 0.7, reach = 0.32 + 0.35 * t.n(x, 0.4, 0.3, 9, 7) + h3(id, 4) * 0.25;
    const pat = ss(0.32, 0.72, below * reach * 1.5 + run * 0.42 * below + (1 - welt) * 0 + lee * 0.4 + t.fbm(x, y, 0.5, 0.5, 8) * 0.28);
    t.H[i] = 0.3 + dent * 0.12 + small * 0.05 + seam * 0.55 + welt * 0.2 + (h3(id, 1) - 0.5) * 0.06; t.V[i] = (h3(id, 2) - 0.5) * 0.4 + dent * 0.3 + small * 0.16 + run * 0.1 - lee * 0.45 + seam * 0.25 + welt * 0.2; t.W[i] = (h3(id, 3) - 0.5) * 0.1 + dent * 0.05 + pat * 0.03;
    t.R[i] = 0.4 + pat * 0.4 - small * 0.08 + lee * 0.2; t.M[i] = pat * (0.75 + small * 0.3) * (1 - seam * 0.55);
  });
  t.scatter(26, (x, y, r) => t.dab(x, y, 0.06 + r() * 0.14, 0.004, r() * 3, { v: 0.35, r: -0.1, h: -0.02 }, 0.004, 0));
} };
P.iron = { depth: 0.012, edge: 0.6, cav: 1.0, r: 0.03, top: 0.25, k: 5, paint(t) {
  const c = {};
  t.each((x, y, i) => {
    const wx = x + t.fbm(x, y, 0.3, 0.3, 1) * 0.06, wy = y + t.fbm(x, y, 0.3, 0.3, 2) * 0.06; t.cell(wx, wy, 0.27, 0.22, 0.95, 3, c);
    const blow = Math.min(1, c.d / 0.14), dent = t.fbm(x, y, 0.4, 0.4, 4), small = t.fbm(x, y, 0.12, 0.12, 5), run = t.n(x, y, 0.05, 1.2, 6), rust = ss(0.34, 0.85, t.fbm(x, y, 0.5, 0.36, 7) + run * 0.2);        // broad, uneven hammer planes; scale; a little rust that runs
    t.H[i] = 0.5 + dent * 0.2 + (c.id > 0.45 ? blow * blow * 0.13 : 0) + small * 0.07; t.V[i] = dent * 0.3 + small * 0.2 + (c.id2 - 0.5) * 0.2 + run * 0.08 - rust * 0.12; t.W[i] = rust * 0.1 - dent * 0.03; t.R[i] = 0.5 + small * 0.14 - dent * 0.12 + rust * 0.3; t.M[i] = rust * 0.42;
  });
  t.scatter(60, (x, y, r) => t.dab(x, y, 0.05 + r() * 0.18, 0.003 + r() * 0.003, r() * 3.1, { v: r() < 0.7 ? 0.5 : -0.45, r: -0.12, h: -0.08 }, (r() - 0.5) * 0.01, 0));
  t.scatter(34, (x, y, r) => { const q = 0.005 + r() * 0.01; t.dab(x, y, q * 2, q * 1.8, r() * 3, { v: -0.5, h: -0.25, r: 0.2 }, 0, 0); });
} };
P.brass = { depth: 0.008, edge: 0.5, cav: 0.8, r: 0.03, top: 0.2, k: 5, paint(t) {
  t.each((x, y, i) => { const cloud = t.fbm(x, y, 0.4, 0.4, 4), small = t.fbm(x, y, 0.13, 0.13, 5), wipe = t.n(x + y, y, 0.05, 0.4, 6), tarn = ss(0.2, 0.75, t.fbm(x, y, 0.4, 0.27, 7)); t.H[i] = 0.5 + cloud * 0.24 + small * 0.1; t.V[i] = cloud * 0.26 + small * 0.14 + wipe * 0.08 - tarn * 0.3; t.W[i] = tarn * 0.05 - cloud * 0.04; t.R[i] = 0.34 + tarn * 0.24 - cloud * 0.08; });
  t.scatter(46, (x, y, r) => t.dab(x, y, 0.04 + r() * 0.12, 0.003, r() * 3.1, { v: r() < 0.7 ? 0.42 : -0.4, h: -0.08 }, (r() - 0.5) * 0.01, 0));
} };
P.gold = { depth: 0.008, edge: 0.5, cav: 0.8, r: 0.03, top: 0.2, k: 5, paint(t) {
  const c = {};
  t.each((x, y, i) => { const wx = x + t.fbm(x, y, 0.2, 0.2, 1) * 0.03; t.cell(wx, y, 0.15, 0.13, 0.95, 3, c); const b = Math.min(1, c.d / 0.085), cloud = t.fbm(x, y, 0.3, 0.3, 4); t.H[i] = 0.45 + b * b * 0.2 + cloud * 0.2; t.V[i] = (c.id2 - 0.5) * 0.24 + cloud * 0.3; t.W[i] = -cloud * 0.07 + (c.id3 - 0.5) * 0.05; t.R[i] = 0.26 + (c.id3 - 0.5) * 0.08 - cloud * 0.1; });
  t.scatter(26, (x, y, r) => t.dab(x, y, 0.05 + r() * 0.1, 0.004, r() * 3.1, { v: 0.45, h: -0.1 }, 0.004, 0));
} };
P.rust = { depth: 0.02, edge: 0.6, cav: 1.2, r: 0.03, top: 0.25, k: 5, paint(t) {
  t.each((x, y, i) => {
    const a = t.fbm(x, y, 0.42, 0.42, 1, 4), b = t.fbm(x, y, 0.14, 0.14, 2), run = t.fbm(x, y, 0.06, 0.7, 3), lay = Math.floor((a * 0.9 + b * 0.35 + 1) * 3.2) / 3.2 - 1;      // scale lifting in layers
    t.H[i] = 0.5 + lay * 0.45 + b * 0.06; t.V[i] = lay * 0.55 + b * 0.18 + run * 0.18; t.W[i] = 0.06 - lay * 0.1 + run * 0.09 + b * 0.05; t.G[i] = -run * 0.03; t.R[i] = 0.93 + lay * -0.08;
  });
  t.scatter(120, (x, y, r) => { const q = 0.006 + r() * 0.014; t.dab(x, y, q * 2, q * 1.7, r() * 3, { v: -0.7, h: -0.4 }, 0, 0); });
  t.scatter(50, (x, y, r) => t.dab(x, y, 0.1 + r() * 0.3, 0.014 + r() * 0.02, 1.57, { v: r() < 0.5 ? 0.3 : -0.3, w: 0.08 }, 0, 0.7));
} };
P.paint_worn = { depth: 0.006, edge: 0.6, cav: 0.8, r: 0.02, top: 0.2, k: 4, paint(t) {
  t.each((x, y, i) => {
    const a = t.fbm(x, y, 0.36, 0.36, 1, 4), b = t.fbm(x, y, 0.1, 0.1, 2), chip = ss(0.47, 0.5, a + b * 0.22), rim = ss(0.38, 0.47, a + b * 0.22) * (1 - chip), run = t.fbm(x, y, 0.07, 0.8, 4), oil = t.fbm(x, y, 0.6, 0.6, 5);
    t.H[i] = 0.75 - chip * 0.5 + rim * 0.06 + oil * 0.03; t.V[i] = (1 - chip) * (oil * 0.2 + run * 0.14 - rim * 0.32) + chip * b * 0.4; t.W[i] = (1 - chip) * rim * 0.14 + oil * 0.03; t.R[i] = mix(0.38 + run * 0.1 + oil * 0.1, 0.42, chip); t.M[i] = chip;
  });
  t.scatter(75, (x, y, r) => t.dab(x, y, 0.05 + r() * 0.22, 0.0045 + r() * 0.004, (r() - 0.5) * 1.6, { m: 1.0, h: -0.3 }, (r() - 0.5) * 0.02, 0.3));          // scratches down to the steel
  t.scatter(60, (x, y, r) => t.dab(x, y, 0.05 + r() * 0.15, 0.004, (r() - 0.5) * 1.6, { v: r() < 0.5 ? 0.28 : -0.28, r: 0.15 }, 0, 0));
  t.scatter(90, (x, y, r) => { const q = 0.005 + r() * 0.012; t.dab(x, y, q * 2.2, q * 1.7, r() * 3, { m: 1.4, h: -0.4 }, 0, 0); });
} };

// ---------------------------------------------------------------- cloth, leather, hide
P.cloth = { depth: 0.014, edge: 0.45, cav: 1.0, r: 0.03, top: 0.35, k: 0, paint(t) {
  const n = 52, f = t.sx / n;
  t.each((x, y, i) => {
    const wx = x + t.n(x, y, 0.13, 0.13, 1) * 0.005, wy = y + t.n(x, y, 0.13, 0.13, 2) * 0.005, u = wx / f, v = wy / f, iu = Math.floor(u), iv = Math.floor(v), over = (((iu + iv) % 2) + 2) % 2, fu = u - iu - 0.5, fv = v - iv - 0.5;
    const z = over ? Math.cos(fu * 2.6) * (0.75 + 0.25 * Math.cos(fv * 3.1)) : Math.cos(fv * 2.6) * (0.75 + 0.25 * Math.cos(fu * 3.1)), slub = hash(over ? ((iu % n) + n) % n : 900 + ((iv % n) + n) % n, 3, 8) - 0.5;
    const hang = t.n(x + t.n(x, y, 0.4, 0.4, 5) * 0.08, y, 0.2, 0.8, 6), fold = Math.pow(1 - Math.abs(hang), 2.2) * ss(-0.5, 0.5, t.n(x, y, 0.4, 0.4, 7)), soft = t.fbm(x, y, 0.27, 0.27, 8);                 // soft folds that hang with the cloth
    t.H[i] = 0.22 + z * 0.07 + fold * 0.42 + soft * 0.12; t.V[i] = (z - 0.7) * 0.4 + slub * 0.2 + fold * 0.42 + soft * 0.2 - 0.2; t.W[i] = slub * 0.04 + fold * 0.06; t.R[i] = 0.95;
  });
} };
P.canvas = { depth: 0.01, edge: 0.4, cav: 0.9, r: 0.03, top: 0.2, k: 0, paint(t) {
  const n = 72, f = t.sx / n;
  t.each((x, y, i) => {
    const u = (x + t.n(x, y, 0.2, 0.2, 1) * 0.005) / f, v = (y + t.n(x, y, 0.2, 0.2, 2) * 0.005) / f, iu = Math.floor(u), iv = Math.floor(v), tw = (((iu + iv * 1) % 3) + 3) % 3, over = tw < 2, fu = u - iu - 0.5, fv = v - iv - 0.5;                  // a twill: over two, under one
    const z = over ? Math.cos(fu * 2.7) : Math.cos(fv * 2.7) * 0.7, sl = hash(((iu % n) + n) % n, 5, 2) - 0.5, sl2 = hash(((iv % n) + n) % n, 6, 2) - 0.5, fold = Math.pow(1 - Math.abs(t.n(x + y, y, 0.4, 0.6, 5)), 3) * 0.7 + t.fbm(x, y, 0.4, 0.3, 8) * 0.4 - 0.25, stain = ss(0.2, 0.3, t.fbm(x, y, 0.5, 0.5, 7));
    t.H[i] = 0.34 + z * 0.15 + fold * 0.42; t.V[i] = (z - 0.7) * 0.4 + (over ? sl : sl2) * 0.3 + fold * 0.26 - stain * 0.14; t.W[i] = fold * 0.05 + stain * 0.08 + sl * 0.03; t.R[i] = 0.96;
  });
} };
P.leather = { depth: 0.009, edge: 0.7, cav: 1.2, r: 0.015, top: 0.25, k: 2, paint(t) {
  const a = {}, b = {};
  t.each((x, y, i) => {
    const wx = x + t.fbm(x, y, 0.1, 0.1, 1) * 0.012, wy = y + t.fbm(x, y, 0.1, 0.1, 2) * 0.012; t.cell(wx, wy, 0.03, 0.025, 0.9, 3, a); t.cell(wx, wy, 0.15, 0.11, 0.95, 4, b);
    const peb = Math.sqrt(clamp(a.e / 0.009)), crease = ss(0.012, 0.0, b.e + t.n(x, y, 0.05, 0.05, 6) * 0.004), wear = t.fbm(x, y, 0.32, 0.32, 5);
    t.H[i] = 0.3 + peb * 0.36 - crease * 0.12 + wear * 0.14; t.V[i] = (peb - 0.7) * 0.32 + (a.id - 0.5) * 0.2 - crease * 0.14 + wear * 0.42; t.W[i] = wear * 0.09 + (b.id - 0.5) * 0.06; t.R[i] = 0.62 - wear * 0.16 - peb * 0.05 + crease * 0.2;
  });
  t.scatter(30, (x, y, r) => t.dab(x, y, 0.04 + r() * 0.12, 0.004, r() * 3.1, { v: 0.4, w: 0.05, h: -0.12 }, 0.004, 0.2));
} };
P.hide = { depth: 0.016, edge: 0.55, cav: 1.1, r: 0.022, top: 0.3, k: 2, paint(t) {
  const b = {};
  t.each((x, y, i) => {
    const wx = x + t.fbm(x, y, 0.35, 0.35, 1) * 0.1, wy = y + t.fbm(x, y, 0.35, 0.35, 2) * 0.1, wr = (fx, fy, s) => ss(0.16, 0.0, Math.abs(t.n(wx, wy, fx, fy, s)));                  // a wrinkle is where a slow field crosses zero
    const w1 = wr(0.28, 0.1, 3) * ss(-0.5, 0.35, t.n(x, y, 0.4, 0.4, 13)), w2 = wr(0.14, 0.05, 4) * 0.6, w3 = wr(0.05, 0.03, 5) * 0.35, blot = t.fbm(x, y, 0.45, 0.45, 6), swell = t.fbm(x, y, 0.28, 0.16, 7); t.cell(wx, wy, 0.022, 0.018, 0.95, 4, b);
    const line = Math.max(w1, w2, w3); t.H[i] = 0.5 + swell * 0.22 - line * 0.3 + ss(0, 0.005, b.e) * 0.05; t.V[i] = swell * 0.22 - line * 0.36 + (b.id - 0.5) * 0.12 + blot * 0.36; t.W[i] = line * 0.05 + blot * 0.08; t.R[i] = 0.76 + line * 0.1;
  });
  t.scatter(12, (x, y, r) => t.dab(x, y, 0.08 + r() * 0.12, 0.008, (r() - 0.5) * 2, { v: 0.45, w: 0.06, h: 0.12, r: -0.1 }, 0.01, 0));                                      // old scars
} };
// fur: locks laid like shingles, each a bundle of hairs that comes to a point
P.fur = { depth: 0.07, edge: 0.4, cav: 1.5, r: 0.035, top: 0.3, k: 0, paint(t) {
  t.each((x, y, i) => { t.H[i] = 0; t.V[i] = -1.7; t.R[i] = 0.95; });
  const cols = 9, rows = 9, cw = t.sx / cols, rh = t.sy / rows;                                  // locks: a hand of hair that gathers, bends and ends in a few points; dark at the root, light at the tip
  for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) for (let q = 0; q < 2; q++) {
    const id = j * 97 + k * 2 + q, x = (k + (j % 2) * 0.5 + (h3(id, 1) - 0.5) * 0.9 + q * 0.5) * cw, y = (j + (h3(id, 2) - 0.5) * 0.9) * rh, big = q ? 0.72 : 1, L = (0.115 + h3(id, 3) * 0.05) * big, w = (0.046 + h3(id, 4) * 0.022) * big, lean = t.n(x, y, 0.45, 0.45, 3), ang = (h3(id, 5) - 0.5) * 0.4 + lean * 0.7, bend = lean * 0.05 + (h3(id, 6) - 0.5) * 0.07, v0 = (h3(id, 7) - 0.5) * 0.4, wm = (h3(id, 8) - 0.5) * 0.12, z0 = 0.1 + h3(id, 9) * 0.2 + q * 0.08, pts = 2 + Math.floor(h3(id, 10) * 2.99);
    t.stamp(x, y + L * 0.5, w * 2 + 0.04, L, ang, (lx, ly, o) => {
      const u = (ly + L) / (2 * L), hx = lx - bend * u * u * 1.6, half = w * (0.55 + 0.75 * ss(0, 0.35, u)) * (1 - 0.62 * ss(0.45, 1, u)), s = hx / half; if (Math.abs(s) > 1) return null;
      const lane = (s + 1) * 0.5 * pts, tine = Math.abs(lane - Math.floor(lane) - 0.5) * 2, cut = 0.72 + 0.28 * (1 - tine) - 0.1 * Math.abs(s) - 0.06 * hash(Math.floor(lane), id, 3); if (u > cut) return null;       // the hem splits into points
      const hair = hash(Math.floor((s + 1) * 11 + u * 1.5), id, 4), hair2 = hash(Math.floor((s + 1) * 5), id, 6), tip = u / cut; o.v = v0 - 0.95 + tip * tip * 1.25 + tip * 0.35 + (hair - 0.5) * 0.36 + (hair2 - 0.5) * 0.2 - s * s * 0.3; o.w = wm + tip * 0.07; o.r = 0.86; return z0 + tip * 0.42 + (1 - s * s) * 0.24 + hair * 0.03 - (1 - tine) * 0.0;
    });
  }
} };
P.scales = { depth: 0.03, edge: 0.5, cav: 1.5, r: 0.02, top: 0.4, k: 0, paint(t) {
  t.each((x, y, i) => { t.V[i] = -1.6; t.R[i] = 0.8; });
  const cols = 10, rows = 14, cw = t.sx / cols, rh = t.sy / rows;
  for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) {
    const id = j * 50 + k, x = (k + (j % 2) * 0.5) * cw + (h3(id, 1) - 0.5) * 0.008, y = (j + 0.5) * rh, w = cw * 0.56, L = rh * 1.05, v0 = (h3(id, 2) - 0.5) * 0.55, wm = (h3(id, 3) - 0.5) * 0.16;
    t.stamp(x, y, w, L, (h3(id, 4) - 0.5) * 0.16, (lx, ly, o) => {
      const u = (ly + L) / (2 * L), half = w * Math.sqrt(clamp(1 - Math.pow(clamp((u - 0.35) / 0.65), 2.4))), d = Math.abs(lx) / Math.max(half, 1e-4); if (d > 1) return null;
      const keel = ss(0.12, 0, Math.abs(lx) / w), edge = ss(0.78, 1, Math.max(d, u * 1.02)), rib = Math.sin((u + d * 0.12) * 34) * 0.5; o.v = v0 + (u - 0.6) * 0.8 + edge * 0.34 + keel * 0.2 + rib * 0.05; o.w = wm + edge * 0.06; o.g = (h3(id, 5) - 0.5) * 0.05; o.r = 0.4 + edge * 0.25; return 0.12 + u * 0.55 + keel * 0.08 - d * d * 0.12 - edge * 0.05 + rib * 0.008;
    });
  }
} };
P.feather = { depth: 0.03, edge: 0.45, cav: 1.4, r: 0.02, top: 0.35, k: 0, paint(t) {
  t.each((x, y, i) => { t.V[i] = -1.6; t.R[i] = 0.9; });
  const cols = 9, rows = 9, cw = t.sx / cols, rh = t.sy / rows;
  for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) {
    const id = j * 50 + k, x = (k + (j % 2) * 0.5) * cw + (h3(id, 1) - 0.5) * 0.02, y = (j + 0.5) * rh + (h3(id, 6) - 0.5) * 0.02, w = cw * 0.62, L = rh * 1.15, v0 = (h3(id, 2) - 0.5) * 0.6, wm = (h3(id, 3) - 0.5) * 0.14, sp = h3(id, 7) > 0.6 ? h3(id, 8) : 0;
    t.stamp(x, y, w, L, (h3(id, 4) - 0.5) * 0.3, (lx, ly, o) => {
      const u = (ly + L) / (2 * L), half = w * Math.pow(clamp(1 - Math.pow(clamp((u - 0.4) / 0.6), 2.6)), 0.6), d = Math.abs(lx) / Math.max(half, 1e-4); if (d > 1) return null;
      const barb = (u * 2 * L - Math.abs(lx) * 0.8) / 0.0085, b = Math.abs(barb - Math.floor(barb) - 0.5) * 2, quill = Math.abs(lx) < 0.004 ? 1 : 0; if (sp && lx > 0 && d > 0.35 && Math.abs(u - 0.55 - sp * 0.25 + Math.abs(lx) * -4) < 0.012) return null;
      const edge = ss(0.8, 1, Math.max(d, u)); o.v = v0 + (u - 0.55) * 0.55 + (b - 0.5) * 0.24 + quill * 0.55 + edge * 0.22 + (lx > 0 ? 0.06 : -0.06); o.w = wm + quill * 0.05; o.r = 0.75; return 0.1 + u * 0.5 + quill * 0.12 - d * d * 0.12 + b * 0.02;
    });
  }
} };
P.bone = { depth: 0.014, edge: 0.6, cav: 1.2, r: 0.025, top: 0.25, k: 4, paint(t) {
  t.each((x, y, i) => { const a = t.fbm(x, y, 0.12, 0.5, 1), b = t.fbm(x, y, 0.4, 0.4, 2), f = t.n(x, y, 0.016, 0.22, 3); t.H[i] = 0.55 + a * 0.26 + f * 0.06; t.V[i] = a * 0.22 + b * 0.26 + f * 0.1; t.W[i] = -b * 0.12 - a * 0.05; t.R[i] = 0.66 - b * 0.1; });
  t.scatter(13, (x, y, r) => t.crack(x, y, 1.57 + (r() - 0.5) * 0.24 + (r() < 0.5 ? 3.14 : 0), 0.14 + r() * 0.3, 0.004, { dark: 1.0, cut: 0.6, wander: 0.22, fork: 0.12 }));
  t.scatter(80, (x, y, r) => { const q = 0.003 + r() * 0.006; t.dab(x, y, q * 3.4, q * 1.8, 1.57 + (r() - 0.5) * 0.4, { v: -0.5, w: 0.08, h: -0.35 }, 0, 0); });
} };
// birch: a pale smooth skin with dark dashes across it, a scar or two, edges that peel
P.bark_birch = { depth: 0.012, edge: 0.6, cav: 1.2, r: 0.02, top: 0.35, k: 3, paint(t) {
  t.each((x, y, i) => { const a = t.fbm(x, y, 0.4, 0.2, 1), band = t.fbm(x, y, 1.2, 0.1, 2), peel = ss(0.42, 0.46, t.fbm(x, y, 0.3, 0.14, 3) + t.n(x, y, 1.2, 0.05, 4) * 0.12); t.H[i] = 0.62 + a * 0.12 + band * 0.12 - peel * 0.3; t.V[i] = 0.1 + a * 0.12 + band * 0.12 - peel * 0.42; t.W[i] = peel * 0.2 - 0.02 + band * 0.04; t.R[i] = 0.82 + peel * 0.1; });
  t.scatter(230, (x, y, r) => t.dab(x, y, 0.03 + Math.pow(r(), 2.4) * 0.26, 0.006 + r() * 0.008, (r() - 0.5) * 0.12, { v: -1.3 - r() * 0.7, h: -0.2, r: 0.1 }, (r() - 0.5) * 0.012, 0.35));
  t.scatter(5, (x, y, r) => { const w = 0.05 + r() * 0.05, h = 0.03 + r() * 0.03; t.stamp(x, y, w, h * 1.3, 0, (lx, ly, o) => { const d = Math.abs(lx) / w + Math.abs(ly - lx * lx * 6) / h; if (d > 1 + 0.12 * Math.sin(lx * 160)) return null; o.v = -2.2 + (1 - d) * 0.5; o.w = 0.1; o.r = 0.95; return 0.8 + d * 0.15; }); });
} };
P.chitin = { depth: 0.035, edge: 0.5, cav: 1.5, r: 0.03, top: 0.35, k: 2, paint(t) {
  t.each((x, y, i) => { t.V[i] = -1.5; t.R[i] = 0.6; });
  const cols = 4, rows = 6, cw = t.sx / cols, rh = t.sy / rows;                                  // broad lapped plates, ridged across, polished along the rim
  for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) {
    const id = j * 50 + k, x = (k + (j % 2) * 0.5) * cw + (h3(id, 1) - 0.5) * 0.03, y = (j + 0.5) * rh + (h3(id, 6) - 0.5) * 0.02, w = cw * 0.62, L = rh * 1.12, v0 = (h3(id, 2) - 0.5) * 0.45, wm = (h3(id, 3) - 0.5) * 0.2, gr = (h3(id, 5) - 0.5) * 0.08;
    t.stamp(x, y, w, L, (h3(id, 4) - 0.5) * 0.12, (lx, ly, o) => {
      const u = (ly + L) / (2 * L), wob = 0.012 * Math.sin(lx * 45 + id) + 0.006 * Math.sin(lx * 110 + id * 2), foot = 1 - Math.pow(Math.abs(lx) / w, 2.6) * 0.42 + wob - u; if (foot < 0) return null;
      const rib = Math.sin((u + Math.pow(lx / w, 2) * 0.14) * 46) * 0.5 + 0.5, rim = ss(0.075, 0.02, foot), gloss = ss(0.1, 0, Math.abs(u - 0.68 + Math.pow(lx / w, 2) * 0.3)); o.v = v0 + (u - 0.62) * 0.9 + (rib - 0.5) * 0.12 + rim * 0.38 + gloss * 0.22 + t.fbm(x + lx, y + ly, 0.14, 0.14, 5) * 0.16; o.w = wm + gloss * 0.05; o.g = gr; o.r = 0.34 + rim * 0.12; return 0.1 + u * 0.6 + (1 - Math.pow(lx / w, 2)) * 0.14 + rib * 0.02 - rim * 0.03;
    });
  }
  t.scatter(60, (x, y, r) => { const q = 0.005 + r() * 0.008; t.dab(x, y, q * 2, q * 2, 0, { h: 0.12, v: 0.4, r: -0.08 }, 0, 0); });
} };
P.skin = { depth: 0.006, edge: 0.4, cav: 0.8, r: 0.02, top: 0.15, k: 4, paint(t) {
  const a = {};
  t.each((x, y, i) => { const b = t.fbm(x, y, 0.2, 0.2, 1), c = t.fbm(x, y, 0.42, 0.42, 2); t.cell(x + b * 0.02, y, 0.03, 0.024, 0.95, 3, a); const p = ss(0, 0.007, a.e); t.H[i] = 0.4 + p * 0.06 + b * 0.3; t.V[i] = (p - 0.8) * 0.035 + b * 0.17 + c * 0.2; t.W[i] = c * 0.09 + b * 0.05; t.G[i] = -c * 0.03; t.R[i] = 0.62 + b * 0.08; });
  t.scatter(40, (x, y, r) => { const q = 0.006 + r() * 0.01; t.dab(x, y, q * 2, q * 1.8, 0, { v: -0.16, w: 0.08 }, 0, 0.2); });
} };
// raw meat: bundles of fibre with a groove between them, veins of fat that fork along the grain, a wet shine
P.meat = { depth: 0.02, edge: 0.45, cav: 1.3, r: 0.022, top: 0.3, k: 2, paint(t) {
  const a = {}, b = {}, c = {};
  t.each((x, y, i) => {
    const w1 = t.fbm(x, y, 0.25, 0.4, 1), w2 = t.fbm(x, y, 0.09, 0.2, 2), wx = x + w1 * 0.045 + w2 * 0.012, wy = y + w2 * 0.03;
    t.cell(wx, wy, 0.055, 0.4, 0.95, 3, a, 0.2); t.cell(wx + 0.03 + w2 * 0.03, wy, 0.17, 0.4, 0.98, 4, b, 0.36); t.cell(wx, wy, 0.1, 0.2, 0.98, 5, c, 0.5);
    const bun = Math.sqrt(clamp(a.e / 0.017)), fib = t.n(wx, y, 0.012, 0.22, 6), fine = t.n(wx, y, 0.006, 0.1, 7), pale = t.fbm(x, y, 0.4, 0.4, 8);
    const big = 0.0125 * ss(-0.32, 0.75, t.n(x, y, 0.17, 0.24, 9)), v1 = big > 0.0006 ? ss(big + 0.003, big * 0.8, b.e) : 0, small = 0.0045 * ss(0.0, 0.6, t.n(x, y, 0.2, 0.24, 10)), v2 = small > 0.0004 ? ss(small + 0.002, small * 0.5, c.e) * 0.8 : 0, fat = Math.max(v1, v2);
    t.H[i] = 0.2 + bun * 0.4 + fib * 0.05 + fat * 0.16; t.V[i] = (bun - 0.75) * 0.75 + fib * 0.24 + fine * 0.12 + (a.id - 0.5) * 0.35 + pale * 0.35; t.W[i] = pale * 0.05 + (a.id2 - 0.5) * 0.06; t.R[i] = 0.36 - bun * 0.08 + fib * 0.04 + fat * 0.08;
    t.M[i] = fat * (0.8 + 0.12 * fib);
  });
  t.scatter(70, (x, y, r) => t.dab(x, y, 0.02 + r() * 0.05, 0.003 + r() * 0.004, 1.57 + (r() - 0.5) * 0.7, { m: 0.75, h: 0.08 }, 0.003, 0));      // specks of marbling
} };
P.mushroom_cap = { depth: 0.022, edge: 0.55, cav: 1.1, r: 0.03, top: 0.3, k: 4, paint(t) {
  const a = {};
  t.each((x, y, i) => { const b = t.fbm(x, y, 0.35, 0.35, 1), s = t.n(x, y, 0.03, 0.4, 2), wx = x + b * 0.05; t.cell(wx, y, 0.12, 0.1, 0.95, 3, a); const e = ss(0, 0.012, a.e + 0.006); t.H[i] = 0.34 + e * 0.1 + b * 0.18 + s * 0.04; t.V[i] = b * 0.36 + (a.id - 0.5) * 0.2 + s * 0.12 - (1 - e) * 0.22; t.W[i] = b * 0.09 + (a.id2 - 0.5) * 0.07; t.R[i] = 0.55 + b * 0.12; });
  t.scatter(75, (x, y, r) => {                                                  // warts: scraps of the veil it grew out of
    const q = 0.012 + Math.pow(r(), 3) * 0.045, sq = 0.7 + r() * 0.3, id = Math.floor(r() * 1e6); t.dab(x, y + q * 0.5, q * 2.5, q * 2.1, 0, { v: -0.4 }, 0, 0);
    t.stamp(x, y, q * 1.2, q * 1.2, r() * 3, (lx, ly, o) => { const an = Math.atan2(ly, lx), R = q * (0.85 + 0.12 * Math.sin(an * 5 + id) + 0.08 * Math.sin(an * 9 + id)), d = Math.hypot(lx, ly / sq) / R; if (d > 1) return null; o.v = 0.75 - d * 0.15 - (ly > 0 ? 0.12 : 0); o.w = 0.02; o.r = 0.9; return 0.72 + Math.sqrt(1 - d * d * 0.9) * 0.26; });
  });
} };
P.mushroom_gill = { depth: 0.04, edge: 0.6, cav: 1.5, r: 0.012, top: 0.05, k: 0, paint(t) {
  const n = 26, f = t.sx / n;
  t.each((x, y, i) => {
    const wx = x + t.n(x, y, 0.2, 0.7, 1) * 0.02, u = wx / f, k = Math.floor(u), fu = Math.abs(u - k - 0.5) * 2, id = ((k % n) + n) % n, short = hash(id, 2, 3) > 0.6 && Math.sin(y / t.sy * 6.283 + id) > 0.1 ? 0.45 : 0, z = Math.pow(1 - fu, 0.55) * (1 - short), b = t.fbm(x, y, 0.3, 0.5, 2);
    t.H[i] = 0.05 + z * 0.8; t.V[i] = -0.95 + z * 1.2 + (hash(id, 1, 3) - 0.5) * 0.3 + b * 0.18 + t.n(x, y, 0.012, 0.1, 4) * 0.06; t.W[i] = (1 - z) * 0.1 + b * 0.06; t.R[i] = 0.85;
  });
} };
P.crystal = { depth: 0.06, edge: 0.8, cav: 0.7, r: 0.03, top: 0.3, k: 3, paint(t) {
  const a = {}, b = {};
  t.each((x, y, i) => {
    t.cell(x, y, 0.24, 0.42, 0.95, 3, a); t.cell(x + 0.07, y, 0.11, 0.2, 0.95, 4, b);
    const pl = a.cx * (a.id - 0.5) * 3.6 + a.cy * (a.id2 - 0.5) * 2, pl2 = b.cx * (b.id - 0.5) * 2 + b.cy * (b.id2 - 0.5), e = ss(0.012, 0.0, a.e), cl = t.fbm(x + y, y, 0.18, 0.5, 6);
    t.H[i] = 0.5 + pl * 0.9 + pl2 * 0.4 + e * 0.05; t.V[i] = (a.id3 - 0.5) * 0.75 + pl * 0.9 + (b.id3 - 0.5) * 0.24 + e * 0.55 + cl * 0.16; t.W[i] = (a.id - 0.5) * -0.16; t.G[i] = (a.id2 - 0.5) * 0.08; t.R[i] = 0.16 + (b.id - 0.5) * 0.1 + e * 0.15;
  });
  t.scatter(12, (x, y, r) => t.crack(x, y, 1.2 + (r() - 0.5) * 0.9, 0.15 + r() * 0.25, 0.003, { dark: -0.9, cut: 0.1, wander: 0.15, lip: 0, fork: 0 }));
} };
P.ice = { depth: 0.014, edge: 0.4, cav: 0.6, r: 0.04, top: 0.2, k: 5, paint(t) {
  const a = {};
  t.each((x, y, i) => { const b = t.fbm(x, y, 0.6, 0.6, 1), wx = x + b * 0.16, wy = y + t.fbm(x, y, 0.6, 0.6, 2) * 0.16; t.cell(wx, wy, 0.55, 0.42, 0.95, 3, a); const snow = ss(0.24, 0.5, t.fbm(x, y, 0.8, 0.35, 4)); t.H[i] = 0.5 + (a.id - 0.5) * 0.24 + b * 0.16 + snow * 0.24; t.V[i] = (a.id2 - 0.5) * 0.42 + b * 0.24 + snow * 0.42; t.W[i] = -(a.id3 - 0.5) * 0.1 + snow * 0.09; t.R[i] = 0.13 + snow * 0.6 + b * 0.06; });
  t.scatter(16, (x, y, r) => t.crack(x, y, r() * 6.3, 0.4 + r() * 0.8, 0.007, { dark: -1.1, cut: 0.25, wander: 0.5, lip: 0, fork: 0.7 }));
  t.scatter(90, (x, y, r) => { const q = 0.006 + r() * 0.014; t.dab(x, y, q * 2, q * 2, 0, { v: 0.4, r: 0.1 }, 0, 0); });
} };
P.snow = { depth: 0.04, edge: 0.35, cav: 0.55, r: 0.08, top: 0.2, k: 5, paint(t) {
  const a = {};
  t.each((x, y, i) => { const b = t.fbm(x, y, 0.8, 0.4, 1), rip = t.n(x + b * 0.2, y + b * 0.1, 0.5, 0.13, 2); t.cell(x, y, 0.12, 0.09, 0.95, 4, a); t.H[i] = 0.5 + b * 0.35 + rip * 0.12 + (a.id - 0.5) * 0.05; t.V[i] = b * 0.1 + rip * 0.07 + (a.id - 0.5) * 0.05; t.W[i] = b * 0.05 + rip * 0.03; t.R[i] = 0.82 - (a.id2 > 0.93 ? 0.3 : 0); });
  t.scatter(260, (x, y, r) => { const q = 0.003 + r() * 0.004; t.dab(x, y, q * 2, q * 2, 0, { v: 0.35, r: -0.4 }, 0, 0); });
  t.scatter(30, (x, y, r) => { const q = 0.012 + r() * 0.02; t.dab(x, y, q * 2.4, q * 1.8, r() * 3, { h: 0.25, v: 0.1 }, 0, 0.3); });
} };
P.paper = { depth: 0.007, edge: 0.5, cav: 0.8, r: 0.02, top: 0.25, k: 4, paint(t) {
  t.each((x, y, i) => { const b = t.fbm(x, y, 0.4, 0.4, 1), wave = t.fbm(x, y, 0.27, 0.2, 2), f = (a, s) => a - s * Math.floor(a / s + 0.5), c1 = ss(0.005, 0, Math.abs(f(x + t.n(x, y, 0.4, 0.4, 5) * 0.012, 0.4))), c2 = ss(0.005, 0, Math.abs(f(y + 0.13 + t.n(x, y, 0.4, 0.4, 6) * 0.012, 0.4))), stain = t.fbm(x, y, 0.8, 0.5, 7);            // it was folded in four, more than once
    t.H[i] = 0.5 + wave * 0.35 + (c1 - c2) * 0.2 + t.n(x, y, 0.02, 0.02, 4) * 0.03; t.V[i] = wave * 0.16 + b * 0.1 + Math.max(c1, c2) * 0.14 - ss(0.1, 0.7, stain) * 0.16; t.W[i] = -b * 0.04 + ss(0.1, 0.7, stain) * 0.09; t.R[i] = 0.94; });
  t.scatter(200, (x, y, r) => t.dab(x, y, 0.02 + r() * 0.05, 0.0025, r() * 3.1, { v: r() < 0.4 ? 0.2 : -0.2, h: 0.08 }, (r() - 0.5) * 0.01, 0));
} };
P.glass = { depth: 0.006, edge: 0.4, cav: 0.4, r: 0.03, top: 0.2, k: 6, paint(t) {
  t.each((x, y, i) => { const a = t.fbm(x + y, y, 0.24, 0.8, 1), b = t.fbm(x, y, 0.5, 0.5, 2); t.H[i] = 0.5 + a * 0.4; t.V[i] = a * 0.26 + b * 0.18; t.W[i] = -b * 0.05; t.G[i] = a * 0.02; t.R[i] = 0.1 + Math.max(0, b) * 0.14; });
  t.scatter(26, (x, y, r) => { const q = 0.006 + r() * r() * 0.02; t.stamp(x, y, q, q * 1.3, 0, (lx, ly, o) => { const d = Math.hypot(lx, ly / 1.3) / q; if (d > 1) return null; o.v = d > 0.7 ? 0.45 : -0.15 + (ly < 0 ? 0.3 : 0); o.r = 0.1; return 0.97 + (1 - d) * 0.03; }); });
  t.scatter(8, (x, y, r) => t.dab(x, y, 0.4 + r() * 0.5, 0.04 + r() * 0.05, -0.9, { v: 0.24, r: 0.05 }, 0, 0.3));
} };
P.wax = { depth: 0.03, edge: 0.5, cav: 0.8, r: 0.035, top: 0.3, k: 4, paint(t) {
  t.each((x, y, i) => { const b = t.fbm(x, y, 0.3, 0.4, 1); t.H[i] = 0.22 + b * 0.08; t.V[i] = -0.22 + b * 0.16; t.W[i] = 0.06 + b * 0.04; t.R[i] = 0.42 + b * 0.06; });
  t.scatter(30, (x, y, r) => { const L = 0.06 + r() * 0.17, w = 0.014 + r() * 0.012, v0 = (r() - 0.4) * 0.2, z = 0.42 + r() * 0.3; t.stamp(x, y, w * 1.5, L, 0, (lx, ly, o) => { const u = (ly + L) / (2 * L), half = w * (0.62 + ss(0.72, 0.93, u) * 0.6) * Math.sqrt(clamp((1 - u) / 0.07)), d = Math.abs(lx) / Math.max(half, 1e-4); if (d > 1) return null; o.v = v0 + ss(0.4, 1, u) * 0.22 + (1 - d) * 0.05; o.w = 0.02; o.r = 0.34; return z * ss(0, 0.25, u) + Math.sqrt(1 - d * d) * 0.24; }); });
} };
P.rubber = { depth: 0.006, edge: 0.55, cav: 0.9, r: 0.02, top: 0.2, k: 3, paint(t) {
  const a = {};
  t.each((x, y, i) => { const b = t.fbm(x, y, 0.32, 0.32, 1), g = t.n(x, y, 0.014, 0.014, 3); t.cell(x + b * 0.03, y, 0.16, 0.12, 0.95, 2, a); const dust = ss(0.05, 0.6, b); t.H[i] = 0.5 + b * 0.12 + g * 0.08 + (a.id - 0.5) * 0.06; t.V[i] = b * 0.22 + g * 0.08 + dust * 0.35 + (a.id - 0.5) * 0.12; t.W[i] = dust * 0.14; t.R[i] = 0.7 + dust * 0.22; });
  t.scatter(60, (x, y, r) => t.dab(x, y, 0.03 + r() * 0.1, 0.004 + r() * 0.004, r() * 3.1, { v: r() < 0.6 ? 0.42 : -0.35, w: 0.04, r: 0.12, h: -0.18 }, (r() - 0.5) * 0.01, 0.3));
  t.scatter(16, (x, y, r) => t.crack(x, y, r() * 6.3, 0.04 + r() * 0.08, 0.003, { dark: 0.9, cut: 0.4, wander: 0.5 }));
} };
// the slow change of tone over a whole wall, roof or plaza (js/surfaces.js lays it over every surface, 9 m a repeat)
P._drift = { depth: 0.01, edge: 0, cav: 0, r: 0.1, top: 0, k: 12, size: [9, 9], paint(t) {
  t.each((x, y, i) => { const a = t.fbm(x, y, 3, 3, 1, 4), b = t.fbm(x, y, 1.3, 1.3, 5, 3), c = t.fbm(x, y, 2.2, 2.2, 9, 3); t.V[i] = a * 0.32 + b * 0.17; t.W[i] = c * 0.13; t.G[i] = -t.fbm(x, y, 3, 3, 14, 2) * 0.035; t.H[i] = 0.5; });
  t.scatter(240, (x, y, r) => t.dab(x, y, 0.5 + r() * 1.4, 0.2 + r() * 0.5, r() * 3.1, { v: (r() - 0.5) * 0.24, w: (r() - 0.5) * 0.05 }, (r() - 0.5) * 0.4, 0.6));
} };

Object.assign(P, groundRecipes({ courses, rrect }));
export const NAMES = Object.keys(P);
// Paint one surface. Returns 512 px planes: rgb (linear multipliers, mean 1), nx ny (slope, -1..1), rough, cav, mask.
export function paintSurface(name) {
  const p = P[name], size = (SURFACES[name] || GROUND[name])?.size || p.size, t = new Tile(S, size, 1 + [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7));
  p.paint(t);
  let { H, V, W, G, R, M } = t;
  if (p.k) { const [v, w, g, r] = planes(V, [V, W, G, R], S, p.k), [h] = planes(H, [H], S, Math.max(1, p.k >> 1)); for (let i = 0; i < V.length; i++) { V[i] = mix(V[i], v[i], 0.8); W[i] = mix(W[i], w[i], 0.8); G[i] = mix(G[i], g[i], 0.8); R[i] = mix(R[i], r[i], 0.7); H[i] = mix(H[i], h[i], 0.7); } }
  const rad = p.r / Math.max(t.px, t.py), soft = blur(H, S, rad), near = blur(H, S, Math.max(1, rad / 4)), wide = blur(H, S, rad * 2.2), cav = new Float32Array(S * S), NX = new Float32Array(S * S), NY = new Float32Array(S * S);
  for (let j = 0, i = 0; j < S; j++) for (let k = 0; k < S; k++, i++) {
    const c = H[i] - soft[i], c2 = near[i] - soft[i];
    const dx = (H[j * S + (k + 1) % S] - H[j * S + (k - 1 + S) % S]) * p.depth / (2 * t.px), dy = (H[((j + 1) % S) * S + k] - H[((j - 1 + S) % S) * S + k]) * p.depth / (2 * t.py);
    NX[i] = -dx; NY[i] = -dy;
    V[i] += (c > 0 ? c * p.edge * 1.5 : c * p.cav * 1.1) + c2 * p.edge * 0.4 + clamp(dy * 1.3, -0.7, 0.7) * p.top;      // worn edges, dirty hollows, light from above
    cav[i] = clamp(1 + (H[i] - wide[i]) * 1.5 * Math.min(1, p.cav), 0.25, 1);
  }
  // down to 512, colour averaged as light
  const Q = S / 2, n = Q * Q, rgb = new Float32Array(n * 3), out = { size: Q, rgb, nx: new Float32Array(n), ny: new Float32Array(n), rough: new Float32Array(n), cav: new Float32Array(n), mask: new Float32Array(n), depth: p.depth };
  const sum = [0, 0, 0];
  for (let j = 0, o = 0; j < Q; j++) for (let k = 0; k < Q; k++, o++) for (let q = 0; q < 4; q++) {
    const i = (j * 2 + (q >> 1)) * S + k * 2 + (q & 1), l = Math.pow(2, clamp(V[i], -2.6, 1.7)), w = W[i], g = G[i], rgbq = [l * (1 + w), l * (1 + g), l * (1 - w * 1.15 - Math.max(0, g) * 0.5)];
    for (let c = 0; c < 3; c++) { const v = Math.max(0.02, rgbq[c]) / 4; rgb[o * 3 + c] += v; sum[c] += v; }
    out.nx[o] += NX[i] / 4; out.ny[o] += NY[i] / 4; out.rough[o] += clamp(R[i]) / 4; out.cav[o] += cav[i] / 4; out.mask[o] += clamp(M[i]) / 4;
  }
  for (let c = 0; c < 3; c++) { const m = sum[c] / n; for (let o = 0; o < n; o++) rgb[o * 3 + c] = Math.min(3.95, rgb[o * 3 + c] / m); }
  return out;
}
