// The material library: a model names its materials (docs/SPEC.md, Look) and dress() makes them show it.
//
//   dress(object3D, { team } = {}) -> object3D     swaps every named material under it for a dressed one. Call it again with
//                                                another team to change sides: same shaders, other colour
//   surfacesReady() -> Promise                   the tiles are painted (about half a second, in workers, from the first
//                                                dress on); until then models show their plain colours
//   setSurfaceQuality('low'|'medium'|'high'|'ultra')      best before the first dress; later it repaints and swaps
//   setFrost(0..1)                               frost on upward faces of props (default 0.7)
//   applySurface(shader, 'srf_ice', { projected, pos })    the same thing inside another onBeforeCompile; pair with surfaceKey(name)
//   snowShade: see surface-snow.js
//
// Names: srf_<surface> by UVs in metres, srfw_<surface> projected from the model's own axes, team / team2 (cloth; also
// team_knit, team2_puffer ...: any surface), glow_<rrggbb>, glass. A Blender ".001" at the end is ignored; an unknown
// name is left alone. The final colour is material colour x vertex colour x tile, and a tile averages 1, so a model keeps the colour it was
// given. Which way things run: bark, fur, hair have their length along V; a wood or plank part always runs along its own longest side.
// Shaders: four (projected, by UV, snow, icy) times what three adds for instancing and skinning; all surfaces share them through uniforms.
// Everything is read from the raw attributes (the rest pose), so nothing swims on a moving body.
import * as THREE from 'three';
import { TEAMS } from '../shared/tune.js';
import { SURFACES, layerOf } from './surface-list.js';
import { GAIN, tilesGLSL, tileUniforms, surfacesReady, setStoreQuality, storeInfo } from './surface-store.js';
import { snowShade, snowKey, SNOW_ALBEDO, setSnowSparkle } from './surface-snow.js';
export { surfacesReady, snowShade, snowKey, SNOW_ALBEDO, setSnowSparkle, SURFACES };

const uFrost = { value: 0.7 };
export const setFrost = v => { uFrost.value = v; };
export const setSurfaceQuality = setStoreQuality;
export const surfaceInfo = () => ({ ...storeInfo(), materials: made });
let made = 0;

const NAME = /^(srfw?|team2?)(?:_([a-z_]+?))?(?:[._-]?\d+)?$/, GLOW = /^glow_([0-9a-f]{6})/i;
// what a material name means: { surface, projected, team: 0 none, 1 main colour, 2 accent }
export function surfaceOf(name) {
  const m = NAME.exec(name || ''); if (!m) return null;
  if (m[1][0] === 't') return { surface: SURFACES[m[2]] ? m[2] : 'cloth', projected: true, team: m[1] === 'team' ? 1 : 2 };
  return SURFACES[m[2]] ? { surface: m[2], projected: m[1] === 'srfw' || m[2] === 'snow' || SURFACES[m[2]].box === 2, team: 0 } : null;   // snow has no seams to show, wood is measured
}
const kindOf = s => s === 'snow' ? 'snow' : s === 'ice' || s === 'glass_frost' ? 'icy' : 'solid';

// ---------------------------------------------------------------- the shader
// uSrfA (layer, tiles a metre along u and v, bump)  uSrfB (drift, metal, under roughness, under metal)  uSrfU under-colour, frost
// uSrfG (sleeve, frost sits on high (+) or low (-) parts, sheen, micro)  uSrfT team colour, how much  uSrfL light leaking round the edge
const VERT_PARS = p => `varying vec4 vSrfW; ${p ? 'varying vec3 vSrfP, vSrfO;' : 'varying vec2 vSrfUv;'}`;
const VERT = (p, pos) => /* glsl */`
  { vec3 sp = ${pos || 'position'}, so = vec3(0.0), sn = normal; float ss = 1.0, sk = 0.0;
    #ifdef USE_SKINNING
      sk = 1.0;
    #else
      #ifdef USE_INSTANCING
        ss = length(instanceMatrix[0].xyz); so = instanceMatrix[3].xyz; sn = mat3(instanceMatrix) * sn;
      #endif
      ss *= length(modelMatrix[0].xyz); sn = mat3(modelMatrix) * sn;
    #endif
    ${p ? 'vSrfP = sp * ss; vSrfO = normal;' : 'vSrfUv = vec2(uv.x, 1.0 - uv.y);'}
    vSrfW = vec4(sp * ss + so, sk > 0.5 ? -4.0 : sn.y / max(length(sn), 1e-5)); }`;       // never the model's place: a walker would change tone at every step
