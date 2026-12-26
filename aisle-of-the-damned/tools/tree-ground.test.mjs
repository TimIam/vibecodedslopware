// A tree stands on the ground from the first blow to the day it has grown back (js/wild-view.js, js/forest-view.js, with the
// land as js/land-view.js lifts it for the picture). No browser: node --test aisle-of-the-damned/tools/tree-ground.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
const three = new URL('../../the-endgame-is-3d/vendor/three/build/', import.meta.url).href, addons = new URL('../../the-endgame-is-3d/vendor/three/examples/jsm/', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three + 'three.module.js', shortCircuit: true } : s.startsWith('three/addons/') ? { url: addons + s.slice(13), shortCircuit: true } : next(s, c)) });
const THREE = await import('three'), { initWildView } = await import('../js/wild-view.js'), { createLandView } = await import('../js/land-view.js'), { buildZone } = await import('../js/zone.js'), { standingIn } = await import('../js/game.js');
const { forestOf, REAL_TREES } = await import('../js/forest.js'), { FELL } = await import('../js/chop-time.js'), { CUT } = await import('../js/tree-models.js');
const tick = () => new Promise(r => setTimeout(r, 20));

// a trunk for the scenery to draw: a post with its foot at 0, instanced at the height of the ground as js/scenery.js does it
const post = new THREE.CylinderGeometry(0.15, 0.25, 5, 10, 10).translate(0, 2.5, 0); post.clearGroups(); const wood = new THREE.MeshStandardMaterial();
function field(id) {
  const zone = buildZone(id), scene = new THREE.Scene(), done = new Map(), hero = { x: 0, z: 0, chopping: null }, F = forestOf(zone, standingIn(zone)); zone.nodes = zone.nodes.filter(n => n.kind === 'tree');
  const G = { mode: 'field', zone, zoneId: id, hero, time: 100, forest: () => F, nodeReady: n => !(done.get(n) > G.time), char: { prof: { known: ['lumberjacking'] } } };
  const LV = createLandView({ scene, G, roots: () => [scene.getObjectByName('wild')] }), V = initWildView({ scene, G, toScreen: () => [0, 0, true], layer: { append() {} } });
  const el = () => ({ style: {}, append() {} }); globalThis.document ||= { createElement: el }; globalThis.innerWidth ||= 800; globalThis.innerHeight ||= 600;
  const ground = (x, z) => zone.land ? zone.land.at(x, z) : 0;
  const seen = f => { LV.up(hero); scene.updateMatrixWorld(true); const r = f(); LV.down(); return r; };      // as the picture has it
  const fell = n => { done.set(n, G.time + 60); hero.chopping = null; if (n.plain) F.down.add(n); };
  return { zone, scene, G, F, hero, V, seen, ground, fell };
}
// what is drawn of a node, in the world: every mesh shown under it (instances too)
const P = new THREE.Vector3(), M = new THREE.Matrix4();
function points(o, f) {
  o.traverseVisible(m => { if (!m.isMesh || m.geometry.type === 'BufferGeometry' && !m.geometry.index) return; const p = m.geometry.attributes.position, ix = m.geometry.index;
    if (m.isInstancedMesh && m.count > 1) return;      // chips and leaves in the air
    M.copy(m.matrixWorld); if (m.isInstancedMesh) { const q = new THREE.Matrix4(); m.getMatrixAt(0, q); M.multiply(q); }
    for (let i = 0, n = ix ? ix.count : p.count; i < n; i++) f(P.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(M)); });
}
const lowest = o => { let y = Infinity; points(o, p => { y = Math.min(y, p.y); }); return y; };
const kindOf = (S, n) => { const h = S.ground(n.x, n.z), t = S.zone.land ? Math.hypot(...S.zone.land.tilt(n.x, n.z)) : 0, cliff = S.zone.land?.edgeNear(n.x, n.z, 9); return cliff ? null : h < 0.05 && t < 0.02 ? 'flat' : t > 0.2 ? 'slope' : h > 2 && t < 0.08 ? 'raised' : null; };

