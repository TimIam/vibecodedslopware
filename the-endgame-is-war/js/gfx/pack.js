// Loads assets/*.bin.gz (tools/build-pack.mjs) and draws them: soldiers as instanced crowds with their animation in a
// texture, scenery as instanced scatters with levels of detail. Surfaces are the realistic look's (surface.js).
import * as THREE from 'three';
import { GLSL_SURFACE } from './surface.js';
const DIR = new URL('../../assets/', import.meta.url);
export const TIME = { value: 0 };
export const WIND = { value: 0.25 };
export const SNOW = { value: 0 }, FALL = { value: 0 };   // winter on roofs and branches; autumn in the leaves
export const men = {}, land = {};
export let CLIPS = [];
let foliage = null;

async function unzip(name, onBytes) {
  const r = await fetch(new URL(name, DIR)); if (!r.ok) throw new Error(name + ' ' + r.status);
  const rd = r.body.getReader(), ch = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; onBytes?.(value.length); }
  let b = new Uint8Array(n), o = 0; for (const c of ch) { b.set(c, o); o += c.length; }
  if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());   // (some servers unzip it on the way)
  const hl = new DataView(b.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl)));
  return { head, buf: b.buffer, base: 4 + hl };
}
function geom(m, buf, base) {
  const g = new THREE.BufferGeometry(), n = m.n, P = new Uint16Array(buf, base + m.p, n * 3), F = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) F[i] = m.lo[i % 3] + P[i] / 65535 * (m.hi[i % 3] - m.lo[i % 3]);
  const N4 = new Int8Array(buf, base + m.nr, n * 4), N = new Int8Array(n * 4), S = new Uint8Array(n * 4), C = new Uint8Array(buf, base + m.c, n * 4);
  for (let i = 0; i < n; i++) { N[i * 4] = N4[i * 4]; N[i * 4 + 1] = N4[i * 4 + 1]; N[i * 4 + 2] = N4[i * 4 + 2]; S[i * 4] = N4[i * 4 + 3]; S[i * 4 + 1] = Math.round(C[i * 4 + 3] / 127); }
  g.setAttribute('position', new THREE.BufferAttribute(F, 3));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true));
  g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(C), 4, true));
  g.setAttribute('aSrf', new THREE.BufferAttribute(S, 4, false));
  if (m.j != null) { g.setAttribute('aJ', new THREE.BufferAttribute(new Uint8Array(buf.slice(base + m.j, base + m.j + n * 4)), 4, false)); g.setAttribute('aW', new THREE.BufferAttribute(new Uint8Array(buf.slice(base + m.w, base + m.w + n * 4)), 4, true)); }
  if (m.uv != null) { const U = new Uint16Array(buf, base + m.uv, n * 2), u = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) u[i] = U[i] / 65535; g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); }
  g.setIndex(new THREE.BufferAttribute(m.wide ? new Uint32Array(buf.slice(base + m.i, base + m.i + m.ni * 4)) : new Uint16Array(buf.slice(base + m.i, base + m.i + m.ni * 2)), 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...m.lo), new THREE.Vector3(...m.hi)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}
