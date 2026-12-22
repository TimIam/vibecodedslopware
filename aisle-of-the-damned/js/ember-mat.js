// Two more things that burn, for the packs of the Ember Warehouse (tools/art/ember_kit.py paints them; flames are js/fire-mat.js).
//   'lava'  slag that is setting: the vertex paint is how hot it is there. White paint is molten, orange paint has a crust with
//           light in its cracks, dark red paint is nearly rock. The plates creep, slowly. Worked out per pixel, no texture.
//   'jet'   a gas flame under pressure: paint is its colour, 1 - alpha is how far along it we are. The mantle's faces look inward: the white cone in it always shows,
//           streaks running to the tip, which flickers away.
//   'smoke' a lock of smoke: paint is its colour (orange paint is still alight and lights itself), 1 - alpha is how far along it
//           we are. It billows as it streams back, and its rim and its last third come apart. A discard: nothing is sorted.
import { DoubleSide } from 'three';
const clock = { value: 0 };
const PARS = /* glsl */`
  varying vec3 vEmb; uniform float uEmbT;
  vec3 emH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float emN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(emH(i).x, emH(i + vec3(1, 0, 0)).x, f.x), mix(emH(i + vec3(0, 1, 0)).x, emH(i + vec3(1, 1, 0)).x, f.x), f.y),
      mix(mix(emH(i + vec3(0, 0, 1)).x, emH(i + vec3(1, 0, 1)).x, f.x), mix(emH(i + vec3(0, 1, 1)).x, emH(i + vec3(1, 1, 1)).x, f.x), f.y), f.z); }`;
const LAVA = /* glsl */`
  { float hot = clamp(dot(vColor.rgb, vec3(0.42, 0.72, 0.5)), 0.0, 1.0);                      // red 0.3, orange 0.6, yellow-white 1
    vec3 q = vEmb * 11.0; q += 0.55 * (vec3(emN(q * 0.6 + uEmbT * 0.05), emN(q * 0.6 + 9.0 - uEmbT * 0.06), emN(q * 0.6 + 21.0)) - 0.5) * 2.0;
    vec3 ci = floor(q), cf = q - ci; float d1 = 9.0, d2 = 9.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 o = vec3(float(x), float(y), float(z)), r = o + emH(ci + o) - cf; float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    float gap = sqrt(d2) - sqrt(d1), breath = 0.86 + 0.14 * sin(uEmbT * 1.7 + vEmb.x * 5.0 + vEmb.y * 4.0) + 0.12 * (emN(vEmb * 5.0 + uEmbT * 0.35) - 0.5);
    float wide = mix(0.07, 0.9, smoothstep(0.22, 0.95, hot)) * breath, melt = 1.0 - smoothstep(wide * 0.25, wide, gap);
    vec3 lit = vColor.rgb * mix(vec3(0.85, 0.20, 0.06), vec3(1.25, 1.22, 1.15), melt * melt);
    totalEmissiveRadiance += lit * mix(0.10 + 0.25 * hot, 1.0, melt) * breath;
    diffuseColor.rgb = mix(vec3(0.045, 0.034, 0.036), vec3(0.02), melt); }`;
const JET = /* glsl */`
  { float up = 0.0;
    #ifdef USE_COLOR_ALPHA
      up = 1.0 - vColor.a;
    #endif
    float face = abs(dot(normal, isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition)));
    float n = emN(vEmb * 26.0 - vec3(uEmbT * 9.0, uEmbT * 14.0, uEmbT * 8.0)), left = 1.1 - up * 0.95 + (n - 0.5) * 0.9 - (1.0 - face) * 0.55 * up;
    if (left < 0.0) discard;
    totalEmissiveRadiance += vColor.rgb * (0.75 + 0.55 * n);
    diffuseColor.rgb *= 0.05; }`;
const SMOKE = /* glsl */`
  { float up = 0.0;
    #ifdef USE_COLOR_ALPHA
      up = 1.0 - vColor.a;
    #endif
    float face = abs(dot(normal, isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition)));
    vec3 q = vEmb * 8.0 - vec3(0.0, uEmbT * 0.9, -uEmbT * 1.5); float n = emN(q) * 0.6 + emN(q * 2.3 + 5.0) * 0.4;
    float left = 0.98 - up * 0.82 + (n - 0.5) * 1.5 * smoothstep(0.0, 0.4, up) - (1.0 - face) * 1.05 * smoothstep(0.05, 0.6, up);
    if (left < 0.12) discard;
    float hot = smoothstep(0.03, 0.3, vColor.r - vColor.b), crease = smoothstep(0.42, 0.2, n) * smoothstep(0.75, 0.1, up);
    vec3 s = vEmb * vec3(26.0, 26.0, 7.0) - vec3(0.0, uEmbT * 1.2, -uEmbT * 2.6); float lick = emN(s) * 0.65 + emN(s * 2.1 + 4.0) * 0.35, burn = smoothstep(0.62 - hot * 0.42, 0.80 - hot * 0.34, lick);      // the fire runs up it in streaks, soot between them
    diffuseColor.rgb *= (0.5 + 1.0 * smoothstep(0.25, 0.75, n)) * (1.0 - 0.8 * hot);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.27, 0.27), 0.55 * smoothstep(0.42, 0.12, left) * up);
    totalEmissiveRadiance += vColor.rgb * mix(vec3(0.9, 0.5, 0.4), vec3(1.25), burn) * hot * (0.10 + 1.25 * burn) + vec3(0.85, 0.20, 0.03) * crease * 0.45; }`;
const SWAY = /* glsl */`
  #ifdef USE_COLOR_ALPHA
  { float up = 1.0 - color.a; up *= up; transformed += up * 0.07 * vec3(sin(uEmbT * 3.1 + position.z * 5.0 + position.x * 3.0), sin(uEmbT * 3.9 + position.z * 6.0), 0.0); }
  #endif`;
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
const KIND = { lava: LAVA, jet: JET, smoke: SMOKE };

function hook(mat, body, kind) {
  mat.onBeforeCompile = s => {
    s.uniforms.uEmbT = clock;
    s.vertexShader = after(after(s.vertexShader, 'common', 'varying vec3 vEmb; uniform float uEmbT;'), 'begin_vertex', 'vEmb = position;' + (kind === 'smoke' ? SWAY : ''));       // the rest pose: nothing swims
    s.fragmentShader = after(after(s.fragmentShader, 'common', PARS), 'emissivemap_fragment', body);
  };
  mat.customProgramCacheKey = () => '|ember-' + kind;
  mat.onBeforeRender = () => { clock.value = performance.now() / 1000 % 3600; };
  const clone = mat.clone; mat.clone = function () { return hook(clone.call(this), body, kind); };                           // three's clone drops the hooks
  return mat;
}
export function dressEmber(root) {
  root?.traverse(m => {
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const kind = /^(lava|jet|smoke)\b/.exec(mat?.name || '')?.[1];
      if (!kind || !mat.isMeshStandardMaterial || mat.userData.ember) continue;
      mat.userData.ember = kind; mat.emissive.setRGB(0, 0, 0); hook(mat, KIND[kind], kind); mat.needsUpdate = true;
      if (kind === 'jet') m.castShadow = false; else if (kind === 'smoke') mat.side = DoubleSide;
    }
  });
  return root;
}
