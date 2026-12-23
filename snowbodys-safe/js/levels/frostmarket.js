// Frostmarket: everything beyond the layout. The old town round the square, the rest of the market outside the rails, the strings of bulbs,
// the carousel, and whatever lives here (smoke, neighbours at their windows, one wanted goose).
//
// The light: bake() works out once, on the processor, what every lamp in town does to the ground and to the tops of things, shadows of the
// stalls included. One spot light far above projects that picture, so hundreds of pools of light cost one lamp. The few real point lights
// are only there for the sides of things and for faces. Their number is what the preset allows, so engine.js never has to swap them.
import { ATMO_FN, atmo } from '../render/sky-fog.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, sin = Math.sin, cos = Math.cos;
const WARM = [1, 0.56, 0.22], AMBER = [1, 0.47, 0.14], EMBER = [1, 0.30, 0.07], CANDLE = [1, 0.66, 0.34], ICE = [0.22, 0.66, 1];

// ---------------------------------------------------------------- where things stand (outside the rails the ground is flat at y = 0)

const CAROUSEL = { x: 25, y: 0, z: 0, ry: -PI / 2, rpm: 3 };
const FACING = { w: PI / 2, e: -PI / 2, n: PI, s: 0 };               // which way a house looks when it stands on that side

const HOUSES = [];
const house = (m, x, z, ry, s, tint) => HOUSES.push({ m: 'fm_house_' + m, x, y: 0, z, ry, s, tint });
// tints multiply the painted colour: b is slate blue as it comes, a is grey plaster
const A = { cream: [1.25, 1.12, 0.86], rose: [1.35, 0.78, 0.66], sage: [0.80, 1.02, 0.74], ochre: [1.42, 0.98, 0.48], stone: [0.95, 0.95, 1.0] };
const B = { slate: [1, 1, 1], plum: [2.1, 0.62, 0.72], moss: [0.95, 1.2, 0.66], rust: [3.2, 0.98, 0.42], sand: [3.3, 1.75, 0.72] };
[[-27, 'a', 'rose'], [-19.2, 'b', 'slate'], [-11.6, 'a', 'cream'], [-3.9, 'b', 'rust'], [3.8, 'a', 'sage'], [11.4, 'b', 'sand'], [19.1, 'a', 'ochre'], [26.8, 'b', 'plum']]
  .forEach(([z, m, t], i) => house(m, -27, z, FACING.w, [1, 1.07, 0.97, 1.03, 1.05, 0.98, 1.08, 1][i], t));
[[-26.6, 'b', 'moss'], [-18.9, 'a', 'ochre'], [-11.4, 'b', 'plum'], [11.4, 'a', 'rose'], [18.9, 'b', 'slate'], [26.6, 'a', 'cream']]
  .forEach(([z, m, t], i) => house(m, 28.4, z, FACING.e, [1.03, 1, 1.06, 1, 1.05, 0.98][i], t));
house('a', 39, -7.4, FACING.e, 1.15, 'sage'); house('b', 39, 7.4, FACING.e, 1.2, 'rust');
[[-19.2, 'b', 'sand'], [-11.5, 'a', 'stone'], [-3.8, 'b', 'moss'], [3.9, 'a', 'rose'], [11.6, 'b', 'slate'], [19.3, 'a', 'ochre']]
  .forEach(([x, m, t], i) => house(m, x, -34, FACING.s, [1.04, 1, 1.06, 0.98, 1.05, 1][i], t));
[[-19.2, 'a', 'cream'], [-11.5, 'b', 'plum'], [-3.8, 'a', 'ochre'], [3.9, 'b', 'slate'], [11.6, 'a', 'sage'], [19.3, 'b', 'rust']]
  .forEach(([x, m, t], i) => house(m, x, 34, FACING.n, [1, 1.05, 1.02, 1, 1.06, 0.99][i], t));

const put = (m, x, z, ry, s = 1) => ({ m, x, y: 0, z, ry, s });
const TOWER = put('fm_clock_tower', 32.6, 0, -PI / 2);
const MASTS = [];
for (const z of [-21, -14, -7, 7, 14, 21]) MASTS.push(put('fm_light_mast', -17.6, z, PI / 2), put('fm_light_mast', 17.6, z, -PI / 2));
// The market goes on outside the rails, and small stories happen there.
const DRESSING = [
  ...MASTS,
  // west: three stalls behind the great tree, a bar for whoever is out, a wagon at either end
  put('fm_stall_a', -21.5, -4.7, PI / 2), put('fm_stall_b', -21.7, 0, PI / 2), put('fm_stall_a', -21.5, 4.7, PI / 2),
  put('fm_barrel_bar', -21.9, -15, PI / 2), put('fm_barrel_bar', -21.9, 15, PI / 2),
  put('fm_wagon', -21.7, -20.4, PI / 2), put('fm_wagon', -21.7, 20.4, PI / 2),
  put('lantern_post', -18.9, -7.4, 0.5), put('lantern_post', -18.9, 7.4, -0.5),
  // east, Ember's half: the late delivery. A sleigh dumped by the kerb, crates everywhere, a snowman left to guard them
  put('fm_sleigh', 20.6, -8.6, 2.5), put('fm_crates', 21.2, -12.9, 0.5), put('fm_crates', 19.7, -16.2, -1.2), put('snowman', 19.6, -11.2, -PI / 2),
  put('fm_gift_tower', 22.0, -17.6, -1.1), put('fm_stall_b', 22.4, -22, -PI / 2),
  // east, Frost's half: the after-party. Two bars pushed together, firewood, and a ring of snowmen who have had enough
  put('fm_barrel_bar', 20.8, 10.2, -1.4), put('fm_barrel_bar', 20.6, 13.1, -1.8), put('snowman', 22.7, 10.9, -1.6), put('snowman', 22.5, 12.7, -2.2, 1.1),
  put('snowman', 19.0, 11.8, 1.3, 0.82), put('fm_log_stack', 20.3, 16.6, 1.4), put('fm_gingerbread', 22.0, 19.4, -1.9), put('fm_stall_a', 22.4, 23.4, -PI / 2),
  put('lantern_post', 19.0, -5.4, 0), put('lantern_post', 19.0, 5.4, 0),
  // the streets behind either end
  put('fm_stall_b', -11.6, -28.4, 0), put('fm_stall_a', 0.2, -28.6, 0), put('fm_stall_b', 12, -28.4, 0), put('fm_stall_a', -12, 28.4, PI), put('fm_stall_b', -0.2, 28.6, PI), put('fm_stall_a', 11.6, 28.4, PI),
  put('pine_c', -6.2, -28.6, 0.4, 1.1), put('pine_c', 6.4, -28.8, 2, 1.25), put('pine_c', -6.4, 28.8, 1.2, 1.25), put('pine_c', 6.2, 28.6, 3.3, 1.1),
  put('fm_log_stack', 16.8, -28.7, 0.1), put('fm_crates', -16.8, 28.7, 0.2), put('lantern_post', -16.4, -27.4, -PI / 2), put('lantern_post', 16.4, 27.4, PI / 2),
  put('lantern_post', 3.4, -27.2, -PI / 2), put('lantern_post', -3.4, 27.2, PI / 2),
  // trees where the streets leave the square, so that nobody sees out
  put('pine_a', -25.4, -34.2, 0.4, 1.25), put('pine_b', -23.8, 34.6, 2.1, 1.1), put('pine_b', 25.6, -34, 1.1, 1.15), put('pine_a', 25.2, 34.4, 3, 1.2),
  put('pine_b', 33.8, -13.6, 0.3, 1.1), put('pine_a', 33.6, 13.4, 1.9, 1.2),
  put('snow_pile', 19.8, -24.6, 0.3, 1.2), put('snow_pile', 19.4, 21, 1.7), put('snow_pile', -19.6, -24.4, 1.2, 1.25), put('snow_pile', -19.4, 24.6, 0.4, 1.2), put('snow_pile', 22, 7.6, 0.8), put('snow_pile', 22.4, -5.4, 2.3, 0.9),
];

// Bulbs on a wire: [x0, y0, z0, x1, y1, z1, sag]
const STRINGS = [];
for (const z of [-21, -14, -7, 7, 14, 21]) STRINGS.push([-17.6, 6.4, z, 17.6, 6.4, z, 1.5]);
for (const z of [-14, -7, 7, 14]) STRINGS.push([-17.6, 6.4, z, -11.4, 7.6, 0, 0.9]);      // a fan of them up into the great tree
// Shaded lamps hung from those wires: [string, how far along]. Each throws one clean pool; between the pools the snow stays blue.
const PENDANTS = [[2, 0.30], [2, 0.72], [3, 0.30], [3, 0.72], [1, 0.52], [4, 0.52], [1, 0.11], [4, 0.11], [0, 0.5], [5, 0.5]], DROP = 0.75;
// Pennants along both sides in the colours of whoever lives there: [x, z0, z1, team]
const PENNANTS = [];
for (const x of [-17.6, 17.6]) for (const z of [-21, -14]) PENNANTS.push([x, z, z + 7, 0], [x, -z, -z - 7, 1]);

