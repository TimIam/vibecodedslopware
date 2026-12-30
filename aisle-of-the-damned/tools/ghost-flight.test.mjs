// How a ghost flies (js/ghost-flight.js): node --test tools/ghost-flight.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const three = new URL('../../the-endgame-is-3d/vendor/three/build/', import.meta.url).href, addons = new URL('../../the-endgame-is-3d/vendor/three/examples/jsm/', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three + 'three.module.js', shortCircuit: true } : s.startsWith('three/addons/') ? { url: addons + s.slice(13), shortCircuit: true } : next(s, c)) });
const THREE = await import('three'), { ghostFigure } = await import('../js/ghost-view.js'), { poseAt, createGhostFlight, FLY } = await import('../js/ghost-flight.js');

function world(figure = ghostFigure(), o = {}) {
  const scene = new THREE.Scene(); scene.add(figure);
  const flight = createGhostFlight(figure, { scene, ...o }), at = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, face: 0, floor: 0, body: null };
  const step = (dt = 1 / 60, set = {}) => { Object.assign(at, set); at.x += at.vx * dt; at.y += at.vy * dt; at.z += at.vz * dt; figure.position.set(at.x, at.y, at.z); figure.rotation.y = at.face; flight.update(dt, at); };
  const run = (secs, set, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) step(dt, set); };
  return { scene, figure, flight, at, step, run, J: figure.userData.joints || {}, trail: scene.getObjectByName('ghost-trail') };
}
function finite(w) {
  w.figure.traverse(o => { for (const v of [...o.position.toArray(), o.rotation.x, o.rotation.y, o.rotation.z, ...o.scale.toArray()]) assert.ok(Number.isFinite(v)); });
  for (const a of Object.values(w.trail.geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
}
// where the head is from the hips
const headward = w => { w.figure.updateMatrixWorld(true); return w.J.head.getWorldPosition(new THREE.Vector3()).sub(w.J.sway.getWorldPosition(new THREE.Vector3())).normalize(); };
// the trail's vertices that can be seen
const lit = w => { const g = w.trail.geometry, p = g.attributes.position.array, d = g.attributes.aData.array, out = []; if (w.trail.visible) for (let i = 0; i < d.length / 4; i++) if (d[i * 4 + 1] > 0.004) out.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]); return out; };

test('stable and finite for any step, with no velocity and a noisy one', () => {
  const w = world(); let n = 1; const r = () => (n = n * 16807 % 2147483647) / 2147483647;
  for (const dt of [0, 0.004, 0.1]) for (let i = 0; i < 300; i++) { w.step(dt, i < 100 ? { vx: 0, vy: 0, vz: 0 } : { vx: r() * 25 - 12, vy: r() * 25 - 12, vz: r() * 25 - 12, face: r() * 7, body: i > 200 ? { x: w.at.x, y: 0, z: w.at.z + 3 } : null }); finite(w); }
  w.flight.update(1 / 60, { ...w.at, vx: NaN, vy: Infinity, face: NaN }); w.step(1 / 60, { vx: 0, vy: 0, vz: 0, face: 0 }); finite(w);       // one bad message from the network does not stick
  assert.equal(w.figure.position.x, w.at.x, 'the figure itself is not moved'); assert.equal(w.figure.rotation.x, 0);
});

test('the same motion whatever the frame rate', () => {
  const a = world(), b = world();
  a.run(0.5, {}, 1 / 120); b.run(0.5, {}, 1 / 30);
  for (let i = 0; i < 240; i++) a.step(1 / 120, { vz: 10 }); for (let i = 0; i < 60; i++) b.step(1 / 30, { vz: 10 });
  assert.ok(Math.abs(a.J.sway.rotation.x - b.J.sway.rotation.x) < 0.03);
});

test('leans the way it goes', () => {
  for (const [v, axis, sign] of [[{ vz: 12 }, 'z', 1], [{ vz: -12 }, 'z', -1], [{ vx: 12 }, 'x', 1], [{ vx: -12 }, 'x', -1]]) {
    const w = world(); w.run(1.5, v); assert.ok(headward(w)[axis] * sign > 0.5, JSON.stringify(v));
  }
  const w = world(); w.run(1.5, { vz: 12 }); assert.ok(headward(w).y < 0.4, 'flat out it lies nearly level');
  w.run(1.5, { vz: 0, vy: 11 }); assert.ok(headward(w).y > 0.9, 'climbing it stretches up');
  w.run(1.5, { y: 60, vy: -11, vz: 5 }); assert.ok(headward(w).y < -0.4, 'diving it goes head first');
  assert.ok(poseAt({ fwd: 12 }).sway[0] > 1 && Math.abs(poseAt({}).sway[0]) < 0.1);
});

