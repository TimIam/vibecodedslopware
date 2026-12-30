// Edit UI's sums (js/ui-layout.js): the grid, the edges of the screen, and a saved layout that is damaged.
import test from 'node:test'; import assert from 'node:assert/strict';
import { snap, inside, clean, STEP, EDGE } from '../js/ui-layout.js';
test('a piece snaps to the nearest line by an edge or its middle, never further than half a step', () => {
  for (let v = -30; v < 900; v += 3.7) for (const len of [28, 90, 233, 610]) { const at = snap(v, len, 1280); assert.ok(Math.abs(at - v) <= STEP / 2 + 1e-9); assert.ok([at, at + len / 2, at + len].some(x => Math.abs((x - 640) / STEP - Math.round((x - 640) / STEP)) < 1e-6)); }
  assert.equal(snap(640 - 100 + 3, 200, 1280), 540, 'the middle of the screen is a line');
});
test('whole on the screen, or from its edge when it is larger', () => {
  assert.equal(inside(-50, 100, 1000), EDGE); assert.equal(inside(990, 100, 1000), 1000 - 100 - EDGE); assert.equal(inside(400, 100, 1000), 400); assert.equal(inside(400, 2000, 1000), EDGE);
});
test('only real places come out of a save', () => {
  assert.deepEqual(clean({ chat: { x: 0.2, y: -0.1, z: 3 }, nobody: { x: 0, y: 0 }, map: { x: NaN, y: 0 }, me: null, bar: { x: 7, y: 0 } }), { chat: { x: 0.2, y: -0.1 } }); for (const bad of [null, 3, 'x', []]) assert.deepEqual(clean(bad), {});
});
