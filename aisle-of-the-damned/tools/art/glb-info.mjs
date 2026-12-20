#!/usr/bin/env node
// Print what is inside a character GLB: nodes, bones (rest position / rotation), meshes (verts, tris, materials, attributes).
//   node aisle-of-the-damned/tools/art/glb-info.mjs hero_bouncer [more names | --all-heroes] [--brief]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const game = path.resolve(here, '..', '..'), root = path.resolve(game, '..');
const vend = path.join(root, 'the-endgame-is-3d', 'vendor', 'three');
globalThis.self = globalThis;
const THREE = await import(pathToFileURL(path.join(vend, 'build', 'three.module.js')).href);
const brief = process.argv.includes('--brief');
let names = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (process.argv.includes('--all-heroes')) names = fs.readdirSync(path.join(game, 'assets', 'blockout')).filter(f => /^(hero|staff|customer|char)_.*\.glb$/.test(f)).map(f => f.slice(0, -4));
// a tiny GLB reader (no GLTFLoader: it wants a DOM)
function read(file) {
  const b = fs.readFileSync(file), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const jl = dv.getUint32(12, true), json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  return { json, size: b.length };
}
let total = 0;
for (const n of names) {
  const file = path.join(game, 'assets', 'blockout', n + '.glb');
  const { json, size } = read(file);
  total += size;
  const acc = json.accessors || [];
  const meshes = (json.nodes || []).filter(x => x.mesh != null).map(x => {
    const m = json.meshes[x.mesh];
    let v = 0, t = 0; const attrs = new Set(), mats = [];
    for (const p of m.primitives) { v += acc[p.attributes.POSITION].count; t += (p.indices != null ? acc[p.indices].count : acc[p.attributes.POSITION].count) / 3; Object.keys(p.attributes).forEach(a => attrs.add(a)); mats.push(json.materials?.[p.material]?.name); }
    return { name: x.name, v, t, skin: x.skin != null, attrs: [...attrs].join(','), mats: mats.join(',') };
  });
  const joints = new Set((json.skins || []).flatMap(s => s.joints));
  const tris = meshes.reduce((a, m) => a + m.t, 0);
  console.log(`${n}: ${(size / 1024).toFixed(0)} KB, ${meshes.length} meshes, ${tris} tris, ${joints.size} bones`);
  if (brief) continue;
  for (const m of meshes) console.log(`   mesh ${m.name.padEnd(22)} ${String(m.v).padStart(5)} v ${String(m.t).padStart(5)} t ${m.skin ? 'skinned' : 'rigid  '} [${m.mats}] ${m.attrs}`);
  for (const [i, x] of (json.nodes || []).entries()) if (joints.has(i) || x.children) console.log(`   node ${String(x.name).padEnd(14)} t=${(x.translation || [0, 0, 0]).map(v => v.toFixed(3)).join(',')} r=${(x.rotation || [0, 0, 0, 1]).map(v => v.toFixed(3)).join(',')}${joints.has(i) ? '' : ' (not a joint)'}`);
}
if (names.length > 1) console.log(`total ${(total / 1024 / 1024).toFixed(2)} MB in ${names.length} files`);
