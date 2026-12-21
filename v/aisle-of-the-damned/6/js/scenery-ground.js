// Ground for the outdoor scenes: a painted colour map for the whole field (soft patches, roads, shores, flecks),
// a tiling detail and normal map on top, the terrain mesh (flat where you play, hills / cliffs / sea beyond),
// water with a shore line, and crisp paving ribbons (cobbles, flagstones, asphalt, planks). No DOM beyond canvas.
// Module workers do not inherit the document's import map. Use the same module URL.
import * as THREE from '../../the-endgame-is-3d/vendor/three/build/three.module.js';
import { bakeTile, replaceTile } from './scenery-bake.js';
import { rng } from './rng.js';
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

// ---------------------------------------------------------------- rolling ground without height
// Bodies, labels and effects all live at y = 0, so the playable ground stays flat. The land still reads as
// rolling: a slow height field that is never built, only painted (hollows darker, crests lighter) and lit
// (the terrain's normals lean with it, so the sun models it and it turns with the time of day).
// spec.relief: { amp, steps } (steps > 0 = terraces with banked risers); spec.flat: [{ x, z, r }] stays level.
export function makeRelief(spec) {
  const R = spec.relief || {}, amp = R.amp ?? 1, steps = R.steps || 0, seed = (spec.seed || 1) + 301, flat = [...(spec.flat || [])];
  if (spec.plaza) flat.push({ x: spec.plaza.x, z: spec.plaza.z, r: spec.plaza.r + 2 });
  const H = spec.half;
  return (x, z) => {
    if (!amp) return 0;
    let h = (fbm(x * 0.038, z * 0.038, seed, 3) - 0.5) * 2.4 + (fbm(x * 0.11, z * 0.11, seed + 9, 2) - 0.5) * 0.7;
    if (steps) { const t = (h * 0.5 + 0.5) * steps, f = t - Math.floor(t); h = ((Math.floor(t) + smooth((f - 0.9) / 0.1)) / steps - 0.5) * 2; }
    let k = 1 - smooth((Math.max(Math.abs(x), Math.abs(z)) - H) / 6);       // fades into the real hills past the edge
    for (const f of flat) { const dx = x - f.x, dz = z - f.z, d2 = dx * dx + dz * dz; if (d2 < (f.r + 6) ** 2) k *= smooth((Math.sqrt(d2) - f.r) / 6); }
    return h * amp * k;
  };
}

