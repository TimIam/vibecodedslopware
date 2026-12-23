// What each place sounds like when nobody is throwing: a soft stereo bed, far-off things that happen now and then, and the room's echo.
import { curve, smooth, clamp } from './audio-dsp.js';
import { THROATS, LOOKS, speak } from './audio-voice.js';

export const AMB = {};
const def = (name, o, gen) => { AMB[name] = { name, n: 1, mix: -14, ref: 12, cap: 2, pri: 1, vary: 0.04, bus: 'amb', sr: 32000, loud: -17, ...o, gen }; };
const bed = (name, mix, gen, o = {}) => def(name, { mix, loop: true, cap: 1, pri: 10, vary: 0, sr: 22050, ...o }, k => { const f = () => k.loop(gen(k), 2); return [f(), f()]; });
const air = (k, sec, f, q, tide, depth = 0.4) => { const w = k.wander(tide), a = k.wander(tide * 1.3); return k.env(k.svf(k.pink(sec), 'bp', t => f * Math.pow(2, 0.6 * w(t)), q), t => 1 - depth + depth * a(t + 2)); };

bed('bed-maple', -29, k => { const b = air(k, 14, 240, 0.4, 0.4); k.add(b, k.svf(k.pink(14), 'lp', 130), 0, 0.8); return b; });
bed('bed-market', -23, k => {             // forty people being polite about soup
  const b = k.buf(16); for (let i = 0; i < 80; i++) { const T = { ...THROATS[LOOKS[i % 8]], rough: 0.05, mumble: 0 }; if (T.f0 < 95) T.f0 *= 1.3; const w = []; let t = 0; const vs = ['uh', 'ah', 'eh', 'oo', 'er', 'ae', 'oh', 'n', 'm', 'ee']; const L = 6 + Math.floor(k.r() * 10); for (let j = 0; j < L; j++) { w.push([t, k.pick(vs), k.r() < 0.2 ? 0 : k.u(0.4, 1), 0.1, k.u(-2, 4) - j * 0.3]); t = k.u(0.05, 0.14); } w.push([0.1, 'uh', 0, 0, -3]); k.wrap(b, speak(k, T, w), k.u(0, 16), k.u(0.2, 0.7)); }
  k.svf(b, 'lp', 1100, 0.5); k.add(b, air(k, 16, 300, 0.5, 0.5), 0, 0.25); return b; });
bed('bed-ice', -24, k => { const b = air(k, 16, 210, 0.55, 0.3, 0.55); k.add(b, air(k, 16, 620, 3, 0.25, 0.8), 0, 0.22); return b; });
bed('bed-chair', -24, k => { const b = air(k, 14, 330, 0.5, 0.5, 0.5); k.add(b, air(k, 14, 1500, 0.7, 0.8, 0.6), 0, 0.22); return b; });
bed('bed-ship', -23, k => { const b = air(k, 16, 170, 0.6, 0.3, 0.5); for (const f of [410, 523, 688]) k.add(b, air(k, 16, f, 16, 0.35, 0.95), 0, 0.35); return b; });      // wind singing in the rigging

