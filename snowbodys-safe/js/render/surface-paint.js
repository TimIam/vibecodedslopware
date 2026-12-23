// Paints one tile of one surface: colour multiplier + wear mask, slope + roughness + hollows. Pure code, no DOM, same result
// every time; runs in a worker. Every tile wraps in both directions. Heights are in metres, so slopes are true ones.
import { SURFACES } from './surface-list.js';

const GAIN = 4, TAU = Math.PI * 2;
let P = 0, PP = 0, M = 0;                                   // tile side in pixels, pixels in all, wrap mask
const cache = new Map();                                  // fields shared by tiles
const mul = (a, b) => Math.imul(a, b);
const hash = (a, b = 0, c = 0) => { let h = mul(a, 0x27d4eb2d) ^ mul(b + 0x9e37, 0x165667b1) ^ mul(c + 0x79b9, 0x5bd1e995); h = mul(h ^ (h >>> 15), 0x2c1b3c6d); h = mul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const rand = seed => { let i = 0; return () => hash(seed, i++, 77); };
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const fr = x => x - Math.floor(x);

// ---- fields: Float32Array(P x P), about -1..1
function octave(out, fx, fy, seed, amp) {                   // gradient noise with fx x fy cells
  const g = new Float32Array(fx * fy * 2); for (let i = 0; i < fx * fy; i++) { const a = hash(i, seed, 3) * TAU; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); }
  const xi = new Int32Array(P), xj = new Int32Array(P), xf = new Float32Array(P), xs = new Float32Array(P);
  for (let x = 0; x < P; x++) { const q = x * fx / P, i = Math.floor(q), t = q - i; xi[x] = i * 2; xj[x] = ((i + 1) % fx) * 2; xf[x] = t; xs[x] = t * t * t * (t * (t * 6 - 15) + 10); }
  for (let y = 0, o = 0; y < P; y++) {
    const q = y * fy / P, j = Math.floor(q), t = q - j, s = t * t * t * (t * (t * 6 - 15) + 10), a = j * fx * 2, b = ((j + 1) % fy) * fx * 2;
    for (let x = 0; x < P; x++, o++) {
      const i = xi[x], k = xj[x], u = xf[x], w = xs[x];
      const p = g[a + i] * u + g[a + i + 1] * t, r = g[a + k] * (u - 1) + g[a + k + 1] * t, c = g[b + i] * u + g[b + i + 1] * (t - 1), d = g[b + k] * (u - 1) + g[b + k + 1] * (t - 1);
      const e = p + (r - p) * w; out[o] += (e + (c + (d - c) * w - e) * s) * amp;
    }
  }
}
function fbm(fx, fy, oct, seed, gain = 0.5) {
  const k = `f${fx},${fy},${oct},${seed},${gain}`; let f = cache.get(k); if (f) return f;
  f = new Float32Array(PP); let a = 1.5; for (let i = 0; i < oct && Math.max(fx, fy) <= P / 2; i++, fx *= 2, fy *= 2, a *= gain) octave(f, fx, fy, seed + i * 31, a);
  cache.set(k, f); return f;
}
function grit(seed) { const k = 'g' + seed; let f = cache.get(k); if (!f) { f = new Float32Array(PP); for (let i = 0; i < PP; i++) f[i] = hash(i, seed, 9) * 2 - 1; cache.set(k, f); } return f; }
function cells(nx, ny, seed, jitter = 0.9) {                // Voronoi: distance to the border between cells, to the centre (both in cells), id
  const k = `c${nx},${ny},${seed},${jitter}`; let f = cache.get(k); if (f) return f;
  const edge = new Float32Array(PP), mid = new Float32Array(PP), id = new Int32Array(PP), X = new Float32Array(9), Y = new Float32Array(9), px = new Float32Array(nx * ny), py = new Float32Array(nx * ny);
  for (let i = 0; i < nx * ny; i++) { px[i] = 0.5 + (hash(i, seed, 1) - 0.5) * jitter; py[i] = 0.5 + (hash(i, seed, 2) - 0.5) * jitter; }
  for (let y = 0, o = 0; y < P; y++) { const v = y * ny / P, j = Math.floor(v), fv = v - j; for (let x = 0; x < P; x++, o++) {
    const u = x * nx / P, i = Math.floor(u), fu = u - i; let d1 = 9, ax = 0, ay = 0, n = 0, k = 0;
    for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++, k++) { const c = ((j + q + ny) % ny) * nx + (i + p + nx) % nx, dx = p + px[c] - fu, dy = q + py[c] - fv, d = dx * dx + dy * dy; X[k] = dx; Y[k] = dy; if (d < d1) { d1 = d; ax = dx; ay = dy; n = c; } }
    let m = 9; for (k = 0; k < 9; k++) { const ex = X[k] - ax, ey = Y[k] - ay, l = ex * ex + ey * ey; if (l > 1e-9) { const d = ((ax + X[k]) * ex + (ay + Y[k]) * ey) * 0.5 / Math.sqrt(l); if (d < m) m = d; } }
    edge[o] = m; mid[o] = Math.sqrt(d1); id[o] = n;
  } }
  f = { edge, mid, id }; cache.set(k, f); return f;
}
const at = (f, x, y) => f[((y | 0) & M) * P + ((x | 0) & M)];     // nearest, wrapping (x, y in pixels)
function soft(f, x, y) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = (j & M) * P, b = ((j + 1) & M) * P, c = i & M, d = (i + 1) & M; const p = f[a + c] + (f[a + d] - f[a + c]) * u, q = f[b + c] + (f[b + d] - f[b + c]) * u; return p + (q - p) * v; }
function blur(src, r) {                                    // box blur both ways, wrapping
  const a = new Float32Array(PP), b = new Float32Array(PP), w = 1 / (2 * r + 1);
  for (let y = 0; y < P; y++) { const o = y * P; let s = 0; for (let x = -r; x <= r; x++) s += src[o + (x & M)]; for (let x = 0; x < P; x++) { a[o + x] = s * w; s += src[o + ((x + r + 1) & M)] - src[o + ((x - r) & M)]; } }
  const col = new Float32Array(P);
  for (let y = -r; y <= r; y++) { const o = (y & M) * P; for (let x = 0; x < P; x++) col[x] += a[o + x]; }
  for (let y = 0; y < P; y++) { const o = y * P, i = ((y + r + 1) & M) * P, e = ((y - r) & M) * P; for (let x = 0; x < P; x++) { b[o + x] = col[x] * w; col[x] += a[i + x] - a[e + x]; } }
  return b;
}
// ---- strokes: tapered hairs, needles and leaves laid over each other; the highest wins
function strokes(list) {                                   // [x, y, angle, length, width, bend, lift, tone] in tiles; returns height 0..1 and tone
  const h = new Float32Array(PP), tone = new Float32Array(PP).fill(-1);
  for (const [x0, y0, a0, len, wid, bend, lift, tn] of list) {
    const n = Math.max(2, Math.ceil(len * P)); let x = x0 * P, y = y0 * P, a = a0; const W = Math.max(wid * P / 2, 0.55);
    for (let i = 0; i < n; i++) {
      const t = i / n; a += bend / n; const c = Math.cos(a), s = Math.sin(a); x += c * len * P / n; y += s * len * P / n;
      const w = W * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)), 0.7), r = Math.ceil(w);
      for (let q = -r; q <= r; q++) { const e = 1 - (q * q) / (w * w + 0.01); if (e < 0) continue; const o = ((Math.round(y + c * q)) & M) * P + ((Math.round(x - s * q)) & M), z = lift * (0.45 + 0.55 * t) + 0.22 * e; if (z > h[o]) { h[o] = z; tone[o] = tn * (0.86 + 0.28 * t); } }
    }
  }
  // a turned stroke leaves pinholes and stairs: close them, then soften by a hair
  const c = Float32Array.from(h), out = new Float32Array(PP);
  for (let y = 0, o = 0; y < P; y++) { const u = ((y - 1) & M) * P, d = ((y + 1) & M) * P, w = y * P; for (let x = 0; x < P; x++, o++) {
    const l = w + ((x - 1) & M), e = w + ((x + 1) & M), a = Math.min(h[l], h[e]), b = Math.min(h[u + x], h[d + x]), k = Math.max(a, b); if (k > c[o]) { c[o] = k; tone[o] = a > b ? (tone[l] + tone[e]) / 2 : (tone[u + x] + tone[d + x]) / 2; } } }
  for (let y = 0, o = 0; y < P; y++) { const u = ((y - 1) & M) * P, d = ((y + 1) & M) * P, w = y * P; for (let x = 0; x < P; x++, o++) out[o] = c[o] * 0.5 + (c[w + ((x - 1) & M)] + c[w + ((x + 1) & M)] + c[u + x] + c[d + x]) * 0.125; }
  return { h: out, tone };
}

