// Ground for the outdoor scenes, one CHUNK-metre tile at a time (scenery-tiles.js streams them): a painted colour
// map (soft patches, roads, shores, flecks), a tiling detail and normal map on top, the terrain mesh (flat where you
// play, hills / cliffs / sea beyond), water with a shore line, and crisp paving ribbons (cobbles, flagstones, asphalt,
// planks). No DOM beyond canvas: the worker (scenery-worker.js) runs the same painting and meshing code.
// Module workers do not inherit the document's import map. Use the same module URL.
import * as THREE from '../../the-endgame-is-3d/vendor/three/build/three.module.js';
import { bakeTile, replaceTile } from './scenery-bake.js';
import { waterField, lakeRadius } from './water.js';
import { rng } from './rng.js';
import { CHUNK } from './scale.js';
import { groundMaterial, paveDetail } from './scenery-detail.js';

export const PAD = 44;                       // how far the scenery runs past the playable square

// ---------------------------------------------------------------- noise
function hash2(ix, iz, s) { let h = (ix * 374761393 + iz * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, z, s = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, s = 0, oct = 4) { let a = 0, amp = 0.5, f = 1; for (let i = 0; i < oct; i++) { a += amp * vnoise(x * f, z * f, s + i * 17); f *= 2.03; amp *= 0.5; } return a; }
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const hex = c => new THREE.Color(c);
const rgba = (c, a) => { const k = hex(c); return `rgba(${Math.round(k.r * 255)},${Math.round(k.g * 255)},${Math.round(k.b * 255)},${a})`; };
function canvas(w, h) { if (typeof document === 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------------------------------------------------------------- shared tiling textures (made once)
let shared = null;
function tex(c, repeat = true, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
// draw fn at (x, y) and at its wrapped copies, so a texture tiles
function wrapDraw(ctx, S, x, y, rad, fn) { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x + ox + rad < 0 || x + ox - rad > S || y + oy + rad < 0 || y + oy - rad > S) continue; fn(x + ox, y + oy); } }

function makeDetail() {
  // grey, mean ~0.5: soft blotches + short brush strokes. Multiplied over the painted map (x2).
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(4242);
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) {
    const x = r() * S, y = r() * S, rad = 6 + r() * 26, v = r() < 0.5 ? 255 : 0, a = 0.03 + r() * 0.05;
    wrapDraw(g, S, x, y, rad, (px, py) => { const gr = g.createRadialGradient(px, py, 0, px, py, rad); gr.addColorStop(0, `rgba(${v},${v},${v},${a})`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = gr; g.fillRect(px - rad, py - rad, rad * 2, rad * 2); });
  }
  g.lineCap = 'round';
  for (let i = 0; i < 5200; i++) {
    const x = r() * S, y = r() * S, l = 2 + r() * 7, a = r() * Math.PI, v = r() < 0.55 ? 255 : 0;
    g.strokeStyle = `rgba(${v},${v},${v},${0.05 + r() * 0.1})`; g.lineWidth = 0.8 + r() * 1.6;
    wrapDraw(g, S, x, y, l, (px, py) => { g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l * 0.6 - l * 0.5); g.stroke(); });
  }
  return c;
}
// height canvas -> tangent-space normal map
function normalFrom(c, strength = 2.2) {
  const S = c.width, src = c.getContext('2d').getImageData(0, 0, S, S).data, out = canvas(S, S), g = out.getContext('2d'), img = g.createImageData(S, S);
  const H = (x, y) => src[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return out;
}
function stonesTile(kind, preview = false) {
  // cobble: small rounded stones; pave: big flagstones (some split in two, some cracked). Returns [albedo canvas, height canvas].
  const S = 1024, res = preview ? 128 : S, c = canvas(res, res), g = c.getContext('2d'), h = canvas(res, res), hg = h.getContext('2d'), r = rng(kind === 'cobble' ? 77 : 99), cob = kind === 'cobble';
  if (preview) { g.scale(res / S, res / S); hg.scale(res / S, res / S); }
  g.fillStyle = cob ? '#42382c' : '#463f35'; g.fillRect(0, 0, S, S); hg.fillStyle = '#181818'; hg.fillRect(0, 0, S, S);
  for (let i = 0; i < (preview ? 250 : 16000); i++) { const v = r() < 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${0.04 + r() * 0.08})`; g.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3); }   // grit in the joints
  const n = cob ? 11 : 5, cell = S / n;
  const cols = cob ? ['#948268', '#a08d70', '#84745c', '#8c7c66', '#a89274', '#786a56', '#8e775c', '#9a8a78', '#7e7466'] : ['#8a8170', '#958b78', '#7b7364', '#847c6c', '#8f8066', '#9a907e'];
  const rr = (ctx, x, y, w, hh, rad) => { ctx.beginPath(); ctx.moveTo(x + rad, y); ctx.arcTo(x + w, y, x + w, y + hh, rad); ctx.arcTo(x + w, y + hh, x, y + hh, rad); ctx.arcTo(x, y + hh, x, y, rad); ctx.arcTo(x, y, x + w, y, rad); ctx.closePath(); };
  const stone = (x, y, w, hh) => {
    const col = cols[Math.floor(r() * cols.length)], rad = cob ? Math.min(w, hh) * (0.26 + r() * 0.14) : cell * (0.04 + r() * 0.05), hv = 150 + Math.floor(r() * 90), rot = (r() - 0.5) * (cob ? 0.16 : 0.03);
    const pits = Array.from({ length: cob ? 2 + Math.floor(r() * 3) : 5 + Math.floor(r() * 6) }, () => [r(), r(), 1 + r() * (cob ? 2.5 : 4), r() < 0.6]);
    const crack = !cob && r() < 0.34 ? [r(), r() < 0.5, (r() - 0.5) * 0.5] : cob && r() < 0.1 ? [r(), r() < 0.5, (r() - 0.5) * 0.6] : null, lichen = r() < (cob ? 0.12 : 0.2) ? [r(), r(), 6 + r() * (cob ? 10 : 26)] : null;
    wrapDraw(g, S, x + w / 2, y + hh / 2, cell * 1.2, (px, py) => {
      g.save(); g.translate(px, py); g.rotate(rot); const X = -w / 2, Y = -hh / 2;
      g.fillStyle = 'rgba(0,0,0,0.35)'; rr(g, X + 2.5, Y + 3.5, w, hh, rad); g.fill();                              // the joint's shadow
      g.fillStyle = col; rr(g, X, Y, w, hh, rad); g.fill();
      g.save(); rr(g, X, Y, w, hh, rad); g.clip();
      const gr = g.createLinearGradient(X, Y, X + w * 0.7, Y + hh); gr.addColorStop(0, 'rgba(255,250,235,0.2)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,10,0.24)'); g.fillStyle = gr; g.fillRect(X, Y, w, hh);
      if (cob) { const rg = g.createRadialGradient(-w * 0.12, -hh * 0.14, 0, 0, 0, Math.max(w, hh) * 0.62); rg.addColorStop(0, 'rgba(255,255,255,0.13)'); rg.addColorStop(0.6, 'rgba(255,255,255,0)'); rg.addColorStop(1, 'rgba(0,0,0,0.22)'); g.fillStyle = rg; g.fillRect(X, Y, w, hh); }
      for (const [u, v, pr, dark] of pits) { g.fillStyle = dark ? 'rgba(20,14,8,0.4)' : 'rgba(255,250,240,0.22)'; g.beginPath(); g.ellipse(X + u * w, Y + v * hh, pr * 1.3, pr, u * 3, 0, 6.3); g.fill(); }
      if (lichen) { const lg = g.createRadialGradient(X + lichen[0] * w, Y + lichen[1] * hh, 0, X + lichen[0] * w, Y + lichen[1] * hh, lichen[2]); lg.addColorStop(0, 'rgba(150,160,96,0.4)'); lg.addColorStop(1, 'rgba(150,160,96,0)'); g.fillStyle = lg; g.fillRect(X, Y, w, hh); }
      if (crack) { g.strokeStyle = 'rgba(22,16,10,0.7)'; g.lineWidth = cob ? 1.3 : 2; g.beginPath(); let cx = crack[1] ? X + crack[0] * w : X, cy = crack[1] ? Y : Y + crack[0] * hh; g.moveTo(cx, cy); for (let q = 0; q < 7; q++) { cx += crack[1] ? (Math.sin(q * 2.3 + crack[0] * 9) * 0.1 + crack[2] * 0.25) * w : w / 6; cy += crack[1] ? hh / 6 : (Math.sin(q * 2.3 + crack[0] * 9) * 0.1 + crack[2] * 0.25) * hh; g.lineTo(cx, cy); } g.stroke(); }
      g.restore();
      g.strokeStyle = 'rgba(255,246,226,0.2)'; g.lineWidth = 2; rr(g, X + 1, Y + 1, w - 2, hh - 2, rad); g.stroke();                        // worn, paler rim
      g.restore();
    });
    wrapDraw(hg, S, x + w / 2, y + hh / 2, cell * 1.2, (px, py) => {
      hg.save(); hg.translate(px, py); hg.rotate(rot);
      if (cob) { const rg = hg.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, hh) * 0.58); rg.addColorStop(0, `rgb(${hv},${hv},${hv})`); rg.addColorStop(0.7, `rgb(${hv - 26},${hv - 26},${hv - 26})`); rg.addColorStop(1, `rgb(${hv - 84},${hv - 84},${hv - 84})`); hg.fillStyle = rg; }
      else hg.fillStyle = `rgb(${hv},${hv},${hv})`;
      rr(hg, -w / 2 + 2, -hh / 2 + 2, w - 4, hh - 4, rad); hg.fill();
      for (const [u, v, pr, dark] of pits) if (dark) { hg.fillStyle = 'rgba(0,0,0,0.5)'; hg.beginPath(); hg.ellipse(-w / 2 + u * w, -hh / 2 + v * hh, pr * 1.3, pr, 0, 0, 6.3); hg.fill(); }
      hg.restore();
    });
  };
  for (let j = 0; j < n; j++) {
    const off = (j % 2) * cell * 0.5;
    for (let i = 0; i < n; i++) {
      const gap = cob ? 7 : 8, jx = (r() - 0.5) * cell * 0.1, jy = (r() - 0.5) * cell * 0.1;
      const w = cell - gap - r() * cell * 0.08, hh = cell - gap - r() * cell * 0.08, x = i * cell + off + gap / 2 + jx, y = j * cell + gap / 2 + jy;
      if (!cob && r() < 0.3) { const t = 0.38 + r() * 0.24; if (r() < 0.5) { stone(x, y, w * t - gap / 2, hh); stone(x + w * t + gap / 2, y, w * (1 - t) - gap / 2, hh); } else { stone(x, y, w, hh * t - gap / 2); stone(x, y + hh * t + gap / 2, w, hh * (1 - t) - gap / 2); } }
      else stone(x, y, w, hh);
    }
  }
  // moss and dirt gathered in the joints, fine grain over everything
  for (let i = 0; i < (cob ? 900 : 500); i++) { const x = r() * S, y = r() * S, rad = 3 + r() * 9; const gr = g.createRadialGradient(x, y, 0, x, y, rad); const moss = r() < 0.45; gr.addColorStop(0, moss ? 'rgba(86,110,58,0.3)' : 'rgba(40,30,20,0.26)'); gr.addColorStop(1, 'rgba(60,70,40,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  for (let i = 0; i < (preview ? 140 : 9000); i++) { const x = r() * S, y = r() * S, v = r() < 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${0.03 + r() * 0.06})`; g.fillRect(x, y, 1 + r() * 2.5, 1 + r() * 2.5); }
  return [c, h];
}
function asphaltTile() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), h = canvas(S, S), hg = h.getContext('2d'), r = rng(555);
  g.fillStyle = '#5a5b60'; g.fillRect(0, 0, S, S); hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { const x = r() * S, y = r() * S, v = r() < 0.5 ? 255 : 0, a = 0.03 + r() * 0.07, s = 1 + r() * 2; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(x, y, s, s); hg.fillStyle = `rgba(${v},${v},${v},${a * 2})`; hg.fillRect(x, y, s, s); }
  g.strokeStyle = 'rgba(20,20,24,0.5)'; g.lineWidth = 1.2; hg.strokeStyle = 'rgba(0,0,0,0.8)'; hg.lineWidth = 2;
  for (let i = 0; i < 9; i++) { let x = r() * S, y = r() * S; g.beginPath(); hg.beginPath(); g.moveTo(x, y); hg.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); hg.lineTo(x, y); } g.stroke(); hg.stroke(); }
  return [c, h];
}
function plankTile() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), h = canvas(S, S), hg = h.getContext('2d'), r = rng(321);
  const n = 8, w = S / n, cols = ['#9a7248', '#a67c50', '#8c6640', '#b08656', '#946c44'];
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(i * w, 0, w, S); const hv = 140 + Math.floor(r() * 80); hg.fillStyle = `rgb(${hv},${hv},${hv})`; hg.fillRect(i * w, 0, w, S);
    g.fillStyle = 'rgba(40,24,12,0.75)'; g.fillRect(i * w, 0, 3, S); hg.fillStyle = '#101010'; hg.fillRect(i * w, 0, 4, S);
    const cut = r() * S; g.fillRect(i * w, cut, w, 3); hg.fillRect(i * w, cut, w, 3);
    for (let k = 0; k < 26; k++) { const y = r() * S; g.fillStyle = `rgba(${r() < 0.5 ? 255 : 0},${r() < 0.5 ? 240 : 0},200,0.05)`; g.fillRect(i * w + 4 + r() * (w - 12), y, 2, 30 + r() * 80); }
  }
  return [c, h];
}
const strengths = { cobble: 3.4, pave: 3, asphalt: 1.4, plank: 2.4 };
export function makePavingImages(kind, preview = false) {
  const [color, height] = kind === 'asphalt' ? asphaltTile() : kind === 'plank' ? plankTile() : stonesTile(kind, preview);
  return [color, normalFrom(height, strengths[kind])];
}
export function sharedTextures() {
  if (shared) return shared;
  shared = {};
  for (const kind of Object.keys(strengths)) {
    Object.defineProperty(shared, kind, { configurable: true, get() {
      const baking = (kind === 'cobble' || kind === 'pave') && bakeTile('paving', kind, 1024, images =>
        replaceTile(shared[kind], images || makePavingImages(kind)));
      const [color, normal] = makePavingImages(kind, baking);
      const tile = { map: tex(color), normal: tex(normal, true, false) };
      Object.defineProperty(shared, kind, { value: tile });
      return tile;
    } });
  }
  return shared;
}

