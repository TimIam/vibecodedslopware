// Nonsense voices: a buzzing source and breath pushed through moving formants, one throat per look.
import { clamp } from './audio-dsp.js';

// f0 pitch, size = formant scale (small head = high), breath, rough, shake = tremor, mumble = low-pass Hz (mask, fur), pace, bend = how much the pitch moves
export const THROATS = {
  grandma:    { f0: 232, size: 1.13, breath: 0.30, rough: 0.16, shake: 0.055, mumble: 0,    pace: 1.05, bend: 1.15 },
  mailman:    { f0: 138, size: 1.00, breath: 0.12, rough: 0.06, shake: 0,     mumble: 0,    pace: 0.95, bend: 1.0 },
  lumberjack: { f0: 92,  size: 0.90, breath: 0.12, rough: 0.34, shake: 0,     mumble: 0,    pace: 1.10, bend: 0.8 },
  skipro:     { f0: 172, size: 1.02, breath: 0.16, rough: 0.05, shake: 0,     mumble: 0,    pace: 1.0,  bend: 1.5 },
  goth:       { f0: 188, size: 1.10, breath: 0.34, rough: 0.10, shake: 0,     mumble: 0,    pace: 1.18, bend: 0.22 },
  goalie:     { f0: 112, size: 0.95, breath: 0.15, rough: 0.20, shake: 0,     mumble: 1500, pace: 1.0,  bend: 0.95 },
  kid:        { f0: 325, size: 1.30, breath: 0.16, rough: 0.05, shake: 0,     mumble: 0,    pace: 0.85, bend: 1.35 },
  yeti:       { f0: 74,  size: 0.80, breath: 0.24, rough: 0.55, shake: 0.02,  mumble: 1900, pace: 1.22, bend: 0.8 },
};
export const LOOKS = Object.keys(THROATS);

