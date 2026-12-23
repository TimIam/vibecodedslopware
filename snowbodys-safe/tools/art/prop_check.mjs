#!/usr/bin/env node
// Does a finished prop keep the contract in docs/SPEC.md?   node tools/art/prop_check.mjs <name...> | --all   [--kind hero|prop|repeat]
// Checks material names, triangle / size / material budgets, origin, normals, UVs and vertex colour. Exit 1 on any failure.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), PROPS = process.env.KIT_OUT || path.join(HERE, '..', '..', 'assets', 'props');
const SURF = new Set('snow ice wood planks bark leaf needle plaster brick stone asphalt metal paint rust chrome rubber cloth knit puffer leather fur skin hair plastic glass_frost rope canvas paper'.split(' '));
const LIMIT = { hero: [12000, 600], prop: [3000, 150], repeat: [1200, 150] };
const okName = n => /^team2?$/.test(n) || (/^team2?_/.test(n) && SURF.has(n.replace(/^team2?_/, ''))) || n === 'glass' || /^glow_[0-9a-f]{6}$/i.test(n) || (/^srfw?_/.test(n) && SURF.has(n.replace(/^srfw?_/, '')));
const COMP = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 1], 5126: [Float32Array, 1] }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export function readGlb(file) {
  const b = fs.readFileSync(file); if (b.readUInt32LE(0) !== 0x46546C67) throw new Error('not a GLB');
  const jl = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + jl).toString('utf8')), at = 28 + jl;
  const read = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], [T, max] = COMP[a.componentType], n = SIZE[a.type], bytes = T.BYTES_PER_ELEMENT, step = v.byteStride || n * bytes;
    const out = new Float64Array(a.count * n), dv = new DataView(b.buffer, b.byteOffset + at + (v.byteOffset || 0) + (a.byteOffset || 0)), get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[get](k * step + c * bytes, true) / (a.normalized ? max : 1);
    return { a: out, n: a.count, size: n }; };
  return { g, read, bytes: b.length };
}

