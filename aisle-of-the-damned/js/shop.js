// Your store: floor plan, fixtures, stocking, pricing reactions, customers, the till, staff.
// Pure logic. Coordinates are shop cells (1 m); cell (x, z) has its centre at (x + 0.5, z + 0.5).
// The door is on the front wall (z = depth); the entrance cell is (door, depth - 1).
import { FIXTURES, GOODS, fixtureAccepts, fairPriceOf, stickerOf, makeGood, makeGear } from './data.js';
import { rng, hashStr } from './rng.js';
import * as I from './items.js';
import { ECON, marketFee, rentPerDay, wagesPerDay, hireFee, townAppetite } from './economy.js';

export const SHOP_W = 12, SHOP_D = 10;
export const REACTIONS = {
  cheap: { emote: '😍', label: 'cheap', buy: 1.0 },
  fair: { emote: '🙂', label: 'fair', buy: 0.9 },
  pricey: { emote: '😐', label: 'pricey', buy: 0.35 },
  robbery: { emote: '😡', label: 'robbery!', buy: 0 },
};
export const CASHIERS = [
  { id: 'pim', name: 'Pim (cashier)', fee: 100, wage: 2, speed: 1.0, model: 'staff_cashier' },
  { id: 'dolores', name: 'Dolores (fast cashier)', fee: 220, wage: 4, speed: 1.8, model: 'staff_cashier' },
];
// The rest of the job board. Paid by the shop day (economy.js ECON.wages), hired for two days' pay up front.
//   guard    stops shoplifters at the door (catch: his odds; without one you chase them yourself)
//   barker   stands outside and pulls in foot traffic (traffic: customers arrive this much more often)
//   stocker  keeps the shelves faced, so customers find what they want sooner (look: time at a shelf)
//   janitor  a clean floor is a quarter of a star on the store's rating
export const STAFF = [
  { id: 'marl', role: 'guard', name: 'Marl (guard)', model: 'staff_guard', catch: 0.9 },
  { id: 'odo', role: 'barker', name: 'Odo (barker)', model: 'staff_barker', traffic: 1.25 },
  { id: 'fen', role: 'stocker', name: 'Fen (stocker)', model: 'staff_stocker', look: 0.7 },
  { id: 'bristle', role: 'janitor', name: 'Bristle (janitor)', model: 'staff_janitor', stars: 0.25 },
];
// Shoplifters, the returns desk, the Register of First Sale's own lane.
export const THEFT = { chance: 0.07, catchRange: 2.4 };          // share of customers who came to steal; how close you must be to stop one
export const RETURNS = { chance: 0.12, keep: 20, stars: 0.25 };  // share of customers bringing something back while the desk is open
export const REGISTER = { maxQueue: 3, payTime: 1.1, stars: 0.25 };
const WALK = 1.7;
// How many customers are in the store at once: six in a stall, more on a bigger floor (a walk across a grand house
// takes half a minute), at most sixteen.
export const CROWD = { base: 6, baseCells: 120, max: 16 };
export const maxCustomers = shop => Math.max(CROWD.base, Math.min(CROWD.max, Math.round(CROWD.base * Math.sqrt(shop.w * shop.d / CROWD.baseCells))));
// On a big floor a customer browses what is near: the nearest of a few shelves drawn at random (a stall's floor
// keeps the plain draw, and the rng runs as it always did there).
const BIG_FLOOR = 200;

// grid: [w, d] cells, the building's (js/city.js TIERS: a stall is 12 x 10, a grand house 48 x 34); SHOP_W x SHOP_D
// (a stall's floor) when it is not known.
export function newShop(seed = 7, owner = 'you', grid = null) {
  const [w, d] = grid || [SHOP_W, SHOP_D];
  return {
    owner, w, d, door: Math.floor(w / 2), fixtures: [], nextFix: 1,
    open: false, customers: [], nextCust: 1, cashier: null, staff: [], ledger: {}, sales: [], earned: 0, wagesPaid: 0,
    spawnT: 2, seed, rs: rng(seed), log: [], time: 0,
    // the books: what the market, the landlord and the staff took; what walked out of the door; the returns desk
    day: 0, feesPaid: 0, rentPaid: 0, tipsDay: 0, tipsToday: 0, tipsTotal: 0, npcDay: 0, npcSpent: 0, stolen: [], caught: 0,
    returnsDesk: false, returnable: [], returned: 0, visitors: 0,
  };
}
// Older saves and hand-built shops: fill in whatever of the books is missing.
export function ensureBooks(shop) {
  const d = newShop(shop.seed, shop.owner);
  for (const k of ['staff', 'day', 'feesPaid', 'rentPaid', 'tipsDay', 'tipsToday', 'tipsTotal', 'npcDay', 'npcSpent', 'stolen', 'caught', 'returnsDesk', 'returnable', 'returned', 'visitors']) if (shop[k] == null) shop[k] = d[k];
  return shop;
}
export const staffOf = (shop, role) => (shop.staff || []).find(s => s.role === role) || null;
export const hasGuard = shop => !!staffOf(shop, 'guard');
// Everyone on the payroll: the cashier and the day staff.
export const staffCount = shop => (shop.cashier ? 1 : 0) + (shop.staff || []).length;
export function hireStaff(shop, id, gold) {
  const s = STAFF.find(x => x.id === id || x.role === id);
  if (!s) return { ok: false, reason: 'no such hire' };
  if (staffOf(shop, s.role)) return { ok: false, reason: `you already have a ${s.role}` };
  const cost = hireFee(s.role);
  if (gold < cost) return { ok: false, reason: `need ${cost} gold` };
  (shop.staff ||= []).push({ ...s, wage: ECON.wages[s.role], since: shop.time });
  return { ok: true, cost, staff: s };
}
export function fireStaff(shop, id) {
  if (shop.cashier && (id === shop.cashier.id || id === 'cashier')) { const c = shop.cashier; shop.cashier = null; return c; }
  const i = (shop.staff || []).findIndex(s => s.id === id || s.role === id);
  return i < 0 ? null : shop.staff.splice(i, 1)[0];
}
// The store's rating, 1 to 5 stars in quarters: stock on the shelves, fair prices, a short queue, a clean floor,
// a returns desk, the Register of First Sale. It sets how often customers come (spawnEvery).
export function rating(shop, ctx = {}) {
  const slots = shop.fixtures.flatMap(f => f.slots).filter(s => s.item);
  const stock = Math.min(1, slots.length / 12);
  const fairShare = slots.length ? slots.filter(s => s.price <= fairPriceOf(s.item) * 1.1).length / slots.length : 0;
  const queue = shop.customers.filter(c => c.state === 'queue' || c.state === 'pay').length;
  let stars = 1.5 + stock + fairShare + (queue <= 2 ? 0.5 : queue <= 4 ? 0.25 : 0);
  stars += staffOf(shop, 'janitor')?.stars || 0;
  if (shop.returnsDesk) stars += RETURNS.stars;
  if (ctx.selfCheckout ?? shop.register) stars += REGISTER.stars;
  return Math.max(1, Math.min(5, Math.round(stars * 4) / 4));
}

