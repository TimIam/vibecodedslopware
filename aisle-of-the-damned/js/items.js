// Items, loot, prices and crafting for Aisle of the Damned.
// Pure ES module: no DOM, no Date, no Math.random. Every roll takes an rng function
// (r() -> [0,1)), e.g. rng(seed) from ./rng.js, so the same seed gives the same loot.
// Ids follow docs/SHARED-IDS.md exactly. Rules and tables are written up in docs/ITEMS.md.

export const MAX_LEVEL = 25;
export const MAX_CRAFT_SKILL = 500;      // primary profession cap; only this rolls quality 101
export const MAX_GATHER_SKILL = 300;     // secondary profession cap
export const VENDOR_RATE = 0.15;         // NPC vendor pays ~15% of fair price
// How many of one stackable fit in a bag slot (bags are small, goods are bulky). js/bag.js, the offline
// world in js/net.js and the database (item_defs.max_qty, written by tools/gen-backend-seed.mjs) read this.
export const STACK_MAX = { good: 10, mat: 10, consumable: 10 };

export const STATS = ['str', 'agi', 'int', 'wis', 'cha', 'sta', 'armor', 'attack_power', 'spell_power',
  'healing_power', 'crit', 'haste', 'resist_cc'];
export const STAT_NAMES = {
  str: 'Strength', agi: 'Agility', int: 'Intellect', wis: 'Wisdom', cha: 'Charisma', sta: 'Stamina',
  armor: 'Armor', attack_power: 'Attack Power', spell_power: 'Spell Power', healing_power: 'Healing Power',
  crit: 'Crit Rating', haste: 'Haste Rating', resist_cc: 'Composure (shorter CC on you)',
};
// Budget points one stat point costs. Ratings are pricier, powers cheaper.
const STAT_COST = { str: 1, agi: 1, int: 1, wis: 1, cha: 1, sta: 0.8, armor: 0.1, attack_power: 0.5,
  spell_power: 0.6, healing_power: 0.5, crit: 1.6, haste: 1.6, resist_cc: 1.6 };

export const ARMOR_TYPES = ['cloth', 'leather', 'mail', 'plate'];
export const GEAR_SLOTS = ['head', 'shoulders', 'chest', 'hands', 'waist', 'legs', 'feet', 'neck', 'ring_1',
  'ring_2', 'trinket', 'main_hand', 'off_hand', 'ranged', 'instrument'];
export const ARMOR_SLOTS = ['head', 'shoulders', 'chest', 'hands', 'waist', 'legs', 'feet'];

// ---------------------------------------------------------------------------------------------
// Classes as far as gear is concerned. Armor and primary stats are the SHARED-IDS table.
// `uses` is every stat the class gets value from, with a pick weight; `scale` shrinks a stat's
// size on that class's items (shift_lead gets only "a little" healing power).
// Each class wears exactly its own armor type, so cloth only ever rolls for hexer/auditor, etc.
export const CLASS_GEAR = {
  bouncer: { armor: 'plate', primary: ['str', 'sta'],
    main_hand: ['sword', 'mace'], off_hand: ['shield'], ranged: [], instrument: [],
    uses: { str: 3, sta: 4, armor: 1.5, attack_power: 1, crit: 0.7, haste: 0.5, resist_cc: 1 } },
  butcher: { armor: 'plate', primary: ['str', 'sta'],
    main_hand: ['great_weapon'], off_hand: [], ranged: [], instrument: [],
    uses: { str: 4, sta: 2, attack_power: 2, crit: 1.5, haste: 1, resist_cc: 0.7 } },
  shift_lead: { armor: 'plate', primary: ['str', 'wis'],
    main_hand: ['sword', 'mace'], off_hand: ['shield'], ranged: [], instrument: [],
    uses: { str: 3, wis: 2.5, sta: 2, attack_power: 0.7, healing_power: 1, crit: 0.5, haste: 0.5, resist_cc: 0.8, armor: 0.5 },
    scale: { healing_power: 0.5 } },
  shoplifter: { armor: 'leather', primary: ['agi'],
    main_hand: ['dagger', 'sword'], off_hand: ['dagger'], ranged: [], instrument: [],
    uses: { agi: 4, sta: 2, attack_power: 2, crit: 1.5, haste: 1.2, resist_cc: 0.7 } },
  stocker: { armor: 'leather', primary: ['agi'],
    main_hand: ['dagger', 'sword'], off_hand: [], ranged: ['bow', 'thrown'], instrument: [],
    uses: { agi: 4, sta: 2, attack_power: 2, crit: 1.5, haste: 1.2, resist_cc: 0.5 } },
  greeter: { armor: 'leather', primary: ['wis', 'cha'],
    main_hand: ['dagger', 'mace'], off_hand: [], ranged: [], instrument: ['lute', 'horn', 'drum'],
    uses: { wis: 3, cha: 3.5, sta: 2, healing_power: 1.2, haste: 1.2, crit: 0.5, resist_cc: 0.7 } },
  mender: { armor: 'mail', primary: ['wis'],
    main_hand: ['mace', 'wand'], off_hand: ['relic'], ranged: [], instrument: [],
    uses: { wis: 4, sta: 2, healing_power: 3, crit: 1, haste: 1, resist_cc: 0.7 } },
  wrangler: { armor: 'mail', primary: ['agi', 'wis'],
    main_hand: ['great_weapon'], off_hand: [], ranged: ['bow', 'thrown'], instrument: [],
    uses: { agi: 3.5, wis: 2, sta: 2, attack_power: 2, crit: 1, haste: 1, resist_cc: 0.5 } },
  hexer: { armor: 'cloth', primary: ['int'],
    main_hand: ['staff', 'wand'], off_hand: ['tome'], ranged: [], instrument: [],
    uses: { int: 4, sta: 2, spell_power: 3, crit: 1.2, haste: 1.2, resist_cc: 0.7 } },
  auditor: { armor: 'cloth', primary: ['int'],
    main_hand: ['wand'], off_hand: ['tome'], ranged: [], instrument: [],
    uses: { int: 4, sta: 2, spell_power: 2.5, crit: 1, haste: 1.5, resist_cc: 1 } },
};
export const CLASS_IDS = Object.keys(CLASS_GEAR);

// Weapon and held-item types. Users are derived from CLASS_GEAR below, never typed twice.
export const WEAPON_TYPES = {
  sword:        { slot: 'main_hand', hands: 1, kind: 'melee', speed: [2.2, 2.6], weight: 1.0 },
  mace:         { slot: 'main_hand', hands: 1, kind: 'melee', speed: [2.4, 2.8], weight: 1.0 },
  dagger:       { slot: 'main_hand', hands: 1, kind: 'melee', speed: [1.6, 1.8], weight: 0.9, offhandOk: true },
  great_weapon: { slot: 'main_hand', hands: 2, kind: 'melee', speed: [3.2, 3.6], weight: 1.6 },
  wand:         { slot: 'main_hand', hands: 1, kind: 'caster', speed: [1.8, 2.0], weight: 1.0 },
  staff:        { slot: 'main_hand', hands: 2, kind: 'caster', speed: [3.0, 3.2], weight: 1.6 },
  shield:       { slot: 'off_hand', hands: 1, kind: 'shield', weight: 0.6 },
  tome:         { slot: 'off_hand', hands: 1, kind: 'caster', weight: 0.6 },
  relic:        { slot: 'off_hand', hands: 1, kind: 'holy', weight: 0.6 },
  bow:          { slot: 'ranged', hands: 2, kind: 'ranged', speed: [2.6, 3.0], weight: 0.7 },
  thrown:       { slot: 'ranged', hands: 1, kind: 'ranged', speed: [2.0, 2.2], weight: 0.7 },
  lute:         { slot: 'instrument', hands: 1, kind: 'instrument', weight: 1.0 },
  horn:         { slot: 'instrument', hands: 1, kind: 'instrument', weight: 1.0 },
  drum:         { slot: 'instrument', hands: 1, kind: 'instrument', weight: 1.0 },
};
for (const [id, w] of Object.entries(WEAPON_TYPES)) {
  w.id = id;
  w.users = CLASS_IDS.filter(c => ['main_hand', 'off_hand', 'ranged', 'instrument'].some(s => CLASS_GEAR[c][s].includes(id)));
}
// Spell power may only appear on cloth, these caster weapons, or jewelry.
export const CASTER_WEAPONS = ['wand', 'staff', 'tome'];

const SLOT_WEIGHT = { head: 0.9, shoulders: 0.75, chest: 1.0, hands: 0.7, waist: 0.7, legs: 1.0, feet: 0.7,
  neck: 0.6, ring: 0.6, trinket: 0.7 };
const ARMOR_BASE = { cloth: 1, leather: 2, mail: 3.2, plate: 4.5 };

// ---------------------------------------------------------------------------------------------
// Rarity. `lines` = number of stat rolls, `budget` = size of the stat budget, `value` = price multiple.
export const RARITIES = [
  { id: 'poor', name: 'Poor', color: '#9d9d9d', colorName: 'gray', lines: 0, budget: 0.6, dmg: 0.8, value: 0.25 },
  { id: 'common', name: 'Common', color: '#ffffff', colorName: 'white', lines: 1, budget: 1.0, dmg: 1.0, value: 1 },
  { id: 'uncommon', name: 'Uncommon', color: '#1eff00', colorName: 'green', lines: 2, budget: 1.25, dmg: 1.08, value: 2.2 },
  { id: 'rare', name: 'Rare', color: '#0070dd', colorName: 'blue', lines: 3, budget: 1.55, dmg: 1.16, value: 5 },
  { id: 'epic', name: 'Epic', color: '#a335ee', colorName: 'purple', lines: 4, budget: 1.9, dmg: 1.25, value: 12 },
  { id: 'legendary', name: 'Legendary', color: '#ff8000', colorName: 'orange', lines: 5, budget: 2.4, dmg: 1.35, value: 30 },
  { id: 'masterwork', name: 'Masterwork', color: '#ffd100', colorName: 'yellow', lines: 4, budget: 2.0, dmg: 1.3, value: 18, craftedOnly: true },
];
export const RARITY = Object.fromEntries(RARITIES.map(r => [r.id, r]));
const DROP_TIERS = ['poor', 'common', 'uncommon', 'rare', 'epic', 'legendary'];

// Drop rarity weights (sum 100) by monster rank. Legendary weight ramps in with level.
export const LOOT_WEIGHTS = {
  normal:   { poor: 38, common: 36, uncommon: 19, rare: 5.5, epic: 1.3, legendary: 0.2 },
  champion: { poor: 10, common: 30, uncommon: 38, rare: 17, epic: 4.2, legendary: 0.8 },
  boss:     { poor: 0, common: 10, uncommon: 35, rare: 38, epic: 14, legendary: 3 },
  bossGuaranteed: { rare: 75, epic: 21, legendary: 4 },
};
// Gear drop chances per kill (PvE). PvP multiplies every chance by PVP.dropMult.
export const DROP_CHANCE = {
  normal:   { gear: 0.10, mats: 0.35 },
  champion: { gear: 0.55, gear2: 0.15, mats: 0.80 },
  boss:     { guaranteedRare: 1, extraRolls: 3, extra: 0.5, mats: 2 },
};
// bossBonusRare: PvP bosses have this chance of a second guaranteed-table rare+ item.
export const PVP = { dropMult: 1.3, bumpChance: 0.12, bossBonusRare: 0.30 };

// ---------------------------------------------------------------------------------------------
// Names. Tier = level band: 1 (1-5), 2 (6-10), 3 (11-15), 4 (16-20), 5 (21-25).
export const tierOf = level => Math.min(5, Math.max(1, Math.ceil(level / 5)));

