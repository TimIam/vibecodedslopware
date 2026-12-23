// What the camera must not stand in, or have between itself and the hero: the rock as it is drawn. The plan of a cave (cave.js)
// says where one can walk; a look lets its walls lean and belly over that line and grows great roots along them, and a camera
// that only knows the plan ends up inside. So the drawn walls are marked once in a coarse grid: a column of 32 bits for
// every quarter of a metre, one bit for each quarter of a metre up to 8 m.
import * as THREE from 'three';

const C = 0.25, WALL = /^(cave-wall|cave:roots)$/;
/** (x, y, z) => is there wall here?, from the meshes under `roots`; asked for below the ground or over 8 m: no. */
export function solidOf(roots, { w, h, cell, ox = 0, oz = 0 }) {
  const nx = Math.ceil(w * cell / C) + 1, nz = Math.ceil(h * cell / C) + 1, bits = new Uint32Array(nx * nz), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const mark = (x, y, z) => { const i = Math.floor((x - ox) / C), j = Math.floor((z - oz) / C), k = Math.floor(y / C); if (i >= 0 && j >= 0 && i < nx && j < nz && k >= 0 && k < 32) bits[j * nx + i] |= 1 << k; };
  for (const root of roots) if (root?.traverse) { root.updateWorldMatrix(true, true); root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !WALL.test(o.name)) return; const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const at = (v, k) => v.fromBufferAttribute(p, ix ? ix.getX(t + k) : t + k).applyMatrix4(o.matrixWorld); at(a, 0); at(b, 1); at(c, 2);
      b.sub(a); c.sub(a); const u = Math.max(1, Math.ceil(Math.max(b.length(), c.length(), b.distanceTo(c)) / 0.18));      // points closer together than a cell is wide
      for (let i = 0; i <= u; i++) for (let j = 0; i + j <= u; j++) mark(a.x + (b.x * i + c.x * j) / u, a.y + (b.y * i + c.y * j) / u, a.z + (b.z * i + c.z * j) / u);
    }
  }); }
  return (x, y, z) => { const i = Math.floor((x - ox) / C), j = Math.floor((z - oz) / C), k = Math.floor(y / C); return i >= 0 && j >= 0 && i < nx && j < nz && k >= 0 && k < 32 && (bits[j * nx + i] >>> k & 1) === 1; };
}
