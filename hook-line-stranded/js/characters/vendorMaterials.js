// Materials for the vendors. Everything is generated here: skin (pores, wrinkles, red back-scatter), fabrics with a
// woven / knitted / tanned surface, straw, hair ribbons, eyes. All cached and shared between locations.
import * as THREE from 'three';

const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n;
// tileable value noise: p periods across the tile
function vnoise(u, v, p, seed = 0) {
  const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const h = (i, j) => hash(mod(xi + i, p) + seed * 57, mod(yi + j, p) + seed * 131);
  return (h(0, 0) * (1 - sx) + h(1, 0) * sx) * (1 - sy) + (h(0, 1) * (1 - sx) + h(1, 1) * sx) * sy;
}
const fbm = (u, v, p, o = 4, s = 0) => { let r = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { r += a * vnoise(u, v, p << i, s + i); n += a; a *= 0.5; } return r / n; };
function cells(u, v, p, seed) {           // distance to the nearest and second nearest jittered point (0..~1)
  const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y); let a = 9, b = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = mod(xi + i, p), cy = mod(yi + j, p), dx = xi + i + 0.15 + 0.7 * hash(cx + seed, cy) - x, dy = yi + j + 0.15 + 0.7 * hash(cx, cy + seed + 77) - y, d = Math.hypot(dx, dy);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return [a, b];
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// height(u,v) 0..1 -> normal map with the height kept in alpha (used as cavity)
function normalTex(size, height, strength, { cav = false } = {}) {
  const H = new Float32Array(size * size), d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = height((x + 0.5) / size, (y + 0.5) / size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, l = H[y * size + mod(x - 1, size)], r = H[y * size + mod(x + 1, size)], b = H[mod(y - 1, size) * size + x], t = H[mod(y + 1, size) * size + x];
    let nx = (l - r) * strength, ny = (b - t) * strength; const n = 1 / Math.hypot(nx, ny, 1);
    d[i * 4] = (nx * n * 0.5 + 0.5) * 255; d[i * 4 + 1] = (ny * n * 0.5 + 0.5) * 255; d[i * 4 + 2] = (n * 0.5 + 0.5) * 255; d[i * 4 + 3] = Math.min(255, Math.max(0, H[i] * 255));
  }
  return finish(new THREE.DataTexture(d, size, size, THREE.RGBAFormat), false);
}
function finish(t, srgb) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true; t.needsUpdate = true; return t;
}
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return finish(new THREE.CanvasTexture(c), true); }

const texCache = new Map(), tex = (k, f) => { if (!texCache.has(k)) texCache.set(k, f()); return texCache.get(k); };

