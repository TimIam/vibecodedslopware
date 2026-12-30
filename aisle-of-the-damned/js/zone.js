// World layout for the client: every js/world.js zone becomes a generated outdoor field (camps of its monsters by
// level, gathering nodes from its herb and ore lists, a town square or hub with its quest givers, exits to its
// neighbor zones, dungeon entrances), and every world.js dungeon becomes an instance on the dun_ tile kit.
// Seeded by zone id, so a zone always looks the same. Pure: no DOM.
//
// Zones are WoW-sized (js/scale.js, docs/MASSIVE-WORLD.md section 3): FIELD_HALF 640, so a field is 1.28 km a
// side. Content scales with area (DENSITY, per km²), the zone's named places (world.js ZONE_POIS) are spread out
// into the wilds and joined to a road network (plaza <-> exits <-> places <-> dungeon doors), and monster levels
// rise with distance from the plaza and from the roads. A race capital's plaza is the heart of its walled city
// (js/city.js buildCity, radius CAPITAL_R): the field keeps out of the city and takes the city's blockers and boxes.
//
// buildZone(id) -> { id, name, levels, region, contested, biome, text, ground, city, hub, half, plaza: [0, 0],
//   exits: [{ id, to, kind, x, z, label, out: [ox, oz] }], npcs, camps: [{ id, x, z, members, champion?, poi?, elite? }],
//   nodes, dungeons: [{ id, dungeon, x, z, label, poi? }], decor, blockers: [{ x, z, r }], boxes: [{ x, z, hw, hd, rot }],
//   twoRocks, worldBosses, roads: [{ kind, w, pts, to? }], ponds, props, landmarks, bays, keep, theme, race,
//   water: { rivers, lakes, bridges, depth(x, z) } or null (js/water.js; its walls are in blockers and boxes, marked low),
//   pois: [{ id, name, kind, text, x, z, r, level: [lo, hi], dungeon?, spot: [x, z] }],
//   cityR (0 unless a capital), cityLayout (the js/city.js city, capitals only), cityGates: [{ id, x, z, rot, to: [zone ids] }] }
// Boxes use the three.js rotation.y sense (js/nav.js, js/city.js): local (lx, lz) is at world
// (x + lx cos rot + lz sin rot, z - lx sin rot + lz cos rot); hw is half the width on local x, hd half the depth on local z.
import * as W from './world.js';
import { coastalSides } from './map-coast.js';
import { MATERIALS, UNIDENTIFIED, tierOf } from './items.js';
import { wildName } from './wild.js';
import { NPCS as STORY_NPCS, ALL_QUESTLINES } from './story.js';
import * as Cave from './cave.js';
import { DUNGEON_SPECS } from './dungeons/index.js';
import { questsFor } from './dungeon-quests.js';
import { DUNGEON_THEMES } from './scenery-themes.js';
import { rng, hashStr } from './rng.js';
import { FIELD_HALF, PLAZA_R, CAPITAL_R } from './scale.js';
import { buildCity } from './city.js';
import { waterSteps, waterField, deckDistance } from './water.js';
import { FISH_DEPTH } from './swim.js';
import { WATER_RARES } from './world-water.js';
import { raise } from './land.js';
import { SIEGE_ZONES, DEPTHS } from './siege/data.js';
import * as Siege from './siege/zones.js';      // what is particular to the four siege zones (docs/SIEGE.md)
import { layDepths } from './siege/depths.js';
import { SIEGE_NPCS } from './siege/story.js';
// Wild mushroom nodes as a share of a zone's herb and ore nodes (Mycology): Sporewood is thick with them.
export const MUSHROOM_SHARE = { sporewood: 0.3, elsewhere: 0.08 };

export { PLAZA_R, CAPITAL_R };
export const HALF = FIELD_HALF;             // a field spans [-HALF, HALF] on x and z
// How much of everything a field holds, per km² of field outside the plaza or city (champions: per zone).
// How near the packs between the camps let you come [m] (a camp's own monsters: 9, or 12 for one that shoots): seen from above
// the screen ends 10 to 12 m from the hero, so these are on it well before they mind. By a road, and in the first zones, they mind least.
export const EYES = { road: 5.5, wild: 7.5 };
// fill: packs added last of all between the camps and along the roads (Tim, 2026-12-23: the world feels a little empty).
// What a gatherer finds besides (docs/FARMING.md), per km²: trees to fell, wild crops, wild fruit trees, and how much of each
// a zone's kind of country grows (its ZONE_LAYOUT theme). Trees stand in little groups; crops and fruit trees come up one by one, APART metres or more
// between them: nobody sowed them (Tim, 2026-12-30).
export const WILD = { tree: 300, crop: 120, fruit: 75 }, APART = 12;
const GROWS = { farm: [0.9, 1.6, 1.3], downs: [1, 1.4, 1.2], ridge: [1, 1.2, 0.8], grey: [0.8, 1.3, 0.8], orchard: [1.1, 1, 2], wood: [1.6, 0.9, 1], glowwood: [1.5, 0.9, 1], thicket: [1.6, 0.9, 1], bog: [1.1, 1, 0.8], mire: [1, 1, 0.8],
  terraces: [0.8, 0.9, 0.8], slag: [0.7, 0.7, 0.7], mines: [0.8, 0.7, 0.7], lots: [0.7, 0.8, 0.7], steppe: [0.7, 1.1, 0.8], barrows: [0.9, 1.1, 0.9], mesa: [0.7, 0.8, 0.7], isle: [0.9, 0.9, 1], moonisle: [0.9, 0.9, 1], reef: [0.7, 0.8, 0.8], tollroad: [1, 1, 1],
  salt: [0.7, 0.7, 0.7], frost: [1.2, 0.8, 0.7], icebox: [0.8, 0.8, 0.7], glacier: [0.7, 0.7, 0.7], ruins: [0.8, 0.8, 0.8], ash: [0.7, 0.7, 0.7], shadow: [0.8, 0.8, 0.8], crater: [0.7, 0.7, 0.7], megastore: [0.7, 0.7, 0.7] };
export const DENSITY = { camps: 400, nodes: 120, decor: 240, champions: 8, fill: 1050 };
// Rare spawns (game.js spawnRare): how many spots each rare can turn up at, and the shelf-talk its name is built from.
export const RARE_SPOTS = 3;
export const RARE_EPITHETS = ['Family-Size', 'Clearance', 'Expired', 'Bulk-Bin', 'Two-for-One', 'Price-Gouging', 'Shrink-Wrapped', 'Limited-Edition',
  'Doorbuster', 'Bargain-Bin', 'Super-Saver', 'Name-Brand', 'Last-Chance', 'Overstocked', 'Aisle-Nine', 'Manager\'s Special', 'Value-Pack', 'Discontinued'];
// Middling Wood: the Brindlemarket gate on the south edge, and the Two Rocks clearing beside the road to it. The
// rocks stay pathLength apart (Grubb's laps are tuned on that walk); the clearing round them is wider than before.
export const BRINDLE_EXIT = [0, HALF - 6];
export const TWO_ROCKS_AT = { center: [0, HALF - 130], half: W.TWO_ROCKS.props.pathLength / 2, radius: 36 };
// Where the way to the siege zones opens (docs/SIEGE.md): beside the Brindlemarket road, on ground nothing else uses. It faces its own +z.
export const SIEGE_PORTAL = { x: -4, z: 588, rot: 0.747 };      // the same as SPOT in js/siege/siege.js (tools/siege-zones.test.mjs)
const BIOME_GROUND = [['fung', '#4f6a52'], ['spore', '#55704c'], ['foundry', '#6a6258'], ['slag', '#5e5a55'], ['mine', '#5a5550'], ['paved', '#77736c'],
  ['steppe', '#9a9a5a'], ['tallgrass', '#8fa058'], ['mesa', '#b07a50'], ['burial', '#6f7a48'], ['tide', '#7ea88a'], ['isle', '#6fa070'], ['meadow', '#6fa860'],
  ['reef', '#6f9aa0'], ['grey', '#8a8a86'], ['salt', '#cfc8b0'], ['orchard', '#7a7048'], ['frozen', '#cfdbe6'], ['glacier', '#dfe8ef'], ['ruin', '#9a8f78'],
  ['swamp', '#56634a'], ['burn', '#4a3e38'], ['shadow', '#3e3e4a'], ['glass', '#5f7a6a'], ['megastore', '#8a8a90'], ['farm', '#8fa04e'], ['hill', '#78a050'],
  ['ridge', '#8a8a5a'], ['wood', '#4f7a40']];
export function groundColor(z) { const b = (z.biome || '').toLowerCase(); for (const [k, c] of BIOME_GROUND) if (b.includes(k)) return c; return '#6f9a4a'; }

// Where each story NPC stands: [zoneId, x, z], or [zoneId, anchor, dx, dz] beside something buildZone places
// ('twoRocks', 'dungeon:<id>'). Race intros on their capital's plaza, the Act 1 cast at the Two Rocks and in
// Brindlemarket ('town': the old town's spots; js/city.js npcSpots has the new city's).
const S = PLAZA_R / 11;     // the plaza grew from r 11: plaza spots keep their place on it
export const STORY_SPOTS = {
  npc_miller_dunnet: ['furrowfield', -5 * S, -6 * S], npc_constable_brisk: ['furrowfield', 6 * S, -6 * S],
  npc_elder_loam: ['gillshade_glen', -5 * S, -6 * S], npc_spore_runner_pip: ['gillshade_glen', 6 * S, -6 * S],
  npc_engineer_thessaly: ['tinker_terraces', -5 * S, -6 * S], npc_apprentice_cog: ['tinker_terraces', 6 * S, -6 * S],
  npc_matriarch_grunna: ['tuskgrass_plains', -5 * S, -6 * S], npc_hunter_bristle: ['tuskgrass_plains', 6 * S, -6 * S],
  npc_wickwarden_ise: ['dewdrop_isle', -5 * S, -6 * S], npc_lantern_moth: ['dewdrop_isle', 6 * S, -6 * S],
  npc_mr_plinth: ['middling_wood', 'twoRocks', 6, 8],
  npc_auntie_brindle: ['town', -4, -3], npc_beadle_quill: ['town', 4, -3], npc_tagwell: ['town', -13, -0.5],   // Ser Tagwell, by the smithy (the armory)
  // Acts 2-5: Vane comes to Brindlemarket to buy your shop; Osric's ghost waits outside the Bone Pantry;
  // Nox sits on Rock at the Two Rocks (Grubb itself is talked to where it walks: game.js interactables).
  npc_prosper_vane: ['town', 5, 13], npc_clerk_osric: ['wilted_orchard', 'dungeon:dun_bone_pantry', 8, 6], npc_nox: ['middling_wood', 'twoRocks', -17, 3],
};
export const storyInTown = id => STORY_SPOTS[id]?.[0] === 'town' ? STORY_SPOTS[id] : null;      // storyNpcSpot, for who asks about the town only: no zone has to be built for it
export function storyNpcSpot(id) {
  const s = STORY_SPOTS[id];
  if (!s) return null;
  if (s[0] === 'town') return s;          // Brindlemarket's own layout (js/city.js npcSpots) is the town's business (game.js TOWN)
  const n = buildZone(s[0]).npcs.find(x => x.id === id);
  return n ? [s[0], n.x, n.z] : null;
}
export const STORY_NPC_NAMES = Object.fromEntries(Object.entries(STORY_NPCS).map(([id, n]) => [id, n.name]));

// Quest givers (world.js NPCS) of a zone; those that live in Brindlemarket stand in town.
export function zoneQuestGivers(zoneId) { return W.NPCS.filter(n => n.zone === zoneId && (zoneId !== 'middling_wood' || n.city !== 'brindlemarket')); }
export function townQuestGivers() { return W.NPCS.filter(n => n.city === 'brindlemarket'); }

// Exit position on the field edge toward the neighbor's map position.
function edgeToward(from, to, H = HALF) {
  const dx = to.pos[0] - from.pos[0], dz = to.pos[1] - from.pos[1];
  const m = Math.max(Math.abs(dx), Math.abs(dz)) || 1;
  return [dx / m * (H - 4), dz / m * (H - 4)];
}

// A lone first quest target just off each capital's plaza (the direction is all that counts: it is placed at
// the first free spot that way). The level roll would otherwise put the first level-one enemy outside the city wall.
const STARTER_CAMPS = {
  furrowfield: ['weevil_rat', 6, 16],
  gillshade_glen: ['spore_tick', 9, 13],
  tinker_terraces: ['rust_mite', -5, 13],
  tuskgrass_plains: ['prairie_nibbler', 6, 14],
  dewdrop_isle: ['wick_moth', 13, 12],
};

// ------------------------------------------------------------------ geometry helpers
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export function boxDistance(b, x, z) {
  const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), dx = x - b.x, dz = z - b.z;
  const lx = c * dx - s * dz, lz = s * dx + c * dz;
  return Math.hypot(Math.max(0, Math.abs(lx) - b.hw), Math.max(0, Math.abs(lz) - b.hd));
}
const KEY = (i, j) => (i + 32768) * 65536 + (j + 32768);
// A spatial hash of circles { x, z, r } (r 0 for points). Every circle goes into each cell its bounds touch, so a
// query only looks at the cells round the query point.
function circleGrid(cell = 16) {
  const m = new Map(), all = [];
  const cells = (x0, z0, x1, z1, f) => { for (let i = Math.floor(x0 / cell), i1 = Math.floor(x1 / cell); i <= i1; i++) for (let j = Math.floor(z0 / cell), j1 = Math.floor(z1 / cell); j <= j1; j++) f(KEY(i, j)); };
  const add = (x, z, r = 0, extra) => {
    const it = extra ? { x, z, r, ...extra } : { x, z, r }; all.push(it);
    cells(x - r, z - r, x + r, z + r, k => { let a = m.get(k); if (!a) m.set(k, a = []); a.push(it); });
    return it;
  };
  // the first circle within rad of (x, z) for which ok(it, distance) holds (default: it overlaps)
  const hit = (x, z, rad = 0, ok = null, reach = rad) => {
    let found = null;
    for (let i = Math.floor((x - reach) / cell), i1 = Math.floor((x + reach) / cell); i <= i1 && !found; i++) for (let j = Math.floor((z - reach) / cell), j1 = Math.floor((z + reach) / cell); j <= j1 && !found; j++) {
      const a = m.get(KEY(i, j)); if (!a) continue;
      for (const it of a) { const d = Math.hypot(x - it.x, z - it.z); if (ok ? ok(it, d) : d < it.r + rad) { found = it; break; } }
    }
    return found;
  };
  // distance to the nearest centre within maxR (else maxR)
  const nearest = (x, z, maxR) => {
    let best = maxR;
    for (let i = Math.floor((x - maxR) / cell), i1 = Math.floor((x + maxR) / cell); i <= i1; i++) for (let j = Math.floor((z - maxR) / cell), j1 = Math.floor((z + maxR) / cell); j <= j1; j++) {
      const a = m.get(KEY(i, j)); if (a) for (const it of a) { const dx = x - it.x, dz = z - it.z; if (dx >= best || dx <= -best || dz >= best || dz <= -best) continue; const d = Math.hypot(dx, dz); if (d < best) best = d; }
    }
    return best;
  };
  return { add, hit, nearest, all };
}
// Road segments in a spatial hash: how far (x, z) is from the nearest road's edge, and whether a circle is on one.
function roadIndex(cell = 16) {
  const m = new Map(), segs = [];
  const add = rd => {
    const h = rd.w / 2;
    for (let i = 1; i < rd.pts.length; i++) {
      const [ax, az] = rd.pts[i - 1], [bx, bz] = rd.pts[i], sg = { ax, az, bx, bz, h, rd }; segs.push(sg);
      for (let x = Math.floor((Math.min(ax, bx) - h) / cell), x1 = Math.floor((Math.max(ax, bx) + h) / cell); x <= x1; x++)
        for (let z = Math.floor((Math.min(az, bz) - h) / cell), z1 = Math.floor((Math.max(az, bz) + h) / cell); z <= z1; z++) { const k = KEY(x, z); let a = m.get(k); if (!a) m.set(k, a = []); a.push(sg); }
    }
  };
  const edge = (x, z, reach = 24) => {
    let best = reach;
    for (let i = Math.floor((x - reach) / cell), i1 = Math.floor((x + reach) / cell); i <= i1; i++) for (let j = Math.floor((z - reach) / cell), j1 = Math.floor((z + reach) / cell); j <= j1; j++) {
      const a = m.get(KEY(i, j)); if (a) for (const s of a) { const d = segDist(x, z, s.ax, s.az, s.bx, s.bz) - s.h; if (d < best) best = d; }
    }
    return best;
  };
  return { add, edge, on: (x, z, rad) => edge(x, z, rad + 6) < rad, segs };
}
// A smooth line through control points (Catmull-Rom), sampled no more than step metres apart.
function spline(ctrl, step = 4.5) {
  const pts = [ctrl[0]];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[i - 1] || ctrl[i], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[i + 2] || p2;
    const k = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * 1.08 / step));
    for (let s = 1; s <= k; s++) {
      const t = s / k, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return pts;
}
// A road from a to b that wanders sideways (zero at both ends) like a track worn by carts.
function wander(a, b, r, amp) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
  const n = Math.max(2, Math.round(L / 60)), p1 = r() * 6.283, p2 = r() * 6.283, f1 = 0.6 + r() * 0.9, f2 = 1.8 + r() * 1.6;
  amp = Math.min(amp, L * 0.09);
  const ctrl = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, off = amp * Math.sin(Math.PI * t) * (0.7 * Math.sin(f1 * Math.PI * 2 * t + p1) + 0.3 * Math.sin(f2 * Math.PI * 2 * t + p2));
    ctrl.push([a[0] + dx * t + nx * off, a[1] + dz * t + nz * off]);
  }
  return spline(ctrl);
}
const roadLength = rd => { let l = 0; for (let i = 1; i < rd.pts.length; i++) l += Math.hypot(rd.pts[i][0] - rd.pts[i - 1][0], rd.pts[i][1] - rd.pts[i - 1][1]); return l; };

