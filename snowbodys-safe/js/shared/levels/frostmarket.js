// Frostmarket: a night market in an old town square. Layout data only (see docs/SPEC.md, "Level layout format").
// Cover is an exact mirror across the centre line (z -> -z); only the dressing differs between the halves.
// The wind blows along x, so it favours nobody.

const PI = Math.PI;
const W = 34, L = 50;
const r4 = v => Math.round(v * 10000) / 10000;   // hides last-digit differences of sin/cos between browsers

const smooth = (a, b, v) => {
  const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
  return t * t * (3 - 2 * t);
};
const abs = v => (v < 0 ? -v : v);

// ---------------------------------------------------------------- ground

// Shovelled drifts in the open lanes: [x, |z|, radius, height]. Ankle to shin high, never under a prop.
const DRIFTS = [
  [-14.4, 11.6, 2.0, 0.20], [14.9, 15.6, 2.0, 0.22], [-3.9, 17.4, 2.6, 0.18],
  [9.6, 4.6, 2.1, 0.16], [0.4, 5.6, 1.9, 0.12], [0.2, 22.6, 2.4, 0.16],
];

// Flat square, then a half-metre terrace at each end where the wagons park. Dead flat outside the rails.
function height(x, z) {
  const ax = abs(x), az = abs(z);
  let y = 0.5 * smooth(15.5, 19.2, az) * (1 - smooth(17.2, 19.6, ax)) * (1 - smooth(25.2, 28, az));
  for (let i = 0; i < DRIFTS.length; i++) {
    const d = DRIFTS[i], dx = x - d[0], dz = az - d[1], q = 1 - (dx * dx + dz * dz) / (d[2] * d[2]);
    if (q > 0) y += d[3] * q * q;
  }
  return y;
}

// How trodden the snow is, 0..1: a ring round the fountain, a main aisle, and a cross street in front of the stalls.
// Outside the rails: the walk between them and the other stalls (only to look at).
function trodden(x, z) {
  const az = abs(z), out = abs(x) - 17 > az - 25 ? abs(x) - 17 : az - 25;
  if (out > 0.3) return 1 - smooth(0.9, 1.7, abs(out - 1.5));
  const r = Math.sqrt(x * x + z * z);
  const ring = 1 - smooth(4.4, 6.0, r);
  const aisle = 1 - smooth(1.5, 2.9, abs(x - 6.6 * (smooth(7.5, 12.5, az) - smooth(15.5, 19.5, az))));
  const street = (1 - smooth(1.0, 2.1, abs(az - 16.6))) * (1 - smooth(13.5, 16.5, abs(x)));
  return ring > aisle ? (ring > street ? ring : street) : (aisle > street ? aisle : street);
}
const surface = (x, z) => (trodden(x, z) > 0.6 ? 'road' : 'snow');          // 'road' = cobbles
const snow = (x, z) => {
  const edge = 0.09 * smooth(12.5, 16.5, abs(x));                           // swept up against the rails
  return 0.035 + (0.145 + edge) * (1 - trodden(x, z));
};

// ---------------------------------------------------------------- cover

const colliders = [], props = [];
const SINK = 0.1;                         // colliders and models both start this far under the ground

// Shapes in a prop's own space (front = +Z, y from the ground). Every one is symmetric in x, so it can be mirrored.
// box: ['box', x, y0, z, width, height, depth]     cyl: ['cyl', x, y0, z, radius, height]
const STALL = [
  ['box', 0, 0, 0, 3.2, 1.15, 1.9],        // counter, closed to the ground
  ['box', 0, 1.15, -0.87, 3.2, 1.25, 0.16],  // plank back wall
  ['cyl', -1.52, 1.15, 0.87, 0.07, 1.25], ['cyl', 1.52, 1.15, 0.87, 0.07, 1.25],
  ['box', 0, 2.4, 0.1, 3.6, 0.35, 2.5],    // awning
];
const SHAPES = {
  stall: STALL,
  wagon: [['box', 0, 0, 0, 6.0, 2.6, 2.2], ['box', 0, 2.6, 0, 6.2, 0.4, 2.4]],
  tower: [['box', 0, 0, 0, 2.4, 1.9, 2.0], ['box', 0, 1.9, 0, 1.6, 0.7, 1.4]],
  barrels: [['cyl', 0, 0, 0, 0.42, 1.15], ['cyl', -0.84, 0, 0, 0.42, 1.15], ['cyl', 0.84, 0, 0, 0.42, 1.15],
    ['cyl', 0, 1.15, 0, 0.22, 0.4]],
  crates: [['box', 0, 0, 0, 2.4, 1.18, 1.0]],
  logs: [['box', 0, 0, 0, 2.6, 1.15, 0.9]],
  sleigh: [['box', 0, 0, 0, 2.6, 1.2, 1.2]],
  fountain: [['cyl', 0, 0, 0, 2.6, 1.15], ['cyl', 0, 1.15, 0, 1.0, 1.25], ['cyl', 0, 2.4, 0, 1.35, 0.3], ['cyl', 0, 2.7, 0, 0.45, 0.9]],
  tree: [['cyl', 0, 0, 0, 2.0, 1.15], ['cyl', 0, 1.15, 0, 1.78, 1.15], ['cyl', 0, 2.3, 0, 1.52, 1.4], ['cyl', 0, 3.7, 0, 1.26, 1.4],
    ['cyl', 0, 5.1, 0, 1.0, 1.4], ['cyl', 0, 6.5, 0, 0.74, 1.4], ['cyl', 0, 7.9, 0, 0.48, 1.4], ['cyl', 0, 9.3, 0, 0.22, 1.7]],
  booth: [['box', 0, 0, 0, 2.2, 2.3, 2.2], ['cyl', 0, 2.3, 0, 1.5, 0.35], ['cyl', 0, 2.65, 0, 0.8, 0.5]],
};