def('dog', { n: 3, mix: -19, ref: 24, vary: 0.06 }, k => { const L = 1.6, b = k.buf(L), T = { f0: k.u(290, 340), size: 1.0, breath: 0.4, rough: 0.5, shake: 0, mumble: 0, pace: 1, bend: 1 }; let t = 0; const n = 2 + Math.floor(k.r() * 2.5); for (let i = 0; i < n; i++) { k.add(b, speak(k, T, [[0, 'oh', 0, .4, -3], [.02, 'ah', 1, .5, 5], [.05, 'ah', 1, .4, 3], [.07, 'oo', 0, .4, -8]]), t); t += k.u(0.2, 0.42); } return k.fade(k.svf(b, 'lp', 1900, 0.6), 0.002, 0.1); });
def('plough', { n: 1, mix: -20, ref: 26, vary: 0.02, sr: 22050 }, k => { const L = 9, e = t => Math.pow(Math.sin(Math.PI * clamp(t / L, 0, 1)), 1.5), rpm = curve([[0, 27], [3, 33], [5, 30], [9, 25]]); const b = k.tone(L, rpm, e, [.5, 1, .6, .8, .5, .4, .5, .3, .2, .2, .15, .1]); k.sat(b, 2); const w = k.wander(30); k.add(b, k.env(k.svf(k.noise(L), 'bp', 780, 0.8), t => e(t) * 0.35 * (0.6 + 0.4 * w(t)))); for (let i = 0; i < 4; i++) k.add(b, k.tone(0.42, 1020, t => 0.10 * smooth(0, .01, t) * (1 - smooth(.4, .42, t))), 3.2 + i * 0.84); return k.fade(k.svf(b, 'lp', 1300, 0.5), 0.2, 0.6); });
def('chickadee', { n: 2, mix: -25, ref: 16, vary: 0.05, sr: 44100 }, k => { const f = k.u(3700, 4000), n = (g, len) => t => Math.sin(Math.PI * clamp(t / len, 0, 1)) ** 0.5 * g, b = k.buf(1.2); k.add(b, k.tone(0.36, t => f * (1 - 0.03 * t), n(.7, 0.36))); k.add(b, k.tone(0.2, f * 0.84, n(.6, 0.2)), 0.44); k.add(b, k.tone(0.24, f * 0.84, n(.6, 0.24)), 0.67); return k.fade(b, 0.01, 0.05); });
def('snow-slide', { n: 2, mix: -21, ref: 14 }, k => { const b = k.buf(1.8); k.grains(b, { n: 900, t0: 0, t1: 1.1, f: [400, 2400], d: [0.002, 0.007], shape: u => u, g: 0.2 }); k.add(b, k.env(k.svf(k.noise(1.1), 'lp', 900), t => 0.25 * t)); k.thump(b, 1.12, 110, 50, 0.3, 0.9); k.add(b, k.ad(k.svf(k.noise(0.5), 'lp', 900), 0.004, 0.4), 1.12, 0.6); return k.fade(b, 0.05, 0.2); });

// A waltz of our own for a barrel organ that has been left out in the cold. Semitones from G4, lengths in beats.
def('organ', { mix: -21, ref: 15, loop: true, cap: 1, pri: 9, vary: 0, sr: 22050 }, k => {
  const beat = 0.36, bars = 16, out = k.buf(beat * 3 * bars), hz = s => 392 * Math.pow(2, s / 12);
  const tune = [[4, 1], [7, 1], [12, 1], [11, 2], [9, 1], [7, 1], [9, 1], [5, 1], [4, 3], [2, 1], [5, 1], [9, 1], [7, 2], [4, 1], [2, 1], [4, 1], [2, 1], [-1, 3],
    [4, 1], [7, 1], [12, 1], [14, 2], [12, 1], [11, 1], [9, 1], [11, 1], [12, 3], [9, 1], [12, 1], [9, 1], [7, 1], [4, 1], [0, 1], [2, .5], [4, .5], [2, 1], [-1, 1], [0, 3]];
  const ch = [[0, 4, 7], [-1, 2, 7], [0, 5, 9], [0, 4, 7], [2, 5, 9], [0, 4, 7], [-3, 2, 6], [-1, 2, 7], [0, 4, 7], [-1, 2, 7], [0, 2, 6], [0, 4, 7], [0, 5, 9], [0, 4, 7], [-1, 2, 5], [0, 4, 7]], bass = [0, 7, 5, 0, 2, 0, 2, 7, 0, 7, 2, 0, 5, 0, 7, 0];
  const pipe = (f, len, at, g, h) => { const det = k.u(-0.004, 0.005), d = len * 0.86, n = k.tone(d + 0.06, t => f * (1 + det + 0.004 * Math.sin(t * 37)), t => smooth(0, 0.022, t) * (1 - smooth(d, d + 0.055, t)), h); k.add(n, k.env(k.svf(k.noise(0.05), 'bp', f * 2.6, 2), t => 0.5 * (1 - t / 0.05))); k.wrap(out, n, at + k.u(-0.008, 0.012), g); };
  let t = 0; for (const [s, l] of tune) { pipe(hz(s), l * beat, t, 0.30, [1, .08, .5, .05, .28, 0, .14]); pipe(hz(s + 12), l * beat, t, 0.10, [1, .3, .1]); t += l * beat; }
  for (let i = 0; i < bars; i++) { pipe(hz(bass[i] - 24), beat, i * 3 * beat, 0.34, [1, .4, .3, .2, .1]); for (const q of [1, 2]) for (const s of ch[i]) pipe(hz(s - 12), beat * 0.6, (i * 3 + q) * beat, 0.09, [1, .3, .25, .1]); }
  return out;
});
def('sleigh-bells', { n: 2, mix: -25, ref: 14, sr: 44100 }, k => { const L = 3.4, b = k.buf(L), p = k.u(0.24, 0.3); for (let t = 0; t < 2.8; t += p / 2) { const e = Math.sin(Math.PI * t / 2.9) * ((t / p) % 1 < 0.4 ? 1 : 0.5); for (let i = 0; i < 6; i++) { const f = k.pick([4300, 4900, 5600, 6300, 7100]); k.strike(b, t + k.u(0, 0.03), [[f, 0.12, .3], [f * 1.37, 0.07, .2]], e * k.u(0.3, 1), 0.02); } } return k.fade(b, 0.01, 0.3); });
def('stall-clatter', { n: 3, mix: -25, ref: 12 }, k => { const b = k.buf(0.9); for (let i = 0; i < 5; i++) { const f = k.u(500, 1500); k.strike(b, k.r() * 0.55, [[f, 0.09, .6], [f * 2.3, 0.12, .4], [f * 3.7, 0.10, .25]], k.u(0.2, 0.7), 0.05); } return k.fade(b, 0.001, 0.1); });
def('market-laugh', { n: 3, mix: -25, ref: 12 }, k => k.svf(speak(k, { ...THROATS[k.pick(['grandma', 'mailman', 'skipro', 'lumberjack'])], mumble: 0 }, 'laugh', { pace: 1.1 }), 'lp', 1600));

