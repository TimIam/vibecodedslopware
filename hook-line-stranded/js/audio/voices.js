// Every recorded-sounding one-shot and loop, computed from physics-ish models: bubbles, struck modes, stick-slip,
// grains, throats. voices[name](sr, R) -> Float32Array. LOOPS are seamless.
import { TAU, clamp, lerp, range, logRange, buf, svf, noise, mix, ad, bump, ping, bubble, modal, saw, applyEnv, finish, loopable, rmsNorm } from './dsp.js';

const out = (sr, sec) => buf(sr, sec);
// grains: short filtered noise ticks, for sand, leaves, fire, foam
function grains(sr, sec, R, { rate, lo, hi, q = 2, tau = [0.001, 0.005], env = () => 1 }) {
  const y = out(sr, sec), bands = 5, layers = Array.from({ length: bands }, () => out(sr, sec));
  const n = Math.round(rate * sec);
  for (let i = 0; i < n; i++) {
    const at = R() * sec, a = env(at) * Math.pow(R(), 2.2); if (a < 0.002) continue;
    const l = layers[(R() * bands) | 0], t = range(R, ...tau), o = (at * sr) | 0, len = Math.min(l.length - o, (t * 6 * sr) | 0);
    for (let k = 0; k < len; k++) l[o + k] += (R() * 2 - 1) * a * Math.exp(-k / sr / t);
  }
  layers.forEach((l, i) => mix(y, svf(l, sr, 'bp', lo * Math.pow(hi / lo, i / (bands - 1)), q)));
  return y;
}
// stick-slip friction: jittered pulses exciting wooden (or rope, or cork) resonances
function creak(sr, R, { sec = 0.9, rate = [28, 70], modes = [310, 620, 1130, 1850], q = 14, air = 0.05 }) {
  const x = out(sr, sec), a = range(R, ...rate), b = range(R, ...rate), wob = range(R, 1, 3);
  let t = 0.01;
  while (t < sec) {
    const u = t / sec, r = lerp(a, b, u) * (1 + 0.25 * Math.sin(u * TAU * wob)), amp = Math.sin(Math.PI * u) ** 0.8 * range(R, 0.5, 1), i = (t * sr) | 0;
    for (let k = 0; k < 24 && i + k < x.length; k++) x[i + k] += amp * (k < 6 ? 1 : -0.33);
    t += 1 / r * range(R, 0.75, 1.3);
  }
  const y = out(sr, sec);
  modes.forEach((f, i) => mix(y, svf(x, sr, 'bp', f * range(R, 0.93, 1.07), q), 1 / (1 + i * 0.75)));
  mix(y, svf(noise(sr, sec, R, t => Math.sin(Math.PI * t / sec) ** 2), sr, 'bp', modes[1], 1), air);
  return y;
}
// a throat: rough harmonic source through formants. f0: fn(u 0..1) Hz
function throat(sr, R, { sec, f0, formants, rough = 0.2, roughHz = 65, breath = 0.1, env, pulse = 0.35 }) {
  const j = Array.from({ length: 40 }, () => R() * 2 - 1);
  const src = saw(sr, sec, t => { const u = t / sec, k = t * 30, i = Math.floor(k) % 39; return f0(u) * (1 + 0.012 * lerp(j[i], j[i + 1], k - Math.floor(k))); }, { pulse });
  const n = noise(sr, sec, R);
  for (let i = 0; i < src.length; i++) { const t = i / sr; src[i] = (src[i] * (1 - rough * (0.5 + 0.5 * Math.sin(TAU * roughHz * t))) + n[i] * breath) * env(t / sec); }
  const y = out(sr, sec);
  for (const [f, q, g] of formants) mix(y, svf(src, sr, 'bp', typeof f === 'function' ? t => f(t / sec) : f, q), g);
  return y;
}
const arc = (a = 0.12, r = 0.3) => u => Math.min(1, u / a, (1 - u) / r) ** 1.3;

