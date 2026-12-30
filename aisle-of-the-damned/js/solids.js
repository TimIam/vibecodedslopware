// What stands in a field besides the zone's own props: its trees, its rocks as they are drawn, and its set dressing
// (hives, woodpiles, troughs, wrecks ...). Decided here once, from the zone alone, for js/scenery.js to draw.
//
//   groundPlan(zone)  ->  { rows, lots,            crop fields and parking lots, painted on the ground
//                           trees, rocks,          [{ name, x, z, rot, s, v }]  v: three dice for the colour (scenery.js)
//                           clutter,               [{ name, x, z, rot, s, r }]  r: how much room it takes
//                           free(x, z, rad),       clear of all of the above, of the roads, camps, houses and water
//                           vital }                clear of whoever and whatever has to be seen
//   wallsOf(zone)     ->  everything a body cannot walk through, for js/nav.js: the zone's own blockers (the server knows
//                         those: tools/gen-field-terrain.mjs), then solidsOf(zone): trunks, dressing and loose carts, which only
//                         the client knows. It is the stricter of the two, so whatever way it allows, the server does too.
//
// What a wall carries: thin (it stops a body, never a look, a shot or a charge's aim: a trunk is no cover, as before),
// up and lift when it may be jumped onto (js/perch.js). Sizes are measured on the models: js/solid-data.js.
//
// Man-made things belong to a place (RULES): hives stand by a farm or an orchard, wood by a house, a camp or a mill, a
// trough by a farm, the hub or the herd that drinks from it. A few more stand out in the wilds where somebody would have
// left them, never two groups of a kind within APART metres.
// Pure: no DOM, no three. A zone has one plan (cached); every random stream is its own, so one thing never moves another.
import { THEMES } from './scenery-themes.js';
import { rng, hashStr } from './rng.js';
import { fbm } from './noise.js';
import { SOLID } from './solid-data.js';
import { PLAZA_R, CAPITAL_R, CHUNK } from './scale.js';
import { levelOver, fall, FIELD_FALL, UPRIGHT } from './stand.js';

const lerp = (a, b, t) => a + (b - a) * t;
const pickW = (r, list) => { let tot = 0; for (const [, w] of list) tot += w; let k = r() * tot; for (const [n, w] of list) { k -= w; if (k <= 0) return n; } return list[0][0]; };
const REF = 60;                                         // the field size the counts were tuned on (scenery.js)
export const tileSeed = (seed, pass, t) => (Math.imul(seed + pass * 7919, 73856093) ^ Math.imul(t.tx + 4096, 19349663) ^ Math.imul(t.tz + 4096, 83492791)) >>> 0;
export const clipTo = (t, ax, az) => { const x0 = Math.max(t.x0, -ax), x1 = Math.min(t.x0 + CHUNK, ax), z0 = Math.max(t.z0, -az), z1 = Math.min(t.z0 + CHUNK, az); return x1 > x0 && z1 > z0 ? [x0, z0, x1, z1] : null; };
export const areaOf = c => c ? (c[2] - c[0]) * (c[3] - c[1]) : 0;
export const howMany = (r, n) => Math.floor(n) + (r() < n - Math.floor(n) ? 1 : 0);
export const inTile = (t, x, z, m) => x - m >= t.x0 && x + m <= t.x0 + CHUNK && z - m >= t.z0 && z + m <= t.z0 + CHUNK;

