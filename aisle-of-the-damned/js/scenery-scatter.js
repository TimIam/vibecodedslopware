// Scatter for the scenery: the props atlas (assets/blockout/env_props.glb) instanced in chunks so whole
// stretches of forest cull together, procedural grass, wind sway, ambient particles, light pools, cloud shadow.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ATLAS_URL = new URL('../assets/blockout/env_props.glb', import.meta.url).href;
export const uTime = { value: 0 };
export const uWind = { value: 1 };

// ---------------------------------------------------------------- see-through near the hero
// Whatever stands between the camera and the hero (a tree, a roof, a wall) is cut away in a dithered window
// round the hero, so you never lose yourself behind the scenery. uFade: the hero's chest in view space (xyz) and
// the strength (w, 0 = off); uFadeR: where the window is fully open and where it ends (metres on screen).
export const uFade = { value: new THREE.Vector4(0, 0, 0, 0) };
export const uFadeR = { value: new THREE.Vector2(1.15, 2.5) };
function fadeShader(s) {
  s.uniforms.uFade = uFade; s.uniforms.uFadeR = uFadeR;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFadeV;')
    .replace('#include <project_vertex>', '#include <project_vertex>\n  vFadeV = mvPosition.xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFadeV; uniform vec4 uFade; uniform vec2 uFadeR;')
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uFade.w > 0.0) {
        vec2 fd = vFadeV.xy - uFade.xy; fd.y *= fd.y < 0.0 ? 2.0 : 0.8;      // nothing below the feet can hide you: the floor in front stays whole
        float fk = (1.0 - smoothstep(uFadeR.x, uFadeR.y, length(fd))) * smoothstep(1.0, 2.6, vFadeV.z - uFade.z) * uFade.w;
        if (fk > 0.004 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < fk * 1.08) discard;
      }`);
}
// Give a material the window. Safe to call again; keeps whatever onBeforeCompile the material already has.
export function seeThrough(mat) {
  if (!mat || !mat.isMeshStandardMaterial || mat.userData.seeThrough) return mat;
  mat.userData.seeThrough = true;
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (s, r) => { prev?.call(mat, s, r); fadeShader(s); };
  mat.customProgramCacheKey = () => (key ? key.call(mat) : '') + '|fade';
  mat.needsUpdate = true;
  return mat;
}

// ---------------------------------------------------------------- materials
function windPatch(mat, a, b, upNormals = false) {
  // sway in the instance's own space: a * height + b * height^2, phase from where the instance stands
  mat.onBeforeCompile = s => {
    s.uniforms.uTime = uTime; s.uniforms.uWind = uWind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        { vec3 ip = instanceMatrix[3].xyz; float hgt = max(0.0, transformed.y);
          float sw = sin(uTime * 1.3 + ip.x * 0.31 + ip.z * 0.23) * 0.6 + sin(uTime * 2.7 + ip.x * 0.83 - ip.z * 0.57) * 0.3 + 0.25;
          float amt = (${a.toFixed(4)} * hgt + ${b.toFixed(4)} * hgt * hgt) * uWind * sw;
          transformed.x += amt; transformed.z += amt * 0.6; }
      #endif`);
    // leaves and blades are lit the same from both sides (no dark backs)
    if (upNormals) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  mat.customProgramCacheKey = () => `wind-${a}-${b}-${upNormals}`;
  return mat;
}
const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, ...o });
export const MATS = {
  env: std({}), env_ds: std({ side: THREE.DoubleSide }),
  tree: windPatch(std({}), 0.004, 0.0035), tree_ds: windPatch(std({ side: THREE.DoubleSide }), 0.004, 0.0035),
  plant: windPatch(std({ side: THREE.DoubleSide }), 0.03, 0.12, true),
  grass: windPatch(std({ side: THREE.DoubleSide, roughness: 1 }), 0.02, 0.5, true),
  water: new THREE.MeshStandardMaterial({ color: '#3f9ab0', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.86 }),
};
for (const k of ['env', 'env_ds', 'tree', 'tree_ds']) seeThrough(MATS[k]);
const SWAY_TREE = /^(tree_(?!crystal|burnt|dead)|cactus)/, SWAY_PLANT = /^(bush|fern|reeds|grass|wheat|flowers|hedge|lilypad|coral)/;

