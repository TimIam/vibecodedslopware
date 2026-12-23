// The floor plan and the machines. All cabinets together are a dozen draw calls: black parts, trim and
// buttons are instanced, and every marquee, side panel and screen lives in one of three atlases.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ZONES } from './games.js';
import { canvas, texture, loadImage, drawMarquee, drawSide, drawCard, pressStart, hueOf, hash, softDot } from './art.js';

const PITCH = 0.96;          // cabinet spacing along a row
const PASSAGE = 2.3;         // cross passage between zones
const FIRST_Z = -2.2;
const ROW_X = [3.25, 4.43, 7.6];  // distance from the centre line: aisle row, back-to-back row, wall row
const TURN = 0.36;                // every machine is turned a little toward the door, so its screen shows from there
export const HALF_WIDTH = 8.35;

// ---------------------------------------------------------------- floor plan

export function layout(games) {
  const zones = ZONES.map((z) => ({ ...z, games: games.filter((g) => g.zone === z.id) })).filter((z) => z.games.length);
  const length = [0, 0];
  const machines = [];
  const blocks = [];
  for (const zone of zones) {
    const side = length[0] <= length[1] ? 0 : 1;
    const sign = side === 0 ? -1 : 1;
    const depth = Math.ceil(zone.games.length / 3);
    const z0 = FIRST_Z - length[side];
    Object.assign(zone, { side, sign, z0, z1: z0 - depth * PITCH, x: sign * 4.9 });
    zone.games.forEach((game, i) => {
      const row = Math.floor(i / depth), k = i % depth;
      const facing = row === 1 ? sign : -sign; // +1 faces +x
      const x = sign * ROW_X[row];
      const inRow = Math.min(depth, zone.games.length - row * depth);
      const z = z0 - (k + 0.5) * PITCH * (depth / inRow);
      const yaw = facing * (Math.PI / 2 - TURN);
      machines.push({
        game, zone, index: machines.length, x, z, facing, yaw,
        front: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)),
        inverse: new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z).invert(), // for aiming at it
        glow: new THREE.Color().setHSL(hueOf(game.slug) / 360, 0.85, 0.5), // until its screenshot arrives
      });
    });
    // What the walker bumps into: one rectangle for each stretch of row.
    for (let row = 0; row < 3; row++) {
      const count = Math.min(depth, zone.games.length - row * depth);
      if (count <= 0) continue;
      const x = sign * ROW_X[row];
      for (let k = 0; k < count; k++) {
        const z = z0 - (k + 0.5) * PITCH * (depth / count);
        blocks.push({ x0: x - 0.57, x1: x + 0.57, z0: z - PITCH / 2, z1: z + PITCH / 2 });
      }
    }
    length[side] += depth * PITCH + PASSAGE;
  }
  const endZ = FIRST_Z - Math.max(...length) + PASSAGE - 4.6;
  return { zones, machines, blocks, endZ, startZ: 4.2 };
}

// ---------------------------------------------------------------- cabinet parts (local space: front is +z)

// Side silhouette as [z, y].
const PROFILE = [[-0.45, 0], [0.35, 0], [0.35, 0.86], [0.46, 0.98], [0.455, 1.02], [0.16, 1.14], [0.02, 1.72], [0.23, 1.79], [0.25, 2.03], [-0.45, 2.03]];
const DECK = { z0: 0.455, y0: 1.02, z1: 0.16, y1: 1.14 };
const SCREEN = { z0: 0.16, y0: 1.14, z1: 0.02, y1: 1.72, w: 0.66, h: 0.495 };
export const SCREEN_CENTER = new THREE.Vector3(0, 1.43, 0.095);
export const HITBOX = new THREE.Box3(new THREE.Vector3(-0.4, 0, -0.45), new THREE.Vector3(0.4, 2.05, 0.47));

const shape = () => new THREE.Shape(PROFILE.map(([z, y]) => new THREE.Vector2(z, y)));
const box = (w, h, d, x, y, z, r = 0) => {
  const g = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  return g.translate(x, y, z);
};
const flat = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);

// A quad spanning two [z, y] edge points at the given width, pushed out along its normal.
function panel(w, z0, y0, z1, y1, lift = 0, uv = [0, 0, 1, 1]) {
  const dz = z1 - z0, dy = y1 - y0, len = Math.hypot(dz, dy);
  const nz = dy / len, ny = -dz / len;
  const p = [[-w / 2, y0, z0], [w / 2, y0, z0], [w / 2, y1, z1], [-w / 2, y1, z1]].map(([x, y, z]) => [x, y + ny * lift, z + nz * lift]);
  const [u, v, uw, vh] = uv;
  const t = [[u, v], [u + uw, v], [u + uw, v + vh], [u, v + vh]];
  const order = [0, 1, 2, 0, 2, 3];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => p[i]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((i) => t[i]), 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(() => [0, ny, nz]), 3));
  return g;
}

