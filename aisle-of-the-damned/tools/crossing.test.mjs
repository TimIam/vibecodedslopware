// Walking over a border (js/crossing.js), without a page:  node --test tools/crossing.test.mjs
// Prints nothing but the results. tools/crossing-server.test.mjs asks the database; tools/crossing-check.mjs looks at it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Z from '../js/zone.js';
import * as W from '../js/world.js';
import * as C from '../js/combat.js';
import { createGame } from '../js/game.js';
import { CROSS, roadPoint, landing, turned } from '../js/crossing.js';
import { createForward } from '../js/forward.js';
import { attachAutoRun } from '../js/autorun.js';
import { attachFollow } from '../js/follow.js';

const DT = 1 / 30, near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not ${b}`);
async function start(cls = 'bouncer') {
  const G = createGame({ seed: 11 });
  await G.start({ name: 'Walker', race: 'hearthfolk', cls, ruleset: 'pve' }); G.popup = null;
  return G;
}
const key = G => (G.mode === 'town' ? 'town' : G.zoneId);
const goTo = (G, id, from) => (id === 'town' ? G.enter('town') : G.enter('field', { zone: id, from }));
// calm: nothing in the world but who came with the hero
const calm = G => { for (const e of G.world.ents) if (e.kind === 'monster') { e.alive = false; e.despawn = true; } if (G.stream) G.stream.update = () => {}; G.respawns = []; };
// stand on the road, back metres short of the sign and side metres to its right, and hold the keys straight out
function onRoad(G, to, back = 6, side = 0) {
  const r = roadPoint(key(G), to), h = G.hero;
  h.x = r.x - r.out[0] * back - r.out[1] * side; h.z = r.z - r.out[1] * back + r.out[0] * side; h.face = Math.atan2(...r.out);
  [G.input.dx, G.input.dz] = r.out; return r;
}
const sideOf = (r, h) => (h.z - r.z) * r.out[0] - (h.x - r.x) * r.out[1], pastOf = (r, h) => (h.x - r.x) * r.out[0] + (h.z - r.z) * r.out[1];
const walkOver = (G, secs = 6) => { const w = G.world; for (let t = 0; t < secs && G.world === w; t += DT) { G.hero.hp = G.hero.maxHp; G.step(DT); } return G.world !== w; };

const ROADS = Object.keys(W.ZONE).flatMap(z => W.ZONE[z].neighbors.map(n => [z, n.zone])); ROADS.push(['town', 'middling_wood'], ['middling_wood', 'town']);

test('the loading screen: a first visit, a dungeon, a jump; never a house, your shop, or a road you know', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../js/zone-cover.js', import.meta.url), 'utf8'), at = src.indexOf('const FAR'), end = src.indexOf('export function createZoneCover');
  const wants = new Function(src.slice(at, end).replace('export const wants', 'const wants') + '; return wants;')();      // (the rest needs a page)
  const t = (mode, was, known, walked) => wants({ mode, was, known, walked });
  assert.ok(t('field', 'field', false, true), 'first time, on foot'); assert.ok(!t('field', 'field', true, true), 'back on foot: no seam'); assert.ok(t('town', 'field', true, false), 'recall'); assert.ok(t('field', 'town', true, false), 'the coach');
  assert.ok(t('dungeon', 'field', false, false)); assert.ok(t('dungeon', 'dungeon', true, false), 'the next floor'); assert.ok(t('field', 'dungeon', false, false));
  for (const m of ['shop', 'visit', 'yard', 'duel']) { assert.ok(!t(m, 'town', false, false), 'into ' + m); assert.ok(!t('town', m, true, false), 'out of ' + m); }
});
test('zones laid out a bit at a time are the same zones', () => {
  let n = 0; while (!Z.zoneAhead('gillshade_glen', 0)) n++;
  assert.ok(n > 20, 'in many steps'); assert.equal(Z.buildZone('gillshade_glen').id, 'gillshade_glen'); assert.ok(Z.zoneAhead('gillshade_glen'));
});
test('every road, both ways: over the line on foot, in by the matching road, going on and never straight back', async () => {
  const G = await start(); let k = 0;
  assert.ok(ROADS.length > 60);
  for (const [a, b] of ROADS) {
    const way = `${a} -> ${b}`, back = roadPoint(b, a); assert.ok(roadPoint(a, b) && back, way + ' has two ends');
    goTo(G, a); calm(G); const side = [0, 1.6, -1.6][k++ % 3], r = onRoad(G, b, 5, side), h0 = G.hero, face = h0.face;
    assert.ok(walkOver(G), way + ' crossed'); assert.equal(key(G), b, way);
    const h = G.hero, [ax, az] = landing(b, a), X = G.crossed(G.crossing.last.world0);
    assert.ok(X, way); assert.ok(Math.hypot(h.x - ax, h.z - az) < 2.9, way + ' lands where the server expects it');
    assert.ok(G.world.canStand(h.x, h.z), way + ' on free ground');
    assert.ok(!G.world.canStand.clearLine || G.world.canStand.clearLine(ax, az, h.x, h.z), way + ' in a clear line from the arrival point');
    near(sideOf(back, h), -side, 0.15, way + ' the same place across the road');
    const inward = [-back.out[0], -back.out[1]], f = [Math.sin(h.face), Math.cos(h.face)];
    assert.ok(f[0] * inward[0] + f[1] * inward[1] > 0.98, way + ' facing on down the road'); near(Math.cos(h.face - face - X.turn), 1, 1e-6, way + ' turned with the world');
    near(G.input.dx * inward[0] + G.input.dz * inward[1], 1, 0.02, way + ' the keys go on'); assert.ok(h.moving, way + ' still walking');
    if (a !== 'town' && b !== 'town') assert.equal(X.turn, 0, way + ' the world keeps its north');
    calm(G); const w = G.world, x0 = h.x, z0 = h.z; for (let t = 0; t < 1; t += DT) G.step(DT);
    assert.equal(G.world, w, way + ' no bounce'); assert.ok((h.x - x0) * inward[0] + (h.z - z0) * inward[1] > 2, way + ' walks on');
  }
});
test('no bouncing: turning round at once does not take you back, walking clear or waiting does', async () => {
  const G = await start(); goTo(G, 'furrowfield'); calm(G); onRoad(G, 'millbrook_downs'); assert.ok(walkOver(G)); calm(G);
  let r = roadPoint('millbrook_downs', 'furrowfield'); [G.input.dx, G.input.dz] = r.out;
  const w = G.world; let t = 0; for (; t < CROSS.wait - 0.3; t += DT) G.step(DT);
  assert.equal(G.world, w, 'held at the border'); assert.ok(pastOf(r, G.hero) > CROSS.line, 'though over the line');
  assert.ok(walkOver(G, 1), 'after a while it opens again'); assert.equal(key(G), 'furrowfield');
  // and by walking clear of it, sooner
  calm(G); r = roadPoint('furrowfield', 'millbrook_downs'); [G.input.dx, G.input.dz] = [-r.out[0], -r.out[1]]; const w2 = G.world;
  while (pastOf(r, G.hero) > CROSS.line - CROSS.clear - 0.5) G.step(DT); assert.equal(G.world, w2); [G.input.dx, G.input.dz] = r.out; assert.ok(walkOver(G, 4));
});
test('standing on the line, walking along it or in from it goes nowhere', async () => {
  const G = await start(); goTo(G, 'furrowfield'); calm(G); const r = onRoad(G, 'millbrook_downs', -2.4), w = G.world;
  G.input.dx = G.input.dz = 0; for (let i = 0; i < 60; i++) G.step(DT); assert.equal(G.world, w);
  [G.input.dx, G.input.dz] = [-r.out[0], -r.out[1]]; for (let i = 0; i < 20; i++) G.step(DT); assert.equal(G.world, w);
});
test('a click beyond the border, and E at the sign, walk on a few steps on the other side and stop', async () => {
  const G = await start();
  for (const how of ['click', 'press']) {
    goTo(G, 'furrowfield'); calm(G); const r = onRoad(G, 'millbrook_downs', how === 'click' ? 5 : 1); G.input.dx = G.input.dz = 0;
    if (how === 'click') { G.moveTo = { x: r.x + r.out[0] * 3, z: r.z + r.out[1] * 3 }; assert.ok(walkOver(G)); } else assert.ok(G.interact(G.nearest().id));
    assert.equal(key(G), 'millbrook_downs'); calm(G); const h = G.hero, x = h.x, z = h.z, back = roadPoint('millbrook_downs', 'furrowfield');
    for (let i = 0; i < 120; i++) G.step(DT); assert.equal(G.moveTo, null); near(Math.hypot(h.x - x, h.z - z), CROSS.on, 0.6, how);
    assert.ok(pastOf(back, h) < -CROSS.on);
  }
});
test('the forward key, auto-run and a follow go over with you', async () => {
  const G = await start(), rig = { lens: 'classic', step: (x, y) => [x, y] };
  for (const [a, b] of [['furrowfield', 'millbrook_downs'], ['town', 'middling_wood']]) {      // (the gate turns you round)
    goTo(G, a); calm(G); onRoad(G, b); G.input.dx = G.input.dz = 0; const F = createForward(G); assert.ok(F.toggle());
    const w = G.world; for (let t = 0; t < 6 && G.world === w; t += DT) { [G.input.dx, G.input.dz] = F.keys(0, 0, rig); G.step(DT); }
    assert.equal(key(G), b); calm(G); const back = roadPoint(b, a), d = pastOf(back, G.hero);
    for (let i = 0; i < 60; i++) { [G.input.dx, G.input.dz] = F.keys(0, 0, rig); G.step(DT); } assert.ok(F.on); assert.ok(pastOf(back, G.hero) < d - 5, b); G.input.dx = G.input.dz = 0; F.stop();
  }
  goTo(G, 'furrowfield'); calm(G); let r = onRoad(G, 'millbrook_downs', 12); G.input.dx = G.input.dz = 0;
  const goal = { kind: 'objective', spot: 'npc', name: 'Marrow', label: 'Marrow', questId: 'q' }, inland = roadPoint('millbrook_downs', 'furrowfield');
  const A = attachAutoRun(G, { target: () => (G.zoneId === 'furrowfield' ? { ...goal, x: r.x, z: r.z, via: { to: 'millbrook_downs' } } : { ...goal, x: inland.x - inland.out[0] * 60, z: inland.z - inland.out[1] * 60 }) });
  assert.ok(A.start()); let still = 0, w = G.world;
  for (let t = 0; t < 20 && A.on; t += DT) { G.step(DT); if (G.world !== w) { w = G.world; calm(G); } if (A.on && !G.hero.moving && G.zoneId !== 'furrowfield') still++; }
  assert.equal(G.zoneId, 'millbrook_downs'); near(pastOf(inland, G.hero), -60, 4, 'ran on to the goal'); assert.ok(still <= 2, 'without a halt at the border');
});
test('a follow walks over the border after them, and not after somebody who went through a door', async () => {
  for (const where of ['millbrook_downs', 'shop']) {
    const G = await start(); goTo(G, 'furrowfield'); calm(G); const r = onRoad(G, 'millbrook_downs', 14); G.input.dx = G.input.dz = 0;
    const o = { id: 'p', name: 'Marrow', x: r.x - r.out[0] * 8, z: r.z - r.out[1] * 8, zone: 'furrowfield' };
    const A = attachFollow(G, { others: () => (o.zone === key(G) ? [o] : []), zoneOf: () => o.zone }); assert.ok(A.start(o));
    for (let t = 0; t < 12; t += DT) {
      if (o.zone === 'furrowfield') { o.x += r.out[0] * 5 * DT; o.z += r.out[1] * 5 * DT; if (pastOf(r, o) > 1) { o.zone = where; if (where !== 'shop') { const b = roadPoint(where, 'furrowfield'); o.x = b.x - b.out[0] * 5; o.z = b.z - b.out[1] * 5; } } }
      else if (where !== 'shop') { const b = roadPoint(where, 'furrowfield'); if (pastOf(b, o) > -30) { o.x -= b.out[0] * 5 * DT; o.z -= b.out[1] * 5 * DT; } }
      const w = G.world; G.step(DT); if (G.world !== w) calm(G);
    }
    if (where === 'shop') { assert.equal(A.on, false); assert.equal(G.zoneId, 'furrowfield'); }
    else { assert.ok(A.on, G.log.at(-1)?.msg); assert.equal(G.zoneId, where); assert.ok(Math.hypot(G.hero.x - o.x, G.hero.z - o.z) < 5); }
  }
});
test('the Cart Golem with its basket, hired help, cooldowns and good effects come along; dots and foes do not', async () => {
  const G = await start('wrangler'); goTo(G, 'furrowfield'); calm(G); for (let i = 0; i < 90 && !G.pet(); i++) { if (!i) assert.ok(G.cast(0, true).ok); G.step(DT); } for (let i = 0; i < 60; i++) G.step(DT); assert.ok(G.pet());
  const leek = { id: 'leek', uid: 'u1', name: 'Leek', qty: 3 }; G.char.cart.slots[2] = leek;
  const r = onRoad(G, 'millbrook_downs', 3), h = G.hero, w = G.world, p = G.pet(); p.x = h.x - r.out[0] * 2; p.y = h.z - r.out[1] * 2; p.hp = Math.round(p.maxHp * 0.5);
  h.hp = Math.round(h.maxHp * 0.6); h.cooldowns.test = w.t + 40; h.gcdUntil = w.t + 0.5; h.auras.push({ key: 'good', src: h.id, until: w.t + 30, mods: {}, group: null, radius: 0 }, { key: 'bad', src: 999, until: w.t + 30, mods: {}, dot: { damage: 1, interval: 1 }, nextTick: w.t + 9 });
  for (let i = 0; i < 90 && G.world === w; i++) G.step(DT); assert.notEqual(G.world, w);
  const n = G.hero, q = G.pet(); assert.ok(q); near(q.hp / q.maxHp, 0.5, 0.1, 'as hurt'); assert.equal(G.char.cart.slots[2], leek); assert.ok(G.cartOpen());
  const a = roadPoint('millbrook_downs', 'furrowfield'); assert.ok(pastOf(a, q) > pastOf(a, n) + 0.5, 'it still walks behind'); assert.equal(G.crossing.last.ids.get(p.id), q.id);
  near(n.hp / n.maxHp, 0.6, 0.1, 'health'); assert.ok(C.cooldownLeft(G.world, n, 'test') > 37 && C.cooldownLeft(G.world, n, 'test') < 40);
  assert.ok(n.auras.some(x => x.key === 'good' && x.src === n.id && x.until - G.world.t < 30)); assert.ok(!n.auras.some(x => x.key === 'bad'));
  assert.ok(!G.world.ents.some(e => e.kind === 'monster' && e.autoTarget === n.id));
});
test('a monster on your heels stays on its side, also when you come straight back', async () => {
  const G = await start(); goTo(G, 'furrowfield'); const r = onRoad(G, 'millbrook_downs', 4), m = G.world.ents.find(e => e.kind === 'monster' && e.alive), h = G.hero;
  m.x = h.x - r.out[0] * 3; m.y = h.z - r.out[1] * 3; m.autoTarget = h.id; h.lastCombatAt = G.world.t;
  assert.ok(G.inCombat()); assert.ok(walkOver(G), 'out of a fight on foot'); assert.equal(G.target, null);
  assert.ok(!G.world.ents.includes(m)); assert.ok(!G.world.ents.some(e => e.autoTarget === G.hero.id));
});
test('G.cross for a rider: the middle of the road, nobody walking; refused when dead or indoors', async () => {
  const G = await start(); goTo(G, 'furrowfield'); onRoad(G, 'millbrook_downs', 1, 2); G.input.dx = G.input.dz = 0;
  assert.ok(G.cross('millbrook_downs', { from: 'furrowfield', ride: true }).ok); const [x, z] = landing('millbrook_downs', 'furrowfield');
  assert.equal(G.hero.x, x); assert.equal(G.hero.z, z); assert.equal(G.moveTo, null); assert.ok(G.crossing.last.ride);
  assert.equal(G.cross('nowhere').ok, false);
  G.hero.alive = false; assert.equal(G.cross('furrowfield').ok, false); G.hero.alive = true;
  G.enter('dungeon', {}); assert.equal(G.cross('furrowfield').ok, false); assert.equal(G.mode, 'dungeon');
});
test('the nearest road is never one of the place you have just left by other means', async () => {
  const G = await start(); goTo(G, 'furrowfield'); calm(G); onRoad(G, 'millbrook_downs', 9); G.input.dx = G.input.dz = 0; for (let i = 0; i < 10; i++) G.step(DT);
  assert.equal(G.crossing.near?.to, 'millbrook_downs'); G.enter('town'); assert.equal(G.crossing.near, null); G.enter('dungeon', {}); assert.equal(G.crossing.near, null);
});
test('turning by an angle turns a face by as much', () => { const [x, z] = turned(Math.sin(1), Math.cos(1), 0.5); near(Math.atan2(x, z), 1.5, 1e-9, 'face'); });
