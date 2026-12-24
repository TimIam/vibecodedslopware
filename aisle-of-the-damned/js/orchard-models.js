// Aisle of the Damned: the fruit trees of the yard and the wild (docs/FARMING.md), modelled and painted in code.
//
//   buildFruitTree(cropId, stage, { fruit: 0..1, grown }, seed)   planted: 0 sapling in its hole .. 4 full tree (3.6 m)
//   buildWildFruitTree(cropId, seed)    old, wide and gnarled; userData.fruit is the group to hide once it is picked
//   buildFruit(cropId)                  one picked fruit, stem up, standing on y = 0 (tree size: about 0.3 m)
//   buildSapling(saplingId)             a sapling with its roots in sacking and its price tag on (about 0.8 m)
//
// Five species, each with one thing to remember: the bruised apple wears sticking plasters, the puddle pear drips into
// its own puddle, the coffin plum's leaves are lids, the ember cherry smoulders, the glacier peach never thawed.
//
// One leaf sheet and one skin sheet for all five, painted the first time a tree is needed. Geometry is made once per
// species, stage, variant and ripeness and shared (userData.shared: release() in models.js leaves it alone). A tree is
// 3 to 6 meshes: wood (js/surfaces.js bark), leaves, the plain things (soil, stake, tag, snow), its fruit, what drips.
import * as THREE from 'three';
import { rng } from './rng.js';
import { MATERIALS } from './items.js';
import { PLANTS } from './farming.js';
import { dress } from './surfaces.js';
import { uTime, uWind, seeThrough } from './scenery-scatter.js';

const TAU = Math.PI * 2, GOLD = 2.39996, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const css = (c, k = 1, a = 1) => `rgba(${c.map(v => Math.round(clamp(v * k) * 255)).join(',')},${a})`;
const along = (T, t) => { const x = clamp(t) * (T.length - 1), i = Math.min(T.length - 2, Math.floor(x)); return lerp(T[i], T[i + 1], x - i); };      // a profile given by its points
const wob = (x, y, z, s) => Math.sin(x * 2.1 + s) * 0.4 + Math.sin(y * 2.7 + s * 1.7 + x) * 0.35 + Math.sin(z * 2.3 + s * 2.9 - y) * 0.35;

// ------------------------------------------------------------------ the species
// form(n): the crown at full size as leaf masses [x, y, z, rx, ry, rz], the top one first, n of them round the rim.
const ring = (n, r, y, m, turn = 0, wave = 0.12) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + turn; return [Math.cos(a) * r, y + Math.sin(i * 2.6 + turn) * wave, Math.sin(a) * r, ...m]; });
export const ORCHARD = {
  crop_bruised_apple: {
    k: 0, label: 'APPLE', fork: 1.25, trunk: 0.2, lean: 0.2, wander: 0.16, bark: ['#54402f', '#a07c58'], moss: 0.5,
    leaf: ['#1f4a20', '#3f7f2c', '#7fb93e'], size: 0.62, dense: 1, tilt: 0.55, flower: ['#fff2ee', '#f3a3b4'],
    form: n => [[0.05, 2.78, 0, 0.98, 0.6, 0.98], ...ring(n, 0.88, 2.24, [0.68, 0.5, 0.68], 0.4)],
    fruit: { n: 15, r: 0.16, green: '#9cc04a', turn: '#e0a440' },
  },
  crop_puddle_pear: {
    k: 1, label: 'PEAR', fork: 1.3, trunk: 0.17, lean: 0.06, wander: 0.07, bark: ['#39423c', '#7d8a72'], moss: 1,
    leaf: ['#0f4644', '#1f7a68', '#5fbf94'], size: 0.52, dense: 0.8, tilt: 0.4, weep: 17, flower: ['#ffffff', '#cfe8d8'],
    form: n => [[0.03, 3.22, 0, 0.42, 0.52, 0.42], [0, 2.62, 0, 0.72, 0.55, 0.72], ...ring(n, 0.66, 1.98, [0.6, 0.58, 0.6], 0.9, 0.06)],
    fruit: { n: 14, r: 0.145, green: '#7fb86a', turn: '#c9cf55' },
  },
  crop_coffin_plum: {
    k: 2, label: 'PLUM', fork: 1.0, trunk: 0.17, lean: 0.02, wander: 0.05, bark: ['#1f1a22', '#5d5360'], moss: 0.15,
    leaf: ['#2a1a2c', '#53304a', '#8a5a72'], size: 0.56, dense: 1.15, tilt: 0.24, flat: 0.8, flower: ['#efe6f4', '#b9a2cf'],
    // three shelves and a lid: it stands like a family vault
    form: n => [[0, 3.36, 0, 0.4, 0.2, 0.4], ...ring(3, 0.5, 2.6, [0.52, 0.13, 0.52], 0.2, 0.02), ...ring(n, 0.92, 1.55, [0.6, 0.14, 0.6], 0.5, 0.03)],
    trunkTop: 3.2, fruit: { n: 16, r: 0.14, green: '#8fa86a', turn: '#a86a8c' },
  },
  crop_ember_cherry: {
    k: 3, label: 'CHERRY', fork: 0.75, trunk: 0.19, lean: -0.1, wander: 0.12, bark: ['#171214', '#4c3b38'], moss: 0, embers: true,
    leaf: ['#15191c', '#282f33', '#474d4e'], size: 0.55, dense: 0.95, tilt: 0.5, flower: ['#ffe9b8', '#ff9a4a'],
    // tongues of flame, the tallest off centre
    form: n => [[0.12, 2.72, -0.08, 0.5, 0.88, 0.5], ...Array.from({ length: n }, (_, i) => { const a = i / n * TAU + 0.3, t = [0.1, 0.45, -0.12, 0.3, -0.2, 0.2][i % 6]; return [Math.cos(a) * 0.95, 2.05 + t, Math.sin(a) * 0.95, 0.46, 0.7 + t * 0.35, 0.46]; })],
    fruit: { n: 14, r: 0.112, pair: true, green: '#8a8f4a', turn: '#c4562c' },
  },
  crop_glacier_peach: {
    k: 4, label: 'PEACH', fork: 1.7, trunk: 0.16, lean: 0.12, wander: 0.1, bark: ['#76838f', '#e3e9ea'], moss: 0, snow: true,
    leaf: ['#2a5558', '#51898a', '#95c2ba'], size: 0.55, dense: 0.85, tilt: 0.42, flower: ['#ffe4ee', '#ff9dbb'],
    // a parasol under snow
    form: n => [[0, 3.0, 0, 0.86, 0.4, 0.86], ...ring(n + 1, 1.0, 2.62, [0.6, 0.36, 0.6], 0.2, 0.09)],
    fruit: { n: 13, r: 0.165, green: '#9fc08a', turn: '#f0c070' },
  },
};
const spOf = id => ORCHARD[id] || ORCHARD.crop_bruised_apple;
for (const id of Object.keys(ORCHARD)) ORCHARD[id].price = MATERIALS[id.replace('crop_', 'sapling_')].fair + 'g';     // the tag shows what a sapling is worth

