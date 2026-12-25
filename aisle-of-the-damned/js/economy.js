// Aisle of the Damned: the gold sinks and the shop's running costs. Pure numbers and small functions, no DOM.
// game.js and shop.js charge them; tools/econ-sim.mjs (128 players over a week) is what the numbers are tuned
// against: gold comes in from monster coins, the NPC vendor (15% of fair), NPC customers at the shop till and
// quest rewards, and it has to leave again at about the same rate or prices run away.
//
// Where gold leaves the world:
//   - the market fee: Brindlemarket keeps a cut of every sale rung up in a player shop (NPC or player buyer)
//   - rent: every shop day, by the size of the store (fixtures)
//   - wages: every shop day per member of staff (the cashier is also paid per sale, shop.js CASHIERS)
//   - repairs: worn gear (kills wear it a little, a death a lot) is mended at a vendor or smithy for a share
//     of what the gear is worth; worn-out gear fights worse until it is
//   - fixtures (half back on resale), hiring fees, craft commissions, crafting supplies from NPC suppliers
//
// The numbers, as tuned (node tools/econ-sim.mjs --check, both rulesets): at level 25 an hour of play creates
// about 8,200 gold (PvP 10,000) and these sinks take back 56-58% of it; untuned (5% fee, 8 a fixture, 10% repairs
// at 0.004 a kill) it was 36%.
//   - market fee 15%: the one sink nobody can dodge (the pawnbroker pays 15% of fair, a shelf still pays 85%).
//     Rounded down per item, so goods under 7 gold pay nothing and a new stall is barely touched.
//   - repairs 12% of the worn gear's fair value per full wear, 200 kills to worn out: about 14% of a level-25
//     income in rare gear, 35-40% in epics. It is the sink that grows with wealth. Worn-out gear loses half
//     its bonus, so mending it is always worth the gold.
//   - rent 20 a shop day for the corner stall (a level-1 till takes about 200 a shop day), 30 for every fixture
//     past the first two.
export const ECON = {
  daySecs: 1200,                // one shop day of game time: rent and wages fall due, the register's tip cap resets
  marketFee: 0.15,              // share of each shop sale kept by the market
  rent: { base: 20, perFixture: 30 },                                         // gold per shop day
  wages: { cashier: 0, stocker: 15, janitor: 10, guard: 25, barker: 12 },    // gold per shop day (cashiers: per sale)
  hireFeeDays: 2,               // hiring costs this many days of wages up front (the server's rule)
  repair: { perKill: 0.005, perDeath: 0.15, rate: 0.12, wornAt: 1, wornPenalty: 0.5 },
  craftOrderFee: 150,           // a master's attempt at a legendary commission
  registerTip: { pct: 0.03, capPerDay: 300 },   // the Register of First Sale: NPC customers tip, capped a day
  // What the town will spend in one shop in a shop day: NPC customers buy as keenly as ever up to this much, then
  // less and less (down to `floor` of their usual wish at `over` times it). A bigger store draws a bigger crowd.
  // Without it the till was an open tap: 600-1,000 customer looks an hour against ~125 looted units (econ-sim).
  // Each fixture past the first two adds perFixture, the first `full` of them; every one after that adds only
  // `after`; and every floor cell adds perCell (a big store draws from further off). The bigger floors of
  // 2026-12-20 (now by price, city.js floorFor: 10 x 9 up to 48 x 34) hold up to 120 fixtures (shop.js MAX_FIXTURES), where the old flat 60 a
  // fixture (and a floor of 0.1, which leaked: past the cap a crowd of looks still bought a tenth of the time)
  // would have let a large shop take ~27,000 an hour, 3.3x an hour of play. Tuned by tools/econ-sim.mjs check 3f: a floor filled
  // to the cap and restocked forever takes 5,100 on the cheapest stall up to 11,600 on the dearest grand house
  // an hour, the grand house 1.44x an hour of level-25 play (at most 1.5x), never less on a bigger floor.
  townSpend: { base: 240, perFixture: 60, full: 20, after: 6, perCell: 0.4, over: 1.5, floor: 0.05 },
  bounty: 0.10,                 // the insurer's bounty on a Bag of Holding On owner's goods slot
};

