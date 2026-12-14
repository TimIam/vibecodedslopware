import * as T from 'three';
import { forest, trunk, photo } from './redwood.js';
import { plaidTexture, softDotTexture } from './world.js';
import { Faller } from './faller.js';
import { Arms } from './arms.js';
import { Fx } from './fx.js';
import { sequoia } from './grove.js';
import { model, handSaw, wear, mechanize } from './tools.js';

const v = (...a) => new T.Vector3(...a),
  clamp = T.MathUtils.clamp,
  pi = Math.PI;
const focusY = (h) => 1.18 + h * 0.72;
export function buildStand(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(50, 1, 0.025, 120);
  const land = new T.Group();
  scene.add(land);
  const dust = forest(land),
    wood = trunk(land),
    fx = new Fx(scene, softDotTexture()),
    arms = new Arms(scene, plaidTexture());
  const far = new T.Scene(),
    over = new T.PerspectiveCamera(38, 1, 1, 1500);
  over.position.z = 704;
  const sky = photo('valley');
  far.background = sky;
  const sun = new T.DirectionalLight(0xffe2bd, 3.5);
  sun.position.set(-3, 4, 2);
  far.add(sun, new T.HemisphereLight(0xffefda, 0xbfbf88, 1.3));
  let tree,
    fig,
    tool,
    machine,
    loaded = -1,
    rotation = 0,
    offset = 0,
    kick = 0,
    stamp = 0;
  function shadow(parent, w, h, opacity) {
    const plane = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        map: softDotTexture(),
        transparent: true,
        color: 0x140d05,
        opacity,
        depthWrite: false,
      })
    );
    plane.rotation.x = -pi / 2;
    parent.add(plane);
    return plane;
  }
  const contact = shadow(scene, 1.36, 0.96, 0.9);
  const distant = shadow(far, 130, 11, 0.85);
  distant.rotation.x = 0;
  distant.position.set(-16, -216, 0);
  const torso = {},
    q = new T.Quaternion(),
    mx = new T.Matrix4();
  const objects = new Map();
  model('faller').then((obj) => {
    fig = new Faller(obj);
    scene.add(fig.root);
  });
  function resize(w, h) {
    const ratio = w / h;
    camera.aspect = over.aspect = ratio;
    over.updateProjectionMatrix();
    sky.repeat.set(Math.min(1, ratio / 1.5), 1);
    sky.offset.set((1 - sky.repeat.x) / 2, (1 - sky.repeat.y) / 2);
    renderer.setPixelRatio(Math.min(1.6, devicePixelRatio, Math.sqrt(1900000 / (w * h))));
    renderer.setSize(w, h, false);
  }
  async function select(i) {
    const token = ++stamp;
    if (tool) scene.remove(tool);
    loaded = -1;
    tool = null;
    machine = null;
    if (!i) return;
    if (!objects.has(i)) {
      const obj = i === 3 ? handSaw() : await model(i <= 2 ? 'axe' : i < 6 ? 'chainsaw' : 'harvester');
      obj.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        if (o.material.metalness > 0.5) o.material.metalness = 0.28;
        if (i === 2 && o.material.name === 'ForgedSteel') o.material.color.set(0xb42b10);
        if (i === 5 && o.material.name === 'SawOrange') o.material.color.set(0xe82812);
      });
      const rig = i >= 6 ? mechanize(obj, i) : null;
      obj.traverse(wear);
      objects.set(i, { obj, rig });
    }
    if (token !== stamp) return;
    ({ obj: tool, rig: machine } = objects.get(i));
    loaded = i;
    scene.add(tool);
  }
  function impact(height, side, tier, power, progress, auto = false) {
    const a = rotation,
      y = focusY(height);
    wood.notch(a, y, power, progress);
    const point = v(0, y, wood.radius(a, y) - wood.profile(a)[0] * 0.7 + 0.045);
    fx.woodChips(
      point,
      v(-side * 0.48, 0.25, 0.68),
      auto ? 6 : Math.floor(7 + power * 5 + tier),
      auto ? 1.3 : 1.5 + power * 0.42
    );
    fx.puff(point, 3, 0.18, 0xffdeb4, 0.16, 0.23, 0.47);
    if (!auto) kick = power;
  }
  function pose(dt, tier, m, z, first, walking, t) {
    const f = 1 - clamp((Math.abs(m.x) - 0.08) / 0.72, 0, 1),
      sy = focusY(m.y);
    const s = m.grip,
      reach = tier === 0 ? 0.64 : tier === 1 ? 0.85 : 1.02,
      base = z + reach + offset;
    const breath = 0.009 * Math.sin(t * 2.7);
    const H = [v(-0.222, 1.27 + breath, base - 0.35), v(0.222, 1.27 - breath, base - 0.35)];
    q.identity();
    if (tier === 0) {
      for (let j = 0; j < 2; j++) {
        const sign = j ? 1 : -1,
          weight = (1 + sign * m.blend) / 2;
        H[j].y += 0.06 * f;
        H[j].lerp(
          v(
            sign * (0.038 + 0.24 * (1 - f)) + 0.1 * m.x,
            sy + 0.16 * (1 - f) + 0.09 * Math.sin(f * pi),
            base - 0.28 - f * (reach - 0.3 + offset)
          ),
          weight
        );
      }
    } else if (tool && loaded === tier && tier < 6) {
      const axe = tier <= 2;
      const scale = tier === 1 ? 0.72 : tier === 2 ? 1 : tier === 5 ? 1.09 : 0.97;
      tool.scale.setScalar(scale);
      if (axe) {
        // Local Y runs along the handle. Local X points into the cut.
        const shaft = v(
          -s * 0.53 * f + 0.57 * m.x,
          0.89 * (1 - f) + 0.14 + m.y * 0.32,
          -0.36 - 0.54 * f
        ).normalize();
        const edge = v(-s * 0.96, -0.19, -0.41 - f).normalize();
        const normal = v().crossVectors(edge, shaft).normalize();
        edge.crossVectors(shaft, normal);
        q.setFromRotationMatrix(mx.makeBasis(edge, shaft, normal));
        const butt = v(s * 0.105 + 0.17 * m.x, 1.04 + 0.2 * m.y + breath, base - 0.33);
        const anchor = v(0.15, 0.858, 0).multiplyScalar(scale).applyQuaternion(q);
        const planted = v(0, sy, z - 0.032).sub(anchor);
        tool.position.lerpVectors(butt, planted, f * f);
        tool.quaternion.copy(q);
        for (let j = 0; j < 2; j++) {
          const high = s > 0 === (j === 1);
          H[j]
            .set(0, high ? 0.415 - 0.14 * f : 0.105, 0)
            .multiplyScalar(scale)
            .applyQuaternion(q)
            .add(tool.position);
        }
      } else {
        const hand = tier === 3;
        tool.rotation.set(
          hand ? 0 : Math.sin(t * 77) * 0.016 * f,
          pi / 2 - 0.43 * m.x,
          0.16 * (1 - f) + m.y * 0.28,
          'YXZ'
        );
        tool.position.set(0.13 + 0.26 * m.x, sy + 0.048, base - 0.29 - f * 0.13);
        q.copy(tool.quaternion);
        H[1]
          .copy(
            v(hand ? -0.2 : -0.046, -0.024, 0)
              .multiplyScalar(scale)
              .applyQuaternion(q)
          )
          .add(tool.position);
        H[0].copy(
          hand ? v(-0.19, 1.23, base - 0.29) : v(0.21, 0.074, -0.094).applyQuaternion(q).add(tool.position)
        );
      }
    }
    const shoulders = [v(-0.19, 1.4, base), v(0.19, 1.4, base)];
    const poles = [v(-0.72, -0.72, 0.2), v(0.72, -0.72, 0.2)];
    arms.setVisible(first || !fig);
    if (first || !fig) arms.update(shoulders, H, poles, q, camera.position);
    if (!fig) return;
    fig.root.visible = !first;
    if (first) return;
    fig.root.position.set(0.038 * m.x, 0, base);
    fig.root.rotation.y = pi / 2;
    fig.rest();
    if (walking) {
      fig.speed = 1.6;
      fig.walk(dt);
    } else fig.chopStance(1.4 - 0.065 * f, -0.67 * m.x + 0.22 * f * m.blend, 0.17 + 0.22 * f, 0.054 * m.x);
    fig.root.updateMatrixWorld(true);
    if (!walking)
      fig.plantFeet(
        ['R', 'L'].map((side, j) => {
          const at = v(j ? -0.22 : 0.22, fig.ankleY, base + (j ? -0.145 : 0.13));
          return [side, at, at.clone().add(v(0, 0.5, -0.8))];
        })
      );
    fig.torso(torso);
    for (let i = 0; i < 2; i++) fig.reach(i ? 'R' : 'L', H[i], poles[i].add(torso.c), torso);
    fig.look(v(0, sy, z));
    fig.tick(dt);
  }
  function draw(dt, t, { tier, m, wide, first, fall, keys, reduced }) {
    if (wide) {
      if (!tree) {
        tree = sequoia();
        far.add(tree.root);
        tree.root.position.y = -216;
        tree.root.scale.y = 1.06;
      }
      const down = tree.update(t, fall, reduced);
      renderer.render(far, over);
      return { down };
    }
    const turn = +!!keys.KeyD - +!!keys.KeyA,
      step = +!!keys.KeyS - +!!keys.KeyW;
    rotation += turn * dt * 0.61;
    land.rotation.y = -rotation;
    offset = clamp(offset + step * dt * 0.85, -0.045, 0.145);
    dust.position.y = reduced ? 0 : Math.sin(t * 0.28) * 0.26;
    const y = focusY(m.y),
      z = wood.radius(rotation, y) - wood.profile(rotation)[0] * 0.83;
    const small = camera.aspect < 1.18,
      heavy = tier >= 6;
    contact.visible = !heavy;
    contact.position.set(0.03, 0.005, z + offset + (tier === 0 ? 0.64 : tier === 1 ? 0.85 : 1.02));
    const j = reduced ? 0 : kick * 0.008 * Math.cos(t * 90);
    kick *= Math.exp(-20 * dt);
    camera.fov = heavy ? 50 : first ? 82 : small ? 56 : 47;
    camera.updateProjectionMatrix();
    if (heavy) {
      arms.setVisible(false);
      if (fig) fig.root.visible = false;
      const f = m.pulse;
      camera.position.set(small ? -4.1 : -3.1, 2.4 + j, small ? 8.4 : 6.5);
      camera.lookAt(1.35, 1.32, 2.93);
      if (machine && tool) {
        const k = [0.34, 0.38, 0.4][tier - 6];
        tool.scale.setScalar(k);
        tool.rotation.y = -1.9;
        tool.position.set(6.1 * k, 0, z + 2.8 * k);
        machine(t, f);
      }
    } else {
      const gap = tier === 0 ? 0.64 : tier === 1 ? 0.85 : 1.02;
      if (first) camera.position.set(j, 1.61 + j, z + gap + offset + 0.06);
      else camera.position.set((small ? 2.5 : 3.4) + j, 1.86 + j, z + (small ? 3.44 : 3.27));
      camera.lookAt(first ? 0 : 0.06, first ? 1.22 : 1.07, first ? z : z - 0.71);
      pose(dt, tier, m, z, first, !!turn || !!step, t);
    }
    fx.update(dt);
    renderer.render(scene, camera);
    const pos = v(0, y, z).project(camera);
    return { x: 0.5 + pos.x * 0.5, y: 0.5 - pos.y * 0.5 };
  }
  return {
    resize,
    select,
    impact,
    draw,
    wood,
    get angle() {
      return rotation;
    },
    set angle(a) {
      rotation = Number.isFinite(a) ? a : 0;
    },
    reset() {
      rotation = offset = 0;
      wood.restore();
      fx.clear();
    },
  };
}
