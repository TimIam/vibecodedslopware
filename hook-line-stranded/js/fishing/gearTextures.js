// The gear texture painters, without three.js, so a worker can run them (gearWorker.js).

const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n;
const sm = t => t * t * (3 - 2 * t);
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// tileable value noise: x,y in cells, px,py = period in cells
function vn(x, y, px, py, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
  const x0 = mod(xi, px), x1 = mod(xi + 1, px), y0 = mod(yi, py), y1 = mod(yi + 1, py);
  return mix(mix(hash(x0, y0, s), hash(x1, y0, s), fx), mix(hash(x0, y1, s), hash(x1, y1, s), fx), fy);
}
function fbm(u, v, px, py, s, oct = 4, gain = 0.5) {
  let a = 1, n = 0, w = 0;
  for (let i = 0; i < oct; i++) { n += a * vn(u * px, v * py, px, py, s + i * 17); w += a; a *= gain; px *= 2; py *= 2; }
  return n / w;
}
// tileable cell noise -> [f1, f2, id]
const cellOut = [0, 0, 0];
function cells(u, v, px, py, s) {
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y); let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = mod(xi + i, px), cy = mod(yi + j, py), dx = xi + i + hash(cx, cy, s) - x, dy = yi + j + hash(cx, cy, s + 5) - y, d = Math.hypot(dx, dy);
    if (d < f1) { f2 = f1; f1 = d; id = hash(cx, cy, s + 9); } else if (d < f2) f2 = d;
  }
  cellOut[0] = f1; cellOut[1] = f2; cellOut[2] = id; return cellOut;
}

// paint(u, v, o): fill o.r o.g o.b (sRGB 0..1), o.h (height), o.k (roughness 0..1)
function bake(w, h, strength, paint) {
  const H = new Float32Array(w * h), C = new Uint8Array(w * h * 4), R = new Uint8Array(w * h * 4), N = new Uint8Array(w * h * 4), o = {};
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    o.r = o.g = o.b = 1; o.h = 0; o.k = 0.5; paint(x / w, y / h, o);
    H[i] = o.h; const j = i * 4;
    C[j] = clamp(o.r) * 255; C[j + 1] = clamp(o.g) * 255; C[j + 2] = clamp(o.b) * 255; C[j + 3] = 255;
    R[j] = 255; R[j + 1] = clamp(o.k) * 255; R[j + 2] = 255; R[j + 3] = 255;
  }
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const dx = (H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w]) * strength, dy = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * strength;
    const l = 1 / Math.hypot(dx, dy, 1), j = i * 4;
    N[j] = (-dx * l * 0.5 + 0.5) * 255; N[j + 1] = (-dy * l * 0.5 + 0.5) * 255; N[j + 2] = (l * 0.5 + 0.5) * 255; N[j + 3] = 255;
  }
  return { w, h, C, R, N };
}
const rgb = (o, c, k = 1) => { o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k; };
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const hex = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

