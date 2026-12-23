// Geometry kit for Mangrove Hollow: a batcher that merges boards, tubes and turned shapes by material, with metre UVs
// and painted vertex colour (damp and algae at the waterline, moss on the tops, darker ends).
import * as THREE from 'three';
import { rng, noise2, clamp, lerp, smooth } from '../../core/util.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _n = V();

export function xf(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, order = 'YXZ') {
  return new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, order)), V(1, 1, 1));
}
// matrix whose local +Z runs from a to b, local +Y as near `up` as it can be
export function along(a, b, up = V(0, 1, 0), roll = 0) {
  const z = b.clone().sub(a).normalize(), x = up.clone().cross(z);
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
  const y = z.clone().cross(x), m = new THREE.Matrix4().makeBasis(x, y, z);
  if (roll) m.multiply(new THREE.Matrix4().makeRotationZ(roll));
  return m.setPosition(a.clone().add(b).multiplyScalar(0.5));
}

export class Batch {
  constructor(seed = 1) { this.parts = new Map(); this.r = rng(seed); this.pre = null; }
  part(mat) {
    let p = this.parts.get(mat);
    if (!p) this.parts.set(mat, p = { pos: [], nor: [], uv: [], col: [], idx: [] });
    return p;
  }
  // everything added inside fn is placed under matrix m
  at(m, fn) { const old = this.pre; this.pre = old ? old.clone().multiply(m) : m.clone(); fn(this); this.pre = old; return this; }
  full(m) { return this.pre ? this.pre.clone().multiply(m) : m; }

  // A bevelled, slightly worn board or beam. l runs along local Z. sag bows it, twist and jitter spoil its straightness.
  board(mat, m, w, h, l, o = {}) {
    m = this.full(m);
    const { c = Math.min(0.012, w * 0.2, h * 0.3), segs = 1, sag = 0, twist = 0, jit = 0.004, tint = 1, taper = 1, vary = 0.16, hue = 0.05 } = o;
    const p = this.part(mat), r = this.r, hw = w / 2, hh = h / 2, nm = new THREE.Matrix3().getNormalMatrix(m);
    const t0 = (Array.isArray(tint) ? 1 : tint) * (1 + (r() - 0.5) * 2 * vary), hu = (r() - 0.5) * 2 * hue, T = Array.isArray(tint) ? tint : [1, 1, 1];
    const base = [T[0] * t0 * (1 + hu), T[1] * t0, T[2] * t0 * (1 - hu)];
    const loop = [[-hw + c, hh], [hw - c, hh], [hw, hh - c], [hw, -hh + c], [hw - c, -hh], [-hw + c, -hh], [-hw, -hh + c], [-hw, hh - c]];
    const zs = [[-l / 2, 1], [-l / 2 + c, 0]];
    for (let i = 1; i < segs; i++) zs.push([-l / 2 + l * i / segs, 0]);
    zs.push([l / 2 - c, 0], [l / 2, 1]);
    const jx = zs.map(() => (r() - 0.5) * 2 * jit), jy = zs.map(() => (r() - 0.5) * 2 * jit), u0 = r() * 7, v0 = r() * 7;
    const pt = (i, k) => {
      const [z, inset] = zs[k], s = inset ? 1 - c / Math.max(hw, hh) : 1, q = z / l + 0.5, tp = lerp(1, taper, q), a = twist * (q - 0.5);
      const x = loop[i][0] * s * tp, y = loop[i][1] * s * tp;
      return _a.set(x * Math.cos(a) - y * Math.sin(a) + jx[k], x * Math.sin(a) + y * Math.cos(a) + jy[k] - sag * 4 * q * (1 - q), z).applyMatrix4(m);
    };
    let per = 0;
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, dx = loop[j][0] - loop[i][0], dy = loop[j][1] - loop[i][1], len = Math.hypot(dx, dy) || 1e-4;
      const s0 = p.pos.length / 3;
      for (let k = 0; k < zs.length; k++) {
        const end = zs[k][1] ? (k ? 0.7 : -0.7) : 0;
        _n.set(-dy / len, dx / len, end).applyMatrix3(nm).normalize();
        const shade = zs[k][1] ? 0.72 : 1;
        for (const [q, uu] of [[i, per], [j, per + len]]) {
          const v = pt(q, k); p.pos.push(v.x, v.y, v.z); p.nor.push(_n.x, _n.y, _n.z);
          p.uv.push(u0 + uu, v0 + zs[k][0]); p.col.push(base[0] * shade, base[1] * shade, base[2] * shade);
        }
        if (k) { const b = s0 + (k - 1) * 2; p.idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      }
      per += len;
    }
    for (const k of [0, zs.length - 1]) {
      const s0 = p.pos.length / 3; _n.set(0, 0, k ? 1 : -1).applyMatrix3(nm).normalize();
      for (let i = 0; i < 8; i++) { const v = pt(i, k); p.pos.push(v.x, v.y, v.z); p.nor.push(_n.x, _n.y, _n.z); p.uv.push(u0 + loop[i][0], v0 + loop[i][1]); p.col.push(base[0] * 0.55, base[1] * 0.52, base[2] * 0.5); }
      for (let i = 1; i < 7; i++) k ? p.idx.push(s0, s0 + i + 1, s0 + i) : p.idx.push(s0, s0 + i, s0 + i + 1);
    }
    return this;
  }

