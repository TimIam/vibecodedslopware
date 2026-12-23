// Materials and the swimming vertex shader. Every part of a fish (skin, fins, eyes, teeth) runs the same warp, so
// nothing comes apart; the shadow pass runs it too.
import * as THREE from 'three';

const WARP = `
attribute vec4 aW;
uniform vec4 fW;   // body wave: amplitude, phase, wave number, head share
uniform vec4 fP;   // turn bend, thrash bend, fin phase, fin amplitude
uniform vec4 fJ;   // jaw angle, gill flare, hinge y, hinge z
uniform vec4 fS;   // where the wave starts, its power, paired-fin beat, sag of a long fish held in the air
#ifdef FISH_SCHOOL
attribute vec4 aSeed; // phase, speed scale, -, -
#endif
float fishOff(float s, float ph){
  float e = fW.w + (1. - fW.w) * pow(clamp((s - fS.x) / (1. - fS.x), 0., 1.4), fS.y);
  float c = s - .42;
  return fW.x * e * sin(fW.z * s - ph) + fP.x * c * abs(c) * 1.1 + fP.y * (c * c * 1.5 - .06);
}
float fishSag(float s){ float c = s - .42; return fS.w * (.09 - c * c * (c < 0. ? .5 : 1.5) + .10 * sin(s * 8.5 + 1.9)); }
void fishWarp(inout vec3 p, inout vec3 n){
  float ph = fW.y;
  #ifdef FISH_SCHOOL
  ph = ph * aSeed.y + aSeed.x;
  #endif
  if (aW.x > 0.) { float a = -fJ.x * aW.x, c = cos(a), s = sin(a); vec2 q = p.yz - fJ.zw; p.yz = fJ.zw + vec2(c*q.x + s*q.y, -s*q.x + c*q.y); n.yz = vec2(c*n.y + s*n.z, -s*n.y + c*n.z); }
  p.x += sign(p.x) * aW.y * fJ.y; p.z += aW.y * fJ.y * .25;
  if (aW.z > 0.) p.x += aW.z * fP.w * sin(fP.z + aW.w);
  else if (aW.z < 0.) { float b = sin(fP.z * .8 + aW.w) * fP.w * 1.2 + fS.z; p.x -= sign(p.x) * aW.z * b; p.y += aW.z * b * .7; }
  float s = .5 - p.z, h = .01, f = fishOff(s, ph), d = (fishOff(s + h, ph) - fishOff(s - h, ph)) / (2. * h);  // slope toward the tail
  if (fS.w != 0.) { float g = (fishSag(s + h) - fishSag(s - h)) / (2. * h), k = inversesqrt(1. + g * g), y = p.y; p.y = fishSag(s) + y * k; p.z += y * g * k; n.yz = vec2(n.y * k - n.z * g * k, n.y * g * k + n.z * k); }
  float l = inversesqrt(1. + d * d); float x = p.x;
  float zc = p.z * (1. - .5 * min(fP.y * fP.y * .35 + fW.x * fW.x * fW.z * fW.z * .25 * fW.w, .5));
  p = vec3(f + x * l, p.y, zc + x * d * l);
  n = vec3(n.x * l - n.z * d * l, n.y, n.z * l + n.x * d * l);
}
`;
const backlit = `
	{ vec3 through = saturate( dot( - geometryNormal, directLight.direction ) * .8 + .2 ) * directLight.color; reflectedLight.directDiffuse += through * BRDF_Lambert( material.diffuseContribution ) * FIN_THROUGH; }
	reflectedLight.directSpecular += irradiance * specularBRDF`;
export function warpMaterial(mat, U, { school = false, through = 0, wet = false, fray = false } = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = (school ? '#define FISH_SCHOOL\n' : '') + sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + WARP)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( normal ); { vec3 _p = vec3( position ); fishWarp( _p, objectNormal ); }')
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3( position ); { vec3 _n = vec3( 0., 1., 0. ); fishWarp( transformed, _n ); }');
    if (wet) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('material.clearcoatF90 = 1.0', 'float stalk = ( 1. - .6 * smoothstep( .8, .92, vMapUv.x ) ) * ( 1. - .7 * smoothstep( .925, .985, vMapUv.x ) ); material.clearcoatF0 *= stalk; material.clearcoatF90 = 0.42 * stalk')); // slime, not glass: keeps dark backs dark; and none where the tail stalk turns edge on, or it glints like a knob
    // the flesh runs out over the tail rays in uneven fingers instead of ending in a cut sleeve
    if (fray) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
	{ float e = smoothstep( .974, 1., vMapUv.x ), y = vMapUv.y * 61.; float f = abs( fract( y + .35 * sin( y * .37 ) ) - .5 ) * 2.; if ( e > .16 + .5 * f + .3 * fract( sin( floor( y * 2. ) * 12.9 ) * 437.5 ) ) discard; }`);
    if (through) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directSpecular += irradiance * specularBRDF', backlit.replace('FIN_THROUGH', typeof through === 'number' ? through.toFixed(2) : through)));
  };
  mat.customProgramCacheKey = () => `fish3|${school}|${through}|${wet}|${fray}`;
  return mat;
}
export const makeUniforms = () => ({ fW: { value: new THREE.Vector4(0.03, 0, 6, 0.1) }, fP: { value: new THREE.Vector4() }, fJ: { value: new THREE.Vector4() }, fS: { value: new THREE.Vector4(0.25, 1.6, 0, 0) } });

export function depthMaterial(U, alphaMap, school) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  if (alphaMap) { m.alphaMap = alphaMap; m.alphaTest = 0.4; }
  return warpMaterial(m, U, { school });
}
export function texture(canvas, { srgb = false, shared = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; if (shared) t.userData.shared = true;
  const bitmap = typeof ImageBitmap !== 'undefined' && canvas instanceof ImageBitmap; if (bitmap) t.flipY = false;   // from the fish worker, already turned over
  t.onUpdate = () => { t.onUpdate = null; if (bitmap) canvas.close(); else canvas.width = canvas.height = 1; };        // the GPU has it now: give the memory back
  return t;
}
