// Moving and repeated bits for the junk: .bin loader, barnacles, coins, dangling strands (weed, laces, rope), drips.
import * as THREE from 'three';
import { rng, clamp } from '../core/util.js';
import { junkMat, dropMat } from './junk-mat.js';

const files = new Map(), geo = new Map();
const V = (x, y, z) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
const share = g => { g.userData.shared = true; return g; };
export const sharedGeo = (k, fn) => { if (!geo.has(k)) geo.set(k, share(fn())); return geo.get(k); };

export function loadBin(name) {
  if (!files.has(name)) files.set(name, (async () => {
    const r = await fetch(new URL(`../../assets/junk/${name}.bin`, import.meta.url)); if (!r.ok) throw new Error(`junk ${name}: ${r.status}`);
    let b = await r.arrayBuffer(); if (new Uint8Array(b, 0, 2).join() === '31,139') b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n;
    for (const p of head.parts) {
      const g = p.geometry = share(new THREE.BufferGeometry()), pos = new Float32Array(p.n * 3), q = new Int16Array(b, o + p.pos, p.n * 4);
      for (let i = 0; i < p.n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = q[i * 4 + k] / 32767 * p.q;
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const nq = new Int8Array(b, o + p.nor, p.n * 4), nn = new Int8Array(p.n * 3); for (let i = 0; i < p.n; i++) for (let k = 0; k < 3; k++) nn[i * 3 + k] = nq[i * 4 + k];
      g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nn, x => x / 127), 3)); g.setAttribute('jc', new THREE.BufferAttribute(new Uint8Array(b, o + p.col, p.n * 4), 4, true));
      if (p.uv !== undefined) { const u = new Uint16Array(b, o + p.uv, p.n * 2), f = new Float32Array(p.n * 2); for (let i = 0; i < p.n * 2; i++) f[i] = u[i] / 65535 * p.us[i % 2]; g.setAttribute('juv', new THREE.BufferAttribute(f, 2)); }
      g.setIndex(new THREE.BufferAttribute(new (p.big ? Uint32Array : Uint16Array)(b, o + p.idx, p.ni), 1)); g.computeBoundingSphere();
    }
    return head;
  })());
  return files.get(name);
}
const flat = (g, col = [1, .5, 0, 0]) => { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set(col, i * 4); g.setAttribute('jc', new THREE.BufferAttribute(a, 4)); return g; };
export const withJc = flat;

