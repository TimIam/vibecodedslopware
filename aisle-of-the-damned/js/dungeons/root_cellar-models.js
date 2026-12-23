// The Root Cellar's props, made in code with root_cellar-kit.js. Every model is a list of variants: fn(b) builds one, facing
// +z (into the room), its back at -z, standing on y = 0. js/dungeons/root_cellar.js has their footprints.
import { JAR, FLAME, WET } from './root_cellar-kit.js';

const OAK = { c: '#4e3322', c2: '#8a6040', s: 'planks', g: 0.8 }, DARKOAK = { c: '#33211a', c2: '#5e4130', s: 'timber', g: 0.85 }, IRON = { c: '#38343a', c2: '#5c565c', s: 'iron', g: 0.55 }, BRASS = { c: '#b08030', c2: '#e0b050', s: 'brass', g: 0.35 };
const WAX = { c: '#cdb888', c2: '#fff0c4', s: 'wax', g: 0.5, e: 0.25 }, GLASS = { c: '#1d3a24', c2: '#3f6a3a', g: 0.12 }, ROPE = { c: '#7d6238', c2: '#a8884e', s: 'cloth' };
export const ROOT = { c: '#6a4c2e', c2: '#a88254', s: 'bark', g: 0.9 }, ROOTPALE = { c: '#8a6c48', c2: '#d8b888', s: 'bark', g: 0.8 }, ROOTROT = { c: '#4e3a26', c2: '#8a6844', s: 'bark', g: 0.8, e: -1 };
export const EARTH = { c: '#3a261a', c2: '#6e4c34', s: 'gnd_soil', g: 1 };
const BRICK = { c: '#4c2a20', c2: '#7c4932', s: 'stone_smooth', g: 0.95 }, STONE = { c: '#4e443c', c2: '#8a7a68', s: 'stone_block', g: 0.9 }, SPUD = [{ c: '#6a4626', c2: '#b98a52', s: 'gnd_sand', g: 0.75 }, { c: '#5e3c24', c2: '#a87446', s: 'gnd_sand', g: 0.75 }, { c: '#7a4a38', c2: '#c0805c', s: 'gnd_sand', g: 0.7 }, { c: '#7a5e30', c2: '#d0a866', s: 'gnd_sand', g: 0.7 }];
const LIQ = ['#8fbe16', '#d0a020', '#e0822a', '#7fae22', '#c4384a', '#b0c028', '#d86a20', '#9a2a5a'];

const pick = (b, a) => a[Math.floor(b.r() * a.length) % a.length], rr = (b, a, c) => a + b.r() * (c - a);
/** A jar with something in it. h: height, R: radius, glow. */
export function jar(b, R, h, liq, glow = 0.9, { seg = 9, lid = true, rep = 1 } = {}) {
  b.lathe([[R * 0.86, 0], [R, h * 0.05], [R, h * 0.72], [R * 0.93, h * 0.8], [R * 0.72, h * 0.87], [R * 0.72, h * 0.93]], seg, { c: liq, s: JAR, e: glow, g: 0.08 }, { uv1: true, rep });
  if (lid) { b.lathe([[R * 0.8, h * 0.9], [R * 0.82, h], [R * 0.76, h * 1.02], [0.001, h * 1.03]], seg, pick(b, [IRON, BRASS, { c: '#7a2e22', c2: '#a84432', s: 'cloth', g: 0.9 }])); }
}
export function flame(b, h = 0.13) { b.lathe([[0.001, 0], [h * 0.2, h * 0.16], [h * 0.24, h * 0.3], [h * 0.14, h * 0.62], [0.001, h]], 6, { c: '#ffffff', s: FLAME, e: 1 }, { uv1: true }); }
export function candle(b, h = 0.2, R = 0.035, lit = true) {
  b.lathe([[R * 1.25, 0], [R * 1.05, 0.02], [R, h * 0.6], [R * 1.12, h * 0.92], [R * 0.7, h], [0.001, h * 0.97]], 7, WAX); for (let k = 0; k < 2; k++) { const a = rr(b, 0, 6.28), q = h * rr(b, 0.3, 0.7); b.tube([[Math.cos(a) * R * 1.05, h * 0.95, Math.sin(a) * R * 1.05, 0.008], [Math.cos(a) * R * 1.15, h - q * 0.6, Math.sin(a) * R * 1.15, 0.009], [Math.cos(a) * R * 1.15, h - q, Math.sin(a) * R * 1.15, 0.012]], 4, WAX); }
  if (lit) b.at(0, h, 0, null, 1, () => flame(b, 0.15));
}
/** A candle stuck in a bottle, wax run down its neck. */
export function bottle(b, h = 0.3) { b.lathe([[0.062, 0], [0.07, 0.015], [0.07, h * 0.55], [0.03, h * 0.74], [0.026, h * 0.98], [0.034, h]], 8, GLASS); b.lathe([[0.034, h * 0.72], [0.045, h * 0.8], [0.036, h * 1.02]], 7, WAX); b.at(0, h * 0.98, 0, null, 1, () => candle(b, rr(b, 0.09, 0.18), 0.024)); }
export function potato(b, s = 1, eyes = 1, seg = 8) {
  b.at(0, 0, 0, [rr(b, -0.5, 0.5), rr(b, 0, 6), rr(b, -0.5, 0.5)], s, () => b.lump(0.17, 0.125, 0.12, seg, pick(b, SPUD), { n: 0.1 }));
  for (let k = 0; k < eyes; k++) { const a = rr(b, -0.95, 0.95), e = rr(b, 0.15, 0.95), nx = Math.sin(a) * Math.cos(e), ny = Math.sin(e), nz = Math.cos(a) * Math.cos(e), q = 0.118 * s; b.eye(nx * q, ny * q, nz * q, nx, ny, nz, rr(b, 0.032, 0.05) * s); }
}
function onion(b, R, c = pick(b, [{ c: '#8a4a1e', c2: '#d8924a', g: 0.35, s: 'skin' }, { c: '#7a2440', c2: '#b85a78', g: 0.35, s: 'skin' }, { c: '#b8a888', c2: '#f0e6cc', g: 0.45, s: 'skin' }])) { b.lathe([[0.001, -R * 0.95], [R * 0.6, -R * 0.75], [R, -R * 0.05], [R * 0.72, R * 0.6], [R * 0.2, R * 0.98], [R * 0.1, R * 1.5]], 8, c); }
// Smoked meat: brown rose, a pale cap of fat down one side, the bone out at the top, in a net of string. A leg, a shoulder or a flitch of bacon.
export function ham(b, s = 1) {
  const k = b.r(), FAT = { c: '#c8a070', c2: '#ecd2a2', s: 'wax', g: 0.45 }, MEAT = { c: '#5a2c20', c2: '#8a4a36', s: 'skin', g: 0.55 };
  b.at(0, 0, 0, null, s, () => {
    b.tube([[0, 0.32, 0, 0.012], [0, 0.02, 0, 0.012]], 4, ROPE);
    if (k > 0.75) { b.at(0, -0.62, 0, [0, 0, 0.04], 1, () => { b.box(0.3, 0.6, 0.07, MEAT, { b: 0.03, warp: 0.03 }); b.at(0.165, 0.01, 0, null, 1, () => b.box(0.05, 0.58, 0.075, FAT, { b: 0.02 })); for (const x of [-0.08, 0.05]) b.at(x, 0.02, 0, null, 1, () => b.box(0.035, 0.56, 0.078, FAT, { b: 0.01, warp: 0.02 })); }); return; }
    const w = k < 0.4 ? 1 : 1.25, pr = [[0.05, 0.02], [0.055, -0.06], [0.085, -0.16], [0.13, -0.27], [0.155, -0.38], [0.14, -0.49], [0.085, -0.57], [0.012, -0.6]];
    b.lump(0.035, 0.03, 0.035, 6, { c: '#d8c49c', c2: '#f4e8cc', s: 'wax', g: 0.5 }, { n: 0.1 }); b.tube([[0.02, 0.05, 0, 0.026], [0, -0.05, 0, 0.022]], 6, { c: '#d8c49c', c2: '#f4e8cc', s: 'wax', g: 0.5 });
    b.tube(pr.map(([R, y]) => [0, y, 0, R * w]), 12, MEAT, { knob: 0.03 }); b.at(0.028, -0.012, -0.012, null, 1, () => b.tube(pr.slice(2).map(([R, y]) => [0.012, y, 0, R * w * 0.95]), 12, FAT, { knob: 0.03 }));
    for (const q of [-1, 1]) for (let m = 0; m < 2; m++) { const p = []; for (let i = 0; i <= 14; i++) { const t = i / 14, y = -0.08 - t * 0.48, j = pr.findIndex(e => e[1] <= y), [R0, y0] = pr[j - 1], [R1, y1] = pr[j], R = (R0 + (R1 - R0) * (y - y0) / (y1 - y0)) * w + 0.022, a = q * (t * 5 + 0.4) + m * 3.14; p.push([Math.cos(a) * R + 0.01, y, Math.sin(a) * R, 0.006]); } b.tube(p, 3, ROPE); }
  });
}
export function braid(b, n = 6) { b.tube([[0, 0.3, 0, 0.014], [0, -n * 0.11, 0, 0.016]], 4, ROPE); const c = b.r() < 0.5 ? undefined : { c: '#b8a888', c2: '#f4ead2', g: 0.45, s: 'skin' }; for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const a = i * 1.9 + k * 3.14; b.at(Math.cos(a) * 0.075, -i * 0.115, Math.sin(a) * 0.075, [0.4 * Math.sin(a), 0, -0.5 * Math.cos(a)], 1, () => onion(b, rr(b, 0.055, 0.085), c)); } }
export function sausages(b) { const pts = [], n = 13; for (let i = 0; i < n; i++) { const t = i / (n - 1), a = (t - 0.5) * 2; pts.push([a * 0.26, 0.02 - (1 - a * a) * 0.5, Math.sin(t * 9) * 0.02, i % 3 === 0 ? 0.014 : 0.045]); } b.tube(pts, 6, { c: '#6e2a1c', c2: '#b0563a', g: 0.35, s: 'skin' }); }
export function herbs(b) { b.tube([[0, 0.3, 0, 0.01], [0, 0, 0, 0.02]], 4, ROPE); for (let k = 0; k < 9; k++) { const a = k * 0.7, q = rr(b, 0.06, 0.15); b.blade([[0, 0, 0, 0.015], [Math.cos(a) * q * 0.6, -0.16, Math.sin(a) * q * 0.6, 0.045], [Math.cos(a) * q, -0.36, Math.sin(a) * q, 0.008]], { c: '#4e5a28', c2: '#8a8a48', s: 'leaf' }); } }
/** Whatever hangs from a beam. */
export function hung(b) { b.hang = b.top(0.3); const k = b.r(); if (k < 0.32) ham(b, rr(b, 0.85, 1.15)); else if (k < 0.62) braid(b, b.r() < 0.5 ? 5 : 7); else if (k < 0.8) sausages(b); else herbs(b); b.hang = null; }

