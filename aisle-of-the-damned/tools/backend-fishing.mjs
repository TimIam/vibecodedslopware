// Fishing and Cooking checks, run by tools/backend-check.mjs (section 12). Static:
// 20261221200000_aotd_fishing_cooking.sql's data block is js/items.js (tools/gen-fishing-cooking.mjs), the file is safe
// to run again and grants players nothing but catch_fish, the functions it replaces are otherwise the newest ones, and
// no dish or fish is worth more to a vendor than what goes into it. js/net.js's offline server plays the same rules.
// With PGlite: every migration in order, then an angler and a cook played as players, and what a cheater would try:
// casting in a loop, waters above their skill or level, claiming fish and dishes as loot, cooking without the food,
// a second Trade Order clock, a full bag.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as I from '../js/items.js';
import * as N from '../js/net.js';
import { farmingRows, isFarming } from './gen-farming.mjs';
import { checkFishing, fishingRows, FISHING_MIGRATION } from './gen-fishing-cooking.mjs';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();
const sorted = o => Object.entries(o || {}).sort(([a], [b]) => (a < b ? -1 : 1));
const costOf = rec => rec.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0);
const vendorPays = fair => Math.max(1, Math.round(fair * I.VENDOR_RATE)), haggled = fair => Math.max(1, Math.round(vendorPays(fair) * 16 / 15));   // the sellers here are Hearthfolk

