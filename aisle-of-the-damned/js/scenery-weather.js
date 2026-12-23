// What is in the air of a zone: pollen, seeds, leaves, spores, embers, ash, fireflies, snow, rain. scenery-post.js owns
// the one instance and keeps it round the view; a zone's mood (scenery-themes.js) says what falls there:
//   weather: [[kind, colour, how many in the default view, when?], ...]
//     when: 'day' or 'night' (only then), 'shower' (comes and goes: about one minute in five), nothing = always
// Rules it keeps: one draw call a layer and at most three layers; sizes are metres, so a zoom changes nothing; it thins
// out over the hero (the middle of the view), so it never covers the fight; everything drifts through the world, not
// with the camera; matte bits take the light of the hour, glowing ones do not; with reduced motion there is a third of
// it, nearly still, and no rain streaks.
import * as THREE from 'three';

const calmMq = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const stillAir = () => !!calmMq?.matches;

// size m; vel m/s (x, up, z); sway m; h: from, to (m above the ground); alpha; glow: lights itself (additive); shape in the shader
const KINDS = {
  motes: { size: 0.075, vel: [0.10, 0.03, 0.06], sway: 0.5, h: [0.3, 5], alpha: 0.55, glow: 1.0, twinkle: 0.7, shape: 0 },
  pollen: { size: 0.085, vel: [0.22, 0.02, 0.12], sway: 0.8, h: [0.3, 4], alpha: 0.75, glow: 1.15, twinkle: 0.55, shape: 0 },
  seeds: { size: 0.16, vel: [0.75, -0.04, 0.3], sway: 0.6, h: [0.4, 5], alpha: 0.8, twinkle: 0.1, shape: 4 },
  leaves: { size: 0.24, vel: [0.9, -0.42, 0.4], sway: 0.9, h: [0, 8], alpha: 0.95, twinkle: 0, shape: 2 },
  petals: { size: 0.15, vel: [0.45, -0.30, 0.2], sway: 0.7, h: [0, 7], alpha: 0.95, twinkle: 0, shape: 2 },
  straw: { size: 0.20, vel: [1.3, -0.25, 0.55], sway: 0.6, h: [0, 5], alpha: 0.85, twinkle: 0, shape: 3 },
  dust: { size: 0.9, vel: [0.7, 0.01, 0.3], sway: 0.6, h: [0, 1.4], alpha: 0.10, twinkle: 0.4, shape: 0 },
  grit: { size: 0.05, vel: [1.4, 0.02, 0.6], sway: 0.4, h: [0.1, 3], alpha: 0.7, twinkle: 0.2, shape: 1 },
  spores: { size: 0.11, vel: [0.10, 0.16, 0.08], sway: 0.7, h: [0.1, 6], alpha: 0.85, glow: 1.5, twinkle: 0.5, shape: 0 },
  fireflies: { size: 0.24, vel: [0.12, 0, 0.12], sway: 1.6, h: [0.3, 2.6], alpha: 1, glow: 2.6, twinkle: 1, shape: 5 },
  embers: { size: 0.10, vel: [0.45, 0.75, 0.2], sway: 0.6, h: [0, 7], alpha: 1, glow: 3.2, twinkle: 0.8, shape: 5 },
  ash: { size: 0.10, vel: [0.35, -0.32, 0.2], sway: 0.7, h: [0, 8], alpha: 0.75, twinkle: 0, shape: 1 },
  snow: { size: 0.10, vel: [0.25, -0.85, 0.12], sway: 0.5, h: [0, 10], alpha: 0.9, twinkle: 0, shape: 1 },
  drift: { size: 0.075, vel: [3.2, -0.55, 1.4], sway: 0.3, h: [0, 4], alpha: 0.75, twinkle: 0.2, shape: 1 },      // snow the wind carries along the ground
  glints: { size: 0.17, vel: [0, 0, 0], sway: 0, h: [0.03, 0.09], alpha: 0.9, glow: 1.8, twinkle: 2, shape: 6 },      // frost, salt and glass winking
  rain: { size: 1.25, vel: [1.1, -11, 0.4], h: [0, 11], alpha: 0.42, streak: true },
  drizzle: { size: 0.75, vel: [0.7, -7, 0.25], h: [0, 9], alpha: 0.32, streak: true },
};