// --- reactions and the ledger ---------------------------------------------------------------
export function reactTo(price, fair) {
  const r = price / Math.max(1, fair);
  if (r < 0.8) return 'cheap';
  if (r <= 1.1) return 'fair';
  if (r <= 1.4) return 'pricey';
  return 'robbery';
}
export function ledgerKey(item) { return item.type === 'gear' ? 'gear:' + item.uid : item.type + ':' + item.id; }
export function learn(ledger, item, price, reaction) {
  const k = ledgerKey(item);
  const e = ledger[k] || (ledger[k] = { lo: 0, hi: Infinity, seen: 0 });
  e.seen++;
  if (reaction === 'cheap') e.lo = Math.max(e.lo, price / 0.8);
  else if (reaction === 'fair') { e.lo = Math.max(e.lo, price / 1.1); e.hi = Math.min(e.hi, price / 0.8); }
  else if (reaction === 'pricey') { e.lo = Math.max(e.lo, price / 1.4); e.hi = Math.min(e.hi, price / 1.1); }
  else e.hi = Math.min(e.hi, price / 1.4);
  return e;
}
export function ledgerGuess(ledger, item) {
  const e = ledger[ledgerKey(item)];
  if (!e) return null;
  if (e.hi === Infinity) return Math.ceil(e.lo * 1.05);
  return Math.round((e.lo + e.hi) / 2);
}
export function suggestPrice(shop, item) { return ledgerGuess(shop.ledger, item) ?? stickerOf(item); }

// --- floor plan --------------------------------------------------------------------------------
export function footprint(type, rot) {
  const f = FIXTURES[type];
  return rot % 2 ? { w: f.d, d: f.w } : { w: f.w, d: f.d };
}
export function cellsOf(fx) {
  const { w, d } = footprint(fx.type, fx.rot), out = [];
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) out.push([fx.x + i, fx.z + j]);
  return out;
}
// The floor as the walkers see it, worked out once per layout and kept until a fixture moves: the blocked cells,
// the cells the door reaches and each fixture's access cell. A grand house holds a hundred fixtures and every
// browsing customer asks, so this is a cache, not a rule: it is rebuilt whenever the fixtures differ.
const FLOOR = Symbol('floor');
function floorOf(shop) {
  let key = shop.w + 'x' + shop.d + '@' + shop.door;
  for (const f of shop.fixtures) key += ';' + f.id + f.type + f.x + ',' + f.z + ',' + f.rot;
  const c = shop[FLOOR];
  if (c && c.key === key) return c;
  const W = shop.w, Dd = shop.d, blocked = new Uint8Array(W * Dd), occ = new Set();
  for (const f of shop.fixtures) for (const [x, z] of cellsOf(f)) { occ.add(x + ',' + z); if (x >= 0 && z >= 0 && x < W && z < Dd) blocked[z * W + x] = 1; }
  // what the door reaches (its own cell always: the customer stands there coming in)
  const reach = new Uint8Array(W * Dd), q = new Int32Array(W * Dd);
  let qh = 0, qt = 0;
  if (shop.door >= 0 && shop.door < W && Dd > 0) { const s0 = (Dd - 1) * W + shop.door; reach[s0] = 1; q[qt++] = s0; }
  while (qh < qt) {
    const i = q[qh++], x = i % W, z = (i - x) / W;
    if (x > 0 && !blocked[i - 1] && !reach[i - 1]) { reach[i - 1] = 1; q[qt++] = i - 1; }
    if (x < W - 1 && !blocked[i + 1] && !reach[i + 1]) { reach[i + 1] = 1; q[qt++] = i + 1; }
    if (z > 0 && !blocked[i - W] && !reach[i - W]) { reach[i - W] = 1; q[qt++] = i - W; }
    if (z < Dd - 1 && !blocked[i + W] && !reach[i + W]) { reach[i + W] = 1; q[qt++] = i + W; }
  }
  const fl = { key, blocked, reach, occ, access: new Map() };
  Object.defineProperty(shop, FLOOR, { value: fl, writable: true, configurable: true, enumerable: false });   // never copied, saved or sent
  return fl;
}
export function occupied(shop, ignoreId) {
  if (ignoreId == null) return floorOf(shop).occ;
  const s = new Set();
  for (const f of shop.fixtures) if (f.id !== ignoreId) for (const [x, z] of cellsOf(f)) s.add(x + ',' + z);
  return s;
}
// The most fixtures one store holds (the server's place_fixture cap, migration 20261221100000). A grand house's
// 48 x 34 floor takes about this many with walkable aisles.
export const MAX_FIXTURES = 120;
// A studio flat (js/home.js) holds HOME.maxFixtures: game.js sets shop.maxFixtures while the store is in one.
export const fixtureCap = shop => Math.min(MAX_FIXTURES, shop.maxFixtures || MAX_FIXTURES);
export function canPlace(shop, type, x, z, rot = 0) {
  if (!FIXTURES[type]) return { ok: false, reason: 'unknown fixture' };
  if (shop.fixtures.length >= fixtureCap(shop)) return { ok: false, reason: shop.maxFixtures ? `your studio has room for ${shop.maxFixtures} fixtures` : 'the store is full of fixtures' };
  const { w, d } = footprint(type, rot);
  if (x < 0 || z < 0 || x + w > shop.w || z + d > shop.d) return { ok: false, reason: 'out of bounds' };
  const { blocked } = floorOf(shop);
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
    const cx = x + i, cz = z + j;
    if (blocked[cz * shop.w + cx]) return { ok: false, reason: 'something is in the way' };
    if (cx === shop.door && cz >= shop.d - 2) return { ok: false, reason: 'keep the door clear' };
    if (shop.stairs && cx === shop.stairs[0] && cz === shop.stairs[1]) return { ok: false, reason: 'keep the stairs clear' };
  }
  // every fixture needs a free cell to be reached from, and the door must still reach the rest
  const test = { ...shop, fixtures: [...shop.fixtures, { id: -1, type, x, z, rot }] };
  if (!accessCell(test, test.fixtures.at(-1))) return { ok: false, reason: 'no room to reach it' };
  return { ok: true };
}
export function placeFixture(shop, type, x, z, rot = 0) {
  const c = canPlace(shop, type, x, z, rot);
  if (!c.ok) return c;
  const fx = { id: shop.nextFix++, type, x, z, rot, slots: Array.from({ length: FIXTURES[type].slots }, () => ({ item: null, price: 0 })) };
  shop.fixtures.push(fx);
  return { ok: true, fixture: fx };
}
// Remove a fixture; whatever was on it comes back as a list of items.
export function removeFixture(shop, id) {
  const i = shop.fixtures.findIndex(f => f.id === id);
  if (i < 0) return null;
  const [fx] = shop.fixtures.splice(i, 1);
  return fx.slots.filter(s => s.item).map(s => s.item);
}
const free = (shop, fl, x, z) => x >= 0 && z >= 0 && x < shop.w && z < shop.d && !fl.blocked[z * shop.w + x];
// The free cell a customer stands on to use a fixture: in front (larger z) first, then behind, then the sides.
export function accessCell(shop, fx) {
  const fl = floorOf(shop), k = fx.id + ':' + fx.type + fx.x + ',' + fx.z + ',' + fx.rot;
  if (fl.access.has(k)) return fl.access.get(k);
  const { w, d } = footprint(fx.type, fx.rot);
  const cands = [];
  for (let i = 0; i < w; i++) cands.push([fx.x + i, fx.z + d]);
  for (let i = 0; i < w; i++) cands.push([fx.x + i, fx.z - 1]);
  for (let j = 0; j < d; j++) { cands.push([fx.x - 1, fx.z + j]); cands.push([fx.x + w, fx.z + j]); }
  const cell = cands.find(([x, z]) => free(shop, fl, x, z) && fl.reach[z * shop.w + x]) || null;
  fl.access.set(k, cell);
  return cell ? [cell[0], cell[1]] : null;
}
// A walk on the floor grid (breadth first, four ways) from a point to a cell; the target cell may be blocked (a
// shelf you walk up to). The start may be just outside the room (the street at the door).
export function findPath(shop, from, to) {
  const fl = floorOf(shop);
  const fx = Math.floor(from[0]), fz = Math.floor(from[1]);
  const key = (x, z) => (x + 4) * 4096 + (z + 4), prev = new Map([[key(fx, fz), -1]]), qx = [fx], qz = [fz];
  for (let h = 0; h < qx.length; h++) {
    const x = qx[h], z = qz[h];
    if (x === to[0] && z === to[1]) break;
    for (let n = 0; n < 4; n++) {
      const nx = x + (n === 0 ? 1 : n === 1 ? -1 : 0), nz = z + (n === 2 ? 1 : n === 3 ? -1 : 0), k = key(nx, nz);
      if (!prev.has(k) && (free(shop, fl, nx, nz) || (nx === to[0] && nz === to[1]))) { prev.set(k, key(x, z)); qx.push(nx); qz.push(nz); }
    }
  }
  if (!prev.has(key(to[0], to[1]))) return [[to[0] + 0.5, to[1] + 0.5]];
  const path = [];
  for (let k = key(to[0], to[1]); k !== -1; k = prev.get(k)) path.unshift([Math.floor(k / 4096) - 4 + 0.5, (k % 4096) - 4 + 0.5]);
  return path.slice(1);
}

