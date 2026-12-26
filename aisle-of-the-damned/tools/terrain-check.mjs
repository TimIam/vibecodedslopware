// Disposable PostgreSQL tests of the server's terrain against the client's (js/nav.js outdoorSurface), on the
// generated world (tools/gen-field-terrain.mjs). AOTD_PGLITE = path to the @electric-sql/pglite package folder
// (or have it installed where node can import it).
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RACE, ZONE } from '../js/world.js';
import { FIELD_HALF, TOWN_HALF } from '../js/scale.js';
import { checkTerrain, worldRows, surface, bounds } from './gen-field-terrain.mjs';
import { siegeWorld } from './gen-siege-sql.mjs';

await checkTerrain();
const rows = await worldRows();
{ const w = siegeWorld(); rows.rocks = [...rows.rocks, ...w.circles]; rows.boxes = [...rows.boxes, ...w.boxes]; rows.gates = [...rows.gates, ...w.gates]; }      // the siege zones' own migration
const { PGlite } = await import(process.env.AOTD_PGLITE
  ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href
  : '@electric-sql/pglite');
const db = new PGlite();
const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const one = async (sql, ...args) => Object.values((await db.query(sql, args)).rows[0] || {})[0];
const user = randomUUID();
let id;
const sql = (call, ...args) => one('select aotd.' + call, id, ...args);
const move = (zone, x, z, points = [], skill = null, gate = null) =>
  sql('field_path($1,$2,$3,$4,true,$5,$6,$7)', zone, x, z, skill, JSON.stringify(points), gate);