// ---- the painters. Each fills o.h (height, metres) o.r o.g o.b (colour multiplier) o.k (roughness) o.m (wear, 0..1) at pixel i
// (x, y in pixels; u, v in tiles). `cav` is how deep hollows darken, `rad` how wide a hollow is looked at (tiles).
const T = {
  snow() {
    const a = fbm(3, 3, 4, 11), b = fbm(24, 24, 3, 12), g = grit(1), c = fbm(90, 90, 2, 13);
    return { cav: 0.55, rad: 0.02, blue: 1, f(o, i) { const n = c[i] * 0.6 + g[i] * 0.4; o.h = a[i] * 0.006 + b[i] * 0.0022 + n * 0.0011; const t = 1 + a[i] * 0.025 + b[i] * 0.03 + n * 0.035; o.r = t * 0.995; o.g = t; o.b = 1 + (t - 1) * 0.5; o.k = 0.86 + b[i] * 0.08; o.m = 0; } };
  },
  ice() {                                                    // mask: how much white is locked in the ice here (cracks, bubbles)
    const a = fbm(3, 3, 4, 21), b = fbm(12, 12, 4, 22), c = cells(4, 4, 23, 1), d = cells(11, 11, 24, 1), e = cells(48, 48, 25, 1), s = fbm(2, 70, 2, 26), s2 = fbm(70, 3, 2, 27), g = grit(2);
    return { cav: 0, f(o, i, x, y) {
      const wx = x + b[i] * P * 0.02, wy = y + at(b, x + 90, y + 40) * P * 0.02, w = a[i];
      const big = 1 - step(0, 0.016 + 0.014 * w, soft(c.edge, wx, wy)), halo = Math.exp(-soft(c.edge, wx, wy) * 16), fine = (1 - step(0, 0.03, soft(d.edge, wx, wy))) * step(0.05, 0.45, at(a, x + 200, y + 77));
      const bub = step(0.26, 0.16, e.mid[i]) * (hash(e.id[i], 5) > 0.84 - 0.2 * w ? 1 : 0), scr = step(0.55, 0.95, s[i]) * 0.5 + step(0.6, 1, s2[i]) * 0.4;
      o.h = b[i] * 0.0012 - big * 0.0016 + g[i] * 0.00005 - scr * 0.0002; o.m = clamp(big * 0.9 + halo * 0.24 * (0.6 + w) + fine * 0.55 + bub * 0.5);
      const t = 1 + w * 0.16; o.r = t * (1 - 0.06 * w); o.g = t; o.b = 1 + (t - 1) * 0.6; o.k = clamp(0.13 + 0.16 * step(0, 0.7, w + b[i] * 0.4) + scr * 0.22 + big * 0.2, 0.08, 0.8); } };
  },
  wood() { return grain(31, null); },
  planks() { return grain(37, 8); },
  bark() {
    const w = fbm(4, 3, 4, 41), c = cells(9, 3, 42, 1), c2 = cells(22, 8, 43, 1), f = fbm(48, 10, 3, 44), l = fbm(5, 5, 4, 45);
    return { cav: 1.4, rad: 0.016, f(o, i, x, y) {
      const wx = x + w[i] * P * 0.05, wy = y + at(w, x + 60, y + 190) * P * 0.06, e = soft(c.edge, wx, wy), e2 = soft(c2.edge, wx, wy), id = at(c.id, wx, wy);
      const plate = step(0.01, 0.2, e), flake = step(0.0, 0.12, e2); o.h = plate * 0.014 + flake * 0.0035 * plate + f[i] * 0.0016 + hash(id, 1) * 0.004 * plate;
      const t = mix(0.4, 1.12, plate) * mix(0.78, 1.05, flake) * (1 + f[i] * 0.16 + (hash(id, 2) - 0.5) * 0.24); o.r = t * (1 + 0.05 * w[i]); o.g = t; o.b = t * (1 - 0.06 * w[i]); o.k = 0.93 - plate * 0.08;
      o.m = step(0.34, 0.62, l[i] + f[i] * 0.2) * plate * 0.55; } };
  },
  leaf() {
    const R = rand(51), L = []; for (let i = 0; i < 620; i++) L.push([R(), R(), R() * TAU, 0.07 + R() * 0.05, 0.036 + R() * 0.016, (R() - 0.5) * 0.7, 0.2 + 0.7 * i / 620, 0.72 + R() * 0.56]);
    return foliage(L, 0.016, 0.62, 0.08);
  },
  needle() {
    const R = rand(57), L = []; for (let s = 0; s < 170; s++) { const x = R(), y = R(), a = R() * TAU, l = 0.16 + R() * 0.12, z = 0.15 + 0.7 * s / 170, tn = 0.7 + R() * 0.5;
      L.push([x, y, a, l, 0.012, 0, z * 0.9, tn * 0.62]);
      for (let k = 0; k < 26; k++) { const t = k / 26, side = k & 1 ? 1 : -1; L.push([x + Math.cos(a) * l * t, y + Math.sin(a) * l * t, a + side * (0.95 - 0.5 * t + (R() - 0.5) * 0.3), 0.05 + 0.022 * R(), 0.0085, -side * 0.4, z + 0.06 * R(), tn * (0.85 + 0.3 * R())]); } }
    return foliage(L, 0.013, 0.7, 0.05);
  },
  plaster() {
    const a = fbm(4, 4, 4, 61), b = fbm(16, 7, 3, 62), g = fbm(120, 120, 2, 63), c = cells(3, 3, 64, 1), n = fbm(14, 14, 3, 65);
    return { cav: 0.5, rad: 0.01, f(o, i, x, y) { const e = soft(c.edge, x + n[i] * P * 0.03, y + at(n, x + 70, y) * P * 0.03), k = (1 - step(0, 0.012, e)) * step(0.1, 0.4, a[i]);
      const trowel = Math.abs(b[i]); o.h = trowel * 0.003 + g[i] * 0.0006 - k * 0.002; const t = (1 + a[i] * 0.07 - trowel * 0.05 + g[i] * 0.02) * (1 - 0.4 * k); o.r = t; o.g = t * (1 - 0.015 * a[i]); o.b = t * (1 - 0.04 * a[i]); o.k = 0.9; o.m = 0; } };
  },
  brick() {                                                  // running bond, 22 cm x 7.5 cm with 1 cm joints
    const w = fbm(20, 14, 4, 71), g = fbm(90, 60, 2, 72), a = fbm(4, 3, 4, 73), NX = 8, NY = 16;
    return { cav: 0.7, rad: 0.012, f(o, i, x, y, u, v) {
      const row = Math.floor(v * NY), q = u * NX + (row & 1) * 0.5 + w[i] * 0.012, col = Math.floor(q) % NX, id = row * NX + col, fx = fr(q), fy = fr(v * NY + w[i] * 0.012);
      const dx = Math.min(fx, 1 - fx) * 0.22, dy = Math.min(fy, 1 - fy) * 0.075, chip = Math.max(0, w[i]) * 0.006, d = Math.min(dx, dy) - 0.0045 - chip * (hash(id, 4) > 0.55 ? 1 : 0.3), b = step(0, 0.006, d);
      const t = (0.8 + hash(id, 1) * 0.42) * (1 + w[i] * 0.12 + g[i] * 0.09), burnt = hash(id, 2) > 0.86 ? 0.62 : 1, warm = (hash(id, 3) - 0.5) * 0.14;
      o.h = b * 0.008 + w[i] * 0.0012 * b + g[i] * 0.0008 + (hash(id, 6) - 0.5) * 0.002 * b; o.r = t * burnt * (1 + warm * 0.5); o.g = t * burnt * (1 - warm); o.b = t * burnt * (1 - warm * 0.6); o.k = 0.9 - b * 0.06; o.m = (1 - b) * (0.72 + 0.15 * a[i]) + b * step(0.45, 0.8, a[i] + g[i] * 0.3) * 0.3; } };
  },
  stone() {                                                  // split rock: facets and ledges, good for boulders and rubble walls alike
    const a = fbm(4, 4, 5, 81), b = fbm(3, 3, 3, 82), c = cells(5, 5, 83, 1), g = fbm(100, 100, 2, 84);
    return { cav: 1.1, rad: 0.02, f(o, i, x, y) { const wx = x + a[i] * P * 0.06, wy = y + at(a, x + 130, y + 30) * P * 0.06, id = at(c.id, wx, wy), e = soft(c.edge, wx, wy), k = 1 - step(0, 0.05, e);
      const tilt = (hash(id, 1) - 0.5) * fr(wx * 5 / P) + (hash(id, 2) - 0.5) * fr(wy * 5 / P); o.h = a[i] * 0.012 + step(0, 0.2, e) * 0.006 + g[i] * 0.0011; const t = (1 + (hash(id, 3) - 0.5) * 0.2 + a[i] * 0.14 + g[i] * 0.09 + tilt * 0.06) * (1 - 0.3 * k);
      o.r = t * (1 + 0.04 * b[i]); o.g = t; o.b = t * (1 - 0.05 * b[i]); o.k = 0.86 + g[i] * 0.05; o.m = 0; } };
  },
  asphalt() {                                                // mask: ice and salt left in the low spots
    const c = cells(90, 90, 91, 1), a = fbm(3, 3, 5, 92), k = cells(2, 2, 93, 1), n = fbm(12, 12, 4, 94);
    return { cav: 0.7, rad: 0.006, f(o, i, x, y) { const id = c.id[i], s = step(0.62, 0.2, c.mid[i]), r = hash(id, 1), e = soft(k.edge, x + n[i] * P * 0.05, y + at(n, x + 50, y + 90) * P * 0.05), cr = 1 - step(0.002, 0.012, e);
      o.h = s * (0.0012 + r * 0.0022) - cr * 0.006 + a[i] * 0.002; const t = (0.72 + s * (0.2 + 0.6 * r * r)) * (1 + a[i] * 0.16) * (1 - 0.65 * cr); o.r = t * (1 + (r - 0.5) * 0.06); o.g = t; o.b = t * (1.02 - (r - 0.5) * 0.06); o.k = 0.92 - s * r * 0.2;
      o.m = clamp(step(0.42, 0.95, a[i] + n[i] * 0.3) * (0.5 - s * 0.35)); } };
  },
  metal() {
    const l = fbm(2, 140, 2, 101), a = fbm(4, 4, 4, 102), s = fbm(3, 60, 3, 103), d = cells(5, 5, 104, 1);
    return { cav: 0.2, rad: 0.02, f(o, i, x) { const dent = step(0.32, 0, d.mid[i]) * (hash(d.id[i], 2) > 0.8 ? 0.5 : 0), sc = step(0.75, 1, at(s, x * 1, i / P | 0)); o.h = l[i] * 0.00006 - dent * 0.0016 + a[i] * 0.0006; const t = 1 + l[i] * 0.05 + a[i] * 0.07 - sc * 0.08; o.r = t; o.g = t; o.b = t * (1 + 0.02 * a[i]); o.k = clamp(0.36 + a[i] * 0.14 + l[i] * 0.05 + sc * 0.12, 0.16, 0.8); o.m = 0; } };
  },
  paint() {                                                  // thick enamel: soft orange peel, runs, chips with bare steel and a rusty lip
    const p = fbm(70, 70, 2, 111), a = fbm(4, 4, 4, 112), b = fbm(11, 11, 5, 113), s = fbm(26, 2, 3, 114), sp = cells(16, 16, 115, 1);
    return { cav: 0.25, rad: 0.008, f(o, i) { const spot = hash(sp.id[i], 3) > 0.965 ? step(0.3 * hash(sp.id[i], 7), 0.1 * hash(sp.id[i], 7), sp.mid[i] + b[i] * 0.12) : 0, n = b[i] + a[i] * 0.45, chip = Math.max(step(1.0, 1.04, n), spot), lip = Math.max(step(0.92, 1.02, n), hash(sp.id[i], 3) > 0.965 ? step(0.42 * hash(sp.id[i], 7), 0.2 * hash(sp.id[i], 7), sp.mid[i] + b[i] * 0.12) : 0) * (1 - chip);
      o.h = p[i] * 0.00016 - chip * 0.0011 + lip * 0.0002; const t = 1 + a[i] * 0.05 + s[i] * 0.035 * step(-0.2, 0.6, a[i]); o.r = t * (1 - lip * 0.25); o.g = t * (1 - lip * 0.5); o.b = t * (1 - lip * 0.62); o.k = clamp(0.33 + a[i] * 0.09 + lip * 0.4 + p[i] * 0.03, 0.18, 0.9); o.m = chip * (0.8 + 0.2 * p[i]); } };
  },
  rust() {
    const a = fbm(4, 4, 5, 121), b = fbm(9, 9, 5, 122, 0.62), g = grit(12);
    return { cav: 0.8, rad: 0.01, f(o, i) { const n = b[i], f = step(0.1, 0.5, n), t = 1 + a[i] * 0.22 + n * 0.2 + g[i] * 0.05; o.h = f * 0.0014 + n * 0.0016 + g[i] * 0.0001; o.r = t * (1 + 0.1 * f); o.g = t * (1 - 0.2 * a[i] + 0.12 * f); o.b = t * (1 - 0.3 * a[i]); o.k = 0.9 - 0.1 * f; o.m = step(0.5, 0.85, -a[i] - n * 0.4) * 0.8; } };
  },
  chrome() { const a = fbm(4, 4, 4, 131), l = fbm(90, 90, 1, 132); return { cav: 0, f(o, i) { o.h = a[i] * 0.00015; o.r = o.g = o.b = 1 + a[i] * 0.03; o.k = clamp(0.09 + Math.max(0, a[i]) * 0.14 + Math.max(0, l[i]) * 0.03, 0.05, 0.4); o.m = 0; } }; },
  rubber() { const a = fbm(5, 5, 4, 141), g = fbm(80, 80, 2, 142); return { cav: 0.4, rad: 0.01, f(o, i) { const t = 1 + a[i] * 0.12 + g[i] * 0.06; o.h = g[i] * 0.00035 + a[i] * 0.0005; o.r = o.g = o.b = t; o.k = 0.74 + a[i] * 0.12; o.m = 0; } }; },
  cloth() { return weave(72, 0.0011, 0.002, 151, 0.92); },
  canvas() { return weave(56, 0.0016, 0.0022, 157, 0.9); },
  knit() {                                                   // stockinette: columns of V stitches, 1.2 cm wide, two plies a leg
    const NX = 28, NY = 32, w = fbm(8, 8, 3, 161), g = fbm(120, 120, 2, 162), a = fbm(3, 3, 3, 163);
    return { cav: 0.9, rad: 0.014, f(o, i, x, y, u, v) {
      const q = u * NX + w[i] * 0.1, c = Math.floor(q), fx = q - c, s = fx < 0.5 ? -1 : 1, lx = (Math.abs(fx - 0.5) - 0.25) * 4, yy = v * NY - Math.abs(fx - 0.5) * 1.5 + w[i] * 0.14, r = Math.floor(yy), fy = yy - r;
      const body = Math.sqrt(Math.max(0, 1 - lx * lx * 0.96)), len = Math.pow(Math.sin(Math.PI * clamp(fy * 0.94 + 0.03)), 0.45), h = body * len, id = ((r + NY) % NY) * NX * 2 + ((c + NX) % NX) * 2 + (s > 0 ? 1 : 0);
      const ply = Math.sin((lx * 0.9 + fy * 2.6) * Math.PI * 1.5) * 0.5 + 0.5; o.h = h * 0.0038 + ply * h * 0.0006 + g[i] * 0.00025;
      const t = mix(0.4, 1.1, step(0.1, 0.8, h)) * (0.93 + ply * 0.12) * (0.94 + hash(id, 1) * 0.12) * (1 + a[i] * 0.05 + g[i] * 0.06); o.r = t; o.g = t * (1 + (h - 0.6) * 0.02); o.b = t * (1 + (h - 0.6) * 0.03); o.k = 0.95; o.m = 0; } };
  },
  puffer() {                                                 // four down-filled baffles a tile, 13 cm each, puckered along the stitching
    const NY = 4, a = fbm(5, 4, 3, 171), wr = fbm(26, 4, 3, 172), rip = fbm(60, 60, 1, 173), fold = fbm(9, 12, 3, 174);
    return { cav: 0.55, rad: 0.03, f(o, i, x, y, u, v) {
      const p = fr(v * NY + a[i] * 0.03), k = Math.sin(Math.PI * p), full = Math.pow(k, 0.55), seam = 1 - step(0.0, 0.055, Math.min(p, 1 - p)), near = Math.pow(1 - k, 1.4), st = seam * step(0.25, 0.4, Math.abs(fr(u * 64) - 0.5));
      const pk = wr[i] * near, cr = Math.abs(fold[i]); o.h = full * 0.017 + pk * 0.0048 + (cr - 0.3) * 0.0028 * k + st * 0.0008 + rip[i] * 0.00006;
      const t = (0.74 + 0.3 * step(0, 0.5, k)) * (1 + pk * 0.1 + a[i] * 0.04 + st * 0.5); o.r = t; o.g = t; o.b = t * (1 + 0.03 * (1 - full)); o.k = clamp(0.36 + near * 0.16 + cr * 0.12, 0.25, 0.8); o.m = 0; } };
  },
  leather() { const c = cells(44, 44, 181, 1), a = fbm(4, 4, 4, 182), f = fbm(7, 7, 4, 183); return { cav: 0.6, rad: 0.01, f(o, i) { const e = step(0, 0.3, c.edge[i]), cr = 1 - step(0, 0.09, Math.abs(f[i])), t = (0.8 + e * 0.22) * (1 + a[i] * 0.16) * (1 - cr * 0.2); o.h = e * 0.0007 - cr * 0.0009 + a[i] * 0.0008; o.r = t; o.g = t * (1 - 0.03 * a[i]); o.b = t * (1 - 0.06 * a[i]); o.k = clamp(0.52 - a[i] * 0.14 + (1 - e) * 0.15, 0.25, 0.9); o.m = 0; } }; },
  fur() {                                                    // clumps combed down V
    const R = rand(191), L = [], w = fbm(5, 5, 3, 192); for (let i = 0; i < 2600; i++) { const x = R(), y = R(), n = at(w, x * P, y * P); L.push([x, y, -Math.PI / 2 + n * 0.8 + (R() - 0.5) * 0.45, 0.09 + R() * 0.09, 0.012 + R() * 0.008, (R() - 0.5) * 0.8, 0.15 + 0.75 * i / 2600, 0.8 + R() * 0.4]); }
    return foliage(L, 0.0055, 0.94, 0.045, 0.7);
  },
  hair() {
    const R = rand(197), L = [], w = fbm(3, 2, 3, 198); for (let i = 0; i < 1500; i++) { const x = R(), y = R(), n = at(w, x * P, y * P); L.push([x, y, -Math.PI / 2 + n * 0.35 + (R() - 0.5) * 0.12, 0.28 + R() * 0.25, 0.011 + R() * 0.007, (R() - 0.5) * 0.3, 0.2 + 0.7 * i / 1500, 0.78 + R() * 0.44]); }
    return foliage(L, 0.0028, 0.5, 0.03, 0.55);
  },
  skin() { const c = cells(60, 60, 201, 1), a = fbm(3, 3, 4, 202), b = fbm(9, 9, 3, 203); return { cav: 0.3, rad: 0.01, f(o, i) { const p = step(0.02, 0.2, c.edge[i]), t = 1 + a[i] * 0.03 + (p - 0.7) * 0.006; o.h = p * 0.00002 + b[i] * 0.0002; o.r = t * (1 + 0.03 * b[i]); o.g = t * (1 - 0.045 * Math.max(0, b[i])); o.b = t * (1 - 0.04 * Math.max(0, b[i])); o.k = 0.56 + a[i] * 0.08; o.m = 0; } }; },
  plastic() { const g = fbm(110, 110, 2, 211), a = fbm(4, 4, 4, 212); return { cav: 0.2, rad: 0.01, f(o, i) { o.h = g[i] * 0.00012 + a[i] * 0.0003; const t = 1 + a[i] * 0.04; o.r = o.g = o.b = t; o.k = clamp(0.4 + a[i] * 0.1 + g[i] * 0.04, 0.2, 0.8); o.m = 0; } }; },
  glass_frost() {                                            // ferns of frost growing from seeds; mask: how thick
    const R = rand(221), L = [], a = fbm(3, 3, 4, 222), g = fbm(70, 70, 3, 223);
    for (let s = 0; s < 30; s++) { const x = R(), y = R(), n = 3 + (R() * 3 | 0), a0 = R() * TAU; for (let k = 0; k < n; k++) { const an = a0 + k * TAU / n + (R() - 0.5) * 0.5, l = 0.13 + R() * 0.15, b = (R() - 0.5) * 1.1; L.push([x, y, an, l, 0.007, b, 0.7, 1]);
      let px = x, py = y, pa = an; for (let j = 1; j < 24; j++) { const t = j / 24; pa += b / 24; px += Math.cos(pa) * l / 24; py += Math.sin(pa) * l / 24; for (const e of [-1, 1]) L.push([px, py, pa + e * 0.95, 0.06 * (1 - t * 0.8) * (0.7 + R() * 0.6), 0.0045, -e * 0.5, 0.45, 0.8]); } } }
    const s = strokes(L);
    return { cav: 0, f(o, i) { const f = s.h[i], n = step(-0.35, 0.65, a[i]); o.h = f * 0.0014 + g[i] * 0.0002; o.m = clamp(f * 0.95 + n * 0.45 + g[i] * 0.07); const t = 1 + a[i] * 0.08; o.r = o.g = o.b = t; o.k = clamp(0.14 + 0.5 * n, 0.1, 0.9); } };
  },
  rope() { const g = fbm(8, 60, 3, 231), a = fbm(4, 4, 3, 232); return { cav: 0.8, rad: 0.03, f(o, i, x, y, u, v) { const s = fr(u * 4 + v * 2), k = Math.sin(Math.PI * s), f = Math.sin((u * 12 - v * 22 + k * 0.8) * TAU) * 0.5 + 0.5, t = (0.48 + 0.6 * Math.pow(k, 0.6)) * (0.9 + 0.16 * f) * (1 + a[i] * 0.1 + g[i] * 0.08); o.h = Math.pow(k, 0.7) * 0.0042 + f * k * 0.0005; o.r = o.g = t; o.b = t * 0.98; o.k = 0.93; o.m = 0; } }; },
  paper() { const a = fbm(5, 5, 4, 241), g = fbm(60, 60, 3, 242), c = fbm(4, 4, 3, 243); return { cav: 0.3, rad: 0.01, f(o, i) { const cr = 1 - step(0, 0.05, Math.abs(c[i])); o.h = g[i] * 0.0002 + Math.abs(c[i]) * 0.002; const t = 1 + a[i] * 0.03 + g[i] * 0.02 - cr * 0.05; o.r = t; o.g = t; o.b = t * (1 - 0.02 * a[i]); o.k = 0.92; o.m = 0; } }; },
  _drift() { const a = fbm(3, 3, 5, 251), b = fbm(2, 2, 4, 252); return { cav: 0, f(o, i) { const t = 1 + a[i] * 0.22; o.h = 0; o.r = t * (1 + b[i] * 0.05); o.g = t; o.b = t * (1 - b[i] * 0.06); o.k = 0.8; o.m = clamp(0.5 + b[i] * 0.5); } }; },
  _micro() { const a = fbm(40, 40, 3, 261), g = grit(26); return { cav: 0.4, rad: 0.01, f(o, i) { const n = a[i] + g[i] * 0.25; o.h = n * 0.00045; o.r = o.g = o.b = 1 + n * 0.14; o.k = 0.8 + n * 0.1; o.m = 0; } }; },
};
function foliage(L, high, rough, rad, dark = 0.34) {
  const s = strokes(L), g = fbm(6, 6, 3, 301);
  return { cav: dark > 0.5 ? 0.5 : 1.1, rad, f(o, i) { const h = s.h[i], t = Math.max(s.tone[i], 0.5) * mix(dark, 1.16, step(0.1, 0.95, h)); o.h = h * high; o.r = t * (1 + 0.1 * g[i] + 0.07 * (h - 0.5)); o.g = t; o.b = t * (1 - 0.12 * g[i] - 0.05 * (h - 0.5)); o.k = rough; o.m = 0; } };
}
function weave(N, thread, fold, seed, rough) {               // plain weave with soft folds and uneven yarn
  const a = fbm(3, 3, 3, seed), y1 = fbm(3, 64, 2, seed + 1), y2 = fbm(64, 3, 2, seed + 2), g = grit(seed);
  return { cav: 0.35, rad: 0.012, f(o, i, x, y, u, v) { const p = u * N, q = v * N, over = (Math.floor(p) + Math.floor(q)) & 1, sx = Math.sin(Math.PI * fr(p)), sy = Math.sin(Math.PI * fr(q)), h = over ? sy * (0.55 + 0.45 * sx) : sx * (0.55 + 0.45 * sy), yarn = over ? y1[i] : y2[i];
    o.h = h * thread * 0.5 + a[i] * fold; const t = (0.72 + 0.36 * h) * (1 + yarn * 0.13 + a[i] * 0.06 + g[i] * 0.03) * (over ? 1.03 : 0.97); o.r = t; o.g = t; o.b = t * (1 - 0.015 * a[i]); o.k = rough; o.m = 0; } };
}
function grain(seed, boards) {                               // wood, grain along U; with boards: planks with gaps, butt joints and nails
  const w = fbm(2, 5, 4, seed), f = fbm(4, 110, 3, seed + 1, 0.6), pore = fbm(14, 160, 1, seed + 2), a = fbm(3, 3, 3, seed + 3), R = rand(seed), knots = [];
  for (let i = 0; i < (boards ? 9 : 4); i++) knots.push([R(), boards ? (Math.floor(R() * boards) + 0.35 + R() * 0.3) / boards : R(), 0.008 + R() * 0.012]);
  const [su, sv] = boards ? SURFACES.planks.size : SURFACES.wood.size, rings = boards ? 5 : 26;
  return { cav: 0.5, rad: 0.006, f(o, i, x, y, u, v) {
    let row = 0, gap = 0, tone = 1, warm = 0, nail = 0, xx = x, cup = 0, vv = v;
    if (boards) {
      row = Math.min(boards - 1, Math.floor(v * boards)); const e = fr(v * boards), end = hash(row, seed, 5), du = Math.abs(fr(u - end + 0.5) - 0.5) * su, dv = Math.min(e, 1 - e) * sv / boards; gap = 1 - step(0.0012, 0.0055, Math.min(du, dv)); xx = x + hash(row, seed, 6) * P; const half = fr(u - end) < 0.5 ? 0 : 1;
      tone = 0.82 + hash(row * 2, seed, 7) * 0.36; warm = hash(row, seed, 8) - 0.5; cup = Math.sin(Math.PI * e); vv = e + row * 3.7;
      const ny = Math.min(Math.abs(e - 0.22), Math.abs(e - 0.78)) * sv / boards, nd = Math.hypot(du - 0.022, ny); nail = 1 - step(0.003, 0.0048, nd); }
    const iw = ((y & M) * P) + ((xx | 0) & M); let bend = w[iw] * 0.55, kn = 0;
    for (const [ku, kv, kr] of knots) { const dx = (fr(u - ku + 0.5) - 0.5) * su * 0.42, dy = (fr(v - kv + 0.5) - 0.5) * sv, d = Math.sqrt(dx * dx + dy * dy); if (d < 0.11) { bend += Math.exp(-d * d / (kr * kr * 5)) * (dy > 0 ? 1.5 : -1.5) * (1 - Math.exp(-d * 90)); kn = Math.max(kn, step(kr, kr * 0.45, d)); } }
    const ring = fr(vv * rings / (boards ? 1 : 1) + bend * 2.2), late = Math.pow(ring, 3) * (1 - step(0.93, 1, ring)), fi = f[iw], po = step(0.45, 0.8, pore[iw]);
    o.h = (-gap * 0.0065 + cup * 0.0012 - late * 0.0007 + fi * 0.0005 - po * 0.0005 + kn * 0.0006) * (1 - nail) + nail * 0.0002;
    const t = tone * (1 - late * 0.34) * (1 + fi * 0.14 + a[iw] * 0.09) * (1 - po * 0.16) * (1 - kn * 0.52) * (1 - gap * 0.78) * (1 - nail * 0.55); o.r = t * (1 + warm * 0.08 + late * 0.05); o.g = t; o.b = t * (1 - warm * 0.1 - late * 0.06); o.k = nail ? 0.5 : 0.8 + late * 0.06 - fi * 0.05; o.m = 0; } };
}

