// The sound book: every effect as a recipe. gen(k, v) -> Float32Array or [left, right].
// n variants, mix level in dB, ref = metres at full level, cap = how many at once, pri = who wins when the desk is full, vary = pitch spread.
import { curve, clamp, smooth } from './audio-dsp.js';
import { THROATS, LOOKS, speak, crowd } from './audio-voice.js';

export const FX = {};
const def = (name, o, gen) => { FX[name] = { name, n: 3, mix: -8, ref: 3, cap: 4, pri: 3, vary: 0.05, bus: 'fx', sr: 44100, loud: -17, ...o, gen }; };

/* ---------- pieces ---------- */
const cloth = (k, sec, g, f0 = 700, f1 = 2600, hz = 26) => {           // jacket and mitten rustle
  const w = k.wander(hz), c = k.wander(14), b = k.svf(k.noise(sec), 'bp', t => f0 + (f1 - f0) * (0.5 + 0.5 * c(t)), 0.9);
  return k.env(k.svf(b, 'lp', 5200), t => g * (0.25 + 0.75 * Math.pow(Math.abs(w(t)), 1.4)) * Math.sin(Math.PI * clamp(t / sec, 0, 1)));
};
const puff = (k, sec, f0, f1, att, dec, g) => k.env(k.ad(k.svf(k.noise(sec), 'lp', t => f1 + (f0 - f1) * Math.exp(-t * 18), 0.6), att, dec), () => g);

/* ---------- feet ---------- */
// Heel presses, sole rolls, toe pushes off: three overlapping crushes, not one click
function stepSnow(k, squeak) {
  const L = k.u(0.24, 0.30), b = k.buf(L + 0.06), roll = k.u(0.075, 0.10), toe = roll + k.u(0.05, 0.07);
  const f = squeak ? [900, 5200] : [500, 3400];
  k.grains(b, { n: squeak ? 170 : 210, t0: 0, t1: 0.085, f, d: [0.0015, 0.006], shape: u => Math.sin(Math.PI * Math.pow(u, 0.6)), g: 0.5 });
  k.grains(b, { n: squeak ? 210 : 260, t0: roll * 0.7, t1: L, f: [f[0] * 1.25, f[1] * 1.3], d: [0.001, 0.005], shape: u => Math.pow(1 - u, 1.3), g: 0.42 });
  const press = curve([[0, 0], [0.018, 1], [0.07, 0.35], [toe, 0.65], [L, 0]]);
  k.add(b, k.env(k.svf(k.svf(k.noise(L), 'lp', squeak ? 2400 : 1500, 0.6), 'hp', 180), t => press(t) * (squeak ? 0.16 : 0.24)));
  k.thump(b, 0, k.u(115, 135), 68, 0.10, squeak ? 0.30 : 0.22);
  if (squeak) {
    const f0 = k.u(230, 330), sq = k.slip(L, t => f0 * (1 + 1.1 * t / L), t => press(t) * 0.9, 0.13);
    k.add(b, k.body(sq, [[k.u(1150, 1350), 0.012, 0.9], [k.u(2300, 2700), 0.009, 0.7], [k.u(3500, 4100), 0.006, 0.4]]), 0.01, 1.5);
  }
  return k.fade(b, 0.001, 0.05);
}
def('step-powder', { n: 7, mix: -17, ref: 2.5, cap: 7, pri: 1, vary: 0.08 }, k => stepSnow(k, false));
def('step-packed', { n: 7, mix: -16, ref: 2.5, cap: 7, pri: 1, vary: 0.07 }, k => stepSnow(k, true));
def('step-ice', { n: 6, mix: -17, ref: 2.5, cap: 7, pri: 1, vary: 0.07 }, k => {
  const b = k.buf(0.26);
  k.strike(b, 0, [[620, 0.05, .5], [1480, 0.045, .4], [2950, 0.03, .3], [4700, 0.02, .2]], 0.5, 0.08);
  k.thump(b, 0, 150, 95, 0.07, 0.35);
  k.grains(b, { n: 60, t0: 0.004, t1: 0.09, f: [2200, 7500], d: [0.0008, 0.003], shape: u => 1 - u, g: 0.35 });
  k.add(b, k.env(k.svf(k.noise(0.16), 'bp', t => 3600 - 6000 * t, 1.4), t => 0.10 * smooth(0, 0.03, t) * (1 - t / 0.16)), 0.05);   // small slip
  return k.fade(b, 0.0008, 0.05);
});
def('step-wood', { n: 6, mix: -17, ref: 2.5, cap: 7, pri: 1, vary: 0.07 }, k => {
  const b = k.buf(0.3), m = k.u(0.9, 1.12), modes = [[128 * m, 0.13, .9], [214 * m, 0.10, .7], [365 * m, 0.07, .45], [640 * m, 0.045, .25], [1180 * m, 0.025, .15]];
  k.strike(b, 0, modes, 0.6, 0.05); k.strike(b, k.u(0.06, 0.085), modes, 0.28, 0.05);
  k.grains(b, { n: 70, t0: 0, t1: 0.12, f: [900, 4200], d: [0.001, 0.004], shape: u => 1 - u, g: 0.2 });
  k.add(b, puff(k, 0.08, 1400, 500, 0.002, 0.07, 0.25));
  return k.fade(b, 0.001, 0.06);
});
def('step-road', { n: 6, mix: -18, ref: 2.5, cap: 7, pri: 1, vary: 0.07 }, k => {
  const b = k.buf(0.22); k.thump(b, 0, 170, 90, 0.06, 0.35);
  k.add(b, puff(k, 0.07, 2600, 900, 0.001, 0.05, 0.35));
  k.grains(b, { n: 110, t0: 0.005, t1: 0.16, f: [1600, 6500], d: [0.0008, 0.0035], shape: u => Math.pow(1 - u, 0.8), g: 0.38 });   // grit and slush
  return k.fade(b, 0.001, 0.04);
});
def('scuff', { n: 5, mix: -20, ref: 2, cap: 4, pri: 1 }, k => {           // moving crouched, knees and gloves
  const b = k.buf(0.3); k.add(b, cloth(k, 0.28, 0.55, 500, 1900));
  k.grains(b, { n: 150, t0: 0, t1: 0.26, f: [600, 3000], d: [0.0015, 0.005], shape: u => Math.sin(Math.PI * u), g: 0.3 }); return k.fade(b, 0.01, 0.05);
});
const roll = (k, hard) => {
  const b = k.buf(0.86), hits = hard ? [0.02, 0.17, 0.30, 0.47] : [0.03, 0.22, 0.46];
  for (const h of hits) { k.thump(b, h, k.u(105, 140), 58, 0.17, hard ? 0.55 : 0.42); k.add(b, puff(k, 0.14, hard ? 1900 : 1100, 300, 0.004, 0.12, 0.35), h); }
  k.add(b, cloth(k, 0.72, 0.75, 600, 3000, 20));
  if (!hard) k.grains(b, { n: 760, t0: 0, t1: 0.80, f: [500, 3800], d: [0.0015, 0.006], shape: u => 0.35 + 0.65 * Math.abs(Math.sin(u * 7.5)), g: 0.34 });
  else k.strike(b, 0.03, [[150, 0.16, .6], [260, 0.12, .4], [470, 0.08, .2]], 0.4, 0.08);
  k.add(b, k.env(k.svf(k.noise(0.5), 'bp', t => 500 + 1600 * Math.sin(Math.PI * t / 0.5), 0.9), t => 0.22 * Math.sin(Math.PI * t / 0.5)));
  return k.fade(b, 0.004, 0.12);
};
def('roll-snow', { n: 4, mix: -10, ref: 3, cap: 4, pri: 3 }, k => roll(k, false));
def('roll-hard', { n: 4, mix: -10, ref: 3, cap: 4, pri: 3 }, k => roll(k, true));