// ---------------------------------------------------------------- what shines, in each model's own space (front = +Z)
// spill lamps for the bake: [x, y, z, strength, colour, reach, direction x, direction z]. A direction means a window: it shines one way.
const SPILL = {
  stall: [[0, 2.2, 0.25, 2.2, WARM, 7], [-1.15, 2.32, 1.62, 1.5, WARM, 7], [1.15, 2.32, 1.62, 1.5, WARM, 7]],
  wagon: [[-1.18, 1.5, 1.3, 2.4, AMBER, 6, 0, 1], [1.18, 1.5, 1.3, 2.4, AMBER, 6, 0, 1], [-2.36, 1.5, -1.3, 2.4, AMBER, 6, 0, -1], [2.36, 1.5, -1.3, 2.4, AMBER, 6, 0, -1], [-1.77, 1.95, 1.5, 0.8, WARM, 5], [0.59, 1.95, 1.5, 0.8, WARM, 5]],
  ginger: [[-1.32, 0.95, 0, 1.0, AMBER, 5, -1, 0], [1.32, 0.95, 0, 1.0, AMBER, 5, 1, 0], [-0.55, 0.95, -1.1, 1.0, AMBER, 5, 0, -1], [0.45, 0.95, -1.1, 1.0, AMBER, 5, 0, -1], [0.52, 1.25, 1.12, 0.9, AMBER, 5, 0, 1]],
  bar: [[0, 1.9, 0, 1.3, EMBER, 5.5]],
  booth: [[0, 1.75, 1.3, 2.2, WARM, 6, 0, 1], ...[0, 1, 2, 3, 4, 5].map(i => [1.6 * sin(i * PI / 3 + 0.4), 2.4, 1.6 * cos(i * PI / 3 + 0.4), 0.8, WARM, 6])],
  tree: [...[0, 1, 2, 3, 4, 5, 6, 7].map(i => [2.45 * sin(i * PI / 4), 2.3, 2.45 * cos(i * PI / 4), 2.4, CANDLE, 7]), [0, 11.3, 0, 14, CANDLE, 15]],
  fountain: [0, 1, 2, 3, 4, 5, 6, 7].map(i => [1.35 * sin(i * PI / 4), 2.1, 1.35 * cos(i * PI / 4), 0.75, ICE, 7]),
  rail: [[0, 0.62, 0.34, 0.09, WARM, 2.6]],
  mast: [[0, 5.3, 0.55, 9, WARM, 9]],
  lantern: [[0.4, 2.1, 0, 3.4, WARM, 8]],
  houseA: [[-1.3, 1.7, 3.3, 3.2, AMBER, 9, 0, 1], [1.6, 2.4, 3.1, 1.2, AMBER, 7, 0, 1], [0, 4.4, 3.3, 5, AMBER, 13, 0, 1]],
  houseB: [[0.3, 1.6, 3.3, 1.9, AMBER, 8, 0, 1], [2.2, 1.6, 3.3, 1.9, AMBER, 8, 0, 1], [-1.9, 2.1, 3.3, 1.2, AMBER, 7, 0, 1], [0, 4.5, 3.4, 5, AMBER, 13, 0, 1]],
  carousel: [0, 1, 2, 3, 4, 5, 6, 7].map(i => [3.45 * sin(i * PI / 4), 3.7, 3.45 * cos(i * PI / 4), 2.6, WARM, 11]),
};
const SPILL_OF = { fm_stall_a: 'stall', fm_stall_b: 'stall', fm_wagon: 'wagon', fm_gingerbread: 'ginger', fm_barrel_bar: 'bar', fm_ticket_booth: 'booth', fm_great_tree: 'tree', fm_fountain: 'fountain',
  fm_rail: 'rail', fm_light_mast: 'mast', lantern_post: 'lantern', fm_house_a: 'houseA', fm_house_b: 'houseB', fm_carousel: 'carousel' };
// Rough bodies of the things outside, only for their shadows: half width, height, half depth
const BODY = { fm_stall_a: [1.7, 2.6, 1.15], fm_stall_b: [1.7, 2.6, 1.15], fm_wagon: [3, 2.9, 1.1], fm_gingerbread: [1.2, 2.3, 0.95], fm_gift_tower: [1.2, 2.3, 1], fm_crates: [1.2, 1.1, 0.5], fm_sleigh: [1.3, 1.1, 0.6], fm_log_stack: [1.3, 1.1, 0.45],
  fm_barrel_bar: [1.25, 1.15, 0.42], snowman: [0.45, 1.7, 0.45], pine_c: [0.8, 2.4, 0.8], pine_a: [1.2, 6, 1.2], pine_b: [1.1, 7, 1.1], fm_house_a: [3.7, 8, 2.7], fm_house_b: [3.7, 8, 2.7], fm_clock_tower: [2.3, 16, 2.3] };
// Upper windows of the houses, for the neighbours: x, y, z (just in front of the pane), width, height
const PANES = {
  fm_house_a: [[-2.1, 4.42, 2.68, 0.88, 1.09], [0.04, 4.48, 2.68, 0.87, 1.12], [2.18, 4.46, 2.68, 0.85, 1.13], [-2.19, 6.59, 2.88, 0.82, 1.0], [2.2, 6.63, 2.88, 0.83, 1.02]],
  fm_house_b: [[-2.27, 4.67, 2.74, 0.85, 1.25], [-0.1, 4.3, 2.74, 1.19, 1.7], [2.18, 1.62, 2.74, 0.85, 1.15], [0.28, 1.62, 2.74, 0.85, 1.15]],
};

// ---------------------------------------------------------------- the light bake

const HALF = 40;                  // the picture covers this many metres either way
const HIGH = 240;                 // and hangs this high, so that it falls nearly straight down
const PEAK = 5;                   // the brightest it can say

function turn(p, x, z) { const s = sin(p.ry || 0), c = cos(p.ry || 0), k = typeof p.s === 'number' ? p.s : 1; return [p.x + (x * c + z * s) * k, p.z + (-x * s + z * c) * k]; }

function solids(level, things) {
  const out = [];
  const box = (x, z, y0, y1, hx, hz, ry) => out.push({ x, z, y0, y1, hx, hz, s: sin(ry), c: cos(ry), r: Math.hypot(hx, hz) });
  for (const c of level.colliders) c.t === 'cyl' ? out.push({ x: c.x, z: c.z, y0: c.y, y1: c.y + c.h, cyl: c.r, r: c.r }) : box(c.x, c.z, c.y - c.hy, c.y + c.hy, c.hx, c.hz, c.ry || 0);
  for (const p of things) { const b = BODY[p.m]; if (b) box(p.x, p.z, p.y, p.y + b[1] * p.s, b[0] * p.s, b[2] * p.s, p.ry); }
  return out;
}
const inside = (b, x, z) => { const dx = x - b.x, dz = z - b.z; if (b.cyl) return dx * dx + dz * dz < b.cyl * b.cyl; const u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c; return u < b.hx && u > -b.hx && v < b.hz && v > -b.hz; };
// Does b stand between two points?
function blocks(b, x0, y0, z0, x1, y1, z1) {
  let t0 = 0.015, t1 = 0.985; const dy = y1 - y0;
  if (Math.abs(dy) > 1e-6) { let u = (b.y0 - y0) / dy, v = (b.y1 - y0) / dy; if (u > v) { const t = u; u = v; v = t; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 >= t1) return false; } else if (y0 < b.y0 || y0 > b.y1) return false;
  if (b.cyl) {
    const fx = x0 - b.x, fz = z0 - b.z, dx = x1 - x0, dz = z1 - z0, q = dx * dx + dz * dz, h = fx * dx + fz * dz, d = h * h - q * (fx * fx + fz * fz - b.cyl * b.cyl); if (d <= 0 || q < 1e-9) return false;
    const w = Math.sqrt(d); return Math.max(t0, (-h - w) / q) < Math.min(t1, (-h + w) / q);
  }
  const ax = x0 - b.x, az = z0 - b.z, bx = x1 - x0, bz = z1 - z0;
  for (const [s, d, h] of [[ax * b.c - az * b.s, bx * b.c - bz * b.s, b.hx], [ax * b.s + az * b.c, bx * b.s + bz * b.c, b.hz]]) {
    if (d < 1e-9 && d > -1e-9) { if (s > h || s < -h) return false; continue; }
    let u = (-h - s) / d, v = (h - s) / d; if (u > v) { const t = u; u = v; v = t; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 >= t1) return false;
  }
  return true;
}
const hang = (s, u) => [s[0] + (s[3] - s[0]) * u, s[1] + (s[4] - s[1]) * u - s[6] * 4 * u * (1 - u), s[2] + (s[5] - s[2]) * u];

