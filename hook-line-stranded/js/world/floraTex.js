// Painted textures for plants and rocks: leaf sprays with matching normal maps, conifer boughs (bare and snowed),
// fern fronds, five barks, rock and moss. Drawn once on first use, then kept. Owner: flora.
// Convention: canvas y runs along the leaf (y = 0 at the stem end) and v = y / height (textures are not flipped).
import * as THREE from 'three';
import { rng, clamp, lerp, smooth, TAU } from '../core/util.js';

const cache = new Map();
const once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

function texture(data, w, h, { srgb = false, repeat = false } = {}) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.userData.shared = true;
  return t;
}
// Leaf pictures: give the see-through texels the average colour of their cell, so mip levels do not grow dark rims.
function cutout(g, cols, rows, opts) {
  const { width: w, height: h } = g.canvas, img = g.getImageData(0, 0, w, h), d = img.data, cw = w / cols, ch = h / rows;
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    let r = 0, gg = 0, b = 0, n = 0;
    for (let y = cy * ch; y < (cy + 1) * ch; y += 3) for (let x = cx * cw; x < (cx + 1) * cw; x += 3) {
      const i = (y * w + x) * 4; if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
    }
    n ||= 1; r /= n; gg /= n; b /= n;
    for (let y = cy * ch; y < (cy + 1) * ch; y++) for (let x = cx * cw; x < (cx + 1) * cw; x++) {
      const i = (y * w + x) * 4, a = d[i + 3];
      if (a < 90) { d[i] = r; d[i + 1] = gg; d[i + 2] = b; }
    }
  }
  return texture(new Uint8Array(d.buffer), w, h, opts);
}

