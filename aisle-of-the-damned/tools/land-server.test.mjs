// The server's word on cliffs (supabase/migrations/20261225230000_aotd_cliffs.sql; all migrations in a throwaway PostgreSQL):
// whoever stood where one is now stands beside it, nobody crosses one, whatever the real game walks is allowed, and the
// migration can run twice. Then he jumps at them (20261226060000_aotd_cliff_leaps.sql). AOTD_PGLITE points to @electric-sql/pglite.   node tools/land-server.test.mjs [zone ...]   (none named: the first of every migration)
import { randomUUID } from 'node:crypto'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { createGame } from '../js/game.js'; import { connectField } from '../js/field-session.js'; import { buildZone } from '../js/zone.js'; import { LAND } from '../js/land-data.js';
import { LAND_MIGRATIONS } from './gen-field-terrain.mjs';

const { PGlite } = await import(process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href : '@electric-sql/pglite');
const db = new PGlite(), dir = path.dirname(LAND_MIGRATIONS[0].file), LATE = LAND_MIGRATIONS.map(b => path.basename(b.file));
const one = async (sql, ...args) => Object.values((await db.query(sql, args)).rows[0] || {})[0], root = async sql => { await db.exec('reset role'); const r = await db.query(sql); await db.exec('set role authenticated'); return r.rows; };
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
// (not the siege ones: they come after these and bring zones of their own, tools/backend-siege.mjs)
const files = fs.readdirSync(dir).filter(f => /^\d+_aotd_(?!siege).*\.sql$/.test(f)).sort(), run = async f => db.exec(fs.readFileSync(path.join(dir, f), 'utf8')); for (const f of files.filter(f => !LATE.includes(f))) await run(f);
const user = randomUUID(); await one('insert into auth.users values ($1)', user); await one("select set_config('request.jwt.claim.sub',$1,false)", user); await db.exec('set role authenticated');
const { server } = await one("select aotd.join_server('pvp')"), id = (await one('select aotd.create_character($1,$2,$3,$4)', server.id, 'Alice', 'hearthfolk', 'bouncer')).character.id; await one('select aotd.heartbeat($1,null,null,null,null)', id);
const ZS = process.argv.slice(2).length ? process.argv.slice(2) : LAND_MIGRATIONS.map(b => b.zones[0]);
await db.exec('reset role'); for (const f of LATE) await run(f);
// (Furrowfield's own migration, the first, clears every zone's cliffs: rerun below, it is judged by its own zone only)
const wallsIn = zones => zones.reduce((s, z) => s + buildZone(z).land.walls.length, 0), rows = async zones => (await db.query('select count(*)::int n from aotd.terrain_box where cliff and zone = any($1)', [zones])).rows[0].n;
for (const z of Object.keys(LAND)) assert.equal(await rows([z]), wallsIn([z]), z + ': all migrations in order'); assert.equal((await db.query('select count(*)::int n from aotd.terrain_box where cliff')).rows[0].n, wallsIn(Object.keys(LAND)));
console.log('PASS', wallsIn(Object.keys(LAND)), 'cliff walls in', Object.keys(LAND).length, 'zones after all migrations in order'); await db.exec('set role authenticated');
for (const zone of ZS) {
const Z = buildZone(zone), walls = Z.land.walls.filter(w => w.hw > 2.5), own = LAND_MIGRATIONS.findLast(b => b.zones.includes(zone)), CLIFFS = path.basename(own.file); await root(`delete from aotd.terrain_box where cliff and zone='${zone}'`);
const put = (x, z) => root(`update aotd.characters set zone='${zone}',pos_x=${x},pos_z=${z} where id='${id}'`).then(() => root(`delete from aotd.field_motion where id='${id}'`));

// 1. before and after: the one who saved his game where a cliff now stands, and his body
let moved = 0; await db.exec('reset role');
for (const w of walls.slice(0, 4)) {
  await db.query('update aotd.characters set zone=$1,pos_x=$2,pos_z=$3 where id=$4', [zone, w.x, w.z, id]); await db.query('delete from aotd.corpses'); await db.exec('set session_replication_role=replica'); await db.query('insert into aotd.corpses(server_id,victim_id,pos_x,pos_y,pos_z,zone) values ($1,$2,$3,0,$4,$5)', [server.id, id, w.x, w.z, zone]); await db.exec('set session_replication_role=origin');      // (a body without a death: past the triggers)
  await run(CLIFFS); const a = (await db.query('select pos_x x,pos_z z from aotd.characters where id=$1 union all select pos_x,pos_z from aotd.corpses', [id])).rows;
  assert.equal(a.length, 2); for (const p of a) { assert.ok(await one('select aotd.walk_clear($1,$2,$3,$2,$3)', zone, p.x, p.z), 'free to go'); assert.ok(Math.hypot(p.x - w.x, p.z - w.z) < 6, 'beside it'); moved++; }
}
await db.exec('reset role'); const n = await rows(own.zones); assert.equal(n, wallsIn(own.zones));
const free = await one('select pos_x from aotd.characters where id=$1', id); await run(CLIFFS); assert.equal(await rows(own.zones), n, 'twice is once'); assert.equal(await one('select pos_x from aotd.characters where id=$1', id), free, 'who stands well stays');
console.log('PASS', moved, 'moved out of', n, 'cliff walls:', zone);

// 2. straight through one: refused, on foot and in sight
let crossed = 0; for (const w of walls.slice(0, 80)) { const s = Math.sin(w.rot) * 1.9, c = Math.cos(w.rot) * 1.9, q = [zone, w.x + s, w.z + c, w.x - s, w.z - c]; if (!await one('select aotd.walk_clear($1,$2,$3,$2,$3)', ...q.slice(0, 3))) continue; assert.equal(await one('select aotd.walk_clear($1,$2,$3,$4,$5)', ...q), false); assert.equal(await one('select aotd.field_clear($1,$2,$3,$4,$5)', ...q), false); crossed++; }
assert.ok(crossed > 40); await db.exec('set role authenticated'); console.log('PASS', crossed, 'cliffs stop a body and a look on the server');

// 3. the real game, pushing along and into cliffs from both sides: the server takes every step of it
const G = createGame({ seed: 11 }); await G.start({ name: 'Alice', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); G.popup = null; const real = Date.now; let clock = real(); Date.now = () => clock;
let sent = 0, open = 0; const refused = [];
const net = { selfId: () => 1, onCombatHint: () => () => {}, fieldCombat: async () => ({ status: 'idle' }), async markField(zone, x, z, warned, move, bends) { open++; sent++; try { const r = await one('select aotd.field_path($1,$2,$3,$4,$5,$6,$7::jsonb)', id, zone, x, z, warned, move || null, JSON.stringify(bends || [])); if (r.ok === false) refused.push({ x, z, bends, r }); return r; } finally { open--; } } };
const idle = async () => { do await new Promise(r => setImmediate(r)); while (open); await new Promise(r => setImmediate(r)); };
for (const w of walls.filter((_, i) => i % 9 === 0).slice(0, 26)) for (const side of [1, -1]) {
  const s = Math.sin(w.rot) * side, c = Math.cos(w.rot) * side, x = w.x + s * 3, z = w.z + c * 3; G.enter('field', { zone, at: [x, z] }); if (Math.hypot(G.hero.x - x, G.hero.z - z) > 0.1) continue; G.stream = null; G.world.ents = G.world.ents.filter(e => e === G.hero);
  await put(x, z); const S = connectField(G, net, () => ({ update() {}, tick() {} }), { ready: () => true, warn() {}, onFight() {} });
  for (let i = 0; i < 60; i++) { const a = i < 30 ? 0.5 : -0.9; [G.input.dx, G.input.dz] = [-s * Math.cos(a) - c * Math.sin(a), -c * Math.cos(a) + s * Math.sin(a)]; G.step(1 / 30); clock += 1000 / 30; await root(`update aotd.field_motion set at_time=at_time-interval '33 milliseconds'`); S.tick(); if (i % 3 === 0) await idle(); }
  [G.input.dx, G.input.dz] = [0, 0]; await idle(); clock += 400; S.tick(); await idle(); S.stop(); assert.ok((G.hero.x - w.x) * s + (G.hero.z - w.z) * c > 1.2 || Math.hypot(G.hero.x - w.x, G.hero.z - w.z) > w.hw, 'never through');
}
assert.deepEqual(refused, []); assert.ok(sent > 100); Date.now = real; console.log('PASS', sent, 'positions sent along cliffs, none refused:', zone);

// 4. and jumping into them, again and again, from both sides (js/leap.js): every leap is taken, he is where the server has him, and no tall one is climbed
{
  Object.defineProperty(G.perch, 'fixed', { get: () => true, set() {}, configurable: true });      // as on a PvP server: the zone's own rocks are not climbed
  Date.now = () => clock; sent = 0; let downs = 0, ups = 0; const L = Z.land, rise = e => { const x = (e.ax + e.bx) / 2, z = (e.az + e.bz) / 2; return L.at(x - e.nx * 0.25, z - e.nz * 0.25) - L.at(x + e.nx * 0.25, z + e.nz * 0.25); };
  const es = L.edges.filter(e => Math.min(e.ha, e.hb) > 0.3), pick = [...es.filter(e => rise(e) < 1.2).slice(0, 30), ...es.filter((_, i) => i % Math.ceil(es.length / 30) === 0)];
  for (const e of pick) for (const side of [1, -1]) {
    const x = (e.ax + e.bx) / 2 + e.nx * 3 * side, z = (e.az + e.bz) / 2 + e.nz * 3 * side, s = e.nx * side, c = e.nz * side; G.enter('field', { zone, at: [x, z] }); if (Math.hypot(G.hero.x - x, G.hero.z - z) > 0.1) continue; G.stream = null; for (let i = G.world.ents.length; i--;) if (G.world.ents[i] !== G.hero) G.world.ents.splice(i, 1);
    await put(x, z); const S = connectField(G, net, () => ({ update() {}, tick() {} }), { ready: () => true, warn() {}, onFight() {} }); let was = false;
    for (let i = 0; i < 150; i++) { const back = Math.floor(i / 75) % 2 ? -1 : 1; [G.input.dx, G.input.dz] = [-s * back, -c * back]; if (i > 5) G.jump(); const y = L.at(G.hero.x, G.hero.z); G.step(1 / 30); if (G.leap.live && !was) L.at(G.leap.to.x, G.leap.to.z) < y ? downs++ : ups++; was = G.leap.live; clock += 1000 / 30; await root(`update aotd.field_motion set at_time=at_time-interval '33 milliseconds'`); S.tick(); if (i % 3 === 0) await idle(); }
    [G.input.dx, G.input.dz] = [0, 0]; for (let i = 0; i < 60; i++) G.step(1 / 30); await idle(); clock += 400; S.tick(); await idle(); clock += 400; S.tick(); await idle(); S.stop();
    const at = (await root(`select x,z from aotd.field_motion where id='${id}'`))[0]; assert.ok(Math.hypot(at.x - G.hero.x, at.z - G.hero.z) < 0.01, 'the two agree where he is'); assert.ok(G.world.canStand(G.hero.x, G.hero.z));
  }
  assert.deepEqual(refused, []); assert.ok(downs > 20); Date.now = real; console.log('PASS', downs, 'leaps down and', ups, 'up in', sent, 'positions, none refused:', zone);
}
}
await db.close(); process.exit(0);
