// Last Chair. The foot of a ski hill at dawn: the lift runs out along the centre line (x axis) and up the mountain in the east.
// It never stopped for the night, and its last passenger never got off.
// Cover is mirrored across z = 0, so each side sees the same hill. Only the dressing differs.
// Slope, wind and low sun all run along x, so neither side throws uphill, upwind or into the light.

const W = 34, L = 50, PI = Math.PI;
const r4 = v => Math.round(v * 1e4) / 1e4;      // hides last-digit differences in sin/cos between browsers
const smooth = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const abs = v => (v < 0 ? -v : v);

const DECK = 20.9, DECK_END = 30.2;             // the wooden terraces lie between these distances from the centre line
const LIFT_X = -11.5, TOWER_X = 1.5;

// Soft rollers: x, distance from the centre line, radius, height.
const ROLLERS = [[-5.2, 0, 4.6, 0.36], [-14, 6.6, 3.6, 0.2], [9.6, 9.8, 4.2, 0.2], [-2.6, 15.2, 3.8, 0.16], [14.6, 14.4, 3.8, 0.18]];

function height(x, z) {
  const d = abs(z);
  let y = 0.03 * x * (1 - smooth((d - 13.5) / 7));       // the run-out; level where the deck boards lie
  for (let i = 0; i < ROLLERS.length; i++) {
    const s = ROLLERS[i], dx = x - s[0], dz = d - s[1], k = 1 - (dx * dx + dz * dz) / (s[2] * s[2]);
    if (k > 0) y += s[3] * k * k;
  }
  return x > 19 ? y + hill(x, z) : y;
}

// Outside the fence the hill gets serious. A long concave face, so that all of it can be seen from the bottom, with a shoulder where
// the lift ends. The scene carries the same shape on past the drawn ground (72 m), and puts a summit behind it.
function hill(x, z) {
  const u = x - 19, d = abs(z); if (u <= 0) return 0;
  let y = u < 30 ? 0.0055 * u * u : 4.95 + 0.33 * (u - 30);
  if (u > 55) { const k = (u < 150 ? u : 150) - 55; y += 0.00105 * k * k; if (u > 150) y += 0.2 * (u - 150); }
  if (u > 215) { const k = u - 215; y -= 0.44 * (k < 25 ? k * k / 50 : k - 12.5); }
  const wide = 1 - smooth((d - 26 - 0.3 * u) / (40 + 0.35 * u));
  const bumps = smooth((d - 15) / 9) * smooth(u / 14) * (0.55 * Math.sin(x * 0.23 + z * 0.17) + 0.45 * Math.sin(z * 0.31 - x * 0.11) + 0.5);
  return y * wide + bumps * wide;
}

// The loading spot, scraped to ice by a season of ski edges.
const iceAt = (x, z) => {
  const u = (x + 8.2) / 2.0, v = z / 1.5;
  return u * u + v * v;
};

function surface(x, z) {
  if (iceAt(x, z) < 1) return 'ice';
  return abs(z) > DECK && abs(z) < DECK_END && abs(x) < 17.2 ? 'deck' : 'snow';
}

function snow(x, z) {
  const d = abs(z);
  const groomed = 0.11 + 0.17 * smooth((abs(x) - 13.2) / 3);        // soft and deep where the groomer does not reach
  const swept = d < 28 ? smooth((DECK - d) / 0.5) : smooth((d - DECK_END) / 0.5);
  return groomed * smooth((iceAt(x, z) - 0.85) / 0.7) * (abs(x) < 17.2 ? swept : 1);
}

// Shapes: parts in the model's own space (faces +Z, origin on the ground), measured to the top of the snow on it.
// box: [centre x, centre z, half x, half z, bottom, top]   cyl: [z, radius, bottom, top]
const SHAPES = {
  lc_station: { box: [[0, 0, 0.8, 0.8, 0, 4.8], [0, 0, 1.7, 1.35, 5.85, 7.1]] },
  lc_lift_hut: { box: [[0, 0, 1.3, 1.1, 0, 2.32], [0, 0, 1.3, 0.5, 2.32, 2.6]] },
  lc_tower: { cyl: [[0, 0.62, 0, 2.0], [0, 0.32, 2.0, 6.4]], box: [[0, 0, 0.3, 2.3, 6.45, 6.9]] },
  lc_finish_arch: { box: [[-2.7, 0, 0.3, 0.3, 0, 3.3], [2.7, 0, 0.3, 0.3, 0, 3.3], [0, 0, 3.0, 0.3, 3.3, 4.2]] },
  lc_snowcat: { box: [[0, 2.75, 1.6, 0.25, 0, 1.15], [0, 1.1, 1.35, 1.4, 0, 1.2], [0, 1.09, 1.26, 1.34, 1.2, 2.6], [0, -1.55, 1.35, 1.25, 0, 1.45]] },
  lc_hay_low: { box: [[0, 0, 1.5, 0.5, 0, 1.1]] },
  lc_hay_tall: { box: [[0, 0, 1.3, 0.55, 0, 2.0]] },
  lc_net_roll: { box: [[0, 0, 1.4, 0.45, 0, 1.05]] },
  lc_snow_gun: { box: [[0, 0, 0.95, 0.95, 0, 0.85], [0, 0, 0.6, 0.9, 1.12, 2.04], [0, 0, 0.36, 0.9, 0.85, 2.24]] },      // two boxes make a round barrel
  lc_ski_rack: { box: [[0, 0, 1.6, 0.4, 0, 1.0], [0, 0, 1.6, 0.27, 1.0, 1.85]] },       // leans in towards the top
  lc_windbreak: { box: [[0, 0, 3.3, 0.25, 0, 2.15]] },
};

