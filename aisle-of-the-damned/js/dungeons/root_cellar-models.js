// The Root Cellar's props, made in code with root_cellar-kit.js. Every model is a list of variants: fn(b) builds one, facing
// +z (into the room), its back at -z, standing on y = 0. js/dungeons/root_cellar.js has their footprints.
import { JAR, FLAME, WET, GLASSJAR, LABEL } from './root_cellar-kit.js';

const OAK = { c: '#4e3322', c2: '#8a6040', s: 'planks', g: 0.8 }, DARKOAK = { c: '#33211a', c2: '#5e4130', s: 'timber', g: 0.85 }, IRON = { c: '#38343a', c2: '#5c565c', s: 'iron', g: 0.55 }, BRASS = { c: '#b08030', c2: '#e0b050', s: 'brass', g: 0.35 };
const WAX = { c: '#cdb888', c2: '#fff0c4', s: 'wax', g: 0.5, e: 0.25 }, GLASS = { c: '#1d3a24', c2: '#3f6a3a', g: 0.12 }, ROPE = { c: '#7d6238', c2: '#a8884e', s: 'cloth' };
export const ROOT = { c: '#6a4c2e', c2: '#a88254', s: 'bark', g: 0.9 }, ROOTPALE = { c: '#8a6c48', c2: '#d8b888', s: 'bark', g: 0.8 }, ROOTROT = { c: '#4e3a26', c2: '#8a6844', s: 'bark', g: 0.8, e: -1 };
export const EARTH = { c: '#3a261a', c2: '#6e4c34', s: 'gnd_soil', g: 1 };
const BRICK = { c: '#4c2a20', c2: '#7c4932', s: 'stone_smooth', g: 0.95 }, STONE = { c: '#4e443c', c2: '#8a7a68', s: 'stone_block', g: 0.9 }, SPUD = [{ c: '#6a4626', c2: '#b98a52', s: 'gnd_sand', g: 0.75 }, { c: '#5e3c24', c2: '#a87446', s: 'gnd_sand', g: 0.75 }, { c: '#7a4a38', c2: '#c0805c', s: 'gnd_sand', g: 0.7 }, { c: '#7a5e30', c2: '#d0a866', s: 'gnd_sand', g: 0.7 }];
const LIQ = ['#8fbe16', '#d0a020', '#e0822a', '#7fae22', '#c4384a', '#b0c028', '#d86a20', '#9a2a5a'];