export async function loadPacks(onProgress) {
  const total = 5.9e6; let got = 0; const on = n => { got += n; onProgress?.(Math.min(0.98, got / total)); };
  const [m, l, tex] = await Promise.all([unzip('men.bin.gz', on), unzip('land.bin.gz', on), new THREE.TextureLoader().loadAsync(new URL('foliage.webp', DIR).href)]);
  CLIPS = m.head.clips;
  for (const [id, q] of Object.entries(m.head.models)) {
    const t = new THREE.DataTexture(new Uint16Array(m.buf.slice(m.base + q.anim, m.base + q.anim + q.frames * q.bones * 24)), q.bones * 3, q.frames, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true;
    men[id] = { id, bones: q.bones, clips: q.clips, tex: t, lods: q.lods.map(x => geom(x, m.buf, m.base)) };
  }
  for (const [id, q] of Object.entries(l.head.models)) { const lods = q.lods.map(L => ({ solid: L.solid && geom(L.solid, l.buf, l.base), cards: L.cards && geom(L.cards, l.buf, l.base) })); const b = new THREE.Box3(); for (const g of [lods[0].solid, lods[0].cards]) if (g) b.union(g.boundingBox); land[id] = { id, lods, box: b }; }
  farPines(); farWheat(); foliage = tex; foliage.colorSpace = THREE.SRGBColorSpace; foliage.flipY = false; foliage.anisotropy = 4;
  onProgress?.(1);
}

// From far off a pine is a stack of ragged skirts, and standing wheat is a comb. Simplifying the real models loses both, so these are made here.
function shape(tris) { const n = tris.length * 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Uint8Array(n * 4), S = new Uint8Array(n * 4); tris.forEach((t, i) => { const [a, b, c, col, up] = t, ab = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), v = ab.cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize(); v.y += up || 0; v.normalize(); [a, b, c].forEach((q, j) => { const k = i * 3 + j; P.set(q, k * 3); N.set([v.x, v.y, v.z], k * 3); const w = col[j] || col[0]; K.set([...w.map(x => Math.round(Math.sqrt(x) * 255)), 0], k * 4); S.set([t[5] ?? 3, 0, 0, 0], k * 4); }); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(K, 4, true)); g.setAttribute('aSrf', new THREE.BufferAttribute(S, 4, false)); g.setIndex([...Array(n).keys()]); g.computeBoundingBox(); g.computeBoundingSphere(); return g; }
function farPines() { for (const [id, H, R] of [['pine_far_1', 27, 5.6], ['pine_far_2', 33, 7.6]]) for (const [l, T, M] of [[1, 8, 8], [2, 5, 6]]) { const o = [], lit = [0.045, 0.098, 0.036], dk = [0.010, 0.026, 0.012], br = [0.14, 0.09, 0.05]; for (let t = 0; t < T; t++) { const k = t / T, y0 = H * (0.13 + 0.87 * k), y1 = Math.min(H, y0 + H * 0.87 / T * 1.9), r = R * (1 - k) ** 0.85 + 0.35; for (let i = 0; i < M; i++) { const a = (i + t * 0.37) / M * 6.283, b = (i + 1 + t * 0.37) / M * 6.283, m = (a + b) / 2, j = 0.86 + ((i * 7 + t * 5) % 5) * 0.07, A = [Math.cos(a) * r * 0.66, y0 + r * 0.16, Math.sin(a) * r * 0.66], B = [Math.cos(b) * r * 0.66, y0 + r * 0.16, Math.sin(b) * r * 0.66], tip = [Math.cos(m) * r * j, y0 - r * 0.1, Math.sin(m) * r * j], top = [0, y1, 0]; o.push([top, B, tip, [dk, lit, lit], 0.5], [top, tip, A, [dk, lit, lit], 0.5]); } } for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283, b = (i + 1) / 4 * 6.283; o.push([[0, H * 0.4, 0], [Math.cos(b) * 0.85, 0, Math.sin(b) * 0.85], [Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85], [br], 0, 1]); } land[id].lods[l] = { solid: shape(o), cards: null }; } }
function farWheat() { const o = [], a = [0.34, 0.22, 0.05], b = [0.62, 0.45, 0.16]; for (let i = 0; i < 17; i++) { const x = -12 + i * 1.45, h = 3.7 + (i * 7 % 5) * 0.28; o.push([[x - 0.35, 0, 0.25], [x + 1.5, 0, 0.1], [x + 0.6, h, 0.35], [a, a, b], 0.9], [[x + 1.5, 0, -0.1], [x - 0.35, 0, -0.25], [x + 0.4, h * 0.95, -0.35], [a, a, b], 0.9]); } const g = shape(o), L = land.field_wheat_row.lods; L[1] = { solid: g, cards: null }; L[2] = { solid: g, cards: null }; }

// ------------------------------------------------------------------ the surface shader, shared by everything
const V_HEAD = /* glsl */`
attribute vec4 aCol; attribute vec4 aSrf; varying vec3 vCol; varying float vSid; varying vec3 vObj; varying vec3 vWp; uniform float uTime, uWind;
#ifdef WAR_TINT_I
attribute vec3 iTint; 
#endif
uniform vec3 uT1, uT2;
vec3 warTint(float seed) {
  vec3 c = aCol.rgb * aCol.rgb;
  float l = dot(c, vec3(0.3, 0.6, 0.1));
  #ifdef WAR_TINT_I
  vec3 t1 = iTint, t2 = mix(iTint * 0.35, vec3(0.75, 0.68, 0.5), 0.35);
  #else
  vec3 t1 = uT1, t2 = uT2;
  #endif
  if (aSrf.y > 1.5) c = t2 * (0.35 + l * 1.5); else if (aSrf.y > 0.5) c = t1 * (0.35 + l * 1.5);
  else c *= 0.88 + 0.24 * seed;
  return c;
}`;
const F_HEAD = /* glsl */`varying vec3 vCol; varying float vSid; varying vec3 vObj; varying vec3 vWp;\n${GLSL_SURFACE}`;
const F_COLOR = /* glsl */`
  diffuseColor.rgb *= vCol;
  float egR, egM, egB, egAv; vec3 egF; eg_surf(vSid, egR, egM, egB, egF, egAv);
  vec3 egP = vObj * egF; float egK = 1.0 - smoothstep(0.3, 1.1, length(fwidth(egP))); float egN = egK > 0.01 ? eg_fbm3(egP) : 0.5;
  diffuseColor.rgb *= 1.0 + (egN - 0.5) * 2.0 * egAv * egK;`;
