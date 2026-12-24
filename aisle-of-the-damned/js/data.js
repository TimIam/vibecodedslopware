// Static game data for the client: rarities, races, class gear rules, goods, fixtures, zone 1 monsters,
// and a fallback loot generator. Pure, no DOM. Ids follow docs/SHARED-IDS.md.
// When js/items.js and js/world.js exist, main.js prefers their generators and tables.
import { rng, hashStr } from './rng.js';
import { WORLD_GOODS } from './world.js';

// items.js (loot, stats, crafting) plugs in here when it loads; until then the fallbacks below are used.
export let ITEMS = null;
export function setItemsModule(mod) { ITEMS = mod || null; }

export const RARITIES = [
  { id: 'poor', name: 'Poor', color: '#9d9d9d', mult: 0.6, weight: 22 },
  { id: 'common', name: 'Common', color: '#ffffff', mult: 1.0, weight: 40 },
  { id: 'uncommon', name: 'Uncommon', color: '#1eff00', mult: 1.6, weight: 24 },
  { id: 'rare', name: 'Rare', color: '#0070dd', mult: 2.4, weight: 10 },
  { id: 'epic', name: 'Epic', color: '#a335ee', mult: 3.6, weight: 3.5 },
  { id: 'legendary', name: 'Legendary', color: '#ff8000', mult: 6.0, weight: 0.5 },
  { id: 'masterwork', name: 'Masterwork', color: '#e6cc80', mult: 4.5, weight: 0 },
];
export const RARITY = Object.fromEntries(RARITIES.map(r => [r.id, r]));
export const MAX_LEVEL = 25;
export const GROUP_SIZE = 6;
export const VENDOR_RATE = 0.15;
export const PVP_LOOT = { dropMult: 1.3, rarityBump: 0.25 };

export const RACES = {
  hearthfolk: { name: 'Hearthfolk', blurb: 'Humans of the market towns.', home: 'The Breadbasket Vale', tint: '#e0b080' },
  mosskin: { name: 'Mosskin', blurb: 'Fungal folk, patient and damp.', home: 'Sporewood', tint: '#8fb860' },
  brassborn: { name: 'Brassborn', blurb: 'Clockwork dwarves who tick when they think.', home: 'The Cogspire Mountains', tint: '#c9a040' },
  tuskling: { name: 'Tuskling', blurb: 'Boar-folk of the open steppe.', home: 'The Rootlands Steppe', tint: '#a07060' },
  glimmerfae: { name: 'Glimmerfae', blurb: 'Small fae who glow when they lie.', home: 'The Lanternmere Isles', tint: '#c0a0ff' },
};

// Armour type, primary stats and weapon slots per class (docs/SHARED-IDS.md).
export const CLASS_GEAR = {
  bouncer: { armor: 'plate', stats: ['str', 'sta'], weapons: ['main_hand', 'off_hand'] },
  butcher: { armor: 'plate', stats: ['str', 'sta'], weapons: ['main_hand'] },
  shift_lead: { armor: 'plate', stats: ['str', 'wis'], weapons: ['main_hand', 'off_hand'] },
  shoplifter: { armor: 'leather', stats: ['agi'], weapons: ['main_hand', 'off_hand'] },
  stocker: { armor: 'leather', stats: ['agi'], weapons: ['main_hand', 'ranged'] },
  greeter: { armor: 'leather', stats: ['wis', 'cha'], weapons: ['main_hand', 'instrument'] },
  mender: { armor: 'mail', stats: ['wis'], weapons: ['main_hand', 'off_hand'] },
  wrangler: { armor: 'mail', stats: ['agi', 'wis'], weapons: ['main_hand', 'ranged'] },
  hexer: { armor: 'cloth', stats: ['int'], weapons: ['main_hand', 'off_hand'] },
  auditor: { armor: 'cloth', stats: ['int'], weapons: ['main_hand', 'off_hand'] },
};
export const ARMOR_SLOTS = ['head', 'shoulders', 'chest', 'hands', 'waist', 'legs', 'feet'];
export const JEWEL_SLOTS = ['neck', 'ring_1', 'ring_2', 'trinket'];
export const WEAPON_SLOTS = ['main_hand', 'off_hand', 'ranged', 'instrument'];
export const ALL_SLOTS = [...ARMOR_SLOTS, ...JEWEL_SLOTS, ...WEAPON_SLOTS];
export function slotsForClass(cls) { if (ITEMS?.slotsForClass) { try { return ITEMS.slotsForClass(cls); } catch { } }
  return [...ARMOR_SLOTS, ...JEWEL_SLOTS, ...WEAPON_SLOTS.filter(w => CLASS_GEAR[cls]?.weapons.includes(w))]; }
