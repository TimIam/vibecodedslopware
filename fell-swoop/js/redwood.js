import * as T from 'three';
import { makeRng, grassBladeTexture } from './world.js';
const TAU = Math.PI * 2,
  R = 2.26;

const rng = makeRng(871);
export function photo(name, n = 1, m = 1) {
  const map = new T.TextureLoader().load('assets/' + name + '.webp');
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping;
  map.repeat.set(n, m);
  map.anisotropy = 4;
  return map;
}
function radius(a, h) {
  const flute =
    Math.cos(11 * a + h * 0.36) * 0.53 +
    Math.sin(a * 19 - h * 0.23) * 0.27 +
    0.18 * Math.sin(a * 43 + h * 0.93);
  return R + 0.063 * flute + 0.48 * Math.exp(-h * 4.3) * (0.58 + 0.4 * Math.cos(a * 13)) - 0.024 * (h - 1);
}
// Only the band around the cut needs remeshing. Each radial column stores
// impact height and depth. The remainder of the stem stays on the GPU.
export function trunk(scene) {
  const width = 512,
    rows = 48;
  const tex = photo('bark', 5, 1),
    bark = new T.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 0.03, roughness: 1 });
  const cutMat = bark.clone();
  cutMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float chip; varying float depth;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ndepth=chip;');
    shader.fragmentShader =
      'varying float depth;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
   #include <map_fragment>
   float grain=sin(depth*280.0+vMapUv.y*155.0+10.0*diffuseColor.r);
   vec3 wood=vec3(.95,.5,.18)*(.85+.13*grain+.5*diffuseColor.g)*exp(-depth*3.7);
   diffuseColor.rgb=mix(diffuseColor.rgb,wood,smoothstep(.002,.027,depth));
   `
      );
  };
  const low = 0.38,
    hi = 2;
  function ring(y0, y1, n, mat) {
    const g = new T.CylinderGeometry(R, R, y1 - y0, width, n, true),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = ((i % (width + 1)) / width) * TAU,
        y = p.getY(i) + (y1 + y0) / 2,
        r = radius(a, y);
      p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r);
      g.attributes.uv.setY(i, y / 3.24);
    }
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return g;
  }
  ring(hi, 23, 18, bark);
  ring(-0.06, low, 10, bark);
  const band = ring(low, hi, rows, cutMat),
    p = band.attributes.position;
  const damage = new T.BufferAttribute(new Float32Array(p.count), 1);
  band.setAttribute('chip', damage);
  const cuts = new Float32Array(width * 2);
  function profile(a) {
    const i = ((Math.round((a / TAU) * width) % width) + width) % width;
    return [cuts[2 * i], cuts[2 * i + 1] || 1.14];
  }
  function refresh() {
    for (let i = 0; i < p.count; i++) {
      const k = i % (width + 1),
        a = (k / width) * TAU,
        y = p.getY(i),
        d = cuts[2 * (k % width)],
        cy = cuts[2 * (k % width) + 1];
      const jag = 0.013 * Math.sin(k * 47 + y * 23) + 0.007 * Math.sin(k * 12 + y * 173);
      const dist = (y - cy + jag) / (d * 0.52 + 0.055);
      const delta = d * Math.max(0, 1 - Math.abs(dist) ** 1.35);
      const r = radius(a, y) - delta;
      p.setX(i, Math.sin(a) * r);
      p.setZ(i, Math.cos(a) * r);
      damage.setX(i, delta);
    }
    damage.needsUpdate = p.needsUpdate = true;
    band.computeVertexNormals();
  }
  function notch(a, y, f, depth) {
    const extent = 0.065 + 0.38 * depth;
    for (let i = 0; i < width; i++) {
      const x = (i / width) * TAU - a,
        d = Math.abs(Math.atan2(Math.sin(x), Math.cos(x))) / extent;
      if (d >= 1) continue;
      const k = i * 2,
        old = cuts[k],
        w = (1 - d * d) ** 0.65;
      cuts[k] = Math.min(
        0.048 + 0.47 * depth,
        old + w * (0.008 + 0.006 * f) + Math.max(0, w * depth * 0.29 - old) * 0.46
      );
      cuts[k + 1] = old ? cuts[k + 1] + (y - cuts[k + 1]) * Math.min(0.17, (w * 0.018) / old) : y;
    }
    refresh();
  }
  return {
    profile,
    radius,
    notch,
    save: () => Array.from(cuts, (x) => Math.round(x * 1000)),
    restore(data) {
      cuts.fill(0);
      if (data?.length === cuts.length) cuts.set(data.map((x) => x / 1000));
      refresh();
    },
  };
}
export function forest(scene) {
  const ring = new T.CylinderGeometry(23, 23, 23, 96, 1, true);
  const backdrop = new T.Mesh(
    ring,
    new T.MeshBasicMaterial({ map: photo('sunrise', -2, 1), side: T.BackSide, toneMapped: false })
  );
  backdrop.position.y = 4.7;
  backdrop.rotation.y = 3.06;
  scene.add(backdrop);
  const loam = photo('loam', 9, 9);
  // Bake patches of canopy shade and root occlusion into the forest floor.
  const soil = new T.RingGeometry(0.01, 10, 192, 78);
  const positions = soil.attributes.position,
    shades = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      r = Math.hypot(x, y);
    const patch =
      Math.sin(2 * x + y + Math.cos(4 * y)) +
      Math.sin(3 * y + 0.5 * x) +
      Math.cos(x * 6 - y * 5) +
      Math.sin(12 * x + y * 5) * 0.51;
    const light =
      (0.43 + 0.69 * T.MathUtils.smoothstep(patch, -0.1, 1.8)) *
      (0.28 + 0.72 * T.MathUtils.smoothstep(r, 2.36, 3.03));
    shades.push(light * 0.92, light, light * 0.83);
    soil.attributes.uv.setXY(i, 0.5 + x / 20, 0.5 + y / 20);
  }
  soil.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
  const floor = new T.Mesh(
    soil,
    new T.MeshStandardMaterial({ map: loam, bumpMap: loam, bumpScale: 0.023, vertexColors: true })
  );
  floor.receiveShadow = true;
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const ambient = new T.HemisphereLight(0xd5e4ff, 0xc8a782, 1.45);
  scene.add(ambient);
  const sun = new T.DirectionalLight(0xffdf9d, 3.4);
  sun.position.set(-6, 7, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.1, far: 26 });
  sun.shadow.normalBias = 0.008;
  sun.shadow.bias = -0.00027;
  scene.add(sun);
  const rim = new T.DirectionalLight(0xffd485, 2.5);
  rim.position.set(-3, 3, -5);
  scene.add(rim);
  const pole = new T.CylinderGeometry(0.6, 1, 1, 11, 2, true);
  const forestBark = photo('bark', 1, 6),
    stems = new T.InstancedMesh(pole, new T.MeshStandardMaterial({ map: forestBark, color: 0x776557 }), 65);
  const tmp = new T.Object3D();
  for (let i = 0; i < 32; i++) {
    const a = rng() * TAU,
      r = 11 + rng() * 7,
      t = 0.14 + 0.38 * rng();
    tmp.position.set(Math.cos(a) * r, 7, Math.sin(a) * r);
    tmp.scale.set(t, 15, t);
    tmp.rotation.z = rng() * 0.08 - 0.04;
    tmp.updateMatrix();
    stems.setMatrixAt(i, tmp.matrix);
  }
  stems.count = 32;
  scene.add(stems);
  const leafMap = photo('bough');
  const leaves = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).translate(0.5, 0, 0),
    new T.MeshStandardMaterial({ map: leafMap, side: T.DoubleSide, alphaTest: 0.5 }),
    2400
  );
  const color = new T.Color();
  for (let i = 0; i < 400; i++) {
    const a = rng() * TAU,
      r = i < 26 ? 2.39 + 0.29 * rng() : 6.6 + rng() * 6;
    const len = i < 26 ? 0.09 + rng() * 0.2 : 0.28 + rng() * 0.89;
    for (let j = 0; j < 6; j++) {
      tmp.position.set(Math.sin(a) * r, 0.04, Math.cos(a) * r);
      tmp.rotation.set(rng() * 0.64, TAU * rng(), 0.23 + rng() * 0.88, 'YXZ');
      tmp.scale.set(len, len * 0.74, 1);
      tmp.updateMatrix();
      leaves.setMatrixAt(i * 6 + j, tmp.matrix);
      leaves.setColorAt(i * 6 + j, color.setRGB(0.84 + rng() * 0.7, 1.3 + rng() * 1.48, 0.54 + rng() * 0.6));
    }
  }
  leaves.receiveShadow = true;
  scene.add(leaves);
  const tufts = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).translate(0, 0.45, 0),
    new T.MeshStandardMaterial({ map: grassBladeTexture(rng), side: T.DoubleSide, alphaTest: 0.38 }),
    3900
  );
  for (let i = 0; i < tufts.count; i++) {
    const a = rng() * TAU,
      r = i < 320 ? 2.44 + rng() * 0.47 : 3.7 + 5.8 * rng(),
      k = (i < 320 ? 0.035 : 0.1) + rng() * (i < 320 ? 0.1 : 0.27);
    tmp.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    tmp.rotation.set(0.28 * rng(), rng() * TAU, rng() * 0.46 - 0.23, 'YXZ');
    tmp.scale.set(1.3 * k, k, 1);
    tmp.updateMatrix();
    tufts.setMatrixAt(i, tmp.matrix);
    tufts.setColorAt(i, color.setScalar(0.5 + rng() * 0.94));
  }
  tufts.receiveShadow = true;
  scene.add(tufts);
  const boulders = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 2),
    new T.MeshStandardMaterial({ map: loam, color: 0x888e71 }),
    190
  );
  for (let i = 0; i < 190; i++) {
    const r = i < 38 ? 2.5 + rng() * 0.28 : 6.9 + rng() * 5,
      a = rng() * TAU,
      k = i < 38 ? 0.03 + 0.085 * rng() : 0.06 + rng() * 0.4;
    tmp.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    tmp.scale.set(k, k * 0.8, k * 1.37);
    tmp.rotation.set(rng(), rng(), rng());
    tmp.updateMatrix();
    boulders.setMatrixAt(i, tmp.matrix);
  }
  boulders.receiveShadow = boulders.castShadow = true;
  scene.add(boulders);
  const points = [];
  for (let i = 0; i < 820; i++) points.push((rng() - 0.5) * 17, rng() * 6, (rng() - 0.5) * 17);
  const dust = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3)),
    new T.PointsMaterial({ size: 0.014, color: 0xffe99e, transparent: true, opacity: 0.56, depthWrite: false })
  );
  scene.add(dust);
  return dust;
}
