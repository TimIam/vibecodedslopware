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
  test(`${race}: a solo level-one enemy waits just outside town for every starter class`, async () => {
    const zone = buildZone(startZone), [x, z] = arrivalPoint(zone);
    const town = zone.cityR || PLAZA_R;
    const mobs = zone.camps.flatMap(c => c.members);
    const first = mobs.sort((a, b) => distance({ x, z }, a) - distance({ x, z }, b))[0];
    assert.equal(first.level, 1);
    assert.ok(zone.camps.find(c => c.members.includes(first))?.starter, 'the nearest monster is the starter camp');
    assert.ok(Math.hypot(first.x, first.z) > town + 15, 'outside the town (Tim: enemies were too close to the town centres)');
    assert.ok(mobs.every(m => Math.hypot(m.x, m.z) > town + 15), 'no monster inside or at the edge of town');
    assert.ok(fieldFree(zone, first.x, first.z, 1));
    assert.ok(mobs.slice(1).every(m => distance(first, m) > 12), 'outside other camps’ aggro radii');
    assert.ok(zone.npcs.every(n => distance(first, n) > 9), 'NPCs outside melee aggro');
    for (const cls of Object.keys(CLASSES)) {
      const G = createGame({ seed: 4242 });
      await G.start({ name: 'Test' + race + cls, race, cls, ruleset: 'pve' });
      G.popup = null;
      const h = G.hero;
      assert.ok(G.world.ents.every(e => e.kind !== 'monster' || distance(e, h) > e.aggroR + 20), 'safe arrival: nothing hostile near town');
      // Walk out of town toward the starter camp (a ground click), as a new player would.
      G.moveTo = { x: first.x, z: first.z, range: 13 };
      let target = null;
      for (let i = 0; i < 1600 && !target; i++) {
        G.step(0.05);
        target = G.world.ents.filter(e => e.kind === 'monster' && e.alive && distance(e, h) < 16).sort((a, b) => distance(a, h) - distance(b, h))[0] || null;
      }
      assert.ok(target, cls + ' reaches the starter camp within 80 seconds');
      G.moveTo = null;
      assert.equal(target.monId, first.def, cls);
      assert.equal(target.level, 1, cls);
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
  dealDamage(w, second, m, 1, { fixed: true });
  tick();
  assert.equal(m.autoTarget, h.id);
  dealDamage(w, second, m, 5, { fixed: true });      // much more than the first: now it changes its mind (js/threat.js)
  tick();
  assert.equal(m.autoTarget, second.id);
});