export const marketFee = price => Math.floor(Math.max(0, price) * ECON.marketFee);
export const townSpendPerDay = shop => {
  const ts = ECON.townSpend, n = Math.max(0, (shop?.fixtures?.length || 0) - 2);
  return ts.base + ts.perFixture * Math.min(n, ts.full) + ts.after * Math.max(0, n - ts.full) + Math.round(ts.perCell * (shop?.w || 0) * (shop?.d || 0));
};
// How keen NPC customers still are to buy here today (1 = as ever), given what they have spent so far.
export function townAppetite(shop, spent) {
  const cap = townSpendPerDay(shop), ts = ECON.townSpend;
  if (spent <= cap) return 1;
  return Math.max(ts.floor, 1 - (1 - ts.floor) * (spent - cap) / (cap * (ts.over - 1)));
}
// shop: { fixtures: [...] }. The corner stall you start with (a shelf and a till) is the base rent.
export const rentPerDay = shop => ECON.rent.base + ECON.rent.perFixture * Math.max(0, (shop?.fixtures?.length || 0) - 2);
// staff: [{ role }]. The cashier's pay is per sale (shop.js); everyone else is on a day rate.
export const wagesPerDay = staff => (staff || []).reduce((s, x) => s + (ECON.wages[x.role] || 0), 0);
export const hireFee = role => (ECON.wages[role] || 0) * ECON.hireFeeDays;
// Mending worn gear: a share of what the worn pieces are worth (fair price), by how worn they are (0..1).
export function repairCost(equip, wear, fairOf) {
  const w = Math.max(0, Math.min(1, wear || 0));
  if (w <= 0) return 0;
  const worth = Object.values(equip || {}).reduce((s, it) => s + (it ? fairOf(it) : 0), 0);
  return Math.max(1, Math.ceil(worth * ECON.repair.rate * w));
}
// How much of its gear bonus a character still gets at this wear (1 = all of it; worn out = less).
export const wearFactor = wear => ((wear || 0) >= ECON.repair.wornAt ? 1 - ECON.repair.wornPenalty : 1);

// ---- Property (docs/MASSIVE-WORLD.md section 5; js/property.js plays these rules, the server mirrors them).
// Every building in a city is a property: the city sells it at `price` and lets it; a new character owns nothing.
// Property money runs on the REAL day (86,400 s, the lead's decision 2026-12-20, the server the same): city rent,
// player rent, an NPC tenant's rent and the tax are charged once a real day at dayMult (3) times their shop-day
// value (rentDay, price * tax); the first day is paid up front; at most maxCatchupDays are charged at once (time
// beyond that is free); three unpaid days evict a tenant, three unpaid tax days return the building to the city;
// notice evicts at the first day boundary at least 24 h after it was given. Shop sales, wages and tips stay on the
// shop day (ECON.daySecs). tools/econ-sim.mjs (the property block, checks 3a-3e) tunes these:
//   - price is about 90 shop-day rents (30 real-day rents): an owner-occupier saves rent less tax (82% of the
//     rent) and is paid back in ~37 real days; an NPC merchant (70% of the rent) pays a building back in ~58;
//   - letting to players at the city's rent earns the owner 82% of it a day (a transfer between players);
//   - a market stall (75 a real day) is under a fifth of what a casual's (1 h a day) stall till takes in a day;
//   - the big buildings rent and cost more steeply (medium 2x, large 3x, grand 9x a small shop's rent per floor cell
//     and up), so a grand house is ~18 days of play for a level-25 regular (4 h a day): a long-term goal.
// The shop-day tables before this: 1,200 / 6,000 / 20,000 / 60,000 / 180,000, then 8,500 / 20,000 / 50,000 / 125,000 /
// 300,000 (tuned for 72 settled shop days a real day, which evicted casual players).
//   price      what the city asks for the building (a district factor moves it, city.js DISTRICT_FACTOR)
//   rentDay    the rent a shop day; a real day of rent is dayMult times it
export const PROPERTY = {
  tiers: {
    stall: { price: 2250, rentDay: 25 },
    small: { price: 5400, rentDay: 60 },
    medium: { price: 27000, rentDay: 300 },
    large: { price: 81000, rentDay: 900 },
    grand: { price: 243000, rentDay: 2700 },
  },
  realDaySecs: 86400, // property money is settled per real day
  dayMult: 3,         // a real day costs this many shop days of rent and tax
  tax: 0.002,         // of the price, per shop-day unit (so 0.6% of the price a real day), for every building you own
  npcRent: 0.7,       // a wandering NPC merchant pays this share of the rent to the owner
  sellBack: 0.6,      // the city buys a building back instantly at this share of its price
  evictDays: 3,       // a tenant this many real days behind on rent is evicted
  repossessDays: 3,   // an owner this many real days behind on tax loses the building to the city
  noticeDays: 1,      // notice: out at the first day boundary at least this many real days later
  maxCatchupDays: 7,     // at most this many real days are charged at once
  starterDays: 7,     // Auntie Brindle's corner stall (Under the Floorboards): this many real days of rent paid
  maxOwned: 12,       // how many buildings one character can own
};
const DAY_MULT = PROPERTY.dayMult;
// a real day of each (gold)
export const cityRentPerDay = rentDay => rentDay * DAY_MULT;
export const propertyTax = price => Math.max(1, Math.round(price * PROPERTY.tax * DAY_MULT));
export const npcRentOf = rentDay => Math.round(rentDay * PROPERTY.npcRent * DAY_MULT);
export const sellBackOf = price => Math.floor(price * PROPERTY.sellBack);
