// Scatter for the scenery: the prop atlases (ATLASES: a later one replaces names of an earlier one) instanced in
// chunks so whole stretches of forest cull together, grass, wind, ambient particles, light pools, cloud shadow.
// Materials in an atlas: srf_* / srfw_* are dressed by js/surfaces.js; fol and fol_petal are leaf cards cut from the
// sheet painted in js/scenery-foliage.js; glow_* and water as ever; anything else is plain vertex colour (MATS.env).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clashes } from './clearance.js';
import { reach, farOff } from './cull.js';
import { track } from './lod.js';
import { leafSheet, CELL } from './scenery-foliage.js';
import { dress, surfaceOf } from './surfaces.js';

const ATLASES = ['env_props', 'env_nature'].map(n => new URL(`../assets/blockout/${n}.glb`, import.meta.url).href);
export const uTime = { value: 0 };
export const uWind = { value: 1 };
// people who ask their system for less motion get a breath of wind instead of a breeze
const calmMq = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const uCalm = { value: calmMq?.matches ? 0.12 : 1 };
calmMq?.addEventListener?.('change', () => { uCalm.value = calmMq.matches ? 0.12 : 1; });

// ---------------------------------------------------------------- see-through near the hero
// Whatever stands between the camera and the hero (a tree, a roof, a wall) is cut away in a dithered window
// round the hero, so you never lose yourself behind the scenery. uFade: the hero's chest in view space (xyz) and
// the strength (w, 0 = off); uFadeR: where the window is fully open and where it ends (metres on screen).
export const uFade = { value: new THREE.Vector4(0, 0, 0, 0) };
export const uFadeR = { value: new THREE.Vector2(1.15, 2.5) };
function fadeShader(s, near = [1, 2.6]) {
  s.uniforms.uFade = uFade; s.uniforms.uFadeR = uFadeR;
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec4 vFadeV;
      #ifdef USE_INSTANCING
        attribute float aLod;
      #endif`)
    .replace('#include <project_vertex>', `#include <project_vertex>
      vFadeV = vec4(mvPosition.xyz, 0.0);
      #ifdef USE_INSTANCING
        vFadeV.w = aLod;      // nought wherever nobody set it (js/lod.js: one level of detail giving way to the next)
      #endif`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFadeV; uniform vec4 uFade; uniform vec2 uFadeR;')
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (vFadeV.w != 0.0) { float ln = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (vFadeV.w > 0.0 ? ln >= vFadeV.w : ln < -vFadeV.w) discard; }
      if (uFade.w > 0.0) {
        // through a lens the window is a cone from the eye to the hero: what stands in it is measured where the hero is (uFade.w 2);
        // and whatever is about to touch the eye opens too (from first person, 3, that is all)
        vec2 fd = (uFade.w > 1.5 ? vFadeV.xy * (uFade.z / min(vFadeV.z, -0.05)) : vFadeV.xy) - uFade.xy; fd.y *= fd.y < 0.0 ? 2.0 : 0.8;      // nothing below the feet can hide you: the floor in front stays whole
        float fk = (1.0 - smoothstep(uFadeR.x, uFadeR.y, length(fd))) * smoothstep(${near[0].toFixed(2)}, ${near[1].toFixed(2)}, vFadeV.z - uFade.z) * (uFade.w > 2.5 ? 0.0 : 1.0);
        if (uFade.w > 1.5) fk = max(fk, 1.0 - (uFade.w > 2.5 ? smoothstep(0.35, 0.95, -vFadeV.z) : smoothstep(1.0, 3.2, -vFadeV.z)));
        if (fk > 0.004 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < fk * 1.08) discard;
      }`);
}
// Give a material the window. Safe to call again; keeps whatever onBeforeCompile the material already has. near: how
// far in front of the hero it starts and is fully open (a tree you stand under opens sooner than a wall beside you).
export function seeThrough(mat, near, any = false) {
  if (!mat || !(mat.isMeshStandardMaterial || any && mat.isMeshLambertMaterial) || mat.userData.seeThrough) return mat;
  mat.userData.seeThrough = true;
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (s, r) => { prev?.call(mat, s, r); fadeShader(s, near); };
  mat.customProgramCacheKey = () => (key ? key.call(mat) : '') + '|fade' + (near || '');
  mat.needsUpdate = true;
  return mat;
}

// ---------------------------------------------------------------- materials
// Add a shader patch on top of whatever the material already does (a dressed surface, the fade window).
export function chain(mat, key, fn) {
  const prev = mat.onBeforeCompile, k0 = mat.customProgramCacheKey;
  mat.onBeforeCompile = (s, r) => { prev?.call(mat, s, r); fn(s); };
  mat.customProgramCacheKey = () => (k0 ? k0.call(mat) : '') + '|' + key;
  return mat;
}
// The wind, in the instance's own space. The whole plant leans by a * height + b * height^2 with the gust that is
// passing where it stands (a slow wave that crosses the field, so wheat ripples); mass: how far leaves drift in
// slow clumps on top of that (metres); vGust: the wave, for the light that runs over a field with it.
export function windPatch(mat, a, b, mass = 0, sheen = 0) {
  return chain(mat, `wind-${a}-${b}-${mass}-${sheen}`, s => {
    s.uniforms.uTime = uTime; s.uniforms.uWind = uWind; s.uniforms.uCalm = uCalm;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind, uCalm;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        { vec3 ip = instanceMatrix[3].xyz; float hgt = max(0.0, transformed.y), w = uWind * uCalm;
          float gust = sin(uTime * 1.05 - ip.x * 0.34 - ip.z * 0.21);
          float sw = gust * 0.55 + sin(uTime * 2.3 + ip.x * 0.83 - ip.z * 0.57) * 0.22 + 0.25;
          float amt = (${a.toFixed(4)} * hgt + ${b.toFixed(4)} * hgt * hgt) * w * sw;
          transformed.x += amt; transformed.z += amt * 0.6;
          ${mass ? `float mp = ip.x * 1.7 + ip.z * 2.3 + dot(position, vec3(0.9, 1.3, 1.1));
          transformed += vec3(sin(uTime * 1.6 + mp), sin(uTime * 2.1 + mp * 1.3) * 0.5, cos(uTime * 1.3 + mp)) * (${mass.toFixed(3)} * min(1.0, hgt) * w);` : ''}
          ${sheen ? `vColor.rgb *= 1.0 + (gust * 0.5 + 0.1) * ${sheen.toFixed(2)} * min(1.0, w) * smoothstep(0.1, 0.5, hgt);` : ''} }
      #endif`);
  });
}
// Leaf cards: paint x the sheet, alpha held up as the card gets small, the same light on both sides of a leaf and a
// little sun through it. petal: only the pale parts (petals) take the instance colour, stems stay green.
const LEAFY = [];
export function leafy(o, petal = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true, ...o });
  LEAFY.push(m);
  return chain(m, 'leaf' + petal, s => {
    if (petal) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
        { float hi = max(color.r, max(color.g, color.b)), sat = hi > 0.0 ? 1.0 - min(color.r, min(color.g, color.b)) / hi : 0.0; vColor.rgb = color.rgb * mix(instanceColor.rgb, vec3(1.0), smoothstep(0.15, 0.4, sat)); }
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
        { vec4 lf = texture2D(map, vMapUv); vec2 lx = dFdx(vMapUv) * 1024.0, ly = dFdy(vMapUv) * 1024.0;
          float lod = max(0.0, 0.5 * log2(max(dot(lx, lx), dot(ly, ly)) + 1e-6));
          diffuseColor.rgb *= lf.rgb * 2.0; diffuseColor.a *= lf.a * (1.0 + lod * 0.24);
          vec3 cf = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(0.17, 0.45, abs(cf.z)); }      // a card seen on its edge is only a streak
      #endif`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        { float thru = saturate(0.55 - 0.45 * dot(normal, directionalLights[0].direction)); reflectedLight.indirectDiffuse += BRDF_Lambert(diffuseColor.rgb) * directionalLights[0].color * vec3(1.0, 1.02, 0.7) * thru * 0.16; }
      #endif`);
  });
}
const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, ...o });
export const TREE_BEND = [0.004, 0.0035], PLANT_BEND = [0.02, 0.1];
export const MATS = {
  env: std({}), env_ds: std({ side: THREE.DoubleSide }),
  leaf: windPatch(leafy({}), ...TREE_BEND, 0.05), plant: windPatch(leafy({}), ...PLANT_BEND, 0.012), petal: windPatch(leafy({}, true), ...PLANT_BEND, 0.01),
  grass: windPatch(leafy({ roughness: 1 }), 0.02, 0.5, 0, 0.22),
  water: new THREE.MeshStandardMaterial({ color: '#3f9ab0', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.86 }),
};
export const UNDER_TREE = [0.3, 1.2];
seeThrough(MATS.env); seeThrough(MATS.env_ds); seeThrough(MATS.leaf, UNDER_TREE);
// the shadow of a crown is cut from the same leaves and moves with them
const leafDepth = windPatch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), ...TREE_BEND, 0.05);
const SWAY_TREE = /^(tree_(?!crystal)|cactus)/, SWAY_PLANT = /^(bush|fern|reeds|grass|wheat|flowers|hedge|lilypad|coral)/, STILL = /^(rock_|cliff|log|stump|mound|lilypad)/;
const BOTH_SIDES = /^srfw?_(cloth|canvas|leaf|thatch)/;