// --- stocking ------------------------------------------------------------------------------------
// Put an item (one stack/one gear) on a slot. Returns { ok, reason }.
export function stockSlot(shop, fixId, slotIdx, item, price) {
  const fx = shop.fixtures.find(f => f.id === fixId);
  if (!fx) return { ok: false, reason: 'no such fixture' };
  const s = fx.slots[slotIdx];
  if (!s) return { ok: false, reason: 'no such slot' };
  if (s.item) return { ok: false, reason: 'slot is full' };
  if (!fixtureAccepts(fx.type, item)) return { ok: false, reason: `${FIXTURES[fx.type].name} can't hold that` };
  s.item = { ...item };
  s.price = Math.max(1, Math.round(price ?? suggestPrice(shop, item)));
  return { ok: true };
}
export function setPrice(shop, fixId, slotIdx, price) {
  const s = shop.fixtures.find(f => f.id === fixId)?.slots[slotIdx];
  if (!s || !s.item) return false;
  s.price = Math.max(1, Math.round(price));
  return true;
}
export function unstockSlot(shop, fixId, slotIdx) {
  const s = shop.fixtures.find(f => f.id === fixId)?.slots[slotIdx];
  if (!s || !s.item) return null;
  const it = s.item; s.item = null; return it;
}
export function stockCount(shop) { return shop.fixtures.reduce((n, f) => n + f.slots.filter(s => s.item).length, 0); }
export function checkouts(shop) { return shop.fixtures.filter(f => f.type === 'fix_checkout'); }

// Transient checkout effects follow confirmed payments, never saved or refreshed ledger rows.
const charges = new WeakMap();
export const chargeCount = shop => charges.get(shop) || 0;
export function recordCharge(shop) { charges.set(shop, chargeCount(shop) + 1); }

