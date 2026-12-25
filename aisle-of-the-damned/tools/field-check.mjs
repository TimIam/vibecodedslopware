// Run from anywhere with node aisle-of-the-damned/tools/field-check.mjs.
// AOTD_PGLITE points to the local @electric-sql/pglite package directory.
// Disposable PostgreSQL only. Four independent users, no service credentials.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { KITS, SNEAK, hasSight } from '../js/field-kits.js';
import { buildZone } from '../js/zone.js';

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
const pos = (i, x = 32, zone = 'furrowfield', warned = true, z = 0) =>
  as(i, 'field_heartbeat($1,$2,$3,$4,$5)', chars[i], zone, x, z, warned);
const fight = (i, action = 'poll', target = null, id = null, actor = chars[i]) =>
  as(i, 'field_combat($1,$2,$3,$4)', actor, action, target, id);
const deny = (promise, code) => assert.rejects(promise, { code });
// Advance only the chosen server timers, so tests don't have to sleep.
const fixture = sql => db.exec('reset role; ' + sql + '; set role authenticated');
const gcd = () => fixture('update aotd.field_players set ready_at=null');
// Set the starting point before a test scene. Normal movement (including
// rejection and correction) has its own tests in movement-check.mjs.
async function place(i, x = 32, zone = 'furrowfield', z = 0) {
  assert.ok(/^[a-z_]+$/.test(zone) && Number.isFinite(x) && Number.isFinite(z));
  await fixture(`update aotd.characters set zone='${zone}',pos_x=${x},pos_z=${z} where id='${chars[i]}';
    delete from aotd.field_motion where id='${chars[i]}'`);
  return pos(i, x, zone, true, z);
}

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  for (const file of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort())
    await db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
  const moves = (await db.query('select * from aotd.field_moves')).rows;
  assert.equal(moves.length, 40 + SNEAK.length);
  for (const m of SNEAK) assert.deepEqual({ ...moves.find(x => x.action === m.action), duration: m.seconds }, {
    cls: 'shoplifter', action: m.action, damage: m.damage, reach: m.range, cd: m.cd, effect: m.effect,
    power: m.power, duration: m.seconds, heal: m.heal });
  for (const [cls, kit] of Object.entries(KITS)) for (const m of kit) {
    const row = moves.find(x => x.cls === cls && x.action === m.id);
    assert.deepEqual({ ...row, duration: Number(row.duration) }, {
      cls, action: m.id, damage: m.damage, reach: m.range, cd: m.cd, effect: m.effect,
      power: m.power, duration: m.seconds, heal: m.heal,
    });
  }
  for (const id of users) await one('insert into auth.users values ($1)', id);
  await db.exec('set role authenticated');
  for (const [i, name] of ['Alice', 'Bob', 'Carol', 'David'].entries()) {
    const { server } = await as(i, 'join_server($1)', i === 3 ? 'pve' : 'pvp');
    const { character } = await as(i, 'create_character($1,$2,$3,$4)', server.id, name, 'hearthfolk', ['butcher','bouncer','hexer','bouncer'][i]);
    chars.push(character.id);
    await as(i, 'heartbeat($1,null,null,null,null)', character.id);
  }
  const [A, B, C, D] = chars;
  assert.equal((await fight(0)).status, 'idle');
  await deny(one('select * from aotd.field_players'), '42501');
  await deny(one('select * from aotd.field_pairs'), '42501');
  await deny(one('select * from aotd.field_moves'), '42501');
  await deny(as(0, 'settle_duel_kill($1,$2)', A, B), '42501');
  await deny(as(0, 'report_kill($1,$2)', A, B), '42501');
  await deny(as(0, 'confirm_defeat($1,$2)', A, B), '42501');
  await deny(as(0, 'duel($1)', A), '42501');
  await deny(fight(0, 'attack', B, null, C), 'PT403');
  await deny(fight(0, 'attack', A), 'PT400');
  await deny(fight(0, 'invent-hit', B), 'PT400');
  assert.equal((await pos(3)).eligible, false);
  await place(0);
  await deny(fight(0, 'attack', D), 'PT409');
  await as(1, "heartbeat($1,32,0,0,'furrowfield')", B);
  await deny(fight(0, 'attack', B), 'PT409');
  await pos(1, 32, 'furrowfield', false);
  await deny(fight(0, 'attack', B), 'PT409');
  for (const zone of ['furrowfield', 'gillshade_glen', 'tinker_terraces', 'tuskgrass_plains', 'dewdrop_isle','middling_wood']) {
    await place(0, 25, zone);
    assert.equal((await place(1, 24, zone)).eligible, false);
    await deny(fight(0, 'attack', B), 'PT409');
    assert.equal((await pos(1, 24, zone, true, 1)).eligible, true);
  }
  assert.equal((await pos(1, 641)).eligible, false);
  assert.equal((await place(1, 25, 'middling_wood')).eligible, true);
  await place(0);
  await deny(fight(0, 'attack', B), 'PT409');
  await place(1, 0, 'town');
  for (const zone of ['town', 'shop', 'dungeon', 'not_a_field']) {
    assert.equal((await pos(1, 32, zone)).eligible, false);
    await deny(fight(0, 'attack', B), 'PT409');
  }
  console.log('PASS permissions, identities, existing clients, warnings, PvE, zones and six plazas');
  await place(1, 41);
  await deny(fight(0, 'attack', B), 'PT409');
  await pos(1, 40);
  const first = await fight(0, 'attack', B);
  assert.equal(first.b.hp, 86);
  await deny(fight(0, 'basic', B), 'PT429');
  await place(1, 48);
  await place(1, 34);
  assert.equal((await fight(0, 'poll', null, first.id)).status, 'cancelled');
  await deny(fight(0, 'basic', null, first.id), 'PT409');
  await gcd();
  const back = await fight(0, 'attack', B);
  assert.notEqual(back.id, first.id);
  assert.equal(back.b.hp, 72);
  await as(1, "heartbeat($1,0,0,0,'town')", B);
  await as(1, "heartbeat($1,32,0,0,'furrowfield')", B);
  assert.equal((await fight(0)).status, 'active');
  await pos(1);
  await fixture("update aotd.field_players set seen_at=now()-interval '6 seconds'");
  await deny(fight(0, 'attack', B), 'PT409');
  await fixture(`update aotd.field_players set ready_at=null, combat_at=now()-interval '13 seconds';
    update aotd.field_pairs set touched_at=now()-interval '13 seconds'`);
  await pos(0); await pos(1); await place(2);
  console.log('PASS range, disengage, safe returns and expiry');

  await as(1, "buy_supplies($1,'thread',1)", B);
  await as(1, "buy_supplies($1,'vial',1)", B);
  const bag = (await as(1, 'load_character($1)', B)).items.filter(it => it.container === 'bag');
  const [kept, dropped] = bag;
  assert.ok(kept && dropped);
  const protectedSlots = [kept.slot, 12, 13, 14, 15, 16];
  await as(1, 'set_protected_slots($1,$2)', B, protectedSlots);
  const ab = await fight(0, 'attack', B);
  assert.equal(ab.b.hp, 86);
  await deny(fight(2, 'basic', null, ab.id), 'PT404');
  await deny(fight(0, 'attack', C), 'PT429');
  await deny(fight(1, 'prime_cut', A), 'PT400');
  await deny(fight(1, 'guard', A), 'PT400');
  await fight(1, 'hold_the_line', A);
  const cb = await fight(2, 'attack', B);
  assert.equal(cb.b.hp, 80);
  assert.equal(cb.last.blocked, 6);
  assert.equal((await fight(1)).others.length, 2);
  assert.equal((await fight(1, 'poll', null, ab.id)).id, ab.id);
  await gcd();
  await deny(fight(1, 'hold_the_line', C), 'PT429');
  await fixture("update aotd.field_players set effects='{}'");
  await fight(0, 'prime_cut', B);
  await fight(2, 'final_notice', B);
  await gcd();
  await deny(fight(0, 'prime_cut', B), 'PT429');
  await fight(0, 'basic', B);
  await fight(2, 'basic', B);
  await gcd();
  const end = await fight(2, 'basic', B);
  assert.equal(end.winner, C);
  assert.equal(end.last.damage, 5);
  assert.equal(end.b.hp, 0);
  assert.equal((await fight(1, 'poll', null, ab.id)).winner, C);
  assert.equal((await fight(0, 'poll', null, ab.id)).status, 'cancelled');
  assert.equal((await fight(2, 'basic', null, cb.id)).seq, end.seq);
  await pos(1);
  await deny(fight(0, 'attack', B), 'PT429');
  assert.ok(end.corpse.items.some(it => it.id === dropped.id));
  assert.ok(!end.corpse.items.some(it => it.id === kept.id));
  await deny(as(3, 'loot_corpse($1,$2)', D, end.corpse.id), 'PT403');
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

  // Each scene starts with fresh timers on two test characters. Cast through
  // the same authenticated RPC as the game, including all support skills.
  async function scene(cls, rival = 'mender', gap = 2) {
    assert.ok(KITS[cls] && KITS[rival]);
    await fixture(`delete from aotd.field_pairs;
      update aotd.field_players set hp=100,ready_at=null,combat_at=null,effects='{}',cooldowns='{}',stealth_until=null;
      update aotd.characters set class=case when id='${A}' then '${cls}' else '${rival}' end,
        last_killed_at=null where id in ('${A}','${B}')`);
    await place(0); await place(1, 32 + gap);
    await fight(0,'attack',B);
    await fixture(`update aotd.field_players set ready_at=null, hp=50`);
  }
  for (const [cls, kit] of Object.entries(KITS)) {
    for (const m of kit) {
      await scene(cls);
      const s = await fight(0, m.id, B);
      assert.equal(s.a.cls, cls);
      assert.equal(s.last.action, m.id);
      assert.equal(s.last.target, m.range ? B : A);
      assert.equal(s.b.hp, 50 - m.damage);
      assert.equal(s.a.hp, 50 + m.heal);
      assert.ok(s.a.gcd_ms > 0 && s.a.gcd_ms <= 1000);
      if (m.effect) {
        const fx = (m.range ? s.b : s.a).effects.find(e => e.kind === m.effect);
        assert.equal(fx.id, m.id);
        assert.equal(fx.power, m.power);
        assert.ok(fx.ms > 0 && fx.ms <= m.seconds * 1000);
      }
      if (m.cd) {
        assert.ok(s.a.cooldowns[m.id] > 0 && s.a.cooldowns[m.id] <= m.cd * 1000);
        await gcd();
        await deny(fight(0, m.id, B), 'PT429');
      }
    }
  }
  console.log('PASS all 40 server actions match the ten client loadouts, including cooldowns and targets');
  await scene('shoplifter');
  await deny(fight(1,'stealth'),'PT403');
  await deny(fight(0,'ambush',B),'PT409');
  const hidden = await fight(0,'stealth');
  assert.ok(hidden.veil.ms > 0 && hidden.veil.ms <= 5000 && hidden.veil.cd > 19000);
  await deny(fight(0,'stealth'),'PT429');
  const blind = await fight(1);
  const unseen = blind.a.id === A ? blind.a : blind.b;
  assert.ok(unseen.hidden_ms > 0 && unseen.x === null && unseen.z === null && unseen.face === null);
  await assert.rejects(fight(1,'attack',A), /Target is hidden/);
  await assert.rejects(fight(0,'backstab',B), /from behind/);
  await assert.rejects(fight(0,'ambush',B), /Move behind/); // sideways
  await pos(1,33);
  await assert.rejects(fight(0,'ambush',B), /Move behind/); // facing attacker
  await fixture("update aotd.field_motion set at_time=now()-interval '1 second'");
  await pos(1,36);
  await assert.rejects(fight(0,'ambush',B), /within 3 m/);
  await fixture("update aotd.field_motion set at_time=now()-interval '1 second'");
  await pos(0,34);
  const hit = await fight(0,'ambush',B);
  assert.equal(hit.last.damage,24);
  assert.equal(hit.last.action,'ambush');
  assert.equal(hit.veil.ms,0);
  assert.ok(hit.veil.strike > 0);
  await gcd();
  await deny(fight(0,'backstab',B),'PT429');
  await fight(1,'basic',A);
  await scene('shoplifter');
  await fixture('delete from aotd.field_pairs; update aotd.field_players set combat_at=null, hp=100');
  await pos(1,35);
  assert.equal((await fight(0,'stealth')).status,'idle');
  assert.equal((await fight(0,'ambush',B)).b.hp,76);
  await scene('shoplifter');
  await fight(0,'stealth');
  await fixture("update aotd.field_players set stealth_until=now()-interval '1 second'");
  await deny(fight(0,'ambush',B),'PT409');
  assert.equal((await fight(0,'backstab',B)).last.damage,16);
  await scene('shoplifter');
  await fight(0,'stealth');
  await place(0,20);
  assert.equal((await fight(0)).veil.ms,0);
  await deny(fight(0,'stealth'),'PT409');
  // the stealth versions of the other two: same id, picked by the server, one cooldown
  const apart = () => fixture('delete from aotd.field_pairs; update aotd.field_players set combat_at=null, hp=100');
  for (const m of SNEAK) {
    await scene('shoplifter');
    await deny(fight(0,m.action,B),'PT400');                 // a version cannot be claimed
    await apart();
    await assert.rejects(fight(0,m.id,B),/attack again/);    // in the open it does not start a fight
    await fight(0,'stealth');
    await deny(fight(0,m.action,B),'PT400');
    await pos(1,37);
    await assert.rejects(fight(0,m.id,B),/within 4 m/);
    await fixture("update aotd.field_motion set at_time=now()-interval '1 second'");
    await pos(1,34);
    const s = await fight(0,m.id,B);                          // from stealth it does, from any angle
    assert.equal(s.last.action,m.action);
    assert.equal(s.b.hp,100-m.damage);
    const fx = s.b.effects.find(e => e.kind===m.effect);
    assert.ok(fx.id===m.id && fx.power===m.power && fx.ms<=m.seconds*1000 && fx.ms>m.seconds*1000-500);
    assert.equal(s.veil.ms>0,!!m.quiet);                      // only the poison leaves its user hidden
    assert.ok(s.veil.cds[m.id]>0 && s.a.cooldowns[m.id]>0 && !(m.action in s.a.cooldowns));
    if (m.quiet) {
      const seen = await fight(1), foe = seen.a.id===A ? seen.a : seen.b;
      assert.ok(foe.hidden_ms>0 && foe.x===null && seen.last.action===m.action);
    }
    await gcd();
    await deny(fight(0,m.id,B),'PT429');                      // hidden or not, the other version waits as well
    await fixture('update aotd.field_players set stealth_until=null');
    await deny(fight(0,m.id,B),'PT429');
  }
  console.log('PASS both versions of Sucker Punch and Expired Goods: openers, reach, reveal, shared cooldown');
  console.log('PASS stealth visibility, class, front, side, distance, rear, opener, shared cooldown, expiry and town');
  await scene('shoplifter');
  await fight(0,'sucker_punch',B);
  await deny(fight(1,'quick_bite',A),'PT429');
  await gcd();
  assert.equal((await fight(0,'backstab',B)).last.damage,24);
  const clean = await fight(1,'sanitize',A);
  assert.deepEqual(clean.b.effects.map(f => f.kind), ['ward']);
  await scene('auditor');
  await fight(0,'objection',B);
  await gcd();
  await deny(fight(0,'glazed_over',B),'PT409');
  await scene('shoplifter');
  await fight(0,'expired_goods',B);
  assert.equal((await fight(1,'quick_bite',A)).last.heal,9);
  await scene('hexer','butcher',10);
  await deny(fight(1,'prime_cut',A),'PT409');
  await fight(0,'shrinkflation',B);
  await place(1, 34);
  assert.equal((await fight(1,'prime_cut',A)).last.damage,19);
  await scene('butcher');
  await fight(0,'overtime_frenzy',B);
  await gcd();
  await fight(0,'tenderize',B);
  await gcd();
  assert.equal((await fight(0,'prime_cut',B)).last.damage,35);
  console.log('PASS ability range, stun combo, immunity, cleanse, wounds, damage boosts and reductions');
  await scene('hexer','bouncer');
  const zone = buildZone('furrowfield');
  assert.equal(hasSight(zone, {x:469,z:-172}, {x:475,z:-172}), false);
  assert.equal(hasSight(zone, {x:469,z:-175}, {x:475,z:-175}), true);
  assert.equal((await place(0,469,'furrowfield',-172)).eligible,true);
  assert.equal((await place(1,475,'furrowfield',-172)).eligible,true);
  await fixture("update aotd.field_pairs set separated_at=null, touched_at=now()");
  for (const act of ['attack','final_notice','price_gouge']) {
    await assert.rejects(fight(0,act,B), {code:'PT409',message:/behind cover/});
  }
  await assert.rejects(fight(1,'shield_bash',A),{code:'PT409',message:/behind cover/});
  assert.equal((await fight(1,'hold_the_line',A)).b.hp,50);
  await fixture("update aotd.field_motion set at_time=now()-interval '1 second'");
  for (const [i,x] of [[0,469],[1,475]]) assert.equal((await pos(i,x,'furrowfield',true,-175)).eligible,true);
  assert.equal((await fight(0,'final_notice',B)).last.damage,13);
  console.log('PASS cover blocks openers, melee, spells and debuffs. Defenses work and attacks resume in the clear');
} finally {
  await db.close();
}
