// Clear ice and the light that runs through it, for the monsters of the Freezer Aisle (tools/art/mon_freezer.py).
// A model names a material and this dresses it at load (models.js), like the surface library does for srfw_*:
//   aotd_clear     ice you can see into: thin where you look straight at it, bright and white where it turns away, with
//                  cracks and frost inside and the freezer's strip light sliding over it. Without this file it is plain paint.
//   aotd_deep      thick ice, opaque: the painted heart shows where you look straight in, the edge turns bright, cracks lie inside
//   run_<hex>      a short pulse that travels outward from the middle of the body, a dim vein between two of them; a slow
//                  heartbeat while its owner hangs from the roof (anything skinned up above 1.6 m)
//   aotd_lit       paint with some light of its own: a face behind ice
//   aotd_rime      freezer frost: furry, white, sparkling, never grey
//   flick_<hex>    a freezer lamp on its way out: steady, then a fit of blinking. Its paint is its colour, so one lamp can run from white to blue
// Paint alpha below 1 makes it milk (0.5 = none to see through); a window can fade into it.
// The paint says how thick clear ice is: pale = a window, blue = you look through a hand's breadth of it, white = frost.
// Every edge of the deep and the clear ice is worn round and chipped here: the corner normals say where the edges are.
// material.iceHang (js/monanim.js) 0..1: it hangs from the roof and is as dark as the stalactites round it.
// material.iceDim 0..1: it is dead, and the light in its legs and its eyes goes out.
// material.iceCut: for the camera that looks through where the roof would be. The ice it hangs in thins out upward and is gone at that height,
//   and what is folded up inside it is not drawn at all until it lets go. Below 0: a portrait, which shows the creature and not the ice round it.
import * as THREE from 'three';
import { inWorld } from './cull.js';