/* ---------- packing: the signature ---------- */
// Cold snow squeaks because grains stick, load up and break in step. Loose snow only crunches; as it gets denser the
// breaks fall into rhythm, the rhythm climbs in pitch, and the rustle thins out until it is nearly glass.
for (let s = 0; s < 5; s++) def('pack-' + s, { n: 5, mix: -9 + s * 0.4, ref: 2.2, cap: 4, pri: 3, vary: 0.035 }, k => {
  const d = s / 4, L = k.u(0.27, 0.33) - d * 0.03, b = k.buf(L + 0.05), push = k.u(0.42, 0.55);
  const press = t => { const x = t / L; return x < push ? Math.pow(Math.sin(Math.PI * x / push), 0.8) : 0.72 * Math.pow(Math.sin(Math.PI * clamp((x - push) / (1 - push), 0, 1)), 0.9); };   // squeeze, then twist
  k.grains(b, { n: Math.round(420 - 250 * d), t0: 0, t1: L, f: [500 + 900 * d, 2800 + 4200 * d], d: [0.0012, 0.006 - 0.003 * d], shape: u => press(u * L), g: 0.50 - 0.12 * d, pow: 2.6 + d });
  k.add(b, k.env(k.svf(k.noise(L), 'bp', 900 + 1100 * d, 0.7), t => press(t) * (0.24 - 0.16 * d)));
  const f0 = (150 + 330 * Math.pow(d, 1.25)) * k.u(0.93, 1.07), bend = k.wander(22), jitter = 0.17 - 0.125 * d;
  const sq = k.slip(L, t => f0 * (0.82 + 0.45 * press(t) + 0.06 * bend(t)), t => Math.pow(press(t), 1.5), jitter), m = 1 + 0.62 * d;
  const voice = k.body(sq, [[980 * m, 0.016, .7], [1720 * m, 0.013, 1], [2650 * m, 0.010, .75], [3900 * m, 0.007, .4]]);
  k.add(b, voice, 0, 0.35 + 3.0 * Math.pow(d, 0.8));
  if (s >= 3) k.grains(b, { n: 14 * (s - 2), t0: L * 0.1, t1: L, f: [4200, 9000], d: [0.003, 0.012], g: 0.22, pow: 2 });
  k.add(b, k.svf(cloth(k, L, 0.35, 300, 900), 'lp', 1300));                                                     // mitten
  return k.fade(b, 0.004, 0.05);
});
def('pack-done-powder', { n: 3, mix: -10, ref: 2.2, pri: 4 }, k => { const b = k.buf(0.3); for (const t of [0, 0.115]) { k.thump(b, t, 170, 95, 0.09, 0.4); k.add(b, puff(k, 0.09, 1700, 500, 0.002, 0.08, 0.5), t); k.grains(b, { n: 60, t0: t, t1: t + 0.07, f: [600, 2600], d: [0.002, 0.005], g: 0.3 }); } return k.fade(b, 0.001, 0.05); });
def('pack-done-packed', { n: 3, mix: -9, ref: 2.2, pri: 4 }, k => { const b = k.buf(0.32); for (const t of [0, 0.12]) { k.thump(b, t, 220, 125, 0.08, 0.5); k.strike(b, t, [[540, 0.04, .5], [1050, 0.03, .4], [1900, 0.02, .3]], 0.5, 0.05); k.grains(b, { n: 45, t0: t, t1: t + 0.05, f: [1000, 4200], d: [0.001, 0.004], g: 0.35 }); } return k.fade(b, 0.001, 0.05); });
def('pack-done-ice', { n: 3, mix: -9, ref: 2.2, pri: 4 }, k => { const b = k.buf(0.7); k.thump(b, 0, 260, 160, 0.06, 0.45); k.strike(b, 0, [[1240, 0.10, .4], [2210, 0.22, .5], [3370, 0.34, .45], [4890, 0.40, .35], [6900, 0.25, .2]], 0.7, 0.01); k.strike(b, 0.09, [[2480, 0.3, .3], [3710, 0.36, .3], [5600, 0.35, .25]], 0.5, 0.01); k.grains(b, { n: 20, t0: 0, t1: 0.06, f: [3000, 9000], d: [0.001, 0.004], g: 0.3 }); return k.fade(b, 0.0005, 0.15); });
def('pack-grade', { n: 1, mix: -21, cap: 2, pri: 4, vary: 0, bus: 'ui' }, k => { const b = k.buf(0.2); k.strike(b, 0, [[1318, 0.16, .7], [2637, 0.10, .25], [3951, .06, .1]], 0.7, 0); return k.fade(b, 0.001, 0.04); });
def('wall-pat', { n: 5, mix: -11, ref: 3, cap: 4, pri: 2 }, k => {         // scoop, drop, slap
  const b = k.buf(0.42);
  k.add(b, k.env(k.svf(k.noise(0.16), 'bp', t => 900 + 6000 * t, 1.1), t => 0.28 * Math.sin(Math.PI * t / 0.16)));
  k.grains(b, { n: 170, t0: 0, t1: 0.17, f: [900, 4600], d: [0.001, 0.005], g: 0.28 });
  const t = k.u(0.19, 0.22); k.thump(b, t, 155, 80, 0.12, 0.6); k.add(b, puff(k, 0.12, 1500, 420, 0.002, 0.11, 0.6), t); k.grains(b, { n: 110, t0: t, t1: t + 0.12, f: [600, 3000], d: [0.0015, 0.005], shape: u => 1 - u, g: 0.4 });
  return k.fade(b, 0.003, 0.06);
});

