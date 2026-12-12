// Pit lane coordinates are metres. X points down the lane, Y up, Z towards the garage.
import * as T from '../vendor/three.module.min.js';
export { T };
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const pi = Math.PI,
  clamp = (a) => Math.max(0, Math.min(1, a));
export function ease(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}
export const black = '#101522',
  rubber = '#181a22',
  steel = '#a7b8cc',
  white = '#f7fafc',
  gold = '#ffb51c';
export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d');
}
export function tex(ctx) {
  const t = new T.CanvasTexture(ctx.canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function rounded() {
  const geo = new T.BoxGeometry(1, 1, 1, 6, 6, 6),
    { position: p, normal: n } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const a = v().fromBufferAttribute(p, i),
      b = a.clone().clampScalar(-0.34, 0.34);
    const d = a.sub(b).normalize();
    b.addScaledVector(d, 0.16);
    p.setXYZ(i, b.x, b.y, b.z);
    n.setXYZ(i, d.x, d.y, d.z);
  }
  return geo;
}
const shapes = {
  gem: new T.IcosahedronGeometry(.5, 1),
  shard: new T.IcosahedronGeometry(.5, 0),
  cone: new T.CylinderGeometry(.012,.5,1,7).toNonIndexed(),
  block: new T.BoxGeometry(),
  round: rounded(),
  ball: new T.SphereGeometry(0.5, 18, 12),
  rod: new T.CylinderGeometry(0.5, 0.5, 1, 10),
  disk: new T.CylinderGeometry(0.5, 0.5, 1, 36),
  hoop: new T.TorusGeometry(0.48, 0.02, 6, 48),
  thin: new T.TorusGeometry(0.49, 0.01, 5, 42),
  tyre: new T.LatheGeometry(
    [
      [0.245, -0.5],
      [0.318, -0.49],
      [0.35, -0.44],
      [0.362, -0.34],
      [0.362, 0.34],
      [0.35, 0.44],
      [0.318, 0.49],
      [0.245, 0.5],
      [0.245, -0.5],
    ].map(([x, y]) => new T.Vector2(x, y)),
    48,
  ),
  label: new T.PlaneGeometry(),
};
// Small shared environment map. Thin bands mimic the glare of pit lights
// sweeping over the nose, helmets and sidepods as the camera moves.
const panels = Array.from({ length: 6 }, (_, i) => {
  const g = canvas(128, 128);
  g.fillStyle = i === 2 ? '#35517d' : '#03081b';
  g.fillRect(0, 0, 128, 128);
  if (i !== 3) {
    g.fillStyle = '#93c2f5';
    g.fillRect(0, 30, 128, 9);
    g.fillStyle = 'white';
    for (let x = 0; x < 128; x += 32) g.fillRect(x, 49, 26, 5);
    g.fillRect(0, 65, 128, 2);
  }
  return g.canvas;
});
const reflections = new T.CubeTexture(panels);
reflections.needsUpdate = true;
reflections.colorSpace = T.SRGBColorSpace;
const mat = {
  facet: new T.MeshPhongMaterial({flatShading:true,specular:0x141111,shininess:10}),
  satin: new T.MeshPhongMaterial({ specular: 0x272831, shininess: 22 }),
  paint: new T.MeshPhongMaterial({
    specular: 0x929297,
    shininess: 50,
    envMap: reflections,
    combine: T.AddOperation,
    reflectivity: 0.32,
  }),
  cloth: new T.MeshPhongMaterial({ specular: 0x10121a, shininess: 8 }),
  glow: new T.MeshBasicMaterial(),
};
const shade = canvas(128, 128),
  fade = shade.createRadialGradient(64, 64, 0, 64, 64, 64);
fade.addColorStop(0, '#020614ec');
fade.addColorStop(0.55, '#02061496');
fade.addColorStop(1, '#02061400');
shade.fillStyle = fade;
shade.fillRect(0, 0, 128, 128);
mat.shadow = new T.MeshBasicMaterial({ map: tex(shade), transparent: true, depthWrite: false });
const labels = new Map();
function lettering(words) {
  if (labels.has(words)) return labels.get(words);
  const key = 'text' + labels.size,
    ctx = canvas(512, 128);
  ctx.fillStyle = 'white';
  ctx.textAlign = 'center';
  ctx.font = 'italic 1000 108px Arial';
  ctx.translate(256, 105);
  ctx.scale(475 / ctx.measureText(words).width, 1);
  ctx.fillText(words, 0, 0);
  mat[key] = new T.MeshBasicMaterial({
    map: tex(ctx),
    alphaTest: 0.34,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  labels.set(words, key);
  return key;
}
// All matching parts, including articulated ones, share one draw call.
export class Stage {
  constructor(scene) {
    this.scene = scene;
    this.batches = new Map();
    this.base = new T.Matrix4();
  }
  local(x, y, z, yaw, roll, fn) {
    const parent = this.base;
    this.base = parent
      .clone()
      .multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(0, yaw, roll, 'YXZ')).setPosition(x, y, z));
    fn();
    this.base = parent;
  }
  part(id, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, m = 'satin') {
    const key = id + m;
    let b = this.batches.get(key);
    if (!b) {
      const mesh = new T.InstancedMesh(shapes[id], mat[m], id === 'label' ? 96 : 768);
      mesh.frustumCulled = false;
      mesh.castShadow = id !== 'label' && m !== 'glow';
      mesh.receiveShadow = mesh.castShadow;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.scene.add(mesh);
      b = { mesh, n: 0 };
      this.batches.set(key, b);
    }
    // Dense stands of heather can fill the first buffer. Preserve the current
    // frame when growing because earlier instances have already been written.
    if (b.n === b.mesh.instanceMatrix.count) {
      const old=b.mesh;
      const mesh=new T.InstancedMesh(old.geometry,old.material,b.n*2);
      mesh.instanceMatrix.array.set(old.instanceMatrix.array);
      mesh.setColorAt(0,new T.Color());
      mesh.instanceColor.array.set(old.instanceColor.array);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled=false;
      mesh.castShadow=old.castShadow;mesh.receiveShadow=old.receiveShadow;
      this.scene.remove(old);old.dispose();
      this.scene.add(mesh);b.mesh=mesh;
    }
    const a = new T.Matrix4();
    if (rx?.isQuaternion) a.makeRotationFromQuaternion(rx);
    else if (rx || ry || rz) a.makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
    a.scale(v(w, h, d))
      .setPosition(x, y, z)
      .premultiply(this.base);
    b.mesh.setMatrixAt(b.n, a);
    b.mesh.setColorAt(b.n++, new T.Color(c));
  }
  box(...a) {
    this.part('block', ...a);
  }
  soft(...a) {
    this.part('round', ...a);
  }
  ball(...a) {
    this.part('ball', ...a);
  }
  link(a, b, d, c, m = 'satin', shape = 'rod', width = d) {
    const delta = b.clone().sub(a),
      len = delta.length(),
      p = a.clone().lerp(b, 0.5);
    this.part(
      shape,
      c,
      p.x,
      p.y,
      p.z,
      d,
      len,
      width,
      new T.Quaternion().setFromUnitVectors(v(0, 1, 0), delta.normalize()),
      0,
      0,
      m,
    );
  }
  ao(x, z, w, h) {
    this.part('label', white, x, 0.013, z, w, h, 1, -pi / 2, 0, 0, 'shadow');
  }
  text(words, c, x, y, z, w, h, rx = 0, ry = 0, rz = 0) {
    this.part('label', c, x, y, z, w, h, 1, rx, ry, rz, lettering(words));
  }
  finish() {
    for (const b of this.batches.values()) {
      b.mesh.count = b.n;
      b.mesh.visible = b.n > 0;
      b.mesh.instanceMatrix.needsUpdate = true;
      b.mesh.instanceColor.needsUpdate = true;
      b.n = 0;
    }
  }
}
// Smooth, tapered cross sections for the monocoque and sidepods.
export function loft(id, sections) {
  const p = [],
    idx = [],
    N = 32,
    curve = (a) => Math.sign(a) * Math.pow(Math.abs(a), 0.63);
  sections.forEach(([x, y, z, h, w], i) => {
    for (let j = 0; j < N; j++) {
      const a = (j * 2 * pi) / N;
      p.push(x, y + h * curve(Math.cos(a)), z + w * curve(Math.sin(a)));
      if (i) {
        const k = i * N + j,
          l = i * N + ((j + 1) % N);
        idx.push(k - N, l - N, k, l - N, l, k);
      }
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  shapes[id] = geo;
}
