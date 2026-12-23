// Sound-making tools. Pure maths on Float32Arrays: runs in a worker, on the page, or in Node.
const TAU = Math.PI * 2;

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const db = d => Math.pow(10, d / 20);
// Piecewise-linear curve through [[t, v], ...]
export function curve(pts) {
  return t => {
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (t <= pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0] || 1e-9); }
    }
    return pts[pts.length - 1][1];
  };
}
const fnOf = f => typeof f === 'function' ? f : null;

export class Syn {
  constructor(sr, seed) { this.sr = sr; this.r = rng(seed); }
  // random helpers
  u(a, b) { return a + (b - a) * this.r(); }
  jit(x, amt) { return x * (1 + (this.r() * 2 - 1) * amt); }
  pick(list) { return list[Math.floor(this.r() * list.length) % list.length]; }

  buf(sec) { return new Float32Array(Math.max(1, Math.round(sec * this.sr))); }
  noise(sec) { const b = this.buf(sec), r = this.r; for (let i = 0; i < b.length; i++) b[i] = r() * 2 - 1; return b; }
  pink(sec) {
    const b = this.buf(sec), r = this.r; let p0 = 0, p1 = 0, p2 = 0;
    for (let i = 0; i < b.length; i++) {
      const w = r() * 2 - 1;
      p0 = 0.99765 * p0 + w * 0.0990460; p1 = 0.96300 * p1 + w * 0.2965164; p2 = 0.57000 * p2 + w * 1.0526913;
      b[i] = (p0 + p1 + p2 + w * 0.1848) * 0.22;
    }
    return b;
  }
  // Slow random wobble in [-1, 1], about `hz` turns a second. Returns a function of time.
  wander(hz) {
    const v = [], r = this.r;
    return t => {
      const x = Math.max(0, t * hz), i = Math.floor(x), f = x - i;
      while (v.length < i + 2) v.push(r() * 2 - 1);
      return lerp(v[i], v[i + 1], f * f * (3 - 2 * f));
    };
  }
  // State variable filter. f may be a number or a function of time.
  svf(b, mode, f, q = 0.707) {
    const sr = this.sr, F = fnOf(f), k = 1 / q; let g = 0, a1 = 0, a2 = 0, a3 = 0, s1 = 0, s2 = 0;
    const set = hz => { g = Math.tan(Math.PI * clamp(hz, 8, sr * 0.47) / sr); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; };
    if (!F) set(f);
    const m = mode === 'lp' ? 0 : mode === 'hp' ? 1 : 2;
    for (let i = 0; i < b.length; i++) {
      if (F && (i & 15) === 0) set(F(i / sr));
      const x = b[i], v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      b[i] = m === 0 ? v2 : m === 1 ? x - k * v1 - v2 : k * v1;
    }
    return b;
  }
  env(b, fn) { const d = 1 / this.sr; for (let i = 0; i < b.length; i++) b[i] *= fn(i * d); return b; }
  // Quick attack, exponential decay (dec = time to fall 60 dB)
  ad(b, att, dec, at = 0) {
    const kk = 6.9 / dec;
    return this.env(b, t => { t -= at; return t < 0 ? 0 : (t < att ? t / att : Math.exp(-(t - att) * kk)); });
  }
  add(dst, src, at = 0, g = 1) {
    let o = Math.round(at * this.sr);
    for (let i = 0; i < src.length; i++, o++) if (o >= 0 && o < dst.length) dst[o] += src[i] * g;
    return dst;
  }
  // Same, but what runs past the end comes back in at the start: for loops
  wrap(dst, src, at = 0, g = 1) {
    const o = Math.round(at * this.sr), n = dst.length;
    for (let i = 0; i < src.length; i++) dst[(((o + i) % n) + n) % n] += src[i] * g;
    return dst;
  }
  // Oscillator. harm = list of harmonic levels. f and a may be functions of time.
  tone(sec, f, a = 1, harm = null) {
    const b = this.buf(sec), sr = this.sr, F = fnOf(f), A = fnOf(a); let ph = this.r(), hz = F ? F(0) : f;
    for (let i = 0; i < b.length; i++) {
      const t = i / sr;
      if (F && (i & 7) === 0) hz = F(t);
      ph += hz / sr; if (ph > 1) ph -= 1;
      let s = 0;
      if (!harm) s = Math.sin(TAU * ph);
      else for (let h = 0; h < harm.length; h++) if (harm[h] && hz * (h + 1) < sr * 0.45) s += harm[h] * Math.sin(TAU * ph * (h + 1));
      b[i] = s * (A ? A(t) : a);
    }
    return b;
  }
  // Low body thump: a sine that falls in pitch
  thump(dst, at, f0, f1, dec, g) {
    const n = Math.min(dst.length, Math.round(dec * 1.2 * this.sr)), sr = this.sr; let ph = 0, o = Math.round(at * sr);
    for (let i = 0; i < n; i++, o++) {
      const t = i / sr, f = f1 + (f0 - f1) * Math.exp(-t * 28);
      ph += f / sr;
      const e = Math.min(1, t / 0.0025) * Math.exp(-6.9 * t / dec);
      if (o >= 0 && o < dst.length) dst[o] += Math.sin(TAU * ph) * e * g;
    }
    return dst;
  }
  // Things that ring when struck: modes = [[hz, decay60, level], ...]
  strike(dst, at, modes, g = 1, wob = 0.02) {
    const sr = this.sr;
    for (const [f0, d, a] of modes) {
      const f = this.jit(f0, wob); if (f > sr * 0.45) continue;
      const w = TAU * f / sr, rr = Math.exp(-6.9 / (d * sr)), c = 2 * rr * Math.cos(w), r2 = rr * rr;
      let y1 = 0, y2 = 0, o = Math.round(at * sr); const n = Math.min(Math.round(d * 1.15 * sr), dst.length - o);
      let x = Math.sin(w) * a * g;
      for (let i = 0; i < n; i++, o++) { const y = x + c * y1 - r2 * y2; x = 0; y2 = y1; y1 = y; if (o >= 0) dst[o] += y; }
    }
    return dst;
  }
  // Run an excitation through parallel ringing modes: [[hz, decay60, level], ...]
  body(exc, modes) {
    const out = new Float32Array(exc.length), sr = this.sr;
    for (const [f, d, a] of modes) {
      if (f > sr * 0.45) continue;
      const rr = Math.exp(-6.9 / (d * sr)), w = TAU * f / sr, c = 2 * rr * Math.cos(w), r2 = rr * rr, g = a * (1 - r2);
      let y1 = 0, y2 = 0, x2 = 0, x1 = 0;
      for (let i = 0; i < exc.length; i++) { const x = exc[i], y = g * (x - x2) + c * y1 - r2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] += y; }
    }
    return out;
  }
  // Snow is thousands of tiny breaking bonds: scatter very short bursts, a few loud, most tiny.
  // o = { n, t0, t1, f:[lo,hi], d:[lo,hi] seconds, shape(0..1)->density, pow, g }
  grains(dst, o) {
    const sr = this.sr, r = this.r, pow = o.pow ?? 3, sh = o.shape;
    for (let k = 0; k < o.n; k++) {
      let u = r(); if (sh) { let tries = 0; while (r() > sh(u) && tries++ < 12) u = r(); }
      const at = o.t0 + (o.t1 - o.t0) * u, f = o.f[0] * Math.pow(o.f[1] / o.f[0], r()), d = o.d[0] + (o.d[1] - o.d[0]) * r();
      const amp = (o.g ?? 1) * (0.06 + Math.pow(r(), pow)) * (r() < 0.5 ? -1 : 1), n = Math.round(d * sr), w = TAU * f / sr;
      let p = Math.round(at * sr); const kd = 5 / n, ph = r() * 6.28; let lp = 0;
      for (let i = 0; i < n; i++, p++) {
        lp += (r() * 2 - 1 - lp) * 0.6;
        if (p >= 0 && p < dst.length) dst[p] += amp * Math.exp(-i * kd) * Math.min(1, i / 3) * (0.62 * Math.sin(w * i + ph) + 0.5 * lp);
      }
    }
    return dst;
  }
  // Stick-slip friction (squeaks, creaks): a jittery train of little releases, f(t) of them a second, level a(t).
  slip(sec, f, a, jitter = 0.1) {
    const b = this.buf(sec), sr = this.sr, r = this.r; let t = 0.0005;
    while (t < sec) {
      const hz = Math.max(4, f(t)), amp = a(t) * (0.75 + 0.5 * r()), p = Math.floor(t * sr), w = Math.max(2, Math.round(sr * Math.min(0.0009, 0.22 / hz)));
      for (let i = 0; i < w && p + i < b.length; i++) b[p + i] += amp * (1 - i / w);
      t += (1 + (r() * 2 - 1) * jitter) / hz;
    }
    return b;
  }
  sat(b, drive) { const n = 1 / Math.tanh(drive); for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * drive) * n; return b; }
  fade(b, a = 0.002, z = 0.02) {
    const na = Math.min(b.length, Math.round(a * this.sr)), nz = Math.min(b.length, Math.round(z * this.sr));
    for (let i = 0; i < na; i++) b[i] *= i / na;
    for (let i = 0; i < nz; i++) b[b.length - 1 - i] *= i / nz;
    return b;
  }
  // Fold the tail over the head so that the clip loops without a seam. Shortens it by xf seconds.
  loop(b, xf) {
    const n = Math.round(xf * this.sr), L = b.length - n, out = b.slice(0, L);
    for (let i = 0; i < n; i++) { const t = i / n; out[i] = b[i] * Math.sin(t * Math.PI / 2) + b[L + i] * Math.cos(t * Math.PI / 2); }
    return out;
  }
  peak(b) { let p = 0; for (let i = 0; i < b.length; i++) { const a = Math.abs(b[i]); if (a > p) p = a; } return p; }
}

