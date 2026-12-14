// Two nines share the same local coordinates and physics. The front climbs a straight
// ridge. The back winds around a central spire. Local x runs uphill, z across the lane.
import { buildAscentHole, ascentHoleAt, inFlume, CLIMB, RUN } from './ascent.js';
import { buildAscentRoad } from './ascent-road.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Collider, BALL_R } from './physics.js';
import { backNine, holeNumber } from './nine.js';
import { buildBackHole, buildBackRoad } from './back-nine.js';
import { make, toon, addOutline, gradientMap, manifest, has } from './assets.js';
const pm = n => manifest.props?.objects?.[n] || {};

const WALL_H = 0.6;
const contactSound = {
  tee: 'turf', fairway: 'turf', green: 'turf', rough: 'turf', moss: 'turf',
  wood: 'wood', sand: 'sand', metal: 'metal', rock: 'rock', stone: 'rock',
};
export const SIDE = RUN, PAD = 9, RISE = backNine ? 7 : CLIMB, NHOLES = 9, CUP_R = 0.16, SEA_Y = -40;
const CORNERS = [[40, 40], [-40, 40], [-40, -40], [40, -40]];
const DIRS = [[-1, 0], [0, -1], [1, 0], [0, 1]];
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _q = new THREE.Quaternion();
const ROCK_HALF = 0.57;    // the under_rock model's half width at scale 1
// Soft spheres for leaves, as [x, y, z, radius] from the prop's origin at scale 1.
const FOLIAGE = { tree_round: [[0, 3.3, 0, 1.95]], tree_pine: [[0, 2.6, 0, 2], [0, 4.4, 0, 1.2]], tree_palm: [[1.15, 5, 0, 2.7]], bush: [[0, 0.42, 0, 0.75]] };

export function padPos(k) { const c = backNine ? CORNERS[k % 4] : [0, -k * SIDE]; return new THREE.Vector3(c[0], k * RISE, c[1]); }

class Frame {
  constructor(i) {
    this.i = i;
    this.o = padPos(i - 1);
    const d = backNine ? DIRS[(i - 1) % 4] : [0, -1];
    this.f = new THREE.Vector3(d[0], 0, d[1]);
    this.in = new THREE.Vector3(-d[1], 0, d[0]);
    this.m = new THREE.Matrix4().makeBasis(this.f, UP, this.in).setPosition(this.o);
    this.q = new THREE.Quaternion().setFromRotationMatrix(this.m);
    this.inv = this.m.clone().invert();
    this.yaw = Math.atan2(this.f.x, this.f.z);
  }
  w(x, y, z, out = new THREE.Vector3()) { return out.set(x, y, z).applyMatrix4(this.m); }
  local(p, out = new THREE.Vector3()) { return out.copy(p).applyMatrix4(this.inv); }
}
export const frames = [null]; for (let i = 1; i <= NHOLES; i++) frames.push(new Frame(i));

/* ---------------- materials ---------------- */
const GLSL_NOISE = `
  float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
  vec3 s2l(vec3 c){ return pow(c, vec3(2.2)); }
`;
function worldVaryings(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;\n' + GLSL_NOISE);
}
// Grass on top with mowing stripes, a darker lip, and banded sandstone cliffs on the sides.
function makeTerrain(g1, g2, stripes) {
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap });
  m.customProgramCacheKey = () => 'terrain' + g1 + g2;
  m.onBeforeCompile = sh => {
    worldVaryings(sh);
    sh.fragmentShader = sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
      vec3 col; float up = vWN.y;
      float n = vnoise(vWP.xz * 0.35) * 0.6 + vnoise(vWP.xz * 1.9) * 0.4;
      if (up > 0.72) {
        vec2 lanes = vec2(vWP.x + vWP.z, vWP.x - vWP.z);
        vec2 cut = smoothstep(vec2(-0.14), vec2(0.14), sin(lanes * vec2(0.95, 0.87)));
        float stripe = ${stripes ? 'dot(cut, vec2(.68, .32))' : 'smoothstep(0.28, 0.76, n)'};
        col = mix(s2l(vec3(${g1})), s2l(vec3(${g2})), stripe) * (0.85 + n * 0.30);
        // The meadow grows cooler above the treeline on the front nine.
        float alpine = smoothstep(70., 152., vWP.y + n * 6.);
        col = mix(col, col * vec3(.62,.93,1.52) + vec3(.02,.03,.09), alpine);
      } else if (up > 0.2) {
        col = s2l(vec3(0.29,0.60,0.21)) * (0.92 + n * 0.16);
      } else {
        float w = vnoise(vec2(vWP.x + vWP.z, vWP.y) * vec2(0.08, 0.5)) * 1.4;
        float band = fract(vWP.y * 0.32 + w);
        vec3 c1 = s2l(vec3(0.85,0.58,0.36)), c2 = s2l(vec3(0.74,0.47,0.29)), c3 = s2l(vec3(0.92,0.70,0.45));
        col = mix(mix(c1, c2, smoothstep(.30, .43, band)), c3, smoothstep(.69, .78, band));
        float seam = smoothstep(.06, .12, band) * (1.0 - smoothstep(.13, .19, band));
        col = mix(col, s2l(vec3(.98,.79,.57)), seam * .55);
        col *= 0.83 + vnoise(vec2((vWP.x + vWP.z) * .85, vWP.y * 3.5)) * 0.30;
        if (up < -0.5) col *= 0.55;
      }
      vec4 diffuseColor = vec4(diffuse * col, opacity);`);
  };
  return m;
}
export const terrainMat = makeTerrain('0.50,0.83,0.42', '0.38,0.74,0.37', true);
const roughMat = makeTerrain('0.30,0.62,0.32', '0.25,0.55,0.29', false);
// Grass tufts: a few blades per tuft, lit as if they were the ground they stand on (normals point up),
// darker at the root, and swaying in a wind that rolls across the mountain. They shrink away with distance.
const TUFT_H = 0.3;
const grassMat = (() => {
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap, vertexColors: true, side: THREE.DoubleSide });
  m.userData.t = { value: 0 };
  m.customProgramCacheKey = () => 'grass';
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = m.userData.t;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <project_vertex>', `
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        vec3 wp = (modelMatrix * vec4(ip, 1.)).xyz;
        float fade = 1. - smoothstep(45., 75., distance(wp, cameraPosition));
        float hh = clamp(position.y / ${TUFT_H.toFixed(2)}, 0., 1.);
        vec4 mvPosition = instanceMatrix * vec4(transformed * vec3(1., fade, 1.), 1.);
        float w = sin(uTime * 1.6 + wp.x * 0.3 + wp.z * 0.21) * 0.65 + sin(uTime * 3.3 + wp.x * 1.1 - wp.z * 0.8) * 0.25 + 0.35;
        vec3 windW = vec3(0.6, 0., 0.8) * w * 0.085 * hh * hh * fade;
        mvPosition.xyz += (vec4(windW, 0.) * modelMatrix).xyz;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  return m;
})();
function tuftGeometry() {
  const pos = [], col = [], nrm = [];
  const blades = 7;
  for (let b = 0; b < blades; b++) {
    const a = b / blades * Math.PI * 2 + Math.random() * 0.6, r = 0.02 + Math.random() * 0.05;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r, w = 0.028 + Math.random() * 0.012;
    const px = -Math.sin(a) * w, pz = Math.cos(a) * w;            // blade width runs across its lean
    const h = TUFT_H * (0.55 + Math.random() * 0.45), lean = 0.06 + Math.random() * 0.08;
    pos.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean);
    col.push(0.62, 0.62, 0.62, 0.62, 0.62, 0.62, 1.12, 1.15, 0.95);
    nrm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}
