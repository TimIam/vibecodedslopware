// The hours of the day, and the sky the world is lit by and reflects.
//   dayAt(phase)   what the hour does to the light (the table below). scenery.js runs the clock and applies it.
// The sky (round 3). From above the sky itself is never on screen (from the ground it is: createDome below); what you
// see of it there is what it does: polished metal, wet ground and water mirror it,
// and everything standing in shade is filled by it. Without it a plate hero in shadow had nothing to reflect
// and went flat blue-grey.
//   const sky = createSky(renderer);
//   sky.update(scene, { zenith, horizon, ground, sun, sunDir, clouds, night }, time)   -> scene.environment
// A tiny scene (a dome with a gradient, a sun, drifting cloud banks, the ground's bounce below) is prefiltered
// with PMREM whenever the light has moved enough (dusk, a new zone): a few milliseconds, at most every 1.5 s.
import * as THREE from 'three';
import { LEVELS } from './scenery-themes.js';

// phase 0..1: 0 morning, 0.3 noon, 0.5 the golden afternoon, 0.62 dusk, 0.8 night, 0.94 dawn. Each key: [phase, sun elevation
// factor, azimuth (deg), sun tint, sun gain, sky tint, sky gain, haze tint, night amount, dusk amount].
// The camera looks from the south-east (azimuth 45), so a sun near -50 comes from the left and models every roof and wall;
// it swings behind the scene toward evening: long shadows that fall to the front, and rims of light on everything.
// The sun and the moon change places while the gain is nothing.
const DAY = [
  [0.00, 0.60, -30, [1.0, 0.88, 0.72], 0.92, [0.94, 0.96, 1.0], 1.00, [1.0, 0.94, 0.90], 0, 0.15],
  [0.10, 0.84, -38, [1.0, 0.97, 0.90], 1.00, [1, 1, 1], 1.0, [1, 1, 1], 0, 0],
  [0.30, 1.00, -50, [1, 1, 1], 1.0, [1, 1, 1], 1.0, [1, 1, 1], 0, 0],
  [0.44, 0.84, -60, [1.0, 0.95, 0.84], 1.0, [1, 0.98, 1], 1.0, [1.0, 0.97, 0.92], 0, 0.05],
  [0.54, 0.60, -68, [1.0, 0.80, 0.54], 1.05, [0.94, 0.88, 1.0], 0.95, [1.0, 0.86, 0.70], 0.05, 0.5],
  [0.62, 0.42, -76, [1.0, 0.58, 0.32], 1.00, [0.80, 0.70, 0.98], 0.90, [0.96, 0.66, 0.54], 0.25, 1],
  [0.67, 0.30, -80, [1.0, 0.42, 0.30], 0.55, [0.66, 0.58, 0.96], 0.86, [0.66, 0.46, 0.60], 0.55, 0.9],
  [0.705, 0.24, -82, [0.9, 0.36, 0.40], 0.0, [0.48, 0.52, 0.94], 0.86, [0.36, 0.36, 0.62], 0.8, 0.4],
  [0.71, 0.80, -46, [0.56, 0.70, 1.0], 0.0, [0.47, 0.52, 0.94], 0.86, [0.35, 0.36, 0.62], 0.82, 0.38],
  [0.76, 0.92, -48, [0.46, 0.63, 1.0], 0.46, [0.34, 0.46, 0.96], 0.72, [0.22, 0.28, 0.50], 1, 0],
  [0.90, 0.88, -54, [0.46, 0.63, 1.0], 0.46, [0.34, 0.46, 0.96], 0.72, [0.22, 0.28, 0.50], 1, 0],
  [0.925, 0.60, -56, [0.60, 0.68, 1.0], 0.0, [0.50, 0.54, 0.94], 0.84, [0.40, 0.42, 0.64], 0.85, 0.3],
  [0.93, 0.26, -14, [1.0, 0.56, 0.46], 0.0, [0.52, 0.55, 0.94], 0.84, [0.42, 0.42, 0.64], 0.8, 0.35],
  [0.965, 0.42, -22, [1.0, 0.70, 0.50], 0.70, [0.80, 0.78, 0.98], 0.92, [0.88, 0.74, 0.74], 0.35, 0.8],
  [1.00, 0.60, -30, [1.0, 0.88, 0.72], 0.92, [0.94, 0.96, 1.0], 1.00, [1.0, 0.94, 0.90], 0, 0.15],
];
export const FIXED_DAY = [0, 1, -50, [1, 1, 1], 1, [1, 1, 1], 1, [1, 1, 1], 0, 0];      // a place where the clock does not run
const mix = (a, b, t) => a + (b - a) * t;
export function dayAt(p) {
  p = ((p % 1) + 1) % 1;
  let i = 0; while (i < DAY.length - 2 && DAY[i + 1][0] <= p) i++;
  const a = DAY[i], b = DAY[i + 1], t = (p - a[0]) / Math.max(1e-6, b[0] - a[0]), out = [p];
  for (let k = 1; k < a.length; k++) out.push(Array.isArray(a[k]) ? a[k].map((v, j) => mix(v, b[k][j], t)) : mix(a[k], b[k], t));
  return out;
}