/* ---------- broad leaves ---------- */
// One leaf on the colour canvas and the same leaf, as a tilted surface, on the normal canvas.
function leaf(g, n, x, y, ang, len, wid, c, r, shape = 0.42) {
  const path = q => {
    q.beginPath(); q.moveTo(0, 0);
    q.bezierCurveTo(wid * 0.62, len * shape * 0.35, wid * 0.62, len * (shape + 0.28), 0, len);
    q.bezierCurveTo(-wid * 0.62, len * (shape + 0.28), -wid * 0.62, len * shape * 0.35, 0, 0);
  };
  const half = (q, s) => { q.beginPath(); q.moveTo(0, 0); q.bezierCurveTo(s * wid * 0.62, len * shape * 0.35, s * wid * 0.62, len * (shape + 0.28), 0, len); q.closePath(); };
  // soft shadow on the leaves underneath
  g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(8,16,4,.2)';
  for (let i = 1; i < 4; i++) { g.setTransform(1, 0, 0, 1, x + i, y + i * 2.6); g.rotate(ang); path(g); g.fill(); } g.restore();
  g.save(); g.translate(x, y); g.rotate(ang);
  const k = 0.84 + r() * 0.32, [R, G, B] = c.map(v => v * k);
  const grad = g.createLinearGradient(0, 0, 0, len);
  grad.addColorStop(0, rgb(R * 0.72, G * 0.74, B * 0.7)); grad.addColorStop(0.45, rgb(R, G, B)); grad.addColorStop(1, rgb(R * 1.12, G * 1.06, B * 0.9));
  path(g); g.fillStyle = grad; g.fill(); g.clip();
  half(g, 1); g.fillStyle = 'rgba(255,255,220,.13)'; g.fill();
  half(g, -1); g.fillStyle = 'rgba(0,16,8,.16)'; g.fill();
  g.lineWidth = Math.max(0.7, wid * 0.022);
  for (let i = 1; i < 8; i++) {
    const v = i / 8.6 * len;
    g.strokeStyle = `rgba(225,235,165,${0.2 + r() * 0.12})`; g.beginPath(); g.moveTo(0, v); g.quadraticCurveTo(wid * 0.25, v + len * 0.05, wid * 0.52, v + len * 0.17); g.moveTo(0, v); g.quadraticCurveTo(-wid * 0.25, v + len * 0.05, -wid * 0.52, v + len * 0.17); g.stroke();
    g.strokeStyle = 'rgba(10,30,8,.16)'; g.beginPath(); g.moveTo(0, v + 2); g.quadraticCurveTo(wid * 0.25, v + len * 0.05 + 2, wid * 0.52, v + len * 0.17 + 2); g.stroke();
  }
  g.strokeStyle = rgb(R * 1.5 + 45, G * 1.25 + 42, B + 42, 0.85); g.lineWidth = Math.max(1.1, wid * 0.05); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, len * 0.96); g.stroke();
  if (r() < 0.24) { g.fillStyle = `rgba(${120 + r() * 60 | 0},${85 + r() * 30 | 0},30,.5)`; g.beginPath(); g.ellipse((r() - 0.5) * wid, len * (0.55 + r() * 0.45), wid * 0.16, len * 0.09, r() * 3, 0, TAU); g.fill(); }
  path(g); g.strokeStyle = rgb(R * 0.55, G * 0.58, B * 0.5, 0.6); g.lineWidth = 1.6; g.stroke();
  g.restore();
  if (!n) return;
  const tx = (r() - 0.5) * 0.7, ty = (r() - 0.5) * 0.7, f = 0.34, ca = Math.cos(ang), sa = Math.sin(ang);
  const nc = s => { const a = tx + s * f * ca, b = ty + s * f * sa, l = Math.hypot(a, b, 1); return rgb(127.5 + 127.5 * a / l, 127.5 + 127.5 * b / l, 127.5 + 127.5 / l); };
  n.save(); n.translate(x, y); n.rotate(ang);
  half(n, 1); n.fillStyle = nc(1); n.fill(); half(n, -1); n.fillStyle = nc(-1); n.fill(); n.restore();
}
function twig(g, pts, w0, col) {
  for (let i = 1; i < pts.length; i++) { g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = lerp(w0, w0 * 0.35, i / pts.length); g.beginPath(); g.moveTo(...pts[i - 1]); g.lineTo(...pts[i]); g.stroke(); }
}
const normalCanvas = (w, h = w) => { const n = canvas(w, h); n.fillStyle = 'rgb(128,128,255)'; n.fillRect(0, 0, w, h); return n; };
const clipCell = (g, x, y, s, fn) => { g.save(); g.beginPath(); g.rect(x + 3, y + 3, s - 6, s - 6); g.clip(); fn(); g.restore(); };