const PARS = (p, kind) => tilesGLSL + VERT_PARS(p) + /* glsl */`
  uniform vec4 uSrfA, uSrfB, uSrfU, uSrfG, uSrfT; uniform vec3 uSrfL, uSrfK; uniform float uSrfFrost;
  vec4 srfCol = vec4(1.0, 1.0, 1.0, 0.0), srfNrm = vec4(0.0, 0.0, 0.8, 1.0); vec2 srfUv1 = vec2(0.0), srfUv2 = vec2(0.0), srfN1 = vec2(0.0), srfN2 = vec2(0.0); float srfDust = 0.0;
  vec4 srfTex(sampler2DArray t, vec2 uv, vec2 dx, vec2 dy, float layer) { return textureGrad(t, vec3(uv, layer), dx, dy); }
  vec3 srfBump(vec3 n, vec2 uv, vec2 bump) {                          // lean n by the tile's slope, along the surface's own u and v
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
    vec3 a = cross(q1, n), b = cross(n, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
    float d = max(dot(T, T), dot(B, B)); return d == 0.0 ? vec3(0.0) : (T * bump.x + B * bump.y) * (inversesqrt(d) * (dot(q0, a) < 0.0 ? -1.0 : 1.0));
  }
  ${p ? /* glsl */`
  float srfPick(vec3 v, float i) { return i < 0.5 ? v.x : i < 1.5 ? v.y : v.z; }
  vec2 srfAxes(float a) {                                             // which axes u and v follow on a face looking along a
    return a < 0.5 ? vec2(2.0, 1.0) : a < 1.5 ? vec2(0.0, 2.0) : vec2(0.0, 1.0); }` : ''}
  ${kind === 'icy' ? /* glsl */`
  vec2 srfDeep(vec3 n, vec3 v, vec2 uv, float depth) {                // how far the picture slides for something this deep under the surface
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
    vec3 a = cross(q1, n), b = cross(n, q0); float det = dot(q0, a); if (abs(det) < 1e-12) return vec2(0.0);
    vec3 t = (v - n * dot(v, n)) / 1.31; t *= -depth / sqrt(max(1.0 - dot(t, t), 0.2));
    return vec2(dot(t, a * s0.x + b * s1.x), dot(t, a * s0.y + b * s1.y)) / det;
  }` : ''}`;
