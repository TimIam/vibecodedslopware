// Writes the reference data of the MMO backend from the game's own modules, so the database and the
// client can never disagree about ids, tables and numbers:
//   js/items.js    classes' gear rules, weapon types, bases, rarities, quality table, stat costs,
//                  materials, consumables and how they are used (CONSUMABLE_USE), recipes, skill caps,
//                  vendor rate, PvP drop bonus
//   js/net.js      RULES: the Bag of Holding On's size and bounty, the Register of First Sale's tip
//                  (numbers js/economy.js owns)
//   js/classes.js  class names and roles
//                  stack sizes (STACK_MAX), quest reward names, the legendary stat budget
//   js/story.js    races, questlines (rewards and prerequisites), the legendaries
//   js/world.js    the level curve (XP_TO_LEVEL), world quests: leveling, economy, repeatables,
//                  level-25 dailies (net.js questRows)
//   js/data.js     shop goods and their fair prices
//
//   node aisle-of-the-damned/tools/gen-backend-seed.mjs          rewrite the block in the migration
//   node aisle-of-the-damned/tools/gen-backend-seed.mjs --print  print it instead
//
// The block sits between "-- BEGIN GENERATED SEED" and "-- END GENERATED SEED" in the newest
// migration, supabase/migrations/20261220120000_aotd_mmo_fixes.sql (SEED_MIGRATION below).
// tools/backend-check.mjs fails when it is stale. The first migration, 20261218120000_aotd_mmo.sql
// (MIGRATION), is applied and frozen: its own copy of the block is what was applied then and is never
// rewritten. The block is INSERT ... ON CONFLICT DO UPDATE per table, so the newest one always wins
// (rows removed from the modules are not deleted). When this file has been applied too, add a new
// migration with the two marker lines and point SEED_MIGRATION at it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isFarming } from './gen-farming.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
export const MIGRATION = path.resolve(root, '../supabase/migrations/20261218120000_aotd_mmo.sql');            // applied, frozen
export const SEED_MIGRATION = path.resolve(root, '../supabase/migrations/20261220120000_aotd_mmo_fixes.sql');   // carries the current seed
const FLAT = { kill: 0.02, collect: 0.02, deliver: 0.015, gather: 0.015, bounty: 0.04, shop_order: 0.01 };
const flatXp = (r, W) => { const x = W.QUESTS.find(x => x.id === r.id); return r.xp_pct && x ? { xp: Math.round(W.xpToLevel(Math.min(x.level, W.MAX_LEVEL - 1)) * FLAT[x.type]), xp_pct: 0 } : null; };
// The level 25 siege endgame's rows have their own migrations (tools/gen-siege-sql.mjs).
export const isSiege = x => !!x.siege || x.source === 'understock';
export const MIGRATIONS = [MIGRATION, SEED_MIGRATION];                                                         // in the order they run
const BEGIN = '-- BEGIN GENERATED SEED (tools/gen-backend-seed.mjs; do not edit by hand)';
const END = '-- END GENERATED SEED';

// Constants items.js keeps private: read them from its source so they are never typed twice.
export function privateTables(src) {
  const grab = (name, open, close) => {
    const at = src.indexOf(`const ${name} = ${open}`);
    if (at < 0) throw new Error(`items.js no longer has ${name}`);
    const end = src.indexOf(close, at);
    return Function(`return ${src.slice(src.indexOf(open, at), end + 1)}`)();
  };
  return {
    STAT_COST: grab('STAT_COST', '{', '}'),
    SLOT_WEIGHT: grab('SLOT_WEIGHT', '{', '}'),
    Q_LOW: grab('Q_LOW', '[', ']'),
    Q_HIGH: grab('Q_HIGH', '[', ']'),
  };
}

