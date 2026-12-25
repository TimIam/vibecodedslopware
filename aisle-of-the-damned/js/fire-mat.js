// Fire on models. A GLB material whose name starts with 'fire' burns: its light is its vertex paint (dark paint stays dark,
// so one mesh can run from cold iron to white heat) and brighter bands climb through it. Where the paint has alpha below 1 it
// is a flame: 1 - alpha is how far up the tongue we are, the noise that climbs it eats its edges and its tip away (a discard,
// so nothing is sorted) and the tip sways. One program, one shared clock, no textures. tools/art/mon_bosses_ember.py paints for it.
import { DoubleSide } from 'three';
const clock = { value: 0 };
const NOISE = /* glsl */`
  varying vec3 vFire; uniform float uFireT;
  float fireH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float fireN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(fireH(i), fireH(i + vec3(1, 0, 0)), f.x), mix(fireH(i + vec3(0, 1, 0)), fireH(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(fireH(i + vec3(0, 0, 1)), fireH(i + vec3(1, 0, 1)), f.x), mix(fireH(i + vec3(0, 1, 1)), fireH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
const SWAY = /* glsl */`
  vFire = position;                                        // the rest pose: the bands do not swim
  #ifdef USE_COLOR_ALPHA
  { float up = 1.0 - color.a; up *= up;
    transformed += up * 0.13 * vec3(sin(uFireT * 5.3 - position.y * 3.4 + position.x * 2.0), 0.6 * sin(uFireT * 7.9 + position.x * 5.0 + position.z * 4.0), sin(uFireT * 4.4 - position.y * 2.9 + position.z * 2.3)); }
  #endif`;
const BURN = /* glsl */`
  { vec3 fc = vColor.rgb; float heat = smoothstep(0.12, 0.55, max(fc.r, max(fc.g, fc.b))), up = 0.0;
    #ifdef USE_COLOR_ALPHA
      up = 1.0 - vColor.a;
    #endif
    float face = abs(dot(normal, isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition)));
    vec3 fq = vFire * vec3(4.2, 2.3, 4.2) - vec3(0.0, uFireT * 3.1, 0.0);
    float fn = fireN(fq) * 0.62 + fireN(fq * 2.17 + 7.7) * 0.38;
    #ifdef FIRE_RICH
    if (up > 0.015) {                                      // threads of flame that climb through the tongue, cooler where it thins
      vec3 fe = vFire * vec3(5.6, 2.4, 5.6) - vec3(0.0, uFireT * 4.0, 0.0), fs = vFire * vec3(12.0, 2.1, 12.0) - vec3(0.0, uFireT * 5.2, 0.0) + fn * 1.4;
      fn = fireN(fe) * 0.64 + fireN(fe * 2.1 + 3.1) * 0.36;
      float st = mix(1.0 - abs(2.0 * fireN(fs) - 1.0), 0.6, clamp(length(fwidth(vFire)) * 14.0 - 0.15, 0.0, 1.0)), left = 0.72 + (fn - 0.5) * 1.75 * (0.35 + up) + (st - 0.6) * 0.34 * smoothstep(0.1, 0.6, up) - up * 0.90 - (1.0 - face) * 0.55 * smoothstep(0.0, 0.35, up);
      if (left < 0.0) discard;
      float t = (1.00 - up * 1.02 + (fn - 0.5) * 0.80 + (st - 0.62) * 0.62 - (1.0 - face) * 0.42) * smoothstep(-0.10, 0.30, left);
      vec3 c = mix(vec3(0.34, 0.018, 0.006), vec3(0.95, 0.13, 0.012), smoothstep(0.05, 0.36, t));
      c = mix(c, vec3(1.02, 0.40, 0.035), smoothstep(0.32, 0.64, t)); c = mix(c, vec3(1.08, 0.80, 0.30), smoothstep(0.70, 1.12, t));
      totalEmissiveRadiance += mix(c, fc * (0.45 + 0.75 * t), 0.22);
    } else if (up > 0.002) {                               // a bed of coals: black crust, the fire in its cracks. alpha 0.996 = a skin on something molten
      vec3 q = vFire * 5.4; q += 0.55 * vec3(fireN(q * 0.8), fireN(q * 0.8 + 5.0), fireN(q * 0.8 + 11.0)); float hard = step(0.006, up);
      float v1 = abs(2.0 * fireN(q) - 1.0), v2 = abs(2.0 * fireN(q * 1.9 + 4.4) - 1.0), vein = max(1.0 - smoothstep(0.0, 0.30, v1), 0.75 * (1.0 - smoothstep(0.0, 0.24, v2)));
      float pulse = 0.72 + 0.55 * fireN(vFire * 1.7 - vec3(0.0, uFireT * 0.9, 0.0));
      vec3 crust = fc * mix(vec3(0.92, 0.70, 0.60), vec3(0.10, 0.045, 0.04), hard), lit = mix(fc * 1.25 + vec3(0.10, 0.10, 0.02), fc * 1.5 + vec3(0.16, 0.05, 0.0), hard);
      totalEmissiveRadiance += mix(crust, lit, vein) * pulse * mix(1.0 - 0.30 * (1.0 - face), 1.0, hard); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.022, 0.02), hard); heat = max(heat, 1.0 - hard);
    } else
    #endif
    if (up > 0.015) {
      vec3 fe = vFire * vec3(5.6, 2.4, 5.6) - vec3(0.0, uFireT * 4.0, 0.0);
      fn = fireN(fe) * 0.64 + fireN(fe * 2.1 + 3.1) * 0.28 + fireN(fe * 4.6 + 9.2) * 0.08;
      float left = 0.72 + (fn - 0.5) * 1.75 * (0.35 + up) - up * 0.90 - (1.0 - face) * 0.55 * smoothstep(0.0, 0.35, up);      // how much fire is left here
      if (left < 0.0) discard;
      float k = smoothstep(0.0, 0.34, left) * (0.55 + 0.45 * smoothstep(0.34, 0.62, fn));
      totalEmissiveRadiance += fc * mix(vec3(0.62, 0.13, 0.05), vec3(1.16, 1.10, 0.95), k) * (0.80 + 0.5 * fn);
    } else {
      float core = smoothstep(0.2, 1.0, face * 0.62 + fn * 0.78 - 0.1);
      totalEmissiveRadiance += fc * mix(vec3(0.80, 0.26, 0.12), vec3(1.12, 1.12, 1.0), core) * (heat * (0.72 + 0.62 * fn));
    }
    #ifdef FIRE_RICH
      diffuseColor.rgb *= 1.0 - 0.97 * heat;                 // no pink where cold light falls on red heat
    #else
      diffuseColor.rgb *= 1.0 - 0.8 * heat;
    #endif
  }`;
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);