const SAMPLE = p => /* glsl */`
  { float layer = uSrfA.x;
    vec4 dr = texture(uSrfC, vec3(vec2(vSrfW.x + vSrfW.y * 0.31, vSrfW.z - vSrfW.y * 0.83) / 7.0, ${layerOf('_drift')}.0)); dr.rgb = (dr.rgb * ${GAIN}.0 - 1.0);
    dr.rgb += (texture(uSrfC, vec3(vec2(vSrfW.x - vSrfW.y * 0.77, vSrfW.z + vSrfW.y * 0.59) / 1.3 + 0.4, ${layerOf('_drift')}.0)).rgb * ${GAIN}.0 - 1.0) * 0.5;
    ${p ? /* glsl */`
    vec3 pw = abs(vSrfO) + vec3(0.0, 0.004, 0.002), dx = dFdx(vSrfP), dy = dFdy(vSrfP);
    float a1 = pw.x > pw.y && pw.x > pw.z ? 0.0 : pw.y > pw.z ? 1.0 : 2.0, lo = pw.x < pw.y && pw.x < pw.z ? 0.0 : pw.y < pw.z ? 1.0 : 2.0, a2 = 3.0 - a1 - lo;       // the two sides it faces most
    float g = uSrfG.x > 0.5 && vSrfW.w < -2.0 && abs(vSrfP.x) > 0.2 && abs(vSrfP.y - 1.33) < 0.2 ? 1.0 : -1.0; vec2 k1 = uSrfA.yz;      // a sleeve in the rest pose: arms along x
    vec2 x1 = srfAxes(a1), x2 = srfAxes(a2);
    if (g > 0.0) { x1 = a1 < 0.5 ? x1 : vec2(3.0 - a1, 0.0); x2 = a2 < 0.5 ? x2 : vec2(3.0 - a2, 0.0); }
    srfUv1 = vec2(srfPick(vSrfP, x1.x), srfPick(vSrfP, x1.y)) * k1; srfUv2 = vec2(srfPick(vSrfP, x2.x), srfPick(vSrfP, x2.y)) * k1 + vec2(0.37, 0.0);
    vec2 dx1 = vec2(srfPick(dx, x1.x), srfPick(dx, x1.y)) * k1, dy1 = vec2(srfPick(dy, x1.x), srfPick(dy, x1.y)) * k1, dx2 = vec2(srfPick(dx, x2.x), srfPick(dx, x2.y)) * k1, dy2 = vec2(srfPick(dy, x2.x), srfPick(dy, x2.y)) * k1;
    vec2 w = clamp((vec2(srfPick(pw, a1), srfPick(pw, a2)) - 0.5773) / 0.4227, 0.0, 1.0); w = w * w * w + vec2(1e-4, 0.0); w /= w.x + w.y;
    srfCol = srfTex(uSrfC, srfUv1, dx1, dy1, layer); if (w.y > 0.01) srfCol = mix(srfCol, srfTex(uSrfC, srfUv2, dx2, dy2, layer), w.y);
    if (uSrfQ > 1.5) { vec4 n1 = srfTex(uSrfN, srfUv1, dx1, dy1, layer), n2 = w.y > 0.01 ? srfTex(uSrfN, srfUv2, dx2, dy2, layer) : n1;
      srfN1 = (n1.xy * 2.0 - 1.004) * w.x; srfN2 = (n2.xy * 2.0 - 1.004) * w.y; srfNrm.zw = mix(n1.zw, n2.zw, w.y); }`
  : /* glsl */`
    vec2 suv = vSrfUv; if (suv.x > 500.0) { suv.x -= 1000.0; layer = ${layerOf('wood')}.0; }                        // a single board of a plank model
    srfUv1 = suv * uSrfA.yz; vec2 k1 = uSrfA.yz, dx1 = dFdx(srfUv1), dy1 = dFdy(srfUv1);
    srfCol = srfTex(uSrfC, srfUv1, dx1, dy1, layer);
    if (uSrfQ > 1.5) { srfNrm = srfTex(uSrfN, srfUv1, dx1, dy1, layer); srfN1 = srfNrm.xy * 2.0 - 1.004; }`}
    srfCol.rgb *= ${GAIN}.0;
    if (uSrfQ > 1.5 && uSrfG.w > 0.0) {                                // fine grain, for the last two metres
      vec2 mk = 1.0 / (k1 * 0.23), dxm = dx1 * mk, dym = dy1 * mk; float far = max(dot(dxm, dxm), dot(dym, dym));
      if (far < 0.0006) { vec4 mn = srfTex(uSrfN, srfUv1 * mk, dxm, dym, ${layerOf('_micro')}.0); float ms = uSrfG.w * (1.0 - far / 0.0006); srfN1 += (mn.xy * 2.0 - 1.004) * ms; srfCol.rgb *= 1.0 + (srfTex(uSrfC, srfUv1 * mk, dxm, dym, ${layerOf('_micro')}.0).g * ${GAIN}.0 - 1.0) * ms; } }
    float fine = srfCol.g; srfCol.rgb *= (1.0 + dr.rgb * uSrfB.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, uSrfT.rgb * max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), uSrfT.a);
    #ifndef SRF_ICY
      diffuseColor.rgb = mix(diffuseColor.rgb * srfCol.rgb, uSrfU.rgb * (0.55 + 0.45 * srfCol.rgb), srfCol.a);
    #endif
    srfDust = uSrfU.a * uSrfFrost * smoothstep(0.35, 0.9, vSrfW.w) * smoothstep(0.1, 0.75, 0.46 + dr.g * 1.6 + (fine - 1.0) * uSrfG.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.84, 0.91), srfDust);
  }`;
