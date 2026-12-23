// Maple Court. A street runs along the centre line (x axis) and ends in a turning circle at the west.
// The Embers live at the south (z < 0), the Frosts at the north (z > 0), and the plough gave up exactly between them.
// Cover is mirrored across z = 0, so each side sees the same street. Only the dressing differs.
// Wind and low sun both run along x, so neither side throws into them.

const W = 34, L = 50, PI = Math.PI;
const r4 = v => Math.round(v * 1e4) / 1e4;      // hides last-digit differences in sin/cos between browsers
const smooth = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const abs = v => (v < 0 ? -v : v);

const ROAD = 4.4, BULB = { x: -9.3, r: 7.2 };   // half width of the street; the turning circle

// Metres to the kerb, negative on the road.
function kerb(x, z) {
  const dx = x - BULB.x, a = Math.sqrt(dx * dx + z * z) - BULB.r;
  const b = x > BULB.x ? abs(z) - ROAD : a;
  return a < b ? a : b;
}
// The shovelled drive, 1 on it and 0 off it. Soft edges.
function drive(x, z) {
  const d = abs(z);
  return d < ROAD ? 0 : smooth((1.9 - abs(x - 8)) / 0.5);
}
// Where the plough's radiator let go: a sheet of real ice behind it.
const iceAt = (x, z) => {
  const u = (x - 6.3) / 1.9, v = z / 1.35;
  return u * u + v * v;
};
// Soft lawn swells: x, distance from centre line, radius, height.
const SWELLS = [[-14, 16, 5, 0.16], [-5, 10, 4, 0.08], [2, 17, 5, 0.1], [14, 11, 4.5, 0.13]];

function height(x, z) {
  const d = abs(z);
  let y = 0.1 * smooth(kerb(x, z) / 0.9) + 0.5 * smooth((d - 5) / 17);
  for (let i = 0; i < SWELLS.length; i++) {
    const s = SWELLS[i], dx = x - s[0], dz = d - s[1], k = 1 - (dx * dx + dz * dz) / (s[2] * s[2]);
    if (k > 0) y += s[3] * k * k;
  }
  // Far outside, the land climbs a little, so the next row of houses looks over the first. The street stays level.
  const q = x * x + z * z;
  if (q > 2116) y += 3.4 * smooth((Math.sqrt(q) - 46) / 24) * (x > 0 ? smooth((d - 7) / 16) : 1);
  return y;
}

function surface(x, z) {
  if (iceAt(x, z) < 1) return 'ice';
  return kerb(x, z) < 0 || drive(x, z) > 0.5 ? 'road' : 'snow';
}

function snow(x, z) {
  const ice = smooth((iceAt(x, z) - 0.8) / 0.7);
  const lawn = 0.07 + 0.2 * smooth(kerb(x, z) / 1.2);
  return ice * (lawn + (0.05 - lawn) * drive(x, z));
}

// Shapes: parts in the model's own space (faces +Z, origin on the ground), measured to the top of the snow on it.
// box: [centre x, centre z, half x, half z, bottom, top]   cyl: [z, radius, bottom, top]
const SHAPES = {
  mc_plough: { box: [[0, 3.95, 1.6, 0.16, 0, 1.15], [0, 2.35, 1.2, 1.13, 0, 2.95], [0, -1.15, 1.16, 2.35, 0, 2.5]] },
  mc_wagon: { box: [[0, 0, 0.91, 2.38, 0, 1.08], [0, -0.82, 0.69, 1.34, 1.08, 1.44], [0, -0.86, 0.69, 1.29, 1.44, 1.8]] },
  mc_hatchback: { box: [[0, 0, 0.86, 1.94, 0, 1.04], [0, -0.58, 0.74, 1.13, 1.04, 1.37], [0, -0.62, 0.63, 0.84, 1.37, 1.7]] },
  mc_hedge_tall: { box: [[0, 0, 2.39, 0.4, 0, 2.0]] },
  mc_kerb_berm: { box: [[0, 0, 1.59, 0.44, 0, 1.0]] },
  mc_mailbox_bins: { box: [[0, 0, 1.02, 0.34, 0, 1.1], [0, 0, 0.33, 0.35, 1.1, 1.45]] },
  mc_trampoline: { cyl: [[0, 1.79, 0, 1.12]] },
  mc_inflatable_bear: { cyl: [[0, 0.93, 0, 1.15], [0, 0.7, 1.15, 1.65], [0, 0.62, 1.65, 2.55]] },
  mc_inflatable_walrus: { cyl: [[0, 0.93, 0, 1.15], [0, 0.78, 1.15, 1.65], [0, 0.53, 1.65, 2.55]] },
  mc_island_sign: { cyl: [[0, 1.41, 0, 0.95]], box: [[0, 0, 0.85, 0.09, 0.95, 1.85]] },
  mc_hoop: { box: [[0, -0.1, 0.4, 0.5, 0, 0.32], [0, 0.85, 0.65, 0.05, 2.75, 3.6]], cyl: [[0, 0.09, 0.32, 3.2]] },
};

