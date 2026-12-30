// Shapes the land of the field zones into js/land-data.js (docs/TERRAIN.md; js/land.js reads it).
//
//   node aisle-of-the-damned/tools/gen-land.mjs [zone ...]      make these zones' land again (all in PLANS when none is named)
//   node aisle-of-the-damned/tools/gen-land.mjs --check         does js/land-data.js still fit the world? (tools/land.test.mjs)
//
// Everything a zone has stands where it stood: the land is fitted round it. A cliff may only run where nobody and nothing
// is within reach of it; a slope may lie under anything but water, a city, an exit or the edge of the map.
// After a change to a zone's layout run this again, then tools/land.test.mjs, then the server (tools/gen-field-terrain.mjs --write).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RAYS, CELL, build } from '../js/land.js';
import { LAND } from '../js/land-data.js';
import { SIEGE_LAND } from '../js/siege/land-data.js';
import { KEEP_CLEAR } from '../js/siege/keep-plan.js';
import { rng, hashStr } from '../js/rng.js';
import { fbm } from '../js/noise.js';

const FILE = fileURLToPath(new URL('../js/land-data.js', import.meta.url)), SIEGE_FILE = fileURLToPath(new URL('../js/siege/land-data.js', import.meta.url));
// What each zone's land is like. roll: metres of the slow hills, long: how long they are. hills: [how many, radius, height],
// front: which way the cliffs look (radians, 45 degrees = at the camera; 'water': at the nearest river or lake, 'out': away
// from the middle of the zone, 'in': at it), wide: how far round they go. at: hills with a place. oval: [length over breadth,
// which way it lies]: ridges, whose cliff is on a long side ('round': they lie round the middle and look
// where front says). square: built ground, four sides and corners. room: metres from a building to a cliff. ring: [from, to] metres from the middle, hills only there. upper, steps, inset, stepH: how many hills carry another on top,
// how many times over, how much smaller and how high that is. bank: a slope is at least so many times longer than high.
export const PLANS = {
  // Wheat country: broad farm hills with a pale stone scarp on their sunny side, grass banks up the back, hollow ways up
  // through the scarp, a few with a second step on top; and Crowtop Hill, which has always been called a hill.
  furrowfield: { roll: 5, long: 0.0115, hills: [30, [36, 78], [5, 8.5]], front: Math.PI / 4, turn: 0.7, wide: [2.3, 4.0], upper: 7,
    at: [{ poi: 'Crowtop Hill', r: 66, h: 9.5, wide: 4.4, seed: 5 }] },
  // ---- Breadbasket Vale: chalk downs over the mill streams; long windswept ridges, one behind the other
  millbrook_downs: { roll: 8, long: 0.0085, hills: [26, [42, 82], [4.5, 7.5]], front: 'water', turn: 0.4, wide: [1.8, 3.2], upper: 3, bank: 2.3 },
  scarecrow_ridge: { roll: 4, long: 0.011, hills: [26, [34, 60], [7, 11]], oval: [2.6, 0.5], turn: 0.25, wide: [2.4, 3.4], upper: 0, bank: 2.4 },
  // ---- Sporewood: a glen with mossy walls along its stream; a thicket of small knolls; low peat banks
  gillshade_glen: { roll: 5, long: 0.012, hills: [30, [32, 66], [5, 8.5]], front: 'water', turn: 0.5, wide: [2.4, 3.8], upper: 5, bank: 2.2 },
  puffcap_thicket: { roll: 4.5, long: 0.016, hills: [48, [24, 44], [3.5, 6]], front: 0.8, turn: 1.6, wide: [1.8, 3.4], upper: 0, bank: 2.1 },
  mycelmere_bog: { roll: 2.5, long: 0.013, hills: [30, [26, 54], [2.6, 4.4]], front: 'water', turn: 0.9, wide: [2.2, 4], upper: 2, stepH: [2, 2.8], bank: 2.4 },
  // ---- Cogspire: terraces cut into steps; slag ridges over the pass; big worked-out bluffs
  tinker_terraces: { roll: 3, long: 0.01, hills: [22, [44, 84], [3.2, 4.4]], front: Math.PI / 4, turn: 0.35, wide: [3.6, 4.9], upper: 26, steps: 3, inset: 0.68, stepH: [3, 4], bank: 2.2 },
  slagstep_pass: { roll: 5, long: 0.013, hills: [28, [34, 66], [8, 13]], oval: [1.9, 2.2], turn: 0.4, wide: [2.8, 4], upper: 3, bank: 2.4 },
  whistling_shafts: { roll: 4, long: 0.012, hills: [28, [38, 76], [8, 12.5]], front: Math.PI / 4, turn: 0.9, wide: [3, 4.7], upper: 6, bank: 2.2 },
  // ---- Rootlands: wide steppe with lone rocky outcrops; round barrows with a stone face; red mesas, sheer nearly all round
  tuskgrass_plains: { roll: 7, long: 0.007, hills: [22, [26, 50], [5.5, 9]], front: Math.PI / 4, turn: 1.2, wide: [3.6, 4.9], upper: 3, bank: 2 },
  truffle_barrows: { roll: 4, long: 0.012, hills: [52, [24, 40], [4.5, 7]], front: Math.PI / 4, turn: 0.8, wide: [1.5, 2.3], upper: 0, bank: 2 },
  thornback_mesa: { roll: 3, long: 0.012, hills: [30, [36, 78], [10, 15]], front: Math.PI / 4, turn: 1, wide: [4.6, 5.2], upper: 8, stepH: [4.5, 6.5], bank: 2.4 },
  // ---- Lanternmere: sea cliffs looking out; blue slate over the night meadows; low coral shelves
  dewdrop_isle: { roll: 4.5, long: 0.011, hills: [28, [32, 66], [4.5, 7.5]], front: 'out', turn: 0.5, wide: [2.2, 3.6], upper: 4, bank: 2.2 },
  moonpetal_isle: { roll: 5, long: 0.011, hills: [28, [32, 68], [6, 9.5]], front: 'out', turn: 0.7, wide: [2.4, 4], upper: 4, bank: 2.1 },
  tidewick_reef: { roll: 2, long: 0.014, hills: [36, [28, 60], [2.6, 4.4]], front: 'out', turn: 1.2, wide: [3, 4.8], upper: 14, steps: 2, inset: 0.62, stepH: [2, 3], bank: 2.3 },
  // ---- the middle: old boulder-faced hills under the trees
  middling_wood: { roll: 6, long: 0.012, hills: [30, [32, 68], [5.5, 9]], front: Math.PI / 4, turn: 1, wide: [2.2, 3.8], upper: 5, bank: 2.1 },
  // ---- the paved foothills: lots on concrete steps
  foothill_lots: { roll: 2, long: 0.008, hills: [26, [34, 66], [3.4, 5.5]], square: true, front: Math.PI / 4, turn: 0.1, wide: [3.4, 4.7], upper: 10, steps: 2, inset: 0.6, stepH: [3, 4], bank: 2.2 },
  // ---- the Shrinking Marches: worn farm hills; long bluffs along the trade road; low crusted shelves; orchard terraces
  greying_fields: { roll: 5, long: 0.011, hills: [28, [34, 70], [4.5, 7.5]], front: Math.PI / 4, turn: 0.8, wide: [2, 3.6], upper: 4, bank: 2.2 },
  the_tollroad: { roll: 5, long: 0.01, hills: [26, [34, 60], [6, 10]], oval: [2.1, 2.7], turn: 0.3, wide: [2.6, 3.8], upper: 0, bank: 2.5 },
  haggler_flats: { roll: 1.4, long: 0.007, hills: [22, [28, 62], [2.4, 3.8]], front: Math.PI / 4, turn: 1.4, wide: [2.6, 4.6], upper: 5, stepH: [2, 2.6], bank: 2.5 },
  wilted_orchard: { roll: 4.5, long: 0.011, hills: [26, [36, 74], [3.4, 5]], front: Math.PI / 4, turn: 0.6, wide: [2.8, 4.2], upper: 16, steps: 2, inset: 0.64, stepH: [2.8, 3.8], bank: 2.3 },
  // ---- the Cold Chain: ice walls over frozen valleys; great flat tables; peaks in three steps
  rimefrost_hollows: { roll: 7, long: 0.011, hills: [28, [36, 74], [8, 13]], front: 'water', turn: 0.6, wide: [2.8, 4.2], upper: 5, bank: 2.2 },
  icebox_steppe: { roll: 3, long: 0.008, hills: [16, [58, 100], [7, 11]], front: Math.PI / 4, turn: 0.9, wide: [3.8, 5], upper: 6, bank: 2.2 },
  coldstore_peaks: { roll: 6, long: 0.012, hills: [22, [44, 88], [9, 13]], front: Math.PI / 4, turn: 1.1, wide: [3.2, 4.6], upper: 24, steps: 3, inset: 0.62, stepH: [6, 9], bank: 2.5 },
  // ---- the Clearance: broken city terraces; sunk brick banks; black columns
  dustmarket_ruins: { room: 15, roll: 3, long: 0.011, hills: [34, [28, 60], [3.6, 6.5]], square: true, front: Math.PI / 4, turn: 0.15, wide: [2.8, 4.6], upper: 8, steps: 2, inset: 0.6, stepH: [3, 4], bank: 2.1 },
  markdown_mire: { roll: 2.4, long: 0.013, hills: [30, [26, 54], [2.6, 4.4]], front: 'water', turn: 0.8, wide: [2.4, 4.2], upper: 0, bank: 2.4 },
  ashen_outlet: { roll: 4, long: 0.012, hills: [30, [32, 68], [7, 12]], front: Math.PI / 4, turn: 1.1, wide: [2.6, 4.4], upper: 5, bank: 2.2 },
  // ---- the Last Aisle: blocks of a street that is not there; the crater's rim, looking in; kerbs and decks of the great car park
  vanishing_quarter: { roll: 3, long: 0.012, hills: [32, [28, 58], [5, 9]], square: true, front: Math.PI / 4, turn: 0.2, wide: [3, 4.8], upper: 8, steps: 2, inset: 0.6, stepH: [3.5, 5], bank: 2.1 },
  grimstock_crater: { roll: 4, long: 0.012, hills: [28, [32, 62], [9, 14]], oval: [2, 'round'], ring: [250, 600], front: 'in', turn: 0.2, wide: [2.8, 3.8], upper: 0, bank: 2.2 },
  the_endcap: { roll: 1, long: 0.008, hills: [24, [36, 70], [3.4, 5]], square: true, front: Math.PI / 4, turn: 0.05, wide: [3.4, 4.7], upper: 10, steps: 2, inset: 0.62, stepH: [3, 4], bank: 2.2 },
};
// The siege zones (docs/SIEGE.md), twice as wide and higher than anywhere: into js/siege/land-data.js. tries: how often a place for a hill is
// looked for. keep: how high the keep stands (left out: in a moat, on the plain). A step may carry a step, so a mountain is h + 3 or 4 times stepH.
export const SIEGE_PLANS = {
  // black peaks in steps round a plain of lava
  siege_broiler: { roll: 9, long: 0.0075, hills: [80, [44, 118], [11, 19]], tries: 9000, front: Math.PI / 4, turn: 1.3, wide: [3.4, 4.9], upper: 62, steps: 4, inset: 0.64, stepH: [8, 13], bank: 2.6 },
  // downs behind downs, with high chalk walls over the lakes
  siege_greens: { keep: 13, roll: 15, long: 0.006, hills: [88, [44, 112], [8, 16]], tries: 9000, front: 'water', turn: 0.9, wide: [2.2, 3.8], upper: 44, steps: 2, inset: 0.6, stepH: [5, 9], bank: 2.6 },
  // long grey ridges, all lying the same way, like something under a sheet
  siege_bestby: { keep: 16, roll: 7, long: 0.008, hills: [96, [38, 84], [9, 16]], tries: 9000, oval: [2, 0.6], turn: 0.4, wide: [2.6, 3.8], upper: 24, stepH: [5, 8], bank: 2.6 },
  // tables of ice, sheer nearly all round
  siege_freezer: { roll: 8, long: 0.007, hills: [72, [48, 122], [12, 21]], tries: 9000, front: Math.PI / 4, turn: 1.4, wide: [4, 5.1], upper: 50, steps: 3, inset: 0.66, stepH: [9, 14], bank: 2.6 },
};
const packed = r => typeof r === 'string' ? r : r[0] + ' ' + r.slice(1).map((v, i) => (v - r[i] + 18).toString(36)).join('');      // the first, then each step from one to the next
const BUILDING = /mill|house|barn|shed|tent|shrine|stall|tower|ruin|frame|crypt/, WIDE = /ice_arch/;      // WIDE: no building, but it wants level ground too
const TAU = Math.PI * 2, DA = TAU / RAYS, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t;

