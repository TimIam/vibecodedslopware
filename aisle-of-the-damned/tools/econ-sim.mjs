#!/usr/bin/env node
// Economy simulation for Aisle of the Damned: one server (128 players) over a week. Where gold comes from,
// where it goes, and whether the sinks in js/economy.js keep inflation bounded.
//
//   node aisle-of-the-damned/tools/econ-sim.mjs [--seed 7] [--days 7] [--players 128] [--ruleset pve|pvp]
//        [--mature] [--npc-cap] [--json [file]] [--check] [--quiet]
//
//   --mature   start the server as it looks after a few weeks (most characters at the cap in rare and epic
//              gear, shops built, purses empty) instead of fresh at level 1: the steady state
//   --check    runs a fresh week and a mature week for the ruleset and exits 1 unless both checks hold
//   --json     the whole report as JSON (to a file, or to stdout with no file name)
//   --npc-cap  what-if, not in the game: the town spends at most MODEL.npcCap gold a shop day in one shop
//              (the smallest change that would bring the level-25 faucets down to what the sinks can take)
//
// Every number the game has comes from the game's own modules: loot and prices from js/items.js (rollLoot,
// fairPrice, vendorPrice, craft, quality odds), the XP curve, monsters' goods and quest gold from js/world.js,
// story gold and the legendary chains' commissions from js/story.js, goods and fixtures from js/data.js, the
// NPC customers' price reactions, budgets and pacing from js/shop.js (the real stepShop is run headless once
// to measure how many customers look at a shelf and get through the till in an hour), and every sink from
// js/economy.js. Copied from js/game.js, which cannot be imported without its network layer: kill coins
// round((1 + level * 0.8) * (boss 8 | champion 3 | 1) * (0.5 + rng)), a 55% chance (x1.3 on PvP servers) of
// 1-2 goods per kill, the bot's rule of hiring Pim at 160 gold.
//
// What is modelled, per player and hour played (see MODEL below for the assumptions that are not game data):
//   faucets    kill coins, the NPC vendor (15% of fair), NPC customers at the shop till (goods, materials and
//              gear up to their 140 gold budget), world quests, story lines, level-25 dailies, the Register of
//              First Sale's tips
//   sinks      the market fee on every shop sale, the cashier's pay per sale, rent and day wages per shop day,
//              hiring fees, repairs, fixtures, legendary commissions, crafting supplies from NPC suppliers
//   transfers  gear, crafted gear, consumables and materials bought from other players' shops (the market fee
//              is the only gold that leaves), PvP loot (the killer takes the victim's unprotected bag)
//
// THE CHECKS (--check). Prices in this game are of two kinds. What NPCs pay and charge (goods at the till, the
// pawnbroker, supplies, fixtures, wages, rent) is fixed by the game and cannot inflate. What players charge each
// other for gear can, when gold is created faster than gear is. So:
//   1. Bounded inflation, three parts:
//      a. gold does not outrun gear: over the last two days of the fresh week and of the mature week, the net
//         gold created (faucets less sinks) is at most the fair value of the gear players put up for sale;
//      b. the player-to-player gear price index (what sellers can charge, as a multiple of fair price, moved
//         each day by how much of the street's gear found a buyer) ends both weeks at or under
//         CHECK.priceIndexMax, the top of what the game's own customers call a fair price;
//      c. on a mature server the level-25 players' sinks take back at least CHECK.sinkRatio of the gold their
//         play creates (at least half), and no more than CHECK.sinkRatioMax (a shrinking economy).
//   2. The starter stall stays open: in the fresh week a casual player below level 6 takes in at the till
//      (after the market fee and the cashier) at least CHECK.stallCover times the base rent per shop day
//      (lower quartile), and no casual player's shop is shut for unpaid rent in the first two days.
// The report also prints what the checks do not ask for: gold per head still grows every day (see "net").
import fs from 'node:fs';
import * as I from '../js/items.js';
import * as W from '../js/world.js';
import * as D from '../js/data.js';
import * as S from '../js/story.js';
import * as Shop from '../js/shop.js';
import { ECON, marketFee, rentPerDay, wagesPerDay, hireFee, repairCost, wearFactor, PROPERTY, propertyTax, npcRentOf, cityRentPerDay, townSpendPerDay } from '../js/economy.js';
import { TIERS, TIER_ORDER, buildCity, CITY_IDS } from '../js/city.js';
import { rng } from '../js/rng.js';

D.setItemsModule(I);
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const CFG = { seed: Number(opt('seed', 7)), days: Number(opt('days', 7)), players: Number(opt('players', 128)), ruleset: opt('ruleset', 'pve') === 'pvp' ? 'pvp' : 'pve',
  mature: !!opt('mature', false), npcCap: !!opt('npc-cap', false), check: !!opt('check', false), json: opt('json', null), quiet: !!opt('quiet', false) };

export const CHECK = { sinkRatio: 0.50, sinkRatioMax: 1.05, priceIndexMax: 1.1, stallCover: 2 };

// Assumptions that are not game data (everything else is read from the modules).
export const MODEL = {
  archetypes: {
    casual: { share: 0.50, hours: 1, fight: 0.60, dailies: 1 },
    regular: { share: 0.35, hours: 3, fight: 0.65, dailies: 3 },
    hardcore: { share: 0.15, hours: 6, fight: 0.70, dailies: 5 },
  },
  killSecs: 30,                 // one kill with the walk to the next camp and the rest after it (fight.js: 8-14 s of fighting)
  ranks: { boss: 0.02, champion: 0.08 },   // share of kills (dungeon bosses, camp champions)
  shopkeepers: 0.30,            // run the shop seriously: more shelves, a guard and a barker, 15% less time fighting
  vendorOnly: 0.10,             // never stock a shelf: everything goes to the pawnbroker
  crafters: 0.20,               // have a primary profession and craft a few pieces an hour
  craftsPerHour: 6,
  questShare: { casual: 0.25, regular: 0.35, hardcore: 0.45 },   // of the world's one-off quests at each level (a character sees its own region and the neutral ones)
  tillTime: 0.15,               // share of an hour a player without a cashier stands at the till
  bagStacks: 20,                // bag slots left for goods and materials: what does not fit on a shelf or in the bag is vendored
  deathsPerHour: 0.25,          // to monsters
  shrink: { noGuard: 0.04, guard: 0.01 },   // shelved units shoplifted per unit sold
  pvp: { killedPerHour: 0.12, looted: 0.8 },   // PvP server: chance an hour in the field ends on another player's blade; share of the corpse bag the killer carries home
  spend: 0.35,                  // share of the purse a player will put into one gear upgrade
  browse: 60,                   // listings a player looks through in an hour
  listDays: 3,                  // unsold gear is pulled and vendored after this long
  potionsPerHour: { casual: 0, regular: 1, hardcore: 2 },
  chainHours: 14, spareKeyHours: 3,   // level-25 hours of play a legendary chain / the Spare Key take
  fixtures: { keeper: 7, other: 4 },  // how far a shop grows (NPC customers never run out, so two shelves hold a hunter's loot; shopkeepers build for show)
  npcCap: { base: 240, perFixture: 60 },   // --npc-cap only: gold the town will spend in one shop per shop day
};

const KPH = 3600 / MODEL.killSecs;
const SHOP_DAYS_PER_HOUR = 3600 / ECON.daySecs;
const RARE_CHEST_25 = I.fairPrice(I.makeItem(rng(1), { base: 'plate_chest', level: 25, rarity: 'rare', profile: 'bouncer' }));

// ---------------------------------------------------------------------------------------------------------
// The real shop, measured once: looks at a shelf and sales through the till per hour, by shelves and who is
// at the till. (Everything stocked, priced to sell: the ceiling the sim's shelves work under.)
// ---------------------------------------------------------------------------------------------------------
const SHELF_SPOTS = [[3, 3], [7, 3], [1, 1], [5, 1], [9, 1], [3, 5], [7, 5], [1, 7], [9, 7]];
function measureShop(shelves, staff) {
  const s = Shop.newShop(11 + shelves, 'calib');
  let placed = 0;
  for (const [x, z] of SHELF_SPOTS) { if (placed >= shelves) break; if (Shop.placeFixture(s, 'fix_shelf', x, z, 0).ok) placed++; }
  Shop.placeFixture(s, 'fix_checkout', 5, 7, 0);
  if (staff !== 'self') Shop.hireCashier(s, staff, 1e9);
  Shop.setOpen(s, true);
  let looks = 0, sales = 0;
  const secs = 900, dt = 0.25;
  for (let t = 0; t < secs; t += dt) {
    for (const f of s.fixtures) for (const sl of f.slots) if (!sl.item || sl.item.qty < 5) { sl.item = D.makeGood('rat_tails', 10); sl.price = 1; }
    Shop.stepShop(s, dt, { playerAtTill: staff === 'self', onEmote: () => { looks++; }, onSale: () => { sales++; } });
  }
  return { shelves: placed, looks: looks * 3600 / secs, sales: sales * 3600 / secs };
}
const CALIB = {};
for (const staff of ['self', 'pim']) CALIB[staff] = [1, 3, 6].map(n => measureShop(n, staff));
const lerpCal = (staff, shelves, k) => {
  const rows = CALIB[staff === 'dolores' ? 'pim' : staff];
  if (shelves <= rows[0].shelves) return rows[0][k];
  for (let i = 1; i < rows.length; i++) if (shelves <= rows[i].shelves) { const a = rows[i - 1], b = rows[i]; return a[k] + (b[k] - a[k]) * (shelves - a.shelves) / Math.max(1, b.shelves - a.shelves); }
  return rows.at(-1)[k];
};
// An NPC customer who looks at an item buys it by shop.js's reaction odds, if it is within the budget (25..140).
const budgetOk = price => (price <= 25 ? 1 : price > 140 ? 0 : (141 - price) / 116);
const buyOdds = (price, fair) => Shop.REACTIONS[Shop.reactTo(price, fair)].buy * budgetOk(price);

