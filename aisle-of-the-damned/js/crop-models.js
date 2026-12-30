// Aisle of the Damned: what grows in the yard's beds and in wild patches (Farming), sculpted and painted in code.
//
//   buildBed({ watered, compost })  -> THREE.Group, farming.js BED: furrowed soil edged with old crate boards
//   buildCrop(cropId, stage, seed)  -> a whole bed's planting, stage 0 (a price tag in fresh soil) .. 4 (ripe)
//   buildWildCrop(cropId, seed)     -> one or a few that came up by themselves, no two alike, no bed
//   buildVine(cropId, on, seed)     -> a climber up whatever stands there. on: { key, geos (its shapes), s, a (which side, in its own space), flat, x, z (its middle) }; in that thing's space, full size
//   buildProduce(cropId)            -> one harvested piece, about half a metre, standing or lying on y = 0
//   buildSeedPacket(seedId)         -> the printed packet its seeds come in
//   CROP_IDS, cropTris(cropId, stage)
//
// Each plant has one 768 x 512 sheet painted the first time it is needed: two leaves cut out by alpha, the skin of the
// fruit, four small swatches, its price tag and a splash of soil. Colour and alpha are one texture; bump (red) and
// roughness (green) another. A planting is one merged mesh, so one draw call; three variants of each stage are kept and
// shared by every bed. The wind is the scenery's own, weighted by a `sway` attribute, and works instanced as well.
import * as THREE from 'three';
import { rng, canvas, tex, mix, rgba } from './fish-models.js';
import { uTime, uWind, uCalm, seeThrough } from './scenery-scatter.js';
import { BED, PLANTS } from './farming.js';
import { MATERIALS } from './items.js';

const TAU = Math.PI * 2, GOLD = 2.39996, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const wob = (a, s) => Math.sin(a * 2 + s) * 0.5 + Math.sin(a * 3 + s * 2.3) * 0.32 + Math.sin(a * 5 + s * 4.1) * 0.18;

// ------------------------------------------------------------------ the sheet
const W = 768, H = 512;
//             x    y    w    h
const CELL = {
  leaf: [0, 0, 256, 256], leaf2: [256, 0, 256, 256], skin: [0, 256, 256, 256],
  stem: [256, 256, 128, 128], flower: [384, 256, 128, 128], a: [256, 384, 128, 128], b: [384, 384, 128, 128],
  tag: [512, 0, 216, 168], ripe: [512, 168, 216, 168], wood: [732, 0, 36, 336], soil: [512, 340, 256, 172],
};
const CUT = ['leaf', 'leaf2', 'flower', 'soil'];         // cells whose shape is cut out by alpha
const cellUv = (c, u, v) => { const [x, y, w, h] = CELL[c]; return [(x + 2.5 + u * (w - 5)) / W, (y + 2.5 + v * (h - 5)) / H]; };      // v runs down

// A pen draws on colour (k 0), bump and roughness (k 1) and glow (k 2) at once.
function pens(w, h, glow) {
  const c = canvas(w, h), o = canvas(w / 2, h / 2), e = glow ? canvas(w / 2, h / 2) : null;
  const g = c.getContext('2d', { willReadFrequently: true }), q = o.getContext('2d'), l = e?.getContext('2d');
  q.scale(0.5, 0.5); q.fillStyle = 'rgb(128,190,0)'; q.fillRect(0, 0, w, h);
  if (l) { l.scale(0.5, 0.5); l.fillStyle = '#000'; l.fillRect(0, 0, w, h); }
  const each = f => { f(g, 0); f(q, 1); if (l) f(l, 2); };
  const inside = (r, f) => { each(x => { x.save(); x.beginPath(); x.rect(...r); x.clip(); x.translate(r[0], r[1]); }); f(r[2], r[3]); each(x => x.restore()); };
  return { c, o, e, g, q, l, each, inside, r: rng(7) };
}
const br = (bump, rough) => `rgb(${bump | 0},${rough | 0},0)`;

// One leaf from its stalk at (x, y) along ang. o: { col: [dark, mid, light], vein, edge, prof(t) half width 0..1,
// teeth: [n, depth], veins, curl, rough }
const OVATE = t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.8), LANCE = t => Math.sin(Math.PI * Math.pow(t, 0.6)) ** 0.9;
const HEART = t => (t < 0.12 ? 0.55 + t * 3.2 : Math.pow(Math.cos((t - 0.12) / 0.88 * Math.PI / 2), 0.8)), SPOON = t => Math.sin(Math.PI * Math.pow(t, 1.35)) ** 0.75;
function leafAt(P, x, y, ang, len, wid, o) {
  const prof = o.prof || OVATE, [n, dep] = o.teeth || [0, 0], N = Math.max(14, n * 4), pts = s => { const a = []; for (let i = 0; i <= N; i++) { const t = i / N; a.push([t * len, s * wid * prof(t) * (1 - dep * (0.5 + 0.5 * Math.cos(t * n * TAU)))]); } return a; };
  const L = pts(-1), R = pts(1), path = g => { g.beginPath(); g.moveTo(0, 0); for (const p of L) g.lineTo(...p); for (let i = N; i >= 0; i--) g.lineTo(...R[i]); g.closePath(); };
  const [dk, md, lt] = o.col, vein = o.vein || mix(lt, '#ffffe0', 0.4), nv = o.veins ?? 5, w = Math.max(1, wid * (o.veinW ?? 0.07));
  if (o.shadow) { const g = P.g; g.save(); g.translate(x + len * 0.03, y + len * 0.07); g.rotate(ang); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(6,14,24,0.4)'; path(g); g.fill(); g.restore(); }
  P.each((g, k) => {
    g.save(); g.translate(x, y); g.rotate(ang); path(g); g.save(); g.clip();
    if (k === 0) {
      const lit = Math.cos(ang) > -0.2 ? 1 : -1, gr = g.createLinearGradient(0, -wid * lit, 0, wid * lit);
      gr.addColorStop(0, mix(md, lt, 0.75)); gr.addColorStop(0.48, md); gr.addColorStop(0.52, mix(md, dk, 0.25)); gr.addColorStop(1, mix(md, dk, 0.7)); g.fillStyle = gr; g.fillRect(-2, -wid * 1.3, len + 4, wid * 2.6);
      const b = g.createLinearGradient(0, 0, len, 0); b.addColorStop(0, rgba(dk, 0.8)); b.addColorStop(0.35, rgba(dk, 0)); b.addColorStop(0.7, rgba(lt, 0)); b.addColorStop(1, rgba(o.tip || lt, o.tip ? 0.95 : 0.6)); g.fillStyle = b; g.fillRect(-2, -wid * 1.3, len + 4, wid * 2.6);
      if (len > 60) for (let i = 0; i < 26; i++) { const px = P.r() * len, py = (P.r() - 0.5) * wid * 2, s = 6 + P.r() * len * 0.09, l = g.createRadialGradient(px, py, 0, px, py, s); l.addColorStop(0, rgba(P.r() < 0.5 ? dk : lt, 0.22)); l.addColorStop(1, rgba(md, 0)); g.fillStyle = l; g.fillRect(px - s, py - s, s * 2, s * 2); }
    } else { g.fillStyle = k === 1 ? br(120, o.rough ?? 160) : o.glow ? rgba(o.glow, 0.28) : '#000'; g.fillRect(-2, -wid * 1.3, len + 4, wid * 2.6); }
    // side veins, the flesh swelling between them, then the midrib
    for (let i = 1; i <= nv; i++) for (const s of [-1, 1]) { const t = i / (nv + 1) * 0.86, x0 = t * len, x1 = Math.min(len, x0 + wid * 0.75), y1 = s * wid * 1.05;
      if (k === 1) { g.strokeStyle = br(200, o.rough ?? 160); g.lineWidth = len / (nv + 1) * 0.5; g.beginPath(); g.moveTo(x0 + len / nv * 0.4, 0); g.quadraticCurveTo(x0 + len / nv * 0.7, y1 * 0.5, x1 + len / nv * 0.4, y1); g.stroke(); }
      g.strokeStyle = k === 0 ? rgba(vein, 0.75) : k === 1 ? br(60, o.rough ?? 160) : o.glow ? rgba(o.glow, 0.9) : '#000'; g.lineWidth = w * 0.7; g.beginPath(); g.moveTo(x0, 0); g.quadraticCurveTo(x0 + wid * 0.22, y1 * 0.6, x1, y1); g.stroke(); }
    g.strokeStyle = k === 0 ? vein : k === 1 ? br(225, 150) : o.glow || '#000'; g.lineWidth = w * 1.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.93, 0); g.stroke();
    g.restore();
    if (k === 0) { path(g); g.strokeStyle = rgba(o.edge || mix(dk, '#0a1410', 0.3), o.edge ? 0.95 : 0.6); g.lineWidth = o.edge ? Math.max(1.5, wid * (o.edgeW ?? 0.09)) : 1.6; g.stroke(); }
    g.restore();
  });
}
const line = (P, x0, y0, x1, y1, w, col, bump = 190) => P.each((g, k) => { if (k === 2) return; g.strokeStyle = k ? br(bump, 170) : col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); });
// a leaf that fills its cell, stalk at the bottom. wid 0..1
const oneLeaf = (P, cell, o, wid = 0.94, stalk = 0) => P.inside(CELL[cell], (w, h) => { if (stalk) line(P, w / 2, h, w / 2, h * (1 - stalk) - 6, w * 0.05, o.vein || o.col[2]); leafAt(P, w / 2, h * (1 - stalk) - 1, -Math.PI / 2, h * (1 - stalk) - 6, (w / 2 - 4) * wid, o); });
// a stem with pairs of leaves up it. n pairs, each len x wid (px), spread: how far they stand out
const sprig = (P, cell, o, { n = 7, len = 78, wid = 26, spread = 1.05, stem = o.col[0], bend = 0, top = true, w0 = 7 }) => P.inside(CELL[cell], (w, h) => {
  const at = t => [w / 2 + Math.sin(t * 2.4) * bend, h - 2 - t * (h * 0.8)];
  for (let i = 0; i < 12; i++) line(P, ...at(i / 12), ...at((i + 1) / 12), lerp(w0, 2, i / 12), stem);
  for (let i = 0; i < n; i++) { const t = 0.1 + 0.88 * i / n, k = 1 - t * 0.5, [x, y] = at(t); for (const s of [-1, 1]) leafAt(P, x, y, -Math.PI / 2 + s * (spread - t * 0.45) + (P.r() - 0.5) * 0.2, len * k * (0.9 + P.r() * 0.2), wid * k, { ...o, shadow: true, veins: o.veins ?? 3 }); }
  if (top) leafAt(P, ...at(0.96), -Math.PI / 2, len * 0.62, wid * 0.6, { ...o, shadow: true, veins: 3 });
});
// petals from above, filling the flower cell
const bloom = (P, cell, { n = 6, col, eye, wid = 0.34, glow, rough = 150, eyeR = 0.24, prof = OVATE, edge }) => P.inside(CELL[cell], (w, h) => {
  const R = w / 2 - 3; for (let i = 0; i < n; i++) leafAt(P, w / 2, h / 2, i / n * TAU + 0.26, R, R * wid, { col, vein: col[0], veins: 2, prof, shadow: true, rough, glow, veinW: 0.05, edge, edgeW: 0.05 });
  P.each((g, k) => { const l = g.createRadialGradient(w / 2 - 4, h / 2 - 5, 1, w / 2, h / 2, R * eyeR); if (k === 0) { l.addColorStop(0, mix(eye, '#ffffff', 0.5)); l.addColorStop(0.6, eye); l.addColorStop(1, mix(eye, '#201008', 0.45)); g.fillStyle = l; } else g.fillStyle = k === 1 ? br(240, 140) : glow || '#000'; g.beginPath(); g.arc(w / 2, h / 2, R * eyeR, 0, TAU); g.fill(); });
});
// a skin: colours from its top (v 0) to its tip, then clouds and specks; more(w, h) paints on top
const skin = (P, cell, stops, { rough = 140, specks = 160, spot = [mix(stops[0][1], '#1a0c04', 0.5), mix(stops[0][1], '#ffffff', 0.4)], size = 2.2, rings = 0, long = 0, more } = {}) => P.inside(CELL[cell], (w, h) => {
  const { g, q, r } = P, l = g.createLinearGradient(0, 0, 0, h); for (const [at, c] of stops) l.addColorStop(at, c); g.fillStyle = l; g.fillRect(0, 0, w, h); q.fillStyle = br(128, rough); q.fillRect(0, 0, w, h);
  for (let i = 0; i < 44; i++) { const x = r() * w, y = r() * h, s = w * (0.06 + r() * 0.16), c = r() < 0.5 ? '255,238,200' : '30,6,30'; for (const X of [x - w, x, x + w]) { const k = g.createRadialGradient(X, y, 0, X, y, s); k.addColorStop(0, `rgba(${c},0.13)`); k.addColorStop(1, `rgba(${c},0)`); g.fillStyle = k; g.fillRect(X - s, y - s, s * 2, s * 2); } }
  for (let i = 0; i < rings; i++) { const y = h * Math.pow(r(), 1.2), x = r() * w, L = w * (0.1 + r() * 0.35); g.strokeStyle = rgba(spot[i % 2], 0.5); q.strokeStyle = i % 2 ? br(170, rough) : br(50, rough); for (const c of [g, q]) for (const X of [x - w, x]) { c.lineWidth = 1.4 + (i % 3); c.beginPath(); c.moveTo(X, y); c.quadraticCurveTo(X + L / 2, y + 3, X + L, y); c.stroke(); } }
  for (let i = 0; i < long; i++) { const x = (i + r() * 0.5) / long * w; g.strokeStyle = rgba(spot[i % 2], 0.42); q.strokeStyle = br(i % 2 ? 165 : 70, rough); for (const c of [g, q]) { c.lineWidth = 1.3 + r() * 1.6; c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x + (r() - 0.5) * 14, h / 2, x, h); c.stroke(); } }
  for (let i = 0; i < specks; i++) { const x = r() * w, y = r() * h, s = size * (0.5 + r()), d = i % 2; g.fillStyle = rgba(spot[d], 0.55); q.fillStyle = br(d ? 170 : 70, rough); for (const c of [g, q]) { c.beginPath(); c.ellipse(x, y, s * 1.4, s, 0, 0, TAU); c.fill(); } }
  more?.(w, h);
});
// a glowing crack: burnt lips, a bright core, a halo on the glow sheet
function crack(P, x, y, a, len, w, core, halo) {
  const pts = [[x, y]]; for (let i = 0; i < 7; i++) { a += (P.r() - 0.5) * 1.1; x += Math.cos(a) * len / 7; y += Math.sin(a) * len / 7; pts.push([x, y]); }
  for (const [g, c, lw] of [[P.g, '#1c0803', w * 3], [P.g, halo, w * 1.7], [P.g, core, w * 0.8], [P.l, rgba(halo, 0.35), w * 5], [P.l, halo, w * 2], [P.q, br(20, 150), w * 2.4]]) { if (!g) continue; g.strokeStyle = c; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); }
}