export async function checkFishingCooking({ ok, eq, PGlite }) {
  // ---- static ----------------------------------------------------------------------------------------
  let stale = null; try { checkFishing(false); } catch (e) { stale = e.message; }
  eq(stale, null, 'the Fishing and Cooking block is js/items.js (tools/gen-fishing-cooking.mjs)');
  const text = fs.readFileSync(FISHING_MIGRATION, 'utf8').replace(/\r\n/g, '\n'), code = text.replace(/--[^\n]*/g, '');
  const fns = [...code.matchAll(/create or replace function (aotd\.\w+)\(([^)]*)\)[\s\S]*?\$\$([\s\S]*?)\$\$;/g)].map(m => ({ name: m[1], head: m[0].slice(0, m[0].indexOf('$$')), body: m[3] }));
  const body = n => fns.find(f => f.name === 'aotd.' + n)?.body || '';
  eq(fns.map(f => f.name.slice(5)).sort(), ['catch_fish', 'claim_loot', 'craft_item', 'fair_value', 'give_row', 'give_stack', 'learn_profession', 'roll_fish', 'sell_to_vendor'], 'fishing: the functions it makes or replaces');
  ok(!/create function /.test(code) && !/create table (?!if not exists)/.test(code) && [...code.matchAll(/add constraint (\w+)/g)].every(m => code.includes(`drop constraint if exists ${m[1]};`)), 'fishing: create or replace / if not exists only (safe to run again)');
  for (const f of fns) ok(/set search_path = ''/.test(f.head) && /security definer/.test(f.head), `${f.name} pins search_path, security definer`);
  for (const f of ['catch_fish', 'craft_item', 'claim_loot']) ok(/aotd\.mine\(p_character, true\)/.test(body(f)), `${f} checks the caller and locks the character`);
  const granted = [...code.matchAll(/grant execute on function([^;]*?)to authenticated/g)].flatMap(m => [...m[1].matchAll(/aotd\.(\w+)\(/g)].map(x => x[1]));
  eq(granted, ['catch_fish'], 'fishing grants players exactly catch_fish');
  ok(/revoke all on function aotd\.give_row\(uuid, text, int\), aotd\.roll_fish\(int, text, int\),\s+aotd\.catch_fish\(uuid, int, text\) from public, anon, authenticated;/.test(code), 'fishing takes PUBLIC execute back from every function it makes');
  ok(/alter table aotd\.fishing_clock enable row level security/.test(code) && /revoke all on aotd\.fishing_clock from public, anon, authenticated/.test(code) && !/create policy|grant (select|insert|update|delete|all)/.test(code), 'fishing_clock has RLS, no policy and no grants');
  // no loop: a vendor pays less for a dish than its ingredients cost, and less for the pantry goods than they do
  const dishes = I.RECIPES.filter(r => r.output.kind === 'dish'), orders = I.RECIPES.filter(r => r.trade && I.isCooking(r));
  eq([I.FISH.length, dishes.length, Object.keys(I.DISHES).length, Object.values(I.DISHES).filter(d => !isFarming(d)).length], [25, 40, 40, 30], '25 fish, 40 dishes (ten of them the farming migration\'s), a recipe each');
  ok(dishes.every(r => vendorPays(I.DISHES[r.output.id].fair) < costOf(r)), 'a vendor pays less for every dish than its ingredients cost: no buy, cook and pawn loop');
  ok(dishes.every(r => r.mats.some(m => I.MATERIALS[m.id].source !== 'vendor')), 'every dish needs something caught, gathered or picked');
  ok(orders.length > 0 && orders.every(r => I.tradeProfit(r) >= 1 && r.reqSkill <= I.MAX_GATHER_SKILL && r.mats.every(m => I.MATERIALS[m.id].source === 'vendor')), 'cooking Trade Orders: all vendor stock, at least 1g over it, within the 300 cap');
  ok(orders.every(r => I.PRIMARY.every(p => { const o = I.RECIPE[`${p}:trade:${r.level}`]; return I.tradeProfit(r) <= I.tradeProfit(o); })), 'a cooking Trade Order never pays more than a primary profession\'s at the same level');
  ok(I.SECONDARY.includes('fishing') && I.SECONDARY.includes('cooking'), 'items.js: both are secondary professions');
  await offlinePlay({ ok, eq });
  if (!PGlite) return;

  // ---- real Postgres --------------------------------------------------------------------------------------
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const useBefore = await one(`select value from aotd.config where key = 'consumable_use'`);
  await db.exec(text);     // safe to run again
  eq(sorted(await one(`select value from aotd.config where key = 'consumable_use'`)), sorted(useBefore), 'pg: a second run leaves the consumable rules alone');
  for (const [eff, rule] of Object.entries(I.CONSUMABLE_USE)) eq(sorted(useBefore[eff]), sorted(rule), `pg: the ${eff} rule is items.js CONSUMABLE_USE`);
  // the rows, as the database holds them
  const want = fishingRows(), farm = farmingRows();      // the farming migration's dishes are in the same tables
  const defs = (await db.query(`select id, name, kind, fair::int, tier, source, use, effect, stat, potency_base::float8 b, potency_per::float8 p, max_qty from aotd.item_defs where source = 'fishing' or use in ('pantry', 'dish') or id like 'trade_cooking_%'`)).rows.map(r => Object.values(r));
  eq(defs.sort(), [...want.defs, ...farm.defs.filter(d => d[6] === 'dish')].sort(), 'pg: item_defs are items.js fish, pantry goods, dishes and crates');
  eq(await one(`select count(*)::int from aotd.recipes where profession = 'cooking'`), want.recipes.length + farm.recipes.filter(r => r[1] === 'cooking').length, 'pg: a row per cooking recipe');
  // a dish is worth its own fair price, everything else what it was
  let off = [];
  for (const d of Object.values(I.DISHES)) for (const n of [1, 7]) {
    const v = Number(await one(`select aotd.fair_value('consumable', $1, null, $2, 'common', null, $3, null)`, [d.id, d.level, n]));
    if (v !== d.fair * n || I.fairPrice(I.makeDish(d.id)) !== d.fair) off.push([d.id, n, v]);
  }
  eq(off, [], 'pg: every dish is worth items.js fairPrice apiece, one or a stack');
  off = [];
  for (const rec of I.RECIPES.filter(r => r.output.kind === 'consumable')) for (const q of [94, 97, 100]) {
    const v = Number(await one(`select aotd.fair_value('consumable', $1, null, $2, 'common', $3, 1, null)`, [rec.output.id, rec.level, q]));
    if (v !== Math.max(2, Math.round(costOf(rec) * 0.75 * I.QUALITY[q].mult))) off.push([rec.id, q, v]);
  }
  eq(off, [], 'pg: potions are priced as before');
  // the odds
  for (const [tier, water, skill] of [[1, 'river', 0], [3, 'lake', 150], [5, 'river', 300], [2, null, 60], [2, 'the moon', 60]]) {
    const n = 6000, roll = await one(`select jsonb_object_agg(use, n) from (select d.use, count(*) n from generate_series(1, ${n}) g, lateral (select aotd.roll_fish($1 + 0 * g, $2, $3) id) r join aotd.item_defs d on d.id = r.id and d.tier = $1 group by d.use) x`, [tier, water, skill]);
    const odds = I.fishOdds(tier, water, skill), tot = Object.values(odds).reduce((a, b) => a + b, 0);
    eq(Object.keys(roll).sort(), Object.keys(odds).map(c => 'fish_' + c).sort(), `pg: tier ${tier} ${water}: the right classes bite`);
    ok(Object.entries(odds).every(([c, w]) => Math.abs((roll['fish_' + c] || 0) / n - w / tot) < 0.03), `pg: tier ${tier} ${water} at ${skill}: items.js fishOdds: ${JSON.stringify(roll)}`);
  }

  // ---- played ---------------------------------------------------------------------------------------------
  const U = ['a1200000-0000-0000-0000-000000000001', 'b1200000-0000-0000-0000-000000000002'];
  for (const u of U) await db.query('insert into auth.users values ($1)', [u]);
  const as = async (u, q, p = []) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
    try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; }
  };
  const srv = (await as(U[0], `select aotd.join_server('pve')`)).server.id;
  await as(U[1], `select aotd.join_server('pve')`);
  const mk = async (u, name) => (await as(u, `select aotd.create_character($1, $2, 'hearthfolk', 'bouncer')`, [srv, name])).character.id;
  const A = await mk(U[0], 'Angler'), B = await mk(U[1], 'Diner');
  const wipe = id => db.query(`delete from aotd.items where owner_id = $1 and container = 'bag'`, [id]);
  const skill = (id, prof, n) => db.query(`update aotd.professions set skill = $3 where character_id = $1 and prof = $2`, [id, prof, n]);
  const rested = id => db.query(`update aotd.fishing_clock set caught_at = now() - interval '1 minute' where character_id = $1`, [id]);
  const cast = (tier = 1, water = 'lake', u = U[0], id = A) => as(u, `select aotd.catch_fish($1, $2, $3)`, [id, tier, water]);
  const give = async (id, def, n) => {      // as the test's own hand: past the guard that only lets a mycologist make a mushroom
    await db.query(`select set_config('aotd.mycology', 'on', false)`);
    await db.query(`select aotd.give_stack($1, $2, $3)`, [id, def, n]);
    await db.query(`select set_config('aotd.mycology', '', false)`);
  };
  const stock = async (id, rec, times = 1) => { for (const m of rec.mats) await give(id, m.id, m.qty * times); };
  const bag = async id => (await db.query(`select id::int, def_id, ilvl, qty, potency, quality, value::int, looted_by from aotd.items where owner_id = $1 and container = 'bag' order by id`, [id])).rows;

  // who may cast
  await wipe(A);
  eq((await cast()).ERR, 'learn fishing first', 'pg: no fishing without Fishing');
  eq((await as(U[0], `select aotd.craft_item($1, 'cooking:pan_fried_minnow:3')`, [A])).ERR, 'needs cooking', 'pg: no cooking without Cooking');
  for (const p of ['fishing', 'cooking']) eq((await as(U[0], `select aotd.learn_profession($1, $2)`, [A, p])).professions?.find(x => x.prof === p)?.skill, 0, `pg: ${p} is learned at 0`);
  await as(U[0], `select aotd.learn_profession($1, 'weaponsmith')`, [A]);
  eq((await db.query(`select prof, is_primary from aotd.professions where character_id = $1 order by prof`, [A])).rows.map(r => [r.prof, r.is_primary]), [['cooking', false], ['fishing', false], ['weaponsmith', true]], 'pg: both beside a primary profession');
  eq((await as(U[0], `select aotd.learn_profession($1, 'loitering')`, [A])).code != null, true, 'pg: an unknown profession is still refused');
  eq((await cast(1, 'lake', U[1], A)).code != null, true, 'pg: nobody casts for someone else');
  await db.query(`update aotd.presence set heartbeat_at = now() - interval '1 hour' where character_id = $1`, [A]);
  eq((await cast()).ERR, 'join the server first', 'pg: nobody fishes from outside the server');
  // a catch
  await as(U[0], `select aotd.heartbeat($1, 0, 0, 0, 'hearthfolk')`, [A]);
  const c1 = await cast();
  eq(Object.keys(c1).sort(), ['cls', 'def', 'item', 'skill', 'skill_up'], 'pg: catch_fish answers { item, def, cls, skill, skill_up }: ' + (c1.ERR || ''));
  eq([c1.item?.def, c1.item?.qty, c1.cls, c1.skill, c1.skill_up], [c1.def, 1, I.MATERIALS[c1.def]?.fish, 1, true], 'pg: the item is the catch, and at the requirement Fishing goes up');
  ok(I.MATERIALS[c1.def]?.tier === 1 && c1.cls !== 'river', 'pg: a tier 1 lake has tier 1 fish and no river fish');
  eq((await bag(A))[0].looted_by, A, 'pg: the angler looted it');
  // one per fish_cast_secs, however it is asked
  for (const w of ['lake', 'river', null]) eq((await cast(1, w)).code, 'PT429', 'pg: one catch per fish_cast_secs, whatever the water');
  await db.query(`update aotd.fishing_clock set caught_at = now() - interval '3.3 seconds' where character_id = $1`, [A]);
  eq((await cast()).code, 'PT429', 'pg: ... still out at 3.3 s');
  await db.query(`update aotd.fishing_clock set caught_at = now() - interval '3.6 seconds' where character_id = $1`, [A]);
  ok(!(await cast()).ERR, 'pg: ... back at 3.6 s');
  await rested(A);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U[0]]);
  const burst = (await db.query(`select 1 from generate_series(1, 3) g, lateral (select aotd.catch_fish($1, 1 + 0 * g, 'lake')) x`, [A]).then(() => 'three fish', e => e.code));
  eq(burst, 'PT429', 'pg: three casts in one statement: refused');
  eq((await bag(A)).reduce((n, r) => n + r.qty, 0), 2, 'pg: ... and nothing is kept');
  // silly waters
  await rested(A);
  for (const t of [0, -1, 6, 999, null]) eq((await cast(t)).code, 'PT400', `pg: tier ${t} is no water`);
  eq((await cast(2)).ERR, 'needs fishing 60', 'pg: a tier 2 water needs Fishing 60');
  await skill(A, 'fishing', 300);
  eq((await cast(3)).ERR, 'that water is too wild for you', 'pg: level 1 fishes tier 2 at most, whatever the skill');
  const c2 = await cast(2, "river'; drop table aotd.items; --");
  eq([I.MATERIALS[c2.def]?.tier, c2.cls === 'river', c2.skill, c2.skill_up], [2, false, 300, false], 'pg: any other water is a lake, and Fishing stops at 300');
  // stacking and the row that comes back
  await wipe(A);
  let wrong = 0;
  for (let k = 0; k < 60; k++) {
    await rested(A);
    const c = await cast(1, k % 2 ? 'river' : 'lake'), r = (await bag(A)).find(x => x.id === Number(c.item?.id));
    if (!r || r.def_id !== c.def || r.qty !== c.item.qty) wrong++;
  }
  const caught = await bag(A);
  eq(wrong, 0, 'pg: every catch answers with the row it went into');
  eq([caught.reduce((s, r) => s + r.qty, 0), caught.every(r => r.qty <= I.STACK_MAX.mat), caught.filter(r => r.qty < I.STACK_MAX.mat).length === new Set(caught.filter(r => r.qty < I.STACK_MAX.mat).map(r => r.def_id)).size], [60, true, true], 'pg: sixty fish stack to 10');
  // a full bag: refused before the roll, so a half stack of trophies cannot sift the catch
  await wipe(A);
  for (let k = 0; ; k++) { const s = await one(`select aotd.free_bag_slot($1)`, [A]); if (s == null || k > 60) break; await db.query(`insert into aotd.items (kind, def_id, name, qty, owner_id, container, slot) values ('material', 'fish_golden_guppy', 'Golden Guppy', 1, $1, 'bag', $2)`, [A, s]); }
  await rested(A);
  const full = new Set(); for (let k = 0; k < 40; k++) full.add((await cast()).ERR);
  eq([...full], ['your bag is full'], 'pg: a full bag catches nothing, room on a stack or not');
  await wipe(A);

  // claim_loot mints neither fish nor dishes nor crates nor pantry goods
  await db.query(`update aotd.characters set loot_claimed_at = now() - interval '10 minutes', level = 25 where id = $1`, [A]);
  const sly = [['material', 'fish_golden_guppy'], ['goods', 'fish_golden_guppy'], ['consumable', 'dish_golden_guppy_platter'], ['material', 'dish_golden_guppy_platter'], ['goods', 'dish_golden_guppy_platter'],
    ['material', 'trade_cooking_1'], ['material', 'cooking_salt'], ['dish', 'dish_golden_guppy_platter'], ['mat', 'fish_golden_guppy']].map(([kind, id]) => ({ kind, id, qty: 4 }));
  const cl = await as(U[0], `select aotd.claim_loot($1, $2::jsonb)`, [A, JSON.stringify(sly)]);
  eq([cl.items?.length, cl.refused?.length], [0, sly.length], 'pg: claim_loot refuses fish, dishes, crates and pantry goods: ' + JSON.stringify(cl.refused?.map(r => r.why)));
  ok(/caught/.test(cl.refused?.[0]?.why || ''), 'pg: ... because fish are caught');
  eq((await bag(A)).length, 0, 'pg: ... and nothing reached the bag');
  // ordinary loot still drops
  await db.query(`update aotd.characters set loot_claimed_at = now() - interval '10 minutes', level = 1 where id = $1`, [A]);
  const good = Object.keys(I.GOOD_REAGENTS)[0];
  eq((await as(U[0], `select aotd.claim_loot($1, $2::jsonb)`, [A, JSON.stringify([{ kind: 'goods', id: good, qty: 2 }])])).items?.length, 1, 'pg: a monster\'s goods still do');
  await wipe(A);

  // ---- cooking ---------------------------------------------------------------------------------------------
  const stew = I.RECIPE['cooking:cellar_carp_stew:3'], dish = I.DISHES[stew.output.id];
  eq((await as(U[0], `select aotd.craft_item($1, $2)`, [A, stew.id])).code != null, true, 'pg: no stew without the carp');
  await db.query('update aotd.characters set gold = 1000 where id = $1', [A]);
  eq((await as(U[0], `select aotd.buy_supplies($1, 'cooking_salt', 3)`, [A])).ERR, undefined, 'pg: suppliers sell pantry goods');
  eq(Number(await one('select gold from aotd.characters where id = $1', [A])), 1000 - 3 * I.MATERIALS.cooking_salt.fair, 'pg: ... at their fair price');
  for (const id of ['fish_cellar_carp', dish.id, 'trade_cooking_1']) eq((await as(U[0], `select aotd.buy_supplies($1, $2, 1)`, [A, id])).code != null, true, `pg: ... and not ${id}`);
  await wipe(A);
  await stock(A, stew, 4);
  const k1 = await as(U[0], `select aotd.craft_item($1, $2)`, [A, stew.id]), k2 = await as(U[0], `select aotd.craft_item($1, $2)`, [A, stew.id]);
  eq([k1.item?.def, k1.item?.qty, k1.quality, k1.skill, k1.skill_up], [dish.id, 1, null, 1, true], 'pg: a dish has no quality, and at the requirement Cooking goes up: ' + (k1.ERR || ''));
  eq([k2.item?.id, k2.item?.qty], [k1.item?.id, 2], 'pg: the second goes on the same stack');
  const row = (await bag(A)).find(r => r.def_id === dish.id);
  eq([row.ilvl, row.qty, row.potency, row.quality, row.value], [dish.level, 2, dish.base, null, dish.fair * 2], 'pg: a dish row has its level, its potency and its fair price');
  eq((await as(U[0], `select aotd.craft_item($1, 'cooking:pan_fried_minnow:3')`, [A])).ERR, 'needs skill 5', 'pg: a dish above your skill is refused');
  eq((await bag(A)).filter(r => r.def_id !== dish.id).map(r => r.qty), stew.mats.map(m => m.qty * 2), 'pg: ... and the food for two is gone, no more');
  await skill(A, 'cooking', 300);
  const k3 = await as(U[0], `select aotd.craft_item($1, $2)`, [A, stew.id]);
  eq([k3.skill, k3.skill_up, k3.item?.qty], [300, false, 3], 'pg: Cooking stops at 300');
  // every dish, from its recipe
  off = [];
  for (const rec of dishes) {
    await wipe(A); await stock(A, rec);
    const k = await as(U[0], `select aotd.craft_item($1, $2)`, [A, rec.id]), d = I.DISHES[rec.output.id], [r, ...rest] = await bag(A);
    if (k.ERR || rest.length || [r.def_id, r.ilvl, r.qty, r.potency, r.quality, r.value].join() !== [d.id, d.level, 1, d.base, '', d.fair].join()) off.push([rec.id, k.ERR, r]);
  }
  eq(off, [], 'pg: all 40 dishes cook from exactly their recipe');
  // a full bag gives the food back
  await wipe(A); await stock(A, stew, 2);
  for (let k = 0; ; k++) { const s = await one(`select aotd.free_bag_slot($1)`, [A]); if (s == null || k > 60) break; await db.query(`insert into aotd.items (kind, def_id, name, qty, owner_id, container, slot) values ('material', 'flour', 'Sack of Flour', 10, $1, 'bag', $2)`, [A, s]); }
  eq([(await as(U[0], `select aotd.craft_item($1, $2)`, [A, stew.id])).ERR, (await bag(A)).filter(r => r.def_id !== 'flour').map(r => r.qty)], ['your bag is full', stew.mats.map(m => m.qty * 2)], 'pg: no room for the dish: the ingredients stay');

  // dishes through the bank, a friend's hands and a shop, as whole rows; never on an alchemist's stack
  await wipe(A); await give(A, dish.id, 14);
  eq((await bag(A)).map(r => [r.qty, r.ilvl, r.potency, r.value]), [[10, 3, dish.base, dish.fair * 10], [4, 3, dish.base, dish.fair * 4]], 'pg: fourteen are a stack of ten and one of four');
  const pot = Object.keys(I.CONSUMABLES).find(id => !I.isDish({ id }));
  await db.query(`insert into aotd.items (kind, def_id, name, ilvl, rarity, qty, quality, potency, owner_id, container, slot) values ('consumable', $2, 'Potion', 4, 'common', 2, 96, 50, $1, 'bag', aotd.free_bag_slot($1))`, [A, pot]);
  const potion = (await bag(A)).find(r => r.def_id === pot);
  await give(A, dish.id, 3);
  eq([(await bag(A)).find(r => r.def_id === pot), (await bag(A)).filter(r => r.def_id === dish.id).map(r => r.qty)], [potion, [10, 7]], 'pg: dishes top up dishes and leave potions alone');
  await as(U[1], `select aotd.heartbeat($1, 0, 0, 0, 'hearthfolk')`, [B]);
  const seven = (await bag(A)).find(r => r.def_id === dish.id && r.qty === 7);
  await wipe(B);
  const gift = await as(U[0], `select aotd.give_item($1, $2, $3)`, [A, seven.id, B]);
  eq([gift.ERR, (await bag(B)).map(r => [r.id, r.qty, r.ilvl, r.potency, r.value])], [undefined, [[seven.id, 7, 3, dish.base, dish.fair * 7]]], 'pg: a gift arrives whole');
  await db.query('update aotd.characters set gold = 1000000 where id = any($1)', [[A, B]]);
  const props = (await as(U[0], `select aotd.list_properties($1, 'brindlemarket')`, [srv])).properties;
  const stall = props.filter(p => p.tier === 'stall' && p.for_rent).sort((a, b) => a.rent - b.rent)[0];
  const rent = await as(U[0], 'select aotd.rent_property($1, $2, $3)', [A, stall.id, stall.rent]);
  const shelf = rent.store?.fixtures?.find(f => f.kind === 'shelf')?.id, ten = (await bag(A)).find(r => r.def_id === dish.id);
  const li = await as(U[0], 'select aotd.list_item($1, $2, $3, 0, 77)', [A, ten.id, shelf]);
  const sale = await as(U[1], 'select aotd.buy_from_shop($1, $2)', [B, li.id]);
  eq([li.ERR, sale.item?.def, sale.item?.qty, (await bag(B)).find(r => r.id === ten.id)?.potency], [undefined, dish.id, 10, dish.base], 'pg: ten stews over the counter, as they were: ' + (sale.ERR || ''));

  // selling and eating
  const g0 = Number(await one('select gold from aotd.characters where id = $1', [B]));
  const sold = await as(U[1], `select aotd.sell_to_vendor($1, $2)`, [B, ten.id]);
  eq([Number(sold.paid), Number(await one('select gold from aotd.characters where id = $1', [B])) - g0], [haggled(dish.fair * 10), haggled(dish.fair * 10)], 'pg: a vendor pays 16% for a dish (Born Haggler)');
  ok((await as(U[1], `select aotd.salvage_item($1, $2)`, [B, seven.id])).ERR, 'pg: a dish does not salvage');
  const eat = await as(U[1], `select aotd.use_consumable($1, $2)`, [B, seven.id]), R = I.CONSUMABLE_USE.meal;
  eq([eat.def, eat.effect, eat.stat, eat.potency, eat.category, eat.cooldown_secs, eat.duration_secs, eat.left], [dish.id, 'meal', dish.stat, dish.base, R.category, R.cooldown, R.duration, 6], 'pg: a meal is eaten: one off the stack, Well Fed for its time');
  ok(/not ready/.test((await as(U[1], `select aotd.use_consumable($1, $2)`, [B, seven.id])).ERR || ''), 'pg: one meal at a time');

  // cooking Trade Orders: the crate, and the one clock a crafter has
  await wipe(A); await db.query('delete from aotd.trade_clock'); await skill(A, 'cooking', 0);
  const order = I.RECIPE['cooking:trade:1'], smith = I.RECIPE['weaponsmith:trade:1'], crate = I.MATERIALS[order.output.id];
  await stock(A, order, 3); await stock(A, smith, 2);
  const o1 = await as(U[0], `select aotd.craft_item($1, $2)`, [A, order.id]);
  eq([o1.item?.def, o1.item?.qty, o1.quality, o1.skill], [crate.id, 1, null, 1], 'pg: a cook fills a Trade Order: ' + (o1.ERR || ''));
  eq([(await as(U[0], `select aotd.craft_item($1, $2)`, [A, order.id])).code, (await as(U[0], `select aotd.craft_item($1, $2)`, [A, smith.id])).code], ['PT429', 'PT429'], 'pg: one order per trade_secs across both professions');
  await db.query(`update aotd.trade_clock set filled_at = now() - interval '1 minute'`);
  const o2 = await as(U[0], `select aotd.craft_item($1, $2)`, [A, order.id]);
  eq([o2.item?.id, o2.item?.qty], [o1.item.id, 2], 'pg: crates stack, and the stack comes back');
  eq(Number((await as(U[0], `select aotd.sell_to_vendor($1, $2)`, [A, o2.item.id])).paid), crate.fair * 2, 'pg: a vendor pays crates their full price');
  await db.query(`update aotd.trade_clock set filled_at = now() - interval '1 minute'`);
  const o3 = await as(U[0], `select aotd.craft_item($1, $2)`, [A, smith.id]);
  ok(o3.item?.def === smith.output.id && o3.quality >= 94 && o3.skill === 1, 'pg: a weaponsmith\'s order is as it was: ' + (o3.ERR || ''));

  // what players can reach directly
  const may = async f => one(`select has_function_privilege('authenticated', $1, 'execute')`, [f]);
  for (const f of ['catch_fish(uuid, int, text)', 'craft_item(uuid, text, text)', 'claim_loot(uuid, jsonb, bigint, bigint)', 'learn_profession(uuid, text)', 'use_consumable(uuid, bigint)']) eq([await may('aotd.' + f), await one(`select has_function_privilege('anon', $1, 'execute')`, ['aotd.' + f])], [true, false], `pg: players, and only players, may call ${f}`);
  for (const f of ['give_stack(uuid, text, int, text)', 'give_row(uuid, text, int)', 'roll_fish(int, text, int)', 'gather_skill_up(uuid, text, int)']) eq(await may('aotd.' + f), false, `pg: players may not call ${f}`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U[0]]);
  await db.exec('set role authenticated');
  for (const [q, what] of [['select * from aotd.fishing_clock', 'read the fishing clock'], ['delete from aotd.fishing_clock', 'reset the fishing clock'], [`select aotd.roll_fish(5, 'lake', 300)`, 'roll a fish'],
    [`select aotd.give_row('${A}', 'fish_last_aisle_leviathan', 10)`, 'give themselves a fish'], [`select aotd.give_stack('${A}', 'fish_last_aisle_leviathan', 10)`, 'give themselves a stack']])
    await db.query(q).then(() => ok(false, `pg: a player could ${what}`), e => ok(e.code === '42501', `pg: a player cannot ${what}: ${e.message}`));
  await rested(A).catch(() => {});
  await db.query(`select aotd.catch_fish($1, 1, 'lake')`, [A]).then(() => ok(true, ''), e => ok(e.code === 'PT429', 'pg: a player can call catch_fish: ' + e.message));
  await db.exec('reset role'); await db.exec('set role anon');
  await db.query(`select aotd.catch_fish($1, 1, 'lake')`, [A]).then(() => ok(false, 'pg: anon caught a fish'), e => ok(e.code === '42501', 'pg: anon cannot'));
  await db.exec('reset role');
}