// ---------------------------------------------------------------- atlas
let atlasP = null, atlasDone = false;
const parts = new Map();          // prop name -> [{ geometry, material, glow }]
export const glowMats = new Map();   // glow material name -> material (scenery brightens them at night)
export function loadAtlas() {
  if (atlasP) return atlasP;
  atlasP = new Promise(res => {
    new GLTFLoader().load(ATLAS_URL, g => {
      for (const node of g.scene.children) {
        const list = [];
        node.updateMatrixWorld(true);
        node.traverse(m => {
          if (!m.isMesh) return;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            const name = mat.name || 'env';
            let use;
            if (name.startsWith('glow_')) { if (!glowMats.has(name)) { mat.userData.base = mat.emissiveIntensity; glowMats.set(name, seeThrough(mat)); } use = glowMats.get(name); }
            else if (name === 'water') use = MATS.water;
            else { const ds = name === 'env_ds'; use = SWAY_TREE.test(node.name) ? (ds ? MATS.tree_ds : MATS.tree) : SWAY_PLANT.test(node.name) ? MATS.plant : (ds ? MATS.env_ds : MATS.env); }
            list.push({ geometry: m.geometry, material: use, glow: name.startsWith('glow_') });
          }
        });
        parts.set(node.name, list);
      }
      atlasDone = true; res(parts);
    }, undefined, e => { console.warn('scenery: props atlas missing', e?.message || e); atlasDone = true; res(parts); });
  });
  return atlasP;
}
export const hasProp = name => parts.has(name);

// ---------------------------------------------------------------- instancing in chunks
const CHUNK = 44;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
// items: [{ x, y, z, rot, s, sy, color, tilt }]. Returns a Group (filled when the atlas has loaded).
export function scatter(name, items, { cast = true, receive = true, chunk = CHUNK, geometry = null, material = null } = {}) {
  const group = new THREE.Group(); group.name = 'scatter:' + name;
  if (!items.length) return group;
  const build = list => {
    if (!list || !list.length) return;
    const cells = new Map();
    for (const it of items) { const k = Math.floor(it.x / chunk) + ',' + Math.floor(it.z / chunk); let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(it); }
    for (const arr of cells.values()) for (const part of list) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, arr.length);
      const colored = arr.some(it => it.color) && !part.glow;
      arr.forEach((it, i) => {
        _e.set(it.tilt || 0, it.rot || 0, it.tiltZ || 0, 'YXZ'); _q.setFromEuler(_e);
        const s = it.s ?? 1; _s.set(s, s * (it.sy ?? 1), s); _p.set(it.x, it.y || 0, it.z);
        im.setMatrixAt(i, _m.compose(_p, _q, _s));
        if (colored) im.setColorAt(i, it.color ? _c.set(it.color) : _c.set(0xffffff));
      });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = cast && !part.glow; im.receiveShadow = receive;
      im.computeBoundingSphere();
      group.add(im);
    }
  };
  // once the atlas is in, build now: the streamer times each call and must not have the work slip into a promise
  if (geometry) build([{ geometry, material }]); else if (atlasDone) build(parts.get(name)); else loadAtlas().then(() => build(parts.get(name)));
  return group;
}

// ---------------------------------------------------------------- grass
let grassGeo = null;
export function grassGeometry() {
  if (grassGeo) return grassGeo;
  const pos = [], col = [], nor = [], idx = [];
  const blades = 9;
  for (let b = 0; b < blades; b++) {
    const a = b / blades * Math.PI * 2 + (b % 2) * 0.6, r = 0.04 + (b % 3) * 0.07, h = 0.24 + ((b * 7) % 5) * 0.04, lean = 0.08 + (b % 3) * 0.06;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r, dx = Math.cos(a), dz = Math.sin(a), px = -dz * 0.05, pz = dx * 0.05, k = pos.length / 3;
    const add = (x, y, z, v) => { pos.push(x, y, z); col.push(v, v, v); nor.push(dx * 0.12, 1, dz * 0.12); };
    add(bx - px, 0, bz - pz, 0.7); add(bx + px, 0, bz + pz, 0.7);
    add(bx - px * 0.75 + dx * lean * 0.45, h * 0.55, bz - pz * 0.75 + dz * lean * 0.45, 0.88); add(bx + px * 0.75 + dx * lean * 0.45, h * 0.55, bz + pz * 0.75 + dz * lean * 0.45, 0.88);
    add(bx + dx * lean, h, bz + dz * lean, 1.06);
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  grassGeo = new THREE.BufferGeometry();
  grassGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); grassGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  grassGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); grassGeo.setIndex(idx);
  return grassGeo;
}

