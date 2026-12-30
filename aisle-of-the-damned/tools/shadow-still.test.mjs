// The map of what stands still, without a browser: node --test aisle-of-the-damned/tools/shadow-still.test.mjs
// Who is drawn into which map, when the still one is drawn again, and that the light only ever moves by whole dots of it. (The pictures: shadow-check.mjs)
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
registerHooks({ resolve(s, c, next) { return s === 'three' ? { url: new URL('../../the-endgame-is-3d/vendor/three/build/three.module.js', import.meta.url).href, shortCircuit: true } : next(s, c); } });
const THREE = await import('three'), { stillShadows } = await import('../js/shadow-still.js');

const DIR = new THREE.Vector3(1, 2, 0.5).normalize();
function stage() {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(), camera = new THREE.PerspectiveCamera(), log = []; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); scene.add(sun, sun.target);
  const M = { enabled: true, autoUpdate: true, needsUpdate: false, render([light], what) { log.push({ light, names: (what === scene ? ['everything'] : what.children.map(o => o.name || 'copy')) }); M.needsUpdate = false; } };
  const S = stillShadows({ renderer: { shadowMap: M, capabilities: { maxTextureSize: 16384 } }, scene, sun }); let t = 0; const real = performance.now;
  const frame = (x = 0, z = 0, { dir = DIR, on = true, ms = 16 } = {}) => { t += ms; log.length = 0; performance.now = () => t; try { S.aim(new THREE.Vector3(x, 0, z), dir, 34, on); scene.updateMatrixWorld(); M.render([sun], scene, camera); } finally { performance.now = real; } const usual = log.find(l => l.light === sun), still = log.find(l => l.light !== sun); return { moving: usual?.names.filter(n => n !== 'copy').sort(), still: still ? still.names.sort() : null, copied: usual?.names.includes('copy') }; };
  const box = (name, x = 0, to = scene) => { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); m.name = name; m.castShadow = true; m.position.x = x; to.add(m); return m; };
  return { scene, sun, M, S, frame, box };
}

test('a thing counts as standing after a while, and is then drawn once and not in every frame', () => {
  const s = stage(); s.box('house'); assert.deepEqual(s.frame().moving, ['house']);
  const r = s.frame(0, 0, { ms: 2000 }); assert.deepEqual(r.still, ['house']); assert.deepEqual(r.moving, []); assert.ok(r.copied);
  for (let i = 0; i < 20; i++) { const q = s.frame(); assert.equal(q.still, null); assert.deepEqual(q.moving, []); }
});
test('what moves, changes, hides or goes is right in the very same frame', () => {
  const s = stage(), a = s.box('a'), b = s.box('b', 3), c = s.box('c', 6), d = s.box('d', 9); s.frame(); s.frame(0, 0, { ms: 2000 });
  a.position.x = 1; let r = s.frame(); assert.deepEqual(r.still, ['b', 'c', 'd']); assert.deepEqual(r.moving, ['a']);
  b.visible = false; r = s.frame(); assert.deepEqual(r.still, ['c', 'd']); assert.deepEqual(r.moving, ['a']);
  c.removeFromParent(); assert.deepEqual(s.frame().still, ['d']); d.castShadow = false; r = s.frame(); assert.deepEqual(r.still, []); assert.deepEqual(r.moving, ['a']);
});
test('vertices rewritten in place are seen', () => {
  const s = stage(), a = s.box('rope'); s.box('house', 5); s.frame(); s.frame(0, 0, { ms: 2000 }); a.geometry.attributes.position.needsUpdate = true; const r = s.frame(); assert.deepEqual(r.still, ['house']); assert.deepEqual(r.moving, ['rope']);
});
test('what keeps starting and stopping is left among what moves for longer each time', () => {
  const s = stage(), a = s.box('door'); s.frame(); s.frame(0, 0, { ms: 1300 }); a.position.x = 1; s.frame(); assert.deepEqual(s.frame(0, 0, { ms: 1300 }).moving, ['door']); assert.deepEqual(s.frame(0, 0, { ms: 1300 }).still, ['door']);
});
test('trees: standing at once, and one felled is seen', () => {
  const s = stage(), lod = new THREE.Group(); lod.userData.lodShades = true; s.scene.add(lod); const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2); im.name = 'trees'; im.castShadow = true; lod.add(im); for (let i = 0; i < 2; i++) im.setMatrixAt(i, new THREE.Matrix4());
  assert.deepEqual(s.frame().still, ['trees']); assert.equal(s.frame().still, null); im.instanceMatrix.needsUpdate = true; assert.deepEqual(s.frame().still, ['trees']);
});
test('skins, and leaves with wind in their shadow, never stand; a figure\'s cap neither', () => {
  const s = stage(), leaf = s.box('leaf'), who = new THREE.Group(); leaf.customDepthMaterial = new THREE.MeshDepthMaterial(); who.userData.cull = { still: false }; s.scene.add(who); s.box('cap', 0, who); s.frame(); const r = s.frame(0, 0, { ms: 5000 }); assert.deepEqual(r.moving, ['cap', 'leaf']);
});
test('a house out of the picture keeps its shadow in the map', () => {
  const s = stage(), g = new THREE.Group(), node = new THREE.Group(); s.scene.add(g); g.add(node); g.userData.cull = { still: true, node, r: 1, pr: 1, p: new THREE.Vector3(), stale: false }; s.box('house', 0, node); s.frame(); s.frame(0, 0, { ms: 2000 }); node.visible = false; const r = s.frame(); assert.equal(r.still, null); assert.deepEqual(r.moving, []);
});
test('the box moves by whole dots, within its margin without a new map', () => {
  const s = stage(); s.box('house'); s.frame(); s.frame(0, 0, { ms: 2000 }); const p0 = s.sun.position.clone(), lr = new THREE.Vector3(0, 1, 0).cross(DIR).normalize(), lu = DIR.clone().cross(lr), texel = 68 / 2048; let again = 0;
  for (let i = 1; i <= 60; i++) { if (s.frame(i * 0.1, 0).still) { again++; continue; } if (again) continue; const d = s.sun.position.clone().sub(p0); for (const a of [lr, lu]) { const k = d.dot(a) / texel; assert.ok(Math.abs(k - Math.round(k)) < 1e-3, `${k}`); } assert.ok(Math.abs(d.dot(DIR)) < 1e-6); }
  assert.ok(again <= 1); assert.ok(s.frame(60, 0).still);
});
test('the sun moves on in small steps, and each is a new map', () => {
  const s = stage(), turned = deg => DIR.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), deg * Math.PI / 180); s.box('house'); s.frame(); s.frame(0, 0, { ms: 2000 }); assert.equal(s.frame(0, 0, { dir: turned(0.05) }).still, null); assert.ok(s.frame(0, 0, { dir: turned(0.3) }).still);
});
test('switched off, or for another light or scene, three draws everything itself', () => {
  const s = stage(); s.box('house'); s.frame(); s.frame(0, 0, { ms: 2000 }); assert.deepEqual(s.frame(0, 0, { on: false }).moving, ['everything']); s.S.use(false); assert.deepEqual(s.frame().moving, ['everything']); s.S.use(true); assert.ok(s.frame().still);
});
test('shadows every other frame (Low): nothing at all is drawn in between', () => {
  const s = stage(); s.box('house'); s.M.autoUpdate = false; s.M.needsUpdate = true; assert.ok(s.frame().copied); assert.equal(s.frame().moving, undefined);
});
