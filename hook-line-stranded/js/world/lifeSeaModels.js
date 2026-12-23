// Everything without feathers: dolphin, humpback, seal, turtle, eagle ray, alligator, crab, insects, shoal fish.
import { Builder, KIND, hex, mix, scale, chain } from './lifeKit.js';
import { clamp, lerp, smooth, fbm } from '../core/util.js';

const PUPIL = [0.004, 0.004, 0.005];
const K = (z, y, w, h, d, n) => ({ p: [0, y, z], w, h, d: d ?? h, n: n ?? 2 });
const eyeBall = (b, x, y, z, r, color, bone, kind = 0, amt = 1) => b.mirror(m => m.ball({ p: [x, y, z], r, color, bone, rough: 0.05, kind, amt }));
// horizontal fluke pair, swept, with a centre notch
function fluke(b, { z, y, span, chord, th, color, bone, rough }) {
  b.mirror(m => m.loft({
    keys: [[0, 0.1, 1, 1], [0.12, 0.02, 1, 1], [0.4, -0.12, 0.72, 0.7], [0.72, -0.42, 0.42, 0.45], [0.93, -0.74, 0.17, 0.25], [1, -0.92, 0.03, 0.1]].map(([u, s, c, h]) => ({ p: [u * span, y, z + s * chord], w: chord * 0.5 * c, h: th * h, n: 1.6 })),
    seg: 16, nv: 12, ref: [0, 0, -1], color, bone, rough, kind: KIND.wet,
  }));
}
// dorsal / pectoral blade as a flattened loft. pts: [[x,y,z, chord, thickness], ...]
const fin = (b, pts, o) => b.loft({ keys: pts.map(p => ({ p: [p[0], p[1], p[2]], w: p[3] / 2, h: p[4], n: 1.6 })), seg: o.seg || 12, nv: 10, ref: [0, 0, 1], rough: 0.25, kind: KIND.wet, ...o });

export const SPINE = { root: 0, front: 1, back1: 2, back2: 3, tail: 4, finL: 5, finR: 6 };
export function dolphin() {
  const b = new Builder(), dark = hex('#3d4a57'), mid = hex('#75838e'), pale = hex('#cdd2d2');
  const bone = q => q[2] > 0.3 ? [0, 1, smooth(0.35, 0.75, q[2])] : chain(2, -1, [[0.1, 0], [-0.15, 2], [-0.55, 3], [-0.98, 4]], 0.16)(q);
  const col = (t, a, q, s) => { const cape = smooth(0.1, 0.42, s - 0.35 * smooth(0.2, 0.9, q[2]) + 0.25 * Math.sin(q[2] * 2.6 + 1)); return mix(mix(pale, mid, smooth(-0.55, -0.15, s)), dark, cape); };
  b.loft({ keys: [K(-1.13, 0, 0.02, 0.03), K(-1.0, 0, 0.028, 0.058), K(-0.8, 0, 0.046, 0.09), K(-0.5, 0, 0.11, 0.145), K(-0.1, 0, 0.19, 0.205, 0.2), K(0.3, 0, 0.212, 0.205, 0.21), K(0.62, 0.005, 0.18, 0.18, 0.17), K(0.84, 0.01, 0.135, 0.15, 0.115), K(0.96, 0.0, 0.092, 0.105, 0.07), K(1.0, -0.025, 0.058, 0.048, 0.042), K(1.08, -0.034, 0.042, 0.026, 0.03), K(1.17, -0.036, 0.032, 0.02, 0.024), K(1.215, -0.036, 0.012, 0.01, 0.01)],
    seg: 52, nv: 28, color: col, bone, kind: KIND.wet, rough: 0.2 });
  b.mirror(m => m.loft({ keys: [[1.19, 0.022, -0.036], [1.1, 0.041, -0.036], [1.0, 0.063, -0.036], [0.93, 0.094, -0.026]].map(([z, x, y]) => ({ p: [x, y, z], w: 0.0035, h: 0.003 })), seg: 10, nv: 6, color: scale(dark, 0.4), bone, rough: 0.3 })); // mouth line
  eyeBall(b, 0.107, 0.012, 0.86, [0.007, 0.011, 0.014], PUPIL, SPINE.front);
  fin(b, [[0, 0.1, 0.1, 0.42, 0.022], [0, 0.2, 0.05, 0.31, 0.02], [0, 0.27, 0.0, 0.215, 0.016], [0, 0.35, -0.08, 0.125, 0.01], [0, 0.41, -0.17, 0.05, 0.006], [0, 0.425, -0.21, 0.01, 0.002]], { ref: [0, 0, 1], color: dark, bone: 0 });
  b.mirror(m => fin(m, [[0.12, -0.12, 0.52, 0.15, 0.022], [0.22, -0.17, 0.46, 0.135, 0.017], [0.33, -0.22, 0.36, 0.09, 0.011], [0.4, -0.25, 0.26, 0.03, 0.005]], { ref: [0, 0, -1], color: dark, bone: SPINE.finL }), { 5: 6 });
  fluke(b, { z: -1.13, y: 0, span: 0.32, chord: 0.2, th: 0.017, color: dark, bone: SPINE.tail, rough: 0.22 });
  return { geometry: b.geometry(), bones: [{ p: [0, 0, 0] }, { parent: 0, p: [0, 0, 0.5] }, { parent: 0, p: [0, 0, -0.15] }, { parent: 2, p: [0, 0, -0.55] }, { parent: 3, p: [0, 0, -0.98] }, { parent: 0, p: [0.12, -0.12, 0.52] }, { parent: 0, p: [-0.12, -0.12, 0.52] }] };
}

