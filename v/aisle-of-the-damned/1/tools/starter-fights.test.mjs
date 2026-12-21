import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { CLASSES } from '../js/classes.js';
import { MONSTER, RACES } from '../js/world.js';
import { buildZone, arrivalPoint, fieldFree, PLAZA_R } from '../js/zone.js';
import { newWorld, makeHero, makeMonster, stepMonster } from '../js/fight.js';
import { dealDamage } from '../js/combat.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
for (const { id: race, startZone } of RACES) {
  test(`${race}: a solo level-one enemy is reachable by every starter class`, async () => {
    const zone = buildZone(startZone), [x, z] = arrivalPoint(zone);
    const mobs = zone.camps.flatMap(c => c.members);
    const first = mobs.sort((a, b) => distance({ x, z }, a) - distance({ x, z }, b))[0];
    assert.equal(first.level, 1);
    assert.ok(Math.hypot(first.x, first.z) > PLAZA_R);
    assert.ok(fieldFree(zone, first.x, first.z, 1));
    assert.ok(mobs.slice(1).every(m => distance(first, m) > 12), 'outside other camps’ aggro radii');
    assert.ok(zone.npcs.every(n => distance(first, n) > 9), 'NPCs outside melee aggro');
    for (const cls of Object.keys(CLASSES)) {
      const G = createGame({ seed: 4242 });
      await G.start({ name: 'Test' + race + cls, race, cls, ruleset: 'pve' });
      G.popup = null;
      const h = G.hero;
      // Same half-second W, then D as the browser roster. No levels, party or gear cheats.
      for (const sign of [1, -1]) {
        G.input.dx = Math.SQRT1_2; G.input.dz = sign * Math.SQRT1_2;
        for (let i = 0; i < 10; i++) G.step(0.05);
      }
      G.input.dx = G.input.dz = 0;
      const target = G.world.ents.filter(e => e.kind === 'monster').sort((a, b) => distance(a, h) - distance(b, h))[0];
      assert.equal(target.monId, first.def, cls);
      assert.equal(target.level, 1, cls);
      assert.ok(distance({ x, z }, target) > target.aggroR, 'safe arrival');
      G.attack(target);
      const skill = G.abilityList()[0];
      for (let i = 0; i < 900 && !G.deathReport && G.char.xp === 0; i++) {
        if (i % 5 === 0 && !h.casting && !G.moveTo && (skill.target !== 'ally' || h.hp < 0.8 * h.maxHp)) G.cast(0, true);
        G.step(0.05);
      }
      assert.ok(!G.deathReport && G.char.xp > 0 && !target.alive, cls + ' earns XP within 45 seconds');
    }
  });
}

test('ranged damage wakes an idle camp without breaking an existing target lock', () => {
  const w = newWorld(19);
  const h = makeHero(w, 'hexer', { x: 20 }), second = makeHero(w, 'auditor', { x: 22 });
  const m = makeMonster(w, MONSTER.wick_moth, { camp: 0 });
  const peer = makeMonster(w, MONSTER.wick_moth, { camp: 0, z: 2 });
  const stranger = makeMonster(w, MONSTER.wick_moth, { camp: 1, z: 3 });
  const tick = () => stepMonster(w, m, 0.05, (e, dx, dz) => { e.x += dx; e.z += dz; });
  tick();
  assert.equal(m.autoTarget, null);
  dealDamage(w, h, m, 1, { fixed: true });
  tick();
  assert.equal(m.autoTarget, h.id);
  assert.ok(m.x > 0, 'chasing the attacker');
  assert.equal(peer.autoTarget, h.id);
  assert.equal(stranger.autoTarget, null);
  dealDamage(w, second, m, 1);
  tick();
  assert.equal(m.autoTarget, h.id);
});