function spray(style) {
  const S = 512, g = canvas(1024), n = normalCanvas(1024), r = rng(style.seed);
  for (let c = 0; c < 4; c++) {
    const ox = (c & 1) * S, oy = (c >> 1) * S, cx = ox + S / 2;
    const both = fn => clipCell(g, ox, oy, S, () => clipCell(n, ox, oy, S, fn));
    both(() => {
      const bend = (r() - 0.5) * 90, main = [];
      for (let i = 0; i <= 10; i++) { const t = i / 10; main.push([cx + Math.sin(t * 2.2) * bend, oy + 6 + t * S * 0.7]); }
      const twigs = [main];
      for (let i = 0; i < style.side; i++) {
        const t = 0.14 + 0.72 * i / style.side, p = main[Math.round(t * 10)], s = i & 1 ? 1 : -1, l = (0.40 - 0.16 * t) * S * (0.8 + r() * 0.4), a = 0.62 + r() * 0.42, q = [];
        for (let k = 0; k <= 5; k++) { const u = k / 5; q.push([p[0] + s * Math.sin(a) * l * u, p[1] + Math.cos(a) * l * u + u * u * 16]); }
        twigs.push(q);
      }
      twigs.forEach((q, i) => twig(g, q, i ? 4 : 7, style.twig));
      style.fill({ g, n, r, twigs, S, ox, oy, cell: c });
    });
  }
  return { map: cutout(g, 2, 2, { srgb: true }), normalMap: texture(new Uint8Array(n.getImageData(0, 0, 1024, 1024).data.buffer), 1024, 1024), size: 1024 };
}
// leaves in pairs/alternating along each twig plus a tuft at its end
const leafy = (len, wid, palette, { step = 0.2, tuft = 4, shape = 0.42, spread = 0.95 } = {}) => ({ g, n, r, twigs }) => {
  const list = [];
  twigs.forEach((q, ti) => {
    const last = q.length - 1;
    for (let t = ti ? 0.25 : 0.12; t < 0.98; t += step * (0.8 + r() * 0.4)) {
      const f = t * last, i = Math.min(last - 1, f | 0), k = f - i, x = lerp(q[i][0], q[i + 1][0], k), y = lerp(q[i][1], q[i + 1][1], k);
      const dir = Math.atan2(-(q[i + 1][0] - q[i][0]), q[i + 1][1] - q[i][1]);
      for (const s of [-1, 1]) if (r() < 0.93) list.push([x, y, dir + s * (spread + (r() - 0.5) * 0.7), len * (0.7 + r() * 0.45)]);
    }
    const a = q[last - 1], b = q[last], dir = Math.atan2(-(b[0] - a[0]), b[1] - a[1]);
    for (let i = 0; i < tuft; i++) list.push([b[0], b[1], dir + (i / Math.max(1, tuft - 1) - 0.5) * 2.1 + (r() - 0.5) * 0.3, len * (0.75 + r() * 0.4)]);
  });
  for (let i = list.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [list[i], list[j]] = [list[j], list[i]]; }
  for (const [x, y, a, l] of list) leaf(g, n, x, y, a, l, l * wid * (0.85 + r() * 0.3), palette[r() * palette.length | 0], r, shape);
};
function flower(g, n, x, y, s, r) {
  const rot = r() * TAU, sq = 0.62 + r() * 0.38, tilt = r() * TAU, deep = r();
  g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(96,24,52,.15)'; for (let i = 1; i < 4; i++) { g.beginPath(); g.arc(x + 1, y + i * 2, s * (0.86 + i * 0.05), 0, TAU); g.fill(); } g.restore();
  g.save(); g.translate(x, y); g.rotate(tilt); g.scale(1, sq); g.rotate(rot);
  for (let i = 0; i < 5; i++) {
    g.save(); g.rotate(i * TAU / 5 + (r() - 0.5) * 0.18);
    const gr = g.createLinearGradient(0, 0, 0, s), k = 0.92 + r() * 0.08;
    gr.addColorStop(0, rgb(lerp(214, 226, deep) * k, lerp(112, 150, deep) * k, lerp(150, 178, deep) * k)); gr.addColorStop(0.4, rgb(246 * k, lerp(188, 208, deep) * k, lerp(206, 220, deep) * k)); gr.addColorStop(1, rgb(254 * k, lerp(220, 236, deep) * k, lerp(228, 240, deep) * k));
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 0.55, s * 0.2, s * 0.62, s * 0.95, s * 0.12, s); g.lineTo(0, s * 0.88); g.lineTo(-s * 0.12, s); g.bezierCurveTo(-s * 0.62, s * 0.95, -s * 0.55, s * 0.2, 0, 0); g.fill();
    g.strokeStyle = 'rgba(190,105,140,.35)'; g.lineWidth = 0.9; g.stroke(); g.restore();
  }
  g.strokeStyle = 'rgba(176,52,92,.75)'; g.lineWidth = 1;
  for (let i = 0; i < 9; i++) { const a = r() * TAU, l = s * (0.25 + r() * 0.2); g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.stroke(); g.fillStyle = '#e8c050'; g.beginPath(); g.arc(Math.cos(a) * l, Math.sin(a) * l, 1.4, 0, TAU); g.fill(); }
  g.restore();
  const a = (r() - 0.5) * 0.9, b = (r() - 0.5) * 0.9, l = Math.hypot(a, b, 1);
  n.fillStyle = rgb(127.5 + 127.5 * a / l, 127.5 + 127.5 * b / l, 127.5 + 127.5 / l); n.beginPath(); n.arc(x, y, s, 0, TAU); n.fill();
}
export const sprays = {
  broadleaf: () => once('broadleaf', () => spray({ seed: 11, side: 6, twig: '#4b3a26', fill: leafy(86, 0.46, [[78, 112, 40], [66, 100, 36], [92, 124, 46], [104, 128, 50], [58, 90, 38]], { step: 0.36, tuft: 3, spread: 0.8 }) })),
  mangrove: () => once('mangrove', () => spray({ seed: 23, side: 5, twig: '#5a4630', fill: leafy(100, 0.4, [[72, 104, 38], [58, 92, 34], [86, 114, 42], [126, 132, 48], [64, 98, 40]], { step: 0.5, tuft: 5, shape: 0.5, spread: 0.75 }) })),
  bush: () => once('bush', () => spray({ seed: 37, side: 6, twig: '#59503a', fill: leafy(84, 0.6, [[84, 118, 48], [70, 104, 42], [98, 130, 54], [116, 138, 60], [62, 94, 42]], { step: 0.36, tuft: 3, shape: 0.55 }) })),
  blossom: () => once('blossom', () => spray({ seed: 51, side: 7, twig: '#3a2824', fill: o => {
    const { g, n, r, twigs, cell } = o, pts = [];
    if (cell > 1) leafy(58, 0.42, [[124, 92, 52], [112, 104, 52], [138, 84, 58]], { step: 0.6, tuft: 1 })(o);
    for (const q of twigs) for (let i = 1; i < q.length; i++) for (let k = 0; k < (cell > 1 ? 2 : 3); k++) pts.push([lerp(q[i - 1][0], q[i][0], r()) + (r() - 0.5) * 58, lerp(q[i - 1][1], q[i][1], r()) + (r() - 0.5) * 58]);
    for (let i = pts.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [pts[i], pts[j]] = [pts[j], pts[i]]; }
    for (const [x, y] of pts) flower(g, n, x, y, 16 + r() * 8, r);
  } })),
};

