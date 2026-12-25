// What lives in the rivers and lakes (js/world-water.js, tools/art/mon_water.py): every wet zone has its own, their models are
// whole and light enough, they are found in the water and nowhere else, and the first ones are fair to a new character.
//   node --test aisle-of-the-damned/tools/water-monsters.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as W from '../js/world.js';
import * as F from '../js/fight.js';
import { WATER_MONSTERS, WATER_RARES } from '../js/world-water.js';
import { ZONE_WATER } from '../js/water.js';
import { SWIM_LINES } from '../js/swim-lines.js';
import { FISH_DEPTH } from '../js/swim.js';
import { buildZone } from '../js/zone.js';
import { createGame } from '../js/game.js';
import { CLASSES } from '../js/classes.js';
import { GOODS } from '../js/data.js';

const MODELS = [...new Set(WATER_MONSTERS.map(m => m.model))].sort();
const zones = Object.keys(ZONE_WATER).map(buildZone);

test('two kinds a zone, one where there is only a river of the small sort, each of its own shape', () => {
  for (const [id, [, lakes, half]] of Object.entries(ZONE_WATER)) {
    const mine = WATER_MONSTERS.filter(m => m.zone === id), [lo, hi] = W.ZONE[id].levels;
    assert.equal(mine.length, lakes ? 2 : 1, `${id}: ${mine.length} (river ${half} m)`);
    assert.equal(new Set(mine.map(m => m.model)).size, mine.length, id + ': two looks');
    for (const m of mine) {
      assert.ok(m.levels[0] >= lo && m.levels[1] <= hi, `${m.id}: ${m.levels} in ${lo}-${hi}`);
      assert.ok(m.text && m.goods.length && m.goods.every(g => GOODS[g]) && m.abilities.every(a => W.ABILITIES[a]), m.id);
      assert.equal(W.MONSTER[m.id].water, 'fish');
    }
  }
  assert.ok(WATER_MONSTERS.every(m => ZONE_WATER[m.zone]));
  assert.equal(new Set(W.MONSTERS.map(m => m.name)).size, W.MONSTERS.length, 'no name twice');
  assert.equal(new Set(WATER_MONSTERS.map(m => m.model + m.tint)).size, WATER_MONSTERS.length, 'no look twice');
});

test('no hide, herb or ore of a zone changed for them', () => {
  for (const m of WATER_MONSTERS) assert.ok(!m.skin, m.id);
});

test('six models: every clip, a waterline, inside the budgets', () => {
  assert.equal(MODELS.length, 6);
  for (const n of MODELS) {
    assert.ok(F.BLOCKOUT_MODELS.has(n), n + ' is a model the game has');
    assert.ok(SWIM_LINES[n] > 0.2 && SWIM_LINES[n] < 0.8, n + ' has a waterline');
    const b = fs.readFileSync(new URL(`../assets/blockout/${n}.glb`, import.meta.url)), js = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
    const clips = Object.fromEntries(js.animations.map(a => [a.name, a])), len = c => Math.max(...clips[c].samplers.map(s => js.accessors[s.input].max[0]));
    for (const c of ['idle', 'swim', 'move', 'attack', 'hit', 'death']) assert.ok(clips[c], `${n}: ${c}`);
    assert.ok(len('swim') >= 0.8 && len('swim') <= 1.6, `${n}: swim lasts ${len('swim')}`);
    assert.equal(len('move'), len('swim'));
    const tris = js.meshes.flatMap(m => m.primitives).reduce((s, p) => s + js.accessors[p.indices].count / 3, 0);
    assert.ok(tris <= 9000 && js.materials.length <= 6 && b.length <= 450 * 1024, `${n}: ${tris} tris, ${js.materials.length} materials, ${b.length} bytes`);
  }
});

test('they are met in the deep of their own zone, all of them, and nowhere on land', () => {
  const fish = new Set(WATER_MONSTERS.map(m => m.id)), met = new Set();
  for (const z of zones) for (const c of z.camps) for (const m of c.members) {
    assert.equal(fish.has(m.def), !!c.water, `${z.id}: ${m.def}`);
    if (c.water) { met.add(m.def); assert.ok(z.water.depth(m.x, m.z) >= FISH_DEPTH, `${z.id}: ${m.def} at ${m.x},${m.z}`); assert.equal(W.MONSTER[m.def].zone, z.id); }
  }
  assert.deepEqual([...fish].filter(id => !met.has(id)), [], 'every kind is out there');
});

test('a named one in a few zones, with spots in the deep', () => {
  for (const [id, [def, name]] of Object.entries(WATER_RARES)) {
    const z = zones.find(q => q.id === id), r = z.rares.find(q => q.water);
    assert.equal(W.MONSTER[def].zone, id);
    assert.ok(r && r.def === def && r.name === name && r.spots.length >= 2, id + ': ' + r?.spots.length);
    for (const [x, zz] of r.spots) assert.ok(z.water.depth(x, zz) >= FISH_DEPTH);
  }
  for (const z of zones) if (!WATER_RARES[z.id]) assert.ok(!z.rares.some(r => r.water), z.id);
});

for (const { id: race, startZone } of W.RACES) {
  test(`${race}: a new character of every class wins against the first thing in the water`, async () => {
    const z = zones.find(q => q.id === startZone), first = z.camps.filter(c => c.water).flatMap(c => c.members).sort((a, b) => a.level - b.level)[0];
    for (const cls of Object.keys(CLASSES)) {
      const G = createGame({ seed: 77 });
      await G.start({ name: 'Diver' + race + cls, race, cls, ruleset: 'pve' }); G.popup = null;
      if (first.level > 1) { G.char.level = first.level; G.rebuildHero(); }
      G.enter('field', { zone: startZone }); G.popup = null;
      for (const e of G.world.ents) if (e.kind === 'monster') { e.alive = false; e.despawn = true; }
      if (G.stream) G.stream.update = () => {};
      G.respawns = [];
      const h = G.hero; h.x = first.x; h.z = first.z; h.hp = h.maxHp;
      let at = [first.x + 1.5, first.z]; for (let a = 0; a < 6.28; a += 0.4) if (z.water.depth(first.x + Math.cos(a) * 3, first.z + Math.sin(a) * 3) >= FISH_DEPTH) { at = [first.x + Math.cos(a) * 3, first.z + Math.sin(a) * 3]; break; }
      const t = F.makeMonster(G.world, W.MONSTER[first.def], { x: at[0], z: at[1], level: first.level });
      G.step(0.05); G.attack(t);
      const skill = G.abilityList()[0]; let secs = 0;
      for (let i = 0; i < 1200 && t.alive && !G.deathReport; i++, secs += 0.05) {
        if (i % 5 === 0 && !h.casting && !G.moveTo && (skill.target !== 'ally' || h.hp < 0.8 * h.maxHp)) G.cast(0, true);
        G.step(0.05);
      }
      assert.ok(!t.alive && !G.deathReport, `${cls} against ${first.def} L${first.level}: ${t.hp}/${t.maxHp} left after ${secs.toFixed(0)} s, hero ${Math.round(h.hp)}/${h.maxHp}`);
    }
  });
}
