// Corpse runs on the server, run by tools/backend-check.mjs (section 10). Static checks on
// 20261221170000_aotd_corpse_run.sql against js/corpse.js and js/net.js, the same play against net.js's offline
// world, then (with PGlite) every migration in order and the corpse run played as players on both rulesets:
// report_death drops the unprotected bag into a body, PvE bodies are their owner's alone, PvP bodies anyone's,
// the 10 s limit, the PvP spot rule, the Lost and Found (with a full bank), sweep, and a cart spill still open to all.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as N from '../js/net.js';
import { CORPSE } from '../js/corpse.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const CORPSE_MIGRATION = '20261221170000_aotd_corpse_run.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();
const fnsOf = code => [...code.matchAll(/create (?:or replace )?function (aotd\.\w+)\(([^)]*)\)[\s\S]*?\$\$([\s\S]*?)\$\$;/g)]
  .map(m => ({ name: m[1], head: m[0].slice(0, m[0].indexOf('$$')), body: m[3] }));

export async function checkCorpseRun({ ok, eq, PGlite }) {
  // ---- static ----------------------------------------------------------------------------------------
  const text = fs.readFileSync(path.join(dir, CORPSE_MIGRATION), 'utf8');
  const code = text.replace(/--[^\n]*/g, '');
  const fns = fnsOf(code);
  eq(fns.map(f => f.name).sort(), ['aotd.consume_defeat_confirmation', 'aotd.corpse_json', 'aotd.corpses_to_bank', 'aotd.loot_corpse', 'aotd.my_bodies',
    'aotd.owner_only', 'aotd.report_death', 'aotd.spill_cart', 'aotd.sweep'], 'corpse runs: nine functions');
  ok(!/create function /.test(code) && !/create table /.test(code), 'corpse runs: create or replace only (safe to run again)');
  for (const f of fns) ok(/set search_path = ''/.test(f.head) && /security definer/.test(f.head), `${f.name} pins search_path, security definer`);
  for (const f of ['aotd.report_death', 'aotd.my_bodies', 'aotd.loot_corpse', 'aotd.spill_cart']) ok(/aotd\.mine\(p_character/.test(fns.find(x => x.name === f).body), `${f} checks the caller`);
  ok(!/load_character|move_item/.test(text), 'nothing here touches load_character or move_item (the cart check holds them)');
  ok(!/to anon/.test(code) && /grant execute on function aotd\.report_death\(uuid, text, float8, float8\), aotd\.my_bodies\(uuid\) to authenticated;/.test(code), 'players call report_death and my_bodies; nothing for anon');
  ok(!/corpses_to_bank\(uuid\)[^;]*to authenticated/.test(code) && !/owner_only\(aotd\.corpses\)[^;]*to authenticated/.test(code), 'the bank sweep and owner_only stay internal');
  // the numbers are js/corpse.js's
  const rd = fns.find(f => f.name === 'aotd.report_death').body;
  eq(Number(rd.match(/last_death_at > now\(\) - interval '(\d+) seconds'/)?.[1]), CORPSE.reportSecs, 'report_death: one a character every CORPSE.reportSecs');
  eq(Number(rd.match(/\) <= (\d+) then/)?.[1]), CORPSE.pvpDriftM, 'report_death: PvP believes a spot within CORPSE.pvpDriftM of its own');
  eq(Number(rd.match(/now\(\) \+ interval '(\d+) minutes', 'death'/)?.[1]) * 60, CORPSE.pveSecs, 'a body waits CORPSE.pveSecs');
  eq(Number(code.match(/alter column expires_at set default now\(\) \+ interval '(\d+) minutes'/)?.[1]) * 60, CORPSE.pvpSecs, 'PvP kills and spills last CORPSE.pvpSecs');
  eq([N.RULES.killerOnlySecs, N.RULES.corpseSecs, N.RULES.deathCorpseSecs, N.RULES.deathReportSecs, N.RULES.deathDriftM],
    [0, CORPSE.pvpSecs, CORPSE.pveSecs, CORPSE.reportSecs, CORPSE.pvpDriftM], 'js/net.js RULES are js/corpse.js\'s');
  // the drop rule is settle_duel_kill's, word for word
  const duel = fs.readFileSync(path.join(dir, '20261220225312_aotd_live_duels.sql'), 'utf8');
  const dropOf = (s, who) => s.match(new RegExp(`where owner_id = ${who}\\.id and container = 'bag' and not \\(slot = any \\(${who}\\.protected_slots\\)\\)\\s+and not \\(slot is not distinct from ${who}\\.goods_slot[^;]*;`))?.[0].replace(new RegExp(who.replace('.', '\\.') + '\\.', 'g'), 'X.');
  ok(dropOf(rd, 'v_c') && dropOf(rd, 'v_c') === dropOf(duel, 'v_v'), 'report_death drops what a PvP kill drops (protected slots and the goods slot stay)');
  // loot_corpse is the first migration's plus the owner check
  const first = fs.readFileSync(path.join(dir, '20261218120000_aotd_mmo.sql'), 'utf8').match(/create function aotd\.loot_corpse[\s\S]*?\$\$;/)[0];
  const lc = text.match(/create or replace function aotd\.loot_corpse[\s\S]*?\$\$;/)[0];
  eq(lc.replace('create or replace', 'create').replace(/\n  if aotd\.owner_only\(v_corpse\)[\s\S]*?end if;/, ''), first, 'loot_corpse is the old one plus the owner-only check');
  const later = allFiles().filter(f => f > CORPSE_MIGRATION && /function aotd\.(loot_corpse|sweep|spill_cart|consume_defeat_confirmation)\b/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  eq(later, [], 'no later migration redefines loot_corpse, sweep, spill_cart or the corpse trigger without the corpse run');
  const off = N.offlineNet({ getItem: () => null, setItem() {} });
  ok(typeof off.reportDeath === 'function' && typeof off.myBodies === 'function', 'js/net.js offers reportDeath and myBodies');
  await offlinePlay({ ok, eq });
  if (!PGlite) return;

  // ---- real Postgres --------------------------------------------------------------------------------------
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(text);     // safe to run again
  await db.exec(fs.readFileSync(path.join(dir, '20261225200000_aotd_body_look.sql'), 'utf8'));     // so is this one, and its corpse_json is the later
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const U = ['a1111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222', 'c3333333-3333-3333-3333-333333333333', 'd4444444-4444-4444-4444-444444444444'];
  for (const u of U) await db.query('insert into auth.users values ($1)', [u]);
  const as = async (u, q, p = []) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
    try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; }
  };
  const def = await one(`select id from aotd.item_defs where kind = 'goods' and source not in ('forage', 'mycology') order by id limit 1`);
  const put = async (owner, container, slot, qty = 1) => one(`insert into aotd.items (kind, def_id, name, rarity, qty, owner_id, container, slot) values ('goods', $1, 'Test Goods', 'common', $2, $3, $4, $5) returning id`, [def, qty, owner, container, slot]);
  const where = async id => (await db.query('select container, slot, owner_id, corpse_id from aotd.items where id = $1', [id])).rows[0];
  const lastDeath = id => db.query(`update aotd.characters set last_death_at = now() - interval '1 minute' where id = $1`, [id]);

  // ---- PvE: only you, 30 minutes, then the Lost and Found
  const pve = (await as(U[0], `select aotd.join_server('pve')`)).server.id;
  await as(U[1], `select aotd.join_server('pve')`);
  const A = (await as(U[0], `select aotd.create_character($1, 'Runner', 'hearthfolk', 'bouncer')`, [pve])).character.id;
  const B = (await as(U[1], `select aotd.create_character($1, 'Vulture', 'mosskin', 'bouncer')`, [pve])).character.id;
  await as(U[0], `select aotd.heartbeat($1, 12, 0, 34, 'furrowfield')`, [A]);
  await as(U[1], `select aotd.heartbeat($1, 13, 0, 34, 'furrowfield')`, [B]);
  await db.query(`delete from aotd.items where owner_id = any ($1) and container = 'bag'`, [[A, B]]);
  const keep = await put(A, 'bag', 0, 2), d1 = await put(A, 'bag', 10, 3), d2 = await put(A, 'bag', 11, 4);
  const body = await as(U[0], `select aotd.report_death($1, 'furrowfield', 200, -150)`, [A]);
  eq([body.kind, body.owner_only, body.killer_id, body.items?.map(i => i.id)], ['death', true, null, [d1, d2]], 'pg: a PvE death: a body with the unprotected stacks, nobody\'s kill');
  eq([body.zone, body.pos?.[0], body.pos?.[2]], ['furrowfield', 200, -150], 'pg: where the client says it fell (PvE)');
  const worn = (await db.query('select e.gear_slot, i.base, i.rarity from aotd.equipment e join aotd.items i on i.id = e.item_id where e.character_id = $1', [A])).rows;
  eq([body.look?.class, body.look?.race, body.look?.bag, Object.keys(body.look?.gear || {}).sort()], ['bouncer', 'hearthfolk', false, worn.map(w => w.gear_slot).sort()], 'pg: the body carries the class, the race and what was worn');
  ok(worn.length > 1 && worn.every(w => body.look.gear[w.gear_slot].base === w.base && body.look.gear[w.gear_slot].rarity === w.rarity), 'pg: piece by piece');
  await db.query('delete from aotd.equipment where character_id = $1', [A]);
  eq(Object.keys((await as(U[0], 'select aotd.my_bodies($1)', [A])).bodies[0].look.gear).sort(), worn.map(w => w.gear_slot).sort(), 'pg: undressing afterwards does not undress the body');
  eq((await where(keep)).container, 'bag', 'pg: the protected slot stays in the bag');
  eq((await as(U[0], `select aotd.report_death($1, 'furrowfield', 1, 1)`, [A])).code, 'PT429', 'pg: one death report per 10 s');
  eq((await as(U[1], 'select aotd.loot_corpse($1, $2, null)', [B, body.id])).ERR, 'only its owner can recover this body', 'pg: PvE: nobody else may loot it');
  eq((await as(U[1], 'select aotd.loot_corpse($1, $2, null)', [A, body.id])).code, 'PT403', 'pg: nor through someone else\'s character');
  const mb = await as(U[0], 'select aotd.my_bodies($1)', [A]);
  eq([mb.bodies.map(c => c.id), mb.others, mb.lost_found], [[body.id], [], []], 'pg: my_bodies lists your body (PvE shows no others)');
  const got = await as(U[0], 'select aotd.loot_corpse($1, $2, $3)', [A, body.id, [d1]]);
  eq([got.taken.map(i => i.id), got.left, (await where(d1)).container], [[d1], 1, 'bag'], 'pg: the owner recovers it');
  // nothing to drop: no body, but a death
  await lastDeath(A);
  await db.query(`update aotd.items set slot = 1 where id = $1`, [d1]);
  const deaths = await one('select deaths from aotd.characters where id = $1', [A]);
  eq(await as(U[0], `select aotd.report_death($1, 'furrowfield', 5, 5)`, [A]), { corpse: null }, 'pg: a bag with only protected stacks leaves no body');
  eq(await one('select deaths from aotd.characters where id = $1', [A]), deaths + 1, 'pg: but the death counts');
  // a spot out of bounds or a made-up zone: the last known one
  await lastDeath(A);
  const d3 = await put(A, 'bag', 12);
  const odd = await as(U[0], `select aotd.report_death($1, 'atlantis', 99999, 1)`, [A]);
  eq([odd.zone, odd.pos[0], odd.pos[2]], ['furrowfield', 12, 34], 'pg: a bad spot falls back to the server\'s');
  // dying again: a second body; the first keeps its items
  eq((await as(U[0], 'select aotd.my_bodies($1)', [A])).bodies.map(c => c.items.length), [1, 1], 'pg: two deaths, two bodies, each with its own');
  // half an hour later: the Lost and Found (and a full bank keeps the rest in the body)
  await db.query(`update aotd.corpses set expires_at = now() - interval '1 second' where victim_id = $1`, [A]);
  eq((await as(U[0], 'select aotd.loot_corpse($1, $2, null)', [A, body.id])).code, 'PT404', 'pg: an expired body cannot be looted');
  for (let s = 1; s < 80; s++) await put(A, 'bank', s);
  const lf = await as(U[0], 'select aotd.my_bodies($1)', [A]);
  eq([lf.bodies.length, lf.lost_found.length], [0, 52], 'pg: my_bodies files expired PvE bodies to the bank first (the Lost and Found: slots 28-79; 0-27 are the studio chest)');
  eq((await where(d2)).container, 'bank', 'pg: into the Lost and Found');
  eq([(await where(d3)).container, await one('select count(*)::int from aotd.corpses where victim_id = $1', [A])], ['corpse', 1], 'pg: a full bank: the rest waits in its body');
  eq((await one('select aotd.sweep()')).corpses, 0, 'pg: sweep keeps a PvE body with items it could not bank');
  await db.query(`delete from aotd.items where owner_id = $1 and container = 'bank' and slot > 5`, [A]);
  eq((await one('select aotd.sweep()')).banked, 1, 'pg: sweep banks it once there is room');
  eq([(await where(d3)).container, await one('select count(*)::int from aotd.corpses where victim_id = $1', [A])], ['bank', 0], 'pg: and the empty body goes');
  const free = await one(`select g from generate_series(0, aotd.bag_slots($1) - 1) g where not exists (select 1 from aotd.items where owner_id = $1 and container = 'bag' and slot = g) order by g limit 1`, [A]);
  const bslot = (await where(d3)).slot;
  eq((await as(U[0], `select aotd.move_item($1, 'bank', $2, 'bag', $3)`, [A, bslot, free])).moved, d3, 'pg: the Counting House hands it back (move_item bank to bag)');
  // a Cart Golem spill is still open to everyone on PvE
  await db.query(`update aotd.characters set class = 'wrangler' where id = $1`, [A]);
  const ci = await put(A, 'bag', 15);
  await as(U[0], `select aotd.move_item($1, 'bag', 15, 'cart', 0)`, [A]);
  await db.query(`update aotd.characters set last_death_at = now() where id = $1`, [A]);
  const sp = await as(U[0], 'select aotd.spill_cart($1)', [A]);
  eq([sp.kind, sp.owner_only], ['cart', false], 'pg: a cart spill is kind cart, not owner-only (and a fresh death does not block it)');
  eq((await as(U[1], 'select aotd.loot_corpse($1, $2, null)', [B, sp.id])).taken?.map(i => i.id), [ci], 'pg: anyone may loot a spilled cart');

  // ---- PvP: anyone, at once; the spot within 80 m of the server's; gone after 30 minutes
  const pvp = (await as(U[2], `select aotd.join_server('pvp')`)).server.id;
  await as(U[3], `select aotd.join_server('pvp')`);
  const P = (await as(U[2], `select aotd.create_character($1, 'Racer', 'tuskling', 'bouncer')`, [pvp])).character.id;
  const Q = (await as(U[3], `select aotd.create_character($1, 'Rival', 'mosskin', 'bouncer')`, [pvp])).character.id;
  await as(U[2], `select aotd.heartbeat($1, 0, 0, 0, null)`, [P]);
  await as(U[3], `select aotd.heartbeat($1, 0, 0, 0, null)`, [Q]);
  await db.query(`update aotd.characters set zone = 'thornback_mesa', pos_x = 100, pos_z = 100 where id = any ($1)`, [[P, Q]]);
  await db.query(`delete from aotd.items where owner_id = any ($1) and container = 'bag'`, [[P, Q]]);
  const p1 = await put(P, 'bag', 9), p2 = await put(P, 'bag', 10);
  const pb = await as(U[2], `select aotd.report_death($1, 'thornback_mesa', 130, 110)`, [P]);
  eq([pb.owner_only, pb.zone, pb.pos[0], pb.pos[2]], [false, 'thornback_mesa', 130, 110], 'pg: PvP: a spot near the server\'s own is believed');
  eq(new Date(pb.killer_only_until) <= new Date(pb.created_at) || pb.killer_only_until === pb.created_at, true, 'pg: open to everyone at once');
  ok(Math.abs((new Date(pb.expires_at) - new Date(pb.created_at)) / 1000 - CORPSE.pvpSecs) < 2, 'pg: it lasts 30 minutes');
  const rivalSees = await as(U[3], 'select aotd.my_bodies($1)', [Q]);
  eq(rivalSees.others.map(c => c.id), [pb.id], 'pg: others in the zone see it (my_bodies others)');
  eq((await as(U[3], 'select aotd.loot_corpse($1, $2, $3)', [Q, pb.id, [p1]])).taken?.map(i => i.id), [p1], 'pg: PvP: the rival loots it first');
  eq((await as(U[2], 'select aotd.loot_corpse($1, $2, null)', [P, pb.id])).taken?.map(i => i.id), [p2], 'pg: the owner gets what is left');
  await lastDeath(P);
  await put(P, 'bag', 11);
  const far = await as(U[2], `select aotd.report_death($1, 'thornback_mesa', 500, 500)`, [P]);
  eq([far.pos[0], far.pos[2]], [100, 100], 'pg: PvP: a spot far from the server\'s own is not believed');
  await lastDeath(P);
  await put(P, 'bag', 12);
  const elsewhere = await as(U[2], `select aotd.report_death($1, 'furrowfield', 100, 100)`, [P]);
  eq(elsewhere.zone, 'thornback_mesa', 'pg: PvP: nor a different zone');
  await db.query(`update aotd.corpses set expires_at = now() - interval '1 second' where victim_id = $1`, [P]);
  const swept = await one('select aotd.sweep()');
  ok(swept.corpses >= 2, 'pg: sweep deletes expired PvP bodies');
  eq(await one(`select count(*)::int from aotd.items where owner_id = $1 and container in ('corpse', 'bank')`, [P]), 0, 'pg: their items are gone, not banked');
  // a PvP kill's corpse: open at once, 30 minutes (column defaults)
  const dflt = Object.fromEntries((await db.query(`select column_name, column_default from information_schema.columns where table_schema = 'aotd' and table_name = 'corpses' and column_name in ('killer_only_until', 'expires_at', 'kind')`)).rows.map(r => [r.column_name, r.column_default]));
  ok(/^now\(\)$/.test(dflt.killer_only_until) && /00:30:00|30 minutes/.test(dflt.expires_at) && /'kill'/.test(dflt.kind), 'pg: kill corpses default to no killer window and 30 minutes: ' + JSON.stringify(dflt));
  // the trigger still wants a confirmed defeat for anything with a killer
  const bad = await db.query(`insert into aotd.corpses (server_id, victim_id, killer_id, pos_x, pos_y, pos_z, zone) values ($1, $2, $3, 0, 0, 0, 'thornback_mesa')`, [pvp, P, Q]).then(() => null, e => e.message);
  eq(bad, 'defeat not confirmed', 'pg: a corpse with a killer still needs the confirmed defeat');
  await db.close();
}