const colliders = [], props = [];
const SINK = 0.3;       // colliders reach this far under the snow so no ball slips beneath on a slope

const place = (m, x, z, ry = 0, s = 1, y = 0) =>
  ({ m, x: r4(x), y: r4(height(x, z) + y), z: r4(z), ry: r4(ry), s, c: null });
const dress = (...a) => props.push(place(...a));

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
// Same thing on both sides of the lift line. d = metres from it; ry as it stands on the Ember side.
function both(id, m, x, d, ry = 0) {
  solid('e_' + id, m, x, -d, ry);
  solid('f_' + id, m, x, d, PI - ry);
}

// --- the lift line: open only in the whiteout ---
solid('hut', 'lc_lift_hut', -15.9, 0, PI / 2);            // its window looks at the loading spot; its back is on the fence
solid('station', 'lc_station', LIFT_X, 0);
solid('tower', 'lc_tower', TOWER_X, 0);
solid('arch', 'lc_finish_arch', 9.8, 0, PI / 2);          // the race came down from the east and ends here

// --- forward and risky ---
both('net', 'lc_net_roll', -6.8, 6.2, -0.2);
both('hay', 'lc_hay_low', 5.2, 7.2, 0.14);
// --- the middle ---
both('gun', 'lc_snow_gun', 13.6, 9.0, -0.5);              // aimed over the lift line, at the other team
both('cat', 'lc_snowcat', -10.4, 12.7, 0.5);
both('stack', 'lc_hay_tall', -1.2, 12.4, -0.1);
both('skis', 'lc_ski_rack', 7.4, 14.6, 0.16);
// --- the back line, which hides the spawns ---
both('screen1', 'lc_windbreak', -9.5, 20.3);
both('screen2', 'lc_windbreak', 0, 20.3);
both('screen3', 'lc_windbreak', 9.5, 20.3);

// --- the edge: crash netting along the run, rails around the terraces, all just outside the play area ---
for (let i = 0; i < 13; i++) {
  dress('lc_crash_net', -17.45, -24 + i * 4, PI / 2);
  dress('lc_crash_net', 17.45, -24 + i * 4, -PI / 2);
}
for (let i = 0; i < 17; i++) {
  dress('fence_rail', -16 + i * 2, -25.45);
  dress('fence_rail', -16 + i * 2, 25.45);
}

// Spawns: behind the windbreaks, on the boards.
const sx = [-11.4, -9.5, -7.6, -1.1, 1.1, 7.6, 9.5, 11.4];
const spawns = [sx.map(x => ({ x, z: -21.6 })), sx.map(x => ({ x, z: 21.6 }))];

// --- outside the fence ---
const backdrop = [place('lc_lodge', 0, -38.6, 0), place('lc_patrol_hut', -7.5, 36.4, PI)];
const bg = (...a) => backdrop.push(place(...a));

// Embers: the lodge terrace. A row of deck chairs facing the war, a snowman in the best seat, one chair turned away in protest.
for (let i = 0; i < 8; i++) if (i !== 3) bg('lc_deck_chair', -12.6 + i * 3.6, -27.0, i === 6 ? PI - 0.4 : 0.06 * (i % 3 - 1));
bg('snowman', -1.8, -27.0, 0);
bg('lantern_post', -16.4, -28.6, 0); bg('lantern_post', 16.4, -28.6, PI);
// Frosts: race headquarters. Spare gates in a drilled line, and three snowmen waiting for their medals.
for (let i = 0; i < 5; i++) bg('lc_slalom_gate', 4.4 + i * 2.6, 31.6, PI);
bg('snowman', 6.4, 28.0, PI, 0.9, 0.42); bg('snowman', 8.4, 28.0, PI, 1.1, 0.7); bg('snowman', 10.4, 28.0, PI, 0.75, 0.24);     // on the podium the scene builds
bg('lc_deck_chair', -13.5, 27.3, PI + 0.3);               // the head judge's
bg('lantern_post', -16.4, 28.6, 0); bg('lantern_post', 16.4, 28.6, PI);