// ---------------------------------------------------------------- sizes, tiles and per-cell randomness
// The ground is streamed in CHUNK-metre tiles (scenery-tiles.js). Everything a tile draws comes from world space:
// fixed lists (roads, ponds, patches) are clipped to the tile, and scattered features (soft patches, flecks,
// cracks) come from world cells with their own seed, so two tiles agree where they meet and a tile rebuilt later
// is the same tile. Densities and resolutions are today's, measured on the field they were tuned on (HALF 60).
export const REF_EXT = 60 + PAD;                         // 104: the painted extent of a HALF 60 field
export const REF_AREA = (2 * REF_EXT) ** 2;              // m² that the per-zone counts were tuned for
export const halfXZ = spec => Array.isArray(spec.half) ? spec.half : [spec.half, spec.half];
export const extXZ = spec => { const [hx, hz] = halfXZ(spec); return [hx + PAD, hz + PAD]; };
// the tiles a zone covers: every tile that overlaps the painted extent
export function tileRange(spec) {
  const [ex, ez] = extXZ(spec);
  return { x0: Math.floor(-ex / CHUNK), x1: Math.floor((ex - 1e-6) / CHUNK), z0: Math.floor(-ez / CHUNK), z1: Math.floor((ez - 1e-6) / CHUNK) };
}
// pixels and cells of one tile: today's px per metre (spec.size px over 2 * REF_EXT m) and vertex spacing (spec.cells).
// lod 1 (far tiles nobody sees up close): a quarter of the paint, half the splat, half the vertices.
export function tileRes(spec, lod = 0) {
  const k = CHUNK / (2 * REF_EXT);
  const cells = Math.max(8, 2 * Math.round((spec.cells || 176) * k / 2));
  const paint = Math.round((spec.size || 2048) * k), splat = Math.round((spec.simple ? 256 : 1024) * k);
  return lod ? { cells: cells / 2, paint: Math.round(paint / 4), splat: Math.round(splat / 2), lod } : { cells, paint, splat, lod };
}
export const MASK_PX = { color: Math.round(256 * CHUNK / (2 * REF_EXT)), bare: Math.round(512 * CHUNK / (2 * REF_EXT)) };
const cellRng = (seed, layer, ix, iz) => rng(Math.floor(hash2(ix, iz, (seed * 31 + layer * 7919) | 0) * 4294967295) || 1);
// call fn(x, z, r) for every feature of a layer whose cell touches [x0, x1] x [z0, z1] grown by `margin`:
// `density` features per m², `cs` m cells, each cell drawing from its own stream
function eachCell(layer, seed, density, cs, x0, z0, x1, z1, margin, fn) {
  const want = density * cs * cs;
  for (let ix = Math.floor((x0 - margin) / cs); ix <= Math.floor((x1 + margin) / cs); ix++) for (let iz = Math.floor((z0 - margin) / cs); iz <= Math.floor((z1 + margin) / cs); iz++) {
    const r = cellRng(seed, layer, ix, iz), n = Math.floor(want) + (r() < want - Math.floor(want) ? 1 : 0);
    for (let i = 0; i < n; i++) fn(ix * cs + r() * cs, iz * cs + r() * cs, r);
  }
}
// a small spatial index of discs: near(x, z) lists the ones whose cell is next to (x, z)
function discGrid(list, cell = 16, reach = d => d.r) {
  const g = new Map();
  for (const d of list) { const R = reach(d); for (let ix = Math.floor((d.x - R) / cell); ix <= Math.floor((d.x + R) / cell); ix++) for (let iz = Math.floor((d.z - R) / cell); iz <= Math.floor((d.z + R) / cell); iz++) {
    const k = ix * 65536 + iz; let a = g.get(k); if (!a) g.set(k, a = []); a.push(d);
  } }
  const none = [];
  return (x, z) => g.get(Math.floor(x / cell) * 65536 + Math.floor(z / cell)) || none;
}

