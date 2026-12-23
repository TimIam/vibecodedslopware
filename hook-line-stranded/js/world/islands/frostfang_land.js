// Ground of Frostfang Fjord: height function, terrain mesh, carved granite, shore ice, floes.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, noise2, rng, smooth, clamp, lerp } from '../../core/util.js';

const segD = (x, z, a) => { const [ax, az, bx, bz] = a, t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)); return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t); };
export const PATHS = [[0, 12, 0, 32], [0, 20, 8, 20.6], [-1, 23, -9, 26], [-2, 18, -13, 14], [1, 12, 3.4, 1.5]];
export const pathD = (x, z) => Math.min(...PATHS.map(p => segD(x, z, p)));
export const FLATS = [[0, 19, 7, 13], [13.5, 19, 7.5, 11], [-17, 13, 5.5, 10], [-14, 31, 5, 9], [0, 30, 4, 8]];
export const shoreR = (x, z) => { const r = Math.hypot(x, z) || 1, c = x / r, s = z / r; return 41 + (fbm(c * 1.7 + 5, s * 1.7 + 2, 3) - 0.5) * 15 + (noise2(c * 9 + 20, s * 9 + 20) - 0.5) * 3.4 - 4.5 * smooth(0.75, 1, s); };
// the frozen falls: two steps down a gully in the cliff
export const FALL = { x: 4.5, lips: [[-7.2, 10.9], [-4.1, 5.5]], foot: 1.72 };
const fallY = z => 1.72 + 3.75 * smooth(-3.4, -4.15, z) + 5.4 * smooth(-6.5, -7.3, z) + 0.12 * clamp(-4 - z, 0, 3);
export function heightAt(x, z) {
  const r = Math.hypot(x, z), d = shoreR(x, z) - r;
  if (d < -40) return -17;
  let flat = 0; for (const [fx, fz, a, b] of FLATS) flat = Math.max(flat, smooth(b, a, Math.hypot(x - fx, z - fz)));
  const pd = pathD(x, z), n = fbm(x / 3.1, z / 3.1, 3) - 0.5;
  if (d <= 0) { const u = -d; return Math.max(-17, -Math.pow(u, 1.28) * 0.36 - 0.1 * Math.min(1, u) + (fbm(x / 4.5 + 9, z / 4.5, 4) - 0.5) * 2.6 * smooth(0, 7, u) * (Math.abs(x) < 6 ? 0.4 : 1)); }
  let y = 1.3 * smooth(0, 4.5, d) + 0.45 * smooth(6, 22, d);
  const w = (fbm(x / 9 + 3, z / 9 + 7, 4) - 0.5) * 13;
  let hill = 14 * smooth(21, 5, Math.hypot((x + 5) * 0.8, (z + 19) * 1.12) + w) + 7 * smooth(14, 3, Math.hypot(x - 23, z + 13) + w * 0.7) + 5.5 * smooth(13, 3, Math.hypot(x + 28, z + 5) + w * 0.6);
  hill += (fbm(x / 2.6 + 40, z / 2.6, 3) - 0.5) * 2.2 * smooth(1.5, 5, hill);
  const t = hill / 3.4, f = t - Math.floor(t); hill = lerp(hill, (Math.floor(t) + smooth(0.2, 0.8, f)) * 3.4, 0.62);
  const open = 1 - flat; y += hill * open * smooth(1, 7, d) * lerp(1, 0.25, smooth(3, 1, pd) * smooth(-2, 6, z));
  y += n * 0.85 * lerp(1, 0.22, Math.max(flat, smooth(3, 1.2, pd))) * smooth(0, 3, d) + (noise2(x * 1.3, z * 1.3) - 0.5) * 0.1;
  y = lerp(y, 1.06, smooth(3.4, 1.4, Math.hypot(x, z - 29.2)));
  if (x > -18 && x < -10 && z > 28) y = lerp(y, Math.min(y, 0.62), smooth(3.1, 2.6, Math.abs(x + 14)) * smooth(29.1, 30, z) * smooth(39.5, 38, z)); // clear of the boathouse floor
  const gx = Math.abs(x - FALL.x + 0.5 * (noise2(z * 0.9, 31) - 0.5)); if (gx < 4.4 && z > -12 && z < 2.5) y = lerp(y, Math.min(y, fallY(z)), smooth(4.2, 2.5, gx) * smooth(-12, -9.5, z) * smooth(2.5, 1, z)); // the gully the falls cut
  return y - 0.08 * smooth(1.5, 0.6, pd);
}