// Distance to the nearest road on a coarse raster (two-pass chamfer): the level bands read it.
function roadDistanceField(roads, H = HALF, cells = 128) {
  const cs = H * 2 / cells, D = new Float32Array(cells * cells).fill(1e9), at = (x, z) => [Math.floor((x + H) / cs), Math.floor((z + H) / cs)];
  for (const rd of roads) for (const [x, z] of rd.pts) { const [i, j] = at(x, z); if (i >= 0 && j >= 0 && i < cells && j < cells) D[j * cells + i] = 0; }
  const d1 = cs, d2 = cs * Math.SQRT2;
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    let v = D[j * cells + i];
    if (i > 0) v = Math.min(v, D[j * cells + i - 1] + d1);
    if (j > 0) { v = Math.min(v, D[(j - 1) * cells + i] + d1); if (i > 0) v = Math.min(v, D[(j - 1) * cells + i - 1] + d2); if (i < cells - 1) v = Math.min(v, D[(j - 1) * cells + i + 1] + d2); }
    D[j * cells + i] = v;
  }
  for (let j = cells - 1; j >= 0; j--) for (let i = cells - 1; i >= 0; i--) {
    let v = D[j * cells + i];
    if (i < cells - 1) v = Math.min(v, D[j * cells + i + 1] + d1);
    if (j < cells - 1) { v = Math.min(v, D[(j + 1) * cells + i] + d1); if (i < cells - 1) v = Math.min(v, D[(j + 1) * cells + i + 1] + d2); if (i > 0) v = Math.min(v, D[(j + 1) * cells + i - 1] + d2); }
    D[j * cells + i] = v;
  }
  return (x, z) => { const [i, j] = at(x, z); return D[Math.min(cells - 1, Math.max(0, j)) * cells + Math.min(cells - 1, Math.max(0, i))]; };
}