// ------------------------------------------------------------------ the picture on tags and packets, in a -1..1 box
function shape(g, fill, line, pts, w = 0.06) { g.beginPath(); pts(g); g.fillStyle = fill; g.fill(); g.strokeStyle = line; g.lineWidth = w * (g.thin || 1); g.lineJoin = 'round'; g.stroke(); }
const oval = (x, y, a, b, r = 0) => g => g.ellipse(x, y, a, b, r, 0, TAU);
const petal = (g, x, y, a, l, w, c, ink) => { g.save(); g.translate(x, y); g.rotate(a); shape(g, c, ink, q => { q.moveTo(0, 0); q.bezierCurveTo(l * 0.25, -w, l * 0.75, -w, l, 0); q.bezierCurveTo(l * 0.75, w, l * 0.25, w, 0, 0); }, 0.045); g.restore(); };
const shine = (g, x, y, a, b, r) => { g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill(); };
const tops = (g, c, ink, y, n = 5, l = 0.7, w = 0.16) => { for (let i = 0; i < n; i++) petal(g, 0, y, -Math.PI / 2 + (i - (n - 1) / 2) * 0.42, l, w, c, ink); };
const herbPic = (leaf, ink, bl, eye, big) => g => {
  g.thin = 0.4;
  for (const s of [-0.42, 0, 0.42]) { g.strokeStyle = ink; g.lineWidth = 0.08; g.beginPath(); g.moveTo(0, 0.95); g.quadraticCurveTo(s * 0.4, 0.3, s, -0.35); g.stroke(); for (let k = 0; k < 4; k++) { const t = 0.25 + k * 0.2, x = s * t * t, y = 0.95 - 1.3 * t; for (const d of [-1, 1]) petal(g, x, y, -Math.PI / 2 + d * 1.1, big ? 0.5 : 0.3, big ? 0.17 : 0.1, leaf, ink); } }
  if (bl) for (const [x, y] of [[-0.44, -0.4], [0, -0.55], [0.44, -0.4]]) { for (let i = 0; i < 6; i++) petal(g, x, y, i / 6 * TAU, big ? 0.36 : 0.29, 0.11, bl, ink); shape(g, eye, ink, oval(x, y, 0.09, 0.09), 0.03); }
  g.thin = 1;
};
const PICTURE = {
  crop_lumpy_potato: g => { shape(g, '#d9a35a', '#5a3010', q => { q.moveTo(-0.8, 0.1); q.bezierCurveTo(-0.9, -0.6, -0.3, -0.7, 0, -0.55); q.bezierCurveTo(0.4, -0.85, 0.95, -0.3, 0.82, 0.2); q.bezierCurveTo(0.8, 0.75, 0.2, 0.75, -0.1, 0.6); q.bezierCurveTo(-0.5, 0.8, -0.8, 0.5, -0.8, 0.1); }); for (const [x, y] of [[-0.4, 0], [0.1, -0.2], [0.45, 0.25], [0, 0.35]]) shape(g, '#8a5420', '#5a3010', oval(x, y, 0.09, 0.05), 0.02); shine(g, -0.35, -0.35, 0.2, 0.08, -0.4); },
  crop_bog_onion: g => { tops(g, '#5e9a58', '#1e3a24', -0.35, 3, 0.65, 0.09); shape(g, '#d8a83a', '#5a3a0c', q => { q.moveTo(-0.08, -0.55); q.bezierCurveTo(-0.2, -0.2, -0.85, -0.2, -0.8, 0.3); q.bezierCurveTo(-0.75, 0.85, 0.75, 0.85, 0.8, 0.3); q.bezierCurveTo(0.85, -0.2, 0.2, -0.2, 0.08, -0.55); }); g.strokeStyle = '#7e8a2c'; g.lineWidth = 0.05; for (const s of [-0.45, 0, 0.45]) { g.beginPath(); g.moveTo(0, -0.4); g.quadraticCurveTo(s * 1.4, 0.1, s * 0.8, 0.7); g.stroke(); } shine(g, -0.42, 0.12, 0.09, 0.2, 0.3); },
  crop_grave_beet: g => { tops(g, '#4c6a3e', '#2a1020', -0.1, 5, 0.85, 0.16); shape(g, '#a8184e', '#3c0418', q => { q.moveTo(0, -0.15); q.bezierCurveTo(0.7, -0.25, 0.8, 0.5, 0.1, 0.68); q.lineTo(0.02, 1); q.lineTo(-0.1, 0.68); q.bezierCurveTo(-0.8, 0.5, -0.7, -0.25, 0, -0.15); }); shine(g, -0.28, 0.12, 0.09, 0.16, 0.4); },
  crop_cinder_yam: g => { shape(g, '#5e2c22', '#1c0a06', q => { q.moveTo(-0.95, 0.35); q.bezierCurveTo(-0.6, -0.5, 0.3, -0.65, 0.95, -0.35); q.bezierCurveTo(0.75, 0.4, -0.2, 0.75, -0.95, 0.35); }); g.strokeStyle = '#ff9a2a'; g.lineWidth = 0.09; for (const p of [[-0.6, 0.2, -0.35, -0.05, -0.1, 0.12], [-0.05, -0.3, 0.1, 0, 0.35, 0.05], [0.35, -0.35, 0.5, -0.2, 0.6, -0.3]]) { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.lineTo(p[4], p[5]); g.stroke(); } },
  crop_frost_radish: g => { tops(g, '#8fd0bc', '#1c4a5a', -0.15, 4, 0.8, 0.16); shape(g, '#5aa8ee', '#123a6a', q => { q.moveTo(0, -0.2); q.bezierCurveTo(0.65, -0.25, 0.7, 0.35, 0.08, 0.62); q.lineTo(0, 1); q.lineTo(-0.08, 0.62); q.bezierCurveTo(-0.7, 0.35, -0.65, -0.25, 0, -0.2); }); g.fillStyle = '#f4fcff'; g.beginPath(); g.moveTo(-0.34, 0.42); g.quadraticCurveTo(0, 0.25, 0.34, 0.42); g.lineTo(0.05, 0.68); g.lineTo(0, 0.95); g.lineTo(-0.05, 0.68); g.fill(); shine(g, -0.25, 0.02, 0.08, 0.14, 0.4); },
  crop_crooked_carrot: g => { tops(g, '#5cae3a', '#1e4a18', -0.35, 5, 0.6, 0.1); shape(g, '#f2791e', '#7a2c06', q => { q.moveTo(-0.32, -0.35); q.quadraticCurveTo(0, -0.55, 0.34, -0.32); q.bezierCurveTo(0.5, 0.15, 0.1, 0.3, 0.42, 0.95); q.bezierCurveTo(-0.2, 0.8, -0.4, 0.3, -0.32, -0.35); }); g.strokeStyle = '#b84c0a'; g.lineWidth = 0.05; for (const [x, y] of [[-0.25, -0.05], [0.05, 0.12], [-0.15, 0.35]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.2, y + 0.03); g.stroke(); } },
  crop_moss_cabbage: g => { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; shape(g, i % 2 ? '#4e8a3a' : '#5f9c40', '#1c3a18', oval(Math.cos(a) * 0.5, Math.sin(a) * 0.45, 0.42, 0.36, a), 0.05); } shape(g, '#b4d870', '#3a5a20', oval(0, 0, 0.46, 0.42)); g.strokeStyle = '#eef6c0'; g.lineWidth = 0.05; for (const s of [-1, 0, 1]) { g.beginPath(); g.moveTo(0, 0.38); g.quadraticCurveTo(s * 0.35, 0.05, s * 0.26, -0.28); g.stroke(); } },
  crop_pale_pumpkin: g => { shape(g, '#6a8a4a', '#26381c', q => { q.moveTo(-0.1, -0.45); q.lineTo(-0.02, -0.9); q.lineTo(0.22, -0.85); q.lineTo(0.12, -0.45); }); for (const [x, w] of [[-0.52, 0.4], [0.52, 0.4], [-0.27, 0.4], [0.27, 0.4], [0, 0.32]]) shape(g, '#f4ecd6', '#7a7488', oval(x, 0.15, w, 0.62), 0.05); shine(g, -0.32, -0.12, 0.08, 0.2, 0.3); },
  crop_scorched_corn: g => { shape(g, '#ffb020', '#5a2408', oval(0, -0.1, 0.36, 0.85)); for (let y = -0.75; y < 0.6; y += 0.17) for (let x = -0.24; x < 0.3; x += 0.16) { g.fillStyle = Math.sin(x * 40 + y * 23) > 0.35 ? '#3a1a10' : '#ffd860'; g.beginPath(); g.ellipse(x, y, 0.06, 0.065, 0, 0, TAU); g.fill(); } petal(g, 0, 0.95, -2.15, 1.15, 0.28, '#7a7a34', '#2a2410'); petal(g, 0, 0.95, -1, 1.15, 0.28, '#5a5a28', '#2a2410'); },
  crop_snow_pea: g => { g.save(); g.rotate(-0.5); shape(g, '#c8f0d0', '#3a7a6a', q => { q.moveTo(-0.95, 0); q.bezierCurveTo(-0.5, -0.5, 0.5, -0.5, 0.95, 0); q.bezierCurveTo(0.5, 0.42, -0.5, 0.42, -0.95, 0); }); for (const x of [-0.5, -0.17, 0.17, 0.5]) shape(g, '#f4fff8', '#7ac0a8', oval(x, -0.02, 0.15, 0.17), 0.04); g.restore(); },
  cellar_thyme: herbPic('#3f8a2c', '#16381a', '#d8b4ee', '#f0c040'), sporecap_sage: herbPic('#7e9a8c', '#2c3e3a', '#d050d0', '#f0c040', true), gravebloom: herbPic('#2c4438', '#0c1816', '#f4f2fa', '#7a4ab0', true), emberleaf: herbPic('#e04a14', '#5a1006', null, null, true), frostmint: herbPic('#36a8b0', '#0e4a5a', '#ffffff', '#a8e0f4'),
};
const picture = (g, id, x, y, s) => { g.save(); g.translate(x, y); g.scale(s, s); PICTURE[id](g); g.restore(); };

// The shelf tag that marks a bed: a price tag while it grows, a yellow offer once it is ripe.
function paintTags(P, id) {
  P.inside(CELL.tag, (w, h) => { const { g, q } = P; g.fillStyle = '#fbf3dc'; g.fillRect(0, 0, w, h); q.fillStyle = br(128, 150); q.fillRect(0, 0, w, h); g.fillStyle = '#c8321e'; g.fillRect(0, 0, w, 40); g.fillStyle = '#fff6e0'; g.font = '900 27px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('GROWING', w / 2, 30); picture(g, id, 66, 102, 54); g.fillStyle = '#2c2420'; for (let i = 0, x = 134; x < 200; i++) { const b = 2 + (i * 7 % 4); g.fillRect(x, 58, b, 62); x += b + 3 + (i % 2); } g.fillRect(134, 130, 66, 8); g.strokeStyle = '#8a5a2a'; g.lineWidth = 7; g.strokeRect(2, 2, w - 4, h - 4); });
  P.inside(CELL.ripe, (w, h) => { const { g, q } = P; g.fillStyle = '#ffd21c'; g.fillRect(0, 0, w, h); q.fillStyle = br(128, 130); q.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h * 0.66); for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#ffe768' : '#ffc400'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 190, i / 24 * TAU, (i + 1) / 24 * TAU); g.fill(); } g.restore(); g.fillStyle = '#d0201a'; g.fillRect(0, 0, w, 62); g.fillStyle = '#fff8d8'; g.font = '900 54px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('RIPE!', w / 2, 50); picture(g, id, w / 2, 116, 46); g.strokeStyle = '#8a1410'; g.lineWidth = 7; g.strokeRect(2, 2, w - 4, h - 4); });
  P.inside(CELL.wood, (w, h) => { const { g, q } = P; g.fillStyle = '#b98a54'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = P.r() * w; g.strokeStyle = i % 2 ? 'rgba(70,34,10,0.4)' : 'rgba(255,226,170,0.35)'; q.strokeStyle = br(i % 2 ? 60 : 190, 200); for (const c of [g, q]) { c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 3, h); c.stroke(); } } });
  // a splash of turned earth with a ragged edge, for wild patches
  P.inside(CELL.soil, (w, h) => { const { g, r } = P; g.save(); g.scale(w, h); for (let i = 0; i < 520; i++) { const a = r() * TAU, d = Math.pow(r(), 0.62) * 0.44, s = 0.012 + r() * 0.05 * (1.1 - d * 1.6); g.fillStyle = mix(['#4a2e1c', '#5e3c24', '#734c2e', '#3a2418'][i & 3], '#8a6038', r() * 0.25); g.beginPath(); g.ellipse(0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d, s, s, 0, 0, TAU); g.fill(); } g.restore(); });
}

// The painted sheet as textures: where nothing is painted the colour is its cell's own average, so soft edges and mipmaps
// never pull in black.
function finish(P, cut) {
  const w = P.c.width, h = P.c.height, img = P.g.getImageData(0, 0, w, h), d = img.data;
  for (const [x0, y0, cw, ch] of cut) {
    let R = 0, G = 0, B = 0, n = 0; for (let y = y0; y < y0 + ch; y += 2) for (let x = x0; x < x0 + cw; x += 2) { const i = (y * w + x) * 4; if (d[i + 3] > 200) { R += d[i]; G += d[i + 1]; B += d[i + 2]; n++; } }
    if (n) { R /= n; G /= n; B /= n; for (let y = y0; y < y0 + ch; y++) for (let x = x0; x < x0 + cw; x++) { const i = (y * w + x) * 4, a = d[i + 3] / 255; if (a < 0.98) { d[i] = d[i] * a + R * (1 - a); d[i + 1] = d[i + 1] * a + G * (1 - a); d[i + 2] = d[i + 2] * a + B * (1 - a); } } }
  }
  const map = new THREE.DataTexture(new Uint8Array(d.buffer), w, h); map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 4; map.colorSpace = THREE.SRGBColorSpace; map.needsUpdate = true;
  const orm = tex(P.o, false); orm.flipY = false; const glow = P.e && tex(P.e); if (glow) glow.flipY = false;
  return { map, orm, glow };
}

// ------------------------------------------------------------------ the material
function material(t, { glow = 0, cut = true, bump = 1.4, tall = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.orm, bumpScale: bump, roughnessMap: t.orm, roughness: 1, vertexColors: true, ...(cut ? { side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true } : {}), ...(t.glow ? { emissive: '#ffffff', emissiveMap: t.glow, emissiveIntensity: glow } : {}) });
  if (cut) {
    m.onBeforeCompile = s => {
      s.uniforms.uTime = uTime; s.uniforms.uWind = uWind; s.uniforms.uCalm = uCalm;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uTime, uWind, uCalm; varying float vPulse;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        { mat4 im = modelMatrix;
          #ifdef USE_INSTANCING
            im = modelMatrix * instanceMatrix;
          #endif
          vec3 ip = im[3].xyz + mat3(im) * vec3(position.x, 0.0, position.z); float w = uWind * uCalm;
          float sw = sin(uTime * 1.05 - ip.x * 0.34 - ip.z * 0.21) * 0.55 + sin(uTime * 2.3 + ip.x * 2.1 - ip.z * 1.7) * 0.28 + 0.2;
          transformed.xz += vec2(1.0, 0.6) * (sway * w * sw * 0.09); vPulse = uTime * 1.5 + ip.x * 2.0 + ip.z * 3.0; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPulse;')
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))      // leaves are lit from above whichever side you see
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_EMISSIVEMAP\n totalEmissiveRadiance *= 0.86 + 0.24 * sin(vPulse);\n#endif');
    };
    m.customProgramCacheKey = () => 'crop'; if (tall) seeThrough(m);      // corn and canes can stand between you and the camera
  }
  return m;
}