const V = {
  uh: [640, 1190, 2390], ah: [730, 1090, 2440], ae: [690, 1700, 2450], oo: [310, 870, 2240], ou: [440, 1000, 2240], oh: [510, 880, 2400],
  ee: [280, 2250, 2950], eh: [540, 1830, 2490], er: [480, 1300, 1700], w: [290, 640, 2150], y: [265, 2180, 2950], m: [250, 1050, 2150], n: [260, 1500, 2500],
};
// A word is keys: [seconds from the previous key, vowel, voice, breath, pitch in semitones, hiss, hissHz]
export const WORDS = {
  hup:    [[0, 'uh', 0, .5, 2], [.045, 'uh', .2, .7, 4], [.02, 'uh', 1, .15, 5], [.075, 'uh', .9, .1, 2], [.016, 'ou', 0, 0, 0], [.05, 'ou', 0, 0, 0], [.004, 'oh', 0, .9, 0, .25, 900], [.05, 'oh', 0, 0, 0]],
  hah:    [[0, 'ah', 0, .6, 3], [.05, 'ah', .3, .9, 5], [.03, 'ah', 1, .25, 5], [.10, 'ah', .7, .3, 1], [.10, 'uh', 0, .3, -3]],
  oof:    [[0, 'ou', 0, .1, 4], [.015, 'ou', 1, .15, 5], [.10, 'oo', .9, .2, -2], [.05, 'oo', .15, .35, -6, .25, 3600], [.10, 'oo', 0, .2, -7, .22, 4200], [.07, 'oo', 0, 0, -7, 0, 4200]],
  ow:     [[0, 'ah', 0, .1, 3], [.02, 'ae', 1, .1, 8], [.13, 'ah', 1, .1, 5], [.12, 'oo', .7, .15, -1], [.08, 'oo', 0, .2, -4]],
  hey:    [[0, 'eh', 0, .5, 2], [.05, 'eh', .25, .8, 3], [.03, 'eh', 1, .12, 6], [.12, 'eh', 1, .1, 8], [.13, 'ee', .8, .1, 2], [.08, 'ee', 0, .1, -2]],
  whoa:   [[0, 'w', 0, 0, -2], [.03, 'w', .7, .05, -1], [.07, 'oh', 1, .1, 6], [.17, 'oh', 1, .1, 5], [.16, 'ah', .7, .2, -2], [.09, 'ah', 0, .2, -5]],
  woohoo: [[0, 'w', 0, 0, 0], [.03, 'w', .7, .05, 1], [.05, 'oo', 1, .08, 5], [.15, 'oo', 1, .08, 6], [.05, 'oo', .1, .8, 6], [.05, 'oo', .5, .6, 9], [.04, 'oo', 1, .1, 12], [.2, 'oo', 1, .1, 11], [.16, 'oo', 0, .1, 3]],
  laugh:  [[0, 'ah', 0, .5, 4], [.04, 'ah', .9, .4, 6], [.07, 'ah', .6, .3, 4], [.04, 'ah', .05, .9, 3], [.05, 'ah', 1, .3, 5], [.07, 'ah', .6, .3, 3], [.04, 'ah', .05, .9, 2], [.05, 'ah', 1, .3, 4], [.07, 'ah', .6, .3, 1], [.04, 'uh', .05, .8, 0], [.06, 'uh', .8, .3, 1], [.10, 'uh', 0, .4, -4]],
  nyah:   [[0, 'n', 0, 0, 5], [.03, 'n', .5, 0, 5], [.05, 'ae', 1, .05, 5], [.16, 'ae', 1, .05, 5], [.05, 'n', .5, 0, 3], [.05, 'ae', 1, .05, 2], [.18, 'ae', 1, .05, 2], [.05, 'n', .5, 0, 5], [.05, 'ae', 1, .05, 7], [.12, 'ae', .9, .05, 7], [.04, 'ae', .7, .05, 5], [.16, 'ah', .7, .05, 2], [.07, 'ah', 0, .1, 1]],
  ugh:    [[0, 'uh', 0, .2, 0], [.03, 'uh', 1, .3, 2], [.12, 'er', .8, .4, -3], [.1, 'er', 0, .5, -6]],
  effort: [[0, 'er', 0, .2, 0], [.03, 'er', .6, .35, 2], [.09, 'uh', .8, .45, 3], [.08, 'uh', 0, .6, 0]],
  yeah:   [[0, 'y', 0, 0, 2], [.04, 'y', .7, 0, 4], [.09, 'ae', 1, .12, 10], [.35, 'ae', 1, .15, 9], [.3, 'ah', .8, .2, 4], [.18, 'ah', 0, .2, -1]],
  woo:    [[0, 'w', 0, 0, 2], [.04, 'w', .7, 0, 4], [.12, 'oo', 1, .1, 14], [.45, 'oo', 1, .1, 15], [.25, 'oo', 0, .2, 6]],
  aww:    [[0, 'ah', 0, .1, 4], [.08, 'oh', 1, .15, 6], [.3, 'oh', 1, .15, 3], [.45, 'oh', .7, .2, -4], [.25, 'oo', 0, .2, -7]],
};

