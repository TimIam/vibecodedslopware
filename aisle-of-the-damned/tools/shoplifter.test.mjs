import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { C, makeMonster, makeHero, newWorld } from '../js/fight.js';
import { MONSTER } from '../js/world.js';

test('Garrote works face to face, and the same key becomes a rear attack under either stealth skill', async () => {
  const g = createGame();
  await g.start({ name: 'Swipe', race: 'brassborn', cls: 'shoplifter', ruleset: 'pve' });
  g.char.level = 25; g.rebuildHero();
  const h = g.hero, t = makeMonster(g.world, MONSTER.steppe_jackal, { x: h.x, z: h.z - 2, level: 25 });
  g.selectTarget(t);
  t.face = 0;
  assert.equal(g.abilityList()[0].name, 'Garrote');
  assert.ok(g.cast(0).ok);
  g.world.t += 12;
  for (const i of [1, 5]) {
    h.res.cur = 100;
    t.hp = t.maxHp; t.alive = true; t.face = 0;
    assert.ok(g.cast(i).ok);
    const attack = g.abilityList()[0];
    assert.equal(attack.name, 'Backstab');
    const hp = t.hp, energy = h.res.cur, gcd = h.gcdUntil;
    for (const face of [0, Math.PI / 2, -Math.PI / 2]) {
      t.face = face;
      assert.equal(g.cast(0).reason, 'behind');
      assert.equal(h.stealthed, true);
      assert.equal(h.res.cur, energy);
      assert.equal(h.gcdUntil, gcd);
      assert.equal(t.hp, hp);
    }
    t.face = Math.PI;
    assert.equal(C.canSee(t, h), false);
    assert.ok(g.cast(0).ok);
    assert.ok(t.hp < hp);
    assert.equal(h.stealthed, false);
    assert.equal(h.res.cur, energy - 40);
    assert.equal(g.abilityList()[0].name, 'Garrote');
    assert.equal(g.cast(0).reason, 'cooldown');
    g.world.t += 12;
  }
});

test('rear checks follow the defender through a turn, with range and overlap enforced', () => {
  const w = newWorld(1337), hero = makeHero(w,'shoplifter',{level:10}), foe = makeHero(w,'butcher',{team:2,level:10});
  hero.stealthed = true;
  const attempt = () => C.canUse(w, hero, 'backstab', foe.id);
  foe.face = Math.PI/2;
  assert.equal(attempt().reason,'behind');
  hero.x = -5;
  assert.equal(attempt().reason,'range');
  hero.x = -2;
  assert.ok(attempt().ok);
  foe.face = -Math.PI/2;
  assert.equal(attempt().reason,'behind');
  assert.equal(C.canSee(foe,hero),true);
  hero.stealthed = false;
  assert.ok(attempt().ok);
});