// Listings for visitors (other players buying from your shelves): one per stocked slot.
export function listings(shop) {
  const out = [];
  for (const f of shop.fixtures) f.slots.forEach((s, i) => { if (s.item) out.push({ listingId: `${f.id}:${i}`, fixId: f.id, slot: i, item: s.item, price: s.price, qty: s.item.qty || 1 }); });
  return out;
}
// A visitor buys one unit of a listing. Returns { ok, item, price } and credits the shop.
export function buyListing(shop, listingId, expectPrice) {
  const [fid, si] = String(listingId).split(':').map(Number);
  const s = shop.fixtures.find(f => f.id === fid)?.slots[si];
  if (!s || !s.item) return { ok: false, reason: 'sold out' };
  if (expectPrice != null && expectPrice !== s.price) return { ok: false, reason: 'price changed' };
  const price = s.price, listedDays = s.listedDays ?? 0;
  const item = takeOne(s);
  const fee = marketFee(price);                      // the market's cut: the buyer pays the posted price, the shop keeps the rest
  shop.earned += price - fee; shop.feesPaid = (shop.feesPaid || 0) + fee; shop.visitors = (shop.visitors || 0) + 1;
  shop.sales.push({ t: shop.time, name: item.name, price, fee, by: 'visitor' });
  return { ok: true, item, price, listedDays, sellerLevel: shop.ownerLevel ?? null };
}
function takeOne(slot) {
  const it = slot.item;
  if ((it.type === 'good' || it.type === 'mat' || it.type === 'consumable') && (it.qty || 1) > 1) { it.qty -= 1; return { ...it, qty: 1 }; }
  slot.item = null; delete slot.listedDays;
  return { ...it, qty: it.type === 'gear' ? undefined : 1 };
}

// --- customers -------------------------------------------------------------------------------------
const CUSTOMER_MODELS = ['customer_villager', 'customer_villager', 'customer_adventurer', 'customer_disguised'];
export function hireCashier(shop, id, gold) {
  const c = CASHIERS.find(x => x.id === id);
  if (!c) return { ok: false, reason: 'no such hire' };
  if (shop.cashier) return { ok: false, reason: 'you already have a cashier' };
  if (gold < c.fee) return { ok: false, reason: `need ${c.fee} gold` };
  shop.cashier = { ...c, served: 0 };
  return { ok: true, cost: c.fee };
}
export function setOpen(shop, open) { shop.open = !!open; if (open) shop.spawnT = Math.min(shop.spawnT, 1); }

// How often a customer walks in: more stock, a better rating (3 stars is par) and a barker bring them faster.
function spawnEvery(shop, ctx) {
  const base = Math.max(2.5, 7 - stockCount(shop) * 0.15);
  return base / (0.7 + 0.1 * rating(shop, ctx)) / (staffOf(shop, 'barker')?.traffic || 1);
}
// The shop day (economy.js ECON.daySecs of the shop's own clock): rent and day wages fall due (they come out of
// the till, and out of your purse when the till is short: game.js), the tip cap and the town's appetite reset.
function newDay(shop, ctx) {
  const day = Math.floor(shop.time / ECON.daySecs);
  if (day <= (shop.day || 0)) return;
  for (let d = (shop.day || 0) + 1; d <= day; d++) {
    // in a building (js/property.js) the rent is the building's (0 in your own: you pay its tax); a packed store
    // (no building) pays nothing and sells nothing
    const rent = shop.packed ? 0 : shop.rentDay ?? rentPerDay(shop), wages = shop.packed ? 0 : wagesPerDay(shop.staff);
    shop.earned -= rent + wages; shop.rentPaid = (shop.rentPaid || 0) + rent; shop.wagesPaid += wages;
    ctx.onDay?.({ day: d, rent, wages });
  }
  shop.day = day;
}
// What the town still wants to spend here today, as a multiplier on a customer's wish to buy (economy.js).
function appetite(shop) {
  const day = Math.floor(shop.time / ECON.daySecs);
  if (shop.npcDay !== day) { shop.npcDay = day; shop.npcSpent = 0; }
  return townAppetite(shop, shop.npcSpent);
}
function doorCell(shop) { return [shop.door, shop.d - 1]; }
export function queueSpot(shop, co, n, lane = 'till') {
  const a = accessCell(shop, co) || doorCell(shop);
  // the line runs back toward the door, one cell per customer; the Register's own line stands beside the till's
  const side = lane === 'reg' ? (a[0] + 1 < shop.w ? 1 : -1) : 0;
  return [a[0] + 0.5 + side, a[1] + 0.5 + n];
}
function goTo(shop, c, cell) { c.path = findPath(shop, [c.x, c.z], cell); }
export function stepWalk(c, dt) {
  if (!c.path || !c.path.length) return true;
  const [tx, tz] = c.path[0], dx = tx - c.x, dz = tz - c.z, l = Math.hypot(dx, dz), m = WALK * dt;
  if (l <= m) { c.x = tx; c.z = tz; c.path.shift(); return !c.path.length; }
  c.x += dx / l * m; c.z += dz / l * m; c.face = Math.atan2(dx, dz);
  return false;
}