const place = async (zone, x, z, credit = 8) => {
  await db.exec('reset role');
  await db.query('update aotd.characters set zone=$1,pos_x=$2,pos_z=$3 where id=$4', [zone, x, z, id]);
  await db.query(`update aotd.field_motion set zone=$1,x=$2,z=$3,credit=$4,
    at_time=clock_timestamp(),room_exit=null,dash_until=null,respawn_until=null where id=$5`, [zone, x, z, credit, id]);
  await db.exec('set role authenticated');
};
const surf = {}, S = zone => (surf[zone] ||= surface(rows, zone));
const spawnOf = zone => rows.spawns.find(s => s[0] === zone).slice(1);
let seed = 42;
const rnd = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2 ** 32);
const hyp = Math.hypot;
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  for (const file of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort())
    await db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));

  // ---- shapes and bounds ---------------------------------------------------------------------------
  assert.equal(Number(await one('select count(*) from aotd.terrain')), rows.rocks.length);
  assert.equal(Number(await one('select count(*) from aotd.terrain_box')), rows.boxes.length);
  assert.equal(Number(await one('select count(*) from aotd.room_gates')), rows.gates.length);
  assert.equal(Number(await one('select count(*) from aotd.terrain where not low and (aotd.walk_clear(zone,x,z,x,z) or aotd.field_clear(zone,x,z,x,z))')), 0);
  assert.equal(Number(await one('select count(*) from aotd.terrain_box where not low and (aotd.walk_clear(zone,x,z,x,z) or aotd.field_clear(zone,x,z,x,z))')), 0);
  assert.equal(await one("select aotd.walk_clear('unknown',0,0,1,1)"), false);
  assert.deepEqual((await one("select aotd.zone_bounds('town')")), TOWN_HALF);
  assert.deepEqual((await one("select aotd.zone_bounds('furrowfield')")), [FIELD_HALF, FIELD_HALF]);
  assert.equal(await one('select aotd.walk_clear($1,$2,0,$2,0)', 'furrowfield', FIELD_HALF - 0.2), false);
  assert.equal(await one('select aotd.walk_clear($1,$2,0,$2,0)', 'town', TOWN_HALF[0] + 0.01), false);
  console.log('PASS', rows.rocks.length, 'circles,', rows.boxes.length, 'boxes and', rows.gates.length, 'doors loaded; every centre is solid; bounds at', FIELD_HALF, 'and', TOWN_HALF.join('x'));

  // ---- SQL against nav.js: random segments, and segments that graze a random obstacle ----------------
  let cases = 0, grazes = 0;
  const shapes = zone => [...rows.rocks.filter(r => r[0] === zone).map(([, x, z, r]) => ({ x, z, e: r })),
    ...rows.boxes.filter(r => r[0] === zone).map(([, x, z, hw, hd]) => ({ x, z, e: hyp(hw, hd) }))];
  for (const zone of [...Object.keys(ZONE), 'town']) {
    const [hx, hz] = bounds(zone), list = shapes(zone);
    const segs = [];
    for (let i = 0; i < 12; i++) {
      const x = (rnd() * 2 - 1) * hx, z = (rnd() * 2 - 1) * hz;
      segs.push([x, z, x + (rnd() - .5) * 20, z + (rnd() - .5) * 20]);
    }
    for (let i = 0; i < 24 && list.length; i++) {
      const o = list[Math.floor(rnd() * list.length)], a = rnd() * 6.283, d = o.e + 0.2 + rnd() * 2.5;
      const x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, b = a + Math.PI / 2 + (rnd() - .5);
      segs.push([x, z, x + Math.cos(b) * 6, z + Math.sin(b) * 6]);
    }
    for (const args of segs) {
      const r = (await db.query(`select aotd.walk_clear($1,$2,$3,$4,$5) walk, aotd.field_clear($1,$2,$3,$4,$5) shot`, [zone, ...args])).rows[0];
      assert.equal(r.walk, S(zone).walk(...args), `walk ${zone} ${args}`);
      assert.equal(r.shot, S(zone).shot(...args), `shot ${zone} ${args}`);
      cases++; if (!r.walk) grazes++;
    }
  }
  console.log('PASS', cases, 'segment comparisons with nav.js in', Object.keys(ZONE).length + 1, 'zones,', grazes, 'of them blocked');

  // ---- precision far from the origin: tangency at 600 m (float4 would be 6e-5 coarse here) ---------------
  {
    const zone = 'the_endcap', cx = 600.123456789, cz = -600.987654321, r = 1.5, b = { x: 611.5, z: -611.25, hw: 2.25, hd: 1.75, rot: 0.6 };
    await db.exec('reset role');
    await db.query('insert into aotd.terrain values ($1,$2,$3,$4)', [zone, cx, cz, r]);
    await db.query('insert into aotd.terrain_box (zone,x,z,hw,hd,rot) values ($1,$2,$3,$4,$5,$6)', [zone, b.x, b.z, b.hw, b.hd, b.rot]);
    const extra = { ...rows, rocks: [...rows.rocks, [zone, cx, cz, r]], boxes: [...rows.boxes, [zone, b.x, b.z, b.hw, b.hd, b.rot]] };
    const ref = surface(extra, zone);
    let n = 0;
    for (const gap of [-2e-3, -2e-4, -1e-4, -5e-5, 0, 5e-5, 1e-4, 1e-3]) {
      // passes beside the circle at distance r + 0.4 + gap (walk) and r + gap (shot)
      for (const [pad, kind] of [[0.4, 'walk'], [0, 'shot']]) {
        const zz = cz + r + pad + gap;
        const args = [cx - 3, zz, cx + 3, zz];
        const got = await one(`select aotd.${kind === 'walk' ? 'walk' : 'field'}_clear($1,$2,$3,$4,$5)`, zone, ...args);
        assert.equal(got, ref[kind](...args), `${kind} circle gap ${gap}`);
        if (gap >= 5e-5) assert.equal(got, true, `${kind} clear just outside at 600 m (gap ${gap})`);
        if (gap <= -2e-4) assert.equal(got, false, `${kind} blocked just inside at 600 m (gap ${gap})`);
        // and beside the box's local +z face
        const c = Math.cos(b.rot), s = Math.sin(b.rot), off = b.hd + pad + gap;
        const p = (lx, lz) => [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
        const bargs = [...p(-1, off), ...p(1, off)];
        const bgot = await one(`select aotd.${kind === 'walk' ? 'walk' : 'field'}_clear($1,$2,$3,$4,$5)`, zone, ...bargs);
        assert.equal(bgot, ref[kind](...bargs), `${kind} box gap ${gap}`);
        if (gap >= 1e-3) assert.equal(bgot, true, `${kind} box clear outside (gap ${gap})`);
        if (gap <= -2e-3) assert.equal(bgot, false, `${kind} box blocked inside (gap ${gap})`);
        n += 2;
      }
    }
    // the corner of a rounded box: clear diagonally past the corner further than pad, blocked closer
    const c = Math.cos(b.rot), s = Math.sin(b.rot), w = (lx, lz) => [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
    const dgl = 0.4 / Math.SQRT2;
    for (const [k, want] of [[1.01, true], [0.95, false]]) {
      const pt = w(b.hw + dgl * k, b.hd + dgl * k);
      assert.equal(await one('select aotd.walk_clear($1,$2,$3,$2,$3)', zone, ...pt), want, 'rounded corner ' + k);
      assert.equal(want, ref.walk(...pt, ...pt));
    }
    await db.exec('reset role; delete from aotd.terrain where x = 600.123456789; delete from aotd.terrain_box where x = 611.5');
    console.log('PASS', n + 2, 'tangency checks at 600 m (circle, box face, rounded corner) agree with nav.js');
  }

  // ---- one isolated guest per race: spawns, then every road and internal permissions --------------------
  const home = [];
  for (const [i, race] of Object.values(RACE).entries()) {
    const uid = i === 0 ? user : randomUUID();
    await db.exec('reset role');
    await one('insert into auth.users values ($1)', uid);
    await one("select set_config('request.jwt.claim.sub',$1,false)", uid);
    await db.exec('set role authenticated');
    const { server } = await one("select aotd.join_server('pvp')");
    const { character } = await one("select aotd.create_character($1,$2,$3,'bouncer')", server.id, 'Walker' + String.fromCharCode(65 + i), race.id);
    id = character.id;
    const [sx, sz] = spawnOf(race.startZone);
    const s = await move(race.startZone, sx, sz);
    assert.ok(s.ok && !s.eligible && s.zone === race.startZone, race.id + ' spawn ' + JSON.stringify(s));
    home.push(id);
  }
  await one("select set_config('request.jwt.claim.sub',$1,false)", user);
  id = home[0];
  await assert.rejects(one('select * from aotd.terrain'), { code: '42501' });
  await assert.rejects(one('select * from aotd.terrain_box'), { code: '42501' });
  await assert.rejects(one("select aotd.field_clear('town',0,0,1,1)"), { code: '42501' });
  await assert.rejects(sql("apply_field_move($1,'town',0,2,false,null)"), { code: '42501' });
  for (const [origin, destination, , , ax, az] of rows.roads) {
    await place(origin, ...(origin === 'town' ? spawnOf('town') : spawnOf(origin)));
    assert.ok((await move(destination, ax, az)).ok, origin + ' to ' + destination);
  }
  console.log('PASS all race spawns,', rows.roads.length, 'road crossings and internal permissions');

  // ---- sweeps around one small obstacle: endpoint, bends, invalid bends, detour budget, dash clipping ----
  {
    const zone = 'furrowfield', f = S(zone);
    let pick;
    for (const [z0, x, z, r] of rows.rocks) {
      if (z0 !== zone || r > 0.7 || hyp(x, z) < 40) continue;
      const g = r + 1.2, P1 = [x - g - 0.3, z], P2 = [x + g + 0.3, z], D1 = [P1[0], z + g], D2 = [P2[0], z + g];
      const back = [P1[0] - 3.5, z], T = [D2[0] + 8, D2[1]];
      const ok = (a, b) => f.walk(...a, ...b);
      if (ok(P1, P1) && ok(P2, P2) && !ok(P1, P2) && ok(P1, D1) && ok(D1, D2) && ok(D2, P2) && ok(P1, back) && ok(D2, T)
        && !ok(P1, [P1[0] + 12, z]) && hyp(P2[0] - P1[0], 0) + 2 * g < 7.9) { pick = { x, z, r, P1, P2, D1, D2, back, T }; break; }
    }
    assert.ok(pick, 'found a small obstacle with room around it');
    const { P1, P2, D1, D2, back, T } = pick;
    await place(zone, ...P1);
    assert.equal((await move(zone, pick.x, pick.z)).reason, 'terrain');
    assert.equal((await sql("field_heartbeat($1,'furrowfield',$2,$3,true)", ...P2)).reason, 'terrain');
    assert.equal((await sql("field_move($1,'furrowfield',$2,$3,true,'respawn')", ...P2)).reason, 'terrain');
    assert.equal((await move(zone, ...P2, [[pick.x, pick.z]])).reason, 'terrain');
    assert.equal((await move(zone, ...P2, [[P1[0], null]])).reason, 'terrain');
    assert.equal((await move(zone, ...P2, [[...D1, 0]])).reason, 'terrain');
    assert.equal((await move(zone, ...P2, Array(33).fill(D1))).reason, 'terrain');
    assert.equal((await move(zone, ...P2, [back, P1, D1, D2])).reason, 'speed');
    assert.deepEqual((await sql('load_character($1)')).character.pos.filter((_, i) => i !== 1), P1);
    assert.ok((await move(zone, ...P2, [D1, D2])).ok);
    await db.exec("reset role; update aotd.characters set level=15; set role authenticated");
    await place(zone, ...P1);
    assert.equal((await move(zone, P1[0] + 12, P1[1], [], 'bum_rush')).reason, 'terrain');
    assert.ok((await move(zone, ...T, [D1, D2], 'bum_rush')).ok);
    // a point inside the obstacle resolves to the zone's spawn; a correction never leaves anyone in a wall
    await place(zone, pick.x, pick.z);
    const sp = spawnOf(zone);
    const correction = await move(zone, pick.x, pick.z);
    assert.deepEqual([correction.ok, correction.zone, correction.x, correction.z], [false, zone, ...sp]);
    assert.ok((await move(zone, ...sp)).ok);
    console.log(`PASS endpoint, sweep, invalid bends, detour budget, recovery and dash clipping around the r ${pick.r.toFixed(2)} obstacle at ${pick.x.toFixed(1)},${pick.z.toFixed(1)}`);
  }

  // ---- swimming (20261225140000_aotd_swimming.sql): a river and a lake can be crossed at a swimmer's pace, a house in the
  // same zone cannot, nor can the edge of the world, not even where a river runs out of it
  {
    const { buildZone } = await import('../js/zone.js'), hero = home[0], hop = 2.4;
    await db.exec('reset role'); await one("select set_config('request.jwt.claim.sub',$1,false)", user); id = hero; await db.exec('set role authenticated');
    let rivers = 0, lakes = 0;
    for (const zone of ['furrowfield', 'mycelmere_bog', 'middling_wood', 'tidewick_reef', 'markdown_mire']) {
      const f = buildZone(zone), w = f.water, s = S(zone);
      const cross = async (a, b) => {
        const l = hyp(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / hop);
        if (!s.dry(...a, ...a) || !s.dry(...b, ...b) || !s.walk(...a, ...b) || s.dry(...a, ...b)) return false;
        await place(zone, ...a);
        for (let i = 1; i <= n; i++) {
          await db.exec("reset role; update aotd.field_motion set at_time = at_time - interval '1 second'; set role authenticated");
          const r = await move(zone, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
          assert.ok(r.ok, `swim ${zone} ${a} to ${b}, stroke ${i}: ${JSON.stringify(r)}`);
        }
        return true;
      };
      let done = 0;
      for (const rv of w.rivers) for (let i = 6; i < rv.pts.length - 6 && done < 2; i += 5) {
        const [x, z, hw] = rv.pts[i], [px, pz] = rv.pts[i - 1], l = hyp(x - px, z - pz) || 1, d = hw + 3, ux = -(z - pz) / l * d, uz = (x - px) / l * d;
        if (await cross([x + ux, z + uz], [x - ux, z - uz])) { done++; rivers++; }
      }
      for (const k of w.lakes) for (let a = 0; a < 3.1; a += 0.3) { const r = k.r * 1.24 + 2; if (await cross([k.x + Math.cos(a) * r, k.z + Math.sin(a) * r], [k.x - Math.cos(a) * r, k.z - Math.sin(a) * r])) { lakes++; break; } }
      // a building, hedge or rock box of the zone: straight through is refused
      for (const b of rows.boxes.filter(q => q[0] === zone && !q[6]).slice(0, 3)) {
        const [, x, z, hw, hd, rot] = b, c = Math.cos(rot), t = Math.sin(rot), r = hd + 0.8, a = [x + t * r, z + c * r], e = [x - t * r, z - c * r];
        if (!s.walk(...a, ...a) || 2 * r > 7) continue;
        await place(zone, ...a); assert.equal((await move(zone, ...e)).reason, 'terrain', 'through a house in ' + zone); void hw;
      }
      // where the river leaves the map, nobody swims on
      const out = w.rivers[0].pts.find(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) < FIELD_HALF - 0.5 && Math.max(Math.abs(p[0]), Math.abs(p[1])) > FIELD_HALF - 6);
      if (out && s.walk(out[0], out[1], out[0], out[1])) {
        const k = Math.abs(out[0]) > Math.abs(out[1]) ? 0 : 1, to = [out[0], out[1]]; to[k] = Math.sign(to[k]) * (FIELD_HALF + 1);
        await place(zone, out[0], out[1]); const r = await move(zone, ...to); assert.equal(r.ok, false, 'swam off the map in ' + zone);
      }
    }
    assert.ok(rivers >= 8 && lakes >= 4, rivers + ' rivers and ' + lakes + ' lakes swum');
    // swimming buys no speed: the same stretch in one go is still too fast
    const w = buildZone('furrowfield').water, rv = w.rivers[0], m = rv.pts.find(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) < 500 && S('furrowfield').walk(p[0], p[1], p[0], p[1]));
    const n = rv.pts[rv.pts.indexOf(m) + 3];
    await place('furrowfield', m[0], m[1], 3); assert.equal((await move('furrowfield', n[0], n[1])).ok, false, 'a sprint down the river');
    console.log('PASS', rivers, 'rivers and', lakes, 'lakes swum; houses, the edge of the world and the speed limit still hold');
  }

  // ---- every door: in, and back out to its exit point -------------------------------------------------
  let doors = 0;
  for (const [area, kind, gid, x, z, ex, ez] of rows.gates) {
    await place(area, ...(hyp(ex - x, ez - z) <= 3 ? [ex, ez] : [x, z]));
    const room = kind === 'building' ? 'shop' : kind;
    const into = await move(room, 0, 0, [], null, gid);
    assert.ok(into.ok, `enter ${area} ${kind} ${gid}: ${JSON.stringify(into)}`);
    assert.ok((await move(area, ex, ez)).ok, 'return ' + area + ' ' + gid);
    doors++;
  }
  // a named door must be within 9 m; another building's id is refused from here
  {
    const [a, b] = rows.gates.filter(g => g[0] === 'town' && g[1] === 'building').sort((p, q) => hyp(p[3], p[4]) - hyp(q[3], q[4]));
    const far = rows.gates.find(g => g[0] === 'town' && g[1] === 'building' && hyp(g[3] - a[3], g[4] - a[4]) > 30);
    await place('town', a[5], a[6]);
    assert.equal((await move('visit', 0, 0, [], null, far[2])).reason, 'entrance');
    assert.ok((await move('visit', 0, 0, [], null, a[2])).ok);
    void b;
  }
  console.log('PASS', doors, 'doors entered by id and left at their exit points; a far door is refused');

  // ---- speed at ~150k obstacles ----------------------------------------------------------------------
  {
    const extra = 150000 - rows.rocks.length - rows.boxes.length;
    await db.exec('reset role');
    await db.query(`insert into aotd.terrain select (aotd.field_zones())[1 + (g % 30)], (random()*2-1)*600, (random()*2-1)*600, 0.3 + random()
                    from generate_series(1, $1) g`, [Math.floor(extra * 0.9)]);
    await db.query(`insert into aotd.terrain_box (zone,x,z,hw,hd,rot) select (aotd.field_zones())[1 + (g % 30)], (random()*2-1)*600,
                    (random()*2-1)*600, 1 + random()*4, 1 + random()*4, random()*6 from generate_series(1, $1) g`, [Math.ceil(extra * 0.1)]);
    await db.exec('analyze aotd.terrain; analyze aotd.terrain_box');
    const total = Number(await one('select (select count(*) from aotd.terrain) + (select count(*) from aotd.terrain_box)'));
    const t = performance.now(), N = 400;
    const blocked = await one(`select count(*) filter (where not w) from (select aotd.walk_clear(z, x, y, x + 6, y + 3) w from (
      select (aotd.field_zones())[1 + (g % 30)] z, (random()*2-1)*600 x, (random()*2-1)*600 y from generate_series(1, ${N}) g) s) q`);
    const ms = (performance.now() - t) / N;
    const plan = (await db.query(`explain select 1 from aotd.terrain b where b.zone='furrowfield' and b.x between 10 and 30 and b.z between 0 and 20`)).rows.map(r => Object.values(r)[0]).join(' ');
    assert.ok(/Index/.test(plan), 'the terrain range uses the (zone, x) index: ' + plan);
    assert.ok(ms < 20, `walk_clear takes ${ms.toFixed(2)} ms at ${total} obstacles`);
    await db.exec('set role authenticated');
    console.log(`PASS ${total} obstacles: one 6.7 m walk check takes ${ms.toFixed(2)} ms in PGlite (index range scan; ${blocked} of ${N} blocked)`);
  }
} finally {
  await db.close();
}