const ARMOR_MATERIAL = {
  cloth: ['Paper-Bag', 'Dish-Towel', 'Velvet-Rope', 'Spidersilk', 'Moonweave'],
  leather: ['Scuffed', 'Stitched-Hide', 'Grave-Tanned', 'Scorchhide', 'Frostfur'],
  mail: ['Chain-Link', 'Copper-Coil', 'Ironlink', 'Emberlink', 'Frostsilver'],
  plate: ['Tin-Can', 'Shopping-Cart', 'Freezer-Door', 'Forklift-Forged', 'Vault-Grade'],
};
const ARMOR_NOUN = {
  cloth: { head: 'Hairnet', shoulders: 'Shawl', chest: 'Smock', hands: 'Oven Mitts', waist: 'Apron Sash', legs: 'Slacks', feet: 'Slippers' },
  leather: { head: 'Ball Cap', shoulders: 'Shoulderpads', chest: 'Work Vest', hands: 'Stockroom Gloves', waist: 'Tool Belt', legs: 'Cargo Trousers', feet: 'Boots' },
  mail: { head: 'Coif', shoulders: 'Mantle', chest: 'Hauberk', hands: 'Grips', waist: 'Chain Belt', legs: 'Leggings', feet: 'Treads' },
  plate: { head: 'Hard Hat', shoulders: 'Pauldrons', chest: 'Breastplate', hands: 'Gauntlets', waist: 'Girdle', legs: 'Greaves', feet: 'Steel-Toes' },
};
const JEWEL_NAMES = {
  neck: ['Lanyard', 'Name-Tag Chain', 'Bone Pendant', 'Ember Locket', 'Frost Choker'],
  ring: ['Key Ring', 'Loyalty Band', 'Bone Signet', 'Ember Band', 'Frost Loop'],
  trinket: ['Lucky Coupon', 'Rubber Duck', 'Bone Whistle', 'Smoldering Receipt', 'Frozen Price Tag'],
};
const WEAPON_NAMES = {
  sword: ['Shelf-Edge Blade', 'Bread Saber', 'Cleaver-Sword', 'Emberbrand', 'Frostcut Saber'],
  mace: ['Mop Handle', 'Price-Gun Mace', 'Femur Club', 'Furnace Hammer', 'Frozen Tenderizer'],
  dagger: ['Box Cutter', 'Paring Knife', 'Bone Shiv', 'Ember Stiletto', 'Icicle Dirk'],
  great_weapon: ['Pallet Axe', 'Butcher Block Cleaver', 'Bone Reaver', 'Forklift Tine', 'Freezer Greataxe'],
  wand: ['Price Wand', 'Spore Wand', 'Bone Pointer', 'Ember Rod', 'Frost Scepter'],
  staff: ['Broom Staff', 'Mycel Stave', 'Ossuary Staff', 'Kindling Staff', 'Rime Staff'],
  shield: ['Trash-Can Lid', 'Hubcap Buckler', 'Bone Tower', 'Oven-Door Shield', 'Freezer-Door Bulwark'],
  tome: ['Coupon Book', 'Spore Ledger', 'Book of Late Fees', 'Burnt Catalog', 'Frozen Inventory'],
  relic: ['Lucky Penny', 'Moss Idol', 'Knucklebone Charm', 'Ember Votive', 'Frost Reliquary'],
  bow: ['Bungee Bow', 'Mossbark Longbow', 'Ribcage Bow', 'Ember Recurve', 'Frostwood Bow'],
  thrown: ['Bottle Caps', 'Spore Darts', 'Bone Jacks', 'Ember Darts', 'Icicle Stars'],
  lute: ['Cigar-Box Lute', 'Mushroom Mandolin', 'Bone Lute', 'Ember Lute', 'Frost-Strung Lute'],
  horn: ['Paper-Towel Horn', 'Spore Horn', 'Bone Bugle', 'Ember Horn', 'Glacier Horn'],
  drum: ['Bucket Drum', 'Toadstool Drum', 'Skull Bongos', 'Kettle Drum', 'Ice-Box Drum'],
};
const STAT_SUFFIX = {
  str: 'of Heavy Lifting', agi: 'of the Quick Exit', int: 'of Fine Print', wis: 'of Store Policy',
  cha: 'of Customer Service', sta: 'of the Double Shift', armor: 'of Shrink Wrap', attack_power: 'of Hard Bargains',
  spell_power: 'of Price Gouging', healing_power: 'of the First Aid Aisle', crit: 'of the Markdown',
  haste: 'of the Express Lane', resist_cc: 'of No Solicitors',
};
const POOR_PREFIX = ['Dented', 'Expired', 'Soggy', 'Water-Damaged', 'Returned', 'Scuffed-Up'];
const EPIC_PREFIX = ['Gilded', 'Name-Brand', 'Imported', 'Premium', 'Limited-Run'];
const LEGEND_OWNER = ['The Regional Manager\'s', 'The Founder\'s', 'The Night Auditor\'s', 'Old Brindle\'s',
  'The Lich-Clerk\'s', 'The Last Customer\'s'];

// ---------------------------------------------------------------------------------------------
// Small rng helpers that only need r() so any [0,1) function works.
const pick = (r, a) => a[Math.floor(r() * a.length)];
const between = (r, lo, hi) => lo + r() * (hi - lo);
const intBetween = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
function weighted(r, weights) {
  let total = 0;
  for (const k in weights) total += weights[k];
  let x = r() * total;
  for (const k in weights) { if ((x -= weights[k]) < 0) return k; }
  return Object.keys(weights).pop();
}
const uid = (r, p = 'it') => p + Math.floor(r() * 2 ** 32).toString(36) + Math.floor(r() * 2 ** 32).toString(36);
const clampLevel = l => Math.max(1, Math.min(MAX_LEVEL, Math.round(l)));

// ---------------------------------------------------------------------------------------------
// Bases: every equippable thing a drop can be.
// kind 'armor' {armorType, slot}, 'jewel' {jewel: neck|ring|trinket}, 'weapon' {weaponType}.
export const BASES = [];
for (const at of ARMOR_TYPES) for (const s of ARMOR_SLOTS) BASES.push({ id: `${at}_${s}`, kind: 'armor', armorType: at, slot: s });
for (const j of ['neck', 'ring', 'trinket']) BASES.push({ id: j, kind: 'jewel', jewel: j, slot: j === 'ring' ? 'ring_1' : j });
for (const w of Object.keys(WEAPON_TYPES)) BASES.push({ id: w, kind: 'weapon', weaponType: w, slot: WEAPON_TYPES[w].slot });
export const BASE = Object.fromEntries(BASES.map(b => [b.id, b]));
const BASE_GROUPS = { armor: BASES.filter(b => b.kind === 'armor'), jewel: BASES.filter(b => b.kind === 'jewel'),
  weapon: BASES.filter(b => b.kind === 'weapon') };
const CATEGORY_WEIGHTS = { armor: 60, jewel: 15, weapon: 25 };

// Classes that can equip a base (or an item made from it).
export function equippersOf(baseOrItem) {
  const b = baseOrItem.base ? BASE[baseOrItem.base] : baseOrItem;
  if (b.kind === 'armor') return CLASS_IDS.filter(c => CLASS_GEAR[c].armor === b.armorType);
  if (b.kind === 'jewel') return CLASS_IDS.slice();
  return WEAPON_TYPES[b.weaponType].users.slice();
}
// Which gear slots an item can sit in (rings fit both ring slots, off-hand daggers fit off_hand).
export function fitsSlots(item) {
  const b = BASE[item.base];
  if (b.kind === 'jewel' && b.jewel === 'ring') return ['ring_1', 'ring_2'];
  if (b.kind === 'weapon' && WEAPON_TYPES[b.weaponType].offhandOk) return ['main_hand', 'off_hand'];
  return [b.slot];
}
export function canEquip(classId, item, slot) {
  const c = CLASS_GEAR[classId];
  if (!c || !item || item.type !== 'gear') return false;
  const b = BASE[item.base];
  const s = slot || fitsSlots(item)[0];
  if (!fitsSlots(item).includes(s)) return false;
  if (b.kind === 'armor') return c.armor === b.armorType;
  if (b.kind === 'jewel') return true;
  return (c[s] || []).includes(b.weaponType);
}
// Gear slots a class actually fills (no off_hand for butcher, instrument only for greeter...).
export function slotsForClass(classId) {
  const c = CLASS_GEAR[classId];
  return GEAR_SLOTS.filter(s => !['main_hand', 'off_hand', 'ranged', 'instrument'].includes(s) || c[s].length);
}

// ---------------------------------------------------------------------------------------------
// Stat rules. An item may only carry stats that one class who can equip it would use.
function statPool(base, classId) {
  const c = CLASS_GEAR[classId];
  const pool = { ...c.uses };
  const caster = base.kind === 'armor' ? base.armorType === 'cloth'
    : base.kind === 'jewel' ? true : CASTER_WEAPONS.includes(base.weaponType);
  if (!caster) delete pool.spell_power;
  if (base.kind !== 'armor' && !(base.kind === 'weapon' && base.weaponType === 'shield')) delete pool.armor;
  return pool;
}

// Returns null when the item is fine, otherwise a string naming the broken rule.
export function statViolation(item) {
  if (item.type !== 'gear') return null;
  const stats = Object.keys(item.stats || {});
  const b = BASE[item.base];
  const users = equippersOf(b);
  const has = s => stats.includes(s);
  if (b.kind === 'armor' && b.armorType === 'cloth' && (has('str') || has('agi'))) return 'cloth with str/agi';
  if (b.kind === 'armor' && b.armorType !== 'cloth' && (has('int') || has('spell_power'))) return `${b.armorType} with int/spell_power`;
  if (b.kind === 'armor' && (b.armorType === 'leather' || b.armorType === 'mail') && has('str')) return `${b.armorType} with str`;
  if (has('healing_power') && !users.some(c => ['mender', 'greeter', 'shift_lead'].includes(c))) return 'healing_power on non-healer item';
  if (has('spell_power') && !(b.kind === 'jewel' || (b.kind === 'armor' && b.armorType === 'cloth') || CASTER_WEAPONS.includes(b.weaponType))) return 'spell_power on non-caster item';
  if (b.kind === 'weapon' && WEAPON_TYPES[b.weaponType].kind === 'instrument' && !stats.every(s => s in CLASS_GEAR.greeter.uses)) return 'instrument with non-greeter stat';
  if (has('healing_power') && (item.profile === 'bouncer' || item.profile === 'butcher')) return 'tank/warrior item with healing_power';
  if (!users.some(c => stats.every(s => s in statPool(b, c)))) return 'no single equipper uses all these stats';
  return null;
}

// ---------------------------------------------------------------------------------------------
// Item building.
function slotWeight(b) {
  if (b.kind === 'armor') return SLOT_WEIGHT[b.slot];
  if (b.kind === 'jewel') return SLOT_WEIGHT[b.jewel];
  return WEAPON_TYPES[b.weaponType].weight;
}
function rollStats(r, base, profile, level, rarity, lines, mult) {
  const pool = statPool(base, profile);
  const scale = CLASS_GEAR[profile].scale || {};
  const budget = (3 + level * 1.6) * slotWeight(base) * RARITY[rarity].budget * mult;
  const picked = [];
  const prim = CLASS_GEAR[profile].primary.filter(s => s in pool);
  if (lines > 0 && prim.length) picked.push(pick(r, prim));
  const left = { ...pool };
  for (const s of picked) delete left[s];
  while (picked.length < lines && Object.keys(left).length) {
    const s = weighted(r, left);
    picked.push(s); delete left[s];
  }
  const shares = picked.map((s, i) => between(r, 0.6, 1.4) * (i === 0 ? 1.5 : 1));
  const total = shares.reduce((a, b) => a + b, 0) || 1;
  const stats = {};
  picked.forEach((s, i) => {
    stats[s] = Math.max(1, Math.round((budget * shares[i] / total) / STAT_COST[s] * (scale[s] ?? 1)));
  });
  return stats;
}

