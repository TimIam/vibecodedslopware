// The brushes the surface tiles are painted with (surfaces.paint.js). Pure arithmetic on Float32Arrays, no canvas,
// so it runs in worker threads. Everything wraps: a tile has no edge.
//
// A Tile holds one field per idea, painted at S x S:
//   H height (0..1 of `depth` metres)   V value, in stops (+1 = twice as bright)   W warm (+) / cool (-)
//   G green (+) / magenta (-)           R roughness 0..1                           M mask: where the under-colour shows
// Distances in the painting calls are metres; x runs right, y runs DOWN the picture (so "down" is down a wall or a roof).
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const mix = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hash(ix, iy, s = 0) { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(s, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }
const wrap = (i, n) => ((i % n) + n) % n;

export class Tile {
  constructor(S, size, seed = 1) {
    this.S = S; this.sx = size[0]; this.sy = size[1]; this.px = size[0] / S; this.py = size[1] / S; this.seed = seed; this.r = rng(seed);
    for (const k of ['H', 'V', 'W', 'G', 'R', 'M']) this[k] = new Float32Array(S * S);
  }
  // fn(x, y, i): metres, index
  each(fn) { const { S, px, py } = this; for (let j = 0, i = 0; j < S; j++) for (let k = 0; k < S; k++, i++) fn((k + 0.5) * px, (j + 0.5) * py, i); return this; }
  // tileable gradient-ish noise, -1..1, about `f` metres per feature (fx, fy may differ: long grain)
  n(x, y, fx, fy = fx, s = 0) {
    const nx = Math.max(1, Math.round(this.sx / fx)), ny = Math.max(1, Math.round(this.sy / fy)), X = x / this.sx * nx, Y = y / this.sy * ny, ix = Math.floor(X), iy = Math.floor(Y), u0 = X - ix, v0 = Y - iy;
    const u = u0 * u0 * u0 * (u0 * (u0 * 6 - 15) + 10), v = v0 * v0 * v0 * (v0 * (v0 * 6 - 15) + 10), sd = this.seed * 101 + s * 13;
    const g = (a, b, dx, dy) => { const h = hash(wrap(a, nx), wrap(b, ny), sd) * 6.2831853; return Math.cos(h) * dx + Math.sin(h) * dy; };
    const a = g(ix, iy, u0, v0), b = g(ix + 1, iy, u0 - 1, v0), c = g(ix, iy + 1, u0, v0 - 1), d = g(ix + 1, iy + 1, u0 - 1, v0 - 1);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
  }
  fbm(x, y, fx, fy = fx, s = 0, oct = 3) { let a = 0, amp = 1, t = 0; for (let o = 0; o < oct; o++) { a += this.n(x, y, fx, fy, s + o * 7) * amp; t += amp; amp *= 0.5; fx /= 2; fy /= 2; } return a / t * 1.25; }
  // cells: nearest point of a jittered grid. out: { d (to the point), e (to the nearest border), id, id2, cx, cy }, metres
  cell(x, y, fx, fy = fx, jit = 0.8, s = 0, out = {}, ky = 1) {          // ky < 1 measures y shorter: long cells with even borders
    const nx = Math.max(1, Math.round(this.sx / fx)), ny = Math.max(1, Math.round(this.sy / fy)), cw = this.sx / nx, ch = this.sy * ky / ny, ix = Math.floor(x / cw), iy = Math.floor((y *= ky) / ch), sd = this.seed * 57 + s * 31;
    let d1 = 1e9, bx = 0, by = 0, bi = 0, bj = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const i = ix + a, j = iy + b, wi = wrap(i, nx), wj = wrap(j, ny), off = ny % 2 === 0 && s >= 100 ? (wj & 1) * 0.5 : 0;
      const qx = (i + off + 0.5 + (hash(wi, wj, sd) - 0.5) * jit) * cw - x, qy = (j + 0.5 + (hash(wi, wj, sd + 1) - 0.5) * jit) * ch - y, d = qx * qx + qy * qy;
      if (d < d1) { d1 = d; bx = qx; by = qy; bi = i; bj = j; }
    }
    let e = 1e9;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const i = bi + a, j = bj + b, wi = wrap(i, nx), wj = wrap(j, ny), off = ny % 2 === 0 && s >= 100 ? (wj & 1) * 0.5 : 0;
      if (!a && !b) continue;
      const qx = (i + off + 0.5 + (hash(wi, wj, sd) - 0.5) * jit) * cw - x, qy = (j + 0.5 + (hash(wi, wj, sd + 1) - 0.5) * jit) * ch - y, dx = qx - bx, dy = qy - by, l = Math.hypot(dx, dy);
      if (l < 1e-9) continue;
      const m = ((bx + qx) * dx + (by + qy) * dy) * 0.5 / l; if (m < e) e = m;
    }
    out.d = Math.sqrt(d1); out.e = e; out.cx = -bx; out.cy = -by; out.id = hash(wrap(bi, nx), wrap(bj, ny), sd + 5); out.id2 = hash(wrap(bi, nx), wrap(bj, ny), sd + 6); out.id3 = hash(wrap(bi, nx), wrap(bj, ny), sd + 7);
    return out;
  }
  // Lay a shape: fn(lx, ly, o, i) in the shape's own metres (rotated by ang); it sets o.v o.w o.g o.r o.m and returns
  // its height, or null where there is nothing. The higher shape wins, so rows overlap all the way round the wrap.
  stamp(cx, cy, hw, hh, ang, fn) {
    const { S, px, py, H, V, W, G, R, M } = this, c = Math.cos(ang), s = Math.sin(ang), ex = Math.abs(c) * hw + Math.abs(s) * hh, ey = Math.abs(s) * hw + Math.abs(c) * hh, o = this.o || (this.o = {});
    for (let j = Math.floor((cy - ey) / py); j <= (cy + ey) / py; j++) for (let k = Math.floor((cx - ex) / px); k <= (cx + ex) / px; k++) {
      const dx = (k + 0.5) * px - cx, dy = (j + 0.5) * py - cy, lx = dx * c + dy * s, ly = -dx * s + dy * c;
      if (lx < -hw || lx > hw || ly < -hh || ly > hh) continue;
      const i = wrap(j, S) * S + wrap(k, S); o.v = 0; o.w = 0; o.g = 0; o.r = 0.8; o.m = 0;
      const z = fn(lx, ly, o, i);
      if (z == null || z <= H[i]) continue;
      H[i] = z; V[i] = o.v; W[i] = o.w; G[i] = o.g; R[i] = o.r; M[i] = o.m;
    }
  }
  // Add a brush mark: a tapered stroke along ang, `bend` metres of sag, streaked by its bristles.
  // k: { h, v, w, g, r, m } amounts added at full strength
  dab(cx, cy, len, wid, ang, k, bend = 0, bristle = 0.5) {
    const { S, px, py } = this, hl = len / 2, hw = wid / 2 + Math.abs(bend), c = Math.cos(ang), s = Math.sin(ang), ex = Math.abs(c) * hl + Math.abs(s) * hw, ey = Math.abs(s) * hl + Math.abs(c) * hw, sd = Math.floor(this.r() * 1e6), round = len < wid * 2 && !bend;
    for (let j = Math.floor((cy - ey) / py); j <= (cy + ey) / py; j++) for (let q = Math.floor((cx - ex) / px); q <= (cx + ex) / px; q++) {
      const dx = (q + 0.5) * px - cx, dy = (j + 0.5) * py - cy, u = (dx * c + dy * s) / hl; if (u < -1 || u > 1) continue;
      const v = (-dx * s + dy * c - bend * (1 - u * u) + bend * 0.5) / (wid / 2); if (v < -1 || v > 1) continue;
      let a = round ? ss(1, 0.25, Math.hypot(u, v) * (1 + 0.14 * Math.sin(Math.atan2(v, u) * 3 + sd))) : (1 - v * v) * (1 - u * u * u * u) * ss(-1, -0.7, u);
      if (bristle) { const b = (v + 1) * 5, bi = Math.floor(b), f = b - bi, n0 = hash(bi, 0, sd), n1 = hash(bi + 1, 0, sd); a *= 1 - bristle * (n0 + (n1 - n0) * f) * ss(-0.6, 1, u + 0.4); }
      const i = wrap(j, S) * S + wrap(q, S);
      if (k.h) this.H[i] += k.h * a; if (k.v) this.V[i] += k.v * a; if (k.w) this.W[i] += k.w * a; if (k.g) this.G[i] += k.g * a; if (k.r) this.R[i] += k.r * a; if (k.m) this.M[i] = Math.max(this.M[i], k.m * a);
    }
  }
  // A crack: a wandering line that thins out. Cuts H, darkens V, and catches light on its lower lip.
  crack(x, y, ang, len, wid, { cut = 0.4, dark = 1.4, wander = 0.9, lip = 0.25, fork = 0.25 } = {}) {
    const { S, px, py, r } = this, step = Math.max(px, py) * 1.5, n = Math.ceil(len / step), home = ang; let a = ang;
    for (let q = 0; q < n; q++) {
      const t = q / n, w = wid * (1 - t) * (0.85 + 0.25 * Math.sin(q * 0.16 + home * 9)) + px * 0.7, rad = Math.ceil(w / Math.min(px, py)) + 2;
      const ci = Math.round(x / px), cj = Math.round(y / py);
      for (let j = -rad; j <= rad; j++) for (let k = -rad; k <= rad; k++) {
        const d = Math.hypot(k * px, j * py), i = wrap(cj + j, S) * S + wrap(ci + k, S), f = ss(w, w * 0.35, d) * 0.6;
        if (f > 0) { this.H[i] -= cut * f * 0.4; this.V[i] = Math.max(this.V[i] - dark * f * 0.5, -3); }
        const l = ss(w * 1.6, w * 0.6, Math.hypot(k * px, j * py - w * 1.2)); if (l > 0 && f <= 0) this.V[i] += lip * l * 0.22;
      }
      if (q % 5 === 0) a = mix(a + (r() - 0.5) * wander * 1.6, home, 0.12);
      x += Math.cos(a) * step; y += Math.sin(a) * step;
      if (fork && r() < fork * 0.02 && len > wid * 6) this.crack(x, y, a + (r() < 0.5 ? 0.8 : -0.8), len * (1 - t) * 0.5, w * 0.7, { cut, dark, wander, lip, fork: 0 });
    }
  }
  scatter(n, fn) { const { r } = this; for (let i = 0; i < n; i++) fn(r() * this.sx, r() * this.sy, r, i); return this; }
}

