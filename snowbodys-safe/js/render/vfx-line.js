// The centre line. While it is shut for good (warm-up, prep) a curtain of lit snow hangs over it, warm on the Ember side and cold on the Frost side.
// At the start of the fight it drops, from the middle outwards; a glimmer along the ground says "not yet". In the whiteout that goes too.
// Also here: the outline on the ground that shows where your wall would go.
import * as THREE from 'three';
import { airUniforms, PALETTE, rnd, span, clamp } from './vfx-core.js';

const HIGH = 3.1, LOW = .20, WAVE = 15;         // metres, metres, metres a second
const SHAPE = /* glsl */`
uniform float uT, uUp, uDrop, uLine, uHalf; uniform vec3 uWhite, uTeam0, uTeam1;
// how high the curtain still stands at x: free fall, starting later the further from the middle
float standing(float x){ float t = max(uDrop - abs(x) / ${WAVE.toFixed(1)}, 0.), h = ${HIGH.toFixed(1)} * uUp; h -= 5.6 * t * t; return max(h, ${LOW.toFixed(2)} * uLine); }`;
const VEIL_V = /* glsl */`
${SHAPE}
attribute float aY; varying vec3 vP; varying float vTop, vSide, vD;
#include <fog_pars_vertex>
void main(){ float top = standing(position.x), y = position.y * top; vP = vec3(position.x, y, position.z); vTop = top; vSide = position.z;
  float sway = .10 * sin(position.x * .8 + uT * .7) * position.y; vec3 w = vec3(position.x, aY + y, position.z * .16 + sway); vec4 mvPosition = viewMatrix * vec4(w, 1.); vD = -mvPosition.z; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const VEIL_F = /* glsl */`
