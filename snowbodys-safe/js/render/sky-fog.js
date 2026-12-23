// One atmosphere for everything. Importing this file replaces three's fog shader chunks, so every material that takes
// fog (all built-in ones, and custom ones that include the fog chunks) fades into the very same sky the dome draws:
// warm towards the sun, cool away from it, thick in the valley, thin on the peaks, and white in a storm.
import * as THREE from 'three';

// Shared by reference with every material; sky.js writes it once a frame.
//  0 sun direction, on    1 horizon away from the sun, density    2 horizon towards the sun, height falloff
//  3 haze higher up, metres before any fog    4 storm colour, storm density    5 wind x z, time, storm 0..1    6 glow colour, glow width
export const atmo = new Float32Array(28);
export const setAtmo = (i, a, b, c, d) => { const k = i * 4; atmo[k] = a; atmo[k + 1] = b; atmo[k + 2] = c; atmo[k + 3] = d; };

// Shader functions, also used by the dome, the far land and the falling snow.
export const ATMO_FN = /* glsl */`
vec3 skHaze(vec3 d){
  float up = max(d.y, 0.), side = dot(normalize(d.xz + 1e-5), normalize(uAtmo[0].xz + 1e-5)) * .5 + .5;
  vec3 c = mix(uAtmo[1].rgb, uAtmo[2].rgb, side * side * (.4 + .6 * side));
  c = mix(c, uAtmo[3].rgb, smoothstep(0., .34, up));
  float m = max(dot(d, uAtmo[0].xyz), 0.);
  return c + uAtmo[6].rgb * pow(m, uAtmo[6].w);
}
vec3 skStorm(vec3 d){ return uAtmo[4].rgb * (1. + .10 * clamp(d.y * 2., -1., 1.)); }
// How much of a surface is still seen: x through the clear air, y through the storm.
vec2 skSeen(vec3 rel, float camY){
  float d = length(rel), k = uAtmo[2].w, h = clamp(k * rel.y, -8., 8.);
  float thick = exp(-k * clamp(camY, -20., 400.)) * (abs(h) > 1e-3 ? (1. - exp(-h)) / h : 1.);
  float a = exp(-uAtmo[1].w * max(d - uAtmo[3].w, 0.) * thick);
  float s = uAtmo[4].w * d;
  if (s > 1e-4) {      // the storm comes in curtains, blown along by the wind
    vec2 p = rel.xz * .11 - uAtmo[5].xy;
    s *= 1. + .26 * uAtmo[5].w * sin(p.x * 1.7 + 1.3 * sin(p.y * 1.1)) * sin(p.y * 1.3 + 1.7 * sin(p.x * .7 + rel.y * .2));
  }
  return vec2(a, exp(-s * s));
}
vec3 skFog(vec3 c, vec3 rel, float camY){
  vec3 d = rel / max(length(rel), 1e-4); vec2 t = skSeen(rel, camY);
  // lamps shine through: bright light fades more slowly than dull things
  float lamp = smoothstep(1.2, 5., max(c.r, max(c.g, c.b))); t = mix(t, sqrt(t), lamp);
  return mix(skStorm(d), mix(skHaze(d), c, t.x), t.y);
}`;

const C = THREE.ShaderChunk;
if (!C.fog_pars_fragment.includes('uAtmo')) {
  C.fog_pars_vertex = '#ifdef USE_FOG\n\tvarying float vFogDepth;\n\tvarying vec3 vFogRel;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n\tvFogDepth = - mvPosition.z;\n\tvFogRel = transpose( mat3( viewMatrix ) ) * mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogRel; uniform vec4 uAtmo[7];
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
${ATMO_FN}
#endif`;
  // Without a sky (a material that never got uAtmo, or a test page) this is three's own fog.
  C.fog_fragment = `#ifdef USE_FOG
if (uAtmo[0].w > .5) { gl_FragColor.rgb = skFog(gl_FragColor.rgb, vFogRel, cameraPosition.y); }
else {
#ifdef FOG_EXP2
float fogFactor = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
#else
float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
#endif
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor); }
#endif`;
  const u = { value: atmo };          // a typed array is copied by reference when three clones uniforms, so all share it
  THREE.UniformsLib.fog.uAtmo = u;
  for (const k in THREE.ShaderLib) if (THREE.ShaderLib[k].uniforms?.fogColor) THREE.ShaderLib[k].uniforms.uAtmo = { value: atmo };
}
