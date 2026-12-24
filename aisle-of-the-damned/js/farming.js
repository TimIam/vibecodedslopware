// Aisle of the Damned: Farming (docs/FARMING.md). Tim, 2026-12-23: forage potatoes, fruit and seeds in the wild, plant
// them at home and let them grow; catch a cow or a sheep, walk it home and look after it; and "the bigger the houses are,
// the bigger the yard you have".
//
// The yard is behind the building your store is in (your studio flat's when your store is packed or nowhere): out of the
// back door, G.mode 'yard'. What is in it belongs to the character, not to the building: move and it moves with you. A
// yard too small for all of it keeps the rest waiting ("resting": it does not grow, starve or vanish) until you have the room.
//
// Everything runs on the real clock, by the server's time online (aotd.farm_*, supabase/migrations/20261224180000_aotd_farming.sql),
// and js/net.js plays the same rules offline. Pure rules, no DOM. All times are milliseconds.
import { MATERIALS, matOf, gatherSkill } from './items.js';

const MIN = 60e3, HOUR = 60 * MIN;
export const FARM = {
  growMin: { root: [20, 40, 80, 150, 240], crop: [30, 60, 120, 210, 330], herb: [30, 60, 120, 210, 330] },     // minutes to ripe, by tier
  treeHours: [4, 8, 12, 18, 24],         // a sapling to a tree that bears
  fruitHours: [2, 3, 4, 6, 8],           // then fruit again this long after each picking
  yield: { root: [3, 5], crop: [2, 3], herb: [2, 4], fruit: [2, 4] },       // least and most from one harvest
  seedBack: { crop: 0.75, herb: 0.6 },   // a harvest leaves you a seed again (a root is its own seed)
  waterCut: 0.25,                        // watering takes this share off what is left to wait (once a growing, once a fruiting)
  compostBonus: 2,                       // compost dug in: this many more from the next harvest (once a growing, once a fruiting)
  animals: {
    cow: { name: 'Dairy Cow', makes: 'farm_milk', hours: 4, qty: [1, 2], verb: 'Milk' },
    sheep: { name: 'Till-Roll Sheep', makes: 'farm_wool', hours: 6, qty: [1, 2], verb: 'Shear' },
  },
  feedHours: 24,                         // one feed keeps an animal content this long; it makes nothing while hungry and never dies of it
  compostChance: 0.35,                   // with the milk or the wool, a sack of compost
  feed: ['hay_bale', 'root', 'crop'],    // hay, or any root or crop (material ids or uses)
  leadMax: 1,                            // one animal on the lead at a time
  catchSecs: 60,                         // least time between two catches
  catchReach: 3.5,                       // metres
  nameMax: 20,
};

// What can go in the ground: item id -> { item, crop, tier, kind: 'root'|'crop'|'herb'|'tree', gives, req }
// crop is the id a plot remembers (what it gives); req the Farming skill it takes to plant it.
export const PLANTS = {};
for (let t = 1; t <= 5; t++) for (const [kind, from, gives] of [['root', 'root', 'root'], ['crop', 'seed', 'crop'], ['herb', 'herbseed', 'herb'], ['tree', 'sapling', 'fruit']]) {
  const item = matOf(from, t), crop = matOf(gives, t);
  PLANTS[item] = { item, crop, tier: t, kind, gives: crop, req: gatherSkill(t) };
}
export const PLANT_OF = Object.fromEntries(Object.values(PLANTS).map(p => [p.crop, p]));       // by crop id
export const isPlantable = id => !!PLANTS[id];
export const plotKind = plant => (plant.kind === 'tree' ? 'tree' : 'bed');       // a sapling goes in a tree hole, the rest in a bed
/** How long a plant takes from planting to its first harvest, ms. */
export const growMs = plant => (plant.kind === 'tree' ? FARM.treeHours[plant.tier - 1] * HOUR : FARM.growMin[plant.kind][plant.tier - 1] * MIN);
/** How long until a picked tree bears again, ms. */
export const regrowMs = plant => FARM.fruitHours[plant.tier - 1] * HOUR;
export const isFeed = id => id === 'hay_bale' || (MATERIALS[id]?.source === 'farming' && ['root', 'crop'].includes(MATERIALS[id].use));

// ---- plots -----------------------------------------------------------------------------------------------------------
// A plot: { kind: 'bed'|'tree', slot, crop, planted_at, ready_at, grown, watered, compost }
//   grown    a tree that has borne before (it stands full grown and is only waiting for fruit)
//   watered, compost    done for this growing (or fruiting)
/** How a plot stands at `now`: { ready, left (ms), t (0..1 of the way), stage 0..4 }: 0 just planted, 1 sprout, 2 half, 3 nearly, 4 ripe. */
export function plotState(plot, now) {
  const span = Math.max(1, plot.ready_at - plot.planted_at), left = Math.max(0, plot.ready_at - now), t = Math.min(1, Math.max(0, 1 - left / span));
  return { ready: left <= 0, left, t, stage: left <= 0 ? 4 : Math.min(3, Math.floor(t * 4)) };
}
/** ready_at once watered at `now`. */
export const wateredReady = (plot, now) => Math.round(now + (plot.ready_at - now) * (1 - FARM.waterCut));
/** What one harvest gives: [{ id, qty }]. r: rng. */
export function harvestOf(plot, r) {
  const p = PLANT_OF[plot.crop], [a, b] = FARM.yield[p.kind === 'tree' ? 'fruit' : p.kind];
  const out = [{ id: p.gives, qty: a + Math.floor(r() * (b - a + 1)) + (plot.compost ? FARM.compostBonus : 0) }];
  if (FARM.seedBack[p.kind] && r() < FARM.seedBack[p.kind]) out.push({ id: p.item, qty: 1 });
  return out;
}

