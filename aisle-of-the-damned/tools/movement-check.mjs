// Disposable SQL and movement checks. AOTD_PGLITE points to @electric-sql/pglite.
// Geometry comes from the generated world (tools/gen-field-terrain.mjs): a straight clear lane out of
// Furrowfield's safe plaza, and one in Brindlemarket from its spawn.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildZone, arrivalPoint } from '../js/zone.js';
import { ZONE } from '../js/world.js';
import { PLAZA_R, FIELD_HALF } from '../js/scale.js';
import { connectField } from '../js/field-session.js';
import { worldRows, surface } from './gen-field-terrain.mjs';

const { PGlite } = await import(process.env.AOTD_PGLITE
  ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href
  : '@electric-sql/pglite');
const rows = await worldRows();
const spawnOf = zone => rows.spawns.find(s => s[0] === zone).slice(1);
// Furrowfield: Q(r) on a ray from (0, 0) that is clear from inside the plaza to well outside it.
// X (the old test's x at the old plaza r 11) maps to Q(X + PLAZA_R - 11).
const field = surface(rows, 'furrowfield');
let ray;
for (let k = 0; k < 720 && !ray; k++) {
  const a = k * Math.PI / 360, q = r => [Math.cos(a) * r, Math.sin(a) * r];
  if (field.walk(...q(PLAZA_R - 12), ...q(PLAZA_R + 60))) ray = q;
}
assert.ok(ray, 'a clear lane out of the Furrowfield plaza');
const SHIFT = PLAZA_R - 11, Q = X => ray(X + SHIFT);
// Brindlemarket: T(X) along a clear 16 m lane from the spawn.
const town = surface(rows, 'town'), T0 = spawnOf('town');
let tdir;
for (let k = 0; k < 360 && !tdir; k++) {
  const a = k * Math.PI / 180, d = [Math.cos(a), Math.sin(a)];
  if (town.walk(...T0, T0[0] + d[0] * 16, T0[1] + d[1] * 16)) tdir = d;
}
assert.ok(tdir, 'a clear lane from the Brindlemarket spawn');
const T = X => [T0[0] + tdir[0] * X, T0[1] + tdir[1] * X];

const db = new PGlite();
const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const one = async (sql, ...args) => Object.values((await db.query(sql, args)).rows[0] || {})[0];
const users = [randomUUID(), randomUUID(), randomUUID()];
const chars = [];
async function as(i, call, ...args) {
  await one("select set_config('request.jwt.claim.sub',$1,false)", users[i]);
  return one('select aotd.' + call, ...args);
}
// move(i, X) walks to Q(X) in Furrowfield; with an explicit zone the coordinates are used as given.
const go = (i, x, z, zone, warned = true, ability = null) =>
  ability ? as(i, 'field_move($1,$2,$3,$4,$5,$6)', chars[i], zone, x, z, warned, ability)
    : as(i, 'field_heartbeat($1,$2,$3,$4,$5)', chars[i], zone, x, z, warned);