async function through(S, n, name) {
  const { G, V, hero, scene } = S, base = S.ground(n.x, n.z), at = Math.max(0, base); hero.x = n.x + 0.9; hero.z = n.z - 0.9;
  let im = null, m0 = null;
  if (n.plain) { im = new THREE.InstancedMesh(post, wood, 1); m0 = new THREE.Matrix4().compose(new THREE.Vector3(n.x, at, n.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), n.tree.rot), new THREE.Vector3().setScalar(n.tree.s)); im.setMatrixAt(0, m0); im.getMatrixAt(0, m0); n.tree.shown = [[im, 0]]; }
  const run = s => { for (let t = 0; t < s; t += 1 / 30) V.sync(1 / 30, 48); }, near = (a, b, d, what) => assert.ok(Math.abs(a - b) <= d, `${name} ${what}: ${a.toFixed(2)} against the ground at ${b.toFixed(2)}`);
  run(0.1); const w = V.live.get(n); assert.ok(w, name + ' has its model');
  const foot = n.plain ? 0 : lowestLocal(w.o);
  const stands = what => { const y = S.seen(() => { const o = w.hold || w.out, was = o.visible; o.visible = true; const v = lowest(w.o); o.visible = was; return v; }); near(y, at + foot, 0.03, what); };
  stands('standing');
  hero.chopping = { node: n, swing: 0, k: 0 }; run(0.1); hero.chopping.swing = 1; run(0.15); if (n.plain) { assert.ok(w.hold.visible && n.tree.down); }
  near(S.seen(() => lowest(w.o)), at + foot, 0.06, 'mid-chop');
  S.fell(n); run(FELL.secs * 0.3); { const y = S.seen(() => lowest(w.o)); assert.ok(y <= at + foot + 0.06 && y > at - 0.6, `${name} falling: ${y.toFixed(2)} against ${at.toFixed(2)}`); }      // (low boughs may brush the grass)
  run(FELL.secs * 0.69);      // lying: the trunk along the ground, neither over it nor under it
  const log = S.seen(() => { const T = w.o.children[0], len = w.o.userData.top, out = []; for (const k of [CUT + 0.05, len * 0.35, len * 0.6]) { const p = new THREE.Vector3(0, k, 0).applyMatrix4(T.matrixWorld); out.push(p.y - S.ground(p.x, p.z)); } return out; });
  for (const y of log) assert.ok(y > -0.6 && y < 1.35, `${name} the log lies ${log.map(v => v.toFixed(2))} over the ground`);
  run(FELL.secs * 1.2); assert.ok(w.stump.visible && !w.o.visible, name); near(S.seen(() => lowest(w.stump)), at + foot, 0.03, 'stump');
  G.time += 61; run(0.2); if (n.plain) { assert.ok(!n.tree.down); const m = new THREE.Matrix4(); im.getMatrixAt(0, m); assert.deepEqual(m.elements, m0.elements); } else stands('grown back');
  hero.x += 200; run(0.1);
  return log;
}
const lowestLocal = o => { const up = o.parent; o.removeFromParent(); const p = o.position.clone(); o.updateMatrixWorld(true); const y = lowest(o); up.add(o); return y; };

test('ordinary trees and lumber, on the flat, on a slope and on raised ground', async t => {
  const want = new Set(Object.keys(REAL_TREES)), got = new Map();
  for (const id of ['furrowfield', 'mycelmere_bog', 'tinker_terraces', 'thornback_mesa', 'middling_wood', 'greying_fields', 'wilted_orchard', 'rimefrost_hollows', 'icebox_steppe', 'ashen_outlet', 'coldstore_peaks']) {
    const S = field(id); await tick(); let all = S.F.near(0, 0, 900); const lumber = S.zone.nodes.filter(n => n.kind === 'tree');
    for (const n of [...all, ...lumber]) {
      const what = n.plain ? n.tree.name : 'lumber ' + n.tier, k = kindOf(S, n), key = what + ' ' + k; if (!k || got.has(key)) continue;
      got.set(key, await through(S, n, `${key} (${id})`));
    }
  }
  for (const what of [...want, ...[1, 2, 3, 4, 5].map(i => 'lumber ' + i)]) for (const k of ['flat', 'slope', 'raised']) if (!got.has(what + ' ' + k)) console.log('not met with:', what, k);
  for (const what of want) assert.ok(got.has(what + ' raised') && got.has(what + ' slope'), what);
  for (const [k, v] of got) console.log(k.padEnd(26), v.map(y => y.toFixed(2)).join('  '));
});
