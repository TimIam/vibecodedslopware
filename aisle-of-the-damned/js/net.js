// Aisle of the Damned: the network client. docs/BACKEND.md is the manual.
//
//   const net = await createNet();          // online when configured, otherwise offline (localStorage)
//   await net.signIn();
//   const { server, characters } = await net.joinServer('pvp');
//   const save = await net.createCharacter(server.id, 'Alice', 'hearthfolk', 'bouncer');
//   const ch = net.openServerChannel(server.id, { c: save.character.id, n: 'Alice', cls: 'bouncer' });
//   ch.on('pos', m => ...); ch.sendPos({ x, y, z, f, a });
//
// Online: RPCs are plain fetch calls to PostgREST (`/rest/v1/rpc/<fn>` with Content-Profile and
// Accept-Profile `aotd`) with the signed-in user's token; auth and Realtime use the official
// supabase-js from a CDN. Every rule about money and items is enforced by the database.
//
// Offline (no config, or `?offline`): the same API runs against a little world in localStorage using
// js/items.js itself (the source of truth the SQL is ported from). Two tabs see each other through
// BroadcastChannel; a few bot neighbours keep stocked shops on the street.
//
// Config, first found wins: createNet({ url, key }), window.AOTD_SUPABASE = { url, key },
// <meta name="aotd-supabase-url"> + <meta name="aotd-supabase-key">.
//
// The bottom of the file also exports init / joinServer / loadCharacter / listShops / buyFromShop /
// sendPosition / onPositions for js/online.js, which imports this module and stays offline unless
// they answer.
import * as I from './items.js';
import { GOODS, FIXTURES } from './data.js';
import * as WX from './world.js';
import { LEGENDARIES } from './story.js';
import { ECON, PROPERTY } from './economy.js';
import * as Prop from './property.js';
import { buildCity, plotById, CITY_IDS } from './city.js';
import { MAX_FIXTURES, starterLayout, layoutShift, farmStock } from './shop.js';
import { STAT, weaponName, isWorn } from './opening.js';
import { CART_SLOTS, CART_CLASSES } from './cart.js';
import { CORPSE } from './corpse.js';
import { HOME, studioId, isStudio, atHome } from './home.js';
import * as Farm from './farming.js';
import { agentTerms, agentAnswer, dayOf } from './agent-trade.js';
import { COMMISSION, PROFS as COMMISSION_PROFS, orderOf, dayOfOrders, fits as orderFits, worthOf, payFor, tipFor, orderXp } from './commission.js';

const LIBS = ['https://esm.sh/@supabase/supabase-js@2.45.4?bundle', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm'];

// ---------------------------------------------------------------------------------------------------
// Backend rules that are not item rules (items.js owns those). Mirrored by the SQL; backend-check
// compares them.
// ---------------------------------------------------------------------------------------------------
export const RULES = Object.freeze({
  capacity: 128, staleSecs: 120,
  bagSlots: 50, protectedCount: 6, bankSlots: 80,
  homeBankSlots: HOME.bankSlots, homeFixtures: HOME.maxFixtures,   // the studio flat (js/home.js): its bank chest's own slots, its fixture cap
  bagSlotsHoldingOn: 52,                                    // the Bag of Holding On (unlock leg_bag_holding_on)
  goodsSlotBounty: ECON.bounty,                             // the insurer's share of what its goods slot kept, paid to the killer
  registerTipPct: ECON.registerTip.pct, registerTipCapPerDay: ECON.registerTip.capPerDay,   // the Register of First Sale
  maxLevel: I.MAX_LEVEL, groupSize: 6, craftSkillMax: I.MAX_CRAFT_SKILL, gatherSkillMax: I.MAX_GATHER_SKILL,
  killerOnlySecs: 0, corpseSecs: CORPSE.pvpSecs, deathCorpseSecs: CORPSE.pveSecs,   // corpse runs (20261221170000_aotd_corpse_run.sql): open at once, 30 min
  deathReportSecs: CORPSE.reportSecs, deathDriftM: CORPSE.pvpDriftM, revictimSecs: 30, killerCooldownSecs: 3, killRange: 60,
  npcSaleSecs: 45, npcBacklogSecs: 12 * 3600, npcMaxMult: 2, vendorRate: I.VENDOR_RATE,
  pvpDropBonus: Math.round((I.PVP.dropMult - 1) * 1000) / 1000, lootWindowSecs: 600, maxDropsPerClaim: 12,
  maxPerDrop: 20, gatherSlack: 15,                         // claim_loot (20261226050000_aotd_keep_drops.sql)
  maxCharsPerServer: 4, maxStaff: 8, maxFixtures: MAX_FIXTURES, goldCap: 1e12,   // fixtures: shop.js MAX_FIXTURES (the SQL's place_fixture cap)
  fishCastSecs: I.FISHING.castSecs,                         // Fishing (20261221200000_aotd_fishing_cooking.sql): one catch per castSecs
  tradeSecs: I.TRADE.secs,                                  // Trade Orders (20261221160000_aotd_trade_orders.sql): one per TRADE.secs
  mycoPickSecs: 4, mycoRareExtra: I.MYCO_CLASSES.rare.extra,  // Mycology (20261221130000_aotd_mycology.sql): one pick per 4 s; rare kinds need more skill
});
// An unidentified mushroom never stacks (each hides its own kind); everything else stacks to items.js STACK_MAX.
export const maxQtyOf = (kind, def) => (def === I.UNIDENTIFIED ? 1 : stackMax(kind));
export const RACES = ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'];
export const STAFF_WAGES = { cashier: 20, stocker: 15, janitor: 10, guard: 25, barker: 12 };
// aotd.fixture_kinds. The five the client builds cost exactly what data.js FIXTURES says (the server's prices since
// 20261221110000_aotd_price_floors_and_fixtures.sql; tools/backend-check.mjs holds all three together).
export const FIXTURE_KINDS = {
  shelf:         { name: 'Shelf',            cost: FIXTURES.fix_shelf.cost,      slots: 8, accepts: 'any',   w: 2, h: 1 },
  fridge:        { name: 'Fridge',           cost: FIXTURES.fix_fridge.cost,     slots: 6, accepts: 'goods', w: 1, h: 1 },
  endcap:        { name: 'End-cap display',  cost: 180, slots: 3, accepts: 'any',   w: 1, h: 1 },
  bin:           { name: 'Bulk bin',         cost: FIXTURES.fix_bin.cost,        slots: 4, accepts: 'goods', w: 1, h: 1 },
  produce_stand: { name: 'Produce stand',    cost: 220, slots: 4, accepts: 'goods', w: 2, h: 2 },
  armor_rack:    { name: 'Armor rack',       cost: FIXTURES.fix_armor_rack.cost, slots: 4, accepts: 'gear',  w: 1, h: 1 },
  weapon_rack:   { name: 'Weapon rack',      cost: 200, slots: 4, accepts: 'gear',  w: 1, h: 1 },
  display_case:  { name: 'Display case',     cost: 450, slots: 3, accepts: 'any',   w: 2, h: 1 },
  checkout:      { name: 'Checkout counter', cost: FIXTURES.fix_checkout.cost,   slots: 0, accepts: 'none',  w: 2, h: 1 },
  decor:         { name: 'Decor',            cost: 50,  slots: 0, accepts: 'none',  w: 1, h: 1 },
};
// the client's fixture types as the server's kinds (online.js NET_FIX)
export const NET_KIND = { fix_shelf: 'shelf', fix_fridge: 'fridge', fix_bin: 'bin', fix_armor_rack: 'armor_rack', fix_checkout: 'checkout' };

export const validProtected = s => Array.isArray(s) && s.length === RULES.protectedCount
  && new Set(s).size === RULES.protectedCount && s.every(x => Number.isInteger(x) && x >= 0 && x < RULES.bagSlotsHoldingOn);
// Levels and quest XP are js/world.js's curve (XP_TO_LEVEL); the database gets the same numbers from the seed.
export const levelForXp = xp => WX.levelForXp(xp);
export const questXp = (xpPct, level) => WX.questlineXp(xpPct, level);
// Stack sizes are items.js's (STACK_MAX): one number for the bag, the offline world and item_defs.max_qty.
export const stackMax = kind => I.STACK_MAX[kind === 'goods' ? 'good' : kind === 'material' ? 'mat' : 'consumable'];
export const freeBagSlot = (items, ownerId, size = RULES.bagSlots) => {
  const used = new Set(items.filter(i => i.owner_id === ownerId && i.container === 'bag').map(i => i.slot));
  for (let s = 0; s < size; s++) if (!used.has(s)) return s;
  return null;
};
export const BAG_UNLOCK = 'leg_bag_holding_on', REGISTER_UNLOCK = 'leg_register_first_sale';
// 50 bag slots; 52 for a character whose unlocks include the Bag of Holding On.
export const bagSlotsFor = unlocks => ((unlocks || []).includes(BAG_UNLOCK) ? RULES.bagSlotsHoldingOn : RULES.bagSlots);
// Which server join_server picks: an existing fresh seat, else the lowest-numbered one with room, else
// null (meaning: create the next). `pop(server)` counts fresh seats excluding the caller. agents: the servers with
// computer-run players (js/agents.js) are a kind of their own, and nobody lands on one without asking for it.
export function pickServer(servers, ruleset, pop, current = null, agents = false) {
  const kind = s => s.ruleset === ruleset && !!s.agents === !!agents;
  if (current && kind(current)) return current;
  return servers.filter(s => kind(s) && pop(s) < s.capacity).sort((a, b) => a.num - b.num)[0] || null;
}
// register: the Register of First Sale stands in the store, a cashier that is always there.
export function npcBudget(cashiers, ownerPresent, secsSinceSettle, register = false) {
  const n = cashiers + (ownerPresent ? 1 : 0) + (register ? 1 : 0);
  if (n === 0) return 0;
  return Math.floor(Math.min(secsSinceSettle, RULES.npcBacklogSecs) / (RULES.npcSaleSecs / n));
}
export const npcPaid = (price, fair) => Math.min(price, fair * RULES.npcMaxMult);
// goodsSlot: the Bag of Holding On's seventh protected slot. It keeps a stack of goods or materials and
// nothing else, and it never counts when it is one of the six.
const goodsKept = (i, protectedSlots, goodsSlot) => goodsSlot != null && i.slot === goodsSlot && !protectedSlots.includes(goodsSlot) && (i.kind === 'goods' || i.kind === 'material');
export const corpseSplit = (bagItems, protectedSlots, goodsSlot = null) => ({
  dropped: bagItems.filter(i => !protectedSlots.includes(i.slot) && !goodsKept(i, protectedSlots, goodsSlot)),
  kept: bagItems.filter(i => protectedSlots.includes(i.slot) || goodsKept(i, protectedSlots, goodsSlot)),
  insured: bagItems.filter(i => goodsKept(i, protectedSlots, goodsSlot)),
});
// What the NPC insurer pays the killer for the stack a goods slot kept.
export const goodsSlotBounty = fair => Math.max(1, Math.round(fair * RULES.goodsSlotBounty));
// The Register's tips on one settle: a share of what NPCs paid, under what is left of the day's cap.
export const registerTips = (income, tippedToday) => Math.max(0, Math.min(Math.floor(income * RULES.registerTipPct), RULES.registerTipCapPerDay - tippedToday));
// One use of a consumable (items.js CONSUMABLE_USE by the item's effect): null when it does nothing.
export function consumableRule(def) {
  const c = I.CONSUMABLES[def], u = c && I.CONSUMABLE_USE[c.effect];
  return u ? { effect: c.effect, stat: c.stat || null, category: u.category, cooldown_secs: u.cooldown || 0, duration_secs: u.duration || 0 } : null;
}
export function canReportKill({ ruleset, killer, victim, now = Date.now() }) {
  if (ruleset !== 'pvp') return 'there is no PvP on this server';
  if (!victim || victim.server_id !== killer.server_id) return 'no such player here';
  if (victim.id === killer.id || victim.user_id === killer.user_id) return 'you cannot kill yourself for loot';
  if (!killer.present || !victim.present) return 'both players must be in the world';
  if (victim.zone !== killer.zone || Math.hypot(victim.pos[0] - killer.pos[0], victim.pos[2] - killer.pos[2]) > RULES.killRange) return 'too far away';
  if (victim.last_killed_at && now - victim.last_killed_at < RULES.revictimSecs * 1000) return 'that player was just killed';
  if (killer.last_kill_at && now - killer.last_kill_at < RULES.killerCooldownSecs * 1000) return 'slow down';
  return null;
}
export function canLoot({ corpse, looterId, now = Date.now() }) {
  if (!corpse || now >= corpse.expires_at) return 'that corpse is gone';
  if (corpse.owner_only && corpse.victim_id !== looterId) return 'only its owner can recover this body';
  if (now < corpse.killer_only_until && corpse.killer_id !== looterId) return 'only the killer may loot this for now';
  return null;
}
// The loot claim clamp after `secs` since the last claim.
export function lootBudget(level, secs, pvp) {
  const s = Math.min(Math.max(secs, 0), RULES.lootWindowSecs);
  return {
    items: Math.min(RULES.maxDropsPerClaim, Math.floor(s / 5 * (1 + (pvp ? RULES.pvpDropBonus : 0)))),
    epics: 1 + Math.floor(s / 300),
    gold: Math.floor(level * s / 2),
    xp: Math.floor(s * (level * 4 + 10)),      // as aotd.claim_loot; the 10 is for low levels, where one herb is half a level (world.js GATHER_XP_MULT)
  };
}

// ---------------------------------------------------------------------------------------------------
// Item shapes. items.js makes { type: 'gear'|'mat'|'consumable', ... }; data.js goods are
// { type: 'good', id, qty }. The server's rows are { kind: 'gear'|'material'|'goods'|'consumable', ... }.
// ---------------------------------------------------------------------------------------------------
const DISPLAY_KEYS = ['armor', 'damage', 'dps', 'hands'];
// An items.js / data.js item -> a claim_loot drop.
export function toDrop(it) {
  if (!it) return null;
  if (it.type === 'gear') {
    const display = {}; for (const k of DISPLAY_KEYS) if (it[k] != null) display[k] = it[k];
    return { kind: 'gear', base: it.base, level: it.level, rarity: it.rarity, profile: it.profile, stats: it.stats, name: it.name, display };
  }
  if (it.type === 'mat') return { kind: 'material', id: it.id, qty: it.qty || 1 };
  if (it.type === 'good') return { kind: 'goods', id: it.id, qty: it.qty || 1 };
  return null;
}
// A server item -> the items.js shape the game renders (tooltips, equippers, prices).
export function fromServer(si) {
  if (!si) return null;
  if (si.kind === 'gear') {
    const b = I.BASE[si.base] || {};
    return { uid: 'db' + si.id, id: si.id, type: 'gear', base: si.base, kind: b.kind, slot: b.slot,
      armorType: b.armorType || null, weaponType: b.weaponType || null, level: si.level, reqLevel: si.level,
      rarity: si.rarity, color: I.RARITY[si.rarity]?.color, profile: si.profile, stats: si.stats || {},
      // the server stores stats, not armor and weapon damage: items it made itself (crafts, quest rewards) get them here
      ...(si.display && Object.keys(si.display).length ? si.display : I.deriveDisplay({ base: si.base, level: si.level, rarity: si.rarity, quality: si.quality || undefined })),
      ...(si.quality ? { crafted: true, quality: si.quality, crafter: si.crafter } : {}),
      ...(si.rarity === 'legendary' ? legendaryOf(si.name) : {}),
      name: si.name, fair: si.fair, tradable: true, bound: false, container: si.container, slot_index: si.slot, gear_slot: si.gear_slot };
  }
  if (si.kind === 'material' && !I.MATERIALS[si.def]) return null;      // a thing newer than this client: every caller skips it
  if (si.kind === 'material') return { ...I.makeMat(si.def, si.qty), db: si.id, fair: si.fair, container: si.container, slot_index: si.slot };
  if (si.kind === 'goods') return { type: 'good', id: si.def, name: si.name, qty: si.qty, fair: si.fair, rarity: si.rarity, db: si.id, container: si.container, slot_index: si.slot };
  if (I.DISHES[si.def]) return { ...I.makeDish(si.def, si.qty), db: si.id, fair: si.fair, container: si.container, slot_index: si.slot };   // no quality, no crafter: every one alike
  return { type: 'consumable', id: si.def, name: si.name, level: si.level, quality: si.quality, crafter: si.crafter, potency: si.potency,
    crafted: true, effect: I.CONSUMABLES[si.def]?.effect, stat: I.CONSUMABLES[si.def]?.stat || null,
    qty: si.qty, rarity: si.rarity, fair: si.fair, db: si.id, container: si.container, slot_index: si.slot };
}
// A story legendary is known by its name (story.js LEGENDARIES): give it back its id and effect text.
export function legendaryOf(name) {
  const e = Object.entries(LEGENDARIES).find(([, l]) => l.name === name);
  return e ? { legendary: e[0], effect: e[1].effect?.pve || e[1].effect?.shop || '', effectPvp: e[1].effect?.pvp || '' } : {};
}
// The fair price of a server-shaped item, exactly as aotd.fair_value computes it (per stack).
export function fairValue(si) {
  const qty = Math.max(1, si.qty || 1);
  if (si.kind === 'gear') return I.fairPrice({ type: 'gear', base: si.base, level: si.level, rarity: si.rarity, quality: si.quality || undefined, stats: si.stats || {} });
  if (si.kind === 'material') return Math.max(1, (I.MATERIALS[si.def]?.fair ?? 1) * qty);
  if (si.kind === 'goods') return Math.max(1, (GOODS[si.def]?.fair ?? 1) * qty);
  if (I.DISHES[si.def]) return Math.max(1, I.DISHES[si.def].fair * qty);
  const r = I.RECIPE[`alchemist:${si.def}:${si.level}`];
  const cost = r ? r.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0) : 1;
  return qty * Math.max(2, Math.round(cost * 0.75 * (si.quality ? I.QUALITY[si.quality].mult : 1)));
}
// A Trade Order crate (items.js TRADE) sells at its full price; everything else at vendor_rate.
// A Hearthfolk seller gets Born Haggler on top (not on crates), as game.js vendorPrice and the SQL do it.
export const vendorValue = (si, race) => { const crate = si.kind === 'material' && I.MATERIALS[si.def]?.use === 'trade', v = Math.max(1, Math.round(fairValue(si) * (crate ? 1 : RULES.vendorRate))); return race === 'hearthfolk' && !crate ? Math.max(1, Math.round(v * 16 / 15)) : v; };

// ---------------------------------------------------------------------------------------------------
// The client.
// ---------------------------------------------------------------------------------------------------
export class NetError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

function readConfig(opts) {
  if (opts && opts.url && opts.key) return opts;
  const g = typeof window !== 'undefined' ? window : {};
  if (g.AOTD_SUPABASE?.url && g.AOTD_SUPABASE?.key) return g.AOTD_SUPABASE;
  if (typeof document !== 'undefined') {
    const url = document.querySelector('meta[name="aotd-supabase-url"]')?.content;
    const key = document.querySelector('meta[name="aotd-supabase-key"]')?.content;
    if (url && key) return { url, key };
  }
  return null;
}

