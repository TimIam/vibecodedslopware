// The material library. A model names a surface (docs/ART-2.md: srf_<name> by its UVs in metres, srfw_<name>
// projected from its own three axes) and dress() makes the material show it: colour variation, bumps, roughness and
// hollows, painted by tools/art/surfaces.paint.js into assets/tex/<name>.webp.
//
//   dress(material, { instanced, skinned } = {}) -> material     textured if its name says so, else as it was
//   dressScene(root)                    every material under root; geometry without UVs is projected instead
//   preloadSurfaces(names?)             fetch now; resolves when they are in (no names: whatever has been dressed)
//   setSurfaceQuality('off'|'low'|'high')   low = colour only, off = plain vertex colour. A uniform: nothing recompiles
//   applySurface(shader, name, material?) + surfaceKey(name)     the same thing from inside another onBeforeCompile
//   surfaceGLSL                         the raw GLSL pieces, for a shader that wants to place them itself
//
// The final colour is vertex colour x tile, and a tile averages 1.0 in linear light, so the paint keeps its tone.
// All tiles live in two texture arrays (colour + under-mask, normal + roughness + hollows). A surface takes a layer the
// first time a material names it and its picture is fetched after the first frame; until it is in, the layer is flat
// and the model shows its vertex colours. Low-end devices keep 256 px layers, the rest 512.
// The scenery worker imports this through scenery-detail.js, and module workers have no import map: same module, by URL.
import * as THREE from '../../the-endgame-is-3d/vendor/three/build/three.module.js';
import { SURFACES } from './surface-list.js';

const BASE = new URL('../assets/tex/', import.meta.url).href;
const GAIN = 4;                              // the colour layer holds multiplier / GAIN, sRGB coded
const NAME = /^(srfw?)_([a-z_]+?)(?:[._-]?\d+)?$/;
export const surfaceOf = name => { const m = NAME.exec(name || ''); return m && SURFACES[m[2]] ? { name: m[2], projected: m[1] === 'srfw' } : null; };

// ---------------------------------------------------------------- the layers
const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) < 4 || /gfx=(low|soft)/.test(location.search); } catch { return true; } })();
const PX = coarse ? 256 : 512, LAYER = PX * PX * 4;
const slots = new Map();                     // name -> { layer, state, uniforms }
let cap = 0, colour = null, bumps = null;
const uC = { value: null }, uN = { value: null }, uQ = { value: 2 }, uDrift = { value: 0 };
function arrays(n) {
  const mk = (srgb, fill, old) => {
    const data = new Uint8Array(LAYER * n); if (old) data.set(old.image.data);
    const from = old ? old.image.data.length : 0; new Uint32Array(data.buffer).fill(fill, from / 4);
    const t = new THREE.DataArrayTexture(data, PX, PX, n);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = coarse ? 2 : 6; t.unpackAlignment = 4;
    t.needsUpdate = true; t.onUpdate = () => { t.userData.up = true; }; old?.dispose(); return t;
  };
  // flat: colour 0.25 linear = 137 in sRGB, no under-colour; normal straight up, roughness 0.85, no hollows
  uC.value = colour = mk(true, 0x00898989, colour); uN.value = bumps = mk(false, 0xffd98080, bumps); cap = n;
}
function slot(name, first = false) {
  let s = slots.get(name);
  if (!s) {
    if (slots.size >= cap) arrays(cap ? cap + 12 : 24);
    slots.set(name, s = { name, layer: slots.size, state: 0, done: null }); s.ready = new Promise(res => { s.done = res; });
    s.first = first; if (first) queue.unshift(s); else queue.push(s); kick();
  }
  return s;
}