function splash(sr, R, s) { // s 0.5..2.2
  const sec = 0.9 + 0.75 * s, y = out(sr, sec);
  mix(y, svf(noise(sr, sec, R, t => ad(0.006 + 0.012 * s, 0.07 + 0.085 * s)(t) + 0.35 * bump(0.18 * s, 0.07 * s)(t)), sr, 'bp', t => 1500 / (0.75 + s * 0.35) * (0.45 + 0.8 * Math.exp(-t * 5)), 0.55), 1.25);
  mix(y, svf(noise(sr, sec, R, ad(0.03, 0.16 + 0.17 * s)), sr, 'hp', 3400, 0.6), 0.085);
  ping(y, sr, 0.004, 150 / Math.sqrt(s), 0.55 * Math.min(1.3, s), 0.05 + 0.03 * s, { glide: 0.5, attack: 0.004 });
  if (s > 1) ping(y, sr, 0.05, 88, 0.45 * (s - 0.6), 0.12, { glide: 0.6, attack: 0.02 });
  const n = 40 + 70 * s;
  for (let i = 0; i < n; i++) { const at = 0.02 + Math.pow(R(), 1.7) * 0.55 * s; bubble(y, sr, at, logRange(R, 260 / Math.sqrt(s), 1900), 0.17 * range(R, 0.3, 1) * Math.exp(-at * 1.6 / s), { rise: range(R, 1.2, 1.9), q: 1.5 }); }
  for (let i = 0; i < 26 * s; i++) { const at = 0.22 + R() * (sec - 0.35); bubble(y, sr, at, logRange(R, 900, 3400), 0.055 * R() * Math.exp(-(at - 0.2) * 1.8 / s), { rise: 1.35, q: 2 }); }
  return svf(y, sr, 'lp', 8200, 0.6);
}
function plop(sr, R, s = 1) {
  const y = out(sr, 0.75), f = range(R, 300, 400) / s;
  mix(y, svf(noise(sr, 0.75, R, ad(0.0015, 0.018 * s)), sr, 'bp', 1100 / s, 0.6), 0.55);
  ping(y, sr, 0.018, f, 0.9, 0.05 * s, { glide: 1.9, gt: 0.05 * s, attack: 0.006 });
  ping(y, sr, 0.004, 130 / s, 0.45, 0.03, { glide: 0.6 });
  for (let i = 0; i < 11; i++) { const at = 0.05 + R() * R() * 0.42; bubble(y, sr, at, logRange(R, 480, 1900), 0.22 * R() * Math.exp(-at * 4), { q: 1.7 }); }
  mix(y, svf(noise(sr, 0.75, R, ad(0.02, 0.07)), sr, 'hp', 3000), 0.05);
  return y;
}
const coin = (y, sr, R, at, g) => { const s = range(R, 0.9, 1.12); modal(y, sr, at, [[2650, 0.5, 0.05], [3710, 0.45, 0.075], [5180, 0.22, 0.045], [6900, 0.08, 0.02]], g, s); };
const knock = (y, sr, R, at, g, s = 1, dull = 1) => { modal(y, sr, at, [[128, 0.8, 0.034], [212, 0.8, 0.032], [347, 0.7, 0.026], [590, 0.5, 0.017], [960, 0.28, 0.01], [1540, 0.12, 0.006]], g, s * range(R, 0.94, 1.06)); mix(y, svf(noise(sr, 0.03, R, ad(0.0005, 0.004)), sr, 'lp', 2400 * dull, 0.7), g * 0.5, at, sr); };

