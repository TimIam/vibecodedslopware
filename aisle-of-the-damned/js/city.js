// Aisle of the Damned: the cities. Brindlemarket (the trade city at the end of the Middling Wood road) and the
// five race capitals, each a real town of streets and buildings, every building a property with a stable id
// that can be rented or bought (js/property.js, docs/MASSIVE-WORLD.md sections 4 and 5). Pure and deterministic:
// buildCity(id) returns the same city every time, in node and in the browser. No DOM, no three.js.
//
//   buildCity(cityId) -> {
//     id, name, kind: 'trade' | 'capital', style, half: [hx, hz] (trade) | r (capital), seed,
//     gates:     [{ id, to, x, z, rot, door: [x, z] }]          road gates in the wall (to: the zone it leads to)
//     streets:   [{ id, name, kind: 'avenue'|'road'|'lane'|'quay'|'ring', w, pts: [[x, z], ...] }]
//     squares:   [{ id, name, x, z, hw, hd } | { id, name, x, z, r }]   paved open places (the market square, a plaza)
//     water:     [{ id, kind: 'river', x, z, hw, hd, rot }]     not walkable (also in boxes)
//     districts: [{ id, name, x, z, r }]
//     plots:     [{ id: 'brindle_017', name, address, district, tier, x, z, w, d, rot, door: [x, z], street,
//                   price, rentDay, grid: [gw, gh], model, mscale: [sx, sy, sz] }]
//     civic:     [{ id, kind: 'bank'|'smithy'|'guild'|'inn'|'auction'|'cellar'|'duel'|'gate'|'vendor'|'fountain'|'lettings',
//                   label, x, z, door: [x, z], rot, w, d, model, mscale, npc, pvpOnly }]
//     walls:     [{ x0, z0, x1, z1 }]                           wall runs (rendered as low stone walls)
//     lamps:     [[x, z, rot]]                                  street lamps along the streets
//     npcSpots:  { [npcId]: [x, z] }                            where Brindlemarket's townsfolk stand
//     blockers:  [{ x, z, r }]  and  boxes: [{ x, z, hw, hd, rot }]   for nav.js outdoorSurface (game.js)
//   }
//
// Box convention (the same as three.js rotation.y): a box's local x runs along its width (hw), local z along its
// depth (hd); local (lx, lz) is at world (x + lx cos rot + lz sin rot, z - lx sin rot + lz cos rot). A building's
// door is on its local +z face, so a plot with rot faces (sin rot, cos rot), toward its street.
//
// Plot ids are the generation order and must stay stable (the server keys aotd.properties on them): add new
// streets at the END of a city's street list, never reorder or remove one.
import { TOWN_HALF, CAPITAL_R, PLAZA_R } from './scale.js';
import { PROPERTY } from './economy.js';
import * as W from './world.js';
import { rng, hashStr } from './rng.js';
import { HOME, FLATS_DOOR, FLATS_NAME, isStudio, studioCity } from './home.js';

// Footprint (m) and shop floor (cells) of each tier. Price and rent come from economy.js PROPERTY.
// The shop floor is a room of its own and is bigger than the building looks from the street (Tim, 2026-12-20:
// "make the shop interiors bigger too"), and it follows what the building costs (Tim, 2026-12-20: "some should be
// smaller or bigger based on the cost of the space. higher level ones should be larger as you go up"): `grid` is
// the floor of a building at its tier's list price (economy.js PROPERTY.tiers), and floorFor() adds or takes away
// `per` rows or columns for every 5% the building costs above or below that price (the district factors,
// DISTRICT_FACTOR), keeping the tier's shape. The tiers are spaced so that a pricier building never has a smaller
// floor in either direction, anywhere: the cheapest stall (a capital's, 1,900 g) is 10 x 9, a docks stall 11 x 9,
// a Market Square stall 14 x 11, the dearest grand house (Lantern Hill, 291,600 g) 48 x 34 (tools/logic.test.mjs
// checks every plot). The server keeps the same grids (aotd.city_plots; migration
// 20261221110000_aotd_price_floors_and_fixtures.sql set the live ones).
export const TIERS = {
  stall: { w: 6, d: 5, grid: [12, 10], per: 1, label: 'Market stall' },
  small: { w: 10, d: 8, grid: [18, 14], per: 1, label: 'Small shop' },
  medium: { w: 14, d: 11, grid: [27, 19], per: 1, label: 'Shop' },
  large: { w: 20, d: 14, grid: [35, 25], per: 1.5, label: 'Large shop' },
  grand: { w: 28, d: 20, grid: [44, 31], per: 2, label: 'Grand house' },
  // Every character's own studio flat behind the Studio Flats door on their capital's plaza (js/home.js): never
  // built along a street (not in TIER_ORDER), never for sale or to let, the smallest floor there is.
  studio: { w: 6, d: 5, grid: [...HOME.grid], per: 0, label: 'Studio flat' },
};
export const FLOOR_STEP = 0.05;   // `per` rows or columns for every 5% of price off the tier's list price
// One row or column more (up) or fewer: whichever keeps the floor nearer the tier's shape (a tie: a column).
function floorStep([w, h], aspect, up) {
  const a = up ? [w + 1, h] : [w - 1, h], b = up ? [w, h + 1] : [w, h - 1];
  return Math.abs(Math.log(a[0] / a[1] / aspect)) <= Math.abs(Math.log(b[0] / b[1] / aspect)) ? a : b;
}
// How many steps a building of this tier at this price is off its tier's list-price floor.
export const floorSteps = (tier, price) => Math.round(Math.log(price / PROPERTY.tiers[tier].price) / Math.log(1 + FLOOR_STEP) * TIERS[tier].per);
// The shop floor [w, h] of a building of this tier at this price. Every plot's grid is this (finishPlot), and
// tools/gen-field-terrain.mjs writes it to aotd.city_plots.
export function floorFor(tier, price) {
  const T = TIERS[tier], n = floorSteps(tier, price), aspect = T.grid[0] / T.grid[1];
  let g = [...T.grid];
  for (let i = 0; i < Math.abs(n); i++) g = floorStep(g, aspect, n > 0);
  return g;
}
export const TIER_ORDER = ['stall', 'small', 'medium', 'large', 'grand'];

