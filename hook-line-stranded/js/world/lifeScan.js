// What is the highest surface under each of a set of points? Rays through big merged meshes cost hundreds of
// milliseconds each, so instead every triangle is visited once and tested only against the points in its map
// square, a few milliseconds at a time.
//   const scan = createScan(meshes, points)   points: [{ x, z, lo, hi }]; matrices must be up to date
//   scan.step(ms) -> true when finished; each point then has y (-Infinity: nothing) and up (|normal.y|)
// A surface counts from p.lo up to p.hi + 6, like a ray dropped from there.
import * as THREE from 'three';

const CELL = 3, DROP = 6, CHUNK = 1500;
const key = (i, j) => (i + 2048) * 4096 + j + 2048;

// the copies of a mesh that stand in the world: [matrix, first corner, corner count, local box]
function* copies(o, total) {
  const g = o.geometry, m = new THREE.Matrix4(), own = new THREE.Matrix4();
  if (!o.isBatchedMesh && !g.boundingBox) g.computeBoundingBox();
  if (o.isBatchedMesh) { // many shapes in one buffer (flora)
    const box = new THREE.Box3();
    for (let i = 0; i < o._instanceInfo.length; i++) {
      const it = o._instanceInfo[i]; if (!it.active || !it.visible) continue;
      const r = o.getGeometryRangeAt(it.geometryIndex); o.getMatrixAt(i, own); o.getBoundingBoxAt(it.geometryIndex, box);
      yield [m.multiplyMatrices(o.matrixWorld, own), r.start, r.count, box];
    }
  } else if (o.isInstancedMesh) {
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, own); yield [m.multiplyMatrices(o.matrixWorld, own), 0, total, g.boundingBox]; }
  } else yield [m.copy(o.matrixWorld), 0, total, g.boundingBox];
}

export function createScan(meshes, points) {
  const grid = new Map(); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of points) {
    p.y = -Infinity; p.up = 0;
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); y0 = Math.min(y0, p.lo); y1 = Math.max(y1, p.hi + DROP);
    const k = key(Math.floor(p.x / CELL), Math.floor(p.z / CELL)); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(p);
  }
  const box = new THREE.Box3();

  function* run() {
    let since = 0;
    for (const o of meshes) {
      const g = o.geometry, attr = g?.attributes.position; if (!attr || !points.length) continue;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      const raw = !attr.isInterleavedBufferAttribute && !attr.normalized && attr.itemSize === 3 ? attr.array : null;
      const index = g.index?.array || null;
      for (const [m, first, count, local] of copies(o, index ? index.length : attr.count)) {
        box.copy(local).applyMatrix4(m);
        const lo = box.min, hi = box.max;
        if (hi.x < x0 || lo.x > x1 || hi.z < z0 || lo.z > z1 || hi.y < y0 || lo.y > y1) continue;
        if (!points.some(p => p.x >= lo.x && p.x <= hi.x && p.z >= lo.z && p.z <= hi.z)) continue;
        const e = m.elements.slice(), face = mat?.side === THREE.DoubleSide ? 0 : (mat?.side === THREE.BackSide ? -1 : 1) * Math.sign(m.determinant() || 1);
        const v = new Float64Array(9);
        for (let t = Math.floor(first / 3), end = Math.floor((first + count) / 3); t < end; t++) {
          if (++since >= CHUNK) { since = 0; yield; }
          for (let k = 0; k < 3; k++) {
            const i = index ? index[t * 3 + k] : t * 3 + k;
            const x = raw ? raw[i * 3] : attr.getX(i), y = raw ? raw[i * 3 + 1] : attr.getY(i), z = raw ? raw[i * 3 + 2] : attr.getZ(i);
            v[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; v[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; v[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          }
          const ax = v[0], ay = v[1], az = v[2], bx = v[3], by = v[4], bz = v[5], cx = v[6], cy = v[7], cz = v[8];
          const mx = Math.min(ax, bx, cx), Mx = Math.max(ax, bx, cx), mz = Math.min(az, bz, cz), Mz = Math.max(az, bz, cz);
          if (Mx < x0 || mx > x1 || Mz < z0 || mz > z1) continue;
          const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (d > -1e-12 && d < 1e-12) continue; // seen edge on
          const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az); if (face && ny * face <= 0) continue; // faces away from above
          // only the squares that hold points: a seabed triangle can span hundreds of metres
          for (let i = Math.floor(Math.max(mx, x0) / CELL), i1 = Math.floor(Math.min(Mx, x1) / CELL); i <= i1; i++) for (let j = Math.floor(Math.max(mz, z0) / CELL), j1 = Math.floor(Math.min(Mz, z1) / CELL); j <= j1; j++) {
            const list = grid.get(key(i, j)); if (!list) continue;
            for (const p of list) {
              const l1 = ((bz - cz) * (p.x - cx) + (cx - bx) * (p.z - cz)) / d, l2 = ((cz - az) * (p.x - cx) + (ax - cx) * (p.z - cz)) / d, l3 = 1 - l1 - l2;
              if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
              const y = l1 * ay + l2 * by + l3 * cy; if (y <= p.y || y < p.lo || y > p.hi + DROP) continue;
              const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
              p.y = y; p.up = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
            }
          }
        }
      }
    }
  }
  const job = run(); let done = false;
  return {
    points,
    step(ms = 2) { const end = performance.now() + ms; while (!done && performance.now() < end) done = !!job.next().done; return done; },
  };
}