// ---------------------------------------------------------------- rolling ground without height
// Bodies, labels and effects all live at y = 0, so the playable ground stays flat. The land still reads as
// rolling: a slow height field that is never built, only painted (hollows darker, crests lighter) and lit
// (the terrain's normals lean with it, so the sun models it and it turns with the time of day).
// spec.relief: { amp, steps } (steps > 0 = terraces with banked risers); spec.flat: [{ x, z, r }] stays level.
export function makeRelief(spec) {
  const R = spec.relief || {}, amp = R.amp ?? 1, steps = R.steps || 0, seed = (spec.seed || 1) + 301, flat = [...(spec.flat || [])];
  if (spec.plaza) flat.push({ x: spec.plaza.x, z: spec.plaza.z, r: spec.plaza.r + 2 });
  const [HX, HZ] = halfXZ(spec), near = discGrid(flat, 24, f => f.r + 6);
  return (x, z) => {
    if (!amp) return 0;
    let h = (fbm(x * 0.038, z * 0.038, seed, 3) - 0.5) * 2.4 + (fbm(x * 0.11, z * 0.11, seed + 9, 2) - 0.5) * 0.7;
    if (steps) { const t = (h * 0.5 + 0.5) * steps, f = t - Math.floor(t); h = ((Math.floor(t) + smooth((f - 0.9) / 0.1)) / steps - 0.5) * 2; }
    let k = 1 - smooth(Math.max(Math.abs(x) - HX, Math.abs(z) - HZ) / 6);       // fades into the real hills past the edge
    for (const f of near(x, z)) { const dx = x - f.x, dz = z - f.z, d2 = dx * dx + dz * dz; if (d2 < (f.r + 6) ** 2) k *= smooth((Math.sqrt(d2) - f.r) / 6); }
    return h * amp * k;
  };
}

