// Checks the Aisle of the Damned backend against the game's own modules.
// Run: node aisle-of-the-damned/tools/backend-check.mjs
//
// The backend is two migrations, run in order: 20261218120000_aotd_mmo.sql (applied; frozen, its text is
// pinned by a hash here) and 20261220120000_aotd_mmo_fixes.sql (the follow-up: world.js levels, items.js
// stack sizes, minted quest rewards, the current generated seed, and round 3: use_consumable, the Bag of
// Holding On's 27 slots and goods slot, the Register of First Sale's cashier and tips, listing age, the
// seller's level and looted_by). Everything below reads both.
//
// 1. Static checks on the migrations: every function pins search_path, every player RPC checks who is
//    calling, nothing is granted to anon, every table has RLS, the only player write is moving fixtures,
//    money paths lock rows.
// 2. The generated reference block in the follow-up migration is current (tools/gen-backend-seed.mjs), the
//    first migration is unchanged, and the backend-only numbers match js/net.js RULES.
// 3. A JS copy of the server's gear check (stat rules + stat budget) accepts every item items.js can
//    make (thousands of loot rolls and crafts) and rejects tampered ones.
// 4. js/net.js rules and an offline playthrough (sign in, join, create, loot, equip, buy, PvP, craft,
//    salvage, quests).
// 5. If @electric-sql/pglite can be imported (installed, or AOTD_PGLITE=<path to the package folder>),
//    both migrations run on a real in-memory Postgres and the SQL is compared with items.js and world.js
//    function by function (fair price, gear check, can-equip, quality odds, levels), then the RPCs are
//    played as users (quest rewards minted, stacks capped).
// 7. Mycology (tools/backend-mycology.mjs): the mushroom migration against items.js and net.js, then its RPCs on PGlite.
// 8. The Cart Golem's basket (tools/backend-cart.mjs): the cart container, move_item and spill_cart, offline and on PGlite.
// 10. Corpse runs (tools/backend-corpse.mjs): report_death, owner-only PvE bodies, the Lost and Found, offline and on PGlite.
// 11. The studio flat (tools/backend-home.mjs): every character's home, its 8-fixture cap and its bank chest, on PGlite.
// 12. Fishing and Cooking (tools/backend-fishing.mjs): the data against items.js, catch_fish, cooking, dishes, and what a cheater would try, on PGlite.
// 13. Town merchants (tools/backend-market.mjs): every offer of every counter bought once, and what must be refused, on PGlite.
// 14. Playing together (tools/backend-social.mjs): groups, private chat, friends, syndicates and what a cheater would try, on PGlite.
// 15. Buying back (tools/backend-buyback.mjs): what was sold to a shopkeeper comes back whole, and what a cheater would try, on PGlite.
// 17. The siege endgame (tools/backend-siege.mjs): who holds a keep, warbands, the Understock's loot, the merchant and what a cheater would try, on PGlite.
// 6. The massive world (tools/backend-world.mjs): static checks on the two massive-world migrations, then every
//    migration in order on PGlite and the property RPCs played as players, plus the one-time save conversion.
//      npm i --prefix <scratch dir> @electric-sql/pglite
//      AOTD_PGLITE=<scratch dir>/node_modules/@electric-sql/pglite node aisle-of-the-damned/tools/backend-check.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as N from '../js/net.js';
import * as I from '../js/items.js';
import { GOODS, FIXTURES } from '../js/data.js';
import * as S from '../js/story.js';
import * as WQ from '../js/world.js';
import { ECON } from '../js/economy.js';
import { rng } from '../js/rng.js';
import { generate, current, privateTables, MIGRATION, SEED_MIGRATION } from './gen-backend-seed.mjs';
import { checkWorld } from './backend-world.mjs';
import { checkMycology } from './backend-mycology.mjs';
import { checkXp } from './backend-xp.mjs';
import { checkTradeOrders } from './backend-trade.mjs';
import { checkCart } from './backend-cart.mjs';
import { checkCorpseRun, CORPSE_MIGRATION } from './backend-corpse.mjs';
import { checkHome } from './backend-home.mjs';
import { checkFishingCooking } from './backend-fishing.mjs';
import { checkMarket } from './backend-market.mjs';
import { checkFarm } from './backend-farming.mjs';
import { checkBuyBack } from './backend-buyback.mjs';
import { checkRaise } from './backend-raise.mjs';
import { checkSiege } from './backend-siege.mjs';
import { checkAgents } from './backend-agents.mjs';
import { checkDestroy } from './backend-destroy.mjs';
import { checkCharacters } from './backend-characters.mjs';
import { checkSwap } from './backend-swap.mjs';
import { checkCommission } from './backend-commission.mjs';
import { checkBag } from './backend-bag.mjs';
import { checkFly } from './backend-fly.mjs';
import { checkSocial } from './backend-social.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const sql1 = fs.readFileSync(MIGRATION, 'utf8'), sql2 = fs.readFileSync(SEED_MIGRATION, 'utf8');
const sql = sql1 + '\n' + sql2;                    // what the database has run, in order
// The first migration is applied (parts of it live): it must stay byte for byte what was applied.
const APPLIED_SHA256 = '426a90d391fb6a634d62dd22beb1165b9b0cf83793e9fa853cfd5525e252ee1b';
let pass = 0, failed = 0;
const ok = (cond, msg) => { if (cond) pass++; else { failed++; console.error('FAIL', msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)?.slice(0, 300)} !== ${JSON.stringify(b)?.slice(0, 300)}`);
const noComments = sql.replace(/--[^\n]*/g, '');

// ---- 1. static -------------------------------------------------------------------------------------
// every definition in order; a function the follow-up replaces is judged by its newest body
const allFns = [...noComments.matchAll(/create (?:or replace )?function (aotd\.\w+)\(([^)]*)\)[\s\S]*?\$\$([\s\S]*?)\$\$;/g)]
  .map(m => ({ name: m[1], head: m[0].slice(0, m[0].indexOf('$$')), body: m[3] }));
const fns = [...new Map(allFns.map(f => [f.name, f])).values()];
ok(fns.length > 60, `found ${fns.length} functions`);
eq(crypto.createHash('sha256').update(sql1.replace(/\r\n/g, '\n')).digest('hex'), APPLIED_SHA256, 'the applied migration 20261218120000_aotd_mmo.sql is unchanged (put changes in a new migration)');
ok(!/create function /.test(sql2.replace(/--[^\n]*/g, '')), 'the follow-up migration only uses create or replace function (safe to run twice)');
ok(!/ as \$\s*$/m.test(sql) && !/^\$;$/m.test(sql), 'every function body is $$-quoted (no lone $)');
for (const f of fns) ok(/set search_path = ''/.test(f.head), `${f.name} pins search_path`);
const grantBlocks = [...noComments.matchAll(/grant execute on function([\s\S]*?)to authenticated;/g)].map(m => [...m[1].matchAll(/(aotd\.\w+)\(/g)].map(x => x[1]));
const granted = grantBlocks.at(-1);
eq(grantBlocks.length, 2, 'both migrations end with the player grant list');
const NEW_RPCS = ['aotd.use_consumable', 'aotd.set_goods_slot'];
eq(granted, [...grantBlocks[0], ...NEW_RPCS], 'the follow-up grants players the first migration\'s RPCs plus use_consumable and set_goods_slot, nothing else');
ok(/revoke all on all functions in schema aotd from public, anon, authenticated;/.test(sql2), 'the follow-up takes PUBLIC execute back from its new functions');
for (const internal of ['aotd.reward_gear', 'aotd.reward_legendary', 'aotd.xp_to_level', 'aotd.level_for_xp', 'aotd.has_unlock', 'aotd.bag_slots', 'aotd.looter']) ok(fns.some(f => f.name === internal) && !granted.includes(internal), `${internal} is not callable by players`);
const helpers = new Set(['aotd.on_server', 'aotd.can_use_topic', 'aotd.valid_protected', 'aotd.server_list']);
for (const g of granted) {
  const f = fns.find(x => x.name === g);
  ok(f, `granted function ${g} exists`);
  if (!f) continue;
  ok(/security definer/.test(f.head) || /immutable/.test(f.head), `${g} is security definer`);
  if (!helpers.has(g)) ok(/aotd\.mine\(|auth\.uid\(\)|aotd\.my_house\(|aotd\.on_server\(/.test(f.body), `${g} checks the caller`);
}
for (const internal of ['aotd.give_gear', 'aotd.give_stack', 'aotd.take_stack', 'aotd.roll_stats', 'aotd.sweep', 'aotd.mine'])
  ok(!granted.includes(internal), `${internal} is not callable by players`);
ok(!/to anon/.test(noComments.replace(/from public, anon/g, '')), 'nothing granted to anon');
ok(/revoke all on all functions in schema aotd from public, anon, authenticated;/.test(noComments), 'function execute revoked from public');
const tables = [...noComments.matchAll(/create table (?:if not exists )?(aotd\.\w+)/g)].map(m => m[1]);
ok(tables.includes('aotd.legendaries') && tables.includes('aotd.unlocks') && tables.includes('aotd.consumable_cooldowns'), 'the follow-up tables are there');
for (const t of tables) ok(noComments.includes(`alter table ${t} enable row level security;`), `${t} has RLS`);
const writes = [...noComments.matchAll(/grant (insert|update|delete|all)[^;]*to authenticated;/g)].map(m => m[0]);
eq(writes, ['grant update (x, y, rot) on aotd.fixtures to authenticated;'], 'only write grant for players');
const body = n => fns.find(f => f.name === n)?.body || '';
ok(/for update/.test(body('aotd.buy_from_shop')) && /order by id for update/.test(body('aotd.buy_from_shop')), 'buy locks listing then both characters in id order');
ok(/v_gold < v_l\.price/.test(body('aotd.buy_from_shop')) && /insert into aotd\.sales/.test(body('aotd.buy_from_shop')), 'buy checks gold and writes the ledger');
ok(/ruleset <> 'pvp'/.test(body('aotd.report_kill')) && /not \(slot = any \(v_v\.protected_slots\)\)/.test(body('aotd.report_kill')), 'report_kill: PvP only, protected slots kept');
ok(/killer_only_until/.test(body('aotd.loot_corpse')), 'loot_corpse honours killer-only window');
ok(/aotd\.cfg\('vendor_rate'\)/.test(body('aotd.sell_to_vendor')), 'vendor price computed server-side');
ok(/roll_quality/.test(body('aotd.craft_item')) && /roll_stats/.test(body('aotd.craft_item')), 'craft quality and stats are rolled on the server');
ok(/gear_violation/.test(body('aotd.claim_loot')), 'looted gear is checked');
ok(/new\.value := aotd\.fair_value/.test(body('aotd.items_value')), 'item value set by trigger');
// round 3
ok(/key = 'consumable_use'/.test(body('aotd.use_consumable')) && /aotd\.consumable_cooldowns/.test(body('aotd.use_consumable')) && /for update/.test(body('aotd.use_consumable')) && /v_ready > now\(\)/.test(body('aotd.use_consumable')),
  'use_consumable locks the stack, reads the seeded rules and keeps the cooldown on the server');
ok(/has_unlock\(v_c\.id, 'leg_bag_holding_on'\)/.test(body('aotd.set_goods_slot')) && /= any \(v_c\.protected_slots\)/.test(body('aotd.set_goods_slot')), 'set_goods_slot needs the Bag of Holding On and a slot that is not one of the six');
ok(/has_unlock\(p_character, 'leg_bag_holding_on'\)/.test(body('aotd.bag_slots')) && /bag_slots\(p_character\) - 1/.test(body('aotd.free_bag_slot')) && /bag_slots\(v_c\.id\) - 1/.test(body('aotd.move_item')) && !/between 0 and 24/.test(body('aotd.move_item')),
  'the bag is as big as aotd.bag_slots says in free_bag_slot and move_item');
eq(Number(noComments.match(/slot >= 0 and slot <= (\d+) and corpse_id is null\)\s+or \(container = 'bank'/)?.[1]) + 1, 27, 'the widened bag-slot check stops at the Bag of Holding On\'s size of then (now: backend-bag.mjs)');
ok(/v_v\.goods_slot/.test(body('aotd.report_kill')) && /kind in \('goods', 'material'\)/.test(body('aotd.report_kill')) && /cfg\('goods_slot_bounty'\)/.test(body('aotd.report_kill')) && /'bounty', v_bounty/.test(body('aotd.report_kill')),
  'report_kill: the goods slot keeps goods and materials only, and the killer is paid the bounty');
ok(/has_unlock\(v_c\.id, 'leg_register_first_sale'\)/.test(body('aotd.settle_shop')) && /key = 'register_tip'/.test(body('aotd.settle_shop')) && /tips_paid = v_tipped \+ v_tips/.test(body('aotd.settle_shop')) && /'tips', v_tips/.test(body('aotd.settle_shop')),
  'settle_shop: the Register is a cashier and tips under the day\'s cap');
ok(!/register|tip|unlock/.test(body('aotd.buy_from_shop')) && /gold = gold - v_l\.price where id = v_b\.id/.test(body('aotd.buy_from_shop')), 'buy_from_shop: a player pays the posted price, register or not');
ok(/set_config\('aotd\.looter', v_c\.id::text, true\)/.test(body('aotd.claim_loot')) && /set_config\('aotd\.looter', '', true\)/.test(body('aotd.claim_loot')), 'claim_loot stamps what it grants as the claimer\'s loot');
ok(/looted_by is not distinct from aotd\.looter\(\)/.test(body('aotd.give_stack')) && /aotd\.looter\(\)\)/.test(body('aotd.give_gear')) && /'looted_by', i\.looted_by/.test(body('aotd.item_json')), 'give_stack keeps looted and other stacks apart; item_json shows looted_by');
ok(/'listed_days'/.test(body('aotd.house_json')) && /'owner_level'/.test(body('aotd.house_json')) && /'owner_level'/.test(body('aotd.list_houses')) && /'self_looted', s\.self_looted/.test(body('aotd.house_json')), 'shops say how long a listing has stood and how high their owner is');
ok(/'goods_slot', c\.goods_slot/.test(body('aotd.char_json')) && /'bag_slots', aotd\.bag_slots\(c\.id\)/.test(body('aotd.char_json')) && /'cooldowns'/.test(body('aotd.load_character')), 'load_character carries goods_slot, bag_slots and the running cooldowns');
ok(/when 'guard' then 25/.test(body('aotd.hire_staff')), 'guards can be hired');

// ---- 2. generated block and backend numbers --------------------------------------------------------
eq(current(sql2), await generate(), 'generated seed block is current (run tools/gen-backend-seed.mjs)');
{ // every quest the game offers is a row the server can accept: story.js questlines and world.js QUESTS
  const seedBlock = current(sql2) || '';
  const qIns = seedBlock.match(/insert into aotd\.quests \(([^)]*)\) values\n([\s\S]*?)\non conflict/);
  ok(qIns, 'seed has the quests insert');
  const seeded = new Map([...(qIns?.[2] || '').matchAll(/^  \('([^']+)', '((?:[^']|'')*)', '(\w+)', (\d+),/gm)].map(m => [m[1], { kind: m[3], min: +m[4] }]));
  const missingStory = S.ALL_QUESTLINES.filter(l => !seeded.has(l.id)).map(l => l.id);
  const first = WQ.QUESTS.filter(q => !q.added);      // the zones' lines came later: tools/quest-db.test.mjs
  const missingWorld = first.filter(q => !seeded.has(q.id)).map(q => q.id);
  eq(missingStory, [], 'every story.js questline is seeded');
  eq(missingWorld, [], 'every world.js quest is seeded');
  eq(seeded.size, S.ALL_QUESTLINES.length + first.length, 'quest seed has no extra or duplicate rows');
  ok(WQ.QUESTS.filter(q => q.daily).every(q => seeded.get(q.id)?.kind === 'daily' && seeded.get(q.id)?.min === 25), 'world.js dailies seeded as level-25 dailies');
  ok(WQ.QUESTS.filter(q => q.repeatable && !q.daily).every(q => seeded.get(q.id)?.kind === 'repeatable'), 'world.js repeatables seeded as repeatable');
  ok(!/daily_restock_freezer|daily_root_king_bounty|rep_supply_run/.test(sql), 'placeholder dailies are gone (world.js provides level-25 dailies)');
  const rows = N.questRows(S, WQ), wq = WQ.QUESTS.find(q => !q.repeatable && q.rewards.goods.length);
  const row = rows.find(r => r.id === wq.id);
  eq([row.gold, row.reward_goods, row.repeat], [wq.rewards.gold, wq.rewards.goods, 'once'], `world quest ${wq.id} row carries its gold and goods`);
  ok(rows.filter(r => r.repeat !== 'once').every(r => r.xp_pct === 0 && r.xp === 0), 'repeatable and daily work pays no XP');
  ok(WQ.QUESTS.filter(q => !q.repeatable && !q.daily).every(q => { const r = rows.find(x => x.id === q.id); return r.xp === 0 && r.xp_pct === q.rewards.xpPct && r.xp_pct >= 5 && r.xp_pct <= 15; }),
    'world quests pay a percent of the player\'s level');
  ok(rows.filter(r => S.ALL_QUESTLINES.some(l => l.id === r.id)).every(r => r.xp === 0 && r.xp_pct <= 10), 'story questlines pay a percent of the level (at most 10)');
  // levels, stacks, reward names and legendaries are the modules' own numbers
  const cfg = k => { const m = seedBlock.match(new RegExp(`\\('${k}', '([^']*)'::jsonb\\)`)); return m ? JSON.parse(m[1]) : undefined; };
  eq(cfg('xp_to_level'), WQ.XP_TO_LEVEL, 'seed: the level curve is world.js XP_TO_LEVEL');
  eq(cfg('stack_max'), I.STACK_MAX, 'seed: stack sizes are items.js STACK_MAX');
  eq(cfg('skill_up'), I.SKILL_UP, 'seed: profession skill-ups are items.js SKILL_UP');
  ok(/skill_up_chance\('craft'/.test(body('aotd.craft_item')) && /skill_up_chance\('gather'/.test(body('aotd.gather_skill_up')) && !/\+ 40 - v_skill|\+ 50 - v_s/.test(body('aotd.craft_item') + body('aotd.gather_skill_up')),
    'craft_item and gather_skill_up roll skill-ups with aotd.skill_up_chance');
  ok(I.RECIPE_LEVELS.slice(1).every((L, i) => I.craftSkillUpChance(I.recipeSkill(L) - 1, I.recipeSkill(I.RECIPE_LEVELS[i])) > 0.2), 'a crafter can always reach the next recipe level (no dead zone)');
  ok([2, 3, 4, 5].every(t => I.gatherSkillUpChance(I.gatherSkill(t) - 1, I.gatherSkill(t - 1)) > 0.2), 'a gatherer can always reach the next tier (no dead zone)');
  ok(I.craftSkillUpChance(I.MAX_CRAFT_SKILL - 1, I.recipeSkill(25)) > 0 && I.craftSkillUpChance(I.MAX_CRAFT_SKILL, 0) === 0 && I.gatherSkillUpChance(I.MAX_GATHER_SKILL, 0) === 0, 'skill 500 is reachable from the top recipes, and skill-ups stop at the caps');
  eq(cfg('reward_prefix'), I.REWARD_PREFIX, 'seed: reward names use items.js REWARD_PREFIX');
  eq(cfg('legendary_stat_mult'), I.LEGENDARY_STAT_MULT, 'seed: the legendary stat budget is items.js LEGENDARY_STAT_MULT');
  const { meal, ...rules } = I.CONSUMABLE_USE;     // meals came later: tools/backend-fishing.mjs checks theirs
  eq(cfg('consumable_use'), rules, 'seed: consumable rules are items.js CONSUMABLE_USE');
  ok(Object.values(I.CONSUMABLES).every(c => I.CONSUMABLE_USE[c.effect]?.category), 'every consumable effect has a use rule');
  eq([cfg('bag_slots_holding_on'), cfg('goods_slot_bounty'), cfg('register_tip')], [27, ECON.bounty, ECON.registerTip], 'seed: the Bag of Holding On and the Register use net.js RULES / economy.js numbers');
  eq([N.RULES.goodsSlotBounty, N.RULES.registerTipPct, N.RULES.registerTipCapPerDay], [ECON.bounty, ECON.registerTip.pct, ECON.registerTip.capPerDay], 'net.js RULES carry economy.js\'s bounty and tip');
  const defIns = seedBlock.match(/insert into aotd\.item_defs \(([^)]*)\) values\n([\s\S]*?)\non conflict/);
  const maxQty = [...(defIns?.[2] || '').matchAll(/^  \('([^']+)', (?:'(?:[^']|'')*'), '(\w+)',.*, (\d+)\)[,]?$/gm)].map(m => [m[2], +m[3]]);
  ok(maxQty.length > 60 && maxQty.every(([kind, n]) => n === N.stackMax(kind)), `seed: every item_def stacks to items.js STACK_MAX (${maxQty.length} defs)`);
  const legIns = seedBlock.match(/insert into aotd\.legendaries \(([^)]*)\) values\n([\s\S]*?)\non conflict/);
  eq([...(legIns?.[2] || '').matchAll(/^  \('(leg_\w+)',/gm)].map(m => m[1]), Object.keys(S.LEGENDARIES), 'seed: every story.js legendary');
  ok(Object.values(S.LEGENDARIES).filter(l => l.base).every(l => I.BASE[l.base] && I.BASE[l.base].slot === (l.slot === 'ring' ? 'ring_1' : l.slot) && (!l.class || I.equippersOf(I.BASE[l.base]).includes(l.class))),
    'every gear legendary names an items.js base its class can equip in its slot');
  ok(/aotd\.level_for_xp/.test(sql2) && !/sqrt/.test(body('aotd.level_for_xp')) && /xp_to_level/.test(body('aotd.level_for_xp')), 'level_for_xp reads the world.js curve, not sqrt(xp / 100)');
  ok(/reward_gear/.test(body('aotd.turn_in_quest')) && /reward_legendary/.test(body('aotd.turn_in_quest')) && /give_stack/.test(body('aotd.turn_in_quest')) && /aotd\.unlocks/.test(body('aotd.turn_in_quest')), 'turn_in_quest mints gear, legendaries, goods and unlocks');
  ok(/roll_stats/.test(body('aotd.reward_gear')) && /roll_stats/.test(body('aotd.reward_legendary')) && /legendary_stat_mult/.test(body('aotd.reward_legendary')), 'reward stats are rolled on the server by items.js rules');
}
const num = re => { const m = noComments.match(re); return m ? Number(m[1]) : NaN; };
eq(num(/capacity\s+int not null default (\d+)/), N.RULES.capacity, 'capacity');
eq(num(/heartbeat_at > now\(\) - interval '(\d+) minutes'/) * 60, N.RULES.staleSecs, 'stale seat');
eq(num(/container = 'bag'\s+and slot between 0 and (\d+)/) + 1, 25, 'bag size (first migration; now: backend-bag.mjs)');
eq(num(/container = 'bank'\s+and slot between 0 and (\d+)/) + 1, N.RULES.bankSlots, 'bank size');
eq(num(/cardinality\(s\) = (\d+)/), N.RULES.protectedCount, 'protected count');
eq(num(/level\s+int not null default 1 check \(level between 1 and (\d+)\)/), I.MAX_LEVEL, 'max level');
eq(num(/skill\s+int not null default 0 check \(skill between 0 and (\d+)\)/), I.MAX_CRAFT_SKILL, 'primary skill cap');
eq(num(/check \(is_primary or skill <= (\d+)\)/), I.MAX_GATHER_SKILL, 'gathering skill cap');
// the corpse defaults as the corpse runs (20261221170000_aotd_corpse_run.sql) set them: no killer head start, 30 minutes
eq(num(/killer_only_until\s+timestamptz not null default now\(\) \+ interval '(\d+) seconds'/), 60, 'killer-only window (first migration)');
{
  const cr = fs.readFileSync(path.join(path.dirname(MIGRATION), CORPSE_MIGRATION), 'utf8').replace(/--[^\n]*/g, '');
  eq(/alter column killer_only_until set default now\(\);/.test(cr) ? 0 : NaN, N.RULES.killerOnlySecs, 'killer-only window (corpse runs: none)');
  eq(Number(cr.match(/alter column expires_at set default now\(\) \+ interval '(\d+) minutes'/)?.[1]) * 60, N.RULES.corpseSecs, 'corpse lifetime (corpse runs)');
}
eq(num(/> (\d+) then\s+raise exception 'too far away'/), N.RULES.killRange, 'kill range');
eq(num(/v_interval := ([\d.]+) \//), N.RULES.npcSaleSecs, 'NPC sale interval');
eq(num(/v_max_items := least\((\d+),/), N.RULES.maxDropsPerClaim, 'drops per claim');
{ const kd = fs.readFileSync(path.join(path.dirname(MIGRATION), '20261226050000_aotd_keep_drops.sql'), 'utf8').replace(/--[^\n]*/g, '');
  eq([+kd.match(/v_lvl > (\d+) then/)?.[1], +kd.match(/, 1\), 1\), (\d+)\);/)?.[1], +kd.match(/v_req - (\d+)\)/)?.[1]], [N.RULES.maxLevel, N.RULES.maxPerDrop, N.RULES.gatherSlack], 'claim_loot: gear level, stack and skill slack'); }
