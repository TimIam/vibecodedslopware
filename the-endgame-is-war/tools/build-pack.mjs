// Builds the-endgame-is-war/assets/ from the realistic model pack (the-endgame-is-3d/assets-real).
//   npm i meshoptimizer sharp   (in any scratch folder)
//   NODE_LIBS=<that folder> node the-endgame-is-war/tools/build-pack.mjs [men|land] [--only id,id]
// Writes men.bin.gz / land.bin.gz (a JSON head and one binary body each) and foliage.webp.
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import { createRequire } from 'node:module';
import { THREE, readGlb, soupOf, nodeNamed, Soup } from './glb.mjs';
import { buildMan, MEN, CLIPS } from './build-men.mjs';
import { LAND, ENGINES } from './build-land.mjs';
const libs = process.env.NODE_LIBS; if (!libs) throw new Error('set NODE_LIBS to a folder with meshoptimizer and sharp installed');
const req = createRequire(path.join(path.resolve(libs), 'x.js')); const { MeshoptSimplifier: MS } = req('meshoptimizer'); const sharp = req('sharp');
await MS.ready; MS.useExperimentalFeatures = true;
const OUT = new URL('../assets/', import.meta.url), args = process.argv.slice(2), only = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',')) : null;
const want = k => !args.some(a => a === 'men' || a === 'land') || args.includes(k);

class Pack {
  constructor() { this.parts = []; this.size = 0; this.head = { models: {} }; }
  put(ta) { const pad = (4 - this.size % 4) % 4; if (pad) { this.parts.push(Buffer.alloc(pad)); this.size += pad; } const o = this.size; this.parts.push(Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength)); this.size += ta.byteLength; return o; }
  write(name) { const h = Buffer.from(JSON.stringify(this.head)), l = Buffer.alloc(4); const pad = (4 - (h.length + 4) % 4) % 4; l.writeUInt32LE(h.length + pad); const b = zlib.gzipSync(Buffer.concat([l, h, Buffer.alloc(pad, 32), ...this.parts]), { level: 9 }); fs.writeFileSync(new URL(name, OUT), b); console.log(name, (b.length / 1e6).toFixed(2) + ' MB', Object.keys(this.head.models).length, 'models'); }
}
// weld a soup into indexed arrays
function weld(s, skinned) {
  const m = new Map(), V = [], I = [];
  for (const q of s.v) {
    const k = q.p.map(x => Math.round(x * 2000)) + '|' + q.n.map(x => Math.round(x * 24)) + '|' + q.c.map(x => Math.round(Math.sqrt(x) * 60)) + '|' + q.surf + q.tint + (q.uv ? q.uv.map(x => Math.round(x * 4096)) : '') + (skinned ? q.j + '/' + q.w.map(x => Math.round(x * 50)) : '');
    let i = m.get(k); if (i === undefined) { i = V.length; V.push(q); m.set(k, i); } I.push(i);
  }
  const J = []; for (let i = 0; i < I.length; i += 3) if (I[i] !== I[i + 1] && I[i + 1] !== I[i + 2] && I[i] !== I[i + 2]) J.push(I[i], I[i + 1], I[i + 2]);
  return { V, I: new Uint32Array(J) };
}
function simplify({ V, I }, tris, { sloppy = false } = {}) {
  tris = Math.round(tris);
  if (I.length / 3 <= tris) return { V, I };
  const P = new Float32Array(V.flatMap(q => q.p)), A = new Float32Array(V.length * 7);
  V.forEach((q, i) => { A.set(q.n, i * 7); A.set(q.c.map(Math.sqrt), i * 7 + 3); A[i * 7 + 6] = q.surf / 16 + q.tint; });
  let [R] = MS.simplifyWithAttributes(I, P, 3, A, 7, [0.25, 0.25, 0.25, 0.9, 0.9, 0.9, 0.5], null, tris * 3, 1, ['Permissive', 'Prune']);
  if (R.length / 3 > tris * 1.35 && sloppy) { const [r2] = MS.simplifySloppy(R, P, 3, null, tris * 3, 1); if (r2.length) R = r2; }
  return compact(V, R);
}
function compact(V, R) { const map = new Map(), W = [], J = new Uint32Array(R.length); R.forEach((v, i) => { let k = map.get(v); if (k === undefined) { k = W.length; W.push(V[v]); map.set(v, k); } J[i] = k; }); return { V: W, I: J }; }
function putMesh(pk, { V, I }, skinned, uv) {
  const n = V.length, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const q of V) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q.p[k]); hi[k] = Math.max(hi[k], q.p[k]); }
  const P = new Uint16Array(n * 3), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), J = skinned && new Uint8Array(n * 4), W = skinned && new Uint8Array(n * 4), U = uv && new Uint16Array(n * 2);
  V.forEach((q, i) => {
    for (let k = 0; k < 3; k++) { P[i * 3 + k] = Math.round((q.p[k] - lo[k]) / (hi[k] - lo[k] || 1) * 65535); N[i * 4 + k] = Math.round(q.n[k] * 127); C[i * 4 + k] = Math.round(Math.sqrt(Math.min(1, Math.max(0, q.c[k]))) * 255); }
    N[i * 4 + 3] = q.surf; C[i * 4 + 3] = q.tint * 127;
    if (skinned) { let w = q.w.map((x, k) => [x, q.j[k]]).sort((a, b) => b[0] - a[0]), t = w.reduce((a, b) => a + b[0], 0) || 1, left = 255; w.forEach((e, k) => { const x = k === 3 ? Math.max(0, Math.round(e[0] / t * 255)) : Math.round(e[0] / t * 255); W[i * 4 + k] = Math.min(left, x); left -= W[i * 4 + k]; J[i * 4 + k] = e[0] ? e[1] : 0; }); W[i * 4] += left; }
    if (uv) { U[i * 2] = Math.round(Math.min(1, Math.max(0, q.uv[0])) * 65535); U[i * 2 + 1] = Math.round(Math.min(1, Math.max(0, q.uv[1])) * 65535); }
  });
  const X = n > 65535 ? I : new Uint16Array(I);
  return { n, lo, hi, p: pk.put(P), nr: pk.put(N), c: pk.put(C), ...(skinned ? { j: pk.put(J), w: pk.put(W) } : {}), ...(uv ? { uv: pk.put(U) } : {}), i: pk.put(X), ni: X.length, wide: X.BYTES_PER_ELEMENT === 4 };
}
const half = THREE.DataUtils.toHalfFloat;

