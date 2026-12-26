// What the siege endgame drops, and what the lanyards buy (docs/SIEGE.md). Everything is made by items.js makeItem at level 25,
// so it passes the same gear check as any other drop; only the odds and the names are this file's.
//   siegeDrops(e, { rng, cls, ruleset, bonus }) -> [items] | null (null: not a siege monster, use the usual tables)
//   MERCHANT_STOCK [{ id, item, cost }], buyWithLanyards(G, offerId)      SIEGE_NODES: what grows in the Understock, for depths.js
import * as I from '../items.js';
import { rng as seeded, hashStr } from '../rng.js';
import { takeFromBag } from '../crafting.js';
import { addItem, cloneBag } from '../bag.js';
import { CURRENCY, SIEGE_LEVEL, WINGS } from './data.js';

// ---- Tables. gear: the chance of a piece (over 1: that many for certain, and the rest as a chance); the others: rarity weights.
const T = (gear, uncommon, rare, epic, legendary) => ({ gear, odds: { uncommon, rare, epic, legendary } });
// Up in the zones: by what it is.
export const ZONE_LOOT = {
  raider: T(0.06, 55, 38, 7, 0), normal: T(0.14, 50, 42, 8, 0), guard: T(0.2, 42, 47, 11, 0), champion: T(0.85, 25, 53, 22, 0),
  roams: T(2.5, 0, 38, 55, 7), lord: T(2.5, 0, 42, 52, 6),
};
// Down in the Understock: by the wing's tier. A boss's order in its wing shifts weight from rare to legendary (ORDER).
export const WING_LOOT = {
  1: { normal: T(0.16, 40, 48, 12, 0), champion: T(0.9, 15, 55, 30, 0), boss: T(2.5, 0, 32, 58, 10) },
  2: { normal: T(0.18, 30, 52, 18, 0), champion: T(0.95, 5, 55, 39, 1), boss: T(2.7, 0, 22, 63, 15) },
  3: { normal: T(0.2, 18, 55, 26.5, 0.5), champion: T(1, 0, 48, 50, 2), boss: T(3, 0, 12, 66, 22) },
  5: { normal: T(0.24, 5, 53, 40, 2), champion: T(1.2, 0, 30, 63, 7), boss: T(3.5, 0, 0, 64, 36) },
};
export const END_LOOT = { legendary: 3, more: T(3, 0, 0, 55, 45) };
const ORDER = 3;                                    // points a step
// Lanyards: [from, to], every monster of the Understock (and none above it).
export const LANYARDS = { normal: [1, 3], champion: [5, 5], boss: { 1: 15, 2: 20, 3: 27, 5: 38 }, order: 3, end: 60 };
// What each wing is full of: its monsters drop it and its nodes give it. Head Office has a little of everything.
export const WING_MATS = { dock: ['understock_steel', 'understock_shelfwood'], sun: ['understock_skylight'], fungal: ['understock_sporesilk', 'understock_damphide'], astral: ['understock_stardust'], bone: ['understock_bone'], office: ['understock_goldleaf'] };
const ALL_MATS = Object.values(WING_MATS).flat();

