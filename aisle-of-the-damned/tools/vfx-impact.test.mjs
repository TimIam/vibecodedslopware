// Exercise the actual combat clock without a renderer.
import assert from 'node:assert/strict';
import { newWorld, makeHero, makeMonster, arcAttack, stepWorld, cast, TEAM } from '../js/fight.js';
import { createTwoRocks, grubbOf, stepTwoRocks, GRUBB } from '../js/grubb.js';
import { MONSTER } from '../js/world.js';

function scene() {
  const w = newWorld(19);
  const enc = createTwoRocks(w, { rock: [0, 0], otherRock: [0, 20] });
  const g = grubbOf(w, enc);
  const h = makeHero(w, 'bouncer', { x: 0, z: 5, level: 8 });
  enc.hitAt = w.t;
  enc.breathT = 0;
  stepTwoRocks(enc, w, 0.05, (e, x, z) => { e.x += x; e.z += z; });
  const ev = w.fx.find(e => e.type === 'arc' && e.fire);
  assert.ok(ev?.windup > 0);
  assert.equal(w.hazards.length, 0);
  assert.equal(h.hp, h.maxHp);
  for (let i = 0; i < 6; i++) stepWorld(w, 0.05);
  assert.equal(h.hp, h.maxHp, 'no damage during the warning');
  return { w, g, h };
}

{
  const { w, h, g } = scene();
  g.face = Math.PI;
  stepWorld(w, 0.05);
  assert.ok(h.hp < h.maxHp, 'turning after release leaves the original cone in place');
  assert.equal(w.fx.filter(e => e.type === 'dmg' && e.ability === 'fire_breath').length, 1);
  assert.equal(w.hazards.length, 1);
  assert.equal(w.hazards[0].until, w.t + GRUBB.burnSec);
  assert.equal(w.hazards[0].dps, Math.round(GRUBB.hit * 0.4));
}
{
  const { w, h } = scene();
  h.x = 5;
  stepWorld(w, 0.05);
  assert.equal(h.hp, h.maxHp, 'moving out of the aimed cone dodges the direct hit');
  assert.equal(w.hazards.length, 1);
}
{
  const { w, g, h } = scene();
  g.team = TEAM.players;
  stepWorld(w, 0.05);
  assert.equal(h.hp, h.maxHp);
  assert.equal(w.hazards.length, 0, 'an allied Grubb cannot finish the hostile cast');
}
{
  const w = newWorld(45), drake = makeMonster(w, MONSTER.ember_drakeling, { level: 20 });
  const h = makeHero(w, 'bouncer', { x: 0, z: 4, level: 20 });
  arcAttack(w, drake, 'front', 6, 45, 'fire_breath');
  assert.ok(w.fx.some(e => e.type === 'arc' && e.fire), 'other breath attacks use fire visuals');
  assert.equal(h.hp, h.maxHp);
  for (let i = 0; i < 7; i++) stepWorld(w, 0.05);
  assert.ok(h.hp < h.maxHp);
  assert.equal(w.hazards.length, 0, 'only Grubb leaves his six-second hazard');
}
console.log('Fire breath timing, sidestep, ally transition and drake checks passed.');

// Status projectiles use a deterministic clock in combat, independent of the renderer.
for (const [owner, id, kind, speed] of [
  ['mender', 'sticky_floor', 'root', 20], ['greeter', 'hold_music', 'mez', 18],
  ['stocker', 'wet_floor', 'snare', 24], ['thicket_weaver', 'web', 'root', 20],
  ['grainthief_bandit', 'net_throw', 'root', 20], ['bog_wisp', 'lullaby', 'mez', 16],
  ['mulch_crawler', 'slow_spit', 'snare', 22], ['rime_drake', 'frostbolt', 'snare', 24],
]) {
  const w = newWorld(83);
  const mob = MONSTER[owner];
  const src = mob ? makeMonster(w, mob, { level: 20 }) : makeHero(w, owner, { level: 20 });
  const tgt = makeHero(w, 'bouncer', { team: TEAM.rivals, level: 20, x: speed * 0.4 });
  const r = cast(w, src, id, tgt.id);
  assert.ok(r.ok, id + ' failed to launch: ' + r.reason);
  assert.ok(src.cooldowns[id] > w.t, id + ' cooldown starts at launch');
  for (let i = 0; i < 7; i++) stepWorld(w, 0.05);
  assert.equal(tgt.cc[kind], undefined, id + ' before impact');
  assert.equal(tgt.dr[kind], undefined, id + ' must not consume diminishing returns early');
  assert.equal(tgt.hp, tgt.maxHp, id + ' must not damage early');
  src.face = -1;
  stepWorld(w, 0.06);
  assert.equal(src.face, -1, id + ' must not turn the caster again on arrival');
  assert.equal(src.swing, 0, id + ' must not replay the throw on impact');
  assert.ok(tgt.cc[kind]?.until > w.t, id + ' applies at impact');
  assert.equal(tgt.dr[kind].level, 1);
  assert.equal(w.fx.filter(e => e.type === 'use').length, 1);
  assert.equal(w.fx.filter(e => e.type === 'cc').length, 1);
  if (['wet_floor', 'slow_spit', 'frostbolt'].includes(id)) assert.ok(tgt.hp < tgt.maxHp);
}
{
  const w = newWorld(84);
  const src = makeHero(w, 'greeter', { level: 20 });
  const tgt = makeHero(w, 'mender', { team: TEAM.rivals, level: 20, x: 15 });
  assert.ok(cast(w, src, 'hold_music', tgt.id).ok);
  stepWorld(w, 0.1);
  assert.ok(cast(w, tgt, 'sanitize', tgt.id).ok);
  for (let i = 0; i < 10; i++) stepWorld(w, 0.05);
  assert.ok(!tgt.cc.mez && !tgt.dr.mez && w.fx.some(e => e.text === 'IMMUNE'), 'immunity gained during flight blocks the hit');
}
console.log('All eight thrown status effects and immunity during flight passed.');