function barnacleGeo(seed) { // six fused plates round a mouth with closed inner valves, radius 1
  const R = rng(seed * 77 + 5), n = 24, rows = [[1.12, -.12], [1.02, .1], [.86, .36], [.70, .62], [.57, .84], [.50, .9], [.44, .84], [.40, .60], [.34, .5]], pos = [], jc = [], idx = [], ph = R() * 6, tall = .8 + R() * .5, tip = [...Array(6)].map(() => R() * .16);
  rows.forEach(([r, y], j) => { for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, pl = a / (Math.PI * 2) * 6, f = pl % 1, seam = Math.exp(-(((f - .5) * 2) ** 2 < .7 ? 9 : 0) - 40 * Math.min(f, 1 - f) ** 2), top = clamp((j - 2) / 3), wob = 1 + .09 * Math.sin(a * 2 + ph) + .05 * Math.sin(a * 3 + ph * 2);
    const rr = r * wob * (1 - .10 * seam * (j < 6 ? 1 : 0)) + .035 * Math.sin(i * 2.1 + ph) * (j < 4 ? 1 : 0), yy = y * tall + top * (tip[Math.floor(pl) % 6] * Math.sin(f * Math.PI) * 1.4 - seam * .10) * (j < 7 ? 1 : 0);
    pos.push(Math.cos(a) * rr, yy, Math.sin(a) * rr * .93); jc.push(1, .5, j >= 6 ? 1 : j === 5 ? .3 : 0, 0); } });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
  for (const s of [1, -1]) { // valves: a ridged beak split down the middle
    const o = pos.length / 3; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; pos.push(Math.cos(a) * .38, .47 * tall, s * (.02 + Math.sin(a) * .36), Math.cos(a) * .24, .70 * tall, s * (.03 + Math.sin(a) * .10)); jc.push(1, .5, 0, 1, 1, .5, 0, 1); }
    for (let i = 0; i < 8; i++) { const a = o + i * 2; s > 0 ? idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) : idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('jc', new THREE.Float32BufferAttribute(jc, 4)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
function instanced(geom, mat, rows, fn) { const m = new THREE.InstancedMesh(geom, mat, rows.length); rows.forEach((r, i) => m.setMatrixAt(i, fn(r, i))); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); return m; }
export function barnacles(rows, k = 1) {
  const g = new THREE.Group(), R = rng(rows.length * 13 + 1), sets = [[], [], []]; for (const r of rows) sets[Math.floor(R() * 3)].push(r);
  sets.forEach((s, v) => s.length && g.add(instanced(sharedGeo('barn' + v, () => barnacleGeo(v + 1)), junkMat('barnacle'), s, r => { const n = V(r[3] + (R() - .5) * .3, r[4] + (R() - .5) * .3, r[5] + (R() - .5) * .3).normalize(); return M.compose(V(r[0], r[1], r[2]), Q.setFromUnitVectors(Y, n).multiply(Q2.setFromAxisAngle(Y, R() * 6.3)), V(1, .8 + R() * .5, 1).multiplyScalar(r[6] * k)); })));
  return g;
}
export function coins(rows) {
  // hundreds of them in the chest, each a couple of dozen pixels across: 224 triangles is as many as show
  const g = sharedGeo('coin', () => flat(new THREE.LatheGeometry([[0, -.078], [.82, -.078], [.90, -.105], [1, -.068], [1, .068], [.90, .105], [.82, .078], [0, .078]].map(p => new THREE.Vector2(...p)), 16)));
  return instanced(g, junkMat('coin'), rows, r => M.compose(V(r[0], r[1], r[2]), Q.setFromUnitVectors(Y, V(r[3], r[4], r[5]).normalize()).multiply(Q2.setFromAxisAngle(Y, r[7] * 40)), V(r[6], r[6], r[6])));
}
export const gems = rows => { const g = sharedGeo('gem', () => { const l = new THREE.LatheGeometry([[0, -.8], [.5, -.45], [1, 0], [1, .08], [.62, .42], [0, .44]].map(p => new THREE.Vector2(...p)), 8).toNonIndexed(); l.computeVertexNormals(); return flat(l); }); return instanced(g, junkMat('gem'), rows, r => M.compose(V(r[0], r[1], r[2]), Q.setFromUnitVectors(Y, V(r[3], r[4], r[5]).normalize()), V(r[6], r[6], r[6]))); };
export const pearls = rows => instanced(sharedGeo('pearl', () => flat(new THREE.SphereGeometry(1, 16, 11))), junkMat('pearl'), rows, r => M.compose(V(r[0], r[1], r[2]), Q.identity(), V(r[3], r[3], r[3])));
export const beads = rows => { const m = instanced(sharedGeo('bead', () => new THREE.SphereGeometry(1, 14, 7, 0, 6.2832, 0, 1.45)), dropMat(), rows, r => M.compose(V(r[0], r[1], r[2]), Q.setFromUnitVectors(Y, V(r[3], r[4], r[5])), V(r[6], r[6] * .62, r[6]))); m.renderOrder = 6; m.castShadow = false; return m; };
export const stitches = rows => instanced(sharedGeo('stitch', () => flat(new THREE.CapsuleGeometry(.00042, .0024, 3, 7).rotateX(Math.PI / 2))), junkMat('stitch'), rows, r => { const z = V(r[3], r[4], r[5]).normalize(), y = V(r[6], r[7], r[8]).normalize(), x = y.clone().cross(z).normalize(); y.crossVectors(z, x); return M.makeBasis(x, y, z).setPosition(r[0], r[1], r[2]); });
export function starfish(r) { // [pos, normal, size, spin]
  const g = sharedGeo('star', () => { const n = 100, m = 16, p = [], idx = []; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.abs(((a * 5 / (Math.PI * 2)) % 1) - .5) * 2, R = .27 + .73 * Math.pow(c, 2.1), q = j / m, rr = R * q, curl = .16 * Math.sin(a * 2 + 1) * rr * rr * rr; p.push(Math.cos(a + curl) * rr, .19 * Math.sqrt(Math.max(0, 1 - q * q)) * (1 - .45 * rr) - .02 + .05 * Math.sin(a * 3) * rr * rr, Math.sin(a + curl) * rr); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return flat(g); });
  const o = new THREE.Mesh(g, junkMat('star')); o.position.set(r[0], r[1], r[2]); o.quaternion.setFromUnitVectors(Y, V(r[3], r[4], r[5])).multiply(Q2.setFromAxisAngle(Y, r[7])); o.scale.setScalar(r[6]); o.castShadow = true; return o;
}