// ------------------------------------------------------------------ the field
const zoneCache = new Map();
const underway = new Map();
export function buildZone(zoneId) {
  if (zoneCache.has(zoneId)) return zoneCache.get(zoneId);
  while (!zoneAhead(zoneId, Infinity));
  return zoneCache.get(zoneId);
}
// The same, a few milliseconds at a time (js/crossing.js: the zone down the road is laid out while you walk toward it).
// True once it is there; buildZone finishes whatever is left.
export function zoneAhead(zoneId, ms = 3) {
  if (zoneCache.has(zoneId)) return true;
  let it = underway.get(zoneId);
  if (!it) underway.set(zoneId, it = zoneId === DEPTHS.id ? goDown() : layZone(zoneId));
  const t0 = performance.now();
  try { do { if (it.next().done) { underway.delete(zoneId); return true; } } while (performance.now() - t0 < ms); } catch (e) { underway.delete(zoneId); throw e; }
  return false;
}
// The Understock is no field at all (js/siege/depths.js makes it whole), but it is kept and asked for like one.
function* goDown() { yield; const made = layDepths(), out = made?.next ? yield* made : made; out.indoor = true; zoneCache.set(DEPTHS.id, out); return out; }
function* layZone(zoneId) {
  const z = W.ZONE[zoneId] || SIEGE_ZONES.find(s => s.id === zoneId); let turn = 0;
  if (!z) throw new Error('unknown zone ' + zoneId);
  const H = z.half || HALF, r = rng(hashStr(zoneId) + 17);
  // a siege zone (docs/SIEGE.md) is laid out like any other, with its own numbers (DN) and its keep's ground kept clear (SG.shut)
  const SG = z.siege ? Siege.grounds(zoneId) : null, DN = SG ? Siege.SIEGE_DENSITY : DENSITY, shut = SG ? SG.shut : () => false;
  // each kind of thing has its own random stream, so tuning one never moves the others
  const sub = k => rng(hashStr(zoneId + ':' + k));
  const out = { id: zoneId, name: z.name, levels: z.levels, region: z.region, contested: !!z.contested, biome: z.biome, text: z.text, ground: groundColor(z),
    city: z.city ? W.CITIES.find(c => c.id === z.city) : null, hub: z.hub || null, half: H,
    exits: [], npcs: [], camps: [], nodes: [], dungeons: [], decor: [], blockers: [], boxes: [], twoRocks: null, plaza: [0, 0],
    pois: [], roads: [], cityR: 0, cityLayout: null, cityGates: [] };
  const capital = !!out.city?.race;
  const city = capital ? buildCity(out.city.id) : null; yield;
  if (capital) { out.cityR = CAPITAL_R; out.cityLayout = city; }
  const innerR = capital ? CAPITAL_R : PLAZA_R;       // where the wilds begin
  // exits
  for (const n of z.neighbors) {
    let [x, zz] = edgeToward(z, W.ZONE[n.zone], H);
    while (out.exits.some(e => Math.hypot(e.x - x, e.z - zz) < 40)) { if (Math.abs(x) >= Math.abs(zz)) zz += zz >= 0 ? -40 : 40; else x += x >= 0 ? -40 : 40; }
    out.exits.push({ id: 'exit:' + n.zone, to: n.zone, kind: n.kind, x, z: zz, label: `${n.kind === 'ferry' ? 'Ferry' : n.kind === 'rail lift' ? 'Rail lift' : n.kind === 'pass' ? 'Mountain pass' : 'Road'} to ${W.ZONE[n.zone].name} (${W.ZONE[n.zone].levels.join('-')})` });
  }
  if (zoneId === 'middling_wood') {
    out.exits.push({ id: 'exit:town', to: 'town', kind: 'road', x: BRINDLE_EXIT[0], z: BRINDLE_EXIT[1], label: 'Brindlemarket (town, your store)' });
    const [cx, cz] = TWO_ROCKS_AT.center;
    out.twoRocks = { rock: [cx - TWO_ROCKS_AT.half, cz], otherRock: [cx + TWO_ROCKS_AT.half, cz], center: [cx, cz], radius: TWO_ROCKS_AT.radius };
  }
  const TR = out.twoRocks;
  const nearExit = (x, zz, d) => out.exits.some(e => Math.hypot(e.x - x, e.z - zz) < d);
  const inRocks = (x, zz, pad) => TR && Math.hypot(x - TR.center[0], zz - TR.center[1]) < TR.radius + pad;
  const nearGate = (x, zz, d) => zoneId === 'middling_wood' && Math.hypot(x - BRINDLE_EXIT[0], zz - BRINDLE_EXIT[1]) < d;

  yield;
  // ---- points of interest: spread from the plaza into the wilds, apart from each other and the exits
  const rp = sub('pois');
  const poiDefs = SG ? Siege.SIEGE_POIS[zoneId] : W.ZONE_POIS?.[zoneId] || [];
  for (const def of poiDefs) {
    if (!(++turn & 7)) yield;
    let best = null, bestScore = -1;
    for (let k = 0; k < 60; k++) {
      const x = (rp() * 2 - 1) * (H - 70), zz = (rp() * 2 - 1) * (H - 70), d = Math.hypot(x, zz);
      if (d < innerR + 110 || nearExit(x, zz, 90) || inRocks(x, zz, 80) || nearGate(x, zz, 110) || shut(x, zz, 90)) continue;
      let s = Math.min(d - innerR, SG ? 420 : 260);
      for (const e of out.exits) s = Math.min(s, Math.hypot(e.x - x, e.z - zz) * 1.2);
      for (const p of out.pois) s = Math.min(s, Math.hypot(p.x - x, p.z - zz) * 0.8);
      if (s > bestScore) { bestScore = s; best = [x, zz]; }
    }
    if (!best) continue;
    const pr = def.kind === 'camp' || def.kind === 'market' || def.kind === 'shadow' ? 58 : 48;
    out.pois.push({ id: def.id, name: def.name, kind: def.kind, text: def.text, x: best[0], z: best[1], r: pr, mons: def.mons || [], dungeon: def.dungeon || null, level: null, spot: null });
  }
  yield;
  // ---- plaza: quest givers, vendor, your stall (capitals and Brindlemarket's corner), story NPCs
  const givers = SG ? [] : zoneQuestGivers(zoneId);
  if (SG) for (const n of SIEGE_NPCS) if (n.zone === zoneId) out.npcs.push({ id: n.id, kind: 'giver', name: n.name, role: n.role, x: n.x, z: n.z });
  givers.forEach((n, i) => { const a = (i / Math.max(1, givers.length)) * Math.PI * 2 + 0.6; out.npcs.push({ id: n.id, kind: 'giver', name: n.name, role: n.role, x: Math.cos(a) * PLAZA_R * 0.42, z: Math.sin(a) * PLAZA_R * 0.42 }); });
  if (out.city) {
    out.npcs.push({ id: 'vendor', kind: 'vendor', name: 'Pawnbroker (vendor)', x: -PLAZA_R * 0.72, z: PLAZA_R * 0.25 });
    out.npcs.push({ id: 'stall', kind: 'store', name: 'Your stall (enter your store)', x: 0, z: -PLAZA_R * 0.8 });
    out.npcs.push({ id: 'supplies', kind: 'supplies', name: 'Crafting supplies and trainer', x: PLAZA_R * 0.72, z: PLAZA_R * 0.25 });
  }
  yield;
  // ---- dungeon entrances (the Root Cellar's trapdoor is in Brindlemarket itself): at their place, else out in the wilds
  const rd = sub('dungeons');
  for (const did of z.dungeons) {
    if (did === 'dun_root_cellar') continue;
    const d = W.DUNGEON[did], poi = out.pois.find(p => p.dungeon === did);
    let at = null;
    if (poi) { const a = Math.atan2(poi.z, poi.x); at = [poi.x + Math.cos(a) * poi.r * 0.45, poi.z + Math.sin(a) * poi.r * 0.45]; }
    for (let k = 0; k < 80 && !at; k++) {
      const a = rd() * Math.PI * 2, dist = H * (0.45 + rd() * 0.35), x = Math.cos(a) * dist, zz = Math.sin(a) * dist;
      if (Math.abs(x) > H - 40 || Math.abs(zz) > H - 40 || nearExit(x, zz, 110) || inRocks(x, zz, 60) || out.pois.some(p => Math.hypot(p.x - x, p.z - zz) < p.r + 60)) continue;
      at = [x, zz];
    }
    if (!at) at = [H * 0.6, -H * 0.6];
    out.dungeons.push({ id: 'dungeon:' + did, dungeon: did, x: at[0], z: at[1], poi: poi?.id || null, label: `${d.name} (dungeon, level ${d.level}, group of ${d.groupSize})` });
  }
  // story NPCs (after the things they stand beside)
  for (const [id, s] of Object.entries(STORY_SPOTS)) {
    if (s[0] !== zoneId) continue;
    let x = s[1], zz = s[2];
    if (typeof s[1] === 'string') {
      const base = s[1] === 'twoRocks' ? TR?.center : out.dungeons.find(d => 'dungeon:' + s[1].slice(8) === d.id);
      const [bx, bz] = Array.isArray(base) ? base : base ? [base.x, base.z] : [0, 0];
      x = bx + s[2]; zz = bz + s[3];
    }
    out.npcs.push({ id, kind: 'story', name: STORY_NPC_NAMES[id] || id, x, z: zz });
  }

  yield;
  // ---- roads: every exit, place and dungeon door is joined to the network where that is cheapest (metres along the
  // roads count a little less than new road, so exits the same way share a trunk and fork). A capital's roads leave
  // by its city gates (js/city.js). The Brindlemarket road swings round the Two Rocks clearing.
  const rr = sub('roads');
  const gates = city ? city.gates.map(g => ({ id: g.id, x: g.x, z: g.z, rot: g.rot, to: [], a: Math.atan2(g.z, g.x), used: false })) : [];
  out.cityGates = gates;
  const net = [];                // { x, z, s }: where a road may branch off, s = metres from the plaza along the roads
  const addNet = (pts, s0) => { let s = s0; pts.forEach((p, i) => { if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); if (!capital || Math.hypot(p[0], p[1]) > CAPITAL_R + 6) net.push({ x: p[0], z: p[1], s }); }); };
  const roots = capital ? gates.map(g => ({ x: Math.cos(g.a) * (CAPITAL_R - 2), z: Math.sin(g.a) * (CAPITAL_R - 2), s: CAPITAL_R, gate: g })) : [{ x: 0, z: 0, s: 0 }];
  const lead = g => [Math.cos(g.a) * (CAPITAL_R + 40), Math.sin(g.a) * (CAPITAL_R + 40)];
  const route = (x, zz, kind, w, to, amp, { minJoin = 0, zoneTo = null } = {}) => {
    let best = null, bc = Infinity;
    for (const p of roots) { const c = 0.85 * p.s + Math.hypot(p.x - x, p.z - zz); if (c < bc) { bc = c; best = p; } }
    for (const p of net) { const c = 0.85 * p.s + Math.hypot(p.x - x, p.z - zz); if (c < bc) { bc = c; best = p; } }
    if (Math.hypot(best.x - x, best.z - zz) < minJoin) return null;
    let pts;
    const drawn = (a, b) => wander(a, b, rr, amp);
    if (best.gate) { const g = best.gate, l = lead(g); g.used = true; if (zoneTo) g.to.push(zoneTo); pts = [...spline([[best.x, best.z], l]), ...wander(l, [x, zz], rr, amp).slice(1)]; }
    else pts = SG ? Siege.skirt(SG, [best.x, best.z], [x, zz], drawn) : drawn([best.x, best.z], [x, zz]);
    const road = { kind, w, pts, to };
    out.roads.push(road); addNet(pts, best.s);
    return road;
  };
  for (const e of out.exits) { const l = Math.hypot(e.x, e.z) || 1; e.out = [e.x / l, e.z / l]; }
  if (zoneId === 'middling_wood') {
    const e = out.exits.find(x => x.to === 'town'), [cx, cz] = TR.center, side = TR.radius + 18;
    const pts = spline([[0, 0], [10, cz * 0.4], [side * 0.8, cz - 90], [side, cz - 25], [side, cz + 20], [side * 0.55, cz + 70], [0, e.z - 22], [e.x, e.z]]);
    out.roads.push({ kind: 'road', w: 4.2, pts, to: e.id }); addNet(pts, 0);
  }
  for (const e of [...out.exits].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))) {
    if (e.to !== 'town') route(e.x, e.z, e.kind === 'ferry' ? 'ferry' : e.kind, e.kind === 'ferry' ? 2.8 : 4.2, e.id, 34, { zoneTo: e.to });
    const [ox, oz] = e.out;
    if (e.kind !== 'ferry') out.roads.push({ kind: e.kind, w: e.kind === 'ferry' ? 2.8 : 4.2, pts: [[e.x, e.z], [e.x + ox * 60, e.z + oz * 60]], to: e.id });   // on off the map
  }
  if (SG) {      // first of all the road to the keep's gate: the others may branch off it, but not on the keep's own ground
    const pts = Siege.gateRoad(SG, [0, 0], (a, b) => wander(a, b, rr, 34)), own = pts.findIndex(p => Math.hypot(p[0] - SG.x, p[1] - SG.z) < SG.wide + 50);
    out.roads.push(SG.road = { kind: 'road', w: 5, pts, to: 'keep' }); addNet(pts.slice(0, own), 0); Siege.muster(SG, SG.road);
  }
  for (const p of [...out.pois].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))) route(p.x, p.z, 'path', 3, 'poi:' + p.id, 22, { minJoin: p.r * 0.6 });
  for (const d of out.dungeons) if (!d.poi) route(d.x, d.z, 'path', 2.6, d.id, 18, { minJoin: 12 });
  // a capital's gates that no road left by yet still open onto a road
  for (const g of gates) if (!g.used) {
    const l = lead(g); let best = null, bd = 280;
    for (const p of net) { const d = Math.hypot(p.x - l[0], p.z - l[1]); if (d < bd && Math.hypot(p.x, p.z) > CAPITAL_R + 60) { bd = d; best = p; } }
    const end = best ? [best.x, best.z] : [Math.cos(g.a) * (CAPITAL_R + 130), Math.sin(g.a) * (CAPITAL_R + 130)];
    const pts = [...spline([[Math.cos(g.a) * (CAPITAL_R - 2), Math.sin(g.a) * (CAPITAL_R - 2)], l]), ...wander(l, end, rr, 16).slice(1)];
    out.roads.push({ kind: 'road', w: 3.6, pts, to: g.id }); g.used = true;
  }
  yield;
  // ---- lakes, rivers and their bridges (js/water.js), before anything stands on the land. `dry` keeps things off them.
  const wtr = yield* waterSteps({ zoneId, half: H, innerR, roads: out.roads, exits: out.exits, pois: SG ? [...out.pois, { x: SG.x, z: SG.z, r: (SG.wide + (SG.front ? 6 : -4)) / 0.8 }, { x: SG.spawn[0], z: SG.spawn[1], r: 30 }] : out.pois, moat: SG?.plan.moat && { ...SG.plan.moat, x: SG.x, z: SG.z }, dungeons: out.dungeons, npcs: out.npcs.filter(n => Math.hypot(n.x, n.z) > innerR), twoRocks: TR, gate: zoneId === 'middling_wood' ? BRINDLE_EXIT : null, rng: sub });
  yield; out.water = null;
  if (wtr) {
    out.water = { rivers: wtr.rivers, lakes: wtr.lakes, bridges: wtr.bridges, tries: wtr.tries, depth: waterField(wtr) };
    out.blockers.push(...wtr.blockers); out.boxes.push(...wtr.boxes);
  }
  const dry = (x, zz, pad) => !out.water || (out.water.depth(x, zz) < -pad && !out.water.bridges.some(b => deckDistance(b, x, zz, 7) < pad));
  yield;
  const roads = roadIndex();
  for (const road of out.roads) if (road.pts.length > 2) roads.add(road);
  const roadDist = roadDistanceField(out.roads.filter(x => x.pts.length > 2), H);

  const [lo, hi] = z.levels;
  yield;
  // ---- level bands (0 = the zone's bottom level, 1 = its top). As in WoW you walk in at a zone's easy end: levels
  // are low by the plaza and by every way in from an easier or equal zone (and Brindlemarket's gate), lowest along
  // the roads between them, and rise into the wilds and toward the exits to harder zones.
  const easy = [{ x: 0, z: 0, r: innerR + 30 }], hard = [];
  for (const e of out.exits) {
    const nz = W.ZONE[e.to];
    if (!nz || nz.levels[0] <= lo) easy.push({ x: e.x, z: e.z, r: 40 }); else hard.push({ x: e.x, z: e.z, k: clamp01((nz.levels[0] - lo) / Math.max(1, hi - lo)) });
  }
  // the wilds are only so far from the nearest easy way in: with many of them, levels climb over a shorter walk
  const reachR = (H * 0.95 - innerR - 30) * (easy.length > 3 ? 0.6 : easy.length > 2 ? 0.75 : 1);
  const band = (x, zz) => {
    let de = Infinity;
    for (const a of easy) de = Math.min(de, Math.hypot(x - a.x, zz - a.z) - a.r);
    const dp = clamp01(de / reachR), dr = clamp01(roadDist(x, zz) / 170);
    let u = 0.85 * dp * (0.6 + 0.4 * dr) + 0.3 * dr * (0.35 + 0.65 * dp);
    const calm = clamp01(de / 160);          // a way in from an easier zone stays easy even beside a harder exit
    for (const h of hard) u = Math.max(u, calm * (0.55 + 0.45 * h.k) * clamp01(1 - Math.hypot(x - h.x, zz - h.z) / 320));
    return clamp01(u);
  };

  yield;
  // ---- monster camps
  const mons = SG ? Object.values(W.MONSTER).filter(m => m.zone === zoneId && !m.guard && !m.raider && !m.roams && !m.lord && !m.steward && (m.rank === 'normal' || m.rank === 'champion') && m.water !== 'fish') : W.MONSTERS.filter(m => (m.zone === zoneId || (m.alsoIn || []).includes(zoneId)) && m.id !== 'boss_grubb' && m.id !== 'repossessor' && m.water !== 'fish');      // fish: at the very end, in the water
  const normals = mons.filter(m => m.rank === 'normal');
  const champs = mons.filter(m => m.rank === 'champion');
  const used = new Map(), who = SG ? sub('who') : null;      // who: a siege zone's monsters may come and go without moving its camps
  const pickDef = (u, favour, rc) => {
    if (SG) rc = who;
    const L = lo + (hi - lo) * u;
    let pool = normals.filter(m => m.levels[0] <= L + 0.6 && m.levels[1] >= L - 0.6);
    const fav = normals.filter(m => favour?.includes(m.id));
    if (fav.length && rc() < 0.75) pool = fav;
    if (!pool.length) pool = [...normals].sort((a, b) => Math.min(Math.abs(a.levels[0] - L), Math.abs(a.levels[1] - L)) - Math.min(Math.abs(b.levels[0] - L), Math.abs(b.levels[1] - L))).slice(0, 1);
    let def = pool[0], n = Infinity;
    for (const m of pool) { const k = (used.get(m.id) || 0) + rc() * 0.5; if (k < n) { n = k; def = m; } }
    used.set(def.id, (used.get(def.id) || 0) + 1);
    const lv = Math.max(def.levels[0], Math.min(def.levels[1], Math.round(L + (rc() - 0.5) * 1.2)));
    return [def, lv];
  };
  const campGrid = circleGrid(32), memberGrid = circleGrid(16);
  const campInner = innerR + (capital ? 60 : 70);   // monsters keep well clear of towns: 60 m past a capital's wall, 70 m from a plaza
  const campOk = (x, zz, roadPad = 14) => Math.abs(x) < H - 20 && Math.abs(zz) < H - 20 && Math.hypot(x, zz) >= campInner && !roads.on(x, zz, roadPad)
    && !nearExit(x, zz, 50) && !out.dungeons.some(d => Math.hypot(d.x - x, d.z - zz) < 24) && !inRocks(x, zz, 45) && !nearGate(x, zz, 50) && !shut(x, zz, 6) && dry(x, zz, 4.5);
  const addCamp = (id, x, zz, members, extra = {}) => {
    const c = { id, x, z: zz, members, ...extra };
    out.camps.push(c); campGrid.add(x, zz, 0);
    for (const m of members) memberGrid.add(m.x, m.z, 0);
    return c;
  };
  const pack = (x, zz, def, lv, n) => Array.from({ length: n }, (_, k) => ({ def: def.id, level: lv, x: x + (n > 1 ? Math.cos(k * 2.1) * 2 : 0), z: zz + (n > 1 ? Math.sin(k * 2.1) * 2 : 0) }));
  const rc = sub('camps');
  const area = ((2 * H) ** 2 - Math.PI * campInner ** 2) / 1e6;
  const nCamps = normals.length ? Math.round(DN.camps * area) : 0;
  let cid = 0;
  // the places first: each holds its own pack of camps
  if (normals.length) for (const p of out.pois) {
    const want = (p.kind === 'camp' ? 11 : 7) + Math.floor(rc() * 4), u = band(p.x, p.z);
    for (let j = 0, k = 0; j < want && k < 120; k++) {
      const a = rc() * Math.PI * 2, d = 8 + rc() * (p.r + 10), x = p.x + Math.cos(a) * d, zz = p.z + Math.sin(a) * d;
      if (!campOk(x, zz, 9) || campGrid.nearest(x, zz, 13) < 13) continue;
      const [def, lv] = pickDef(clamp01(u + (rc() - 0.5) * 0.12), p.mons, rc);
      addCamp(cid++, x, zz, pack(x, zz, def, lv, 1 + Math.floor(rc() * 3)), { poi: p.id }); j++;
    }
  }
  // the wilds: best-candidate sampling keeps camps evenly spread (no clumps, no empty stretches)
  const inPoi = (x, zz, pad) => out.pois.some(p => Math.hypot(p.x - x, p.z - zz) < p.r + pad);
  while (cid < nCamps) {
    if (!(++turn & 7)) yield;
    let best = null, bd = -1;
    for (let k = 0, got = 0; k < 80 && got < 10; k++) {
      const x = (rc() * 2 - 1) * (H - 22), zz = (rc() * 2 - 1) * (H - 22);
      if (!campOk(x, zz) || inPoi(x, zz, 22)) continue;
      got++;
      const d = campGrid.nearest(x, zz, 160);
      if (d > bd) { bd = d; best = [x, zz]; }
    }
    if (!best || bd < 16) break;
    const [x, zz] = best, u = band(x, zz);
    const [def, lv] = pickDef(u, null, rc);
    addCamp(cid++, x, zz, pack(x, zz, def, lv, 1 + Math.floor(rc() * (SG ? DN.pack[0] + DN.pack[1] * u : 2.8 + 1.2 * u))));   // 1-3 by the easy way in, up to 4 in the far wilds
  }
  // champions: each named one in a lair at the far edge of the hardest place; elites (normals at the top of their
  // range, flagged champion) fill the rest of the zone's quota out in the far wilds
  champs.forEach((def, i) => {
    const lairs = out.pois.filter(p => !p.dungeon).sort((a, b) => band(b.x, b.z) - band(a.x, a.z));
    let at = null;
    for (const p of lairs) {
      for (let k = 0; k < 40 && !at; k++) { const a = rc() * Math.PI * 2, d = p.r * (0.5 + rc() * 0.5), x = p.x + Math.cos(a) * d, zz = p.z + Math.sin(a) * d; if (campOk(x, zz, 9) && campGrid.nearest(x, zz, 14) >= 14) at = [x, zz]; }
      if (at) break;
    }
    for (let k = 0; k < 200 && !at; k++) { const x = (rc() * 2 - 1) * (H - 40), zz = (rc() * 2 - 1) * (H - 40); if (Math.hypot(x, zz) > H * 0.55 && campOk(x, zz) && campGrid.nearest(x, zz, 30) >= 30) at = [x, zz]; }
    if (!at) at = [H - 60, H - 60];
    addCamp(10000 + i, at[0], at[1], [{ def: def.id, level: def.levels[1], x: at[0], z: at[1] }], { champion: true });
  });
  for (let i = champs.length; i < DN.champions && normals.length; i++) {
    if (!(++turn & 7)) yield;
    let best = null, bd = -1;
    for (let k = 0, got = 0; k < 120 && got < 8; k++) {
      const x = (rc() * 2 - 1) * (H - 40), zz = (rc() * 2 - 1) * (H - 40);
      if (band(x, zz) < 0.55 || !campOk(x, zz, 20) || inPoi(x, zz, 20) || inRocks(x, zz, 140)) continue;
      got++;
      const d = Math.min(campGrid.nearest(x, zz, 120), ...out.camps.filter(c => c.champion).map(c => Math.hypot(c.x - x, c.z - zz) / 3));
      if (d > bd) { bd = d; best = [x, zz]; }
    }
    if (!best) break;
    const [def] = pickDef(band(best[0], best[1]), null, rc);
    addCamp(10000 + i, best[0], best[1], [{ def: def.id, level: def.levels[1], x: best[0], z: best[1], champion: true }], { champion: true, elite: true });
  }
  for (const p of out.pois) {
    const lv = out.camps.filter(c => c.poi === p.id).flatMap(c => c.members.map(m => m.level));
    const u = band(p.x, p.z);
    p.level = lv.length ? [Math.min(...lv), Math.max(...lv)] : [Math.round(lo + (hi - lo) * u), Math.round(lo + (hi - lo) * u)];
  }

  yield;
  // ---- gathering nodes: evenly spread, a few more round mines (ore) and groves and farms (herbs)
  const rn = sub('nodes');
  const G = SG ? siegeGather(z) : z.gather, herbs = G?.herbs || [], ore = G?.ore || [];
  const nodeGrid = circleGrid(32);
  const nodeOk = (x, zz) => Math.abs(x) < H - 10 && Math.abs(zz) < H - 10 && Math.hypot(x, zz) >= innerR + 12 && !roads.on(x, zz, 2.2)
    && memberGrid.nearest(x, zz, 7) >= 7 && !nearExit(x, zz, 10) && !out.dungeons.some(d => Math.hypot(d.x - x, d.z - zz) < 10) && !inRocks(x, zz, 4) && !nearGate(x, zz, 16) && !shut(x, zz) && dry(x, zz, 1.6);
  const addNode = (kind, x, zz) => {
    const list = kind === 'herb' ? herbs : ore;
    if (!list.length) return false;
    const mat = list[Math.floor(rn() * list.length)], i = out.nodes.length;
    out.nodes.push({ id: 'node:' + i, kind, mat, tier: MATERIALS[mat]?.tier || 1, x, z: zz, name: MATERIALS[mat]?.name || mat, prof: kind === 'herb' ? 'herbalism' : 'mining' });
    nodeGrid.add(x, zz, 0);
    return true;
  };
  const nNodes = Math.round(DN.nodes * ((2 * H) ** 2 - Math.PI * (innerR + 12) ** 2) / 1e6);
  for (const p of out.pois) {
    const kind = /mine|works|spires|crystal|burnt|icefield/.test(p.kind) ? 'ore' : /grove|farmstead|mill|pond|barrow|shrine/.test(p.kind) ? 'herb' : null;
    if (!kind) continue;
    for (let j = 0, k = 0; j < 3 && k < 30; k++) { const a = rn() * Math.PI * 2, d = 6 + rn() * (p.r + 12), x = p.x + Math.cos(a) * d, zz = p.z + Math.sin(a) * d; if (nodeOk(x, zz) && nodeGrid.nearest(x, zz, 10) >= 10 && addNode(kind, x, zz)) j++; }
  }
  for (let i = 0; out.nodes.length < nNodes && i < nNodes * 2; i++) {
    if (!(++turn & 7)) yield;
    let best = null, bd = -1;
    for (let k = 0, got = 0; k < 60 && got < 8; k++) {
      const x = (rn() * 2 - 1) * (H - 12), zz = (rn() * 2 - 1) * (H - 12);
      if (!nodeOk(x, zz)) continue;
      got++;
      const d = nodeGrid.nearest(x, zz, 140);
      if (d > bd) { bd = d; best = [x, zz]; }
    }
    if (!best) break;
    addNode(out.nodes.length % 2 ? 'ore' : 'herb', best[0], best[1]) || addNode(out.nodes.length % 2 ? 'herb' : 'ore', best[0], best[1]);
  }

  yield;
  // ---- decor (trees block a little; rocks block): spread, thicker round groves
  const rt = sub('decor');
  const sparse = /glacier|frozen|salt|crater|megastore/.test(z.biome || '');
  const nDecor = Math.round(DN.decor * area * (sparse ? 0.4 : 1));
  const decorOk = (x, zz) => Math.hypot(x, zz) >= innerR + 3 && !nearExit(x, zz, 9) && !out.dungeons.some(d => Math.hypot(d.x - x, d.z - zz) < 9) && !inRocks(x, zz, 0) && !nearGate(x, zz, 14) && !shut(x, zz) && dry(x, zz, 2.2);
  const groves = out.pois.filter(p => p.kind === 'grove');
  for (let i = 0, k = 0; i < nDecor && k < nDecor * 4; k++) {
    if (!(k & 127)) yield;
    let x, zz;
    if (groves.length && rt() < 0.3) { const g = groves[Math.floor(rt() * groves.length)], a = rt() * Math.PI * 2, d = g.r * 0.5 + rt() * (g.r + 30); x = g.x + Math.cos(a) * d; zz = g.z + Math.sin(a) * d; }
    else { x = (rt() * 2 - 1) * (H - 6); zz = (rt() * 2 - 1) * (H - 6); }
    if (Math.abs(x) > H - 6 || Math.abs(zz) > H - 6 || !decorOk(x, zz)) continue;
    out.decor.push({ type: rt() < 0.82 ? 'tree' : 'rock', x, z: zz, s: 0.8 + rt() * 0.9 }); i++;
  }

  const solid = yield* dress(out, zoneId, z, { roads, memberGrid, nodeGrid, city, capital, sub, SG });       // roads, water, landmarks, set dressing (scenery layout, below)
  for (const d of out.decor) if (d.type === 'rock') out.blockers.push({ x: d.x, z: d.z, r: 1.1 * d.s });
  out.blockers.push(...solid);
  if (SG) out.boxes.push(...SG.plan.walls);
  if (city) { out.blockers.push(...city.blockers.map(b => ({ x: b.x, z: b.z, r: b.r }))); out.boxes.push(...city.boxes.map(b => ({ x: b.x, z: b.z, hw: b.hw, hd: b.hd, rot: b.rot || 0 }))); }
  for (const p of out.pois) {           // where a quest giver of this place would stand: open ground by its middle
    for (let k = 0; k < 40 && !p.spot; k++) { const a = k * 2.4, d = 3 + k * 0.6, x = p.x + Math.cos(a) * d, zz = p.z + Math.sin(a) * d; if (fieldFree(out, x, zz, 0.8) && memberGrid.nearest(x, zz, 14) >= 14) p.spot = [x, zz]; }
    if (!p.spot) p.spot = [p.x, p.z];
  }
  yield;
  // ---- wild mushrooms (Mycology, items.js): anyone picks one, unidentified. Thick in Sporewood, a few everywhere
  // else, on their own random stream and placed after the set dressing (on open ground, off the roads), so the herb
  // and ore nodes, the decor and the terrain the server mirrors never move. The tier is the ground's level band.
  const rm = sub('mushrooms');
  const nMush = Math.round(nNodes * (z.region === 'sporewood' ? MUSHROOM_SHARE.sporewood : MUSHROOM_SHARE.elsewhere));
  for (let i = 0, made = 0; made < nMush && i < nMush * 6; i++) {
    if (!(i & 31)) yield;
    const x = (rm() * 2 - 1) * (H - 12), zz = (rm() * 2 - 1) * (H - 12);
    if (!nodeOk(x, zz) || nodeGrid.nearest(x, zz, 14) < 14 || !fieldFree(out, x, zz, 1.2)) continue;
    const tier = tierOf(lo + (hi - lo) * band(x, zz)), k = out.nodes.length;
    out.nodes.push({ id: 'node:' + k, kind: 'mushroom', mat: UNIDENTIFIED, tier, x, z: zz, name: 'Wild Mushrooms', prof: 'forage' });
    nodeGrid.add(x, zz, 0); made++;
  }
  // world bosses (world.js WORLD_BOSS_MONSTERS): one far, open spot each, on their own rng so nothing else moves
  out.worldBosses = [];
  const rb = rng(hashStr(zoneId) + 4242);
  for (const id of z.worldBosses || []) {
    if (!(++turn & 7)) yield;
    if (!W.WORLD_BOSS_MONSTERS[id]) continue;
    let at = null;
    for (let k = 0; k < 400 && !at; k++) {
      const x = (rb() * 2 - 1) * (H - 30), zz = (rb() * 2 - 1) * (H - 30);
      if (Math.hypot(x, zz) >= H * 0.55 && !nearExit(x, zz, 60) && !inRocks(x, zz, 40) && !out.dungeons.some(d => Math.hypot(d.x - x, d.z - zz) < 40) && !roads.on(x, zz, 10)
        && fieldFree(out, x, zz, 3) && campGrid.nearest(x, zz, 40) >= 40 && !out.worldBosses.some(w => Math.hypot(w.x - x, w.z - zz) < 150)) at = [x, zz];
    }
    if (!at) at = [H - 40, -(H - 40)];
    out.worldBosses.push({ id, x: at[0], z: at[1] });
  }
  // rare spawns: two named monsters a zone (one mid-zone, one deep in the wilds), each with a few spots it turns up
  // at, one at a time (game.js spawnRare). Own rng and placed last, so nothing else moves (the server's world too).
  out.rares = [];
  if (normals.length) {
    const rr = rng(hashStr(zoneId) + 7331);
    const spotOk = (x, zz) => campOk(x, zz) && !inPoi(x, zz, 12) && fieldFree(out, x, zz, 2) && memberGrid.nearest(x, zz, 14) >= 14
      && !out.worldBosses.some(w => Math.hypot(w.x - x, w.z - zz) < 80) && !out.nodes.some(n => Math.hypot(n.x - x, n.z - zz) < 4);
    [0.5, 0.85].forEach((want, i) => {
      const spots = [];
      for (let k = 0; k < 2000 && spots.length < RARE_SPOTS; k++) {
        const x = (rr() * 2 - 1) * (H - 30), zz = (rr() * 2 - 1) * (H - 30);
        if (Math.abs(band(x, zz) - want) > 0.14 || !spotOk(x, zz)) continue;
        if (spots.some(([sx, sz]) => Math.hypot(sx - x, sz - zz) < 90) || out.rares.some(r => r.spots.some(([sx, sz]) => Math.hypot(sx - x, sz - zz) < 60))) continue;
        spots.push([x, zz]);
      }
      if (!spots.length) return;
      const L = lo + (hi - lo) * want;
      const fit = normals.filter(m => m.levels[0] <= L + 0.6 && m.levels[1] >= L - 0.6);
      const pool = fit.length ? fit : [...normals].sort((a, b) => Math.abs((a.levels[0] + a.levels[1]) / 2 - L) - Math.abs((b.levels[0] + b.levels[1]) / 2 - L)).slice(0, 2);
      const def = pool[Math.floor(rr() * pool.length)];
      const epithet = RARE_EPITHETS[Math.floor(rr() * RARE_EPITHETS.length)];
      out.rares.push({ id: `${zoneId}:rare${i}`, def: def.id, name: `${epithet} ${def.name}`, level: Math.min(W.MAX_LEVEL, def.levels[1] + 1, Math.max(def.levels[0], Math.round(L) + 1)), spots });
    });
  }
  // Append after all seeded placement so camps, resources, landmarks and bosses stay put.
  if (STARTER_CAMPS[zoneId]) {
    const [def, sx, sz] = STARTER_CAMPS[zoneId], a0 = Math.atan2(sz, sx);
    let at = null;
    for (let k = 0; k < 120 && !at; k++) {
      const a = a0 + (k % 2 ? 1 : -1) * Math.floor((k + 1) / 2) * 0.12, d = innerR + (capital ? 25 : 35) + Math.floor(k / 24) * 4, x = Math.cos(a) * d, zz = Math.sin(a) * d;   // the level-1 starter camp: just outside the town, never in it
      if (fieldFree(out, x, zz, 1.5) && !roads.on(x, zz, 4) && !out.npcs.some(n => Math.hypot(n.x - x, n.z - zz) < 10) && memberGrid.nearest(x, zz, 13) >= 13) at = [x, zz];
    }
    if (!at) { const d = innerR + (capital ? 25 : 35); at = [Math.cos(a0) * d, Math.sin(a0) * d]; }
    addCamp(nCamps, at[0], at[1], [{ def, level: 1, x: at[0], z: at[1] }], { starter: true });
  }
  out.coasts = SG ? [false, false, false, false] : coastalSides(z);      // N, S, W, E: which edges meet the sea (map-coast.js)
  yield;
  // ---- more of the zone's own monsters, in the gaps between the camps and in sight of the roads. On their own random
  // stream and last of all, so nothing above moves. A pack by a road stands farther from it than it looks (EYES): on the
  // screen of whoever walks the road, met only by who walks up. fill: they are not on the map and wear no bare ground.
  if (normals.length) {
    const rf = sub('fill'), nFill = Math.round(DN.fill * area), far = out.camps.filter(c => c.champion), start = out.camps.find(c => c.starter);
    const off = (list, x, zz, d) => !list.some(p => Math.hypot(p.x - x, p.z - zz) < d);
    const spots = out.pois.filter(p => p.spot).map(p => ({ x: p.spot[0], z: p.spot[1] })), rare = out.rares.flatMap(r => r.spots.map(([x, z]) => ({ x, z })));
    let fid = 20000;
    const put = (x, zz, gap, eye = lo < 4 ? EYES.road : EYES.wild) => {
      if (!campOk(x, zz, 9) || campGrid.nearest(x, zz, gap) < gap || start && !off([start], x, zz, 26) || !off(far, x, zz, 22) || !off(out.worldBosses, x, zz, 34) || !off(rare, x, zz, 18) || !off(spots, x, zz, 15) || !off(out.npcs, x, zz, 16)) return false;
      const u = band(x, zz), [def, lv] = pickDef(u, null, rf), room = eye + 0.7, n = 1 + Math.floor(rf() * (SG ? DN.pack[0] + DN.pack[1] * u : lo < 4 ? 1.7 : 2.5 + 0.8 * u)), a0 = rf() * 6.28;
      const at = Array.from({ length: n }, (_, k) => ({ def: def.id, level: lv, x: x + (n > 1 ? Math.cos(a0 + k * 6.283 / n) * 2.1 : 0), z: zz + (n > 1 ? Math.sin(a0 + k * 6.283 / n) * 2.1 : 0) }))
        .filter(m => fieldFree(out, m.x, m.z, 0.8) && dry(m.x, m.z, 2) && out.ponds.every(p => Math.hypot(p.x - m.x, p.z - m.z) > p.r * 1.25 + 0.5) && !roads.on(m.x, m.z, room) && nodeGrid.nearest(m.x, m.z, 6) >= 6);
      if (!at.length) return false;
      addCamp(fid++, x, zz, at, { fill: true, eye });
      return true;
    };
    // beside the roads: a pack every 20 m or so, now on one side, now on the other
    for (const road of out.roads) for (let i = 1, run = rf() * 30; i < road.pts.length; i++) {
      const [ax, az] = road.pts[i - 1], [bx, bz] = road.pts[i], l = Math.hypot(bx - ax, bz - az) || 1;
      if ((run += l) < (DN.road || 20)) continue;
      for (let k = 0; k < 6; k++) { const s = (rf() < 0.5 ? -1 : 1) * (road.w / 2 + 7.2 + rf() * 1.6 + k * 0.3), t = rf(); if (put(ax + (bx - ax) * t - (bz - az) / l * s, az + (bz - az) * t + (bx - ax) / l * s, DN.roadGap || 13, EYES.road)) { run = rf() * 5; break; } }
    }
    // then the widest gaps first
    for (const gap of DN.gaps || [30, 25, 21, 18, 15.5, 13.5]) for (let k = 0; k < 2600 && fid - 20000 < nFill; k++) { if (!(k & 63)) yield; put((rf() * 2 - 1) * (H - 22), (rf() * 2 - 1) * (H - 22), gap); }
  }
  yield;
  // ---- cows and sheep (world.js LIVESTOCK), in herds on open grass: same rules, a stream of their own. They hurt nobody
  // who leaves them alone, so they may stand by a road and nearer the town than anything that bites.
  if (W.HERDS[zoneId]) {
    const rl = sub('herds'); let hid = 30000;
    for (const [id, many] of Object.entries(W.HERDS[zoneId])) for (let i = 0, k = 0; i < many && k < many * 60; k++) {
      const kind = W.LIVESTOCK[id], x = (rl() * 2 - 1) * (H - 30), zz = (rl() * 2 - 1) * (H - 30), n = kind.herd[0] + Math.floor(rl() * (kind.herd[1] - kind.herd[0] + 1));
      if (Math.hypot(x, zz) < innerR + 24 || i < many * 0.3 && Math.hypot(x, zz) > innerR + 170 || nearExit(x, zz, 22) || inRocks(x, zz, 20) || !dry(x, zz, 5) || roads.on(x, zz, 5) || campGrid.nearest(x, zz, 13) < 13 || out.camps.some(c => c.herd && Math.hypot(c.x - x, c.z - zz) < 34)
        || out.dungeons.some(d => Math.hypot(d.x - x, d.z - zz) < 16) || out.npcs.some(p => Math.hypot(p.x - x, p.z - zz) < 9) || !fieldFree(out, x, zz, 3)) continue;
      const a0 = rl() * 6.28, at = [];
      for (let j = 0, t = 0; j < n && t < 30; t++) {
        const a = a0 + t * 2.4, d = 1.2 + Math.sqrt(t) * 1.7, mx = x + Math.cos(a) * d, mz = zz + Math.sin(a) * d;
        if (!fieldFree(out, mx, mz, 1.1) || !dry(mx, mz, 2) || roads.on(mx, mz, 2) || nodeGrid.nearest(mx, mz, 2) < 2 || at.some(o => Math.hypot(o.x - mx, o.z - mz) < 2)) continue;
        at.push({ def: id, level: 1, x: mx, z: mz }); j++;
      }
      if (at.length < 2) continue;
      addCamp(hid++, x, zz, at, { herd: true, fill: true }); i++;
    }
  }
  // ---- what lives in the water (world.js defs with water: 'fish'): in the deep of the rivers and lakes, spread along them
  // and clear of the bridges. A stream of their own, after everything else, so nothing on the land moves.
  const fish = out.water ? W.MONSTERS.filter(m => m.water === 'fish' && m.rank === 'normal' && (m.zone === zoneId || (m.alsoIn || []).includes(zoneId))) : [];
  if (fish.length) {
    const rw = sub('fish'), { rivers, lakes, bridges, depth } = out.water, seen = new Map(), mine = [];
    const deep = (x, zz) => Math.abs(x) < H - 24 && Math.abs(zz) < H - 24 && depth(x, zz) >= FISH_DEPTH + 0.5 && fieldFreeOfLand(out, x, zz) && !bridges.some(b => deckDistance(b, x, zz) < 7);
    const settle = (x, zz, gap) => {
      if (!deep(x, zz) || mine.some(c => Math.hypot(c.x - x, c.z - zz) < gap) || nearExit(x, zz, 40)) return;
      const L = lo + (hi - lo) * band(x, zz), near = m => Math.max(m.levels[0] - L, L - m.levels[1], 0);      // the kind for this depth of the zone, else the one met least
      const def = fish.map(m => [near(m) + (seen.get(m.id) || 0) * 0.35 + rw() * 0.3, m]).sort((a, b) => a[0] - b[0])[0][1];
      for (const m of fish) seen.set(m.id, (seen.get(m.id) || 0) * 0.8 + (m === def ? 1 : 0));
      const lv = Math.max(def.levels[0], Math.min(def.levels[1], Math.round(L + (rw() - 0.5) * 1.2))), a = rw() * 6.283, at = [{ def: def.id, level: lv, x, z: zz }];
      if (rw() < 0.45) for (let k = 0; k < 8 && at.length < 2; k++) { const mx = x + Math.cos(a + k * 0.785) * 2.6, mz = zz + Math.sin(a + k * 0.785) * 2.6; if (deep(mx, mz)) at.push({ def: def.id, level: lv, x: mx, z: mz }); }
      mine.push(addCamp(40000 + mine.length, x, zz, at, { fill: true, water: true, eye: EYES.wild }));
    };
    for (const l of lakes) for (let k = 0; k < 40; k++) { const a = rw() * 6.283, d = Math.sqrt(rw()) * l.r; settle(l.x + Math.cos(a) * d, l.z + Math.sin(a) * d, 17); }
    for (const rv of rivers) for (let i = 1 + Math.floor(rw() * 4); i < rv.pts.length; i += 2) { const [x, zz, hw] = rv.pts[i], a = rw() * 6.283, d = rw() * Math.max(0, hw - FISH_DEPTH - 0.8); settle(x + Math.cos(a) * d, zz + Math.sin(a) * d, 30 + rw() * 14); }
    // a rare of the water in a few zones (js/world-water.js), like the two of the land above
    if (WATER_RARES[zoneId]) {
      const [id, name] = WATER_RARES[zoneId], def = W.MONSTER[id], spots = [], pts = [...lakes.map(l => [l.x, l.z]), ...rivers.flatMap(r => r.pts)];
      for (let k = 0; k < 600 && spots.length < RARE_SPOTS; k++) { const [x, zz] = pts[Math.floor(rw() * pts.length)]; if (deep(x, zz) && !nearExit(x, zz, 60) && mine.every(c => Math.hypot(c.x - x, c.z - zz) >= 12) && spots.every(([sx, sz]) => Math.hypot(sx - x, sz - zz) > 90)) spots.push([x, zz]); }
      if (spots.length) out.rares.push({ id: `${zoneId}:rarewater`, def: id, name, level: Math.min(W.MAX_LEVEL, def.levels[1] + 1), spots, water: true });
    }
  }
  // a fourth in a ring of three used to stand inside the first: it takes the middle
  for (const c of out.camps) c.members.forEach((m, i) => { if (c.members.some((o, j) => j < i && Math.hypot(o.x - m.x, o.z - m.z) < 0.3) && fieldFree(out, c.x, c.z, 0.6) && !c.members.some(o => o !== m && Math.hypot(o.x - c.x, o.z - c.z) < 1)) { m.x = c.x; m.z = c.z; } });
  if (SG) {      // the keep, where the warbands gather and how they come, and the two that walk the roads (docs/SIEGE.md)
    const of = f => Object.values(W.MONSTER).filter(m => m.zone === zoneId && f(m)), guards = of(m => m.guard), big = of(m => m.roams);
    if (guards.length) SG.plan.guards.forEach((g, i) => { g.def = guards[i % guards.length].id; });
    const path = Siege.warPath(SG, SG.road);
    out.arrive = [...Siege.ARRIVE]; out.ground = Siege.SIEGE_LAYOUT[zoneId].ground;
    out.siege = { portal: { ...Siege.PORTAL_AT }, keep: SG.plan, raid: { spawn: path[0], path }, lava: Siege.SIEGE_LAYOUT[zoneId].lava,
      bosses: Siege.rounds(SG, out.roads, out.pois, Math.max(2, big.length)).map((p, i) => ({ def: big[i]?.id || null, x: p[0][0], z: p[0][1], path: p })) };
  }
  if (zoneId === 'middling_wood') {      // the great portal, and its clerk to the right of it
    const p = out.siegePortal = { ...SIEGE_PORTAL }, s = Math.sin(p.rot), c = Math.cos(p.rot), n = SIEGE_NPCS.find(n => n.spot === 'portal');
    out.npcs.push({ id: n.id, kind: 'giver', name: n.name, role: n.role, x: p.x + s * 5 + c * 5.5, z: p.z + c * 5 - s * 5.5 });
  }
  const strew = growWild(out, z, { sub, band, tierAt: u => tierOf(lo + (hi - lo) * u), roads, dry, memberGrid, nodeGrid, innerR, inRocks, nearGate, nearExit, shut, SG });
  raise(out);      // the hills and cliffs, last of all: they are fitted round what stands here (js/land.js)
  strew();
  zoneCache.set(zoneId, out);
  return out;
}
// Lumberjacking and wild Farming: trees to fell (z.gather.wood), root and crop patches (z.gather.crops) and wild fruit trees
// (z.gather.fruit), after everything else and each on its own random stream, so nothing above moves (the terrain the server
// mirrors, the herbs, the ore). Nobody bumps into them: like every node, and every tree of the scenery, they are no blocker.
// Trees gather where the zone's own trees are, crops by farms and their hay, fruit by both. The farther out, the higher the
// tier: by the ground's level, and every tier the zone has gets a tenth of them at least, out at its own end of the zone.
const FARMYARD = /^(haystack|hay_bale|scarecrow|well|cart|fence)$/, WALK_IN = { burnt_frame: 4.5, ruin_arch: 4, ice_arch: 4 };
// What grows and lies about in a siege zone: the best there is, unless js/world.js says otherwise.
const siegeGather = z => z.gather || Object.fromEntries(['herbs', 'wood', 'crops', 'fruit', 'ore'].map(k => [k, W.GATHER[k].filter(m => m.tier === 5).map(m => m.id)]));
// What a wild vine climbs: whatever stands there and stays (a tree may be felled, so none of those). [how far its face is from the
// middle, 1 if it has two flat faces and no more] at size 1; a rock is 1.1 across for its size (js/solids.js).
const CLIMBS = { fence: [0.11, 1], fence_chain: [0.05, 1], fence_stone: [0.28, 1], ruin_wall: [0.55, 1], gravestone: [0.2, 1], standing_stone: [0.47, 0], lamp_post: [0.12, 0], lamp_post_shadow: [0.1, 0], lamp_lot: [0.27, 0], snow_cairn: [0.63, 0], ice_spike: [0.8, 0] }, VINE = 'crop_snow_pea';
function growWild(out, z, { sub, band, tierAt, roads, dry, memberGrid, nodeGrid, innerR, inRocks, nearGate, nearExit, shut, SG }) {
  const H = out.half, km2 = ((2 * H) ** 2 - Math.PI * (innerR + 14) ** 2) / 1e6, much = (GROWS[out.theme] || [1, 1, 1]).map(v => SG ? v * Siege.SIEGE_DENSITY.wild : v), GA = SG ? siegeGather(z) : z.gather || {};
  const trees = circleGrid(16), farm = circleGrid(16), stuff = circleGrid(16);
  for (const d of out.decor) (d.type === 'tree' ? trees : stuff).add(d.x, d.z);
  for (const p of out.props) { stuff.add(p.x, p.z, WALK_IN[p.name] || 1); if (FARMYARD.test(p.name)) farm.add(p.x, p.z); }
  for (const l of out.landmarks) stuff.add(l.x, l.z, /warehouse|capital|store/.test(l.model) ? 11 : 7);
  for (const p of out.ponds) stuff.add(p.x, p.z, p.r * 1.25);
  for (const n of out.npcs) stuff.add(n.x, n.z, 4);
  for (const p of out.pois) if (p.spot) stuff.add(p.spot[0], p.spot[1], 5);
  for (const b of out.worldBosses) stuff.add(b.x, b.z, 12);
  for (const q of out.rares) for (const [x, zz] of q.spots) stuff.add(x, zz, 5);
  const count = (grid, x, zz, reach) => { let n = 0; grid.hit(x, zz, 0, (it, d) => { if (d < reach) n++; return false; }, reach); return n; };
  const near = (list, x, zz, d) => list.some(p => Math.hypot(p.x - x, p.z - zz) < d);
  const KIND = {
    tree: { list: GA.wood, road: 3.4, wet: 2.8, solid: 2, stuff: 1.8, own: 4.2, stand: [2, 3], step: [6.5, 12], places: /grove|barrow|shrine|camp/, at: 8, prof: 'lumberjacking', like: (x, zz) => 0.35 * Math.min(4, count(trees, x, zz, 16)) },
    crop: { list: GA.crops, road: 2.4, wet: 1.8, solid: 1.3, stuff: 1.2, own: 2.4, stand: [2, 3], step: [4.5, 9], places: /farmstead|mill|pond/, at: 6, prof: 'farming', like: (x, zz) => 0.6 * Math.min(3, count(farm, x, zz, 20)) },
    fruit: { list: GA.fruit, road: 3.2, wet: 2.6, solid: 2, stuff: 1.8, own: 4.2, stand: [2, 3], step: [6, 11], places: /grove|farmstead|mill/, at: 4, prof: 'farming', like: (x, zz) => 0.2 * Math.min(4, count(trees, x, zz, 16)) + 0.4 * Math.min(2, count(farm, x, zz, 20)) },
  };
  // Each vine goes to the nearest thing it can climb, one to a thing, on the side that is open and best seen from above. Where
  // there is nothing left to climb something else of its tier comes up instead: those are given back.
  function climb(vines, taken) {
    const hosts = [], left = [];
    for (const p of out.props) { const c = CLIMBS[p.name], s = p.s || 1; if (c && s > 0.6) hosts.push({ x: p.x, z: p.z, rot: p.rot || 0, s, name: p.name, r: c[0] * s, flat: c[1] }); }
    for (const d of out.decor) if (d.type === 'rock') hosts.push({ x: d.x, z: d.z, rot: 0, s: d.s, name: 'rock', r: 1.1 * d.s, flat: 0 });
    const open = (h, x, zz) => Math.abs(x) < H - 12 && Math.abs(zz) < H - 12 && Math.hypot(x, zz) >= innerR + 14 && memberGrid.nearest(x, zz, 6) >= 6 && !roads.on(x, zz, 1.2) && !nearExit(x, zz, 14) && !near(out.dungeons, x, zz, 14)
      && !nearGate(x, zz, 18) && !shut(x, zz) && !trees.hit(x, zz, 2.1) && dry(x, zz, 1.2) && fieldFree(out, x, zz, 0.35) && walkable(x, zz) && taken.nearest(x, zz, APART) >= APART && !moved.some(n => n.kind !== 'crop' && Math.hypot(n.x - x, n.z - zz) < 5) && nodeGrid.nearest(x, zz, 5) >= 5
      && !stuff.hit(x, zz, 0, (it, d) => Math.hypot(it.x - h.x, it.z - h.z) > 0.1 && d < (it.r > 1 ? it.r + 0.4 : 1), 14);
    const place = h => {
      const turns = h.flat ? [h.rot, h.rot + Math.PI] : [0, 1, -1, 2, -2, 3, -3].map(k => Math.PI / 4 + k * 0.55);      // (the way a face looks: sin, cos)
      const seen = a => Math.sin(a) + Math.cos(a); turns.sort((a, b) => seen(b) - seen(a));
      for (const a of turns) if (seen(a) > -0.3) for (let d = h.r + 0.5; d < h.r + (h.flat ? 1.9 : 1.2); d += 0.3) { const x = h.x + Math.sin(a) * d, zz = h.z + Math.cos(a) * d; if (open(h, x, zz)) return { x, z: zz, a }; }      // (beside it: some take more room than they fill)
      return null;
    };
    for (const m of vines) {
      let at = null, host = null;
      hosts.sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z));
      for (let i = 0; i < hosts.length && !at; i++) if ((at = place(hosts[i]))) host = hosts.splice(i, 1)[0];
      if (at) { m.x = at.x; m.z = at.z; moved.push(m); m.on = { x: host.x, z: host.z, rot: host.rot, s: host.s, name: host.name, a: at.a, flat: !!host.flat }; } else { m.mat = GA.crops.find(id => id !== VINE && MATERIALS[id].tier === m.tier) || m.mat; m.name = wildName('crop', m.mat); left.push(m); continue; }
      taken.add(m.x, m.z);
    }
    return left;
  }
  // What came up by itself does not stand in beds: once the hills are there (they are fitted round the first planting, and the
  // server has them too: tools/gen-land.mjs, out.sown) one of each stand stays and the rest are strewn round about it, APART or
  // more from the next, where you can walk to from where it stood.
  const loose = [], moved = []; let walls = null;
  const cut = (x, zz) => { walls ||= (() => { const g = circleGrid(16); for (const b of out.land?.walls || []) g.add(b.x, b.z, Math.hypot(b.hw, b.hd) + 1.3, { b }); return g; })(); return walls.hit(x, zz, 0, it => boxDistance(it.b, x, zz) < 1.3, 0); };
  const walk = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.8); for (let i = 1; i <= n; i++) if (cut(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false; return true; };
  let sown = null; const walkable = (x, zz) => !!sown.hit(x, zz, 0, (it, d) => d < 60 && walk(it.x, it.z, x, zz), 60);
  function strew() {
    Object.defineProperty(out, 'sown', { value: out.nodes.map(n => ({ kind: n.kind, x: n.x, z: n.z })) });      // (not part of what a zone is)
    sown = circleGrid(32); for (const n of out.nodes) sown.add(n.x, n.z);
    for (const { kind, ok, from, to } of loose) {
      const list = out.nodes.slice(from, to), r = sub('strewn-' + kind), taken = circleGrid(16), move = [], vines = [];
      for (const n of list) if (n.mat === VINE) vines.push(n); else if (taken.nearest(n.x, n.z, APART) >= APART) taken.add(n.x, n.z); else move.push(n);
      const place = n => {
        const { x: ox, z: oz } = n; let done = false;
        for (let k = 0; k < 900 && !done; k++) {
          const a = r() * Math.PI * 2, d = APART + r() * (28 + k * 0.6), x = ox + Math.cos(a) * d, zz = oz + Math.sin(a) * d;
          if (ok(x, zz) && taken.nearest(x, zz, APART) >= APART && !cut(x, zz) && !moved.some(m => Math.hypot(m.x - x, m.z - zz) < 5) && walk(ox, oz, x, zz)) { n.x = x; n.z = zz; moved.push(n); done = true; }
        }
        taken.add(n.x, n.z);
      };
      move.forEach(place); climb(vines, taken).forEach(place);
    }
  }
  Object.entries(KIND).forEach(([kind, K], ki) => {
    if (!K.list?.length) return;
    const r = sub('wild-' + kind), want = Math.round(WILD[kind] * much[ki] * km2), made = [], stands = circleGrid(32);
    const ok = (x, zz) => Math.abs(x) < H - 12 && Math.abs(zz) < H - 12 && Math.hypot(x, zz) >= innerR + 14 && memberGrid.nearest(x, zz, 7) >= 7 && nodeGrid.nearest(x, zz, 5) >= 5 && !roads.on(x, zz, K.road) && !nearExit(x, zz, 14) && !near(out.dungeons, x, zz, 14)
      && !inRocks(x, zz, 5) && !nearGate(x, zz, 18) && !shut(x, zz) && !trees.hit(x, zz, K.own) && !stuff.hit(x, zz, K.stuff) && dry(x, zz, K.wet) && fieldFree(out, x, zz, K.solid);
    // a stand: one and its neighbours a few steps on. One that would stand alone is not planted.
    const plant = (x, zz) => {
      const at = [[x, zz]], n = K.stand[0] + Math.floor(r() * (K.stand[1] - K.stand[0] + 1)), pick = r();
      for (let k = 0; k < 24 && at.length < n; k++) {
        const [ax, az] = at[Math.floor(r() * at.length)], a = r() * Math.PI * 2, d = K.step[0] + r() * (K.step[1] - K.step[0]), nx = ax + Math.cos(a) * d, nz = az + Math.sin(a) * d;
        if (ok(nx, nz) && at.every(([px, pz]) => Math.hypot(px - nx, pz - nz) >= K.step[0])) at.push([nx, nz]);
      }
      if (at.length < 2) return false;
      stands.add(x, zz);
      for (const [px, pz] of at) { made.push({ x: px, z: pz, u: band(px, pz), pick }); nodeGrid.add(px, pz); }
      return true;
    };
    for (const p of out.pois) if (K.places.test(p.kind)) for (let k = 0, n0 = made.length; k < 60 && made.length < n0 + K.at; k++) { const a = r() * Math.PI * 2, d = 6 + r() * (p.r + 12), x = p.x + Math.cos(a) * d, zz = p.z + Math.sin(a) * d; if (ok(x, zz)) plant(x, zz); }
    for (let i = 0; made.length < want && i < want * 2; i++) {
      let best = null, bs = -1;
      for (let k = 0, got = 0; k < 60 && got < 7; k++) {
        const x = (r() * 2 - 1) * (H - 14), zz = (r() * 2 - 1) * (H - 14);
        if (!ok(x, zz)) continue;
        got++;
        const s = stands.nearest(x, zz, 120) * (1 + K.like(x, zz)); if (s > bs) { bs = s; best = [x, zz]; }
      }
      if (best) plant(best[0], best[1]);
    }
    // the tier: where the ground's level says, the zone's lowest nearest its easy end
    const tiers = [...new Set(K.list.map(id => MATERIALS[id].tier))].sort((a, b) => a - b), least = Math.floor(made.length / 10), byU = [...made].sort((a, b) => a.u - b.u);
    tiers.forEach((t, i) => {
      let to = i === tiers.length - 1 ? byU.length : byU.findIndex(m => tierAt(m.u) > t); if (to < 0) to = byU.length;
      to = Math.min(Math.max(to, (i + 1) * least), byU.length - (tiers.length - 1 - i) * least);
      for (let k = i * least; k < to; k++) byU[k].tier ??= t;
    });
    for (const m of made) {
      const ids = K.list.filter(id => MATERIALS[id].tier === m.tier), mat = ids[Math.floor(m.pick * ids.length)];
      out.nodes.push({ id: 'node:' + out.nodes.length, kind, mat, tier: m.tier, x: m.x, z: m.z, name: wildName(kind, mat), prof: K.prof });
    }
    if (kind !== 'tree') loose.push({ kind, ok, from: out.nodes.length - made.length, to: out.nodes.length });
  });
  return strew;
}
// The monster level around (x, z): the level of the nearest ordinary camp (for tools and the map).
export function zoneLevelAt(zone, x, zz) {
  const camps = zone.camps.filter(c => !c.champion && !c.starter && !c.herd && !c.water);
  let best = null, bd = Infinity;
  for (const c of camps) { const d = Math.hypot(c.x - x, c.z - zz); if (d < bd) { bd = d; best = c; } }
  return best ? best.members[0].level : zone.levels[0];
}