// The bosses' own pieces: [base, name]. An epic or legendary off that boss takes one of these when the class it is for can use it.
export const NAMED = {
  siege_lord_broiler: [['mace', "Lord Broiler's Tongs"], ['shield', 'The Oven Door Itself'], ['plate_hands', 'Mitts of the Flashpoint']],
  siege_lord_greens: [['great_weapon', 'The Prize-Winning Hoe'], ['leather_chest', "Grand Greengrocer's Apron"], ['relic', 'Thumb on the Scale']],
  siege_lord_bestby: [['staff', "Baroness Bestbefore's Walking Stick"], ['cloth_head', 'Veil of the Second Date'], ['neck', 'Pearls Past Their Prime']],
  siege_lord_freezer: [['sword', "Count Coldcut's Slicer"], ['mail_chest', 'Hauberk of Sliced Winter'], ['ring', 'Signet of the Cold Counter']],
  sb_rotisserie: [['staff', 'The Spit'], ['leather_shoulders', 'Self-Basting Shoulderpads']], sb_forge_wyrm: [['plate_chest', 'Nine Hundred Degree Breastplate'], ['trinket', 'Knob That Goes Past Max']],
  sg_nobody_ordered: [['drum', 'Hollow Gourd of the Unordered'], ['leather_legs', 'Trousers of the Allotment']], sg_aphid_prime: [['dagger', 'Greenfly Proboscis'], ['ring', 'Ring of Honeydew']],
  bb_bulk_bones: [['mace', 'One Scoop'], ['plate_legs', 'Greaves Sold by Weight']], bb_final_rook: [['bow', 'Ninety Percent Off'], ['cloth_shoulders', 'Mantle of the Final Reduction']],
  ef_glacier_grudge: [['wand', 'A Grudge, Frozen'], ['mail_feet', 'Treads of a Metre a Year']], ef_bigger_yeti: [['great_weapon', 'Bigger Axe'], ['mail_shoulders', 'Mantle of the Bigger Yeti']],
  ud_boss_load: [['shield', 'Load-Bearing Shield'], ['thrown', 'Things Off the Top Shelf']], ud_boss_inward: [['sword', 'The Pen It Ate'], ['trinket', 'Signed-For Slip']],
  ud_boss_noon: [['wand', 'Twelve on the Dot'], ['leather_head', 'Cap Without a Shadow']], ud_boss_tannoy: [['horn', 'The Tannoy Itself'], ['mail_head', 'Coif of the Announcement']], ud_boss_fluorescent: [['sword', 'The Tube of Saint Fluorescent'], ['cloth_chest', 'Robe of the Flickering Saint']],
  ud_boss_drain: [['relic', 'What It Kept'], ['cloth_feet', 'Slippers of the Wet Floor']], ud_boss_swine: [['great_weapon', 'The Tusk That Found It'], ['plate_waist', 'Girdle of the Swine']], ud_boss_underfloor: [['tome', "Grandmother's Recipe Book"], ['mail_hands', 'Knitted by Grandmother Underfloor']],
  ud_boss_astrologer: [['tome', 'Your Week Ahead'], ['neck', 'Pendant of Poor Compatibility']], ud_boss_eclipse: [['staff', 'The Handle of the Eclipse'], ['leather_hands', 'Gloves of Total Darkness']], ud_boss_gap: [['dagger', 'Something From the Gap'], ['ring', 'The Other Sock, as a Ring']],
  ud_boss_refused: [['mace', 'Store Credit'], ['plate_shoulders', 'Pauldrons, Non-Refundable']], ud_boss_calcium: [['great_weapon', "Calcium's Own Femur"], ['plate_head', 'Hard Hat, Extra Hard']], ud_boss_returns: [['staff', 'Proof of Purchase'], ['neck', "The Keeper's Thirty Days"]],
  uo_boss_liquidation: [['great_weapon', 'Everything Must Go'], ['plate_chest', 'Breastplate of the Vice President'], ['wand', 'Slightly Reduced Wand']],
  uo_boss_losses: [['dagger', 'Acceptable Loss'], ['cloth_head', 'Forecast of the Director'], ['bow', 'The Margin of Error']],
  uo_boss_board: [['mace', 'The Casting Vote'], ['trinket', 'Any Other Business'], ['mail_chest', 'Hauberk of the Quorum']],
  uo_end_founder: [['sword', 'The Ribbon-Cutter'], ['mace', 'The First Hammer in the First Shelf'], ['great_weapon', 'We Never Close'], ['dagger', 'The Letter Opener'], ['staff', 'The Pole for the Top Shelf'], ['wand', 'The Pen That Signed the Lease'],
    ['bow', 'The Longest Queue'], ['lute', 'The Tune the Shop Plays'], ['shield', 'The Sign That Says Open'], ['tome', 'The First Ledger'], ['relic', 'The First Coin Ever Taken'], ['neck', "The Founder's Own Lanyard"], ['ring', 'The Ring of the First Till'], ['trinket', 'The Loyalty Card']],
};

const span = (r, [a, b]) => a + Math.floor(r() * (b - a + 1));
const rounded = (r, x) => Math.floor(x) + (r() < x - Math.floor(x) ? 1 : 0);      // 2.4 is 2, and 3 four times in ten
function rarityOf(r, odds) { let x = r() * Object.values(odds).reduce((s, v) => s + v, 0); for (const k in odds) if ((x -= odds[k]) < 0) return k; return Object.keys(odds).reverse().find(k => odds[k] > 0); }
const usable = (cls, base) => !cls || I.equippersOf(I.BASE[base]).includes(cls);

function piece(r, rarity, cls, named) {
  if (rarity === 'epic' || rarity === 'legendary') {
    const own = (named || []).filter(([base]) => usable(cls, base));
    if (own.length && r() < 0.6) { const [base, name] = own[Math.floor(r() * own.length)]; return I.makeItem(r, { base, level: SIEGE_LEVEL, rarity, profile: cls, name }); }
  }
  const fits = cls ? I.BASES.filter(b => usable(cls, b.id)) : I.BASES;
  return I.makeItem(r, { base: fits[Math.floor(r() * fits.length)].id, level: SIEGE_LEVEL, rarity, profile: cls });
}