const ICY = /* glsl */`
  { vec3 vv = normalize(vViewPosition); vec2 dx = dFdx(srfUv1), dy = dFdy(srfUv1);          // two sheets of cracks below the surface, bluer and dimmer
    float m1 = srfTex(uSrfC, srfUv1 + srfDeep(normalize(vNormal), vv, srfUv1, uSrfK.x), dx, dy, uSrfA.x).a, m2 = srfTex(uSrfC, srfUv1 + srfDeep(normalize(vNormal), vv, srfUv1, uSrfK.y) + 0.17, dx * 1.5, dy * 1.5, uSrfA.x).a;
    vec3 body = diffuseColor.rgb * srfCol.rgb, deep = body * mix(vec3(0.3, 0.5, 0.62), vec3(1.0), uSrfK.z);
    vec3 c = mix(deep, body * 0.6 + vec3(0.10, 0.22, 0.28), m2 * 0.55); c = mix(c, body * 0.45 + vec3(0.28, 0.42, 0.48), m1 * 0.6);
    diffuseColor.rgb = mix(mix(c, uSrfU.rgb, srfCol.a * 0.8), vec3(0.78, 0.84, 0.91), srfDust); }`;
const DIRECT = /* glsl */`
  void srfDirect(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 Nc, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
    RE_Direct_Physical(L, P, N, V, Nc, material, reflectedLight);
    float nl = dot(N, L.direction), w = clamp((nl + 0.5) / 1.5, 0.0, 1.0);
    reflectedLight.directDiffuse += L.color * material.diffuseContribution * uSrfL * (RECIPROCAL_PI * max(w * w - max(nl, 0.0) * 0.6, 0.0));
  }
  #undef RE_Direct
  #define RE_Direct srfDirect`;
// Without an environment map there is nothing for metal to mirror: give it the sky and ground light, with a horizon.
const MIRROR = /* glsl */`
  #if !defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    { vec3 r = reflect(-geometryViewDir, geometryNormal); radiance += ambientLightColor * RECIPROCAL_PI;
    #if NUM_HEMI_LIGHTS > 0
      float up = dot(r, hemisphereLights[0].direction), so = material.roughness * 0.7 + 0.06;
      radiance += mix(hemisphereLights[0].groundColor * 0.7, hemisphereLights[0].skyColor * (1.0 + 0.8 * exp(-abs(up) * 5.0)), smoothstep(-so, so, up)) * RECIPROCAL_PI;
    #endif
    }
  #endif`;
