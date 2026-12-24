// The yard behind your building (G.mode 'yard'; docs/FARMING.md): where it is, what is solid in it, and which door
// leads to it. Pure rules, no DOM: js/yard-view.js draws the plan made here, js/game.js walks it.
//
//   plan = yardPlan({ grid, race, city })     the layout of js/farming.js with the fences, the furniture and the house
//   plan.canStand                              js/nav.js surface: beds, trunks, fences, pump, trough and furniture solid,
//                                              the pasture's gate open
//   backDoor(shop) / loftDoor()                the way out there from the shop floor, or from the loft
//
// Metres, centred on 0, 0. The house stands along the +z edge with its back door in the middle of the path; you come
// in walking -z. The shop's back wall is its -z wall, so out of the shop and into the yard is one straight walk.
import { yardLayout, BED } from './farming.js';
import { outdoorSurface } from './nav.js';
import * as City from './city.js';
import * as Home from './home.js';
import * as Shop from './shop.js';
import * as W from './world.js';

export const FENCE_H = 1.15, PEN_H = 1.05, GATE_W = 1.9, HOUSE_D = 7;
const WALKER = 0.4;                      // the same radius as in the fields (game.js fieldSurface)

/** The grid the yard is counted from: the building the store is in, else the studio's. */
export function yardGrid(G) {
  const at = G.store && !G.shop?.packed ? G.store.id : G.home?.id;
  return City.plotById(at)?.grid || (G.store && !G.shop?.packed && G.store.grid) || [...Home.HOME.grid];
}
/** The city whose ground it is on: the building's own, else your race's capital. */
export const yardCity = G => (G.store && !G.shop?.packed ? G.store.city : null) || G.home?.city || Home.homeCityOf(G.char?.race);