// ---------------------------------------------------------------- the painted ground map
// spec: { half, theme, seed, roads:[{pts,w,kind}], ponds:[{x,z,r,seed}], bays:[{x,z,r}], plaza:{x,z,r}|null, camps:[[x,z]], twoRocks, rows:[{x,z,w,d,rot}],
//         patches:[{x,z,r,color,a}], rects:[{x,z,w,d,color}] }
export function paintGround(spec, imageOnly = false) {
  // Keep the road/mask layout available to the scatter pass immediately.
  // Paint the full colour map, fine brush strokes and relief off-thread.
  let alive = true;
  const preview = !imageOnly && bakeTile('ground', spec, spec.size, images => {
    if (!alive) { images?.[0]?.close(); return; }
    const full = images?.[0] || paintGround(spec, true);
    map.dispose();
    map.image = full;
    map.needsUpdate = true;
  });
  const S = preview ? 512 : spec.size || 2048, T = spec.theme, ext = spec.half + PAD, c = canvas(S, S), g = c.getContext('2d'), r = rng(spec.seed || 1);
  const P = v => (v + ext) / (2 * ext) * S, M = m => m / (2 * ext) * S;           // world -> px, metres -> px
  const blob = (x, z, rad, color, a) => { const px = P(x), py = P(z), pr = M(rad); const gr = g.createRadialGradient(px, py, 0, px, py, pr); gr.addColorStop(0, rgba(color, a)); gr.addColorStop(0.6, rgba(color, a * 0.6)); gr.addColorStop(1, rgba(color, 0)); g.fillStyle = gr; g.fillRect(px - pr, py - pr, pr * 2, pr * 2); };
  g.fillStyle = T.ground[0]; g.fillRect(0, 0, S, S);
  // big soft patches, then smaller ones
  for (let i = 0; i < 170; i++) blob((r() * 2 - 1) * ext, (r() * 2 - 1) * ext, 8 + r() * 16, T.ground[1], 0.22 + r() * 0.3);
  for (let i = 0; i < 150; i++) blob((r() * 2 - 1) * ext, (r() * 2 - 1) * ext, 6 + r() * 12, T.ground[2], 0.2 + r() * 0.3);
  for (let i = 0; i < 520; i++) blob((r() * 2 - 1) * ext, (r() * 2 - 1) * ext, 1.2 + r() * 3.5, r() < 0.5 ? T.ground[1] : T.ground[2], 0.16 + r() * 0.24);
  // crop rows (farm): striped fields
  for (const f of spec.rows || []) {
    g.save(); g.translate(P(f.x), P(f.z)); g.rotate(f.rot);
    const w = M(f.w), d = M(f.d), n = Math.floor(f.d / 0.9);
    g.fillStyle = rgba(T.rows[1], 0.85); g.fillRect(-w / 2, -d / 2, w, d);
    for (let i = 0; i < n; i++) { g.fillStyle = rgba(i % 2 ? T.rows[0] : f.alt || T.rows[0], 0.9); g.fillRect(-w / 2 + M(0.3), -d / 2 + (i + 0.2) * d / n, w - M(0.6), d / n * 0.6); }
    g.restore();
  }
  for (const [color, n, r0, r1, a] of T.mottle || []) for (let i = 0; i < n; i++) blob((r() * 2 - 1) * ext, (r() * 2 - 1) * ext, r0 + r() * (r1 - r0), color, a * (0.6 + r() * 0.6));
  // the lie of the land (makeRelief): hollows a little darker and cooler, crests lighter, risers banked
  if (!preview && spec.relief !== null && !spec.simple) {
    const RS = 320, oc = canvas(RS, RS), og = oc.getContext('2d'), img = og.createImageData(RS, RS), rel = makeRelief(spec), st = 2 * ext / RS, steps = spec.relief?.steps || 0;
    for (let j = 0; j < RS; j++) for (let i = 0; i < RS; i++) {
      const x = -ext + (i + 0.5) * st, z = -ext + (j + 0.5) * st, h = rel(x, z), k = (j * RS + i) * 4;
      let v = h > 0 ? 255 : 0, a = Math.min(1, Math.abs(h)) * (h > 0 ? 0.13 : 0.2);
      img.data[k] = v; img.data[k + 1] = v; img.data[k + 2] = h > 0 ? v : 24; img.data[k + 3] = a * 255;
    }
    og.putImageData(img, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(oc, 0, 0, S, S);
    // terraces: every step edge is a banked riser, drawn as a dark line with a pale stone lip above it
    if (steps) {
      const cs = 1.25, n = Math.ceil((spec.half + 8) * 2 / cs), x0 = -n * cs / 2, hv = new Float32Array((n + 1) * (n + 1)), segs = [];
      const raw = (x, z) => (rel(x, z) / (spec.relief.amp ?? 1) * 0.5 + 0.5) * steps;          // which terrace you are on
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) hv[j * (n + 1) + i] = raw(x0 + i * cs, x0 + j * cs);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = hv[j * (n + 1) + i], b = hv[j * (n + 1) + i + 1], c = hv[(j + 1) * (n + 1) + i + 1], d = hv[(j + 1) * (n + 1) + i];
        for (let L = Math.ceil(Math.min(a, b, c, d) + 0.02); L < Math.max(a, b, c, d); L++) {
          const lv = L - 0.02, pts = [], X = x0 + i * cs, Z = x0 + j * cs, cut = (p, q, ax, az, bx, bz) => { if ((p < lv) !== (q < lv)) { const t = (lv - p) / (q - p); pts.push([ax + (bx - ax) * t, az + (bz - az) * t]); } };
          cut(a, b, X, Z, X + cs, Z); cut(b, c, X + cs, Z, X + cs, Z + cs); cut(c, d, X + cs, Z + cs, X, Z + cs); cut(d, a, X, Z + cs, X, Z);
          if (pts.length >= 2) segs.push(pts[0], pts[1]);
        }
      }
      g.lineCap = 'round';
      for (const [w, col, al, off] of [[0.95, '#2c261e', 0.2, 0.25], [0.42, '#2c261e', 0.5, 0.12], [0.3, '#efe4c8', 0.5, -0.22]]) {
        g.strokeStyle = rgba(col, al); g.lineWidth = M(w); g.beginPath();
        for (let k = 0; k < segs.length; k += 2) { g.moveTo(P(segs[k][0] + off), P(segs[k][1] + off)); g.lineTo(P(segs[k + 1][0] + off), P(segs[k + 1][1] + off)); }
        g.stroke();
      }
    }
  }
  // wind-blown snow: long pale streaks and blue hollows, all leaning the way the wind goes
  if (T.snow) {
    g.lineCap = 'round';
    for (let i = 0; i < 420; i++) {
      const x = (r() * 2 - 1) * ext, z = (r() * 2 - 1) * ext, l = 2.5 + r() * 5.5, a = 0.5 + (r() - 0.5) * 0.7, lite = r() < 0.6;
      g.strokeStyle = rgba(lite ? '#ffffff' : '#a8bcd4', lite ? 0.12 + r() * 0.16 : 0.08 + r() * 0.12); g.lineWidth = M(0.3 + r() * 0.9);
      g.beginPath(); g.moveTo(P(x), P(z)); g.quadraticCurveTo(P(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 2), P(z + Math.sin(a) * l * 0.5 + (r() - 0.5) * 2), P(x + Math.cos(a) * l), P(z + Math.sin(a) * l)); g.stroke();
    }
  }
  for (const p of spec.patches || []) blob(p.x, p.z, p.r, p.color, p.a);
  for (const q of spec.rects || []) { g.save(); g.translate(P(q.x), P(q.z)); g.rotate(q.rot || 0); g.fillStyle = rgba(q.color, q.a ?? 1); g.fillRect(-M(q.w) / 2, -M(q.d) / 2, M(q.w), M(q.d)); g.restore(); }
  // cracks (salt flats, ice)
  if (T.cracks) {
    g.strokeStyle = rgba(T.cracks, 0.55); g.lineWidth = M(0.09); g.lineCap = 'round';
    for (let i = 0; i < 260; i++) { let x = (r() * 2 - 1) * ext, z = (r() * 2 - 1) * ext, a = r() * 6.28; g.beginPath(); g.moveTo(P(x), P(z)); for (let k = 0; k < 5; k++) { a += (r() - 0.5) * 1.6; x += Math.cos(a) * (1.5 + r() * 3); z += Math.sin(a) * (1.5 + r() * 3); g.lineTo(P(x), P(z)); } g.stroke(); }
  }
  // shores: ponds and bays get a band of shore colour and a dark bed
  for (const p of [...(spec.ponds || []), ...(spec.bays || [])]) { blob(p.x, p.z, p.r * 1.55, T.shore, 0.9); blob(p.x, p.z, p.r * 1.05, T.water[1], 0.85); }
  if (spec.sea) {                                // beach all round an island
    const H = spec.half + 0.5;
    for (let side = 0; side < 4; side++) for (let t = -ext; t <= ext; t += 1.6) {
      const px = side < 2 ? t : (side === 2 ? -H : H), pz = side < 2 ? (side ? H : -H) : t;
      if (Math.abs(side < 2 ? px : pz) > H + 6) continue;
      const off = 2 - shoreWobble(px, pz, spec.seed || 1), ox = side < 2 ? 0 : Math.sign(px), oz = side < 2 ? Math.sign(pz) : 0;       // where the water line sits past the edge
      blob(px + ox * (off - 3), pz + oz * (off - 3), 7.5, T.shore, 0.5); blob(px + ox * (off + 12), pz + oz * (off + 12), 13, T.water[1], 0.8);
    }
    g.strokeStyle = rgba(T.water[1], 0.95); g.lineWidth = M(PAD * 2 - 44); g.strokeRect(P(-ext), P(-ext), M(ext * 2), M(ext * 2));
  }
  // camps: trampled ground
  for (const [x, z] of spec.camps || []) blob(x, z, 3.4, T.path, 0.34);
  // roads
  g.lineCap = 'round'; g.lineJoin = 'round';
  const stroke = (pts, w, color, a) => { g.strokeStyle = rgba(color, a); g.lineWidth = M(w); g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(P(x), P(z)) : g.moveTo(P(x), P(z))); g.stroke(); };
  for (const rd of spec.roads || []) { stroke(rd.pts, rd.w + 2.4, T.pathEdge, 0.22); stroke(rd.pts, rd.w + 1.0, T.pathEdge, 0.4); }
  for (const rd of spec.roads || []) { stroke(rd.pts, rd.w, T.path, 0.92); }
  for (const rd of spec.roads || []) {
    stroke(rd.pts, rd.w * 0.45, '#ffffff', 0.07);
    for (const [x, z] of rd.pts) for (let k = 0; k < 5; k++) { const a = r() * 6.28, d = r() * rd.w * 0.62; g.fillStyle = rgba(r() < 0.5 ? '#ffffff' : '#000000', 0.08 + r() * 0.1); g.beginPath(); g.arc(P(x + Math.cos(a) * d), P(z + Math.sin(a) * d), M(0.08 + r() * 0.14), 0, 6.3); g.fill(); }
    // wheel ruts
    if (rd.kind === 'road' || rd.kind === 'pass') for (const side of [-1, 1]) { g.strokeStyle = rgba(T.rut || '#5a4428', 0.13); g.lineWidth = M(0.3); g.beginPath(); rd.pts.forEach(([x, z], i) => { const n = rd.pts[Math.min(rd.pts.length - 1, i + 1)], p = rd.pts[Math.max(0, i - 1)], dx = n[0] - p[0], dz = n[1] - p[1], l = Math.hypot(dx, dz) || 1; const X = P(x - dz / l * side * rd.w * 0.22), Y = P(z + dx / l * side * rd.w * 0.22); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); }
  }
  if (spec.plaza) { blob(spec.plaza.x, spec.plaza.z, spec.plaza.r * 1.5, T.pathEdge, 0.5); blob(spec.plaza.x, spec.plaza.z, spec.plaza.r * 1.28, T.path, 0.95); }
  // the Two Rocks: the clearing, the path worn ten thousand years deep, Other Rock's dent
  if (spec.twoRocks) {
    const t = spec.twoRocks, [cx, cz] = t.center;
    blob(cx, cz, t.radius * 1.15, T.ground[1], 0.55);
    stroke([t.rock, t.otherRock], 5.4, T.pathEdge, 0.45); stroke([t.rock, t.otherRock], 3.4, '#b89c72', 0.96); stroke([t.rock, t.otherRock], 1.7, '#96794f', 0.75); stroke([t.rock, t.otherRock], 0.5, '#7a6040', 0.5);
    blob(t.rock[0], t.rock[1], 5, '#b89c72', 0.75); blob(t.otherRock[0], t.otherRock[1], 5, '#b89c72', 0.75); blob(t.otherRock[0], t.otherRock[1], 2.9, '#6a5236', 0.95);
  }
  // parking-lot lines (lots, megastore)
  if (T.lot) {
    g.strokeStyle = 'rgba(235,235,225,0.55)'; g.lineWidth = M(0.16);
    for (const lot of spec.lots || []) { g.save(); g.translate(P(lot.x), P(lot.z)); g.rotate(lot.rot); for (let i = -lot.n / 2; i <= lot.n / 2; i++) { g.beginPath(); g.moveTo(M(i * 2.6), -M(2.6)); g.lineTo(M(i * 2.6), M(2.6)); g.stroke(); } g.beginPath(); g.moveTo(-M(lot.n * 1.3), 0); g.lineTo(M(lot.n * 1.3), 0); g.stroke(); g.restore(); }
  }
  // flecks: thousands of tiny strokes give the hand-painted grain
  for (let i = 0; i < (preview ? 0 : S >= 1536 ? 26000 : 9000); i++) {
    const x = r() * S, y = r() * S, l = 1.5 + r() * 4, light = r() < 0.5;
    g.strokeStyle = rgba(T.fleck[light ? 0 : 1], 0.1 + r() * 0.22); g.lineWidth = 1 + r() * 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * l, y - l); g.stroke();
  }
  if (imageOnly) return c;
  // a low-res copy to sample colours from (grass picks up the ground it grows on)
  const small = canvas(256, 256), sg = small.getContext('2d', { willReadFrequently: true }); sg.drawImage(c, 0, 0, 256, 256);
  const data = sg.getImageData(0, 0, 256, 256).data;
  const colorAt = (x, z, out) => { const px = Math.max(0, Math.min(255, Math.floor((x + ext) / (2 * ext) * 256))), py = Math.max(0, Math.min(255, Math.floor((z + ext) / (2 * ext) * 256))), i = (py * 256 + px) * 4; return out.setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, THREE.SRGBColorSpace); };
  // where nothing grows: roads, paving, crop rows, water, trampled camps (a small mask the scatter reads)
  const MS = 512, mc = canvas(MS, MS), mg = mc.getContext('2d', { willReadFrequently: true }), MP = v => (v + ext) / (2 * ext) * MS, MM = m => m / (2 * ext) * MS;
  mg.fillStyle = '#000'; mg.fillRect(0, 0, MS, MS); mg.fillStyle = '#fff'; mg.strokeStyle = '#fff'; mg.lineCap = 'round'; mg.lineJoin = 'round';
  const mdisc = (x, z, rad) => { mg.beginPath(); mg.arc(MP(x), MP(z), MM(rad), 0, 6.3); mg.fill(); };
  for (const rd of spec.roads || []) { mg.lineWidth = MM(rd.w + 0.9); mg.beginPath(); rd.pts.forEach(([x, z], i) => i ? mg.lineTo(MP(x), MP(z)) : mg.moveTo(MP(x), MP(z))); mg.stroke(); }
  if (spec.plaza) mdisc(spec.plaza.x, spec.plaza.z, spec.plaza.r + 0.9);
  for (const q of [...(spec.rects || []), ...(spec.rows || [])]) { mg.save(); mg.translate(MP(q.x), MP(q.z)); mg.rotate(q.rot || 0); mg.fillRect(-MM(q.w) / 2, -MM(q.d) / 2, MM(q.w), MM(q.d)); mg.restore(); }
  for (const q of spec.bare || []) mdisc(q.x, q.z, q.r);
  for (const q of [...(spec.ponds || []), ...(spec.bays || [])]) mdisc(q.x, q.z, q.r * 1.2);
  for (const [x, z] of spec.camps || []) mdisc(x, z, 1.5);
  if (spec.twoRocks) { mg.lineWidth = MM(3.6); mg.beginPath(); mg.moveTo(MP(spec.twoRocks.rock[0]), MP(spec.twoRocks.rock[1])); mg.lineTo(MP(spec.twoRocks.otherRock[0]), MP(spec.twoRocks.otherRock[1])); mg.stroke(); mdisc(spec.twoRocks.rock[0], spec.twoRocks.rock[1], 3.4); mdisc(spec.twoRocks.otherRock[0], spec.twoRocks.otherRock[1], 3.4); }
  const mdata = mg.getImageData(0, 0, MS, MS).data;
  const bareAt = (x, z) => { const px = Math.floor(MP(x)), py = Math.floor(MP(z)); return px < 0 || py < 0 || px >= MS || py >= MS ? false : mdata[(py * MS + px) * 4] > 100; };
  const map = tex(c, false);
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  // the splat map (scenery-detail.js groundMaterial and nearLayer read it): R = worn to dirt / sand / bare (roads, the plaza,
  // camps, crop soil, shores), G = wet (the bed of ponds, bays, the sea, the river). Soft ramps: the shader cuts the edge.
  const SS = spec.simple ? 256 : 1024, sc = canvas(SS, SS), s2 = sc.getContext('2d'), SP = v => (v + ext) / (2 * ext) * SS, SM = m => m / (2 * ext) * SS;
  s2.fillStyle = '#000'; s2.fillRect(0, 0, SS, SS); s2.globalCompositeOperation = 'lighter'; s2.lineCap = 'round'; s2.lineJoin = 'round';
  const RED = '255,0,0', GRN = '0,255,0';
  const sblob = (x, z, rad, ch, a) => { const px = SP(x), py = SP(z), pr = SM(rad), gr = s2.createRadialGradient(px, py, 0, px, py, pr); gr.addColorStop(0, `rgba(${ch},${a})`); gr.addColorStop(0.55, `rgba(${ch},${a * 0.62})`); gr.addColorStop(1, `rgba(${ch},0)`); s2.fillStyle = gr; s2.fillRect(px - pr, py - pr, pr * 2, pr * 2); };
  const sline = (pts, w, ch = RED) => { for (let k = 0; k < 5; k++) { s2.strokeStyle = `rgba(${ch},0.2)`; s2.lineWidth = Math.max(0.5, SM(w + 1.2 - k * 0.6)); s2.beginPath(); pts.forEach(([x, z], i) => i ? s2.lineTo(SP(x), SP(z)) : s2.moveTo(SP(x), SP(z))); s2.stroke(); } };
  const sdisc = (x, z, rad, ch = RED) => { for (let k = 0; k < 5; k++) { s2.fillStyle = `rgba(${ch},0.2)`; s2.beginPath(); s2.arc(SP(x), SP(z), Math.max(0.5, SM(rad + 0.6 - k * 0.3)), 0, 6.3); s2.fill(); } };
  const srect = (q, ch = RED, a = 1) => { s2.save(); s2.translate(SP(q.x), SP(q.z)); s2.rotate(q.rot || 0); for (let k = 0; k < 5; k++) { const e = 0.6 - k * 0.3; s2.fillStyle = `rgba(${ch},${a * 0.2})`; s2.fillRect(-SM(q.w + e * 2) / 2, -SM(q.d + e * 2) / 2, SM(q.w + e * 2), SM(q.d + e * 2)); } s2.restore(); };
  for (const rd of spec.roads || []) sline(rd.pts, rd.w - 0.2);
  if (spec.plaza) sdisc(spec.plaza.x, spec.plaza.z, spec.plaza.r * 1.2);
  for (const [x, z] of spec.camps || []) sblob(x, z, 3.3, RED, 0.8);
  for (const p of spec.patches || []) { if (p.color === T.path) sblob(p.x, p.z, p.r, RED, Math.min(1, p.a * 1.3)); else if (p.color === T.shore) sblob(p.x, p.z, p.r, RED, 0.9); else if (p.color === T.water[1]) sblob(p.x, p.z, p.r, GRN, 1); }
  for (const q of spec.rects || []) srect(q);
  for (const q of spec.rows || []) srect(q, RED, 0.85);
  for (const q of spec.bare || []) sdisc(q.x, q.z, q.r - 0.4);
  if (spec.twoRocks) { const t = spec.twoRocks; sline([t.rock, t.otherRock], 3.2); sdisc(t.rock[0], t.rock[1], 3.6); sdisc(t.otherRock[0], t.otherRock[1], 3.6); }
  for (const p of [...(spec.ponds || []), ...(spec.bays || [])]) { sblob(p.x, p.z, p.r * 1.62, RED, 1); sblob(p.x, p.z, p.r * 1.25, GRN, 1); }
  if (spec.river) { const xm = (spec.river.x0 + spec.river.x1) / 2, wd = spec.river.x1 - spec.river.x0; srect({ x: xm, z: 0, w: wd + 5, d: ext * 2 }); srect({ x: xm, z: 0, w: wd + 1, d: ext * 2 }, GRN); }
  if (spec.sea) {
    const H = spec.half + 0.5;
    for (let side = 0; side < 4; side++) for (let t = -ext; t <= ext; t += 1.6) {
      const px = side < 2 ? t : (side === 2 ? -H : H), pz = side < 2 ? (side ? H : -H) : t;
      if (Math.abs(side < 2 ? px : pz) > H + 6) continue;
      const off = 2 - shoreWobble(px, pz, spec.seed || 1), ox = side < 2 ? 0 : Math.sign(px), oz = side < 2 ? Math.sign(pz) : 0;
      sblob(px + ox * (off - 3), pz + oz * (off - 3), 7.5, RED, 0.5); sblob(px + ox * (off + 12), pz + oz * (off + 12), 13, GRN, 0.8); sblob(px + ox * (off + 8), pz + oz * (off + 8), 12, RED, 0.6);
    }
  }
  const splat = tex(sc, false, false);
  splat.wrapS = splat.wrapT = THREE.ClampToEdgeWrapping; splat.anisotropy = 1;
  function dispose() {
    alive = false;
    map.image.close?.();
    map.dispose();
    splat.dispose();
  }
  return { map, splat, colorAt, bareAt, ext, dispose };
}