const FINISH = kind => /* glsl */`
  { float rim = 1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0); rim = rim * rim * rim * uSrfG.z;           // fibres catch light at the edge
    reflectedLight.directDiffuse *= 1.0 + rim; reflectedLight.indirectDiffuse += diffuseColor.rgb * (irradiance + iblIrradiance) * (RECIPROCAL_PI * rim * 1.3);
    float o = ${kind === 'snow' ? '1.0' : 'mix(srfNrm.w, 1.0, srfDust)'}; reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o; reflectedLight.directSpecular *= o; }`;
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
const white = new THREE.Color(1, 1, 1);
function uniformsOf(surface, tint) {
  const d = SURFACES[surface], u = d.under || ['#808080', 0.8, 0], c = new THREE.Color(u[0]), g = d.soft || [0, 0, 0], t = tint || white;
  return { ...tileUniforms, uSrfFrost: uFrost,
    uSrfA: { value: new THREE.Vector4(layerOf(surface), 1 / d.size[0], 1 / d.size[1], d.nrm ?? 1) }, uSrfB: { value: new THREE.Vector4(d.drift ?? 0.4, d.metal || 0, u[1], u[2]) },
    uSrfU: { value: new THREE.Vector4(c.r, c.g, c.b, d.dust || 0) }, uSrfG: { value: new THREE.Vector4(d.sleeve || 0, /^(leaf|needle)$/.test(surface) ? 0.9 : -0.5, d.sheen || 0, d.micro || 0) },
    uSrfT: { value: new THREE.Vector4(t.r, t.g, t.b, tint ? 1 : 0) }, uSrfL: { value: new THREE.Vector3(...g) },
    uSrfK: { value: surface === 'ice' ? new THREE.Vector3(0.035, 0.11, 0.25) : new THREE.Vector3(0.006, 0.018, 0.75) } };
}
// Add a surface to a three.js standard shader being compiled. projected: overrides the name. pos: a GLSL vec3 for the vertex
// shader to lay the tile by, in place of `position` (a displaced ground plane passes its own metres).
export function applySurface(shader, name, { projected, pos, uniforms } = {}) {
  const s = surfaceOf(name); if (!s) return false;
  const p = projected ?? s.projected, kind = kindOf(s.surface); surfacesReady(); Object.assign(shader.uniforms, uniforms || uniformsOf(s.surface));
  shader.vertexShader = after(after(shader.vertexShader, 'common', VERT_PARS(p)), 'begin_vertex', VERT(p, pos));
  let f = after(shader.fragmentShader, 'common', (kind === 'icy' ? '#define SRF_ICY\n' : '') + PARS(p, kind));
  f = after(f, 'color_fragment', SAMPLE(p));
  f = after(f, 'roughnessmap_fragment', 'roughnessFactor = clamp(mix(mix(srfNrm.z, uSrfB.z, srfCol.a), 0.9, srfDust), 0.05, 1.0);');
  f = after(f, 'metalnessmap_fragment', 'metalnessFactor = mix(uSrfB.y, uSrfB.w, srfCol.a) * (1.0 - srfDust);');
  f = after(f, 'normal_fragment_maps', `if (uSrfQ > 1.5) normal = normalize(normal + (srfBump(normal, srfUv1, srfN1)${p ? ' + srfBump(normal, srfUv2, srfN2)' : ''}) * uSrfA.w * (1.0 - srfDust * 0.6));` + (kind === 'icy' ? ICY : ''));
  f = after(f, 'lights_fragment_maps', MIRROR); f = after(f, 'aomap_fragment', FINISH(kind));
  if (kind !== 'snow') f = after(f, 'lights_physical_pars_fragment', DIRECT);
  shader.fragmentShader = f; if (kind === 'snow') snowShade(shader, { pos: 'vSrfW.xyz', hollow: 'mix(1.0, srfNrm.w, 0.5)', grain: false });
  return true;
}
export function surfaceKey(name, projected) { const s = surfaceOf(name); return s ? `|srf ${(projected ?? s.projected) ? 'p' : 'u'} ${kindOf(s.surface)}` : ''; }

