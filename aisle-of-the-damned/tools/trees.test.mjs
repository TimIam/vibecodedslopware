// The broadleaf trees in env_nature.glb: one species, one leaf; nothing hung in them; the trunk on the spot, the budget kept.
//   node --test tools/trees.test.mjs        prints each trunk's radius half a metre up (what collision needs)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const CELL = { oak: 0, round: 1, willow: 3, apple: 4, thorn: 5, mass: 14 };      // js/scenery-foliage.js
// tree: [its leaf, most triangles, height from, to]
const TREES = { tree_oak: ['oak', 1660, 5.4, 6.6], tree_oak_b: ['oak', 1983, 6.9, 8.4], tree_birch: ['round', 876, 5.7, 7], tree_apple: ['apple', 1485, 3.8, 4.7], tree_willow: ['willow', 1340, 4.6, 5.8], tree_thorn: ['thorn', 1420, 3.6, 4.5] };
const buf = fs.readFileSync(new URL('../assets/blockout/env_nature.glb', import.meta.url)), n = buf.readUInt32LE(12), J = JSON.parse(buf.subarray(20, 20 + n)), B = buf.subarray(28 + n);
const at = i => { const a = J.accessors[i], v = J.bufferViews[a.bufferView]; return { a, o: (v.byteOffset || 0) + (a.byteOffset || 0), s: v.byteStride }; };
const index = p => { const { a, o } = at(p.indices), big = a.componentType === 5125; return Array.from({ length: a.count }, (_, i) => (big ? B.readUInt32LE(o + i * 4) : B.readUInt16LE(o + i * 2))); };
const pos = p => { const { o, s } = at(p.attributes.POSITION); return i => [B.readFloatLE(o + i * s), B.readFloatLE(o + i * s + 4), B.readFloatLE(o + i * s + 8)]; };

for (const [name, [leaf, most, h0, h1]] of Object.entries(TREES)) test(name, () => {
  const prims = J.meshes.find(m => m.name === name).primitives, mat = p => J.materials[p.material].name;
  assert.deepEqual(prims.map(mat).filter(m => !/^srf_bark/.test(m)), ['fol'], 'bark and leaves, nothing else');
  assert.ok(prims.reduce((a, p) => a + J.accessors[p.indices].count / 3, 0) <= most, 'triangles');
  const top = Math.max(...prims.map(p => J.accessors[p.attributes.POSITION].max[1])); assert.ok(top > h0 && top < h1, 'height ' + top);
  const fol = prims.find(p => mat(p) === 'fol'), uv = at(fol.attributes.TEXCOORD_0), cells = new Set();
  for (let i = 0; i < uv.a.count; i++) cells.add(Math.floor(B.readUInt16LE(uv.o + i * uv.s) / 65535 * 4) + 4 * Math.floor(B.readUInt16LE(uv.o + i * uv.s + 2) / 65535 * 4));
  assert.ok(cells.has(CELL[leaf])); assert.deepEqual([...cells].filter(c => c !== CELL[leaf] && c !== CELL.mass), [], 'one kind of leaf');
  const bark = prims.find(p => /^srf_bark/.test(mat(p))), I = index(bark), P = pos(bark), cut = [], Y = 0.5;
  for (let i = 0; i < I.length; i += 3) for (let e = 0; e < 3; e++) { const a = P(I[i + e]), b = P(I[i + (e + 1) % 3]); if ((a[1] - Y) * (b[1] - Y) < 0) { const t = (Y - a[1]) / (b[1] - a[1]); cut.push([a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]); } }
  const cx = cut.reduce((s, q) => s + q[0], 0) / cut.length, cz = cut.reduce((s, q) => s + q[1], 0) / cut.length, r = cut.reduce((s, q) => s + Math.hypot(q[0] - cx, q[1] - cz), 0) / cut.length;
  assert.ok(Math.hypot(cx, cz) < 0.25, 'the trunk stands on the origin'); assert.ok(r > 0.12 && r < 0.7, 'radius ' + r);
  console.log(name, 'trunk radius at 0.5 m', r.toFixed(2), 'centre', cx.toFixed(2), cz.toFixed(2));
});