  // Tapered tube through points; lump makes it organic, ridge flutes it like old bark.
  tube(mat, pts, radii, o = {}) {
    const { sides = 8, tint = [1, 1, 1], lump = 0, ridge = 0, ridges = 5, cap = true, uv = 1, seed = this.r() * 99, flat = 1, capMat = null, foot = true } = o;
    const p = this.part(mat), n = pts.length, P = this.pre ? pts.map(q => q.clone().applyMatrix4(this.pre)) : pts;
    const R = typeof radii === 'number' ? P.map(() => radii) : radii;
    const nx = V(), bi = V(), tan = V(); let len = 0; const s0 = p.pos.length / 3;
    const rep = Math.max(1, Math.round(Math.PI * 2 * R[0] / uv)), v0 = this.r() * 5, tv = 0.88 + this.r() * 0.24;
    for (let i = 0; i < n; i++) {
      tan.copy(P[Math.min(n - 1, i + 1)]).sub(P[Math.max(0, i - 1)]).normalize();
      if (!i) { nx.set(0, 1, 0); if (Math.abs(tan.y) > 0.9) nx.set(1, 0, 0); } else len += P[i].distanceTo(P[i - 1]);
      nx.addScaledVector(tan, -nx.dot(tan)).normalize(); bi.copy(tan).cross(nx);
      for (let k = 0; k <= sides; k++) {
        const a = k / sides * Math.PI * 2, kk = k % sides, w = 1 + lump * (noise2(kk * 1.7 + seed, len * 2.2 + seed) - 0.5) * 2 + ridge * Math.sin(a * ridges + seed + len * 0.35);
        const ca = Math.cos(a), sa = Math.sin(a) * flat, rr = R[i] * w;
        p.pos.push(P[i].x + (nx.x * ca + bi.x * sa) * rr, P[i].y + (nx.y * ca + bi.y * sa) * rr, P[i].z + (nx.z * ca + bi.z * sa) * rr);
        p.nor.push(nx.x * ca + bi.x * sa, nx.y * ca + bi.y * sa, nx.z * ca + bi.z * sa);
        p.uv.push(k / sides * rep * uv, v0 + len); const s = tv * (0.82 + 0.36 * (w - 1 + 0.5)); p.col.push(tint[0] * s, tint[1] * s, tint[2] * s);
        if (i && k < sides) { const b = s0 + (i - 1) * (sides + 1) + k, d = b + sides + 1; p.idx.push(b, b + 1, d, b + 1, d + 1, d); }
      }
    }
    if (lump || ridge) {                                      // light the bumps too, not only the outline
      const at = (i, k) => (s0 + i * (sides + 1) + k) * 3, ox = [0, 0, 0], oy = [0, 0, 0];
      for (let i = 0; i < n; i++) for (let k = 0; k <= sides; k++) {
        const q = at(i, k), u0 = at(i, (k + sides - 1) % sides), u1 = at(i, (k + 1) % sides), w0 = at(Math.max(0, i - 1), k), w1 = at(Math.min(n - 1, i + 1), k);
        for (let c = 0; c < 3; c++) { ox[c] = p.pos[u1 + c] - p.pos[u0 + c]; oy[c] = p.pos[w1 + c] - p.pos[w0 + c]; }
        _a.set(ox[1] * oy[2] - ox[2] * oy[1], ox[2] * oy[0] - ox[0] * oy[2], ox[0] * oy[1] - ox[1] * oy[0]); if (_a.lengthSq() < 1e-14) continue;
        _a.normalize(); _b.set(p.nor[q], p.nor[q + 1], p.nor[q + 2]); if (_a.dot(_b) < 0) _a.negate(); _b.lerp(_a, 0.65).normalize(); p.nor[q] = _b.x; p.nor[q + 1] = _b.y; p.nor[q + 2] = _b.z;
      }
    }
    if (capMat) {                                              // a sawn top: its own disc with growth rings
      const e = this.part(capMat), q = e.pos.length / 3, i = n - 1; tan.copy(P[i]).sub(P[i - 1]).normalize();
      e.pos.push(P[i].x, P[i].y, P[i].z); e.nor.push(tan.x, tan.y, tan.z); e.uv.push(0.5, 0.5); e.col.push(tv, tv, tv);
      for (let k = 0; k <= sides; k++) { const b = (s0 + i * (sides + 1) + k) * 3, a = k / sides * 6.283; e.pos.push(p.pos[b], p.pos[b + 1], p.pos[b + 2]); e.nor.push(tan.x, tan.y, tan.z); e.uv.push(0.5 + Math.cos(a) * 0.46, 0.5 + Math.sin(a) * 0.46); e.col.push(tv * 0.8, tv * 0.78, tv * 0.75); if (k) e.idx.push(q, q + k, q + k + 1); }
    }
    if (cap) for (const i of [0, n - 1]) {
      if (i ? capMat : !foot) continue;
      const q = p.pos.length / 3; tan.copy(P[i]).sub(P[i ? i - 1 : 1]).normalize();
      p.pos.push(P[i].x + tan.x * R[i] * 0.25, P[i].y + tan.y * R[i] * 0.25, P[i].z + tan.z * R[i] * 0.25); p.nor.push(tan.x, tan.y, tan.z); p.uv.push(0.5, v0); p.col.push(tint[0] * 0.7, tint[1] * 0.7, tint[2] * 0.7);
      for (let k = 0; k < sides; k++) { const b = s0 + i * (sides + 1) + k; i ? p.idx.push(q, b, b + 1) : p.idx.push(q, b + 1, b); }
    }
    return this;
  }

