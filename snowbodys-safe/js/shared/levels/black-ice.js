// Black Ice: a frozen mountain lake at night, with a pickup truck through the middle of it.
// The arena is exactly symmetric under a half turn, (x, z) -> (-x, -z): cover, ground, ice and snow. The one exception is the truck itself, whose nose points to -x.
// Only the dressing differs. Everything is authored once for the Frost half (z > 0) and turned for Ember.
// Only + - * / sqrt floor and imul are used, so every browser gets the same bits.

import { dsin, dcos } from '../world.js';

const W = 34, L = 50, HW = W / 2, HL = L / 2;

// ---------- ground ----------

// Wind drifts on the Frost half: x, z, height, radius. They stay clear of the ice and of the props.
const DRIFTS = [
  [-13.4, 18.4, 0.34, 3.0],
  [-13.0, 9.2, 0.30, 2.5],
  [13.9, 13.4, 0.28, 2.6],
  [5.4, 17.7, 0.20, 2.2],
];

function drift(x, z) {
  let y = 0;
  for (let i = 0; i < DRIFTS.length; i++) {
    const d = DRIFTS[i], dx = x - d[0], dz = z - d[1];
    const k = 1 - (dx * dx + dz * dz) / (d[3] * d[3]);
    if (k > 0) y += d[2] * k * k;
  }
  return y;
}

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Metres outside the playing edge (0 inside).
function outside(x, z) {
  const ax = (x < 0 ? -x : x) - HW, az = (z < 0 ? -z : z) - HL;
  const ox = ax > 0 ? ax : 0, oz = az > 0 ? az : 0;
  return ox === 0 && oz === 0 ? 0 : Math.sqrt(ox * ox + oz * oz);
}

// Metres from the lake's shoreline: + on land. The shore wanders between 50 and 59 m from the middle.
function inland(x, z) {
  const r = Math.sqrt(x * x + z * z) || 1;
  return r - 50 - 9 * noise(x / r * 2.2 + 5, z / r * 2.2 + 5);
}

// Outside the court: first the bank the plough left, which starts exactly at the playing edge, so it is the visible border.
// Then the flat lake, then the shore. The shore's crest is higher than any player's eye, so nobody sees where the ground mesh ends.
function around(x, z) {
  const d = outside(x, z);
  if (d === 0) return 0;
  let y = wild(x, z, d);
  if (d > 20) for (let i = 0; i < PADS.length; i++) {
    const p = PADS[i], dx = x - p[0], dz = z - p[1], k = smooth((p[3] - Math.sqrt(dx * dx + dz * dz)) / (p[3] - p[2]));
    if (k > 0) y += (p[4] - y) * k;
  }
  return y;
}

// Level ground under the two houses on the shore: x, z, flat radius, outer radius, height.
const PADS = [
  [15.8, 61.6, 7.5, 13, 1.7],
  [-13, -53.5, 6.5, 11, 0.1],
];

function wild(x, z, d) {
  let y = 0.75 * smooth(d / 1.7) - 0.75 * smooth((d - 4) / 6);
  if (d > 20) {
    const s = inland(x, z);
    if (s > 0) y += 0.9 * smooth(s / 2.5) + (1.9 + 2.2 * noise(x * 0.07 + 3, z * 0.07 + 8)) * smooth((s - 1.5) / 12);
  }
  return y;
}

function height(x, z) {
  return drift(x, z) + drift(-x, -z) + around(x, z);
}

// ---------- ice and snow ----------