const move = (i, X, warned = true, ability = null) => go(i, ...Q(X), 'furrowfield', warned, ability);
const fixture = sql => db.exec('reset role; ' + sql + '; set role authenticated');
const wait = (seconds = 0.5) => fixture(`update aotd.field_motion set at_time=at_time-interval '${seconds} seconds'`);
const hit = () => as(0, "field_combat($1,'attack',$2)", chars[0], chars[1]);
const near = (p, q, d = 1e-9) => Math.hypot(p[0] - q[0], p[1] - q[1]) < d;
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  for (const file of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort())
    await db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));

  // Every road: the server's door and arrival anchors are zone.js exits and arrivalPoint (town: city.js).
  const roads = (await db.query('select * from aotd.field_roads')).rows;
  let count = 0;
  for (const origin of [...Object.keys(ZONE), 'town']) {
    const exits = origin === 'town' ? rows.roads.filter(r => r[0] === 'town').map(r => ({ to: r[1], x: r[2], z: r[3] })) : buildZone(origin).exits;
    for (const gate of exits) {
      const row = roads.find(r => r.origin === origin && r.destination === gate.to);
      const [x, z] = gate.to === 'town' ? rows.townArrival : arrivalPoint(buildZone(gate.to), origin);
      assert.ok(row && Math.hypot(x - row.x, z - row.z, gate.x - row.door_x, gate.z - row.door_z) < .001, origin + ' to ' + gate.to);
      count++;
    }
  }
  assert.equal(roads.length, count);
  console.log('PASS all', count, 'roads, gate and destination anchors match zone.js and city.js');
  for (const id of users) await one('insert into auth.users values ($1)', id);
  await db.exec('set role authenticated');
  for (const [i, name] of ['Alice', 'Bob', 'Carol'].entries()) {
    const { server } = await as(i, 'join_server($1)', i === 2 ? 'pve' : 'pvp');
    const { character } = await as(i, 'create_character($1,$2,$3,$4)', server.id, name, 'hearthfolk', 'bouncer');
    chars.push(character.id);
  }
  const [A, B, C] = chars;
  const S = spawnOf('furrowfield');
  await assert.rejects(one('select * from aotd.field_motion'), { code: '42501' });
  await assert.rejects(as(0, "seat_heartbeat($1,50,0,0,'furrowfield')", A), { code: '42501' });
  await assert.rejects(as(0, "register_field($1,'furrowfield',50,0,true)", A), { code: '42501' });
  await assert.rejects(as(0, "field_heartbeat($1,'furrowfield',50,0,true)", B), { code: 'PT403' });
  await assert.rejects(as(0, "field_path($1,'furrowfield',0,4,false,null,'[]')", B), { code: 'PT403' });
  assert.equal(await one("select has_function_privilege('anon','aotd.field_path(uuid,text,float8,float8,boolean,text,jsonb,text)','execute')"), false);
  await as(2, "heartbeat($1,50,0,0,'furrowfield')", C);
  assert.equal((await as(2, 'load_character($1)', C)).character.pos[0], 50);
  assert.equal((await move(2, 42)).eligible, false);
  // A first move far from the spawn is corrected to the zone's spawn.
  const correction = await move(0, 48);
  assert.equal(correction.ok, false);
  assert.deepEqual([correction.x, correction.z], S);
  assert.equal((await go(0, ...S, 'furrowfield')).eligible, false);
  assert.equal((await go(1, ...S, 'furrowfield')).eligible, false);
  // Both onto the lane, inside the plaza.
  await fixture(`update aotd.field_motion set x=${Q(0)[0]}, z=${Q(0)[1]}, credit=3, at_time=clock_timestamp() where id in ('${A}','${B}');
    update aotd.characters set pos_x=${Q(0)[0]}, pos_z=${Q(0)[1]} where id in ('${A}','${B}')`);
  assert.equal((await go(0, 42, 2, 'the_endcap')).reason, 'road');
  assert.equal((await go(0, FIELD_HALF + 10, 1, 'furrowfield')).reason, 'bounds');
  await wait(.3);
  assert.equal((await move(0, 2)).ok, true);
  await fixture('update aotd.field_motion set at_time=clock_timestamp()');      // a busy machine must not earn the step
  assert.equal((await move(0, 8)).ok, false);
  await wait(5000);
  assert.equal((await move(0, 18)).ok, false);
  await as(0, "heartbeat($1,50,0,0,'the_endcap')", A);
  const pos = (await as(0, 'load_character($1)', A)).character.pos;
  assert.ok(near([pos[0], pos[2]], Q(2)), 'a PvP heartbeat cannot move anyone');
  await as(0, 'leave_server()');
  await as(0, "join_server('pvp')");
  await as(0, "heartbeat($1,55,0,0,'the_endcap')", A);
  assert.equal((await move(0, 32)).ok, false);
  assert.equal((await move(0, 2)).ok, true);
  console.log(`PASS isolated permissions, PvE compatibility, spawns, burst budget, stale sessions, legacy packets and reconnect (lane at ${Q(0).map(v => v.toFixed(1))})`);

  for (let step = 1; step <= 5; step++) {
    await wait();
    assert.equal((await move(0, 2 + 3 * step)).ok, true);
    assert.equal((await move(1, 3 * step)).ok, true);
  }
  assert.equal((await move(0, 18)).eligible, true, 'outside the r ' + PLAZA_R + ' plaza is open field');
  assert.equal((await go(0, 0, 0, 'town', false)).ok, false);
  assert.equal((await move(0, 18, false)).ok, false);
  await wait(4);
  await assert.rejects(hit(), { code: 'PT409' });
  await move(0, 18); await move(1, 15);
  assert.equal((await hit()).status, 'active');
  assert.equal((await go(0, ...S, 'furrowfield', false, 'respawn')).ok, false);
  const [x, z] = arrivalPoint(buildZone('millbrook_downs'), 'furrowfield');
  assert.equal((await go(0, x, z, 'millbrook_downs')).ok, false);
  // Walk back over the plaza boundary: entering sanctuary ends the travel lock.
  await wait();
  assert.equal((await move(0, 12)).eligible, true);
  await wait();
  assert.equal((await move(0, 9, false)).eligible, false);
  await wait();
  assert.equal((await move(0, 12)).eligible, true);
  assert.equal((await as(0, "field_combat($1,'poll')", A)).status, 'idle');
  assert.equal((await go(0, 0, 0, 'millbrook_downs')).ok, false);
  assert.equal((await go(0, x, z, 'millbrook_downs')).ok, true);
  const wood = arrivalPoint(buildZone('middling_wood'), 'millbrook_downs');
  assert.equal((await go(0, ...wood, 'middling_wood')).ok, true);
  assert.equal((await go(0, ...rows.townArrival, 'town', false)).ok, true);
  assert.equal((await go(0, 0, 0, 'furrowfield')).ok, false);
  assert.equal((await go(0, ...arrivalPoint(buildZone('middling_wood'), 'town'), 'middling_wood')).ok, true);
  await fixture(`update aotd.characters set level=9 where id='${B}'`);
  assert.equal((await move(1, 33, true, 'bum_rush')).ok, false);
  await fixture(`update aotd.characters set level=10 where id='${B}'`);
  assert.equal((await move(1, 33, true, 'bum_rush')).ok, true);
  assert.equal((await move(1, 51, true, 'bum_rush')).ok, false);
  await fixture(`update aotd.characters set last_killed_at=now() where id='${B}'`);
  assert.equal((await go(1, ...T(0), 'town', false)).ok, true, 'a PvP death returns to the town spawn');
  console.log('PASS legal running, fresh combat, escape restrictions, adjacent travel, class dash cooldown, death return');
  const rock = (X, action) => go(1, ...T(X), 'town', false, 'rock_' + action);
  await fixture("update aotd.field_players set combat_at=null");
  assert.equal((await rock(0, 'set0')).ok, false);
  await fixture(`insert into aotd.items(owner_id,kind,base,rarity,name,container)
    values ('${B}','gear','trinket','legendary','Pocket Rock, Other Pocket Rock','equip')`);
  assert.equal((await rock(0, 'set0')).ok, true);
  await wait(1);
  assert.equal((await go(1, ...T(7), 'town', false)).ok, true);
  await wait(1);
  assert.equal((await rock(15, 'set1')).ok, true);
  assert.equal((await rock(15, 'start1')).ok, true);
  assert.equal((await rock(0, 'jump')).ok, false);
  await fixture(`update aotd.field_motion set path=jsonb_set(path,'{start}',to_jsonb(now()-interval '6 seconds'))
    where id='${B}'`);
  assert.equal((await rock(7, 'jump')).ok, false);
  assert.equal((await rock(0, 'jump')).ok, true);
  assert.equal((await rock(0, 'start0')).ok, false);
  console.log('PASS Pocket Rocks require equipment, channel time, exact anchor and cooldown');

  // Saves from before the scale-up were converted once; running the conversion again changes nothing.
  await db.exec('reset role');
  assert.equal((await one('select aotd.massive_world_convert()')).skipped, true);
  await db.exec('set role authenticated');
  console.log('PASS the old-size conversion runs once');
} finally {
  await db.close();
}

