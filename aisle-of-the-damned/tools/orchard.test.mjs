// The fruit trees (js/orchard-models.js): every fruit the game grows has one, they fit their holes, cost what they may,
// share what they are made of, and hide their fruit when picked. Run: node --test aisle-of-the-damned/tools/orchard.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const three = new URL('../../the-endgame-is-3d/vendor/three/build/', import.meta.url).href, addons = new URL('../../the-endgame-is-3d/vendor/three/examples/jsm/', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three + 'three.module.js', shortCircuit: true } : s.startsWith('three/addons/') ? { url: addons + s.slice(13), shortCircuit: true } : next(s, c)) });
const THREE = await import('three'), O = await import('../js/orchard-models.js'), { PLANTS } = await import('../js/farming.js');
const ids = Object.keys(O.ORCHARD), trees = Object.values(PLANTS).filter(p => p.kind === 'tree'), meshes = g => { const l = []; g.updateMatrixWorld(true); g.traverse(o => o.isMesh && l.push(o)); return l; };
const tris = g => meshes(g).reduce((n, m) => n + m.geometry.index.count / 3, 0);
const reach = g => { let r = 0, h = 0, low = 9; const v = new THREE.Vector3(); for (const m of meshes(g)) { if (m.geometry.attributes.aMote) continue; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); r = Math.max(r, Math.hypot(v.x, v.z)); h = Math.max(h, v.y); low = Math.min(low, v.y); } } return { r, h, low }; };

test('there is a tree for every fruit that can be planted, and no other', () => assert.deepEqual(ids.slice().sort(), trees.map(t => t.crop).sort()));

test('planted trees grow stage by stage and stand 4.2 m apart without touching', () => {
  for (const id of ids) for (const seed of [0, 1]) {
    let last = 0; for (let s = 0; s <= 4; s++) { const g = O.buildFruitTree(id, s, { fruit: 1 }, seed), q = reach(g); if (s !== 1) { assert.ok(q.h > last, `${id} ${s}: ${q.h}`); last = q.h; } assert.ok(q.low > -0.4, `${id} ${s} low ${q.low}`); assert.ok(q.r < 1.9, `${id} ${s}: reaches ${q.r.toFixed(2)}`); }
    assert.ok(last > 3.3 && last < 4.05, `${id} ${last}`);
  }
});

test('no broken numbers, and the budget holds', () => {
  for (const id of ids) for (const g of [...[0, 1, 2, 3, 4].map(s => O.buildFruitTree(id, s, { fruit: 1 }, 1)), ...[0, 0.3, 0.5, 0.8].map(fruit => O.buildFruitTree(id, 4, { fruit, grown: true }, 0)), O.buildWildFruitTree(id, 1), O.buildFruit(id), O.buildSapling(trees.find(t => t.crop === id).item)]) {
    for (const m of meshes(g)) { for (const [k, a] of Object.entries(m.geometry.attributes)) for (const x of a.array) assert.ok(Number.isFinite(x), `${id} ${g.name} ${k}`); assert.ok(m.geometry.userData.shared, 'release() must leave shared geometry alone');
      const n = m.geometry.attributes.normal; if (n) for (let i = 0; i < n.count; i++) assert.ok(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 0.9, `${id} ${g.name}: a normal of nothing`); }
    assert.ok(tris(g) < (g.name === 'wild_fruit_tree' ? 4000 : 3400), `${id} ${g.name}: ${tris(g)} triangles`); assert.ok(meshes(g).length <= 6);
  }
});

test('trees of a kind share their geometry; fruit follows how ripe it is', () => {
  const id = ids[0], geo = g => meshes(g).map(m => m.geometry), a = O.buildFruitTree(id, 4, { fruit: 1 }, 2), b = O.buildFruitTree(id, 4, { fruit: 1 }, 4); assert.deepEqual(geo(a), geo(b));
  assert.deepEqual([0, 0.3, 0.5, 0.8, 0.99, 1].map(O.ripeStep), [0, 1, 2, 3, 3, 4]);
  assert.equal(O.buildFruitTree(id, 1, { grown: true, fruit: 0.2 }).userData.stage, 4); assert.equal(O.buildFruitTree(id, 4, { fruit: 0.99 }).userData.ripe, false); assert.equal(a.userData.ripe, true);
  assert.equal(O.buildFruitTree(id, 2, { fruit: 1 }).userData.fruit.children.length, 0);
  const w = O.buildWildFruitTree(id, 3); assert.ok(w.userData.fruit.children.length); w.userData.fruit.visible = false; assert.equal(O.buildWildFruitTree(id, 3).userData.fruit.visible, true);
});