export const STAT_NAMES = { str: 'Strength', agi: 'Agility', int: 'Intellect', wis: 'Wisdom', cha: 'Charisma', sta: 'Stamina', armor: 'Armor', attack_power: 'Attack Power', spell_power: 'Spell Power', healing_power: 'Healing Power', crit: 'Crit', haste: 'Haste', resist_cc: 'CC Resist' };

// Goods: shop stock. `fair` is the hidden fair price customers judge against.
// `sticker` is what the label printer suggests (off by a fixed per-good amount; the ledger learns the truth).
export const GOODS = {
  slime_jelly: { name: 'Slime Jelly', model: 'good_slime_jelly', fair: 12, kind: 'chilled', color: '#7bd64f' },
  bat_wings: { name: 'Bat Wings', model: 'good_bat_wings', fair: 18, kind: 'chilled', color: '#5b4a6e' },
  mushroom_caps: { name: 'Mushroom Caps', model: 'good_mushroom_caps', fair: 10, kind: 'produce', color: '#c89a6a' },
  bone_meal: { name: 'Bone Meal', model: 'good_bone_meal', fair: 15, kind: 'dry', color: '#e8dcc0' },
  ecto_soda: { name: 'Ectoplasm Soda', model: 'good_ecto_soda', fair: 25, kind: 'chilled', color: '#6ff0d8' },
  dragon_pepper: { name: 'Dragon Pepper', model: 'good_dragon_pepper', fair: 40, kind: 'produce', color: '#e0392b' },
  mimic_teeth: { name: 'Mimic Teeth', model: 'good_mimic_teeth', fair: 60, kind: 'dry', color: '#f4f0e6' },
};
// The world's other goods (js/world.js WORLD_GOODS): same ids and fair prices, a stand-in model per fixture kind.
const KIND_MODEL = { chilled: 'good_ecto_soda', produce: 'good_mushroom_caps', dry: 'good_bone_meal' };
const KIND_COLOR = { chilled: '#8fd8e8', produce: '#d0a060', dry: '#d8ccb0' };
for (const [id, g] of Object.entries(WORLD_GOODS)) {
  if (!GOODS[id]) GOODS[id] = { name: g.name, model: KIND_MODEL[g.kind] || 'good_bone_meal', fair: g.fair, kind: g.kind, color: KIND_COLOR[g.kind] || '#ccc' };
}
for (const [id, g] of Object.entries(GOODS)) {
  const r = rng(hashStr(id));
  g.id = id;
  g.sticker = Math.max(1, Math.round(g.fair * (0.7 + r() * 0.6)));
}