export function buildTerrain(mat) {
  const ax = []; for (let v = -46.2; v < 46.3; v += 0.6) ax.push(v); for (let v = 47.4; v <= 60; v += 1.2) { ax.push(v); ax.unshift(-v); } // finer where there is land for (let k = 1; k <= 12; k++) { const e = 60 + 2 * k + k * k * 0.9; ax.push(e); ax.unshift(-e); }
  const n = ax.length, pos = new Float32Array(n * n * 3), hs = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, y = heightAt(ax[i], ax[j]); hs[o] = y; pos[o * 3] = ax[i]; pos[o * 3 + 1] = y; pos[o * 3 + 2] = ax[j]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const idx = []; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; (i + j) & 1 ? idx.push(a, c, b, b, c, d) : idx.push(a, c, d, a, d, b); }
  g.setIndex(idx); g.computeVertexNormals();
  const nor = g.attributes.normal, splat = new Float32Array(n * n * 4), col = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = j * n + i, q = (a, b) => hs[clamp(b, 0, n - 1) * n + clamp(a, 0, n - 1)], ao = clamp(1 + (hs[o] - (q(i - 5, j) + q(i + 5, j) + q(i, j - 5) + q(i, j + 5)) / 4) * 0.22, 0.55, 1.05);
    splatFor(ax[i], hs[o], ax[j], nor.getY(o), splat, o * 4, true); const trod = hs[o] > 0.6 ? smooth(1.15, 0.3, pathD(ax[i], ax[j]) + (noise2(ax[i] * 1.1, ax[j] * 1.1 + 40) - 0.5) * 0.7) * (0.72 + 0.28 * noise2(ax[i] * 2.1, ax[j] * 2.1)) : 0; // walked snow is grey and grubby
    col[o * 3] = ao * (1 - 0.36 * trod); col[o * 3 + 1] = ao * (1 - 0.42 * trod); col[o * 3 + 2] = ao * (1.01 - 0.5 * trod);
  }
  g.setAttribute('splat', new THREE.BufferAttribute(splat, 4)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = true; m.name = 'ground'; return m;
}
// weights: granite, snow, shore stone, trodden earth
function splatFor(x, y, z, ny, out, o, ground) {
  const n = noise2(x * 0.7 + 3, z * 0.7), n2 = noise2(x * 2.3, z * 2.3 + 8), k = ny + (n - 0.5) * 0.22 + (n2 - 0.5) * 0.12;
  let snow = smooth(0.66, 0.8, k) * smooth(0.45, 1.15, y + (n - 0.5) * 0.9), earth = 0, peb = 0;
  if (ground) {
    peb = smooth(1.0, 0.3, y + (n2 - 0.5) * 0.5) * smooth(-9, -1, y);
    const p = pathD(x, z); earth = smooth(1.3, 0.2, p + (n - 0.5) * 1.1) * (0.2 + 0.36 * n2); snow *= 1 - earth;
  }
  const rock = Math.max(0.0, 1 - snow - peb - earth), s = rock + snow + peb + earth || 1;
  out[o] = rock / s; out[o + 1] = snow / s; out[o + 2] = peb / s; out[o + 3] = earth / s;
}