// Lake ice sings: the high part of a crack outruns the low part through the sheet, so far away a snap arrives as a falling "pyew".
def('ice-pew', { n: 4, mix: -17, ref: 26, vary: 0.12, sr: 44100 }, k => {
  const L = k.u(0.7, 1.2), lo = k.u(120, 200), f = t => lo + Math.min(6500, 26 / Math.pow(t + 0.004, 1.35)), w = k.wander(20);
  const b = k.tone(L, f, t => Math.exp(-t * 5.2) * (0.8 + 0.2 * w(t)) * Math.min(1, 0.25 + t * 9)); k.add(b, k.tone(L, t => f(t) * 1.48, t => 0.35 * Math.exp(-t * 7)), 0.012); k.add(b, b.slice(), 0.11, 0.35); k.thump(b, 0.05, 80, 42, 0.5, 0.3); return k.fade(b, 0.001, 0.2); });
def('ice-groan', { n: 3, mix: -17, ref: 26, vary: 0.1 }, k => { const L = k.u(2.6, 4), w = k.wander(1.6), v = k.wander(3.1), f0 = k.u(62, 92), e = t => Math.pow(Math.sin(Math.PI * t / L), 1.3); const s = k.slip(L, t => f0 * (1 + 0.35 * w(t)), t => e(t) * (0.4 + 0.6 * Math.abs(v(t))), 0.05); const b = k.body(s, [[92, 0.3, 1], [168, 0.26, .9], [297, 0.2, .8], [520, 0.12, .45], [880, .08, .2]]); k.add(b, k.tone(L, t => f0 * 0.75 * (1 + 0.3 * w(t)), t => 0.012 * e(t))); return k.fade(b, 0.1, 0.5); });
def('owl', { n: 2, mix: -25, ref: 22, vary: 0.04, sr: 22050 }, k => { const b = k.buf(3), f = k.u(300, 340); for (const [t, l, g] of [[0, .16, .6], [.34, .13, .5], [.55, .5, 1], [1.35, .34, .8], [1.95, .4, .7]]) k.add(b, k.tone(l, x => f * (1 + 0.05 * Math.sin(Math.PI * x / l)), x => g * Math.pow(Math.sin(Math.PI * x / l), 0.7), [1, .12, .05]), t); return k.fade(b, 0.01, 0.1); });