// uvOf: [u0, v0, du/dx, du/dz, dv/dx, dv/dz], how the spot light's picture lies on the ground
function bake(level, things, N, uvOf) {
  const lamps = [], all = solids(level, things);
  for (const p of [...level.props, ...things]) for (const [x, y, z, k, c, reach, nx, nz] of SPILL[SPILL_OF[p.m]] || []) {
    const [wx, wz] = turn(p, x, z), l = { x: wx, y: p.y + y * p.s, z: wz, k, c, reach };
    if (nx !== undefined) { const [ax, az] = turn({ ...p, x: 0, z: 0, s: 1 }, nx, nz); l.nx = ax; l.nz = az; }
    lamps.push(l);
  }
  for (const s of STRINGS) { const n = Math.round(Math.hypot(s[3] - s[0], s[5] - s[2]) / 2.7); for (let i = 0; i < n; i++) { const [x, y, z] = hang(s, (i + 0.5) / n); lamps.push({ x, y, z, k: 1.5, c: WARM, reach: 9 }); } }
  for (const [i, u] of PENDANTS) { const [x, y, z] = hang(STRINGS[i], u); lamps.push({ x, y: y - DROP, z, k: 37, c: WARM, reach: 6.4, cone: true }); }

  const step = HALF * 2 / N, top = new Float32Array(N * N), R = new Float32Array(N * N * 3), at = i => (i + 0.5) * step - HALF;
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) top[k] = level.height(at(i), at(j)) + 0.04;
  const span = (x, z, r, f) => { const i0 = Math.max(0, Math.floor((x - r + HALF) / step)), i1 = Math.min(N - 1, Math.ceil((x + r + HALF) / step)), j0 = Math.max(0, Math.floor((z - r + HALF) / step)), j1 = Math.min(N - 1, Math.ceil((z + r + HALF) / step)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * N + i, at(i), at(j)); };
  for (const b of all) span(b.x, b.z, b.r + 0.7, (k, gx, gz) => { const q = 1 - b.y1 / HIGH; if (b.y1 > top[k] && inside(b, gx * q, gz * q)) top[k] = b.y1; });       // seen from the light, a tall thing leans outwards
  for (const l of lamps) {
    const near = all.filter(b => Math.hypot(b.x - l.x, b.z - l.z) < l.reach + b.r && !(l.y > b.y0 && l.y < b.y1 && inside(b, l.x, l.z))), r2 = l.reach * l.reach;
    span(l.x, l.z, l.reach, (k, gx, gz) => {
      const y = top[k], dy = l.y - y; if (dy < 0.05) return; const q = 1 - y / HIGH, x = gx * q, z = gz * q, dx = x - l.x, dz = z - l.z, h2 = dx * dx + dz * dz; if (h2 > r2) return;
      const d2 = h2 + dy * dy + 0.05, d = Math.sqrt(d2), edge = 1 - h2 / r2; let e = l.k * dy / (d2 * d) * edge * edge;
      if (l.nx !== undefined) e *= Math.max(0, (dx * l.nx + dz * l.nz) / d) * 1.6; if (l.cone) { const q2 = Math.min(1, Math.max(0, (dy / d - 0.64) / 0.2)); e *= q2 * q2 * (3 - 2 * q2); } if (e < 0.003) return;
      for (const b of near) if (b.y1 > y + 0.05 && blocks(b, x, y + 0.03, z, l.x, l.y, l.z)) return;
      R[k * 3] += e * l.c[0]; R[k * 3 + 1] += e * l.c[1]; R[k * 3 + 2] += e * l.c[2];
    });
  }
  // soft edges, then into the light's own frame
  const T = new Float32Array(R.length);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (let e = 0; e < 3; e++) { const k = (j * N + i) * 3 + e; T[k] = (R[i ? k - 3 : k] + 2 * R[k] + R[i < N - 1 ? k + 3 : k]) / 4; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (let e = 0; e < 3; e++) { const k = (j * N + i) * 3 + e, w = N * 3; R[k] = (T[j ? k - w : k] + 2 * T[k] + T[j < N - 1 ? k + w : k]) / 4; }
  const px = new Uint8Array(N * N * 4), [u0, v0, a, b, c, d] = uvOf, det = a * d - b * c;
  for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
    const u = (i + 0.5) / N - u0, v = (j + 0.5) / N - v0, x = (d * u - b * v) / det, z = (a * v - c * u) / det;
    const gi = Math.min(N - 1, Math.max(0, Math.round((x + HALF) / step - 0.5))), gj = Math.min(N - 1, Math.max(0, Math.round((z + HALF) / step - 0.5))), k = (gj * N + gi) * 3;
    for (let e = 0; e < 3; e++) { const w = Math.min(1, R[k + e] / PEAK); px[o + e] = 255 * (w <= 0.0031308 ? w * 12.92 : 1.055 * Math.pow(w, 1 / 2.4) - 0.055) + 0.5; }
    px[o + 3] = 255;
  }
  return px;
}

// ---------------------------------------------------------------- shaders of our own