/** The table a monster drops from: { gear, odds }. */
export function lootTable(def, champion = def.rank === 'champion') {
  if (!def.wing) return ZONE_LOOT[def.lord ? 'lord' : def.roams ? 'roams' : def.raider ? 'raider' : champion ? 'champion' : def.guard ? 'guard' : 'normal'];
  if (def.endBoss) return END_LOOT.more;
  const t = WING_LOOT[WINGS[def.wing].tier][def.rank === 'boss' ? 'boss' : champion ? 'champion' : 'normal'];
  if (def.rank !== 'boss') return t;
  const up = ORDER * ((def.order || 1) - 1), from = t.odds.rare >= up ? 'rare' : 'epic';
  return { gear: t.gear, odds: { ...t.odds, [from]: t.odds[from] - up, legendary: t.odds.legendary + up } };
}

// e: the fallen monster (fight.js makeMonster: e.def, e.champion). cls: whose loot it is; six pieces in ten are for that class.
// bonus: what the held keeps add to the lanyards, a share (0.2: a fifth more) or rules.js bonusFor's answer.
export function siegeDrops(e, { rng: r = Math.random, cls = null, ruleset = 'pve', bonus = 0 } = {}) {
  const def = e?.def;
  if (!def?.siege) return null;
  if (e.noLoot) return [];
  const champion = !!e.champion || def.rank === 'champion', rank = def.rank === 'boss' ? 'boss' : champion ? 'champion' : 'normal';
  const table = lootTable(def, champion), pvp = ruleset === 'pvp' ? I.PVP.dropMult : 1, extra = typeof bonus === 'number' ? bonus : bonus?.lanyards || 0;
  const out = [], mats = [], give = (id, n) => { if (n > 0) mats.push(I.makeMat(id, n)); }, forWhom = () => (r() < 0.6 ? cls : null);
  if (def.endBoss) for (let i = 0; i < END_LOOT.legendary; i++) out.push(piece(r, 'legendary', i ? forWhom() : cls, NAMED[def.id]));      // one of them is always for you
  for (let n = rounded(r, table.gear * pvp); n > 0; n--) out.push(piece(r, rarityOf(r, table.odds), forWhom(), NAMED[def.id]));
  if (def.wing) {
    const tier = WINGS[def.wing].tier, L = LANYARDS;
    give(CURRENCY.id, rounded(r, (def.endBoss ? L.end : rank === 'boss' ? L.boss[tier] + L.order * ((def.order || 1) - 1) : span(r, L[rank])) * (1 + extra)));
    const own = def.wing === 'office' && r() < 0.6 ? ALL_MATS : WING_MATS[def.wing], some = () => own[Math.floor(r() * own.length)];
    if (rank === 'normal') { if (r() < 0.12 * pvp) give(some(), 1); }
    else if (rank === 'champion') { if (r() < 0.75 * pvp) give(some(), span(r, [1, 2])); }
    else { give(some(), span(r, [2, 4])); give(some(), span(r, [1, 3])); }
    if (def.endBoss) give('understock_ink', span(r, [2, 3])); else if (def.wing === 'office' && rank === 'boss' && r() < 0.3) give('understock_ink', 1);
  }
  mats.push(...I.rollLoot({ monsterLevel: SIEGE_LEVEL, monsterRank: rank, ruleset, rng: r }).mats);      // cloth, dust, essence and crystals as from any monster
  return [...out, ...I.mergeMats(mats)];
}

// ---- What can be gathered down there. mat is what it gives (items.js gather), prof and tier what it asks: Mining or Herbalism 240.
export const SIEGE_NODES = [
  { kind: 'ore', prof: 'mining', tier: 5, wing: 'dock', mat: 'understock_steel', name: 'Unstamped Steel' },
  { kind: 'ore', prof: 'mining', tier: 5, wing: 'sun', mat: 'understock_skylight', name: 'Bottled Skylight' },
  { kind: 'herb', prof: 'herbalism', tier: 5, wing: 'fungal', mat: 'understock_sporesilk', name: 'Sporesilk' },
  { kind: 'ore', prof: 'mining', tier: 5, wing: 'astral', mat: 'understock_stardust', name: 'Loose Stardust' },
  { kind: 'ore', prof: 'mining', tier: 5, wing: 'bone', mat: 'understock_bone', name: 'Catalogued Bone' },
  { kind: 'ore', prof: 'mining', tier: 5, wing: 'office', mat: 'understock_goldleaf', name: 'Executive Gold Leaf' },
];