export async function generate() {
  const imp = f => import(pathToFileURL(path.join(root, 'js', f)).href);
  const I = await imp('items.js');
  const C = await imp('classes.js');
  const S = await imp('story.js');
  const D = await imp('data.js');
  const W = await imp('world.js');
  const N = await imp('net.js');
  const P = privateTables(fs.readFileSync(path.join(root, 'js', 'items.js'), 'utf8'));

  const q = v => v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
  const arr = a => `'{${(a || []).map(x => `"${String(x).replace(/"/g, '\\"')}"`).join(',')}}'`;
  const js = o => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
  // Upserts keyed on the first column, so the same block can be re-applied after launch.
  const rows = (table, cols, list) => list.length
    ? `insert into aotd.${table} (${cols.join(', ')}) values\n${list.map(r => `  (${r.join(', ')})`).join(',\n')}\n` +
      `on conflict (${cols[0]}) do update set ${cols.slice(1).map(c => `${c} = excluded.${c}`).join(', ')};\n`
    : '';

  const out = [];
  out.push(rows('config', ['key', 'value'], [
    ['max_level', I.MAX_LEVEL], ['max_craft_skill', I.MAX_CRAFT_SKILL], ['max_gather_skill', I.MAX_GATHER_SKILL],
    ['vendor_rate', I.VENDOR_RATE], ['pvp_drop_bonus', Math.round((I.PVP.dropMult - 1) * 1000) / 1000],
    ['q_low', P.Q_LOW], ['q_high', P.Q_HIGH], ['group_size', 6],
    ['xp_to_level', W.XP_TO_LEVEL], ['skill_up', I.SKILL_UP], ['stack_max', I.STACK_MAX], ['reward_prefix', I.REWARD_PREFIX], ['legendary_stat_mult', I.LEGENDARY_STAT_MULT],
    // round 3: consumable rules (items.js), the Bag of Holding On and the Register of First Sale (net.js RULES, from js/economy.js)
    // (its 'meal' came with Fishing and Cooking: tools/gen-fishing-cooking.mjs adds it beside these)
    ['consumable_use', Object.fromEntries(Object.entries(I.CONSUMABLE_USE).filter(([k]) => k !== 'meal'))], ['bag_slots_holding_on', 27 /* 52 since 20261229170000_aotd_bag.sql (tools/backend-bag.mjs) */], ['goods_slot_bounty', N.RULES.goodsSlotBounty],
    ['register_tip', { pct: N.RULES.registerTipPct, capPerDay: N.RULES.registerTipCapPerDay }],
  ].map(([k, v]) => [q(k), js(v)])));
  out.push(rows('races', ['id', 'name', 'home'], Object.entries(S.RACES).map(([id, r]) => [q(id), q(r.name), q(r.region)])));
  out.push(rows('classes', ['id', 'name', 'roles', 'armor', 'primary_stats', 'main_hand', 'off_hand', 'ranged', 'instrument', 'uses', 'scale'],
    I.CLASS_IDS.map(id => {
      const g = I.CLASS_GEAR[id], c = C.CLASSES[id];
      if (!c) throw new Error(`classes.js has no ${id}`);
      return [q(id), q(c.name), arr(c.roles), q(g.armor), arr(g.primary), arr(g.main_hand), arr(g.off_hand), arr(g.ranged), arr(g.instrument), js(g.uses), js(g.scale || {})];
    })));
  out.push(rows('stat_cost', ['stat', 'cost'], I.STATS.map(s => [q(s), P.STAT_COST[s]])));
  out.push(rows('rarities', ['id', 'ord', 'lines', 'budget', 'value', 'crafted_only'],
    I.RARITIES.map((r, i) => [q(r.id), i, r.lines, r.budget, r.value, !!r.craftedOnly])));
  out.push(rows('quality', ['q', 'mult', 'extra', 'extra2', 'rarity'],
    Object.entries(I.QUALITY).map(([k, v]) => [k, v.mult, v.extra, v.extra2 || 0, q(v.rarity)])));
  out.push(rows('weapon_types', ['id', 'slot', 'hands', 'kind', 'offhand_ok', 'weight'],
    Object.values(I.WEAPON_TYPES).map(w => [q(w.id), q(w.slot), w.hands, q(w.kind), !!w.offhandOk, w.weight])));
  out.push(rows('bases', ['id', 'kind', 'armor_type', 'jewel', 'weapon_type', 'slot', 'slot_weight'],
    I.BASES.map(b => [q(b.id), q(b.kind), q(b.armorType), q(b.jewel), q(b.weaponType), q(b.slot),
      b.kind === 'armor' ? P.SLOT_WEIGHT[b.slot] : b.kind === 'jewel' ? P.SLOT_WEIGHT[b.jewel] : I.WEAPON_TYPES[b.weaponType].weight])));
  const defs = [];
  for (const [id, g] of Object.entries(D.GOODS).filter(([, x]) => !isSiege(x))) defs.push([q(id), q(g.name), q('goods'), g.fair, 'null', q('drop'), 'null', q(I.GOOD_REAGENTS[id] || null), 'null', 'null', 'null', 'null', I.STACK_MAX.good]);
  // mushrooms (source forage / mycology) came later: their rows are in 20261221130000_aotd_mycology.sql, checked by
  // tools/backend-world.mjs, so this applied seed block stays what it was
  // fish, dishes and pantry goods later still: the Fishing and Cooking migration, checked by tools/backend-fishing.mjs
  // Trade Orders' stock and crates came later too: 20261221160000_aotd_trade_orders.sql, checked by tools/backend-trade.mjs
  // ... and what the farming migration brought (tools/gen-farming.mjs), which also moved wood from Herbalism to Lumberjacking
  for (const m of Object.values(I.MATERIALS).filter(x => !isSiege(x) && !isFarming(x) && !['forage', 'mycology', 'fishing'].includes(x.source) && !['stock', 'trade', 'pantry'].includes(x.use))) defs.push([q(m.id), q(m.was || m.name), q('material'), m.fair, m.tier, q(m.source === 'lumberjacking' ? 'herbalism' : m.source), q(m.use), 'null', 'null', 'null', 'null', 'null', I.STACK_MAX.mat]);
  for (const [id, c] of Object.entries(I.CONSUMABLES).filter(([, x]) => !x.dish && !isSiege(x))) defs.push([q(id), q(c.name), q('consumable'), 1, 'null', q('craft'), 'null', 'null', q(c.effect), q(c.stat || null), c.base, c.per, I.STACK_MAX.consumable]);
  out.push(rows('item_defs', ['id', 'name', 'kind', 'fair', 'tier', 'source', 'use', 'reagent', 'effect', 'stat', 'potency_base', 'potency_per', 'max_qty'], defs));
  out.push(rows('recipes', ['id', 'profession', 'name', 'level', 'req_skill', 'output_kind', 'output_base', 'output_id', 'mats', 'yields', 'mat_cost'],
    I.RECIPES.filter(r => !isSiege(r) && !r.trade && !I.isCooking(r)).map(r => [q(r.id), q(r.profession), q(r.name), r.level, r.reqSkill, q(r.output.kind), q(r.output.base || null), q(r.output.id || null),
      js(r.mats), r.yields || 1, r.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0)])));
  out.push(rows('quests', ['id', 'title', 'line_kind', 'min_level', 'race', 'class', 'prereqs', 'prereqs_any', 'gold', 'xp', 'xp_pct', 'reward_items', 'reward_goods', 'reward_title', 'repeat', 'min_secs'],
    // the notice-board quests' XP was flat then; 20261225090000_aotd_quest_xp.sql made it a percent of the player's level (tools/backend-xp.mjs)
    // and 20261225170000_aotd_zone_quests.sql brought the zones' own lines (added: tools/gen-zone-quests.mjs)
    N.questRows(S, { ...W, QUESTS: W.QUESTS.filter(x => !x.added && !isSiege(x)) }).map(r => ({ ...r, ...flatXp(r, W) })).map(r => [q(r.id), q(r.title), q(r.line_kind), r.min_level, q(r.race), q(r.class), arr(r.prereqs), arr(r.prereqs_any), r.gold, r.xp, r.xp_pct,
      arr(r.reward_items), js(r.reward_goods), q(r.reward_title), q(r.repeat), r.min_secs])));
  out.push(rows('legendaries', ['id', 'name', 'class', 'base', 'slot', 'effect'],
    Object.entries(S.LEGENDARIES).map(([id, l]) => {
      if (l.base && !I.BASE[l.base]) throw new Error(`legendary ${id}: items.js has no base ${l.base}`);
      return [q(id), q(l.name), q(l.class), q(l.base || null), q(l.slot), q((l.effect.pve || l.effect.shop || '').replace('becomes 52 slots', 'becomes 27 slots' /* 20261229170000_aotd_bag.sql has the rest */))];
    })));
  return `${BEGIN}\n${out.join('\n')}${END}`;
}

export function splice(sqlText, block) {
  const a = sqlText.indexOf(BEGIN), b = sqlText.indexOf(END);
  if (a < 0 || b < 0) throw new Error('generated-seed markers missing from the migration');
  return sqlText.slice(0, a) + block + sqlText.slice(b + END.length);
}
export function current(sqlText) {
  const a = sqlText.indexOf(BEGIN), b = sqlText.indexOf(END);
  return a < 0 || b < 0 ? null : sqlText.slice(a, b + END.length);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const block = await generate();
  if (process.argv.includes('--print')) console.log(block);
  else {
    const sql = fs.readFileSync(SEED_MIGRATION, 'utf8');
    fs.writeFileSync(SEED_MIGRATION, splice(sql, block));
    console.log(`wrote ${block.split('\n').length} lines into ${path.relative(process.cwd(), SEED_MIGRATION)}`);
  }
}