// one picture at a time: fetch, decode off the thread, unpack in a slice of its own
const queue = []; let busy = false, started = false, canvas2d = null;
const idle = fn => (globalThis.requestIdleCallback ? requestIdleCallback(fn, { timeout: 250 }) : setTimeout(fn, 30));
function kick() { if (started) next(); else if (typeof requestAnimationFrame === 'function') { started = true; requestAnimationFrame(() => setTimeout(next, 0)); } }
async function next() {
  if (busy || !queue.length || (uQ.value < 1 && !queue[0].first)) return;
  busy = true; const s = queue.shift();
  try {
    const r = await fetch(BASE + s.name.replace(/^_/, '') + '.webp'); if (!r.ok) throw Error('HTTP ' + r.status);
    const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    await new Promise(idle); unpack(s, bmp); bmp.close?.(); s.state = 1;
  } catch (e) { s.state = -1; console.warn('surface', s.name, e?.message || e); }
  s.done(s.state === 1); busy = false; next();
}
// the picture (tools/art/surfaces.mjs): | colour | normal x | normal y | mask | roughness over hollows |, the last at half size
function unpack(s, bmp) {
  const W = PX * 4 + PX / 2; if (!canvas2d) { canvas2d = document.createElement('canvas'); canvas2d.width = W; canvas2d.height = PX; }
  const g = canvas2d.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, W, PX);
  const d = g.getImageData(0, 0, W, PX).data, a = colour.image.data, b = bumps.image.data, o0 = s.layer * LAYER, H = PX >> 1;
  for (let y = 0, o = o0; y < PX; y++) { const row = y * W * 4; for (let x = 0; x < PX; x++, o += 4) {
    const i = row + x * 4, q = ((y >> 1) * W + PX * 4 + (x >> 1)) * 4;
    a[o] = d[i]; a[o + 1] = d[i + 1]; a[o + 2] = d[i + 2]; a[o + 3] = d[i + PX * 12];
    b[o] = d[i + PX * 4]; b[o + 1] = d[i + PX * 8]; b[o + 2] = d[q]; b[o + 3] = d[q + H * W * 4];
  } }
  for (const t of [colour, bumps]) { if (t.userData.up) t.addLayerUpdate(s.layer); t.needsUpdate = true; }      // before its first upload a texture goes up whole
}
export function preloadSurfaces(names) {
  if (typeof document === 'undefined') return Promise.resolve();
  for (const n of names || []) { const s = surfaceOf(n)?.name || n; if (SURFACES[s]) slot(s); }
  return Promise.all([...slots.values()].map(s => s.ready));
}
// The ground (scenery-detail.js) lays its tiles from the same two arrays: its uniforms, and the layer of a tile, which
// jumps the queue. A layer reads flat (multiplier 1) until its picture is in.
export const groundUniforms = { uSrfC: uC, uSrfN: uN };
export const groundLayer = name => typeof document === 'undefined' ? 0 : slot(name, true).layer;
const LEVEL = { off: 0, low: 1, high: 2 };
export function setSurfaceQuality(q) { const v = LEVEL[q] ?? 2; if (uQ.value === v) return; const wake = uQ.value < 1; uQ.value = v; if (wake && started) next(); }

// ---------------------------------------------------------------- the shader
// Uniforms: uSrfA = (layer, 1 / size u, 1 / size v, bump strength), uSrfB = (drift, metalness, under roughness,
// under metalness), uSrfU = under-colour. Two planes are enough for a projection (the two the surface faces most);
// their gradients are taken before the pick, so the seam where the pick changes never drops to a small mip.
const COMMON = /* glsl */`
  uniform sampler2DArray uSrfC, uSrfN; uniform vec4 uSrfA, uSrfB; uniform vec3 uSrfU; uniform float uSrfQ, uSrfD;
  #ifdef USE_ENVMAP
    const float uSrfF = 0.45;
  #else
    const float uSrfF = 0.85;
  #endif
  vec4 srfCol = vec4(1.0, 1.0, 1.0, 0.0), srfNrm = vec4(0.0, 0.0, 0.85, 1.0); vec2 srfUv1, srfUv2, srfN1 = vec2(0.0), srfN2 = vec2(0.0);
  vec4 srfTex(sampler2DArray t, vec2 uv, vec2 dx, vec2 dy) { return textureGrad(t, vec3(uv, uSrfA.x), dx, dy); }
  vec3 srfBump(vec3 n, vec2 uv, vec2 bump, float side) {              // lean n by the tile's slope, along the surface's own u and v
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
    vec3 a = cross(q1, n), b = cross(n, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
    float d = max(dot(T, T), dot(B, B)); return d == 0.0 ? vec3(0.0) : (T * bump.x + B * bump.y) * inversesqrt(d) * side;
  }`;