const colliders = [], props = [];
const SINK = 0.3;       // colliders reach this far under the snow so no ball slips beneath on a slope

function dress(m, x, z, ry = 0, s = 1, y = 0) {
  props.push({ m, x: r4(x), y: r4(height(x, z) + y), z: r4(z), ry: r4(ry), s, c: null });
}
function solid(id, m, x, z, ry = 0) {
  const y = height(x, z), sn = Math.sin(ry), cs = Math.cos(ry), shape = SHAPES[m];
  let n = 0;
  const name = () => (n++ ? id + '.' + n : id);
  for (const [px, pz, hx, hz, lo, hi] of shape.box || []) {
    const b = lo ? lo : -SINK;
    colliders.push({ id: name(), t: 'box', x: r4(x + px * cs + pz * sn), y: r4(y + (b + hi) / 2), z: r4(z - px * sn + pz * cs),
      hx, hy: r4((hi - b) / 2), hz, ry: r4(ry) });
  }
  for (const [pz, r, lo, hi] of shape.cyl || []) {
    const b = lo ? lo : -SINK;
    colliders.push({ id: name(), t: 'cyl', x: r4(x + pz * sn), y: r4(y + b), z: r4(z + pz * cs), r, h: r4(hi - b) });
  }
  props.push({ m, x: r4(x), y: r4(y), z: r4(z), ry: r4(ry), s: 1, c: id });
}
// Same thing on both sides of the street. d = metres from the centre line; ry as it stands on the Ember side.
function both(id, m, x, d, ry = 0, mFrost = m) {
  solid('e_' + id, m, x, -d, ry);
  solid('f_' + id, mFrost, x, d, PI - ry);
}

// --- the street: open only in the whiteout ---
solid('plough', 'mc_plough', 0.4, 0, -PI / 2);          // nose to the turning circle
solid('island', 'mc_island_sign', -9.6, 0);
solid('windrow', 'mc_kerb_berm', 11.2, 0);

// --- forward and risky ---
both('berm', 'mc_kerb_berm', -6.6, 8.2, -0.22);
both('bins', 'mc_mailbox_bins', 11.6, 6.4);
// --- the front lawn ---
both('inflatable', 'mc_inflatable_bear', -1.4, 12.6, 0, 'mc_inflatable_walrus');
both('trampoline', 'mc_trampoline', -11.6, 13.4);
both('hatch', 'mc_hatchback', 6.6, 13, 1.15);           // slid on the drive and stayed there
both('hoop', 'mc_hoop', 14, 14, -PI / 2);
// --- the back line, which hides the spawns ---
both('hedge1', 'mc_hedge_tall', -12, 19.7);
both('hedge2', 'mc_hedge_tall', -4, 20.3);
both('hedge3', 'mc_hedge_tall', 4, 19.7);
both('wagon', 'mc_wagon', 11.8, 19.6, PI / 2);          // parked on the lawn, as a statement

// --- small stories. Gnomes hug cover, so nobody walks through one. ---
const topOf = { plough: 2.95, hatch: 1.7, wagon: 1.8 };
// Embers: a firing line under the hedge, an officer at the end of it, a lookout on the wagon.
for (let i = 0; i < 5; i++) dress('mc_gnome', 2.4 + i * 0.62, -19.04, 0, 1);
dress('mc_gnome', 5.75, -19.02, -0.9, 1.15);
dress('mc_gnome', 11.2, -19.6, 0.15, 1, topOf.wagon);
// Frosts: a gnome committee behind the walrus that agrees on nothing, one asleep by the hedge, one on the hatchback.
dress('mc_gnome', -1.75, 13.72, 0.6, 1);
dress('mc_gnome', -1.35, 13.74, PI, 1.1);
dress('mc_gnome', -0.95, 13.68, -0.7, 0.95);
dress('mc_gnome', -13.6, 19.04, PI + 0.5, 1);
dress('mc_gnome', 6.1, 13.2, PI - 0.2, 1, topOf.hatch);
// Nobody knows whose side this one is on.
dress('mc_gnome', -1.95, 0, -PI / 2, 1.1, topOf.plough);