// The stand-in models' own footprints (x width, z depth, y height; door on +z), measured from assets/blockout.
// Codex replaces them with real building shells per tier and style (docs/MASSIVE-WORLD.md section 8).
export const MODEL_SIZE = {
  town_store: [10, 8.1, 7.2], town_smithy: [8.1, 7.8, 7.5], town_guildhall: [11, 10.2, 13.8], town_gate: [14.4, 2.1, 9.2],
  bld_vane_warehouse: [12.4, 10.5, 8.9], bld_cellar_hatch: [2.9, 2.8, 1.7],
  bld_store_hearthfolk: [10.4, 7.6, 7.5], bld_store_mosskin: [9.4, 8.8, 7.2], bld_store_brassborn: [9.6, 7.3, 8.1], bld_store_tuskling: [8.8, 8.7, 5.6], bld_store_glimmerfae: [8.2, 8.4, 7.2],
  bld_house_hearthfolk: [5.8, 4.9, 5.6], bld_house_mosskin: [5.6, 5.6, 4.7], bld_house_brassborn: [5.4, 4.3, 5.7], bld_house_tuskling: [6, 5.2, 4.5], bld_house_glimmerfae: [4.4, 5.6, 5.5],
  bld_capital_hearthfolk: [13.6, 7.2, 6.6], bld_capital_mosskin: [9, 8, 9.6], bld_capital_brassborn: [10.3, 6.6, 8.9], bld_capital_tuskling: [13.1, 11, 6.3], bld_capital_glimmerfae: [12, 12.3, 14.4],
};
// How a stand-in is stretched onto a footprint: x and z to fit, y by the smaller stretch so tall shells stay sane.
export function modelScale(model, w, d) {
  const s = MODEL_SIZE[model] || [w, d, 6];
  const sx = w / s[0], sz = d / s[1], sy = Math.max(0.8, Math.min(1.5, Math.min(sx, sz) ** 0.6));
  return [+sx.toFixed(3), +sy.toFixed(3), +sz.toFixed(3)];
}

// Stand-ins by style and tier. Brindlemarket is the cosmopolitan trade town: its districts mix every race's
// shopfronts. A capital builds in its own race's style.
const RACE_STYLE = race => ({
  stall: [`bld_house_${race}`], small: [`bld_store_${race}`], medium: [`bld_store_${race}`],
  large: [`bld_capital_${race}`], grand: [`bld_capital_${race}`],
});
const DISTRICT_STYLE = {
  market: { stall: ['bld_house_hearthfolk', 'bld_house_brassborn', 'bld_house_tuskling'], small: ['bld_store_hearthfolk', 'town_store'] },
  merchant_row: { small: ['town_store', 'bld_store_hearthfolk', 'bld_store_brassborn'], medium: ['town_store', 'bld_store_brassborn', 'bld_store_hearthfolk', 'bld_store_glimmerfae'], large: ['bld_vane_warehouse', 'bld_capital_brassborn'] },
  craftsmen: { small: ['bld_store_brassborn', 'town_smithy', 'bld_store_tuskling'], medium: ['bld_store_brassborn', 'town_store', 'town_smithy'], large: ['bld_vane_warehouse', 'bld_capital_brassborn'] },
  docks: { small: ['bld_store_brassborn', 'bld_store_tuskling'], medium: ['bld_vane_warehouse', 'bld_store_brassborn'], large: ['bld_vane_warehouse'], grand: ['bld_vane_warehouse'] },
  old_town: { stall: ['bld_house_hearthfolk', 'bld_house_hearthfolk', 'bld_house_mosskin', 'bld_house_tuskling'], small: ['bld_store_hearthfolk', 'bld_store_hearthfolk', 'bld_store_mosskin', 'town_store'], medium: ['bld_store_hearthfolk', 'town_store', 'town_store'] },
  lantern_hill: { medium: ['bld_store_glimmerfae', 'bld_store_brassborn', 'town_store'], large: ['bld_capital_hearthfolk', 'bld_capital_brassborn', 'town_guildhall'], grand: ['town_guildhall', 'bld_capital_hearthfolk', 'bld_capital_brassborn'] },
};
// Tier mix per district (weights) and what a district does to the price.
const DISTRICT_TIERS = {
  market: { small: 1 },
  merchant_row: { small: 0.35, medium: 0.45, large: 0.2 },
  craftsmen: { small: 0.45, medium: 0.4, large: 0.15 },
  docks: { small: 0.15, medium: 0.35, large: 0.5 },
  old_town: { stall: 0.2, small: 0.55, medium: 0.25 },
  lantern_hill: { medium: 0.15, large: 0.35, grand: 0.5 },
  capital: { stall: 0.25, small: 0.45, medium: 0.25, large: 0.05 },
  capital_outer: { small: 0.3, medium: 0.4, large: 0.25, grand: 0.05 },
};
export const DISTRICT_FACTOR = { market: 1.15, merchant_row: 1.1, craftsmen: 0.95, docks: 0.9, old_town: 0.9, lantern_hill: 1.2, capital: 0.85, capital_outer: 0.85 };