// keep: circles nothing may stand in. Returns free(x, z, rad), with free.add(x, z, r).
export function occupancy(keep) {
  const cell = 6, grid = new Map(), key = (ix, iz) => ix * 4096 + iz;
  const add = k => { for (let ix = Math.floor((k.x - k.r) / cell); ix <= Math.floor((k.x + k.r) / cell); ix++) for (let iz = Math.floor((k.z - k.r) / cell); iz <= Math.floor((k.z + k.r) / cell); iz++) { const q = key(ix, iz); let a = grid.get(q); if (!a) grid.set(q, a = []); a.push(k); } };
  keep.forEach(add);
  const free = (x, z, rad = 0) => {
    const x0 = Math.floor((x - rad) / cell), x1 = Math.floor((x + rad) / cell), z0 = Math.floor((z - rad) / cell), z1 = Math.floor((z + rad) / cell);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) { const a = grid.get(key(ix, iz)); if (a) for (const k of a) { const dx = x - k.x, dz = z - k.z, d = k.r + rad; if (dx * dx + dz * dz < d * d) return false; } }
    return true;
  };
  free.add = (x, z, r) => add({ x, z, r });
  return free;
}
// a city's (or any list of boxes and circles') ground, as circles for occupancy()
export function cityKeep(c) {
  const keep = [];
  const box = (x, z, hw, hd, rot = 0, pad = 0.6) => { const cs = Math.cos(rot), sn = Math.sin(rot), n = Math.max(1, Math.ceil(Math.max(hw, hd) * 2 / 3)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const lx = (i / n * 2 - 1) * hw, lz = (j / n * 2 - 1) * hd; keep.push({ x: x + lx * cs + lz * sn, z: z - lx * sn + lz * cs, r: Math.min(hw, hd, 1.6) + pad }); } };
  for (const p of c.plots || []) box(p.x, p.z, p.w / 2, p.d / 2, p.rot || 0, 0.8);
  for (const v of c.civic || []) if (v.w) box(v.x, v.z, v.w / 2, (v.d || v.w) / 2, v.rot || 0, 0.8); else keep.push({ x: v.x, z: v.z, r: 3 });
  for (const b of c.boxes || []) box(b.x, b.z, b.hw, b.hd, b.rot || 0, 0.4);
  for (const b of c.blockers || []) keep.push({ x: b.x, z: b.z, r: b.r + 0.4 });
  for (const st of c.streets || []) { const w = (st.w || 6) / 2 + 0.6; for (let i = 1; i < st.pts.length; i++) { const [ax, az] = st.pts[i - 1], [bx, bz] = st.pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 2.5)); for (let k = 0; k <= n; k++) keep.push({ x: ax + (bx - ax) * k / n, z: az + (bz - az) * k / n, r: w }); } }
  for (const s of c.squares || []) if (s.r) keep.push({ x: s.x, z: s.z, r: s.r + 1 }); else box(s.x, s.z, s.hw, s.hd, s.rot || 0, 0.6);
  for (const wl of c.walls || []) { const L = Math.hypot(wl.x1 - wl.x0, wl.z1 - wl.z0), n = Math.max(1, Math.ceil(L / 2.5)); for (let k = 0; k <= n; k++) keep.push({ x: wl.x0 + (wl.x1 - wl.x0) * k / n, z: wl.z0 + (wl.z1 - wl.z0) * k / n, r: 1.6 }); }
  return keep;
}