// linear 0..1 -> sRGB byte
const CODE = new Uint8Array(4097); for (let i = 0; i < 4097; i++) { const l = i / 4096; CODE[i] = Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055)); }
export function paintLayer(name, size) {
  if (size !== P) { P = size; PP = P * P; M = P - 1; } cache.clear();
  const p = T[name](), o = { h: 0, r: 1, g: 1, b: 1, k: 0.8, m: 0 }, H = new Float32Array(PP), C = new Float32Array(PP * 3), c = new Uint8Array(PP * 4), n = new Uint8Array(PP * 4);
  for (let y = 0, i = 0; y < P; y++) for (let x = 0; x < P; x++, i++) { p.f(o, i, x, y, x / P, y / P); H[i] = o.h; C[i * 3] = o.r; C[i * 3 + 1] = o.g; C[i * 3 + 2] = o.b; c[i * 4 + 3] = clamp(o.m) * 255; n[i * 4 + 2] = clamp(o.k) * 255; }
  const [su, sv] = SURFACES[name]?.size || [1, 1], fx = P / su / 2, fy = P / sv / 2;
  if (p.cav) {                                               // hollows: lower than the ground around them, measured against the tile's own relief
    const B = blur(H, Math.max(1, Math.round((p.rad || 0.01) * P))); let s = 0; for (let i = 0; i < PP; i++) { const d = H[i] - B[i]; s += d * d; } s = 1 / (Math.sqrt(s / PP) * 2.5 || 1);
    for (let i = 0; i < PP; i++) { const d = clamp((B[i] - H[i]) * s) * p.cav, k = 1 - 0.28 * d; C[i * 3] *= k; C[i * 3 + 1] *= p.blue ? 1 - 0.15 * d : k; C[i * 3 + 2] *= p.blue ? 1 - 0.05 * d : k; n[i * 4 + 3] = clamp(1 - 0.55 * d) * 255; }
  } else for (let i = 0; i < PP; i++) n[i * 4 + 3] = 255;
  let r = 0, g = 0, b = 0; for (let i = 0; i < PP * 3; i += 3) { r += C[i]; g += C[i + 1]; b += C[i + 2]; } r = PP / r / GAIN; g = PP / g / GAIN; b = PP / b / GAIN;
  for (let y = 0, i = 0; y < P; y++) { const up = ((y - 1) & M) * P, dn = ((y + 1) & M) * P, row = y * P; for (let x = 0; x < P; x++, i++) {
    const hx = (H[row + ((x + 1) & M)] - H[row + ((x - 1) & M)]) * fx, hy = (H[dn + x] - H[up + x]) * fy, l = 1 / Math.sqrt(1 + hx * hx + hy * hy), j = i * 4;
    n[j] = 128 - hx * l * 127; n[j + 1] = 128 - hy * l * 127;
    c[j] = CODE[clamp(C[i * 3] * r) * 4096 | 0]; c[j + 1] = CODE[clamp(C[i * 3 + 1] * g) * 4096 | 0]; c[j + 2] = CODE[clamp(C[i * 3 + 2] * b) * 4096 | 0];
  } }
  return { c, n };
}
