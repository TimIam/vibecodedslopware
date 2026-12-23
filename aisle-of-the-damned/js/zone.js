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
import { NPCS as STORY_NPCS, ALL_QUESTLINES } from './story.js';
import { generateFloor, canStand, TILE } from './dungeon.js';
import { DUNGEON_THEMES } from './scenery-themes.js';
import { rng, hashStr } from './rng.js';
import { FIELD_HALF, PLAZA_R, CAPITAL_R } from './scale.js';
import { buildCity } from './city.js';
import { layoutWater, waterField, deckDistance } from './water.js';
// Wild mushroom nodes as a share of a zone's herb and ore nodes (Mycology): Sporewood is thick with them.
export const MUSHROOM_SHARE = { sporewood: 0.3, elsewhere: 0.08 };

export { PLAZA_R, CAPITAL_R };
export const HALF = FIELD_HALF;             // a field spans [-HALF, HALF] on x and z
// How much of everything a field holds, per km² of field outside the plaza or city (champions: per zone).
export const DENSITY = { camps: 400, nodes: 120, decor: 240, champions: 8 };
// Rare spawns (game.js spawnRare): how many spots each rare can turn up at, and the shelf-talk its name is built from.
export const RARE_SPOTS = 3;
export const RARE_EPITHETS = ['Family-Size', 'Clearance', 'Expired', 'Bulk-Bin', 'Two-for-One', 'Price-Gouging', 'Shrink-Wrapped', 'Limited-Edition',
  'Doorbuster', 'Bargain-Bin', 'Super-Saver', 'Name-Brand', 'Last-Chance', 'Overstocked', 'Aisle-Nine', 'Manager\'s Special', 'Value-Pack', 'Discontinued'];
