// The tall and bare trees in env_nature.glb: right size, one leaf per crown.   node --test tools/tall-trees.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// (read as text: the module itself imports three, which only the browser can find)
const CELL = Object.fromEntries([...readFileSync(new URL('../js/scenery-foliage.js', import.meta.url), 'utf8').match(/export const CELL = \{(.*?)\}/)[1].matchAll(/(\w+): (\d+)/g)].map(m => [m[1], +m[2]]));
const buf = readFileSync(new URL('../assets/blockout/env_nature.glb', import.meta.url));
const len = buf.readUInt32LE(12), gltf = JSON.parse(buf.toString('utf8', 20, 20 + len)), bin = 28 + len;
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(i) {
  const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView], n = WIDE[a.type], s = SIZE[a.componentType], step = v.byteStride || n * s, out = [];
  const get = { 5120: 'readInt8', 5121: 'readUInt8', 5122: 'readInt16LE', 5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE' }[a.componentType];
  const top = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1;
  for (let k = 0; k < a.count; k++) out.push(Array.from({ length: n }, (_, c) => buf[get](bin + (v.byteOffset || 0) + (a.byteOffset || 0) + k * step + c * s) / top));
  return out;
}
function prop(name) {
  const node = gltf.nodes.find(n => n.name === name); assert.ok(node, name + ' is in the file');
  return gltf.meshes[node.mesh].primitives.map(p => ({ mat: gltf.materials[p.material].name, pos: read(p.attributes.POSITION), uv: p.attributes.TEXCOORD_0 === undefined ? null : read(p.attributes.TEXCOORD_0), idx: read(p.indices).flat(), tris: gltf.accessors[p.indices].count / 3 }));
}
// name: [triangles before the rework, least height, most height, leaf cells allowed]
const TREES = { tree_pine: [618, 6.8, 7.6, ['pine']], tree_pine_b: [618, 8.8, 9.7, ['pine']], tree_pine_snow: [1350, 6.8, 7.6, ['pine']], tree_dead: [1100, 4.5, 5.4, ['twig']], tree_burnt: [985, 3.7, 4.6, []], cactus: [816, 2.4, 3.1, []] };

for (const [name, [was, lo, hi, leaves]] of Object.entries(TREES)) test(name, () => {
  const parts = prop(name), pos = parts.flatMap(p => p.pos), tris = parts.reduce((s, p) => s + p.tris, 0);
  assert.ok(Math.abs(tris / was - 1) <= 0.15, `${tris} triangles against ${was}`);
  assert.ok(!parts.some(p => /^glow/.test(p.mat)), 'no tree glows');
  const top = Math.max(...pos.map(p => p[1])); assert.ok(top >= lo && top <= hi, 'height ' + top);
  const cells = new Set();
  for (const p of parts) if (/fol/.test(p.mat)) for (let i = 0; i < p.idx.length; i += 3) cells.add(cellAt(...[0, 1].map(c => (p.uv[p.idx[i]][c] + p.uv[p.idx[i + 1]][c] + p.uv[p.idx[i + 2]][c]) / 3)));
  cells.delete('plain'); assert.deepEqual([...cells].sort(), leaves);
});
// the sheet is 4 x 4 cells; the middle of a card's triangle says which leaf it shows
// (snow and wood folded into the leaf mesh sit on the sheet's one plain grey spot, natkit.py FLAT)
function cellAt(u, v) {
  if (Math.hypot(u - 0.5 - 1.5 / 1024, v - 0.75 - 1.5 / 1024) < 1e-3) return 'plain';
  const k = Math.floor(v * 4) * 4 + Math.floor(u * 4);
  return Object.keys(CELL).find(n => CELL[n] === k) || String(k);
}