/* ---------- conifer boughs: left half bare, right half under snow; two variants (rows) ---------- */
export const conifer = () => once('conifer', () => {
  const W = 1024, S = 512, g = canvas(W), r = rng(71);
  for (let row = 0; row < 2; row++) {
    const oy = row * S, cx = S / 2, twigs = [];
    twigs.push({ x: cx, y: oy + 2, a: 0, l: S * 0.93, w: 6 });
    const N = 11;
    for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
      const t = 0.05 + 0.86 * (i + r() * 0.5) / N, prof = Math.pow(1 - t, 0.62) * (0.5 + 0.5 * Math.min(1, t * 6));
      twigs.push({ x: cx, y: oy + t * S * 0.92, a: -s * (0.78 + r() * 0.3), l: S * 0.47 * prof * (0.75 + r() * 0.35) + 18, w: 3 });
    }
    const end = (q, u) => [q.x - Math.sin(q.a) * q.l * u, q.y + Math.cos(q.a) * q.l * u + u * u * 14 * Math.abs(q.a)];
    const needles = (ox, dim) => {
      for (const q of [...twigs].sort(() => r() - 0.5)) {
        const e = end(q, 1); g.strokeStyle = '#4a3828'; g.lineWidth = q.w; g.beginPath(); g.moveTo(ox + q.x, q.y); g.lineTo(ox + e[0], e[1]); g.stroke();
        const m = q.l * 1.0 | 0;
        for (let i = 0; i < m; i++) {
          const u = i / m, [x, y] = end(q, u), s = i & 1 ? 1 : -1, a = q.a + s * (0.45 + r() * 0.42) * (1 - 0.5 * u * u), l = 10 + r() * 9, lit = r(), k = (0.42 + lit * lit * 1.05) * dim, tip = u > 0.86 ? 1.25 : 1;
          g.strokeStyle = rgb(48 * k * tip, 78 * k * tip, 50 * k); g.lineWidth = 1.1 + r() * 0.7;
          g.beginPath(); g.moveTo(ox + x, y); g.lineTo(ox + x - Math.sin(a) * l, y + Math.cos(a) * l); g.stroke();
        }
      }
    };
    g.save(); g.beginPath(); g.rect(2, oy + 1, S - 4, S - 2); g.clip(); needles(0, 1); g.restore();
    g.save(); g.beginPath(); g.rect(S + 2, oy + 1, S - 4, S - 2); g.clip(); needles(S, 0.8);
    // lying snow: clumps of small ragged flecks, blue where they overhang, with needles poking back up through them
    const puff = [];
    for (const q of twigs) for (let u = 0.02; u < 0.97; u += 7 / q.l) if (r() < 0.8) { const [x, y] = end(q, u); puff.push([S + x + (r() - 0.5) * 12, y + (r() - 0.5) * 9, (4.5 + r() * 7) * (1 - u * 0.3) * (q.w > 4 ? 1.5 : 1)]); }
    const flecks = [];
    for (const [x, y, s] of puff) for (let n = 0; n < 8; n++) { const a = r() * TAU, d = Math.sqrt(r()) * s; flecks.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, s * (0.3 + r() * 0.34), 1 - d / s * 0.5]); }
    const fleck = (x, y, s) => { g.beginPath(); for (let n = 0; n < 7; n++) { const a = n / 7 * TAU, d = s * (0.6 + r() * 0.75); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85); } g.fill(); };
    g.fillStyle = 'rgba(128,154,188,.8)'; for (const [x, y, s] of flecks) fleck(x + 1, y + 2.2, s);
    for (const [x, y, s, mid] of flecks) { const k = 212 + mid * 28 + r() * 18; g.fillStyle = rgb(k - 10, k - 1, k + 6); fleck(x, y, s * 0.92); }
    for (const [x, y, s] of puff) if (r() < 0.55) { g.fillStyle = 'rgba(252,253,255,.85)'; fleck(x - s * 0.15, y - s * 0.2, s * 0.3); }
    for (const [x, y, s] of puff) for (let n = 0; n < 3; n++) { if (r() < 0.45) continue; const a = (r() - 0.5) * 2.6, l = 5 + r() * 8, px = x + (r() - 0.5) * s * 1.6, py = y + (r() - 0.5) * s; g.strokeStyle = rgb(44 + r() * 26, 70 + r() * 30, 50 + r() * 18); g.lineWidth = 0.9 + r() * 0.8; g.beginPath(); g.moveTo(px, py); g.lineTo(px - Math.sin(a) * l, py + Math.cos(a) * l); g.stroke(); }
    g.restore();
  }
  return { map: cutout(g, 2, 2, { srgb: true }), size: W };
});