function cask(b, R, h, P = OAK, hoops = 4) {                          // upright, on y = 0
  const pr = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pr.push([R * (0.84 + 0.16 * Math.sin(t * 3.1416)), t * h]); } b.lathe(pr, 16, { ...P, sw: true });
  for (let k = 0; k < hoops; k++) { const t = [0.06, 0.27, 0.73, 0.94, 0.5][k], q = R * (0.84 + 0.16 * Math.sin(t * 3.1416)) + 0.012, w = h * 0.032; b.lathe([[q - 0.02, t * h - w], [q + 0.012, t * h - w * 0.8], [q + 0.012, t * h + w * 0.8], [q - 0.02, t * h + w]], 16, IRON); }
}
function disc(b, R, y, P, seg = 14) { b.lathe([[R, y], [0.001, y + 0.001]], seg, P); }
const BRINE = { c: '#7ea80e', c2: '#d8e040', s: WET, g: 0.3, e: 0.9 }, PICKLE = { c: '#33480e', c2: '#7c9a2a', s: 'scales', g: 0.3 };
export function pickle(b, L = 0.32, R = 0.075) { const p = []; for (let i = 0; i <= 6; i++) { const t = i / 6; p.push([(t - 0.5) * L, Math.sin(t * 3.14) * L * 0.12, 0, R * Math.pow(Math.sin(0.12 + t * 2.9), 0.5)]); } b.tube(p, 7, PICKLE, { knob: 0.1 }); }

// ------------------------------------------------------------------ vegetables, for a king
const carrot = (b, L, R) => { b.tube([[0, 0, 0, R * 0.7], [0, L * 0.08, 0, R], [0.01, L * 0.4, 0, R * 0.78], [0.03, L * 0.75, 0, R * 0.42], [0.06, L, 0, 0.012]], 9, { c: '#e05a12', c2: '#ff9a34', s: 'skin', g: 0.5, e: 0.16 }, { knob: 0.05 }); };
const parsnip = (b, L, R) => b.tube([[0, 0, 0, R * 0.7], [0, L * 0.08, 0, R], [0.02, L * 0.4, 0, R * 0.7], [-0.02, L * 0.75, 0, R * 0.34], [0.05, L, 0, 0.012]], 9, { c: '#c8ae74', c2: '#fbeec0', s: 'skin', g: 0.6, e: 0.12 }, { knob: 0.06 });
const leek = (b, L, R) => { b.tube([[0, 0, 0, R * 1.1], [0, L * 0.1, 0, R], [0, L * 0.5, 0, R * 0.95], [0, L * 0.62, 0, R * 1.15]], 9, { c: '#f2f0d4', c2: '#b0dc70', s: 'cloth', g: 0.4, e: 0.1 }); for (let k = 0; k < 7; k++) { const a = k * 0.9, w = R * 0.55; b.blade([[Math.cos(a) * R * 0.4, L * 0.55, Math.sin(a) * R * 0.4, w], [Math.cos(a) * R * 1.4, L * 0.78, Math.sin(a) * R * 1.4, w * 1.2], [Math.cos(a) * R * 2.8, L * rr(b, 0.92, 1.05), Math.sin(a) * R * 2.8, 0.02]], { c: '#9cd85c', c2: '#4e9a46', s: 'leaf', g: 0.6, e: 0.18 }); } };
const pumpkin = (b, R, sq = 0.72) => { b.lathe([[0.001, 0.03 * R], [R * 0.6, 0], [R * 0.95, R * sq * 0.4], [R, R * sq * 0.95], [R * 0.8, R * sq * 1.55], [R * 0.4, R * sq * 1.85], [0.001, R * sq * 1.72]], 30, { c: '#8e3c10', c2: '#e88c2c', s: 'skin', g: 0.45 }, { rib: [10, 0.16] }); b.tube([[0, R * sq * 1.7, 0, R * 0.12], [0.03, R * sq * 2, 0, R * 0.08], [R * 0.16, R * sq * 2.25, 0.02, R * 0.07]], 6, { c: '#5a6a2e', c2: '#8a9a50', s: 'bark' }); };
const cabbage = (b, R) => { b.lump(R * 0.7, R * 0.66, R * 0.7, 10, { c: '#5c8a3a', c2: '#c0dc90', s: 'leaf', g: 0.6 }, { n: 0.08 }); for (let k = 0; k < 9; k++) { const a = k * 0.7 + (k > 4 ? 0.35 : 0), up = k > 4 ? 0.75 : 0.3, P = { c: '#3e6a34', c2: '#8ab860', s: 'leaf', g: 0.6 }; b.at(0, 0, 0, [0, a, 0], 1, () => b.sheet(4, 4, (i, j) => { const w = Math.sin((0.15 + j * 0.75) * 3.14) * R * 0.62, x = (i - 0.5) * 2 * w, q = R * (0.42 + j * 0.72); return [x, -R * 0.5 + Math.sin(j * 1.7) * R * up * 1.3 + Math.abs(i - 0.5) * R * 0.22 + Math.sin(i * 12 + j * 9) * 0.03 * R, q - Math.abs(i - 0.5) * R * 0.2, x, -j * R, j]; }, P, { flip: true })); } };
const turnip = (b, R) => { b.lathe([[0.001, -R * 1.5], [R * 0.08, -R * 1.2], [R * 0.3, -R * 0.85], [R * 0.85, -R * 0.45], [R, R * 0.05], [R * 0.75, R * 0.5], [R * 0.2, R * 0.68]], 12, { c: '#e8dcc0', c2: '#8a3a6a', s: 'skin', g: 0.4 }); for (let k = 0; k < 4; k++) { const a = k * 1.6; b.blade([[0, R * 0.6, 0, 0.02], [Math.cos(a) * R * 0.4, R * 1.3, Math.sin(a) * R * 0.4, R * 0.22], [Math.cos(a) * R * 0.9, R * 1.8, Math.sin(a) * R * 0.9, 0.02]], { c: '#4a7a34', c2: '#7cac4c', s: 'leaf' }); } };
const corn = (b, L, R) => { b.tube([[0, 0, 0, R * 0.6], [0, L * 0.15, 0, R], [0, L * 0.6, 0, R * 0.9], [0, L, 0, R * 0.2]], 10, { c: '#b8860e', c2: '#ffd850', s: 'scales', g: 0.35 }); for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.4; b.blade([[Math.cos(a) * R * 0.7, -0.02, Math.sin(a) * R * 0.7, R * 0.9], [Math.cos(a) * R * 1.3, L * 0.4, Math.sin(a) * R * 1.3, R * 0.8], [Math.cos(a) * R * 2.1, L * 0.75, Math.sin(a) * R * 2.1, 0.01]], { c: '#7a8a3a', c2: '#c0c070', s: 'leaf' }); } };

/** A root: from a to b with a sag, lumps and a taper. */
export function rootTo(b, a, c, R0, R1, P = ROOT, { n = 9, sag = 0, wig = 0.18, seg = 7, knob = 0.12 } = {}) { const pts = [], o = [rr(b, 0, 6), rr(b, 0, 6)]; for (let i = 0; i <= n; i++) { const t = i / n, w = wig * Math.sin(t * 3.14); pts.push([a[0] + (c[0] - a[0]) * t + Math.sin(t * 7 + o[0]) * w, a[1] + (c[1] - a[1]) * t - Math.sin(t * 3.14) * sag + Math.sin(t * 5 + o[1]) * w * 0.5, a[2] + (c[2] - a[2]) * t + Math.cos(t * 6 + o[1]) * w, R0 + (R1 - R0) * Math.pow(t, 0.8)]); } b.tube(pts, seg, P, { knob }); return pts; }