// ---------------------------------------------------------------- terrain
// height(x, z): 0 where you play; ponds and bays dip below the water level; the border rises or falls away.
export const WATER_Y = -0.3;
export const shoreWobble = (x, z, seed) => (fbm(x * 0.05, z * 0.05, seed + 77, 3) - 0.5) * 12;
export function makeHeight(spec) {
  const H = spec.half + 0.5, kind = spec.border, seed = spec.seed || 1;
  const gaps = (spec.roads || []).filter(rd => rd.pts.length === 2).map(rd => rd.pts);         // roads that leave the map cut a pass
  const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  return (x, z) => {
    let h = 0;
    let e = Math.hypot(Math.max(Math.abs(x) - H, 0), Math.max(Math.abs(z) - H, 0));
    if (kind === 'sea' && e > 0) e = Math.max(0.01, e + shoreWobble(x, z, seed) - 2);
    if (e > 0) {
      const n = fbm(x * 0.035, z * 0.035, seed, 4), n2 = fbm(x * 0.11, z * 0.11, seed + 5, 3);
      if (kind === 'sea') h = -smooth(e / 7) * 1.5 - smooth((e - 4) / 16) * 1.5;
      else if (kind === 'cliff') { const t = smooth(e / 5) * (3.2 + n * 2.6) + smooth((e - 9) / 9) * (5 + n * 5) + smooth((e - 22) / 12) * 6; h = t * 0.7 + Math.round(t / 2.4) * 2.4 * 0.3 + n2 * 0.8 * smooth(e / 4); }
      else if (kind === 'ice') { const t = smooth(e / 6) * (2.4 + n * 3.4) + smooth((e - 10) / 12) * (4 + n2 * 7); h = t + Math.abs(n2 - 0.5) * 2.2 * smooth(e / 5); }
      else if (kind === 'void') h = -smooth((e - 3) / 10) * 9;
      else if (kind === 'hills') h = smooth(e / 22) * (1.5 + n * 5.5) + n2 * 0.6 * smooth(e / 8);
      else h = smooth(e / 16) * (1.2 + n * 4.2) + n2 * 0.7 * smooth(e / 6);                       // forest
      if (h > 0) for (const [a, b] of gaps) h *= smooth((segDist(x, z, a, b) - 2.6) / 9);
    }
    for (const p of spec.ponds || []) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx), R = p.r * (1 + 0.16 * Math.sin(a * 3 + p.seed) + 0.09 * Math.sin(a * 5 + p.seed * 2.3));
      if (d < R * 1.25) h = Math.min(h, -1.0 * smooth(1.25 - d / R) * 1.15);
    }
    for (const p of spec.bays || []) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r) h = Math.min(h, -1.7 * smooth((1 - d / p.r) * 2.2)); }
    if (spec.river) { const d = Math.min(x - spec.river.x0, spec.river.x1 - x); if (d > -3) h = Math.min(h, -1.5 * smooth((d + 3) / 5)); }
    // knolls: real bumps under things nobody can stand on (boulders, standing stones)
    if (h >= 0) for (const k of spec.knolls || []) { const dx = x - k.x, dz = z - k.z; if (dx * dx + dz * dz < k.r * k.r) { const d = Math.sqrt(dx * dx + dz * dz); const t = smooth(1 - d / k.r); h += k.h * t * t; } }
    return h;
  };
}