// ---------------------------------------------------------------- the painted ground, one window of the world at a time
// spec: { half, theme, seed, roads:[{pts,w,kind}], ponds:[{x,z,r,seed}], bays:[{x,z,r}], plaza:{x,z,r}|null, camps:[[x,z]], twoRocks, rows:[{x,z,w,d,rot}],
//         patches:[{x,z,r,color,a}], rects:[{x,z,w,d,color}], bare:[{x,z,r}], river:{x0,x1}, lots }
// spec.water: { rivers: [{ pts: [[x, z, half width]] }], lakes: [{ x, z, r, seed }] } (js/water.js)
// The window is the world square [x0, x0 + w] x [z0, z0 + w], drawn into S x S pixels (row 0 = z0). Everything is
// drawn in metres through the canvas transform. o: { flecks, relief (sample spacing scale: 1 = today, 0 = none) }.
// Lakes and rivers as outlines `off` metres outside the waterline, for the canvas: one path for all that touch the window.
const WATER_BOX = new WeakMap();
function waterBox(b) {
  let v = WATER_BOX.get(b);
  if (!v) { v = [1e9, 1e9, -1e9, -1e9]; for (const [x, z, h] of b.pts || [[b.x, b.z, b.r * 1.25]]) { v[0] = Math.min(v[0], x - h); v[1] = Math.min(v[1], z - h); v[2] = Math.max(v[2], x + h); v[3] = Math.max(v[3], z + h); } WATER_BOX.set(b, v); }
  return v;
}
function waterPaths(g, spec, off, x0, z0, x1, z1) {
  const w = spec.water; if (!w) return false;
  let any = false;
  for (const b of [...w.rivers, ...w.lakes]) {
    const q = waterBox(b); if (q[2] + off < x0 || q[0] - off > x1 || q[3] + off < z0 || q[1] - off > z1) continue;
    if (!b.pts) { g.beginPath(); for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, R = Math.max(0.1, lakeRadius(b, a) + off); g.lineTo(b.x + Math.cos(a) * R, b.z + Math.sin(a) * R); } g.closePath(); g.fill(); any = true; continue; }
    // only the reach of the river the window sees
    const P = b.pts, n = P.length, near = p => p[0] > x0 - 24 && p[0] < x1 + 24 && p[1] > z0 - 24 && p[1] < z1 + 24;
    for (let i = 0; i < n; i++) {
      if (!near(P[i])) continue;
      let j = i; while (j + 1 < n && near(P[j + 1])) j++;
      const lo = Math.max(0, i - 1), hi = Math.min(n - 1, j + 1), L = [], R = [];
      for (let k = lo; k <= hi; k++) { const a = P[Math.max(0, k - 1)], c = P[Math.min(n - 1, k + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, h = Math.max(0.1, P[k][2] + off), nx = -(c[1] - a[1]) / l * h, nz = (c[0] - a[0]) / l * h; L.push([P[k][0] + nx, P[k][1] + nz]); R.push([P[k][0] - nx, P[k][1] - nz]); }
      g.beginPath(); for (const p of L) g.lineTo(p[0], p[1]); for (const p of R.reverse()) g.lineTo(p[0], p[1]); g.closePath(); g.fill(); any = true; i = j;
    }
  }
  return any;
}
const ROAD_BOX = new WeakMap();
function roadBox(rd) { let b = ROAD_BOX.get(rd); if (!b) { b = [1e9, 1e9, -1e9, -1e9]; for (const [x, z] of rd.pts) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } ROAD_BOX.set(rd, b); } return b; }
export function paintWindow(spec, x0, z0, w, S, o = {}) {
  const T = spec.theme, [HX, HZ] = halfXZ(spec), [EX, EZ] = extXZ(spec), seed = spec.seed || 1, c = canvas(S, S), g = c.getContext('2d');
  const x1 = x0 + w, z1 = z0 + w, k = S / w, px = 1 / k;               // metres per pixel of this canvas
  const ppm = (spec.size || 2048) / (2 * REF_EXT), pm = 1 / ppm;        // today's pixels per metre: px-sized strokes keep their size in metres
  const touches = (x, z, rad) => x + rad >= x0 && x - rad <= x1 && z + rad >= z0 && z - rad <= z1;
  g.setTransform(k, 0, 0, k, -x0 * k, -z0 * k);
  const blob = (x, z, rad, color, a) => { if (!touches(x, z, rad)) return; const gr = g.createRadialGradient(x, z, 0, x, z, rad); gr.addColorStop(0, rgba(color, a)); gr.addColorStop(0.6, rgba(color, a * 0.6)); gr.addColorStop(1, rgba(color, 0)); g.fillStyle = gr; g.fillRect(x - rad, z - rad, rad * 2, rad * 2); };
  const cells = (layer, n, maxR, fn) => eachCell(layer, seed, n / REF_AREA, 16, x0, z0, x1, z1, maxR, fn);
  g.fillStyle = T.ground[0]; g.fillRect(x0 - px, z0 - px, w + 2 * px, w + 2 * px);
  // big soft patches, then smaller ones
  cells(1, 170, 24, (x, z, r) => blob(x, z, 8 + r() * 16, T.ground[1], 0.22 + r() * 0.3));
  cells(2, 150, 18, (x, z, r) => blob(x, z, 6 + r() * 12, T.ground[2], 0.2 + r() * 0.3));
  cells(3, 520, 5, (x, z, r) => blob(x, z, 1.2 + r() * 3.5, r() < 0.5 ? T.ground[1] : T.ground[2], 0.16 + r() * 0.24));
  // crop rows (farm): striped fields
  for (const f of spec.rows || []) {
    if (!touches(f.x, f.z, Math.hypot(f.w, f.d) / 2)) continue;
    g.save(); g.translate(f.x, f.z); g.rotate(f.rot);
    const n = Math.floor(f.d / 0.9);
    g.fillStyle = rgba(T.rows[1], 0.85); g.fillRect(-f.w / 2, -f.d / 2, f.w, f.d);
    for (let i = 0; i < n; i++) { g.fillStyle = rgba(i % 2 ? T.rows[0] : f.alt || T.rows[0], 0.9); g.fillRect(-f.w / 2 + 0.3, -f.d / 2 + (i + 0.2) * f.d / n, f.w - 0.6, f.d / n * 0.6); }
    g.restore();
  }
  (T.mottle || []).forEach(([color, n, r0, r1, a], i) => cells(10 + i, n, r1, (x, z, r) => blob(x, z, r0 + r() * (r1 - r0), color, a * (0.6 + r() * 0.6))));
  // the lie of the land (makeRelief): hollows a little darker and cooler, crests lighter, risers banked
  const rs = o.relief ?? 1;
  if (rs && spec.relief !== null && !spec.simple) {
    const rel = makeRelief(spec), RS = Math.round(w / (2 * REF_EXT / 320 * rs)), st = w / RS, A = RS + 2, steps = spec.relief?.steps || 0;
    const oc = canvas(A, A), og = oc.getContext('2d'), img = og.createImageData(A, A);
    // sample i sits at x0 + (i - 0.5) * st: one sample of apron each side, so neighbouring tiles blend the same values
    for (let j = 0; j < A; j++) for (let i = 0; i < A; i++) {
      const h = rel(x0 + (i - 0.5) * st, z0 + (j - 0.5) * st), q = (j * A + i) * 4;
      const v = h > 0 ? 255 : 0, a = Math.min(1, Math.abs(h)) * (h > 0 ? 0.13 : 0.2);
      img.data[q] = v; img.data[q + 1] = v; img.data[q + 2] = h > 0 ? v : 24; img.data[q + 3] = a * 255;
    }
    og.putImageData(img, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(oc, x0 - st, z0 - st, A * st, A * st);
    // terraces: every step edge is a banked riser, drawn as a dark line with a pale stone lip above it
    if (steps) {
      const cs = 1.25, segs = [], raw = (x, z) => (rel(x, z) / (spec.relief.amp ?? 1) * 0.5 + 0.5) * steps;          // which terrace you are on
      const i0 = Math.max(Math.floor((x0 - 1.5) / cs), Math.floor(-(HX + 8) / cs)), i1 = Math.min(Math.ceil((x1 + 1.5) / cs), Math.ceil((HX + 8) / cs));
      const j0 = Math.max(Math.floor((z0 - 1.5) / cs), Math.floor(-(HZ + 8) / cs)), j1 = Math.min(Math.ceil((z1 + 1.5) / cs), Math.ceil((HZ + 8) / cs));
      if (i1 > i0 && j1 > j0) {
        const nx = i1 - i0 + 1, hv = new Float32Array(nx * (j1 - j0 + 1));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) hv[(j - j0) * nx + i - i0] = raw(i * cs, j * cs);
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
          const q = (j - j0) * nx + i - i0, a = hv[q], b = hv[q + 1], cc = hv[q + nx + 1], d = hv[q + nx];
          for (let L = Math.ceil(Math.min(a, b, cc, d) + 0.02); L < Math.max(a, b, cc, d); L++) {
            const lv = L - 0.02, pts = [], X = i * cs, Z = j * cs, cut = (p, q2, ax, az, bx, bz) => { if ((p < lv) !== (q2 < lv)) { const t = (lv - p) / (q2 - p); pts.push([ax + (bx - ax) * t, az + (bz - az) * t]); } };
            cut(a, b, X, Z, X + cs, Z); cut(b, cc, X + cs, Z, X + cs, Z + cs); cut(cc, d, X + cs, Z + cs, X, Z + cs); cut(d, a, X, Z + cs, X, Z);
            if (pts.length >= 2) segs.push(pts[0], pts[1]);
          }
        }
        g.lineCap = 'round';
        for (const [lw, col, al, off] of [[0.95, '#2c261e', 0.2, 0.25], [0.42, '#2c261e', 0.5, 0.12], [0.3, '#efe4c8', 0.5, -0.22]]) {
          g.strokeStyle = rgba(col, al); g.lineWidth = lw; g.beginPath();
          for (let q = 0; q < segs.length; q += 2) { g.moveTo(segs[q][0] + off, segs[q][1] + off); g.lineTo(segs[q + 1][0] + off, segs[q + 1][1] + off); }
          g.stroke();
        }
      }
    }
  }
  // wind-blown snow: long pale streaks and blue hollows, all leaning the way the wind goes
  if (T.snow) {
    g.lineCap = 'round';
    cells(20, 420, 9, (x, z, r) => {
      const l = 2.5 + r() * 5.5, a = 0.5 + (r() - 0.5) * 0.7, lite = r() < 0.6, c1 = rgba(lite ? '#ffffff' : '#a8bcd4', lite ? 0.12 + r() * 0.16 : 0.08 + r() * 0.12), lw = 0.3 + r() * 0.9, j1 = (r() - 0.5) * 2, j2 = (r() - 0.5) * 2;
      if (!touches(x, z, l + 2)) return;
      g.strokeStyle = c1; g.lineWidth = lw;
      g.beginPath(); g.moveTo(x, z); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + j1, z + Math.sin(a) * l * 0.5 + j2, x + Math.cos(a) * l, z + Math.sin(a) * l); g.stroke();
    });
  }
  for (const p of spec.patches || []) blob(p.x, p.z, p.r, p.color, p.a);
  for (const q of spec.rects || []) { if (!touches(q.x, q.z, Math.hypot(q.w, q.d) / 2)) continue; g.save(); g.translate(q.x, q.z); g.rotate(q.rot || 0); g.fillStyle = rgba(q.color, q.a ?? 1); g.fillRect(-q.w / 2, -q.d / 2, q.w, q.d); g.restore(); }
  // cracks (salt flats, ice)
  if (T.cracks) {
    g.strokeStyle = rgba(T.cracks, 0.55); g.lineWidth = 0.09; g.lineCap = 'round';
    cells(21, 260, 24, (x, z, r) => { let a = r() * 6.28; g.beginPath(); g.moveTo(x, z); for (let q = 0; q < 5; q++) { a += (r() - 0.5) * 1.6; x += Math.cos(a) * (1.5 + r() * 3); z += Math.sin(a) * (1.5 + r() * 3); g.lineTo(x, z); } g.stroke(); });
  }
  // shores: ponds and bays get a band of shore colour and a dark bed
  for (const p of [...(spec.ponds || []), ...(spec.bays || [])]) { blob(p.x, p.z, p.r * 1.55, T.shore, 0.9); blob(p.x, p.z, p.r * 1.05, T.water[1], 0.85); }
  if (spec.water) {
    for (const [off, a] of [[3.4, 0.22], [2.7, 0.3], [2, 0.4], [1.3, 0.5], [0.6, 0.6]]) { g.fillStyle = rgba(T.shore, a); waterPaths(g, spec, off, x0, z0, x1, z1); }
    for (const [off, a] of [[0.1, 0.4], [-0.7, 0.5], [-1.5, 0.7]]) { g.fillStyle = rgba(T.water[1], a); waterPaths(g, spec, off, x0, z0, x1, z1); }
  }
  for (const q of spec.waters || []) { if (!touches(q.x, q.z, Math.hypot(q.hw, q.hd) + 6)) continue; g.save(); g.translate(q.x, q.z); g.rotate(-(q.rot || 0)); g.fillStyle = rgba(T.shore, 0.8); g.fillRect(-q.hw - 3, -q.hd - 3, q.hw * 2 + 6, q.hd * 2 + 6); g.fillStyle = rgba(T.water[1], 0.9); g.fillRect(-q.hw, -q.hd, q.hw * 2, q.hd * 2); g.restore(); }
  if (spec.sea) {                                // beach all round an island
    shoreBand(spec, x0, z0, x1, z1, (x, z, ox, oz, off) => { blob(x + ox * (off - 3), z + oz * (off - 3), 7.5, T.shore, 0.5); blob(x + ox * (off + 12), z + oz * (off + 12), 13, T.water[1], 0.8); });
    g.strokeStyle = rgba(T.water[1], 0.95); g.lineWidth = PAD * 2 - 44; g.strokeRect(-EX, -EZ, EX * 2, EZ * 2);
  }
  // camps: trampled ground
  for (const [x, z] of spec.camps || []) blob(x, z, 3.4, T.path, 0.34);
  // roads
  g.lineCap = 'round'; g.lineJoin = 'round';
  const roads = (spec.roads || []).filter(rd => { const b = roadBox(rd), m = rd.w + 3; return b[2] + m >= x0 && b[0] - m <= x1 && b[3] + m >= z0 && b[1] - m <= z1; });
  const stroke = (pts, lw, color, a) => { g.strokeStyle = rgba(color, a); g.lineWidth = lw; g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.stroke(); };
  for (const rd of roads) { stroke(rd.pts, rd.w + 2.4, T.pathEdge, 0.22); stroke(rd.pts, rd.w + 1.0, T.pathEdge, 0.4); }
  for (const rd of roads) stroke(rd.pts, rd.w, T.path, 0.92);
  for (const rd of roads) {
    stroke(rd.pts, rd.w * 0.45, '#ffffff', 0.07);
    const ri = (spec.roads || []).indexOf(rd);
    rd.pts.forEach(([x, z], pi) => { if (!touches(x, z, rd.w)) return; const r = cellRng(seed, 30 + ri, pi, 0); for (let q = 0; q < 5; q++) { const a = r() * 6.28, d = r() * rd.w * 0.62; g.fillStyle = rgba(r() < 0.5 ? '#ffffff' : '#000000', 0.08 + r() * 0.1); g.beginPath(); g.arc(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.08 + r() * 0.14, 0, 6.3); g.fill(); } });
    // wheel ruts
    if (rd.kind === 'road' || rd.kind === 'pass') for (const side of [-1, 1]) { g.strokeStyle = rgba(T.rut || '#5a4428', 0.13); g.lineWidth = 0.3; g.beginPath(); rd.pts.forEach(([x, z], i) => { const n = rd.pts[Math.min(rd.pts.length - 1, i + 1)], p = rd.pts[Math.max(0, i - 1)], dx = n[0] - p[0], dz = n[1] - p[1], l = Math.hypot(dx, dz) || 1; const X = x - dz / l * side * rd.w * 0.22, Y = z + dx / l * side * rd.w * 0.22; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); }
  }
  if (spec.plaza) { blob(spec.plaza.x, spec.plaza.z, spec.plaza.r * 1.5, T.pathEdge, 0.5); blob(spec.plaza.x, spec.plaza.z, spec.plaza.r * 1.28, T.path, 0.95); }
  // the Two Rocks: the clearing, the path worn ten thousand years deep, Other Rock's dent
  if (spec.twoRocks) {
    const t = spec.twoRocks, [cx, cz] = t.center;
    blob(cx, cz, t.radius * 1.15, T.ground[1], 0.55);
    if (touches(cx, cz, t.radius * 1.2)) { stroke([t.rock, t.otherRock], 5.4, T.pathEdge, 0.45); stroke([t.rock, t.otherRock], 3.4, '#b89c72', 0.96); stroke([t.rock, t.otherRock], 1.7, '#96794f', 0.75); stroke([t.rock, t.otherRock], 0.5, '#7a6040', 0.5); }
    blob(t.rock[0], t.rock[1], 5, '#b89c72', 0.75); blob(t.otherRock[0], t.otherRock[1], 5, '#b89c72', 0.75); blob(t.otherRock[0], t.otherRock[1], 2.9, '#6a5236', 0.95);
  }
  // parking-lot lines (lots, megastore)
  if (T.lot) {
    g.strokeStyle = 'rgba(235,235,225,0.55)'; g.lineWidth = 0.16;
    for (const lot of spec.lots || []) { if (!touches(lot.x, lot.z, lot.n * 1.5 + 3)) continue; g.save(); g.translate(lot.x, lot.z); g.rotate(lot.rot); for (let i = -lot.n / 2; i <= lot.n / 2; i++) { g.beginPath(); g.moveTo(i * 2.6, -2.6); g.lineTo(i * 2.6, 2.6); g.stroke(); } g.beginPath(); g.moveTo(-lot.n * 1.3, 0); g.lineTo(lot.n * 1.3, 0); g.stroke(); g.restore(); }
  }
  // flecks: thousands of tiny strokes give the hand-painted grain (today's count per m², today's size in metres)
  if (o.flecks !== false) {
    const n = (spec.size || 2048) >= 1536 ? 26000 : 9000;
    cells(40, n, 1, (x, z, r) => {
      const l = (1.5 + r() * 4) * pm, light = r() < 0.5;
      g.strokeStyle = rgba(T.fleck[light ? 0 : 1], 0.1 + r() * 0.22); g.lineWidth = (1 + r() * 1.2) * pm; g.beginPath(); g.moveTo(x, z); g.lineTo(x + (r() - 0.5) * l, z - l); g.stroke();
    });
  }
  return c;
}
// the sea's beach: points every 1.6 m along the four sides of an island (on a global lattice, so tiles agree)
function shoreBand(spec, x0, z0, x1, z1, fn) {
  const [HX0, HZ0] = halfXZ(spec), [EX, EZ] = extXZ(spec), HX = HX0 + 0.5, HZ = HZ0 + 0.5, seed = spec.seed || 1;
  for (let side = 0; side < 4; side++) {
    const along = side < 2, E = along ? EX : EZ, lim = along ? HX : HZ;
    for (let ti = Math.ceil(-E / 1.6); ti * 1.6 <= E; ti++) {
      const t = ti * 1.6, px = along ? t : (side === 2 ? -HX : HX), pz = along ? (side ? HZ : -HZ) : t;
      if (Math.abs(t) > lim + 6 || px + 40 < x0 || px - 40 > x1 || pz + 40 < z0 || pz - 40 > z1) continue;
      const off = 2 - shoreWobble(px, pz, seed), ox = along ? 0 : Math.sign(px), oz = along ? Math.sign(pz) : 0;       // where the water line sits past the edge
      fn(px, pz, ox, oz, off);
    }
  }
}
// The splat map of a window (scenery-detail.js groundMaterial and nearLayer read it): R = worn to dirt / sand / bare
// (roads, the plaza, camps, crop soil, shores), G = wet (the bed of ponds, bays, the sea, the river). Soft ramps: the
// shader cuts the edge.
export function splatWindow(spec, x0, z0, w, S) {
  const T = spec.theme, [EX, EZ] = extXZ(spec), sc = canvas(S, S), s2 = sc.getContext('2d'), k = S / w;
  const x1 = x0 + w, z1 = z0 + w, touches = (x, z, rad) => x + rad >= x0 && x - rad <= x1 && z + rad >= z0 && z - rad <= z1;
  const sp = (2 * REF_EXT) / 1024;           // a pixel of today's splat, in metres (the minimum stroke width)
  s2.fillStyle = '#000'; s2.fillRect(0, 0, S, S);
  s2.setTransform(k, 0, 0, k, -x0 * k, -z0 * k);
  s2.globalCompositeOperation = 'lighter'; s2.lineCap = 'round'; s2.lineJoin = 'round';
  const RED = '255,0,0', GRN = '0,255,0';
  const sblob = (x, z, rad, ch, a) => { if (!touches(x, z, rad)) return; const gr = s2.createRadialGradient(x, z, 0, x, z, rad); gr.addColorStop(0, `rgba(${ch},${a})`); gr.addColorStop(0.55, `rgba(${ch},${a * 0.62})`); gr.addColorStop(1, `rgba(${ch},0)`); s2.fillStyle = gr; s2.fillRect(x - rad, z - rad, rad * 2, rad * 2); };
  const sline = (pts, w2, ch = RED) => { for (let q = 0; q < 5; q++) { s2.strokeStyle = `rgba(${ch},0.2)`; s2.lineWidth = Math.max(0.5 * sp, w2 + 1.2 - q * 0.6); s2.beginPath(); pts.forEach(([x, z], i) => i ? s2.lineTo(x, z) : s2.moveTo(x, z)); s2.stroke(); } };
  const sdisc = (x, z, rad, ch = RED) => { if (!touches(x, z, rad + 1)) return; for (let q = 0; q < 5; q++) { s2.fillStyle = `rgba(${ch},0.2)`; s2.beginPath(); s2.arc(x, z, Math.max(0.5 * sp, rad + 0.6 - q * 0.3), 0, 6.3); s2.fill(); } };
  const srect = (q, ch = RED, a = 1) => { if (!touches(q.x, q.z, Math.hypot(q.w, q.d) / 2 + 1)) return; s2.save(); s2.translate(q.x, q.z); s2.rotate(q.rot || 0); for (let i = 0; i < 5; i++) { const e = 0.6 - i * 0.3; s2.fillStyle = `rgba(${ch},${a * 0.2})`; s2.fillRect(-(q.w + e * 2) / 2, -(q.d + e * 2) / 2, q.w + e * 2, q.d + e * 2); } s2.restore(); };
  for (const rd of spec.roads || []) { const b = roadBox(rd); if (b[2] + rd.w + 2 >= x0 && b[0] - rd.w - 2 <= x1 && b[3] + rd.w + 2 >= z0 && b[1] - rd.w - 2 <= z1) sline(rd.pts, rd.w - 0.2); }
  if (spec.plaza) sdisc(spec.plaza.x, spec.plaza.z, spec.plaza.r * 1.2);
  for (const [x, z] of spec.camps || []) sblob(x, z, 3.3, RED, 0.8);
  for (const p of spec.patches || []) { if (p.color === T.path) sblob(p.x, p.z, p.r, RED, Math.min(1, p.a * 1.3)); else if (p.color === T.shore) sblob(p.x, p.z, p.r, RED, 0.9); else if (p.color === T.water[1]) sblob(p.x, p.z, p.r, GRN, 1); }
  for (const q of spec.rects || []) srect(q);
  for (const q of spec.rows || []) srect(q, RED, 0.85);
  for (const q of spec.bare || []) sdisc(q.x, q.z, q.r - 0.4);
  if (spec.twoRocks) { const t = spec.twoRocks; sline([t.rock, t.otherRock], 3.2); sdisc(t.rock[0], t.rock[1], 3.6); sdisc(t.otherRock[0], t.otherRock[1], 3.6); }
  for (const p of [...(spec.ponds || []), ...(spec.bays || [])]) { sblob(p.x, p.z, p.r * 1.62, RED, 1); sblob(p.x, p.z, p.r * 1.25, GRN, 1); }
  if (spec.water) for (let q = 0; q < 5; q++) { s2.fillStyle = `rgba(${RED},0.2)`; waterPaths(s2, spec, 2.9 - q * 0.5, x0, z0, x1, z1); s2.fillStyle = `rgba(${GRN},0.2)`; waterPaths(s2, spec, 1.1 - q * 0.4, x0, z0, x1, z1); }
  if (spec.river) { const xm = (spec.river.x0 + spec.river.x1) / 2, wd = spec.river.x1 - spec.river.x0; srect({ x: xm, z: 0, w: wd + 5, d: EZ * 2 }); srect({ x: xm, z: 0, w: wd + 1, d: EZ * 2 }, GRN); }
  for (const q of spec.waters || []) { srect({ x: q.x, z: q.z, w: q.hw * 2 + 5, d: q.hd * 2 + 5, rot: -(q.rot || 0) }); srect({ x: q.x, z: q.z, w: q.hw * 2 + 1, d: q.hd * 2 + 1, rot: -(q.rot || 0) }, GRN); }
  if (spec.sea) shoreBand(spec, x0, z0, x1, z1, (x, z, ox, oz, off) => { sblob(x + ox * (off - 3), z + oz * (off - 3), 7.5, RED, 0.5); sblob(x + ox * (off + 12), z + oz * (off + 12), 13, GRN, 0.8); sblob(x + ox * (off + 8), z + oz * (off + 8), 12, RED, 0.6); });
  return sc;
}
// where nothing grows: roads, paving, crop rows, water, trampled camps. One byte a pixel, row 0 = z0.
export function bareWindow(spec, x0, z0, w, S) {
  const mc = canvas(S, S), mg = mc.getContext('2d', { willReadFrequently: true }), k = S / w;
  const x1 = x0 + w, z1 = z0 + w, touches = (x, z, rad) => x + rad >= x0 && x - rad <= x1 && z + rad >= z0 && z - rad <= z1;
  mg.fillStyle = '#000'; mg.fillRect(0, 0, S, S); mg.setTransform(k, 0, 0, k, -x0 * k, -z0 * k);
  mg.fillStyle = '#fff'; mg.strokeStyle = '#fff'; mg.lineCap = 'round'; mg.lineJoin = 'round';
  const mdisc = (x, z, rad) => { if (!touches(x, z, rad)) return; mg.beginPath(); mg.arc(x, z, rad, 0, 6.3); mg.fill(); };
  for (const rd of spec.roads || []) { const b = roadBox(rd); if (!(b[2] + rd.w >= x0 && b[0] - rd.w <= x1 && b[3] + rd.w >= z0 && b[1] - rd.w <= z1)) continue; mg.lineWidth = rd.w + 0.9; mg.beginPath(); rd.pts.forEach(([x, z], i) => i ? mg.lineTo(x, z) : mg.moveTo(x, z)); mg.stroke(); }
  if (spec.plaza) mdisc(spec.plaza.x, spec.plaza.z, spec.plaza.r + 0.9);
  for (const q of [...(spec.rects || []), ...(spec.rows || [])]) { if (!touches(q.x, q.z, Math.hypot(q.w, q.d) / 2)) continue; mg.save(); mg.translate(q.x, q.z); mg.rotate(q.rot || 0); mg.fillRect(-q.w / 2, -q.d / 2, q.w, q.d); mg.restore(); }
  for (const q of spec.bare || []) mdisc(q.x, q.z, q.r);
  for (const q of [...(spec.ponds || []), ...(spec.bays || [])]) mdisc(q.x, q.z, q.r * 1.2);
  waterPaths(mg, spec, 0.7, x0, z0, x1, z1);
  for (const [x, z] of spec.camps || []) mdisc(x, z, 1.5);
  for (const q of spec.waters || []) { mg.save(); mg.translate(q.x, q.z); mg.rotate(-(q.rot || 0)); mg.fillRect(-q.hw - 1, -q.hd - 1, q.hw * 2 + 2, q.hd * 2 + 2); mg.restore(); }
  if (spec.twoRocks) { mg.lineWidth = 3.6; mg.beginPath(); mg.moveTo(spec.twoRocks.rock[0], spec.twoRocks.rock[1]); mg.lineTo(spec.twoRocks.otherRock[0], spec.twoRocks.otherRock[1]); mg.stroke(); mdisc(spec.twoRocks.rock[0], spec.twoRocks.rock[1], 3.4); mdisc(spec.twoRocks.otherRock[0], spec.twoRocks.otherRock[1], 3.4); }
  const d = mg.getImageData(0, 0, S, S).data, out = new Uint8Array(S * S);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4];
  return out;
}
// What a tile needs painted. lod: the paint's level (0 full, 1 a quarter); masks: also the colour sample (the grass
// takes the colour of the ground it grows on) and the bare mask, both at a fixed size whatever the lod, so the
// scatter is the same however the tile was painted.
export function tileImages(spec, tx, tz, lod, masks = true) {
  const R = tileRes(spec, lod), x0 = tx * CHUNK, z0 = tz * CHUNK;
  const out = { paint: paintWindow(spec, x0, z0, CHUNK, R.paint, { flecks: !lod, relief: lod ? 2 : 1 }), splat: splatWindow(spec, x0, z0, CHUNK, R.splat) };
  if (masks) {
    const CP = MASK_PX.color, cc = canvas(CP, CP), cg = cc.getContext('2d', { willReadFrequently: true });
    cg.drawImage(lod ? out.paint : paintWindow(spec, x0, z0, CHUNK, tileRes(spec, 1).paint, { flecks: false, relief: 2 }), 0, 0, CP, CP);
    out.color = new Uint8Array(cg.getImageData(0, 0, CP, CP).data.buffer);
    out.bare = bareWindow(spec, x0, z0, CHUNK, MASK_PX.bare);
  }
  return out;
}
// samplers over a tile's masks (x, z in world metres, anywhere inside the tile)
export function maskSamplers(tx, tz, color, bare) {
  const x0 = tx * CHUNK, z0 = tz * CHUNK, CP = MASK_PX.color, BP = MASK_PX.bare;
  const colorAt = (x, z, out) => { const px = Math.max(0, Math.min(CP - 1, Math.floor((x - x0) / CHUNK * CP))), py = Math.max(0, Math.min(CP - 1, Math.floor((z - z0) / CHUNK * CP))), i = (py * CP + px) * 4; return out.setRGB(color[i] / 255, color[i + 1] / 255, color[i + 2] / 255, THREE.SRGBColorSpace); };
  const bareAt = (x, z) => { const px = Math.floor((x - x0) / CHUNK * BP), py = Math.floor((z - z0) / CHUNK * BP); return px < 0 || py < 0 || px >= BP || py >= BP ? false : bare[py * BP + px] > 100; };
  return { colorAt, bareAt };
}

