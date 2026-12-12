import { forged, pave } from './ash3d.js';
import { painted, terrain } from './realms3d.js';
import { realm, style, sugar, ashen, moonrise, onStyleChange } from './style3d.js';
// The Endgame is 3D: models, materials and the model registry.
//
// Every entity type has a slot in `models`. A slot is null until a GLB fills it; render3d.js draws a placeholder made
// of primitives for any slot that is still empty, so the game is always playable and asset agents can drop files in
// one at a time.
//
// Which files exist: assets/manifest.json lists them (an array of file names). Regenerate it after adding or
// removing a GLB with `node the-endgame-is-3d/tools/manifest.mjs` (tools/check.mjs does it too). Files not in the
// manifest are never requested, so a missing file never shows up as a 404 in the console.
//
// When they load: loadAssets() at boot fetches everything shared and nothing else (the boss, heroes, riders, pets, adds, env.glb,
// props.glb, …); a level's own files (env_<level>.glb, props_<level>.glb, critter_<kind>.glb; hero_king.glb for the Castle) are fetched by
// loadFiles([...]) when the level is entered (render3d's R.ensureLevel(id) loads LEVELS3D[id].assets). A file that
// fails to load is skipped with a warning and its things stay placeholders. registry.epoch goes up by one every time
// a batch of files has landed: render3d rebuilds its views and scenery from the registry when it changes.
//
// What each file fills (see SPEC.md "Asset contract"):
//   boss.glb                      models.boss
//   hero.glb                      models.heroBase: one rigged body. Objects whose name starts with a class name and
//                                 an underscore (warrior_shield, mage_hat …) only show on that class; everything else
//                                 shows on every class.
//   hero_<class>.glb              models.hero[class] (wins over hero.glb for that class)
//   rider.glb, horse.glb          models.rider, models.horse
//   pets.glb                      models.pet[name] for each top-level object named pet / voidwalker / imp; its clips
//                                 are matched by prefix (pet_walk, voidwalker|idle …)
//   pet.glb, voidwalker.glb, imp.glb   models.pet[name]
//   env.glb, env_<level>.glb      models.env[name] for each top-level object (rockA, rockB, stone_tall, cairn,
//                                 pine_1 …; a level's scenery and its prop-state models, `barn`, `barn__down`,
//                                 `cottage_2__ruin` …); its position on the ground is zeroed, rotation and scale
//                                 kept. Names are global: a later file's object replaces an earlier one's.
//   props.glb, props_<level>.glb  models.props[name] the same way (sword, axe, helm, shield, chest, staff, boots,
//                                 coin, arrow, bolt, ghost …)
//   critter_<kind>.glb            models.critter[kind]   (skinned parts merged into one mesh)
//   add_<kind>.glb                models.add[kind]       (skinned parts merged into one mesh)
//   hero_king.glb                 models.hero.king       (as any hero_<class>.glb)
//   anything else                 models.extra[file name without .glb]
//
// Materials: every material is turned into a MeshToonMaterial on the shared 4-step gradient, one per material name
// (so all GLBs that call a material `stone` share the look), keeping base colour, vertex colours (COLOR_0) and any
// texture. Each placed instance gets its own copies (instantiate) so it can flash, char, fade or be tinted on its own.
// Role names the engine tints: `cloth_main` (the hero's class colour), `fur` (the boss's coat colour).
// Characters get inverted-hull outlines (addOutline).

import * as THREE from 'three';
import { sceneryInk, paper, groundPrint, figurePrint } from './woodcut.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BASE = '/the-endgame-is-3d/assets/';
export const HERO_CLASSES = ['warrior', 'priest', 'druid', 'rogue', 'berserker', 'paladin', 'mage', 'warlock', 'hunter'];
export const PET_KINDS = ['pet', 'voidwalker', 'imp'];

// ------------------------------------------------------------------------------------------------ the registry