export function buildTerrain(spec, paint, heightAt) {
  const ext = paint.ext, N = spec.cells || 176, step = 2 * ext / N, V = N + 1;
  const pos = new Float32Array(V * V * 3), uv = new Float32Array(V * V * 2), hs = new Float32Array(V * V);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const x = -ext + i * step, z = -ext + j * step, k = j * V + i, h = heightAt(x, z);
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z; uv[k * 2] = i / N; uv[k * 2 + 1] = 1 - j / N; hs[k] = h;
  }
  const idx = new Uint32Array(N * N * 6);
  let q = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * V + i, b = a + 1, c = a + V, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  if (spec.relief !== null && !spec.simple) {                       // lean the normals with the painted relief
    const rel = makeRelief(spec), nor = geo.attributes.normal, k0 = (spec.relief?.lean ?? 1) * 0.55, d = 0.8;
    for (let k = 0; k < V * V; k++) {
      const x = pos[k * 3], z = pos[k * 3 + 2]; if (Math.max(Math.abs(x), Math.abs(z)) > spec.half + 8) continue;
      const gx = (rel(x + d, z) - rel(x - d, z)) / (2 * d) * k0, gz = (rel(x, z + d) - rel(x, z - d)) / (2 * d) * k0;
      let nx = nor.getX(k) - gx, ny = nor.getY(k), nz = nor.getZ(k) - gz; const l = Math.hypot(nx, ny, nz) || 1;
      nor.setXYZ(k, nx / l, ny / l, nz / l);
    }
  }
  paint.map.flipY = true;
  // the painted map carries the colour; scenery-detail.js lays the grain over it and cuts the worn edges (round 3)
  const TH = spec.theme, G3 = TH.ground3 || {};
  const mat = spec.simple ? new THREE.MeshLambertMaterial({ map: paint.map })
    : groundMaterial({ paint: paint.map, splat: paint.splat, surf: TH.surf || ['grass', 'soil'], pathColor: TH.path, rockColor: TH.rockColor || (TH.cliffColor ? TH.cliffColor[1] : '#8c8578'), res: spec.detail || 1024, ...G3 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.groundMat = spec.simple ? null : mat;
  mesh.receiveShadow = true; mesh.name = 'terrain';
  // water: every cell that dips under the water level, as one flat sheet carrying its depth
  const wp = [], wd = [], wi = [];
  const vmap = new Map();
  const wv = k => { let v = vmap.get(k); if (v === undefined) { v = wp.length / 3; vmap.set(k, v); wp.push(pos[k * 3], WATER_Y, pos[k * 3 + 2]); wd.push(Math.max(0, Math.min(1, (WATER_Y - hs[k]) / 1.1))); } return v; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * V + i, b = a + 1, c = a + V, d = c + 1;
    if (Math.min(hs[a], hs[b], hs[c], hs[d]) > WATER_Y + 0.02) continue;
    wi.push(wv(a), wv(c), wv(b), wv(b), wv(c), wv(d));
  }
  let water = null;
  if (wi.length) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('aDepth', new THREE.Float32BufferAttribute(wd, 1)); wg.setIndex(wi);
    water = new THREE.Mesh(wg, waterMaterial(spec.theme.water, spec.theme.frozen && !spec.river));
    water.renderOrder = 2; water.name = 'water';
  }
  return { mesh, water, heightAt };
}

