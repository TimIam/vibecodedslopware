import * as T from './three.js';
const pi = Math.PI;
function rng(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function sequoia() {
  const root = new T.Group(),
    tree = new T.Group(),
    r = rng(378);
  root.add(tree);
  const cylinders = [],
    crowns = [];
  const map = new T.TextureLoader().load('assets/forest.webp');
  map.colorSpace = T.SRGBColorSpace;
  map.repeat.set(0.23, 0.42);
  map.offset.set(0.395, 0.51);
  const pole = (parent, p, q, a, b, mat, segments = 9) => {
    const dir = q.clone().sub(p),
      mesh = new T.Mesh(new T.CylinderGeometry(b, a, dir.length(), segments), mat);
    mesh.position.copy(p).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    parent.add(mesh);
    return mesh;
  };
  const bark = new T.MeshStandardMaterial({ map, color: 0x927758 });
  const V = (x, y, z) => new T.Vector3(x, y, z);
  pole(root, V(0, -3, 0), V(0, 0, 0), 15, 13, bark, 32);
  let prev = V(0, 0, 0),
    thick = 13;
  for (let j = 1; j <= 24; j++) {
    const h = j * 15.7,
      next = V(Math.sin(j * 0.46) * 2, h, Math.cos(j * 0.41) * 1.5);
    const d = 11 * Math.pow(1 - j / 24, 0.61) + 0.35;
    pole(tree, prev, next, thick, d, bark, 30);
    prev = next;
    thick = d;
  }
  const tmp = new T.Object3D(),
    Y = V(0, 1, 0);
  for (let j = 0; j < 230; j++) {
    const t = j / 230,
      h = 45 + t * 325,
      theta = 2.4 * j + r() * 0.7;
    const dx = Math.cos(theta),
      dz = Math.sin(theta);
    const spread = (16 + 50 * Math.sin(t * 2.62 + 0.51)) * (0.6 + 0.48 * r()) * Math.min(1, (1 - t) * 7);
    const bare = t < 0.29 && (t < 0.14 || r() < 0.76);
    const L = bare ? spread * (0.13 + 0.23 * r()) : spread;
    const base = V(2 * Math.sin(h / 34), h, 1.5 * Math.cos(h / 38));
    const tip = base.clone().add(V(dx * L, L * (r() * 0.52 - 0.2 + t * 0.22), dz * L));
    const dir = tip.clone().sub(base);
    tmp.position.lerpVectors(base, tip, 0.5);
    tmp.quaternion.setFromUnitVectors(Y, dir.clone().normalize());
    tmp.scale.set(1.13 - t, dir.length() * 0.96, 1.13 - t);
    tmp.updateMatrix();
    cylinders.push(tmp.matrix.clone());
    if (bare) continue;
    for (let k = 0; k < 9; k++) {
      const f = 0.11 + r() * 0.78;
      tmp.position.lerpVectors(base, tip, f);
      tmp.position.y += r() * 4;
      const len = (15 + 19 * r()) * (1.21 - 0.52 * f) * Math.min(1, (1 - t) * 18 + 0.22);
      tmp.rotation.set(r() * 0.7 - 0.35, -theta + (r() - 0.5) * 2.6, r() * 0.85 - 0.16 + Math.pow(t, 6) * 1);
      tmp.scale.set(len, len * (0.42 + 0.28 * r()), 1);
      tmp.updateMatrix();
      const light = (0.31 + 0.65 * f + r() * 0.39) * (0.87 - 0.48 * dx);
      crowns.push([tmp.matrix.clone(), new T.Color(0.85 * light, 0.95 * light, 1.06 * light)]);
    }
  }
  const limbs = new T.InstancedMesh(
    new T.CylinderGeometry(0.13, 1, 1, 5),
    new T.MeshStandardMaterial({ color: 0x523b28 }),
    cylinders.length
  );
  cylinders.forEach((m, i) => limbs.setMatrixAt(i, m));
  const foliage = new T.TextureLoader().load('assets/bough.webp');
  foliage.colorSpace = T.SRGBColorSpace;
  const leaves = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).translate(0.5, 0, 0),
    new T.MeshBasicMaterial({ map: foliage, side: T.DoubleSide, alphaTest: 0.36 }),
    crowns.length
  );
  crowns.forEach(([m, c], i) => {
    leaves.setMatrixAt(i, m);
    leaves.setColorAt(i, c);
  });
  tree.add(limbs, leaves);
  // A rigid trunk rotates around its cut. Angular acceleration follows gravity, with a small bounce at impact.
  const axis = V(-0.87, 0, -0.49).normalize(),
    tmpQ = new T.Quaternion();
  let angle = 0,
    velocity = 0.042,
    last = 0;
  return {
    root,
    update(t, fall, reduced) {
      if (!fall || fall < last) {
        angle = 0;
        velocity = 0.042;
        last = 0;
      }
      if (fall) {
        for (let dt = fall - last; dt > 0; dt -= 1 / 120) {
          const h = Math.min(1 / 120, dt);
          velocity += (0.091 + 1.07 * Math.sin(angle)) * h;
          angle += velocity * h;
          if (angle > 1.504) {
            angle = 1.504;
            velocity *= -0.095;
          }
        }
      }
      last = fall;
      tree.quaternion.copy(tmpQ.setFromAxisAngle(axis, reduced && fall ? 1.504 : angle));
      if (!fall && !reduced) tree.rotation.y = 0.1 * Math.sin(t * 0.31);
      return angle > 1.49;
    },
  };
}
