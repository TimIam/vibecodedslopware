// Disposable PostgreSQL tests. Set AOTD_PGLITE as in movement-check.mjs.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildZone, arrivalPoint } from '../js/zone.js';
import { ZONE, RACE } from '../js/world.js';
import { outdoorSurface } from '../js/nav.js';
import { checkTerrain, terrainRows } from './gen-field-terrain.mjs';

checkTerrain();
const { PGlite } = await import(process.env.AOTD_PGLITE
  ? pathToFileURL(path.join(process.env.AOTD_PGLITE,'dist','index.js')).href
  : '@electric-sql/pglite');
const db = new PGlite();
const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const one = async (sql, ...args) => Object.values((await db.query(sql, args)).rows[0] || {})[0];
const user = randomUUID();
let id;
const sql = (call,...args) => one('select aotd.' + call, id, ...args);
const move = (zone,x,z,points=[],skill=null) =>
  sql('field_path($1,$2,$3,$4,true,$5,$6)',zone,x,z,skill,points);
const place = async (zone,x,z,credit=8) => {
  await db.exec('reset role');
  await db.query('update aotd.characters set zone=$1,pos_x=$2,pos_z=$3 where id=$4',[zone,x,z,id]);
  await db.query(`update aotd.field_motion set zone=$1,x=$2,z=$3,credit=$4,
    at_time=clock_timestamp(),room_exit=null,dash_until=null where id=$5`,[zone,x,z,credit,id]);
  await db.exec('set role authenticated');
};
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  for (const file of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort())
    await db.exec(fs.readFileSync(path.join(dir,file),'utf8'));

  const roads = (await db.query('select * from aotd.field_roads')).rows;
  const {rocks,gates} = terrainRows();
  assert.equal(Number(await one('select count(*) from aotd.terrain')),rocks.length);
  assert.equal(Number(await one('select count(*) from aotd.terrain where aotd.walk_clear(zone,x,z,x,z)')),0);
  assert.equal(Number(await one('select count(*) from aotd.terrain where aotd.field_clear(zone,x,z,x,z)')),0);
  assert.equal(await one("select aotd.walk_clear('unknown',0,0,1,1)"),false);
  assert.equal(await one("select aotd.walk_clear('furrowfield',59.8,5,59.8,5)"),false);
  assert.equal(await one("select aotd.walk_clear('town',30.01,0,30.01,0)"),false);
  let seed=42, cases=0;
  const point=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32-.5);
  for (const zone of [...Object.keys(ZONE),'town']) {
    const town=zone==='town';
    const walls=rocks.filter(r=>r[0]===zone).map(([,x,z,r])=>({x,z,r}));
    const sx=town?30:60, sz=town?26:60;
    const bodies=outdoorSurface(walls,sx,sz,town?0:.4);
    const shots=outdoorSurface(walls,sx,sz);
    for(let i=0;i<18;i++) {
      const x=point()*2*sx,z=point()*2*sz, args=[x,z,x+point()*20,z+point()*20];
      const result=(await db.query(`select aotd.walk_clear($1,$2,$3,$4,$5) walk,
        aotd.field_clear($1,$2,$3,$4,$5) shot`, [zone,...args])).rows[0];
      assert.equal(result.walk,bodies(x,z) && bodies.clearLine(...args),zone+' '+args);
      assert.equal(result.shot,shots(x,z) && shots.clearLine(...args),zone+' '+args);
      cases++;
    }
  }
  console.log('PASS',rocks.length,'obstacles and',cases,'player/projectile segment comparisons');

  // One isolated guest for each race. An account has at most four characters.
  const home=[];
  for (const [i,race] of Object.values(RACE).entries()) {
    const uid = i===0 ? user : randomUUID();
    await db.exec('reset role');
    await one('insert into auth.users values ($1)',uid);
    await one("select set_config('request.jwt.claim.sub',$1,false)",uid);
    await db.exec('set role authenticated');
    const {server}=await one("select aotd.join_server('pvp')");
    const {character}=await one("select aotd.create_character($1,$2,$3,'bouncer')",server.id,'Walker'+String.fromCharCode(65+i),race.id);
    id=character.id;
    const s=await move(race.startZone,0,4);
    assert.ok(s.ok && !s.eligible && s.zone===race.startZone);
    home.push(id);
  }
  await one("select set_config('request.jwt.claim.sub',$1,false)",user);
  id=home[0];
  await assert.rejects(one('select * from aotd.terrain'),{code:'42501'});
  await assert.rejects(one("select aotd.field_clear('town',0,0,1,1)"),{code:'42501'});
  await assert.rejects(sql("apply_field_move($1,'town',0,2,false,null)"),{code:'42501'});
  for (const r of roads) {
    const start = r.origin==='town' ? [0,2] : arrivalPoint(buildZone(r.origin),null);
    await place(r.origin,...start);
    const at = r.destination==='town' ? [0,15.5] : arrivalPoint(buildZone(r.destination),r.origin);
    assert.ok((await move(r.destination,...at)).ok, r.origin+' to '+r.destination);
  }
  console.log('PASS all race spawns,',roads.length,'road crossings and internal permissions');

  // A narrow lamp at (10.70885,3.909...) sits between two clear points.
  const zone='furrowfield';
  await place(zone,9,4);
  assert.equal((await move(zone,10.71,3.91)).reason,'terrain');
  assert.equal((await sql("field_heartbeat($1,'furrowfield',12,4,true)")).reason,'terrain');
  assert.equal((await sql("field_move($1,'furrowfield',12,4,true,'respawn')")).reason,'terrain');
  assert.equal((await move(zone,12,4,[[10.71,3.91]])).reason,'terrain');
  assert.equal((await move(zone,12,4,[[10,null]])).reason,'terrain');
  assert.equal((await move(zone,12,4,[[10,3,0]])).reason,'terrain');
  assert.equal((await move(zone,12,4,Array(33).fill([10,3]))).reason,'terrain');
  assert.equal((await move(zone,12,4,[[5,2],[10,2]])).reason,'speed');
  assert.equal((await sql('load_character($1)')).character.pos[0],9);
  assert.ok((await move(zone,12,4,[[10,3],[11.5,3]])).ok);
  await db.exec("reset role; update aotd.characters set level=15; set role authenticated");
  await place(zone,8,4);
  assert.equal((await move(zone,20,4,[],'bum_rush')).reason,'terrain');
  assert.ok((await move(zone,20,2,[[9,2]],'bum_rush')).ok);
  await place(zone,1.42,11.8);
  assert.equal((await move(zone,0,4)).reason,'terrain');
  assert.ok((await move(zone,0,4,[],'respawn')).ok);
  await place(zone,1.42,11.8);
  assert.equal((await move(zone,0,4,[],'respawn')).ok,false);
  await place(zone,10.71,3.91);
  const correction=await move(zone,10.71,3.91);
  assert.deepEqual([correction.ok,correction.zone,correction.x,correction.z],[false,zone,0,4]);
  assert.ok((await move(zone,0,4)).ok);
  await place('town',0,-14);
  assert.ok((await move('town',0,2)).ok);
  await place('town',2,3.6);
  assert.equal((await move('town',6,3.6)).reason,'terrain');
  assert.ok((await move('town',6,3.6,[[2.6,1.8],[5.7,1.8]])).ok);
  console.log('PASS endpoint, sweep, invalid bends, detour budget, recovery, legacy calls and dash clipping');

  for (const [area,kind,x,z,tx,tz] of gates) {
    const start = area==='town' && kind==='shop' ? [tx,tz] : [x,z];
    await place(area,...start);
    assert.ok((await move(kind,0,0)).ok, 'enter '+area+' '+kind);
    assert.ok((await move(area,tx??x,tz??z)).ok, 'return '+area+' '+kind);
  }
  console.log('PASS',gates.length,'private room entrances and sanctioned returns');
} finally {
  await db.close();
}