// ---------------------------------------------------------------- where set dressing belongs
// by: the named places (world.js ZONE_POIS kinds) that have some; hub: so has the camp round the plaza (or the ground before a
// capital's walls); wild: how many groups stand elsewhere in a zone, and near: what they stand by there. n: how many to a
// group; row: side by side, this far apart. Animals come in threes. Names not listed: WILD_DEFAULT.
export const APART = 60;
const HOME = ['farmstead', 'mill'], YARD = ['lot', 'warehouse', 'depot', 'burnt'], DIG = ['mine', 'works'], REST = ['camp', 'tollfort'], OLD = ['ruin', 'barrow', 'shrine', 'graveyard'];
export const RULES = {
  beehive: { by: [...HOME, 'grove'], hub: 1, wild: 36, near: 'trees', n: [2, 3], row: 1.95 },
  woodpile: { by: [...HOME, ...REST, ...DIG], hub: 1, wild: 90, near: 'trees' },
  trough: { by: [...HOME, 'pond'], hub: 1, wild: 75, near: 'herd' },
  wheat_sheaf: { by: HOME, wild: 40, near: 'rows', n: [2, 4], row: 1.5 },
  chicken: { by: HOME, hub: 1, wild: 0, per: 4 },
  milestone: { wild: 44, near: 'road', apart: 75 },
  wagon_wreck: { by: ['wreck'], wild: 36, near: 'road', apart: 75 },
  fallen_tree: { by: ['grove', 'pond'], wild: 110, near: 'trees' },
  cook_pot: { by: REST, hub: 1, wild: 26, near: 'road', apart: 75 },
  bedroll: { by: REST, hub: 1, wild: 30, near: 'road', n: [1, 2], row: 1.9, apart: 75 },
  drying_rack: { by: REST, hub: 1, wild: 40, near: 'open', apart: 75 },
  ox: { by: REST, wild: 40, near: 'open', apart: 75 },
  tusk_arch: { by: ['barrow', 'shrine'], wild: 32, near: 'road', apart: 75 },
  ribcage: { by: ['barrow', 'spires'], wild: 60, near: 'open' },
  obelisk: { by: OLD, wild: 55, near: 'open', apart: 75 },
  statue_broken: { by: [...OLD, 'market'], wild: 55, near: 'open', apart: 75 },
  ore_pile: { by: DIG, wild: 75, near: 'rock' },
  scaffold: { by: [...DIG, 'ruin'], wild: 28, near: 'road', apart: 75 },
  drum_fire: { by: [...YARD, ...REST], hub: 1, wild: 36, near: 'road', apart: 75 },
  dumpster: { by: YARD, hub: 1, wild: 36, near: 'road', apart: 75 },
  tire_stack: { by: YARD, wild: 44, near: 'road', n: [1, 2], row: 1.75, apart: 75 },
  billboard: { by: ['lot', 'warehouse'], wild: 30, near: 'road', apart: 75 },
  sled: { by: [...REST, 'depot'], hub: 1, wild: 44, near: 'road', apart: 75 },
  rowboat: { by: ['wreck', 'pond', 'pools'], wild: 44, near: 'water' },
  net_rack: { by: ['wreck', 'pools'], hub: 1, wild: 46, near: 'water' },
  crab: { by: ['pools', 'wreck'], wild: 90, near: 'water' },
  gull: { by: ['pools', 'wreck'], hub: 1, wild: 90, near: 'water' },
  snail: { by: ['grove', 'pond'], wild: 110, near: 'trees' },
  spore_pod: { by: ['grove'], wild: 110, near: 'trees' },
};
const WILD_DEFAULT = { wild: 40, near: 'open', apart: 75 };
export const HERD = /^(chicken|crab|gull|snail)$/;
// how much room each takes
const SOLID_DRESSING = name => !HERD.test(name) && !/^(ox|spore_pod|bedroll)$/.test(name);      // animals, plants and a blanket on the ground stop nobody
const ROOM = { billboard: 2.5, fallen_tree: 2.4, tusk_arch: 2.6, scaffold: 2.2, wagon_wreck: 2, rowboat: 2, ribcage: 2, obelisk: 1.6, beehive: 0.95, wheat_sheaf: 0.75 };
const roomOf = name => { const d = SOLID[name], ext = d && SOLID_DRESSING(name) ? Math.max(d.r || 0, Math.abs(d.x || 0) + (d.hw || 0), Math.abs(d.z || 0) + (d.hd || 0)) * 1.09 + 0.3 : 0; return name === 'beehive' || name === 'wheat_sheaf' ? ROOM[name] : Math.max(ROOM[name] || (HERD.test(name) ? 0.55 : 1.25), ext); };

const FRONT = { bld_vane_warehouse: [[-4.1, 4.6, 2.1, 0.6], [0.3, 3.7, 2.3, 0.5], [4.3, 4.9, 1.7, 0.7]] };      // [x, z, half width, half depth] in the model's own space
const within = (l, x, z) => { const c = Math.cos(l.rot), n = Math.sin(l.rot), s = l.s || 1; return { x: l.x + (x * c + z * n) * s, z: l.z + (z * c - x * n) * s }; };
const PLANS = new WeakMap();
/** people: everybody who stands about in the zone (game.js standingIn), the same list from every caller: nothing here grows into one. */
export function groundPlan(zone, people = null) {
  let p = PLANS.get(zone);
  if (!p) PLANS.set(zone, p = plan(zone, people || []));
  return p;
}

