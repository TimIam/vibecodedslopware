// Small sample-domain toolkit. Every one-shot sound in the game is computed into a Float32Array with these, so the
// same code runs live, in an OfflineAudioContext and in node.
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const range = (R, a, b) => a + (b - a) * R();
export const logRange = (R, a, b) => a * Math.pow(b / a, R());
export const buf = (sr, sec) => new Float32Array(Math.max(1, Math.ceil(sr * sec)));

// Zero-delay state variable filter. fc may be a number or fn(seconds). type: lp | hp | bp (bp has unity peak gain).
export function svf(x, sr, type, fc, q = 0.7) {
  const y = new Float32Array(x.length), fn = typeof fc === 'function' ? fc : null, k = 1 / q;
  let g = 0, a1 = 0, a2 = 0, a3 = 0, s1 = 0, s2 = 0;
  for (let i = 0; i < x.length; i++) {
    if (i === 0 || (fn && (i & 15) === 0)) {
      g = Math.tan(Math.PI * clamp(fn ? fn(i / sr) : fc, 10, sr * 0.45) / sr);
      a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
    }
    const v3 = x[i] - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
    s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
    y[i] = type === 'lp' ? v2 : type === 'bp' ? v1 * k : x[i] - k * v1 - v2;
  }
  return y;
}
// noise shaped by an envelope fn(seconds)
export function noise(sr, sec, R, env = () => 1) {
  const y = buf(sr, sec);
  for (let i = 0; i < y.length; i++) y[i] = (R() * 2 - 1) * env(i / sr);
  return y;
}
export function mix(out, x, gain = 1, at = 0, sr = 1) {
  const o = Math.round(at * sr), n = Math.min(x.length, out.length - o);
  for (let i = Math.max(0, -o); i < n; i++) out[o + i] += x[i] * gain;
  return out;
}
// attack / exponential decay
export const ad = (a, d) => t => t < 0 ? 0 : (t < a ? t / a : Math.exp(-(t - a) / d));
export const bump = (c, w) => t => Math.exp(-((t - c) ** 2) / (2 * w * w));
// decaying partial with an optional pitch glide (glide = final/initial ratio, reached with time constant gt)
export function ping(out, sr, at, f, amp, tau, { attack = 0.0006, glide = 1, gt = tau, phase = 0 } = {}) {
  let i = Math.max(0, Math.round(at * sr)), ph = phase;
  const end = Math.min(out.length, i + Math.ceil(sr * (tau * 7 + attack)));
  for (let n = 0; i < end; i++, n++) {
    const t = n / sr, fr = glide === 1 ? f : f * (glide + (1 - glide) * Math.exp(-t / gt));
    ph += TAU * fr / sr;
    out[i] += Math.sin(ph) * amp * Math.exp(-t / tau) * (t < attack ? t / attack : 1);
  }
}
// an air bubble closing under water: rises in pitch as it dies (this is what makes water sound like water)
export function bubble(out, sr, at, f, amp, { rise = 1.5, q = 1 } = {}) {
  ping(out, sr, at, f, amp, 14 / f * q, { attack: 0.8 / f + 0.0004, glide: rise, gt: 22 / f * q });
}
// struck object: list of [freq, amp, tau]
export function modal(out, sr, at, modes, gain = 1, scale = 1) { for (const [f, a, t] of modes) ping(out, sr, at, f * scale, a * gain, t); }

// band-limited saw/pulse (polyBLEP). f, pw: number or fn(seconds)
export function saw(sr, sec, f, { pulse = 0, phase = 0 } = {}) {
  const y = buf(sr, sec), fn = typeof f === 'function' ? f : () => f;
  let p = phase, d = 0;
  const blep = (t, dt) => t < dt ? (t /= dt, t + t - t * t - 1) : t > 1 - dt ? (t = (t - 1) / dt, t * t + t + t + 1) : 0;
  for (let i = 0; i < y.length; i++) {
    if ((i & 7) === 0) d = fn(i / sr) / sr;
    p += d; if (p >= 1) p -= 1;
    let v = 2 * p - 1 - blep(p, d);
    if (pulse) { let r = p + pulse; if (r >= 1) r -= 1; v -= 2 * r - 1 - blep(r, d); }
    y[i] = v;
  }
  return y;
}
export function applyEnv(x, sr, env) { for (let i = 0; i < x.length; i++) x[i] *= env(i / sr); return x; }
// remove DC, normalise the peak, and taper both ends so nothing clicks
export function finish(x, sr, peak = 0.8, fadeOut = 0.012, fadeIn = 0.0004) {
  let r = 0, px = 0, m = 0; const c = 1 - TAU * 18 / sr;
  for (let i = 0; i < x.length; i++) { r = x[i] - px + c * r; px = x[i]; x[i] = r; m = Math.max(m, Math.abs(r)); }
  const g = m > 0 ? peak / m : 0, a = Math.max(1, fadeIn * sr), b = Math.min(x.length, Math.max(1, fadeOut * sr));
  for (let i = 0; i < x.length; i++) x[i] *= g * Math.min(1, i / a, (x.length - 1 - i) / b);
  return x;
}
// make the tail flow into the head so the buffer loops without a seam
export function loopable(x, sr, fade = 0.5) {
  const n = Math.round(fade * sr), y = x.slice(0, x.length - n);
  for (let i = 0; i < n; i++) { const t = i / n; y[i] = x[i] * Math.sqrt(t) + x[x.length - n + i] * Math.sqrt(1 - t); }
  return y;
}
export function rmsNorm(x, target) {
  let s = 0; for (const v of x) s += v * v;
  const g = target / Math.sqrt(s / x.length || 1); for (let i = 0; i < x.length; i++) x[i] *= g; return x;
}
export function colouredNoise(sr, sec, R, kind) {
  const n = Math.ceil(sr * sec), y = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, br = 0;
  for (let i = 0; i < n; i++) {
    const w = R() * 2 - 1;
    if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; y[i] = b0 + b1 + b2 + w * 0.1848; }
    else if (kind === 'brown') { br = 0.9985 * br + w * 0.05; y[i] = br; }
    else y[i] = w;
  }
  return y;
}