export function yardPlan({ grid, race = 'hearthfolk', city = null }) {
  const L = yardLayout(grid), W = L.w / 2, D = L.d / 2, [mid] = L.door, P = L.pasture;
  const boxes = [], blockers = [], items = [], fences = [];
  const solid = (x, z, hw, hd, tag) => boxes.push({ x, z, hw, hd, rot: 0, low: true, tag });
  const post = (x, z, r, tag) => blockers.push({ x, z, r, tag });
  // the house: wider for a bigger building, never past the fence corners
  const hw = Math.min((5.4 + grid[0] * 0.35) / 2, W), hx = Math.max(-W + hw, Math.min(W - hw, mid));
  const house = { x: hx, z: D + HOUSE_D / 2, hw, hd: HOUSE_D / 2, x0: hx - hw, x1: hx + hw, face: D, door: mid };
  // what grows
  for (const b of L.beds) solid(b.x, b.z, BED.w / 2 - 0.08, BED.d / 2 - 0.08, 'bed');
  for (const t of L.trees) post(t.x, t.z, 0.32, 'tree');
  // the fence round it all (past the walking edge) and the pasture's, open at the gate
  const E = 0.12;
  const rail = (x0, z0, x1, z1, pen = false) => { if (Math.hypot(x1 - x0, z1 - z0) > 0.3) fences.push({ x0, z0, x1, z1, pen }); };
  rail(-W - E, -D - E, W + E, -D - E); rail(-W - E, -D - E, -W - E, D + E); rail(W + E, -D - E, W + E, D + E);
  rail(-W - E, D + E, house.x0, D + E); rail(house.x1, D + E, W + E, D + E);
  const [x0, x1, z0, z1] = [P.x - P.hw, P.x + P.hw, P.z - P.hd, P.z + P.hd], [gx, gz] = L.gate, g0 = gz - GATE_W / 2, g1 = gz + GATE_W / 2;
  for (const f of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x0, z1, x1, z1], [x0, z0, x0, g0], [x0, g1, x0, z1]]) {
    rail(...f, true);
    solid((f[0] + f[2]) / 2, (f[1] + f[3]) / 2, Math.abs(f[2] - f[0]) / 2 + 0.05, Math.abs(f[3] - f[1]) / 2 + 0.05, 'pen');
  }
  // the pasture's things: the trough at the back, a shelter in the far corner: a roof on posts, open to walk under
  const [tx, tz] = L.trough;
  items.push({ kind: 'trough', x: tx, z: tz, rot: 0 }); solid(tx, tz, 0.85, 0.32, 'trough');
  const sw = Math.min(2.2 + L.cap.animals * 0.22, P.hw * 2 - 3.6, 4.6), sd = 1.7, sx = x0 + 0.35 + sw / 2, sz = z0 + 0.3 + sd / 2;
  items.push({ kind: 'shelter', x: sx, z: sz, rot: 0, w: sw, d: sd }); for (const a of [-1, 1]) post(sx + a * (sw / 2 - 0.08), sz + sd / 2 - 0.08, 0.1, 'shelter');
  // along the house: the pump by the door, the bench, crates from the shop, the compost in the corner; on the other side the rain barrel and the washing
  const wall = D - 0.62;
  items.push({ kind: 'pump', x: L.pump[0], z: L.pump[1], rot: 0 }); post(L.pump[0], L.pump[1], 0.42, 'pump');
  items.push({ kind: 'bench', x: mid + 4.15, z: wall, rot: Math.PI }); solid(mid + 4.15, wall, 0.98, 0.46, 'bench');
  const cx = W - 1.05;
  items.push({ kind: 'compost', x: cx, z: D - 0.95, rot: 0 }); solid(cx, D - 0.95, 0.8, 0.7, 'compost');
  if (cx - 0.8 - (mid + 5.13) > 1.5) { const x = Math.min(mid + 6.3, cx - 1.75); items.push({ kind: 'crates', x, z: wall - 0.03, rot: 0.12 }); solid(x, wall - 0.03, 0.62, 0.5, 'crates'); }
  items.push({ kind: 'barrel', x: mid - 1.75, z: wall + 0.12, rot: 0 }); post(mid - 1.75, wall + 0.12, 0.42, 'barrel');
  const lx = -W + 0.9, len = Math.min(5.4, mid - 2.7 - lx);
  items.push({ kind: 'line', x: lx, z: D - 1.25, rot: 0, len }); post(lx, D - 1.25, 0.12, 'line'); post(lx + len, D - 1.25, 0.12, 'line');
  if (mid - 2.4 - (lx + len) > 2.6) { const x = (lx + len + mid - 2.2) / 2; items.push({ kind: 'seat', x, z: wall + 0.1, rot: Math.PI }); solid(x, wall + 0.1, 0.8, 0.32, 'seat'); }
  // a bigger building's yard has rose arbors over the middle way
  if (grid[0] * grid[1] >= 500) for (const z of D * 2 > 30 ? [D - 8.2, D - 17.6] : [D - 8.2]) { items.push({ kind: 'arbor', x: mid, z, rot: 0 }); for (const a of [-1, 1]) for (const b of [-1, 1]) post(mid + a * 1.28, z + b * 0.95, 0.1, 'arbor'); }
  // lamps where they light a way and stand in nobody's
  const lamps = [], bedTop = Math.min(...L.beds.map(b => b.z)) - BED.d / 2, far = Math.max(...L.trees.map(t => t.z));
  const clear = (x, z, r) => Math.abs(x) < W - 0.2 && Math.abs(z) < D - 0.2
    && !boxes.some(b => Math.hypot(Math.max(Math.abs(x - b.x) - b.hw, 0), Math.max(Math.abs(z - b.z) - b.hd, 0)) < r)
    && !blockers.some(b => Math.hypot(x - b.x, z - b.z) < b.r + (b.tag === 'tree' ? 1.5 : r)) && !lamps.some(l => Math.hypot(x - l.x, z - l.z) < 7);
  const lamp = (x, z) => { if (clear(x, z, 0.14)) lamps.push({ x, z }); };
  lamp(gx - 0.38, g1 + 0.35);
  lamp(mid - 1.72, bedTop - 0.5); lamp(-W + 0.45, bedTop - 0.5); lamp(x1 + 0.5, z0 - 0.45); lamp(x0 - 0.4, z0 - 0.45);
  for (let z = D - 11; z > far + 3; z -= 9) { lamp(-W + 0.45, z); lamp(mid - 1.72, z); }
  lamp(-W + 0.5, -D + 0.5); lamp(W - 0.5, -D + 0.5);
  for (const l of lamps) post(l.x, l.z, 0.14, 'lamp');
  // the house itself: only the camera meets it (the yard ends at its wall)
  const zone = { boxes: [{ x: house.x, z: house.z, hw: house.hw, hd: house.hd, rot: 0 }], blockers: [] };
  const canStand = outdoorSurface(blockers, W, D, { radius: WALKER, boxes });
  // the trodden ways: from the door up the middle to the trees, across to the gate, along the house
  const paths = [
    { w: 1.7, pts: [[mid, D + 1], [mid + 0.12, D - 5], [mid - 0.1, (D + far) / 2], [mid, far + 1.7]] },
    { w: 1.2, pts: [[mid, gz], [gx + 0.8, gz]] },
    { w: 1.3, pts: [[Math.max(-W + 1.5, L.beds[0].x), D - 2.45], [mid, D - 2.3], [Math.min(cx, mid + 5.4), D - 2.35]] },
    { w: 0.9, pts: [[L.trees[0].x, far + 1.7], [mid, far + 1.6], [L.trees[Math.min(L.trees.length, 9) - 1].x, far + 1.7]] },
  ];
  return { layout: L, grid, race, city, ...groundOf(city, race), half: [W, D], cap: L.cap, house, boxes, blockers, items, fences, lamps, paths, zone, canStand, door: [mid, D - 0.55], spawn: L.spawn };
}

