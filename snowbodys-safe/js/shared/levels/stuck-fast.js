// Stuck Fast. The expedition ship "Good Idea" is locked in the pack ice along the whole west side (x = -17), stern to the
// Embers, bow to the Frosts. Her mainmast came down exactly on the centre line and brought a sail with it, frozen stiff.
// Cover, ground, ice and snow are mirrored across z = 0. Only the dressing differs. Wind runs along x: no side throws into it.
// Only + - * / sqrt floor and imul are used, so every browser gets the same bits.

const W = 34, L = 50, HW = W / 2, HL = L / 2, PI = Math.PI;
const abs = v => (v < 0 ? -v : v);
const smooth = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Sine as a plain polynomial: Math.sin may differ in the last digit between browsers.
function sin(a) {
  while (a > PI) a -= 2 * PI;
  while (a < -PI) a += 2 * PI;
  if (a > PI / 2) a = PI - a;
  if (a < -PI / 2) a = -PI - a;
  const q = a * a;
  return a * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 * (1 - q / 156))))));
}
const cos = a => sin(a + PI / 2);

// ---------- ground ----------

// Old drifts: x, distance from the centre line, height, radius.
const DRIFTS = [
  [8.6, 16.6, 0.26, 3.6],
  [-7.2, 16.2, 0.20, 3.4],
  [0.4, 9.6, 0.20, 3.4],
  [9.4, 4.6, 0.12, 2.6],
];

// The rim the ice pushed up around the arena. It starts exactly at the playing edge.
function rim(x, d) {
  const ax = abs(x) - HW, az = d - HL, ox = ax > 0 ? ax : 0, oz = az > 0 ? az : 0;
  return ox || oz ? 0.55 * smooth(Math.sqrt(ox * ox + oz * oz) / 2.2) : 0;
}

// A breathing hole in the ice, well outside the edge. Somebody large uses it (see js/levels/stuck-fast.js).
const HOLE = { x: 21.6, z: 0, r: 1.9 };
function hole(x, z) {
  const dx = x - HOLE.x, dz = z - HOLE.z, q = dx * dx + dz * dz;
  return q > 9 ? 0 : 0.9 * smooth((3 - Math.sqrt(q)) / 1.35);          // walls under 48 degrees: a ball's touching point is only sharp up to there
}

function height(x, z) {
  const d = abs(z);
  let y = 0.3 * smooth((d - 14) / 9) + rim(x, d) - (x > 18 ? hole(x, z) : 0);         // each camp stands on a slightly higher floe
  for (let i = 0; i < DRIFTS.length; i++) {
    const s = DRIFTS[i], dx = x - s[0], dz = d - s[1], k = 1 - (dx * dx + dz * dz) / (s[3] * s[3]);
    if (k > 0) y += s[2] * k * k;
  }
  return y;
}

// ---------- ice, planks, snow ----------

// Metres inside (+) or outside (-) the lead: a crack that froze again, a dark slippery ribbon up the east flank.
function lead(x, z) {
  const d = abs(z);
  return 1.55 - 0.0075 * z * z - abs(x - 12.5 - 0.013 * z * z) - (d > 11 ? (d - 11) * 0.6 : 0);
}

// Duckboards: [x, z, turn], each 3.0 x 1.0 with its length along local Z. Mirrored below.
const ROAD_X = -14.0;
const BOARDS = [[ROAD_X, 0, 0]];
for (let i = 1; i <= 5; i++) BOARDS.push([ROAD_X, i * 3.1, 0], [ROAD_X, -i * 3.1, 0]);
for (const [x, d, ry] of [[8.0, 18.9, 0.1], [7.6, 15.8, 0.16]]) BOARDS.push([x, d, ry], [x, -d, -ry]);
const PLANKS = BOARDS.map(([x, z, ry]) => ({ x, z, s: sin(ry), c: cos(ry) }));

// Metres outside the nearest duckboard, negative on it.
function board(x, z) {
  let best = 9;
  for (let i = 0; i < PLANKS.length; i++) {
    const p = PLANKS[i], dx = x - p.x, dz = z - p.z;
    if (dx > 3 || dx < -3 || dz > 3 || dz < -3) continue;
    const u = abs(dx * p.c - dz * p.s) - 0.5, v = abs(dx * p.s + dz * p.c) - 1.5, m = u > v ? u : v;
    if (m < best) best = m;
  }
  return best;
}