/* ---------- throwing ---------- */
def('windup', { n: 4, mix: -17, ref: 2, cap: 3, pri: 2 }, k => {          // jacket stretching, a seam complaining
  const L = 0.62, b = k.buf(L), rise = t => Math.pow(clamp(t / L, 0, 1), 0.7) * (1 - smooth(L * 0.82, L, t));
  k.add(b, k.env(k.svf(k.noise(L), 'bp', t => 600 + 1700 * t / L, 1.0), t => rise(t) * 0.22 * (0.6 + 0.4 * Math.sin(t * 90))));
  const f0 = k.u(48, 66), sq = k.slip(L, t => f0 * (1 + 0.9 * t / L), t => rise(t) * 0.8, 0.2);
  k.add(b, k.body(sq, [[520, 0.02, .8], [980, 0.016, 1], [1650, 0.012, .7], [2700, .008, .3]]), 0, 1.8);
  return k.fade(b, 0.02, 0.06);
});
def('cancel', { n: 3, mix: -20, ref: 2, cap: 2, pri: 1 }, k => k.fade(cloth(k, 0.22, 1, 500, 1800), 0.005, 0.05));
['soft', 'mid', 'hard'].forEach((nm, s) => def('throw-' + nm, { n: 4, mix: -13 + s * 2.5, ref: 3, cap: 5, pri: 3 }, k => {
  const L = 0.40 - s * 0.065, b = k.buf(L + 0.12), pk = 0.36 * L, fpk = [700, 1150, 1750][s] * k.u(0.93, 1.07);
  const sweep = t => fpk * (0.35 + 0.65 * Math.exp(-Math.pow((t - pk) / (L * 0.24), 2))), sw = t => Math.exp(-Math.pow((t - pk) / (L * 0.19), 2));
  k.add(b, k.env(k.svf(k.noise(L), 'bp', sweep, 1.7), t => sw(t) * 0.9));
  k.add(b, k.env(k.svf(k.noise(L), 'bp', t => sweep(t) * 2.3, 1.2), t => Math.pow(sw(t), 1.6) * (0.15 + 0.17 * s)));
  k.add(b, cloth(k, 0.2, 0.35, 800, 3200, 40), 0);
  if (s) { k.thump(b, pk, 190, 90, 0.05, 0.14 * s); k.add(b, puff(k, 0.05, 4200, 1400, 0.001, 0.035, 0.22 * s), pk); }           // sleeve snap
  return k.fade(b, 0.004, 0.08);
}));
def('flyby', { n: 5, mix: -5, ref: 2.2, cap: 4, pri: 6, vary: 0.04 }, k => {      // a ball going past your ear; closest at 0.16 s
  const L = 0.5, c = 0.16, b = k.buf(L), dop = t => 1 - 0.30 * Math.tanh((t - c) / 0.035), near = t => 1 / (1 + Math.pow((t - c) / 0.035, 2));
  k.add(b, k.env(k.svf(k.noise(L), 'bp', t => 1500 * dop(t), 2.4), t => near(t)));
  k.add(b, k.env(k.svf(k.noise(L), 'bp', t => 3900 * dop(t), 1.6), t => 0.4 * Math.pow(near(t), 1.3)));
  const fl = k.u(44, 60); k.add(b, k.env(k.svf(k.noise(L), 'lp', t => 420 * dop(t), 1.0), t => near(t) * 0.7 * (0.7 + 0.3 * Math.sin(t * 6.28 * fl))));    // lumpy ball flutter
  return k.fade(b, 0.01, 0.15);
});