export const fern = () => once('fern', () => {
  const W = 512, H = 1024, g = canvas(W, H), r = rng(91);
  g.lineCap = 'round';
  const N = 21;
  for (let i = N; i >= 0; i--) for (const s of [-1, 1]) {
    const t = 0.1 + 0.88 * i / N, y0 = t * H * 0.96, L = W * 0.49 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)), 0.8) * (0.9 + r() * 0.12) + 6, a = 1.22 - t * 0.35;
    const m = Math.max(4, L / 10.5 | 0), k0 = 0.82 + r() * 0.3;
    for (let j = 0; j <= m; j++) {
      const u = j / m, x = W / 2 + s * Math.sin(a) * L * u, y = y0 + Math.cos(a) * L * u + u * u * 22, l = (1 - u * 0.86) * 17 + 2.5;
      for (const q of [-1, 1]) {
        const k = k0 * (0.8 + r() * 0.35) * (q > 0 ? 1.08 : 0.88), an = -s * a + q * 1.12;
        g.save(); g.translate(x, y); g.rotate(an); g.fillStyle = rgb(86 * k, 128 * k, 44 * k); g.beginPath(); g.ellipse(0, l * 0.5, l * 0.27, l * 0.58, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(200,220,130,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, l * 0.9); g.stroke(); g.restore();
      }
    }
    g.strokeStyle = 'rgb(116,128,58)'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(W / 2, y0); g.quadraticCurveTo(W / 2 + s * Math.sin(a) * L * 0.5, y0 + Math.cos(a) * L * 0.5 + 4, W / 2 + s * Math.sin(a) * L, y0 + Math.cos(a) * L + 22); g.stroke();
  }
  for (let i = 0; i < 40; i++) { g.strokeStyle = i < 14 ? '#6b5a30' : '#86883e'; g.lineWidth = lerp(11, 3, i / 40); g.beginPath(); g.moveTo(W / 2, i / 40 * H * 0.95); g.lineTo(W / 2, (i + 1.2) / 40 * H * 0.95); g.stroke(); }
  return { map: cutout(g, 1, 1, { srgb: true }), size: H };
});