export function whale() { // humpback, 13 m
  const b = new Builder(), dark = hex('#1f2730'), pale = hex('#a9b0b0');
  const bone = q => q[2] > 1 ? [0, 1, smooth(1.4, 3.6, q[2])] : chain(2, -1, [[0.8, 0], [-1, 2], [-3.2, 3], [-5.6, 4]], 0.9)(q);
  const mott = q => fbm(q[0] * 1.6 + 9, q[2] * 1.1 + q[1], 4);
  b.loft({ keys: [K(-6.4, 0, 0.12, 0.2), K(-5.6, 0, 0.17, 0.42), K(-4.4, 0, 0.38, 0.62), K(-2.8, 0.02, 0.8, 0.88), K(-0.8, 0.05, 1.3, 1.12, 1.25), K(1.2, 0.05, 1.5, 1.15, 1.5), K(3.0, 0, 1.38, 0.98, 1.45), K(4.6, -0.08, 1.1, 0.62, 1.15), K(5.8, -0.16, 0.74, 0.34, 0.75), K(6.5, -0.22, 0.34, 0.16, 0.35), K(6.7, -0.24, 0.05, 0.03)],
    seg: 60, nv: 36, bone, kind: KIND.skin, amt: 6, rough: 0.3,
    shape: (p, t, a, s) => { if (s < -0.15 && p[2] > 0.3 && p[2] < 6.2) { const g = Math.sin(a * 36) * 0.035 * smooth(-0.15, -0.5, s) * smooth(0.3, 1.2, p[2]); return [p[0] * (1 + g), p[1] * (1 + g), p[2]]; } },
    color: (t, a, q, s) => mix(dark, pale, smooth(-0.55, -0.8, s) * smooth(0.4, 0.6, mott(q)) + 0.12 * smooth(0.55, 0.75, mott(q))) });
  b.loft({ keys: [K(0, 0, 0.02, 0.02), K(-1.75, 1.0, 0.1, 0.16, 0.2), K(-2.15, 1.05, 0.12, 0.33, 0.3), K(-2.5, 0.92, 0.07, 0.24, 0.2), K(-2.8, 0.75, 0.03, 0.06)].slice(1), seg: 14, nv: 12, color: dark, bone: 0, kind: KIND.wet, rough: 0.25 });
  for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1, z = 4 + (i >> 1) * 0.29; b.ball({ p: [s * (0.22 + 0.12 * ((i * 7) % 3)) * (1 - (z - 4) / 4), 0.62 - (z - 4) * 0.23 + 0.03, z], r: [0.07, 0.045, 0.08], color: scale(dark, 1.4), bone: 1, rough: 0.4, seg: 4, nv: 7 }); }
  b.mirror(m => fin(m, [[1.1, -0.7, 2.9, 0.95, 0.16], [2.0, -1.0, 2.6, 0.95, 0.13], [3.2, -1.25, 1.9, 0.75, 0.09], [4.2, -1.35, 1.1, 0.42, 0.05], [4.7, -1.35, 0.55, 0.06, 0.02]], { ref: [0, 0, -1], color: (t, a, q, s) => mix(dark, pale, s < 0 ? 0.9 : 0.35 * smooth(0.45, 0.6, mott(q))), bone: SPINE.finL }), { 5: 6 });
  b.mirror(m => m.loft({ keys: [[0, 0.35, 1.1, 1], [0.35, 0.2, 1.05, 0.9], [1.1, -0.1, 0.85, 0.6], [1.9, -0.6, 0.5, 0.35], [2.35, -1.15, 0.16, 0.16], [2.45, -1.4, 0.02, 0.05]].map(([x, z, c, h]) => ({ p: [x, 0, -6.6 + z], w: c * 0.62, h: h * 0.11, n: 1.6 })), seg: 20, nv: 14, ref: [0, 0, -1], bone: SPINE.tail, kind: KIND.skin, amt: 6, rough: 0.28, color: (t, a, q, s) => s < 0 ? mix(pale, dark, clamp(smooth(0.5, 0.62, mott(q)) + smooth(0.8, 1, t))) : dark }));
  return { geometry: b.geometry(), bones: [{ p: [0, 0, 0] }, { parent: 0, p: [0, 0, 2.2] }, { parent: 0, p: [0, 0, -1] }, { parent: 2, p: [0, 0, -3.2] }, { parent: 3, p: [0, 0, -5.6] }, { parent: 0, p: [1.1, -0.7, 2.9] }, { parent: 0, p: [-1.1, -0.7, 2.9] }] };
}