// ---------------------------------------------------------------------------------------------------------
// Tables from the game modules.
// ---------------------------------------------------------------------------------------------------------
const GOODS_AT = Array.from({ length: W.MAX_LEVEL + 1 }, (_, L) => W.MONSTERS.filter(m => m.rank === 'normal' && m.levels[0] <= L && L <= m.levels[1] && !String(m.zone).startsWith('dun_'))
  .map(m => (m.goods || []).filter(g => D.GOODS[g])));
const QUEST_GOLD_AT = Array.from({ length: W.MAX_LEVEL + 1 }, (_, L) => W.QUESTS.filter(q => !q.repeatable && q.level === L).reduce((s, q) => s + q.rewards.gold, 0));
const REPEAT_AT = L => { const qs = W.QUESTS.filter(q => q.repeatable && !q.daily && q.level <= L); return qs.length ? qs.sort((a, b) => b.level - a.level)[0].rewards.gold : 0; };
const DAILIES = W.QUESTS.filter(q => q.daily).map(q => q.rewards.gold);
const STORY = S.QUESTLINES.map(l => ({ id: l.id, kind: l.kind, race: l.race || null, level: Array.isArray(l.level) ? l.level[1] ?? l.level[0] : l.level || 1, gold: l.rewards?.gold || 0 }));
const CHAIN = Object.fromEntries(S.LEGENDARY_CHAINS.map(l => [l.class || l.legendary, { id: l.id, legendary: l.legendary, gold: l.rewards?.gold || 0, orders: l.steps.filter(s => s.type === 'craft_order').map(s => s.minQuality) }]));
const CROSS = ['leg_register_first_sale', 'leg_bag_holding_on', 'leg_pocket_rocks'];
const RACES = W.RACES.map(r => r.id);
const score = it => (it ? it.level * (I.RARITY[it.rarity]?.budget || 1) * (it.quality ? I.QUALITY[it.quality].mult : 1) : 0);
const fairOf = it => I.fairPrice(it);