export const surfaceGLSL = {
  // vertex: declare, then (anywhere after <begin_vertex> has run is fine: it reads the raw attributes, the rest pose)
  vertexPars: projected => (projected ? 'varying vec3 vSrfP, vSrfO;' : 'varying vec2 vSrfUv;') + ' varying vec3 vSrfW;',
  vertexMain: projected => /* glsl */`
    { vec3 sp = position; float ss = 1.0; vec3 so = vec3(0.0);
      #ifdef USE_INSTANCING
        ss = length(instanceMatrix[0].xyz); so = instanceMatrix[3].xyz;
      #endif
      ${projected ? 'vSrfP = sp * ss + fract(so * 0.137) * 3.0; vSrfO = normal;' : 'vSrfUv = vec2(uv.x, uv.y - 1.0);'}
      vSrfW = sp * ss + so; }`,                    // never modelMatrix: a walker (or what it carries) would change tone at every step
  // fragment: declare, then sample() before the lights, colour() on diffuseColor, rough() / metal(), normal()
  fragmentPars: projected => (projected ? 'varying vec3 vSrfP, vSrfO;' : 'varying vec2 vSrfUv;') + ' varying vec3 vSrfW;' + COMMON,
  sample: projected => /* glsl */`
    if (uSrfQ > 0.5) {
      vec3 dr = texture(uSrfC, vec3(vec2(vSrfW.x + vSrfW.y * 0.31, vSrfW.z - vSrfW.y * 0.83) / 9.0, uSrfD)).rgb * ${GAIN}.0;
      ${projected ? /* glsl */`
      vec3 pw = abs(vSrfO) + vec3(0.0, 0.02, 0.01), dx = dFdx(vSrfP), dy = dFdy(vSrfP);
      ivec3 ma = pw.x > pw.y && pw.x > pw.z ? ivec3(0, 2, 1) : pw.y > pw.z ? ivec3(1, 0, 2) : ivec3(2, 0, 1);              // (axis faced, u, v)
      ivec3 mi = pw.x < pw.y && pw.x < pw.z ? ivec3(0, 2, 1) : pw.y < pw.z ? ivec3(1, 0, 2) : ivec3(2, 0, 1);
      ivec3 mo = 3 - ma.x - mi.x == 0 ? ivec3(0, 2, 1) : 3 - ma.x - mi.x == 1 ? ivec3(1, 0, 2) : ivec3(2, 0, 1);
      vec2 f1 = vec2(1.0, ma.x == 1 ? 1.0 : -1.0) * uSrfA.yz, f2 = vec2(1.0, mo.x == 1 ? 1.0 : -1.0) * uSrfA.yz;                 // v runs down the wall
      srfUv1 = vec2(vSrfP[ma.y], vSrfP[ma.z]) * f1; srfUv2 = vec2(vSrfP[mo.y], vSrfP[mo.z]) * f2 + 0.37;
      vec2 dx1 = vec2(dx[ma.y], dx[ma.z]) * f1, dy1 = vec2(dy[ma.y], dy[ma.z]) * f1, dx2 = vec2(dx[mo.y], dx[mo.z]) * f2, dy2 = vec2(dy[mo.y], dy[mo.z]) * f2;
      vec2 w = clamp((vec2(pw[ma.x], pw[mo.x]) - 0.5773) / 0.4227, 0.0, 1.0); w = w * w * w + vec2(1e-4, 0.0); w /= w.x + w.y;
      srfCol = srfTex(uSrfC, srfUv1, dx1, dy1); if (w.y > 0.01) srfCol = mix(srfCol, srfTex(uSrfC, srfUv2, dx2, dy2), w.y);
      if (uSrfQ > 1.5) { vec4 n1 = srfTex(uSrfN, srfUv1, dx1, dy1), n2 = w.y > 0.01 ? srfTex(uSrfN, srfUv2, dx2, dy2) : n1; srfN1 = (n1.xy * 2.0 - 1.004) * w.x; srfN2 = (n2.xy * 2.0 - 1.004) * w.y; srfNrm.zw = mix(n1.zw, n2.zw, w.y); }`
    : /* glsl */`
      srfUv1 = vSrfUv * uSrfA.yz; vec2 dx1 = dFdx(srfUv1), dy1 = dFdy(srfUv1);
      srfCol = srfTex(uSrfC, srfUv1, dx1, dy1);
      if (uSrfQ > 1.5) { srfNrm = srfTex(uSrfN, srfUv1, dx1, dy1); srfN1 = srfNrm.xy * 2.0 - 1.004; }`}
      srfCol.rgb *= ${GAIN}.0 * mix(vec3(1.0), dr, uSrfB.x);
    }`,
  colour: 'diffuseColor.rgb = mix(diffuseColor.rgb * srfCol.rgb, uSrfU * (0.55 + 0.45 * srfCol.rgb), srfCol.a);',
  rough: 'roughnessFactor = clamp(mix(srfNrm.z, uSrfB.z, srfCol.a), 0.06, 1.0);',
  metal: 'metalnessFactor = mix(uSrfB.y, uSrfB.w, srfCol.a);',
  normal: projected => `if (uSrfQ > 1.5) normal = normalize(normal + (srfBump(normal, srfUv1, srfN1, 1.0)${projected ? ' + srfBump(normal, srfUv2, srfN2, 1.0)' : ''}) * uSrfA.w);`,
  // three gives a metal no diffuse at all, so without a bright sky to mirror its shadow side goes black: hand some of the
  // ambient light back
  hollow: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * irradiance * RECIPROCAL_PI * metalnessFactor * uSrfF; reflectedLight.indirectDiffuse *= srfNrm.w; reflectedLight.indirectSpecular *= srfNrm.w; reflectedLight.directSpecular *= srfNrm.w;',
};
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
function uniformsOf(name) {
  const s = slots.get(name); if (s.uniforms) return s.uniforms;
  const d = SURFACES[name], u = d.under || ['#808080', 0.9, 0];
  uDrift.value = slot('_drift').layer;
  return (s.uniforms = {
    uSrfC: uC, uSrfN: uN, uSrfQ: uQ, uSrfD: uDrift,
    uSrfA: { value: new THREE.Vector4(slot(name).layer, 1 / d.size[0], 1 / d.size[1], d.nrm ?? 1) },
    uSrfB: { value: new THREE.Vector4(d.drift ?? 0.6, d.metal || 0, u[1], u[2]) }, uSrfU: { value: new THREE.Color(u[0]) },
  });
}
// Add a surface to a three.js shader being compiled. `name` is the material's name ('srfw_cloth'); nothing happens for
// any other name. `projected` overrides the name's own choice (a character's UVs are its gear slots: pass true).
export function applySurface(shader, name, projected) {
  const s = surfaceOf(name); if (!s) return false;
  const p = projected ?? s.projected, G = surfaceGLSL; slot(s.name); Object.assign(shader.uniforms, uniformsOf(s.name));
  shader.vertexShader = after(after(shader.vertexShader, 'common', G.vertexPars(p)), 'begin_vertex', G.vertexMain(p));
  let f = after(shader.fragmentShader, 'common', G.fragmentPars(p));                          // (vViewPosition is declared above <common>)
  f = after(f, 'color_fragment', G.sample(p) + '\n' + G.colour); f = after(f, 'roughnessmap_fragment', G.rough); f = after(f, 'metalnessmap_fragment', G.metal);
  f = after(f, 'normal_fragment_maps', G.normal(p)); f = after(f, 'aomap_fragment', G.hollow);
  shader.fragmentShader = f; return true;
}
export const surfaceKey = (name, projected) => { const s = surfaceOf(name); return s ? (projected ?? s.projected) ? '|srfw' : '|srf' : ''; };

