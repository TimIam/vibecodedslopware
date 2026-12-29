// Who monsters go for (js/threat.js): the tank before the healer, whoever does the most before whoever was first.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';
import { CLASSES } from '../js/classes.js';
import { MONSTER } from '../js/world.js';
import { THREAT, threatOf } from '../js/threat.js';

const move = (e, dx, dz) => { e.x += dx; e.z += dz; };
function party(lead, others, { level = 20, foes = 1, seed = 5, hp = 60000, rank } = {}) {
  const w = F.newWorld({ seed });
  const one = (cls, x, kind) => { const e = F.makeHero(w, cls, { level, x, z: -6, slots: Object.fromEntries(Object.keys(CLASSES[cls].weapons).map(s => [s, true])) }); if (kind) e.kind = kind; return e; };
  const hero = one(lead, 0), help = others.map((c, i) => one(c, i + 1, 'ally'));
  const mobs = Array.from({ length: foes }, (_, i) => F.makeMonster(w, MONSTER.weevil_rat, { x: i * 1.5, z: 0, level, hp, rank }));
  const all = [hero, ...help];
  const on = new Map(all.map(e => [e.id, 0]));
  /** The leader fights the way a companion does. count: seconds a monster spent on each. */
  const run = (secs, { from = 0, immortal = true, leaderFights = true } = {}) => {
    for (let t = 0; t < secs; t += 0.05) {
      w.fx.length = 0;
      const tgt = mobs.find(m => m.alive) || null;
      for (const m of mobs) F.stepMonster(w, m, 0.05, move);
      if (leaderFights) F.stepCompanion(w, hero, 0.05, move, { leader: hero, target: tgt });
      for (const a of help) F.stepCompanion(w, a, 0.05, move, { leader: hero, target: tgt });
      F.stepWorld(w, 0.05);
      if (immortal) for (const e of all) if (e.hp < e.maxHp * 0.6) e.hp = e.maxHp * 0.6;
      if (t >= from) for (const m of mobs) if (m.autoTarget != null) on.set(m.autoTarget, (on.get(m.autoTarget) || 0) + 0.05);
    }
    const sum = [...on.values()].reduce((a, b) => a + b, 0) || 1;
    return Object.fromEntries([hero, ...help, ...w.entities.filter(e => e.isPet)].map(e => [e.isPet ? 'pet' : e.classId, (on.get(e.id) || 0) / sum]));
  };
  return { w, hero, help, mobs, run };
}