// Middling Wood: the Brindlemarket gate on the south edge, and the Two Rocks clearing beside the road to it. The
// rocks stay pathLength apart (Grubb's laps are tuned on that walk); the clearing round them is wider than before.
export const BRINDLE_EXIT = [0, HALF - 6];
export const TWO_ROCKS_AT = { center: [0, HALF - 130], half: W.TWO_ROCKS.props.pathLength / 2, radius: 36 };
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
function edgeToward(from, to) {
  const dx = to.pos[0] - from.pos[0], dz = to.pos[1] - from.pos[1];
  const m = Math.max(Math.abs(dx), Math.abs(dz)) || 1;
  return [dx / m * (HALF - 4), dz / m * (HALF - 4)];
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
function roadDistanceField(roads, cells = 128) {
  const cs = HALF * 2 / cells, D = new Float32Array(cells * cells).fill(1e9), at = (x, z) => [Math.floor((x + HALF) / cs), Math.floor((z + HALF) / cs)];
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
export function buildZone(zoneId) {
  if (zoneCache.has(zoneId)) return zoneCache.get(zoneId);
  const z = W.ZONE[zoneId];
  if (!z) throw new Error('unknown zone ' + zoneId);
  const H = HALF, r = rng(hashStr(zoneId) + 17);
  // each kind of thing has its own random stream, so tuning one never moves the others
  const sub = k => rng(hashStr(zoneId + ':' + k));
  const out = { id: zoneId, name: z.name, levels: z.levels, region: z.region, contested: !!z.contested, biome: z.biome, text: z.text, ground: groundColor(z),
    city: z.city ? W.CITIES.find(c => c.id === z.city) : null, hub: z.hub || null, half: H,
    exits: [], npcs: [], camps: [], nodes: [], dungeons: [], decor: [], blockers: [], boxes: [], twoRocks: null, plaza: [0, 0],
    pois: [], roads: [], cityR: 0, cityLayout: null, cityGates: [] };
  const capital = !!out.city?.race;
  const city = capital ? buildCity(out.city.id) : null;
  if (capital) { out.cityR = CAPITAL_R; out.cityLayout = city; }
  const innerR = capital ? CAPITAL_R : PLAZA_R;       // where the wilds begin
  // exits
  for (const n of z.neighbors) {
    let [x, zz] = edgeToward(z, W.ZONE[n.zone]);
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

  // ---- points of interest: spread from the plaza into the wilds, apart from each other and the exits
  const rp = sub('pois');
  const poiDefs = W.ZONE_POIS?.[zoneId] || [];
  for (const def of poiDefs) {
    let best = null, bestScore = -1;
    for (let k = 0; k < 60; k++) {
      const x = (rp() * 2 - 1) * (H - 70), zz = (rp() * 2 - 1) * (H - 70), d = Math.hypot(x, zz);
      if (d < innerR + 110 || nearExit(x, zz, 90) || inRocks(x, zz, 80) || nearGate(x, zz, 110)) continue;
      let s = Math.min(d - innerR, 260);
      for (const e of out.exits) s = Math.min(s, Math.hypot(e.x - x, e.z - zz) * 1.2);
      for (const p of out.pois) s = Math.min(s, Math.hypot(p.x - x, p.z - zz) * 0.8);
      if (s > bestScore) { bestScore = s; best = [x, zz]; }
    }
    if (!best) continue;
    const pr = def.kind === 'camp' || def.kind === 'market' || def.kind === 'shadow' ? 58 : 48;
    out.pois.push({ id: def.id, name: def.name, kind: def.kind, text: def.text, x: best[0], z: best[1], r: pr, mons: def.mons || [], dungeon: def.dungeon || null, level: null, spot: null });
  }
  // ---- plaza: quest givers, vendor, your stall (capitals and Brindlemarket's corner), story NPCs
  const givers = zoneQuestGivers(zoneId);
  givers.forEach((n, i) => { const a = (i / Math.max(1, givers.length)) * Math.PI * 2 + 0.6; out.npcs.push({ id: n.id, kind: 'giver', name: n.name, role: n.role, x: Math.cos(a) * PLAZA_R * 0.42, z: Math.sin(a) * PLAZA_R * 0.42 }); });
  if (out.city) {
    out.npcs.push({ id: 'vendor', kind: 'vendor', name: 'Pawnbroker (vendor)', x: -PLAZA_R * 0.72, z: PLAZA_R * 0.25 });
    out.npcs.push({ id: 'stall', kind: 'store', name: 'Your stall (enter your store)', x: 0, z: -PLAZA_R * 0.8 });
    out.npcs.push({ id: 'supplies', kind: 'supplies', name: 'Crafting supplies and trainer', x: PLAZA_R * 0.72, z: PLAZA_R * 0.25 });
  }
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
    if (best.gate) { const g = best.gate, l = lead(g); g.used = true; if (zoneTo) g.to.push(zoneTo); pts = [...spline([[best.x, best.z], l]), ...wander(l, [x, zz], rr, amp).slice(1)]; }
    else pts = wander([best.x, best.z], [x, zz], rr, amp);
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
  // ---- lakes, rivers and their bridges (js/water.js), before anything stands on the land. `dry` keeps things off them.
  const wtr = layoutWater({ zoneId, half: H, innerR, roads: out.roads, exits: out.exits, pois: out.pois, dungeons: out.dungeons, npcs: out.npcs.filter(n => Math.hypot(n.x, n.z) > innerR), twoRocks: TR, gate: zoneId === 'middling_wood' ? BRINDLE_EXIT : null, rng: sub });
  out.water = null;
  if (wtr) {
    out.water = { rivers: wtr.rivers, lakes: wtr.lakes, bridges: wtr.bridges, tries: wtr.tries, depth: waterField(wtr) };
    out.blockers.push(...wtr.blockers); out.boxes.push(...wtr.boxes);
  }
  const dry = (x, zz, pad) => !out.water || (out.water.depth(x, zz) < -pad && !out.water.bridges.some(b => deckDistance(b, x, zz, 7) < pad));
  const roads = roadIndex();
  for (const road of out.roads) if (road.pts.length > 2) roads.add(road);
  const roadDist = roadDistanceField(out.roads.filter(x => x.pts.length > 2));

  const [lo, hi] = z.levels;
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

  // ---- monster camps
  const mons = W.MONSTERS.filter(m => (m.zone === zoneId || (m.alsoIn || []).includes(zoneId)) && m.id !== 'boss_grubb' && m.id !== 'repossessor');
  const normals = mons.filter(m => m.rank === 'normal');
  const champs = mons.filter(m => m.rank === 'champion');
  const used = new Map();
  const pickDef = (u, favour, rc) => {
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
    && !nearExit(x, zz, 50) && !out.dungeons.some(d => Math.hypot(d.x - x, d.z - zz) < 24) && !inRocks(x, zz, 45) && !nearGate(x, zz, 50) && dry(x, zz, 4.5);
  const addCamp = (id, x, zz, members, extra = {}) => {
    const c = { id, x, z: zz, members, ...extra };
    out.camps.push(c); campGrid.add(x, zz, 0);
    for (const m of members) memberGrid.add(m.x, m.z, 0);
    return c;
  };
  const pack = (x, zz, def, lv, n) => Array.from({ length: n }, (_, k) => ({ def: def.id, level: lv, x: x + (n > 1 ? Math.cos(k * 2.1) * 2 : 0), z: zz + (n > 1 ? Math.sin(k * 2.1) * 2 : 0) }));
  const rc = sub('camps');
  const area = ((2 * H) ** 2 - Math.PI * campInner ** 2) / 1e6;
  const nCamps = normals.length ? Math.round(DENSITY.camps * area) : 0;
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
    addCamp(cid++, x, zz, pack(x, zz, def, lv, 1 + Math.floor(rc() * (2.8 + 1.2 * u))));   // 1-3 by the easy way in, up to 4 in the far wilds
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
  for (let i = champs.length; i < DENSITY.champions && normals.length; i++) {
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

  // ---- gathering nodes: evenly spread, a few more round mines (ore) and groves and farms (herbs)
  const rn = sub('nodes');
  const herbs = z.gather?.herbs || [], ore = z.gather?.ore || [];
  const nodeGrid = circleGrid(32);
  const nodeOk = (x, zz) => Math.abs(x) < H - 10 && Math.abs(zz) < H - 10 && Math.hypot(x, zz) >= innerR + 12 && !roads.on(x, zz, 2.2)
    && memberGrid.nearest(x, zz, 7) >= 7 && !nearExit(x, zz, 10) && !out.dungeons.some(d => Math.hypot(d.x - x, d.z - zz) < 10) && !inRocks(x, zz, 4) && !nearGate(x, zz, 16) && dry(x, zz, 1.6);
  const addNode = (kind, x, zz) => {
    const list = kind === 'herb' ? herbs : ore;
    if (!list.length) return false;
    const mat = list[Math.floor(rn() * list.length)], i = out.nodes.length;
    out.nodes.push({ id: 'node:' + i, kind, mat, tier: MATERIALS[mat]?.tier || 1, x, z: zz, name: MATERIALS[mat]?.name || mat, prof: kind === 'herb' ? 'herbalism' : 'mining' });
    nodeGrid.add(x, zz, 0);
    return true;
  };
  const nNodes = Math.round(DENSITY.nodes * ((2 * H) ** 2 - Math.PI * (innerR + 12) ** 2) / 1e6);
  for (const p of out.pois) {
    const kind = /mine|works|spires|crystal|burnt|icefield/.test(p.kind) ? 'ore' : /grove|farmstead|mill|pond|barrow|shrine/.test(p.kind) ? 'herb' : null;
    if (!kind) continue;
    for (let j = 0, k = 0; j < 3 && k < 30; k++) { const a = rn() * Math.PI * 2, d = 6 + rn() * (p.r + 12), x = p.x + Math.cos(a) * d, zz = p.z + Math.sin(a) * d; if (nodeOk(x, zz) && nodeGrid.nearest(x, zz, 10) >= 10 && addNode(kind, x, zz)) j++; }
  }
  for (let i = 0; out.nodes.length < nNodes && i < nNodes * 2; i++) {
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

  // ---- decor (trees block a little; rocks block): spread, thicker round groves
  const rt = sub('decor');
  const sparse = /glacier|frozen|salt|crater|megastore/.test(z.biome || '');
  const nDecor = Math.round(DENSITY.decor * area * (sparse ? 0.4 : 1));
  const decorOk = (x, zz) => Math.hypot(x, zz) >= innerR + 3 && !nearExit(x, zz, 9) && !out.dungeons.some(d => Math.hypot(d.x - x, d.z - zz) < 9) && !inRocks(x, zz, 0) && !nearGate(x, zz, 14) && dry(x, zz, 2.2);
  const groves = out.pois.filter(p => p.kind === 'grove');
  for (let i = 0, k = 0; i < nDecor && k < nDecor * 4; k++) {
    let x, zz;
    if (groves.length && rt() < 0.3) { const g = groves[Math.floor(rt() * groves.length)], a = rt() * Math.PI * 2, d = g.r * 0.5 + rt() * (g.r + 30); x = g.x + Math.cos(a) * d; zz = g.z + Math.sin(a) * d; }
    else { x = (rt() * 2 - 1) * (H - 6); zz = (rt() * 2 - 1) * (H - 6); }
    if (Math.abs(x) > H - 6 || Math.abs(zz) > H - 6 || !decorOk(x, zz)) continue;
    out.decor.push({ type: rt() < 0.82 ? 'tree' : 'rock', x, z: zz, s: 0.8 + rt() * 0.9 }); i++;
  }

  const solid = dress(out, zoneId, z, { roads, memberGrid, nodeGrid, city, capital, sub });       // roads, water, landmarks, set dressing (scenery layout, below)
  for (const d of out.decor) if (d.type === 'rock') out.blockers.push({ x: d.x, z: d.z, r: 1.1 * d.s });
  out.blockers.push(...solid);
  if (city) { out.blockers.push(...city.blockers.map(b => ({ x: b.x, z: b.z, r: b.r }))); out.boxes.push(...city.boxes.map(b => ({ x: b.x, z: b.z, hw: b.hw, hd: b.hd, rot: b.rot || 0 }))); }
  for (const p of out.pois) {           // where a quest giver of this place would stand: open ground by its middle
    for (let k = 0; k < 40 && !p.spot; k++) { const a = k * 2.4, d = 3 + k * 0.6, x = p.x + Math.cos(a) * d, zz = p.z + Math.sin(a) * d; if (fieldFree(out, x, zz, 0.8) && memberGrid.nearest(x, zz, 14) >= 14) p.spot = [x, zz]; }
    if (!p.spot) p.spot = [p.x, p.z];
  }
  // ---- wild mushrooms (Mycology, items.js): anyone picks one, unidentified. Thick in Sporewood, a few everywhere
  // else, on their own random stream and placed after the set dressing (on open ground, off the roads), so the herb
  // and ore nodes, the decor and the terrain the server mirrors never move. The tier is the ground's level band.
  const rm = sub('mushrooms');
  const nMush = Math.round(nNodes * (z.region === 'sporewood' ? MUSHROOM_SHARE.sporewood : MUSHROOM_SHARE.elsewhere));
  for (let i = 0, made = 0; made < nMush && i < nMush * 6; i++) {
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
  // Herds stream like camps but are never counted as hostile spawns. Place
  // them last on their own seed so routes, blockers and quest camps stay put.
  out.coasts = coastalSides(z);
  out.herds = [];
  if (out.theme === 'farm' || out.theme === 'downs') {
    const stock = sub('livestock'), grazed = circleGrid(40);
    const starter = out.camps.find(c => c.starter);
    const place = (x, z, kind) => {
      // Leave the approach to the tutorial encounter clear for first-time players.
      if (starter && segDist(x,z,0,0,starter.x,starter.z) < 24) return false;
      if (Math.hypot(x,z) < innerR + 16 || grazed.hit(x,z,32) || !fieldFree(out,x,z,5) ||
          roads.on(x,z,5) || nodeGrid.nearest(x,z,7) < 7 || memberGrid.nearest(x,z,20) < 20 ||
          out.npcs.some(p => Math.hypot(x-p.x,z-p.z) < 8) ||
          out.props.some(p => Math.hypot(x-p.x,z-p.z) < 5)) return false;
      const n = kind === 'cow' ? 2 : 3;
      const members = Array.from({ length: n }, (_, i) => {
        const a = 2*Math.PI*(i + stock()*.2)/n;
        return { def: kind, level: 1, x: x + Math.sin(a)*2, z: z + Math.cos(a)*2, face: stock()*2*Math.PI };
      });
      grazed.add(x,z,0);
      out.herds.push({ id: 'herd:' + out.herds.length, x, z, members });
      return true;
    };
    for (const species of ['cow','sheep']) for (let i=0;i<120;i++) {
      const a = stock()*2*Math.PI, d = innerR + 20 + i*.75;
      if (place(Math.sin(a)*d,Math.cos(a)*d,species)) break;
    }
    for (let i=0;i<700 && out.herds.length<150;i++) {
      place((stock()*2-1)*(H-18),(stock()*2-1)*(H-18),stock()<.45?'cow':'sheep');
    }
  }
  zoneCache.set(zoneId, out);
  return out;
}
// The monster level around (x, z): the level of the nearest ordinary camp (for tools and the map).
export function zoneLevelAt(zone, x, zz) {
  const camps = zone.camps.filter(c => !c.champion && !c.starter);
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

function dress(out, zoneId, z, { roads, memberGrid, nodeGrid, city, capital, sub }) {
  const L = ZONE_LAYOUT[zoneId] || T('wood');
  const H = out.half, r = rng(hashStr(zoneId) * 3 + 991);
  out.theme = L.theme; out.ponds = []; out.props = []; out.landmarks = []; out.bays = [];
  const keepGrid = circleGrid(16);                  // circles nothing solid may overlap
  const solid = [];                                 // blockers this pass adds
  const hold = (x, zz, rad) => keepGrid.add(x, zz, rad);
  hold(0, 0, PLAZA_R + 1);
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

  // ---- ponds out in the wilds
  for (let i = 0; i < L.ponds * 3; i++) for (let k = 0; k < 50; k++) {
    const R = 4 + r() * 6, x = (r() * 2 - 1) * (H - 20), zz = (r() * 2 - 1) * (H - 20);
    if (!free(x, zz, R + 2.5)) continue;
    out.ponds.push({ x, z: zz, r: R, seed: r() * 100 }); block(x, zz, R * 0.8); break;
  }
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
  // ---- set pieces for the theme, out in the wilds
  for (const [name, count] of Object.entries(L.set)) {
    const pr = PIECE_R[name] ?? 0.8;
    for (let i = 0; i < count * WILD_SETS; i++) for (let k = 0; k < 30; k++) {
      const x = (r() * 2 - 1) * (H - 7), zz = (r() * 2 - 1) * (H - 7), s = 0.9 + r() * 0.25;
      if (!free(x, zz, Math.max(pr, 0.7) * s + 1.2)) continue;
      out.props.push({ name, x, z: zz, rot: r() * Math.PI * 2, s }); block(x, zz, pr * s); break;
    }
  }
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
export function buildDungeon(dungeonId, seed = 1, { overtime = false } = {}) {
  const D = W.DUNGEON[dungeonId];
  if (!D) throw new Error('unknown dungeon ' + dungeonId);
  const want = 1 + D.rooms.length * 2;
  let floor = null;
  for (let k = 0; k < 20; k++) { floor = generateFloor(seed + k * 101, { rooms: want, depth: 1 }); if (floor.rooms.length >= want) break; }
  floor.boss = null; floor.spawns = [];
  floor.chests = floor.chests.filter(c => !floor.rooms.slice(-1).some(rm => Math.hypot(c.x - rm.cx, c.z - rm.cz) < 8));
  const r = rng(seed * 31 + 7);
  const spawns = [];
  const rooms = floor.rooms;
  D.rooms.forEach((room, i) => {
    const enc = rooms[Math.min(rooms.length - 1, 1 + i * 2)], bossRoom = rooms[Math.min(rooms.length - 1, 2 + i * 2)];
    room.encounters.forEach((e, k) => {
      const list = e.monsters.flatMap(([id, n]) => Array(n).fill(id));
      list.forEach((id, j) => {
        const a = (j / list.length) * Math.PI * 2 + k, rad = 1.5 + k * 2 + r() * 1.2;
        const def = W.MONSTER[id];
        const lvl = def.levels[0] + Math.floor(r() * (def.levels[1] - def.levels[0] + 1));
        spawns.push({ def: id, level: overtime ? Math.max(lvl, OVERTIME.level) : lvl, x: enc.cx + Math.cos(a) * rad, z: enc.cz + Math.sin(a) * rad, pack: `${i}:${k}` });
      });
    });
    const b = D.bosses.find(x => x.monster === room.boss);
    const bdef = W.MONSTER[room.boss];
    const ot = overtime ? overtimeBoss(bdef, b?.enrageSec) : null;
    spawns.push({ def: room.boss, level: ot ? ot.level : bdef.levels[1], x: bossRoom.cx, z: bossRoom.cz, boss: true, hp: ot ? ot.hp : b?.hp, enrageSec: b?.enrageSec, mechanics: b?.mechanics || [], pack: `boss${i}`,
      ...(ot ? { overtimeDef: ot.def, extra: ot.extra } : {}) });
  });
  const lastRoom = rooms[rooms.length - 1];
  dressFloor(floor, dungeonId, seed, spawns, [lastRoom.cx, lastRoom.cz + (lastRoom.h * TILE) / 2 - 2]);
  return { id: dungeonId, name: D.name, level: overtime ? OVERTIME.level : D.level, overtime: !!overtime, floor, spawns, finalBoss: D.rooms.at(-1).boss, exit: [lastRoom.cx, lastRoom.cz + (lastRoom.h * TILE) / 2 - 2], lore: D.lore, recommended: D.recommended };
}

// Set dressing of an instance that the rules must know about (drawn by js/scenery.js):
//   floor.doors  [{ x, z, rot }]            a dun_door arch where a corridor enters the next room
//   floor.props  [{ name, x, z, rot, s }]   barrels, shelves, crates against the far walls, never in a walk lane
//   floor.pillars [{ x, z }]               a dun_pillar in each far corner
//   floor.solids [{ x, z, r }]              what you cannot walk through (door jambs, pillars, the bigger props); dungeon.js canStand reads it
// Boss rooms keep their floor clear. If anything were ever walled off, the solids are dropped.
const DPROP_R = { barrel: 0.42, crates: 0.75, crate: 0.42, d_shelf: 0.62, sacks: 0.5, d_pallet: 0.7, pallet: 0.7, slag_heap: 0.75, ice_chunk: 0.55, ice_spike: 0.45, gravestone: 0.32, tree_mush_teal: 0.35, shop_cart: 0.45 };
const DDIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function dressFloor(floor, dungeonId, seed, spawns, exit) {
  const r = rng(seed * 17 + 23), has = (x, z) => floor.tiles.has(x + ',' + z), T = DUNGEON_THEMES[dungeonId] || DUNGEON_THEMES.default;
  const roomAt = (x, z) => floor.rooms.findIndex(rm => x >= rm.x && x < rm.x + rm.w && z >= rm.z && z < rm.z + rm.h);
  const doors = [], props = [], solids = [], mouths = new Set();
  // doors: where a corridor meets the later of the two rooms it joins
  for (const k of floor.tiles) {
    const [x, z] = k.split(',').map(Number);
    if (roomAt(x, z) >= 0) continue;
    for (const [dx, dz] of DDIRS) {
      const i = roomAt(x + dx, z + dz);
      if (i < 0) continue;
      mouths.add((x + dx) + ',' + (z + dz));
      let bx = x - dx, bz = z - dz, j = -1;                       // walk back down the corridor to the room at its other end
      for (let n = 0; n < 6 && has(bx, bz); n++) { j = roomAt(bx, bz); if (j >= 0) break; bx -= dx; bz -= dz; }
      if (j < 0 || j >= i) continue;
      const cx = x * TILE + TILE / 2 + dx * TILE / 2, cz = z * TILE + TILE / 2 + dz * TILE / 2;
      doors.push({ x: cx, z: cz, rot: Math.atan2(dx, dz) });
      for (const s of [-1, 1]) solids.push({ x: cx + dz * 1.55 * s, z: cz + dx * 1.55 * s, r: 0.5, door: true });
    }
  }
  // props along the far walls of rooms (the camera looks from +x +z, so those are the -x and -z walls)
  const busy = [[floor.start[0], floor.start[1], 3], [floor.start[0], floor.start[1] - 3.5, 1.6], [floor.stairs[0], floor.stairs[1], 3], [exit[0], exit[1], 2.4],
    ...floor.chests.map(c => [c.x, c.z, 1.7]), ...spawns.map(sp => [sp.x, sp.z, 1.7]), ...doors.map(d => [d.x, d.z, 2.6])];
  const clear = (x, z, rad) => !busy.some(([bx, bz, br]) => Math.hypot(x - bx, z - bz) < br + rad);
  const tot = T.props.reduce((a, [, w]) => a + w, 0), pick = () => { let k = r() * tot; for (const [n, w] of T.props) { k -= w; if (k <= 0) return n; } return T.props[0][0]; };
  floor.rooms.forEach((rm, ri) => {
    const bossRoom = ri >= 2 && ri % 2 === 0;
    for (let ix = 0; ix < rm.w; ix++) for (let iz = 0; iz < rm.h; iz++) {
      const tx = rm.x + ix, tz = rm.z + iz, cx = tx * TILE + TILE / 2, cz = tz * TILE + TILE / 2;
      for (const [dx, dz] of [[-1, 0], [0, -1]]) {
        if (has(tx + dx, tz + dz) || r() > 0.5) continue;
        const name = pick(), pr = DPROP_R[name] || 0, solid = pr > 0 && !bossRoom && !mouths.has(tx + ',' + tz);
        if (pr > 0 && !solid && r() < 0.7) continue;                 // boss rooms and doorways: a few small things only
        const s = name.startsWith('tree_') ? 0.5 : name === 'slag_heap' ? 0.5 : 0.85 + r() * 0.25, back = TILE / 2 - Math.max(0.45, pr * s + 0.22), lat = (r() - 0.5) * 2.4;
        const x = cx + dx * back + (dz ? lat : 0), z = cz + dz * back + (dx ? lat : 0);
        if (!clear(x, z, Math.max(0.7, pr + 0.3))) continue;
        props.push({ name, x, z, rot: /shelf|banner|pallet/.test(name) ? (dx ? Math.PI / 2 : 0) : r() * 6.28, s: solid || !pr ? s : s * 0.8 });
        if (solid) solids.push({ x, z, r: pr * s });
        busy.push([x, z, Math.max(0.9, pr * s + 0.5)]);
      }
    }
  });
  // pillars in the far corners of rooms
  const pillars = [];
  for (const rm of floor.rooms) for (const [cx, cz] of [[rm.x, rm.z], [rm.x + rm.w, rm.z], [rm.x, rm.z + rm.h]]) {
    const px = cx * TILE + (cx === rm.x ? 0.75 : -0.75), pz = cz * TILE + (cz === rm.z ? 0.75 : -0.75), tx = Math.floor(px / TILE), tz = Math.floor(pz / TILE);
    if (!has(tx, tz)) continue;
    const wx = cx === rm.x ? !has(tx - 1, tz) : !has(tx + 1, tz), wz = cz === rm.z ? !has(tx, tz - 1) : !has(tx, tz + 1);
    if (wx && wz && clear(px, pz, 0.2)) { pillars.push({ x: px, z: pz }); solids.push({ x: px, z: pz, r: 0.42 }); }
  }
  // nothing solid where something stands
  const taken = [...spawns.map(sp => [sp.x, sp.z]), ...floor.chests.map(c => [c.x, c.z]), floor.start, floor.stairs, exit];
  floor.doors = doors; floor.props = props; floor.pillars = pillars; floor.solids = solids.filter(s => !taken.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < s.r + 0.6));
  // everything that matters must still be reachable on foot
  const goals = [floor.stairs, exit, ...floor.chests.map(c => [c.x, c.z]), ...spawns.map(sp => [sp.x, sp.z]), ...floor.rooms.map(rm => [rm.cx, rm.cz])];
  const ok = () => {
    const st = 0.5, key = (x, z) => Math.round(x / st) + ',' + Math.round(z / st), seen = new Set([key(...floor.start)]), q = [[floor.start[0], floor.start[1]]];
    while (q.length) { const [x, z] = q.pop(); for (const [dx, dz] of DDIRS) { const X = x + dx * st, Z = z + dz * st, k = key(X, Z); if (seen.has(k) || !canStand(floor, X, Z, 0.4)) continue; seen.add(k); q.push([X, Z]); } }
    return goals.every(([gx, gz]) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (seen.has(key(gx + a * st, gz + b * st))) return true; return !canStand({ tiles: floor.tiles }, gx, gz, 0.4); });
  };
  if (!ok()) { floor.solids = floor.solids.filter(s => s.door); if (!ok()) floor.solids = []; }
}

// The quest lines of a race's story the client runs: its intro, the main story Acts 1-5 and Grubb's Other Rock
// line (quests.js STORY_KINDS), in story.js order.
export function storyChainFor(race) {
  return ALL_QUESTLINES.filter(q => (q.kind === 'race_intro' && q.race === race) || q.kind === 'main' || q.kind === 'grubb');
}