// one blade: midrib and fine parallel veins, near white so the vertex colour rules
export const blade = () => once('blade', () => {
  const W = 64, H = 256, d = new Uint8Array(W * H * 4), r = rng(5), vein = Array.from({ length: W }, () => r());
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.abs(x / (W - 1) - 0.5) * 2, rib = Math.exp(-u * u * 160), k = 206 + vein[x] * 34 - (1 - rib) * 10 - 34 * Math.exp(-Math.pow((u - 0.16) * 12, 2)) - u * u * 18 + (r() - 0.5) * 10, i = (y * W + x) * 4;
    d[i] = clamp(k + rib * 34, 0, 255); d[i + 1] = clamp(k + rib * 26, 0, 255); d[i + 2] = clamp(k - 6 + rib * 14, 0, 255); d[i + 3] = 255;
  }
  return { map: texture(d, W, H, { srgb: true, repeat: true }), size: 0 };
});

/* ---------- tiling fields for bark and rock ---------- */
const N = 512;
function field(px, py, oct, seed, gain = 0.5) {
  const out = new Float32Array(N * N); let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++) {
    const gx = px << o, gy = py << o; if (gx > N || gy > N) break;
    const r = rng(seed * 97 + o * 13 + 1), grid = new Float32Array(gx * gy); for (let i = 0; i < grid.length; i++) grid[i] = r();
    const X = new Int32Array(N), X1 = new Int32Array(N), U = new Float32Array(N);
    for (let x = 0; x < N; x++) { const f = x * gx / N, i = f | 0, u = f - i; X[x] = i; X1[x] = (i + 1) % gx; U[x] = u * u * (3 - 2 * u); }
    for (let y = 0; y < N; y++) {
      const f = y * gy / N, i = f | 0, a = i * gx, b = (i + 1) % gy * gx; let v = f - i; v = v * v * (3 - 2 * v);
      for (let x = 0; x < N; x++) { const p = grid[a + X[x]], q = grid[a + X1[x]], s = grid[b + X[x]], t = grid[b + X1[x]], u = U[x], m = p + (q - p) * u; out[y * N + x] += amp * (m + (s + (t - s) * u - m) * v); }
    }
    sum += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
function voronoi(nx, ny, seed) { // tiling; returns [edge distance, cell value]
  const r = rng(seed), P = []; for (let i = 0; i < nx * ny; i++) P.push([r(), r(), r()]);
  const e = new Float32Array(N * N), c = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = x * nx / N, fy = y * ny / N, ix = fx | 0, iy = fy | 0; let a = 9, b = 9, id = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = P[(iy + j + ny) % ny * nx + (ix + i + nx) % nx], dx = ix + i + p[0] - fx, dy = iy + j + p[1] - fy, q = dx * dx + dy * dy; if (q < a) { b = a; a = q; id = p[2]; } else if (q < b) b = q; }
    e[y * N + x] = Math.sqrt(b) - Math.sqrt(a); c[y * N + x] = id;
  }
  return [e, c];
}
// h: height field, paint(i, h) -> [r,g,b] 0..255
function relief(h, strength, paint) {
  const col = new Uint8Array(N * N * 4), nor = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * strength, dy = (h[(y + 1) % N * N + x] - h[(y + N - 1) % N * N + x]) * strength, l = 1 / Math.hypot(dx, dy, 1), c = paint(i, h[i], x, y);
    col[i * 4] = clamp(c[0], 0, 255); col[i * 4 + 1] = clamp(c[1], 0, 255); col[i * 4 + 2] = clamp(c[2], 0, 255); col[i * 4 + 3] = 255;
    nor[i * 4] = 127.5 - dx * l * 127.5; nor[i * 4 + 1] = 127.5 - dy * l * 127.5; nor[i * 4 + 2] = 127.5 + l * 127.5; nor[i * 4 + 3] = clamp(h[i] * 255, 0, 255);
  }
  return { map: texture(col, N, N, { srgb: true, repeat: true }), normalMap: texture(nor, N, N, { repeat: true }) };
}
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

