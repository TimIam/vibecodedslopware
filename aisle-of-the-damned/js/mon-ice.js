// Clear ice and the light that runs through it, for the monsters of the Freezer Aisle (tools/art/mon_freezer.py).
// A model names a material and this dresses it at load (models.js), like the surface library does for srfw_*:
//   aotd_clear     ice you can see into: thin where you look straight at it, bright and white where it turns away, with
//                  cracks and frost inside and the freezer's strip light sliding over it. Without this file it is plain paint.
//   run_<hex>      a glow with pulses that travel outward from the middle of the body (down a skitterer's legs, a frostling's arms)
import * as THREE from 'three';

const uIceT = { get value() { return (performance.now() / 1000) % 3600; } };      // one clock for all of them
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
const VERT = 'varying vec3 vIceP; varying float vIceS;';
const PLACE = 'vIceP = position; vIceS = fract(modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.73) * 6.283;';
const NOISE = `varying vec3 vIceP; varying float vIceS; uniform float uIceT;
float iceH(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float iceN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(iceH(i), iceH(i + vec3(1,0,0)), f.x), mix(iceH(i + vec3(0,1,0)), iceH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(iceH(i + vec3(0,0,1)), iceH(i + vec3(1,0,1)), f.x), mix(iceH(i + vec3(0,1,1)), iceH(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const CLEAR = `{
  vec3 iV = normalize(vViewPosition); float iF = pow(1.0 - saturate(dot(normal, iV)), 1.7);
  vec3 iQ = vIceP * 6.0 + normal * 0.5;                                   // leans with the view: the cracks lie under the surface
  float iC = smoothstep(0.045, 0.0, abs(iceN(iQ) - 0.5)) * smoothstep(0.35, 0.65, iceN(iQ * 0.6 + 7.0)), iW = smoothstep(0.55, 0.95, iceN(iQ * 2.3 + 3.0));
  float iL = clamp(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.333)) / max(0.08, dot(diffuseColor.rgb, vec3(0.333))), 0.12, 1.6);
  float iH = dot(reflect(-iV, normal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float iB = smoothstep(0.10, 0.02, abs(iH - 0.5)) + 0.5 * smoothstep(0.05, 0.01, abs(iH - 0.76));          // the strip lights
  vec3 iE = mix(vec3(0.015, 0.075, 0.22), vec3(0.62, 0.88, 1.0), smoothstep(0.1, 0.95, iH));      // dark round the sides, or it is lost on a pale floor
  outgoingLight = outgoingLight * (1.0 - 0.72 * iF) + iE * iL * (0.06 + 0.62 * iF) + vec3(0.8, 0.95, 1.0) * iL * (0.32 * iB + 0.34 * iC + 0.16 * iW);
  diffuseColor.a = clamp(uIceA + 0.62 * iF + 0.4 * iC + 0.2 * iW + 0.35 * iB, 0.0, 0.97) * opacity;
}`;
const RUN = `{ float iR = length(vIceP.xz); float iK = 0.5 + 0.5 * sin(iR * 8.0 - uIceT * 5.5 + vIceS); totalEmissiveRadiance *= 0.10 + 1.7 * pow(iK, 5.0); }`;

const done = new WeakSet();
function dress(m) {
  const clear = m.name === 'aotd_clear', run = /^run_/.test(m.name);
  if (!(clear || run) || done.has(m)) return m;
  done.add(m);
  if (clear) { m.transparent = true; m.depthWrite = true; m.roughness = 0.12; m.forceSinglePass = true; }
  const uIceA = { value: 0.42 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uIceT = uIceT; sh.uniforms.uIceA = uIceA;
    sh.vertexShader = after(after(sh.vertexShader, 'common', VERT), 'begin_vertex', PLACE);
    let f = after(sh.fragmentShader, 'common', NOISE + (clear ? '\nuniform float uIceA;' : ''));
    f = clear ? f.replace('#include <opaque_fragment>', CLEAR + '\n#include <opaque_fragment>') : after(f, 'emissivemap_fragment', RUN);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => clear ? 'mon-ice' : 'mon-run';
  const clone = m.clone; m.clone = function () { return dress(clone.call(this)); };
  return m;
}
export function dressIce(root) {
  root?.traverse(o => { if (o.isMesh && o.material) { dress(o.material); if (o.material.name === 'aotd_clear') o.renderOrder = 1; } });
  return root;
}