function lattice(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + 1914;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j);
  const a = lattice(i, j), b = lattice(i + 1, j), c = lattice(i, j + 1), d = lattice(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function surface(x, z) {
  if (board(x, z) < 0) return 'wood';
  return lead(x, z) > 0 ? 'ice' : 'snow';
}

function snow(x, z) {
  const b = board(x, z), i = lead(x, z);
  if (b <= 0.06 || i >= 0) return 0;
  const even = (noise(x * 0.35, z * 0.35) + noise(x * 0.35, -z * 0.35)) * 0.5;    // same snow for both teams, no seam
  const deep = 0.07 + 0.13 * even + 0.35 * height(x, z);
  return (deep > 0.33 ? 0.33 : deep) * smooth(-i / 0.8) * (b < 9 ? smooth((b - 0.06) / 0.35) : 1);
}

// ---------- cover ----------

// Parts in the model's own space (origin on the ground, +Z = the side the owner hides on), snow caps included.
// box: [centre x, centre z, half x, half z, bottom, top]   cyl: [centre x, centre z, radius, bottom, top]
const SHAPES = {
  sf_mast_fallen: { box: [[0, 0, 4.05, 0.45, 0, 0.78], [0, 0, 3.6, 0.28, 0.78, 1.0]], cyl: [[2.76, 0, 0.78, 0, 1.72]] },
  sf_frozen_sail: { box: [[0, 0, 2.8, 0.52, 0, 1.35], [0, 0, 2.36, 0.58, 1.35, 1.75], [0, 0, 2.36, 0.42, 1.75, 2.2], [0, 0, 2.2, 0.18, 2.2, 2.5]] },
  sf_ice_block: { box: [[0, 0, 1.05, 0.45, 0, 1.1]] },
  sf_sledge: { box: [[0, 0, 1.38, 0.49, 0, 1.05]] },
  sf_lifeboat: { box: [[0, 0, 2.6, 0.58, 0, 1.0], [0, 0, 1.7, 0.7, 0, 1.0], [0, 0.13, 2.3, 0.73, 1.0, 1.32], [0, 0.17, 1.8, 0.61, 1.32, 1.62], [0, 0.28, 1.2, 0.34, 1.62, 1.88]] },
  sf_tent: { box: [[0, 0, 1.57, 1.52, 0, 1.27], [0, 0, 1.57, 1.2, 1.27, 1.45], [0, 0, 1.57, 0.96, 1.45, 1.65], [0, 0, 1.57, 0.74, 1.65, 1.85], [0, 0, 1.57, 0.48, 1.85, 2.05], [0, 0, 1.57, 0.26, 2.05, 2.2]] },
  sf_crates: { box: [[0, 0, 1.37, 0.56, 0, 1.0], [0, 0, 0.58, 0.55, 1.0, 1.95]] },
  sf_ridge_tall: { box: [[0, 0, 2.5, 0.52, 0, 2.06]] },
  sf_ridge_low: { box: [[0, 0, 1.6, 0.5, 0, 1.1]] },
  sf_barrels: { cyl: [[-0.42, 0, 0.38, 0, 1.0], [0.42, 0, 0.38, 0, 1.0]] },
};
const SUNK = 0.4;        // the lowest parts reach this far under the ground so nothing slips beneath on a slope

const colliders = [], props = [];

function dress(m, x, z, ry = 0, s = 1, y = 0) {
  props.push({ m, x, y: height(x, z) + y, z, ry, s, c: null });
}
function solid(id, m, x, z, ry = 0) {
  const y = height(x, z), sn = sin(ry), cs = cos(ry), shape = SHAPES[m];
  let n = 0;
  const name = () => (n++ ? id + '.' + n : id);
  for (const [px, pz, hx, hz, lo, hi] of shape.box || []) {
    const b = lo || -SUNK;
    colliders.push({ id: name(), t: 'box', x: x + px * cs + pz * sn, y: y + (b + hi) / 2, z: z - px * sn + pz * cs, hx, hy: (hi - b) / 2, hz, ry });
  }
  for (const [px, pz, r, lo, hi] of shape.cyl || []) {
    const b = lo || -SUNK;
    colliders.push({ id: name(), t: 'cyl', x: x + px * cs + pz * sn, y: y + b, z: z - px * sn + pz * cs, r, h: hi - b });
  }
  props.push({ m, x, y, z, ry, s: 1, c: id });
}
// The same piece on both sides. d = metres from the centre line; ry as it stands on the Frost side.
function both(id, m, x, d, ry = 0) {
  solid('f_' + id, m, x, d, ry);
  solid('e_' + id, m, x, -d, PI - ry);
}

// The ship. She heels away from the arena, so her side leans back 0.2126 m per metre; four steps follow it until it
// passes the playing edge at 5.2 m. Between z = -13 and 13 the side is straight, so balls splat on real planks.
const SIDE = -15.9, LEAN = 0.2126, STEP = 1.3;
for (let i = 0; i < 4; i++) {
  const face = SIDE - LEAN * STEP * (i + 0.5), lo = i ? i * STEP : -SUNK, hi = (i + 1) * STEP;
  colliders.push({ id: i ? 'ship.' + (i + 1) : 'ship', t: 'box', x: (face - HW) / 2, y: (lo + hi) / 2, z: 0,
    hx: (face + HW) / 2, hy: (hi - lo) / 2, hz: 13, ry: 0 });
}
props.push({ m: 'sf_ship_hull', x: -20.5, y: 0, z: 0, ry: 0, s: 1, c: 'ship' });
props.push({ m: 'sf_ship_rig', x: -20.5, y: 0, z: 0, ry: 0, s: 1, c: null });
both('collar', 'sf_ridge_tall', -16.4, 15.45, PI / 2);        // where her side curves off, the ice has closed in

// --- the centre line, open only in the whiteout: gaps of 3.7, 2.8, 3.8 and 5.4 m ---
solid('mast', 'sf_mast_fallen', -8.1, 0);
solid('sail', 'sf_frozen_sail', 1.6, 0);
solid('floe', 'sf_ridge_low', 9.9, 0);

// --- forward and risky ---
both('block', 'sf_ice_block', -2.6, 5.4, 0.12);
both('barrels', 'sf_barrels', 13.6, 5.6, 0.5);
// --- the middle ---
both('sledge', 'sf_sledge', 6.4, 7.6, -0.3);
both('boat', 'sf_lifeboat', -9.2, 10.6, 0.14);
both('tent', 'sf_tent', 4.2, 13.4, 0);
both('crates', 'sf_crates', 12.0, 12.2, -0.2);
both('ridge', 'sf_ridge_low', -3.4, 14.4, -0.16);
// --- the back line, which hides the spawns ---
both('back1', 'sf_ridge_tall', -11.5, 19.9);
both('back2', 'sf_ridge_tall', -3.9, 20.2, PI);
both('back3', 'sf_ridge_tall', 4.0, 19.9);
both('back4', 'sf_ridge_tall', 11.8, 20.1, PI);

// ---------- dressing: flat, on top of something, or outside the edge, so nobody walks through it ----------

for (const [x, z, ry] of BOARDS) dress('sf_planks', x, z, ry);

// Embers, at the stern: a concert party. The gramophone plays from the crates.
dress('sf_gramophone', 12.95, -12.39, 0.4, 1, 1.0);
dress('sf_sled_dog', 3.2, -15.25, 0.1); dress('sf_sled_dog', 4.35, -15.25, 2.9, 0.95);   // asleep behind the tent
// Frosts, at the bow: a snowman who outranks everybody present.
dress('snowman', 20.4, 21.5, -PI / 2 - 0.2, 1.1);
dress('sf_sled_dog', 5.1, 15.25, 0.4); dress('sf_sled_dog', -9.9, 11.7, 3.0, 0.95);    // one found the lifeboat

// The edge: broken ice all the way round, thrown up by the pressure, just outside the playing area. Never in a straight line.
const N = (i, k) => lattice(i * 7 + 3, k * 13 + 5);                    // 0..1, always the same
function rubble(m, x, z, inX, inZ, i, k, back) {                       // (inX, inZ) points to the arena; never reaches over the edge
  const turn = (N(i, k) - 0.5) * 0.5, s = 0.86 + N(i, k + 1) * 0.42, out = 0.62 * s + abs(sin(turn)) * 1.6 * s + back + N(i, k + 2) * 0.35;
  const px = x - inX * out, pz = z - inZ * out;
  dress(m, px, pz, (inX ? PI / 2 : 0) + (N(i, k + 3) > 0.5 ? PI : 0) + turn, s, -0.10 * N(i, k + 4));
}
for (let i = 0; i < 17; i++) { const z = -24.6 + i * 3.08; if (abs(z) > 2.2) rubble('sf_ridge_low', HW, z, -1, 0, i, 0, 0); }       // a gate in the middle, for the swimmer
for (let i = 0; i < 12; i++) for (const k of [1, -1]) rubble('sf_ridge_low', -16.9 + i * 3.08, k * HL, 0, -k, i, k > 0 ? 9 : 17, 0);
for (const k of [1, -1]) for (let i = 0; i < 2; i++) rubble('sf_ridge_low', -HW, k * (20.1 + i * 3.1), 1, 0, i, k > 0 ? 25 : 33, 0);
// a second, higher line behind it, with gaps
for (const k of [1, -1]) {
  for (const [x, i] of [[-15.0, 0], [-10.8, 1], [12.4, 4], [16.2, 5]]) rubble('sf_ridge_tall', x, k * HL, 0, -k, i, k > 0 ? 41 : 49, 2.0);
  for (const [z, i] of [[4.9, 0], [19.6, 1], [23.8, 2]]) rubble('sf_ridge_tall', HW, k * z, -1, 0, i, k > 0 ? 57 : 65, 3.6);
}
// round the breathing hole: what the swimmer broke on the way up
for (const [a, r, s, m] of [[0.5, 3.0, 0.50, 'sf_ridge_low'], [1.7, 2.9, 0.62, 'sf_ridge_low'], [2.6, 3.0, 0.42, 'sf_ridge_tall'], [3.6, 3.1, 0.55, 'sf_ridge_low'], [5.5, 2.9, 0.48, 'sf_ridge_tall']])
  dress(m, HOLE.x + sin(a) * r, HOLE.z + cos(a) * r, a + 0.2, s, -0.12);

// Two grandstands of ice for the regulars: a front row, and a back row one block higher. The penguins move, so the builder places them.
const STANDS = [];
for (const k of [1, -1]) for (let i = 0; i < 3; i++) {
  const z = k * (14.95 + i * 2.2), t = PI / 2 + (N(i, k + 70) - 0.5) * 0.08, a = height(19.75, z), b = height(20.8, z);
  dress('sf_ice_block', 19.75, z, t - PI); dress('sf_ice_block', 20.8, z, t, 1.02); dress('sf_ice_block', 20.85, z + 0.12 * k, t - PI, 1, 1.02);
  for (let j = 0; j < 3; j++) STANDS.push({ x: 19.75, y: a + 1.05, z: z + (j - 1) * 0.68, ry: -PI / 2, side: k });
  for (let j = 0; j < 3; j++) if ((i * 3 + j) % 4 !== 1) STANDS.push({ x: 20.85, y: b + 2.08, z: z + (j - 0.8) * 0.7, ry: -PI / 2, side: k });
}
for (const k of [1, -1]) {
  dress('lantern_post', 18.7, 2.35 * k, -PI / 2); dress('lantern_post', 18.9, 22.6 * k, -PI / 2);
  dress('lantern_post', -8.0, 26.9 * k, k > 0 ? PI : 0); dress('lantern_post', 8.0, 26.9 * k, k > 0 ? PI : 0);
  dress('snow_pile', 20.4, 25.4 * k, 0.7 * k); dress('snow_pile', 23.6, 5.6 * k, 1.9 * k, 1.2); dress('snow_pile', -19.0, 26.6 * k, -0.4 * k, 1.3);
  // each side's base camp, lamps lit, a stone's throw behind the line
  const y = k > 0 ? PI : 0, at = (m, x, d, ry, s = 1, up = 0) => dress(m, x, k * (HL + d), y + ry, s, up);
  at('sf_tent', -5.0 * k, 6.4, 0.12); at('sf_tent', 6.0 * k, 7.0, -0.28);
  at('sf_crates', 0.6 * k, 5.6, 0.35); at('sf_sledge', 10.6 * k, 5.0, 0.7); at('sf_barrels', -9.0 * k, 5.4, 0.4);
  at('sf_sled_dog', 1.9 * k, 4.5, 1.2); at('sf_sled_dog', 2.8 * k, 4.9, -0.6, 0.94);
}
dress('sf_lifeboat', -14.6, -30.2, 0.5); dress('sf_ice_block', 14.8, 30.6, 0.4); dress('sf_ice_block', 14.9, 30.6, 0.2, 0.8, 1.05);   // the Frosts are building something. It is a second wall

// Beyond the edge: broken ice as big as houses, low places to see the bergs through, then the bergs. [x, z, turn, size, sunk, tilt]
const GIANTS = [[28.5, -21, -1.35, 1.05, 0.5, 0], [30.5, 11.0, 1.55, 1.15, 2.6, 0], [27, 34, 3.95, 1.2, 0.6, 0], [40, -2.5, -1.5, 1.35, 1.6, 0], [0.5, -41.5, 3.05, 1.1, 2.5, 0], [15, -38, -0.25, 1.25, 0.6, 0],
  [-13, 39.5, 3.3, 1.2, 0.6, 0], [9.5, 41, -0.1, 1.1, 2.5, 0], [-30, -31, 0.9, 1.2, 0.6, 0], [-37, 2, -1.5, 1.0, 0.9, 0], [-33, 33, 2.4, 1.15, 0.7, 0]];
const SLABS = [[29.5, -10.5, -1.75, 1.9, 0.5, 0.13], [32.5, -6.0, -1.2, 1.35, 0.3, -0.18], [30, 21.5, -1.7, 2.2, 0.8, -0.10], [33.5, 27, 1.2, 1.5, 0.3, 0.16], [25.5, -31.5, -0.8, 1.8, 0.5, 0.12], [-13.5, -39, 0.2, 2.1, 0.6, -0.12], [-20, -41, -0.3, 1.5, 0.3, 0.2],
  [0, 40, 3.0, 1.7, 0.9, 0.14], [18.5, 38, 3.4, 2.0, 0.6, -0.13], [-36, -14, 1.5, 2.3, 0.7, 0.10], [-39, -21, 1.9, 1.7, 0.3, -0.17], [-36, 17, 1.7, 2.1, 0.6, -0.12], [-23, 41, 2.9, 1.7, 0.4, 0.15], [44, 14, 1.4, 2.2, 0.9, 0.1], [43, -24, -1.2, 2.0, 0.6, -0.15]];
const BERGS = [[98, -34, -1.4, 1.1, 1.2, 0], [120, 52, 1.1, 1.5, 1.2, 0], [-34, 122, 2.9, 1.35, 1.2, 0], [30, -122, 3.4, 1.2, 1.2, 0], [-112, -56, 1.3, 1.5, 1.2, 0], [60, 112, 0.6, 0.9, 1.2, 0], [-70, -108, 0.7, 1.0, 1.2, 0]];
for (const [m, list] of [['sf_ridge_giant', GIANTS], ['sf_ridge_tall', SLABS], ['sf_berg', BERGS]]) for (const [x, z, ry, s, sunk, tilt] of list) { dress(m, x, z, ry, s, -sunk); if (tilt) props[props.length - 1].rz = tilt; }
for (let i = 0; i < 16; i++) { const a = i * 2.39996, r = 37 + N(i, 90) * 16; if (abs(sin(a) * r) > 24 || abs(cos(a) * r) > 38) dress('snow_pile', sin(a) * r, cos(a) * r, N(i, 91) * 6 - 3, 1.6 + N(i, 92) * 2.2, -0.15); }

// ---------- people ----------

const SX = [-12.2, -10.8, -4.6, -3.2, 3.3, 4.7, 11.1, 12.5];
const spawns = [SX.map(x => ({ x, z: -21.55 })), SX.map(x => ({ x, z: 21.55 }))];

export default {
  id: 'stuck-fast',
  name: 'Stuck Fast',
  tagline: 'The ship is called the Good Idea. She was not.',
  size: { w: W, l: L },
  seed: 1914,
  height, surface, snow,
  colliders, props, spawns,
  // Ground point in the middle of the row of out players: on the east rim, looking across the field at the ship.
  bench: [
    { x: 20, y: height(20, -10.5), z: -10.5, ry: -PI / 2 },
    { x: 20, y: height(20, 10.5), z: 10.5, ry: -PI / 2 },
  ],
  wind: { x: -2.6, z: 0, gust: 1.9, turb: 0.6 },           // off the open ice, towards the ship
  tempC: -24,
  light: 'moonlit',
  // The moon stands south-east, over the grandstands, and shines full on the ship's side. Neither team looks into it.
  sky: {
    disc: [110, 25], light: [104, 42], discSize: 3.1,
    sun: [0.66, 0.82, 1], sunI: 1.9,
    zenith: [0.006, 0.015, 0.045], mid: [0.018, 0.044, 0.092], anti: [0.030, 0.058, 0.100], toward: [0.115, 0.165, 0.225],
    glow: [0.13, 0.18, 0.24], glowPow: 7,
    fog: 0.0050, fogStart: 15, falloff: 0.014,
    hemiSky: [0.20, 0.36, 0.62], hemiGround: [0.13, 0.17, 0.26], hemiI: 0.62, env: 0.85,
    cloud: { cover: 0.55, lit: [0.55, 0.66, 0.84], shade: [0.020, 0.032, 0.056] }, stars: 0.85, milky: 0.45,
    grade: { exposure: 1.10 },
  },
  music: 'stuck-fast',
  // Extra, for the level's own builder: where the swimmer comes up, and the penguins' seats.
  hole: HOLE,
  stands: STANDS,
};