function plan(Zn, people) {
  const T = THEMES[Zn.theme] || THEMES.wood, half = Zn.half, seed = hashStr(Zn.id) % 100000, r = rng(seed + 5);
  const keep = [...(Zn.keep || [])], city = Zn.cityLayout || null;
  if (city) keep.push(...cityKeep(city));
  for (const k of cityKeep({ boxes: Zn.boxes || [], blockers: Zn.blockers || [] })) keep.push(k);      // buildings and solids: nothing grows in them
  const free = occupancy(keep);
  // The scenery is dealt round the first planting (js/zone.js strew); what would stand on or hide a plant that came up elsewhere is left out at the end
  const nodes = Zn.sown || Zn.nodes, strewn = Zn.sown ? Zn.nodes.filter((n, i) => Zn.sown[i] && (Zn.sown[i].x !== n.x || Zn.sown[i].z !== n.z)) : [];
  // a tree to fell is not lost among the others, nor in the middle of a crop field
  for (const n of nodes) if (n.kind === 'tree' || n.kind === 'fruit') free.add(n.x, n.z, 2.4);
  // crop fields (farm themes) and parking lots: painted on the ground, so only where the whole of one is level (nobody ploughs
  // a hillside) and nothing stands in it, whether road, tree, rock or water. Another place is looked for until there are enough
  const rows = [], lots = [], k9 = Math.max(1, ((half - 12) / (REF - 12)) ** 2), k14 = Math.max(1, ((half - 10) / (REF - 10)) ** 2), painted = occupancy([]);
  const inside = (f, step, fn) => { const [hw, hd] = f.rot ? [f.d / 2, f.w / 2] : [f.w / 2, f.d / 2], n = Math.ceil(hw * 2 / step), m = Math.ceil(hd * 2 / step); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) if (!fn(f.x + (i / n * 2 - 1) * hw, f.z + (j / m * 2 - 1) * hd)) return false; return true; };
  const open = (x, z) => free(x, z, 0.3) && painted(x, z, 0.3), lay = f => { if (!open(f.x, f.z) || !inside(f, 40, open) || !inside(f, 1.6, open) || levelOver(Zn.land, f, 0.6, FIELD_FALL) > FIELD_FALL) return false; inside(f, 1.6, (x, z) => { painted.add(x, z, 1.25); return true; }); return true; };
  if (T.rows) for (let i = 0, tries = 0; i < 9 * k9 && tries < 90 * k9; tries++) { const w = 12 + r() * 10, d = 9 + r() * 8, x = (r() * 2 - 1) * (half - 12), z = (r() * 2 - 1) * (half - 12), f = { x, z, w, d, rot: r() < 0.5 ? 0 : Math.PI / 2, alt: r() < 0.4 ? '#8fb04a' : null }; if (lay(f)) { rows.push(f); i++; } }
  if (T.lot) for (let i = 0, tries = 0; i < 14 * k14 && tries < 60 * k14; tries++) {
    const l = { x: (r() * 2 - 1) * (half - 10), z: (r() * 2 - 1) * (half - 10), rot: r() < 0.5 ? 0 : Math.PI / 2, n: 4 + Math.floor(r() * 5) };
    if (lay({ x: l.x, z: l.z, w: l.n * 2.6, d: 5.2, rot: l.rot })) { lots.push(l); i++; }
  }
  for (const c of Zn.camps) if (c.fill) for (const m of c.members) free.add(m.x, m.z, 1.6);      // zone.js dress() kept the camps clear, but these came after it
  for (const n of nodes) if (n.kind === 'crop') free.add(n.x, n.z, 1.3);
  const vital = occupancy([...Zn.npcs.map(n => ({ x: n.x, z: n.z, r: 1.2 })), ...Zn.exits.map(e => ({ x: e.x, z: e.z, r: 2.2 })), ...Zn.dungeons.map(d => ({ x: d.x, z: d.z, r: 2.4 })), ...nodes.map(n => ({ x: n.x, z: n.z, r: 0.9 })),
    ...Zn.camps.flatMap(c => c.members.map(m => ({ x: m.x, z: m.z, r: 1.4 }))),
    ...Zn.pois.filter(p => p.spot).map(p => ({ x: p.spot[0], z: p.spot[1], r: 1.6 })), ...people.map(p => ({ x: p.x, z: p.z, r: 1.5 }))]);
  const openView = (x, z) => vital(x - 2, z - 2, 1.2) && vital(x - 4.2, z - 4.2, 1.2) && vital(x - 6.4, z - 6.4, 1.0) && !(Math.hypot(x, z) < PLAZA_R + 9 && x + z > -6);
  const clear = (x, z, rad = 0) => free(x, z, rad) && painted(x, z, rad); clear.add = free.add;      // off the crop fields and parking bays as well
  const G = { Zn, T, half, seed, free: clear, vital, openView, rows, open: free };
  const trees = [], rocks = [];
  for (const p of people) if (p.x != null) free.add(p.x, p.z, 1.5);
  // the zone's own trees and rocks (rocks are blockers: they must be where zone.js says; a tree that would stand in something
  // is dropped), each with its own random look
  (Zn.decor || []).forEach((d, i) => {
    const q = rng(seed * 7 + 3 + i * 7919);
    if (d.type === 'rock') { const name = q.pick(T.rocks), big = SOLID[name].r || (SOLID[name].hw + SOLID[name].hd) / 2; rocks.push({ name, x: d.x, z: d.z, rot: q() * 6.28, s: 1.1 * d.s / big, v: [q(), q(), q()] }); free.add(d.x, d.z, 1.1 * d.s + 0.4); }
    else { if (!clear(d.x, d.z, 0.9) || !openView(d.x, d.z)) return; trees.push({ name: pickW(q, T.trees), x: d.x, z: d.z, rot: q() * 6.28, s: lerp(T.treeS[0], T.treeS[1], (d.s - 0.8) / 0.9), v: [q(), q(), q()] }); free.add(d.x, d.z, 0.9); }
  });
  for (let tx = Math.floor(-half / CHUNK); tx * CHUNK < half; tx++) for (let tz = Math.floor(-half / CHUNK); tz * CHUNK < half; tz++) moreTrees(G, { tx, tz, x0: tx * CHUNK, z0: tz * CHUNK }, trees);
  // a store's front reaches past the circles zone.js keeps for it: nothing stands or grows in it. (Asked last, so that nothing else moves.)
  const kept = Zn.landmarks.flatMap(l => (FRONT[l.model] || []).flatMap(([x, z, hw, hd]) => [-0.7, 0, 0.7].map(k => ({ ...within(l, x + k * hw, z + 0.3), r: hd + 0.4 }))));
  for (const n of strewn) kept.push({ x: n.x, z: n.z, r: n.kind === 'crop' ? 1.3 : 2.4 });
  const before = occupancy(strewn.flatMap(n => [2, 4.2].map(d => ({ x: n.x + d, z: n.z + d, r: 1.2 })))), seen = t => before(t.x, t.z, 0.6);      // (the camera looks from there)
  const fronts = occupancy(kept), off = o => fronts(o.x, o.z, 0.5), clutter = dressing(G, trees, rocks).filter(off).filter((c, i, all) => c.name !== 'beehive' || all.some(o => o !== c && o.name === 'beehive' && Math.hypot(o.x - c.x, o.z - c.z) < 6)); for (const c of kept) free.add(c.x, c.z, c.r);
  const inField = (f, n) => { const [hw, hd] = f.rot ? [f.d / 2, f.w / 2] : [f.w / 2, f.d / 2]; return Math.abs(n.x - f.x) < hw + 0.5 && Math.abs(n.z - f.z) < hd + 0.5; };      // (nobody ploughs round a wild fruit tree)
  return { rows: rows.filter(f => !strewn.some(n => n.kind === 'fruit' && inField(f, n))), lots, trees: trees.filter(t => off(t) && seen(t)), rocks, clutter, free: clear, vital, openView };
}