function bodyGeometry() {
  const side = () => new THREE.ExtrudeGeometry(shape(), { depth: 0.026, bevelEnabled: false }).rotateY(-Math.PI / 2);
  const deck = new THREE.Shape([[0.34, 0.86], [0.46, 0.98], [0.455, 1.02], [0.16, 1.14], [0.14, 0.86]].map(([z, y]) => new THREE.Vector2(z, y)));
  return flat([
    side().translate(0.39, 0, 0),
    side().translate(-0.364, 0, 0),
    box(0.73, 2.0, 0.03, 0, 1.0, -0.43),
    box(0.73, 0.03, 0.68, 0, 2.005, -0.09),
    box(0.73, 0.84, 0.03, 0, 0.43, 0.325),
    box(0.73, 0.09, 0.05, 0, 0.045, 0.345),
    new THREE.ExtrudeGeometry(deck, { depth: 0.73, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.365, 0, 0),
    panel(0.73, SCREEN.z0, SCREEN.y0, SCREEN.z1, SCREEN.y1),
    panel(0.73, 0.02, 1.72, 0.23, 1.79),
  ]);
}

// Position on the control deck: u across (-.5...5), v from front to back (0..1).
function onDeck(u, v, lift) {
  const dz = DECK.z1 - DECK.z0, dy = DECK.y1 - DECK.y0, len = Math.hypot(dz, dy);
  const nz = dy / len, ny = -dz / len;
  return [u * 0.73, DECK.y0 + dy * v + ny * lift, DECK.z0 + dz * v + nz * lift];
}
const tilt = Math.atan2(DECK.y1 - DECK.y0, DECK.z0 - DECK.z1);
const cylinder = (rt, rb, h, at, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg).rotateX(tilt).translate(...at);

function metalGeometry() {
  return flat([
    box(0.3, 0.34, 0.016, 0, 0.47, 0.346, 0.006),
    box(0.11, 0.1, 0.014, -0.066, 0.53, 0.356, 0.005),
    box(0.11, 0.1, 0.014, 0.066, 0.53, 0.356, 0.005),
    box(0.24, 0.07, 0.014, 0, 0.36, 0.356, 0.004),
    cylinder(0.046, 0.052, 0.008, onDeck(-0.24, 0.46, 0.004), 20),
    cylinder(0.008, 0.008, 0.075, onDeck(-0.24, 0.46, 0.04), 10),
    ...buttonSpots().map((at) => cylinder(0.029, 0.031, 0.008, onDeck(at[0], at[1], 0.004))),
    cylinder(0.012, 0.012, 0.01, [0, 0, 0], 8).rotateX(Math.PI / 2 - tilt).translate(0.12, 0.42, 0.355),
  ]);
}
function buttonSpots() {
  return [[0.02, 0.34], [0.14, 0.42], [0.26, 0.45], [0.04, 0.68], [0.16, 0.76], [0.28, 0.79]];
}
function buttonGeometry() {
  const knob = new THREE.SphereGeometry(0.033, 18, 12).translate(...onDeck(-0.24, 0.46, 0.085));
  return flat([knob, ...buttonSpots().map(([u, v]) => cylinder(0.021, 0.023, 0.022, onDeck(u, v, 0.016)))]);
}
function trimGeometry() {
  const pts = PROFILE.slice(1).map(([z, y]) => [z, Math.max(y, 0.03)]);
  const tubes = [];
  for (const x of [-0.377, 0.377]) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = new THREE.Vector3(x, pts[i][1], pts[i][0]), b = new THREE.Vector3(x, pts[i + 1][1], pts[i + 1][0]);
      tubes.push(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.011, 6));
      tubes.push(new THREE.SphereGeometry(0.011, 6, 4).translate(b.x, b.y, b.z));
    }
  }
  tubes.push(box(0.73, 0.012, 0.012, 0, 1.79, 0.235), box(0.73, 0.012, 0.012, 0, 2.025, 0.25), box(0.73, 0.012, 0.012, 0, 0.985, 0.462));
  return flat(tubes);
}
function slotGeometry() {
  return flat([box(0.009, 0.045, 0.004, -0.066, 0.53, 0.365), box(0.009, 0.045, 0.004, 0.066, 0.53, 0.365)]);
}