const WRAP = /* glsl */`
  attribute vec4 aSeed; uniform float uTime, uBase, uSway; uniform vec3 uCenter, uBox, uVel;
  vec3 place(){
    vec3 p = aSeed.xyz * uBox + uVel * uTime * (0.7 + aSeed.w * 0.6);
    p.x += sin(uTime * (0.35 + aSeed.w * 0.5) + aSeed.y * 40.0) * uSway; p.z += cos(uTime * (0.3 + aSeed.x * 0.5) + aSeed.z * 31.0) * uSway; p.y += sin(uTime * 0.6 + aSeed.w * 30.0) * uSway * 0.25;
    vec2 c = uCenter.xz - uBox.xz * 0.5; p.xz = mod(p.xz - c, uBox.xz) + c; p.y = mod(p.y, uBox.y);
    return p;
  }
  // a metre through a lens is so many times a metre from above (the view counts as 22 m high there: camrig.js); right in front of the eye there is nothing
  float lens(vec4 c){ return projectionMatrix[3][3] > 0.5 ? 1.0 : 11.0 * projectionMatrix[1][1] / max(0.4, c.w); }
  float close(vec4 c){ return projectionMatrix[3][3] > 0.5 ? 1.0 : smoothstep(0.5, 1.8, c.w) * (1.0 - smoothstep(26.0, 40.0, c.w)); }
  // thin over the middle of the view, where the hero is
  float clearOf(vec4 clip, vec2 aspect){ return close(clip) * mix(projectionMatrix[3][3] > 0.5 ? 0.25 : 0.6, 1.0, smoothstep(0.12, 0.55, length(clip.xy / clip.w * aspect))); }`;
const DOT_VERT = /* glsl */`${WRAP}
  uniform float uSize, uPx, uTwinkle; uniform vec2 uAspect; varying float vA; varying vec2 vR;
  void main(){
    vec3 p = place(); float s = aSeed.w * 0.75 + 0.6, top = uBox.y;
    float tw = uTwinkle > 1.5 ? pow(max(0.0, sin(uTime * (0.5 + aSeed.w) + aSeed.x * 60.0)), 14.0) : mix(1.0, 0.5 + 0.5 * sin(uTime * (0.8 + aSeed.w * 2.4) + aSeed.x * 60.0), uTwinkle);
    vA = tw * smoothstep(0.0, 0.10 * top, p.y + 0.004) * (1.0 - smoothstep(0.85 * top, top, p.y) * 0.999) * (0.55 + aSeed.w * 0.45);
    if (top < 0.5) vA = tw;
    p.y += uBase;
    float a = uTime * (0.6 + aSeed.x * 1.6) + aSeed.z * 6.28; vR = vec2(a, sin(uTime * (1.4 + aSeed.y) + aSeed.w * 20.0));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    vA *= clearOf(gl_Position, uAspect);
    float px = min(uSize * uPx * s * lens(gl_Position), 90.0); gl_PointSize = max(px, 1.6); vA *= min(1.0, px / 1.6);
  }`;
const DOT_FRAG = /* glsl */`
  precision highp float; uniform vec3 uColor; uniform float uAlpha; varying float vA; varying vec2 vR;
  void main(){
    vec2 q = (gl_PointCoord - 0.5) * 2.0; float d = length(q), a = 0.0; vec3 c = uColor;
    #if SHAPE == 0
      a = 1.0 - smoothstep(0.0, 1.0, d); a *= a;
    #elif SHAPE == 1
      a = 1.0 - smoothstep(0.35, 0.95, d);
    #elif SHAPE == 2
      float cs = cos(vR.x), sn = sin(vR.x); q = mat2(cs, -sn, sn, cs) * q; q.y /= max(0.25, abs(vR.y)) * 0.55;      // a leaf turning over as it falls
      float tip = abs(q.y) + q.x * q.x * 0.9; a = 1.0 - smoothstep(0.75, 0.95, tip); c *= 0.72 + 0.4 * step(0.0, vR.y * q.y) + 0.1 * vR.y; a *= step(abs(q.x), 0.95);
    #elif SHAPE == 3
      float cs = cos(vR.x), sn = sin(vR.x); q = mat2(cs, -sn, sn, cs) * q; a = (1.0 - smoothstep(0.06, 0.14, abs(q.y - q.x * q.x * 0.12))) * step(abs(q.x), 0.85);
    #elif SHAPE == 4
      float ang = atan(q.y, q.x) + vR.x * 0.3; a = (1.0 - smoothstep(0.10, 0.22, d)) + (0.35 + 0.35 * cos(ang * 9.0)) * (1.0 - smoothstep(0.35, 0.9, d));      // a seed on its parachute
    #elif SHAPE == 5
      a = (1.0 - smoothstep(0.08, 0.26, d)) + 0.22 * pow(max(0.0, 1.0 - d), 2.0);      // a hot point in a small glow
    #else
      vec2 k = abs(q); a = max(0.0, 1.0 - d) * (exp(-k.x * 14.0) + exp(-k.y * 14.0)) * 0.9;
    #endif
    gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * vA * uAlpha);
    if (gl_FragColor.a < 0.004) discard;
  }`;