/* ---------- landing ---------- */
const TARGET = {
  snow: (k, b, p) => { k.add(b, puff(k, 0.2, 900, 260, 0.003, 0.16, 0.5)); k.thump(b, 0, 120, 60, 0.13, 0.35 * p); },
  ice: (k, b, p) => { k.thump(b, 0, 180, 110, 0.09, 0.5); k.strike(b, 0, [[410, 0.10, .4], [1130, 0.09, .35], [2380, 0.07, .3], [3900, .05, .2]], 0.55 * p, 0.05); },
  wood: (k, b, p) => { const m = k.u(0.88, 1.15); k.strike(b, 0, [[152 * m, 0.20, 1], [271 * m, 0.16, .75], [433 * m, 0.12, .5], [702 * m, 0.08, .35], [1240 * m, 0.05, .2]], 0.75 * p, 0.03); k.thump(b, 0, 170, 100, 0.07, 0.4 * p); },
  metal: (k, b, p) => { const m = k.u(0.9, 1.12); k.strike(b, 0, [[118 * m, 0.34, .9], [197 * m, 0.42, .7], [331 * m, 0.36, .55], [523 * m, 0.30, .42], [807 * m, 0.22, .3], [1390 * m, 0.14, .2], [2260 * m, .09, .13]], 0.62 * p, 0.03); k.thump(b, 0, 150, 85, 0.08, 0.35 * p); },
  person: (k, b, p) => { k.thump(b, 0, 150, 62, 0.15, 0.75 * p); k.add(b, puff(k, 0.10, 2300, 500, 0.001, 0.075, 0.75)); k.add(b, cloth(k, 0.2, 0.3), 0.015); },
};
const GRADE = {
  powder: (k, b) => { k.add(b, puff(k, 0.26, 2600, 700, 0.004, 0.22, 0.55)); k.grains(b, { n: 170, t0: 0, t1: 0.22, f: [700, 3600], d: [0.0015, 0.005], shape: u => Math.pow(1 - u, 1.4), g: 0.28 }); },
  packed: (k, b) => {
    k.add(b, puff(k, 0.10, 5200, 900, 0.0008, 0.07, 0.9)); k.grains(b, { n: 130, t0: 0, t1: 0.06, f: [900, 5000], d: [0.001, 0.005], shape: u => 1 - u, g: 0.6 });
    k.grains(b, { n: 60, t0: 0.08, t1: 0.42, f: [500, 2800], d: [0.002, 0.007], shape: u => Math.pow(1 - u, 1.2), g: 0.22, pow: 4 });                       // crumbs coming down
  },
  ice: (k, b) => {
    k.add(b, puff(k, 0.05, 9000, 2200, 0.0005, 0.035, 0.9)); k.strike(b, 0, [[1870, 0.05, .5], [3240, 0.06, .5], [4710, 0.05, .4], [7100, 0.04, .3]], 0.8, 0.08);
    for (let i = 0; i < 13; i++) { const t = 0.02 + Math.pow(k.r(), 1.6) * 0.42, f = k.u(2600, 7800); k.strike(b, t, [[f, k.u(0.03, 0.09), .5], [f * 1.52, 0.04, .25]], 0.32 * (1 - t), 0); }   // shards
    k.grains(b, { n: 80, t0: 0, t1: 0.2, f: [2000, 8000], d: [0.0008, 0.003], shape: u => 1 - u, g: 0.4 });
  },
};
const PUNCH = { powder: 0.45, packed: 1, ice: 1.25 }, GMIX = { powder: -11, packed: -7, ice: -5.5 };
export const GRADES = Object.keys(GRADE), TARGETS = Object.keys(TARGET);
for (const g of GRADES) for (const t of TARGETS) def(`splat-${g}-${t}`, { n: 3, mix: GMIX[g] + (t === 'person' ? 2 : 0), ref: 3.5, cap: 4, pri: t === 'person' ? 5 : 3, vary: 0.07 }, k => {
  const b = k.buf(t === 'metal' ? 0.72 : 0.58); GRADE[g](k, b); TARGET[t](k, b, PUNCH[g]); return k.fade(b, 0.0005, 0.12);
});
def('burst', { n: 4, mix: -13, ref: 3, cap: 4, pri: 2 }, k => { const b = k.buf(0.34); k.add(b, puff(k, 0.3, 3400, 900, 0.006, 0.24, 0.8)); k.grains(b, { n: 130, t0: 0, t1: 0.25, f: [1200, 5200], d: [0.001, 0.004], shape: u => 1 - u, g: 0.25 }); return k.fade(b, 0.002, 0.06); });
def('hit-me', { n: 3, bus: 'ui', mix: 0, cap: 2, pri: 10, vary: 0.03, loud: -14 }, k => {        // inside your own hood
  const b = k.buf(1.1); k.thump(b, 0, 130, 46, 0.55, 1); k.thump(b, 0.006, 260, 120, 0.14, 0.6);
  k.add(b, puff(k, 0.3, 1500, 260, 0.001, 0.22, 0.9)); k.add(b, puff(k, 0.03, 6000, 2500, 0.0005, 0.02, 0.35));
  const g = k.buf(0.8); k.grains(g, { n: 330, t0: 0.01, t1: 0.75, f: [300, 1900], d: [0.003, 0.010], shape: u => Math.pow(1 - u, 1.6), g: 0.42 }); k.add(b, k.svf(g, 'lp', 1500, 0.7));   // snow sliding down your neck
  return k.fade(b, 0.0005, 0.2);
});
def('ring', { n: 1, mix: -26, cap: 1, pri: 10, vary: 0, bus: 'ui' }, k => { const e = t => smooth(0, 0.12, t) * Math.exp(-t * 1.5); const b = k.tone(2.6, 3920, t => e(t)); k.add(b, k.tone(2.6, 3931, t => 0.7 * e(t))); k.add(b, k.tone(2.6, 5870, t => 0.15 * e(t))); return k.fade(b, 0.02, 0.5); });
def('hit-confirm', { n: 1, mix: -8, cap: 3, pri: 9, vary: 0.02, bus: 'ui' }, k => { const b = k.buf(0.42); k.add(b, puff(k, 0.05, 4500, 1200, 0.0005, 0.04, 0.6)); k.thump(b, 0, 210, 110, 0.07, 0.6); k.strike(b, 0.012, [[1568, 0.26, .5], [2352, 0.2, .3], [4704, 0.10, .15]], 0.6, 0); k.strike(b, 0.075, [[2093, 0.3, .5], [3140, 0.2, .25]], 0.6, 0); return k.fade(b, 0.0005, 0.08); });
def('wall-hit', { n: 4, mix: -7, ref: 3.5, cap: 4, pri: 3 }, k => { const b = k.buf(0.5); k.thump(b, 0, 135, 62, 0.18, 0.8); k.add(b, puff(k, 0.16, 2200, 420, 0.001, 0.12, 0.7)); k.grains(b, { n: 170, t0: 0, t1: 0.4, f: [500, 3000], d: [0.002, 0.007], shape: u => Math.pow(1 - u, 1.8), g: 0.4 }); return k.fade(b, 0.0005, 0.1); });
def('wall-crack', { n: 4, mix: -9, ref: 3.5, cap: 3, pri: 3 }, k => {      // a compacted slab letting go in a few snaps
  const b = k.buf(0.55); let t = 0; for (let i = 0; i < 5; i++) { k.strike(b, t, [[340, 0.05, .7], [760, 0.045, .6], [1500, 0.03, .5], [3100, 0.015, .3]], k.u(0.3, 1), 0.18); k.grains(b, { n: 24, t0: t, t1: t + 0.03, f: [900, 5200], d: [0.001, 0.004], g: 0.55 }); t += k.u(0.02, 0.10); }
  return k.fade(b, 0.0005, 0.12);
});
def('wall-up', { n: 3, mix: -8, ref: 3.5, cap: 3, pri: 4 }, k => { const b = k.buf(0.62); [0, 0.15, 0.30].forEach((t, i) => { k.thump(b, t, 150 + i * 14, 74, 0.14, 0.6 + i * 0.12); k.add(b, puff(k, 0.12, 1700, 420, 0.002, 0.10, 0.6), t); k.grains(b, { n: 80, t0: t, t1: t + 0.12, f: [700, 3300], d: [0.0015, 0.005], shape: u => 1 - u, g: 0.35 }); }); return k.fade(b, 0.001, 0.1); });
def('wall-down', { n: 3, mix: -4, ref: 4.5, cap: 3, pri: 5 }, k => {
  const b = k.buf(1.35); k.strike(b, 0, [[300, 0.07, .8], [690, 0.05, .6], [1450, 0.03, .4]], 0.8, 0.1);
  for (let i = 0; i < 9; i++) { const t = 0.05 + Math.pow(k.r(), 1.3) * 0.6; k.thump(b, t, k.u(95, 150), k.u(45, 65), 0.22, k.u(0.25, 0.65) * (1 - t * 0.7)); k.add(b, puff(k, 0.14, k.u(900, 1900), 300, 0.003, 0.12, 0.35), t); }
  k.grains(b, { n: 800, t0: 0.02, t1: 1.2, f: [350, 3200], d: [0.002, 0.008], shape: u => Math.pow(1 - u, 1.5), g: 0.42 });
  k.add(b, k.env(k.svf(k.noise(1.2), 'lp', t => 1300 * Math.exp(-t * 2.2) + 160, 0.7), t => 0.42 * smooth(0, 0.06, t) * Math.exp(-t * 3)));
  return k.fade(b, 0.0005, 0.25);
});

