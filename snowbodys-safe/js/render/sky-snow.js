// What the wind carries. Everything lives on the graphics card and is wrapped in boxes that travel with the camera:
//  - flakes: near ones big and out of focus, middle ones, far ones fine. All are blown by the same windAt as the snowballs,
//    so the way they lean is the way your throw will drift, and they stretch into streaks when a gust comes through
//  - spindrift: thin snakes of snow running over the ground downwind, and tall veils in a storm
import * as THREE from 'three';
import { atmo, ATMO_FN } from './sky-fog.js';

export const MAX_LAMPS = 6;
const LAMPS = /* glsl */`uniform vec4 uLampP[${MAX_LAMPS}]; uniform vec3 uLampC[${MAX_LAMPS}];
vec3 lampLight(vec3 p){ vec3 c = vec3(0.); for (int i = 0; i < ${MAX_LAMPS}; i++) { vec3 d = uLampP[i].xyz - p; float r2 = dot(d, d), R = uLampP[i].w, w = max(0., 1. - r2 * r2 / (R * R * R * R)); c += uLampC[i] * w * w / (r2 + .6); } return c; }`;

const FLAKE_V = /* glsl */`
precision highp float;
attribute vec3 position; attribute vec4 seed; uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition;
uniform vec4 uAtmo[7]; uniform vec3 uBlow, uCam, uVel, uCamVel, uSun, uAmb; uniform float uTime, uFall, uFallen, uSize, uPix, uShutter, uGlint, uStorm, uCrisp;
varying vec2 vQ; varying float vLen, vA, vSoft; varying vec3 vC;
${ATMO_FN}${LAMPS}
void main(){
  float kind = seed.w < .035 ? 0. : seed.w < .40 ? 1. : 2.;
  vec3 B = kind < .5 ? vec3(7., 5., 7.) : kind < 1.5 ? vec3(17., 11., 17.) : vec3(46., 24., 46.);
  float r = fract(seed.w * 173.3), r2 = fract(seed.w * 977.1), k = .75 + .5 * r;
  vec3 drift = uBlow * (.9 + .2 * r2); drift.y -= uFallen * k;
  float a = uTime * (.7 + r2) + r * 6.28; vec3 sway = vec3(sin(a), .3 * sin(a * 1.7), cos(a * .83)) * (.10 + .14 * r);
  vec3 rel = mod(seed.xyz * B + drift + sway - uCam, B) - B * .5; rel.y += B.y * .18;
  vec3 vel = uVel; vel.y -= uFall * k; vel += vec3(cos(a), 0., -sin(a) * .83) * .12;
  vec3 look = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * -1.;
  vec3 v0 = (viewMatrix * vec4(rel, 0.)).xyz, v1 = (viewMatrix * vec4(rel - (vel - uCamVel) * uShutter, 0.)).xyz;
  float z = max(-v0.z, .05), size = (kind < .5 ? .011 + .014 * r : .0062 + .006 * r) * uSize;
  float want = uPix * .62 * z, dim = 1.; if (size < want) { dim = size / want; dim = max(dim, .30); size = want; }
  vec2 s = v1.xy - v0.xy; float len = length(s); vec2 dir = len > 1e-5 ? s / len : vec2(1., 0.); len = min(len, .55 + z * .02);
  vec2 perp = vec2(-dir.y, dir.x);
  vQ = vec2(position.x * (1. + len / (2. * size)), position.y); vLen = len / (2. * size);
  vec3 p = vec3((v0.xy + v1.xy) * .5 + (dir * vQ.x + perp * position.y) * size, v0.z);
  // stretched light is spread thinner
  float thin = 1. / (1. + vLen * .42);
  vec3 e = abs(rel - vec3(0., B.y * .18, 0.)) / (B * .5); float edge = 1. - smoothstep(.80, 1., max(e.x, max(e.y, e.z)));
  vA = edge * dim * mix(thin, 1., .25) * (kind < .5 ? .17 * smoothstep(.55, 1.5, z) : kind < 1.5 ? .72 * smoothstep(.7, 2., z) : .85);
  vSoft = kind < .5 ? .62 : .95;
  vec3 at = rel + cameraPosition, d = normalize(rel); float m = max(dot(d, uAtmo[0].xyz), 0.);
  // backlit flakes burn like embers near the sun
  vC = uAmb + uSun * (.22 + .55 * m * m + 1.3 * pow(m, 22.)) * (1. - .8 * uStorm) + lampLight(at);
  float g = pow(max(0., sin(uTime * (5. + 9. * r) + r2 * 40.)), 26.) * uGlint; vC *= 1. + g * 3.5;
  vec2 seen = skSeen(rel, cameraPosition.y);
  vC = mix(vC, uAtmo[4].rgb * (1.22 + .45 * r2), uStorm * .85);
  vA *= seen.x * mix(1., sqrt(seen.y), .9);
  gl_Position = projectionMatrix * vec4(p, 1.);
  if (vA < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;
const FLAKE_F = /* glsl */`
precision highp float; varying vec2 vQ; varying float vLen, vA, vSoft; varying vec3 vC; out vec4 o;
void main(){ float d = length(vec2(max(abs(vQ.x) - vLen, 0.), vQ.y)); float a = smoothstep(1., 1. - vSoft, d); if (vSoft < .7) a *= .75 + .35 * smoothstep(.45, .85, d);
  a *= vA; if (a < .003) discard; o = vec4(vC, a); }`;

const DRIFT_V = /* glsl */`
precision highp float;
attribute vec3 position; attribute vec4 seed; uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition;
uniform vec4 uAtmo[7]; uniform vec3 uBlow, uCam, uSun, uAmb; uniform vec2 uDir; uniform float uTime, uDrift, uStorm, uWind; uniform highp sampler2D uHeight; uniform vec4 uArea;
varying vec2 vU; varying float vA, vS, vTall; varying vec3 vC, vRel; varying vec2 vP;
${ATMO_FN}${LAMPS}
float ground(vec2 p){ return texture2D(uHeight, clamp(p / uArea.xy + .5, .01, .99)).r; }
void main(){
  bool tall = seed.w < .16; vTall = tall ? 1. : 0.; float r = fract(seed.w * 91.7), r2 = fract(seed.w * 517.3);
  vec2 B = tall ? vec2(34.) : vec2(44., 52.), side = vec2(-uDir.y, uDir.x);
  vec2 c = mod(seed.xy * B + uBlow.xz * (tall ? .85 : .72 + .2 * r) - uCam.xz, B) - B * .5;
  vec2 e = abs(c) / (B * .5); float edge = 1. - smoothstep(.72, 1., max(e.x, e.y));
  float L = tall ? 5.5 + 4. * r : 2.6 + 3.8 * r + uWind * .22, W = tall ? 1. : .22 + .55 * r2 + .3 * uStorm;
  vec2 q = c + uCam.xz + uDir * position.x * L; vec3 p;
  if (tall) { p = vec3(q.x, ground(q) - .3 + (position.y * .5 + .5) * (3.2 + 2.6 * r2), q.y); p.xz += side * sin(position.x * 2.1 + r * 6. + uTime * .6) * .5; }
  else { q += side * (position.y * W + .35 * sin(position.x * 2.6 + r * 6.28 + uTime * (.8 + r))); p = vec3(q.x, ground(q) + .035 + .10 * r + .05 * sin(position.x * 4. + uTime * 2. + r * 9.), q.y); }
  vU = position.xy; vS = r * 17. + r2; vP = q; vRel = p - cameraPosition; float d = length(vRel);
  float life = smoothstep(-.35, .75, sin(uTime * (.35 + .4 * r2) + r * 6.28));                    // snakes come and go
  if (tall) { vec3 n = normalize(vec3(side.x, 0., side.y)); vA = uStorm * uStorm * .50 * abs(dot(normalize(vRel), n)) * smoothstep(2.5, 6., d) * edge * life; }
  else vA = uDrift * edge * life * smoothstep(.8, 2.6, d) * (.46 + .34 * r);
  vec2 seen = skSeen(vRel, cameraPosition.y); vA *= seen.x * mix(1., seen.y, .75);
  float m = max(dot(vRel / d, uAtmo[0].xyz), 0.);
  vC = mix(uAmb * .95 + uSun * (.13 + .5 * pow(m, 6.)) + lampLight(p) * .55, uAtmo[4].rgb * 1.10, uStorm * .8);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  if (vA < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;
const DRIFT_F = /* glsl */`
precision highp float; precision highp sampler3D; varying vec2 vU, vP; varying float vA, vS, vTall; varying vec3 vC, vRel; uniform sampler3D uNoise; uniform float uTime; out vec4 o;
void main(){
  float x = vU.x, y = vU.y; vec4 a = texture(uNoise, vec3(x * (vTall > .5 ? .22 : .30) - uTime * .22, y * (vTall > .5 ? .30 : .16), vS)), b = texture(uNoise, vec3(x * .75 - uTime * .55, y * .42, vS * 1.7));
  float body = (1. - x * x) * (vTall > .5 ? smoothstep(-1., -.6, y) * smoothstep(1., -.1, y) : pow(max(1. - y * y, 0.), 1.5));
  float s = smoothstep(.34, .86, a.g * .62 + b.g * .46) * (vTall > .5 ? 1. : .55 + .9 * smoothstep(.5, .8, b.b));
  float k = body * s * vA; if (k < .003) discard; o = vec4(vC, min(k, .8)); }`;

export function createSnowfall(engine, level, P, noise, rand) {
  const group = new THREE.Group(); group.name = 'snowfall';
  const MAXF = 21000, MAXD = 260;
  const quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);
  const seeds = n => { const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = rand(); return new THREE.InstancedBufferAttribute(a, 4); };
  const fg = new THREE.InstancedBufferGeometry(); fg.setAttribute('position', quad); fg.setIndex([0, 1, 2, 0, 2, 3]); fg.setAttribute('seed', seeds(MAXF));
  // ribbons: 12 pieces long so that they follow the ground
  const rp = [], ri = []; for (let i = 0; i <= 12; i++) { rp.push(i / 6 - 1, -1, 0, i / 6 - 1, 1, 0); if (i < 12) { const k = i * 2; ri.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  const dg = new THREE.InstancedBufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); dg.setIndex(ri); dg.setAttribute('seed', seeds(MAXD));

  // the ground as a small texture, drawn snow included
  const AW = 64, AL = 84, NX = 96, NZ = 128, hd = new Uint16Array(NX * NZ), half = THREE.DataUtils.toHalfFloat;
  for (let j = 0, k = 0; j < NZ; j++) for (let i = 0; i < NX; i++, k++) { const x = ((i + 0.5) / NX - 0.5) * AW, z = ((j + 0.5) / NZ - 0.5) * AL; let y = level.height ? level.height(x, z) : 0; if (level.snow && Math.abs(x) < level.size.w / 2 && Math.abs(z) < level.size.l / 2) y += level.snow(x, z) * 0.5; hd[k] = half(Number.isFinite(y) ? y : 0); }
  const htex = new THREE.DataTexture(hd, NX, NZ, THREE.RedFormat, THREE.HalfFloatType); htex.minFilter = htex.magFilter = THREE.LinearFilter; htex.needsUpdate = true;

  const V = () => new THREE.Vector3(), lampP = Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4(0, -999, 0, 1)), lampC = Array.from({ length: MAX_LAMPS }, V);
  const sh = { uAtmo: { value: atmo }, uBlow: { value: V() }, uCam: { value: V() }, uSun: { value: V() }, uAmb: { value: V() }, uTime: { value: 0 }, uStorm: { value: 0 }, uLampP: { value: lampP }, uLampC: { value: lampC } };
  const fu = { ...sh, uVel: { value: V() }, uCamVel: { value: V() }, uFall: { value: 1 }, uFallen: { value: 0 }, uSize: { value: P.snow.size }, uPix: { value: 0.001 }, uShutter: { value: 0.02 }, uGlint: { value: P.snow.glint } };
  const du = { ...sh, uDir: { value: new THREE.Vector2(1, 0) }, uDrift: { value: 0 }, uWind: { value: 0 }, uHeight: { value: htex }, uArea: { value: new THREE.Vector4(AW, AL, 0, 0) }, uNoise: { value: noise } };
  const raw = (vs, fs, uniforms, o = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: gl3(vs, true), fragmentShader: gl3(fs, false), uniforms, transparent: true, depthWrite: false, ...o });
  const flakes = new THREE.Mesh(fg, raw(FLAKE_V, FLAKE_F, fu, { side: THREE.DoubleSide })), drift = new THREE.Mesh(dg, raw(DRIFT_V, DRIFT_F, du, { side: THREE.DoubleSide }));
  flakes.name = 'flakes'; drift.name = 'spindrift'; flakes.renderOrder = 960; drift.renderOrder = 940;
  for (const m of [flakes, drift]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.raycast = () => {}; group.add(m); }

  // level lamps that are real lights also light the snow in the air; the brightest near the camera win
  const found = []; let look = 0; const wp = V();
  function lamps(cam, storm) {
    if (--look <= 0) { look = 90; found.length = 0; engine.scene.traverseVisible(o => { if ((o.isPointLight || o.isSpotLight) && o.intensity > 0) found.push(o); }); }
    let n = 0;
    if (found.length) {
      const near = found.map(l => { l.getWorldPosition(wp); return { l, x: wp.x, y: wp.y, z: wp.z, k: l.visible ? l.intensity / (20 + wp.distanceToSquared(cam)) : 0 }; }).sort((a, b) => b.k - a.k);
      for (const { l, x, y, z, k } of near) { if (n >= MAX_LAMPS || k <= 0) break; lampP[n].set(x, y, z, l.distance || 14); const s = l.intensity * 0.30 * (1 - storm * 0.4); lampC[n++].set(l.color.r * s, l.color.g * s, l.color.b * s); }
    }
    for (; n < MAX_LAMPS; n++) lampC[n].set(0, 0, 0);
  }

  const blow = sh.uBlow.value, last = V(), camV = fu.uCamVel.value; let fallen = 0, first = true;
  const smooth = { x: 0, z: 0 };
  return {
    group, flakes, drift,
    // wind: the true wind at the camera, metres a second
    update(dt, t, storm, camera, wind, sun, amb, density) {
      const cam = camera.getWorldPosition(sh.uCam.value);
      if (first) { last.copy(cam); first = false; }
      if (dt > 0) { camV.copy(cam).sub(last).divideScalar(dt); const s = camV.length(); if (s > 40) camV.set(0, 0, 0); else if (s > 9) camV.multiplyScalar(9 / s); }
      last.copy(cam);
      const k = 1 - Math.exp(-dt * 7); smooth.x += (wind.x - smooth.x) * k; smooth.z += (wind.z - smooth.z) * k;     // a flake answers a gust almost at once
      const sp = Math.hypot(smooth.x, smooth.z);
      blow.x += smooth.x * dt; blow.z += smooth.z * dt; blow.y += (wind.y || 0) * dt * 0.6;
      const fall = P.snow.fall * (1 + storm * 1.2) + 0.25; fallen += fall * dt;
      fu.uVel.value.set(smooth.x, (wind.y || 0) * 0.6, smooth.z); fu.uFall.value = fall; fu.uFallen.value = fallen; fu.uShutter.value = 0.010 + 0.016 * storm;
      fu.uSize.value = P.snow.size * (1 + storm * 0.55); fu.uPix.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(200, engine.size?.rh || 900);
      sh.uTime.value = t; sh.uStorm.value = storm; sh.uSun.value.copy(sun); sh.uAmb.value.copy(amb);
      fg.instanceCount = Math.min(MAXF, Math.round(14000 * density * (P.snow.amount * (1 - storm) + storm * 1.0)));
      if (sp > 0.05) du.uDir.value.set(smooth.x / sp, smooth.z / sp);
      du.uWind.value = sp; du.uDrift.value = Math.min(1.25, P.drift * Math.min(1, Math.max(0, sp - 0.6) / 4.5) + storm * 0.9);
      dg.instanceCount = Math.round(Math.min(MAXD, 170 * Math.min(1.5, 0.35 + density * 0.65)));
      drift.visible = du.uDrift.value > 0.02; lamps(cam, storm);
    },
    dispose() { fg.dispose(); dg.dispose(); htex.dispose(); flakes.material.dispose(); drift.material.dispose(); },
  };
}
const gl3 = (s, vert) => (vert ? s.replace(/\battribute\b/g, 'in').replace(/\bvarying\b/g, 'out') : s.replace(/\bvarying\b/g, 'in')).replace(/texture2D\(/g, 'texture(');