export const SEAL = { root: 0, chest: 1, head: 2, rear: 3, feet: 4, finL: 5, finR: 6 };
export function seal() { // harbour seal lying on its belly, origin on the ground
  const b = new Builder(), back = hex('#7d7a72'), belly = hex('#b9b2a2');
  const bone = q => q[2] > 0.1 ? chain(2, 1, [[0, 0], [0.3, 1], [0.56, 2]], 0.1)(q) : chain(2, -1, [[0, 0], [-0.3, 3], [-0.68, 4]], 0.12)(q);
  const col = (t, a, q, s) => mix(belly, back, smooth(-0.5, 0.2, s));
  b.loft({ keys: [K(-0.76, 0.08, 0.04, 0.03), K(-0.68, 0.09, 0.075, 0.05), K(-0.5, 0.13, 0.13, 0.1, 0.11), K(-0.25, 0.185, 0.205, 0.165, 0.18), K(0.05, 0.21, 0.24, 0.195, 0.205), K(0.3, 0.21, 0.208, 0.18, 0.195), K(0.48, 0.235, 0.148, 0.14, 0.15), K(0.6, 0.27, 0.112, 0.11, 0.115), K(0.7, 0.292, 0.104, 0.1, 0.095), K(0.78, 0.292, 0.09, 0.083, 0.078), K(0.835, 0.278, 0.06, 0.053, 0.055), K(0.868, 0.271, 0.045, 0.036, 0.042), K(0.888, 0.27, 0.014, 0.012)],
    seg: 56, nv: 30, color: col, bone, kind: KIND.fur, amt: 1.1, rough: 0.42 });
  // muzzle pads, nose, brow, eyes, whiskers
  b.mirror(m => {
    m.ball({ p: [0.023, 0.262, 0.862], r: [0.031, 0.026, 0.03], color: mix(back, belly, 0.7), bone: SEAL.head, rough: 0.5, kind: KIND.plain, seg: 10, nv: 14 });
    m.ball({ p: [0.0065, 0.286, 0.8795], r: [0.0115, 0.0095, 0.0125], color: [0.012, 0.011, 0.012], bone: SEAL.head, rough: 0.2 });
    m.ball({ p: [0.057, 0.3165, 0.796], r: [0.0195, 0.022, 0.0205], color: scale(back, 0.4), bone: SEAL.head, rough: 0.5 });
    m.ball({ p: [0.0605, 0.318, 0.8035], r: [0.0175, 0.0185, 0.0175], color: [0.007, 0.005, 0.004], bone: SEAL.head, rough: 0.03, seg: 12, nv: 16 });
    m.ball({ p: [0.098, 0.298, 0.708], r: [0.005, 0.006, 0.01], color: [0.02, 0.018, 0.016], bone: SEAL.head, rough: 0.6 });
    for (let i = 0; i < 8; i++) { const r = i >> 2, c = i & 3, y = 0.27 - r * 0.014, z = 0.874 - c * 0.008; m.blade({ from: [0.042, y, z], to: [0.125 + c * 0.012, y - 0.035 - r * 0.014 + c * 0.005, z - 0.005 - c * 0.014], wide: [0, 1, 0], w: t => 0.0009 * (1 - t) + 0.0002, sag: 0.012, seg: 5, nw: 1, color: [0.75, 0.72, 0.62], bone: SEAL.head, kind: 0, rough: 0.4 }); }
  });
  b.mirror(m => {
    fin(m, [[0.15, 0.1, 0.33, 0.12, 0.03], [0.215, 0.045, 0.31, 0.12, 0.02], [0.27, 0.02, 0.27, 0.115, 0.013], [0.318, 0.014, 0.225, 0.085, 0.009], [0.335, 0.012, 0.205, 0.05, 0.006]], { ref: [0, 0, -1], color: scale(back, 0.75), bone: SEAL.finL, kind: KIND.fur, rough: 0.45 });
    for (let i = 0; i < 5; i++) m.loft({ keys: [{ p: [0.318 - i * 0.001, 0.016, 0.256 - i * 0.016], w: 0.0045 }, { p: [0.349 - i * 0.002, 0.006, 0.238 - i * 0.017], w: 0.001 }], seg: 3, nv: 5, color: [0.02, 0.018, 0.016], bone: SEAL.finL, rough: 0.3 });
    for (let i = 0; i < 5; i++) { const a = -0.1 + i * 0.13; m.loft({ keys: [{ p: [0.03, 0.08, -0.71], w: 0.02, h: 0.02 }, { p: [0.035 + Math.sin(a) * 0.1, 0.075, -0.71 - Math.cos(a) * 0.1], w: 0.021, h: 0.01 }, { p: [0.04 + Math.sin(a) * 0.21, 0.07, -0.71 - Math.cos(a) * (0.2 - 0.015 * Math.sin(i / 4 * 3.14))], w: 0.012, h: 0.005 }], seg: 7, nv: 8, color: scale(back, 0.62), bone: SEAL.feet, kind: KIND.fur, rough: 0.42 }); }
  }, { 5: 6 });
  return { geometry: b.geometry(), bones: [{ p: [0, 0.2, 0] }, { parent: 0, p: [0, 0.19, 0.3] }, { parent: 1, p: [0, 0.25, 0.56] }, { parent: 0, p: [0, 0.16, -0.3] }, { parent: 3, p: [0, 0.1, -0.68] }, { parent: 0, p: [0.15, 0.1, 0.33] }, { parent: 0, p: [-0.15, 0.1, 0.33] }] };
}