// Surface materials (srf_*, srfw_*): js/surfaces.js dresses them by name. One material per name and kind of sway, for
// every atlas and kit piece that asks; a name the library does not know stays plain paint. Wind first, then the
// surface, then the window: each keeps what is there already.
const surf = new Map();
function surfaceMat(name, sway) {
  const known = surfaceOf(name), ds = BOTH_SIDES.test(name) || name === 'env_ds';
  if (!known && !sway) return ds ? MATS.env_ds : MATS.env;
  const key = (known ? name : ds ? 'env_ds' : 'env') + '|' + sway;
  if (surf.has(key)) return surf.get(key);
  const m = std({ side: ds ? THREE.DoubleSide : THREE.FrontSide }); m.name = known ? name : key;
  if (sway === 'tree') windPatch(m, ...TREE_BEND); else if (sway === 'plant') windPatch(m, ...PLANT_BEND);
  if (known) dress(m, { instanced: true });
  seeThrough(m, sway === 'tree' ? UNDER_TREE : undefined); surf.set(key, m);
  return m;
}

// ---------------------------------------------------------------- atlas
let atlasP = null, atlasDone = false;
const parts = new Map();          // prop name -> [{ geometry, material, glow }]
export const glowMats = new Map();   // glow material name -> material (scenery brightens them at night)
function useMaterial(mat, prop) {
  const name = mat.name || 'env', sway = SWAY_TREE.test(prop) ? 'tree' : SWAY_PLANT.test(prop) && !STILL.test(prop) ? 'plant' : '';
  if (name.startsWith('glow_')) { if (!glowMats.has(name)) { mat.userData.base = mat.emissiveIntensity; glowMats.set(name, seeThrough(mat)); } return glowMats.get(name); }
  if (name === 'water') return MATS.water;
  if (name === 'fol') return sway === 'tree' || STILL.test(prop) ? MATS.leaf : MATS.plant;
  if (name === 'fol_petal') return MATS.petal;
  if (/^srfw?_/.test(name)) return surfaceMat(name, sway);
  return surfaceMat(name, sway === 'tree' ? sway : '');
}
// A prop's painted parts as one geometry with a group and a material each: the renderer walks and culls every object in
// the scene twice a frame, and a wood is hundreds of chunks. Glows stay on their own (they take no instance colour).
function joined(list) {
  const solid = list.filter(p => !p.glow); if (solid.length < 2) return list;
  const nv = solid.reduce((a, p) => a + p.geometry.attributes.position.count, 0), at = { position: 3, normal: 3, color: 3, uv: 2 }, g = new THREE.BufferGeometry(), idx = [];
  for (const [k, size] of Object.entries(at)) {
    const a = new Float32Array(nv * size).fill(k === 'color' ? 1 : 0); let o = 0;
    for (const { geometry: { attributes } } of solid) {
      const b = attributes[k], n = attributes.position.count;
      if (b) for (let i = 0; i < n; i++) { a[(o + i) * size] = b.getX(i); a[(o + i) * size + 1] = b.getY(i); if (size > 2) a[(o + i) * size + 2] = b.getZ(i); }
      o += n;
    }
    g.setAttribute(k, new THREE.BufferAttribute(a, size));
  }
  let base = 0;
  solid.forEach(({ geometry: q }, m) => {
    const n = q.attributes.position.count, start = idx.length;
    if (q.index) for (let i = 0; i < q.index.count; i++) idx.push(q.index.getX(i) + base); else for (let i = 0; i < n; i++) idx.push(i + base);
    g.addGroup(start, idx.length - start, m); base += n;
  });
  g.setIndex(idx); g.computeBoundingSphere();
  return [{ geometry: g, material: solid.map(p => p.material), glow: false }, ...list.filter(p => p.glow)];
}
export function loadAtlas() {
  if (atlasP) return atlasP;
  const sheet = leafSheet(); for (const m of LEAFY) m.map = sheet;
  const files = ATLASES.map(url => new Promise(res => new GLTFLoader().load(url, res, undefined, e => { console.warn('scenery: atlas missing', url, e?.message || e); res(null); })));
  atlasP = Promise.all(files).then(list => {
    for (const g of list) for (const node of g?.scene.children || []) {
      const out = [];
      node.updateMatrixWorld(true);
      node.traverse(m => {
        if (!m.isMesh) return;
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) out.push({ geometry: m.geometry, material: useMaterial(mat, node.name), glow: !!mat.name?.startsWith('glow_') });
      });
      parts.set(node.name, joined(out));
    }
    atlasDone = true;
    return parts;
  });
  return atlasP;
}
export const hasProp = name => parts.has(name), shapesOf = name => (parts.get(name) || []).filter(p => !p.glow).map(p => p.geometry);