  // Turned shape: profile [[r,y],...] from bottom to top.
  lathe(mat, m, prof, o = {}) {
    const g = new THREE.LatheGeometry(prof.map(q => new THREE.Vector2(Math.max(0.0001, q[0]), q[1])), o.sides || 14);
    return this.geo(mat, m, g, o);
  }
  // Any three geometry. Its UVs are kept unless uvs is given (scale).
  geo(mat, m, g, o = {}) {
    m = this.full(m);
    const p = this.part(mat), s0 = p.pos.length / 3, nm = new THREE.Matrix3().getNormalMatrix(m), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
    const T = o.tint || [1, 1, 1], us = o.uvs || 1, flip = m.determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      _a.fromBufferAttribute(P, i).applyMatrix4(m); _b.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      p.pos.push(_a.x, _a.y, _a.z); p.nor.push(_b.x, _b.y, _b.z); p.uv.push(U ? U.getX(i) * us : 0, U ? U.getY(i) * us : 0);
      p.col.push(T[0] * (C ? C.getX(i) : 1), T[1] * (C ? C.getY(i) : 1), T[2] * (C ? C.getZ(i) : 1));
    }
    const I = g.index, cnt = I ? I.count : P.count;
    for (let i = 0; i < cnt; i += 3) { const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2; flip ? p.idx.push(s0 + a, s0 + c, s0 + b) : p.idx.push(s0 + a, s0 + b, s0 + c); }
    g.dispose();
    return this;
  }
  // A lumpy cushion of moss (or a mound of anything)
  cushion(mat, m, rx, ry, rz, o = {}) {
    const g = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), P = g.attributes.position, s = this.r() * 50, C = [];
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.72 + 0.6 * noise2(x * 2.1 + s, z * 2.1 + y + s);
      P.setXYZ(i, x * rx * k, y * ry * (0.45 + 1.1 * noise2(x * 3.4 + s, z * 3.4 - s)), z * rz * k);
      const e = clamp(0.38 + y * 0.8 + (noise2(x * 4 + s, z * 4) - 0.5) * 0.5, 0.3, 1.15); C[i * 3] = e * 1.02; C[i * 3 + 1] = e; C[i * 3 + 2] = e * 0.9;   // dead and dark at the rim, bright on top
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.computeVertexNormals();
    const U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) + s, P.getZ(i) + s);
    return this.geo(mat, m, g, o);
  }

  // Build one mesh per material. look: { matName: { material, age:0..1 (waterline + moss paint), cast, receive } }
  finish(look) {
    const group = new THREE.Group();
    for (const [name, p] of this.parts) {
      const L = look(name), age = L.age ?? 0, n = p.pos.length / 3;
      if (age) for (let i = 0; i < n; i++) {
        const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2], up = p.nor[i * 3 + 1], nz = noise2(x * 1.3 + 40, z * 1.3 + y * 0.9 + 40), n2 = noise2(x * 5.1, z * 5.1 + y * 4);
        const line = 0.42 + nz * 0.3, wet = (1 - smooth(line - 0.12, line + 0.16, y)) * age;            // dark and slimy below the tide line
        const alg = clamp(1 - Math.abs(y - line) / 0.35) * 0.55 * age * (0.4 + n2);                        // green band just above
        const moss = smooth(0.35, 0.85, up) * smooth(0.5, 0.72, nz * 0.75 + n2 * 0.25) * 0.7 * age;       // moss where rain sits
        let r = 1, g = 1, b = 1;
        r = lerp(r, 0.36, wet); g = lerp(g, 0.38, wet); b = lerp(b, 0.3, wet);
        const k = clamp(alg + moss); r *= lerp(1, 0.52, k); g *= lerp(1, 0.78, k); b *= lerp(1, 0.32, k);
        const grime = 0.86 + 0.26 * n2; p.col[i * 3] *= r * grime; p.col[i * 3 + 1] *= g * grime; p.col[i * 3 + 2] *= b * grime;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3)); g.setIndex(p.idx);
      const mesh = new THREE.Mesh(g, L.material); mesh.name = name; mesh.castShadow = L.cast !== false; mesh.receiveShadow = L.receive !== false;
      group.add(mesh);
    }
    return group;
  }
}

export function curve(points, n = 12) { return new THREE.CatmullRomCurve3(points, false, 'centripetal').getPoints(n); }

export function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
export function instanced(geo, mat, list, o = {}) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); m.count = list.length;
  list.forEach((q, i) => { m.setMatrixAt(i, q.m || q); if (q.c) m.setColorAt(i, q.c); });
  m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false; m.computeBoundingSphere(); return m;
}