// Loudest 100 ms, weighted roughly like the ear, in dB. Shared by the finisher and the checker.
export function loudness(chans, sr) {
  const n = chans[0].length, win = Math.max(1, Math.round(0.1 * sr)), pow = new Float32Array(n);
  for (const c of chans) {
    const kh = Math.exp(-TAU * 90 / sr), kl = 1 - Math.exp(-TAU * 1500 / sr); let hp = 0, x1 = 0, lp = 0;
    for (let i = 0; i < n; i++) { hp = kh * (hp + c[i] - x1); x1 = c[i]; lp += (hp - lp) * kl; const y = lp + (hp - lp) * 1.55; pow[i] += y * y / chans.length; }
  }
  let s = 0, best = 0;
  for (let i = 0; i < n; i++) { s += pow[i]; if (i >= win) s -= pow[i - win]; if (s > best) best = s; }
  return 10 * Math.log10(best / win + 1e-12);
}

// Every clip leaves here equally loud (or as loud as its peaks allow), so mix levels in the tables mean something.
export function finish(chans, sr, target = -17, ceil = 0.89, loop = false) {
  for (const c of chans) {
    let x1 = 0, y = 0; const k = Math.exp(-TAU * 22 / sr);
    if (loop) for (let i = 0; i < c.length; i++) { y = k * (y + c[i] - x1); x1 = c[i]; }      // once round first, so that the filter's own start is not a seam
    for (let i = 0; i < c.length; i++) { y = k * (y + c[i] - x1); x1 = c[i]; c[i] = y; }
  }
  let p = 0; for (const c of chans) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > p) p = a; }
  if (p < 1e-7) return chans;
  // Round off stray spikes up to 7 dB so that short sounds can still reach the target
  let g = db(target - loudness(chans, sr)); const over = p * g / ceil;
  if (over > 1) {
    const knee = ceil * 0.55; if (over > 2.2) g *= 2.2 / over;
    for (const c of chans) for (let i = 0; i < c.length; i++) { const x = c[i] * g, a = Math.abs(x); c[i] = a <= knee ? x : Math.sign(x) * (knee + (ceil - knee) * Math.tanh((a - knee) / (ceil - knee))); }
  } else for (const c of chans) for (let i = 0; i < c.length; i++) c[i] *= g;
  return chans;
}