// Step the store. ctx.playerAtTill: you are standing at a checkout. ctx.selfCheckout: the till works with nobody
// at it (the Register of First Sale). ctx.onSale(sale), ctx.onEmote(c, reaction).
export function stepShop(shop, dt, ctx = {}) {
  shop.time += dt;
  const r = shop.rs;
  if (shop.staff == null) ensureBooks(shop);
  shop.register = !!ctx.selfCheckout;
  newDay(shop, ctx);
  if (shop.open) {
    shop.spawnT -= dt;
    if (shop.spawnT <= 0 && shop.customers.length < maxCustomers(shop) && stockCount(shop) > 0) {
      shop.spawnT = spawnEvery(shop, ctx);
      const [dx, dz] = doorCell(shop);
      const c = { id: shop.nextCust++, x: dx + 0.5, z: shop.d + 0.6, face: Math.PI, state: 'enter', t: 0, budget: r.int(25, 140), patience: r.int(14, 26), stops: r.int(1, 3), carrying: null, emote: null, model: r.pick(CUSTOMER_MODELS), path: [[dx + 0.5, dz + 0.5]] };
      // some come to steal, and with the returns desk open some bring back what they bought (own rolls, after the
      // customer's own, so the shop's rng runs as it always did for everyone else)
      const roll = r();
      if (roll < THEFT.chance) { c.thief = true; c.model = 'customer_disguised'; c.stops = 1; }
      else if (shop.returnsDesk && shop.returnable.length && roll < THEFT.chance + RETURNS.chance) {
        const back = shop.returnable.splice(Math.floor(r() * shop.returnable.length), 1)[0];
        c.returning = true; c.carrying = back.item; c.paid = back.price; c.stops = 0;
      }
      shop.customers.push(c);
    }
  }
  const cos = checkouts(shop);
  const inLine = lane => shop.customers.filter(c => (c.state === 'queue' || c.state === 'pay') && (c.lane || 'till') === lane).sort((a, b) => a.qn - b.qn);
  for (const lane of ['till', 'reg']) inLine(lane).forEach((c, i) => { c.qn = i; });
  // the Register of First Sale never lets its own line pass three, and takes whoever is waiting at a till nobody is working
  if (ctx.selfCheckout && cos.length) {
    const tillStaffed = !!shop.cashier || ctx.playerAtTill;
    const reg = inLine('reg');
    if (reg.length < REGISTER.maxQueue) {
      const waiting = inLine('till').filter(c => c.state === 'queue');
      const mover = tillStaffed ? waiting[REGISTER.maxQueue] || waiting.find((c, i) => i > 0 && i >= reg.length + 1) : waiting[0];
      if (mover) { mover.lane = 'reg'; mover.qn = 1e3 + mover.id; const sp = queueSpot(shop, cos[0], reg.length, 'reg'); mover.path = findPath(shop, [mover.x, mover.z], [Math.floor(sp[0]), Math.min(shop.d - 1, Math.floor(sp[1]))]); }
    }
  }
  for (const c of [...shop.customers]) {
    if (c.emote) { c.emote.t -= dt; if (c.emote.t <= 0) c.emote = null; }
    switch (c.state) {
      case 'enter':
        if (stepWalk(c, dt)) { c.state = c.returning ? 'toQueue' : 'browse'; }
        break;
      case 'browse': {
        const stocked = shop.fixtures.filter(f => f.slots.some(s => s.item) && accessCell(shop, f));
        if (!stocked.length || c.stops <= 0) { leave(shop, c); break; }
        if (shop.w * shop.d < BIG_FLOOR) c.fix = r.pick(stocked).id;
        else {
          let best = null, bd = Infinity;
          for (let k = 0; k < 3; k++) { const f = r.pick(stocked), dd = Math.hypot(f.x - c.x, f.z - c.z); if (dd < bd) { bd = dd; best = f; } }
          c.fix = best.id;
        }
        goTo(shop, c, accessCell(shop, shop.fixtures.find(f => f.id === c.fix)));
        c.state = 'walk';
        break;
      }
      case 'walk':
        if (stepWalk(c, dt)) { c.state = 'look'; c.t = 1.2 * (staffOf(shop, 'stocker')?.look || 1); }
        break;
      case 'look': {
        c.t -= dt;
        const fx = shop.fixtures.find(f => f.id === c.fix);
        if (fx) { const a = accessCell(shop, fx); if (a) c.face = Math.atan2(fx.x + 0.5 - (a[0] + 0.5), fx.z + 0.5 - (a[1] + 0.5)); }
        if (c.t > 0) break;
        c.stops--;
        const opts = fx ? fx.slots.map((s, i) => [s, i]).filter(([s]) => s.item) : [];
        if (!opts.length) { c.state = 'browse'; break; }
        const [slot, si] = r.pick(opts);
        if (c.thief) {                                 // it goes under the coat; then for the door
          c.carrying = takeOne(slot); c.from = [fx.id, si]; c.stole = true;
          const guard = staffOf(shop, 'guard');
          if (guard && r() < guard.catch) { caught(shop, c, guard.name, ctx); }
          leave(shop, c);
          break;
        }
        const fair = fairPriceOf(slot.item);
        const reaction = reactTo(slot.price, fair);
        c.emote = { type: reaction, t: 2.2 };
        learn(shop.ledger, slot.item, slot.price, reaction);
        ctx.onEmote?.(c, reaction, slot.item);
        const wants = r() < REACTIONS[reaction].buy * appetite(shop) && slot.price <= c.budget;
        if (wants && cos.length) {
          c.carrying = takeOne(slot); c.paid = slot.price; c.from = [fx.id, si];
          c.state = 'toQueue';
        } else if (wants && !cos.length) {
          c.emote = { type: 'notill', t: 2.2 };
          leave(shop, c);
        } else c.state = c.stops > 0 ? 'browse' : 'leaving';
        if (c.state === 'leaving') leave(shop, c);
        break;
      }
      case 'toQueue': {
        const co = cos[0];
        if (!co) { putBack(shop, c); leave(shop, c); break; }
        c.qn = 1e3 + c.id; c.state = 'queue';
        // the Register's lane while it has room (never more than three), else the till's
        c.lane = ctx.selfCheckout && inLine('reg').length < REGISTER.maxQueue ? 'reg' : 'till';
        const n = inLine(c.lane).length - 1;
        const spot = queueSpot(shop, co, n, c.lane);
        c.path = findPath(shop, [c.x, c.z], [Math.floor(spot[0]), Math.min(shop.d - 1, Math.floor(spot[1]))]);
        c.wait = -Math.max(0, c.path.length - 8) / WALK;    // a long walk to the till on a big floor is not time spent waiting
        break;
      }
      case 'queue': {
        stepWalk(c, dt);
        c.wait += dt;
        if (c.wait > c.patience) { c.emote = { type: 'robbery', t: 2 }; if (!c.returning) putBack(shop, c); else c.carrying = null; leave(shop, c); break; }
        const front = inLine(c.lane || 'till')[0];
        if (front === c && (!c.path || !c.path.length)) {
          const reg = c.lane === 'reg';
          const staffed = reg ? ctx.selfCheckout : !!shop.cashier || ctx.playerAtTill;
          if (staffed) { c.state = 'pay'; c.t = reg ? REGISTER.payTime : shop.cashier ? 2.0 / shop.cashier.speed : 1.4; }
        }
        break;
      }
      case 'pay': {
        const reg = c.lane === 'reg';
        if (reg ? !ctx.selfCheckout : !shop.cashier && !ctx.playerAtTill) { c.state = 'queue'; break; }
        c.t -= dt;
        if (c.t <= 0) {
          const clerk = reg ? null : shop.cashier;
          if (c.returning) { takeBack(shop, c, ctx); leave(shop, c); break; }
          const it = c.carrying, fee = marketFee(c.paid);
          const sale = { t: shop.time, name: it.name, id: it.id, type: it.type, qty: it.qty || 1, price: c.paid, fair: fairPriceOf(it), wage: clerk ? clerk.wage : 0, fee,
            by: clerk ? clerk.name : reg ? 'the register' : 'you', listing: it.netListing,
            // what the legendary chains ask about a sale: who was on the payroll, where the thing came from
            guard: hasGuard(shop), staff: staffCount(shop), returned: !!it.returned, lootedBy: it.lootedBy || null, register: reg };
          if (reg) {                                   // NPC customers at the Register tip (capped a shop day); it never changes the price
            const day = Math.floor(shop.time / ECON.daySecs);
            if (shop.tipsDay !== day) { shop.tipsDay = day; shop.tipsToday = 0; }
            const tip = Math.max(0, Math.min(Math.round(c.paid * ECON.registerTip.pct), ECON.registerTip.capPerDay - shop.tipsToday));
            if (tip > 0) { sale.tip = tip; shop.tipsToday += tip; shop.tipsTotal += tip; shop.earned += tip; }
          }
          shop.sales.push(sale); shop.earned += c.paid - fee; shop.feesPaid += fee; shop.npcSpent += c.paid;
          if (clerk) { clerk.served++; shop.wagesPaid += clerk.wage; shop.earned -= clerk.wage; }
          if (!it.returned) { shop.returnable.push({ item: { ...it }, price: c.paid }); if (shop.returnable.length > RETURNS.keep) shop.returnable.shift(); }
          recordCharge(shop);
          ctx.onSale?.(sale);
          c.carrying = null; c.emote = { type: 'paid', t: 1.5 };
          leave(shop, c);
        }
        break;
      }
      case 'out':
        // a shoplifter on the way out: you stop them by being in their way (ctx.playerCell, in shop cells)
        if (c.stole && c.carrying && ctx.playerCell && Math.hypot(c.x - ctx.playerCell[0], c.z - ctx.playerCell[1]) <= THEFT.catchRange) caught(shop, c, 'you', ctx);
        if (stepWalk(c, dt)) {
          if (c.stole && c.carrying) { const it = c.carrying; c.carrying = null; shop.stolen.push({ t: shop.time, name: it.name, id: it.id, fair: fairPriceOf(it) }); if (shop.stolen.length > 40) shop.stolen.shift(); ctx.onTheft?.(it, c); }
          shop.customers.splice(shop.customers.indexOf(c), 1);
          ctx.onVisit?.(c);                              // one more customer through the door
        }
        break;
    }
  }
}
// A shoplifter stopped (by the guard, or by you): the goods go back on the shelf.
function caught(shop, c, by, ctx) {
  const it = c.carrying;
  putBack(shop, c);
  c.stole = false; c.emote = { type: 'caught', t: 2.2 };
  shop.caught = (shop.caught || 0) + 1;
  ctx.onCatch?.(it, by, c);
}
// The returns desk: the customer gets their money back and the thing goes back on a shelf (marked returned) at
// the price it sold for; with no free slot that takes it, it is handed to you (ctx.onReturn's second argument).
function takeBack(shop, c, ctx) {
  const it = { ...c.carrying, returned: true };
  delete it.netListing;
  shop.earned -= c.paid; shop.returned = (shop.returned || 0) + 1;
  let shelved = false;
  for (const f of shop.fixtures) {
    const s = f.slots.find(x => !x.item && fixtureAccepts(f.type, it));
    if (s) { s.item = it; s.price = c.paid; shelved = true; break; }
  }
  c.carrying = null; c.emote = { type: 'paid', t: 1.5 };
  ctx.onReturn?.({ t: shop.time, name: it.name, id: it.id, type: it.type, refund: c.paid, item: it }, shelved);
}
function putBack(shop, c) {
  if (!c.carrying) return;
  const s = shop.fixtures.find(f => f.id === c.from?.[0])?.slots[c.from?.[1]];
  if (s && !s.item) s.item = c.carrying;
  else if (s && s.item && s.item.type !== 'gear' && s.item.id === c.carrying.id && !I.isUnidentified(s.item)) s.item.qty = (s.item.qty || 1) + 1;   // two unknown mushrooms never merge
  c.carrying = null;
}
function leave(shop, c) {
  c.state = 'out';
  const [dx, dz] = doorCell(shop);
  c.path = [...findPath(shop, [c.x, c.z], [dx, dz]), [dx + 0.5, shop.d + 0.8]];
}

