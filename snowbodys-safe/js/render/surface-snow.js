// What snow looks like, in one place: the ground (render/snow.js), the snow caps on props (srf_snow), piled walls and balls
// all go through snowShade, so they read as one substance.
//
//   material.onBeforeCompile = sh => { ...your own vertex work...; snowShade(sh, { pos: 'vWorld', packed: 'vPress' }); };
//
// `shader` is a MeshStandardMaterial (or Physical) shader being compiled. The options are GLSL expressions, read in main():
//   pos      vec3, a position in metres that sticks to the snow (world position for the ground). Needed. Declare your own varying.
//   amount   0..1, how much of this pixel is snow (default 1.0): blend to ice, wood or road with it
//   packed   0..1, trodden or packed snow: bluer, smoother, less grain (default 0.0)
//   hollow   0..1, how open to the sky (default 1.0): footprints and furrows pass less
//   grain    true (default): also colour, fine bumps and roughness, laid flat along x and z. The incoming diffuse colour is
//            replaced by snow x tile. false: only the light (blue shade, glow, sparkle), over a colour already set
// It hooks these chunks, each still there for others to add to: common, color_fragment, roughnessmap_fragment,
// normal_fragment_maps, lights_physical_pars_fragment, aomap_fragment. It works with every light type and any
// shadow scheme, because it wraps RE_Direct, where the light has already been shadowed.
// Add snowKey to your customProgramCacheKey. The look is tuned here only: snowUniforms.
import * as THREE from 'three';
import { SURFACES, layerOf } from './surface-list.js';
import { tilesGLSL, tileUniforms, surfacesReady, GAIN } from './surface-store.js';

export const SNOW_ALBEDO = new THREE.Color(0.90, 0.925, 0.955);          // linear
export const snowUniforms = {
  uSnwA: { value: new THREE.Vector4(layerOf('snow'), 1 / SURFACES.snow.size[0], 1, 1) },   // layer, tiles a metre, bump, sparkle
  uSnwShade: { value: new THREE.Color(0.42, 0.68, 1.0) },                 // light that has travelled through snow
  uSnwAlb: { value: SNOW_ALBEDO },
};
export const setSnowSparkle = v => { snowUniforms.uSnwA.value.w = v; };
export const snowKey = '|snow1';

const PARS = tilesGLSL + /* glsl */`
  uniform vec4 uSnwA; uniform vec3 uSnwShade, uSnwAlb;
  float snwOn = 0.0, snwPack = 0.0, snwOpen = 1.0, snwM1 = 0.0, snwM2 = 0.0; vec3 snwF1 = vec3(0.0, 1.0, 0.0), snwF2 = vec3(0.0, 1.0, 0.0); vec4 snwT = vec4(0.0, 0.0, 0.9, 1.0);
  vec3 snwHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  // Crystals: space is cut in cells that stay two to four pixels wide at any distance; each holds one tiny mirror with a
  // direction of its own. Which ones catch a light depends on where the eye is, so they twinkle as the camera moves.
  void snwCrystals(vec3 P) {
    vec3 a = dFdx(P) * 1e3, b = dFdy(P) * 1e3; float l = log2(max(sqrt(length(a) * length(b)) * 0.0022, 0.0045)), f = floor(l), t = l - f;
    float c1 = exp2(f), c2 = c1 * 2.0; vec3 q1 = P / c1, q2 = P / c2, h1 = snwHash(floor(q1) + 7.0), h2 = snwHash(floor(q2) + 7.0);
    vec3 r1 = fract(q1) - 0.5 - (h1 - 0.5) * 0.3, r2 = fract(q2) - 0.5 - (h2 - 0.5) * 0.3;
    vec3 n = cross(a, b); n *= inversesqrt(max(dot(n, n), 1e-30)); r1 -= n * dot(r1, n); r2 -= n * dot(r2, n);       // measured along the surface, so flat ground gets as many as a slope
    snwM1 = (1.0 - smoothstep(0.02, 0.2, dot(r1, r1))) * (1.0 - t); snwM2 = (1.0 - smoothstep(0.02, 0.2, dot(r2, r2))) * t;
    float near = 1.0 / (1.0 + c1 * c1 * 900.0); snwM1 *= near * (0.4 + h1.y); snwM2 *= near * (0.4 + h2.y);                 // some bright, some faint, fewer to be seen far off
    snwF1 = normalize(h1 * 2.0 - 1.0 + 1e-4); snwF2 = normalize(h2 * 2.0 - 1.0 + 1e-4);
  }
  vec3 snwGlint(vec3 w) {
    float g1 = smoothstep(0.984, 0.9985, dot(snwF1, w)) * snwM1, g2 = smoothstep(0.984, 0.9985, dot(snwF2, w)) * snwM2;
    return (0.72 + 0.28 * snwF1.zxy) * g1 + (0.72 + 0.28 * snwF2.zxy) * g2;
  }`;