const ADJ = ['Gilded', 'Crooked', 'Humble', 'Rusty', 'Lucky', 'Dented', 'Merry', 'Sleepy', 'Bent', 'Honest', 'Dusty', 'Brass', 'Velvet', 'Mouldy', 'Wandering',
  'Blessed', 'Cursed', 'Half-Price', 'Midnight', 'Third', 'Leaky', 'Golden', 'Haunted', 'Thrifty', 'Patient', 'Greasy', 'Tidy', 'Restless', 'Copper', 'Last'];
const NOUN = ['Ladle', 'Ledger', 'Spoon', 'Scale', 'Kettle', 'Basket', 'Lantern', 'Barrel', 'Thimble', 'Coin', 'Mitten', 'Turnip', 'Anvil', 'Candle', 'Pantry',
  'Larder', 'Cart', 'Hook', 'Button', 'Bucket', 'Receipt', 'Till', 'Trolley', 'Aisle', 'Shelf', 'Crate', 'Pickle', 'Biscuit', 'Bell', 'Teapot'];
const SURNAME = ['Brindle', 'Vane', 'Marrow', 'Quill', 'Tally', 'Grommet', 'Wick', 'Thistle', 'Copperpot', 'Mulch', 'Snout', 'Hearth', 'Gilt', 'Lamplight', 'Crumb'];
const HALL = ['House', 'Hall', 'Manor', 'Lodge', 'Court'];
const WAREHOUSE = ['Warehouse', 'Stores', 'Depot', 'Bonded Store', 'Granary'];

// ------------------------------------------------------------------ geometry
const cs = b => [Math.cos(b.rot || 0), Math.sin(b.rot || 0)];
export function toLocal(b, x, z) { const [c, s] = cs(b), dx = x - b.x, dz = z - b.z; return [c * dx - s * dz, s * dx + c * dz]; }
export function toWorld(b, lx, lz) { const [c, s] = cs(b); return [b.x + c * lx + s * lz, b.z - s * lx + c * lz]; }
export function inBox(b, x, z, pad = 0) { const [lx, lz] = toLocal(b, x, z); return Math.abs(lx) < b.hw + pad && Math.abs(lz) < b.hd + pad; }
export function boxDist(b, x, z) { const [lx, lz] = toLocal(b, x, z); const ax = Math.max(0, Math.abs(lx) - b.hw), az = Math.max(0, Math.abs(lz) - b.hd); return Math.hypot(ax, az); }
export function boxCorners(b) { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => toWorld(b, sx * b.hw, sz * b.hd)); }
// Separating axis test of two boxes, each grown by pad.
export function boxesOverlap(a, b, pad = 0) {
  const A = { ...a, hw: a.hw + pad, hd: a.hd + pad }, B = { ...b, hw: b.hw + pad, hd: b.hd + pad };
  const ca = boxCorners(A), cb = boxCorners(B);
  for (const o of [A, B]) {
    const [c, s] = cs(o);
    for (const ax of [[c, -s], [s, c]]) {
      const pa = ca.map(([x, z]) => x * ax[0] + z * ax[1]), pb = cb.map(([x, z]) => x * ax[0] + z * ax[1]);
      if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
    }
  }
  return true;
}
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
// Distance from a point to a street's centre line.
export function streetDist(st, x, z) { let d = Infinity; for (let i = 1; i < st.pts.length; i++) d = Math.min(d, segDist(x, z, ...st.pts[i - 1], ...st.pts[i])); return d; }
// Does the box come within the street's half width (plus pad) anywhere? Samples the street every metre near it.
export function boxOnStreet(b, st, pad = 0) {
  const reach = Math.hypot(b.hw, b.hd) + st.w / 2 + pad + 1;
  for (let i = 1; i < st.pts.length; i++) {
    const [ax, az] = st.pts[i - 1], [bx, bz] = st.pts[i];
    if (segDist(b.x, b.z, ax, az, bx, bz) > reach) continue;
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len));
    for (let k = 0; k <= n; k++) { const t = k / n; if (boxDist(b, ax + (bx - ax) * t, az + (bz - az) * t) < st.w / 2 + pad) return true; }
  }
  return false;
}
// The server takes boxes no bigger than 24 m corner to centre (docs/MASSIVE-WORLD.md, collision shapes): a long one
// (the river, a wall run) goes in as a row of pieces of at most 16 x 16 m half extents.
export function splitBox(b, max = 16) {
  const nx = Math.max(1, Math.ceil(b.hw / max - 1e-9)), nz = Math.max(1, Math.ceil(b.hd / max - 1e-9)), out = [];
  if (nx === 1 && nz === 1) return [b];
  const hw = b.hw / nx, hd = b.hd / nz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const [x, z] = toWorld(b, -b.hw + hw * (2 * i + 1), -b.hd + hd * (2 * j + 1));
    out.push({ ...b, x: +x.toFixed(3), z: +z.toFixed(3), hw: +hw.toFixed(3), hd: +hd.toFixed(3) });
  }
  return out;
}
const plotBox = p => ({ x: p.x, z: p.z, hw: p.w / 2, hd: p.d / 2, rot: p.rot });