async function offlinePlay({ ok, eq }) {
  const mem = new Map(); const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const net = N.offlineNet(storage);
  await net.signIn();
  const err = p => p.then(() => null, e => e.message);
  const W = net._world();
  // PvE
  const { server } = await net.joinServer('pve');
  const A = (await net.createCharacter(server.id, 'Runner', 'hearthfolk', 'bouncer')).character.id;
  const B = (await net.createCharacter(server.id, 'Vulture', 'mosskin', 'bouncer')).character.id;
  await net.heartbeat(A, [5, 0, 6], 'furrowfield');
  W.chars[A].loot_claimed_at -= 600000;
  await net.claimLoot(A, [{ kind: 'goods', def: 'rat_tails', qty: 2 }, { kind: 'goods', def: 'bone_meal', qty: 1 }]);
  const bag = () => Object.values(W.items).filter(i => i.owner_id === A && i.container === 'bag');
  for (const i of bag()) if (i.def !== 'slime_jelly') i.slot += 10;      // out of the protected slots 0-5
  const before = bag().length;
  const body = await net.reportDeath(A, 'furrowfield', 40, -30);
  eq([body.kind, body.owner_only, body.items.length, bag().length], ['death', true, 2, before - 2], 'offline: report_death drops the unprotected stacks into a PvE body');
  eq([body.zone, body.pos[0], body.pos[2]], ['furrowfield', 40, -30], 'offline: where it fell');
  eq([body.look?.class, body.look?.race, Object.keys(body.look?.gear || {}).sort()], ['bouncer', 'hearthfolk', Object.keys(W.equip[A]).sort()], 'offline: the body looks like who left it');
  eq(await err(net.reportDeath(A, 'furrowfield', 1, 1)), 'slow down', 'offline: one report per 10 s');
  eq(await err(net.lootCorpse(B, body.id)), 'only its owner can recover this body', 'offline: PvE bodies are the owner\'s');
  eq((await net.myBodies(A)).bodies.map(c => c.id), [body.id], 'offline: my_bodies');
  W.corpses[body.id].expires_at = Date.now() - 1;
  const lf = await net.myBodies(A);
  eq([lf.bodies.length, lf.lost_found.length], [0, 2], 'offline: an expired PvE body goes to the Lost and Found');
  ok(!W.corpses[body.id], 'offline: and the empty body is gone');
  // PvP
  const pv = await net.joinServer('pvp');
  const P = (await net.createCharacter(pv.server.id, 'Racer', 'tuskling', 'bouncer')).character.id;
  const Q = (await net.createCharacter(pv.server.id, 'Rival', 'mosskin', 'bouncer')).character.id;
  await net.heartbeat(P, [100, 0, 100], 'thornback_mesa');
  Object.assign(W.chars[P], { zone: 'thornback_mesa', pos: [100, 0, 100] });
  for (const i of Object.values(W.items).filter(i => i.owner_id === P && i.container === 'bag')) i.slot = 9;
  const pb = await net.reportDeath(P, 'thornback_mesa', 500, 500);
  eq([pb.owner_only, pb.pos[0], pb.pos[2]], [false, 100, 100], 'offline: PvP keeps the server\'s spot when the reported one is far');
  W.seat.character_id = Q;
  eq((await net.lootCorpse(Q, pb.id)).taken.length, 1, 'offline: PvP: anyone loots it at once');
}
