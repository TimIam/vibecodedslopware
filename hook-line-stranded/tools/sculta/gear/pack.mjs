// Build the reels: _lib.sculta + <id>.sculta -> sculta -> split long edges, bake occlusion, quantise -> assets/gear/reel_<id>.bin
//   node tools/sculta/gear/pack.mjs [id ...] [--png dir]
// Part names: rotor_/spool_/handle_/knob_ parts move (js/fishing/gearModels-reels.js), everything else is fixed.
import fs from 'node:fs'; import { gzipSync } from 'node:zlib'; import path from 'node:path'; import os from 'node:os'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.resolve(here, '../../../assets/gear'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gear-'));
const argv = process.argv.slice(2), pi = argv.indexOf('--png'), png = pi >= 0 ? argv.splice(pi, 2)[1] : null;
const ids = argv.length ? argv : fs.readdirSync(here).filter(f => /^[a-z]\w*\.sculta$/.test(f)).map(f => f.slice(0, -7));
const lib = fs.readFileSync(path.join(here, '_lib.sculta'), 'utf8');
for (const id of ids) {
  const src = path.join(tmp, id + '.sculta'), glb = path.join(tmp, id + '.glb'); fs.writeFileSync(src, lib + '\n' + fs.readFileSync(path.join(here, id + '.sculta'), 'utf8'));
  let log = ''; try { log = execFileSync('cmd.exe', ['/d', '/c', 'sculta.cmd', 'eval', '--scene', '--no-strict', '--out', glb, ...(png ? ['--render', path.join(png, id + '.png'), '--size', '900'] : []), src], { encoding: 'utf8' }); } catch (e) { console.error(id, 'FAILED\n', (e.stdout || '').slice(-1500), (e.stderr || '').slice(-1500)); continue; }
  const warn = log.split('\n').filter(l => /WARN|ERR/.test(l)).join('\n').slice(0, 500); if (warn) console.log(id, warn);
  const parts = read(glb).map(p => split(p, 0.010)); occlude(parts); write(path.join(out, `reel_${id}.bin`), parts, id);
}
function read(f) {
  const b = fs.readFileSync(f), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l)), bin = b.subarray(20 + l + 8), list = [];
  const acc = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], o = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), n = a.count * (a.type === 'VEC3' ? 3 : 1), T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType]; return new T(bin.buffer.slice(o, o + n * T.BYTES_PER_ELEMENT)); };
  const mulq = (n, p) => { let [x, y, z] = p; if (n.scale) { x *= n.scale[0]; y *= n.scale[1]; z *= n.scale[2]; } if (n.rotation) { const [a, b, c, w] = n.rotation, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);[x, y, z] = [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; } return [x, y, z]; };
  const walk = (i, chain) => { const n = j.nodes[i]; if (n.matrix) throw new Error('matrix node'); const c = [n, ...chain];
    if (n.mesh !== undefined) for (const pr of j.meshes[n.mesh].primitives) { const P = Array.from(acc(pr.attributes.POSITION)), N = Array.from(acc(pr.attributes.NORMAL)); for (let k = 0; k < P.length; k += 3) { let p = P.slice(k, k + 3), q = N.slice(k, k + 3); for (const m of c) { p = mulq(m, p); q = mulq({ rotation: m.rotation }, q); if (m.translation) p = p.map((v, z) => v + m.translation[z]); } for (let z = 0; z < 3; z++) { P[k + z] = p[z]; N[k + z] = q[z]; } } list.push({ name: n.name || j.meshes[n.mesh].name, mat: j.materials?.[pr.material]?.name || 'body', P, N, I: Array.from(acc(pr.indices)) }); }
    for (const k of n.children || []) walk(k, c); };
  for (const r of j.scenes[j.scene || 0].nodes) walk(r, []); return list;
}
function split(p, L) {
  for (let pass = 0; pass < 5; pass++) {
    const { P, N, I } = p, mid = new Map(), J = []; let any = false;
    const len = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
    const m = (a, b) => { const k = a < b ? a * 1e7 + b : b * 1e7 + a; if (!mid.has(k)) { mid.set(k, P.length / 3); for (let z = 0; z < 3; z++) P.push((P[a * 3 + z] + P[b * 3 + z]) / 2); const n = [0, 1, 2].map(z => N[a * 3 + z] + N[b * 3 + z]), l = Math.hypot(...n) || 1; N.push(...n.map(v => v / l)); } return mid.get(k); };
    // same answer for both sides of a hard edge: decide on length only
    for (let i = 0; i < I.length; i += 3) { let t = [I[i], I[i + 1], I[i + 2]], e = [len(t[0], t[1]), len(t[1], t[2]), len(t[2], t[0])], k = e.indexOf(Math.max(...e)); if (e[k] <= L) { J.push(...t); continue; } any = true; t = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]]; const q = m(t[0], t[1]); J.push(t[0], q, t[2], q, t[1], t[2]); }
    p.I = J; if (!any) break;
  }
  return p;
}
function occlude(parts) { // ray-cast ambient occlusion on a uniform grid
  const T = []; for (const p of parts) for (let i = 0; i < p.I.length; i += 3) T.push([0, 1, 2].map(k => [0, 1, 2].map(z => p.P[p.I[i + k] * 3 + z])));
  const C = 0.004, grid = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
  T.forEach((t, i) => { const lo = [0, 1, 2].map(z => Math.floor(Math.min(t[0][z], t[1][z], t[2][z]) / C)), hi = [0, 1, 2].map(z => Math.floor(Math.max(t[0][z], t[1][z], t[2][z]) / C)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
  const R = 0.026, dirs = []; for (let i = 0; i < 40; i++) { const u = (i + 0.5) / 40, a = i * 2.39996, r = Math.sqrt(1 - u * u); dirs.push([Math.cos(a) * r, Math.sin(a) * r, u]); }
  const hit = (o, d) => { let last = ''; for (let s = 0.0004; s < R; s += C * 0.6) { const x = Math.floor((o[0] + d[0] * s) / C), y = Math.floor((o[1] + d[1] * s) / C), z = Math.floor((o[2] + d[2] * s) / C), k = key(x, y, z); if (k === last) continue; last = k; const g = grid.get(k); if (!g) continue; let best = 9;
      for (const i of g) { const [a, b, c] = T[i], e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-14) continue; const f = 1 / det, q = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = f * (q[0] * h[0] + q[1] * h[1] + q[2] * h[2]); if (u < 0 || u > 1) continue; const w = [q[1] * e1[2] - q[2] * e1[1], q[2] * e1[0] - q[0] * e1[2], q[0] * e1[1] - q[1] * e1[0]], v = f * (d[0] * w[0] + d[1] * w[1] + d[2] * w[2]); if (v < 0 || u + v > 1) continue; const t = f * (e2[0] * w[0] + e2[1] * w[1] + e2[2] * w[2]); if (t > 2e-5 && t < best) best = t; }
      if (best < R) return best; } return R; };
  for (const p of parts) { p.C = new Uint8Array(p.P.length / 3 * 4); for (let i = 0; i < p.P.length / 3; i++) { const n = p.N.slice(i * 3, i * 3 + 3), t = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let a = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]; const l = Math.hypot(...a) || 1; a = a.map(v => v / l); const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], o = [0, 1, 2].map(z => p.P[i * 3 + z] + n[z] * 1.5e-4); let s = 0, w = 0; for (const d of dirs) { const r = [0, 1, 2].map(z => a[z] * d[0] + b[z] * d[1] + n[z] * d[2]), h = hit(o, r) / R; s += d[2] * Math.sqrt(h); w += d[2]; } const v = Math.round(255 * (0.12 + 0.88 * Math.pow(s / w, 1.15))); p.C.set([v, v, v, 255], i * 4); } }
}
function write(file, parts, id) {
  // one part per moving group + material
  const g = new Map(); for (const p of parts) { const k = /^(rotor|spool|handle|knob)_/.exec(p.name)?.[1] || 'fixed', q = k + '|' + p.mat; if (!g.has(q)) g.set(q, { name: k + '_' + p.mat, mat: p.mat, P: [], N: [], C: [], I: [] }); const m = g.get(q), b = m.P.length / 3; for (const v of p.P) m.P.push(v); for (const v of p.N) m.N.push(v); for (const v of p.C) m.C.push(v); for (const v of p.I) m.I.push(v + b); }
  const head = [], blob = []; let off = 0, tris = 0;
  for (const p of g.values()) {
    const n = p.P.length / 3, lo = [0, 1, 2].map(z => { let m = 1e9; for (let i = 0; i < n; i++) m = Math.min(m, p.P[i * 3 + z]); return m; }); let ext = 0; for (let i = 0; i < n * 3; i++) ext = Math.max(ext, p.P[i] - lo[i % 3]); const sc = ext / 65535, q = new Uint16Array(n * 4), nn = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let z = 0; z < 3; z++) { q[i * 4 + z] = Math.round((p.P[i * 3 + z] - lo[z]) / sc); nn[i * 4 + z] = Math.round(p.N[i * 3 + z] * 127); }
    const ix = n > 65535 ? new Uint32Array(p.I) : new Uint16Array(p.I), bufs = [q, nn, new Uint8Array(p.C), ix].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength)); let len = bufs.reduce((s, b) => s + b.length, 0); if (len % 4) { bufs.push(Buffer.alloc(4 - len % 4)); len += 4 - len % 4; }
    head.push({ name: p.name, mat: p.mat, nv: n, ni: ix.length, lo, sc, off }); blob.push(...bufs); off += len; tris += ix.length / 3;
  }
  let j = JSON.stringify({ parts: head, id }); j += ' '.repeat((4 - Buffer.byteLength(j) % 4) % 4); const h = Buffer.alloc(4); h.writeUInt32LE(Buffer.byteLength(j)); fs.writeFileSync(file, gzipSync(Buffer.concat([h, Buffer.from(j), ...blob]), { level: 9 })); console.log(id, Math.round(fs.statSync(file).size / 1024) + ' KB', tris + ' tris', head.map(p => p.name).join(' '));
}
