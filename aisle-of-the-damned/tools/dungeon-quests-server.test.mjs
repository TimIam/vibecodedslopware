// What the jobs of a dungeon pay, handed to the real server functions (every migration, in PGlite): the item, the gold and
// the experience of each job and of the chest at the end must be taken as they are, or the player loses them.
//   AOTD_PGLITE=<path to @electric-sql/pglite> node aisle-of-the-damned/tools/dungeon-quests-server.test.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import * as N from '../js/net.js'; import * as W from '../js/world.js'; import * as Q from '../js/dungeon-quests.js';
import { newGame, calm, stand, secs } from './dungeon-quests-play.mjs';
const lib = process.env.AOTD_PGLITE; const { PGlite } = await import(lib ? pathToFileURL(path.join(lib, 'dist/index.js')).href : '@electric-sql/pglite');
const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url)), db = new PGlite(), U = 'd5555555-5555-4555-8555-555555555555';
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
for (const f of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
await db.query('insert into auth.users values ($1)', [U]); await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U]);
const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
const srv = (await one(`select aotd.join_server('pve')`)).server.id, A = (await one(`select aotd.create_character($1, 'Jobcheck', 'hearthfolk', 'greeter')`, [srv])).character.id;
let jobs = 0, items = 0;
for (const d of W.DUNGEONS) for (const under of [0, 3, 6]) {        // a hero of the dungeon's level, and weaker ones who came along
  const level = Math.max(1, d.level - under), G = await newGame({ dungeon: d.id, seed: 11 + under, level }); calm(G); stand(G, G.floor.start[0], G.floor.start[1]);
  const claim = async (what, mins) => {
    const p = G.netPending, drops = [...p.items, ...G.ground.flatMap(g => g.items || (g.item ? [g.item] : []))].map(N.toDrop).filter(Boolean), gold = p.gold, xp = p.xp; G.netPending = { items: [], gold: 0, xp: 0 }; G.ground.length = 0;
    await db.query(`update aotd.characters set level = $2, xp = $3, loot_claimed_at = now() - make_interval(mins => $4) where id = $1`, [A, level, W.totalXpTo(level), mins]); await db.exec(`delete from aotd.items where owner_id = '${A}' and container = 'bag'`);
    const r = await one('select aotd.claim_loot($1, $2, $3, $4)', [A, JSON.stringify(drops), gold, xp]);
    assert.deepEqual(r.refused, [], `${d.id} ${what} at level ${level}`); assert.equal(+r.gold, gold); assert.equal(+r.xp, xp, `${what}: the experience of ${xp} fits ${mins} min at level ${level}`); assert.ok(drops.length, what + ' gives an item'); items += r.items.length;
  };
  G.netPending = { items: [], gold: 0, xp: 0 }; G.ground.length = 0;
  for (const q of G.inst.quests) { finish(G, q); assert.ok(q.state.done, q.name); jobs++; if (Q.allDone(G.inst)) break; await claim(q.name, 5); }
  await claim('the last job', 5); const c = G.dq.bonus(); if (!c.opened) { stand(G, c.x + 1, c.z); secs(G, 0.1); assert.ok(G.interact('dq:bonus') !== false); assert.ok(G.dq.bonus().opened, 'the chest opens'); }
  await claim('the chest at the end', 5);
}
/** Every step of a job as plain events, as a friend's game would send them. */
function finish(G, q) {
  const ev = e => G.questEvent({ q: q.id, ...e }), by = r => q.objects.filter(o => o.role === r), real = q.objects.find(o => o.pocket);
  if (q.kind === 'carry' || q.kind === 'return') { ev({ t: 'lift', by: 'friend' }); ev({ t: 'place', by: 'friend' }); }
  else if (q.kind === 'hunt' || q.kind === 'wreck') for (const o of q.objects) ev({ t: 'dead', nid: o.nid });
  else if (q.kind === 'switch') for (const m of q.order) ev({ t: 'use', o: q.objects.find(o => o.mark === m).i });
  else if (q.kind === 'wave') { ev({ t: 'use', o: by('goal')[0].i }); for (const l of q.nids) for (const nid of l) ev({ t: 'dead', nid }); }
  else if (real) { ev({ t: 'use', o: real.i }); ev({ t: 'enter' }); }
  else for (const o of by('goal')) ev({ t: 'use', o: o.i });
}
console.log(`ok: ${jobs} jobs and ${W.DUNGEONS.length * 3} chests, ${items} items, all taken by claim_loot with nothing refused`); process.exit(0);