// An invalid position must be reconciled, never used for a follow-up attack.
globalThis.document = { hidden: false };
const G = { mode: 'field', zone: buildZone('furrowfield'), zoneId: 'furrowfield', world: { t: 0 }, hero: { x: 33 + SHIFT, z: 4 }, say() {}, others: [] };
const net = { selfId: () => 1, onCombatHint: () => () => {}, fieldCombat: async () => ({ status: 'idle' }),
  markField: async () => ({ ok: false, zone: 'furrowfield', x: 0, z: 4, reason: 'speed' }) };
const client = connectField(G, net, () => ({ update() {}, tick() {} }), { ready: () => true, warn() {}, onFight() {} });
try {
  client.tick();
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(G.hero.x, 0);
  assert.equal(client.dangerous, false);
  console.log('PASS rejected movement reconciles to the last accepted position');
} finally { client.stop(); }

let polls = 0, rejectMove, send;
G.hero.x = 18 + SHIFT;
net.fieldCombat = async action => {
  assert.equal(action, 'poll', 'a failed move must block any queued attack');
  polls++;
  return { status: 'idle' };
};
net.markField = async () => ({ ok: true, eligible: true });
const session = connectField(G, net, (_, api) => {
  send = api.send;
  return { update() {}, tick() {} };
}, { ready: () => true, warn() {}, onFight() {} });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  session.tick();
  await pause(380);
  assert.equal(session.dangerous, true);
  const before = polls;
  G.hero.x++;
  net.markField = () => new Promise((_, reject) => { rejectMove = reject; });
  session.tick();
  const attack = send('attack', { target: 2 });
  rejectMove(new Error('lost packet'));
  await assert.rejects(attack, /Position sync/);
  assert.equal(session.dangerous, false);
  await pause(1020);
  net.markField = async () => ({ ok: true, eligible: true });
  session.tick();
  await pause(30);
  assert.equal(session.dangerous, true);
  assert.ok(polls > before);
  console.log('PASS failed movement blocks attacks, resync restarts polling');
} finally { session.stop(); }