const HEAD = /* glsl */`uniform float uT, uGust, uLean; uniform vec4 uAtmo[7]; ${ATMO_FN}`;
// Something on a slack wire swings round the line between its ends. s: which way (x, z), how far below that line, a phase of its own
const SWING = /* glsl */`
vec3 swing(vec3 p, vec4 s){
  float a = uGust * (.55 * sin(uT * 1.13 + s.w) + .30 * sin(uT * 2.31 + s.w * 1.7 + (p.x + p.z) * .21) + .12 * sin(uT * 4.7 + (p.x - p.z) * .8)) + uLean * s.x;
  p.xz += s.xy * s.z * sin(a); p.y += s.z * (1. - cos(a)); return p;
}`;
const OUT = /* glsl */`
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

// Every bulb and every halo in town is one of these: a dot of light with a glow round it, always facing you.
const LAMP_V = /* glsl */`
attribute vec4 iP, iC, iS, iM; uniform vec3 uHub, uWin; uniform float uSpin, uPx, uPower, uParty; varying vec2 vQ; varying vec3 vC; varying vec2 vK; ${HEAD} ${SWING}
void main(){
  vec3 p = iP.xyz; float mode = iM.x, ph = iM.y, k = 1.;
  if (mode > 3.5) { float a = uSpin, s = sin(a), c = cos(a); vec2 q = p.xz; p = vec3(q.x * c + q.y * s, p.y, -q.x * s + q.y * c) + uHub; k = .65 + .7 * step(.5, fract(ph * 5. - uT * .9)); }       // the carousel: running lights
  else p = swing(p, iS);
  if (mode > .5 && mode < 1.5) k = .45 + .75 * pow(.5 + .5 * sin(uT * (1.1 + fract(ph * 7.3) * 1.9) + ph * 40.), 1.5);                                                                    // the tree twinkles
  else if (mode > 1.5 && mode < 2.5) { float f = fract(sin(floor(uT * 11. + ph * 9.) * 12.9898) * 43758.5453); k = sin(uT * .5 + ph * 30.) > .2 ? step(.35, f) : 1.; }                       // one with a loose wire
  else if (mode > 2.5 && mode < 3.5) k = .82 + .22 * sin(uT * 7. + ph * 20.) * sin(uT * 11.3 + ph * 9.);                                                                                // embers
  vec3 col = iC.rgb; if (iS.z > 0.) { float run = .55 + .9 * smoothstep(.3, .9, sin(ph * 62. - uT * 7.)); col = mix(col, uWin * dot(iC.rgb, vec3(.6)) * run, uParty); }
  vec3 rel = p - cameraPosition; float d = length(rel); vec2 seen = skSeen(rel, cameraPosition.y);
  k *= uPower * sqrt(seen.x) * sqrt(seen.y);
  float pull = min(iM.z, d * .5); vec3 q = p - rel / max(d, .01) * pull;                                  // a little nearer, so that the wall behind does not cut the glow
  float core = max(iC.w, d * uPx * .9) * step(.0001, iC.w), r = max(iP.w, core * 1.6); vK = vec2(core / r, iM.w * min(1., iC.w > 0. ? (iC.w * iC.w) / (core * core) * 1.5 + .25 : 1.));
  vQ = position.xy; vC = col * k; vec4 v = viewMatrix * vec4(q, 1.); v.xy += position.xy * r; gl_Position = projectionMatrix * v;
  if (k < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;
const LAMP_F = /* glsl */`
varying vec2 vQ; varying vec3 vC; varying vec2 vK;
void main(){
  float r = length(vQ); if (r > 1.) discard; float h = 1. - r; h = h * h * h;
  float core = vK.x > 0. ? smoothstep(vK.x, vK.x * .55, r) : 0.;
  gl_FragColor = vec4(vC * (h * vK.y + core * 5.) + core * vec3(1., .82, .5) * min(vC.r, 1.) * 1.6, 1.); ${OUT}
}`;
const WIRE_V = /* glsl */`
attribute vec4 iS; attribute vec4 side; uniform float uPx; varying vec3 vRel; varying float vY; varying float vA; ${HEAD} ${SWING}
void main(){ vec3 p = swing(position, iS), t = side.xyz; vec3 rel = p - cameraPosition; float d = length(rel); vec3 n = normalize(cross(t, rel));
  float w = max(.011, d * uPx * .7); vA = min(1., .011 / w + .15); p += n * w * side.w; vRel = p - cameraPosition; vY = cameraPosition.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const WIRE_F = /* glsl */`varying vec3 vRel; varying float vY; varying float vA; uniform vec4 uAtmo[7]; ${ATMO_FN}
void main(){ gl_FragColor = vec4(skFog(vec3(.035, .026, .024), vRel, vY), vA); ${OUT} }`;

// Smoke and steam: soft puffs climbing out of one spot and leaning with the wind.
const SMOKE_V = /* glsl */`
attribute vec4 iP, iQ; varying vec2 vQ; varying vec3 vRel; varying vec2 vA; varying float vY, vWarm; uniform vec2 uBlow; ${HEAD}
void main(){
  float life = iQ.x, age = fract(uT / life + iQ.y), t = age * life; vec3 p = iP.xyz; float big = iP.w;
  p.y += iQ.z * life * (1. - exp(-age * 1.6)); p.xz += uBlow * t * (.25 + .75 * age) * (big > .5 ? .55 : .22); p.x += sin(t * .9 + iQ.y * 40.) * big * .3; p.z += cos(t * .7 + iQ.y * 23.) * big * .3;
  float r = big * mix(.35, 1.7, sqrt(age)), a = iQ.y * 6.28 + t * .25; vA = vec2(smoothstep(0., .12, age) * (1. - age) * (1. - age), iQ.y * 17. + t * .07);
  vQ = position.xy; vWarm = iQ.w * (1. - age); vec4 v = viewMatrix * vec4(p, 1.); v.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * r; vRel = p - cameraPosition; vY = cameraPosition.y; gl_Position = projectionMatrix * v;
}`;
const SMOKE_F = /* glsl */`
varying vec2 vQ; varying vec3 vRel; varying vec2 vA; varying float vY, vWarm; uniform vec4 uAtmo[7]; ${ATMO_FN}
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
void main(){
  float r = length(vQ); if (r > 1.) discard; vec2 p = vQ * 2.1 + vA.y; float m = n(p) * .6 + n(p * 2.3 + 7.) * .4;
  float a = smoothstep(1., .1, r + (m - .5) * .9) * vA.x; if (a < .004) discard;
  vec3 c = mix(vec3(.15, .16, .22), vec3(.62, .42, .26), vWarm) * (.75 + .5 * m); gl_FragColor = vec4(skFog(c, vRel, vY), a * .5); ${OUT}
}`;
// Neighbours at their windows: a shape on the blind. They come, they watch, they go.
const FOLK_V = /* glsl */`attribute float seed; varying vec2 vQ; varying float vS; varying vec3 vRel; varying float vY;
void main(){ vQ = position.xy * 2.; vS = seed; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vRel = w.xyz - cameraPosition; vY = cameraPosition.y; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FOLK_F = /* glsl */`varying vec2 vQ; varying float vS; varying vec3 vRel; varying float vY; uniform float uT, uParty; uniform vec4 uAtmo[7]; ${ATMO_FN}
float ell(vec2 p, vec2 r){ return (length(p / r) - 1.) * min(r.x, r.y); }
void main(){
  float s = fract(vS * 7.31), w = uT * (.045 + .03 * s) + vS * 11., come = smoothstep(.05, .35, sin(w * 6.283) + uParty * 1.4), side = s > .5 ? 1. : -1.;
  vec2 p = vQ; p.x += side * (1. - come) * 2.4 + .16 * sin(uT * .6 + vS * 50.); p.y += .35 + .05 * sin(uT * 1.7 + vS * 20.) - uParty * .16 * abs(sin(uT * 6. + vS * 9.));
  float d = min(ell(p - vec2(0., .28), vec2(.27, .36)), ell(p - vec2(0., -.92), vec2(.68, .78)));
  if (s < .28) d = min(d, min(ell(p - vec2(0., .60), vec2(.42, .06)), max(abs(p.x) - .24, abs(p.y - .82) - .22)));          // a tall hat
  else if (s < .55) d = min(d, min(ell(p - vec2(0., .56), vec2(.29, .24)), ell(p - vec2(0., .88), vec2(.10, .12))));       // a bobble hat
  else if (s < .72) { d = min(d, min(ell(p - vec2(-.19, .66), vec2(.09, .19)), ell(p - vec2(.19, .66), vec2(.09, .19)))); }   // that is a cat
  else d = min(d, ell(p - vec2(.05, .62), vec2(.17, .15)));                                                               // a bun
  float a = smoothstep(.05, -.05, d) * .97; if (a < .02) discard; gl_FragColor = vec4(skFog(vec3(.05, .018, .010), vRel, vY), a); ${OUT}
}`;
// Fireworks over the roofs when somebody wins. Shells: where and when; every spark works out the rest.
const SHELLS = 10, SPARKS = 160;
const FIRE_V = /* glsl */`attribute vec4 iD; attribute float idx; uniform vec4 uAt[${SHELLS}]; uniform vec3 uCol[${SHELLS}]; uniform float uSize; varying vec3 vC; ${HEAD}
void main(){
  int i = int(idx + .5); vec4 a = uAt[i]; float t = uT - a.w, up = 1.15; gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; vC = vec3(0.); if (t < 0. || t > 4.4) return;
  vec3 p = a.xyz; float k;
  if (t < up) { float u = t / up - iD.w * .10; if (u < 0. || iD.w > .5) return; float e = 1. - (1. - u) * (1. - u); p = vec3(a.x + sin(u * 9. + iD.x * 3.) * .15, mix(9., a.y, e), a.z); k = (1. - iD.w * 1.8) * .7; vC = vec3(1., .55, .2) * k; }
  else { float s = t - up, e = 1. - exp(-1.7 * s); p += iD.xyz * e * 9.5 * (iD.w > .8 ? .5 : .9 + .15 * iD.w); p.y -= .95 * s * s; k = pow(max(0., 1. - s / (2.2 + iD.w)), 1.4) * (s > 1.1 ? .4 + .9 * step(.45, fract(sin(floor(uT * 15.) + iD.w * 91.) * 43758.5)) : 1.); vC = mix(vec3(1., .93, .8) * 2., uCol[i], smoothstep(0., .35, s)) * k; }
  vec3 rel = p - cameraPosition; vec2 seen = skSeen(rel, cameraPosition.y); vC *= sqrt(seen.x) * seen.y; vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uSize * .75 / -v.z, 2., 40.);
}`;
const FIRE_F = /* glsl */`varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; gl_FragColor = vec4(vC * (pow(1. - r, 2.) * 1.4 + smoothstep(.42, .1, r) * 4.), 1.); ${OUT} }`;

// ---------------------------------------------------------------- the goose

// part: 0 body, 1 neck and head, 2 wing (+x), 3 wing (-x), 4 legs. The shader folds, flaps and stretches them.
function gooseGeometry(THREE) {
  const parts = [], C = (r, g, b) => [r, g, b], white = C(0.80, 0.80, 0.78), grey = C(0.42, 0.42, 0.45), orange = C(0.95, 0.34, 0.04), black = C(0.01, 0.01, 0.012);
  const add = (g, part, col, under) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, c = new Float32Array(n * 3), p = new Float32Array(n).fill(part), nr = g.attributes.normal;
    for (let i = 0; i < n; i++) { const k = under ? 0.62 + 0.38 * Math.min(1, Math.max(0, nr.getY(i) * 0.7 + 0.6)) : 1; c[i * 3] = col[0] * k; c[i * 3 + 1] = col[1] * k; c[i * 3 + 2] = col[2] * k; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('part', new THREE.BufferAttribute(p, 1)); parts.push(g);
  };
  const ball = (x, y, z, rx, ry, rz, a = 14, b = 10) => new THREE.SphereGeometry(1, a, b).scale(rx, ry, rz).translate(x, y, z);
  add(new THREE.LatheGeometry([[0, -0.40], [0.05, -0.37], [0.13, -0.24], [0.175, -0.06], [0.18, 0.08], [0.14, 0.21], [0.07, 0.29], [0, 0.31]].map(([x, y]) => new THREE.Vector2(x, y)), 16).rotateX(PI / 2).scale(1, 1.02, 1).rotateX(0.14).translate(0, 0.37, 0), 0, white, true);
  add(new THREE.ConeGeometry(0.09, 0.2, 8).scale(1.3, 1, 0.45).rotateX(-PI / 2 + 0.5).translate(0, 0.47, -0.42), 0, white);
  const neck = new THREE.CatmullRomCurve3([[0, 0.40, 0.18], [0, 0.55, 0.27], [0, 0.70, 0.24], [0, 0.83, 0.27]].map(v => new THREE.Vector3(...v)));
  add(new THREE.TubeGeometry(neck, 10, 0.048, 10), 1, white, true); add(ball(0, 0.86, 0.30, 0.058, 0.056, 0.082), 1, white);
  add(new THREE.ConeGeometry(0.034, 0.12, 8).rotateX(PI / 2).scale(1, 0.75, 1).translate(0, 0.848, 0.425), 1, orange);
  add(ball(0.048, 0.878, 0.335, 0.012, 0.012, 0.012, 6, 5), 1, black); add(ball(-0.048, 0.878, 0.335, 0.012, 0.012, 0.012, 6, 5), 1, black);
  for (const s of [1, -1]) {
    add(ball(s * 0.30, 0.45, -0.02, 0.25, 0.024, 0.125, 12, 6), s > 0 ? 2 : 3, white); add(ball(s * 0.56, 0.45, -0.05, 0.15, 0.018, 0.085, 10, 6), s > 0 ? 2 : 3, grey);
    add(new THREE.CylinderGeometry(0.013, 0.013, 0.2, 6).translate(s * 0.07, 0.12, 0.02), 4, orange); add(new THREE.CylinderGeometry(0.02, 0.07, 0.022, 5).scale(1, 1, 1.35).translate(s * 0.07, 0.012, 0.06), 4, orange);
  }
  const g = mergeGeometries(parts); for (const p of parts) p.dispose(); return g;
}
const GOOSE = /* glsl */`
{ vec3 g = transformed; float fold = 1. - iPose.x, flap = iPose.y;                                  // iPose: wings out, wing beat, neck forward, legs away
  if (part > 1.5 && part < 3.5) { float s = part < 2.5 ? 1. : -1.; vec3 q = g - vec3(s * .10, .45, .0); float l = abs(q.x), a = flap * (.75 + .5 * l);
    vec3 out_ = vec3(s * l * cos(a), q.y + l * sin(a), q.z), in_ = vec3(s * (.075 + q.y * .9 - .10 * l * l), q.z * .8 + .02 - l * .12, -l * .78 + .10); g = vec3(s * .10, .45, 0.) + mix(out_, in_, fold); }
  else if (part > .5 && part < 1.5) { vec2 q = g.yz - vec2(.42, .20); float w = clamp(length(q) * 2.4, 0., 1.), a = iPose.z * w, s = sin(a), c = cos(a); g.yz = vec2(.42, .20) + vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
  else if (part > 3.5) { vec2 q = g.yz - vec2(.24, .02); float a = -iPose.w * 1.7, s = sin(a), c = cos(a); g.yz = vec2(.24, .02) + vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
  transformed = g; }`;

// ---------------------------------------------------------------- build

export async function build(engine, level, kit) {
  const { THREE } = kit, preset = kit.preset, detail = preset.detail ?? 2, rand = kit.rng ? kit.rng(level.seed + 5) : Math.random;
  const group = new THREE.Group(); group.name = 'frostmarket'; const bin = [];        // bin: what main's clean-up cannot see
  const uT = { value: 0 }, uAtmo = { value: atmo }, uGust = { value: 0.2 }, uLean = { value: 0 }, uPx = { value: 0.001 }, uPower = { value: 1 }, uParty = { value: 0 }, uWin = { value: new THREE.Vector3(1, 1, 1) }, uSpin = { value: 0 };
  const U = { uT, uAtmo, uGust, uLean, uPx, uPower, uParty, uWin, uSpin };
  const own = (geo, mat, order = 0) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; m.renderOrder = order; m.raycast = () => {}; group.add(m); return m; };
  const shader = (vertexShader, fragmentShader, uniforms, o) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, ...uniforms }, transparent: true, depthWrite: false, ...o });
  const flat = (a, n) => new THREE.InstancedBufferAttribute(new Float32Array(a), n);
  const quad = () => { const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.setIndex(q.index); g.setAttribute('position', q.attributes.position); return g; };

  // ---- models: town and dressing in one batch (one draw call a material), and the carousel
  const [town, ride] = await Promise.all([kit.batch([...HOUSES, TOWER, ...DRESSING]), kit.loadProp('fm_carousel')]);
  town.name = 'town'; group.add(town);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  const far = [...HOUSES, TOWER], isHouse = (mesh, i) => { mesh.getMatrixAt(i, m4); const [x, z] = [m4.elements[12], m4.elements[14]]; return far.some(h => Math.abs(h.x - x) < 0.01 && Math.abs(h.z - z) < 0.01); };
  for (const mesh of town.children) {
    // The houses would lay half the court in moon shadow, so only the dressing casts.
    const tall = [], n = mesh.instanceCount; for (let i = 0; i < n; i++) if (isHouse(mesh, i)) tall.push(i);
    if (tall.length === n) mesh.castShadow = false;
    else if (tall.length) mesh.onBeforeShadow = function (...a) { for (const i of tall) this.setVisibleAt(i, false); THREE.BatchedMesh.prototype.onBeforeShadow.apply(this, a); for (const i of tall) this.setVisibleAt(i, true); };
    if (mesh.material.name.startsWith('srf_plaster')) {
      const c = mesh.material.clone(); c.userData.shared = false; mesh.material = c;
      for (let i = 0; i < mesh.instanceCount; i++) { mesh.getMatrixAt(i, m4); const [x, z] = [m4.elements[12], m4.elements[14]], h = HOUSES.find(h => Math.abs(h.x - x) < 0.01 && Math.abs(h.z - z) < 0.01), t = h ? (h.m === 'fm_house_a' ? A : B)[h.tint] : [1, 1, 1]; mesh.setColorAt(i, col.setRGB(...t)); }
    }
  }
  ride.position.set(CAROUSEL.x, CAROUSEL.y, CAROUSEL.z); ride.rotation.y = CAROUSEL.ry; group.add(ride);
  ride.traverse(o => { if (o.isMesh) o.castShadow = false; });
  const spin = ride.getObjectByName('spin');

  // ---- the streets behind: plain gabled blocks with snow on them, so that no gap between the houses shows an empty field
  { const wall = [], wn = [], wc = [], wi_ = [], gp = [], gc = [], shades = [0x75605c, 0x5c6684, 0x8a6b4e, 0x5a6c62, 0x86544e, 0x8d8478].map(h => new THREE.Color(h)), snow = new THREE.Color(0xc9d3ea), pane = new THREE.Color(0xffb866), lit = [];
    // f, w: lamplight from the street climbs the walls
    const block = (x, z, ry, w, d, h, roof, c) => {
      const s = sin(ry), k = cos(ry), at = (a, y, b) => [x + a * k + b * s, y, z - a * s + b * k], dirOf = (a, y, b) => [a * k + b * s, y, -a * s + b * k], W = w / 2, D = d / 2;
      const face = (pts, n, col_) => { const b = wall.length / 3; for (const p of pts) { wall.push(...at(...p)); wn.push(...dirOf(...n)); const f = Math.min(1, p[1] / 8), w = col_ === snow ? 0 : 1 - f; wc.push(col_.r * (1 + w * 1.5), col_.g * (1 + w * 0.8), col_.b * (1 + w * 0.3)); } for (let i = 2; i < pts.length; i++) wi_.push(b, b + i - 1, b + i); };
      face([[-W, 0, D], [W, 0, D], [W, h, D], [0, h + roof, D], [-W, h, D]], [0, 0, 1], c); face([[W, 0, -D], [-W, 0, -D], [-W, h, -D], [0, h + roof, -D], [W, h, -D]], [0, 0, -1], c); face([[W, 0, D], [W, 0, -D], [W, h, -D], [W, h, D]], [1, 0, 0], c); face([[-W, 0, -D], [-W, 0, D], [-W, h, D], [-W, h, -D]], [-1, 0, 0], c);
      const sl = Math.hypot(W, roof), e = 0.45, V = W + e * W / sl, y0 = h - e * roof / sl, F = D + 0.4, t = 0.35; for (const q of [1, -1]) { const n = [q * roof / sl, W / sl, 0], a = [[q * V, y0 + t, F], [q * V, y0 + t, -F], [0, h + roof + t, -F], [0, h + roof + t, F]]; face(q > 0 ? a : [a[1], a[0], a[3], a[2]], n, snow);
        const lip = [[q * V, y0 - 0.1, F], [q * V, y0 + t, F], [0, h + roof + t, F], [0, h + roof - 0.1, F]]; face(q > 0 ? lip : [lip[1], lip[0], lip[3], lip[2]], [0, 0, 1], snow); }
      face([[W * 0.35, h, -D * 0.4 + 0.5], [W * 0.35 + 0.9, h, -D * 0.4 + 0.5], [W * 0.35 + 0.9, h + roof + 1.2, -D * 0.4 + 0.5], [W * 0.35, h + roof + 1.2, -D * 0.4 + 0.5]], [0, 0, 1], c);
      const cols = Math.floor(w / 2.1), rows = Math.floor(h / 2.7); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (rand() < 0.55) { const a = (i - (cols - 1) / 2) * 2, y = 1.3 + j * 2.7, b = gp.length / 3, f = 0.7 + rand() * 0.9; for (const [p, r] of [[-0.42, 0], [0.42, 0], [0.42, 1.2], [-0.42, 1.2]]) { gp.push(...at(a + p, y + r, D + 0.03)); gc.push(pane.r * f, pane.g * f * (0.85 + 0.2 * r), pane.b * f * (0.7 + 0.4 * r)); } lit.push(b, b + 1, b + 2, b, b + 2, b + 3); }
      if (rand() < 0.8) { const b = gp.length / 3, y = h + roof * 0.22, f = 0.6 + rand() * 0.7; for (const [p, r] of [[-0.38, 0], [0.38, 0], [0.38, 1], [-0.38, 1]]) { gp.push(...at(p, y + r, D + 0.03)); gc.push(pane.r * f, pane.g * f, pane.b * f); } lit.push(b, b + 1, b + 2, b, b + 2, b + 3); }
      // timbers across the front and up the gable, a sill of snow at each floor
      const beam = (a0, y0_, a1, y1_, t, c_, out) => { const dx = a1 - a0, dy = y1_ - y0_, l = Math.hypot(dx, dy), ox = -dy / l * t, oy = dx / l * t, z_ = D + out; face([[a0 - ox, y0_ - oy, z_], [a1 - ox, y1_ - oy, z_], [a1 + ox, y1_ + oy, z_], [a0 + ox, y0_ + oy, z_]], [0, 0, 1], c_); };
      if (rand() < 0.6) { const dark = c.clone().multiplyScalar(0.3); for (let j = 1; j <= rows; j++) beam(-W, j * 2.7, W, j * 2.7, 0.12, dark, 0.015); beam(-W, h, W, h, 0.14, dark, 0.015); for (let i = 0; i <= cols; i++) { const a = (i - cols / 2) * 2; beam(a, 0.2, a, h, 0.09, dark, 0.012); } beam(-W * 0.55, h, 0, h + roof * 0.85, 0.09, dark, 0.012); beam(W * 0.55, h, 0, h + roof * 0.85, 0.09, dark, 0.012); }
      else for (let j = 1; j <= rows; j++) beam(-W, j * 2.7 - 0.1, W, j * 2.7 - 0.1, 0.07, snow, 0.02);
    };
    // rounded rectangles of streets, each facing the square, then the slope of the town up towards the city
    for (const [hw, hl, n, lo, hi] of [[46, 50, 31, 6.5, 10], [62, 68, 38, 7.5, 13.5], [82, 88, 44, 9, 18]]) for (let i = 0; i < n; i++) {
      const a = (i + rand() * 0.5) / n * PI * 2, q = Math.pow(Math.pow(Math.abs(sin(a)) / hw, 4) + Math.pow(Math.abs(cos(a)) / hl, 4), -0.25), x = sin(a) * q, z = cos(a) * q;
      if (Math.abs(z) < 5 && x > 30 && x < 50) continue; block(x, z, a + PI + (rand() - 0.5) * 0.35, 7.5 + rand() * 4, 7 + rand() * 3, lo + rand() * (hi - lo), 3 + rand() * 2.2, shades[Math.floor(rand() * shades.length)]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(wn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3)); g.setIndex(wi_); own(g, new THREE.MeshLambertMaterial({ vertexColors: true })).name = 'back streets';
    const p = new THREE.BufferGeometry(); p.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); p.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3)); p.setIndex(lit); own(p, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.25, 1.25, 1.25) })).name = 'back windows'; }

  // ---- glows: each bulb of each model gets its halo. Bulbs are found in the models themselves: islands of glowing triangles
  const L = { p: [], c: [], s: [], m: [] };
  const lamp = (x, y, z, r, c, k, core, { s = [0, 0, 0, 0], mode = 0, ph = rand(), pull = 0.12, halo = 0.5 } = {}) => { L.p.push(x, y, z, r); L.c.push(c[0] * k, c[1] * k, c[2] * k, core); L.s.push(...s); L.m.push(mode, ph, pull, halo); };
  const islands = new Map();
  const glowOf = async name => { if (!islands.has(name)) islands.set(name, findGlow(THREE, await kit.loadProp(name))); return islands.get(name); };
  const everything = [...level.props, ...DRESSING, ...HOUSES, TOWER], v = new THREE.Vector3();
  await Promise.all([...new Set(everything.map(p => p.m))].map(glowOf));
  for (const p of everything) for (const g of islands.get(p.m) || []) {
    const s = p.s ?? 1, [x, z] = turn(p, g.x, g.z), y = p.y + g.y * s, big = g.r > 0.2, c = p.m === 'fm_fountain' ? ICE : p.m === 'fm_barrel_bar' ? EMBER : big ? AMBER : WARM;
    if (p.m === 'fm_great_tree') lamp(x, y, z, 0.34, CANDLE, 0.9, 0, { mode: 1, pull: 0.2 });
    else if (p.m === 'fm_fountain') lamp(x, y, z, 0.7, c, 0.22, 0, { pull: 0.4 });
    else if (p.m === 'fm_barrel_bar') lamp(x, y + 0.1, z, 0.8, c, 0.5, 0, { mode: 3, pull: 0.3 });
    else if (p.m === 'fm_rail') lamp(x, y, z, 0.17, c, 0.6, 0, { pull: 0.06, mode: rand() < 0.04 ? 2 : 0 });
    else if (p.m === 'fm_light_mast' || p.m === 'lantern_post') lamp(x, y, z, 1.5, c, 0.9, 0, { pull: 0.3, mode: p.x === 19 && p.z > 0 ? 2 : 0 });
    else if (p.m === 'fm_clock_tower') lamp(x, y, z, g.r * 2.4, CANDLE, 0.22, 0, { pull: 0.8 });
    else if (/stall/.test(p.m) && y < 1.6) lamp(x, y, z, 0.3, c, 0.15, 0, { pull: 0.1 });       // sweets under glass
    else if (big) lamp(x, y, z, g.r * 2.2, c, 0.16, 0, { pull: 0.5 });
    else lamp(x, y, z, 0.42, c, 0.75, 0, { pull: 0.12 });
  }
  const star = level.props.find(p => p.m === 'fm_great_tree'); lamp(star.x, 10.35, star.z, 2.6, CANDLE, 0.75, 0, { mode: 3, pull: 1.1 });
  for (const g of findGlow(THREE, ride)) lamp(g.x, g.y, g.z, 0.46, WARM, 0.8, 0, { mode: 4, ph: Math.atan2(g.x, g.z) / (PI * 2) + 0.5, pull: 0.15 });

  // ---- strings of bulbs and their wires
  const wp = [], ws = [], wt = [], wi = [];
  const wire = (s, n, amp) => {
    const len = Math.hypot(s[3] - s[0], s[5] - s[2]), ph = rand() * 6.28, dir = [Math.abs(s[5] - s[2]) / len, -(s[3] - s[0]) / len * Math.sign((s[5] - s[2]) || 1)], base = wp.length / 3, a = v.clone(), b = v.clone();
    for (let i = 0; i <= n; i++) { const u = i / n, p = hang(s, u); a.set(...hang(s, Math.max(0, u - 0.01))); b.set(...hang(s, Math.min(1, u + 0.01))).sub(a).normalize();
      for (const e of [-1, 1]) { wp.push(...p); ws.push(dir[0], dir[1], s[6] * 4 * u * (1 - u) * amp, ph); wt.push(b.x, b.y, b.z, e); } if (i < n) { const k = base + i * 2; wi.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
    return { dir, ph };
  };
  const hung = [];
  STRINGS.forEach((s, j) => {
    const len = Math.hypot(s[3] - s[0], s[4] - s[1], s[5] - s[2]), { dir, ph } = wire(s, Math.ceil(len / 1.1), 1), n = Math.round(len / 0.62); hung.push([dir, ph]);
    for (let i = 1; i < n; i++) { const u = i / n, [x, y, z] = hang(s, u), odd = rand(); if (odd < 0.012) continue;                       // somebody has to change that one
      lamp(x, y - 0.07, z, 0.36, j > 5 ? CANDLE : WARM, 0.85, 0.045, { s: [dir[0], dir[1], s[6] * 4 * u * (1 - u), ph], mode: odd > 0.985 ? 2 : 0, ph: i / n, pull: 0, halo: 0.42 }); }
  });
  // the shaded lamps: enamel cones on a short flex, swinging with their wire
  { const parts = [], enamel = new THREE.Color(0x1f5a4c), inner = new THREE.Color(0xffe2b0);
    for (const [j, u] of PENDANTS) {
      const s = STRINGS[j], [x, y, z] = hang(s, u), [dir, ph] = hung[j], swing = [dir[0], dir[1], s[6] * 4 * u * (1 - u) + 0.5, ph];
      const add = (g, c, k) => { g = g.toNonIndexed(); g.deleteAttribute('uv'); g.translate(x, y - DROP, z); const n = g.attributes.position.count, a = new Float32Array(n * 3), w = new Float32Array(n * 4), e = new Float32Array(n).fill(k); for (let i = 0; i < n; i++) { a.set([c.r, c.g, c.b], i * 3); w.set(swing, i * 4); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('iS', new THREE.BufferAttribute(w, 4)); g.setAttribute('hot', new THREE.BufferAttribute(e, 1)); parts.push(g); };
      add(new THREE.LatheGeometry([[0.035, 0.30], [0.05, 0.22], [0.10, 0.19], [0.17, 0.12], [0.40, -0.02], [0.41, -0.05]].map(p => new THREE.Vector2(...p)), 20), enamel, 0);
      add(new THREE.LatheGeometry([[0.40, -0.05], [0.385, -0.02], [0.16, 0.10], [0, 0.14]].map(p => new THREE.Vector2(...p)), 20), inner, 1);
      add(new THREE.CylinderGeometry(0.012, 0.012, DROP - 0.28, 5).translate(0, 0.29 + (DROP - 0.28) / 2, 0), new THREE.Color(0x14100e), 0);
      lamp(x, y - DROP - 0.02, z, 1.05, WARM, 0.6, 0.1, { s: swing, mode: 0, pull: 0, halo: 0.4 });
    }
    const g = mergeGeometries(parts); for (const p of parts) p.dispose(); const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uT, uGust, uLean, uPower });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 iS; attribute float hot; varying float vHot; uniform float uT, uGust, uLean; ${SWING}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = swing(transformed, iS); vHot = hot;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHot; uniform float uPower;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vHot * uPower * vec3(1.9, 1.05, .42);'); };
    m.customProgramCacheKey = () => 'fm pendant'; own(g, m); }
  for (const [x, z0, z1] of PENNANTS) wire([x, 6.0, z0, x, 6.0, z1, 0.75], 8, 1);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('iS', new THREE.Float32BufferAttribute(ws, 4)); wg.setAttribute('side', new THREE.Float32BufferAttribute(wt, 4)); wg.setIndex(wi);
  own(wg, shader(WIRE_V, WIRE_F, {}, { side: THREE.DoubleSide }), 890);
  const lg = quad(); lg.setAttribute('iP', flat(L.p, 4)); lg.setAttribute('iC', flat(L.c, 4)); lg.setAttribute('iS', flat(L.s, 4)); lg.setAttribute('iM', flat(L.m, 4)); lg.instanceCount = L.p.length / 4;
  own(lg, shader(LAMP_V, LAMP_F, { uHub: { value: new THREE.Vector3(CAROUSEL.x, CAROUSEL.y, CAROUSEL.z) } }, { blending: THREE.AdditiveBlending }), 930);

  // ---- pennants
  { const pos = [], nor = [], colr = [], sw = [], tip = [], teams = kit.app?.TEAMS, cream = new THREE.Color(0xf3e6cf);
    for (const [x, z0, z1, team] of PENNANTS) { const s = [x, 6.0, z0, x, 6.0, z1, 0.75], n = 13, ph = rand() * 6.28, main = new THREE.Color(teams ? teams[team].color : team ? 0x2f86d6 : 0xe8542f);
      for (let i = 0; i < n; i++) { const u0 = (i + 0.14) / n, u1 = (i + 0.86) / n, a = hang(s, u0), b = hang(s, u1), um = (u0 + u1) / 2, c = i % 2 ? cream : main;
        for (const [p, u, k] of [[a, u0, 0], [b, u1, 0], [[x, (a[1] + b[1]) / 2 - 0.46, (a[2] + b[2]) / 2], um, 1]]) { pos.push(...p); nor.push(1, 0, 0); colr.push(c.r, c.g, c.b); sw.push(1, 0, 0.75 * 4 * u * (1 - u), ph); tip.push(k, i * 1.7 + ph); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setAttribute('iS', new THREE.Float32BufferAttribute(sw, 4)); g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 2));
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uT, uGust, uLean }); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 iS; attribute vec2 tip; uniform float uT, uGust, uLean; ${SWING}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float w = uGust * sin(uT * 5.3 + tip.y) * .9 + uLean * 1.6; transformed = swing(transformed, iS); transformed.x += tip.x * .46 * sin(w); transformed.y += tip.x * .46 * (1. - cos(w)); }'); };
    m.customProgramCacheKey = () => 'fm pennant'; const mesh = own(g, m); mesh.receiveShadow = false; }

  // ---- smoke from the chimneys, steam from the mulled drinks
  { const P = [], Q = [], from = (x, y, z, size, n, life, rise, warm) => { for (let i = 0; i < n; i++) { P.push(x, y, z, size); Q.push(life * (0.9 + 0.2 * rand()), (i + rand() * 0.6) / n, rise, warm); } };
    const few = detail ? 1 : 0.6;
    HOUSES.forEach((h, i) => { if (i % 3 === 1) { const c = h.m === 'fm_house_a' ? [1.95, 10.5, -0.6] : [1.9, 9.0, -0.9], [x, z] = turn(h, c[0], c[2]); from(x, c[1] * h.s, z, 1.15, Math.round(12 * few), 13, 0.62, 0.25); } });
    for (const p of [...level.props, ...DRESSING]) if (p.m === 'fm_barrel_bar') from(p.x, p.y + 1.5, p.z, 0.24, Math.round(7 * few), 3.4, 0.42, 0.9);
    const g = quad(); g.setAttribute('iP', flat(P, 4)); g.setAttribute('iQ', flat(Q, 4)); g.instanceCount = P.length / 4;
    own(g, shader(SMOKE_V, SMOKE_F, { uBlow: { value: new THREE.Vector2(level.wind.x, level.wind.z) } }), 925); }

  // ---- neighbours
  { const at = [], seeds = [], e = new THREE.Matrix4(), q = new THREE.Matrix4();
    HOUSES.forEach(h => PANES[h.m].forEach(([x, y, z, w, t]) => { if (rand() > 0.42) return; q.makeRotationY(h.ry).setPosition(h.x, h.y, h.z).scale(v.set(h.s, h.s, h.s)); at.push(new THREE.Matrix4().multiplyMatrices(q, e.makeScale(w, t, 1).setPosition(x, y, z))); seeds.push(rand()); }));
    const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('seed', flat(seeds, 1)); const m = new THREE.InstancedMesh(g, shader(FOLK_V, FOLK_F, {}, {}), at.length); at.forEach((a, i) => m.setMatrixAt(i, a)); m.frustumCulled = false; m.renderOrder = 885; m.raycast = () => {}; group.add(m); }

  // ---- fireworks
  const shells = Array.from({ length: SHELLS }, () => new THREE.Vector4(0, 0, 0, -99)), hues = Array.from({ length: SHELLS }, () => new THREE.Vector3(1, 1, 1)); let nextShell = 0, sky;
  { const d = [], id = []; for (let k = 0; k < SHELLS; k++) for (let i = 0; i < SPARKS; i++) { const y = 1 - 2 * (i + 0.5) / SPARKS, a = i * 2.39996 + k, r = Math.sqrt(1 - y * y); d.push(r * cos(a), y, r * sin(a), rand()); id.push(k); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(id.length * 3), 3)); g.setAttribute('iD', new THREE.Float32BufferAttribute(d, 4)); g.setAttribute('idx', new THREE.Float32BufferAttribute(id, 1));
    sky = new THREE.Points(g, shader(FIRE_V, FIRE_F, { uAt: { value: shells }, uCol: { value: hues }, uSize: { value: 900 } }, { blending: THREE.AdditiveBlending })); sky.frustumCulled = false; sky.renderOrder = 932; sky.raycast = () => {}; group.add(sky); }
  let fireUntil = -1;
  const fire = (delay, x, y, z, c) => { const i = nextShell++ % SHELLS; shells[i].set(x, y, z, uT.value + delay); hues[i].set(c.r * 2.6, c.g * 2.6, c.b * 2.6); fireUntil = Math.max(fireUntil, uT.value + delay + 5); };

  // ---- the goose, and the ones that got away
  const FLOCK = 9, geese = (() => {
    const g = gooseGeometry(THREE), pose = flat(new Array((FLOCK + 1) * 4).fill(0), 4); pose.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iPose', pose);
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, emissive: 0x20242c });
    m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; attribute vec4 iPose;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + GOOSE); }; m.customProgramCacheKey = () => 'fm goose';
    const mesh = new THREE.InstancedMesh(g, m, FLOCK + 1); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.raycast = () => {}; group.add(mesh); return { mesh, pose };
  })();
  // Where she likes to sit. ride: on the carousel roof, going round.
  const PERCHES = [{ x: 0, y: 5.58, z: 0, ry: 0, ride: 1.15 }, { x: 16.95, y: 1.0, z: -3.2, ry: -PI / 2 }, { x: -21.4, y: 2.86, z: 0.9, ry: 1.2 }, { x: 16.95, y: 1.0, z: 8.6, ry: -1.2 }, { x: -16.95, y: 1.0, z: -9.4, ry: 1.8 },
    { x: 19.6, y: 1.86, z: -11.2, ry: -PI / 2 }, { x: 0, y: 3.62, z: 0, ry: 0.7 }, { x: 5.4, y: 1.02, z: 24.95, ry: PI }, { x: -5.6, y: 1.02, z: -24.95, ry: 0 }];
  const goose = { at: 0, to: -1, t: 0, stay: 22, from: v.clone(), pos: v.clone(), ry: 0, honk: 0, look: 0 }, flock = { t: -14, a: 0.6, side: 1 };
  const eu = new THREE.Euler(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), tmp = new THREE.Vector3();
  const perch = (p, out) => { if (!p.ride) return out.set(p.x, p.y, p.z); const a = uSpin.value; return out.set(CAROUSEL.x, p.y, CAROUSEL.z); };
  const set = (i, x, y, z, rx, ry, rz, s, a, b, c, d) => { geese.mesh.setMatrixAt(i, m4.compose(tmp.set(x, y, z), qt.setFromEuler(eu.set(rx, ry, rz, 'YXZ')), sc.set(s, s, s))); geese.pose.setXYZW(i, a, b, c, d); };
  const shoo = () => { if (goose.to >= 0) return; let n = goose.at; while (n === goose.at) n = Math.floor(Math.random() * PERCHES.length); goose.to = n; goose.t = 0; goose.from.copy(goose.pos); };
  const moveGeese = dt => {
    const t = uT.value; goose.stay -= dt; if (goose.honk > 0) goose.honk -= dt; else if (Math.random() < dt / 7) goose.honk = 0.7;
    if (goose.to < 0 && goose.stay < 0) shoo();
    if (goose.to >= 0) {
      const p = PERCHES[goose.to], to = perch(p, tmp).clone(), far = to.distanceTo(goose.from), long = 1.2 + far / 9; goose.t += dt / long; const u = Math.min(1, goose.t), e = u * u * (3 - 2 * u), hop = 4 * e * (1 - e) * (1.5 + far * 0.16);
      const ry = Math.atan2(to.x - goose.from.x, to.z - goose.from.z); goose.pos.lerpVectors(goose.from, to, e); goose.pos.y += hop; goose.ry = ry; const out = Math.min(1, Math.min(u, 1 - u) * 9);
      set(0, goose.pos.x, goose.pos.y, goose.pos.z, -0.35 * cos(u * PI) * out, ry, 0, 1.05, out, sin(t * 17) * 0.85, 0.9 * out, out);
      if (u >= 1) { goose.at = goose.to; goose.to = -1; goose.stay = 20 + Math.random() * 25; goose.look = p.ry; }
    } else {
      const p = PERCHES[goose.at]; perch(p, goose.pos); const base = p.ry + (p.ride ? uSpin.value : 0), h = Math.max(0, goose.honk), peck = Math.max(0, sin(t * 0.37) - 0.86) * 7;
      goose.ry = base + 0.5 * sin(t * 0.31) + 0.3 * sin(t * 0.83 + 2);
      set(0, goose.pos.x, goose.pos.y, goose.pos.z, 0, goose.ry, 0.04 * sin(t * 2.1), 1.05, h > 0 ? 0.35 : 0, h > 0 ? 0.5 + 0.4 * sin(t * 26) : 0, h > 0 ? 0.55 : peck * 1.6 + 0.08 * sin(t * 1.9), 0);
    }
    // the others really did go south
    flock.t += dt; if (flock.t > 75) { flock.t = 0; flock.a = Math.random() * 6.28; }
    const on = flock.t > 0 && flock.t < 26; for (let i = 0; i < FLOCK; i++) { if (!on) { set(i + 1, 0, -50, 0, 0, 0, 0, 0.001, 0, 0, 0, 0); continue; }
      const k = Math.ceil(i / 2), s = i % 2 ? 1 : -1, f = (flock.t / 26 - 0.5) * 230 - k * 3.1, w = s * k * 2.6 + sin(t * 0.7 + i) * 0.3, a = flock.a, off = 26;
      set(i + 1, sin(a) * f + cos(a) * (w + off), 41 + 0.6 * sin(t * 0.9 + i * 1.3), cos(a) * f - sin(a) * (w + off), 0, a, 0, 2.3, 1, sin(t * 6.2 + i * 0.8) * 0.7, 0.95, 1); }
    geese.mesh.instanceMatrix.needsUpdate = true; geese.pose.needsUpdate = true;
  };

  // ---- light
  const spot = new THREE.SpotLight(0xffffff, PEAK, 0, Math.atan(HALF / HIGH), 0.06, 0); spot.name = 'town light'; spot.position.set(0, HIGH, 0); spot.target.position.set(0, 0, -0.001);
  group.add(spot, spot.target); spot.updateMatrixWorld(true); spot.target.updateMatrixWorld(true); spot.shadow.updateMatrices(spot);
  const uv = (x, z) => { const p = new THREE.Vector4(x, 0, z, 1).applyMatrix4(spot.shadow.matrix); return [p.x / p.w, p.y / p.w]; }, [o, ex, ez] = [uv(0, 0), uv(10, 0), uv(0, 10)];
  const N = [320, 448, 576, 704][detail], picture = new THREE.DataTexture(bake(level, [...DRESSING, ...HOUSES, TOWER, { m: 'fm_carousel', ...CAROUSEL, s: 1 }], N, [o[0], o[1], (ex[0] - o[0]) / 10, (ez[0] - o[0]) / 10, (ex[1] - o[1]) / 10, (ez[1] - o[1]) / 10]), N, N);
  picture.colorSpace = THREE.SRGBColorSpace; picture.minFilter = picture.magFilter = THREE.LinearFilter; picture.generateMipmaps = false; picture.needsUpdate = true; spot.map = picture; bin.push(picture);
  // the few real ones, most wanted first; both halves always get the same
  const under = PENDANTS.map(([i, u], n) => { const [x, y, z] = hang(STRINGS[i], u); return [x, y - DROP - 0.5, z, 11, WARM, 10]; });
  const glow = [...under.slice(0, 4), [CAROUSEL.x - 2.75, 3.0, 0, 13, WARM, 17], [-14.4, 3.4, 0, 16, CANDLE, 13], ...under.slice(4, 6), ...under.slice(8), ...under.slice(6, 8), [0, 2.4, 0, 5, ICE, 8], [-21, 3.4, 0, 14, WARM, 12]];
  const lights = glow.slice(0, preset.lights).map(([x, y, z, k, c, reach], i) => { const l = new THREE.PointLight(new THREE.Color(...c), k, reach, 2); l.position.set(x, y, z); l.userData.k = k; l.userData.ph = i * 2.4; group.add(l); return l; });

  // ---- every frame
  let gust = 0.2, dip = 0;
  function update(dt, t, state) {
    uT.value += dt; const now = uT.value, storm = engine.fx?.storm || state?.storm || 0, w = level.wind;
    const blow = 0.6 + 0.4 * sin(now * 0.37) * sin(now * 0.23 + 1); gust += (0.13 + 0.10 * blow + storm * 0.5 - gust) * Math.min(1, dt); uGust.value = gust; uLean.value = (w.x * 0.05) * (0.6 + blow) + storm * 0.55;
    const cam = engine.camera; uPx.value = 2 * Math.tan(cam.fov * PI / 360) / (engine.size?.rh || engine.stats?.height || 900); sky.material.uniforms.uSize.value = 1 / uPx.value;
    uSpin.value = (uSpin.value + dt * CAROUSEL.rpm / 60 * PI * 2 * (1 + storm * 1.5)) % (PI * 2); if (spin) spin.rotation.y = uSpin.value; sky.visible = now < fireUntil;
    uParty.value = Math.max(0, uParty.value - dt / 6);
    // the storm leans on the town's wiring
    dip = Math.max(0, dip - dt * 0.45); const shake = dip > 0 ? 0.35 + 0.65 * (sin(now * 43) * sin(now * 27) > dip * 1.3 - 0.75 ? 1 : 0.1) : 1, power = (1 - storm * 0.25) * shake; uPower.value += (power - uPower.value) * Math.min(1, dt * 22);
    spot.intensity = PEAK * uPower.value; for (const l of lights) l.intensity = l.userData.k * uPower.value * (0.97 + 0.03 * sin(now * 5.1 + l.userData.ph) * sin(now * 3.3 + l.userData.ph));
    moveGeese(dt);
  }
  const side = (i, n) => { const a = i / n * PI * 2 + Math.random() * 0.5; return [sin(a) * 38, cos(a) * 46]; };
  function event(e, ctx) {
    if (e.type === 'phase' && e.phase === 'whiteout') dip = 1;
    if ((e.type === 'splat' || e.type === 'burst') && goose.to < 0 && Math.hypot(e.x - goose.pos.x, e.y - goose.pos.y - 0.4, e.z - goose.pos.z) < 1.5) { goose.honk = 0; shoo(); }
    if (e.type === 'roundWon' || e.type === 'matchWon') {
      const teams = ctx?.app?.TEAMS || kit.app?.TEAMS, T = teams?.[e.team], big = e.type === 'matchWon'; if (!T) return; const c = new THREE.Color(T.color), a = new THREE.Color(T.accent);
      uWin.value.set(c.r, c.g, c.b).multiplyScalar(2.2); uParty.value = big ? 1.6 : 1;
      for (let i = 0, n = big ? SHELLS : 5; i < n; i++) { const [x, z] = side(i, n); fire(0.2 + i * (big ? 0.75 : 0.5) + Math.random() * 0.3, x, 19 + Math.random() * 7, z, i % 2 ? a : c); }
    }
  }
  update(0, 0, null); group.updateMatrixWorld(true);
  return { group, update, event, goose, shoo, dispose() { for (const b of bin) b.dispose(); spot.dispose(); for (const l of lights) l.dispose(); } };
}