export const bark = kind => once('bark_' + kind, () => {
  const h = new Float32Array(N * N), big = field(3, 3, 4, 3), fine = field(32, 32, 4, 9);
  if (kind === 'palm') { // stacked leaf scars, fibres
    const warp = field(4, 4, 3, 21), fib = field(64, 4, 3, 22), R = 9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, v = y / N * R + (warp[i] - 0.5) * 0.7, f = v - Math.floor(v); h[i] = 0.55 * Math.pow(f, 0.6) * (1 - smooth(0.88, 1, f)) + 0.25 * fib[i] + 0.2 * fine[i]; }
    return relief(h, 5, (i, v) => mul3(mix3([112, 98, 80], [168, 156, 136], big[i] * 0.6 + fib[i] * 0.5), 0.34 + v * 1.05));
  }
  if (kind === 'pine') {
    const [e, c] = voronoi(9, 5, 31), [e2] = voronoi(26, 16, 32);
    for (let i = 0; i < h.length; i++) h[i] = clamp(smooth(0.02, 0.22, e[i] + (fine[i] - 0.5) * 0.12) * 0.6 + smooth(0, 0.3, e2[i]) * 0.16 + fine[i] * 0.2 + c[i] * 0.08);
    return relief(h, 6, (i, v) => mul3(mix3([112, 80, 60], [138, 124, 110], c[i] * 0.6 + big[i] * 0.4), 0.28 + v * 0.95));
  }
  if (kind === 'blossom') {
    const len = field(5, 40, 3, 41), fib = field(10, 60, 2, 42);
    for (let i = 0; i < h.length; i++) h[i] = 0.35 + 0.3 * smooth(0.62, 0.72, len[i]) + 0.15 * fib[i] + 0.18 * fine[i];
    return relief(h, 4, (i, v) => mix3(mul3([86, 64, 58], 0.7 + big[i] * 0.6), [150, 120, 100], smooth(0.62, 0.74, len[i]) * 0.7).map(q => q * (0.55 + v * 0.7)));
  }
  if (kind === 'dead') {
    const gr = field(48, 2, 4, 51), cr = field(14, 1, 4, 52);
    for (let i = 0; i < h.length; i++) h[i] = clamp(0.35 * gr[i] + 0.55 * smooth(0, 0.07, Math.abs(cr[i] - 0.5)) + 0.1 * fine[i]);
    return relief(h, 5, (i, v) => mul3(mix3([134, 124, 112], [186, 180, 170], gr[i] * 0.7 + big[i] * 0.4), 0.3 + v * 0.85));
  }
  // broadleaf / mangrove: vertical fissures that split and join
  const m = kind === 'mangrove', w = field(5, 5, 3, 61), a = field(m ? 14 : 11, m ? 4 : 2, 4, 62), lich = field(5, 5, 5, 63);
  for (let i = 0; i < h.length; i++) h[i] = clamp(smooth(0, m ? 0.05 : 0.11, Math.abs(a[i] + (w[i] - 0.5) * 0.12 - 0.5)) * (m ? 0.4 : 0.62) + fine[i] * 0.3 + (m ? 0.2 : 0.04));
  return relief(h, m ? 4 : 6.5, (i, v) => { const l = smooth(0.56, 0.68, lich[i]) * 0.55; return mul3(mix3(mix3(m ? [104, 88, 72] : [98, 82, 66], m ? [138, 122, 102] : [134, 120, 102], big[i]), m ? [150, 150, 136] : [132, 142, 112], l), 0.32 + v * 0.9); });
});