// ---------------------------------------------------------------- unwrapping a model
// Box unwrap, in metres, by loose part: every triangle goes on the plane it faces most, corners on two planes are doubled.
// With `run` the pattern follows the part's longest side, each part starts somewhere else in the tile and has a tone of its own.
const boxed = new WeakMap();
function unwrap(mesh, surface) {
  const src = mesh.geometry; let out = boxed.get(src); if (out) return out;
  const d = SURFACES[surface], p = src.attributes.position, no = src.attributes.normal, ix = src.index, n = p.count, m = ix ? ix.count : n, s = mesh.getWorldScale(new THREE.Vector3()), P = new Float32Array(n * 3), up = new Int32Array(n), v3 = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v3.fromBufferAttribute(p, i).multiply(s); P[i * 3] = v3.x; P[i * 3 + 1] = v3.y; P[i * 3 + 2] = v3.z; up[i] = i; }
  const id = ix ? ix.array : null, at = i => id ? id[i] : i, box = new Map();
  const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, join = (a, b) => { a = top(a); b = top(b); if (a !== b) up[b] = a; };
  if (d.run) {
    let big = 1e-6; for (const x of P) big = Math.max(big, Math.abs(x)); const seen = new Map(), k = 20000 / big;
    for (let i = 0; i < n; i++) { const key = ((Math.round(P[i * 3] * k) + 20001) * 40003 + Math.round(P[i * 3 + 1] * k) + 20001) * 40003 + Math.round(P[i * 3 + 2] * k) + 20001, j = seen.get(key); if (j === undefined) seen.set(key, i); else join(j, i); }
    for (let i = 0; i + 2 < m; i += 3) { join(at(i), at(i + 1)); join(at(i), at(i + 2)); }
    for (let i = 0; i < n; i++) { const t = top(i); let b = box.get(t); if (!b) box.set(t, b = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); for (let e = 0; e < 3; e++) { const v = P[i * 3 + e]; if (v < b.lo[e]) b.lo[e] = v; if (v > b.hi[e]) b.hi[e] = v; } }
    for (const b of box.values()) { const l = [0, 1, 2].map(e => b.hi[e] - b.lo[e]), mid = [...l].sort((x, y) => x - y)[1], r = Math.sin(b.lo[0] * 127.1 + b.lo[1] * 311.7 + b.lo[2] * 74.7 + b.hi[0] * 19.3) * 43758.5;
      b.g = l[0] >= l[1] * 0.98 && l[0] >= l[2] ? 0 : l[2] > l[1] * 1.02 ? 2 : 1; b.one = surface === 'planks' && mid < 0.3; b.r = r - Math.floor(r); b.tone = 0.88 + 0.24 * (b.r * 57.3 % 1); }
  }
  const uvs = [], from = [], idx = new Uint32Array(m), made = new Map(), W = SURFACES.wood.size, fu = W ? d.size[0] / W[0] : 1, fv = W ? d.size[1] / W[1] : 1;
  for (let i = 0; i + 2 < m; i += 3) {
    let nx = 0, ny = 0, nz = 0; for (let e = 0; e < 3; e++) { const a = at(i + e); nx += no.getX(a); ny += no.getY(a); nz += no.getZ(a); } nx = Math.abs(nx); ny = Math.abs(ny); nz = Math.abs(nz);
    const a = nx > ny && nx > nz ? 0 : ny > nz ? 1 : 2, b = d.run ? box.get(top(at(i))) : null;
    let U = a === 0 ? 2 : 0, V = a === 1 ? 2 : 1, su = 1; if (b) { if (a !== b.g) { U = b.g; V = 3 - a - b.g; } else su = 0.2; if (d.run === 'v') [U, V] = [V, U]; }
    for (let e = 0; e < 3; e++) { const c = at(i + e), key = c * 3 + a; let j = made.get(key);
      if (j === undefined) { made.set(key, j = from.length); from.push(c); let u = P[c * 3 + U], v = P[c * 3 + V];
        if (b) { if (d.run === 'v') { v *= su; } else u *= su; u += b.r * 7.31 % 1 * d.size[0]; v += b.one ? b.r * 3.77 % 1 * d.size[1] : surface === 'planks' ? Math.floor(b.r * 8) * d.size[1] / 8 - (su === 1 ? b.lo[V] : 0) : b.r * 5.13 % 1 * d.size[1]; if (b.one) { u = u * fu + 1000; v *= fv; } }
        uvs.push(u, 1 - v); }
      idx[i + e] = j; }
  }
  out = new THREE.BufferGeometry(); const N = from.length;
  for (const k in src.attributes) { if (k === 'uv' || (k === 'color' && d.run)) continue; const a = src.attributes[k], z = a.itemSize, arr = new Float32Array(N * z); for (let i = 0; i < N; i++) for (let e = 0; e < z; e++) arr[i * z + e] = a.getComponent(from[i], e); out.setAttribute(k, new THREE.BufferAttribute(arr, z)); }
  if (d.run) { const c = src.attributes.color, z = c ? c.itemSize : 3, arr = new Float32Array(N * z); for (let i = 0; i < N; i++) { const t = box.get(top(from[i])).tone; for (let e = 0; e < z; e++) arr[i * z + e] = (c ? c.getComponent(from[i], e) : 1) * (e < 3 ? t : 1); } out.setAttribute('color', new THREE.BufferAttribute(arr, z)); }
  out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2)); out.setIndex(new THREE.BufferAttribute(N > 65535 ? idx : new Uint16Array(idx), 1));
  for (const g of src.groups) out.addGroup(g.start, g.count, g.materialIndex);
  out.name = src.name; out.userData = { ...src.userData }; if (src.boundingSphere) out.boundingSphere = src.boundingSphere.clone(); else out.computeBoundingSphere();
  src.addEventListener('dispose', () => out.dispose()); boxed.set(src, out); boxed.set(out, out); greys.set(out, onlyShading(src)); return out;
}
const greys = new WeakMap();                              // are the vertex colours only light grey shading?
function onlyShading(g) {
  const c = g.attributes.color; if (!c) return true; let r = greys.get(g); if (r !== undefined) return r;
  let sat = 0, top = 0, k = 0; for (let i = 0, st = Math.max(1, Math.floor(c.count / 400)); i < c.count; i += st) { const x = c.getX(i), y = c.getY(i), z = c.getZ(i), hi = Math.max(x, y, z); if (hi > 0.02) sat += (hi - Math.min(x, y, z)) / hi; top = Math.max(top, hi); k++; }
  greys.set(g, r = sat / k < 0.04 && top > 0.8); return r;
}