const SLOT_NOUNS = {
  head: 'Hairnet', shoulders: 'Shoulder Pads', chest: 'Apron', hands: 'Oven Mitts', waist: 'Tool Belt', legs: 'Slacks', feet: 'Clogs',
  neck: 'Lanyard', ring_1: 'Bottle-Cap Ring', ring_2: 'Twist-Tie Ring', trinket: 'Loyalty Card',
  main_hand: 'Box Cutter', off_hand: 'Tray Shield', ranged: 'Price Gun', instrument: 'Register Bell',
};
const ARMOR_WORD = { cloth: 'Cloth', leather: 'Leather', mail: 'Chain', plate: 'Plate' };
// Stats an armour type may roll: only what some class that wears it uses.
const ARMOR_STATS = {
  cloth: ['int', 'sta', 'spell_power', 'crit', 'haste', 'resist_cc'],
  leather: ['agi', 'wis', 'cha', 'sta', 'attack_power', 'healing_power', 'crit', 'haste', 'resist_cc'],
  mail: ['agi', 'wis', 'sta', 'attack_power', 'healing_power', 'crit', 'haste', 'resist_cc'],
  plate: ['str', 'wis', 'sta', 'attack_power', 'crit', 'haste', 'resist_cc'],
};
let gearCounter = 0;
export function rollRarity(r, bump = 0) {
  const pool = RARITIES.filter(x => x.weight > 0);
  const total = pool.reduce((s, x) => s + x.weight, 0);
  let roll = r() * total, i = 0;
  for (; i < pool.length; i++) { if ((roll -= pool[i].weight) < 0) break; }
  i = Math.min(i, pool.length - 1);
  if (bump && i < pool.length - 1 && r() < bump) i++;
  return pool[i].id;
}
// Fallback loot generator (items.js replaces it when present). forClass biases drops toward gear that class can use.
export function makeGear(r, level = 1, bump = 0, forClass = null) {
  const cg = forClass && CLASS_GEAR[forClass];
  const slot = cg && r() < 0.6 ? r.pick([...ARMOR_SLOTS, ...JEWEL_SLOTS, ...cg.weapons]) : r.pick(ALL_SLOTS);
  const armorType = ARMOR_SLOTS.includes(slot) ? (cg && r() < 0.6 ? cg.armor : r.pick(['cloth', 'leather', 'mail', 'plate'])) : null;
  const rarity = rollRarity(r, bump);
  const m = RARITY[rarity].mult;
  const pool = armorType ? ARMOR_STATS[armorType] : cg ? [...cg.stats, 'sta', 'crit', 'haste'] : ['str', 'agi', 'int', 'wis', 'sta', 'crit', 'haste'];
  const stats = {};
  const n = rarity === 'poor' ? 0 : rarity === 'common' ? 1 : rarity === 'uncommon' ? 2 : 3;
  for (let k = 0; k < n; k++) { const st = r.pick(pool); stats[st] = (stats[st] || 0) + Math.max(1, Math.round((1 + level * 0.6) * m * (0.7 + r() * 0.6))); }
  if (armorType) stats.armor = Math.round(({ cloth: 2, leather: 4, mail: 6, plate: 9 })[armorType] * (1 + level * 0.3) * Math.sqrt(m));
  const power = Object.entries(stats).reduce((a, [k, v]) => a + (k === 'armor' ? v * 0.3 : v), 0);
  const name = `${armorType ? ARMOR_WORD[armorType] + ' ' : ''}${SLOT_NOUNS[slot]}`;
  return { uid: `g${Date.now().toString(36)}${(gearCounter++).toString(36)}${Math.floor(r() * 1e6).toString(36)}`, type: 'gear', slot, armorType, rarity, level, stats, power: Math.round(power), name, fair: Math.round((6 + power * 2.2) * Math.sqrt(m) + level * 2) };
}
export function makeGood(id, qty = 1) {
  const g = GOODS[id];
  return { uid: `i${Date.now().toString(36)}${(gearCounter++).toString(36)}`, type: 'good', id, name: g.name, qty, fair: g.fair, rarity: 'common' };
}
export function fairPriceOf(item) {
  if (!item) return 0;
  if (ITEMS?.fairPrice && item.type !== 'good' && (item.base || item.type === 'mat')) { try { const v = ITEMS.fairPrice(item); if (v > 0) return item.type === 'mat' ? Math.round(v / (item.qty || 1)) : v; } catch { } }
  if (item.type === 'good') return GOODS[item.id]?.fair ?? item.fair ?? 10;
  return item.fair ?? item.value ?? 10;
}
export function stickerOf(item) {
  if (item.type === 'good') return GOODS[item.id]?.sticker ?? item.fair;
  return Math.round(fairPriceOf(item) * 0.85);
}
// Can this class wear/wield the item?
export function canEquip(cls, item, slot) {
  if (ITEMS?.canEquip && item?.base) { try { return ITEMS.canEquip(cls, item, slot); } catch { return false; } }
  const cg = CLASS_GEAR[cls];
  if (!cg || item?.type !== 'gear') return false;
  const s0 = slot || (item.slot === 'ring' ? 'ring_1' : item.slot);
  if (WEAPON_SLOTS.includes(s0)) return cg.weapons.includes(s0);
  if (item.armorType) { const order = ['cloth', 'leather', 'mail', 'plate']; return order.indexOf(item.armorType) <= order.indexOf(cg.armor); }
  return true;
}
// The town vendor pays ~15% of fair; player shops are always better.
export function vendorPrice(item) { if (ITEMS?.vendorPrice && item.base) { try { return ITEMS.vendorPrice(item); } catch { } }
  if (item.trade || ITEMS?.MATERIALS?.[item.id]?.use === 'trade') return Math.max(1, fairPriceOf(item) * (item.qty || 1));   // a Trade Order crate sells at its full price (items.js TRADE)
  return Math.max(1, Math.round(fairPriceOf(item) * VENDOR_RATE * (item.type === 'gear' ? 1 : item.qty || 1))); }   // a stack pawns for the whole stack (goods, materials, bottles)