// ---------------------------------------------------------------------------------------------------------
// One run.
// ---------------------------------------------------------------------------------------------------------
export function simulate({ seed = 7, days = 7, players: N = 128, ruleset = 'pve', mature = false, npcCap = false } = {}) {
  const r = rng(seed * 7919 + (ruleset === 'pvp' ? 17 : 0) + (mature ? 101 : 0));
  const pvp = ruleset === 'pvp';
  const FAUCETS = ['coins', 'vendor', 'till_goods', 'till_mats', 'till_gear', 'quests', 'story', 'dailies', 'tips'];
  const SINKS = ['market_fee', 'cashier_pay', 'rent', 'day_wages', 'hire_fees', 'repairs', 'fixtures', 'commissions', 'supplies'];
  const XFERS = ['p2p_gear', 'p2p_crafted', 'p2p_consumables', 'p2p_mats', 'pvp_loot'];
  const blank = () => Object.fromEntries([...FAUCETS, ...SINKS, ...XFERS].map(k => [k, 0]));
  const daysOut = [];
  let day = null, market = [], potions = [], priceIndex = 1, nextId = 1;
  const pvpFlow = { kills: 0, stacks: 0, fairTaken: 0, fairLost: 0, fairDestroyed: 0, byArch: { casual: { won: 0, lost: 0 }, regular: { won: 0, lost: 0 }, hardcore: { won: 0, lost: 0 } } };

  // ---- the population
  const pop = [];
  const archList = Object.entries(MODEL.archetypes);
  for (let i = 0; i < N; i++) {
    let x = (i + 0.5) / N, arch = archList[0][0];
    for (const [id, a] of archList) { if (x < a.share) { arch = id; break; } x -= a.share; }
    const cls = r.pick(I.CLASS_IDS), A = MODEL.archetypes[arch];
    const keeper = r() < MODEL.shopkeepers, vendorOnly = !keeper && arch === 'casual' && r() < MODEL.vendorOnly * 2;
    const p = { id: i, arch, cls, race: r.pick(RACES), hours: A.hours, fight: A.fight * (keeper ? 0.85 : 1), keeper, vendorOnly, crafter: r() < MODEL.crafters ? r.pick(I.PRIMARY) : null, skill: 0,
      level: 1, kx: 0, gold: 60, equip: {}, wear: 0, fixtures: 2, cashier: null, staff: [], shelf: [], back: [], closed: false, story: new Set(), cappedHours: 0, chain: 0, chains: 0, legendaries: [],
      income: 0, spent: 0, tillDay: 0, shopDays: 0, rentMissed: 0, haul: [] };
    const cg = I.CLASS_GEAR[cls];
    for (const s of ['main_hand', 'off_hand', 'ranged', 'instrument']) if (cg[s].length) p.equip[s] = I.makeItem(r, { base: cg[s][0], level: 1, rarity: 'common', profile: cls });
    p.equip.chest = I.makeItem(r, { base: `${cg.armor}_chest`, level: 1, rarity: 'common', profile: cls });
    if (mature) {       // a server a few weeks old: levels by play time, worn gear to match, shops built
      p.level = arch === 'casual' ? 14 + Math.floor(r() * 12) : 25;
      p.level = Math.min(25, p.level);
      for (const s of I.slotsForClass(cls)) {
        if (s === 'off_hand' && p.equip.main_hand?.hands === 2) continue;
        const weapon = ['main_hand', 'off_hand', 'ranged', 'instrument'].includes(s);
        const base = weapon ? cg[s][0] : I.ARMOR_SLOTS.includes(s) ? `${cg.armor}_${s}` : s.startsWith('ring') ? 'ring' : s;
        if (!I.BASE[base]) continue;
        const x2 = r(), rarity = arch === 'hardcore' ? (x2 < 0.45 ? 'epic' : 'rare') : arch === 'regular' ? (x2 < 0.2 ? 'epic' : x2 < 0.8 ? 'rare' : 'uncommon') : (x2 < 0.4 ? 'rare' : 'uncommon');
        p.equip[s] = I.makeItem(r, { base, level: p.level, rarity, profile: cls });
      }
      p.gold = 0; p.cashier = vendorOnly ? null : 'pim'; p.fixtures = keeper ? MODEL.fixtures.keeper - 1 : MODEL.fixtures.other - 1; if (keeper) p.staff = [{ role: 'guard' }, { role: 'barker' }];
      for (const l of STORY) if (l.level <= p.level && (!l.race || l.race === p.race)) p.story.add(l.id);
      if (p.level >= 25) { p.cappedHours = MODEL.spareKeyHours + 1; if (p.crafter) p.skill = 400; }
    }
    pop.push(p);
  }
  const startGold = pop.reduce((s, p) => s + p.gold, 0);

  // ---- bookkeeping: every coin that enters or leaves a purse goes through these
  const cohort = p => (p.level >= W.MAX_LEVEL ? 'capped' : 'leveling');
  function faucet(p, k, n) { if (n <= 0) return; p.gold += n; p.income += n; day.flows[k] += n; day.byArch[p.arch].in += n; day.cohort[cohort(p)].in += n; }
  function sink(p, k, n) { if (n <= 0) return; p.gold -= n; p.spent += n; day.flows[k] += n; day.byArch[p.arch].out += n; day.cohort[cohort(p)].out += n; }
  // A sale in a player's shop to another player: the buyer pays, the market keeps its fee, the seller gets the rest.
  function transfer(buyer, seller, k, price) { buyer.gold -= price; const fee = marketFee(price); seller.gold += price - fee; day.flows[k] += price; day.flows.market_fee += fee; seller.spent += fee; day.byArch[seller.arch].out += fee; day.cohort[cohort(seller)].out += fee; }

  const stackOf = (type, id, qty) => (type === 'good' ? D.makeGood(id, qty) : I.makeMat(id, qty));
  const unitFair = it => (it.type === 'gear' ? fairOf(it) : D.fairPriceOf(it));
  function addStack(list, it) {
    if (it.type !== 'gear') { const s = list.find(x => x.type === it.type && x.id === it.id && x.qty < 10); if (s) { const n = Math.min(10 - s.qty, it.qty); s.qty += n; it.qty -= n; if (it.qty <= 0) return; } }
    list.push(it);
  }
  const vendor = (p, it) => faucet(p, 'vendor', it.type === 'gear' ? I.vendorPrice(it) : D.vendorPrice(it));
  function wearItem(p, it) {       // put it on if it is better than what the slot holds; returns the item to get rid of (or null)
    if ((it.reqLevel || 1) > p.level) return it;
    const slots = I.fitsSlots(it).filter(s => I.canEquip(p.cls, it, s) && !(s === 'off_hand' && p.equip.main_hand?.hands === 2));
    if (!slots.length) return it;
    const s = slots.sort((a, b) => score(p.equip[a]) - score(p.equip[b]))[0];
    if (score(it) <= score(p.equip[s]) + 0.01) return it;
    const old = p.equip[s] || null; p.equip[s] = it;
    if (s === 'main_hand' && it.hands === 2 && p.equip.off_hand) { const off = p.equip.off_hand; delete p.equip.off_hand; dispose(p, off); }
    return old;
  }
  function list(p, it, k = 'p2p_gear') { const fair = fairOf(it); market.push({ id: nextId++, it, seller: p, day: day.n, fair, k, users: I.equippersOf(it) }); day.listed++; day.listedFair += fair; }
  function dispose(p, it) {        // a piece of gear the player will not wear
    if (!it) return;
    const f = fairOf(it);
    if (p.vendorOnly) return vendor(p, it);
    if (f <= 140) return addStack(p.back, it);                              // an NPC customer can afford it: the armor rack
    if (it.rarity !== 'poor' && it.rarity !== 'common' && it.level >= 4) return list(p, it);
    vendor(p, it);
  }
  function levelUp(p) {
    p.level++;
    const q = Math.round(QUEST_GOLD_AT[p.level - 1] * MODEL.questShare[p.arch]);
    faucet(p, 'quests', q);
    for (const l of STORY) if (!p.story.has(l.id) && l.level < p.level && l.level < W.MAX_LEVEL && (!l.race || l.race === p.race)) { p.story.add(l.id); faucet(p, 'story', l.gold); }
  }

  function playHour(p, frac) {
    const capped = p.level >= W.MAX_LEVEL;
    p.gold0 = p.gold;
    const worn = wearFactor(p.wear) < 1;
    const kills = Math.round(KPH * p.fight * frac * (worn ? 1 - ECON.repair.wornPenalty * 0.5 : 1));   // worn-out gear: slower kills
    const loot = p.haul.splice(0);                                          // what a PvP kill brought in last hour
    const goods = GOODS_AT[p.level];
    for (let k = 0; k < kills; k++) {
      const x = r(), rank = p.level >= 5 && x < MODEL.ranks.boss ? 'boss' : x < MODEL.ranks.boss + MODEL.ranks.champion ? 'champion' : 'normal';
      faucet(p, 'coins', Math.round((1 + p.level * 0.8) * (rank === 'boss' ? 8 : rank === 'champion' ? 3 : 1) * (0.5 + r())));
      const gl = goods.length ? goods[Math.floor(r() * goods.length)] : [];
      if (gl.length && r() < Math.min(1, (rank === 'boss' ? 1 : 0.55) * (pvp ? I.PVP.dropMult : 1))) loot.push(stackOf('good', gl[Math.floor(r() * gl.length)], 1 + (r() < 0.35 ? 1 : 0) + (rank === 'boss' ? 2 : 0)));
      const res = I.rollLoot({ monsterLevel: p.level, monsterRank: rank, ruleset, rng: r, forClass: r() < 0.6 ? p.cls : undefined });
      for (const g of res.gear) loot.push(g);
      for (const m of res.mats) loot.push(m);
      if (!capped) { p.kx += W.RANK_XP[rank]; while (p.level < W.MAX_LEVEL && p.kx >= W.KILL_TARGET(p.level)) { p.kx -= W.KILL_TARGET(p.level); levelUp(p); } }
    }
    p.wear = Math.min(1.2, p.wear + kills * ECON.repair.perKill);
    if (r() < MODEL.deathsPerHour * frac) p.wear = Math.min(1.2, p.wear + ECON.repair.perDeath);
    // ---- a PvP server: now and then the hour ends on another player's blade, and the bag changes hands
    if (pvp && p.level >= 8 && r() < MODEL.pvp.killedPerHour * p.fight * frac) {
      const foes = pop.filter(o => o !== p && Math.abs(o.level - p.level) <= 6);
      if (foes.length) {
        const tot = foes.reduce((s, o) => s + o.hours * o.level, 0); let y = r() * tot, killer = foes[0];
        for (const o of foes) { y -= o.hours * o.level; if (y <= 0) { killer = o; break; } }
        // what is in the bag when it happens: the 25 dearest stacks of the hour's haul (the rest was carried
        // home on an earlier trip); the six protected slots keep the best of those, the other 19 drop
        const merged = []; for (const it of loot.splice(0)) addStack(merged, it);
        const bag = merged.sort((a, b) => unitFair(b) * (b.qty || 1) - unitFair(a) * (a.qty || 1));
        loot.push(...bag.slice(0, 6), ...bag.slice(25));
        for (const it of bag.slice(6, 25)) {
          const f = unitFair(it) * (it.qty || 1);
          pvpFlow.stacks++; pvpFlow.fairLost += f; pvpFlow.byArch[p.arch].lost += f;
          if (r() < MODEL.pvp.looted) { killer.haul.push(it); pvpFlow.fairTaken += f; pvpFlow.byArch[killer.arch].won += f; day.flows.pvp_loot += f; } else pvpFlow.fairDestroyed += f;
        }
        pvpFlow.kills++; p.wear = Math.min(1.2, p.wear + ECON.repair.perDeath);
      }
    }
    // ---- back in town: wear what is better, shelve or list or pawn the rest
    for (const it of loot) {
      if (it.type === 'gear') dispose(p, wearItem(p, it));
      else if (p.vendorOnly) vendor(p, it);
      else addStack(p.back, it);
    }
    runShop(p, frac);
    // ---- rent and day wages fall due every shop day
    const sd = SHOP_DAYS_PER_HOUR * frac;
    p.shopDays += sd;
    if (!p.vendorOnly) {
      const rent = Math.round(rentPerDay({ fixtures: { length: p.fixtures } }) * sd);
      if (p.gold >= rent) { sink(p, 'rent', rent); p.closed = false; } else { p.closed = true; p.rentMissed++; day.rentMissed[p.arch]++; }
      const wages = Math.round(wagesPerDay(p.staff) * sd);
      if (p.gold >= wages) sink(p, 'day_wages', wages); else p.staff = [];   // unpaid staff walk
    }
    // ---- repairs: at the smithy once the gear is half worn (or worn out), if the purse allows
    if (p.wear >= 0.5) { const c = repairCost(p.equip, p.wear, fairOf); if (p.gold >= c) { sink(p, 'repairs', c); p.wear = 0; } }
    // ---- spending on the shop (the first time the purse could pay for a second shelf: check 4a)
    // (within the hour: as if the hour's gold came in evenly)
    const cost1 = D.FIXTURES.fix_shelf.cost, was = p.played || 0;
    p.played = was + frac;
    if (p.shelfAt == null && !p.vendorOnly && p.gold >= cost1) { p.shelfAt = was + frac * Math.max(0, Math.min(1, (cost1 - p.gold0) / Math.max(1, p.gold - p.gold0))); p.shelfDay = day.n; p.shelfLevel = p.level; }
    if (!p.vendorOnly) {
      if (!p.cashier && p.gold >= 160) { const c = Shop.CASHIERS[0]; sink(p, 'hire_fees', c.fee); p.cashier = c.id; }
      const maxFix = p.keeper ? MODEL.fixtures.keeper : MODEL.fixtures.other;
      if (p.back.length > 6 && p.fixtures < maxFix && p.gold >= D.FIXTURES.fix_shelf.cost * 2) { sink(p, 'fixtures', D.FIXTURES.fix_shelf.cost); p.fixtures++; if (p.boughtAt == null) p.boughtAt = p.played; }
      if (p.keeper) for (const role of ['guard', 'barker']) if (!p.staff.some(s => s.role === role) && p.gold >= hireFee(role) + 40 * ECON.wages[role]) { sink(p, 'hire_fees', hireFee(role)); p.staff.push({ role }); }
    }
    buyGear(p);
    if (p.crafter) craftSession(p, frac);
    // ---- potions: bought from an alchemist's shelf, drunk
    for (let k = 0; k < MODEL.potionsPerHour[p.arch] * frac; k++) {
      const i = potions.findIndex(o => o.seller !== p && o.level <= p.level + 3 && o.price * 6 <= p.gold);
      if (i < 0) break;
      const o = potions[i]; transfer(p, o.seller, 'p2p_consumables', o.price); if (--o.qty <= 0) potions.splice(i, 1);
    }
    // ---- level 25: the Spare Key, then the legendary chains (commissions at 150 gold an attempt)
    if (capped) {
      p.cappedHours += frac;
      for (const l of STORY) if (!p.story.has(l.id) && l.level >= W.MAX_LEVEL && p.cappedHours >= MODEL.spareKeyHours) { p.story.add(l.id); faucet(p, 'story', l.gold); }
      if (p.cappedHours >= MODEL.spareKeyHours && p.arch !== 'casual') {
        p.chain += frac;
        const ch = p.chains === 0 ? CHAIN[p.cls] : CHAIN[CROSS[p.chains - 1]];
        if (ch && p.chain >= MODEL.chainHours / 2 && !p.ordered) {
          let ok = true;
          for (const minQ of ch.orders) { let got = false; for (let k = 0; k < 400 && p.gold >= ECON.craftOrderFee; k++) { sink(p, 'commissions', ECON.craftOrderFee); if (I.rollQuality(r, I.MAX_CRAFT_SKILL, I.recipeSkill(W.MAX_LEVEL)) >= minQ) { got = true; break; } } ok = ok && got; }
          p.ordered = ok;
        }
        if (ch && p.chain >= MODEL.chainHours && p.ordered) {
          faucet(p, 'story', ch.gold); p.chain = 0; p.ordered = false; p.chains++; p.legendaries.push(ch.legendary);
          const def = S.LEGENDARIES[ch.legendary];
          if (def?.base) dispose(p, wearItem(p, I.makeLegendary(r, { id: ch.legendary, ...def }, { cls: p.cls })));
        }
      }
    }
  }

  // The shop for one hour of play: shelves restocked from the back room, NPC customers by the measured pacing.
  function runShop(p, frac) {
    if (p.vendorOnly) return;
    const shelves = Math.max(1, p.fixtures - 1), slots = shelves * D.FIXTURES.fix_shelf.slots;
    const staff = p.cashier || 'self', staffed = p.closed ? 0 : p.cashier ? 1 : MODEL.tillTime;
    const guard = p.staff.some(s => s.role === 'guard'), barker = p.staff.some(s => s.role === 'barker');
    const looksH = lerpCal(staff, shelves, 'looks') * (barker ? 1.2 : 1) * staffed, tillH = lerpCal(staff, shelves, 'sales') * (p.cashier === 'dolores' ? 1.8 : 1) * staffed;
    const wage = p.cashier ? Shop.CASHIERS.find(c => c.id === p.cashier).wage : 0;
    const register = p.legendaries.includes('leg_register_first_sale');
    let tips = 0, townLeft = npcCap ? (MODEL.npcCap.base + MODEL.npcCap.perFixture * Math.max(0, p.fixtures - 2)) * SHOP_DAYS_PER_HOUR * frac : Infinity;
    const STEPS = 6;
    for (let st = 0; st < STEPS; st++) {
      while (p.shelf.length < slots && p.back.length) { const it = p.back.shift(); it.price = Math.max(1, Math.round(unitFair(it) * (0.92 + r() * 0.16))); p.shelf.push(it); }
      if (!p.shelf.length || !staffed) continue;
      const per = looksH * frac / STEPS / p.shelf.length;
      let room = tillH * frac / STEPS;
      for (const it of p.shelf) {
        const f = unitFair(it), want = per * buyOdds(it.price, f);
        let n = Math.floor(want) + (r() < want % 1 ? 1 : 0);
        n = Math.min(n, it.qty || 1, Math.floor(room) + (r() < room % 1 ? 1 : 0), Math.floor(townLeft / it.price));
        if (n <= 0) continue;
        room -= n; townLeft -= n * it.price;
        const gross = n * it.price, fee = n * marketFee(it.price);
        faucet(p, it.type === 'good' ? 'till_goods' : it.type === 'mat' ? 'till_mats' : 'till_gear', gross);
        sink(p, 'market_fee', fee); sink(p, 'cashier_pay', n * wage);
        p.tillDay += gross - fee - n * wage; day.sales += n;
        if (register) tips += gross * ECON.registerTip.pct;
        it.qty = (it.qty || 1) - n;
        const stolen = Math.min(it.qty, Math.floor(n * (guard ? MODEL.shrink.guard : MODEL.shrink.noGuard) + r()));   // shoplifters
        it.qty -= stolen; day.stolen += stolen;
      }
      p.shelf = p.shelf.filter(it => (it.qty || 0) > 0);
    }
    if (register) faucet(p, 'tips', Math.min(Math.round(tips), Math.round(ECON.registerTip.capPerDay * SHOP_DAYS_PER_HOUR * frac)));
    // what neither the shelves nor the bag hold goes to the pawnbroker, cheapest first
    if (p.back.length > MODEL.bagStacks) { p.back.sort((a, b) => unitFair(b) * (b.qty || 1) - unitFair(a) * (a.qty || 1)); for (const it of p.back.splice(MODEL.bagStacks)) vendor(p, it); }
  }

  // One look along the street: the best upgrade the purse allows.
  function buyGear(p) {
    if (!market.length) return;
    let best = null, gain = 0;
    const budget = p.gold * MODEL.spend;
    for (let k = 0; k < MODEL.browse; k++) {
      const l = market[Math.floor(r() * market.length)];
      if (l.sold || l.seller === p || !l.users.includes(p.cls) || (l.it.reqLevel || 1) > p.level) continue;
      const price = Math.max(1, Math.round(l.fair * priceIndex));
      if (price > budget) continue;
      const slots = I.fitsSlots(l.it).filter(s => I.canEquip(p.cls, l.it, s));
      if (!slots.length) continue;
      const g = score(l.it) - Math.min(...slots.map(s => score(p.equip[s])));
      if (g > gain + 0.5) { gain = g; best = l; }
    }
    if (!best) return;
    const price = Math.max(1, Math.round(best.fair * priceIndex));
    transfer(p, best.seller, best.k, price); best.sold = true; day.soldListings++;
    dispose(p, wearItem(p, best.it));
  }

  // A crafter's hour: the best recipe the skill allows, supplies from the NPC supplier (a sink), the other
  // materials from players' shelves (a transfer, less the market fee), the piece onto the crafter's own shelf.
  function craftSession(p, frac) {
    const recs = I.RECIPES.filter(x => !x.trade && x.profession === p.crafter && x.reqSkill <= p.skill && x.level <= Math.max(1, p.level));   // Trade Orders: checks 5a/5b
    if (!recs.length) return;
    const top = Math.max(...recs.map(x => x.level)), pool = recs.filter(x => x.level === top);
    const crafter = { name: 'p' + p.id, primary: p.crafter, primarySkill: p.skill };
    for (let k = 0; k < Math.round(MODEL.craftsPerHour * frac); k++) {
      const rec = pool[Math.floor(r() * pool.length)];
      const supplies = rec.mats.filter(m => I.MATERIALS[m.id].source === 'vendor').reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0);
      const mats = rec.mats.filter(m => I.MATERIALS[m.id].source !== 'vendor').reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0);
      if (p.gold < (supplies + mats) * 1.5) break;
      sink(p, 'supplies', supplies);
      const gatherer = pop[Math.floor(r() * N)];
      if (gatherer !== p && mats > 0) transfer(p, gatherer, 'p2p_mats', mats);
      const out = I.craft(rec, crafter, r, { forClass: r.pick(I.CLASS_IDS) });
      if (!out.ok) break;
      if (out.item.type === 'gear') { const f = fairOf(out.item); if (f <= 140) addStack(p.back, out.item); else list(p, out.item, 'p2p_crafted'); }
      else potions.push({ seller: p, level: rec.level, qty: out.item.qty || 1, price: Math.max(1, Math.round(out.item.fair)) });
    }
    p.skill = crafter.primarySkill;
  }

  // ---- the week
  const maxHours = Math.max(...Object.values(MODEL.archetypes).map(a => a.hours));
  for (let d = 1; d <= days; d++) {
    day = { n: d, flows: blank(), byArch: Object.fromEntries(archList.map(([id]) => [id, { in: 0, out: 0 }])), cohort: { capped: { in: 0, out: 0, hours: 0 }, leveling: { in: 0, out: 0, hours: 0 } },
      rentMissed: { casual: 0, regular: 0, hardcore: 0 }, listed: 0, listedFair: 0, soldListings: 0, sales: 0, stolen: 0, stall: [] };
    for (const p of pop) { p.tillDay = 0; p.shopDays0 = p.shopDays; p.lvl0 = p.level; }
    for (const p of pop) if (p.level >= W.MAX_LEVEL) for (let k = 0; k < MODEL.archetypes[p.arch].dailies; k++) faucet(p, 'dailies', DAILIES[Math.floor(r() * DAILIES.length)]);
    for (const p of pop) if (p.arch !== 'casual' && p.level >= 3 && p.level < W.MAX_LEVEL) faucet(p, 'quests', REPEAT_AT(p.level));
    for (let h = 0; h < maxHours; h++) for (const p of pop) {
      const left = p.hours * (0.8 + r() * 0.4) - h;                        // a little more or less each day
      if (left <= 0) continue;
      const frac = Math.min(1, left);
      day.cohort[cohort(p)].hours += frac;
      playHour(p, frac);
    }
    // the starter stall: what a low-level casual's till took per shop day, against the base rent
    for (const p of pop) if (p.arch === 'casual' && !p.vendorOnly && p.lvl0 < 6 && p.shopDays > p.shopDays0) day.stall.push(p.tillDay / (p.shopDays - p.shopDays0));
    // unsold gear comes off the shelves; the going rate follows how much of the street's gear found a buyer
    const keep = [];
    for (const l of market) { if (l.sold) continue; if (d - l.day >= MODEL.listDays) vendor(l.seller, l.it); else keep.push(l); }
    market = keep;
    const through = day.listed ? day.soldListings / day.listed : 0;
    if (day.listed >= 20) priceIndex = Math.max(0.5, Math.min(6, priceIndex * (through > 0.6 ? 1.06 : through < 0.3 ? 0.96 : 1)));
    const gold = pop.map(p => p.gold).sort((a, b) => a - b), total = gold.reduce((s, x) => s + x, 0);
    const fIn = FAUCETS.reduce((s, k) => s + day.flows[k], 0), fOut = SINKS.reduce((s, k) => s + day.flows[k], 0);
    daysOut.push({ day: d, flows: day.flows, faucets: fIn, sinks: fOut, net: fIn - fOut, perCapita: total / N, median: gold[Math.floor(N / 2)], byArch: day.byArch, cohort: day.cohort,
      levels: { mean: pop.reduce((s, p) => s + p.level, 0) / N, capped: pop.filter(p => p.level >= W.MAX_LEVEL).length, min: Math.min(...pop.map(p => p.level)) },
      priceIndex, sellThrough: through, listed: day.listed, listedFair: day.listedFair, sales: day.sales, stolen: day.stolen, rentMissed: day.rentMissed,
      stall: day.stall.length ? { n: day.stall.length, q1: day.stall.sort((a, b) => a - b)[Math.floor(day.stall.length / 4)], median: day.stall[Math.floor(day.stall.length / 2)] } : null });
  }
  const totalGold = pop.reduce((s, p) => s + p.gold, 0);
  const sum = k => daysOut.reduce((s, x) => s + x.flows[k], 0);
  const faucets = Object.fromEntries(FAUCETS.map(k => [k, sum(k)])), sinks = Object.fromEntries(SINKS.map(k => [k, sum(k)])), transfers = Object.fromEntries(XFERS.map(k => [k, sum(k)]));
  const fIn = Object.values(faucets).reduce((a, b) => a + b, 0), fOut = Object.values(sinks).reduce((a, b) => a + b, 0);
  const tail = daysOut.slice(-2), capIn = tail.reduce((s, x) => s + x.cohort.capped.in, 0), capOut = tail.reduce((s, x) => s + x.cohort.capped.out, 0), capH = tail.reduce((s, x) => s + x.cohort.capped.hours, 0);
  const playerDays = N * days;
  return {
    cfg: { seed, days, players: N, ruleset, mature, npcCap },
    tail: { net: tail.reduce((s, x) => s + x.net, 0), listedFair: tail.reduce((s, x) => s + x.listedFair, 0) }, days: daysOut, faucets, sinks, transfers, totals: { faucets: fIn, sinks: fOut, net: fIn - fOut, startGold, endGold: totalGold, ledgerError: Math.round(totalGold - startGold - fIn + fOut) },
    perPlayerDay: { faucets: Object.fromEntries(FAUCETS.map(k => [k, faucets[k] / playerDays])), sinks: Object.fromEntries(SINKS.map(k => [k, sinks[k] / playerDays])), in: fIn / playerDays, out: fOut / playerDays },
    capped: { in: capIn, out: capOut, hours: capH, ratio: capIn ? capOut / capIn : 0, inPerHour: capH ? capIn / capH : 0, outPerHour: capH ? capOut / capH : 0, netPerHour: capH ? (capIn - capOut) / capH : 0 },
    byArch: Object.fromEntries(archList.map(([id]) => { const ps = pop.filter(p => p.arch === id); return [id, { players: ps.length, income: ps.reduce((s, p) => s + p.income, 0), spent: ps.reduce((s, p) => s + p.spent, 0), gold: ps.reduce((s, p) => s + p.gold, 0) / ps.length, level: ps.reduce((s, p) => s + p.level, 0) / ps.length }]; })),
    keepers: (() => { const a = pop.filter(p => p.keeper), b = pop.filter(p => !p.keeper && !p.vendorOnly), c = pop.filter(p => p.vendorOnly); const m = l => (l.length ? l.reduce((s, p) => s + p.income, 0) / l.length : 0); return { shopkeepers: m(a), others: m(b), vendorOnly: m(c) }; })(),
    priceIndex, pvp: pvp ? pvpFlow : null, legendaries: pop.reduce((s, p) => s + p.legendaries.length, 0), rentMissedEarly: daysOut.slice(0, 2).reduce((s, x) => s + x.rentMissed.casual, 0),
    stall: daysOut.map(x => x.stall).filter(Boolean),
    // a new stall's second shelf: hours of play until the purse first holds a shelf's price, by archetype (shop owners)
    shelf: Object.fromEntries(archList.map(([id]) => {
      const ps = pop.filter(p => p.arch === id && !p.vendorOnly), at = ps.map(p => p.shelfAt ?? Infinity).sort((a, b) => a - b);
      return [id, { n: ps.length, median: at[Math.floor(at.length / 2)], q3: at[Math.floor(at.length * 3 / 4)], max: at.at(-1), firstDay: ps.filter(p => p.shelfDay === 1).length / Math.max(1, ps.length),
        bought: ps.filter(p => p.boughtAt != null).length, boughtMedian: ps.map(p => p.boughtAt ?? Infinity).sort((a, b) => a - b)[Math.floor(ps.length / 2)] }];
    })),
  };
}