// ------------------------------------------------------------------ scenery layout (drawn by js/scenery.js)
// What stands where in a field beyond the gameplay objects: the roads from the plaza to every exit and dungeon,
// ponds, the capital or warehouse landmark, set dressing for the zone's theme and fence runs. Everything solid
// adds a blocker, and nothing is placed on a camp, node, NPC, exit or road. Seeded by zone id like the rest.
// Set counts are per 120 m of old field: the wilds get WILD_SETS times as many, and each place its own kit.
const WILD_SETS = 5;
const T = (theme, set = {}, o = {}) => ({ theme, set, ponds: 0, fences: 0, fence: 'fence', ...o });

export const ZONE_LAYOUT = {
  furrowfield: T('farm', { windmill: 1, haystack: 5, hay_bale: 7, scarecrow: 3, cart: 2, well: 1, crates: 2 }, { fences: 6, ponds: 1 }),
  millbrook_downs: T('downs', { windmill: 2, hay_bale: 4, cart: 1, well: 1, log: 3, stump: 4 }, { ponds: 4, fences: 2 }),
  scarecrow_ridge: T('ridge', { shrine: 4, scarecrow: 6, standing_stone: 3, haystack: 2, tent: 1, campfire: 1 }, { fences: 2 }),
  gillshade_glen: T('glowwood', { log: 4, stump: 3, standing_stone: 2, crates: 1 }, { ponds: 1 }),
  puffcap_thicket: T('thicket', { log: 5, stump: 4, tent: 1, campfire: 1 }),
  mycelmere_bog: T('bog', { log: 4, stump: 3, wreck: 1, crates: 1 }, { ponds: 7 }),
  tinker_terraces: T('terraces', { chimney_stack: 5, boiler: 5, pipe_run: 9, cog_pile: 6, workbench: 4, pipe_vent: 6, gear_half: 3, crates: 3, barrels: 2, minecart: 2, rail: 3 }, { fences: 7, fence: 'terrace_wall', ponds: 1 }),
  slagstep_pass: T('slag', { slag_heap: 7, pipe_vent: 3, minecart: 3, gear_half: 2, crates: 2, chimney_stack: 2, pipe_run: 3, cog_pile: 2 }),
  whistling_shafts: T('mines', { mine_frame: 3, minecart: 4, slag_heap: 3, crates: 3, barrels: 2, tent: 1, campfire: 1 }),
  foothill_lots: T('lots', { pallet: 8, shop_cart: 6, traffic_cone: 10, crates: 4, lamp_lot: 8 }, { fences: 7, fence: 'fence_chain' }),
  tuskgrass_plains: T('steppe', { totem: 4, tent: 4, campfire: 2, bones: 4, standing_stone: 2 }, { ponds: 1 }),
  truffle_barrows: T('barrows', { mound: 4, standing_stone: 7, totem: 2, bones: 3, log: 2 }),
  thornback_mesa: T('mesa', { rock_spire: 8, bones: 6, tent: 2, campfire: 1, totem: 2 }),
  dewdrop_isle: T('isle', { tidepool: 6, lamp_post_fae: 6, crates: 2, barrels: 1 }, { ponds: 1 }),
  moonpetal_isle: T('moonisle', { wreck: 3, tidepool: 3, lamp_post_fae: 6, standing_stone: 3, crates: 2 }, { ponds: 1 }),
  tidewick_reef: T('reef', { tidepool: 8, wreck: 2, lamp_post_fae: 4 }, { ponds: 4 }),
  middling_wood: T('wood', { log: 6, stump: 6, standing_stone: 3, cart: 1, tent: 1, campfire: 1 }, { ponds: 1 }),
  greying_fields: T('grey', { scarecrow: 4, haystack: 3, hay_bale: 4, cart: 1, ruin_wall: 2, gravestone: 5 }, { fences: 4 }),
  the_tollroad: T('tollroad', { toll_tower: 3, crates: 4, barrels: 3, cart: 3, tent: 2, campfire: 1 }, { fences: 3, fence: 'fence_stone' }),
  haggler_flats: T('salt', { salt_crystal: 12, wreck: 2, crates: 3, barrels: 2, tent: 2, bones: 3 }, { ponds: 2 }),
  wilted_orchard: T('orchard', { crypt: 3, gravestone: 14, cart: 1, hay_bale: 2, ruin_wall: 1 }, { fences: 4 }),
  rimefrost_hollows: T('frost', { ice_spike: 7, ice_chunk: 6, snow_cairn: 6, ice_arch: 3, snowman: 3, frozen_crate: 3, log: 4, stump: 4, tent: 2, campfire: 2 }, { ponds: 3, fences: 3 }),
  icebox_steppe: T('icebox', { frozen_crate: 10, freezer_chest: 8, frost_banner: 7, ice_spike: 8, ice_chunk: 6, snow_cairn: 4, pallet: 4, crates: 3, shop_cart: 4 }, { ponds: 2, fences: 3, fence: 'fence_chain' }),
  coldstore_peaks: T('glacier', { ice_spike: 12, ice_chunk: 8, ice_arch: 5, frost_banner: 8, freezer_chest: 4, snow_cairn: 6, frozen_crate: 4, standing_stone: 3 }, { ponds: 2 }),
  dustmarket_ruins: T('ruins', { ruin_wall: 8, ruin_column: 9, ruin_arch: 4, ruin_stall: 6, crates: 2 }),
  markdown_mire: T('mire', { ruin_stall: 6, ruin_column: 4, ruin_wall: 3, log: 3, wreck: 1 }, { ponds: 7 }),
  ashen_outlet: T('ash', { burnt_frame: 7, slag_heap: 4, pallet: 4, crates: 3, barrels: 2 }),
  vanishing_quarter: T('shadow', { shadow_house: 7, lamp_post_shadow: 10, ruin_wall: 2, crates: 2 }, { fences: 2, fence: 'fence_stone' }),
  grimstock_crater: T('crater', { tree_crystal: 10, glass_shards: 16, slag_heap: 3 }),
  the_endcap: T('megastore', { lamp_lot: 10, shop_cart: 12, traffic_cone: 12, pallet: 6, crates: 3 }, { fences: 6, fence: 'fence_chain' }),
};
// What stands round a wayside hub's trodden plaza (a capital gets market stalls instead), by theme.
const HUB_KIT = {
  default: ['tent', 'campfire', 'crates', 'barrels', 'cart', 'signpost', 'tent', 'bench'],
  farm: ['cart', 'haystack', 'crates', 'barrels', 'well', 'bench'], downs: ['well', 'cart', 'crates', 'barrels', 'tent', 'campfire', 'bench', 'hay_bale'],
  terraces: ['boiler', 'workbench', 'cog_pile', 'crates', 'barrels', 'pipe_vent', 'chimney_stack'], slag: ['minecart', 'crates', 'barrels', 'pipe_vent', 'tent', 'campfire'], mines: ['minecart', 'crates', 'barrels', 'tent', 'campfire', 'mine_frame'],
  lots: ['pallet', 'pallet', 'crates', 'shop_cart', 'traffic_cone', 'traffic_cone', 'shop_cart', 'pallet'], megastore: ['pallet', 'shop_cart', 'crates', 'shop_cart', 'traffic_cone', 'traffic_cone', 'pallet', 'shop_cart'],
  isle: ['crates', 'barrels', 'tidepool', 'bench', 'cart'], moonisle: ['crates', 'barrels', 'standing_stone', 'bench', 'tent', 'campfire'], reef: ['crates', 'barrels', 'tidepool', 'tent', 'campfire', 'wreck'],
  salt: ['tent', 'campfire', 'crates', 'barrels', 'cart', 'salt_crystal', 'tent'], ruins: ['ruin_column', 'ruin_wall', 'ruin_stall', 'crates', 'campfire', 'ruin_column', 'tent', 'ruin_arch'],
  mire: ['ruin_stall', 'crates', 'barrels', 'campfire', 'tent', 'ruin_column'], ash: ['burnt_frame', 'crates', 'barrels', 'campfire', 'tent', 'pallet'], shadow: ['shadow_house', 'crates', 'shadow_house', 'barrels', 'ruin_wall', 'shadow_house'],
  crater: ['tree_crystal', 'crates', 'campfire', 'tent', 'glass_shards', 'tree_crystal'], frost: ['tent', 'campfire', 'crates', 'barrels', 'snow_cairn', 'tent', 'log', 'snowman'], icebox: ['freezer_chest', 'frozen_crate', 'tent', 'campfire', 'frost_banner', 'barrels', 'pallet', 'frost_banner'],
  glacier: ['tent', 'campfire', 'crates', 'frost_banner', 'snow_cairn', 'tent', 'freezer_chest', 'frost_banner'], orchard: ['cart', 'crates', 'barrels', 'gravestone', 'tent', 'campfire', 'hay_bale'], grey: ['cart', 'crates', 'barrels', 'tent', 'campfire', 'scarecrow', 'hay_bale'],
  tollroad: ['toll_tower', 'crates', 'barrels', 'cart', 'tent', 'campfire', 'bench'], steppe: ['tent', 'campfire', 'totem', 'tent', 'crates', 'bones'], barrows: ['standing_stone', 'tent', 'campfire', 'crates', 'totem', 'standing_stone'],
  mesa: ['tent', 'campfire', 'totem', 'crates', 'barrels', 'bones', 'tent'], ridge: ['shrine', 'tent', 'campfire', 'crates', 'scarecrow', 'haystack'],
};
// A capital is its race's own: the store behind the stall, the houses round the back of the plaza, the market
// stalls, the lamps on the plaza's edge and what else stands about. (Brindlemarket's corner of the Middling Wood
// has no race: it keeps the town's own red-roofed store and striped stalls.)
export const RACE_KIT = {
  hearthfolk: { store: 'bld_store_hearthfolk', house: 'bld_house_hearthfolk', stalls: ['stall_a', 'stall_c', 'stall_b'], lamp: 'lamp_post', kit: ['well', 'cart', 'haystack', 'barrels', 'bench', 'bench', 'crates', 'scarecrow'] },
  mosskin: { store: 'bld_store_mosskin', house: 'bld_house_mosskin', stalls: ['stall_moss', 'stall_moss', 'stall_moss'], lamp: 'lamp_post_moss', kit: ['well', 'log', 'stump', 'crates', 'barrels', 'standing_stone', 'stump', 'log'] },
  brassborn: { store: 'bld_store_brassborn', house: 'bld_house_brassborn', stalls: ['stall_brass', 'stall_brass', 'stall_brass'], lamp: 'lamp_post_brass', kit: ['boiler', 'cog_pile', 'workbench', 'pipe_vent', 'crates', 'barrels', 'chimney_stack', 'bench'] },
  tuskling: { store: 'bld_store_tuskling', house: 'bld_house_tuskling', stalls: ['stall_tusk', 'stall_tusk', 'stall_tusk'], lamp: 'lamp_post_tusk', kit: ['totem', 'campfire', 'tent', 'bones', 'crates', 'barrels', 'totem', 'standing_stone'] },
  glimmerfae: { store: 'bld_store_glimmerfae', house: 'bld_house_glimmerfae', stalls: ['stall_fae', 'stall_fae', 'stall_fae'], lamp: 'lamp_post_fae', kit: ['well', 'tidepool', 'crates', 'barrels', 'bench', 'buoy', 'bench'] },
};
// How much room each set piece takes (blocker radius; 0 = you can walk through it).
const PIECE_R = { windmill: 3.0, haystack: 1.4, hay_bale: 0.9, scarecrow: 0.4, cart: 1.3, well: 1.4, crates: 1.0, barrels: 0.9, tent: 1.8, campfire: 0.6,
  totem: 0.5, standing_stone: 0.6, gravestone: 0.45, crypt: 2.5, shrine: 1.3, ruin_column: 0.6, ruin_wall: 1.5, ruin_arch: 0, ruin_stall: 1.3, mound: 3.6,
  pipe_vent: 0.5, gear_half: 1.3, minecart: 0.9, mine_frame: 2.4, toll_tower: 2.2, burnt_frame: 0, shadow_house: 2.6, shop_cart: 0, traffic_cone: 0, pallet: 0.9,
  wreck: 1.2, tidepool: 1.5, slag_heap: 1.8, ice_spike: 0.9, ice_chunk: 1.0, salt_crystal: 0.6, glass_shards: 0.5, tree_crystal: 0.7, rock_spire: 1.9,
  bench: 0.7, bones: 0, log: 0.9, stump: 0.45, lamp_lot: 0.3, lamp_post: 0.2, lamp_post_fae: 0.2, lamp_post_shadow: 0.2, stall_a: 1.5, stall_b: 1.5, stall_c: 1.5, signpost: 0.2,
  stall_moss: 1.5, stall_brass: 1.5, stall_tusk: 1.5, stall_fae: 1.5, lamp_post_moss: 0.2, lamp_post_brass: 0.2, lamp_post_tusk: 0.2, buoy: 0.4, rail: 0,
  terrace_wall: 1.0, pipe_run: 1.5, boiler: 1.1, cog_pile: 0.9, chimney_stack: 0.8, workbench: 1.0, frozen_crate: 1.0, freezer_chest: 1.1, snow_cairn: 0.8, frost_banner: 0.3, ice_arch: 2.0, snowman: 0.5 };
