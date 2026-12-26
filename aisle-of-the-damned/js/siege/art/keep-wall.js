// PLACEHOLDER ART: replace this file, keep the exported function and what it returns.
// buildKeepWalls(THREE, { walls, element }) -> { object, dispose() }; object.userData.walls = [{ box, mesh }]

const LOOK = {
  fire: { base: 0x221d1f, alt: 0x2e2628, trim: 0xd0481a, glow: 0x7a1f00 },
  green: { base: 0x5d6353, alt: 0x4c5e3a, trim: 0x6b4a2a, glow: 0 },
  undead: { base: 0x9c9686, alt: 0x857f74, trim: 0xd8d0ba, glow: 0 },
  frost: { base: 0x7ea6c4, alt: 0x93bad4, trim: 0xd8f0ff, glow: 0x0a2638 },
};

// Append one box (centre x, y, z; size w, h, d) with one flat colour.
function addBox(THREE, out, x, y, z, w, h, d, color) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(x, y, z);
  const c = new THREE.Color(color), p = g.attributes.position.array, n = g.attributes.normal.array;
  for (let i = 0; i < p.length; i += 3) { out.p.push(p[i], p[i + 1], p[i + 2]); out.n.push(n[i], n[i + 1], n[i + 2]); out.c.push(c.r, c.g, c.b); }
  g.dispose();
}

function merge(THREE, out) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 3));
  g.computeBoundingSphere();
  return g;
}

function wallGeometry(THREE, box, look) {
  const out = { p: [], n: [], c: [] };
  const tower = box.kind === 'tower', h = box.h;
  const w = box.hw * 2 + (tower ? 0.8 : 0), d = box.hd * 2 + (tower ? 0.8 : 0);
  const top = tower ? h + 2 : h;
  addBox(THREE, out, 0, (top - 3) / 2, 0, w, top + 3, d, look.base);
  addBox(THREE, out, 0, 0.6, 0, w + 0.5, 1.2, d + 0.5, look.alt);              // plinth
  addBox(THREE, out, 0, top - 0.5, 0, w + 0.3, 0.3, d + 0.3, look.trim);       // trim band
  // crenellations along all four edges
  const merlon = (len, place) => {
    const n = Math.max(1, Math.floor(len / 2.4)), step = len / n;
    for (let i = 0; i < n; i++) place(-len / 2 + step * (i + 0.5), Math.min(1.3, step * 0.6));
  };
  const t = Math.min(0.6, d / 2, w / 2);
  merlon(w, (u, s) => { for (const k of [-1, 1]) addBox(THREE, out, u, top + 0.55, k * (d - t) / 2, s, 1.1, t, look.alt); });
  merlon(d, (u, s) => { for (const k of [-1, 1]) addBox(THREE, out, k * (w - t) / 2, top + 0.55, u, t, 1.1, s, look.alt); });
  if (tower) {
    // stepped cap
    for (let i = 0; i < 4; i++) { const k = 0.8 - i * 0.22; addBox(THREE, out, 0, top + 0.6 + i * 1.1, 0, w * k, 1.2, d * k, i % 2 ? look.base : look.alt); }
    addBox(THREE, out, 0, top + 5.4, 0, 0.3, 1.6, 0.3, look.trim);
  }
  // patches: moss, embers, bones or ice on both long faces
  const along = w >= d, len = along ? w : d, half = (along ? d : w) / 2;
  for (let i = 0; i < Math.floor(len / 4); i++) {
    const u = -len / 2 + 2 + i * 4 + Math.sin(i * 7.3), y = 1.6 + (0.5 + 0.5 * Math.sin(i * 3.1)) * Math.max(0, h - 4);
    for (const k of [-1, 1]) {
      const s = 0.5 + 0.4 * Math.abs(Math.sin(i * 1.7 + k));
      if (along) addBox(THREE, out, u, y, k * half, s * 1.6, s, 0.16, i % 3 ? look.alt : look.trim);
      else addBox(THREE, out, k * half, y, u, 0.16, s, s * 1.6, i % 3 ? look.alt : look.trim);
    }
  }
  return merge(THREE, out);
}

export function buildKeepWalls(THREE, { walls = [], element = 'fire' } = {}) {
  const look = LOOK[element] || LOOK.fire;
  const base = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: look.glow, emissiveIntensity: 0.25 });
  const object = new THREE.Group();
  object.userData.walls = walls.map(box => {
    const mesh = new THREE.Mesh(wallGeometry(THREE, box, look), base.clone());
    mesh.position.set(box.x, 0, box.z);
    mesh.rotation.y = box.rot || 0;
    object.add(mesh);
    return { box, mesh };
  });
  return {
    object,
    dispose() { for (const { mesh } of object.userData.walls) { mesh.geometry.dispose(); mesh.material.dispose(); } base.dispose(); },
  };
}