/* ---------- creaks ---------- */
def('creak-ice', { n: 4, mix: -14, ref: 5, cap: 2, pri: 1 }, k => { const L = k.u(0.7, 1.2), w = k.wander(6), f = k.u(26, 44), s = k.slip(L, t => f * (1 + 0.5 * w(t)) * (1 + 0.7 * t / L), t => Math.sin(Math.PI * t / L) * (0.5 + 0.5 * Math.abs(w(t + 9))), 0.3); const b = k.body(s, [[310, 0.09, .8], [690, 0.07, .8], [1420, 0.05, .7], [2650, .03, .5], [4300, .02, .25]]); return k.fade(b, 0.02, 0.15); });
def('creak-wood', { n: 5, mix: -13, ref: 5, cap: 2, pri: 1, vary: 0.12 }, k => { const L = k.u(0.9, 1.8), w = k.wander(4), f = k.u(34, 62), up = k.r() < 0.5 ? 0.8 : -0.4, s = k.slip(L, t => f * (1 + 0.35 * w(t)) * (1 + up * t / L), t => Math.pow(Math.sin(Math.PI * t / L), 0.7) * (0.35 + 0.65 * Math.abs(w(t + 5))), 0.12); const m = k.u(0.85, 1.2), b = k.body(s, [[185 * m, 0.10, .6], [402 * m, 0.08, 1], [655 * m, 0.06, .9], [1130 * m, 0.04, .6], [1900 * m, .02, .3]]); return k.fade(b, 0.03, 0.2); });
def('creak-rope', { n: 4, mix: -18, ref: 4, cap: 2, pri: 1, vary: 0.12 }, k => { const L = k.u(0.5, 0.9), f = k.u(85, 130), w = k.wander(7), s = k.slip(L, t => f * (1 + 0.4 * w(t)), t => Math.sin(Math.PI * t / L), 0.2), b = k.body(s, [[760, 0.02, .8], [1310, 0.018, 1], [2150, 0.012, .5]]); k.add(b, k.env(k.svf(k.noise(L), 'bp', 1500, 1), t => 0.02 * Math.sin(Math.PI * t / L))); return k.fade(b, 0.03, 0.1); });

