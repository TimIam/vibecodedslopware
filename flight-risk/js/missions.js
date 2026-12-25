// Every test the academy sets. Heights: y is absolute, agl is metres above the ground below.
// Ring kinds: 'ring' (fly through, facing along the route), 'flat' (fall through, facing up),
// 'balloon' (touch it). Targets: 'pad' (circle), 'runway', 'deck' (a moving boat).
import { RUNWAY, TOWER, LIGHTHOUSE, BUILDINGS, TOWN, flatPad, ground } from './terrain.js';

const PI = Math.PI;
// A mid-height roof on the west side of town, for the courier test.
const ROOF = BUILDINGS.filter(b => b[5] === TOWN.h && b !== TOWER && b[4] >= 14)
  .sort((a, b) => Math.hypot(a[0] - 560, a[1] - 1100) - Math.hypot(b[0] - 560, b[1] - 1100))[0];
export const LICENSES = [
  { id: 'learner', name: 'Learner Permit', blurb: 'Read the brochure, sign the waiver, try not to land in the lake.' },
  { id: 'private', name: 'Private License', blurb: 'Thermals, rooftops and party balloons. Marv calls this the "real" course.' },
  { id: 'ace', name: 'Ace Rating', blurb: 'Canyons, lighthouses and a moving boat. Nobody has passed it. Nobody has tried.' },
];

