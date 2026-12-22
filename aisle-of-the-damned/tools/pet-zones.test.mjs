// The Cart Golem goes where its Wrangler goes (Tim: it vanished when walking into a house, with things in its basket).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import * as C from '../js/combat.js';

async function start() {
  const G = createGame({ seed: 11 });
  await G.start({ name: 'Herder', race: 'hearthfolk', cls: 'wrangler', ruleset: 'pve' }); G.popup = null;
  const run = s => { for (let t = 0; t < s; t += 0.05) { G.hero.hp = G.hero.maxHp; G.step(0.05); } };
  assert.ok(G.cast(0, true).ok); run(3); assert.ok(G.pet(), 'the golem is out');
  return { G, run, gap: () => Math.hypot(G.pet().x - G.hero.x, G.pet().z - G.hero.z) };
}
test('through every kind of door and road and back, with its basket, health, stance and cooldowns', async () => {
  const { G, run, gap } = await start();
  const leek = { id: 'leek', uid: 'u1', name: 'Leek', qty: 3 }; G.char.cart.slots[2] = leek;
  G.petCommand('passive', true); G.petAutocast('rattle', false);
  G.pet().hp = Math.round(G.pet().maxHp * 0.4); G.pet().cooldowns.rattle = G.world.t + 60;
  const places = [['town'], ['visit', { ownerId: null }], ['town', { from: 'visit' }], ['loft'], ['shop'], ['field', { zone: 'middling_wood' }], ['field', { zone: 'furrowfield' }], ['dungeon', {}], ['town', { from: 'dungeon' }]];
  for (const [mode, opts = {}] of places) {
    if (mode === 'visit') opts.ownerId = G.neighbors[0]?.ownerId;
    const old = G.world, got = G.enter(mode, opts);
    if (got !== mode) continue;                          // no flat or store in this save
    assert.notEqual(G.world, old); const p = G.pet(); assert.ok(p, 'here in ' + mode);
    assert.ok(gap() < 3 && G.world.canStand(p.x, p.y), 'beside its owner, on free ground: ' + mode);
    assert.ok(G.cartOpen()); assert.equal(G.char.cart.slots[2], leek, 'the basket came too');
    assert.equal(p.stance, 'passive'); assert.equal(p.autocast.rattle, false);
    assert.ok(Math.abs(p.hp / p.maxHp - 0.4) < 0.02, 'as hurt as it was'); assert.ok(C.cooldownLeft(G.world, p, 'rattle') > 50);
    assert.equal(G.world.ents.filter(e => e.isPet).length, 1, 'only one');
    run(0.3); assert.equal(G.pet().kind, 'pet');
  }
});
test('it waits outside a duel and is there after; a fallen one does not come back', async () => {
  const { G, run } = await start();
  G.enter('town'); G.enter('duel'); assert.equal(G.pet(), null);
  G.enter('town', { from: 'duel' }); assert.ok(G.pet(), 'back at your side');
  run(0.2); C.dealDamage(G.world, G.pet(), G.pet(), 1e9, { school: 'physical', direct: true, fixed: true }); run(0.2);
  if (!G.pet()) { G.enter('field', { zone: 'middling_wood' }); assert.equal(G.pet(), null); } else assert.fail('it should have fallen');
});
test('no pet, no pet: a door never makes one', async () => {
  const G = createGame({ seed: 3 });
  await G.start({ name: 'Alone', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); G.enter('town'); assert.equal(G.world.ents.filter(e => e.isPet).length, 0);
});
test('indoors it goes round the shelves, never through them', async () => {
  const { G, run, gap } = await start();
  G.enter('town'); G.enter('visit', { ownerId: G.neighbors[0].ownerId });
  const free = G.world.canStand, h = G.hero, spots = [];
  for (let x = -20; x <= 20; x += 0.5) for (let z = -20; z <= 20; z += 0.5) if (free(x, z)) spots.push([x, z]);
  assert.ok(spots.length > 40);
  let through = 0;
  for (let k = 1; k <= 6; k++) {
    [h.x, h.z] = spots[Math.floor(spots.length * k / 7)];
    for (let t = 0; t < 8; t += 0.05) { G.step(0.05); if (!free(G.pet().x, G.pet().z)) through++; }
    assert.ok(gap() < 4.5, `reached its owner (${gap().toFixed(1)} m)`);
  }
  assert.equal(through, 0, 'never inside a fixture');
});
test('a rider does not lose it, and one left far behind is put back at your side', async () => {
  const { G, run, gap } = await start();
  G.enter('field', { zone: 'middling_wood' }); run(0.2);
  const w = G.world; w.canStand = null;
  for (let t = 0; t < 12; t += 0.05) { G.hero.x += 9.2 * 0.05; G.step(0.05); assert.ok(gap() < 14, `keeps up (${gap()})`); }
  G.hero.x += 90; run(0.2); assert.ok(gap() < 5 && gap() > 0.9, `beside you, not in you (${gap()})`);
});