const RAIN_VERT = /* glsl */`${WRAP}
  uniform float uSize, uPx, uLong; uniform vec2 uAspect; varying float vA; varying float vT;
  void main(){
    vec3 p = place(); p.y += uBase;
    vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.0), b = projectionMatrix * viewMatrix * vec4(p - normalize(uVel) * uSize * (0.6 + aSeed.w * 0.8), 1.0);
    vec2 dir = normalize((b.xy / b.w - a.xy / a.w) * uAspect), side = vec2(-dir.y, dir.x) / uAspect;
    vT = position.y; gl_Position = mix(a, b, position.y); gl_Position.xy += side * position.x * max(0.009 * uPx * lens(gl_Position), 0.6) / uLong * gl_Position.w;            // uLong: half the longer side of the view, in pixels
    vA = clearOf(a, uAspect) * smoothstep(0.0, 0.6, p.y - uBase) * (0.5 + aSeed.w * 0.5);
  }`;
const RAIN_FRAG = /* glsl */`precision highp float; uniform vec3 uColor; uniform float uAlpha; varying float vA, vT; void main(){ gl_FragColor = vec4(uColor, uAlpha * vA * (1.0 - vT) * smoothstep(0.0, 0.15, vT + 0.05)); }`;
// where the drops land: a small ring that opens and is gone
const SPLASH_VERT = /* glsl */`${WRAP}
  uniform vec2 uAspect; varying vec2 vQ; varying float vA;
  void main(){
    float t = uTime * (1.3 + aSeed.w * 0.5) + aSeed.y * 9.0, k = fract(t), n = floor(t);
    vec3 p = vec3(fract(aSeed.x + n * 0.37), 0.0, fract(aSeed.z + n * 0.61)) * uBox; vec2 c = uCenter.xz - uBox.xz * 0.5; p.xz = mod(p.xz - c, uBox.xz) + c;
    p.y = 0.05; p.xz += position.xy * (0.05 + 0.20 * k); vQ = position.xy; vA = (1.0 - k) * (1.0 - k);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const SPLASH_FRAG = /* glsl */`precision highp float; uniform vec3 uColor; uniform float uAlpha; varying vec2 vQ; varying float vA; void main(){ float d = length(vQ); float a = smoothstep(0.62, 0.8, d) * (1.0 - smoothstep(0.86, 1.0, d)); gl_FragColor = vec4(uColor, a * vA * uAlpha * 1.6); }`;

const REF = 34;                                                    // the side of the square of ground the default view needs, metres: the counts are for this
function seeds(n) { let s = 7; const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) { s = (s * 16807) % 2147483647; a[i] = s / 2147483647; } return a; }
function makeLayer(kind, color, count, when) {
  const K = KINDS[kind], max = Math.max(1, Math.ceil(count * 2)), parts = [];
  const shared = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(REF, K.h[1] - K.h[0], REF) }, uBase: { value: K.h[0] }, uVel: { value: new THREE.Vector3(...K.vel) }, uSway: { value: K.sway || 0 },
    uSize: { value: K.size }, uPx: { value: 60 }, uTwinkle: { value: K.twinkle || 0 }, uAspect: { value: new THREE.Vector2(1, 1) }, uLong: { value: 800 }, uColor: { value: new THREE.Color() }, uAlpha: { value: K.alpha } };
  const mat = (vertexShader, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms: shared, vertexShader, fragmentShader, defines, transparent: true, depthWrite: false, blending: K.glow ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide });
  const quads = (n, pos, vs, fs, share) => {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(n), 4));
    const m = new THREE.Mesh(g, mat(vs, fs)); m.userData.count = k => { g.instanceCount = Math.min(n, Math.round(k * share)); }; parts.push(m);
  };
  if (K.streak) {
    quads(max, [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], RAIN_VERT, RAIN_FRAG, 1);
    quads(Math.ceil(max * 0.4), [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], SPLASH_VERT, SPLASH_FRAG, 0.4);
  } else {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seeds(max), 4));
    const m = new THREE.Points(g, mat(DOT_VERT, DOT_FRAG, { SHAPE: K.shape })); m.userData.count = k => g.setDrawRange(0, Math.min(max, Math.round(k))); parts.push(m);
  }
  for (const m of parts) { m.frustumCulled = false; m.renderOrder = 8; m.name = 'air:' + kind; }
  return { K, kind, when, count, base: new THREE.Color(color), u: shared, parts, dispose() { for (const m of parts) { m.geometry.dispose(); m.material.dispose(); } } };
}

const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// a slow wander 0..1 that is the same for the same time: when a shower comes over
const wander = t => 0.5 + 0.28 * Math.sin(t * 0.0131 + 1.7) + 0.22 * Math.sin(t * 0.0307 + 4.1);
const light = new THREE.Color(), fill = new THREE.Color(0.30, 0.33, 0.42);

export function createWeather() {
  const group = new THREE.Group(); group.name = 'air';
  let layers = [], of = null;
  const w = {
    group, wet: 0,                                                  // wet 0..1: how hard it rains just now (the grade dims a little)
    // v: { focus, hw, hh: half the view in metres, px: pixels a metre, time, night, still, thin: share of the counts, off, sun }
    update(scene, mood, v) {
      const list = v.off ? null : mood?.weather || null;
      if (list !== of) { of = list; for (const l of layers) { group.remove(...l.parts); l.dispose(); } layers = (list || []).filter(l => KINDS[l[0]]).map(l => makeLayer(...l)); for (const l of layers) group.add(...l.parts); }
      w.wet = 0;
      group.visible = layers.length > 0; if (!layers.length) return;
      if (group.parent !== scene) scene.add(group);
      const span = Math.max(20, (v.hw + v.hh / 0.62) * 1.46), room = Math.min(2, (span / REF) ** 2), dark = Math.max(v.night, mood.night || 0);
      light.copy(fill); if (v.sun) light.r += v.sun.color.r * v.sun.intensity * 0.16, light.g += v.sun.color.g * v.sun.intensity * 0.16, light.b += v.sun.color.b * v.sun.intensity * 0.16;
      for (const l of layers) {
        const { K, u } = l, shower = l.when === 'shower' ? ease(0.72, 0.86, wander(v.time)) : 1;
        const g = shower * (l.when === 'day' ? 1 - ease(0.3, 0.8, dark) : l.when === 'night' ? ease(0.3, 0.8, dark) : 1);
        const on = g > 0.01 && !(v.still && K.streak);
        if (K.streak) w.wet = Math.max(w.wet, g);
        for (const m of l.parts) { m.visible = on; if (on) m.userData.count(l.count * room * v.thin * (v.still ? 0.35 : 1)); }
        if (!on) continue;
        u.uTime.value = v.still ? v.time * 0.12 : v.time; u.uCenter.value.copy(v.focus); u.uBox.value.x = u.uBox.value.z = span; u.uPx.value = v.px; u.uAlpha.value = K.alpha * g;
        const s = Math.max(v.hw, v.hh); u.uAspect.value.set(v.hw / s, v.hh / s); u.uLong.value = s * v.px;
        u.uColor.value.copy(l.base).multiplyScalar(K.glow || 1); if (!K.glow) u.uColor.value.multiply(light);
      }
    },
    dispose() { for (const l of layers) l.dispose(); layers = []; of = null; group.removeFromParent(); },
  };
  return w;
}