const fixBlock = noComments.match(/insert into aotd\.fixture_kinds[\s\S]*?;/)[0];
// the prices as 20261221110000_aotd_price_floors_and_fixtures.sql set them (the rest of each kind as first made)
const repriced = Object.fromEntries([...fs.readFileSync(path.join(path.dirname(MIGRATION), '20261221110000_aotd_price_floors_and_fixtures.sql'), 'utf8').replace(/--[^\n]*/g, '')
  .match(/update aotd\.fixture_kinds[\s\S]*?;/)[0].matchAll(/\('(\w+)', (\d+)\)/g)].map(m => [m[1], +m[2]]));
// the slots and accepts as 20261221120000_aotd_shelf_slots.sql set them
const reslotted = Object.fromEntries([...fs.readFileSync(path.join(path.dirname(MIGRATION), '20261221120000_aotd_shelf_slots.sql'), 'utf8').replace(/--[^\n]*/g, '')
  .matchAll(/\('(\w+)', (\d+), '(\w+)'\)/g)].map(m => [m[1], { slots: +m[2], accepts: m[3] }]));
eq(Object.fromEntries([...fixBlock.matchAll(/\('(\w+)',\s*'([^']+)',\s*(\d+),\s*(\d+),\s*'(\w+)',\s*(\d+),\s*(\d+)\)/g)]
  .map(m => [m[1], { name: m[2], cost: repriced[m[1]] ?? +m[3], slots: reslotted[m[1]]?.slots ?? +m[4], accepts: reslotted[m[1]]?.accepts ?? m[5], w: +m[6], h: +m[7] }])),
  N.FIXTURE_KINDS, 'fixture kinds (prices as 20261221110000, slots as 20261221120000 set them)');
eq(Object.fromEntries(Object.entries(N.NET_KIND).map(([t, k]) => [t, N.FIXTURE_KINDS[k].slots])), Object.fromEntries(Object.keys(N.NET_KIND).map(t => [t, FIXTURES[t].slots])), 'fixture slots: client (data.js FIXTURES) == server');
eq(Object.fromEntries(Object.entries(N.NET_KIND).map(([t, k]) => [t, N.FIXTURE_KINDS[k].cost])), Object.fromEntries(Object.keys(N.NET_KIND).map(t => [t, FIXTURES[t].cost])), 'fixture prices: client (data.js FIXTURES) == server');
const wageExpr = noComments.match(/v_wage := case p_role([\s\S]*?) end;/)[1];
eq(Object.fromEntries([...wageExpr.matchAll(/when '(\w+)' then (\d+)/g)].map(m => [m[1], +m[2]])), N.STAFF_WAGES, 'staff wages');
eq(Object.keys(S.RACES), N.RACES, 'races');
eq(N.RULES.pvpDropBonus, 0.3, 'PvP drop bonus is items.js PVP.dropMult - 1');

// ---- 3. the server's gear check, in JS, against everything items.js makes ---------------------------
const P = privateTables(fs.readFileSync(path.join(here, '..', 'js', 'items.js'), 'utf8'));
const slotWeight = b => b.kind === 'armor' ? P.SLOT_WEIGHT[b.slot] : b.kind === 'jewel' ? P.SLOT_WEIGHT[b.jewel] : I.WEAPON_TYPES[b.weaponType].weight;
const statPool = (b, c) => {
  const pool = { ...I.CLASS_GEAR[c].uses };
  const caster = b.kind === 'armor' ? b.armorType === 'cloth' : b.kind === 'jewel' ? true : I.CASTER_WEAPONS.includes(b.weaponType);
  if (!caster) delete pool.spell_power;
  if (b.kind !== 'armor' && b.weaponType !== 'shield') delete pool.armor;
  return pool;
};
// Mirror of aotd.gear_violation.
function serverGearCheck(it) {
  const b = I.BASE[it.base]; if (!b) return 'unknown base';
  const r = I.RARITY[it.rarity]; if (!r) return 'unknown rarity';
  const q = it.quality ? I.QUALITY[it.quality] : null;
  const users = I.equippersOf(b);
  if (it.profile && !users.includes(it.profile)) return 'profile class cannot use it';
  const keys = Object.keys(it.stats || {});
  for (const k of keys) { if (!(k in P.STAT_COST)) return 'unknown stat ' + k; const v = it.stats[k]; if (!Number.isInteger(v) || v < 1) return 'stat values are positive integers'; }
  const v0 = I.statViolation({ type: 'gear', base: it.base, stats: it.stats, profile: it.profile }); if (v0) return v0;
  if (!users.some(u => (!it.profile || u === it.profile) && keys.every(k => k in statPool(b, u)))) return 'no single equipper uses all these stats';
  if (keys.length > r.lines + (q?.extra > 0 ? 1 : 0) + (q?.extra2 > 0 ? 1 : 0)) return 'too many stat lines for the rarity';
  const scale = it.profile ? I.CLASS_GEAR[it.profile].scale || {} : {};
  const budget = (3 + it.level * 1.6) * slotWeight(b) * r.budget * (q ? q.mult : 1);
  let total = 0, slack = 0;
  for (const k of keys) {
    const sc = scale[k] ?? 1;
    if (it.stats[k] > Math.max(1, Math.floor(budget / P.STAT_COST[k] * sc + 0.5))) return k + ' is over the stat budget';
    total += it.stats[k] * P.STAT_COST[k] / sc; slack += P.STAT_COST[k] / sc;
  }
  if (total > budget + slack + 1e-9) return 'stats are over the item budget';
  return null;
}
const sample = [];
{
  const r = rng(20261218);
  for (let i = 0; i < 4000; i++) {
    const loot = I.rollLoot({ monsterLevel: 1 + (i % 25), monsterRank: ['normal', 'champion', 'boss'][i % 3], ruleset: i % 2 ? 'pvp' : 'pve', rng: r,
      forClass: i % 4 ? I.CLASS_IDS[i % 10] : undefined });
    for (const g of loot.gear) sample.push(g);
  }
  for (const rec of I.RECIPES.filter(x => x.output.kind === 'gear')) {
    const cr = { name: 'Tester', primary: rec.profession, primarySkill: I.MAX_CRAFT_SKILL };
    for (let k = 0; k < 3; k++) { const out = I.craft(rec, cr, r, { forClass: k ? undefined : I.equippersOf(I.BASE[rec.output.base])[0] }); if (out.ok) sample.push(out.item); }
  }
}
ok(sample.length > 1500, `sampled ${sample.length} items`);
let bad = 0;
for (const it of sample) { const why = serverGearCheck(it); if (why) { bad++; if (bad < 5) console.error('rejected', why, JSON.stringify({ base: it.base, level: it.level, rarity: it.rarity, quality: it.quality, profile: it.profile, stats: it.stats })); } }
eq(bad, 0, 'server gear check accepts every item items.js makes');
for (const it of sample.slice(0, 300)) eq(N.fairValue(N.toDrop(it).kind && { kind: 'gear', base: it.base, level: it.level, rarity: it.rarity, quality: it.quality, stats: it.stats }), I.fairPrice(it), `fair price of ${it.name}`);
const pick = sample.find(x => x.base === 'cloth_chest' && x.rarity === 'rare') || sample.find(x => x.base.startsWith('cloth_'));
ok(serverGearCheck({ ...pick, stats: { ...pick.stats, str: 1 } }), 'cloth with str rejected');
ok(serverGearCheck({ ...pick, stats: { int: 9999 } }), 'inflated stat rejected');
const plate = sample.find(x => x.base.startsWith('plate_'));
ok(serverGearCheck({ ...plate, stats: { int: 1 } }), 'plate with int rejected');
ok(serverGearCheck({ ...plate, profile: 'hexer' }), 'impossible profile rejected');
ok(!serverGearCheck({ base: 'plate_chest', level: 20, rarity: 'rare', profile: 'shift_lead', stats: { wis: 10, healing_power: 4 } }), 'shift lead plate may roll wis and a little healing power');
ok(serverGearCheck({ base: 'plate_chest', level: 20, rarity: 'rare', profile: 'bouncer', stats: { healing_power: 4 } }), 'bouncer plate never rolls healing power');

// ---- 4. net.js rules and an offline playthrough ----------------------------------------------------
ok(N.validProtected([0, 1, 2, 3, 4, 5]) && !N.validProtected([0, 1, 2, 3, 4]) && !N.validProtected([0, 1, 2, 3, 4, 4]) && N.validProtected([0, 1, 2, 3, 4, 51]) && !N.validProtected([0, 1, 2, 3, 4, 52]), 'protected slot rule');
const servers = [{ id: 1, ruleset: 'pvp', num: 1, capacity: 128 }, { id: 2, ruleset: 'pvp', num: 2, capacity: 128 }];
eq(N.pickServer(servers, 'pvp', () => 0)?.id, 1, 'lowest-numbered server first');
eq(N.pickServer(servers, 'pvp', s => (s.id === 1 ? 128 : 5))?.id, 2, 'full server skipped');
eq(N.pickServer(servers, 'pvp', () => 128), null, 'all full means create the next');
const split = N.corpseSplit(Array.from({ length: 10 }, (_, i) => ({ id: i, slot: i * 2 })), [0, 2, 4, 6, 8, 10]);
eq([split.kept.length, split.dropped.length], [6, 4], 'protected slots kept, rest dropped');
const killer = { id: 'k', user_id: 'u1', server_id: 1, present: true, zone: 'z', pos: [0, 0, 0] };
const victim = { id: 'v', user_id: 'u2', server_id: 1, present: true, zone: 'z', pos: [10, 0, 10] };
eq(N.canReportKill({ ruleset: 'pvp', killer, victim }), null, 'valid kill');
ok(N.canReportKill({ ruleset: 'pve', killer, victim }), 'PvE refuses kills');
ok(N.canReportKill({ ruleset: 'pvp', killer, victim: { ...victim, last_killed_at: Date.now() - 5000 } }), 'no double kill within 30 s');
ok(N.canReportKill({ ruleset: 'pvp', killer, victim: { ...victim, user_id: 'u1' } }), 'no killing your own alt');
const t0 = Date.now(), corpse = { killer_id: 'k', killer_only_until: t0 + 60000, expires_at: t0 + 900000 };
ok(!N.canLoot({ corpse, looterId: 'k', now: t0 }) && N.canLoot({ corpse, looterId: 'x', now: t0 }) && !N.canLoot({ corpse, looterId: 'x', now: t0 + 61000 }), 'killer-only loot window');
eq([N.npcBudget(0, false, 3600), N.npcBudget(1, false, 450), N.npcBudget(2, true, 45), N.npcBudget(1, false, 48 * 3600)], [0, 10, 3, 960], 'NPC sale budget');
ok(N.lootBudget(10, 30, true).items > N.lootBudget(10, 30, false).items, 'PvP allows more drops');
eq([N.npcBudget(0, false, 450, true), N.npcBudget(1, true, 45, true), N.npcBudget(0, false, 450, false)], [10, 3, 0], 'the Register of First Sale is a cashier that is always there');
eq([N.registerTips(1000, 0), N.registerTips(100000, 0), N.registerTips(1000, 290), N.registerTips(1000, 300), N.registerTips(20, 0)], [30, 300, 10, 0, 0], 'register tips: 3% of NPC income under a 300 gold day cap');
eq([N.bagSlotsFor([]), N.bagSlotsFor(['leg_bag_holding_on']), N.bagSlotsFor(['leg_register_first_sale'])], [50, 52, 50], 'bag size: 52 only with the Bag of Holding On');
{
  const bagItems = [{ id: 1, slot: 0, kind: 'gear' }, { id: 2, slot: 9, kind: 'gear' }, { id: 3, slot: 26, kind: 'goods' }, { id: 4, slot: 12, kind: 'material' }];
  const sp = N.corpseSplit(bagItems, [0, 1, 2, 3, 4, 5], 26);
  eq([sp.kept.map(i => i.id), sp.dropped.map(i => i.id), sp.insured.map(i => i.id)], [[1, 3], [2, 4], [3]], 'goods slot: a stack of goods stays and is insured');
  eq(N.corpseSplit(bagItems, [0, 1, 2, 3, 4, 5], 9).dropped.map(i => i.id), [2, 3, 4], 'goods slot: gear in it drops like the rest');
  eq(N.corpseSplit(bagItems, [0, 1, 2, 3, 4, 5], 0).insured, [], 'goods slot: it never stacks with one of the six');
  eq([N.goodsSlotBounty(150), N.goodsSlotBounty(4)], [15, 1], 'the insurer pays 10% of the stack\'s fair value');
  eq(N.consumableRule('healing_tonic'), { effect: 'heal', stat: null, category: 'potion', cooldown_secs: 45, duration_secs: 0 }, 'consumable rule for a potion');
}
{
  const mem = new Map(); const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  await N.loadQuestDefs();
  const net = N.offlineNet(storage);
  await net.signIn();
  const { server } = await net.joinServer('pvp');
  eq(server.name, 'PvP-1', 'offline: joined PvP-1');
  const save = await net.createCharacter(server.id, 'Alice', 'hearthfolk', 'bouncer');
  const A = save.character.id;
  eq(Object.keys(save.equipment).sort(), ['chest', 'main_hand'], 'offline: starter gear worn');
  await net.heartbeat(A, [0, 0, 0], 'hearthfolk');
  const W = net._world(); W.chars[A].loot_claimed_at -= 600000; W.chars[A].level = 10;
  const r = rng(7);
  const helm = I.makeItem(r, { base: 'plate_head', level: 10, rarity: 'rare', profile: 'bouncer' });
  const loot = await net.claimLoot(A, [helm, { ...helm, stats: { int: 50 } }, I.makeMat('burlap_scrap', 3), { type: 'good', id: 'bat_wings', qty: 5 }], 1e9, 0);
  eq(loot.items.length, 3, 'offline: tampered helm refused, the rest accepted');
  ok(loot.gold <= 10 * 600 / 2, 'offline: gold clamped');
  await net.equipItem(A, loot.items[0].id, 'head');
  const bot = (await net.listHouses(server.id)).find(h => h.owner === 'Pip');
  const shop = await net.listShop(bot.id);
  const before = (await net.loadCharacter(A)).character.gold;
  const bought = await net.buyFromShop(A, shop.listings[0].id);
  eq((await net.loadCharacter(A)).character.gold, before - bought.paid, 'offline: gold moved');
  await net.buyFromShop(A, shop.listings[0].id).then(() => ok(false, 'double buy'), e => eq(e.status, 404, 'offline: second buy finds it gone'));
  const victimId = Object.values(W.chars).find(c => c.name === 'Grizelda').id;
  W.chars[victimId].zone = 'hearthfolk';
  ok((await net.reportKill(A, victimId)).killer_id === A, 'offline: kill makes a corpse');
  await net.reportKill(A, victimId).then(() => ok(false, 'double kill'), e => eq(e.status, 429, 'offline: double kill refused'));
  await net.learnProfession(A, 'armorsmith');
  eq((await net.learnProfession(A, 'tailor')).professions.filter(p => p.primary).map(p => p.prof), ['tailor'], 'offline: one primary at a time');
  W.profs[A].tailor = 500;
  await net.buySupplies(A, 'thread', 10);
  W.chars[A].loot_claimed_at -= 600000;
  await net.claimLoot(A, [I.makeMat('burlap_scrap', 4), I.makeMat('burlap_scrap', 4)]);
  const crafted = await net.craftItem(A, 'tailor:cloth_chest:1', 'hexer');
  ok(crafted.item.quality >= 94 && crafted.item.quality <= 101 && crafted.item.crafter === 'Alice', 'offline: tailor crafts a robe with a quality');
  await net.learnProfession(A, 'salvaging');
  const salv = await net.salvageItem(A, crafted.item.id);
  ok(Object.keys(salv.mats).length > 0, 'offline: salvage gives materials');
  const intro = await net.acceptQuest(A, 'intro_hearthfolk');
  eq(intro.state, 'active', 'offline: race intro accepted');
  await net.acceptQuest(A, 'intro_mosskin').then(() => ok(false, 'wrong race quest'), e => eq(e.status, 409, 'offline: other race intro refused'));
  { // world.js quests go through the same accept/turn-in as the story
    const first = WQ.QUESTS.find(q => !q.repeatable && q.level === 1);
    eq((await net.acceptQuest(A, first.id)).state, 'active', `offline: world quest ${first.id} accepted`);
    W.quests[A][first.id].accepted_at -= 120000;
    const g0 = W.chars[A].gold, done = await net.turnInQuest(A, first.id);
    eq([done.gold, W.chars[A].gold - g0], [first.rewards.gold, first.rewards.gold], 'offline: world quest pays its world.js gold');
    await net.acceptQuest(A, first.id).then(() => ok(false, 'world quest twice'), e => eq(e.status, 409, 'offline: a one-time world quest cannot be repeated'));
    const rep = WQ.QUESTS.find(q => q.repeatable && !q.daily && q.minLevel <= 10);
    eq((await net.acceptQuest(A, rep.id)).state, 'active', `offline: repeatable ${rep.id} opens below 25`);
    W.quests[A][rep.id].accepted_at -= 120000; await net.turnInQuest(A, rep.id);
    eq((await net.acceptQuest(A, rep.id)).state, 'active', 'offline: repeatable can be taken again');
    const daily = WQ.QUESTS.find(q => q.daily);
    await net.acceptQuest(A, daily.id).then(() => ok(false, 'daily below 25'), e => eq(e.status, 409, 'offline: dailies need level 25'));
  }
  const wings = (await net.loadCharacter(A)).items.find(i => i.def === 'bat_wings');
  const vend = await net.sellToVendor(A, wings.id);
  eq(vend.paid, Math.round(Math.round(N.fairValue(wings) * 0.15) * 16 / 15), 'offline: vendor pays 15% of fair, and Born Haggler');
  { // levels are world.js's, stacks are items.js's, and a turn-in mints its rewards
    W.chars[A].loot_claimed_at -= 600000;
    await net.claimLoot(A, [0, 1, 2].map(() => ({ type: 'good', id: 'bone_meal', qty: 8 })));
    const stacks = (await net.loadCharacter(A)).items.filter(i => i.def === 'bone_meal').map(i => i.qty).sort((a, b) => b - a);
    eq(stacks, [10, 10, 4], 'offline: 24 bone meal is stacks of 10, 10 and 4 (items.js STACK_MAX)');
    W.quests[A].intro_hearthfolk.accepted_at -= 3600000;
    W.chars[A].level = 4; W.chars[A].xp = WQ.totalXpTo(4);
    const t = await net.turnInQuest(A, 'intro_hearthfolk');
    eq([t.gold, t.xp], [25, WQ.questPay(Math.round(WQ.xpToLevel(4) * 0.08))], 'offline: the intro pays 25 gold and 8% of level 4 on the world.js curve, x XP_MULT');
    eq(t.minted.map(i => [i.base, i.rarity, i.level, i.profile, i.name.split(' ')[0]]), [['sword', 'uncommon', 4, 'bouncer', 'Trusty']], 'offline: the starter weapon is minted into the bag');
    eq(I.statViolation(N.fromServer(t.minted[0])), null, 'offline: the minted weapon passes items.js rules');
    ok(N.fromServer(t.minted[0]).damage?.max > 0, 'offline: a server-made weapon gets its damage from items.js deriveDisplay');
    W.chars[A].xp = WQ.totalXpTo(9) - 1; W.chars[A].level = 1; W.chars[A].loot_claimed_at -= 600000;
    eq((await net.claimLoot(A, [], 0, 1)).character.level, 9, 'offline: total XP of level 9 is level 9 (world.js levelForXp)');
    // a legendary chain: accepted at 25 with the Spare Key done, the legendary minted on turn-in
    W.chars[A].level = 25; W.chars[A].class = 'bouncer';
    await net.acceptQuest(A, 'leg_chain_bouncer').then(() => ok(false, 'legendary without the Spare Key'), e => eq(e.status, 409, 'offline: a legendary chain needs the Spare Key'));
    W.quests[A].main_a5_spare_key = { state: 'done', progress: {}, accepted_at: 0, completed_at: 1, times: 1 };
    await net.acceptQuest(A, 'leg_chain_butcher').then(() => ok(false, 'another class chain'), e => eq(e.status, 409, 'offline: another class\'s chain is refused'));
    eq((await net.acceptQuest(A, 'leg_chain_bouncer')).state, 'active', 'offline: your class chain is accepted');
    W.quests[A].leg_chain_bouncer.accepted_at -= 3600000;
    const leg = await net.turnInQuest(A, 'leg_chain_bouncer');
    const rope = N.fromServer(leg.minted[0]);
    eq([rope.name, rope.base, rope.rarity, rope.level, rope.legendary, Object.keys(rope.stats).length], ['The Velvet Rope', 'shield', 'legendary', 25, 'leg_velvet_rope', 5], 'offline: the Velvet Rope is minted');
    eq(serverGearCheck({ base: rope.base, level: rope.level, rarity: rope.rarity, profile: rope.profile, stats: rope.stats }), null, 'offline: the legendary passes the server gear check');
    eq((await net.acceptQuest(A, 'leg_chain_register')).state, 'active', 'offline: a cross-class chain is accepted');
    W.quests[A].leg_chain_register.accepted_at -= 3600000;
    const reg = await net.turnInQuest(A, 'leg_chain_register');
    eq([reg.minted, reg.unlocks], [[], ['leg_register_first_sale']], 'offline: the register is an unlock, not gear');
    ok((await net.loadCharacter(A)).unlocks.includes('leg_register_first_sale'), 'offline: unlocks come back with the character');
    // the street: four bots, each with potions, tailored cloth and one overpriced shelf, and they restock
    const street = await net.listHouses(server.id);
    eq(street.filter(h => ['Grizelda', 'Pip', 'Cogsworth', 'Sella'].includes(h.owner)).length, 4, 'offline: four bot neighbours');
    for (const h of street.filter(x => x.owner !== 'Alice')) {
      const sh = await net.listShop(h.id);
      ok(sh.listings.filter(l => l.item.kind === 'consumable').length >= 3, `offline: ${h.owner} stocks alchemist bottles`);
      ok(sh.listings.filter(l => l.item.kind === 'gear' && l.item.quality && l.item.base.startsWith('cloth_')).length >= 2, `offline: ${h.owner} stocks tailored cloth`);
      ok(sh.listings.some(l => l.price >= l.item.fair * 1.5), `offline: ${h.owner} overcharges for something`);
    }
    W.chars[A].gold = 5000;
    const sella = street.find(h => h.owner === 'Sella'), potion = (await net.listShop(sella.id)).listings.find(l => l.item.kind === 'consumable');
    const got = await net.buyFromShop(A, potion.id);
    eq(N.fromServer(got.item).type, 'consumable', 'offline: an alchemist item bought from a neighbour (Act 2, Stocktake step 5)');
    await net.listHouses(server.id);
    ok((await net.listShop(sella.id)).listings.filter(l => l.item.kind === 'consumable').length >= 4, 'offline: the neighbour restocked');
  }
  { // round 3: consumables, the Bag of Holding On, the Register of First Sale, and the facts the chains ask about
    const refuses = (p, status, msg) => p.then(() => ok(false, msg + ' (was allowed)'), e => eq(e.status, status, msg));
    const clearBag = id => { for (const i of Object.values(W.items)) if (i.owner_id === id && i.container === 'bag') delete W.items[i.id]; };
    const put = (owner, slot, row) => { const i = { id: ++W.seq, level: 1, rarity: 'common', qty: 1, stats: {}, ...row, owner_id: owner, container: 'bag', slot }; W.items[i.id] = i; return i; };
    clearBag(A);
    // consumables: one off the stack, the category's cooldown kept by the server
    const tonic = put(A, 0, { kind: 'consumable', def: 'healing_tonic', name: 'Restock Tonic', level: 7, qty: 2, quality: 96, potency: 170 });
    const elixir = put(A, 1, { kind: 'consumable', def: 'vigor_elixir', name: 'Double-Shift Elixir', level: 7, qty: 2, quality: 96, potency: 11 });
    const u1 = await net.useConsumable(A, tonic.id);
    eq([u1.def, u1.effect, u1.stat, u1.potency, u1.category, u1.cooldown_secs, u1.duration_secs, u1.left], ['healing_tonic', 'heal', null, 170, 'potion', I.CONSUMABLE_USE.heal.cooldown, 0, 1], 'offline: a potion is drunk: one off the stack, 45 s potion cooldown');
    ok(new Date(u1.ready_at).getTime() > Date.now() + 40000, 'offline: use_consumable says when the category is ready again');
    await refuses(net.useConsumable(A, tonic.id), 409, 'offline: a second potion inside the cooldown is refused');
    eq(W.items[tonic.id].qty, 1, 'offline: the refused potion is still in the bag');
    ok((await net.loadCharacter(A)).cooldowns.potion > Date.now(), 'offline: the running cooldown comes back with the character');
    const e1 = await net.useConsumable(A, elixir.id), e2 = await net.useConsumable(A, elixir.id);
    eq([e1.effect, e1.stat, e1.category, e1.duration_secs, e1.cooldown_secs, e2.left, !!W.items[elixir.id]], ['buff', 'sta', 'elixir', I.CONSUMABLE_USE.buff.duration, 0, 0, false], 'offline: elixirs have a duration and no cooldown; the empty stack is gone');
    W.chars[A].cooldowns.potion -= 46000;
    eq((await net.useConsumable(A, tonic.id)).left, 0, 'offline: after the cooldown the last potion is drunk');
    const ring = put(A, 2, { kind: 'gear', base: 'ring', name: 'Plain Ring' });
    await refuses(net.useConsumable(A, ring.id), 400, 'offline: gear is not a consumable');
    // the Bag of Holding On: 52 slots and a goods slot, only with the unlock
    eq((await net.loadCharacter(A)).character.bag_slots, 50, 'offline: 50 bag slots without the Bag of Holding On');
    await refuses(net.setGoodsSlot(A, 10), 403, 'offline: no goods slot without the Bag of Holding On');
    await refuses(net.moveItem(A, 'bag', 2, 'bag', 50), 400, 'offline: slot 50 does not exist without it');
    eq((await net.acceptQuest(A, 'leg_chain_bag')).state, 'active', 'offline: the bag chain is accepted');
    W.quests[A].leg_chain_bag.accepted_at -= 3600000;
    eq((await net.turnInQuest(A, 'leg_chain_bag')).unlocks, ['leg_bag_holding_on'], 'offline: the Bag of Holding On is an unlock');
    eq((await net.loadCharacter(A)).character.bag_slots, 52, 'offline: 52 bag slots with it');
    eq((await net.moveItem(A, 'bag', 2, 'bag', 51)).moved, ring.id, 'offline: slot 51 takes an item now');
    await refuses(net.moveItem(A, 'bag', 51, 'bag', 52), 400, 'offline: and there is no slot 52');
    await refuses(net.setGoodsSlot(A, 3), 409, 'offline: the goods slot cannot be one of the six protected slots');
    await refuses(net.setGoodsSlot(A, 52), 400, 'offline: the goods slot must be a bag slot');
    eq((await net.setGoodsSlot(A, 10)).goods_slot, 10, 'offline: the goods slot is set');
    eq((await net.setProtectedSlots(A, [0, 1, 2, 3, 4, 10])).goods_slot, null, 'offline: protecting that slot as one of the six clears the goods slot');
    await net.setProtectedSlots(A, [0, 1, 2, 3, 4, 5]);
    eq([(await net.setGoodsSlot(A, 26)).goods_slot, (await net.loadCharacter(A)).character.goods_slot, (await net.setGoodsSlot(A)).goods_slot], [26, 26, null], 'offline: the goods slot comes back with the character, and null clears it');
    // a PvP kill: the victim's goods slot keeps its stack of goods, the killer gets the insurer's bounty
    const pip = Object.values(W.chars).find(c => c.name === 'Pip'), cog = Object.values(W.chars).find(c => c.name === 'Cogsworth');
    for (const v of [pip, cog]) { clearBag(v.id); v.zone = 'hearthfolk'; v.pos = [1, 0, 1]; (W.unlocks ||= {})[v.id] = ['leg_bag_holding_on']; v.goods_slot = 26; }
    const kept = put(pip.id, 26, { kind: 'goods', def: 'bone_meal', name: 'Bone Meal', qty: 10 }), lostGear = put(pip.id, 7, { kind: 'gear', base: 'ring', name: 'Plain Ring' }), lostGoods = put(pip.id, 8, { kind: 'goods', def: 'bat_wings', name: 'Bat Wings', qty: 4 });
    const g0 = W.chars[A].gold; W.chars[A].last_kill_at = 0;
    const k1 = await net.reportKill(A, pip.id);
    eq([k1.items.map(i => i.id).sort(), W.items[kept.id].container, W.items[kept.id].slot], [[lostGear.id, lostGoods.id].sort(), 'bag', 26], 'offline: the goods slot kept its stack; everything else unprotected dropped');
    eq([k1.bounty, W.chars[A].gold - g0], [Math.round(GOODS.bone_meal.fair * 10 * ECON.bounty), Math.round(GOODS.bone_meal.fair * 10 * ECON.bounty)], 'offline: the killer is paid 10% of what the goods slot kept');
    const notGoods = put(cog.id, 26, { kind: 'gear', base: 'ring', name: 'Plain Ring' });
    W.chars[A].last_kill_at = 0;
    const k2 = await net.reportKill(A, cog.id);
    eq([k2.items.map(i => i.id), k2.bounty], [[notGoods.id], 0], 'offline: gear in the goods slot drops, and there is no bounty');
    // provenance: loot is stamped, it never blends into other stacks, and a sale knows whether it was self-looted
    clearBag(A);
    put(A, 0, { kind: 'goods', def: 'bat_wings', name: 'Bat Wings', qty: 5 });      // not looted: bought, say
    W.chars[A].loot_claimed_at -= 600000;
    await net.claimLoot(A, [{ type: 'good', id: 'bat_wings', qty: 10 }, { type: 'good', id: 'bat_wings', qty: 4 }, I.makeItem(rng(5), { base: 'plate_head', level: 10, rarity: 'common', profile: 'bouncer' })]);
    const mineNow = (await net.loadCharacter(A)).items.filter(i => i.container === 'bag');
    eq(mineNow.filter(i => i.def === 'bat_wings').map(i => [i.qty, i.looted_by || null]).sort((a, b) => b[0] - a[0]), [[10, A], [5, null], [4, A]], 'offline: looted goods are stamped and never top up a stack that was not looted');
    eq(mineNow.find(i => i.kind === 'gear').looted_by, A, 'offline: looted gear is stamped too');
    const myHouse = (await net.loadCharacter(A)).house, myShelf = myHouse.fixtures.find(f => f.kind === 'shelf').id;
    const looted = mineNow.find(i => i.def === 'bat_wings' && i.qty === 10), bought = mineNow.find(i => i.def === 'bat_wings' && i.qty === 5);
    const l1 = await net.listItem(A, looted.id, myShelf, 0, 300), l2 = await net.listItem(A, bought.id, myShelf, 1, 100);
    // the Register of First Sale (Alice earned it above): a cashier that is always there, and NPC customers tip
    const hh = W.houses[myHouse.id]; hh.last_settled_at -= 3600000; W.seat.at = 0;      // the owner is away and nobody is hired
    ok(!Object.values(W.staff).some(x => x.house_id === hh.id), 'offline: no staff hired');
    const goldBefore = W.chars[A].gold;
    const st = await net.settleShop(A, [l1.id, l2.id]);
    const income = Math.min(300, GOODS.bat_wings.fair * 10 * 2) + Math.min(100, GOODS.bat_wings.fair * 5 * 2);
    eq([st.sold.map(x => x.self_looted), st.income, st.tips, W.chars[A].gold - goldBefore], [[true, false], income, Math.floor(income * ECON.registerTip.pct), income + Math.floor(income * ECON.registerTip.pct)],
      'offline: the Register sells with the owner away, tips 3%, and each sale says whether it was self-looted');
    ok(st.budget >= 2, 'offline: the Register alone gives the shop an NPC sale budget');
    for (const [n, slot] of [[10, 0], [10, 1]]) put(A, 10 + slot, { kind: 'goods', def: 'bat_wings', name: 'Bat Wings', qty: n });
    const more = (await net.loadCharacter(A)).items.filter(i => i.container === 'bag' && i.def === 'bat_wings' && i.qty === 10);
    const l3 = await net.listItem(A, more[0].id, myShelf, 0, 300), l4 = await net.listItem(A, more[1].id, myShelf, 1, 300);
    hh.last_settled_at -= 3600000; hh.tips_paid = ECON.registerTip.capPerDay - 2;
    eq((await net.settleShop(A, [l3.id])).tips, 2, 'offline: tips stop at the day\'s cap');
    hh.last_settled_at -= 3600000; hh.tips_day = '2000-01-01';
    eq((await net.settleShop(A, [l4.id])).tips, Math.floor(300 * ECON.registerTip.pct), 'offline: the cap is per day');
    ok(W.sales.filter(x => x.seller_id === A && x.kind === 'npc').some(x => x.self_looted === true), 'offline: the ledger remembers self-looted sales');
    W.seat.at = Date.now();
    // a player purchase is the posted price, register or not; the shop says how long things have stood and how high its owner is
    const street2 = await net.listHouses(server.id);
    ok(street2.every(h => Number.isInteger(h.owner_level)) && street2.some(h => h.owner !== 'Alice' && h.owner_level <= 10), 'offline: the street shows owner levels, and someone is level 10 or under');
    for (const h of street2.filter(x => x.owner !== 'Alice')) {
      const sh = await net.listShop(h.id);
      eq(sh.owner_level, h.owner_level, `offline: ${h.owner}'s shop carries its owner's level`);
      ok(sh.listings.every(l => Number.isInteger(l.listed_days) && l.listed_at) && sh.listings.some(l => l.listed_days >= 7), `offline: ${h.owner} has something listed for over a week`);
    }
    eq((await net.listShop(myHouse.id)).register, true, 'offline: visitors can see the Register stands in the store');
    const guard = await net.hireStaff(A, 'guard', 'Rex');
    ok(guard.role === 'guard' && (await net.listShop(myHouse.id)).staff.some(x => x.role === 'guard'), 'offline: a guard is hired and shows on the shop');
    await net.fireStaff(A, guard.id);
  }
}

// ---- 5. real Postgres (optional) -------------------------------------------------------------------
let PGlite = null;
const pgSpec = process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href : '@electric-sql/pglite';
try { ({ PGlite } = await import(pgSpec)); } catch { /* not installed */ }
if (!PGlite) console.log('skip: @electric-sql/pglite is not installed, the SQL was not executed');
else {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  await db.exec(sql1);
  eq(Number((await db.query(`select aotd.level_for_xp(40000) l`)).rows[0].l), 21, 'pg: the first migration alone levels by sqrt(xp / 100)');
  await db.exec(sql2);
  await db.exec(sql2);     // the follow-up is safe to run twice
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const U = ['11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333'];
  for (const u of U) await db.query('insert into auth.users values ($1)', [u]);
  const as = async (u, q, p = []) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
    try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; }
  };

  // SQL vs items.js, function by function.
  let mism = 0;
  for (const it of sample.slice(0, 400)) {
    const v = await one('select aotd.fair_value($1, null, $2, $3, $4, $5, 1, $6)', ['gear', it.base, it.level, it.rarity, it.quality || null, JSON.stringify(it.stats)]);
    if (Number(v) !== I.fairPrice(it)) { mism++; if (mism < 4) console.error('fair', it.base, it.level, it.rarity, it.quality, v, I.fairPrice(it)); }
    const why = await one('select aotd.gear_violation($1, $2, $3, $4, $5, $6)', [it.base, it.level, it.rarity, it.quality || null, it.profile, JSON.stringify(it.stats)]);
    if (why) { mism++; if (mism < 4) console.error('pg rejected', why, it.base, it.rarity, it.quality, it.profile, JSON.stringify(it.stats)); }
  }
  eq(mism, 0, 'pg: fair_value equals items.js fairPrice and gear_violation accepts items.js items');
  for (const [id, m] of Object.entries(I.MATERIALS).slice(0, 10)) eq(Number(await one(`select aotd.fair_value('material', $1, null, 1, 'common', null, 3, '{}')`, [id])), m.fair * 3, `pg: material ${id} price`);
  eq(Number(await one(`select aotd.fair_value('goods', 'ecto_soda', null, 1, 'common', null, 2, '{}')`)), GOODS.ecto_soda.fair * 2, 'pg: goods price');
  eq(await one(`select aotd.gear_violation('cloth_chest', 10, 'rare', null, null, '{"str": 3}')`), 'cloth with str/agi', 'pg: cloth str rejected');
  ok(await one(`select aotd.gear_violation('plate_chest', 10, 'common', null, 'bouncer', '{"str": 999}')`), 'pg: stat budget enforced');
  let eqErr = 0;
  for (const c of I.CLASS_IDS) for (const b of I.BASES) for (const slot of I.GEAR_SLOTS) {
    const js = I.canEquip(c, { type: 'gear', base: b.id }, slot);
    const pg = await one('select aotd.can_equip($1, 25, $2, 1, $3)', [c, b.id, slot]);
    if (js !== pg) { eqErr++; if (eqErr < 4) console.error('can_equip', c, b.id, slot, js, pg); }
  }
  eq(eqErr, 0, 'pg: can_equip equals items.js canEquip for every class, base and slot');
  for (const b of I.BASES) eq(await one('select aotd.equippers($1)', [b.id]), I.equippersOf(b).slice().sort(), `pg: equippers of ${b.id}`);
  for (const [s, r] of [[0, 0], [100, 0], [300, 150], [499, 100], [500, 360], [500, 0]]) {
    const pg = Object.fromEntries((await db.query('select q, p from aotd.quality_odds($1, $2)', [s, r])).rows.map(x => [x.q, x.p]));
    const js = I.qualityOdds(s, r);
    ok(Object.keys(js).every(k => Math.abs(js[k] - pg[k]) < 1e-12), `pg: quality odds at skill ${s} over ${r}`);
  }
  const hi = (await db.query('select aotd.roll_quality(499, 0) q from generate_series(1, 3000)')).rows.map(r => r.q);
  ok(!hi.includes(101), 'pg: no 101 below max skill');
  const top = (await db.query('select aotd.roll_quality(500, 0) q from generate_series(1, 3000)')).rows.map(r => r.q);
  ok(top.includes(101) && top.every(q => q >= 94 && q <= 101), 'pg: 101 at max skill');

  // RPCs as players.
  const j = await as(U[0], `select aotd.join_server('pvp')`); await as(U[1], `select aotd.join_server('pvp')`);
  const a = await as(U[0], `select aotd.create_character($1, 'Alice', 'hearthfolk', 'bouncer')`, [j.server.id]);
  const b = await as(U[1], `select aotd.create_character($1, 'Bob', 'mosskin', 'hexer')`, [j.server.id]);
  const A = a.character.id, B = b.character.id;
  eq(a.items.filter(i => i.container === 'equip').map(i => i.base).sort(), ['plate_chest', 'sword'], 'pg: starter gear from CLASS_GEAR');
  eq((await as(U[1], `select aotd.create_character($1, 'ALICE', 'mosskin', 'hexer')`, [j.server.id])).code, 'PT409', 'pg: name unique per server');
  await as(U[0], `select aotd.heartbeat($1, 0, 0, 0, 'hearthfolk')`, [A]); await as(U[1], `select aotd.heartbeat($1, 5, 0, 5, 'hearthfolk')`, [B]);
  eq((await as(U[1], `select aotd.load_character($1)`, [A])).code, 'PT403', 'pg: cannot load someone else');
  await db.exec(`update aotd.characters set loot_claimed_at = now() - interval '10 minutes', level = 12`);
  const r2 = rng(99);
  const drops = [I.makeItem(r2, { base: 'plate_head', level: 12, rarity: 'rare', profile: 'bouncer' }),
    I.makeItem(r2, { base: 'ring', level: 10, rarity: 'uncommon' }),
    { ...I.makeItem(r2, { base: 'cloth_chest', level: 10, rarity: 'rare' }), stats: { str: 5 } },
    { ...I.makeItem(r2, { base: 'plate_legs', level: 10, rarity: 'common' }), rarity: 'masterwork' },
    I.makeMat('burlap_scrap', 3), I.makeMat('tin_scrap', 2), I.makeMat('thread', 4), { type: 'good', id: 'bat_wings', qty: 5 }].map(N.toDrop);
  const loot = await as(U[0], `select aotd.claim_loot($1, $2, 0, 0)`, [A, JSON.stringify(drops)]);
  eq(loot.items?.length, 4, 'pg: legal drops granted');
  eq(loot.refused?.map(x => x.why), ['cloth with str/agi', 'bad rarity', 'needs mining 0', 'that does not drop'], 'pg: tampered, ungathered and vendor drops refused');
  eq(loot.items?.[0]?.fair, I.fairPrice(I.makeItem(rng(99), { base: 'plate_head', level: 12, rarity: 'rare', profile: 'bouncer' })), 'pg: looted item priced like items.js');
  const helmId = loot.items[0].id;
  eq((await as(U[0], `select aotd.equip_item($1, $2, 'head')`, [A, helmId])).equipped, helmId, 'pg: bouncer wears plate');
  const L = await as(U[0], `select aotd.load_character($1)`, [A]);
  const shelf = L.house.fixtures.find(f => f.kind === 'shelf').id;
  const wings = L.items.find(i => i.def === 'bat_wings');
  const listing = await as(U[0], `select aotd.list_item($1,$2,$3,0,50)`, [A, wings.id, shelf]);
  eq((await as(U[1], `select aotd.buy_from_shop($1,$2)`, [B, listing.id])).paid, 50, 'pg: bought from a player shop');
  eq((await as(U[1], `select aotd.buy_from_shop($1,$2)`, [B, listing.id])).code, 'PT404', 'pg: listing gone');
  eq((await as(U[0], `select aotd.load_character($1)`, [A])).character.gold, 100, 'pg: seller paid');
  const jelly = L.items.find(i => i.def === 'slime_jelly');
  eq((await as(U[0], `select aotd.sell_to_vendor($1,$2)`, [A, jelly.id])).paid, Math.max(1, Math.round(GOODS.slime_jelly.fair * 5 * 0.15)), 'pg: vendor pays 15% of fair');
  // crafting on the server
  await as(U[0], `select aotd.learn_profession($1,'weaponsmith')`, [A]);
  await as(U[0], `select aotd.learn_profession($1,'armorsmith')`, [A]);
  eq((await as(U[0], `select aotd.load_character($1)`, [A])).professions.map(p => p.prof), ['armorsmith'], 'pg: switching primary drops the old one');
  eq((await as(U[0], `select aotd.craft_item($1, 'weaponsmith:shield:1')`, [A])).code, 'PT409', 'pg: armorsmith cannot make a shield (weaponsmith can)');
  await as(U[0], `select aotd.learn_profession($1,'weaponsmith')`, [A]);
  await db.exec(`update aotd.professions set skill = 500 where prof = 'weaponsmith'`);
  const rec = I.RECIPE['weaponsmith:shield:25'];
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U[0]]);
  await db.exec(`delete from aotd.items where owner_id = '${A}' and container = 'bag'`);
  let crafts = 0, cbad = 0;
  for (let k = 0; k < 15; k++) {
    for (const m of rec.mats) await db.query('select aotd.give_stack($1, $2, $3)', [A, m.id, m.qty]);
    const out = await as(U[0], `select aotd.craft_item($1, $2, 'shift_lead')`, [A, rec.id]);
    if (out.ERR) { console.error(out.ERR); cbad++; continue; }
    crafts++;
    const it = out.item;
    const why = serverGearCheck({ base: it.base, level: it.level, rarity: it.rarity, quality: it.quality, profile: it.profile, stats: it.stats });
    if (why || it.profile !== 'shift_lead' || it.quality < 94 || (it.quality >= 100) !== (it.rarity === 'masterwork')) { cbad++; console.error('craft', why, JSON.stringify(it)); }
    await db.exec(`delete from aotd.items where id = ${it.id}`);
  }
  ok(crafts === 15 && cbad === 0, `pg: ${crafts} server crafts, all legal by items.js rules`);
  eq((await as(U[0], `select aotd.craft_item($1, $2)`, [A, rec.id])).code, 'PT409', 'pg: craft without materials refused');
  // salvage on the server
  await as(U[0], `select aotd.learn_profession($1,'salvaging')`, [A]);
  await db.exec(`update aotd.professions set skill = 300 where prof = 'salvaging'`);
  const g2 = await as(U[0], `select (aotd.give_gear($1, 'plate_chest', 'Test Plate', 20, 'epic', 'bouncer', '{}')).id`, [A]);
  const salv = await as(U[0], `select aotd.salvage_item($1, $2)`, [A, g2]);
  ok(salv.mats && salv.mats[I.matOf('ore', 4)] >= 1 && salv.mats.glimmer_dust >= 1 && salv.mats.markdown_essence >= 1, 'pg: epic plate salvages into tier-4 ore, dust and essence');
  // PvP
  await as(U[0], `select aotd.set_protected_slots($1, '{0,1,2,3,4,5}')`, [A]);
  await db.exec(`update aotd.items set container = 'bag', slot = 10 where id = ${helmId}; delete from aotd.equipment where item_id = ${helmId};`);
  const kill = await as(U[1], `select aotd.report_kill($1,$2)`, [B, A]);
  ok(kill.items?.some(i => i.id === helmId), 'pg: unprotected item dropped on death');
  eq((await as(U[0], `select aotd.loot_corpse($1,$2)`, [A, kill.id])).code, 'PT403', 'pg: victim waits 60 s');
  ok((await as(U[1], `select aotd.loot_corpse($1,$2)`, [B, kill.id])).taken?.length >= 1, 'pg: killer loots');
  eq((await as(U[1], `select aotd.report_kill($1,$2)`, [B, A])).code, 'PT429', 'pg: 30 s between kills');
  // quests
  eq((await as(U[0], `select aotd.accept_quest($1, 'intro_hearthfolk')`, [A])).state, 'active', 'pg: race intro accepted');
  eq((await as(U[0], `select aotd.accept_quest($1, 'intro_mosskin')`, [A])).code, 'PT409', 'pg: other race intro refused');
  const later = S.QUESTLINES.find(l => l.prereqs?.length && (l.level?.[0] || l.level) <= 12 && !l.race);
  if (later) eq((await as(U[0], `select aotd.accept_quest($1, $2)`, [A, later.id])).code, 'PT409', 'pg: prerequisites enforced');
  eq((await as(U[0], `select aotd.turn_in_quest($1, 'intro_hearthfolk')`, [A])).code, 'PT429', 'pg: no instant turn-in');
  await db.exec(`update aotd.quest_progress set accepted_at = now() - interval '1 hour'`);
  { // the follow-up: levels are world.js's, a turn-in mints its rewards by items.js rules, stacks are items.js's
    let lv = 0;
    for (const xp of [0, 149, 150, 429, 430, 5000, 40000, WQ.totalXpTo(25) - 1, WQ.totalXpTo(25), 1e9]) if (Number(await one('select aotd.level_for_xp($1)', [xp])) !== WQ.levelForXp(xp)) { lv++; console.error('level_for_xp', xp); }
    for (let L = 1; L <= 25; L++) if (Number(await one('select aotd.level_for_xp($1)', [WQ.totalXpTo(L)])) !== L || Number(await one('select aotd.xp_to_level($1)', [L])) !== WQ.xpToLevel(L)) { lv++; console.error('level', L); }
    eq(lv, 0, 'pg: level_for_xp and xp_to_level equal world.js at every level');
    let su = 0;
    for (const [s, r] of [[0, 0], [20, 0], [44, 0], [59, 0], [60, 0], [200, 0], [45, 45], [100, 90], [399, 360], [450, 360], [499, 360], [250, 240], [299, 240]]) {
      if (Math.abs(Number(await one(`select aotd.skill_up_chance('craft', $1, $2)`, [s, r])) - I.craftSkillUpChance(s, r)) > 1e-12) { su++; console.error('craft skill-up', s, r); }
      if (s < I.MAX_GATHER_SKILL && Math.abs(Number(await one(`select aotd.skill_up_chance('gather', $1, $2)`, [s, r])) - I.gatherSkillUpChance(s, r)) > 1e-12) { su++; console.error('gather skill-up', s, r); }
    }
    eq(su, 0, 'pg: skill_up_chance equals items.js craftSkillUpChance and gatherSkillUpChance');
    await db.exec(`update aotd.characters set level = 4, xp = ${WQ.totalXpTo(4)} where id = '${A}'`);
    const t = await as(U[0], `select aotd.turn_in_quest($1, 'intro_hearthfolk')`, [A]);
    eq([t.gold, t.xp], [25, Math.round(WQ.xpToLevel(4) * 0.08)], 'pg: quest pays its story.js gold and 8% of level 4 on the world.js curve');
    eq(t.minted?.map(i => [i.base, i.rarity, i.level, i.profile, i.name, i.container]), [['sword', 'uncommon', 4, 'bouncer', `Trusty ${I.plainName('sword', 4)}`, 'bag']], 'pg: the starter weapon is minted into the bag, named like items.js');
    eq(serverGearCheck({ base: 'sword', level: 4, rarity: 'uncommon', profile: 'bouncer', stats: t.minted[0].stats }), null, 'pg: the minted weapon passes the gear check');
    eq(Object.keys(t.minted[0].stats).length, I.RARITY.uncommon.lines, 'pg: an uncommon reward has two stat lines');
    eq(t.minted[0].fair, I.fairPrice({ type: 'gear', base: 'sword', level: 4, rarity: 'uncommon', stats: t.minted[0].stats }), 'pg: priced like items.js');
    eq((await as(U[0], `select aotd.turn_in_quest($1, 'intro_hearthfolk')`, [A])).code, 'PT404', 'pg: a quest is turned in once');
    // every reward token, for every class: right rarity and level, wearable, legal
    let bad = 0;
    for (const cls of I.CLASS_IDS) {
      await db.exec(`update aotd.characters set class = '${cls}', level = 7 where id = '${A}'; delete from aotd.items where owner_id = '${A}' and container = 'bag';`);
      for (const tok of S.EXTERNAL_IDS.rewards) {
        const it = await one(`select aotd.item_json(aotd.reward_gear($1, $2))`, [A, tok]), spec = I.rewardSpec(tok, { cls, level: 7 });
        const why = !it ? 'nothing minted' : it.rarity !== spec.rarity || it.level !== spec.level ? 'wrong rarity or level' : !I.equippersOf(I.BASE[it.base]).includes(cls) ? 'not wearable'
          : it.name !== `${I.REWARD_PREFIX[spec.rarity]} ${I.plainName(it.base, spec.level)}` ? 'name ' + it.name : spec.base && it.base !== spec.base ? 'wrong base'
          : serverGearCheck({ base: it.base, level: it.level, rarity: it.rarity, profile: it.profile, stats: it.stats }) || (it.profile !== cls ? 'profile' : null);
        if (why) { bad++; if (bad < 5) console.error('reward', cls, tok, why, JSON.stringify(it)); }
      }
    }
    eq(bad, 0, `pg: all ${S.EXTERNAL_IDS.rewards.length} reward tokens mint legal gear for all ${I.CLASS_IDS.length} classes`);
    eq(await one(`select (aotd.reward_gear($1, 'qi_spare_key')).id`, [A]), null, 'pg: an unknown token mints nothing');
    // legendaries: every gear one is a legal level-25 legendary under an epic's budget + 10%; the others are unlocks
    let lbad = 0;
    for (const [id, def] of Object.entries(S.LEGENDARIES)) {
      await db.exec(`update aotd.characters set class = '${def.class || 'wrangler'}', level = 25 where id = '${A}'; delete from aotd.items where owner_id = '${A}' and container = 'bag';`);
      const it = await one(`select aotd.item_json(aotd.reward_legendary($1, $2))`, [A, id]);
      if (!def.base) { if (it?.id) { lbad++; console.error('legendary', id, 'should not be gear'); } continue; }
      const b = I.BASE[def.base], epic = (3 + 25 * 1.6) * slotWeight(b) * I.RARITY.epic.budget * S.LEGENDARY_RULES.statBudgetVsEpic;
      const scale = I.CLASS_GEAR[it?.profile]?.scale || {};
      const spent = Object.entries(it?.stats || {}).reduce((s, [k, v]) => s + v * P.STAT_COST[k] / (scale[k] ?? 1), 0), slack = Object.keys(it?.stats || {}).reduce((s, k) => s + P.STAT_COST[k] / (scale[k] ?? 1), 0);
      const why = !it?.id ? 'nothing minted' : it.name !== def.name || it.rarity !== 'legendary' || it.level !== 25 ? 'wrong item' : it.profile !== (def.class || 'wrangler') ? 'profile ' + it.profile
        : Object.keys(it.stats).length !== 5 ? 'lines' : spent > epic + slack ? `over an epic + 10% (${spent.toFixed(1)} > ${epic.toFixed(1)})`
        : serverGearCheck({ base: it.base, level: 25, rarity: 'legendary', profile: it.profile, stats: it.stats }) || (N.fromServer(it).legendary !== id ? 'client does not recognise it' : null);
      if (why) { lbad++; console.error('legendary', id, why, JSON.stringify(it)); }
    }
    eq(lbad, 0, `pg: all ${Object.keys(S.LEGENDARIES).length} legendaries mint by items.js rules`);
    // a legendary chain through the RPCs: the Spare Key and level 25, the right class, minted on turn-in
    await db.exec(`update aotd.characters set class = 'bouncer', level = 25 where id = '${A}'; delete from aotd.items where owner_id = '${A}' and container = 'bag';`);
    eq((await as(U[0], `select aotd.accept_quest($1, 'leg_chain_bouncer')`, [A])).code, 'PT409', 'pg: a legendary chain needs the Spare Key');
    await db.exec(`insert into aotd.quest_progress (character_id, quest_id, state, completed_at, times_completed) select '${A}', id, 'done', now(), 1 from aotd.quests where id in ('main_a5_spare_key', 'grubb_other_rock')`);
    eq((await as(U[0], `select aotd.accept_quest($1, 'leg_chain_butcher')`, [A])).code, 'PT409', "pg: another class's chain is refused");
    for (const qid of ['leg_chain_bouncer', 'leg_chain_register', 'leg_chain_bag', 'leg_chain_pocket_rocks', 'main_a1_two_rocks']) eq((await as(U[0], `select aotd.accept_quest($1, $2)`, [A, qid])).state, 'active', `pg: ${qid} accepted`);
    await db.exec(`update aotd.quest_progress set accepted_at = now() - interval '1 day'`);
    const rope = await as(U[0], `select aotd.turn_in_quest($1, 'leg_chain_bouncer')`, [A]);
    eq([rope.minted?.[0]?.name, rope.minted?.[0]?.base, rope.minted?.[0]?.rarity, rope.title], ['The Velvet Rope', 'shield', 'legendary', 'Not On The List'], 'pg: the Velvet Rope is minted');
    eq((await as(U[0], `select aotd.equip_item($1, $2, 'off_hand')`, [A, rope.minted[0].id])).equipped, rope.minted[0].id, 'pg: a bouncer wears it in the off hand');
    const reg = await as(U[0], `select aotd.turn_in_quest($1, 'leg_chain_register')`, [A]);
    eq([reg.minted, reg.unlocks], [[], ['leg_register_first_sale']], 'pg: the register is an unlock, not gear');
    const rocks = await as(U[0], `select aotd.turn_in_quest($1, 'leg_chain_pocket_rocks')`, [A]);
    eq([rocks.minted?.[0]?.base, rocks.minted?.[0]?.profile], ['trinket', 'bouncer'], 'pg: the cross-class trinket is rolled for whoever earns it');
    const two = await as(U[0], `select aotd.turn_in_quest($1, 'main_a1_two_rocks')`, [A]);
    eq([two.unlocks, two.minted?.length, two.minted?.[0]?.rarity, two.minted?.[0]?.level, two.xp], [['qi_grubbs_regard'], 1, 'rare', 5, 0], 'pg: Warden of Two Rocks gives the pebble (an unlock) and a level-5 rare; no XP at the cap');
    eq((await as(U[0], `select aotd.load_character($1)`, [A])).unlocks.sort(), ['leg_register_first_sale', 'qi_grubbs_regard'], 'pg: unlocks come back with the character');
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U[1]]);
    await db.exec('set role authenticated');
    eq((await db.query('select count(*)::int n from aotd.unlocks')).rows[0].n, 0, "pg: RLS hides other players' unlocks");
    await db.query(`select aotd.reward_gear('${A}', 'epic_choice_lvl25')`).then(() => ok(false, 'pg: a player called reward_gear'), () => ok(true, ''));
    await db.query(`insert into aotd.unlocks (character_id, id) values ('${B}', 'leg_bag_holding_on')`).then(() => ok(false, 'pg: a player wrote an unlock'), () => ok(true, ''));
    await db.exec('reset role');
    // a full bag refuses the turn-in whole
    await db.exec(`delete from aotd.items where owner_id = '${A}' and container = 'bag'`);
    for (let s = 0; s < 25; s++) await db.query(`insert into aotd.items (kind, base, name, ilvl, rarity, profile, owner_id, container, slot) values ('gear', 'ring', 'Filler Ring', 1, 'common', null, $1, 'bag', $2)`, [A, s]);
    const g1 = Number(await one(`select gold from aotd.characters where id = $1`, [A]));
    eq(await one('select aotd.free_bag_slot($1)', [A]), null, 'pg: 25 items fill a bag');
    eq((await as(U[0], `select aotd.turn_in_quest($1, 'leg_chain_bag')`, [A])).unlocks, ['leg_bag_holding_on'], 'pg: an unlock needs no bag room');
    eq(await one('select aotd.free_bag_slot($1)', [A]), 25, 'pg: the Bag of Holding On opens slots 25 and 26');
    for (const sl of [25, 26]) await db.query(`insert into aotd.items (kind, base, name, ilvl, rarity, profile, owner_id, container, slot) values ('gear', 'ring', 'Filler Ring', 1, 'common', null, $1, 'bag', $2)`, [A, sl]);
    await db.query(`insert into aotd.items (kind, base, name, ilvl, rarity, profile, owner_id, container, slot) values ('gear', 'ring', 'Filler Ring', 1, 'common', null, $1, 'bag', 27)`, [A]).then(() => ok(false, 'pg: a bag slot 27 was stored'), () => ok(true, ''));
    await db.exec(`update aotd.quest_progress set state = 'active', accepted_at = now() - interval '1 day' where character_id = '${A}' and quest_id = 'leg_chain_bouncer'`);
    eq((await as(U[0], `select aotd.turn_in_quest($1, 'leg_chain_bouncer')`, [A])).code, 'PT409', 'pg: a full bag refuses the turn-in');
    eq([Number(await one(`select gold from aotd.characters where id = $1`, [A])), await one(`select state from aotd.quest_progress where character_id = $1 and quest_id = 'leg_chain_bouncer'`, [A])], [g1, 'active'], 'pg: and nothing was paid');
    await db.exec(`delete from aotd.items where owner_id = '${A}' and container = 'bag'; update aotd.characters set level = 12 where id = '${A}'`);
    // stacks
    await db.query('select aotd.give_stack($1, $2, 24)', [A, 'bone_meal']);
    eq((await db.query(`select qty from aotd.items where owner_id = $1 and def_id = 'bone_meal' order by slot`, [A])).rows.map(r => r.qty), [10, 10, 4], 'pg: 24 bone meal is stacks of 10, 10 and 4 (items.js STACK_MAX)');
    eq((await db.query(`select distinct max_qty from aotd.item_defs`)).rows.map(r => r.max_qty), [I.STACK_MAX.good], 'pg: every item_def stacks to items.js STACK_MAX');
    await db.exec(`delete from aotd.items where owner_id = '${A}' and container = 'bag'`);
  }
  {
    const wq = WQ.QUESTS.find(q => !q.repeatable && q.level === 1 && q.rewards.goods.length) || WQ.QUESTS.find(q => !q.repeatable && q.level === 1);
    eq((await as(U[0], `select aotd.accept_quest($1, $2)`, [A, wq.id])).state, 'active', `pg: world quest ${wq.id} accepted`);
    await db.exec(`update aotd.quest_progress set accepted_at = now() - interval '1 hour'`);
    const t = await as(U[0], `select aotd.turn_in_quest($1, $2)`, [A, wq.id]);
    eq([t.gold, t.goods, t.xp > 0], [wq.rewards.gold, wq.rewards.goods, true], 'pg: world quest pays its world.js gold and lists its goods');     // its XP today: tools/backend-xp.mjs
    for (const [id, n] of wq.rewards.goods) eq(Number(await one(`select coalesce(sum(qty), 0) from aotd.items where owner_id = $1 and def_id = $2 and container = 'bag'`, [A, id])), n, `pg: the quest's ${id} are in the bag`);
    eq((await as(U[0], `select aotd.accept_quest($1, $2)`, [A, WQ.QUESTS.find(q => q.daily).id])).code, 'PT409', 'pg: dailies need level 25');
  }
  { // round 3: consumables, the Bag of Holding On, the Register of First Sale, and the facts the chains ask about
    const wipe = async id => db.exec(`delete from aotd.listings where house_id in (select id from aotd.houses where character_id = '${id}'); delete from aotd.items where owner_id = '${id}' and container in ('bag', 'shelf', 'corpse')`);
    const put = async (owner, slot, row) => Number(await one(`insert into aotd.items (kind, def_id, base, name, ilvl, rarity, qty, quality, potency, owner_id, container, slot)
      values ($1, $2, $3, $4, $5, 'common', $6, $7, $8, $9, 'bag', $10) returning id`, [row.kind, row.def || null, row.base || null, row.name, row.level || 1, row.qty || 1, row.quality || null, row.potency || null, owner, slot]));
    await wipe(A); await wipe(B);
    await as(U[0], `select aotd.heartbeat($1, 0, 0, 0, 'hearthfolk')`, [A]); await as(U[1], `select aotd.heartbeat($1, 5, 0, 5, 'hearthfolk')`, [B]);
    await db.exec(`update aotd.characters set gold = 1000, last_killed_at = null, last_kill_at = null`);
    // consumables
    for (const [eff, rule] of Object.entries(I.CONSUMABLE_USE).filter(([k]) => k !== 'meal')) eq(Object.entries(await one(`select value -> $1 from aotd.config where key = 'consumable_use'`, [eff])).sort(), Object.entries(rule).sort(), `pg: the ${eff} rule is items.js CONSUMABLE_USE`);
    const tonic = await put(A, 0, { kind: 'consumable', def: 'healing_tonic', name: 'Restock Tonic', level: 7, qty: 2, quality: 96, potency: 170 });
    const elixir = await put(A, 1, { kind: 'consumable', def: 'vigor_elixir', name: 'Double-Shift Elixir', level: 7, qty: 2, quality: 96, potency: 11 });
    const u1 = await as(U[0], `select aotd.use_consumable($1, $2)`, [A, tonic]);
    eq([u1.def, u1.effect, u1.stat, u1.potency, u1.category, u1.cooldown_secs, u1.duration_secs, u1.left], ['healing_tonic', 'heal', null, 170, 'potion', I.CONSUMABLE_USE.heal.cooldown, 0, 1], 'pg: a potion is drunk: one off the stack, 45 s potion cooldown');
    ok(new Date(u1.ready_at).getTime() > Date.now() + 40000, 'pg: use_consumable says when the category is ready again');
    eq((await as(U[0], `select aotd.use_consumable($1, $2)`, [A, tonic])).code, 'PT409', 'pg: a second potion inside the cooldown is refused');
    eq(await one(`select qty from aotd.items where id = $1`, [tonic]), 1, 'pg: the refused potion is still in the bag');
    eq((await as(U[1], `select aotd.use_consumable($1, $2)`, [A, tonic])).code, 'PT403', 'pg: nobody uses another player\'s character');
    eq((await as(U[1], `select aotd.use_consumable($1, $2)`, [B, tonic])).code, 'PT404', 'pg: or another player\'s potion');
    ok(new Date((await as(U[0], `select aotd.load_character($1)`, [A])).cooldowns.potion).getTime() > Date.now(), 'pg: the running cooldown comes back with the character');
    const e1 = await as(U[0], `select aotd.use_consumable($1, $2)`, [A, elixir]), e2 = await as(U[0], `select aotd.use_consumable($1, $2)`, [A, elixir]);
    eq([e1.effect, e1.stat, e1.category, e1.duration_secs, e1.cooldown_secs, e2.left, await one(`select count(*)::int from aotd.items where id = $1`, [elixir])], ['buff', 'sta', 'elixir', I.CONSUMABLE_USE.buff.duration, 0, 0, 0], 'pg: elixirs have a duration and no cooldown; the empty stack is gone');
    await db.exec(`update aotd.consumable_cooldowns set ready_at = now() - interval '1 second'`);
    eq((await as(U[0], `select aotd.use_consumable($1, $2)`, [A, tonic])).left, 0, 'pg: after the cooldown the last potion is drunk');
    const ring = await put(A, 2, { kind: 'gear', base: 'ring', name: 'Plain Ring' });
    eq((await as(U[0], `select aotd.use_consumable($1, $2)`, [A, ring])).code, 'PT400', 'pg: gear is not a consumable');
    // the Bag of Holding On (Alice earned it above; Bob has not)
    await put(B, 2, { kind: 'gear', base: 'ring', name: 'Plain Ring' });
    eq([(await as(U[0], `select aotd.load_character($1)`, [A])).character.bag_slots, (await as(U[1], `select aotd.load_character($1)`, [B])).character.bag_slots], [27, 25], 'pg: 27 bag slots with the Bag of Holding On, 25 without');
    eq((await as(U[1], `select aotd.set_goods_slot($1, 10)`, [B])).code, 'PT403', 'pg: no goods slot without the Bag of Holding On');
    eq((await as(U[1], `select aotd.move_item($1, 'bag', 2, 'bag', 25)`, [B])).code, 'PT400', 'pg: slot 25 does not exist without it');
    eq((await as(U[0], `select aotd.move_item($1, 'bag', 2, 'bag', 26)`, [A])).moved, ring, 'pg: slot 26 takes an item with it');
    eq((await as(U[0], `select aotd.move_item($1, 'bag', 26, 'bag', 27)`, [A])).code, 'PT400', 'pg: and there is no slot 27');
    eq((await as(U[0], `select aotd.set_goods_slot($1, 3)`, [A])).code, 'PT409', 'pg: the goods slot cannot be one of the six protected slots');
    eq((await as(U[0], `select aotd.set_goods_slot($1, 27)`, [A])).code, 'PT400', 'pg: the goods slot must be a bag slot');
    eq((await as(U[0], `select aotd.set_goods_slot($1, 10)`, [A])).goods_slot, 10, 'pg: the goods slot is set');
    eq((await as(U[0], `select aotd.set_protected_slots($1, '{0,1,2,3,4,10}')`, [A])).goods_slot ?? null, null, 'pg: protecting that slot as one of the six clears the goods slot');
    await as(U[0], `select aotd.set_protected_slots($1, '{0,1,2,3,4,5}')`, [A]);
    eq([(await as(U[0], `select aotd.set_goods_slot($1, 26)`, [A])).goods_slot, (await as(U[0], `select aotd.load_character($1)`, [A])).character.goods_slot], [26, 26], 'pg: the goods slot comes back with the character');
    eq((await as(U[1], `select aotd.set_goods_slot($1, 26)`, [A])).code, 'PT403', 'pg: nobody sets another player\'s goods slot');
    // a PvP kill: Alice's goods slot keeps its stack of goods, Bob gets the insurer's bounty
    await wipe(A);
    const kept = await put(A, 26, { kind: 'goods', def: 'bone_meal', name: 'Bone Meal', qty: 10 }), safe = await put(A, 0, { kind: 'gear', base: 'ring', name: 'Plain Ring' });
    const lostGear = await put(A, 10, { kind: 'gear', base: 'ring', name: 'Plain Ring' }), lostGoods = await put(A, 12, { kind: 'goods', def: 'bat_wings', name: 'Bat Wings', qty: 4 });
    const bg0 = Number(await one(`select gold from aotd.characters where id = $1`, [B]));
    const k1 = await as(U[1], `select aotd.report_kill($1, $2)`, [B, A]);
    eq([k1.items?.map(i => i.id).sort(), (await db.query(`select container, slot from aotd.items where id = any($1) order by slot`, [[kept, safe]])).rows.map(r => [r.container, r.slot])], [[lostGear, lostGoods].sort(), [['bag', 0], ['bag', 26]]],
      'pg: the goods slot kept its stack and the six kept theirs; everything else dropped');
    const bounty = Math.max(1, Math.round(GOODS.bone_meal.fair * 10 * ECON.bounty));
    eq([k1.bounty, Number(await one(`select gold from aotd.characters where id = $1`, [B])) - bg0], [bounty, bounty], 'pg: the killer is paid 10% of what the goods slot kept (items.js prices, economy.js bounty)');
    await db.exec(`update aotd.characters set last_killed_at = null, last_kill_at = null; delete from aotd.items where id = ${kept}`);
    const notGoods = await put(A, 26, { kind: 'gear', base: 'ring', name: 'Plain Ring' });
    const k2 = await as(U[1], `select aotd.report_kill($1, $2)`, [B, A]);
    eq([k2.items?.map(i => i.id), k2.bounty], [[notGoods], 0], 'pg: gear in the goods slot drops, and there is no bounty');
    await db.exec(`update aotd.characters set last_killed_at = null, last_kill_at = null, goods_slot = null where id in ('${A}', '${B}')`);
    const k3 = await as(U[1], `select aotd.report_kill($1, $2)`, [B, A]);
    eq([k3.items?.length, k3.bounty], [0, 0], 'pg: no goods slot, no bounty');
    // provenance
    await wipe(A); await wipe(B);
    await db.query('select aotd.give_stack($1, $2, 5)', [A, 'bat_wings']);          // not looted
    await db.exec(`update aotd.characters set loot_claimed_at = now() - interval '10 minutes', level = 12 where id = '${A}'`);
    const cl = await as(U[0], `select aotd.claim_loot($1, $2, 0, 0)`, [A, JSON.stringify([{ type: 'good', id: 'bat_wings', qty: 10 }, { type: 'good', id: 'bat_wings', qty: 4 }, I.makeItem(rng(5), { base: 'plate_head', level: 10, rarity: 'common', profile: 'bouncer' })].map(N.toDrop))]);
    eq([cl.items?.length, cl.items?.find(i => i.kind === 'gear')?.looted_by], [3, A], 'pg: claimed gear says who looted it');
    const bagNow = (await as(U[0], `select aotd.load_character($1)`, [A])).items.filter(i => i.container === 'bag');
    eq(bagNow.filter(i => i.def === 'bat_wings').map(i => [i.qty, i.looted_by || null]).sort((a, b) => b[0] - a[0]), [[10, A], [5, null], [4, A]], 'pg: looted goods are stamped and never top up a stack that was not looted');
    await db.query('select aotd.give_stack($1, $2, 3)', [A, 'bat_wings']);
    eq((await db.query(`select qty from aotd.items where owner_id = $1 and def_id = 'bat_wings' and looted_by is null`, [A])).rows.map(r => r.qty), [8], 'pg: and anything else tops up the stack that was not looted (the looter is forgotten after the claim)');
    const HA = (await as(U[0], `select aotd.load_character($1)`, [A])).house, shelfA = HA.fixtures.find(f => f.kind === 'shelf').id;
    const lootedId = bagNow.find(i => i.def === 'bat_wings' && i.qty === 10).id, plainId = Number(await one(`select id from aotd.items where owner_id = $1 and def_id = 'bat_wings' and looted_by is null`, [A]));
    const l1 = await as(U[0], `select aotd.list_item($1,$2,$3,0,300)`, [A, lootedId, shelfA]), l2 = await as(U[0], `select aotd.list_item($1,$2,$3,1,100)`, [A, plainId, shelfA]);
    // what a visitor sees: the owner's level, how long each listing has stood, the Register
    await db.exec(`update aotd.listings set listed_at = now() - interval '8 days 3 hours' where id = ${l2.id}`);
    const seen = await as(U[1], `select aotd.list_shop($1)`, [HA.id]);
    eq([seen.owner_level, seen.register, seen.listings.map(l => l.listed_days), seen.listings.every(l => !!l.listed_at), seen.sales ?? null], [12, true, [0, 8], true, null], 'pg: a shop shows its owner\'s level, the Register, and whole days each listing has stood');
    eq((await as(U[1], `select aotd.list_houses($1)`, [j.server.id])).map(h => [h.owner, h.owner_level]).sort(), [['Alice', 12], ['Bob', 12]], 'pg: the street shows owner levels');
    // a player purchase: the posted price, register or not; the ledger says it was self-looted
    const sg0 = Number(await one(`select gold from aotd.characters where id = $1`, [A]));
    eq((await as(U[1], `select aotd.buy_from_shop($1,$2)`, [B, l1.id])).paid, 300, 'pg: a player pays the posted price at a shop with the Register');
    eq([Number(await one(`select gold from aotd.characters where id = $1`, [A])) - sg0, await one(`select self_looted from aotd.sales where seller_id = $1 and kind = 'player' order by id desc limit 1`, [A])], [300, true], 'pg: the seller gets exactly that (no tip), and the ledger says the goods were self-looted');
    eq(await one(`select looted_by from aotd.items where id = $1`, [lootedId]), A, 'pg: the item still says Alice looted it, so it is not Bob\'s own loot');
    // the Register of First Sale: Alice is away, nobody is hired, NPCs still buy and tip
    await db.exec(`update aotd.presence set heartbeat_at = now() - interval '10 minutes'; update aotd.houses set last_settled_at = now() - interval '1 hour'`);
    const st = await as(U[0], `select aotd.settle_shop($1, $2)`, [A, [l2.id]]);
    const paid = Math.min(100, GOODS.bat_wings.fair * 8 * 2);
    eq([st.sold, st.income, st.tips, st.budget], [[{ paid, listing: l2.id, self_looted: false }], paid, Math.floor(paid * ECON.registerTip.pct), 80], 'pg: the Register sells with the owner away (one sale per 45 s) and tips 3%');
    const shelfB = (await as(U[1], `select aotd.load_character($1)`, [B])).house.fixtures.find(f => f.kind === 'shelf').id;
    const lb = await as(U[1], `select aotd.list_item($1,$2,$3,0,300)`, [B, lootedId, shelfB]);
    const stb = await as(U[1], `select aotd.settle_shop($1, $2)`, [B, [lb.id]]);
    eq([stb.sold, stb.budget, stb.tips], [[], 0, 0], 'pg: without the Register an empty store sells nothing');
    await as(U[0], `select aotd.heartbeat($1, 0, 0, 0, 'hearthfolk')`, [A]); await as(U[1], `select aotd.heartbeat($1, 5, 0, 5, 'hearthfolk')`, [B]);
    await db.exec(`update aotd.houses set last_settled_at = now() - interval '1 hour'`);
    const stb2 = await as(U[1], `select aotd.settle_shop($1, $2)`, [B, [lb.id]]);
    eq([stb2.sold?.[0]?.self_looted, stb2.income, stb2.tips], [false, 300, 0], 'pg: Bob at his own till sells it: not self-looted (Alice looted it), and no tips without the Register');
    // the tip cap is per house per day
    const sell300 = async () => {
      const id = await put(A, 0, { kind: 'goods', def: 'bat_wings', name: 'Bat Wings', qty: 10 });
      const l = await as(U[0], `select aotd.list_item($1,$2,$3,0,300)`, [A, id, shelfA]);
      await db.exec(`update aotd.houses set last_settled_at = now() - interval '1 hour'`);
      return as(U[0], `select aotd.settle_shop($1, $2)`, [A, [l.id]]);
    };
    await db.exec(`update aotd.houses set tips_paid = ${ECON.registerTip.capPerDay - 2} where id = ${HA.id}`);
    eq((await sell300()).tips, 2, 'pg: tips stop at the day\'s cap');
    eq((await sell300()).tips, 0, 'pg: and stay stopped');
    await db.exec(`update aotd.houses set tips_day = current_date - 2 where id = ${HA.id}`);
    eq((await sell300()).tips, Math.floor(300 * ECON.registerTip.pct), 'pg: the cap is per day');
    eq(await one(`select count(*)::int from aotd.sales where seller_id = $1 and kind = 'npc' and not self_looted and at > now() - interval '1 minute'`, [A]), 4, 'pg: the ledger keeps self_looted on NPC sales too');
    // staff: a guard
    const guard = await as(U[0], `select aotd.hire_staff($1, 'guard', 'Rex')`, [A]);
    ok(guard.role === 'guard' && (await as(U[1], `select aotd.list_shop($1)`, [HA.id])).staff.some(x => x.role === 'guard'), 'pg: a guard is hired and shows on the shop');
    // players cannot reach the helpers or the new tables
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U[1]]);
    await db.exec('set role authenticated');
    for (const q of [`select aotd.has_unlock('${A}', 'leg_bag_holding_on')`, `select aotd.bag_slots('${A}')`, `select aotd.looter()`, `update aotd.characters set goods_slot = 3`, `update aotd.items set looted_by = owner_id`,
      `insert into aotd.consumable_cooldowns values ('${B}', 'potion', now())`, `delete from aotd.consumable_cooldowns`])
      await db.query(q).then(() => ok(false, `pg: a player ran: ${q}`), () => ok(true, ''));
    eq((await db.query('select count(*)::int n from aotd.consumable_cooldowns')).rows[0].n, 0, "pg: RLS hides other players' cooldowns");
    await db.exec('reset role');
    await wipe(A); await wipe(B);
    await db.exec(`delete from aotd.staff`);
  }
  // servers and RLS
  await db.exec(`update aotd.servers set capacity = 2 where name = 'PvP-1'`);
  eq((await as(U[2], `select aotd.join_server('pvp')`)).server?.name, 'PvP-2', 'pg: full server spills to PvP-2');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U[1]]);
  await db.exec('set role authenticated');
  eq((await db.query('select name from aotd.characters')).rows.map(r => r.name), ['Bob'], 'pg: RLS shows only your characters');
  await db.query('update aotd.characters set gold = 999999').then(() => ok(false, 'pg: direct gold write allowed'), () => ok(true, ''));
  await db.query(`update aotd.items set value = 999999`).then(() => ok(false, 'pg: direct item write allowed'), () => ok(true, ''));
  await db.query(`update aotd.fixtures set x = 5 where id = ${shelf}`);
  await db.exec('reset role');
  eq(await one(`select x from aotd.fixtures where id = ${shelf}`), 2, "pg: cannot move another player's fixture");
}

