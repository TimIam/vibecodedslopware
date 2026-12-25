// The band. INSTRUMENTS[name](sr, midi, durSeconds, R) -> Float32Array, peak-normalised so that song gains mean something.
import { TAU, clamp, mtof, range, buf, svf, noise, mix, ad, ping, modal, saw, applyEnv, finish } from './dsp.js';

// plucked string (Karplus-Strong with exact tuning, pick position and a wooden body)
function string(sr, f, R, { sec, t60, bright, pos = 0.18, damp = 0.35, body = [[105, 2, 0.5], [215, 3, 0.45], [430, 3, 0.25]] }) {
  const y = buf(sr, sec), P = sr / f - damp, N = Math.floor(P - 0.3), frac = P - N, C = (1 - frac) / (1 + frac);
  let ex = svf(noise(sr, (N + 1) / sr, R), sr, 'lp', Math.min(sr * 0.4, bright), 0.6);
  const d = new Float32Array(N), cmb = Math.max(1, Math.round(N * pos)); let mean = 0;
  for (let i = 0; i < N; i++) { d[i] = ex[i] - 0.9 * ex[(i - cmb + N) % N]; mean += d[i] / N; }
  for (let i = 0; i < N; i++) d[i] -= mean;
  const g = Math.pow(10, -3 / (f * t60)); let k = 0, px = 0, ax = 0, ay = 0;
  for (let i = 0; i < y.length; i++) {
    const x = d[k]; y[i] = x;
    const lp = g * ((1 - damp) * x + damp * px); px = x;
    const ap = C * lp + ax - C * ay; ax = lp; ay = ap; d[k] = ap; if (++k === N) k = 0;
  }
  if (!body) return y;
  const o = y.slice(); for (const [fc, q, a] of body) mix(o, svf(y, sr, 'bp', fc, q), a * 1.6); return o;
}
const held = (dur, a, r) => t => t < a ? t / a : t < dur ? 1 : Math.exp(-(t - dur) / r);
const vib = (t, hz, depth, on = 0.35) => 1 + depth * clamp((t - on) / 0.5) * Math.sin(TAU * hz * t);
const reg = (m, lo, hi) => clamp((m - lo) / (hi - lo)); // where a note sits in its register