const VERT = /* glsl */`varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */`
precision highp float; varying vec3 vDir;
uniform vec3 uZenith, uHorizon, uGround, uSun, uSunDir; uniform float uClouds, uSeed, uPanel;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec3 d = normalize(vDir);
  float up = clamp(d.y, 0.0, 1.0), dn = clamp(-d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(up, 0.55));
  // cloud banks: brighter than the sky where the sun is on them, a little grey below
  vec2 cp = d.xz / max(0.12, d.y + 0.25) * 1.6 + uSeed;
  float c = n(cp) * 0.55 + n(cp * 2.3 + 4.1) * 0.3 + n(cp * 5.1 + 9.2) * 0.15;
  float cl = smoothstep(0.5, 0.78, c) * uClouds * smoothstep(-0.02, 0.2, d.y);
  col = mix(col, mix(uHorizon, vec3(1.0), 0.55) * (0.85 + 0.5 * max(0.0, dot(d, uSunDir))), cl);
  // the sun: a hot disc and a wide glow round it
  float sd = max(0.0, dot(d, uSunDir));
  col += uSun * (pow(sd, 900.0) * 26.0 + pow(sd, 40.0) * 0.5 + pow(sd, 6.0) * 0.12) * (1.0 - cl * 0.7);
  // the open sky away from the sun: a broad soft panel, so metal in the shade has something pale to show
  float away = dot(normalize(d.xz + 1e-4), -normalize(uSunDir.xz + 1e-4)); float band = (up - 0.30) / 0.24;
  col += uHorizon * uPanel * exp(-band * band) * smoothstep(-0.35, 0.8, away);
  // below the horizon: the ground's own colour, bounced
  col = mix(col, uGround, smoothstep(0.0, 0.16, dn));
  gl_FragColor = vec4(col, 1.0);
}`;

// Underground: what the walls of a torch-lit hall give a polished thing to mirror (warm low, cool above).
const halls = new Map(), C = c => new THREE.Color(c);
export function hallSky(T) {
  if (!halls.has(T.key[0] + T.torch)) halls.set(T.key[0] + T.torch, { zenith: C(T.hemi[0]).multiplyScalar(0.34), horizon: C(T.torch).lerp(C(T.hemi[0]), 0.45).multiplyScalar(0.42), ground: C(T.hemi[1]).multiplyScalar(0.7), sun: C(T.key[0]).multiplyScalar(0.4), sunDir: new THREE.Vector3(-0.42, 0.85, 0.32), clouds: 0 });
  return halls.get(T.key[0] + T.torch);
}

// The light on the water (scenery-ground.js updateWater): as clear as a painted lake at noon whatever the sun and sky of the
// zone are set to, and following the hour. light: what falls on it, sun: what glints off it.
const wk = new THREE.Color(), wb = new THREE.Color(), wf = new THREE.Color(), white = new THREE.Color(1, 1, 1);
export function waterLit(T, day, light, sun) {
  const k = LEVELS.water, sharp = T.sun[1] / LEVELS.key, e = 1 / Math.max(0.5, T.exposure);            // the picture's own exposure is taken out again
  wf.set(T.hemi[0]).lerp(white, 0.84); wk.set(T.sun[0]).lerp(white, 0.62);
  wf.r *= day[5][0]; wf.g *= day[5][1]; wf.b *= day[5][2]; wk.r *= day[3][0]; wk.g *= day[3][1]; wk.b *= day[3][2];
  // and so is its white balance (scenery-post.js), or a warm sun would turn the lake a hard blue
  const m = T.tint[3], n = day[8], b = m?.key && !m.night ? (m.balance ?? LEVELS.balance) * (1 - n) : 0, eye = wb.set(T.sun[0]), g = 0.2126 * eye.r + 0.7152 * eye.g + 0.0722 * eye.b;
  for (const c of [wf, wk]) { c.r *= (eye.r / g) ** b * 1.12; c.g *= (eye.g / g) ** b; c.b *= (eye.b / g) ** b * (1 - 0.16 * n); }
  sun.copy(wk).multiplyScalar(1.5 * k * sharp * day[4] * e);
  light.copy(wf).multiplyScalar(0.58 * k * Math.min(1, 0.35 + 0.65 * sharp) * day[6] * e).add(wk.multiplyScalar(0.50 * k * sharp * day[4] * e));
}

// The sky you see from the ground (third and first person): a dome round the camera, behind everything. It takes the
// zone's own sky and haze colours, so the land goes into it without a seam; the sun, and at night the moon and the
// stars, stand where the light comes from; two layers of cloud drift over, lit from the sun's side.
const DOME = /* glsl */`
precision highp float; varying vec3 vDir;
uniform vec3 uZenith, uHorizon, uSun, uSunDir; uniform float uClouds, uNight, uDusk, uTime, uLift;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir); float up = max(d.y, 0.0), sd = dot(d, uSunDir), day = 1.0 - uNight, grain = length(fwidth(d)) * 46.0;
  // from the haze at the edge of the land to the open sky: quick at first, then slowly deeper
  vec3 col = mix(uHorizon, uZenith, 1.0 - exp(-up * 3.4)); col *= mix(1.0, uLift, smoothstep(0.0, 0.5, up));
  // round a low sun the haze itself takes fire
  float low = pow(max(0.0, sd), 5.0) * (1.0 - smoothstep(0.0, 0.42, up)); col += uSun * low * (0.05 + 0.16 * uDusk) * day;
  // stars: one in a few cells of a net over the sphere, each with its own size and beat
  if (uNight > 0.05 && d.y > 0.0) {
    vec3 a = abs(d); vec2 q = a.y > max(a.x, a.z) ? d.xz / a.y : a.x > a.z ? vec2(d.z, d.y) / a.x + 3.0 * sign(d.x) : vec2(d.x, d.y) / a.z + 7.0 * sign(d.z); q *= 46.0;
    vec2 c = floor(q); float r = h(c), s = h(c + 17.0); vec2 o = vec2(h(c + 5.0), h(c + 9.0)) * 0.7 + 0.15;
    float dd = length(q - c - o), sz = max(0.05 + 0.06 * s * s, grain * 0.7);
    float st = step(0.86, r) * (1.0 - smoothstep(sz * 0.35, sz, dd)) * (0.35 + s * s * 1.5) * (0.75 + 0.25 * sin(uTime * (1.0 + 3.0 * s) + r * 60.0));
    float band = exp(-pow(dot(d, normalize(vec3(0.5, 0.42, -0.62))) * 3.2, 2.0)) * (0.35 + 0.65 * fbm(d.xz * 5.0 + d.y * 3.0));      // the long pale road across the sky
    col += (mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.7), h(c + 31.0)) * st * 0.9 + vec3(0.20, 0.24, 0.36) * band * 0.16) * uNight * smoothstep(0.02, 0.3, up);
  }
  // clouds: a sheet overhead, thinner and smaller toward the edge, so they lie flat like real ones
  float cl = 0.0; vec3 cc = vec3(0.0);
  if (uClouds > 0.01 && d.y > 0.012) {
    vec2 p = d.xz / (d.y + 0.10) * 1.05 + vec2(uTime * 0.006, uTime * 0.0035);
    float warp = fbm(p * 0.6 + 11.0), f = fbm(p * 1.25 + warp * 0.9), cover = mix(0.70, 0.42, uClouds);
    cl = smoothstep(cover, cover + 0.26, f);
    vec2 to = normalize(uSunDir.xz + 1e-4) * 0.13; float thick = f - fbm((p + to) * 1.25 + warp * 0.9);      // the side turned to the sun
    float lit = clamp(0.62 + thick * 3.2 - cl * 0.18, 0.0, 1.15), rim = pow(max(0.0, sd), 12.0) * (1.0 - cl) * 1.4;
    vec3 white = mix(uHorizon * 1.12 + 0.10 * day, uSun * 0.24 + uHorizon * 0.55, 0.55 * day), shade = mix(uZenith, uHorizon, 0.62) * 0.86;
    cc = mix(shade, white, lit) + uSun * rim * 0.10; cc = mix(cc, uHorizon, exp(-up * 9.0));
    cl *= smoothstep(0.012, 0.16, d.y) * mix(0.94, 0.62, uNight);
  }
  // the sun: a disc with a glare round it; the moon: a pale one, with seas
  vec3 orb = vec3(0.0);
  if (uNight < 0.9) { float k = 1.0 - uNight; orb += uSun * (smoothstep(0.99925, 0.99965, sd) * 3.2 + pow(max(0.0, sd), 420.0) * 0.55 + pow(max(0.0, sd), 28.0) * 0.07) * k; }
  if (uNight > 0.1) {
    vec3 x = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0))), y = cross(x, uSunDir); vec2 q = vec2(dot(d, x), dot(d, y)) / 0.036; float r = length(q);
    if (sd > 0.0) { float disc = 1.0 - smoothstep(0.94, 1.0, r), sea = smoothstep(0.42, 0.66, fbm(q * 1.5 + 4.0)); vec3 face = vec3(0.86, 0.92, 1.0) * (1.05 - 0.42 * sea) * (0.72 + 0.28 * sqrt(max(0.0, 1.0 - r * r)));
      col = mix(col, face * 1.15, disc * uNight * (1.0 - cl * 0.8)); orb += vec3(0.32, 0.42, 0.66) * (exp(-max(0.0, r - 1.0) * 0.9) * 0.30 + exp(-r * 0.16) * 0.12) * uNight * (1.0 - disc); }
  }
  col = mix(col, cc, cl) + orb * (1.0 - cl * 0.82);
  col = mix(uHorizon, col, smoothstep(-0.01, 0.10, d.y));
  gl_FragColor = vec4(col, 1.0);
}`;
export function createDome() {
  const U = { uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uClouds: { value: 0.5 }, uNight: { value: 0 }, uDusk: { value: 0 }, uTime: { value: 0 }, uLift: { value: 1 } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms: U, fragmentShader: DOME, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position * 10.0, 1.0); gl_Position = p.xyww; }` }));      // round the eye wherever it goes, and behind all else
  m.frustumCulled = false; m.renderOrder = 50; m.name = 'sky'; m.visible = false; m.raycast = () => {}; m.matrixAutoUpdate = false;
  return { mesh: m, set(p) { U.uZenith.value.copy(p.zenith); U.uHorizon.value.copy(p.horizon); U.uSun.value.copy(p.sun); U.uSunDir.value.copy(p.sunDir).normalize(); U.uClouds.value = p.clouds; U.uNight.value = p.night; U.uDusk.value = p.dusk; U.uTime.value = p.time; U.uLift.value = p.lift ?? 1; } };
}