// ---------------------------------------------------------------- terrain
// height(x, z): 0 where you play; ponds and bays dip below the water level; the border rises or falls away.
// Exact and cheap anywhere in the zone, whichever tiles are built: entities, the scatter and the server-side tools
// can all sample it (env.heightAt).
export const WATER_Y = -0.3;
export const shoreWobble = (x, z, seed) => (fbm(x * 0.05, z * 0.05, seed + 77, 3) - 0.5) * 12;
export function makeHeight(spec) {
  const [HX0, HZ0] = halfXZ(spec), HX = HX0 + 0.5, HZ = HZ0 + 0.5, kind = spec.border, seed = spec.seed || 1;
  // roads that leave the map cut a pass through the border: their segments that reach the edge
  const gaps = [];
  for (const rd of spec.roads || []) for (let i = 0; i + 1 < rd.pts.length; i++) {
    const a = rd.pts[i], b = rd.pts[i + 1], out = p => Math.abs(p[0]) > HX - 12 || Math.abs(p[1]) > HZ - 12;
    if (rd.pts.length === 2 || out(a) || out(b)) gaps.push([a, b, 2.6]);
  }
  for (const rv of spec.water?.rivers || []) for (let i = 0; i + 1 < rv.pts.length; i++) { const a = rv.pts[i], b = rv.pts[i + 1]; if (Math.abs(a[0]) > HX - 12 || Math.abs(a[1]) > HZ - 12) gaps.push([a, b, a[2] + 3]); }      // and so do rivers
  const wetness = spec.water ? waterField(spec.water) : null;
  const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  const ponds = discGrid(spec.ponds || [], 16, p => p.r * 1.6), bays = discGrid(spec.bays || []);
  const knolls = discGrid(spec.knolls || [], 8), waters = spec.waters || [];
  return (x, z) => {
    let h = 0;
    let e = Math.hypot(Math.max(Math.abs(x) - HX, 0), Math.max(Math.abs(z) - HZ, 0));
    if (kind === 'sea' && e > 0) e = Math.max(0.01, e + shoreWobble(x, z, seed) - 2);
    if (e > 0) {
      const n = fbm(x * 0.035, z * 0.035, seed, 4), n2 = fbm(x * 0.11, z * 0.11, seed + 5, 3);
      if (kind === 'sea') h = -smooth(e / 7) * 1.5 - smooth((e - 4) / 16) * 1.5;
      else if (kind === 'cliff') { const t = smooth(e / 5) * (3.2 + n * 2.6) + smooth((e - 9) / 9) * (5 + n * 5) + smooth((e - 22) / 12) * 6; h = t * 0.7 + Math.round(t / 2.4) * 2.4 * 0.3 + n2 * 0.8 * smooth(e / 4); }
      else if (kind === 'ice') { const t = smooth(e / 6) * (2.4 + n * 3.4) + smooth((e - 10) / 12) * (4 + n2 * 7); h = t + Math.abs(n2 - 0.5) * 2.2 * smooth(e / 5); }
      else if (kind === 'void') h = -smooth((e - 3) / 10) * 9;
      else if (kind === 'hills') h = smooth(e / 22) * (1.5 + n * 5.5) + n2 * 0.6 * smooth(e / 8);
      else h = smooth(e / 16) * (1.2 + n * 4.2) + n2 * 0.7 * smooth(e / 6);                       // forest
      if (h > 0) for (const [a, b, w] of gaps) h *= smooth((segDist(x, z, a, b) - w) / 9);
    }
    for (const p of ponds(x, z)) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx), R = p.r * (1 + 0.16 * Math.sin(a * 3 + p.seed) + 0.09 * Math.sin(a * 5 + p.seed * 2.3));
      if (d < R * 1.25) h = Math.min(h, -1.0 * smooth(1.25 - d / R) * 1.15);
    }
    for (const p of bays(x, z)) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r) h = Math.min(h, -1.7 * smooth((1 - d / p.r) * 2.2)); }
    if (spec.river) { const d = Math.min(x - spec.river.x0, spec.river.x1 - x); if (d > -3) h = Math.min(h, -1.5 * smooth((d + 3) / 5)); }
    for (const w of waters) { const dx = x - w.x, dz = z - w.z, c = Math.cos(w.rot || 0), sn = Math.sin(w.rot || 0), lx = c * dx - sn * dz, lz = sn * dx + c * dz, d = Math.min(w.hw - Math.abs(lx), w.hd - Math.abs(lz)); if (d > -3) h = Math.min(h, -1.5 * smooth((d + 3) / 5)); }
    if (wetness) { const d = wetness(x, z); if (d > -1) h = Math.min(h, -1.6 * smooth((d + 1) / 4.4)); }      // the waterline sits at d = 0.2
    // knolls: real bumps under things nobody can stand on (boulders, standing stones)
    if (h >= 0) for (const k of knolls(x, z)) { const dx = x - k.x, dz = z - k.z; if (dx * dx + dz * dz < k.r * k.r) { const d = Math.sqrt(dx * dx + dz * dz); const t = smooth(1 - d / k.r); h += k.h * t * t; } }
    return h;
  };
}