function itemName(r, base, level, rarity, stats, crafted) {
  const t = tierOf(level) - 1;
  let noun;
  if (base.kind === 'armor') noun = `${ARMOR_MATERIAL[base.armorType][t]} ${ARMOR_NOUN[base.armorType][base.slot]}`;
  else if (base.kind === 'jewel') noun = JEWEL_NAMES[base.jewel][t];
  else noun = WEAPON_NAMES[base.weaponType][t];
  const top = Object.entries(stats).sort((a, b) => b[1] * STAT_COST[b[0]] - a[1] * STAT_COST[a[0]])[0];
  const suffix = top ? ' ' + STAT_SUFFIX[top[0]] : '';
  if (rarity === 'poor') return `${pick(r, POOR_PREFIX)} ${noun}`;
  if (rarity === 'common') return noun;
  if (rarity === 'masterwork') return `Masterwork ${noun}${suffix}`;
  if (rarity === 'legendary') return `${pick(r, LEGEND_OWNER)} ${noun}`;
  if (rarity === 'epic') return `${pick(r, EPIC_PREFIX)} ${noun}${suffix}`;
  return `${crafted ? 'Handmade ' : ''}${noun}${suffix}`;
}

// Quality table (crafted gear). mult = stat/damage/armor multiplier, extra = chance of one more stat line.
export const QUALITY = {
  94: { mult: 1.00, extra: 0, rarity: 'uncommon' },
  95: { mult: 1.01, extra: 0, rarity: 'uncommon' },
  96: { mult: 1.02, extra: 0, rarity: 'rare' },
  97: { mult: 1.03, extra: 0, rarity: 'rare' },
  98: { mult: 1.04, extra: 0, rarity: 'rare' },
  99: { mult: 1.05, extra: 0.30, rarity: 'rare' },
  100: { mult: 1.10, extra: 0.50, rarity: 'masterwork' },
  101: { mult: 1.15, extra: 1, rarity: 'masterwork', extra2: 0.25 },
};

// Build one gear item. opts: { base (id), level, rarity, profile (class id the stats are rolled for),
// quality, crafter }. Deterministic for a given r.
export function makeItem(r, opts = {}) {
  const base = typeof opts.base === 'string' ? BASE[opts.base] : (opts.base || pickBase(r));
  const level = clampLevel(opts.level ?? 1);
  const rarity = opts.rarity || 'common';
  const users = equippersOf(base);
  const profile = opts.profile && users.includes(opts.profile) ? opts.profile : pick(r, users);
  const q = opts.quality ? QUALITY[opts.quality] : null;
  const mult = q ? q.mult : 1;
  let lines = RARITY[rarity].lines;
  if (q) { if (r() < q.extra) lines++; if (q.extra2 && r() < q.extra2) lines++; }
  const stats = rollStats(r, base, profile, level, rarity, lines, mult * (opts.statMult || 1));
  const item = {
    uid: uid(r), type: 'gear', base: base.id, kind: base.kind, slot: base.slot,
    armorType: base.kind === 'armor' ? base.armorType : null,
    weaponType: base.kind === 'weapon' ? base.weaponType : null,
    level, reqLevel: level, rarity, color: RARITY[rarity].color, profile, stats,
    tradable: true, bound: false,
  };
  if (base.kind === 'armor') {
    item.armor = Math.round(ARMOR_BASE[base.armorType] * (4 + level * 2) * SLOT_WEIGHT[base.slot] * RARITY[rarity].dmg * mult);
  }
  if (base.kind === 'weapon') {
    const w = WEAPON_TYPES[base.weaponType];
    item.hands = w.hands;
    if (w.kind === 'shield') item.armor = Math.round(ARMOR_BASE.plate * (4 + level * 2) * 1.5 * RARITY[rarity].dmg * mult);
    if (w.speed) {
      const speed = Math.round(between(r, w.speed[0], w.speed[1]) * 10) / 10;
      const dps = (2 + level * 1.1) * RARITY[rarity].dmg * mult * (w.hands === 2 && w.kind !== 'ranged' ? 1.35 : 1) * (w.kind === 'caster' ? 0.6 : 1);
      item.damage = { min: Math.max(1, Math.round(dps * speed * 0.8)), max: Math.max(2, Math.round(dps * speed * 1.2)), speed };
      item.dps = Math.round(dps * 10) / 10;
    }
  }
  if (q) { item.crafted = true; item.quality = opts.quality; if (opts.crafter) item.crafter = opts.crafter; }
  item.name = opts.name || itemName(r, base, level, rarity, stats, !!q);
  item.fair = fairPrice(item);
  return item;
}