const PUDDLE = { c: '#6e5c3a', c2: '#a88f60', s: 'wax', g: 0.45, e: 0.03 };      // wax that ran out over the floor
const pick = (b, a) => a[Math.floor(b.r() * a.length) % a.length], rr = (b, a, c) => a + b.r() * (c - a);
/** A jar with something in it. h: height, R: radius, glow. */
export function jar(b, R, h, liq, glow = 0.9, { seg = 9, lid = true, rep = 1 } = {}) {
  b.lathe([[R * 0.86, 0], [R, h * 0.05], [R, h * 0.72], [R * 0.93, h * 0.8], [R * 0.72, h * 0.87], [R * 0.72, h * 0.93]], seg, { c: liq, s: JAR, e: glow, g: 0.08 }, { uv1: true, rep });
  if (lid) { b.lathe([[R * 0.8, h * 0.9], [R * 0.82, h], [R * 0.76, h * 1.02], [0.001, h * 1.03]], seg, pick(b, [IRON, BRASS, { c: '#7a2e22', c2: '#a84432', s: 'cloth', g: 0.9 }])); }
}
/** A jar as big as a man or a cart, to be looked at from close by. level: how high the brine in it stands in the world; n: gherkins round it. */
export function greatJar(b, R, h, liq, glow, level, n, label) {
  b.lathe([[R * 0.80, -0.01], [R * 0.93, h * 0.012], [R * 0.99, h * 0.045], [R, h * 0.09], [R * 0.985, h * 0.12], [R, h * 0.16], [R, h * 0.70], [R * 0.985, h * 0.755], [R * 0.93, h * 0.805], [R * 0.82, h * 0.85], [R * 0.735, h * 0.88], [R * 0.72, h * 0.90], [R * 0.72, h * 0.94]], 40, { c: liq, s: GLASSJAR, e: glow, g: level / 10 }, { uv1: true, rep: n });
  b.lathe([[R * 0.80, -0.01], [R * 0.4, 0.05], [0.001, 0.07]], 24, { c: liq, s: GLASSJAR, e: glow * 0.7, g: level / 10 }, { uv1: true, rep: n });
  b.lathe([[R * 1.012, label[0]], [R * 1.022, label[0] + 0.04], [R * 1.022, label[1] - 0.04], [R * 1.012, label[1]]], 40, { c: '#ffffff', s: LABEL, e: glow * 0.35, g: 0.9 }, { uv1: true, rep: 3 });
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
// A potato for looking at from close by: bulges and hollows worked into its very outline, the skin dark in every hollow.
// dents: [yaw, pitch, depth, how wide (radians)]; mouth: how far it reaches to both sides. Returns where its skin is: (yaw, pitch, out) -> [x, y, z].
const TATER = { c: '#28150c', c2: '#c08c56', s: 'hide', g: 0.7 };
export function tater(b, A, B, C, seg, { dents = [], mouth = 0, n = 0.1, P = TATER } = {}) {
  const o = [rr(b, 0, 6), rr(b, 0, 6), rr(b, 0, 6)], D = dents.map(([y, p, d, r]) => [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p), d, r]);
  const skin = (x, y, z) => {
    let k = 1 + n * (Math.sin(x * 1.9 + o[0]) * Math.sin(y * 2.2 + o[1]) + 0.6 * Math.sin(z * 2.7 + x * 1.3 + o[2])) + n * 0.4 * Math.sin(x * 5.3 + y * 3 + o[1]) * Math.sin(z * 4.7 + o[0]), t = 0.60 + 0.16 * Math.sin(x * 6.7 + o[2]) * Math.sin(y * 5.9 + z * 4.8 + o[0]) + 0.12 * y;
    for (const [dx, dy, dz, d, r] of D) { const a = Math.acos(Math.max(-1, Math.min(1, x * dx + y * dy + z * dz))), g = Math.exp(-a * a / (r * r)), e = Math.exp(-(((a - r * 1.7) / (r * 0.6)) ** 2)); k += d * (0.45 * e - g); t += 0.16 * e - 0.55 * g; }
    if (mouth && z > 0) { const a = Math.atan2(x, z), q = a / mouth, tri = Math.abs(((a * 3.1 + 9.2) % 1) - 0.5) * 2, line = -0.30 + 0.16 * q * q + 0.07 * (tri - 0.5), h = 0.10 * (1 - q * q); if (h > 0) { const g = Math.max(0, Math.min(1, (h + 0.05 - Math.abs(Math.asin(y) - line)) / 0.09)); k -= 0.17 * g; t -= 0.75 * g; } }
    return [k, Math.max(0, Math.min(1.1, t))];
  };
  b.sheet(seg, Math.round(seg * 0.72), (i, j) => { const t = i * 6.28319, p = j * Math.PI, y = -Math.cos(p), q = Math.sin(p), x = Math.cos(t) * q, z = Math.sin(t) * q, [k, w] = skin(x, y, z); return [x * A * k, y * B * k, z * C * k, i * 6.28319 * A, -j * 3.14 * B, w]; }, P, { closed: true });
  return (yaw, pitch, out = 1) => { const x = Math.sin(yaw) * Math.cos(pitch), y = Math.sin(pitch), z = Math.cos(yaw) * Math.cos(pitch), k = skin(x, y, z)[0] * out; return [x * A * k, y * B * k, z * C * k]; };
}
/** An eye with lids of skin round it, heavy ones: droop 0 looks straight out from under it, 0.5 is half asleep. */
function lidded(b, q, yaw, pitch, R, droop = 0.35) {
  b.at(q[0], q[1], q[2], [-pitch, yaw, 0], 1, () => { b.eye(0, 0, R * 0.05, 0, 0, 1, R); const LID = { ...TATER, c: '#4a2c1a', c2: '#c89058' }, lid = (e0, e1, thick) => b.sheet(12, 5, (i, j) => { const a = (i - 0.5) * 3.3, e = e0 + (e1 - e0) * j, r = R * (j === 0 ? 1.02 : j < 0.3 ? thick : 1.14), c = Math.cos(a); return [Math.sin(a) * r * 1.03, c * Math.sin(e) * r, c * Math.cos(e) * r, a * R, e * R, j < 0.1 ? 0.15 : 0.5 + 0.4 * Math.sin(j * 3)]; }, LID); lid(0.75 - droop, 1.9, 1.24); lid(-0.62, -1.7, 1.18); });
}
/** What an old potato puts out in the dark: a thick pale shoot out of its skin, bending up to a light that is not there. */
function shoot(b, q, yaw, L, R, lean = 0.5) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw), o = rr(b, 0, 6), p = []; for (let i = 0; i <= 9; i++) { const t = i / 9, out = L * lean * Math.sin(t * 1.9) * 0.8, w = 0.07 * L * Math.sin(t * 6 + o); p.push([q[0] + dx * (out - 0.06) + dz * w, q[1] + L * (0.18 * t + 0.72 * Math.pow(t, 1.35)), q[2] + dz * (out - 0.06) - dx * w, R * (1.15 - 0.62 * t + (i === 9 ? -0.35 : 0) + 0.12 * Math.sin(i * 2.4))]); }
  b.tube(p, 8, { c: '#8a5a72', c2: '#eef0b4', g: 0.5, e: 0.14, s: 'skin' }, { knob: 0.05 }); const [x, y, z] = p[9];
  for (let k = 0; k < 4; k++) { const a = o + k * 1.57, l = L * 0.13 + 0.06; b.blade([[x, y - 0.05, z, 0.015], [x + Math.cos(a) * l * 0.6, y + l * 0.55, z + Math.sin(a) * l * 0.6, l * 0.36], [x + Math.cos(a) * l * 1.3, y + l * 0.5, z + Math.sin(a) * l * 1.3, 0.005]], { c: '#7a8a3c', c2: '#d4ec84', e: 0.10, s: 'leaf' }); }
  if (L > 0.9) for (const t of [3, 5]) { const c = p[t], a = o + t * 2; b.tube([[c[0], c[1], c[2], R * 0.5], [c[0] + Math.cos(a) * L * 0.1, c[1] + L * 0.08, c[2] + Math.sin(a) * L * 0.1, R * 0.34], [c[0] + Math.cos(a) * L * 0.13, c[1] + L * 0.18, c[2] + Math.sin(a) * L * 0.13, R * 0.1]], 6, { c: '#c0a8a0', c2: '#eef0b4', g: 0.5, e: 0.14, s: 'skin' }); }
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
// (one that has grown: it leans out by `bend`, dark where it comes out of the heap, and no two are of one colour)
const ray = (b, L, R, bend, kind) => {
  const P = kind === 'parsnip' ? { c: '#5c4426', c2: '#f4e2ac', s: 'skin', g: 0.6, e: 0.07 } : { c: pick(b, ['#6a1c06', '#742808', '#5c1a10']), c2: pick(b, ['#ff9a34', '#f47a1c', '#ffae4c']), s: 'skin', g: 0.5, e: 0.10 }, p = []; for (let i = 0; i <= 12; i++) { const t = i / 12; p.push([bend * L * t * t + 0.02 * Math.sin(t * 11), L * t * (1 - 0.18 * Math.abs(bend) * t), -0.1 * t * L * 0.3, Math.max(0.01, R * (0.72 + 0.42 * Math.sin(Math.min(1, t * 4.5) * 1.57) * 1) * Math.pow(1 - t, 0.72) * (1 + 0.05 * Math.sin(i * 2.7)))]); } b.tube(p, 12, P, { knob: 0.05 });
  for (let k = 0; k < 7; k++) { const q = p[2 + k], a = rr(b, 0, 6.28); b.tube([[q[0] + Math.cos(a) * q[3] * 0.9, q[1], q[2] + Math.sin(a) * q[3] * 0.9, 0.014], [q[0] + Math.cos(a) * (q[3] + 0.1), q[1] + 0.05, q[2] + Math.sin(a) * (q[3] + 0.1), 0.004]], 4, P); }
};
const plume = (b, L, R, bend) => {
  const at = t => [bend * L * t * t, L * t * (1 - 0.18 * Math.abs(bend) * t), 0], p = []; for (let i = 0; i <= 7; i++) { const t = i / 7 * 0.6, q = at(t); p.push([...q, R * (1.12 - 0.15 * Math.sin(t * 5))]); } b.tube(p, 10, { c: '#8a8868', c2: '#b4dc7a', s: 'cloth', g: 0.4, e: 0.05 });
  for (let k = 0; k < 9; k++) { const a = k * 0.7, w = R * rr(b, 0.5, 0.75), l = L * rr(b, 0.3, 0.52), [x, y] = at(0.55), out = R * rr(b, 2, 4.2), q = []; for (let i = 0; i <= 5; i++) { const t = i / 5; q.push([x + bend * l * t * 1.2 + Math.cos(a) * (R * 0.5 + out * t * t), y + l * (t * 1.15 - 0.42 * t * t * t), Math.sin(a) * (R * 0.5 + out * t * t), w * (i === 5 ? 0.05 : 1.1 - 0.5 * t)]); } b.blade(q, { c: pick(b, ['#8cc850', '#76b448']), c2: pick(b, ['#2e7a3c', '#3f8a40', '#5a9a3a']), s: 'leaf', g: 0.6, e: 0.08 }); }
};
const carrot = (b, L, R) => { b.tube([[0, 0, 0, R * 0.7], [0, L * 0.08, 0, R], [0.01, L * 0.4, 0, R * 0.78], [0.03, L * 0.75, 0, R * 0.42], [0.06, L, 0, 0.012]], 9, { c: '#e05a12', c2: '#ff9a34', s: 'skin', g: 0.5, e: 0.16 }, { knob: 0.05 }); };
const pumpkin = (b, R, sq = 0.72) => { b.lathe([[0.001, 0.03 * R], [R * 0.6, 0], [R * 0.95, R * sq * 0.4], [R, R * sq * 0.95], [R * 0.8, R * sq * 1.55], [R * 0.4, R * sq * 1.85], [0.001, R * sq * 1.72]], 30, { c: '#8e3c10', c2: '#e88c2c', s: 'skin', g: 0.45 }, { rib: [10, 0.16] }); b.tube([[0, R * sq * 1.7, 0, R * 0.12], [0.03, R * sq * 2, 0, R * 0.08], [R * 0.16, R * sq * 2.25, 0.02, R * 0.07]], 6, { c: '#5a6a2e', c2: '#8a9a50', s: 'bark' }); };
const cabbage = (b, R) => { b.lump(R * 0.7, R * 0.66, R * 0.7, 10, { c: '#5c8a3a', c2: '#c0dc90', s: 'leaf', g: 0.6 }, { n: 0.08 }); for (let k = 0; k < 9; k++) { const a = k * 0.7 + (k > 4 ? 0.35 : 0), up = k > 4 ? 0.75 : 0.3, P = { c: '#3e6a34', c2: '#8ab860', s: 'leaf', g: 0.6 }; b.at(0, 0, 0, [0, a, 0], 1, () => b.sheet(4, 4, (i, j) => { const w = Math.sin((0.15 + j * 0.75) * 3.14) * R * 0.62, x = (i - 0.5) * 2 * w, q = R * (0.42 + j * 0.72); return [x, -R * 0.5 + Math.sin(j * 1.7) * R * up * 1.3 + Math.abs(i - 0.5) * R * 0.22 + Math.sin(i * 12 + j * 9) * 0.03 * R, q - Math.abs(i - 0.5) * R * 0.2, x, -j * R, j]; }, P, { flip: true })); } };
const turnip = (b, R) => { b.lathe([[0.001, -R * 1.5], [R * 0.08, -R * 1.2], [R * 0.3, -R * 0.85], [R * 0.85, -R * 0.45], [R, R * 0.05], [R * 0.75, R * 0.5], [R * 0.2, R * 0.68]], 12, { c: '#e8dcc0', c2: '#8a3a6a', s: 'skin', g: 0.4 }); for (let k = 0; k < 4; k++) { const a = k * 1.6; b.blade([[0, R * 0.6, 0, 0.02], [Math.cos(a) * R * 0.4, R * 1.3, Math.sin(a) * R * 0.4, R * 0.22], [Math.cos(a) * R * 0.9, R * 1.8, Math.sin(a) * R * 0.9, 0.02]], { c: '#4a7a34', c2: '#7cac4c', s: 'leaf' }); } };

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
function candlefloor(b) { for (let k = 0; k < 7; k++) { const a = k * 0.9, q = k ? rr(b, 0.12, 0.34) : 0; b.at(Math.cos(a) * q, 0, Math.sin(a) * q * 0.7, null, rr(b, 0.9, 1.25), () => { if (b.r() < 0.45) bottle(b, rr(b, 0.22, 0.32)); else candle(b, rr(b, 0.08, 0.3), rr(b, 0.035, 0.055), b.r() < 0.85); }); } b.lathe([[0.42, 0.0], [0.3, 0.022], [0.001, 0.03]], 12, PUDDLE); }
const bricks = v => b => { for (let k = 0; k < 9; k++) { const a = rr(b, 0, 6.28), q = Math.sqrt(b.r()) * 0.6; b.at(Math.cos(a) * q, k < 6 ? 0 : 0.06, Math.sin(a) * q * 0.6, [rr(b, -0.35, 0.35) * (k > 5 ? 2 : 0.4), rr(b, 0, 3), rr(b, -0.3, 0.3)], 1, () => b.box(b.r() < 0.4 ? 0.13 : 0.25, 0.08, 0.12, { ...BRICK, k: rr(b, 0.75, 1.15) }, { b: 0.014, warp: 0.02 })); } for (let k = 0; k < 7; k++) b.at(rr(b, -0.7, 0.7), 0.01, rr(b, -0.4, 0.45), [0, rr(b, 0, 3), 0], 1, () => b.lump(0.05, 0.035, 0.045, 5, v ? EARTH : BRICK, { n: 0.2 })); };
const knee = v => b => {
  b.sink = 1.4; const R = 0.42, s = v ? 1 : -1;
  b.tube([[s * 0.5, 3.3, -1.2, R * 0.9], [s * 0.42, 2.95, -0.55, R * 1.05], [s * 0.25, 2.2, -0.02, R * 1.1], [s * 0.05, 1.3, 0.12, R * 1.0], [-s * 0.05, 0.55, 0.15, R * 1.12], [-s * 0.12, 0.1, 0.24, R * 1.45], [-s * 0.15, -0.35, 0.35, R * 1.6]], 12, ROOT, { knob: 0.1, twist: 0.5 });
  for (let k = 0; k < 5; k++) { const a = rr(b, -1.5, 1.5) + (k % 2) * 0.4; rootTo(b, [Math.sin(a) * 0.3 - s * 0.1, 0.5, 0.15 + Math.cos(a) * 0.3], [Math.sin(a) * rr(b, 0.95, 1.5), 0.0, 0.2 + Math.cos(a) * rr(b, 0.7, 1.1)], 0.16, 0.03, ROOT, { n: 6, sag: 0.12, wig: 0.1, seg: 6 }); }
  rootTo(b, [s * 0.9, 3.1, -0.9], [-s * 0.6, 0.02, 0.35], 0.16, 0.08, ROOTPALE, { n: 12, wig: 0.45, seg: 6 });
  for (let k = 0; k < 6; k++) { const y = rr(b, 0.8, 2.3); b.tube([[rr(b, -0.2, 0.4) * s, y, 0.4, 0.03], [rr(b, -0.3, 0.5) * s, y - 0.12, 0.6, 0.018], [rr(b, -0.3, 0.5) * s, y - 0.4, 0.62, 0.005]], 4, ROOTPALE); }
};
// The great root where a room leaves it no way over the floor: out of the wall, along it in an arch, and down on one foot.
// (0: no wall to either side of it: straight out of the rock behind)
const wallroot = side => b => { let s = side;
  b.sink = 1.4; if (!s) { s = 1; bent(b, [[0.5, 3.3, -2.6, 0.4], [0.35, 3.15, -1.2, 0.46], [0.1, 2.5, -0.1, 0.46], [0, 1.45, 0.22, 0.45], [0.06, 0.6, 0.26, 0.54], [0.1, 0.05, 0.3, 0.72], [0.12, -0.4, 0.34, 0.75]], 13, { ...ROOT, c: '#7a5834', c2: '#b48c5a' }, { knob: 0.09, twist: 0.25 }); for (const o of [-1, 1]) bent(b, [[o * 0.9, 3.4, -2.2, 0.14], [o * 0.7, 3.0, -0.8, 0.15], [-o * 0.35, 2.0, 0.45, 0.14], [-o * 0.3, 1.1, 0.62, 0.13], [o * 0.5, 0.12, 0.95, 0.1], [o * 1.0, -0.08, 1.4, 0.03]], 7, ROOTPALE, { knob: 0.13 }); }
  else { bent(b, [[-s * 3.1, 1.9, -2.6, 0.3], [-s * 2.4, 2.8, -1.3, 0.42], [-s * 1.4, 3.15, -0.35, 0.47], [-s * 0.5, 2.5, 0.12, 0.45], [-s * 0.05, 1.45, 0.24, 0.45], [s * 0.06, 0.6, 0.26, 0.54], [s * 0.1, 0.05, 0.3, 0.72], [s * 0.12, -0.4, 0.34, 0.75]], 13, { ...ROOT, c: '#7a5834', c2: '#b48c5a' }, { knob: 0.09, twist: 0.25 });
  for (let k = 0; k < 3; k++) { const o = k * 2.1, e = k * 0.12; bent(b, [[-s * 3.0, 2.0 + e, -2.4, 0.12], [-s * 2.1, 3.2 - e * 2, -1.0 + e, 0.14], [-s * 1.0, 2.9 + Math.sin(o) * 0.4, 0.25 + e, 0.15], [-s * 0.3 + Math.sin(o) * 0.4, 1.9, 0.5 + Math.cos(o) * 0.25, 0.13], [s * 0.2 - Math.sin(o) * 0.45, 0.9, 0.62, 0.12], [s * (0.5 - k * 0.6), 0.08, 1.1 + e, 0.09], [s * (0.9 - k * 0.9), -0.08, 1.6, 0.03]], 7, k === 1 ? ROOTROT : ROOTPALE, { knob: 0.13 }); } }
  for (let k = 0; k < 7; k++) { const a = -1.7 + k * 0.57; rootTo(b, [Math.sin(a) * 0.35, 0.45, 0.28 + Math.cos(a) * 0.3], [Math.sin(a) * rr(b, 1.2, 1.9), -0.05, 0.3 + Math.cos(a) * rr(b, 0.9, 1.5)], 0.17, 0.02, ROOT, { n: 7, sag: 0.14, wig: 0.12, seg: 6 }); b.at(Math.sin(a) * rr(b, 0.8, 1.1), 0, 0.3 + Math.cos(a) * rr(b, 0.7, 1), [rr(b, -0.4, 0.4), a, 0], rr(b, 0.13, 0.28), () => b.lump(1, 0.6, 0.8, 7, EARTH, { n: 0.28 })); }
  if (side) for (let k = 0; k < 7; k++) { const t = rr(b, 0.1, 1), x = -s * (0.4 + t * 1.8), y = 2.4 + t * 0.4; b.tube([[x, y, -0.1 - t * 0.6, 0.035], [x + rr(b, -0.1, 0.1), y - 0.5, 0.1 - t * 0.6, 0.022], [x + rr(b, -0.15, 0.15), y - rr(b, 0.8, 1.4), 0.1 - t * 0.6, 0.005]], 4, ROOTPALE); }
};
// What people (or potatoes) leave on the steps of the throne hall. All of it low and without a footprint: it is there to be fought over.
const offering = v => b => {
  const lights = (x, z, n) => b.at(x, 0, z, null, 1.15, () => { b.lathe([[0.3 + n * 0.02, 0], [0.24, 0.018], [0.001, 0.026]], 20, PUDDLE, { rib: [5 + n % 2, 0.3] }); for (let k = 0; k < n; k++) { const a = k * 1.9, q = k ? rr(b, 0.1, 0.24) : 0; b.at(Math.cos(a) * q, 0, Math.sin(a) * q, null, 1, () => candle(b, rr(b, 0.06, 0.26), rr(b, 0.035, 0.055))); } });
  const ridge = (x0, x1, z, bow, R) => { const p = []; for (let i = 0; i <= 11; i++) { const t = i / 11; p.push([x0 + (x1 - x0) * t, -R * 0.55 + Math.sin(t * 8 + v) * R * 0.18, z + Math.sin(t * 3.14) * bow + Math.sin(t * 7 + v) * 0.09, R * (0.25 + 0.75 * Math.sin(0.2 + t * 2.75))]); } b.tube(p, 8, v % 2 ? { ...ROOT, e: -0.6 } : ROOT, { knob: 0.12, twist: 0.3 }); };
  if (v === 0) { ridge(-1.7, 1.6, -0.45, -0.35, 0.24); b.at(-0.04, 0, 0.0, [0, 0.4, 0.06], 1, () => pumpkin(b, 0.32)); b.at(0.40, 0.17, 0.14, [0.3, 1, 0.5], 1, () => turnip(b, 0.17)); b.at(-0.42, 0.1, 0.2, null, 1.1, () => potato(b, 1, 2)); lights(0.95, 0.15, 6); lights(-0.95, 0.35, 4); }
  if (v === 1) { ridge(-1.5, 1.4, -0.4, 0.3, 0.2); b.at(0.1, 0.22, 0, [0.12, 0.7, 1.5], 1, () => jar(b, 0.23, 0.68, '#a8c81c', 0.85, { seg: 13, lid: false })); b.at(-0.55, 0, 0.35, null, 1, () => b.lathe([[0.72, 0.008], [0.45, 0.022], [0.001, 0.028]], 30, { ...BRINE, e: 0.4 }, { rib: [5, 0.28] })); for (let k = 0; k < 4; k++) b.at(rr(b, -1.0, -0.2), 0.05, rr(b, 0.1, 0.7), [0, rr(b, 0, 6), 0], 1, () => pickle(b)); lights(0.95, 0.3, 5); }
  if (v === 2) { ridge(-1.9, 1.8, 0, 0.45, 0.28); ridge(-0.6, 1.5, 0.35, -0.5, 0.15); for (const [x, z, q] of [[-0.8, 0.62, 1.25], [-0.45, 0.78, 0.9], [0.5, -0.4, 1.1]]) b.at(x, 0.1, z, null, q, () => potato(b, 1, 2)); lights(0.35, 0.75, 7); }
  if (v === 3) { b.lathe([[0.2, 0], [0.42, 0.08], [0.52, 0.2], [0.49, 0.21], [0.38, 0.1], [0.001, 0.08]], 14, { ...OAK, sw: true }); for (let k = 0; k < 6; k++) b.at(Math.cos(k * 1.05) * 0.25, 0.22, Math.sin(k * 1.05) * 0.25, null, 0.95, () => potato(b, 1, k % 2)); for (const [x, z, a] of [[0.55, 0.25, 0.5], [0.45, 0.42, 1.0]]) b.at(x, 0.08, z, [1.5, a, 0], 1, () => carrot(b, 0.75, 0.085)); b.at(-0.6, 0.12, 0.25, null, 1, () => onion(b, 0.14)); lights(-0.75, -0.3, 5); lights(0.8, -0.25, 6); }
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
  b.sink = -9; b.at(0, 0.62, 0, [0.07, 0, -0.09], 1, () => { greatJar(b, 0.9, 2.05, '#94c81c', 1.0, 2.12, 7, [0.52, 1.18]); b.lathe([[0.70, 1.90], [0.76, 1.93], [0.77, 2.06], [0.70, 2.12], [0.001, 2.14]], 26, { c: '#7a2e22', c2: '#a84432', s: 'cloth', g: 0.9 }); });
  for (let k = 0; k < 7; k++) { const o = k * 0.898, big = k % 2 === 0, top = big ? 2.95 : 2.4, p = []; for (let i = 0; i <= 14; i++) { const t = i / 14, y = -0.12 + t * top, a = o + t * t * 1.1 * (big ? 1 : -0.7), q = 0.62 + 1.4 * Math.exp(-(y + 0.12) * 3) + 0.62 * Math.pow(Math.max(0, Math.sin(Math.min(1, t * 1.02) * 3.1)), 0.7); p.push([Math.cos(a) * q, y, Math.sin(a) * q, (big ? 0.27 : 0.17) * (1.05 - 0.92 * Math.pow(t, 2.2)) * (i ? 1 : 0.6)]); } b.tube(p, big ? 9 : 7, big ? (k ? ROOT : { ...ROOT, e: -0.8 }) : ROOTPALE, { knob: 0.12, twist: 0.4 }); }      // a hand: its fingers close over the lid
  b.sink = -0.4; for (let k = 0; k < 4; k++) { const o = k * 1.571, p = []; for (let i = 0; i <= 10; i++) { const t = i / 10, a = o + t * 3; p.push([Math.cos(a) * 0.36 * (1 + t), 2.75 + t * 6.5, Math.sin(a) * 0.36 * (1 + t), 0.34 + 0.12 * t]); } b.tube(p, 8, k ? ROOT : ROOTROT, { knob: 0.1, twist: 0.4 }); }      // and the arm it hangs from, which only eyes on the ground see
  b.sink = -9;
  for (let k = 0; k < 9; k++) { const a = k * 0.7 + rr(b, -0.2, 0.2); rootTo(b, [Math.cos(a) * 1.0, 0.36, Math.sin(a) * 1.0], [Math.cos(a) * rr(b, 1.7, 2.3), -0.02, Math.sin(a) * rr(b, 1.7, 2.3)], 0.19, 0.03, ROOT, { n: 6, sag: 0.12, wig: 0.12, seg: 6 }); }
  for (let k = 0; k < 7; k++) { const a = rr(b, 0, 6.28); b.at(Math.cos(a) * 1.25, 0.16, Math.sin(a) * 1.25, [0, Math.PI / 2 - a, 0], 1.2, () => potato(b, 1, 2)); }
}
function mound(b) {                                   // the potato the others bow to: as big as a cart, halfway out of the floor, and awake
  // what it broke on its way up: the flagstones stand on end round it, earth between them
  b.at(0, -0.06, 0, null, 1, () => b.lump(2.0, 0.36, 1.9, 20, { ...EARTH, c: '#2a1a12', c2: '#6a4630' }, { n: 0.3, half: true }));
  for (let k = 0; k < 9; k++) { const a = k * 0.698 + rr(b, -0.12, 0.12), q = rr(b, 1.75, 2.0); b.at(Math.sin(a) * q, rr(b, 0.06, 0.2), Math.cos(a) * q, [rr(b, 0.32, 0.72), a + rr(b, -0.25, 0.25), rr(b, -0.18, 0.18)], 1, () => b.box(rr(b, 0.7, 1.05), 0.15, rr(b, 0.55, 0.8), { c: '#3c312b', c2: '#7c6a5a', s: 'stone_smooth', g: 0.9, k: rr(b, 0.75, 1.1) }, { b: 0.035, warp: 0.05 })); }
  for (let k = 0; k < 24; k++) { const a = k * 2.4, q = rr(b, 1.2, 2.5), s = q > 2.1 ? rr(b, 0.09, 0.2) : rr(b, 0.2, 0.44); b.at(Math.sin(a) * q, s * 0.3 + (q < 1.7 ? 0.22 : 0), Math.cos(a) * q, [rr(b, -0.6, 0.6), a, rr(b, -0.6, 0.6)], s, () => b.lump(1, 0.72, 0.85, 8, { ...EARTH, c: '#3a2418', c2: '#8a5e40' }, { n: 0.3 })); }
  b.at(0, 1.08, -0.05, [-0.34, 0, 0.27], 1, () => {
    const eyes = [[0.36, 0.40, 0.33, 0.30], [-0.42, 0.30, 0.24, 0.05], [0.98, 0.10, 0.17, 0.4], [-0.98, 0.52, 0.16, 0.35], [0.0, 0.92, 0.15, 0.2], [-1.35, -0.05, 0.13, 0.3]], at = tater(b, 1.58, 1.36, 1.2, 56, { n: 0.15, mouth: 0.72, dents: [...eyes.map(([y, p, R]) => [y, p, 0.10, R * 0.95]), [1.7, 0.5, 0.16, 0.3], [-1.9, 0.3, 0.18, 0.34], [2.7, 0.3, 0.16, 0.36], [0.72, 1.05, 0.09, 0.16], [-0.62, 0.95, 0.10, 0.17], [-0.7, -0.45, 0.07, 0.15], [1.35, -0.25, 0.10, 0.2], [1.5, 1.0, 0.09, 0.2]] });
    for (const [y, p, R, droop] of eyes) lidded(b, at(y, p, 0.985), y, p, R, droop);
    for (let k = 0; k < 6; k++) { const a = -0.5 + k * 0.2 + rr(b, -0.03, 0.03), up = k % 2; b.at(...at(a, up ? -0.20 : -0.36, 0.93), [up ? 2.9 : 0.3, a, 0], 1, () => b.lathe([[0.06, -0.04], [0.055, 0.05], [0.03, rr(b, 0.09, 0.15)], [0.001, 0.16]], 6, { c: '#a88a58', c2: '#f2e2b4', s: 'bone', g: 0.5 })); }      // stumps of root for teeth
    for (const [y, p, L, R] of [[0.72, 1.05, 1.0, 0.085], [-0.62, 0.95, 1.25, 0.10], [1.5, 1.0, 0.9, 0.08], [2.7, 0.9, 1.35, 0.11], [-1.9, 0.75, 1.1, 0.09], [-2.7, 1.15, 1.0, 0.085], [0.1, 1.35, 1.45, 0.10], [1.35, -0.1, 0.5, 0.055], [-0.95, 0.0, 0.42, 0.05]]) shoot(b, at(y, p, 0.97), y, L, R, 0.5 + rr(b, -0.1, 0.15));
    for (let k = 0; k < 16; k++) { const y = rr(b, -3, 3), p = rr(b, -0.7, 0.9), q = at(y, p, 0.985); b.at(q[0], q[1], q[2], null, 1, () => b.lump(rr(b, 0.03, 0.07), rr(b, 0.03, 0.05), rr(b, 0.03, 0.07), 6, { c: '#5a3a24', c2: '#9a6e44', s: 'hide' }, { n: 0.2 })); }      // warts
  });
  for (let k = 0; k < 9; k++) { const a = k * 0.7 + 0.35; rootTo(b, [Math.sin(a) * 1.05, 0.62, Math.cos(a) * 0.95], [Math.sin(a) * rr(b, 2.1, 2.9), -0.05, Math.cos(a) * rr(b, 2.1, 2.9)], 0.10, 0.02, k % 3 ? ROOTPALE : ROOT, { n: 8, sag: -0.22, wig: 0.14, seg: 6 }); }      // its own roots, torn half out
  for (let k = 0; k < 11; k++) { const a = -1.25 + k * 0.25, q = rr(b, 2.45, 2.8), s = rr(b, 0.8, 1.35); b.at(Math.sin(a) * q, 0.11 * s, Math.cos(a) * q, [0, a + 3.14, 0], s, () => potato(b, 1, b.r() < 0.5 ? 1 : 0)); }      // the congregation, and the light they brought
  for (const [x, z] of [[-1.5, 1.75], [1.65, 1.6], [2.3, 0.4], [-2.3, 0.5], [0.15, 2.35]]) b.at(x, 0.02, z, null, 1.15, () => { b.lathe([[0.34, 0], [0.24, 0.03], [0.001, 0.04]], 10, PUDDLE); for (let k = 0; k < 5; k++) { const a = k * 1.3; b.at(Math.cos(a) * (k ? 0.17 : 0), 0.02, Math.sin(a) * (k ? 0.15 : 0), null, 1, () => candle(b, rr(b, 0.1, 0.36), rr(b, 0.035, 0.055))); } });
}
const spudfall = v => b => {                          // the wall gave way and the harvest came through. Three of them: one middling, one giant, one low and wide
  const [W, H, D, N] = [[1.8, 2.3, 1.75, 150], [2.25, 3.15, 1.95, 210], [2.1, 1.55, 1.6, 120]][v], z0 = -0.9; b.sink = 1.2; b.at(0, -0.1, z0, null, 1, () => b.lump(W, H + 0.1, D, 20, EARTH, { n: 0.2, half: true }));
  // (laid out evenly over the face, great ones at the foot and small ones on top; only here and there the earth looks through)
  for (let k = 0; k < N; k++) { const a = -1.5 + 3 * ((k * 0.61803 + 0.37) % 1), up = (k + 0.5) / N * 0.985, e = Math.asin(up), c = Math.cos(e), s = (1.95 - 0.95 * up) * [0.62, 1, 1.3][k % 3 === 1 ? 0 : k % 5 ? 1 : 2] * rr(b, 0.9, 1.12), g = 0.97 + rr(b, -0.03, 0.05); b.at(Math.sin(a) * c * W * g, up * H * g, Math.cos(a) * c * D * g + z0, [0, a * 0.8, 0], s, () => potato(b, 1, k % 3 ? 0 : 1, 7)); }
  // what rolled on over the floor
  b.at(rr(b, -0.3, 0.3), -0.05, D + z0 + 0.45, null, 1, () => b.lump(W * 0.72, 0.17, 0.95, 12, EARTH, { n: 0.28, half: true })); for (let k = 0; k < 34; k++) { const t = Math.pow(b.r(), 1.5), a = rr(b, -0.8, 0.8) * (0.8 + t * 0.7), s = rr(b, 1.5, 1.9) * (1 - 0.55 * t) * (k % 3 ? 1 : 0.65); b.at(Math.sin(a) * W * 0.95 + a * t * 0.5, 0.10 * s + (1 - t) * 0.08, z0 + D * (0.55 + 0.45 * Math.cos(a)) + t * 1.75, null, s, () => potato(b, 1, k % 3 ? 0 : 1, 7)); }
  const n = v === 1 ? 18 : 12; for (let k = 0; k < n; k++) { const a = -1.5 + k * 3 / (n - 1); b.at(Math.sin(a) * W * rr(b, 0.95, 1.12), Math.cos(a) * H + 0.25, z0 - 0.05, [rr(b, -0.4, 0.4), rr(b, -0.3, 0.3), -a], v === 1 ? 1.5 : 1.25, () => b.box(0.28, 0.12, 0.22, { ...BRICK, k: rr(b, 0.8, 1.1) }, { warp: 0.03 })); }
  for (let k = 0; k < 5; k++) { const a = -1.0 + k * 0.5 + rr(b, -0.15, 0.15); bent(b, [[Math.sin(a) * W * 0.7, H + 0.7, z0 - 0.3, 0.08], [Math.sin(a) * W * 0.8, H * Math.cos(a * 0.8) * 0.95 + 0.15, z0 + 0.35, 0.075], [Math.sin(a * 1.1 + 0.16) * W * 0.98, H * 0.66, z0 + D * 0.8, 0.06], [Math.sin(a * 1.25 - 0.1) * W * 1.05, H * 0.3, z0 + D * 1.02, 0.035], [Math.sin(a * 1.3 + 0.05) * W * 1.08, H * 0.12, z0 + D * 1.1, 0.012]], 6, k % 2 ? ROOT : ROOTPALE, { knob: 0.12 }); }
  for (let k = 0; k < 9; k++) { const a = rr(b, -1, 1), e = rr(b, 0.3, 1.2); sprout(b, Math.sin(a) * Math.cos(e) * W, Math.sin(e) * H + 0.05, Math.cos(a) * Math.cos(e) * D + z0, rr(b, 0.3, 0.6)); }
};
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
  b.at(0, 1.06, -0.08, null, 1, () => { tater(b, 0.24, 0.28, 0.2, 18, { n: 0.1, dents: [[0, 0.3, 0.08, 0.3], [2.2, 0.4, 0.12, 0.4]] }); b.eye(0, 0.07, 0.19, 0, 0.2, 1, 0.075); b.eye(-0.13, -0.02, 0.15, -0.6, 0, 0.8, 0.04); b.eye(0.14, 0.02, 0.14, 0.7, 0.05, 0.75, 0.045); b.at(0, 0.23, 0, null, 1, () => { b.lathe([[0.12, 0], [0.13, 0.05], [0.11, 0.06]], 10, BRASS); for (let k = 0; k < 5; k++) { const a = k * 1.257; b.tube([[Math.cos(a) * 0.12, 0.04, Math.sin(a) * 0.12, 0.02], [Math.cos(a) * 0.14, 0.13, Math.sin(a) * 0.14, 0.004]], 4, BRASS); } }); });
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
  b.at(0, 1.22, 0, [0.04, 0, 0.07], 1, () => { const on = tater(b, 0.74, 0.9, 0.64, 36, { n: 0.12, dents: [[0.03, 0.27, 0.08, 0.26], [1.2, 0.5, 0.14, 0.3], [-1.3, 0.1, 0.13, 0.32], [2.6, 0.3, 0.16, 0.4], [0.6, 1.0, 0.1, 0.2]] }); lidded(b, on(0.03, 0.27, 0.99), 0.03, 0.27, 0.21, 0.22); for (const [y, L] of [[0.6, 0.6], [-1.3, 0.75], [2.4, 0.8]]) shoot(b, on(y, 0.95, 0.97), y, L, 0.05); for (const [x, y, z, q] of [[-0.38, 0.02, 0.46, 0.09], [0.4, -0.02, 0.45, 0.11], [0.3, 0.55, 0.33, 0.08], [-0.3, 0.58, 0.32, 0.07], [0.02, -0.28, 0.56, 0.08]]) b.eye(x, y, z, x, y, 1, q); });
  b.at(0.06, 2.0, 0, [0, 0, 0.1], 1, () => { b.lathe([[0.3, 0], [0.32, 0.03], [0.3, 0.1]], 14, BRASS); for (let k = 0; k < 6; k++) { const a = k * 1.047; b.tube([[Math.cos(a) * 0.3, 0.07, Math.sin(a) * 0.3, 0.045], [Math.cos(a) * 0.35, 0.3, Math.sin(a) * 0.35, 0.008]], 5, BRASS); } });
  for (let k = 0; k < 16; k++) { const a = -0.35 + k / 15 * 3.84, q = rr(b, 1.25, 1.5); b.at(Math.cos(a) * q, 0.12, Math.sin(a) * q * 0.9, null, rr(b, 0.8, 1.3), () => candle(b, rr(b, 0.1, 0.36), rr(b, 0.035, 0.05))); }
  for (let k = 0; k < 9; k++) { const a = 0.35 + k * 0.3, q = rr(b, 1.6, 2.0); b.at(Math.cos(a) * q, 0.14, Math.sin(a) * q * 0.9, [0, Math.atan2(-Math.cos(a), -Math.sin(a)), 0], rr(b, 1, 1.5), () => potato(b, 1, 1)); } for (let k = 0; k < 7; k++) sprout(b, rr(b, -0.9, 0.9), rr(b, 0.7, 1.0), rr(b, 0.3, 0.7), rr(b, 0.3, 0.55));
}
// A brick arch that stood in front of the wall, half of it pulled down by a root as thick as a man. Cold light falls on it from a grating (root_cellar-view.js).
function archfall(b) {
  b.sink = 1.3; const W = 1.42, H = 2.15, B = { ...BRICK, c: '#5a3222', c2: '#9a5c3e' }, brick = (x, y, z, rx, ry, rz, w = 0.42) => b.at(x, y, z, [rx, ry, rz], 1, () => b.box(w, 0.17, rr(b, 0.40, 0.50), { ...B, k: rr(b, 0.62, 1.12) }, { b: 0.022, warp: 0.03 }));
  for (const [s, top] of [[-1, H], [1, 0.95]]) { b.at(s * W, 0, 0.05, null, 1, () => b.box(0.72, 0.26, 0.74, STONE, { b: 0.04 })); for (let y = 0.26, k = 0; y < top; y += 0.185, k++) for (const q of k % 2 ? [-0.15, 0.15] : [0]) brick(s * W + (q ? q : 0) + rr(b, -0.015, 0.015) + (s > 0 ? (y * 0.05) : 0), y, 0.04, 0, rr(b, -0.05, 0.05), s > 0 ? -0.06 * y : rr(b, -0.015, 0.015), q ? 0.28 : 0.6); if (s < 0) b.at(s * W, H, 0.05, null, 1, () => b.box(0.74, 0.17, 0.68, STONE, { b: 0.04 })); }
  // what still stands of the ring: past the top it hangs on by habit
  for (let k = 0; k < 13; k++) { const a = 3.05 - k * 0.165, late = Math.max(0, k - 8) * 0.06; for (const q of [0, 1]) { if (q && k > 10) continue; const R = W + q * 0.34 - 0.02; b.at(Math.cos(a) * R, H + 0.17 + Math.sin(a) * R * 0.98 - late, 0.04 + late * 0.8, [late * 0.8, 0, a - Math.PI / 2 - late * 0.6], 1, () => b.box(q ? 0.29 : 0.25, 0.31, 0.46, { ...B, k: rr(b, 0.65, 1.15) }, { b: 0.025, warp: 0.02 })); } }
  // the root: over the shoulder of it, down through the gap, and its fingers in the floor
  bent(b, [[1.9, 3.75, -1.3, 0.50], [1.62, 3.3, -0.45, 0.50], [1.18, 2.72, 0.16, 0.46], [0.86, 2.0, 0.40, 0.42], [0.98, 1.2, 0.52, 0.40], [1.22, 0.5, 0.72, 0.36], [1.30, -0.1, 1.05, 0.26]], 13, { ...ROOT, c: '#7a5834', c2: '#b48c5a' }, { knob: 0.09, twist: 0.35 });
  bent(b, [[2.05, 3.2, -1.0, 0.22], [1.45, 2.85, 0.2, 0.22], [0.52, 2.45, 0.48, 0.19], [0.15, 2.95, 0.38, 0.15], [-0.55, 3.50, 0.36, 0.12], [-1.15, 2.95, 0.42, 0.10], [-1.30, 2.2, 0.46, 0.07], [-1.12, 1.55, 0.44, 0.02]], 9, ROOT, { knob: 0.13, twist: 0.4 });
  bent(b, [[1.75, 2.5, -0.7, 0.17], [1.55, 1.6, 0.35, 0.17], [0.95, 0.9, 0.86, 0.14], [0.35, 0.25, 0.86, 0.11], [-0.35, 0.03, 1.05, 0.06], [-0.9, -0.05, 1.2, 0.02]], 8, ROOT, { knob: 0.13, twist: 0.4 });
  for (let k = 0; k < 6; k++) { const a = 0.1 + k * 0.52; rootTo(b, [1.25 + Math.cos(a) * 0.2, 0.34, 0.75 + Math.sin(a) * 0.15], [1.25 + Math.cos(a) * rr(b, 0.8, 1.25), -0.03, 0.75 + Math.sin(a) * rr(b, 0.7, 1.1)], 0.15, 0.025, k % 2 ? ROOT : ROOTPALE, { n: 6, sag: 0.1, wig: 0.12, seg: 6 }); }
  for (let k = 0; k < 20; k++) { const u = rr(b, -0.5, 1.7), z = rr(b, 0.35, 1.45); b.at(u, k < 13 ? 0.0 : 0.13, k < 13 ? z : rr(b, 0.35, 0.85), [rr(b, -0.35, 0.35), rr(b, 0, 6), rr(b, -0.35, 0.35)], 1, () => b.box(rr(b, 0.2, 0.42), 0.15, rr(b, 0.18, 0.3), { ...B, k: rr(b, 0.5, 1.05) }, { b: 0.025, warp: 0.05 })); }
  b.at(1.02, 2.12, 0.78, [0, 0.1, 0], 1, () => { b.lump(0.2, 0.17, 0.12, 10, ROOTPALE, { n: 0.14 }); b.eye(0, 0.02, 0.09, 0, 0.1, 1, 0.095); });
  for (let k = 0; k < 5; k++) sprout(b, rr(b, -0.9, 0.5), 0.02, rr(b, 0.1, 0.5), rr(b, 0.25, 0.5));
}
// What a hall has to show, one for every stretch of it: set into a hollow of the wall (root_cellar-view.js pushes the wall back there), nothing in the way.
const nook = v => b => {
  b.sink = 4; const W = 0.98, H = 1.45, B = { ...BRICK, c: '#5a3222', c2: '#92563a' }, deep = v > 3;
  const block = (x, y, z, w, h, d, k = 1, rz = 0) => b.at(x, y, z, [0, rr(b, -0.03, 0.03), rz], 1, () => b.box(w, h, d, { ...B, k: k * rr(b, 0.65, 1.1) }, { b: 0.018, warp: 0.015 }));
  if (!deep) {                                         // its frame: two piers and a ring of brick, proud of the wall
    for (const s of [-1, 1]) for (let y = 0, k = 0; y < H; y += 0.178, k++) block(s * (W + 0.13), y, 0.02, k % 2 ? 0.27 : 0.36, 0.165, 0.42);
    for (let k = 0; k <= 13; k++) { const a = 3.14159 * k / 13; b.at(Math.cos(a) * (W + 0.13), H + 0.06 + Math.sin(a) * (W + 0.13), 0.02, [0, 0, a - Math.PI / 2], 1, () => b.at(0, -0.15, 0, null, 1, () => b.box(0.235, 0.30, 0.44, { ...B, k: rr(b, 0.75, 1.25) }, { b: 0.02 }))); }
    b.at(0, 0.0, 0.10, null, 1, () => b.box(W * 2 + 0.6, 0.12, 0.46, STONE, { b: 0.035 })); }
  if (v === 0) {                                       // bricked up in a hurry; two bricks are out, and somebody is looking through
    b.at(0, 0.12, -0.42, null, 1, () => b.box(1.9, 2.2, 0.03, { ...BRINE, e: 0.75 }));
    for (let y = 0.12, row = 0; y < H + W; y += 0.178, row++) { const half = y < H ? W : Math.sqrt(Math.max(0, W * W - (y - H + 0.08) ** 2)); for (let x = -W - (row % 2) * 0.17; x < W; x += 0.345) { const a = Math.max(-half, x), c = Math.min(half, x + 0.335); if (c - a < 0.07) continue; const m = (a + c) / 2, hole = Math.hypot((m - 0.12) * 0.9, y - 1.36) < 0.30 || Math.hypot(m + 0.55, y - 0.62) < 0.15 || (Math.abs(m - 0.7) < 0.12 && Math.abs(y - 1.9) < 0.08); if (!hole) block(m, y, -0.18 + rr(b, -0.02, 0.03), c - a, 0.165, 0.2, 0.8); } }
    b.at(0.12, 1.45, -0.33, null, 1, () => { b.lump(0.36, 0.30, 0.17, 14, { c: '#5a3a22', c2: '#b0844e', s: 'hide', g: 0.75 }, { n: 0.12 }); b.eye(0.0, 0.02, 0.10, 0, 0.05, 1, 0.155); }); b.at(-0.52, 0.72, -0.31, null, 1, () => b.eye(0, 0, 0, 0.1, 0.2, 1, 0.07));
    for (let k = 0; k < 5; k++) b.at(rr(b, -0.5, 0.6), 0.0, rr(b, 0.35, 0.75), [rr(b, -0.2, 0.2), rr(b, 0, 6), rr(b, -0.2, 0.2)], 1, () => b.box(0.32, 0.15, 0.2, { ...B, k: rr(b, 0.6, 1) }, { b: 0.02, warp: 0.03 })); }
  if (v === 1) { for (const [y, n] of [[0.42, 4], [1.02, 4], [1.62, 3]]) { b.at(0, y, -0.22, null, 1, () => b.box(1.92 - (y > 1.5 ? 0.12 : 0), 0.06, 0.42, OAK, { b: 0.012 })); for (let k = 0; k < n; k++) b.at((k - (n - 1) / 2) * 0.42 + rr(b, -0.05, 0.05), y + 0.06, -0.22, null, 1, () => jar(b, rr(b, 0.12, 0.17), rr(b, 0.3, 0.44), LIQ[(k * 3 + Math.round(y * 5)) % LIQ.length], rr(b, 0.8, 1.3), { seg: 11 })); }      // somebody's best preserves, and a light left on for them
    b.at(-0.55, 0.12, 0.05, null, 1.25, () => bottle(b, 0.28)); b.at(0.62, 0.12, 0.06, null, 1.1, () => bottle(b, 0.32)); b.at(0.40, 0.12, 0.10, null, 1, () => candle(b, 0.12, 0.05)); b.at(0, 2.5, 0.2, null, 0.95, () => { b.hang = b.top(0.3); braid(b, 6); b.hang = null; }); }
  if (v === 2) {                                       // a fist through the back wall. It has found a ham
    for (let k = 0; k < 11; k++) { const a = k * 0.571; b.at(Math.cos(a) * 0.72, 1.32 + Math.sin(a) * 0.62, -0.33 + rr(b, 0, 0.15), [rr(b, -0.5, 0.5), rr(b, -0.6, 0.6), a + rr(b, -0.4, 0.4)], 1, () => b.box(0.36, 0.17, 0.22, { ...B, k: rr(b, 0.6, 1) }, { b: 0.02, warp: 0.03 })); }
    b.at(0, 1.3, -0.45, null, 1, () => b.lump(0.75, 0.66, 0.10, 14, { ...EARTH, c: '#1a100a', c2: '#3a2618' }, { n: 0.15 }));
    bent(b, [[0.1, 1.5, -0.7, 0.32], [0.02, 1.42, -0.2, 0.29], [-0.03, 1.28, 0.2, 0.27], [0, 1.05, 0.40, 0.25]], 12, { ...ROOT, c: '#7a5834', c2: '#b48c5a' }, { knob: 0.1 });
    for (let k = 0; k < 5; k++) { const a = -1.1 + k * 0.55, x = Math.sin(a) * 0.34; bent(b, [[x * 0.4, 1.1, 0.38, 0.12], [x * 1.1, 1.02, 0.56, 0.115], [x * 1.25, 0.78, 0.66, 0.095], [x * 0.9, 0.55, 0.60, 0.07], [x * 0.5, 0.48, 0.48, 0.02]], 8, k % 2 ? ROOTPALE : ROOT, { knob: 0.14 }); }
    b.at(0, 0.92, 0.42, [0.1, 0.4, 0.15], 1.25, () => ham(b, 1)); for (let k = 0; k < 9; k++) b.at(rr(b, -0.9, 0.9), 0.0, rr(b, 0.3, 0.8), [rr(b, -0.25, 0.25), rr(b, 0, 6), rr(b, -0.25, 0.25)], 1, () => b.box(rr(b, 0.18, 0.33), 0.15, 0.2, { ...B, k: rr(b, 0.55, 1) }, { b: 0.02, warp: 0.03 }));
    for (const x of [-0.74, 0.76]) for (let k = 0; k < 3; k++) b.at(x + rr(b, -0.1, 0.1), 0.12, 0.12 + rr(b, -0.05, 0.1), null, 1.25, () => candle(b, rr(b, 0.1, 0.34), rr(b, 0.04, 0.055))); }
  if (v === 3) {                                       // the drain: bars, and behind them the brine is in up to the knee
    b.at(0, 0.12, -0.44, null, 1, () => b.box(1.9, 2.2, 0.03, { c: '#0a0d06', c2: '#1c2410', g: 0.9 })); b.at(0, 0.12, -0.28, null, 1, () => b.box(1.92, 0.5, 0.30, { ...BRINE, e: 0.85 }));
    for (let k = -3; k <= 3; k++) { const x = k * 0.27, top = H + Math.sqrt(Math.max(0, W * W - x * x)); if (k === 1) bent(b, [[x, 0.1, -0.05, 0.036], [x + 0.05, 0.8, 0.02, 0.036], [x + 0.22, 1.25, 0.16, 0.034], [x + 0.10, 1.7, 0.02, 0.034], [x, top, -0.05, 0.036]], 7, IRON); else b.tube([[x, 0.1, -0.05, 0.036], [x, top * 0.5, -0.05, 0.036], [x, top, -0.05, 0.036]], 7, IRON); } for (const y of [0.75, 1.62]) b.at(0, y, -0.05, null, 1, () => b.box(1.94, 0.07, 0.05, IRON));
    b.at(-0.35, 0.70, -0.2, [0.2, 0.5, 0.5], 1.7, () => pickle(b)); b.at(0.55, 0.68, -0.2, [0, 2, -0.3], 1.5, () => pickle(b)); b.eye(0.47, 1.32, -0.22, 0, 0, 1, 0.09); b.eye(0.66, 1.28, -0.24, 0, 0, 1, 0.07); b.at(0.56, 1.28, -0.34, null, 1, () => b.lump(0.26, 0.2, 0.13, 10, { c: '#3a3a1c', c2: '#7a7a3a', s: 'hide' }, { n: 0.14 }));
    b.sheet(4, 7, (i, j) => { const x = (i - 0.5) * 0.42, t = j; return [x * (1 + t * 0.5), 0.125 * (1 - Math.pow(Math.min(1, t * 2.2), 2)) + 0.012, 0.28 + t * 0.95, i, t, t]; }, { ...BRINE, e: 0.7 }); b.at(0.05, 0, 1.25, null, 1, () => b.lathe([[0.62, 0.006], [0.4, 0.014], [0.001, 0.018]], 24, { ...BRINE, e: 0.45 }, { rib: [5, 0.25] })); }
  if (deep) {                                          // no more brick: a burrow in the earth with a rim of root, and in it a family, by the light it has stolen
    b.at(0, 1.05, -0.62, null, 1, () => b.lump(1.05, 1.0, 0.12, 18, { ...EARTH, c: '#120b08', c2: '#2c1c14' }, { n: 0.1 }));
    for (let k = 0; k < 4; k++) { const p = [], R = 1.02 + k * 0.10, o = k * 1.7; for (let i = 0; i <= 18; i++) { const a = -0.5 + i / 18 * 4.14, q = R * (1 + 0.06 * Math.sin(a * 4 + o)); p.push([Math.cos(a) * q, Math.max(-0.05, 1.02 + Math.sin(a) * q * 1.02), 0.02 + 0.10 * Math.sin(a * 3 + o) + (k % 2) * 0.12, (0.20 - k * 0.028) * (0.7 + 0.3 * Math.sin(a * 2 + o)) * Math.min(1, 0.3 + Math.min(i, 18 - i) * 0.35)]); } b.tube(p, 8, k % 2 ? ROOTPALE : ROOT, { knob: 0.13, twist: 0.5 }); }
    for (const [x, y, q, e] of [[-0.42, 0.42, 2.4, 0.10], [0.35, 0.36, 2.0, 0.08], [0.02, 0.92, 2.7, 0.14], [-0.5, 1.12, 1.5, 0.065], [0.55, 0.98, 1.6, 0.07]]) b.at(x, y, -0.30 - (y > 0.8 ? 0.1 : 0), null, 1, () => { b.lump(0.15 * q, 0.125 * q, 0.10 * q, 11, { c: '#5a3a22', c2: '#b0844e', s: 'hide', g: 0.75 }, { n: 0.13 }); b.eye(0, 0.02 * q, 0.095 * q, 0, 0.1, 1, e); });
    if (v === 5) { b.at(0.02, 0.02, 0.18, [0, 0.4, 0.1], 1, () => jar(b, 0.2, 0.52, '#a8d020', 1.6, { seg: 13 })); b.at(-0.35, 0.09, 0.3, [0, 1, 0.1], 1.4, () => pickle(b)); } else for (let k = 0; k < 6; k++) b.at(rr(b, -0.5, 0.5), 0, rr(b, 0.12, 0.35), null, 1.25, () => candle(b, rr(b, 0.1, 0.36), rr(b, 0.038, 0.055)));
    for (let k = 0; k < 5; k++) rootTo(b, [rr(b, -0.9, 0.9), 0.15, 0.05], [rr(b, -1.3, 1.3), -0.03, rr(b, 0.6, 1.0)], 0.09, 0.02, k % 2 ? ROOT : ROOTPALE, { n: 6, wig: 0.15, seg: 6 }); }
};
// Where a drain in the floor ends: an iron grate in a stone ring, the brine under it.
export function drain(b) { b.lathe([[0.62, -0.02], [0.60, 0.035], [0.44, 0.04], [0.42, -0.02]], 20, STONE); b.at(0, -0.02, 0, null, 1, () => b.lathe([[0.43, 0.012], [0.001, 0.014]], 18, { ...BRINE, e: 0.9 })); for (let k = -3; k <= 3; k++) { const x = k * 0.115, l = Math.sqrt(0.43 * 0.43 - x * x); b.at(x, 0.0, 0, null, 1, () => b.box(0.035, 0.03, l * 2, IRON, { b: 0.006 })); } b.at(0, 0.0, 0, null, 1, () => b.box(0.84, 0.034, 0.05, IRON, { b: 0.006 })); }
// Beside the way to the throne: a jar of brine on a stump of root among candles.
const avenue = v => b => {
  if (v) { b.lathe([[0.3, -0.05], [0.24, 0.12], [0.22, 0.2], [0.001, 0.21]], 9, ROOT, { rib: [5, 0.12] }); b.at(0, 0.2, 0, null, 1, () => jar(b, 0.18, 0.54, pick(b, ['#d06a10', '#c8480e', '#c88410']), 0.8, { seg: 12 })); }
  for (let k = 0; k < (v ? 6 : 8); k++) { const a = k * 0.9, q = v ? rr(b, 0.32, 0.45) : k ? rr(b, 0.1, 0.32) : 0; b.at(Math.cos(a) * q, 0, Math.sin(a) * q, null, 1.25, () => candle(b, v ? rr(b, 0.08, 0.24) : rr(b, 0.14, 0.44), rr(b, 0.035, 0.055))); }
  b.lathe([[0.5, 0], [0.34, 0.02], [0.001, 0.026]], 12, PUDDLE);
};
function throne(b) {                                  // seven metres of somebody's harvest, on three broad steps of packed root
  b.sink = 1.5; const STEP = { c: '#241812', c2: '#7c5c3e', s: 'bark', g: 0.85 };
  [[4.1, 0, 0.24], [3.45, 0.24, 0.26], [2.85, 0.5, 0.26]].forEach(([R, y, h], q) => { b.at(0, y, 0.25, null, 1, () => { b.lathe([[R, -0.05], [R * 1.01, h * 0.5], [R * 0.985, h * 0.9], [R * 0.95, h], [R * 0.6, h * 1.02]], 34, STEP, { rib: [17, 0.035] }); for (let k = 0; k < 9; k++) { const a = -0.1 + k * 0.42 + q * 0.2, p = []; for (let i = 0; i <= 6; i++) { const t = a + i * 0.085; p.push([Math.cos(t) * R * 0.99, h * 0.55 + Math.sin(i * 1.7 + k) * 0.05, Math.sin(t) * R * 0.99, 0.1 + 0.05 * Math.sin(i * 0.52)]); } b.tube(p, 6, k % 3 ? ROOT : ROOTPALE, { knob: 0.12 }); } }); });
  for (let k = 0; k < 9; k++) { const x = -3.4 + k * 0.85; rootTo(b, [x * 0.55, 3.4 - Math.abs(x) * 0.5, -1.9], [x * 1.15, -0.1 + (k % 3) * 1.1, -8.8], 0.34, 0.62, k % 2 ? ROOT : ROOTPALE, { n: 14, wig: 0.5, sag: -0.5, seg: 9 }); }      // the hall holds it up from behind
  b.at(0, 0.76, 0, null, 1.32, () => seat(b));
}
function seat(b) {
   b.at(0, -0.02, 0.1, null, 1, () => { b.lathe([[2.75, 0], [2.62, 0.12], [2.55, 0.16], [2.1, 0.17], [2.05, 0.34], [1.95, 0.38], [0.001, 0.38]], 26, { c: '#3a2a20', c2: '#7a5c40', s: 'bark', g: 0.85 }, { rib: [13, 0.05] }); });
  // the chair itself: one great pumpkin with its front and top cut away. Low in front, arms at the sides, a high back; inside it is dark, with a red cushion
  { const sm = (a, c, v) => { const t = Math.max(0, Math.min(1, (v - a) / (c - a))); return t * t * (3 - 2 * t); }, high = a => { const c = Math.cos(a); return 0.62 + 0.62 * sm(0.80, 0.45, c) + 1.45 * sm(-0.25, -0.85, c) + 0.05 * Math.sin(a * 9); }, wide = (a, y) => (y < 0.5 ? 0.86 + 0.52 * Math.sin(y / 0.5 * 1.571) : 1.38 - 0.10 * Math.pow(y - 0.5, 1.4)) * (1 - 0.075 * Math.pow(Math.abs(Math.cos(a * 8)), 5)), at = (a, y, inn) => { const R = wide(a, y) - inn; return [Math.sin(a) * R, y, Math.cos(a) * R * 0.92 - 0.2 * Math.max(0, y - 0.9)]; };
    b.at(0, 0.34, 0.05, null, 1, () => {
      b.sheet(64, 12, (i, j) => { const a = i * 6.28319, y = high(a) * j; return [...at(a, y, 0), a * 1.3, -y, 0.12 + 0.88 * Math.min(1, y / 1.15) - 0.45 * Math.pow(Math.abs(Math.cos(a * 8)), 5)]; }, { c: '#5e1e08', c2: '#f08a28', s: 'skin', g: 0.42 }, { closed: true, flip: true });
      b.sheet(64, 2, (i, j) => { const a = i * 6.28319, y = high(a); const q = at(a, y, j * 0.17); return [q[0], q[1] + Math.sin(j * 3.14) * 0.035, q[2], a, j * 0.17, 1 - j * 0.5]; }, { c: '#b8601c', c2: '#ffc45c', s: 'skin', g: 0.5, e: 0.10 }, { closed: true, flip: true });
      b.sheet(48, 7, (i, j) => { const a = i * 6.28319, y = high(a) * (1 - j) + 0.42 * j; return [...at(a, y, 0.17 + j * 0.05), a, y, 1 - j * 1.0]; }, { c: '#1c0803', c2: '#6e2c0c', s: 'skin', g: 0.7 }, { closed: true, flip: true });
      const CLOTH = { c: '#3a0a12', c2: '#96222e', s: 'cloth', g: 0.95 }; b.at(0, 0.55, 0.12, null, 1, () => b.lump(1.0, 0.17, 0.92, 22, CLOTH, { n: 0.03 })); b.at(0, 1.55, -0.92, [-0.2, 0, 0], 1, () => { b.lump(0.66, 0.82, 0.13, 18, { ...CLOTH, c2: '#7e1c28' }, { n: 0.03 }); for (const [x, y] of [[0, 0.42], [-0.26, 0.12], [0.26, 0.12], [0, -0.2]]) b.at(x, y, 0.12, null, 1, () => b.lump(0.045, 0.045, 0.03, 6, BRASS, { n: 0 })); });
      for (const s of [-1, 1]) { const q = at(s * 0.98, high(0.98), 0.08); b.at(q[0], q[1] + 0.17, q[2], [0, s * 0.6, 0], 1, () => cabbage(b, 0.33)); }
    });
    // the frame of the back: two old roots that come up beside it, cross over the king's head and end in horns
    for (const s of [-1, 1]) { bent(b, [[s * 2.0, -0.3, -0.5, 0.34], [s * 1.72, 0.7, -0.62, 0.3], [s * 1.62, 1.8, -0.86, 0.26], [s * 1.12, 2.85, -1.05, 0.23], [s * 0.2, 3.45, -1.08 - s * 0.12, 0.2], [-s * 0.6, 3.95, -1.05, 0.16], [-s * 1.0, 4.5, -0.95, 0.1], [-s * 1.12, 4.95, -0.8, 0.02]], 11, s > 0 ? ROOT : { ...ROOT, c: '#7a5834', c2: '#b48c5a' }, { knob: 0.1, twist: 0.4 }); bent(b, [[s * 2.2, -0.2, -0.2, 0.16], [s * 1.9, 0.9, -0.5, 0.15], [s * 1.42, 1.9, -0.66, 0.13], [s * 1.5, 2.6, -1.0, 0.1], [s * 0.85, 3.2, -0.88, 0.07], [s * 0.3, 3.3, -0.85, 0.02]], 7, ROOTPALE, { knob: 0.13 }); }
    // what grows out behind it, long and short, leaning away from the middle
    [['plume', -1.62, 2.1, 0.17], ['ray', -1.32, 2.5, 0.27], ['plume', -1.05, 3.0, 0.2], ['ray', -0.78, 2.9, 0.33], ['ray', -0.5, 3.7, 0.28, 1], ['plume', -0.27, 3.5, 0.2], ['ray', 0.02, 3.35, 0.32], ['plume', 0.3, 3.8, 0.21], ['ray', 0.55, 3.2, 0.34], ['ray', 0.82, 3.3, 0.27, 1], ['plume', 1.08, 2.8, 0.2], ['ray', 1.35, 2.6, 0.29], ['plume', 1.6, 2.2, 0.16]].forEach(([k, a, L, R, pale], i) => b.at(Math.sin(a) * 0.85, 1.15 + Math.cos(a) * 0.55, -1.25 - (i % 2) * 0.22, [-0.08, 0, -a], 1, () => k === 'ray' ? ray(b, L * rr(b, 0.9, 1.08), R, a * rr(b, 0.08, 0.2), pale ? 'parsnip' : '') : plume(b, L * rr(b, 0.9, 1.05), R, a * rr(b, 0.1, 0.24))));
  }
  // the crown where the roots cross: garlic, and candles
  b.at(0, 3.62, -0.98, null, 1.25, () => { b.lathe([[0.3, 0], [0.44, 0.06], [0.42, 0.2], [0.35, 0.22]], 16, BRASS); for (let k = 0; k < 7; k++) { const a = k * 0.9; b.at(Math.cos(a) * 0.4, 0.27, Math.sin(a) * 0.4, null, 1, () => { onion(b, 0.1, { c: '#b8a888', c2: '#f4ead2', g: 0.45, s: 'skin' }); }); } for (let k = 0; k < 3; k++) b.at((k - 1) * 0.16, 0.12, (k % 2) * 0.1, null, 1.7, () => candle(b, k === 1 ? 0.2 : 0.13, 0.045)); });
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
  knee: [knee(0), knee(1)], spudheap: [spudheap, spudheap], brokenjar: [brokenjar], sprouts: [sprouts(0), sprouts(1), sprouts(0)], stray: [stray], straw: [straw, straw], rubble: [rubble(0), rubble(1)], shelfruin: [shelfruin, shelfruin], tunruin: [tunruin], crushed: [crushed], nest: [nest], avenue: [avenue(1), avenue(0)], press: [press], column: [column], archfall: [archfall], nook: [0, 1, 2, 3, 4, 5].map(nook), mound: [mound], spudfall: [spudfall(0), spudfall(1), spudfall(2)], wallroot: [wallroot(1), wallroot(-1), wallroot(0)], offering: [0, 1, 2, 3].map(offering), vat: [vat], shrine: [shrine], throne: [throne], candles: [candles, candles], brinelamp: [brinelamp],
  solid: [], rib: [], buttress: [], greatroot: [],                                  // (rib: root_cellar-view.js grows each one to fit its place)
};
export { OAK, DARKOAK, IRON, STONE, BRINE };
