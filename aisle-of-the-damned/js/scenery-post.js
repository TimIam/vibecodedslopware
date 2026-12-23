// The frame pipeline: the scene renders in linear HDR to a multisampled target with its depth kept; from that depth a
// half-size "air" pass works out what the light does between things (shade where things meet, cloud shadows, mist that
// lies on the ground, shafts of sun through leaves); real lights bloom through a small mip chain; one final pass puts
// it together, tone maps it and grades it to the zone's mood.
// (three's postprocessing addons are not vendored, so this is a compact pipeline of its own.)
//
//   post.render(scene, camera, p)     p: { exposure, sat, contrast, vignette, bloom, threshold, aces, tint, night }
//     p.tint is [r, g, b, mood]: the fourth entry is the zone's mood from scenery-themes.js (what the light, the air
//     and the weather do there). Without one (the shop, which has its own lights) only the contact shade is added and
//     the grade is the plain one. p.aces 0 turns the tone map off. p.night 0..1 (optional) is how dark the hour is.
//   post.samples, bloomOn, taps, thin, soft     set by the graphics settings (scenery.js applyQuality): multisampling,
//                                     bloom, looks a pixel for the contact shade (0: mist and light shafts only), the
//                                     share of the weather, and no air at all (the 'soft' tier).
// A pixel's place in the world is a straight sum of the camera's axes, from above and through a lens alike: no matrix inverse
// is needed (uLens x: near, y: far of a perspective camera, 0 from above; its uHalf is what it sees at one metre).
import * as THREE from 'three';
import { LEVELS } from './scenery-themes.js';
import { createWeather, stillAir } from './scenery-weather.js';
import { uTime } from './scenery-scatter.js';

const VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const DOWN = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThreshold; uniform float uFirst;
vec3 pre(vec3 c){ if (uFirst < 0.5) return c; float b = max(c.r, max(c.g, c.b)); float k = b - uThreshold; k = k > 0.0 ? k * k / (k + 0.6) : 0.0; return c * (min(k, 5.0) / max(b, 1e-4)); }
void main(){
  vec2 t = uTexel;
  vec3 a = pre(texture2D(tMap, vUv + t * vec2(-1.0, -1.0)).rgb), b = pre(texture2D(tMap, vUv + t * vec2(1.0, -1.0)).rgb);
  vec3 c = pre(texture2D(tMap, vUv + t * vec2(-1.0, 1.0)).rgb), d = pre(texture2D(tMap, vUv + t * vec2(1.0, 1.0)).rgb);
  vec3 e = pre(texture2D(tMap, vUv).rgb);
  gl_FragColor = vec4(min((a + b + c + d) * 0.2 + e * 0.2, vec3(24.0)), 1.0);
}`;
const UP = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;
void main(){
  vec2 t = uTexel; vec3 s = vec3(0.0);
  s += texture2D(tMap, vUv + t * vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + t * vec2(1.0, -1.0)).rgb;
  s += texture2D(tMap, vUv + t * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + t * vec2(1.0, 1.0)).rgb;
  s += 2.0 * (texture2D(tMap, vUv + t * vec2(-1.0, 0.0)).rgb + texture2D(tMap, vUv + t * vec2(1.0, 0.0)).rgb + texture2D(tMap, vUv + t * vec2(0.0, -1.0)).rgb + texture2D(tMap, vUv + t * vec2(0.0, 1.0)).rgb);
  s += 4.0 * texture2D(tMap, vUv).rgb;
  gl_FragColor = vec4(s / 16.0, 1.0);
}`;