export const VOICES = {
  // ---- water
  splash_small: (sr, R) => finish(splash(sr, R, range(R, 0.5, 0.7)), sr, 0.8, 0.2),
  splash: (sr, R) => finish(splash(sr, R, range(R, 0.95, 1.2)), sr, 0.8, 0.3),
  splash_big: (sr, R) => finish(splash(sr, R, range(R, 1.9, 2.3)), sr, 0.85, 0.5),
  plop: (sr, R) => finish(plop(sr, R, range(R, 0.85, 1.15)), sr, 0.8, 0.1),
  gulp: (sr, R) => finish(plop(sr, R, range(R, 1.6, 1.9)), sr, 0.8, 0.1),
  nibble: (sr, R) => { const y = out(sr, 0.35), n = R() < 0.5 ? 1 : 2; for (let i = 0; i < n; i++) { const at = 0.005 + i * 0.09; bubble(y, sr, at, range(R, 560, 780), 0.8 - i * 0.25, { q: 1.9 }); modal(y, sr, at, [[1150, 0.18, 0.006], [1730, 0.1, 0.004]]); } return finish(y, sr, 0.7); },
  lap: (sr, R) => {
    const sec = range(R, 0.7, 1.2), y = out(sr, sec), c = sec * 0.35;
    mix(y, svf(noise(sr, sec, R, bump(c, sec * 0.14)), sr, 'bp', t => 380 + 420 * bump(c, 0.12)(t), 0.8), 0.7);
    for (let i = 0; i < 16; i++) { const at = clamp(c + (R() - 0.4) * sec * 0.5, 0, sec - 0.05); bubble(y, sr, at, logRange(R, 240, 1100), 0.28 * R(), { rise: range(R, 1.1, 1.7), q: 1.8 }); }
    return finish(y, sr, 0.7, 0.2, 0.02);
  },
  drip: (sr, R) => { const y = out(sr, 0.3); bubble(y, sr, 0.004, range(R, 900, 1500), 1, { rise: 1.7, q: 2.6 }); bubble(y, sr, 0.03, range(R, 1500, 2300), 0.25, { q: 2 }); return finish(y, sr, 0.6); },
  hull_slap: (sr, R) => {
    const y = out(sr, 1.1); mix(y, svf(noise(sr, 1.1, R, ad(0.012, 0.09)), sr, 'lp', t => 300 + 900 * Math.exp(-t * 16), 0.8), 0.9);
    ping(y, sr, 0.004, range(R, 82, 110), 0.8, 0.09, { glide: 0.8, attack: 0.008 }); ping(y, sr, 0.01, range(R, 180, 230), 0.3, 0.05, { attack: 0.006 });
    for (let i = 0; i < 18; i++) bubble(y, sr, 0.06 + R() * 0.7, logRange(R, 260, 1300), 0.13 * R(), { q: 1.6 });
    return finish(y, sr, 0.75, 0.3);
  },
  // ---- feet
  step_sand: (sr, R) => {
    const y = grains(sr, 0.34, R, { rate: 5200, lo: 550, hi: 3600, q: 0.9, tau: [0.0008, 0.003], env: t => bump(0.045, 0.022)(t) + 0.62 * bump(0.165, 0.04)(t) });
    ping(y, sr, 0.012, 88, 0.5, 0.028, { glide: 0.7, attack: 0.008 }); return finish(svf(y, sr, 'lp', 5200), sr, 0.7, 0.05);
  },
  step_snow: (sr, R) => { // packed powder: a dense crunch with a squeak inside it
    const y = grains(sr, 0.42, R, { rate: 2600, lo: 420, hi: 2100, q: 2.4, tau: [0.002, 0.006], env: t => bump(0.07, 0.032)(t) + 0.8 * bump(0.2, 0.05)(t) });
    mix(y, creak(sr, R, { sec: 0.26, rate: [150, 230], modes: [880, 1420], q: 5, air: 0.2 }), 0.12, 0.08, sr);
    ping(y, sr, 0.015, 74, 0.4, 0.035, { attack: 0.01 }); return finish(y, sr, 0.7, 0.06);
  },
  step_mud: (sr, R) => {
    const y = out(sr, 0.45); mix(y, svf(noise(sr, 0.45, R, t => bump(0.05, 0.022)(t) + 0.5 * bump(0.24, 0.03)(t)), sr, 'bp', t => 420 + 900 * t, 1.1), 0.9);
    for (let i = 0; i < 14; i++) bubble(y, sr, 0.17 + R() * 0.16, logRange(R, 260, 950), 0.25 * R(), { rise: 1.8, q: 1.2 });
    ping(y, sr, 0.015, 80, 0.5, 0.03, { attack: 0.009 }); return finish(y, sr, 0.7, 0.05);
  },
  step_wood: (sr, R) => {
    const y = out(sr, 0.42), s = range(R, 0.86, 1.14); knock(y, sr, R, 0.004, 0.9, s); knock(y, sr, R, range(R, 0.1, 0.13), 0.4, s * 1.18, 0.7);
    if (R() < 0.45) mix(y, creak(sr, R, { sec: 0.3, rate: [40, 90], modes: [420, 840, 1500], q: 10 }), 0.16, 0.08, sr);
    return finish(y, sr, 0.7, 0.05);
  },
  step_stone: (sr, R) => {
    const y = out(sr, 0.26); mix(y, svf(noise(sr, 0.26, R, t => ad(0.0008, 0.009)(t) + 0.45 * ad(0.001, 0.012)(t - 0.09)), sr, 'bp', range(R, 1000, 1500), 0.7), 0.9);
    mix(y, grains(sr, 0.26, R, { rate: 900, lo: 1200, hi: 3600, env: bump(0.1, 0.04) }), 0.35); ping(y, sr, 0.003, 128, 0.5, 0.02, { glide: 0.7 }); return finish(y, sr, 0.65, 0.04);
  },
  step_water: (sr, R) => finish(mix(splash(sr, R, 0.5), plop(sr, R, 1.2), 0.5, 0.05, sr), sr, 0.7, 0.2),
  // ---- tackle
  cast: (sr, R) => { // blank loads, tip whips through, line pours off the spool
    const y = out(sr, 0.95), w = noise(sr, 0.95, R), d = range(R, 0.95, 1.08);
    mix(y, applyEnv(svf(w, sr, 'bp', t => 260 + 1150 * bump(0.2, 0.065)(t * d), 1.5), sr, t => bump(0.19, 0.06)(t * d)), 1.7);
    mix(y, applyEnv(svf(w, sr, 'bp', t => 900 + 1500 * bump(0.21, 0.05)(t * d), 6), sr, t => bump(0.21, 0.038)(t * d)), 0.75);
    mix(y, applyEnv(svf(w, sr, 'bp', t => 2600 - 1300 * t, 1.2), sr, t => t < 0.2 ? 0 : (1 - Math.exp(-(t - 0.2) * 40)) * Math.exp(-(t - 0.2) * 5) * (0.75 + 0.25 * Math.sin(TAU * 34 * t))), 0.16);
    modal(y, sr, 0.235, [[1420, 0.08, 0.008], [2300, 0.05, 0.005]]);
    return finish(y, sr, 0.75, 0.2);
  },
  reel_tick: (sr, R) => { const y = out(sr, 0.05), s = range(R, 0.93, 1.07); modal(y, sr, 0.0008, [[620, 0.55, 0.006], [1480, 0.6, 0.004], [2350, 0.5, 0.0032], [3650, 0.22, 0.002]], 1, s); modal(y, sr, 0.0075, [[540, 0.2, 0.005], [1300, 0.18, 0.003]], 1, s); mix(y, svf(noise(sr, 0.006, R, ad(0.0002, 0.0009)), sr, 'bp', 2100, 0.8), 0.4); return finish(y, sr, 0.7, 0.008); },
  bail: (sr, R) => { const y = out(sr, 0.2); modal(y, sr, 0.002, [[760, 0.6, 0.012], [1690, 0.6, 0.011], [2840, 0.35, 0.008]]); modal(y, sr, 0.055, [[690, 0.4, 0.014], [1510, 0.35, 0.01]]); mix(y, svf(noise(sr, 0.02, R, ad(0.0004, 0.003)), sr, 'lp', 2800), 0.4); return finish(y, sr, 0.7); },
  snap: (sr, R) => { // crack, a slack twang falling in pitch, rod springing back
    const y = out(sr, 1.0); mix(y, svf(noise(sr, 0.05, R, ad(0.0003, 0.0035)), sr, 'bp', 1900, 0.55), 1.7);
    [1, 2.01, 3.03, 4.06].forEach((h, i) => ping(y, sr, 0.004, 430 * h, 0.5 / (1 + i * 0.9), 0.12 / (1 + i * 0.4), { glide: 0.42, gt: 0.09 }));
    mix(y, applyEnv(svf(noise(sr, 1, R), sr, 'bp', t => 1300 * Math.exp(-t * 5) + 260, 1.6), sr, bump(0.13, 0.05)), 0.8);
    for (let i = 0; i < 6; i++) modal(y, sr, 0.16 + i * 0.052, [[210, 0.34 * Math.exp(-i * 0.6), 0.014], [470, 0.16 * Math.exp(-i * 0.6), 0.01]]);
    return finish(y, sr, 0.8, 0.2);
  },
  slip: (sr, R) => { const y = out(sr, 0.6); [1, 2, 3].forEach((h, i) => ping(y, sr, 0.002, 210 * h, 0.5 / h, 0.11 / h, { glide: 0.62, gt: 0.07 })); mix(y, applyEnv(svf(noise(sr, 0.6, R), sr, 'bp', t => 900 * Math.exp(-t * 4) + 200, 1.4), sr, bump(0.11, 0.045)), 1.0); return finish(y, sr, 0.65, 0.15); },
  rod_creak: (sr, R) => finish(creak(sr, R, { sec: range(R, 0.35, 0.8), rate: [55, 130], modes: [520, 960, 1540, 2300], q: 11, air: 0.03 }), sr, 0.65, 0.1),
  hook_set: (sr, R) => { const y = out(sr, 0.4); mix(y, applyEnv(svf(noise(sr, 0.4, R), sr, 'bp', t => 300 + 1300 * bump(0.07, 0.03)(t), 1.6), sr, bump(0.07, 0.028)), 1.4); [1, 2, 3].forEach(h => ping(y, sr, 0.08, 165 * h, 0.5 / h, 0.08 / h, { glide: 1.2 })); return finish(y, sr, 0.75, 0.1); },
  rod_bell: (sr, R) => { const y = out(sr, 0.9); for (const [i, at] of [0.002, 0.085, 0.15, 0.26].entries()) modal(y, sr, at, [[1870, 0.6, 0.13], [2790, 0.22, 0.07], [4410, 0.09, 0.03], [930, 0.12, 0.05]], [1, 0.75, 0.6, 0.35][i], range(R, 0.997, 1.003)); return finish(y, sr, 0.6, 0.2); },
  flop: (sr, R) => { const y = out(sr, 0.9); let at = 0.005; for (let i = 0; i < 4; i++) { const g = 1 - i * 0.2; mix(y, svf(noise(sr, 0.12, R, ad(0.0012, 0.016)), sr, 'bp', range(R, 600, 1000), 0.6), g, at, sr); ping(y, sr, at, range(R, 120, 160), 0.7 * g, 0.022, { glide: 0.65 }); for (let k = 0; k < 4; k++) bubble(y, sr, at + 0.015 + R() * 0.05, logRange(R, 500, 1500), 0.12 * R()); at += range(R, 0.12, 0.24); } return finish(y, sr, 0.75, 0.1); },
  // ---- shop, camp, UI
  sell: (sr, R) => { const y = out(sr, 1.0); knock(y, sr, R, 0.004, 0.55, 1.3); let at = 0.05; for (let i = 0; i < 8; i++) { coin(y, sr, R, at, range(R, 0.3, 0.75) * (1 - i * 0.07)); at += range(R, 0.03, 0.085); } mix(y, svf(noise(sr, 0.5, R, bump(0.2, 0.09)), sr, 'bp', 1700, 0.7), 0.04); return finish(svf(y, sr, 'lp', 3600), sr, 0.65, 0.2); },
  buy: (sr, R) => { const y = out(sr, 0.9); coin(y, sr, R, 0.004, 0.4); coin(y, sr, R, 0.07, 0.5); coin(y, sr, R, 0.12, 0.3); mix(y, grains(sr, 0.35, R, { rate: 700, lo: 500, hi: 2000, env: bump(0.17, 0.06) }), 0.5, 0.12, sr); knock(y, sr, R, 0.36, 0.9, 0.95, 0.6); return finish(svf(y, sr, 'lp', 6500), sr, 0.65, 0.2); },
  eat: (sr, R) => { const y = out(sr, 1.3); for (let b = 0; b < 3; b++) { const at = 0.02 + b * 0.38; mix(y, grains(sr, 0.22, R, { rate: 900 - b * 200, lo: 400, hi: 2200, q: 1.8, tau: [0.002, 0.007], env: t => bump(0.05, 0.022)(t) + 0.5 * bump(0.13, 0.03)(t) }), 1 - b * 0.22, at, sr); ping(y, sr, at + 0.03, 135, 0.22, 0.025, { attack: 0.006 }); } return finish(y, sr, 0.65, 0.1); },
  ui_click: (sr, R) => { const y = out(sr, 0.09); modal(y, sr, 0.0015, [[640, 0.7, 0.011], [1290, 0.35, 0.007], [2100, 0.1, 0.004]], 1, range(R, 0.98, 1.02)); return finish(y, sr, 0.6); },
  ui_open: (sr, R) => { const y = grains(sr, 0.4, R, { rate: 2400, lo: 700, hi: 3200, q: 0.9, env: t => 0.7 * bump(0.11, 0.045)(t) + 0.3 * bump(0.22, 0.04)(t) }); mix(y, svf(noise(sr, 0.4, R, bump(0.13, 0.05)), sr, 'bp', t => 500 + 2200 * t, 1), 0.5); modal(y, sr, 0.24, [[330, 0.3, 0.02], [660, 0.2, 0.013]]); return finish(y, sr, 0.55, 0.06); },
  salvage: (sr, R) => { const y = out(sr, 1.6); mix(y, splash(sr, R, 0.55), 0.45, 0, sr); knock(y, sr, R, 0.28, 0.9, 0.75); knock(y, sr, R, 0.42, 0.5, 0.95); mix(y, creak(sr, R, { sec: 0.4 }), 0.25, 0.42, sr); for (let i = 0; i < 9; i++) bubble(y, sr, 0.5 + i * range(R, 0.07, 0.11), logRange(R, 900, 2000), 0.16 * Math.exp(-i * 0.25), { q: 2 }); return finish(y, sr, 0.75, 0.2); },
  build: (sr, R) => { const y = out(sr, 1.7), hit = (at, g) => { knock(y, sr, R, at, g, 1.25); modal(y, sr, at, [[1350, 0.16, 0.03], [2260, 0.1, 0.022], [3300, 0.05, 0.012]], g); }; hit(0.005, 0.8); hit(0.27, 0.95); hit(0.52, 1); mix(y, creak(sr, R, { sec: 0.35, rate: [60, 110] }), 0.2, 0.68, sr); knock(y, sr, R, 1.02, 0.95, 0.7, 0.6); return finish(y, sr, 0.75, 0.25); },
  horn: (sr, R) => {
    const sec = 2.4, y = out(sr, sec), env = t => Math.min(1, t / 0.09) * (t > 1.7 ? Math.exp(-(t - 1.7) * 7) : 1);
    for (const [f, g] of [[116.5, 0.6], [155.6, 0.55], [196, 0.4]]) mix(y, svf(saw(sr, sec, t => f * (1 - 0.03 * Math.exp(-t * 14)), { pulse: 0.4 }), sr, 'lp', t => 350 + 750 * Math.min(1, t * 6), 0.9), g);
    mix(y, svf(noise(sr, sec, R), sr, 'bp', 900, 0.6), 0.05); return finish(applyEnv(y, sr, env), sr, 0.8, 0.2);
  },
  // ---- timber, rope, metal
  dock_creak: (sr, R) => finish(creak(sr, R, { sec: range(R, 0.7, 1.7), rate: [16, 48], modes: [230, 455, 790, 1240], q: 13 }), sr, 0.65, 0.2),
  rope_creak: (sr, R) => finish(creak(sr, R, { sec: range(R, 0.6, 1.2), rate: [60, 105], modes: [360, 610, 940], q: 5, air: 0.2 }), sr, 0.6, 0.2),
  halyard: (sr, R) => { const y = out(sr, 0.9), n = 1 + (R() * 3 | 0), s = range(R, 0.85, 1.15); for (let i = 0; i < n; i++) modal(y, sr, 0.004 + i * range(R, 0.14, 0.2), [[1240, 0.6, 0.1], [2070, 0.35, 0.07], [3380, 0.14, 0.035]], 1 - i * 0.25, s); return finish(y, sr, 0.5, 0.2); },
  bell_buoy: (sr, R) => { const y = out(sr, 5), f = 392; for (const [at, g] of [[0.004, 1], [range(R, 0.9, 1.4), 0.55]]) modal(y, sr, at, [[f * 0.5, 0.35, 1.1], [f, 0.6, 0.95], [f * 1.19, 0.4, 0.7], [f * 1.5, 0.22, 0.5], [f * 2, 0.3, 0.42], [f * 2.74, 0.12, 0.2], [f * 4.07, 0.06, 0.09]], g); return finish(y, sr, 0.6, 1); },
  bamboo_chime: (sr, R) => { const y = out(sr, 2.2), set = [587, 659, 784, 880, 988]; let at = 0.01; const n = 3 + (R() * 5 | 0); for (let i = 0; i < n; i++) { const f = set[(R() * 5) | 0]; modal(y, sr, at, [[f, 0.7, 0.07], [f * 2.76, 0.18, 0.02], [f * 0.5, 0.2, 0.03]], range(R, 0.35, 1)); at += range(R, 0.06, 0.32); } return finish(y, sr, 0.55, 0.2); },
  foghorn: (sr, R) => { const sec = 4.5, x = saw(sr, sec, t => 82.4 * (1 - 0.06 * bump(3.6, 0.35)(t)), { pulse: 0.5 }), y = svf(svf(x, sr, 'lp', 330, 0.8), sr, 'lp', 500, 0.7); mix(y, svf(noise(sr, sec, R), sr, 'bp', 240, 1), 0.06); return finish(applyEnv(y, sr, t => Math.min(1, t / 0.5) * Math.min(1, Math.max(0, 4.4 - t) / 0.9)), sr, 0.7, 0.3); },
  canvas_flap: (sr, R) => { const y = out(sr, 0.8), n = 1 + (R() * 3 | 0); for (let i = 0; i < n; i++) mix(y, svf(noise(sr, 0.3, R, ad(0.012, 0.045)), sr, 'lp', t => 260 + 1100 * Math.exp(-t * 25), 0.9), 1 - i * 0.22, 0.01 + i * range(R, 0.09, 0.16), sr); return finish(y, sr, 0.6, 0.2); },
  // ---- animals
  gull: (sr, R) => { // a run of kee-ow calls
    const n = 2 + (R() * 5 | 0), base = range(R, 760, 930), sec = n * 0.42 + 0.4, y = out(sr, sec); let at = 0.02;
    for (let i = 0; i < n; i++) { const d = range(R, 0.26, 0.38), k = 1 - 0.04 * i; mix(y, throat(sr, R, { sec: d, f0: u => base * k * (0.82 + 0.62 * Math.sin(Math.PI * Math.min(1, u * 1.5 + 0.12)) ** 1.2 * (1 - 0.3 * u)), formants: [[1500, 2.2, 1], [2500, 3, 0.55]], rough: 0.4, roughHz: 72, breath: 0.12, env: arc(0.12, 0.45) }), (1 - i * 0.07) * (i ? 1 : 0.75), at, sr); at += d + range(R, 0.05, 0.12); }
    return finish(svf(y, sr, 'lp', 3600), sr, 0.6, 0.1);
  },
  songbird: (sr, R) => { // clear island whistle, three to six notes
    const y = out(sr, 2.2), n = 3 + (R() * 4 | 0); let at = 0.02, f = range(R, 1900, 2700);
    for (let i = 0; i < n && at < 1.9; i++) { const d = range(R, 0.07, 0.24), a = f, b = f * range(R, 0.78, 1.24), tr = R() < 0.25 ? range(R, 22, 34) : 0; let ph = 0; const o = (at * sr) | 0, len = (d * sr) | 0; for (let k = 0; k < len && o + k < y.length; k++) { const u = k / len; ph += TAU * lerp(a, b, u * u * (3 - 2 * u)) * (1 + (tr ? 0.04 * Math.sin(TAU * tr * k / sr) : 0)) / sr; y[o + k] += (Math.sin(ph) + 0.08 * Math.sin(2 * ph)) * Math.sin(Math.PI * u) ** 0.7; } at += d + range(R, 0.03, 0.14); f = clamp(b * range(R, 0.85, 1.18), 1700, 3300); }
    return finish(y, sr, 0.5, 0.1);
  },
  dove: (sr, R) => { const y = out(sr, 2.4), f = range(R, 430, 500); for (const [at, d, k, g] of [[0.02, 0.22, 1.08, 0.6], [0.36, 0.5, 1.16, 1], [1.05, 0.34, 1, 0.8], [1.5, 0.36, 0.98, 0.7]]) { let ph = 0; const o = (at * sr) | 0, len = (d * sr) | 0; for (let i = 0; i < len; i++) { const u = i / len; ph += TAU * f * k * (0.94 + 0.08 * Math.sin(Math.PI * u)) / sr; y[o + i] += (Math.sin(ph) + 0.12 * Math.sin(2 * ph)) * Math.sin(Math.PI * u) * g; } } return finish(y, sr, 0.5, 0.1); },
  heron: (sr, R) => finish(throat(sr, R, { sec: range(R, 0.45, 0.65), f0: u => 175 * (1.1 - 0.3 * u), formants: [[720, 3, 1], [1350, 4, 0.6], [2300, 5, 0.15]], rough: 0.85, roughHz: 38, breath: 0.35, env: arc(0.08, 0.5) }), sr, 0.6, 0.1),
  raven: (sr, R) => { const n = 1 + (R() * 3 | 0), y = out(sr, n * 0.48 + 0.2); for (let i = 0; i < n; i++) mix(y, throat(sr, R, { sec: range(R, 0.28, 0.36), f0: u => 330 * (1.08 - 0.22 * u), formants: [[1050, 4, 1], [1750, 5, 0.55], [2700, 6, 0.1]], rough: 0.75, roughHz: 58, breath: 0.25, env: arc(0.1, 0.4) }), 1 - i * 0.1, 0.02 + i * 0.47, sr); return finish(y, sr, 0.6, 0.1); },
  petrel: (sr, R) => { const y = out(sr, 1.7); let at = 0.02; for (let i = 0; i < 5; i++) { const d = 0.16 + i * 0.02; mix(y, throat(sr, R, { sec: d, f0: u => 420 * (0.9 + 0.35 * Math.sin(Math.PI * u)), formants: [[900, 3, 1], [1700, 4, 0.4]], rough: 0.3, breath: 0.3, env: arc(0.25, 0.4) }), i % 2 ? 0.6 : 1, at, sr); at += d + 0.09; } return finish(y, sr, 0.5, 0.1); },
  scops: (sr, R) => { const y = out(sr, 0.5), f = range(R, 1180, 1260); let ph = 0; for (let i = 0; i < 0.26 * sr; i++) { const u = i / (0.26 * sr); ph += TAU * f * (1 - 0.05 * u) / sr; y[i] = (Math.sin(ph) + 0.05 * Math.sin(2 * ph)) * Math.sin(Math.PI * u) ** 0.8; } return finish(y, sr, 0.5, 0.05); },
  bullfrog: (sr, R) => { const n = 1 + (R() * 3 | 0), y = out(sr, n * 0.75 + 0.2), f = range(R, 88, 118); for (let i = 0; i < n; i++) mix(y, throat(sr, R, { sec: 0.55, f0: u => f * (0.92 + 0.14 * Math.sin(Math.PI * u)), formants: [[230, 4, 1], [620, 4, 0.5], [1150, 6, 0.14]], rough: 0.5, roughHz: 26, breath: 0.05, env: arc(0.25, 0.4) }), 1 - 0.12 * i, 0.02 + i * 0.75, sr); return finish(y, sr, 0.65, 0.1); },
  treefrog: (sr, R) => { const n = 3 + (R() * 6 | 0), p = range(R, 0.19, 0.27), y = out(sr, n * p + 0.2), f = range(R, 1750, 2250); for (let i = 0; i < n; i++) { let ph = 0; const o = ((0.01 + i * p) * sr) | 0, len = 0.085 * sr; for (let k = 0; k < len; k++) { const u = k / len; ph += TAU * f * (0.95 + 0.07 * u) / sr; y[o + k] += (Math.sin(ph) + 0.15 * Math.sin(2 * ph)) * Math.sin(Math.PI * u) ** 0.6 * (0.8 + 0.2 * Math.sin(TAU * 110 * k / sr)); } } return finish(y, sr, 0.45, 0.05); },
  chorusfrog: (sr, R) => { const sec = range(R, 0.7, 1.1), y = out(sr, sec + 0.05), n = 17 + (R() * 7 | 0), f = range(R, 1350, 1650); for (let i = 0; i < n; i++) { const u = i / n; modal(y, sr, 0.01 + sec * (u * 1.25 - 0.25 * u * u) * 0.95, [[f * (0.95 + 0.2 * u), 0.7, 0.007], [f * 1.72, 0.25, 0.005]], 0.3 + 0.7 * u); } return finish(y, sr, 0.5, 0.03); },
  whale: (sr, R) => {
    const sec = range(R, 3.2, 5), a = range(R, 130, 190), b = a * range(R, 1.3, 2.1), y = out(sr, sec); let ph = 0;
    for (let i = 0; i < y.length; i++) { const u = i / y.length, f = a + (b - a) * Math.sin(Math.PI * Math.pow(u, 1.5)) + 3 * Math.sin(TAU * 4.6 * i / sr); ph += TAU * f / sr; const e = Math.sin(Math.PI * u) ** 1.2; y[i] = e * (Math.sin(ph) + 0.4 * e * Math.sin(2 * ph) + 0.16 * e * Math.sin(3 * ph)); }
    return finish(y, sr, 0.6, 0.3);
  },
  // ---- weather and earth
  ice_ping: (sr, R) => { // dispersion through a sheet of ice: highs arrive first
    const y = out(sr, 0.9), f = range(R, 1500, 2300); let ph = 0;
    for (let i = 0; i < y.length; i++) { const t = i / sr; ph += TAU * (170 + f * Math.exp(-t * 32)) / sr; y[i] = Math.sin(ph) * Math.exp(-t * 9) * Math.min(1, t * 900); }
    mix(y, svf(noise(sr, 0.1, R, ad(0.0004, 0.004)), sr, 'bp', 1600, 0.7), 0.5); return finish(y, sr, 0.6, 0.2);
  },
  snow_slide: (sr, R) => finish(svf(noise(sr, 6, R, t => bump(2, 0.9)(t) + 0.4 * bump(3.4, 1)(t)), sr, 'lp', t => 110 + 170 * bump(2, 1)(t), 0.7), sr, 0.7, 1, 0.3),
  boom: (sr, R) => { const sec = 5, y = out(sr, sec); mix(y, svf(noise(sr, sec, R, t => ad(0.03, 0.35)(t) + 0.55 * bump(0.55, 0.16)(t) + 0.35 * bump(1.2, 0.4)(t) + 0.15 * bump(2.4, 0.8)(t)), sr, 'lp', t => 90 + 210 * Math.exp(-t * 3), 0.8), 1.2); ping(y, sr, 0.01, 56, 0.6, 0.35, { glide: 0.6, attack: 0.02 }); return finish(y, sr, 0.8, 1.2, 0.004); },
  firework: (sr, R) => { // a shell opening far across the water, then its stars
    const y = out(sr, 2.6); mix(y, svf(noise(sr, 1.2, R, ad(0.003, 0.09)), sr, 'lp', t => 240 + 900 * Math.exp(-t * 14), 0.7), 1); ping(y, sr, 0.002, 74, 0.8, 0.14, { glide: 0.6, attack: 0.004 });
    mix(y, grains(sr, 2, R, { rate: 170, lo: 900, hi: 3200, q: 1.5, tau: [0.002, 0.007], env: t => Math.min(1, t / 0.2) * Math.exp(-t * 2.2) }), 0.22, 0.3, sr); return finish(y, sr, 0.75, 0.4);
  },
  steam: (sr, R) => { const sec = range(R, 1.8, 3.2); return finish(svf(noise(sr, sec, R, t => Math.min(1, t / 0.25) * Math.exp(-Math.max(0, t - 0.5) * 1.5)), sr, 'bp', t => 1500 + 900 * Math.exp(-t), 0.6), sr, 0.5, 0.5, 0.05); },
};

