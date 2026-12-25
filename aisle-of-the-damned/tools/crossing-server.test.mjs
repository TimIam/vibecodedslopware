// The server's word on walking over a border: the real game walks over every road, both ways, and the real field_path (all
// migrations, in a throwaway PostgreSQL) checks every step on a PvP server. AOTD_PGLITE points to @electric-sql/pglite.
//   node tools/crossing-server.test.mjs
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as W from '../js/world.js';
import { createGame } from '../js/game.js';
import { roadPoint, landing } from '../js/crossing.js';
import { connectField } from '../js/field-session.js';

const { PGlite } = await import(process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href : '@electric-sql/pglite');
const db = new PGlite(), dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const one = async (sql, ...args) => Object.values((await db.query(sql, args)).rows[0] || {})[0];
const fixture = sql => db.exec('reset role; ' + sql + '; set role authenticated');
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
for (const f of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
const users = [randomUUID(), randomUUID()], chars = [];
const as = async (i, call, ...args) => { await one("select set_config('request.jwt.claim.sub',$1,false)", users[i]); return one('select aotd.' + call, ...args); };
for (const u of users) await one('insert into auth.users values ($1)', u);
await db.exec('set role authenticated');
for (const [i, name] of ['Alice', 'Bob'].entries()) { const { server } = await as(i, "join_server('pvp')"); chars.push((await as(i, 'create_character($1,$2,$3,$4)', server.id, name, 'hearthfolk', 'bouncer')).character.id); await as(i, 'heartbeat($1,null,null,null,null)', chars[i]); }
const put = (i, zone, x, z) => fixture(`update aotd.characters set zone='${zone}',pos_x=${x},pos_z=${z} where id='${chars[i]}'; delete from aotd.field_motion where id='${chars[i]}'`);

// the game, its clock in step with the server's
const G = createGame({ seed: 11 }); await G.start({ name: 'Alice', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); G.popup = null;
const real = Date.now; let clock = real(); Date.now = () => clock;
let sent = 0, open = 0; const refused = [], answers = [];
const net = { selfId: () => 1, onCombatHint: () => () => {}, fieldCombat: async () => ({ status: 'idle' }),
  async markField(zone, x, z, warned, move, bends) {
    open++; sent++;
    try { const r = await as(0, 'field_path($1,$2,$3,$4,$5,$6,$7::jsonb)', chars[0], zone, x, z, warned, move || null, JSON.stringify(bends || [])); answers.push({ zone, x, z, ok: r.ok }); if (r.ok === false) refused.push({ zone, x, z, bends, r }); return r; }
    catch (e) { refused.push({ zone, x, z, bends, e: e.message }); throw e; } finally { open--; }
  } };
const idle = async () => { do await new Promise(r => setImmediate(r)); while (open); await new Promise(r => setImmediate(r)); };
async function walk(from, to, side, hot) {
  const r = roadPoint(from, to), back = 9, x = r.x - r.out[0] * back - r.out[1] * side, z = r.z - r.out[1] * back + r.out[0] * side;
  if (from === 'town') G.enter('town', { at: [x, z] }); else G.enter('field', { zone: from, at: [x, z] });
  for (const e of G.world.ents) if (e.kind === 'monster') e.alive = false; G.respawns = [];
  await put(0, from, x, z); const session = connectField(G, net, () => ({ update() {}, tick() {} }), { ready: () => true, warn() {}, onFight() {} });
  if (hot) await hot(x, z);
  const place = () => (G.mode === 'town' ? 'town' : G.zoneId); let at = null; [G.input.dx, G.input.dz] = r.out;
  for (let i = 0, after = 0; i < 400 && after < 75; i++) {
    G.step(1 / 30); G.hero.hp = G.hero.maxHp; clock += 1000 / 30; await fixture(`update aotd.field_motion set at_time=at_time-interval '33 milliseconds'`); session.tick();
    if (i % 3 === 0) await idle();      // (an answer takes up to a tenth of a second)
    if (place() !== from) { at ??= [G.hero.x, G.hero.z]; after++; for (const e of G.world.ents) if (e.kind === 'monster') e.alive = false; }
  }
  [G.input.dx, G.input.dz] = [0, 0]; await idle(); clock += 400; session.tick(); await idle(); session.stop();
  const c = (await db.query(`reset role`), (await db.query('select zone,x,z from aotd.field_motion where id=$1', [chars[0]])).rows[0]); await db.exec('set role authenticated');
  assert.equal(place(), to, `${from} -> ${to} crossed`); assert.equal(c.zone, to, `${from} -> ${to}: the server followed`);
  assert.ok(Math.hypot(c.x - G.hero.x, c.z - G.hero.z) < 0.5, `${from} -> ${to}: at the same spot`);
  const [ax, az] = landing(to, from); assert.ok(Math.hypot(G.hero.x - ax, G.hero.z - az) > 6, `${from} -> ${to}: and walked on`);
}
const ROADS = Object.keys(W.ZONE).flatMap(z => W.ZONE[z].neighbors.map(n => [z, n.zone])); ROADS.push(['town', 'middling_wood'], ['middling_wood', 'town']);
let k = 0; for (const [a, b] of ROADS) await walk(a, b, [0, 2.4, -2.4][k++ % 3]);
assert.deepEqual(refused, []); console.log('PASS', ROADS.length, 'roads walked over on a PvP server,', sent, 'positions sent, none refused');

// out of a fight: the server lets you go if it last saw you near the sign
await walk('furrowfield', 'millbrook_downs', 1, async (x, z) => {
  await fixture('update aotd.presence set heartbeat_at=now()'); await put(1, 'furrowfield', x, z); for (const i of [0, 1]) await as(i, 'field_path($1,$2,$3,$4,$5,$6,$7::jsonb)', chars[i], 'furrowfield', x, z, true, null, '[]');
  const s = await as(0, "field_combat($1,'attack',$2)", chars[0], chars[1]); assert.equal(s.status, 'active'); await fixture('update aotd.field_players set seen_at=clock_timestamp()');
});
assert.deepEqual(refused, []); console.log('PASS out of a fight by the road');

// and what it must still refuse: anywhere else in the next zone
await put(0, 'furrowfield', ...Object.values(roadPoint('furrowfield', 'millbrook_downs')).slice(0, 2)); const [lx, lz] = landing('millbrook_downs', 'furrowfield'), go = (x, z) => as(0, 'field_path($1,$2,$3,$4,$5,$6,$7::jsonb)', chars[0], 'millbrook_downs', x, z, true, null, '[]');
assert.equal((await go(0, 0)).ok, false); assert.equal((await go(lx, lz)).ok, true); console.log('PASS no way in but by the road');
Date.now = real; await db.close();