/* ---------- match ---------- */
def('hum', { n: 1, mix: -24, ref: 5, cap: 1, pri: 8, vary: 0, loop: true, sr: 32000 }, k => {      // 4 s, whole turns only, so it loops by itself
  const b = k.buf(4), n = b.length, P = Math.PI * 2 / n, parts = [[55, .8, 0], [110, .8, 2], [110.25, .55, 0], [165, .4, 3], [220.5, .35, 1], [277.25, .22, 3], [330, .22, 2], [440.5, .12, 1], [659.25, .07, 4], [880.5, .05, 3], [1318.5, .035, 5]];
  for (const [f, a, m] of parts) { const c = Math.round(f * 4), p = k.u(0, 6.28), q = k.u(0, 6.28); for (let i = 0; i < n; i++) b[i] += a * Math.sin(P * c * i + p) * (0.7 + 0.3 * Math.sin(P * m * i + q)); }
  return b;
});
def('barrier-up', { n: 1, mix: -14, ref: 8, cap: 1, pri: 7, vary: 0 }, k => { const L = 1.3, b = k.tone(L, t => 55 * Math.pow(4, t / L), t => smooth(0, 0.7, t) * (1 - smooth(1.05, L, t)) * 0.5, [1, .5, .3, .2, .12]); for (let i = 0; i < 12; i++) k.strike(b, 0.15 + i * 0.07, [[880 * Math.pow(2, [0, 2, 4, 7, 9][i % 5] / 12 + Math.floor(i / 5)), 0.4, .12]], 1, 0); return k.fade(b, 0.02, 0.15); });
def('barrier-drop', { n: 1, mix: -5, ref: 12, cap: 1, pri: 8, vary: 0 }, k => {
  const b = k.tone(1.9, t => 46 + 210 * Math.exp(-t * 6), t => smooth(0, 0.01, t) * Math.exp(-t * 3.4) * 0.8, [1, .5, .3, .15]);
  k.add(b, k.env(k.svf(k.noise(0.9), 'bp', t => 300 + 4200 * Math.exp(-t * 7), 0.9), t => 0.6 * smooth(0, 0.01, t) * Math.exp(-t * 6)));
  for (let i = 0; i < 34; i++) { const t = Math.pow(k.r(), 1.7) * 1.1, f = k.u(1500, 6800); k.strike(b, t, [[f, k.u(0.08, 0.35), .3], [f * 1.51, 0.12, .12]], 0.45 * (1 - t * 0.7), 0); }
  return k.fade(b, 0.001, 0.4);
});
const bell = (k, dst, at, f, g, d = 1.1) => k.strike(dst, at, [[f, d, .6], [f * 2, d * 0.7, .28], [f * 3.01, d * 0.42, .16], [f * 4.2, d * 0.25, .10], [f * 6.8, d * .1, .06]], g, 0);
const mallet = (k, dst, at, f, g, d = 0.42) => { k.strike(dst, at, [[f, d, .8], [f * 3.98, d * 0.30, .22], [f * 9.2, d * .1, .08]], g, 0); };
const horn = (k, dst, at, f, len, g) => k.add(dst, k.svf(k.tone(len + 0.2, t => f * (1 - 0.02 * Math.exp(-t * 30)) * (1 + 0.004 * Math.sin(t * 34) * smooth(0.15, 0.4, t)), t => smooth(0, 0.035, t) * (0.75 + 0.25 * Math.exp(-t * 7)) * (1 - smooth(len, len + 0.2, t)), [1, .75, .6, .42, .3, .2, .13, .08, .05]), 'lp', t => 500 + 2600 * smooth(0, 0.09, t) * Math.exp(-t * 0.8), 0.7), at, g);
const drum = (k, dst, at, g) => { k.thump(dst, at, 170, 64, 0.32, g); k.add(dst, puff(k, 0.08, 1800, 400, 0.001, 0.06, g * 0.5), at); };
def('count', { n: 1, mix: -11, cap: 2, pri: 9, vary: 0, bus: 'ui' }, k => { const b = k.buf(0.4); mallet(k, b, 0, 587.3, 0.8, 0.34); return k.fade(b, 0.001, 0.06); });
def('count-go', { n: 1, mix: -8, cap: 2, pri: 9, vary: 0, bus: 'ui' }, k => { const b = k.buf(0.9); for (const f of [1174.7, 880, 587.3]) mallet(k, b, 0, f, 0.6, 0.7); bell(k, b, 0, 1174.7, 0.3, 0.8); return k.fade(b, 0.001, 0.15); });
const whistle = (k, sec) => {                                            // pea whistle: two close tones chopped by the rattling pea
  const f = k.u(2780, 2900), pea = k.u(27, 33), w = k.wander(12), blow = t => smooth(0, 0.03, t) * (1 - smooth(sec - 0.07, sec, t)), am = t => 0.62 + 0.38 * Math.sin(6.283 * pea * t + 1.5 * w(t)), fm = t => 1 + 0.018 * Math.sin(6.283 * pea * t) + 0.004 * w(t) - 0.09 * (1 - smooth(0, 0.045, t)) - 0.05 * smooth(sec - 0.07, sec, t);
  const b = k.tone(sec, t => f * fm(t), t => blow(t) * am(t)); k.add(b, k.tone(sec, t => f * 1.077 * fm(t), t => 0.55 * blow(t) * am(t))); k.add(b, k.tone(sec, t => f * 2 * fm(t), t => 0.10 * blow(t)));
  k.add(b, k.env(k.svf(k.noise(sec), 'bp', f, 1.2), t => 0.22 * blow(t) * am(t))); return k.fade(b, 0.003, 0.02);
};
def('whistle', { n: 2, mix: -14, ref: 14, cap: 1, pri: 8, vary: 0.01 }, k => whistle(k, 0.55));
def('whistle-long', { n: 2, mix: -13, ref: 14, cap: 1, pri: 8, vary: 0.01 }, k => { const a = whistle(k, 0.24), c = whistle(k, 0.95), b = k.buf(1.3); k.add(b, a); k.add(b, c, 0.31); return b; });
def('siren', { n: 1, mix: -9, ref: 26, cap: 1, pri: 9, vary: 0, sr: 32000 }, k => {     // hand-cranked: spools up, holds, sighs down
  const p = curve([[0, 120], [1.6, 470], [2.6, 560], [3.6, 560], [6.2, 150]]), a = curve([[0, 0], [0.5, .4], [1.6, 1], [3.8, 1], [6.2, 0]]), h = [1, .55, .5, .3, .24, .15, .1, .06, .04];
  const b = k.tone(6.2, t => p(t) * (1 + 0.006 * Math.sin(t * 31)), t => a(t) * 0.5, h); k.add(b, k.tone(6.2, t => p(t) * 1.189, t => a(t) * 0.36, h)); return k.fade(k.svf(k.svf(b, 'lp', 2300, 0.8), 'hp', 160), 0.05, 0.3);
});
def('heartbeat', { n: 1, mix: -7, cap: 2, pri: 7, vary: 0.01, bus: 'ui' }, k => { const b = k.buf(0.62), T = (t, g) => { k.thump(b, t, 98, 47, 0.19, g); k.thump(b, t, 210, 110, 0.07, g * 0.4); k.add(b, puff(k, 0.07, 420, 160, 0.004, 0.06, g * 0.6), t); }; T(0.005, 1); T(0.235, 0.66); return k.fade(k.svf(b, 'lp', 520, 0.6), 0.002, 0.1); });
def('claps', { n: 3, mix: -15, ref: 6, cap: 2, pri: 2 }, k => { const b = k.buf(1.9); for (let p = 0; p < 6; p++) { let t = k.u(0, 0.25); const step = k.u(0.19, 0.27), f = k.u(420, 760); while (t < 1.6) { const g = k.u(0.35, 1) * (1 - smooth(1, 1.7, t)); k.add(b, k.env(k.svf(k.ad(k.noise(0.07), 0.002, 0.06), 'bp', f, 1.2), () => g), t); t += step * k.u(0.93, 1.07); } } return k.fade(b, 0.002, 0.1); });
def('cheer', { n: 4, mix: -12, ref: 6, cap: 2, pri: 3, bus: 'voice', vary: 0.03 }, k => crowd(k, ['yeah', 'woo', 'hey', 'woohoo'], 7, 1.9, 0.4));
def('cheer-big', { n: 2, mix: -8, ref: 9, cap: 2, pri: 5, bus: 'voice', vary: 0.02 }, k => { const b = crowd(k, ['yeah', 'woo', 'woohoo', 'yeah'], 18, 3.2, 1.2); k.add(b, FX.claps.gen(k), 0.5, 0.35); return b; });
def('groan', { n: 3, mix: -13, ref: 6, cap: 2, pri: 3, bus: 'voice', vary: 0.03 }, k => crowd(k, ['aww', 'aww', 'ow'], 7, 1.7, 0.28, 2600));

