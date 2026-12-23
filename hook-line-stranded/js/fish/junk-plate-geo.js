// The licence plate's pressed tin, without the materials, so a worker can make it (junk-plate-worker.js).
import * as THREE from '../../vendor/three/build/three.core.js'; // by path: a worker has no import map
import { fbm, clamp, smooth } from '../core/util.js';

// strokes on a 0..1 x 0..1.6 cell (y up): polylines; a = arc [cx, cy, rx, ry, from, to] in degrees
const a = (cx, cy, rx, ry, f, t) => [...Array(11)].map((_, i) => { const q = (f + (t - f) * i / 10) * Math.PI / 180; return [cx + Math.cos(q) * rx, cy + Math.sin(q) * ry]; });
const GLYPH = {
  S: [[...a(.5, 1.2, .5, .4, 25, 270), ...a(.5, .4, .5, .4, 90, -155)]], L: [[[.02, 1.6], [.02, 0], [.95, 0]]], O: [[...a(.5, 1.15, .5, .45, 0, 180), ...a(.5, .45, .5, .45, 180, 360), [1, 1.15]]], P: [[[0, 0], [0, 1.6], [.5, 1.6], ...a(.55, 1.18, .45, .42, 90, -90), [0, .76]]],
  4: [[[.74, 0], [.74, 1.6], [0, .48], [1.02, .48]]], U: [[[0, 1.6], [0, .5], ...a(.5, .5, .5, .5, 180, 360), [1, 1.6]]], A: [[[0, 0], [.5, 1.6], [1, 0]], [[.2, .55], [.8, .55]]], T: [[[0, 1.6], [1, 1.6]], [[.5, 1.6], [.5, 0]]], C: [[...a(.5, 1.15, .5, .45, 30, 180), ...a(.5, .45, .5, .45, 180, 330)]], W: [[[0, 1.6], [.25, 0], [.5, 1.1], [.75, 0], [1, 1.6]]], Y: [[[0, 1.6], [.5, .8], [1, 1.6]], [[.5, .8], [.5, 0]]],
  H: [[[0, 0], [0, 1.6]], [[1, 0], [1, 1.6]], [[0, .82], [1, .82]]], E: [[[.95, 0], [0, 0], [0, 1.6], [.95, 1.6]], [[0, .82], [.8, .82]]], N: [[[0, 0], [0, 1.6], [1, 0], [1, 1.6]]], K: [[[0, 0], [0, 1.6]], [[1, 1.6], [0, .7], [1, 0]]], I: [[[.5, 0], [.5, 1.6]]], B: [[[0, .84], [.5, .84], ...a(.52, 1.22, .42, .38, -90, 90), [0, 1.6], [0, 0], [.5, 0], ...a(.54, .42, .46, .42, -90, 90)]],
};
const segs = [];
const line = (txt, cx, y, h, w, gap, r) => { const k = h / 1.6, W = [...txt].reduce((s, c) => s + (c === ' ' ? .7 : 1) * w + gap, -gap); let x = cx - W / 2; for (const c of txt) { for (const pl of GLYPH[c] || []) for (let i = 1; i < pl.length; i++) segs.push([x + pl[i - 1][0] * w, y + pl[i - 1][1] * k, x + pl[i][0] * w, y + pl[i][1] * k, r]); x += (c === ' ' ? .7 : 1) * w + gap; } };
line('SLOP', -.0445, -.036, .068, .0315, .0135, .0050); line('4U', .0905, -.036, .068, .0305, .0135, .0050);
line('CASTAWAY CAY', 0, .0535, .0125, .0088, .0042, .0013); line('THE UNSINKABLE STATE', 0, -.064, .0095, .0062, .0033, .0010);
const dist = (x, y) => { let d = 1; for (const [ax, ay, bx, by, r] of segs) { const m = r + .006; if ((x < ax - m && x < bx - m) || (x > ax + m && x > bx + m) || (y < ay - m && y < by - m) || (y > ay + m && y > by + m)) continue; const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)), e = Math.hypot(x - ax - dx * t, y - ay - dy * t) - r; if (e < d) d = e; } return d; };
const box = (x, y, w, h, r) => { const qx = Math.abs(x) - w + r, qy = Math.abs(y) - h + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
const HW = .15, HH = .075, holes = [[-.105, .0605], [.105, .0605], [-.105, -.0605], [.105, -.0605]];

export function build() {
  const nx = 380, ny = 190, pos = [], jc = [], uv = [], nor = [], idx = [], H = new Float32Array((nx + 1) * (ny + 1)), D = H.slice();
  const hAt = (x, y) => { const d = dist(x, y), rim = box(x, y, HW - .0065, HH - .0065, .010); let h = .0022 * smooth(.0011, -.0011, d) + .0016 * Math.exp(-((rim / .0017) ** 2)); for (const c of holes) h += .0006 * Math.exp(-(((Math.hypot((x - c[0]) / 1.5, y - c[1]) - .0052) / .0012) ** 2)); return [h, d]; };
  const bend = (x, y, h) => { // buckled by a long, hard life
    let z = .012 * Math.sin(x * 14 + .5) * (.6 + y * 3) + .010 * (fbm(x * 9 + 4, y * 9 + 2, 3) - .5) + h, k = clamp((x - y * .8 - .118) / .07); z += .030 * k * k; k = clamp((-x - y * 1.1 - .135) / .06); z -= .024 * k * k; const e = Math.hypot(x + .012, (y - .03) * 1.3); z -= .007 * Math.exp(-e * e / .0009); return [x * .985 - k * .003, y, z]; };
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { let x = (i / nx * 2 - 1) * HW, y = (j / ny * 2 - 1) * HH; const o = box(x, y, HW, HH, .012); if (o > 0) { const e = 1e-4, gx = box(x + e, y, HW, HH, .012) - o, gy = box(x, y + e, HW, HH, .012) - o, l = Math.hypot(gx, gy) || 1; x -= gx / l * o; y -= gy / l * o; } const [h, d] = hAt(x, y), n = j * (nx + 1) + i; H[n] = h; D[n] = d; const p = bend(x, y, h); pos.push(p[2], p[1], -p[0]); uv.push(x + .5, y + .5); }
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const n = j * (nx + 1) + i, s = Math.min(i, nx - i, j, ny - j) > 3 ? (H[n - 4] + H[n + 4] + H[n - 4 * (nx + 1)] + H[n + 4 * (nx + 1)]) / 4 : H[n]; jc.push(clamp(1 - Math.max(0, s - H[n]) * 420), clamp(.5 + (H[n] - s) * 300), smooth(.0006, -.0006, D[n]), .5); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = uv[(j * (nx + 1) + i) * 2] - .5, y = uv[(j * (nx + 1) + i) * 2 + 1] - .5; if (holes.some(c => Math.hypot((x - c[0]) / 1.5, y - c[1]) < .0034)) continue; const p = j * (nx + 1) + i; idx.push(p, p + 1, p + nx + 1, p + 1, p + nx + 2, p + nx + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('jc', new THREE.Float32BufferAttribute(jc, 4)); g.setAttribute('juv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
