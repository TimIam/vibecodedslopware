// The sound bank: a 16-bit JRPG's worth of instruments for sfc.js, built from recipes, not recordings.
// Each instrument is one or more layers. A layer is one of:
//   harm: n => amplitude of harmonic n           a looped tone, rebuilt per octave zone so it never aliases
//   ratios: [[ratio, amp], ...]                  a looped tone with any partials (bells, drums), same zones
//   noise: [lo, hi]                              a looped band of noise that follows the note
//   shot: (data, rng, rate) => fill data         a one-shot drawn in time (drums, breaths, scrapes); fixed: true
//                                                plays it at its own pitch whatever the note
//   live: true                                   the chip's noise channel, clocked at o.noise Hz
// copies are ensemble detunes in cents, formants are [centre, half width, gain], roll is a soft top end in Hz.
// env is { a, d, sl, sr, r } in seconds (sr Infinity holds). Instrument-level o holds note defaults (bend, trem).
import { SR } from './sfc.js';

const TAU = Math.PI * 2;
const env = (a, d, sl, r, sr = Infinity) => ({ a, d, sl, sr, r });

// ---- small time-domain helpers for the one-shots
const noise = rng => rng() * 2 - 1;
function biquad(d, type, f, q) {
  const w = TAU * f / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q);
  let b0, b1, b2;
  if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; }
  else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
  else { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; }
  const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < d.length; i++) {
    const x = d[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y;
  }
  return d;
}
function shaped(d, rng, type, f, q, tau, a = 0.0015) {
  for (let i = 0; i < d.length; i++) d[i] = noise(rng);
  biquad(d, type, f, q);
  for (let i = 0; i < d.length; i++) { const t = i / SR; d[i] *= Math.min(1, t / a) * Math.exp(-t / tau); }
  return d;
}