// ------------------------------------------------------------------ layouts
// Brindlemarket, 600 x 480 m. The Middling Wood road comes in through the south gate (+z) and becomes Merchant
// Row, the avenue of shops that runs up to the Market Square (fountain, pawnbroker, stalls, the bank and the guild
// hall on its north side). West of the square: the Craftsmen's Quarter and, north of it, Old Town. East: the
// Docks on the river that bounds the city. North-east up the hill: Lantern Hill's grand houses.
const BRINDLE = {
  districts: [
    { id: 'market', name: 'Market Square', x: 0, z: 0, r: 46 },
    { id: 'merchant_row', name: 'Merchant Row', x: 20, z: 140, r: 110 },
    { id: 'craftsmen', name: 'Craftsmen\'s Quarter', x: -170, z: 90, r: 130 },
    { id: 'docks', name: 'The Docks', x: 185, z: 40, r: 120 },
    { id: 'old_town', name: 'Old Town', x: -150, z: -130, r: 130 },
    { id: 'lantern_hill', name: 'Lantern Hill', x: 120, z: -150, r: 120 },
  ],
  // Order matters for plot ids: append only.
  streets: [
    { id: 'merchant_row', name: 'Merchant Row', kind: 'avenue', w: 14, pts: [[0, 236], [0, 36]], sides: [1, -1], gap: [2, 4], start: 8 },
    { id: 'lantern_rise', name: 'Lantern Rise', kind: 'road', w: 10, pts: [[0, -36], [0, -90], [30, -140], [90, -175], [170, -196], [236, -200]], sides: [1, -1], gap: [3, 6], start: 26 },
    { id: 'dock_street', name: 'Dock Street', kind: 'road', w: 10, pts: [[36, 0], [236, 0]], sides: [1, -1], gap: [2, 5], start: 12 },
    { id: 'anvil_street', name: 'Anvil Street', kind: 'road', w: 10, pts: [[-36, 0], [-284, 0]], sides: [1, -1], gap: [2, 5], start: 34 },
    { id: 'the_quay', name: 'The Quay', kind: 'quay', w: 10, pts: [[236, 224], [236, -224]], sides: [1], gap: [8, 14], start: 6 },
    { id: 'tallow_lane', name: 'Tallow Lane', kind: 'lane', w: 7, pts: [[-100, 0], [-100, 150], [-70, 196]], sides: [1, -1], gap: [3, 7], start: 8 },
    { id: 'bellows_lane', name: 'Bellows Lane', kind: 'lane', w: 7, pts: [[-195, 0], [-195, 205]], sides: [1, -1], gap: [3, 7], start: 8 },
    { id: 'cinder_row', name: 'Cinder Row', kind: 'lane', w: 7, pts: [[-284, 112], [-100, 112]], sides: [1, -1], gap: [3, 7], start: 6 },
    { id: 'weavers_walk', name: 'Weaver\'s Walk', kind: 'lane', w: 7, pts: [[0, 150], [130, 150], [130, 0]], sides: [1, -1], gap: [3, 7], start: 14 },
    { id: 'saltgate_lane', name: 'Saltgate Lane', kind: 'lane', w: 7, pts: [[130, 75], [236, 75]], sides: [1, -1], gap: [3, 5], start: 8 },
    { id: 'rope_walk', name: 'Rope Walk', kind: 'lane', w: 7, pts: [[165, 0], [165, -110], [236, -110]], sides: [1, -1], gap: [3, 5], start: 8 },
    { id: 'crook_street', name: 'Crook Street', kind: 'road', w: 8, pts: [[0, -62], [-280, -62]], sides: [1, -1], gap: [2, 4], start: 14 },
    { id: 'pudding_lane', name: 'Pudding Lane', kind: 'lane', w: 7, pts: [[-120, -62], [-120, -224]], sides: [1, -1], gap: [3, 7], start: 8 },
    { id: 'gutter_lane', name: 'Gutter Lane', kind: 'lane', w: 7, pts: [[-225, -62], [-225, -224]], sides: [1, -1], gap: [3, 7], start: 8 },
    { id: 'old_wall_street', name: 'Old Wall Street', kind: 'lane', w: 7, pts: [[-284, -160], [-40, -160], [0, -90]], sides: [1, -1], gap: [3, 7], start: 6 },
    { id: 'lamplighter_crescent', name: 'Lamplighter Crescent', kind: 'road', w: 8, pts: [[30, -140], [70, -100], [150, -95], [205, -140]], sides: [1, -1], gap: [4, 8], start: 10 },
    { id: 'gilded_mews', name: 'Gilded Mews', kind: 'lane', w: 7, pts: [[90, -175], [90, -224]], sides: [1, -1], gap: [4, 6], start: 8 },
  ],
  maxPlots: {},
};

const PICK = (r, weights) => { let t = r() * Object.values(weights).reduce((a, b) => a + b, 0); for (const [k, w] of Object.entries(weights)) { if ((t -= w) <= 0) return k; } return Object.keys(weights)[0]; };

function makeNamer(r) {
  const used = new Set();
  return (tier, district) => {
    for (let k = 0; k < 40; k++) {
      let n;
      if (tier === 'grand' || (district === 'lantern_hill' && tier !== 'medium')) n = `${r.pick(SURNAME)} ${r.pick(HALL)}`;
      else if (district === 'docks' && tier !== 'small') n = `${r.pick(SURNAME)} ${r.pick(WAREHOUSE)}`;
      else if (tier === 'stall') n = `The ${r.pick(ADJ)} ${r.pick(NOUN)} Stall`;
      else n = `The ${r.pick(ADJ)} ${r.pick(NOUN)}`;
      if (!used.has(n)) { used.add(n); return n; }
    }
    return `Unit ${used.size + 1}`;
  };
}

function finishPlot(c, p, r) {
  const T = TIERS[p.tier], P = PROPERTY.tiers[p.tier], f = DISTRICT_FACTOR[p.district] ?? 1;
  const models = (c.style === 'brindle' ? DISTRICT_STYLE[p.district]?.[p.tier] : null) || (c.race ? RACE_STYLE(c.race)[p.tier] : null) || DISTRICT_STYLE.merchant_row[p.tier] || ['town_store'];
  p.model = r.pick(models);
  p.mscale = modelScale(p.model, p.w, p.d);
  p.price = Math.round(P.price * f / 50) * 50;
  p.rentDay = Math.max(1, Math.round(P.rentDay * f));
  p.grid = floorFor(p.tier, p.price);
  p.zone = c.kind === 'trade' ? 'town' : c.zone;
  p.step = toWorld({ x: p.x, z: p.z, rot: p.rot }, 0, p.d / 2 + 1.4).map(v => +v.toFixed(2));   // where you stand to use the door
  p.exit = toWorld({ x: p.x, z: p.z, rot: p.rot }, 0, p.d / 2 + 1).map(v => +v.toFixed(2));    // where you come out (the server's exit point)
  return p;
}