const uIceT = { get value() { return (performance.now() / 1000) % 3600; } };      // one clock for all of them
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
const VERT = 'varying float vIceY; varying vec3 vIceP; varying float vIceS; varying float vIceUp; varying vec3 vIceN;';
const PLACE = 'vIceY = position.y; vIceP = position; vIceS = fract(modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.73) * 6.283; vIceUp = 0.0;';
const TALL = 'vIceY = transformed.y;', HIGH = TALL + ' vIceUp = smoothstep(1.4, 1.65, transformed.y);';
// its sheath is the one piece drawn at ten times its size: everything else up there is what hides inside
const HIDE = `float iBig = length(fwidth(vIceP)) / max(1e-6, length(fwidth(vViewPosition))); bool iSheath = iBig < 0.3; if (uIceCut < 0.0) { if (iSheath && uIceHang > 0.5) discard; } else if (uIceCut < 900.0 && uIceHang > 0.5 && !iSheath && vIceY > 2.2) discard;`;
const NOISE = `varying float vIceY; varying vec3 vIceP; varying float vIceS; varying float vIceUp; varying vec3 vIceN; uniform float uIceT; uniform float uIceHang; uniform float uIceDim; uniform float uIceCut; float iEdge = 0.0;
float iceH(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float iceN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(iceH(i), iceH(i + vec3(1,0,0)), f.x), mix(iceH(i + vec3(0,1,0)), iceH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(iceH(i + vec3(0,0,1)), iceH(i + vec3(1,0,1)), f.x), mix(iceH(i + vec3(0,1,1)), iceH(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
// after the normal is known: how near the edge of its facet a point lies, and the edge worn round there
const BEVEL = `{
  vec3 iNs = normalize(vIceN) * faceDirection; float iD = 1.0 - dot(normal, iNs), iR = iceN(vIceP * 17.0);
  iEdge = smoothstep(0.03 + 0.07 * iR, 0.12 + 0.09 * iR, iD);
  normal = normalize(mix(normal, iNs, max(0.75 * iEdge, 0.92 * uIceHang)));      // while it hangs it is as smooth as the stalactites
  vec3 iG = vec3(iceN(vIceP * 38.0), iceN(vIceP * 38.0 + 19.0), iceN(vIceP * 38.0 + 41.0)) - 0.5, iB2 = vec3(iceN(vIceP * 9.0 + 5.0), iceN(vIceP * 9.0 + 23.0), iceN(vIceP * 9.0 + 47.0)) - 0.5;
  normal = normalize(normal + 0.16 * iG + 0.34 * iB2);       // not glass out of a mould: it was hacked, it melted and it froze again
}`;
const CLEAR = `{
  float iMk = saturate((1.0 - diffuseColor.a / max(opacity, 0.01)) * 2.0); iMk = smoothstep(0.0, 1.0, iMk * (0.78 + 0.5 * iceN(vIceP * 7.0 + 2.0)));      // paint alpha 1 .. 0.5: from clear to milk
  float iA2, iLum = dot(diffuseColor.rgb, vec3(0.333)), iTh = smoothstep(0.45, 0.96, 1.0 - diffuseColor.r / max(0.02, diffuseColor.b));              // painted white (a bevel, a crack) it is frost, not glass
  vec3 iV = normalize(vViewPosition); float iF = pow(1.0 - saturate(dot(normal, iV)), 1.7);
  vec3 iQ = vIceP * 6.0 + normal * 0.5;                                   // leans with the view: the cracks lie under the surface
  float iC = smoothstep(0.045, 0.0, abs(iceN(iQ) - 0.5)) * smoothstep(0.35, 0.65, iceN(iQ * 0.6 + 7.0)), iW = smoothstep(0.55, 0.95, iceN(iQ * 2.3 + 3.0));
  float iL = clamp(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.333)) / max(0.08, dot(diffuseColor.rgb, vec3(0.333))), 0.12, 1.6);
  float iH = dot(reflect(-iV, normal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float iB = smoothstep(0.10, 0.02, abs(iH - 0.5)) + 0.5 * smoothstep(0.05, 0.01, abs(iH - 0.76));          // the strip lights
  vec3 iE = mix(vec3(0.015, 0.075, 0.22), vec3(0.62, 0.88, 1.0), smoothstep(0.1, 0.95, iH));      // dark round the sides, or it is lost on a pale floor
  outgoingLight = outgoingLight * (1.0 - 0.72 * iF) + iE * iL * (0.06 + 0.62 * iF) + vec3(0.8, 0.95, 1.0) * iL * (0.32 * iB + 0.2 * iC + 0.1 * iW);
  float iD2 = iceN(iQ * 0.45 + 11.0);
  outgoingLight += iL * iTh * mix(vec3(0.03, 0.16, 0.36), vec3(0.34, 0.72, 0.95), iD2 * iD2) * 0.42 + vec3(0.75, 0.93, 1.0) * iL * iEdge * (0.25 + 0.5 * iceN(vIceP * 26.0));      // thick ice holds light: blue in the deep of it, cloudy in places
  outgoingLight *= 1.0 - 0.62 * uIceHang;
  outgoingLight = mix(outgoingLight, iL * (diffuseColor.rgb * 0.6 + vec3(0.17, 0.36, 0.5)) * (0.82 + 0.4 * iD2 + 0.35 * iW + 0.25 * iC) + iL * vec3(0.5, 0.8, 0.98) * (0.3 * iF + 0.35 * iEdge + 0.12 * iB), 0.92 * iMk);
  iA2 = 0.5 * smoothstep(0.62, 1.0, iLum) + (0.66 + 0.2 * iD2) * iTh + 0.32 * iEdge;
  diffuseColor.a = clamp(uIceA + iA2 + 0.62 * iF + 0.16 * iC + 0.1 * iW + 0.3 * iB + 0.9 * iMk, 0.0, 0.985) * opacity;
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
  float iDk = smoothstep(0.03, 0.55, dot(diffuseColor.rgb, vec3(0.333)));      // what is painted dark stays dark: no frost and little sheen on it, or every creature down here is one pale heap
  float iUp = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), iS = 1.0 + 0.2 * sin(dot(iN, vec3(7.1, 13.7, 9.3)));
  float iSt = iceN(vec3(vIceP.x * 34.0, vIceP.y * 9.0, vIceP.z * 34.0)), iFr = smoothstep(0.42, 0.9, iUp + 0.55 * (iceN(vIceP * 15.0) - 0.5) + 0.35 * (iceN(vIceP * 46.0) - 0.5)) * mix(0.08, 1.0, iDk);      // melt streaks; frost lies on what faces up
  outgoingLight = outgoingLight * (0.62 + 0.45 * iW + 0.22 * iSt) * iS + mix(0.3, 1.0, iDk) * iL * (vec3(0.34, 0.66, 0.86) * (0.42 * iF + 0.12 * iB + 0.16 * iC + 0.22 * smoothstep(0.15, 1.0, iUp) * iS)) + diffuseColor.rgb * vec3(0.17, 0.23, 0.27) * iS;      // a little of its own: the cave is dark
  outgoingLight = mix(outgoingLight, iL * vec3(0.66, 0.84, 0.98) * (0.72 + 0.4 * iceN(vIceP * 60.0)), 0.5 * iFr) + mix(0.3, 1.0, iDk) * iL * vec3(0.5, 0.74, 0.92) * iEdge * (0.12 + 0.5 * smoothstep(0.35, 0.8, iceN(vIceP * 22.0 + 3.0)));
  outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.62, 0.86, 0.88), uIceHang);
  if (!iSheath) outgoingLight *= mix(vec3(1.0), vec3(0.26, 0.55, 0.56), uIceHang);      // claws among the teeth of the ice: the same teal
  if (iSheath && uIceCut < 900.0) { float iFa = 1.0 - smoothstep(uIceCut - 2.5, uIceCut, vIceY + 0.5 * (iceN(vec3(vIceP.xz * 60.0, vIceP.y * 12.0)) - 0.5)); diffuseColor.a = iFa * iFa * (3.0 - 2.0 * iFa); }
}`;
const RUN = `{ totalEmissiveRadiance *= (1.0 - 0.7 * uIceHang) * (1.0 - 0.9 * uIceDim); float iR = length(vIceP.xz), iS = fract(iR * 0.62 - uIceT * 0.75 + atan(vIceP.z, vIceP.x) * 0.9 + vIceS);
  float iK = smoothstep(0.0, 0.2, iS) * (1.0 - smoothstep(0.24, 0.3, iS)), iT = fract(uIceT * 0.28 + vIceS);
  float iBeat = exp(-pow((iT - 0.12) * 14.0, 2.0)) + 0.6 * exp(-pow((iT - 0.3) * 12.0, 2.0));
  totalEmissiveRadiance *= mix(0.25 + 1.9 * iK, 0.12 + 0.28 * iBeat, vIceUp) * pow(saturate(dot(normal, normalize(vViewPosition))), 1.8); }`;      // brightest down its middle: a glow in the ice, not a stripe on it
const LIT = 'diffuseColor.rgb *= (1.0 - 0.78 * uIceDim) * (1.0 - 0.8 * uIceHang); totalEmissiveRadiance += diffuseColor.rgb * 0.36;';
const RIME = `{ float iG = iceN(vIceP * 70.0), iG2 = iceN(vIceP * 24.0 + 9.0), iV2 = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  diffuseColor.rgb *= 0.72 + 0.5 * iG2; totalEmissiveRadiance += diffuseColor.rgb * vec3(0.30, 0.36, 0.40) + vec3(0.5, 0.75, 0.95) * (0.22 * iV2 * iV2 + 0.9 * smoothstep(0.86, 0.97, iG) * iV2); }`;
const FLICK = `{ float iG = fract(sin(floor(uIceT * 15.0 + vIceS * 9.0) * 12.9898) * 43758.5453), iFit = step(0.62, 0.5 + 0.5 * sin(uIceT * 1.1 + vIceS) * cos(uIceT * 0.37 + vIceS * 2.0));
  vec3 iHue = diffuseColor.rgb / 0.3; totalEmissiveRadiance *= iHue * mix(1.0 + 0.08 * sin(uIceT * 3.0), 0.3 + 0.95 * iG, iFit); }`;

const done = new WeakSet();
function dress(m) {
  const clear = m.name === 'aotd_clear', deep = m.name === 'aotd_deep', run = /^run_/.test(m.name), flick = /^flick_/.test(m.name), lit = m.name === 'aotd_lit', rime = m.name === 'aotd_rime';
  if (!(clear || deep || run || flick || lit || rime) || done.has(m)) return m;
  done.add(m);
  if (deep) { m.roughness = 0.24; m.flatShading = true; }
  if (rime) m.roughness = 0.95;
  if (run) { m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false; }
  if (clear) { m.flatShading = true; m.transparent = true; m.depthWrite = true; m.roughness = 0.12; m.forceSinglePass = true; }
  const uIceA = { value: 0.12 }, uIceHang = { value: 0 }, uIceDim = { value: 0 }, uIceCut = { value: 1e3 }; m.iceHang = uIceHang; m.iceDim = uIceDim; m.iceCut = uIceCut;
  m.onBeforeCompile = sh => {
    sh.uniforms.uIceT = uIceT; sh.uniforms.uIceA = uIceA; sh.uniforms.uIceHang = uIceHang; sh.uniforms.uIceDim = uIceDim; sh.uniforms.uIceCut = uIceCut;
    sh.vertexShader = after(after(sh.vertexShader, 'common', VERT), 'begin_vertex', PLACE); sh.vertexShader = after(sh.vertexShader, 'normal_vertex', 'vIceN = normalize(transformedNormal);'); sh.vertexShader = after(sh.vertexShader, 'skinning_vertex', run ? HIGH : TALL);
    let f = after(sh.fragmentShader, 'common', NOISE + (clear ? '\nuniform float uIceA;' : ''));
    f = after(f, 'clipping_planes_fragment', HIDE); if (clear || deep) f = after(f, 'normal_fragment_maps', BEVEL);
    f = clear || deep ? f.replace('#include <opaque_fragment>', (clear ? CLEAR : DEEP) + '\n#include <opaque_fragment>') : after(f, 'emissivemap_fragment', run ? RUN : lit ? LIT : rime ? RIME : FLICK);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => clear ? 'mon-ice' : deep ? 'mon-deep' : run ? 'mon-run' : lit ? 'mon-lit' : rime ? 'mon-rime' : 'mon-flick';
  const clone = m.clone; m.clone = function () { return dress(clone.call(this)); };
  return m;
}
export function dressIce(root) {
  root?.traverse(o => { if (o.isMesh && o.material) { dress(o.material); if (o.material.name === 'aotd_clear') o.renderOrder = 1; } });
  return root;
}

// ---- what the four of them stand on and hang from; js/monanim.js calls these
// Pale things float on an ice floor. Under each lies a navy shade, tight round the body and dark right under every foot
// that is down: one mesh, one draw call, with or without real shadows.
const FEET = {      // [foot bones, the size of the dark under one of them (m), the shade of the body (m)]
  mon_freezer_frostling: [['footL', 'footR'], 0.44, 1.25],
  mon_freezer_yeti: [['footL', 'footR'], 0.78, 2.1],
  mon_icebound_cultist: [['footL', 'footR'], 0.62, 1.35],
  mon_glacial_skitterer: [['footL0', 'footR0', 'footL1', 'footR1', 'footL2', 'footR2'], 0.26, 1.35],
};
let shadeMat = null; const _v = new THREE.Vector3();
export function iceShade(o) {
  if (!shadeMat) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.82)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    shadeMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x030a24, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  const [feet] = FEET[o.userData.model] || [[]], n = 1 + feet.length, geo = new THREE.BufferGeometry(), uv = [], idx = [];
  for (let i = 0; i < n; i++) { uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 16), 4)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, shadeMat); m.name = 'mon_blob'; m.renderOrder = 2; m.frustumCulled = false; m.raycast = () => {}; m.userData.icy = true; m.userData.noPortrait = true;
  m.userData.bones = ['body', ...feet].map(b => o.getObjectByName(b));
  return m;
}
/** each frame: the shade follows body and feet; whoever hangs from the roof is as dark as the stalactites round it. st: the clip that plays. */
export function iceTick(o, blob, st, dt) {
  const u = o.userData, F = FEET[u.model]; if (!F) return;
  const { position: P, color: C } = blob.geometry.attributes;
  blob.userData.bones.forEach((b, i) => {
    if (!b) return;
    o.worldToLocal(b.getWorldPosition(_v)); const y = _v.y, foot = i > 0, s = 0.5 * (foot ? F[1] : F[2]) * (foot ? 1 : 1 + 0.12 * Math.max(0, y - 1)), up = foot ? Math.max(0, 1 - Math.max(0, y - 0.24) / 0.22) : y > 2 ? 0.3 : 0.78;
    for (let k = 0; k < 4; k++) { P.setXYZ(i * 4 + k, _v.x + (k === 1 || k === 2 ? s : -s), foot ? 0.045 : 0.04, _v.z + (k > 1 ? s : -s)); C.setXYZW(i * 4 + k, 1, 1, 1, foot ? 0.85 * up : up); }
  });
  P.needsUpdate = C.needsUpdate = true;
  if (!u.clips?.wait) return;
  if (!u.hangs) {                       // its own copies of the materials: the one beside it may be down already
    u.hangs = { k: st === 'wait' ? 1 : 0, m: [] };
    o.traverse(m => { if (m.isMesh && m.material?.iceHang) { const mat = m.material = m.material.clone(); u.hangs.m.push(mat); if (mat.name === 'aotd_deep') mat.transparent = true; m.onBeforeRender = (r, s, cam) => { mat.iceCut.value = !inWorld() ? -1 : cam.isOrthographicCamera ? 5 : 1e3; }; } });
  }
  const H = u.hangs, w = u.clips.wait, up = w.isRunning() && w.getEffectiveWeight() > 0.6 ? 1 : 0; H.k += (up - H.k) * Math.min(1, dt * (up ? 3 : 22)); H.dim = Math.max(0, Math.min(1, (H.dim || 0) + (st === 'death' ? dt * 0.9 : -dt * 4))); for (const m of H.m) { m.iceHang.value = H.k; if (m.name === 'aotd_deep') m.roughness = 0.24 + 0.4 * H.k; m.iceDim.value = H.dim; }
}