function put(id, m, shape, x, z, ry) {
  const s = Math.sin(ry), c = Math.cos(ry), y = r4(height(x, z));
  const parts = SHAPES[shape];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i], cid = i ? id + '.' + i : id;
    const px = r4(x + p[1] * c + p[3] * s), pz = r4(z - p[1] * s + p[3] * c);
    const sink = p[2] === 0 ? SINK : 0;
    if (p[0] === 'cyl') colliders.push({ id: cid, t: 'cyl', x: px, y: r4(y + p[2] - sink), z: pz, r: p[4], h: r4(p[5] + sink) });
    else colliders.push({ id: cid, t: 'box', x: px, y: r4(y + p[2] + (p[5] - sink) / 2), z: pz,
      hx: p[4] / 2, hy: r4((p[5] + sink) / 2), hz: p[6] / 2, ry: r4(ry) });
  }
  props.push({ m, x, y, z, ry: r4(ry), s: 1, c: id });
}

// One half, written for Frost (z > 0): [id, shape, x, z, ry, Ember model, Frost model]. ry = PI looks at the enemy.
// Blue stalls stand in the red half and red stalls in the blue half, so that nobody disappears in front of their own stall.
const HALF = [
  ['bar',    'barrels', -5.2,  4.5, PI - 0.22, 'fm_barrel_bar', 'fm_barrel_bar'],   // the risky forward spot
  ['crates', 'crates',   5.6,  6.6, PI + 0.16, 'fm_crates', 'fm_crates'],
  ['sleigh', 'sleigh', -13.1,  7.2, PI + 0.12, 'fm_sleigh', 'fm_sleigh'],
  ['logs',   'logs',    -2.6, 10.2, PI - 0.10, 'fm_log_stack', 'fm_log_stack'],
  ['stallA', 'stall',   -9.0, 13.0, PI + 0.08, 'fm_stall_b', 'fm_stall_a'],         // back wall to hide behind
  ['stallB', 'stall',   11.4, 10.6, -PI / 2,   'fm_stall_b', 'fm_stall_a'],         // side on: throw through under the awning
  ['tower',  'tower',    2.8, 13.4, PI - 0.14, 'fm_gingerbread', 'fm_gift_tower'],
  ['wagonW', 'wagon',   -6.6, 20.6, PI, 'fm_wagon', 'fm_wagon'],
  ['wagonE', 'wagon',    6.6, 20.6, PI, 'fm_wagon', 'fm_wagon'],
];
for (const [id, shape, x, z, ry, ember, frost] of HALF) {
  put('e_' + id, ember, shape, x, -z, PI - ry);
  put('f_' + id, frost, shape, x, z, ry);
}

// On the centre line, half in each team's yard.
put('fountain', 'fm_fountain', 'fountain', 0, 0, 0);
put('tree', 'fm_great_tree', 'tree', -11.4, 0, 0);
put('booth', 'fm_ticket_booth', 'booth', 11.6, 0, -PI / 2);

// Solid plank barriers right round the edge. They run 0.3 m into the ground, which hides the steps on the terrace slope.
function rail(id, x, z, ry, s) {
  const y = r4(height(x, z));
  colliders.push({ id, t: 'box', x, y: r4(y + 0.35 * s), z, hx: r4(1.25 * s), hy: r4(0.65 * s), hz: r4(0.08 * s), ry: r4(ry) });
  props.push({ m: 'fm_rail', x, y, z, ry: r4(ry), s, c: id });
}
for (let i = 0; i < 20; i++) {
  const z = -23.75 + i * 2.5;
  rail('rw' + i, -16.92, z, PI / 2, 1);
  rail('re' + i, 16.92, z, -PI / 2, 1);
}
const RS = 34 / 35;                        // 14 barriers fill 34 m
for (let i = 0; i < 14; i++) {
  const x = r4(-17 + (i + 0.5) * 2.5 * RS);
  rail('rs' + i, x, -24.92, 0, RS);
  rail('rn' + i, x, 24.92, PI, RS);
}

// ---------------------------------------------------------------- people

// Four behind each wagon, out of sight of the whole enemy half.
// In this order, because the first player in stands by the main aisle and looks down it over the right shoulder.
const spawnRow = side => [4.65, -8.55, 5.95, -7.25, 7.25, -5.95, 8.55, -4.65].map(x => ({ x: -side * x, z: side * 22.5 }));

// What stands outside the rails is js/levels/frostmarket.js. Nothing collides there and the ground is flat at y = 0.

export default {
  id: 'frostmarket',
  name: 'Frostmarket',
  tagline: 'Everything must go. Especially them.',
  size: { w: W, l: L },
  seed: 2412,
  height, surface, snow,
  colliders, props,
  spawns: [spawnRow(-1), spawnRow(1)],
  bench: [{ x: -19.8, y: 0, z: -10.5, ry: PI / 2 }, { x: -19.8, y: 0, z: 10.5, ry: PI / 2 }],
  wind: { x: 1.8, z: 0, gust: 1.6, turb: 0.35 },   // from the great tree towards the carousel
  tempC: -6,
  light: 'night-market',
  music: 'frostmarket',
};