// more trees inside the field, a tile at a time (kept clear of camps, nodes, roads)
function moreTrees({ T, half, seed, free, openView }, t, trees) {
  const r = rng(tileSeed(seed, 1, t)), put = (name, x, z, rot, s, v, room) => { trees.push({ name, x, z, rot, s, v }); free.add(x, z, room); };
  if (T.treeGrid) {          // orchard rows (a lattice point belongs to the tile it falls in)
    const G = T.treeGrid, i0 = Math.ceil((Math.max(t.x0, -half + 6) + half - 6) / G), i1 = Math.floor((Math.min(t.x0 + CHUNK, half - 4) - 1e-6 + half - 6) / G);
    const j0 = Math.ceil((Math.max(t.z0, -half + 6) + half - 6) / G), j1 = Math.floor((Math.min(t.z0 + CHUNK, half - 4) - 1e-6 + half - 6) / G);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const x = -half + 6 + i * G + (r() - 0.5) * 1.6, z = -half + 6 + j * G + (r() - 0.5) * 1.6; if (r() < 0.2 || !free(x, z, 1.6) || !openView(x, z)) continue;
      put(pickW(r, T.trees), x, z, r() * 6.28, 0.9 + r() * 0.4, [r(), r(), r()], 1.0);
    }
    return;
  }
  const c = clipTo(t, half - 3, half - 3), n = howMany(r, T.treeN / (2 * (REF - 3)) ** 2 * areaOf(c));
  for (let i = 0, tries = 0; c && i < n && tries < n * 30; tries++) {
    // clumps: bias toward spots where a slow noise is high
    const x = c[0] + r() * (c[2] - c[0]), z = c[1] + r() * (c[3] - c[1]);
    if (fbm(x * 0.045, z * 0.045, seed + 9, 2) < 0.42 + r() * 0.2 || !inTile(t, x, z, 1.1) || !free(x, z, 1.7) || !openView(x, z)) continue;
    put(pickW(r, T.trees), x, z, r() * 6.28, lerp(T.treeS[0], T.treeS[1], r()), [r(), r(), r()], 1.1); i++;
  }
}