// ---------------------------------------------------------------- instancing in chunks
const CHUNK = 44;
// Fields are full of monsters: nothing that grows in the open may stand taller than this. [its height at scale 1, the most it may be]
const KNEE = { grass: [0.42, 0.46], grass_tall: [0.62, 0.55], wheat: [0.62, 0.58], fern: [0.5, 0.52], bush_dry: [0.62, 0.62], reeds: [1.1, 0.95], bush: [0.78, 0.8], bush_flower: [0.74, 0.8] };
const NO_CAST = /^(reeds|wheat|grass_tall|bones|shells|coral_[abc]|glass_shards|rock_s)$/;       // too thin or low for their shadow to show: a draw saved per chunk
const GONE = new THREE.Matrix4().makeScale(0, 0, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
// A crown's shadow needs its cores (first in the index) and only some of its cards, which come in no order.
const thin = (r, o, c, sc, g, dm, part) => {
  if ((part ? o.material[part.materialIndex] : o.material) !== MATS.leaf) return;
  const start = part ? part.start : 0, n = part ? part.count : g.index.count; g.setDrawRange(start, Math.floor(n / 3 * 0.35) * 3);
}, whole = (r, o, c, sc, g) => { g.setDrawRange(0, Infinity); };
// far off, seen from the ground, a crown does with half its cards (they come in no order: those left cover for the rest)
const FEW = 75, few = function (r, sc, c, g, m, part) {
  if (m !== MATS.leaf || farOff(this.boundingSphere.center) < FEW) return;
  const start = part ? part.start : 0, n = part ? part.count : g.index.count; g.setDrawRange(start, Math.floor(n / 3 * 0.55) * 3);
}, all = function (r, sc, c, g) { if (g.drawRange.count !== Infinity) g.setDrawRange(0, Infinity); };
// items: [{ x, y, z, rot, s, sy, color, tilt }]. Returns a Group (filled when the atlas has loaded).
export function scatter(name, items, { cast = true, receive = true, chunk = CHUNK, geometry = null, material = null, who = null } = {}) {
  const group = new THREE.Group(); group.name = 'scatter:' + name;
  if (!items.length) return group;
  const cap = KNEE[name]; if (cap) for (const it of items) { const h = cap[0] * (it.s ?? 1) * (it.sy ?? 1); if (h > cap[1]) it.sy = (it.sy ?? 1) * cap[1] / h; }
  if (name === 'grass' && geometry === tufts[0]) {           // a meadow is several plants: which one grows here comes in drifts
    const kinds = [[], [], []];
    for (const it of items) kinds[tuftOf(it.x, it.z)].push(it);
    kinds.forEach((list, k) => { if (list.length) group.add(...scatter('tuft', list, { cast, receive, chunk: k ? chunk * 2 : chunk, geometry: tufts[k], material, who }).children); });
    return group;
  }
  const build = list => {
    if (!list || !list.length) return;
    if (who?.size) {                                          // nothing grows in a person (js/clearance.js)
      const geos = list.map(p => p.geometry);
      items = items.filter(it => { const s = it.s ?? 1; _m.compose(_p.set(it.x, it.y || 0, it.z), _q.setFromEuler(_e.set(it.tilt || 0, it.rot || 0, it.tiltZ || 0, 'YXZ')), _s.set(s, s * (it.sy ?? 1), s)); it.gone = clashes(who, geos, _m.elements); return !it.gone; });
    }
    const cells = new Map();
    for (const it of items) { const k = Math.floor(it.x / chunk) + ',' + Math.floor(it.z / chunk); let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(it); }
    for (const arr of cells.values()) for (const part of list) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, arr.length);
      const colored = arr.some(it => it.color) && !part.glow;
      arr.forEach((it, i) => {
        _e.set(it.tilt || 0, it.rot || 0, it.tiltZ || 0, 'YXZ'); _q.setFromEuler(_e);
        const s = it.s ?? 1; _s.set(s, s * (it.sy ?? 1), s); _p.set(it.x, it.y || 0, it.z);
        im.setMatrixAt(i, _m.compose(_p, _q, _s));
        if (it.tree) { it.tree.shown.push([im, i]); if (it.tree.down) { it.tree.at = _m.clone(); im.setMatrixAt(i, GONE); } }      // a tree that can be felled knows where it is drawn; one that is down leaves its place empty (js/forest-view.js)
        if (colored) im.setColorAt(i, it.color ? _c.set(it.color) : _c.set(0xffffff));
      });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = cast && !part.glow && !NO_CAST.test(name); im.receiveShadow = receive;
      if ([].concat(part.material).includes(MATS.leaf)) { im.onBeforeShadow = thin; im.onAfterShadow = whole; im.onBeforeRender = few; im.onAfterRender = all; if (part.material === MATS.leaf) im.customDepthMaterial = leafDepth; }
      im.matrixAutoUpdate = false; im.computeBoundingSphere();         // it never moves
      if (!part.geometry.boundingSphere) part.geometry.computeBoundingSphere();
      const size = part.geometry.boundingSphere.radius; if (size < 2) reach(im, Math.max(48, size * 85));      // a barrel to 80 m, a tuft of grass to 50
      group.add(im);
      if (!geometry) track(im, name);                                  // seen small it is a simpler shape (js/lod.js)
    }
  };
  // once the atlas is in, build now: the streamer times each call and must not have the work slip into a promise
  if (geometry) build([{ geometry, material }]); else if (atlasDone) build(parts.get(name)); else loadAtlas().then(() => build(parts.get(name)));
  return group;
}