export const LOOPS = {
  leaves: (sr, R) => rmsNorm(loopable(svf(grains(sr, 7, R, { rate: 1500, lo: 1100, hi: 4800, q: 1.2, tau: [0.002, 0.012] }), sr, 'lp', 5500), sr), 0.12),
  crickets: (sr, R) => { // four singers, each with its own tempo and pitch; whole numbers of chirps so the loop closes
    const sec = 9, y = buf(sr, sec);
    for (const [f, n, pulses, g] of [[3050, 13, 3, 1], [3320, 10, 4, 0.7], [2780, 17, 3, 0.45], [3610, 8, 5, 0.3]]) for (let i = 0; i < n; i++) for (let p = 0; p < pulses; p++) {
      const o = ((i / n * sec + p * 0.034 + 0.02 * R()) * sr) | 0, len = (0.02 * sr) | 0; for (let k = 0; k < len; k++) y[(o + k) % y.length] += Math.sin(TAU * f * k / sr) * Math.sin(Math.PI * k / len) ** 1.4 * g;
    }
    return rmsNorm(y, 0.08);
  },
  insects: (sr, R) => { // swamp hum: a soft wall of tymbals around 3 kHz, swelling
    const sec = 11.5, n = noise(sr, sec, R), y = svf(n, sr, 'bp', 2900, 7); mix(y, svf(n, sr, 'bp', 2250, 9), 0.6);
    for (let i = 0; i < y.length; i++) { const t = i / sr; y[i] *= (0.62 + 0.38 * Math.sin(TAU * 41 * t)) * (0.55 + 0.45 * Math.sin(TAU * t / 5.5)); } return rmsNorm(loopable(y, sr), 0.08);
  },
  murmur: (sr, R) => { // night market, far enough away that no word survives
    const sec = 12, y = buf(sr, sec);
    for (let v = 0; v < 7; v++) {
      const f0 = range(R, 105, 215), syl = []; let t = R();
      while (t < sec - 0.3) { const d = range(R, 0.1, 0.24); syl.push([t, d, range(R, 0.88, 1.15), range(R, 380, 780)]); t += d + (R() < 0.16 ? range(R, 0.4, 1.8) : 0.03); }
      let i = 0; const at = t => { while (i < syl.length - 1 && t > syl[i][0] + syl[i][1]) i++; return syl[i]; };
      const x = saw(sr, sec, t => { const s = at(t); return f0 * s[2] * (1 - 0.1 * clamp((t - s[0]) / s[1])); }, { pulse: 0.3 });
      i = 0; for (let k = 0; k < x.length; k++) { const t = k / sr, s = at(t), u = (t - s[0]) / s[1]; x[k] *= u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0; }
      i = 0; mix(y, svf(x, sr, 'bp', t => at(t)[3], 3), 1);
    }
    return rmsNorm(loopable(svf(y, sr, 'lp', 950, 0.7), sr), 0.12);
  },
  crackle: (sr, R) => rmsNorm(loopable(mix(grains(sr, 8, R, { rate: 26, lo: 300, hi: 1800, q: 2.5, tau: [0.002, 0.012] }), grains(sr, 8, R, { rate: 5, lo: 120, hi: 420, q: 3, tau: [0.01, 0.03] }), 2.5), sr), 0.05),
  foam: (sr, R) => { const y = buf(sr, 6); for (let i = 0; i < 1500; i++) bubble(y, sr, R() * 5.9, logRange(R, 500, 3600), 0.12 * R() * R(), { rise: 1.3, q: 1.4 }); return rmsNorm(loopable(y, sr), 0.08); },
  drag: (sr, R) => { // a second of pawl over ratchet, 64 teeth
    const y = buf(sr, 1); for (let i = 0; i < 64; i++) { const o = (i / 64 + 0.0015 * R()) * 1, x = buf(sr, 0.03); modal(x, sr, 0.0005, [[760, 0.5, 0.005], [1640, 0.7, 0.0045], [2480, 0.4, 0.003], [3300, 0.12, 0.002]], range(R, 0.75, 1), range(R, 0.98, 1.02)); const s = (o * sr) | 0; for (let k = 0; k < x.length; k++) y[(s + k) % y.length] += x[k]; } return rmsNorm(y, 0.14);
  },
  engine: (sr, R) => { // diesel: twelve firing strokes, no two alike
    const y = buf(sr, 1), N = 12; for (let i = 0; i < N; i++) { const x = buf(sr, 0.4), g = range(R, 0.85, 1); ping(x, sr, 0, 62, g, 0.05, { attack: 0.004, glide: 0.8 }); ping(x, sr, 0.002, 124, 0.55 * g, 0.03, { attack: 0.003 }); ping(x, sr, 0.004, 247, 0.22 * g, 0.018); mix(x, svf(noise(sr, 0.06, R, ad(0.001, 0.008)), sr, 'bp', 850, 0.9), 0.3 * g); if (i % 2) modal(x, sr, 0.02, [[1130, 0.05, 0.008], [1900, 0.03, 0.005]]); const s = ((i / N) * sr + R() * 60) | 0; for (let k = 0; k < x.length; k++) y[(s + k) % y.length] += x[k]; } return rmsNorm(y, 0.16);
  },
};