export const TURTLE = { root: 0, head: 1, armL: 2, tipL: 3, armR: 4, tipR: 5, legL: 6, legR: 7 };
export function turtle() { // green turtle, 1.1 m shell
  const b = new Builder(), shell = hex('#7a6236'), skin = hex('#4b4a33'), cream = hex('#d9cc9c');
  const outline = z => { const u = (z + 0.5) / 1.02; return 0.415 * Math.pow(clamp(Math.sin(Math.PI * Math.pow(clamp(u), 0.86))), 0.62); };
  const N = 26, keys = [];
  for (let i = 0; i <= N; i++) { const z = lerp(-0.52, 0.52, (1 - Math.cos(i / N * Math.PI)) / 2), w = Math.max(0.006, outline(z)), k = Math.sqrt(clamp(1 - Math.pow((z + 0.02) / 0.54, 2))); keys.push({ p: [0, 0, z], w, h: 0.008 + 0.2 * k, d: 0.02 + 0.085 * k, n: 2 }); }
  b.loft({ keys, seg: 52, nv: 48, bone: 0, kind: KIND.scute, rough: 0.32, uv: p => [p[2] / 0.52, p[0] / Math.max(0.02, outline(p[2]))],
    shape: (p, t, a, s) => s < 0 ? [p[0] * (1 - 0.06 * -s), p[1], p[2]] : [p[0], p[1] + 0.01 * smooth(0.06, 0, Math.abs(p[0])), p[2]],
    color: (t, a, q, s) => s < -0.12 ? scale(cream, 1.1) : mix(shell, hex('#3d3a22'), fbm(q[0] * 7, q[2] * 7, 3) * 0.7) });
  const sk = (t, a, q, s) => mix(cream, skin, smooth(-0.5, 0.0, s));
  b.loft({ keys: [K(0.4, -0.005, 0.1, 0.07), K(0.52, 0.0, 0.085, 0.068), K(0.62, 0.022, 0.078, 0.068), K(0.7, 0.032, 0.077, 0.07), K(0.77, 0.026, 0.062, 0.058, 0.055), K(0.815, 0.012, 0.036, 0.038, 0.032), K(0.832, 0.0, 0.012, 0.018)], seg: 26, nv: 22, color: sk, bone: q => [0, 1, smooth(0.44, 0.56, q[2])], kind: KIND.scales, amt: 1.5, rough: 0.42 });
  eyeBall(b, 0.063, 0.045, 0.752, [0.013, 0.017, 0.017], [0.006, 0.005, 0.004], TURTLE.head);
  b.mirror(m => {
    const armBone = chain(0, 1, [[0.2, 0], [0.31, TURTLE.armL], [0.56, TURTLE.tipL]], 0.07);
    m.loft({ keys: [[0.24, 0.34, 0.1, 0.045], [0.36, 0.39, 0.105, 0.04], [0.5, 0.37, 0.1, 0.028], [0.66, 0.27, 0.085, 0.018], [0.8, 0.13, 0.058, 0.011], [0.88, 0.02, 0.02, 0.005]].map(([x, z, w, h]) => ({ p: [x, -0.015, z], w, h, n: 1.7 })), seg: 22, nv: 14, ref: [0, 0, -1], color: sk, bone: armBone, kind: KIND.scales, amt: 2.1, rough: 0.42 });
    m.loft({ keys: [[0.2, -0.36, 0.075, 0.035], [0.29, -0.45, 0.075, 0.026], [0.36, -0.55, 0.07, 0.015], [0.39, -0.63, 0.025, 0.006]].map(([x, z, w, h]) => ({ p: [x, -0.02, z], w, h, n: 1.7 })), seg: 12, nv: 12, ref: [0.7, 0, 0.5], color: sk, bone: TURTLE.legL, kind: KIND.scales, amt: 1.7, rough: 0.42 });
  }, { 2: 4, 3: 5, 6: 7 });
  b.loft({ keys: [K(-0.48, -0.02, 0.03, 0.02), K(-0.6, -0.025, 0.006, 0.006)], seg: 4, nv: 8, color: skin, bone: 0, kind: KIND.scales });
  return { geometry: b.geometry(), bones: [{ p: [0, 0, 0] }, { parent: 0, p: [0, 0, 0.46] }, { parent: 0, p: [0.27, -0.01, 0.36] }, { parent: 2, p: [0.56, -0.01, 0.34] }, { parent: 0, p: [-0.27, -0.01, 0.36] }, { parent: 4, p: [-0.56, -0.01, 0.34] }, { parent: 0, p: [0.2, -0.02, -0.36] }, { parent: 0, p: [-0.2, -0.02, -0.36] }] };
}

export const RAY = { root: 0, inL: 1, outL: 2, inR: 3, outR: 4, tail1: 5, tail2: 6, tail3: 7 };
export function ray() { // spotted eagle ray, 1.9 m span
  const b = new Builder(), top = hex('#26313f'), under = hex('#e4e2d8');
  // chordwise sections across the span; two shells so only the back is spotted
  const wing = m => {
    const keys = [[0, 0.02, 0.5, 0.115], [0.1, 0.02, 0.48, 0.1], [0.22, 0.02, 0.43, 0.066], [0.42, -0.01, 0.33, 0.04], [0.64, -0.09, 0.21, 0.022], [0.84, -0.21, 0.1, 0.011], [0.95, -0.31, 0.012, 0.004]];
    const mk = up => m.loft({ keys: keys.map(([x, z, w, h]) => ({ p: [x, 0, z], w, h: up ? h : 0.002, d: up ? 0.002 : h * 0.6, n: 1.75 })), seg: 26, nv: 22, ref: [0, 0, -1], cap: false, uv: p => [p[0], p[2]], color: up ? top : (t, a, q) => mix(under, scale(top, 1.3), smooth(0.78, 0.97, t) * 0.8), bone: chain(0, 1, [[0.05, 0], [0.18, RAY.inL], [0.52, RAY.outL]], 0.12), kind: up ? KIND.spots : KIND.wet, rough: 0.28 });
    mk(true); mk(false);
  };
  b.mirror(wing, { 1: 3, 2: 4 });
  b.loft({ keys: [K(0.3, 0.02, 0.15, 0.1, 0.06), K(0.46, 0.025, 0.12, 0.085, 0.055), K(0.56, 0.005, 0.085, 0.05, 0.04), K(0.66, -0.015, 0.06, 0.018, 0.022), K(0.72, -0.02, 0.02, 0.006)], seg: 18, nv: 18, color: (t, a, q, s) => mix(under, top, smooth(-0.2, 0.1, s)), bone: 0, kind: KIND.wet, rough: 0.28 });
  eyeBall(b, 0.118, 0.045, 0.45, [0.017, 0.02, 0.024], PUPIL, 0);
  b.mirror(m => fin(m, [[0.06, 0, -0.42, 0.14, 0.02], [0.13, 0, -0.52, 0.11, 0.012], [0.17, 0, -0.6, 0.03, 0.004]], { ref: [0, 0, -1], color: top, bone: 0 }));
  b.loft({ keys: [K(-0.42, 0.012, 0.028, 0.026), K(-0.8, 0.012, 0.014, 0.013), K(-1.4, 0.01, 0.008, 0.008), K(-2.1, 0.008, 0.002, 0.002)], seg: 24, nv: 8, color: scale(top, 0.8), bone: chain(2, -1, [[-0.3, 0], [-0.5, 5], [-0.95, 6], [-1.45, 7]], 0.18), rough: 0.4 });
  return { geometry: b.geometry(), bones: [{ p: [0, 0, 0] }, { parent: 0, p: [0.12, 0, 0] }, { parent: 1, p: [0.52, 0, 0] }, { parent: 0, p: [-0.12, 0, 0] }, { parent: 3, p: [-0.52, 0, 0] }, { parent: 0, p: [0, 0.01, -0.45] }, { parent: 5, p: [0, 0.01, -0.95] }, { parent: 6, p: [0, 0.01, -1.45] }] };
}