/* ---------- screen ---------- */
const ui = (name, mix, gen, o = {}) => def(name, { n: 1, mix, cap: 2, pri: 9, vary: 0.01, bus: 'ui', first: true, ...o }, gen);
ui('hover', -25, k => { const b = k.buf(0.07); k.strike(b, 0, [[1850, 0.05, .5], [3300, 0.02, .2]], 0.6, 0.02); return k.fade(b, 0.0005, 0.02); }, { n: 3 });
ui('click', -14, k => { const b = k.buf(0.13); k.thump(b, 0, 340, 210, 0.05, 0.5); k.grains(b, { n: 36, t0: 0, t1: 0.045, f: [1200, 5000], d: [0.001, 0.004], shape: u => 1 - u, g: 0.5 }); k.strike(b, 0.002, [[784, 0.08, .4], [1568, 0.05, .2]], 0.5, 0); return k.fade(b, 0.0005, 0.03); }, { n: 3 });
ui('back', -15, k => { const b = k.buf(0.2); mallet(k, b, 0, 659.3, 0.5, 0.13); mallet(k, b, 0.06, 493.9, 0.5, 0.14); return k.fade(b, 0.001, 0.04); });
ui('toggle', -16, k => { const b = k.buf(0.2); mallet(k, b, 0, 523.3, 0.5, 0.12); mallet(k, b, 0.05, 784, 0.5, 0.14); return k.fade(b, 0.001, 0.04); });
ui('error', -14, k => { const b = k.buf(0.32); mallet(k, b, 0, 233.1, 0.7, 0.2); mallet(k, b, 0.1, 220, 0.7, 0.22); k.add(b, puff(k, 0.1, 900, 300, 0.002, 0.08, 0.3)); return k.fade(b, 0.001, 0.05); });
ui('empty', -15, k => { const b = k.buf(0.24); for (const t of [0, 0.095]) { k.add(b, k.svf(cloth(k, 0.09, 1, 500, 1500), 'lp', 1600), t); k.thump(b, t + 0.03, 210, 140, 0.05, 0.4); } return k.fade(b, 0.001, 0.04); }, { n: 3 });
ui('join', -19, k => { const b = k.buf(0.5); bell(k, b, 0, 880, 0.4, 0.4); bell(k, b, 0.09, 1318.5, 0.4, 0.4); return k.fade(b, 0.001, 0.1); });
ui('leave', -20, k => { const b = k.buf(0.5); bell(k, b, 0, 1108.7, 0.4, 0.4); bell(k, b, 0.09, 740, 0.4, 0.4); return k.fade(b, 0.001, 0.1); });
ui('spectate', -19, k => { const b = k.buf(0.25); k.add(b, k.env(k.svf(k.noise(0.2), 'bp', t => 600 + 5000 * t, 1.6), t => Math.sin(Math.PI * t / 0.2))); return k.fade(b, 0.005, 0.04); });
const jingle = (k, b, at, g) => { for (let i = 0; i < 7; i++) { const f = k.u(5200, 8800); k.strike(b, at + k.u(0, 0.035), [[f, k.u(0.08, 0.2), .3], [f * 1.31, 0.09, .2]], g * k.u(0.3, 1), 0); } };
ui('queue-found', -7, k => { const b = k.buf(1.9); [587.3, 740, 880, 1174.7].forEach((f, i) => bell(k, b, i * 0.105, f, 0.5, 1.0)); bell(k, b, 0.5, 1480, 0.5, 1.2); bell(k, b, 0.5, 1174.7, 0.4, 1.2); for (let i = 0; i < 8; i++) jingle(k, b, i * 0.105, i % 2 ? 0.3 : 0.55); return k.fade(b, 0.001, 0.4); });
const sting = (name, mix, gen) => def(name, { n: 1, mix, cap: 1, pri: 9, vary: 0, bus: 'ui' }, gen);
sting('round-win', -8, k => { const b = k.buf(1.9); [[0, 392], [0.13, 523.3], [0.26, 659.3]].forEach(([t, f]) => horn(k, b, t, f, 0.10, 0.3)); for (const f of [392, 523.3, 784]) horn(k, b, 0.40, f, 0.55, 0.26); drum(k, b, 0, 0.5); drum(k, b, 0.40, 0.8); bell(k, b, 0.40, 1568, 0.25); jingle(k, b, 0.4, 0.5); return k.fade(b, 0.002, 0.4); });
sting('round-lose', -10, k => { const b = k.buf(1.7); [[0, 392], [0.2, 370], [0.4, 311.1]].forEach(([t, f]) => horn(k, b, t, f, 0.15, 0.32)); for (const f of [196, 246.9, 293.7]) horn(k, b, 0.62, f, 0.5, 0.24); drum(k, b, 0.62, 0.6); return k.fade(b, 0.002, 0.4); });
sting('round-draw', -10, k => { const b = k.buf(1.4); horn(k, b, 0, 392, 0.12, 0.3); horn(k, b, 0.2, 392, 0.12, 0.3); for (const f of [293.7, 440]) horn(k, b, 0.4, f, 0.4, 0.25); drum(k, b, 0.4, 0.5); return k.fade(b, 0.002, 0.3); });
sting('victory', -6, k => {
  const b = k.buf(4.6), e = 0.17, M = [[0, 523.3, 1], [1, 523.3, 1], [2, 523.3, 1], [3, 659.3, 2], [5, 587.3, 1], [6, 659.3, 1], [7, 784, 2], [9, 698.5, 1], [10, 784, 1], [11, 880, 1], [12, 1046.5, 6]];
  for (const [t, f, l] of M) { horn(k, b, t * e, f, l * e * 0.8, 0.3); bell(k, b, t * e, f * 2, 0.14, 0.7); }
  for (const [t, c, l] of [[0, [261.6, 329.6, 392], 3], [3, [261.6, 392], 4], [7, [246.9, 392], 2], [9, [349.2, 440], 3], [12, [261.6, 392, 659.3, 784], 6]]) for (const f of c) horn(k, b, t * e, f, l * e * 0.9, 0.13);
  for (const t of [0, 3, 7, 9, 10, 11, 12]) drum(k, b, t * e, t === 12 ? 1 : 0.55); for (let i = 0; i < 12; i += 1) jingle(k, b, i * e, i % 3 ? 0.18 : 0.35);
  for (let i = 0; i < 9; i++) bell(k, b, 12 * e + i * 0.075, [1046.5, 1318.5, 1568, 2093][i % 4], 0.12, 0.9); return k.fade(b, 0.002, 0.7);
});
sting('defeat', -8, k => {
  const b = k.buf(4.2); [[0, 392, .3], [0.38, 370, .3], [0.76, 349.2, .3], [1.14, 329.6, .25], [1.45, 311.1, 1.0]].forEach(([t, f, l]) => { horn(k, b, t, f, l, 0.32); horn(k, b, t, f / 2, l, 0.18); });
  for (const f of [130.8, 196, 261.6]) horn(k, b, 1.45, f, 1.1, 0.16); drum(k, b, 0, 0.5); drum(k, b, 0.76, 0.5); drum(k, b, 1.45, 0.8); mallet(k, b, 2.75, 523.3, 0.4); mallet(k, b, 2.93, 392, 0.4); drum(k, b, 3.15, 0.7); return k.fade(b, 0.002, 0.5);
});