function dressing({ Zn, T, half, seed, free: clear, open, vital, openView, rows }, trees, rocks) {
  const out = [], groups = [], wet = Zn.water, H = half - 14;
  const dry = (x, z, m) => (!wet || wet.depth(x, z) < -m) && Zn.ponds.every(p => Math.hypot(p.x - x, p.z - z) > p.r * 1.3 + m) && Zn.bays.every(b => Math.hypot(b.x - x, b.z - z) > b.r + m);
  // the edge of the water, somewhere: a bank, a shore, a pond, the sea
  const coasts = [[0, -1], [0, 1], [-1, 0], [1, 0]].filter((_, i) => Zn.coasts?.[i]);
  const shore = r => {
    const kinds = []; if (wet?.rivers.length) kinds.push(0, 0); if (wet?.lakes.length) kinds.push(1); if (Zn.ponds.length) kinds.push(2, 2); if (coasts.length) kinds.push(3, 3);
    if (!kinds.length) return null;
    const k = r.pick(kinds), a = r() * 6.283, off = 1.8 + r() * 3;
    if (k === 0) { const rv = r.pick(wet.rivers), i = 1 + Math.floor(r() * (rv.pts.length - 1)), [x, z, hw] = rv.pts[i], [px, pz] = rv.pts[i - 1], l = Math.hypot(x - px, z - pz) || 1, e = r() < 0.5 ? -1 : 1; return [x - (z - pz) / l * e * (hw + off), z + (x - px) / l * e * (hw + off)]; }
    if (k === 3) { const [dx, dz] = r.pick(coasts), u = (r() * 2 - 1) * H, w = half - 15 - off; return dx ? [dx * w, u] : [u, dz * w]; }
    const p = r.pick(k === 1 ? wet.lakes : Zn.ponds), R = p.r * 1.3 + off; return [p.x + Math.cos(a) * R, p.z + Math.sin(a) * R];
  };
  const herds = Zn.camps.filter(c => c.herd);
  const beside = (r, p, lo, hi) => { const a = r() * 6.283, d = lo + r() * (hi - lo); return [p.x + Math.cos(a) * d, p.z + Math.sin(a) * d]; };
  const NEAR = {
    open: r => [(r() * 2 - 1) * H, (r() * 2 - 1) * H],
    trees: r => trees.length ? beside(r, r.pick(trees), 2, 4.5) : null,
    rock: r => rocks.length ? beside(r, r.pick(rocks), 2.6, 5) : null,
    rows: r => rows.length ? beside(r, r.pick(rows), 3, 6) : null,
    herd: r => herds.length ? beside(r, r.pick(herds), 5, 10) : null,
    water: r => shore(r) || NEAR.open(r),
    road: r => { const rd = r.pick(Zn.roads), i = 1 + Math.floor(r() * (rd.pts.length - 1)), [x, z] = rd.pts[i], [px, pz] = rd.pts[i - 1], l = Math.hypot(x - px, z - pz) || 1, e = (r() < 0.5 ? -1 : 1) * (rd.w / 2 + 2.6 + r() * 3.5); return [x - (z - pz) / l * e, z + (x - px) / l * e]; },
  };
  for (const name of T.dressing || []) {
    const R = RULES[name] || WILD_DEFAULT, r = rng((seed * 13 + hashStr(name)) >>> 0), herd = HERD.test(name), room = roomOf(name), apart = (R.apart || APART) + (R.row ? 2 * R.row * (R.n[1] - 1) : 0), mine = [];
    const wetOk = /^(gull|crab|rowboat|net_rack)$/.test(name) ? 0.2 : 1;
    // sheaves stand in the field they were cut in, and what is left on a car park stands on its bays; nothing else is in the way of either
    const free = name === 'wheat_sheaf' || T.lot ? open : clear, slope = herd ? 0.4 : UPRIGHT.test(name) ? 0.35 : 0.8;
    const fits = (x, z) => Math.abs(x) < H && Math.abs(z) < H && free(x, z, room) && fall(Zn.land, x, z, room) < slope && vital(x, z, room) && dry(x, z, wetOk) && (herd || openView(x, z));
    const group = (x, z, gap) => {
      if (mine.some(g => Math.hypot(g[0] - x, g[1] - z) < gap) || !fits(x, z)) return false;
      const rot = r() * 6.283, n = herd ? 3 : R.n ? r.int(...R.n) : 1, at = [[x, z]];
      for (let i = 1; i < n && !herd; i++) { const px = x + Math.cos(rot) * R.row * i, pz = z - Math.sin(rot) * R.row * i; if (!fits(px, pz)) break; at.push([px, pz]); }
      for (let k = 0; k < 20 && herd && at.length < n; k++) { const [px, pz] = beside(r, { x, z }, 1.4, 3.2); if (fits(px, pz) && at.every(([ax, az]) => Math.hypot(ax - px, az - pz) > 1)) at.push([px, pz]); }
      if (R.n && at.length < R.n[0]) return false;
      for (const [px, pz] of at) out.push({ name, x: px, z: pz, rot: R.row ? rot + (r() - 0.5) * 0.2 : r() * 6.28, s: 0.85 + r() * 0.24, r: room });
      for (const [px, pz] of at) free.add(px, pz, room);
      mine.push([x, z]); groups.push([x, z]);
      return true;
    };
    const place = (p, r0, r1) => { for (let k = 0; k < 40; k++) if (group(...beside(r, p, r0, r1), 14)) return; };
    for (const p of Zn.pois) if (R.by?.includes(p.kind)) for (let i = 0; i < (R.per || 1); i++) place(p, 4, p.r + 6);
    if (R.hub) { const d = (Zn.cityLayout ? CAPITAL_R : PLAZA_R) + 9; for (let i = 0; i < (Zn.cityLayout ? 3 : 1); i++) place({ x: 0, z: 0 }, d, d + 16); }
    for (let i = 0, k = 0; i < R.wild && k < R.wild * 40; k++) {
      const at = NEAR[R.near](r); if (!at) break;
      if (Math.hypot(...at) < PLAZA_R + 30 || groups.some(g => Math.hypot(g[0] - at[0], g[1] - at[1]) < 14)) continue;      // the wilds: and never a heap of different things
      if (group(...at, apart)) i++;
    }
  }
  return out;
}

