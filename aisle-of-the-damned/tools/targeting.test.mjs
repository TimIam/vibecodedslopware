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
  G.step(0.05); G.folk = { step() {} };      // no town guards: they would kill the dummies
  const mob = (dx, dz = 0) => { const m = F.makeMonster(G.world, MONSTER.weevil_rat, { x: h.x + dx, z: h.z + dz, level: 1 }); m.maxHp = m.hp = 1e6; m.speed = 0; m.aggroR = 0.01; return m; };
  const run = s => { for (let t = 0; t < s; t += 0.05) G.step(0.05); };
  return { G, h, mob, run };
}

test('the Bouncer charges at 10 and guards a friend at 15', async () => {
  const { CLASSES } = await import('../js/classes.js'), F = await import('../js/fight.js'), l = CLASSES.bouncer.abilities, ids = level => F.makeHero(F.newWorld(1), 'bouncer', { level }).abilities.map(a => a.id);
  assert.deepEqual(l.map(a => a.unlock), [...l.map(a => a.unlock)].sort((a, b) => a - b), 'the bar is in the order they are learned');
  assert.ok(!ids(9).includes('bum_rush') && ids(10).includes('bum_rush') && !ids(14).includes('escort_out') && ids(15).includes('escort_out'));
});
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
test('Tab only selects from peace, but carries a fight over to the next enemy in it; Esc ends it', async () => {
  const { G, h, mob, run } = await field('bouncer');
  const a = mob(2), b = mob(-8);
  G.selectTarget(a, { keep: true }); run(3); assert.equal(a.hp, a.maxHp);
  G.attack(a); run(1); G.selectTarget(b, { keep: true }); run(4); assert.equal(b.hp, b.maxHp, 'it minds its own business: only selected'); assert.equal(h.autoTarget, null);
  G.attack(a); run(1); b.autoTarget = h.id; G.selectTarget(b, { keep: true }); assert.equal(h.autoTarget, b.id, 'it is after you: the attack goes over to it');
  G.selectTarget(null); assert.equal(h.autoTarget, null); assert.equal(G.target, null);
});
test('a skill on a selected enemy starts the fight; selecting does not break off a walk', async () => {
  const { G, h, mob, run } = await field('bouncer');
  const a = mob(1.5);
  G.moveTo = { x: h.x + 30, z: h.z }; G.selectTarget(a); assert.ok(G.moveTo, 'still walking'); G.moveTo = null;
  const i = G.abilityList().findIndex(x => x.target === 'enemy' && x.unlock <= 1); assert.ok(i >= 0);
  assert.ok(G.cast(i, true).ok); run(0.2); assert.equal(h.autoTarget, a.id);
});

// The attack ends with the fight (Tim: "auto attack turns off when you're disengaging in combat, however you do so").
const off = (G, h, m, why) => { assert.equal(h.autoTarget, null, why); assert.equal(G.target, m, why + ': still selected'); };
test('it evades: the attack is off, stays off when it is home, and a right-click starts again', async () => {
  const { G, h, mob, run } = await field('hexer');
  const m = mob(5); G.attack(m); run(3); assert.ok(m.hp < m.maxHp); assert.equal(h.autoTarget, m.id);
  m.home = [m.x + 8, m.z]; m.speed = 4; m.evading = true; m.autoTarget = null; run(0.2); off(G, h, m, 'evading');
  run(12); assert.ok(!m.evading, 'it got home'); off(G, h, m, 'home again'); assert.equal(m.hp, m.maxHp, 'not pulled a second time'); assert.notEqual(m.autoTarget, h.id);
  h.x = m.x - 5; G.attack(m); run(3); assert.ok(m.hp < m.maxHp);
});
test('a real evade ends it as well, and forgets who hit it', async () => {
  const { G, h, mob, run } = await field('hexer');
  const m = mob(5); G.attack(m); run(3); assert.equal(m.hitBy, h.id);
  m.home = [m.x + 300, m.z]; for (let k = 0; k < 100 && !m.evading; k++) G.step(0.05);
  assert.ok(m.evading, 'too far from home: it gives up'); assert.equal(m.hitBy, null); off(G, h, m, 'gave up');
});
test('it loses interest, or never fought and falls behind', async () => {
  const { G, h, mob, run } = await field('hexer');
  const m = mob(5); G.attack(m); run(3); h.x += 60; m.autoTarget = null; m.speed = 0; run(5); off(G, h, m, 'left behind');
  const c = mob(30); c.autoTarget = h.id; G.attack(c); G.moveTo = null; for (let k = 0; k < 40; k++) { c.autoTarget = h.id; G.step(0.05); } assert.equal(h.autoTarget, c.id, 'it chases, two seconds behind');
  for (let k = 0; k < 30 && h.autoTarget; k++) { c.autoTarget = h.id; G.step(0.05); } off(G, h, c, 'it chases, but you have run');
  const n = mob(40); G.selectTarget(n); G.looking = null; run(2); assert.equal(h.autoTarget, n.id, 'a moment out of reach is nothing'); run(2); off(G, h, n, 'three seconds out of reach');
});
test('hiding ends it; so does putting it to sleep, until you say so', async () => {
  const { G, h, mob, run } = await field('shoplifter');
  const m = mob(2); G.attack(m); run(1); assert.equal(h.autoTarget, m.id); h.stealthed = true; run(0.1); off(G, h, m, 'hidden'); h.stealthed = false; run(0.5); off(G, h, m, 'seen again');
  G.attack(m); run(0.5); F.C.applyCC(G.world, h, m, { kind: 'stun', duration: 5, sleep: true }); assert.ok(Object.values(m.cc).some(c => c.sleep), 'asleep'); const hp = m.hp; run(2); off(G, h, m, 'asleep'); assert.equal(m.hp, hp);
  G.attack(m); run(2); assert.ok(m.hp < hp, 'your call');
});
test('running from a fight, a skill with no target picks only from that fight', async () => {
  const { G, h, mob, run } = await field('hexer');
  const chaser = mob(9), near = mob(3); chaser.autoTarget = h.id; chaser.hitBy = h.id; chaser.hitAt = G.world.t + 1e6;
  const i = G.abilityList().findIndex(x => x.target === 'enemy' && x.unlock <= 1); assert.ok(i >= 0);
  G.target = null; G.cast(i, true); assert.equal(G.target, chaser); run(3); assert.equal(near.hp, near.maxHp);
  chaser.alive = false; chaser.hitBy = null; G.target = null; run(0.1); G.cast(i, true); assert.equal(G.target, near, 'in peace you choose: the nearest');
});
test('a beast that only runs away is still being hunted', async () => {
  const { G, h, mob, run } = await field('hexer');
  const m = mob(2); G.attack(m); run(2);
  for (let k = 0; k < 60; k++) { m.autoTarget = null; run(0.1); } assert.equal(h.autoTarget, m.id, 'your blows keep it in the fight');
});
