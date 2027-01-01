import { canPlay, remastered } from '/the-endgame-is-me/js/edition.js';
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
import { REAL, surfaceOf, SURF, SURF_PBR } from './look3d.js';
import { faceLayers } from './faces3d.js';

export const BASE = '/the-endgame-is-3d/assets/';
// the real look's own models (look3d.js): a file here wins over the one of the same name in assets/
export const BASE_REAL = '/the-endgame-is-3d/assets-real/';
export const HERO_CLASSES = ['warrior', 'priest', 'druid', 'rogue', 'berserker', 'paladin', 'mage', 'warlock', 'hunter'];
export const PET_KINDS = ['pet', 'voidwalker', 'imp'];

// ------------------------------------------------------------------------------------------------ the registry

const library = path => ({ path, loaded: new Set(), failed: new Set(), pending: new Map(), models: {
  boss: null, bareBoss: null, heroBase: null, hero: {}, rider: null, horse: null, pet: {}, env: {}, props: {}, critter: {}, add: {}, extra: {},
} });
const standard = library(BASE), crown = library(BASE + 'ashen/');
const candy = library(BASE + 'sugar/');
const banks = { sugar:candy, ashen:crown, storm:library(BASE+'storm/'), dust:library(BASE+'dust/'), choir:library(BASE+'choir/'), brass:library(BASE+'brass/') };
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
  if (!canPlay(name)) throw new Error('Remastered DLC required');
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
const iron = remastered ? new THREE.TextureLoader().load(new URL('../assets/ashen/iron.webp',import.meta.url).href) : new THREE.Texture();
iron.wrapS = iron.wrapT = THREE.MirroredRepeatWrapping;
export const SHARED = {
  uIron: { value: iron },
  uMoonrise: { value: moonrise },
  uStorm: { value: style==='storm' },
  uDust: { value: style==='dust' },
  uChoir: { value: style==='choir' },
  uBrass: { value: style==='brass' },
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
uniform float uTime; uniform vec2 uWind; uniform float uCloud; uniform bool uMoonrise; uniform bool uAshen; uniform bool uSugar; uniform bool uStorm; uniform bool uChoir; uniform bool uDust; uniform bool uBrass; uniform sampler2D uIron;
uniform sampler2D uBasalt; uniform float uPaving; uniform float uSetts;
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
  // (Brasswick: an airship's shadow crosses the map every so often, tail fins and all)
  if (uBrass) {
    vec2 q = xz - vec2(160.0, 98.0) - vec2(uTime * 7.0 - 120.0, uTime * 1.6);
    q = mod(q + vec2(260.0, 190.0), vec2(520.0, 380.0)) - vec2(260.0, 190.0);
    q = mat2(.974, -.225, .225, .974) * q;
    float hull = length(q / vec2(34.0, 10.5));
    float fin = max(abs(q.x + 33.0) / 8.0, abs(q.y) / (12.0 - .5 * (q.x + 33.0)));
    float car = max(abs(q.x - 2.0) / 9.0, abs(q.y - 11.0) / 3.0);
    k = max(k, 1.0 - smoothstep(.86, 1.1, min(hull, min(fin, car))));
  }
  k *= uCloud;
  if (uAshen) return mix(vec3(1.), vec3(.48,.52,.64), k);
  if (!uMoonrise) return mix(vec3(1.0), vec3(0.82, 0.88, 0.99) * 0.71, k);
  return mix(vec3(1.0), vec3(0.43, 0.62, 0.82), smoothstep(.12, .86, k));
}
`;

// The real look's surfaces (look3d.js SURF): per surface id, how rough and how metallic it is and the grain it
// carries: a 3D noise in the model's own space (so it sticks to a skinned or moving thing), stretched along the
// grain, that varies the colour and the roughness a little and bends the normal. The grain fades out as it gets
// smaller than a pixel, so the far view stays calm and a close shot has something to look at.
export const GLSL_SURFACE = /* glsl */`
float eg_h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float eg_n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(eg_h3(i), eg_h3(i + vec3(1, 0, 0)), u.x), mix(eg_h3(i + vec3(0, 1, 0)), eg_h3(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(eg_h3(i + vec3(0, 0, 1)), eg_h3(i + vec3(1, 0, 1)), u.x), mix(eg_h3(i + vec3(0, 1, 1)), eg_h3(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
float eg_fbm3(vec3 p) { return eg_n3(p) * 0.55 + eg_n3(p * 2.17 + 3.1) * 0.3 + eg_n3(p * 4.7 + 9.2) * 0.15; }
// id → roughness, metalness, bump strength, grain frequency (per axis: y is up the model), colour variation
void eg_surf(float id, out float r, out float m, out float b, out vec3 fq, out float av) {
  r = 0.8; m = 0.0; b = 0.25; fq = vec3(0.7); av = 0.1;
  if (id < 0.5) {}
  else if (id < 1.5) { r = 0.92; b = 0.95; fq = vec3(0.42); av = 0.24; }                 // stone
  else if (id < 2.5) { r = 0.86; b = 0.85; fq = vec3(1.7, 0.2, 1.7); av = 0.22; }        // wood, bark
  else if (id < 3.5) { r = 0.6; b = 0.0; fq = vec3(0.6); av = 0.16; }                    // leaf
  else if (id < 4.5) { r = 0.96; b = 0.3; fq = vec3(2.6); av = 0.1; }                    // cloth
  else if (id < 5.5) { r = 0.38; m = 0.9; b = 0.12; fq = vec3(1.4); av = 0.12; }         // metal
  else if (id < 6.5) { r = 0.3; m = 0.95; b = 0.08; fq = vec3(1.4); av = 0.08; }         // gold
  else if (id < 7.5) { r = 0.58; b = 0.06; fq = vec3(1.2); av = 0.05; }                  // skin
  else if (id < 8.5) { r = 0.9; b = 0.9; fq = vec3(2.4, 0.45, 2.4); av = 0.24; }         // fur
  else if (id < 9.5) { r = 0.42; b = 0.3; fq = vec3(0.5, 2.2, 0.5); av = 0.14; }         // bone, horn
  else if (id < 10.5) { r = 0.95; b = 1.0; fq = vec3(2.2, 0.3, 2.2); av = 0.26; }        // thatch, straw
  else if (id < 11.5) { r = 0.9; b = 0.35; fq = vec3(0.33); av = 0.14; }                 // plaster
  else if (id < 12.5) { r = 0.8; b = 0.6; fq = vec3(0.8, 1.5, 0.8); av = 0.2; }          // roof
  else if (id < 13.5) { r = 0.62; b = 0.3; fq = vec3(1.4); av = 0.14; }                  // leather
  else if (id < 14.5) { r = 0.1; b = 0.0; av = 0.0; }                                    // gloss: eyes, gems, wet
  else if (id < 15.5) { r = 0.96; b = 0.55; fq = vec3(0.24); av = 0.0; }                 // ground
  else { r = 0.8; b = 0.0; av = 0.0; }                                                   // glow
}
// bends normal N by the screen-space slope of height h (world units)
vec3 eg_bump(vec3 N, vec3 vp, float h) {
  vec3 dpdx = dFdx(vp), dpdy = dFdy(vp);
  float dhdx = dFdx(h), dhdy = dFdy(h);
  vec3 r1 = cross(dpdy, N), r2 = cross(N, dpdx);
  float det = dot(dpdx, r1);
  vec3 g = sign(det) * (dhdx * r1 + dhdy * r2);
  return normalize(abs(det) * N - g);
}
`;

// the real look's patch: the same hooks as the toon one (extra.color, light, vertexBegin …), on a MeshStandardMaterial
// Faces (faces3d.js): eyes, lids and brows carry how far toward the camera their depth is nudged, so that brows cover
// lids, lids cover eyes and eyes cover the face they sit in. Only the depth moves, never the picture of them, and only
// where they face the camera: seen from the side an eye stays behind the bridge of the nose.
const FACE_HEAD = `
  #ifdef USE_SKINNING
    attribute float aFace;
    vec4 eg_toward(vec4 clip, vec3 eye, float by) {
      vec4 near = projectionMatrix * vec4(eye.xy, eye.z + by * length(modelMatrix[1].xyz), 1.0);
      clip.z = near.z / near.w * clip.w;
      return clip;
    }
  #endif
`;
const FACE_DEPTH = `
  #ifdef USE_SKINNING
    if (aFace < -90.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // (behind a mask that has eyes of its own)
    else if (aFace != 0.0) gl_Position = eg_toward(gl_Position, mvPosition.xyz, abs(aFace) * smoothstep(0.05, 0.5,
      dot(normalize(transformedNormal), isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-mvPosition.xyz))));
  #endif
`;
// (sorted before the parts are folded into one mesh, while their materials still have names)
function markFaces(root, beast) {
  const byBody = new Map();
  root.traverse(o => { if (o.isSkinnedMesh && !Array.isArray(o.material)) { const k = o.parent.uuid; (byBody.get(k) || byBody.set(k, []).get(k)).push(o); } });
  for (const meshes of byBody.values()) {
    const layers = faceLayers(meshes.map(o => {
      const p = o.geometry.attributes.position, pos = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { pos[i * 3] = p.getX(i); pos[i * 3 + 1] = p.getY(i); pos[i * 3 + 2] = p.getZ(i); }
      return { role: baseRole(o.material.name || ''), pos, index: o.geometry.index?.array || Uint32Array.from({ length: p.count }, (_, i) => i) };
    }), { beast });
    meshes.forEach((o, i) => o.geometry.setAttribute('aFace', new THREE.BufferAttribute(layers[i] || new Float32Array(o.geometry.attributes.position.count), 1)));
  }
}

function patchReal(m, extra = {}) {
  const key = 'eg-real' + (extra.key || '');
  m.userData.real = true;
  // (`this`: a clone made with cloneMat carries these functions and its own userData.surf)
  m.customProgramCacheKey = function () { return key + '|' + (this.userData.surf | 0) + (this.userData.vsurf ? 'v' : ''); };
  m.onBeforeCompile = function (sh) {
    const sid = this.userData.surf | 0, vs = !!this.userData.vsurf;
    sh.uniforms.uTime = SHARED.uTime; sh.uniforms.uWind = SHARED.uWind; sh.uniforms.uCloud = SHARED.uCloud;
    Object.assign(sh.uniforms, extra.uniforms || {}, this.userData.uniforms || {});   // (userData.uniforms: this copy's own values)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vEgWorld; varying vec3 vEgObj;\n${vs ? 'attribute float aSurf; varying float vEgSurf;' : ''}\n${FACE_HEAD}\n${extra.vertexHead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvEgObj = position;\n${vs ? 'vEgSurf = aSurf;' : ''}\n${extra.vertexBegin || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 egw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            egw = instanceMatrix * egw;
          #endif
          vEgWorld = (modelMatrix * egw).xyz; }
        ${FACE_DEPTH}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vEgWorld; varying vec3 vEgObj;\n${vs ? 'varying float vEgSurf;\n#define EG_SID vEgSurf' : '#define EG_SID ' + sid.toFixed(1)}\n${GLSL_NOISE}\n${GLSL_SURFACE}\n${extra.fragmentHead || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float egSid = EG_SID, egR, egM, egB, egAv; vec3 egF;
        eg_surf(egSid, egR, egM, egB, egF, egAv);
        vec3 egP = vEgObj * egF;
        float egK = 1.0 - smoothstep(0.3, 1.1, length(fwidth(egP)));
        float egN = egK > 0.01 ? eg_fbm3(egP) : 0.5;
        diffuseColor.rgb *= 1.0 + (egN - 0.5) * 2.0 * egAv * egK;
        ${extra.color || ''}
        // the ground, whatever a level painted on it: broad uneven patches, and a fine speckle of blades, grit and
        // litter that only shows from near
        if (egSid > 14.5 && egSid < 15.5) {
          float egG = eg_fbm(vEgWorld.xz * 0.11 + 3.7), egGf = eg_noise(vEgWorld.xz * 5.3) * 0.6 + eg_noise(vEgWorld.xz * 13.1 + 9.0) * 0.4;
          diffuseColor.rgb *= 0.8 + 0.36 * egG + (egGf - 0.5) * 0.3 * (1.0 - smoothstep(0.06, 0.4, length(fwidth(vEgWorld.xz))));
        }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        roughnessFactor = clamp(egR + (egN - 0.5) * 0.3 * egK, 0.05, 1.0); metalnessFactor = egM;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (egB * egK > 0.01) normal = eg_bump(normal, -vViewPosition, egN * egB * egK * 0.55 / max(egF.x, max(egF.y, egF.z)));`)
      .replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
        {
          vec3 egL = directionalLights[0].direction, egV = normalize(vViewPosition);
          // leaves and blades let the sun through; fur and cloth catch it on their fuzz at grazing angles
          if (egSid > 2.5 && egSid < 3.5) outgoingLight += diffuseColor.rgb * directionalLights[0].color * (max(dot(-normal, egL), 0.0) * 0.16 + 0.03) * vec3(1.05, 1.15, 0.6);
          float egFz = pow(1.0 - max(dot(normal, egV), 0.0), 3.0);
          if (egSid > 7.5 && egSid < 8.5) outgoingLight += diffuseColor.rgb * egFz * 0.5;
          else if (egSid > 3.5 && egSid < 4.5) outgoingLight += diffuseColor.rgb * egFz * 0.22;
        }
        #endif
        outgoingLight *= eg_cloud(vEgWorld.xz);
        ${vs ? '// (a folded mesh has no emission of its own: a vertex of a glowing material, a lit window, a torch, shines its colour)\n        if (egSid > 15.5 && egSid < 16.5) outgoingLight += diffuseColor.rgb * 1.7;' : ''}\n${extra.light || ''}
        #include <opaque_fragment>`);
  };
  return m;
}

// patches a material so it darkens under the drifting clouds (and can take more code, via extra)
export function patchWorld(m, extra = {}) {
  if (REAL && m.isMeshStandardMaterial) return patchReal(m, extra);
  const key = 'eg-world' + (extra.key || '');
  const print = extra.ground ? groundPrint : m.isMeshToonMaterial ? figurePrint : '';
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = sh => {
    sh.uniforms.uStorm = SHARED.uStorm; sh.uniforms.uDust = SHARED.uDust; sh.uniforms.uChoir = SHARED.uChoir; sh.uniforms.uBrass = SHARED.uBrass;
    sh.uniforms.uSugar = SHARED.uSugar;
    sh.uniforms.uAshen = SHARED.uAshen;
    sh.uniforms.uIron = SHARED.uIron;
    if (extra.ground) {
      sh.uniforms.uBasalt = { value: paving() };
      sh.uniforms.uPaving = { value: extra.paving ?? .76 };
      sh.uniforms.uSetts = { value: extra.setts ?? .8 };   // (Brasswick: how much of this map is cobbled)
    }
    sh.uniforms.uMoonrise = SHARED.uMoonrise;
    sh.uniforms.uTime = SHARED.uTime; sh.uniforms.uWind = SHARED.uWind; sh.uniforms.uCloud = SHARED.uCloud;
    Object.assign(sh.uniforms, extra.uniforms || {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vEgWorld; varying vec3 vHammer;\n${FACE_HEAD}\n${extra.vertexHead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vHammer = position;\n${extra.vertexBegin || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 egw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            egw = instanceMatrix * egw;
          #endif
          vEgWorld = (modelMatrix * egw).xyz; }
        ${FACE_DEPTH}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vEgWorld; varying vec3 vHammer;\n${GLSL_NOISE}\n${paper}\n${extra.fragmentHead || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${extra.color || ''}`)
      .replace('#include <opaque_fragment>', `outgoingLight *= eg_cloud(vEgWorld.xz);\n${extra.light || ''}
        ${sh.skinning ? '#define EG_ACTOR' : ''}
        if (uStorm || uChoir || uDust || uBrass) {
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

// THE material of the game. In the toon look a MeshToonMaterial on the shared gradient; in the real look a
// MeshStandardMaterial whose surface comes from opts.role (a material's role name: look3d.js surfaceOf), or
// opts.surf (a SURF id), or, with opts.vsurf, from the geometry's per-vertex `aSurf` attribute.
export function toon(opts = {}) {
  const { role, surf, vsurf, ...o } = opts;
  return patchWorld(baseMat(o, { role, surf, vsurf }));
}
// (the same material, not patched: for code that brings its own patchWorld extras)
export function baseMat(o = {}, { role, surf, vsurf } = {}) {
  if (!REAL) return new THREE.MeshToonMaterial({ gradientMap: gradientMap(), ...o });
  const id = surf ?? surfaceOf(role), pbr = SURF_PBR[id] || SURF_PBR[0];
  const m = new THREE.MeshStandardMaterial({ roughness: pbr[0], metalness: pbr[1], ...o });
  m.userData.surf = id; m.userData.real = true;
  if (vsurf) m.userData.vsurf = true;
  return m;
}
// is this one of the plain shared materials (no extras patched in)? (render3d folds scenery that only uses those)
export const isPlainWorldMat = m => !!m && (m.isMeshToonMaterial || m.userData?.real === true) && /^eg-(world$|real\|)/.test(m.customProgramCacheKey?.() || '');
export { REAL, SURF, surfaceOf };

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
      .replace('#include <common>', '#include <common>\nuniform float uThick;\n' + FACE_HEAD)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * uThick;')
      // (the ink round a brow or a lid comes forward with it; the ink round an eye stays back, or it would ring it)
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_SKINNING
          if (aFace < -90.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          else if (aFace > 0.0) gl_Position = eg_toward(gl_Position, mvPosition.xyz, aFace);
        #endif`);
  };
  outlineMats.set(k, m);
  return m;
}

// Inverted hull: a black-ish copy of each mesh, pushed out along its normals and drawn back faces only. Skinned
// meshes get a skinned copy bound to the same skeleton, so the outline follows the animation.
export function addOutline(root, thick = 0.22, color = moonrise ? '#090b1d' : '#1c1410') {
  if (REAL || ashen || realm) return root;   // (the real look has no ink)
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
  SHARED.uStorm.value = style === 'storm'; SHARED.uDust.value = style === 'dust'; SHARED.uChoir.value = style === 'choir'; SHARED.uBrass.value = style === 'brass';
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
  const key = name + '|' + (ink || '') + '|' + (m.color?.getHexString() || '') + '|' + (m.emissive?.getHexString() || '') + (hasVColor ? '|vc' : '') + (m.map ? '|' + m.map.uuid : '') + (m.userData?.vsurf ? '|vs' : '') + (m.userData?.fur_len ? '|f' + m.userData.fur_len : '');
  if (toonByName.has(key)) return toonByName.get(key);
  const t = toon({
    role: baseRole(name), vsurf: !!m.userData?.vsurf,
    color: (moonrise && ink) || m.color || '#ffffff',
    map: m.map || null,
    vertexColors: hasVColor,
    transparent: !!m.transparent, opacity: m.opacity ?? 1,
    alphaTest: m.alphaTest || 0,
    side: m.side,
  });
  if (m.emissive && m.emissive.getHex()) { t.emissive = m.emissive.clone(); t.emissiveIntensity = m.emissiveIntensity ?? 1; }
  t.name = m.name;
  // (real look: a cut-out card, leaves, gets soft edges from the MSAA samples instead of a hard stair-step)
  if (REAL && t.alphaTest > 0 && t.map) t.alphaToCoverage = true;
  t.userData.role = baseRole(name);
  // (glTF material extras the real look reads: shell fur, see fur3d.js)
  if (m.userData?.fur_len) { t.userData.furLen = +m.userData.fur_len; if (m.userData.fur_density) t.userData.furDensity = +m.userData.fur_density; }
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
      g.setAttribute('aFace', src.attributes.aFace ? src.attributes.aFace.clone() : new THREE.BufferAttribute(new Float32Array(n), 1));
      const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = new Float32Array(n * 3);
      // (the real look: which surface each vertex is, since the parts' materials are folded into one)
      if (REAL) g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(n).fill(surfaceOf(baseRole(p.material.name || ''))), 1));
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
      { const bm = new THREE.MeshStandardMaterial({ name: 'body', color: 0xffffff, vertexColors: true }); bm.userData.vsurf = true; mats.push(bm); }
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
const realSet = new Set();   // the files the real look has its own model for (assets-real/manifest.json)
export function manifest() {
  return manifestP ||= (async () => {
    const list = async base => {
      try {
        const r = await fetch(base + 'manifest.json', { cache: 'no-cache' });
        if (r.ok) { const j = await r.json(); return (Array.isArray(j) ? j : j.files || []).filter(f => /\.glb$/i.test(f)); }
      } catch {}
      return [];
    };
    const [files, real] = await Promise.all([list(BASE), REAL ? list(BASE_REAL) : []]);
    for (const f of real) realSet.add(f);
    return (manifestSet = new Set([...files, ...real]));
  })();
}
// where a file is fetched from in the look in force
export const assetUrl = f => (REAL && realSet.has(f) ? BASE_REAL : BASE) + f;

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
      const gltf = await loader.loadAsync(bank === standard ? assetUrl(f) : bank.path + f)   // (assetUrl: the real look's own file where there is one);
      const name = f.replace(/\.glb$/i, '');
      // (before the toon conversion, so the merge bakes each part's own glTF colour)
      if (MERGED.test(name) || name === 'boss') markFaces(gltf.scene, name === 'boss');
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
  if (m.defines) c.defines = { ...m.defines };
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