export const GATOR = { root: 0, head: 1, t1: 2, t2: 3, t3: 4, jaw: 5 };
export function gator() { // 3 m; origin at the waterline, so eyes, nostrils and back ridges just clear it
  const b = new Builder(), hide = hex('#34352a'), dark = hex('#1b1d17'), pale = hex('#8d8a68');
  const bone = q => q[2] > 0.4 ? [0, 1, smooth(0.5, 0.75, q[2])] : chain(2, -1, [[0.2, 0], [-0.35, 2], [-0.85, 3], [-1.3, 4]], 0.2)(q);
  const col = (t, a, q, s) => mix(pale, mix(hide, dark, fbm(q[0] * 8, q[2] * 5, 3)), smooth(-0.55, -0.1, s));
  b.loft({ keys: [K(-1.85, -0.13, 0.008, 0.02), K(-1.4, -0.13, 0.035, 0.085, 0.07), K(-0.9, -0.14, 0.08, 0.12, 0.1), K(-0.45, -0.14, 0.15, 0.13, 0.13, 2.4), K(0.0, -0.15, 0.25, 0.16, 0.17, 2.4), K(0.35, -0.15, 0.24, 0.155, 0.16, 2.4), K(0.6, -0.12, 0.17, 0.12, 0.12, 2.4), K(0.76, -0.085, 0.15, 0.1, 0.1, 2.5)], seg: 52, nv: 24, color: col, bone, kind: KIND.scales, amt: 1.7, rough: 0.35 });
  // head: broad flat snout
  b.loft({ keys: [K(0.68, -0.08, 0.14, 0.095, 0.08, 2.6), K(0.8, -0.055, 0.155, 0.082, 0.07, 2.8), K(0.92, -0.05, 0.135, 0.066, 0.05, 2.8), K(1.05, -0.055, 0.105, 0.045, 0.035, 2.8), K(1.2, -0.06, 0.096, 0.036, 0.028, 2.8), K(1.32, -0.055, 0.095, 0.042, 0.028, 2.6), K(1.4, -0.06, 0.07, 0.034, 0.024, 2.3), K(1.43, -0.065, 0.02, 0.012)], seg: 34, nv: 26, color: col, bone: 1, kind: KIND.scales, amt: 1.0, rough: 0.33 });
  b.loft({ keys: [K(0.72, -0.13, 0.13, 0.05), K(0.95, -0.115, 0.115, 0.035), K(1.2, -0.098, 0.086, 0.022), K(1.37, -0.09, 0.066, 0.018), K(1.41, -0.09, 0.01, 0.006)], seg: 18, nv: 16, color: (t, a, q, s) => mix(pale, hide, smooth(-0.2, 0.5, s)), bone: GATOR.jaw, kind: KIND.scales, amt: 0.9, rough: 0.4 });
  b.mirror(m => {
    m.loft({ keys: [{ p: [0.075, 0.0, 0.81], w: 0.022, h: 0.012 }, { p: [0.08, 0.018, 0.845], w: 0.036, h: 0.032 }, { p: [0.08, 0.022, 0.885], w: 0.035, h: 0.033 }, { p: [0.076, 0.002, 0.93], w: 0.02, h: 0.018 }], seg: 14, nv: 14, color: mix(hide, dark, 0.3), bone: 1, kind: KIND.scales, amt: 0.45, rough: 0.36 });
    m.ball({ p: [0.099, 0.03, 0.876], r: [0.018, 0.0195, 0.0225], color: hex('#c9a02a'), bone: 1, rough: 0.05, kind: KIND.glow, amt: 0.55, seg: 10, nv: 14 });
    m.ball({ p: [0.1135, 0.0305, 0.8805], r: [0.005, 0.016, 0.0036], color: PUPIL, bone: 1, rough: 0.05 });
    m.ball({ p: [0.024, -0.016, 1.365], r: [0.019, 0.016, 0.022], color: dark, bone: 1, rough: 0.3 });
    for (let i = 0; i < 9; i++) m.loft({ keys: [{ p: [0.108 - Math.abs(i - 5) * 0.001 - i * 0.003, -0.07, 0.99 + i * 0.045], w: 0.006 }, { p: [0.11 - i * 0.003, -0.1, 0.99 + i * 0.045], w: 0.0008 }], seg: 3, nv: 5, color: hex('#7d7658'), bone: 1, rough: 0.35 });
    m.loft({ keys: [{ p: [0.2, -0.2, 0.42], w: 0.05 }, { p: [0.32, -0.27, 0.38], w: 0.04 }, { p: [0.38, -0.34, 0.45], w: 0.03 }, { p: [0.42, -0.36, 0.53], w: 0.04, h: 0.012 }], seg: 10, nv: 9, ref: [0, 0, 1], color: hide, bone: 0, kind: KIND.scales, amt: 1.4 });
    m.loft({ keys: [{ p: [0.18, -0.2, -0.3], w: 0.06 }, { p: [0.33, -0.27, -0.34], w: 0.045 }, { p: [0.4, -0.35, -0.26], w: 0.032 }, { p: [0.45, -0.37, -0.17], w: 0.045, h: 0.012 }], seg: 10, nv: 9, ref: [0, 0, 1], color: hide, bone: 0, kind: KIND.scales, amt: 1.4 });
  });
  // osteoderm rows down the back, merging to one crest on the tail
  const topY = z => z > 0.35 ? lerp(0.0, 0.02, (z - 0.35) / 0.35) : z > 0 ? 0.008 : z > -0.9 ? lerp(-0.02, 0.008, (z + 0.9) / 0.9) : lerp(-0.1, -0.02, (z + 1.85) / 0.95);
  for (let i = 0; i < 25; i++) for (const s of [-1.5, -0.5, 0.5, 1.5]) {
    const z = 0.58 - i * 0.095, sp = Math.abs(s) > 1 ? smooth(-0.9, -0.2, z) : 1; if (sp < 0.2) continue;
    const x = s * 0.062 * smooth(-1.6, -0.3, z), hh = (0.032 + 0.018 * smooth(-0.3, -0.9, z)) * (Math.abs(s) > 1 ? 0.8 : 1) * smooth(-1.85, -1.5, z) + 0.004;
    b.loft({ keys: [{ p: [x, topY(z) - 0.012 - Math.abs(x) * 0.12, z + 0.04], w: 0.004, h: 0.004 }, { p: [x, topY(z) - 0.012 - Math.abs(x) * 0.12, z], w: 0.017, h: hh, n: 1.3 }, { p: [x, topY(z) - 0.012 - Math.abs(x) * 0.12, z - 0.036], w: 0.005, h: hh * 0.55, n: 1.3 }], seg: 4, nv: 8, color: mix(dark, hide, 0.4), bone, rough: 0.45, kind: KIND.skin });
  }
  return { geometry: b.geometry(), bones: [{ p: [0, -0.1, 0.1] }, { parent: 0, p: [0, -0.1, 0.6] }, { parent: 0, p: [0, -0.13, -0.35] }, { parent: 2, p: [0, -0.13, -0.85] }, { parent: 3, p: [0, -0.13, -1.3] }, { parent: 1, p: [0, -0.1, 0.76] }] };
}