// js/net.js's offline world plays the same rules as the SQL (the mirror the game runs against with no backend).
async function offlinePlay({ ok, eq }) {
  const net = N.offlineNet();
  if (typeof net.catchFish !== 'function') { ok(false, 'js/net.js offers catchFish (online and offline)'); return; }
  eq(N.RULES.fishCastSecs, I.FISHING.castSecs, 'js/net.js RULES.fishCastSecs is items.js FISHING.castSecs');
  await net.signIn();
  const { server } = await net.joinServer('pve');
  const A = (await net.createCharacter(server.id, 'Angler', 'hearthfolk', 'bouncer')).character.id, W = net._world();
  const err = p => p.then(() => null, e => e.message), bag = () => Object.values(W.items).filter(i => i.owner_id === A && i.container === 'bag');
  const wipe = () => { for (const i of bag()) delete W.items[i.id]; };
  let slot = 0;
  const put = (def, qty, more = {}) => { const id = ++W.seq; W.items[id] = { id, kind: 'material', def, name: def, level: 1, rarity: 'common', qty, stats: {}, owner_id: A, container: 'bag', slot: slot++, ...more }; return id; };
  wipe();
  eq(await err(net.catchFish(A, 1, 'lake')), 'learn fishing first', 'offline: no fishing without Fishing');
  await net.learnProfession(A, 'fishing'); await net.learnProfession(A, 'cooking');
  eq([W.profs[A].fishing, W.profs[A].cooking], [0, 0], 'offline: both are learned at 0');
  await net.heartbeat(A, [0, 0, 0], 'hearthfolk');
  const c = await net.catchFish(A, 1, 'lake');
  eq([Object.keys(c).sort(), c.item.def, c.item.qty, c.cls, c.skill, c.skill_up, W.items[c.item.id].looted_by], [['cls', 'def', 'item', 'skill', 'skill_up'], c.def, 1, I.MATERIALS[c.def].fish, 1, true, A], 'offline: a catch, as the server answers');
  eq(await err(net.catchFish(A, 1, 'river')), 'your line is still out', 'offline: one catch per fishCastSecs');
  for (const t of [0, 6, null]) { W.fishAt[A] = 0; eq(await err(net.catchFish(A, t, 'lake')), 'no such water', `offline: tier ${t} is no water`); }
  eq(await err(net.catchFish(A, 2, 'lake')), 'needs fishing 60', 'offline: a tier 2 water needs Fishing 60');
  W.profs[A].fishing = 300;
  eq(await err(net.catchFish(A, 3, 'lake')), 'that water is too wild for you', 'offline: level 1 fishes tier 2 at most');
  W.chars[A].loot_claimed_at -= 600000;
  const sly = [['material', 'fish_golden_guppy'], ['consumable', 'dish_golden_guppy_platter'], ['material', 'dish_golden_guppy_platter'], ['material', 'trade_cooking_1'], ['material', 'cooking_salt']].map(([kind, id]) => ({ kind, id, qty: 4 }));
  const cl = await net.claimLoot(A, sly);
  eq([cl.items.length, cl.refused.length], [0, sly.length], 'offline: claim_loot refuses fish, dishes, crates and pantry goods');
  // cooking
  wipe();
  const stew = I.RECIPE['cooking:cellar_carp_stew:3'], d = I.DISHES[stew.output.id];
  for (const m of stew.mats) put(m.id, m.qty * 2);
  const k1 = await net.craftItem(A, stew.id), k2 = await net.craftItem(A, stew.id), row = W.items[k2.item.id];
  eq([k1.quality, k1.skill, k1.skill_up, k2.item.id === k1.item.id], [null, 1, true, true], 'offline: a dish has no quality, Cooking goes up, and dishes stack');
  eq([row.def, row.level, row.qty, row.potency, row.quality ?? null, N.fairValue(row)], [d.id, d.level, 2, d.base, null, d.fair * 2], 'offline: the row the server would make');
  eq([bag().length, W.profs[A].cooking <= 2], [1, true], 'offline: the food is gone');
  const eat = await net.useConsumable(A, row.id), R = I.CONSUMABLE_USE.meal;
  eq([eat.effect, eat.stat, eat.potency, eat.category, eat.cooldown_secs, eat.duration_secs, eat.left], ['meal', d.stat, d.base, R.category, R.cooldown, R.duration, 1], 'offline: a meal is eaten');
  // one order clock for both professions, and every dish at the price the server gives it
  wipe(); await net.learnProfession(A, 'weaponsmith'); W.tradeAt = {};
  const order = I.RECIPE['cooking:trade:1'], smith = I.RECIPE['weaponsmith:trade:1'];
  for (const r of [order, smith]) for (const m of r.mats) put(m.id, m.qty);
  const o = await net.craftItem(A, order.id);
  eq([o.item.def, o.quality], [order.output.id, null], 'offline: a cook fills a Trade Order');
  eq(await err(net.craftItem(A, smith.id)), 'still filling the last order', 'offline: one order per tradeSecs across both professions');
  ok(Object.values(I.DISHES).every(x => N.fairValue({ kind: 'consumable', def: x.id, level: x.level, qty: 3 }) === x.fair * 3), 'offline: fairValue of every dish is the server\'s');
}