// ---- animals ---------------------------------------------------------------------------------------------------------
// An animal: { id, kind: 'cow'|'sheep', name, state: 'led'|'yard', slot, fed_until, ready_at }
//   ready_at    its milk or wool is ready then, counted only while it is fed: feeding a hungry one starts the wait again
/** { hungry, ready, left (ms until ready), fedLeft } */
export function animalState(a, now) {
  const hungry = !(a.fed_until > now), done = a.ready_at != null && a.ready_at <= now && a.ready_at <= a.fed_until;
  return { hungry: hungry && !done, ready: done, left: a.ready_at == null ? null : Math.max(0, a.ready_at - now), fedLeft: Math.max(0, (a.fed_until || 0) - now) };
}
/** The animal's clocks once fed at `now`. */
export function fedAt(a, now) {
  const K = FARM.animals[a.kind], st = animalState(a, now);
  return { fed_until: now + FARM.feedHours * HOUR, ready_at: st.ready || (!st.hungry && a.ready_at != null) ? a.ready_at : now + K.hours * HOUR };
}
/** ... and once milked or shorn at `now` (it goes on making while it is fed). */
export const collectedAt = (a, now) => ({ fed_until: a.fed_until, ready_at: now + FARM.animals[a.kind].hours * HOUR });

// ---- the yard's size -------------------------------------------------------------------------------------------------
// Counted off the building's shop floor (its grid, [w, h] cells: 8 x 8 for a studio, 48 x 34 for the dearest grand house),
// which already follows what the building costs. The server's aotd.yard_cap is the same three lines.
export function yardCap(grid) {
  const a = grid[0] * grid[1];
  return { beds: 2 + Math.round(a / 34), trees: 1 + Math.floor(a / 150), animals: 1 + Math.floor(a / 130) };
}

// The yard as a place, metres, centred on 0, 0. The back door is in the middle of the +z edge (you come in walking -z).
// Beds in rows on the left, the pasture on the right, fruit trees along the far fence, a clear path up the middle.
//   { w, d, cap, door: [x, z], spawn: [x, z], beds: [{ slot, x, z }], trees: [{ slot, x, z }], pasture: { x, z, hw, hd },
//     trough: [x, z], pump: [x, z], gate: [x, z] }
export const BED = { w: 2.2, d: 1.5 }, BED_GAP = [0.9, 1.1], TREE_GAP = 4.2, PATH_W = 3;
export function yardLayout(grid) {
  const cap = yardCap(grid);
  const cols = Math.max(2, Math.round(Math.sqrt(cap.beds * 0.8))), rows = Math.ceil(cap.beds / cols);
  const bx = BED.w + BED_GAP[0], bz = BED.d + BED_GAP[1], bedsW = cols * bx, bedsD = rows * bz;
  const area = 22 * cap.animals + 14, penW = Math.max(6, Math.min(Math.sqrt(area * 1.1), 20)), penD = Math.max(5, area / penW);
  const w = Math.max(bedsW + PATH_W + penW + 3, 14);
  const perRow = Math.max(1, Math.floor((w - 3) / TREE_GAP)), treeRows = Math.ceil(cap.trees / perRow), treesD = treeRows * TREE_GAP;
  const front = 3.4, body = Math.max(bedsD, penD + 0.6), d = front + body + treesD + 2, L = -w / 2, B = -d / 2;
  const top = B + 1 + treesD, mid = L + 1.5 + bedsW + PATH_W / 2, beds = [], trees = [];
  for (let i = 0; i < cap.beds; i++) beds.push({ slot: i, x: L + 1.5 + (i % cols + 0.5) * bx, z: d / 2 - front - (Math.floor(i / cols) + 0.5) * bz });       // nearest the door first
  for (let i = 0; i < cap.trees; i++) {
    const row = Math.floor(i / perRow), n = Math.min(perRow, cap.trees - row * perRow), step = w / n;
    trees.push({ slot: i, x: L + (i % perRow + 0.5) * step, z: top - (row + 0.5) * TREE_GAP });
  }
  const pasture = { x: w / 2 - 1 - penW / 2, z: d / 2 - front - penD / 2, hw: penW / 2, hd: penD / 2 };
  return { w, d, cap, door: [mid, d / 2], spawn: [mid, d / 2 - 1.6], beds, trees, pasture, gate: [pasture.x - pasture.hw, pasture.z + pasture.hd - 1.6],
    trough: [pasture.x + pasture.hw - 1.2, pasture.z - pasture.hd + 0.9], pump: [mid + 1.9, d / 2 - 1.5] };
}
export const newFarm = () => ({ plots: [], animals: [] });
/** Is this plot or animal within the yard's room? (Past it, it rests.) */
export const inYard = (cap, kind, slot) => slot < (kind === 'bed' ? cap.beds : kind === 'tree' ? cap.trees : cap.animals);
/** The first free slot of a kind, or -1. */
export function freeSlot(cap, farm, kind) {
  const n = kind === 'bed' ? cap.beds : kind === 'tree' ? cap.trees : cap.animals;
  const used = new Set(kind === 'animal' ? farm.animals.filter(a => a.state === 'yard').map(a => a.slot) : farm.plots.filter(p => p.kind === kind).map(p => p.slot));
  for (let i = 0; i < n; i++) if (!used.has(i)) return i;
  return -1;
}
