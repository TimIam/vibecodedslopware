// What the Freezer Aisle is made of: three textures painted once (fractures, melt dishes, things frozen deep in the ice)
// and the GLSL that looks INTO ice instead of at it. Used by freezer_aisle-view.js. Browser only.
import * as THREE from 'three';
import { rng } from '../rng.js';
import { SHADOWS } from './freezer_aisle-held.js';

let data = null;                                       // painted once, kept for the next visit
const canvas = (w, h, bg = '#000') => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.lineCap = g.lineJoin = 'round'; return [c, g]; };

// One tile of ice. r: fractures (few, long, tapering, each with the sheet of light it lets in on one side), g: slow clouds,
// b: strings of bubbles, a: what a lake does under a boss: stars round the places it was hit, joined by rings.
function paintIce(N) {
  const r = rng(2501), [, g] = canvas(N, N), [, b] = canvas(N, N), [, s] = canvas(N, N), k = N / 1024;
  const wrap = (ctx, x0, y0, x1, y1, draw) => { for (const x of [-N, 0, N]) for (const y of [-N, 0, N]) { if (x1 + x < 0 || y1 + y < 0 || x0 + x > N || y0 + y > N) continue; ctx.setTransform(1, 0, 0, 1, x, y); draw(); } ctx.setTransform(1, 0, 0, 1, 0, 0); };
  const taper = (ctx, pts, w, al, tail = 0.12) => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); wrap(ctx, Math.min(...xs) - 60 * k, Math.min(...ys) - 60 * k, Math.max(...xs) + 60 * k, Math.max(...ys) + 60 * k, () => { ctx.strokeStyle = `rgba(255,255,255,${al})`; for (let i = 1; i < pts.length; i++) { const t = i / pts.length; ctx.lineWidth = Math.max(0.7, w * (1 - t) + w * tail); ctx.beginPath(); ctx.moveTo(...pts[i - 1]); ctx.lineTo(...pts[i]); ctx.stroke(); } }); };
  const walk = (x, y, a, len, bend) => { const pts = [[x, y]]; for (let d = 0; d < len; d += 30 * k) { a += (r() - 0.5) * bend; if (r() < 0.1) a += (r() - 0.5) * 1.1; x += Math.cos(a) * 30 * k; y += Math.sin(a) * 30 * k; pts.push([x, y]); } return pts; };
  const crack = (x, y, a, len, w, deep) => {
    const pts = walk(x, y, a, len, 0.34), sx = (r() - 0.5) * 80 * k, sy = (r() - 0.5) * 80 * k, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    wrap(g, Math.min(...xs) - 90 * k, Math.min(...ys) - 90 * k, Math.max(...xs) + 90 * k, Math.max(...ys) + 90 * k, () => { for (let q = 1; q <= 5; q++) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); for (let i = pts.length - 1; i >= 0; i--) { const t = q / 5 * (1 - i / pts.length); g.lineTo(pts[i][0] + sx * t, pts[i][1] + sy * t); } g.fill(); } });
    taper(g, pts, w * 3.2, 0.12); taper(g, pts, w, 0.95);
    if (deep) for (let q = 0; q < 3; q++) { const i = 2 + Math.floor(r() * (pts.length - 3)), p = pts[i], n = pts[i + 1] || pts[i - 1]; crack(p[0], p[1], Math.atan2(n[1] - p[1], n[0] - p[0]) + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.5), len * (0.16 + r() * 0.22), w * 0.55, 0); }
  };
  for (let i = 0; i < 4; i++) crack(r() * N, (i + r() * 0.6) / 4 * N, r() * 6.283, (420 + r() * 420) * k, (4 + r() * 3) * k, 1);
  for (let i = 0; i < 4; i++) {                        // the lake: hit here, once
    const x = (i % 2 + 0.25 + r() * 0.5) / 2 * N, y = ((i >> 1) + 0.25 + r() * 0.5) / 2 * N, n = r.int(7, 10), a0 = r() * 6.283, R = (150 + r() * 130) * k, ray = [];
    for (let j = 0; j < n; j++) { const p = walk(x, y, a0 + (j + (r() - 0.5) * 0.5) / n * 6.283, R * (0.7 + r() * 1.1), 0.22); ray.push(p); taper(s, p, 5.5 * k, 0.9); if (p.length > 5) { const q = p[4], m = p[5]; taper(s, walk(q[0], q[1], Math.atan2(m[1] - q[1], m[0] - q[0]) + (r() < 0.5 ? -0.6 : 0.6), R * 0.4, 0.3), 2.4 * k, 0.7); } }
    for (const d of [2, 4]) for (let j = 0; j < n; j++) { const p = ray[j][Math.min(d, ray[j].length - 1)], q = ray[(j + 1) % n][Math.min(d + (r() < 0.3 ? 1 : 0), ray[(j + 1) % n].length - 1)]; if (r() < 0.8) taper(s, [p, [(p[0] + q[0]) / 2 + (r() - 0.5) * 8 * k, (p[1] + q[1]) / 2 + (r() - 0.5) * 8 * k], q], 2.6 * k, 0.6, 0.6); }
    wrap(s, x - 60 * k, y - 60 * k, x + 60 * k, y + 60 * k, () => { const q = s.createRadialGradient(x, y, 0, x, y, 46 * k); q.addColorStop(0, 'rgba(255,255,255,0.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); s.fillStyle = q; s.fillRect(x - 60 * k, y - 60 * k, 120 * k, 120 * k); });
  }
  for (let i = 0; i < 26; i++) { let x = r() * N, y = r() * N, q = (3 + r() * r() * 11) * k; const n = r.int(4, 16), lean = (r() - 0.5) * 10; for (let m = 0; m < n; m++) { const X = x, Y = y, Q = Math.max(1.6, q); wrap(b, X - Q * 2, Y - Q * 2, X + Q * 2, Y + Q * 2, () => { const l = b.createRadialGradient(X, Y - Q * 0.2, Q * 0.1, X, Y, Q); l.addColorStop(0, 'rgba(255,255,255,0.16)'); l.addColorStop(0.75, 'rgba(255,255,255,0.34)'); l.addColorStop(1, 'rgba(255,255,255,0.05)'); b.fillStyle = l; b.beginPath(); b.ellipse(X, Y, Q, Q * 0.72, 0, 0, 7); b.fill(); b.fillStyle = 'rgba(255,255,255,0.95)'; b.beginPath(); b.arc(X - Q * 0.32, Y - Q * 0.26, Math.max(0.8, Q * 0.17), 0, 7); b.fill(); }); x += lean * k + (r() - 0.5) * 26 * k; y += (q * 2 + (8 + r() * 26) * k); q *= 0.8 + r() * 0.32; } }
  const lat = Float32Array.from({ length: 1024 }, () => r()), at = (i, j, m) => lat[((i % m + m) % m) + ((j % m + m) % m) * 32], sm = t => t * t * (3 - 2 * t);
  const cloud = (x, y, m) => { const i = Math.floor(x * m), j = Math.floor(y * m), u = sm(x * m - i), v = sm(y * m - j); return (at(i, j, m) * (1 - u) + at(i + 1, j, m) * u) * (1 - v) + (at(i, j + 1, m) * (1 - u) + at(i + 1, j + 1, m) * u) * v; };
  const A = g.getImageData(0, 0, N, N).data, B = b.getImageData(0, 0, N, N).data, L = s.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N * 4), q = 4, M = N / q, C = new Float32Array(M * M);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const u = x / M, v = y / M, X = u + (cloud(u, v, 5) - 0.5) * 0.17 + (cloud(u + 0.31, v + 0.7, 11) - 0.5) * 0.06, Y = v + (cloud(u + 0.43, v + 0.19, 5) - 0.5) * 0.17 + (cloud(u + 0.77, v + 0.11, 11) - 0.5) * 0.06; C[y * M + x] = (cloud(X, Y, 4) * 0.5 + cloud(X + 0.37, Y + 0.21, 9) * 0.3 + cloud(X, Y, 23) * 0.2) * 255; }      // (bent, or the squares it is made on would show)
  for (let y = 0, o = 0; y < N; y++) { const row = (y >> 2) * M, nx = ((y >> 2) + 1) % M * M, v = (y & 3) / 4; for (let x = 0; x < N; x++, o += 4) { const i = x >> 2, j = (i + 1) % M, w = (x & 3) / 4; out[o] = A[o]; out[o + 1] = (C[row + i] * (1 - w) + C[row + j] * w) * (1 - v) + (C[nx + i] * (1 - w) + C[nx + j] * w) * v; out[o + 2] = B[o]; out[o + 3] = L[o]; } }
  return out;
}
// What running water leaves on ice: shallow dishes with crisp ridges between them. r, g: the way the surface leans, b: the ridge, a: each dish its own shade.
function paintDishes(N) {
  const G = 6, r = rng(77), P = Array.from({ length: G * G }, () => [r() * 0.86 + 0.07, r() * 0.86 + 0.07, r()]), out = new Uint8Array(N * N * 4), sm = t => t * t * (3 - 2 * t), at = i => ((i % G) + G) % G;
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) {
    const u = x / N * G, v = y / N * G, i = Math.floor(u), j = Math.floor(v); let a = 99, b = 99, ax = 0, ay = 0, bx = 0, by = 0, c = 0, d2 = 0;
    for (let m = -1; m < 2; m++) for (let n = -1; n < 2; n++) { const p = P[at(j + m) * G + at(i + n)], dx = i + n + p[0] - u, dy = j + m + p[1] - v, d = dx * dx + dy * dy; if (d < a) { b = a; bx = ax; by = ay; d2 = c; a = d; ax = dx; ay = dy; c = p[2]; } else if (d < b) { b = d; bx = dx; by = dy; d2 = p[2]; } }
    const gap = Math.sqrt(b) - Math.sqrt(a), w = 0.5 + 0.5 * sm(Math.min(1, gap / 0.13)), e = Math.max(0, 1 - gap / 0.22);
    out[o] = 127.5 + (ax * w + bx * (1 - w)) * 150; out[o + 1] = 127.5 + (ay * w + by * (1 - w)) * 150; out[o + 2] = e * e * 255; out[o + 3] = (c * w + d2 * (1 - w)) * 255;
  }
  return out;
}
// Things held for later, 256 px each, as dark shapes in the upper half: only what a stranger names in two seconds. r: the shape,
// g: far softer (its shade in the ice), b: what still has its colour. In the lower half, all of its width, lies what is under the
// boss's lake: r the limbs that press against the ice, g its body and the far limbs, faded, b light caught on it, a its eyes.
export const HELD_AT = { panic: 0, coat: 1, cod: 2, hand: 3, push: 4, box: 5, squid: 6, yeti: 7 };
function paintShapes() {
  const [c, g] = canvas(1024, 1024), [cw, h] = canvas(1024, 1024), TAU = 6.2832;
  const cell = (i, fn) => { for (const q of [g, h]) { q.setTransform(120, 0, 0, 120, (i % 4) * 256 + 128, (i >> 2) * 256 + 128); q.strokeStyle = q.fillStyle = '#fff'; } fn(); };
  const bits = (q, i, name, dx = 0, dy = 0, k = 1, a = 0, only) => { const raw = atob(SHADOWS[name]), [t, u] = canvas(128, 128, null), d = u.createImageData(128, 128); for (let k = 0; k < 16384; k++) { d.data[k * 4] = d.data[k * 4 + 1] = d.data[k * 4 + 2] = 255; d.data[k * 4 + 3] = raw.charCodeAt(k >> 3) >> (7 - (k & 7)) & 1 ? 255 : 0; } u.putImageData(d, 0, 0); if (only) { u.globalCompositeOperation = 'destination-in'; only(u); } q.save(); q.setTransform(1, 0, 0, 1, (i % 4) * 256, (i >> 2) * 256); q.beginPath(); q.rect(2, 2, 252, 252); q.clip(); q.translate(128 + dx * 120, 128 + dy * 120); q.rotate(a); q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.drawImage(t, -128 * k, -128 * k, 256 * k, 256 * k); q.restore(); };
  const ball = (x, y, a, b = a) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); }, limb = (w, ...p) => { g.lineWidth = w; g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...q)); g.stroke(); };
  // a limb that tapers: from [x, y] through the points, as wide as w0 at its root and w1 at its tip
  const taper = (q, w0, w1, pts, each) => { const n = 90, P = [pts[0], ...pts, pts.at(-1)], m = pts.length - 1, at = t => { const u = Math.min(m - 1e-6, t * m), i = Math.floor(u), f = u - i, [a, b, c, d] = [P[i], P[i + 1], P[i + 2], P[i + 3]]; return [0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); }, L = [], R = [];
    for (let i = 0; i <= n; i++) { const t = i / n, a = at(t), b = at(Math.min(1, t + 0.01)), o = at(Math.max(0, t - 0.01)), l = Math.hypot(b[0] - o[0], b[1] - o[1]) || 1, nx = -(b[1] - o[1]) / l, ny = (b[0] - o[0]) / l, w = (w0 + (w1 - w0) * Math.pow(t, 0.72)) / 2; L.push([a[0] + nx * w, a[1] + ny * w]); R.push([a[0] - nx * w, a[1] - ny * w]); each?.(t, a, nx, ny, w); }
    q.beginPath(); [...L, ...R.reverse()].forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...p)); q.closePath(); q.fill(); };
  bits(g, 0, 'panic'); bits(g, 1, 'flee'); bits(g, 7, 'yeti');
  bits(h, 1, 'flee', 0, 0, 1, 0, u => u.fillRect(0, 34, 128, 47));      // she still has her red coat on
  cell(2, () => { g.save(); g.scale(0.92, 0.92); ball(0.04, 0, 0.66, 0.30); g.beginPath(); g.moveTo(-0.5, 0); g.quadraticCurveTo(-0.8, -0.1, -1.0, -0.42); g.quadraticCurveTo(-0.84, 0, -1.0, 0.40); g.quadraticCurveTo(-0.78, 0.12, -0.5, 0); g.fill(); g.beginPath(); g.moveTo(0.3, -0.22); g.quadraticCurveTo(0.0, -0.62, -0.34, -0.52); g.lineTo(-0.22, -0.2); g.fill(); g.beginPath(); g.moveTo(0.12, 0.22); g.lineTo(-0.14, 0.54); g.lineTo(-0.18, 0.2); g.fill(); g.fillStyle = '#000'; ball(0.46, -0.07, 0.045); limb(0.022, [0.27, -0.2], [0.21, 0.0], [0.27, 0.2]); limb(0.026, [0.69, 0.07], [0.56, 0.10]); g.restore(); });      // one cod, with an eye and a gill
  cell(3, () => { limb(0.30, [0.75, 0.95], [0.30, 0.28]); limb(0.34, [0.27, 0.22], [0.10, 0.0]); for (const [a, l] of [[-2.75, 0.52], [-2.38, 0.64], [-2.02, 0.66], [-1.65, 0.56]]) { const x = 0.12 + Math.cos(a) * 0.16, y = -0.02 + Math.sin(a) * 0.16; limb(0.115, [x, y], [x + Math.cos(a) * l * 0.55, y + Math.sin(a) * l * 0.55], [x + Math.cos(a + 0.12) * l, y + Math.sin(a + 0.12) * l]); } limb(0.13, [0.30, 0.10], [0.50, -0.14], [0.52, -0.32]); });      // a hand, right at the face of it
  bits(g, 4, 'push', 0.30, 0.1, 0.8); bits(g, 4, 'cart', -0.52, 0.26, 0.55);      // one still queueing
  // a box of fish fingers, tipped over: its lid stands open and the last four are on their way out
  cell(5, () => { for (const q of [g, h]) { q.save(); q.translate(-0.28, -0.22); q.rotate(0.5); q.fillRect(-0.5, -0.36, 0.95, 0.72); q.restore(); } g.save(); g.translate(-0.28, -0.22); g.rotate(0.5); g.beginPath(); g.moveTo(0.45, -0.36); g.lineTo(0.80, -0.62); g.lineTo(0.84, -0.53); g.lineTo(0.47, -0.22); g.fill(); g.restore(); h.save(); h.translate(-0.28, -0.22); h.rotate(0.5); h.fillStyle = '#000'; h.beginPath(); h.ellipse(-0.05, 0.02, 0.27, 0.14, 0, 0, 7); h.fill(); h.beginPath(); h.moveTo(-0.28, 0.02); h.lineTo(-0.44, -0.12); h.lineTo(-0.44, 0.16); h.fill(); h.restore(); for (const [x, y, a] of [[0.34, 0.16, 0.7], [0.52, 0.50, 1.25], [0.20, 0.62, 0.2], [0.70, 0.84, 1.9]]) for (const q of [g, h]) { q.save(); q.translate(x, y); q.rotate(a); q.beginPath(); q.roundRect(-0.17, -0.06, 0.34, 0.12, 0.03); q.fill(); q.restore(); } });
  cell(6, () => { g.beginPath(); g.moveTo(-0.1, -0.95); g.quadraticCurveTo(0.12, -0.80, 0.18, -0.62); g.lineTo(0.46, -0.52); g.quadraticCurveTo(0.34, -0.36, 0.22, -0.34); g.quadraticCurveTo(0.26, -0.1, 0.16, 0.08); g.lineTo(-0.34, 0.08); g.quadraticCurveTo(-0.46, -0.1, -0.42, -0.34); g.quadraticCurveTo(-0.54, -0.36, -0.66, -0.52); g.lineTo(-0.38, -0.62); g.quadraticCurveTo(-0.32, -0.80, -0.1, -0.95); g.fill(); for (let i = 0; i < 7; i++) { const x = -0.30 + i * 0.07, k = (i - 3) * 0.1; taper(g, 0.10, 0.03, [[x, 0.02], [x + k * 0.8, 0.34], [x + k * 2.2 + (i % 2 ? 0.05 : -0.05), 0.60], [x + k * 2.0, 0.92 - (i % 3) * 0.09]]); } g.fillStyle = '#000'; ball(-0.22, -0.06, 0.05, 0.035); ball(0.04, -0.06, 0.05, 0.035); });      // calamari, whole
  // ---- under the lake: -1..1 both ways. It lies on its back trail of arms, brow towards the far shore, and looks up
  const lake = q => { q.setTransform(512, 0, 0, 256, 512, 768); q.fillStyle = q.strokeStyle = '#fff'; }, [cl, l] = canvas(1024, 1024), [ce, e] = canvas(1024, 1024); for (const q of [g, h, l, e]) lake(q);      // g: near limbs, h: the rest, l: light, e: eyes
  for (const q of [h, l]) { q.save(); q.beginPath(); q.rect(-0.99, -0.97, 1.98, 1.94); q.clip(); }
  h.globalAlpha = 0.42; for (const [w, ...p] of [[0.17, [-0.34, -0.50], [-0.70, -0.52], [-0.82, -0.16], [-0.93, -0.30], [-0.95, -0.55]], [0.17, [0.30, -0.52], [0.62, -0.62], [0.86, -0.34], [0.80, -0.02], [0.93, 0.12]], [0.15, [-0.14, -0.30], [-0.20, 0.16], [0.02, 0.44], [-0.10, 0.76], [-0.28, 0.80]]]) taper(h, w, 0.02, p);
  h.globalAlpha = 0.74; { h.beginPath(); h.moveTo(-0.42, -0.30); h.bezierCurveTo(-0.52, -0.62, -0.34, -0.92, -0.06, -0.94); h.bezierCurveTo(0.24, -0.96, 0.46, -0.72, 0.40, -0.34); h.bezierCurveTo(0.34, -0.16, 0.20, -0.20, 0.10, -0.10); h.bezierCurveTo(0.02, -0.02, -0.08, -0.04, -0.14, -0.12); h.bezierCurveTo(-0.24, -0.20, -0.36, -0.14, -0.42, -0.30); h.fill(); }
  const cups = (a, b, side) => (t, p, nx, ny, w) => { if (t < a || t > b || Math.round(t * 90) % 4) return; const x = p[0] + nx * w * 0.52 * side, y = p[1] + ny * w * 0.52 * side, q = w * 0.34; l.globalAlpha = 0.55; l.lineWidth = q * 0.42; l.beginPath(); l.ellipse(x, y, q, q * 1.15, 0, 0, 7); l.stroke(); };
  taper(g, 0.20, 0.020, [[-0.22, -0.30], [-0.52, -0.06], [-0.48, 0.34], [-0.76, 0.52], [-0.88, 0.30], [-0.74, 0.18]], cups(0.10, 0.92, 1));
  taper(g, 0.19, 0.018, [[0.18, -0.30], [0.50, -0.14], [0.40, 0.30], [0.66, 0.60], [0.88, 0.50]], cups(0.10, 0.94, -1));
  h.globalAlpha = 0.80; taper(h, 0.17, 0.018, [[0.04, -0.22], [0.26, 0.10], [0.62, 0.24], [0.42, 0.70], [0.16, 0.74], [0.12, 0.56]]);      // (crosses under the near one)
  { const r = rng(808), halo = (t, p, nx, ny, w) => { for (const q of [-1, 1]) for (let k = 0; k < 2; k++) { const d = w * (1.12 + r() * 0.75); l.globalAlpha = 0.16 + 0.34 * r(); l.beginPath(); const b = 0.004 + r() * r() * 0.012; l.ellipse(p[0] + nx * d * q, p[1] + ny * d * q, b, b * 1.4, 0, 0, 7); l.fill(); } }; taper({ beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {} }, 0.20, 0.020, [[-0.22, -0.30], [-0.52, -0.06], [-0.48, 0.34], [-0.76, 0.52], [-0.88, 0.30], [-0.74, 0.18]], halo); }      // air that never got out from under it
  // a brow like a shelf, scars across it, and under it two eyes with slits in them
  l.globalAlpha = 0.5; l.lineCap = 'round'; for (const [w, ...p] of [[0.020, [-0.32, -0.52], [-0.20, -0.46], [-0.05, -0.38]], [0.020, [0.30, -0.54], [0.19, -0.47], [0.05, -0.38]], [0.009, [-0.20, -0.82], [-0.10, -0.70], [-0.13, -0.56]], [0.009, [0.10, -0.86], [0.16, -0.72], [0.12, -0.62]], [0.008, [0.20, -0.80], [0.25, -0.70], [0.22, -0.62]]]) taper(l, w, 0.004, p);
  for (const q of [-1, 1]) { const x = q < 0 ? -0.19 : 0.175, y = -0.385; e.save(); e.translate(x, y); e.scale(1, 1.25); e.rotate(q * -0.42); e.beginPath(); e.moveTo(-0.082, 0); e.quadraticCurveTo(0, -0.052, 0.082, 0); e.quadraticCurveTo(0, 0.050, -0.082, 0); e.fill(); e.fillStyle = '#000'; e.beginPath(); e.ellipse(0, 0, 0.010, 0.030, 0, 0, 7); e.fill(); e.restore(); }
  for (const q of [h, l]) q.restore();
  // softened by drawing small and large again (no canvas filter: Safari has none)
  const soft = (src, w) => { const [a, ga] = canvas(w, w), [, gb] = canvas(1024, 1024); ga.imageSmoothingQuality = gb.imageSmoothingQuality = 'high'; ga.drawImage(src, 0, 0, w, w); gb.drawImage(a, 0, 0, 1024, 1024); return gb.getImageData(0, 0, 1024, 1024).data; };
  const A = soft(c, 512), B = soft(c, 64), W = soft(cw, 256), S = soft(cl, 512), Y = soft(ce, 512), out = new Uint8Array(1024 * 1024 * 4), half = out.length / 2;
  for (let o = 0; o < out.length; o += 4) { const low = o >= half; out[o] = A[o]; out[o + 1] = low ? W[o] : B[o]; out[o + 2] = low ? S[o] : W[o]; out[o + 3] = low ? Y[o] : 0; }
  return out;
}
export const SIGNS = { frozen: [0, 0], held: [0, 1], door: [1, 0], month: [1, 1] };         // cells of the sign sheet, 2 x 2
function paintSigns() {
  const [c, g] = canvas(512, 256); g.textAlign = 'center'; g.textBaseline = 'middle';
  const put = (x, y, bg, fg, lines) => { g.fillStyle = bg; g.fillRect(x, y, 256, 128); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(x + 7, y + 7, 242, 114); g.fillStyle = fg; for (const [t, dy, s] of lines) { g.font = `900 ${s}px "Arial Black", Arial, sans-serif`; g.fillText(t, x + 128, y + 64 + dy, 226); } };
  put(0, 0, '#0d4f8c', '#eaf8ff', [['FROZEN', 2, 58]]); put(0, 128, '#f2efe2', '#a3231c', [['HELD', -26, 44], ['FOR LATER', 26, 34]]);
  put(256, 0, '#f3c53a', '#1d1a16', [['KEEP DOOR', -24, 36], ['CLOSED', 24, 46]]); put(256, 128, '#f6f2ea', '#27507e', [['EMPLOYEE', -26, 36], ['OF THE MONTH', 20, 28]]);
  return c;
}