const F_ROUGH = `roughnessFactor = clamp(egR + (egN - 0.5) * 0.3 * egK, 0.05, 1.0);`, F_METAL = `metalnessFactor = egM;`;
const F_NORMAL = `if (egB * egK > 0.01) normal = eg_bump(normal, -vViewPosition, egN * egB * egK * 0.55 / max(egF.x, max(egF.y, egF.z)));`;
const F_OUT = /* glsl */`
  #if NUM_DIR_LIGHTS > 0
  { vec3 egL = directionalLights[0].direction, egV = normalize(vViewPosition);
    if (vSid > 2.5 && vSid < 3.5) outgoingLight += diffuseColor.rgb * directionalLights[0].color * (max(dot(-normal, egL), 0.0) * 0.16 + 0.03) * vec3(1.05, 1.15, 0.6);
    float egFz = pow(1.0 - max(dot(normal, egV), 0.0), 3.0);
    if (vSid > 7.5 && vSid < 8.5) outgoingLight += diffuseColor.rgb * egFz * 0.5; else if (vSid > 3.5 && vSid < 4.5) outgoingLight += diffuseColor.rgb * egFz * 0.22; }
  #endif
  if (vSid > 15.5) outgoingLight += diffuseColor.rgb * 1.7;`;
function patchFrag(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + F_HEAD).replace('#include <color_fragment>', '#include <color_fragment>\n' + F_COLOR)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + F_ROUGH).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + F_METAL)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + F_NORMAL).replace('#include <opaque_fragment>', F_OUT + '\n#include <opaque_fragment>');
}

// ------------------------------------------------------------------ scenery
const SWAY = /* glsl */`{ vec4 o = vec4(0.0, 0.0, 0.0, 1.0);
  #ifdef USE_INSTANCING
  o = instanceMatrix * o;
  #endif
  float s = sin(uTime * 1.3 + o.x * 0.05 + o.z * 0.07 + transformed.y * 0.2) * 0.6 + sin(uTime * 2.9 + o.z * 0.11 + transformed.x) * 0.25; transformed.xz += s * uWind * max(transformed.y, 0.0) * 0.045; }`;
