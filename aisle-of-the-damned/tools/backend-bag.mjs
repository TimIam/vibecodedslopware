#!/usr/bin/env node
// The doubled bag (20261229170000_aotd_bag.sql) played on PGlite: 50 slots, 52 with the Bag of Holding On, and what a
// bag of the old size keeps. Part of tools/backend-check.mjs; alone: AOTD_PGLITE=<package folder> node tools/backend-bag.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RULES, BAG_UNLOCK } from '../js/net.js';
import * as Bag from '../js/bag.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const BAG_MIGRATION = '20261229170000_aotd_bag.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth; create schema realtime;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ select $$;`;

export async function checkBag({ ok, eq, PGlite }) {
  const text = fs.readFileSync(path.join(dir, BAG_MIGRATION), 'utf8'), code = text.replace(/--.*$/gm, ''), big = RULES.bagSlotsHoldingOn;
  eq([RULES.bagSlots, big], [Bag.BAG_SIZE, Bag.BAG_SIZE_HOLDING_ON], 'bag: net.js and bag.js agree');
  ok(code.includes(`('bag_slots', '${RULES.bagSlots}'::jsonb), ('bag_slots_holding_on', '${big}'::jsonb)`) && code.includes(`slot <= ${big - 1} and`) && code.includes(`${big - 1} >= all (s)`) && code.includes(`between 0 and ${big - 1})`), 'bag: the migration has the client\'s numbers');
  ok(!/\bdrop (table|column|function)\b|\btruncate\b|\bdelete from\b/i.test(code), 'bag: the migration deletes nothing');
  if (!PGlite) return;
  const db = new PGlite(); await db.exec(STUB); const files = fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();
  for (const f of files.filter(f => f < BAG_MIGRATION)) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0], uid = '11111111-1111-4111-8111-111111111111';
  const as = (q, p = []) => db.transaction(async tx => { await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]); await tx.exec('set local role authenticated'); return Object.values((await tx.query(q, p)).rows[0] || {})[0]; }).catch(e => ({ ERR: e.message, code: e.code }));
  await db.query('insert into auth.users values ($1)', [uid]);
  const sid = (await as(`select aotd.join_server('pve', null)`)).server.id, made = await as(`select aotd.create_character($1, 'Bagley', 'hearthfolk', 'mender')`, [sid]), A = made.id || made.character?.id;
  ok(A, 'bag: a character', JSON.stringify(made)); if (!A) return;
  await as('select aotd.heartbeat($1, array[0,0,0]::float8[], $2)', [A, 'town']);
  const fill = async (from, to) => { for (let s = from; s < to; s++) await db.query(`insert into aotd.items (kind, base, name, ilvl, rarity, owner_id, container, slot) values ('gear', 'ring', 'Filler Ring', 1, 'common', $1, 'bag', $2)`, [A, s]); };
  const bag = () => one(`select jsonb_agg(jsonb_build_array(id, slot) order by id) from aotd.items where owner_id = $1 and container = 'bag'`, [A]), slots = async () => (await as('select aotd.load_character($1)', [A])).character.bag_slots;
  for (let s = 0; s < 25; s++) if (!(await one(`select 1 from aotd.items where owner_id = $1 and container = 'bag' and slot = $2`, [A, s]))) await fill(s, s + 1);
  const before = await bag(); eq([before.length, await slots(), await one('select aotd.free_bag_slot($1)', [A])], [25, 25, null], 'bag: full at 25 before');
  await db.exec(text); await db.exec(text); eq(await bag(), before, 'bag: run twice, and every item is where it was');
  eq([await slots(), await one('select aotd.free_bag_slot($1)', [A])], [50, 25], 'bag: 50 slots now, and slot 25 is free');
  const id = before.find(x => x[1] === 10)[0]; eq((await as(`select aotd.move_item($1, 'bag', 10, 'bag', 49)`, [A])).moved, id, 'bag: an item moves to the last slot');
  eq((await as(`select aotd.move_item($1, 'bag', 49, 'bag', 50)`, [A])).code, 'PT400', 'bag: there is no slot 50');
  eq((await as('select aotd.set_protected_slots($1, $2)', [A, [0, 1, 2, 30, 48, 49]])).protected_slots, [0, 1, 2, 30, 48, 49], 'bag: any slot takes a lock');
  for (const bad of [[0, 1, 2, 3, 4, 52], [0, 1, 2, 3, 4], [-1, 1, 2, 3, 4, 5]]) ok((await as('select aotd.set_protected_slots($1, $2)', [A, bad])).code, 'bag: no such locks ' + bad);
  for (let s = 0; s < 50; s++) if (!(await one(`select 1 from aotd.items where owner_id = $1 and container = 'bag' and slot = $2`, [A, s]))) await fill(s, s + 1);
  eq(await one('select aotd.free_bag_slot($1)', [A]), null, 'bag: 50 things fill it');
  await db.query('insert into aotd.unlocks (character_id, id) values ($1, $2)', [A, BAG_UNLOCK]);
  eq([await slots(), await one('select aotd.free_bag_slot($1)', [A])], [52, 50], 'bag: the Bag of Holding On still has two more');
  await fill(50, 52); eq((await as('select aotd.set_goods_slot($1, 51)', [A])).goods_slot, 51, 'bag: its goods lock goes on the last one');
  ok(await fill(52, 53).then(() => false, () => true), 'bag: and nothing is stored past it');
  // a death with a full bag: the body has it all, and the Lost and Found takes what fits and loses nothing
  const all = (await bag()).length; await db.query(`update aotd.characters set last_death_at = null where id = $1`, [A]);
  const body = await as(`select aotd.report_death($1, 'furrowfield', 0, 0)`, [A]); ok(!body?.ERR, 'bag: a death with a full bag', JSON.stringify(body));
  const inBody = await one(`select count(*)::int from aotd.items i join aotd.corpses c on c.id = i.corpse_id where c.victim_id = $1`, [A]); eq(inBody + (await bag()).length, all, 'bag: nothing is lost in a death');
  await db.query(`update aotd.corpses set created_at = now() - interval '2 hours', expires_at = now() - interval '1 hour' where victim_id = $1`, [A]); await db.query('select aotd.corpses_to_bank($1)', [A]);
  eq(await one(`select count(*)::int from aotd.items where owner_id = $1 and container = 'bank'`, [A]), inBody, 'bag: and an old body\'s things are all in the Lost and Found');
  ok((await one(`select effect from aotd.legendaries where id = $1`, [BAG_UNLOCK])).includes('52 slots'), 'bag: the legendary\'s text'); await db.close?.();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let pass = 0, failed = 0;
  const ok = (c, name, info = '') => { if (c) pass++; else { failed++; console.log('FAIL', name, info); } }, eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
  const at = process.env.AOTD_PGLITE, PGlite = at && (await import(pathToFileURL(path.join(at, 'dist', 'index.js')).href)).PGlite;
  await checkBag({ ok, eq, PGlite }); console.log(`${pass} passed, ${failed} failed${PGlite ? '' : ' (static only)'}`); process.exit(failed ? 1 : 0);
}