function burn(mat) {
  if (!mat?.isMeshStandardMaterial || !/^fire/.test(mat.name) || mat.userData.burns) return mat;
  mat.userData.burns = true; mat.emissive.setRGB(0, 0, 0); mat.emissiveIntensity = 1;      // what is in the file is for viewers that cannot do this
  mat.side = DoubleSide;                                   // you see the far side of a tongue through the holes in the near one
  if (/^fire_rich/.test(mat.name)) mat.defines = { ...mat.defines, FIRE_RICH: 1 };      // the bosses' fire (tools/art/mon_bosses_ember.py): threads in the flame, coals with cracks
  hook(mat); mat.needsUpdate = true;
  return mat;
}
function hook(mat) {
  mat.onBeforeCompile = s => {
    s.uniforms.uFireT = clock;
    s.vertexShader = after(after(s.vertexShader, 'common', 'varying vec3 vFire; uniform float uFireT;'), 'begin_vertex', SWAY);
    s.fragmentShader = after(after(s.fragmentShader, 'common', NOISE), 'emissivemap_fragment', BURN);
  };
  mat.customProgramCacheKey = () => '|fire2';
  mat.onBeforeRender = () => { clock.value = performance.now() / 1000 % 3600; };
  const clone = mat.clone; mat.clone = function () { return hook(clone.call(this)); };      // three's clone drops the hooks
  return mat;
}
// Fire gives light, it does not stand in its way: burning meshes cast no shadow.
export function dressFire(root) { root?.traverse(m => { if (!m.isMesh) return; const l = Array.isArray(m.material) ? m.material : [m.material]; l.forEach(burn); if (l.some(x => x?.userData?.burns)) m.castShadow = false; }); return root; }
