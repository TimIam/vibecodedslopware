import * as T from 'three';
const pi = Math.PI,
  V = (x, y, z) => new T.Vector3(x, y, z);
const model = (name) => new T.GLTFLoader().loadAsync('assets/' + name + '.glb').then((g) => g.scene);
function box(parent, w, h, d, x, y, z, color) {
  const mesh = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({ color, roughness: 0.56, metalness: 0.3 })
  );
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function wear(o) {
  if (!o.isMesh || !o.material.color || o.material.name === 'CabGlass') return;
  const geom = o.geometry,
    p = geom.attributes.position;
  if (!p || geom.attributes.color) return;
  const c = [];
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j),
      y = p.getY(j),
      z = p.getZ(j);
    const grain =
      0.75 +
      0.11 * Math.sin(x * 40 + y * 22 + z * 19) * Math.cos(z * 31 + x * 24) +
      0.075 * Math.cos(y * 7 - z * 2);
    const shade = grain * (0.93 + 0.11 * Math.sin(y * 2));
    c.push(shade, shade * 0.99, shade * 0.95);
  }
  geom.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  o.material.vertexColors = true;
}
function handSaw() {
  const group = new T.Group(),
    steel = 0xbec6ca;
  box(group, 0.76, 0.132, 0.009, 0.35, 0, 0, steel);
  for (let j = 0; j < 38; j++)
    box(group, 0.015, 0.017, 0.009, -0.018 + j * 0.0197, -0.068, 0, 0xb8bcb9).rotation.z = 0.7;
  const wood = 0x934426;
  box(group, 0.06, 0.24, 0.046, -0.04, -0.01, 0, wood);
  box(group, 0.048, 0.22, 0.042, -0.22, -0.012, 0, wood).rotation.z = -0.09;
  for (const y of [-0.11, 0.082]) box(group, 0.18, 0.05, 0.042, -0.13, y, 0, wood);
  return group;
}
function shadow(parent, width, depth, y) {
  const el = document.createElement('canvas');
  el.width = el.height = 128;
  const ctx = el.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#0f0801ee');
  g.addColorStop(0.56, '#0f08019c');
  g.addColorStop(1, '#0f080100');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const plane = new T.Mesh(
    new T.PlaneGeometry(width, depth),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(el), transparent: true, depthWrite: false })
  );
  plane.rotation.x = -1.2;
  plane.position.y = y;
  parent.add(plane);
}
function mechanize(machine, tier) {
  const orange = tier === 7,
    full = tier === 8;
  machine.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.name === 'PaintGreen' || o.material.name === 'PaintYellow')
      o.material.color.set(orange ? 0xf7690c : 0xffb617);
    if (/Wheel_/.test(o.name) && !full) o.visible = false;
  });
  shadow(machine, 5.8, 12, 0.015);
  const chassis = machine.getObjectByName('Chassis');
  if (!full)
    for (let s of [-1, 1]) {
      const x = 1.03 * s;
      box(chassis, 0.84, 1.06, 6.15, x, 0.65, 0.1, 0x202222);
      for (let k = 0; k < 24; k++)
        for (const y of [0.14, 1.14]) box(chassis, 0.91, 0.13, 0.17, x, y, -2.86 + 0.254 * k, 0x474541);
      for (let k = 0; k < 6; k++) {
        const roller = new T.Mesh(
          new T.CylinderGeometry(0.43, 0.43, 0.92, 16),
          new T.MeshStandardMaterial({ color: 0x534c3b })
        );
        roller.rotation.z = pi / 2;
        roller.position.set(x, 0.66, -2.4 + 0.99 * k);
        chassis.add(roller);
      }
    }
  const head = machine.getObjectByName('Head');
  head.scale.setScalar(1.22);
  const disc = new T.Mesh(
    new T.CylinderGeometry(1.14, 1.14, 0.14, 40),
    new T.MeshStandardMaterial({ color: 0x979995, metalness: 0.45 })
  );
  if (!full) {
    for (let j = 0; j < 24; j++) {
      const a = (j * pi) / 12;
      box(disc, 0.18, 0.16, 0.18, 1.15 * Math.cos(a), 0, 1.15 * Math.sin(a), 0x424546).rotation.y = -a;
    }
    head.add(disc);
    disc.position.y = -1.4;
    if (tier === 6) {
      disc.rotation.x = pi * 0.48;
      disc.position.y = -0.98;
    }
  }
  machine.traverse((o) => {
    if (o.material?.name === 'CabGlass') {
      o.material.color.set(0x384541);
      o.material.opacity = 0.76;
    }
  });
  const b1 = machine.getObjectByName('Boom1'),
    b2 = machine.getObjectByName('Boom2');
  return (t, f) => {
    b1.rotation.x = -1.16 + f * 0.15;
    b2.rotation.x = 1.94 - f * 0.27;
    head.rotation.x = -b1.rotation.x - b2.rotation.x - f * 0.09;
    disc.rotation.y = t * (f ? 17 : 1.8);
    for (let i = 1; i <= 2; i++) {
      const rod = machine.getObjectByName('Cyl' + i + '_Rod'),
        tube = machine.getObjectByName('Cyl' + i + '_Barrel');
      if (rod && tube) {
        tube.lookAt(rod.getWorldPosition(V(0, 0, 0)));
        rod.lookAt(tube.getWorldPosition(V(0, 0, 0)));
      }
    }
  };
}

export { model, handSaw, wear, mechanize };
