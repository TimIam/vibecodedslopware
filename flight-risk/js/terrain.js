// Gull Key, the island the academy leases. Pure functions only (no three.js) so
// the headless bot and the renderer agree on every metre of ground.
// Axes: x east, z south, y up. Sea level is y = 0.

export const SIZE = 4800, HALF = SIZE / 2;

const SEED = 0x51ab;
function hash(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) ^ SEED;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const fade = t => t * t * (3 - 2 * t);
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = fade(x - i), fz = fade(z - j);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
}
export function fbm(x, z, oct = 5) {
  let s = 0, amp = 1, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) { s += amp * vnoise(x * f, z * f); norm += amp; amp *= .5; f *= 2.03; }
  return s / norm;
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (x, z, cx, cz, r, h) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));

// Distance from p to segment ab, plus how far along it (0..1).
function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return [Math.hypot(x - ax - dx * t, z - az - dz * t), t];
}

// The canyon (Gutter Gulch) runs through the eastern plateau.
export const CANYON = [[620, -520], [860, -260], [940, 60], [1180, 300], [1500, 380], [1760, 470], [2060, 520]];

function raw(x, z) {
  // Coastline: a lumpy disc, wider east-west.
  const ang = Math.atan2(z, x);
  const coastR = 1650 + 260 * Math.cos(ang * 2 + .6) + 380 * (fbm(Math.cos(ang) * 2 + 9, Math.sin(ang) * 2 + 4, 3) - .5);
  const d = Math.hypot(x * .92, z * 1.05);
  const land = smooth(coastR + 160, coastR - 260, d);
  let h = -38 + 70 * land;
  // Rolling country + detail.
  h += land * (fbm(x / 520, z / 520) - .42) * 120;
  h += (fbm(x / 70 + 50, z / 70 + 50, 3) - .5) * 9 * land;
  // Mount Fumble and its shoulder.
  h += bump(x, z, 240, -760, 420, 560);
  h += bump(x, z, -260, -1020, 300, 260);
  h += bump(x, z, 520, -420, 260, 140);
  // Eastern plateau, which the canyon cuts.
  h += 170 * smooth(420, 760, x) * smooth(-900, -600, z) * (1 - smooth(560, 900, z)) * land;
  // Southern downs.
  h += bump(x, z, -150, 760, 500, 40);
  // Gutter Gulch.
  let cd = 1e9;
  for (let k = 0; k < CANYON.length - 1; k++) {
    const [a, b] = [CANYON[k], CANYON[k + 1]];
    cd = Math.min(cd, segDist(x, z, a[0], a[1], b[0], b[1])[0]);
  }
  h -= 190 * Math.exp(-((cd / 70) ** 2)) * smooth(380, 760, x);
  // Crater lake.
  h -= 70 * Math.exp(-(((x + 340) ** 2 + (z + 140) ** 2) / (190 * 190)));
  // Lighthouse islet.
  h += bump(x, z, -2060, -760, 95, 50);
  return h;
}

// Flat places: the airfield, the town, the landing targets. Each is a circle
// (r) or rectangle (w,l along x,z) with a blend margin.
export const RUNWAY = { x: -760, z: 560, len: 900, w: 36, h: 0 };
export const TOWN = { x: 700, z: 1060, w: 520, l: 300, h: 0 };
export const LIGHTHOUSE = { x: -2060, z: -760, r: 9, top: 0 };

const flats = [];
function addFlat(f) { f.h = f.h ?? raw(f.x, f.z); flats.push(f); return f; }
RUNWAY.h = addFlat({ x: RUNWAY.x, z: RUNWAY.z, w: RUNWAY.len + 160, l: 150, m: 120, h: 14 }).h;
// Graded ground under the last of the glide slope, west of the threshold.
addFlat({ x: RUNWAY.x - 740, z: RUNWAY.z, w: 440, l: 110, m: 150, h: 13 });
TOWN.h = addFlat({ x: TOWN.x, z: TOWN.z, w: TOWN.w, l: TOWN.l, m: 90, h: 7 }).h;
addFlat({ x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, r: 34, m: 30 });
LIGHTHOUSE.top = raw(LIGHTHOUSE.x, LIGHTHOUSE.z) + 34;

// Missions register landing targets here; they are flattened before anything samples terrain.
export function flatPad(x, z, r) { return addFlat({ x, z, r: r + 6, m: 40 }).h; }

export function terrain(x, z) {
  let h = raw(x, z);
  for (const f of flats) {
    let d;
    if (f.r !== undefined) d = Math.hypot(x - f.x, z - f.z) - f.r;
    else d = Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.l / 2);
    if (d < f.m) { const k = smooth(f.m, 0, d); h = h + (f.h - h) * k; }
  }
  return h;
}

// Buildings: [x, z, w, d, height] footprints on the town flat, deterministic.
export const BUILDINGS = [];
{
  let s = 7;
  const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
  for (let bx = -4; bx <= 4; bx++) for (let bz = -2; bz <= 2; bz++) {
    if (bz === 0 || bx === 0) continue; // streets
    if (rnd() < .18) continue;
    const w = 22 + rnd() * 18, d = 22 + rnd() * 16;
    const tall = Math.abs(bx) <= 1 && Math.abs(bz) <= 1 ? 30 + rnd() * 34 : 8 + rnd() * 16;
    BUILDINGS.push([TOWN.x + bx * 54 + (rnd() - .5) * 8, TOWN.z + bz * 52 + (rnd() - .5) * 8, w, d, Math.round(tall), TOWN.h]);
  }
  // The academy hangar and tower beside the runway.
  BUILDINGS.push([RUNWAY.x - 220, RUNWAY.z - 66, 60, 34, 14, RUNWAY.h], [RUNWAY.x - 140, RUNWAY.z - 62, 10, 10, 22, RUNWAY.h]);
}
// The town's tallest roof doubles as a jetpack pad.
export const TOWER = BUILDINGS.reduce((a, b) => (b[4] > a[4] && Math.abs(b[0] - TOWN.x) < 140 ? b : a));

// Ground height including roofs and the lighthouse. Returns [height, kind].
export function ground(x, z) {
  let h = terrain(x, z), kind = h < 0 ? 'water' : 'land';
  if (h < 0) h = 0;
  for (const b of BUILDINGS) {
    if (Math.abs(x - b[0]) < b[2] / 2 && Math.abs(z - b[1]) < b[3] / 2) {
      const roof = b[5] + b[4];
      if (roof > h) { h = roof; kind = 'roof'; }
    }
  }
  if (Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) < LIGHTHOUSE.r && LIGHTHOUSE.top > h) { h = LIGHTHOUSE.top; kind = 'roof'; }
  if (Math.abs(x - RUNWAY.x) < RUNWAY.len / 2 && Math.abs(z - RUNWAY.z) < RUNWAY.w / 2) kind = 'runway';
  return [h, kind];
}

export const bounds = (x, z) => Math.abs(x) < HALF - 50 && Math.abs(z) < HALF - 50;
