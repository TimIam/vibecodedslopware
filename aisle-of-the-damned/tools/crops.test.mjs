// What grows in the beds (js/crop-models.js): every root, crop and herb has every stage, a wild patch, a harvested piece and
// a packet; the meshes are sound, cached, shared, cheap, and stay on their bed.   node aisle-of-the-damned/tools/crops.test.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// three from the repo's own copy, and a canvas that takes any drawing and shows nothing
const three = new URL('../../the-endgame-is-3d/vendor/three/build/', import.meta.url).href, addons = new URL('../../the-endgame-is-3d/vendor/three/examples/jsm/', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three + 'three.module.js', shortCircuit: true } : s.startsWith('three/addons/') ? { url: addons + s.slice(13), shortCircuit: true } : next(s, c)) });
const ctx = c => new Proxy({}, { get: (t, k) => (k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : /^create/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 50 }) : k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => { const c = { width: 0, height: 0 }; c.getContext = () => ctx(c); return c; }, createElementNS: () => ({ style: {} }) };
const C = await import('../js/crop-models.js'), { PLANTS, BED } = await import('../js/farming.js');

let n = 0; const ok = (v, m) => { n++; assert.ok(v, m); };
const want = Object.values(PLANTS).filter(p => p.kind !== 'tree').map(p => p.crop).sort();
assert.deepEqual([...C.CROP_IDS].sort(), want, 'every root, crop and herb of farming.js, and nothing else'); n++;
const mesh = g => { const a = []; g.traverse(o => o.isMesh && a.push(o)); return a; };
const sound = (g, name, box) => {
  const ms = mesh(g); ok(ms.length === 1, name + ': one draw call'); const q = ms[0].geometry, p = q.attributes.position, N = q.attributes.normal, u = q.attributes.uv, idx = q.index.array;
  ok(q.userData.shared, name + ': shared'); ok(p.array.every(Number.isFinite) && N.array.every(Number.isFinite), name + ': finite'); ok(u.array.every(v => v >= 0 && v <= 1), name + ': uv on the sheet');
  ok(Math.max(...idx) < p.count, name + ': indices'); q.computeBoundingBox(); const b = q.boundingBox;
  ok(b.max.x <= box[0] && b.min.x >= -box[0] && b.max.z <= box[1] && b.min.z >= -box[1] && b.min.y >= -box[2], `${name}: within its place (${JSON.stringify(b)})`); return idx.length / 3;
};
const big = [];
for (const id of C.CROP_IDS) {
  for (let s = 0; s < 5; s++) for (let v = 0; v < 3; v++) { const t = sound(C.buildCrop(id, s, v), `${id} stage ${s}`, [BED.w / 2 + 0.3, BED.d / 2 + 0.3, 0.2]); ok(t <= 1600, `${id} stage ${s}: ${t} triangles`); if (s === 4 && !v) big.push(t); }
  ok(mesh(C.buildCrop(id, 4, 1))[0].geometry === mesh(C.buildCrop(id, 4, 4))[0].geometry, id + ': cached'); ok(mesh(C.buildCrop(id, 1))[0].material === mesh(C.buildWildCrop(id))[0].material, id + ': one material');
  sound(C.buildWildCrop(id, 2), id + ' wild', [1.05, 1.05, 0.2]); sound(C.buildProduce(id), id + ' produce', [0.6, 0.6, 0.03]);
}
for (const p of Object.values(PLANTS)) if (/^seed_/.test(p.item)) sound(C.buildSeedPacket(p.item), p.item, [0.25, 0.25, 0.01]);
const bt = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([w, c]) => mesh(C.buildBed({ watered: !!w, compost: !!c }))[0]); ok(new Set(bt.map(m => m.geometry)).size === 1 && new Set(bt.map(m => m.material)).size === 4, 'one bed, four soils'); sound(C.buildBed(), 'bed', [BED.w / 2 + 0.03, BED.d / 2 + 0.03, 0.03]);
assert.throws(() => C.buildCrop('crop_nonsense', 1)); n++;
console.log(`crops: ${n} checks passed; ripe beds ${Math.min(...big)} to ${Math.max(...big)} triangles, the bed itself ${bt[0].geometry.index.count / 3}`);
