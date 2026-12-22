// js/clearance.js: nothing the scenery plants may stand in a person.   node --test tools/clearance.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { standing, clashes } from '../js/clearance.js';
import { standingIn, marketFor } from '../js/game.js';
import { buildZone } from '../js/zone.js';

// a box w wide from y0 to y1 as a geometry, and a matrix that puts it at (x, z)
function box(w, y0, y1) {
  const h = w / 2, v = [], idx = [0, 1, 3, 0, 3, 2, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 3, 7, 1, 7, 5];
  for (const x of [-h, h]) for (const z of [-h, h]) for (const y of [y0, y1]) v.push([x, y, z]);
  return { attributes: { position: { count: 8, getX: i => v[i][0], getY: i => v[i][1], getZ: i => v[i][2] } }, index: { count: idx.length, getX: i => idx[i] },
    boundingSphere: { center: { x: 0, y: (y0 + y1) / 2, z: 0 }, radius: Math.hypot(h, h, (y1 - y0) / 2) } };
}
const at = (x, z, y = 0) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];

test('a trunk through somebody clashes, one a step away does not', () => {
  const who = standing([{ x: 10, z: -4 }]);
  assert.ok(clashes(who, [box(0.3, 0, 3)], at(10.1, -4)));
  assert.ok(!clashes(who, [box(0.3, 0, 3)], at(11, -4)));
});
test('a crown over the head and pebbles underfoot are fine', () => {
  const who = standing([{ x: 0, z: 0 }]);
  assert.ok(!clashes(who, [box(3, 2.2, 5)], at(0, 0)));
  assert.ok(!clashes(who, [box(1, 0, 0.12)], at(0, 0)));
});
test('raised ground is measured from the ground, not from zero', () => {
  const who = standing([{ x: 0, z: 0 }]);
  assert.ok(clashes(who, [box(0.3, 0, 3)], at(0, 0, 4)));
});
test('a merchant keeps the counter clear too, a helper has none', () => {
  const b = box(0.3, 0, 1), m = at(0.6, 0.76);
  assert.ok(clashes(standing([{ x: 0, z: 0, rot: 0, trade: 'luthier' }]), [b], m));
  assert.ok(!clashes(standing([{ x: 0, z: 0, rot: 0 }]), [b], m));
});
test('everybody who stands in a town is on the list, merchants included', () => {
  for (const id of [null, 'gillshade_glen', 'puffcap_thicket']) {
    const zone = id && buildZone(id), all = standingIn(zone), has = p => all.some(q => q.x === p.x && q.z === p.z);
    assert.ok(all.every(p => Number.isFinite(p.x) && Number.isFinite(p.z)), id);
    const market = marketFor(zone);
    assert.ok(market.length > 5 && market.every(has), id);
    if (zone) assert.ok(zone.npcs.every(has), id);
  }
});
