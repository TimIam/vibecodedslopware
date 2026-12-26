// PLACEHOLDER ART: replace this file, keep the exported function and what it returns.
// The Understock: floors, tall walls, columns and wing dressing. World metres, y = 0 at the ground.
import { WINGS } from '../data.js';

const LOOKS = {   // floor, floor accent, wall
  dock: [0x3a3833, 0x8a7322, 0x45413c], sun: [0x8d7c52, 0xd9c27a, 0x9a8a68], fungal: [0x1d2b2a, 0x2f5a44, 0x2a3534],
  astral: [0x0d0f24, 0x232a5c, 0x1a1c36], bone: [0x3b342b, 0x5c5242, 0x4d463a], office: [0x1c1012, 0x4a1518, 0x2b1a1d],
};
const lookOf = o => (LOOKS[WINGS[o.wing]?.look] ? WINGS[o.wing].look : 'dock');

export function buildDepths(THREE, { walls = [], rooms = [], halls = [], lintels = [] } = {}) {
  const object = new THREE.Group(), made = [], keep = o => (made.push(o), o);
  object.userData.walls = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();

  // ---- room outlines in world x/z ----
  const outline = r => {
    if (r.shape === 'round') return Array.from({ length: 32 }, (_, i) => [r.x + Math.cos(i / 32 * Math.PI * 2) * r.r, r.z + Math.sin(i / 32 * Math.PI * 2) * r.r]);
    if (r.shape === 'poly' && r.pts) return r.pts.map(p => [p[0], p[1]]);
    const c = Math.cos(r.rot || 0), s = Math.sin(r.rot || 0);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => [r.x + c * i * r.hw + s * k * r.hd, r.z - s * i * r.hw + c * k * r.hd]);
  };
  const lines = rooms.map(outline);

  // ---- floors: one mesh per look, triangles split until small, coloured by a pattern ----
  const floors = {};
  const tri = (look, a, b, c, y, depth) => {
    const d = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2, l = [d(a, b), d(b, c), d(c, a)], m = Math.max(...l);
    if (m > 18 * 18 && depth < 18) {
      const [p, q, o] = m === l[0] ? [a, b, c] : m === l[1] ? [b, c, a] : [c, a, b], h = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      tri(look, p, h, o, y, depth + 1); tri(look, h, q, o, y, depth + 1); return;
    }
    const f = floors[look] ||= { pos: [], col: [] };
    const cx = (a[0] + b[0] + c[0]) / 3, cz = (a[1] + b[1] + c[1]) / 3;
    const n = Math.abs(Math.sin(Math.floor(cx / 9) * 12.9 + Math.floor(cz / 9) * 78.2) * 43758) % 1;
    const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
    for (const p of up ? [a, b, c] : [a, c, b]) {
      C.set(LOOKS[look][0]);
      const stripe = look === 'dock' ? ((Math.floor(cx / 24) & 1) && n > 0.6) : look === 'sun' || look === 'office' ? ((Math.floor(cx / 9) + Math.floor(cz / 9)) & 1) : n > 0.82;
      if (stripe) C.lerp(new THREE.Color(LOOKS[look][1]), 0.6);
      C.multiplyScalar(0.85 + n * 0.3);
      f.pos.push(p[0], y, p[1]); f.col.push(C.r, C.g, C.b);
    }
  };
  rooms.forEach((r, i) => {
    const hole = r.pit ? Array.from({ length: 24 }, (_, k) => [r.pit.x + Math.cos(k / 24 * Math.PI * 2) * r.pit.r, r.pit.z + Math.sin(k / 24 * Math.PI * 2) * r.pit.r]) : null;
    const v2 = l => l.map(p => new THREE.Vector2(p[0], p[1])), all = hole ? lines[i].concat(hole) : lines[i];
    for (const t of THREE.ShapeUtils.triangulateShape(v2(lines[i]), hole ? [v2(hole)] : [])) tri(lookOf(r), ...t.map(k => all[k]), 0.04, 0);
  });
  // pits: a shaft fading to black, 20 m down, with a faint glow at the bottom
  const pits = rooms.filter(r => r.pit);
  if (pits.length) {
    const shaft = keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
    const glowMat = keep(new THREE.MeshBasicMaterial({ color: 0x5a1408 }));
    for (const r of pits) {
      const g = keep(new THREE.CylinderGeometry(r.pit.r, r.pit.r, 20, 24, 2, true)), p = g.attributes.position, col = [];
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 5) col.push(0.012, 0.01, 0.012); else if (y > -5) col.push(0.004, 0.003, 0.004); else col.push(0.05, 0.006, 0.002); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const tube = new THREE.Mesh(g, shaft); tube.position.set(r.pit.x, -9.96, r.pit.z);
      const bottom = new THREE.Mesh(keep(new THREE.CircleGeometry(r.pit.r, 24).rotateX(-Math.PI / 2)), glowMat); bottom.position.set(r.pit.x, -19.9, r.pit.z);
      object.add(tube, bottom);
    }
  }
  for (const h of halls) for (let i = 0; i + 1 < h.pts.length; i++) {
    const [a, b] = [h.pts[i], h.pts[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * h.w / 2, nz = dx / l * h.w / 2;
    const q = [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]];
    tri(lookOf(h), q[0], q[1], q[2], 0.035, 0); tri(lookOf(h), q[0], q[2], q[3], 0.035, 0);
  }
  const floorMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
  for (const f of Object.values(floors)) {
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(f.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(f.col, 3));
    g.computeVertexNormals(); object.add(new THREE.Mesh(g, floorMat));
  }

  // ---- walls: one mesh per 200 m chunk and wing ----
  const unit = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), up = unit.attributes.position, un = unit.attributes.normal, chunks = new Map();
  for (const w of [...walls, ...lintels]) {
    const k = `${Math.floor(w.x / 200)},${Math.floor(w.z / 200)},${lookOf(w)}${w.low ? ',low' : ''}`;
    (chunks.get(k) || chunks.set(k, []).get(k)).push(w);
  }
  const wallMats = {}, V = new THREE.Vector3(), N = new THREE.Matrix3();
  for (const list of chunks.values()) {
    const look = lookOf(list[0]), pos = [], nor = [], col = [], b = [1e9, 1e9, -1e9, -1e9];
    for (const w of list) {
      const h = w.h || 30, c = Math.abs(Math.cos(w.rot || 0)), s = Math.abs(Math.sin(w.rot || 0)), ex = c * w.hw + s * w.hd, ez = s * w.hw + c * w.hd;
      b[0] = Math.min(b[0], w.x - ex); b[1] = Math.min(b[1], w.z - ez); b[2] = Math.max(b[2], w.x + ex); b[3] = Math.max(b[3], w.z + ez);
      M.compose(P.set(w.x, (w.y || 0) + h / 2, w.z), Q.setFromEuler(E.set(0, w.rot || 0, 0)), S.set(w.hw * 2, h, w.hd * 2)); N.getNormalMatrix(M);
      for (let i = 0; i < up.count; i++) {
        V.fromBufferAttribute(up, i).applyMatrix4(M); pos.push(V.x, V.y, V.z);
        const shade = V.y > 1 || w.low ? 1.15 : 0.55;
        V.fromBufferAttribute(un, i).applyMatrix3(N).normalize(); nor.push(V.x, V.y, V.z); col.push(shade, shade, shade);
      }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeBoundingSphere();
    const base = wallMats[look] ||= keep(new THREE.MeshLambertMaterial({ color: LOOKS[look][2], vertexColors: true }));
    const mesh = new THREE.Mesh(g, keep(base.clone())); object.add(mesh);
    if (!list[0].low) object.userData.walls.push({ mesh, box: { x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2, hw: (b[2] - b[0]) / 2, hd: (b[3] - b[1]) / 2 } });
  }
  unit.dispose();

  // ---- instanced things: items are [x, y, z, sx, sy, sz, rotY, rotX] ----
  const inst = (geo, mat, items) => {
    if (!items.length) { geo.dispose(); mat.dispose(); return; }
    const m = new THREE.InstancedMesh(keep(geo), keep(mat), items.length);
    items.forEach(([x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0], i) => m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, 0, 'YXZ')), S.set(sx, sy, sz))));
    m.computeBoundingSphere(); object.add(m); keep({ dispose: () => m.dispose() }); return m;
  };
  const lam = (color, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive, flatShading: true });
  const lit = (color, o) => new THREE.MeshBasicMaterial({ color, ...o });
  const cube = () => new THREE.BoxGeometry(1, 1, 1), ball = (d = 1) => new THREE.IcosahedronGeometry(1, d);
  const cyl = (a, b, n = 8) => new THREE.CylinderGeometry(a, b, 1, n);

  const columns = {};
  for (const r of rooms) for (const c of r.columns || []) (columns[lookOf(r)] ||= []).push([c.x, (r.h || 30) / 2, c.z, c.r, r.h || 30, c.r]);
  for (const [look, items] of Object.entries(columns)) inst(cyl(0.9, 1, 8), look === 'sun' ? lam(0xd4a738, 0x4a3608) : lam(LOOKS[look][2]), items);

  const inHall = (x, z) => halls.some(h => h.pts.some((b, i) => {
    if (!i) return false;
    const a = h.pts[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < h.w / 2 + 4;
  }));
  const inRoom = (x, z) => lines.some(l => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > z) !== (l[j][1] > z) && x < (l[j][0] - l[i][0]) * (z - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; });

  // spots along the walls of each room (inset), and spots in the air above it
  const spots = {}, airs = {};
  rooms.forEach((r, ri) => {
    const look = lookOf(r), line = lines[ri], mx = line.reduce((n, p) => n + p[0], 0) / line.length, mz = line.reduce((n, p) => n + p[1], 0) / line.length;
    let carry = 9;
    line.forEach((a, i) => {
      const b = line[(i + 1) % line.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      for (; carry < l; carry += 18) {
        const x = a[0] + dx * carry / l, z = a[1] + dz * carry / l, d = Math.hypot(mx - x, mz - z) || 1, inset = Math.min(5, d * 0.3);
        const sx = x + (mx - x) / d * inset, sz = z + (mz - z) / d * inset;
        if (inHall(sx, sz) || (r.pit && Math.hypot(sx - r.pit.x, sz - r.pit.z) < r.pit.r + 6)) continue;
        (spots[look] ||= []).push({ x: x + (mx - x) / d * inset, z: z + (mz - z) / d * inset, rot: Math.atan2(mx - x, mz - z), h: r.h || 30 });
      }
      carry -= l;
    });
    const size = Math.min(...[0, 1].map(k => Math.max(...line.map(p => p[k])) - Math.min(...line.map(p => p[k]))));
    (airs[look] ||= []).push({ x: mx, z: mz, size, h: r.h || 30 });
  });
  const pick = (look, max) => { const a = spots[look] || [], step = Math.max(1, a.length / max), out = []; for (let i = 0; i < a.length; i += step) out.push(a[Math.floor(i)]); return out; };
  const near = (s, dx, dz) => [s.x + Math.cos(s.rot) * dx + Math.sin(s.rot) * dz, s.z - Math.sin(s.rot) * dx + Math.cos(s.rot) * dz];
  const at = (s, dx, y, dz, ...rest) => { const [x, z] = near(s, dx, dz); return [x, y, z, ...rest]; };

  // long halls: a few cheap things against the side walls, never in the middle
  const side = {};
  for (const h of halls) {
    const len = h.pts.reduce((n, b, i) => i ? n + Math.hypot(b[0] - h.pts[i - 1][0], b[1] - h.pts[i - 1][1]) : 0, 0);
    if (len <= 80) continue;
    for (let i = 1; i < h.pts.length; i++) {
      const a = h.pts[i - 1], b = h.pts[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      for (let d = 20, n = 0; d < l - 10; d += 28, n++) {
        const k = n % 2 ? 1 : -1, x = a[0] + dx * d / l - dz / l * k * (h.w / 2 - 1.5), z = a[1] + dz * d / l + dx / l * k * (h.w / 2 - 1.5);
        if (!inRoom(x, z)) (side[lookOf(h)] ||= []).push({ x, z, rot: Math.atan2(dx, dz) });
      }
    }
  }
  const HALL = { dock: [0x7a5a32, 0xffa030, 2.6], sun: [0xd4a738, 0xfff0b0, 6], fungal: [0x9fb8a0, 0x30e0b0, 2], astral: [0x2a2c55, 0x9fb4ff, 4], bone: [0xcfc3a4, 0xe8e0c8, 1.6], office: [0x3c3438, 0xff2418, 5] };
  for (const [look, items] of Object.entries(side)) {
    const [body, top, h] = HALL[look];
    inst(cube(), lam(body), items.map(s => [s.x, h / 2, s.z, 2, h, 3, s.rot]));
    inst(ball(0), lit(top), items.map(s => [s.x, h + 0.5, s.z, 0.6]));
  }

  let spin = null, hands = null, stars = null, glow = null;
  // dock: pallets and sodium lamps
  const dock = pick('dock', 160);
  inst(cube(), lam(0x7a5a32), dock.flatMap(s => Array.from({ length: 2 + (rnd() * 4 | 0) }, (_, i) => at(s, 0, 0.3 + i * 0.65, 0, 3, 0.5, 2.4, s.rot + (rnd() - 0.5) * 0.3))));
  inst(cube(), lam(0x222226), dock.filter((_, i) => i % 2).map(s => at(s, 3.5, 5, 0, 0.3, 10, 0.3)));
  inst(ball(), lit(0xffa030), dock.filter((_, i) => i % 2).map(s => at(s, 3.5, 10, 0.6, 0.8)));
  // sun: golden columns, the sun disc, clouds, light shafts
  const sun = pick('sun', 100), sunAir = airs.sun || [];
  inst(cyl(0.8, 1, 10), lam(0xd4a738, 0x4a3608), sun.map(s => at(s, 0, s.h * 0.35, 0, 1.6, s.h * 0.7, 1.6)));
  inst(new THREE.CircleGeometry(1, 40), lit(0xfff0b0, { side: THREE.DoubleSide, fog: false }), sunAir.slice(0, 6).map(a => [a.x, a.h * 0.9, a.z, a.size * 0.14, a.size * 0.14, 1, 0, 1.2]));
  inst(ball(), lam(0xfff6e0, 0x776a50), sunAir.flatMap(a => Array.from({ length: 12 }, () => [a.x + (rnd() - 0.5) * a.size, a.h * (0.55 + rnd() * 0.25), a.z + (rnd() - 0.5) * a.size, 3 + rnd() * 5, 1.5 + rnd() * 1.5, 3 + rnd() * 3])).slice(0, 80));
  inst(new THREE.CylinderGeometry(0.35, 1, 1, 10, 1, true), lit(0xffe9a0, { transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    sunAir.flatMap(a => Array.from({ length: 4 }, (_, i) => [a.x + Math.cos(i * 1.7) * a.size * 0.25, a.h * 0.45, a.z + Math.sin(i * 1.7) * a.size * 0.25, 6, a.h * 0.9, 6])).slice(0, 32));
  // fungal: giant glowing mushrooms
  const shrooms = pick('fungal', 150).flatMap(s => Array.from({ length: 3 }, (_, i) => { const h = i ? 1.5 + rnd() * 3 : 5 + rnd() * 9; return { s, dx: i ? (rnd() - 0.5) * 8 : 0, dz: i ? rnd() * 4 : 0, h }; }));
  inst(cyl(0.6, 1, 6), lam(0x9fb8a0, 0x17301f), shrooms.map(m => at(m.s, m.dx, m.h / 2, m.dz, m.h * 0.09, m.h, m.h * 0.09)));
  for (const k of [0, 1]) {
    const mat = lam(k ? 0x9a3fd0 : 0x28c8a0, k ? 0x5a1a80 : 0x0f7a60);
    inst(new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), mat, shrooms.filter((_, i) => i % 2 === k).map(m => at(m.s, m.dx, m.h * 0.92, m.dz, m.h * 0.42, m.h * 0.25, m.h * 0.42)));
    if (!k) glow = mat;
  }
  // astral: planets, stars, constellation lines
  const astral = airs.astral || [];
  const planets = astral.flatMap(a => Array.from({ length: 5 }, () => [a.x + (rnd() - 0.5) * a.size * 0.8, a.h * (0.45 + rnd() * 0.45), a.z + (rnd() - 0.5) * a.size * 0.8, 1.5 + rnd() * 4])).slice(0, 40);
  inst(ball(2), lam(0x7a62c8, 0x241650), planets.filter((_, i) => i % 2 === 0));
  inst(ball(2), lam(0xc8704a, 0x3a1608), planets.filter((_, i) => i % 2));
  inst(new THREE.TorusGeometry(1.8, 0.12, 4, 24), lit(0x9fb4ff), planets.filter((_, i) => i % 3 === 0).map(p => [...p, p[3], p[3], 0, 1.3]));
  if (astral.length) {
    const pts = [], seg = [];
    for (const a of astral) {
      for (let i = 0; i < 160; i++) pts.push(a.x + (rnd() - 0.5) * a.size, 8 + rnd() * a.h, a.z + (rnd() - 0.5) * a.size);
      let p = [a.x, a.z];
      for (let i = 0; i < 24; i++) {
        const q = i % 6 ? [p[0] + (rnd() - 0.5) * a.size * 0.25, p[1] + (rnd() - 0.5) * a.size * 0.25] : (p = [a.x + (rnd() - 0.5) * a.size * 0.5, a.z + (rnd() - 0.5) * a.size * 0.5]);
        if (i % 6) seg.push(p[0], 0.08, p[1], q[0], 0.08, q[1]);
        p = q;
      }
    }
    const g = a => { const x = keep(new THREE.BufferGeometry()); x.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); return x; };
    stars = keep(new THREE.PointsMaterial({ color: 0xdfe8ff, size: 0.7 }));
    object.add(new THREE.Points(g(pts), stars), new THREE.LineSegments(g(seg), keep(new THREE.LineBasicMaterial({ color: 0x6f86ff }))));
  }
  // bone: shelves and stacks of bones
  const bone = pick('bone', 120);
  inst(cube(), lam(0x2e261e), bone.flatMap(s => [0, 1, 2, 3].map(i => at(s, 0, 2 + i * 3, -1.5, 9, 0.3, 2.4, s.rot))));
  inst(cyl(0.22, 0.22, 5), lam(0xcfc3a4), bone.flatMap(s => Array.from({ length: 12 }, (_, i) => at(s, -3.5 + (i % 4) * 2.3 + rnd(), 2.5 + Math.floor(i / 4) * 3, -1.5, 1, 1.6 + rnd(), 1, s.rot + (rnd() - 0.5), Math.PI / 2))));
  inst(ball(0), lam(0xddd2b4), bone.flatMap(s => Array.from({ length: 6 }, (_, i) => at(s, -2 + (i % 3) * 1.6 + (i > 2) * 0.8, 0.6 + (i > 2), 1, 0.7))));
  // office: red-lit desks, filing towers, a colossal clock
  const office = pick('office', 140), desks = office.filter((_, i) => i % 2), files = office.filter((_, i) => !(i % 2));
  inst(cube(), lam(0x35201c), desks.map(s => at(s, 0, 1.2, 1, 5, 0.4, 2.6, s.rot)));
  inst(cube(), lam(0x1c1214), desks.map(s => at(s, 0, 0.6, 1, 4.4, 1.2, 2, s.rot)));
  inst(ball(0), lit(0xff2418), desks.map(s => at(s, 1.6, 1.9, 1, 0.35)));
  inst(cube(), lam(0x3c3438, 0x120405), files.map(s => { const h = 8 + rnd() * 14; return at(s, 0, h / 2, -1, 3.5, h, 3, s.rot); }));
  inst(cube(), lit(0xc01c14), files.flatMap(s => [0, 1, 2].map(i => at(s, 0, 2 + i * 2.5, 0.55, 1.4, 0.18, 0.1, s.rot))));
  const big = (airs.office || []).slice().sort((a, b) => b.size - a.size)[0];
  if (big) {
    const clock = new THREE.Group(), R = Math.min(16, big.h * 0.35, big.size * 0.3);
    clock.position.set(big.x, big.h * 0.65, big.z - big.size * 0.4);
    const part = (g, m, z = 0) => { const o = new THREE.Mesh(keep(g), keep(m)); o.position.z = z; clock.add(o); return o; };
    part(new THREE.CircleGeometry(R, 48), lit(0xd8c8a0, { side: THREE.DoubleSide }));
    part(new THREE.TorusGeometry(R, R * 0.08, 6, 48), lam(0x6a1810, 0x2a0604), 0.1);
    hands = [[0.55, 0.08], [0.85, 0.045]].map(([len, wid], i) => part(new THREE.BoxGeometry(R * wid, R * len, 0.3).translate(0, R * len / 2, 0), lit(0x140606), 0.4 + i * 0.35));
    object.add(clock); spin = hands;
  }

  return {
    object,
    update(t) {
      if (spin) { spin[0].rotation.z = -t * 0.05; spin[1].rotation.z = -t * 0.6; }
      if (stars) stars.size = 0.7 + 0.15 * Math.sin(t * 2.1);
      if (glow) glow.emissiveIntensity = 1 + 0.25 * Math.sin(t * 1.3);
    },
    dispose() { made.forEach(o => o.dispose()); },
  };
}