const greenMat = (() => {
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = sh => {
    worldVaryings(sh);
    sh.fragmentShader = sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
      float stripe = step(0.5, fract((vWP.x - vWP.z) * 0.6));
      vec3 col = mix(s2l(vec3(0.55,0.90,0.40)), s2l(vec3(0.49,0.84,0.35)), stripe) * (0.95 + vnoise(vWP.xz * 3.0) * 0.08);
      vec4 diffuseColor = vec4(diffuse * col, opacity);`);
  };
  return m;
})();
const sandMat = (() => {
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = sh => {
    worldVaryings(sh);
    zoneVaryings(sh);
    sh.fragmentShader = sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
      float n = vnoise(vWP.xz * 6.0) * 0.5 + vnoise(vWP.xz * 1.2) * 0.5;
      float radius = length(vZone);
      float rake = cos(23.0 * length(vZone - vec2(-.58,.43)) + .28 * n);
      vec3 col = mix(s2l(vec3(.99,.87,.61)), s2l(vec3(.78,.59,.36)), .14 * rake + .16 + .56 * smoothstep(.80,1.0,radius));
      col *= .91 + n * .16;
      vec4 diffuseColor = vec4(diffuse * col, opacity);`);
  };
  return m;
})();
const teeMat = toon(0x7fd65c, { params: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } });
function zoneVaryings(sh) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vZone;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone = uv;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vZone;');
}
export const waterMat = (() => {
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  m.userData.uTime = { value: 0 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = m.userData.uTime;
    worldVaryings(sh);
    zoneVaryings(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
      vec2 p = vWP.xz * 0.5;
      float n = vnoise(p + vec2(uTime * 0.3, uTime * 0.2)) + vnoise(p * 2.3 - vec2(uTime * 0.25, -uTime * 0.15)) * 0.6;
      float edge = length(vZone) + .016 * sin(n * 8.0 + uTime);
      float ripple = cos(30.0 * edge - 1.5 * uTime + n);
      vec3 col = mix(s2l(vec3(.13,.52,.67)), s2l(vec3(.38,.83,.76)), smoothstep(.44,.98,edge));
      col = mix(col, s2l(vec3(.83,.97,.87)), smoothstep(.91,.99,ripple) * smoothstep(.57,.85,edge) * .63);
      col += smoothstep(1.17, 1.28, n) * .20;
      vec4 diffuseColor = vec4(diffuse * col, opacity);`);
  };
  return m;
})();
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const woodTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#b8794a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#c4864f' : '#ad6f41'; g.fillRect(0, i * 32, w, 30);
    g.fillStyle = '#6e4325'; g.fillRect(0, i * 32 + 30, w, 2);
    for (let k = 0; k < 18; k++) { g.fillStyle = 'rgba(90,50,25,0.25)'; g.fillRect(Math.random() * w, i * 32 + 3 + Math.random() * 24, 20 + Math.random() * 60, 1.5); }
    g.fillStyle = '#5b3a20'; g.beginPath(); g.arc(12, i * 32 + 15, 2.2, 0, 7); g.arc(w - 12, i * 32 + 15, 2.2, 0, 7); g.fill();
  }
});
const woodMat = toon(0xffffff, { params: { map: woodTex } });
const stoneMat = toon(0xc9b9a6);
const beltTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#3a3f4a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffcc33';
  for (let y = 0; y < 2; y++) { g.beginPath(); const o = y * 64; g.moveTo(64, o + 8); g.lineTo(108, o + 40); g.lineTo(108, o + 56); g.lineTo(64, o + 24); g.lineTo(20, o + 56); g.lineTo(20, o + 40); g.fill(); }
});
const hazardTex = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#ffcf33'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b2233';
  for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 16, 0); g.lineTo(i * 32 + 16 + 64, h); g.lineTo(i * 32 + 64, h); g.fill(); }
});
const stripeTex = canvasTex(64, 16, (g, w, h) => { for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#ff4757'; g.fillRect(i * 16, 0, 16, h); } });

/* ---------------- course ---------------- */
export class Course {
  constructor(scene, world, level = null) {
    this.scene = scene; this.world = world;
    this.root = new THREE.Group(); scene.add(this.root);
    this.camBlockers = [this.root];   // what the camera may not pass through
    this.cartSpots = [];
    this.holes = []; this.zones = []; this.animators = []; this.winds = []; this.sensors = [];
    this.fx = { sound: () => {}, event: () => {} };
    this.things = [];      // rocks, plants and trees that can be hit: see wreck.js
    this.t = 0;
    // Level overlay (js/levels.js): records the builder calls in build() and applies the saved edits to them.
    // With no edits (and no editor) it is null and the course builds exactly as written here.
    this.rec = level?.attach?.(this, { woodMat, roughMat, stoneMat }) || null;
    this.build();
    world.onContact = (c, vn, p) => this.contact(c, vn, p);
  }

  /* ----- builders, in hole-local coordinates ----- */
  frameGroup(F) { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(F.m); this.root.add(g); return g; }
  block(H, x0, x1, z0, z1, y0, y1 = y0, o = {}) {
    const F = H.frame, thick = o.thick ?? 3, dx = x1 - x0, rise = y1 - y0;
    const ang = Math.atan2(rise, dx), L = Math.hypot(dx, rise), wz = z1 - z0;
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    const cl = new THREE.Vector3((x0 + x1) / 2 - nx * thick / 2, (y0 + y1) / 2 - ny * thick / 2, (z0 + z1) / 2);
    const lq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang);
    const col = this.world.add(new Collider('box', { pos: F.w(cl.x, cl.y, cl.z), quat: F.q.clone().multiply(lq), half: new THREE.Vector3(L / 2, thick / 2, wz / 2), surf: o.surf || 'fairway', hole: H.i, belt: o.belt }));
    const mat = o.mat || (o.surf === 'wood' ? woodMat : o.surf === 'belt' ? this.beltMat() : terrainMat);
    // Shared fairway edges meet at their exact corners. Rounding opens a visible crack.
    const geo = o.radius === 0 ? new THREE.BoxGeometry(L, thick, wz)
      : new RoundedBoxGeometry(L, thick, wz, 2, Math.min(o.radius ?? 0.28, thick / 2 - 0.01, wz / 2 - 0.01));
    if (mat.map && mat !== terrainMat) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L / 4, uv.getY(i) * wz / 4); }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(cl); mesh.quaternion.copy(lq); mesh.receiveShadow = true;
    H.group.add(mesh);
    if (o.outline !== false) addOutline(mesh, 0.06);
    if (!o.noRock) { const under = thick / Math.cos(ang) - 0.3; this.underRocks(H, x0, x1, z0, z1, y0 - under, o.rockDepth, y1 - under); }
    if (!o.mown && (mat === terrainMat || mat === roughMat)) (this.lawns ||= []).push({ H, x0, x1, z0, z1, y0, y1, col, rough: mat === roughMat });
    return col;
  }
  // Make a drawn object solid using its own triangles. o.motion moves it with a platform; the object is then
  // given in the platform's space.
  solidify(obj, o = {}) {
    obj.updateWorldMatrix(true, true);
    const out = [], v = new THREE.Vector3();
    obj.traverse(m => {
      if (!m.isMesh || m.userData.isOutline) return;
      const p = m.geometry.attributes.position, idx = m.geometry.index, n = idx ? idx.count : p.count;
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld); out.push(v.x, v.y, v.z); }
    });
    const c = this.world.add(new Collider('mesh', { tris: new Float32Array(out), surf: o.surf || 'rock', tag: o.tag, hole: o.hole ?? -1, cell: o.cell, motion: o.motion, offCourse: true }));
    if (o.motion) c.step(0, 1 / 60);
    return c;
  }
  // Rock hanging under a platform. It stays inside the platform's footprint and follows a ramp's slope.
  underRocks(H, x0, x1, z0, z1, y0, depth, y1 = y0) {
    const len = x1 - x0, n = Math.max(1, Math.round(len / 11)), seg = len / n, slope = Math.atan2(y1 - y0, len);
    const sx = (n === 1 ? seg * 0.88 : seg * 1.08) * Math.cos(slope), half = sx * ROCK_HALF;
    for (let k = 0; k < n; k++) {
      const r = make('under_rock');
      const cx = THREE.MathUtils.clamp(x0 + seg * (k + 0.5), x0 + half, x1 - half);
      r.position.set(cx, y0 + (y1 - y0) * (cx - x0) / len, (z0 + z1) / 2);
      const d = depth ?? (4 + Math.random() * 5) * Math.min(1.4, (z1 - z0) / 10 + 0.4);
      r.scale.set(sx, d, (z1 - z0) * 0.88);
      r.rotation.order = 'ZYX'; r.rotation.set(0, Math.random() < 0.5 ? 0 : Math.PI, slope);
      r.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      H.group.add(r);
      this.solidify(r, { surf: 'rock', tag: 'cliff', hole: H.i });
    }
  }
  // A low wall from (x0,z0) to (x1,z1); o.y1 makes it climb a ramp (base height y at the start, y1 at the end).
  // Rough terraces either side of a fairway on the lower holes, so balls falling off the hole
  // four above land here instead of in the sea.
  shoulders(H, x0, x1, w, y0, y1 = y0, out = 11, sides = [-1, 1], thick = 2.6) {
    for (const s of sides) {
      const za = s * w, zb = s * out;
      this.block(H, x0, x1, Math.min(za, zb), Math.max(za, zb), y0 - 0.35, y1 - 0.35, { surf: 'rough', mat: roughMat, thick, rockDepth: 4 + Math.random() * 3 });
    }
  }
  wall(H, x0, z0, x1, z1, y, o = {}) {
    // Every wall is built at WALL_H of its written height: low enough to chip a ball over, never lower than a kick-rail.
    const F = H.frame, h = Math.max(0.18, (o.h ?? 0.6) * WALL_H), t = o.t ?? 0.4, y1 = o.y1 ?? y;
    const run = Math.hypot(x1 - x0, z1 - z0), rise = y1 - y, len = Math.hypot(run, rise);
    const yaw = Math.atan2(z1 - z0, x1 - x0), pitch = Math.atan2(rise, run);
    const lq = new THREE.Quaternion().setFromAxisAngle(UP, -yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch));
    const cl = new THREE.Vector3((x0 + x1) / 2, (y + y1) / 2, (z0 + z1) / 2).add(new THREE.Vector3(0, h / 2, 0).applyQuaternion(lq));
    const surf = o.surf || (o.wood ? 'wood' : 'stone');
    this.world.add(new Collider('box', { pos: F.w(cl.x, cl.y, cl.z), quat: F.q.clone().multiply(lq), half: new THREE.Vector3(len / 2 + t / 2, h / 2, t / 2), surf, hole: H.i }));
    const mat = o.mat || (o.wood ? woodMat : stoneMat);
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(len + t, h, t, 2, Math.min(0.12, t / 2 - 0.01)), mat);
    mesh.position.copy(cl); mesh.quaternion.copy(lq); mesh.castShadow = true; mesh.receiveShadow = true;
    H.group.add(mesh); addOutline(mesh, 0.03);
    return mesh;
  }
  groundY(H, x, z, from = 40) {
    const p = H.frame.w(x, from, z);
    const g = this.world.groundAt(p.x, p.y, p.z, 80);
    return g ? g.y - H.frame.o.y : null;
  }
  prop(H, name, x, z, o = {}) {
    const y = o.y ?? this.groundY(H, x, z);
    if (y === null) return null;
    const p = make(name, { outline: o.outline ?? 0.035 });
    // Small or spindly props don't shove the camera around.
    if (/flowers|tee_marker|lamp|windsock|bush|rock_b/.test(name)) p.traverse(m => { m.raycast = () => {}; });
    p.position.set(x, y, z);
    p.rotation.y = o.rot ?? Math.random() * Math.PI * 2;
    const s = o.scale ?? (0.85 + Math.random() * 0.3); p.scale.setScalar(s);
    H.group.add(p);
    // Rocks, bushes, flowers and trees can be hit by a club, a ball or a cart (wreck.js). Each of their
    // colliders says which thing it belongs to, and which part of it.
    const kind = /^rock_/.test(name) ? 'rock' : /^tree_/.test(name) ? 'tree' : name === 'bush' || name === 'flowers' ? name : null;
    const thing = kind ? { kind, name, obj: p, s, trunk: o.trunk, fol: [] } : null, ti = this.things.length;
    if (thing) this.things.push(thing);
    if (o.trunk) {
      const w = H.frame.w(x, y + 1.5, z);
      const tc = this.world.add(new Collider('cyl', { pos: w, r: o.trunk * s, hh: 1.5, surf: 'wood', hole: H.i, tag: 'tree' }));
      if (thing) { tc.thing = ti; tc.zone = 'trunk'; }
    }
    // Foliage slows a ball down and lets it drop; rocks, lamps, poles and markers are solid.
    const c = Math.cos(p.rotation.y), sn = Math.sin(p.rotation.y);
    for (const [lx, ly, lz, r] of FOLIAGE[name] || []) {
      const col = this.world.add(new Collider('sph', { pos: H.frame.w(x + (lx * c + lz * sn) * s, y + ly * s, z + (-lx * sn + lz * c) * s), r: r * s, surf: 'rough', soft: 7, tag: 'leaf', hole: H.i }));
      if (thing) { col.thing = ti; col.zone = kind === 'tree' ? 'foliage' : 'plant'; if (kind === 'tree') thing.fol.push([col.pos.clone(), r * s]); }
    }
    if (/^(rock_|lamp|tee_marker|windsock)/.test(name)) {
      const col = this.solidify(p, { surf: /^rock/.test(name) ? 'rock' : 'metal', hole: H.i });
      if (kind === 'rock') { thing.col = col; col.thing = ti; col.zone = 'rock'; }
    }
    return p;
  }
  // Ground decals for greens, bunkers, ponds and tees, plus the zones the physics reads.
  zone(H, type, x, z, r, o = {}) {
    const y = o.y ?? this.groundY(H, x, z, 30) ?? 0;
    const seg = 40, wob = o.wobble ?? 0.12, rx = r, rz = o.rz ?? r, seed = Math.random() * 10;
    const radAt = a => 1 + Math.sin(a * 3 + seed) * wob * 0.6 + Math.sin(a * 5 + seed * 2) * wob * 0.4;
    // Unit-disc UVs let the rake and shoreline follow the actual wobbly outline.
    const pos = [0, 0, 0], uv = [0, 0], idx = [];
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, k = radAt(a);
      const dx = Math.cos(a), dz = Math.sin(a);
      pos.push(dx * rx * k, 0, dz * rz * k); uv.push(dx, dz);
      idx.push(0, 1 + (i + 1) % seg, 1 + i);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mat = type === 'green' || type === 'rough' ? greenMat : type === 'sand' ? sandMat : type === 'water' ? waterMat : teeMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + (type === 'water' ? 0.012 : type === 'sand' ? 0.018 : 0.01), z);
    if (o.rot) mesh.rotation.y = o.rot;
    mesh.receiveShadow = true; H.group.add(mesh);
    if (type === 'sand') {
      // A soft darker rim around bunkers reads as a lip.
      const rim = new THREE.Mesh(geo, toon(0xc8a46a, { params: { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 } }));
      rim.scale.set(1.05, 1, 1.05); rim.rotation.copy(mesh.rotation); rim.position.copy(mesh.position); rim.position.y -= 0.004; H.group.add(rim);
    }
    const wy = H.frame.o.y + y;
    this.zones.push({ type, frame: H.frame, x, z, rx: rx * 0.97, rz: rz * 0.97, y: wy, rot: o.rot || 0, radAt, hole: H.i });
    return mesh;
  }
  zoneAt(p) {
    let hit = null;
    for (const zn of this.zones) {
      if (Math.abs(p.y - BALL_R - zn.y) > 0.35) continue;
      const l = zn.frame.local(p, _a);
      let dx = l.x - zn.x, dz = l.z - zn.z;
      if (zn.rot) { const c = Math.cos(zn.rot), s = Math.sin(zn.rot); [dx, dz] = [dx * c - dz * s, dx * s + dz * c]; }
      const a = Math.atan2(dz / zn.rz, dx / zn.rx);
      const d = Math.hypot(dx / zn.rx, dz / zn.rz);
      if (d < zn.radAt(a)) { if (!hit || zn.type === 'water' || zn.type === 'sand') hit = zn; }
    }
    return hit;
  }
  beltMat() {
    if (!this._belt) { this._beltTex = beltTex.clone(); this._beltTex.needsUpdate = true; this._belt = toon(0xffffff, { unique: true, params: { map: this._beltTex } }); }
    return this._belt;
  }

  /* ----- moving things ----- */
  mover(H, { size, motion, mat, surf = 'fairway', tag, visual, under = true }) {
    const col = this.world.add(new Collider('box', { half: new THREE.Vector3(size[0] / 2, size[1] / 2, size[2] / 2), surf, hole: H.i, tag, motion }));
    col.step(0, 1 / 60);
    let mesh = visual;
    if (!mesh) {
      mesh = new THREE.Group();
      const body = new THREE.Mesh(new RoundedBoxGeometry(size[0], size[1], size[2], 2, Math.min(0.25, size[1] / 2 - 0.01)), mat || terrainMat);
      body.receiveShadow = true; body.castShadow = true; addOutline(body, 0.05); mesh.add(body);
      if (under) {
        const r = make('under_rock'); r.position.y = -size[1] / 2 + 0.2; r.scale.set(size[0] * 0.88, 3 + size[0] * 0.3, size[2] * 0.88); mesh.add(r);
        this.solidify(r, { surf: 'rock', tag: 'cliff', hole: H.i, motion });
      }
      const edge = new THREE.Mesh(new THREE.BoxGeometry(size[0] + 0.04, 0.18, size[2] + 0.04), toon(0xffffff, { params: { map: hazardTex } }));
      edge.position.y = size[1] / 2 - 0.35; mesh.add(edge);
    }
    this.scene.add(mesh); this.camBlockers.push(mesh);
    this.animators.push(() => { mesh.position.copy(col.pos); mesh.quaternion.copy(col.quat); });
    return { col, mesh };
  }

  /* ----- contact effects ----- */
  contact(c, vn, p) {
    if (c.thing != null && vn > 1.5) this.fx.event('thing', { i: c.thing, zone: c.zone, p, vn });
    if (c.tag && this.hits.has(c.tag)) this.hits.get(c.tag)(c, vn, p);
    else if (vn > 2) this.fx.sound(contactSound[c.surf] || 'thud', Math.min(1, vn / 14), p);
  }

  /* ----- the holes ----- */
  build() {
    this.hits = new Map();
    this.hits.set('leaf', (c, vn, p) => { if (vn > 2) this.fx.sound('rustle', Math.min(0.7, vn / 14), p); });
    const H = [];
    for (let i = 1; i <= NHOLES; i++) H.push({ i, frame: frames[i], group: this.frameGroup(frames[i]) });
    this.H = H;
    const R = this.rec;     // level overlay hooks (js/levels.js): which pad, hole or road each builder call belongs to
    if (backNine) {
      R?.begin('pads'); this.buildPads(); R?.end();
    }
    H.forEach(h => {
      R?.begin('hole', h);
      if (backNine) buildBackHole(this, h, woodMat);
      else buildAscentHole(this, h, roughMat);
      R?.end();
    });
    this.hits.set('goose', (c, vn, p) => { c.goose.userData.honk = .5; this.fx.sound('honk', 1, p); });
    this.hits.set('bumper', (c, vn, p) => { c.mesh.userData.flash = 1; this.fx.sound('bumper', 1, p); });
    if (backNine) this.ringRoad();
    else buildAscentRoad(this);
    R?.applyAdds(); R?.finish();      // the overlay's new pieces: after the road (puzzles exist), before the grass
    if (backNine) this.decorate();
    this.grow();
  }
  holeInfo(H, name, par, blurb) { Object.assign(H, { name, par, blurb }); this.holes[H.i] = H; }

  // Pad k is the green of hole k and the tee of hole k+1. Built in hole (k+1)'s frame where the pad is
  // centred on the origin, the next hole leaves along +x and the previous one arrives from +z.
  buildPads() {
    for (let k = 0; k <= NHOLES; k++) {
      const summit = k === NHOLES;
      const Hn = summit ? this.H[NHOLES - 1] : this.H[k];
      const ox = summit ? SIDE : 0, oy = summit ? RISE : 0;
      const P = { i: summit ? NHOLES : k + 1, frame: Hn.frame, group: Hn.group };
      this.block(P, ox - PAD, ox + PAD, -PAD, PAD, oy, oy, { thick: 4, rockDepth: 9 + Math.random() * 4 });
      if (k === 0) this.cartSpots.push({ p: Hn.frame.w(-5.2, 0, -5.6), yaw: Hn.frame.yaw });
      if (!summit) {
        // Tee box for hole k+1.
        const tee = { x: 5.5, z: 0 };      // on the hole's centre line
        this.zone(P, 'tee', tee.x, tee.z, 1.6, { y: 0, rz: 2.2, wobble: 0.02 });
        for (const s of [-1, 1]) { const m = this.prop(P, 'tee_marker', tee.x + 1.1, tee.z + s * 1.9, { y: 0, scale: 0.8, outline: 0.02 }); if (m) m.traverse(o => { if (o.isMesh && o.material.name === 'marker') o.material = toon(['#ff5d73', '#3fa7ff', '#ffd23f', '#a76bff'][k % 4]); }); }
        const Hnext = this.H[k];
        Hnext.tee = Hn.frame.w(tee.x, 0 + BALL_R, tee.z);
      }
      if (k > 0) {
        const Hprev = this.H[k - 1];
        // Green: the previous hole's ball rolls in from +z.
        const gx = summit ? 0 : -1.8, gz = summit ? 0 : 2.2;
        if (!summit) {
          this.zone(P, 'green', gx, gz, 5.2, { y: 0, wobble: 0.1 });
          const pins = [[-1, 1.2], [0.8, 2.5], [-2.2, 0.5], [0, 3], [-1.5, -0.5], [1.4, 1], [-2.6, 2.2], [0.4, -0.6]];
          const [px, pz] = pins[(k - 1) % pins.length];
          Hprev.cupLocal = { frame: Hn.frame, x: gx + px, z: gz + pz, y: 0 };
          this.makeCup(Hprev, Hn.frame.w(gx + px, 0, gz + pz));
          // Bunkers guarding the outer side of the green, and low walls on the outside edges of early pads.
          this.zone(P, 'sand', -6.2, -2.6, 1.7, { y: 0, rz: 1.2 });
          if (k <= 4) {
            this.wall(P, -PAD + 0.3, -PAD + 0.3, PAD - 0.3, -PAD + 0.3, 0, { h: 0.5 });
            // with a gap where the last hole's parking bay meets the pad
            this.wall(P, -PAD + 0.3, -PAD + 0.3, -PAD + 0.3, -3.6, 0, { h: 0.5 });
            this.wall(P, -PAD + 0.3, 7.6, -PAD + 0.3, PAD - 0.3, 0, { h: 0.5 });
          }
        }
      }
      // Pad dressing.
      const dress = summit ? [] : [['bush', -7.6, -7.6], ['flowers', -7.8, 7.6], ['flowers', 7.6, -7.8], ['rock_b', 6.2, 7.8]];
      for (const [n, x, z] of dress) this.prop(P, n, ox + x, z, { y: oy, scale: 0.8 + Math.random() * 0.4 });
      // Rest stops sit on the pad margins, away from the cart bays and the approach to the cup.
      if (k === 0 || k === 4 || summit) {
        const restProp = (name, x, z, rot, surf) => {
          if (!has(name)) return;
          const model = this.prop(P, name, ox + x, z, { y: oy, rot, scale: 1, outline: 0.009 });
          this.solidify(model, { surf, hole: P.i });
        };
        const benchX = summit ? 4.7 : -4.5;
        restProp('parasol_bench', benchX, 7.25, Math.PI - 0.2, 'wood');
        restProp('goose_bag', benchX + 1.45, 7.0, Math.PI - 0.7, 'metal');
        if (k === 0 || summit) restProp('tee_clock', summit ? -6.8 : 1.0, -6.5, 0.18, 'metal');
      }
    }
    // The first tee gets a welcome sign, a cart and a lamp.
    const P0 = { i: 1, frame: this.H[0].frame, group: this.H[0].group };
    this.sign(P0, 2.5, -7.2, 0, ['WELCOME TO', backNine ? 'LANTERN LINKS' : 'MOUNT BOGEY', backNine ? 'harbor tees 10–18' : 'no refunds · no mulligans'], Math.PI * 0.08);
    this.prop(P0, 'lamp', 8, 7.5, { y: 0, scale: 1 });
  }
  makeCup(H, p) {
    const cup = new THREE.Group(); cup.position.copy(p);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1b1420, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    hole.position.y = 0.012; cup.add(hole);
    const rim = make('cup_rim'); rim.position.y = 0.01; rim.scale.setScalar(CUP_R / 0.25); cup.add(rim);
    const pole = make('flagpole', { outline: 0.012 }); cup.add(pole);
    const cloth = make('flag_cloth', { outline: 0.01 });
    const at = pm('flagpole').flag_attach || [0.03, 2.12, 0];
    cloth.position.set(at[0], at[1], at[2]); cup.add(cloth);
    cloth.traverse(o => { if (o.isMesh && !o.userData.isOutline) { o.material = o.material.clone(); o.material.side = THREE.DoubleSide; const c = ['#ff3d6e', '#ffb627', '#36c5f0', '#9b5de5', '#2ec4b6', '#ff6b35', '#f15bb5', '#00bb72', '#ffd700'][H.i - 1]; o.material.color.set(c); } });
    this.wave(cloth);
    this.scene.add(cup);
    H.cupGroup = cup;
    H.cup = p.clone();
    H.pin = this.world.add(new Collider('cyl', { pos: p.clone().add(new THREE.Vector3(0, 1.1, 0)), r: 0.035, hh: 1.1, surf: 'pin', tag: 'pin', hole: H.i }));
    this.hits.set('pin', (c, vn, q) => { if (vn > 0.8) this.fx.event('pin', { p: q, v: vn }); });
  }
  // Flutter a cloth mesh in the vertex shader (stronger toward the free end, along +x).
  wave(obj, amp = 1) {
    obj.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      const apply = mm => {
        mm.onBeforeCompile = sh => {
          sh.uniforms.uTime = this.timeU;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              float k = clamp(transformed.x * 1.4, 0.0, 1.0);
              transformed.z += sin(transformed.x * 7.0 - uTime * 7.0 + transformed.y * 2.0) * 0.07 * k * ${amp.toFixed(2)};
              transformed.y += sin(transformed.x * 5.0 - uTime * 5.0) * 0.02 * k;`);
        };
        mm.customProgramCacheKey = () => 'wave' + amp;
      };
      if (o.userData.isOutline) { o.visible = false; return; }
      apply(m);
    });
  }
  sign(H, x, z, y, lines, rot = 0) {
    const post = make('sign_post', { outline: 0.03 });
    post.position.set(x, y, z); post.rotation.y = rot; H.group.add(post);
    const info = pm('sign_board');
    const board = make('sign_board', { outline: 0.03 });
    const c = info.place_at || [0, 1.5, 0.01];
    board.position.set(c[0], c[1], c[2]); post.add(board);
    const tex = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#fff6df'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#7a4b2a'; g.lineWidth = 14; g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = '#4a2c18'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const sizes = lines.length === 3 ? [40, 66, 28] : [56, 40];
      let yy = lines.length === 3 ? 62 : 90;
      lines.forEach((t, i) => { g.font = `900 ${sizes[i] || 34}px "Trebuchet MS", system-ui`; g.fillText(t, w / 2, yy); yy += (sizes[i] || 34) + 18; });
    });
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.flipY = false;      // the Blender board's UVs run the glTF way up; without this every sign reads upside down
    const face = new THREE.MeshToonMaterial({ map: tex, gradientMap });
    let found = false;
    board.traverse(o => { if (o.isMesh && !o.userData.isOutline && /face/i.test(o.material.name || '')) { o.material = face; found = true; } });
    post.traverse(m => { m.raycast = () => {}; });
    if (!found) board.traverse(o => { if (o.isMesh && !o.userData.isOutline) o.material = face; });
    this.solidify(post, { surf: 'wood', hole: H.i });
    return post;
  }
  windsock(H, x, z, w) {
    const pole = this.prop(H, 'windsock', x, z, { rot: 0, scale: 1 });
    if (!pole) return;
    const sock = make('windsock_sock', { outline: 0.015 });
    sock.traverse(o => { if (o.isMesh && !o.userData.isOutline) { o.material = o.material.clone(); o.material.side = THREE.DoubleSide; } });
    const at = pm('windsock').attach || [0, 2.85, 0];
    sock.position.set(at[0], at[1], at[2]); pole.add(sock);
    this.wave(sock, 0.6);
    let fs = w.local(), yaw = fs >= 0 ? -Math.PI / 2 : Math.PI / 2;
    this.animators.push((t, dt) => {
      // The wind here is sideways across the hole (hole-local z). The sock swings round to point
      // downwind, hangs limp in a lull and stands straight out in a strong gust.
      fs += (w.local() - fs) * Math.min(1, (dt || 0.016) * 3);
      const want = fs >= 0 ? -Math.PI / 2 : Math.PI / 2;
      yaw += (want - yaw) * Math.min(1, (dt || 0.016) * 2.5);
      sock.rotation.y = yaw;
      sock.rotation.z = -1.35 + Math.min(1, Math.abs(fs) / 3.5) * 1.3 + Math.sin(t * 9) * 0.03 * Math.min(1, Math.abs(fs) / 2);
    });
  }

  // A cart path through hole-local points [x, y, z]: one continuous paved ribbon that curves through
  // them, with a rock pillar under each point. Both ends run a little way onto the ground they meet.
  // o.kicker ends it in the open on the slope instead, as a ramp to jump from. o.cones: [segment, 0..1, side].
  road(H, pts, w, o = {}) {
    const F = H.frame, thick = 0.5, last = pts.length - 1, V3 = THREE.Vector3;
    const pathMat = this._pathMat || (this._pathMat = toon(0xffffff, { params: { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, map: canvasTex(128, 128, (g, cw, ch) => {
      // Poured concrete: pale slabs with a joint across each one and a darker kerb down both edges.
      g.fillStyle = '#d9d3c5'; g.fillRect(0, 0, cw, ch);
      for (let i = 0; i < 320; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(120,112,98,.22)' : 'rgba(255,252,244,.3)'; g.fillRect(Math.random() * cw, Math.random() * ch, 1 + Math.random() * 3, 1 + Math.random() * 3); }
      g.fillStyle = 'rgba(96,90,80,.55)'; g.fillRect(0, 0, 3, ch);
      g.fillStyle = '#b3ac9c'; g.fillRect(0, 0, cw, 11); g.fillRect(0, ch - 11, cw, 11);
      g.fillStyle = '#857f72'; g.fillRect(0, 11, cw, 2); g.fillRect(0, ch - 13, cw, 2);
    }) } }));
    const sideMat = this._pathSide || (this._pathSide = toon(0xa9a293));
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new V3(p[0], p[1], p[2])), false, 'centripetal');
    // At most 1200 points: the longest road on the course needs a few hundred, and an edited overlay must
    // never be able to ask for millions (levels.js bounds step too).
    const line = curve.getSpacedPoints(Math.min(1200, Math.max(2, Math.ceil(curve.getLength() / Math.max(0.25, o.step || 0.6)))));
    // Run the ends onto the ground, level, the way they were heading.
    const lead = (a, b) => { const d = new V3(a.x - b.x, 0, a.z - b.z).normalize(); return new V3(a.x + d.x * 0.9, a.y, a.z + d.z * 0.9); };
    const [l0, l1] = o.lead || [true, true];
    const centre = line.map(p => p.clone());
    if (l0) line.unshift(lead(line[0], line[1]));
    if (!o.kicker && l1) line.push(lead(line[line.length - 1], line[line.length - 2]));
    const n = line.length, side = [], dist = [0];
    for (let i = 0; i < n; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], t = new V3(b.x - a.x, 0, b.z - a.z).normalize();
      side.push(new V3(-t.z, 0, t.x));
      if (i) dist.push(dist[i - 1] + line[i].distanceTo(line[i - 1]));
    }
    // Top and the two edges as strips; the ends are buried in the ground or hang in the open.
    const strip = (off0, off1, y0, y1, uv) => {
      const pos = [], uvs = [], idx = [];
      for (let i = 0; i < n; i++) {
        const p = line[i], s = side[i];
        pos.push(p.x + s.x * off0, p.y + y0, p.z + s.z * off0, p.x + s.x * off1, p.y + y1, p.z + s.z * off1);
        uvs.push(dist[i] / 2.5, uv ? 0 : 0.5, dist[i] / 2.5, uv ? 1 : 0.5);
        if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      return geo;
    };
    const top = new THREE.Mesh(strip(-w / 2, w / 2, 0, 0, true), pathMat); top.receiveShadow = true; H.group.add(top);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(strip(s * w / 2, s * w / 2, 0, -thick, false), sideMat); m.material.side = THREE.DoubleSide; addOutline(m, 0.05); H.group.add(m); }
    const under = new THREE.Mesh(strip(-w / 2, w / 2, -thick, -thick, false), sideMat); H.group.add(under);
    // What the cart and the ball roll on: short slabs along the ribbon, each overlapping the next.
    for (let i = 0; i < n - 1; i++) {
      const a = line[i], b = line[i + 1], run = Math.hypot(b.x - a.x, b.z - a.z), rise = b.y - a.y, L = Math.hypot(run, rise);
      if (L < 1e-4) continue;
      const lq = new THREE.Quaternion().setFromAxisAngle(UP, -Math.atan2(b.z - a.z, b.x - a.x)).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), Math.atan2(rise, run)));
      const cl = new V3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2).add(new V3(0, -thick / 2, 0).applyQuaternion(lq));
      this.world.add(new Collider('box', { pos: F.w(cl.x, cl.y, cl.z), quat: F.q.clone().multiply(lq), half: new V3(L / 2 + 0.12, thick / 2, w / 2), surf: 'fairway', hole: H.i, tag: 'road' }));
    }
    if (o.hang) this.brackets(H, centre, w, thick, o.center);
    if (!o.hang) pts.forEach(([x, y, z], i) => {
      if (o.kicker && i === last) return;
      const rock = make('under_rock'); rock.position.set(x, y - thick + 0.05, z); rock.scale.set(w * 0.5, 3.5, w * 0.5); H.group.add(rock);
      this.solidify(rock, { surf: 'rock', tag: 'cliff', hole: H.i });
    });
    for (const [seg, t, sd] of o.cones || []) {
      const u = (seg + t) / last, p = curve.getPoint(u), tg = curve.getTangent(u); tg.y = 0; tg.normalize();
      this.cone(H, p.x - tg.z * sd * (w / 2 - 0.3), p.y, p.z + tg.x * sd * (w / 2 - 0.3));
    }
    return centre;
  }
  // What a road hanging off the side of the course hangs on: a steel cross-beam under it every few metres and
  // a brace from its inner end back into the cliff (toward +z, the course). Round a tower (center: [x, z]) the
  // beams run in to the tower instead.
  brackets(H, line, w, thick, center) {
    const every = 3.2, beams = [], braces = [];
    let d = 0;
    for (let i = 1; i < line.length; i++) {
      d += line[i].distanceTo(line[i - 1]);
      if (d < every && i < line.length - 1) continue;
      d = 0;
      const p = line[i], a = line[i - 1], t = new THREE.Vector3(p.x - a.x, 0, p.z - a.z).normalize();
      let side = new THREE.Vector3(-t.z, 0, t.x);
      if (center) { if (side.x * (center[0] - p.x) + side.z * (center[1] - p.z) < 0) side.negate(); }
      else if (side.z < 0) side.negate();
      beams.push({ p: new THREE.Vector3(p.x, p.y - thick - 0.08, p.z), t, len: center ? Math.hypot(center[0] - p.x, center[1] - p.z) + w / 2 : w + 0.4, side, mid: center ? Math.hypot(center[0] - p.x, center[1] - p.z) / 2 : 0 });
      if (!center) braces.push({ from: new THREE.Vector3(p.x + side.x * (w / 2 + 0.1), p.y - thick - 0.1, p.z + side.z * (w / 2 + 0.1)), to: new THREE.Vector3(p.x + side.x * (w / 2 + 1.6), p.y - thick - 2.2, p.z + side.z * (w / 2 + 1.6)) });
    }
    const mat = this._steel || (this._steel = toon(0x59606b));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    const beamM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.16, 0.18), mat, beams.length);
    beams.forEach((b, i) => {
      q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.side); pos.copy(b.p).addScaledVector(b.side, b.mid);
      beamM.setMatrixAt(i, m4.compose(pos, q, sc.set(b.len, 1, 1)));
    });
    H.group.add(beamM);
    if (braces.length) {
      const braceM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), mat, braces.length);
      braces.forEach((b, i) => {
        const dir = new THREE.Vector3().subVectors(b.to, b.from), L = dir.length();
        q.setFromUnitVectors(Y, dir.normalize()); pos.addVectors(b.from, b.to).multiplyScalar(0.5);
        braceM.setMatrixAt(i, m4.compose(pos, q, sc.set(1, L, 1)));
      });
      H.group.add(braceM);
    }
  }
  // A parking bay at the green of hole k: a paved apron hanging between the cart road and the pad, with a
  // painted bay in it. Hole-local: x0..x1 along the hole, from the pad's edge out to zOut, at height y.
  // this.bays[k] is what main.js checks the cart against.
  parkingBay(H, k, x0, x1, zOut, y) {
    const zIn = -PAD + 0.4, len = x1 - x0, wid = zIn - zOut, x = (x0 + x1) / 2, z = (zIn + zOut) / 2;
    this.block(H, x0, x1, zOut, zIn, y, y, { thick: 0.5, noRock: true, mat: this._apron || (this._apron = toon(0xcfc8b8)), radius: 0.08 });
    const under = []; for (let j = 0; j <= 6; j++) under.push(new THREE.Vector3(x0 + 0.4 + (len - 0.8) * j / 6, y, zOut + 1));
    this.brackets(H, under, 2, 0.5);
    const tex = this._bayTex || (this._bayTex = canvasTex(256, 160, (g, cw, ch) => {
      g.translate(0, ch); g.scale(1, -1);      // the plane's v runs the other way to the canvas
      g.fillStyle = '#5f6670'; g.fillRect(0, 0, cw, ch);
      for (let i = 0; i < 500; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(30,34,40,.25)' : 'rgba(190,196,204,.18)'; g.fillRect(Math.random() * cw, Math.random() * ch, 2, 2); }
      g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(9, 9, cw - 18, ch - 18);
      g.fillStyle = '#ffd23f'; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(cw - 60 + i * 12, 14); g.lineTo(cw - 52 + i * 12, 14); g.lineTo(cw - 72 + i * 12, ch - 14); g.lineTo(cw - 80 + i * 12, ch - 14); g.fill(); }
      g.fillStyle = '#5f6670'; g.fillRect(cw - 12, 0, 12, ch); g.strokeRect(9, 9, cw - 18, ch - 18);
      g.fillStyle = '#fff'; g.font = '900 110px "Trebuchet MS", system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.translate(cw * 0.38, ch / 2 + 6); g.scale(-1, 1); g.fillText('P', 0, 0);
    }));
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const pl = len - 1, pw = wid - 0.8;
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(pl, pw).rotateX(-Math.PI / 2), toon(0xffffff, { params: { map: tex, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 } }));
    pad.position.set(x, y + 0.015, z); pad.receiveShadow = true; H.group.add(pad);
    // A glow that main.js switches on while the bay is waiting for your cart.
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(pl + 0.4, pw + 0.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0, depthWrite: false }));
    glow.position.set(x, y + 0.035, z); glow.renderOrder = 2; H.group.add(glow);
    // The checkpoint marker: a glowing outline round the bay and a beam of light over it, seen from below.
    const shape = new THREE.Shape(); shape.moveTo(-pl / 2 - 0.25, -pw / 2 - 0.25); shape.lineTo(pl / 2 + 0.25, -pw / 2 - 0.25); shape.lineTo(pl / 2 + 0.25, pw / 2 + 0.25); shape.lineTo(-pl / 2 - 0.25, pw / 2 + 0.25);
    const hole = new THREE.Path(); hole.moveTo(-pl / 2 + 0.1, -pw / 2 + 0.1); hole.lineTo(-pl / 2 + 0.1, pw / 2 - 0.1); hole.lineTo(pl / 2 - 0.1, pw / 2 - 0.1); hole.lineTo(pl / 2 - 0.1, -pw / 2 + 0.1); shape.holes.push(hole);
    const ring = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    ring.position.set(x, y + 0.045, z); ring.renderOrder = 3; H.group.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(pl, pw) * 0.42, Math.min(pl, pw) * 0.5, 14, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    beam.position.set(x, y + 7, z); beam.renderOrder = 3; beam.visible = false; H.group.add(beam);
    this.sign(H, x1 + 2.6, -PAD + 1.2, y, k === NHOLES ? ['CHECKPOINT', 'drive through to finish'] : ['CHECKPOINT ' + holeNumber(k), 'drive through, tee off ' + holeNumber(k + 1)], Math.PI * 0.85);
    // Invisible beams should never push the camera sideways as a cart passes.
    beam.raycast = () => {};
    const bay = { k, frame: H.frame, x, y, z, hx: pl / 2, hz: pw / 2, glow, ring, beam, p: H.frame.w(x, y, z), yaw: H.frame.yaw, side: H.frame.in.clone() };
    this.bays[k] = bay;
    if (k === NHOLES) this.parking = bay;
    return bay;
  }
  // Is this world position inside bay k?
  inBay(p, k) {
    const B = this.bays && this.bays[k]; if (!B) return false;
    const l = B.frame.local(p, new THREE.Vector3());
    return Math.abs(l.x - B.x) < B.hx && Math.abs(l.z - B.z) < B.hz && Math.abs(l.y - B.y) < 1;
  }
  // A big fat traffic cone you have to steer round.
  cone(H, x, y, z) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(0.72);
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.95, 16), toon(0xff7a2e)); body.position.y = 0.5; body.castShadow = true; addOutline(body, 0.025); g.add(body);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.175, 0.16, 16), toon(0xffffff)); band.position.y = 0.55; g.add(band);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.72), toon(0xff7a2e)); foot.position.y = 0.03; g.add(foot);
    H.group.add(g);
    this.world.add(new Collider('cyl', { pos: H.frame.w(x, y + 0.45, z), r: 0.22, hh: 0.45, surf: 'stone', hole: H.i, tag: 'cone' }));
  }

  // The back nine uses the original spiral road.
  ringRoad() {
    this.puzzles = { gates: [], plates: [], bridges: [], bumpers: [], rocks: [], wreckers: [], lifts: [] };
    this.bays = [null]; this.cartRoute = [null];
    const OFF = [16.5, 16.5, 12.5, 12.5, 12.5, 12.5, 12.5, 12.5, 12.5, 12.5];
    const WIDE = [0, 2.8, 2.6, 2.4, 2.4, 2.6, 2.4, 2.2, 2.2, 2.0];
    for (let n = 1; n <= NHOLES; n++) {
      const H = this.H[n - 1], off = OFF[n], w = WIDE[n], pa = OFF[n - 1];
      const P = (x, y, dz = 0) => [x, y, -off + dz];
      const corner = n === 1 ? [[-1, 0, -2.5], [6, 0, -5], [11, 0, -12]]
        : [[-pa, 0, -2], ...[0, 30, 60, 90].map(d => { const a = d * Math.PI / 180; return [-PAD - (pa - PAD) * Math.cos(a), 0, -PAD - (off - PAD) * Math.sin(a)]; })];
      const end = [P(72, RISE), P(n === NHOLES ? 84 : 82, RISE)];
      const route = [];
      const road = (pts, o = {}) => {
        const line = this.road(H, pts, o.w || w, { step: 1, hang: true, ...o });
        if (!o.noRoute) route.push(...line.filter((p, i) => i % 2 === 0 || i === line.length - 1).map(p => H.frame.w(p.x, p.y, p.z)));
        return line;
      };
      const lin = (pts, x) => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const a = pts[i - 1], b = pts[i], t = (x - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t; } return pts[pts.length - 1][1]; };
      const layout = { off, w, P, corner, end, road, lin };
      this.rec?.begin('road', H);      // level overlay (js/levels.js): this road and bay belong to hole n
      buildBackRoad(this, H, layout);
      this.parkingBay(H, n, 73, 83, -off - w / 2 - 0.5, RISE);
      this.rec?.end();
      this.cartRoute[n] = route;
    }
  }
  // A striped barrier arm across the road, on a post at side s (+1: the course side). It lifts for a few
  // seconds when a cart near it honks.
  boomGate(H, x, z, y, len = 2.6, s = -1) {
    const F = H.frame, pz = z + s * (len / 2 + 0.25), root = new THREE.Group(); root.position.set(x, y, pz); H.group.add(root);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.2, 12), toon(0xffcf33)); post.position.y = 0.6; post.castShadow = true; addOutline(post, 0.03); root.add(post);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.7), toon(0x59606b)); foot.position.y = -0.15; root.add(foot);
    const arm = new THREE.Group(); arm.position.y = 0.9; root.add(arm);
    const bar = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.14, len + 0.3, 2, 0.05), toon(0xffffff, { params: { map: stripeTex } }));
    bar.position.z = -s * (len + 0.3) / 2; bar.castShadow = true; addOutline(bar, 0.02); arm.add(bar);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), toon(0xff3b30, { unique: true, emissive: 0xff3b30, emissiveIntensity: 0.8 })); light.position.y = 1.25; root.add(light);
    this.world.add(new Collider('cyl', { pos: F.w(x, y + 0.6, pz), r: 0.2, hh: 0.6, surf: 'metal', hole: H.i, tag: 'gatepost' }));
    const col = this.world.add(new Collider('box', { pos: F.w(x, y + 0.9, z), quat: F.q.clone(), half: new THREE.Vector3(0.1, 0.12, len / 2 + 0.1), surf: 'metal', hole: H.i, tag: 'gate' }));
    // The arm is too high for the cart's bumpers to feel it as a wall (they would slide under it like a
    // ceiling), so a road-wide stop under it, from wheel height to the arm, is what actually stops carts and
    // golfers. The ball ignores it and only bounces off the arm itself.
    const stop = this.world.add(new Collider('box', { pos: F.w(x, y + 0.65, z), quat: F.q.clone(), half: new THREE.Vector3(0.3, 0.4, len / 2 + 0.1), surf: 'metal', hole: H.i, tag: 'gatestop' }));
    const g = { p: F.w(x, y, z), open: 0, until: -9, col, stop };
    this.animators.push(() => { arm.rotation.x = s * g.open * 1.45; light.material.color.setHex(g.open > 0.5 ? 0x3ddc84 : 0xff3b30); light.material.emissive.setHex(g.open > 0.5 ? 0x3ddc84 : 0xff3b30); });
    this.puzzles.gates.push(g);
    return g;
  }
  // A goose that walks back and forth across a road (z0 +- reach), pausing at each end to think about it.
  patrolGoose(H, x, y, z0, reach, speed, phase) {
    const gz = make('goose', { outline: 0.02 }); H.group.add(gz);
    const at = t => { const s = Math.sin(t * speed + phase); return new THREE.Vector3(x, y, z0 + reach * Math.sign(s) * Math.min(1, Math.abs(s) * 1.6)); };
    const col = this.world.add(new Collider('cyl', { r: 0.34, hh: 0.4, surf: 'goose', tag: 'goose', hole: H.i, motion: (t, c) => { const l = at(t); c.pos.copy(H.frame.w(l.x, l.y + 0.4, l.z)); } }));
    col.goose = gz;
    this.animators.push(t => {
      const a = at(t), b = at(t + 0.05);
      gz.position.copy(a); gz.position.y += Math.abs(Math.sin(t * 9 + phase)) * 0.05;
      if (b.distanceToSquared(a) > 1e-6) gz.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      gz.rotation.z = Math.sin(t * 9 + phase) * 0.12;
      const hk = gz.userData.honk || 0; if (hk > 0) { gz.userData.honk = hk - 0.016; gz.scale.setScalar(1 + Math.sin(hk * 30) * 0.08); }
    });
  }
  // One more pinball bumper (the cart gets batted away by main.js; the ball bounces off the rubber). Raised
  // (y), it stands on a little steel disc hanging off the edge of the road.
  bumper(H, x, z, y = 0) {
    const b = make('bumper', { outline: 0.03 }); b.position.set(x, y, z); H.group.add(b);
    const col = this.world.add(new Collider('cyl', { pos: H.frame.w(x, y + 0.35, z), r: 0.8, hh: 0.35, surf: 'rubber', tag: 'bumper', hole: H.i }));
    col.mesh = b;
    if (y) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.8, 0.3, 20), this._steel || (this._steel = toon(0x59606b))); disc.position.set(x, y - 0.15, z); addOutline(disc, 0.03); H.group.add(disc);
      this.world.add(new Collider('cyl', { pos: H.frame.w(x, y - 0.15, z), r: 0.95, hh: 0.15, surf: 'metal', hole: H.i }));
    }
    this.animators.push((t, dt) => {
      const f = b.userData.flash = Math.max(0, (b.userData.flash || 0) - dt * 4);
      b.scale.set(1 + f * 0.15, 1 - f * 0.1, 1 + f * 0.15);
      b.traverse(o => { if (o.isMesh && o.material.emissive && /bumper_top/i.test(o.material.name)) o.material.emissiveIntensity = 0.6 + f * 2.5; });
    });
    return col;
  }
  // A drawbridge from x0 to x1 at height y, hinged at the far end (x1). Up, it stands near vertical on the
  // far side and the road in front of you ends in the air; a pressure plate brings it down.
  drawbridge(H, x0, x1, y, z, w) {
    const F = H.frame, L = x1 - x0, b = { down: 0, until: -9, hold: 6, hinge: F.w(x1, y, z) };
    const deck = new THREE.Group();
    const plank = new THREE.Mesh(new RoundedBoxGeometry(L, 0.3, w, 2, 0.08), woodMat); plank.castShadow = true; plank.receiveShadow = true; addOutline(plank, 0.04); deck.add(plank);
    for (const s of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.12, 0.12), toon(0xffffff, { params: { map: hazardTex } })); rail.position.set(0, 0.2, s * (w / 2 - 0.06)); deck.add(rail); }
    const ang = () => (1 - b.down) * 1.32;
    const { col } = this.mover(H, { size: [L, 0.3, w], surf: 'wood', tag: 'bridge', visual: deck, motion: (t, c) => {
      const a = ang(), lq = _q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -a);
      c.pos.copy(F.w(x1 - Math.cos(a) * L / 2, y - 0.15 + Math.sin(a) * L / 2, z)); c.quat.copy(F.q).multiply(lq);
    } });
    b.col = col;
    // A pair of posts at the hinge.
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 2.4, 10), toon(0x6d5a44)); p.position.set(x1 + 0.3, y + 0.9, z + s * (w / 2 + 0.2)); p.castShadow = true; addOutline(p, 0.03); H.group.add(p); }
    this.puzzles.bridges.push(b);
    return b;
  }
  // A plate in the road. A cart rolling over it lowers the bridge for bridge.hold seconds; a rock plate
  // (o.rock) ignores carts and holds the bridge down for as long as a rock sits on it.
  pressurePlate(H, x, y, z, bridge, o = {}) {
    const plate = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.1, 1.6, 2, 0.03), toon(0xffcf33, { unique: true, emissive: 0xffcf33, emissiveIntensity: 0.2 }));
    plate.position.set(x, y + 0.04, z); plate.receiveShadow = true; addOutline(plate, 0.02); H.group.add(plate);
    const pl = { p: H.frame.w(x, y, z), on: false, bridge, mesh: plate, y, rock: !!o.rock };
    this.puzzles.plates.push(pl);
    return pl;
  }
  // A boulder sitting in the road. Carts (and golfers, slowly) shove it; it slides to a stop, and drops off
  // any edge it is pushed over, coming back to where it started a little later.
  pushRock(H, x, y, z) {
    const r = 0.5, mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), toon(0x8d8174));
    mesh.castShadow = true; mesh.receiveShadow = true; addOutline(mesh, 0.03); this.scene.add(mesh);
    const home = H.frame.w(x, y + r, z);
    const rock = { r, home, p: home.clone(), v: new THREE.Vector3(), mesh, lost: 0, grounded: true, pushT: -9, by: null };
    rock.col = this.world.add(new Collider('sph', { r: r * 0.95, surf: 'rock', tag: 'pushrock', hole: H.i, motion: (t, c) => c.pos.copy(rock.p) }));
    mesh.position.copy(rock.p);
    this.puzzles.rocks.push(rock);
    return rock;
  }
  // A platform that goes up and down a shaft between y0 and y1 by itself: wait at the bottom, rise, wait at
  // the top, come down.
  lift(H, x0, x1, z, y0, y1, w) {
    const F = H.frame, L = x1 - x0, T = [2.8, 2.4, 2.8, 2.4], cyc = T[0] + T[1] + T[2] + T[3];
    const sm = u => u * u * (3 - 2 * u);
    const at = t => { let u = ((t % cyc) + cyc) % cyc; if (u < T[0]) return 0; u -= T[0]; if (u < T[1]) return sm(u / T[1]); u -= T[1]; if (u < T[2]) return 1; u -= T[2]; return 1 - sm(u / T[3]); };
    const { col } = this.mover(H, { size: [L, 0.4, w], surf: 'metal', tag: 'lift', mat: toon(0x9db4cf), under: false, motion: (t, c) => { c.pos.copy(F.w((x0 + x1) / 2, y0 + (y1 - y0) * at(t) - 0.2, z)); c.quat.copy(F.q); } });
    const mat = this._steel || (this._steel = toon(0x59606b));
    for (const px of [x0 - 0.15, x1 + 0.15]) for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, y1 - y0 + 2.6, 0.14), mat); rail.position.set(px, (y0 + y1) / 2 + 0.3, z + s * (w / 2 + 0.15)); addOutline(rail, 0.02); H.group.add(rail);
    }
    const lift = { col, at, y0, y1, p: F.w((x0 + x1) / 2, y0, z) };
    this.puzzles.lifts.push(lift);
    return lift;
  }
  // A wrecking ball on a boom from a post on the course side, swinging across the road at (x, y).
  wrecker(H, x, y, z, w) {
    const F = H.frame, Lr = 3, top = y + 3.7, amp = 1.0, spd = 1.45, R = 0.6, pz = z + w / 2 + 0.6;
    const wr = { a: 0, R, col: null, vel: new THREE.Vector3(), hitT: -9 };
    const mat = this._steel || (this._steel = toon(0x59606b));
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, top - y + 0.4, 10), mat); post.position.set(x, (y + top) / 2, pz); post.castShadow = true; addOutline(post, 0.03); H.group.add(post);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.7), mat); foot.position.set(x, y - 0.15, pz); H.group.add(foot);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, pz - z + 0.4), mat); boom.position.set(x, top + 0.1, (pz + z) / 2); addOutline(boom, 0.02); H.group.add(boom);
    this.world.add(new Collider('cyl', { pos: F.w(x, (y + top) / 2, pz), r: 0.2, hh: (top - y) / 2, surf: 'metal', hole: H.i, tag: 'gatepost' }));
    const pend = new THREE.Group(); pend.position.set(x, top, z); H.group.add(pend);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, Lr, 6), mat); chain.position.y = -Lr / 2; pend.add(chain);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), toon(0x2d3138)); ball.position.y = -Lr; ball.castShadow = true; addOutline(ball, 0.04); pend.add(ball);
    wr.col = this.world.add(new Collider('sph', { r: R, surf: 'metal', tag: 'wrecker', hole: H.i, motion: (t, c) => {
      const a = amp * Math.sin(t * spd + x), da = amp * spd * Math.cos(t * spd + x);
      wr.a = a;
      c.pos.copy(F.w(x, top - Lr * Math.cos(a), z + Lr * Math.sin(a)));
      wr.vel.copy(F.in).multiplyScalar(Lr * Math.cos(a) * da).addScaledVector(UP, Lr * Math.sin(a) * da);
    } }));
    wr.col.step(0, 1 / 60);
    this.animators.push(() => { pend.rotation.x = -wr.a; });
    this.puzzles.wreckers.push(wr);
    return wr;
  }
  // Every frame, from main.js: where the carts are (world positions), whether one of them honked here, and
  // what can shove a rock: [{ x, y, z, r, vx, vz, cart, who }] (y at their feet or wheels).
  driveTick(dt, carts, honks, pushers = []) {
    const P = this.puzzles; if (!P) return [];
    const said = [];
    for (const g of P.gates) {
      if (honks.some(h => h.distanceTo(g.p) < 10)) { if (this.t > g.until) said.push(['gate', g.p]); g.until = this.t + 4; }
      const want = this.t < g.until ? 1 : 0;
      g.open = THREE.MathUtils.clamp(g.open + THREE.MathUtils.clamp(want - g.open, -dt * 1.4, dt * 2.5), 0, 1);
      g.col.enabled = g.stop.enabled = g.open < 0.4;
    }
    for (const k of P.rocks) this.rockStep(k, dt, pushers, said);
    for (const pl of P.plates) {
      const on = pl.rock ? P.rocks.some(k => k.lost <= 0 && Math.hypot(k.p.x - pl.p.x, k.p.z - pl.p.z) < 0.85 && Math.abs(k.p.y - k.r - pl.p.y) < 0.5)
        : carts.some(c => Math.hypot(c.x - pl.p.x, c.z - pl.p.z) < 1.1 && Math.abs(c.y - pl.p.y) < 1);
      if (on && !pl.on) { if (!pl.rock) pl.bridge.until = this.t + pl.bridge.hold; said.push(['plate', pl.p]); }
      if (on && pl.rock) pl.bridge.until = Math.max(pl.bridge.until, this.t + 0.5);
      pl.on = on; pl.mesh.position.y = pl.y + (on ? 0 : 0.04);
      pl.mesh.material.emissiveIntensity = on ? 0.9 : 0.2;
    }
    for (const b of P.bridges) {
      const want = this.t < b.until ? 1 : 0, was = b.down;
      b.down = THREE.MathUtils.clamp(b.down + THREE.MathUtils.clamp(want - b.down, -dt * 0.7, dt * 1.1), 0, 1);
      if (was >= 1 && b.down < 1) said.push(['bridge', b.hinge]);
    }
    return said;
  }
  rockStep(k, dt, pushers, said) {
    if (k.lost > 0) {
      k.lost -= dt;
      if (k.lost > 0) return;
      k.p.copy(k.home); k.v.set(0, 0, 0); k.grounded = true; k.mesh.visible = true; said.push(['rockback', k.p.clone()]);
    }
    for (const q of pushers) {
      const dx = k.p.x - q.x, dz = k.p.z - q.z, d = Math.hypot(dx, dz), R = k.r + q.r;
      if (d >= R || d < 1e-4 || Math.abs(k.p.y - k.r - q.y) > 0.8) continue;
      const nx = dx / d, nz = dz / d;
      k.p.x += nx * (R - d); k.p.z += nz * (R - d);
      const vn = q.vx * nx + q.vz * nz, kv = k.v.x * nx + k.v.z * nz;
      if (vn > kv) { k.v.x += nx * (vn - kv) * 1.05; k.v.z += nz * (vn - kv) * 1.05; }
      if (q.cart) q.cart.speed *= Math.exp(-dt * 1.5);
      k.by = q.who; k.pushT = this.t;
    }
    k.col.enabled = false;
    const g = this.world.groundAt(k.p.x, k.p.y + 0.2, k.p.z, k.grounded ? k.r + 0.65 : k.r + 0.2 + Math.max(0, -k.v.y * dt), true);
    k.col.enabled = true;
    const bottom = k.p.y - k.r;
    if (k.grounded && g && g.y > bottom - 0.45 && g.y < bottom + 0.35) {
      k.p.y = g.y + k.r; k.v.y = 0;
      const sp = Math.hypot(k.v.x, k.v.z), fr = 4.5 * dt;
      if (sp <= fr) k.v.x = k.v.z = 0; else { k.v.x *= 1 - fr / sp; k.v.z *= 1 - fr / sp; }
    } else if (!k.grounded && g && bottom <= g.y + 0.02 && k.v.y <= 0) {
      k.p.y = g.y + k.r; k.v.y = 0; k.grounded = true; said.push(['rockland', k.p.clone()]);
    } else {
      k.grounded = false; k.v.y -= 11 * dt;
    }
    k.p.addScaledVector(k.v, dt);
    const sp = Math.hypot(k.v.x, k.v.z);
    if (sp > 0.01) { _a.set(k.v.z, 0, -k.v.x).normalize(); k.mesh.rotateOnWorldAxis(_a, sp * dt / k.r); }
    k.mesh.position.copy(k.p);
    if (k.p.y < k.home.y - 12) { k.lost = 2.5; k.mesh.visible = false; said.push(['rocklost', k.p.clone()]); }
  }
  decorate() {
    const sp = make('spire', { outline: 0.15 });
    sp.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    this.scene.add(sp); this.camBlockers.push(sp);
    this.solidify(sp, { surf: 'rock', tag: 'cliff', cell: 4 });
  }

  // Which hole is the ball playing? Strips and green pads belong to their hole; on a tee pad the
  // ball near the green belongs to the previous hole. The current hole wins ties.
  // Auto-aim target for a ball on hole i: the next waypoint at least 6 m ahead, else the cup.
  aimFor(i, p) {
    const H = this.holes[i]; if (!H) return null;
    const l = H.frame.local(p, _a);
    for (const [x, z, y = 0] of H.aims || []) if (x > l.x + 6) return H.frame.w(x, y, z);
    return H.cup;
  }
  chuteAt(p) { return !backNine && inFlume(p); }
  holeAt(p, current) {
    if (!backNine) return ascentHoleAt(p, current);
    const found = [];
    for (let i = 1; i <= NHOLES; i++) {
      const l = frames[i].local(p, _a);
      if (l.x < -PAD - 1.5 || l.x > SIDE + PAD + 1.5 || l.z < -PAD - 7 || l.z > PAD + 7 || l.y < -4 || l.y > RISE + 6) continue;
      if (l.x < PAD + 0.5 && i > 1) {
        const c = this.holes[i - 1].cupLocal;
        if (c && Math.hypot(l.x - c.x, l.z - c.z) < 6.8) { found.push(i - 1); continue; }
      }
      found.push(i);
    }
    if (found.includes(current)) return current;
    return found.length ? Math.min(...found) : null;
  }
  // New wind for every shot: a random strength in the hole's range, blowing either way.
  rerollWind() {
    for (const w of this.winds) { const [a, b] = w.gust.range; w.gust.v = (Math.random() < 0.5 ? -1 : 1) * (a + Math.random() * (b - a)); }
  }
  windFor(hole, out) {
    const w = this.winds.find(z => z.hole === hole);
    if (!w) return null;
    out.copy(w.frame.in).multiplyScalar(w.f());
    return w;
  }
  windAt(p, out) {
    out.set(0, 0, 0);
    for (const w of this.winds) {
      const l = w.frame.local(p, _a);
      if (l.x < w.x0 || l.x > w.x1 || l.z < w.z0 || l.z > w.z1 || l.y < w.y0 || l.y > w.y1) continue;
      out.addScaledVector(w.frame.in, w.f());
    }
    return out;
  }
  // Scatter grass tufts: thick over the rough, and in a fringe along every lawn edge that drops away
  // (never on the line of play in the middle of a fairway, on greens, tees, bunkers or water).
  grow() {
    const lawns = this.lawns || [], per = new Map(), p = new THREE.Vector3(), q = new THREE.Vector3();
    const fair = [new THREE.Color().setRGB(0.42, 0.80, 0.30, THREE.SRGBColorSpace), new THREE.Color().setRGB(0.35, 0.71, 0.25, THREE.SRGBColorSpace)];
    const rough = [new THREE.Color().setRGB(0.30, 0.62, 0.22, THREE.SRGBColorSpace), new THREE.Color().setRGB(0.25, 0.53, 0.19, THREE.SRGBColorSpace)];
    const inZone = (H, x, z) => this.zones.some(zn => {
      if (zn.frame !== H.frame) return false;
      const dx = x - zn.x, dz = z - zn.z, c = Math.cos(zn.rot), s = Math.sin(zn.rot);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      return (lx / (zn.rx * 1.15 + 0.4)) ** 2 + (lz / (zn.rz * 1.15 + 0.4)) ** 2 < 1;
    });
    const plant = (L, x, z, scale, cols) => {
      const t = (x - L.x0) / (L.x1 - L.x0), y = L.y0 + (L.y1 - L.y0) * t;
      L.H.frame.w(x, y + 1.5, z, p);
      const g = this.world.groundAt(p.x, p.y, p.z, 3);
      if (!g || g.col !== L.col || Math.abs(g.y - (L.H.frame.o.y + y)) > 0.25) return;
      if (inZone(L.H, x, z)) return;
      const list = per.get(L.H.group) || per.set(L.H.group, []).get(L.H.group);
      const c = cols[(Math.random() * 2) | 0].clone().multiplyScalar(0.9 + Math.random() * 0.2);
      list.push({ x, y: y - 0.02, z, s: scale * (0.7 + Math.random() * 0.6), r: Math.random() * 6.28, c });
    };
    // Does the ground fall away just past (x, z) in direction (dx, dz)?
    const edge = (L, x, z, dx, dz) => {
      const t = (x - L.x0) / (L.x1 - L.x0), y = L.y0 + (L.y1 - L.y0) * t;
      L.H.frame.w(x + dx * 0.9, y + 1, z + dz * 0.9, q);
      const g = this.world.groundAt(q.x, q.y, q.z, 2.2);
      return !g;
    };
    for (const L of lawns) {
      const lx = L.x1 - L.x0, lz = L.z1 - L.z0;
      if (L.rough) {
        const n = Math.round(lx * lz * 2);
        for (let i = 0; i < n; i++) plant(L, L.x0 + 0.3 + Math.random() * (lx - 0.6), L.z0 + 0.3 + Math.random() * (lz - 0.6), 1.15, rough);
      }
      // Fringe along the four sides, only where the lawn ends in a drop.
      const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      for (const [sx, sz] of sides) {
        const len = sx ? lz : lx, n = Math.round(len * 4);
        for (let i = 0; i < n; i++) {
          const u = Math.random(), d = 0.2 + Math.random() ** 1.6 * 0.9;
          const x = sx ? (sx < 0 ? L.x0 + d : L.x1 - d) : L.x0 + u * lx;
          const z = sz ? (sz < 0 ? L.z0 + d : L.z1 - d) : L.z0 + u * lz;
          if (!edge(L, x, z, sx, sz)) continue;
          plant(L, x, z, 1 - d * 0.35, L.rough ? rough : fair);
        }
      }
    }
    const geo = tuftGeometry(), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
    this.grass = [];
    for (const [group, list] of per) {
      const im = new THREE.InstancedMesh(geo, grassMat, list.length);
      list.forEach((t, i) => {
        qt.setFromAxisAngle(UP, t.r); sc.set(t.s, t.s, t.s);
        im.setMatrixAt(i, m4.compose(p.set(t.x, t.y, t.z), qt, sc)); im.setColorAt(i, t.c);
      });
      im.receiveShadow = true; im.castShadow = false; im.raycast = () => {};
      im.computeBoundingSphere();
      group.add(im); this.grass.push(im);
    }
  }
  update(t, dt) {
    this.t = t;
    this.timeU.value = t;
    waterMat.userData.uTime.value = t;
    grassMat.userData.t.value = t;
    for (const a of this.animators) a(t, dt);
  }
  timeU = { value: 0 };
}