function districtAt(c, x, z) {
  if (c.kind === 'capital') return c.districts[Math.hypot(x, z) < 82 ? 0 : 1];
  let best = c.districts[0], bd = Infinity;
  for (const d of c.districts) { const k = Math.hypot(x - d.x, z - d.z) / d.r; if (k < bd) { bd = k; best = d; } }
  return best;
}

// Can a building stand here: inside the city, off every street, square, river and civic building and clear of
// every other plot (a 1.5 m alley at least).
function fits(c, box, ignoreStreet) {
  const m = 3;
  if (c.kind === 'trade') { for (const [x, z] of boxCorners(box)) if (Math.abs(x) > c.half[0] - m || Math.abs(z) > c.half[1] - m) return false; }
  else for (const [x, z] of boxCorners(box)) if (Math.hypot(x, z) > c.r - m) return false;
  for (const st of c.streets) if (st !== ignoreStreet && boxOnStreet(box, st, 0.8)) return false;
  if (ignoreStreet && boxOnStreet(box, ignoreStreet, 0.4)) return false;
  for (const sq of c.squares) {
    if (sq.r != null) { if (boxDist(box, sq.x, sq.z) < sq.r) return false; }
    else if (boxesOverlap(box, { x: sq.x, z: sq.z, hw: sq.hw, hd: sq.hd, rot: 0 }, 0.5)) return false;
  }
  for (const w of c.water) if (boxesOverlap(box, w, 2)) return false;
  for (const cv of c.civic) if (cv.w && boxesOverlap(box, { x: cv.x, z: cv.z, hw: cv.w / 2, hd: cv.d / 2, rot: cv.rot }, 1.5)) return false;
  for (const g of c.gates) if (Math.hypot(box.x - g.x, box.z - g.z) < 16) return false;
  for (const p of c.plots) if (boxesOverlap(box, plotBox(p), 0.75)) return false;
  return true;
}

// Line one side of a street with buildings, doors on the street.
function lineStreet(c, st, side, r, counts, caps, prefix, tierFor) {
  let num = side > 0 ? 1 : 2, carry = st.start ?? 6;
  for (let i = 1; i < st.pts.length; i++) {
    const [ax, az] = st.pts[i - 1], [bx, bz] = st.pts[i];
    const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
    const nx = -dz * side, nz = dx * side;               // the side's outward normal
    const rot = Math.atan2(-nx, -nz);                   // door (local +z) faces back toward the street
    let t = i === 1 ? carry : Math.max(1.5, carry);
    while (t < len - 4) {
      const mx = ax + dx * t, mz = az + dz * t, dist = districtAt(c, mx + nx * 12, mz + nz * 12);
      if ((counts[dist.id] || 0) >= (caps[dist.id] ?? Infinity)) { t += 6; continue; }
      let tier = tierFor(dist, r), placed = false;
      for (let k = TIER_ORDER.indexOf(tier); k >= 0 && !placed; k--) {
        tier = TIER_ORDER[k];
        const T = TIERS[tier];
        if (t + T.w > len + (i < st.pts.length - 1 ? T.w * 0.6 : -3)) continue;
        const set = st.w / 2 + 1.6, along = t + T.w / 2;
        const box = { x: ax + dx * along + nx * (set + T.d / 2), z: az + dz * along + nz * (set + T.d / 2), hw: T.w / 2, hd: T.d / 2, rot };
        if (!fits(c, box, st)) continue;
        const door = [+(ax + dx * along + nx * set).toFixed(2), +(az + dz * along + nz * set).toFixed(2)];
        const p = { id: `${prefix}_${String(c.plots.length + 1).padStart(3, '0')}`, city: c.id, name: '', address: `${num} ${st.name}`, district: dist.id, tier,
          x: +box.x.toFixed(2), z: +box.z.toFixed(2), w: T.w, d: T.d, rot: +rot.toFixed(4), door, street: st.id };
        c.plots.push(p); counts[dist.id] = (counts[dist.id] || 0) + 1; num += 2;
        t += T.w + r.int(st.gap[0], st.gap[1]); placed = true;
      }
      if (!placed) t += 2;
    }
    carry = t - len;
  }
}