export function check(name, { kind } = {}) {
  const file = path.join(PROPS, name + '.glb'), bad = [], note = [];
  if (!fs.existsSync(file)) return { name, bad: ['no file ' + file], note, line: name };
  const { g, read, bytes } = readGlb(file), ex = g.asset.extras || {}; kind ||= ex.kind || 'prop';
  const [maxT, maxK] = LIMIT[kind], mats = (g.materials || []).map(m => m.name), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let tris = 0, against = 0, thin = 0, prims = 0;
  for (const m of mats) if (!okName(m)) bad.push(`material "${m}" is not in the spec`);
  if (new Set(mats).size !== mats.length) bad.push('two materials share a name');
  if (mats.length > 4) bad.push(`${mats.length} materials, at most 4`);
  if ((g.images || []).length) bad.push('has image files; surfaces are drawn by the game');
  if ((g.nodes || []).some(n => n.rotation || n.scale || n.translation || n.matrix)) note.push('nodes have transforms');
  for (const me of g.meshes || []) for (const p of me.primitives) {
    prims++; const mat = mats[p.material] ?? '(none)', P = read(p.attributes.POSITION).a, nP = P.length / 3, I = p.indices != null ? read(p.indices).a : Float64Array.from({ length: nP }, (_, i) => i);
    if (p.attributes.NORMAL == null) { bad.push(`${mat}: no normals`); continue; }
    const N = read(p.attributes.NORMAL).a, C = p.attributes.COLOR_0 != null ? read(p.attributes.COLOR_0) : null, U = p.attributes.TEXCOORD_0 != null ? read(p.attributes.TEXCOORD_0).a : null;
    if (!C && !/^(glow|glass)/.test(mat)) bad.push(`${mat}: no vertex colour (COLOR_0)`);
    if (/^srf_/.test(mat) && !U) bad.push(`${mat}: srf_ needs UVs in metres (or use srfw_)`);
    for (let i = 0; i < P.length; i++) { if (!Number.isFinite(P[i])) { bad.push(`${mat}: a position is not a number`); break; } lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (!(l > .9 && l < 1.1)) { bad.push(`${mat}: normals are not unit length`); break; } }
    if (C) { let s = 0, m = 0; for (let i = 0; i < C.n; i++) { const v = (C.a[i * C.size] + C.a[i * C.size + 1] + C.a[i * C.size + 2]) / 3; s += v; m = Math.max(m, v); } if (m < .004) bad.push(`${mat}: painted black`); }
    const ratio = []; tris += I.length / 3;
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
      const e = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], f = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], A = Math.hypot(...n);
      if (A < 1e-9) { thin++; continue; }
      if (!g.materials[p.material]?.doubleSided && n[0] * (N[a] + N[b] + N[c]) + n[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + n[2] * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) against++;
      if (U) { const [i, j, k] = [I[t] * 2, I[t + 1] * 2, I[t + 2] * 2], u = Math.abs((U[j] - U[i]) * (U[k + 1] - U[i + 1]) - (U[k] - U[i]) * (U[j + 1] - U[i + 1])); ratio.push([Math.sqrt(u / A), A]); } }
    if (/^srf_/.test(mat) && ratio.length) { ratio.sort((a, b) => a[0] - b[0]); let s = 0; const all = ratio.reduce((x, r) => x + r[1], 0); const mid = ratio.find(r => (s += r[1]) > all / 2)[0]; if (mid < .5 || mid > 1.6) bad.push(`${mat}: UVs are ${mid.toFixed(2)} units a metre, want 1`); }
  }
  const size = hi.map((v, i) => v - lo[i]), cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, KB = bytes / 1024;
  if (tris > maxT * 1.02) bad.push(`${tris} triangles, budget ${maxT} (${kind})`);
  if (KB > maxK) bad.push(`${KB.toFixed(0)} KB, budget ${maxK}`);
  if (against > tris * .04) bad.push(`${against} triangles face away from their normals (inside out?)`);
  if (thin > tris * .01) bad.push(`${thin} triangles have no area`);
  if (lo[1] > .02) bad.push(`floats: lowest point is ${lo[1].toFixed(2)} m`); if (lo[1] < -.6) bad.push(`goes ${(-lo[1]).toFixed(2)} m under the floor`);
  if (!ex.offCentre && (Math.abs(cx) > Math.max(.12, size[0] * .16) || Math.abs(cz) > Math.max(.12, size[2] * .16))) bad.push(`origin is not the floor centre (middle at ${cx.toFixed(2)}, ${cz.toFixed(2)}); finish(off_centre=True) if meant`);
  if (Math.max(...size) > 30 || Math.max(...size) < .08) bad.push(`odd size ${size.map(v => v.toFixed(2))}; units are metres`);
  if (!mats.some(m => /snow$/.test(m))) note.push('wears no snow');
  return { name, bad, note, tris, KB, mats, size, prims, line: `${name.padEnd(18)} ${String(tris).padStart(5)}/${maxT} tris ${KB.toFixed(0).padStart(4)} KB  ${size.map(v => v.toFixed(2)).join(' x ')} m (w h d)  ${mats.join(' ')}` };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const k = process.argv.indexOf('--kind'), kind = k > 0 ? process.argv.splice(k, 2)[1] : undefined; let names = process.argv.slice(2).filter(a => !a.startsWith('--')).map(n => path.basename(n, '.glb'));
  if (process.argv.includes('--all')) names = fs.readdirSync(PROPS).filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4));
  if (!names.length) { console.log('usage: node tools/art/prop_check.mjs <name...> | --all [--kind hero|prop|repeat]'); process.exit(2); }
  let fail = 0; for (const n of names) { let r; try { r = check(n, { kind }); } catch (e) { r = { line: n, bad: [e.message], note: [] }; } console.log(`${r.bad.length ? 'FAIL' : 'ok  '} ${r.line}`); for (const b of r.bad) console.log('       ' + b); for (const b of r.note) console.log('       note: ' + b); fail += !!r.bad.length; }
  process.exit(fail ? 1 : 0);
}
