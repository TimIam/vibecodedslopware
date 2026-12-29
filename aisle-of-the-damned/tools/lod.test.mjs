// Level of detail without a browser: node --test aisle-of-the-damned/tools/lod.test.mjs
// Which level a size gets, that it does not flicker, what the simpler shapes keep, and that nothing is left when a zone goes.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
import { sharpness, limits, pick, errorsOf, KEEP } from '../js/lod-rules.js'; import { shapes, islands, visible, thin, SOLID } from '../js/lod-shapes.js'; import { resolve, PRESETS, TIERS } from '../js/gfx.js';
registerHooks({ resolve(s, c, next) { return s === 'three' ? { url: new URL('../../the-endgame-is-3d/vendor/three/build/three.module.js', import.meta.url).href, shortCircuit: true } : next(s, c); } });

test('size on the screen: lens, zoom and resolution all count', () => {
  const p = o => sharpness({ lens: true, pixels: 720, fov: 60, ...o });
  assert.ok(p({ fov: 30 }) > p({}) * 1.9); assert.ok(Math.abs(p({ pixels: 1440 }) / p({}) - 2) < 1e-9); assert.ok(p({ ratio: 2 }) > p({}) && p({ ratio: 2 }) < p({}) * 2);
  assert.equal(sharpness({ lens: false, pixels: 720, tall: 20 }), 36); assert.equal(sharpness({ lens: false, pixels: 720, tall: 40 }), 18);
});
test('a level for each size, coarser as it gets smaller, and never flickering at the border', () => {
  const l = limits(errorsOf(3.5), 1); assert.ok(l[0] > l[1]);
  assert.equal(pick(0, l[0] * 1.01, l), 0); assert.equal(pick(0, l[0] * 0.99, l), 1); assert.equal(pick(0, l[1] * 0.99, l), 2);
  assert.equal(pick(1, l[0] * 1.05, l), 1); assert.equal(pick(1, l[0] * KEEP * 1.01, l), 0); assert.equal(pick(2, l[1] * 1.05, l), 2); assert.equal(pick(2, l[0] * KEEP * 2, l), 0);
  for (const border of l) { let lv = 0, turns = 0; for (let i = 0; i < 400; i++) { const n = pick(lv, border * (1 + 0.07 * Math.sin(i * 1.7)), l); if (n !== lv) turns++; lv = n; } assert.ok(turns <= 2, turns + ' changes'); }
});
test('Ultra keeps everything whole, and the lower a level the sooner things are simpler', () => {
  const t = Object.fromEntries(TIERS.map(n => [n, resolve(PRESETS[n], n).lod])); assert.equal(t.ultra, 0); assert.ok(t.low > t.medium && t.medium > t.high && t.high > 0); assert.equal(resolve({}, 'soft').lod, 0); assert.ok(resolve({ plants: 'off' }).lod >= t.low);
});

