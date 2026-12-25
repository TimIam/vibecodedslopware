// Replay both directions of every class matchup on disposable PostgreSQL.
// No network. Give this isolated database a controllable match clock so a
// ten-second exchange doesn't require ten real seconds per matchup.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { KITS } from '../js/field-kits.js';

const { PGlite } = await import(process.env.AOTD_PGLITE
  ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href
  : '@electric-sql/pglite');
const engine = fileURLToPath(new URL('./field-balance.mjs', import.meta.url));
const bouts = execFileSync(process.execPath, [engine, '--trace'], {
  encoding:'utf8', maxBuffer:16*1024*1024, timeout:30000,
}).trim().split(/\r?\n/).map(line => JSON.parse(line));
const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const db = new PGlite();
const one = async (sql,...args) => (await db.query('select ' + sql + ' as result', args)).rows[0].result;
const chars = {}, actions = new Set(), zones = new Set(), seen = new Set();
let total = 0, positions = 0;
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function public.match_time() returns timestamptz language sql stable as $$
      select now()+coalesce(nullif(current_setting('qa.elapsed',true),''),'0')::float8*interval '1 second' $$;`);
  for (const file of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort()) {
    const sql = fs.readFileSync(path.join(dir,file),'utf8');
    await db.exec(sql.replaceAll('clock_timestamp()', 'public.match_time()'));
  }
  for (const cls of Object.keys(KITS)) {
    const user = randomUUID();
    await db.query('insert into auth.users values ($1)',[user]);
    await one("set_config('request.jwt.claim.sub',$1,false)",user);
    const {server} = await one("aotd.join_server('pvp')");
    const {character} = await one("aotd.create_character($1,$2,'hearthfolk',$3)",server.id,cls.replace('_',''),cls);
    chars[cls] = {id:character.id,user};
  }
  for (const {first,second,zone,steps,winner} of bouts) {
    const players = [chars[first],chars[second]];
    const label = first+' vs '+second+' in '+zone;
    zones.add(zone);
    seen.add(first+'-'+second);
    await db.exec('begin');
    const start = steps[0].pos;
    for (const [j,p] of players.entries()) await db.query(
      'update aotd.characters set zone=$1,pos_x=$2,pos_z=$3 where id=$4',
      [zone,start[2*j],start[2*j+1],p.id]);
    await db.exec('set local role authenticated');
    const paths = [[],[]];
    let result, last = 0;
    for (const {t,pos,actor,action,damage,heal} of steps) {
      if (!action && t-last<.6) {
        paths[0].push(pos.slice(0,2)); paths[1].push(pos.slice(2)); continue;
      }
      last=t;
      await one("set_config('qa.elapsed',$1,true)",String(t));
      for (const j of [1-actor,actor]) {
        const p=players[j];
        await one("set_config('request.jwt.claim.sub',$1,true)",p.user);
        const r=await one('aotd.field_path($1,$2,$3,$4,true,null,$5::jsonb)',
          p.id,zone,pos[2*j],pos[2*j+1],JSON.stringify(paths[j]));
        assert.ok(r.ok && r.eligible, label+' at '+t+' '+JSON.stringify(r));
        paths[j].length=0;
        positions++;
      }
      if (!action) continue;
      const me=players[actor], opponent=players[1-actor];
      try {
        result=await one('aotd.field_combat($1,$2,$3)',me.id,action,opponent.id);
      } catch(e) { throw Error([label,t,action,e.message].join(' ')); }
      assert.equal(result.last.damage,damage,label+' '+action);
      assert.equal(result.last.heal,heal,label+' '+action);
      actions.add((actor ? second : first)+'/'+result.last.action);
      total++;
    }
    assert.equal(result.status,'ended',label);
    assert.equal(result.winner,chars[winner].id,label);
    await db.exec('rollback');
  }
  assert.equal(seen.size,90);
  assert.equal(zones.size,30);
  assert.equal(actions.size,40);
  console.log('PASS all 45 matchups both ways,',zones.size,'zones,',actions.size,'class actions,',
    total,'casts,',positions,'position checks. Damage, healing and winners match PostgreSQL.');
} finally { await db.close(); }
