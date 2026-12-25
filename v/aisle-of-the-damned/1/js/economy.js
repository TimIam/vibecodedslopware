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
  townSpend: { base: 240, perFixture: 60, over: 1.5, floor: 0.1 },
  bounty: 0.10,                 // the insurer's bounty on a Bag of Holding On owner's goods slot
};

export const marketFee = price => Math.floor(Math.max(0, price) * ECON.marketFee);
export const townSpendPerDay = shop => ECON.townSpend.base + ECON.townSpend.perFixture * Math.max(0, (shop?.fixtures?.length || 0) - 2);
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