function brindlemarket() {
  const [hx, hz] = TOWN_HALF, r = rng(hashStr('brindlemarket') + 3);
  const c = { id: 'brindlemarket', name: 'Brindlemarket', kind: 'trade', style: 'brindle', race: null, half: [hx, hz], seed: hashStr('brindlemarket'),
    gates: [], streets: BRINDLE.streets.map(s => ({ ...s, pts: s.pts.map(p => [...p]) })), squares: [], water: [], districts: BRINDLE.districts.map(d => ({ ...d })),
    plots: [], civic: [], walls: [], lamps: [], npcSpots: {}, blockers: [], boxes: [] };
  const SQ = 36;
  c.squares.push({ id: 'market_square', name: 'Market Square', x: 0, z: 0, hw: SQ, hd: SQ });
  const riverX0 = hx - 48;      // the west bank: 4 m past the dock stalls on the Quay's river side
  c.water.push({ id: 'river', kind: 'river', name: 'The Brindle', x: (riverX0 + hx) / 2, z: 0, hw: (hx - riverX0) / 2, hd: hz, rot: 0 });
  c.gates.push({ id: 'gate_wood', to: 'middling_wood', label: 'Road to the Middling Wood (the Two Rocks)', x: 0, z: hz - 4, rot: Math.PI, door: [0, hz - 8] });
  // civic buildings (w x d boxes, doors on +z unless rot says otherwise); NPCs and small things have no box
  const civ = (o) => { const cv = { rot: 0, ...o }; if (cv.w && !cv.door) cv.door = toWorld({ x: cv.x, z: cv.z, rot: cv.rot }, 0, cv.d / 2 + 0.6).map(v => +v.toFixed(2)); if (cv.model && cv.w) cv.mscale = modelScale(cv.model, cv.w, cv.d); c.civic.push(cv); return cv; };
  civ({ id: 'fountain', kind: 'fountain', label: 'The Brindle Fountain', x: 0, z: 0, r: 5.5, door: [0, 7] });
  civ({ id: 'vendor', kind: 'vendor', label: 'Pawnbroker Quill (vendor)', x: -14, z: 12, door: [-14, 13.6], npc: 'staff_janitor' });
  civ({ id: 'lettings', kind: 'lettings', label: 'Brindle & Daughters, Lettings (rent or buy a building)', x: 14, z: 12, door: [14, 13.6], npc: 'staff_cashier' });
  civ({ id: 'auction', kind: 'auction', label: 'Notice board: buildings for sale and to let', x: 9, z: -14, door: [9, -12.6], model: 'fix_sign_price' });
  civ({ id: 'cellar', kind: 'cellar', label: 'Founders\' Stall trapdoor: The Root Cellar (dungeon, level 5)', x: -20, z: 24, door: [-20, 25.5], model: 'bld_cellar_hatch' });
  civ({ id: 'duel', kind: 'duel', label: 'Duel Post (PvP test fight)', x: 20, z: 24, door: [20, 25.5], model: 'fix_sign_price', pvpOnly: true });
  civ({ id: 'bank', kind: 'bank', label: 'The Counting House (bank)', x: -24, z: -48, w: 22, d: 16, model: 'town_guildhall' });
  civ({ id: 'guild', kind: 'guild', label: 'Guild Hall (groups and syndicates)', x: 24, z: -48, w: 18, d: 16, model: 'town_guildhall' });
  civ({ id: 'smithy', kind: 'smithy', label: 'Smithy (professions, crafting, supplies)', x: -56, z: -13, w: 12, d: 11, model: 'town_smithy' });
  civ({ id: 'inn', kind: 'inn', label: 'The Wandering Aisle (inn: rest)', x: 24, z: 54, w: 14, d: 16, rot: -Math.PI / 2, model: 'town_store' });
  // the market stalls round the square, facing the fountain
  const stalls = [];
  for (const z of [-21, -13, 13, 21]) { stalls.push([-28.5, z, Math.PI / 2]); stalls.push([28.5, z, -Math.PI / 2]); }
  for (const x of [-19, -11, 11, 19]) stalls.push([x, -29, 0]);
  for (const x of [-30, 30]) stalls.push([x, 30, Math.PI]);
  let sn = 1;
  for (const [x, z, rot] of stalls) {
    const T = TIERS.stall, door = toWorld({ x, z, rot }, 0, T.d / 2 + 0.6).map(v => +v.toFixed(2));
    c.plots.push({ id: `brindle_${String(c.plots.length + 1).padStart(3, '0')}`, city: c.id, name: '', address: `Stall ${sn++}, Market Square`, district: 'market', tier: 'stall',
      x, z, w: T.w, d: T.d, rot: +rot.toFixed(4), door, street: 'market_square' });
  }
  const counts = { market: c.plots.length };
  const tierFor = (d, rr) => PICK(rr, DISTRICT_TIERS[d.id] || DISTRICT_TIERS.merchant_row);
  for (const st of c.streets) for (const side of st.sides) lineStreet(c, st, side, r, counts, BRINDLE.maxPlots, 'brindle', tierFor);
  // the wharf: paved from the Quay's edge to the water, under the dock stalls (added after the plots: it moves none)
  const quay = c.streets.find(s => s.id === 'the_quay');
  c.squares.push({ id: 'wharf', name: 'The Wharf', x: (quay.pts[0][0] + quay.w / 2 + riverX0) / 2, z: 0, hw: (riverX0 - quay.pts[0][0] - quay.w / 2) / 2 + 0.5, hd: hz - 16 });
  // walls on three sides (the river is the fourth), the gate in the south wall
  const m = 2;
  c.walls.push({ x0: -hx + m, z0: hz - m, x1: -9, z1: hz - m }, { x0: 9, z0: hz - m, x1: riverX0, z1: hz - m });
  c.walls.push({ x0: -hx + m, z0: -hz + m, x1: riverX0, z1: -hz + m }, { x0: -hx + m, z0: -hz + m, x1: -hx + m, z1: hz - m });
  c.npcSpots = { npc_auntie_brindle: [-7, -9], npc_beadle_quill: [7, -9], npc_tagwell: [-56, -4], npc_prosper_vane: [10, 20],
    giver_0: [-11, 5], giver_1: [11, 5], giver_2: [16, -4], giver_3: [-16, -4] };
  return finish(c, r);
}