// Landmark footprints: circles [x, z, r] in the model's own space (front is +z).
const FOOTPRINT = {
  town_store: [[0, 0, 4.2]], bld_store_hearthfolk: [[-1.6, 0, 3.4], [1.9, 0, 3.4]], bld_store_mosskin: [[0, 0, 3.9]], bld_store_brassborn: [[-1.6, 0, 3.4], [1.9, 0, 3.4]], bld_store_tuskling: [[0, 0, 3.8], [-2.6, 3.6, 1.3], [3.6, 3.4, 0.6]],
  bld_store_glimmerfae: [[0, 0, 4.2]], bld_house_hearthfolk: [[0, 0, 2.6]], bld_house_mosskin: [[0, 0, 2.2]], bld_house_brassborn: [[0, 0, 2.6]], bld_house_tuskling: [[0, 0, 2.4]], bld_house_glimmerfae: [[0, 0, 2.2], [0, 2.8, 0.7]],
  bld_capital_hearthfolk: [[-5, 0, 3], [-0.6, 0, 3.4], [4.2, 0, 3.6]], bld_capital_mosskin: [[0, 0, 2.7]],
  bld_capital_brassborn: [[-2.6, 0.2, 3.8], [2.6, 0.2, 3.8]], bld_capital_tuskling: [[-3, 0, 3.1], [3, 0, 3.1], [4.6, 5.2, 2.5], [-4.4, 4.6, 0.6]],
  bld_capital_glimmerfae: [[0, 0, 5.6]], bld_vane_warehouse: [[-3.2, 0, 4.6], [3.2, 0, 4.6]], dun_entrance: [[0, -2.4, 3.4]], crypt: [[0, 0, 3.6]],
  town_gate: [[-5, 0, 2.6], [5, 0, 2.6]],
};
const DUN_ENTRANCE = { dun_ember_warehouse: 'bld_vane_warehouse', raid_grand_closing: 'bld_vane_warehouse', dun_bone_pantry: 'crypt' };
const rotXZ = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];