export function speak(k, throat, word, opt = {}) {
  const T = throat, keys = WORDS[word] || word, sr = k.sr, r = k.r;
  const pace = T.pace * (opt.pace || 1) * k.u(0.94, 1.08), lift = k.u(-0.8, 0.8) + (opt.lift || 0);
  const K = []; let t = 0;
  for (const s of keys) { t += s[0] * pace; const f = V[s[1]]; K.push({ t, f, av: s[2], ah: s[3], st: s[4], fr: s[5] || 0, fz: s[6] || 3500 }); }
  const out = k.buf(t + 0.04), n = out.length, F = [0, 0, 0, 3500 * T.size, 4600 * T.size], bw = [80, 95, 130, 220, 300];
  const B = [0, 0, 0, 0, 0], C = [0, 0, 0, 0, 0], A = [0, 0, 0, 0, 0], y1 = [0, 0, 0, 0, 0], y2 = [0, 0, 0, 0, 0];
  const drift = k.wander(9), rough = k.wander(38); let ph = 0, alt = 1, shim = 1, seg = 0, av = 0, ah = 0, fr = 0, hz = 100, tilt = 0, hs1 = 0, hs2 = 0, hg = 0, prev = 0;
  const wob = [k.u(0.95, 1.06), k.u(0.95, 1.06), 1];
  for (let i = 0; i < n; i++) {
    if ((i & 31) === 0) {
      const tt = i / sr; while (seg < K.length - 2 && tt > K[seg + 1].t) seg++;
      const a = K[seg], b = K[seg + 1], q0 = clamp((tt - a.t) / (b.t - a.t || 1e-6), 0, 1), q = q0 * q0 * (3 - 2 * q0);
      av = a.av + (b.av - a.av) * q0; ah = a.ah + (b.ah - a.ah) * q0; fr = a.fr + (b.fr - a.fr) * q0; if (tt > K[K.length - 1].t) av = ah = fr = 0;
      const st = (a.st + (b.st - a.st) * q) * T.bend + lift + drift(tt) * 0.35;
      hz = T.f0 * Math.pow(2, st / 12) * (1 + T.shake * Math.sin(tt * 38)) * (1 + T.rough * 0.10 * rough(tt));
      for (let j = 0; j < 3; j++) F[j] = (a.f[j] + (b.f[j] - a.f[j]) * q) * T.size * wob[j];
      if (F[0] < hz * 1.02) F[0] = hz * 1.02;          // singers do this too: keeps high voices strong
      for (let j = 0; j < 5; j++) {
        const f = Math.min(F[j], sr * 0.46), R = Math.exp(-Math.PI * bw[j] * (T.size > 1.2 ? 1.3 : 1) / sr);
        C[j] = -R * R; B[j] = 2 * R * Math.cos(2 * Math.PI * f / sr); A[j] = 1 - B[j] - C[j];
      }
      hg = Math.tan(Math.PI * Math.min(b.fz || 3500, sr * 0.4) / sr);
    }
    ph += hz / sr;
    if (ph >= 1) { ph -= 1; alt = -alt; shim = 1 + (r() - 0.5) * (0.08 + T.rough * 0.7) + alt * T.rough * 0.28; }
    // Airflow through the vocal folds: opens slowly, snaps shut. We want its slope.
    let g = 0; if (ph < 0.42) g = Math.sin(Math.PI * ph / 0.42) * 0.42; else if (ph < 0.58) g = -Math.sin(Math.PI * (ph - 0.42) / 0.16);
    tilt += (g * shim - tilt) * 0.8;
    const w = r() * 2 - 1, breath = w * (ah * 0.34 + av * T.breath * 0.22 * (ph < 0.58 ? 1 : 0.35));
    let x = tilt * av + breath;
    for (let j = 0; j < 5; j++) { const y = A[j] * x + B[j] * y1[j] + C[j] * y2[j]; y2[j] = y1[j]; y1[j] = y; x = y; }
    // Hiss of f and p, made at the lips, so it skips the throat
    if (fr > 0.001) { const v3 = w - hs2, a1 = 1 / (1 + hg * (hg + 1.1)), v1 = a1 * hs1 + hg * a1 * v3, v2 = hs2 + hg * v1; hs1 = 2 * v1 - hs1; hs2 = 2 * v2 - hs2; x += v1 * fr * 0.5; }
    out[i] = x + (x - prev) * 1.7; prev = x;            // a shout is bright: lift the top
  }
  if (T.rough > 0.3) k.sat(out, 1.6);
  if (T.mumble) { k.svf(out, 'lp', T.mumble, 1.1); k.svf(out, 'lp', T.mumble * 2, 0.7); }
  return k.fade(k.svf(out, 'hp', 70, 0.7), 0.003, 0.03);
}

// A knot of people. n voices spread over `spread` seconds.
export function crowd(k, words, n, sec, spread, far = 3200) {
  const out = k.buf(sec);
  for (let i = 0; i < n; i++) {
    const T = { ...THROATS[LOOKS[i % LOOKS.length]] }; T.f0 *= k.u(0.9, 1.15); T.size *= k.u(0.95, 1.05); if (T.f0 < 85) T.f0 *= 1.4;
    k.add(out, speak(k, T, k.pick(words), { pace: k.u(1, 1.35) }), Math.pow(k.r(), 1.6) * spread, k.u(0.4, 1) * (T.mumble ? 1.6 : 1));
  }
  return k.fade(k.svf(out, 'lp', far, 0.6), 0.005, 0.12);
}