// Put a fixture wherever it fits (scanning from the back wall), or nothing. Returns the placement or false.
export function fitFixture(shop, type, rot = 0, slots = null) {
  for (let z = 1; z < shop.d - 2; z++) for (let x = 1; x < shop.w - 1; x++) for (const r of [rot, 1 - rot]) {
    if (!canPlace(shop, type, x, z, r).ok) continue;
    const p = placeFixture(shop, type, x, z, r);
    if (p.ok && slots) slots.forEach((sl, i) => { if (sl?.item && p.fixture.slots[i]) p.fixture.slots[i] = { ...sl }; });
    return p.ok ? p : false;
  }
  return false;
}
// What a new store comes with (Tim, 2026-12-20: "the fixtures should have to be purchased so it starts empty or
// with just 1 shelf"): one shelf and the checkout, by the door. The checkout stays because NPC customers will not
// buy without a till (they leave with a "no till" face, stepShop); everything else is bought on the Build panel.
// The server's open_store makes the same two on the same cells (20261221110000_aotd_price_floors_and_fixtures.sql):
// the shelf just left of the door, three rows in; the till right of it, two rows in.
export function starterLayout([w, d]) {
  const door = Math.floor(w / 2);
  return [{ type: 'fix_shelf', x: Math.max(1, door - 3), z: d - 4, rot: 0 }, { type: 'fix_checkout', x: Math.min(w - 3, door + 2), z: d - 3, rot: 0 }];
}
// Where a whole layout goes on another floor (the store moves, or its floor grows): it moves as one, every
// fixture keeping its place against the others, so that it is centred on the door with its front two rows from
// the front wall (the door's own cells and the entrance row stay clear), and never past a wall: a layout bigger
// than the floor keeps its back-left corner. boxes: [{ x, z, w, d }] footprints. Returns [dx, dz].
// The server moves stores by exactly this rule (aotd.layout_shift).
export function layoutShift(boxes, [W, D]) {
  if (!boxes.length) return [0, 0];
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const b of boxes) { x0 = Math.min(x0, b.x); z0 = Math.min(z0, b.z); x1 = Math.max(x1, b.x + b.w); z1 = Math.max(z1, b.z + b.d); }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  return [clamp(Math.floor(W / 2) - Math.floor((x0 + x1) / 2), -x0, W - x1), clamp(D - 2 - z1, -z0, D - z1)];
}
// Move the store into a building with another grid: the whole layout moves by layoutShift (toward the door); a
// fixture that then lies outside the new floor comes back (with its stock) for the caller to refund in full and
// bag, exactly as the server's open_store does. The customers walk out; staff, the till and the books come along.
export function regrid(shop, grid) {
  const [w, d] = grid, old = shop.fixtures;
  const [dx, dz] = layoutShift(old.map(f => ({ x: f.x, z: f.z, ...footprint(f.type, f.rot) })), grid);
  Object.assign(shop, { w, d, door: Math.floor(w / 2), fixtures: [], customers: [] });
  const out = [];
  for (const f of old) {
    const fp = footprint(f.type, f.rot), x = f.x + dx, z = f.z + dz;
    if (x < 0 || z < 0 || x + fp.w > w || z + fp.d > d) { out.push(f); continue; }
    f.x = x; f.z = z; shop.fixtures.push(f);
  }
  return out;
}
// Take the money out of the till into your purse.
export function collect(shop) { const g = Math.max(0, Math.floor(shop.earned)); shop.earned -= g; return g; }