const SHOT = {
  scrape: (d, rng) => shaped(d, rng, 'bp', 2800, 0.9, 0.018),
  chiff: (d, rng) => shaped(d, rng, 'bp', 3200, 1.6, 0.022, 0.006),
  mallet: (d, rng) => shaped(d, rng, 'lp', 900, 0.7, 0.012),
  blat: (d, rng) => shaped(d, rng, 'bp', 1400, 1.2, 0.02),
  pick: (d, rng) => shaped(d, rng, 'hp', 2500, 0.7, 0.006, 0.0005),
  // a big low drum: a falling sine and a soft thud of noise
  bigdrum(d, rng) {
    let ph = 0, y = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / SR, f = 46 + 130 * Math.exp(-t / 0.045);
      ph += TAU * f / SR;
      y += (noise(rng) - y) * 0.06;
      d[i] = Math.sin(ph) * Math.exp(-t / 0.42) * Math.min(1, t / 0.002) + y * 3 * Math.exp(-t / 0.05);
    }
  },
  // a snare: a band of noise for the wires and a short tone for the head
  snare(d, rng) {
    const w = shaped(new Float32Array(d.length), rng, 'bp', 3800, 0.6, 0.12);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / SR;
      ph += TAU * (150 + 50 * Math.exp(-t / 0.02)) / SR;
      d[i] = w[i] * 1.6 + Math.sin(ph) * 0.7 * Math.exp(-t / 0.045);
    }
  },
  hat: (d, rng) => shaped(d, rng, 'hp', 7500, 0.8, 0.028, 0.0005),
  // a crash: bright noise with a slow tail, and a scatter of metal partials ringing in it
  cymbal(d, rng) {
    shaped(d, rng, 'hp', 4200, 0.6, 0.85, 0.001);
    const fs = Array.from({ length: 16 }, () => [3000 + rng() * 6500, rng() * TAU]);
    for (let i = 0; i < d.length; i++) {
      const t = i / SR;
      let m = 0;
      for (const [f, p] of fs) m += Math.sin(TAU * f * t + p);
      d[i] = d[i] * (1 + 1.4 * Math.exp(-t / 0.05)) + m * 0.025 * Math.exp(-t / 1.1);
    }
  },
  // a woodblock: two short sines a sixth apart and a tick
  wood(d, rng) {
    const f = 880;
    for (let i = 0; i < d.length; i++) {
      const t = i / SR;
      d[i] = Math.sin(TAU * f * t) * Math.exp(-t / 0.03) + 0.45 * Math.sin(TAU * f * 1.49 * t) * Math.exp(-t / 0.018) + noise(rng) * 0.4 * Math.exp(-t / 0.002);
    }
  },
  // a hand clap: three quick bursts then a short room
  clap(d, rng) {
    shaped(d, rng, 'bp', 1600, 1.1, 0.07);
    for (let i = 0; i < d.length; i++) { const t = i / SR; d[i] *= 1 + 2 * [0, 0.011, 0.022].reduce((s, o) => s + (t >= o && t < o + 0.006 ? 1 : 0), 0); }
  },
  tamstrike: (d, rng) => shaped(d, rng, 'lp', 1800, 0.7, 0.06),
  // a footfall / thump / impact body for the sound effects
  thump(d, rng) {
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / SR;
      ph += TAU * (70 + 160 * Math.exp(-t / 0.02)) / SR;
      d[i] = Math.sin(ph) * Math.exp(-t / 0.09) + noise(rng) * 0.5 * Math.exp(-t / 0.012);
    }
  },
  // glass breaking: a cloud of tiny bright pings over hiss
  shatter(d, rng) {
    shaped(d, rng, 'hp', 5000, 0.7, 0.25, 0.001);
    const pings = Array.from({ length: 28 }, () => [rng() * 0.35, 2500 + rng() * 6000]);
    for (let i = 0; i < d.length; i++) {
      const t = i / SR;
      for (const [o, f] of pings) if (t > o) d[i] += 0.18 * Math.sin(TAU * f * (t - o)) * Math.exp(-(t - o) / 0.03);
    }
  },
  // a coin: two bright partials, the second a little late
  coin(d) {
    for (let i = 0; i < d.length; i++) {
      const t = i / SR;
      d[i] = Math.sin(TAU * 1976 * t) * Math.exp(-t / 0.08) * (t < 0.06 ? 1 : 0.4) + (t > 0.05 ? Math.sin(TAU * 2637 * (t - 0.05)) * Math.exp(-(t - 0.05) / 0.2) : 0);
    }
  },
  // a slab of rock giving way: low crackle of noise grains
  crumble(d, rng) {
    for (let i = 0; i < d.length; i++) d[i] = 0;
    for (let k = 0; k < 60; k++) {
      const o = Math.floor(rng() * d.length * 0.8), len = 200 + rng() * 1400, a = 0.3 + rng() * 0.7;
      for (let j = 0; j < len && o + j < d.length; j++) d[o + j] += noise(rng) * a * Math.exp(-j / (len / 4));
    }
    biquad(d, 'lp', 1400, 0.7);
    for (let i = 0; i < d.length; i++) d[i] *= Math.exp(-i / SR / 0.5);
  },
};

// a tam-tam: a thick cloud of inharmonic partials, fixed so every hit shimmers the same
const TAM = (() => {
  const out = [];
  let a = 0.71;
  for (let i = 0; i < 46; i++) {
    a = (a * 9301 + 49297) % 233280 / 233280;
    const r = 0.35 + i * 0.13 + a * 0.1;
    out.push([r, 0.9 / (1 + r * 0.9) * (0.5 + a)]);
  }
  return out;
})();

const odd = (n, p = 1) => n % 2 ? 1 / n ** p : 0;
const pulse = D => n => Math.abs(Math.sin(Math.PI * n * D)) / n;