// ------------------------------------------------------------------ the leaf sheet: 5 species across, 5 kinds down
const CELL = 256, COLS = 5, KIND = { cluster: 0, spray: 1, mass: 2, flower: 3, one: 4 };
function leafPath(g, k, L, W) {
  g.beginPath();
  if (k === 2) { const P = [[0, 0.5], [0.66, 1], [1, 0.52]]; g.moveTo(0, -W * 0.5); for (const [x, y] of P.slice(1)) g.lineTo(L * x, -W * y); for (const [x, y] of P.slice().reverse()) g.lineTo(L * x, W * y); }        // a lid
  else if (k === 3) { const n = 6; g.moveTo(0, 0); for (const s of [-1, 1]) for (let i = 0; i <= n; i++) { const t = s < 0 ? i / n : 1 - i / n, w = Math.sin(Math.PI * t ** 0.62) * W; g.lineTo(t * L, s * w); if (i < n) g.lineTo((t + (s < 0 ? 0.13 : -0.03)) * L, s * w * 1.28 + s * 1.2); } }      // saw-toothed
  else if (k === 4) { g.moveTo(0, 0); g.bezierCurveTo(L * 0.3, -W * 1.2, L * 0.75, -W * 0.75, L, W * 0.5); g.bezierCurveTo(L * 0.7, W * 1.05, L * 0.3, W, 0, 0); }                           // a long blade
  else { const b = k ? 0.42 : 0.24; g.moveTo(0, 0); g.bezierCurveTo(L * b * 0.6, -W * 1.28, L * 0.72, -W * 1.16, L, 0); g.bezierCurveTo(L * 0.72, W * 1.16, L * b * 0.6, W * 1.28, 0, 0); }
  g.closePath();
}
const WID = [0.33, 0.3, 0.27, 0.2, 0.16];
function leaf(g, sp, x, y, ang, L, tone, r) {
  const k = sp.k, W = L * WID[k], [d, m, l] = sp.rgb, c = tone < 0.5 ? mix(d, m, tone * 2) : mix(m, l, tone * 2 - 1), warm = (r() - 0.5) * 0.09, C = [c[0] + warm, c[1] + warm * 0.4, c[2] - warm * 0.5];
  g.save(); g.translate(x + L * 0.04, y + L * 0.1); g.rotate(ang); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(8,10,24,0.42)'; leafPath(g, k, L * 1.03, W * 1.1); g.fill(); g.restore();
  g.save(); g.translate(x, y); g.rotate(ang); g.lineJoin = 'round';
  const s = Math.sin(ang) < 0 ? 1 : -1, gr = g.createLinearGradient(0, -W * s, 0, W * s);
  gr.addColorStop(0, css(C, 0.8)); gr.addColorStop(0.49, css(C, 0.94)); gr.addColorStop(0.51, css(C, 1.1)); gr.addColorStop(1, css(C, 1.24));
  leafPath(g, k, L, W); g.fillStyle = gr; g.fill();
  if (k === 3) {                                   // still burning along the edge, and through at the tip
    const e = g.createLinearGradient(0, 0, L, 0); e.addColorStop(0.68, 'rgba(255,90,20,0)'); e.addColorStop(1, `rgba(255,100,30,${tone > 0.5 ? 0.85 : 0.3})`); g.fillStyle = e; g.fill();
    const q = g.createLinearGradient(0, 0, L, 0); q.addColorStop(0.3, '#15100f'); q.addColorStop(0.85, tone > 0.5 ? '#e8602a' : '#5a2418'); g.strokeStyle = q; g.lineWidth = Math.max(1, W * 0.12); g.stroke();
  } else if (k === 4) { g.save(); g.clip(); g.strokeStyle = 'rgba(240,255,255,0.85)'; g.lineWidth = Math.max(1.6, W * 0.4); g.stroke(); g.restore(); }      // rimed
  else if (k === 2) {                              // the lid's bevel, its plate
    g.strokeStyle = css(C, 0.45); g.lineWidth = Math.max(1, W * 0.1); g.stroke();
    g.save(); g.translate(L * 0.09, 0); leafPath(g, k, L * 0.82, W * 0.7); g.strokeStyle = css(mix(C, [1, 0.86, 0.8], 0.42)); g.lineWidth = Math.max(1, W * 0.13); g.stroke(); g.restore();
    g.strokeStyle = tone > 0.42 ? '#e0b878' : '#5a4038'; g.lineWidth = Math.max(1, W * 0.15); g.beginPath(); g.moveTo(L * 0.4, 0); g.lineTo(L * 0.84, 0); g.moveTo(L * 0.66, -W * 0.36); g.lineTo(L * 0.66, W * 0.36); g.stroke();
  } else { g.strokeStyle = css(C, 0.55, 0.6); g.lineWidth = Math.max(0.8, W * 0.09); g.stroke(); }
  if (k !== 2) {
    g.strokeStyle = css(mix(C, [1, 1, 0.8], 0.4), 1, 0.85); g.lineWidth = Math.max(0.9, W * 0.13); g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.86, k === 4 ? W * 0.2 : 0); g.stroke();
    if (L > 60) { g.lineWidth = 1; g.globalAlpha = 0.5; for (let i = 1; i < 6; i++) for (const q of [-1, 1]) { g.beginPath(); g.moveTo(L * i * 0.14, 0); g.lineTo(L * (i * 0.14 + 0.13), q * W * 0.75); g.stroke(); } g.globalAlpha = 1; }
  }
  if (k === 1) { g.fillStyle = 'rgba(225,255,250,0.85)'; g.beginPath(); g.ellipse(L * 0.5, -W * 0.42 * s, L * 0.17, W * 0.12, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(L * 0.97, 0, Math.max(1.4, W * 0.17), 0, TAU); g.fill(); }        // wet
  g.restore();
}
const LEN = [0.2, 0.18, 0.29, 0.23, 0.27], NUM = [27, 32, 15, 30, 27];
function flower(g, x, y, R, sp, r) {
  const [p, q] = sp.flower.map(hex), a0 = r() * TAU;
  for (let i = 0; i < 5; i++) { const a = a0 + i / 5 * TAU; g.save(); g.translate(x, y); g.rotate(a); const gr = g.createLinearGradient(0, 0, R, 0); gr.addColorStop(0, css(q)); gr.addColorStop(0.55, css(p, 0.97)); gr.addColorStop(1, css(p, 1)); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(R * 0.3, -R * 0.62, R, -R * 0.55, R * 0.94, 0); g.bezierCurveTo(R, R * 0.55, R * 0.3, R * 0.62, 0, 0); g.fill(); g.strokeStyle = css(q, 0.8, 0.55); g.lineWidth = 1; g.stroke(); g.restore(); }
  g.fillStyle = '#d8a030'; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; g.beginPath(); g.arc(x + Math.cos(a) * R * 0.24, y + Math.sin(a) * R * 0.24, R * 0.075, 0, TAU); g.fill(); }
}
function paintCell(g, sp, kind, r) {
  const S = CELL, k = sp.k, c = S / 2;
  if (kind === KIND.cluster) for (let layer = 0; layer < 4; layer++) for (let i = 0, n = NUM[k] * (1 - layer * 0.1); i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * S * 0.41 * (1 - layer * 0.07), L = S * LEN[k] * (0.75 + r() * 0.5), out = a + (r() - 0.5) * 1.5; let x = c + Math.cos(a) * d - Math.cos(out) * L * 0.45, y = c + Math.sin(a) * d - Math.sin(out) * L * 0.45;
    const over = Math.max(8 - x - Math.cos(out) * L, x + Math.cos(out) * L - S + 8, 8 - y - Math.sin(out) * L, y + Math.sin(out) * L - S + 8, 0); if (over) { x -= Math.cos(a) * over * 1.35; y -= Math.sin(a) * over * 1.35; }
    leaf(g, sp, x, y, out, L, clamp(0.12 + layer * 0.24 + r() * 0.2), r);
  } else if (kind === KIND.spray) {                // a hanging twig: the stalk comes from the middle of the top edge
    const n = k === 2 ? 7 : 12, L = S * LEN[k] * 1.05; g.strokeStyle = css(hex(sp.bark[1]), 0.7); g.lineWidth = 5; g.lineCap = 'round';
    const at = t => [c + Math.sin(t * 2.6) * S * 0.05, t * S * 0.84]; g.beginPath(); g.moveTo(...at(0)); for (let i = 1; i <= 8; i++) g.lineTo(...at(i / 8)); g.stroke();
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { const t = (i + 0.7) / n, [x, y] = at(t * 0.95), s = (i + pass) & 1 ? 1 : -1; leaf(g, sp, x, y, Math.PI / 2 - s * (0.95 - t * 0.55 + (r() - 0.5) * 0.4), Math.min(L * (1.12 - t * 0.35), (S - 8 - y) * 1.1), clamp(0.25 + pass * 0.35 + r() * 0.25), r); }
  } else if (kind === KIND.mass) {
    g.fillStyle = css(sp.rgb[0], 0.7); g.fillRect(0, 0, S, S);
    for (let i = 0; i < 190; i++) { const x = r() * S, y = r() * S, a = r() * TAU, L = S * LEN[k] * 0.62; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) if (x + ox > -L && x + ox < S + L && y + oy > -L && y + oy < S + L) leaf(g, sp, x + ox, y + oy, a, L, i / 190 * 0.42, rng(i + 5)); }
  } else if (kind === KIND.flower) {
    for (let i = 0; i < 7; i++) { const a = i * GOLD; leaf(g, sp, c + Math.cos(a) * S * 0.12, c + Math.sin(a) * S * 0.12, a, S * 0.24, 0.6 + r() * 0.3, r); }
    for (let i = 0; i < 12; i++) { const a = i * GOLD + 1 + r() * 0.5, d = Math.sqrt(1 - i / 12) * S * 0.36; flower(g, c + Math.cos(a) * d, c + Math.sin(a) * d, S * (0.082 + r() * 0.035), sp, r); }
  } else leaf(g, sp, S * 0.05, c, 0, S * 0.9, 0.78, r);
}
let leafTex = null;
function leafSheet() {
  if (leafTex || typeof document === 'undefined') return leafTex;
  const W = CELL * COLS, H = CELL * 5, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true });
  for (const sp of Object.values(ORCHARD)) { sp.rgb = sp.leaf.map(hex); for (let kind = 0; kind < 5; kind++) { g.save(); g.translate(sp.k * CELL, kind * CELL); g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip(); paintCell(g, sp, kind, rng(900 + sp.k * 31 + kind)); g.restore(); } }
  // where nothing is painted the colour is the cell's own average, so small mips and soft edges never pull in black
  const d = g.getImageData(0, 0, W, H).data;
  for (let cy = 0; cy < 5; cy++) for (let cx = 0; cx < COLS; cx++) {
    const s = [0, 0, 0, 0], x0 = cx * CELL, y0 = cy * CELL; for (let y = 0; y < CELL; y += 2) for (let x = 0; x < CELL; x += 2) { const i = ((y0 + y) * W + x0 + x) * 4; if (d[i + 3] > 200) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; s[3]++; } }
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) { const i = ((y0 + y) * W + x0 + x) * 4, a = d[i + 3] / 255; if (a < 0.98) for (let q = 0; q < 3; q++) d[i + q] = d[i + q] * a + s[q] / Math.max(1, s[3]) * (1 - a); if (cy !== KIND.mass && (x === 0 || x === CELL - 1 || y === CELL - 1 || (y === 0 && cy !== KIND.spray))) d[i + 3] = 0; }
  }
  const t = leafTex = new THREE.DataTexture(new Uint8Array(d.buffer), W, H); Object.assign(t, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, colorSpace: THREE.SRGBColorSpace, needsUpdate: true });
  return t;
}
const leafUv = (k, kind, u, v) => [(k + 0.012 + u * 0.976) / COLS, (kind + 0.012 + v * 0.976) / 5];      // v 0 = the top of the picture