// What a crafter's skill is worth: a level-25 chest piece by quality, and the average piece at three skills.
export function craftedValue(seed = 7) {
  const r = rng(seed), rec = I.RECIPE['armorsmith:plate_chest:25'], req = rec.reqSkill;
  const matCost = rec.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0);
  const byQ = {};
  for (let k = 0; k < 6000; k++) { const out = I.craft(rec, { name: 'x', primary: 'armorsmith', primarySkill: 500 }, r, { forClass: 'bouncer' }); (byQ[out.quality] ||= []).push(fairOf(out.item)); }
  const rows = Object.keys(I.QUALITY).map(Number).sort((a, b) => a - b).map(q => ({ quality: q, rarity: I.QUALITY[q].rarity, fair: byQ[q] ? Math.round(byQ[q].reduce((a, b) => a + b, 0) / byQ[q].length) : null }));
  const skills = [req, 450, 500].map(skill => { const odds = I.qualityOdds(skill, req); const ev = rows.reduce((s, x) => s + (odds[x.quality] || 0) * (x.fair || 0), 0); return { skill, expected: Math.round(ev), masterwork: (odds[100] || 0) + (odds[101] || 0) }; });
  return { recipe: rec.id, matCost, rows, skills, dropped: { rare: RARE_CHEST_25, epic: I.fairPrice(I.makeItem(rng(2), { base: 'plate_chest', level: 25, rarity: 'epic', profile: 'bouncer' })) } };
}