export const BANK = {
  // ---- strings
  strings: {
    gain: 0.4, vib: { depth: 8, rate: 5.3, delay: 0.3 },
    layers: [{ harm: n => (n % 2 ? 1 : 0.82) / n, copies: [-11, -4, 3, 10], formants: [[460, 280, 1.6], [2400, 900, 0.9]], roll: 4600, env: env(0.14, 0.4, 0.88, 0.32) }],
  },
  strlo: {
    gain: 0.48, echo: 0.7, vib: { depth: 6, rate: 5, delay: 0.35 },
    layers: [{ harm: n => 1 / n, copies: [-8, 0, 7], formants: [[260, 200, 2], [1200, 600, 0.6]], roll: 2600, env: env(0.1, 0.4, 0.9, 0.28) }],
  },
  // tremolo strings: the bow shaking, for dread and for storms
  trem: {
    gain: 0.4, o: { trem: { depth: 0.75, rate: 13 } },
    layers: [{ harm: n => 1 / n, copies: [-9, -2, 5, 12], formants: [[480, 300, 1.5], [2600, 1000, 1.1]], roll: 5200, env: env(0.08, 0.3, 0.92, 0.2) }],
  },
  spic: {
    gain: 0.5, echo: 0.5,
    layers: [
      { harm: n => 1 / n, copies: [-7, 6], formants: [[500, 300, 1.4], [2600, 1000, 1]], roll: 5200, env: env(0.004, 0.09, 0.32, 0.05, 0.3) },
      { shot: SHOT.scrape, len: 0.06, fixed: true, gain: 0.22, env: env(0, 0.05, 1, 0.03) },
    ],
  },
  pizz: {
    gain: 0.6,
    layers: [
      { harm: n => 1 / n ** 1.2, roll: 3400, env: env(0.002, 0.12, 0, 0.25) },
      { harm: n => 1 / n ** 2.2, roll: 1400, env: env(0.002, 0.45, 0, 0.3), gain: 0.9 },
    ],
  },
  cello: {
    gain: 0.5, vib: { depth: 14, rate: 5.5, delay: 0.2 },
    layers: [
      { harm: n => 1 / n, formants: [[280, 200, 2.2], [1100, 500, 0.8], [2800, 900, 0.4]], roll: 3400, env: env(0.05, 0.3, 0.85, 0.18) },
      { shot: SHOT.scrape, len: 0.05, fixed: true, gain: 0.15, env: env(0, 0.05, 1, 0.03) },
    ],
  },
  contra: {
    gain: 0.6, echo: 0.4, vib: { depth: 5, rate: 4.8, delay: 0.4 },
    layers: [{ harm: n => 1 / n, copies: [-5, 5], formants: [[180, 150, 2]], roll: 1500, env: env(0.06, 0.3, 0.9, 0.22) }],
  },

  // ---- voices
  choir: {
    gain: 0.4, vib: { depth: 6, rate: 4.6, delay: 0.45 },
    layers: [{ harm: n => 1 / n ** 0.6, copies: [-15, -7, 0, 6, 14], formants: [[730, 110, 6], [1090, 140, 3.5], [2440, 220, 1.6], [3400, 300, 0.6]], roll: 7000, env: env(0.32, 0.5, 0.9, 0.5) }],
  },
  ooh: {
    gain: 0.44, vib: { depth: 5, rate: 4.4, delay: 0.5 },
    layers: [{ harm: n => 1 / n ** 0.7, copies: [-13, -5, 2, 9], formants: [[320, 90, 6], [800, 120, 2.5], [2300, 200, 0.6]], roll: 5000, env: env(0.4, 0.5, 0.9, 0.55) }],
  },

  // ---- winds and brass
  flute: {
    gain: 0.5, vib: { depth: 13, rate: 5.2, delay: 0.28 },
    layers: [
      { harm: n => [0, 1, 0.22, 0.1, 0.04, 0.025, 0.012][n] ?? 0, roll: 8000, env: env(0.07, 0.2, 0.92, 0.12) },
      { noise: [1800, 7000], gain: 0.05, followEnv: true, env: env(0.05, 0.2, 0.8, 0.1) },
      { shot: SHOT.chiff, len: 0.06, fixed: true, gain: 0.2, env: env(0, 0.05, 1, 0.03) },
    ],
  },
  oboe: {
    gain: 0.4, vib: { depth: 11, rate: 5.6, delay: 0.22 },
    layers: [{ harm: n => 1 / n ** 0.4, formants: [[1150, 300, 4], [2900, 500, 1.6]], roll: 5500, env: env(0.035, 0.2, 0.88, 0.1) }],
  },
  horn: {
    gain: 0.55, vib: { depth: 5, rate: 5, delay: 0.4 }, o: { bend: [[0, -30], [0.06, 0]] },
    layers: [{ harm: n => 1 / n ** 1.5, copies: [-5, 4], formants: [[480, 280, 1.8]], roll: 1900, env: env(0.06, 0.35, 0.86, 0.2) }],
  },
  trumpet: {
    gain: 0.42, vib: { depth: 7, rate: 5.5, delay: 0.3 }, o: { bend: [[0, -40], [0.035, 0]] },
    layers: [
      { harm: n => 1 / n ** 0.85, copies: [-5, 5], formants: [[1250, 450, 2.6], [2600, 800, 1]], roll: 5200, env: env(0.028, 0.22, 0.8, 0.12) },
      { shot: SHOT.blat, len: 0.05, fixed: true, gain: 0.18, env: env(0, 0.05, 1, 0.03) },
    ],
  },
  lowbrass: {
    gain: 0.55, vib: { depth: 4, rate: 4.8, delay: 0.45 }, o: { bend: [[0, -30], [0.05, 0]] },
    layers: [{ harm: n => 1 / n ** 1.15, copies: [-6, 1, 7], formants: [[560, 300, 2]], roll: 2400, env: env(0.045, 0.3, 0.86, 0.16) }],
  },

  // ---- plucked, struck, blown glass
  harp: {
    gain: 0.5,
    layers: [
      { harm: n => 1 / n ** 1.3, roll: 5200, env: env(0.001, 0.22, 0, 0.9) },
      { harm: n => 1 / n ** 2.4, roll: 1800, env: env(0.001, 1.6, 0, 1.2), gain: 0.9 },
      { shot: SHOT.pick, len: 0.02, fixed: true, gain: 0.12, env: env(0, 0.05, 1, 0.01) },
    ],
  },
  celesta: {
    gain: 0.34,
    layers: [
      { ratios: [[1, 1], [4, 0.3]], env: env(0.001, 1.1, 0, 0.9) },
      { ratios: [[1, 0.3], [2.76, 0.45], [5.4, 0.3], [8.93, 0.15]], env: env(0.001, 0.12, 0, 0.1), gain: 0.6 },
    ],
  },
  bell: {
    gain: 0.3,
    layers: [
      { ratios: [[0.5, 0.25], [1, 1], [1.19, 0.45], [1.5, 0.35], [2, 0.7], [2.52, 0.3], [3.0, 0.2], [4.1, 0.12]], env: env(0.001, 2.2, 0, 1.5) },
      { ratios: [[2, 0.6], [3.0, 0.5], [4.1, 0.4], [5.4, 0.3], [6.8, 0.2]], env: env(0.001, 0.15, 0, 0.1), gain: 0.5 },
    ],
  },
  glass: {
    gain: 0.45, vib: { depth: 4, rate: 3, delay: 0.3 }, o: { trem: { depth: 0.25, rate: 4.3 } },
    layers: [{ ratios: [[1, 1], [3, 0.08], [5, 0.02]], env: env(0.25, 0.5, 0.85, 0.8) }],
  },
  organ: {
    gain: 0.4,
    layers: [{ harm: n => ({ 1: 1, 2: 0.7, 3: 0.45, 4: 0.5, 6: 0.3, 8: 0.35, 10: 0.12, 12: 0.15, 16: 0.1 })[n] ?? 0, copies: [0, 3], roll: 5000, env: env(0.03, 0.1, 1, 0.12) }],
  },

  // ---- drums
  timp: {
    gain: 0.9, echo: 0.4,
    layers: [
      { ratios: [[1, 1], [1.5, 0.5], [1.99, 0.38], [2.44, 0.22], [2.89, 0.14], [3.33, 0.08]], top: 4000, env: env(0.002, 0.9, 0, 0.9), bend: [[0, 25], [0.08, 0]] },
      { harm: n => n === 1 ? 1 : 0, env: env(0.002, 0.35, 0, 0.4), gain: 0.8, bend: [[0, 300], [0.05, 0]] },
      { shot: SHOT.mallet, len: 0.05, fixed: true, gain: 0.5, env: env(0, 0.05, 1, 0.03) },
    ],
  },
  bigdrum: { gain: 0.95, echo: 0.35, layers: [{ shot: SHOT.bigdrum, len: 1.4, fixed: true, env: env(0, 1, 1, 0.5) }] },
  snare: { gain: 0.45, echo: 0.3, layers: [{ shot: SHOT.snare, len: 0.4, env: env(0, 1, 1, 0.2), root: 60 }] },
  hat: { gain: 0.25, echo: 0.1, pan: 0.2, layers: [{ shot: SHOT.hat, len: 0.1, fixed: true, env: env(0, 1, 1, 0.05) }] },
  cymbal: { gain: 0.32, echo: 0.4, pan: -0.15, layers: [{ shot: SHOT.cymbal, len: 2.8, fixed: true, env: env(0, 1, 1, 0.8) }] },
  susp: { gain: 0.22, echo: 0.6, layers: [{ noise: [2600, 11000], env: env(1.5, 0.3, 1, 0.5) }] },
  tam: {
    gain: 0.5, echo: 0.6,
    layers: [
      { ratios: TAM, env: env(0.05, 3.2, 0, 2.5) },
      { shot: SHOT.tamstrike, len: 0.2, fixed: true, gain: 0.4, env: env(0, 1, 1, 0.1) },
    ],
  },
  wood: { gain: 0.3, echo: 0.6, layers: [{ shot: SHOT.wood, len: 0.15, root: 81, env: env(0, 1, 1, 0.05) }] },
  clap: { gain: 0.4, echo: 0.4, layers: [{ shot: SHOT.clap, len: 0.15, fixed: true, env: env(0, 1, 1, 0.05) }] },

  // ---- air
  wind: { gain: 0.45, echo: 0.6, layers: [{ noise: [220, 1400], env: env(0.6, 0.5, 0.9, 0.8) }] },
  breath: { gain: 0.35, echo: 0.8, layers: [{ noise: [700, 6000], formants: [[900, 200, 3], [2600, 400, 2]], env: env(0.2, 0.4, 0.8, 0.4) }] },

  // ---- plain chip waves and one-shots for the sound effects
  square: { gain: 0.32, echo: 0.3, layers: [{ harm: n => odd(n), env: env(0.002, 0.1, 0.85, 0.03) }] },
  pulse: { gain: 0.32, echo: 0.3, layers: [{ harm: pulse(0.125), env: env(0.002, 0.1, 0.85, 0.03) }] },
  saw: { gain: 0.3, echo: 0.3, layers: [{ harm: n => 1 / n, env: env(0.002, 0.1, 0.85, 0.03) }] },
  tri: { gain: 0.45, echo: 0.3, layers: [{ harm: n => odd(n, 2), env: env(0.002, 0.1, 0.9, 0.03) }] },
  sine: { gain: 0.45, echo: 0.3, layers: [{ harm: n => n === 1 ? 1 : 0, env: env(0.002, 0.1, 0.9, 0.03) }] },
  hiss: { gain: 0.4, echo: 0.3, layers: [{ live: true, env: env(0.001, 0.2, 1, 0.04) }] },
  thump: { gain: 0.8, echo: 0.2, layers: [{ shot: SHOT.thump, len: 0.4, root: 60, env: env(0, 1, 1, 0.1) }] },
  shatter: { gain: 0.5, echo: 0.5, layers: [{ shot: SHOT.shatter, len: 0.7, fixed: true, env: env(0, 1, 1, 0.2) }] },
  coin: { gain: 0.35, echo: 0.5, layers: [{ shot: SHOT.coin, len: 0.6, root: 60, env: env(0, 1, 1, 0.1) }] },
  crumble: { gain: 0.7, echo: 0.3, layers: [{ shot: SHOT.crumble, len: 1.6, root: 60, env: env(0, 1, 1, 0.3) }] },
};