// What each kind of named place (world.js ZONE_POIS) is built from: [piece, count] round its middle; house: the
// region's race house stands there; warehouse: a Vane warehouse; pond: a big pond in the middle; fences: runs.
const POI_KIT = {
  mill: { set: [['windmill', 1], ['hay_bale', 4], ['cart', 1], ['crates', 2], ['barrels', 1], ['well', 1]], fences: 1 },
  farmstead: { set: [['haystack', 2], ['hay_bale', 3], ['cart', 1], ['well', 1], ['scarecrow', 2], ['crates', 1]], house: true, fences: 3 },
  shrine: { set: [['shrine', 1], ['standing_stone', 5], ['totem', 1], ['campfire', 1]] },
  pond: { set: [['log', 3], ['stump', 3], ['standing_stone', 1]], pond: true },
  camp: { set: [['tent', 4], ['campfire', 2], ['crates', 3], ['barrels', 2], ['cart', 1], ['log', 2]] },
  grove: { set: [['log', 4], ['stump', 5], ['standing_stone', 1]], trees: 18 },
  barrow: { set: [['mound', 3], ['standing_stone', 4], ['bones', 2], ['totem', 1]] },
  spires: { set: [['rock_spire', 5], ['bones', 3], ['totem', 1]] },
  ruin: { set: [['ruin_wall', 5], ['ruin_column', 5], ['ruin_arch', 2], ['crates', 1]] },
  wreck: { set: [['wreck', 2], ['crates', 3], ['barrels', 2], ['tidepool', 1]] },
  works: { set: [['boiler', 3], ['chimney_stack', 2], ['pipe_run', 2], ['cog_pile', 3], ['workbench', 2], ['pipe_vent', 3], ['gear_half', 1]], fences: 1, fence: 'terrace_wall' },
  lot: { set: [['pallet', 5], ['shop_cart', 3], ['traffic_cone', 6], ['lamp_lot', 3], ['crates', 2]], fences: 2, fence: 'fence_chain' },
  mine: { set: [['mine_frame', 1], ['minecart', 3], ['slag_heap', 2], ['crates', 2], ['barrels', 1], ['rail', 3]] },
  burnt: { set: [['burnt_frame', 3], ['slag_heap', 3], ['pallet', 2], ['crates', 1]] },
  tollfort: { set: [['toll_tower', 1], ['crates', 3], ['barrels', 2], ['cart', 1], ['tent', 1], ['campfire', 1]], fences: 2, fence: 'fence_stone' },
  pools: { set: [['tidepool', 6], ['lamp_post_fae', 2], ['wreck', 1]] },
  saltworks: { set: [['salt_crystal', 8], ['crates', 2], ['barrels', 1], ['tent', 1]] },
  market: { set: [['ruin_stall', 5], ['ruin_column', 2], ['crates', 3], ['barrels', 1]] },
  graveyard: { set: [['gravestone', 12], ['crypt', 1], ['ruin_wall', 1]], fences: 2, fence: 'fence_stone' },
  icefield: { set: [['ice_spike', 5], ['ice_chunk', 4], ['snow_cairn', 2], ['ice_arch', 1]] },
  depot: { set: [['frozen_crate', 5], ['freezer_chest', 4], ['frost_banner', 3], ['pallet', 2]], fences: 1, fence: 'fence_chain' },
  warehouse: { set: [['pallet', 4], ['crates', 3], ['barrels', 2], ['shop_cart', 2]], warehouse: true },
  shadow: { set: [['shadow_house', 4], ['lamp_post_shadow', 4], ['ruin_wall', 1]] },
  crystal: { set: [['tree_crystal', 5], ['glass_shards', 7], ['slag_heap', 1]] },
};
// A quick-and-cheap match from a field theme to the region race whose house stands at its farms.
const REGION_RACE = Object.fromEntries(W.REGIONS.filter(x => x.home).map(x => [x.id, x.home]));