export const MISSIONS = [
  // ── Learner Permit ─────────────────────────────────────────────
  {
    id: 'l1-glider', lic: 0, craft: 'glider', title: 'First Flight',
    brief: 'Glide through the four rings and land on the meadow target. You start a little high: lose height with gentle S-turns, because a dive only turns it into speed. Flare just above the grass.',
    start: { x: 10, z: -330, y: 222, yaw: PI + .25, v: 11, gamma: -.08 },
    wind: [0, 0],
    rings: [{ x: -40, z: -110, y: 182 }, { x: -110, z: 70, y: 154 }, { x: -230, z: 160, y: 131 }, { x: -205, z: 255, y: 112 }],
    target: { kind: 'pad', x: -120, z: 360, r: 32 },
    par: 70, limit: 240, weights: { rings: 40, land: 30, soft: 15, time: 15 },
  },
  {
    id: 'l1-jetpack', lic: 0, craft: 'jetpack', title: 'Hop Along',
    brief: 'Space to burn, Shift to hover-ish. Lift off, thread the rings, and set down on the pad by the runway. Fuel is not free.',
    start: { x: -1000, z: 470, agl: 0, yaw: -PI / 2, fuel: 100 },
    wind: [0, 0],
    rings: [{ x: -920, z: 470, agl: 16 }, { x: -820, z: 430, agl: 30 }, { x: -720, z: 470, agl: 24 }, { x: -650, z: 440, agl: 14 }],
    target: { kind: 'pad', x: -580, z: 460, r: 11 },
    par: 50, limit: 150, weights: { rings: 40, land: 30, soft: 15, time: 15 },
  },
  {
    id: 'l1-plane', lic: 0, craft: 'plane', title: 'Final Approach',
    brief: 'The Gull 150 is already up. Follow the rings round onto the runway, cut the throttle (Shift), and flare just before the wheels touch. Wings level, main wheels first: drop it on and it bounces, and every bounce costs marks.',
    start: { x: -2050, z: -40, y: 152, yaw: PI, v: 36, throttle: .3 },
    wind: [0, 0],
    rings: [{ x: -2010, z: 220, y: 128 }, { x: -1880, z: 460, y: 100 }, { x: -1640, z: 560, y: 70 }, { x: -1380, z: 560, y: 43 }],
    target: { kind: 'runway', r: 160 },
    par: 70, limit: 240, weights: { rings: 40, land: 25, soft: 20, time: 15 },
  },
  {
    id: 'l1-sky', lic: 0, craft: 'skydiver', title: 'Leap of Faith',
    brief: 'You jump from 3,000 m. Tip with WASD and release to hold your angle; tip back the other way and you stop at flat. A light breeze drifts you east. Glide through three hoops, then open the chute with Space. Steer with A and D. Hard turns cost height. Flare with S about two metres up: it works once, so too early is wasted.',
    start: { x: -100, z: -362, y: 3000, yaw: PI },
    wind: [1.5, 0],
    rings: [{ x: -100, z: -150, y: 2450, kind: 'flat', r: 34 }, { x: -50, z: -40, y: 1900, kind: 'flat', r: 34 }, { x: -70, z: 90, y: 1350, kind: 'flat', r: 34 }],
    target: { kind: 'pad', x: -60, z: 260, r: 24 },
    par: 150, limit: 420, weights: { rings: 40, land: 35, soft: 15, time: 10 },
  },
  // ── Private License ────────────────────────────────────────────
  {
    id: 'l2-glider', lic: 1, craft: 'glider', title: 'Thermal Fever',
    brief: 'You start too low for the mountain. Circle tight inside the shimmering thermals to climb, then take the rings and glide home to the meadow.',
    start: { x: -420, z: 170, y: 150, yaw: .2, v: 11 },
    wind: [0, 0],
    thermals: [{ x: -330, z: -10, r: 80, w: 4.8, top: 480 }, { x: 260, z: -60, r: 70, w: 3.5, top: 420 }],
    rings: [{ x: -160, z: -200, y: 350 }, { x: 100, z: -170, y: 315 }, { x: 150, z: 80, y: 275 }],
    target: { kind: 'pad', x: -120, z: 360, r: 22 },
    par: 240, limit: 420, weights: { rings: 45, land: 25, soft: 15, time: 15 },
  },
  {
    id: 'l2-jetpack', lic: 1, craft: 'jetpack', title: 'Rooftop Courier',
    brief: 'Touch down on the two marked roofs (any order), then land on the beach pad. Each touchdown has to be gentle.',
    start: { x: 700, z: 1060, agl: 0, yaw: 0, fuel: 150 },
    wind: [0, 0],
    rings: [],
    pads: [{ x: TOWER[0], z: TOWER[1], r: 8 }, { x: ROOF[0], z: ROOF[1], r: 8 }],
    target: { kind: 'pad', x: 340, z: 1210, r: 10 },
    par: 75, limit: 200, weights: { pads: 40, land: 30, soft: 15, time: 15 },
  },
  {
    id: 'l2-plane', lic: 1, craft: 'plane', title: 'Balloon Pop',
    brief: 'Pop the eight party balloons around the crater lake, then come back round and land on the runway, heading east. Marv paid for these balloons personally.',
    start: { x: -1000, z: -480, y: 200, yaw: -PI / 2, v: 38, throttle: .6 },
    wind: [0, 0],
    rings: [
      { x: -620, z: -420, y: 210, kind: 'balloon' }, { x: -300, z: -460, y: 240, kind: 'balloon' }, { x: 0, z: -250, y: 250, kind: 'balloon' },
      { x: 60, z: 60, y: 200, kind: 'balloon' }, { x: -150, z: 250, y: 160, kind: 'balloon' }, { x: -500, z: 270, y: 130, kind: 'balloon' },
      { x: -900, z: 300, y: 115, kind: 'balloon' }, { x: -1300, z: 380, y: 95, kind: 'balloon' },
    ],
    target: { kind: 'runway', r: 160 },
    par: 135, limit: 300, weights: { rings: 50, land: 20, soft: 15, time: 15 },
  },
  {
    id: 'l2-sky', lic: 1, craft: 'skydiver', title: 'Downtown Drop',
    brief: 'Jump over the harbour and land on the tallest roof in town. There is a breeze from the west. Anywhere else is a walk of shame (but not a fail).',
    start: { x: 418, z: 645, y: 3200, yaw: -2.5 },
    wind: [2.8, 0],
    rings: [{ x: 560, z: 820, y: 2650, kind: 'flat', r: 30 }, { x: 640, z: 880, y: 2100, kind: 'flat', r: 30 }, { x: 680, z: 940, y: 1550, kind: 'flat', r: 30 }, { x: 700, z: 960, y: 1050, kind: 'flat', r: 30 }],
    target: { kind: 'pad', x: TOWER[0], z: TOWER[1], r: 11 },
    par: 150, limit: 420, weights: { rings: 40, land: 35, soft: 15, time: 10 },
  },
  // ── Ace Rating ─────────────────────────────────────────────────
  {
    id: 'l3-glider', lic: 2, craft: 'glider', title: 'Gutter Gulch',
    brief: 'Drop into the canyon and stay below the rim. Five rings, a crosswind, and a landing on the gravel bar near the far end.',
    start: { x: 840, z: -330, y: 181, yaw: -2.88, v: 11 },
    wind: [0, 1.6],
    rings: [{ x: 900, z: -100, y: 147 }, { x: 940, z: 60, y: 126 }, { x: 1060, z: 180, y: 104 }, { x: 1180, z: 300, y: 82 }, { x: 1340, z: 340, y: 61 }],
    target: { kind: 'pad', x: 1555, z: 399, r: 22, tight: true },
    par: 90, limit: 300, weights: { rings: 45, land: 25, soft: 15, time: 15 },
  },
  {
    id: 'l3-jetpack', lic: 2, craft: 'jetpack', title: 'Lighthouse Keeper',
    brief: 'Hop the rings out over the sea and land on top of the lighthouse. Fuel is tight; skimming low saves it, ditching does not.',
    start: { x: -1600, z: -650, agl: 0, yaw: PI / 2 + .25, fuel: 100 },
    wind: [-1, 0],
    rings: [{ x: -1700, z: -680, agl: 18 }, { x: -1820, z: -710, agl: 14 }, { x: -1940, z: -740, agl: 24 }],
    target: { kind: 'pad', x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, r: 7 },
    par: 55, limit: 150, weights: { rings: 35, land: 35, soft: 15, time: 15 },
  },
  {
    id: 'l3-plane', lic: 2, craft: 'plane', title: 'Gulch Run',
    brief: 'Fly the Gull down Gutter Gulch to the sea, below the rim, then follow the south coast home and land on the runway heading east. Bank hard, the walls are close.',
    start: { x: 860, z: -300, y: 110, yaw: -2.92, v: 36, throttle: .6 },
    wind: [0, 0],
    rings: [{ x: 935, z: 30, agl: 40 }, { x: 1180, z: 300, agl: 40 }, { x: 1500, z: 380, agl: 40 }, { x: 1780, z: 480, y: 40 },
      { x: 1500, z: 1250, y: 70 }, { x: 400, z: 1380, y: 60 }, { x: -800, z: 1150, y: 90 }],
    target: { kind: 'runway', r: 160 },
    par: 200, limit: 420, weights: { rings: 45, land: 25, soft: 15, time: 15 },
  },
  {
    id: 'l3-sky', lic: 2, craft: 'skydiver', title: 'Deck Landing',
    brief: 'The academy ferry is chugging across the bay. Fall through the rings and land on its deck. The water is cold and the ferry does not stop.',
    start: { x: -55, z: 1350, y: 3000, yaw: PI / 2 },
    wind: [0, 2],
    rings: [{ x: -260, z: 1380, y: 2450, kind: 'flat', r: 28 }, { x: -300, z: 1440, y: 1900, kind: 'flat', r: 28 }, { x: -280, z: 1500, y: 1350, kind: 'flat', r: 28 }],
    target: { kind: 'deck', x: -420, z: 1560, r: 9, vx: 2.4, vz: 0, deck: 3 },
    par: 150, limit: 420, weights: { rings: 30, land: 45, soft: 15, time: 10 },
  },
];

export const FREE = {
  glider: { x: 240, z: -620, y: 700, yaw: PI, v: 12 },
  plane: { x: RUNWAY.x - RUNWAY.len / 2 + 30, z: RUNWAY.z, agl: 0, yaw: -PI / 2, v: 0, throttle: 0, onGround: true },
  jetpack: { x: RUNWAY.x - 180, z: RUNWAY.z - 30, agl: 0, yaw: -PI / 2, fuel: 100 },
  skydiver: { x: 0, z: 0, y: 2200, yaw: PI },
};

// Flatten every landing circle that sits on open ground (not roofs, the lighthouse or the ferry).
for (const m of MISSIONS) {
  const t = m.target;
  if (t.kind === 'pad' && ground(t.x, t.z)[1] === 'land') flatPad(t.x, t.z, t.r);
}

export const RATINGS = [[90, 'Ace', 3], [75, 'Solid', 2], [55, 'Pass', 1], [0, 'Fail', 0]];
export const rate = s => RATINGS.find(r => s >= r[0]);