export async function shape(id, P) {
  delete LAND[id]; delete SIEGE_LAND[id];
  const { buildZone, PLAZA_R } = await import('../js/zone.js'), { stableSolids, stableGround } = await import('../js/travel.js');
  const Z = buildZone(id), H = Z.half, S = 1, N = 2 * H / S, FAR = 14, r0 = rng(hashStr(id) + 77);
  // how much room there is at every metre: to whatever a cliff must keep away from (near), and to what no land may touch (hard)
  const near = new Float32Array(N * N).fill(FAR), hard = new Float32Array(N * N).fill(FAR * 4);
  const stamp = (f, x, z, r, far = f === near ? FAR : FAR * 4) => { const R = r + far; for (let i = Math.max(0, Math.floor((x - R + H) / S)); i <= Math.min(N - 1, (x + R + H) / S); i++) for (let j = Math.max(0, Math.floor((z - R + H) / S)); j <= Math.min(N - 1, (z + R + H) / S); j++) { const d = Math.hypot(i * S - H - x, j * S - H - z) - r, q = j * N + i; if (d < f[q]) f[q] = d; } };
  const line = (f, a, b, r, step = 2) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k <= n; k++) stamp(f, lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), r); };
  const get = (f, x, z) => { const i = Math.round((x + H) / S), j = Math.round((z + H) / S); return i < 0 || j < 0 || i >= N || j >= N ? -1 : f[j * N + i]; };
  const boxy = (f, b, pad = 0) => { const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), t = Math.min(b.hw, b.hd), l = Math.max(b.hw, b.hd), along = b.hw >= b.hd, n = Math.max(1, Math.ceil(l / Math.max(0.5, t))); for (let k = -n; k <= n; k++) { const u = k / n * Math.max(0, l - t), [lx, lz] = along ? [u, 0] : [0, u]; stamp(f, b.x + lx * c + lz * s, b.z - lx * s + lz * c, t * 1.2 + pad); } };
  if (Z.water) { for (const rv of Z.water.rivers) for (const [x, z, w] of rv.pts) stamp(hard, x, z, w + 4); for (const l of Z.water.lakes) stamp(hard, l.x, l.z, l.r * 1.25 + 4); }
  for (const p of [...Z.ponds]) stamp(hard, p.x, p.z, p.r * 1.6 + 3); for (const p of Z.bays) stamp(hard, p.x, p.z, p.r + 8);
  stamp(hard, 0, 0, Z.cityR ? Z.cityR + 14 : PLAZA_R + 14);
  for (const e of Z.exits) stamp(hard, e.x, e.z, 26);
  if (Z.twoRocks) stamp(hard, ...Z.twoRocks.center, 34);
  for (const b of Z.worldBosses) stamp(hard, b.x, b.z, 22);
  const KEEP = Z.siege?.keep, dry = KEEP && P.keep ? hard.slice() : null;      // the keep's own ground, and where the warband gathers: nothing of the hills there
  if (KEEP) for (const b of Z.water?.bridges || []) for (const e of [-1, 1]) stamp(hard, b.x + b.ux * e * (b.len / 2 + 8), b.z + b.uz * e * (b.len / 2 + 8), 5);      // the way off a bridge
  if (KEEP) { stamp(hard, KEEP.x, KEEP.z, KEEP.r + (P.keep ? 46 : KEEP_CLEAR - 4)); stamp(hard, ...Z.siege.raid.spawn, 24); stamp(near, Z.siege.portal.x, Z.siege.portal.z, 12); }
  const things = [...Z.camps.flatMap(c => c.members.map(m => [m.x, m.z, 1.3])), ...(Z.sown || Z.nodes).map(n => [n.x, n.z, 1.3]), ...Z.npcs.map(n => [n.x, n.z, 3]), ...Z.props.map(p => [p.x, p.z, BUILDING.test(p.name) ? P.room || 9 : 1.6 * (p.s || 1)]), ...Z.landmarks.map(l => [l.x, l.z, 15]),
    ...Z.dungeons.map(d => [d.x, d.z, 9]), ...Z.rares.flatMap(r => r.spots.map(s => [s[0], s[1], 4])), ...Z.pois.filter(p => p.spot).map(p => [p.spot[0], p.spot[1], 3]), ...Z.decor.map(d => [d.x, d.z, d.type === 'rock' ? 1.1 * d.s : 0.7]), ...Z.blockers.filter(b => !b.low).map(b => [b.x, b.z, b.r])];
  for (const t of things) stamp(near, ...t);
  for (const b of Z.boxes) if (!b.low) boxy(near, b);
  for (const b of stableSolids(id)) if (b.hw) boxy(near, b, 4); else stamp(near, b.x, b.z, b.r + 4);
  for (const rd of Z.roads) for (let i = 1; i < rd.pts.length; i++) line(near, rd.pts[i - 1], rd.pts[i], rd.w / 2 + 2);
  const stable = stableGround(id), yard = stable.length ? [stable.reduce((a, p) => a + p.x, 0) / stable.length, stable.reduce((a, p) => a + p.z, 0) / stable.length] : null;
  if (yard) stamp(near, ...yard, 18);
  // the hills
  const mesas = [];
  const road = (x, z) => Z.roads.some(rd => rd.pts.some(p => Math.hypot(p[0] - x, p[1] - z) < rd.w / 2 + 8));
  function fit(m, r) {      // round (m.x, m.z): which parts are cliff, then the outline of least trouble
    const [asp, lies] = P.oval || [1, 0], lie = lies === 'round' ? Math.atan2(m.z, m.x) + Math.PI / 2 : lies, seed = m.seed, long = i => { if (P.square) return 0.92 * (Math.abs(Math.cos(i * DA)) ** 6 + Math.abs(Math.sin(i * DA)) ** 6) ** (-1 / 6); if (asp === 1) return 1; const a = i * DA - lie; return 1 / Math.sqrt(Math.cos(a) ** 2 / asp + Math.sin(a) ** 2 * asp); }, want = i => long(i) * m.r * (1 + (P.square ? 0.1 : 0.34) * (fbm(Math.cos(i * DA) * 1.3 + 7, Math.sin(i * DA) * 1.3 + 7, seed, 3) - 0.5) * 2), c = [];
    const run = P.bank ? Math.max(12, m.h * 2.1) : 12, slim = P.bank ? Math.min(...Array.from({ length: RAYS }, (_, i) => want(i))) : m.r;      // the metres a cliff takes to run out into a bank: a high one more
    const front = m.front, half = P.bank ? Math.min(m.wide / 2, Math.PI - (run + 6) / m.r) : m.wide / 2, gaps = [];
    for (let i = 0; i < RAYS; i++) for (let q = 0.78; q < 1.25; q += 0.06) if (road(m.x + Math.cos(i * DA) * want(i) * q, m.z + Math.sin(i * DA) * want(i) * q)) { gaps.push(i * DA); break; }
    if (!gaps.some(g => Math.abs(wrap(g - front)) < half) && m.r * m.wide > 95) gaps.push(front + (r() - 0.5) * m.wide * 0.55);      // a way up through a long scarp
    const at = i => P.bank ? Math.max(slim, want(i) * 0.9) : m.r;
    for (let i = 0; i < RAYS; i++) { const a = i * DA, taper = run / at(i), gap = 6 / at(i); let k = 1 - smooth((Math.abs(wrap(a - front)) - half) / taper); for (const g of gaps) k = Math.min(k, smooth((Math.abs(wrap(a - g)) - gap) / taper)); c.push(Math.round(k * 9)); }
    if (c.filter(v => v > 4).length < RAYS / 6) return null;
    const lo = Math.round(m.r * 0.68 / Math.sqrt(asp)), hi = Math.round(m.r * 1.32 * Math.sqrt(asp)), W = hi - lo + 1, slack = 2.6, turn = Math.min(16, Math.max(2, Math.round(m.r * 0.055 * asp)));
    const ok = (i, a, b) => { const j = (i + 1) % RAYS, x0 = Math.cos(i * DA) * a, z0 = Math.sin(i * DA) * a, x1 = Math.cos(j * DA) * b, z1 = Math.sin(j * DA) * b, n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0))), rock = c[i] || c[j];
      for (let k = 0; k <= n; k++) { const x = m.x + lerp(x0, x1, k / n), z = m.z + lerp(z0, z1, k / n); if (get(hard, x, z) < (rock ? 5 : 1)) return false; if (rock && get(near, x, z) < slack) return false; } return true; };
    let best = null;
    for (let s0 = lo; s0 <= hi; s0 += 4) {
      let cost = new Float64Array(W).fill(1e9); cost[s0 - lo] = 0; const back = [];
      for (let i = 0; i < RAYS; i++) {
        const next = new Float64Array(W).fill(1e9), from = new Int16Array(W), t = want((i + 1) % RAYS);
        for (let a = 0; a < W; a++) if (cost[a] < 1e8) for (let b = Math.max(0, a - turn); b <= Math.min(W - 1, a + turn); b++) { const q = cost[a] + ((b + lo - t) / m.r) ** 2 * 8 + ((b - a) / m.r) ** 2 * 60; if (q < next[b] && ok(i, a + lo, b + lo)) { next[b] = q; from[b] = a; } }
        back.push(from); cost = next;
      }
      const q = cost[s0 - lo]; if (q < 1e8 && (!best || q < best.q)) { const R = new Array(RAYS); let b = s0 - lo; for (let i = RAYS - 1; i >= 0; i--) { b = back[i][b]; R[i] = b + lo; } best = { q, r: R }; }
    }
    if (!best) return null;
    const room = Math.min(...best.r) * 0.62, h = P.bank ? Math.min(m.h, Math.floor(room / P.bank * 10) / 10) : m.h; if (h < 2) return null;
    return { x: m.x, z: m.z, h, w: Math.round(Math.min(room, h * 4.4)), r: best.r, c: c.join('') };
  }
  // a keep on a hill of its own: rock on every side but the gate's, where the road goes up
  if (dry) {
    const front = Math.atan2(Math.cos(KEEP.rot), Math.sin(KEEP.rot)), base = Math.ceil(KEEP.r + 9), off = i => Math.abs(wrap(i * DA - front));
    let w = 38; for (let i = 0; i < RAYS; i++) if (off(i) < 1) while (w > 12 && get(dry, KEEP.x + Math.cos(i * DA) * (base + w), KEEP.z + Math.sin(i * DA) * (base + w)) < 2) w--;
    mesas.push({ x: Math.round(KEEP.x), z: Math.round(KEEP.z), h: Math.min(P.keep, Math.floor(w / 2.2 * 10) / 10), w, r: Array.from({ length: RAYS }, (_, i) => Math.round(base + w * smooth((1.15 - off(i)) / 0.5))), c: Array.from({ length: RAYS }, (_, i) => Math.round(9 * smooth((off(i) - 0.32) / 0.32))).join('') });
  }
  const apart = (x, z, R) => mesas.every(m => Math.hypot(m.x - x, m.z - z) > R + Math.max(...m.r) + 12);
  const claim = m => { mesas.push(m); const L = build({ mesas: [m] }); for (const e of L.edges) line(near, [e.ax, e.az], [e.bx, e.bz], 4); };
  const wet = [...(Z.water?.rivers || []).flatMap(r => r.pts), ...(Z.water?.lakes || []).map(l => [l.x, l.z]), ...Z.ponds.map(p => [p.x, p.z])];
  const looks = (f, x, z) => {
    if (P.oval && P.oval[1] !== 'round') return P.oval[1] + (hashStr(id + Math.round(x) + ',' + Math.round(z)) % 3 ? 1 : -1) * Math.PI / 2;
    if (f === 'out') return Math.atan2(z, x); if (f === 'in') return Math.atan2(-z, -x);
    if (f === 'water') { let b = null, d = 1e9; for (const p of wet) { const q = Math.hypot(p[0] - x, p[1] - z); if (q < d) { d = q; b = p; } } return b ? Math.atan2(b[1] - z, b[0] - x) : Math.PI / 4; }
    return f;
  };
  const mk = (x, z, R, h, seed, o = {}) => ({ x: Math.round(x), z: Math.round(z), r: R, h, seed, front: looks(o.front ?? P.front, x, z) + (r0() - 0.5) * 2 * P.turn, wide: o.wide || r0.range?.(...P.wide) || lerp(...P.wide, r0()) });
  for (const a of P.at || []) {
    const p = Z.pois.find(q => q.name === a.poi) || a; let m = null;
    for (let k = 0; k < 60 && !m; k++) m = fit(mk(p.x + (r0() - 0.5) * k * 0.6, p.z + (r0() - 0.5) * k * 0.6, a.r + (r0() - 0.5) * 8, a.h, a.seed + k, a), r0);
    if (m) claim(m); else console.log('  no room for', a.poi);
  }
  const [count, [ra, rb], [ha, hb]] = P.hills;
  for (let k = 0; k < (P.tries || 2600) && mesas.length < count; k++) {
    const R = lerp(ra, rb, r0() ** 1.3), x = (r0() * 2 - 1) * (H - R - 30), z = (r0() * 2 - 1) * (H - R - 30); if (!apart(x, z, R * 1.2)) continue; if (P.ring && (Math.hypot(x, z) < P.ring[0] || Math.hypot(x, z) > P.ring[1])) continue;
    let clear = true; for (let i = 0; i < 24 && clear; i++) clear = get(hard, x + Math.cos(i * TAU / 24) * R * 0.75, z + Math.sin(i * TAU / 24) * R * 0.75) > 2 && get(hard, x + Math.cos(i * TAU / 24) * R * 0.35, z + Math.sin(i * TAU / 24) * R * 0.35) > 2; if (!clear) continue;
    const m = fit(mk(x, z, R, Math.round(lerp(ha, hb, (R - ra) / (rb - ra) * 0.6 + r0() * 0.4) * 10) / 10, 100 + k), r0); if (m) claim(m);
  }
  // a second step on the biggest
  let up = 0, from = mesas; for (let round = 0; round < (P.steps || 1); round++) { const big = from.filter(m => m !== mesas[0] || !dry).sort((a, b) => Math.min(...b.r) - Math.min(...a.r)), had = mesas.length;
  for (const b of big) { if (up >= P.upper) break; const Rb = Math.min(...b.r), R = Rb * (P.inset || 0.5); if (R < (P.steps ? 16 : 24)) continue;
    for (let k = 0; k < 12; k++) { const a = looks(P.front, b.x, b.z) + Math.PI + (r0() - 0.5) * 1.6, d = r0() * Rb * 0.14, m = fit(mk(b.x + Math.cos(a) * d, b.z + Math.sin(a) * d, R * lerp(0.85, 1.1, r0()), Math.round(lerp(...(P.stepH || [3.5, 5]), r0()) * 10) / 10, 5000 + k + up * 50, P.steps ? {} : { wide: lerp(1.8, 2.8, r0()) }), r0); if (m && Math.max(...m.r) + d < Rb - 7) { claim(m); up++; break; } } }
    from = mesas.slice(had); }
  // slopes on top of slopes can come out too steep to look like something one walks up: the steeper hill is lowered until they do not (siege zones)
  if (KEEP) for (let round = 0; round < 8; round++) {
    const L = build({ mesas }), low = mesas.filter((m, i) => {
      if (dry && !i) return false; const R = Math.max(...m.r);
      for (let x = m.x - R; x < m.x + R; x += 1.5) for (let z = m.z - R; z < m.z + R; z += 1.5) { const h = L.raw(x, z, 0); if (h && Math.max(Math.abs(L.raw(x + 0.3, z, 0) - h), Math.abs(L.raw(x, z + 0.3, 0) - h)) > 0.34 && !L.edgeNear(x, z, 1.6)) return true; }
      return false;
    });
    if (!low.length) break; for (const m of low) m.h = Math.round(m.h * 8.8) / 10;
  }
  // the slow hills between
  const n = Math.floor((H - 10) / CELL) * 2 + 1, o = -(n - 1) / 2 * CELL, v = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = o + i * CELL, z = o + j * CELL, e = H - Math.max(Math.abs(x), Math.abs(z)), k = get(hard, x, z) < CELL * 2.05 || e < CELL * 3.7 ? 0 : 1, q = Math.max(0, fbm(x * P.long, z * P.long, hashStr(id) % 1000 + 31, 3) - 0.34) / 0.42;
    v.push(Math.round(35 * k * Math.min(1, q ** 1.2)).toString(36));
  }
  const D = { grid: { n, top: P.roll, v: v.join('') }, mesas, pads: [] };
  // level ground under buildings
  const L = build(D), pads = [];
  for (const l of Z.landmarks) pads.push([l.x, l.z, /house/.test(l.model) ? 8 : 6]);
  for (const p of Z.props) if (BUILDING.test(p.name) || WIDE.test(p.name)) pads.push([p.x, p.z, 3.5]);
  if (yard) pads.push([...yard, 9]);
  for (let again = true; again;) { again = false; for (let i = 0; i < pads.length && !again; i++) for (let j = i + 1; j < pads.length; j++) { const [ax, az, ar] = pads[i], [bx, bz, br] = pads[j], d = Math.hypot(ax - bx, az - bz); if (d < ar + br + 8) { if (KEEP && (d + ar + br) / 2 > 11) { pads.splice(j, 1); again = true; break; } const R = Math.max(ar, br, (d + ar + br) / 2), t = d ? Math.max(0, Math.min(1, (R - ar) / d)) : 0; pads.splice(j, 1); pads[i] = [ax + (bx - ax) * t, az + (bz - az) * t, R]; again = true; break; } } }
  if (dry) D.pads.push([mesas[0].x, mesas[0].z, Math.ceil(KEEP.r + 1), mesas[0].h]);
  const bad = [];
  for (const [x, z, r] of pads) { const y = L.at(x, z); if (y < 0.05) continue; if (KEEP && Array.from({ length: 16 }, (_, i) => Math.abs(L.at(x + Math.cos(i * TAU / 16) * (r + 6), z + Math.sin(i * TAU / 16) * (r + 6)) - y)).some(d => d > 2.6)) continue; if (L.edgeNear(x, z, r + 7.5)) bad.push([x | 0, z | 0, r | 0]); else D.pads.push([+x.toFixed(1), +z.toFixed(1), Math.ceil(r), +y.toFixed(2)]); }
  // roads along a hillside: cut level into it
  const G = build(D); D.roads = [];
  for (const rd of Z.roads) {
    const n = rd.pts.length, aslant = rd.pts.map(([x, z], i) => { const a = rd.pts[Math.max(0, i - 1)], b = rd.pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = -(b[1] - a[1]) / l * rd.w / 2, v = (b[0] - a[0]) / l * rd.w / 2; return Math.abs(G.at(x + u, z + v) - G.at(x - u, z - v)) > 0.2; });
    const cut = aslant.map((_, i) => aslant[i] || aslant[i - 1] || aslant[i + 1]); let run = null;
    rd.pts.forEach(([x, z], i) => { if (!cut[i]) { run = null; return; } if (!run) D.roads.push(run = [rd.w / 2]); run.push(+x.toFixed(1), +z.toFixed(1), +G.at(x, z).toFixed(2)); });
  }
  D.roads = D.roads.filter(r => r.length > 4);
  const M = build(D); console.log(`${id}: ${mesas.length} hills (${up} on top of another), ${M.walls.length} walls, ${Math.round(M.edges.reduce((s, e) => s + (e.ha + e.hb > 0.5 ? Math.hypot(e.bx - e.ax, e.bz - e.az) : 0), 0))} m of cliff, ${D.pads.length} pads`, bad.length ? 'building too near a cliff for level ground: ' + JSON.stringify(bad) : '');
  return D;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const named = process.argv.slice(2).filter(a => !a.startsWith('--')), ids = named.length ? named : [...Object.keys(PLANS), ...Object.keys(SIEGE_PLANS)], kept = { ...LAND }, siege = { ...SIEGE_LAND };
  for (const id of ids) if (SIEGE_PLANS[id]) siege[id] = await shape(id, SIEGE_PLANS[id]); else kept[id] = await shape(id, PLANS[id]);
  const row = m => `      { x: ${m.x}, z: ${m.z}, h: ${m.h}, w: ${m.w}, c: '${m.c}',\n        r: '${packed(m.r)}' },`;
  const text = (name, kept) => `// Written by tools/gen-land.mjs, never by hand. js/land.js says what it means.\nexport const ${name} = {\n${Object.keys(kept).sort().map(id => { const D = kept[id]; return `  ${id}: {\n    grid: { n: ${D.grid.n}, top: ${D.grid.top}, v: '${D.grid.v}' },\n    mesas: [\n${D.mesas.map(row).join('\n')}\n    ],\n    pads: ${JSON.stringify(D.pads)},\n    roads: ${JSON.stringify(D.roads || [])},\n  },`; }).join('\n')}\n};\n`;
  for (const [file, made] of [[FILE, text('LAND', kept)], [SIEGE_FILE, text('SIEGE_LAND', siege)]]) if (!process.argv.includes('--check')) { if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== made) fs.writeFileSync(file, made); }
  else if (made !== fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n')) { console.error(file + ' is not what tools/gen-land.mjs makes: run it, look at the land, then tools/gen-field-terrain.mjs --write'); process.exit(1); }
}