function* dress(out, zoneId, z, { roads, memberGrid, nodeGrid, city, capital, sub, SG }) {
  const L = SG ? Siege.SIEGE_LAYOUT[zoneId] : ZONE_LAYOUT[zoneId] || T('wood');
  const H = out.half, r = rng(hashStr(zoneId) * 3 + 991);
  out.theme = L.theme; out.ponds = []; out.props = []; out.landmarks = []; out.bays = [];
  const keepGrid = circleGrid(16);                  // circles nothing solid may overlap
  const solid = [];                                 // blockers this pass adds
  const hold = (x, zz, rad) => keepGrid.add(x, zz, rad);
  hold(0, 0, PLAZA_R + 1);
  if (SG) { hold(SG.x, SG.z, SG.R); if (SG.front) hold(SG.front.x, SG.front.z, SG.front.r); hold(...SG.spawn, 18); hold(Siege.PORTAL_AT.x, Siege.PORTAL_AT.z, 9); }
  if (capital) hold(0, 0, CAPITAL_R + 4);            // the city keeps its own ground (js/city.js)
  for (const e of out.exits) hold(e.x, e.z, 5.5);
  for (const d of out.dungeons) hold(d.x, d.z, 4);
  for (const n of out.npcs) hold(n.x, n.z, 2.4);
  for (const c of out.camps) for (const m of c.members) hold(m.x, m.z, 3.6);
  for (const n of out.nodes) hold(n.x, n.z, 2.2);
  if (out.twoRocks) hold(out.twoRocks.center[0], out.twoRocks.center[1], out.twoRocks.radius + 1);
  const free = (x, zz, rad) => Math.abs(x) <= H - 3 - rad && Math.abs(zz) <= H - 3 - rad && !keepGrid.hit(x, zz, rad);
  const block = (x, zz, rad) => { if (rad > 0) { solid.push({ x, z: zz, r: rad }); } hold(x, zz, Math.max(rad, 0.6) + 0.4); };
  // the water, its banks and the ways onto its bridges
  if (out.water) {
    for (const rv of out.water.rivers) for (const [x, zz, hw] of rv.pts) hold(x, zz, hw + 1.6);
    for (const l of out.water.lakes) hold(l.x, l.z, l.r * 1.24 + 1);
    for (const b of out.water.bridges) for (let t = -b.len / 2 - 7; t <= b.len / 2 + 7; t += 2) hold(b.x + b.ux * t, b.z + b.uz * t, b.w / 2 + 1);
  }
  // roads: every point of every road is kept clear
  for (const rd of out.roads) for (const p of rd.pts) hold(p[0], p[1], rd.w / 2 + 0.5);
  for (const e of out.exits) if (e.kind === 'ferry') out.bays.push({ x: e.x + e.out[0] * 19, z: e.z + e.out[1] * 19, r: 17, exit: e.id });
  // rocks that ended up on a road move out of the game (a boulder in the road is no fun)
  const onSpawn = (x, zz, rad) => memberGrid.nearest(x, zz, rad + 1) < rad + 1 || nodeGrid.nearest(x, zz, rad + 1) < rad + 1;
  out.decor = out.decor.filter(d => !(d.type === 'rock' && (roads.on(d.x, d.z, 1.1 * d.s) || onSpawn(d.x, d.z, 1.1 * d.s))));

  yield;
  // ---- landmarks: the store behind the stall, dungeon doors, the road gate to Brindlemarket, houses and warehouses
  const place = (model, x, zz, rot, scale = 1, must = false) => {
    const fp = (FOOTPRINT[model] || []).map(([fx, fz, fr]) => { const [wx, wz] = rotXZ(fx * scale, fz * scale, rot); return [x + wx, zz + wz, fr * scale]; });
    const ok = fp.every(([cx, cz, cr]) => Math.abs(cx) < H - 3 - cr && Math.abs(cz) < H - 3 - cr && !keepGrid.hit(cx, cz, cr, (k, d) => k.r < 9 && d < k.r * 0.6 + cr, cr + 9));
    if (!ok && !must) return false;
    out.landmarks.push({ model, x, z: zz, rot, s: scale });
    if (ok) for (const [cx, cz, cr] of fp) block(cx, cz, cr); else for (const [cx, cz, cr] of fp) hold(cx, cz, cr);
    return true;
  };
  const race = out.city ? W.RACES.find(x => x.city === out.city.id)?.id : null, RK = RACE_KIT[race] || null;
  out.race = race || null;
  if (out.city && !city) {
    // Brindlemarket's corner of the Middling Wood (and a capital if js/city.js ever gives none): the store behind the stall
    const back = -(PLAZA_R + 5);
    if (RK) place(RK.store, 0, back, 0, 1, true); else place('town_store', 0, back, 0, 1, true);
    if (race) for (const [x, zz, rot] of [[-(PLAZA_R + 12), -3, Math.PI / 2], [-(PLAZA_R + 10), 12, Math.PI / 2], [PLAZA_R + 12, -8, -Math.PI / 2]]) if (place('bld_capital_' + race, x, zz, rot)) break;
    if (RK) for (let k = 0, n = 0; k < 18 && n < 6; k++) {
      const a = Math.PI * 0.75 + 0.12 + (k / 17) * (Math.PI - 0.24) + (r() - 0.5) * 0.12, d = PLAZA_R + 9 + (k % 3) * 5 + r() * 2, x = Math.cos(a) * d, zz = Math.sin(a) * d;
      if (free(x, zz, 3.6) && place(RK.house, x, zz, Math.atan2(-x, -zz) + (r() - 0.5) * 0.5)) n++;
    }
  }
  for (const d of out.dungeons) {
    const l = Math.hypot(d.x, d.z) || 1, bx = d.x / l, bz = d.z / l, rot = Math.atan2(-bx, -bz);
    const model = DUN_ENTRANCE[d.dungeon] || 'dun_entrance';
    const off = model === 'bld_vane_warehouse' ? rotXZ(2.6, -6.2, rot) : model === 'crypt' ? rotXZ(0, -5.2, rot) : rotXZ(0, -3.4, rot);
    place(model, d.x + off[0], d.z + off[1], rot, model === 'crypt' ? 1.5 : 1, true);
  }
  if (zoneId === 'middling_wood') place('town_gate', BRINDLE_EXIT[0], BRINDLE_EXIT[1] + 3.4, Math.PI, 1, true);
  const homeRace = REGION_RACE[z.region] || (/grey|wood|orchard|downs/.test(L.theme) ? 'hearthfolk' : null);
  const rpk = sub('poi-kit');
  for (const p of out.pois) {
    const K = POI_KIT[p.kind] || POI_KIT.camp;
    const spot = (rad, minD = 0, maxD = p.r) => { for (let k = 0; k < 40; k++) { const a = rpk() * Math.PI * 2, d = minD + rpk() * (maxD - minD), x = p.x + Math.cos(a) * d, zz = p.z + Math.sin(a) * d; if (free(x, zz, rad)) return [x, zz]; } return null; };
    if (K.house && homeRace) { const s = spot(5, 6, p.r * 0.7); if (s) place('bld_house_' + homeRace, s[0], s[1], Math.atan2(p.x - s[0], p.z - s[1])); }
    if (K.warehouse && !p.dungeon) { const s = spot(9, 6, p.r * 0.8); if (s) place('bld_vane_warehouse', s[0], s[1], Math.floor(rpk() * 4) * Math.PI / 2); }
    if (K.pond) for (let k = 0; k < 30; k++) {
      const R = 9 + rpk() * 6, s = spot(R + 2.5, 0, p.r * 0.6);
      if (!s) continue;
      out.ponds.push({ x: s[0], z: s[1], r: R, seed: rpk() * 100 }); block(s[0], s[1], R * 0.8); break;
    }
    for (const [name, count] of K.set) {
      const pr = PIECE_R[name] ?? 0.8;
      for (let i = 0; i < Math.round(count * 1.6); i++) {
        const sc = 0.9 + rpk() * 0.25, s = spot(Math.max(pr, 0.7) * sc + 1.0, 3, p.r + 6);
        if (!s) continue;
        const face = Math.atan2(p.x - s[0], p.z - s[1]);
        out.props.push({ name, x: s[0], z: s[1], rot: /tent|stall|cart|bench|shrine|house|frame|tower|crypt|wreck/.test(name) ? face + (rpk() - 0.5) * 0.6 : rpk() * Math.PI * 2, s: sc }); block(s[0], s[1], pr * sc);
      }
    }
    for (let i = 0; i < (K.trees || 0); i++) { const s = spot(1.5, p.r * 0.3, p.r + 18); if (s) { out.decor.push({ type: 'tree', x: s[0], z: s[1], s: 0.9 + rpk() * 0.8 }); hold(s[0], s[1], 1.2); } }
    for (let i = 0; i < (K.fences || 0); i++) fenceRun(K.fence || L.fence, () => spot(1.5, p.r * 0.5, p.r + 10));
  }
  if (L.theme === 'lots' || L.theme === 'megastore') for (let n = 0, k = 0; n < 4 && k < 120; k++) { const x = (r() * 2 - 1) * (H - 40), zz = (r() * 2 - 1) * (H - 40); if (free(x, zz, 9) && place('bld_vane_warehouse', x, zz, Math.floor(r() * 4) * Math.PI / 2)) n++; }

  yield;
  // ---- ponds out in the wilds
  for (let i = 0; i < L.ponds * 3; i++) for (let k = 0; k < 50; k++) {
    const R = 4 + r() * 6, x = (r() * 2 - 1) * (H - 20), zz = (r() * 2 - 1) * (H - 20);
    if (!free(x, zz, R + 2.5)) continue;
    out.ponds.push({ x, z: zz, r: R, seed: r() * 100 }); block(x, zz, R * 0.8); break;
  }
  yield;
  // ---- the plaza: lamps round the edge (not across a city street), market stalls and the hub's kit round it
  const lampName = RK ? RK.lamp : /isle|reef/.test(L.theme) ? 'lamp_post_fae' : L.theme === 'shadow' ? 'lamp_post_shadow' : /lots|megastore/.test(L.theme) ? 'lamp_lot' : 'lamp_post';
  const onStreet = (x, zz, pad) => !!city && city.streets.some(st => { for (let i = 1; i < st.pts.length; i++) if (segDist(x, zz, ...st.pts[i - 1], ...st.pts[i]) < st.w / 2 + pad) return true; return false; });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + 0.35, x = Math.cos(a) * (PLAZA_R + 0.4), zz = Math.sin(a) * (PLAZA_R + 0.4);
    if (roads.on(x, zz, 0.6) || onStreet(x, zz, 0.8) || out.npcs.some(n => Math.hypot(n.x - x, n.z - zz) < 1.6)) continue;
    out.props.push({ name: lampName, x, z: zz, rot: -a + Math.PI / 2, s: 1 }); solid.push({ x, z: zz, r: 0.25 });
  }
  const plazaFree = (x, zz, rad) => !keepGrid.hit(x, zz, rad, (q, d) => !(q.x === 0 && q.z === 0) && d < q.r + rad, rad + 12);
  if (out.city && !city) (RK ? RK.stalls : ['stall_a', 'stall_b', 'stall_c']).forEach((name, i) => {
    for (let k = 0; k < 70; k++) {
      const a = Math.PI * (0.55 + 0.5 * i) + (r() - 0.5) * (0.5 + k * 0.012), d = PLAZA_R + 3 + r() * (2.5 + k * 0.05), x = Math.cos(a) * d, zz = Math.sin(a) * d;
      if (!plazaFree(x, zz, 1.9)) continue;
      out.props.push({ name, x, z: zz, rot: Math.atan2(-x, -zz), s: 1 }); block(x, zz, 1.5); break;
    }
  });
  // a hub's camp: its kit in a ring round the plaza, tall things to the back (the camera looks from +x +z)
  const kit = city ? [] : RK ? RK.kit : out.city ? ['well', 'cart', 'crates', 'barrels', 'bench', 'bench'] : (HUB_KIT[L.theme] || HUB_KIT.default);
  [...kit, ...kit].forEach((name, i) => {
    const pr = PIECE_R[name] ?? 0.8, tall = pr >= 1.3 || /tent|totem|shrine|stone|column|crystal|tower|frame|house|boiler|stack|banner|cairn|scarecrow/.test(name);
    for (let k = 0; k < 40; k++) {
      const a = tall ? Math.PI * (0.55 + r() * 0.9) + Math.PI / 4 : r() * Math.PI * 2, d = PLAZA_R + 1.6 + pr + r() * 7, x = Math.cos(a) * d, zz = Math.sin(a) * d;
      if (!plazaFree(x, zz, Math.max(pr, 0.7) + 0.9)) continue;
      const face = Math.atan2(-x, -zz);
      out.props.push({ name, x, z: zz, rot: /tent|stall|cart|bench|shrine|house|frame|tower|stone/.test(name) ? face + (r() - 0.5) * 0.5 : r() * Math.PI * 2, s: 1 }); block(x, zz, pr); break;
    }
  });
  yield;
  // ---- what only a siege zone has, and first, for it is big
  if (SG) Siege.FEATURES[zoneId]((name, x, zz, rot, s) => { const pr = (PIECE_R[name] ?? 0.8) * s; if (!free(x, zz, Math.max(pr, 0.7) + 1.2)) return false; out.props.push({ name, x, z: zz, rot, s }); block(x, zz, pr); return true; }, sub('features'), H);
  yield;
  // ---- set pieces for the theme, out in the wilds
  for (const [name, count] of Object.entries(L.set)) {
    const pr = PIECE_R[name] ?? 0.8;
    for (let i = 0; i < count * WILD_SETS * (SG ? Siege.SIEGE_DENSITY.sets : 1); i++) for (let k = 0; k < 30; k++) {
      const x = (r() * 2 - 1) * (H - 7), zz = (r() * 2 - 1) * (H - 7), s = 0.9 + r() * 0.25;
      if (!free(x, zz, Math.max(pr, 0.7) * s + 1.2)) continue;
      out.props.push({ name, x, z: zz, rot: r() * Math.PI * 2, s }); block(x, zz, pr * s); break;
    }
  }
  yield;
  // ---- fence runs
  function fenceRun(name, start) {
    for (let k = 0; k < 20; k++) {
      const s0 = start(); if (!s0) continue;
      let [x, zz] = s0, a = Math.floor(r() * 4) * Math.PI / 2 + (r() - 0.5) * 0.3;
      const n = 4 + Math.floor(r() * 7), run = [];
      for (let j = 0; j < n; j++) {
        if (!free(x, zz, 1.5)) break;
        run.push([x, zz, a]);
        x += Math.cos(a) * 2; zz += Math.sin(a) * 2;
        if (j === Math.floor(n / 2) && r() < 0.5) a += (r() < 0.5 ? 1 : -1) * Math.PI / 2;      // an L-shaped corner
      }
      if (run.length < 3) continue;
      for (const [fx, fz, fa] of run) { out.props.push({ name, x: fx, z: fz, rot: -fa, s: 1 }); block(fx, fz, 1.0); }
      return true;
    }
    return false;
  }
  for (let i = 0; i < L.fences * 3; i++) fenceRun(L.fence, () => [(r() * 2 - 1) * (H - 14), (r() * 2 - 1) * (H - 14)]);
  out.keep = keepGrid.all;
  return solid;
}