const part = (pos, idx, col, extra = {}) => { const n = pos.length / 3; return { pos: Float32Array.from(pos), nor: new Float32Array(n * 3).fill(0.577), col: Float32Array.from(col || Array(n * 4).fill(0.5)), uv: Float32Array.from({ length: n * 2 }, (_, i) => pos[Math.floor(i / 2) * 3 + (i & 1)]), idx: Uint32Array.from(idx), ...extra }; };
const sheet = (n, size, paint) => { const pos = [], idx = [], col = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = pos.length / 3, c = paint(x, y); for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push((x + i) * size, (y + j) * size, 0); col.push(...c, 1); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); } return part(pos, idx, col); };
const area = (m, pick = () => true) => { let s = 0; for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = m.idx.slice(i, i + 3); if (!pick(a)) continue; const u = [0, 1, 2].map(k => m.pos[b * 3 + k] - m.pos[a * 3 + k]), v = [0, 1, 2].map(k => m.pos[c * 3 + k] - m.pos[a * 3 + k]); s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return s; };
test('a plain wall comes down to almost nothing, stripes stay as wide as they were', () => {
  const plain = shapes({ groups: [sheet(12, 0.25, () => [0.4, 0.4, 0.4])], levels: [{ error: 0.03 }], shadow: null }).levels[0]; assert.ok(plain.idx.length / 3 < 40, plain.idx.length / 3); assert.ok(Math.abs(area(plain) - 9) < 0.01);
  const awning = sheet(12, 0.25, x => x % 2 ? [0.8, 0.05, 0.05] : [0.9, 0.9, 0.8]); for (const error of [0.03, 0.09]) { const m = shapes({ groups: [awning], levels: [{ error }], shadow: null }).levels[0], red = area(m, v => m.col[v * 3 + 1] < 0.3); assert.ok(Math.abs(red - 4.5) < 0.2, `red ${red}`); }
});
// a crown: a closed heart with cards round it, half of them hidden inside
function crownOf() {
  const pos = [], idx = [], quad = (c, r, n) => { const k = pos.length / 3, u = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [n[2], 0, -n[0]], l = Math.hypot(...u), a = u.map(v => v / l), b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]]; for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pos.push(...c.map((v, i) => v + (a[i] * s + b[i] * t) * r)); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 80; i++) { const y = 1 - 2 * (i + 0.5) / 80, a = i * 2.399, r = Math.sqrt(1 - y * y), n = [Math.cos(a) * r, y, Math.sin(a) * r]; quad(n.map(v => v * (ring ? 0.5 : 2)), 0.42, n); }
  return part(pos, idx, null, { leaf: true });
}
test('of a crown the cards nobody sees go first, and it stays as wide and as full', () => {
  const p = crownOf(), isles = islands(p); assert.equal(isles.length, 160); const see = visible(p, isles, isles.map(() => true)), out = see.slice(0, 80).reduce((s, v) => s + v, 0), inside = see.slice(80).reduce((s, v) => s + v, 0); assert.ok(out > inside * 3, `${out} ${inside}`);
  const m = shapes({ groups: [p], levels: [{ error: 0.03, cards: 0.5 }], shadow: { cards: 0.35, error: 0.02 } }), l = m.levels[0]; assert.equal(l.idx.length / 3, 160); const wide = q => Math.max(...q); assert.ok(Math.abs(wide(l.pos) - wide(p.pos)) < 0.35); assert.ok(Math.abs(m.shadow.idx.length / 3 - 112) <= 1);
});
test('one material for a whole tree: what is solid says so, with the paint its surface has on average', () => {
  const wood = { ...sheet(2, 0.5, () => [0.5, 0.5, 0.5]), tint: { mul: [0.5, 1, 1], add: [0.1, 0, 0] } }, m = shapes({ groups: [wood, crownOf()], levels: [{ error: 0.1, cards: 0.3, merge: true }] }).levels[0];
  assert.equal(m.groups.length, 1); let solid = 0; for (let i = 0; i < m.uv.length; i += 2) if (m.uv[i] === SOLID) { solid++; assert.ok(Math.abs(m.col[i / 2 * 3] - 0.35) < 1e-5); } assert.ok(solid >= 4);
});
test('several surfaces in one: each corner keeps its own numbers, and its bones', () => {
  const a = sheet(2, 0.5, () => [0.5, 0.5, 0.5]), n = a.pos.length / 3, bones = { n: 4, a: new Float32Array(n * 4).fill(2) }, m = shapes({ groups: [{ ...a, fix: { srfA: [1, 2, 3, 4] }, each: { skinIndex: bones } }, { ...a, fix: { srfA: [5, 6, 7, 8] }, each: { skinIndex: bones } }], levels: [{ error: 0.01, merge: 'one' }] }).levels[0];
  assert.equal(m.more.srfA.a.length, m.pos.length / 3 * 4); assert.deepEqual([...new Set(m.more.srfA.a.filter((_, i) => i % 4 === 0))], [1, 5]); assert.ok(m.more.skinIndex.a.every(v => v === 2));
});
test('a shadow shape uses the corners that are there already', () => { const p = sheet(10, 0.2, () => [0, 0, 0]), r = thin({ part: p, error: 0.02 }); assert.ok(r.length < p.idx.length / 4 && r.every(v => v < p.pos.length / 3)); });

test('a stretch of wood that is freed leaves nothing behind, and the shape stays for the next', async () => {
  globalThis.document ||= undefined; const THREE = await import('../../the-endgame-is-3d/vendor/three/build/three.module.js'), Lod = await import('../js/lod.js');
  const geo = new THREE.IcosahedronGeometry(2, 3), mat = new THREE.MeshStandardMaterial(); mat.userData.seeThrough = true; const n0 = Lod.count().stretches, ims = Array.from({ length: 5 }, () => { const im = new THREE.InstancedMesh(geo, mat, 3); Lod.track(im, 'rock'); return im; });
  assert.equal(Lod.count().stretches, n0 + 5); for (const im of ims) im.dispose(); assert.equal(Lod.count().stretches, n0); assert.equal(Lod.count().pools, 0);
  const small = new THREE.InstancedMesh(new THREE.BoxGeometry(), mat, 3); Lod.track(small, 'box'); assert.equal(Lod.count().stretches, n0, 'too plain to be worth it');
});
test('the ground is worked out again only when something is put on it', async () => {
  const THREE = await import('../../the-endgame-is-3d/vendor/three/build/three.module.js'), { still, inLight } = await import('../js/still.js'), top = new THREE.Group(), root = still(new THREE.Group()), a = new THREE.Group(); top.add(root); root.add(a); a.position.x = 3; top.updateMatrixWorld(); assert.equal(a.matrixWorld.elements[12], 3);
  let walks = 0; const was = a.updateMatrixWorld; a.updateMatrixWorld = function (f) { walks++; was.call(this, f); }; for (let i = 0; i < 5; i++) top.updateMatrixWorld(); assert.equal(walks, 0);
  const b = new THREE.Group(); b.position.y = 2; root.remove(a); root.add(b); top.updateMatrixWorld(); assert.equal(b.matrixWorld.elements[13], 2);
  const sun = { at: { x: 0, y: 0, z: 0 }, dir: new THREE.Vector3(1, 1, 0).normalize(), reach: 34 }; assert.ok(inLight(sun, 200, 200, 0, 1), 'toward the sun it still throws one'); assert.ok(!inLight(sun, 0, 0, 90, 1)); assert.ok(inLight(sun, 0, 0, 90, 50)); assert.equal(inLight(null, 0, 0, 0, 1), false);
});