const waterMats = [];
export function waterMaterial(colors, frozen = false) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uShallow: { value: hex(colors[0]) }, uDeep: { value: hex(colors[1]) }, uFoam: { value: hex(colors[2]) }, uLight: { value: new THREE.Color(1, 1, 1) }, uSun: { value: new THREE.Color(1, 1, 1) }, uFrozen: { value: frozen ? 1 : 0 } },
    vertexShader: /* glsl */`attribute float aDepth; varying float vD; varying vec3 vW; void main(){ vD = aDepth; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      precision highp float; varying float vD; varying vec3 vW; uniform float uTime, uFrozen; uniform vec3 uShallow, uDeep, uFoam, uLight, uSun;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 p = vW.xz; float t = uTime * (1.0 - uFrozen);
        float w1 = n(p * 0.55 + vec2(t * 0.22, t * 0.13)), w2 = n(p * 1.7 - vec2(t * 0.31, -t * 0.2));
        float wave = w1 * 0.65 + w2 * 0.35;
        vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 0.85, vD + (wave - 0.5) * 0.18));
        col *= 0.92 + 0.16 * n(p * 0.13 + 7.0);                                              // slow drifts of lighter and darker water
        // light dancing on the bed in the shallows: two sliding ridge patterns crossed
        float c1 = abs(n(p * 1.9 + vec2(t * 0.35, -t * 0.22)) - 0.5), c2 = abs(n(p * 2.3 - vec2(t * 0.27, t * 0.31) + 4.0) - 0.5);
        float caustic = smoothstep(0.07, 0.0, c1 * c2 * 6.0) * smoothstep(0.75, 0.08, vD) * (1.0 - uFrozen);
        float glint = smoothstep(0.86, 0.9, n(p * 5.3 + vec2(t * 0.6, t * 0.4)) * 0.62 + n(p * 9.7 - vec2(t * 0.3, t * 0.5)) * 0.42) * smoothstep(0.12, 0.5, vD);
        float foamLine = smoothstep(0.2, 0.0, vD) * step(0.0005, vD);
        float lap = smoothstep(0.5, 0.9, sin(vD * 34.0 - t * 1.7 + wave * 5.0) * 0.5 + 0.5) * smoothstep(0.42, 0.06, vD) * (1.0 - uFrozen * 0.7);
        float foam = clamp(foamLine * (0.55 + wave * 0.6) + lap * 0.55, 0.0, 1.0);
        col = col * (0.6 + wave * 0.5) * uLight + uSun * (glint * 0.38 + caustic * 0.2);
        // ice: a pale sheet, dusted with snow, cracked
        float crack = smoothstep(0.035, 0.0, abs(n(p * 0.9 + 3.0) - 0.5)) * 0.8 + smoothstep(0.03, 0.0, abs(n(p * 2.4 + 11.0) - 0.5)) * 0.45;
        vec3 ice = mix(uShallow * 1.08, uFoam, 0.42 + 0.3 * n(p * 0.7 + 1.5)) * (uLight * 0.9 + 0.1);
        ice = mix(ice, uDeep * uLight, clamp(crack, 0.0, 1.0) * 0.55) + uSun * glint * 0.2;
        col = mix(col, ice, uFrozen);
        col = mix(col, uFoam * (uLight * 0.9 + 0.1), foam * (1.0 - uFrozen * 0.4));
        float a = smoothstep(0.0, 0.1, vD) * (0.72 + 0.2 * smoothstep(0.1, 0.8, vD)) + foam * 0.3;
        gl_FragColor = vec4(col, clamp(mix(a, a + 0.25, uFrozen), 0.0, 0.97));
      }`,
  });
  return m;
}
export function updateWater(t, light, sun) { for (const m of waterMats) { m.uniforms.uTime.value = t; m.uniforms.uLight.value.copy(light); m.uniforms.uSun.value.copy(sun); } }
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
// a road: pts [[x, z], ...], width w; the outer `feather` metres fade out
export function paveRibbon(kind, pts, w, { y = 0.012, feather = 0.7, tint = [1, 1, 1], heightAt = null } = {}) {
  const pos = [], col = [], idx = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    const wob = 1 + 0.1 * Math.sin(i * 1.7) + 0.06 * Math.sin(i * 4.1);
    for (const [off, alpha] of [[-w / 2 * wob - feather, 0], [-w / 2 * wob, 1], [w / 2 * wob, 1], [w / 2 * wob + feather, 0]]) {
      const x = p[0] + nx * off, z = p[1] + nz * off;
      pos.push(x, (heightAt ? Math.max(0, heightAt(x, z)) : 0) + y, z); col.push(tint[0], tint[1], tint[2], alpha);
    }
    if (i < n - 1) { const k = i * 4; for (let s = 0; s < 3; s++) idx.push(k + s, k + s + 1, k + s + 4, k + s + 1, k + s + 5, k + s + 4); }
  }
  return paveMesh(kind, pos, col, idx);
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
