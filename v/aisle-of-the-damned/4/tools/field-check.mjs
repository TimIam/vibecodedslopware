// Run from anywhere with node aisle-of-the-damned/tools/field-check.mjs.
// AOTD_PGLITE points to the local @electric-sql/pglite package directory.
// Disposable PostgreSQL only. Four independent users, no service credentials.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { PGlite } = await import(process.env.AOTD_PGLITE
  ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href
  : '@electric-sql/pglite');
const db = new PGlite();
const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const users = Array.from({ length: 4 }, () => randomUUID());
const chars = [];
const one = async (sql, ...args) => Object.values((await db.query(sql, args)).rows[0] || {})[0];
async function as(i, call, ...args) {
  await one("select set_config('request.jwt.claim.sub',$1,false)", users[i]);
  return one('select aotd.' + call, ...args);
}
const pos = (i, x = 18, zone = 'furrowfield', warned = true, z = 0) =>
  as(i, 'field_heartbeat($1,$2,$3,$4,$5)', chars[i], zone, x, z, warned);
const fight = (i, action = 'poll', target = null, id = null, actor = chars[i]) =>
  as(i, 'field_combat($1,$2,$3,$4)', actor, action, target, id);
const deny = (promise, code) => assert.rejects(promise, { code });
// Advance only the chosen server timers, so tests don't have to sleep.
const fixture = sql => db.exec('reset role; ' + sql + '; set role authenticated');
const gcd = () => fixture('update aotd.field_players set ready_at=null');

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  for (const file of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort())
    await db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
  for (const id of users) await one('insert into auth.users values ($1)', id);
  await db.exec('set role authenticated');
  for (const [i, name] of ['Alice', 'Bob', 'Carol', 'David'].entries()) {
    const { server } = await as(i, 'join_server($1)', i === 3 ? 'pve' : 'pvp');
    const { character } = await as(i, 'create_character($1,$2,$3,$4)', server.id, name, 'hearthfolk', i === 1 ? 'hexer' : 'bouncer');
    chars.push(character.id);
  }
  const [A, B, C, D] = chars;
  assert.equal((await fight(0)).status, 'idle');
  await deny(one('select * from aotd.field_players'), '42501');
  await deny(one('select * from aotd.field_pairs'), '42501');
  await deny(as(0, 'settle_duel_kill($1,$2)', A, B), '42501');
  await deny(as(0, 'report_kill($1,$2)', A, B), '42501');
  await deny(as(0, 'confirm_defeat($1,$2)', A, B), '42501');
  await deny(as(0, 'duel($1)', A), '42501');
  await deny(fight(0, 'attack', B, null, C), 'PT403');
  await deny(fight(0, 'attack', A), 'PT400');
  await deny(fight(0, 'invent-hit', B), 'PT400');
  assert.equal((await pos(3)).eligible, false);
  await pos(0);
  await deny(fight(0, 'attack', D), 'PT409');
  await as(1, "heartbeat($1,18,0,0,'furrowfield')", B);
  await deny(fight(0, 'attack', B), 'PT409');
  await pos(1, 18, 'furrowfield', false);
  await deny(fight(0, 'attack', B), 'PT409');
  for (const zone of ['furrowfield', 'gillshade_glen', 'tinker_terraces', 'tuskgrass_plains', 'dewdrop_isle']) {
    await pos(0, 12, zone);
    assert.equal((await pos(1, 11, zone)).eligible, false);
    await deny(fight(0, 'attack', B), 'PT409');
    assert.equal((await pos(1, 11, zone, true, 1)).eligible, true);
  }
  assert.equal((await pos(1, 61)).eligible, false);
  assert.equal((await pos(1, 0, 'middling_wood')).eligible, true);
  await pos(0);
  await deny(fight(0, 'attack', B), 'PT409');
  for (const zone of ['town', 'shop', 'dungeon', 'not_a_field']) {
    assert.equal((await pos(1, 18, zone)).eligible, false);
    await deny(fight(0, 'attack', B), 'PT409');
  }
  console.log('PASS permissions, identities, existing clients, warnings, PvE, zones and five plazas');
  await pos(1, 27);
  await deny(fight(0, 'attack', B), 'PT409');
  await pos(1, 26);
  const first = await fight(0, 'attack', B);
  assert.equal(first.b.hp, 85);
  await deny(fight(0, 'strike', B), 'PT429');
  await pos(1, 34);
  await pos(1, 20);
  assert.equal((await fight(0, 'poll', null, first.id)).status, 'cancelled');
  await deny(fight(0, 'strike', null, first.id), 'PT409');
  await gcd();
  const back = await fight(0, 'attack', B);
  assert.notEqual(back.id, first.id);
  assert.equal(back.b.hp, 70);
  await as(1, "heartbeat($1,0,0,0,'town')", B);
  await as(1, "heartbeat($1,18,0,0,'furrowfield')", B);
  await deny(fight(0, 'attack', B), 'PT409');
  await pos(1);
  await fixture("update aotd.field_players set seen_at=now()-interval '6 seconds'");
  await deny(fight(0, 'attack', B), 'PT409');
  await fixture(`update aotd.field_players set ready_at=null, combat_at=now()-interval '13 seconds';
    update aotd.field_pairs set touched_at=now()-interval '13 seconds'`);
  await pos(0); await pos(1); await pos(2);
  console.log('PASS range, disengage, safe returns and expiry');

  await as(1, "buy_supplies($1,'thread',1)", B);
  await as(1, "buy_supplies($1,'vial',1)", B);
  const bag = (await as(1, 'load_character($1)', B)).items.filter(it => it.container === 'bag');
  const [kept, dropped] = bag;
  assert.ok(kept && dropped);
  const protectedSlots = [kept.slot, 12, 13, 14, 15, 16];
  await as(1, 'set_protected_slots($1,$2)', B, protectedSlots);
  const ab = await fight(0, 'attack', B);
  assert.equal(ab.b.hp, 85);
  await deny(fight(2, 'strike', null, ab.id), 'PT404');
  await deny(fight(0, 'attack', C), 'PT429');
  await fight(1, 'guard', A);
  const cb = await fight(2, 'attack', B);
  assert.equal(cb.b.hp, 81);
  assert.equal((await fight(1)).others.length, 2);
  assert.equal((await fight(1, 'poll', null, ab.id)).id, ab.id);
  await gcd();
  await deny(fight(1, 'guard', C), 'PT429');
  await fixture('update aotd.field_players set shield_until=null');
  await fight(0, 'heavy', B);
  await fight(2, 'heavy', B);
  await gcd();
  await deny(fight(0, 'heavy', B), 'PT429');
  await fight(0, 'strike', B);
  const end = await fight(2, 'strike', B);
  assert.equal(end.winner, C);
  assert.equal(end.last.damage, 6);
  assert.equal(end.b.hp, 0);
  assert.equal((await fight(1, 'poll', null, ab.id)).winner, C);
  assert.equal((await fight(0, 'poll', null, ab.id)).status, 'cancelled');
  assert.equal((await fight(2, 'strike', null, cb.id)).seq, end.seq);
  await pos(1);
  await deny(fight(0, 'attack', B), 'PT429');
  assert.ok(end.corpse.items.some(it => it.id === dropped.id));
  assert.ok(!end.corpse.items.some(it => it.id === kept.id));
  await deny(as(0, 'loot_corpse($1,$2)', A, end.corpse.id), 'PT403');
  const loot = await as(2, 'loot_corpse($1,$2)', C, end.corpse.id);
  assert.ok(loot.taken.some(it => it.id === dropped.id));
  assert.equal((await as(2, 'loot_corpse($1,$2)', C, end.corpse.id)).taken.length, 0);
  await pos(1, 0, 'town', false);
  assert.equal((await fight(1)).winner, C);
  assert.equal((await fight(2, 'dismiss', null, end.id)).status, 'idle');
  assert.equal((await fight(2)).status, 'idle');
  assert.equal((await fight(2, 'poll', null, end.id)).winner, C);
  await db.exec('reset role');
  assert.equal(Number(await one('select count(*) from aotd.kills')), 1);
  console.log('PASS shared HP, cooldowns, 2v1, guarding, single death, protected loot, replay and receipt dismissal');
} finally {
  await db.close();
}
