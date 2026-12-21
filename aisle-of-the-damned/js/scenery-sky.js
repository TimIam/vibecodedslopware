// The hours of the day, and the sky the world is lit by and reflects.
//   dayAt(phase)   what the hour does to the light (the table below). scenery.js runs the clock and applies it.
// The sky (round 3). The game camera is orthographic and looks down, so the sky
// itself is never on screen; what you see of it is what it does: polished metal, wet ground and water mirror it,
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
