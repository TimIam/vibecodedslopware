// Clear ice and the light that runs through it, for the monsters of the Freezer Aisle (tools/art/mon_freezer.py).
// A model names a material and this dresses it at load (models.js), like the surface library does for srfw_*:
//   aotd_clear     ice you can see into: thin where you look straight at it, bright and white where it turns away, with
//                  cracks and frost inside and the freezer's strip light sliding over it. Without this file it is plain paint.
//   aotd_deep      thick ice, opaque: the painted heart shows where you look straight in, the edge turns bright, cracks lie inside
//   run_<hex>      a short pulse that travels outward from the middle of the body, a dim vein between two of them; a slow
//                  heartbeat while its owner hangs from the roof (anything skinned up above 1.6 m)
//   aotd_lit       paint with some light of its own: a face behind ice
// Every kind has one colour that nothing else in the aisle has, and a body darker than the snow it stands on (KIND).
//   flick_<hex>    a freezer lamp on its way out: steady, then a fit of blinking
import * as THREE from 'three';

const uIceT = { get value() { return (performance.now() / 1000) % 3600; } };      // one clock for all of them
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
const VERT = 'varying vec3 vIceP; varying float vIceS; varying float vIceUp;';
const PLACE = 'vIceP = position; vIceS = fract(modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.73) * 6.283; vIceUp = 0.0;';
const TALL = 'vIceUp = transformed.y;', HIGH = 'vIceUp = smoothstep(1.4, 1.65, transformed.y);';
const NOISE = `varying vec3 vIceP; varying float vIceS; varying float vIceUp; uniform float uIceT;
float iceH(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float iceN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(iceH(i), iceH(i + vec3(1,0,0)), f.x), mix(iceH(i + vec3(0,1,0)), iceH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(iceH(i + vec3(0,0,1)), iceH(i + vec3(1,0,1)), f.x), mix(iceH(i + vec3(0,1,1)), iceH(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const CLEAR = `{
  float iA2, iLum = dot(diffuseColor.rgb, vec3(0.333));              // painted white (a bevel, a crack) it is frost, not glass
  vec3 iV = normalize(vViewPosition); float iF = pow(1.0 - saturate(dot(normal, iV)), 1.7);
  vec3 iQ = vIceP * 6.0 + normal * 0.5;                                   // leans with the view: the cracks lie under the surface
  float iC = smoothstep(0.045, 0.0, abs(iceN(iQ) - 0.5)) * smoothstep(0.35, 0.65, iceN(iQ * 0.6 + 7.0)), iW = smoothstep(0.55, 0.95, iceN(iQ * 2.3 + 3.0));
  float iL = clamp(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.333)) / max(0.08, dot(diffuseColor.rgb, vec3(0.333))), 0.12, 1.6);
  float iH = dot(reflect(-iV, normal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float iB = smoothstep(0.10, 0.02, abs(iH - 0.5)) + 0.5 * smoothstep(0.05, 0.01, abs(iH - 0.76));          // the strip lights
  vec3 iE = mix(vec3(0.015, 0.075, 0.22), vec3(0.62, 0.88, 1.0), smoothstep(0.1, 0.95, iH));      // dark round the sides, or it is lost on a pale floor
  outgoingLight = outgoingLight * (1.0 - 0.72 * iF) + iE * iL * (0.06 + 0.62 * iF) + vec3(0.8, 0.95, 1.0) * iL * (0.32 * iB + 0.2 * iC + 0.1 * iW);
  iA2 = 0.5 * smoothstep(0.62, 1.0, iLum);
  diffuseColor.a = clamp(uIceA + iA2 + 0.62 * iF + 0.16 * iC + 0.1 * iW + 0.3 * iB, 0.0, 0.97) * opacity * (1.0 - 0.96 * smoothstep(2.3, 5.4, vIceUp));      // a skitterer's root fades into the dark above
  if (diffuseColor.a < 0.03) discard;
}`;
const DEEP = `{
  vec3 iV = normalize(vViewPosition); float iF = pow(1.0 - saturate(dot(normal, iV)), 2.0);
  vec3 iQ = vIceP * 5.0 + normal * 0.6;
  float iC = smoothstep(0.035, 0.0, abs(iceN(iQ) - 0.5)) * smoothstep(0.45, 0.7, iceN(iQ * 0.7 + 7.0)), iW = iceN(iQ * 1.7 + 3.0);
  float iL = clamp(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.333)) / max(0.08, dot(diffuseColor.rgb, vec3(0.333))), 0.12, 1.6);
  float iH = dot(reflect(-iV, normal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float iB = smoothstep(0.12, 0.02, abs(iH - 0.55));
  vec3 iN = normalize(cross(dFdx(vIceP), dFdy(vIceP)));                     // the facet itself, in the rest pose: each has its own shade
  float iUp = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), iS = 1.0 + 0.2 * sin(dot(iN, vec3(7.1, 13.7, 9.3)));
  outgoingLight = outgoingLight * (0.74 + 0.45 * iW) * iS + iL * (vec3(0.34, 0.66, 0.86) * (0.42 * iF + 0.12 * iB + 0.16 * iC + 0.4 * smoothstep(0.15, 1.0, iUp) * iS)) + diffuseColor.rgb * vec3(0.17, 0.23, 0.27) * iS      // a little of its own: the cave is dark
    + vec3(0.42, 0.70, 0.86) * pow(1.0 - saturate(dot(normal, iV)), 4.0) * smoothstep(-0.2, 0.6, iUp) * 0.8;      // and a thin pale line where it turns away: it parts the body from the floor behind
}`;
const RUN = `{ float iR = length(vIceP.xz), iS = fract(iR * 0.62 - uIceT * 0.75 + atan(vIceP.z, vIceP.x) * 0.9 + vIceS);
  float iK = smoothstep(0.0, 0.2, iS) * (1.0 - smoothstep(0.24, 0.3, iS)), iT = fract(uIceT * 0.28 + vIceS);
  float iBeat = exp(-pow((iT - 0.12) * 14.0, 2.0)) + 0.6 * exp(-pow((iT - 0.3) * 12.0, 2.0));
  totalEmissiveRadiance *= mix(0.25 + 1.9 * iK, 0.12 + 0.28 * iBeat, vIceUp); }`;
const LIT = 'totalEmissiveRadiance += diffuseColor.rgb * 0.32;';
const FLICK = `{ float iG = fract(sin(floor(uIceT * 15.0 + vIceS * 9.0) * 12.9898) * 43758.5453), iFit = step(0.62, 0.5 + 0.5 * sin(uIceT * 1.1 + vIceS) * cos(uIceT * 0.37 + vIceS * 2.0));
  totalEmissiveRadiance *= mix(1.0 + 0.08 * sin(uIceT * 3.0), 0.3 + 0.95 * iG, iFit); }`;

const KIND = {      // which light turns what colour
  freezer_frostling: { flick_e7faff: '#ffb02e', flick_6ee3ff: '#ff6a1f' }, glacial_skitterer: { run_6ee3ff: '#a45cff' }, icebound_cultist: { glow_6ee3ff: '#ffb052' },
};
const tint = (m, kind) => { if (done.has(m) || m.userData.kind) return; m.userData.kind = 1; const c = kind[m.name]; if (c) { m.color.set(c); m.emissive.set(c); } else if (/^(aotd_deep|srfw_snow)$/.test(m.name)) m.color.multiplyScalar(0.72); };
const done = new WeakSet();
function dress(m) {
  const clear = m.name === 'aotd_clear', deep = m.name === 'aotd_deep', run = /^run_/.test(m.name), flick = /^flick_/.test(m.name), lit = m.name === 'aotd_lit';
  if (!(clear || deep || run || flick || lit) || done.has(m)) return m;
  done.add(m);
  if (deep) { m.roughness = 0.24; m.flatShading = true; }
  if (clear) { m.transparent = true; m.depthWrite = true; m.roughness = 0.12; m.forceSinglePass = true; }
  const uIceA = { value: 0.17 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uIceT = uIceT; sh.uniforms.uIceA = uIceA;
    sh.vertexShader = after(after(sh.vertexShader, 'common', VERT), 'begin_vertex', PLACE); if (run || clear) sh.vertexShader = after(sh.vertexShader, 'skinning_vertex', run ? HIGH : TALL);
    let f = after(sh.fragmentShader, 'common', NOISE + (clear ? '\nuniform float uIceA;' : ''));
    f = clear || deep ? f.replace('#include <opaque_fragment>', (clear ? CLEAR : DEEP) + '\n#include <opaque_fragment>') : after(f, 'emissivemap_fragment', run ? RUN : lit ? LIT : FLICK);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => clear ? 'mon-ice' : deep ? 'mon-deep' : run ? 'mon-run' : lit ? 'mon-lit' : 'mon-flick';
  const clone = m.clone; m.clone = function () { return dress(clone.call(this)); };
  return m;
}
export function dressIce(root, name) {
  const kind = KIND[String(name).replace(/^mon_/, '')]; root?.traverse(o => { if (o.isMesh && o.material) { if (kind) tint(o.material, kind); dress(o.material); if (o.material.name === 'aotd_clear') o.renderOrder = 1; } });
  return root;
}
