// A physically based sky: single scattering through a real-sized atmosphere
// (Rayleigh for the blue, Mie for the haze around the sun, ozone for the deep
// blue of twilight), plus the moon with its real phase, a star field that turns
// with the earth, and a drifting cloud deck lit by whatever light is left.
//
// skyLight() is the same model in JS, used once a frame for the sun's color on
// the ground, the ambient light, the fog color and the camera's exposure.
import * as THREE from '../three.module.js';

export const EARTH_R = 6360e3, ATMOS_R = 6420e3;
const RAY = [5.8e-6, 13.5e-6, 33.1e-6], RAY_H = 8000;
const MIE = 21e-6, MIE_H = 1200, MIE_G = 0.76;
const OZONE = [0.65e-6, 1.881e-6, 0.085e-6];
export const SUN_I = 20;

const vert = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // always on the far plane
}`;

const frag = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform vec3 sunDir, moonDir;
uniform float camAlt, moonLit, moonPhaseAngle, starAngle, lat, time, cover, nightGlow;
uniform vec3 moonRight;
#define PI 3.14159265
const float Re = ${EARTH_R.toFixed(1)}, Ra = ${ATMOS_R.toFixed(1)};
const vec3 bR = vec3(${RAY.map(v => v.toExponential(3)).join(',')});
const vec3 bO = vec3(${OZONE.map(v => v.toExponential(3)).join(',')});
const float bM = ${MIE.toExponential(3)}, hR = ${RAY_H.toFixed(1)}, hM = ${MIE_H.toFixed(1)}, g = ${MIE_G};

vec2 sphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd), c = dot(ro, ro) - r * r, d = b * b - c;
  if (d < 0.0) return vec2(1e9, -1e9);
  d = sqrt(d); return vec2(-b - d, -b + d);
}
// light arriving at the eye along rd from a light in direction l
vec3 scatter(vec3 rd, vec3 l, float I) {
  vec3 ro = vec3(0.0, Re + camAlt, 0.0);
  vec2 a = sphere(ro, rd, Ra);
  float tEnd = a.y;
  vec2 e = sphere(ro, rd, Re);
  if (e.x > 0.0) tEnd = min(tEnd, e.x);
  float seg = tEnd / 16.0;
  float mu = dot(rd, l), mu2 = mu * mu;
  float pR = 3.0 / (16.0 * PI) * (1.0 + mu2);
  float pM = 3.0 / (8.0 * PI) * ((1.0 - g * g) * (1.0 + mu2)) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  vec3 sR = vec3(0.0), sM = vec3(0.0);
  float oR = 0.0, oM = 0.0;
  for (int i = 0; i < 16; i++) {
    vec3 p = ro + rd * (seg * (float(i) + 0.5));
    float h = length(p) - Re;
    float dR = exp(-h / hR) * seg, dM = exp(-h / hM) * seg;
    oR += dR; oM += dM;
    vec2 ls = sphere(p, l, Ra);
    float lseg = ls.y / 8.0, lR = 0.0, lM = 0.0;
    bool lit = true;
    for (int j = 0; j < 8; j++) {
      vec3 q = p + l * (lseg * (float(j) + 0.5));
      float hq = length(q) - Re;
      if (hq < 0.0) { lit = false; break; }
      lR += exp(-hq / hR) * lseg; lM += exp(-hq / hM) * lseg;
    }
    if (lit) {
      vec3 att = exp(-(bR * (oR + lR) + bM * 1.1 * (oM + lM) + bO * (oR + lR)));
      sR += dR * att; sM += dM * att;
    }
  }
  return I * (pR * bR * sR + pM * bM * sM);
}
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
vec3 rotX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }

void main() {
  vec3 rd = normalize(vDir);
  vec3 col = scatter(rd, sunDir, ${SUN_I.toFixed(1)});
  // moonlight: same sky, about 400 000 times dimmer than sunlight, scaled by phase
  float mI = ${SUN_I.toFixed(1)} * 2.5e-6 * moonLit;
  if (moonDir.y > -0.2) col += scatter(rd, moonDir, mI) * 60.0; // eye-adapted: the eye is far more sensitive at night
  col += vec3(0.0006, 0.0008, 0.0014) * nightGlow; // airglow and light pollution so night is never pure black

  vec3 ro = vec3(0.0, Re + camAlt, 0.0);
  bool ground = sphere(ro, rd, Re).x > 0.0;
  vec3 sunT = exp(-(bR * 8000.0 + bM * 1200.0) / max(sunDir.y + 0.15, 0.02) * 0.9);

  if (!ground) {
    // the view to space, dimmed by the air in front of it
    float airmass = 1.0 / max(rd.y + 0.08, 0.04);
    vec3 trans = exp(-(bR * 8000.0 + bM * 1200.0) * airmass * 0.9);
    // stars: rotate the view into the sky's frame (pole at latitude, turned by sidereal time)
    vec3 sd = rotY(rotX(rd, -(PI * 0.5 - lat)), starAngle);
    vec3 cell = floor(sd * 260.0);
    float h = hash(cell);
    if (h > 0.9965) {
      vec3 c = (cell + 0.5) / 260.0;
      float d = length(sd - normalize(c) * length(sd));
      float mag = pow((h - 0.9965) / 0.0035, 6.0);
      float tw = 0.75 + 0.25 * sin(time * 3.0 + h * 400.0);
      vec3 tint = mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.85, 1.0), fract(h * 91.0));
      col += tint * trans * mag * tw * 0.06 * smoothstep(0.0028, 0.0, d);
    }
    // the moon: a lit sphere with the sun on one side
    float md = acos(clamp(dot(rd, moonDir), -1.0, 1.0));
    float mr = 0.0046;
    if (md < mr * 1.02) {
      vec3 up = normalize(cross(moonRight, moonDir));
      vec2 uv = vec2(dot(rd - moonDir, moonRight), dot(rd - moonDir, up)) / mr;
      float z = sqrt(max(1.0 - dot(uv, uv), 0.0));
      vec3 n = normalize(uv.x * moonRight + uv.y * up - z * moonDir);
      float lit = clamp(dot(n, sunDir), 0.0, 1.0);
      float maria = 0.75 + 0.25 * fbm(uv * 3.0 + 4.0);
      float edge = smoothstep(1.0, 0.95, length(uv));
      col += vec3(1.0, 0.96, 0.9) * trans * lit * maria * edge * 0.9 + vec3(0.002) * edge;
    }
    // the sun's disk
    float sd2 = acos(clamp(dot(rd, sunDir), -1.0, 1.0));
    if (sd2 < 0.0047) {
      float limb = 1.0 - 0.6 * (1.0 - sqrt(1.0 - pow(sd2 / 0.0047, 2.0)));
      col += ${SUN_I.toFixed(1)} * 1500.0 * trans * limb;
    }
    // clouds: a thin deck 2 km up, drifting east
    float tC = (2000.0 - camAlt) / max(rd.y, 0.001);
    if (rd.y > 0.0 && tC > 0.0) {
      vec2 cp = (rd.xz * tC) / 2600.0 + vec2(time * 0.004, time * 0.0012);
      float n = fbm(cp) * 0.8 + fbm(cp * 3.7 + 9.0) * 0.35;
      float dens = smoothstep(1.0 - cover, 1.15 - cover * 0.6, n);
      // thick parts block more of the sun: darker bellies
      float thick = smoothstep(0.0, 0.6, n - (1.0 - cover));
      vec3 skyAmb = scatter(vec3(0.0, 1.0, 0.0), sunDir, ${SUN_I.toFixed(1)}) * 2.2 + vec3(0.0006, 0.0008, 0.0014) * nightGlow;
      skyAmb += scatter(vec3(0.0, 1.0, 0.0), moonDir, mI) * 60.0;
      float silver = pow(max(dot(rd, sunDir), 0.0), 8.0) * 2.0;
      vec3 sunLight = ${SUN_I.toFixed(1)} * 0.045 * sunT * max(sunDir.y + 0.08, 0.0) * 6.0;
      vec3 cc = skyAmb * (1.0 - 0.45 * thick) + sunLight * (1.0 - 0.7 * thick + silver);
      float fade = smoothstep(0.0, 0.12, rd.y) * exp(-tC / 60000.0);
      col = mix(col, cc, dens * fade);
    }
  } else {
    col += vec3(0.002, 0.003, 0.004) * max(sunDir.y + 0.1, 0.0);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, depthTest: true, toneMapped: true,
    uniforms: {
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, -1, 0) }, moonRight: { value: new THREE.Vector3(1, 0, 0) },
      camAlt: { value: 2 }, moonLit: { value: 0.5 }, moonPhaseAngle: { value: 0 }, starAngle: { value: 0 }, lat: { value: 0.7 },
      time: { value: 0 }, cover: { value: 0.45 }, nightGlow: { value: 1 },
    },
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), mat);
  mesh.scale.setScalar(1e5);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

// ── The same atmosphere in JS (fewer steps), for lighting the world ─────────
function sphere(ro, rd, r) {
  const b = ro[0] * rd[0] + ro[1] * rd[1] + ro[2] * rd[2], c = ro[0] ** 2 + ro[1] ** 2 + ro[2] ** 2 - r * r, d = b * b - c;
  if (d < 0) return [1e9, -1e9];
  const s = Math.sqrt(d); return [-b - s, -b + s];
}

// Optical depth from height h toward direction l; null when the earth is in the way.
function opticalDepth(p, l, steps = 6) {
  const t = sphere(p, l, ATMOS_R)[1], seg = t / steps; let r = 0, m = 0;
  for (let j = 0; j < steps; j++) {
    const s = seg * (j + 0.5), q = [p[0] + l[0] * s, p[1] + l[1] * s, p[2] + l[2] * s];
    const h = Math.hypot(q[0], q[1], q[2]) - EARTH_R;
    if (h < 0) return null;
    r += Math.exp(-h / RAY_H) * seg; m += Math.exp(-h / MIE_H) * seg;
  }
  return [r, m];
}

// Light reaching the ground from a light in direction l, per channel, relative to space.
export function transmittance(l, alt = 0) {
  const od = opticalDepth([0, EARTH_R + alt, 0], l, 12);
  if (!od) return [0, 0, 0];
  return [0, 1, 2].map(i => Math.exp(-(RAY[i] * od[0] + MIE * 1.1 * od[1] + OZONE[i] * od[0])));
}

// Sky radiance seen along rd (single scattering), same units as the shader.
export function skyLight(rd, l, I = SUN_I, alt = 0) {
  const ro = [0, EARTH_R + alt, 0];
  let tEnd = sphere(ro, rd, ATMOS_R)[1];
  const e = sphere(ro, rd, EARTH_R); if (e[0] > 0) tEnd = Math.min(tEnd, e[0]);
  const N = 10, seg = tEnd / N, mu = rd[0] * l[0] + rd[1] * l[1] + rd[2] * l[2], mu2 = mu * mu, g = MIE_G;
  const pR = 3 / (16 * Math.PI) * (1 + mu2);
  const pM = 3 / (8 * Math.PI) * ((1 - g * g) * (1 + mu2)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5));
  const sR = [0, 0, 0], sM = [0, 0, 0]; let oR = 0, oM = 0;
  for (let i = 0; i < N; i++) {
    const s = seg * (i + 0.5), p = [ro[0] + rd[0] * s, ro[1] + rd[1] * s, ro[2] + rd[2] * s];
    const h = Math.hypot(p[0], p[1], p[2]) - EARTH_R;
    const dR = Math.exp(-h / RAY_H) * seg, dM = Math.exp(-h / MIE_H) * seg;
    oR += dR; oM += dM;
    const od = opticalDepth(p, l);
    if (!od) continue;
    for (let c = 0; c < 3; c++) {
      const att = Math.exp(-(RAY[c] * (oR + od[0]) + MIE * 1.1 * (oM + od[1]) + OZONE[c] * (oR + od[0])));
      sR[c] += dR * att; sM[c] += dM * att;
    }
  }
  return [0, 1, 2].map(c => I * (pR * RAY[c] * sR[c] + pM * MIE * sM[c]));
}