if (want('men')) {
  const pk = new Pack(); pk.head.clips = CLIPS;
  for (const id of Object.keys(MEN)) {
    if (only && !only.has(id)) continue;
    const m = buildMan(id), big = m.bones > 20 ? 1.45 : 1, full = weld(m.soup, true);
    const noface = weld(m.soup.filter(a => !/^(eye|sclera|skin_lip|eye_hi|nostril|tooth|socket)$/.test(a.role) || a.role === 'socket'), true);
    const lods = [simplify(full, 3000 * big), simplify(noface, 850 * big, { sloppy: true }), simplify(noface, 210 * big, { sloppy: true })];
    // the animation: three rows of a matrix per bone per frame, as half floats
    const A = new Uint16Array(m.frames.length * m.bones * 12); let o = 0;
    for (const F of m.frames) for (const M of F) { const e = M.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) A[o++] = half(e[c * 4 + r]); }
    pk.head.models[id] = { bones: m.bones, frames: m.frames.length, anim: pk.put(A), clips: m.clips, lods: lods.map(l => putMesh(pk, l, true)) };
    console.log(id, 'bones', m.bones, 'frames', m.frames.length, 'tris', lods.map(l => l.I.length / 3).join('/'));
  }
  pk.write('men.bin.gz');
}
if (want('land')) {
  const pk = new Pack();
  // both foliage atlases side by side
  const a = readGlb('env_forest').image(0), b = readGlb('env_forest').image(1), ma = await sharp(a).metadata(), mb = await sharp(b).metadata(); console.log('atlases', ma.width, ma.height, mb.width, mb.height);
  const S = 1024; await sharp({ create: { width: S * 2, height: S, channels: 4, background: { r: 60, g: 80, b: 30, alpha: 0 } } }).composite([{ input: await sharp(a).resize(S, S).toBuffer(), left: 0, top: 0 }, { input: await sharp(b).resize(S, S).toBuffer(), left: S, top: 0 }]).webp({ quality: 82, alphaQuality: 90 }).toFile(new URL('foliage.webp', OUT).pathname.replace(/^\/([A-Z]:)/, '$1'));
  const emit = (id, soup, lodT) => {
    const solid = soup.filter(q => !q.uv), cards = soup.filter(q => !!q.uv).map(q => ({ uv: [q.uv[0] * 0.5 + (q.img === 'forest_atlas' ? 0.5 : 0), q.uv[1]], surf: 3 })), M = pk.head.models[id] = { lods: [] };
    for (const [tris, keep] of lodT) {
      const L = {};
      if (solid.v.length) { const w = weld(solid, false); L.solid = putMesh(pk, tris ? simplify(w, Math.max(8, tris), { sloppy: tris < 300 }) : w, false); }
      if (cards.v.length && keep > 0) L.cards = putMesh(pk, weld(thin(cards, keep), false), false, true);
      M.lods.push(L);
    }
    console.log(id, M.lods.map(l => ((l.solid?.ni || 0) / 3) + '+' + ((l.cards?.ni || 0) / 3)).join(' / '));
  };
  // fewer, bigger cards: whole cards are dropped and the rest grown to keep the crown's cover
  function thin(s, keep) {
    if (keep >= 1) return s;
    const key = q => q.p.map(x => Math.round(x * 200)).join(), id = new Map(), up = [], find = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, T = s.v.length / 3, ta = [];
    for (let t = 0; t < T; t++) { const k = [0, 1, 2].map(e => { const q = key(s.v[t * 3 + e]); if (!id.has(q)) { id.set(q, up.length); up.push(up.length); } return id.get(q); }); up[find(k[1])] = find(k[0]); up[find(k[2])] = find(k[0]); ta.push(k[0]); }
    const g = new Map(); ta.forEach((a, t) => { const r = find(a); (g.get(r) || g.set(r, []).get(r)).push(t); });
    const o = new Soup(), grow = Math.min(2.1, 1 / Math.sqrt(keep)); let acc = 0.5;
    for (const ts of g.values()) { acc += keep; if (acc < 1) continue; acc -= 1; const c = [0, 0, 0]; for (const t of ts) for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) c[k] += s.v[t * 3 + e].p[k] / (ts.length * 3); for (const t of ts) for (let e = 0; e < 3; e++) { const q = s.v[t * 3 + e]; o.v.push({ ...q, p: q.p.map((x, k) => c[k] + (x - c[k]) * grow) }); } }
    return o;
  }
  for (const [file, list] of Object.entries(LAND)) for (const [node, lodT, o = {}] of list) {
    if (only && !only.has(o.as || node)) continue;
    const g = readGlb(file), i = nodeNamed(g, node); if (i < 0) { console.warn('!! no', file, node); continue; }
    emit(o.as || node, soupOf(g, i, { tint: o.tint || (() => 0) }), lodT);
  }
  for (const [id, f] of Object.entries(ENGINES)) if (!only || only.has(id)) emit(id, f(), [[0, 1], [260, 1]]);
  pk.write('land.bin.gz');
}
