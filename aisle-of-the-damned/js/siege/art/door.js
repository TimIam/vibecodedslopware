// PLACEHOLDER ART: replace this file, keep the exported function and what it returns.
// buildDoor(THREE, { hw, hd, h, element }) -> { object, setHealth(0..1), dispose() }; the door faces +z.

const LOOK = {
  fire: { wood: 0x3a2019, iron: 0x17141a, stud: 0xd0481a },
  green: { wood: 0x6b4a2a, iron: 0x2c302a, stud: 0x8a8f70 },
  undead: { wood: 0x4d463c, iron: 0x26242a, stud: 0xd8d0ba },
  frost: { wood: 0x42566a, iron: 0x22303e, stud: 0xcdeeff },
};

export function buildDoor(THREE, { hw = 4, hd = 0.6, h = 7, element = 'fire' } = {}) {
  const look = LOOK[element] || LOOK.fire;
  const object = new THREE.Group();
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const mat = c => new THREE.MeshLambertMaterial({ color: c });
  const wood = mat(0xffffff), iron = mat(look.iron), stud = mat(look.stud);
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  const rnd = i => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5; return s - Math.floor(s); };
  const N = Math.max(8, Math.round(hw * 2 / 0.9) & ~1), pw = hw * 2 / N, depth = hd * 1.4;
  const bandY = [h * 0.18, h * 0.5, h * 0.82];
  const planks = new THREE.InstancedMesh(cube, wood, N);
  const bands = new THREE.InstancedMesh(cube, iron, N * 3);
  const studs = new THREE.InstancedMesh(cube, stud, N * 3 + 2);
  object.add(planks, bands, studs);

  const put = (mesh, i, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz); dummy.rotation.set(rx, ry, rz); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  };

  function setHealth(f) {
    f = Math.max(0, Math.min(1, f));
    const hurt = 1 - f;
    for (let i = 0; i < N; i++) {
      const x = -hw + pw * (i + 0.5);
      tint.set(look.wood).multiplyScalar((0.85 + 0.3 * rnd(i)) * (0.4 + 0.6 * f));
      planks.setColorAt(i, tint);
      if (f <= 0) {
        // rubble heap
        put(planks, i, x * 0.85, 0.2 + rnd(i + 9) * 0.8, (rnd(i + 2) - 0.5) * 3, pw, h * (0.15 + rnd(i + 4) * 0.25), 0.3, 1.2 + rnd(i) * 0.7, rnd(i + 5) * 3, (rnd(i + 6) - 0.5) * 2);
        for (let k = 0; k < 3; k++) {
          const j = i * 3 + k;
          put(bands, j, (rnd(j + 11) - 0.5) * hw * 2, 0.15 + rnd(j) * 0.4, (rnd(j + 13) - 0.5) * 3, pw, 0.25, 0.3, rnd(j + 1), rnd(j + 2) * 3, rnd(j + 3));
          put(studs, j, (rnd(j + 21) - 0.5) * hw * 2, 0.15, (rnd(j + 23) - 0.5) * 3.5, 0.2, 0.2, 0.2, rnd(j), rnd(j + 1), 0);
        }
        continue;
      }
      const gone = rnd(i + 40) < hurt * 0.45, loose = rnd(i + 60) < hurt;
      // the two leaves meet in the middle with a dark seam; damaged planks are short, tilted or missing
      const ph = h * (gone ? 0.12 + rnd(i + 7) * 0.2 : 1 - hurt * rnd(i + 8) * 0.2);
      put(planks, i, x, ph / 2, loose ? (rnd(i + 3) - 0.5) * hurt * 0.6 : 0, pw * 0.94 - (i === N / 2 || i === N / 2 - 1 ? 0.06 : 0), ph, depth, loose ? (rnd(i + 1) - 0.5) * hurt * 0.15 : 0, 0, loose ? (rnd(i + 2) - 0.5) * hurt * 0.22 : 0);
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k, off = rnd(j + 30) < hurt * 0.4 || bandY[k] > ph;
        const s = off ? 0 : 1;
        put(bands, j, x, bandY[k], depth / 2 + 0.05, pw * s, 0.35 * s, 0.14 * s, 0, 0, loose ? (rnd(j) - 0.5) * hurt * 0.4 : 0);
        put(studs, j, x, bandY[k], depth / 2 + 0.17, 0.18 * s, 0.18 * s, 0.14 * s, 0, 0, Math.PI / 4);
      }
    }
    // ring handles
    for (let k = 0; k < 2; k++) {
      const s = f > 0.25 ? 1 : 0;
      put(studs, N * 3 + k, (k ? 1 : -1) * 0.6, h * 0.38, depth / 2 + 0.25, 0.45 * s, 0.45 * s, 0.18 * s, 0, 0, Math.PI / 4);
    }
    for (const m of [planks, bands, studs]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); }
    planks.instanceColor.needsUpdate = true;
  }
  setHealth(1);
  return {
    object, setHealth,
    dispose() { for (const m of [planks, bands, studs]) m.dispose(); cube.dispose(); wood.dispose(); iron.dispose(); stud.dispose(); },
  };
}
