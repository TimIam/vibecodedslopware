// The leaf sheet: every leaf cluster, frond, blade, ear of wheat and twig the outdoors is made of, painted in code
// into one 4 x 4 sheet the first time a plant is needed. tools/art/nature.py lays the cards out (UV0 picks the cell,
// vertex colour paints it); js/scenery-scatter.js owns the materials. Mid grey (0.5) leaves the paint alone, lighter
// and darker leaves come out of the same card. Alpha is cut (or resolved by multisampling, so edges stay soft).
import * as THREE from 'three';
import { rng } from './rng.js';

// cell -> what it holds (nature.py CELL uses the same numbers)
export const CELL = { oak: 0, round: 1, pine: 2, willow: 3, apple: 4, thorn: 5, fern: 6, grass: 7, seed: 8, reed: 9, wheat: 10, sprig: 11, petal: 12, clover: 13, mass: 14, twig: 15 };
const TAU = Math.PI * 2;
const rgb = (v, warm = 0, a = 1) => `rgba(${Math.max(0, Math.min(255, v + warm)) | 0},${Math.max(0, Math.min(255, v + Math.abs(warm) * 0.2)) | 0},${Math.max(0, Math.min(255, v - warm)) | 0},${a})`;

// one leaf from its stalk at (x, y) along ang. lobes: 0 plain, n: an oak leaf's waves, -1: a birch leaf (broad by the stalk, drawn to a point)
function leafPath(g, len, wid, lobes) {
  g.beginPath(); g.moveTo(0, 0);
  if (lobes < 0) { g.bezierCurveTo(len * 0.04, -wid * 1.3, len * 0.5, -wid * 0.95, len, 0); g.bezierCurveTo(len * 0.5, wid * 0.95, len * 0.04, wid * 1.3, 0, 0); }
  else if (!lobes) { g.bezierCurveTo(len * 0.2, -wid, len * 0.68, -wid * 0.92, len, 0); g.bezierCurveTo(len * 0.68, wid * 0.92, len * 0.2, wid, 0, 0); }
  else for (const s of [-1, 1]) {
    const at = t => Math.sin(Math.PI * Math.pow(t, 0.72)) * wid;
    for (let i = 0; i <= lobes * 6; i++) { const t = i / (lobes * 6), u = s < 0 ? t : 1 - t; g.lineTo(u * len, s * at(u) * (0.8 + 0.26 * Math.cos((u * lobes + 0.5) * TAU))); }
  }
  g.closePath();
}
function leaf(g, x, y, ang, len, wid, v, warm, lobes = 0) {
  // its shadow, only on what is already painted
  g.save(); g.translate(x + len * 0.05, y + len * 0.11); g.rotate(ang); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(8,14,26,0.4)'; leafPath(g, len * 1.04, wid * 1.12, lobes); g.fill(); g.restore();
  g.save(); g.translate(x, y); g.rotate(ang);
  const lit = Math.sin(ang) < 0 ? 1 : -1, gr = g.createLinearGradient(0, -wid * lit, 0, wid * lit);
  gr.addColorStop(0, rgb(v * 0.84, warm - 6)); gr.addColorStop(0.49, rgb(v * 0.94, warm)); gr.addColorStop(0.51, rgb(v * 1.08, warm + 4)); gr.addColorStop(1, rgb(v * 1.2, warm + 10));
  leafPath(g, len, wid, lobes); g.fillStyle = gr; g.fill();
  g.strokeStyle = rgb(v * 0.6, warm - 8, 0.55); g.lineWidth = Math.max(0.8, wid * 0.09); g.stroke();
  g.strokeStyle = rgb(v * 1.34, warm + 12, 0.75); g.lineWidth = Math.max(0.9, wid * 0.13); g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.86, 0); g.stroke();
  g.restore();
}
// a round cluster: leaves point outward, the dark ones underneath, the light ones on top
function cluster(g, S, r, o) {
  const c = S / 2;
  for (let layer = 0; layer < o.layers; layer++) {
    const k = layer / Math.max(1, o.layers - 1), n = o.n * (1 - k * 0.35);
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * S * o.spread * (1 - k * 0.22) * (0.8 + 0.2 * Math.sin(a * 3 + o.wob)), len = S * o.len * (0.75 + r() * 0.5);
      const v = 92 + k * 46 + r() * 26, out = a + (r() - 0.5) * 1.7;
      let x = c + Math.cos(a) * d, y = c + Math.sin(a) * d;
      const m = S * 0.035, ex = x + Math.cos(out) * len, ey = y + Math.sin(out) * len, over = Math.max(m - ex, ex - S + m, m - ey, ey - S + m, 0);
      if (over > 0) { x -= Math.cos(a) * over * 1.3; y -= Math.sin(a) * over * 1.3; }
      leaf(g, x, y, out, len, len * o.wid, v, (r() - 0.45) * o.hue, o.lobes || 0);
    }
  }
}
// a blade of grass or a stem: a tapering curve from (x, S) up
function blade(g, S, x, h, lean, w, v, warm, curl = 1) {
  const y0 = S * 0.995, tx = x + lean, ty = S - h, cx = x + lean * 0.12, cy = S - h * 0.62;
  const gr = g.createLinearGradient(0, y0, 0, ty); gr.addColorStop(0, rgb(v * 0.55, warm - 8)); gr.addColorStop(0.45, rgb(v * 0.95, warm)); gr.addColorStop(1, rgb(v * 1.3, warm + 12));
  g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, y0); g.quadraticCurveTo(cx - w * 0.9, cy, tx, ty + (curl > 1 ? h * 0.06 : 0)); g.quadraticCurveTo(cx + w * 0.9, cy, x + w, y0); g.closePath(); g.fill();
  g.strokeStyle = rgb(v * 0.5, warm - 8, 0.4); g.lineWidth = 1; g.stroke();
  return [tx, ty, Math.atan2(ty - cy, tx - cx)];
}
function stalk(g, x0, y0, x1, y1, w, v, warm) { g.strokeStyle = rgb(v, warm); g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }

const PAINT = {
  oak: (g, S, r) => cluster(g, S, r, { layers: 4, n: 27, spread: 0.37, len: 0.205, wid: 0.36, hue: 22, wob: 1.0, lobes: 3 }),
  round: (g, S, r) => cluster(g, S, r, { layers: 4, n: 42, spread: 0.4, len: 0.13, wid: 0.42, hue: 24, wob: 2.2, lobes: -1 }),
  apple: (g, S, r) => cluster(g, S, r, { layers: 4, n: 32, spread: 0.38, len: 0.165, wid: 0.4, hue: 22, wob: 0.4 }),
  pine: (g, S, r) => {                                          // a bough from the bottom middle: side twigs, each a feather of needles
    const feather = (x, y, a, L, v0) => {
      const n = Math.max(5, Math.round(L / (S * 0.0145))), bend = (r() - 0.5) * 0.3;
      stalk(g, x, y, x + Math.cos(a) * L * 0.9, y + Math.sin(a) * L * 0.9, S * 0.009, 78, 20);
      for (let i = 0; i <= n; i++) { const t = i / n, b = a + bend * t, px = x + Math.cos(b) * L * t, py = y + Math.sin(b) * L * t; for (const s of [-1, 1]) { const na = b + s * (0.75 - 0.4 * t + (r() - 0.5) * 0.3), nl = S * (0.04 + r() * 0.024) * (1 - t * 0.35), v = v0 + r() * 46 + t * 34; g.strokeStyle = rgb(v, (r() - 0.45) * 20); g.lineWidth = S * 0.0095; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl); g.stroke(); } }
    };
    g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const t = i / 9, y = S * (0.95 - t * 0.74), L = S * (0.1 + 0.33 * Math.sin(Math.PI * Math.pow(0.16 + t * 0.8, 0.7))) * (0.82 + r() * 0.3); for (const s of [-1, 1]) feather(S / 2, y + (r() - 0.5) * S * 0.03, -Math.PI / 2 + s * (1.02 - t * 0.5 + (r() - 0.5) * 0.14), L, 74 + (i % 3) * 14); }
    feather(S / 2, S * 0.6, -Math.PI / 2, S * 0.52, 104);
    stalk(g, S / 2, S * 0.99, S / 2, S * 0.3, S * 0.013, 92, 20);
  },
  willow: (g, S, r) => {                                        // long whips hanging from the top edge, slim leaves close along them; nature.py draws a card about three times as long as it is wide
    for (let q = 0; q < 13; q++) {
      const k = q * 5 % 13, x0 = S * (0.09 + k * 0.068 + (r() - 0.5) * 0.03), L = S * (0.6 + r() * 0.37), sway = (r() - 0.5) * S * 0.12, v0 = 74 + q * 4 + r() * 12, n = 19, at = t => x0 + sway * t * t;
      for (let i = 0; i < 6; i++) stalk(g, at(i / 6), L * 0.97 * i / 6, at((i + 1) / 6), L * 0.97 * (i + 1) / 6, S * (0.0065 - i * 0.0005), 118, 22);
      for (let i = 0; i < n; i++) { const t = (i + r() * 0.5) / n; leaf(g, at(t), L * t, Math.PI / 2 + (i % 2 ? 1 : -1) * (0.42 + r() * 0.42), S * (0.085 + r() * 0.035) * (1 - t * 0.35), S * 0.0165, v0 + r() * 34 + t * 14, (r() - 0.45) * 18); }
    }
  },
  thorn: (g, S, r) => {                                         // acacia: flat sprays of fine paired leaflets
    for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 36; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * S * 0.375, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, out = a + (r() - 0.5) * 1.2, L = S * (0.07 + r() * 0.045), v = 88 + layer * 26 + r() * 20;
      stalk(g, x, y, x + Math.cos(out) * L, y + Math.sin(out) * L, S * 0.006, v * 0.7, 14);
      for (let k = 1; k < 9; k++) for (const s of [-1, 1]) leaf(g, x + Math.cos(out) * L * k / 9, y + Math.sin(out) * L * k / 9, out + s * 1.15, S * 0.036 * (1.1 - k * 0.055), S * 0.009, v + r() * 30, (r() - 0.4) * 24);
    }
  },
  fern: (g, S, r) => {                                          // one frond, stalk at the bottom, tip at the top
    for (let i = 0; i < 17; i++) {
      const t = i / 17, y = S * (0.93 - t * 0.86), L = S * 0.44 * Math.sin(Math.PI * Math.pow(0.1 + t * 0.9, 0.62)) + S * 0.015;
      for (const s of [-1, 1]) leaf(g, S / 2, y, -Math.PI / 2 + s * (1.2 - t * 0.55), L, S * 0.016 + L * 0.066, 104 + t * 34 + r() * 24, (r() - 0.5) * 18);
    }
    stalk(g, S / 2, S * 0.99, S / 2, S * 0.08, S * 0.013, 164, 26);
  },
  grass: (g, S, r) => {
    for (let i = 0; i < 46; i++) { const k = i / 46, x = S * (0.5 + (r() - 0.5) * 0.52); blade(g, S, x, S * (0.45 + r() * 0.5) * (1 - k * 0.38), (x - S / 2) * (0.35 + r() * 0.7) + (r() - 0.5) * S * 0.16, S * (0.011 + r() * 0.008), 88 + k * 48 + r() * 26, (r() - 0.45) * 22); }
  },
  seed: (g, S, r) => {                                          // taller, thinner, with nodding seed heads
    for (let i = 0; i < 26; i++) { const x = S * (0.5 + (r() - 0.5) * 0.44); blade(g, S, x, S * (0.3 + r() * 0.36), (x - S / 2) * (0.5 + r() * 0.8), S * (0.009 + r() * 0.007), 90 + r() * 44, (r() - 0.4) * 24); }
    for (let i = 0; i < 9; i++) {
      const x = S * (0.5 + (r() - 0.5) * 0.3), h = S * (0.7 + r() * 0.24), [tx, ty, a] = blade(g, S, x, h, (x - S / 2) * 1.1 + (r() - 0.5) * S * 0.12, S * 0.0065, 128, 18), n = 12;
      for (let k = 0; k < n; k++) { const q = k / n, px = tx - Math.cos(a) * q * S * 0.17, py = ty - Math.sin(a) * q * S * 0.17; for (const s of [-1, 1]) leaf(g, px, py, a + s * 0.5, S * 0.045, S * 0.0125, 158 + r() * 40, 34); }
    }
  },
  reed: (g, S, r) => {
    for (let i = 0; i < 17; i++) { const x = S * (0.5 + (r() - 0.5) * 0.52); blade(g, S, x, S * (0.5 + r() * 0.45), (x - S / 2) * (0.2 + r() * 0.5) + (r() - 0.5) * S * 0.1, S * (0.014 + r() * 0.01), 92 + r() * 48, (r() - 0.4) * 22, 2); }
  },
  wheat: (g, S, r) => {
    for (let i = 0; i < 13; i++) { const x = S * (0.5 + (r() - 0.5) * 0.6); blade(g, S, x, S * (0.3 + r() * 0.3), (x - S / 2) * 0.5 + (r() - 0.5) * S * 0.2, S * 0.009, 92 + r() * 30, 6); }
    for (let i = 0; i < 13; i++) {
      const x = S * (0.5 + (r() - 0.5) * 0.62), h = S * (0.72 + r() * 0.17), lean = (r() - 0.5) * S * 0.14 + (x - S / 2) * 0.25, [tx, ty] = blade(g, S, x, h, lean, S * 0.0075, 118 + r() * 20, 12), a = -Math.PI / 2 + lean / S * 1.6;
      for (let k = 9; k >= 0; k--) { const px = tx - Math.cos(a) * (k - 4) * S * 0.0165, py = ty - Math.sin(a) * (k - 4) * S * 0.0165; for (const s of [-1, 1]) { g.strokeStyle = rgb(176, 22, 0.8); g.lineWidth = 1; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a + s * 0.3) * S * 0.07, py + Math.sin(a + s * 0.3) * S * 0.07); g.stroke(); leaf(g, px, py, a + s * 0.62, S * 0.042, S * 0.0155, 138 + r() * 46, 24); } }
    }
  },
  sprig: (g, S, r) => {                                         // broad weed leaves on stems: what flowers stand in
    for (let i = 0; i < 9; i++) { const x = S * (0.5 + (r() - 0.5) * 0.4), h = S * (0.45 + r() * 0.48), lean = (x - S / 2) * 0.9; blade(g, S, x, h, lean, S * 0.008, 110, 6); for (let k = 1; k < 6; k++) { const t = k / 6.5; leaf(g, x + lean * t * t, S - h * t, -Math.PI / 2 + (k % 2 ? 1 : -1) * (0.7 + r() * 0.5), S * 0.13 * (1.15 - t), S * 0.03 * (1.2 - t), 96 + r() * 54, (r() - 0.45) * 24); } }
  },
  petal: (g, S, r) => {                                         // four flower heads from above: daisy, buttercup, star, clover ball
    const H = S / 2, put = (qx, qy, fn) => { g.save(); g.translate(qx * H + H / 2, qy * H + H / 2); fn(H * 0.44); g.restore(); };
    const petals = (n, R, w, v) => { for (let i = 0; i < n; i++) leaf(g, 0, 0, i / n * TAU + 0.1, R, R * w, v + r() * 24, 2); };
    const eye = (R, v, warm) => { const gr = g.createRadialGradient(-R * 0.3, -R * 0.3, 0, 0, 0, R); gr.addColorStop(0, rgb(v * 1.2, warm)); gr.addColorStop(1, rgb(v * 0.7, warm)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); };
    put(0, 0, R => { petals(13, R, 0.17, 214); eye(R * 0.3, 150, 90); });
    put(1, 0, R => { petals(5, R, 0.5, 190); eye(R * 0.2, 128, 70); });
    put(0, 1, R => { petals(6, R, 0.26, 200); eye(R * 0.16, 170, 60); });
    put(1, 1, R => { for (let k = 0; k < 3; k++) for (let i = 0; i < 16 - k * 4; i++) leaf(g, 0, 0, i / (16 - k * 4) * TAU + k, R * (1 - k * 0.26), R * 0.12, 150 + k * 26 + r() * 18, 4); });
  },
  clover: (g, S, r) => {                                        // a mat of clover from above
    for (let i = 0; i < 120; i++) { const a = r() * TAU, d = Math.sqrt(r()) * S * 0.4, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, R = S * (0.045 + r() * 0.024), t0 = r() * TAU, v = 88 + (i / 120) * 48 + r() * 22; for (let k = 0; k < 3; k++) leaf(g, x, y, t0 + k * TAU / 3, R, R * 0.56, v, (r() - 0.5) * 16); }
  },
  mass: (g, S, r) => {                                          // opaque: the dark inside of a crown, wrapped so a core shows no seam
    g.fillStyle = rgb(74, -6); g.fillRect(0, 0, S, S);
    for (let i = 0; i < 330; i++) { const x = r() * S, y = r() * S, a = r() * TAU, L = S * (0.07 + r() * 0.05), v = 74 + (i / 330) * 50 + r() * 22; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) if (x + ox > -L && x + ox < S + L && y + oy > -L && y + oy < S + L) leaf(g, x + ox, y + oy, a, L, L * 0.4, v, (i % 7 - 3) * 3); }
  },
  twig: (g, S, r) => {                                          // bare fine branches fanning from the bottom middle
    const grow = (x, y, a, L, w, d) => { const n = 5; for (let i = 0; i < n; i++) { const nx = x + Math.cos(a) * L / n, ny = y + Math.sin(a) * L / n; stalk(g, x, y, nx, ny, w * (1 - i / n * 0.4), 84 + r() * 60, 10); x = nx; y = ny; a += (r() - 0.5) * 0.5; if (d && r() < 0.78) grow(x, y, a + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.5), L * (0.5 + r() * 0.24), w * 0.62, d - 1); } };
    for (let i = 0; i < 4; i++) grow(S / 2, S * 0.985, -Math.PI / 2 + (i - 1.5) * 0.34, S * (0.62 + r() * 0.12), S * 0.022, 3);
  },
};