def('chair-clank', { n: 4, mix: -19, ref: 11, vary: 0.06 }, k => { const b = k.buf(1.4), m = k.u(0.94, 1.06); for (const [t, g] of [[0, 1], [0.085, .7], [0.17, .8], [0.26, .5], [0.34, .4]]) { k.strike(b, t + k.u(0, .012), [[236 * m, 0.28, .7], [418 * m, 0.42, .6], [917 * m, 0.34, .45], [1580 * m, 0.24, .32], [2740 * m, 0.14, .2]], g * 0.6, 0.015); k.thump(b, t, 130, 85, 0.07, g * 0.4); } return k.fade(b, 0.001, 0.3); });
def('lift-motor', { mix: -28, ref: 11, loop: true, cap: 1, pri: 9, vary: 0, sr: 22050 }, k => { const L = 4, b = k.buf(L), n = b.length, P = Math.PI * 2 / n; for (const [f, a, m] of [[48, .6, 1], [96, 1, 2], [144, .5, 0], [192.25, .35, 3], [288, .25, 1], [411.5, .16, 5], [823, .06, 4]]) { const c = Math.round(f * L), p = k.u(0, 6); for (let i = 0; i < n; i++) b[i] += a * Math.sin(P * c * i + p) * (0.8 + 0.2 * Math.sin(P * m * i)); } for (let t = 0; t < L - 0.01; t += 0.5) { const c = k.buf(0.12); k.strike(c, 0, [[310, 0.09, .3], [720, 0.06, .2]], 0.5, 0.03); k.wrap(b, c, t); } return b; });
def('raven', { n: 3, mix: -23, ref: 20, vary: 0.06 }, k => { const b = k.buf(1.6), T = { f0: k.u(330, 380), size: 1.18, breath: 0.6, rough: 1, shake: 0, mumble: 0, pace: 1, bend: 1 }, n = 2 + Math.floor(k.r() * 2); for (let i = 0; i < n; i++) k.add(b, speak(k, T, [[0, 'er', 0, .3, 0], [.03, 'ae', 1, .7, 2], [.16, 'ah', .9, .7, 0], [.09, 'ah', 0, .4, -4]]), i * k.u(0.38, 0.46), 1 - i * 0.15); return k.fade(b, 0.003, 0.1); });

def('ship-bell', { n: 1, mix: -21, ref: 16, vary: 0.004, sr: 44100 }, k => { const b = k.buf(4.2); for (const t of [0, 0.34]) k.strike(b, t, [[523, 3, .3], [1046, 2.6, .5], [1249, 2.3, .4], [1572, 1.8, .35], [2093, 1.4, .3], [2790, 0.9, .2], [4100, .4, .12]], t ? 0.55 : 0.4, 0); return k.fade(b, 0.001, 0.6); });
def('halyard', { n: 3, mix: -25, ref: 9, vary: 0.08 }, k => { const b = k.buf(1.6); let t = 0; for (let i = 0; i < 6; i++) { k.strike(b, t, [[612, 0.06, .7], [1130, 0.05, .5], [2350, .03, .25]], k.u(0.25, 0.7), 0.03); t += k.u(0.13, 0.34); } return k.fade(b, 0.001, 0.1); });
def('hull-grind', { n: 3, mix: -19, ref: 13, vary: 0.1 }, k => { const L = k.u(2.4, 3.6), w = k.wander(2.2), v = k.wander(9), e = t => Math.pow(Math.sin(Math.PI * t / L), 1.2), s = k.slip(L, t => 38 * (1 + 0.5 * w(t)), t => e(t) * (0.3 + 0.7 * Math.abs(v(t))), 0.35), b = k.body(s, [[110, 0.18, 1], [205, 0.14, .9], [390, 0.09, .7], [760, .05, .35]]); k.grains(b, { n: 420, t0: 0, t1: L, f: [300, 2200], d: [0.003, 0.012], shape: u => Math.sin(Math.PI * u), g: 0.05 }); return k.fade(b, 0.1, 0.4); });
def('deck-bell-wind', { n: 2, mix: -23, ref: 10 }, k => { const b = k.buf(2.2); k.add(b, k.env(k.svf(k.pink(2.2), 'bp', t => 600 + 300 * Math.sin(t * 2.2), 7), t => Math.sin(Math.PI * t / 2.2) ** 2)); return k.fade(b, 0.05, 0.3); });