// ---------------------------------------------------------------- surface height fields (one tile each)
const HEIGHT = {
  // pores and the fine diamond net of lines between them
  skin: (u, v) => { const [a, b] = cells(u, v, 44, 3), [c, d] = cells(u, v, 19, 9); return 0.55 + 0.30 * smooth(0, 0.35, b - a) - 0.32 * (1 - smooth(0.05, 0.26, a)) * hash(Math.floor(u * 44), Math.floor(v * 44)) + 0.10 * smooth(0, 0.3, d - c) + 0.12 * (fbm(u, v, 12, 3) - 0.5); },
  weave: (u, v) => { const n = 24, x = u * n, y = v * n, o = (Math.floor(x) + Math.floor(y)) & 1, fx = Math.abs((x % 1) - 0.5) * 2, fy = Math.abs((y % 1) - 0.5) * 2, k = hash(o ? Math.floor(x) : 900 + Math.floor(y), 5) * 0.18; return (o ? (1 - fx * fx) * (0.65 + 0.35 * (1 - fy * fy)) : (1 - fy * fy) * (0.65 + 0.35 * (1 - fx * fx))) * 0.8 + k; },
  twill: (u, v) => { const n = 28, x = u * n, y = v * n, d = mod(x + y, 1), th = Math.abs(d - 0.5) * 2, w = Math.abs(mod(y * 2, 1) - 0.5) * 2; return (1 - th * th) * 0.65 + (1 - w * w) * 0.13 + 0.22 * hash(Math.floor(x + y), Math.floor(y * 0.7) % 20) + 0.1 * vnoise(u, v, 60, 4); },
  knit: (u, v) => { const n = 12, x = u * n, y = v * n * 1.25, fx = mod(x, 1), s = fx < 0.5 ? -1 : 1, lx = Math.abs(fx - 0.5) * 2, yy = mod(y + lx * 0.75, 1), p = 1 - Math.pow(Math.abs(yy - 0.5) * 2, 2.2), q = 1 - Math.pow(Math.abs(lx - 0.52) * 2, 2.4); return Math.max(0, p * 0.7 + 0.3) * Math.max(0, q) * 0.85 + 0.12 * vnoise(u + s * 0.01, v, 90, 2); },
  rib: (u, v) => { const n = 12, x = u * n, y = v * n * 1.6, fx = mod(x, 1), r = 1 - Math.pow(Math.abs(fx - 0.5) * 2, 2), yy = mod(y + Math.abs(fx - 0.5) * 0.9, 1); return r * (0.72 + 0.25 * (1 - Math.pow(Math.abs(yy - 0.5) * 2, 2))); },
  leather: (u, v) => { const [a, b] = cells(u, v, 34, 5), [c, d] = cells(u, v, 11, 2); return 0.3 + 0.45 * smooth(0, 0.3, b - a) + 0.15 * smooth(0, 0.12, d - c) + 0.2 * fbm(u, v, 8, 3); },
  straw: (u, v) => { const n = 14, x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), o = (i + j) & 1, fx = x - i, fy = y - j, a = o ? fx : fy, b = o ? fy : fx, st = 0.5 + 0.5 * Math.sin(a * 28 + hash(i, j) * 6); return (1 - Math.pow(Math.abs(b - 0.5) * 2, 4)) * (0.55 + 0.3 * (1 - Math.pow(Math.abs(b - 0.5) * 2, 2))) * (0.8 + 0.2 * st) * (0.8 + 0.2 * hash(i + 9, j)); },
  rope: (u, v) => { const a = mod(u * 3 + v * 6, 1), f = 1 - Math.pow(Math.abs(a - 0.5) * 2, 2); return 0.2 + 0.65 * f + 0.15 * vnoise(u, v, 80, 3); },
  wood: (u, v) => 0.4 + 0.35 * fbm(u * 1, v * 0.125, 24, 4, 3) + 0.25 * Math.pow(vnoise(u, v * 0.25, 48, 7), 3),
  // combed hair: strands run along v, gathered in small locks
  lock: (u, v) => { const w = u + 0.012 * Math.sin(v * 6.283) + 0.006 * Math.sin(v * 12.566 + u * 25.13); return 0.12 + 0.42 * vnoise(w, v, 34, 3) * 0.2 + 0.40 * hash(mod(Math.floor(w * 96), 96), 7) * (1 - Math.pow(Math.abs(mod(w * 96, 1) - 0.5) * 2, 2)) + 0.38 * (1 - Math.pow(Math.abs(mod(w * 11, 1) - 0.5) * 2, 2)); },
  // sheep's fleece: tight round curls
  fleece: (u, v) => { const [a, b] = cells(u + 0.012 * Math.sin(v * 50.27), v, 15, 4), [c] = cells(u, v, 38, 8); return 0.15 + 0.45 * (1 - smooth(0, 0.75, a)) + 0.18 * (0.5 + 0.5 * Math.sin(a * 22)) * smooth(0, 0.3, b - a) + 0.22 * (1 - c); },
  metal: (u, v) => 0.5 + 0.12 * fbm(u, v, 16, 4, 1) - 0.25 * Math.pow(vnoise(u, v, 24, 5), 8),
};
const nrm = (name, size, str) => tex('n_' + name, () => normalTex(size, HEIGHT[name], str));