// ------------------------------------------------------------------ the mesh
class Build {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.s = []; this.i = []; this.tint = [1, 1, 1]; this.floor = 0; this.dark = 0.5; this.reach = 0.22; }
  // a surface at(u, v) -> Vector3. o: up (0..1 how far normals turn to the sky), sway(p, v), wrap, out: the middle it bulges away from
  surf(nu, nv, at, cell, o = {}) {
    const k0 = this.p.length / 3, P = [], cu = nv + 1, [r, g, b] = this.tint, uv = o.uv || ((u, v) => [u, v]);
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = at(i / nu, j / nv); P.push(p); this.uv.push(...cellUv(cell, ...uv(i / nu, j / nv))); const k = o.lit ?? lerp(this.dark, 1, smooth(0, this.reach, p.y - this.floor)); this.c.push(r * k, g * k, b * k); this.s.push(o.sway ? o.sway(p, j / nv) : 0); }
    const N = P.map(() => V(0, 0, 0)), a = V(0, 0, 0), c = V(0, 0, 0);
    const tri = (x, y, z) => { a.subVectors(P[y], P[x]); c.subVectors(P[z], P[x]); a.cross(c); if (a.lengthSq() < 1e-14) return; N[x].add(a); N[y].add(a); N[z].add(a); this.i.push(k0 + x, k0 + y, k0 + z); };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const k = i * cu + j, l = k + cu; tri(k, l, k + 1); tri(l, l + 1, k + 1); }
    if (o.wrap) for (let j = 0; j <= nv; j++) { const s = N[j].clone().add(N[nu * cu + j]); N[j].copy(s); N[nu * cu + j].copy(s); }
    if (o.wrap) for (const j of [0, nv]) { const s = V(0, 0, 0); for (let i = 0; i <= nu; i++) s.add(N[i * cu + j]); if (P[j].distanceToSquared(P[cu * (nu >> 1) + j]) < 1e-9) for (let i = 0; i <= nu; i++) N[i * cu + j].copy(s); }
    let flip = 0; if (o.out) P.forEach((p, k) => { flip += N[k].dot(a.subVectors(p, o.out(k % cu / nv))); }); else for (const q of N) flip += q.y;
    for (let k = 0; k < P.length; k++) { const q = N[k].normalize().multiplyScalar(flip < 0 ? -1 : 1); if (o.up) q.lerp(UP, o.up).normalize(); this.p.push(P[k].x, P[k].y, P[k].z); this.n.push(q.x, q.y, q.z); }
  }
  // a leaf from base, pointing az round the compass and el up from level, drooping as it goes
  leaf(base, az, el, len, wid, cell = 'leaf', { droop = 0.8, segs = 2, fold = 0.18, roll = 0, sway = 1, across = 2, up = 0.45, from = 0, twist = 0 } = {}) {
    const pts = [base.clone()], N = 6, side = V(-Math.sin(az), 0, Math.cos(az)); for (let i = 0; i < N; i++) { const e = el - droop * (i + 0.5) / N; pts.push(pts[i].clone().add(V(Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az)).multiplyScalar(len / N))); }
    const at = t => { const f = Math.min(N - 1e-6, t * N), i = Math.floor(f); return pts[i].clone().lerp(pts[i + 1], f - i); };
    this.surf(across, segs, (u, v) => { const p = at(1 - v), t = 1 - v, e = el - droop * t, x = (u - 0.5) * wid, ro = roll + twist * t, lift = Math.abs(u - 0.5) * 2 * fold * wid + x * Math.sin(ro); return p.addScaledVector(side, x * Math.cos(ro)).add(V(-Math.sin(e) * Math.cos(az) * lift, Math.cos(e) * lift, -Math.sin(e) * Math.sin(az) * lift)); }, cell, { up, uv: (u, v) => [u, v * (1 - from)], sway: sway ? (p, v) => (p.y - base.y > 0 ? (1 - v) * len * 1.3 : (1 - v) * len) * sway + Math.max(0, base.y - this.floor) * sway * 0.8 : null });
  }
  // a body turned round a spine(v), rad(v) thick; mod(a, v) lumps it
  body(spine, rad, nu, nv, cell = 'skin', { mod = null, sway = 0, uv, up = 0, lit } = {}) {
    const rings = []; let ref = null;
    for (let j = 0; j <= nv; j++) { const v = j / nv, d = spine(Math.min(1, v + 0.02)).sub(spine(Math.max(0, v - 0.02))).normalize(); ref ||= Math.abs(d.y) < 0.8 ? V(0, 1, 0) : V(1, 0, 0); const x = ref.clone().addScaledVector(d, -ref.dot(d)).normalize(); ref = x; rings.push([spine(v), x, d.clone().cross(x), rad(v)]); }
    this.surf(nu, nv, (u, v) => { const [c, x, y, r] = rings[Math.round(v * nv)], a = u * TAU, k = r * (mod ? mod(a, v) : 1); return c.clone().addScaledVector(x, Math.cos(a) * k).addScaledVector(y, Math.sin(a) * k); }, cell, { wrap: true, out: v => rings[Math.round(v * nv)][0], sway: sway ? p => Math.max(0, p.y - this.floor) * sway : null, uv, up, lit });
  }
  tube(a, b, r0, r1, cell = 'stem', n = 4, sway = 0) { this.body(t => a.clone().lerp(b, t), t => lerp(r0, r1, t), n, 1, cell, { sway }); }
  // a flower seen from its face: a cupped card
  flower(at, dir, size, { cell = 'flower', cup = 0.25, sway = 1, flat = false } = {}) {
    const n = dir.clone().normalize(), x = (Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).cross(n).normalize(), y = n.clone().cross(x), s = Math.max(0, at.y - this.floor) * sway * 1.3 + 0.05 * sway;
    this.surf(flat ? 1 : 2, flat ? 1 : 2, (u, v) => { const q = Math.abs(u - 0.5) + Math.abs(v - 0.5); return at.clone().addScaledVector(x, (u - 0.5) * size).addScaledVector(y, (v - 0.5) * size).addScaledVector(n, q * q * size * cup); }, cell, { up: 0.4, lit: 1, sway: () => s });
  }
  shade(t, k = 0.1, r = Math.random) { const a = 1 + (r() - 0.5) * 2 * k, h = (r() - 0.5) * k * 0.8; this.tint = [t[0] * (a + h), t[1] * a, t[2] * (a - h)]; return this; }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.uv, 2], ['color', this.c, 3], ['sway', this.s, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(this.i); g.computeBoundingSphere(); g.userData.shared = true; return g; }
}
const WHITE = [1, 1, 1];
const add = (p, x, y, z) => V(p.x + x, p.y + y, p.z + z), polar = (p, a, d, y = 0) => V(p.x + Math.cos(a) * d, p.y + y, p.z + Math.sin(a) * d);
const bulbR = (r, top = 0.18, tail = 0.05) => v => r * (v < 0.06 ? top * v / 0.06 : v > 0.94 ? tail * (1 - v) / 0.06 + 0.001 : Math.max(tail, Math.pow(Math.sin(Math.PI * Math.pow((v - 0.03) / 0.94, 0.8)), 0.72)));
const ellR = r => v => r * Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.62);

// the bed's soil: three ridges to plant on, along x
const ROWS = [-0.43, 0, 0.43], soilY = (x, z) => 0.125 + 0.05 * Math.cos(z / 0.43 * TAU);
const lump = (sd, k = 0.13) => (a, v) => 1 + k * (wob(a, sd + v * 3) + 0.7 * Math.sin(v * 9 + sd));

// ------------------------------------------------------------------ the plants
// paint(P) the sheet; bed: plants in each row; plant(B, at, s, stage, r) one of them at size s (stage 2..4), at the soil;
// extras(B, stage, r, y(x, z)) what lies about between; wild: plants in a patch; one(B, r) the harvested piece
const GREEN = { potato: ['#1d4a22', '#3f8234', '#86bb4c'], carrot: ['#1c5a20', '#3c8e30', '#86c04c'] };
// roots with a globe of a root sitting out of the soil and a tuft of leaves on top
function globe(B, at, s, stage, r, { R, sink = 0.35, leaves = 5, len = 0.4, wid = 0.2, el = 1.05, droop = 1, cell, seg = 9, rings = 4, tail, tint = WHITE, taper = 1.9 }) {
  const big = [0, 0, 0.34, 0.68, 1][stage] * R * s, h = big * taper, top = at.y + h * (1 - sink), lean = (r() - 0.5) * 0.16, la = r() * TAU, sd = r() * 9;
  B.shade(tint, 0.08, r); if (stage > 2 || big > 0.05) B.body(v => V(at.x + Math.cos(la) * lean * h * (1 - v), top - v * h, at.z + Math.sin(la) * lean * h * (1 - v)), bulbR(big, 0.2, tail), seg, rings, 'skin', { mod: lump(sd, 0.03) });
  const c = V(at.x + Math.cos(la) * lean * h, Math.max(at.y, top - h * 0.03), at.z + Math.sin(la) * lean * h), a0 = r() * TAU;
  for (let i = 0; i < leaves; i++) B.shade(WHITE, 0.13, r).leaf(c, a0 + i / leaves * TAU + (r() - 0.5) * 0.4, el + (r() - 0.5) * 0.3, len * s * (0.85 + r() * 0.3), wid * s, cell || (i % 3 ? 'leaf' : 'leaf2'), { droop: droop + r() * 0.3 });
  return c;
}
const bush = (B, at, s, r, n, len, wid, { el = 0.95, droop = 0.9, cell = 'leaf', cell2 = 'leaf2', tint = WHITE, spread = 0.03, segs = 2, across = 2, inner = 0.4, sway = 1, fold } = {}) => {
  const a0 = r() * TAU; for (let i = 0; i < n; i++) { const t = i / n, a = a0 + i * GOLD; B.shade(tint, 0.14, r).leaf(polar(at, a, spread * s * (1 - t)), a, lerp(el * 0.45, el + inner, t) + (r() - 0.5) * 0.2, len * s * lerp(1, 0.8, t) * (0.85 + r() * 0.3), wid * s, i % 3 === 2 ? cell2 : cell, { droop: droop * (1.1 - t * 0.5), segs, across, sway, ...(fold != null ? { fold } : {}) }); }
};
const herb = o => ({ bed: [4, 3, 4], wild: 6, ...o });