// ------------------------------------------------------------------ the skin sheet: fruit, tags, soil, wood, sacking
const SKIN = { soil: 10, plank: 11, plaster: 12, flat: 13, sack: 14, green: 15 };
function speckle(g, r, S, n, col, a0, a1, big = 2.2) { for (let i = 0; i < n; i++) { g.globalAlpha = lerp(a0, a1, r()); g.fillStyle = col; g.beginPath(); g.arc(r() * S, r() * S, 0.5 + r() * big, 0, TAU); g.fill(); } g.globalAlpha = 1; }
function blotch(g, x, y, R, col, a) { for (const o of [-256, 0, 256]) blot(g, x + o, y, R, col, a); }
function blot(g, x, y, R, col, a) { if (x + R < 0 || x - R > 256) return; const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, css(hex(col), 1, a)); gr.addColorStop(0.6, css(hex(col), 1, a * 0.75)); gr.addColorStop(1, css(hex(col), 1, 0)); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); }
const fall = (g, S, stops) => { const q = g.createLinearGradient(0, 0, 0, S); stops.forEach(([t, c]) => q.addColorStop(t, c)); g.fillStyle = q; g.fillRect(0, 0, S, S); };
function plaster(g, x, y, a, s) { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.fillStyle = '#f3c9a4'; g.strokeStyle = '#9c6a48'; g.lineWidth = 2; g.beginPath(); g.roundRect(-34, -11, 68, 22, 11); g.fill(); g.stroke(); g.fillStyle = '#fff0dc'; g.fillRect(-12, -9, 24, 18); g.fillStyle = '#b98a68'; for (const q of [-26, -20, 20, 26]) for (const w of [-4, 4]) g.fillRect(q - 1, w - 1, 2.5, 2.5); g.restore(); }
const PAINT = [
  (g, S, r) => {                                   // apple: streaked red over yellow, two bruises, a plaster
    fall(g, S, [[0, '#c8b040'], [0.14, '#d8762e'], [0.34, '#d23424'], [0.8, '#b81f20'], [1, '#c89a3a']]);
    for (let i = 0; i < 90; i++) { g.globalAlpha = 0.1 + r() * 0.22; g.strokeStyle = r() < 0.5 ? '#ffb050' : '#8a1018'; g.lineWidth = 1 + r() * 3; const x = r() * S, y = r() * S * 0.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + S * (0.3 + r() * 0.4)); g.stroke(); } g.globalAlpha = 1;
    speckle(g, r, S, 120, '#ffe0a0', 0.3, 0.8, 1.2);
    blotch(g, S * 0.62, S * 0.42, 44, '#4a1c3c', 0.9); blotch(g, S * 0.66, S * 0.46, 22, '#6a4a2a', 0.8); blotch(g, S * 0.14, S * 0.62, 34, '#4a1c3c', 0.8);
    plaster(g, S * 0.3, S * 0.38, 0.6, 1); plaster(g, S * 0.3, S * 0.38, -0.95, 1); plaster(g, S * 0.8, S * 0.34, 0.3, 0.9);
  },
  (g, S, r) => {                                   // pear: gold, russet, running wet
    fall(g, S, [[0, '#a88a30'], [0.2, '#e8cc4a'], [0.6, '#f0d850'], [0.85, '#c8c850'], [1, '#6a8a5a']]); blotch(g, S * 0.3, S * 0.6, 60, '#f0a040', 0.6); blotch(g, S * 0.75, S * 0.7, 50, '#b8d060', 0.6); speckle(g, r, S, 260, '#8a5a20', 0.25, 0.7, 1.4);
    for (let i = 0; i < 11; i++) { const x = (i + r()) / 11 * S, y = S * (0.3 + r() * 0.2), h = S * (0.2 + r() * 0.35); g.strokeStyle = 'rgba(240,255,255,0.75)'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y + h); g.stroke(); g.fillStyle = '#f4ffff'; g.beginPath(); g.arc(x + 2, y + h, 5, 0, TAU); g.fill(); }
  },
  (g, S, r) => {                                   // plum: violet under a pale bloom somebody has touched
    fall(g, S, [[0, '#8a78c8'], [0.3, '#7c62c4'], [0.7, '#5a3a9c'], [1, '#3a2064']]);
    for (let i = 0; i < 26; i++) blotch(g, r() * S, r() * S * 0.75, 18 + r() * 30, r() < 0.7 ? '#b4b8f0' : '#4a2a86', 0.45); speckle(g, r, S, 90, '#e0dcff', 0.3, 0.7, 1.2);
    g.strokeStyle = 'rgba(40,16,70,0.8)'; g.lineWidth = 6; g.beginPath(); g.moveTo(S * 0.5, 0); g.lineTo(S * 0.5, S); g.stroke();
  },
  (g, S, r) => {                                   // cherry: a coal with a skin on
    fall(g, S, [[0, '#ff9a30'], [0.3, '#ff5a1c'], [0.75, '#e82c14'], [1, '#a81410']]); for (let i = 0; i < 12; i++) blotch(g, r() * S, r() * S, 20 + r() * 26, '#ffb030', 0.7);
    g.lineCap = 'round'; for (let i = 0; i < 16; i++) { let x = r() * S, y = r() * S, a = r() * TAU; for (const [w, c] of [[6, 'rgba(255,200,60,0.5)'], [2.4, '#fff0a0']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); let px = x, py = y, b = a; const q = rng(i + 3); for (let j = 0; j < 5; j++) { b += (q() - 0.5) * 1.5; px += Math.cos(b) * 13; py += Math.sin(b) * 13; g.lineTo(px, py); } g.stroke(); } }
  },
  (g, S, r) => {                                   // peach: warm blush under the rime
    fall(g, S, [[0, '#ffd088'], [0.3, '#ffb870'], [0.65, '#ff9270'], [1, '#ffc080']]); for (let i = 0; i < 10; i++) blotch(g, r() * S, S * (0.35 + r() * 0.5), 30 + r() * 30, '#f4566c', 0.5);
    g.strokeStyle = 'rgba(190,60,60,0.7)'; g.lineWidth = 7; g.beginPath(); g.moveTo(S * 0.5, 0); g.lineTo(S * 0.5, S); g.stroke();
    for (let i = 0; i < 9; i++) blotch(g, r() * S, S * (0.1 + r() * 0.24), 9 + r() * 13, '#f4ffff', 0.75); speckle(g, r, S, 200, '#ffffff', 0.4, 0.9, 1.3);
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.5; for (let i = 0; i < 9; i++) { const x = r() * S, y = S * (0.2 + r() * 0.4); for (let j = 0; j < 3; j++) { const a = j * TAU / 6; g.beginPath(); g.moveTo(x - Math.cos(a) * 9, y - Math.sin(a) * 9); g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); g.stroke(); } }
  },
];
function tagArt(g, S, sp, r) {                     // drawn over the whole cell; the tag itself is 3 by 2
  fall(g, S, [[0, '#fff6dc'], [1, '#ecd9ac']]); speckle(g, r, S, 60, '#8a6a3a', 0.1, 0.3, 2); g.strokeStyle = '#7a5a34'; g.lineWidth = 9; g.strokeRect(5, 5, S - 10, S - 10);
  const c = ['#c02a20', '#2a7a6a', '#5a3a9c', '#d8541c', '#d8607a'][sp.k]; g.fillStyle = c; g.fillRect(10, 10, S - 20, 86); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff8e4';
  g.font = '900 60px Georgia, serif'; g.fillText(sp.label, S / 2, 56, S - 44); g.fillStyle = '#3a2618'; g.font = '900 104px Georgia, serif'; g.fillText(sp.price, S / 2, 172, S - 40);
}
let skinTex = null;
function skinSheet() {
  if (skinTex || typeof document === 'undefined') return skinTex;
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S * 4; const g = cv.getContext('2d'), sps = Object.values(ORCHARD);
  const put = (n, fn) => { g.save(); g.translate((n & 3) * S, (n >> 2) * S); g.beginPath(); g.rect(0, 0, S, S); g.clip(); fn(g, S, rng(70 + n)); g.restore(); };
  PAINT.forEach((f, i) => put(i, f)); sps.forEach(sp => put(5 + sp.k, (q, s, r) => tagArt(q, s, sp, r)));
  put(SKIN.soil, (q, s, r) => { q.fillStyle = '#b0a498'; q.fillRect(0, 0, s, s); for (let i = 0; i < 70; i++) blotch(q, r() * s, r() * s, 10 + r() * 22, r() < 0.5 ? '#6a5c50' : '#e8dccb', 0.5); speckle(q, r, s, 420, '#4a3c32', 0.3, 0.8, 3); speckle(q, r, s, 200, '#fff4e0', 0.3, 0.8, 2.4); });
  put(SKIN.plank, (q, s, r) => { q.fillStyle = '#c8b498'; q.fillRect(0, 0, s, s); for (let i = 0; i < 90; i++) { q.globalAlpha = 0.15 + r() * 0.35; q.fillStyle = r() < 0.6 ? '#6a5036' : '#f4e4c8'; q.fillRect(r() * s, 0, 1 + r() * 5, s); } q.globalAlpha = 1; });
  put(SKIN.plaster, (q, s) => { q.fillStyle = '#f0c6a0'; q.fillRect(0, 0, s, s); q.fillStyle = '#c79a78'; for (let x = 12; x < s; x += 24) for (let y = 12; y < s; y += 40) if (x < s * 0.32 || x > s * 0.68) q.fillRect(x, y, 8, 8); q.fillStyle = '#fff2de'; q.fillRect(s * 0.34, 0, s * 0.32, s); });
  put(SKIN.flat, (q, s, r) => { q.fillStyle = '#f4f4f4'; q.fillRect(0, 0, s, s); for (let i = 0; i < 40; i++) blotch(q, r() * s, r() * s, 20 + r() * 20, r() < 0.5 ? '#dfe4ea' : '#ffffff', 0.6); });
  put(SKIN.sack, (q, s, r) => { q.fillStyle = '#b8945c'; q.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 8) for (let x = 0; x < s; x += 8) { q.fillStyle = (x + y) / 8 & 1 ? css(hex('#cba970'), 0.88 + r() * 0.25) : css(hex('#a5824e'), 0.85 + r() * 0.3); q.fillRect(x + 1, y + 1, 7, 7); } });
  put(SKIN.green, (q, s, r) => { fall(q, s, [[0, '#c8c8b8'], [0.3, '#ffffff'], [1, '#c8d0c0']]); speckle(q, r, s, 160, '#8a9070', 0.2, 0.6, 1.4); });
  const t = skinTex = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false; return t;
}
const skinUv = (n, u, v) => [((n & 3) + 0.02 + u * 0.96) / 4, ((n >> 2) + 0.02 + v * 0.96) / 4];