export const INSTRUMENTS = {
  nylon: (sr, m, d, R) => finish(string(sr, mtof(m), R, { sec: 3.0, t60: 4.6 - 2.4 * reg(m, 40, 84), bright: 2300 }), sr, 0.8, 0.5),
  uke: (sr, m, d, R) => finish(string(sr, mtof(m), R, { sec: 1.5, t60: 1.5, bright: 3300, pos: 0.26, body: [[260, 3, 0.7], [520, 3, 0.4], [980, 3, 0.2]] }), sr, 0.8, 0.4),
  steel: (sr, m, d, R) => finish(string(sr, mtof(m), R, { sec: 3.6, t60: 6 - 2.5 * reg(m, 40, 80), bright: 3600, pos: 0.12, damp: 0.22 }), sr, 0.8, 0.6),
  koto: (sr, m, d, R) => { const y = string(sr, mtof(m), R, { sec: 2.8, t60: 3.4, bright: 4300, pos: 0.08, damp: 0.26, body: [[320, 3, 0.5], [710, 4, 0.35], [1250, 4, 0.2]] }); modal(y, sr, 0, [[1700, 0.12, 0.006]]); return finish(svf(y, sr, 'lp', 5200, 0.6), sr, 0.8, 0.5); },
  bass: (sr, m, d, R) => { const y = string(sr, mtof(m), R, { sec: 2.2, t60: 2.4, bright: 700, pos: 0.3, damp: 0.5, body: [[90, 2, 0.6], [180, 2, 0.3]] }); return finish(svf(y, sr, 'lp', 900), sr, 0.8, 0.5, 0.004); },
  marimba: (sr, m, d, R) => { const y = buf(sr, 1.5), f = mtof(m), k = 0.42 - 0.26 * reg(m, 48, 84); modal(y, sr, 0, [[f, 1, k], [f * 3.93, 0.2, k * 0.22], [f * 9.2, 0.05, k * 0.07]]); mix(y, svf(noise(sr, 0.02, R, ad(0.001, 0.004)), sr, 'lp', 900), 0.3); return finish(y, sr, 0.8, 0.2, 0.0012); },
  kalimba: (sr, m, d, R) => { const y = buf(sr, 1.8), f = mtof(m); modal(y, sr, 0, [[f, 1, 0.42], [f * 2, 0.12, 0.2], [f * 5.42, 0.1, 0.045]]); mix(y, svf(noise(sr, 0.03, R, ad(0.0008, 0.006)), sr, 'bp', 700, 1), 0.35); return finish(y, sr, 0.8, 0.3, 0.001); },
  vibes: (sr, m, d) => { const y = buf(sr, 3.6), f = mtof(m); modal(y, sr, 0, [[f, 1, 1.05], [f * 4, 0.16, 0.3], [f * 10, 0.03, 0.05]]); return finish(applyEnv(y, sr, t => 1 + 0.13 * Math.sin(TAU * 4.4 * t)), sr, 0.8, 0.8, 0.002); },
  glass: (sr, m, d) => { const y = buf(sr, 4), f = mtof(m); modal(y, sr, 0, [[f, 1, 1.0], [f * 2.003, 0.25, 0.6], [f * 2.76, 0.12, 0.28], [f * 5.4, 0.04, 0.1]]); return finish(y, sr, 0.8, 0.9, 0.003); },
  piano: (sr, m, d, R) => { // felted upright: soft hammer, two-stage decay
    const y = buf(sr, 4.2), f = mtof(m), B = 0.00035 * Math.pow(2, (m - 60) / 14), k = 1.9 - 1.1 * reg(m, 40, 88);
    for (let n = 1; n <= 9 && n * f < 7000; n++) { const fn = n * f * Math.sqrt(1 + B * n * n), a = Math.pow(n, -1.55) * Math.exp(-n * f / 3200) * (1 - 0.6 * Math.abs(Math.sin(n * Math.PI / 8)) * (n % 7 === 0)); ping(y, sr, 0, fn, a * 0.7, k / (1 + 0.35 * n) * 0.45, { attack: 0.004 }); ping(y, sr, 0, fn * 1.0004, a * 0.42, k / (1 + 0.2 * n) * 1.15, { attack: 0.006, phase: 0.4 }); }
    mix(y, svf(noise(sr, 0.08, R, ad(0.003, 0.014)), sr, 'lp', 520), 0.16); return finish(y, sr, 0.8, 1, 0.002);
  },
  flute: (sr, m, d, R) => {
    const sec = d + 0.35, f = mtof(m), y = buf(sr, sec), env = held(d, 0.07, 0.07), n = svf(noise(sr, sec, R), sr, 'bp', Math.min(5000, f * 2), 1.4); let ph = 0;
    for (let i = 0; i < y.length; i++) { const t = i / sr, e = env(t), v = vib(t, 5, 0.006); ph += TAU * f * v * (1 - 0.018 * Math.exp(-t * 26)) / sr; const w = 1 + 0.12 * clamp((t - 0.35) / 0.5) * Math.sin(TAU * 5 * t); y[i] = e * w * (Math.sin(ph) + 0.3 * e * Math.sin(2 * ph) + 0.12 * e * Math.sin(3 * ph) + 0.03 * Math.sin(4 * ph)) + n[i] * e * (0.16 + 0.5 * Math.exp(-t * 22)); }
    return finish(y, sr, 0.8, 0.1, 0.004);
  },
  reed: (sr, m, d, R) => { // concertina / mouth harp family: two reeds a hair apart
    const sec = d + 0.25, f = mtof(m), x = saw(sr, sec, t => f * 1.0014 * vib(t, 5.2, 0.002), { pulse: 0.5 }); mix(x, saw(sr, sec, f * 0.9985, { pulse: 0.42, phase: 0.3 }), 0.8);
    const y = svf(x, sr, 'lp', Math.min(3600, 900 + f * 2.4), 0.7); mix(y, svf(x, sr, 'bp', 1150, 1.6), 0.4); mix(y, svf(noise(sr, sec, R), sr, 'bp', 1800, 0.7), 0.02); return finish(applyEnv(y, sr, held(d, 0.05, 0.045)), sr, 0.8, 0.08, 0.004);
  },
  fiddle: (sr, m, d, R) => {
    const sec = d + 0.35, f = mtof(m), x = saw(sr, sec, t => f * vib(t, 5.4, 0.0065, 0.2) * (1 - 0.012 * Math.exp(-t * 18))); mix(x, noise(sr, sec, R), 0.05);
    const y = svf(x, sr, 'lp', 2300 + f, 0.7); for (const [fc, q, g] of [[290, 3, 0.5], [480, 3, 0.45], [1050, 3, 0.3], [2100, 3, 0.12]]) mix(y, svf(x, sr, 'bp', fc, q), g); return finish(applyEnv(y, sr, held(d, 0.11, 0.1)), sr, 0.8, 0.1, 0.004);
  },
  strings: (sr, m, d, R) => { // section pad: five players, slow bows
    const sec = d + 1.6, f = mtof(m), x = buf(sr, sec); for (let i = 0; i < 5; i++) { const det = 1 + (i - 2) * 0.0024 + 0.0006 * R(), hz = range(R, 4.6, 5.6); mix(x, saw(sr, sec, t => f * det * vib(t, hz, 0.003), { phase: R() }), 0.2); }
    const y = svf(svf(x, sr, 'lp', 700 + f * 1.4, 0.6), sr, 'lp', 2600, 0.6); return finish(applyEnv(y, sr, held(d, Math.min(0.9, d * 0.4), 0.42)), sr, 0.8, 0.3, 0.01);
  },
  spic: (sr, m, d, R) => { const f = mtof(m), x = saw(sr, 0.4, f); mix(x, saw(sr, 0.4, f * 1.004, { phase: 0.4 }), 0.8); mix(x, noise(sr, 0.4, R), 0.12); return finish(applyEnv(svf(x, sr, 'lp', t => 500 + f + 1900 * Math.exp(-t * 26), 0.8), sr, ad(0.008, 0.075)), sr, 0.8, 0.05, 0.002); },
  horns: (sr, m, d, R) => { const sec = d + 0.5, f = mtof(m), x = saw(sr, sec, t => f * (1 - 0.01 * Math.exp(-t * 14))); mix(x, saw(sr, sec, f * 1.003, { phase: 0.5 }), 0.7); const rise = Math.min(0.5, d * 0.45); return finish(applyEnv(svf(x, sr, 'lp', t => 260 + f * 0.8 + 1300 * clamp(t / rise) * Math.exp(-Math.max(0, t - d) * 6), 0.8), sr, held(d, rise * 0.6 + 0.02, 0.12)), sr, 0.8, 0.12, 0.004); },
  // percussion: midi only picks a variant
  frame: (sr, m, d, R) => { const y = buf(sr, 0.9); ping(y, sr, 0, 92, 1, 0.14, { attack: 0.003, glide: 0.8, gt: 0.04 }); modal(y, sr, 0, [[151, 0.35, 0.08], [214, 0.2, 0.05]]); mix(y, svf(noise(sr, 0.05, R, ad(0.001, 0.01)), sr, 'lp', 900), 0.35); return finish(y, sr, 0.8, 0.2, 0.002); },
  hand: (sr, m, d, R) => { const y = buf(sr, 0.4), f = mtof(m); ping(y, sr, 0, f, 1, 0.06, { attack: 0.0015, glide: 0.88, gt: 0.03 }); modal(y, sr, 0, [[f * 1.59, 0.35, 0.035], [f * 2.3, 0.16, 0.02]]); mix(y, svf(noise(sr, 0.03, R, ad(0.0006, 0.005)), sr, 'bp', 1200, 0.7), 0.3); return finish(y, sr, 0.8, 0.1, 0.001); },
  taiko: (sr, m, d, R) => { const y = buf(sr, 1.6); ping(y, sr, 0, 66, 1, 0.28, { attack: 0.003, glide: 0.76, gt: 0.06 }); modal(y, sr, 0, [[108, 0.45, 0.14], [163, 0.25, 0.08]]); mix(y, svf(noise(sr, 0.1, R, ad(0.001, 0.016)), sr, 'lp', 1100), 0.5); return finish(y, sr, 0.85, 0.4, 0.002); },
  shaker: (sr, m, d, R) => finish(svf(noise(sr, 0.13, R, t => Math.exp(-(((t - 0.03) / 0.017) ** 2))), sr, 'bp', 4300, 0.9), sr, 0.5, 0.03, 0.002),
  brush: (sr, m, d, R) => finish(svf(noise(sr, 0.35, R, t => Math.exp(-(((t - 0.06) / 0.04) ** 2)) + 0.25 * Math.exp(-t * 12)), sr, 'bp', 2300, 0.6), sr, 0.5, 0.08, 0.004),
  wood: (sr, m) => { const y = buf(sr, 0.2), f = mtof(m); modal(y, sr, 0, [[f, 1, 0.022], [f * 2.4, 0.3, 0.01]]); return finish(y, sr, 0.7, 0.03, 0.0006); },
};