// ---------------------------------------------------------------- printed / knitted colour patterns
const PRINT = {
  // Bev: faded bark-cloth print, monstera leaves and hibiscus
  tropic: () => canvasTex(1024, 1024, (g, W) => {
    g.fillStyle = '#fff4e4'; g.fillRect(0, 0, W, W);
    const at = (x, y, f) => { for (const dx of [-W, 0, W]) for (const dy of [-W, 0, W]) { if (x + dx < -260 || x + dx > W + 260 || y + dy < -260 || y + dy > W + 260) continue; g.save(); g.translate(x + dx, y + dy); f(); g.restore(); } };
    const leaf = (s, a, col) => { g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, s); g.bezierCurveTo(s * 0.9, s * 0.7, s * 0.8, -s * 0.6, 0, -s); g.bezierCurveTo(-s * 0.8, -s * 0.6, -s * 0.9, s * 0.7, 0, s); g.fill(); g.strokeStyle = '#fff4e4'; g.lineWidth = s * 0.035; g.beginPath(); g.moveTo(0, s); g.lineTo(0, -s * 0.9); for (let i = -3; i <= 3; i++) { const y = i * s * 0.24; g.moveTo(0, y + s * 0.12); g.lineTo(s * 0.75, y - s * 0.2); g.moveTo(0, y + s * 0.12); g.lineTo(-s * 0.75, y - s * 0.2); } g.stroke(); g.fillStyle = '#fff4e4'; for (let i = -2; i <= 2; i++) for (const q of [-1, 1]) { g.beginPath(); g.ellipse(q * s * 0.52, i * s * 0.24, s * 0.16, s * 0.035, -q * 0.42, 0, 7); g.fill(); } };
    const flower = (s, a, col, col2) => { g.rotate(a); for (let i = 0; i < 5; i++) { g.save(); g.rotate(i * Math.PI * 2 / 5); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * 0.7, -s * 0.3, s * 0.55, -s * 1.1, 0, -s); g.bezierCurveTo(-s * 0.55, -s * 1.1, -s * 0.7, -s * 0.3, 0, 0); g.fill(); g.strokeStyle = col2; g.lineWidth = s * 0.03; g.beginPath(); for (const k of [-0.25, 0, 0.25]) { g.moveTo(0, -s * 0.1); g.quadraticCurveTo(k * s, -s * 0.5, k * s * 1.3, -s * 0.82); } g.stroke(); g.restore(); } g.fillStyle = col2; g.beginPath(); g.arc(0, 0, s * 0.16, 0, 7); g.fill(); g.strokeStyle = '#f3c85a'; g.lineWidth = s * 0.08; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.3, -s * 0.3, s * 0.35, -s * 0.75); g.stroke(); };
    const R = (i, j) => hash(i + 41, j + 13);
    for (let i = 0; i < 26; i++) at(R(i, 0) * W, R(i, 1) * W, () => leaf(95 + 55 * R(i, 2), R(i, 3) * 6.28, ['#6fa79a', '#4d8c86', '#8fbba2', '#d99a74'][i % 4]));
    for (let i = 0; i < 11; i++) at(R(i, 5) * W, ((i + 0.5) / 11) * W, () => flower(88 + 28 * R(i, 6), R(i, 7) * 6.28, ['#e0705a', '#ee9a72', '#d9584f'][i % 3], '#8f2f34'));
  }),
  // Thibodeaux: brushed flannel check
  lock: () => tex('lockc', () => { const W = 256, d = new Uint8Array(W * W * 4); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const u = (x + 0.5) / W, v = (y + 0.5) / W, h = HEIGHT.lock(u, v), k = Math.min(255, (0.34 + 0.72 * h + 0.16 * (vnoise(u, v, 40, 9) - 0.5)) * 255), i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = k; d[i + 3] = 255; } return finish(new THREE.DataTexture(d, W, W, THREE.RGBAFormat), true); }),
  flannel: () => canvasTex(512, 512, (g, W) => {
    g.fillStyle = '#b8a583'; g.fillRect(0, 0, W, W);
    const band = (p, w, c, a) => { g.globalAlpha = a; g.fillStyle = c; g.fillRect(p * W, 0, w * W, W); g.fillRect(0, p * W, W, w * W); };
    band(0.0, 0.42, '#8c2f22', 0.62); band(0.10, 0.05, '#e8d9b4', 0.5); band(0.27, 0.05, '#e8d9b4', 0.5); band(0.56, 0.12, '#2e2a2a', 0.5); band(0.80, 0.03, '#c98a2a', 0.7); band(0.86, 0.03, '#2e2a2a', 0.5);
    g.globalAlpha = 0.09; for (let i = 0; i < W; i += 4) { g.fillStyle = i & 4 ? '#000' : '#fff'; for (let j = -W; j < W; j += 8) g.fillRect(i, j + i, 4, 4); } g.globalAlpha = 1;
  }),
  // Sigrun: stranded yoke. One tile = 24 stitches; v is world height so bands land where they are drawn.
  nordic: () => canvasTex(384, 1920, (g, W, H) => {                 // 24 x 120 stitches; 0.24 m x 0.96 m (v 0.60..1.56)
    const s = W / 24, cr = '#ece2cf', nv = '#22364a', rd = '#a5332c', gy = '#7f8d96', px = (x, row, c) => { g.fillStyle = c; g.fillRect(mod(x, 24) * s, H - (row + 1) * s, s + 0.5, s + 0.5); };
    g.fillStyle = nv; g.fillRect(0, 0, W, H);
    for (let r = 0; r < 120; r++) for (let x = 0; x < 24; x++) if (r > 14 && r < 74 && r % 4 === 1 && (x + (r % 8 === 1 ? 0 : 3)) % 6 === 0) px(x, r, '#b9c3c8');    // "lice"
    const rows = (r0, art, c) => art.forEach((l, i) => { for (let x = 0; x < 24; x++) if (l[x % l.length] === '#') px(x, r0 + art.length - 1 - i, c); });
    const band = (a, b, c) => { for (let r = a; r < b; r++) for (let x = 0; x < 24; x++) px(x, r, c); };
    band(75, 76, cr); band(77, 78, rd); band(79, 80, cr);
    band(80, 95, cr);
    rows(81, ['.....#......', '#...###...#.', '##.#####.##.', '.##.###.##..', '..##.#.##...', '#..#####..#.', '###########.', '#..#####..#.', '..##.#.##...', '.##.###.##..', '##.#####.##.', '#...###...#.', '.....#......'], nv);
    band(95, 96, rd); band(97, 99, cr); band(99, 100, rd);
    rows(101, ['..##..', '.####.', '######', '.####.', '..##..'], cr); band(107, 108, rd); rows(109, ['#..', '.#.', '..#'], cr); band(113, 114, gy);
  }),
  // Mei: indigo happi, overlapping waves
  waves: () => canvasTex(512, 512, (g, W) => {
    g.fillStyle = '#2b3f66'; g.fillRect(0, 0, W, W); const n = 4, r = W / n / 2;
    for (let j = n * 2 + 2; j >= -1; j--) for (let i = -1; i <= n; i++) { const x = (i + (j & 1 ? 0.5 : 0)) * r * 2, y = W - j * r; for (const [k, c] of [[1, '#c9d4de'], [0.9, '#2b3f66'], [0.70, '#c9d4de'], [0.61, '#2b3f66'], [0.42, '#c9d4de'], [0.33, '#2b3f66'], [0.15, '#c9d4de']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fill(); } }
  }),
  fan: () => canvasTex(512, 512, (g, W) => {
    g.fillStyle = '#f1e6cc'; g.fillRect(0, 0, W, W); const c = W / 2;
    g.fillStyle = '#b8372f'; g.beginPath(); g.arc(c + 70, c - 80, 86, 0, 7); g.fill();
    g.strokeStyle = g.fillStyle = '#24344f'; g.lineCap = 'round';
    g.save(); g.translate(c - 20, c + 20); g.rotate(-0.5); g.beginPath(); g.moveTo(-150, 0); g.bezierCurveTo(-90, -75, 60, -70, 120, -8); g.lineTo(175, -58); g.quadraticCurveTo(160, 0, 178, 56); g.lineTo(120, 8); g.bezierCurveTo(60, 62, -90, 66, -150, 0); g.fill();
    g.fillStyle = '#f1e6cc'; g.beginPath(); g.arc(-108, -12, 9, 0, 7); g.fill(); g.strokeStyle = '#f1e6cc'; g.lineWidth = 4; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(-70 + i * 30, 0, 26, -1, 1); g.stroke(); } g.restore();
    g.lineWidth = 9; for (let i = 0; i < 3; i++) { g.beginPath(); for (let x = 60; x <= W - 60; x += 6) g.lineTo(x, 400 + i * 26 + Math.sin(x * 0.045 + i) * 9); g.stroke(); }
  }),
  chart: () => canvasTex(512, 512, (g, W) => {
    g.fillStyle = '#e9dcb8'; g.fillRect(0, 0, W, W); g.strokeStyle = '#6f8796'; g.lineWidth = 1.5; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, W); g.moveTo(0, i * 64); g.lineTo(W, i * 64); g.stroke(); }
    g.lineWidth = 3; for (let k = 0; k < 4; k++) { g.beginPath(); for (let a = 0; a < 6.3; a += 0.1) { const r = 40 + k * 26 + 14 * Math.sin(a * 3 + k); g.lineTo(200 + Math.cos(a) * r * 1.4, 260 + Math.sin(a) * r); } g.closePath(); if (!k) { g.fillStyle = '#c9b27a'; g.fill(); } g.stroke(); }
  }),
};
const strands = () => tex('strands', () => {
  // four card columns of fine strands in small locks; alpha thins toward the tips
  const W = 512, H = 512, d = new Uint8Array(W * H * 4), A = new Float32Array(W * H), S = new Float32Array(W * H), cw = W / 4;
  for (let c = 0; c < 4; c++) for (let k = 0; k < 96; k++) {
    const lock = Math.floor(hash(k + c * 97, 1) * 7), lx = (lock + 0.5) / 7, x0 = 0.05 + 0.90 * hash(k + c * 53, 2), len = 0.62 + 0.40 * hash(k + c * 31, 3), sh = 0.55 + 0.45 * hash(k + c * 71, 4), r0 = 1.0 + 0.8 * hash(k + c * 11, 5), p = hash(k + c * 5, 6) * 6.28, wob = 0.012 + 0.03 * hash(k + c * 7, 7), st = 0.03 * hash(k + c * 3, 8);
    for (let y = 0; y < H; y++) {
      const t = (y + 0.5) / H; if (t < st || t > len) continue; const pull = 0.45 * t * t, x = (x0 * (1 - pull) + lx * pull + Math.sin(t * 7 + p) * wob * t) * cw, r = r0 * (1 - 0.75 * smooth(len - 0.4, len, t)) * smooth(st, st + 0.02, t);
      for (let i = Math.floor(x - r - 1); i <= x + r + 1; i++) { if (i < 1 || i >= cw - 1) continue; const q = Math.min(1, Math.max(0, r + 0.5 - Math.abs(i + 0.5 - x))); if (q <= 0) continue; const o = y * W + c * cw + i, u = sh * (1 - 0.25 * Math.abs(i + 0.5 - x) / (r + 0.5)); S[o] = S[o] * (1 - q) + u * q; A[o] = Math.max(A[o], q); }
    }
  }
  // bleed the strand shade into the gaps so mips do not go dark
  for (let i = 0; i < W * H; i++) { const v = A[i] > 0.02 ? S[i] / 1 : 0.62; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.min(255, (A[i] > 0.02 ? v * Math.min(1, A[i]) + 0.62 * (1 - Math.min(1, A[i])) : 0.62) * 255); d[i * 4 + 3] = A[i] * 255; }
  const m = finish(new THREE.DataTexture(d, W, H, THREE.RGBAFormat), true); m.wrapT = THREE.ClampToEdgeWrapping; return m;
});