export function iceTextures(ctx) {
  const N = ctx.low ? 512 : 1024; if (!data || data.N !== N) data = { N, ice: paintIce(N), dishes: paintDishes(ctx.low ? 256 : 512), shapes: paintShapes(), signs: paintSigns() };
  const tex = (d, w, h, wrap) => { const t = ctx.keep(new THREE.DataTexture(d, w, h)); t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ctx.low ? 2 : 6; t.needsUpdate = true; return t; };
  const signs = ctx.keep(new THREE.CanvasTexture(data.signs)); signs.colorSpace = THREE.SRGBColorSpace; signs.anisotropy = 4;
  return { uIce: { value: tex(data.ice, N, N, true) }, uDish: { value: tex(data.dishes, ctx.low ? 256 : 512, ctx.low ? 256 : 512, true) }, uShapes: { value: tex(data.shapes, 1024, 1024, false) }, uBoss: { value: new THREE.Vector4(0, 0, 1, 0) }, uCab: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, signs };
}

// GLSL for every ice material here. Goes into both shaders, so nothing in it may use a derivative.
// All of it works on the point p on the surface, its normal n (world) and e, the way to the eye.
export const ICE_GLSL = /* glsl */`
  uniform sampler2D uIce, uDish, uShapes, uSnowM; uniform vec4 uBoss, uCab[4];
  // metres from p to the snow that lies round the things that stand here and along the walls (minus: on it). It is the floor's own
  // snow, so a drift and the ground under it are one, and it ends once
  float iceSnowy(vec2 p) { return texture2D(uSnowM, caveUv(p)).r * 4.0 - 1.5; }
  const vec3 ICE_DEEP = vec3(0.0016, 0.0085, 0.024), ICE_BLUE = vec3(0.005, 0.056, 0.138), ICE_TURQ = vec3(0.018, 0.34, 0.42);
  vec3 iceEye(vec3 p) { return isOrthographic ? normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])) : normalize(cameraPosition - p); }
  float iceLum(vec3 c) { return dot(c, vec3(0.22, 0.55, 0.23)); }
  // the freezers' tubes, the four nearest: they stutter, and the snow in front of them with them (x, z, how bright)
  vec3 iceCab(vec3 p) { float s = 0.0; for (int i = 0; i < 4; i++) { vec2 d = p.xz - uCab[i].xy; s += uCab[i].z / (1.0 + dot(d, d) * 0.55); } return vec3(0.30, 0.78, 1.0) * s * smoothstep(3.4, 1.0, p.y); }
  // curtains of light, as they hang over the point q of the ground: a sharp hem, rays going up from it, green to violet
  vec3 iceAurora(vec2 q) {
    float a = dot(q, vec2(0.83, 0.56)), b = dot(q, vec2(-0.56, 0.83)), d = a * 0.17 + sin(b * 0.15 + caveNoise(q * 0.06 + uTimeC * 0.02) * 6.0) * 0.55 + caveNoise(q * 0.12 - uTimeC * 0.04) * 1.1 - uTimeC * 0.135, i = floor(d), f = d - i;
    float hem = smoothstep(0.0, 0.17, f) * pow(1.0 - f, 1.9), rays = 0.45 + 0.55 * caveNoise(vec2(b * 1.6 + i * 7.0 + uTimeC * 0.55, f * 1.4)) + 0.25 * caveNoise(vec2(b * 5.0 - uTimeC * 0.2, i)), on = smoothstep(0.34, 0.66, caveNoise(vec2(b * 0.09 + uTimeC * 0.03, i * 5.3)));
    return 0.82 * mix(mix(vec3(0.03, 0.95, 0.50), vec3(0.03, 0.62, 0.85), smoothstep(0.1, 0.4, f)), vec3(0.42, 0.16, 0.95), smoothstep(0.35, 0.8, f)) * hem * rays * on;
  }
  // what the ice sees overhead from p looking along d: strongest over the boss's lake
  vec3 iceSky(vec3 p, vec3 d) {
    float up = max(d.y, 0.0), boss = smoothstep(uBoss.z * 1.1, uBoss.z * 0.7, distance(p.xz, uBoss.xy)); vec3 a = iceAurora(p.xz + d.xz / max(up, 0.16) * 8.0);
    return vec3(0.002, 0.009, 0.022) + a * smoothstep(0.02, 0.35, up) * mix(0.20, 0.85, boss);
  }
  // cracks (r), clouds (g), bubbles (b) inside something round: seen from the side it faces
  vec3 iceIn(vec3 q, vec3 n, float s) { vec3 w = pow(abs(n), vec3(3.0)) + vec3(0.001); w /= w.x + w.y + w.z; vec3 c = texture2D(uIce, q.zy * s).rgb * w.x + texture2D(uIce, q.xy * s).rgb * w.z; return w.y > 0.05 ? c + texture2D(uIce, q.xz * s).rgb * w.y : c / max(0.001, w.x + w.z); }
  // what a lump of ice sends back: L is the lamp light that reaches it, thin 0..1 how much gets through
  vec3 iceBody(vec3 p, vec3 n, vec3 e, vec3 L, float thin) {
    vec3 d = normalize(-e * 0.8 - n * 0.75); float ne = max(dot(n, e), 0.0), lum = iceLum(L);
    vec3 a = iceIn(p + d * 0.12, n, 0.42), b = iceIn(p + d * 0.6, n, 0.27); float cloud = b.g * 0.65 + a.g * 0.35, milk = smoothstep(0.35, 0.75, cloud + thin * 0.25);
    vec3 c = mix(ICE_DEEP, ICE_BLUE, smoothstep(0.3, 0.75, cloud)) * (0.6 + 0.8 * thin);
    c += ICE_TURQ * lum * (0.18 + 0.95 * milk) * (0.35 + 0.95 * thin) + L * vec3(0.07, 0.10, 0.085) * (0.35 + 0.7 * thin + 0.4 * cloud);
    c += vec3(0.30, 0.72, 0.85) * (a.r * 0.10 + b.r * 0.12 + a.b * 0.30) * (0.012 + lum * 0.5);
    return c + pow(max(0.0, 1.0 - ne), 3.0) * (vec3(0.006, 0.045, 0.078) + vec3(0.2, 0.6, 0.7) * lum * 0.6 + L * 0.12);
  }
  // A crack is a plane that goes in at a slant: a thin bright edge (x), and a milky sheet beside it (y) that slides about as
  // one passes. uv: metres along the wall and up it, sh: how far things slide for each metre they lie deep. At most one in 'per' metres.
  vec2 iceCrack(vec2 uv, vec2 sh, float per) {
    float id = floor(uv.x / per), h = caveHash(vec2(id, 41.0)); if (h < 0.4) return vec2(0.0);
    float a = (fract(h * 57.0) - 0.5) * 1.7, len = 1.1 + fract(h * 71.0) * 1.3; vec2 d = uv - vec2((id + 0.5 + (fract(h * 9.1) - 0.5) * 0.3) * per, 1.0 + fract(h * 23.0) * 1.7), T = vec2(sin(a), cos(a)), N = vec2(cos(a), -sin(a));
    float al = dot(d, T), w = dot(d, N) + (caveNoise(vec2(al * 1.1, h * 90.0)) - 0.5) * 0.8 + (caveNoise(vec2(al * 4.3, h * 70.0)) - 0.5) * 0.18, tap = smoothstep(len, len * 0.2, abs(al)); if (tap < 0.01) return vec2(0.0);
    float z = w / ((h > 0.7 ? 0.62 : -0.62) - dot(sh, N) * 0.8), far = 0.85 * tap; return vec2(smoothstep(0.016 * tap + 0.004, 0.0, abs(w)) * tap, step(0.0, z) * smoothstep(far, 0.0, z) * tap * (0.35 + 0.65 * caveNoise(vec2(al * 2.6 + z * 3.0, z * 7.0 + h * 9.0)))); }
  // something dark, held in a cell of the sheet of shapes: q in -0.5 .. 0.5 (y down), k which. x: the shape, y: its shade, z: warm
  vec3 iceHeld(vec2 q, float k) { return max(abs(q.x), abs(q.y)) < 0.494 ? texture2D(uShapes, (vec2(mod(k, 4.0), floor(k / 4.0)) + q + 0.5) / 4.0).rgb : vec3(0.0); }
  // what lies under the lake: q -1 .. 1 both ways
  vec4 iceLake(vec2 q) { return max(abs(q.x), abs(q.y)) < 0.985 ? texture2D(uShapes, vec2(q.x * 0.5 + 0.5, 0.75 + q.y * 0.25)) : vec4(0.0); }
  float iceSpark(vec3 p, vec3 e) { vec2 g = p.xz * 13.0 + p.y * 5.0, i = floor(g); float h = caveHash(i); return step(0.93, h) * smoothstep(0.17, 0.05, length(fract(g) - vec2(0.3 + 0.4 * fract(h * 91.0), 0.3 + 0.4 * fract(h * 57.0)))) * 2.0 * pow(max(0.0, sin(h * 7000.0 + dot(e.xz, vec2(31.0, 47.0)) + p.y + uTimeC * 0.9)), 14.0); }
  // Snow, in three clear scales: drifts some metres across (light and shade, not colour), ripples the wind has left in patches
  // (gRip: only where the caller asks for them), and grain close to the eye. n: the way it faces. packed: 0 powder .. 1 worn hard.
  float gRip = 0.0, gSnow = 0.0;                                     // gSnow: how much of this point is snow: SNOW_LIGHT reads it
  float snowDrift(vec2 p) { return caveNoise(p * 0.26 + 2.0) * 0.80 + caveNoise(p * 0.66 + 9.0) * 0.26; }
  vec3 snowAt(vec2 p, float near, float packed, out vec3 n) {
    float h = snowDrift(p); vec2 g = vec2(snowDrift(p + vec2(0.35, 0.0)) - h, snowDrift(p + vec2(0.0, 0.35)) - h) / 0.35, dir = vec2(0.87, 0.49);
    // a ripple: a long soft slope to the wind and a short dark one behind it. They wander, crowd and spread, and every one of them ends somewhere
    float m = gRip * smoothstep(0.54, 0.72, caveNoise(p * 0.33 + 40.0) + (caveNoise(p * 1.4) - 0.5) * 0.24) * (1.0 - packed);
    if (m > 0.01) { vec2 w = vec2(caveNoise(p * 0.42 + 3.0), caveNoise(p * 0.42 + 23.0)) - 0.5; float a = dot(p, vec2(-dir.y, dir.x)), th = dot(p + w * 2.4, dir) * 2.3 + (caveNoise(p * vec2(1.1, 0.9) + 17.0) - 0.5) * 1.3, f = fract(th), id = th - f; m *= smoothstep(0.36, 0.62, caveNoise(vec2(a * 0.95 + id * 5.3, id * 3.7))) * (0.6 + 0.8 * caveNoise(p * 2.3));
      g += dir * m * (0.030 * smoothstep(0.0, 0.25, f) * smoothstep(0.66, 0.4, f) - 0.17 * smoothstep(0.58, 0.76, f) * smoothstep(1.0, 0.84, f)); }
    if (near > 0.01) { vec2 q = mat2(0.80, 0.60, -0.60, 0.80) * p * 31.0 + caveNoise(p * 6.0) * 3.0; float a = caveNoise(q); g += (vec2(caveNoise(q + vec2(0.7, 0.0)), caveNoise(q + vec2(0.0, 0.7))) - a) * 0.30 * near; q = p * 9.0; a = caveNoise(q); g += (vec2(caveNoise(q + vec2(0.6, 0.0)), caveNoise(q + vec2(0.0, 0.6))) - a) * 0.35 * near; }
    n = normalize(vec3(-g.x, 1.0, -g.y)); float sh = smoothstep(0.66, 0.97, dot(n, vec3(-0.47, 0.83, -0.30)));
    vec3 c = vec3(0.30, 0.405, 0.50) * (0.80 + 0.30 * h) * (0.52 + 0.62 * sh);
    return mix(c, vec3(0.13, 0.235, 0.31) * (0.8 + 0.4 * caveNoise(p * 5.0)), packed); }
  vec3 snowCol(vec2 p, float k) { vec3 n; return snowAt(p, 0.0, 0.0, n) * clamp(1.0 + k * 1.2, 0.4, 1.5); }
  // Lamplight on snow. Snow takes little of a flame's colour: right under a lamp it is a pale peach, near white; a step
  // further it is white with blue in it already, and in the shade it is blue. It is never tan: that would be sand.
  // (on the roof of it all there is no lamp, only what leaks up: gCold keeps that blue)
  float gCold = 0.0;
  vec3 snowHue(vec3 c) { float l = iceLum(c), x = (1.0 - gCold) * (c.r - c.b) / max(c.r + c.b, 1e-4); vec3 t = mix(vec3(0.42, 1.02, 1.72), vec3(0.68, 1.03, 1.34), smoothstep(0.010, 0.13, l)); t = mix(t, vec3(1.24, 0.97, 0.72), smoothstep(0.34, 0.80, l) * smoothstep(0.10, 0.50, x)); return mix(mix(c, t * l, smoothstep(-0.42, -0.06, x)), l * vec3(0.46, 1.04, 1.62), gCold); }
  // how much of that light and of its own white the snow keeps, r metres in from the edge: it is night there within three steps
  float iceNight(float r) { return mix(0.075, 1.0, exp(-pow(max(r - 0.15, 0.0) * 0.62, 1.35))); }
  // a band of the lights overhead that wanders over the ground of the rooms, a good metre a second (p: where, r: metres to the rock)
  vec3 iceBand(vec2 p, float r) { float a = dot(p, vec2(0.80, 0.60)) * 0.40 + (caveNoise(p * 0.16 + 3.0) - 0.5) * 2.6 - uTimeC * 0.52, k = pow(0.5 + 0.5 * sin(a), 5.0), v = dot(p, vec2(-0.60, 0.80)); if (k < 0.01) return vec3(0.0);
    return mix(vec3(0.03, 0.85, 0.52), vec3(0.10, 0.42, 1.0), 0.5 + 0.5 * sin(a * 0.5 + v * 0.2)) * k * (0.35 + 0.9 * caveNoise(vec2(v * 1.5 + uTimeC * 0.5, a))) * smoothstep(1.4, 3.6, r) * smoothstep(uBoss.z, uBoss.z * 1.3, distance(p, uBoss.xy)); }
  // The light in the ice is never still: slow waves of it go through the glacier, all of one mind, some 14 m from crest to crest
  float iceWave(vec2 p) { return 1.0 + 0.36 * sin(dot(p, vec2(0.36, 0.27)) - uTimeC * 1.08 + caveNoise(p * 0.12) * 2.2); }
  // Before the hero (a: metres towards the camera, s: to the side) nothing of the rock stands over the line from his boots to the eye.
  float iceBy(vec2 q) { vec2 d = q - uHero.xy; return uCut * smoothstep(2.9, 1.1, abs(dot(d, vec2(-uCam.y, uCam.x)))) * smoothstep(-0.7, -0.1, dot(d, uCam)); }
  float iceClear(vec2 q, float h) { return mix(h, min(h, max(0.07, (dot(q - uHero.xy, uCam) - 0.45) * uPitch * 0.85)), iceBy(q)); }
  // caveCut, eased along the wall: no spikes and no folds where its height changes. A thin rib between two ways is one low ridge.
  float iceCut(vec2 n, vec2 p) { if (uCut < 0.004) return 1.0; vec2 t = vec2(-n.y, n.x) * 1.15; float c = caveCut(n, p) * 0.34 + (caveCut(n, p + t) + caveCut(n, p - t)) * 0.22 + (caveCut(n, p + t * 2.1) + caveCut(n, p - t * 2.1)) * 0.11; vec2 in_ = p - uCam * 1.1; c = max(c, caveCut(n, in_) * smoothstep(-0.35, -0.95, caveField(in_).r)); return mix(1.0, mix(c, min(c, 0.27), smoothstep(-1.55, -0.95, caveField(p - n * 1.8).r)), uCut); c = iceClear(p, c * uWallH) / uWallH; return c; }`;
