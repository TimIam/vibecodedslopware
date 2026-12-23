// What the camera must not stand in, or have between itself and the hero: the rock as it is drawn. The plan of a cave (cave.js)
// says where one can walk; a look lets its walls lean and belly over that line and grows great roots along them, and a camera
// that only knows the plan ends up inside. So the drawn walls are marked once in a coarse grid: a column of 32 bits for
// every quarter of a metre, one bit for each quarter of a metre up to 8 m.
import * as THREE from 'three';

const C = 0.25, WALL = /^(cave-wall|cave:roots)$/;
/** (x, y, z) => is there wall here?, from the meshes under `roots`; asked for below the ground or over 8 m: no. */
export function solidOf(roots, { w, h, cell, ox = 0, oz = 0 }) {
  const nx = Math.ceil(w * cell / C) + 1, nz = Math.ceil(h * cell / C) + 1, bits = new Uint32Array(nx * nz), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), E = 0.07;
  // a point is a small cube, as wide as the points lie apart: no ray slips through where a wall cuts the corner of a cell
  const mark = (x, y, z) => {
    const k0 = Math.max(0, Math.floor((y - E) / C)), k1 = Math.floor((y + E) / C); if (k1 < 0 || k0 > 31) return; const m = 1 << k0 | (k1 < 32 ? 1 << k1 : 0);
    for (let i = Math.max(0, Math.floor((x - E - ox) / C)), ie = Math.min(nx - 1, Math.floor((x + E - ox) / C)); i <= ie; i++) for (let j = Math.max(0, Math.floor((z - E - oz) / C)), je = Math.min(nz - 1, Math.floor((z + E - oz) / C)); j <= je; j++) bits[j * nx + i] |= m;
  };
  for (const root of roots) if (root?.traverse) { root.updateWorldMatrix(true, true); root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !WALL.test(o.name)) return; const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const at = (v, k) => v.fromBufferAttribute(p, ix ? ix.getX(t + k) : t + k).applyMatrix4(o.matrixWorld); at(a, 0); at(b, 1); at(c, 2); if (Math.min(a.y, b.y, c.y) > 8 || Math.max(a.y, b.y, c.y) < 0) continue;
      b.sub(a); c.sub(a); const u = Math.max(1, Math.ceil(Math.max(b.length(), c.length(), b.distanceTo(c)) / 0.13));
      for (let i = 0; i <= u; i++) for (let j = 0; i + j <= u; j++) mark(a.x + (b.x * i + c.x * j) / u, a.y + (b.y * i + c.y * j) / u, a.z + (b.z * i + c.z * j) / u);
    }
  }); }
  return (x, y, z) => { const i = Math.floor((x - ox) / C), j = Math.floor((z - oz) / C), k = Math.floor(y / C); return i >= 0 && j >= 0 && i < nx && j < nz && k >= 0 && k < 32 && (bits[j * nx + i] >>> k & 1) === 1; };
}
/** How much of the way from the eyes out to the camera is open, 0..1. It ends a hand's breadth before a wall, and so near that the shoulders are seen
 *  as well as the eyes: a way that only just slips by under a ledge or round a root shows the hero's hat at best. */
export function wayOut(solid, x0, y0, z0, x1, y1, z1) {
  const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0) || 1, hit = (y, q, more) => { const t = q / len, X = (x1 - x0) * t, Y = y0 + (y1 - y0) * t - y, Z = (z1 - z0) * t; for (let d = 0.4; d < q + more; d += 0.12) if (solid(x0 + X * d / q, y + Y * d / q, z0 + Z * d / q)) return d; return 0; };
  const wall = hit(y0, len, 0.22); let q = wall ? wall - 0.22 : len; while (q > 1 && hit(y0 - 0.5, q, 0)) q -= 0.25;
  return Math.max(0, Math.min(1, q / len));
}