// ---- split granite: an icosphere cut by joint planes (three rough families, as granite breaks) and weathered. The normals
// come from the planes themselves, so faces read as flat rock and edges as edges without spending triangles on them. ----
const protos = new Map();
function rockProto(seed, detail) {
  const key = seed + ':' + detail; if (protos.has(key)) return protos.get(key);
  const R = rng(seed * 131 + 7), planes = [], add = (x, y, z, o) => planes.push([new THREE.Vector3(x, y, z).normalize(), o]), j = q => (R() - 0.5) * q;
  for (const s of [-1, 1]) { add(s, j(0.35), j(0.4), 0.62 + R() * 0.2); add(j(0.4), j(0.35), s, 0.6 + R() * 0.22); add(s, 0.25 + j(0.7), s * (0.7 + j(0.5)), 0.74 + R() * 0.16); add(s, 0.2 + j(0.7), -s * (0.7 + j(0.5)), 0.76 + R() * 0.16); }
  add(j(0.4), 1, j(0.4), 0.56 + R() * 0.14); add(j(1.6), 1, j(1.6), 0.7 + R() * 0.12); for (let k = 0; k < 7; k++) add(j(2), j(1.5), j(2), 0.78 + R() * 0.14);
  let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, v = new THREE.Vector3(), N = new Float32Array(p.count * 3), a = new THREE.Vector3(), s = seed * 3.7;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let m, m2, n1, n2, o1, o2;
    const cut = () => { m = m2 = 1.1; n1 = n2 = v; o1 = o2 = 0; for (const [n, o] of planes) { const c = v.dot(n); if (c > 0.05) { const t = o / c; if (t < m) { m2 = m; n2 = n1; o2 = o1; m = t; n1 = n; o1 = o; } else if (t < m2) { m2 = t; n2 = n; o2 = o; } } } };
    cut(); if (o1 && o2) { a.copy(n1).divideScalar(o1).addScaledVector(n2, -1 / o2); const l = a.length(), d = v.dot(a) / l; if (Math.abs(d) < 0.44 / (detail + 1)) { v.addScaledVector(a, -d / l).normalize(); cut(); } } // slide onto the nearest crease
    const e = smooth(0.0, 0.05, m2 - m); a.copy(n1).lerp(n2, 0.5 * (1 - e)); const nz = (fbm(v.x * 2.4 + s + v.y * 1.7, v.z * 2.4 - v.y * 2.1 + s, 3) - 0.5), n4 = noise2(v.x * 9 + v.y * 7 + s, v.z * 9 - v.y * 6) - 0.5;
    a.x += nz * 0.35 + n4 * 0.22; a.z -= nz * 0.3 - n4 * 0.2; a.y += n4 * 0.25; a.normalize(); N.set([a.x, a.y, a.z], i * 3);
    v.multiplyScalar(m * (0.965 + 0.035 * e) + nz * 0.075 + n4 * 0.028); p.setXYZ(i, v.x, v.y, v.z);
  }
  const out = { p: p.array, n: N, i: g.index.array }; g.dispose(); protos.set(key, out); return out;
}
// rocks: [{x,y,z,s,seed,sx,sy,sz,rot,detail}] in one mesh sharing the ground material
export function buildRocks(rocks, mat) {
  const P = [], Q = [], I = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
  for (const r of rocks) { const pr = rockProto(r.seed % 9, r.detail ?? 5), base = P.length / 3; q.setFromEuler(e.set(r.rx || 0, r.rot || 0, r.rz || 0)); m.compose(new THREE.Vector3(r.x, r.y, r.z), q, new THREE.Vector3(r.s * (r.sx || 1), r.s * (r.sy || 1), r.s * (r.sz || 1))); for (let k = 0; k < pr.p.length; k += 3) { v.set(pr.p[k], pr.p[k + 1], pr.p[k + 2]).applyMatrix4(m); P.push(v.x, v.y, v.z); v.set(pr.n[k] / (r.sx || 1), pr.n[k + 1] / (r.sy || 1), pr.n[k + 2] / (r.sz || 1)).normalize().applyQuaternion(q); Q.push(v.x, v.y, v.z); } for (const t of pr.i) I.push(t + base); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I);
  const n = P.length / 3, splat = new Float32Array(n * 4), col = new Float32Array(n * 3), nor = g.attributes.normal;
  for (let k = 0; k < n; k++) { const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2]; splatFor(x, y, z, nor.getY(k) * 0.98, splat, k * 4, false); const a = clamp(0.62 + (y - heightAt(x, z)) * 0.45, 0.5, 1) * lerp(0.78, 1, clamp(nor.getY(k) + 0.6)); col[k * 3] = a; col[k * 3 + 1] = a; col[k * 3 + 2] = a; }
  g.setAttribute('splat', new THREE.BufferAttribute(splat, 4)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'granite'; return mesh;
}
export function rockList() {
  const R = rng(4242), out = [], clear = (x, z, r) => pathD(x, z) > r + 1.4 && FLATS.every(f => Math.hypot(x - f[0], z - f[1]) > f[2] * 0.95 + r) && !(Math.abs(x) < 4.5 + r && z > 26) && !(Math.abs(x + 14) < 5 + r && z > 26);
  const put = (x, z, s, o = {}) => out.push({ x, z, s, y: heightAt(x, z) + s * (o.up ?? 0.12), seed: Math.floor(R() * 9), rot: R() * 6.28, rx: (R() - 0.5) * 0.5, rz: (R() - 0.5) * 0.5, sy: 0.72 + R() * 0.5, sx: 0.85 + R() * 0.45, ...o });
  // tide line
  for (let k = 0; k < 190; k++) { const a = R() * 6.283, c = Math.sin(a), s = Math.cos(a), sr = shoreR(c, s), r = sr + (R() - 0.42) * 7, z = s * r, x = c * r, q = 0.35 + R() ** 2.4 * 1.9; if (clear(x, z, q)) put(x, z, q, { detail: q > 1 ? 5 : 3 }); }
  // outcrops standing out of the hills
  for (let k = 0, n = 0; k < 14000 && n < 300; k++) { const a = R() * 6.283, r = Math.sqrt(R()) * 40, x = Math.cos(a) * r, z = Math.sin(a) * r, sl = Math.hypot(heightAt(x + 0.7, z) - heightAt(x - 0.7, z), heightAt(x, z + 0.7) - heightAt(x, z - 0.7)) / 1.4; if (sl < 0.8 || (Math.abs(x - 4.5) < 2.9 && z < 2 && z > -13)) continue; const q = 0.75 + R() ** 1.4 * 1.65; if (out.some(o => o.cl && Math.hypot(o.x - x, o.z - z) < (o.s + q) * 0.42)) continue; if (!clear(x, z, q)) continue; put(x, z, q, { up: -0.22, detail: q > 1.3 ? 5 : 4, sy: 1.1 + R() * 0.75, rot: 0.45 + (R() - 0.5) * 0.5 + (R() * 4 | 0) * 1.571, rx: (R() - 0.5) * 0.2, rz: (R() - 0.5) * 0.2, cl: true }); n++; }
  // seabed boulders
  for (let k = 0; k < 60; k++) { const a = R() * 6.283, c = Math.sin(a), s = Math.cos(a), r = shoreR(c, s) + 3 + R() * 17, x = c * r, z = s * r, q = 0.4 + R() ** 2 * 1.8; if (Math.abs(x) > 3.2 || z < 0) put(x, z, q, { detail: 3, up: 0.05 }); }
  // sea stacks either side of the pier's approach
  for (const [x, z, s, sy] of [[-34, 40, 3.2, 1.7], [-37, 36.5, 2.1, 1.2], [-31.5, 43, 1.5, 1.0], [35, 37, 2.7, 1.5], [38, 33, 1.7, 1.1], [44, -30, 3.0, 1.5]]) put(x, z, s, { y: -0.4, sy, detail: 9, rx: 0.08, rz: -0.1 });
  return out;
}