export async function createNet(opts = {}) {
  const forced = opts.offline || (typeof location !== 'undefined' && /[?&]offline\b/.test(location.search));
  const cfg = forced ? null : readConfig(opts);
  if (cfg) {
    try { return await onlineNet(cfg); }
    catch (e) { console.warn('[aotd] backend unavailable, playing offline:', e.message); }
  }
  await loadQuestDefs().catch(e => console.warn('[aotd] quests unavailable offline:', e.message));
  return offlineNet(opts.storage);
}

// The same method names in both modes.
function api(call, extra) {
  return {
    serverList: () => call('server_list'),
    joinServer: (ruleset, serverId = null) => call('join_server', { p_ruleset: ruleset, p_server: serverId }),
    leaveServer: () => call('leave_server'),
    heartbeat: (c, [x, y, z], zone = null) => call('heartbeat', { p_character: c, p_x: x, p_y: y, p_z: z, p_zone: zone }),
    createCharacter: (serverId, name, race, cls) => call('create_character', { p_server: serverId, p_name: name, p_race: race, p_class: cls }),
    loadCharacter: c => call('load_character', { p_character: c }),
    moveItem: (c, from, fromSlot, to, toSlot) => call('move_item', { p_character: c, p_from: from, p_from_slot: fromSlot, p_to: to, p_to_slot: toSlot }),
    equipItem: (c, item, gearSlot) => call('equip_item', { p_character: c, p_item: item, p_gear_slot: gearSlot }),
    unequipItem: (c, gearSlot) => call('unequip_item', { p_character: c, p_gear_slot: gearSlot }),
    setProtectedSlots: (c, slots) => call('set_protected_slots', { p_character: c, p_slots: slots }),
    setGoodsSlot: (c, slot = null) => call('set_goods_slot', { p_character: c, p_slot: slot }),
    catchFish: (c, tier, water) => call('catch_fish', { p_character: c, p_tier: tier, p_water: water }),
    // Farming (docs/FARMING.md): all answer farm_state's shape. kind 'bed' | 'tree', animal 'cow' | 'sheep', id a farm animal's
    farmState: c => call('farm_state', { p_character: c }),
    farmPlant: (c, kind, slot, item) => call('farm_plant', { p_character: c, p_kind: kind, p_slot: slot, p_item: item }),
    farmWater: (c, kind, slot) => call('farm_water', { p_character: c, p_kind: kind, p_slot: slot }),
    farmCompost: (c, kind, slot) => call('farm_compost', { p_character: c, p_kind: kind, p_slot: slot }),
    farmHarvest: (c, kind, slot) => call('farm_harvest', { p_character: c, p_kind: kind, p_slot: slot }),
    farmUproot: (c, kind, slot) => call('farm_uproot', { p_character: c, p_kind: kind, p_slot: slot }),
    farmCatch: (c, animal) => call('farm_catch', { p_character: c, p_animal: animal }),
    farmHouse: (c, id, name = null) => call('farm_house', { p_character: c, p_id: id, p_name: name }),
    farmFeed: (c, id, item) => call('farm_feed', { p_character: c, p_id: id, p_item: item }),
    farmCollect: (c, id) => call('farm_collect', { p_character: c, p_id: id }),
    farmRename: (c, id, name) => call('farm_rename', { p_character: c, p_id: id, p_name: name }),
    farmRelease: (c, id) => call('farm_release', { p_character: c, p_id: id }),
    useConsumable: (c, item) => call('use_consumable', { p_character: c, p_item: item }),
    giveItem: (c, item, to) => call('give_item', { p_character: c, p_item: item, p_to: to }),
    sellToVendor: (c, item) => call('sell_to_vendor', { p_character: c, p_item: item }),
    destroyItem: (c, item) => call('destroy_item', { p_character: c, p_item: item }),
    buybackList: c => call('buyback_list', { p_character: c }),
    buyBack: (c, item) => call('buy_back', { p_character: c, p_item: item }),
    buySupplies: (c, def, qty) => call('buy_supplies', { p_character: c, p_def: def, p_qty: qty }),
    buyMarket: (c, stand, key) => call('buy_market', { p_character: c, p_stand: stand, p_key: key }),
    // drops: items.js / data.js items (converted here) or claim_loot drops
    claimLoot: (c, drops, gold = 0, xp = 0) => call('claim_loot', { p_character: c, p_drops: drops.map(d => (d.type ? toDrop(d) : d)).filter(Boolean), p_gold: gold, p_xp: xp }),
    learnProfession: (c, prof) => call('learn_profession', { p_character: c, p_prof: prof }),
    unlearnProfession: (c, prof) => call('unlearn_profession', { p_character: c, p_prof: prof }),
    craftItem: (c, recipeId, forClass = null) => call('craft_item', { p_character: c, p_recipe: recipeId, p_for_class: forClass }),
    salvageItem: (c, item) => call('salvage_item', { p_character: c, p_item: item }),
    // Mycology: anyone picks (the server rolls and keeps the kind); a mycologist identifies, or reads any listing
    pickMushroom: (c, tier) => call('pick_mushroom', { p_character: c, p_tier: tier }),
    identifyMushroom: (c, item) => call('identify_mushroom', { p_character: c, p_item: item }),
    inspectMushroom: (c, item) => call('inspect_mushroom', { p_character: c, p_item: item }),
    inviteToGroup: (c, target) => call('invite_to_group', { p_character: c, p_target: target }),
    myInvites: c => call('my_invites', { p_character: c }),
    acceptInvite: (c, group) => call('accept_invite', { p_character: c, p_group: group }),
    leaveGroup: (c, target = null) => call('leave_group', { p_character: c, p_target: target }),
    acceptQuest: (c, q) => call('accept_quest', { p_character: c, p_quest: q }),
    saveQuestProgress: (c, q, progress) => call('quest_progress_save', { p_character: c, p_quest: q, p_progress: progress }),
    turnInQuest: (c, q) => call('turn_in_quest', { p_character: c, p_quest: q }),
    listHouses: serverId => call('list_houses', { p_server: serverId }),
    listShop: house => call('list_shop', { p_house: house }),
    placeFixture: (c, kind, x, y, rot = 0) => call('place_fixture', { p_character: c, p_kind: kind, p_x: x, p_y: y, p_rot: rot }),
    removeFixture: (c, f) => call('remove_fixture', { p_character: c, p_fixture: f }),
    expandHouse: c => call('expand_house', { p_character: c }),
    listItem: (c, item, fixture, shelfSlot, price) => call('list_item', { p_character: c, p_item: item, p_fixture: fixture, p_shelf_slot: shelfSlot, p_price: price }),
    reprice: (c, listing, price) => call('reprice', { p_character: c, p_listing: listing, p_price: price }),
    unlistItem: (c, listing) => call('unlist_item', { p_character: c, p_listing: listing }),
    buyFromShop: (c, listing) => call('buy_from_shop', { p_buyer: c, p_listing: listing }),
    hireStaff: (c, role, name) => call('hire_staff', { p_character: c, p_role: role, p_name: name }),
    fireStaff: (c, staff) => call('fire_staff', { p_character: c, p_staff: staff }),
    settleShop: (c, listings) => call('settle_shop', { p_character: c, p_listings: listings }),
    reportKill: (killer, victim) => call('report_kill', { p_killer: killer, p_victim: victim }),
    listCorpses: serverId => call('list_corpses', { p_server: serverId }),
    lootCorpse: (c, corpse, items = null) => call('loot_corpse', { p_character: c, p_corpse: corpse, p_items: items }),
    // the Cart Golem died: its basket (container 'cart') becomes a corpse anyone may loot (20261221140000_aotd_cart.sql)
    spillCart: c => call('spill_cart', { p_character: c }),
    // corpse runs (20261221170000_aotd_corpse_run.sql): the client died; where its bodies are and the Lost and Found
    reportDeath: (c, zone, x, z) => call('report_death', { p_character: c, p_zone: zone, p_x: x, p_z: z }),
    myBodies: c => call('my_bodies', { p_character: c }),
    // horse paths and the recall (js/travel.js, 20261225190000_aotd_horses.sql)
    horseBook: c => call('horse_book', { p_character: c }),
    discoverPlace: (c, place) => call('discover_place', { p_character: c, p_place: place }),
    rideHorse: (c, from, to) => call('ride_horse', { p_character: c, p_from: from, p_to: to }),
    recallBegin: c => call('recall_begin', { p_character: c }),
    recallFinish: c => call('recall_finish', { p_character: c }),
    // a healer brings a fallen player back (js/raise.js, 20261226070000_aotd_raise.sql)
    raisePlayer: (c, target) => call('raise_player', { p_character: c, p_target: target }),
    rise: (c, x, z) => call('rise', { p_character: c, p_x: x, p_z: z }),
    // the siege endgame (js/siege/net.js, 20261229120000_aotd_siege.sql); offline there is no such call: js/siege/rules.js plays it
    siegeState: c => call('siege_state', { p_character: c }),
    siegeHit: (c, keep, target, amount) => call('siege_hit', { p_character: c, p_keep: keep, p_target: target, p_amount: amount }),
    siegeTake: (c, keep) => call('siege_take', { p_character: c, p_keep: keep }),
    siegeRepair: (c, keep, door) => call('siege_repair', { p_character: c, p_keep: keep, p_door: door }),
    siegeRaidKills: (c, keep, n) => call('siege_raid_kills', { p_character: c, p_keep: keep, p_n: n }),
    siegeTravel: (c, zone) => call('siege_travel', { p_character: c, p_zone: zone }),
    siegeBuy: (c, offer) => call('siege_buy', { p_character: c, p_offer: offer }),
    setSyndicateFlag: (c, f) => call('set_syndicate_flag', { p_character: c, p_a: f.a, p_b: f.b, p_pattern: f.pattern, p_emblem: f.emblem }),
    // property (docs/MASSIVE-WORLD.md section 5): every city building, rented or bought
    listProperties: (serverId, city) => call('list_properties', { p_server: serverId, p_city: city }),
    buyProperty: (c, prop) => call('buy_property', { p_character: c, p_property: prop }),
    buyListedProperty: (c, prop, price) => call('buy_listed_property', { p_character: c, p_property: prop, p_price: price }),
    sellProperty: (c, prop) => call('sell_property', { p_character: c, p_property: prop }),
    listPropertyForSale: (c, prop, price) => call('list_property_for_sale', { p_character: c, p_property: prop, p_price: price }),
    setPropertyMode: (c, prop, mode, rent = null) => call('set_property_mode', { p_character: c, p_property: prop, p_mode: mode, p_rent: rent }),
    rentProperty: (c, prop, rent = null) => call('rent_property', { p_character: c, p_property: prop, p_rent: rent }),
    leaveProperty: c => call('leave_property', { p_character: c }),
    // online: (c) only (the server keeps the time); offline the tests may pass { p_now }
    settleProperties: (c, extra = {}) => call('settle_properties', { p_character: c, ...extra }),
    claimStarterStall: c => call('claim_starter_stall', { p_character: c }),
    // every character's studio flat in their capital (js/home.js; 20261221180000_aotd_starter_home.sql): given once, safe to ask again
    claimHome: c => call('claim_home', { p_character: c }),
    // trading with an agent (js/agent-trade.js; 20261227140000_aotd_trade.sql): what it has and wants today; what it says to an offer, and with a key the deal itself
    agentTrade: (c, agent) => call('agent_trade', { p_character: c, p_agent: agent }),
    agentDeal: (c, agent, { items = [], gold = 0, want = [], key = null, pay = null }) => call('agent_deal', { p_character: c, p_agent: agent, p_items: items, p_gold: gold, p_want: want, p_key: key, p_pay: pay }),
    // crafting orders of the agents (js/commission.js; 20261229210000_aotd_commissions.sql)
    commissionBoard: c => call('commission_board', { p_character: c }),
    commissionTake: (c, key) => call('commission_take', { p_character: c, p_key: key }),
    commissionDrop: (c, key) => call('commission_drop', { p_character: c, p_key: key }),
    commissionDeliver: (c, key, items) => call('commission_deliver', { p_character: c, p_key: key, p_items: items }),
    tradeOpening: c => call('trade_opening', { p_character: c }),      // js/opening.js: the plain first weapon becomes the one you are paid with
    giveNotice: (c, prop) => call('give_notice', { p_character: c, p_property: prop }),
    ...extra,
  };
}

// Throttled channel wrapper shared by both transports.
function channelApi(raw, me) {
  const handlers = {};
  let lastPos = 0, pendingPos = null, posTimer = null, seq = 0;
  raw.onAny((ev, p) => { for (const f of handlers[ev] || []) { try { f(p); } catch (e) { console.error(e); } } });
  const send = (ev, p) => raw.send(ev, { c: me.c, ...p, t: Date.now() });
  return {
    on(ev, f) { (handlers[ev] || (handlers[ev] = [])).push(f); return () => { handlers[ev] = handlers[ev].filter(g => g !== f); }; },
    // Position at most 10 times a second; the newest one wins.
    sendPos(p) {
      pendingPos = { ...p, s: ++seq };
      const wait = 100 - (Date.now() - lastPos);
      if (wait <= 0) { lastPos = Date.now(); send('pos', pendingPos); pendingPos = null; }
      else if (!posTimer) posTimer = setTimeout(() => { posTimer = null; if (pendingPos) { lastPos = Date.now(); send('pos', pendingPos); pendingPos = null; } }, wait);
    },
    sendAct: p => send('act', p),     // { k: skill, x, z, tc? }
    sendHit: p => send('hit', p),     // { tc, d, k, crit?, cc?: { type, base_ms } }
    sendHp: p => send('hp', p),       // { hp, max, mp?, mmax? }
    sendDie: p => send('die', p),     // { by, corpse }
    sendChat: m => send('chat', { n: me.n, m: String(m).slice(0, 200) }),
    send,
    members: () => raw.members(),
    close: () => { clearTimeout(posTimer); raw.close(); },
  };
}