// ---------------------------------------------------------------- the back door of the shop
// In the back wall (-z), on the aisle that runs from the front door if it can be, else the nearest free spot; when the
// whole back wall is taken, the left wall (the other one that is drawn). It never stands behind a fixture, on the
// studio's stairs or in the corner where the cauldron is, there is always a way to it from the front door, and it moves
// aside when a fixture comes to stand in front of it. Null: no spot is left at all (then you go round the outside).
//   { wall: 'n' | 'w', at: cells along the wall to the middle of the door, x, z: the cell in front of it }
const BAY = 3.95, STRIP = 0.8;           // the wall's posts (js/shop-room.js walls): the door goes between two of them
const kept = new WeakMap();
export function backDoor(shop) {
  if (!shop) return null;
  const was = kept.get(shop); let sig = shop.w * 97 + shop.d * 389 + (shop.stairs ? 7 : 0);
  for (const f of shop.fixtures) sig = (Math.imul(sig, 31) + f.x * 64 + f.z + f.rot * 4099 + f.type.length * 131) | 0;
  if (was && was.sig === sig) return was.door;
  const walk = reach(shop), n = Math.max(2, Math.round((shop.w + STRIP) / BAY)), m = Math.max(2, Math.round((shop.d + STRIP) / BAY));
  const bay = [(shop.w + STRIP) / (shop.stairs ? 2 : n), (shop.d + STRIP) / (shop.stairs ? 2 : m)];
  const ok = (x, z) => walk.has(x + ',' + z);
  const clash = (at, len, end) => { let c = 0; for (let p = len - STRIP; p < end - 0.5; p += len) c = Math.max(c, 0.95 - Math.abs(at - p)); return Math.max(0, c); };
  let best = null;
  const offer = (door, cost) => { if (!best || cost < best.cost) best = { ...door, cost }; };
  for (let x = 2; x < shop.w - 1; x++) if (ok(x, 0) && !(shop.stairs && Math.abs(x - shop.stairs[0]) < 2)) offer({ wall: 'n', at: x + 0.5, x, z: 0 }, Math.abs(x - shop.door) + 6 * clash(x + 0.5, bay[0], shop.w) + (was?.door?.wall === 'n' && was.door.x === x ? -40 : 0));
  if (!best) for (let z = 2; z < shop.d - 1; z++) if (ok(0, z)) offer({ wall: 'w', at: z + 0.5, x: 0, z }, z + 6 * clash(z + 0.5, bay[1], shop.d));
  const door = best && { wall: best.wall, at: best.at, x: best.x, z: best.z };
  kept.set(shop, { sig, door });
  return door;
}
// the cells you can walk to from the front door
function reach(shop) {
  const occ = Shop.occupied(shop), seen = new Set(), todo = [[shop.door, shop.d - 1]];
  while (todo.length) {
    const [x, z] = todo.pop(), k = x + ',' + z;
    if (x < 0 || z < 0 || x >= shop.w || z >= shop.d || seen.has(k) || occ.has(k)) continue;
    seen.add(k); todo.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]);
  }
  return seen;
}
// The loft's: between the desk and the bank chest, down the outside steps (js/home.js LOFT).
export const loftDoor = () => ({ wall: 'n', at: 5.5, x: 5, z: 0 });
/** Does this shop or loft show a door to your yard? */
export const doorOf = (room, loft = false) => (loft ? loftDoor() : backDoor(room));

// ---------------------------------------------------------------- the country round it
// The ground and the sky are those of the zone the building's city stands in (scenery-themes.js names), the town's own
// in Brindlemarket. style: whose hands built the neighbours.
const GROUND = {
  crumbton: { theme: 'farm', style: 'hearthfolk' }, mulch_halls: { theme: 'glowwood', style: 'mosskin' }, gearhold: { theme: 'terraces', style: 'brassborn' },
  snoutfall: { theme: 'steppe', style: 'tuskling' }, wickhaven: { theme: 'isle', style: 'glimmerfae' }, brindlemarket: { theme: 'town', style: 'hearthfolk' },
};
export function groundOf(city, race) {
  const g = GROUND[city] || GROUND[Home.homeCityOf(race)] || GROUND.crumbton, c = W.CITIES.find(q => q.id === city);
  return { ...g, region: g.theme === 'town' ? null : W.ZONE[c?.zone]?.region || null };
}