// ------------------------------------------------------------------ materials
const calm = { value: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 0.12 : 1 };
function patch(m, key, fn) { const prev = m.onBeforeCompile, k0 = m.customProgramCacheKey; m.onBeforeCompile = (s, r) => { prev?.call(m, s, r); fn(s); }; m.customProgramCacheKey = () => (k0 ? k0.call(m) : '') + '|' + key; return m; }
// The scenery's wind (scenery-scatter.js windPatch) for a tree that is a mesh of its own: the same gusts cross the
// orchard and the wood behind it. aSway: how much a vertex leans with the tree, how much it drifts with the leaves.
const windy = m => patch(m, 'orchard-wind', s => {
  s.uniforms.uTime = uTime; s.uniforms.uWind = uWind; s.uniforms.uCalm = calm;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSway; uniform float uTime, uWind, uCalm;').replace('#include <begin_vertex>', `#include <begin_vertex>
    { mat3 om = mat3(modelMatrix); vec3 ip = modelMatrix[3].xyz; float hgt = max(0.0, position.y), w = uWind * uCalm;
      float sw = sin(uTime * 1.05 - ip.x * 0.34 - ip.z * 0.21) * 0.55 + sin(uTime * 2.3 + ip.x * 0.83 - ip.z * 0.57) * 0.22 + 0.25, amt = (0.004 * hgt + 0.0035 * hgt * hgt) * w * sw * aSway.x;
      float mp = ip.x * 1.7 + ip.z * 2.3 + dot(position, vec3(0.9, 1.3, 1.1));
      vec3 wd = vec3(amt, 0.0, amt * 0.6) + vec3(sin(uTime * 1.6 + mp), sin(uTime * 2.1 + mp * 1.3) * 0.5, cos(uTime * 1.3 + mp)) * (0.05 * min(1.0, hgt) * w * aSway.y);
      transformed += (transpose(om) * wd) / max(1e-4, dot(om[0], om[0])); }`);
});
let M = null;
function mats() {
  if (M) return M;
  const map = leafSheet(), skin = skinSheet(), std = o => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, ...o }), near = [0.3, 1.2];
  const leaves = patch(windy(std({ map, roughness: 0.74, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true })), 'orchard-leaf', s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        { vec2 lx = dFdx(vMapUv) * ${CELL * COLS}.0, ly = dFdy(vMapUv) * ${CELL * 5}.0; diffuseColor.a *= 1.0 + 0.24 * max(0.0, 0.5 * log2(max(dot(lx, lx), dot(ly, ly)) + 1e-6));
          vec3 cf = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(0.17, 0.45, abs(cf.z)); }
      #endif`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        { float thru = saturate(0.55 - 0.45 * dot(normal, directionalLights[0].direction)); reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * directionalLights[0].color * vec3(1.0, 1.02, 0.7) * thru * 0.16; }
      #endif`);
  });
  const depth = windy(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, map, alphaTest: 0.42 }));
  const wood = windy(std({ roughness: 0.9 })); wood.name = 'srfw_bark'; dress(wood);
  // the cherry's bark: charred, and alight in the cracks
  const coal = windy(std({ roughness: 0.95 })); coal.name = 'srfw_bark'; dress(coal);
  patch(coal, 'orchard-coal', s => {
    s.uniforms.uTime = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCoal;').replace('#include <project_vertex>', '#include <project_vertex>\n vCoal = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCoal; uniform float uTime;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 q = vCoal * vec3(14.0, 6.5, 14.0); q += sin(q.yzx * 1.7) * 0.7; float c = abs(sin(q.x + sin(q.y)) * 0.5 + sin(q.z - q.y * 1.3) * 0.5);
        float hot = 1.0 - smoothstep(0.01, 0.1, c), low = 1.0 - smoothstep(0.5, 2.3, vCoal.y);
        totalEmissiveRadiance += vec3(1.0, 0.27, 0.04) * hot * (0.2 + 0.85 * low) * (0.8 + 0.2 * sin(uTime * 1.3 + vCoal.y * 3.0)); }`);
  });
  const plain = windy(std({ map: skin, roughness: 0.88 })), fruit = windy(std({ map: skin, roughness: 0.42 })), hot = windy(std({ map: skin, roughness: 0.5, emissive: '#ff6e2c', emissiveMap: skin, emissiveIntensity: 1.7 }));
  patch(hot, 'orchard-hot', s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); });      // the stalks do not burn
  const wet = patch(new THREE.MeshStandardMaterial({ color: '#2f5a66', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'orchard-puddle', s => {
    s.uniforms.uTime = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPud;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPud = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPud; uniform float uTime;\nfloat drop(vec2 c, float o) { float t = fract(uTime * 0.42 + o), r = length(vPud - c); return smoothstep(0.035, 0.0, abs(r - t * 0.42)) * (1.0 - t); }')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb += vec3(0.5, 0.72, 0.74) * (drop(vec2(0.62, 0.72), 0.0) + drop(vec2(0.98, 0.42), 0.37) + drop(vec2(0.42, 1.0), 0.7));');
  });
  // what falls from or rises off a tree: one quad a mote, moved in the shader. aMote: (corner x, corner y, phase, how far)
  const mote = (color, size, kind, o = {}) => patch(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, ...o }), 'orchard-mote' + kind, s => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMote; uniform float uTime; varying vec3 vMote;').replace('#include <project_vertex>', `
      float mt = fract(uTime * ${['0.42', '0.16', '0.11'][kind]} + aMote.z), ma = 1.0; vec2 mc = aMote.xy * ${size.toFixed(3)};
      ${['transformed.y -= min(1.0, max(0.0, mt - 0.35) * max(0.0, mt - 0.35) * 5.2) * aMote.w; mc *= mt < 0.35 ? mt / 0.35 : 1.0; mc.y *= 1.0 + 1.6 * step(0.35, mt); ma = 1.0 - step(0.79, mt);',
    'transformed += vec3(sin(uTime * 0.9 + aMote.z * 40.0) * 0.16, mt * aMote.w, cos(uTime * 0.7 + aMote.z * 31.0) * 0.16); ma = smoothstep(0.0, 0.1, mt) * (1.0 - mt);',
    'transformed += vec3(sin(uTime * 0.5 + aMote.z * 40.0) * 0.3, -mt * aMote.w, cos(uTime * 0.4 + aMote.z * 31.0) * 0.3); ma = smoothstep(0.0, 0.1, mt) * smoothstep(1.0, 0.8, mt);'][kind]}
      vMote = vec3(aMote.xy, ma); vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0); mvPosition.xy += mc; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMote;').replace('#include <color_fragment>', '#include <color_fragment>\n { float md = length(vMote.xy); diffuseColor.a *= vMote.z * smoothstep(1.0, 0.35, md); }');
  });
  M = { leaves, depth, wood, coal, plain, fruit, hot, wet, motes: { 1: mote('#dffaff', 0.04, 0), 3: mote('#ffa040', 0.05, 1, { blending: THREE.AdditiveBlending }), 4: mote('#ffffff', 0.035, 2) } };
  for (const m of [leaves, wood, coal, plain, fruit, hot]) seeThrough(m, near);
  return M;
}

// ------------------------------------------------------------------ building
class Build {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.i = []; }
  v(p, n, uv, c, s) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(uv[0], uv[1]); this.c.push(c[0], c[1], c[2]); this.s.push(s[0], s[1]); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  get tris() { return this.i.length / 3; }
  // a grid of (a round, t along) from fn(a, t) -> point; normals by difference. open: its far end is a rim, not a pole
  surf(na, nt, fn, uv, col, sway, mat, open = false) {
    const base = this.p.length / 3, e = 0.004, N = mat && new THREE.Matrix3().getNormalMatrix(mat);
    for (let j = 0; j <= nt; j++) for (let i = 0; i <= na; i++) {
      const a = i / na * TAU, t = j / nt, tt = clamp(t, 0.012, 0.988), p = fn(a, t), n = fn(a + e, tt).sub(fn(a - e, tt)).cross(fn(a, Math.min(1, tt + e)).sub(fn(a, tt - e))).normalize();
      const c = col(p, n, a, t); if (mat) { p.applyMatrix4(mat); n.applyMatrix3(N).normalize(); } this.v(p, n, uv(i / na, t), c, sway);
    }
    for (let j = 0; j < nt; j++) for (let i = 0; i < na; i++) { const q = base + j * (na + 1) + i, w = q + na + 1; if (j > 0) this.i.push(q, q + 1, w + 1); if (open || j < nt - 1) this.i.push(q, w + 1, w); }
  }
  tube(pts, rad, seg, col, sway, uv = () => [0, 0]) {
    const base = this.p.length / 3, m = pts.length; let ref = V(1, 0, 0.13);
    pts.forEach((p, j) => { const d = pts[Math.min(m - 1, j + 1)].clone().sub(pts[Math.max(0, j - 1)]).normalize(), x = ref.clone().addScaledVector(d, -ref.dot(d)).normalize(), y = d.clone().cross(x); ref = x; const t = j / (m - 1);
      for (let k = 0; k <= seg; k++) { const a = k / seg * TAU, n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), q = p.clone().addScaledVector(n, rad(t, a)); this.v(q, n, uv(k / seg, t), col(q, n, t), sway); } });
    for (let j = 0; j < m - 1; j++) for (let k = 0; k < seg; k++) { const q = base + j * (seg + 1) + k; this.quad(q, q + 1, q + seg + 2, q + seg + 1); }
  }
  // a flat card: c its middle (or, hang, the middle of its top edge), n where it faces, up its top
  card(c, n, up, w, h, uv, col, sway, { hang = false, norm = n, flip = false, bend = 0 } = {}) {
    const y = up.clone().addScaledVector(n, -up.dot(n)); if (y.lengthSq() < 1e-5) y.set(n.z, n.x, n.y).addScaledVector(n, -(n.z * n.x + n.x * n.y + n.y * n.z)); y.normalize(); const x = y.clone().cross(n), id = [];
    for (const [u, v] of [[0, 1], [1, 1], [1, 0], [0, 0]]) { const p = c.clone().addScaledVector(x, (u - 0.5) * w).addScaledVector(y, (hang ? -v : 0.5 - v) * h).addScaledVector(n, -bend); id.push(this.v(p, norm, uv(flip ? 1 - u : u, v), col(p, v), sway)); }
    this.quad(...id);
  }
  box(c, half, q, cell, col, sway) {
    for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
      const n = V(0, 0, 0).setComponent(ax, s), up = ax === 1 ? V(0, 0, -s) : V(0, 1, 0), x = up.clone().cross(n), hw = Math.abs(x.dot(half)), hh = Math.abs(up.dot(half)), id = [];
      for (const [u, v] of [[0, 1], [1, 1], [1, 0], [0, 0]]) { const p = n.clone().multiply(half).multiplyScalar(1).addScaledVector(x, (u - 0.5) * 2 * hw).addScaledVector(up, (0.5 - v) * 2 * hh).applyQuaternion(q).add(c); id.push(this.v(p, n.clone().applyQuaternion(q), cell(ax, s, u, v), col, sway)); }
      this.quad(...id);
    }
  }
  geo() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry(), at = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); at('position', this.p, 3); at('normal', this.n, 3); at('uv', this.u, 2); at('color', this.c, 3); at('aSway', this.s, 2); g.setIndex(this.i); g.computeBoundingSphere(); g.boundingSphere.radius += 0.15; g.userData.shared = true; return g;
  }
}
const paint = (c, k = 1) => c.map(v => lin(clamp(v)) * k);