for (const tank of ['bouncer', 'butcher', 'shift_lead']) test(`a hired ${tank} holds the monsters for a fighter and a healer`, () => {
  for (const lead of ['hexer', 'shoplifter', 'stocker']) for (const seed of [5, 6, 7]) {
    const p = party(lead, [tank, 'mender'], { foes: 3, seed }), share = p.run(60, { from: 8 });
    if (process.env.SHOW) console.log(tank, lead, seed, JSON.stringify(share));
    assert.ok(share[tank] > 0.6, `${lead}: ${JSON.stringify(share)}`);
    assert.ok(share.mender < 0.15, `${lead}: the healer is left alone ${JSON.stringify(share)}`);
  }
});
test('a healer who leads is not what everything goes for', () => {
  const share = party('mender', ['bouncer', 'hexer'], { foes: 2 }).run(60, { from: 8 });
  assert.ok(share.bouncer > 0.6 && share.mender < 0.15, JSON.stringify(share));
});
test('without a tank it goes for whoever does more damage, not for whoever was first', () => {
  const p = party('greeter', ['hexer']), m = p.mobs[0], [a, b] = [p.hero, p.help[0]]; b.z = -12;
  C.dealDamage(p.w, a, m, 10, { fixed: true }); F.stepMonster(p.w, m, 0.05, move); assert.equal(m.autoTarget, a.id);
  C.dealDamage(p.w, b, m, 12.5, { fixed: true }); F.stepMonster(p.w, m, 0.05, move); assert.equal(m.autoTarget, a.id, 'from a distance it takes 30% more');
  C.dealDamage(p.w, b, m, 1, { fixed: true }); F.stepMonster(p.w, m, 0.05, move); assert.equal(m.autoTarget, b.id);
  a.z = -12; C.dealDamage(p.w, a, m, 4, { fixed: true }); F.stepMonster(p.w, m, 0.05, move); assert.equal(m.autoTarget, b.id, 'a little ahead or level is not enough: no flipping to and fro');
});
test('a tank keeps the monsters round it, not the ones that have nothing to do with it', () => {
  const p = party('bouncer', ['hexer'], { foes: 2 }), [m, n] = p.mobs; p.hero.z = -2; n.autoTarget = p.help[0].id;
  const far = F.makeMonster(p.w, MONSTER.weevil_rat, { x: 40, z: 0, level: 20 }), calm = F.makeMonster(p.w, MONSTER.weevil_rat, { x: 2, z: -3, level: 20 });
  C.dealDamage(p.w, p.hero, m, 10, { fixed: true });
  assert.ok(Math.abs(threatOf(m, p.hero) - 10 * THREAT.class.bouncer) < 1e-9 && Math.abs(threatOf(n, p.hero) - threatOf(m, p.hero) * THREAT.around) < 1e-9);
  assert.equal(threatOf(far, p.hero) + threatOf(calm, p.hero), 0);
});
test('healing counts half, shared out between the monsters of the fight', () => {
  const p = party('hexer', ['mender'], { foes: 2 }), [m, n] = p.mobs, heal = p.help[0];
  for (const x of p.mobs) C.dealDamage(p.w, p.hero, x, 100, { fixed: true });
  p.hero.hp -= 400; const before = p.hero.hp; C.heal(p.w, heal, p.hero, 50, { canCrit: false }); const got = p.hero.hp - before;
  assert.ok(Math.abs(threatOf(m, heal) - got * THREAT.heal / 2) < 1e-6 && Math.abs(threatOf(n, heal) - threatOf(m, heal)) < 1e-6);
  const idle = F.makeMonster(p.w, MONSTER.weevil_rat, { x: 90, z: 90, level: 20 }); C.heal(p.w, heal, p.hero, 50, { canCrit: false });
  assert.equal(threatOf(idle, heal), 0, 'a monster nobody is fighting hears nothing');
});
test('a taunt turns it at once, holds it, and leaves the taunter on top', () => {
  const p = party('hexer', ['bouncer']), m = p.mobs[0], tank = p.help[0];
  tank.x = 1; tank.z = -2; C.dealDamage(p.w, p.hero, m, 5000, { fixed: true }); F.stepMonster(p.w, m, 0.05, move); assert.equal(m.autoTarget, p.hero.id);
  assert.ok(F.cast(p.w, tank, 'not_on_the_list', m.id).ok); assert.equal(m.autoTarget, tank.id);
  C.dealDamage(p.w, p.hero, m, 9000, { fixed: true }); F.stepMonster(p.w, m, 0.05, move); assert.equal(m.autoTarget, tank.id, 'held');
  p.w.t += THREAT.hold + 0.1; F.stepMonster(p.w, m, 0.05, move); assert.equal(m.autoTarget, p.hero.id, 'and then it is about threat again');
});
test('when its target falls it goes for the next on its list; whoever vanishes is forgotten; home again it starts afresh', () => {
  const p = party('hexer', ['bouncer', 'mender']), m = p.mobs[0], [tank, heal] = p.help;
  C.dealDamage(p.w, p.hero, m, 50, { fixed: true }); C.dealDamage(p.w, tank, m, 50, { fixed: true }); C.dealDamage(p.w, heal, m, 5, { fixed: true });
  F.stepMonster(p.w, m, 0.05, move); assert.equal(m.autoTarget, tank.id);
  C.slay(p.w, tank, m); F.stepMonster(p.w, m, 0.05, move); assert.equal(m.autoTarget, p.hero.id);
  C.lose(p.w, p.hero); assert.equal(threatOf(m, p.hero), 0); F.stepMonster(p.w, m, 0.05, move); assert.equal(m.autoTarget, heal.id);
  m.x = 60; F.stepMonster(p.w, m, 0.05, move); assert.ok(m.evading && !m.threat && m.autoTarget == null);
});
test('the Cart Golem keeps most of it off its Wrangler', () => {
  const p = party('wrangler', []);
  assert.ok(F.cast(p.w, p.hero, 'call_the_cart').ok); for (let i = 0; i < 60; i++) F.stepWorld(p.w, 0.05);
  const share = p.run(60, { from: 8 }); if (process.env.SHOW) console.log(share);
  assert.ok(share.pet > 0.6, JSON.stringify(share));
});
test('monsters hit 10% harder than 6 + 3.6 a level, and heal as before; every price is 20% up', () => {
  assert.ok(Math.abs(F.monsterStats(MONSTER.weevil_rat, 10, {}).hit - 42 * 1.1) < 1e-9);
  const cost = (c, id) => CLASSES[c].abilities.find(a => a.id === id).cost;
  assert.deepEqual([cost('shoplifter', 'backstab'), cost('butcher', 'prime_cut'), cost('hexer', 'final_notice'), cost('mender', 'second_shift'), cost('bouncer', 'not_on_the_list')], [48, 30, 60, 180, 12]);
});
