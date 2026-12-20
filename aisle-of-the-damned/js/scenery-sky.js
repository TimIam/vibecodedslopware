// The sky the world is lit by and reflects (round 3). The game camera is orthographic and looks down, so the sky
// itself is never on screen; what you see of it is what it does: polished metal, wet ground and water mirror it,
// and everything standing in shade is filled by it. Without it a plate hero in shadow had nothing to reflect
// and went flat blue-grey.
//   const sky = createSky(renderer);
//   sky.update(scene, { zenith, horizon, ground, sun, sunDir, clouds, night }, time)   -> scene.environment
// A tiny scene (a dome with a gradient, a sun, drifting cloud banks, the ground's bounce below) is prefiltered
// with PMREM whenever the light has moved enough (dusk, a new zone): a few milliseconds, at most every 1.5 s.
import * as THREE from 'three';

const VERT = /* glsl */`varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */`
precision highp float; varying vec3 vDir;
uniform vec3 uZenith, uHorizon, uGround, uSun, uSunDir; uniform float uClouds, uSeed;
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
  // below the horizon: the ground's own colour, bounced
  col = mix(col, uGround, smoothstep(0.0, 0.16, dn));
  gl_FragColor = vec4(col, 1.0);
}`;

export function createSky(renderer) {
  const scene = new THREE.Scene();
  const U = { uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uSun: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uClouds: { value: 0.5 }, uSeed: { value: 0 } };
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
      U.uZenith.value.copy(p.zenith); U.uHorizon.value.copy(p.horizon); U.uGround.value.copy(p.ground); U.uSun.value.copy(p.sun); U.uSunDir.value.copy(p.sunDir).normalize(); U.uClouds.value = p.clouds; U.uSeed.value = Math.floor(time / 90) * 1.7;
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