// ---------------------------------------------------------------------------------------------------------
// Property (docs/MASSIVE-WORLD.md section 5, economy.js PROPERTY): property money runs on the REAL day (rent, tax,
// NPC rent once every 24 h at dayMult shop days' worth), shop sales on the shop day. Measured against two players
// the lead named: a casual who plays 1 hour a day and a regular who plays 4, each with a market stall whose till
// takes what the fresh week's low-level stalls take (lower quartile) while they play; and the level-25 gold kept
// an hour (mature week) for what buildings cost to buy.
export const PROP_CHECK = { npcPaybackMin: 45, ownerPaybackMax: 45, stallCover: 2, smallDaysMax: 2, grandDaysMax: 21, hours: { casual: 1, regular: 4 } };
export function propertyModel(fresh, mature) {
  const netHour = Math.max(1, mature.capped.netPerHour), tillShopDay = fresh.stall[0]?.q1 || 0;
  const tiers = Object.entries(PROPERTY.tiers).map(([tier, { price, rentDay }]) => {
    const rent = cityRentPerDay(rentDay), tax = propertyTax(price), npc = npcRentOf(rentDay) - tax, save = rent - tax;
    return { tier, price, rent, tax, npcNet: npc, ownerSave: save, playerLetNet: rent - tax,
      npcPaybackDays: npc > 0 ? price / npc : Infinity, ownerPaybackDays: save > 0 ? price / save : Infinity,
      playDays: Object.fromEntries(Object.entries(PROP_CHECK.hours).map(([k, h]) => [k, price / (netHour * h)])) };
  });
  // a stall tenant over four weeks of real days: the till's take while they play, the rent once a day (the first
  // week free: Auntie Brindle); evicted after three days they cannot pay
  const stallRent = cityRentPerDay(PROPERTY.tiers.stall.rentDay);
  const tenants = Object.fromEntries(Object.entries(PROP_CHECK.hours).map(([k, h]) => {
    const take = tillShopDay * SHOP_DAYS_PER_HOUR * h;
    let purse = 60, unpaid = 0, evicted = false;
    for (let d = 0; d < 28 && !evicted; d++) {
      purse += take;
      if (d < PROPERTY.starterDays) continue;
      if (purse >= stallRent) { purse -= stallRent; unpaid = 0; } else if (++unpaid >= PROPERTY.evictDays) evicted = true;
    }
    return [k, { hours: h, takePerDay: take, rentPerDay: stallRent, cover: take / stallRent, evicted, purse }];
  }));
  return { tiers, netHour, tillShopDay, tenants };
}
// The floors (city.js floorFor, 2026-12-20: by price, from 10 x 9 for the cheapest stall to 48 x 34 for the dearest
// grand house): the cheapest and the dearest floor of every tier, each furnished to its fullest (shop.js furnish, at
// most MAX_FIXTURES), every shelf restocked forever with the dearest good customers can afford (mimic teeth) at its
// fair price, the fast cashier at the till, two hours of the real shop. That is the most the town will hand one store
// (economy.js townSpend), the ceiling of any hoard of loot. Check 3f: the dearest grand house's ceiling is at most
// FLOOR_CHECK.maxOfPlay times what an hour of level-25 play creates, and no bigger floor takes less than a smaller
// one. What furnishing it costs (data.js FIXTURES; the starter shelf and till are free) is checks 4b and 4c.
export const FLOOR_CHECK = { maxOfPlay: 1.5, good: 'mimic_teeth', secs: 7200, dt: 0.25 };   // two hours: one is noisy at the 3% level
export const tierFloors = () => {
  const all = CITY_IDS.flatMap(id => buildCity(id).plots);
  return TIER_ORDER.flatMap(tier => {
    const ps = all.filter(p => p.tier === tier).sort((a, b) => a.price - b.price);
    return [{ tier, end: 'cheapest', price: ps[0].price, grid: ps[0].grid }, { tier, end: 'dearest', price: ps.at(-1).price, grid: ps.at(-1).grid }];
  });
};
export function floorModel() {
  return tierFloors().map(({ tier, end, price, grid }) => {
    const s = Shop.newShop(31, 'calib', grid);
    Shop.furnish(s, Shop.MAX_FIXTURES);
    const furnishCost = s.fixtures.reduce((n, f) => n + D.FIXTURES[f.type].cost, 0) - D.FIXTURES.fix_shelf.cost - D.FIXTURES.fix_checkout.cost;
    Shop.hireCashier(s, 'dolores', 1e9);
    Shop.setOpen(s, true);
    let take = 0, sales = 0;
    for (let t = 0; t < FLOOR_CHECK.secs; t += FLOOR_CHECK.dt) {
      for (const f of s.fixtures) for (const sl of f.slots) if (!sl.item) { sl.item = D.makeGood(FLOOR_CHECK.good, 1); sl.price = D.fairPriceOf(sl.item); }
      Shop.stepShop(s, FLOOR_CHECK.dt, { onSale: x => { take += x.price - x.fee - x.wage; sales++; } });
    }
    const hour = 3600 / FLOOR_CHECK.secs;
    return { tier, end, price, grid, fixtures: s.fixtures.length, furnishCost, crowd: Shop.maxCustomers(s), spendPerShopDay: townSpendPerDay(s), takePerHour: take * hour, salesPerHour: sales * hour };
  });
}
// Fixtures as a sink (data.js FIXTURES): a new stall's second shelf in its first session (4a), and furnishing a whole
// floor costs real time at the cap without being a wall (4b: a dearest grand house between minHours and maxHours of
// a level-25 player's kept gold; 4c: every floor's furnishing pays itself back at its ceiling within paybackHours).
export const FIX_CHECK = { firstSessionShare: 0.75, grandMinHours: 2, grandMaxHours: 24, paybackHours: 3 };
export function fixtureChecks(fresh, mature, fm) {
  const c = fresh.shelf.casual, keep = Math.max(1, mature.capped.netPerHour), grand = fm.filter(f => f.tier === 'grand').at(-1);
  return [
    { id: '4a a new stall\'s second shelf', ok: c.firstDay >= FIX_CHECK.firstSessionShare && c.median <= 1, text: `fresh server: a casual stall keeper's purse first holds a shelf's ${D.FIXTURES.fix_shelf.cost} gold after ${c.median.toFixed(2)} h of play (median; ${c.q3.toFixed(2)} h for three in four), ${(c.firstDay * 100).toFixed(0)}% of them in their first day's session (need ${FIX_CHECK.firstSessionShare * 100}%)` },
    { id: '4b furnishing is a goal at the cap', ok: grand.furnishCost >= keep * FIX_CHECK.grandMinHours && grand.furnishCost <= keep * FIX_CHECK.grandMaxHours, text: `furnishing the dearest grand house (${grand.fixtures} fixtures) costs ${g(grand.furnishCost)}: ${(grand.furnishCost / keep).toFixed(1)} h of a level-25 player's kept gold (+${g(keep)} an hour; ${FIX_CHECK.grandMinHours}-${FIX_CHECK.grandMaxHours} h); ${fm.map(f => `${f.tier} ${f.grid.join('x')} ${g(f.furnishCost)}`).join(', ')}` },
    { id: '4c fixtures pay for themselves', ok: fm.every(f => f.furnishCost <= f.takePerHour * FIX_CHECK.paybackHours), text: `a fully furnished floor's fixtures are paid back by its ceiling take in ${fm.map(f => `${f.tier} ${(f.furnishCost / Math.max(1, f.takePerHour)).toFixed(1)} h`).join(', ')} (at most ${FIX_CHECK.paybackHours} h)` },
  ];
}
export function floorChecks(fm, mature) {
  const play = mature.capped.inPerHour, grand = fm.filter(f => f.tier === 'grand').at(-1);
  const bySize = [...fm].sort((a, b) => a.grid[0] * a.grid[1] - b.grid[0] * b.grid[1]);
  const rising = bySize.every((f, i) => !i || f.takePerHour >= bySize[i - 1].takePerHour * 0.97);   // within the noise of two simulated hours
  return [{ id: '3f a grand house is not a gold printer', ok: grand.takePerHour <= play * FLOOR_CHECK.maxOfPlay && rising,
    text: `a floor full of fixtures and endless stock takes at most ${fm.map(f => `${f.tier} ${f.grid.join('x')} ${g(f.takePerHour)}`).join(', ')} an hour (${fm.map(f => f.fixtures).join('/')} fixtures); the dearest grand house is ${(grand.takePerHour / play).toFixed(2)}x an hour of level-25 play (${g(play)}; at most ${FLOOR_CHECK.maxOfPlay}x)${rising ? ', and no bigger floor takes less' : ', BUT a bigger floor takes less'}` }];
}
function printFloors(fm) {
  console.log('\nfloors (full of fixtures, endless stock at fair, the fast cashier; two hours of the real shop, per hour):');
  console.log('tier     end        price    grid    fixtures  to furnish  crowd  town spend/shop day  sales/h  take/h');
  for (const f of fm) console.log(`${f.tier.padEnd(7)}  ${f.end.padEnd(8)} ${pad(g(f.price), 8)}  ${pad(f.grid.join('x'), 6)}  ${pad(f.fixtures, 8)}  ${pad(g(f.furnishCost), 10)}  ${pad(f.crowd, 5)}  ${pad(g(f.spendPerShopDay), 19)}  ${pad(g(f.salesPerHour), 7)}  ${pad(g(f.takePerHour), 6)}`);
}
// Trade Orders (items.js TRADE; Tim: "level and profit from crafting"): at every recipe level an hour of orders
// pays a real but smaller wage than an hour of killing at that level (5a; from level 7: below that an order's
// smallest profit, 1 gold, already beats the copper a level-1 monster drops), and levels you about as fast (5b; to 24).
export const TRADE_CHECK = { goldMin: 0.15, goldMax: 0.7, xpMin: 0.5, xpMax: 1.0 };
export function tradeChecks() {
  const per = 3600 / I.TRADE.secs;
  const rows = I.RECIPE_LEVELS.map(L => {
    const rec = I.RECIPES.find(r => r.trade && r.level === L);
    return { L, gold: per * I.tradeProfit(rec) / (KPH * (1 + L * 0.8)), xp: per * W.xpForWork('craft', L, L) / (KPH * W.xpForKill(L, L)) };
  });
  const show = k => rows.filter(r => k !== 'xp' || r.L < W.MAX_LEVEL).map(r => `L${r.L} ${r[k].toFixed(2)}`).join(', ');
  return [
    { id: '5a Trade Orders pay, less than fighting', ok: rows.filter(r => r.L >= 7).every(r => r.gold >= TRADE_CHECK.goldMin && r.gold <= TRADE_CHECK.goldMax), text: `an hour of Trade Orders (${per} orders) earns this share of an hour of same-level kills' coin: ${show('gold')} (${TRADE_CHECK.goldMin}-${TRADE_CHECK.goldMax})` },
    { id: '5b crafting levels you', ok: rows.filter(r => r.L < W.MAX_LEVEL).every(r => r.xp >= TRADE_CHECK.xpMin && r.xp <= TRADE_CHECK.xpMax), text: `an hour of Trade Orders gives this share of an hour of same-level kills' XP: ${show('xp')} (${TRADE_CHECK.xpMin}-${TRADE_CHECK.xpMax})` },
  ];
}
// Fishing and Cooking (items.js FISHING, DISHES): an hour by the water, at each tier's own level, by someone with 60
// skill over what the water asks (the best odds there are), who recasts at once and cooks the whole catch on the spot,
// buying the herbs, oil, flour and salt at fair price. Three yardsticks, each against an hour of same-level kills:
// XP (5c; since gathering pays four times over, world.js GATHER_XP_MULT, the shore is the quicker way up); gold when everything goes to a vendor, which nothing limits (5d; also against Trade Orders); and the fair
// value of the goods, what a shop could ask, which the till limits like any other stock (5e; from tier 2: at tier 1
// everything is worth a few gold and a dish's flat +1 is a third of its price).
export const FISH_MODEL = { handSecs: 2.5, cookSecs: 2 };       // seeing the bite, reeling in and casting again; clicking a dish and moving on
export const FISH_CHECK = { xpMin: 2, xpMax: 3.5, pawnMin: 0.15, pawnMax: 0.7, tradeMin: 0.5, tradeMax: 4, valueMax: 1.0 };
export function fishingHour(tier, { skill = I.gatherSkill(tier) + 60, water = 'river', cook = true, handSecs = FISH_MODEL.handSecs, castSecs = (I.FISHING.waitMin + I.FISHING.waitMax) / 2 + handSecs } = {}) {
  const L = W.TIER_LEVEL(tier), odds = I.fishOdds(tier, water, skill), sum = Object.values(odds).reduce((a, b) => a + b, 0);
  const have = Object.fromEntries(Object.entries(odds).map(([c, w]) => [I.fishOf(tier, c), w / sum]));     // per cast
  const pawn = fair => fair * I.VENDOR_RATE;                    // sold by the stack
  let value = 0, sold = 0, cooked = 0;
  if (cook) {
    // the dearest dishes first, as many as the scarcest fish allows; a fish of the other water counts as this one's
    const swap = id => (have[id] != null ? id : I.fishOf(tier, water));
    const ds = Object.values(I.DISHES).filter(d => d.tier === tier && I.RECIPE[`cooking:${d.id.slice(5)}:${d.level}`].mats.some(m => I.isFish(m.id))).sort((a, b) => b.fair - a.fair);
    for (const d of ds) {
      const mats = I.RECIPE[`cooking:${d.id.slice(5)}:${d.level}`].mats, need = {};
      let bought = 0;
      for (const m of mats) if (I.isFish(m.id)) need[swap(m.id)] = (need[swap(m.id)] || 0) + m.qty; else bought += I.MATERIALS[m.id].fair * m.qty;
      const n = Math.min(...Object.entries(need).map(([id, q]) => have[id] / q));
      for (const [id, q] of Object.entries(need)) have[id] -= n * q;
      cooked += n; value += n * (d.fair - bought); sold += n * Math.max(pawn(d.fair) - bought, Object.entries(need).reduce((v, [id, q]) => v + pawn(I.MATERIALS[id].fair) * q, 0));   // a vendor's customer sells the fish raw when that pays more
    }
  }
  for (const [id, n] of Object.entries(have)) { value += n * I.MATERIALS[id].fair; sold += n * pawn(I.MATERIALS[id].fair); }
  const casts = 3600 / (castSecs + cooked * FISH_MODEL.cookSecs);
  return { tier, L, casts, dishes: casts * cooked, value: casts * value, pawned: casts * sold, xp: casts * (W.xpForWork('fish', L, L) + cooked * W.xpForWork('cook', L, L)) };
}
export function fightingHour(L, kills = 6000) {                 // kill coins, goods, materials and gear, as playHour makes them
  const r = rng(L), goods = GOODS_AT[L], n = { coins: 0, value: 0, pawned: 0 };
  for (let k = 0; k < kills; k++) {
    const x = r(), rank = L >= 5 && x < MODEL.ranks.boss ? 'boss' : x < MODEL.ranks.boss + MODEL.ranks.champion ? 'champion' : 'normal';
    n.coins += (1 + L * 0.8) * (rank === 'boss' ? 8 : rank === 'champion' ? 3 : 1);
    const gl = goods[Math.floor(r() * goods.length)] || [], out = I.rollLoot({ monsterLevel: L, monsterRank: rank, ruleset: 'pve', rng: r });
    let v = [...out.gear, ...out.mats].reduce((t, it) => t + I.fairPrice(it), 0);
    if (gl.length && r() < (rank === 'boss' ? 1 : 0.55)) v += D.GOODS[gl[Math.floor(r() * gl.length)]].fair * (1 + (r() < 0.35 ? 1 : 0) + (rank === 'boss' ? 2 : 0));
    n.value += v; n.pawned += v * I.VENDOR_RATE;
  }
  const h = KPH / kills;
  return { coins: n.coins * h, value: (n.coins + n.value) * h, pawned: (n.coins + n.pawned) * h, xp: KPH * W.xpForKill(L, L) };
}
export function fishingChecks() {
  const rows = [1, 2, 3, 4, 5].map(t => {
    const both = fishingHour(t), raw = fishingHour(t, { cook: false }), cheat = fishingHour(t, { castSecs: I.FISHING.castSecs, cook: false }), kill = fightingHour(both.L);
    const rec = I.RECIPES.filter(r => r.trade && r.profession === 'weaponsmith' && r.level <= both.L).at(-1), orders = 3600 / I.TRADE.secs;
    return { t, L: both.L, both, raw, cheat, kill, tradeGold: orders * I.tradeProfit(rec), tradeXp: orders * W.xpForWork('craft', both.L, both.L), pawned: Math.max(both.pawned, raw.pawned), value: Math.max(both.value, raw.value) };
  });
  const C = FISH_CHECK, show = f => rows.map(r => `L${r.L} ${f(r)}`).join(', '), x = n => n.toFixed(2);
  return [
    { id: '5c fishing and cooking level you, faster than fighting', ok: rows.every(r => r.both.xp / r.kill.xp >= C.xpMin && r.both.xp / r.kill.xp <= C.xpMax),
      text: `an hour of fishing and cooking the catch (${Math.round(rows[0].both.casts)} casts, ${Math.round(rows[0].both.dishes)} dishes) gives this share of an hour of same-level kills' XP: ${show(r => x(r.both.xp / r.kill.xp))} (${C.xpMin}-${C.xpMax}); fishing alone ${show(r => x(r.raw.xp / r.kill.xp))}; Trade Orders ${show(r => x(r.tradeXp / r.kill.xp))}` },
    { id: '5d ... and pay less gold from vendors', ok: rows.every(r => r.pawned / r.kill.pawned >= C.pawnMin && r.pawned / r.kill.pawned <= C.pawnMax && r.pawned / r.tradeGold >= C.tradeMin && r.pawned / r.tradeGold <= C.tradeMax),
      text: `everything sold to a vendor: ${show(r => `${g(r.pawned)} gold against ${g(r.kill.pawned)} from kills (${x(r.pawned / r.kill.pawned)}) and ${g(r.tradeGold)} from Trade Orders`)} (${C.pawnMin}-${C.pawnMax} of kills, ${C.tradeMin}-${C.tradeMax}x Trade Orders)` },
    { id: '5e ... and in what a shop could ask for the goods', ok: rows.filter(r => r.t > 1).every(r => r.value / r.kill.value <= C.valueMax),
      text: `fair value made: ${show(r => `${g(r.value)} against ${g(r.kill.value)} (${x(r.value / r.kill.value)})`)} (from tier 2 at most ${C.valueMax}); raw fish alone ${show(r => x(r.raw.value / r.kill.value))}; a script calling catch_fish every ${I.FISHING.castSecs} s: ${show(r => x(r.cheat.value / r.kill.value))}` },
  ];
}
export function propertyChecks(pm) {
  const T = Object.fromEntries(pm.tiers.map(t => [t.tier, t]));
  const ten = Object.entries(pm.tenants);
  return [
    { id: '3a NPC letting is not a printing press', ok: pm.tiers.every(t => t.npcPaybackDays >= PROP_CHECK.npcPaybackMin), text: `letting to an NPC merchant pays a building back in ${pm.tiers.map(t => `${t.tier} ${isFinite(t.npcPaybackDays) ? Math.round(t.npcPaybackDays) : 'never'}`).join(', ')} real days (at least ${PROP_CHECK.npcPaybackMin})` },
    { id: '3b buying your store pays', ok: pm.tiers.every(t => t.ownerPaybackDays <= PROP_CHECK.ownerPaybackMax), text: `an owner-occupier's saving (rent less tax) pays the price back in ${pm.tiers.map(t => `${t.tier} ${Math.round(t.ownerPaybackDays)}`).join(', ')} real days (at most ${PROP_CHECK.ownerPaybackMax})` },
    { id: '3c a goal, not a wall', ok: T.small.playDays.regular <= PROP_CHECK.smallDaysMax && T.grand.playDays.regular <= PROP_CHECK.grandDaysMax, text: `a level-25 regular (${PROP_CHECK.hours.regular} h a day, +${Math.round(pm.netHour)} gold an hour kept) buys a small shop in ${T.small.playDays.regular.toFixed(1)} days (at most ${PROP_CHECK.smallDaysMax}) and a grand house in ${T.grand.playDays.regular.toFixed(1)} (at most ${PROP_CHECK.grandDaysMax})` },
    { id: '3d stall tenants are not evicted by normal play', ok: ten.every(([, t]) => !t.evicted && t.cover >= PROP_CHECK.stallCover), text: ten.map(([k, t]) => `${k} (${t.hours} h a day): the stall till takes ${Math.round(t.takePerDay)} a day against ${t.rentPerDay} rent (${t.cover.toFixed(1)}x, need ${PROP_CHECK.stallCover}x), ${t.evicted ? 'EVICTED' : 'never evicted'} in 4 weeks`).join('; ') },
    { id: '3e owners letting to players profit', ok: pm.tiers.every(t => t.playerLetNet > 0), text: `let at the city's rent, a building earns its owner ${pm.tiers.map(t => `${t.tier} +${t.playerLetNet}`).join(', ')} a real day after tax` },
  ];
}
function printProperty(pm) {
  console.log(`\nproperty (real days: rent and tax ${PROPERTY.dayMult}x a shop day's, tax ${PROPERTY.tax * PROPERTY.dayMult * 100}% of the price a day, NPC tenants ${PROPERTY.npcRent * 100}% of the rent, sell back ${PROPERTY.sellBack * 100}%):`);
  console.log('tier      price   rent/day  tax/day  NPC net  NPC payback  owner saves  owner payback  let to players  days to buy: casual 1h / regular 4h');
  for (const t of pm.tiers) console.log(`${t.tier.padEnd(7)} ${pad(g(t.price), 8)}  ${pad(t.rent, 8)}  ${pad(t.tax, 7)}  ${pad(t.npcNet, 7)}  ${pad(isFinite(t.npcPaybackDays) ? Math.round(t.npcPaybackDays) + ' d' : 'never', 11)}  ${pad(t.ownerSave, 11)}  ${pad(Math.round(t.ownerPaybackDays) + ' d', 13)}  ${pad('+' + t.playerLetNet, 14)}  ${Object.values(t.playDays).map(d => d.toFixed(1)).join(' / ')}`);
  for (const [k, t] of Object.entries(pm.tenants)) console.log(`stall tenant, ${k} (${t.hours} h a day): till ${g(t.takePerDay)} a day, rent ${t.rentPerDay}, after 4 weeks ${t.evicted ? 'evicted' : `still there with ${g(t.purse)} gold`}`);
}

