#!/usr/bin/env node
// Builds the Hearthfolk, Brassborn and Brindlemarket buildings: Sculta parts first, then Blender.
//   node aisle-of-the-damned/tools/art/bld_a.mjs [--only a,b] [--out dir] [--rays 20]
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), parts = fs.mkdtempSync(path.join(os.tmpdir(), 'bld-a-'));
let r = spawnSync(process.execPath, ['--no-deprecation', path.join(here, 'sculta', 'houses-a', 'build.mjs'), parts], { stdio: 'inherit' });
if (r.status) process.exit(r.status);
r = spawnSync(process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.1/blender.exe', ['--background', '--factory-startup', '--python-exit-code', '1', '--python', path.join(here, 'bld_a.py'), '--', '--parts', parts, ...process.argv.slice(2)], { encoding: 'utf8', maxBuffer: 1e9 });
console.log((r.stdout + r.stderr).split('\n').filter(l => /^BLD|Error|File "|Traceback|^\s{4}\S/.test(l)).join('\n'));
fs.rmSync(parts, { recursive: true, force: true });
// The exporter writes paint as three floats and normals as three floats: 24 bytes a corner where 12 do. Colours go to
// 16 bit, normals to 8 bit (KHR_mesh_quantization, which three reads by itself). Glowing parts drop the paint they do not use.
function pack(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n), parts = [];
  let at = 0; const views = [], acc = [];
  const put = (buf, o = {}) => { while (at % 4) { parts.push(Buffer.alloc(1)); at++; } views.push({ buffer: 0, byteOffset: at, byteLength: buf.length, ...o }); parts.push(buf); at += buf.length; return views.length - 1; };
  const raw = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], w = { 5126: 4, 5125: 4, 5123: 2 }[a.componentType] * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type]; if (v.byteStride && v.byteStride !== w) throw new Error('stride'); const o = (v.byteOffset || 0) + (a.byteOffset || 0); return [a, bin.subarray(o, o + a.count * w)]; };
  const add = (a, view) => { acc.push({ ...a, bufferView: view, byteOffset: 0 }); return acc.length - 1; };
  for (const m of j.meshes) for (const p of m.primitives) {
    const A = p.attributes, glow = /^glow_/.test(j.materials[p.material].name);
    if (A.COLOR_0 !== undefined && j.accessors[A.COLOR_0].componentType !== 5126) return false;
    for (const k of Object.keys(A)) {
      const [a, r] = raw(A[k]);
      if (k === 'NORMAL') { const o = Buffer.alloc(a.count * 4); for (let i = 0; i < a.count; i++) for (let c = 0; c < 3; c++) o.writeInt8(Math.round(Math.max(-1, Math.min(1, r.readFloatLE(i * 12 + c * 4))) * 127), i * 4 + c); A[k] = add({ count: a.count, type: 'VEC3', componentType: 5120, normalized: true }, put(o, { byteStride: 4, target: 34962 })); }
      else if (k === 'COLOR_0') { const o = Buffer.alloc(a.count * 8, 255); for (let i = 0; i < a.count; i++) for (let c = 0; c < 3; c++) o.writeUInt16LE(Math.round(Math.max(0, Math.min(1, r.readFloatLE(i * 12 + c * 4))) * 65535), i * 8 + c * 2); A[k] = add({ count: a.count, type: 'VEC3', componentType: 5123, normalized: true }, put(o, { byteStride: 8, target: 34962 })); }
      else A[k] = add(a, put(Buffer.from(r), { target: 34962 }));
    }
    if (glow) delete A.TEXCOORD_0;
    const [a, r] = raw(p.indices); p.indices = add(a, put(Buffer.from(r), { target: 34963 }));
  }
  while (at % 4) { parts.push(Buffer.alloc(1)); at++; }
  Object.assign(j, { accessors: acc, bufferViews: views, buffers: [{ byteLength: at }], extensionsUsed: [...new Set([...(j.extensionsUsed || []), 'KHR_mesh_quantization'])], extensionsRequired: ['KHR_mesh_quantization'] });
  let s = JSON.stringify(j); while (Buffer.byteLength(s) % 4) s += ' '; const js = Buffer.from(s), h = Buffer.alloc(20), h2 = Buffer.alloc(8);
  h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + at, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4e4f534a, 16); h2.writeUInt32LE(at, 0); h2.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([h, js, h2, ...parts])); return true;
}
const od = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : path.join(here, '..', '..', 'assets', 'blockout');
if (!r.status) for (const [, n] of r.stdout.matchAll(/^BLD (\w+): /gm)) { const f = path.join(od, n + '.glb'); pack(f); console.log('  packed', n, Math.round(fs.statSync(f).size / 1024), 'KB'); }
process.exit(r.status ?? 1);