const PLANT = {
  // ---- tier 1
  crop_lumpy_potato: { bed: [3, 3, 3], wild: 4,
    paint: P => {
      const o = { col: GREEN.potato, vein: '#b8d878', veins: 4 };
      for (const cell of ['leaf', 'leaf2']) { const y = cell === 'leaf2'; P.inside(CELL[cell], (w, h) => { line(P, w / 2, h, w / 2, 50, 6, '#6a9a44'); const c = y ? { ...o, col: ['#4c5a1c', '#8c9434', '#d0c050'] } : o; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) leafAt(P, w / 2, h * (0.86 - i * 0.24), -Math.PI / 2 + s * (1.12 - i * 0.14), 112 - i * 6, 40, { ...c, shadow: true }); leafAt(P, w / 2, h * 0.5, -Math.PI / 2, 122, 48, { ...c, shadow: true }); }); }
      skin(P, 'skin', [[0, '#e0a04c'], [0.5, '#f4c274'], [1, '#d8944a']], { rough: 175, specks: 420, spot: ['#8a5420', '#ffe4ac'], more: (w, h) => { for (let i = 0; i < 15; i++) { const x = P.r() * w, y = h * (0.1 + P.r() * 0.8), s = 7 + P.r() * 6; P.g.fillStyle = '#7c4a20'; P.q.fillStyle = br(20, 200); for (const c of [P.g, P.q]) { c.beginPath(); c.ellipse(x, y, s, s * 0.5, 0, 0, TAU); c.fill(); } P.g.strokeStyle = 'rgba(255,226,170,0.8)'; P.g.lineWidth = 3; P.g.beginPath(); P.g.arc(x, y - s * 0.4, s * 1.1, 0.3, Math.PI - 0.3); P.g.stroke(); } } });
      bloom(P, 'flower', { n: 5, col: ['#b8a0d8', '#f2eafa', '#ffffff'], eye: '#f4b81c', wid: 0.42 });
    },
    plant: (B, at, s, stage, r) => { const ripe = stage === 4; bush(B, at, s, r, ripe ? 6 : 8, ripe ? 0.36 : 0.42, ripe ? 0.3 : 0.34, { el: ripe ? 0.55 : 0.95, droop: ripe ? 0.7 : 1, cell2: ripe ? 'leaf2' : 'leaf', across: 2 }); if (stage === 3) for (let i = 0; i < 3; i++) B.shade(WHITE).flower(polar(at, i * 2.1 + r(), 0.1 * s, 0.34 * s), V(r() - 0.5, 1.6, r() - 0.5), 0.13); },
    fruit: (B, p, r, k = 1, nu = 8, nv = 5) => { const a = r() * TAU, L = (0.15 + r() * 0.05) * k, d = V(Math.cos(a), (r() - 0.5) * 0.4, Math.sin(a)), sd = r() * 20; B.shade(WHITE, 0.09, r).body(v => p.clone().addScaledVector(d, (v - 0.5) * 2 * L), v => L * 0.8 * Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.7), nu, nv, 'skin', { mod: lump(sd, 0.13) }); },
    extras(B, stage, r, y) { if (stage < 4) return; for (const z of [-0.215, 0.215, 0.56]) for (let i = 0; i < 4; i++) { const x = -0.8 + i * 0.52 + (r() - 0.5) * 0.14, q = z + (r() - 0.5) * 0.08; this.fruit(B, V(x, y(x, q) + 0.1, q), r); } },
    strew(B, r, y) { for (let i = 0; i < 3; i++) { const a = i * 1.3 + r() * 1.2, d = 0.2 + 0.4 * r(); this.fruit(B, V(Math.cos(a) * d, y + 0.08, Math.sin(a) * d), r, 1.05); } },
    one(B) { B.body(v => V((v - 0.5) * 0.5, 0.15 + 0.02 * Math.sin(v * 5), 0.03 * Math.sin(v * 6)), v => 0.165 * Math.pow(Math.max(0, Math.sin(Math.PI * v)), 0.55), 22, 18, 'skin', { mod: (a, v) => 1 + 0.1 * wob(a, 2 + v * 4) + 0.05 * Math.sin(v * 7) }); } },
  crop_crooked_carrot: { bed: [6, 5, 6], wild: 6,
    paint: P => {
      const [dk, md, lt] = GREEN.carrot;
      for (const cell of ['leaf', 'leaf2']) P.inside(CELL[cell], (w, h) => { const tw = (x, y, a, L, d) => { const n = d ? 6 : 9; line(P, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, d === 0 ? 7 : d === 1 ? 4 : 3.4, d === 0 ? mix(md, lt, 0.5) : mix(P.r() < 0.5 ? dk : md, lt, P.r() * 0.75)); if (d < 2) for (let i = 1; i <= n; i++) { const t = i / (n + 0.4), q = L * (d ? 0.42 : 0.5) * (1 - t * 0.62); for (const s of [-1, 1]) tw(x + Math.cos(a) * L * t, y + Math.sin(a) * L * t, a + s * (0.95 - t * 0.3) + (P.r() - 0.5) * 0.2, q, d + 1); } }; tw(w / 2, h, -Math.PI / 2 + (cell === 'leaf2' ? 0.06 : -0.04), h * 0.93, 0); });
      skin(P, 'skin', [[0, '#c86a1c'], [0.08, '#ee7a1a'], [0.5, '#fa8c24'], [1, '#ffb050']], { rough: 125, specks: 40, rings: 90, spot: ['#a84408', '#ffd088'] });
      skin(P, 'stem', [[0, lt], [1, md]], { specks: 20 });
    },
    plant: (B, at, s, stage, r) => { const c = globe(B, at, s, stage, r, { R: 0.1, sink: 0.5, taper: 2.4, leaves: 0, seg: 7, rings: 3, tail: 0.3, tint: [1.05, 1, 1] }); bush(B, c, s, r, stage === 4 ? 3 : 5, stage === 4 ? 0.32 : 0.42, stage === 4 ? 0.22 : 0.27, { el: 1.05, droop: 0.9, across: 1, spread: 0.02 }); },
    // a whole crooked carrot: knees and all
    fruit(B, p, a, r, k = 1, nu = 7, nv = 7, tuft = 3) { const d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), sd = r() * 9, L = 0.42 * k, b = (r() < 0.5 ? 1 : -1) * 0.1 * k, sp = v => p.clone().addScaledVector(d, (0.5 - v) * L).addScaledVector(s, b * Math.sin(v * 5.2 + 0.4) * v).add(V(0, 0.02 * k * (1 - v), 0)); B.shade(WHITE, 0.05, r).body(sp, v => k * 0.082 * (v < 0.05 ? v * 14 + 0.05 : Math.pow(1 - v, 0.62) + 0.03), nu, nv, 'skin', { mod: lump(sd, 0.06) }); if (tuft) { const q = p.clone().addScaledVector(d, L * 0.49).add(V(0, 0.02 * k, 0)); for (let i = 0; i < tuft; i++) B.shade(WHITE, 0.1, r).leaf(q, a + (i - (tuft - 1) / 2) * 0.55, 0.35 + (i % 2) * 0.3, 0.3 * k, 0.2 * k, i % 2 ? 'leaf' : 'leaf2', { droop: 0.8, across: 1, sway: 0.4 }); }
      const f = sp(0.5), e = f.clone().addScaledVector(s, -b * 1.3).addScaledVector(d, -L * 0.24); B.body(v => f.clone().lerp(e, v), v => k * 0.04 * (1 - v * 0.95), 5, 2, 'skin', { uv: (u, v) => [u, 0.5 + v * 0.5] }); },
    extras(B, stage, r, y) { if (stage < 4) return; for (const [x, z, a] of [[-0.62, 0.23, 0.35], [0.12, 0.22, -0.3], [0.7, 0.24, 0.2], [-0.2, -0.2, 0.15], [0.55, -0.22, -0.2]]) this.fruit(B, V(x, y(x, z) + 0.085, z), a + (r() - 0.5) * 0.3, r, 1.2, 6, 6, 2); },
    strew(B, r, y) { for (const [x, z, a] of [[0.3, 0.42, 0.4], [-0.34, 0.36, 2.6], [0.5, -0.1, -0.9]]) this.fruit(B, V(x, y + 0.07, z), a, r); },
    one(B, r) { this.fruit(B, V(0, 0.09, 0), 0.5, r, 1.15, 18, 18, 5); } },
  cellar_thyme: herb({ paint: P => { const o = { col: ['#1d5a1c', '#3a8c2a', '#80c848'], vein: '#a8dc70', veins: 0 }; for (const c of ['leaf', 'leaf2']) P.inside(CELL[c], (w, h) => { for (const [x, l, a] of c === 'leaf' ? [[-34, 0.72, -0.24], [34, 0.76, 0.22], [0, 0.95, 0]] : [[-26, 0.84, -0.16], [28, 0.92, 0.12]]) { const n = 13; for (let i = 0; i < n; i++) { const t = i / n, L = h * l, px = w / 2 + x * t + Math.sin(a) * L * t, py = h - 3 - L * t; line(P, px, py, px + (x + Math.sin(a) * L) / n, py - L / n, 4, '#7a5a34'); for (const s of [-1, 1]) leafAt(P, px, py, -Math.PI / 2 + s * 0.95 + a, 34 * (1.1 - t * 0.4), 11, { ...o, shadow: true }); } } }); bloom(P, 'flower', { n: 6, col: ['#b484dc', '#dcb8f2', '#f8eaff'], eye: '#f4c430', wid: 0.36, eyeR: 0.2 }); skin(P, 'stem', [[0, '#8a6a3c'], [1, '#6a4c2a']]); },
    bed: [5, 4, 5], plant: (B, at, s, stage, r) => { bush(B, at, s, r, 9, 0.36, 0.26, { el: 0.9, droop: 0.5, across: 1, spread: 0.07 }); if (stage > 2) for (let i = 0, n = stage === 4 ? 6 : 2; i < n; i++) B.shade(WHITE, 0.06, r).flower(polar(at, i * GOLD + r(), (i ? 0.13 + r() * 0.09 : 0) * s, (0.33 - (i ? 0.06 : 0) + r() * 0.05) * s), V(Math.cos(i * GOLD) * 0.6, 1.5, Math.sin(i * GOLD) * 0.6), stage === 4 ? 0.13 : 0.08, { flat: i > 0 }); } }),

  // ---- tier 2
  crop_bog_onion: { bed: [5, 4, 5], wild: 5, sprout: 1.45,
    paint: P => {
      for (const c of ['leaf', 'leaf2']) P.inside(CELL[c], (w, h) => { const n = c === 'leaf' ? 1 : 2; for (let i = 0; i < n; i++) leafAt(P, w / 2 + (i - (n - 1) / 2) * 40, h, -Math.PI / 2 + (i - (n - 1) / 2) * 0.3, h - 8 - i * 30, n === 1 ? 52 : 38, { col: ['#1e5040', '#3f8a62', '#8ccc8c'], vein: '#c0ecb0', veins: 0, prof: t => Math.pow(1 - t, 0.45) * (0.8 + 0.2 * t), tip: '#c8b858' }); });
      skin(P, 'skin', [[0, '#7a9a4a'], [0.1, '#b0a03a'], [0.26, '#eaa23a'], [0.72, '#d8842a'], [0.92, '#8a5a30'], [1, '#4a3020']], { rough: 80, specks: 50, long: 34, spot: ['#7a5a14', '#ffe89a'] });
    },
    plant: (B, at, s, stage, r) => globe(B, at, s, stage, r, { R: 0.145, sink: 0.24, taper: 1.8, leaves: stage === 4 ? 3 : 4, len: stage === 4 ? 0.36 : 0.5, wid: stage === 4 ? 0.12 : 0.17, el: stage === 4 ? 0.8 : 1.25, droop: stage === 4 ? 1.5 : 0.8, seg: 10 }),
    one(B, r) { onion(B, r); } },
  crop_moss_cabbage: { bed: [3, 2, 3], wild: 3, sprout: 1.25,
    paint: P => {
      const o = { col: ['#1f5426', '#4a8c3a', '#96c858'], vein: '#dcefa8', veins: 6, veinW: 0.05, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 1.15) * 0.97 + 0.05), 0.5), teeth: [11, 0.09], edge: '#b8dc74', edgeW: 0.035 };
      oneLeaf(P, 'leaf', o, 1); oneLeaf(P, 'leaf2', { ...o, col: ['#4c8a34', '#96c654', '#d8ec94'], vein: '#f8ffd8', edge: '#ecf8b0' }, 1);
      for (const c of ['leaf', 'leaf2']) P.inside(CELL[c], (w, h) => { P.g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 240; i++) { const a = P.r() * TAU, d = Math.sqrt(P.r()) * w * 0.5, x = w / 2 + Math.cos(a) * d, y = h * 0.45 + Math.sin(a) * d * 1.1; if (d < w * 0.3 && c === 'leaf2') continue; P.g.fillStyle = rgba(['#2f6a2c', '#7ab03c', '#c0d858'][i % 3], 0.5); P.g.beginPath(); P.g.arc(x, y, 2 + P.r() * 4, 0, TAU); P.g.fill(); } P.g.globalCompositeOperation = 'source-over'; });
      skin(P, 'skin', [[0, '#e6f4a8'], [0.35, '#c2e07c'], [0.7, '#8ebc50'], [1, '#4c7c30']], { rough: 130, specks: 90, spot: ['#6a9a38', '#f8ffd0'], more: (w, h) => { for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) { const x = (i + 0.5) / 9 * w; P.each((g, q) => { if (q === 2) return; g.strokeStyle = q ? br(220, 120) : 'rgba(250,255,220,0.75)'; g.lineWidth = 5 - k * 1.5; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + (k - 1) * 24, h * 0.5, x + (k - 1) * 13, 0); g.stroke(); }); } } });
    },
    plant: (B, at, s, stage, r, i, q = 1) => {
      const k = s * [0, 0, 1.1, 0.92, 1][stage], a0 = r() * TAU, n = 7;
      for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; B.shade(WHITE, 0.1, r).leaf(polar(at, a, 0.05 * k, 0.02), a, 0.55 + r() * 0.15, 0.33 * k, 0.33 * k, 'leaf', { droop: 0.55, segs: 2 * q, across: 2 * q, fold: 0.24, sway: 0.4 }); }
      if (stage > 2) for (let i = 0; i < 4; i++) { const a = a0 + 0.4 + i / 4 * TAU; B.shade(WHITE, 0.07, r).leaf(polar(at, a, 0.09 * k, 0.05 * k), a, 1.12, 0.29 * k, 0.3 * k, 'leaf2', { droop: 0.2, segs: 2 * q, across: 2 * q, fold: 0.34, sway: 0.2 }); }
      const R = [0, 0, 0.09, 0.115, 0.175][stage] * s, y = at.y + R * 0.9; B.shade(WHITE, 0.05, r).body(v => V(at.x, y + R * (1 - 2 * v), at.z), ellR(R * 1.05), 9 * q, 5 * q, 'skin', { mod: (a, v) => 1 + 0.05 * Math.sin(a * 3 + v * 4 + a0), up: 0.15 });
    },
    one(B, r) { this.plant(B, V(0, 0, 0), 1.05, 4, r, 0, 2); } },
  sporecap_sage: herb({ paint: P => { const o = { col: ['#3c5a50', '#7a9a88', '#c4d8bc'], vein: '#dceccc', veins: 6, prof: LANCE, rough: 215, edge: '#a8c0ae', edgeW: 0.05 }; sprig(P, 'leaf', o, { n: 3, len: 132, wid: 36, spread: 0.95, stem: '#7a8a6a' }); oneLeaf(P, 'leaf2', o, 0.62, 0.06); bloom(P, 'flower', { n: 6, col: ['#8a1c9a', '#cc48cc', '#f8a4f0'], eye: '#f4c430', wid: 0.38 }); skin(P, 'skin', [[0, '#a84ab4'], [1, '#d890dc']], { specks: 80, spot: ['#fff0ff', '#fff0ff'], size: 6 }); skin(P, 'stem', [[0, '#8a9a7a'], [1, '#5a6a50']]); },
    bed: [4, 3, 4], plant: (B, at, s, stage, r) => { bush(B, at, s, r, 9, 0.4, 0.3, { el: 0.85, droop: 0.75, spread: 0.06 }); if (stage > 2) for (let i = 0, n = stage === 4 ? 3 : 1; i < n; i++) { const a = i * 2.1 + r() * 2, q = polar(at, a, (n > 1 ? 0.13 : 0) * s, 0.4 * s + r() * 0.07); B.shade(WHITE, 0.05, r).tube(polar(at, a, 0.03, 0.1), q, 0.009, 0.007, 'stem', 3, 1); B.flower(q, V(Math.cos(a) * 0.5, 1.5, Math.sin(a) * 0.5), stage === 4 ? 0.21 : 0.12); } } }),

  // ---- tier 3
  crop_grave_beet: { bed: [4, 4, 4], wild: 5, sprout: 1.45,
    paint: P => {
      const o = { col: ['#2c6038', '#549a4c', '#a4d070'], vein: '#f0408a', veins: 5, veinW: 0.075, teeth: [6, 0.07], edge: '#5c1c3c', edgeW: 0.05 };
      oneLeaf(P, 'leaf', o, 0.78, 0.2); oneLeaf(P, 'leaf2', { ...o, col: ['#4a4a34', '#7c8448', '#bca860'] }, 0.72, 0.2);
      skin(P, 'skin', [[0, '#5a0c2c'], [0.1, '#8a1240'], [0.35, '#b81c58'], [0.7, '#8a1244'], [1, '#4a0a26']], { rough: 100, specks: 50, rings: 40, spot: ['#4a0420', '#f07aa4'], more: (w, h) => { for (const [y, a] of [[0.17, 0.8], [0.25, 0.6], [0.34, 0.35]]) { P.g.strokeStyle = `rgba(250,190,214,${a})`; P.q.strokeStyle = br(190, 100); for (const c of [P.g, P.q]) { c.lineWidth = 3.5; c.beginPath(); for (let x = 0; x <= w; x += 8) c.lineTo(x, h * y + 2.5 * Math.sin(x / w * TAU * 5)); c.stroke(); } } } });
    },
    plant: (B, at, s, stage, r) => globe(B, at, s, stage, r, { R: 0.16, sink: 0.36, taper: 1.75, leaves: 5, len: stage === 4 ? 0.36 : 0.52, wid: stage === 4 ? 0.2 : 0.29, el: stage === 4 ? 1 : 0.7, droop: 1.15, seg: 10 }),
    one(B, r) { root(B, r, { R: 0.17, taper: 1.9, leaves: 6, len: 0.34, wid: 0.17 }); } },
  crop_pale_pumpkin: { bed: [3, 2, 3], wild: 3, sprout: 1.3,
    paint: P => {
      const o = { col: ['#24482c', '#4e7e40', '#92b85c'], vein: '#cce098', veins: 5, prof: t => HEART(t) * (1 - 0.2 * Math.max(0, Math.cos(t * TAU * 2.4 + 0.3))), teeth: [9, 0.1] };
      oneLeaf(P, 'leaf', o, 1); oneLeaf(P, 'leaf2', { ...o, col: ['#3a5a30', '#6c9448', '#b0cc70'] }, 1);
      skin(P, 'skin', [[0, '#d8d0c0'], [0.2, '#f4ecd8'], [0.6, '#fbf5e6'], [1, '#d4c8bc']], { rough: 95, specks: 120, spot: ['#b8a8b8', '#ffffff'], more: (w, h) => { for (let i = 0; i <= 9; i++) { const x = i / 9 * w; P.each((g, k) => { if (k === 2) return; const l = g.createLinearGradient(x - 13, 0, x + 13, 0), c = k ? '20,100,0' : '118,104,146'; l.addColorStop(0, `rgba(${c},0)`); l.addColorStop(0.5, `rgba(${c},0.85)`); l.addColorStop(1, `rgba(${c},0)`); g.fillStyle = l; g.fillRect(x - 13, 0, 26, h); }); } } });
      bloom(P, 'flower', { n: 5, col: ['#e07a10', '#ffb020', '#ffe070'], eye: '#d06a08', wid: 0.44 });
      skin(P, 'stem', [[0, '#8aa45a'], [1, '#4e6c38']], { long: 8 });
    },
    fruit(B, p, R, r, nu = 18, nv = 6) { const a0 = r() * TAU, t = (r() - 0.5) * 0.24, H = R * 0.74, c = p.clone(), sp = v => V(c.x + t * R * (1 - v), c.y + H * (1 - 2 * v), c.z); B.shade(WHITE, 0.05, r).body(v => { const q = sp(v), d = smooth(0.3, 0, v) * 0.3 * H; q.y -= d; return q; }, v => R * Math.pow(Math.max(0, Math.sin(Math.PI * clamp(v * 0.94 + 0.03, 0, 1))), 0.5) * (v === 0 || v === 1 ? 0 : 1), nu, nv, 'skin', { mod: (a, v) => 1 - 0.09 * Math.pow(Math.abs(Math.cos(a * 4.5)), 5) }); const b = V(c.x + t * R, c.y + H * 0.62, c.z), e = b.clone().add(V(Math.cos(a0) * R * 0.22, R * 0.42, Math.sin(a0) * R * 0.22)); B.shade(WHITE).body(v => b.clone().lerp(e, v).add(V(Math.cos(a0) * R * 0.2 * v * v, 0, Math.sin(a0) * R * 0.2 * v * v)), v => R * lerp(0.2, 0.1, v), 5, 2, 'stem'); },
    plant: (B, at, s, stage, r) => {
      for (let i = 0, n = [0, 0, 5, 6, 5][stage]; i < n; i++) { const a = i * GOLD + r() * 0.6, d = (0.06 + 0.2 * (i / n)) * s, q = polar(at, a, d, 0.12 * s + r() * 0.08); B.shade(WHITE, 0.13, r).leaf(q, a, 0.35, 0.3 * s, 0.3 * s, i % 3 ? 'leaf' : 'leaf2', { droop: 0.8, sway: 0.5 }); }
      if (stage === 3) B.shade(WHITE).flower(add(at, 0.05, 0.3 * s, 0.05), V(0.3, 1.4, 0.4), 0.19);
    },
    extras(B, stage, r, y) { if (stage < 3) return; const k = stage === 4 ? 1 : 0.42; for (const [x, z, R] of [[-0.68, 0.24, 0.27], [0.05, 0.3, 0.25], [0.7, 0.2, 0.28], [-0.36, -0.3, 0.24], [0.4, -0.32, 0.22]]) { const q = V(x + (r() - 0.5) * 0.08, 0, z + (r() - 0.5) * 0.06); q.y = 0.13 + R * k * 0.6; this.fruit(B, q, R * k * (0.94 + r() * 0.12), r, stage === 4 ? 18 : 9, stage === 4 ? 6 : 4); } },
    strew(B, r, y) { for (const [x, z, R] of [[0.2, 0.2, 0.27], [-0.36, 0.12, 0.21], [0.08, -0.38, 0.19]]) this.fruit(B, V(x, y + R * 0.66, z), R, r); },
    one(B, r) { this.fruit(B, V(0, 0.185, 0), 0.26, r, 54, 16); B.leaf(V(0.02, 0.32, 0.04), 0.7, 0.3, 0.2, 0.2, 'leaf', { sway: 0, droop: 0.9 }); } },
  gravebloom: herb({ glow: 0.25, paint: P => { const o = { col: ['#24464a', '#4a7c74', '#98c8b8'], vein: '#c4e4d8', veins: 4, prof: LANCE, edge: '#7a9c98', edgeW: 0.05 }; sprig(P, 'leaf', o, { n: 4, len: 104, wid: 25, stem: '#1c2a24' }); oneLeaf(P, 'leaf2', o, 0.5, 0.05); bloom(P, 'flower', { n: 6, col: ['#a89cc8', '#eceaf6', '#ffffff'], eye: '#6a34a8', wid: 0.44, glow: '#8a80b8', eyeR: 0.26 }); skin(P, 'stem', [[0, '#34483a'], [1, '#1a2820']]); },
    bed: [4, 3, 4], sprout: 1.2, plant: (B, at, s, stage, r) => { bush(B, at, s, r, 7, stage === 2 ? 0.5 : 0.38, stage === 2 ? 0.36 : 0.27, { el: 0.85, droop: 0.7, spread: 0.05 }); if (stage > 2) for (let i = 0, n = stage === 4 ? 3 : 1; i < n; i++) { const a = i * 2.1 + r() * 2, q = polar(at, a, (n > 1 ? 0.15 : 0) * s, (0.4 + r() * 0.12) * s); B.shade(WHITE).tube(polar(at, a, 0.02, 0.05), q, 0.011, 0.009, 'stem', 3, 1); B.shade(WHITE, 0.03, r).flower(q, V(Math.cos(a) * 0.6, 1.4, Math.sin(a) * 0.6), stage === 4 ? 0.29 : 0.13, { cup: 0.4 }); } } }),

  // ---- tier 4
  crop_cinder_yam: { bed: [4, 3, 4], wild: 4, sprout: 1.2, glow: 1.5,
    paint: P => {
      const o = { col: ['#28421e', '#567a36', '#a0b654'], vein: '#e87a34', veins: 4, prof: HEART, glow: '#200a02', edge: '#a8481c', edgeW: 0.05 };
      oneLeaf(P, 'leaf', o, 0.92, 0.08); oneLeaf(P, 'leaf2', { ...o, col: ['#444022', '#847a3a', '#c8b05c'] }, 0.92, 0.08);
      skin(P, 'skin', [[0, '#3a1c18'], [0.3, '#6e3426'], [0.7, '#7c3a28'], [1, '#2e1614']], { rough: 170, specks: 200, rings: 50, spot: ['#1c0a08', '#c07a54'], more: (w, h) => { for (let i = 0; i < 15; i++) crack(P, P.r() * w, h * (0.1 + 0.8 * P.r()), P.r() < 0.5 ? 0.2 : 2.6, 50 + P.r() * 60, 3.6 + P.r() * 3, '#fff0a0', '#ff6a14'); } });
      skin(P, 'stem', [[0, '#5a3428'], [1, '#2c1814']]);
    },
    fruit(B, p, r, k = 1, nu = 8, nv = 6, a = r() * TAU, t = 0.15) { const L = (0.23 + r() * 0.05) * k, d = V(Math.cos(a), t, Math.sin(a)), s = V(-d.z, 0, d.x), sd = r() * 9, b = (r() - 0.5) * 0.14 * k; B.shade(WHITE, 0.06, r).body(v => p.clone().addScaledVector(d, (v - 0.5) * 2 * L).addScaledVector(s, b * Math.sin(v * Math.PI)), v => k * 0.12 * Math.pow(Math.max(0, Math.sin(Math.PI * clamp(Math.pow(v, 0.85), 0, 1))), 0.8) + 0.002, nu, nv, 'skin', { mod: lump(sd, 0.1), lit: 1 }); },
    plant: (B, at, s, stage, r) => bush(B, at, s, r, stage === 4 ? 4 : 8, 0.3, 0.27, { el: 0.75, droop: 0.9, spread: 0.12, inner: 0.25 }),
    extras(B, stage, r, y) { if (stage < 3) return; const ripe = stage === 4; for (const z of [-0.215, 0.215, 0.55]) for (let i = 0; i < (ripe ? 4 : 2); i++) { const x = -0.74 + i * (ripe ? 0.5 : 0.98) + (r() - 0.5) * 0.12; this.fruit(B, V(x, y(x, z) + (ripe ? 0.085 : 0.02), z), r, ripe ? 1 : 0.7, ripe ? 7 : 6, ripe ? 6 : 4, (r() - 0.5) * 0.9); } },
    strew(B, r, y) { for (let i = 0; i < 3; i++) { const a = i * 1.4 + r() * 1.2, d = 0.2 + 0.4 * r(); this.fruit(B, V(Math.cos(a) * d, y + 0.09, Math.sin(a) * d), r, 1.05); } },
    one(B, r) { this.fruit(B, V(0, 0.15, 0), r, 1.4, 18, 16, 0.4, 0); } },
  crop_scorched_corn: { bed: [4, 3, 4], wild: 5, glow: 1.3, sprout: 1.3, tall: true,
    paint: P => {
      const o = { col: ['#24501e', '#4e8a30', '#9cbc4c'], vein: '#d8e088', veins: 0, prof: t => Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * Math.pow(t, 0.9))), 0.8) };
      const char = c => P.inside(CELL[c], (w, h) => { const g = P.g; g.globalCompositeOperation = 'source-atop'; const l = g.createLinearGradient(0, 0, 0, h * 0.36); l.addColorStop(0, 'rgba(18,10,10,0.95)'); l.addColorStop(0.45, 'rgba(34,16,12,0.85)'); l.addColorStop(0.62, 'rgba(230,96,20,0.75)'); l.addColorStop(1, 'rgba(230,140,40,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; });
      oneLeaf(P, 'leaf', o, 0.36); char('leaf'); oneLeaf(P, 'leaf2', { ...o, col: ['#3c6424', '#7c9c38', '#c8d070'], veins: 0 }, 0.6); char('leaf2');
      skin(P, 'skin', [[0, '#ffb010'], [1, '#f08408']], { rough: 70, specks: 0, more: (w, h) => { const nx = 12, ny = 15, cw = w / nx, ch = h / ny; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const burnt = P.r() < 0.1 + 0.5 * smooth(0.3, 0, j / ny), x = (i + 0.5) * cw, y = (j + 0.5 + (i % 2) * 0.5) * ch, c = burnt ? '#2c120c' : ['#ffbe1e', '#ff9a10', '#ffd64a'][Math.floor(P.r() * 3)]; P.g.fillStyle = '#b05408'; P.g.fillRect(x - cw / 2, y - ch / 2, cw, ch); const l = P.g.createRadialGradient(x - 3, y - 3, 1, x, y, cw * 0.55); l.addColorStop(0, mix(c, '#ffffff', burnt ? 0.2 : 0.55)); l.addColorStop(1, c); P.g.fillStyle = l; P.q.fillStyle = br(230, burnt ? 170 : 70); for (const q of [P.g, P.q]) { q.beginPath(); q.ellipse(x, y, cw * 0.46, ch * 0.46, 0, 0, TAU); q.fill(); } if (!burnt) { P.l.fillStyle = 'rgba(255,120,16,0.42)'; P.l.beginPath(); P.l.ellipse(x, y, cw * 0.46, ch * 0.46, 0, 0, TAU); P.l.fill(); } } } });
      P.inside(CELL.flower, (w, h) => { for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.24, L = h * (0.92 - Math.abs(i - 4) * 0.05); for (let k = 0; k < 11; k++) { const t = 0.25 + k * 0.07; for (const s of [-1, 1]) leafAt(P, w / 2 + Math.cos(a) * L * t, h + Math.sin(a) * L * t, a + s * 0.6, 14, 4, { col: ['#5a3414', '#b87a30', '#f0c468'], veins: 0 }); } line(P, w / 2, h, w / 2 + Math.cos(a) * L * 0.95, h + Math.sin(a) * L * 0.95, 2.5, '#8a5a24'); } });
      skin(P, 'stem', [[0, '#a0a048'], [0.6, '#7c8a38'], [1, '#4a4420']], { long: 10, rings: 8 });
    },
    ear(B, p, d, k, r, nu = 6, nv = 3, tip = 0) { const e = p.clone().addScaledVector(d, 0.3 * k), az = Math.atan2(d.z, d.x), el = Math.asin(clamp(d.y, -1, 1)); B.shade([1.05, 1.05, 1.05], 0.05, r).body(v => e.clone().lerp(p, v), v => k * 0.068 * (v < 0.02 ? 0.15 : Math.pow(Math.sin(Math.PI * (0.16 + v * 0.62)), 0.7)), nu, nv, 'skin', { sway: 0.9, lit: 1 }); for (const s of tip ? [-1.1, 1.1, 0.2] : [-0.9, 0.9]) B.shade(WHITE, 0.08, r).leaf(p, az + s * 0.5, el - 0.25, 0.27 * k, 0.15 * k, 'leaf2', { droop: 0.55, fold: 0.35, sway: 0.5, across: tip ? 2 : 1 }); },
    plant(B, at, s, stage, r) {
      const h = 1.2 * s * (0.94 + r() * 0.12), la = r() * TAU, top = polar(at, la, 0.05, h), a0 = r() * TAU; B.reach = 0.45;
      B.shade(WHITE, 0.08, r).body(v => at.clone().lerp(top, v), v => 0.034 * s * (1.1 - v * 0.6), 4, 1, 'stem', { sway: 1.1 });
      const n = stage === 2 ? 4 : 5; for (let i = 0; i < n; i++) { const t = 0.16 + 0.66 * i / n, a = a0 + i * 2.7; B.shade(WHITE, 0.12, r).leaf(at.clone().lerp(top, t), a, 1.0, 0.56 * s, 0.24 * s, 'leaf', { droop: 1.7, segs: 3, across: 1, sway: 0.7 }); }
      if (stage > 2) for (const q of [0, Math.PI / 2]) B.shade(WHITE).leaf(at.clone().lerp(top, 0.97), a0 + q, 1.5, 0.27 * s, 0.24 * s, 'flower', { droop: 0.1, segs: 1, across: 1, fold: 0, up: 0.2 });
      if (stage === 4) for (let i = 0; i < 2; i++) { const a = 0.78 + (i ? 2.2 + r() : (r() - 0.5) * 0.9), e = 0.75; this.ear(B, at.clone().lerp(top, i ? 0.48 : 0.6), V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), 1.55, r); }
      if (stage === 3) { const a = 0.78 + (r() - 0.5); B.shade([0.8, 1, 0.7]).leaf(at.clone().lerp(top, 0.55), a, 1.1, 0.26, 0.13, 'leaf2', { droop: 0, fold: 0.5 }); }
      B.reach = 0.22;
    },
    one(B, r) { this.ear(B, V(-0.27, 0.085, 0.02), V(0.998, 0.06, 0), 1.65, r, 16, 16, 1); } },
  emberleaf: herb({ glow: 0.75, paint: P => { const o = { col: ['#8a1408', '#dc3c10', '#ff8a2a'], vein: '#ffd060', veins: 5, glow: '#7a1c04', veinW: 0.06, prof: OVATE, edge: '#6a0c06', edgeW: 0.05, tip: '#ffb040' }; oneLeaf(P, 'leaf', o, 0.66, 0.08); sprig(P, 'leaf2', o, { n: 3, len: 122, wid: 38, stem: '#7a1c0c', spread: 1 }); skin(P, 'stem', [[0, '#a0301a'], [1, '#5a140c']]); },
    bed: [4, 4, 4], plant: (B, at, s, stage, r) => { bush(B, at, s, r, stage === 4 ? 12 : 9, 0.42, 0.24, { el: 1, droop: 0.75, spread: 0.05, inner: 0.45, tint: stage === 4 ? [1.08, 1.05, 1] : [0.72, 0.66, 0.6], fold: 0.25 }); } }),

  // ---- tier 5
  crop_frost_radish: { bed: [5, 4, 5], wild: 6, glow: 0.35,
    paint: P => {
      const o = { col: ['#2a6e4c', '#5cac74', '#b4e4b4'], vein: '#f4fff4', veins: 5, teeth: [6, 0.16], prof: SPOON, edge: '#f0fdff', edgeW: 0.1 };
      oneLeaf(P, 'leaf', o, 0.72, 0.1); oneLeaf(P, 'leaf2', { ...o, col: ['#3a8468', '#7cc49c', '#d0f4dc'] }, 0.72, 0.1);
      skin(P, 'skin', [[0, '#3f7ad8'], [0.2, '#2f8cf0'], [0.45, '#62b4fa'], [0.62, '#c8ecff'], [0.78, '#ffffff'], [1, '#e4f4ff']], { rough: 50, specks: 30, rings: 16, spot: ['#1c5ac0', '#ffffff'], more: (w, h) => { P.l.fillStyle = 'rgba(40,120,220,0.35)'; P.l.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = P.r() * w, y = h * P.r() * 0.6, s = 5 + P.r() * 8; for (const g of [P.g, P.l]) { g.strokeStyle = g === P.g ? 'rgba(255,255,255,0.9)' : 'rgba(120,190,255,0.6)'; g.lineWidth = 1.8; for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI; g.beginPath(); g.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s); g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); g.stroke(); } } } } });
    },
    plant: (B, at, s, stage, r) => globe(B, at, s, stage, r, { R: 0.13, sink: 0.3, taper: 1.9, leaves: 4, len: stage === 4 ? 0.3 : 0.36, wid: 0.18, el: 1, droop: 1, seg: 9 }),
    one(B, r) { root(B, r, { R: 0.16, taper: 1.9, leaves: 5, len: 0.32, wid: 0.18 }); } },
  crop_snow_pea: { bed: [0, 5, 0], wild: 1, glow: 0.25, sprout: 1, tall: true,
    paint: P => {
      const o = { col: ['#245c30', '#4a964a', '#98d078'], vein: '#dcf8c8', veins: 3, prof: t => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.6), edge: '#dff8ec', edgeW: 0.06 };
      sprig(P, 'leaf', o, { n: 3, len: 108, wid: 44, spread: 1.15, stem: '#5a9a6a', bend: 16 }); sprig(P, 'leaf2', { ...o, col: ['#34743c', '#66ac58', '#bce498'] }, { n: 4, len: 92, wid: 36, spread: 1.05, stem: '#5a9a6a', bend: -14 });
      for (const c of ['leaf', 'leaf2']) P.inside(CELL[c], (w, h) => { P.g.strokeStyle = '#8cc89a'; P.g.lineWidth = 3; for (const s of [-1, 1]) { P.g.beginPath(); for (let a = 0; a < 9; a += 0.3) P.g.lineTo(w / 2 + s * (26 + a * 5) + Math.cos(a) * (12 - a), 34 + Math.sin(a) * (12 - a)); P.g.stroke(); } });
      skin(P, 'skin', [[0, '#8ed4a4'], [0.12, '#c6f2d2'], [0.5, '#e8fff0'], [0.88, '#c6f2d2'], [1, '#8ed4a4']], { rough: 75, specks: 60, spot: ['#8accaa', '#ffffff'], more: (w, h) => { P.l.fillStyle = 'rgba(120,200,190,0.45)'; P.l.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { const y = h * (0.18 + i * 0.16); for (const x of [w * 0.25, w * 0.75]) P.each((g, k) => { const l = g.createRadialGradient(x, y - 5, 2, x, y, 24); if (k === 0) { l.addColorStop(0, '#ffffff'); l.addColorStop(0.6, 'rgba(220,255,232,0.9)'); l.addColorStop(1, 'rgba(110,190,150,0.35)'); } else if (k === 1) { l.addColorStop(0, br(250, 70)); l.addColorStop(1, br(128, 75)); } else { l.addColorStop(0, 'rgba(150,230,220,0.5)'); l.addColorStop(1, 'rgba(0,0,0,0)'); } g.fillStyle = l; g.beginPath(); g.arc(x, y, 24, 0, TAU); g.fill(); }); } } });
      bloom(P, 'flower', { n: 5, col: ['#a8c8f0', '#eef6ff', '#ffffff'], eye: '#b8a0e8', wid: 0.46, eyeR: 0.18 });
      skin(P, 'stem', [[0, '#d8b070'], [1, '#a87a40']], { rings: 14, spot: ['#7a5020', '#ffe8b0'] });
    },
    pod(B, p, a, k, r, nu = 5, nv = 5, lie = false) { const L = 0.24 * k, d = V(Math.cos(a), 0, Math.sin(a)), sp = v => (lie ? p.clone().addScaledVector(d, (v - 0.5) * L * 1.3).add(V(0, 0, 0)).add(V(-d.z, 0, d.x).multiplyScalar(Math.sin(v * Math.PI) * 0.09 * k)) : p.clone().add(V(d.x * Math.sin(v * 1.9) * L * 0.42, -v * L, d.z * Math.sin(v * 1.9) * L * 0.42))); B.shade(WHITE, 0.05, r).body(sp, v => k * 0.042 * Math.pow(Math.max(0.004, Math.sin(Math.PI * clamp(v, 0.01, 0.99))), 0.55), nu, nv, 'skin', { mod: (q, v) => (lie ? 1 + 0.12 * Math.sin(v * 5.5 * TAU - 1.4) : 1), sway: lie ? 0 : 0.5, lit: 1.03 }); },
    // two canes leaning together, the vine up both (nothing gives it canes in the wild: buildVine)
    plant(B, at, s, stage, r) {
      const n = 2, h = 1.12, top = add(at, 0, h, 0), g = [0, 0, 0.45, 0.85, 1][stage]; B.reach = 0.35;
      for (let k = 0; k < n; k++) {
        const a = k ? -Math.PI / 2 : Math.PI / 2, foot = polar(at, a, 0.45, -0.04), end = polar(top, a + Math.PI, 0.07, 0.12); B.shade(WHITE, 0.08, r).tube(foot, end, 0.018, 0.014, 'stem', 4);
        if (stage < 2) continue; const m = Math.round(7 * g);
        for (let j = 0; j < m; j++) { const t = 0.05 + 0.86 * j / 7 * (0.94 + r() * 0.1), p = foot.clone().lerp(end, Math.min(1, t)), b = a + (r() - 0.5) * 2.6; B.shade(WHITE, 0.12, r).leaf(p, b, 0.65 + r() * 0.4, 0.27, 0.26, j % 2 ? 'leaf' : 'leaf2', { droop: 1, across: 1, sway: 0.35 }); }
        if (stage === 3) for (let j = 0; j < 3; j++) { const p = foot.clone().lerp(end, 0.4 + j * 0.2), b = a + (r() - 0.5) * 1.6; B.shade(WHITE).flower(polar(p, b, 0.13, 0.05), V(Math.cos(b), 0.9, Math.sin(b)), 0.13, { flat: true, sway: 0.4 }); }
        if (stage === 4) for (let j = 0, m = k ? 4 : 3; j < m; j++) { const p = foot.clone().lerp(end, 0.36 + j * 0.17 + r() * 0.05), b = a + (j % 2 ? 0.75 : -0.75) + (r() - 0.5) * 0.4; this.pod(B, polar(p, b, 0.15 + r() * 0.03, 0.1), b, 1.15 + r() * 0.2, r, 4, 4); }
      } B.reach = 0.22;
    },
    frame(B) { const y = 0.175 + 1.13; B.shade(WHITE).tube(V(-0.98, y, 0), V(0.98, y + 0.015, 0), 0.016, 0.016, 'stem', 4); },
    one(B, r) { for (const [x, z, a, k] of [[0, -0.06, 0.2, 1.5], [0.03, 0.08, -0.25, 1.35]]) this.pod(B, V(x, 0.062, z), a, k, r, 14, 22, true); B.leaf(V(-0.2, 0.05, -0.06), 2.7, 0.5, 0.18, 0.18, 'leaf', { sway: 0 }); } },
  frostmint: herb({ glow: 0.25, paint: P => { const o = { col: ['#0c5a6c', '#269aa6', '#7cdcd8'], vein: '#c8fbf6', veins: 4, teeth: [7, 0.1], edge: '#a4ecec', edgeW: 0.06 }; sprig(P, 'leaf', o, { n: 4, len: 104, wid: 38, stem: '#1c6a78', spread: 1.1 }); sprig(P, 'leaf2', { ...o, col: ['#146c80', '#3cb0b8', '#a8f0ea'] }, { n: 5, len: 88, wid: 32, stem: '#1c6a78' }); bloom(P, 'flower', { n: 6, col: ['#a8d8ee', '#f0fbff', '#ffffff'], eye: '#9adcf4', wid: 0.32, glow: '#5a98b0' }); skin(P, 'stem', [[0, '#3a98a4'], [1, '#1c5a68']]); },
    bed: [4, 4, 4], plant: (B, at, s, stage, r) => { bush(B, at, s, r, 9, 0.38, 0.29, { el: 0.95, droop: 0.65, spread: 0.06, across: 1 }); if (stage > 2) for (let i = 0, n = stage === 4 ? 5 : 2; i < n; i++) { const a = i * GOLD + r(); B.shade(WHITE, 0.03, r).flower(polar(at, a, (i ? 0.12 + r() * 0.06 : 0) * s, (0.4 - (i ? 0.06 : 0) + r() * 0.05) * s), V(Math.cos(a) * 0.5, 1.5, Math.sin(a) * 0.5), stage === 4 ? 0.15 : 0.09, { flat: i > 0 }); } } }),
};
// harvested roots with their leaves on, lying on their side; an onion sits upright
function root(B, r, { R, taper, leaves, len, wid }) {
  const L = R * taper, p = V(-0.02, R * 0.96, 0), d = V(-0.9, 0.04, 0.42).normalize(); B.shade(WHITE).body(v => p.clone().addScaledVector(d, (v - 0.35) * L * (v > 0.9 ? 1.12 : 1)), bulbR(R, 0.2, 0.05), 22, 18, 'skin', { mod: lump(3, 0.03) });
  const q = p.clone().addScaledVector(d, -0.33 * L), a = Math.atan2(-d.z, -d.x); for (let i = 0; i < leaves; i++) B.shade(WHITE, 0.1, r).leaf(q, a + (i - (leaves - 1) / 2) * 0.34, 0.5 + (i % 2) * 0.35, len * (0.85 + 0.15 * (i % 2)), wid, i % 2 ? 'leaf' : 'leaf2', { droop: 1.3, segs: 4, sway: 0 });
}
function onion(B, r) { const R = 0.2; B.shade(WHITE).body(v => V(0, R * 1.86 * (1 - v), 0), v => R * (v < 0.16 ? 0.14 + v * 0.9 : Math.pow(Math.max(0.001, Math.sin(Math.PI * clamp((v - 0.06) / 0.94, 0, 1))), 0.62)), 26, 20, 'skin', { mod: lump(2, 0.02) }); for (let i = 0; i < 4; i++) B.leaf(V(0, R * 1.8, 0), i * 1.7 + 0.4, 1.2, 0.2, 0.07, 'leaf', { droop: 1, segs: 4, sway: 0 }); }
// a tied bunch, as on the herb's icon
function bunch(B, id, r) {
  const S = PLANT[id], bl = PICTURE_BLOOM[id];
  for (let i = 0; i < 17; i++) { const a = i * GOLD, t = Math.sqrt(i / 17); B.shade(WHITE, 0.12, r).leaf(V(Math.cos(a) * 0.02, 0.17, Math.sin(a) * 0.02), a, 1.5 - t * 0.85, 0.34, id === 'cellar_thyme' ? 0.2 : 0.22, i % 3 ? 'leaf' : 'leaf2', { droop: 0.35, segs: 3, sway: 0 }); }
  for (let i = 0; i < 7; i++) { const a = i * GOLD, t = Math.sqrt(i / 7); B.shade(WHITE).tube(V(-Math.cos(a) * 0.05 * t, 0, -Math.sin(a) * 0.05 * t), V(Math.cos(a) * 0.02, 0.2, Math.sin(a) * 0.02), 0.012, 0.011, 'stem', 5); }
  B.body(v => V(0, 0.185 - v * 0.05, 0), v => 0.052 + 0.012 * Math.sin(v * Math.PI), 10, 3, 'wood', { lit: 1.25 });
  if (bl) for (let i = 0; i < bl[0]; i++) { const a = i / bl[0] * TAU + 0.5; B.flower(V(Math.cos(a) * 0.12, 0.45 + (i % 2) * 0.04, Math.sin(a) * 0.12), V(Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6), bl[1], { sway: 0, cup: 0.4 }); }
}
const PICTURE_BLOOM = { cellar_thyme: [6, 0.12], sporecap_sage: [4, 0.17], gravebloom: [4, 0.23], frostmint: [6, 0.13] };
export const CROP_IDS = Object.keys(PLANT);