// The race course down to the finish arch. Racers go round the outside of each gate, and so clear of the lift towers.
const course = { first: 26, gap: 11, gates: 6, side: 2.7, line: 4.2 };       // line: how far from the middle a racer gets
for (let i = 0; i < course.gates; i++) bg('lc_slalom_gate', course.first + i * course.gap, i % 2 ? course.side : -course.side, PI / 2);
for (const [x, z, ry] of [[22.6, -14.6, PI + 0.35], [23.4, 14.8, -0.35], [44, -14.4, PI - 0.2], [46, 14.8, 0.15]]) bg('lc_snow_gun', x, z, ry);
bg('snow_pile', -19.6, -4.6, 0.5); bg('snow_pile', -20.2, 4.9, 2.2); bg('snow_pile', 19.8, -13.2, 1.2); bg('snow_pile', 19.8, 13.4, 4);
bg('snow_pile', 18.95, 0.3, PI / 2, 1.15);                // what stops the racers

// Forest: both flanks of the run and the west bank. Mirrored in place, varied in kind, turn and size.
const PINES = [[-24, 17], [-27, 11.5], [-30, 19], [-29, 4.5], [-34, 8], [-23, 25], [-30, 28], [23, 20], [27, 24], [32, 19.5], [37, 23.5], [42, 18.5],
  [48, 21.5], [54, 18], [45, 28], [59, 23], [30, 30]];
PINES.forEach(([x, d], i) => {
  bg('pine_' + 'abc'[i % 3], x, -d, i * 1.7, 0.9 + (i % 4) * 0.09, -0.1);
  bg('pine_' + 'abc'[(i + 1) % 3], x + 0.8, d, i * 2.3, 0.92 + (i % 5) * 0.07, -0.1);
});

// --- the lift, for the level's builder. It goes up on +z and comes back on -z; chairs swing round the wheel at the bottom ---
const liftY = x => r4(height(x, 0) + 6.95);               // the rope sits just on top of a tower's arm
const TOWERS = [26, 48, 74];
for (const x of TOWERS) bg('lc_tower', x, 0);
const WHEEL_Y = r4(height(LIFT_X, 0) + 5.35), WHEEL_R = 2.2;
colliders.push({ id: 'wheel', t: 'cyl', x: LIFT_X, y: r4(WHEEL_Y - 0.2), z: 0, r: WHEEL_R, h: 0.4 });
const lift = {
  wheel: { m: 'lc_bullwheel', x: LIFT_X, y: WHEEL_Y, z: 0, r: WHEEL_R },             // origin at its hub, spins about Y
  rope: [{ x: LIFT_X, y: WHEEL_Y }, ...[TOWER_X, ...TOWERS].map(x => ({ x, y: liftY(x) }))],   // straight between points
  side: WHEEL_R,                                          // the rope runs at z = +side (up) and z = -side (down)
  chair: 'lc_chair', spacing: 9, speed: 2.2,              // chair origin = its grip on the rope; it hangs 2.3 m and faces +Z
  passenger: { m: 'snowman', chair: 0, s: 0.62 },         // the last chair of the night. Nobody has told him.
};

export default {
  id: 'last-chair',
  name: 'Last Chair',
  tagline: 'The lift is closed. Nobody told the lift.',
  size: { w: W, l: L },
  seed: 8848,
  height, surface, snow,
  colliders, props, spawns,
  // Out players stand below the lift station, behind the netting, with the whole hill in view.
  bench: [
    { x: -20, y: r4(height(-20, -11)), z: -11, ry: r4(PI / 2) },
    { x: -20, y: r4(height(-20, 11)), z: 11, ry: r4(PI / 2) },
  ],
  wind: { x: -2.4, z: 0, gust: 2.0, turb: 0.6 },         // cold air sliding down the mountain: aim uphill, both sides alike
  tempC: -9,
  light: 'dawn',
  music: 'last-chair',
  // Extras: scenery outside the fence, the slope beyond it, the race course, the lift, and the groomer's ridges (they run along x; metres).
  backdrop, hill, course, lift,
  corduroy: { along: 'x', period: 0.24, depth: 0.022 },
};