// ---------------------------------------------------------------- filters (all wrap)
export function blur(A, S, rad) {               // three box passes: close to a gaussian
  if (rad < 1) return A.slice();
  let a = A, b = new Float32Array(S * S); const c = new Float32Array(S * S), R = Math.round(rad), w = 1 / (2 * R + 1);
  for (let p = 0; p < 2; p++) {
    for (let j = 0; j < S; j++) { const o = j * S; let s = 0; for (let k = -R; k <= R; k++) s += a[o + wrap(k, S)]; for (let k = 0; k < S; k++) { c[o + k] = s * w; s += a[o + (k + R + 1) % S] - a[o + (k - R + S) % S]; } }
    for (let k = 0; k < S; k++) { let s = 0; for (let j = -R; j <= R; j++) s += c[wrap(j, S) * S + k]; for (let j = 0; j < S; j++) { b[j * S + k] = s * w; s += c[((j + R + 1) % S) * S + k] - c[((j - R + S) % S) * S + k]; } }
    a = b; if (!p) b = new Float32Array(S * S);
  }
  return a;
}
// The painter's filter (Kuwahara): every pixel takes the mean of the calmest quarter of its neighbourhood, which turns
// grain into flat strokes with clean edges. `guide` picks the quarter; every field in `fields` follows it.
export function planes(guide, fields, S, rad) {
  const P = S + 2 * rad + 1, sat = A => { const s = new Float64Array((P + 1) * (P + 1)); for (let j = 0; j < P; j++) { let row = 0; const o = wrap(j - rad, S) * S; for (let k = 0; k < P; k++) { row += A[o + wrap(k - rad, S)]; s[(j + 1) * (P + 1) + k + 1] = s[j * (P + 1) + k + 1] + row; } } return s; };
  const sq = new Float32Array(S * S); for (let i = 0; i < sq.length; i++) sq[i] = guide[i] * guide[i];
  const sg = sat(guide), s2 = sat(sq), sf = fields.map(sat), out = fields.map(() => new Float32Array(S * S)), n = (rad + 1) * (rad + 1), Q = P + 1;
  const box = (s, j, k) => s[(j + rad + 1) * Q + k + rad + 1] - s[j * Q + k + rad + 1] - s[(j + rad + 1) * Q + k] + s[j * Q + k];
  for (let j = 0; j < S; j++) for (let k = 0; k < S; k++) {
    let best = 1e18, bj = 0, bk = 0;
    for (let q = 0; q < 4; q++) { const jj = j + (q & 1) * rad, kk = k + (q >> 1) * rad, m = box(sg, jj, kk) / n, v = box(s2, jj, kk) / n - m * m; if (v < best) { best = v; bj = jj; bk = kk; } }
    for (let f = 0; f < fields.length; f++) out[f][j * S + k] = box(sf[f], bj, bk) / n;
  }
  return out;
}