async function onlineNet(cfg) {
  let lib = null, err = null;
  for (const u of LIBS) { try { lib = await import(/* @vite-ignore */ u); break; } catch (e) { err = e; } }
  if (!lib) throw new Error('could not load supabase-js: ' + (err && err.message));
  const sb = lib.createClient(cfg.url, cfg.key, { realtime: { params: { eventsPerSecond: 20 } } });
  let token = null;
  sb.auth.onAuthStateChange((_e, session) => { token = session?.access_token || null; });

  async function call(fn, args = {}) {
    if (!token) { const { data } = await sb.auth.getSession(); token = data.session?.access_token || null; }
    const res = await fetch(`${cfg.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: cfg.key, ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json',
                 'content-profile': 'aotd', 'accept-profile': 'aotd', accept: 'application/json' },
      body: JSON.stringify(args),
      // Never wait for ever on a lost response, and in combat not for long.
      ...(globalThis.AbortSignal?.timeout ? { signal: AbortSignal.timeout(fn.startsWith('field_') ? 3600 : 20000) } : {}),
    });
    const text = await res.text();
    let body = null; try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    if (!res.ok) throw new NetError(res.status, String(body?.message ?? `HTTP ${res.status}`), body?.code);
    return body;
  }

  function topicChannel(topic, me) {
    const ch = sb.channel(topic, { config: { private: true, broadcast: { self: false }, presence: { key: me.c } } });
    const anyFns = [];
    let ready = false, latest = null;
    const broadcast = (event, payload) => ch.send({ type: 'broadcast', event, payload }).catch(() => {});
    ch.on('broadcast', { event: '*' }, ({ event, payload }) => anyFns.forEach(f => f(event, payload)));
    ch.on('presence', { event: 'sync' }, () => anyFns.forEach(f => f('presence', ch.presenceState())));
    ch.subscribe(status => {
      ready = status === 'SUBSCRIBED';
      if (ready) {
        ch.track(me).catch(() => {});
        if (latest) { broadcast('pos', latest); latest = null; }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn('[aotd] Real-time connection unavailable:', status);
      }
    });
    return channelApi({
      send: (event, payload) => {
        // Avoid the SDK's HTTP fallback on every simulation tick during a reconnect.
        if (!ready && event === 'pos') { latest = payload; return; }
        return broadcast(event, payload);
      },
      onAny: f => anyFns.push(f),
      members: () => Object.values(ch.presenceState()).map(a => a[0]),
      close: () => sb.removeChannel(ch),
    }, me);
  }

  return api(call, {
    mode: 'online',
    supabase: sb,
    // Read the signed-in player's roster without joining a server or reserving a seat.
    async characterRoster() {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) throw new Error('Sign in to load your characters.');
      const query = sb.schema('aotd').from('characters')
        .select('id,name,race,class,level,gold,zone,server_id,servers!inner(*)').eq('user_id', session.user.id);
      if (globalThis.AbortSignal?.timeout) query.abortSignal(AbortSignal.timeout(5000));
      const { data, error } = await query;
      if (error) throw error;
      return data.map(c => ({ serverCharacterId: c.id, serverId: c.server_id, server: c.servers.name, ruleset: c.servers.ruleset, agents: !!c.servers.agents,
        name: c.name, race: c.race, cls: c.class, level: c.level, gold: c.gold, zone: c.zone }));
    },
    // what those characters wear, for the picture beside the list: { character id: { gear slot: item } }
    async rosterGear(ids) {
      const db = sb.schema('aotd'), out = Object.fromEntries(ids.map(id => [id, { equip: {}, bag: false }]));
      const [gear, bags] = await Promise.all([
        db.from('equipment').select('character_id,gear_slot,items(id,base,ilvl,rarity,name)').in('character_id', ids),
        db.from('unlocks').select('character_id').eq('id', BAG_UNLOCK).in('character_id', ids),
      ]);
      if (gear.error) throw gear.error;
      for (const r of gear.data) if (r.items && out[r.character_id]) out[r.character_id].equip[r.gear_slot] = fromServer({ kind: 'gear', ...r.items, level: r.items.ilvl });
      for (const r of bags.data || []) if (out[r.character_id]) out[r.character_id].bag = true;
      return out;
    },
    deleteCharacter: (id, name) => call('delete_character', { p_character: id, p_confirm_name: name }),
    fieldCombat: (c, action, target = null, id = null) => call('field_combat', { p_character: c, p_action: action, p_target: target, p_id: id }),
    // gate: the property or civic id of the door walked through into a room (shop, visit, dungeon, duel)
    fieldHeartbeat: (c, zone, x, z, warned, move, points = [], gate = null) => call('field_path',
      { p_character: c, p_zone: zone, p_x: x, p_z: z, p_warned: warned, p_move: move || null, p_points: points, ...(gate ? { p_gate: gate } : {}) }),
    fieldFly: (c, zone, x, z) => call('field_fly', { p_character: c, p_zone: zone, p_x: x, p_z: z }),      // a ghost on a PvP server (js/fly.js)
    // playing together (20261222190000_aotd_social.sql; js/social.js): one read, and what changes it
    mySocial: c => call('my_social', { p_character: c }),
    declineInvite: (c, group) => call('decline_invite', { p_character: c, p_group: group }),
    passLead: (c, target) => call('pass_lead', { p_character: c, p_target: target }),
    setContact: (c, name, kind = null) => call('set_contact', { p_character: c, p_name: name, p_kind: kind }),
    sendChat: (c, chan, text, to = null) => call('send_chat', { p_character: c, p_chan: chan, p_text: text, p_to: to }),
    foundSyndicate: (c, name, tag) => call('found_syndicate', { p_character: c, p_name: name, p_tag: tag }),
    syndicateInvite: (c, target) => call('syndicate_invite', { p_character: c, p_target: target }),
    syndicateAnswer: (c, id, accept) => call('syndicate_answer', { p_character: c, p_syndicate: id, p_accept: accept }),
    syndicateLeave: (c, target = null) => call('syndicate_leave', { p_character: c, p_target: target }),
    syndicateRank: (c, target, rank) => call('syndicate_rank', { p_character: c, p_target: target, p_rank: rank }),
    syndicateNotice: (c, text) => call('syndicate_notice', { p_character: c, p_text: text }),
    syndicateBank: (c, amount) => call('syndicate_bank', { p_character: c, p_amount: amount }),
    // trading with another player (20261227140000_aotd_trade.sql; js/trade.js)
    tradeAsk: (c, target) => call('trade_ask', { p_character: c, p_target: target }),
    tradeAnswer: (c, id, yes) => call('trade_answer', { p_character: c, p_trade: id, p_yes: yes }),
    tradeSet: (c, id, items, gold) => call('trade_set', { p_character: c, p_trade: id, p_items: items, p_gold: gold }),
    tradeOk: (c, id, rev, yes = true) => call('trade_ok', { p_character: c, p_trade: id, p_rev: rev, p_yes: yes }),
    tradeCancel: (c, id, why = 'closed') => call('trade_cancel', { p_character: c, p_trade: id, p_why: why }),
    tradeInside: (c, run = null) => call('trade_inside', { p_character: c, p_run: run }),      // the dungeon run you are in, for a trade in there
    tradeState: (c, id = null) => call('trade_state', { p_character: c, p_trade: id }),
    buyAtPrice: (buyer, listing, price) => call('buy_at_price', { p_buyer: buyer, p_listing: listing, p_price: price }),
    // The victim authorizes this particular killer before reportKill can transfer any loot.
    confirmDefeat: (victim, killer) => call('confirm_defeat', { p_victim: victim, p_killer: killer }),
    async signIn() {
      const { data } = await sb.auth.getSession();
      if (data.session) {
        token = data.session.access_token;
        await sb.realtime.setAuth(token);
        return data.session.user;
      }
      const r = await sb.auth.signInAnonymously();
      if (r.error) throw new NetError(401, r.error.message);
      token = r.data.session.access_token;
      await sb.realtime.setAuth(token);
      return r.data.user;
    },
    signOut: () => sb.auth.signOut(),
    // The one direct table write: slide your own fixture (RLS + the fixtures_check trigger guard it).
    async moveFixture(_c, fixtureId, x, y, rot) {
      if (!token) { const { data } = await sb.auth.getSession(); token = data.session?.access_token || null; }
      const res = await fetch(`${cfg.url}/rest/v1/fixtures?id=eq.${Number(fixtureId)}`, {
        method: 'PATCH',
        headers: { apikey: cfg.key, authorization: `Bearer ${token}`, 'content-type': 'application/json',
                   'content-profile': 'aotd', 'accept-profile': 'aotd', prefer: 'return=representation' },
        body: JSON.stringify(rot == null ? { x, y } : { x, y, rot }),
        ...(globalThis.AbortSignal?.timeout ? { signal: AbortSignal.timeout(20000) } : {}),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new NetError(res.status, String(body?.message ?? `HTTP ${res.status}`), body?.code);
      if (!body?.length) throw new NetError(404, 'no such fixture in your store');
      return body[0];
    },
    openServerChannel: (serverId, me) => topicChannel(`aotd:server:${serverId}`, me),
    openHouseChannel: (houseId, me) => topicChannel(`aotd:house:${houseId}`, me),
    openGroupChannel: (groupId, me) => topicChannel(`aotd:group:${groupId}`, me),
    openMyChannel: (characterId, me) => topicChannel(`aotd:char:${characterId}`, me),      // private: only its owner may read it
  });
}

// ---------------------------------------------------------------------------------------------------
// Offline mode: the same API against localStorage, with items.js doing the item rules.
// ---------------------------------------------------------------------------------------------------
const KEY = 'aotd.offline.v2';
const uid = () => (globalThis.crypto?.randomUUID?.() || 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36));
function memoryStorage() { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; }
const NAME_RE = /^[A-Za-z0-9 '.,:!&()-]{1,80}$/;

export function offlineNet(storage) {
  const store = storage || (typeof localStorage !== 'undefined' && typeof localStorage?.setItem === 'function' ? localStorage : memoryStorage());
  let W;
  try { W = JSON.parse(store.getItem(KEY)); } catch { W = null; }
  if (!W || W.v !== 2) W = freshWorld();
  for (const s of AGENT_SERVERS) if (!W.servers.some(x => x.id === s.id)) W.servers.push({ ...s });      // a world from before there were any
  // Wood used to come with Herbalism: once, whoever has it is a lumberjack of the same skill (as the farming migration does).
  if (!W.woodcut) { for (const p of Object.values(W.profs || {})) if (p.herbalism != null && p.lumberjacking == null) p.lumberjacking = p.herbalism; W.woodcut = true; }
  const save = () => store.setItem(KEY, JSON.stringify(W));
  const now = () => Date.now();
  const fail = (status, msg) => { throw new NetError(status, msg, 'PT' + status); };
  const me = () => W.user || fail(401, 'sign in first');
  const items = () => Object.values(W.items);
  const mine = c => { const ch = W.chars[c]; if (!ch || ch.user_id !== me()) fail(403, 'not your character'); return ch; };
  const present = c => { const ch = W.chars[c]; return !!ch && (ch.bot || (W.seat && W.seat.character_id === c && W.seat.server_id === ch.server_id && now() - W.seat.at < RULES.staleSecs * 1000)); };
  const houseOf = c => Object.values(W.houses).find(h => h.character_id === c) || fail(404, 'you have no house');
  const itemJson = i => {
    const e = Object.entries(W.equip[i.owner_id] || {}).find(([, id]) => id === i.id);
    const fair = fairValue(i);
    return { ...i, fair, vendor: Math.max(1, Math.round(fair * RULES.vendorRate)), gear_slot: e ? e[0] : undefined };
  };
  const unlocksOf = c => (W.unlocks || {})[c] || [];
  const hasUnlock = (c, id) => unlocksOf(c).includes(id);
  const bagSize = c => bagSlotsFor(unlocksOf(c));
  const cartSize = c => (CART_CLASSES.includes(c.class) ? CART_SLOTS : 0);   // the Cart Golem's basket (js/cart.js)
  const freeSlot = c => freeBagSlot(items(), c, bagSize(c));
  // ---- property books, one per server (js/property.js rules; the contract in docs/MASSIVE-WORLD.md)
  const starters = () => (W.starterStalls ||= {});   // characters Auntie Brindle has given a stall
  const bookOf = server => { W.props ||= {}; return (W.props[server] ||= Prop.newBook()); };
  const propNow = () => now();
  const who = c => Prop.whoOf(bookOf(c.server_id), c.id, c.name, c.gold);
  const houseOfChar = c => Object.values(W.houses).find(x => x.character_id === c.id) || null;
  const propCtx = (cid, prop) => { const c = mine(cid); const plot = plotById(prop) || fail(404, 'no such building'); return { c, plot, book: bookOf(c.server_id) }; };
  const propOut = (c, plot) => Prop.propJson(plot, Prop.rowOf(bookOf(c.server_id), plot), c.id);
  const storeOf = c => { const id = who(c).home; return id ? propOut(c, plotById(id)) : null; };
  const propFail = reason => fail(/not enough gold/.test(reason) ? 402 : /do not own/.test(reason) ? 403 : /unknown mode|must be/.test(reason) ? 400 : /no store/.test(reason) ? 404 : 409, reason);
  // The store takes its building's floor (the server's open_store): the whole layout moves toward the door
  // (shop.js layoutShift); a fixture that then lies outside the floor comes down, its stock to the bag (the bank when
  // the bag is full) and its full cost refunded.
  const footOf = f => { const k = FIXTURE_KINDS[f.kind], t = f.rot === 90 || f.rot === 270; return { x: f.x, z: f.y, w: t ? k.h : k.w, d: t ? k.w : k.h }; };
  const syncHouse = c => { fitHouse(c); trimStudio(c); };
  const fitHouse = c => {
    const h = houseOfChar(c); if (!h) return;
    h.property_id = who(c).home;
    const g = h.property_id && plotById(h.property_id)?.grid;
    if (!g || (h.grid_w === g[0] && h.grid_h === g[1])) return;
    const fx = Object.values(W.fixtures).filter(f => f.house_id === h.id).sort((a, b) => a.id - b.id);
    const [dx, dz] = layoutShift(fx.map(footOf), g);
    for (const f of fx) {
      const b = footOf(f), x = f.x + dx, y = f.y + dz;
      if (x >= 0 && y >= 0 && x + b.w <= g[0] && y + b.d <= g[1]) { f.x = x; f.y = y; continue; }
      for (const l of Object.values(W.listings).filter(l => l.fixture_id === f.id).sort((a, b) => a.id - b.id)) {
        let where = 'bag', slot = freeSlot(c.id);
        if (slot == null) { where = 'bank'; const used = new Set(items().filter(i => i.owner_id === c.id && i.container === 'bank').map(i => i.slot)); slot = freeBank(used); }
        if (slot == null) fail(409, 'your bag and bank are too full to take down the fixtures that do not fit');
        delete W.listings[l.id]; Object.assign(W.items[l.item_id], { container: where, slot });
      }
      delete W.fixtures[f.id]; c.gold = Math.min(c.gold + FIXTURE_KINDS[f.kind].cost, RULES.goldCap);
    }
    h.grid_w = g[0]; h.grid_h = g[1];
  };
  // A store in a studio flat keeps HOME.maxFixtures fixtures: the newest beyond that come down (the till last), stock
  // to the bag (the bank when full), their cost refunded. The server's aotd.studio_trim.
  const trimStudio = c => {
    const h = houseOfChar(c); if (!h || !isStudio(h.property_id)) return;
    const fx = Object.values(W.fixtures).filter(f => f.house_id === h.id).sort((a, b) => (a.kind === 'checkout') - (b.kind === 'checkout') || b.id - a.id);
    for (const f of fx.slice(0, Math.max(0, fx.length - HOME.maxFixtures))) {
      for (const l of Object.values(W.listings).filter(l => l.fixture_id === f.id)) {
        let where = 'bag', slot = freeSlot(c.id);
        if (slot == null) { where = 'bank'; const used = new Set(items().filter(i => i.owner_id === c.id && i.container === 'bank').map(i => i.slot)); slot = freeBank(used); }
        if (slot == null) fail(409, 'your bag and bank are too full to take down the fixtures that do not fit');
        delete W.listings[l.id]; Object.assign(W.items[l.item_id], { container: where, slot });
      }
      delete W.fixtures[f.id]; c.gold = Math.min(c.gold + FIXTURE_KINDS[f.kind].cost, RULES.goldCap);
    }
  };
  // The studio flat: once per character, owned and free; the store opens in it when the character has none.
  const grantHome = c => {
    const id = studioId(c.race, c.id), plot = id && plotById(id);
    if (!plot) return null;
    const r = Prop.grantStudio(bookOf(c.server_id), plot, who(c), propNow(), houseOfChar(c)?.id ?? null);
    if (r.ok && r.movedIn) syncHouse(c);
    return r.ok ? { granted: r.granted, plot } : null;
  };
  const homeOut = c => { const id = studioId(c.race, c.id), plot = id && plotById(id); return plot && bookOf(c.server_id).props[id] ? propOut(c, plot) : null; };
  // The bank chest opens only at home: the character was last seen by the Studio Flats door (heartbeat position).
  // a free bank slot: the Lost and Found's (from homeBankSlots up) first, then the chest's (aotd.free_bank_slot)
  const freeBank = used => { for (let k = RULES.homeBankSlots; k < RULES.bankSlots; k++) if (!used.has(k)) return k; for (let k = 0; k < RULES.homeBankSlots; k++) if (!used.has(k)) return k; return null; };
  const homeHere = c => atHome(c.race, { zone: c.zone, x: c.pos?.[0], z: c.pos?.[2] });
  const pay = (to, n) => { if (to && W.chars[to]) W.chars[to].gold = Math.min(W.chars[to].gold + n, RULES.goldCap); };
  let looter = null;      // set while claim_loot runs: what giveGear and giveStack make is that character's loot
  const charJson = c => ({ id: c.id, server_id: c.server_id, name: c.name, race: c.race, class: c.class, level: c.level, xp: c.xp, gold: c.gold,
    protected_slots: c.protected_slots, goods_slot: c.goods_slot ?? null, bag_slots: bagSize(c.id), pos: c.pos, zone: c.zone, kills: c.kills, deaths: c.deaths });
  const skill = (c, p) => (W.profs[c] || {})[p];
  const giveGear = (owner, g) => {
    const slot = freeSlot(owner); if (slot == null) fail(409, 'your bag is full');
    const i = { id: ++W.seq, kind: 'gear', base: g.base, name: g.name, level: g.level, rarity: g.rarity, profile: g.profile, stats: g.stats || {},
      quality: g.quality ?? null, crafter: g.crafter ?? null, display: g.display || {}, qty: 1, owner_id: owner, container: 'bag', slot };
    if (looter) i.looted_by = looter;
    W.items[i.id] = i; return i;
  };
  const defOf = id => GOODS[id] ? { kind: 'goods', name: GOODS[id].name, max: stackMax('goods') } : I.MATERIALS[id] ? { kind: 'material', name: I.MATERIALS[id].name, max: maxQtyOf('material', id) }
    : I.DISHES[id] ? { kind: 'consumable', name: I.DISHES[id].name, max: stackMax('consumable'), row: { level: I.DISHES[id].level, potency: I.DISHES[id].base, quality: null } } : null;
  // Mycology's secrets: item id -> the real kind of an unidentified mushroom. Never part of an item row, so no
  // read (itemJson, list_shop, load_character) can show it; only identify_mushroom and inspect_mushroom look.
  const spores = () => (W.spores ||= {});
  const mycoReq = def => I.identifySkill(def);
  // Returns the row the (first of the) things went to, as aotd.give_row does: the stack it topped up, or the new row.
  const giveStack = (owner, def, qty) => {
    const d = defOf(def) || fail(400, 'unknown item ' + def);
    let left = qty, into = null;
    // a stack is only topped up by the same kind of thing from the same looter (looted goods never blend into bought ones)
    for (const i of items().filter(i => i.owner_id === owner && i.container === 'bag' && i.def === def && !i.quality && i.rarity === 'common' && i.qty < d.max && (i.looted_by || null) === looter).sort((a, b) => a.slot - b.slot)) {
      const add = Math.min(left, d.max - i.qty); i.qty += add; left -= add; into ||= i; if (!left) break;
    }
    while (left > 0) {
      const slot = freeSlot(owner); if (slot == null) fail(409, 'your bag is full');
      const add = Math.min(left, d.max);
      const i = { id: ++W.seq, kind: d.kind, def, name: d.name, level: 1, rarity: 'common', qty: add, stats: {}, ...d.row, owner_id: owner, container: 'bag', slot };
      if (looter) i.looted_by = looter;
      W.items[i.id] = i; left -= add; into ||= i;
    }
    return into;
  };
  const takeStack = (owner, def, qty) => {
    const have = items().filter(i => i.owner_id === owner && i.def === def && ['bag', 'bank'].includes(i.container)).sort((a, b) => a.qty - b.qty || (a.container < b.container ? -1 : a.container > b.container ? 1 : 0) || a.slot - b.slot);      // the SQL's order: qty, container, slot
    if (have.reduce((s, i) => s + i.qty, 0) < qty) fail(409, `you need ${qty} x ${defOf(def)?.name || def}`);
    let left = qty;
    for (const i of have) { if (!left) break; const t = Math.min(left, i.qty); if (t === i.qty) delete W.items[i.id]; else i.qty -= t; left -= t; }
  };
  const gatherUp = (c, prof, req) => {
    const s = skill(c, prof);
    if (s != null && Math.random() < I.gatherSkillUpChance(s, req)) W.profs[c][prof] = s + 1;
  };
  const listedAt = l => l.listed_at ?? now();
  const houseJson = (h, owner) => ({
    id: h.id, server_id: h.server_id, plot: h.plot, name: h.name, owner: h.owner_name, owner_id: h.character_id, owner_level: W.chars[h.character_id]?.level ?? 1,
    register: hasUnlock(h.character_id, REGISTER_UNLOCK), grid: [h.grid_w, h.grid_h],
    fixtures: Object.values(W.fixtures).filter(f => f.house_id === h.id),
    listings: Object.values(W.listings).filter(l => l.house_id === h.id).map(l => ({ ...l, listed_at: listedAt(l), listed_days: Math.floor((now() - listedAt(l)) / 86400000), item: itemJson(W.items[l.item_id]) })),
    staff: Object.values(W.staff).filter(s => s.house_id === h.id),
    sales: owner ? W.sales.filter(s => s.house_id === h.id).slice(-30).reverse() : undefined,
  });
  const fixtureFits = (h, f, skipId) => {
    const k = FIXTURE_KINDS[f.kind]; const turned = f.rot === 90 || f.rot === 270;
    const w = turned ? k.h : k.w, d = turned ? k.w : k.h;
    if (f.x < 0 || f.y < 0 || f.x + w > h.grid_w || f.y + d > h.grid_h) return 'that does not fit inside the store';
    for (const o of Object.values(W.fixtures)) {
      if (o.house_id !== h.id || o.id === skipId) continue;
      const ok = FIXTURE_KINDS[o.kind], ot = o.rot === 90 || o.rot === 270;
      const ow = ot ? ok.h : ok.w, od = ot ? ok.w : ok.h;
      if (f.x < o.x + ow && o.x < f.x + w && f.y < o.y + od && o.y < f.y + d) return 'something is already standing there';
    }
    return null;
  };
  const agentCustomer = (cid, agent) => {
    const c = mine(cid);
    if (!present(c.id)) fail(409, 'join the server first');
    if (!ser(c.server_id)?.agents || !(agent >= 0 && agent < 127)) fail(404, 'nobody like that is here any more');
    return c;
  };
  const agentTermsOf = (c, agent) => { const day = dayOf(now()); return agentTerms(c.server_id, agent, day, { level: c.level, cls: c.class }, (W.agentDeals?.[c.id] || []).filter(d => d.day === day)); };
  // Crafting orders, as the server keeps them: W.commissions[character] = [{ key, status, ord, due, day, paid, at, answer }], W.cooked[character] = { dish: count }.
  const jobsOf = c => ((W.commissions ||= {})[c.id] ||= []), cookedOf = c => ((W.cooked ||= {})[c.id] ||= {});
  const jobDay = c => dayOfOrders({ level: c.level, skill: Math.max(0, ...Object.entries(W.profs[c.id] || {}).filter(([p]) => COMMISSION_PROFS.includes(p)).map(([, s]) => s)), done: jobsOf(c).filter(j => j.status === 'done' && j.day === dayOf(now())).map(j => j.paid) });
  const jobState = c => { const t = Math.floor(now() / 1000), l = jobsOf(c); return { now: t, day: jobDay(c), jobs: l.filter(j => j.status === 'open' && j.due > t).map(j => ({ ...j.ord, due: j.due })), done: l.filter(j => j.status === 'done' && j.at > now() - 2 * 864e5).map(j => j.key), cooked: { ...cookedOf(c) } }; };
  const jobPlace = c => { if (!ser(c.server_id)?.agents) fail(409, 'nobody is asking for anything here'); return c; };
  // ---- farming (js/farming.js): W.farms[character] = { plots, animals }, times in ms. rested_at: past the yard's room since then.
  const farmOf = c => ((W.farms ||= {})[c.id] ||= Farm.newFarm());
  const yardOf = c => { const id = who(c).home, plot = id && plotById(id), grid = plot ? plot.grid : HOME.grid; return { property: plot ? id : studioId(c.race, c.id), grid: [...grid], ...Farm.yardCap(grid) }; };
  // aotd.farm_settle: what is past the room rests, what rests moves into free room and its clocks go on. tx runs it
  // after every call that moved a store (the server's deferred trigger), so no time in a small yard is counted.
  const settleFarm = c => {
    const f = W.farms?.[c.id]; if (!f || !(f.plots.length || f.animals.length)) return;
    const y = yardOf(c), t = now(), inside = x => Farm.inYard(y, x.kind === 'bed' || x.kind === 'tree' ? x.kind : 'animal', x.slot);
    const kept = [...f.plots, ...f.animals.filter(a => a.state === 'yard')];
    for (const x of kept.filter(x => !inside(x)).sort((a, b) => a.slot - b.slot)) { const s = Farm.freeSlot(y, f, x.state ? 'animal' : x.kind); if (s >= 0) x.slot = s; }
    for (const x of kept) {
      if (!inside(x)) { x.rested_at ??= t; continue; }
      if (x.rested_at == null) continue;
      const gone = Math.max(0, t - x.rested_at); x.rested_at = null;
      for (const k of ['planted_at', 'ready_at', 'fed_until']) if (x[k] != null) x[k] += gone;
    }
  };
  const farmJson = c => {
    const t = now(), f = farmOf(c), gone = x => (x.rested_at == null ? 0 : Math.max(0, t - x.rested_at)), at = (x, k) => (x[k] == null ? null : x[k] + gone(x));
    return { now: t, yard: yardOf(c),
      plots: [...f.plots].sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.slot - b.slot)).map(p => ({ kind: p.kind, slot: p.slot, crop: p.crop, planted_at: at(p, 'planted_at'), ready_at: at(p, 'ready_at'), grown: p.grown, watered: p.watered, compost: p.compost, resting: p.rested_at != null })),
      animals: [...f.animals].sort((a, b) => a.id - b.id).map(a => ({ id: a.id, kind: a.kind, name: a.name, state: a.state, slot: a.slot, fed_until: at(a, 'fed_until'), ready_at: at(a, 'ready_at'), resting: a.rested_at != null })) };
  };
  const farmBegin = (cid, any = false) => {
    const c = mine(cid);
    if (!present(c.id)) fail(409, 'join the server first');
    if (!any && skill(c.id, 'farming') == null) fail(409, 'learn farming first');
    settleFarm(c); return c;
  };
  const farmPlace = (c, kind, slot) => {
    if (kind !== 'bed' && kind !== 'tree') fail(400, 'plants grow in a bed or a tree hole');
    if (!Number.isInteger(slot) || slot < 0 || !Farm.inYard(yardOf(c), kind, slot)) fail(404, `your yard has no such ${kind === 'bed' ? 'bed' : 'tree hole'}`);
  };
  const farmPlot = (c, kind, slot) => { farmPlace(c, kind, slot); return farmOf(c).plots.find(p => p.kind === kind && p.slot === slot) || fail(404, 'nothing grows there'); };
  const farmAnimal = (c, id, state) => {
    const a = farmOf(c).animals.find(a => a.id === id) || fail(404, 'you have no such animal');
    if (state === 'led' && a.state !== 'led') fail(409, `${a.name} is not on your lead`);
    if (state === 'yard' && a.state !== 'yard') fail(409, `put ${a.name} in your pasture first`);
    if (state === 'yard' && a.rested_at != null) fail(409, `${a.name} is waiting until your yard has the room`);
    return a;
  };
  const farmTake = (c, def) => {      // one out of the bag, off the smallest stack
    const i = items().filter(i => i.owner_id === c.id && i.container === 'bag' && i.def === def).sort((a, b) => a.qty - b.qty || a.slot - b.slot)[0] || fail(409, `you need a ${I.MATERIALS[def].name} in your bag`);
    if (i.qty <= 1) delete W.items[i.id]; else i.qty--;
    return { def, qty: 1, item: i.id, left: W.items[i.id] ? i.qty : 0 };
  };
  const farmRoom = (c, n) => {        // asked before the roll, whatever it would stack onto (see the SQL for why)
    const used = new Set(items().filter(i => i.owner_id === c.id && i.container === 'bag').map(i => i.slot)); let free = 0;
    for (let s = 0; s < bagSize(c.id); s++) if (!used.has(s)) free++;
    if (!free) fail(409, 'your bag is full');
    if (free < n) fail(409, `you need ${n} free bag slots`);
  };
  const farmName = (name, kind) => {
    const n = String(name ?? '').trim(); if (!n) return Farm.FARM.animals[kind].name;
    if (n.length > Farm.FARM.nameMax || !/^[A-Za-z0-9 '.!-]+$/.test(n)) fail(400, `names are 1 to ${Farm.FARM.nameMax} letters or numbers`);
    return n;
  };
  const farmDone = (c, req, things) => {
    const got = []; looter = c.id;
    try { for (const { id, qty } of things) got.push({ def: id, qty, item: itemJson(giveStack(c.id, id, qty)) }); } finally { looter = null; }
    const was = skill(c.id, 'farming'); gatherUp(c.id, 'farming', req); settleFarm(c);
    return { ...farmJson(c), got, skill: skill(c.id, 'farming'), skill_up: skill(c.id, 'farming') > was };
  };
  // Roll back in place on error, so references handed out earlier stay valid.
  const restore = back => { for (const k of Object.keys(W)) delete W[k]; Object.assign(W, back); };
  const tx = f => args => { const snapshot = JSON.stringify(W); try { const r = f(args); for (const id of Object.keys(W.farms || {})) if (W.chars[id]) settleFarm(W.chars[id]); save(); return Promise.resolve(r); } catch (e) { restore(JSON.parse(snapshot)); return Promise.reject(e); } };
  const ser = id => W.servers.find(s => s.id === id);
  const twoHanded = base => I.BASE[base]?.kind === 'weapon' && I.WEAPON_TYPES[I.BASE[base].weaponType].hands === 2 && I.BASE[base].slot === 'main_hand';

  const impl = {
    server_list: () => ({ servers: W.servers.map(s => ({ ...s, population: s.id === W.seat?.server_id ? 1 : 0 })),
      config: { pvp_drop_bonus: RULES.pvpDropBonus, vendor_rate: RULES.vendorRate, max_level: RULES.maxLevel, group_size: RULES.groupSize,
                max_craft_skill: RULES.craftSkillMax, max_gather_skill: RULES.gatherSkillMax } }),
    join_server({ p_ruleset, p_server }) {
      const u = me();
      if (!['pve', 'pvp'].includes(p_ruleset)) fail(400, 'ruleset must be pve or pvp');
      const cur = W.seat && ser(W.seat.server_id);
      let s = (p_server && ser(p_server)?.ruleset === p_ruleset) ? ser(p_server) : pickServer(W.servers, p_ruleset, () => 0, cur);      // (its own world: there is always room)
      if (!s) { const n = Math.max(0, ...W.servers.filter(x => x.ruleset === p_ruleset).map(x => x.num)) + 1; s = { id: ++W.seq, ruleset: p_ruleset, num: n, name: (p_ruleset === 'pvp' ? 'PvP-' : 'PvE-') + n, capacity: RULES.capacity }; W.servers.push(s); }
      W.seat = { server_id: s.id, character_id: W.seat?.server_id === s.id ? W.seat.character_id : null, at: now() };
      ensureBots(s.id);
      return { server: { ...s, population: 1 }, characters: Object.values(W.chars).filter(c => c.user_id === u && c.server_id === s.id).map(charJson) };
    },
    leave_server() { W.seat = null; },
    heartbeat({ p_character, p_x, p_y, p_z, p_zone }) {
      const c = mine(p_character);
      if (!W.seat || W.seat.server_id !== c.server_id) fail(409, "join this character's server first");
      W.seat.at = now(); W.seat.character_id = c.id;
      c.pos = [p_x ?? c.pos[0], p_y ?? c.pos[1], p_z ?? c.pos[2]]; if (p_zone) c.zone = String(p_zone).slice(0, 40);
      return { ok: true, population: 1 };
    },
    create_character({ p_server, p_name, p_race, p_class }) {
      const u = me();
      if (!W.seat || W.seat.server_id !== p_server) fail(409, 'join the server first');
      if (!I.CLASS_GEAR[p_class]) fail(400, 'unknown class');
      if (!RACES.includes(p_race)) fail(400, 'unknown race');
      const name = String(p_name || '').trim();
      if (!/^[A-Za-z][A-Za-z' -]{1,15}$/.test(name)) fail(400, 'names are 2 to 16 letters (spaces, hyphens and apostrophes allowed)');
      if (Object.values(W.chars).filter(c => c.user_id === u && c.server_id === p_server).length >= RULES.maxCharsPerServer) fail(409, 'four characters per server is the limit');
      if (Object.values(W.chars).some(c => c.server_id === p_server && c.name.toLowerCase() === name.toLowerCase())) fail(409, 'that name is taken on this server');
      const c = makeChar(u, p_server, name, p_race, p_class);
      W.seat.character_id = c.id; W.seat.at = now();
      return impl.load_character({ p_character: c.id });
    },
    trade_opening({ p_character }) {
      const c = mine(p_character), i = W.items[W.equip[c.id]?.main_hand];
      if (!i || c.level > 3 || i.level !== 1 || !isWorn(i)) fail(409, 'nobody is waiting to trade');
      i.name = weaponName(c.race, i.base); i.stats = { [STAT[c.class]]: 1 };
      return { ok: true, item: itemJson(i) };
    },
    load_character({ p_character }) {
      const c = mine(p_character); const h = houseOf(c.id);
      const g = Object.values(W.groups).find(g => g.members.includes(c.id));
      return { character: charJson(c), items: items().filter(i => i.owner_id === c.id && ['bag', 'bank', 'equip', 'cart'].includes(i.container)).map(itemJson),
        equipment: { ...(W.equip[c.id] || {}) }, professions: Object.entries(W.profs[c.id] || {}).map(([prof, s]) => ({ prof, primary: I.PRIMARY.includes(prof), skill: s })),
        quests: Object.entries(W.quests[c.id] || {}).map(([quest, q]) => ({ quest, ...q })), unlocks: [...unlocksOf(c.id)],
        cooldowns: Object.fromEntries(Object.entries(c.cooldowns || {}).filter(([, at]) => at > now())),
        group: g ? groupJson(g) : null, house: houseJson(h, true), home: homeOut(c) };
    },
    move_item({ p_character, p_from, p_from_slot, p_to, p_to_slot }) {
      const c = mine(p_character);
      if (![p_from, p_to].every(x => x === 'bag' || x === 'bank' || x === 'cart')) fail(400, 'items move between bag, bank and cart (use equip_item for gear)');
      if (!(p_to_slot >= 0 && p_to_slot < (p_to === 'bag' ? bagSize(c.id) : p_to === 'cart' ? cartSize(c) : RULES.homeBankSlots))) fail(400, 'no such slot');
      if ((p_from === 'bank' || p_to === 'bank') && !homeHere(c) && !(p_from === 'bank' && p_from_slot >= RULES.homeBankSlots && p_to !== 'bank')) fail(409, 'your bank chest is at home: go up to your studio flat');
      const a = items().find(i => i.owner_id === c.id && i.container === p_from && i.slot === p_from_slot) || fail(404, 'nothing in that slot');
      const b = items().find(i => i.owner_id === c.id && i.container === p_to && i.slot === p_to_slot);
      Object.assign(a, { container: p_to, slot: p_to_slot }); if (b && b !== a) Object.assign(b, { container: p_from, slot: p_from_slot });
      return { ok: true, moved: a.id, swapped: b?.id ?? null };
    },
    equip_item({ p_character, p_item, p_gear_slot }) {
      const c = mine(p_character); const eq = W.equip[c.id] || (W.equip[c.id] = {});
      const i = W.items[p_item];
      if (!i || i.owner_id !== c.id || !['bag', 'bank'].includes(i.container)) fail(404, 'that item is not in your bag or bank');
      if (i.kind !== 'gear') fail(400, 'that is not something you can wear');
      if (i.level > c.level) fail(409, `you need level ${i.level} for that`);
      if (!I.canEquip(c.class, fromServer(i), p_gear_slot)) fail(409, 'your class cannot use that there');
      if (p_gear_slot === 'off_hand' && eq.main_hand && twoHanded(W.items[eq.main_hand].base)) fail(409, 'your main hand holds a two-handed weapon');
      const old = eq[p_gear_slot] ? W.items[eq[p_gear_slot]] : null;
      let off = null;
      if (p_gear_slot === 'main_hand' && twoHanded(i.base) && eq.off_hand) {
        off = W.items[eq.off_hand];
        let s = freeSlot(c.id); if (s == null && !old && i.container === 'bag') s = i.slot;
        if (s == null) fail(409, 'no room in your bag for your off-hand item');
        delete eq.off_hand; Object.assign(off, { container: 'bag', slot: s });
      }
      const from = { container: i.container, slot: i.slot };
      if (old) Object.assign(old, from);
      Object.assign(i, { container: 'equip', slot: null }); eq[p_gear_slot] = i.id;
      return { ok: true, equipped: i.id, gear_slot: p_gear_slot, unequipped: old?.id ?? null, off_hand_removed: off?.id ?? null };
    },
    unequip_item({ p_character, p_gear_slot }) {
      const c = mine(p_character); const eq = W.equip[c.id] || {};
      const i = eq[p_gear_slot] ? W.items[eq[p_gear_slot]] : fail(404, 'nothing worn there');
      const s = freeSlot(c.id); if (s == null) fail(409, 'your bag is full');
      delete eq[p_gear_slot]; Object.assign(i, { container: 'bag', slot: s });
      return { item: i.id, slot: s };
    },
    set_protected_slots({ p_character, p_slots }) {
      const c = mine(p_character); const s = [...new Set(p_slots)].sort((a, b) => a - b);
      if (!validProtected(s)) fail(400, 'pick exactly 6 different bag slots (0 to 24)');
      c.protected_slots = s; if (s.includes(c.goods_slot)) c.goods_slot = null;      // a slot is one of the six or the goods slot, never both
      return { protected_slots: s, goods_slot: c.goods_slot ?? null };
    },
    // The Bag of Holding On's seventh protected slot: keeps goods and materials through a PvP death, nothing else.
    set_goods_slot({ p_character, p_slot = null }) {
      const c = mine(p_character);
      if (p_slot != null) {
        if (!hasUnlock(c.id, BAG_UNLOCK)) fail(403, 'only the Bag of Holding On has a seventh protected slot');
        if (!(Number.isInteger(p_slot) && p_slot >= 0 && p_slot < bagSize(c.id))) fail(400, 'no such slot');
        if (c.protected_slots.includes(p_slot)) fail(409, 'that slot is already protected');
      }
      c.goods_slot = p_slot ?? null;
      return { goods_slot: c.goods_slot, protected_slots: c.protected_slots, bag_slots: bagSize(c.id) };
    },
    // One consumable off the stack; the server keeps the stack and its category's cooldown, the client applies the effect.
    use_consumable({ p_character, p_item }) {
      const c = mine(p_character); const i = W.items[p_item];
      if (!i || i.owner_id !== c.id || i.container !== 'bag') fail(404, 'that item is not in your bag');
      if (i.kind !== 'consumable') fail(400, 'that is not something you can use');
      const rule = consumableRule(i.def) || fail(400, 'that does nothing');
      const cds = c.cooldowns || (c.cooldowns = {});
      if ((cds[rule.category] || 0) > now()) fail(409, `not ready yet (${Math.ceil((cds[rule.category] - now()) / 1000)} s)`);
      const left = i.qty - 1;
      if (left <= 0) delete W.items[i.id]; else i.qty = left;
      const ready = now() + rule.cooldown_secs * 1000;
      if (rule.cooldown_secs > 0) cds[rule.category] = ready;
      return { def: i.def, effect: rule.effect, stat: rule.stat, potency: i.potency ?? null, category: rule.category, cooldown_secs: rule.cooldown_secs, duration_secs: rule.duration_secs,
        ready_at: new Date(ready).toISOString(), left: Math.max(left, 0) };
    },
    give_item({ p_character, p_item, p_to }) {
      const c = mine(p_character); const t = W.chars[p_to];
      if (!t || t.server_id !== c.server_id || t.id === c.id) fail(404, 'no such player here');
      const i = W.items[p_item]; if (!i || i.owner_id !== c.id || i.container !== 'bag') fail(404, 'that item is not in your bag');
      const s = freeSlot(t.id); if (s == null) fail(409, 'their bag is full');
      Object.assign(i, { owner_id: t.id, slot: s }); return { ok: true, slot: s };
    },
    sell_to_vendor({ p_character, p_item }) {
      const c = mine(p_character); const i = W.items[p_item];
      if (!i || i.owner_id !== c.id || i.container !== 'bag') fail(404, 'that item is not in your bag');
      const pay = vendorValue(i, c.race); delete W.items[i.id]; c.gold = Math.min(c.gold + pay, RULES.goldCap);
      const kept = (W.buyback ||= {})[c.id] = [{ item: { ...i }, secret: spores()[i.id], price: pay, sale: W.seq + 1, at: now() }, ...(W.buyback?.[c.id] || [])].filter(b => now() - b.at < 7 * 864e5).slice(0, 12);
      delete spores()[i.id]; if (!kept.length) delete W.buyback[c.id];
      W.sales.push({ id: ++W.seq, kind: 'vendor', seller_id: c.id, item: i.name, qty: i.qty, value: fairValue(i), price: pay, paid: pay, at: now() });
      return { paid: pay, gold: c.gold, buyback: true };
    },
    // Trading with an agent: the server's agent_trade and agent_deal, by js/agent-trade.js. (Another player needs the live server.)
    agent_trade({ p_character, p_agent }) { return agentTermsOf(agentCustomer(p_character, p_agent), p_agent); },
    agent_deal({ p_character, p_agent, p_items, p_gold = 0, p_want, p_key = null, p_pay = null }) {
      const c = mine(p_character), done = p_key && (W.agentDeals?.[c.id] || []).find(d => d.key === p_key);
      if (done) return { ...done.answer, again: true };
      agentCustomer(p_character, p_agent);
      const terms = agentTermsOf(c, p_agent), given = (p_items || []).map(({ id, qty }) => {
        const i = W.items[id];
        if (!i || i.owner_id !== c.id || i.container !== 'bag') fail(404, 'that item is not in your bag');
        if (!Number.isInteger(qty) || qty < 1 || qty > i.qty) fail(409, `you have ${i.qty} of ${i.name}`);
        return { i, qty };
      });
      if (new Set(given.map(g => g.i.id)).size !== given.length) fail(400, 'the same item twice');
      const want = p_want || [], r = agentAnswer(terms, { items: given.map(({ i, qty }) => ({ kind: i.kind, def: i.def, name: i.name, fair: fairValue({ ...i, qty }) })), gold: p_gold, want, purse: c.gold });
      if (!p_key || !r.ok) return r;
      if (p_pay !== r.pay) return { ...r, ok: false, code: 'changed' };
      for (const { i, qty } of given) if (qty === i.qty) { delete W.items[i.id]; delete spores()[i.id]; } else i.qty -= qty;
      const got = terms.stock.filter(s => want.includes(s.key)).map(s => s.item);
      for (const g of got) if (g.kind === 'gear') giveGear(c.id, g); else giveStack(c.id, g.def, g.qty);
      c.gold = Math.min(c.gold - p_gold + r.pay, RULES.goldCap);
      const answer = { ...r, done: true, gold: c.gold, paid: p_gold, got }, all = ((W.agentDeals ||= {})[c.id] ||= []);
      W.agentDeals[c.id] = [...all.filter(d => d.day === terms.day), { agent: p_agent, day: terms.day, key: p_key, out: r.pay, got: want, answer }];
      return answer;
    },
    // Crafting orders: the server's commission_* calls, by js/commission.js.
    commission_board({ p_character }) { return jobState(jobPlace(mine(p_character))); },
    commission_take({ p_character, p_key }) {
      const c = mine(p_character); if (!present(c.id)) fail(409, 'join the server first'); jobPlace(c);
      const t = Math.floor(now() / 1000), row = jobsOf(c).find(j => j.key === p_key), o = orderOf(c.server_id, p_key);
      if (row?.status === 'open' && row.due > t) return jobState(c);
      if (row?.status === 'done') fail(409, 'you have filled that order');
      if (!o || o.key !== p_key) fail(404, 'there is no such order');
      if (t < o.start || t >= o.end) fail(409, 'that order is no longer open');
      const s = skill(c.id, o.prof);
      if (s == null) fail(409, `needs ${o.prof}`);
      if (s < o.skill - COMMISSION.soon) fail(409, `needs skill ${o.skill}`);
      if (jobState(c).jobs.length >= COMMISSION.open) fail(409, 'five orders at a time');
      W.commissions[c.id] = [...jobsOf(c).filter(j => j !== row && (j.at || j.due * 1000) > now() - 2 * 864e5), { key: p_key, status: 'open', ord: o, due: t + COMMISSION.hold }];
      return jobState(c);
    },
    commission_drop({ p_character, p_key }) { const c = mine(p_character), row = jobsOf(c).find(j => j.key === p_key && j.status === 'open'); if (row) row.status = 'off'; return jobState(c); },
    commission_deliver({ p_character, p_key, p_items }) {
      const c = mine(p_character), row = jobsOf(c).find(j => j.key === p_key);
      if (!row) fail(404, 'you have not taken that order');
      if (row.status === 'done') return { ...row.answer, again: true };
      if (row.status !== 'open' || row.due * 1000 <= now()) fail(409, 'that order has run out');
      agentCustomer(p_character, 0);
      const o = row.ord, day = jobDay(c); if (day.left < 1 || day.gold_left < 1) fail(409, 'that is all the work they can pay for today: come back tomorrow');
      if (!Array.isArray(p_items) || !p_items.length || p_items.length > 12) fail(400, 'name what you hand over');
      let n = 0, worth = 0;
      const given = p_items.map(({ id, qty }) => {
        const i = W.items[id];
        if (!i || i.owner_id !== c.id || i.container !== 'bag') fail(404, 'that item is not in your bag');
        if (!Number.isInteger(qty) || qty < 1 || qty > i.qty) fail(409, `you have ${i.qty} of ${i.name}`);
        if (!orderFits({ ...o, quality: 0 }, { ...i, crafter: c.name }, c.name)) fail(409, `${i.name} is not what they asked for`);
        if (o.kind !== 'dish' && i.crafter !== c.name.slice(0, 24)) fail(409, 'it has to be your own work');
        if (!orderFits(o, i, c.name)) fail(409, 'they asked for better work than that');
        n += qty; worth += worthOf({ ...i, qty }); return { i, qty };
      });
      if (new Set(given.map(g => g.i.id)).size !== given.length) fail(400, 'the same item twice');
      if (n !== o.qty) fail(409, `they asked for ${o.qty}, not ${n}`);
      if (o.kind === 'dish') { const k = cookedOf(c); if ((k[o.item] || 0) < n) fail(409, 'it has to be your own cooking'); if (!(k[o.item] -= n)) delete k[o.item]; }
      const pay = payFor(o, worth), tip = tipFor(c.server_id, c.id, o, pay), xp = orderXp(o, c.level);
      for (const { i, qty } of given) if (qty === i.qty) delete W.items[i.id]; else i.qty -= qty;
      const s = skill(c.id, o.prof); let up = false;
      if (s != null && Math.random() < (o.prof === 'cooking' ? I.gatherSkillUpChance : I.craftSkillUpChance)(s, o.skill)) { W.profs[c.id][o.prof] = s + 1; up = true; }
      c.gold = Math.min(c.gold + pay + tip, RULES.goldCap); c.xp += xp; c.level = Math.max(c.level, levelForXp(c.xp));
      const answer = { done: true, key: p_key, pay, tip, xp, gold: c.gold, skill_up: up, skill: skill(c.id, o.prof) };
      Object.assign(row, { status: 'done', at: now(), day: dayOf(now()), paid: pay + tip, answer });
      return { ...answer, state: jobState(c) };
    },
    destroy_item({ p_character, p_item }) {
      const c = mine(p_character), i = W.items[p_item];
      if (!i || i.owner_id !== c.id || i.container !== 'bag') fail(404, 'that item is not in your bag');
      delete W.items[i.id]; delete spores()[i.id];
      return { destroyed: i.id, name: i.name, qty: i.qty };
    },
    buyback_list({ p_character }) {
      const c = mine(p_character);
      return { items: (W.buyback?.[c.id] || []).filter(b => now() - b.at < 7 * 864e5).map(b => ({ price: b.price, sold_at: new Date(b.at).toISOString(), item: itemJson(b.item) })) };
    },
    buy_back({ p_character, p_item }) {
      const c = mine(p_character), list = W.buyback?.[c.id] || [], b = list.find(x => x.item.id === p_item);
      if (!b || now() - b.at >= 7 * 864e5) fail(404, 'The shopkeeper no longer has that.');
      if (c.gold < b.price) fail(402, 'Not enough gold.');
      const held = items().some(i => i.owner_id === c.id && i.container === 'bag' && i.slot === b.item.slot), slot = !held && b.item.slot < bagSize(c) ? b.item.slot : freeSlot(c.id);
      if (slot == null) fail(409, 'Your bag is full.');
      W.buyback[c.id] = list.filter(x => x !== b); W.sales = W.sales.filter(s => s.id !== b.sale);
      const i = W.items[b.item.id] = { ...b.item, slot };
      if (b.secret) spores()[i.id] = b.secret;
      c.gold -= b.price; return { item: itemJson(i), paid: b.price, gold: c.gold };
    },
    buy_supplies({ p_character, p_def, p_qty }) {
      const c = mine(p_character); const m = I.MATERIALS[p_def];
      if (!m || m.source !== 'vendor') fail(404, 'suppliers do not sell that');
      if (!(p_qty >= 1 && p_qty <= 200)) fail(400, 'buy 1 to 200');
      const cost = m.fair * p_qty; if (c.gold < cost) fail(402, 'not enough gold');
      giveStack(c.id, p_def, p_qty); c.gold -= cost; return { paid: cost, gold: c.gold };
    },
    claim_loot({ p_character, p_drops, p_gold, p_xp }) {
      const c = mine(p_character);
      if (!present(c.id)) fail(409, 'join the server first');
      const b = lootBudget(c.level, (now() - c.loot_claimed_at) / 1000, ser(c.server_id).ruleset === 'pvp');
      const granted = [], refused = []; let epics = 0;
      looter = c.id;      // what this call grants is this character's loot (items.looted_by)
      try { for (const d of Array.isArray(p_drops) ? p_drops : []) {
        let why = granted.length >= b.items ? 'over the drop budget for this window' : null;
        try {
          if (!why && d.kind === 'gear') {
            const lvl = d.level | 0;
            const it = { type: 'gear', base: d.base, level: lvl, rarity: d.rarity, profile: d.profile, stats: d.stats || {} };
            if (d.rarity === 'masterwork' || !I.RARITY[d.rarity]) why = 'bad rarity';
            else if (['epic', 'legendary'].includes(d.rarity) && epics >= b.epics) why = 'over the epic budget for this window';
            else if (lvl < 1 || lvl > RULES.maxLevel) why = 'item level too high';
            else if (!NAME_RE.test(d.name || '')) why = 'bad name';
            else if (!I.BASE[d.base]) why = 'unknown base';
            else if (d.profile && !I.equippersOf(it).includes(d.profile)) why = 'profile class cannot use it';
            else why = I.statViolation(it);
            if (!why) {
              granted.push(itemJson(giveGear(c.id, { ...d, level: lvl })));
              if (['epic', 'legendary'].includes(d.rarity)) epics++;
            }
          } else if (!why && (d.kind === 'material' || d.kind === 'goods')) {
            const id = d.id || d.def; const m = I.MATERIALS[id];
            const qty = Math.min(Math.max(d.qty | 0 || 1, 1), RULES.maxPerDrop);
            if (d.kind === 'goods' ? !GOODS[id] : !m) why = 'unknown item';
            else if (m && (['vendor', 'craft'].includes(m.source) || m.use === 'reagent')) why = 'that does not drop';
            else if (m && ['forage', 'mycology'].includes(m.source)) why = 'mushrooms are picked (pick_mushroom), not looted';
            else if (m && m.source === 'fishing') why = 'fish are caught (catch_fish), not looted';
            else if (m && m.source === 'livestock') why = 'that comes from the animals in your yard (farm_collect), not looted';
            else if (m && m.source !== 'skinning' && I.GATHERING.includes(m.source) && (skill(c.id, m.source) ?? -1) < Math.max(0, I.gatherSkill(Math.max(1, m.tier)) - RULES.gatherSlack)) why = `needs ${m.source} ${I.gatherSkill(Math.max(1, m.tier))}`;
            if (!why) {
              giveStack(c.id, id, qty);
              if (m && I.GATHERING.includes(m.source)) gatherUp(c.id, m.source, I.gatherSkill(Math.max(1, m.tier)));
              granted.push({ kind: d.kind, id, qty });
            }
          } else if (!why) why = 'unknown kind';
        } catch (e) { why = e.message; }
        if (why) refused.push({ drop: d, why });
      } } finally { looter = null; }
      const gold = Math.min(Math.max(p_gold | 0, 0), b.gold), xp = Math.min(Math.max(p_xp | 0, 0), b.xp);
      c.gold = Math.min(c.gold + gold, RULES.goldCap); c.xp += xp; c.level = Math.max(c.level, levelForXp(c.xp)); c.loot_claimed_at = now();
      return { items: granted, refused, gold, xp, character: charJson(c) };
    },
    learn_profession({ p_character, p_prof }) {
      const c = mine(p_character); const p = W.profs[c.id] || (W.profs[c.id] = {});
      if (I.PRIMARY.includes(p_prof)) { for (const k of I.PRIMARY) if (k !== p_prof) delete p[k]; }
      else if (!I.SECONDARY.includes(p_prof)) fail(400, 'unknown profession');
      if (p[p_prof] == null) p[p_prof] = 0;
      return { professions: Object.entries(p).map(([prof, s]) => ({ prof, primary: I.PRIMARY.includes(prof), skill: s })) };
    },
    unlearn_profession({ p_character, p_prof }) { const c = mine(p_character); const had = skill(c.id, p_prof) != null; if (had) delete W.profs[c.id][p_prof]; return { ok: had }; },
    craft_item({ p_character, p_recipe, p_for_class }) {
      const c = mine(p_character); const r = I.RECIPE[p_recipe] || fail(404, 'unknown recipe');
      const s = skill(c.id, r.profession);
      if (s == null) fail(409, `needs ${r.profession}`);
      if (s < r.reqSkill) fail(409, `needs skill ${r.reqSkill}`);
      if (r.trade && now() - ((W.tradeAt ||= {})[c.id] || 0) < RULES.tradeSecs * 1000) fail(429, 'still filling the last order');
      for (const m of r.mats) takeStack(c.id, m.id, m.qty);
      const cooking = I.isCooking(r);         // no quality, and a gathering skill: 0..300 with the gathering skill-up
      const crafter = cooking ? { name: c.name, secondary: { cooking: s } } : { name: c.name, primary: r.profession, primarySkill: s };
      const out = I.craft(r, crafter, Math.random, { forClass: p_for_class || undefined });
      if (!out.ok) fail(409, out.reason);
      W.profs[c.id][r.profession] = cooking ? crafter.secondary.cooking : crafter.primarySkill;
      let made;
      if (r.trade || cooking) {               // a crate or a dish: onto its stack, or a new one
        made = giveStack(c.id, r.output.id, r.yields || 1);
        if (r.trade) W.tradeAt[c.id] = now(); else cookedOf(c)[r.output.id] = (cookedOf(c)[r.output.id] || 0) + (r.yields || 1);
      } else if (out.item.type === 'gear') {
        const d = toDrop(out.item);
        made = giveGear(c.id, { ...d, quality: out.quality, crafter: c.name.slice(0, 24) });
      } else {
        const slot = freeSlot(c.id); if (slot == null) fail(409, 'your bag is full');
        made = { id: ++W.seq, kind: 'consumable', def: out.item.id, name: out.item.name, level: r.level, rarity: out.item.rarity, qty: out.item.qty,
          quality: out.quality, crafter: c.name.slice(0, 24), potency: out.item.potency, stats: {}, owner_id: c.id, container: 'bag', slot };
        W.items[made.id] = made;
      }
      return { item: itemJson(made), quality: out.quality, skill_up: out.skillUp, skill: W.profs[c.id][r.profession] };
    },
    salvage_item({ p_character, p_item }) {
      const c = mine(p_character); const s = skill(c.id, 'salvaging');
      if (s == null) fail(409, 'learn salvaging first');
      const i = W.items[p_item]; if (!i || i.owner_id !== c.id || i.container !== 'bag') fail(404, 'that item is not in your bag');
      const src = i.kind === 'gear' ? fromServer(i) : i.kind === 'goods' ? { type: 'good', id: i.def, qty: i.qty } : null;
      if (!src) fail(409, 'cannot salvage that');
      const out = I.salvage(src, { skill: s, rng: Math.random });
      if (!out.ok) fail(409, out.reason);
      delete W.items[i.id];
      const mats = {};
      for (const m of out.mats) { giveStack(c.id, m.id, m.qty); mats[m.id] = (mats[m.id] || 0) + m.qty; }
      if (out.skillUp && s < RULES.gatherSkillMax) W.profs[c.id].salvaging = s + 1;
      return { mats, skill: W.profs[c.id].salvaging };
    },
    // One cast reeled in on the bite: the catch is rolled here (items.js fishOdds) and is the angler's own loot. The
    // free slot is asked for before the roll, whatever the roll would stack onto (see the SQL for why).
    catch_fish({ p_character, p_tier, p_water }) {
      const c = mine(p_character); const s = skill(c.id, 'fishing');
      if (!present(c.id)) fail(409, 'join the server first');
      if (s == null) fail(409, 'learn fishing first');
      if (!(Number.isInteger(p_tier) && p_tier >= 1 && p_tier <= 5)) fail(400, 'no such water');
      const req = I.gatherSkill(p_tier);
      if (s < req) fail(409, `needs fishing ${req}`);
      if (p_tier > I.tierOf(c.level) + 1) fail(409, 'that water is too wild for you');
      const casts = (W.fishAt ||= {});
      if (now() - (casts[c.id] || 0) < RULES.fishCastSecs * 1000) fail(429, 'your line is still out');
      if (freeSlot(c.id) == null) fail(409, 'your bag is full');
      const out = I.catchFish({ tier: p_tier, water: p_water, skill: s, rng: Math.random });
      let i;
      looter = c.id; try { i = giveStack(c.id, out.mat.id, 1); } finally { looter = null; }
      casts[c.id] = now();
      if (out.skillUp) W.profs[c.id].fishing = Math.min(RULES.gatherSkillMax, s + 1);
      return { item: itemJson(i), def: out.mat.id, cls: out.cls, skill: W.profs[c.id].fishing, skill_up: W.profs[c.id].fishing > s };
    },
    // ---- farming (js/farming.js; the contract is docs/FARMING.md): the farm_* of the farming migration, reason for reason
    farm_state: ({ p_character }) => farmJson(farmBegin(p_character, true)),
    farm_plant({ p_character, p_kind, p_slot, p_item }) {
      const c = farmBegin(p_character), p = Object.hasOwn(Farm.PLANTS, p_item) ? Farm.PLANTS[p_item] : fail(400, 'that does not grow');
      farmPlace(c, p_kind, p_slot);
      if (Farm.plotKind(p) !== p_kind) fail(409, p.kind === 'tree' ? 'a sapling goes in a tree hole' : 'that goes in a bed');
      if (skill(c.id, 'farming') < p.req) fail(409, `needs farming ${p.req}`);
      const f = farmOf(c); if (f.plots.some(x => x.kind === p_kind && x.slot === p_slot)) fail(409, 'something is already growing there');
      const took = farmTake(c, p.item);
      f.plots.push({ kind: p_kind, slot: p_slot, crop: p.crop, planted_at: now(), ready_at: now() + Farm.growMs(p), grown: false, watered: false, compost: false, rested_at: null });
      return { ...farmJson(c), took };
    },
    farm_water({ p_character, p_kind, p_slot }) {
      const c = farmBegin(p_character), p = farmPlot(c, p_kind, p_slot);
      if (p.ready_at <= now()) fail(409, 'it is ripe: there is nothing left to water');
      if (p.watered) fail(409, 'you have watered it already');
      p.watered = true; p.ready_at = Farm.wateredReady(p, now());
      return farmJson(c);
    },
    farm_compost({ p_character, p_kind, p_slot }) {
      const c = farmBegin(p_character), p = farmPlot(c, p_kind, p_slot);
      if (p.compost) fail(409, 'there is compost dug in already');
      const took = farmTake(c, 'farm_compost'); p.compost = true;
      return { ...farmJson(c), took };
    },
    farm_harvest({ p_character, p_kind, p_slot }) {
      const c = farmBegin(p_character), p = farmPlot(c, p_kind, p_slot), k = Farm.PLANT_OF[p.crop], f = farmOf(c);
      if (p.ready_at > now()) fail(409, 'it is not ripe yet');
      farmRoom(c, Farm.FARM.seedBack[k.kind] ? 2 : 1);
      const got = Farm.harvestOf(p, Math.random);
      if (k.kind === 'tree') Object.assign(p, { grown: true, watered: false, compost: false, planted_at: now(), ready_at: now() + Farm.regrowMs(k) });
      else f.plots.splice(f.plots.indexOf(p), 1);
      return farmDone(c, k.req, got);
    },
    farm_uproot({ p_character, p_kind, p_slot }) {
      const c = farmBegin(p_character), p = farmPlot(c, p_kind, p_slot), f = farmOf(c);
      f.plots.splice(f.plots.indexOf(p), 1); settleFarm(c);
      return farmJson(c);
    },
    farm_catch({ p_character, p_animal }) {
      const c = farmBegin(p_character), f = farmOf(c), K = Object.hasOwn(Farm.FARM.animals, p_animal) ? Farm.FARM.animals[p_animal] : fail(400, 'nobody keeps those');
      if (f.animals.some(a => a.state === 'led')) fail(409, 'you already lead an animal');
      if (now() - ((W.farmCatchAt ||= {})[c.id] || 0) < Farm.FARM.catchSecs * 1000) fail(429, 'the herd is still wary of you');
      const took = farmTake(c, 'livestock_lead');
      f.animals.push({ id: ++W.seq, kind: p_animal, name: K.name, state: 'led', slot: null, fed_until: null, ready_at: null, rested_at: null });
      W.farmCatchAt[c.id] = now();
      return { ...farmJson(c), took };
    },
    farm_house({ p_character, p_id, p_name }) {
      const c = farmBegin(p_character), a = farmAnimal(c, p_id, 'led'), slot = Farm.freeSlot(yardOf(c), farmOf(c), 'animal');
      if (slot < 0) fail(409, 'your pasture is full');
      Object.assign(a, { state: 'yard', slot, name: String(p_name ?? '').trim() ? farmName(p_name, a.kind) : a.name }, Farm.fedAt({ kind: a.kind, fed_until: 0, ready_at: null }, now()));
      return farmJson(c);
    },
    farm_feed({ p_character, p_id, p_item }) {
      const c = farmBegin(p_character), a = farmAnimal(c, p_id, 'yard');
      if (!Farm.isFeed(p_item)) fail(409, `${a.name} will not eat that`);
      const took = farmTake(c, p_item); Object.assign(a, Farm.fedAt(a, now()));
      return { ...farmJson(c), took };
    },
    farm_collect({ p_character, p_id }) {
      const c = farmBegin(p_character), a = farmAnimal(c, p_id, 'yard'), K = Farm.FARM.animals[a.kind];
      if (!Farm.animalState(a, now()).ready) fail(409, a.fed_until > now() ? `${a.name} has nothing for you yet` : `${a.name} is hungry`);
      farmRoom(c, 2);
      Object.assign(a, Farm.collectedAt(a, now()));
      const got = [{ id: K.makes, qty: K.qty[0] + Math.floor(Math.random() * (K.qty[1] - K.qty[0] + 1)) }];
      if (Math.random() < Farm.FARM.compostChance) got.push({ id: 'farm_compost', qty: 1 });
      return farmDone(c, 0, got);
    },
    farm_rename({ p_character, p_id, p_name }) { const c = farmBegin(p_character), a = farmAnimal(c, p_id); a.name = farmName(p_name, a.kind); return farmJson(c); },
    farm_release({ p_character, p_id }) { const c = farmBegin(p_character), a = farmAnimal(c, p_id), f = farmOf(c); f.animals.splice(f.animals.indexOf(a), 1); settleFarm(c); return farmJson(c); },
    // Anyone picks: the kind is rolled here and kept in the secrets, the item is the same for everyone.
    pick_mushroom({ p_character, p_tier }) {
      const c = mine(p_character);
      if (!present(c.id)) fail(409, 'join the server first');
      const picks = (W.mycoPicks ||= {});
      if (now() - (picks[c.id] || 0) < RULES.mycoPickSecs * 1000) fail(429, 'you are picking too fast');
      const tier = Math.min(Math.max(p_tier | 0 || 1, 1), I.tierOf(c.level) + 1, 5);
      const slot = freeSlot(c.id); if (slot == null) fail(409, 'your bag is full');
      const def = I.rollMushroomKind(tier, Math.random);
      const i = { id: ++W.seq, kind: 'material', def: I.UNIDENTIFIED, name: I.MATERIALS[I.UNIDENTIFIED].name, level: 1, rarity: 'common', qty: 1, stats: {}, owner_id: c.id, container: 'bag', slot, looted_by: c.id };
      W.items[i.id] = i; spores()[i.id] = def; picks[c.id] = now();
      return { item: itemJson(i) };
    },
    // A mycologist turns one into the real mushroom (topping up a bag stack of it when there is room) and learns.
    identify_mushroom({ p_character, p_item }) {
      const c = mine(p_character); const s = skill(c.id, 'mycology');
      if (s == null) fail(409, 'learn mycology first');
      const i = W.items[p_item]; if (!i || i.owner_id !== c.id || i.container !== 'bag') fail(404, 'that item is not in your bag');
      const def = i.def === I.UNIDENTIFIED ? spores()[i.id] : null;
      if (!def) fail(409, 'that is not an unidentified mushroom');
      const req = mycoReq(def);
      if (s < req) fail(409, `beyond your knowledge (needs mycology ${req})`);
      delete spores()[i.id];
      const into = items().find(x => x.owner_id === c.id && x.container === 'bag' && x.def === def && x.qty < maxQtyOf('material', def) && (x.looted_by || null) === (i.looted_by || null));
      let out;
      if (into) { into.qty += 1; delete W.items[i.id]; out = into; }
      else { Object.assign(i, { def, name: I.MATERIALS[def].name }); out = i; }
      gatherUp(c.id, 'mycology', req);
      return { item: itemJson(out), def, merged: !!into, skill: W.profs[c.id].mycology, req };
    },
    // A mycologist's eye on an unidentified mushroom in their own bag or bank or on any shop shelf.
    inspect_mushroom({ p_character, p_item }) {
      const c = mine(p_character); const s = skill(c.id, 'mycology');
      if (s == null) fail(409, 'learn mycology first');
      const i = W.items[p_item];
      const visible = i && ((i.owner_id === c.id && ['bag', 'bank'].includes(i.container)) || (i.container === 'shelf' && Object.values(W.listings).some(l => l.item_id === i.id)));
      if (!visible) fail(404, 'you cannot see that item');
      const def = i.def === I.UNIDENTIFIED ? spores()[i.id] : null;
      if (!def) fail(409, 'that is not an unidentified mushroom');
      const req = mycoReq(def);
      if (s < req) return { known: false, req };
      const m = I.MATERIALS[def];
      return { known: true, def, name: m.name, fair: m.fair, req, use: m.use };
    },
    invite_to_group({ p_character, p_target }) {
      const c = mine(p_character); const t = W.chars[p_target];
      if (!t || t.server_id !== c.server_id || t.id === c.id) fail(404, 'no such player here');
      if (Object.values(W.groups).some(g => g.members.includes(t.id))) fail(409, 'they are already in a group');
      let g = Object.values(W.groups).find(g => g.members.includes(c.id));
      if (!g) { g = { id: ++W.seq, server_id: c.server_id, leader_id: c.id, members: [c.id] }; W.groups[g.id] = g; }
      else if (g.leader_id !== c.id) fail(403, 'only the leader can invite');
      if (g.members.length >= RULES.groupSize) fail(409, 'the group is full');
      if (t.bot) g.members.push(t.id);      // bots say yes at once
      else W.invites.push({ group_id: g.id, character_id: t.id, from: c.name, expires_at: now() + 120000 });
      return { group: groupJson(g), invited: t.id };
    },
    my_invites({ p_character }) { const c = mine(p_character); return W.invites.filter(i => i.character_id === c.id && i.expires_at > now()); },
    accept_invite({ p_character, p_group }) {
      const c = mine(p_character); const g = W.groups[p_group];
      const inv = W.invites.find(i => i.group_id === p_group && i.character_id === c.id && i.expires_at > now());
      if (!g || !inv) fail(404, 'that invite has expired');
      if (Object.values(W.groups).some(x => x.members.includes(c.id))) fail(409, 'leave your group first');
      if (g.members.length >= RULES.groupSize) fail(409, 'the group is full');
      W.invites = W.invites.filter(i => i !== inv); g.members.push(c.id); return groupJson(g);
    },
    leave_group({ p_character, p_target }) {
      const c = mine(p_character); const who = p_target || c.id;
      const g = Object.values(W.groups).find(g => g.members.includes(who)) || fail(404, 'not in a group');
      if (who !== c.id && g.leader_id !== c.id) fail(403, 'only the leader can remove people');
      g.members = g.members.filter(m => m !== who);
      if (g.members.length <= 1 || g.members.every(m => W.chars[m]?.bot)) { delete W.groups[g.id]; return { dissolved: true }; }
      if (g.leader_id === who) g.leader_id = g.members[0];
      return groupJson(g);
    },
    accept_quest({ p_character, p_quest }) {
      const c = mine(p_character); const q = questDefs()[p_quest] || fail(404, 'unknown quest');
      const done = id => ((W.quests[c.id] || {})[id]?.times || 0) > 0;
      if (c.level < q.min_level) fail(409, `you need level ${q.min_level}`);
      if (q.race && q.race !== c.race) fail(409, 'that story is for another people');
      if (q.class && q.class !== c.class) fail(409, 'that story is for another class');
      if (q.repeat === 'daily' && c.level < RULES.maxLevel) fail(409, 'daily work opens at level 25');
      if (!q.prereqs.every(done) || (q.prereqs_any.length && !q.prereqs_any.some(done))) fail(409, 'finish the earlier chapters first');
      const qs = W.quests[c.id] || (W.quests[c.id] = {}); const p = qs[p_quest];
      if (p?.state === 'active') return { state: 'active', accepted_at: p.accepted_at };
      if (p?.state === 'done' && q.repeat === 'once') fail(409, 'you already did that one');
      if (p?.state === 'done' && q.repeat === 'daily' && new Date(p.completed_at).toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10)) fail(429, 'come back tomorrow');
      qs[p_quest] = { state: 'active', progress: {}, accepted_at: now(), completed_at: p?.completed_at ?? null, times: p?.times ?? 0 };
      return { state: 'active', quest: p_quest };
    },
    quest_progress_save({ p_character, p_quest, p_progress }) { const c = mine(p_character); const p = (W.quests[c.id] || {})[p_quest]; if (p?.state === 'active') p.progress = p_progress || {}; return { ok: !!p }; },
    turn_in_quest({ p_character, p_quest }) {
      const c = mine(p_character); const q = questDefs()[p_quest]; const p = (W.quests[c.id] || {})[p_quest];
      if (!q || p?.state !== 'active') fail(404, 'that quest is not active');
      if (now() - p.accepted_at < q.min_secs * 1000) fail(429, 'not done yet');
      const xp = WX.questPay((q.xp || 0) + (q.line_kind === 'leveling' ? WX.worldQuestXp({ minLevel: q.min_level, rewards: { xpPct: q.xp_pct } }, c.level) : questXp(q.xp_pct, c.level)));     // x xp_mult, as aotd.turn_in_quest
      // The rewards are minted here by items.js's rules (questReward, makeLegendary), as aotd.turn_in_quest does:
      // gear into the bag, story items and the legendaries that are not gear as unlocks, goods as stacks. A full
      // bag refuses the whole turn-in (the call rolls back), so nothing is half paid.
      const minted = [], unlocks = [];
      const mine_ = (W.unlocks || (W.unlocks = {}))[c.id] || (W.unlocks[c.id] = []);
      for (const t of q.reward_items || []) {
        const leg = LEGENDARIES[t];
        if (t.startsWith('qi_') || (leg && !leg.base)) { if (!mine_.includes(t)) mine_.push(t); unlocks.push(t); continue; }
        const it = leg ? I.makeLegendary(Math.random, { id: t, ...leg }, { cls: c.class }) : I.questReward(Math.random, t, { cls: c.class, level: c.level });
        if (it) minted.push(itemJson(giveGear(c.id, toDrop(it))));
      }
      for (const [id, n] of q.reward_goods || []) giveStack(c.id, id, n);
      Object.assign(p, { state: 'done', completed_at: now(), times: p.times + 1 });
      c.gold = Math.min(c.gold + q.gold, RULES.goldCap); c.xp += xp; c.level = Math.max(c.level, levelForXp(c.xp));
      return { gold: q.gold, xp, items: q.reward_items, minted, unlocks, goods: q.reward_goods || [], title: q.reward_title, character: charJson(c) };
    },
    list_houses({ p_server }) {
      ensureBots(p_server);     // the bots restock while you are away
      return Object.values(W.houses).filter(h => h.server_id === p_server).sort((a, b) => a.plot - b.plot).map(h => ({ id: h.id, plot: h.plot, name: h.name, owner: h.owner_name,
        owner_level: W.chars[h.character_id]?.level ?? 1,
        listings: Object.values(W.listings).filter(l => l.house_id === h.id).length, online: present(h.character_id) }));
    },
    // ---- property (the contract's RPCs; offline, settle_properties also takes p_now so tests can move the clock)
    list_properties({ p_server, p_city = null }) {
      ensureBots(p_server);
      const c = Object.values(W.chars).find(x => x.user_id === W.user && x.server_id === p_server);
      const cities = p_city ? [p_city] : CITY_IDS;
      const book = bookOf(p_server);
      return { server_id: p_server, city: p_city, rules: { ...PROPERTY, daySecs: ECON.daySecs },
        properties: [...cities.flatMap(id => buildCity(id).plots.map(plot => Prop.propJson(plot, Prop.rowOf(book, plot), c?.id ?? null))),
          ...(c && (!p_city || p_city === plotById(studioId(c.race, c.id))?.city) && homeOut(c) ? [homeOut(c)] : [])] };      // a studio flat: only its own character sees it
    },
    buy_property({ p_character, p_property }) {
      const { c, plot, book } = propCtx(p_character, p_property);
      const r = Prop.buy(book, plot, who(c), propNow(), houseOfChar(c)?.id ?? null); if (!r.ok) propFail(r.reason);
      c.gold -= r.cost; syncHouse(c);
      return { ok: true, property: propOut(c, plot), gold: c.gold, store: storeOf(c) };
    },
    buy_listed_property({ p_character, p_property, p_price }) {
      const { c, plot, book } = propCtx(p_character, p_property);
      const r = Prop.buyListed(book, plot, who(c), p_price, propNow(), houseOfChar(c)?.id ?? null); if (!r.ok) propFail(r.reason);
      c.gold -= r.cost; pay(r.payTo, r.cost); syncHouse(c);
      if (r.sellerOut) { const sh = Object.values(W.houses).find(x => x.character_id === r.sellerOut); if (sh) sh.property_id = null; }
      return { ok: true, paid: r.cost, property: propOut(c, plot), gold: c.gold, store: storeOf(c) };
    },
    sell_property({ p_character, p_property }) {
      const { c, plot, book } = propCtx(p_character, p_property);
      const r = Prop.sellToCity(book, plot, who(c)); if (!r.ok) propFail(r.reason);
      c.gold = Math.min(c.gold + r.gain, RULES.goldCap); syncHouse(c);
      return { ok: true, refund: r.gain, property: propOut(c, plot), gold: c.gold, store: storeOf(c) };
    },
    list_property_for_sale({ p_character, p_property, p_price = null }) {
      const { c, plot, book } = propCtx(p_character, p_property);
      const r = Prop.listForSale(book, plot, who(c), p_price); if (!r.ok) propFail(r.reason);
      return { ok: true, property: propOut(c, plot) };
    },
    set_property_mode({ p_character, p_property, p_mode, p_rent = null }) {
      const { c, plot, book } = propCtx(p_character, p_property);
      const r = Prop.setMode(book, plot, who(c), p_mode, p_rent, propNow(), houseOfChar(c)?.id ?? null); if (!r.ok) propFail(r.reason);
      syncHouse(c);
      return { ok: true, property: propOut(c, plot), gold: c.gold, store: storeOf(c) };
    },
    rent_property({ p_character, p_property, p_rent = null }) {
      const { c, plot, book } = propCtx(p_character, p_property);
      const r = Prop.rent(book, plot, who(c), propNow(), houseOfChar(c)?.id ?? null, p_rent); if (!r.ok) propFail(r.reason);
      c.gold -= r.cost; pay(r.payTo, r.cost); syncHouse(c);
      return { ok: true, paid: r.cost, property: propOut(c, plot), gold: c.gold, store: storeOf(c) };
    },
    leave_property({ p_character }) {
      const c = mine(p_character), book = bookOf(c.server_id);
      const r = Prop.leave(book, who(c)); if (!r.ok) propFail(r.reason);
      syncHouse(c);
      return { ok: true, property: propOut(c, plotById(r.row.id)), store: null };
    },
    give_notice({ p_character, p_property }) {
      const { c, plot, book } = propCtx(p_character, p_property);
      const r = Prop.giveNotice(book, plot, who(c), propNow()); if (!r.ok) propFail(r.reason);
      return { ok: true, property: propOut(c, plot) };
    },
    settle_properties({ p_character, p_now = null }) {
      const c = mine(p_character), book = bookOf(c.server_id);
      const r = Prop.settle(book, plotById, who(c), p_now ?? propNow(), { gold: c.gold });
      c.gold = Math.max(0, Math.min(c.gold + r.gold, RULES.goldCap)); syncHouse(c);
      return { gold: c.gold, delta: r.gold, rent_paid: r.rentPaid, rent_income: r.rentIncome, npc_income: r.npcIncome, tax: r.tax, lines: r.lines, evicted: r.evicted, repossessed: r.repossessed, store: storeOf(c) };
    },
    // Under the Floorboards (docs/MASSIVE-WORLD.md, open server asks): Auntie Brindle rents a character with no store
    // the cheapest vacant market stall, PROPERTY.starterDays real days of rent paid. Once per character.
    claim_starter_stall({ p_character }) {
      const c = mine(p_character), book = bookOf(c.server_id);
      if (starters()[c.id]) fail(409, 'Auntie Brindle has already given you a stall');
      if (who(c).home && !isStudio(who(c).home)) fail(409, 'you already have a store');      // a store in the studio flat moves to the stall
      const stall = buildCity('brindlemarket').plots.filter(p => p.tier === 'stall' && p.district === 'market' && !book.props[p.id]).sort((a, b) => a.rentDay - b.rentDay || a.id.localeCompare(b.id))[0] || fail(409, 'no market stall is free');
      const r = Prop.rent(book, stall, who(c), propNow(), houseOfChar(c)?.id ?? null, null, PROPERTY.starterDays); if (!r.ok) propFail(r.reason);
      starters()[c.id] = true; syncHouse(c);
      return { ok: true, paid: 0, days: PROPERTY.starterDays, property: propOut(c, stall), gold: c.gold, store: storeOf(c) };
    },
    claim_home({ p_character }) {
      const c = mine(p_character);
      const r = grantHome(c) || fail(409, 'your race has no capital to live in');
      return { ok: true, granted: r.granted, home: homeOut(c), property: homeOut(c), gold: c.gold, store: storeOf(c) };
    },
    list_shop({ p_house }) { const h = W.houses[p_house] || fail(404, 'no such house'); return houseJson(h, W.chars[h.character_id].user_id === W.user); },
    place_fixture({ p_character, p_kind, p_x, p_y, p_rot = 0 }) {
      const c = mine(p_character); const h = houseOf(c.id); const k = FIXTURE_KINDS[p_kind] || fail(400, 'unknown fixture');
      const nFix = Object.values(W.fixtures).filter(f => f.house_id === h.id).length;
      if (nFix >= RULES.maxFixtures) fail(409, 'the store is full of fixtures');
      if (isStudio(h.property_id) && nFix >= HOME.maxFixtures) fail(409, `your studio has room for ${HOME.maxFixtures} fixtures`);
      if (c.gold < k.cost) fail(402, 'not enough gold');
      const f = { id: ++W.seq, house_id: h.id, kind: p_kind, x: p_x, y: p_y, rot: p_rot };
      const bad = fixtureFits(h, f); if (bad) fail(409, bad);
      W.fixtures[f.id] = f; c.gold -= k.cost; return { ...f, gold: c.gold };
    },
    move_fixture({ p_character, p_fixture, p_x, p_y, p_rot }) {
      const c = mine(p_character); const h = houseOf(c.id); const f = W.fixtures[p_fixture];
      if (!f || f.house_id !== h.id) fail(404, 'no such fixture in your store');
      const moved = { ...f, x: p_x, y: p_y, rot: p_rot ?? f.rot }; const bad = fixtureFits(h, moved, f.id); if (bad) fail(409, bad);
      Object.assign(f, moved); return f;
    },
    remove_fixture({ p_character, p_fixture }) {
      const c = mine(p_character); const h = houseOf(c.id); const f = W.fixtures[p_fixture];
      if (!f || f.house_id !== h.id) fail(404, 'no such fixture in your store');
      if (Object.values(W.listings).some(l => l.fixture_id === f.id)) fail(409, 'take the items off it first');
      const refund = Math.floor(FIXTURE_KINDS[f.kind].cost / 2); delete W.fixtures[f.id]; c.gold += refund; return { ok: true, refund };
    },
    expand_house({ p_character }) {
      const c = mine(p_character); houseOf(c.id);
      fail(409, 'buy or rent a bigger building to grow your store');      // a store's floor is its building's (the server's rule)
    },
    list_item({ p_character, p_item, p_fixture, p_shelf_slot, p_price }) {
      const c = mine(p_character); const h = houseOf(c.id);
      if (!(p_price >= 1 && p_price <= 1e9)) fail(400, 'price must be 1 to 1,000,000,000');
      const i = W.items[p_item]; if (!i || i.owner_id !== c.id || !['bag', 'bank'].includes(i.container)) fail(404, 'that item is not in your bag or bank');
      const f = W.fixtures[p_fixture]; if (!f || f.house_id !== h.id) fail(404, 'no such fixture in your store');
      const k = FIXTURE_KINDS[f.kind];
      if (!(p_shelf_slot >= 0 && p_shelf_slot < k.slots)) fail(400, 'that fixture has no such shelf slot');
      if (k.accepts === 'none' || (k.accepts === 'gear' && i.kind !== 'gear') || (k.accepts === 'goods' && i.kind === 'gear')) fail(409, `${k.name} does not hold that`);
      if (Object.values(W.listings).some(l => l.fixture_id === f.id && l.shelf_slot === p_shelf_slot)) fail(409, 'that shelf slot is taken');
      Object.assign(i, { container: 'shelf', slot: null });
      const l = { id: ++W.seq, house_id: h.id, fixture_id: f.id, shelf_slot: p_shelf_slot, item_id: i.id, price: p_price, listed_at: now() };
      W.listings[l.id] = l; return l;
    },
    reprice({ p_character, p_listing, p_price }) {
      const c = mine(p_character); const h = houseOf(c.id); const l = W.listings[p_listing];
      if (!(p_price >= 1 && p_price <= 1e9)) fail(400, 'price must be 1 to 1,000,000,000');
      if (!l || l.house_id !== h.id) fail(404, 'no such listing in your store'); l.price = p_price; return { id: l.id, price: p_price };
    },
    unlist_item({ p_character, p_listing }) {
      const c = mine(p_character); const l = W.listings[p_listing];
      if (!l || W.houses[l.house_id].character_id !== c.id) fail(404, 'no such listing in your store');
      let where = 'bag', s = freeSlot(c.id);
      if (s == null) { where = 'bank'; const used = new Set(items().filter(i => i.owner_id === c.id && i.container === 'bank').map(i => i.slot)); s = freeBank(used); }
      if (s == null) fail(409, 'your bag and bank are both full');
      delete W.listings[l.id]; Object.assign(W.items[l.item_id], { container: where, slot: s }); return { item: l.item_id, container: where, slot: s };
    },
    buy_from_shop({ p_buyer, p_listing }) {
      const b = mine(p_buyer); const l = W.listings[p_listing] || fail(404, 'that item is already gone');
      const h = W.houses[l.house_id];
      if (h.character_id === b.id) fail(400, 'that is your own shelf');
      if (h.server_id !== b.server_id) fail(403, 'that shop is on another server');
      if (!present(b.id)) fail(409, 'join the server first');
      if (b.gold < l.price) fail(402, 'not enough gold');
      const s = freeSlot(b.id); if (s == null) fail(409, 'your bag is full');
      const seller = W.chars[h.character_id]; const i = W.items[l.item_id];
      b.gold -= l.price; seller.gold = Math.min(seller.gold + l.price, RULES.goldCap);
      delete W.listings[l.id]; Object.assign(i, { owner_id: b.id, container: 'bag', slot: s });
      W.sales.push({ id: ++W.seq, house_id: h.id, kind: 'player', seller_id: seller.id, buyer_id: b.id, item: i.name, qty: i.qty, value: fairValue(i), price: l.price, paid: l.price, self_looted: i.looted_by === seller.id, at: now() });
      return { item: itemJson(i), paid: l.price, gold: b.gold };
    },
    hire_staff({ p_character, p_role, p_name }) {
      const c = mine(p_character); const h = houseOf(c.id); const wage = STAFF_WAGES[p_role] || fail(400, 'unknown role');
      if (Object.values(W.staff).filter(s => s.house_id === h.id).length >= RULES.maxStaff) fail(409, 'eight staff is all the store can hold');
      if (c.gold < wage * 2) fail(402, 'not enough gold');
      const s = { id: ++W.seq, house_id: h.id, role: p_role, name: String(p_name || '').trim().slice(0, 24) || p_role[0].toUpperCase() + p_role.slice(1), wage };
      W.staff[s.id] = s; c.gold -= wage * 2; return s;
    },
    fire_staff({ p_character, p_staff }) { const c = mine(p_character); const h = houseOf(c.id); const s = W.staff[p_staff]; if (!s || s.house_id !== h.id) fail(404, 'no such employee'); delete W.staff[s.id]; return { ok: true }; },
    settle_shop({ p_character, p_listings }) {
      const c = mine(p_character); const h = houseOf(c.id);
      const cashiers = Object.values(W.staff).filter(s => s.house_id === h.id && s.role === 'cashier').length;
      const register = hasUnlock(c.id, REGISTER_UNLOCK);      // the Register of First Sale: a cashier that is always there, and its customers tip
      const n = cashiers + (present(c.id) ? 1 : 0) + (register ? 1 : 0); const interval = RULES.npcSaleSecs / Math.max(n, 1);
      const budget = npcBudget(cashiers, present(c.id), (now() - h.last_settled_at) / 1000, register);
      const sold = []; let income = 0;
      for (const id of (p_listings || []).slice(0, 200)) {
        if (sold.length >= budget) break;
        const l = W.listings[id]; if (!l || l.house_id !== h.id) continue;
        const i = W.items[l.item_id]; const paid = npcPaid(l.price, fairValue(i));
        const self = i.looted_by === c.id;
        W.sales.push({ id: ++W.seq, house_id: h.id, kind: 'npc', seller_id: c.id, item: i.name, qty: i.qty, value: fairValue(i), price: l.price, paid, self_looted: self, at: now() });
        delete W.listings[l.id]; delete W.items[i.id]; income += paid; sold.push({ listing: l.id, paid, self_looted: self });
      }
      h.last_settled_at = (sold.length < budget || budget === 0) ? now() : Math.min(now(), h.last_settled_at + sold.length * interval * 1000);
      const wages = Object.values(W.staff).filter(s => s.house_id === h.id).reduce((a, s) => a + s.wage, 0);
      const due = Math.floor(wages * Math.min((now() - h.wages_paid_at) / 1000, RULES.npcBacklogSecs) / 3600); h.wages_paid_at = now();
      let tips = 0;
      if (register && income > 0) {
        const today = new Date(now()).toISOString().slice(0, 10), tipped = h.tips_day === today ? h.tips_paid || 0 : 0;
        tips = registerTips(income, tipped); h.tips_day = today; h.tips_paid = tipped + tips;
      }
      c.gold = Math.max(0, Math.min(c.gold + income + tips, RULES.goldCap) - due);
      return { sold, income, tips, wages: due, gold: c.gold, budget };
    },
    report_kill({ p_killer, p_victim }) {
      const k = mine(p_killer); const v = W.chars[p_victim];
      const why = canReportKill({ ruleset: ser(k.server_id).ruleset, killer: { ...k, present: present(k.id) }, victim: v && { ...v, present: present(v.id) } });
      if (why) fail(why.includes('PvP') ? 403 : why.includes('just') || why === 'slow down' ? 429 : why.includes('such') ? 404 : 409, why);
      const corpse = { id: ++W.seq, server_id: k.server_id, victim_id: v.id, killer_id: k.id, victim: v.name, pos: [...v.pos], zone: v.zone,
        created_at: now(), killer_only_until: now() + RULES.killerOnlySecs * 1000, expires_at: now() + RULES.corpseSecs * 1000, kind: 'kill', owner_only: false, look: corpseLook(v) };
      W.corpses[corpse.id] = corpse;
      // the Bag of Holding On: its goods slot keeps a stack of goods or materials, and the insurer pays the killer a bounty on it
      const { dropped, insured } = corpseSplit(items().filter(i => i.owner_id === v.id && i.container === 'bag'), v.protected_slots, hasUnlock(v.id, BAG_UNLOCK) ? v.goods_slot ?? null : null);
      for (const i of dropped) Object.assign(i, { container: 'corpse', slot: null, corpse_id: corpse.id });
      const bounty = insured.reduce((s, i) => s + goodsSlotBounty(fairValue(i)), 0);
      v.last_killed_at = now(); v.deaths++; k.last_kill_at = now(); k.kills++; k.gold = Math.min(k.gold + bounty, RULES.goldCap);
      return { ...corpseJson(corpse), bounty };
    },
    spill_cart({ p_character }) {
      const c = mine(p_character);
      const inCart = items().filter(i => i.owner_id === c.id && i.container === 'cart');
      if (!inCart.length) return null;
      const corpse = { id: ++W.seq, server_id: c.server_id, victim_id: c.id, killer_id: null, victim: c.name, pos: [...c.pos], zone: c.zone,
        created_at: now(), killer_only_until: now(), expires_at: now() + RULES.corpseSecs * 1000, cart: true, kind: 'cart', owner_only: false, look: corpseLook(c) };
      W.corpses[corpse.id] = corpse;
      for (const i of inCart) Object.assign(i, { container: 'corpse', slot: null, corpse_id: corpse.id });
      return corpseJson(corpse);
    },
    // corpse runs: the SQL's report_death (the spot rule, the 10 s limit) and my_bodies (the Lost and Found first)
    report_death({ p_character, p_zone, p_x, p_z }) {
      const c = mine(p_character);
      if (!present(c.id)) fail(409, 'join the server first');
      if (c.last_death_at && now() - c.last_death_at < RULES.deathReportSecs * 1000) fail(429, 'slow down');
      const pvp = ser(c.server_id).ruleset === 'pvp';
      let zone = c.zone, x = c.pos[0], z = c.pos[2];
      const zoneOk = typeof p_zone === 'string' && (p_zone === 'town' || WX.ZONE[p_zone]);
      const half = p_zone === 'town' ? [300, 240] : [640, 640];
      if (zoneOk && Number.isFinite(p_x) && Number.isFinite(p_z) && Math.abs(p_x) <= half[0] && Math.abs(p_z) <= half[1]) {
        if (!pvp) { zone = p_zone; x = p_x; z = p_z; }
        else if (p_zone === c.zone && Math.hypot(p_x - c.pos[0], p_z - c.pos[2]) <= RULES.deathDriftM) { x = p_x; z = p_z; }
      }
      corpsesToBank(c.id);
      c.last_death_at = now(); c.deaths++;
      const { dropped } = corpseSplit(items().filter(i => i.owner_id === c.id && i.container === 'bag'), c.protected_slots, hasUnlock(c.id, BAG_UNLOCK) ? c.goods_slot ?? null : null);
      if (!dropped.length) return { corpse: null };
      const corpse = { id: ++W.seq, server_id: c.server_id, victim_id: c.id, killer_id: null, victim: c.name, pos: [x, 0, z], zone: zone || '',
        created_at: now(), killer_only_until: now(), expires_at: now() + (pvp ? RULES.corpseSecs : RULES.deathCorpseSecs) * 1000, kind: 'death', owner_only: !pvp, look: corpseLook(c) };
      W.corpses[corpse.id] = corpse;
      for (const i of dropped) Object.assign(i, { container: 'corpse', slot: null, corpse_id: corpse.id });
      return corpseJson(corpse);
    },
    my_bodies({ p_character }) {
      const c = mine(p_character);
      corpsesToBank(c.id);
      const live = k => k.expires_at > now() && items().some(i => i.corpse_id === k.id);
      const all = Object.values(W.corpses).filter(k => k.server_id === c.server_id && live(k));
      return { bodies: all.filter(k => k.victim_id === c.id).map(corpseJson),
        others: ser(c.server_id).ruleset === 'pvp' ? all.filter(k => k.victim_id !== c.id && k.zone === c.zone).map(corpseJson) : [],
        lost_found: items().filter(i => i.owner_id === c.id && i.container === 'bank' && i.slot >= RULES.homeBankSlots).sort((a, b) => a.slot - b.slot).map(itemJson) };
    },
    list_corpses({ p_server }) { return Object.values(W.corpses).filter(c => c.server_id === p_server && c.expires_at > now() && items().some(i => i.corpse_id === c.id)).map(corpseJson); },
    loot_corpse({ p_character, p_corpse, p_items }) {
      const c = mine(p_character); const corpse = W.corpses[p_corpse];
      const why = canLoot({ corpse, looterId: c.id }); if (why) fail(why.includes('gone') ? 404 : 403, why);
      if (corpse.server_id !== c.server_id) fail(403, 'that corpse is on another server');
      const taken = [];
      for (const i of items().filter(i => i.corpse_id === corpse.id && (!p_items || p_items.includes(i.id))).sort((a, b) => a.id - b.id)) {
        const s = freeSlot(c.id); if (s == null) break;
        Object.assign(i, { owner_id: c.id, container: 'bag', slot: s, corpse_id: null }); taken.push(itemJson(i));
      }
      return { taken, left: items().filter(i => i.corpse_id === corpse.id).length };
    },
  };

  function groupJson(g) { return { id: g.id, leader_id: g.leader_id, members: g.members.map(id => W.chars[id]).filter(Boolean).map(c => ({ id: c.id, name: c.name, class: c.class, level: c.level, online: present(c.id) })) }; }
  // the SQL's trigger corpse_look: the class, the race and what was worn when the body was made
  function corpseLook(c) {
    const gear = {};
    for (const [slot, id] of Object.entries(W.equip[c.id] || {})) { const i = W.items[id]; if (i) gear[slot] = { base: i.base, rarity: i.rarity, level: i.level, ...(i.rarity === 'legendary' ? { name: i.name } : {}) }; }
    return { class: c.class, race: c.race, bag: hasUnlock(c.id, BAG_UNLOCK), gear };
  }
  function corpseJson(c) { return { ...c, items: items().filter(i => i.corpse_id === c.id).map(itemJson) }; }
  // expired PvE bodies into the owner's bank (the SQL's corpses_to_bank): oldest first, what does not fit waits
  function corpsesToBank(victim) {
    let n = 0;
    for (const k of Object.values(W.corpses).filter(k => k.owner_only && k.victim_id === victim && k.expires_at <= now()).sort((a, b) => a.id - b.id)) {
      for (const i of items().filter(i => i.corpse_id === k.id).sort((a, b) => a.id - b.id)) {
        const used = new Set(items().filter(b => b.owner_id === victim && b.container === 'bank').map(b => b.slot));
        const s = freeBank(used);
        if (s == null) break;
        Object.assign(i, { owner_id: victim, container: 'bank', slot: s, corpse_id: null }); n++;
      }
      if (!items().some(i => i.corpse_id === k.id)) delete W.corpses[k.id];
    }
    return n;
  }

  function makeChar(user, server, name, race, cls, bot = false) {
    const c = { id: uid(), user_id: user, server_id: server, name, race, class: cls, level: 1, xp: 0, gold: 50, protected_slots: [0, 1, 2, 3, 4, 5],
      pos: [0, 0, 0], zone: race, kills: 0, deaths: 0, last_killed_at: null, last_kill_at: null, loot_claimed_at: now(), bot };
    W.chars[c.id] = c;
    const plots = new Set(Object.values(W.houses).filter(h => h.server_id === server).map(h => h.plot));
    let plot = 1; while (plots.has(plot)) plot++;
    const h = { id: ++W.seq, server_id: server, character_id: c.id, plot, name: `${name}'s Mart`, owner_name: name, grid_w: 12, grid_h: 10, last_settled_at: now(), wages_paid_at: now() };
    W.houses[h.id] = h;
    for (const st of starterLayout([h.grid_w, h.grid_h])) { const f = { id: ++W.seq, house_id: h.id, kind: NET_KIND[st.type], x: st.x, y: st.z, rot: 0 }; W.fixtures[f.id] = f; }   // one shelf and the till (shop.js starterLayout)
    const g = I.CLASS_GEAR[cls]; const eq = W.equip[c.id] = {};
    const wt = g.main_hand[0];
    const w = giveGear(c.id, { base: wt, name: 'Worn ' + wt.replace('_', ' ').replace(/\b\w/g, m => m.toUpperCase()), level: 1, rarity: 'common', profile: cls, stats: {} });
    Object.assign(w, { container: 'equip', slot: null }); eq.main_hand = w.id;
    const a = giveGear(c.id, { base: `${g.armor}_chest`, name: 'Work Apron', level: 1, rarity: 'common', profile: cls, stats: {} });
    Object.assign(a, { container: 'equip', slot: null }); eq.chest = a.id;
    giveStack(c.id, 'slime_jelly', 5);
    return c;
  }

  // Four neighbours with stocked shelves, so the street has somewhere to shop offline. Each keeps goods, an
  // alchemist's bottles, a tailor's cloth and a piece of gear in stock (the story sends you out to buy all of
  // those), prices one shelf for tourists, and restocks whenever the street is looked at (list_houses). Their
  // levels differ (two are level 10 or under: the Register chain buys from a low-level shopkeeper) and each has
  // one thing that has stood on its shelf for over a week (the Best Before chain buys the oldest stock).
  const BOTS = [['Grizelda', 'tuskling', 'butcher', 14], ['Pip', 'glimmerfae', 'greeter', 6], ['Cogsworth', 'brassborn', 'stocker', 22], ['Sella', 'mosskin', 'hexer', 9]];
  const OLD_STOCK_DAYS = 9;
  const BOT_STOCK = { goods: ['bat_wings', 'mushroom_caps', 'slime_jelly'], consumable: 4, cloth: 2, gear: 1, mushrooms: 2, fish: 2, dishes: 1, farm: 3, level: 7, skill: 250 };
  // The bots' buildings in Brindlemarket: each keeps its store on Merchant Row; Grizelda also has a small shop
  // listed for sale to players and Cogsworth a market stall to let (so both player-to-player deals exist offline).
  const BOT_PLOTS = (() => {
    const c = buildCity('brindlemarket');
    const row = c.plots.filter(p => p.street === 'merchant_row' && (p.tier === 'small' || p.tier === 'medium'));
    return { homes: row.slice(0, 4).map(p => p.id), let: c.plots.find(p => p.tier === 'stall' && p.district === 'market')?.id,
      sale: c.plots.find(p => p.tier === 'small' && p.district === 'old_town')?.id };
  })();
  function botHome(server, c, h, i) {
    const book = bookOf(server), id = BOT_PLOTS.homes[i];
    if (!id || Object.values(book.props).some(r => r.occupant_id === c.id)) return;
    const plot = plotById(id);
    book.props[id] = { ...Prop.cityRow(plot), mode: 'owner', owner_id: c.id, owner_name: c.name, occupant_id: c.id, occupant_name: c.name, house_id: h.id, tenant_since: 0 };
    h.property_id = id;
    if (i === 2 && BOT_PLOTS.let) book.props[BOT_PLOTS.let] = { ...Prop.cityRow(plotById(BOT_PLOTS.let)), mode: 'player_rent', owner_id: c.id, owner_name: c.name, asking_rent: 66 };
    if (i === 0 && BOT_PLOTS.sale) { const p = plotById(BOT_PLOTS.sale); book.props[p.id] = { ...Prop.cityRow(p), mode: 'empty', owner_id: c.id, owner_name: c.name, asking_price: Math.round(p.price * 1.15 / 50) * 50 }; }
  }
  function ensureBots(server) {
    if (!ser(server)) return;
    for (const [name, race, cls, level] of BOTS) {
      let c = Object.values(W.chars).find(x => x.bot && x.server_id === server && x.name === name);
      if (!c) { c = makeChar('bot', server, name, race, cls, true); c.gold = 500; }
      c.level = level;
      const h = Object.values(W.houses).find(h => h.character_id === c.id);
      botHome(server, c, h, BOTS.findIndex(b => b[0] === name));
      const fixtures = () => Object.values(W.fixtures).filter(f => f.house_id === h.id);
      for (const [kind, x, y] of [['shelf', 6, 2], ['armor_rack', 2, 5], ['endcap', 6, 5]]) {
        if (!fixtures().some(f => f.kind === kind && f.x === x && f.y === y)) { const f = { id: ++W.seq, house_id: h.id, kind, x, y, rot: 0 }; W.fixtures[f.id] = f; }
      }
      const listed = () => Object.values(W.listings).filter(l => l.house_id === h.id).map(l => ({ l, i: W.items[l.item_id] }));
      const freeSlot = accepts => {
        for (const f of fixtures()) {
          const k = FIXTURE_KINDS[f.kind];
          if (!k.slots || !(k.accepts === 'any' || k.accepts === accepts)) continue;
          for (let s = 0; s < k.slots; s++) if (!Object.values(W.listings).some(l => l.fixture_id === f.id && l.shelf_slot === s)) return [f.id, s];
        }
        return null;
      };
      const shelve = (row, accepts, mult = 1.2) => {
        const at = freeSlot(accepts); if (!at) return false;
        const i = { id: ++W.seq, level: 1, rarity: 'common', qty: 1, stats: {}, ...row, owner_id: c.id, container: 'shelf', slot: null };
        W.items[i.id] = i;
        const l = { id: ++W.seq, house_id: h.id, fixture_id: at[0], shelf_slot: at[1], item_id: i.id, price: Math.max(1, Math.round(fairValue(i) * mult)), listed_at: now() };
        W.listings[l.id] = l; return true;
      };
      const craft = (prof, pick) => {
        const recs = I.RECIPES.filter(r => r.profession === prof && r.level === BOT_STOCK.level && pick(r));
        const out = recs.length ? I.craft(recs[Math.floor(Math.random() * recs.length)], { name, primary: prof, primarySkill: BOT_STOCK.skill }, Math.random) : null;
        return out?.ok ? out : null;
      };
      const gearRow = (it, quality) => ({ ...toDrop(it), quality: quality ?? null, crafter: quality ? name : null });
      for (const g of BOT_STOCK.goods) if (!listed().some(x => x.i.def === g)) shelve({ kind: 'goods', def: g, name: GOODS[g].name, qty: 3 }, 'goods');
      for (let k = listed().filter(x => x.i.kind === 'consumable' && !I.DISHES[x.i.def]).length; k < BOT_STOCK.consumable; k++) {
        const out = craft('alchemist', r => r.output.kind === 'consumable'); if (!out) break;
        if (!shelve({ kind: 'consumable', def: out.item.id, name: out.item.name, level: BOT_STOCK.level, rarity: out.item.rarity, qty: 1, quality: out.quality, crafter: name, potency: out.item.potency }, 'goods')) break;
      }
      for (let k = listed().filter(x => x.i.kind === 'gear' && x.i.quality && x.i.base.startsWith('cloth_')).length; k < BOT_STOCK.cloth; k++) {
        const out = craft('tailor', r => r.output.kind === 'gear' && r.output.base.startsWith('cloth_')); if (!out) break;
        if (!shelve(gearRow(out.item, out.quality), 'gear')) break;
      }
      for (let k = listed().filter(x => x.i.kind === 'gear' && !(x.i.quality && x.i.base.startsWith('cloth_'))).length; k < BOT_STOCK.gear; k++) {
        if (!shelve(gearRow(I.makeItem(Math.random, { level: BOT_STOCK.level, rarity: 'uncommon' })), 'gear')) break;
      }
      // a basket of wild mushrooms nobody has identified (Mycology): the kind goes in the secrets, as pick_mushroom does
      for (let k = listed().filter(x => x.i.def === I.UNIDENTIFIED).length; k < BOT_STOCK.mushrooms; k++) {
        if (!shelve({ kind: 'material', def: I.UNIDENTIFIED, name: I.MATERIALS[I.UNIDENTIFIED].name, looted_by: c.id }, 'goods', 1 + Math.random())) break;
        spores()[W.seq - 1] = I.rollMushroomKind(I.tierOf(level), Math.random);    // shelve made the item (seq - 1), then its listing
      }
      // the catch of the day and something to eat, from the shopkeeper's own level band
      const tier = I.tierOf(level), dishes = Object.values(I.DISHES).filter(d => d.tier === tier);
      for (let k = listed().filter(x => I.isFish(x.i.def)).length; k < BOT_STOCK.fish; k++) {
        const def = I.fishOf(tier, k % 2 ? 'lake' : 'river');
        if (!shelve({ kind: 'material', def, name: I.MATERIALS[def].name, qty: 2, looted_by: c.id }, 'goods')) break;
      }
      for (let k = listed().filter(x => I.DISHES[x.i.def]).length; k < BOT_STOCK.dishes; k++) {
        const d = dishes[Math.floor(Math.random() * dishes.length)];
        if (!shelve({ kind: 'consumable', def: d.id, name: d.name, ...defOf(d.id).row }, 'goods')) break;
      }
      for (const it of farmStock(tier, Math.random).slice(listed().filter(x => I.isFarmGood(x.i.def)).length, BOT_STOCK.farm)) if (!shelve({ kind: 'material', def: it.id, name: it.name, qty: it.qty, looted_by: c.id }, 'goods')) break;      // off the farms
      if (!listed().some(x => x.l.price >= fairValue(x.i) * 1.5)) {       // the tourist shelf: one thing well over fair
        const x = listed().find(y => y.i.kind === 'goods');
        if (x) x.l.price = Math.max(2, Math.ceil(fairValue(x.i) * 1.7));
      }
      if (!listed().some(x => now() - listedAt(x.l) > 7 * 86400000)) {     // the old stock: something nobody has bought in over a week
        const x = listed().filter(y => y.l.price < fairValue(y.i) * 1.5).sort((a, b) => (b.i.kind === 'goods') - (a.i.kind === 'goods') || a.l.price - b.l.price)[0] || listed()[0];
        if (x) x.l.listed_at = now() - OLD_STOCK_DAYS * 86400000;
      }
    }
  }

  function bcChannel(topic, meta) {
    const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(topic) : null;
    const anyFns = []; const peers = new Map();
    const emitPresence = () => anyFns.forEach(f => f('presence', Object.fromEntries([[meta.c, [meta]], ...[...peers].map(([k, v]) => [k, [v.meta]])])));
    if (bc) bc.onmessage = ({ data }) => {
      if (!data || data.c === meta.c) return;
      if (data.ev === '__hello' || data.ev === '__here') { const isNew = !peers.has(data.c); peers.set(data.c, { meta: data.meta, at: Date.now() }); if (data.ev === '__hello') bc.postMessage({ ev: '__here', c: meta.c, meta }); if (isNew) emitPresence(); return; }
      if (data.ev === '__bye') { peers.delete(data.c); emitPresence(); return; }
      anyFns.forEach(f => f(data.ev, data.p));
    };
    bc?.postMessage({ ev: '__hello', c: meta.c, meta });
    const beat = setInterval(() => {
      bc?.postMessage({ ev: '__here', c: meta.c, meta });
      let gone = false; for (const [k, v] of peers) if (Date.now() - v.at > 10000) { peers.delete(k); gone = true; }
      if (gone) emitPresence();
    }, 3000);
    return channelApi({
      send: (ev, p) => bc?.postMessage({ ev, c: meta.c, p }),
      onAny: f => anyFns.push(f),
      members: () => [meta, ...[...peers.values()].map(v => v.meta)],
      close: () => { clearInterval(beat); bc?.postMessage({ ev: '__bye', c: meta.c }); bc?.close(); },
    }, meta);
  }

  const call = (fn, args = {}) => {
    const f = impl[fn]; if (!f) return Promise.reject(new NetError(404, `no such call ${fn}`));
    return tx(f)(args);
  };
  return api(call, {
    mode: 'offline',
    moveFixture: (c, f, x, y, rot) => call('move_fixture', { p_character: c, p_fixture: f, p_x: x, p_y: y, p_rot: rot }),
    async signIn() { if (!W.user) { W.user = uid(); save(); } return { id: W.user, is_anonymous: true }; },
    async signOut() { W.user = null; save(); },
    openServerChannel: (serverId, meta) => bcChannel(`aotd:server:${serverId}`, meta),
    openHouseChannel: (houseId, meta) => bcChannel(`aotd:house:${houseId}`, meta),
    openGroupChannel: (groupId, meta) => bcChannel(`aotd:group:${groupId}`, meta),
    resetOffline() { restore(freshWorld()); save(); },
    _world: () => W,
  });
}

// The server's quest rows (aotd.quests), built from story.js (questlines: chapters, legendary chains) and
// world.js (QUESTS: leveling, economy, repeatables and level-25 dailies). tools/gen-backend-seed.mjs writes
// exactly these rows into the migration, and offline mode plays them, so the two can never disagree.
// World quests pay xp_pct = their QUEST_XP_PCT of the player's level (0 for repeatable/daily work) and carry their
// goods as reward_goods [[id, qty]]; they have no race/class limits; the next quest of a hub's chain
// names the one before it. A walk or a message (visit, talk) may be over sooner than a minute.
export function questRows(S, W) {
  const rows = [];
  for (const l of S.ALL_QUESTLINES) rows.push({ id: l.id, title: l.title, line_kind: l.kind, min_level: Array.isArray(l.level) ? l.level[0] : (l.level || 1),
    race: l.race || null, class: l.class || null, prereqs: l.prereqs || [], prereqs_any: l.prereqsAny || [], gold: l.rewards?.gold || 0,
    xp: 0, xp_pct: l.rewards?.xpPct || 0, reward_items: l.rewards?.items || [], reward_goods: [], reward_title: l.rewards?.title || null,
    repeat: 'once', min_secs: 60 * Math.max(1, (l.steps || []).length) });
  for (const q of W.QUESTS) {
    const repeat = q.daily ? 'daily' : q.repeatable ? 'repeatable' : 'once';
    rows.push({ id: q.id, title: q.was || q.title, line_kind: repeat !== 'once' ? repeat : q.siege ? 'siege' : 'leveling', min_level: Math.max(1, Math.min(RULES.maxLevel, q.minLevel || q.level || 1)),
      race: null, class: null, prereqs: q.prereqs || [], prereqs_any: [], gold: q.rewards.gold || 0,
      xp: 0, xp_pct: q.rewards.xpPct || 0,
      reward_items: [], reward_goods: (q.rewards.goods || []).map(([id, n]) => [id, n]), reward_title: null, repeat, min_secs: q.type === 'visit' || q.type === 'talk' ? 10 : 60 });
  }
  const seen = new Set();
  for (const r of rows) { if (seen.has(r.id)) throw new Error(`quest id ${r.id} is used twice (story.js and world.js)`); seen.add(r.id); }
  return rows;
}
// Quest rows for offline mode, loaded lazily so the game does not pay for story.js until it plays quests.
let QUESTS = null;
export async function loadQuestDefs() {
  if (QUESTS) return QUESTS;
  const [S, Wm, { SIEGE_QUESTS }] = await Promise.all([import('./story.js'), import('./world.js'), import('./siege/story.js')]);
  QUESTS = Object.fromEntries(questRows(S, { ...Wm, QUESTS: [...Wm.QUESTS, ...SIEGE_QUESTS] }).map(r => [r.id, r]));
  return QUESTS;
}
function questDefs() { if (!QUESTS) throw new NetError(503, 'call loadQuestDefs() first'); return QUESTS; }

const AGENT_SERVERS = [{ id: 3, ruleset: 'pve', num: 101, name: 'PvE-A1', capacity: RULES.capacity, agents: true }, { id: 4, ruleset: 'pvp', num: 101, name: 'PvP-A1', capacity: RULES.capacity, agents: true }];      // seq starts at 10: these two are free in every world
function freshWorld() {
  return {
    v: 2, seq: 10, user: null, seat: null,
    servers: [{ id: 1, ruleset: 'pve', num: 1, name: 'PvE-1', capacity: RULES.capacity }, { id: 2, ruleset: 'pvp', num: 1, name: 'PvP-1', capacity: RULES.capacity }],
    chars: {}, items: {}, equip: {}, profs: {}, quests: {}, houses: {}, fixtures: {}, listings: {}, staff: {}, sales: [], corpses: {}, groups: {}, invites: [],
  };
}

// ---------------------------------------------------------------------------------------------------
// Adapter for js/online.js (module-level calls). Every function returns undefined unless a backend is
// configured and answering, which keeps online.js on its own offline path.
// ---------------------------------------------------------------------------------------------------
const A = { net: null, server: null, char: null, chan: null, beat: 0, peers: new Map(), posCbs: new Set() };

export async function init(opts = {}) {
  const cfg = readConfig(opts);
  if (!cfg) return false;
  try { A.net = await onlineNet(cfg); await A.net.signIn(); return true; }
  catch (e) { console.warn('[aotd] backend unavailable:', e.message); A.net = null; return false; }
}

export async function joinServer(o = {}) {
  if (!A.net) return undefined;
  const r = await A.net.joinServer(o.ruleset || o.mode || 'pve');
  A.server = r.server;
  const name = String(o.name || '');
  let c = r.characters.find(x => x.name.toLowerCase() === name.toLowerCase()) || null;
  if (!c && name) c = (await A.net.createCharacter(r.server.id, name, o.race || 'hearthfolk', o.cls || o.classId || 'bouncer')).character;
  A.char = c;
  if (c) {
    clearInterval(A.beat);
    const beat = () => A.net.heartbeat(c.id, A.lastPos || c.pos || [0, 0, 0], A.lastZone || null).catch(e => console.warn('[aotd] heartbeat', e.message));
    beat(); A.beat = setInterval(beat, 15000);
    A.chan?.close();
    A.chan = A.net.openServerChannel(r.server.id, { c: c.id, n: c.name, cls: c.class, race: c.race, lvl: c.level });
    A.chan.on('pos', m => { A.peers.set(m.c, { ...A.peers.get(m.c), ...m, at: Date.now() }); emitPositions(); });
    A.chan.on('presence', state => {
      for (const [id, [meta]] of Object.entries(state)) if (id !== c.id) A.peers.set(id, { ...A.peers.get(id), name: meta.n, cls: meta.cls, at: Date.now() });
      for (const id of [...A.peers.keys()]) if (!state[id]) A.peers.delete(id);
      emitPositions();
    });
  }
  return { ...r.server, server: r.server, character: c };
}
function emitPositions() {
  const list = [...A.peers.entries()].filter(([, p]) => p.x != null).map(([id, p]) => ({ id, name: p.name || '?', cls: p.cls, x: p.x, z: p.z, face: p.f || 0, zone: p.zone || 'town' }));
  for (const cb of A.posCbs) { try { cb(list); } catch (e) { console.error(e); } }
}
export async function loadCharacter() {
  if (!A.net || !A.char) return undefined;
  return A.net.loadCharacter(A.char.id);
}
export async function listShops() {
  if (!A.net || !A.server) return undefined;
  const houses = (await A.net.listHouses(A.server.id)).filter(h => h.owner_id !== A.char?.id && h.listings > 0).slice(0, 8);
  const out = [];
  for (const h of houses) {
    const s = await A.net.listShop(h.id);
    out.push({ ownerId: h.id, name: h.owner, listings: s.listings.map(l => ({ id: l.id, price: l.price, item: fromServer(l.item) })) });
  }
  return out;
}
export async function buyFromShop({ listingId } = {}) {
  if (!A.net || !A.char) return undefined;
  try { const r = await A.net.buyFromShop(A.char.id, listingId); return { ok: true, item: fromServer(r.item), price: r.paid }; }
  catch (e) { return { ok: false, reason: e.message }; }
}
export function sendPosition(p = {}) {
  if (!A.chan) return undefined;
  A.lastPos = [p.x || 0, p.y || 0, p.z || 0]; A.lastZone = p.zone || null;
  A.chan.sendPos({ x: p.x, y: p.y || 0, z: p.z, f: p.face ?? p.f ?? 0, a: p.anim ?? p.a ?? 0, zone: p.zone });
  return true;
}
export function onPositions(cb) { A.posCbs.add(cb); return () => A.posCbs.delete(cb); }