/** A tube through a few points, the bends rounded off. */
const bent = (b, p, seg, P, o) => { const q = [], n = p.length - 1; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const t = k / 3, a = p[Math.max(0, i - 1)], c = p[i], d = p[i + 1], e = p[Math.min(n, i + 2)]; q.push(c.map((v, m) => { const w = v + 0.5 * t * (d[m] - a[m] + t * (2 * a[m] - 5 * v + 4 * d[m] - e[m] + t * (3 * (v - d[m]) + e[m] - a[m]))); return m === 3 ? Math.max(0.01, w) : w; })); } q.push(p[n]); return b.tube(q, seg, P, o); };
function shelf(b, full = 1) {
  b.sink = 1.25; const W = 1.9, D = 0.42, H = 2.15;
  for (const k of [-1, 1]) b.at(k * (W / 2 - 0.04), 0, 0, [0, 0, k * -0.012], 1, () => b.box(0.08, H, D, DARKOAK, { b: 0.012 }));
  for (let i = 0; i < 6; i++) b.at(0, 0.12 + i * 0.35, -D / 2 + 0.02, [0, 0, rr(b, -0.012, 0.012)], 1, () => b.box(W - 0.06, 0.3, 0.025, { c: '#2c1c14', c2: '#4e3626', s: 'planks', g: 0.9 }, { b: 0.006 }));
  b.at(0, H, 0, null, 1, () => { b.box(W + 0.16, 0.07, D + 0.1, OAK); });
  for (let i = 0; i < 4; i++) {
    const y = 0.12 + i * 0.53, tilt = full < 1 && i === 2 ? 0.14 : rr(b, -0.01, 0.01);
    b.at(0, y, 0, [0, 0, tilt], 1, () => {
      b.box(W - 0.1, 0.045, D, OAK, { b: 0.01 }); b.at(0, -0.05, D / 2 - 0.01, null, 1, () => b.box(W - 0.1, 0.05, 0.02, DARKOAK, { b: 0.005 }));
      let x = -W / 2 + 0.2; while (x < W / 2 - 0.16) {
        const R = rr(b, 0.095, 0.145), h = rr(b, 0.25, 0.38); if (b.r() < full * 0.92) b.at(x + R * 0.3, 0.045, rr(b, -0.02, 0.07), null, 1, () => { const k = b.r(); if (k < 0.82) jar(b, R, h, pick(b, LIQ), rr(b, 0.55, 1.25), { seg: 8 }); else if (k < 0.92) b.at(0, 0.09, 0.03, null, 0.85, () => potato(b, 1, 2)); else bottle(b, 0.26); }); x += R * 2 + 0.05; }
    });
  }
  if (full < 1) for (let k = 0; k < 4; k++) rootTo(b, [rr(b, -0.9, 0.9), H + 0.25, -0.2], [rr(b, -1, 1), 0.02, 0.32], 0.06, 0.02, ROOT, { wig: 0.2, seg: 5 });
}
// The shelf after the root came through: leaning, a board gone, a third of the jars burst and running out over the floor.
function shelfruin(b) {
  b.sink = 1.25; const W = 1.9, D = 0.42, H = 2.15;
  b.at(0.1, 0, -0.02, [-0.1, 0, 0.3], 1, () => {
    for (const k of [-1, 1]) b.at(k * (W / 2 - 0.04), k > 0 ? 0.0 : 0, 0, [0, 0, k * -0.03], 1, () => b.box(0.08, k > 0 ? H * 0.98 : H, D, DARKOAK, { b: 0.012 }));
    for (let i = 0; i < 6; i++) if (i !== 3) b.at(0, 0.12 + i * 0.35, -D / 2 + 0.02, [0, 0, rr(b, -0.06, 0.06)], 1, () => b.box(W - 0.06, 0.28, 0.025, { c: '#2c1c14', c2: '#4e3626', s: 'planks', g: 0.9 }, { b: 0.006 }));
    b.at(0, H, 0, [0, 0, -0.05], 1, () => b.box(W + 0.16, 0.07, D + 0.1, OAK));
    for (const [y, t0, a, c] of [[0.14, 0, -0.95, 0.9], [0.67, 0.03, -0.95, 0.9], [1.2, -0.55, -0.95, -0.05], [1.2, 0.5, 0.2, 0.95], [1.73, -0.05, -0.95, 0.9]]) b.at((a + c) / 2, y - Math.abs(t0) * 0.28, 0, [0, 0, t0], 1, () => {
      const L = c - a; b.box(L - 0.02, 0.045, D, OAK, { b: 0.01, warp: 0.02 }); if (Math.abs(t0) > 0.2) return;
      for (let x = -L / 2 + 0.16; x < L / 2 - 0.12;) { const R = rr(b, 0.095, 0.145), h = rr(b, 0.25, 0.36), k = b.r(); b.at(x + R * 0.3, 0.045, rr(b, -0.02, 0.07), k < 0.45 ? null : [0, 0, k < 0.65 ? 0.3 : 0], 1, () => { if (k < 0.6) jar(b, R, h, pick(b, LIQ), rr(b, 0.5, 1.1), { seg: 8 }); else if (k < 0.8) b.lathe([[R * 0.86, 0], [R, h * 0.08], [R * 0.98, h * rr(b, 0.2, 0.4)]], 7, GLASS); }); x += R * 2 + 0.05; }
    });
  });
  b.lathe([[0.62, 0.012], [0.4, 0.024], [0.001, 0.03]], 14, { ...BRINE, e: 0.5 }, { rib: [5, 0.25] }); b.at(0.3, 0, 0.55, null, 1, () => b.lathe([[0.55, 0.012], [0.3, 0.024], [0.001, 0.028]], 13, { ...BRINE, e: 0.5 }, { rib: [4, 0.3] }));
  for (const [x, y, z, a] of [[-0.35, 0.1, 0.62, 1.4], [0.75, 0.1, 0.5, -1.5]]) b.at(x, y, z, [0.2, rr(b, 0, 3), a], 1, () => jar(b, 0.11, 0.3, pick(b, LIQ), 0.7, { seg: 8, lid: b.r() < 0.5 })); for (let k = 0; k < 3; k++) b.at(rr(b, -0.3, 0.7), 0.05, rr(b, 0.4, 0.95), [0, rr(b, 0, 6), 0], 0.9, () => pickle(b));
  b.at(-0.75, 0.03, 0.75, [0, 0.7, 0], 1, () => b.box(1.0, 0.045, 0.3, OAK, { b: 0.01, warp: 0.03 }));
  // the root: in at the back, through the gap in the boards, over the front and down
  bent(b, [[0.75, 2.7, -0.75, 0.2], [0.6, 2.2, -0.35, 0.21], [0.35, 1.62, 0.05, 0.2], [0.02, 1.32, 0.36, 0.18], [-0.42, 0.95, 0.42, 0.16], [-0.7, 0.45, 0.45, 0.15], [-0.86, 0.06, 0.62, 0.15], [-1.0, -0.12, 0.85, 0.11]], 9, ROOT, { knob: 0.12 });
  for (let k = 0; k < 3; k++) rootTo(b, [rr(b, -0.2, 0.9), 2.5, -0.4], [rr(b, -0.5, 1), rr(b, 0.02, 0.6), 0.32], 0.07, 0.02, ROOTPALE, { wig: 0.2, seg: 5 });
}
// The same with a tun: the staves sprung apart by what grew inside it.
function tunruin(b) {
  const R = 1.02, L = 1.7, N = 20; b.sink = 1.6;
  b.at(0, R + 0.1, 0, null, 1, () => { for (let k = 0; k < N; k++) { const a = (k + 0.5) / N * 6.283, up = Math.max(0, Math.sin(a) - 0.1), burst = up > 0.2 ? rr(b, 0.1, 0.5) * up : 0; if (up > 0.75 && k % 3 === 0) continue; b.at(Math.cos(a) * (R + burst * 0.35), Math.sin(a) * (R + burst * 0.35), 0, [0, 0, a - Math.PI / 2], 1, () => b.at(0, 0, 0, [burst * (k % 2 ? 0.7 : -0.5), burst * 0.4, 0], 1, () => b.box(R * 6.6 / N, 0.07, L * rr(b, 0.9, 1.04), { ...OAK, k: rr(b, 0.75, 1.1) }, { b: 0.015, grain: 'z' }))); } });
  for (const z of [-0.6, 0.62]) { const p = []; for (let i = 0; i <= 12; i++) { const a = 2.6 + i / 12 * 4.3, q = R + 0.06 + (i < 2 || i > 10 ? 0.22 : 0); p.push([Math.cos(a) * q, R + 0.1 + Math.sin(a) * q, z, 0.035]); } b.tube(p, 5, IRON); }
  // what is left of its head: the upper half has gone
  b.at(0, 0.24, L / 2 - 0.1, null, 1, () => { for (let k = 0; k < 7; k++) { const x = (k - 3) * 0.25, h = Math.sqrt(Math.max(0, 0.86 - x * x)); b.at(x, 0.86 - h, 0, [rr(b, -0.05, 0.12), 0, rr(b, -0.06, 0.06)], 1, () => b.box(0.235, h * rr(b, 0.75, 1.25), 0.06, { c: '#7c5434', c2: '#a87a4c', s: 'planks', g: 0.8 }, { b: 0.012 })); } });
  b.at(0, 0.98, 0.1, null, 1, () => disc(b, 0.8, 0, BRINE, 16)); for (const s of [-1, 1]) b.tube([[s * 0.35, 0.98, 0.8, 0.05], [s * 0.38, 0.8, 0.95, 0.05], [s * 0.4, 0.03, 1.02, 0.09]], 6, { ...BRINE, e: 1 });
  for (let k = 0; k < 5; k++) { const s = (k - 2) / 2, x = s * 0.6, y = 1.25 + (k % 2) * 0.25, e = rr(b, 0.7, 1.1); bent(b, [[x * 0.6, y, -0.8, 0.15], [x * 0.9, y + 0.12, 0.1, 0.17], [x * 1.25, y + 0.2, 0.75, 0.15], [x * 2.0, y * 0.75, 0.95 + e * 0.2, 0.12], [x * 2.5 + s * 0.1, 0.4, 1.0 + e * 0.5, 0.095], [x * 2.9 + s * 0.2, 0.02, 1.0 + e * 0.85, 0.07], [x * 3.3, -0.1, 1.0 + e * 1.3, 0.02]], 8, k % 3 ? ROOT : ROOTPALE, { knob: 0.14, twist: 0.4 }); }
  for (let k = 0; k < 4; k++) { const s = k % 2 ? 1 : -1; bent(b, [[s * 0.15, R + 0.9, -0.5 + k * 0.3, 0.17], [s * 0.35, R * 2 + 0.35, -0.4 + k * 0.3, 0.15], [s * 0.95, R * 2 + 0.3, -0.3 + k * 0.25, 0.12], [s * 1.35, R + 0.1, -0.2 + k * 0.25, 0.1], [s * 1.5, 0, k * 0.2, 0.07]], 7, ROOT, { knob: 0.13 }); }
  b.at(0, 0, 1.15, null, 1, () => b.lathe([[1.05, 0.012], [0.7, 0.028], [0.001, 0.034]], 16, { ...BRINE, e: 0.5 }, { rib: [5, 0.22] })); for (let k = 0; k < 5; k++) b.at(rr(b, -0.9, 0.9), 0.02, rr(b, 1.1, 1.9), [rr(b, -0.05, 0.1), rr(b, 0, 6), 0], 1, () => b.box(0.26, 0.06, rr(b, 0.5, 1.1), { ...OAK, k: rr(b, 0.6, 1) }, { b: 0.015, warp: 0.03 })); for (let k = 0; k < 4; k++) b.at(rr(b, -0.6, 0.6), 0.07, rr(b, 1.0, 1.8), [0, rr(b, 0, 6), 0], 1.2, () => pickle(b));
  for (const s of [-1, 1]) b.at(s * 1.35, 0, 1.15, null, 1.2, () => { for (let k = 0; k < 3; k++) b.at(k * 0.11 * s, 0, rr(b, -0.1, 0.1), null, 1, () => candle(b, rr(b, 0.1, 0.3), 0.04)); });
  b.at(-0.1, R + 0.62, 0.62, null, 2, () => { b.lump(0.2, 0.17, 0.14, 9, { c: '#7a5230', c2: '#b88c58', s: 'gnd_sand', g: 0.7 }, { n: 0.12 }); b.eye(0, 0.04, 0.12, 0, 0.15, 1, 0.06); });
}
// a floor of planks laid over the stones, where people stood and worked
function boards(b, x, z, W, D) { for (let q = -W / 2; q < W / 2; q += 0.27) b.at(x + q + 0.13, 0.0, z + rr(b, -0.12, 0.12), [0, rr(b, -0.015, 0.015), 0], 1, () => b.box(0.25, 0.035 + rr(b, 0, 0.012), D * rr(b, 0.86, 1.04), { ...OAK, k: rr(b, 0.55, 0.85) }, { b: 0.01, grain: 'z' })); }
function tun(b) {
  const R = 1.02, L = 1.75; b.sink = 1.6;
  b.at(0, R + 0.2, -L / 2 + 0.1, [Math.PI / 2, 0, 0], 1, () => {
    cask(b, R, L, { ...OAK, c: '#4a2f1e', c2: '#7c5434' }); disc(b, R * 0.83, L - 0.09, { c: '#6a4629', s: 'planks', g: 0.8 }, 18);
  });
  const z = L / 2 + 0.02; b.at(0, R + 0.2, z, null, 1, () => { b.at(0, -0.12, 0, null, 1, () => b.box(R * 1.55, 0.2, 0.06, DARKOAK)); b.at(0, -0.6, 0.0, [Math.PI / 2, 0, 0], 1, () => b.lathe([[0.05, 0], [0.055, 0.1], [0.03, 0.12], [0.03, 0.24]], 8, BRASS)); b.at(0, -0.72, 0.17, null, 1, () => { b.lathe([[0.022, -0.05], [0.028, 0.08], [0.028, 0.16]], 6, BRASS); b.at(0, 0.18, 0, null, 1, () => b.box(0.16, 0.025, 0.03, BRASS, { b: 0.005 })); }); b.tube([[0, -0.77, 0.17, 0.012], [0, -1.18, 0.17, 0.016]], 4, BRINE); });
  // a brand burnt into the head: a crowned root
  b.at(0, R + 0.52, z - 0.03, null, 1, () => { b.tube([[-0.2, 0, 0.02, 0.02], [-0.2, 0.2, 0.02, 0.012], [-0.1, 0.1, 0.02, 0.012], [0, 0.26, 0.02, 0.014], [0.1, 0.1, 0.02, 0.012], [0.2, 0.2, 0.02, 0.012], [0.2, 0, 0.02, 0.02], [-0.2, 0, 0.02, 0.02]], 5, BRASS); });
  for (const s of [-1, 1]) for (const q of [-0.55, 0.55]) b.at(s * 0.62, 0, q, [0, 0, s * 0.5], 1, () => b.box(0.18, 0.62, 0.2, DARKOAK)); for (const q of [-0.55, 0.55]) b.at(0, 0, q, null, 1, () => b.box(1.7, 0.16, 0.24, DARKOAK));
  b.at(0, 0.0, z + 0.2, null, 1, () => { b.lathe([[0.17, 0], [0.21, 0.2], [0.2, 0.21], [0.17, 0.17]], 10, { ...OAK, sw: true }); disc(b, 0.18, 0.16, BRINE, 10); }); boards(b, 0, 1.55, 2.3, 1.5);
  b.at(0.35, R * 2 + 0.2, 0.3, null, 1, () => bottle(b)); b.at(-0.2, R * 2 + 0.2, 0.15, null, 0.9, () => bottle(b));
}
const barrel = open => b => { b.sink = 0.3; cask(b, 0.44, 0.98); if (open) { disc(b, 0.37, 0.86, BRINE); for (let k = 0; k < 4; k++) b.at(rr(b, -0.18, 0.18), 0.88, rr(b, -0.18, 0.18), [0, rr(b, 0, 6), rr(b, -0.3, 0.3)], 1, () => pickle(b, 0.3, 0.06)); } else { disc(b, 0.37, 0.93, { c: '#7a5434', s: 'planks', g: 0.8 }); b.at(0.06, 0.93, 0, [0, 0.5, 0], 1, () => b.box(0.62, 0.04, 0.1, DARKOAK, { b: 0.01 })); if (b.r() < 0.7) b.at(-0.1, 0.96, 0.12, null, 1, () => bottle(b)); } };
function spudcrate(b) {
  b.sink = 0.2; const W = 0.95, D = 0.62, H = 0.52; for (const x of [-1, 1]) for (const z of [-1, 1]) b.at(x * (W / 2 - 0.03), 0, z * (D / 2 - 0.03), null, 1, () => b.box(0.07, H + 0.04, 0.07, DARKOAK, { b: 0.01 }));
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { b.at(0, 0.03 + i * 0.175, s * D / 2, [0, 0, rr(b, -0.02, 0.02)], 1, () => b.box(W, 0.13, 0.025, OAK, { b: 0.008 })); b.at(s * W / 2, 0.03 + i * 0.175, 0, null, 1, () => b.box(0.025, 0.13, D, OAK, { b: 0.008 })); }
  b.at(0, 0.04, 0, null, 1, () => b.box(W - 0.05, 0.3, D - 0.05, { c: '#241812' }));
  for (let k = 0; k < 14; k++) b.at(rr(b, -0.34, 0.34), 0.42 + rr(b, 0, 0.14), rr(b, -0.18, 0.2), null, rr(b, 0.75, 1.1), () => potato(b, 1, b.r() < 0.55 ? 1 : 0));
}
const sack = v => b => {
  const P = [{ c: '#6a5236', c2: '#b89a68', s: 'canvas' }, { c: '#5c4a3a', c2: '#a08a70', s: 'canvas' }][v]; b.sink = 0.2;
  b.lathe([[0.3, 0.0], [0.42, 0.08], [0.44, 0.3], [0.36, 0.55], [0.2, 0.7], [0.12, 0.76], [0.19, 0.86], [0.13, 0.9]], 12, P, { rib: [7, 0.07] }); b.lathe([[0.13, 0.73], [0.15, 0.76], [0.13, 0.79]], 8, ROPE);
  if (v) for (let k = 0; k < 4; k++) b.at(rr(b, -0.5, 0.5), 0.1, rr(b, 0.4, 0.62), null, rr(b, 0.7, 1), () => potato(b, 1, 1)); else b.at(0.02, 0.36, 0.42, [-0.15, 0, 0], 1, () => b.eye(0, 0, 0, 0, 0.1, 1, 0.05));
};
function hamrack(b) { b.sink = 4; b.at(0, 2.75, 0.18, [0, 0, 0.02], 1, () => b.box(2.0, 0.09, 0.09, DARKOAK)); for (const s of [-0.85, 0.85]) b.at(s, 2.5, 0, null, 1, () => { b.box(0.08, 0.5, 0.08, DARKOAK); b.at(0, 0.24, 0.12, null, 1, () => b.box(0.06, 0.06, 0.34, DARKOAK)); }); for (let k = 0; k < 5; k++) b.at(-0.72 + k * 0.36, 2.48, 0.2, [0, rr(b, -1, 1), 0], 0.95, () => hung(b)); }
function candlefloor(b) { for (let k = 0; k < 7; k++) { const a = k * 0.9, q = k ? rr(b, 0.12, 0.34) : 0; b.at(Math.cos(a) * q, 0, Math.sin(a) * q * 0.7, null, rr(b, 0.9, 1.25), () => { if (b.r() < 0.45) bottle(b, rr(b, 0.22, 0.32)); else candle(b, rr(b, 0.08, 0.3), rr(b, 0.035, 0.055), b.r() < 0.85); }); } b.lathe([[0.42, 0.0], [0.3, 0.022], [0.001, 0.03]], 12, { ...WAX, c: '#a89468', c2: '#e0cc98', e: 0.08 }); }
const bricks = v => b => { for (let k = 0; k < 9; k++) { const a = rr(b, 0, 6.28), q = Math.sqrt(b.r()) * 0.6; b.at(Math.cos(a) * q, k < 6 ? 0 : 0.06, Math.sin(a) * q * 0.6, [rr(b, -0.35, 0.35) * (k > 5 ? 2 : 0.4), rr(b, 0, 3), rr(b, -0.3, 0.3)], 1, () => b.box(b.r() < 0.4 ? 0.13 : 0.25, 0.08, 0.12, { ...BRICK, k: rr(b, 0.75, 1.15) }, { b: 0.014, warp: 0.02 })); } for (let k = 0; k < 7; k++) b.at(rr(b, -0.7, 0.7), 0.01, rr(b, -0.4, 0.45), [0, rr(b, 0, 3), 0], 1, () => b.lump(0.05, 0.035, 0.045, 5, v ? EARTH : BRICK, { n: 0.2 })); };
const knee = v => b => {
  b.sink = 1.4; const R = 0.42, s = v ? 1 : -1;
  b.tube([[s * 0.5, 3.3, -1.2, R * 0.9], [s * 0.42, 2.95, -0.55, R * 1.05], [s * 0.25, 2.2, -0.02, R * 1.1], [s * 0.05, 1.3, 0.12, R * 1.0], [-s * 0.05, 0.55, 0.15, R * 1.12], [-s * 0.12, 0.1, 0.24, R * 1.45], [-s * 0.15, -0.35, 0.35, R * 1.6]], 12, ROOT, { knob: 0.1, twist: 0.5 });
  for (let k = 0; k < 5; k++) { const a = rr(b, -1.5, 1.5) + (k % 2) * 0.4; rootTo(b, [Math.sin(a) * 0.3 - s * 0.1, 0.5, 0.15 + Math.cos(a) * 0.3], [Math.sin(a) * rr(b, 0.95, 1.5), 0.0, 0.2 + Math.cos(a) * rr(b, 0.7, 1.1)], 0.16, 0.03, ROOT, { n: 6, sag: 0.12, wig: 0.1, seg: 6 }); }
  rootTo(b, [s * 0.9, 3.1, -0.9], [-s * 0.6, 0.02, 0.35], 0.16, 0.08, ROOTPALE, { n: 12, wig: 0.45, seg: 6 });
  for (let k = 0; k < 6; k++) { const y = rr(b, 0.8, 2.3); b.tube([[rr(b, -0.2, 0.4) * s, y, 0.4, 0.03], [rr(b, -0.3, 0.5) * s, y - 0.12, 0.6, 0.018], [rr(b, -0.3, 0.5) * s, y - 0.4, 0.62, 0.005]], 4, ROOTPALE); }
};
function heap(b, n, W, D, H, seg = 8) {             // potatoes on a slope that comes down from the wall
  for (let k = 0; k < n; k++) { const t = Math.sqrt(b.r()), a = rr(b, -1, 1), x = a * W * (0.45 + 0.55 * t), z = -D * 0.5 + t * D, q = Math.max(0, 1 - Math.hypot(a * 0.72, t * 0.9)), s = rr(b, 0.85, 1.7); b.at(x, H * Math.pow(q, 0.8) + 0.07 * s, z, null, s, () => potato(b, 1, b.r() < 0.5 ? 1 : b.r() < 0.35 ? 2 : 0, seg)); }
}
function over(b, n, A, B, C, z0, seg = 8) {          // potatoes packed over the front of a mound of those half sizes
  for (let k = 0; k < n; k++) { const a = rr(b, -1.45, 1.45), e = Math.pow(b.r(), 1.25) * 1.45, s = rr(b, 1.0, 2.0), c = Math.cos(e); b.at(Math.sin(a) * c * A, Math.sin(e) * B, Math.cos(a) * c * C + z0, [0, a * 0.8, 0], s, () => potato(b, 1, b.r() < 0.5 ? 1 : b.r() < 0.3 ? 2 : 0, seg)); }
}
function spudheap(b) { b.sink = 0.3; b.at(0, -0.1, -0.15, null, 1, () => b.lump(0.8, 0.62, 0.6, 10, EARTH, { n: 0.2, half: true })); over(b, 24, 0.72, 0.52, 0.55, -0.15); heap(b, 6, 0.8, 1.2, 0.1); for (let k = 0; k < 4; k++) sprout(b, rr(b, -0.5, 0.5), 0.45, rr(b, -0.3, 0.2), rr(b, 0.3, 0.5)); }
const SPROUT = { c: '#8a6a7a', c2: '#dcea9a', g: 0.5, e: 0.16, s: 'skin' };
function sprout(b, x, y, z, h) { const a = rr(b, 0, 6.28), q = rr(b, 0.04, 0.14); b.tube([[x, y - 0.05, z, 0.022], [x + Math.cos(a) * q * 0.4, y + h * 0.4, z + Math.sin(a) * q * 0.4, 0.02], [x + Math.cos(a) * q, y + h * 0.8, z + Math.sin(a) * q, 0.017], [x + Math.cos(a) * q * 1.7, y + h, z + Math.sin(a) * q * 1.7, 0.022], [x + Math.cos(a) * q * 2, y + h * 0.95, z + Math.sin(a) * q * 2, 0.004]], 5, SPROUT); if (b.r() < 0.6) for (const s of [-1, 1]) b.blade([[x + Math.cos(a) * q, y + h * 0.8, z + Math.sin(a) * q, 0.01], [x + Math.cos(a) * q + Math.cos(a + s) * 0.07, y + h * 0.87, z + Math.sin(a) * q + Math.sin(a + s) * 0.07, 0.03], [x + Math.cos(a) * q + Math.cos(a + s) * 0.13, y + h * 0.82, z + Math.sin(a) * q + Math.sin(a + s) * 0.13, 0.004]], { c: '#6a7a48', c2: '#c0d878', e: 0.06, s: 'leaf' }); }
const sprouts = v => b => { for (let k = 0; k < 6; k++) sprout(b, rr(b, -0.28, 0.28), 0.02, rr(b, -0.22, 0.22), rr(b, 0.16, v ? 0.5 : 0.34)); if (v) b.at(0, 0.06, 0, null, 0.9, () => potato(b, 1, 1)); b.lump(0.24, 0.05, 0.2, 7, EARTH, { n: 0.2, half: true }); };
function brokenjar(b) {
  b.sink = 0.3; b.at(0, 0.42, 0, [0.25, 0, 1.2], 1, () => { b.at(0, -0.5, 0, null, 1, () => jar(b, 0.44, 1.15, '#a8c81c', 0.8, { seg: 16, lid: false })); });
  b.lathe([[0.95, 0.012], [0.6, 0.03], [0.001, 0.035]], 14, { ...BRINE, e: 0.45 }); for (let k = 0; k < 4; k++) b.at(rr(b, -0.9, -0.3), 0.08, rr(b, -0.4, 0.6), [0, rr(b, 0, 6), 0], 1.2, () => pickle(b));
  for (let k = 0; k < 3; k++) rootTo(b, [rr(b, -0.5, 0.8), 0.0, -0.6], [rr(b, -0.4, 0.7), 0.03, 0.75], 0.08, 0.03, ROOT, { sag: -0.95, wig: 0.12, seg: 6, n: 10 });
}
const rubble = v => b => { for (let k = 0; k < 8; k++) { const a = rr(b, 0, 6.28), q = Math.sqrt(b.r()) * 0.75, s = rr(b, 0.05, k < 2 ? 0.26 : 0.13); b.at(Math.cos(a) * q, s * 0.35, Math.sin(a) * q * 0.45, [rr(b, -0.5, 0.5), rr(b, 0, 6), 0], s, () => b.lump(1, 0.7, 0.8, 6, { c: v ? '#2e2018' : '#38302a', c2: v ? '#5c4230' : '#6a5c4e', s: 'stone_smooth', g: 0.95 }, { n: 0.22 })); } };
function straw(b) { for (let k = 0; k < 26; k++) { const a = rr(b, 0, 6.28), q = Math.sqrt(b.r()) * 0.7, x = Math.cos(a) * q, z = Math.sin(a) * q * 0.7, t = rr(b, 0, 3.14), L = rr(b, 0.08, 0.2), y = rr(b, 0.012, 0.04); b.blade([[x - Math.cos(t) * L, y, z - Math.sin(t) * L, 0.009], [x + Math.cos(t) * L, y + rr(b, 0, 0.05), z + Math.sin(t) * L, 0.007]], { c: '#6e5628', c2: '#a8883e', k: rr(b, 0.6, 1) }, { fold: 0 }); } }
function stray(b) { b.at(0, 0.12, 0, null, 1.05, () => potato(b, 1, 2)); for (let k = 0; k < 3; k++) { const a = k * 2.1; b.tube([[Math.cos(a) * 0.08, 0.1, Math.sin(a) * 0.08, 0.014], [Math.cos(a) * 0.17, 0.09, Math.sin(a) * 0.17, 0.01], [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2, 0.006]], 4, ROOTPALE); } }

