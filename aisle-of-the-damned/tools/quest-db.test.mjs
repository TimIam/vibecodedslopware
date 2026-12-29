// The server has the quests the game has (supabase/migrations/20261225170000_aotd_zone_quests.sql).
//   AOTD_PGLITE=<path to @electric-sql/pglite> node --test aisle-of-the-damned/tools/quest-db.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as S from '../js/story.js';
import * as W from '../js/world.js';
import * as Q from '../js/quests.js';
import { questRows } from '../js/net.js';
import { SIEGE_QUESTS } from '../js/siege/story.js';
import { MIGRATION, sql } from './gen-zone-quests.mjs';

const dir = path.dirname(MIGRATION), text = () => fs.readFileSync(MIGRATION, 'utf8').replaceAll('\r\n', '\n');
test('the migration is what js/quest-lines.js says (tools/gen-zone-quests.mjs)', () => assert.equal(text(), sql()));

const P = process.env.AOTD_PGLITE;
test('pg: every quest row is the game\'s, twice over, and a line is played as the game plays it', { skip: !P && 'AOTD_PGLITE is not set' }, async () => {
  const { PGlite } = await import(pathToFileURL(fs.statSync(P).isDirectory() ? path.join(P, 'dist/index.js') : P).href), db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  const files = fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort(), old = async () => (await db.query(`select * from aotd.quests order by id`)).rows;
  let before;
  for (const f of files) { if (f === path.basename(MIGRATION)) before = await old(); await db.exec(fs.readFileSync(path.join(dir, f), 'utf8')); }
  await db.exec(text());
  const now = await old(), byId = new Map(now.map(r => [r.id, r]));
  for (const r of before) assert.deepEqual(byId.get(r.id), r, `${r.id} was changed under the game that is live`);
  const want = questRows(S, { ...W, QUESTS: [...W.QUESTS, ...SIEGE_QUESTS] });      // as js/net.js loadQuestDefs has them assert.equal(now.length, want.length);
  for (const r of want) {
    const d = byId.get(r.id); assert.ok(d, r.id);
    assert.deepEqual([d.title, d.line_kind, d.min_level, d.race, d.class, d.prereqs, d.prereqs_any, Number(d.gold), Number(d.xp), Number(d.xp_pct), d.reward_items, d.reward_goods, d.reward_title, d.repeat, d.min_secs],
      [r.title, r.line_kind, r.min_level, r.race, r.class, r.prereqs, r.prereqs_any, r.gold, r.xp, r.xp_pct, r.reward_items, r.reward_goods, r.reward_title, r.repeat, r.min_secs], r.id);
  }
  // a character through a whole zone and on: accepted, handed in and paid as js/quests.js and js/world.js do it
  const U = 'd5555555-5555-5555-5555-555555555555'; await db.query('insert into auth.users values ($1)', [U]); await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U]);
  const as = async (q, p) => { try { return Object.values((await db.query(q, p)).rows[0])[0]; } catch (e) { return { code: e.code, message: e.message }; } };
  const srv = (await as(`select aotd.join_server('pve')`)).server.id, A = (await as(`select aotd.create_character($1, 'Lineman', 'hearthfolk', 'bouncer')`, [srv])).character.id;
  const st = Q.newQuestState(); let level = 5, xp = W.totalXpTo(5);
  await db.query(`update aotd.characters set level = 5, xp = $2 where id = $1`, [A, xp]);
  const chained = Q.ZONE_LINE.millbrook_downs.find(q => q.prereqs?.length && q.minLevel <= 5);
  assert.equal((await as(`select aotd.accept_quest($1, $2)`, [A, chained.id])).code, 'PT409', 'not before the one ahead of it');
  for (let i = 0; i < 60; i++) {
    const q = W.QUESTS.find(q => q.zone === 'millbrook_downs' && (q.crumb || Q.ZONE_LINE.millbrook_downs.includes(q)) && Q.available(st, q, level)); if (!q) break;
    Q.accept(st, q.id); assert.equal((await as(`select aotd.accept_quest($1, $2)`, [A, q.id])).state, 'active', q.id);
    assert.equal((await as(`select aotd.turn_in_quest($1, $2)`, [A, q.id])).code, 'PT429', 'not at once');
    await db.exec(`update aotd.quest_progress set accepted_at = now() - interval '${q.crumb || q.objective.visit ? 11 : 61} seconds' where state = 'active'`);
    await db.query('delete from aotd.items where owner_id = $1', [A]);
    const r = await as(`select aotd.turn_in_quest($1, $2)`, [A, q.id]), pay = W.questPay(W.worldQuestXp(q, level));
    assert.deepEqual([Number(r.xp), Number(r.gold)], [pay, q.rewards.gold], `${q.id} at ${level}: ${r.message}`);
    delete st.active[q.id]; st.done[q.id] = { n: 1, day: 1 }; xp += pay;
    if (W.levelForXp(xp) === level && !W.QUESTS.some(q => q.zone === 'millbrook_downs' && !q.crumb && Q.ZONE_LINE.millbrook_downs.includes(q) && Q.available(st, q, level)) && level < 9) xp = W.totalXpTo(level + 1);     // the kills
    level = W.levelForXp(xp); await db.query(`update aotd.characters set level = $2, xp = $3 where id = $1`, [A, level, xp]);
  }
  assert.ok(Q.lineDone(st, 'millbrook_downs')); assert.ok(st.done.q_up_on_the_ridge, 'sent on to the Ridge');
});
