// Passersby walk round what stands in the street (Tim: "fix the passersby walking through trees and stalls too").
import test from 'node:test'; import assert from 'node:assert/strict';
import * as T from '../js/townsfolk.js';
import { floorPlan, standing } from '../js/clearance.js';
import { CITY, standingIn } from '../js/game.js';

// a crate 1 m wide and 1 m tall as plain accessors (what three.js geometries look like from here)
const crate = (() => { const P = []; for (const y of [0, 1]) for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) P.push([x, y, z]); const I = []; for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; I.push(k, n, n + 4, k, n + 4, k + 4); }
  return { id: 1, attributes: { position: { count: 8, getX: i => P[i][0], getY: i => P[i][1], getZ: i => P[i][2] } }, index: { count: I.length, getX: i => I[i] } }; })();
const at = (x, z, a = 0, s = 1) => [s * Math.cos(a), 0, -s * Math.sin(a), 0, 0, s, 0, 0, s * Math.sin(a), 0, s * Math.cos(a), 0, x, 0, z, 1];

test('the floor plan marks a thing where it stands, turned and scaled as it is drawn', () => {
  const f = floorPlan([-20, -20, 20, 20]); f.add([crate], at(5, 3)); f.add([crate], at(-6, -4, Math.PI / 4, 2));
  assert.ok(f.hit(5.6, 3, 0.3)); assert.ok(!f.hit(6.4, 3, 0.3)); assert.ok(!f.hit(0, 0, 0.3));
  assert.ok(f.hit(-6 + 1.4, -4, 0.2), 'the corner of the turned crate'); assert.ok(!f.hit(-6 + 1.2, -4 + 1.2, 0.2), 'and nothing beside it');
});
test('a way goes round what is on the line, and there is none through a fence', () => {
  const ok = (x, z) => Math.hypot(x, z) > 1.2, way = T.wayRound(ok, [-4, 0], [4, 0]);
  assert.ok(way.length >= 2); assert.deepEqual(way.at(-1), [4, 0]);
  let p = [-4, 0], len = 0; for (const q of way) { for (let t = 0; t <= 1; t += 0.05) assert.ok(ok(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)); len += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; }
  assert.ok(len < 9.5, 'no detour longer than it need be: ' + len);
  assert.equal(T.wayRound((x) => Math.abs(x) > 0.5, [-4, 0], [4, 0]), null);
});
test('in Brindlemarket nobody walks through a crate, a merchant or a wall, and everybody keeps moving', () => {
  const things = floorPlan([-CITY.half[0], -CITY.half[1], CITY.half[0], CITY.half[1]]), who = standing(standingIn(null)), place = T.placeOfGame('town', null, CITY, []);
  let n = 0; for (const [i, q] of T.buildPlan(place).nodes.entries()) if (i % 3 === 0) { things.add([crate], at(q.x + 1.5, q.z + 0.4, i)); n++; }
  assert.ok(n > 100);
  const sim = T.createFolk(place); sim.avoid({ things, who });
  const start = sim.walkers.map(w => [w.x, w.z]); let bad = 0, seen = 0;
  for (let i = 0; i < 60 * 90; i++) { sim.step(1 / 60, {}); if (i % 20) continue; for (const w of sim.all()) { if (w.hidden || w.post) continue; seen++; if (things.hit(w.x, w.z, 0.2) || who.near(w.x, w.z, 0.2).length || !place.free(w.x, w.z)) bad++; } }
  assert.ok(bad / seen < 0.002, `${bad} of ${seen}`);
  const still = sim.walkers.filter((w, i) => Math.hypot(w.x - start[i][0], w.z - start[i][1]) < 1).length;
  assert.ok(still < sim.walkers.length * 0.12, still + ' never got anywhere');
});