const library = path => ({ path, loaded: new Set(), failed: new Set(), pending: new Map(), models: {
  boss: null, bareBoss: null, heroBase: null, hero: {}, rider: null, horse: null, pet: {}, env: {}, props: {}, critter: {}, add: {}, extra: {},
} });
const standard = library(BASE), crown = library(BASE + 'ashen/');
const candy = library(BASE + 'sugar/');
const banks = { sugar:candy, ashen:crown, storm:library(BASE+'storm/'), dust:library(BASE+'dust/'), choir:library(BASE+'choir/') };
const bankFor = name => banks[name] || standard;
let active = bankFor(style);
export const models = { ...active.models };
export const registry = { epoch: 0, loaded: active.loaded, failed: active.failed };
onStyleChange(() => {
  active = bankFor(style);
  Object.assign(models, active.models);
  registry.loaded = active.loaded;
  registry.failed = active.failed;
});

// Warm the replacement library without dropping the current scene. Include
// levels that finished loading while the user's switch was in progress.
export async function prepareStyle(name) {
  const target = bankFor(name);
  if (target === active) return;
  for (;;) {
    const files = [...active.loaded, ...active.pending.keys()].filter(f => !target.loaded.has(f));
    if (!files.length) return;
    if ((await Promise.all(files.map(f => loadOne(f, target)))).includes(false)) {
      throw new Error('Could not load the new artwork.');
    }
  }
}

// ------------------------------------------------------------------------------------------------ shared uniforms

// time and wind for everything that moves with the weather: cloud shadows, swaying grass
let basalt;
function paving() {
  if (!ashen) return null;
  if (!basalt) {
    basalt = new THREE.TextureLoader().load(new URL('../assets/ashen/flagstone.webp', import.meta.url).href);
    basalt.wrapS = basalt.wrapT = THREE.RepeatWrapping;
    basalt.colorSpace = THREE.SRGBColorSpace;
    basalt.anisotropy = 4;
  }
  return basalt;
}

// Project grain onto the bind pose so it follows the moving limbs.
const iron = new THREE.TextureLoader().load(new URL('../assets/ashen/iron.webp',import.meta.url).href);
iron.wrapS = iron.wrapT = THREE.MirroredRepeatWrapping;
export const SHARED = {
  uIron: { value: iron },
  uMoonrise: { value: moonrise },
  uStorm: { value: style==='storm' },
  uDust: { value: style==='dust' },
  uChoir: { value: style==='choir' },
  uSugar: { value: sugar },
  uAshen: { value: ashen },
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector2(6, -3) },   // world px a second (the map's wind, see render3d)
  uCloud: { value: 1 },                         // 0 turns the cloud shadows off
};