// ---- ice ----
export function buildFloes(ctx, snowMat, iceMat) {
  const group = new THREE.Group(); group.name = 'floes'; const R = rng(909), VAR = 5, geos = [];
  for (let v = 0; v < VAR; v++) {
    const n = 21, cr = [], corners = 6 + Math.floor(R() * 4), rad = []; for (let k = 0; k < corners; k++) cr.push([(k + (R() - 0.5) * 0.7) / corners * 6.283, 0.72 + R() * 0.3]);
    for (let k = 0; k < n; k++) { const a = k / n * 6.283; let r = 1.2; for (const [ca, o] of cr) { const c = Math.cos(a - ca); if (c > 0.05) r = Math.min(r, o / c); } rad.push(Math.min(1.12, r) * (0.97 + 0.06 * noise2(k * 0.9, v * 7))); }
    const surf = (rows, tint, us) => { const P = [], C = [], U = [], I = []; rows.forEach(([f, y, j]) => { for (let k = 0; k <= n; k++) { const a = k / n * 6.283, q = rad[k % n] * f; const x = Math.cos(a) * q, z = Math.sin(a) * q; P.push(x, y + (j ? (noise2(x * 3 + v * 9, z * 3) - 0.5) * j : 0), z); U.push(us ? k / n * 8 : x * 2, us ? y * 2 : z * 2); const c = tint(f, y); C.push(...c); } }); for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < n; k++) { const o = r * (n + 1) + k, e = o + n + 1; I.push(o, o + 1, e, o + 1, e + 1, e); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
    geos.push([surf([[0.001, 0.2, 0], [0.3, 0.2, 0.09], [0.6, 0.18, 0.09], [0.84, 0.15, 0.05], [0.95, 0.11, 0.02], [0.985, 0.055, 0]], () => [0.97, 0.98, 1], false), surf([[0.95, 0.07, 0], [1.0, 0.05, 0], [1.01, 0.0, 0], [0.97, -0.05, 0], [1.06, -0.12, 0], [0.9, -0.4, 0], [0.5, -0.5, 0]], (f, y) => { const t = clamp((y + 0.4) / 0.45); return [lerp(0.1, 0.74, t), lerp(0.36, 0.9, t), lerp(0.46, 0.97, t)]; }, true)]);
  }
  const list = Array.from({ length: VAR }, () => []);
  for (let k = 0, n = 0; k < 4000 && n < 130; k++) {
    const a = R() * 6.283, r = 47 + R() ** 1.6 * 110, x = Math.sin(a) * r, z = Math.cos(a) * r, s = 0.35 + R() ** 2.2 * 3.6;
    if (noise2(x / 24 + 3, z / 24) < 0.5 || heightAt(x, z) > -2.2) continue;
    if (Math.abs(x) < 15 && z > 0 && z < 128) continue;                       // casting water and the boat's way out
    if (Math.abs(x + 0.9 * (z - 60)) < 13 && z > 60) continue;                // the sun's path on the water
    if (list.some(l => l.some(o => Math.hypot(o.x - x, o.z - z) < (o.s + s) * 1.02))) continue;
    list[n++ % VAR].push({ x, z, s, h: 0.8 + R() * 1.1, rot: R() * 6.28, ph: R() * 6.28 });
  }
  // brash ice: broken plates jammed against the rocks
  const brash = []; for (let k = 0, n = 0; k < 6000 && n < 230; k++) {
    const a = R() * 6.283, c = Math.sin(a), q = Math.cos(a), r = shoreR(c, q) + 0.2 + R() ** 1.5 * 5, x = c * r, z = q * r, s = 0.22 + R() ** 2 * 1.15;
    if (noise2(c * 4.5 + 7, q * 4.5 + 7) < 0.5 || heightAt(x, z) > -0.12 - s * 0.25 || (Math.abs(x) < 4 && z > 0) || (Math.abs(x + 14) < 3.4 && z > 0)) continue;
    if (brash.some(o => Math.hypot(o.x - x, o.z - z) < (o.s + s) * 0.9)) continue;
    const f = { x, z, s, h: 0.45 + R() * 0.5, rot: R() * 6.28, ph: R() * 6.28 }; brash.push(f); list[n++ % VAR].push(f);
  }
  const im = geos.map((g, v) => g.map((q, k) => { const m = new THREE.InstancedMesh(q, k ? iceMat : snowMat, list[v].length); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; // a floe's shadow falls on water, which takes none
    m.userData.lodMirrorCell = 0.5; group.add(m); return m; }));
  const o = new THREE.Object3D(), h = (x, z) => ctx.water?.heightAt?.(x, z) || 0;
  let frame = 0;
  const update = t => { if (frame++ % 2) return; list.forEach((l, v) => { l.forEach((f, i) => { const e = f.s * 0.7, y0 = h(f.x, f.z), dx = h(f.x + e, f.z) - h(f.x - e, f.z), dz = h(f.x, f.z + e) - h(f.x, f.z - e); o.position.set(f.x + Math.sin(t * 0.05 + f.ph) * 0.4, y0 * 0.8 + 0.02, f.z + Math.cos(t * 0.043 + f.ph) * 0.4); o.rotation.set(dz / (2 * e) * 0.6 + Math.sin(t * 0.7 + f.ph) * 0.006, f.rot + Math.sin(t * 0.03 + f.ph) * 0.1, -dx / (2 * e) * 0.6); o.scale.set(f.s, f.h * (0.7 + f.s * 0.2), f.s); o.updateMatrix(); im[v][0].setMatrixAt(i, o.matrix); im[v][1].setMatrixAt(i, o.matrix); }); im[v][0].instanceMatrix.needsUpdate = im[v][1].instanceMatrix.needsUpdate = true; }); };
  update(0); return { group, update };
}