// ---------------------------------------------------------------- walls
export const KNOLL = 0.12;                             // the ground swells this much under a rock, times its size (js/scenery.js draws it)
const TRUNK = [0.28, 0.6];                              // a trunk is never thinner or thicker than this to a body, metres
// what stands on legs with room to walk between them: [x, z, r] of each, in the model's own space
const LEGS = { cty_mon_mosskin: [[0, 0, 0.4]], tusk_arch: [[-2, 0, 0.5], [2, 0, 0.5]], ruin_arch: [[-1.5, 0.3, 0.6], [1.6, 0.1, 0.6]], billboard: [[-1.45, -0.55, 0.25], [1.45, -0.55, 0.25]] };
/** The walls of one model where it stands: trunks and round things are circles, long ones boxes. */
export function wallsFor(name, x, z, rot = 0, s = 1) {
  const d = SOLID[name], c = Math.cos(rot), n = Math.sin(rot), at = (lx, lz) => ({ x: x + (lx * c + lz * n) * s, z: z + (lz * c - lx * n) * s });
  if (LEGS[name]) return LEGS[name].map(([lx, lz, r]) => ({ ...at(lx, lz), r: r * s, thin: true }));
  if (!d) return [];
  if (d.trunk) return [{ x, z, r: Math.min(TRUNK[1], Math.max(TRUNK[0], d.trunk * s)), thin: true, tree: true }];
  const w = d.hw ? { ...at(d.x, d.z), hw: d.hw * s, hd: d.hd * s, rot, thin: true } : { x, z, r: d.r * s, thin: true };
  return [climb(w, name, x, z, rot, s)];
}
const climb = (w, name, x, z, rot, s, y = 0) => { const d = SOLID[name]; if (d?.top) { w.up = d.up * s + y; w.lift = { name, x, z, rot, s, y }; } return w; };      // y: what it stands on

