// Every ordinary tree of a field can be felled (js/forest.js). No browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as W from '../js/world.js';
import * as Z from '../js/zone.js';
import * as I from '../js/items.js';
import { createGame, standingIn } from '../js/game.js';
import { forestOf, REAL_TREES } from '../js/forest.js';
import { groundPlan } from '../js/solids.js';
import { CHOP, LUMBER, nodeLabel } from '../js/wild.js';

test('each zone: all its real trees and nothing else, each with wood the zone grows', () => {
  for (const z of W.ZONES) {
    const f = Z.buildZone(z.id), F = forestOf(f, standingIn(f)), plan = groundPlan(f, standingIn(f)).trees, all = F.near(0, 0, f.half * 2), wood = new Set(f.nodes.filter(n => n.kind === 'tree').map(n => n.mat));
    assert.equal(all.length, plan.filter(t => REAL_TREES[t.name]).length, z.id); assert.equal(all.length, F.count);
    assert.ok(wood.size, z.id); for (const n of all) { assert.ok(wood.has(n.mat)); assert.equal(n.tier, I.MATERIALS[n.mat].tier); assert.equal(F.byId(n.id), n); }
    assert.equal(F.byId('node:1'), null); assert.equal(F.byId('wild:999999'), null);
    console.log(z.id.padEnd(18), String(all.length).padStart(5), 'ordinary trees,', f.nodes.filter(n => n.kind === 'tree').length, 'lumber');
  }
  for (const m of ['tree_mush_red', 'coral_c', 'cactus', 'tree_crystal', 'ice_spike']) assert.ok(!REAL_TREES[m]);
});

test('felling one: skill asked for, four swings, wood and skill, sixty seconds gone; other things come first', async () => {
  const G = createGame({ seed: 5 }); await G.start({ name: 'Ash', race: 'tuskling', cls: 'bouncer', ruleset: 'pve' }); G.enter('field', { zone: 'furrowfield' });
  const h = G.hero, still = () => { for (const e of G.world.ents) if (e.kind === 'monster') e.despawn = true; }; still();
  const F = G.forest(), n = F.near(0, 0, 900).find(n => F.near(n.x, n.z, 6).length === 1 && G.zone.nodes.every(o => Math.hypot(o.x - n.x, o.z - n.z) > 8) && G.world.canStand(n.x + 1.2, n.z)); assert.ok(n);
  h.x = n.x + 1.2; h.z = n.z; const run = s => { for (let t = 0; t < s; t += 1 / 60) { still(); G.step(1 / 60); } };
  run(0.1); assert.ok(G.interactables().find(i => i.node === n.id).plain);
  if (!G.char.prof.known.includes('lumberjacking')) { assert.notEqual(G.nearest()?.node, n.id); assert.equal(G.gather(n.id).ok, false); G.learnSecondary('lumberjacking'); }
  assert.equal(G.nearest().node, n.id);
  G.interact(n.id); assert.equal(h.chopping?.node, n); run(CHOP.secs + 0.2);
  assert.ok(G.counts()[n.mat] > 0); assert.ok(F.down.has(n)); assert.equal(G.nodeReady(n), false); assert.notEqual(G.nearest()?.node, n.id);
  run(61); assert.ok(G.nodeReady(n));
});

test('a tree is called what it is, and no wood is named after a species it may not come from', () => {
  const species = /pine|oak|\bash\b|birch|willow|spruce|linden|acacia|apple/i, prof = { known: ['lumberjacking'], secondary: {} };
  for (const m of W.GATHER.wood) { assert.equal(m.name, I.MATERIALS[m.id].name); assert.ok(!species.test(m.name), m.name); assert.ok(LUMBER[m.id], m.id); }
  for (const [model, name] of Object.entries(REAL_TREES)) {
    assert.equal(/pine|spruce|fir\b/i.test(name), /^tree_pine/.test(model), `${model} is called ${name}`);
    for (const { id } of W.GATHER.wood) { const said = nodeLabel({ kind: 'tree', plain: true, name, mat: id, prof: 'lumberjacking', tier: 1 }, prof); if (!/^tree_pine/.test(model)) assert.ok(!/pine|spruce/i.test(said), said); }
  }
  for (const q of W.QUESTS) if (q.objective.gather) assert.ok(!/Crate Pine|Bone-Ash|Ember Oak/i.test(q.title + q.text), q.id);
  for (const id of ['q_pine_for_the_pier', 'q_bone_ash_wood', 'q_ember_oak']) assert.ok(W.QUESTS.some(q => q.id === id), id + ' keeps its id: the server knows it');
  assert.equal(I.nameNow('Ember Oak'), 'Emberwood'); assert.equal(I.nameNow('Mossbark'), 'Mossbark');
});