// The mesh of one tile as plain arrays (built here or in the worker, scenery-worker.js). Vertices sit on a world
// lattice (tile edges at multiples of CHUNK), heights come with a one-cell apron so the normals are central
// differences that match on both sides of a seam, and a skirt hangs from every edge to hide the step where a
// full-detail tile meets a far (lod 1) one.
const SKIRT = 3;
export function tileGeometry(spec, heightAt, rel, tx, tz, lod) {
  const N = tileRes(spec, lod).cells, V = N + 1, A = V + 2, step = CHUNK / N, x0 = tx * CHUNK, z0 = tz * CHUNK, [HX, HZ] = halfXZ(spec);
  const hs = new Float32Array(A * A);
  for (let j = 0; j < A; j++) for (let i = 0; i < A; i++) hs[j * A + i] = heightAt(x0 + (i - 1) * step, z0 + (j - 1) * step);
  const NV = V * V + 4 * V, pos = new Float32Array(NV * 3), nor = new Float32Array(NV * 3), uv = new Float32Array(NV * 2);
  const lean = spec.relief !== null && !spec.simple && rel, k0 = (spec.relief?.lean ?? 1) * 0.55, d = 0.8;
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const x = x0 + i * step, z = z0 + j * step, q = j * V + i, a = (j + 1) * A + i + 1, h = hs[a];
    let nx = (hs[a - 1] - hs[a + 1]) / (2 * step), ny = 1, nz = (hs[a - A] - hs[a + A]) / (2 * step);
    if (lean && Math.abs(x) <= HX + 8 && Math.abs(z) <= HZ + 8) {                   // lean the normals with the painted relief
      nx -= (rel(x + d, z) - rel(x - d, z)) / (2 * d) * k0; nz -= (rel(x, z + d) - rel(x, z - d)) / (2 * d) * k0;
    }
    const l = Math.hypot(nx, ny, nz);
    pos[q * 3] = x; pos[q * 3 + 1] = h; pos[q * 3 + 2] = z; nor[q * 3] = nx / l; nor[q * 3 + 1] = ny / l; nor[q * 3 + 2] = nz / l;
    uv[q * 2] = i / N; uv[q * 2 + 1] = 1 - j / N;
  }
  // skirts: the four edges again, SKIRT metres lower
  let s = V * V;
  for (const e of edgeIndices(V)) for (const q of e) { pos[s * 3] = pos[q * 3]; pos[s * 3 + 1] = pos[q * 3 + 1] - SKIRT; pos[s * 3 + 2] = pos[q * 3 + 2]; nor.copyWithin(s * 3, q * 3, q * 3 + 3); uv.copyWithin(s * 2, q * 2, q * 2 + 2); s++; }
  // water: every cell that dips under the water level, as one flat sheet carrying its depth
  const wp = [], wd = [], wi = [], vmap = new Map();
  const H = (i, j) => hs[(j + 1) * A + i + 1];
  const wv = (i, j) => { const key = j * V + i; let v = vmap.get(key); if (v === undefined) { v = wp.length / 3; vmap.set(key, v); wp.push(x0 + i * step, WATER_Y, z0 + j * step); wd.push(Math.max(0, Math.min(1, (WATER_Y - H(i, j)) / 1.1))); } return v; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (Math.min(H(i, j), H(i + 1, j), H(i, j + 1), H(i + 1, j + 1)) > WATER_Y + 0.02) continue;
    const a = wv(i, j), b = wv(i + 1, j), c2 = wv(i, j + 1), dd = wv(i + 1, j + 1);
    wi.push(a, c2, b, b, c2, dd);
  }
  const water = wi.length ? { pos: new Float32Array(wp), depth: new Float32Array(wd), idx: new Uint32Array(wi) } : null;
  return { tx, tz, lod, N, pos, nor, uv, water };
}
function edgeIndices(V) {
  const top = [], bottom = [], left = [], right = [];
  for (let i = 0; i < V; i++) { top.push(i); bottom.push((V - 1) * V + i); left.push(i * V); right.push(i * V + V - 1); }
  return [top, bottom, left, right];
}
const gridIndex = new Map();
// the grid's triangles plus both faces of every skirt strip (shared by every tile of that size)
export function tileIndex(N) {
  if (gridIndex.has(N)) return gridIndex.get(N);
  const V = N + 1, idx = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * V + i, b = a + 1, c = a + V, d = c + 1; idx.push(a, c, b, b, c, d); }
  let s = V * V;
  for (const e of edgeIndices(V)) { for (let i = 0; i + 1 < V; i++) { const a = e[i], b = e[i + 1], c = s + i, d = s + i + 1; idx.push(a, c, b, b, c, d, a, b, c, b, d, c); } s += V; }
  const out = new Uint32Array(idx);
  gridIndex.set(N, out);
  return out;
}
// the terrain material of one tile: the painted map carries the colour; scenery-detail.js lays the grain over it and
// cuts the worn edges (round 3)
export function tileMaterial(spec, paint, splat) {
  const TH = spec.theme, G3 = TH.ground3 || {};
  if (spec.simple) return new THREE.MeshLambertMaterial({ map: paint });
  return groundMaterial({ paint, splat, surf: TH.surf || ['grass', 'soil'], pathColor: TH.path, rockColor: TH.rockColor || (TH.cliffColor ? TH.cliffColor[1] : '#8c8578'), res: spec.detail || 1024, ...G3 });
}
export function tileMeshes(data, material, waterMat) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(data.nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
  geo.setIndex(new THREE.BufferAttribute(tileIndex(data.N), 1));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.userData.groundMat = material.isMeshLambertMaterial ? null : material;
  mesh.receiveShadow = true; mesh.name = 'terrain';
  let water = null;
  if (data.water) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(data.water.pos, 3)); wg.setAttribute('aDepth', new THREE.BufferAttribute(data.water.depth, 1)); wg.setIndex(new THREE.BufferAttribute(data.water.idx, 1));
    wg.computeBoundingSphere();
    water = new THREE.Mesh(wg, waterMat); water.renderOrder = 2; water.name = 'water';
  }
  return { mesh, water };
}
// a texture from a painted window: an ImageBitmap from the worker (already flipped there) or a canvas from here
export function windowTexture(image, srgb = true) {
  const t = image instanceof (globalThis.ImageBitmap || class {}) ? new THREE.Texture(image) : new THREE.CanvasTexture(image);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = srgb ? 8 : 1; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.flipY = !(image instanceof (globalThis.ImageBitmap || class {}));
  t.needsUpdate = true;
  return t;
}