// ------------------------------------------------------------------ putting it together
const sheets = {}, geos = new Map(), VARIANTS = 3;
function dress(id) {
  if (sheets[id]) return sheets[id];
  const S = PLANT[id], P = pens(W, H, S.glow); S.paint(P); paintTags(P, id);
  return sheets[id] = material(finish(P, CUT.map(c => CELL[c])), { glow: S.glow, tall: S.tall });
}
// the tag stands at the bed's front right corner, tipped back to be read from above
function tag(B, ripe, r) {
  const y0 = 0.1, p = V(0.93, 0, 0.63), yaw = 0.6 + (r() - 0.5) * 0.2, k = ripe ? 1.18 : 1, n = V(Math.sin(yaw) * 0.72, 0.7, Math.cos(yaw) * 0.72).normalize(), x = V(Math.cos(yaw), 0, -Math.sin(yaw)), y = n.clone().cross(x), c = V(p.x, 0.43, p.z);
  B.shade(WHITE); B.body(v => V(p.x - n.x * 0.02, lerp(0.5, y0 - 0.05, v), p.z - n.z * 0.02), () => 0.018, 4, 1, 'wood', { lit: 0.9 });
  for (const [s, cell] of [[1, ripe ? 'ripe' : 'tag'], [-1, 'wood']]) B.surf(1, 1, (u, v) => c.clone().addScaledVector(x, (u - 0.5) * 0.34 * k).addScaledVector(y, (0.5 - v) * 0.265 * k).addScaledVector(n, s * 0.008), cell, { lit: 1.05, out: () => c.clone().addScaledVector(n, -s) });
}
function sprout(B, at, r, k = 1) { const a = r() * TAU, n = 4; for (let i = 0; i < n; i++) B.shade([1.12, 1.15, 1.05], 0.1, r).leaf(at, a + i / n * TAU, i % 2 ? 1.1 : 0.7, (0.15 + r() * 0.03) * k, 0.115 * k, i % 2 ? 'leaf2' : 'leaf', { droop: 0.5, segs: 1, sway: 0.6, across: 2, fold: 0.25 }); }
function sites(S, r, jitter = 1) {
  const out = []; S.bed.forEach((n, row) => { const span = 1.96 / Math.max(...S.bed), w = (n - 1) * span; for (let i = 0; i < n; i++) { const x = -w / 2 + i * span + (r() - 0.5) * 0.05 * jitter, z = ROWS[row] + (r() - 0.5) * 0.04 * jitter; out.push(V(x, soilY(x, z), z)); } }); return out;
}
function plantGeo(id, stage, v) {
  const S = PLANT[id], r = rng(v * 977 + stage * 131 + id.length * 17 + id.charCodeAt(5) * 7), B = new Build(); B.floor = 0.1;
  const at = S.frame && stage < 2 ? [-0.86, -0.43, 0, 0.43, 0.86].flatMap(x => [V(x, 0.12, 0.36), V(x, 0.12, -0.36)]) : sites(S, r);
  if (stage === 0) { B.dark = 1; for (const p of at) { const q = r() * TAU; B.shade(WHITE, 0.1, r).surf(5, 2, (u, w) => { const a = u * TAU + q, d = w * 0.1; return V(p.x + Math.cos(a) * d * 1.15, p.y + 0.035 * (1 - w * w) - w * 0.012, p.z + Math.sin(a) * d); }, 'soil', { wrap: true, up: 0.3, uv: (u, w) => [0.5 + 0.2 * Math.cos(u * TAU) * w, 0.5 + 0.2 * Math.sin(u * TAU) * w] }); } B.dark = 0.5; }
  if (stage === 1) for (const p of at) sprout(B, p, r, S.sprout);
  if (S.frame) { S.frame(B); if (stage < 2) for (const p of sites(S, r)) S.plant(B, p, 1, stage, r); }
  if (stage > 1) { at.forEach((p, i) => S.plant(B, p, [0, 0, 0.55, 0.84, 1][stage] * (0.93 + r() * 0.14), stage, r, i)); S.extras?.(B, stage, r, soilY); }
  tag(B, stage === 4, r);
  return B.geo();
}
function wildGeo(id, v) {      // v 0: one alone, 1: one and a small one, 2: one and two small ones. No mound, no rows
  const S = PLANT[id], r = rng(v * 613 + id.length * 29 + 5), B = new Build(), n = Math.min(S.wild, 1 + v), a0 = r() * TAU; B.floor = 0;
  if (id === VINE) { trail(B, S, r); return B.geo(); }
  for (let i = 0; i < n; i++) { const a = a0 + i * (1.7 + r() * 1.6), d = i ? 0.42 + r() * 0.22 : 0; S.plant(B, V(Math.cos(a) * d, -0.01, Math.sin(a) * d), i ? 0.6 + r() * 0.2 : 1.12 + r() * 0.16, 4, r, i, 1, true); }
  S.strew?.(B, r, -0.015);
  return B.geo();
}
// ---- a climber
const VINE = 'crop_snow_pea', STEM = [0.5, 0.95, 0.42];
// along a stem: leaves to either side of the way it faces, its pods, a flower or two
function clothe(B, S, r, P, k) {
  for (let j = 1; j < P.length; j++) B.shade(STEM, 0.12, r).tube(P[j - 1].p, P[j].p, 0.013 * k, 0.012 * k, 'stem', 3);
  for (let j = 1; j < P.length; j++) {
    const { p, n } = P[j], az = Math.atan2(n.z, n.x), side = j % 2 ? 1 : -1, big = 0.24 + r() * 0.07;
    B.shade(WHITE, 0.14, r).leaf(p, az + side * (0.75 + r() * 0.5), 0.55 + r() * 0.5, big, big * 0.92, j % 2 ? 'leaf' : 'leaf2', { droop: 1, across: 1, sway: 0.25 });
    if (r() < 0.45) B.shade(WHITE, 0.14, r).leaf(p, az - side * (0.3 + r() * 0.5), 0.8, big * 0.8, big * 0.75, 'leaf', { droop: 1.1, across: 1, sway: 0.25 });
    if (j > 2 && j % 3 === 0) S.pod(B, polar(p, az + side * 0.5, 0.11, 0.05), az + side * 0.6, 1.2 + r() * 0.25, r, 4, 4);
    else if (j > 3 && r() < 0.22) B.shade(WHITE).flower(polar(p, az, 0.12, 0.06), V(Math.cos(az), 0.9, Math.sin(az)), 0.13, { flat: true, sway: 0.3 });
  }
}
// with nothing to climb it lies along the ground
function trail(B, S, r) {
  const a0 = r() * TAU;
  for (let k = 0; k < 3; k++) { let a = a0 + k * 2.1, p = V(0, 0.02, 0); const P = [{ p, n: V(Math.cos(a), 0.4, Math.sin(a)) }]; for (let j = 0; j < 5; j++) { a += (r() - 0.5) * 0.9; p = polar(p, a, 0.1); p.y = 0.09 + r() * 0.05; P.push({ p, n: V(Math.cos(a + 1.4), 0.4, Math.sin(a + 1.4)) }); } clothe(B, S, r, P, 1); }
}
// Up what stands there: each stem feels its way over the thing's real shape, a ray at a time, from the ground to its top or as high as peas go
function vineGeo(id, on, v) {
  const S = PLANT[id], r = rng(v * 401 + on.key.length * 31 + 11), B = new Build(); B.floor = 0; B.reach = 0.3;
  const ms = on.geos.map(g => { const m = new THREE.Mesh(g, FEEL); m.scale.setScalar(on.s); m.updateMatrixWorld(); return m; }), box = new THREE.Box3(); for (const g of on.geos) { g.boundingBox || g.computeBoundingBox(); box.union(g.boundingBox); }
  const top = Math.min(1.75, box.max.y * on.s - 0.02), cx = on.x * on.s, cz = on.z * on.s, far = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * on.s + 1.5, ray = new THREE.Raycaster();
  // the surface at height y: u is metres along a flat face, or radians round
  const feel = (u, y) => {
    const a = on.flat ? on.a : on.a + u, d = V(Math.sin(a), 0, Math.cos(a)), o = V(cx, y, cz).addScaledVector(d, far); if (on.flat) o.add(V(Math.cos(a) * u, 0, -Math.sin(a) * u));
    ray.set(o, d.clone().negate()); const h = ray.intersectObjects(ms, false)[0]; if (!h || h.distance > far + (on.flat ? 0.35 : 0)) return on.flat && y < top ? { p: o.addScaledVector(d, 0.03 - far), n: d.clone(), d } : null;      // (through the mesh of a fence, or between its rails: along it)
    const n = h.face.normal.clone(); if (n.dot(d) < 0) n.negate(); n.lerp(d, 0.45).normalize(); return { p: h.point.clone(), n, d };
  };
  const wide = on.flat ? Math.min(0.75, (box.max.x - box.min.x) * on.s * 0.4) : 1, thin = !on.flat && box.max.x * on.s < 0.45, stems = thin ? 3 : 4;
  for (let k = 0; k < stems; k++) {
    let u = (k / (stems - 1) - 0.5) * 1.5 * wide, last = null, lean = (r() - 0.5) * 0.5; const P = [], high = top * (k % 2 ? 0.72 : 1) * (0.88 + r() * 0.12), twist = thin ? (k % 2 ? 1 : -1) * 0.5 : 0;
    for (let y = 0.04, j = 0; y < high && j < 20; j++) {
      const f = feel(u, y), h = f || (last && { p: V(last.p.x, y, last.p.z), n: last.n, d: last.d }); if (!h) { u *= 0.6; y += 0.05; continue; }      // (over a gap, between two rails, it goes on as it was)
      last = h; P.push({ p: h.p.clone().addScaledVector(h.n, 0.025), n: h.n });
      lean = clamp(lean + (r() - 0.5) * 0.7, -0.6, 0.6); u = twist ? u + twist : clamp(u + lean * 0.12 / (on.flat ? 1 : Math.max(0.5, on.s)), -wide, wide); y += 0.1 + r() * 0.03;
    }
    if (P.length < 2) continue;
    const o = P[0], foot = o.p.clone().addScaledVector(o.n, 0.16 + r() * 0.12); foot.y = -0.02; P.unshift({ p: foot, n: o.n }); clothe(B, S, r, P, 1);
  }
  if (!B.i.length) trail(B, S, r);
  return B.geo();
}
const FEEL = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const cached = (k, f) => { let g = geos.get(k); if (!g) geos.set(k, g = f()); return g; };
function group(geo, mat, name) { const g = new THREE.Group(), m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m); g.name = name; return g; }
const variant = seed => ((Math.floor(seed) || 0) % VARIANTS + VARIANTS) % VARIANTS;
const known = id => { if (!PLANT[id]) throw new Error('crop-models: no such crop ' + id); return id; };