uniform float uT, uHalf, uLine, uUp, uDrop; uniform vec3 uWhite, uTeam0, uTeam1; varying vec3 vP; varying float vTop, vSide, vD;
#include <fog_pars_fragment>
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h1(vec2(i, 3.)), h1(vec2(i + 1., 3.)), f); }
float fall(vec2 p, float size, float speed, float seed){ p.x += seed * 7.3 + .05 * sin(p.y * 2. + seed); p.y += uT * speed; vec2 g = p / size, i = floor(g); float r = h1(i + seed * 31.); vec2 o = vec2(h1(i + 5.3 + seed), h1(i + 9.1 + seed)) * .6 + .2, d = (fract(g) - o) * vec2(1., .55); return smoothstep(.17, .03, length(d)) * step(.62, r) * (.4 + r); }
void main(){
  if (vTop < .02) discard; float u = vP.y / vTop, x = vP.x + vSide * 1.7, w = max(fwidth(vP.x), .001);
  // folds in one colour and then the other, white where they meet, never mixed to purple
  float turn = smoothstep(.36, .64, n1(x * .34 + uT * .045 + vSide * 4.)), meet = 1. - abs(turn * 2. - 1.); vec3 hue = mix(uTeam0, uTeam1, turn); hue = mix(hue, vec3(1.), meet * .75);
  float folds = n1(x * .9 + uT * .16) * .6 + n1(x * 2.7 - uT * .23 + 9.) * .4, rays = mix(.5, n1(x * 9. + uT * .3), smoothstep(.16, .05, w)) * .6 + mix(.5, n1(x * 23. - uT * .4), smoothstep(.06, .02, w)) * .4;
  float tall = .45 + .75 * folds, body = pow(max(1. - u / tall, 0.), 1.25), foot = exp(-vP.y * 5.);
  float veil = body * (.13 + .62 * folds * rays) + foot * .16, far = smoothstep(.045, .012, w);
  float snow = fall(vP.xy, .15, .36, 1. + vSide) * far * (.2 + .8 * (1. - u));
  float low = clamp(1. - (vTop - ${LOW.toFixed(2)}) / .8, 0., 1.);                                                            // the line that stays
  veil = mix(veil, pow(1. - u, 1.8) * (.22 + .34 * n1(x * 1.4 - uT * .5)) * uLine, low); snow *= 1. - low * .7;
  float a = clamp(veil + snow * .6, 0., .8) * smoothstep(.25, 2.2, vD) * smoothstep(uHalf + .8, uHalf - .3, abs(vP.x)); if (a < .004) discard;
  vec3 c = mix(hue, vec3(1.), clamp(.10 + snow * .8 + rays * rays * .35 * body, 0., 1.)) * (1.05 + .45 * foot + .4 * rays * body) * (uWhite * .9 + .25);
  gl_FragColor = vec4(c, a);
  #include <fog_fragment>
  gl_FragColor.rgb *= a;
}`;
const FLAKE_V = /* glsl */`
${SHAPE}
attribute vec4 iS; uniform float uPx; uniform sampler2D uY; varying vec2 vQ; varying vec4 vC;
#include <fog_pars_vertex>
void main(){
  gl_Position = vec4(2., 2., 2., 1.); float x = (iS.x * 2. - 1.) * uHalf, r = iS.w, t = max(uDrop - abs(x) / ${WAVE.toFixed(1)}, 0.), speed = .34 + .3 * r;
  float y = (1. - fract(iS.y + uT * speed / ${HIGH.toFixed(1)})) * ${HIGH.toFixed(1)}, lit = 1.;
  if (uDrop > 0.) { float yy = y - 5.6 * t * t; if (yy < 0.) { if (r > .30 * uLine) return; y = ${LOW.toFixed(2)} * (.2 + 1.3 * fract(iS.y * 7. + uT * .3)); lit = .8 * sin(3.14 * fract(iS.y * 7. + uT * .3)); } else y = yy; }
  if (y > ${HIGH.toFixed(1)} * uUp) return;
  float z = (iS.z * 2. - 1.) * .34, a = uT * (.8 + r) + r * 40.; vec3 p = vec3(x + sin(a) * .07, texture2D(uY, vec2(iS.x, .5)).r + y, z + cos(a * .8) * .07);
  vec4 mvPosition = viewMatrix * vec4(p, 1.); float d = -mvPosition.z; if (d < .3) return; float size = .008 + .017 * r * r * r, least = uPx * d * 1.0, dim = 1.; if (size < least) { dim = max(size / least, .35); size = least; }
  vQ = position.xy; mvPosition.xy += position.xy * size; float glint = pow(max(0., sin(uT * (3. + 5. * r) + r * 90.)), 18.);
  vC = vec4(mix(mix(uTeam0, uTeam1, step(.5, fract(iS.w * 17.))), vec3(1.), .35 + .6 * r) * (uWhite * 1.05 + .35) * (1. + glint * 1.6), dim * lit * smoothstep(.3, 2., d) * smoothstep(${HIGH.toFixed(1)}, ${(HIGH * .7).toFixed(2)}, y)); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FLAKE_F = /* glsl */`
varying vec2 vQ; varying vec4 vC;
#include <fog_pars_fragment>
void main(){ float a = smoothstep(1., .25, length(vQ)) * vC.a; if (a < .01) discard; gl_FragColor = vec4(vC.rgb, a);
  #include <fog_fragment>
  gl_FragColor.rgb *= a; }`;
const GHOST_V = /* glsl */`varying vec2 vQ; varying vec2 vS;
#include <fog_pars_vertex>
void main(){ vQ = position.xz; vS = vec2(length(modelMatrix[0].xyz), length(modelMatrix[2].xyz)); vec4 mvPosition = modelViewMatrix * vec4(position, 1.); mvPosition.z += .03; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const GHOST_F = /* glsl */`varying vec2 vQ, vS; uniform vec3 uCol; uniform float uA, uT, uK;
#include <fog_pars_fragment>
void main(){ vec2 e = (.5 - abs(vQ)) * vS; float d = min(e.x, e.y), rim = smoothstep(.055, .03, d) * smoothstep(0., .012, d), run = vQ.x * vS.x + vQ.y * vS.y, dash = smoothstep(.30, .42, abs(fract(run * 3.2 - uT * .8) - .5) * 2.);
  float a = (rim * mix(dash, 1., step(vQ.x + .5, uK)) + .10) * uA; if (a < .01) discard; gl_FragColor = vec4(uCol, a);
  #include <fog_fragment>
  gl_FragColor.rgb *= a; }`;
const BLEND = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

export function createLine(engine, level, app) {
  const half = level.size.w / 2, ground = (x, z) => { const s = app?.stage?.snow; return s?.heightAt ? s.heightAt(x, z) : level.height(x, z); }, amount = clamp(engine.preset?.particles ?? 1, .3, 1.5);
  const white = { value: new THREE.Color(1, 1, 1) }, uni = { uT: { value: 0 }, uUp: { value: 0 }, uDrop: { value: 0 }, uLine: { value: 1 }, uHalf: { value: half }, uWhite: white, uTeam0: { value: PALETTE[1] }, uTeam1: { value: PALETTE[2] }, uPx: { value: .001 } };
  const N = 140, P = [], Y = [], I = []; for (const s of [-1, 1]) for (let i = 0; i <= N; i++) for (let j = 0; j <= 6; j++) { const x = (i / N * 2 - 1) * (half + .8); P.push(x, Math.pow(j / 6, 1.5), s); Y.push(ground(x, s * .16) - .02); }
  for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) { const a = s * (N + 1) * 7 + i * 7 + j, b = a + 7; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aY', new THREE.Float32BufferAttribute(Y, 1)); g.setIndex(I);
  const veil = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'vfx-veil', vertexShader: VEIL_V, fragmentShader: VEIL_F, uniforms: airUniforms(uni), fog: true, ...BLEND })); veil.renderOrder = 5;
  const row = new Float32Array(257); for (let i = 0; i < 257; i++) row[i] = ground((i / 256 * 2 - 1) * half, 0); const half16 = new Uint16Array(row.length); row.forEach((v, i) => { half16[i] = THREE.DataUtils.toHalfFloat(v); });
  const tex = new THREE.DataTexture(half16, 257, 1, THREE.RedFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const f = new THREE.InstancedBufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); f.setIndex([0, 1, 2, 0, 2, 3]); const count = Math.round(2400 * amount), S = new Float32Array(count * 4); for (let i = 0; i < S.length; i++) S[i] = rnd(); f.setAttribute('iS', new THREE.InstancedBufferAttribute(S, 4)); f.instanceCount = count;
  const flakes = new THREE.Mesh(f, new THREE.ShaderMaterial({ name: 'vfx-veil-flakes', vertexShader: FLAKE_V, fragmentShader: FLAKE_F, uniforms: airUniforms({ ...uni, uY: { value: tex } }), fog: true, ...BLEND })); flakes.renderOrder = 6;
  const gu = { uCol: { value: new THREE.Color() }, uA: { value: 0 }, uT: uni.uT, uK: { value: 0 } }, ghost = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ name: 'vfx-ghost', vertexShader: GHOST_V, fragmentShader: GHOST_F, uniforms: airUniforms(gu), fog: true, ...BLEND })); ghost.renderOrder = 5;
  for (const m of [veil, flakes]) { m.frustumCulled = false; m.matrixAutoUpdate = false; } for (const m of [veil, flakes, ghost]) m.raycast = () => { }; veil.name = 'line:veil'; flakes.name = 'line:flakes'; ghost.name = 'line:ghost';
  let was = '', open = 0, swept = -1, warm = 0;
  return {
    meshes: [veil, flakes, ghost],
    // spot: wallSpot() of the player on this machine while they build, or null
    ghost(spot, dt) {
      const u = gu.uA; u.value += ((spot ? .9 : 0) - u.value) * Math.min(1, dt * 12); ghost.visible = u.value > .01 || warm < 3; if (!spot) return;
      ghost.position.set(spot.x, ground(spot.x, spot.z) + .04, spot.z); ghost.rotation.y = spot.ry; ghost.scale.set(2.15, 1, .72); gu.uK.value = spot.ok ? spot.k : 0; const w = white.value, l = Math.max(w.r, w.g, w.b) * .7 + .2; if (spot.ok) gu.uCol.value.setRGB(.55 * l, 1.0 * l, .75 * l); else gu.uCol.value.setRGB(1.2 * l, .16 * l, .08 * l);
    },
    update(dt, a, fx) {
      warm++; const st = a?.state, ph = st?.phase || 'fight', shut = ph === 'warmup' || ph === 'prep'; uni.uT.value = (uni.uT.value + dt) % 3600; if (fx) white.value.copy(fx.white); uni.uPx.value = 2 * Math.tan(engine.camera.fov * Math.PI / 360) / (engine.size?.rh || 900);
      if (shut) { if (was && was !== 'warmup' && was !== 'prep') uni.uUp.value = 0; uni.uDrop.value = 0; uni.uLine.value = 1; uni.uUp.value = Math.min(1, uni.uUp.value + dt * 1.1); open = 0; swept = -1; }
      else {
        if ((was === 'prep' || was === 'warmup') && ph === 'fight') { uni.uUp.value = 1; uni.uDrop.value = 1e-4; swept = -1; }
        else if (uni.uDrop.value === 0) { uni.uUp.value = 0; uni.uDrop.value = 100; swept = 1e3; }                         // came in the middle: it has long been down
        const before = uni.uDrop.value; if (before < 100) uni.uDrop.value += dt;
        // where it reaches the ground, a wave of powder runs outwards
        if (fx && swept < half) { const reach = Math.min(half, (uni.uDrop.value - .62) * WAVE), step = .42 / fx.amount; if (swept < 0) swept = 0; for (; swept < reach; swept += step) for (const s of [-1, 1]) {
          const x = s * (swept + rnd() * step), y = ground(x, 0); for (const z of [-1, 1]) { fx.dust(x, y + .1, z * .12, s * span(.4, 1.8), span(.5, 1.7), z * span(.8, 2.8), span(1, 1.8), .16, span(.55, 1), 2.8, .4, .5, z < 0 ? 1 : 2, .55); fx.dust(x, y + .6 * rnd(), z * .1, s * span(0, 2), span(.6, 3), z * span(.2, 1.2), span(1, 2), .012, .018, 2, .6, .95, z < 0 ? 1 : 2, .4, 0, 3); }
          if (rnd() < .6) fx.lump(x, y + .08, 0, s * span(0, 2), span(1, 2.8), span(-2, 2), 1.3, span(.008, .022), .7); } }
        if (ph === 'fight') { open = 0; uni.uLine.value = 1; }
        else {
          if (!open && was === 'fight' && fx) for (let x = -half; x < half; x += .5 / fx.amount) { const y = ground(x, 0), z = rnd() < .5 ? -1 : 1; fx.dust(x, y + .1, 0, span(-.5, .5), span(1.4, 4), z * span(.4, 2), span(1.2, 2.2), .14, span(.5, .9), 2.4, .5, .48, z < 0 ? 1 : 2, .6, rnd() * .25); }
          open = 1; uni.uLine.value = Math.max(0, uni.uLine.value - dt * 1.6);
        }
      }
      was = ph; const on = uni.uUp.value > .01 && (shut || uni.uDrop.value < 3) || uni.uLine.value > .01; veil.visible = flakes.visible = on || warm < 3;
    },
    get state() { return { up: uni.uUp.value, drop: uni.uDrop.value, line: uni.uLine.value }; },
    dispose() { for (const m of [veil, flakes, ghost]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } tex.dispose(); },
  };
}