export function createSky(renderer) {
  const scene = new THREE.Scene();
  const U = { uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uSun: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uClouds: { value: 0.5 }, uSeed: { value: 0 }, uPanel: { value: LEVELS.skyPanel } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U, side: THREE.BackSide, depthWrite: false }));
  scene.add(dome);
  let pmrem = null, rt = null, key = '', last = -1e9;
  const q = (c, k = 24) => Math.round(c.r * k) + ',' + Math.round(c.g * k) + ',' + Math.round(c.b * k);
  return {
    get texture() { return rt ? rt.texture : null; },
    // p: { zenith, horizon, ground, sun (THREE.Color, radiance), sunDir (Vector3), clouds 0..1 }
    update(target, p, time, force = false) {
      const k = q(p.zenith) + '|' + q(p.horizon) + '|' + q(p.ground) + '|' + q(p.sun, 8) + '|' + Math.round(p.sunDir.x * 10) + ',' + Math.round(p.sunDir.y * 10) + ',' + Math.round(p.sunDir.z * 10) + '|' + Math.round(p.clouds * 10);
      if (k === key || (!force && time - last < 1.5 && rt)) { if (rt && target.environment !== rt.texture) target.environment = rt.texture; return false; }
      key = k; last = time;
      U.uZenith.value.copy(p.zenith).multiplyScalar(LEVELS.sky); U.uHorizon.value.copy(p.horizon).multiplyScalar(LEVELS.sky); U.uGround.value.copy(p.ground).multiplyScalar(LEVELS.sky); U.uSun.value.copy(p.sun); U.uSunDir.value.copy(p.sunDir).normalize(); U.uClouds.value = 0.45; U.uSeed.value = Math.floor(time / 90) * 1.7;
      pmrem ||= new THREE.PMREMGenerator(renderer);
      const next = pmrem.fromScene(scene, 0, 0.1, 50, { size: 64 });
      target.environment = next.texture;
      rt?.dispose(); rt = next;
      return true;
    },
    off(target) { target.environment = null; },
    dispose() { rt?.dispose(); pmrem?.dispose(); rt = null; pmrem = null; key = ''; },
  };
}