/** A whole bed's planting, to stand on a buildBed. stage 0..4 (farming.js plotState). */
export const buildCrop = (id, stage, seed = 0) => { known(id); const s = clamp(Math.round(stage), 0, 4), v = variant(seed); return group(cached(`${id}|${s}|${v}`, () => plantGeo(id, s, v)), dress(id), `crop_${id}_${s}`); };
/** What came up by itself: one good plant and perhaps a small one or two beside it. */
export const buildWildCrop = (id, seed = 0) => { known(id); const v = variant(seed), g = group(cached(`${id}|wild|${v}`, () => wildGeo(id, v)), dress(id), 'wild_' + id); g.rotation.y = 0; return g; };
export const buildVine = (id, on, seed = 0) => { known(id); const v = variant(seed), q = { ...on, s: Math.max(0.1, Math.round(on.s * 10) / 10), a: on.flat ? on.a : Math.round(on.a / 0.4) * 0.4 }; return group(cached(`${id}|on ${q.key}|${q.s}|${q.a.toFixed(1)}|${v}`, () => vineGeo(id, q, v)), dress(id), 'vine_' + id); };
/** One harvested piece, about half a metre, for shelves and icons. */
export const buildProduce = id => { known(id); return group(cached(id + '|one', () => { const B = new Build(), r = rng(id.length * 41 + 3), S = PLANT[id]; B.dark = 0.72; B.reach = 0.1; if (S.one) S.one(B, r); else bunch(B, id, r); let y = 9; for (let i = 1; i < B.p.length; i += 3) y = Math.min(y, B.p[i]); for (let i = 1; i < B.p.length; i += 3) B.p[i] -= y; return B.geo(); }), dress(id), 'produce_' + id); };
export const cropTris = (id, stage) => plantGeo(known(id), stage, 0).index.count / 3;

