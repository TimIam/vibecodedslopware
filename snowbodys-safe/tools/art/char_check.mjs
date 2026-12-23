// Checks character files against the contract (docs/SPEC.md): no browser, no packages.
//   node tools/art/char_check.mjs kid goth ...        ids, or paths of .glb files; no argument: everything in assets/chars
// Exit code 1 when anything fails.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../assets/chars'), MAX_TRI = 9000, MAX_KB = 500, MIN_TEAM = .35, MAX_JIG = 10, MAX_MAT = 8;
const BONES = { hips: [null, 0, .86, 0], spine: ['hips', 0, .98, 0], chest: ['spine', 0, 1.16, 0], neck: ['chest', 0, 1.38, 0], head: ['neck', 0, 1.46, 0] };
for (const [s, k] of [['L', 1], ['R', -1]]) Object.assign(BONES, { ['upperarm.' + s]: ['chest', .20 * k, 1.33, 0], ['forearm.' + s]: ['upperarm.' + s, .45 * k, 1.33, 0], ['hand.' + s]: ['forearm.' + s, .68 * k, 1.33, 0], ['thigh.' + s]: ['hips', .11 * k, .82, 0], ['shin.' + s]: ['thigh.' + s, .11 * k, .45, 0], ['foot.' + s]: ['shin.' + s, .11 * k, .09, 0], ['toe.' + s]: ['foot.' + s, .11 * k, .03, .13] });
const EXTRA = /^(eye|lid|brow)\.[LR]$|^jig_\w+$/, MATS = /^(srf_\w+|team2?(_\w+)?)$/;
const TYPE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, FULL = { 5121: 255, 5123: 65535 };

function read(file) {
  const b = fs.readFileSync(file); if (b.readUInt32LE(0) !== 0x46546C67) throw new Error('not a GLB'); const n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const get = i => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = TYPE[a.componentType], k = SIZE[a.type], bpe = T.BYTES_PER_ELEMENT, step = v.byteStride || k * bpe, out = new Float64Array(a.count * k), dv = new DataView(bin.buffer, bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0)), f = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType], q = a.normalized ? FULL[a.componentType] : 1;
    for (let r = 0; r < a.count; r++) for (let c = 0; c < k; c++) out[r * k + c] = dv[f](r * step + c * bpe, true) / q; return out;
  };
  return { g, get, kb: b.length / 1024 };
}