// The baked face: painted skin colour, and a height map (pores, fine lines, lip grooves) turned into normals here.
// Both are laid round the head on a cylinder: u = angle, v = height.
export async function faceMaps(cBytes, hBytes, M) {
  const read = async b => { const bm = await createImageBitmap(new Blob([b], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0); bm.close?.(); return g.getImageData(0, 0, c.width, c.height); };
  const [C, H] = await Promise.all([read(cBytes), read(hBytes)]), W = C.width, h = C.height, cd = new Uint8Array(W * h * 4), nd = new Uint8Array(W * h * 4);
  for (let y = 0; y < h; y++) cd.set(C.data.subarray((h - 1 - y) * W * 4, (h - y) * W * 4), y * W * 4);
  const at = (x, y) => H.data[((h - 1 - Math.min(h - 1, Math.max(0, y))) * W + Math.min(W - 1, Math.max(0, x))) * 4] / 255, k = M.hr / 1000 / ((M.y[1] - M.y[0]) / h);
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, nx = (at(x - 1, y) - at(x + 1, y)) * k, ny = (at(x, y - 1) - at(x, y + 1)) * k, n = 1 / Math.hypot(nx, ny, 1); nd[i] = (nx * n * 0.5 + 0.5) * 255; nd[i + 1] = (ny * n * 0.5 + 0.5) * 255; nd[i + 2] = (n * 0.5 + 0.5) * 255; nd[i + 3] = at(x, y) * 255; }
  const mk = (d, srgb) => { const t = finish(new THREE.DataTexture(d, W, h, THREE.RGBAFormat), srgb); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
  return { c: mk(cd, true), n: mk(nd, false) };
}

// ---------------------------------------------------------------- shader patch
const uTime = { value: 0 };
const LPP = THREE.ShaderChunk.lights_physical_pars_fragment;
function patch(m, kind, own = {}) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aX; varying vec2 vX; varying vec3 vRest; varying vec3 vRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvX = aX; vRest = position; vRestN = normal;');
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vX; varying vec3 vRest; varying vec3 vRestN; uniform sampler2D uDetail; uniform mat3 normalMatrix; uniform vec4 uSpot; vec3 gSoftN; vec3 h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { float ao = vX.x; vec3 aoc = pow(vec3(ao), ${kind === 'skin' ? 'vec3(1.0, 1.22, 1.32)' : 'vec3(1.0)'}); reflectedLight.indirectDiffuse *= aoc; ${kind === 'skin' ? '{ vec3 irr = reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(.02)); reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(2.45, 1.58, 1.04), smoothstep(0., .55, (irr.b - irr.r) / max(irr.b, 1e-4))); } // blue skylight alone turns skin grey: light bounced off the ground and through the flesh warms it' + '\n' : ''}reflectedLight.indirectSpecular *= ${kind === 'skin' ? 'smoothstep(0.25, 0.95, ao)' : 'ao * ao'};
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= smoothstep(0.35, 0.95, ao); clearcoatSpecularDirect *= smoothstep(0.35, 0.8, ao);
          #endif
          #ifdef USE_SHEEN
            sheenSpecularIndirect *= ao * ao; sheenSpecularDirect *= smoothstep(0.15, 0.8, ao);
          #endif
           reflectedLight.directDiffuse *= mix(vec3(1.0), aoc, 0.45); reflectedLight.directSpecular *= smoothstep(0.15, 0.75, ao); }`);
    if (kind === 'skin') {
      sh.uniforms.uDetail = { value: nrm('skin', 512, 2.2) }; sh.uniforms.uSpot = { value: own.spot || new THREE.Vector4() };
      if (own.face) { Object.assign(sh.uniforms, { uFaceC: { value: own.face.c }, uFaceN: { value: own.face.n }, uFace: { value: own.faceBox } }); f = '#define FACE_MAP\nuniform sampler2D uFaceC, uFaceN; uniform vec4 uFace; uniform vec2 uFaceS;\n' + f; sh.uniforms.uFaceS = { value: own.faceS }; }
      f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vX.y + 0.02, 0.2, 0.9);')
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          float crease = smoothstep(0.35, 0.85, length(vNormal)); // where the lips or lids meet, opposite normals cancel out
          normal = normalize(mix(normalize(vViewPosition), dot(vNormal, vNormal) > 1e-4 ? normal : normalize(vViewPosition), crease));`)
        .replace('#include <opaque_fragment>', 'outgoingLight = clamp(outgoingLight * mix(0.25, 1.0, crease), vec3(0.0), vec3(20.0));\n#include <opaque_fragment>')
        .replace('#include <normal_fragment_maps>', `
          { vec3 w = pow(abs(normalize(vRestN)), vec3(4.0)); w /= w.x + w.y + w.z; vec3 q = vRest * 26.0;
            vec4 tx = texture2D(uDetail, q.zy), ty = texture2D(uDetail, q.xz), tz = texture2D(uDetail, q.xy);
            vec3 g = w.x * vec3(0.0, tx.y - .5, tx.x - .5) + w.y * vec3(ty.x - .5, 0.0, ty.y - .5) + w.z * vec3(tz.x - .5, tz.y - .5, 0.0);
            float hh = dot(w, vec3(tx.a, ty.a, tz.a)); float amt = smoothstep(0.30, 0.46, vX.y) * 0.8 + 0.2; gSoftN = normal; float fm = 0.0;
            #ifdef FACE_MAP
              vec3 fq = vRest / uFaceS.x; float fz = fq.z - uFaceS.y, fth = atan(fq.x, fz); vec2 fuv = vec2(fth / uFace.x * .5 + .5, (fq.y - uFace.y) / (uFace.z - uFace.y)); vec3 fU = normalize(vec3(fz, 0.0, -fq.x));
              fm = smoothstep(1.0, .90, abs(fth) / uFace.x) * smoothstep(0.0, .06, fuv.y) * smoothstep(1.0, .95, fuv.y) * smoothstep(-.25, .10, dot(normalize(vRestN), vec3(fU.z * -1.0, 0.0, fU.x)));
              vec3 fc = texture2D(uFaceC, fuv).rgb; vec4 fn = texture2D(uFaceN, fuv); vec2 fs = (fn.xy - .5) / max(fn.z - .5, .1); diffuseColor.rgb = mix(diffuseColor.rgb, fc, fm); amt *= 1.0 - .65 * fm;
              normal = normalize(normal + (normalize(normalMatrix * fU) * fs.x + normalize(normalMatrix * vec3(0.0, 1.0, 0.0)) * fs.y) * fm); roughnessFactor += fm * clamp((.5 - fn.a) * .9, -.05, .22);
            #endif
            normal = normalize(normal + normalize(normalMatrix * vec3(1.0, 0.0, 0.0)) * g.x * amt * .8 + normalize(normalMatrix * vec3(0.0, 1.0, 0.0)) * g.y * amt * .8 + normalize(normalMatrix * vec3(0.0, 0.0, 1.0)) * g.z * amt * .8);
            diffuseColor.rgb *= mix(1.0, 0.80 + 0.32 * hh, 0.65 * amt); roughnessFactor += (0.6 - hh) * 0.22;
            if (uSpot.w > 0.0 && fm < .99) { vec3 fp = vRest * 260.0, fi = floor(fp), ff = fp - fi; float fk = 0.0; for (int i = 0; i < 8; i++) { vec3 o = vec3(i & 1, (i >> 1) & 1, i >> 2) * sign(ff - .5) ; vec3 c = fi + o, r = h3(c); float d = length(o + .2 + .6 * r - ff), s = r.x * r.y; fk = max(fk, smoothstep(.12 + .52 * s, .02 + .2 * s, d) * (.35 + .65 * r.z) * step(.45, r.y)); }
              float reg = smoothstep(-.03, .05, vRest.z) * .75 + .25; diffuseColor.rgb = mix(diffuseColor.rgb, uSpot.rgb, clamp(fk * uSpot.w * reg * .62, 0., .8) * (1.0 - fm)); } }`)
        .replace('#include <lights_physical_pars_fragment>', LPP.replace('reflectedLight.directDiffuse += irradiance *', `
          // light bleeds under the skin: red sees a softened surface and wraps furthest, blue sees every pore
          vec3 ndl = mix(vec3(dot(geometryNormal, directLight.direction)), vec3(dot(gSoftN, directLight.direction)), vec3(.80, .45, .25)), wr = vec3(0.24, 0.11, 0.07);
          vec3 sss = max((ndl + wr) / (1.0 + wr), 0.0); sss = sss * sss * (1.0 + wr) * 0.45 + sss * 0.55;
          reflectedLight.directDiffuse += sss * directLight.color *`));
    } else if (kind === 'cloth') {
      // hem stitching from the distance-to-edge attribute, plus fuzz at grazing angles
      f = f.replace('#include <color_fragment>', `#include <color_fragment>
          { float e = vX.y * 64.0; if (e > 0.01 && e < 14.0) { float ln = exp(-pow((e - 8.5) / 0.55, 2.0)); diffuseColor.rgb *= 1.0 - 0.22 * ln - 0.10 * exp(-pow((e - 10.0) / 1.0, 2.0)); } }`)
        .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * (reflectedLight.indirectDiffuse + 0.25 * reflectedLight.directDiffuse) * 0.9;\n#include <opaque_fragment>');
    } else if (kind === 'hair') {
      // two shifted strand highlights along the ribbon direction
      f = f.replace('#include <opaque_fragment>', `
          { vec3 T = normalize(dFdx(vViewPosition) * dFdy(vMapUv.y) - dFdy(vViewPosition) * dFdx(vMapUv.y) + vec3(1e-5)); T = normalize(cross(cross(normal, T), normal) + 1e-5); vec3 V = normalize(vViewPosition);
            #if NUM_DIR_LIGHTS > 0
            vec3 Hh = normalize(directionalLights[0].direction + V); float th = dot(T, Hh), s1 = sqrt(max(0.0, 1.0 - th * th));
            float nl = smoothstep(-0.25, 0.6, dot(normal, directionalLights[0].direction)) * pow(sampledDiffuseColor.r, 1.6) * 2.2; outgoingLight += directionalLights[0].color * nl * vX.x * (pow(s1, 70.0) * 0.05 + pow(s1, 14.0) * 0.10 * diffuseColor.rgb);
            #endif
          }
          #include <opaque_fragment>`);
    }
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'vendor-' + kind + (own.face ? '-face' : ''); m.userData.shared = true; return m;
}
const mats = new Map();
// name -> [height, texture size, normal strength, tile size in metres, material params, print, print tile]
const FAB = {
  cotton: ['weave', 256, 1.2, 0.022, { roughness: 0.92 }], linen: ['weave', 256, 2.2, 0.032, { roughness: 0.95 }], denim: ['twill', 256, 1.8, 0.030, { roughness: 0.9 }], canvas: ['weave', 256, 2.6, 0.040, { roughness: 0.93 }],
  tropic: ['weave', 256, 1.2, 0.024, { roughness: 0.88 }, 'tropic', [0.42, 0.42]], flannel: ['twill', 256, 1.0, 0.026, { roughness: 0.96 }, 'flannel', [0.15, 0.15]],
  nordic: ['knit', 512, 2.6, 0.12, { roughness: 1 }, 'nordic', [0.24, 0.96], [0, -0.60 / 0.96]], knit: ['knit', 512, 2.6, 0.10, { roughness: 1 }], rib: ['rib', 512, 3.0, 0.10, { roughness: 1 }],
  waves: ['weave', 256, 1.6, 0.026, { roughness: 0.9 }, 'waves', [0.20, 0.20]], leather: ['leather', 512, 1.8, 0.09, { roughness: 0.55 }], straw: ['straw', 512, 3.4, 0.085, { roughness: 0.8 }], rope: ['rope', 256, 2.5, 0.03, { roughness: 0.95 }],
  wood: ['wood', 512, 2.4, 0.16, { roughness: 0.75 }], paint: ['metal', 256, 0.8, 0.15, { roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.2 }], metal: ['metal', 256, 0.8, 0.12, { roughness: 0.32, metalness: 1 }], brass: ['metal', 256, 0.8, 0.12, { roughness: 0.34, metalness: 1 }],
  lock: ['lock', 256, 2.6, 0.024, { roughness: 0.6, envMapIntensity: 0.6 }, 'lock', [0.024, 0.10]], fleece: ['fleece', 256, 3.2, 0.034, { roughness: 1 }],
  shell: ['metal', 256, 0.6, 0.2, { roughness: 0.3, clearcoat: 0.6 }], rubber: ['metal', 256, 0.5, 0.1, { roughness: 0.55 }], fan: ['weave', 256, 0.5, 0.05, { roughness: 0.8 }, 'fan', [1, 1]], chart: ['weave', 256, 0.4, 0.05, { roughness: 0.85 }, 'chart', [0.3, 0.3]],
};
export function vendorMaterial(name, own) {
  const key = name === 'skin' && own ? 'skin_' + own.id : name;
  if (mats.has(key)) return mats.get(key);
  let m;
  if (name === 'skin') m = patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, specularIntensity: 0.75 }), 'skin', own && { spot: new THREE.Vector4(...new THREE.Color().setRGB(...own.spot, THREE.SRGBColorSpace).toArray(), own.spots), face: own.face, faceBox: own.maps && new THREE.Vector4(own.maps.th, own.maps.y[0], own.maps.y[1], 0), faceS: own.maps && new THREE.Vector2(own.scale, own.maps.zc) });
  else if (name === 'hair') { m = new THREE.MeshStandardMaterial({ vertexColors: true, map: strands(), alphaTest: 0.30, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.62, envMapIntensity: 0.6 }); patch(m, 'hair'); }
  else if (name === 'fur') { m = new THREE.MeshStandardMaterial({ vertexColors: true, map: strands(), alphaTest: 0.30, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.95 }); patch(m, 'fur'); }
  else if (name === 'lash') m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }), 'plain'); // single hairs: brows, lashes, short beard
  else if (name === 'glass') m = patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.06, transparent: true, opacity: 0.62, clearcoat: 1, side: THREE.FrontSide }), 'plain');
  else if (name === 'lens') m = patch(new THREE.MeshPhysicalMaterial({ color: 0x14181a, roughness: 0.05, metalness: 0.4, clearcoat: 1 }), 'plain');
  else {
    const [h, size, str, tile, pr, print, ptile, off] = FAB[name] || FAB.cotton, n = nrm(h, size, str), nm = tex(`nt_${h}_${tile}`, () => { const c = n.clone(); c.repeat.set(1 / tile, 1 / tile); c.userData.shared = true; c.needsUpdate = true; return c; });
    const o = { vertexColors: true, normalMap: nm, ...pr };
    if (print) { o.map = tex('p_' + print, PRINT[print]); o.map.repeat.set(1 / ptile[0], 1 / ptile[1]); if (off) o.map.offset.set(...off); }
    m = patch(new (pr.clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)(o), ['leather', 'wood', 'paint', 'metal', 'brass', 'shell', 'rubber', 'straw', 'rope', 'lock'].includes(name) ? 'plain' : 'cloth');
  }
  m.userData.shared = true; m.name = 'vendor_' + name; mats.set(key, m); return m;
}
// eyeball seen down +Z: iris fibres, limbus, veins; wet clear coat on top
export function eyeMaterial(e) {
  const key = 'eye' + JSON.stringify(e); if (mats.has(key)) return mats.get(key);
  const c = s => new THREE.Color(s), u = { uI: { value: c(e.iris) }, uJ: { value: c(e.iris2) }, uS: { value: c(e.sclera || '#efe7de') }, uGlint: { value: 0.55 } };
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, specularIntensity: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = normalize(position);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vE; uniform vec3 uI, uJ, uS; uniform float uGlint; float eh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float en(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(eh(i), eh(i + vec2(1, 0)), f.x), mix(eh(i + vec2(0, 1)), eh(i + 1.), f.x), f.y); }`)
      .replace('#include <color_fragment>', `
        { vec3 d = normalize(vE); float r = length(d.xy), a = atan(d.y, d.x); if (d.z < 0.) r = 2.; float ir = 0.475, pu = 0.17;
          float ve = smoothstep(.72, .98, en(vec2(a * 7., r * 5.)) * .6 + en(vec2(a * 23. + r * 6., r * 14.)) * .5) * smoothstep(.55, 1., r);
          vec3 sc = mix(uS, uS * vec3(.93, .72, .62), smoothstep(.62, 1.05, r) * .55); sc = mix(sc, vec3(.55, .16, .10), ve * .42); sc *= 1. - .30 * smoothstep(.25, .75, d.y);
          float fb = en(vec2(a * 26., r * 5.)) * .55 + en(vec2(a * 60., r * 9.)) * .45, k = (r - pu) / (ir - pu); vec3 ic = mix(uJ, uI, clamp(fb * 1.25 + .15 - .35 * smoothstep(.72, 1., k), 0., 1.)); ic = mix(ic, uI * 1.12 + .01, .35 * exp(-pow((k - .28) / .14, 2.)) * fb);
          ic *= 1. - .72 * smoothstep(.78, 1.02, k); ic *= mix(.55, 1.25, smoothstep(.35, -.45, d.y / ir)); ic = mix(vec3(.006), ic, smoothstep(pu - .012, pu + .02, r + (fb - .5) * .015));
          diffuseColor.rgb = mix(ic, sc * vec3(.66, .62, .58), smoothstep(ir - .03, ir + .045, r)); }`)
      .replace('#include <aomap_fragment>', `{ vec3 d = normalize(vE); float o = smoothstep(.50, -.02, d.y) * smoothstep(-.80, -.25, d.y) * smoothstep(1.05, .50, abs(d.x)); o = mix(.24, 1., o); reflectedLight.directDiffuse *= o; reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= .5;
        // the lit sky in a wet eye: a soft window high on the cornea, as bright as the light falling on the face
        vec3 Vv = normalize(vViewPosition), Rr = reflect(-Vv, normalize(vNormal)); float cl = smoothstep(.945, .985, dot(Rr, normalize(vec3(-.40, .40, .82)))) + .22 * smoothstep(.93, .98, dot(Rr, normalize(vec3(.55, -.35, .75))));
        float gl = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(.33)); reflectedLight.directSpecular += vec3(1., .98, .94) * cl * smoothstep(.75, .35, length(d.xy)) * step(0., d.z) * min(uGlint * (.18 + 2.2 * gl), .85); }`);
  };
  m.customProgramCacheKey = () => 'vendor-eye2'; m.userData.shared = true; mats.set(key, m); return m;
}
// the upper lid when it closes: skin sunk in the socket, fine creases above, a lash line along its edge (y = 0)
export function lidMaterial(rgb) {
  const key = 'lid' + rgb.join(); if (mats.has(key)) return mats.get(key);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace), roughness: 0.62, envMapIntensity: 0.35 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;')
      .replace('#include <color_fragment>', `diffuseColor.rgb *= 1. - .16 * smoothstep(.3, 1., sin(vL.y * 46. + sin(vL.x * 9.) * .7)) * smoothstep(.25, .55, vL.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .007, .005), smoothstep(.185, .10, vL.y + .02 * sin(vL.x * 60.)) * .92); diffuseColor.rgb *= vec3(.84, .77, .74);`)
      .replace('#include <aomap_fragment>', `{ float o = mix(.34, .92, smoothstep(.76, .42, vL.y) * smoothstep(.95, .45, abs(vL.x))); reflectedLight.indirectDiffuse *= o; reflectedLight.directDiffuse *= mix(.55, 1., o); reflectedLight.indirectSpecular *= o * .5; reflectedLight.directSpecular *= .6; }`);
  };
  m.customProgramCacheKey = () => 'vendor-lid'; m.userData.shared = true; mats.set(key, m); return m;
}
// steam off a hot mug: a soft drifting wisp on a plane that turns to the camera
let steamMat;
export function steamMaterial() {
  if (steamMat) return steamMat;
  steamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: uTime },
    vertexShader: `varying vec2 u; void main() { u = uv; vec4 c = modelMatrix * vec4(0., 0., 0., 1.); vec3 f = cameraPosition - c.xyz; vec3 r = normalize(vec3(f.z, 0., -f.x) + 1e-5); gl_Position = projectionMatrix * viewMatrix * vec4(c.xyz + r * position.x + vec3(0., position.y, 0.), 1.); }`,
    fragmentShader: `varying vec2 u; uniform float uT; float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      void main() { float y = u.y, w = (n(vec2(y * 2.5 - uT * .5, 3.)) - .5) * .7 * y; float x = (u.x - .5 + w * .6) * mix(3.2, 2.0, y); float a = exp(-x * x * 3.) * smoothstep(0., .12, y) * smoothstep(1., .25, y);
        a *= smoothstep(.30, .85, n(vec2(u.x * 5. + w * 3., y * 5. - uT * 1.1)) * .6 + n(vec2(u.x * 11., y * 9. - uT * 1.9)) * .5); gl_FragColor = vec4(vec3(.93, .95, .98), a * .42);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  steamMat.userData.shared = true; return steamMat;
}
export { uTime };
