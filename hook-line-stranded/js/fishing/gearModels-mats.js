// Gear materials: every texture is painted here (gearTextures.js), ahead of time in a worker when the game asks,
// else once, the first time a material wants it.
// Tubes (rod parts) carry uv = (around 0..1, metres along); reel parts get box-projected uv in metres.
import * as THREE from 'three';
import { textureRaw, weaveRaw, mix, clamp, step, hex } from './gearTextures.js';
export { mix, clamp, step, hex };
let ANISO = 8;
// painted pixels -> textures
function wrap({ w, h, C, R, N }) {
  const mk = (d, srgb) => {
    const t = new THREE.DataTexture(d, w, h); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = ANISO;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.userData.shared = true; return t;
  };
  return { map: mk(C, true), normalMap: mk(N), roughnessMap: mk(R) };
}
const RAW = new Map(), texCache = new Map();
const cached = (key, paint) => { if (!texCache.has(key)) { texCache.set(key, wrap(RAW.get(key) || paint())); RAW.delete(key); } return texCache.get(key); };
export const textures = (name, arg) => cached(name + (arg ?? ''), () => textureRaw(name, arg));
export const weaveTexture = (cols, n = 3) => cached('weave' + cols.join() + n, () => weaveRaw(cols, n));

// paint every recipe on another thread; resolves when they are all here (or at once if there is no worker)
let job = null;
export function preloadGearTextures() {
  return job ||= new Promise(done => {
    if (typeof Worker === 'undefined') return done();
    let w; try { w = new Worker(new URL('./gearWorker.js', import.meta.url), { type: 'module' }); } catch (e) { console.warn('[gear] no worker', e); return done(); }
    const end = () => { clearTimeout(late); w.terminate(); done(); }, late = setTimeout(end, 20000);
    w.onmessage = ({ data }) => { if (data.done) return end(); if (!texCache.has(data.key)) RAW.set(data.key, data.raw); };
    w.onerror = e => { console.warn('[gear] worker failed', e.message); end(); };
  });
}