function landMat(cards) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...(cards ? { map: foliage, alphaTest: 0.4, side: THREE.DoubleSide } : {}) });
  m.customProgramCacheKey = () => 'war-land' + (cards ? 'c' : '');
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = TIME; sh.uniforms.uWind = WIND; sh.uniforms.uSnow = SNOW; sh.uniforms.uFall = FALL; sh.uniforms.uT1 = { value: new THREE.Color(1, 1, 1) }; sh.uniforms.uT2 = { value: new THREE.Color(1, 1, 1) };
    sh.vertexShader = '#define WAR_TINT_I\n' + sh.vertexShader.replace('#include <common>', '#include <common>\n' + V_HEAD)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vObj = position; vSid = aSrf.x; vCol = warTint(fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.71)); ${cards ? 'if (uFall > 0.0 && aCol.g > aCol.r * 0.9) { float fs = fract(instanceMatrix[3].x * 0.131 + instanceMatrix[3].z * 0.173); float l = dot(vCol, vec3(0.4, 0.6, 0.0)); vCol = mix(vCol, l * mix(vec3(2.1, 1.0, 0.18), vec3(1.9, 0.5, 0.12), fs), uFall * smoothstep(0.1, 0.4, fs)); }' : ''} ${cards ? SWAY : ''}`).replace('#include <common>', '#include <common>\nuniform float uFall;');
    patchFrag(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (uSnow > 0.0) { float up = (vec4(normal, 0.0) * viewMatrix).y; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.77, 0.85), uSnow * smoothstep(0.5, 0.95, up + (egN - 0.5) * 0.5) * 0.72); }');
  };
  return m;
}
let _solid = null, _cards = null, _cardDepth = null;
export const solidMat = () => _solid ||= landMat(false);
const cardMat = () => _cards ||= landMat(true);
function cardDepth() { if (_cardDepth) return _cardDepth; const m = _cardDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: foliage, alphaTest: 0.4, side: THREE.DoubleSide }); return m; }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _fr = new THREE.Frustum(), _sp = new THREE.Sphere();
const WHITE = new THREE.Color(1, 1, 1);
// many copies of one piece of scenery. items: {x,y,z,r,s,[tint],[hide],[rx],[rz],[sy]}
export class Scatter {
  constructor(id, items, { lodAt = [170, 520], shadows = true, cull = Infinity, parent = null, dynamic = false } = {}) {
    const M = land[id]; if (!M) throw new Error('no scenery ' + id);
    this.id = id; this.items = items; this.lodAt = lodAt; this.cull = cull; this.group = new THREE.Group(); this.dirty = true; this.dynamic = dynamic;
    this.cap = Math.max(1, items.length + (dynamic ? 64 : 0)); this.r = M.box.getBoundingSphere(new THREE.Sphere()).radius;
    this.mats = new Float32Array(this.cap * 16); this.meshes = M.lods.map((L, i) => ['solid', 'cards'].filter(k => L[k]).map(k => {
      const g = L[k].clone(), t = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3); g.setAttribute('iTint', t);
      const me = new THREE.InstancedMesh(g, k === 'solid' ? solidMat() : cardMat(), this.cap); me.frustumCulled = false; me.castShadow = shadows && i < 3; me.receiveShadow = true; if (k === 'cards') me.customDepthMaterial = cardDepth(); me.count = 0; me.tint = t; this.group.add(me); return me;
    }));
    this.refresh(); parent?.add(this.group);
  }
  refresh() { this.items.forEach((q, i) => { _e.set(q.rx || 0, q.r || 0, q.rz || 0, 'YXZ'); _m.compose(_p.set(q.x, q.y, q.z), _q.setFromEuler(_e), _s.set(q.s ?? 1, (q.sy ?? 1) * (q.s ?? 1), q.s ?? 1)).toArray(this.mats, i * 16); }); this.dirty = true; }
  update(cam, k = 1) {
    _fr.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const n = this.meshes.map(() => 0), c = cam.position, last = this.meshes.length - 1;
    for (let i = 0; i < this.items.length; i++) {
      const q = this.items[i]; if (q.hide) continue; const s = q.s ?? 1, d = Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z) / k; if (d > this.cull) continue;
      _sp.center.set(q.x, q.y, q.z); _sp.radius = this.r * s * 2.2; if (!_fr.intersectsSphere(_sp)) continue;
      let l = 0; while (l < last && d > this.lodAt[l]) l++;
      for (const me of this.meshes[l]) { me.instanceMatrix.array.set(this.mats.subarray(i * 16, i * 16 + 16), n[l] * 16); const t = q.tint || WHITE; me.tint.array[n[l] * 3] = t.r; me.tint.array[n[l] * 3 + 1] = t.g; me.tint.array[n[l] * 3 + 2] = t.b; }
      n[l]++;
    }
    this.meshes.forEach((ms, l) => ms.forEach(me => { me.count = n[l]; me.visible = n[l] > 0; if (n[l]) { me.instanceMatrix.clearUpdateRanges(); me.instanceMatrix.addUpdateRange(0, n[l] * 16); me.instanceMatrix.needsUpdate = true; me.tint.clearUpdateRanges(); me.tint.addUpdateRange(0, n[l] * 3); me.tint.needsUpdate = true; } }));
    this.dirty = false;
  }
  dispose() { for (const ms of this.meshes) for (const me of ms) { me.geometry.dispose(); me.dispose(); } this.group.removeFromParent(); }
}
// one piece on its own (siege engines, map figures)
export function single(id, tint = WHITE, lod = 0) { const s = new THREE.Group(), L = land[id].lods[lod]; for (const k of ['solid', 'cards']) if (L[k]) { const g = L[k].clone(); g.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array([tint.r, tint.g, tint.b]), 3)); const me = new THREE.InstancedMesh(g, k === 'solid' ? solidMat() : cardMat(), 1); me.setMatrixAt(0, _m.identity()); me.frustumCulled = false; me.castShadow = me.receiveShadow = true; s.add(me); } return s; }

// ------------------------------------------------------------------ soldiers
const SKIN = (w) => /* glsl */`
attribute vec4 aJ, aW, iA, iB; uniform highp sampler2D tBones;
mat4 warBone(float j, int f) { int x = int(j) * 3; vec4 a = texelFetch(tBones, ivec2(x, f), 0), b = texelFetch(tBones, ivec2(x + 1, f), 0), c = texelFetch(tBones, ivec2(x + 2, f), 0); return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.); }
mat4 warPose(int f) { mat4 m = warBone(aJ.x, f) * ${w > 2 ? 'aW.x' : w > 1 ? '(aW.x / (aW.x + aW.y))' : '1.0'}; ${w > 2 ? 'if (aW.y > 0.0) m += warBone(aJ.y, f) * aW.y;' : w > 1 ? 'if (aW.y > 0.0) m += warBone(aJ.y, f) * (aW.y / (aW.x + aW.y));' : ''} ${w > 2 ? 'if (aW.z > 0.0) m += warBone(aJ.z, f) * aW.z; if (aW.w > 0.0) m += warBone(aJ.w, f) * aW.w;' : ''} return m; }
mat4 warSkin() { mat4 a = warPose(int(iB.x)); ${w > 1 ? 'if (iB.z > 0.01) { mat4 b = warPose(int(iB.y)); a = a * (1.0 - iB.z) + b * iB.z; }' : ''} float c = cos(iA.w), s = sin(iA.w), k = 0.94 + 0.12 * fract(iB.w * 7.31); return mat4(c * k, 0., -s * k, 0., 0., k, 0., 0., s * k, 0., c * k, 0., iA.x, iA.y, iA.z, 1.) * a; }`;
function manMat(model, lod, t1, t2) {
  const w = [4, 2, 1][lod], m = new THREE.MeshStandardMaterial({ roughness: 0.8 }), U = { tBones: { value: model.tex }, uT1: { value: t1 }, uT2: { value: t2 }, uTime: TIME, uWind: WIND };
  m.customProgramCacheKey = () => 'war-man' + w; m.userData.U = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + V_HEAD + SKIN(w))
      .replace('#include <beginnormal_vertex>', 'mat4 warM = warSkin(); vec3 objectNormal = normalize(mat3(warM) * normal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = (warM * vec4(position, 1.0)).xyz; vObj = position; vSid = aSrf.x; vCol = warTint(fract(iB.w * 3.17));');
    patchFrag(sh);
  };
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.customProgramCacheKey = () => 'war-man-d' + w;
  d.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN(w)).replace('#include <begin_vertex>', 'vec3 transformed = (warSkin() * vec4(position, 1.0)).xyz;'); };
  return [m, d];
}
// a crowd: every soldier of one model under one banner. Each frame: begin(), put(...) per man, end().
export class Crowd {
  constructor(id, t1, t2, cap, parent, { shadows = true } = {}) {
    const M = this.model = men[id]; if (!M) throw new Error('no man ' + id); this.cap = cap; this.group = new THREE.Group();
    this.n = [0, 0, 0];
    this.L = M.lods.map((g0, l) => {
      const g = new THREE.InstancedBufferGeometry(); g.index = g0.index; for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]);
      const A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', A); g.setAttribute('iB', B); g.instanceCount = 0;
      const [m, d] = manMat(M, l, t1, t2), me = new THREE.Mesh(g, m); me.customDepthMaterial = d; me.frustumCulled = false; me.castShadow = shadows; me.receiveShadow = true; this.group.add(me); return { g, A, B, me };
    });
    parent?.add(this.group);
  }
  begin() { this.n[0] = this.n[1] = this.n[2] = 0; }
  // clip time t in seconds
  put(l, x, y, z, heading, clip, t, seed) {
    const n = this.n[l]; if (n >= this.cap) return; this.n[l] = n + 1;
    const c = this.model.clips[clip], L = this.L[l], a = L.A.array, b = L.B.array, i = n * 4; let u = t / c.dur;
    let f, g; if (c.loop) { u -= Math.floor(u); f = u * c.n; g = (Math.floor(f) + 1) % c.n; } else { f = Math.min(1, Math.max(0, u)) * (c.n - 1); g = Math.min(c.n - 1, Math.floor(f) + 1); } const f0 = Math.floor(f);
    a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = heading; b[i] = c.f + f0; b[i + 1] = c.f + g; b[i + 2] = f - f0; b[i + 3] = seed;
  }
  end() { this.L.forEach((L, l) => { const n = this.n[l]; L.g.instanceCount = n; L.me.visible = n > 0; if (n) for (const q of [L.A, L.B]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; } }); }
  dispose() { for (const L of this.L) { L.g.dispose(); L.me.material.dispose(); L.me.customDepthMaterial.dispose(); } this.group.removeFromParent(); }
}