// ---- texture recipes: [width, height, normal strength, painter]
const TEX = {
  driftwood: () => [256, 1024, 3.2, (u, v, o) => { // around, along
    // sun-silvered wood: fine broken fibres, small checks along the grain, sandy patches. Little contrast, no gloss
    const warp = fbm(u, v, 3, 3, 5, 3) * 0.16, g = fbm(u + warp, v, 20, 9, 11, 4, 0.55), f = fbm(u + warp, v, 72, 40, 31, 3), h = vn((u + warp) * 90, v * 300, 90, 300, 17), blot = fbm(u, v, 3, 7, 91, 4);
    const crack = step(0.66, 0.74, fbm(u + warp, v, 24, 7, 77, 3)) * step(0.35, 0.6, fbm(u, v, 4, 9, 8, 2));
    let c = mix3([0.50, 0.41, 0.31], [0.70, 0.62, 0.51], step(0.2, 0.8, g * 0.55 + f * 0.45)); c = mix3(c, [0.57, 0.545, 0.50], step(0.35, 0.7, blot) * 0.7);
    rgb(o, c, (0.80 + 0.22 * f + 0.12 * h) * (1 - crack * 0.6)); o.h = g * 0.5 + f * 0.55 + h * 0.22 - crack * 1.3; o.k = 0.92;
  }],
  bamboo: () => [256, 1024, 1.1, (u, v, o) => {
    const f = fbm(u, v, 48, 3, 3, 3), b = fbm(u, v, 4, 6, 21, 4), spot = step(0.70, 0.80, fbm(u, v, 14, 60, 8, 3));
    let c = mix3([0.74, 0.56, 0.24], [0.86, 0.73, 0.42], b); c = mix3(c, [0.58, 0.60, 0.28], step(0.52, 0.8, fbm(u, v, 3, 3, 40, 3)) * 0.55);
    rgb(o, c, (0.84 + 0.22 * f) * (1 - spot * 0.5)); o.h = f * 0.5; o.k = 0.34 + 0.2 * f + spot * 0.2;
  }],
  cork: (dark = 0) => [512, 512, 2.0, (u, v, o) => {
    const n = fbm(u, v, 5, 5, 3 + dark, 5), g = fbm(u, v, 48, 48, 13, 3), [f1, f2, id] = cells(u, v, 30, 30, 4 + dark), pitN = fbm(u, v, 30, 12, 31 + dark, 4), speck = fbm(u, v, 70, 60, 81, 2);
    const pit = step(0.645, 0.70, pitN), streak = step(0.70, 0.74, speck), seam = step(0.10, 0, f2 - f1);
    let c = mix3([0.76, 0.58, 0.38], [0.87, 0.71, 0.51], n * 0.6 + id * 0.4); if (dark) c = mix3([0.30, 0.17, 0.09], [0.84, 0.64, 0.40], step(0.15, 0.85, id));
    c = mix3(c, [0.40, 0.24, 0.13], Math.max(pit * 0.8, streak * 0.45)); rgb(o, c, (0.92 + 0.12 * g) * (1 - 0.06 * seam));
    o.h = n * 0.3 + g * 0.3 - pit * 0.8 - streak * 0.35 - 0.06 * seam; o.k = 0.74 + 0.15 * g;
  }],
  eva: () => [256, 256, 2.2, (u, v, o) => { const [f1, , id] = cells(u, v, 40, 40, 6), n = fbm(u, v, 4, 4, 9, 3), g = 0.78 + 0.3 * f1 + 0.1 * (n - 0.5); rgb(o, [g, g, g]); o.h = -step(0.55, 0.05, f1) * (0.4 + id * 0.8); o.k = 0.82 + 0.12 * n; }],
  eva_knurl: () => [256, 256, 3.0, (u, v, o) => { const a = Math.abs(mod((u + v) * 12, 1) - 0.5) * 2, b = Math.abs(mod((u - v) * 12, 1) - 0.5) * 2, d = step(0.0, 0.28, Math.min(a, b)), n = fbm(u, v, 40, 40, 9, 2); const g = 0.45 + 0.5 * d + 0.12 * n; rgb(o, [g, g, g]); o.h = d * 1.6 + n * 0.3; o.k = 0.8; }],
  carbon: () => [256, 256, 1.2, (u, v, o) => { // 2x2 twill
    const n = 8, x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y), over = mod(xi + yi, 4) < 2, fx = x - xi, fy = y - yi, t = over ? fx : fy, s = over ? fy : fx;
    const bulge = Math.sin(Math.PI * t), fib = 0.88 + 0.18 * vn((over ? fx : fy) * 9 + xi * 9, (over ? yi : xi), 72, n, 3), g = (over ? 0.62 : 0.24) * fib * (0.6 + 0.5 * bulge) * (0.85 + 0.2 * Math.sin(Math.PI * s));
    rgb(o, [g, g, g * 1.02]); o.h = bulge * 0.7; o.k = over ? 0.28 : 0.4;
  }],
  thread: () => [64, 256, 2.6, (u, v, o) => { const p = v * 32, r = Math.abs(Math.sin(p * Math.PI)), n = fbm(u, v, 6, 32, 5, 2), tw = 0.5 + 0.5 * Math.sin((u * 24 + p) * 6.283); const g = 0.62 + 0.34 * r + 0.1 * n - 0.06 * tw; rgb(o, [g, g, g]); o.h = r * 1.4 + tw * 0.15; o.k = 0.42; }],
  twine: () => [128, 256, 5.0, (u, v, o) => { const p = v * 8, r = Math.sqrt(Math.abs(Math.sin(p * Math.PI))), tw = 0.5 + 0.5 * Math.sin((u * 26 + p * 1.0) * 6.283), f = fbm(u, v, 40, 60, 5, 3), id = hash(Math.floor(p) % 8, 0, 3); const g = (0.34 + 0.6 * r) * (0.8 + 0.22 * tw) * (0.78 + 0.35 * f) * (0.88 + 0.2 * id); rgb(o, [g, g * 0.86, g * 0.62]); o.h = r * 1.6 + tw * 0.55 * r + f * 0.5; o.k = 0.9; }],
  leather: () => [512, 512, 2.4, (u, v, o) => { const [f1, f2] = cells(u, v, 46, 46, 8), n = fbm(u, v, 5, 5, 3, 5), e = step(0.16, 0.0, f2 - f1), sc = step(0.70, 0.76, fbm(u, v, 5, 30, 71, 4)); const g = 0.72 + 0.42 * n - 0.22 * e - sc * 0.1; rgb(o, [g, g, g]); o.h = -e * 0.8 + f1 * 0.3 + n * 0.7; o.k = 0.44 + 0.25 * n + e * 0.12; }],
  wool: () => [256, 256, 3.4, (u, v, o) => { // knitted rows
    const n = 14, x = u * n, y = v * n, xi = Math.floor(x), fx = x - xi - 0.5, yy = y + Math.abs(fx) * 1.1, r = Math.abs(Math.sin(yy * Math.PI)), side = 1 - Math.abs(Math.abs(fx) - 0.25) * 3.2, f = fbm(u, v, 60, 60, 4, 3);
    const h = clamp(r * 0.7 + 0.3) * clamp(side + 0.35), g = 0.42 + 0.5 * h + 0.24 * (f - 0.5); rgb(o, [g, g, g]); o.h = h * 1.6 + f * 0.7; o.k = 0.95; }],
  rattan: () => [256, 256, 4.0, (u, v, o) => { const n = 10, y = v * n, yi = Math.floor(y), fy = y - yi, r = Math.sqrt(Math.sin(fy * Math.PI)), f = fbm(u, v, 5, 90, 5, 3), id = hash(yi, 0, 9); const c = mix3([0.62, 0.40, 0.18], [0.86, 0.66, 0.36], id * 0.5 + f * 0.6); rgb(o, c, 0.36 + 0.68 * r); o.h = r * 1.8 + f * 0.25; o.k = 0.36 + 0.2 * f; }],
  metal: () => [512, 512, 0.55, (u, v, o) => { // fine blasted, light handling marks
    const n = fbm(u, v, 90, 90, 3, 2), b = fbm(u, v, 4, 4, 13, 4), s1 = step(0.80, 0.84, fbm(u + v * 0.3, v, 3, 90, 17, 2)), s2 = step(0.80, 0.84, fbm(u, v - u, 80, 3, 27, 2)); const g = 0.93 + 0.07 * b + 0.05 * (s1 + s2); rgb(o, [g, g, g]); o.h = n * 0.5 - (s1 + s2) * 0.8; o.k = 0.50 + 0.16 * b + 0.06 * n - 0.12 * (s1 + s2); }],
  turned: () => [256, 512, 0.7, (u, v, o) => { const n = vn(u * 3, v * 240, 3, 240, 3), m = vn(u * 2, v * 60, 2, 60, 9); const g = 0.9 + 0.1 * n; rgb(o, [g, g, g]); o.h = n + m * 0.4; o.k = 0.42 + 0.22 * m + 0.1 * n; }],
  rust: () => [512, 512, 3.4, (u, v, o) => {
    const n = fbm(u, v, 6, 6, 3, 6, 0.6), m = fbm(u, v, 30, 30, 13, 4), bare = step(0.54, 0.62, fbm(u, v, 5, 5, 41, 5, 0.6)), pit = step(0.62, 0.70, m);
    let c = mix3([0.36, 0.17, 0.085], [0.72, 0.38, 0.17], n * 0.7 + m * 0.4); c = mix3(c, [0.74, 0.42, 0.18], step(0.6, 0.75, m) * 0.5); c = mix3(c, [0.56, 0.53, 0.49], bare * 0.85);
    rgb(o, c, 0.8 + 0.35 * m); o.h = n * 1.2 + m - pit * 0.6 - bare * 0.7; o.k = mix(0.9, 0.52, bare * 0.8); }],
  wood: () => [256, 512, 1.8, (u, v, o) => { const w = fbm(u, v, 2, 2, 3, 3), r = Math.abs(Math.sin((u * 5 + w * 2.2) * Math.PI * 2)), p = step(0.6, 0.72, fbm(u, v, 80, 8, 9, 3)); rgb(o, mix3([0.40, 0.24, 0.12], [0.66, 0.44, 0.25], r * 0.6 + w * 0.4), 1 - p * 0.4); o.h = r * 0.3 - p * 0.9; o.k = 0.5 + 0.2 * p; }],
  cloth: () => [256, 256, 3.0, (u, v, o) => { const n = 44, x = u * n, y = v * n, ov = (Math.floor(x) + Math.floor(y)) % 2, a = Math.sin((x % 1) * Math.PI), b = Math.sin((y % 1) * Math.PI), f = fbm(u, v, 6, 6, 3, 4), sl = vn(u * 4, y, 4, n, 8); const h = ov ? a * 0.6 + b : b * 0.6 + a, g = 0.60 + 0.20 * h + 0.2 * (f - 0.5) + 0.12 * (sl - 0.5); rgb(o, [g, g, g]); o.h = h; o.k = 0.92; }],
  // wound line. No second layer drawn across the first: two near-equal combs beat against each other, and that was the moire. Each turn has its own tone instead, and the grooves are shallow enough to melt into the mips
  spool: () => [128, 512, 1.3, (u, v, o) => { const p = v * 20 + Math.sin(u * 6.2832) * 0.35 + Math.sin(u * 6.2832 * 2 + v * 6.2832) * 0.18, i = ((Math.floor(p) % 20) + 20) % 20, x = p - Math.floor(p), r = Math.sqrt(Math.max(0, 1 - (2 * x - 1) ** 2)), t = hash(i, 3, 7), g = 0.66 + 0.20 * r + 0.14 * t; rgb(o, [g, g, g]); o.h = r * 2.2 + t * 0.8; o.k = 0.40 + 0.08 * t; }],
  skin: () => [512, 512, 1.5, (u, v, o) => { // pores and the fine diamond lines between them
    const [f1, f2] = cells(u, v, 40, 40, 5), e = step(0.20, 0.0, f2 - f1), m = fbm(u, v, 7, 7, 13, 5), fr = step(0.75, 0.82, fbm(u, v, 22, 22, 71, 3)); const n = fbm(u, v, 90, 90, 3, 2);
    const k = 0.94 + 0.12 * (m - 0.5) - 0.05 * e; o.r = k; o.g = k * (1 - 0.05 * (m - 0.5) - fr * 0.09); o.b = k * (1 - fr * 0.15); o.h = -e * 0.9 - step(0.2, 0, f1) * 0.5 + n * 0.35 + m * 0.4; o.k = 0.50 + 0.14 * (1 - e) * n + 0.1 * m; }],
  fishskin: () => [256, 256, 2.0, (u, v, o) => { const n = 26, y = v * n, yi = Math.floor(y), x = u * n + (yi % 2) * 0.5, fx = x - Math.floor(x) - 0.5, fy = y - yi, d = Math.hypot(fx, fy * 0.9), e = step(0.36, 0.56, d), id = hash(Math.floor(x) % n, yi, 3); const g = 0.74 + 0.25 * id - e * 0.3; rgb(o, [g, g, g * 1.03]); o.h = -d; o.k = 0.22 + 0.2 * id + e * 0.2; }],
  hammered: () => [256, 256, 3.6, (u, v, o) => { const [f1] = cells(u, v, 9, 9, 4), n = fbm(u, v, 60, 60, 4, 2); rgb(o, [0.95, 0.95, 0.95]); o.h = f1 * f1 * 3 + n * 0.1; o.k = 0.32 + 0.1 * n; }],
  bread: () => [256, 256, 5.0, (u, v, o) => { const [f1, , id] = cells(u, v, 9, 9, 4), a = f1, b = fbm(u, v, 14, 14, 7, 4), hole = step(0.42, 0.18, a) * step(0.3, 0.7, id); const c = mix3([0.93, 0.80, 0.56], [0.80, 0.60, 0.34], b); rgb(o, c, 1 - hole * 0.35); o.h = b * 1.2 - hole * 1.8; o.k = 0.92; }],
  plain: () => [128, 128, 0.5, (u, v, o) => { const n = fbm(u, v, 20, 20, 3, 3), m = fbm(u, v, 3, 3, 9, 3); const g = 0.95 + 0.06 * (m - 0.5); rgb(o, [g, g, g]); o.h = n; o.k = 0.5 + 0.2 * (m - 0.5) + 0.1 * n; }],
};
// Decorative butt wrap: a diamond weave drawn thread by thread. cols = [ground, a, b, c]
export function weaveRaw(cols, n) {
    const cc = cols.map(hex);
    return bake(384, 512, 2.0, (u, v, o) => {
      const T = 96, a = mod(u * n + v * 2, 1), b = mod(u * n - v * 2, 1), da = Math.abs(a - 0.5) * 2, db = Math.abs(b - 0.5) * 2;
      const pick = d => d < 0.16 ? 1 : d < 0.30 ? 2 : d < 0.44 ? 3 : d < 0.50 ? 1 : 0, ia = pick(da), ib = pick(db);
      const sa = mod((u * n + v * 2) * T * 0.35, 1), sb = mod((u * n - v * 2) * T * 0.35, 1), over = mod(Math.floor((u * n + v * 2) * T * 0.35) + Math.floor((u * n - v * 2) * T * 0.35), 2) < 1;
      const useA = ia && (!ib || over), id = useA ? ia : ib, s = id ? (useA ? sa : sb) : mod(v * T, 1), r = Math.abs(Math.sin(s * Math.PI));
      rgb(o, cc[id], 0.62 + 0.42 * r); o.h = r * 0.7 + (id ? 0.9 : 0); o.k = id ? 0.28 : 0.45;
    });
}

export function textureRaw(name, arg) { const [w, h, s, p] = TEX[name](arg); return bake(w, h, s, p); }
// every recipe the materials ask for, for the worker
export const RECIPES = [...Object.keys(TEX).map(n => [n]), ['cork', 7]];
