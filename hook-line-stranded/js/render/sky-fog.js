// Fog that takes the colour of the sky behind it. Replaces three's fog shader chunks for every material: distance haze
// (scene.fog, exp2) plus a low mist layer, coloured per direction from the real horizon. Owner: sky.
//
// The live values are plain Float32Arrays inside UniformsLib/ShaderLib: UniformsUtils.clone keeps non-three objects by
// reference, so one write reaches every compiled material. A custom ShaderMaterial with `fog: true` gets it by merging
// THREE.UniformsLib.fog (after sky.js has loaded) and including the usual fog chunks.
import * as THREE from 'three';

export const BINS = 12;
export const fogData = {
  lut: new Float32Array(BINS * 2 * 3),          // [horizon row, 8deg row] x angle from the sun azimuth
  a: new Float32Array([0, 1, 0, 0]),            // sun azimuth xz, on, sea-level mist density
  b: new Float32Array([1 / 6, 1, 0, 0]),        // 1 / mist height, max opacity
};
export const FOG_GLSL = /* glsl */`
uniform vec3 hlsFogLut[${BINS * 2}]; uniform vec4 hlsFogA, hlsFogB;
vec3 hlsHorizon(vec3 d){
  vec2 h = normalize(d.xz + 1e-5); float x = pow(acos(clamp(dot(h, hlsFogA.xy), -1.0, 1.0))/3.14159265, 0.6)*${BINS - 1}.0;
  int i = int(min(x, ${BINS - 2}.0)); float f = x - float(i);
  return mix(mix(hlsFogLut[i], hlsFogLut[i + 1], f), mix(hlsFogLut[i + ${BINS}], hlsFogLut[i + ${BINS + 1}], f), clamp(d.y*6.8, 0.0, 1.0));
}
float hlsMist(float camY, vec3 toP){ // optical depth of an exponential layer lying on the water
  float k = hlsFogB.x, y0 = max(camY, 0.0), dy = toP.y, l = length(toP), e = k*dy;
  float f = abs(e) > 1e-3 ? (1.0 - exp(-clamp(e, -60.0, 60.0)))/e : 1.0 - e*0.5;
  return hlsFogA.w*exp(-k*y0)*l*f;
}
`;
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vHlsFog;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = length(mvPosition.xyz);\n vHlsFog = transpose(mat3(viewMatrix))*mvPosition.xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor; varying float vFogDepth; varying vec3 vHlsFog;
 #ifdef FOG_EXP2
  uniform float fogDensity;
 #else
  uniform float fogNear; uniform float fogFar;
 #endif
 ${FOG_GLSL}
#endif`;
C.fog_fragment = `#ifdef USE_FOG
 #ifdef FOG_EXP2
  float fogOD = fogDensity*fogDensity*dot(vHlsFog, vHlsFog);
 #else
  float fogOD = -log(max(1e-4, 1.0 - smoothstep(fogNear, fogFar, length(vHlsFog))));
 #endif
 vec3 fogC = fogColor;
 if (hlsFogA.z > 0.5) {
  fogC = hlsHorizon(normalize(vHlsFog)); fogOD += hlsMist(cameraPosition.y, vHlsFog);
  #ifdef TONE_MAPPING
   fogC = toneMapping(fogC);
  #endif
  fogC = linearToOutputTexel(vec4(fogC, 1.0)).rgb;
 }
 gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, (1.0 - exp(-fogOD))*max(hlsFogB.y, 0.0));
#endif`;
const extra = { hlsFogLut: { value: fogData.lut }, hlsFogA: { value: fogData.a }, hlsFogB: { value: fogData.b } };
Object.assign(THREE.UniformsLib.fog, extra);
for (const s of Object.values(THREE.ShaderLib)) if (s.uniforms?.fogColor) for (const k in extra) s.uniforms[k] = { value: extra[k].value };
export const fogUniforms = extra;

export function setFogLut(probe, gain, sunAz) {
  // probe: 32 azimuths (u = az/2pi + 0.5, texel centres) x 4 elevations
  const at = (row, az, k) => {
    const x = ((az / (2 * Math.PI) + 0.5) * 32 - 0.5 + 64) % 32, i = Math.floor(x), f = x - i;
    return probe[(row * 32 + i % 32) * 3 + k] * (1 - f) + probe[(row * 32 + (i + 1) % 32) * 3 + k] * f;
  };
  for (let r = 0; r < 2; r++) for (let i = 0; i < BINS; i++) {
    const a = Math.PI * Math.pow(i / (BINS - 1), 1 / 0.6);
    for (let k = 0; k < 3; k++) fogData.lut[(r * BINS + i) * 3 + k] = (at(r, sunAz + a, k) + at(r, sunAz - a, k)) * 0.5 * gain;
  }
  fogData.a[0] = Math.sin(sunAz); fogData.a[1] = Math.cos(sunAz); fogData.a[2] = 1;
}
export function horizonColor(dir, out = new THREE.Color()) {
  const l = Math.hypot(dir.x, dir.z) || 1, c = (dir.x * fogData.a[0] + dir.z * fogData.a[1]) / l;
  const x = Math.pow(Math.acos(Math.max(-1, Math.min(1, c))) / Math.PI, 0.6) * (BINS - 1), i = Math.min(BINS - 2, Math.floor(x)), f = x - i, L = fogData.lut;
  return out.setRGB(...[0, 1, 2].map(k => L[i * 3 + k] * (1 - f) + L[i * 3 + 3 + k] * f));
}