const waterMats = [];
// The camera is orthographic, so every point of the water is seen at the same angle: what makes it look like water is
// how each wave tilts. Four sliding layers of noise give the slope, and the slope gives the sky's reflection, the sun
// on the crests and the light on the bed.
export function waterMaterial(colors, frozen = false) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uShallow: { value: hex(colors[0]) }, uDeep: { value: hex(colors[1]) }, uFoam: { value: hex(colors[2]) }, uLight: { value: new THREE.Color(1, 1, 1) }, uSun: { value: new THREE.Color(1, 1, 1) }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uFrozen: { value: frozen ? 1 : 0 } },
    vertexShader: /* glsl */`attribute float aDepth; varying float vD; varying vec3 vW; void main(){ vD = aDepth; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      precision highp float; varying float vD; varying vec3 vW; uniform float uTime, uFrozen; uniform vec3 uShallow, uDeep, uFoam, uLight, uSun, uSunDir;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      // noise with its slope: x the value, yz the derivatives
      vec3 nd(vec2 p){
        vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
        float a = h(i), b = h(i + vec2(1, 0)), c = h(i + vec2(0, 1)), d = h(i + vec2(1, 1)), k = a - b - c + d;
        return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx));
      }
      float n(vec2 p){ return nd(p).x; }
      float fall(float a, float b, float x){ return 1.0 - smoothstep(a, b, x); }
      const mat2 R1 = mat2(0.8, 0.6, -0.6, 0.8), R2 = mat2(0.28, -0.96, 0.96, 0.28);
      void main(){
        vec2 p = vW.xz; float t = uTime * (1.0 - uFrozen);
        vec3 A = nd(p * 0.42 + vec2(t * 0.20, t * 0.12));
        vec2 pb = R1 * p * vec2(1.0, 1.5) * 0.95 - vec2(t * 0.34, t * 0.1); vec3 B = nd(pb);
        vec2 pc = R2 * p * vec2(1.0, 1.7) * 2.1 + vec2(t * 0.42, -t * 0.3); vec3 C = nd(pc);
        vec3 D = nd(p * 4.6 + A.x * 1.5 - vec2(t * 0.5, t * 0.75));
        float wave = A.x * 0.5 + B.x * 0.32 + C.x * 0.18;
        float calm = smoothstep(0.0, 0.35, vD);                                              // waves die against the bank
        vec2 slope = (A.yz * 0.09 + (B.yz * vec2(1.0, 1.5)) * R1 * 0.095 + (C.yz * vec2(1.0, 1.7)) * R2 * 0.07 + D.yz * 0.036) * mix(0.45, 1.0, calm);
        vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y)), V = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));

        // the water itself: colour drinks in with depth, and the backs of waves let light through
        float drift = n(p * 0.09 + 7.0), deep = 1.0 - exp(-3.6 * max(0.0, vD + (wave - 0.5) * 0.14));
        vec3 body = mix(uShallow, uDeep, deep * (0.8 + 0.2 * drift));
        body += uShallow * (0.22 * smoothstep(0.45, 0.85, wave) * deep + 0.10 * (drift - 0.4));
        vec3 col = body * (0.82 + 0.3 * wave) * uLight;

        // the sky on it: pale low down, bluer overhead, with soft clouds sliding by
        vec3 R = reflect(-V, N); float tilt = 1.0 - clamp(dot(N, V), 0.0, 1.0);
        float cloud = smoothstep(0.42, 0.78, n(p * 0.06 + R.xz * 1.4 + vec2(uTime * 0.035, 0.0)) * 0.7 + 0.3 * n(p * 0.15 + R.xz * 2.2 - uTime * 0.03));
        vec3 sky = mix(mix(uShallow, uFoam, 0.45), uFoam, clamp(1.15 - R.y, 0.0, 1.0) * 0.7 + cloud * 0.5) * uLight * clamp(0.3 + 2.2 * dot(uShallow, vec3(0.3, 0.6, 0.1)), 0.4, 1.0);   // murky water under a murky sky
        float fres = clamp(0.02 + 1.55 * tilt * tilt + 0.12 * cloud, 0.0, 0.55) * mix(0.35, 1.0, calm);
        col = mix(col, sky, fres);

        // sun on the crests: a soft sheen, and sharp sparkles that wink as the ripples turn
        vec3 H = normalize(normalize(V + normalize(uSunDir)) + vec3(0.0, 0.75, 0.0)); float nh = max(dot(N, H), 0.0);
        float sheen = pow(nh, 90.0) * 0.11, spark = smoothstep(0.9965, 0.9995, nh) * smoothstep(0.46, 0.68, D.x) * smoothstep(0.35, 0.7, n(p * 0.21 - t * 0.05));
        col += uSun * (sheen + spark * 1.1) * mix(0.3, 1.0, calm) * (1.0 - uFrozen);

        // light dancing on the bed in the shallows: a net of bright threads
        vec2 cp = p * 1.15 + slope * 0.9; float c1 = nd(cp + vec2(t * 0.24, -t * 0.17)).x, c2 = nd(R1 * cp * 1.35 - vec2(t * 0.2, t * 0.23) + 4.0).x;
        float net = pow(1.0 - min(1.0, abs(c1 - c2) * 3.2), 5.0) * fall(0.12, 0.62, vD) * smoothstep(0.02, 0.16, vD) * (1.0 - uFrozen);
        col += (uSun * 0.17 + uLight * uFoam * 0.09) * net;

        // the edge: a wet bright lip, then soft lines that roll in and break up
        float edge = vD + (B.x - 0.5) * 0.05 + (D.x - 0.5) * 0.035, froth = smoothstep(0.25, 0.7, C.x * 0.55 + D.x * 0.45);
        float lip = fall(0.03, 0.10, edge) * (0.55 + 0.45 * froth);
        float ph = edge * 4.6 + t * 0.16 + A.x * 0.8, fr = fract(ph), roll = smoothstep(0.0, 0.10, fr) * fall(0.10, 0.42, fr) * fall(0.12, 0.50, vD);
        float foam = clamp(lip * 0.9 + roll * (0.12 + 0.55 * froth) * (1.0 - uFrozen), 0.0, 1.0);

        // ice: a pale sheet, dusted with snow, cracked
        float crack = fall(0.0, 0.035, abs(n(p * 0.9 + 3.0) - 0.5)) * 0.8 + fall(0.0, 0.03, abs(n(p * 2.4 + 11.0) - 0.5)) * 0.45;
        if (uFrozen > 0.5) {
          vec3 ice = mix(uShallow * 1.08, uFoam, 0.42 + 0.3 * n(p * 0.7 + 1.5)) * (uLight * 0.9 + 0.1);
          ice = mix(ice, uDeep * uLight, clamp(crack, 0.0, 1.0) * 0.55) + uSun * (sheen * 0.8 + spark * 0.5);
          col = mix(ice, uFoam * uLight, cloud * 0.25);
        }
        col = mix(col, uFoam * (uLight * 0.9 + 0.1), foam * (1.0 - uFrozen * 0.4));
        float al = smoothstep(0.0, 0.07, vD) * mix(0.52, 0.95, smoothstep(0.02, 0.62, vD)) + foam * 0.35 * smoothstep(0.0, 0.04, vD);
        gl_FragColor = vec4(col, clamp(mix(al, al + 0.25, uFrozen), 0.0, 0.97));
      }`,
  });
  return m;
}
export function updateWater(t, light, sun, dir) { for (const m of waterMats) { const u = m.uniforms; u.uTime.value = t; u.uLight.value.copy(light); u.uSun.value.copy(sun); if (dir) u.uSunDir.value.copy(dir); } }
export function trackWater(material) { waterMats.push(material); }
export function forgetWater() { waterMats.length = 0; }