// --- the edge: garden fence just outside the play area, and the street closed by what the plough pushed there ---
const EX = 17.45, EZ = 25.45;                           // rails are 2.4 m long and overlap a little
for (let i = 0; i < 22; i++) {
  const z = -EZ + (i + 0.5) * EZ / 11;
  dress('fence_rail', -EX, z, i % 2 ? PI / 2 : -PI / 2);
  if (abs(z) > 5) dress('fence_rail', EX, z, i % 2 ? PI / 2 : -PI / 2);
}
for (let i = 0; i < 15; i++) {
  const x = -EX + (i + 0.5) * EX / 7.5;
  dress('fence_rail', x, -EZ, i % 2 ? PI : 0);
  dress('fence_rail', x, EZ, i % 2 ? 0 : PI);
}
for (let i = 0; i < 3; i++) dress('mc_kerb_berm', 17.85, -3.2 + i * 3.2, PI / 2);

// Spawns: two behind each piece of the back line.
const sx = [-12.8, -11.5, -4.7, -3.4, 3.4, 4.7, 11.2, 12.4];
const spawns = [sx.map(x => ({ x, z: -21.9 })), sx.map(x => ({ x, z: 21.9 }))];

export default {
  id: 'maple-court',
  name: 'Maple Court',
  tagline: 'Two families. One plough. No survivors.',
  size: { w: W, l: L },
  seed: 1207,
  height, surface, snow,
  colliders, props, spawns,
  // Out players stand on the west verge, behind the fence, with the whole street in view.
  bench: [
    { x: -20, y: r4(height(-20, -12)), z: -12, ry: r4(PI / 2) },
    { x: -20, y: r4(height(-20, 12)), z: 12, ry: r4(PI / 2) },
  ],
  wind: { x: 2.2, z: 0, gust: 1.6, turb: 0.7 },          // straight down the street: aim off, both sides alike
  tempC: -4,
  light: 'golden',
  sky: { disc: [81, 8.2], light: [82, 23] },             // the sun sets down the street, square to the throwing direction: nobody aims into it
  music: 'maple-court',
  // Extra, for the level's own builder: what stands outside the fence. Same fields as props.
  backdrop: [
    ['mc_house_ember', 2, -35, 0, 1], ['mc_house_frost', 2, 35, PI, 1],
    ['mc_house_neighbour', -37.5, 0.5, PI / 2, 1],
    ['mc_house_neighbour', -20.5, -37, 0.12, 1], ['mc_house_neighbour', 21, -37, -0.1, 1],
    ['mc_house_neighbour', -20.5, 37, PI - 0.12, 1], ['mc_house_neighbour', 21, 37, PI + 0.1, 1],
    ['mc_house_neighbour', 42, -17.5, 0, 1], ['mc_house_neighbour', 42, 17.5, PI, 1],
    ['mc_goose_titan', -25.4, 0, PI / 2, 1],
    ['mc_swing_set', -23, -7.4, 1.2, 1],
    ['mc_maple_tree', -23, -19.5, 0.4, 1], ['mc_maple_tree', -23, 19.5, 2.1, 1.05],
    ['mc_maple_tree', 24.6, -14, 3.3, 1.05], ['mc_maple_tree', 25.4, 13.4, 5, 0.95],
    ['pine_a', 24.5, -23.5, 0.3, 1], ['pine_b', 27, 22.5, 1.9, 1], ['pine_c', -29, -12, 0.8, 1.1], ['pine_a', -28.5, 12.5, 2.6, 1],
    ['pine_b', -10, -31.6, 1, 0.8], ['pine_c', -10, 31.5, 2, 0.9],
    ['snowman', -9, -27.2, 0.3, 1], ['snowman', 9, 27.2, PI - 0.3, 1],
    ['lantern_post', 18.6, -5.4, 0, 1], ['lantern_post', 18.6, 5.4, PI, 1], ['lantern_post', -18.7, 10.2, 2.6, 1],
    ['snow_pile', 19.4, -7.6, 0.5, 1], ['snow_pile', 21.6, 6.8, 2, 1], ['snow_pile', -19.6, -4.4, 1, 1],
    // Nobody is getting out of here until spring.
    ['mc_wagon', 29, -3.2, PI / 2 + 0.05, 1], ['mc_hatchback', 36.5, 3.1, -PI / 2 - 0.12, 1],
  ].map(([m, x, z, ry, s]) => ({ m, x, y: r4(height(x, z)), z, ry: r4(ry), s, c: null })),
};
