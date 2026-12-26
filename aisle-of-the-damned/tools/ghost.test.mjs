// The ghost run (js/ghost.js): node --test tools/ghost.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { exposed } from '../js/field-session.js';
import * as D from '../js/data.js';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';

const DT = 1 / 30;
async function dead({ seed = 71, at = [200, -150], bag = true, cls = 'bouncer' } = {}) {
  const G = createGame({ seed });
  await G.start({ name: 'Boo' + seed, race: 'hearthfolk', cls, ruleset: 'pve' });
  G.char.bag.slots.fill(null); if (bag) G.give(D.makeGood('mimic_teeth', 2));
  G.hero.x = at[0]; G.hero.z = at[1]; kill(G);
  return G;
}
const foe = G => G.world.ents.find(e => e.kind === 'monster' && e.alive && !e.def?.livestock) || F.makeMonster(G.world, Object.values(D.MONSTERS)[0], { x: G.hero.x + 1, z: G.hero.z, level: 1 });
function kill(G) { G.hero.hp = 1; G.hero.mitigation = 0; C.dealDamage(G.world, foe(G), G.hero, 1e6, { direct: false }); G.step(DT); }

test('you wake as a ghost and come alive at your body, with your things', async () => {
  const G = await dead(), h = G.hero;
  assert.ok(G.char.ghost && h.ghost && h.alive && G.deathReport.ghost);
  assert.ok(Math.abs(G.char.ghost.x - 200) < 1 && Math.hypot(h.x, h.z) < 30);
  assert.equal(G.interact('ghost:body'), false, 'too far off');
  assert.ok(G.char.ghost);
  h.x = 202; h.z = -150;
  assert.equal(G.nearest().id, 'ghost:body');
  await G.interact('ghost:body');
  assert.ok(!G.char.ghost && !h.ghost);
  assert.equal(h.hp, Math.round(h.maxHp / 2));
  assert.equal(G.bodies().length, 0); assert.equal(G.char.bag.slots.filter(Boolean).length, 1);
});

test('an empty bag still leaves something to run back to', async () => {
  const G = await dead({ bag: false, seed: 72 });
  assert.equal(G.bodies().length, 0);
  assert.equal(G.bodyHere().x, G.char.ghost.x); assert.equal(G.bodiesShown().length, 1); assert.ok(G.bodiesShown()[0].look.cls);
  G.hero.x = G.char.ghost.x; G.hero.z = G.char.ghost.z;
  await G.interact(G.nearest().id);
  assert.ok(!G.char.ghost); assert.equal(G.bodiesShown().length, 0); assert.equal(G.bodyHere(), null);
});

test('monsters neither see nor hurt a ghost, and it does nothing to them', async () => {
  const G = await dead({ seed: 73 }), h = G.hero, m = foe(G);
  h.x = m.x + 1; h.z = m.z;
  for (let i = 0; i < 150; i++) G.step(DT);
  assert.equal(h.hp, h.maxHp); assert.notEqual(m.autoTarget, h.id);
  assert.equal(C.dealDamage(G.world, m, h, 50, { direct: true }), 0);
  const hp = m.hp; G.attack(m); assert.equal(G.cast(0).ok, false);
  for (let i = 0; i < 90; i++) G.step(DT);
  assert.equal(m.hp, hp);
  await G.comeAlive(); h.x = m.x + 1; h.z = m.z;
  for (let i = 0; i < 90 && m.autoTarget !== h.id; i++) G.step(DT);
  assert.equal(m.autoTarget, h.id, 'alive again, it is seen again');
});

test('hands off: no gathering, trolley, doors, recall or potions; the roads are open and the ghost stays one', async () => {
  const G = await dead({ seed: 74 }), node = G.zone.nodes[0], npc = G.interactables().find(o => o.kind === 'giver' || o.kind === 'story');
  assert.equal(G.gather(node.id).ok, false); assert.equal(G.mountUp().ok, false); assert.equal(G.recall().ok, false); assert.equal(G.useConsumable(0).ok, false);
  if (npc) { G.hero.x = npc.x; G.hero.z = npc.z; assert.equal(G.interact(npc.id), false); }
  G.deathReport = null; const to = G.travelOptions()[0].to; assert.ok(G.travel(to, { walk: true }).ok); G.step(DT);
  assert.ok(G.hero.ghost && G.char.ghost); assert.equal(G.bodyHere().zone, G.char.ghost.zone);
});

test('coming alive where you woke: offered after a while, costs wear, and the body waits', async () => {
  const G = await dead({ seed: 75 }), has = () => G.interactables().some(o => o.id === 'ghost:here');
  assert.ok(!has()); for (let i = 0; i < 9 / DT; i++) G.step(DT); assert.ok(has());
  const wear = G.char.wear; assert.equal(G.nearest().id, 'ghost:here'); await G.interact('ghost:here');
  assert.ok(!G.char.ghost && G.char.wear > wear); assert.equal(G.bodies().length, 1);
});

test('a ghost outlives a reload, and ends when the body\'s time is up', async () => {
  const G = await dead({ seed: 76 });
  assert.deepEqual(JSON.parse(JSON.stringify(G.snapshot().ghost)).zone, G.char.ghost.zone);
  G.char.ghost.until = Date.now() - 1; G.step(DT); assert.ok(!G.char.ghost && !G.hero.ghost);
});

test('any door that is not a road, a dungeon death: no ghost', async () => {
  const G = await dead({ seed: 77 }); G.enter('dungeon', { dungeon: 'dun_root_cellar' }); assert.ok(!G.char.ghost && !G.hero.ghost);
  kill(G); assert.ok(G.deathReport && !G.char.ghost);
});

test('nobody can attack a ghost: neither yours nor another player\'s is exposed', () => {
  const G = { mode: 'field', zone: {}, hero: { x: 90, z: 0 }, char: { ghost: null } }, o = { x: 80, z: 0, real: true };
  assert.ok(exposed(G) && exposed(G, o) && exposed(G, { x: 90, z: 0 }));
  G.char.ghost = {}; assert.ok(!exposed(G) && !exposed(G, { x: 90, z: 0 }) && exposed(G, o));
  G.char.ghost = null; o.ghost = true; assert.ok(!exposed(G, o));
});