// ---------------------------------------------------------------- paving ribbons and discs (crisp cobbles with feathered edges)
const paveMats = new Map();
export const groundQuality = { simple: false };
function paveMaterial(kind) {
  const key = groundQuality.simple ? 'simple:' + kind : kind;
  if (paveMats.has(key)) return paveMats.get(key);
  const t = sharedTextures()[kind];
  if (groundQuality.simple) { const m = new THREE.MeshLambertMaterial({ map: t.map, vertexColors: true, transparent: true, depthWrite: false }); paveMats.set(key, m); return m; }
  const m = paveDetail(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, roughness: 0.86, metalness: 0, vertexColors: true, transparent: true, depthWrite: false }));
  m.normalScale = new THREE.Vector2(1.0, 1.0);
  paveMats.set(key, m);
  return m;
}
const TILE = { cobble: 3.4, pave: 4.2, asphalt: 5, plank: 2.4 };
function paveMesh(kind, pos, col, idx) {
  const g = new THREE.BufferGeometry(), uv = new Float32Array(pos.length / 3 * 2), s = TILE[kind] || 3;
  for (let i = 0; i < pos.length / 3; i++) { uv[i * 2] = pos[i * 3] / s; uv[i * 2 + 1] = pos[i * 3 + 2] / s; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, paveMaterial(kind)); m.receiveShadow = true; m.renderOrder = 1;
  return m;
}
// a road: pts [[x, z], ...], width w; the outer `feather` metres fade out. range: [i0, i1] builds only that run of
// points (a tile's piece of a long road); the piece uses the whole road's neighbours and wobble, so pieces meet exactly.
export function paveRibbon(kind, pts, w, { y = 0.012, feather = 0.7, tint = [1, 1, 1], heightAt = null, range = null } = {}) {
  const pos = [], col = [], idx = [];
  const n = pts.length, i0 = range ? range[0] : 0, i1 = range ? range[1] : n - 1;
  for (let i = i0; i <= i1; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    const wob = 1 + 0.1 * Math.sin(i * 1.7) + 0.06 * Math.sin(i * 4.1);
    for (const [off, alpha] of [[-w / 2 * wob - feather, 0], [-w / 2 * wob, 1], [w / 2 * wob, 1], [w / 2 * wob + feather, 0]]) {
      const x = p[0] + nx * off, z = p[1] + nz * off;
      pos.push(x, (heightAt ? Math.max(0, heightAt(x, z)) : 0) + y, z); col.push(tint[0], tint[1], tint[2], alpha);
    }
    if (i < i1) { const k = (i - i0) * 4; for (let s = 0; s < 3; s++) idx.push(k + s, k + s + 1, k + s + 4, k + s + 1, k + s + 5, k + s + 4); }
  }
  return paveMesh(kind, pos, col, idx);
}
// which runs of a road's points belong to which tile: each segment goes to the tile holding its midpoint.
// Returns Map(tileKey 'tx,tz' -> [[i0, i1], ...]).
export function roadPieces(pts) {
  const out = new Map();
  let cur = null, ck = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const k = Math.floor((pts[i][0] + pts[i + 1][0]) / 2 / CHUNK) + ',' + Math.floor((pts[i][1] + pts[i + 1][1]) / 2 / CHUNK);
    if (k === ck) { cur[1] = i + 1; continue; }
    ck = k; cur = [i, i + 1];
    let a = out.get(k); if (!a) out.set(k, a = []); a.push(cur);
  }
  return out;
}
export function paveDisc(kind, x, z, r, { y = 0.016, feather = 1.1, tint = [1, 1, 1], seed = 1, seg = 56 } = {}) {
  const pos = [x, y, z], col = [tint[0], tint[1], tint[2], 1], idx = [];
  for (let i = 0; i < seg; i++) {
    const a = i / seg * Math.PI * 2, wob = 1 + 0.035 * Math.sin(a * 5 + seed) + 0.025 * Math.sin(a * 11 + seed * 2);
    for (const [rr, alpha] of [[r * 0.5, 1], [r * wob, 1], [r * wob + feather, 0]]) { pos.push(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr); col.push(tint[0], tint[1], tint[2], alpha); }
    const k = 1 + i * 3, k2 = 1 + ((i + 1) % seg) * 3;
    idx.push(0, k2, k, k, k2, k + 1, k + 1, k2, k2 + 1, k + 1, k2 + 1, k + 2, k + 2, k2 + 1, k2 + 2);
  }
  return paveMesh(kind, pos, col, idx);
}
export function paveRect(kind, x, z, w, d, { y = 0.012, feather = 0.8, tint = [1, 1, 1], rot = 0 } = {}) {
  const pos = [], col = [], idx = [], c = Math.cos(rot), s = Math.sin(rot);
  const xs = [-w / 2 - feather, -w / 2, w / 2, w / 2 + feather], zs = [-d / 2 - feather, -d / 2, d / 2, d / 2 + feather];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const lx = xs[i], lz = zs[j]; pos.push(x + lx * c + lz * s, y, z - lx * s + lz * c); col.push(tint[0], tint[1], tint[2], (i === 0 || i === 3 || j === 0 || j === 3) ? 0 : 1); }
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const a = j * 4 + i; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
  return paveMesh(kind, pos, col, idx);
}
