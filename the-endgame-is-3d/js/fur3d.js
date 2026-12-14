// The Endgame is 3D, real look: shell fur (docs/SPEC-REAL.md "Fur").
//
// A skinned mesh whose material carries `userData.furLen` (the glTF material's custom property `fur_len`, world
// units) and whose geometry has a UV map (u = this vertex's fur length as a share of furLen, v = how much it hangs)
// is drawn again in LAYERS thin shells, each pushed further out along the normals and cut into strands by a cell
// pattern fixed to the skin, so the layers stack into tapering tufts. The skin itself is darkened under the coat.
// Strands thinner than a pixel melt into an even cover (alpha to coverage), so the far view is a soft coat and not
// a shimmer. One draw per layer: for the boss (one of him) that is nothing.
//
//   addShells(mesh, inst, { layers })   mesh: the SkinnedMesh; inst: the view's instance (its `mats` list takes the
//                                       layer materials, so tints, hit flashes and fades reach the coat too).
//                                       Returns the layer meshes ([] when the mesh has no fur to grow).
//   setShellDetail(meshes, step)        draws every step-th layer only (quality tiers); 0 hides them all.

import * as THREE from 'three';
import { patchWorld, cloneMat, SHARED } from './assets3d.js';

export const LAYERS = 16;

const FUR_HEAD_V = /* glsl */`uniform float uShell, uFurLen; uniform float uTime; uniform vec2 uWind; varying float vFurU;`;
const FUR_BEGIN_V = /* glsl */`{
  vFurU = uv.x;
  float fl = uv.x * uFurLen * uShell;
  vec3 fd = normalize(normal);   // (the bind-pose normal: skinning comes after this)
  // the coat hangs: further out, the strand leans down (and a little with the wind, in slow waves)
  fd = normalize(mix(fd, vec3(0.0, -1.0, 0.0), clamp(uv.y, 0.0, 1.0) * uShell * 0.8));
  float fw = sin(uTime * 1.7 + position.x * 0.35 + position.z * 0.27) * 0.5 + sin(uTime * 0.9 + position.y * 0.4) * 0.5;
  transformed += fd * fl + vec3(uWind.x, 0.0, uWind.y) * (0.012 * fw * uShell * uShell * fl);
}`;
const FUR_HEAD_F = /* glsl */`uniform float uShell, uFurDensity; varying float vFurU;`;
// (after <color_fragment>: egP/egK and the noise functions of the surface patch are in scope)
const FUR_COLOR_F = /* glsl */`{
  // root to tip: shaded deep in the coat, sun-bleached at the ends
  float furOn = smoothstep(0.02, 0.15, vFurU);
  diffuseColor.rgb *= mix(1.0, mix(0.56, 1.16, uShell), furOn);
  if (uShell > 0.0) {
    if (vFurU < 0.02) discard;
    vec3 fq = vEgObj * uFurDensity;
    vec3 fi = floor(fq), ff = fract(fq) - 0.5;
    float fr = eg_h3(fi);                                   // this tuft's own length and shade
    float flen = 0.55 + 0.45 * fr;
    float fa = 1.0 - uShell / flen;                         // how much of the tuft is left at this height
    float fpx = length(fwidth(fq));                         // cells per pixel: over ~0.7 a tuft cannot be drawn
    float fd = length(ff.xz) + abs(ff.y) * 0.35;
    float cover = fa <= 0.0 ? 0.0 : smoothstep(fa * 0.55 + fpx * 0.5, fa * 0.55 - fpx * 0.5, fd);
    // too small to draw: an even cover that thins towards the tips
    cover = mix(cover, clamp(fa, 0.0, 1.0) * 0.55, smoothstep(0.45, 0.95, fpx));
    diffuseColor.rgb *= 0.86 + 0.28 * fr;
    diffuseColor.a = cover;
    if (cover < 0.04) discard;
  }
}`;

function shellMaterial(src, t, furLen, density) {
  const m = cloneMat(src);
  m.userData.uniforms = { uShell: { value: t }, uFurLen: { value: furLen }, uFurDensity: { value: density } };
  patchWorld(m, {
    key: t > 0 ? '-fur' : '-fur0',
    vertexHead: FUR_HEAD_V, vertexBegin: FUR_BEGIN_V, fragmentHead: FUR_HEAD_F, color: FUR_COLOR_F,
    uniforms: null,
  });
  if (t > 0) { m.alphaToCoverage = true; m.side = THREE.DoubleSide; }
  return m;
}

export function addShells(mesh, inst, { layers = LAYERS } = {}) {
  const src = mesh.material, geo = mesh.geometry;
  const furLen = +src?.userData?.furLen || 0;
  if (!furLen || !geo?.attributes?.uv || !mesh.isSkinnedMesh) return [];
  const density = +src.userData.furDensity || 5.5;
  const out = [];
  // the skin under the coat (layer 0: the same mesh, darkened where fur grows)
  const base = shellMaterial(src, 0, furLen, density);
  mesh.material = base; inst?.mats?.push(base);
  for (let i = 1; i <= layers; i++) {
    const mat = shellMaterial(src, i / layers, furLen, density);
    const sm = new THREE.SkinnedMesh(geo, mat);
    sm.name = mesh.name + ':fur' + i;
    sm.bind(mesh.skeleton, mesh.bindMatrix);
    sm.castShadow = false; sm.receiveShadow = true; sm.frustumCulled = false;
    sm.userData.shell = i; sm.userData.noOutline = true;
    sm.raycast = () => {};
    mesh.parent.add(sm);
    inst?.mats?.push(mat);
    out.push(sm);
  }
  return out;
}

export function setShellDetail(meshes, step) {
  for (const m of meshes) m.visible = step > 0 && (m.userData.shell % step === 0 || m.userData.shell === LAYERS);
}

// a part without a UV map joins a furred one bare (u = 0), so the two can be folded into one mesh
export function ensureFurUv(geo) {
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  return geo;
}
export { SHARED };