// ---------------------------------------------------------------- ambient particles
// kinds: motes, fireflies, spores, snow, embers, dust, leaves. One Points cloud that wraps around the view.
const FX = {
  // (dungeon snow reads as stars against the void, so scenery.js keeps its count down)
  motes: { size: 5, speed: [0.15, 0.1, 0.12], rise: 0.05, add: true, alpha: 0.38, twinkle: 0.6, h: [0.3, 5] },
  fireflies: { size: 8, speed: [0.5, 0.25, 0.5], rise: 0, add: true, alpha: 1.0, twinkle: 1.0, h: [0.4, 3.2] },
  spores: { size: 7, speed: [0.2, 0.12, 0.2], rise: 0.22, add: true, alpha: 0.8, twinkle: 0.5, h: [0.2, 6] },
  snow: { size: 6, speed: [0.5, 0.0, 0.3], rise: -1.3, add: false, alpha: 0.9, twinkle: 0.0, h: [0, 12] },
  embers: { size: 6, speed: [0.5, 0.2, 0.4], rise: 0.9, add: true, alpha: 1.0, twinkle: 0.8, h: [0, 8] },
  dust: { size: 4.5, speed: [0.9, 0.05, 0.4], rise: 0.02, add: false, alpha: 0.32, twinkle: 0.2, h: [0.1, 4] },
  leaves: { size: 8, speed: [1.1, 0.1, 0.5], rise: -0.5, add: false, alpha: 0.9, twinkle: 0.0, h: [0, 9] },
};
export function particles(kind, color, count) {
  const F = FX[kind] || FX.motes, n = Math.max(1, Math.floor(count));
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) seed[i] = Math.random();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: F.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uTime, uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(46, F.h[1] - F.h[0], 46) }, uBase: { value: F.h[0] }, uColor: { value: new THREE.Color(color) },
      uSize: { value: F.size }, uSpeed: { value: new THREE.Vector3(...F.speed) }, uRise: { value: F.rise }, uAlpha: { value: F.alpha }, uTwinkle: { value: F.twinkle }, uScale: { value: 1 }, uGain: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uBase, uSize, uRise, uTwinkle, uScale; uniform vec3 uCenter, uBox, uSpeed; varying float vA;
      void main(){
        float t = uTime;
        vec3 p = aSeed.xyz * uBox;
        p.x += sin(t * (0.3 + aSeed.w) + aSeed.y * 40.0) * uSpeed.x * 2.0 + t * uSpeed.x * (0.4 + aSeed.w);
        p.z += cos(t * (0.25 + aSeed.x) + aSeed.z * 31.0) * uSpeed.z * 2.0 + t * uSpeed.z * (0.3 + aSeed.y) * 0.5;
        p.y += sin(t * 0.7 + aSeed.w * 30.0) * uSpeed.y * 2.0 + t * uRise * (0.5 + aSeed.w);
        vec3 c = uCenter - uBox * 0.5;
        p.xz = mod(p.xz - c.xz, uBox.xz) + c.xz;
        p.y = mod(p.y, uBox.y) + uBase;
        vA = mix(1.0, 0.5 + 0.5 * sin(t * (1.0 + aSeed.w * 3.0) + aSeed.x * 60.0), uTwinkle) * smoothstep(0.0, 0.12, p.y - uBase + 0.02) * (0.5 + aSeed.w * 0.5);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * uScale * (0.6 + aSeed.w * 0.8);
      }`,
    fragmentShader: /* glsl */`
      precision highp float; uniform vec3 uColor; uniform float uAlpha, uGain; varying float vA;
      void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q); float a = smoothstep(0.5, 0.0, d); a = a * a; gl_FragColor = vec4(uColor * uGain * (1.0 + a), a * vA * uAlpha); }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false; pts.renderOrder = 6; pts.name = 'fx:' + kind;
  return pts;
}

// ---------------------------------------------------------------- soft light pools on the ground (lamps, fires)
let poolTex = null;
// one material for a whole zone's pools (the night brightens them all at once)
export function poolMaterial() {
  if (!poolTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    poolTex = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.3 });
}
export function lightPools(list, material = null) {          // [{ x, z, r, color }]
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const im = new THREE.InstancedMesh(geo, material || poolMaterial(), Math.max(1, list.length));
  list.forEach((l, i) => { im.setMatrixAt(i, _m.compose(_p.set(l.x, l.y ?? 0.06, l.z), _q.identity(), _s.set(l.r * 2, 1, l.r * 2))); im.setColorAt(i, _c.set(l.color)); });
  im.count = list.length; im.renderOrder = 3; im.frustumCulled = false; im.name = 'pools';
  return im;
}

// ---------------------------------------------------------------- drifting cloud shadows (multiplies whatever is under it)
export function cloudShadows() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
    uniforms: { uTime, uAmt: { value: 0.3 } },
    vertexShader: /* glsl */`varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      precision highp float; varying vec3 vW; uniform float uTime, uAmt;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 p = vW.xz * 0.028 + vec2(uTime * 0.02, uTime * 0.012);
        float c = n(p) * 0.55 + n(p * 2.1 + 3.7) * 0.3 + n(p * 4.3 + 9.1) * 0.15;
        float s = smoothstep(0.5, 0.72, c) * uAmt;
        gl_FragColor = vec4(vec3(1.0 - s) * vec3(1.0, 1.0, 1.0 + s * 0.12), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), m);
  mesh.position.y = 0.0; mesh.renderOrder = 9; mesh.frustumCulled = false; mesh.name = 'clouds';
  return mesh;
}