const G = V(0, 0, 0), W = V(0, 0, 0), IQ = new THREE.Quaternion(), LAST = new THREE.Quaternion(), T = V(0, 0, 0), N = V(0, 0, 0), B = V(0, 0, 0), P = V(0, 0, 0), T0 = V(0, 0, 0);
// Position-based strands hanging from anchors: they always fall along the real down, whichever way the item is turned.
// row = [x, y, z, length, width, type]  type 0 kelp ribbon, 1 sea-lettuce ribbon, 2 boot lace, 3 yarn, 4 rope
const KIND = [{ mat: 'weed0', ribbon: true }, { mat: 'weed1', ribbon: true }, { mat: 'lace', stiff: .25 }, { mat: 'lace', stiff: .05 }, { mat: 'rope', stiff: .5 }];
export function strands(rows, col, seed = 1) {
  const group = new THREE.Group(), R = rng(seed * 31 + 7), list = [], n = 14, sub = 3, time = { t: R() * 9 };
  const byKind = new Map(); for (const r of rows) { if (!byKind.has(r[5])) byKind.set(r[5], []); byKind.get(r[5]).push(r); }
  for (const [k, rs] of byKind) {
    const K = KIND[k], cross = K.ribbon ? 6 : 8, rings = (n - 1) * sub + 1, vc = rs.length * rings * cross, pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), uv = new Float32Array(vc * 2), jc = new Float32Array(vc * 4), idx = [];
    rs.forEach((r, si) => {
      const L = r[3], w = r[4], rnd = R(), base = si * rings * cross, p = new Float32Array(n * 3), q = new Float32Array(n * 3), a0 = R() * 6.3;
      for (let i = 0; i < n; i++) { p[i * 3] = q[i * 3] = r[0] + Math.sin(a0) * .004 * i / n; p[i * 3 + 1] = q[i * 3 + 1] = r[1] - L * i / (n - 1); p[i * 3 + 2] = q[i * 3 + 2] = r[2] + Math.cos(a0) * .004 * i / n; }
      for (let j = 0; j < rings; j++) for (let c = 0; c < cross; c++) { const v = base + j * cross + c, d = j / (rings - 1); uv[v * 2] = K.ribbon ? c / (cross - 1) : c / cross; uv[v * 2 + 1] = K.ribbon ? d : d * L; jc.set([.4 + .6 * clamp(d * 6), .5, 0, rnd], v * 4); if (j < rings - 1) { const x = K.ribbon ? (c < cross - 1 ? v + 1 : -1) : base + j * cross + (c + 1) % cross; if (x >= 0) K.ribbon ? idx.push(v, x, v + cross, x, x + cross, v + cross) : idx.push(v, v + cross, x, x, v + cross, x + cross); } }
      list.push({ K, p, q, L, w, rnd, a0, base, rings, cross, pos, nor, seg: L / (n - 1), root: [r[0], r[1], r[2]], n0: V(Math.cos(a0), 0, Math.sin(a0)), f: 5 + R() * 6 });
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('juv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('jc', new THREE.BufferAttribute(jc, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, junkMat(K.mat)); m.frustumCulled = false; m.castShadow = true; group.add(m);
  }
  let first = true;
  const step = dt => {
    time.t += dt;
    for (const s of list) {
      const { p, q, seg } = s, sway = .5 + s.rnd;
      for (let i = 1; i < n; i++) { const k = i * 3, cu = s.K.ribbon ? 2.6 : s.K.mat === 'lace' ? 3.4 : .9, wx = Math.sin(time.t * 1.7 + s.a0 + i * .35) * .35 * sway + Math.sin(i * .62 + s.a0 * 3) * cu, wz = Math.cos(time.t * 1.3 + s.a0 * 2 + i * .3) * .35 * sway + Math.cos(i * .5 + s.a0 * 5) * cu;
        for (let c = 0; c < 3; c++) { const v = (p[k + c] - q[k + c]) * .93; q[k + c] = p[k + c]; p[k + c] += v + (G.getComponent(c) * 9 + (c === 0 ? wx : c === 2 ? wz : 0)) * dt * dt; } }
      for (let it = 0; it < 6; it++) {
        p[0] = s.root[0]; p[1] = s.root[1]; p[2] = s.root[2];
        for (let i = 1; i < n; i++) { const a = (i - 1) * 3, b = i * 3; let x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2]; const d = Math.hypot(x, y, z) || 1e-6, e = (d - seg) / d, wa = i === 1 ? 0 : .5; x *= e; y *= e; z *= e; p[a] += x * wa; p[a + 1] += y * wa; p[a + 2] += z * wa; p[b] -= x * (1 - wa); p[b + 1] -= y * (1 - wa); p[b + 2] -= z * (1 - wa); }
        if (s.K.stiff) for (let i = 2; i < n; i++) { const a = (i - 2) * 3, m = (i - 1) * 3, b = i * 3; for (let c = 0; c < 3; c++) { const h = ((p[a + c] + p[b + c]) / 2 - p[m + c]) * s.K.stiff * .5; if (i > 2) p[m + c] += h; p[b + c] -= h * .5; } }
        if (it % 2) for (let i = 1; i < n; i++) { const k = i * 3; for (const c of col) { const x = p[k] - c[0], y = p[k + 1] - c[1], z = p[k + 2] - c[2], r = c[3] + s.w * .3, d2 = x * x + y * y + z * z; if (d2 < r * r) { const d = Math.sqrt(d2) || 1e-5, f = Math.min(r / d - 1, .25) * (i < 3 ? .3 : 1); p[k] += x * f; p[k + 1] += y * f; p[k + 2] += z * f; } } }
      }
    }
  };
  const at = (s, t, out) => { const x = clamp(t, 0, n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i, a = Math.max(0, i - 1) * 3, b = i * 3, c = (i + 1) * 3, d = Math.min(n - 1, i + 2) * 3, p = s.p, e = k => .5 * (2 * p[b + k] + (p[c + k] - p[a + k]) * f + (2 * p[a + k] - 5 * p[b + k] + 4 * p[c + k] - p[d + k]) * f * f + (3 * p[b + k] - p[a + k] - 3 * p[c + k] + p[d + k]) * f * f * f); return out.set(e(0), e(1), e(2)); };
  const skin = () => {
    for (const s of list) {
      const { pos, nor, cross, rings, K } = s; N.copy(s.n0);
      for (let j = 0; j < rings; j++) {
        at(s, j / sub, P); at(s, j / sub + .15, T); at(s, j / sub - .15, T0); T.sub(T0).normalize(); N.addScaledVector(T, -N.dot(T)).normalize(); if (j === 0) s.n0.copy(N); B.crossVectors(T, N);
        const d = j / (rings - 1), o = s.base + j * cross;
        if (K.ribbon) {
          const tw = d * (2.2 * (s.rnd - .5) * 2), ct = Math.cos(tw), st = Math.sin(tw), wid = s.w * (.28 + .72 * Math.min(1, d * 5)) * (1 - .85 * Math.max(0, (d - .6) / .4) ** 1.8) * (1 + .10 * Math.sin(d * 9 + s.a0) + .07 * Math.sin(d * 23 + s.a0 * 3));
          for (let c = 0; c < cross; c++) { const u = c / (cross - 1) * 2 - 1, ruf = Math.abs(u) ** 1.5 * s.w * (.16 * Math.sin(d * 27 + s.a0 + (u > 0 ? 1.9 : 0)) + .14 * Math.sin(d * 43 * (1 + s.rnd * .3) + s.a0 * 2 + (u > 0 ? 4.2 : 0))), fold = (1 - u * u) * s.w * -.16, bx = u * wid * .5, by = ruf + fold, x = bx * ct - by * st, y = bx * st + by * ct, k = (o + c) * 3; pos[k] = P.x + B.x * x + N.x * y; pos[k + 1] = P.y + B.y * x + N.y * y; pos[k + 2] = P.z + B.z * x + N.z * y; }
        } else {
          const rad = s.w * (j === rings - 1 ? .35 : 1) * (K.mat === 'lace' && d > .93 ? .8 : 1) * (K.mat === 'rope' && d > .9 ? 1 + (d - .9) * 5 : 1);
          for (let c = 0; c < cross; c++) { const a = c / cross * 6.28318, ca = Math.cos(a), sa = Math.sin(a), k = (o + c) * 3, nx = B.x * ca + N.x * sa, ny = B.y * ca + N.y * sa, nz = B.z * ca + N.z * sa; pos[k] = P.x + nx * rad; pos[k + 1] = P.y + ny * rad; pos[k + 2] = P.z + nz * rad; nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz; }
        }
      }
      if (K.ribbon) for (let j = 0; j < rings; j++) for (let c = 0; c < cross; c++) { const i = s.base + j * cross, l = (i + Math.max(0, c - 1)) * 3, r = (i + Math.min(cross - 1, c + 1)) * 3, u = (s.base + Math.max(0, j - 1) * cross + c) * 3, v = (s.base + Math.min(rings - 1, j + 1) * cross + c) * 3, ax = pos[r] - pos[l], ay = pos[r + 1] - pos[l + 1], az = pos[r + 2] - pos[l + 2], bx = pos[v] - pos[u], by = pos[v + 1] - pos[u + 1], bz = pos[v + 2] - pos[u + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const L = Math.hypot(x, y, z) || 1, k = (i + c) * 3; nor[k] = x / L; nor[k + 1] = y / L; nor[k + 2] = z / L; }
    }
    for (const m of group.children) if (m.geometry.attributes.juv) { m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true; }
  };
  let acc = 0;
  return { object: group, list, update(dt) {
    group.getWorldQuaternion(IQ); IQ.invert(); G.set(0, -1, 0).applyQuaternion(IQ);
    if (first) { first = false; for (let i = 0; i < 90; i++) step(1 / 60); }
    acc = Math.min(acc + dt, .05); while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; } skin();
  }, dispose() { for (const m of group.children) m.geometry.dispose(); }, tip: (s, out) => out.fromArray(s.p, (n - 1) * 3) };
}

// Water gathering at low points, stretching, letting go. points: () => Vector3-like in local space.
export function drips(points, { size = .003, rate = 1, fall = .5 } = {}) {
  const g = sharedGeo('drop', () => { const s = new THREE.SphereGeometry(1, 14, 10), p = s.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0) { const k = 1 - .55 * y * y; p.setXYZ(i, p.getX(i) * k, y * 1.7, p.getZ(i) * k); } } s.computeVertexNormals(); return s; });
  const m = new THREE.InstancedMesh(g, dropMat(), points.length * 2), st = points.map((f, i) => ({ f, t: -(i * .37 % 1.1), per: .7 + (i * .613 % 1) * 1.5, y: 0, v: 0, on: false, o: V(0, 0, 0) })), D = V(0, 0, 0), S = V(0, 0, 0); m.frustumCulled = false; m.renderOrder = 7; let life = 0;
  return { object: m, update(dt) {
    life += dt; m.getWorldQuaternion(IQ); IQ.invert(); D.set(0, -1, 0).applyQuaternion(IQ); Q.setFromUnitVectors(Y, W.copy(D).negate()); const slow = 1 + Math.min(life * .10, 2.2); // drains as you look at it
    st.forEach((s, i) => {
      s.t += dt * rate / slow; const k = clamp(s.t / s.per), sz = size * (.8 + (i * .37 % 1) * .5); s.f(P);
      M.compose(W.copy(P).addScaledVector(D, sz * k * .9), Q, S.setScalar(Math.max(k * sz, 1e-6)).multiply(T.set(1, 1 + k * .35, 1))); m.setMatrixAt(i * 2, M);
      if (s.t >= s.per) { s.t = 0; s.on = true; s.y = 0; s.v = 0; s.o.copy(P); } if (s.on) { s.v += 9.8 * dt; s.y += s.v * dt; if (s.y > fall) s.on = false; }
      M.compose(W.copy(s.o).addScaledVector(D, s.y + sz), Q, S.setScalar(s.on ? sz * .8 : 1e-6)); m.setMatrixAt(i * 2 + 1, M);
    }); m.instanceMatrix.needsUpdate = true;
  }, dispose() { m.dispose(); } };
}