// ------------------------------------------------------------------ the bed
const beds = {}, BW = 1024, BH = 1024, SOIL = [0, 0, 1024, 704], PLANK = [0, 704, 1024, 320];
function bedSheet(wet, rich) {
  const P = pens(BW, BH), { r, g, q } = P, base = rich ? ['#2a190f', '#3c2415', '#50321d', '#6a4628'] : ['#4a2e1b', '#644026', '#7c5432', '#976a42'], dk = c => (wet ? mix(c, '#160c0a', 0.5) : c);
  P.inside(SOIL, (w, h) => {
    g.fillStyle = dk(base[1]); g.fillRect(0, 0, w, h); q.fillStyle = br(110, wet ? 120 : 235); q.fillRect(0, 0, w, h);
    const rowY = ROWS.map(z => (z / (BED.d - 0.12) + 0.5) * h);
    for (let i = 0; i < 3; i++) { const l = g.createLinearGradient(0, rowY[i] - 80, 0, rowY[i] + 80); l.addColorStop(0, rgba(dk(base[3]), 0)); l.addColorStop(0.5, rgba(dk(base[3]), 0.6)); l.addColorStop(1, rgba(dk(base[3]), 0)); g.fillStyle = l; g.fillRect(0, rowY[i] - 80, w, 160); }
    const near = y => Math.min(...rowY.map(v => Math.abs(v - y))) / (0.215 / (BED.d - 0.12) * h);      // 0 on a ridge, 1 in a furrow
    // clods: big and soft first, small and crisp last, each with a lit top and a shadow under it
    for (let i = 0; i < 2600; i++) { const k = i / 2600, x = r() * w, y = r() * h, f = near(y), s = lerp(26, 4, Math.pow(k, 0.6)) * (0.6 + r() * 0.8), c = dk(mix(base[Math.floor(r() * 4)], base[f > 0.6 ? 0 : 2], 0.4)); g.fillStyle = 'rgba(16,6,4,0.35)'; g.beginPath(); g.ellipse(x + s * 0.12, y + s * 0.3, s, s * 0.78, 0, 0, TAU); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(x, y, s, s * 0.75, r(), 0, TAU); g.fill(); g.fillStyle = rgba(mix(c, '#ffdca8', wet ? 0.12 : 0.24), 0.7); g.beginPath(); g.ellipse(x - s * 0.15, y - s * 0.22, s * 0.6, s * 0.36, 0, 0, TAU); g.fill(); const b = 90 + r() * 120; q.fillStyle = br(b, wet ? 90 + r() * 70 : 225 + r() * 25); q.beginPath(); q.ellipse(x, y, s, s * 0.75, 0, 0, TAU); q.fill(); }
    // rake lines along the furrows
    for (let i = 0; i < 70; i++) { const y = r() * h, x = r() * w * 0.8, L = 90 + r() * 260; g.strokeStyle = i % 2 ? 'rgba(20,8,4,0.28)' : rgba(dk(base[3]), 0.3); q.strokeStyle = br(i % 2 ? 40 : 190, wet ? 110 : 235); for (const c of [g, q]) { c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + L / 2, y + (r() - 0.5) * 10, x + L, y); c.stroke(); } }
    if (wet) for (const y0 of [-0.215, 0.215]) for (let i = 0; i < 9; i++) { const x = r() * w, y = (y0 / (BED.d - 0.12) + 0.5) * h + (r() - 0.5) * 14, a = 40 + r() * 70, b = 8 + r() * 9; g.fillStyle = 'rgba(70,84,104,0.55)'; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(170,196,220,0.35)'; g.beginPath(); g.ellipse(x - a * 0.2, y - b * 0.3, a * 0.5, b * 0.28, 0, 0, TAU); g.fill(); q.fillStyle = br(40, 14); q.beginPath(); q.ellipse(x, y, a, b, 0, 0, TAU); q.fill(); }
    // compost: straw, eggshell, peel and leaf bits
    if (rich) for (let i = 0; i < 420; i++) { const x = r() * w, y = r() * h, a = r() * TAU, k = i % 7, c = ['#e4c468', '#c8a040', '#f6ecd8', '#7ea03c', '#e8842c', '#d8b858', '#3f6a2a'][k]; g.save(); q.save(); g.translate(x, y); q.translate(x, y); g.rotate(a); q.rotate(a); g.fillStyle = 'rgba(10,4,2,0.4)'; g.fillRect(-9, 1, 20, 6); g.fillStyle = wet ? mix(c, '#4a3a28', 0.25) : c; q.fillStyle = br(230, 200); for (const z of [g, q]) { z.beginPath(); if (k < 2 || k === 5) z.rect(-13, -2, 26, 4); else z.ellipse(0, 0, 8, k === 2 ? 5 : 4, 0, 0, TAU); z.fill(); } g.restore(); q.restore(); }
    // the soil darkens where it meets the boards
    for (const [x0, y0, x1, y1, a, b, c, d] of [[0, 0, 0, 46, 0, 0, w, 46], [0, h, 0, h - 46, 0, h - 46, w, 46], [0, 0, 46, 0, 0, 0, 46, h], [w, 0, w - 46, 0, w - 46, 0, 46, h]]) { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, 'rgba(14,6,6,0.6)'); l.addColorStop(1, 'rgba(14,6,6,0)'); g.fillStyle = l; g.fillRect(a, b, c, d); }
  });
  // four old crate boards: silver-brown, split at the ends, with what is left of their stencils
  P.inside(PLANK, (w, h) => {
    for (let k = 0; k < 4; k++) {
      const y = k * 80, c = ['#a07a50', '#8e7458', '#a88458', '#93704a'][k]; g.fillStyle = c; g.fillRect(0, y, w, 80); q.fillStyle = br(140, 215); q.fillRect(0, y, w, 80); g.save(); q.save(); for (const z of [g, q]) { z.beginPath(); z.rect(0, y, w, 80); z.clip(); }
      for (let i = 0; i < 90; i++) { const yy = y + r() * 80, x = r() * w * 0.8, L = 120 + r() * 500, d = i % 2; g.strokeStyle = d ? 'rgba(58,32,14,0.38)' : 'rgba(246,226,186,0.32)'; q.strokeStyle = br(d ? 60 : 180, 220); for (const z of [g, q]) { z.lineWidth = 1 + r() * 2.4; z.beginPath(); z.moveTo(x, yy); z.bezierCurveTo(x + L * 0.3, yy + (r() - 0.5) * 9, x + L * 0.6, yy + (r() - 0.5) * 9, x + L, yy); z.stroke(); } }
      for (let i = 0; i < 4; i++) { const x = 90 + r() * (w - 180), yy = y + 18 + r() * 44; for (let j = 4; j > 0; j--) { g.strokeStyle = `rgba(60,30,12,${0.75 - j * 0.12})`; g.lineWidth = 2.5; g.beginPath(); g.ellipse(x, yy, j * 6, j * 3.2, 0, 0, TAU); g.stroke(); } }
      if (k < 2) { g.fillStyle = k ? 'rgba(40,70,46,0.62)' : 'rgba(120,28,18,0.68)'; g.font = '900 56px Arial, sans-serif'; g.fillText(k ? 'THIS WAY UP' : 'PRODUCE', k ? 300 : 90, y + 60); if (!k) { g.font = '900 34px Arial, sans-serif'; g.fillText('KEEP DAMP  /  AISLE 0', 470, y + 54); } for (let i = 0; i < 160; i++) { g.fillStyle = rgba(c, 0.8); g.fillRect(r() * w, y + r() * 80, 3 + r() * 16, 2 + r() * 2); } }
      const l = g.createLinearGradient(0, y, 0, y + 80); l.addColorStop(0, 'rgba(255,240,206,0.35)'); l.addColorStop(0.2, 'rgba(255,240,206,0)'); l.addColorStop(0.65, 'rgba(40,24,12,0)'); l.addColorStop(1, 'rgba(40,24,12,0.6)'); g.fillStyle = l; g.fillRect(0, y, w, 80);
      g.fillStyle = 'rgba(96,130,52,0.5)'; for (let i = 0; i < 26; i++) { const x = r() * w; g.beginPath(); g.ellipse(x, y + 78, 8 + r() * 18, 4 + r() * 9, 0, 0, TAU); g.fill(); }
      g.restore(); q.restore();
    }
  });
  const t = finish(P, []); return material(t, { cut: false, bump: 2.2 });
}
let bedGeo = null;
function bedShape() {
  if (bedGeo) return bedGeo;
  const p = [], uv = [], col = [], idx = [], r = rng(11), w = BED.w, d = BED.d, iw = w - 0.12, id = d - 0.12;
  const vert = (x, y, z, u, v, k = 1) => { p.push(x, y, z); uv.push(u, v); col.push(k, k * 0.99, k * 0.97); return p.length / 3 - 1; };
  const NX = 20, NZ = 18, g0 = 0; for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) { const u = i / NX, v = j / NZ, x = (u - 0.5) * iw, z = (v - 0.5) * id, e = Math.min(1, Math.min(u, 1 - u) * 9), ridge = Math.cos(z / 0.43 * TAU), y = 0.125 + 0.05 * ridge * lerp(0.35, 1, e) + (r() - 0.5) * 0.02 + 0.008 * Math.sin(x * 9 + z * 3); vert(x, y, z, (SOIL[0] + 4 + u * (SOIL[2] - 8)) / BW, (SOIL[1] + 4 + v * (SOIL[3] - 8)) / BH, lerp(0.72, 1.06, ridge * 0.5 + 0.5)); }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { const a = g0 + i * (NZ + 1) + j, b = a + NZ + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  // a board: a box with a bevelled top edge, a little out of true. Faces do not share corners, so they stay crisp.
  const T = V(0, 0, 0), quad = (M, c, u0, u1, v0, v1, k) => { const o = c.map(([x, y, z], i) => { T.set(x, y, z).applyMatrix4(M); return vert(T.x, T.y, T.z, i === 0 || i === 3 ? u0 : u1, i < 2 ? v1 : v0, k); }); idx.push(o[0], o[1], o[2], o[0], o[2], o[3]); };
  const board = (len, h, t, M, row, u0 = 0, u1 = 1) => { const L = len / 2, b = 0.014, V0 = (PLANK[1] + row * 80 + 3) / BH, V1 = (PLANK[1] + row * 80 + 77) / BH, q = t / 2, vt = lerp(V0, V1, 0.08);
    quad(M, [[-L, 0, q], [L, 0, q], [L, h - b, q], [-L, h - b, q]], u0, u1, vt, V1, 0.92); quad(M, [[L, 0, -q], [-L, 0, -q], [-L, h - b, -q], [L, h - b, -q]], u1, u0, vt, V1, 0.8);
    quad(M, [[-L, h - b, q], [L, h - b, q], [L, h, q - b], [-L, h, q - b]], u0, u1, V0, vt, 1.25); quad(M, [[L, h - b, -q], [-L, h - b, -q], [-L, h, -q + b], [L, h, -q + b]], u1, u0, V0, vt, 1.15); quad(M, [[-L, h, q - b], [L, h, q - b], [L, h, -q + b], [-L, h, -q + b]], u0, u1, V0, lerp(V0, V1, 0.6), 1.15);
    for (const s of [-1, 1]) quad(M, [[s * L, 0, s * q], [s * L, 0, -s * q], [s * L, h - b, -s * q], [s * L, h - b, s * q]], 0, 0.04, V0, V1, 0.85); };
  const at = (x, y, z, ry, rz = 0, rx = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
  board(w - 0.02, 0.215, 0.05, at(0, 0, d / 2 - 0.03, 0, 0.006, 0.03), 0); board(w - 0.06, 0.205, 0.05, at(0.01, 0, -d / 2 + 0.03, Math.PI, 0.01, 0.02), 1);
  board(d - 0.1, 0.2, 0.05, at(w / 2 - 0.03, 0, 0, Math.PI / 2, -0.012, 0.02), 2, 0, 0.7); board(d - 0.1, 0.21, 0.05, at(-w / 2 + 0.03, 0, 0, -Math.PI / 2, 0.01, 0.02), 3, 0.3, 1);
  for (const [x, z, h, y] of [[1, 1, 0.27, 0.1], [-1, 1, 0.29, -0.14], [1, -1, 0.28, 0.2], [-1, -1, 0.26, 0]]) board(0.09, h, 0.085, at(x * (w / 2 - 0.055), 0, z * (d / 2 - 0.055), y), 2 + (x > 0 ? 1 : 0), 0.1, 0.17);      // corner stakes
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.userData.shared = true;
  return bedGeo = g;
}
/** An empty bed, farming.js BED. watered: dark and wet; compost: richer, with straw and shells in it. */
export function buildBed({ watered = false, compost = false } = {}) { const k = (watered ? 1 : 0) + (compost ? 2 : 0); return group(bedShape(), beds[k] ||= bedSheet(!!watered, !!compost), 'bed'); }

// ------------------------------------------------------------------ the seed packet
const packets = {}; let packetGeo = null;
const BAND = { crop: ['#e8742a', '#c8321e'], cellar_thyme: ['#6aa84a', '#3a6a2c'], crop_moss_cabbage: ['#7ab648', '#2f6a34'], crop_pale_pumpkin: ['#8a7ab8', '#4a3a78'], crop_scorched_corn: ['#f09a24', '#6a1c0c'], crop_snow_pea: ['#8ad0d8', '#2c6a8a'], sporecap_sage: ['#c078c4', '#6a2c7a'], gravebloom: ['#6a6488', '#241c38'], emberleaf: ['#f0702a', '#8a1a0c'], frostmint: ['#6cd0d8', '#146478'] };
function packetMat(id) {
  if (packets[id]) return packets[id];
  const p = PLANTS[id], crop = p?.crop; if (!PICTURE[crop]) throw new Error('crop-models: no packet for ' + id);
  const c = canvas(512, 384), g = c.getContext('2d'), r = rng(id.length * 13), [lt, dk] = BAND[crop] || BAND.crop, name = MATERIALS[crop].name.toUpperCase().split(' ');
  g.fillStyle = '#f3e4c0'; g.fillRect(0, 0, 512, 384); for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? 'rgba(120,80,30,0.09)' : 'rgba(255,255,255,0.2)'; g.fillRect(r() * 512, r() * 384, 1 + r() * 9, 1); }
  // front: the name on a band, the picture in a sunburst, SEEDS and an offer star below
  const l = g.createRadialGradient(128, 210, 10, 128, 210, 170); l.addColorStop(0, '#fffbe6'); l.addColorStop(1, lt); g.fillStyle = l; g.fillRect(12, 40, 232, 332); g.save(); g.beginPath(); g.rect(12, 40, 232, 332); g.clip(); g.translate(128, 222); for (let i = 0; i < 20; i += 2) { g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 260, i / 20 * TAU, (i + 1) / 20 * TAU); g.fill(); } g.restore();
  g.fillStyle = dk; g.fillRect(12, 40, 232, 86); g.fillStyle = '#fff6dc'; g.textAlign = 'center'; const fit = (t, x, y, s, m) => { g.font = `900 ${s}px Georgia, serif`; const w = g.measureText(t).width; if (w > m) g.font = `900 ${Math.floor(s * m / w)}px Georgia, serif`; g.fillText(t, x, y); };
  if (name.length > 1) { fit(name[0], 128, 72, 30, 210); fit(name.slice(1).join(' '), 128, 114, 44, 214); } else fit(name[0], 128, 98, 44, 214);
  g.save(); g.shadowColor = 'rgba(40,16,0,0.4)'; g.shadowBlur = 8; g.shadowOffsetY = 5; picture(g, crop, 128, 226, 82); g.restore();
  g.fillStyle = dk; g.fillRect(12, 326, 232, 46); g.fillStyle = '#ffd84a'; g.font = '900 34px Arial, sans-serif'; g.fillText('SEEDS', 92, 361); g.save(); g.translate(208, 322); g.rotate(0.2); g.fillStyle = '#ffd21c'; g.strokeStyle = '#a01c10'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i < 24; i++) g.lineTo(Math.cos(i / 24 * TAU) * (i % 2 ? 26 : 35), Math.sin(i / 24 * TAU) * (i % 2 ? 26 : 35)); g.closePath(); g.stroke(); g.fill(); g.fillStyle = '#a01c10'; g.font = '900 20px Arial, sans-serif'; g.fillText('GROW', 0, -1); g.fillText('ME', 0, 17); g.restore();
  // the crimped top, and the back: how to, and a barcode
  for (const x of [0, 256]) { g.fillStyle = '#d8c08c'; g.fillRect(x, 0, 256, 30); g.fillStyle = 'rgba(90,60,20,0.35)'; for (let i = 0; i < 32; i++) g.fillRect(x + i * 8, 0, 3, 30); }
  g.fillStyle = dk; g.fillRect(276, 52, 216, 34); g.fillStyle = '#fff6dc'; g.font = '900 20px Arial, sans-serif'; g.fillText('PLANT. WATER. WAIT.', 384, 76); g.fillStyle = '#6a5230'; for (let i = 0; i < 7; i++) g.fillRect(280, 106 + i * 18, 200 - (i * 53 % 70), 6); g.fillStyle = '#2a1c10'; for (let i = 0, x = 300; x < 468; i++) { const b = 2 + (i * 5 % 5); g.fillRect(x, 270, b, 70); x += b + 3; }
  const m = new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.62, side: THREE.DoubleSide }); return packets[id] = m;
}
/** A seed's printed packet (seed_*), 0.36 x 0.5 m, standing, its front to +z. */
export function buildSeedPacket(id) {
  if (!packetGeo) {
    const p = [], uv = [], idx = [], N = 10, w = 0.36, h = 0.5; for (const s of [1, -1]) { const o = p.length / 3; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const u = i / N, v = j / N, puff = 0.036 * Math.pow(Math.sin(Math.PI * u), 0.6) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, v / 0.92))), 0.5) + 0.002; p.push((u - 0.5) * w * s, v * h, s * puff + (v > 0.9 ? 0.012 * Math.sin(u * 9) * (v - 0.9) * 10 : 0)); uv.push((s > 0 ? 0 : 0.5) + u * 0.5, v); } for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = o + i * (N + 1) + j, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } }
    packetGeo = new THREE.BufferGeometry(); packetGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); packetGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); packetGeo.setIndex(idx); packetGeo.computeVertexNormals(); packetGeo.userData.shared = true;
  }
  const g = group(packetGeo, packetMat(id), 'packet_' + id); g.children[0].rotation.x = -0.1; g.children[0].position.y = 0.004; return g;
}