// the wood: roots, a trunk that wanders, a limb into every leaf mass
function wood(B, sp, F, r) {
  const [c0, c1] = sp.bark.map(hex), H = F.top, ph = r() * TAU, w = F.wild ? 1 : 0, bow = sp.wander * (1 + w * 1.6) * F.s, R = F.tr, moss = hex('#5f7a34'), s0 = r() * 40;
  const spine = t => V((sp.lean * t * t + bow * Math.sin(t * 4.4 + ph) * Math.sin(Math.PI * Math.min(1, t * 1.1)) ) * F.s ** 0.5, H * t, bow * Math.cos(t * 3.7 + ph * 2) * Math.sin(Math.PI * Math.min(1, t)));
  const col = (q, n) => { const lit = clamp(0.36 + 0.34 * n.y + 0.4 * wob(q.x * 7, q.y * 2.2, q.z * 7, s0)); let c = mix(c0, c1, lit); if (sp.moss && F.s > 0.4) c = mix(c, moss, sp.moss * smooth(0.1, 0.8, n.y * 0.5 - n.z * 0.4 + 0.25 + 0.5 * wob(q.x * 3, q.y * 3, q.z * 3, s0 + 3)) * smooth(2.2, 0.3, q.y)); if (sp.snow && n.y > 0.3) c = mix(c, [1, 1, 1], smooth(0.3, 0.75, n.y)); return paint(c, 0.5 + 0.5 * smooth(-0.05, 0.4, q.y)); };
  const burl = F.wild ? [0.25 + r() * 0.2, r() * TAU] : null, seg = F.s < 0.4 ? 5 : 9, rings = F.s < 0.4 ? 4 : F.wild ? 9 : 7;
  const rad = (t, a) => R * (1 - 0.52 * t) * (1 + 0.75 * Math.max(0, 1 - t * 7) ** 2) * (1 + (F.s > 0.4 ? 0.09 + w * 0.07 : 0) * Math.sin(a * 3 + t * (3 + w * 5) + ph)) * (burl ? 1 + 0.5 * Math.exp(-(((t - burl[0]) / 0.09) ** 2)) * Math.max(0, Math.cos(a - burl[1])) : 1);
  B.tube(Array.from({ length: rings + 1 }, (_, i) => { const p = spine(i / rings); if (!i) p.y = -0.08; return p; }), rad, seg, col, [1, 0]);
  if (F.s > 0.4) for (let i = 0, n = F.wild ? 7 : 5; i < n; i++) { const a = i / n * TAU + r() * 0.6, L = R * (2 + r() * 1.1) * (1 + w * 0.35), d = V(Math.cos(a), 0, Math.sin(a)); B.tube([d.clone().multiplyScalar(R * 0.55).setY(R * 1.5), d.clone().multiplyScalar(R * 1.25).setY(R * 0.5), d.clone().multiplyScalar(L).setY(-0.05)], t => R * lerp(0.5, 0.12, t), 5, col, [0, 0]); }
  F.ms.forEach(([x, y, z, rx, ry], i) => {
    const out = Math.hypot(x, z); if (sp.trunkTop && out < 0.1) return;
    const t = sp.trunkTop ? clamp((y - 0.32 * F.s) / H, 0.3, 0.95) : clamp(0.72 + (i % 3) * 0.12, 0, 1), a = spine(t), e = V(x, y - ry * 0.25, z), mid = V(lerp(a.x, e.x, 0.55), lerp(a.y, e.y, sp.trunkTop ? 0.75 : 0.34), lerp(a.z, e.z, 0.55)); if (F.wild) mid.add(V(r() - 0.5, (r() - 0.6) * 0.7, r() - 0.5).multiplyScalar(0.55));
    const pts = Array.from({ length: 5 }, (_, j) => { const q = j / 4; return a.clone().multiplyScalar((1 - q) ** 2).addScaledVector(mid, 2 * q * (1 - q)).addScaledVector(e, q * q); }), r0 = R * (sp.trunkTop ? 0.34 : 0.5) * (F.ms.length > 3 ? 1 : 0.8);
    B.tube(pts, q => lerp(r0, Math.max(0.012, r0 * 0.3), q), F.s < 0.6 ? 4 : 5, col, [1, 0]);
  });
  if (F.wild) for (let i = 0; i < 3; i++) {        // what broke off in old storms
    const t = 0.42 + i * 0.17, a = ph + i * 2.5, p = spine(t), d = V(Math.cos(a), 0.35 + r() * 0.5, Math.sin(a)).normalize(), L = 0.45 + r() * 0.3; B.tube([p, p.clone().addScaledVector(d, L * 0.6), p.clone().addScaledVector(d, L).add(V(0, 0.1, 0))], q => R * lerp(0.36, 0.13, q), 5, (q, n, u) => (u > 0.9 ? paint(mix(c1, [0.9, 0.78, 0.58], sp.k > 1 ? 0.2 : 0.6)) : col(q, n)), [1, 0]);
  }
  return spine;
}
const inside = (ms, p, skip, k = 0.8) => ms.some(([x, y, z, a, b, c], j) => j !== skip && ((p.x - x) / a) ** 2 + ((p.y - y) / b) ** 2 + ((p.z - z) / c) ** 2 < k);
// the crown: a dark core in every mass, leaf cards laid over it like tiles, twigs hanging under the rim
function crown(B, sp, F, r) {
  const ms = F.ms, k = sp.k, size = sp.size * F.card, mid = ms.reduce((a, m) => a.add(V(m[0], m[1], m[2])), V(0, 0, 0)).multiplyScalar(1 / ms.length); let y0 = 1e9, y1 = -1e9; for (const m of ms) { y0 = Math.min(y0, m[1] - m[4]); y1 = Math.max(y1, m[1] + m[4]); }
  // how much sky a leaf sees: from its own turn, its place in the crown, and the masses standing over it
  const sky = (p, n) => { let o = 0.4 + 0.42 * smooth(-0.7, 0.8, n.y) + 0.3 * smooth(y0, y1, p.y); for (const d of [0.35, 0.8]) if (inside(ms, p.clone().addScaledVector(UP, d * F.s + 0.1), -1, 1)) o *= 0.74; return o; };
  const uvOf = kind => (u, v) => leafUv(k, kind, u, v), cards = [];
  ms.forEach(([x, y, z, a, b, c], mi) => {
    const s = r() * 50, core = F.s < 0.3 ? 0.55 : 0.8; B.surf(8, 4, (q, t) => { const f = Math.PI * t, d = V(Math.sin(f) * Math.cos(q), Math.cos(f), Math.sin(f) * Math.sin(q)), g = core * (1 + 0.1 * Math.sin(q * 3 + s) * Math.sin(f)); return V(x + d.x * a * g, y + d.y * b * g, z + d.z * c * g); }, (u, t) => leafUv(k, KIND.mass, u, t), (p, n) => { const o = sky(p, n) * 0.62; return [o, o, o * 1.08]; }, [1, 1]);
    const area = 4 * Math.PI * (((a * c) ** 1.6 + (a * b) ** 1.6 + (b * c) ** 1.6) / 3) ** (1 / 1.6), n = Math.max(12, Math.round(area / (size * size) * 2.35 * sp.dense)), turn = r() * TAU, tone = (r() - 0.5) * 0.2;
    for (let i = 0; i < n; i++) {
      const h = 1 - 2 * (i + 0.5) / n; if (h < -0.62) continue; const f = i * GOLD + turn + (r() - 0.5) * 0.4, q = Math.sqrt(1 - h * h), d = V(Math.cos(f) * q, h, Math.sin(f) * q), stray = r() < 0.13, g = stray ? 1.1 + r() * 0.12 : 0.88 + r() * 0.16, p = V(x + d.x * a * g, y + d.y * b * g, z + d.z * c * g);
      if (inside(ms, p, mi, 0.72)) continue; cards.push([p, V(d.x / a, d.y / b, d.z / c).normalize(), stray, tone]);
    }
  });
  for (const [p, n, stray, tone] of cards) {
    const face = n.clone().add(V(r() * 2 - 1, (r() * 2 - 1) * 0.8, r() * 2 - 1).multiplyScalar(sp.tilt)).addScaledVector(UP, sp.flat || 0.12).normalize(), w = size * (0.76 + r() * 0.42) * (stray ? 0.74 : 1), t = r() * TAU, ln = n.clone().multiplyScalar(0.62).addScaledVector(p.clone().sub(mid).normalize(), 0.3).addScaledVector(UP, 0.28).normalize(), hue = (r() - 0.5) * 0.24 + tone;
    B.card(p, face, V(Math.cos(t), Math.sin(t), Math.sin(t * 2)), w, w, uvOf(KIND.cluster), q => { const o = sky(q, n) * (stray ? 1.1 : 1) * 1.08; return [o * (1 + hue * 0.7), o * (1 + hue * 0.35), o * (1 - hue * 0.5 + 0.12 * (1 - o))]; }, [1, 1], { norm: ln, flip: r() < 0.5, bend: w * 0.07 });
  }
  const rim = ms.filter(m => m[1] < mid.y + 0.15), hang = Math.round((sp.weep || 6) * (F.s < 0.6 ? 0.5 : F.wild ? 1.3 : 1));
  for (let i = 0; i < hang && F.s > 0.3; i++) {
    const m = rim[i % rim.length], a = Math.atan2(m[2], m[0]) + (r() - 0.5) * 2, o = V(Math.cos(a), 0, Math.sin(a)), p = V(m[0] + o.x * m[3] * 0.82, m[1] - m[4] * (0.1 + r() * 0.35), m[2] + o.z * m[5] * 0.82), long = sp.weep ? 1.75 : 1, w = size * (0.8 + r() * 0.3);
    B.card(p, o.clone().add(V((r() - 0.5) * 0.7, 0.25, (r() - 0.5) * 0.7)).normalize(), UP.clone().addScaledVector(o, -0.35).normalize(), w * (sp.weep ? 0.95 : 1), w * long, uvOf(KIND.spray), (q, v) => { const l = (0.95 - 0.25 * v) * (0.9 + 0.2 * r()); return [l, l, l]; }, [1, 1], { hang: true, norm: o.clone().addScaledVector(UP, 0.7).normalize(), flip: r() < 0.5 });
  }
}
// one fruit, hanging from (0, 0, 0): unit radius profiles, t from the stem down
const dip = (x, w) => Math.exp(-((x / w) ** 2)), seam = a => dip(Math.abs(((a - Math.PI + 3 * Math.PI) % TAU) - Math.PI), 0.3);
const SHAPE = [
  (a, t, f) => [Math.sin(f) * (1.02 + 0.1 * Math.cos(f)) * (1 + 0.05 * Math.cos(a * 5) * t * t), Math.cos(f) * 0.93 - 0.36 * dip(t, 0.13) + 0.2 * dip(1 - t, 0.1)],
  (a, t, f) => [Math.sin(f) * lerp(0.5, 1.04, smooth(0.16, 0.66, t)), (f < Math.PI / 2 ? Math.cos(f) * 1.6 : Math.cos(f) * 0.92) + 0.1 * dip(1 - t, 0.09)],
  (a, t, f) => [Math.sin(f) * 0.86 * (1 - 0.1 * seam(a)), Math.cos(f) * 1.1 - 0.12 * dip(t, 0.1)],
  (a, t, f) => [Math.sin(f) * (1 + 0.05 * Math.cos(f)), Math.cos(f) * 0.94 - 0.26 * dip(t, 0.12)],
  (a, t, f) => [Math.sin(f) * 1.03 * (1 - 0.13 * seam(a) * Math.sin(f)), Math.cos(f) * 0.95 - 0.3 * dip(t, 0.12) - 0.16 * dip(1 - t, 0.07)],
];
const TOP = [0.57, 1.6, 0.98, 0.68, 0.65], LOW = [0.8, 0.86, 1.1, 0.94, 1.11];      // from a fruit's middle to where its stem goes in, and to its lowest point
function hangFruit(B, sp, m, R, step, hi, sway = [1, 1], far = false) {
  const k = sp.k, sg = hi ? 28 : sp.fruit.pair ? 7 : far ? 8 : 10, st = hi ? 18 : sp.fruit.pair ? 4 : 5, stemCol = paint(hex(k === 3 ? '#6a7a34' : k === 4 ? '#b09a70' : '#5a4028')), c = step === 4 ? [1, 1, 1] : paint(hex(step === 3 ? sp.fruit.turn : sp.fruit.green)), cell = step === 4 ? k : SKIN.green;
  const one = (at, turn, q) => { const mm = m.clone().multiply(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(q, turn, 0)), V(1, 1, 1)));
    B.surf(sg, st, (a, t) => { const [x, y] = SHAPE[k](a, t, Math.PI * t); return V(Math.cos(a) * x * R, y * R, Math.sin(a) * x * R); }, (u, t) => skinUv(cell, u, t), (p, n, a, t) => { const o = 0.72 + 0.4 * smooth(1, 0.25, t); return c.map(v => v * o); }, sway, mm); };
  const stem = (a, b, w) => B.tube(Array.from({ length: hi ? 6 : 2 }, (_, i) => { const t = i / (hi ? 5 : 1); return a.clone().lerp(b, t).add(V(Math.sin(t * Math.PI) * R * 0.25, 0, 0)).applyMatrix4(m); }), t => R * w * (1 + 0.5 * dip(t, 0.2)), hi ? 7 : 3, () => stemCol, sway, (u, v) => skinUv(SKIN.plank, u, v));
  if (sp.fruit.pair) { const d = R * 1.12, h = R * 2.5; for (const s of [-1, 1]) { const at = V(s * d, -h - (s > 0 ? R * 0.5 : 0), s * R * 0.2); one(at, s, s * 0.2); stem(V(0, 0, 0), at.clone().add(V(0, R * TOP[k], 0)), 0.11); } }
  else { const h = R * (k === 1 ? 0.5 : 0.42); one(V(0, -h - R * TOP[k], 0), 0, 0); stem(V(0, 0, 0), V(0, -h - R * 0.04, 0), 0.12); }
}
const drop = sp => sp.fruit.r * (sp.fruit.pair ? 2.5 + 0.5 + LOW[3] : (sp.k === 1 ? 0.5 : 0.42) + TOP[sp.k] + LOW[sp.k]);      // stem to lowest point
// where the fruit hangs: spread over the outside of the crown, more of it where the light and the camera come from
function spots(F, n, r) {
  const out = [];
  for (let tries = 0; out.length < n && tries < 40; tries++) for (let i = 0; i < F.ms.length && out.length < n; i++) {
    const m = F.ms[i], a = r() * TAU, h = lerp(-0.3, 0.72, r()), q = Math.sqrt(1 - h * h), p = V(m[0] + Math.cos(a) * q * m[3] * 1.1, m[1] + h * m[4] * 1.12, m[2] + Math.sin(a) * q * m[5] * 1.1); p.stem = V(-Math.cos(a) * q * 0.4, 1 - 0.75 * Math.max(0, h), -Math.sin(a) * q * 0.4).normalize();
    if (inside(F.ms, p, i, 1.05) || out.some(o => o.distanceTo(p) < (0.52 - tries * 0.008) * F.s)) continue; out.push(p);
  }
  return out;
}
function soil(B, r, stage, k) {                    // the hole it was planted in: dug, then a ring of dark earth
  const R = [0.52, 0.5, 0.52, 0.62, 0.7][stage], rim = [0.13, 0.09, 0.06, 0.05, 0.05][stage], s = r() * 20, c0 = hex('#3a2a1e'), c1 = hex('#8a6a48'), dug = stage === 0;
  B.surf(18, 5, (a, t) => { const w = 1 + 0.09 * Math.sin(a * 3 + s) + 0.05 * Math.sin(a * 7 + s); const y = dug ? along([0.035, 0.03, 0.06, 0.13, 0.08, -0.04], t) * (1 + 0.2 * Math.sin(a * 5 + s)) : lerp(rim + 0.03, -0.04, t * t); return V(Math.cos(a) * t * R * w, y, Math.sin(a) * t * R * w); }, (u, t) => { const a = u * TAU; return skinUv(SKIN.soil, 0.5 + Math.cos(a) * t * 0.5, 0.5 + Math.sin(a) * t * 0.5); }, (p, n, a, t) => paint(mix(c0, c1, dug ? smooth(0.35, 0.75, t) : 0.25 + 0.3 * t), dug && t < 0.45 ? 0.55 : 1), [0, 0], null, true);
  for (let i = 0; i < (dug ? 9 : 5); i++) { const a = i * GOLD + s, d = R * (0.8 + r() * 0.35), q = 0.035 + r() * 0.04; B.surf(5, 3, (b, t) => V(Math.cos(a) * d + Math.sin(Math.PI * t) * Math.cos(b) * q * 1.2, 0.03 + Math.cos(Math.PI * t) * q * 0.8, Math.sin(a) * d + Math.sin(Math.PI * t) * Math.sin(b) * q), (u, t) => skinUv(SKIN.soil, u, t), () => paint(mix(c0, c1, 0.4 + r() * 0.1)), [0, 0]); }
}
function tag(B, sp, c, q, w) {                     // a card on a string, printed both sides
  const cell = (ax, s, u, v) => (ax === 2 ? skinUv(5 + sp.k, u, v) : skinUv(SKIN.flat, 0.5, 0.5)); B.box(c, V(w / 2, w / 3, 0.009), q, cell, [1, 1, 1], [0, 0]);
}
const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
function stake(B, sp, x, z, h, w) {                // rough stake, its top hammered pale, twine to the stem, the shop's tag
  B.box(V(x, h / 2 - 0.05, z), V(0.032, h / 2 + 0.05, 0.032), Q(0.03, 0.3, 0.05), (ax, s, u, v) => skinUv(SKIN.plank, u, v), paint(hex('#b08a5c')), [0, 0]);
  B.box(V(x - 0.006, h + 0.005, z + 0.01), V(0.042, 0.02, 0.042), Q(0.03, 0.3, 0.05), (ax, s, u, v) => skinUv(SKIN.plank, u, v), paint(hex('#f0dcb8')), [0, 0]);
  B.tube([V(x, h * 0.66, z), V(x * 0.4, h * 0.63, z * 0.4 + 0.03), V(-0.03, h * 0.66, 0.02), V(x * 0.5, h * 0.7, z * 0.5 - 0.03), V(x, h * 0.68, z)], () => 0.009, 3, () => paint(hex('#e0c890')), [0, 0], (u, v) => skinUv(SKIN.sack, u, v));
  tag(B, sp, V(x + 0.02, h * 0.74 - w * 0.12, z + 0.075), Q(-0.42, 0.12, -0.07), w);
}
function snowOn(B, F, r) {                         // a cap on every mass, and icicles under the rim
  F.ms.forEach(([x, y, z, a, b, c], mi) => {
    const s = r() * TAU, dx = mi ? x / Math.hypot(x, z) * 0.1 * a : 0, dz = mi ? z / Math.hypot(x, z) * 0.1 * c : 0, R = mi ? 0.62 : 0.7, th = 0.1 + 0.05 * F.s;
    B.surf(11, 4, (q, t) => { const W = R * (1 + 0.16 * Math.sin(q * 2 + s) + 0.13 * Math.sin(q * 5 + s * 2)) * along([0, 0.45, 0.82, 1, 0.98], t), h = Math.sqrt(Math.max(0, 1 - W * W)), up = along([1, 0.95, 0.75, 0.2, -0.4], t) * th; return V(x + dx + Math.cos(q) * W * a, y + h * b * 1.06 + up, z + dz + Math.sin(q) * W * c); }, (u, t) => skinUv(SKIN.flat, 0.5 + Math.cos(u * TAU) * t * 0.48, 0.5 + Math.sin(u * TAU) * t * 0.48), (p, n, q, t) => mix([1.02, 1.05, 1.1], [0.5, 0.7, 0.95], smooth(0.5, 1, t)), [1, 1], null, true);
  });
  const rim = F.ms.slice(1); for (let i = 0, n = Math.round(15 * F.s); i < n && rim.length; i++) { const m = rim[i % rim.length], a = Math.atan2(m[2], m[0]) + (r() - 0.5) * 1.9, p = V(m[0] + Math.cos(a) * m[3] * 0.95, m[1] - m[4] * 0.35, m[2] + Math.sin(a) * m[5] * 0.95), h = 0.2 + r() * 0.26; B.tube([p, p.clone().add(V(0, -h, 0))], t => lerp(0.034, 0.003, t), 4, (q, n2, t) => mix([0.9, 1, 1.05], [0.5, 0.82, 1.05], t), [1, 1], (u, v) => skinUv(SKIN.flat, u, v)); }
}
function bandage(B, spine, F, r) {                 // the apple's trunk has been in the wars
  const t = 0.52, p = spine(t), R = F.tr * (1 - 0.52 * t) * 1.13; for (const s of [-1, 1]) for (const face of F.wild ? [0.2, 2.6] : [0.2]) {
    const n = 5, w = 0.055 * F.s ** 0.5, base = B.p.length / 3; for (let i = 0; i <= n; i++) { const q = i / n * 2 - 1, a = Math.PI / 2 - face + q * 1.15, d = V(Math.cos(a), 0, Math.sin(a)); for (const e of [-1, 1]) B.v(p.clone().addScaledVector(d, R + 0.012 + (s > 0 ? 0.006 : 0)).add(V(0, s * q * 0.17 * F.s + e * w, 0)), d, skinUv(SKIN.plaster, i / n, e * 0.5 + 0.5), [1, 1, 1], [1, 0]); }
    for (let i = 0; i < n; i++) { const q = base + i * 2; B.i.push(q, q + 1, q + 3, q, q + 3, q + 2); }
  }
}