// ---------------------------------------------------------------- dressing a material
const dressed = new WeakSet();
export function dress(material, { projected } = {}) {          // instanced / skinned need no choice here: the shader sees both
  const s = material && surfaceOf(material.name);
  if (!s || dressed.has(material) || !material.isMeshStandardMaterial || typeof document === 'undefined') return material;
  dressed.add(material); slot(s.name); uniformsOf(s.name);
  const p = projected ?? s.projected, prev = material.onBeforeCompile, key = material.customProgramCacheKey, name = material.name;
  material.onBeforeCompile = function (sh, r) { prev?.call(this, sh, r); applySurface(sh, name, p); };
  material.customProgramCacheKey = function () { return (key ? key.call(this) : '') + surfaceKey(name, p); };
  const clone = material.clone; material.clone = function () { return dress(clone.call(this), { projected: p }); };      // three's clone drops the hook
  material.needsUpdate = true;
  return material;
}
// Several surfaces in one material (js/lod-models.js): which one a corner has is in its own numbers, numbersOf(name).
export function numbersOf(name) { const s = surfaceOf(name); if (!s) return null; slot(s.name); const u = uniformsOf(s.name); return { srfA: u.uSrfA.value.toArray(), srfB: u.uSrfB.value.toArray(), srfU: u.uSrfU.value.toArray() }; }
export function dressMany(material, projected) {
  const prev = material.onBeforeCompile, key = material.customProgramCacheKey, G = surfaceGLSL;
  material.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r); uDrift.value = slot('_drift').layer; Object.assign(sh.uniforms, { uSrfC: uC, uSrfN: uN, uSrfQ: uQ, uSrfD: uDrift });
    const own = 'flat varying vec4 vSrfA, vSrfB; flat varying vec3 vSrfU;';
    sh.vertexShader = after(after(sh.vertexShader, 'common', 'attribute vec4 srfA, srfB; attribute vec3 srfU; ' + own + G.vertexPars(projected)), 'begin_vertex', 'vSrfA = srfA; vSrfB = srfB; vSrfU = srfU;' + G.vertexMain(projected));
    let f = after(sh.fragmentShader, 'common', G.fragmentPars(projected).replace('uniform vec4 uSrfA, uSrfB; uniform vec3 uSrfU;', own + '\n#define uSrfA vSrfA\n#define uSrfB vSrfB\n#define uSrfU vSrfU\n'));
    f = after(f, 'color_fragment', G.sample(projected) + '\n' + G.colour); f = after(f, 'roughnessmap_fragment', G.rough); f = after(f, 'metalnessmap_fragment', G.metal);
    f = after(f, 'normal_fragment_maps', G.normal(projected)); f = after(f, 'aomap_fragment', G.hollow); sh.fragmentShader = f;
  };
  material.customProgramCacheKey = function () { return (key ? key.call(this) : '') + '|srfmany' + (projected ? 'w' : ''); };
  return material;
}
export function dressScene(root) {
  root?.traverse(m => {
    if (!m.isMesh || !m.material) return;
    const one = mat => dress(mat, { projected: m.geometry.attributes.uv ? undefined : true });
    m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material);
  });
  return root;
}
// What a surface does to the paint under it on average, for a shape so far away that it is drawn without it (js/lod.js):
// colour x mul + add; null until its picture is in. (A little of the light that reaches a hollow is lost.)
const average = new Map();
export function averageOf(material) {
  const n = surfaceOf(material); if (!n) return { mul: [1, 1, 1], add: [0, 0, 0] };
  const s = slot(n.name); if (s.state === 0) return null;
  if (!average.has(n.name)) {
    const a = colour.image.data, b = bumps.image.data, o0 = s.layer * LAYER, lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, mul = [0, 0, 0], add = [0, 0, 0], under = new THREE.Color((SURFACES[n.name].under || ['#808080'])[0]).toArray(); let open = 0, c = 0;
    for (let i = 0; i < LAYER; i += 4 * 61, c++) { const m = a[o0 + i + 3] / 255; open += b[o0 + i + 3] / 255; for (let k = 0; k < 3; k++) { const t = lin(a[o0 + i + k]) * GAIN; mul[k] += t * (1 - m); add[k] += under[k] * (0.55 + 0.45 * t) * m; } }
    const f = (0.6 + 0.4 * open / c) / c; average.set(n.name, { mul: mul.map(v => v * f), add: add.map(v => v * f) });
  }
  return average.get(n.name);
}
export const surfaceState = () => ({ px: PX, quality: uQ.value, layers: cap, loaded: [...slots.values()].filter(s => s.state === 1).map(s => s.name), waiting: queue.length + (busy ? 1 : 0), failed: [...slots.values()].filter(s => s.state < 0).map(s => s.name) });