// ---------------------------------------------------------------------------------------------------------
// The checks.
// ---------------------------------------------------------------------------------------------------------
export function runChecks(fresh, mature) {
  const out = [];
  const c = mature.capped;
  const mg = x => x.tail.net / Math.max(1, x.tail.listedFair);
  out.push({ id: '1a gold does not outrun gear', ok: mg(fresh) <= 1 && mg(mature) <= 1, text: `last two days: net gold created is ${(mg(fresh) * 100).toFixed(0)}% of the fair value of the gear put up for sale (fresh week) and ${(mg(mature) * 100).toFixed(0)}% (mature week); at most 100%` });
  out.push({ id: '1b player gear prices', ok: fresh.priceIndex <= CHECK.priceIndexMax && mature.priceIndex <= CHECK.priceIndexMax, text: `player-to-player gear prices end at ${fresh.priceIndex.toFixed(2)}x fair (fresh week) and ${mature.priceIndex.toFixed(2)}x (mature week); at most ${CHECK.priceIndexMax}x` });
  out.push({ id: '1c sinks at the cap', ok: c.ratio >= CHECK.sinkRatio && c.ratio <= CHECK.sinkRatioMax, text: `mature server, level-25 players: sinks take back ${(c.ratio * 100).toFixed(0)}% of the gold their play creates (need ${CHECK.sinkRatio * 100}-${CHECK.sinkRatioMax * 100}%); +${Math.round(c.netPerHour)} gold an hour is left in the purse` });
  const stall = fresh.stall[0], rent = rentPerDay({ fixtures: { length: 2 } });
  out.push({ id: '2 starter stall', ok: !!stall && stall.q1 >= rent * CHECK.stallCover && fresh.rentMissedEarly === 0, text: `fresh server, casual players under level 6: the till takes ${stall ? Math.round(stall.q1) : '?'} gold a shop day (lower quartile) against ${rent} rent (need ${CHECK.stallCover}x), ${fresh.rentMissedEarly} rent days missed in the first two days` });
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Report.
// ---------------------------------------------------------------------------------------------------------
const g = n => Math.round(n).toLocaleString('en-US');
const pad = (s, n) => String(s).padStart(n);
function print(res, title) {
  const { cfg } = res, pd = res.perPlayerDay;
  console.log(`\n=== ${title}: ${cfg.players} players, ${cfg.days} days, ${cfg.ruleset.toUpperCase()} server, seed ${cfg.seed}${cfg.mature ? ', mature start' : ', fresh start'} ===`);
  console.log('day  mean lvl  at 25   faucets      sinks        net   gold/head   growth  p2p price  shop sales');
  let prev = res.totals.startGold / cfg.players;
  for (const d of res.days) {
    console.log(`${pad(d.day, 3)}  ${pad(d.levels.mean.toFixed(1), 8)}  ${pad(d.levels.capped, 5)}  ${pad(g(d.faucets), 9)}  ${pad(g(d.sinks), 9)}  ${pad(g(d.net), 9)}  ${pad(g(d.perCapita), 10)}  ${pad(prev > 0 ? '+' + ((d.perCapita / prev - 1) * 100).toFixed(0) + '%' : '-', 7)}  ${pad(d.priceIndex.toFixed(2) + 'x', 9)}  ${pad(g(d.sales), 10)}`);
    prev = d.perCapita;
  }
  const line = (label, obj, tot) => { console.log(label); for (const [k, v] of Object.entries(obj).sort((a, b) => b[1] - a[1])) if (v > 0) console.log(`  ${k.padEnd(16)} ${pad(g(v), 11)}  ${pad((v / tot * 100).toFixed(1) + '%', 6)}  ${pad(g(v / (cfg.players * cfg.days)), 7)} per player-day`); };
  line(`gold created: ${g(res.totals.faucets)} (${g(pd.in)} per player-day)`, res.faucets, res.totals.faucets);
  line(`gold destroyed: ${g(res.totals.sinks)} (${g(pd.out)} per player-day, ${(res.totals.sinks / res.totals.faucets * 100).toFixed(0)}% of what was created)`, res.sinks, res.totals.sinks);
  console.log(`moved between players (not created): ${Object.entries(res.transfers).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${g(v)}`).join(', ') || 'nothing'}`);
  const c = res.capped;
  console.log(`level-25 players, last two days: ${g(c.inPerHour)} gold in and ${g(c.outPerHour)} out per hour played (sinks ${(c.ratio * 100).toFixed(0)}% of faucets, net +${g(c.netPerHour)} an hour = ${(c.netPerHour / RARE_CHEST_25).toFixed(2)} rare chest pieces)`);
  console.log(`by play time: ${Object.entries(res.byArch).map(([k, a]) => `${k} (${a.players}, level ${a.level.toFixed(0)}) ${(a.income / res.totals.faucets * 100).toFixed(0)}% of income, ${g(a.gold)} gold a head`).join('; ')}`);
  console.log(`income a head: shopkeepers ${g(res.keepers.shopkeepers)}, other shop owners ${g(res.keepers.others)}, pawnbroker only ${g(res.keepers.vendorOnly)}`);
  const last = res.days.at(-1), medL = Math.round(last.levels.mean);
  const chest = I.fairPrice(I.makeItem(rng(3), { base: 'plate_chest', level: medL, rarity: 'rare', profile: 'bouncer' }));
  console.log(`price index: a rare level-${medL} chest piece is ${g(chest)} at fair, ${g(chest * res.priceIndex)} in a player's shop (${res.priceIndex.toFixed(2)}x); gold a head buys ${(last.perCapita / (chest * res.priceIndex)).toFixed(1)} of them (day 1: ${(res.days[0].perCapita / Math.max(1, I.fairPrice(I.makeItem(rng(3), { base: 'plate_chest', level: Math.round(res.days[0].levels.mean), rarity: 'rare', profile: 'bouncer' })) * res.days[0].priceIndex)).toFixed(1)}). Goods sell to NPC customers at fair price whatever the purse (their budget is fixed).`);
  console.log(`gold against gear, last two days: net gold created ${g(res.tail.net)}, gear put up for sale worth ${g(res.tail.listedFair)} at fair (${(res.tail.net / Math.max(1, res.tail.listedFair) * 100).toFixed(0)}%); ${(res.days.at(-1).sellThrough * 100).toFixed(0)}% of the day's listings found a buyer`);
  if (res.shelf) console.log(`a second shelf (${D.FIXTURES.fix_shelf.cost} gold): hours of play until the purse first holds it, shop owners: ${Object.entries(res.shelf).map(([k, x]) => `${k} median ${x.median.toFixed(2)} h, three in four by ${x.q3.toFixed(2)} h, ${(x.firstDay * 100).toFixed(0)}% on day 1, ${x.bought}/${x.n} bought one (median ${isFinite(x.boughtMedian) ? x.boughtMedian.toFixed(1) + ' h' : 'never'})`).join('; ')}`);
  if (res.stall[0]) console.log(`starter stalls (casual, under level 6), day 1: till takes ${g(res.stall[0].q1)} (lower quartile) to ${g(res.stall[0].median)} (median) gold a shop day after the fee and the cashier; rent is ${rentPerDay({ fixtures: { length: 2 } })}`);
  if (res.pvp) { const p = res.pvp; console.log(`PvP loot: ${p.kills} player kills, ${p.stacks} stacks dropped worth ${g(p.fairLost)} at fair: ${g(p.fairTaken)} carried home by the killers, ${g(p.fairDestroyed)} left to rot. ${Object.entries(p.byArch).map(([k, a]) => `${k} won ${g(a.won)} lost ${g(a.lost)}`).join('; ')}`); }
  if (res.totals.ledgerError) console.log(`LEDGER ERROR: ${res.totals.ledgerError} gold unaccounted for`);
}
function printCrafted(cv) {
  console.log(`\ncrafted quality (${cv.recipe}, materials ${cv.matCost} gold at fair; a dropped rare is ${g(cv.dropped.rare)}, a dropped epic ${g(cv.dropped.epic)}):`);
  console.log('  ' + cv.rows.map(x => `q${x.quality} ${x.rarity} ${x.fair == null ? '-' : g(x.fair)}`).join('   '));
  console.log('  ' + cv.skills.map(x => `skill ${x.skill}: average piece ${g(x.expected)} gold (${(x.masterwork * 100).toFixed(1)}% masterwork)`).join('; '));
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const t0 = Date.now();
  const report = { econ: ECON, model: MODEL, check: CHECK, calibration: CALIB };
  let code = 0;
  if (CFG.check) {
    report.fresh = simulate({ ...CFG, mature: false }); report.mature = simulate({ ...CFG, mature: true });
    report.checks = runChecks(report.fresh, report.mature);
    report.property = propertyModel(report.fresh, report.mature);
    report.checks.push(...propertyChecks(report.property));
    report.floors = floorModel();
    report.checks.push(...floorChecks(report.floors, report.mature));
    report.checks.push(...fixtureChecks(report.fresh, report.mature, report.floors));
    report.checks.push(...tradeChecks());
    report.checks.push(...fishingChecks());
    if (!CFG.quiet) { printProperty(report.property); printFloors(report.floors); }
    if (!CFG.quiet) { print(report.fresh, 'fresh week'); print(report.mature, 'mature week'); }
    console.log(`\nchecks (${CFG.ruleset}, seed ${CFG.seed}):`);
    for (const c of report.checks) console.log(`  ${c.ok ? 'ok  ' : 'FAIL'} ${c.id}: ${c.text}`);
    if (report.checks.some(c => !c.ok) || report.fresh.totals.ledgerError || report.mature.totals.ledgerError) code = 1;
  } else {
    report.run = simulate(CFG);
    if (!CFG.quiet) print(report.run, (CFG.mature ? 'mature week' : 'week') + (CFG.npcCap ? ' (what-if: NPC spending cap)' : ''));
  }
  if (!CFG.quiet) {
    report.crafted = craftedValue(CFG.seed); printCrafted(report.crafted);
    console.log(`\nshop pacing measured on the real shop (per hour, everything priced to sell): ${Object.entries(CALIB).map(([k, rows]) => `${k}: ${rows.map(x => `${x.shelves} shelves ${Math.round(x.looks)} looks / ${Math.round(x.sales)} sales`).join(', ')}`).join('; ')}`);
    console.log(`economy.js: market fee ${ECON.marketFee * 100}%, rent ${ECON.rent.base} + ${ECON.rent.perFixture} a fixture a shop day (${ECON.daySecs} s), day wages ${JSON.stringify(ECON.wages)}, repairs ${ECON.repair.rate * 100}% of gear value per full wear (${ECON.repair.perKill} a kill, ${ECON.repair.perDeath} a death)`);
    console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  if (CFG.json) { const text = JSON.stringify(report, null, 1); if (CFG.json === true) console.log(text); else fs.writeFileSync(String(CFG.json), text); }
  process.exit(code);
}