// ---- materials. rep = texture repeats per uv unit (around, along-per-metre)
const M = {
  driftwood: { t: 'driftwood', rep: [1, 1.6] }, bamboo: { t: 'bamboo', rep: [1, 2.2], cc: 0.35 },
  cork: { t: 'cork', rep: [2, 16] }, cork_burl: { t: 'cork', a: 7, rep: [2, 18] }, wood: { t: 'wood', rep: [1, 9], cc: 0.75, r: 0.8, ns: 0.35 },
  eva: { t: 'eva', rep: [4, 32], c: 0x24262a }, eva_knurl: { t: 'eva_knurl', rep: [3, 28], c: 0x2a2c31 },
  carbon: { t: 'carbon', rep: [2, 26], cc: 1 }, gloss: { t: 'plain', rep: [2, 8], cc: 1, r: 0.8 }, matte: { t: 'plain', rep: [3, 20], r: 1.25 },
  lacquer: { t: 'plain', rep: [2, 5], cc: 1, r: 0.55 }, thread: { t: 'thread', rep: [1, 130], cc: 0.85, sheen: 1 }, metal_thread: { t: 'thread', rep: [1, 130], cc: 0.8, m: 0.85, r: 0.8 },
  twine: { t: 'twine', rep: [2, 60], c: 0xd8c49a }, leather: { t: 'leather', rep: [2, 14] }, wool: { t: 'wool', rep: [2, 24], sheen: 1 }, rattan: { t: 'rattan', rep: [2, 30], cc: 0.5 },
  metal: { t: 'metal', rep: [9, 9], m: 1, r: 0.8 }, satin: { t: 'metal', rep: [9, 9], m: 1, r: 0.62 }, polished: { t: 'metal', rep: [7, 7], m: 1, r: 0.3, ns: 0.4 }, anod: { t: 'metal', rep: [12, 12], m: 1, r: 0.72, cc: 0.35 },
  turned: { t: 'turned', rep: [6, 14], m: 1, r: 0.7 }, rust: { t: 'rust', rep: [16, 16], m: 0.45, r: 1 }, painted: { t: 'plain', rep: [14, 14], cc: 0.7 },
  ceramic: { t: 'plain', rep: [4, 4], cc: 1, r: 0.25 }, rubber: { t: 'eva', rep: [30, 30], c: 0x1c1d20, r: 1 }, plastic: { t: 'plain', rep: [18, 18], r: 0.95 },
  cloth: { t: 'cloth', rep: [20, 20], sheen: 1, tri: 20 }, spool: { t: 'spool', rep: [1, 30], cc: 0.25 }, mono: { r: 0.3 },
  fishskin: { t: 'fishskin', rep: [6, 30], cc: 0.9, m: 0.35 }, hammered: { t: 'hammered', rep: [22, 22], m: 1, r: 0.55 }, bread: { t: 'bread', rep: [24, 24] },
};
const matCache = new Map();
// mat('cork') | mat('gloss', {color:0x..}) | mat('weave', {cols:[..], n})
export function mat(name, opts = {}) {
  const key = name + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key);
  const { cols, n, rep, ...rest } = opts, d = name === 'weave' ? { rep: [1, 9], cc: 1, r: 0.9 } : M[name];
  const p = { vertexColors: true, metalness: d.m || 0, roughness: d.r ?? 1, color: d.c ?? 0xffffff };
  const base = name === 'weave' ? weaveTexture(cols, n) : d.t ? textures(d.t, d.a) : null;
  if (base) {
    const r = rep || d.rep;
    for (const k of ['map', 'normalMap', 'roughnessMap']) { const t = base[k].clone(); t.repeat.set(r[0], r[1]); t.needsUpdate = true; t.userData.shared = true; p[k] = t; }
    p.normalScale = new THREE.Vector2(d.ns ?? 1, d.ns ?? 1);
  }
  const Cls = d.cc || d.sheen ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  if (d.cc) { p.clearcoat = d.cc; p.clearcoatRoughness = 0.07; }
  if (d.sheen) { p.sheen = 0.5; p.sheenRoughness = 0.6; p.sheenColor = new THREE.Color(0.35, 0.33, 0.3); }
  const m = new Cls({ ...p, ...rest }); m.name = name; m.userData.shared = true; if (d.tri) triplanar(m, d.tri);
  matCache.set(key, m); return m;
}
// project a material's textures from three sides instead of using uv (organic shapes without seams)
function triplanar(m, k) {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 tP; varying vec3 tN;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntP = position; tN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 tP; varying vec3 tN; vec3 tW; vec4 tri3(sampler2D t){ vec3 p = tP * ${k.toFixed(1)}; return texture2D(t, p.zy) * tW.x + texture2D(t, p.xz) * tW.y + texture2D(t, p.xy) * tW.z; }`)
      .replace('void main() {', 'uniform mat4 modelViewMatrix;\nvoid main() {')
      .replace('#include <map_fragment>', 'tW = pow(abs(normalize(tN)), vec3(8.)); tW /= tW.x + tW.y + tW.z; diffuseColor.rgb *= tri3(map).rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * tri3(roughnessMap).g;')
      .replace('#include <normal_fragment_maps>', `{ vec3 p = tP * ${k.toFixed(1)}; vec2 a = texture2D(normalMap, p.zy).xy - .5, b = texture2D(normalMap, p.xz).xy - .5, c = texture2D(normalMap, p.xy).xy - .5;
        vec3 g = vec3(0., a.y, a.x) * tW.x + vec3(b.x, 0., b.y) * tW.y + vec3(c.x, c.y, 0.) * tW.z; normal = normalize(normal + (modelViewMatrix * vec4(g, 0.)).xyz * 1.3); }`);
  };
}
export function setAnisotropy(v) { ANISO = v; }

// Skin: triplanar pore detail in object space, plus red light bleeding across the shadow edge.
export function skinMaterial() {
  if (matCache.has('skin!')) return matCache.get('skin!');
  const t = textures('skin'), m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.55, 0.28, 0.2), specularIntensity: 0.7 });
  m.onBeforeCompile = s => {
    s.uniforms.skC = { value: t.map }; s.uniforms.skN = { value: t.normalMap }; s.uniforms.skR = { value: t.roughnessMap };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vOP; varying vec3 vON; uniform sampler2D skC, skN, skR; vec3 skW;
      vec4 tri(sampler2D t, float k){ vec3 p = vOP * k; return texture2D(t, p.zy) * skW.x + texture2D(t, p.xz) * skW.y + texture2D(t, p.xy) * skW.z; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      skW = pow(abs(normalize(vON)), vec3(4.)); skW /= (skW.x + skW.y + skW.z);
      float nail = step(vColor.a, 0.5); // alpha 0 marks the nails
      diffuseColor.a = 1.; diffuseColor.rgb *= mix(tri(skC, 26.).rgb, vec3(1.), nail);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * (0.45 + tri(skR, 26.).g), 0.26, nail);')
      .replace('#include <normal_fragment_maps>', `
      { vec3 p = vOP * 26., n = normalize(vON);
        vec2 a = texture2D(skN, p.zy).xy - .5, b = texture2D(skN, p.xz).xy - .5, c = texture2D(skN, p.xy).xy - .5;
        vec3 g = vec3(0., a.y, a.x) * skW.x + vec3(b.x, 0., b.y) * skW.y + vec3(c.x, c.y, 0.) * skW.z;
        normal = normalize(normal + (modelViewMatrix * vec4(g, 0.)).xyz * (1. - nail) * 0.75); }`)
      .replace('void main() {', 'uniform mat4 modelViewMatrix;\nvoid main() {')
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
      #if NUM_DIR_LIGHTS > 0
      { vec3 L = directionalLights[0].direction; float nl = dot(normal, L);
        float wrap = smoothstep(-.42, .30, nl) * (1. - smoothstep(-.05, .42, nl));
        reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(.065, .016, .008) * wrap; }
      #endif`);
  };
  m.userData.shared = true; m.name = 'skin';
  matCache.set('skin!', m); return m;
}