// Both decorated side panels of one cabinet, mapped to one atlas cell.
function sideGeometry([u0, v0, uw, vh]) {
  const pts = PROFILE.map(([z, y]) => new THREE.Vector2(z, y));
  const tris = THREE.ShapeUtils.triangulateShape(pts, []);
  const pos = [], nor = [], uv = [];
  for (const sx of [-1, 1]) {
    for (const tri of tris) {
      const [a, b, c] = tri.map((i) => pts[i]);
      // Wind so the face points away from the cabinet. (Seen from +x, +z runs to the left.)
      const ccw = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;
      const order = (sx > 0) === ccw ? [a, c, b] : [a, b, c];
      for (const p of order) {
        pos.push(sx * 0.3915, p.y, p.x);
        nor.push(sx, 0, 0);
        const across = (p.x + 0.45) / 0.91;
        uv.push(u0 + (sx > 0 ? 1 - across : across) * uw, v0 + (p.y / 2.03) * vh);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

class Atlas {
  constructor(count, cols, cw, ch) {
    Object.assign(this, { cols, cw, ch });
    this.canvas = canvas(cols * cw, Math.ceil(count / cols) * ch);
    this.g = this.canvas.getContext('2d');
    this.texture = texture(this.canvas);
  }
  // Draw into cell i with the origin at its top-left corner.
  draw(i, fn) {
    const { g, cw, ch } = this;
    g.save();
    g.translate((i % this.cols) * cw, Math.floor(i / this.cols) * ch);
    g.beginPath();
    g.rect(0, 0, cw, ch);
    g.clip();
    fn(g, cw, ch);
    g.restore();
    this.texture.needsUpdate = true;
  }
  // [u, v, width, height] of cell i, pulled in a pixel so neighbours do not bleed.
  rect(i) {
    const W = this.canvas.width, H = this.canvas.height;
    const x = (i % this.cols) * this.cw, y = Math.floor(i / this.cols) * this.ch;
    return [(x + 1) / W, 1 - (y + this.ch - 1) / H, (this.cw - 2) / W, (this.ch - 2) / H];
  }
}

// ---------------------------------------------------------------- the tube (screens)

const screenVertex = /* glsl */`
  attribute vec4 cell; attribute float phase;
  varying vec2 vUv; varying vec4 vCell; varying float vPhase; varying float vDepth;
  void main() {
    vUv = uv; vCell = cell; vPhase = phase;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const screenFragment = /* glsl */`
  uniform sampler2D map, start; uniform float time, boost; uniform vec3 fogColor; uniform float fogDensity;
  varying vec2 vUv; varying vec4 vCell; varying float vPhase; varying float vDepth;
  void main() {
    vec2 c = vUv - 0.5;
    vec2 uv = 0.5 + c * (1.0 + dot(c, c) * 0.11);            // bulge of the glass
    float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    // A slow drift, so a still picture reads as a machine running its attract mode.
    float t = time * 0.16 + vPhase;
    vec2 p = 0.5 + (uv - 0.5) / (1.07 + 0.05 * sin(t * 1.3)) + vec2(sin(t), cos(t * 0.8)) * 0.022;
    p = clamp(p, 0.002, 0.998);
    float ab = 0.0022;
    vec3 col = vec3(
      texture2D(map, vCell.xy + (p + vec2(ab, 0.0)) * vCell.zw).r,
      texture2D(map, vCell.xy + p * vCell.zw).g,
      texture2D(map, vCell.xy + (p - vec2(ab, 0.0)) * vCell.zw).b);
    float blink = step(0.42, fract(time * 0.55 + vPhase * 0.37)) * step(0.5, fract(time * 0.055 + vPhase * 0.11));
    vec4 s = texture2D(start, uv);
    col = mix(col, s.rgb, s.a * blink);
    float scan = 0.82 + 0.18 * sin(uv.y * 240.0 * 6.2831853);
    scan = mix(scan, 0.91, smoothstep(2.0, 5.0, vDepth));     // fade the lines before they shimmer
    float band = 1.0 + 0.08 * smoothstep(0.08, 0.0, abs(fract(uv.y + time * 0.11 + vPhase) - 0.5));
    float vig = smoothstep(0.0, 0.14, uv.x) * smoothstep(1.0, 0.86, uv.x) * smoothstep(0.0, 0.14, uv.y) * smoothstep(1.0, 0.86, uv.y);
    col *= scan * band * mix(0.55, 1.0, vig) * (0.985 + 0.015 * sin(time * 47.0 + vPhase * 9.0));
    col = col * boost + vec3(0.006, 0.008, 0.014);
    col *= inside;
    col += vec3(0.05) * smoothstep(0.35, 0.0, length(vUv - vec2(0.25, 0.85))); // glint on the glass
    float f = 1.0 - exp(-fogDensity * fogDensity * vDepth * vDepth);
    gl_FragColor = vec4(mix(col, fogColor, f * 0.6), 1.0);
  }`;

function screenMaterial(map, start, fog, boost) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map }, start: { value: start }, time: { value: 0 }, boost: { value: boost },
      fogColor: { value: fog.color }, fogDensity: { value: fog.density },
    },
    vertexShader: screenVertex, fragmentShader: screenFragment,
  });
}

function screenPanel(rect, phase, lift) {
  const dz = SCREEN.z1 - SCREEN.z0, dy = SCREEN.y1 - SCREEN.y0, len = Math.hypot(dz, dy);
  const a = 0.5 - SCREEN.h / 2 / len, b = 0.5 + SCREEN.h / 2 / len;
  const g = panel(SCREEN.w, SCREEN.z0 + dz * a, SCREEN.y0 + dy * a, SCREEN.z0 + dz * b, SCREEN.y0 + dy * b, lift);
  g.setAttribute('cell', new THREE.Float32BufferAttribute(Array(6).fill(rect).flat(), 4));
  g.setAttribute('phase', new THREE.Float32BufferAttribute(Array(6).fill(phase), 1));
  return g;
}

// Average colour of a picture, pushed to a lively level: the light the screen throws around.
function glowOf(source) {
  const c = canvas(8, 8), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, 8, 8);
  const d = g.getImageData(0, 0, 8, 8).data;
  let r = 0, gr = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const w = 1 + Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
    r += d[i] * w; gr += d[i + 1] * w; b += d[i + 2] * w; n += w;
  }
  const hsl = new THREE.Color().setRGB(r / n / 255, gr / n / 255, b / n / 255, THREE.SRGBColorSpace).getHSL({});
  return new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.6 + 0.15), 0.5);
}

// ---------------------------------------------------------------- building them

export async function buildCabinets({ scene, plan, envMap, fog, lowPower, progress }) {
  const { machines } = plan;
  const n = machines.length;
  const group = new THREE.Group();
  scene.add(group);

  const marquees = new Atlas(n, 4, 512, 144);
  const sides = new Atlas(n, 14, 144, 320);
  const [sw, sh] = lowPower ? [256, 192] : [384, 288];
  const screens = new Atlas(n, 10, sw, sh);

  const icons = await Promise.all(machines.map((m) => (m.game.iconSrc ? loadImage(m.game.iconSrc) : null)));
  machines.forEach((m, i) => {
    m.icon = icons[i];
    marquees.draw(i, (g, w, h) => drawMarquee(g, w, h, m.game, m.icon));
    sides.draw(i, (g, w, h) => drawSide(g, w, h, m.game, m.icon));
    screens.draw(i, (g, w, h) => drawCard(g, w, h, m.game, m.icon));
  });

  const lit = (opts) => new THREE.MeshStandardMaterial({ envMap, ...opts });
  const instanced = (geometry, material) => {
    const mesh = new THREE.InstancedMesh(geometry, material, n);
    const d = new THREE.Object3D();
    machines.forEach((m, i) => {
      d.position.set(m.x, 0, m.z);
      d.rotation.set(0, m.yaw, 0);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  };

  instanced(bodyGeometry(), lit({ color: 0x14121c, roughness: 0.3, metalness: 0.35, envMapIntensity: 0.9, side: THREE.DoubleSide }));
  instanced(metalGeometry(), lit({ color: 0x8d93a6, roughness: 0.28, metalness: 0.95, envMapIntensity: 1.1 }));
  const trim = instanced(trimGeometry(), new THREE.MeshBasicMaterial({ toneMapped: false }));
  const buttons = instanced(buttonGeometry(), lit({ roughness: 0.18, metalness: 0.1, envMapIntensity: 1.2, emissive: 0x222222 }));
  const slots = instanced(slotGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.35, 0.15) }));
  slots.name = 'coin-slots';

  const zoneColor = (m, k) => new THREE.Color(m.zone.color).multiplyScalar(k);
  const palette = ['#ff2d55', '#ffd60a', '#2de2e6', '#3dff8f', '#f5f5ff', '#ff8a1f', '#b45cff'];
  machines.forEach((m, i) => {
    trim.setColorAt(i, zoneColor(m, 1.9));
    buttons.setColorAt(i, new THREE.Color(palette[hash(m.game.slug) % palette.length]));
  });

  const world = (m, g) => g.applyMatrix4(new THREE.Matrix4().makeRotationY(m.yaw).setPosition(m.x, 0, m.z));
  const sideMesh = new THREE.Mesh(
    mergeGeometries(machines.map((m, i) => world(m, sideGeometry(sides.rect(i))))),
    lit({ map: sides.texture, emissive: 0xffffff, emissiveMap: sides.texture, emissiveIntensity: 0.28, roughness: 0.28, metalness: 0.1, envMapIntensity: 0.7 }));
  const marqueeMesh = new THREE.Mesh(
    mergeGeometries(machines.map((m, i) => world(m, panel(0.73, 0.23, 1.795, 0.25, 2.02, 0.004, marquees.rect(i))))),
    new THREE.MeshBasicMaterial({ map: marquees.texture, color: new THREE.Color(1.35, 1.35, 1.35) }));

  const start = pressStart();
  const screenMat = screenMaterial(screens.texture, start, fog, 1.2);
  const screenMesh = new THREE.Mesh(
    mergeGeometries(machines.map((m, i) => world(m, screenPanel(screens.rect(i), (hash(m.game.slug) % 1000) / 160, 0.006)))), screenMat);

  // Screen light spilling onto the control deck.
  const spill = new THREE.Mesh(
    mergeGeometries(machines.map((m) => {
      const g = panel(0.7, DECK.z0, DECK.y0, DECK.z1, DECK.y1, 0.003);
      g.setAttribute('color', new THREE.Float32BufferAttribute(Array(6).fill([m.glow.r, m.glow.g, m.glow.b]).flat(), 3));
      return world(m, g);
    })),
    new THREE.MeshBasicMaterial({ map: softDot(), vertexColors: true, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
  group.add(sideMesh, marqueeMesh, screenMesh, spill);

  // The machine you are standing at gets a full-resolution screen of its own.
  const hiCanvas = canvas(1024, 768);
  const hiTexture = texture(hiCanvas);
  const hiMat = screenMaterial(hiTexture, start, fog, 1.12);
  const hi = new THREE.Mesh(screenPanel([0, 0, 1, 1], 0, 0.008), hiMat);
  hi.visible = false;
  group.add(hi);
  let hiFor = null;
  async function sharpen(m) {
    hiFor = m;
    if (!m) { hi.visible = false; return; }
    const img = m.game.shot ? await loadImage(m.game.shot) : null;
    if (hiFor !== m) return;
    const g = hiCanvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (img) g.drawImage(img, 0, 0, 1024, 768);
    else { g.scale(2, 2); drawCard(g, 512, 384, m.game, m.icon); }
    hiTexture.needsUpdate = true;
    const phase = (hash(m.game.slug) % 1000) / 160;
    hi.geometry.attributes.phase.array.fill(phase);
    hi.geometry.attributes.phase.needsUpdate = true;
    hi.position.set(m.x, 0, m.z);
    hi.rotation.y = m.yaw;
    hi.visible = true;
  }

  // Screenshots arrive after the room is already standing.
  let done = 0;
  const queue = machines.map((m, i) => [m, i]);
  async function worker(onShot) {
    while (queue.length) {
      const [m, i] = queue.shift();
      const img = m.game.shot ? await loadImage(m.game.shot) : null;
      if (img) {
        screens.draw(i, (g, w, h) => g.drawImage(img, 0, 0, w, h));
        m.glow = glowOf(img);
        m.image = img;
        const attr = spill.geometry.attributes.color;
        for (let v = 0; v < 6; v++) attr.setXYZ(i * 6 + v, m.glow.r, m.glow.g, m.glow.b);
        attr.needsUpdate = true;
        onShot?.(m);
      }
      progress?.(++done / n);
    }
  }
  const loaded = (onShot) => Promise.all(Array.from({ length: 6 }, () => worker(onShot)));

  let highlighted = null;
  function highlight(m) {
    if (highlighted === m) return;
    if (highlighted) trim.setColorAt(highlighted.index, zoneColor(highlighted, 1.9));
    if (m) trim.setColorAt(m.index, new THREE.Color(m.zone.color).lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(2.1));
    highlighted = m;
    trim.instanceColor.needsUpdate = true;
  }

  return {
    group, highlight, sharpen, loaded,
    update(time) { screenMat.uniforms.time.value = time; hiMat.uniforms.time.value = time; },
  };
}
