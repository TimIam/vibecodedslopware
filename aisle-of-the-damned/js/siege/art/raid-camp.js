// PLACEHOLDER ART: replace this file, keep the exported function and what it returns.
// buildRaidCamp(THREE, { element }) -> { object, update(t), dispose() }; about 16 m across.

const LOOK = {
  fire: { tent: 0x4a241c, banner: 0xb3301a, glow: 0xff7a20 },
  green: { tent: 0x4e5236, banner: 0x4f8a2a, glow: 0xb8e040 },
  undead: { tent: 0x55505a, banner: 0x6a35a0, glow: 0x80ffa0 },
  frost: { tent: 0x46586a, banner: 0x2a70b0, glow: 0x80d8ff },
};

export function buildRaidCamp(THREE, { element = 'fire' } = {}) {
  const look = LOOK[element] || LOOK.fire;
  const out = { p: [], c: [] };
  const c = new THREE.Color(), v = new THREE.Vector3(), m = new THREE.Matrix4();
  const add = (geo, color, x, y, z, ry = 0, shade = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    m.makeRotationY(ry).setPosition(x, y, z);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      c.set(color).multiplyScalar(1 + shade * Math.sin(Math.floor(i / 3) * 12.9));
      out.p.push(v.x, v.y, v.z); out.c.push(c.r, c.g, c.b);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  };
  // four ragged tents around the fire, doors inward
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a) * 5.8, z = Math.sin(a) * 5.8;
    const cone = new THREE.ConeGeometry(2.3, 3.1, 7, 3, true);
    const p = cone.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const j = Math.sin(p.getX(k) * 9.1 + p.getZ(k) * 5.3 + i) * 0.22;
      if (p.getY(k) < 1.4) p.setXYZ(k, p.getX(k) * (1 + j * 0.6), p.getY(k) + (p.getY(k) > -1.4 ? j : 0), p.getZ(k) * (1 + j * 0.6));
    }
    add(cone, look.tent, x, 1.55, z, a, 0.2);
    add(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 4), 0x2a2018, x, 3.4, z);
    add(new THREE.ConeGeometry(0.55, 1.4, 3), 0x0c0a0c, x - Math.cos(a) * 1.75, 0.7, z - Math.sin(a) * 1.75, -a);
  }
  // banners with torn tails
  for (const [x, z] of [[7.4, 0], [-7.4, 0], [0, -7.4]]) {
    const ry = Math.atan2(x, z);
    add(new THREE.CylinderGeometry(0.09, 0.12, 5, 5), 0x2a2018, x, 2.5, z);
    add(new THREE.BoxGeometry(1.7, 0.12, 0.12), 0x2a2018, x, 4.8, z, ry);
    add(new THREE.BoxGeometry(1.4, 1.7, 0.06), look.banner, x, 3.9, z, ry, 0.08);
    for (const s of [-0.45, 0, 0.45]) {
      const tail = new THREE.ConeGeometry(0.24, 0.7 + Math.abs(s), 3).rotateX(Math.PI);
      add(tail, look.banner, x + Math.cos(ry) * s, 2.75 - Math.abs(s) / 2, z - Math.sin(ry) * s, ry);
    }
  }
  // brazier bowl and legs
  add(new THREE.CylinderGeometry(0.9, 0.5, 0.55, 8), 0x1b181c, 0, 1, 0);
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; add(new THREE.BoxGeometry(0.14, 0.9, 0.14), 0x1b181c, Math.cos(a) * 0.5, 0.45, Math.sin(a) * 0.5); }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const object = new THREE.Group();
  object.add(new THREE.Mesh(geo, mat));

  const fireGeo = new THREE.ConeGeometry(0.62, 1.5, 6).translate(0, 0.75, 0);
  const fireMat = new THREE.MeshBasicMaterial({ color: look.glow, transparent: true, opacity: 0.9 });
  const fire = new THREE.Mesh(fireGeo, fireMat);
  fire.position.y = 1.2;
  const haloGeo = new THREE.CircleGeometry(3.2, 20).rotateX(-Math.PI / 2);
  const haloMat = new THREE.MeshBasicMaterial({ color: look.glow, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.y = 0.06;
  object.add(fire, halo);

  return {
    object,
    update(t) {
      const f = Math.sin(t * 11) * 0.5 + Math.sin(t * 17.3) * 0.5;
      fire.scale.set(1 - f * 0.08, 1 + f * 0.22, 1 - f * 0.08);
      fire.rotation.y = t * 2;
      haloMat.opacity = 0.18 + f * 0.05;
    },
    dispose() { for (const x of [geo, mat, fireGeo, fireMat, haloGeo, haloMat]) x.dispose(); },
  };
}