const DIRECT = /* glsl */`
  void snwDirect(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 Nc, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
    RE_Direct_Physical(L, P, N, V, Nc, material, reflectedLight);
    if (snwOn > 0.01) {
      float nl = dot(N, L.direction), w = clamp((nl + 0.4) / 1.4, 0.0, 1.0);
      vec3 body = L.color * material.diffuseContribution * RECIPROCAL_PI * snwOn;
      reflectedLight.directDiffuse += body * uSnwShade * max(w * w - max(nl, 0.0), 0.0) * 0.9;                 // light creeping past the edge of day
      float th = clamp(-dot(L.direction, V), 0.0, 1.0); th *= th;
      reflectedLight.directDiffuse += body * (0.35 + 0.65 * uSnwShade) * th * th * (1.0 - clamp(dot(N, V), 0.0, 1.0)) * 0.55;  // edges glow against the light
      if (uSnwA.w > 0.0) { vec3 H = normalize(L.direction + V); reflectedLight.directSpecular += L.color * snwGlint((vec4(H, 0.0) * viewMatrix).xyz) * (uSnwA.w * snwOn * snwOpen * (1.0 - 0.6 * snwPack) * 2.6 * smoothstep(-0.15, 0.25, nl)); }
    }
  }
  #undef RE_Direct
  #define RE_Direct snwDirect`;
const after = (src, chunk, add) => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`);
export function snowShade(shader, { pos, amount = '1.0', packed = '0.0', hollow = '1.0', grain = true } = {}) {
  if (!pos) throw Error('snowShade needs pos: a GLSL vec3 in metres');
  Object.assign(shader.uniforms, tileUniforms, snowUniforms); surfacesReady();
  let f = after(shader.fragmentShader, 'common', PARS);
  f = after(f, 'color_fragment', /* glsl */`
    snwOn = clamp(${amount}, 0.0, 1.0); snwPack = clamp(${packed}, 0.0, 1.0); snwOpen = clamp(${hollow}, 0.0, 1.0);
    { vec3 snwP = ${pos}; if (snwOn > 0.01) snwCrystals(snwP);
    ${grain ? /* glsl */`
      vec2 u1 = snwP.xz * uSnwA.y, u2 = vec2(u1.x * 0.8 - u1.y * 0.6, u1.x * 0.6 + u1.y * 0.8) * 0.27 + 0.31;      // twice, turned and larger, so no tile shows
      vec3 c = texture(uSrfC, vec3(u1, uSnwA.x)).rgb * ${GAIN}.0, d = texture(uSrfC, vec3(u2, uSnwA.x)).rgb * ${GAIN}.0;
      if (uSrfQ > 1.5) { vec4 n1 = texture(uSrfN, vec3(u1, uSnwA.x)), n2 = texture(uSrfN, vec3(u2, uSnwA.x)); vec2 b = n2.xy * 2.0 - 1.004;
        snwT = vec4((n1.xy * 2.0 - 1.004) + vec2(b.x * 0.8 + b.y * 0.6, b.y * 0.8 - b.x * 0.6) * 0.8, n1.z, n1.w * n2.w); }
      diffuseColor.rgb = mix(diffuseColor.rgb, uSnwAlb * c * d * mix(vec3(1.0), vec3(0.86, 0.92, 0.98), snwPack), snwOn); }` : '}'}`);
  if (grain) {
    f = after(f, 'roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, mix(snwT.z, 0.62, snwPack), snwOn);');
    f = after(f, 'normal_fragment_maps', 'normal = normalize(normal + (viewMatrix * vec4(snwT.x, 0.0, snwT.y, 0.0)).xyz * (uSnwA.z * snwOn * (1.0 - 0.55 * snwPack)));');
  }
  f = after(f, 'lights_physical_pars_fragment', DIRECT);
  // skylight goes in white and comes out blue; hollows go bluer, never grey
  f = after(f, 'aomap_fragment', /* glsl */`
    { float o = snwOpen * mix(1.0, snwT.w, 0.5); reflectedLight.indirectDiffuse *= mix(vec3(1.0), mix(uSnwShade * 0.62, vec3(0.91, 0.985, 1.09), o), snwOn); reflectedLight.indirectSpecular *= mix(1.0, o, snwOn); }`);
  shader.fragmentShader = f; return shader;
}