function lattice(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + 1911;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j);
  const a = lattice(i, j), b = lattice(i + 1, j), c = lattice(i, j + 1), d = lattice(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Averaged with its own half turn, so both teams get the same snow and there is no seam on the centre line.
const evenNoise = (x, z, f) => (noise(x * f, z * f) + noise(-x * f, -z * f)) * 0.5;

// Swept ice: centre, half sizes, direction of the long axis (cos, sin as plain numbers), and 1 for a squared-off rink.
const PATCHES = [
  [10.6, 6.6, 5.2, 3.5, 1, 0, 1],            // the shovelled hockey rink, with the goal on it
  [-3.6, 10.4, 5.0, 1.6, 0.8, 0.6, 0],       // a wind-polished streak between the ridge and the narrow shack
  [0.3, 17.8, 3.3, 1.2, 1, 0, 0],            // the short slide out of the camp gate
];

function patch(p, x, z) {
  const dx = x - p[0], dz = z - p[1];
  let u = (dx * p[4] + dz * p[5]) / p[2], v = (dz * p[4] - dx * p[5]) / p[3];
  u *= u; v *= v;
  const r = p[6] ? Math.sqrt(Math.sqrt(u * u + v * v)) : Math.sqrt(u + v);
  return (1 - r) * (p[2] < p[3] ? p[2] : p[3]);
}

// The loop of polished ice the resurfacer has worn around the arena: this far outside the playing edge.
const LAP = 15, LAP_HALF = 1.8;

// The open lake: the resurfacer's loop, and long tongues of ice that the wind keeps clean.
function lakeIce(x, z, d) {
  if (d < 11) return -9;
  const s = inland(x, z);
  if (s > -2) return -9;
  const off = d - LAP, loop = LAP_HALF - (off < 0 ? -off : off), swept = (noise(x * 0.05 + 31, z * 0.13 + 17) - 0.53) * 11;
  const near = (d - 11.8) * 0.8, tongue = swept < near ? swept : near;
  const f = (loop > tongue ? loop : tongue) + (noise(x * 0.9, z * 0.9) - 0.5) * 0.7;
  return f < -s - 2 ? f : -s - 2;
}

// Roughly metres inside (+) or outside (-) the nearest ice edge.
function iceField(x, z) {
  const d = outside(x, z);
  if (d > 6) return lakeIce(x, z, d);
  const u = x / 7.6, v = z / 4.3;
  let f = (1 - Math.sqrt(u * u + v * v)) * 4.3;     // black ice around the truck
  for (let i = 0; i < PATCHES.length; i++) {
    const a = patch(PATCHES[i], x, z), b = patch(PATCHES[i], -x, -z);
    if (a > f) f = a;
    if (b > f) f = b;
  }
  return f < -1.2 ? f : f + (evenNoise(x, z, 0.9) - 0.5) * 0.7;
}

function surface(x, z) {
  return iceField(x, z) > 0 ? 'ice' : 'snow';
}

function snow(x, z) {
  const f = iceField(x, z);
  if (f >= 0) return 0;
  const deep = 0.09 + 0.11 * evenNoise(x, z, 0.33) + 0.35 * height(x, z);
  return (deep > 0.35 ? 0.35 : deep) * smooth(-f / 0.7);
}

// ---------- cover ----------

const colliders = [], props = [];
const SUNK = 0.4;      // boxes go this far below the ground so nothing slips under them on a drift

// A box of w x h x d that stands on the ground at (x, z), moved by (lx, lz) along its own turned axes.
// k = -1 makes the Ember twin: the whole thing turned half way round the middle of the lake.
function box(id, x, z, ry, k, w, h, d, lx = 0, lz = 0) {
  const c = dcos(ry), s = dsin(ry), y = height(x, z);
  colliders.push({ id, t: 'box', x: k * (x + lx * c + lz * s), y: y + (h - SUNK) / 2, z: k * (z - lx * s + lz * c), hx: w / 2, hy: (h + SUNK) / 2, hz: d / 2, ry });
}
function put(m, x, z, ry, c = null, s = 1, dy = 0) {
  props.push({ m, x, y: height(x, z) + dy, z, ry, s, c });
}
// The same for small flat things on a slope: they lie on the snow instead of poking out of it.
function lay(m, x, z, ry, s = 1) {
  const gx = (height(x + 0.2, z) - height(x - 0.2, z)) / 0.4, gz = (height(x, z + 0.2) - height(x, z - 0.2)) / 0.4, c = dcos(ry), n = dsin(ry);
  props.push({ m, x, y: height(x, z), z, ry, rx: -(gx * n + gz * c), rz: gx * c - gz * n, s, c: null });
}

// [id, x, z, turn, Frost model, Ember model, boxes: [width, height, depth, moved along x, along z]...].
// Models face +Z: on both halves that is towards their own camp.
const COVER = [
  ['rampart-l', -6.5, 20.6, 0, 'bi_rampart', 'bi_rampart', [6.8, 1.9, 0.8, 0, -0.05], [6.8, 0.72, 0.14, 0, 0.41]],   // the second box is the ledge with the snowballs
  ['rampart-r', 6.5, 20.6, 0, 'bi_rampart', 'bi_rampart', [6.8, 1.9, 0.8, 0, -0.05], [6.8, 0.72, 0.14, 0, 0.41]],
  ['shack', -10.4, 14.3, 0.16, 'bi_shack_blue', 'bi_shack_red', [2.8, 2.55, 2.4]],
  ['narrow', 2.7, 9.7, -0.12, 'bi_shack_tall', 'bi_shack_tall', [1.9, 2.4, 1.9]],
  ['sledge', -2.7, 14.6, 0.3, 'bi_sledge_fish', 'bi_sledge_wood', [2.2, 1.0, 0.95, 0.05, 0], [0.25, 0.48, 0.8, -1.12, 0]],
  ['blocks', 9.4, 14.0, -0.2, 'bi_ice_blocks', 'bi_ice_blocks', [2.2, 1.1, 1.0]],
  ['ridge', -7.7, 6.9, -0.22, 'bi_ridge_low', 'bi_ridge_low', [3.2, 1.08, 1.0]],
  ['goal', 11.2, 6.2, 0.08, 'bi_goal', 'bi_goal', [1.9, 1.2, 1.0]],
  ['edge', -15.7, 4.3, 0, 'bi_ridge_edge', 'bi_ridge_edge', [2.6, 1.9, 0.95, 0, 0.06]],   // grows out of the bank: no gap behind it
];
for (const [id, x, z, ry, frost, ember, ...boxes] of COVER) {
  boxes.forEach(([w, h, d, lx, lz], i) => {
    box('f-' + id + (i ? '.' + i : ''), x, z, ry, 1, w, h, d, lx, lz);
    box('e-' + id + (i ? '.' + i : ''), x, z, ry, -1, w, h, d, lx, lz);
  });
  put(frost, x, z, ry, 'f-' + id);
  put(ember, -x, -z, ry + Math.PI, 'e-' + id);
}

for (const [id, x, z] of [['barrel-a', -5.6, 17.2], ['barrel-b', 6.7, 11.4]]) {
  for (const [side, k] of [['f-', 1], ['e-', -1]]) {
    const y = height(x * k, z * k);
    colliders.push({ id: side + id, t: 'cyl', x: x * k, y: y - 0.1, z: z * k, r: 0.31, h: 1.0 });
    put('bi_barrel_fire', x * k, z * k, k > 0 ? 0.5 : 3.4, side + id);
  }
}

// The truck went in nose first along the centre line: slabs its nose threw up (-x), the bonnet, the cab, the raised tail (+x).
// The boxes follow what you see. It lies across the lake, so both teams throw at the same dips.
for (const [id, x0, x1, h, z0, z1] of [['slabs', -3.15, -1.2, 1.95, -0.82, 1.18], ['bonnet', -1.2, -0.3, 1.35, -1.0, 0.9], ['cab', -0.3, 0.5, 1.7, -0.95, 0.9], ['tail', 0.5, 3.35, 1.95, -1.08, 1.08]])
  box('truck-' + id, (x0 + x1) / 2, (z0 + z1) / 2, 0, 1, x1 - x0, h, z1 - z0);
put('bi_truck', 0, 0, 0, 'truck-cab');

// ---------- dressing: flat or soft things only, so nothing you can see stops you or lets a ball through ----------

// Frost camp: a tournament. Tip-ups in a ruled row, holes at regulation spacing.
for (let i = 0; i < 5; i++) {
  lay('bi_tipup', -15.6, 12.2 + i * 1.7, 0.2);
  if (i % 2 === 0) lay('bi_hole', -14.9, 12.2 + i * 1.7, 0.2);
}
lay('bi_tipup', 13.2, 17.4, -0.4); lay('bi_hole', 13.8, 17.1, 1.1);
lay('bi_rink_litter', 8.4, 7.9, 0.4);

// Ember camp: they drilled wherever they were standing, then abandoned the game halfway through a fight.
for (const [x, z, r] of [[15.2, -11.6, 0.9], [13.1, -10.9, 2.7], [15.7, -16.4, 4.0], [12.9, -17.6, 5.3], [-12.6, -17.0, 1.7], [-14.9, -15.8, 3.1]]) lay('bi_tipup', x, z, r);
for (const [x, z, r] of [[14.6, -12.2, 0.3], [13.6, -11.7, 2.0], [14.4, -17.2, 4.4], [-13.7, -16.6, 1.2]]) lay('bi_hole', x, z, r);
lay('bi_rink_litter', -8.2, -5.0, 2.6); lay('bi_rink_litter', -13.4, -7.9, 4.5);

// Border flags on the bank, just outside the playing edge.
for (let i = 0; i <= 10; i++) {
  const z = -HL + i * 5;
  lay('bi_tipup', HW + 0.55, z, 1.57); lay('bi_tipup', -HW - 0.55, -z, -1.57);
}
for (let i = 1; i <= 6; i++) {
  const x = -HW + i * (W / 7);
  lay('bi_tipup', x, HL + 0.55, 0); lay('bi_tipup', -x, -HL - 0.55, Math.PI);
}
for (const k of [1, -1]) {
  put('lantern_post', 19.7 * k, 0, k > 0 ? -1.57 : 1.57);
  put('lantern_post', 19.7 * k, 21 * k, k > 0 ? -1.57 : 1.57);
  put('lantern_post', -19.7 * k, 21 * k, k > 0 ? 1.57 : -1.57);
  put('snow_pile', 19.4 * k, 26.2 * k, 0.7 * k, null, 1.3, -0.06); put('snow_pile', -19.6 * k, 25.8 * k, 2.1 * k, null, 1.1, -0.06);
}
put('snowman', 20.3, 3.6, -1.9);         // one spectator each, both facing the truck
put('snowman', -20.3, -3.6, 1.2);
put('bi_bench', 20.4, 10, -Math.PI / 2);
put('bi_bench', -20.4, -10, Math.PI / 2);

// ---------- the lake and its shore: nobody can go there, so nothing here has a collider ----------

// More huts, out where the fishing is said to be better.
for (const [m, x, z, r, s] of [['bi_shack_red', -38.5, 28, 2.6, 1], ['bi_shack_blue', 36, 14, -1.9, 1], ['bi_shack_tall', 24, 46, 3.5, 1.1], ['bi_shack_blue', -25, -44, 0.6, 1], ['bi_shack_red', 21, -45, -0.4, 1], ['bi_shack_tall', -39, -9, 1.2, 1.1]])
  put(m, x, z, r, null, s, -0.04);
// Pressure ridges: where the lake pushes back.
for (const [m, x, z, r, s] of [['bi_ridge_edge', 38.5, -13, 1.2, 1.9], ['bi_ridge_low', 39.6, -18, 1.4, 2.0], ['bi_ridge_edge', 39.8, -23, 1.8, 1.5], ['bi_ridge_low', 37.6, -27.5, 2.1, 1.6],
  ['bi_ridge_low', -39.5, 11, -1.3, 1.8], ['bi_ridge_edge', -40.4, 16, -1.5, 2.1], ['bi_ridge_low', -3, 47.5, 0.2, 2.0], ['bi_ridge_edge', 3.2, 48.2, -0.15, 1.8], ['bi_ridge_low', 1, -47.6, 3.0, 1.9], ['bi_ice_blocks', -34.5, -34, 0.7, 1.3], ['bi_ice_blocks', 34, 33, -0.6, 1.3]])
  put(m, x, z, r, null, s, -0.12 * s);
put('bi_boathouse', -13, -53.5, 0.24, null, 1, -0.1);
put('bi_cabin_far', 15.5, 63, 3.38, null, 1.25, -0.25);
for (const [x, z] of [[7.4, 58], [9.6, 50.6], [-19.5, -52]]) put('lantern_post', x, z, x > 0 ? 2.4 : -0.6, null, 1.15);
put('bi_sledge_wood', -36, 29.8, 0.4); put('bi_sledge_fish', 35.2, 17.5, 2.2);

// Pines along the shore: detailed ones in front, cheap ones behind, gaps where there is something to see.
const CLEAR = [[-13, -53.5, 9], [15.5, 63, 9.5], [10, 54, 5], [-12, -46, 6]];
for (let i = 0, n = 0; i < 520 && n < 150; i++) {
  const a = lattice(i, 11) * 6.2832, r = 56 + 15.5 * lattice(i, 12), x = dsin(a) * r, z = dcos(a) * r, in_ = inland(x, z);
  if (in_ < 2.2 || noise(x * 0.075 + 60, z * 0.075) < 0.36 || CLEAR.some(([cx, cz, cr]) => (x - cx) * (x - cx) + (z - cz) * (z - cz) < cr * cr)) continue;
  if (props.some((p) => p.pine && (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < 6)) continue;
  const big = in_ < 7 && n % 3 === 0;
  put(big ? ['pine_a', 'pine_b', 'pine_c'][i % 3] : 'pine_far', x, z, lattice(i, 13) * 6.2832, null, (big ? 0.85 : 0.75) + 0.6 * lattice(i, 14), -0.55);
  props[props.length - 1].pine = true;
  n++;
}

// ---------- people ----------

const spawnsFrost = [], spawnsEmber = [];
for (const cx of [-6.5, 6.5]) for (const o of [-1.95, -0.65, 0.65, 1.95]) {
  spawnsFrost.push({ x: cx + o, z: 22.0 });
  spawnsEmber.push({ x: -cx - o, z: -22.0 });
}

export default {
  id: 'black-ice',
  name: 'Black Ice',
  tagline: 'The ice is safe. Ask the truck.',
  size: { w: W, l: L },
  seed: 40417,
  height, surface, snow,
  colliders, props,
  spawns: [spawnsEmber, spawnsFrost],
  // Ground point in the middle of the row of out players, who stand in front of their bench and face the arena.
  bench: [
    { x: -19.4, y: height(-19.4, -10), z: -10, ry: Math.PI / 2 },
    { x: 19.4, y: height(19.4, 10), z: 10, ry: -Math.PI / 2 },
  ],
  // Straight across the lake, so it bends both teams' lobs equally and favours neither with a tail wind.
  wind: { x: 2.6, z: 0, gust: 1.8, turb: 0.5 },
  tempC: -19,
  light: 'aurora',
  // A darker night than the preset, so that fires and windows count and the aurora is what lights the snow.
  sky: { sunI: 0.72, hemiI: 0.62, env: 1.1, hemiSky: [0.13, 0.58, 0.54], hemiGround: [0.10, 0.17, 0.34], fog: 0.0038 },
  music: 'black-ice',
};