// ---------------------------------------------------------------- dressing
const origin = new WeakMap(), variants = new WeakMap();   // dressed -> the model's own material; own material -> dressed ones, by need
const teamColour = (team, which) => new THREE.Color(which === 2 ? TEAMS[team].accent : TEAMS[team].color);
function hook(mat, name, surface, projected, uniforms) {
  mat.onBeforeCompile = sh => applySurface(sh, name, { projected, uniforms });
  mat.customProgramCacheKey = () => surfaceKey(name, projected);
  const clone = mat.clone; mat.clone = function () {       // three's clone drops hooks: a copy is dressed too, with a tint of its own
    const c = clone.call(this), u = { ...uniforms, uSrfT: { value: uniforms.uSrfT.value.clone() } }; origin.set(c, origin.get(this)); c.userData.surface = surface; return hook(c, name, surface, projected, u); };
  return mat;
}
function glassHook(m) {
  m.onBeforeCompile = sh => { sh.fragmentShader = after(sh.fragmentShader, 'lights_fragment_maps', MIRROR).replace('#include <opaque_fragment>', /* glsl */`
    { float e = 1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0); diffuseColor.a = clamp(mix(diffuseColor.a, 0.9, e * e * e) + max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)) * 0.7, 0.0, 1.0); }
    #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => '|srf glass'; const clone = m.clone; m.clone = function () { return glassHook(clone.call(this)); }; return m;
}
function make(src, mesh, team) {
  const name = src.name || '', s = surfaceOf(name), glow = GLOW.exec(name), glass = /^glass(?:[._-]?\d+)?$/.test(name); if (!s && !glow && !glass) return src;
  const g = mesh.geometry, tinted = !!g.attributes.color, bare = s && !s.team && onlyShading(g) && isWhite(src.color) && !src.map && (SURFACES[s.surface].own || !tinted);
  const side = s && s.team ? team : 0, projected = s && !(SURFACES[s.surface].box && boxed.has(g)) && (s.projected || !g.attributes.uv), key = `${side}${+tinted}${+!!bare}${+!!projected}`;
  let by = variants.get(src); if (!by) variants.set(src, by = new Map()); let m = by.get(key); if (m) return m;
  const base = { name, vertexColors: tinted, side: src.side ?? THREE.FrontSide };
  if (glow) { m = new THREE.MeshBasicMaterial(base); m.color.set('#' + glow[1]).multiplyScalar(2.4); m.userData.glow = 2.4; }     // above 1 on purpose: the bloom picks it up
  else if (glass) m = glassHook(new THREE.MeshStandardMaterial({ ...base, color: src.color || 0xffffff, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false }));
  else {
    m = new THREE.MeshStandardMaterial({ ...base, color: s.team ? 0xffffff : bare ? SURFACES[s.surface].tone : src.color || 0xffffff, map: s.team ? null : src.map || null });
    m.userData.surface = s.surface; hook(m, name, s.surface, projected, uniformsOf(s.surface, s.team ? teamColour(side, s.team) : null));
    if (s.surface === 'snow') m.color.multiply(SNOW_ALBEDO);
  }
  made++; origin.set(m, src); by.set(key, m); return m;
}
const isWhite = c => !c || Math.min(c.r, c.g, c.b) > 0.75 && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 0.06;
export function dress(object, { team = 0 } = {}) {
  object?.updateWorldMatrix?.(true, true);
  object?.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material) return;
    const one = mat => make(origin.get(mat) || mat, mesh, team ? 1 : 0), first = [].concat(mesh.material).map(m => surfaceOf((origin.get(m) || m).name)).find(s => s && SURFACES[s.surface].box);
    const g = mesh.geometry; if (first && !mesh.isSkinnedMesh && !g.morphAttributes.position && g.attributes.normal && (SURFACES[first.surface].box > 1 || first.projected || !g.attributes.uv)) mesh.geometry = unwrap(mesh, first.surface);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material);
  });
  return object;
}