export const SNOW_LIGHT = '{ float sl = iceLum(reflectedLight.directSpecular); reflectedLight.directSpecular = mix(reflectedLight.directSpecular, sl * vec3(0.96, 1.0, 1.03), 0.80); } if (gSnow > 0.01) { vec3 sD = reflectedLight.indirectDiffuse + reflectedLight.directDiffuse; reflectedLight.indirectDiffuse += (snowHue(sD) - sD) * gSnow; } reflectedLight.directSpecular = clamp(reflectedLight.directSpecular, vec3(0.0), vec3(4.0)); reflectedLight.directDiffuse = clamp(reflectedLight.directDiffuse, vec3(0.0), vec3(8.0)); reflectedLight.indirectDiffuse = clamp(reflectedLight.indirectDiffuse, vec3(-4.0), vec3(8.0)); reflectedLight.indirectSpecular = clamp(reflectedLight.indirectSpecular, vec3(0.0), vec3(4.0));';
// Things that stand in front of the hero are lowered like the walls are: those with a wall behind them by the way it faces,
// those in the open by where the hero is. Vertex GLSL: iceLow() is how much of the height stays.
export const LOW_GLSL = /* glsl */`
  varying float vStump;
  float iceLow(vec2 q) {
    vec3 f = caveField(q); vec2 g = vec2(caveField(q + vec2(0.6, 0.0)).r - caveField(q - vec2(0.6, 0.0)).r, caveField(q + vec2(0.0, 0.6)).r - caveField(q - vec2(0.0, 0.6)).r);
    float w = f.r < 2.4 && dot(g, g) > 0.01 ? iceCut(normalize(g), q - normalize(g) * max(0.0, f.r - 0.1)) : 1.0; vec2 h = q - uHero.xy; float a = dot(h, uCam), s = abs(dot(h, vec2(-uCam.y, uCam.x)));
    return min(max(w, 0.16), mix(1.0, 0.24, uCut * smoothstep(0.2, 1.0, a) * smoothstep(7.5, 5.5, a) * smoothstep(2.2, 1.3, s)));
  }`;
