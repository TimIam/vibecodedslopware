// How bodies are drawn over the edge of a cliff (js/leap-view.js), without a browser.
//   node --test tools/leap-view.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import { Body, flightAt, stepBetween, topOf, landing, falling, fallPose, shade, FAR, DOWN_AT } from '../js/leap-view.js';
import { Leap, G, landing as spot } from '../js/leap.js'; import { landOf } from '../js/land.js'; import { height, rising, JUMP, DOWN } from '../js/jump.js';
const near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} is not ${b}`);
const cliff = h => (x, z) => (x < 0 ? h : 0) + 0.3 * x;      // a slope with a cliff in it at x = 0, high on the left
const land = at => ({ at });
const HZ = [20, 30, 60, 144, 240];
function walk(at, x0, x1, v, hz, o = {}) { const b = new Body(), dir = Math.sign(x1 - x0), out = []; b.put(at, x0, 0); for (let t = 0, x = x0; t < 3; t += 1 / hz) { x = dir > 0 ? Math.min(x1, x0 + v * t) : Math.max(x1, x0 - v * t); const f = o.hop ? o.hop(t) : {}; b.see(1 / hz, at, x, 0, f); out.push({ t, x, y: b.y, vy: b.vy, air: b.air, hit: b.hit, g: b.g, level: b.level }); } return out; }

test('a slope, however steep, is no edge; a cliff is, both ways', () => {
  const steep = (x, z) => 3 * x + Math.sin(z); assert.equal(stepBetween(steep, -1, 0, 1, 0.5), 0);
  near(stepBetween(cliff(7), -0.4, 0, 0.5, 0), -7, 0.02); near(stepBetween(cliff(7), 0.4, 0, -0.5, 0), 7, 0.02); assert.equal(stepBetween(cliff(7), 1, 0, 1, 0), 0);
});
test('on ordinary ground a body is exactly at the height of the ground, with no lag', () => {
  for (const id of ['furrowfield', 'middling_wood']) { const L = landOf(id); assert.ok(L); const b = new Body(); let n = 0; for (let k = 0; k < 40; k++) { let x = -150 + k * 7, z = -140 + (k * 53) % 280, a = k; b.put(L.at, x, z); for (let i = 0; i < 200; i++) { x += Math.cos(a) * 0.1; z += Math.sin(a) * 0.1; if (L.edgeNear(x, z, 0.6)) break; b.see(1 / 60, L.at, x, z); assert.equal(b.y, L.at(x, z)); assert.equal(b.air, false); n++; } } assert.ok(n > 3000, `${n} steps`); }
});
test('off a cliff it falls, by the same gravity at every frame rate, and lands on the ground', () => {
  for (const h of [0.6, 3, 9]) for (const hz of HZ) {
    const w = walk(cliff(h), -2, 3, 6, hz), air = w.filter(q => q.air), hit = w.find(q => q.hit); assert.ok(hit, `${h} m at ${hz}`);
    near(air.length / hz, Math.sqrt(2 * (h - 0.3) / G), Math.max(0.09, 2 / hz), 'seconds in the air'); near(hit.hit, Math.sqrt(2 * G * h), 2.2 + G / hz, 'how hard');
    for (let i = 1; i < w.length; i++) { assert.ok(w[i].y >= w[i].g - 1e-9, 'never in the ground'); assert.ok(w[i - 1].y - w[i].y <= (Math.sqrt(2 * G * h) + 3) / hz + 0.02, `no more than it falls in a frame (${(w[i - 1].y - w[i].y).toFixed(2)})`); }
  }
});
test('a jump goes over into the fall: no pop in height or speed', () => {
  const hop = t => { const u = t - 0.1; return { lift: height(u), rise: rising(u) }; };
  for (const hz of HZ) { const w = walk(cliff(5), -1.5, 3, 6, hz, { hop }); const i = w.findIndex(q => q.air); assert.ok(i > 0); near(w[i].y - w[i - 1].y, rising(w[i - 1].t - 0.1) / hz, 6 * 0.3 / hz + G / hz / hz + 0.01, `at ${hz}`); assert.ok(w.some(q => q.hit > 11)); }
});
test('up an edge it goes in an arc, soon, and comes down on top', () => {
  for (const h of [0.4, 1.2, 6]) for (const hz of HZ) {
    const at = x => (x < 0 ? h : 0), w = walk(at, 1, -3, 5, hz), i = w.findIndex(q => q.air), end = w.findIndex((q, k) => k > i && !q.air); assert.ok(i > 0 && end > i, `${h} at ${hz}`); assert.ok(w[end].t - w[i].t < 1.2, 'soon over');
    const top = Math.max(...w.map(q => q.y - at(q.x))); assert.ok(top < 0.15 * h + 0.35, `not much higher than it must (${top.toFixed(2)})`);
    for (let k = 1; k < w.length; k++) assert.ok(Math.abs(w[k].y - w[k - 1].y) < (3.2 * Math.sqrt(G * h / 2) + 2) / hz, `${h} m at ${hz}: ${(w[k].y - w[k - 1].y).toFixed(2)} in a frame`);
  }
});
test('somebody put elsewhere does not fall, nor does anybody when the land changes', () => {
  const at = cliff(8), b = new Body().put(at, -20, 0); b.see(1 / 60, at, 20, 0); assert.equal(b.air, false); assert.equal(b.y, at(20, 0));
  b.put(at, -1, 0); b.see(1 / 60, at, 1, 0, { gone: true }); assert.equal(b.air, false); assert.equal(b.y, at(1, 0));
  b.put(at, -FAR, 0); b.see(1 / 60, at, 0.1, 0); assert.equal(b.air, false);
  const flat = () => 0; b.put(at, -0.2, 0); b.see(1 / 60, flat, 0.2, 0); assert.equal(b.air, false); assert.equal(b.y, 0);
  b.put(at, -0.1, 0); b.see(1 / 60, at, 0.1, 0); assert.ok(b.air); b.see(1 / 60, at, 30, 0); assert.equal(b.air, false, 'a recall in mid-air ends the fall');
});
test('the hero in a leap: between two steps, and at every frame rate, he is where the flight has him', () => {
  const at = cliff(6), to = { x: 2.6, z: 0, edge: [0, 0] }, mk = () => { const l = new Leap(); l.start(land(at), -0.8, 0, at(-0.8, 0) + 0.4, 3, to, 6); return l; };
  const L = mk(), M = mk(); for (let i = 0; i < 30; i++) { L.step(1 / 60); const f = flightAt(M, (i + 1) / 60); for (const k of ['x', 'z', 'y']) near(L[k], f[k], 1e-9, k); assert.equal(L.down, f.down); }
  for (const hz of HZ) { const l = mk(); let acc = 0, was = null, end = 0; for (let t = 0; t < 2 && l.live; t += 1 / hz) { const f = flightAt(l, acc); if (was) near(f.y - was.y, 0, 16.5 / hz + 0.01, `${hz} at ${t.toFixed(2)}`); assert.ok(f.y >= at(f.x, f.z) - 1e-9); was = f; end = f.y; acc += 1 / hz; while (acc >= 1 / 60) { l.step(1 / 60); acc -= 1 / 60; } } near(end, at(2.6, 0), 0.7); }
});
test('every real way over a cliff: the camera\'s ground runs from the one end to the other without a step', () => {
  const free = Object.assign(() => true, { clearLine: () => true }); let down = 0, up = 0;
  for (const id of ['furrowfield', 'middling_wood']) { const L = landOf(id); for (const e of L.edges) for (const s of [1, -1]) {
    if (Math.max(e.ha, e.hb) < 0.4) continue; const mx = (e.ax + e.bx) / 2, mz = (e.az + e.bz) / 2, x = mx - e.nx * 1.6 * s, z = mz - e.nz * 1.6 * s, y = L.at(x, z) + 0.6, to = spot(L, free, x, z, y, e.nx * s, e.nz * s); if (!to) continue;
    const l = new Leap(), b = new Body().put(L.at, x, z, 0.6); l.start(L, x, z, y, 3, to, 6); const g0 = L.at(x, z), g1 = L.at(to.x, to.z), top = topOf(l); let lv = b.level - b.s, by = b.y; if (g1 < g0) down++; else up++;
    for (let i = 0; i < 240 && l.live; i++) { l.step(1 / 60); const f = flightAt(l); b.fly(1 / 60, L.at, f, f.x, f.z, top, g0); const v = Math.max(8, Math.abs(l.v0) + G * l.t) / 60 + 0.35; assert.ok(Math.abs(b.level - b.s - lv) < v && Math.abs(b.y - by) < v, `${id} ${b.level - b.s - lv} ${b.y - by}`); assert.ok(b.level <= b.y + 1e-9); lv = b.level - b.s; by = b.y; }
    assert.equal(b.air, false); near(b.y, g1, 0.6);
  } }
  assert.ok(down > 20 && up > 0, `${down} down, ${up} up`);
});
test('the long fall: not in an ordinary jump, gone before he lands, and always moving a little', () => {
  for (let t = JUMP.coil; t < DOWN; t += 0.01) assert.ok(falling(rising(t), height(t)) < 0.03, `${t}`); assert.ok(falling(-12, 3) > 0.95); assert.ok(falling(-12, 0.5) < 0.05);
  const flat = t => { const p = fallPose(t); return [...p.lead, ...p.rear, ...p.L, ...p.R, p.lean, p.sway]; }; let was = flat(0), most = 0; for (let t = 0.01; t < 5; t += 0.01) { const n = flat(t); n.forEach((v, i) => assert.ok(Math.abs(v - was[i]) < 2)); most = Math.max(most, Math.abs(n[6] - was[6])); was = n; } assert.ok(most > 0.5);
  assert.equal(landing(DOWN_AT), 1); assert.equal(landing(0), 1); assert.ok(landing(12) > 2 && landing(40) <= 2.7); assert.equal(shade(0), 1); near(shade(1), 0.5, 1e-9); assert.ok(shade(12) > 0.15);
});