// Crab: carapace, stalk eyes, 2 claws, 8 walking legs. Walks along X. Bones: 0 body, 1-2 clawL, 3-4 clawR, then per leg [hip, knee].
export const CRAB_LEG = i => 5 + i * 2; // i 0..3 on +X front to back, 4..7 mirrored
export function crab(pal) {
  const b = new Builder(), H = 0.045;
  const col = (t, a, q, s) => { const n = fbm(q[0] * 60, q[2] * 60 + 7, 3); return s < -0.25 ? pal.belly : mix(mix(pal.shell, pal.edge, smooth(0.024, 0.044, Math.hypot(q[0] * 0.9, q[2] * 1.2))), pal.mark, smooth(0.5, 0.68, n) * 0.75); };
  b.loft({ keys: [[-0.036, 0.018, 0.006], [-0.03, 0.026, 0.013], [-0.012, 0.038, 0.02], [0.008, 0.045, 0.021], [0.022, 0.044, 0.017], [0.031, 0.036, 0.011], [0.035, 0.028, 0.004]].map(([z, w, h]) => ({ p: [0, H, z], w, h, d: h * 0.75, n: 2.5 })), seg: 22, nv: 30, color: col, bone: 0, kind: KIND.shell, rough: 0.5,
    shape: (p, t, a, s) => s > 0.1 ? [p[0], p[1] - 0.0028 * Math.exp(-Math.pow((Math.abs(p[0]) - 0.017) / 0.004, 2)) * Math.exp(-Math.pow((p[2] - 0.002) / 0.014, 2)) - 0.002 * Math.exp(-Math.pow((p[2] + 0.008 - p[0] * p[0] * 9) / 0.003, 2)), p[2]] : p });
  b.mirror(m => {
    m.loft({ keys: [{ p: [0.018, H + 0.003, 0.031], w: 0.0032 }, { p: [0.0205, H + 0.013, 0.036], w: 0.0024 }, { p: [0.021, H + 0.02, 0.037], w: 0.0028 }], seg: 6, nv: 7, color: pal.leg, bone: 0, rough: 0.4 });
    m.ball({ p: [0.021, H + 0.0245, 0.0372], r: [0.0046, 0.0066, 0.0046], color: [0.012, 0.01, 0.012], bone: 0, rough: 0.06 });
    // claw: arm, palm, two fingers with a real gap
    m.loft({ keys: [{ p: [0.032, H - 0.006, 0.022], w: 0.0075 }, { p: [0.05, H - 0.004, 0.034], w: 0.0085 }, { p: [0.057, H - 0.003, 0.047], w: 0.0075 }], seg: 9, nv: 10, color: pal.leg, bone: 1, kind: KIND.shell, rough: 0.36 });
    m.loft({ keys: [{ p: [0.057, H - 0.003, 0.045], w: 0.006 }, { p: [0.054, H - 0.004, 0.055], w: 0.0085, h: 0.0125 }, { p: [0.044, H - 0.006, 0.066], w: 0.0095, h: 0.0145 }, { p: [0.034, H - 0.004, 0.073], w: 0.0062, h: 0.0085 }], seg: 12, nv: 12, ref: [0, 0, 1], color: (t, a, q, s) => mix(pal.claw, pal.belly, smooth(0.1, -0.7, s) * 0.6), bone: 2, kind: KIND.shell, rough: 0.45 });
    m.loft({ keys: [{ p: [0.037, H + 0.003, 0.072], w: 0.0048 }, { p: [0.025, H + 0.007, 0.0775], w: 0.0038 }, { p: [0.0145, H + 0.0015, 0.079], w: 0.0008 }], seg: 9, nv: 8, ref: [0, 0, 1], color: t => mix(pal.claw, pal.tip, smooth(0.35, 0.8, t)), bone: 2, rough: 0.3 });
    m.loft({ keys: [{ p: [0.037, H - 0.0105, 0.072], w: 0.0044 }, { p: [0.025, H - 0.0105, 0.077], w: 0.0034 }, { p: [0.0155, H - 0.0035, 0.079], w: 0.0008 }], seg: 9, nv: 8, ref: [0, 0, 1], color: t => mix(pal.claw, pal.tip, smooth(0.35, 0.8, t)), bone: 2, rough: 0.3 });
    for (let i = 0; i < 4; i++) {
      const z = 0.016 - i * 0.0135, an = 0.5 - i * 0.38, L = [0.058, 0.066, 0.064, 0.05][i], c = Math.cos(an), s = Math.sin(an), hip = [0.036 - i * 0.002, H - 0.007, z], knee = [hip[0] + c * L * 0.62, H + 0.016, z + s * L * 0.62], foot = [hip[0] + c * L * 1.28, 0.001, z + s * L * 1.28], ank = [lerp(knee[0], foot[0], 0.52), H * 0.62, lerp(knee[2], foot[2], 0.52)], B0 = CRAB_LEG(i), lc = t => mix(pal.leg, pal.mark, 0.5 * (Math.sin(t * 14 + i) > 0.45 ? 1 : 0));
      m.loft({ keys: [{ p: hip, w: 0.0048 }, { p: [lerp(hip[0], knee[0], 0.5), H + 0.007, lerp(hip[2], knee[2], 0.5)], w: 0.0044, h: 0.0066 }, { p: knee, w: 0.0036 }], seg: 7, nv: 8, ref: [-s, 0, c], color: lc, bone: B0, kind: KIND.shell, rough: 0.38 });
      m.loft({ keys: [{ p: knee, w: 0.0037 }, { p: ank, w: 0.0033, h: 0.0036 }, { p: [lerp(ank[0], foot[0], 0.3), lerp(ank[1], foot[1], 0.35), lerp(ank[2], foot[2], 0.3)], w: 0.0021 }, { p: foot, w: 0.0005 }], seg: 10, nv: 7, ref: [-s, 0, c], color: t => mix(lc(t), pal.tip, smooth(0.65, 0.95, t)), bone: B0 + 1, kind: KIND.shell, rough: 0.38 });
    }
  }, { 1: 3, 2: 4, 5: 13, 6: 14, 7: 15, 8: 16, 9: 17, 10: 18, 11: 19, 12: 20 });
  const bones = [{ p: [0, H, 0] }];
  for (const f of [1, -1]) bones.push({ parent: 0, p: [f * 0.032, H - 0.006, 0.022] }, { parent: f > 0 ? 1 : 3, p: [f * 0.057, H - 0.003, 0.046] });
  for (const f of [1, -1]) for (let i = 0; i < 4; i++) {
    const z = 0.016 - i * 0.0135, an = 0.5 - i * 0.38, L = [0.058, 0.066, 0.064, 0.05][i], hx = 0.036 - i * 0.002;
    bones.push({ parent: 0, p: [f * hx, H - 0.007, z] }); bones.push({ parent: bones.length - 1, p: [f * (hx + Math.cos(an) * L * 0.62), H + 0.016, z + Math.sin(an) * L * 0.62] });
  }
  return { geometry: b.geometry(), bones };
}
export const CRABS = {
  ghost: { shell: hex('#c9b48c'), edge: hex('#dfd0ae'), mark: hex('#8b7350'), belly: hex('#efe6d2'), leg: hex('#d8c59d'), claw: hex('#efe3c8'), tip: hex('#f3ead6') },
  mangrove: { shell: hex('#4a2f3a'), edge: hex('#6b3f33'), mark: hex('#1f1a22'), belly: hex('#c49a72'), leg: hex('#7d3b26'), claw: hex('#c4532a'), tip: hex('#e6cfae') },
  lava: { shell: hex('#b5311a'), edge: hex('#d8571f'), mark: hex('#efb04a'), belly: hex('#dfa27a'), leg: hex('#c23a1c'), claw: hex('#c93f22'), tip: hex('#f2d9b8') },
  shore: { shell: hex('#4d5638'), edge: hex('#6d6a3f'), mark: hex('#22281b'), belly: hex('#c9b07a'), leg: hex('#6a6a42'), claw: hex('#8a7a45'), tip: hex('#d5b98a') },
};

