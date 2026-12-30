#!/usr/bin/env node
// The agents' crafting orders (20261229210000_aotd_commissions.sql) played on PGlite: the same orders as js/commission.js, taking,
// crafting, handing over, and everything somebody might try. Part of tools/backend-check.mjs; alone:
//   AOTD_PGLITE=<package folder> node tools/backend-commission.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as I from '../js/items.js';
import { PROFS, SLOTS, COMMISSION, orderAt, turnAt, ordersAt, payFor, tipFor, orderXp } from '../js/commission.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const COMMISSION_MIGRATION = '20261229210000_aotd_commissions.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const sorted = o => (Array.isArray(o) ? o.map(sorted) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sorted(o[k])])) : o);

export async function checkCommission({ ok, eq, PGlite }) {
  const text = fs.readFileSync(path.join(dir, COMMISSION_MIGRATION), 'utf8'), code = text.replace(/--.*$/gm, '');
  ok(!/\bdrop\b|\btruncate\b|\bdelete from\b/i.test(code.replaceAll('commission_drop', '')), 'orders: the migration drops and deletes nothing');
  const fns = code.split(/create or replace function /).slice(1), OPEN = ['commission_board', 'commission_take', 'commission_drop', 'commission_deliver', 'craft_item'];
  for (const f of fns) ok(/security definer set search_path = ''/.test(f), `orders: ${f.slice(0, f.indexOf('('))} pins search_path`);
  // craft_item is the one before it and three lines more
  const craft = s => { const i = s.indexOf('create or replace function aotd.craft_item('); return s.slice(i, s.indexOf('$$;', i)); }, was = craft(fs.readFileSync(path.join(dir, '20261229120000_aotd_siege.sql'), 'utf8'));
  eq(craft(text).split('\n').filter(l => !/dishes_cooked/.test(l)).join('\n'), was, 'orders: craft_item is as it was, but for the count of dishes');
  if (!PGlite) return;
  const db = new PGlite(); await db.exec(STUB);
  for (const f of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(text); ok(true, 'orders: the migration runs again');
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  for (const f of fns) {
    const name = f.slice(5, f.indexOf('(')), sig = await one(`select oid::regprocedure::text from pg_proc where proname = $1 and pronamespace = 'aotd'::regnamespace`, [name]);
    eq([await one(`select has_function_privilege('anon', $1, 'execute')`, [sig]), await one(`select has_function_privilege('authenticated', $1, 'execute')`, [sig])], [false, OPEN.includes(name)], `orders: who may call ${name}`);
  }
  for (const t of ['commissions', 'dishes_cooked']) ok(!(await one(`select has_table_privilege('authenticated', $1, 'select, insert, update, delete')`, ['aotd.' + t])) && await one(`select relrowsecurity from pg_class where oid = $1::regclass`, ['aotd.' + t]), `orders: nobody reaches ${t} directly`);

  // ---- the same orders on both sides
  let same = 0, n = 0, first = null;
  for (const server of [1, 7]) for (const prof of PROFS) for (let slot = 0; slot < SLOTS; slot++) for (const t of [0, 1, 2, 3].map(k => turnAt(server, prof, slot, 1798500000) + k * 5)) {
    const a = sorted(await one('select aotd.commission_order($1, $2, $3, $4)', [server, prof, slot, t])), b = sorted(orderAt(server, prof, slot, t)); n++;
    if (JSON.stringify(a) === JSON.stringify(b)) same++; else first ||= [a, b];
  }
  eq(same, n, `orders: client and server agree on ${n} orders`); if (first) console.log(first);
  eq([await one(`select aotd.commission_order(1, 'mining', 0, 5)`), await one(`select aotd.commission_order(1, 'tailor', 11, 5)`)], [null, null], 'orders: nothing for a profession or a slot there is not');

  // ---- players
  const uid = i => `${String(i).repeat(8)}-1111-4111-8111-111111111111`, P = {}; let i = 0;
  const as = (who, q, p = []) => db.transaction(async tx => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid(P[who].i)]); await tx.exec('set local role authenticated');
    return Object.values((await tx.query(q, p)).rows[0] || {})[0];
  }).catch(e => ({ ERR: e.message, code: e.code }));
  const rpc = (who, fn, ...a) => as(who, `select aotd.${fn}(${['', ...a].map((_, i) => '$' + (i + 1)).join(',')})`, [P[who].id, ...a.map(x => (x && typeof x === 'object' ? JSON.stringify(x) : x))]);
  const here = who => db.query(`update aotd.presence set character_id = $1, heartbeat_at = now() where user_id = $2`, [P[who].id, uid(P[who].i)]);
  const servers = await one(`insert into auth.users values ('${uid(9)}') returning id`) && (await db.query('select id, agents from aotd.servers where ruleset = $1', ['pve'])).rows, A = Number(servers.find(s => s.agents).id);
  const join = async (name, server) => {
    P[name] = { i: ++i }; await db.query('insert into auth.users values ($1)', [uid(i)]); const sid = (await as(name, 'select aotd.join_server($1, $2)', ['pve', server])).server.id;
    P[name].id = (await as(name, `select aotd.create_character($1, $2, 'hearthfolk', 'mender')`, [sid, name])).character.id; P[name].sid = sid; await db.query('delete from aotd.items where owner_id = $1', [P[name].id]);
    await here(name); await db.query(`update aotd.characters set gold = 100, zone = 'town' where id = $1`, [P[name].id]);
  };
  await join('Ann', A); await join('Bob', A); await join('Cy', Number(servers.find(s => !s.agents).id));
  const now = Number(await one('select floor(extract(epoch from now()))::bigint')), all = ordersAt(A, now), slot = (prof, s) => all.find(o => o.prof === prof && o.slot === s);
  const setSkill = async (who, prof, s) => { if (prof !== 'cooking') await db.query(`delete from aotd.professions where character_id = $1 and prof not in ('cooking', $2)`, [P[who].id, prof]); await db.query('insert into aotd.professions (character_id, prof, skill) values ($1, $2, $3) on conflict (character_id, prof) do update set skill = excluded.skill', [P[who].id, prof, s]); };
  const give = async (who, def, qty) => { while (qty > 0) { const q = Math.min(qty, 10); await db.query(`select aotd.give_stack($1, $2, $3)`, [P[who].id, def, q]); qty -= q; } };
  const make = async (who, o, times = 1) => { let r; for (let k = 0; k < times; k++) { for (const m of I.RECIPE[o.recipe].mats) await give(who, m.id, m.qty); r = await rpc(who, 'craft_item', o.recipe, o.cls); if (r.ERR) throw Error(r.ERR); } return r.item.id; };
  const char = async who => (await db.query('select gold::int, xp::int, level from aotd.characters where id = $1', [P[who].id])).rows[0], bag = async who => (await db.query(`select id::int, coalesce(base, def_id) as d, qty from aotd.items where owner_id = $1 and container = 'bag' order by id`, [P[who].id])).rows;
  const fails = async (code, re, p, label) => { const r = await p; ok(r?.ERR && r.code === code && re.test(r.ERR), `orders: ${label}`, JSON.stringify(r)); };

  // ---- taking
  const smith = slot('weaponsmith', 0), other = slot('weaponsmith', 1), high = slot('weaponsmith', 6), stew = slot('cooking', 0);
  await fails('PT409', /nobody is asking/, rpc('Cy', 'commission_board'), 'none on a server without agents'); await setSkill('Cy', 'weaponsmith', 0); await fails('PT409', /nobody is asking/, rpc('Cy', 'commission_take', smith.key), 'nor to take there');
  await fails('PT403', /not your character/, as('Bob', 'select aotd.commission_take($1, $2)', [P.Ann.id, smith.key]), 'nobody takes in another name');
  await fails('PT409', /needs weaponsmith/, rpc('Ann', 'commission_take', smith.key), 'not without the profession'); await setSkill('Ann', 'weaponsmith', 0);
  await fails('PT409', /needs skill/, rpc('Ann', 'commission_take', high.key), 'nor far above your skill');
  for (const k of ['weaponsmith:0:1', `weaponsmith:0:${+smith.key.split(':')[2] + 1}`]) await fails('PT409', /no longer open/, rpc('Ann', 'commission_take', k), 'an order whose time is not now: ' + k);
  for (const k of ['', 'x', 'weaponsmith:12:5', 'mining:0:62000', "tailor:0:1'; --", null]) await fails('PT404', /no such order/, rpc('Ann', 'commission_take', k), 'a made-up order: ' + k);
  let s = await rpc('Ann', 'commission_take', smith.key); eq([s.jobs?.length, s.jobs?.[0].key, s.jobs?.[0].pay, s.jobs?.[0].due - s.now, s.day.most], [1, smith.key, smith.pay, 86400, 6], 'orders: taken, for a day'); eq((await rpc('Ann', 'commission_take', smith.key)).jobs.length, 1, 'orders: taking twice is taking once');

  // ---- cheating
  const mk = async (who, o, more = {}) => { const v = { base: o.item, level: o.level, quality: 95, crafter: who, rarity: 'uncommon', ...more }; return Number((await db.query(`select (aotd.give_gear($1, $2, 'Thing', $3, $4, 'mender', '{}', $5, $6)).id`, [P[who].id, v.base, v.level, v.rarity, v.quality, v.crafter])).rows[0].id); };
  const hand = (who, o, ids) => rpc(who, 'commission_deliver', o.key, ids.map(id => (Array.isArray(id) ? { id: id[0], qty: id[1] } : { id, qty: 1 }))), before = await char('Ann');
  await fails('PT409', /your own work/, hand('Ann', smith, [await mk('Ann', smith, { crafter: 'Bob' })]), "another's work is refused"); await fails('PT409', /your own work/, hand('Ann', smith, [await mk('Ann', smith, { crafter: null, quality: null })]), 'and what nobody signed (a drop, a merchant\'s)');
  await fails('PT409', /not what they asked/, hand('Ann', smith, [await mk('Ann', smith, { base: 'plate_chest' })]), 'the wrong thing'); await fails('PT409', /not what they asked/, hand('Ann', smith, [await mk('Ann', smith, { level: smith.level + 3 })]), 'the wrong level');
  await fails('PT404', /not in your bag/, hand('Ann', smith, [await mk('Bob', smith, { crafter: 'Ann' })]), "a thing in somebody else's bag"); const mine = await make('Ann', smith);
  await fails('PT409', /asked for 1, not 2/, hand('Ann', smith, [mine, await mk('Ann', smith)]), 'too many'); await fails('PT400', /twice/, hand('Ann', smith, [mine, mine]), 'the same thing twice'); await fails('PT409', /you have 1/, hand('Ann', smith, [[mine, 2]]), 'more than there is');
  for (const bad of [[], [[mine, 0]], [[mine, -1]], [{ id: mine }], ['x']]) ok((await rpc('Ann', 'commission_deliver', smith.key, bad)).ERR, 'orders: nonsense is refused: ' + JSON.stringify(bad)); ok((await rpc('Ann', 'commission_deliver', smith.key, null)).ERR, 'orders: and nothing at all');
  await fails('PT404', /not taken/, hand('Bob', smith, [mine]), "an order Bob has not taken"); await fails('PT404', /not taken/, hand('Ann', other, [mine]), 'an order Ann has not taken'); await fails('PT403', /not your/, as('Bob', 'select aotd.commission_deliver($1, $2, $3)', [P.Ann.id, smith.key, JSON.stringify([{ id: mine, qty: 1 }])]), 'handing over in another name');
  await db.query(`update aotd.characters set zone = 'dungeon' where id = $1`, [P.Ann.id]); await fails('PT409', /open/, hand('Ann', smith, [mine]), 'not from indoors'); await db.query(`update aotd.characters set zone = 'town' where id = $1`, [P.Ann.id]);
  eq([await char('Ann'), (await bag('Ann')).some(x => x.id === mine)], [before, true], 'orders: after all that Ann has the thing and not a coin more');

  // ---- done, once
  const q = (await db.query('select * from aotd.items where id = $1', [mine])).rows[0], worth = Number(await one('select aotd.fair_value($1, null, $2, $3, $4, $5, 1, $6)', ['gear', q.base, q.ilvl, q.rarity, q.quality, q.stats])), pay = payFor(smith, worth), tip = tipFor(A, P.Ann.id, smith, pay), had = await bag('Ann');
  const [d, again] = await Promise.all([hand('Ann', smith, [mine]), hand('Ann', smith, [mine])]); eq([d.done, d.pay, d.tip, d.xp], [true, pay, tip, orderXp(smith, before.level)], 'orders: done, for what js/commission.js says'); eq([again.done, again.again], [true, true], 'orders: sent twice at once it is the same deal');
  const after = await char('Ann'); eq([after.gold - before.gold, after.xp - before.xp], [pay + tip, d.xp], 'orders: paid once'); eq((await bag('Ann')).map(x => x.id), had.map(x => x.id).filter(x => x !== mine), 'orders: and only the thing is gone'); eq([d.state.jobs, d.state.done, d.state.day.left], [[], [smith.key], 5], 'orders: and it counts for the day');
  await fails('PT409', /have filled/, rpc('Ann', 'commission_take', smith.key), 'and cannot be taken again'); eq((await rpc('Bob', 'commission_board')).done, [], "orders: Bob's own are untouched");
  if (after.level > before.level) ok(after.level === Number(await one('select aotd.level_for_xp($1)', [after.xp])), 'orders: a level gained is a level kept');

  // ---- the siege recipes: their lowest quality holds after this migration, and nobody orders one
  const floors = I.RECIPES.filter(r => r.floor); eq([...new Set((await db.query('select q_floor from aotd.recipes where q_floor > 0')).rows.map(r => r.q_floor))].sort(), [100, 101], 'orders: the siege recipes have their floors'); await setSkill('Bob', 'weaponsmith', 450);
  for (const r of [floors.find(r => r.profession === 'weaponsmith' && r.floor === 100), floors.find(r => r.profession === 'weaponsmith' && r.floor === 101)]) for (let k = 0; k < 4; k++) { for (const m of r.mats) await give('Bob', m.id, m.qty); const c = await rpc('Bob', 'craft_item', r.id, null); ok(c.quality >= r.floor, `orders: ${r.id} is never under ${r.floor}`, JSON.stringify(c)); }
  await db.query('delete from aotd.items where owner_id = $1', [P.Bob.id]); ok(PROFS.every(p => ordersAt(A, now, [p]).every(o => !I.RECIPE[o.recipe].floor)), 'orders: no agent asks for a siege piece');

  // ---- quality
  const fine = all.find(o => o.quality === 96 && o.kind === 'gear'); await setSkill('Bob', fine.prof, fine.skill); await rpc('Bob', 'commission_take', fine.key);
  await fails('PT409', /better work/, hand('Bob', fine, [await mk('Bob', fine)]), 'good is not good enough for a rare order'); const g0 = (await char('Bob')).gold, rare = await hand('Bob', fine, [await mk('Bob', fine, { quality: 101, rarity: 'masterwork' })]); ok(rare.pay > fine.pay && rare.pay <= fine.pay * COMMISSION.best, 'orders: better work pays more, up to double', JSON.stringify([rare, fine.pay])); eq((await char('Bob')).gold - g0, rare.pay + rare.tip, 'orders: to the coin');
  await db.query('update aotd.commissions set paid = 1 where character_id = $1', [P.Bob.id]);     // a dear one ends Bob's day, and which is open goes by the clock

  // ---- a dish has no mark: what you cooked is counted
  await setSkill('Ann', 'cooking', 0); await setSkill('Bob', 'cooking', 0); await rpc('Bob', 'commission_take', stew.key); await rpc('Ann', 'commission_take', stew.key); await give('Bob', stew.item, stew.qty);
  const bought = (await bag('Bob')).find(x => x.d === stew.item); await fails('PT409', /own cooking/, hand('Bob', stew, [[bought.id, stew.qty]]), 'a dish somebody else cooked is refused'); ok((await bag('Bob')).some(x => x.id === bought.id && x.qty === stew.qty), 'orders: and stays in the bag');
  await make('Ann', stew, stew.qty + 1); eq((await rpc('Ann', 'commission_board')).cooked, { [stew.item]: stew.qty + 1 }, 'orders: what Ann cooked is counted'); const pot = (await bag('Ann')).find(x => x.d === stew.item);
  await fails('PT409', /asked for/, hand('Ann', stew, [[pot.id, stew.qty + 1]]), 'one too many'); const a0 = await char('Ann'), dish = await hand('Ann', stew, [[pot.id, stew.qty]]); ok(dish.done && dish.pay === stew.pay, 'orders: a stew is a stew', JSON.stringify(dish)); eq([(await char('Ann')).gold - a0.gold, (await bag('Ann')).find(x => x.d === stew.item)?.qty, dish.state.cooked], [dish.pay + dish.tip, 1, { [stew.item]: 1 }], 'orders: paid, one left, one still counted');

  // ---- potions, from two stacks
  const brew = all.find(o => o.kind === 'consumable' && o.qty > 2 && o.skill <= 360); await setSkill('Bob', 'alchemist', brew.skill); await rpc('Bob', 'commission_take', brew.key); await make('Bob', brew, brew.qty / 2); const vials = (await bag('Bob')).filter(x => x.d === brew.item);
  await fails('PT409', /asked for/, hand('Bob', brew, [[vials[0].id, vials[0].qty]]), 'too few potions'); ok((await hand('Bob', brew, vials.map(v => [v.id, v.qty]))).done, 'orders: potions from several stacks'); ok(!(await bag('Bob')).some(x => x.d === brew.item), 'orders: all of them gone');

  // ---- time and limits
  await rpc('Ann', 'commission_take', other.key); const late = await mk('Ann', other); await db.query(`update aotd.commissions set due_at = now() - interval '1 second' where key = $1`, [other.key]); await fails('PT409', /run out/, hand('Ann', other, [late]), 'too late is too late'); eq((await rpc('Ann', 'commission_board')).jobs, [], 'orders: and off the list');
  s = await rpc('Ann', 'commission_take', other.key); eq(s.jobs.length, 1, 'orders: while it stands it can be taken again'); s = await rpc('Ann', 'commission_drop', other.key); eq(s.jobs, [], 'orders: and given back'); await fails('PT409', /run out/, hand('Ann', other, [late]), 'what was given back pays nothing');
  await setSkill('Ann', 'weaponsmith', 45); const five = [1, 2, 3].map(k => slot('weaponsmith', k)).concat([1, 2, 3].map(k => slot('cooking', k))); for (const o of five.slice(0, 5)) await rpc('Ann', 'commission_take', o.key); await fails('PT409', /five orders/, rpc('Ann', 'commission_take', five[5].key), 'five at a time');
  await db.query(`insert into aotd.commissions (character_id, key, status, ord, due_at, done_at, day, paid) select $1, 'x:y:' || g, 'done', '{}', now(), now(), (now() at time zone 'utc')::date, 1 from generate_series(1, 4) g`, [P.Ann.id]);
  eq((await rpc('Ann', 'commission_board')).day.left, 0, 'orders: six a day at this skill'); const kept = await char('Ann'); await fails('PT409', /come back tomorrow/, hand('Ann', other, [late]), 'the seventh is refused'); eq(await char('Ann'), kept, 'orders: and nothing moved');
  await db.query(`update aotd.commissions set day = day - 1 where key like 'x:y:%'`); const tomorrow = await hand('Ann', other, [late]); ok(tomorrow.done, 'orders: another day, another order', JSON.stringify(tomorrow));
  await db.query(`update aotd.commissions set paid = 100000 where character_id = $1 and key = $2`, [P.Ann.id, other.key]); const third = slot('weaponsmith', 2), t3 = await mk('Ann', third); await fails('PT409', /come back tomorrow/, hand('Ann', third, [t3]), 'a day\'s gold ends as well'); ok((await bag('Ann')).some(x => x.id === t3), 'orders: the thing stays');
  // a trade table and an order want the same thing: one of them gets it
  eq(await one(`select count(*)::int from (select 1 from aotd.items where container = 'bag' group by owner_id, slot having count(*) > 1) x`), 0, 'orders: every bag is in order');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0, bad = 0; const ok = (c, what, more = '') => { n++; if (!c) { bad++; console.log('FAIL', what, more); } };
  let PGlite = null; try { ({ PGlite } = await import(process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist/index.js')) : '@electric-sql/pglite')); } catch { }
  await checkCommission({ ok, eq: (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what, JSON.stringify(a)?.slice(0, 400) + ' <> ' + JSON.stringify(b)?.slice(0, 400)), PGlite });
  console.log(`crafting orders: ${n - bad} of ${n}${PGlite ? '' : ' (static only)'}`); process.exit(bad ? 1 : 0);
}
