import * as T from './three.js';
import { sequoia } from './grove.js';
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
// Project the photographed skin onto tapered wrist and knuckle profiles.
// Extend the cuff below the camera for the straight part of the stroke.
function arm(right, map) {
  const profile = right
    ? [
        [0, 1070, 50],
        [155, 1070, 165],
        [290, 1080, 218],
        [435, 1115, 209],
        [555, 1218, 182],
        [675, 1300, 193],
        [832, 1384, 224],
        [1024, 1464, 272],
      ]
    : [
        [0, 454, 80],
        [255, 470, 114],
        [380, 450, 189],
        [500, 429, 229],
        [610, 315, 185],
        [730, 216, 188],
        [874, 115, 240],
        [1024, 52, 281],
      ];
  const geo = new T.PlaneGeometry(1, 1, 48, 68),
    pos = geo.attributes.position,
    uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = uv.getX(i) * 768 + (right ? 768 : 0),
      y = (1 - uv.getY(i)) * 1610;
    let k = 1;
    while (k < profile.length - 1 && profile[k][0] < y) k++;
    const a = profile[k - 1],
      b = profile[k],
      t = Math.min(1, (y - a[0]) / (b[0] - a[0]));
    const dx = (x - (a[1] + (b[1] - a[1]) * t)) / (a[2] + (b[2] - a[2]) * t);
    const z = (Math.sqrt(Math.max(0, 1 - dx * dx)) - 0.72) * 130 + Math.max(-95, (y - 640) * 0.24);
    const refX = right ? 1080 : 445,
      refY = right ? 280 : 396;
    pos.setXYZ(i, x - refX, refY - y, z);
    // Repeat a mirrored section of flannel as the sleeve extends past the wrist.
    const cloth = 1 - Math.abs(((y - 1024) % 268) / 134 - 1);
    uv.setXY(i, x / 1536, y < 1024 ? 1 - y / 1024 : 0.004 + cloth * 0.13);
  }
  return new T.Mesh(geo, new T.MeshBasicMaterial({ map, alphaTest: 0.75, side: T.DoubleSide }));
}
// Variation in the finish keeps flat painted parts from reading as solid blocks.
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
  let previous = 0;
  return (t, f) => {
    b1.rotation.x = -1.18 + f * 0.21;
    b2.rotation.x = 1.25 - f * 0.44;
    head.rotation.x = -b1.rotation.x - b2.rotation.x - f * 0.09;
    disc.rotation.y += Math.min(0.1, t - previous) * (1.8 + 15.2 * f);
    previous = t;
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
export function buildRig(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  });
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(38, 1, 0.1, 12000),
    light = new T.DirectionalLight(0xffdfad, 3.35);
  light.position.set(-4, 6, 2);
  const sun = new T.DirectionalLight(0xffda88, 4);
  sun.position.set(-4, 3, -2);
  scene.add(new T.HemisphereLight(0xf2fffa, 0x99705a, 1.66), light, sun);
  const arms = new T.Group();
  const skin = new T.TextureLoader().load('assets/arms.webp');
  skin.colorSpace = T.SRGBColorSpace;
  arms.add(arm(false, skin), arm(true, skin));
  const grip = arms.children[1].clone();
  scene.add(grip);
  const equipment = [arms],
    animate = [];
  let grove,
    active,
    watermark = 0,
    w,
    h;
  async function load(i) {
    if (equipment[i]) return;
    const group = new T.Group();
    const obj = i === 3 ? handSaw() : await model(i <= 2 ? 'axe' : i < 6 ? 'chainsaw' : 'harvester');
    group.add(obj);
    obj.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.metalness > 0.5) o.material.metalness = 0.32;
      if (i === 2 && o.material.name === 'ForgedSteel') o.material.color.set(0xbd2b15);
      if (i === 5 && o.material.name === 'SawOrange') o.material.color.set(0xc52e10);
    });
    if (i >= 6) animate[i] = mechanize(obj, i);
    obj.traverse(wear);
    equipment[i] = group;
  }
  function select(i) {
    const version = ++watermark;
    load(i)
      .then(() => {
        if (version !== watermark) return;
        if (active) scene.remove(active);
        scene.add((active = equipment[i]));
      })
      .catch((e) => console.warn('Model unavailable', e));
  }
  return {
    select,
    resize(width, height) {
      w = width;
      h = height;
      cam.aspect = w / h;
      cam.position.z = (h * 0.5) / Math.tan((19 * pi) / 180);
      cam.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      renderer.setPixelRatio(Math.min(1.65, devicePixelRatio, Math.sqrt(2260000 / (w * h))));
    },
    render(t, frame) {
      const { wide, fall, tier, stroke, right, reduced, hands } = frame;
      let landed = false;
      if (active) active.visible = !wide;
      grip.visible = false;
      if (grove) grove.root.visible = wide;
      if (wide) {
        if (!grove) {
          grove = sequoia();
          scene.add(grove.root);
          shadow(grove.root, 90, 39, -2);
        }
        grove.root.scale.setScalar(h * 0.00206);
        grove.root.position.set(0, -h * 0.372, 0);
        landed = grove.update(t, fall, reduced);
      } else if (active && active === equipment[tier]) {
        const amplitude = reduced ? 0.12 : 1;
        const f = stroke * amplitude,
          lift = frame.lift * amplitude,
          arc = frame.arc * amplitude,
          bite = frame.bite * amplitude;
        const unit = Math.min(h, w * 1.09),
          sway = reduced ? 0 : Math.sin(t * 2.8) * 0.003 * h;
        if (!tier) {
          arms.children.forEach((mesh, i) => {
            const sign = i ? 1 : -1,
              activeHand = right === !!i;
            const p = hands[i] * amplitude;
            const guard = hands[1 - i] * amplitude;
            const wind = activeHand ? lift : 0,
              reach = activeHand ? arc : 0;
            const share = stroke ? p / stroke : 0;
            const a = Math.min(h * 0.00043, w * 0.00059);
            const x = sign * Math.min(w * 0.269, h * 0.365),
              y = (i ? -0.227 : -0.251) * h + sway * sign;
            const z = unit * (wind * 0.054 - p * 0.23 - guard * 0.035);
            const depth = 1 - z / cam.position.z;
            mesh.position.set(
              (x * (1 - p) +
                frame.dx * w * share +
                sign * unit * (0.024 * p + 0.022 * wind - 0.024 * reach + 0.014 * guard)) *
                depth,
              (y * (1 - p) +
                frame.dy * h * share +
                unit * (-0.017 * p - 0.03 * wind + 0.026 * reach + 0.043 * guard)) *
                depth,
              z
            );
            mesh.rotation.set(-p * 0.17, -sign * p * 0.24, sign * (p * 0.34 - 0.12 * wind - 0.09 * guard));
            mesh.scale.setScalar(a);
          });
        } else if (tier < 6) {
          const axe = tier < 3,
            saw = tier === 3;
          const scale = unit * (axe ? (tier === 1 ? 0.85 : 0.95) : saw ? 0.62 : tier === 4 ? 0.72 : 0.79);
          const jitter = tier >= 4 && !reduced ? Math.sin(t * 76) * 0.0018 * unit * (1 + 2 * f) : 0;
          active.scale.setScalar(scale);
          // Roll the edge into the cut, then lever the handle down to free it.
          // A hand saw travels along the bar. Powered saws pivot into the wood.
          if (axe) {
            active.rotation.set(
              -0.26 + 0.14 * lift - 0.38 * f - 0.1 * arc,
              -0.37 + 0.17 * lift - 0.39 * f,
              0.36 - 0.46 * lift + 0.59 * f + 0.14 * arc + 0.068 * bite,
              'YXZ'
            );
          } else {
            active.rotation.set(
              -0.05 * f,
              0.32 + 0.18 * f,
              saw ? -0.53 + 0.05 * f : -0.68 + 0.28 * f + 0.04 * bite
            );
          }
          active.children[0].rotation.y = pi;
          const anchor = V(axe ? -0.145 : saw ? -0.72 : -0.74, axe ? 0.858 : saw ? -0.05 : -0.052, 0)
            .multiplyScalar(scale)
            .applyQuaternion(active.quaternion);
          const startX = axe ? Math.min(0.18 * w, 0.26 * h) : Math.min(0.112 * w, 0.16 * h),
            startY = (axe ? 0.045 : saw ? -0.07 : 0) * h;
          const z = -0.08 * h + unit * (0.064 * lift - (axe ? 0.2 : 0.12) * f);
          const depth = 1 - z / cam.position.z;
          // Solve backwards from the projected cutting edge, including perspective,
          // so the head and splinters coincide on off-centre bonus hits as well.
          const x =
            startX * (1 - f) + frame.dx * w * amplitude + (axe ? (0.095 * lift - 0.025 * arc) * unit : 0);
          const y =
            startY * (1 - f) +
            frame.dy * h * amplitude +
            (axe ? (0.143 * lift + 0.038 * arc) * unit : 0) +
            sway * (1 - f) +
            jitter;
          active.position.set(x * depth, y * depth, z).sub(anchor);
          grip.visible = true;
          const hand = axe ? V(0.018, 0.37, 0.1) : saw ? V(0.189, 0.005, 0.13) : V(0.051, -0.019, 0.076);
          grip.position
            .copy(hand.multiplyScalar(scale).applyQuaternion(active.quaternion))
            .add(active.position);
          grip.rotation.set(
            -0.02 - f * 0.1,
            -0.15 - 0.09 * f,
            axe ? 0.32 + 0.3 * f - 0.17 * lift : 0.17 + f * 0.08
          );
          grip.scale.setScalar(scale * (axe ? 0.00039 : saw ? 0.00055 : 0.00039));
        } else {
          const scale = h * (tier === 6 ? 0.062 : tier === 7 ? 0.066 : 0.071);
          active.scale.setScalar(scale);
          active.rotation.y = -2.14;
          // The boom feeds the cutter. Keep the wheels planted throughout a pass.
          active.position.set(5.66 * scale, -h * 0.391, 0);
          animate[tier](t, f);
        }
      }
      renderer.render(scene, cam);
      return landed;
    },
  };
}
