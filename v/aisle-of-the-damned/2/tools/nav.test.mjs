import test from 'node:test';
import assert from 'node:assert/strict';
import { pathTo } from '../js/nav.js';
import { createGame } from '../js/game.js';

const divided = (x, z) => Math.abs(x) <= 10 && Math.abs(z) <= 10 && Math.abs(x) >= 1;

test('distinguishes straight paths, sealed rooms and clicks beyond the map', () => {
  assert.equal(pathTo(divided, -5, 0, -2, 0), null);
  assert.deepEqual(pathTo(divided, -5, 0, 5, 0), []);
  assert.deepEqual(pathTo(divided, -5, 0, 80, 0), []);
});

test('blocked click cancels its queued action and a new destination still works', async () => {
  const G = createGame({ seed: 7 });
  await G.start({ name: 'Walker', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  G.enter('town');
  G.world.canStand = divided;
  Object.assign(G.hero, { x: -5, z: 0 });
  G.pending = { interact: 'gate' };
  G.moveTo = { x: 5, z: 0, range: 1.6 };
  G.step(1/60);
  assert.equal(G.pending, null);
  assert.equal(G.moveTo, null);
  assert.equal(G.mode, 'town');
  assert.equal(G.hero.moving, false);
  G.moveTo = { x: -2, z: 0 };
  for (let i = 0; i < 120; i++) G.step(1/60);
  assert.equal(G.moveTo, null);
  assert.ok(Math.abs(G.hero.x + 2) <= 0.15);
});

test('an interaction buried past the last free cell cannot keep the hero walking forever', async () => {
  const G = createGame({ seed: 7 });
  await G.start({ name: 'Corner', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  G.enter('town');
  G.world.canStand = (x, z) => x <= 0 && Math.abs(z) <= 10;
  Object.assign(G.hero, { x: -3, z: 0 });
  G.pending = { interact: 'gate' };
  G.moveTo = { x: 3, z: 0, range: 1 };
  for (let i = 0; i < 180; i++) G.step(1/60);
  assert.equal(G.moveTo, null);
  assert.equal(G.pending, null);
  assert.ok(G.hero.x > -0.2 && G.hero.x <= 0);
});
