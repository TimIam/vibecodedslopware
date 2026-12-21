#!/usr/bin/env node
// Finds places where a building's shadow would leak. three.js draws shadows with back faces, so an open shell (a
// mushroom cap without an underside, a one-sided cloth) casts only its outline. This looks along the sun at each
// model, turned to face four ways, and counts the area that front faces cover and no back face does.
//   node aisle-of-the-damned/tools/art/bld-shadow-check.mjs [--max 0.3] [--why] <name or .glb>...
// --suns el:az,... in degrees (default: the town's sun at clock 0.3 and 0.6).
// A model passes when the worst view leaks at most --max square metres. --why lists the leaking spots.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), dir = path.join(here, '..', '..', 'assets', 'blockout');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
const max = +opt('max', 0.3), suns = opt('suns', '50:-22,24:6').split(',').map(s => s.split(':').map(Number)), why = args.includes('--why');
const names = args.filter(a => !a.startsWith('--')), STEP = 0.04, LOW = 0.2;   // light that gets in lower than LOW lands under the building
const files = names.length ? names.map(n => n.endsWith('.glb') ? n : path.join(dir, n + '.glb')) : fs.readdirSync(dir).filter(f => f.startsWith('bld_')).map(f => path.join(dir, f));
const C = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function load(f) {
  const b = fs.readFileSync(f), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl)), bin = b.subarray(28 + jl), tris = [];
  const acc = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = C[a.componentType], n = N[a.type], st = v.byteStride || n * T.BYTES_PER_ELEMENT, o = new Float64Array(a.count * n);
    for (let k = 0; k < a.count; k++) { const at = (v.byteOffset || 0) + (a.byteOffset || 0) + k * st, r = new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * T.BYTES_PER_ELEMENT)); for (let c = 0; c < n; c++) o[k * n + c] = r[c]; } return o; };
  for (const nd of j.nodes) { if (nd.mesh == null) continue; if (nd.rotation || nd.scale || nd.matrix || nd.translation) throw new Error(f + ': node transform not handled');
    for (const p of j.meshes[nd.mesh].primitives) { if (p.extensions?.KHR_draco_mesh_compression || p.extensions?.EXT_meshopt_compression) throw new Error(f + ': compressed'); const m = j.materials[p.material]; tris.push({ P: acc(p.attributes.POSITION), I: acc(p.indices), m: m.name, two: !!m.doubleSided }); } }
  return tris;
}
let bad = 0;
for (const f of files) {
  const prims = load(f); let worst = 0, at = ''; const spots = new Map();
  for (const [el, az] of suns) for (const rot of [0, 90, 180, 270]) {
    const e = el * Math.PI / 180, a = (az - rot) * Math.PI / 180, L = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
    const U = [Math.cos(a), 0, -Math.sin(a)], V = [L[1] * U[2] - L[2] * U[1], L[2] * U[0] - L[0] * U[2], L[0] * U[1] - L[1] * U[0]];
    const W = 700, g = new Float32Array(W * W).fill(-1e9), src = new Int32Array(W * W).fill(-1), back = new Uint8Array(W * W), hit = new Float32Array(W * W), who = [];
    prims.forEach((p, pi) => { for (let t = 0; t < p.I.length; t += 3) {
      const q = [0, 1, 2].map(k => { const o = p.I[t + k] * 3, x = p.P[o], y = p.P[o + 1], z = p.P[o + 2]; return [(x * U[0] + y * U[1] + z * U[2]) / STEP + W / 2, (x * V[0] + y * V[1] + z * V[2]) / STEP + W / 2, x * L[0] + y * L[1] + z * L[2], x, y, z]; });
      const ar = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]); if (Math.abs(ar) < 1e-9) continue;
      const front = ar > 0, id = who.length; who.push([pi, q]);
      for (let y = Math.max(0, Math.ceil(Math.min(q[0][1], q[1][1], q[2][1]))); y <= Math.min(W - 1, Math.max(q[0][1], q[1][1], q[2][1])); y++) for (let x = Math.max(0, Math.ceil(Math.min(q[0][0], q[1][0], q[2][0]))); x <= Math.min(W - 1, Math.max(q[0][0], q[1][0], q[2][0])); x++) {
        const w0 = ((q[1][0] - x) * (q[2][1] - y) - (q[2][0] - x) * (q[1][1] - y)) / ar, w1 = ((q[2][0] - x) * (q[0][1] - y) - (q[0][0] - x) * (q[2][1] - y)) / ar, w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue; const i = y * W + x, d = w0 * q[0][2] + w1 * q[1][2] + w2 * q[2][2];
        if (!front || p.two) back[i] = 1; if (front && d > g[i]) { g[i] = d; src[i] = id; hit[i] = w0 * q[0][4] + w1 * q[1][4] + w2 * q[2][4]; }
      } } });
    let n = 0; for (let i = 0; i < W * W; i++) if (src[i] >= 0 && !back[i] && hit[i] > LOW) { n++; const [pi, q] = who[src[i]], c = [3, 4, 5].map(k => Math.round((q[0][k] + q[1][k] + q[2][k]) / 3 * 1.0)), k = prims[pi].m + ' x' + c[0] + ' y' + -c[2] + ' z' + c[1]; spots.set(k, (spots.get(k) || 0) + STEP * STEP / (suns.length * 4)); }
    if (n * STEP * STEP > worst) { worst = n * STEP * STEP; at = `sun ${el}:${az} turned ${rot}`; }
  }
  const ok = worst <= max; if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'LEAK'} ${path.basename(f, '.glb').padEnd(26)} worst ${worst.toFixed(3)} m2  ${at}`);
  if (why && !ok) for (const [k, v] of [...spots].sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log('       ' + v.toFixed(3) + '  ' + k + '  (Blender axes)');
}
process.exit(bad ? 1 : 0);
