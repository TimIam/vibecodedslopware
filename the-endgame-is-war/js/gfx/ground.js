// The ground's picture, for the map and for the battlefields: the same land functions as js/world.js written for the graphics
// card (same hashes, so a wheat strip on the map is that wheat strip in the battle), baked to a texture and lit with fine detail.
import * as THREE from 'three';
import { world, W, H, RES, MU } from '../world.js';
import { TIME, SNOW } from './pack.js';
const RW = W * RES + 1, RH = H * RES + 1;
let TA = null, TB = null;
const half = THREE.DataUtils.toHalfFloat;
export function worldTex() {
  if (TA) return [TA, TB]; const a = new Uint16Array(RW * RH * 4), b = new Uint16Array(RW * RH * 4), bio = world.biomeR;
  for (let k = 0; k < RW * RH; k++) { a[k * 4] = half(world.height[k]); a[k * 4 + 1] = half(world.forest[k]); a[k * 4 + 2] = half(world.farm[k]); a[k * 4 + 3] = half(world.wet[k]); b[k * 4] = half(world.road[k]); b[k * 4 + 1] = half(world.water[k]); }
  const mk = d => { const t = new THREE.DataTexture(d, RW, RH, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }; return [TA = mk(a), TB = mk(b)];
}
export const GLSL_WORLD = /* glsl */`
float wHash(ivec2 p, int s) { uint h = uint(p.x) * 374761393u ^ uint(p.y) * 668265263u ^ uint(s) * 506952120u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; return float(h >> 8) / 16777216.0; }
float wNoise(vec2 p, int s) { ivec2 i = ivec2(floor(p)); vec2 f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(wHash(i, s), wHash(i + ivec2(1, 0), s), u.x), mix(wHash(i + ivec2(0, 1), s), wHash(i + ivec2(1, 1), s), u.x), u.y); }
float wFbm(vec2 p, int o, int s) { float a = 0.5, r = 0.0, t = 0.0; for (int i = 0; i < o; i++) { r += a * wNoise(p, s + i * 17); t += a; p = p * 2.03 + vec2(5.1, 1.7); a *= 0.5; } return r / t; }
// as parcel() in world.js: kind (0 wheat 1 cabbage 2 plough 3 pasture 4 fallow), a seed, distance to the edge, across the rows
vec4 wParcel(vec2 m) { ivec2 g = ivec2(floor(m / 7.0)); float a = wHash(g, 5) * 1.2 - 0.6, c = cos(a), s = sin(a); vec2 o = m - (vec2(g) + 0.5) * 7.0; vec2 q = vec2(o.x * c + o.y * s, -o.x * s + o.y * c), S = vec2(1.25, 0.72); ivec2 i = ivec2(floor(q / S)); vec2 f = q / S - vec2(i); float r = wHash(i + g * ivec2(31, 57), 9); float k = r < 0.36 ? 0.0 : r < 0.5 ? 1.0 : r < 0.68 ? 2.0 : r < 0.84 ? 3.0 : 4.0; return vec4(k, r, min(min(f.x, 1.0 - f.x) * S.x, min(f.y, 1.0 - f.y) * S.y), f.y * S.y); }
vec3 wBiome(vec2 m) { float n = (wFbm(m / 22.0, 3, 91) - 0.5) * 26.0; return vec3(smoothstep(34.0, 14.0, length((m - vec2(40.0, 122.0)) * vec2(0.8, 1.15)) + n), smoothstep(38.0, 16.0, length((m - vec2(204.0, 126.0)) * vec2(0.8, 1.1)) + n), smoothstep(46.0, 20.0, length((m - vec2(204.0, 44.0)) * vec2(0.85, 1.0)) + n)); }
`;
const BAKE = /* glsl */`
precision highp float; precision highp int; varying vec2 vUv; uniform vec4 uRect; uniform sampler2D tA, tB, tRoad, tF; uniform float uBattle, uSeason; uniform vec2 uWorld;
${GLSL_WORLD}
void main() {
  vec2 m = mix(uRect.xy, uRect.zw, vUv), wu = (m * ${RES}.0 + 0.5) / vec2(${RW}.0, ${RH}.0); vec4 A = texture2D(tA, wu); vec3 bio = wBiome(m); vec2 e = vec2(1.0 / ${RW}.0, 0.0), f = vec2(0.0, 1.0 / ${RH}.0);
  float slope = length(vec2(texture2D(tA, wu + e).r - texture2D(tA, wu - e).r, texture2D(tA, wu + f).r - texture2D(tA, wu - f).r)) * 2.0, h = A.r, wood = uBattle > 0.5 ? texture2D(tF, vUv).r : smoothstep(0.3, 0.6, A.g + (wNoise(m * 3.0, 77) - 0.5) * 0.3);
  vec4 R = texture2D(tRoad, vUv); float big = wFbm(m / 5.0, 3, 300), mid = wFbm(m * 2.3, 3, 310), fine = wFbm(m * 19.0, 3, 320); float winter = step(2.5, uSeason), autumn = step(1.5, uSeason) * (1.0 - winter), spring = 1.0 - step(0.5, uSeason);
  // grass, by country
  vec3 c = mix(vec3(0.088, 0.122, 0.038), vec3(0.185, 0.20, 0.072), big); c = mix(c, vec3(0.235, 0.205, 0.105), bio.z * (0.62 + big * 0.35)); c = mix(c, mix(vec3(0.085, 0.10, 0.045), vec3(0.16, 0.155, 0.06), mid), bio.x * 0.85); c = mix(c, mix(vec3(0.155, 0.14, 0.115), vec3(0.20, 0.19, 0.12), big), bio.y * 0.82);
  c = mix(c, c * vec3(1.22, 1.03, 0.78), autumn * 0.6); c = mix(c, c * vec3(0.85, 1.14, 0.9), spring * 0.6); c *= 0.82 + 0.36 * mid;
  float rough = 0.95;
  // worn earth showing through
  c = mix(c, vec3(0.17, 0.125, 0.075), smoothstep(0.62, 0.8, mid * 0.6 + fine * 0.4) * 0.55);
  // the farm strips
  float fk = smoothstep(0.40, 0.5, A.b); if (fk > 0.0) { vec4 p = wParcel(m); float row = uBattle > 0.5 ? sin(p.w * ${MU}.0 * 1.15 + wNoise(m * 30.0, 4) * 1.2) * 0.5 + 0.5 : sin(p.w * 60.0) * 0.5 + 0.5; vec3 q;
    if (p.x < 0.5) q = mix(mix(vec3(0.40, 0.285, 0.085), vec3(0.53, 0.40, 0.14), row), mix(vec3(0.15, 0.20, 0.05), vec3(0.24, 0.29, 0.08), row), spring); else if (p.x < 1.5) q = mix(vec3(0.13, 0.085, 0.045), vec3(0.10, 0.20, 0.06), row); else if (p.x < 2.5) q = mix(vec3(0.095, 0.06, 0.035), vec3(0.19, 0.125, 0.07), row); else if (p.x < 3.5) q = vec3(0.15, 0.22, 0.055); else q = mix(vec3(0.27, 0.235, 0.09), vec3(0.19, 0.2, 0.075), mid);
    if (p.x < 0.5 && autumn + winter > 0.5) q = mix(vec3(0.30, 0.235, 0.11), vec3(0.20, 0.14, 0.075), row); q *= 0.84 + 0.3 * mid + 0.16 * (p.y * 7.0 - floor(p.y * 7.0)); float w = uBattle > 0.5 ? 0.022 : 0.05; q = mix(vec3(0.075, 0.10, 0.035), q, smoothstep(w * 0.5, w, p.z)); c = mix(c, q, fk * (1.0 - wood)); }
  // under the trees
  c = mix(c, mix(vec3(0.040, 0.052, 0.020), vec3(0.085, 0.075, 0.032), mid), wood * 0.92);
  // rock where it is steep or high, and snow on the tops
  float rk = smoothstep(1.5, 2.7, slope + (mid - 0.5) * 1.3 + smoothstep(5.0, 8.0, h) * 1.1); c = mix(c, mix(vec3(0.15, 0.135, 0.12), vec3(0.34, 0.31, 0.275), fine * 0.6 + mid * 0.5), rk); rough = mix(rough, 0.82, rk);
  float sn = smoothstep(8.2, 9.8, h + (mid - 0.5) * 3.0 - slope * 0.25); c = mix(c, vec3(0.78, 0.82, 0.88), sn);
  // the shore and the river banks
  float sh = smoothstep(0.55, 0.1, h) * (1.0 - bio.x * 0.6); c = mix(c, mix(vec3(0.33, 0.27, 0.165), vec3(0.42, 0.35, 0.22), mid), sh); c = mix(c, mix(vec3(0.17, 0.14, 0.09), vec3(0.27, 0.235, 0.17), fine), R.b * 0.92); if (h < 0.0) c = mix(c, vec3(0.05, 0.09, 0.08), smoothstep(0.0, -0.9, h));
  // yards and roads
  c = mix(c, mix(vec3(0.17, 0.125, 0.078), vec3(0.27, 0.21, 0.14), mid), R.g * (0.82 + 0.18 * fine)); c = mix(c, mix(vec3(0.21, 0.155, 0.098), vec3(0.38, 0.30, 0.20), fine * 0.55 + mid * 0.45), R.r);
  // winter settles on everything but the wet
  float snow = winter * (1.0 - R.r * 0.75) * (1.0 - R.g * 0.5) * (1.0 - R.b * 0.6) * (1.0 - wood * 0.25) * smoothstep(0.2, 0.52, 0.34 + mid * 0.5 + fine * 0.2 - rk * 0.28 - sh * 0.5); snow *= 0.5 + 0.34 * smoothstep(0.4, 0.62, big * 0.5 + mid * 0.5); c = mix(c * 0.75, vec3(0.64, 0.69, 0.77), snow); rough = mix(rough, 0.72, snow);
  gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), rough);
}`;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
let bakeMat = null;
// rect in map units; road: a canvas texture (r road, g yard, b river bank); forest: battle only
export function bake(renderer, { rect, w, h, road, forest = null, season = 1, target = null }) {
  const [a, b] = worldTex(); bakeMat ||= new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: BAKE, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uRect: { value: new THREE.Vector4() }, tA: { value: a }, tB: { value: b }, tRoad: { value: null }, tF: { value: null }, uBattle: { value: 0 }, uSeason: { value: 0 }, uWorld: { value: new THREE.Vector2(W, H) } } });
  const t = target || new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 }); const U = bakeMat.uniforms; U.uRect.value.set(...rect); U.tRoad.value = road; U.tF.value = forest; U.uBattle.value = forest ? 1 : 0; U.uSeason.value = season; quad.material = bakeMat; const old = renderer.getRenderTarget(); renderer.setRenderTarget(t); renderer.render(qs, qc); renderer.setRenderTarget(old); return t;
}
// lights the baked ground, with grain close up. scale: picture units to a battle unit (so the grain is the same size of gravel)
export function groundMat(tex, { scale = 1, extra = '', head = '', uniforms = {}, key = '' } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }); m.customProgramCacheKey = () => 'war-ground' + key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tGround: { value: tex }, uTime: TIME }, uniforms); m.userData.u = s.uniforms; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGuv; varying vec3 vGw;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vGuv = uv; vGw = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vGuv; varying vec3 vGw; uniform sampler2D tGround; uniform float uTime; ${head}
float gH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
float gN(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(gH(i), gH(i + vec2(1, 0)), u.x), mix(gH(i + vec2(0, 1)), gH(i + vec2(1, 1)), u.x), u.y); }
float gF(vec2 p) { return gN(p) * 0.5 + gN(p * 2.3 + 7.0) * 0.3 + gN(p * 5.1 + 3.0) * 0.2; }`).replace('#include <color_fragment>', `vec4 gT = texture2D(tGround, vGuv); vec2 gP = vGw.xz * ${(1 / scale).toFixed(3)}; float gd = length(vViewPosition) * ${(1 / scale).toFixed(3)}, gk1 = 1.0 - smoothstep(120.0, 700.0, gd), gk2 = 1.0 - smoothstep(500.0, 2600.0, gd); float g1 = gF(gP * 0.62), g2 = gF(gP * 0.11 + 40.0); vec3 gc = gT.rgb * gT.rgb; gc *= 1.0 + (g1 - 0.5) * 0.95 * gk1 + (g2 - 0.5) * 0.5 * gk2; ${extra} diffuseColor.rgb = gc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gT.a;').replace('#include <normal_fragment_maps>', `{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hh = (g1 * 0.55 * gk1 + g2 * 1.5 * gk2) * ${scale.toFixed(4)}; vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1); normal = normalize(abs(det) * normal - sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2)); }`);
  }; return m;
}
// rivers and sea. uv.x runs across a river (0..1), for the soft edge; on the sea, depth comes from the map
export function waterMat({ scale = 1, sea = false, dark = '#16302f', lit = '#3d6a63' } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.09, metalness: 0.0, transparent: true, depthWrite: false }); m.customProgramCacheKey = () => 'war-water' + sea;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uTime: TIME, tA: { value: worldTex()[0] }, uDark: { value: new THREE.Color(dark) }, uLit: { value: new THREE.Color(lit) }, uMS: { value: scale } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGuv; varying vec3 vGw;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vGuv = uv; vGw = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vGuv; varying vec3 vGw; uniform float uTime, uMS; uniform sampler2D tA; uniform vec3 uDark, uLit; float gH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); } float gN(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(gH(i), gH(i + vec2(1, 0)), u.x), mix(gH(i + vec2(0, 1)), gH(i + vec2(1, 1)), u.x), u.y); }`)
      .replace('#include <color_fragment>', `vec2 wp = vGw.xz / uMS; float wv = gN(wp * 0.16 + uTime * vec2(0.5, 0.25)) * 0.6 + gN(wp * 0.41 - uTime * vec2(0.35, 0.6)) * 0.4; ${sea ? `float dp = clamp(-texture2D(tA, vGuv).r, 0.0, 2.0), al = smoothstep(0.02, 0.35, dp); vec3 wc = mix(uLit, uDark, smoothstep(0.1, 1.3, dp)); float fo = smoothstep(0.28, 0.06, dp + (wv - 0.5) * 0.2 + sin(uTime * 0.8 + dp * 22.0) * 0.05) * smoothstep(0.0, 0.05, dp); wc = mix(wc, vec3(0.8), fo * 0.5); al = max(al * 0.93, fo * 0.6);` : `float ed = min(vGuv.x, 1.0 - vGuv.x) * 2.0, al = smoothstep(0.02, 0.5, ed) * 0.9; vec3 wc = mix(uLit, uDark, smoothstep(0.1, 0.9, ed)); wc = mix(wc, vec3(0.6), smoothstep(0.72, 0.9, wv) * 0.14);`} diffuseColor = vec4(wc, al);`)
      .replace('#include <normal_fragment_maps>', `{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hh = wv * 1.3 * uMS * (1.0 - smoothstep(600.0, 3500.0, length(vViewPosition) / uMS)); vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1); normal = normalize(abs(det) * normal - sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2)); }`); };
  return m;
}
// a strip of water along a line: pts [x, z], ys heights, hw half width
export function ribbon(pts, ys, hw) { const n = pts.length, P = new Float32Array(n * 6), U = new Float32Array(n * 4), I = []; for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * hw, nz = dx / l * hw; P.set([pts[i][0] + nx, ys[i], pts[i][1] + nz, pts[i][0] - nx, ys[i], pts[i][1] - nz], i * 6); U.set([0, i, 1, i], i * 4); if (i) { const k = i * 2; I.push(k - 2, k, k - 1, k - 1, k, k + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0); return g; }
