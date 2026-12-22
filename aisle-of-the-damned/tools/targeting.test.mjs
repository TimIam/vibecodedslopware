// Selecting an enemy is not attacking it (Tim: left-click selects, right-click attacks, so the pet can be sent in alone).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import * as F from '../js/fight.js';
import { MONSTER } from '../js/world.js';

async function field(cls = 'wrangler') {
  const G = createGame({ seed: 11 });
  await G.start({ name: 'Clicker', race: 'hearthfolk', cls, ruleset: 'pve' }); G.popup = null;
  const h = G.hero; h.maxHp = h.hp = 1e6;
  const mob = (dx, dz = 0) => { const m = F.makeMonster(G.world, MONSTER.weevil_rat, { x: h.x + dx, z: h.z + dz, level: 1 }); m.maxHp = m.hp = 1e6; m.speed = 0; m.aggroR = 0.01; return m; };
  const run = s => { for (let t = 0; t < s; t += 0.05) G.step(0.05); };
  return { G, h, mob, run };
}

test('left-click: a selected enemy is not attacked, by the hero or the pet, until the pet is told to', async () => {
  const { G, h, mob, run } = await field();
  assert.ok(G.cast(0, true).ok); run(3); const p = G.pet(); assert.ok(p, 'the golem is out');
  const m = mob(2), at = [h.x, h.z];
  G.selectTarget(m); run(5);
  assert.equal(G.target, m); assert.equal(h.autoTarget, null); assert.equal(m.hp, m.maxHp, 'nobody touched it');
  assert.deepEqual([h.x, h.z], at, 'and the hero did not walk to it');
  assert.ok(G.petCommand('attack', true).ok); run(5);
  assert.ok(m.hp < m.maxHp, 'the golem fights it'); assert.ok(p.stats.dmgDone > 0);
  assert.equal(h.autoTarget, null); assert.equal(h.stats.dmgDone, 0, 'the hero still does not');
});
test('right-click attacks; left-click on another enemy stops, on the same one changes nothing', async () => {
  const { G, h, mob, run } = await field('bouncer');
  const a = mob(2), b = mob(-2);
  G.attack(a); run(4); assert.ok(a.hp < a.maxHp); assert.equal(h.autoTarget, a.id);
  G.selectTarget(a); run(0.5); assert.equal(h.autoTarget, a.id, 'still fighting it');
  G.selectTarget(b); run(4); assert.equal(G.target, b); assert.equal(b.hp, b.maxHp); assert.equal(h.autoTarget, null);
  G.attack(b); run(4); assert.ok(b.hp < b.maxHp, 'right-click on a selected enemy attacks it');
});
test('Tab only selects from peace, but carries a fight over to the next enemy; Esc ends it', async () => {
  const { G, h, mob, run } = await field('bouncer');
  const a = mob(2), b = mob(-2);
  G.selectTarget(a, { keep: true }); run(3); assert.equal(a.hp, a.maxHp);
  G.attack(a); run(1); G.selectTarget(b, { keep: true }); run(4); assert.ok(b.hp < b.maxHp);
  G.selectTarget(null); assert.equal(h.autoTarget, null); assert.equal(G.target, null);
});
test('a skill on a selected enemy starts the fight; selecting does not break off a walk', async () => {
  const { G, h, mob, run } = await field('bouncer');
  const a = mob(1.5);
  G.moveTo = { x: h.x + 30, z: h.z }; G.selectTarget(a); assert.ok(G.moveTo, 'still walking'); G.moveTo = null;
  const i = G.abilityList().findIndex(x => x.target === 'enemy' && x.unlock <= 1); assert.ok(i >= 0);
  assert.ok(G.cast(i, true).ok); run(0.2); assert.equal(h.autoTarget, a.id);
});