// r: how open the corner is (1 = open), g: cloud shadow, b: shafts of light, a: mist
const AIR = /* glsl */`
precision highp float; varying vec2 vUv; uniform highp sampler2D tDepth;
uniform vec2 uHalf, uTexel; uniform float uNear, uSpan, uTime, uMistH, uSeed; uniform vec3 uOrigin, uRight, uUp, uFwd, uSunDir; uniform vec4 uAmt;   // uAmt: shade, clouds, shafts, mist
uniform float uReach;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
uniform vec2 uLens;
float far(vec2 uv){ float z = texture2D(tDepth, uv).x; return uLens.y > 0.0 ? uLens.x * uLens.y / (uLens.y - z * (uLens.y - uLens.x)) - uLens.x : z * uSpan; }
float wide(float d){ return uLens.y > 0.0 ? d + uNear : 1.0; }                // metres to a unit of uHalf at this depth
vec3 place(vec2 uv){ float d = far(uv); return vec3((uv * 2.0 - 1.0) * uHalf * wide(d), d); }      // right, up, away
void main(){
  vec3 Q = place(vUv); float d = Q.z, there = 1.0, solid = 1.0; vec2 s = Q.xy;
  vec3 W = uOrigin + uRight * s.x + uUp * s.y + uFwd * (d + uNear), ray = uLens.y > 0.0 ? normalize(uRight * s.x + uUp * s.y + uFwd * (d + uNear)) : uFwd;
  if (uLens.y > 0.0) { there = 1.0 - smoothstep(45.0, 120.0, d); solid = 1.0 - smoothstep(30.0, 60.0, d); }      // the sky has no shade in it, and the distance belongs to the haze
  float open = 1.0;
  #if TAPS > 0
  if (uAmt.x > 0.0) {
    // which way the surface faces, from the depths either side (the nearer pair, so an edge does not bend it)
    vec3 dl = Q - place(vUv - vec2(uTexel.x, 0.0)), dr = place(vUv + vec2(uTexel.x, 0.0)) - Q, db = Q - place(vUv - vec2(0.0, uTexel.y)), dt = place(vUv + vec2(0.0, uTexel.y)) - Q;
    vec3 N = normalize(cross(abs(db.z) < abs(dt.z) ? db : dt, abs(dl.z) < abs(dr.z) ? dl : dr));                 // screen right, screen up, away from the eye
    float size = uLens.y > 0.0 ? max(1.0, d / 14.0) : 1.0, reach = uReach * min(size, 1.0 + d * 0.02), slack = 0.035 * size;      // far off a pixel is wide: the grain of the depth must not count as a corner
    float a0 = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0;
    for (int i = 0; i < TAPS; i++) {
      float k = (float(i) + 0.6) / float(TAPS), a = a0 + float(i) * 2.399963, r = reach * k * k + 0.03 * size;
      vec2 o = vec2(cos(a), sin(a)) * r; vec3 v = uLens.y > 0.0 ? place(vUv + o / (uHalf * 2.0 * wide(d))) - Q : vec3(o, far(vUv + o / (uHalf * 2.0)) - d);
      float vv = dot(v, v);
      sum += max(0.0, dot(v, N) - slack) / (vv + 0.02 * size) * (1.0 - smoothstep(reach, reach * 2.2, -v.z)) * r;
    }
    open = mix(1.0, clamp(1.0 - sum * uAmt.x * 1.35 / float(TAPS), 0.0, 1.0), solid);
  }
  #endif
  // cloud shadows drift over whatever is there: the roof and the square under it
  float cloud = 0.0;
  if (uAmt.y > 0.0) { vec2 p = (W.xz - uSunDir.xz / max(0.3, uSunDir.y) * W.y) * 0.03 + vec2(uTime * 0.017, uTime * 0.010); cloud = smoothstep(0.47, 0.70, n(p) * 0.65 + n(p * 2.7 + 3.7) * 0.35) * uAmt.y; }
  // mist: thickest on the ground, in slow banks; whatever stands up stands out of it
  float mist = 0.0;
  if (uAmt.w > 0.0) { vec2 p = W.xz * 0.085 + vec2(uTime * 0.03, -uTime * 0.02); float b = n(p) * 0.62 + n(p * 2.6 + vec2(uTime * 0.035, 5.0)) * 0.38; mist = exp(-max(0.0, W.y + 0.25) / uMistH) * (0.22 + 0.78 * smoothstep(0.30, 0.72, b)) * uAmt.w; }
  // shafts: walk up the line of sight through the canopy's shadow; where the sun gets through, the air is lit
  float shaft = 0.0;
  if (uAmt.z > 0.0) {
    vec2 lean = uSunDir.xz / max(0.35, uSunDir.y); vec3 up = -ray / max(0.2, -ray.y);
    float y0 = clamp(W.y, 0.0, 6.0), jit = fract(52.9829189 * fract(dot(gl_FragCoord.yx, vec2(0.06711056, 0.00583715))));
    for (int i = 0; i < 5; i++) {
      float y = y0 + (float(i) + jit) * 1.35; vec3 P = W + up * (y - W.y); vec2 g = P.xz - lean * y;
      float hole = n(g * 0.42 + uSeed) * 0.7 + n(g * 1.15 + 7.3) * 0.3;
      shaft += smoothstep(0.60, 0.80, hole) * (1.0 - y / 9.0);
    }
    shaft *= 0.2 * (uLens.y > 0.0 ? there * smoothstep(0.05, 0.4, -ray.y) : 1.0) * uAmt.z * (0.75 + 0.25 * n(W.xz * 0.2 + uTime * 0.06));
  }
  gl_FragColor = vec4(open, cloud * there, shaft, mist * (uLens.y > 0.0 ? there * smoothstep(1.0, 9.0, d) : 1.0));
}`;
// a 4 x 4 box that does not cross edges: it takes the grain of the pass above out again
const SOFTEN = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tMap; uniform highp sampler2D tDepth; uniform vec2 uTexel, uLens; uniform float uSpan;
float far(vec2 uv){ float z = texture2D(tDepth, uv).x; return uLens.y > 0.0 ? uLens.x * uLens.y / (uLens.y - z * (uLens.y - uLens.x)) : z * uSpan; }
void main(){
  float d = far(vUv), wt = 0.0, k = uLens.y > 0.0 ? 1.0 / (1.0 + d * 0.12) : 1.0; vec4 s = vec4(0.0);
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
    vec2 q = vUv + (vec2(float(i), float(j)) - 1.5) * uTexel; float w = 1.0 / (0.02 + abs(far(q) - d) * k);
    s += texture2D(tMap, q) * w; wt += w;
  }
  gl_FragColor = s / wt;
}`;

const FINAL = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tAir;
uniform float uBloom, uExposure, uSat, uContrast, uVignette, uAspect, uFlash, uAces, uMood, uCurve, uSplit, uFloor, uGreen, uMoon; uniform float uAmber; uniform vec3 uTint, uShade, uGlow, uMist, uShaft, uCloud;
// a film curve with a straight middle (Uchimura): the painted colours come through as painted, only the ends bend
vec3 film(vec3 x){
  const float m = 0.22, a = 1.04, l = 0.40, c = 1.18, l0 = (1.0 - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a / (1.0 - S1);
  vec3 w0 = 1.0 - smoothstep(0.0, m, x), w2 = step(S0, x);
  return m * pow(max(x, 0.0) / m, vec3(c)) * w0 + (m + a * (x - m)) * (1.0 - w0 - w2) + (1.0 - (1.0 - S1) * exp(-C2 * (x - S0))) * w2;
}
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec3 c = texture2D(tScene, vUv).rgb; vec4 air = texture2D(tAir, vUv);
  float lit = max(c.r, max(c.g, c.b));
  float open = mix(air.r, 1.0, smoothstep(1.2, 2.6, lit));                                // lamps are not in their own shade
  c *= pow(vec3(open), vec3(1.0, 0.94, 0.80));                                            // and shade is cool, never grey
  if (uMood > 0.5) {
    c *= mix(vec3(1.0), uCloud, air.g * smoothstep(0.02, 0.22, lit) * (1.0 - smoothstep(1.6, 3.0, lit)));
    c = mix(c, uMist * (0.75 + 0.25 * min(1.0, luma(c) * 2.0)), air.a * (1.0 - smoothstep(1.2, 2.4, lit)));
    // by moonlight the eye sees blue and grey, but cloth and tile still have a colour of their own; lamplight on blue stone is amber, not grey
    float lamp = max(0.0, c.r - 0.85 * c.b);
    c = mix(c, luma(c) * vec3(0.66, 0.90, 1.42), uMoon * (1.0 - smoothstep(0.30, 1.1, lit)) * (1.0 - smoothstep(0.03, 0.18, lamp)));
    c = max(c + lamp * uAmber * vec3(0.34, -0.30, -0.80), c * vec3(1.0, 0.8, 0.4));
    c += uShaft * air.b;
  }
  c += texture2D(tBloom, vUv).rgb * uBloom;
  c *= uExposure * uTint;
  if (uMood < 0.5) {                                                                       // the shop: its lights are its own grade
    c = clamp(c, 0.0, 1.0); float l = luma(c);
    c = mix(vec3(l), c, uSat); c = (c - 0.5) * uContrast + 0.5; c = mix(c, c * vec3(0.92, 0.96, 1.08), (1.0 - smoothstep(0.0, 0.45, l)) * 0.6);
  } else if (uAces > 0.5) {
    float p = max(c.r, max(c.g, c.b)); vec3 hue = c / max(p, 1e-4) * film(vec3(p)).x;      // half the curve by channel, half by brightness: a hot colour pales a little, it does not turn into another one
    c = mix(film(c), hue, 0.5);
  } else c = clamp(c, 0.0, 1.0);
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0); float v = smoothstep(0.35, 1.05, length(q) * 1.25);
  if (uMood < 0.5) { c *= 1.0 - v * uVignette; c += uFlash; c = pow(max(c, 0.0), vec3(1.0 / 2.2)); }
  else {
    // the grade works on what the eye sees (gamma space), so darks keep their detail
    c = pow(max(c, 0.0), vec3(1.0 / 2.2));
    float leaf = max(0.0, c.g - max(c.r, c.b)); c += leaf * uGreen * vec3(0.28, -0.55, 0.04);     // sunlit grass is a leaf green, not neon and not mustard
    float l = luma(c), hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), ch = hi - lo;
    c = mix(vec3(l), c, uSat * mix(0.86, 1.0, smoothstep(0.02, 0.35, l)) * (1.0 - 0.36 * smoothstep(0.36, 0.90, ch)));   // pale colours gain, loud ones are held back
    c += (uCurve + (uContrast - 1.0) * 1.6) * (c - 0.44) * c * (1.0 - c) * 4.0;            // an S that never clips
    l = luma(clamp(c, 0.0, 1.0));
    c += uShade * smoothstep(-0.04, 0.16, l) * (1.0 - smoothstep(0.10, 0.55, l)) * uSplit + uGlow * smoothstep(0.40, 0.95, l) * uSplit;                // the mood: one colour in the shadows, one in the lights
    c = max(c, 0.0); c = (vec3(0.5) + uShade * 2.2) * uFloor + c * (1.0 - uFloor);          // blacks are a deep colour
    c *= 1.0 - v * uVignette * vec3(1.0, 0.97, 0.88);
    c += uFlash;
  }
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
// a hue to push toward: the colour less its own grey (a split tone moves hue, not brightness)
const lean = (out, hex) => { out.set(hex).convertLinearToSRGB(); const g = lum(out); out.r -= g; out.g -= g; out.b -= g; return out; };
const size = new THREE.Vector2(), v3 = new THREE.Vector3(), focus = new THREE.Vector3(), col = new THREE.Color(), cityCol = new THREE.Color();

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    this.w = 0; this.h = 0; this.samples = 4; this.bloomOn = true; this.levels = 5; this.taps = 8; this.thin = 1; this.soft = false;
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const mk = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });
    const C3 = () => ({ value: new THREE.Color(0, 0, 0) }), V3 = () => ({ value: new THREE.Vector3() });
    this.down = mk(DOWN, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1.0 }, uFirst: { value: 0 } });
    this.up = mk(UP, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    const air = { tDepth: { value: null }, uHalf: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2() }, uNear: { value: 0 }, uSpan: { value: 1 }, uTime: { value: 0 }, uMistH: { value: 1 }, uSeed: { value: 0 },
      uOrigin: V3(), uRight: V3(), uUp: V3(), uFwd: V3(), uSunDir: V3(), uLens: { value: new THREE.Vector2() }, uAmt: { value: new THREE.Vector4() }, uReach: { value: 1 } };
    this.air = {}; for (const taps of [0, 8]) this.air[taps] = mk(AIR, air, { defines: { TAPS: taps } });
    this.soften = mk(SOFTEN, { tMap: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uSpan: { value: 1 }, uLens: air.uLens });
    this.final = mk(FINAL, { tScene: { value: null }, tBloom: { value: null }, tAir: { value: null }, uBloom: { value: 0.6 }, uExposure: { value: 1 }, uSat: { value: 1.1 }, uContrast: { value: 1.04 },
      uVignette: { value: 0.25 }, uAces: { value: 1 }, uAspect: { value: 1.6 }, uFlash: { value: 0 }, uMood: { value: 0 }, uCurve: { value: 0 }, uSplit: { value: 0 }, uFloor: { value: 0 }, uGreen: { value: 0 }, uMoon: { value: 0 }, uAmber: { value: 0 },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uShade: C3(), uGlow: C3(), uMist: C3(), uShaft: C3(), uCloud: C3() });
    const flat = (...px) => { const t = new THREE.DataTexture(new Uint8Array(px), 1, 1); t.needsUpdate = true; return t; };
    this.black = flat(0, 0, 0, 255); this.clear = flat(255, 0, 0, 0);
    this.rt = null; this.mips = []; this.airA = this.airB = null;
    this.weather = createWeather();
    this.sun = null; this.sunIn = null;
  }
  setSize(w, h) {
    if (w === this.w && h === this.h && this.rt && this.rt.samples === this.samples) return;
    this.w = w; this.h = h;
    this.dispose();
    const type = THREE.HalfFloatType, lin = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rt = new THREE.WebGLRenderTarget(w, h, { type, samples: this.samples, depthBuffer: true, stencilBuffer: false, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType), ...lin });
    let mw = Math.max(2, w >> 1), mh = Math.max(2, h >> 1);
    for (let i = 0; i < this.levels; i++) {
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, { type, depthBuffer: false, ...lin }));
      mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1);
    }
    const k = Math.max(2, h / LEVELS.airLines), aw = Math.max(2, Math.round(w / k)), ah = Math.max(2, Math.round(h / k));      // half size, and no taller than airLines on a big screen
    [this.airA, this.airB] = [0, 1].map(() => new THREE.WebGLRenderTarget(aw, ah, { depthBuffer: false, ...lin }));
  }
  dispose() { this.rt?.depthTexture?.dispose(); this.rt?.dispose(); for (const m of this.mips) m.dispose(); this.airA?.dispose(); this.airB?.dispose(); this.mips = []; this.rt = this.airA = this.airB = null; }
  pass(mat, target) { this.quad.material = mat; this.renderer.setRenderTarget(target); this.renderer.render(this.scene, this.cam); }

  target() { this.renderer.getDrawingBufferSize(size); this.setSize(Math.max(2, size.x), Math.max(2, size.y)); return this.rt; }      // where the world is drawn (made by now or not)

  render(scene, camera, p) {
    const r = this.renderer, L = LEVELS, mood = p.tint[3] || null, still = stillAir();
    r.getDrawingBufferSize(size);
    this.setSize(Math.max(2, size.x), Math.max(2, size.y));
    if (this.sunIn !== scene || !this.sun?.parent) { this.sunIn = scene; this.sun = scene.children.find(o => o.isDirectionalLight) || null; }
    const sun = this.sun, soft = this.soft, time = still ? 40 : uTime.value;
    // where the view is, and how much of the hour's and the city's mood applies
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements, hw = (camera.right - camera.left) / 2 / (camera.zoom || 1), hh = (camera.top - camera.bottom) / 2 / (camera.zoom || 1);
    const flat = camera.isOrthographicCamera;
    v3.set(-e[8], -e[9], -e[10]); focus.setFromMatrixPosition(camera.matrixWorld);
    if (!flat) { const l = Math.hypot(v3.x, v3.z) || 1; focus.x += v3.x / l * 13; focus.z += v3.z / l * 13; focus.y = 0; }      // from the ground: what lies ahead
    else if (v3.y < -1e-3) focus.addScaledVector(v3, -focus.y / v3.y);
    const night = p.night ?? 0;             // the clock's; a zone that is always dark has its own numbers
    let city = 0; if (mood?.city) { const R = mood.city.r; city = 1 - THREE.MathUtils.smoothstep(Math.hypot(focus.x, focus.z), R * 0.8, R * 1.25); }
    const M = (k, d = 0) => { const a = mood?.[k] ?? d, b = mood?.city?.[k]; return b === undefined || !city ? a : a + (b - a) * city; };
    const tone = (out, k) => { lean(out, mood[k]); if (city && mood.city[k]) out.lerp(lean(cityCol, mood.city[k]), city); return out; };

    this.weather.update(scene, mood, { focus, hw: flat ? hw : 19, hh: flat ? hh : 11, px: size.y / (hh * 2), time: uTime.value, night, still, thin: this.thin, off: soft, sun });

    const autoClear = r.autoClear;
    r.autoClear = true;
    r.setRenderTarget(this.rt);
    // the haze starts well above the middle of the view (scenery.js measures it from below the middle)
    const fog = scene.fog, near = fog?.near; if (mood && fog && flat) fog.near = Math.min(near + (hh / Math.max(0.3, -v3.y)) * 0.724 * (0.25 + LEVELS.hazeFrom), near + (fog.far - near) * 0.8);
    r.render(scene, camera);
    if (mood && fog) fog.near = near;

    // ---- the air
    const u = this.final.uniforms, hasSun = !!sun && sun.intensity > 0;
    u.tAir.value = this.clear;
    if (!soft) {
      const taps = this.taps, clouds = mood ? M('clouds') * (1 - night * 0.6) * L.clouds : 0, shafts = mood && hasSun ? M('shafts') * L.shafts * (1 - night * 0.5) : 0, mist = mood ? Math.min(L.mistMax, M('mist') * L.mist * (1 + night * 0.35)) : 0;
      if (taps || clouds || shafts || mist) {
        const m = this.air[taps], a = m.uniforms;
        a.tDepth.value = this.rt.depthTexture; if (flat) { a.uHalf.value.set(hw, hh); a.uLens.value.set(0, 0); } else { const t = Math.tan(camera.fov * Math.PI / 360); a.uHalf.value.set(t * size.x / size.y, t); a.uLens.value.set(camera.near, camera.far); }
        a.uTexel.value.set(1 / this.airA.width, 1 / this.airA.height); a.uNear.value = camera.near; a.uSpan.value = camera.far - camera.near; a.uTime.value = time;
        a.uRight.value.set(e[0], e[1], e[2]); a.uUp.value.set(e[4], e[5], e[6]); a.uFwd.value.copy(v3); a.uOrigin.value.setFromMatrixPosition(camera.matrixWorld);
        if (sun) a.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize(); else a.uSunDir.value.set(0, 1, 0);
        a.uMistH.value = M('mistH', 0.7); a.uReach.value = L.shadeReach; a.uAmt.value.set((mood ? M('ao', 1) : 0.8) * L.shade, clouds, shafts, mist);
        this.pass(m, this.airA);
        const s = this.soften.uniforms; s.tMap.value = this.airA.texture; s.tDepth.value = this.rt.depthTexture; s.uTexel.value.copy(a.uTexel.value); s.uSpan.value = a.uSpan.value;
        this.pass(this.soften, this.airB);
        u.tAir.value = this.airB.texture;
      }
    }

    // ---- the glow of real lights
    const bloom = this.bloomOn && p.bloom > 0.01;
    if (bloom) {
      let src = this.rt;
      this.down.uniforms.uThreshold.value = (p.threshold ?? 1.0) * (mood ? L.glowFrom : 1);
      for (let i = 0; i < this.mips.length; i++) {
        this.down.uniforms.tMap.value = src.texture; this.down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height); this.down.uniforms.uFirst.value = i === 0 ? 1 : 0;
        this.pass(this.down, this.mips[i]); src = this.mips[i];
      }
      r.autoClear = false;
      for (let i = this.mips.length - 1; i > 0; i--) {
        this.up.uniforms.tMap.value = this.mips[i].texture; this.up.uniforms.uTexel.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
        this.pass(this.up, this.mips[i - 1]);
      }
      r.autoClear = true;
    }

    // ---- put together
    u.tScene.value = this.rt.texture; u.tBloom.value = bloom ? this.mips[0].texture : this.black;
    u.uBloom.value = bloom ? p.bloom * (mood ? L.glow : 1) : 0; u.uExposure.value = p.exposure; u.uSat.value = p.sat; u.uContrast.value = p.contrast; u.uVignette.value = p.vignette;
    u.uAces.value = p.aces ?? 1; u.uAspect.value = size.x / size.y; u.uTint.value.set(p.tint[0], p.tint[1], p.tint[2]); u.uFlash.value = p.flash || 0;
    u.uMood.value = mood ? 1 : 0;
    if (mood) {
      const dusk = p.dusk || 0;                                             // 0..1: the sun is going down or coming up (optional)
      u.uExposure.value *= (1 + night * (mood.night ? 0 : L.nightLift + (mood.nightUp || 0))) * (1 + dusk * (mood.night ? 0 : L.duskLift)) * (1 - this.weather.wet * 0.12); u.uSat.value *= 1 - this.weather.wet * 0.12;
      u.uCurve.value = L.curve; u.uSplit.value = L.split * M('split', 1) * (1 + Math.max(dusk * (1 - city), mood.night || 0)); u.uFloor.value = L.floor * (mood.hero ? 0.4 : 1); u.uMoon.value = L.moon * night; u.uAmber.value = L.amber * night; u.uGreen.value = L.green;
      tone(u.uShade.value, 'shade'); tone(u.uGlow.value, 'glow');
      // the eye adapts to the sun: white cloth stays white, and the shade beside it goes a clean blue
      if (mood.key && !mood.hero) {
        const b = M('balance', L.balance) * (mood.night ? 0.4 : 1) * (1 - dusk * 0.6) * (1 - night), k = cityCol.set(mood.key[0]), g = lum(k), t = u.uTint.value;
        t.set(t.x * (g / k.r) ** b, t.y * (g / k.g) ** b, t.z * (g / k.b) ** b);
      }
      if (dusk && city) { const t = u.uTint.value, k = dusk * city * LEVELS.duskCity; t.x *= 1 - 0.16 * k; t.z *= 1 + 0.55 * k; }    // a capital shows many materials: its evening is gold, not one orange
      if (dusk) { u.uShade.value.lerp(lean(cityCol, L.duskShade), dusk * 0.6); u.uGlow.value.lerp(lean(cityCol, L.duskGlow), dusk * 0.8); }
      if (night && !mood.night) { u.uShade.value.lerp(lean(cityCol, L.nightShade), night * 0.7); u.uGlow.value.lerp(lean(cityCol, L.nightGlow), night * 0.5); }
      u.uCloud.value.setRGB(0.60, 0.66, 0.80);
      const haze = scene.fog?.color || scene.background;
      col.copy(haze?.isColor ? haze : cityCol.setRGB(0.5, 0.5, 0.5)); if (mood.mistColor) col.lerp(cityCol.set(mood.mistColor), 0.6 * (1 - night * 0.6));
      u.uMist.value.copy(col).multiplyScalar(0.92);
      if (sun) u.uShaft.value.copy(sun.color).multiplyScalar(Math.min(1.2, sun.intensity * 0.3));
    }
    this.pass(this.final, null);
    r.autoClear = autoClear;
  }
}
