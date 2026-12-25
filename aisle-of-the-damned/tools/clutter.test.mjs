// js/solids.js groundPlan: set dressing stands where it belongs, seldom, and never in the way.   node --test tools/clutter.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZone, ZONE_LAYOUT, fieldFree } from '../js/zone.js';
import { groundPlan, RULES, HERD, APART } from '../js/solids.js';
import { PLAZA_R, CAPITAL_R } from '../js/scale.js';
import { THEMES } from '../js/scenery-themes.js';
import { standingIn } from '../js/game.js';

const zones = Object.keys(ZONE_LAYOUT).map(id => buildZone(id)), plans = new Map(zones.map(z => [z, groundPlan(z, standingIn(z))]));
const HUB = z => (z.cityLayout ? CAPITAL_R : PLAZA_R) + 32;      // round a hub is not the wilds
const near = (list, x, z, r) => list.some(p => Math.hypot(p.x - x, p.z - z) < r);

test('every kind of set dressing has a rule, and none is repeated all over a zone', () => {
  for (const z of zones) {
    const n = {}; for (const c of plans.get(z).clutter) n[c.name] = (n[c.name] || 0) + 1;
    for (const name of THEMES[z.theme].dressing) {
      assert.ok(RULES[name], name + ' has no rule');
      if (!HERD.test(name)) assert.ok(n[name] > 0 && n[name] <= 150, `${z.id}: ${n[name]} x ${name}`);      // there used to be 390 to 650 of each
    }
  }
});
test('two groups of a kind keep their distance out in the wilds', () => {
  for (const z of zones) for (const name of ['beehive', 'woodpile', 'trough']) {
    const at = plans.get(z).clutter.filter(c => c.name === name && Math.hypot(c.x, c.z) > HUB(z) && !near(z.pois, c.x, c.z, 60));
    at.forEach((a, i) => at.forEach((b, j) => { const d = Math.hypot(a.x - b.x, a.z - b.z); if (j < i) assert.ok(d < 6 || d >= APART, `${z.id}: ${name} ${d.toFixed(1)} m apart`); }));
  }
});
test('hives stand in twos and threes, by a farm, a mill, a grove or trees', () => {
  for (const z of zones) {
    const P = plans.get(z), hives = P.clutter.filter(c => c.name === 'beehive');
    for (const h of hives) {
      const g = hives.filter(o => Math.hypot(o.x - h.x, o.z - h.z) < 6).length; assert.ok(g >= 2 && g <= 6, `${z.id}: ${g} hives together`);
      assert.ok(Math.hypot(h.x, h.z) < HUB(z) || near(z.pois, h.x, h.z, 60) || near(P.trees, h.x, h.z, 12), `${z.id}: a hive in the middle of nowhere`);
    }
  }
});
test('nothing stands in a road, a wall, water, a person, a node or a spawn', () => {
  for (const z of zones) for (const c of plans.get(z).clutter) {
    const at = `${z.id}: ${c.name} at ${c.x.toFixed(1)}, ${c.z.toFixed(1)}`;
    assert.ok(fieldFree(z, c.x, c.z, 0.4), at + ' in a wall');
    assert.ok(!near(z.npcs, c.x, c.z, 1.4) && !near(z.nodes, c.x, c.z, 0.9) && !near(z.exits, c.x, c.z, 2.4) && !near(z.dungeons, c.x, c.z, 2.6), at + ' in the way');
    if (z.water) assert.ok(z.water.depth(c.x, c.z) < 0, at + ' in the water');
  }
});
test('the same zone gives the same ground, and it has its trees and rocks', () => {
  const z = buildZone('middling_wood'), a = plans.get(zones.find(q => q.id === z.id)), b = groundPlan({ ...z }, standingIn(z));
  assert.deepEqual(a.clutter, b.clutter); assert.deepEqual(a.trees, b.trees);
  assert.ok(a.trees.length > 17000, a.trees.length + ' trees');
  for (const q of zones) assert.equal(plans.get(q).rocks.length, q.decor.filter(d => d.type === 'rock').length);
});