// ---- The merchant (depths.js: Odile, Lost Property). Always the same goods with the same numbers: each is rolled from its own id.
const COST = { weapon: 60, chest: 50, small: 40, legendary: 120 };
const gear = (id, rarity, base, profile, name, cost) => ({ id, cost, item: { ...I.makeItem(seeded(hashStr('lost property:' + id)), { base, level: SIEGE_LEVEL, rarity, profile, name }), uid: 'lost_' + id } });
const goods = (mat, qty, cost) => ({ id: mat, cost, item: { ...I.makeMat(mat, qty), uid: 'lost_' + mat } });
function drink(id, qty, cost) {      // as an alchemist's best (items.js craft at quality 100)
  const c = I.CONSUMABLES[id], potency = Math.round((c.base + c.per * SIEGE_LEVEL) * I.QUALITY[100].mult);
  return { id, cost, item: { uid: 'lost_' + id, type: 'consumable', id, name: c.name, level: SIEGE_LEVEL, effect: c.effect, stat: c.stat || null, potency, quality: 100, crafted: true, crafter: 'Lost Property', qty, rarity: 'masterwork', fair: 90, tradable: true, bound: false } };
}
export const MERCHANT_STOCK = [
  gear('bouncer_mace', 'epic', 'mace', 'bouncer', 'Unclaimed Night Stick', COST.weapon),
  gear('butcher_cleaver', 'epic', 'great_weapon', 'butcher', 'Unclaimed Cleaver, Large', COST.weapon),
  gear('lead_sword', 'epic', 'sword', 'shift_lead', "Shift Lead's Letter Opener", COST.weapon),
  gear('shoplifter_dagger', 'epic', 'dagger', 'shoplifter', 'Confiscated Box Cutter', COST.weapon),
  gear('stocker_bow', 'epic', 'bow', 'stocker', 'Bow Left on a Bus', COST.weapon),
  gear('greeter_lute', 'epic', 'lute', 'greeter', 'Lute, Owner Unknown', COST.weapon),
  gear('mender_relic', 'epic', 'relic', 'mender', 'Somebody\'s Lucky Tooth', COST.weapon),
  gear('wrangler_pole', 'epic', 'great_weapon', 'wrangler', 'Trolley Pole, Bent', COST.weapon),
  gear('hexer_staff', 'epic', 'staff', 'hexer', 'Umbrella Without Its Umbrella', COST.weapon),
  gear('auditor_wand', 'epic', 'wand', 'auditor', 'Red Pen of the Missing Auditor', COST.weapon),
  gear('plate_chest', 'epic', 'plate_chest', 'bouncer', 'Breastplate, One Careful Owner', COST.chest),
  gear('plate_legs', 'epic', 'plate_legs', 'shift_lead', 'Greaves From the Lost Box', COST.chest),
  gear('mail_chest', 'epic', 'mail_chest', 'wrangler', 'Hauberk With Somebody\'s Name In', COST.chest),
  gear('leather_chest', 'epic', 'leather_chest', 'shoplifter', 'Vest With Extra Pockets', COST.chest),
  gear('cloth_chest', 'epic', 'cloth_chest', 'hexer', 'Smock, Unlabelled', COST.chest),
  gear('ring_strong', 'epic', 'ring', 'butcher', 'Ring Found in the Sink', COST.small),
  gear('ring_clever', 'epic', 'ring', 'mender', 'Ring Found in a Pie', COST.small),
  gear('legend_neck_might', 'legendary', 'neck', 'butcher', 'The Lanyard Nobody Came Back For', COST.legendary),
  gear('legend_neck_quick', 'legendary', 'neck', 'stocker', 'The Lanyard Still Warm', COST.legendary),
  gear('legend_trinket_mind', 'legendary', 'trinket', 'hexer', 'Glasses That Are Not Yours', COST.legendary),
  gear('legend_trinket_kind', 'legendary', 'trinket', 'mender', 'A Single Mitten, Blessed', COST.legendary),
  drink('healing_tonic', 5, 8), drink('vigor_elixir', 5, 10), drink('pepper_bomb', 5, 10),
  goods('understock_goldleaf', 1, 12), goods('clearance_crystal', 2, 6),
];

/** Offline: a purchase from the bag's lanyards. Online js/siege/net.js buy(offer) asks the server. -> { ok, reason?, item? } */
export function buyWithLanyards(G, offerId) {
  const offer = MERCHANT_STOCK.find(o => o.id === offerId), bag = G?.char?.bag;
  if (!offer || !bag) return { ok: false, reason: 'no such offer' };
  const have = bag.slots.reduce((n, s) => n + (s?.id === CURRENCY.id ? s.qty || 1 : 0), 0);
  if (have < offer.cost) return { ok: false, reason: `needs ${offer.cost} ${CURRENCY.plural}` };
  const item = () => ({ ...offer.item, ...(offer.item.stats ? { stats: { ...offer.item.stats } } : {}) });
  const after = cloneBag(bag); takeFromBag(after, CURRENCY.id, offer.cost);      // room once the lanyards are gone: asked before they are
  if (!addItem(after, item())) return { ok: false, reason: 'bag full' };
  takeFromBag(bag, CURRENCY.id, offer.cost);
  const got = { ...item(), uid: 'lost' + Math.floor((G.r || Math.random)() * 2 ** 32).toString(36) + (have % 97) };
  if (G.give) G.give(got); else addItem(bag, got);
  return { ok: true, item: got };
}