// A race capital: a walled round city of radius CAPITAL_R around its zone's plaza, four roads out through four
// gates, a ring road, buildings in the race's own style.
function capital(city) {
  const race = city.race, R = CAPITAL_R, r = rng(hashStr(city.id) + 3);
  const c = { id: city.id, name: city.name, kind: 'capital', style: race, race, r: R, zone: city.zone, seed: hashStr(city.id),
    gates: [], streets: [], squares: [{ id: 'plaza', name: `${city.name} plaza`, x: 0, z: 0, r: PLAZA_R + 2 }], water: [],
    districts: [{ id: 'capital', name: `${city.name} centre`, x: 0, z: 0, r: 85 }, { id: 'capital_outer', name: `Outer ${city.name}`, x: 0, z: 0, r: 160 }],
    plots: [], civic: [], walls: [], lamps: [], npcSpots: {}, blockers: [], boxes: [] };
  // districtAt picks by distance/r: inside the ring road it is the centre, outside it the outer town
  const tw = hashStr(city.id) % 628 / 100;     // each capital is turned its own way
  const dirs = [0, 1, 2, 3].map(k => tw + k * Math.PI / 2);
  const ringR = 82, ring = [];
  for (let k = 0; k <= 36; k++) { const a = k / 36 * Math.PI * 2; ring.push([+(Math.cos(a) * ringR).toFixed(2), +(Math.sin(a) * ringR).toFixed(2)]); }
  const names = { hearthfolk: ['Millrace Road', 'Flour Street', 'Harrow Way', 'Butter Lane', 'The Furrow'], mosskin: ['Gill Road', 'Spore Walk', 'Rootway', 'Damp Street', 'The Mulch Ring'],
    brassborn: ['Piston Road', 'Gear Street', 'Boiler Way', 'Rivet Row', 'The Flywheel'], tuskling: ['Hoof Road', 'Mud Street', 'Tusk Way', 'Wallow Lane', 'The Trodden Ring'],
    glimmerfae: ['Wick Road', 'Candle Street', 'Moth Way', 'Pier Lane', 'The Lantern Ring'] }[race] || ['North Road', 'East Road', 'South Road', 'West Road', 'The Ring'];
  dirs.forEach((a, k) => {
    const ca = Math.cos(a), sa = Math.sin(a);
    c.streets.push({ id: 'road_' + k, name: names[k], kind: 'road', w: 10, pts: [[+(ca * (PLAZA_R + 1)).toFixed(2), +(sa * (PLAZA_R + 1)).toFixed(2)], [+(ca * (R - 2)).toFixed(2), +(sa * (R - 2)).toFixed(2)]], sides: [1, -1], gap: [3, 7], start: 10 });
    const gx = ca * (R - 3), gz = sa * (R - 3);
    c.gates.push({ id: 'gate_' + k, to: null, label: `${city.name} gate`, x: +gx.toFixed(2), z: +gz.toFixed(2), rot: +Math.atan2(ca, sa).toFixed(4), door: [+(ca * (R - 8)).toFixed(2), +(sa * (R - 8)).toFixed(2)] });
  });
  c.streets.push({ id: 'ring', name: names[4], kind: 'ring', w: 8, pts: ring, sides: [-1, 1], gap: [5, 10], start: 4 });
  const counts = {}, caps = {};
  const tierFor = (d, rr) => PICK(rr, DISTRICT_TIERS[d.id]);
  for (const st of c.streets) for (const side of st.sides) lineStreet(c, st, side, r, counts, caps, city.id, tierFor);
  // the wall: a ring of runs with a gap at each gate
  const N = 48;
  for (let k = 0; k < N; k++) {
    const a0 = k / N * Math.PI * 2, a1 = (k + 1) / N * Math.PI * 2, mid = (a0 + a1) / 2;
    if (dirs.some(a => Math.abs(Math.atan2(Math.sin(mid - a), Math.cos(mid - a))) < 0.07)) continue;
    c.walls.push({ x0: +(Math.cos(a0) * (R - 1)).toFixed(2), z0: +(Math.sin(a0) * (R - 1)).toFixed(2), x1: +(Math.cos(a1) * (R - 1)).toFixed(2), z1: +(Math.sin(a1) * (R - 1)).toFixed(2) });
  }
  return finish(c, r);
}

// Is (x, z) on a street's pavement (or within pad of its edge)?
function onStreet(c, x, z, pad = 0) {
  for (const st of c.streets) for (let i = 1; i < st.pts.length; i++) {
    const [ax, az] = st.pts[i - 1], [bx, bz] = st.pts[i], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l));
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) < st.w / 2 + pad) return true;
  }
  return false;
}
function finish(c, r) {
  const name = makeNamer(rng(c.seed + 11));
  for (const p of c.plots) { finishPlot(c, p, r); p.name = name(p.tier, p.district); }
  // lamps every ~26 m along each street, alternating sides
  for (const st of c.streets) {
    let side = 1, carry = 8;
    for (let i = 1; i < st.pts.length; i++) {
      const [ax, az] = st.pts[i - 1], [bx, bz] = st.pts[i], len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
      for (let t = carry; t < len; t += 26) {
        const off = st.w / 2 + 0.7, x = ax + dx * t - dz * side * off, z = az + dz * t + dx * side * off;
        if (onStreet(c, x, z, 0.6)) continue;     // a lamp off one street can land in the middle of a street it crosses
        if (c.plots.some(p => inBox(plotBox(p), x, z, 0.6)) || c.civic.some(cv => cv.w && inBox({ x: cv.x, z: cv.z, hw: cv.w / 2, hd: cv.d / 2, rot: cv.rot }, x, z, 0.6))) continue;
        c.lamps.push([+x.toFixed(2), +z.toFixed(2), +Math.atan2(dx * side, -dz * side).toFixed(3)]); side = -side;
      }
      carry = 8;
    }
  }
  // collision: every building is a box, the fountain a circle, the river and the walls boxes
  for (const p of c.plots) c.boxes.push({ ...plotBox(p), id: p.id });
  for (const cv of c.civic) {
    if (cv.w) c.boxes.push({ x: cv.x, z: cv.z, hw: cv.w / 2, hd: cv.d / 2, rot: cv.rot, id: cv.id });
    else if (cv.r) c.blockers.push({ x: cv.x, z: cv.z, r: cv.r, id: cv.id });
  }
  for (const w of c.water) c.boxes.push(...splitBox({ x: w.x, z: w.z, hw: w.hw, hd: w.hd, rot: w.rot, id: w.id }));
  for (const w of c.walls) {
    const dx = w.x1 - w.x0, dz = w.z1 - w.z0, len = Math.hypot(dx, dz);
    c.boxes.push(...splitBox({ x: (w.x0 + w.x1) / 2, z: (w.z0 + w.z1) / 2, hw: len / 2 + 0.3, hd: 0.6, rot: +Math.atan2(-dz, dx).toFixed(4), id: 'wall' }));
  }
  // where you appear: the square by the fountain (a respawn, a PvP death in town) and inside the road gate
  c.spawn = c.kind === 'trade' ? [0, 10] : [0, 4];
  c.arrival = c.kind === 'trade' ? [c.gates[0].door[0], c.gates[0].door[1] - 2] : [0, 4];
  c.byId = Object.fromEntries(c.plots.map(p => [p.id, p]));
  return c;
}