// Store fixtures: footprint in shop cells (1 m), slot count, what they accept.
// What fixtures cost (Tim, 2026-12-20: "the fixtures should have to be purchased so it starts empty or with just 1
// shelf"): a new store has one shelf and the checkout (shop.js starterLayout) and buys the rest, so the prices are a
// real sink on the bigger floors (city.js floorFor) and still one a new stall can pay for in its first session
// (tools/econ-sim.mjs check 4a). The server charges the same (aotd.fixture_kinds; js/net.js FIXTURE_KINDS);
// taking one down refunds half (a move that leaves it outside the new floor refunds all of it).
export const FIXTURES = {
  fix_shelf: { name: 'Shelf', cost: 150, w: 2, d: 1, slots: 8, accepts: ['dry', 'produce', 'chilled', 'gear'], color: '#b88b4a' },
  fix_fridge: { name: 'Fridge', cost: 300, w: 1, d: 1, slots: 6, accepts: ['chilled'], color: '#9fd2e8' },
  fix_bin: { name: 'Produce Bin', cost: 100, w: 1, d: 1, slots: 4, accepts: ['produce'], color: '#7a5a34' },
  fix_armor_rack: { name: 'Armor Rack', cost: 200, w: 1, d: 1, slots: 4, accepts: ['gear'], color: '#6a6a72' },
  fix_checkout: { name: 'Checkout', cost: 250, w: 2, d: 1, slots: 0, accepts: [], color: '#555c66' },
};
// mushrooms (Mycology), known or not, and what a farm grows are produce, milk is chilled, wool, wood and hay are dry: a shelf or a produce bin takes them; fish and cooked dishes are chilled: a fridge or a shelf
export function itemKind(item) { return item.type === 'gear' ? 'gear' : item.type === 'mat' ? (/^(unidentified_mushroom$|myco_|crop_|seed_|sapling_)/.test(item.id) ? 'produce' : /^(fish_|farm_milk$)/.test(item.id) ? 'chilled' : 'dry') : /^dish_/.test(item.id || '') ? 'chilled' : GOODS[item.id]?.kind || 'dry'; }
export function fixtureAccepts(fixType, item) { return !!FIXTURES[fixType]?.accepts.includes(itemKind(item)); }

// The slice dungeon: The Root Cellar (a level 1-5 delve under Brindlemarket).
export const MONSTERS = {
  rat: { name: 'Cellar Rat', model: 'mon_rat', hp: 40, dmg: 3, speed: 4.2, range: 1.4, aggro: 9, cd: 1.0, goods: 'bone_meal', xp: 6, color: '#7a6a5a', size: 0.7, level: 1 },
  slime: { name: 'Jelly Slime', model: 'mon_slime', hp: 70, dmg: 5, speed: 2.4, range: 1.5, aggro: 8, cd: 1.4, goods: 'slime_jelly', xp: 9, color: '#7bd64f', size: 0.9, level: 2 },
  turnip: { name: 'Angry Turnip', model: 'mon_turnip', hp: 90, dmg: 7, speed: 3.0, range: 1.6, aggro: 9, cd: 1.6, goods: 'mushroom_caps', xp: 12, color: '#d9b3e0', size: 1.0, level: 3 },
  mimic: { name: 'Crate Mimic', model: 'mon_mimic', hp: 160, dmg: 11, speed: 3.4, range: 1.8, aggro: 6, cd: 1.8, goods: 'mimic_teeth', xp: 30, color: '#a8773d', size: 1.1, level: 4 },
  // The first boss: the forest beast from The Endgame is Me, still walking from rock to other rock.
  grubb: { name: 'Grubb, Warden of Two Rocks', model: 'reuse_endgame_boss', hp: 900, dmg: 22, speed: 2.2, range: 3.2, aggro: 7, cd: 2.0, goods: 'dragon_pepper', xp: 160, color: '#6b4a2a', size: 1, level: 5, boss: true },
};
export const ZONES = {
  root_cellar: { name: 'The Root Cellar', packs: [['rat', 'rat', 'rat'], ['slime', 'slime'], ['turnip', 'rat', 'rat'], ['slime', 'turnip']], elite: 'mimic', boss: 'grubb', extraGoods: ['ecto_soda', 'dragon_pepper', 'bat_wings'] },
};
export const CHAMPION_AFFIXES = ['Fast', 'Bulk-Sized', 'Clearance', 'Expired'];
export const NEIGHBOR_NAMES = ['Grizzla Moss', 'Tobin Brine', 'Old Marrow', 'Sella Vint'];
export const GRUBB_THOUGHTS = ['ROCK.', 'OTHER ROCK.', 'NICE ROCK', 'PATROL...'];

// XP to reach the next level (max 25). XP comes mostly from kills.
export function xpToNext(level) { return level >= MAX_LEVEL ? Infinity : Math.round(60 * Math.pow(level, 1.6)); }