// The islands of glowing triangles in a model: middle and size of each.
function findGlow(THREE, root) {
  const out = [], v = new THREE.Vector3(), inv = new THREE.Matrix4(), m = new THREE.Matrix4(); root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
  root.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || !/^glow_/.test(o.material.name)) return;
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count, up = new Map(), pts = new Map(); m.multiplyMatrices(inv, o.matrixWorld);
    const key = i => { v.fromBufferAttribute(p, i).applyMatrix4(m); const k = Math.round(v.x * 200) + ',' + Math.round(v.y * 200) + ',' + Math.round(v.z * 200); if (!pts.has(k)) { pts.set(k, v.clone()); up.set(k, k); } return k; };
    const root_ = k => { while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; };
    for (let i = 0; i + 2 < n; i += 3) { const a = root_(key(ix ? ix.getX(i) : i)); up.set(root_(key(ix ? ix.getX(i + 1) : i + 1)), a); up.set(root_(key(ix ? ix.getX(i + 2) : i + 2)), a); }
    const by = new Map(); for (const [k, q] of pts) { const r = root_(k); if (!by.has(r)) by.set(r, new THREE.Box3()); by.get(r).expandByPoint(q); }
    for (const b of by.values()) { const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); out.push({ x: c.x, y: c.y, z: c.z, r: Math.max(s.x, s.y, s.z) / 2 }); }
  });
  return out;
}