// ------------------------------------------------------------------ the set pieces
function press(b) {                                   // a screw press squeezing pickles, brine running into its tub
  for (const s of [-1, 1]) { b.at(s * 0.95, 0, 0, null, 1, () => { b.box(0.24, 2.5, 0.3, DARKOAK); b.box(0.42, 0.22, 0.95, DARKOAK); }); b.at(s * 0.95, 0.2, 0.32, [-0.45, 0, 0], 1, () => b.box(0.14, 0.6, 0.12, DARKOAK)); }
  b.at(0, 2.3, 0, null, 1, () => b.box(2.35, 0.34, 0.36, OAK)); const th = []; for (let i = 0; i <= 26; i++) th.push([0.0, 1.35 + i * 0.05, 0, i % 2 ? 0.085 : 0.115]); b.tube(th, 9, { c: '#5a4030', c2: '#8a6848', s: 'wax', g: 0.4 });
  b.at(0, 2.75, 0, [0, 0.5, 0.05], 1, () => b.box(1.5, 0.09, 0.09, OAK)); b.at(0, 1.2, 0, null, 1, () => b.lathe([[0.001, 0], [0.62, 0], [0.64, 0.05], [0.64, 0.13], [0.55, 0.16], [0.001, 0.17]], 14, { ...OAK, sw: true }));
  b.lathe([[0.72, 0.1], [0.82, 0.12], [0.86, 0.78], [0.8, 0.8], [0.76, 0.7]], 18, { ...OAK, sw: true }); for (const y of [0.2, 0.66]) b.lathe([[0.84, y - 0.03], [0.875, y - 0.025], [0.875, y + 0.025], [0.84, y + 0.03]], 18, IRON); disc(b, 0.78, 0.7, BRINE, 18);
  for (let k = 0; k < 15; k++) { const a = k * 2.4, q = Math.sqrt(k / 15) * 0.6; b.at(Math.cos(a) * q, rr(b, 0.76, 1.08), Math.sin(a) * q, [0, a, rr(b, -0.3, 0.3)], 1.15, () => pickle(b)); }
  b.at(0, 0.32, 0.84, [Math.PI / 2, 0, 0], 1, () => b.lathe([[0.05, 0], [0.05, 0.2]], 7, BRASS)); b.tube([[0, 0.3, 1.02, 0.03], [0, 0.12, 1.06, 0.035]], 5, BRINE); b.at(0, 0, 1.12, null, 1, () => { b.lathe([[0.2, 0], [0.26, 0.24], [0.24, 0.25], [0.2, 0.2]], 10, { ...OAK, sw: true }); disc(b, 0.23, 0.19, BRINE, 10); });
  boards(b, 0, 0.35, 3.2, 3.0);
  b.at(-0.95, 2.52, 0, null, 1, () => bottle(b)); b.at(0.95, 2.52, 0.03, null, 1.1, () => bottle(b));
}
function column(b) {                                  // the root came up through the floor, took the biggest jar there was, and will not let go
  b.sink = -9; b.at(0, 0.62, 0, [0.07, 0, -0.09], 1, () => { jar(b, 0.9, 2.05, '#94c81c', 0.55, { seg: 26, rep: 1.2 }); b.lathe([[0.925, 0.5], [0.94, 0.53], [0.94, 1.1], [0.925, 1.13]], 26, { c: '#7c6638', c2: '#c8b078', s: 'paper', g: 0.9 }); });
  for (let k = 0; k < 7; k++) { const o = k * 0.898, big = k % 2 === 0, top = big ? 2.95 : 2.4, p = []; for (let i = 0; i <= 14; i++) { const t = i / 14, y = -0.12 + t * top, a = o + t * t * 1.1 * (big ? 1 : -0.7), q = 0.62 + 1.4 * Math.exp(-(y + 0.12) * 3) + 0.62 * Math.pow(Math.max(0, Math.sin(Math.min(1, t * 1.02) * 3.1)), 0.7); p.push([Math.cos(a) * q, y, Math.sin(a) * q, (big ? 0.27 : 0.17) * (1.05 - 0.92 * Math.pow(t, 2.2)) * (i ? 1 : 0.6)]); } b.tube(p, big ? 9 : 7, big ? (k ? ROOT : { ...ROOT, e: -0.8 }) : ROOTPALE, { knob: 0.12, twist: 0.4 }); }      // a hand: its fingers close over the lid
  b.sink = -0.4; for (let k = 0; k < 4; k++) { const o = k * 1.571, p = []; for (let i = 0; i <= 10; i++) { const t = i / 10, a = o + t * 3; p.push([Math.cos(a) * 0.36 * (1 + t), 2.75 + t * 6.5, Math.sin(a) * 0.36 * (1 + t), 0.34 + 0.12 * t]); } b.tube(p, 8, k ? ROOT : ROOTROT, { knob: 0.1, twist: 0.4 }); }      // and the arm it hangs from, which only eyes on the ground see
  b.sink = -9;
  for (let k = 0; k < 9; k++) { const a = k * 0.7 + rr(b, -0.2, 0.2); rootTo(b, [Math.cos(a) * 1.0, 0.36, Math.sin(a) * 1.0], [Math.cos(a) * rr(b, 1.7, 2.3), -0.02, Math.sin(a) * rr(b, 1.7, 2.3)], 0.19, 0.03, ROOT, { n: 6, sag: 0.12, wig: 0.12, seg: 6 }); }
  for (let k = 0; k < 7; k++) { const a = rr(b, 0, 6.28); b.at(Math.cos(a) * 1.25, 0.16, Math.sin(a) * 1.25, [0, Math.PI / 2 - a, 0], 1.2, () => potato(b, 1, 2)); }
}
function mound(b) {                                   // the potato the others bow to
  b.at(0, 0.0, 0, null, 1, () => b.lump(1.25, 0.42, 1.2, 14, EARTH, { n: 0.16, half: true })); b.at(0, 1.15, 0, [0.0, 0, 0.1], 1, () => b.lump(0.86, 1.02, 0.78, 22, { c: '#6a4626', c2: '#c0925a', s: 'gnd_sand', g: 0.75 }, { n: 0.09 }));
  for (const [a, y, r] of [[0, 0.42, 0.17], [0.55, 0.55, 0.11], [-0.6, 0.35, 0.13], [0.35, 0.05, 0.1], [-0.3, -0.02, 0.09], [0.95, 0.2, 0.09], [-1.1, 0.1, 0.1], [0.1, 0.78, 0.09], [-0.45, 0.72, 0.07], [2.4, 0.4, 0.12], [-2.5, 0.3, 0.1]]) { const c = Math.sqrt(1 - y * y * 0.8); b.eye(Math.sin(a) * c * 0.85, 1.15 + y * 0.98, Math.cos(a) * c * 0.78, Math.sin(a) * c, y, Math.cos(a) * c, r); }
  b.at(0.1, 2.0, 0, [0, 0, 0.1], 1, () => { b.lathe([[0.42, 0], [0.44, 0.03], [0.43, 0.13], [0.4, 0.14]], 16, BRASS); for (let k = 0; k < 7; k++) { const a = k * 0.9; b.at(Math.cos(a) * 0.42, 0.12, Math.sin(a) * 0.42, [0, -a, 0], 1, () => { b.tube([[0, 0, 0, 0.035], [0, 0.12, 0, 0.02], [0, 0.14, 0, 0.04]], 6, BRASS); b.at(0, 0.15, 0, null, 0.9, () => candle(b, 0.12, 0.026)); }); } });
  for (let k = 0; k < 15; k++) { const a = k * 0.42, q = rr(b, 1.0, 1.35), s = rr(b, 0.9, 1.5); b.at(Math.cos(a) * q, 0.12 * s, Math.sin(a) * q, null, s, () => potato(b, 1, b.r() < 0.6 ? 1 : 0)); } for (let k = 0; k < 7; k++) sprout(b, rr(b, -0.6, 0.6), rr(b, 0.5, 1.4), rr(b, 0.5, 0.75), 0.35);
}
function spudfall(b) {                                // the wall gave way and the harvest came through
  b.sink = 1.2; b.at(0, -0.1, -0.9, null, 1, () => b.lump(1.9, 2.5, 1.9, 18, EARTH, { n: 0.14, half: true })); over(b, 74, 1.86, 2.42, 1.86, -0.9, 7); for (let k = 0; k < 16; k++) b.at(rr(b, -1.8, 1.8), 0.13, rr(b, 0.75, 1.5), null, rr(b, 0.9, 1.5), () => potato(b, 1, 1, 7));
  for (let k = 0; k < 12; k++) { const a = -1.5 + k * 0.27; b.at(Math.sin(a) * rr(b, 1.7, 2.1), Math.cos(a) * 2.4 + 0.3, -0.95, [rr(b, -0.4, 0.4), rr(b, -0.3, 0.3), -a], 1.25, () => b.box(0.28, 0.12, 0.22, { ...BRICK, k: rr(b, 0.8, 1.1) }, { warp: 0.03 })); }
  for (let k = 0; k < 6; k++) rootTo(b, [rr(b, -1.6, 1.6), 3.1, -0.9], [rr(b, -1.7, 1.7), rr(b, 0.1, 0.7), rr(b, 0.2, 1.1)], 0.13, 0.03, k % 2 ? ROOT : ROOTPALE, { wig: 0.35, sag: -0.35, seg: 6 }); for (let k = 0; k < 9; k++) sprout(b, rr(b, -1.2, 1.2), rr(b, 0.6, 1.8), rr(b, -0.2, 0.5), rr(b, 0.3, 0.6));
}
function vat(b) {                                     // a vat as tall as a room, burst at the front
  const R = 1.55, H = 2.7, N = 22; b.sink = 1.3;
  for (let k = 0; k < N; k++) { const a = (k + 0.5) / N * 6.283, f = Math.cos(a - Math.PI / 2), open = f > 0.86, bent = f > 0.6, h = open ? rr(b, 0.35, 0.8) : H * rr(b, 0.93, 1.02); b.at(Math.cos(a) * R, 0, Math.sin(a) * R, [0, Math.PI / 2 - a, 0], 1, () => b.at(0, 0, 0, [bent ? rr(b, 0.1, 0.32) : 0.05, 0, bent ? rr(b, -0.12, 0.12) : 0], 1, () => b.box(R * 6.4 / N, h, 0.09, { ...OAK, k: rr(b, 0.8, 1.1) }, { b: 0.02 }))); }
  for (const y of [0.35, 1.35, 2.35]) { const p = [], q = R + 0.06 + y * 0.05; for (let i = 0; i <= 20; i++) { const a = 2.15 + i / 20 * 5.12; p.push([Math.cos(a) * q, y, Math.sin(a) * q, 0.035]); } const e = p.at(-1), s = p[0]; p.push([e[0] + 0.25, y - 0.12, e[2] + 0.35, 0.03]); p.unshift([s[0] - 0.2, y + 0.2, s[2] + 0.3, 0.03]); b.tube(p, 5, IRON); }
  b.at(0, 1.55, 0, null, 1, () => disc(b, R * 0.99, 0, BRINE, 22)); b.at(0, 0.1, 0, null, 1, () => b.lathe([[R * 0.97, 0], [R * 0.97, 1.44]], 20, { ...BRINE, c: '#4a6a08', c2: '#b8d020', e: 0.6 }));
  // (the spill itself pours: root_cellar-view.js)
  for (let k = 0; k < 7; k++) b.at(rr(b, -1.7, 1.7), 0.02, rr(b, 2.0, 3.3), [rr(b, -0.05, 0.1), rr(b, 0, 6), 0], 1, () => b.box(0.32, 0.07, rr(b, 0.7, 1.5), { ...OAK, k: rr(b, 0.6, 1) }, { b: 0.02, warp: 0.04 }));
  for (let k = 0; k < 9; k++) b.at(rr(b, -1, 1), k < 5 ? 1.6 : 0.09, k < 5 ? rr(b, -1, 1) : rr(b, 1.9, 2.7), [0, rr(b, 0, 6), rr(b, -0.2, 0.2)], 1.8, () => pickle(b));
  for (let k = 0; k < 5; k++) rootTo(b, [rr(b, -1.7, 1.7), 3.6, -1.3], [(k % 2 ? 1 : -1) * rr(b, 1.4, 1.9), 0, rr(b, 0.3, 1.4)], 0.2, 0.07, ROOTROT, { wig: 0.4, sag: -0.4, seg: 7, n: 12 });
}
function shrine(b) {                                  // somebody has been praying to a potato
  b.sink = 0.8; const CLOTH = { c: '#4a1820', c2: '#8a2c34', s: 'cloth', g: 0.95 };
  b.box(1.7, 0.42, 0.85, OAK); b.at(0, 0.42, -0.1, null, 1, () => b.box(1.05, 0.36, 0.6, DARKOAK)); b.at(0, 0.78, -0.1, null, 1, () => b.box(0.62, 0.05, 0.64, CLOTH));
  b.sheet(6, 5, (i, j) => { const x = (i - 0.5) * 0.7, d = j * 5; return [x, d < 1 ? 0.835 : 0.835 - (d - 1) * 0.17, d < 1 ? -0.1 + d * 0.33 : 0.23 + Math.sin(i * 12) * 0.02 * d + (d > 2.9 ? 0.0 : 0), x, -d * 0.2, 1 - j * 0.6]; }, CLOTH, { flip: true });
  b.at(0, 1.06, -0.08, null, 1, () => { b.lump(0.24, 0.27, 0.2, 14, { c: '#8a5e34', c2: '#e0b478', s: 'gnd_sand', g: 0.6 }, { n: 0.12 }); b.eye(0, 0.07, 0.19, 0, 0.2, 1, 0.075); b.eye(-0.13, -0.02, 0.15, -0.6, 0, 0.8, 0.04); b.eye(0.14, 0.02, 0.14, 0.7, 0.05, 0.75, 0.045); b.at(0, 0.23, 0, null, 1, () => { b.lathe([[0.12, 0], [0.13, 0.05], [0.11, 0.06]], 10, BRASS); for (let k = 0; k < 5; k++) { const a = k * 1.257; b.tube([[Math.cos(a) * 0.12, 0.04, Math.sin(a) * 0.12, 0.02], [Math.cos(a) * 0.14, 0.13, Math.sin(a) * 0.14, 0.004]], 4, BRASS); } }); });
  // rays of cutlery behind its head
  for (let k = 0; k < 11; k++) { const a = -1.35 + k * 0.27; b.at(0, 1.12, -0.32, [0, 0, -a], 1, () => b.at(0, 0.32, 0, null, 1, () => { b.tube([[0, 0, 0, 0.014], [0, 0.42, 0, 0.011]], 5, BRASS); if (k % 2) b.at(0, 0.44, 0, null, 1, () => b.lump(0.045, 0.07, 0.015, 7, BRASS, { n: 0 })); else for (const s of [-1, 0, 1]) b.tube([[s * 0.02, 0.4, 0, 0.008], [s * 0.026, 0.53, 0, 0.005]], 4, BRASS); })); }
  for (let k = 0; k < 17; k++) { const s = k % 2 ? 1 : -1, w = k < 9 ? rr(b, 0.32, 0.5) : rr(b, 0.55, 0.8), y = k < 9 ? 0.78 : 0.42; b.at(s * w, y, k < 9 ? rr(b, -0.3, 0.1) : rr(b, -0.3, 0.33), null, rr(b, 0.9, 1.3), () => candle(b, rr(b, 0.08, 0.34), rr(b, 0.03, 0.05))); }
  for (const s of [-1, 1]) { b.at(s * 1.02, 0, 0.1, null, 1, () => jar(b, 0.2, 0.62, pick(b, LIQ), 1.1, { seg: 12 })); b.at(s * 0.62, 0, 0.62, null, 1, () => { for (let k = 0; k < 3; k++) b.at(k * 0.12 * s, 0, rr(b, -0.05, 0.12), null, 1, () => candle(b, rr(b, 0.06, 0.2), 0.04)); }); }
  for (let k = 0; k < 4; k++) b.at(-0.36 + k * 0.24, 0.14, 0.72, [0, 0, 0], 0.8, () => potato(b, 1, 1)); 
}
// A whole shelf of winter in the root's fist: snapped in the middle, and what was in the jars runs down between the fingers.
function crushed(b) {
  b.sink = 1.3; const half = s => { const W = 1.25, D = 0.46, H = 2.1; for (const k of [-1, 1]) b.at(k * W / 2, 0, 0, null, 1, () => b.box(0.09, H * (k * s > 0 ? 1 : 0.82), D, DARKOAK, { b: 0.012, warp: 0.03 })); for (let i = 0; i < 5; i++) b.at(0, 0.12 + i * 0.38, -D / 2, [0, 0, rr(b, -0.05, 0.05)], 1, () => b.box(W, 0.32, 0.025, { c: '#2c1c14', c2: '#4e3626', s: 'planks', g: 0.9 }, { b: 0.006 }));
    for (let i = 0; i < 4; i++) { const y = 0.14 + i * 0.5; b.at(0, y, 0, [0, 0, rr(b, -0.05, 0.05)], 1, () => { b.box(W * (i === 2 ? 0.8 : 1), 0.05, D, OAK, { b: 0.01, warp: 0.02 }); for (let x = -W / 2 + 0.17; x < W / 2 - 0.12;) { const R = rr(b, 0.1, 0.15), h = rr(b, 0.26, 0.4), u = b.r(); if (u < 0.72) b.at(x, 0.05, 0.04, null, 1, () => jar(b, R, h, pick(b, LIQ), rr(b, 0.8, 1.4), { seg: 8 })); x += R * 2 + 0.04; } }); } };
  b.at(-1.02, 0.22, 0.12, [0.06, 0.3, -0.3], 1.08, () => half(-1)); b.at(1.02, 0.22, 0.12, [0.06, -0.3, 0.3], 1.08, () => half(1));
  // the wrist out of the wall, the palm behind, five fingers over the top
  b.tube([[0.1, 3.7, -2.2, 0.62], [0.05, 3.35, -1.3, 0.6], [0, 2.7, -0.75, 0.56], [0, 1.9, -0.5, 0.66], [0, 1.1, -0.45, 0.6], [0.1, 0.3, -0.5, 0.42], [0.1, -0.3, -0.5, 0.3]], 13, ROOT, { knob: 0.1, twist: 0.3 });
  for (let k = 0; k < 3; k++) { const s = k - 1, x = s * 1.5, dn = [1.15, 0.75, 1.3][k]; bent(b, [[s * 0.4, 2.3, -0.6, 0.3], [s * 0.95, 2.95 - Math.abs(s) * 0.15, -0.35, 0.28], [x, 2.85 - Math.abs(s) * 0.2, 0.15, 0.25], [x * 1.02, 2.3, 0.6, 0.21], [x * 0.88, 1.7, 0.72, 0.16], [x * 0.68, dn, 0.62, 0.1], [x * 0.5, dn - 0.25, 0.46, 0.025]], 10, k % 2 ? ROOTPALE : ROOT, { knob: 0.13, twist: 0.4 }); }
  for (let k = 0; k < 7; k++) { const x = rr(b, -1, 1), y = rr(b, 0.7, 1.7); b.tube([[x, y, 0.42, 0.03], [x + 0.02, y * 0.55, 0.5, 0.025], [x + 0.03, 0.02, 0.56, 0.045]], 5, { ...BRINE, e: 1.1 }); }
  b.at(0, 0, 0.95, null, 1, () => { b.lathe([[1.75, 0.01], [1.2, 0.026], [0.001, 0.036]], 26, { ...BRINE, e: 0.62 }, { rib: [6, 0.2] }); for (let k = 0; k < 8; k++) b.at(rr(b, -1.1, 1.1), 0.08, rr(b, -0.2, 0.9), [0, rr(b, 0, 6), rr(b, -0.2, 0.2)], 1.3, () => pickle(b)); for (let k = 0; k < 4; k++) b.at(rr(b, -1.2, 1.2), 0.1, rr(b, 0.2, 0.9), [0.2, rr(b, 0, 6), 1.5], 1, () => jar(b, 0.12, 0.32, pick(b, LIQ), 0.8, { seg: 8 })); });
  for (const s of [-1, 1]) b.at(s * 1.55, 0, 0.75, null, 1, () => { for (let k = 0; k < 4; k++) b.at(rr(b, -0.2, 0.2), 0, rr(b, -0.2, 0.2), null, 1.2, () => candle(b, rr(b, 0.1, 0.34), 0.04)); });
  for (let k = 0; k < 5; k++) b.at(rr(b, -1.5, 1.5), 0.03, rr(b, 0.8, 1.7), [0, rr(b, 0, 6), rr(b, -0.05, 0.05)], 1, () => b.box(rr(b, 0.5, 1), 0.045, 0.24, { ...OAK, k: rr(b, 0.7, 1) }, { b: 0.01, warp: 0.03 }));
  b.eye(0, 2.52, -0.02, 0, 0.35, 1, 0.13); b.at(0, 2.5, -0.12, null, 1, () => b.lump(0.24, 0.2, 0.14, 9, ROOTPALE, { n: 0.12 }));
}
// Deeper down nobody builds the shrine any more: the roots have woven one, and the thing in it has grown.
function nest(b) {
  b.sink = 1.3; b.at(0, -0.05, 0, null, 1, () => b.lump(1.45, 0.5, 1.2, 14, EARTH, { n: 0.14, half: true }));
  for (let k = 0; k < 11; k++) { const y = 0.3 + (k % 6) * 0.13, R = 0.98 + (k % 6) * 0.055, o = k * 2.3, p = []; for (let i = 0; i <= 13; i++) { const a = o + i / 13 * (3.4 + (k % 3)), q = R * (1 + 0.05 * Math.sin(a * 5 + k)); p.push([Math.cos(a) * q, y + 0.09 * Math.sin(a * 4 + k * 2), Math.sin(a) * q * 0.86, 0.105 * Math.min(1, 0.25 + 3 * Math.min(i, 13 - i) / 13)]); } b.tube(p, 6, k % 3 === 1 ? ROOTPALE : ROOT, { knob: 0.12 }); }
  // rays of root behind it, as the first one had cutlery, joined to the wall
  for (let k = 0; k < 9; k++) { const s = (k - 4) / 4, a = s * 1.25, L = 2.75 - Math.abs(s) * 0.65; b.tube([[Math.sin(a) * 0.5, 0.3, -0.75, 0.2], [Math.sin(a) * 0.95, 0.75 + Math.cos(a) * 0.5, -0.8, 0.17], [Math.sin(a) * L * 0.72, 0.8 + Math.cos(a) * L * 0.62, -0.72, 0.12], [Math.sin(a) * L * 0.95, 0.85 + Math.cos(a) * L * 0.88, -0.5, 0.075], [Math.sin(a) * L * 0.98, 0.9 + Math.cos(a) * L * 0.98, -0.25, 0.02]], 8, k % 2 ? ROOTPALE : ROOT, { knob: 0.14, twist: 0.3 }); if (k % 2 === 0) b.at(Math.sin(a) * L * 0.98, 0.88 + Math.cos(a) * L * 0.98, -0.24, null, 1, () => candle(b, 0.16, 0.035)); }
  b.at(0, 1.22, 0, [0.04, 0, 0.07], 1, () => { b.lump(0.72, 0.86, 0.62, 20, { c: '#8a5e34', c2: '#e0b478', s: 'gnd_sand', g: 0.65 }, { n: 0.11 }); b.eye(0.02, 0.24, 0.54, 0, 0.25, 1, 0.2); for (const [x, y, z, q] of [[-0.38, 0.02, 0.46, 0.09], [0.4, -0.02, 0.45, 0.11], [0.3, 0.55, 0.33, 0.08], [-0.3, 0.58, 0.32, 0.07], [0.02, -0.28, 0.56, 0.08]]) b.eye(x, y, z, x, y, 1, q); });
  b.at(0.06, 2.0, 0, [0, 0, 0.1], 1, () => { b.lathe([[0.3, 0], [0.32, 0.03], [0.3, 0.1]], 14, BRASS); for (let k = 0; k < 6; k++) { const a = k * 1.047; b.tube([[Math.cos(a) * 0.3, 0.07, Math.sin(a) * 0.3, 0.045], [Math.cos(a) * 0.35, 0.3, Math.sin(a) * 0.35, 0.008]], 5, BRASS); } });
  for (let k = 0; k < 16; k++) { const a = -0.35 + k / 15 * 3.84, q = rr(b, 1.25, 1.5); b.at(Math.cos(a) * q, 0.12, Math.sin(a) * q * 0.9, null, rr(b, 0.8, 1.3), () => candle(b, rr(b, 0.1, 0.36), rr(b, 0.035, 0.05))); }
  for (let k = 0; k < 9; k++) { const a = 0.35 + k * 0.3, q = rr(b, 1.6, 2.0); b.at(Math.cos(a) * q, 0.14, Math.sin(a) * q * 0.9, [0, Math.atan2(-Math.cos(a), -Math.sin(a)), 0], rr(b, 1, 1.5), () => potato(b, 1, 1)); } for (let k = 0; k < 7; k++) sprout(b, rr(b, -0.9, 0.9), rr(b, 0.7, 1.0), rr(b, 0.3, 0.7), rr(b, 0.3, 0.55));
}
// Beside the way to the throne: a jar of brine on a stump of root among candles.
const avenue = v => b => {
  if (v) { b.lathe([[0.3, -0.05], [0.24, 0.12], [0.22, 0.2], [0.001, 0.21]], 9, ROOT, { rib: [5, 0.12] }); b.at(0, 0.2, 0, null, 1, () => jar(b, 0.18, 0.54, pick(b, ['#d06a10', '#c8480e', '#c88410']), 0.8, { seg: 12 })); }
  for (let k = 0; k < (v ? 6 : 8); k++) { const a = k * 0.9, q = v ? rr(b, 0.32, 0.45) : k ? rr(b, 0.1, 0.32) : 0; b.at(Math.cos(a) * q, 0, Math.sin(a) * q, null, 1.25, () => candle(b, v ? rr(b, 0.08, 0.24) : rr(b, 0.14, 0.44), rr(b, 0.035, 0.055))); }
  b.lathe([[0.5, 0], [0.34, 0.02], [0.001, 0.026]], 12, { ...WAX, c: '#a89468', c2: '#e0cc98', e: 0.08 });
};
function throne(b) {                                  // seven metres of somebody's harvest, on three broad steps of packed root
  b.sink = 1.5; const STEP = { c: '#241812', c2: '#7c5c3e', s: 'bark', g: 0.85 };
  [[4.1, 0, 0.24], [3.45, 0.24, 0.26], [2.85, 0.5, 0.26]].forEach(([R, y, h], q) => { b.at(0, y, 0.25, null, 1, () => { b.lathe([[R, -0.05], [R * 1.01, h * 0.5], [R * 0.985, h * 0.9], [R * 0.95, h], [R * 0.6, h * 1.02]], 34, STEP, { rib: [17, 0.035] }); for (let k = 0; k < 9; k++) { const a = -0.1 + k * 0.42 + q * 0.2, p = []; for (let i = 0; i <= 6; i++) { const t = a + i * 0.085; p.push([Math.cos(t) * R * 0.99, h * 0.55 + Math.sin(i * 1.7 + k) * 0.05, Math.sin(t) * R * 0.99, 0.1 + 0.05 * Math.sin(i * 0.52)]); } b.tube(p, 6, k % 3 ? ROOT : ROOTPALE, { knob: 0.12 }); } }); });
  for (let k = 0; k < 9; k++) { const x = -3.4 + k * 0.85; rootTo(b, [x * 0.55, 3.4 - Math.abs(x) * 0.5, -1.9], [x * 1.15, -0.1 + (k % 3) * 1.1, -5.6], 0.34, 0.5, k % 2 ? ROOT : ROOTPALE, { n: 10, wig: 0.45, sag: -0.5, seg: 8 }); }      // the hall holds it up from behind
  b.at(0, 0.76, 0, null, 1.32, () => seat(b));
}
function seat(b) {
   b.at(0, -0.02, 0.1, null, 1, () => { b.lathe([[2.75, 0], [2.62, 0.12], [2.55, 0.16], [2.1, 0.17], [2.05, 0.34], [1.95, 0.38], [0.001, 0.38]], 26, { c: '#3a2a20', c2: '#7a5c40', s: 'bark', g: 0.85 }, { rib: [13, 0.05] }); });
  b.at(0, 0.34, 0.1, null, 1, () => { pumpkin(b, 1.05, 0.52); }); b.at(0, 1.18, 0.35, [0.05, 0, 0], 1, () => b.box(1.15, 0.12, 0.85, { c: '#5a1420', c2: '#9a2a38', s: 'cloth', g: 0.95 }, { b: 0.05 }));
  for (const s of [-1, 1]) { b.at(s * 0.98, 0.36, 0.35, null, 1, () => { b.tube([[0, 0, 0, 0.2], [0, 0.6, 0.02, 0.17], [0, 1.0, 0.1, 0.19]], 9, { c: '#e8e6c8', c2: '#7aa84a', s: 'cloth', g: 0.5 }); b.at(0, 1.22, 0.1, null, 1, () => cabbage(b, 0.42)); }); }
  // the back: a fan of roots and greens round a great artichoke
  const fan = [['leek', 2.7, 0.18], ['carrot', 2.9, 0.33], ['leek', 3.3, 0.2], ['carrot', 3.5, 0.36], ['leek', 3.9, 0.22], ['parsnip', 4.1, 0.36], ['leek', 3.9, 0.22], ['carrot', 3.5, 0.36], ['leek', 3.3, 0.2], ['carrot', 2.9, 0.33], ['leek', 2.7, 0.18]], F = { leek, carrot, corn, parsnip };
  fan.forEach(([n, L, R], k) => { const a = (k - 5) * 0.27; b.at(Math.sin(a) * 0.55, 1.0 + Math.cos(a) * 0.35, -0.5 - Math.abs(k - 5) * 0.02 - (k % 2) * 0.12, [-0.1, 0, -a], 1, () => F[n](b, L, R)); });
  b.at(0, 1.25, -0.42, [-0.12, 0, 0], 1, () => b.lump(0.72, 1.15, 0.26, 16, { c: '#6e2e54', c2: '#c85a9c', s: 'leaf', g: 0.5, e: 0.1 }, { n: 0.05 })); for (let j = 0; j < 5; j++) for (let k = 0; k < 7; k++) { const a = (k - 3 + (j % 2) * 0.5) * 0.36, y = 1.0 + j * 0.34, w = 0.66 * Math.sin(0.6 + j * 0.42); b.blade([[Math.sin(a) * w, y - 0.12, -0.3 + Math.cos(a) * 0.16, 0.12], [Math.sin(a) * w * 1.03, y + 0.14, -0.2 + Math.cos(a) * 0.17, 0.12], [Math.sin(a) * w * 1.05, y + 0.36, -0.14 + Math.cos(a) * 0.14, 0.01]], { c: '#6aa04a', c2: '#d890c8', s: 'leaf', g: 0.6, e: 0.12 }, { fold: 0.3 }); }
  // the crown over it: garlic, and candles
  b.at(0, 4.05, -0.75, null, 1, () => { b.lathe([[0.3, 0], [0.42, 0.06], [0.4, 0.2], [0.34, 0.22]], 14, BRASS); for (let k = 0; k < 7; k++) { const a = k * 0.9; b.at(Math.cos(a) * 0.38, 0.26, Math.sin(a) * 0.38, null, 1, () => { onion(b, 0.1, { c: '#b8a888', c2: '#f4ead2', g: 0.45, s: 'skin' }); }); } b.at(0, 0.2, 0, null, 2, () => candle(b, 0.16, 0.05)); });
  // the heap at its feet, and roots that hold it all
  for (let k = 0; k < 26; k++) { const s = k % 2 ? 1 : -1, a = rr(b, 0.55, 1.65), q = rr(b, 1.55, 2.35), x = Math.sin(a) * q * s, z = Math.cos(a) * q * 0.9, y = 0.3 + (2.35 - q) * 0.45, u = b.r(); b.at(x, y, z, [rr(b, -0.5, 0.5), rr(b, 0, 6), rr(b, -0.5, 0.5)], 1, () => { if (u < 0.22) turnip(b, rr(b, 0.2, 0.3)); else if (u < 0.36) pumpkin(b, rr(b, 0.24, 0.4)); else if (u < 0.5) cabbage(b, rr(b, 0.28, 0.38)); else if (u < 0.62) b.at(0, 0, 0, [1.4, 0, 0], 1, () => carrot(b, 0.8, 0.1)); else if (u < 0.72) onion(b, 0.17); else potato(b, 1.6, 1); }); }
  for (let k = 0; k < 6; k++) { const s = k % 2 ? 1 : -1; rootTo(b, [s * rr(b, 1.5, 2.3), rr(b, 1.8, 3.0), -1.6], [s * rr(b, 2.0, 3), 0, rr(b, -0.2, 1.4)], 0.22, 0.07, k % 3 ? ROOT : ROOTPALE, { n: 12, wig: 0.3, sag: -0.4, seg: 7 }); }
  for (let k = 0; k < 12; k++) { const s = k % 2 ? 1 : -1; b.at(s * rr(b, 0.9, 2.0), 0.34, rr(b, 1.05, 1.6), null, rr(b, 1.2, 1.8), () => candle(b, rr(b, 0.1, 0.34), 0.04)); }
  for (const s of [-1, 1]) { b.at(s * 2.35, 0.1, 1.05, null, 1, () => jar(b, 0.3, 0.95, '#b4d020', 1.2, { seg: 14 })); }
}
// ------------------------------------------------------------------ lamps
function candles(b) { b.sink = 4; b.at(0, 1.72, 0, null, 1, () => { b.box(0.62, 0.05, 0.3, OAK, { b: 0.01 }); for (const s of [-1, 1]) b.at(s * 0.2, -0.24, -0.1, null, 1, () => { b.box(0.035, 0.26, 0.05, IRON); b.at(0, 0.2, 0.09, [0.75, 0, 0], 1, () => b.box(0.03, 0.03, 0.26, IRON)); }); for (const [x, s] of [[-0.19, 0.95], [0.02, 1.2], [0.2, 0.85]]) b.at(x, 0.05, rr(b, -0.03, 0.05), null, s, () => bottle(b, rr(b, 0.24, 0.32))); for (let k = 0; k < 4; k++) b.tube([[rr(b, -0.28, 0.28), 0.03, 0.15, 0.018], [rr(b, -0.28, 0.28), -rr(b, 0.08, 0.2), 0.16, 0.005]], 4, WAX); }); }
function brinelamp(b) {                               // a jar the roots carried off, held out from the wall
  b.sink = 4; b.at(0, 1.5, 0.12, [0.06, 0, 0.05], 1, () => jar(b, 0.23, 0.6, '#9ad628', 1.9, { seg: 13 }));
  for (let k = 0; k < 5; k++) { const s = (k - 2) / 2, a = 1.57 - s * 1.5, p = []; for (let i = 0; i <= 10; i++) { const t = i / 10, u = Math.min(1, t / 0.55), v = Math.max(0, (t - 0.55) / 0.45), hug = u * u * (3 - 2 * u), y = 3.3 - Math.abs(s) * 0.35 - hug * 1.3 - v * 0.62, q = 0.27 - v * v * 0.12; p.push([s * 0.75 * (1 - hug) + Math.cos(a + v * 0.9) * q * hug + Math.sin(t * 6 + k) * 0.05 * (1 - hug), y, -0.35 * (1 - hug) + (0.12 + Math.sin(a + v * 0.9) * q) * hug, 0.085 - 0.06 * t]); } b.tube(p, 6, k % 2 ? ROOT : ROOTPALE, { knob: 0.12 }); }
}

export const MODELS = {
  shelf: [b => shelf(b, 1), b => shelf(b, 1), b => shelf(b, 0.72)], tun: [tun], barrel: [barrel(0), barrel(1), barrel(0)], spudcrate: [spudcrate], sack: [sack(0), sack(1)], hamrack: [hamrack, hamrack], candlefloor: [candlefloor, candlefloor], bricks: [bricks(0), bricks(1)],
  knee: [knee(0), knee(1)], spudheap: [spudheap, spudheap], brokenjar: [brokenjar], sprouts: [sprouts(0), sprouts(1), sprouts(0)], stray: [stray], straw: [straw, straw], rubble: [rubble(0), rubble(1)], shelfruin: [shelfruin, shelfruin], tunruin: [tunruin], crushed: [crushed], nest: [nest], avenue: [avenue(1), avenue(0)], press: [press], column: [column], mound: [mound], spudfall: [spudfall], vat: [vat], shrine: [shrine], throne: [throne], candles: [candles, candles], brinelamp: [brinelamp],
  solid: [], rib: [], greatroot: [],                                  // (rib: root_cellar-view.js grows each one to fit its place)
};
export { OAK, DARKOAK, IRON, STONE, BRINE };