// Brindlemarket's set dressing and the blockers it adds to the town (game.js townFree).
export const TOWN_SCENERY = (() => {
  const props = [], blockers = [];
  const add = (name, x, z, rot = 0, s = 1, r = PIECE_R[name] ?? 0) => { props.push({ name, x, z, rot, s }); if (r > 0) blockers.push({ x, z, r: r * s }); };
  add('well', 4.2, 3.6, 0.4, 1.1);
  add('stall_a', -11.5, -11, Math.PI / 2); add('stall_b', -11.5, -16.5, Math.PI / 2); add('stall_c', 11.5, -11, -Math.PI / 2); add('stall_a', 11.5, -16.5, -Math.PI / 2);
  add('stall_b', -12, 17.5, Math.PI * 0.25); add('cart', 12.5, 15, 2.2); add('crates', 9.6, -8.6, 0.3); add('barrels', -9.6, -8.4, 1.1);
  add('crates', -24, 2.5, 1.2); add('barrels', 24.5, 3, 0.2); add('haystack', 26, -8, 0, 0.9); add('bench', -9.4, 9.2, Math.PI / 2, 1, 0.7); add('bench', 9.4, -1.6, -Math.PI / 2, 1, 0.7);
  for (const [x, z, rot] of [[-8.8, -3.8, 0], [8.8, -3.8, Math.PI], [-8.8, 7.8, 0], [8.8, 7.8, Math.PI], [-8.8, -20, 0], [8.8, -20, Math.PI], [-8.8, 16.5, 0], [8.8, 16.5, Math.PI],
    [-15.5, -3.8, Math.PI / 2], [15.5, -3.8, Math.PI / 2], [-15.5, 7.8, -Math.PI / 2], [15.5, 7.8, -Math.PI / 2], [-27, -3.8, Math.PI / 2], [27, 7.8, -Math.PI / 2]]) add('lamp_post', x, z, rot, 1, 0.2);
  return { props, blockers, dock: { x: 33.4, z: 9, rot: Math.PI / 2 }, river: { x0: 35.5, x1: 52 } };
})();
export const TOWN_BLOCKERS = TOWN_SCENERY.blockers;

// Where you appear when you arrive from a zone (at the exit that leads back), else the plaza / the town road.
export function arrivalPoint(zone, fromZone) {
  const e = zone.exits.find(x => x.to === fromZone);
  if (e) { const l = Math.hypot(e.x, e.z) || 1; return [e.x - e.x / l * 5, e.z - e.z / l * 5]; }
  if (zone.arrive) return [...zone.arrive];
  if (zone.city) return [0, 4];
  if (zone.id === 'middling_wood') return [BRINDLE_EXIT[0], BRINDLE_EXIT[1] - 6];
  return [0, 0];
}

// Can a body stand at (x, z) in this field? Blockers (circles) and boxes go in a spatial hash the first time a
// zone is asked (and again if either list changes length), so a question touches only the cells round it.
const FREE = new WeakMap();
function freeIndex(zone) {
  const cell = 8, m = new Map(), boxes = zone.boxes || [];
  const put = (it, ex, ez) => {
    for (let i = Math.floor((it.x - ex) / cell), i1 = Math.floor((it.x + ex) / cell); i <= i1; i++) for (let j = Math.floor((it.z - ez) / cell), j1 = Math.floor((it.z + ez) / cell); j <= j1; j++) {
      const k = KEY(i, j); let a = m.get(k); if (!a) m.set(k, a = []); a.push(it);
    }
  };
  for (const b of zone.blockers) put(b, b.r, b.r);
  for (const b of boxes) { const c = Math.abs(Math.cos(b.rot || 0)), s = Math.abs(Math.sin(b.rot || 0)); put(b, c * b.hw + s * b.hd, s * b.hw + c * b.hd); }
  return { n: zone.blockers.length + boxes.length, m, cell };
}
// Nothing but water in the way of (x, z)? (what stands in the water: a landing stage, a rock)
const fieldFreeOfLand = (zone, x, z) => !zone.blockers.some(b => !b.low && Math.hypot(b.x - x, b.z - z) < b.r + 0.8) && !zone.boxes.some(b => !b.low && boxDistance(b, x, z) < 0.8);
export function fieldFree(zone, x, z, rad = 0.4) {
  if (Math.abs(x) > zone.half - rad || Math.abs(z) > zone.half - rad) return false;
  let g = FREE.get(zone);
  if (!g || g.n !== zone.blockers.length + (zone.boxes?.length || 0)) FREE.set(zone, g = freeIndex(zone));
  for (let i = Math.floor((x - rad) / g.cell), i1 = Math.floor((x + rad) / g.cell); i <= i1; i++) for (let j = Math.floor((z - rad) / g.cell), j1 = Math.floor((z + rad) / g.cell); j <= j1; j++) {
    const a = g.m.get(KEY(i, j)); if (!a) continue;
    for (const b of a) if (b.hw != null ? boxDistance(b, x, z) < rad : Math.hypot(x - b.x, z - b.z) < b.r + rad) return false;
  }
  return true;
}


// ------------------------------------------------------------------ dungeon instances

// A world.js dungeon on the tile kit: entrance, then per dungeon room an encounter room and its boss room.
// Returns the floor plus spawns [{ def, level, x, z, boss?, hp?, enrageSec? }] and the final boss id.
// Overtime (story.js DUNGEON_MODES): the same dungeon scaled to level 25 for the legendary chains. Trash is
// level 25, bosses one above, boss health is world.js's boss formula at that level, and every boss gets one
// extra mechanic it does not normally have (it enrages; if it already does, it calls for help; else it stomps).
export const OVERTIME = { level: W.MAX_LEVEL, extra: ['enrage', 'summon', 'stomp'] };
export function overtimeBoss(def, enrageSec) {
  const extra = OVERTIME.extra.find(a => !def.abilities.includes(a));
  const level = Math.max(def.levels[1], OVERTIME.level + 1);
  return { def: extra ? { ...def, abilities: [...def.abilities, extra] } : def, level, extra: extra || null,
    hp: Math.round(W.playerDps(level) * W.GROUP_DPS_FACTOR * (enrageSec || 240) * W.BOSS_HP_FRACTION) };
}
// One run of a dungeon: the layout (js/cave.js), who stands where, and the extra jobs on the board (js/dungeon-quests.js).
// The same id, seed and overtime give the same instance on every machine: a group shares one by sharing the seed.
//   spawns[i].nid = i is the monster's name on the network.
export const DUNGEON_PLAN = D => {
  const plan = [{ type: 'start', act: 0 }], n = D.rooms.length;
  D.rooms.forEach((_, i) => {
    if (i === Math.min(1, n - 1) && DUNGEON_SPECS[D.id]?.pit) plan.push({ type: 'gulf', act: i });
    plan.push({ type: 'den', act: i }, { type: i === n - 1 ? 'boss' : 'lair', act: i }, { type: 'side', act: i });
  });
  return plan;
};
export function buildDungeon(dungeonId, seed = 1, { overtime = false } = {}) {
  const D = W.DUNGEON[dungeonId];
  if (!D) throw new Error('unknown dungeon ' + dungeonId);
  const spec = { id: dungeonId, ...(DUNGEON_SPECS[dungeonId] || {}) };
  for (let k = 0; k < 24; k++) { const inst = furnish(D, spec, k ? (Math.imul(seed, 31) + k * 100003) | 0 : seed | 0, overtime); if (inst) { inst.seed = inst.floor.seed0 = seed; return inst; } }
  throw new Error(`no layout for ${dungeonId} ${seed}`);
}
function furnish(D, spec, seed, overtime) {
  const floor = Cave.generateCave(seed, spec, DUNGEON_PLAN(D)), r = rng((seed * 31 + 7) | 0), spawns = [];
  const room = (type, act) => floor.rooms.find(n => n.type === type && n.act === act);
  const pack = (ids, x, z, spread, name, extra) => ids.forEach((id, j) => {
    const def = W.MONSTER[id], lvl = def.levels[0] + Math.floor(r() * (def.levels[1] - def.levels[0] + 1)), wide = spec.wide || 1, a = j / ids.length * Math.PI * 2 + r() * 0.6 / wide / wide, d = ids.length > 1 ? spread * wide * (0.75 + r() * 0.5) : 0;      // (spec.wide: a pack that stands looser)
    const [sx, sz] = Cave.nearest(floor, x + Math.cos(a) * d, z + Math.sin(a) * d, 0.7) || [x, z];
    spawns.push({ def: id, level: overtime ? Math.max(lvl, OVERTIME.level) : lvl, x: sx, z: sz, pack: name, ...extra });
  });
  D.rooms.forEach((act, i) => {
    const den = room('den', i), last = i === D.rooms.length - 1, lair = room(last ? 'boss' : 'lair', i);
    const lists = act.encounters.map(e => e.monsters.flatMap(([id, n]) => Array(n).fill(id)));
    const spots = Cave.pickSpots(floor, lists.length, { rooms: n => n === den, clear: 1.6, apart: 6, seed: 11 + i });
    lists.forEach((ids, k) => { const p = spots[k] || { x: den.cx, z: den.cz }; pack(ids, p.x, p.z, 1.9, `${i}:${k}`); });
    const b = D.bosses.find(x => x.monster === act.boss), bdef = W.MONSTER[act.boss], ot = overtime ? overtimeBoss(bdef, b?.enrageSec) : null;
    const [bx, bz] = Cave.nearest(floor, lair.cx, lair.cz, 1.6) || [lair.cx, lair.cz];
    floor.busy.push([bx, bz, 3]);
    spawns.push({ def: act.boss, level: ot ? ot.level : bdef.levels[1], x: bx, z: bz, boss: true, hp: ot ? ot.hp : b?.hp, enrageSec: b?.enrageSec, mechanics: b?.mechanics || [], pack: `boss${i}`,
      ...(ot ? { overtimeDef: ot.def, extra: ot.extra } : {}) });
  });
  // a pack in each side room and at the far side of a pit, drawn from that act's own
  for (const n of floor.rooms) if (n.type === 'side' || n.type === 'gulf') {
    const e = r.pick(D.rooms[n.act].encounters), ids = e.monsters.flatMap(([id, c]) => Array(c).fill(id)).slice(0, 3), [p] = Cave.pickSpots(floor, 1, { rooms: q => q === n, clear: 1.4, seed: 40 + n.i });
    if (p) pack(ids, p.x, p.z, 1.6, `x${n.i}`, { extraPack: true });
  }
  for (const n of floor.rooms) if (n.type === 'side' || (n.type === 'den' && r() < 0.5)) { const [p] = Cave.pickSpots(floor, 1, { rooms: q => q === n, clear: 1.2, off: 0.35, seed: 70 + n.i }); if (p) floor.chests.push({ x: p.x, z: p.z }); }
  for (const s of spawns) floor.busy.push([s.x, s.z, 1.1]);
  if (!Cave.dressCave(floor, spec)) return null;
  floor.folk = spec.folk || 1;      // how big everybody is drawn in here; only drawn: reach, speed and room to stand are the same
  if (floor.bossAt) { const s = spawns.findLast(s => s.boss), [x, z] = Cave.nearest(floor, ...floor.bossAt, 0.9) || [s.x, s.z]; s.x = x; s.z = z; }      // (a stage may have its own mark for him: js/dungeons/bone_pantry.js)
  spawns.forEach((s, i) => { s.nid = i; });
  floor.spawns = [];
  const inst = { id: D.id, name: D.name, level: overtime ? OVERTIME.level : D.level, overtime: !!overtime, floor, spawns, finalBoss: D.rooms.at(-1).boss, exit: floor.exit, lore: D.lore, recommended: D.recommended };
  inst.quests = questsFor(inst, D);
  if (!Cave.passable(floor, spawns)) return null;      // laid out anew, from the same seed: a group still gets one dungeon
  return inst;
}

// The quest lines of a race's story the client runs: its intro, the main story Acts 1-5 and Grubb's Other Rock
// line (quests.js STORY_KINDS), in story.js order.
export function storyChainFor(race) {
  return ALL_QUESTLINES.filter(q => (q.kind === 'race_intro' && q.race === race) || q.kind === 'main' || q.kind === 'grubb');
}
