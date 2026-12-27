// The simpler figures of a crowd (js/simplify.js): node --test aisle-of-the-damned/tools/simple.test.mjs
// Every character model goes through it: it must get much smaller, keep every part, and stay where it was.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { simplify, pack } from '../js/simplify.js';
const DIR = new URL('../assets/blockout/', import.meta.url), OPTS = { error: 0.009, ratio: 0.12 };
const GET = { 5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255], 5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5125: ['getUint32', 4, 1], 5126: ['getFloat32', 4, 1] }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(f) {
  const b = fs.readFileSync(new URL(f, DIR)), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl)), bin = b.subarray(28 + jl), dv = new DataView(bin.buffer, bin.byteOffset);
  const acc = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], [get, bytes, max] = GET[a.componentType], n = SIZE[a.type], step = v.byteStride || n * bytes, o = (v.byteOffset || 0) + (a.byteOffset || 0); return Array.from({ length: a.count * n }, (_, k) => dv[get](o + Math.floor(k / n) * step + k % n * bytes, true) / (a.normalized ? max : 1)); };
  const parts = {};
  for (const n of j.nodes) if (n.mesh != null) for (const p of j.meshes[n.mesh].primitives) {
    const m = j.materials[p.material]; if (m.alphaMode === 'BLEND') continue;
    const key = /^p_/.test(n.name) ? n.name : 'body', P = parts[key] ||= { key, pos: [], nor: [], col: [], uv: [], si: [], sw: [], mat: [], idx: [] }, at = P.pos.length / 3;
    for (const [k, s] of [['pos', 'POSITION'], ['nor', 'NORMAL'], ['col', 'COLOR_0'], ['uv', 'TEXCOORD_0'], ['si', 'JOINTS_0'], ['sw', 'WEIGHTS_0']]) for (const x of acc(p.attributes[s])) P[k].push(x);
    for (let i = at; i < P.pos.length / 3; i++) P.mat.push(m.pbrMetallicRoughness.roughnessFactor, m.pbrMetallicRoughness.metallicFactor || 0, /skin/.test(m.name) ? 1 : 0, 0);
    for (const x of acc(p.indices)) P.idx.push(x + at);
  }
  return Object.values(parts);
}
const grid = paint => { const g = { pos: [], nor: [], col: [], uv: [], si: [], sw: [], mat: [], idx: [] }; for (let y = 0; y <= 20; y++) for (let x = 0; x <= 20; x++) { g.pos.push(x / 50, y / 50, 0); g.nor.push(0, 0, 1); g.col.push(...paint(x, y), 1); g.uv.push(0, 0); g.si.push(0, 0, 0, 0); g.sw.push(1, 0, 0, 0); g.mat.push(1, 0, 0, 0); } for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) { const a = y * 21 + x; g.idx.push(a, a + 1, a + 22, a, a + 22, a + 21); } return g; };
const area = (g, idx, pick = () => true) => { let s = 0; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]]; if (!pick(a, b, c)) continue; const p = k => [g.pos[k * 3], g.pos[k * 3 + 1]], [A, B, C] = [p(a), p(b), p(c)]; s += ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) / 2; } return s; };
test('a flat plain sheet comes down to next to nothing and stays whole', () => { const g = grid(() => [0.5, 0.5, 0.5]), out = simplify(g, { ratio: 0.01 }); assert.ok(out.length / 3 < 20, out.length / 3 + ' triangles'); assert.ok(Math.abs(area(g, out) - 0.16) < 1e-6); });
test('a white spot on red does not spread', () => {
  const white = (x, y) => Math.hypot(x - 10, y - 10) < 3.5, g = grid((x, y) => white(x, y) ? [1, 1, 1] : [0.6, 0, 0]), out = simplify(g, { ratio: 0.01 }), lit = (...c) => c.some(v => g.col[v * 4 + 1] > 0.5);
  const was = area(g, g.idx, lit), now = area(g, out, lit); assert.ok(out.length < g.idx.length / 2); assert.ok(now < was * 1.25, `${was} -> ${now}`);
});
test('every character: under half the triangles, every part still there, the same size', () => {
  const list = fs.readdirSync(DIR).filter(f => /^(hero|staff|customer)_.*\.glb$/.test(f)); assert.ok(list.length > 80); let was = 0, now = 0;
  for (const f of list) {
    const parts = read(f), r = pack(parts, OPTS); was += r.was; now += r.now;
    assert.ok(r.now < r.was * 0.6, `${f}: ${r.was} -> ${r.now}`); assert.ok(r.count < 65536);
    const span = pos => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { b[i % 3] = Math.min(b[i % 3], pos[i]); b[i % 3 + 3] = Math.max(b[i % 3 + 3], pos[i]); } return b; }, a = span(parts.flatMap(p => p.pos)), b = span(r.pos);
    a.forEach((x, k) => assert.ok(Math.abs(x - b[k]) < 0.03, `${f}: edge ${k} moved ${(x - b[k]).toFixed(3)}`));
    for (const p of parts) { assert.ok(r.lists[p.key].length || p.idx.length < 60, `${f}: ${p.key} is gone`); for (const i of r.lists[p.key]) assert.ok(i < r.count); }
    for (const k of ['pos', 'nor', 'col', 'uv', 'si', 'sw', 'mat']) assert.ok(r[k].every(Number.isFinite), f + ' ' + k);
  }
  assert.ok(now < was * 0.42, `${was} -> ${now}`);
});