// A spike in the way is cut down to a stump with snow on it (squeezed, it would be a tent); anything else is lowered.
export const LOWV = 'transformed.y *= iceLow(instanceMatrix[3].xz); vStump = 0.0;', CLIPV = '{ float k = iceLow(instanceMatrix[3].xz), top = 0.42 + k * k * 11.0, y = transformed.y; vStump = 0.0; if (k < 0.98 && y > top) { float fa = floor(atan(transformed.z, transformed.x) * 1.4 + instanceMatrix[3].x); transformed.y = top + min(0.3, (y - top) * 0.10) + 0.34 * fract(fa * 0.37 + instanceMatrix[3].z) * step(0.12, length(transformed.xz)); vStump = 1.0; } }';
// Whatever stands between the eye and the hero, or right before the eye, goes away as a whole. aR: how wide the thing is.
export const NEARV = /* glsl */`
  vAway = 1.0;
  #ifdef USE_INSTANCING
    if (!isOrthographic) { vec2 o = instanceMatrix[3].xz - cameraPosition.xz, ab = uHero.xy - cameraPosition.xz; float l = length(ab), R = aR * length(instanceMatrix[0].xyz); if (l > 1.2) { float t = dot(o, ab) / (l * l); vAway = min(smoothstep(0.05, 0.45, length(o - ab * clamp(t, 0.0, 1.0)) - R + smoothstep(0.75, 1.1, t) * 3.0), smoothstep(1.1, 1.6, length(o) - R)); } }
  #endif
`;
// The glacier's back, seen from above: level with the lip at the edge, then a low swell. Nothing on it ever hides the ground behind it.
export const TOP_GLSL = /* glsl */`
  vec2 iceUp(vec2 q) { vec2 g = vec2(0.0); for (int i = 1; i < 4; i++) { float s = float(i) * 0.9; g += vec2(caveField(q + vec2(s, 0.0)).r - caveField(q - vec2(s, 0.0)).r, caveField(q + vec2(0.0, s)).r - caveField(q - vec2(0.0, s)).r) / (6.0 * s); } return g; }
  // The back of the glacier d metres in from its edge. h1: how high the edge there is, h2: the edge across, T: how thick the ice
  // is between them. A thick piece goes down to a low swell; a thin one is a single ridge of snow from lip to lip, never a hollow.
  // Its crest is off the middle: o says to which side, -1 .. 1, seen from the nearest edge.
  float iceRib(float T) { return smoothstep(10.4, 8.4, T); }
  float iceCrest(vec2 n1) { return 0.5 + 0.17 * clamp(dot(n1, vec2(0.94, 0.34)) * 3.0, -1.0, 1.0); }
  float iceBack(float d, float h1, float h2, float T, float sw, float w0) {
    float w = clamp(d / max(T, 0.3), 0.0, 1.0), up = min(w / w0, (1.0 - w) / (1.0 - w0)), rib = mix(h1, h2, smoothstep(0.0, 1.0, w)) + min(0.95, 0.10 + T * 0.17) * mix(0.35, 1.0, min(1.0, max(h1, h2) / uWallH)) * (up * 0.75 + 0.25 * (1.0 - (1.0 - up) * (1.0 - up)));
    return mix(mix(h1, sw, smoothstep(0.35, mix(2.2, 4.2, h1 / uWallH), d)), rib, iceRib(T)); }
  float iceSwell(vec2 q, float d) { return 0.78 + (caveNoise(q * 0.3) * 0.9 + caveNoise(q * 0.8) * 0.3 - 0.35) * smoothstep(6.2, 4.4, d); }
  // the height at q and the way it faces. n1, p1: the nearest edge, p2: the one across (across() in freezer_aisle-view.js)
  float backHere(vec2 q, vec2 n1, vec2 p1, vec2 p2, float d, float T, out vec3 N) {
    float w0 = iceCrest(n1), h1 = iceCut(n1, p1) * uWallH, h2 = T < 10.4 ? iceCut(normalize(p2 - q + 1e-4), p2) * uWallH : h1, sw = iceSwell(q, d), a = iceBack(max(d - 0.2, 0.0), h1, h2, T, sw, w0), b = iceBack(d + 0.2, h1, h2, T, sw, w0), s = (b - a) / (min(d, 0.2) + 0.2); vec2 t = vec2(-n1.y, n1.x);
    float al = (iceCut(n1, p1 + t * 0.7) * uWallH - h1) / 0.7 * smoothstep(3.0, 0.0, d), far = smoothstep(1.0, 3.5, d); vec2 g = clamp(-n1 * s + t * al, -1.6, 1.6) + vec2(iceSwell(q + vec2(0.4, 0.0), d) - sw, iceSwell(q + vec2(0.0, 0.4), d) - sw) * 2.5 * far;
    N = normalize(vec3(-g.x, 1.0, -g.y)); return iceClear(q, iceBack(d, h1, h2, T, sw, w0)); }
  // Its snow: packed by the wind into long low ridges, blue, bright only along the lip. gVein: light that comes up out of a crack.
  // gThick: how thick the ice is here (a thin piece has no night in its middle), gCrest: how far up to its crest, 0 .. 1
  vec3 gVein = vec3(0.0); float gThick = 14.0, gCrest = 0.0;
  vec3 backSnow(vec2 p, float r, vec3 up, out vec3 wn) {
    vec3 sN, c = snowAt(p, 0.0, 0.0, sN); float rib = iceRib(gThick), a = dot(p, vec2(0.87, 0.49)), v = dot(p, vec2(-0.49, 0.87)) + (caveNoise(p * 0.5) - 0.5) * 1.4, q = caveNoise(vec2(a * 0.55, v * 2.3)) + 0.4 * caveNoise(vec2(a * 1.7, v * 6.1)), q2 = caveNoise(vec2(a * 0.55, v * 2.3 + 0.3)) + 0.4 * caveNoise(vec2(a * 1.7, v * 6.1 + 0.35)); gCold = 0.80;
    wn = normalize(up + vec3(sN.x, 0.0, sN.z) * 0.8 + vec3(-0.49, 0.0, 0.87) * (q - q2) * 0.85);
    // the lip: a slab the wind has laid, 0.4 to 0.8 m wide, that has broken off along straight edges; here and there a block of it is gone. A second, older one lies further in
    vec2 g = vec2(caveField(p + vec2(0.35, 0.0)).r - caveField(p - vec2(0.35, 0.0)).r, caveField(p + vec2(0.0, 0.35)).r - caveField(p - vec2(0.0, 0.35)).r); g /= max(length(g), 0.2);
    vec4 d1 = texture2D(uDish, p / 5.4 + 0.13), d2 = texture2D(uDish, p / 8.8 + 0.57); float torn = smoothstep(0.36, 0.60, caveNoise(p * 0.27 + 5.0)), cut = smoothstep(0.60, 0.70, caveNoise(p * 0.085 + 3.0)) * (1.0 - rib), f1 = 0.18 + 1.05 * smoothstep(0.25, 0.75, caveNoise(p * 0.42 + 11.0)) - 0.9 * smoothstep(0.66, 0.74, caveNoise(p * 0.62 + 71.0)) + (d1.a - 0.5) * mix(0.10, 0.62, torn) + (caveNoise(p * 1.9) - 0.5) * 0.22 - r, f2 = 1.55 + 0.9 * caveNoise(p * 0.22 + 31.0) + (d2.a - 0.5) * 0.8 + (caveNoise(p * 1.3) - 0.5) * 0.35 - r + 9.0 * smoothstep(0.42, 0.30, caveNoise(p * 0.17 + 77.0)); // (one wall in four has broken along such a line; the rest is one bank of packed snow)
    float s1 = smoothstep(-0.15, -0.11, f1) * smoothstep(0.015, -0.015, f1) * cut, s2 = cut * smoothstep(-0.13, -0.09, f2) * smoothstep(0.015, -0.015, f2), under = cut * (smoothstep(-0.65, -0.12, f1) * step(f1, -0.11) + smoothstep(-0.55, -0.10, f2) * step(f2, -0.09) * 0.8), rim = cut * (smoothstep(0.07, 0.02, abs(f1 - 0.03)) + smoothstep(0.06, 0.02, abs(f2 - 0.03)) * 0.6), top = cut * step(0.0, f1), pack = smoothstep(-0.35, 0.10, f1) * (1.0 - cut), nt = mix(iceNight(r), 0.80, rib), clods = smoothstep(0.56, 0.72, caveNoise(p * 2.7 + 9.0) * 0.6 + caveNoise(p * 6.3) * 0.4) * (1.0 - pack);
    wn = normalize(mix(wn, vec3(-g.x * 1.5, 0.55, -g.y * 1.5) + vec3((d1.r - 0.5) * 0.8, 0.0, (d1.g - 0.5) * 0.8), max(s1, s2 * 0.8))); wn = normalize(wn + vec3(d1.r - 0.5, 0.0, d1.g - 0.5) * 0.22 * top);
    // seldom a crack, where a slab leans out: it wanders in from the edge, forks, and ends; light from below in it, snow on the lip it left
    float on = smoothstep(0.64, 0.72, caveNoise(p * 0.11 + 14.0)), c1 = r - 1.5 - (caveNoise(p * 0.40) - 0.5) * 2.6 - (caveNoise(p * 2.1) - 0.5) * 0.34 - (caveNoise(p * 6.0) - 0.5) * 0.09, c2 = c1 + (caveNoise(p * 0.55 + 31.0) - 0.44) * 1.8, hw = 0.15 * smoothstep(0.32, 0.72, caveNoise(p * 0.7 + 3.0)) * on, h2 = hw * 0.55 * smoothstep(0.35, 0.6, caveNoise(p * 0.8 + 50.0));
    float k1 = smoothstep(hw, hw * 0.6, abs(c1)) * step(0.015, hw), k2 = smoothstep(h2, h2 * 0.5, abs(c2)) * step(0.015, h2), cr = max(k1, k2), lee = smoothstep(0.16, 0.0, abs(c1 - hw - 0.07)) * step(0.015, hw) * (1.0 - cr);
    gVein = vec3(0.004, 0.105, 0.145) * cr * (0.35 + 0.9 * smoothstep(-hw, hw, c1)) * smoothstep(0.02, 0.12, hw) + vec3(0.004, 0.090, 0.125) * max(s1, s2 * 0.7) * mix(0.35, 1.0, smoothstep(0.4, 0.7, caveNoise(p * 0.9 + 17.0)));
    float cr0 = rib * smoothstep(0.80, 0.97, gCrest + (caveNoise(p * 2.1) - 0.5) * 0.10);      // the crest: the one bright line on it
    return c * (0.30 + 0.92 * smoothstep(0.05, 1.0, dot(wn, vec3(-0.47, 0.83, -0.30)))) * nt * (1.0 + 0.30 * cr0 + 0.16 * pack * (0.4 + q) - 0.20 * clods) * (1.0 - 0.85 * cr) * (1.0 - 0.38 * clamp(under, 0.0, 1.0)) * (1.0 + 0.45 * rim + 0.12 * top + 0.5 * lee); }
  float iceTop(vec2 q) { float d = -caveField(q).r; vec2 g = iceUp(q); float c = iceCut(g, q + g * d); return iceClear(q, mix(c * uWallH * 1.03, iceSwell(q, d), smoothstep(0.4, mix(2.2, 4.2, c), d))); }`;