test('knees bend back and elbows forward', () => {
  for (let t = 0; t < 6; t += 0.07) for (const s of [{ t }, { t, fwd: 12 }, { t, fwd: 3, up: -9 }, { t, fwd: 9, pv: -5, flare: 1 }, { t, near: 1, at: { x: 1, y: -1, z: 3 } }, { t, enter: t / 6 }]) {
    const P = poseAt(s); for (const n of ['shinL', 'shinR']) assert.ok(P[n][0] >= 0); for (const n of ['foreL', 'foreR']) assert.ok(P[n][0] <= 0);
  }
});

test('banks into a turn', () => {
  for (const way of [1, -1]) {                                    // + is a turn to the figure's left
    const w = world(); let face = 0; w.run(1, { vz: 10 });
    for (let i = 0; i < 60; i++) { face += way * 1.8 / 60; w.step(1 / 60, { face, vx: 10 * Math.sin(face), vz: 10 * Math.cos(face) }); }
    assert.ok(w.J.sway.rotation.z * way < -0.2, 'head into the turn: ' + w.J.sway.rotation.z);
  }
});

test('nothing of the trail shows at rest, and it grows with speed', () => {
  const w = world(); w.run(2); assert.equal(lit(w).length, 0); assert.equal(w.trail.visible, false);
  const length = v => { w.run(1, { vz: v }); return Math.max(...lit(w).map(p => w.at.z - p[2])); };
  const slow = length(5), fast = length(12); assert.ok(fast > slow + 1.5 && slow > 0.3, `${slow} ${fast}`);
  w.run(2, { vz: 0 }); assert.equal(w.trail.visible, false, 'gone again after it stops');
});

test('a teleport clears the trail', () => {
  const w = world(); w.run(1, { vz: 12 }); assert.ok(lit(w).length);
  w.step(1 / 60, { x: 200, z: -90 });
  for (const p of lit(w)) assert.ok(Math.hypot(p[0] - 200, p[2] - w.at.z) < 1.5, 'no streak across the land');
});

test('entering ends by itself, with wisps at the body', () => {
  const w = world(); w.run(0.5); const to = { x: 0, y: 0, z: 1.5 };
  w.flight.enter({ x: 0, y: 1, z: 0 }, to, 0.55); w.run(0.3);
  assert.ok(lit(w).some(p => Math.hypot(p[0] - to.x, p[2] - to.z) < 2)); finite(w);
  w.run(0.23); assert.ok(w.J.sway.scale.x < 0.1, 'shrunk away');
  w.run(0.03); assert.equal(w.trail.visible, false, 'no wisps after its time');
  w.run(0.6); assert.ok(w.J.sway.scale.x < 0.1, 'and stays gone while the game still draws it'); assert.equal(w.trail.visible, false);
  w.run(0.1, { x: 30 }); assert.equal(w.J.sway.scale.x, 1, 'a ghost again once it is somewhere else');
});

test('calm: no bob, less banking, a short trail', () => {
  const a = world(), b = world(ghostFigure(), { calm: () => true });
  for (const w of [a, b]) w.run(1, { vz: 12 });
  const len = w => Math.max(...lit(w).map(p => w.at.z - p[2]));
  assert.ok(len(b) < len(a) * 0.6); assert.ok(b.J.sway.rotation.x > 1, 'it still leans the way it goes');
  const bank = w => { let face = 0; for (let i = 0; i < 60; i++) { face += 1.8 / 60; w.step(1 / 60, { face, vx: 10 * Math.sin(face), vz: 10 * Math.cos(face) }); } return Math.abs(w.J.sway.rotation.z); };
  const full = bank(a), little = bank(b); assert.ok(little < full * 0.55, little + ' against ' + full);
  b.run(2, { vx: 0, vz: 0 }); const y = b.J.sway.position.y; b.run(0.7); assert.ok(Math.abs(b.J.sway.position.y - y) < 0.002);
});

test('a body made in one piece, or with no joints at all, flies too', () => {
  const one = new THREE.Group(), sway = new THREE.Group(); sway.position.y = 0.8; one.add(sway); one.userData.joints = { sway };
  for (const fig of [one, new THREE.Group()]) {
    const w = world(fig); w.run(0.5, { vz: 12, body: { x: 0, y: 0, z: 8 } }); w.flight.enter(w.at, w.at, 0.4); w.run(0.8, { vz: 0 }); finite(w); w.flight.dispose();
  }
});

test('one see-through mesh, between the ground and the effects; dispose leaves the scene clean', () => {
  const w = world(); w.run(0.5, { vz: 12 });
  const all = []; w.scene.traverse(o => { if (o.isMesh) all.push(o); });
  for (const m of all) assert.ok(m.renderOrder > 3 && m.renderOrder < 4);
  const t = w.trail; assert.equal(w.scene.children.length, 2);
  assert.ok(t.material.transparent && t.material.depthTest && !t.material.depthWrite && !t.frustumCulled && t.userData.grounded);
  let freed = 0; t.geometry.addEventListener('dispose', () => freed++); t.material.addEventListener('dispose', () => freed++);
  w.flight.dispose(); assert.equal(w.scene.getObjectByName('ghost-trail'), undefined); assert.equal(freed, 2); assert.equal(w.J.sway.position.y, 0.8);
});