/* ---------- weather that follows the storm ---------- */
const windBed = (k, sec, lo, hi, q, tide) => { const w = k.wander(tide), a = k.wander(tide * 1.4); const b = k.svf(k.pink(sec), 'bp', t => lo * Math.pow(hi / lo, 0.5 + 0.5 * w(t)), q); return k.env(b, t => 0.55 + 0.45 * a(t + 3)); };
const stereo = (k, f) => [f(), f()];
def('storm', { n: 1, mix: -9, cap: 1, pri: 10, vary: 0, loop: true, sr: 32000 }, k => stereo(k, () => { const b = windBed(k, 11, 160, 620, 0.5, 0.7); k.add(b, windBed(k, 11, 900, 2800, 0.6, 1.1), 0, 0.5); k.add(b, k.env(k.svf(k.noise(11), 'hp', 5200), () => 0.03)); return k.loop(b, 2); }));
def('howl', { n: 1, mix: -16, cap: 1, pri: 10, vary: 0, loop: true, sr: 22050 }, k => stereo(k, () => { const b = windBed(k, 14, 330, 760, 9, 0.35); k.add(b, windBed(k, 14, 520, 1250, 12, 0.3), 0, 0.55); return k.loop(b, 2); }));
def('gust', { n: 3, mix: -16, ref: 10, cap: 2, pri: 1, sr: 32000 }, k => { const L = k.u(1.8, 2.8), c = k.u(300, 520); return k.fade(k.env(k.svf(k.pink(L), 'bp', t => c * (1 + 1.4 * Math.sin(Math.PI * t / L)), 0.8), t => Math.pow(Math.sin(Math.PI * t / L), 1.6)), 0.05, 0.3); });

/* ---------- voices: v-<look>-<word> ---------- */
export const SAY = ['hup', 'hah', 'oof', 'ow', 'hey', 'whoa', 'woohoo', 'laugh', 'nyah', 'ugh', 'effort'];
const VMIX = { hup: -14, hah: -13, effort: -17, ugh: -13 };
for (const look of LOOKS) for (const w of SAY) def(`v-${look}-${w}`, { n: w === 'nyah' || w === 'woohoo' ? 1 : 2, mix: VMIX[w] ?? -10, ref: 4, cap: 2, pri: w === 'oof' || w === 'ow' ? 5 : 2, bus: 'voice', vary: 0.035, look, late: true }, k => speak(k, THROATS[look], w));