let tex = null;
export function leafSheet(S = 1024) {
  if (tex) return tex;
  const c = document.createElement('canvas'), cs = S / 4; c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  for (const [name, k] of Object.entries(CELL)) {
    g.save(); g.translate((k % 4) * cs, Math.floor(k / 4) * cs); g.beginPath(); g.rect(0, 0, cs, cs); g.clip(); PAINT[name](g, cs, rng(4100 + k * 37)); g.restore();
  }
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(2 * cs, 3 * cs, S / 170, S / 170);        // a flat spot in the corner of `mass`: plain paint for apples, tags, snow (natkit.py FLAT)
  // where nothing is painted the colour is the cell's own average, so mipmaps and soft edges never pull in black
  const img = g.getImageData(0, 0, S, S), d = img.data;
  for (let k = 0; k < 16; k++) {
    const x0 = (k % 4) * cs, y0 = Math.floor(k / 4) * cs, sum = [0, 0, 0, 0];
    for (let y = y0; y < y0 + cs; y += 2) for (let x = x0; x < x0 + cs; x += 2) { const i = (y * S + x) * 4; if (d[i + 3] > 200) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; sum[3]++; } }
    const m = sum.map(v => v / Math.max(1, sum[3]));
    for (let y = y0; y < y0 + cs; y++) for (let x = x0; x < x0 + cs; x++) { const i = (y * S + x) * 4, a = d[i + 3] / 255; if (a < 0.98) for (let q = 0; q < 3; q++) d[i + q] = d[i + q] * a + m[q] * (1 - a); if (k !== CELL.mass && (x === x0 || x === x0 + cs - 1 || y === y0 || (y === y0 + cs - 1 && a < 0.5))) d[i + 3] = 0; }
  }
  tex = new THREE.DataTexture(new Uint8Array(d.buffer), S, S);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.colorSpace = THREE.NoColorSpace; tex.flipY = false; tex.needsUpdate = true;
  tex.userData = { size: S };
  return tex;
}