// Armor rating and weapon damage of a gear item from its base, level, rarity and quality alone (what makeItem
// gives it, with the weapon's middle speed). For items the server made: it stores stats, not these numbers.
export function deriveDisplay(item) {
  const b = BASE[item.base]; if (!b) return {};
  const R = RARITY[item.rarity] || RARITY.common, mult = item.quality ? QUALITY[item.quality].mult : 1, level = item.level || 1, out = {};
  if (b.kind === 'armor') out.armor = Math.round(ARMOR_BASE[b.armorType] * (4 + level * 2) * SLOT_WEIGHT[b.slot] * R.dmg * mult);
  if (b.kind === 'weapon') {
    const w = WEAPON_TYPES[b.weaponType];
    out.hands = w.hands;
    if (w.kind === 'shield') out.armor = Math.round(ARMOR_BASE.plate * (4 + level * 2) * 1.5 * R.dmg * mult);
    if (w.speed) {
      const speed = Math.round((w.speed[0] + w.speed[1]) / 2 * 10) / 10;
      const dps = (2 + level * 1.1) * R.dmg * mult * (w.hands === 2 && w.kind !== 'ranged' ? 1.35 : 1) * (w.kind === 'caster' ? 0.6 : 1);
      out.damage = { min: Math.max(1, Math.round(dps * speed * 0.8)), max: Math.max(2, Math.round(dps * speed * 1.2)), speed };
      out.dps = Math.round(dps * 10) / 10;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Quest rewards (js/story.js rewards.items) and legendaries. The client, the offline world and the
// database (aotd.turn_in_quest, a port of this) all mint a questline's reward items by these rules.
//   green_starter_weapon                  an uncommon main-hand weapon of the class's first type, level max(2, yours)
//   blue_choice_lvlN / epic_choice_lvlN   a rare / epic piece the class can wear, level N
//   blue_dungeon_token                    a rare piece the class can wear, one level above yours
// Reward gear is named '<prefix> <plain name of the base at that level>' so the server can name it too.
export const REWARD_PREFIX = { uncommon: 'Trusty', rare: 'Commended', epic: 'Honored' };
export function rewardSpec(token, { cls, level = 1 } = {}) {
  if (token === 'green_starter_weapon') return { rarity: 'uncommon', level: clampLevel(Math.max(2, level)), base: CLASS_GEAR[cls]?.main_hand[0] || null };
  const m = /^(blue|epic)_choice_lvl(\d+)$/.exec(token);
  if (m) return { rarity: m[1] === 'epic' ? 'epic' : 'rare', level: clampLevel(+m[2]), base: null };
  if (token === 'blue_dungeon_token') return { rarity: 'rare', level: clampLevel(level + 1), base: null };
  return null;
}
export const plainName = (baseId, level) => itemName(() => 0, BASE[baseId], clampLevel(level), 'common', {}, false);
export function questReward(r, token, { cls, level = 1 } = {}) {
  const spec = rewardSpec(token, { cls, level });
  if (!spec || !CLASS_GEAR[cls]) return null;
  const base = spec.base || pick(r, BASES.filter(b => equippersOf(b).includes(cls))).id;
  return makeItem(r, { base, level: spec.level, rarity: spec.rarity, profile: cls, name: `${REWARD_PREFIX[spec.rarity]} ${plainName(base, spec.level)}` });
}
// A legendary's stat budget is an epic's of the same slot + 10% (story.js LEGENDARY_RULES.statBudgetVsEpic),
// which is under what the legendary rarity allows, so the server's gear check passes it. Weapon damage and
// armor use the legendary rarity's own multiplier (8% over epic).
export const LEGENDARY_VS_EPIC = 1.10;
export const LEGENDARY_STAT_MULT = Math.round(RARITY.epic.budget * LEGENDARY_VS_EPIC / RARITY.legendary.budget * 10000) / 10000;
// def: a story.js LEGENDARIES entry with its id ({ id, name, base, class, effect }). A gear legendary (one with
// a base) is a level-25 legendary of that base rolled for its class (cross-class ones: for the wearer). The
// others (the register, the bag) are not gear: the caller grants them as unlocks. Returns the item or null.
export function makeLegendary(r, def, { cls } = {}) {
  if (!def?.base || !BASE[def.base]) return null;
  const users = equippersOf(BASE[def.base]);
  const profile = def.class && users.includes(def.class) ? def.class : users.includes(cls) ? cls : users[0];
  const it = makeItem(r, { base: def.base, level: MAX_LEVEL, rarity: 'legendary', profile, statMult: LEGENDARY_STAT_MULT, name: def.name });
  it.legendary = def.id;
  it.effect = def.effect?.pve || def.effect?.shop || '';
  it.effectPvp = def.effect?.pvp || '';
  return it;
}

function pickBase(r, forClass) {
  if (forClass) {
    const ok = BASES.filter(b => equippersOf(b).includes(forClass));
    return pick(r, ok);
  }
  return pick(r, BASE_GROUPS[weighted(r, CATEGORY_WEIGHTS)]);
}

// ---------------------------------------------------------------------------------------------
// Prices. fair = what a player shop should get; vendor = what the NPC pays (~15%).
export function fairPrice(item) {
  if (!item) return 0;
  if (item.type === 'mat') return (MATERIALS[item.id]?.fair ?? 1) * (item.qty || 1);
  if (item.type === 'consumable') return item.fair ?? 5;
  if (item.type !== 'gear') return item.fair ?? 10;
  const b = BASE[item.base];
  const base = 10 + 3 * Math.pow(item.level, 1.5);
  const q = item.quality ? QUALITY[item.quality].mult : 1;
  const extra = 1 + 0.08 * Math.max(0, Object.keys(item.stats).length - RARITY[item.rarity].lines);
  return Math.max(1, Math.round(base * RARITY[item.rarity].value * slotWeight(b) * q * extra));
}
export function vendorPrice(item) {
  return Math.max(1, Math.round(fairPrice(item) * VENDOR_RATE));
}

// ---------------------------------------------------------------------------------------------
// Materials. tier 1-5 follows the level bands. source: gathering profession or 'salvage'/'drop'/'vendor'.
export const MATERIALS = {};
function mat(id, name, tier, source, fair, use) { MATERIALS[id] = { id, name, tier, source, fair, use }; }
const TIER_FAIR = [3, 6, 11, 18, 28];
[['cellar_thyme', 'Cellar Thyme'], ['sporecap_sage', 'Sporecap Sage'], ['gravebloom', 'Gravebloom'], ['emberleaf', 'Emberleaf'], ['frostmint', 'Frostmint']]
  .forEach(([id, n], i) => mat(id, n, i + 1, 'herbalism', TIER_FAIR[i], 'herb'));
// A wood is a grade of timber, not a species: any tree of a zone gives its zone's, so no name here may say pine or oak (Tim, 2026-12-26).
// was: what the database still calls it (its rows were seeded with that; the tools that write or compare them ask for it)
[['crate_pine', 'Cratewood', 'Crate Pine'], ['mossbark', 'Mossbark'], ['boneash_wood', 'Bonewood', 'Bone-Ash Wood'], ['ember_oak', 'Emberwood', 'Ember Oak'], ['lanternwood', 'Lanternwood']]
  .forEach(([id, n, was], i) => { mat(id, n, i + 1, 'lumberjacking', TIER_FAIR[i], 'wood'); if (was) MATERIALS[id].was = was; });
/** The name of today for one the server wrote down (a line in the shop's sales, say). */
export const nameNow = name => Object.values(MATERIALS).find(m => m.was && m.was === name)?.name || name;
[['tin_scrap', 'Tin Scrap'], ['copper_coil', 'Copper Coil'], ['iron_rebar', 'Iron Rebar'], ['emberite_ore', 'Emberite Ore'], ['frostsilver_ore', 'Frostsilver Ore']]
  .forEach(([id, n], i) => mat(id, n, i + 1, 'mining', TIER_FAIR[i], 'ore'));
[['cloudy_quartz', 'Cloudy Quartz'], ['spore_amber', 'Spore Amber'], ['bone_opal', 'Bone Opal'], ['fire_garnet', 'Fire Garnet'], ['frost_sapphire', 'Frost Sapphire']]
  .forEach(([id, n], i) => mat(id, n, i + 1, 'mining', TIER_FAIR[i] * 3, 'gem'));
[['scrappy_hide', 'Scrappy Hide'], ['spongy_hide', 'Spongy Hide'], ['grave_hide', 'Grave Hide'], ['scorched_hide', 'Scorched Hide'], ['frostfur_hide', 'Frostfur Hide']]
  .forEach(([id, n], i) => mat(id, n, i + 1, 'skinning', TIER_FAIR[i], 'hide'));
[['burlap_scrap', 'Burlap Scrap'], ['linen_scrap', 'Linen Scrap'], ['velvet_scrap', 'Velvet Scrap'], ['spidersilk', 'Spidersilk'], ['moonweave', 'Moonweave']]
  .forEach(([id, n], i) => mat(id, n, i + 1, 'drop', TIER_FAIR[i], 'cloth'));
mat('sinew', 'Sinew String', 0, 'skinning', 4, 'string');
// Farming (Tim, 2026-12-23; docs/FARMING.md, rules in js/farming.js). Five things to grow a tier: a root you plant as it
// is (plant a potato, dig up potatoes), a crop grown from its seed, that tier's herb from its seed, and a fruit tree from
// its sapling. Everything 'farming' is found wild; herb seeds turn up when you pick the wild herb.
export const isFarmGood = id => /^(crop|seed|sapling|farm)_/.test(id || '');
export const FARM_NAMES = [   // per tier: root, crop, crop's seed, fruit, sapling
  ['Lumpy Potato', 'Crooked Carrot', 'Carrot Seeds', 'Bruised Apple', 'Apple Sapling'],
  ['Bog Onion', 'Moss Cabbage', 'Cabbage Seeds', 'Puddle Pear', 'Pear Sapling'],
  ['Grave Beet', 'Pale Pumpkin', 'Pumpkin Seeds', 'Coffin Plum', 'Plum Sapling'],
  ['Cinder Yam', 'Scorched Corn', 'Corn Seeds', 'Ember Cherry', 'Cherry Sapling'],
  ['Frost Radish', 'Snow Pea', 'Pea Seeds', 'Glacier Peach', 'Peach Sapling'],
];
const farmId = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '_');
FARM_NAMES.forEach(([root, crop, seed, fruit, sapling], i) => {
  mat('crop_' + farmId(root), root, i + 1, 'farming', TIER_FAIR[i], 'root');
  mat('crop_' + farmId(crop), crop, i + 1, 'farming', TIER_FAIR[i], 'crop');
  mat('seed_' + farmId(crop), seed, i + 1, 'farming', TIER_FAIR[i], 'seed');
  mat('crop_' + farmId(fruit), fruit, i + 1, 'farming', Math.round(TIER_FAIR[i] * 1.3), 'fruit');
  mat('sapling_' + farmId(fruit), sapling, i + 1, 'farming', TIER_FAIR[i] * 8, 'sapling');
});
['cellar_thyme', 'sporecap_sage', 'gravebloom', 'emberleaf', 'frostmint'].forEach((h, i) => mat('seed_' + h, MATERIALS[h].name + ' Seeds', i + 1, 'herbalism', TIER_FAIR[i], 'herbseed'));
mat('farm_milk', 'Bottle of Milk', 1, 'livestock', 8, 'milk');
mat('farm_wool', 'Till-Roll Wool', 1, 'livestock', 10, 'wool');
mat('farm_compost', 'Sack of Compost', 1, 'livestock', 6, 'compost');
mat('glimmer_dust', 'Glimmer Dust', 0, 'salvage', 8, 'dust');
mat('markdown_essence', 'Essence of Markdown', 0, 'salvage', 25, 'essence');
mat('clearance_crystal', 'Clearance Crystal', 0, 'salvage', 70, 'crystal');
// Reagents from salvaging the shop goods monsters drop (ids from data.js GOODS).
export const GOOD_REAGENTS = { slime_jelly: 'slime_gel', bat_wings: 'wing_membrane', mushroom_caps: 'spore_powder',
  bone_meal: 'bone_dust', ecto_soda: 'ecto_essence', dragon_pepper: 'pepper_oil', mimic_teeth: 'mimic_enamel' };
mat('slime_gel', 'Slime Gel', 1, 'salvage', 5, 'reagent');
mat('wing_membrane', 'Wing Membrane', 1, 'salvage', 7, 'reagent');
mat('spore_powder', 'Spore Powder', 2, 'salvage', 5, 'reagent');
mat('bone_dust', 'Bone Dust', 3, 'salvage', 6, 'reagent');
mat('ecto_essence', 'Ecto Essence', 3, 'salvage', 10, 'reagent');
mat('pepper_oil', 'Pepper Oil', 4, 'salvage', 16, 'reagent');
mat('mimic_enamel', 'Mimic Enamel', 5, 'salvage', 24, 'reagent');
// Sold by every supplier NPC at fair price, so recipes never stall on them.
mat('thread', 'Spool of Thread', 0, 'vendor', 1, 'thread');
mat('vial', 'Empty Vial', 0, 'vendor', 1, 'vial');
mat('flux', 'Smithing Flux', 0, 'vendor', 2, 'flux');
mat('varnish', 'Luthier Varnish', 0, 'vendor', 2, 'varnish');
mat('cooking_salt', 'Cooking Salt', 0, 'vendor', 1, 'pantry');
mat('cooking_oil', 'Cooking Oil', 0, 'vendor', 2, 'pantry');
mat('flour', 'Sack of Flour', 0, 'vendor', 1, 'pantry');
mat('hay_bale', 'Hay Bale', 0, 'vendor', 2, 'feed');
mat('livestock_lead', 'Livestock Lead', 0, 'vendor', 10, 'lead');
// Trade Stock (Trade Orders below): cheap goods every supplier sells, one grade a tier.
export const TRADE_STOCK = [['bargain_stock', 'Bargain Stock', 2], ['bulk_stock', 'Bulk Stock', 5], ['wholesale_stock', 'Wholesale Stock', 9], ['premium_stock', 'Premium Stock', 15], ['import_stock', 'Import Stock', 24]];
TRADE_STOCK.forEach(([id, n, f], i) => mat(id, n, i + 1, 'vendor', f, 'stock'));

// ---------------------------------------------------------------------------------------------
// Mycology (docs/ITEMS.md "Mycology"). Anyone can pick a mushroom, but what they get is an Unidentified
// Mushroom: every player sees the same name, the same text and the same flat price, whatever it really is.
// Its real kind is a secret (offline: item.spore, obfuscated; online: a server table no client can read) and
// only a mycologist with enough Mycology can identify it, which turns it into the real mushroom and gives skill.
// Kinds: five classes in each of the five tiers (the tier is the zone's level band). The weights are the same
// in every tier; a mycologist's eye can also read someone else's shop listing (mycoRead) to buy the bargains.
export const UNIDENTIFIED = 'unidentified_mushroom';
export const UNIDENTIFIED_FAIR = 5;        // what a shop, a shopper and a vendor take an unknown mushroom to be worth
export const UNIDENTIFIED_TEXT = 'A mushroom. Cap, stem, gills, a smell of earth. It could be supper, a fortune or a funeral.';
// class -> pick weight, value (x the tier's TIER_FAIR; dud is a flat 1g) and how much more Mycology it takes
export const MYCO_CLASSES = {
  dud: { w: 30, mult: 0, extra: 0, text: 'Worthless, but harmless.' },
  food: { w: 30, mult: 1.5, extra: 0, text: 'Good eating. Grocers stock it in the produce bin.' },
  reagent: { w: 20, mult: 2.5, extra: 0, text: 'Prized by alchemists.' },
  poison: { w: 14, mult: 1, extra: 0, text: 'Do not eat. Hexers and shoplifters pay for it anyway.' },
  rare: { w: 6, mult: 10, extra: 25, text: 'A rare find. Collectors and chefs fight over these.' },
};
export const MYCO_CLASS_IDS = Object.keys(MYCO_CLASSES);
const MUSHROOM_NAMES = [   // per tier: dud, food, reagent, poison, rare
  ['Soggy Bracket', 'Cellar Button', 'Gillshade Glowcap', 'False Button', 'Golden Chanterelle'],
  ['Puffball Husk', 'Thicket Oyster', 'Sneezing Puffcap', 'Pale Stocker', 'Blue-Ribbon Truffle'],
  ['Grave Mold', 'Bog Shiitake', 'Mycelmere Inkcap', "Widow's Veil", 'Returns-Desk Morel'],
  ['Ashcap Crust', 'Ember Chanterelle', 'Smoulder Stinkhorn', 'Cinder Angel', 'Phoenix Truffle'],
  ['Frostbitten Fluff', 'Snowcap Enoki', 'Lantern Gill', 'Frost Deathcap', 'Last-Aisle Morel'],
];
const mushroomId = name => 'myco_' + name.toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');
mat(UNIDENTIFIED, 'Unidentified Mushroom', 0, 'forage', UNIDENTIFIED_FAIR, 'unidentified');
export const MUSHROOMS = [];     // every real kind, in a fixed order (the offline secret is an index into this)
MUSHROOM_NAMES.forEach((names, t) => names.forEach((name, k) => {
  const cls = MYCO_CLASS_IDS[k], id = mushroomId(name);
  mat(id, name, t + 1, 'mycology', cls === 'dud' ? 1 : Math.round(TIER_FAIR[t] * MYCO_CLASSES[cls].mult), 'mushroom_' + cls);
  MATERIALS[id].myco = cls;
  MUSHROOMS.push(id);
}));
export const isMushroom = id => MATERIALS[id]?.source === 'mycology';
export const isUnidentified = it => !!it && it.type === 'mat' && it.id === UNIDENTIFIED;
// Mycology needed to identify (or read) a kind: the tier's gathering skill, more for rare finds.
export const identifySkill = id => gatherSkill(MATERIALS[id].tier) + MYCO_CLASSES[MATERIALS[id].myco].extra;
// What a picked mushroom turns out to be in a zone of this tier (the class by weight, then that tier's kind).
export function rollMushroomKind(tier, r) {
  const t = Math.min(5, Math.max(1, tier | 0));
  const cls = weighted(r, Object.fromEntries(MYCO_CLASS_IDS.map(c => [c, MYCO_CLASSES[c].w])));
  return MUSHROOMS[(t - 1) * MYCO_CLASS_IDS.length + MYCO_CLASS_IDS.indexOf(cls)];
}
// Offline the secret rides on the item as a salted index, so a glance at a save file or a tooltip shows
// nothing. (Online there is no secret on the item at all: the server keeps it.)
export function sealSpore(id, r) {
  const k = MUSHROOMS.indexOf(id), salt = Math.floor(r() * 997);
  return `${salt.toString(36)}.${((k + 1 + salt * 31) % 997).toString(36)}`;
}
export function readSpore(spore) {
  const m = /^([0-9a-z]+)\.([0-9a-z]+)$/.exec(spore || '');
  if (!m) return null;
  const salt = parseInt(m[1], 36), v = parseInt(m[2], 36);
  const k = (((v - 1 - salt * 31) % 997) + 997) % 997;
  return MUSHROOMS[k] || null;
}
// (Fishing and its fish are below, after Mycology.)
// Anyone picks: one Unidentified Mushroom, its kind sealed inside.
export function pickMushroom(tier, r) {
  const kind = rollMushroomKind(tier, r);
  return { ...makeMat(UNIDENTIFIED, 1), uid: uid(r), spore: sealSpore(kind, r) };
}
// A mycologist's eye on an unidentified mushroom (own, traded or on someone's shelf).
// -> { known: true, id, name, fair, cls, req } | { known: false, req?, reason }
export function mycoRead(item, skill, { mycologist = true } = {}) {
  if (!isUnidentified(item)) return { known: false, reason: 'not an unidentified mushroom' };
  if (!mycologist) return { known: false, reason: 'learn Mycology to tell mushrooms apart' };
  const id = readSpore(item.spore);
  if (!id) return { known: false, reason: 'you cannot make this one out' };
  const req = identifySkill(id);
  if ((skill || 0) < req) return { known: false, req, reason: `beyond your knowledge (needs Mycology ${req})` };
  const m = MATERIALS[id];
  return { known: true, id, name: m.name, fair: m.fair, cls: m.myco, tier: m.tier, req };
}
// identifyMushroom(item, { skill, rng }) -> { ok, mat, skillUp, req, reason? }: the real mushroom for the bag.
export function identifyMushroom(item, { skill = 0, rng: r } = {}) {
  const read = mycoRead(item, skill);
  if (!read.known) return { ok: false, reason: read.reason, req: read.req };
  const out = makeMat(read.id, 1);
  if (item.lootedBy) out.lootedBy = item.lootedBy;
  return { ok: true, mat: out, req: read.req, skillUp: r() < gatherSkillUpChance(skill, read.req) };
}
// The mushroom economy at a glance (econ-sim, docs): what an unknown mushroom from a tier is worth on average.
export function mushroomExpectedValue(tier) {
  const tot = MYCO_CLASS_IDS.reduce((s, c) => s + MYCO_CLASSES[c].w, 0);
  return MYCO_CLASS_IDS.reduce((s, c, k) => s + MYCO_CLASSES[c].w / tot * MATERIALS[MUSHROOMS[(tier - 1) * 5 + k]].fair, 0);
}

export const matOf = (use, tier) => Object.values(MATERIALS).find(m => m.use === use && m.tier === tier).id;
export function makeMat(id, qty = 1) {
  const m = MATERIALS[id];
  return { type: 'mat', id, name: m.name, qty, rarity: 'common', fair: m.fair, ...(m.use === 'trade' ? { trade: true } : {}) };
}

// ---------------------------------------------------------------------------------------------
// Loot.
function rollDropRarity(r, rank, level, ruleset, table) {
  const w = { ...(table || LOOT_WEIGHTS[rank]) };
  if ('legendary' in w) w.legendary *= Math.min(1, level / 15);
  let rar = weighted(r, w);
  if (ruleset === 'pvp' && r() < PVP.bumpChance) {
    const i = DROP_TIERS.indexOf(rar);
    rar = DROP_TIERS[Math.min(DROP_TIERS.length - 1, i + 1)];
  }
  return rar;
}
function dropLevel(r, monsterLevel, rank) {
  if (rank === 'boss') return clampLevel(monsterLevel + 1);
  let l = monsterLevel;
  const x = r();
  if (x < 0.25) l -= 1; else if (x > 0.75) l += 1;
  return clampLevel(l);
}
function rollMatDrop(r, level, rank) {
  const t = tierOf(level);
  const k = weighted(r, { cloth: 60, dust: 25, essence: level >= 8 ? 10 : 0, crystal: level >= 15 ? 5 : 0 });
  if (k === 'cloth') return makeMat(matOf('cloth', t), intBetween(r, 1, rank === 'normal' ? 2 : 4));
  if (k === 'dust') return makeMat('glimmer_dust', intBetween(r, 1, 2));
  if (k === 'essence') return makeMat('markdown_essence', 1);
  return makeMat('clearance_crystal', 1);
}

// rollLoot({ monsterLevel, monsterRank: 'normal'|'champion'|'boss', ruleset: 'pve'|'pvp', rng, forClass? })
// -> { gear: [items], mats: [mat stacks], drops: [...gear, ...mats] }
export function rollLoot({ monsterLevel = 1, monsterRank = 'normal', ruleset = 'pve', rng: r, forClass } = {}) {
  if (typeof r !== 'function') throw new Error('rollLoot needs an rng function');
  const m = ruleset === 'pvp' ? PVP.dropMult : 1;
  const ch = p => r() < Math.min(1, p * m);
  const gear = [], mats = [];
  const lvl = monsterLevel;
  const one = (rank, table) => {
    const level = dropLevel(r, lvl, monsterRank);
    const rarity = rollDropRarity(r, rank, level, ruleset, table);
    gear.push(makeItem(r, { base: pickBase(r, forClass), level, rarity, profile: forClass }));
  };
  if (monsterRank === 'boss') {
    const c = DROP_CHANCE.boss;
    one('boss', LOOT_WEIGHTS.bossGuaranteed);
    if (ruleset === 'pvp' && r() < PVP.bossBonusRare) one('boss', LOOT_WEIGHTS.bossGuaranteed);
    for (let i = 0; i < c.extraRolls; i++) if (ch(c.extra)) one('boss');
    for (let i = 0; i < c.mats; i++) mats.push(rollMatDrop(r, lvl, 'boss'));
    if (ch(0.5)) mats.push(rollMatDrop(r, lvl, 'boss'));
  } else if (monsterRank === 'champion') {
    const c = DROP_CHANCE.champion;
    if (ch(c.gear)) one('champion');
    if (ch(c.gear2)) one('champion');
    if (ch(c.mats)) mats.push(rollMatDrop(r, lvl, 'champion'));
  } else {
    const c = DROP_CHANCE.normal;
    if (ch(c.gear)) one('normal');
    if (ch(c.mats)) mats.push(rollMatDrop(r, lvl, 'normal'));
  }
  const merged = mergeMats(mats);
  return { gear, mats: merged, drops: [...gear, ...merged] };
}
// Combine stacks of the same material: [{id, qty}...] -> one entry per id.
export function mergeMats(list) {
  const by = new Map();
  for (const m of list) {
    if (by.has(m.id)) by.get(m.id).qty += m.qty;
    else by.set(m.id, { ...m });
  }
  return [...by.values()];
}

// ---------------------------------------------------------------------------------------------
// Professions.
export const PROFESSIONS = {
  armorsmith: { kind: 'primary', name: 'Armorsmith', makes: 'plate and mail armor' },
  weaponsmith: { kind: 'primary', name: 'Weaponsmith', makes: 'swords, maces, daggers, great weapons, shields' },
  tailor: { kind: 'primary', name: 'Tailor', makes: 'cloth armor and tomes' },
  leatherworker: { kind: 'primary', name: 'Leatherworker', makes: 'leather armor' },
  alchemist: { kind: 'primary', name: 'Alchemist', makes: 'potions, elixirs and poisons' },
  jeweler: { kind: 'primary', name: 'Jeweler', makes: 'necks, rings, trinkets and relics' },
  luthier: { kind: 'primary', name: 'Luthier', makes: 'instruments, bows, thrown, staves and wands' },
  herbalism: { kind: 'secondary', name: 'Herbalism', gathers: 'herbs and their seeds' },
  lumberjacking: { kind: 'secondary', name: 'Lumberjacking', gathers: 'wood from trees you fell' },
  mining: { kind: 'secondary', name: 'Mining', gathers: 'ore and gems' },
  skinning: { kind: 'secondary', name: 'Skinning', gathers: 'hides and sinew' },
  salvaging: { kind: 'secondary', name: 'Salvaging', gathers: 'parts from gear and monster goods' },
  mycology: { kind: 'secondary', name: 'Mycology', gathers: 'knowledge of mushrooms: identifies what anyone picks' },
  fishing: { kind: 'secondary', name: 'Fishing', gathers: 'fish from any lake, river or pond' },
  farming: { kind: 'secondary', name: 'Farming', gathers: 'wild crops, fruit and seeds, your yard at home, cows and sheep' },
  cooking: { kind: 'secondary', name: 'Cooking', gathers: 'meals from fish, herbs and mushrooms', makes: 'meals that heal you and leave you well fed' },
};
export const PRIMARY = Object.keys(PROFESSIONS).filter(p => PROFESSIONS[p].kind === 'primary');
export const SECONDARY = Object.keys(PROFESSIONS).filter(p => PROFESSIONS[p].kind === 'secondary');

export const RECIPE_LEVELS = [1, 4, 7, 10, 13, 16, 19, 22, 25];
export const recipeSkill = level => Math.round((level - 1) * 15);   // 0 .. 360
// Cooking is a secondary profession that has recipes: its skill is the gathering kind (0 .. 300, p.secondary.cooking).
export const isCooking = recipe => recipe?.profession === 'cooking';
export const craftSkill = (crafter, prof) => (prof === 'cooking' ? crafter.secondary?.cooking || 0 : crafter.primary === prof ? crafter.primarySkill : 0);
export const gatherSkill = tier => (tier - 1) * 60;                 // 0 .. 240

const PROF_OUTPUTS = {
  armorsmith: [...['plate', 'mail'].flatMap(a => ARMOR_SLOTS.map(s => `${a}_${s}`))],
  weaponsmith: ['sword', 'mace', 'dagger', 'great_weapon', 'shield'],
  tailor: [...ARMOR_SLOTS.map(s => `cloth_${s}`), 'tome'],
  leatherworker: ARMOR_SLOTS.map(s => `leather_${s}`),
  jeweler: ['neck', 'ring', 'trinket', 'relic'],
  luthier: ['lute', 'horn', 'drum', 'bow', 'thrown', 'staff', 'wand'],
};
export const CONSUMABLES = {
  healing_tonic: { name: 'Restock Tonic', effect: 'heal', base: 40, per: 18, herb: 2, reagent: 'slime_gel' },
  vigor_elixir: { name: 'Double-Shift Elixir', effect: 'buff', stat: 'sta', base: 3, per: 1.2, herb: 2, reagent: 'bone_dust' },
  focus_draught: { name: 'Fine-Print Draught', effect: 'buff', stat: 'int', base: 3, per: 1.2, herb: 2, reagent: 'spore_powder' },
  calm_soda: { name: 'Calm-Down Soda', effect: 'buff', stat: 'resist_cc', base: 4, per: 1.5, herb: 2, reagent: 'ecto_essence' },
  shiv_poison: { name: 'Clearance Poison', effect: 'poison', base: 6, per: 2.5, herb: 1, reagent: 'wing_membrane' },
  pepper_bomb: { name: 'Pepper Spray Flask', effect: 'damage', base: 30, per: 12, herb: 1, reagent: 'pepper_oil' },
};
// Drinking, applying and throwing them (game.js useConsumable; the server's use_consumable). One rule per
// effect: which cooldown it shares (category), how long that is, and how long the effect lasts.
//   heal    potion: heals `potency` health at once
//   buff    elixir: +potency of the item's stat for the duration; one elixir per stat at a time
//   poison  poison: your direct hits leave a poison (potency x tickShare every `tick` s for `dotSecs`)
//   damage  flask:  thrown at the target (range, radius): potency magic damage to each enemy in it
export const CONSUMABLE_USE = {
  heal: { category: 'potion', cooldown: 45, duration: 0 },
  buff: { category: 'elixir', cooldown: 0, duration: 600 },
  poison: { category: 'poison', cooldown: 0, duration: 600, dotSecs: 6, tick: 2, tickShare: 0.5 },
  damage: { category: 'flask', cooldown: 30, duration: 0, range: 22, radius: 4 },
  // meal: eaten sitting still and out of combat: heals the dish's share of your health over eatSecs, then you are
  // Well Fed (the dish's stats, DISHES[id].stats) for the duration. One meal at a time; it runs alongside elixirs.
  meal: { category: 'meal', cooldown: 10, duration: 900, eatSecs: 8, peace: true },
};
export const consumableUse = item => CONSUMABLE_USE[item?.effect || CONSUMABLES[item?.id]?.effect] || null;

function gearMats(base, level) {
  const t = tierOf(level);
  const n = w => Math.max(1, Math.round(w * 6));
  const sw = slotWeight(base);
  const m = [];
  const add = (id, qty) => m.push({ id, qty });
  if (base.kind === 'armor') {
    const at = base.armorType;
    if (at === 'plate') { add(matOf('ore', t), n(sw)); add(matOf('hide', t), 1); add('flux', 1); }
    if (at === 'mail') { add(matOf('ore', t), n(sw) - 1 || 1); add('sinew', 1); add('flux', 1); }
    if (at === 'leather') { add(matOf('hide', t), n(sw)); add('thread', 1); }
    if (at === 'cloth') { add(matOf('cloth', t), n(sw)); add('thread', 2); }
  } else if (base.kind === 'jewel') {
    add(matOf('ore', t), 2); add(matOf('gem', t), 1);
  } else {
    const w = base.weaponType;
    if (['sword', 'mace', 'dagger', 'great_weapon'].includes(w)) { add(matOf('ore', t), n(sw * 0.8)); add(matOf('wood', t), 1); add(matOf('hide', t), 1); }
    if (w === 'shield') { add(matOf('ore', t), 4); add(matOf('wood', t), 2); }
    if (w === 'tome') { add(matOf('cloth', t), 3); add(matOf('hide', t), 1); add(matOf('herb', t), 1); }
    if (w === 'relic') { add(matOf('gem', t), 1); add('bone_dust', 2); }
    if (['lute', 'horn', 'drum'].includes(w)) { add(matOf('wood', t), 4); add('sinew', w === 'lute' ? 3 : 1); add('varnish', 1); if (w === 'drum') add(matOf('hide', t), 2); }
    if (w === 'bow') { add(matOf('wood', t), 4); add('sinew', 2); }
    if (w === 'thrown') { add(matOf('ore', t), 2); add(matOf('wood', t), 1); }
    if (w === 'staff') { add(matOf('wood', t), 5); add(matOf('gem', t), 1); }
    if (w === 'wand') { add(matOf('wood', t), 2); add(matOf('gem', t), 1); }
  }
  // Salvage feeds every craft: mid levels need dust, high levels need essence.
  if (level >= 10) add('glimmer_dust', level >= 19 ? 3 : 1);
  if (level >= 19) add('markdown_essence', 1);
  return m;
}

export const RECIPES = [];
for (const [prof, outs] of Object.entries(PROF_OUTPUTS)) {
  for (const baseId of outs) for (const level of RECIPE_LEVELS) {
    const base = BASE[baseId];
    const name = itemName(() => 0, base, level, 'common', {}, false);
    RECIPES.push({ id: `${prof}:${baseId}:${level}`, profession: prof, name, level, reqSkill: recipeSkill(level),
      output: { kind: 'gear', base: baseId }, mats: gearMats(base, level) });
  }
}
for (const [cid, c] of Object.entries(CONSUMABLES)) for (const level of RECIPE_LEVELS) {
  const t = tierOf(level);
  if (MATERIALS[c.reagent].tier > t + 1) continue;   // pepper/mimic reagents only show up later
  RECIPES.push({ id: `alchemist:${cid}:${level}`, profession: 'alchemist', name: `${c.name} (rank ${RECIPE_LEVELS.indexOf(level) + 1})`,
    level, reqSkill: recipeSkill(level), output: { kind: 'consumable', id: cid },
    mats: [{ id: matOf('herb', t), qty: c.herb }, { id: c.reagent, qty: 1 }, { id: 'vial', qty: 1 }], yields: 2 });
}
// Trade Orders (Tim, 2026-12-21: "buy goods from a vendor, craft something and vendor it back for more than the goods
// are worth, so you can level and profit from crafting"). Every primary profession has one a recipe level: Trade
// Stock from any supplier plus the profession's own supply make a crate that any vendor buys back at its full price
// (vendorPrice: crates are not pawned at 15%), a little over what went in. An order takes TRADE.secs (the server
// holds you to it), so the profit is a steady trickle (econ-sim check 5a) and the XP (world.js xpForWork 'craft')
// a real way to level (check 5b). A crate sells to shop customers for the same price, so a shelf is no better.
export const TRADE = { secs: 10, stockQty: 2, profit: L => Math.max(1, Math.round(0.2 * (1 + 0.8 * L))) };
export const TRADE_GOODS = { armorsmith: ['flux', 'Display Breastplates'], weaponsmith: ['flux', 'Practice Blades'], tailor: ['thread', 'Bolt-End Aprons'],
  leatherworker: ['thread', 'Stitched Belts'], alchemist: ['vial', 'Bottled Tonics'], jeweler: ['flux', 'Costume Rings'], luthier: ['varnish', 'Tin Whistles'],
  cooking: ['cooking_salt', 'Boxed Lunches'] };   // cooking stops at 300, so it has no orders above level 19; the shared TRADE clock means no extra orders
const TRADE_GRADE = ['Flimsy', 'Plain', 'Sturdy', 'Decent', 'Fine', 'Choice', 'Superior', 'Deluxe', 'Masterly'];
for (const [prof, [supply, noun]] of Object.entries(TRADE_GOODS)) RECIPE_LEVELS.forEach((level, k) => {
  if (prof === 'cooking' && recipeSkill(level) > MAX_GATHER_SKILL) return;
  const t = tierOf(level), stock = TRADE_STOCK[t - 1][0], id = `trade_${prof}_${level}`;
  const mats = [{ id: stock, qty: TRADE.stockQty }, { id: supply, qty: 1 }];
  const cost = mats.reduce((s, m) => s + MATERIALS[m.id].fair * m.qty, 0);
  mat(id, `Crate of ${TRADE_GRADE[k]} ${noun}`, t, 'craft', cost + TRADE.profit(level), 'trade');
  RECIPES.push({ id: `${prof}:trade:${level}`, profession: prof, name: `Trade Order: ${TRADE_GRADE[k]} ${noun}`, level, reqSkill: recipeSkill(level),
    output: { kind: 'trade', id }, mats, yields: 1, trade: true });
});
// Wool from your own sheep: a tailor's blanket, sold like a Trade Order's crate (any vendor, full price).
mat('trade_wool_blanket', 'Till-Roll Wool Blanket', 1, 'craft', 36, 'trade');
RECIPES.push({ id: 'tailor:wool_blanket:4', profession: 'tailor', name: 'Till-Roll Wool Blanket', level: 4, reqSkill: recipeSkill(4),
  output: { kind: 'trade', id: 'trade_wool_blanket' }, mats: [{ id: 'farm_wool', qty: 3 }, { id: 'thread', qty: 1 }], yields: 1, trade: true });
export const tradeProfit = recipe => MATERIALS[recipe.output.id].fair - recipe.mats.reduce((s, m) => s + MATERIALS[m.id].fair * m.qty, 0);

// ---------------------------------------------------------------------------------------------
// Fishing and Cooking (Tim, 2026-12-21: "add fishing and cooking professions"). docs/ITEMS.md "Fishing and Cooking".
//
// Fishing: stand by any water (js/water.js lakes and rivers, ponds, bays, the town's own water), cast, wait for the
// bite and reel in while it lasts. The zone's tier decides the fish and the skill it takes (gatherSkill(tier), as for
// herbs and ore). Every tier has five catches: junk, a river fish, a lake fish (standing water), a prize fish and a
// trophy. More skill than the water asks for means less junk and more prizes. Online the server rolls the catch.
export const FISHING = { reach: 7, waitMin: 4, waitMax: 8, biteSecs: 2.5, castSecs: 3.5 };   // reach: metres from the water's edge; castSecs: the server's least time between catches
export const FISH_CLASSES = {      // weight at the tier's own skill -> weight at 60 above it, and value x TIER_FAIR (junk: a flat 1g)
  junk: { w: [16, 6], mult: 0, text: 'Not a fish.' },
  river: { w: [60, 58], mult: 1, text: 'Runs in rivers and streams. Good in a pan.' },
  lake: { w: [60, 58], mult: 1, text: 'Sulks in still water. Good in a stew.' },
  prize: { w: [20, 29], mult: 2.5, text: 'A prize catch. Diners ask for it by name.' },
  trophy: { w: [4, 7], mult: 8, text: 'A trophy. Mount it, sell it, or serve it at a feast.' },
};
export const FISH_CLASS_IDS = Object.keys(FISH_CLASSES);
const FISH_NAMES = [   // per tier: junk, river, lake, prize, trophy
  ['Soggy Flip-Flop', 'Drainpipe Minnow', 'Cellar Carp', 'Coupon Trout', 'Golden Guppy'],
  ['Waterlogged Receipt', 'Mossback Perch', 'Sporefin Bream', 'Bargain Bass', 'Blue-Ribbon Bluegill'],
  ['Rusty Cart Wheel', 'Grave Gudgeon', 'Bog Eel', 'Pallbearer Pike', 'Ghost Koi'],
  ['Charred Tin Can', 'Emberscale Dace', 'Ashpond Catfish', 'Cinder Salmon', 'Phoenix Sturgeon'],
  ['Block of Old Ice', 'Frostfin Char', 'Icepond Whitefish', 'Lantern Cod', 'Last-Aisle Leviathan'],
];
const slug = name => name.toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');
export const FISH = [];            // FISH[(tier - 1) * 5 + class]
FISH_NAMES.forEach((names, t) => names.forEach((name, k) => {
  const cls = FISH_CLASS_IDS[k], id = 'fish_' + slug(name);
  mat(id, name, t + 1, 'fishing', cls === 'junk' ? 1 : Math.round(TIER_FAIR[t] * FISH_CLASSES[cls].mult), 'fish_' + cls);
  MATERIALS[id].fish = cls;
  FISH.push(id);
}));
export const isFish = id => MATERIALS[id]?.source === 'fishing';
export const fishOf = (tier, cls) => FISH[(Math.min(5, Math.max(1, tier | 0)) - 1) * FISH_CLASS_IDS.length + FISH_CLASS_IDS.indexOf(cls)];
// Odds of each catch in water of this tier. water: 'river' or 'lake' (every other water counts as a lake).
export function fishOdds(tier, water, skill) {
  const m = Math.min(1, Math.max(0, (skill || 0) - gatherSkill(tier)) / 60), out = {};
  for (const c of FISH_CLASS_IDS) if (c !== (water === 'river' ? 'lake' : 'river')) out[c] = FISH_CLASSES[c].w[0] + (FISH_CLASSES[c].w[1] - FISH_CLASSES[c].w[0]) * m;
  return out;
}
// catchFish({ tier, water, skill, rng }) -> { ok, mat, cls, skillUp, reason? }
export function catchFish({ tier = 1, water = 'lake', skill = 0, rng: r } = {}) {
  const req = gatherSkill(tier);
  if (skill < req) return { ok: false, reason: `needs fishing ${req}` };
  const cls = weighted(r, fishOdds(tier, water, skill));
  return { ok: true, mat: makeMat(fishOf(tier, cls), 1), cls, skillUp: r() < gatherSkillUpChance(skill, req) };
}

// Cooking: six dishes a tier, each its own item with fixed stats and no quality roll, so they stack. Eating one
// (CONSUMABLE_USE.meal) heals `heal` of your maximum health and leaves you Well Fed with `stats`. attack, spell and
// healing power all count the same in a fight (fight.js gearBonuses), so fry, pie and soup differ only in what they
// are made of and who asks for them.
const MEAL_STATS = { power: L => Math.round(6 + 0.6 * L), sta: L => Math.round(2 + 0.5 * L), resist_cc: L => Math.round(4 + 0.5 * L) };
export const DISH_KINDS = {        // extra: cooking skill over the tier's own
  stew: { extra: 0, heal: 0.4, stats: L => ({ sta: MEAL_STATS.sta(L) }), mats: t => [[fishOf(t, 'lake'), 1], [matOf('herb', t), 1], ['cooking_salt', 1]] },
  fry: { extra: 5, heal: 0.4, stats: L => ({ attack_power: MEAL_STATS.power(L) }), mats: t => [[fishOf(t, 'river'), 1], ['cooking_oil', 1], ['flour', 1]] },
  soup: { extra: 10, heal: 0.4, stats: L => ({ healing_power: MEAL_STATS.power(L) }), mats: t => [[matOf('herb', t), 2], ['cooking_salt', 1]] },
  pie: { extra: 20, heal: 0.4, stats: L => ({ spell_power: MEAL_STATS.power(L) }), mats: t => [[MUSHROOMS[(t - 1) * MYCO_CLASS_IDS.length + 1], 1], ['flour', 1], ['cooking_oil', 1]] },
  supper: { extra: 30, heal: 0.5, stats: L => ({ resist_cc: MEAL_STATS.resist_cc(L), sta: MEAL_STATS.sta(L) }), mats: t => [[fishOf(t, 'prize'), 1], [matOf('herb', t), 1], ['cooking_oil', 1]] },
  roast: { extra: 15, heal: 0.45, stats: L => ({ healing_power: MEAL_STATS.power(L), sta: MEAL_STATS.sta(L) }), mats: t => [[matOf('root', t), 2], [matOf('crop', t), 1], ['cooking_oil', 1]] },
  crumble: { extra: 35, heal: 0.5, stats: L => ({ spell_power: MEAL_STATS.power(L), resist_cc: MEAL_STATS.resist_cc(L) }), mats: t => [[matOf('fruit', t), 2], ['farm_milk', 1], ['flour', 1]] },
  feast: { extra: 45, heal: 0.6, stats: L => ({ attack_power: MEAL_STATS.power(L), sta: MEAL_STATS.sta(L), resist_cc: MEAL_STATS.resist_cc(L) }), mats: t => [[fishOf(t, 'trophy'), 1], [fishOf(t, 'lake'), 1], [fishOf(t, 'river'), 1], [matOf('herb', t), 2], ['cooking_salt', 1]] },
};
const DISH_NAMES = {
  stew: ['Cellar Carp Stew', 'Bream in Broth', 'Jellied Bog Eel', 'Ashpond Gumbo', 'Whitefish Chowder'],
  fry: ['Pan-Fried Minnow', 'Skillet Perch', 'Blackened Gudgeon', 'Ember-Grilled Dace', 'Frostfin Fish Sticks'],
  soup: ['Cellar Thyme Soup', 'Sage Dumpling Soup', 'Gravebloom Broth', 'Emberleaf Bisque', 'Frostmint Soup'],
  pie: ['Button Mushroom Pie', 'Thicket Oyster Pasty', 'Bog Shiitake Skewers', 'Ember Chanterelle Tart', 'Snowcap Hot Pot'],
  supper: ['Coupon Trout Supper', 'Bargain Bass Bake', 'Pallbearer Pike Pie', 'Cinder Salmon Fillet', 'Lantern Cod and Chips'],
  roast: ['Lumpy Potato Roast', 'Bubble and Moss', 'Beet and Pumpkin Bake', 'Fire-Roast Corn and Yam', 'Snow Pea Gratin'],
  crumble: ['Bruised Apple Crumble', 'Puddle Pear Cobbler', 'Coffin Plum Clafoutis', 'Ember Cherry Pie', 'Glacier Peach Melba'],
  feast: ['Golden Guppy Platter', 'Blue-Ribbon Fish Fry', 'Ghost Koi Banquet', 'Phoenix Sturgeon Feast', 'Leviathan Last Supper'],
};
const DISH_LEVEL = [3, 8, 13, 18, 23];     // world.js TIER_LEVEL
export const DISHES = {};
for (let t = 1; t <= 5; t++) for (const [kind, k] of Object.entries(DISH_KINDS)) {
  const name = DISH_NAMES[kind][t - 1], id = 'dish_' + slug(name), level = DISH_LEVEL[t - 1], stats = k.stats(level), stat = Object.keys(stats)[0];
  const mats = k.mats(t).map(([m, qty]) => ({ id: m, qty })), cost = mats.reduce((s, m) => s + MATERIALS[m.id].fair * m.qty, 0);
  DISHES[id] = { id, name, dish: kind, tier: t, level, effect: 'meal', stat, stats, heal: k.heal, base: stats[stat], per: 0, fair: Math.round(cost * 1.25) + 1 };
  CONSUMABLES[id] = DISHES[id];
  RECIPES.push({ id: 'cooking:' + id.slice(5) + ':' + level, profession: 'cooking', name, level, reqSkill: gatherSkill(t) + k.extra, output: { kind: 'dish', id }, mats, yields: 1 });
}
export const isDish = it => !!DISHES[it?.id];
export function makeDish(id, qty = 1) {
  const d = DISHES[id];
  return { type: 'consumable', id, name: d.name, level: d.level, effect: 'meal', stat: d.stat, potency: d.base, qty, rarity: 'common', fair: d.fair, tradable: true, bound: false };
}
export const dishText = id => { const d = DISHES[id]; return `Heals ${Math.round(d.heal * 100)}% of your health over ${CONSUMABLE_USE.meal.eatSecs} s, then Well Fed: ${Object.entries(d.stats).map(([s, v]) => `+${v} ${s === 'resist_cc' ? 'Composure' : STAT_NAMES[s]}`).join(', ')} for ${CONSUMABLE_USE.meal.duration / 60} min.`; };

// ---------------------------------------------------------------------------------------------
// The siege endgame (docs/SIEGE.md): what only the Understock gives, and what is made of it. All of it carries siege: true
// (the seed generators leave those rows to the siege migrations), and it stands last here, so nothing before it moves.
// The lanyard is money at the merchant below; a vendor pays next to nothing for it, a player may pay what he likes.
export const SIEGE_CURRENCY = 'lost_lanyard';
const siegeMat = (id, name, fair, use = 'understock') => { mat(id, name, 5, 'understock', fair, use); MATERIALS[id].siege = true; };
siegeMat(SIEGE_CURRENCY, 'Lost Lanyard', 1, 'currency');
[['understock_steel', 'Unstamped Steel', 110], ['understock_shelfwood', 'Wood From No Tree', 110],      // the Loading Dock
  ['understock_skylight', 'Bottled Skylight', 140],                                                      // the Skylight
  ['understock_sporesilk', 'Sporesilk', 130], ['understock_damphide', 'Damp Hide', 130],                 // the Damp Section
  ['understock_stardust', 'Loose Stardust', 180],                                                        // the Astral Aisle
  ['understock_bone', 'Catalogued Bone', 180],                                                           // the Bone Stacks
  ['understock_goldleaf', 'Executive Gold Leaf', 260], ['understock_ink', "Founder's Ink", 2400],        // Head Office; the ink: its bosses
].forEach(([id, name, fair]) => siegeMat(id, name, fair));

// The best things anybody can make: level 25, and never less than masterwork. recipe.floor is the lowest quality they can come
// out with (100: masterwork; 101, the Founder's own pieces: the best quality there is), so an item is one the usual rules could
// have rolled, on the luckiest day. The server rolls the same: greatest(the rolled quality, floor).
const SIEGE_NAMES = {   // the word before the noun, per material family; weapons and jewels have names of their own
  plate: 'Unstamped', mail: 'Starlink', leather: 'Damp-Hide', cloth: 'Sporesilk',
  neck: 'Skylight Pendant', ring: 'Skylight Band', trinket: 'Pocket Eclipse', relic: 'Catalogued Knuckle', sword: 'Stock-Taker', mace: 'Final Reminder', dagger: 'Paper Cut', great_weapon: 'Bulk Discount',
  shield: 'Bay Door Shield', tome: 'Book of Everything Owed', lute: 'Hold-Music Lute', horn: 'Closing-Time Horn', drum: 'Hollow Shelf Drum', bow: 'Long Reach Bow', thrown: 'Falling Stars', staff: 'Staff of the Staff', wand: 'Laser Pointer',
};
const siegeName = b => (b.kind === 'armor' ? `${SIEGE_NAMES[b.armorType]} ${ARMOR_NOUN[b.armorType][b.slot]}` : SIEGE_NAMES[b.id]);
function siegeMats(b) {
  const n = Math.max(2, Math.round(slotWeight(b) * 5)), u = 'understock_';
  const [main, side] = b.kind === 'armor' ? { plate: ['steel', 'bone'], mail: ['steel', 'stardust'], leather: ['damphide', 'bone'], cloth: ['sporesilk', 'stardust'] }[b.armorType]
    : b.kind === 'jewel' ? ['skylight', 'stardust'] : { shield: ['steel', 'shelfwood'], tome: ['sporesilk', 'bone'], relic: ['bone', 'skylight'], staff: ['shelfwood', 'skylight'], wand: ['shelfwood', 'skylight'], bow: ['shelfwood', 'damphide'], thrown: ['steel', 'stardust'],
      lute: ['shelfwood', 'sporesilk'], horn: ['bone', 'shelfwood'], drum: ['shelfwood', 'damphide'] }[b.weaponType] || ['steel', 'bone'];
  return [{ id: u + main, qty: n }, { id: u + side, qty: Math.max(1, Math.round(n / 2)) }, { id: 'markdown_essence', qty: 2 }, { id: 'clearance_crystal', qty: 1 }];
}
export const SIEGE_CRAFT = { reqSkill: 400, signatureSkill: 450 };
const SIGNATURES = { armorsmith: ['plate_chest', 'mail_chest'], weaponsmith: ['sword', 'mace', 'dagger', 'great_weapon'], tailor: ['cloth_chest'], leatherworker: ['leather_chest'], jeweler: ['neck', 'trinket'], luthier: ['lute', 'bow', 'staff', 'wand'] };
for (const [prof, outs] of Object.entries(PROF_OUTPUTS)) {
  for (const baseId of outs) RECIPES.push({ id: `${prof}:siege_${baseId}:${MAX_LEVEL}`, profession: prof, name: siegeName(BASE[baseId]), level: MAX_LEVEL, reqSkill: SIEGE_CRAFT.reqSkill,
    output: { kind: 'gear', base: baseId }, mats: siegeMats(BASE[baseId]), floor: 100, siege: true });
  for (const baseId of SIGNATURES[prof]) RECIPES.push({ id: `${prof}:founders_${baseId}:${MAX_LEVEL}`, profession: prof, name: `Founder's ${siegeName(BASE[baseId])}`, level: MAX_LEVEL, reqSkill: SIEGE_CRAFT.signatureSkill,
    output: { kind: 'gear', base: baseId }, mats: [...siegeMats(BASE[baseId]), { id: 'understock_goldleaf', qty: 4 }, { id: 'understock_ink', qty: 1 }], floor: 101, siege: true });
}

export const RECIPE = Object.fromEntries(RECIPES.map(x => [x.id, x]));

// Crafter state: one primary profession at a time, any number of secondaries.
export function newCrafter(name = 'you') {
  return { name, primary: null, primarySkill: 0, secondary: Object.fromEntries(SECONDARY.map(s => [s, 0])) };
}
// Switching primaries throws away the old skill (one speciality at a time).
export function setPrimary(crafter, prof) {
  if (!PRIMARY.includes(prof)) throw new Error('not a primary profession: ' + prof);
  if (crafter.primary !== prof) { crafter.primary = prof; crafter.primarySkill = 0; }
  return crafter;
}

// Quality odds, Dark Age of Camelot style: 94-99 normally, skill over the recipe shifts the
// odds up, 100 is masterwork, 101 only for a crafter at max skill.
const Q_LOW = [30, 25, 20, 13, 8, 4];      // 94..99 at no margin
const Q_HIGH = [4, 9, 16, 24, 27, 20];     // 94..99 at full margin
// floor: a siege recipe's lowest quality (recipe.floor); everything under it counts as it.
export function qualityOdds(skill, reqSkill, floor = 0) {
  const lean = Math.min(1, Math.max(0, skill - reqSkill) / 200);
  const p101 = skill >= MAX_CRAFT_SKILL ? 0.005 + 0.02 * lean : 0;
  const p100 = 0.004 + 0.036 * lean;
  const w = Q_LOW.map((x, i) => x + (Q_HIGH[i] - x) * lean);
  const sum = w.reduce((a, b) => a + b, 0);
  const rest = 1 - p100 - p101;
  const odds = {};
  w.forEach((x, i) => { odds[94 + i] = (x / sum) * rest; });
  odds[100] = p100; odds[101] = p101;
  if (floor) for (let q = 94; q < floor; q++) { odds[floor] += odds[q]; odds[q] = 0; }
  return odds;
}
export function rollQuality(r, skill, reqSkill) {
  return Number(weighted(r, qualityOdds(skill, reqSkill)));
}
// WoW-style skill-ups: certain at the requirement, fading over `window` points above it, but never under
// `floor` while below the cap. Both numbers matter. Recipe levels are 45 skill points apart and gathering tiers
// 60, so a window shorter than that (it was 40 and 50, with no floor) left every craft stuck below its second
// recipe level and every gatherer below tier 2; and the floor is what carries a crafter from the top recipes
// (360 + window) to 500, where quality 101 lives. The database reads these from the seed (config skill_up).
export const SKILL_UP = { craft: { window: 60, floor: 0.05 }, gather: { window: 80, floor: 0.05 } };
const skillUpChance = (k, skill, req) => Math.max(SKILL_UP[k].floor, Math.min(1, (req + SKILL_UP[k].window - skill) / SKILL_UP[k].window));
export const craftSkillUpChance = (skill, reqSkill) => skill >= MAX_CRAFT_SKILL ? 0 : skillUpChance('craft', skill, reqSkill);
export function hasMats(recipe, counts) { return recipe.mats.every(m => (counts[m.id] || 0) >= m.qty); }

// craft(recipe, crafter, rng, { forClass }) -> { ok, item?, quality?, skillUp, reason? }
// Mats are not consumed here: the caller removes recipe.mats from the bag (see hasMats).
export function craft(recipe, crafter, r, opts = {}) {
  if (typeof recipe === 'string') recipe = RECIPE[recipe];
  if (!recipe) return { ok: false, reason: 'unknown recipe' };
  if (isCooking(recipe)) {         // dishes and boxed lunches: no quality roll, and the skill is a gathering one
    const s = craftSkill(crafter, 'cooking');
    if (crafter.known && !crafter.known.includes('cooking')) return { ok: false, reason: 'learn Cooking first' };
    if (s < recipe.reqSkill) return { ok: false, reason: `needs Cooking ${recipe.reqSkill}` };
    const up = r() < gatherSkillUpChance(s, recipe.reqSkill);
    if (up) (crafter.secondary ||= {}).cooking = Math.min(MAX_GATHER_SKILL, s + 1);
    const made = recipe.output.kind === 'trade' ? makeMat(recipe.output.id, recipe.yields || 1) : { uid: uid(r), ...makeDish(recipe.output.id, recipe.yields || 1) };
    return { ok: true, item: made, quality: null, skillUp: up };
  }
  if (crafter.primary !== recipe.profession) return { ok: false, reason: `needs ${recipe.profession}` };
  if (crafter.primarySkill < recipe.reqSkill) return { ok: false, reason: `needs skill ${recipe.reqSkill}` };
  const quality = Math.max(recipe.floor || 0, rollQuality(r, crafter.primarySkill, recipe.reqSkill));
  let skillUp = false;
  if (r() < craftSkillUpChance(crafter.primarySkill, recipe.reqSkill)) {
    crafter.primarySkill = Math.min(MAX_CRAFT_SKILL, crafter.primarySkill + 1); skillUp = true;
  }
  let item;
  if (recipe.output.kind === 'trade') {
    item = makeMat(recipe.output.id, recipe.yields || 1);
  } else if (recipe.output.kind === 'gear') {
    item = makeItem(r, { base: recipe.output.base, level: recipe.level, rarity: QUALITY[quality].rarity,
      profile: opts.forClass, quality, crafter: crafter.name, ...(recipe.siege ? { name: 'Masterwork ' + recipe.name } : {}) });
  } else {
    const c = CONSUMABLES[recipe.output.id];
    const potency = Math.round((c.base + c.per * recipe.level) * QUALITY[quality].mult);
    item = { uid: uid(r), type: 'consumable', id: recipe.output.id, name: c.name, level: recipe.level, effect: c.effect,
      stat: c.stat || null, potency, quality, crafted: true, crafter: crafter.name, qty: recipe.yields || 1,
      rarity: QUALITY[quality].rarity === 'masterwork' ? 'masterwork' : 'common', tradable: true, bound: false };
    const matCost = recipe.mats.reduce((s, m) => s + MATERIALS[m.id].fair * m.qty, 0);
    item.fair = Math.max(2, Math.round(matCost * 0.75 * QUALITY[quality].mult));   // per unit (yields 2)
  }
  return { ok: true, item, quality, skillUp };
}

// ---------------------------------------------------------------------------------------------
// Gathering and salvage (secondary professions).
export const gatherSkillUpChance = (skill, req) => skill >= MAX_GATHER_SKILL ? 0 : skillUpChance('gather', skill, req);

// What claim_loot takes from a gatherer, held to that profession's skill (the server's list is the same).
export const GATHERING = ['herbalism', 'mining', 'skinning', 'lumberjacking', 'farming'];
export const SEED_CHANCE = { herbseed: 0.25, seed: 0.5, sapling: 0.2 };      // finding one with what you pick in the wild
// gather(prof, { tier, skill, rng, mat }) -> { ok, mats, skillUp, reason? }      mat: the node's own (farming needs it)
export function gather(prof, { tier = 1, skill = 0, rng: r, mat: own = null } = {}) {
  const req = gatherSkill(tier);
  if (!GATHERING.includes(prof)) return { ok: false, reason: 'not a gathering profession' };
  if (skill < req) return { ok: false, reason: `needs ${prof} ${req}` };
  const bonus = Math.min(1, (skill - req) / 100);
  const mats = [];
  const qty = () => 1 + (r() < 0.5 + 0.4 * bonus ? 1 : 0) + (r() < 0.2 * bonus ? 1 : 0);
  if (MATERIALS[own]?.source === 'understock') return { ok: true, mats: [makeMat(own, qty())], skillUp: r() < gatherSkillUpChance(skill, req) };      // the Understock's nodes give their own (js/siege/loot.js SIEGE_NODES)
  if (prof === 'herbalism') { mats.push(makeMat(matOf('herb', tier), qty())); if (r() < SEED_CHANCE.herbseed) mats.push(makeMat(matOf('herbseed', tier), 1)); }
  if (prof === 'lumberjacking') mats.push(makeMat(matOf('wood', tier), 1 + qty()));
  if (prof === 'farming') {
    const use = MATERIALS[own]?.source === 'farming' ? MATERIALS[own].use : 'root', find = { crop: 'seed', fruit: 'sapling' }[use];
    mats.push(makeMat(matOf(use, tier), qty()));
    if (find && r() < SEED_CHANCE[find]) mats.push(makeMat(matOf(find, tier), 1));
  }
  if (prof === 'mining') { mats.push(makeMat(matOf('ore', tier), qty())); if (r() < 0.12 + 0.08 * bonus) mats.push(makeMat(matOf('gem', tier), 1)); }
  if (prof === 'skinning') { mats.push(makeMat(matOf('hide', tier), qty())); if (r() < 0.30) mats.push(makeMat('sinew', 1)); }
  const skillUp = r() < gatherSkillUpChance(skill, req);
  return { ok: true, mats, skillUp };
}

// Salvage a gear item or a stack of monster goods into parts.
// salvage(item, { skill, rng }) -> { ok, mats, skillUp, reason? }
export function salvage(item, { skill = 0, rng: r } = {}) {
  const mats = [];
  if (item?.type === 'good') {
    const reagent = GOOD_REAGENTS[item.id];
    if (!reagent) return { ok: false, reason: 'cannot salvage that' };
    const req = gatherSkill(MATERIALS[reagent].tier);
    if (skill < req) return { ok: false, reason: `needs salvaging ${req}` };
    let n = 0;
    for (let i = 0; i < (item.qty || 1); i++) n += r() < 0.5 ? 2 : 1;
    mats.push(makeMat(reagent, n));
    return { ok: true, mats, skillUp: r() < gatherSkillUpChance(skill, req) };
  }
  if (item?.type !== 'gear') return { ok: false, reason: 'cannot salvage that' };
  const t = tierOf(item.level), req = gatherSkill(t);
  if (skill < req) return { ok: false, reason: `needs salvaging ${req}` };
  const b = BASE[item.base];
  const n = Math.max(1, Math.round(slotWeight(b) * between(r, 1, 3)));
  let use = 'ore';
  if (b.kind === 'armor') use = { plate: 'ore', mail: 'ore', leather: 'hide', cloth: 'cloth' }[b.armorType];
  else if (b.kind === 'weapon') {
    const w = b.weaponType;
    if (['bow', 'staff', 'wand', 'lute', 'horn', 'drum'].includes(w)) use = 'wood';
    else if (w === 'tome') use = 'cloth';
    else if (w === 'relic') use = 'gem';
  }
  mats.push(makeMat(matOf(use, t), use === 'gem' ? 1 : n));
  if (b.kind === 'jewel' && r() < 0.4) mats.push(makeMat(matOf('gem', t), 1));
  const ri = ['poor', 'common', 'uncommon', 'rare', 'epic', 'legendary', 'masterwork'].indexOf(item.rarity);
  if (ri >= 2) mats.push(makeMat('glimmer_dust', intBetween(r, 1, ri >= 4 ? 4 : 2)));
  if (ri === 3 && r() < 0.5) mats.push(makeMat('markdown_essence', 1));
  if (ri >= 4) mats.push(makeMat('markdown_essence', intBetween(r, 1, 2)));
  if (ri >= 5 || (ri === 4 && r() < 0.4)) mats.push(makeMat('clearance_crystal', 1));
  return { ok: true, mats, skillUp: r() < gatherSkillUpChance(skill, req) };
}

// ---------------------------------------------------------------------------------------------
// Tooltip lines for the client: [{ text, color }].
export function itemTooltip(item) {
  const lines = [{ text: item.name, color: RARITY[item.rarity]?.color || '#fff' }];
  if (item.type === 'gear') {
    const b = BASE[item.base];
    const what = b.kind === 'armor' ? `${item.armorType} ${b.slot}` : b.kind === 'jewel' ? b.jewel : `${item.weaponType.replace('_', ' ')}${item.hands === 2 ? ' (two-hand)' : ''}`;
    lines.push({ text: `${what} - item level ${item.level}`, color: '#ccc' });
    if (item.damage) lines.push({ text: `${item.damage.min}-${item.damage.max} damage, speed ${item.damage.speed} (${item.dps} dps)`, color: '#fff' });
    if (item.armor) lines.push({ text: `${item.armor} Armor`, color: '#fff' });
    for (const [s, v] of Object.entries(item.stats)) lines.push({ text: `+${v} ${STAT_NAMES[s]}`, color: '#1eff00' });
    if (item.crafted) lines.push({ text: `Quality ${item.quality}${item.crafter ? ` - made by ${item.crafter}` : ''}`, color: '#ffd100' });
    if (item.legendary && item.effect) lines.push({ text: item.effect, color: '#ff8000' });
    if (item.legendary && item.effectPvp) lines.push({ text: `Against players: ${item.effectPvp}`, color: '#c98a4a' });
    lines.push({ text: `Classes: ${equippersOf(item).join(', ')}`, color: '#aaa' });
    lines.push({ text: `Requires level ${item.reqLevel}`, color: '#aaa' });
  } else if (isDish(item)) {
    lines.push({ text: dishText(item.id), color: '#1eff00' });
  } else if (item.type === 'consumable') {
    lines.push({ text: `${item.effect} ${item.stat || ''} ${item.potency}`.replace(/\s+/g, ' '), color: '#1eff00' });
    lines.push({ text: `Quality ${item.quality}`, color: '#ffd100' });
  }
  lines.push({ text: `Fair price ${fairPrice(item)} - vendor pays ${vendorPrice(item)}`, color: '#ffd100' });
  return lines;
}
