#!/usr/bin/env node
// Trading face to face (20261227140000_aotd_trade.sql) played on PGlite: two players and a third, double clicks, retries,
// crossing accepts, cheating, and agents. Part of tools/backend-check.mjs; alone:
//   AOTD_PGLITE=<package folder> node tools/backend-swap.mjs
// (tools/backend-trade.mjs is the Trade Orders of the crafters.)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rng } from '../js/rng.js';
import { CLASSES } from '../js/classes.js';
import { agentTerms, agentAnswer, hash, AGENT } from '../js/agent-trade.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const SWAP_MIGRATION = '20261227140000_aotd_trade.sql', ROOM_MIGRATION = '20261230150000_aotd_trade_dungeon.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth; create schema realtime;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table public.told (n serial, topic text, payload jsonb);
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ insert into public.told (topic, payload) values (topic, payload) $$;`;

export async function checkSwap({ ok, eq, PGlite }) {
  const text = fs.readFileSync(path.join(dir, SWAP_MIGRATION), 'utf8'), code = text.replace(/--.*$/gm, '');
  ok(!/\bdrop\b|\btruncate\b|\bdelete from\b/i.test(code), 'swap: the migration drops and deletes nothing');
  const fns = code.split(/create or replace function /).slice(1), OPEN = ['trade_ask', 'trade_answer', 'trade_set', 'trade_ok', 'trade_cancel', 'trade_state', 'agent_trade', 'agent_deal'];
  for (const f of fns) ok(/security definer set search_path = ''/.test(f), `swap: ${f.slice(0, f.indexOf('('))} pins search_path`);
  if (!PGlite) return;
  const db = new PGlite(); await db.exec(STUB);
  for (const f of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(text); ok(true, 'swap: the migration runs again');
  const room = fs.readFileSync(path.join(dir, ROOM_MIGRATION), 'utf8'), roomFns = room.replace(/--.*$/gm, '').split(/create or replace function /).slice(1); await db.exec(room); ok(!/\bdrop\b|\btruncate\b|\bdelete from\b/i.test(room.replace(/--.*$/gm, '')), 'swap: trading in a dungeon runs again, and drops nothing');
  for (const f of roomFns) { ok(/security definer set search_path = ''/.test(f), `swap: ${f.slice(0, f.indexOf('('))} pins search_path`); if (!fns.some(g => g.startsWith(f.slice(0, f.indexOf('(') + 1)))) fns.push(f); } OPEN.push('trade_inside');
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  for (const f of fns) {
    const name = f.slice(5, f.indexOf('(')), sig = await one(`select oid::regprocedure::text from pg_proc where proname = $1 and pronamespace = 'aotd'::regnamespace`, [name]);
    eq([await one(`select has_function_privilege('anon', $1, 'execute')`, [sig]), await one(`select has_function_privilege('authenticated', $1, 'execute')`, [sig])], [false, OPEN.includes(name)], `swap: who may call ${name}`);
  }
  for (const t of ['trades', 'agent_deals', 'trade_rooms']) ok(!(await one(`select has_table_privilege('authenticated', $1, 'select, insert, update, delete')`, ['aotd.' + t])) && await one(`select relrowsecurity from pg_class where oid = $1::regclass`, ['aotd.' + t]), `swap: nobody reaches ${t} directly`);

  // ---- players
  const uid = i => `${i < 10 ? String(i).repeat(8) : String(i).padStart(8, '0')}-1111-4111-8111-111111111111`, P = {};
  const as = (who, q, p = []) => db.transaction(async tx => {      // one call, one transaction, as PostgREST does it
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid(P[who].i)]); await tx.exec('set local role authenticated');
    return Object.values((await tx.query(q, p)).rows[0] || {})[0];
  }).catch(e => ({ ERR: e.message, code: e.code }));
  const rpc = (who, fn, ...a) => as(who, `select aotd.${fn}(${['', ...a].map((_, i) => '$' + (i + 1)).join(',')})`, [P[who].id, ...a.map(x => (x && typeof x === 'object' ? JSON.stringify(x) : x))]);
  const fails = async (code, p, label) => { const r = await p; ok(r?.ERR && r.code === code, `swap: ${label}`, JSON.stringify(r)); };
  let i = 0;
  const join = async (name, rs, cls = 'mender', server = null) => {
    P[name] = { i: ++i }; await db.query('insert into auth.users values ($1)', [uid(i)]);
    const sid = (await as(name, 'select aotd.join_server($1, $2)', [rs, server])).server.id;
    P[name].id = (await as(name, `select aotd.create_character($1, $2, 'hearthfolk', $3)`, [sid, name, cls])).character.id; P[name].sid = sid;
    await db.query('delete from aotd.items where owner_id = $1', [P[name].id]); await here(name); await db.query('update aotd.characters set gold = 100 where id = $1', [P[name].id]);
  };
  const here = async (name, x = 0, z = 30, zone = 'town') => { await db.query('update aotd.presence set character_id = $1, heartbeat_at = now() where user_id = $2', [P[name].id, uid(P[name].i)]); await db.query('update aotd.characters set zone = $2, pos_x = $3, pos_z = $4 where id = $1', [P[name].id, zone, x, z]); };
  await join('Ann', 'pve'); await join('Bob', 'pve'); await join('Cy', 'pve');
  const free = who => one('select aotd.free_bag_slot($1)', [P[who].id]);
  const put = async (who, what, qty = 1, container = 'bag') => {
    const slot = container === 'bag' ? await free(who) : 0, id = P[who].id;
    if (what === 'mace') return Number(await one(`insert into aotd.items (owner_id, container, slot, kind, base, name, ilvl, rarity, stats, profile, looted_by) values ($1, $2, $3, 'gear', 'mace', 'Test Mace', 8, 'rare', '{"str":7}', 'bouncer', $1) returning id`, [id, container, slot]));
    await db.exec(`select set_config('aotd.mycology', 'on', false)`);
    const r = await one(`insert into aotd.items (owner_id, container, slot, kind, def_id, name, qty) select $1, $2, $3, kind, id, name, $5 from aotd.item_defs where id = $4 returning id`, [id, container, slot, what, qty]);
    await db.exec(`select set_config('aotd.mycology', '', false)`); return Number(r);
  };
  const bag = async who => (await db.query(`select coalesce(def_id, base) as d, qty from aotd.items where owner_id = $1 and container = 'bag' order by 1, 2`, [P[who].id])).rows.map(r => `${r.d}x${r.qty}`).join(' ');
  const gold = async who => Number(await one('select gold from aotd.characters where id = $1', [P[who].id]));
  const told = async who => { const n = await one(`select count(*)::int from public.told where topic = $1 and payload ->> 'k' = 'trade'`, ['aotd:char:' + P[who].id]); await db.exec('truncate public.told'); return n; };
  const world = () => one(`select jsonb_build_array((select sum(gold) from aotd.characters), (select jsonb_object_agg(d, n) from (select coalesce(def_id, name) d, sum(qty) n from aotd.items group by 1 order by 1) x))`);
  const sane = async label => eq(await one(`select count(*)::int from (select 1 from aotd.items where container = 'bag' and (slot is null or slot < 0) union all select 1 from aotd.items group by owner_id, container, slot having container = 'bag' and count(*) > 1) x`), 0, `swap: every bag is in order (${label})`);
  const quiet = () => db.query(`update aotd.trades set asked_at = asked_at - interval '10 minutes', ended_at = ended_at - interval '10 minutes' where status = 'off'`);      // nobody waits in a test
  const opened = async (a, b) => { await quiet(); const t = await rpc(a, 'trade_ask', P[b].id); if (t.ERR) throw Error(t.ERR); if (t.status === 'open') return t.id; const r = await rpc(b, 'trade_answer', t.id, true); if (r.ERR) throw Error(r.ERR); return r.id; };

  // ---- in a dungeon together (20261230150000): the server has them where they last stood outdoors, here far apart
  {
    const inside = (who, run) => rpc(who, 'trade_inside', run), group = async (...l) => { const g = await one('insert into aotd.groups (server_id, leader_id) values ($1, $2) returning id', [P[l[0]].sid, P[l[0]].id]); for (const n of l) await db.query('insert into aotd.group_members (group_id, character_id) values ($1, $2)', [g, P[n].id]); return g; };
    const why = async () => { await quiet(); const t = await rpc('Ann', 'trade_ask', P.Bob.id), r = t.ERR ? t : await rpc('Bob', 'trade_answer', t.id, true); if (r.ERR) { await db.query(`update aotd.trades set status = 'off', why = 'closed', ended_at = now() where status = 'asked'`); return r.ERR; } return r.status; };
    await here('Ann', 0, 30); await here('Bob', 250, -40, 'furrowfield'); const g = await group('Ann', 'Bob'); ok(/same place/.test(await why()), 'swap: far apart they cannot trade');
    await inside('Ann', 'abc-1'); ok(/same place/.test(await why()), 'swap: nor when only one of them is in a dungeon'); await inside('Bob', 'abc-2'); ok(/same place/.test(await why()), 'swap: nor in two different runs');
    await inside('Bob', 'abc-1'); eq(await why(), 'open', 'swap: in one run of their group they can'); const id = Number(await one(`select id from aotd.trades where status = 'open'`));
    const m = await put('Ann', 'mace'); await rpc('Ann', 'trade_set', id, [{ id: m, qty: 1 }], 5); let s = await rpc('Bob', 'trade_set', id, [], 20); await rpc('Ann', 'trade_ok', id, s.rev, true); s = await rpc('Bob', 'trade_ok', id, s.rev, true); eq([s.status, await gold('Ann'), await gold('Bob'), await bag('Bob')], ['done', 115, 85, 'macex1'], 'swap: and the swap goes through in there');
    eq(await why(), 'open', 'swap: another one'); const id2 = Number(await one(`select id from aotd.trades where status = 'open'`)); await inside('Bob', null); eq((await rpc('Ann', 'trade_state', id2)).trade.why, 'zone', 'swap: one walks out, and it is over');
    await inside('Bob', 'abc-1'); await db.query(`update aotd.trade_rooms set at = at - interval '50 seconds'`); ok(/same place/.test(await why()), 'swap: a word that is 50 seconds old says nothing'); await inside('Ann', 'abc-1'); await inside('Bob', 'abc-1');
    await db.query('delete from aotd.group_members where group_id = $1 and character_id = $2', [g, P.Bob.id]); ok(/same place/.test(await why()), 'swap: and strangers cannot say they share a run');
    await db.query('insert into aotd.group_members (group_id, character_id) values ($1, $2)', [g, P.Bob.id]); await here('Ann', 0, 30); await here('Bob', 1, 30); await inside('Bob', null); ok(/same place/.test(await why()), 'swap: one inside and one outside the door are not together');
    await fails('PT403', as('Bob', 'select aotd.trade_inside($1, $2)', [P.Ann.id, 'abc-1']), 'nobody says it in another name'); await fails('PT400', inside('Ann', 'x'.repeat(80)), 'nor anything at all'); await fails('PT400', inside('Ann', "a' b"), 'a run is a plain word');
    // on a PvP server it knows better than they do where they are
    await join('Rex', 'pvp'); await join('Sal', 'pvp', 'mender', P.Rex.sid); await group('Rex', 'Sal'); const stand = (who, x, exit) => db.query(`insert into aotd.field_motion (id, zone, x, z, room_exit, at_time, credit) values ($1, 'town', $2, 25.5, $3, clock_timestamp(), 3) on conflict (id) do update set zone = 'town', x = excluded.x, z = excluded.z, room_exit = excluded.room_exit`, [P[who].id, x, exit]);
    const door = '{"x":-20,"z":25.5}', meet = async () => { await quiet(); const t = await rpc('Rex', 'trade_ask', P.Sal.id), r = t.ERR ? t : await rpc('Sal', 'trade_answer', t.id, true); return r.ERR || r.status; }; await inside('Rex', 'pq-1'); await inside('Sal', 'pq-1');
    await stand('Rex', -20, door); await stand('Sal', 40, null); ok(/too far/.test(await meet()), 'swap: PvP: saying you are in there does not carry you across the town'); await db.query(`update aotd.trades set status = 'off', why = 'closed', ended_at = now() where status = 'asked'`); await stand('Sal', -20, door); eq(await meet(), 'open', 'swap: PvP: both in by the door, and they can');
    await db.query(`update aotd.trades set status = 'off', why = 'closed', ended_at = now() where status in ('open', 'asked')`); await db.exec(`update aotd.trade_rooms set run = null; delete from aotd.group_members; delete from aotd.groups; delete from aotd.items where base = 'mace'; delete from aotd.trades; truncate public.told`); await db.query('update aotd.characters set gold = 100'); await here('Ann'); await here('Bob');
  }

  // ---- asking
  await fails('PT404', rpc('Ann', 'trade_ask', P.Ann.id), 'trading with yourself is refused');
  await fails('PT403', as('Bob', 'select aotd.trade_ask($1, $2)', [P.Ann.id, P.Bob.id]), 'nobody asks in another name');
  let t = await rpc('Ann', 'trade_ask', P.Bob.id);
  ok(t.status === 'asked' && t.asked_by_me && t.with.name === 'Bob' && t.left > 50 && await told('Bob') === 1, 'swap: Bob is asked, and told at once', JSON.stringify(t));
  eq((await rpc('Ann', 'trade_ask', P.Bob.id)).id, t.id, 'swap: asking twice is asking once');
  eq((await rpc('Bob', 'trade_state')).asks.map(a => [a.id, a.with.name]), [[t.id, 'Ann']], 'swap: his client finds the question by itself');
  await fails('PT403', rpc('Ann', 'trade_answer', t.id, true), 'Ann cannot say yes for Bob'); await fails('PT404', rpc('Cy', 'trade_answer', t.id, true), 'nor can Cy');
  await fails('PT429', rpc('Ann', 'trade_ask', P.Cy.id), 'asking everybody at once is refused');
  eq((await rpc('Bob', 'trade_answer', t.id, false)).why, 'no', 'swap: he says no'); eq((await rpc('Ann', 'trade_state', t.id)).trade.why, 'no', 'swap: and she hears it');
  await db.query(`update aotd.trades set asked_at = asked_at - interval '5 seconds'`);
  await fails('PT429', rpc('Ann', 'trade_ask', P.Bob.id), 'asking again right after a no is refused'); await quiet();
  await rpc('Bob', 'set_contact', 'Ann', 'ignore'); await fails('PT403', rpc('Ann', 'trade_ask', P.Bob.id), 'somebody who ignores you is not asked'); await rpc('Bob', 'set_contact', 'Ann', null);
  t = await rpc('Ann', 'trade_ask', P.Bob.id); await db.query(`update aotd.trades set asked_at = asked_at - interval '61 seconds'`);
  await fails('PT404', rpc('Bob', 'trade_answer', t.id, true), 'a request runs out after a minute'); eq((await rpc('Ann', 'trade_state', t.id)).trade.why, 'late', 'swap: and says so'); await quiet();
  const both = await Promise.all([rpc('Ann', 'trade_ask', P.Bob.id), rpc('Bob', 'trade_ask', P.Ann.id)]);
  ok(both[0].id === both[1].id && both[1].status === 'open', 'swap: asking each other opens one trade', JSON.stringify(both.map(b => [b.id, b.status, b.ERR])));
  t = both[1]; await fails('PT409', rpc('Cy', 'trade_ask', P.Ann.id), 'somebody who is trading is busy'); await fails('PT409', rpc('Ann', 'trade_ask', P.Cy.id), 'and finishes that trade first');

  // ---- a trade
  const mace = await put('Ann', 'mace'), jelly = await put('Ann', 'slime_jelly', 9), wings = await put('Bob', 'bat_wings', 4), was = await world();
  let a = await rpc('Ann', 'trade_set', t.id, [{ id: mace, qty: 1 }, { id: jelly, qty: 4 }], 30);
  ok(a.rev === 1 && a.mine.items.length === 2 && a.mine.items[1].qty === 4 && a.mine.items[1].fair === 48 && a.mine.gold === 30, 'swap: her offer is on the table', JSON.stringify(a.mine));
  eq((await rpc('Ann', 'trade_set', t.id, [{ id: mace, qty: 1 }, { id: jelly, qty: 4 }], 30)).rev, 1, 'swap: sent again it changes nothing');
  let b = (await rpc('Bob', 'trade_state')).trade; ok(b.theirs.items[0].name === 'Test Mace' && b.theirs.items[0].stats.str === 7 && b.theirs.gold === 30 && !b.mine.items.length, 'swap: Bob sees all of it, with its stats');
  ok(!(await rpc('Ann', 'trade_ok', t.id, 1)).ERR && (await rpc('Bob', 'trade_state')).trade.theirs.ok, 'swap: Ann accepts');
  b = await rpc('Bob', 'trade_set', t.id, [{ id: wings, qty: 4 }], 5); ok(b.rev === 2 && !b.theirs.ok && !b.mine.ok, 'swap: any change takes both accepts back');
  await fails('PT409', rpc('Ann', 'trade_ok', t.id, 1), 'accepting the offer from before the change is refused');
  await rpc('Ann', 'trade_ok', t.id, 2); a = await rpc('Ann', 'trade_ok', t.id, 2, false); ok(!a.mine.ok && a.status === 'open', 'swap: an accept can be taken back');
  const clicks = await Promise.all([rpc('Ann', 'trade_ok', t.id, 2), rpc('Bob', 'trade_ok', t.id, 2), rpc('Ann', 'trade_ok', t.id, 2), rpc('Bob', 'trade_ok', t.id, 2), rpc('Bob', 'trade_ok', t.id, 2)]);
  ok(clicks.every(c => !c.ERR) && clicks.at(-1).status === 'done', 'swap: both accept, with double clicks: done', JSON.stringify(clicks.map(c => c.ERR || c.status)));
  eq([await bag('Ann'), await bag('Bob'), await gold('Ann'), await gold('Bob')], ['bat_wingsx4 slime_jellyx5', 'macex1 slime_jellyx4', 75, 125], 'swap: everything went over once'); eq(await world(), was, 'swap: nothing was made or lost'); await sane('after a trade');
  eq((await rpc('Bob', 'trade_ok', t.id, 2)).status, 'done', 'swap: a lost answer can be asked for again'); eq((await rpc('Ann', 'trade_state', t.id)).trade.mine.items.map(x => `${x.name} ${x.qty}`), ['Test Mace 1', 'Slime Jelly 4'], 'swap: and it says what went');
  eq((await rpc('Ann', 'trade_cancel', t.id)).status, 'done', 'swap: too late to cancel'); eq((await rpc('Ann', 'trade_state')).trade, null, 'swap: she is free again');
  eq(await one('select looted_by from aotd.items where id = $1', [mace]), P.Ann.id, 'swap: who looted it stays on the item'); eq(Number(await one('select id from aotd.items where owner_id = $1 and base = $2', [P.Bob.id, 'mace'])), mace, 'swap: and it is the very same item');

  // ---- cheating
  t = { id: await opened('Ann', 'Bob') }; const bank = await put('Ann', 'honeycomb', 2, 'bank'), theirs = await put('Bob', 'truffles', 3), mine = await put('Ann', 'truffles', 3);
  await fails('PT404', rpc('Ann', 'trade_set', t.id, [{ id: theirs, qty: 1 }], 0), 'offering an item of theirs'); await fails('PT404', rpc('Ann', 'trade_set', t.id, [{ id: bank, qty: 1 }], 0), 'or one in the bank');
  await fails('PT409', rpc('Ann', 'trade_set', t.id, [{ id: mine, qty: 4 }], 0), 'or more than there is'); await fails('PT409', rpc('Ann', 'trade_set', t.id, [{ id: mine, qty: 0 }], 0), 'or none of it');
  for (const [bad, why] of [[[{ id: mine, qty: -1 }], 'a negative number'], [[{ id: mine, qty: 1.5 }], 'half a thing'], [[{ id: mine, qty: 1 }, { id: mine, qty: 1 }], 'the same item twice'], [[{ id: mine }], 'no number'], [['x'], 'nonsense'], [{}, 'no list'], [Array.from({ length: 13 }, (_, k) => ({ id: k + 1, qty: 1 })), 'thirteen things']]) await fails('PT400', rpc('Ann', 'trade_set', t.id, bad, 0), why);
  await fails('PT402', rpc('Ann', 'trade_set', t.id, [], 76), 'gold she has not got'); await fails('PT400', rpc('Ann', 'trade_set', t.id, [], -5), 'negative gold'); await fails('PT400', rpc('Ann', 'trade_ok', t.id, 0), 'accepting an empty table');
  for (const f of [['trade_set', t.id, [], 0], ['trade_ok', t.id, 0], ['trade_cancel', t.id]]) await fails('PT404', rpc('Cy', ...f), `a stranger's ${f[0]}`);
  await fails('PT403', as('Bob', 'select aotd.trade_ok($1, $2, 0)', [P.Ann.id, t.id]), 'accepting in her name');
  for (const f of ['trade_swap(null)', 'trade_off(1, null)']) ok((await as('Ann', `select aotd.${f}`)).code === '42501', `swap: ${f} is not for players`);

  // ---- what changes behind the table's back
  const accept = async (rev) => { await rpc('Ann', 'trade_ok', t.id, rev); return rpc('Bob', 'trade_ok', t.id, rev); };
  let was2 = await world(), r = await rpc('Ann', 'trade_set', t.id, [{ id: mine, qty: 3 }], 50); await rpc('Ann', 'sell_to_vendor', mine); r = await accept(r.rev);
  ok(r.status === 'open' && /Ann no longer has Boar Truffles/.test(r.note) && !r.mine.ok && !r.theirs.ok && await gold('Bob') === 125, 'swap: sold in the meantime: nothing moves, and both are told', JSON.stringify([r.note, r.status]));
  await rpc('Ann', 'buy_back', mine); eq(await world(), was2, 'swap: and nothing was lost');
  r = await rpc('Ann', 'trade_set', t.id, [], 60); await db.query('update aotd.characters set gold = 10 where id = $1', [P.Ann.id]); r = await accept(r.rev); ok(/Ann no longer has that much gold/.test(r.note) && await gold('Bob') === 125, 'swap: the gold was spent in the meantime'); await db.query('update aotd.characters set gold = 75 where id = $1', [P.Ann.id]);
  const odd = await put('Ann', 'unidentified_mushroom'); r = await rpc('Ann', 'trade_set', t.id, [{ id: odd, qty: 1 }], 0); await db.query(`update aotd.items set name = 'Something else' where id = $1`, [odd]); r = await accept(r.rev); ok(/no longer has/.test(r.note), 'swap: an item that turned into something else is not what was accepted');
  // a bag with no room, and one that has just enough because of what leaves it
  while ((await free('Bob')) != null) await put('Bob', 'mace');
  r = await rpc('Ann', 'trade_set', t.id, [{ id: mine, qty: 1 }], 0); r = await accept(r.rev); ok(/Bob has no room/.test(r.note), 'swap: a full bag: ' + r.note);
  r = await rpc('Bob', 'trade_set', t.id, [{ id: theirs, qty: 3 }], 0); r = await accept(r.rev); eq([r.status, r.note], ['done', null], 'swap: into the slot of what goes the other way'); await sane('a full bag');
  const shrooms = await put('Ann', 'myco_cellar_button', 8); await db.query(`delete from aotd.items where owner_id = $1 and base = 'mace'`, [P.Bob.id]);
  t = { id: await opened('Bob', 'Ann') }; r = await rpc('Ann', 'trade_set', t.id, [{ id: shrooms, qty: 3 }], 0); r = await accept(r.rev); ok(r.status === 'done' && (await bag('Bob')).includes('myco_cellar_buttonx3'), 'swap: part of a stack of mushrooms', JSON.stringify(r));
  await fails('PT403', as('Ann', `select aotd.give_item($1, 1, $2)`, [P.Bob.id, P.Ann.id]), 'the old way still checks who you are');

  // ---- what ends a trade
  const ends = async (why, f, undo = () => {}) => { t = { id: await opened('Ann', 'Bob') }; const x = await rpc('Ann', 'trade_set', t.id, [], 10); await rpc('Ann', 'trade_ok', t.id, x.rev); const g = await gold('Bob'); await f(); const y = await rpc('Bob', 'trade_ok', t.id, x.rev); eq([y.status, y.why, await gold('Bob')], ['off', why, g], `swap: ${why} calls it off and nothing moves`); await undo(); };
  await ends('far', () => here('Ann', 0, 80), () => here('Ann')); await ends('zone', () => here('Ann', 0, 30, 'furrowfield'), () => here('Ann'));
  await ends('away', () => db.query(`update aotd.presence set heartbeat_at = now() - interval '3 minutes' where character_id = $1`, [P.Ann.id]), () => here('Ann'));
  await ends('away', () => db.query(`update aotd.trades set a_seen = a_seen - interval '50 seconds' where id = $1`, [t.id]));
  await ends('died', () => rpc('Ann', 'report_death', 'town', 0, 30), async () => { await db.query('update aotd.characters set last_death_at = null where id = $1', [P.Ann.id]); });
  await ends('away', () => as('Ann', 'select aotd.leave_server()'), async () => { await as('Ann', 'select aotd.join_server($1, $2)', ['pve', P.Ann.sid]); await here('Ann'); });
  t = { id: await opened('Ann', 'Bob') }; eq((await rpc('Bob', 'trade_cancel', t.id, 'fight')).why, 'fight', 'swap: a client calls it off, with a reason'); eq((await rpc('Ann', 'trade_ok', t.id, 0)).why, 'fight', 'swap: which the other side reads');
  await db.query(`delete from aotd.characters where id = $1`, [P.Cy.id]); ok(true, 'swap: a character with trades can be deleted');
  // two trades of one player at once
  await join('Dee', 'pve'); await quiet(); const q1 = await rpc('Ann', 'trade_ask', P.Bob.id), q2 = await rpc('Dee', 'trade_ask', P.Bob.id);
  const two = await Promise.all([rpc('Bob', 'trade_answer', q1.id, true), rpc('Bob', 'trade_answer', q2.id, true)]); eq(two.map(x => x.status || x.code), ['open', 'PT409'], 'swap: he says yes to two: only the first opens'); await rpc('Bob', 'trade_cancel', q1.id);

  // ---- a fight on a PvP server
  await join('Eve', 'pvp'); await join('Fay', 'pvp'); t = { id: await opened('Eve', 'Fay') }; r = await rpc('Eve', 'trade_set', t.id, [], 10); await rpc('Eve', 'trade_ok', t.id, r.rev);
  await db.query(`insert into aotd.field_players (id, zone, entered_at, seen_at, hp, combat_at) select id, zone, now(), now(), 100, clock_timestamp() from aotd.characters where id = $1`, [P.Fay.id]);
  eq((await rpc('Fay', 'trade_ok', t.id, r.rev)).why, 'fight', 'swap: a fight calls it off'); await quiet(); await fails('PT409', rpc('Fay', 'trade_ask', P.Eve.id), 'and nobody asks from the middle of one'); await fails('PT404', rpc('Eve', 'trade_ask', P.Ann.id), 'nor across servers');

  // ---- three hundred random moves: whatever is clicked in whatever order, the world holds what it held
  { const R = rng(7), who = ['Ann', 'Bob', 'Dee'], pick = l => l[Math.floor(R() * l.length)]; for (const w of who) { await db.query('delete from aotd.items where owner_id = $1', [P[w].id]); await here(w); await db.query('update aotd.characters set gold = 200 where id = $1', [P[w].id]); for (const g of ['slime_jelly', 'honeycomb', 'truffles']) await put(w, g, 6); await put(w, 'mace'); }
    const start = await world(), n = { done: 0 }; let odd = 0; await db.exec(`update aotd.trades set status = 'off' where status = 'open'`);
    const some = async w => (await db.query(`select id::int as id, qty from aotd.items where owner_id = $1 and container = 'bag'`, [P[w].id])).rows.filter(() => R() < 0.3).map(x => ({ id: x.id, qty: 1 + Math.floor(R() * x.qty) }));
    for (let k = 0; k < 40; k++) {
      const w = pick(who), o = pick(who.filter(x => x !== w)), tid = await opened(w, o);
      for (let round = 0; round < 3; round++) {
        const rev = (await rpc(w, 'trade_state', tid)).trade.rev, moves = [], items = { [w]: await some(w), [o]: await some(o) };
        for (let m = 0; m < 3; m++) { const x = pick([w, o]); moves.push(R() < (round === 2 ? 0.1 : 0.6) ? rpc(x, 'trade_set', tid, items[x], Math.floor(R() * 60)) : rpc(x, 'trade_ok', tid, rev)); }
        if (round === 2) moves.push(rpc(w, 'trade_ok', tid, rev), rpc(o, 'trade_ok', tid, rev));
        if (R() < 0.05) moves.push(rpc(o, 'trade_cancel', tid));
        for (const x of await Promise.all(moves)) if (x.ERR && !/^PT4/.test(x.code)) { odd++; console.log(x); }
      }
      await rpc(w, 'trade_cancel', tid);
    }
    n.done = await one(`select count(*)::int from aotd.trades where status = 'done'`); eq(await world(), start, `swap: forty trades with everybody clicking at random, ${n.done} trades done, nothing made or lost`); eq(odd, 0, 'swap: and no refusal but the ones written for it'); await sane('random moves'); ok(n.done > 12, 'swap: many of them went through: ' + n.done); }

  // ---- agents: the rules in SQL are the rules in js/agent-trade.js
  const day = new Date().toISOString().slice(0, 10); for (const s of ['', 'a', '101|17|2026-12-27|goods', 'x'.repeat(200)]) eq(Number(await one('select aotd.agent_hash($1)', [s])), hash(s), 'agents: the same dice for ' + s.slice(0, 24));
  const srv = Number(await one(`select id from aotd.servers where agents and ruleset = 'pve'`)); await join('Gil', 'pve', 'bouncer', srv); await join('Hal', 'pve', 'hexer', srv); let same = 0;
  for (const cls of Object.keys(CLASSES)) for (const level of [1, 3, 5, 6, 12, 18, 23, 25]) for (const n of [0, 31, 90]) {
    await db.query('update aotd.characters set class = $2, level = $3 where id = $1', [P.Gil.id, cls, level]); const sql = await one('select aotd.agent_terms(c, $2) from aotd.characters c where id = $1', [P.Gil.id, n]), js = agentTerms(srv, n, day, { level, cls });
    const flat = x => JSON.stringify([x.after, x.purse, x.gold_left, x.deals_left, x.stock.map(s => [s.key, s.price, s.sold, s.item.fair, s.item.qty, s.item.kind === 'gear' ? s.item.name : s.item.def, Object.entries(s.item.stats).sort()])]); if (flat(sql) === flat(js)) same++; else if (same >= 0) { ok(false, `agents: ${cls} ${level}, agent ${n}`, flat(sql) + ' != ' + flat(js)); break; }
  }
  eq(same, Object.keys(CLASSES).length * 24, 'agents: stock, prices, purse and limits agree with js/agent-trade.js for every class');
  await db.query(`update aotd.characters set class = 'bouncer', level = 10, gold = 1000 where id = $1`, [P.Gil.id]); await db.query('delete from aotd.items where owner_id = $1', [P.Gil.id]);
  const deal = (who, n, { items = [], gold: g = 0, want = [], key = null, pay = null }) => rpc(who, 'agent_deal', n, items, g, want, key, pay), T = n => rpc('Gil', 'agent_trade', n);
  await fails('PT404', rpc('Ann', 'agent_trade', 3), 'there are no agents on a server without them'); await fails('PT404', T(127), 'nor one whose seat a player has'); await fails('PT404', T(-1), 'nor a made-up one');
  const t3 = await T(3), [g3] = t3.stock; ok(t3.stock.length === 3 && t3.deals_left === 10 && t3.gold_left === 300, 'agents: three things, ten deals, 300g at level 10', JSON.stringify(t3));
  const need = { want: [g3.key], gold: g3.price }; eq((await deal('Gil', 3, { want: [g3.key], gold: 1 })).code, 'short', 'agents: too little is refused'); eq((await deal('Gil', 3, { want: [g3.key], gold: g3.price + 9 })).n, g3.price, 'agents: too much is handed back, with the price');
  eq((await deal('Gil', 3, { gold: 5 })).code, 'gift', 'agents: they take no presents'); eq((await deal('Gil', 3, { want: ['goods:golden_coupon:9'], gold: 5 })).code, 'sold', 'agents: and sell nothing they have not got'); eq((await deal('Gil', 3, {})).code, 'empty', 'agents: an empty table');
  eq((await deal('Gil', 3, need)).ok, true, 'agents: the asking price is fine'); eq(await gold('Gil'), 1000, 'agents: a question moves nothing');
  eq((await deal('Gil', 3, { ...need, key: 'deal-0001', pay: 99 })).code, 'changed', 'agents: a client that says it was promised gold gets none');
  const twice = await Promise.all([1, 2, 3].map(() => deal('Gil', 3, { ...need, key: 'deal-0001', pay: 0 }))); ok(twice.every(x => x.done) && twice.filter(x => x.again).length === 2, 'agents: one deal, clicked three times'); eq([await gold('Gil'), await bag('Gil')], [1000 - g3.price, `${g3.item.def}x${g3.item.qty}`], 'agents: is paid and handed over once');
  eq((await deal('Gil', 3, { ...need, key: 'deal-0002', pay: 0 })).code, 'sold', 'agents: each thing once a day'); await db.query('update aotd.characters set gold = 1000 where id = $1', [P.Hal.id]); await db.query('update aotd.characters set level = 10 where id = $1', [P.Hal.id]); ok((await deal('Hal', 3, need)).ok, 'agents: to each character');
  // selling to them, never at a profit
  const m1 = await put('Gil', 'mace'), fair = Number(await one('select value from aotd.items where id = $1', [m1])), says = await deal('Gil', 3, { items: [{ id: m1, qty: 1 }] }), rate = t3.after === 'gear' ? 45 : 30, worth = Math.floor(fair * rate / 100);
  eq([says.code, says.n], worth > t3.purse ? ['purse', t3.purse] : ['yes', worth], `agents: a mace worth ${fair}g`); const crate = await put('Gil', 'trade_tailor_7'), unk = await put('Gil', 'unidentified_mushroom'); for (const id of [crate, unk]) eq((await deal('Gil', 3, { items: [{ id, qty: 1 }] })).code, 'junk', 'agents: no crates, no mystery mushrooms');
  await fails('PT404', deal('Gil', 3, { items: [{ id: wings, qty: 1 }] }), "selling an agent somebody else's things"); await fails('PT409', deal('Gil', 3, { items: [{ id: m1, qty: 2 }] }), 'or more than there is');
  // through every purse until the day's limit, with everything they would buy: bounded, and JS says the same of each deal
  let paid = 0, deals = 1; const codes = new Set(); await db.query('delete from aotd.items where owner_id = $1', [P.Gil.id]);
  for (let n = 4; n < 40; n++) {
    const terms = await T(n), id = await put('Gil', 'truffles', 10), one1 = Math.max(1, Math.min(10, Math.floor(terms.purse * 100 / (30 * (terms.after === 'goods' ? 45 : 30))))), offer = { items: [{ id, qty: one1 }] }, a1 = await deal('Gil', n, offer), a2 = agentAnswer(terms, { items: [{ kind: 'goods', def: 'truffles', name: 'Truffles', fair: 30 * one1 }], purse: 1e6 });
    eq([a1.ok, a1.code, a1.n, a1.pay], [a2.ok, a2.code, a2.n, a2.pay], `agents: ${n} answers as js/agent-trade.js does`); codes.add(a1.code);
    if (a1.ok) { const d = await deal('Gil', n, { ...offer, key: `sale-${n}-0000`, pay: a1.pay }); paid += d.pay; deals++; } await db.query('delete from aotd.items where owner_id = $1', [P.Gil.id]);
  }
  ok(paid <= AGENT.gold(10) && deals <= AGENT.deals && (codes.has('day') || codes.has('deals')), `agents: after ${deals} deals and ${paid}g the day is over`, [...codes].join());
  ok((await deal('Gil', 50, { want: ['x'] })).code === 'sold', 'agents: and then only talk'); eq((await rpc('Gil', 'agent_deal', 200, [], 0, [], null, null)).code, 'PT404', 'agents: a number there is no agent for');
  await sane('agents'); await db.close?.();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let pass = 0, failed = 0;
  const ok = (c, name, info = '') => { if (c) pass++; else { failed++; console.log('FAIL', name, info); } }, eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
  const at = process.env.AOTD_PGLITE, PGlite = at && (await import(pathToFileURL(path.join(at, 'dist', 'index.js')).href)).PGlite;
  await checkSwap({ ok, eq, PGlite }); console.log(`${pass} passed, ${failed} failed${PGlite ? '' : ' (static only)'}`); process.exit(failed ? 1 : 0);
}
