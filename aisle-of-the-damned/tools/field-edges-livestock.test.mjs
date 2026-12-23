import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { dealDamage } from '../js/combat.js';
import { RESPAWN } from '../js/camps.js';
import { ZONES, xpToLevel, xpForKill } from '../js/world.js';
import { buildZone, fieldFree, PLAZA_R } from '../js/zone.js';
import { makeHeight, WATER_Y } from '../js/scenery-ground.js';
import { THEMES } from '../js/scenery-themes.js';
import { directions } from '../js/map-coast.js';

async function start() {
  const g = createGame({ seed: 2 });
  await g.start({ name: 'Barn', race: 'hearthfolk', cls: 'butcher', ruleset: 'pve' });
  g.popup = null;
  return g;
}

test('every zone edge meets the sea or a raised or broken bank, with dry usable exits', () => {
  assert.deepEqual(buildZone('furrowfield').coasts, [true, true, true, false]);
  assert.ok(buildZone('dewdrop_isle').coasts.every(Boolean));
  for (const { id } of ZONES) {
    const zone = buildZone(id);
    const { half, coasts, roads, water, bays } = zone;
    const spec = { half, coasts, border: THEMES[zone.theme].border, seed: 8 };
    const height = makeHeight(spec);
    for (const [side,[dx,dz]] of directions.entries()) {
      const at = d => height(dx*d,dz*d);
      assert.equal(at(half-4), 0, id);
      assert.ok(!fieldFree(zone,dx*half,dz*half), id);
      if (coasts[side]) {
        assert.ok(at(half-.4) <= WATER_Y, id + ' has water at the walking limit');
        assert.ok(at(half+6) < -1, id);
      } else {
        assert.ok(Math.abs(at(half+3)) > .8, id + ' has a visible bank');
      }
    }
    const terrain = makeHeight({ ...spec, roads, bays, water });
    for (const e of zone.exits) {
      assert.ok(fieldFree(zone,e.x,e.z), id + ' ' + e.id);
      assert.ok(terrain(e.x,e.z) > WATER_Y, id + ' ' + e.id);
    }
    for (const herd of zone.herds) for (const m of herd.members) {
      assert.ok(Math.hypot(m.x,m.z) > (zone.cityR || PLAZA_R) + 10);
      assert.ok(fieldFree(zone,m.x,m.z) && terrain(m.x,m.z) > WATER_Y);
    }
  }
});

test('the road prompt and interaction still work at the far side of the gate', async () => {
  const g = await start();
  const exit = g.zone.exits.find(e => e.to === 'millbrook_downs');
  g.hero.x = g.zone.half - .5;
  g.hero.z = exit.z;
  assert.equal(g.nearest()?.to, exit.to);
  g.interact(g.nearest().id);
  assert.equal(g.zoneId, exit.to);
  g.enter('town', { at: [0,239.5] });
  assert.equal(g.nearest()?.kind, 'gate');
  g.interact(g.nearest().id);
  assert.equal(g.zoneId, 'middling_wood');
});

for (const species of ['cow', 'sheep']) {
  test(species + ' stays peaceful, flees from a hit, pays level-one XP and respawns', async () => {
    const g = await start();
    const herd = g.zone.herds.find(c => c.members[0].def === species);
    const m = herd.members[0];
    g.hero.x = m.x - 1;
    g.hero.z = m.z;
    const tick = () => g.step(.05);
    for (let i = 0; i < 50; i++) tick();
    const find = () => g.world.ents.find(e => e.spawn?.m === m && e.alive);
    const animal = find();
    assert.equal(animal.level, 1);
    assert.equal(animal.autoTarget, null);
    assert.equal(g.hero.hp, g.hero.maxHp);
    const gold = g.char.gold;
    // Follow the animal as it runs, using the ordinary right-click attack.
    for (let i = 0; i < 400 && animal.alive; i++) {
      if (i % 10 === 0) g.attack(animal);
      tick();
    }
    assert.ok(animal.boltUntil > 0);
    assert.equal(animal.alive, false);
    assert.equal(g.char.xp, xpForKill(1,1));
    assert.equal(g.char.gold, gold);
    assert.equal(g.respawns.length, 1);
    g.time = g.respawns[0].at + .01;
    tick();
    assert.equal(find(), undefined);
    g.hero.x = m.x - RESPAWN.clearance - 2;
    tick();
    assert.equal(find()?.hp, animal.maxHp);
  });
}

test('a kill can level the player up, then neither animal grants or queues any more XP', async () => {
  const g = await start();
  g.enter('field', { zone: 'millbrook_downs', at: [0,0] });
  g.char.xp = xpToLevel(1) - 1;
  const kill = species => {
    const e = g.world.ents.find(o => o.alive && o.monId === species);
    dealDamage(g.world,g.hero,e,999,{fixed:true});
    g.step(.05);
    assert.equal(e.alive,false);
  };
  kill('cow');
  assert.equal(g.char.level,2);
  const before = g.char.xp, pending = g.netPending.xp;
  assert.equal(before,xpForKill(1,1)-1);
  assert.equal(pending,xpForKill(1,1));
  kill('cow');
  kill('sheep');
  assert.equal(g.char.xp,before);
  assert.equal(g.netPending.xp,pending);
  assert.equal(g.netPending.gold,0);
  assert.deepEqual(g.netPending.items,[]);
});