// ------------------------------------------------------------------ a tree
// Size by stage. s: scale of the grown form; n: leaf masses round the rim; card: leaf card size.
const GROW = [null, { s: 0.2, n: 0, tr: 0.022, card: 0.52 }, { s: 0.5, n: 3, tr: 0.055, card: 0.74 }, { s: 0.77, n: 4, tr: 0.75, card: 0.9 }, { s: 1, n: 5, tr: 1, card: 1 }, { s: 1.12, n: 6, tr: 1.75, card: 1.16, wild: true }];
function formOf(sp, at) {
  const G = GROW[at]; if (at === 1) { const slim = sp.k === 1 || sp.k === 3; return { s: 0.2, card: G.card, tr: G.tr, top: 0.52, ms: [[0.01, 0.56, 0, slim ? 0.13 : 0.2, slim ? 0.22 : 0.13, slim ? 0.13 : 0.2]] }; }
  const wide = G.wild ? 1.27 : at === 2 ? 0.54 : G.s, tall = G.s, ms = sp.form(G.n).map(([x, y, z, a, b, c]) => [x * wide, y * tall + (at === 2 ? 0.12 : 0), z * wide, a * wide, b * tall * (at === 2 ? 1.1 : 1), c * wide]);
  return { s: G.s, card: G.card, wild: G.wild, tr: at === 2 ? G.tr : sp.trunk * G.tr, top: (sp.trunkTop || sp.fork) * tall, ms };
}
const cache = new Map(), once = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
function body(id, at, v) {
  return once(`${id}|${at}|${v}`, () => {
    const sp = spOf(id), r = rng(sp.k * 977 + at * 131 + v * 37 + 11), W = new Build(), L = new Build(), P = new Build();
    if (at === 0) {                                // just planted: a whip, a few leaves, a stake twice its size
      const stemC = paint(hex(sp.bark[1]), 0.8); W.tube([V(0, 0, 0), V(0.02, 0.2, 0.01), V(-0.01, 0.38, 0), V(0.015, 0.52, 0.01)], t => lerp(0.02, 0.009, t), 5, () => stemC, [1, 0]);
      for (let i = 0; i < 8; i++) { const t = 0.42 + i * 0.08, a = i * GOLD + v, o = V(Math.cos(a), 0, Math.sin(a)), l = 0.24 - i * 0.008, up = i > 5 ? 0.9 : 0.35; L.card(V(0, t * 0.52, 0).addScaledVector(o, l * 0.46).add(V(0, l * up * 0.4, 0)), V(-o.x * up, 1, -o.z * up).normalize(), V(-o.z, 0, o.x), l, l, (u, y) => leafUv(sp.k, KIND.one, u, y), () => [1, 1, 1], [1, 0.4], { norm: V(o.x * 0.4, 1, o.z * 0.4).normalize() }); }
      soil(P, r, 0, sp.k); stake(P, sp, 0.13, -0.03, 0.78, 0.34); if (sp.snow) soilSnow(P, r);
    } else {
      const F = formOf(sp, at), spine = wood(W, sp, F, r); crown(L, sp, F, r);
      if (at < 5) soil(P, r, at, sp.k); if (at === 1) stake(P, sp, 0.36, 0.1, 0.7, 0.34);
      if (sp.snow) { snowOn(P, F, r); soilSnow(P, r, at); } if (sp.k === 0 && at > 2) bandage(P, spine, F, r);
      if (at === 5) for (let i = 0; i < 9; i++) { const a = i * GOLD, d = 0.6 + r() * 1.3; L.card(V(Math.cos(a) * d, 0.035, Math.sin(a) * d), V((r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3).normalize(), V(r() - 0.5, 0, r() - 0.5), 0.3, 0.3, (u, y) => leafUv(sp.k, KIND.one, u, y), () => [0.9, 0.8, 0.6], [0, 0], { norm: UP }); }
    }
    return { wood: W.geo(), leaves: L.geo(), plain: P.geo(), tris: W.tris + L.tris + P.tris };
  });
}
function soilSnow(B, r, at = 0) { for (let i = 0; i < 4; i++) { const a = i * 1.7 + r(), d = 0.55 + r() * 0.12, q = 0.1 + r() * 0.08; B.surf(7, 3, (b, t) => V(Math.cos(a) * d + Math.sin(Math.PI * t / 2) * Math.cos(b) * q * 1.4, Math.cos(Math.PI * t / 2) * 0.07 + 0.02, Math.sin(a) * d + Math.sin(Math.PI * t / 2) * Math.sin(b) * q), (u, t) => skinUv(SKIN.flat, u, t), () => [0.98, 1.02, 1.08], [0, 0], null, true); } }
// what is on it. step 0 blossom, 1 petals and nubs, 2 green fruit, 3 turning, 4 ripe
export const ripeStep = f => (f >= 0.999 ? 4 : f >= 0.75 ? 3 : f >= 0.45 ? 2 : f >= 0.25 ? 1 : 0);
function bearing(id, at, v, step) {
  return once(`${id}|${at}|${v}|f${step}`, () => {
    const sp = spOf(id), F = formOf(sp, at), r = rng(sp.k * 53 + at * 7 + v * 19 + 5), B = new Build(), L = new Build(), N = [], wild = at === 5, n = Math.round(sp.fruit.n * (at === 3 ? 0.6 : wild ? 1.1 : 1)), P = spots(F, n, r);
    if (step < 2) for (const [i, p] of [...P, ...spots(F, step ? 8 : 34, r)].entries()) { if (step && i % 2) continue; const m = F.ms.reduce((a, b) => (p.distanceTo(V(b[0], b[1], b[2])) < p.distanceTo(V(a[0], a[1], a[2])) ? b : a)), o = p.clone().sub(V(m[0], m[1], m[2])).normalize(), w = (0.42 + r() * 0.16) * (step ? 0.75 : 1); L.card(p, o.clone().addScaledVector(UP, 0.7).normalize(), V(r() - 0.5, 0.1, r() - 0.5), w, w, (u, y) => leafUv(sp.k, KIND.flower, u, y), () => [1.05, 1.05, 1.05], [1, 1], { norm: o.addScaledVector(UP, 0.8).normalize() }); }
    if (step) for (const p of P) { const R = sp.fruit.r * [0, 0.36, 0.62, 0.86, 1][step] * (0.9 + r() * 0.2) * (at === 3 ? 0.85 : 1), m = new THREE.Matrix4().compose(p.clone().addScaledVector(p.stem, R * (sp.fruit.pair ? 2.2 : 0.42 + TOP[sp.k])), new THREE.Quaternion().setFromUnitVectors(UP, sp.fruit.pair ? p.stem.clone().addScaledVector(UP, 1.8).normalize() : p.stem).multiply(Q(0, r() * TAU, 0)), V(1, 1, 1)); hangFruit(B, sp, m, R, step, false, [1, 1], wild); if (step === 4) N.push(p); }
    if (wild) for (let i = 0; i < 8; i++) {        // windfalls, lying as they fell
      const a = i * GOLD + v, d = 0.75 + r() * 1.15, R = sp.fruit.r * (0.88 + r() * 0.16), tilt = Q(1.2 + r() * 0.7, 0, 0), turn = Q(0, r() * TAU, 0), m = new THREE.Matrix4().compose(V(Math.cos(a) * d, R * 0.92, Math.sin(a) * d), turn.multiply(tilt), V(1, 1, 1)); m.multiply(new THREE.Matrix4().makeTranslation(0, R * (sp.fruit.pair ? 2.7 : TOP[sp.k] + 0.42), 0)); hangFruit(B, sp, m, R, 4, false, [0, 0], true);
    }
    return { fruit: B.geo(), flowers: L.geo(), motes: moteGeo(sp, F, N, r), tris: B.tris + L.tris };
  });
}
function moteGeo(sp, F, at, r) {
  if (!at.length || !{ 1: 1, 3: 1, 4: 1 }[sp.k]) return null;
  const p = [], q = [], ix = [], n = sp.k === 1 ? at.length : 16;
  for (let i = 0; i < n; i++) { const c = at[i % at.length], y = sp.k === 1 ? c.y - sp.fruit.r * 0.95 : c.y, far = sp.k === 1 ? Math.max(0.2, y - 0.03) : sp.k === 3 ? 1.1 : Math.max(0.3, y - 0.1), ph = r(), b = p.length / 3; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(c.x, y, c.z); q.push(x, z, ph, far); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aMote', new THREE.Float32BufferAttribute(q, 4)); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(V(0, 2, 0), 3.4); g.userData.shared = true; return g;
}
const puddle = at => once('puddle' + at, () => { const s = [0, 0, 0.5, 0.75, 1, 1.35][at], g = new THREE.BufferGeometry(), p = [0.72 * s, 0.075, 0.74 * s], ix = [], n = 26; for (let i = 0; i <= n; i++) { const a = i / n * TAU, w = (0.6 + 0.1 * Math.sin(a * 2 + 1) + 0.06 * Math.sin(a * 5)) * s; p.push(0.72 * s + Math.cos(a) * w * 1.15, 0.075, 0.74 * s + Math.sin(a) * w * 0.85); if (i) ix.push(0, i + 1, i); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix); g.computeBoundingSphere(); g.userData.shared = true; return g; });

const mesh = (geo, mat, cast, depth) => { const o = new THREE.Mesh(geo, mat); o.castShadow = cast; o.receiveShadow = true; if (depth) o.customDepthMaterial = depth; return o; };
function assemble(id, at, v, step) {
  const sp = spOf(id), m = mats(), b = body(id, at, v), g = new THREE.Group(), fruit = new THREE.Group(); let tris = b.tris;
  g.add(mesh(b.wood, sp.embers && at > 1 ? m.coal : m.wood, true), mesh(b.leaves, m.leaves, true, m.depth)); if (b.plain) g.add(mesh(b.plain, m.plain, true)); if (sp.k === 1 && at > 1) { const p = mesh(puddle(at), m.wet, false); p.renderOrder = 1; g.add(p); }
  if (step >= 0) { const f = bearing(id, at, v, step); if (f.flowers) fruit.add(mesh(f.flowers, m.leaves, false, m.depth)); if (f.fruit) fruit.add(mesh(f.fruit, sp.embers && step === 4 ? m.hot : m.fruit, true)); if (f.motes) { const o = mesh(f.motes, m.motes[sp.k], false); o.receiveShadow = false; o.renderOrder = 2; fruit.add(o); } tris += f.tris; }
  g.add(fruit); return { g, fruit, tris };
}
const VARIANTS = 2;
function finish({ g, fruit, tris }, id, turn, name, more) { g.rotation.y = turn; const o = new THREE.Group(); o.add(g); o.name = name; Object.assign(o.userData, { crop: id, fruit, tris, ...more }); return o; }
/** A planted tree. fruit: how far along what it bears is (only a grown tree bears; one nearly grown is in blossom). */
export function buildFruitTree(cropId, stage, { fruit, grown = false } = {}, seed = 1) {
  const at = grown ? 4 : clamp(Math.round(stage || 0), 0, 4), s = seed >>> 0, step = at === 4 ? ripeStep(fruit ?? 1) : at === 3 ? 0 : -1;
  return finish(assemble(cropId, at, s % VARIANTS, step), cropId, at < 2 ? ((s % 7) - 3) * 0.06 : rng(s + 9)() * TAU, 'fruit_tree', { stage: at, ripe: step === 4 });
}
/** An old one in the wild, always ripe: hide userData.fruit (its fruit and the windfalls) once it is picked. */
export function buildWildFruitTree(cropId, seed = 1) { const s = seed >>> 0; return finish(assemble(cropId, 5, s % VARIANTS, 4), cropId, rng(s + 5)() * TAU, 'wild_fruit_tree', { ripe: true }); }
/** One picked fruit (two cherries on their stalk), a leaf still on it. */
export function buildFruit(cropId) {
  const sp = spOf(cropId), m = mats(), { f, l } = once('one|' + cropId, () => {
    const B = new Build(), L = new Build(), R = sp.fruit.r, h = drop(sp); hangFruit(B, sp, new THREE.Matrix4().compose(V(0, h, 0), Q(0, sp.k === 2 || sp.k === 4 ? 1.1 : -0.5, 0), V(1, 1, 1)), R, 4, true, [0, 0]);
    const w = R * 1.7, n = 4, a = 0.35; for (const [turn, k] of sp.fruit.pair ? [[a, 1], [a + 2.8, 0.85]] : [[a, 1]]) { const d = V(Math.cos(turn), 0, Math.sin(turn)), side = V(-d.z, 0, d.x), base = L.p.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, y = Math.sin(t * 2.4) * 0.34 - t * t * 0.42, p = V(0, h - R * 0.06, 0).addScaledVector(d, t * w * k).add(V(0, y * w * k, 0)); for (const e of [-1, 1]) L.v(p.clone().addScaledVector(side, e * w * k * 0.5).add(V(0, 0.05 * w, 0)), V(d.x * 0.3 + side.x * e * 0.35, 1, d.z * 0.3 + side.z * e * 0.35).normalize(), leafUv(sp.k, KIND.one, t, e * 0.5 + 0.5), [1, 1, 1], [0, 0]); } for (let i = 0; i < n; i++) { const q = base + i * 2; L.i.push(q, q + 1, q + 3, q, q + 3, q + 2); } }
    return { f: B.geo(), l: L.geo() };
  });
  const g = new THREE.Group(); g.add(mesh(f, sp.embers ? m.hot : m.fruit, true), mesh(l, m.leaves, true, m.depth)); g.name = 'fruit'; g.userData.crop = cropId; return g;
}
/** A sapling as it is sold or carried: roots balled in sacking, tied, with the shop's tag. Takes the sapling's id (or its crop's). */
export function buildSapling(saplingId) {
  const id = PLANTS[saplingId]?.crop || (ORCHARD[saplingId] ? saplingId : null) || 'crop_bruised_apple', sp = spOf(id), m = mats(), q = once('sapling|' + id, () => {
    const r = rng(sp.k + 71), W = new Build(), L = new Build(), P = new Build(), c = paint(hex(sp.bark[1]), 0.85), sack = [1, 0.95, 0.85];
    P.surf(16, 8, (a, t) => { const f = Math.PI * t, fold = 1 + 0.05 * Math.sin(a * 7) * (1 - t) + 0.03 * Math.sin(a * 3 + 1); return V(Math.sin(f) * Math.cos(a) * 0.18 * fold, 0.145 + Math.cos(f) * 0.15 * (t > 0.8 ? 0.96 : 1), Math.sin(f) * Math.sin(a) * 0.18 * fold); }, (u, t) => skinUv(SKIN.sack, u, t), (p, n, a, t) => sack.map(v => v * (0.55 + 0.5 * smooth(0, 0.25, p.y))), [0, 0]);
    P.surf(12, 2, (a, t) => V(Math.cos(a) * (0.05 + t * 0.055 * (1 + 0.3 * Math.sin(a * 5))), 0.28 + t * (0.075 + 0.02 * Math.sin(a * 4)), Math.sin(a) * (0.05 + t * 0.055 * (1 + 0.3 * Math.sin(a * 5)))), (u, t) => skinUv(SKIN.sack, u, t * 0.4), () => sack.map(v => v * 0.9), [0, 0], null, true);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, a2 = (i + 1) / 12 * TAU, e = t => V(Math.cos(t) * 0.062, 0.288, Math.sin(t) * 0.062); P.tube([e(a), e(a2)], () => 0.012, 4, () => paint(hex('#c23a2c')), [0, 0], () => skinUv(SKIN.flat, 0.5, 0.5)); }
    W.tube([V(0, 0.2, 0), V(0.02, 0.42, 0.01), V(-0.012, 0.6, 0), V(0.012, 0.76, 0)], t => lerp(0.02, 0.008, t), 6, () => c, [0, 0]);
    for (let i = 0; i < 11; i++) { const y = 0.42 + i * 0.034, a = i * GOLD, o = V(Math.cos(a), 0, Math.sin(a)), l = 0.23 - i * 0.006, up = i > 8 ? 1.1 : 0.45; L.card(V(0, y, 0).addScaledVector(o, l * 0.46).add(V(0, l * up * 0.4, 0)), V(-o.x * up, 1, -o.z * up).normalize(), V(-o.z, 0, o.x), l, l, (u, t) => leafUv(sp.k, KIND.one, u, t), () => [1, 1, 1], [0, 0], { norm: V(o.x * 0.4, 1, o.z * 0.4).normalize() }); }
    P.tube([V(0.03, 0.29, 0.06), V(0.08, 0.27, 0.16), V(0.07, 0.23, 0.2)], () => 0.005, 3, () => paint(hex('#e0c890')), [0, 0], () => skinUv(SKIN.flat, 0.5, 0.5)); tag(P, sp, V(0.07, 0.16, 0.215), Q(-0.22, 0.1, -0.1), 0.21);
    return { w: W.geo(), l: L.geo(), p: P.geo() };
  });
  const g = new THREE.Group(); g.add(mesh(q.w, m.wood, true), mesh(q.l, m.leaves, true, m.depth), mesh(q.p, m.plain, true)); g.name = 'sapling'; g.userData.crop = id; return g;
}
export const orchardStats = () => ({ geometries: cache.size });