// Butterfly / moth: body plus fore and hind wings. bones: 0 body, 1 wing +X, 2 wing -X
export function butterfly(pal, moth = false) {
  const b = new Builder();
  b.loft({ keys: [K(-0.016, 0, 0.0006, 0.0006), K(-0.009, 0, moth ? 0.0028 : 0.0014, 0.0016), K(-0.001, 0, 0.0013, 0.0013), K(0.004, 0.0003, moth ? 0.0032 : 0.002, 0.0022), K(0.008, 0, 0.0011, 0.0011), K(0.0105, 0, 0.0014, 0.0014), K(0.012, 0, 0.0004, 0.0004)], seg: 14, nv: 8, color: pal.body, kind: KIND.fur, amt: 0.1, rough: 0.9 });
  b.mirror(m => {
    if (!moth) m.loft({ keys: [{ p: [0.0006, 0.0006, 0.0115], w: 0.00016 }, { p: [0.004, 0.002, 0.02], w: 0.00016 }, { p: [0.005, 0.0022, 0.0225], w: 0.0005 }], seg: 5, nv: 4, color: pal.body });
    // polar sheets from the shoulder; r(a) is the wing outline
    const sheet = (r, a0, a1, y, cx, cz, hind) => {
      const nA = 22, nR = 12, P = [], C = [], U = [], M = [], S = [], I = [];
      for (let i = 0; i <= nA; i++) for (let j = 0; j <= nR; j++) {
        const u = i / nA, v = j / nR, a = lerp(a0, a1, u), R = r(u) * v, vein = Math.abs(((u * (hind ? 5 : 7)) % 1) - 0.5) * 2;
        P.push([cx + Math.cos(a) * R, y + 0.0009 * Math.sin(v * 3) + 0.0003 * vein, cz + Math.sin(a) * R]);
        C.push(pal.wing(u, v, vein, hind)); U.push([v, u]); M.push([0.8, 0, 1]); S.push(1);
        if (i < nA && j < nR) { const q = i * (nR + 1) + j; I.push(q, q + nR + 1, q + 1, q + 1, q + nR + 1, q + nR + 2); }
      }
      m._part(P, C, U, M, S, I);
    };
    const k = moth ? 0.72 : 1;
    sheet(u => k * (0.031 + 0.014 * Math.pow(u, 2.2)) * Math.pow(Math.sin(Math.PI * clamp(0.13 + u * 0.8)), 0.35), -0.38, 1.02, 0.0006, 0.001, 0.004, false);
    sheet(u => k * (0.029 + 0.0025 * Math.sin(u * 16)) * Math.pow(Math.sin(Math.PI * clamp(0.1 + u * 0.82)), 0.4), -1.62, -0.12, 0, 0.001, 0.001, true);
  }, { 1: 2 });
  return { geometry: b.geometry(), bones: [{ p: [0, 0, 0] }, { parent: 0, p: [0.0012, 0.0008, 0] }, { parent: 0, p: [-0.0012, 0.0008, 0] }] };
}
const monarchLike = (base, hot, dark) => (u, v, vein, hind) => {
  const edge = smooth(0.74, 0.84, v + (hind ? 0 : 0.18 * smooth(0.7, 1, u))), line = smooth(0.86, 0.99, vein) * smooth(0.15, 0.3, v), dot = v > 0.88 && v < 0.97 && Math.abs(((u * 12) % 1) - 0.5) < 0.25 ? 1 : 0;
  return mix(mix(mix(hot, base, v), dark, Math.max(edge, line * 0.9)), hex('#f4ead2'), dot);
};
export const BUTTERFLIES = {
  sulphur: { body: hex('#6d6440'), wing: (u, v, vein, hind) => mix(mix(hex('#f0c63a'), hex('#f7e27a'), v), hex('#4b3a1c'), Math.max(smooth(0.9, 0.97, v) * (hind ? 0.3 : 1), !hind && Math.hypot(v - 0.55, (u - 0.62) * 2) < 0.09 ? 0.9 : 0)) },
  morpho: { body: hex('#1a1c26'), wing: (u, v, vein) => mix(mix(hex('#0b56c9'), hex('#38b2f0'), smooth(0.1, 0.7, v)), hex('#0a0c14'), Math.max(smooth(0.78, 0.9, v), smooth(0.9, 1, vein) * 0.5)) },
  zebra: { body: hex('#15140f'), wing: monarchLike(hex('#e2701f'), hex('#f0a03a'), hex('#120f0d')) },
  moth: { body: hex('#b8a789'), wing: (u, v, vein, hind) => mix(mix(hex('#cbbb9c'), hex('#8d7a5b'), 0.5 + 0.5 * Math.sin(v * 17 + u * 2)), hex('#3a2c1f'), Math.hypot(v - 0.6, (u - 0.5) * 1.6) < 0.1 ? 0.9 : smooth(0.93, 1, v) * 0.5) },
};

