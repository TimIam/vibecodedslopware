#!/usr/bin/env node
// Tint check for the monster families: many monsters share one model and differ by the `tint` in js/world.js.
// For every model this recolours the GLB's vertex colours exactly as js/models.js tintGeo does (74% toward the
// tint at each vertex's own brightness, through the _TINT mask, near-white paint kept) and compares the looks:
// the mean colour of the recoloured part, as a CIE Lab distance (dE) between every two looks of a model,
// the plain model included. Under about 20 two variants are hard to tell apart at game distance.
//
//   node aisle-of-the-damned/tools/art/mon-tints.mjs [--min 20] [--all] [--strict]
//       --all     print every family, not just the ones with a close pair
//       --strict  exit 1 when any pair is under --min
//       --try "mon_wolf=#c89a58,#4a7a2a,..."   score a candidate set of tints for one model (with the plain look) and stop
import fs from 'node:fs';
import { BLOCKOUT_MODELS, clientModel } from '../../js/fight.js';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const MIN = Number(opt('min', 20));
const W = await import(pathToFileURL(path.resolve(opt('world', path.join(here, '..', '..', 'js', 'world.js')))).href);
const src = path.resolve(opt('src', path.join(here, '..', '..', 'assets', 'blockout')));
const lin = u => u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
const hex = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255)); };
const toHex = c => '#' + c.map(x => Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(0, x) ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('');
const lab = ([r, g, b]) => { let x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; [x, y, z] = [f(x), f(y), f(z)]; return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
const dE = (a, b) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
const CT = { 5121: [Uint8Array, 255], 5123: [Uint16Array, 65535], 5126: [Float32Array, 1] }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

// vertex colours and tint masks of a GLB: [[r, g, b, mask], ...] (linear)
function paint(file) {
  const buf = fs.readFileSync(file), jl = buf.readUInt32LE(12), js = JSON.parse(buf.slice(20, 20 + jl).toString('utf8')), bin = buf.slice(20 + jl + 8);
  const acc = i => { const a = js.accessors[i], bv = js.bufferViews[a.bufferView], [T, div] = CT[a.componentType], n = NC[a.type], off = (bv.byteOffset || 0) + (a.byteOffset || 0), st = bv.byteStride || T.BYTES_PER_ELEMENT * n, o = [];
    for (let k = 0; k < a.count; k++) { const v = []; for (let c = 0; c < n; c++) { const p = off + k * st + c * T.BYTES_PER_ELEMENT; v.push((T === Float32Array ? bin.readFloatLE(p) : T === Uint8Array ? bin.readUInt8(p) : bin.readUInt16LE(p)) / (a.normalized || T !== Float32Array ? div : 1)); } o.push(v); }
    return o; };
  const out = [];
  for (const m of js.meshes) for (const p of m.primitives) { if (p.attributes.COLOR_0 === undefined) continue;
    const emis = (js.materials?.[p.material]?.emissiveFactor || [0, 0, 0]).some(x => x > 0); if (emis) continue;       // glows shift separately
    const c = acc(p.attributes.COLOR_0), t = p.attributes._TINT !== undefined ? acc(p.attributes._TINT) : null;
    c.forEach((v, i) => out.push([v[0], v[1], v[2], t ? t[i][0] : 1])); }
  return out;
}
// the mean colour of the part of the model a tint reaches, under a tint (null = as painted)
function look(verts, tint) {
  const t = tint ? hex(tint) : null, s3 = [0, 0, 0]; let n = 0;
  for (const [r, g, b, mk] of verts) { if (mk < 0.5) continue;
    let c = [r, g, b];
    if (t) { const k = Math.min(1.6, Math.max(0.25, (0.2126 * r + 0.7152 * g + 0.0722 * b) / 0.3)), w = Math.min(1, Math.max(0, (Math.min(r, g, b) - 0.5) / 0.3)), s = 0.74 * (1 - w * w * (3 - 2 * w)) * mk;
      c = [r + (t[0] * k - r) * s, g + (t[1] * k - g) * s, b + (t[2] * k - b) * s]; }
    s3[0] += c[0]; s3[1] += c[1]; s3[2] += c[2]; n++; }
  return n ? s3.map(x => x / n) : [0, 0, 0];
}

if (opt('try', false)) {
  const [model, list] = String(opt('try')).split('='), verts = paint(path.join(src, model + '.glb'));
  const looks = ['', ...list.split(',')].map(t => ({ t, c: look(verts, t || null) }));
  for (const l of looks) console.log(`  ${(l.t || 'plain').padEnd(8)} looks ${toHex(l.c)}  ` + looks.map(o => dE(l.c, o.c).toFixed(0).padStart(4)).join(''));
  process.exit(0);
}
const fam = {};
for (const m of [...W.MONSTERS, ...Object.values(W.WORLD_BOSS_MONSTERS || {})]) if (m.model) {
  // fight.js uses a dedicated GLB before falling back to a family model (e.g. the Root King).
  const model = BLOCKOUT_MODELS.has(m.id) ? m.id : clientModel(m.model).model;
  (fam[model] ||= []).push(m);
}
let bad = 0, fams = 0;
for (const [model, list] of Object.entries(fam).sort()) {
  const tints = [...new Set(list.map(m => m.tint || ''))];
  if (!tints.some(t => t)) continue;
  const f = path.join(src, model + '.glb'); if (!fs.existsSync(f)) continue;
  const verts = paint(f), looks = tints.map(t => ({ t, c: look(verts, t || null) }));
  if (!tints.includes('')) looks.push({ t: '', c: look(verts, null), unused: true });
  const pairs = [];
  for (let i = 0; i < looks.length; i++) for (let j = i + 1; j < looks.length; j++) if (!looks[i].unused && !looks[j].unused) pairs.push([dE(looks[i].c, looks[j].c), looks[i].t || 'plain', looks[j].t || 'plain']);
  pairs.sort((a, b) => a[0] - b[0]);
  const close = pairs.filter(p => p[0] < MIN);
  fams++;
  if (!close.length && !opt('all', false)) continue;
  console.log(`\n${model}: ${list.length} monsters, ${tints.length} looks${close.length ? '' : '  (all distinct, closest dE ' + (pairs[0]?.[0] ?? 0).toFixed(0) + ')'}`);
  for (const l of looks) if (!l.unused) console.log(`  ${(l.t || 'plain').padEnd(8)} looks ${toHex(l.c)}  ${list.filter(m => (m.tint || '') === l.t).map(m => `${m.name}${m.scale && m.scale !== 1 ? ' x' + m.scale : ''}`).join(', ').slice(0, 150)}`);
  for (const [d, a, b] of close) { console.log(`  !! ${a} and ${b} look alike: dE ${d.toFixed(1)}`); bad++; }
}
console.log(`\n${fams} tinted families, ${bad} pairs under dE ${MIN}`);
if (opt('strict', false) && bad) process.exit(1);