// --- furnishing a floor --------------------------------------------------------------------------
// Fill a floor the way a shopkeeper would: a till by the door, back-to-back shelf rows with two-cell aisles and a
// cross aisle after every four shelves, fridges and produce bins along the back wall, armour racks by the side
// walls. At most n fixtures (the till first, then shelves and wall pieces in turn, so a small budget still gets
// a bit of everything). Returns how many it placed.
export function furnish(shop, n) {
  const W = shop.w, Dd = shop.d, before = shop.fixtures.length;
  const put = (t, x, z, rot = 0) => shop.fixtures.length - before < n && placeFixture(shop, t, x, z, rot).ok;
  if (!checkouts(shop).length) put('fix_checkout', Math.min(W - 3, shop.door + 2), Dd - 3) || fitFixture(shop, 'fix_checkout');
  const shelves = [], walls = [];
  for (let z0 = 3; z0 + 1 <= Dd - 5; z0 += 4)
    for (let x = 2, k = 0; x + 2 <= W - 2; k++) {
      if (k && k % 4 === 0) { x += 2; continue; }          // the cross aisle
      shelves.push([x, z0], [x, z0 + 1]); x += 2;
    }
  // a short budget fills the floor outward from the door (a block of aisles where customers come in, not a far wall)
  const near = ([x, z]) => Math.max(Math.abs(x + 1 - shop.door) / 1.4, Math.abs(z - (Dd - 4)));
  shelves.sort((a, b) => near(a) - near(b) || a[1] - b[1] || a[0] - b[0]);
  // the back wall (fridges and bins, from the middle out) and the side walls (racks, front first) take turns
  const back = [], sides = [];
  for (let x = 2, k = 0; x < W - 2; x += 2, k++) back.push([k % 3 === 2 ? 'fix_bin' : 'fix_fridge', x, 0]);
  for (let z = 3; z < Dd - 4; z += 3) sides.push(['fix_armor_rack', 0, z], ['fix_armor_rack', W - 1, z]);
  back.sort((a, b) => Math.abs(a[1] - shop.door) - Math.abs(b[1] - shop.door)); sides.sort((a, b) => b[2] - a[2]);
  for (let i = 0; i < Math.max(back.length, sides.length); i++) { if (back[i]) walls.push(back[i]); if (sides[i]) walls.push(sides[i]); }
  for (let i = 0, j = 0; (i < shelves.length || j < walls.length) && shop.fixtures.length - before < n;) {
    for (let k = 0; k < 3 && i < shelves.length; k++, i++) put('fix_shelf', ...shelves[i]);
    if (j < walls.length) { const [t, x, z] = walls[j++]; put(t, x, z); }
  }
  return shop.fixtures.length - before;
}
// How many fixtures a neighbour or an NPC merchant keeps on a floor: about one for every 24 cells.
export const neighborFixtures = shop => Math.max(6, Math.min(72, Math.round(shop.w * shop.d / 24)));

