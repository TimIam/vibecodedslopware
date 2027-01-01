#!/usr/bin/env node
// What js/faces3d.js makes of every character model: eyes, lids and brows found, per file.
//   node the-endgame-is-3d/tools/faces-check.mjs
// Fails when a model has an uneven face (an eye with a lid or brow its partner lacks).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faceLayers } from '../js/faces3d.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CT = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array, 5120: Int8Array, 5122: Int16Array }, NC = { SCALAR: 1, VEC3: 3 };
const MAX = { 5121: 255, 5123: 65535, 5120: 127, 5122: 32767 };
export function readParts(file) {
  const b = fs.readFileSync(file), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl)), bin = b.subarray(28 + jl);
  const acc = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = CT[a.componentType], n = NC[a.type], st = v.byteStride || n * T.BYTES_PER_ELEMENT, out = new (n > 1 ? Float32Array : Uint32Array)(a.count * n);
    for (let q = 0; q < a.count; q++) { const o = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0) + q * st, s = new T(bin.buffer.slice(o, o + n * T.BYTES_PER_ELEMENT)); for (let k = 0; k < n; k++) out[q * n + k] = s[k] / (a.normalized ? MAX[a.componentType] : 1); }
    return out;
  };
  return j.meshes.map(m => ({ name: m.name, parts: m.primitives.map(p => { const pos = acc(p.attributes.POSITION); return { role: (j.materials?.[p.material]?.name || '').toLowerCase().replace(/\.\d+$/, ''), pos, index: p.indices != null ? acc(p.indices) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i) }; }) }));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let bad = 0;
  const dirs = ['assets', 'assets-real', ...['ashen', 'sugar', 'storm', 'dust', 'choir', 'brass'].map(s => 'assets/' + s)];
  for (const dir of dirs) for (const f of fs.readdirSync(path.join(root, dir)).filter(f => /^(boss|hero|rider|horse|pet|voidwalker|imp|critter|add)(_|\.|s\.).*glb$/.test(f))) {
    const say = [];
    for (const m of readParts(path.join(root, dir, f))) {
      const found = [];
      faceLayers(m.parts, { found, beast: f === 'boss.glb' });
      if (!found.length) continue;
      const [l, r] = [found.filter(e => e.at[2] > 0.05), found.filter(e => e.at[2] < -0.05)], sum = (a, k) => a.reduce((s, e) => s + e[k], 0);
      const odd = l.length !== r.length || sum(l, 'lids') !== sum(r, 'lids') || sum(l, 'brows') !== sum(r, 'brows') || found.some(e => e.masked) !== found.every(e => e.masked);
      if (odd) bad++;
      say.push(`${f === 'boss.glb' ? m.name + ': ' : ''}${found.length} eyes, ${sum(found, 'lids')} lids, ${sum(found, 'brows')} brows${found.some(e => e.covered) ? `, ${found.map(e => Math.round(e.covered * 100) + '%').join(' ')} behind gear${found.every(e => e.masked) ? ': hidden by the mask' : ''}` : ''}${odd ? '  << UNEVEN' : ''}`);
    }
    console.log(`${dir}/${f}`.padEnd(40), say.join(' | ') || 'no eyes of its own');
  }
  console.log(bad ? `\n${bad} uneven` : '\nall even');
  process.exitCode = bad ? 1 : 0;
}