// echo: secs of tail, damp = Hz it dulls to, slaps = [delay, level] off walls and hills, wet = how much of it
// once: [sound, least seconds, most seconds, [x, y, z] or null for anywhere far off]
export const PLACES = {
  'maple-court':  { bed: 'bed-maple', echo: { secs: 0.8, damp: 1500, slaps: [[0.055, .5], [0.093, .35], [0.14, .22]], wet: 0.20 }, loops: [], once: [['dog', 11, 26, null], ['plough', 38, 75, null], ['chickadee', 9, 22, null], ['snow-slide', 22, 50, null]] },
  'frostmarket':  { bed: 'bed-market', echo: { secs: 0.7, damp: 1700, slaps: [[0.031, .5], [0.052, .4], [0.077, .25]], wet: 0.20 }, loops: [['organ', [0, 3, 0], 'carousel']], once: [['sleigh-bells', 16, 38, null], ['stall-clatter', 7, 18, null], ['market-laugh', 9, 24, null]] },
  'black-ice':    { bed: 'bed-ice', echo: { secs: 1.9, damp: 1250, slaps: [[0.21, .3], [0.37, .2]], wet: 0.26 }, loops: [], once: [['ice-pew', 7, 19, null], ['ice-groan', 12, 28, null], ['owl', 28, 60, null], ['creak-ice', 9, 24, null]] },
  'last-chair':   { bed: 'bed-chair', echo: { secs: 1.7, damp: 1500, slaps: [[0.33, .34], [0.52, .22], [0.81, .12]], wet: 0.24 }, loops: [['lift-motor', [-20, 5, 0], 'lift']], once: [['chair-clank', 6, 11, null, 'lift'], ['raven', 18, 44, null], ['gust', 12, 26, null], ['snow-slide', 34, 80, null]] },
  'stuck-fast':   { bed: 'bed-ship', echo: { secs: 1.1, damp: 1200, slaps: [[0.024, .5], [0.041, .4], [0.12, .18]], wet: 0.24 }, loops: [], once: [['creak-wood', 4, 12, [0, 5, 0]], ['creak-rope', 5, 14, [0, 7, 0]], ['hull-grind', 13, 30, null], ['halyard', 8, 20, [0, 9, 0]], ['ship-bell', 45, 90, null], ['deck-bell-wind', 14, 32, [0, 11, 0]]] },
};
export const NOWHERE = { bed: null, echo: { secs: 0.9, damp: 1500, slaps: [[0.07, .4]], wet: 0.2 }, loops: [], once: [] };

// Fresh snow swallows sound: short, dark tail, quieter the deeper the pitch climbs.
export function echo(k, e) {
  return [0, 1].map(side => {
    const b = k.noise(e.secs); k.svf(b, 'lp', t => e.damp * 0.35 + e.damp * 2.4 * Math.exp(-t * 9 / e.secs), 0.6); k.svf(b, 'hp', 170);
    k.env(b, t => 0.30 * smooth(0, 0.012, t) * Math.exp(-6.9 * t / e.secs));
    for (const [d, g] of e.slaps) { const s = k.svf(k.ad(k.noise(0.03), 0.0005, 0.022), 'lp', e.damp * 1.8, 0.6); k.add(b, s, d * (side ? 1.07 : 1), g); }
    let p = 0; for (const x of b) p += x * x; p = 1 / Math.sqrt(p || 1); for (let i = 0; i < b.length; i++) b[i] *= p;       // unit energy, so `wet` is the only level
    return k.fade(b, 0.0005, 0.05);
  });
}
