// The trees to fell and the swing that fells them, in node (no browser): node --test aisle-of-the-damned/tools/tree-models.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const three = new URL('../../the-endgame-is-3d/vendor/three/build/', import.meta.url).href, addons = new URL('../../the-endgame-is-3d/vendor/three/examples/jsm/', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three + 'three.module.js', shortCircuit: true } : s.startsWith('three/addons/') ? { url: addons + s.slice(13), shortCircuit: true } : next(s, c)) });
const THREE = await import('three'), T = await import('../js/tree-models.js'), { chopFrame, createChopAct } = await import('../js/chop-act.js'), { HITS, FELL } = await import('../js/chop-time.js');
const meshes = o => { const l = []; o.traverse(m => { if (m.isMesh || m.isPoints) l.push(m); }); return l; }, shown = o => { const l = []; o.traverseVisible(m => { if (m.isMesh || m.isPoints) l.push(m); }); return l; };
const every = fn => { for (let t = 1; t <= 5; t++) for (let v = 0; v < T.variants(t); v++) fn(t, v, T.buildChopTree(t, v)); };

test('five species, 2 or 3 shapes each: 4 to 7 m tall, around 3000 triangles, few draws, sound geometry', () => {
  every((t, v, o) => {
    const vis = shown(o); assert.ok(vis.length <= 4, `${t}.${v} draws ${vis.length}`); assert.ok(o.userData.tris <= 3500, `${t}.${v}: ${o.userData.tris}`);
    const box = new THREE.Box3(); for (const m of vis) if (m.isMesh) { const g = m.geometry; g.computeBoundingBox(); box.union(g.boundingBox); for (const k in g.attributes) if (!g.attributes[k].array.every(Number.isFinite)) assert.fail(`${t}.${v} ${k}`); }
    assert.ok(box.max.y > 4 && box.max.y < 7.1, `${t}.${v} is ${box.max.y.toFixed(2)} tall`); assert.ok(box.min.y > -0.3, `${t}.${v} min ${box.min.y}`);
  });
});
test('everything is shared between trees of a shape, and says so', () => {
  every((t, v, o) => { const q = T.buildChopTree(t, v + 3 * T.variants(t)), a = meshes(o), b = meshes(q); a.forEach((m, i) => { assert.equal(m.geometry, b[i].geometry); assert.equal(m.material, b[i].material); assert.ok(m.geometry.userData.shared, `${t}.${v} ${i}`); }); });
  for (const m of meshes(T.buildAxe())) assert.ok(m.geometry.userData.shared);
});
test('the stump is the foot of the very tree it came from', () => every((t, v, o) => { o.userData.fell(0.5); const s = meshes(T.buildStump(t, v)), all = meshes(o); for (const m of s) assert.ok(all.some(q => q.geometry === m.geometry && q.visible)); }));
test('a shiver starts and ends upright, and is the same however often it is asked', () => every((t, v, o) => {
  const p = o.children[0], u = o.userData; for (const k of [1, 0]) { u.shake(k); assert.ok(p.quaternion.w > 0.999999 && p.position.length() < 1e-6); }
  u.shake(0.6); const a = p.quaternion.clone(); u.shake(0.2); u.shake(0.6); assert.ok(a.angleTo(p.quaternion) < 1e-6); let most = 0; for (let k = 1; k > 0; k -= 0.02) { u.shake(k); most = Math.max(most, 2 * Math.acos(Math.min(1, p.quaternion.w))); } assert.ok(most > 0.008 && most < 0.05, String(most));
  u.shake(0); assert.equal(shown(o).filter(m => m.isInstancedMesh).length, 0);
}));
test('the fall: faster and faster to the ground, away from the axe, and still at the end; up again as it was', () => every((t, v, o) => {
  o.position.set(12, 0, -5); o.rotation.y = 1.1; const u = o.userData, h = { x: 13, z: -3.4 }; u.toward(h.x, h.z); const p = o.children[0], tip = new THREE.Vector3(), at = k => { u.fell(k); o.updateMatrixWorld(true); return tip.set(0, u.top, 0).applyMatrix4(p.matrixWorld).clone(); };
  let y = at(0).y, prev = 0; for (let k = 0.05; k <= FELL.hit; k += 0.05) { const n = at(k).y; assert.ok(n <= y + 0.03); prev = y - n; y = n; } assert.ok(prev > 0.3, 'ends fast');
  const e = at(1), away = new THREE.Vector2(12 - h.x, -5 - h.z).normalize(); assert.ok(new THREE.Vector2(e.x - 12, e.z + 5).normalize().dot(away) > 0.95, 'the wrong way'); assert.ok(e.y > 0 && e.y < 1.8, `${t}.${v} tip at ${e.y}`); assert.ok(at(0.99).distanceTo(e) < 0.02);
  u.fell(0.6, 0.7); p.updateMatrix(); const w = tip.set(0, u.top, 0).applyMatrix4(p.matrix); assert.ok(Math.abs(Math.atan2(w.x, w.z) - 0.7) < 0.25, 'told which way');
  u.fell(0); assert.ok(p.quaternion.w > 0.999999); assert.ok(shown(o).length <= 4);
}));
test('the axe is in the wood when the blow lands, and over the shoulder before the next', () => {
  for (const h of HITS) { assert.ok(chopFrame(h) > 0.99, String(h)); assert.ok(chopFrame(h - 0.001) > 0.97); assert.ok(chopFrame(h - 0.17) < 0.05); }
  let last = chopFrame(0); for (let t = 0; t < 3; t += 1 / 240) { const k = chopFrame(t); assert.ok(k > -0.06 && k <= 1 && Math.abs(k - last) < 0.09, `${t}`); last = k; }
});
test('both fists close on the haft, and the weapon comes back as it was', () => {
  const root = new THREE.Group(), B = [], bone = (n, p, x, y, z) => { const b = new THREE.Bone(); b.name = n; b.position.set(x, y, z); (p || root).add(b); B.push(b); return b; };
  const hips = bone('hips', null, 0, 0, 0.88), sp = bone('spine', hips, 0, 0, 0.12), ch = bone('chest', sp, 0, 0, 0.2), hands = {}; for (const [n, s] of [['L', 1], ['R', -1]]) hands[n] = bone('hand_' + n, bone('forearm_' + n, bone('upperarm_' + n, ch, s * 0.2, 0, 0.2), 0, 0, -0.28), 0, 0, -0.27);
  const mk = v => ({ visible: v }), char = { bones: B, h: 1, parts: { p_prop_main: [mk(true)], p_prop_off: [mk(false)] }, partVis: { p_prop_main: true, p_prop_off: false }, kitOn: { ranged: { node: mk(true) } } }, act = createChopAct(char);
  for (let k = 0; k <= 1; k += 0.1) {
    act.hands(k, 1, T.buildAxe); root.updateMatrixWorld(true); assert.equal(char.parts.p_prop_main[0].visible, false); assert.equal(char.kitOn.ranged.node.visible, false);
    for (const n of ['L', 'R']) { const palm = act.axe.worldToLocal(new THREE.Vector3(0, 0, -0.05).applyMatrix4(hands[n].matrixWorld)); assert.ok(Math.hypot(palm.x, palm.z) < 0.03, `${n} at ${k.toFixed(1)}: ${palm.toArray().map(x => x.toFixed(2))}`); assert.ok(palm.y > -0.05 && palm.y < 0.8); }
  }
  act.off(); assert.equal(act.axe.visible, false); assert.equal(char.parts.p_prop_main[0].visible, true); assert.equal(char.parts.p_prop_off[0].visible, false); assert.equal(char.kitOn.ranged.node.visible, true);
});