// --- neighbours (offline fakes, also what the online adapter falls back to) --------------------
// opts.level: the owner's level (a legendary chain asks you to buy from a shopkeeper of level 10 or lower).
export function makeNeighborShop(name, seed, opts = {}) {
  const r = rng(seed || hashStr(name));
  const s = newShop(seed || hashStr(name), name, opts.grid);
  s.ownerLevel = opts.level ?? 3 + ((seed || hashStr(name)) % 20);
  if (s.w * s.d > SHOP_W * SHOP_D) furnish(s, neighborFixtures(s));      // a real floor of aisles (a shop, a large shop, a grand house)
  else {
    const fx = s.w / SHOP_W, fz = s.d / SHOP_D, at = (type, x, z) => placeFixture(s, type, Math.floor(x * fx), Math.floor(z * fz), 0).ok || fitFixture(s, type);
    at('fix_shelf', 2, 2); at('fix_shelf', 7, 2); at('fix_fridge', 1, 5); at('fix_bin', 9, 5); at('fix_checkout', 3, 7);
  }
  const ids = Object.keys(GOODS);
  for (const f of s.fixtures) {
    f.slots.forEach((slot, i) => {
      if (r() < 0.45) return;
      let item = null;
      if (f.type === 'fix_shelf' && r() < 0.3) item = makeGear(r, 2, 0.2);
      else {
        const ok = ids.filter(id => fixtureAccepts(f.type, makeGood(id)));
        if (!ok.length) return;
        item = makeGood(r.pick(ok), r.int(1, 4));
      }
      if (!fixtureAccepts(f.type, item)) return;
      slot.item = item;
      slot.price = Math.max(1, Math.round(fairPriceOf(item) * (0.8 + r() * 0.7)));
    });
  }
  restockNeighbor(s);
  return s;
}
// What every neighbour keeps on the shelves besides goods, so the street always has what the story sends you
// out to buy: an alchemist's bottles, a tailor's cloth, a piece of gear, some goods, and one shelf priced for
// tourists (over 150% of fair). Made by items.js (crafted at a journeyman's skill), put in free shelf slots.
// Called when the shop is built and each time the street is looked at again.
export const OLD_STOCK_DAYS = 7;
// What a shopkeeper has off the farms round about: two of what grows at their level, and seed, milk or wool. A sapling is rare.
export function farmStock(tier, r) {
  const one = (use, qty) => I.makeMat(I.matOf(use, tier), qty), pick = l => l[Math.floor(r() * l.length)];
  return [one(pick(['root', 'crop']), 3), one('fruit', 2), r() < 0.12 ? one('sapling', 1) : pick([() => one('seed', 2), () => one('herbseed', 2), () => I.makeMat('farm_milk', 2), () => I.makeMat('farm_wool', 2)])()];
}
export const NEIGHBOR_STOCK = { consumable: 4, cloth: 2, gear: 1, goods: 3, mushrooms: 2, fish: 2, dishes: 1, farm: 3, level: 7, skill: 250 };
export function restockNeighbor(shop) {
  const r = shop.rs || rng(hashStr(shop.owner || 'n'));
  const all = () => shop.fixtures.flatMap(f => f.slots.map(sl => ({ f, sl })));
  // a free slot that takes it, else (a full shelf) the place of some plain good
  const free = item => all().find(x => !x.sl.item && fixtureAccepts(x.f.type, item)) || (item.type !== 'good' ? all().find(x => x.sl.item?.type === 'good' && fixtureAccepts(x.f.type, item)) : null);
  const count = pred => all().filter(x => x.sl.item && pred(x.sl.item)).length;
  const put = (item, mult = 0.9 + r() * 0.4) => { const x = free(item); if (!x) return false; x.sl.item = item; x.sl.price = Math.max(1, Math.round(fairPriceOf(item) * mult)); delete x.sl.netListing; return true; };
  const craft = (prof, pick) => {
    const recs = I.RECIPES.filter(x => x.profession === prof && x.level === NEIGHBOR_STOCK.level && pick(x));
    if (!recs.length) return null;
    const out = I.craft(recs[Math.floor(r() * recs.length)], { name: shop.owner, primary: prof, primarySkill: NEIGHBOR_STOCK.skill }, r);
    return out.ok ? out.item : null;
  };
  let made = 0;
  for (let k = count(i => i.type === 'consumable' && !I.isDish(i)); k < NEIGHBOR_STOCK.consumable; k++) { const it = craft('alchemist', x => x.output.kind === 'consumable'); if (it && put({ ...it, qty: 1 })) made++; }
  for (let k = count(i => i.type === 'gear' && i.crafted && i.armorType === 'cloth'); k < NEIGHBOR_STOCK.cloth; k++) { const it = craft('tailor', x => x.output.kind === 'gear' && x.output.base.startsWith('cloth_')); if (it && put(it)) made++; }
  for (let k = count(i => i.type === 'gear' && !(i.crafted && i.armorType === 'cloth')); k < NEIGHBOR_STOCK.gear; k++) { if (put(I.makeItem(r, { level: NEIGHBOR_STOCK.level, rarity: 'uncommon' }))) made++; }
  const ids = Object.keys(GOODS);
  for (let k = count(i => i.type === 'good'); k < NEIGHBOR_STOCK.goods; k++) { if (put(makeGood(ids[Math.floor(r() * ids.length)], 1 + Math.floor(r() * 3)))) made++; }
  // one thing that has sat there over a week (slot.listedDays: how long a listing has been on its shelf)
  if (!all().some(x => x.sl.item && (x.sl.listedDays || 0) > OLD_STOCK_DAYS)) { const x = all().find(y => y.sl.item && y.sl.item.type === 'good') || all().find(y => y.sl.item); if (x) x.sl.listedDays = OLD_STOCK_DAYS + 2; }
  for (const x of all()) if (!x.sl.item) delete x.sl.listedDays;
  if (!all().some(x => x.sl.item && x.sl.price >= fairPriceOf(x.sl.item) * 1.5)) {     // the tourist shelf
    const x = all().find(y => y.sl.item && y.sl.item.type === 'good');
    if (x) x.sl.price = Math.max(2, Math.ceil(fairPriceOf(x.sl.item) * 1.7));
  }
  // a basket of wild mushrooms nobody has identified (Mycology): a gamble for most shoppers, a bargain hunt for a
  // mycologist. Picked in the shopkeeper's own level band; priced around the flat unknown price, whatever is inside.
  for (let k = count(i => I.isUnidentified(i)); k < NEIGHBOR_STOCK.mushrooms; k++) {
    const tier = I.tierOf(shop.ownerLevel || NEIGHBOR_STOCK.level);
    const it = I.pickMushroom(tier, r), x = all().find(y => !y.sl.item && fixtureAccepts(y.f.type, it));   // only into a free slot: never in place of stock
    if (!x) break;
    x.sl.item = it; x.sl.price = Math.max(1, Math.round(fairPriceOf(it) * (1 + r() * 1.5))); delete x.sl.netListing; made++;
  }
  // the catch of the day and a dish, from the same level band; into free slots only too
  const tier = I.tierOf(shop.ownerLevel || NEIGHBOR_STOCK.level), dishes = Object.values(I.DISHES).filter(d => d.tier === tier);
  const side = item => { const x = all().find(y => !y.sl.item && fixtureAccepts(y.f.type, item)); if (!x) return false; x.sl.item = item; x.sl.price = Math.max(1, Math.round(fairPriceOf(item) * (0.9 + r() * 0.4))); delete x.sl.netListing; made++; return true; };
  for (let k = count(i => I.isFish(i.id)); k < NEIGHBOR_STOCK.fish; k++) if (!side(I.makeMat(I.fishOf(tier, k % 2 ? 'lake' : 'river'), 2))) break;
  for (let k = count(i => I.isDish(i)); k < NEIGHBOR_STOCK.dishes; k++) if (!side(I.makeDish(dishes[Math.floor(r() * dishes.length)].id))) break;
  for (const it of farmStock(tier, r).slice(count(i => I.isFarmGood(i.id)), NEIGHBOR_STOCK.farm)) if (!side(it)) break;       // and something off a farm
  return made;
}
