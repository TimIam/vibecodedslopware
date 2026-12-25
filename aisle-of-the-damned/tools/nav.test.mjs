import test from 'node:test';
import assert from 'node:assert/strict';
import { outdoorSurface, pathTo } from '../js/nav.js';
import { createGame } from '../js/game.js';
import { connectField } from '../js/field-session.js';
import { toWorld, plotById } from '../js/city.js';

// A new character has no store (docs/MASSIVE-WORLD.md section 5): rent a market stall on the square, facing +x.
async function rentStall(G) {
  G.enter('town');
  await G.loadProps('brindlemarket');
  G.char.gold = 500;
  const pr = [...G.props.values()].find(p => p.city === 'brindlemarket' && p.tier === 'stall' && p.mode === 'city' && p.for_rent && Math.abs(plotById(p.id).rot - Math.PI / 2) < 0.01);
  assert.ok((await G.property.rent(pr.id)).ok);
  return plotById(pr.id);
}

const divided = (x, z) => Math.abs(x) <= 10 && Math.abs(z) <= 10 && Math.abs(x) >= 1;

test('outdoor sweeps catch thin crossings and glancing steps slide around a wall', () => {
  const free = outdoorSurface([{ x: 0, z: 0, r: 1 }], 60, 60, .4);
  assert.equal(free(-1.5, 0) && free(1.5, 0), true);
  assert.equal(free.clearLine(-1.5, 0, 1.5, 0), false);
  assert.equal(free.clearLine(0, 2, 59.61, 2), false);
  let x = -2, z = .7;
  for (let i = 0; i < 60; i++) {
    const [nx, nz] = free.step(x, z, .1, 0);
    assert.ok(free.clearLine(x, z, nx, nz));
    x = nx; z = nz;
  }
  assert.ok(x > 1.5 && z >= 1.4);
});

test('walking around the store preserves legal bends across a lost packet and a shop visit', async t => {
  const G = createGame({ seed: 17 });
  await G.start({ name: 'Walker', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pvp' });
  const stall = await rentStall(G), box = { x: stall.x, z: stall.z, rot: stall.rot };
  const behind = toWorld(box, 0, -(stall.d / 2 + 2.5)).map(v => +v.toFixed(3)), side = toWorld(box, stall.w / 2 + 2.5, -(stall.d / 2 + 2.5));
  G.enter('town', { at: behind });
  const free = G.world.canStand;
  assert.ok(free(...behind));
  const calls = [];
  let now = Date.now(), interrupt = false;
  t.mock.method(Date, 'now', () => now);
  const net = {
    selfId: () => 1, onCombatHint: () => () => {}, fieldCombat: async () => ({ status: 'idle' }),
    async markField(zone, x, z, warned, skill, bends = []) {
      if (interrupt) { interrupt = false; throw Error('Connection interrupted'); }
      calls.push({ zone, x, z, bends });
      return { ok: true, eligible: false };
    },
  };
  const session = connectField(G, net, () => ({ tick() {}, update() {} }), { warn() {}, ready: () => true });
  t.after(() => session.stop());
  async function tick() {
    now += 50;
    session.tick();
    await new Promise(resolve => setImmediate(resolve));
  }
  await tick();
  // walk along the back of the building, then round it to its door (a packet is lost on the way)
  G.moveTo = { x: side[0], z: side[1] };
  for (let i = 0; i < 300 && G.moveTo; i++) {
    G.step(1/60);
    if (i === 37) interrupt = true;
    if (!(i % 3)) await tick();
  }
  const [sx, sz] = stall.step;
  G.moveTo = { x: sx, z: sz };
  for (let i = 0; i < 600 && G.moveTo; i++) {
    G.step(1/60);
    if (!(i % 3)) await tick();
  }
  assert.ok(Math.hypot(G.hero.x - sx, G.hero.z - sz) < .16);
  G.enter('shop');
  await tick();
  G.enter('town', { from: 'shop' });
  await tick();
  assert.equal(calls.at(-2).zone, 'shop');
  assert.deepEqual(calls.at(-1), { zone: 'town', x: stall.exit[0], z: stall.exit[1], bends: [] });
  assert.ok(calls.some(c => c.bends.length));
  let prev = behind;
  for (const packet of calls.slice(0, -2)) {
    assert.ok(packet.bends.length <= 32);
    let walked = 0;
    for (const next of [...packet.bends, [packet.x, packet.z]]) {
      assert.ok(free.clearLine(...prev, ...next));
      walked += Math.hypot(next[0] - prev[0], next[1] - prev[1]);
      prev = next;
    }
    assert.ok(walked <= 8);
  }
});

test('return from a shop uses the original field or town door after a roster refresh', async () => {
  const G = createGame({ seed: 7 });
  await G.start({ name: 'Visitor', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pvp' });
  await rentStall(G);
  G.enter('field', { zone: 'middling_wood', at: [0, 4] });
  G.enter('shop');
  G.interact('exit');
  assert.deepEqual([G.mode, G.zoneId, G.hero.x, G.hero.z], ['field', 'middling_wood', 0, 4]);
  G.enter('town', { at: [10, 8] });
  G.neighbors = [{ ownerId: 'first', name: 'First', shop: G.shop }];
  G.enter('visit', { ownerId: 'first' });
  G.neighbors = [];
  G.interact('exit');
  assert.deepEqual([G.mode, G.hero.x, G.hero.z], ['town', 10, 8]);
});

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