let gradient = null;
export function gradientMap() {
  if (gradient) return gradient;
  gradient = new THREE.DataTexture(new Uint8Array(16), 4, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  updateGradient();
  return gradient;
}
function updateGradient() {
  const steps = realm ? [32, 81, 174, 255] : sugar ? [95, 144, 229, 255] : ashen ? [22, 78, 164, 255] : moonrise ? [24, 65, 139, 255] : [96, 158, 212, 255];
  steps.forEach((v, i) => gradient.image.data.set([v, v, v, 255], i * 4));
  gradient.minFilter = gradient.magFilter = ashen || realm ? THREE.LinearFilter : THREE.NearestFilter;
  gradient.needsUpdate = true;
}

// a little value noise, for cloud shadows (shared by every toon material) and the ground
export const GLSL_NOISE = /* glsl */`
float eg_hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float eg_noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(eg_hash(i), eg_hash(i + vec2(1, 0)), u.x), mix(eg_hash(i + vec2(0, 1)), eg_hash(i + vec2(1, 1)), u.x), u.y);
}
float eg_fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * eg_noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
uniform float uTime; uniform vec2 uWind; uniform float uCloud; uniform bool uMoonrise; uniform bool uAshen; uniform bool uSugar; uniform bool uStorm; uniform bool uChoir; uniform bool uDust; uniform sampler2D uIron;
uniform sampler2D uBasalt; uniform float uPaving;
// a few big, soft cumulus shadows sliding over the meadow: two broad octaves, a wide soft edge, and a cool tint
// rather than plain darkening, so the sunlit meadow stays bright and even between them
vec3 eg_cloud(vec2 xz) {
  vec2 drift = uWind * uTime * 0.9;
  vec2 p = (xz - drift) / 330.0 + vec2(3.7, 1.3);
  float n = eg_noise(p) * 0.68 + eg_noise(p * 2.03 + 7.1) * 0.32;
  float k = smoothstep(0.5, 0.8, n);
  // (and two big, soft-edged cumulus shadows that drift with the wind over a 640 × 420 tile laid on the clearing,
  // half a tile apart, so one or two are always crossing the henge; a slow noise frays their edges)
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec2 q = xz - vec2(160.0, 98.0) - drift - vec2(fi * 320.0 + 90.0, fi * 210.0 - 40.0);
    q = mod(q + vec2(320.0, 210.0), vec2(640.0, 420.0)) - vec2(320.0, 210.0);
    q.y *= 1.45;
    float r = length(q) / (82.0 + 30.0 * eg_noise(xz / 46.0 + fi * 9.3 - drift / 46.0));
    k = max(k, 1.0 - smoothstep(0.45, 1.0, r));
  }
  k *= uCloud;
  if (uAshen) return mix(vec3(1.), vec3(.48,.52,.64), k);
  if (!uMoonrise) return mix(vec3(1.0), vec3(0.82, 0.88, 0.99) * 0.71, k);
  return mix(vec3(1.0), vec3(0.43, 0.62, 0.82), smoothstep(.12, .86, k));
}
`;

// patches a material so it darkens under the drifting clouds (and can take more code, via extra)
export function patchWorld(m, extra = {}) {
  const key = 'eg-world' + (extra.key || '');
  const print = extra.ground ? groundPrint : m.isMeshToonMaterial ? figurePrint : '';
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = sh => {
    sh.uniforms.uStorm = SHARED.uStorm; sh.uniforms.uDust = SHARED.uDust; sh.uniforms.uChoir = SHARED.uChoir;
    sh.uniforms.uSugar = SHARED.uSugar;
    sh.uniforms.uAshen = SHARED.uAshen;
    sh.uniforms.uIron = SHARED.uIron;
    if (extra.ground) {
      sh.uniforms.uBasalt = { value: paving() };
      sh.uniforms.uPaving = { value: extra.paving ?? .76 };
    }
    sh.uniforms.uMoonrise = SHARED.uMoonrise;
    sh.uniforms.uTime = SHARED.uTime; sh.uniforms.uWind = SHARED.uWind; sh.uniforms.uCloud = SHARED.uCloud;
    Object.assign(sh.uniforms, extra.uniforms || {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vEgWorld; varying vec3 vHammer;\n${extra.vertexHead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vHammer = position;\n${extra.vertexBegin || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 egw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            egw = instanceMatrix * egw;
          #endif
          vEgWorld = (modelMatrix * egw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vEgWorld; varying vec3 vHammer;\n${GLSL_NOISE}\n${paper}\n${extra.fragmentHead || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${extra.color || ''}`)
      .replace('#include <opaque_fragment>', `outgoingLight *= eg_cloud(vEgWorld.xz);\n${extra.light || ''}
        ${sh.skinning ? '#define EG_ACTOR' : ''}
        if (uStorm || uChoir || uDust) {
          ${extra.ground ? terrain : m.isMeshToonMaterial ? painted : ''}
        } else if (uSugar) {
          // Keep the cel colours bright and tint only the shadows violet.
          outgoingLight = mix(outgoingLight, diffuseColor.rgb, .36) + vec3(.016,.004,.035) * (1. - clamp(outgoingLight.g,0.,1.));
        } else if (uAshen && ${extra.fur ? 'false' : 'true'}) {
          ${extra.ground ? pave : m.isMeshToonMaterial ? forged : ''}
        } else if (uMoonrise) {
          ${print}
        } else {
          outgoingLight = max(mix(vec3(dot(outgoingLight, vec3(0.299, 0.587, 0.114))), outgoingLight, 1.1), 0.0);
        }
        #include <opaque_fragment>`);
  };
  return m;
}

export function toon(opts = {}) {
  return patchWorld(new THREE.MeshToonMaterial({ gradientMap: gradientMap(), ...opts }));
}

// ------------------------------------------------------------------------------------------------ outlines

const outlineMats = new Map();
function outlineMaterial(color, thick) {
  const k = color + '|' + thick;
  if (outlineMats.has(k)) return outlineMats.get(k);
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.userData.outline = true;
  m.customProgramCacheKey = () => 'eg-outline';
  const u = { uThick: { value: thick } };
  m.onBeforeCompile = sh => {
    sh.uniforms.uThick = u.uThick;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uThick;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * uThick;');
  };
  outlineMats.set(k, m);
  return m;
}

// Inverted hull: a black-ish copy of each mesh, pushed out along its normals and drawn back faces only. Skinned
// meshes get a skinned copy bound to the same skeleton, so the outline follows the animation.
export function addOutline(root, thick = 0.22, color = moonrise ? '#090b1d' : '#1c1410') {
  if (ashen || realm) return root;
  if (sugar) { thick *= .51; color = '#45204f'; }
  const meshes = [];
  root.traverse(o => { if (o.isMesh && !o.userData.outline && !o.userData.noOutline) meshes.push(o); });
  for (const o of meshes) {
    const mat = outlineMaterial(color, thick);
    let ol;
    if (o.isSkinnedMesh) { ol = new THREE.SkinnedMesh(o.geometry, mat); ol.bind(o.skeleton, o.bindMatrix); }
    else if (o.isInstancedMesh) { ol = new THREE.InstancedMesh(o.geometry, mat, o.count); ol.instanceMatrix = o.instanceMatrix; }
    else ol = new THREE.Mesh(o.geometry, mat);
    ol.userData.outline = true;
    ol.castShadow = false; ol.receiveShadow = false;
    ol.raycast = () => {};
    o.add(ol);
  }
  return root;
}

// ------------------------------------------------------------------------------------------------ GLB → toon

const toonByName = new Map();
const inks = new Map();
onStyleChange(() => {
  SHARED.uStorm.value = style === 'storm'; SHARED.uDust.value = style === 'dust'; SHARED.uChoir.value = style === 'choir';
  SHARED.uSugar.value = sugar;
  SHARED.uAshen.value = ashen;
  SHARED.uMoonrise.value = moonrise;
  if (gradient) updateGradient();
  for (const [mat, colours] of inks) mat.color.set(moonrise ? colours.night : colours.day);
});
function toToon(m, hasVColor, scenery) {
  const name = (m.name || 'mat').toLowerCase();
  const ink = scenery && sceneryInk(baseRole(name));
  // (keyed by colour too: the boss's, the horse's and the pet's `fur` are different browns, and the imp's `skin` red)
  const key = name + '|' + (ink || '') + '|' + (m.color?.getHexString() || '') + '|' + (m.emissive?.getHexString() || '') + (hasVColor ? '|vc' : '') + (m.map ? '|' + m.map.uuid : '');
  if (toonByName.has(key)) return toonByName.get(key);
  const t = toon({
    color: (moonrise && ink) || m.color || '#ffffff',
    map: m.map || null,
    vertexColors: hasVColor,
    transparent: !!m.transparent, opacity: m.opacity ?? 1,
    alphaTest: m.alphaTest || 0,
    side: m.side,
  });
  if (m.emissive && m.emissive.getHex()) { t.emissive = m.emissive.clone(); t.emissiveIntensity = m.emissiveIntensity ?? 1; }
  t.name = m.name;
  t.userData.role = baseRole(name);
  if (ink) inks.set(t, { night: ink, day: m.color?.clone() || 0xffffff });
  toonByName.set(key, t);
  return t;
}
// "cloth_main.001" → "cloth_main"
const baseRole = n => n.toLowerCase().replace(/\.\d+$/, '');

function convert(root, scenery) {
  root.traverse(o => {
    if (!o.isMesh) return;
    const vc = !!o.geometry.attributes.color;
    o.material = Array.isArray(o.material) ? o.material.map(m => toToon(m, vc, scenery)) : toToon(o.material, vc, scenery);
    o.castShadow = true; o.receiveShadow = true;
  });
  return root;
}

// Draw-call diet for characters that come by the dozen: a GLB's skinned mesh arrives as one SkinnedMesh per material
// (a hero has 9–14), and each one is drawn again for its outline and its shadow. This folds all the plain ones into a
// single skinned mesh whose vertex colours carry the material colours (times COLOR_0, if any), so a hero is one draw,
// one outline and one shadow. Emissive materials (staff crystals, glowing eyes) and any role named in `keep` (the
// imp's flame, which render3d hides and shows) stay as their own groups of the merged geometry.
export function mergeSkinnedParts(root, { keep = [] } = {}) {
  const bySkel = new Map();
  root.traverse(o => { if (o.isSkinnedMesh && !Array.isArray(o.material)) { const l = bySkel.get(o.skeleton) || []; l.push(o); bySkel.set(o.skeleton, l); } });
  for (const [skeleton, parts] of bySkel) {
    if (parts.length < 2) continue;
    const first = parts[0], parent = first.parent;
    // (every part must sit on the same node with the same bind, as the primitives of one glTF mesh do)
    if (parts.some(p => p.parent !== parent || !p.bindMatrix.equals(first.bindMatrix) || !p.matrix.equals(first.matrix))) continue;
    const plain = [], own = [];
    for (const p of parts) {
      const m = p.material, role = baseRole(m.name || '');
      const glows = m.emissive && m.emissive.getHex() && (m.emissiveIntensity ?? 1) > 0;
      (glows || keep.includes(role) ? own : plain).push(p);
    }
    const prep = (p, bake) => {
      const src = p.geometry, g = new THREE.BufferGeometry();
      const n = src.attributes.position.count, c = src.attributes.color, mc = p.material.color || new THREE.Color(1, 1, 1);
      g.setAttribute('position', src.attributes.position.clone());
      g.setAttribute('normal', src.attributes.normal.clone());
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 4; k++) { si[i * 4 + k] = src.attributes.skinIndex.getComponent(i, k); sw[i * 4 + k] = src.attributes.skinWeight.getComponent(i, k); }
        const r = c ? c.getX(i) : 1, gg = c ? c.getY(i) : 1, b = c ? c.getZ(i) : 1;
        col[i * 3] = r * (bake ? mc.r : 1); col[i * 3 + 1] = gg * (bake ? mc.g : 1); col[i * 3 + 2] = b * (bake ? mc.b : 1);
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(src.index ? src.index.clone() : [...Array(n).keys()]);
      return g;
    };
    const geos = [], mats = [];
    // (which vertices came from which material, so a body can be recoloured or its eyes shut later: see render3d's
    // deadGeometry. baked: the colour is in the vertex colours, not the material)
    const ranges = [];
    let at = 0;
    const note = (p, baked) => { const n = p.geometry.attributes.position.count; ranges.push({ role: baseRole(p.material.name || ''), start: at, count: n, baked }); at += n; };
    for (const p of plain) note(p, true);
    for (const p of own) note(p, false);
    if (plain.length) {
      geos.push(mergeGeometries(plain.map(p => prep(p, true)), false));
      mats.push(new THREE.MeshStandardMaterial({ name: 'body', color: 0xffffff, vertexColors: true }));
    }
    for (const p of own) {
      geos.push(prep(p, false));
      const m = p.material.clone(); m.vertexColors = true;
      mats.push(m);
    }
    const geo = mergeGeometries(geos, true);
    if (!geo) continue;
    geo.computeBoundingSphere();
    geo.userData.roleRanges = ranges;
    const mesh = new THREE.SkinnedMesh(geo, mats.length === 1 ? mats[0] : mats);
    mesh.name = first.name.replace(/_\d+$/, '') || 'merged';
    mesh.position.copy(first.position); mesh.quaternion.copy(first.quaternion); mesh.scale.copy(first.scale);
    mesh.bind(skeleton, first.bindMatrix);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.frustumCulled = false;   // (the bind-pose bounds do not follow a run or a death fall)
    for (const p of parts) parent.remove(p);
    parent.add(mesh);
  }
  return root;
}

// clip names as Blender writes them ("Armature|walk", "boss_walk", "Walk") → "walk"
export function clipKey(name, prefix) {
  let n = name.toLowerCase();
  if (n.includes('|')) n = n.slice(n.lastIndexOf('|') + 1);
  if (prefix && n.startsWith(prefix + '_')) n = n.slice(prefix.length + 1);
  return n.replace(/\.\d+$/, '');
}

const loader = new GLTFLoader();

function record(scene, clips, file) {
  return { scene, clips: clips || [], file };
}

// splits a GLB's top-level objects into named records (env.glb, props.glb, pets.glb)
function split(gltf, into, file, prefixClips) {
  const root = gltf.scene;
  for (const child of [...root.children]) {
    const name = child.name;
    if (!name) continue;
    if (!prefixClips) child.position.set(0, child.position.y, 0);
    else child.position.set(0, 0, 0);
    const clips = prefixClips ? gltf.animations.filter(c => {
      const n = c.name.toLowerCase();
      return n.startsWith(name.toLowerCase() + '_') || n.startsWith(name.toLowerCase() + '|');
    }) : [];
    const holder = new THREE.Group(); holder.name = name; holder.add(child);
    into[name] = record(holder, clips.length ? clips : (prefixClips ? gltf.animations : []), file);
    into[name].prefix = name.toLowerCase();
  }
}

// the list of GLBs that exist (assets/manifest.json), fetched once
let manifestP = null, manifestSet = null;
export function manifest() {
  return manifestP ||= (async () => {
    let files = [];
    try {
      const r = await fetch(BASE + 'manifest.json', { cache: 'no-cache' });
      if (r.ok) { const j = await r.json(); files = Array.isArray(j) ? j : j.files || []; }
    } catch {}
    return (manifestSet = new Set(files.filter(f => /\.glb$/i.test(f))));
  })();
}

// the characters that come in numbers are one draw each instead of one per material
const MERGED = /^(hero(_\w+)?|rider|horse|pet|voidwalker|imp|critter_\w+|add_\w+)$/;
// files that belong to one level: not fetched at boot (the King only stands in the Castle: render3d's ensureLevel
// fetches him with it)
const LEVEL_FILE = /^((env|props|critter)_\w+|hero_king)\.glb$/i;

// puts a loaded GLB in the registry, by its file name
function route(name, gltf, f, models) {
  let m;
  if (name === 'boss') models.boss = record(gltf.scene, gltf.animations, f);
  else if (name === 'hero') models.heroBase = record(gltf.scene, gltf.animations, f);
  else if ((m = /^hero_(\w+)$/.exec(name))) models.hero[m[1]] = record(gltf.scene, gltf.animations, f);
  else if (name === 'rider') models.rider = record(gltf.scene, gltf.animations, f);
  else if (name === 'horse') models.horse = record(gltf.scene, gltf.animations, f);
  else if (name === 'pets') split(gltf, models.pet, f, true);
  else if (PET_KINDS.includes(name)) models.pet[name] = record(gltf.scene, gltf.animations, f);
  else if (name === 'env' || /^env_\w+$/.test(name)) split(gltf, models.env, f, false);
  else if (name === 'props' || /^props_\w+$/.test(name)) split(gltf, models.props, f, false);
  else if ((m = /^critter_(\w+)$/.exec(name))) models.critter[m[1]] = record(gltf.scene, gltf.animations, f);
  else if ((m = /^add_(\w+)$/.exec(name))) models.add[m[1]] = record(gltf.scene, gltf.animations, f);
  else models.extra[name] = record(gltf.scene, gltf.animations, f);
}

function loadOne(f, bank = active) {
  const { pending } = bank;
  let p = pending.get(f);
  if (p) return p;
  p = (async () => {
    try {
      // Ashen Crown's armour is built into its geometry. Keep the bare
      // rig ready so Cow Skin can remove it immediately, even mid-preview.
      if (bank === crown && f === 'boss.glb') {
        if (!standard.models.boss && !await loadOne(f, standard)) throw Error('Missing bare boss');
        bank.models.bareBoss = standard.models.boss;
      }
      const gltf = await loader.loadAsync(bank.path + f);
      const name = f.replace(/\.glb$/i, '');
      // (before the toon conversion, so the merge bakes each part's own glTF colour)
      if (MERGED.test(name)) mergeSkinnedParts(gltf.scene, { keep: ['flame'] });
      convert(gltf.scene, bank === standard && /^env($|_)/.test(name));
      route(name, gltf, f, bank.models);
      if (bank === active) Object.assign(models, bank.models);
      bank.loaded.add(f);
      bank.failed.delete(f);
      return true;
    } catch (e) {
      console.warn(`[endgame3d] could not load ${f}; using placeholders`, e?.message || e);
      bank.failed.add(f);
      return false;
    } finally { pending.delete(f); }
  })();
  pending.set(f, p);
  return p;
}

// Loads the named GLBs that exist (are in the manifest) and are not loaded yet; resolves with the ones that loaded
// now (never rejects: a bad file is skipped with a warning). Safe to call again and again, and while another call for
// the same files is still running.
export async function loadFiles(files, onProgress) {
  const have = await manifest();
  const want = [...new Set(files || [])].filter(f => have.has(f) && !registry.loaded.has(f) && !registry.failed.has(f));
  let done = 0;
  const got = [];
  await Promise.all(want.map(async f => {
    if (await loadOne(f)) got.push(f);
    done++;
    onProgress?.(done, want.length);
  }));
  if (got.length) registry.epoch++;
  return got;
}
// true when none of the named files is still to be fetched (missing from the manifest counts as done)
export function filesReady(files) {
  if (!manifestSet) return false;
  return (files || []).every(f => !manifestSet.has(f) || registry.loaded.has(f) || registry.failed.has(f));
}

// Boot: loads every shared GLB in the manifest (or just `files`, a subset); resolves with the list of files loaded
// (never rejects: a bad file just stays a placeholder, with a warning)
export async function loadAssets(onProgress, files) {
  const have = await manifest();
  return loadFiles(files || [...have].filter(f => !LEVEL_FILE.test(f)), onProgress);
}

// ------------------------------------------------------------------------------------------------ instances

// A placed copy of a model: its own materials (so it can flash, fade and be tinted by itself), a mixer for its clips,
// and play() to crossfade between them by name.
// A merged model (mergeSkinnedParts) carries its material colours in its vertex colours, so a tint by role cannot be a
// material colour: the view gets a copy of the geometry whose colour buffer has those roles repainted (every vertex of
// a role scaled so the role's mean is the wanted colour: the modelled shading stays). Only the colour buffer is new;
// one copy per source geometry and tint, shared by every view with that tint (and by its outline hull).
const TINTED = new WeakMap();
function tintedGeometry(src, tint) {
  const ranges = src.userData?.roleRanges, col = src.attributes?.color;
  if (!ranges || !col) return src;
  const hit = ranges.filter(r => r.baked && r.count && tint[r.role]);
  if (!hit.length) return src;
  const key = hit.map(r => r.role + ':' + new THREE.Color(tint[r.role]).getHexString()).join('|');
  let per = TINTED.get(src);
  if (!per) TINTED.set(src, per = new Map());
  let geo = per.get(key);
  if (geo) return geo;
  geo = new THREE.BufferGeometry();
  for (const k in src.attributes) geo.setAttribute(k, k === 'color' ? col.clone() : src.attributes[k]);
  geo.setIndex(src.index);
  for (const gr of src.groups) geo.addGroup(gr.start, gr.count, gr.materialIndex);
  geo.morphAttributes = src.morphAttributes;
  geo.boundingSphere = src.boundingSphere; geo.boundingBox = src.boundingBox;
  geo.userData = src.userData;
  const ca = geo.attributes.color, want = new THREE.Color();
  for (const r of hit) {
    let sr = 0, sg = 0, sb = 0;
    for (let i = r.start; i < r.start + r.count; i++) { sr += ca.getX(i); sg += ca.getY(i); sb += ca.getZ(i); }
    want.set(tint[r.role]);
    const kr = want.r * r.count / Math.max(sr, 1e-4), kg = want.g * r.count / Math.max(sg, 1e-4), kb = want.b * r.count / Math.max(sb, 1e-4);
    for (let i = r.start; i < r.start + r.count; i++) ca.setXYZ(i, ca.getX(i) * kr, ca.getY(i) * kg, ca.getZ(i) * kb);
  }
  per.set(key, geo);
  return geo;
}

// (tint: { role: colour } sets material colours. bakedTint: also repaint those roles where a merged model has them
// baked into its vertex colours: critters and adds. Heroes leave it off: their class colours are modelled.)
export function instantiate(rec, { outline = 0, tint = null, bakedTint = false, prefix = null, only = null } = {}) {
  const scene = rec.clips.length || hasSkin(rec.scene) ? skeletonClone(rec.scene) : rec.scene.clone(true);
  // hero.glb: hide the other classes' pieces
  if (only) scene.traverse(o => {
    const n = (o.name || '').toLowerCase();
    for (const c of only.others) if (n.startsWith(c + '_')) o.visible = false;
  });
  const mats = [];
  const seen = new Map();
  scene.traverse(o => {
    if (!o.isMesh) return;
    const one = m => {
      if (seen.has(m)) return seen.get(m);
      const c = cloneMat(m);
      c.userData.base = { color: c.color.clone(), opacity: c.opacity, transparent: c.transparent, emissive: c.emissive?.clone() };
      if (tint && tint[c.userData.role]) { c.color.set(tint[c.userData.role]); c.userData.base.color = c.color.clone(); }
      seen.set(m, c); mats.push(c);
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    if (tint && bakedTint) o.geometry = tintedGeometry(o.geometry, tint);
  });
  if (outline) addOutline(scene, outline);
  const mixer = rec.clips.length ? new THREE.AnimationMixer(scene) : null;
  const byName = new Map();
  for (const c of rec.clips) byName.set(clipKey(c.name, prefix || rec.prefix), c);
  const inst = { scene, mats, mixer, byName, cur: null, curName: null, mouth: scene.getObjectByName('mouth') || null };
  inst.play = (name, o = {}) => play(inst, name, o);
  inst.has = name => byName.has(name);
  return inst;
}
// (onBeforeCompile is not copied by Material.clone)
export function cloneMat(m) {
  const c = m.clone();
  c.onBeforeCompile = m.onBeforeCompile;
  c.customProgramCacheKey = m.customProgramCacheKey;
  c.userData = { ...m.userData };
  return c;
}
const hasSkin = s => { let k = false; s.traverse(o => { if (o.isSkinnedMesh) k = true; }); return k; };

// crossfades to a clip by name (falling back through o.alt); a one-shot clip holds its last frame
function play(inst, name, { loop = true, speed = 1, fade = 0.15, restart = false, alt = [] } = {}) {
  if (!inst.mixer) return false;
  let n = name;
  if (!inst.byName.has(n)) n = alt.find(a => inst.byName.has(a));
  if (!n) return false;
  if (inst.curName === n && !restart) { inst.cur.timeScale = speed; return true; }
  const a = inst.mixer.clipAction(inst.byName.get(n));
  a.reset();
  a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
  a.clampWhenFinished = !loop;
  a.timeScale = speed;
  a.enabled = true;
  if (inst.cur && inst.cur !== a) { a.crossFadeFrom(inst.cur, fade, false); }
  a.play();
  inst.cur = a; inst.curName = n;
  return true;
}

// Static scenery: a model drawn many times as instanced meshes (one InstancedMesh per mesh in the model), for the
// henge, the trees and the forest round the clearing. transforms: [{ x, y (world), h, rot, s }]
export function instanceModel(root, transforms, { shadows = true } = {}) {
  const group = new THREE.Group();
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const meshes = [];
  root.traverse(o => { if (o.isMesh && !o.userData.outline) meshes.push(o); });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const mesh of meshes) {
    const local = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld);
    const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, transforms.length);
    transforms.forEach((t, i) => {
      q.setFromAxisAngle(up, t.rot || 0);
      const s = t.s ?? 1;
      m4.compose(new THREE.Vector3(t.x, t.h || 0, t.y), q, new THREE.Vector3(t.sx ?? s, t.sy ?? s, t.sz ?? s));
      m4.multiply(local);
      im.setMatrixAt(i, m4);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = shadows; im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
  }
  return group;
}