// ---------------------------------------------------------------- grass
// Tufts of leaf cards: each card leans out from the middle and bends once. Paint is a grey ramp (dark at the root);
// the instance colour is the ground it grows from. tufts: lush blades, seeding grass, a mat of clover.
let tufts = [];
const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise2(x, z) { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash2(i, j) * (1 - a) + hash2(i + 1, j) * a) * (1 - b) + (hash2(i, j + 1) * (1 - a) + hash2(i + 1, j + 1) * a) * b; }
const tuftOf = (x, z) => { const n = noise2(x * 0.16 + 7, z * 0.16 - 3) * 0.7 + hash2(x * 3.1, z * 2.7) * 0.3; return n > 0.66 ? 1 : n < 0.3 ? 2 : 0; };
function tuft(cards) {
  const pos = [], col = [], nor = [], uv = [], idx = [];
  for (const { cell, a, r, w, h, lean, y = 0, v = 1, flat = false } of cards) {
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, cu = (cell % 4) / 4, cv = Math.floor(cell / 4) / 4, k0 = pos.length / 3, e = 0.004;
    const add = (x, yy, z, u, t, c, ny) => { pos.push(x, yy, z); col.push(c * v, c * v, c * v); const l = Math.hypot(dx * 0.35, ny, dz * 0.35); nor.push(dx * 0.35 / l, ny / l, dz * 0.35 / l); uv.push(cu + e + u * (0.25 - 2 * e), cv + e + t * (0.25 - 2 * e)); };
    if (flat) for (const [u, t] of [[0, 0], [1, 0], [0, 1], [1, 1]]) add(dx * r + (u - 0.5) * w * dx + (t - 0.5) * w * px, y + (u - 0.5) * lean, dz * r + (u - 0.5) * w * dz + (t - 0.5) * w * pz, u, t, 1, 2);
    else for (const [t, out, c] of [[0, 0, 0.62], [0.5, 0.3, 0.9], [1, 1, 1.12]]) for (const u of [0, 1]) add(dx * (r + lean * out) + px * (u - 0.5) * w, h * t, dz * (r + lean * out) + pz * (u - 0.5) * w, u, 1 - t, c, 1);
    const n = flat ? 1 : 2; for (let q = 0; q < n; q++) idx.push(k0 + q * 2, k0 + q * 2 + 1, k0 + q * 2 + 2, k0 + q * 2 + 1, k0 + q * 2 + 3, k0 + q * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
export function grassGeometry() {
  if (tufts.length) return tufts[0];
  const ring = (n, a0, o) => Array.from({ length: n }, (_, i) => ({ a: a0 + i / n * Math.PI * 2, ...o(i) }));
  tufts = [
    tuft(ring(4, 0.3, i => ({ cell: CELL.grass, r: 0.02 + (i % 2) * 0.05, w: 0.46 + (i % 3) * 0.06, h: 0.42 - (i % 3) * 0.07, lean: 0.12 + (i % 2) * 0.07, v: 0.94 + (i % 2) * 0.1 }))),
    tuft([...ring(2, 0.9, i => ({ cell: CELL.grass, r: 0.03, w: 0.42, h: 0.28, lean: 0.12 })), ...ring(2, 0.1, i => ({ cell: CELL.seed, r: 0.02, w: 0.44, h: 0.44 - i * 0.05, lean: 0.1, v: 1.08 }))]),
    tuft([{ cell: CELL.clover, a: 0.4, r: 0.02, w: 0.5, lean: 0.02, y: 0.07, flat: true }, { cell: CELL.clover, a: 2.2, r: 0.2, w: 0.4, lean: 0.06, y: 0.11, v: 1.1, flat: true }, ...ring(2, 1.4, () => ({ cell: CELL.grass, r: 0.08, w: 0.3, h: 0.2, lean: 0.1 }))]),
  ];
  return tufts[0];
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
        if (projectionMatrix[3][3] < 0.5) { gl_PointSize *= 11.0 * projectionMatrix[1][1] / max(1.0, gl_Position.w); vA *= smoothstep(0.6, 2.0, gl_Position.w); }      // through a lens: smaller far away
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
const _up = new THREE.Vector3(0, 1, 0), _lean = new THREE.Vector3();
export function lightPools(list, material = null) {          // [{ x, z, r, color, lean: [dh/dx, dh/dz] on a slope }]
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const im = new THREE.InstancedMesh(geo, material || poolMaterial(), Math.max(1, list.length));
  list.forEach((l, i) => { im.setMatrixAt(i, _m.compose(_p.set(l.x, l.y ?? 0.06, l.z), l.lean ? _q.setFromUnitVectors(_up, _lean.set(-l.lean[0], 1, -l.lean[1]).normalize()) : _q.identity(), _s.set(l.r * 2, 1, l.r * 2))); im.setColorAt(i, _c.set(l.color)); });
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