// ---- 6. the massive world: sizes, terrain, property (tools/backend-world.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkWorld({ ok, eq, PGlite });
  console.log(`massive world and property: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 7. Mycology: hidden mushroom kinds, identify and inspect (tools/backend-mycology.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkMycology({ ok, eq, PGlite });
  console.log(`mycology: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 8. XP: quest XP x xp_mult (tools/backend-xp.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkXp({ ok, eq, PGlite });
  console.log(`xp: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 9. Trade Orders: vendor stock, crates, the order clock, crates sold at full price (tools/backend-trade.mjs) ----
{
  const before = pass + failed;
  await checkTradeOrders({ ok, eq, PGlite });
  console.log(`trade orders: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 8. the Cart Golem's basket (tools/backend-cart.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkCart({ ok, eq, PGlite });
  console.log(`cart: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 10. corpse runs: report_death, owner-only PvE bodies, the Lost and Found (tools/backend-corpse.mjs) ----
{
  const before = pass + failed;
  await checkCorpseRun({ ok, eq, PGlite });
  console.log(`corpse runs: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 11. the studio flat and its bank chest (tools/backend-home.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkHome({ ok, eq, PGlite });
  console.log(`home: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 12. fishing and cooking (tools/backend-fishing.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkFishingCooking({ ok, eq, PGlite });
  console.log(`fishing and cooking: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 13. town merchants (tools/backend-market.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkMarket({ ok, eq, PGlite });
  console.log(`town merchants: ${pass + failed - before} checks${PGlite ? "" : " (static only: no PGlite)"}`);
}

// ---- 14. lumberjacking, farming and the yard (tools/backend-farming.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkFarm({ ok, eq, PGlite });
  console.log(`farming: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 15. buying back what was sold (tools/backend-buyback.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkBuyBack({ ok, eq, PGlite });
  console.log(`buying back: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 16. healers bring the fallen back (tools/backend-raise.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkRaise({ ok, eq, PGlite });
  console.log(`raising the fallen: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 17. the servers with agents (tools/backend-agents.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkAgents({ ok, eq, PGlite });
  console.log(`servers with agents: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

// ---- 18. the siege endgame: keeps, the Understock, its loot and merchant (tools/backend-siege.mjs; all migrations in order) ----
{
  const before = pass + failed;
  await checkSiege({ ok, eq, PGlite });
  console.log(`sieges: ${pass + failed - before} checks${PGlite ? '' : ' (static only: no PGlite)'}`);
}

await checkDestroy({ ok, eq, PGlite });
await checkCharacters({ ok, eq, PGlite });
await checkSocial({ ok, eq, PGlite });
await checkBag({ ok, eq, PGlite });       // the doubled bag
await checkSwap({ ok, eq, PGlite });      // trading face to face, and with agents
await checkCommission({ ok, eq, PGlite });      // the agents' crafting orders
await checkFly({ ok, eq, PGlite });      // ghosts that fly
console.log(`${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