function check(file) {
  const bad = [], warn = [], { g, get, kb } = read(file), near = (a, b, e = .0015) => Math.abs(a - b) <= e, id = path.basename(file, '.glb');
  if (kb > MAX_KB) bad.push(`${kb.toFixed(0)} KB, limit ${MAX_KB}`);
  if (g.images?.length) bad.push(`${g.images.length} textures inside: materials come from surfaces.js`); if (g.animations?.length) warn.push('has animations: they are ignored'); if (g.extensionsRequired?.length) bad.push('needs extensions: ' + g.extensionsRequired);
  // ---- skeleton
  if ((g.skins || []).length !== 1) { bad.push(`${(g.skins || []).length} skins, want 1`); return { id, bad, warn, line: '' }; }
  const sk = g.skins[0], parent = {}; g.nodes.forEach((n, i) => (n.children || []).forEach(c => { parent[c] = i; }));
  const world = i => { const t = g.nodes[i].translation || [0, 0, 0], p = parent[i] === undefined ? [0, 0, 0] : world(parent[i]); return t.map((v, k) => v + p[k]); }, ibm = get(sk.inverseBindMatrices), names = sk.joints.map(j => g.nodes[j].name);
  for (const j of Object.keys(parent).map(Number).concat(g.scenes[0].nodes)) { const n = g.nodes[j]; if (n.matrix || (n.rotation && !(near(Math.abs(n.rotation[3]), 1))) || (n.scale && n.scale.some(v => !near(v, 1)))) bad.push(`node ${n.name} is turned or scaled at rest`); }
  for (const [n, [par, ...at]] of Object.entries(BONES)) {
    const k = names.indexOf(n); if (k < 0) { bad.push('missing bone ' + n); continue; } const w = world(sk.joints[k]), p = g.nodes[parent[sk.joints[k]]]?.name;
    if (w.some((v, i) => !near(v, at[i]))) bad.push(`bone ${n} at ${w.map(v => v.toFixed(3))}, want ${at}`); if (par && p !== par) bad.push(`bone ${n} hangs on ${p}, want ${par}`);
  }
  names.forEach((n, k) => { const w = world(sk.joints[k]); for (let c = 0; c < 3; c++) if (!near(-ibm[k * 16 + 12 + c], w[c])) { bad.push(`bind matrix of ${n} does not match its place`); break; } if (!BONES[n] && !EXTRA.test(n)) bad.push(`unknown bone ${n} (allowed: eye/lid/brow.L/R, jig_*)`); });
  const jig = names.filter(n => /^jig_/.test(n)); if (jig.length > MAX_JIG) bad.push(`${jig.length} jig bones, limit ${MAX_JIG}`); for (const n of ['eye.L', 'eye.R', 'lid.L', 'lid.R']) if (!names.includes(n)) warn.push(`no ${n}: this face cannot ${/^eye/.test(n) ? 'look about' : 'blink'}`);
  // ---- surface
  let tris = 0, area = 0, team = 0, weightless = 0, empty = 0, naked = 0; const lo = [9, 9, 9], hi = [-9, -9, -9], mats = new Map(), seen = new Set(), used = new Set(), foreign = new Map();
  for (const n of g.nodes) if (n.mesh !== undefined && n.skin === undefined) bad.push(`mesh ${n.name} is not skinned`);
  for (const m of g.meshes) for (const p of m.primitives) {
    const A = p.attributes, name = g.materials?.[p.material]?.name || '(none)', X = get(A.POSITION), I = p.indices === undefined ? X.map((_, i) => i).subarray(0, X.length / 3) : get(p.indices); if (!MATS.test(name)) bad.push(`material "${name}" is not srf_*, team or team2`);
    for (const k of ['NORMAL', 'TEXCOORD_0', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0']) if (A[k] === undefined) bad.push(`${name}: no ${k}`); if (A.WEIGHTS_0 === undefined || A.JOINTS_0 === undefined) continue; const W = get(A.WEIGHTS_0), J = get(A.JOINTS_0);
    let a = 0; for (let i = 0; i < I.length; i += 3) { const [q, r, s] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], ux = X[r] - X[q], uy = X[r + 1] - X[q + 1], uz = X[r + 2] - X[q + 2], vx = X[s] - X[q], vy = X[s + 1] - X[q + 1], vz = X[s + 2] - X[q + 2], t = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; a += t; if (t < 1e-10) empty++; }
    tris += I.length / 3; area += a; if (/^team/.test(name)) team += a; mats.set(name, (mats.get(name) || 0) + I.length / 3); if (seen.has(A.POSITION)) continue; seen.add(A.POSITION);
    for (let v = 0; v < X.length / 3; v++) {
      for (let c = 0; c < 3; c++) { const x = X[v * 3 + c]; if (!Number.isFinite(x)) naked++; lo[c] = Math.min(lo[c], x); hi[c] = Math.max(hi[c], x); }
      let sum = 0; for (let c = 0; c < 4; c++) { const w = W[v * 4 + c]; sum += w; if (w > 0) { const b = names[J[v * 4 + c]]; used.add(b); if (w > .12 && b && ((/\.L$/.test(b) && X[v * 3] < -.06) || (/\.R$/.test(b) && X[v * 3] > .06))) foreign.set(b, (foreign.get(b) || 0) + 1); } } if (Math.abs(sum - 1) > .012) weightless++;
    }
  }
  if (tris > MAX_TRI) bad.push(`${tris} triangles, limit ${MAX_TRI}`); if (naked) bad.push(`${naked} broken coordinates`); if (weightless) bad.push(`${weightless} vertices whose weights do not add up to 1`); if (empty > tris * .02) warn.push(`${empty} triangles without any area`);
  for (const [b, n] of foreign) bad.push(`${n} vertices on the wrong side follow ${b}`); for (const b of Object.keys(BONES)) if (!used.has(b)) warn.push(`nothing follows bone ${b}`);
  const share = team / area; if (share < MIN_TEAM) bad.push(`team colour covers ${(share * 100).toFixed(0)}% of the surface, want ${MIN_TEAM * 100}%`); if (mats.size > MAX_MAT) warn.push(`${mats.size} materials: each is a draw call for 16 people, aim for 7`);
  if (lo[1] < -.03 || lo[1] > .02) bad.push(`soles at y ${lo[1].toFixed(3)}, want 0`); if (hi[1] < 1.6 || hi[1] > 2.15) bad.push(`top at y ${hi[1].toFixed(2)}, want 1.6 to 2.15`); if (hi[0] < .74 || hi[0] > .98 || lo[0] > -.74 || lo[0] < -.98) bad.push(`arms reach x ${lo[0].toFixed(2)} .. ${hi[0].toFixed(2)}: not the T-pose of the contract`); if (lo[2] < -.55 || hi[2] > .55) bad.push(`depth z ${lo[2].toFixed(2)} .. ${hi[2].toFixed(2)}, want within 0.55`);
  return { id, bad, warn, line: `${tris} tris, ${kb.toFixed(0)} KB, team ${(share * 100).toFixed(0)}%, ${names.length} bones (${jig.length} jig), height ${hi[1].toFixed(2)}, ${mats.size} materials: ${[...mats].sort((a, b) => b[1] - a[1]).map(([n, t]) => n + ' ' + t).join(', ')}` };
}

const args = process.argv.slice(2), files = (args.length ? args : fs.readdirSync(DIR).filter(f => f.endsWith('.glb'))).map(a => fs.existsSync(a) && a.endsWith('.glb') ? a : path.join(DIR, a.replace(/\.glb$/, '') + '.glb'));
let failed = 0; for (const f of files) { let r; try { r = check(f); } catch (e) { r = { id: path.basename(f), bad: [e.message], warn: [], line: '' }; } console.log(`${r.bad.length ? 'FAIL' : 'ok  '} ${r.id}: ${r.line}`); for (const b of r.bad) console.log('     x ' + b); for (const w of r.warn) console.log('     ! ' + w); if (r.bad.length) failed++; }
process.exit(failed ? 1 : 0);