// Dragonfly. bones: 0 body, 1 wings +X, 2 wings -X
export function dragonfly() {
  const b = new Builder(), teal = hex('#1f7f7a');
  b.loft({ keys: [K(-0.05, 0, 0.0009, 0.0009), K(-0.046, 0, 0.0018, 0.0014), K(-0.02, 0.001, 0.0011, 0.0011), K(-0.004, 0.001, 0.0018, 0.002), K(0.004, 0.001, 0.0038, 0.0044), K(0.012, 0, 0.003, 0.0034), K(0.016, 0, 0.001, 0.001)], seg: 26, nv: 8, color: (t) => mix(teal, hex('#0f1a1c'), Math.sin(t * 60) > 0.6 ? 0.8 : 0), rough: 0.25 });
  b.mirror(m => {
    m.ball({ p: [0.0028, 0.001, 0.018], r: [0.0034, 0.0036, 0.0034], color: hex('#4a2a18'), rough: 0.08 });
    for (const z of [0.008, 0.001]) m.blade({ from: [0.002, 0.004, z], to: [0.042, 0.004, z + (z > 0.005 ? 0.006 : -0.004)], wide: [0, 0, 1], w: t => 0.0035 + 0.0022 * Math.sin(t * 2.7), seg: 6, nw: 2, color: t => t > 0.8 && t < 0.93 ? hex('#2a2018') : hex('#56655f'), bone: 1, rough: 0.12 });
  }, { 1: 2 });
  return { geometry: b.geometry(), bones: [{ p: [0, 0, 0] }, { parent: 0, p: [0.002, 0.004, 0.004] }, { parent: 0, p: [-0.002, 0.004, 0.004] }] };
}

// Shoal fish: small silver body, one draw for a hundred. bones: 0 front, 1 mid, 2 tail
export function minnow({ back = hex('#2f5a66'), side = hex('#c4d2d6'), stripe = null } = {}) {
  const b = new Builder(), bone = chain(2, -1, [[0.2, 0], [-0.02, 1], [-0.26, 2]], 0.12);
  b.loft({ keys: [K(-0.36, 0, 0.012, 0.022), K(-0.26, 0, 0.026, 0.045), K(-0.05, 0, 0.055, 0.1, 0.105), K(0.18, 0, 0.066, 0.115, 0.12), K(0.36, 0, 0.055, 0.085, 0.085), K(0.47, -0.005, 0.026, 0.035, 0.035), K(0.5, -0.008, 0.006, 0.008)], seg: 12, nv: 10, color: (t, a, q, s) => { const c = mix(mix([0.85, 0.86, 0.84], side, smooth(-0.7, -0.2, s)), back, smooth(0.35, 0.65, s)); return stripe && Math.abs(s - 0.25) < 0.22 ? stripe : c; }, bone, rough: 0.22 });
  b.mirror(m => m.ball({ p: [0.044, 0.02, 0.36], r: [0.012, 0.024, 0.024], color: PUPIL, bone: 0, rough: 0.1, seg: 3, nv: 6 }));
  for (const s of [1, -1]) b.blade({ from: [0, 0, -0.33], to: [0, 0.14 * s, -0.52], wide: [0, -0.5 * s, -0.7], w: t => 0.035 * (1 - t * 0.7), seg: 3, nw: 2, color: scale(back, 1.3), bone: 2, kind: 0 });
  b.blade({ from: [0, 0.09, 0.12], to: [0, 0.17, -0.02], wide: [0, 0, 1], w: t => 0.07 * (1 - t * 0.6), seg: 2, nw: 2, color: back, bone: 1, kind: 0 });
  return { geometry: b.geometry(), bones: [{ p: [0, 0, 0.2] }, { parent: 0, p: [0, 0, -0.02] }, { parent: 1, p: [0, 0, -0.26] }] };
}