const cache = new Map();
// The city of a world.js CITIES id ('brindlemarket', 'crumbton', ...). Same object every call (do not mutate).
export function buildCity(cityId = 'brindlemarket') {
  if (cache.has(cityId)) return cache.get(cityId);
  let c = null;
  if (cityId === 'brindlemarket') c = brindlemarket();
  else { const def = W.CITIES.find(x => x.id === cityId); if (def?.race) c = capital(def); }
  if (!c) throw new Error('unknown city ' + cityId);
  cache.set(cityId, c);
  return c;
}
export const CITY_IDS = W.CITIES.map(c => c.id);
// The city a field zone holds (a race capital), or null.
export const cityOfZone = zoneId => { const def = W.CITIES.find(c => c.zone === zoneId && c.race); return def ? buildCity(def.id) : null; };
// A character's studio flat (js/home.js studioId): the Studio Flats door on its capital's plaza, an 8 x 8 floor.
const studios = new Map();
export function studioPlot(id) {
  if (!isStudio(id)) return null;
  if (studios.has(id)) return studios.get(id);
  const city = studioCity(id), def = W.CITIES.find(c => c.id === city);
  if (!def) return null;
  const T = TIERS.studio, door = [...FLATS_DOOR], step = [FLATS_DOOR[0], +(FLATS_DOOR[1] + 0.8).toFixed(2)];
  const p = { id, city, name: 'Your studio flat', address: `${FLATS_NAME}, ${def.name}`, district: 'flats', tier: 'studio', studio: true,
    x: door[0], z: door[1], w: T.w, d: T.d, rot: 0, door, step, exit: step, street: 'plaza', price: HOME.price, rentDay: HOME.rentDay,
    grid: [...T.grid], zone: def.zone, model: null, mscale: [1, 1, 1] };
  if (studios.size > 64) studios.clear();
  studios.set(id, p);
  return p;
}
// Every plot in every city, by id (a studio flat too).
export function plotById(id) {
  if (isStudio(id)) return studioPlot(id);
  for (const cid of CITY_IDS) { const c = buildCity(cid); if (c.byId[id]) return c.byId[id]; }
  return null;
}
export const cityOfPlot = id => plotById(id)?.city || null;

// ------------------------------------------------------------------ validation
// Everything that makes a city read as a town and play as one. Returns a list of problems (empty: valid).
export function validateCity(c) {
  const bad = [], ids = new Set();
  for (const p of c.plots) {
    if (ids.has(p.id)) bad.push(`${p.id}: duplicate id`);
    ids.add(p.id);
    const b = plotBox(p);
    if (!TIERS[p.tier]) bad.push(`${p.id}: unknown tier ${p.tier}`);
    if (p.w !== TIERS[p.tier]?.w || p.d !== TIERS[p.tier]?.d) bad.push(`${p.id}: footprint is not its tier's`);
    if (!(p.price > 0 && p.rentDay > 0)) bad.push(`${p.id}: no price or rent`);
    for (const [x, z] of boxCorners(b)) if (c.kind === 'trade' ? (Math.abs(x) > c.half[0] || Math.abs(z) > c.half[1]) : Math.hypot(x, z) > c.r) { bad.push(`${p.id}: outside the city`); break; }
    for (const st of c.streets) if (boxOnStreet(b, st, 0)) bad.push(`${p.id}: stands on ${st.name}`);
    for (const w of c.water) if (boxesOverlap(b, w)) bad.push(`${p.id}: in the river`);
    for (const cv of c.civic) if (cv.w && boxesOverlap(b, { x: cv.x, z: cv.z, hw: cv.w / 2, hd: cv.d / 2, rot: cv.rot })) bad.push(`${p.id}: overlaps ${cv.id}`);
    for (const q of c.plots) if (q !== p && q.id > p.id && boxesOverlap(b, plotBox(q), 0.5)) bad.push(`${p.id}: overlaps ${q.id}`);
    // the door is on the building's +z face and on a street or the square
    const [lx, lz] = toLocal(b, ...p.door);
    if (Math.abs(lx) > 0.05 || Math.abs(lz - p.d / 2) > 1) bad.push(`${p.id}: door is not on its front`);
    const st = c.streets.find(s => s.id === p.street), sq = c.squares.find(s => s.id === p.street);
    if (st && streetDist(st, ...p.door) > st.w / 2 + 2.5) bad.push(`${p.id}: door is ${streetDist(st, ...p.door).toFixed(1)} m from ${st.name}`);
    if (!st && !sq) bad.push(`${p.id}: on no street`);
  }
  for (const d of c.districts) if (!c.plots.some(p => p.district === d.id)) bad.push(`district ${d.id} has no buildings`);
  const tiers = new Set(c.plots.map(p => p.tier));
  for (const t of c.kind === 'trade' ? TIER_ORDER : ['stall', 'small', 'medium']) if (!tiers.has(t)) bad.push(`no ${t} buildings`);
  return bad;
}