export const stone = kind => once('stone_' + kind, () => {
  const big = field(3, 3, 5, 101), fine = field(40, 40, 4, 102), mid = field(9, 9, 5, 103), h = new Float32Array(N * N);
  if (kind === 'granite') {
    const [, c] = voronoi(120, 120, 104), crack = field(3, 3, 5, 105);
    for (let i = 0; i < h.length; i++) h[i] = clamp(0.42 * mid[i] + 0.38 * fine[i] + 0.3 * smooth(0, 0.014, Math.abs(crack[i] - 0.5)));
    return relief(h, 6, (i, v) => { const s = c[i], b = mix3([132, 128, 122], [166, 158, 148], big[i]), q = s < 0.1 + big[i] * 0.1 ? mul3(b, 0.7) : s > 0.9 ? mul3(b, 1.14) : s > 0.72 ? mix3(b, [172, 146, 130], 0.3) : b; return mul3(q, 0.42 + v * 0.8); });
  }
  if (kind === 'basalt') {
    const [e, c] = voronoi(34, 34, 111), [e2, c2] = voronoi(70, 70, 112);
    for (let i = 0; i < h.length; i++) { const pit = (c[i] > 0.62 ? smooth(0.55, 0.2, 1 - e[i]) : 0), p2 = c2[i] > 0.6 ? smooth(0.4, 0.9, e2[i]) : 0; h[i] = clamp(0.5 * mid[i] + 0.35 * fine[i] + 0.2 - pit * 0.3 - p2 * 0.22); }
    return relief(h, 7, (i, v) => mul3(mix3([62, 58, 57], [92, 84, 80], big[i]), 0.35 + v * 1.05));
  }
  if (kind === 'limestone') {
    const st = field(2, 14, 4, 121), [e, c] = voronoi(18, 18, 122);
    for (let i = 0; i < h.length; i++) h[i] = clamp(0.4 * st[i] + 0.3 * mid[i] + 0.25 * fine[i] + 0.12 - (c[i] > 0.55 ? smooth(0.35, 0.85, e[i]) * 0.36 : 0));
    return relief(h, 7, (i, v) => mul3(mix3([164, 150, 126], [206, 196, 174], big[i] * 0.6 + st[i] * 0.4), 0.38 + v * 0.95));
  }
  const cl = field(16, 16, 5, 131, 0.7); // moss
  for (let i = 0; i < h.length; i++) h[i] = cl[i] * 0.6 + fine[i] * 0.4;
  return relief(h, 9, (i, v) => mul3(mix3([72, 92, 30], [128, 138, 52], big[i] * 0.5 + cl[i] * 0.6), 0.25 + v * 1.25));
});
