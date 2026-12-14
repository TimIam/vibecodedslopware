import * as T from '../vendor/three.js';

// Draw from simulation time. Detached pieces and spray are cosmetic and
// cannot register a second hit. Replay seeking does not advance a particle sim.
export function injuryEffects(scene, rigs) {
  const dark = new T.MeshStandardMaterial({ color: 0x650b12, roughness: 0.46 });
  const red = new T.MeshStandardMaterial({ color: 0xb21a22, roughness: 0.35 });
  const bone = new T.MeshStandardMaterial({ color: 0xd8b697 });
  const shape = new T.IcosahedronGeometry(1, 0);
  const spot = (parent, material, x, y, z, w, h, d) => {
    const mesh = new T.Mesh(shape, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const droplets = new T.InstancedMesh(shape, new T.MeshStandardMaterial({ roughness: 0.32 }), 256);
  droplets.frustumCulled = false;
  droplets.count = 0;
  scene.add(droplets);
  const stamp = new T.Object3D(),
    color = new T.Color();
  function drop(x, y, z, w, h, d, tint) {
    if (droplets.count >= droplets.instanceMatrix.count) return;
    stamp.position.set(x, y, z);
    stamp.scale.set(w, h, d);
    stamp.updateMatrix();
    droplets.setMatrixAt(droplets.count, stamp.matrix);
    droplets.setColorAt(droplets.count++, color.setHex(tint));
  }
  const arms = rigs.map((rig) =>
    ['L', 'R'].map((side) => {
      const sign = side === 'L' ? 1 : -1;
      const source = rig['UpperArm' + side];
      const piece = source.clone(true);
      piece.visible = false;
      scene.add(piece);
      const panels = [];
      piece.traverse((node) => {
        if (node.name && node !== piece) panels.push([source.getObjectByName(node.name), node]);
      });
      const stump = new T.Group();
      rig.Chest.add(stump);
      stump.position.copy(source.position);
      spot(stump, dark, 0, -0.03, 0, 0.112, 0.095, 0.114);
      spot(stump, red, sign * 0.052, -0.073, 0, 0.075, 0.06, 0.092);
      spot(stump, bone, sign * 0.061, -0.112, 0.009, 0.022, 0.041, 0.023);
      for (let n = 0; n < 5; n++)
        spot(
          stump,
          n % 2 ? dark : red,
          sign * 0.028,
          -0.086,
          -0.075 + 0.035 * n,
          0.027,
          0.035 + 0.042 * Math.sin(0.7 + n) ** 2,
          0.03
        );
      spot(piece, dark, 0, 0, 0, 0.108, 0.065, 0.101);
      spot(piece, red, 0, 0.034, 0, 0.081, 0.044, 0.074);
      const elbow = piece.getObjectByName('Forearm' + side);
      return (p, time, enabled) => {
        const loss = p['lost' + side];
        source.visible = !loss;
        piece.visible = stump.visible = !!loss && enabled;
        if (!piece.visible) return;
        for (const [src, dst] of panels) if (src) dst.visible = src.visible;
        const [at, x, y, z, vx, vz] = loss;
        const t = Math.max(0, time - at),
          floor = 0.113;
        const flight = (1 + Math.sqrt(1 + 19.62 * Math.max(0, y - floor))) / 9.81;
        const air = Math.min(t, flight),
          settle = Math.max(0, t - flight);
        const drift = air + 0.19 * (1 - Math.exp(-settle * 5));
        const bounce = Math.max(0, Math.sin(17 * settle)) * 0.19 * Math.exp(-5 * settle);
        const px = x + (vx * 1.05 + sign * 0.33) * drift,
          pz = z + vz * 1.05 * drift;
        const py = Math.max(floor, y + air - 4.905 * air * air) + bounce;
        piece.position.set(px, py, pz);
        piece.rotation.set(
          -1.48 * Math.min(1, t / flight),
          Math.atan2(vx, vz) + sign * drift * 3.5,
          0,
          'YXZ'
        );
        elbow.rotation.set(0, 0, sign * (0.36 + Math.sin(11 * t) * 0.51 * Math.exp(-3 * settle)));
        const radius = 0.27 * (1 - Math.exp(-settle * 1.8));
        if (radius > 0) drop(px, 0.022, pz, radius, 0.012, radius * 0.76, 0x5a070c);
      };
    })
  );
  function spray([at, x, y, z, dx, dy, dz, amount], time) {
    const t = time - at;
    if (t < 0) return;
    for (let k = 0; k < Math.floor(38 * amount); k++) {
      const a = k * 2.39996,
        r = (0.28 + 0.34 * (k % 6)) * amount;
      const vy = 0.42 + dy * 0.46 + Math.sin(k * 29) * 1.78;
      const land = (vy + Math.sqrt(vy * vy + 19.62 * Math.max(0, y - 0.022))) / 9.81;
      const age = Math.min(t, land);
      const px = x + age * (dx + Math.cos(a) * r),
        pz = z + age * (dz + Math.sin(a) * r);
      const size = (0.009 + 0.0025 * (k % 7)) * (0.55 + amount * 0.72);
      if (t >= land) drop(px, 0.021, pz, size * 1.6, 0.006, size * 2.5, k % 2 ? 0x6e080d : 0x49090d);
      else drop(px, y + vy * t - 4.905 * t * t, pz, size, size * 1.38, size, k % 2 ? 0xcf1017 : 0x710017);
    }
  }
  let stains = [],
    trail = [],
    lastTime = -1,
    lastRound;
  return (g, enabled) => {
    if (g.time < lastTime || g.round !== lastRound || !enabled || g.scouting) {
      stains = [];
      trail = [];
    }
    lastTime = g.time;
    lastRound = g.round;
    droplets.count = 0;
    for (const [i, p] of g.p.entries()) {
      for (const arm of arms[i]) arm(p, g.time, enabled);
      if (!enabled || !p.splash) continue;
      const age = g.time - p.splash[0];
      if (age >= 0 && age < 1.6 && !stains.some((s) => s.i === i && s.hit[0] === p.splash[0])) {
        stains.push({ i, hit: p.splash });
        if (stains.length > 6) stains.shift();
      }
      if (p.bleed > 0.35 && !g.practice && age > 0.32) {
        const previous = trail.findLast((entry) => entry.i === i);
        if (!previous || g.time - previous.at > 0.38) {
          const size = 0.04 + Math.min(0.095, p.bleed * 0.018);
          trail.push({ i, at: g.time, x: p.x, z: p.z, size });
          if (trail.length > 22) trail.shift();
        }
      }
    }
    for (const { at, x, z, size } of trail) {
      const r = size * Math.min(1, (g.time - at) * 4);
      drop(x, 0.022, z, r, 0.006, r * 0.74, 0x570810);
    }
    for (const { hit } of stains) spray(hit, g.time);
    if (droplets.count) {
      droplets.instanceMatrix.needsUpdate = true;
      droplets.instanceColor.needsUpdate = true;
    }
  };
}