const WALLS = new WeakMap();
export function solidsOf(zone, people) { return wallsAll(zone, people).solids; }
export function wallsOf(zone, people) { return wallsAll(zone, people).walls; }
function wallsAll(zone, people) {
  let q = WALLS.get(zone); if (q) return q;
  const P = groundPlan(zone, people), solids = [], add = o => solids.push(...wallsFor(o.name, o.x, o.z, o.rot, o.s));
  P.trees.forEach(add);
  for (const c of P.clutter) if (SOLID_DRESSING(c.name)) add(c);
  // the zone's props: the ones it left open (a loose trolley, an arch) get theirs here, the others get their upper side
  const stood = new Map(); for (const p of [...P.rocks, ...zone.props]) stood.set(p.x + ',' + p.z, p);
  const known = zone.blockers.map(b => { const p = stood.get(b.x + ',' + b.z); return p && SOLID[p.name]?.top ? climb({ ...b }, p.name, p.x, p.z, p.rot || 0, p.s || 1, p.v ? KNOLL * b.r / 1.1 : 0) : b; });
  const shut = new Set(zone.blockers.map(b => b.x + ',' + b.z));
  for (const p of zone.props) if (/^(shop_cart|ruin_arch)$/.test(p.name) && !shut.has(p.x + ',' + p.z)) add(p);
  // a tree somebody can fell (zone.nodes, kind 'tree' or 'fruit') is as solid as any other
  for (const n of zone.nodes) if (n.kind === 'tree' || n.kind === 'fruit') solids.push(...wallsFor(SOLID[n.model]?.trunk ? n.model : 'tree_oak', n.x, n.z, n.rot || 0, n.s || 1));
  // what the server's circles leave open of a Vane store: its docks, its door and the cottage built into its front
  for (const l of zone.landmarks) for (const [lx, lz, hw, hd] of FRONT[l.model] || []) { const s = l.s || 1; solids.push({ ...within(l, lx, lz), hw: hw * s, hd: hd * s, rot: l.rot, thin: true, of: l.model }); }
  WALLS.set(zone, q = { solids, walls: [...known, ...solids] });
  return q;
}
