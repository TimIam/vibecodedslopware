// Small helpers for the sea scenes: merge geometry by material, instance a whole tree, soft textures.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
export const mat4 = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => {
  if (typeof s === 'number') S.set(s, s, s); else S.set(s[0], s[1], s[2]);
  return new THREE.Matrix4().compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S);
};

// Collect many small geometries, end with one mesh per material.
export function kit() {
  const sets = new Map(), stack = [new THREE.Matrix4()];
  const api = {
    at(m, fn) { stack.push(stack[stack.length - 1].clone().multiply(m)); fn(api); stack.pop(); return api; },
    add(material, geo, m) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.morphAttributes = {}; g.clearGroups();
      const top = stack[stack.length - 1]; g.applyMatrix4(m ? M.multiplyMatrices(top, m) : top);
      if (!sets.has(material)) sets.set(material, []);
      sets.get(material).push(g); return api;
    },
    // box with worn edges, UVs in metres
    box(material, w, h, d, m, r = Math.min(w, h, d) * 0.12) {
      const g = r > 0.001 ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d);
      metres(g); return api.add(material, g, m);
    },
    cyl(material, r0, r1, h, m, seg = 12) {
      const g = new THREE.CylinderGeometry(r0, r1, h, seg, 1), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (r0 + r1) * Math.PI, uv.getY(i) * h);
      return api.add(material, g, m);
    },
    done({ cast = true, receive = true } = {}) {
      const out = new THREE.Group();
      for (const [material, list] of sets) {
        const mesh = new THREE.Mesh(mergeGeometries(list), material); mesh.castShadow = cast; mesh.receiveShadow = receive; out.add(mesh);
        list.forEach(g => g.dispose());
      }
      return out;
    },
  };
  return api;
}
function metres(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i), p.getZ(i)); else if (ax >= az) uv.setXY(i, p.getZ(i), p.getY(i)); else uv.setXY(i, p.getX(i), p.getY(i));
  }
}

// One InstancedMesh per part of `proto`, so forty palms cost as many draw calls as one.
export function instanceTree(proto, matrices, { cast = true, low = true } = {}) {
  const out = new THREE.Group(); out.userData.noBatch = true;
  proto.updateMatrixWorld(true);
  const inv = proto.matrixWorld.clone().invert(), base = proto.matrix.clone();
  proto.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const local = base.clone().multiply(inv).multiply(o.matrixWorld);
    let geo = o.geometry; if (low && o.userData.flora?.lo) { try { geo = o.userData.flora.lo() || geo; geo.userData.shared = true; } catch { /* keep the detailed one */ } }
    const im = new THREE.InstancedMesh(geo, o.material, matrices.length);
    matrices.forEach((m, i) => im.setMatrixAt(i, M.multiplyMatrices(m, local)));
    im.castShadow = cast; im.receiveShadow = true; im.customDepthMaterial = o.customDepthMaterial; im.computeBoundingSphere(); out.add(im);
  });
  return out;
}

let soft, puff;
export function softTexture() {
  if (soft) return soft;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  soft = new THREE.CanvasTexture(c); soft.colorSpace = THREE.SRGBColorSpace; soft.userData.shared = true; return soft;
}
export function puffTexture() {
  if (puff) return puff;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 74, R = 18 + r() * 34, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    const q = g.createRadialGradient(x, y, 0, x, y, R), v = 150 + r() * 105 | 0; q.addColorStop(0, `rgba(${v},${v},${v},.22)`); q.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = q; g.fillRect(0, 0, 256, 256);
  }
  puff = new THREE.CanvasTexture(c); puff.colorSpace = THREE.SRGBColorSpace; puff.userData.shared = true; return puff;
}
