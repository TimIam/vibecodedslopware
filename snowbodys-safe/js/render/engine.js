// The renderer: HDR scene pass, shadows fitted to the court, contact shading, bloom, film grade, quality ladder.
// Lighting is linear and unbounded; about 1.0 after exposure is sunlit snow. Anything clearly brighter glows.
//
//   const engine = createEngine(canvas, 'auto' | 'low' | 'medium' | 'high' | 'ultra')
//   engine.quality      the preset in force, always a real name ('auto' resolves to one), and engine.preset its numbers
//   engine.onQuality(fn)  told when the preset changes; onFrame(fn) called before every draw with (dt, t); both return an "off"
//   engine.fx           what the game drives: storm 0..1, frost 0..1 (cold edges), grey 0..1 (you are out); these ease in. flash 0..1: a white pulse that fades by itself
//   engine.setMood(level.light)   colour grade, plus a sensible default sun and sky light which sky.js may override
//   engine.setArea({ w, l })      what the sun shadow has to cover
//   engine.poolLights(root)       main.js calls it once a level stands: see 'lamps' below. A light with userData.keep = true is left alone
import * as THREE from 'three';
import { atmo, ATMO_FN } from './sky-fog.js';

const { HalfFloatType, LinearFilter, NearestFilter, Vector2, Vector3, Vector4, Matrix4, Color } = THREE;

export const PRESETS = {
  //         pixels: most device pixels per css pixel; samples: MSAA; glow: bloom starts at 1 / 2^glow size; particles/detail: hints for the other modules
  low:    { name: 'low',    level: 0, pixels: 1,    samples: 0, shadow: 2048, shadowEvery: 2, ao: 0,  bloom: 3, glow: 2, particles: 0.35, detail: 0, lights: 3,  anisotropy: 2 },
  medium: { name: 'medium', level: 1, pixels: 1.25, samples: 2, shadow: 2048, shadowEvery: 1, ao: 7,  bloom: 5, glow: 1, particles: 0.65, detail: 1, lights: 6,  anisotropy: 4 },
  high:   { name: 'high',   level: 2, pixels: 1.5,  samples: 4, shadow: 4096, shadowEvery: 1, ao: 12, bloom: 6, glow: 1, particles: 1,    detail: 2, lights: 10, anisotropy: 8 },
  ultra:  { name: 'ultra',  level: 3, pixels: 2,    samples: 4, shadow: 4096, shadowEvery: 1, ao: 20, bloom: 6, glow: 1, particles: 1.5,  detail: 3, lights: 14, anisotropy: 16 },
};

// Auto mode walks this ladder. Each rung is a preset at a render scale, and what it costs the graphics card at a given window size (low at full size = 1).
// 'low' picked by hand stays on the low rungs: the look is fixed, the sharpness follows the machine.
const LADDER = [['low', 0.5, 0.33], ['low', 0.6, 0.43], ['low', 0.7, 0.55], ['low', 0.85, 0.76], ['low', 1, 1], ['medium', 0.85, 1.35], ['medium', 1, 1.75], ['high', 0.9, 2.5], ['high', 1, 3], ['ultra', 1, 5]];
const TOP_LOW = 4, BUDGET = 12.5;             // ms of graphics time to aim for: a frame is 16.7, and the browser needs some of it

// One entry per level light. sun: direction towards the light. tint*: multiplied into shadows / added weight to highlights.
export const MOODS = {
  golden: { sunDir: [-0.62, 0.42, 0.34], sun: 0xffd2a0, sunI: 4.4, sky: 0x9db8ea, ground: 0xd9b8a4, hemiI: 1.25, fog: 0xf0c7a6, fogD: 0.0048,
    exposure: 0.92, contrast: 1.05, saturation: 1.12, shadowTint: [0.93, 0.98, 1.10], highTint: [1.05, 1.0, 0.94], ao: [0.36, 0.42, 0.62], bloom: 0.10, threshold: 1.25, vignette: 0.30 },
  'night-market': { sunDir: [0.42, 0.72, -0.36], sun: 0xb4c6f4, sunI: 1.25, sky: 0x47588a, ground: 0x4a3f4c, hemiI: 1.05, fog: 0x1b2747, fogD: 0.010,
    exposure: 1.18, contrast: 1.06, saturation: 1.16, shadowTint: [0.90, 0.95, 1.16], highTint: [1.07, 1.0, 0.90], ao: [0.22, 0.24, 0.42], bloom: 0.17, threshold: 1.05, vignette: 0.38 },
  aurora: { sunDir: [-0.35, 0.80, -0.30], sun: 0xa8d8ff, sunI: 1.35, sky: 0x2f8a86, ground: 0x24405a, hemiI: 1.05, fog: 0x12303f, fogD: 0.008,
    exposure: 1.16, contrast: 1.07, saturation: 1.14, shadowTint: [0.88, 1.0, 1.14], highTint: [0.98, 1.04, 0.98], ao: [0.18, 0.30, 0.42], bloom: 0.15, threshold: 1.05, vignette: 0.38 },
  dawn: { sunDir: [0.66, 0.30, 0.30], sun: 0xffc0a6, sunI: 3.9, sky: 0x9fb0ec, ground: 0xe0b6c0, hemiI: 1.25, fog: 0xf2c3bf, fogD: 0.0040,
    exposure: 0.94, contrast: 1.04, saturation: 1.12, shadowTint: [0.95, 0.97, 1.11], highTint: [1.05, 0.99, 0.96], ao: [0.40, 0.40, 0.64], bloom: 0.11, threshold: 1.2, vignette: 0.28 },
  moonlit: { sunDir: [0.38, 0.66, 0.48], sun: 0xa9c4ff, sunI: 1.7, sky: 0x35527f, ground: 0x2c3344, hemiI: 1.0, fog: 0x1a2a44, fogD: 0.008,
    exposure: 1.18, contrast: 1.08, saturation: 1.08, shadowTint: [0.90, 0.97, 1.14], highTint: [1.05, 1.0, 0.93], ao: [0.20, 0.25, 0.42], bloom: 0.16, threshold: 1.05, vignette: 0.40 },
};

// Lamps reach a few metres and most pixels are out of reach of most lamps: skip those instead of adding nothing, dearly.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(/(getPointLightInfo\([^;]*;[\s\S]*?)\bRE_Direct\(/, '$1if ( directLight.visible ) RE_Direct(');

const VERT = /* glsl */`out vec2 uv0; void main(){ uv0 = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const pass = (fragmentShader, uniforms, defines = {}) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: 'precision highp float;\nin vec2 uv0; layout(location=0) out vec4 o;\n' + fragmentShader,
  uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
});

// Contact shading from depth alone: a spiral of samples around each pixel, counting what rises above its surface.
const AO = /* glsl */`
uniform highp sampler2D tDepth; uniform mat4 uInv, uEye; uniform vec4 uProj, uAtmo[7]; uniform vec2 uSize, uFull; uniform float uRadius, uFrame;
${ATMO_FN}
// Always the middle of a depth pixel: at half size our own middle is where four of them meet, and which one was read changed from row to row (dark stripes on the snow).
vec2 snap(vec2 u){ return (floor(u * uFull + .01) + .5) / uFull; }
float raw(vec2 u){ return textureLod(tDepth, u, 0.).r; }
vec3 pos(vec2 u, float d){ vec4 p = uInv * vec4(u * 2. - 1., d * 2. - 1., 1.); return p.xyz / p.w; }
vec3 at(vec2 u){ u = snap(u); return pos(u, raw(u)); }
void main(){
  vec2 uv = snap(uv0); float d = raw(uv);
  if (d >= .99999) { o = vec4(1., 1., 0., 1.); return; }
  vec3 p = pos(uv, d); float z = -p.z;
  if (z > 70.) { o = vec4(1., z / 256., fract(z), 1.); return; }
  vec2 px = max(floor(uFull / uSize + .5), 1.) / uFull;
  // the nearer neighbour on each axis, so edges do not smear their normals
  vec3 l = at(uv - vec2(px.x, 0.)), r = at(uv + vec2(px.x, 0.)), b = at(uv - vec2(0., px.y)), t = at(uv + vec2(0., px.y));
  vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(b.z - p.z) < abs(t.z - p.z) ? p - b : t - p;
  vec3 n = normalize(cross(dx, dy));
  float R = uRadius * uProj.y * .5 / z;                       // the world radius, as a fraction of the screen height
  R = clamp(R, 4. * px.y, .22);
  float a = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float sum = 0., r2 = uRadius * uRadius;
  for (int i = 0; i < TAPS; i++) {
    float k = (float(i) + .5) / float(TAPS), th = a + float(i) * 2.399963;
    vec2 u = uv + vec2(cos(th) * uSize.y / uSize.x, sin(th)) * R * sqrt(k) * (.25 + .75 * k);
    vec3 v = at(u) - p; float vv = dot(v, v), f = max(r2 - vv, 0.);
    sum += f * f * f * max((dot(v, n) - .012 - z * .0016) / (vv + .004), 0.);
  }
  float ao = max(0., 1. - sum * 5. / (r2 * r2 * r2 * float(TAPS)) * uRadius * 1.1);
  ao = mix(ao, 1., smoothstep(38., 70., z));
  // what the haze hides has no shade left to give: without this, shade drawn over the picture sits on top of the fog
  if (uAtmo[0].w > .5) { vec2 seen = skSeen(mat3(uEye) * p, uEye[3].y); ao = mix(1., ao, seen.x * seen.y); }
  o = vec4(ao, z / 256., 0., 1.);
}`;

const BLUR = /* glsl */`
uniform sampler2D tAO; uniform vec2 uDir;
void main(){
  vec4 c = textureLod(tAO, uv0, 0.); float w = 1e-4, s = c.r * 1e-4, z = c.g * 256.;
  for (int i = -3; i <= 3; i++) {
    vec4 t = textureLod(tAO, uv0 + uDir * float(i), 0.);
    float k = exp(-float(i * i) * .14) * max(0., 1. - abs(t.g * 256. - z) * (3.2 / (1. + z * .06)));
    s += t.r * k; w += k; }
  o = vec4(s / w, c.g, 0., 1.);
}`;

// Bloom: a soft knee, then a pyramid of small blurs. The first step weighs down lone fireflies so sparkle does not strobe.
const DOWN = /* glsl */`
uniform sampler2D tIn; uniform vec2 uPx; uniform vec3 uKnee;    // threshold, knee, exposure
vec3 s(vec2 d){ return texture(tIn, uv0 + d * uPx).rgb; }
#ifdef FIRST
vec3 q(vec2 d){ vec3 c = min(max(s(d), 0.) * uKnee.z, 24.);        // min and max also swallow a stray NaN
 
  float m = max(c.r, max(c.g, c.b)), k = clamp(m - uKnee.x + uKnee.y, 0., 2. * uKnee.y); k = k * k / (4. * uKnee.y + 1e-4);
  return c * max(k, m - uKnee.x) / max(m, 1e-4); }
void main(){ vec4 t = vec4(0.); vec2 e[5] = vec2[5](vec2(0.), vec2(-1., -1.), vec2(1., -1.), vec2(-1., 1.), vec2(1., 1.));
  for (int i = 0; i < 5; i++) { vec3 c = q(e[i]); float w = 1. / (1. + max(c.r, max(c.g, c.b)) * .35); t += vec4(c * w, w); }
  o = vec4(t.rgb / t.a, 1.); }
#else
void main(){
  vec3 c = s(vec2(0.)) * .125 + (s(vec2(-2., -2.)) + s(vec2(2., -2.)) + s(vec2(-2., 2.)) + s(vec2(2., 2.))) * .03125
    + (s(vec2(0., -2.)) + s(vec2(0., 2.)) + s(vec2(-2., 0.)) + s(vec2(2., 0.))) * .0625
    + (s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.))) * .125;
  o = vec4(c, 1.); }
#endif`;
const UP = /* glsl */`
uniform sampler2D tIn, tBase; uniform vec2 uPx; uniform float uMix;
vec3 s(float x, float y){ return texture(tIn, uv0 + vec2(x, y) * uPx).rgb; }
void main(){
  vec3 c = s(0., 0.) * 4. + (s(-1., 0.) + s(1., 0.) + s(0., -1.) + s(0., 1.)) * 2. + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.);
  o = vec4(texture(tBase, uv0).rgb + c / 16. * uMix, 1.); }`;

const GRADE = /* glsl */`
uniform sampler2D tScene, tBloom, tAO, tFrost;
uniform vec3 uShadowTint, uHighTint, uAoTint; uniform vec2 uSize; uniform float uExposure, uContrast, uSat, uBloom, uVignette, uStorm, uFrost, uGrey, uFlash, uTime, uAspect;
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
// Toe, straight middle, long shoulder (Uchimura 2017): snow keeps its shape near white and mid tones stay clean.
vec3 film(vec3 x){
  const float P = 1., a = 1., m = .24, l = .18, c = 1.24;
  const float l0 = (P - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a * P / (P - S1);
  vec3 w0 = 1. - smoothstep(0., m, x), w2 = step(m + l0, x), w1 = 1. - w0 - w2;
  return m * pow(max(x, 0.) / m, vec3(c)) * w0 + (m + a * (x - m)) * w1 + (P - (P - S1) * exp(-C2 / P * (x - S0))) * w2;
}
void main(){
  vec2 c = uv0 * 2. - 1.; float edge = length(c * vec2(mix(1., uAspect, .35), 1.)) / length(vec2(mix(1., uAspect, .35), 1.));
  vec2 u = uv0; float ice = 0.;
  if (uFrost > .001) {
    // tFrost holds when each spot freezes over: 1 at the glass's edge, less further in
    vec2 q = (1. - abs(c)) * vec2(uAspect, 1.); float in_ = -log(exp(-q.x * 7.) + exp(-q.y * 7.)) / 7., far = 1. - uFrost;
    float fern = texture(tFrost, uv0).r, grown = smoothstep(far, far + .22, fern), haze = exp(-max(in_ + .02, 0.) * (13. - uFrost * 7.)) * min(1., uFrost * 1.6);
    ice = clamp(grown * (.38 + .5 * fern) + haze * (.62 + .22 * noise(uv0 * vec2(uAspect, 1.) * 26.)), 0., 1.);
    u += (grown * .5 + haze * .3) * .010 * normalize(c + 1e-5);
  }
  vec3 h = max(texture(tScene, u).rgb, 0.);
#ifdef SHARPEN
  { vec2 px = 1. / uSize; vec3 n = max(texture(tScene, u + vec2(px.x, 0.)).rgb, 0.) + max(texture(tScene, u - vec2(px.x, 0.)).rgb, 0.) + max(texture(tScene, u + vec2(0., px.y)).rgb, 0.) + max(texture(tScene, u - vec2(0., px.y)).rgb, 0.);
    float L = lum(h), N = lum(n) * .25; h *= clamp(1. + SHARPEN * (L - N) / (max(L, N) + .02), .75, 1.3); }
#endif
  h = min(max(h, 0.), 4096.);
#ifdef USE_AO
  { float a = texture(tAO, u).r; float bright = lum(h) * uExposure; a = mix(a, 1., smoothstep(1.4, 3.5, bright)); h *= mix(uAoTint, vec3(1.), a); }
#endif
  h = h * uExposure + texture(tBloom, u).rgb * uBloom;
  // split tone before the curve: cool shade, warm light
  float L = lum(h); h *= mix(uShadowTint, uHighTint, smoothstep(.03, .85, L));
  h = .18 * pow(h / .18 + 1e-6, vec3(uContrast));
  float Y = lum(h); vec3 a = film(h), b = h * (film(vec3(Y)).x / max(Y, 1e-4));       // per channel, and hue-keeping
  vec3 g = mix(a, min(b, vec3(1.)), .35);
  float G = lum(g); g = max(mix(vec3(G), g, uSat * (1. - uGrey * .82) * (1. - uStorm * .22)), 0.);
  g = mix(g, vec3(.16, .20, .27) + g * .72, uGrey * .35);
  g *= 1. - uVignette * (1. + uGrey * .6) * smoothstep(.42, 1.12, edge) * mix(vec3(1.), vec3(.86, .92, .70), .6);
  if (uFrost > .001) { vec3 f = vec3(.80, .91, 1.); g = mix(g, f, ice * .78); }
  g = mix(g, vec3(.96, .98, 1.), clamp(uFlash, 0., 1.));
  g = mix(g * 12.92, 1.055 * pow(max(g, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, g));
  g += (hash(gl_FragCoord.xy + fract(uTime) * 61.) + hash(gl_FragCoord.xy + 17.3 + fract(uTime) * 37.) - 1.) / 255.;   // no banding in the sky
  o = vec4(g, 1.);
}`;

// Edge smoothing for the preset without MSAA; also does the upscale.
const FXAA = /* glsl */`
uniform sampler2D tIn; uniform vec2 uPx;
float l(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
void main(){
  vec3 m = texture(tIn, uv0).rgb; float M = l(m), a = l(texture(tIn, uv0 + vec2(-1., -1.) * uPx).rgb), b = l(texture(tIn, uv0 + vec2(1., -1.) * uPx).rgb), c = l(texture(tIn, uv0 + vec2(-1., 1.) * uPx).rgb), d = l(texture(tIn, uv0 + uPx).rgb);
  float lo = min(M, min(min(a, b), min(c, d))), hi = max(M, max(max(a, b), max(c, d)));
  if (hi - lo < max(.045, hi * .11)) { o = vec4(m, 1.); return; }
  vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
  float r = 1. / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * .03125, .0078125));
  dir = clamp(dir * r, -8., 8.) * uPx;
  vec3 A = .5 * (texture(tIn, uv0 - dir / 6.).rgb + texture(tIn, uv0 + dir / 6.).rgb), B = A * .5 + .25 * (texture(tIn, uv0 - dir * .5).rgb + texture(tIn, uv0 + dir * .5).rgb);
  float K = l(B); o = vec4(K < lo || K > hi ? A : B, 1.);
}`;

// Window frost, grown once: needles creep in from the frame and branch at sixty degrees, as ice does. Bright = early.
// willReadFrequently keeps this canvas on the CPU: as a GPU canvas these thousands of strokes held up the graphics process for 7 to 50 s at start.
function growFrost() {
  const W = 1024, H = 576, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = W; c.height = H; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighten'; g.lineCap = 'round';
  let s = 7; const r = () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296);
  const branch = (x, y, a, len, t, wide, depth) => {
    const step = 5, n = Math.max(2, len / step | 0), bend = (r() - .5) * .035; let side = r() < .5 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step, v = Math.max(0, 1 - t) * 255 | 0; if (v < 6) return;
      g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = wide * (1 - .6 * i / n); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      if (depth < 3 && i > 0) { const l = (n - i) * step * (depth ? .42 : .5) * (.55 + .6 * r()); if (l > 5) branch(nx, ny, a + side * 1.047, l, t + .012, wide * .66, depth + 1); if (depth === 0 || r() < .5) side = -side; }
      x = nx; y = ny; a += bend; t += step / 330;
    }
  };
  for (let k = 0; k < 150; k++) {
    const p = r() * (W + H) * 2, i = Math.PI / 2, [x, y, a] = p < W ? [p, 0, i] : p < W + H ? [W, p - W, 2 * i] : p < 2 * W + H ? [p - W - H, H, 3 * i] : [0, p - 2 * W - H, 0];
    branch(x, y, a + (r() - .5) * 1.5, 40 + 230 * r() ** 2.2, r() * .16, 1.9, 0);
  }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = LinearFilter; return t;
}

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

function gpuName(gl) {
  const e = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
}
// Only a first guess; measuring decides.
function guessRung(name, touch) {
  if (/swiftshader|llvmpipe|basic render|software/i.test(name)) return 0;
  if (touch) return /apple/i.test(name) ? 6 : 4;
  if (/rtx|radeon rx|arc\(tm\) [ab]\d|geforce gtx 1[06]|apple m\d/i.test(name)) return 8;
  if (/geforce|radeon pro|quadro/i.test(name)) return 7;
  return 3;       // integrated graphics
}

export function webglOk() {
  try { const c = document.createElement('canvas'), gl = c.getContext('webgl2'); const ok = !!gl && !!gl.getExtension('EXT_color_buffer_float'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return ok; } catch { return false; }
}

export function createEngine(canvas, quality = 'auto') {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  const gl = renderer.getContext();
  renderer.toneMapping = THREE.NoToneMapping;          // the grade pass does it
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  renderer.debug.checkShaderErrors = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);     // reading the log back is slow; only we need it
  renderer.setClearColor(0x0d1a2b, 1);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.08, 900);
  camera.position.set(0, 9, -30); camera.lookAt(0, 1, 0);
  const sun = new THREE.DirectionalLight(0xffffff, 4); sun.castShadow = true; sun.name = 'sun';
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); hemi.name = 'hemi';
  scene.add(sun, sun.target, hemi, camera);

  const name = gpuName(gl), touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
  const uni = o => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
  quad.frustumCulled = false; quad.matrixAutoUpdate = false;
  const flat = new THREE.Scene(); flat.add(quad); flat.matrixWorldAutoUpdate = false;
  const flatCam = new THREE.Camera();
  const draw = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(flat, flatCam); };

  const mats = {
    ao: pass(AO, uni({ tDepth: null, uInv: new Matrix4(), uEye: null, uAtmo: atmo, uProj: new Vector4(), uFull: new Vector2(), uSize: new Vector2(), uRadius: 0.85, uFrame: 0 }), { TAPS: 12 }),
    blur: pass(BLUR, uni({ tAO: null, uDir: new Vector2() })),
    first: pass(DOWN, uni({ tIn: null, uPx: new Vector2(), uKnee: new Vector3(1.2, 0.35, 1) }), { FIRST: 1 }),
    down: pass(DOWN, uni({ tIn: null, uPx: new Vector2(), uKnee: new Vector3() })),
    up: pass(UP, uni({ tIn: null, tBase: null, uPx: new Vector2(), uMix: 1 })),
    grade: pass(GRADE, uni({ tScene: null, tBloom: null, tAO: null, tFrost: null, uShadowTint: new Vector3(1, 1, 1), uHighTint: new Vector3(1, 1, 1), uAoTint: new Vector3(0.3, 0.35, 0.5),
      uSize: new Vector2(), uExposure: 1, uContrast: 1, uSat: 1, uBloom: 0.1, uVignette: 0.3, uStorm: 0, uFrost: 0, uGrey: 0, uFlash: 0,
      uTime: 0, uAspect: 1.78 })),
    fxaa: pass(FXAA, uni({ tIn: null, uPx: new Vector2() })),
  };

  mats.grade.uniforms.tFrost.value = growFrost();

  // ---- size and targets ----
  let preset = PRESETS.high, scale = 1, cssW = 0, cssH = 0, W = 0, H = 0, rw = 0, rh = 0;
  let rt = null, aoA = null, aoB = null, ldr = null, chain = [], ups = [];
  const target = (w, h, o = {}) => { const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, depthBuffer: false, ...o }); return t; };
  const SLIM = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat };        // four bytes a pixel, no alpha: plenty for blur
  function freeTargets() { rt?.depthTexture?.dispose(); for (const t of [rt, aoA, aoB, ldr, ...chain, ...ups]) t?.dispose(); rt = aoA = aoB = ldr = null; chain = []; ups = []; }
  function makeTargets() {
    freeTargets();
    const depth = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType); depth.format = THREE.DepthFormat; depth.minFilter = depth.magFilter = NearestFilter;
    rt = target(rw, rh, { samples: preset.samples, depthBuffer: true, depthTexture: depth }); rt.texture.name = 'scene';
    if (preset.ao) { aoA = target(rw / 2, rh / 2); aoB = target(rw / 2, rh / 2); }
    let w = rw >> preset.glow, h = rh >> preset.glow;
    for (let i = 0; i < preset.bloom && Math.min(w, h) > 6; i++, w >>= 1, h >>= 1) chain.push(target(w, h, SLIM));
    ups = chain.slice(0, -1).map(t => target(t.width, t.height, SLIM));
    if (!preset.samples) ldr = target(rw, rh, { type: THREE.UnsignedByteType });
    const d = mats.grade.defines, before = JSON.stringify(d);
    if (preset.ao) d.USE_AO = 1; else delete d.USE_AO;
    if (scale < 0.98 && preset.samples) d.SHARPEN = '.55'; else d.SHARPEN = '.22';
    if (JSON.stringify(d) !== before) mats.grade.needsUpdate = true;
    if (preset.ao && mats.ao.defines.TAPS !== preset.ao) { mats.ao.defines.TAPS = preset.ao; mats.ao.needsUpdate = true; }
  }
  function resize(force) {
    const box = canvas.parentElement?.getBoundingClientRect() ?? canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(box.width) || innerWidth), h = Math.max(2, Math.round(box.height) || innerHeight);
    const dpr = Math.min(devicePixelRatio || 1, preset.pixels), nW = Math.round(w * dpr), nH = Math.round(h * dpr);
    const nrw = Math.max(2, Math.round(nW * scale)), nrh = Math.max(2, Math.round(nH * scale));
    if (force !== true && w === cssW && h === cssH && nW === W && nH === H && nrw === rw && nrh === rh) return;
    cssW = w; cssH = h; W = nW; H = nH; rw = nrw; rh = nrh;
    renderer.setPixelRatio(1); renderer.setSize(W, H, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    makeTargets();
  }

  // ---- sun shadow: one map wrapped tightly around the court, seen from the light, long side along the map ----
  const area = { w: 34, l: 50, margin: 5, h: 7 }, fitDir = new Vector3(), dir = new Vector3(), ax = new Vector3(), ay = new Vector3(), v = new Vector3();
  let fitKey = '';
  function fitShadow() {
    dir.copy(sun.position).sub(sun.target.position); if (dir.lengthSq() < 1e-8) dir.set(0.4, 0.8, 0.3); dir.normalize();
    const key = preset.shadow + '|' + area.w + '|' + area.l + '|' + area.margin;
    if (key === fitKey && dir.dot(fitDir) > 0.9999995) return;
    const hx = area.w / 2 + area.margin, hz = area.l / 2 + area.margin;
    let best = null;
    for (const up of [[0, 0, 1], [1, 0, 0], [0.55, 0, 1], [-0.55, 0, 1]]) {
      ay.set(...up).addScaledVector(dir, -(up[0] * dir.x + up[2] * dir.z)); if (ay.lengthSq() < 0.02) continue; ay.normalize(); ax.crossVectors(ay, dir);
      const b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
      for (let i = 0; i < 8; i++) { v.set(i & 1 ? hx : -hx, i & 2 ? area.h : -0.6, i & 4 ? hz : -hz); const p = [v.dot(ax), v.dot(ay), v.dot(dir)]; for (let k = 0; k < 3; k++) { b[k * 2] = Math.min(b[k * 2], p[k]); b[k * 2 + 1] = Math.max(b[k * 2 + 1], p[k]); } }
      const size = (b[1] - b[0]) * (b[3] - b[2]); if (!best || size < best.size) best = { size, b, ax: ax.clone(), ay: ay.clone() };
    }
    const { b } = best, w = b[1] - b[0], h = b[3] - b[2], up = 70;          // `up`: casters this far towards the light still count (roofs, trees)
    const c = sun.shadow.camera;
    sun.target.position.copy(best.ax).multiplyScalar((b[0] + b[1]) / 2).addScaledVector(best.ay, (b[2] + b[3]) / 2).addScaledVector(dir, b[4]);
    sun.position.copy(sun.target.position).addScaledVector(dir, b[5] - b[4] + up);
    c.up.copy(best.ay); c.left = -w / 2; c.right = w / 2; c.bottom = -h / 2; c.top = h / 2; c.near = 0.5; c.far = b[5] - b[4] + up + 1; c.updateProjectionMatrix();
    const S = Math.min(preset.shadow, renderer.capabilities.maxTextureSize), long = Math.max(w, h);
    const mw = Math.max(512, Math.ceil(S * w / long / 256) * 256), mh = Math.max(512, Math.ceil(S * h / long / 256) * 256);
    if (sun.shadow.mapSize.x !== mw || sun.shadow.mapSize.y !== mh) { sun.shadow.mapSize.set(mw, mh); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 1.3 * long / S + 0.012; sun.shadow.radius = 1.6;
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    fitDir.copy(dir); fitKey = key; engine.texel = long / S;
  }

  // ---- quality ----
  const onFrame = new Set(), onQuality = new Set(), sub = set => fn => { set.add(fn); return () => set.delete(fn); };
  let mode = 'auto', rung = 7;
  function apply(p, s) {
    const changed = PRESETS[p] !== preset; preset = PRESETS[p]; scale = s;
    engine.quality = p; engine.preset = preset; engine.scale = s;
    fitKey = ''; resize(true);
    if (changed) for (const f of onQuality) { try { f(p, preset); } catch (e) { console.error(e); } }
  }
  function setQuality(q) {
    mode = PRESETS[q] ? q : 'auto'; engine.mode = mode;
    if (mode !== 'auto' && mode !== 'low') return apply(mode, 1);
    let saved = null; try { saved = JSON.parse(localStorage.getItem('sbs.auto') || 'null'); } catch { }
    rung = saved && saved.gpu === name && saved.of === LADDER.length && LADDER[saved.rung] ? saved.rung : guessRung(name, touch);
    if (mode === 'low') rung = Math.min(rung, TOP_LOW);
    tune.reset(); apply(...LADDER[rung]);
  }

  // Auto: watch real frame times. Slow, and the graphics card is why: go straight to the rung whose cost fits. Up only with measured room, one rung
  // at a time, never in a fight and never back to a rung that failed.
  const tune = {
    t: [], g: [], cap: 0, slow: 0, good: 0, dropped: [], skip: 0, locked: false,
    reset() { this.t.length = this.g.length = 0; this.cap = mode === 'low' ? TOP_LOW : LADDER.length - 2; this.slow = this.good = 0; this.dropped = []; this.skip = 30; this.locked = false; },       // ultra is never picked by itself
    save() { if (mode === 'auto') try { localStorage.setItem('sbs.auto', JSON.stringify({ gpu: name, rung, of: LADDER.length })); } catch { } },
    go(to) { rung = to; this.slow = this.good = 0; this.skip = 30; this.g.length = 0; this.save(); apply(...LADDER[rung]); },
    frame(ms) {
      if ((mode !== 'auto' && mode !== 'low') || this.locked || document.hidden || engine.hold) return;
      if (ms > 200) { this.skip = 20; return; }                         // a load or a switched tab, not the graphics
      if (this.skip > 0) { this.skip--; this.g.length = 0; return; }
      this.t.push(ms); if (this.t.length < 60) return;
      const s = this.t.sort((a, b) => a - b), med = s[30], p80 = s[48], g = this.g.sort((a, b) => a - b), gpu = g.length > 2 ? g[g.length >> 1] : 0; this.t = []; this.g = [];
      if (med > 19.5 || p80 > 24 || (gpu > 14 && s[54] > 24)) {
        this.good = 0; if (rung === 0 || (gpu && gpu < BUDGET * 0.8)) return;           // slow for another reason (a busy processor, a 50 Hz screen): fewer pixels would not help
        if (gpu) { let to = rung - 1; while (to > 0 && gpu * LADDER[to][2] / LADDER[rung][2] > BUDGET) to--; this.cap = rung - 1; return this.go(to); }
        if (++this.slow < 2) return;
        // no clock on the graphics card. Two rungs down and no quicker: it is not the pixels. Go back and stay there.
        const first = this.dropped.at(-2); if (first && med > first.med * 0.93) { this.locked = true; return this.go(first.rung); }
        this.dropped.push({ rung, med }); this.cap = rung - 1; this.go(rung - (med > 34 && rung > 2 ? 2 : 1));
      } else {
        this.slow = 0; this.dropped = [];
        if (rung >= this.cap || engine.busy) return;
        const room = gpu ? gpu * LADDER[rung + 1][2] / LADDER[rung][2] < BUDGET * 0.8 : med < 9.5;                    // without a clock only a fast screen can show spare time
        this.good = room ? this.good + 1 : 0; if (this.good >= 3) this.go(rung + 1);
      }
    },
  };

  // GPU time, where the browser offers it
  let timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); let query = null, waiting = null, qn = 0, seen = 0;
  const stats = { fps: 0, ms: 0, gpuMs: 0, calls: 0, triangles: 0, geometries: 0, textures: 0, programs: 0, width: 0, height: 0, gpu: name };

  // ---- mood ----
  const fx = { storm: 0, frost: 0, grey: 0, flash: 0 }, eased = { storm: 0, frost: 0, grey: 0, flash: 0 };
  let mood = MOODS.golden;
  function setMood(id, over = {}) {
    mood = { ...(MOODS[id] || MOODS.golden), ...over }; engine.mood = mood;
    sun.color.set(mood.sun); sun.intensity = mood.sunI; sun.position.set(...mood.sunDir).normalize().multiplyScalar(80); sun.target.position.set(0, 0, 0);
    hemi.color.set(mood.sky); hemi.groundColor.set(mood.ground); hemi.intensity = mood.hemiI;
    scene.fog = new THREE.FogExp2(mood.fog, mood.fogD); scene.background = new Color(mood.fog); fitKey = '';
    setGrade(mood);
  }
  function setGrade(g) {
    const u = mats.grade.uniforms; Object.assign(mood, g);
    u.uShadowTint.value.set(...mood.shadowTint); u.uHighTint.value.set(...mood.highTint); u.uAoTint.value.set(...mood.ao);
    u.uExposure.value = mood.exposure; u.uContrast.value = mood.contrast; u.uSat.value = mood.saturation; u.uVignette.value = mood.vignette;
  }

  // ---- lamps ----
  // Every point light costs every pixel, so a level may hang up as many as it likes and only the few that matter from here are lit.
  // The level keeps its own lights (hidden) and goes on moving and flickering them; a fixed set of real ones follows. The number
  // never changes during a match: changing it would rebuild every shader.
  let lamps = [], slots = []; const lampAt = new Vector3();
  function poolLights(root) {
    freeLamps(); const found = []; root?.traverse(o => { if (o.isPointLight && !o.castShadow && !o.userData.keep) found.push(o); });
    if (found.length <= preset.lights) return found.length;
    lamps = found.map(light => { light.visible = false; return { light, score: 0, slot: null }; });
    slots = Array.from({ length: preset.lights }, () => { const light = new THREE.PointLight(0xffffff, 0, 10, 2); light.name = 'lamp'; light.userData.keep = true; scene.add(light); return { light, lamp: null, gain: 0 }; });
    lampFrame(10); return lamps.length;
  }
  function freeLamps() { for (const s of slots) { s.light.removeFromParent(); s.light.dispose(); } slots = []; lamps = []; }
  function lampFrame(dt) {
    if (!slots.length) return;
    for (const l of lamps) {
      const o = l.light; o.getWorldPosition(lampAt); const reach = o.distance || 14; let on = o.intensity > 0; for (let p = o.parent; p && on; p = p.parent) on = p.visible;
      const d = lampAt.distanceTo(camera.position), behind = v.copy(lampAt).sub(camera.position).dot(camera.getWorldDirection(dir)) < -reach;
      l.score = !on || behind ? 0 : o.intensity * reach / (20 + d * d) * (l.slot ? 1.35 : 1);
    }
    const best = lamps.slice().sort((a, b) => b.score - a.score).slice(0, slots.length).filter(l => l.score > 0);
    for (const s of slots) if (s.lamp && !best.includes(s.lamp)) { s.gain -= dt * 4; if (s.gain <= 0) { s.lamp.slot = null; s.lamp = null; s.gain = 0; } } else if (s.lamp) s.gain = Math.min(1, s.gain + dt * 4);
    for (const l of best) if (!l.slot) { const s = slots.find(s => !s.lamp); if (s) { s.lamp = l; l.slot = s; s.gain = dt > 5 ? 1 : 0; } }
    for (const s of slots) { const o = s.lamp?.light; if (!o) { s.light.intensity = 0; continue; } o.getWorldPosition(s.light.position); s.light.color.copy(o.color); s.light.intensity = o.intensity * s.gain; s.light.distance = o.distance; s.light.decay = o.decay; }
  }

  let t = 0, frameNo = 0, lost = false;
  function render(dt = 1 / 60) {
    if (lost) return;
    dt = Math.min(dt, 0.1); t += dt; frameNo++;
    for (const f of onFrame) { try { f(dt, t); } catch (e) { console.error(e); } }
    for (const k in eased) eased[k] = Math.abs(fx[k] - eased[k]) < 0.0005 ? fx[k] : damp(eased[k], fx[k], 4, dt);
    eased.flash = fx.flash; fx.flash = Math.max(0, fx.flash - dt * 2.6);              // set it once, it fades by itself
    renderer.info.reset();
    lampFrame(dt || 1 / 60); fitShadow();
    if (frameNo % preset.shadowEvery === 0 || engine.snapShadow) { renderer.shadowMap.needsUpdate = true; engine.snapShadow = false; }

    if (timer && !waiting && !query && qn++ % 8 === 0) { query = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, query); }
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
    stats.calls = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles;

    if (preset.ao) {
      const u = mats.ao.uniforms, p = camera.projectionMatrix.elements;
      u.tDepth.value = rt.depthTexture; u.uInv.value.copy(camera.projectionMatrixInverse); u.uProj.value.set(p[0], p[5], 0, 0); u.uSize.value.set(aoA.width, aoA.height); u.uFull.value.set(rw, rh); u.uEye.value = camera.matrixWorld;
      draw(mats.ao, aoA);
      const b = mats.blur.uniforms;
      b.tAO.value = aoA.texture; b.uDir.value.set(1 / aoA.width, 0); draw(mats.blur, aoB);
      b.tAO.value = aoB.texture; b.uDir.value.set(0, 1 / aoA.height); draw(mats.blur, aoA);
    }
    const g = mats.grade.uniforms;
    { // bloom
      const a = mats.first.uniforms, d = mats.down.uniforms, u = mats.up.uniforms;
      a.tIn.value = rt.texture; a.uPx.value.set(1 / rw, 1 / rh); a.uKnee.value.set(mood.threshold, 0.45, mood.exposure); draw(mats.first, chain[0]);
      for (let i = 1; i < chain.length; i++) { d.tIn.value = chain[i - 1].texture; d.uPx.value.set(1 / chain[i - 1].width, 1 / chain[i - 1].height); draw(mats.down, chain[i]); }
      let from = chain.at(-1);
      for (let i = chain.length - 2; i >= 0; i--) { u.tIn.value = from.texture; u.tBase.value = chain[i].texture; u.uPx.value.set(1 / from.width, 1 / from.height); u.uMix.value = 0.92; draw(mats.up, ups[i]); from = ups[i]; }
      g.tBloom.value = from.texture; g.uBloom.value = mood.bloom * (1 - eased.storm * 0.4);
    }
    g.tScene.value = rt.texture; g.tAO.value = aoA?.texture ?? null; g.uSize.value.set(rw, rh);
    g.uStorm.value = eased.storm; g.uFrost.value = eased.frost; g.uGrey.value = eased.grey; g.uFlash.value = eased.flash; g.uTime.value = t % 512; g.uAspect.value = cssW / cssH;
    draw(mats.grade, ldr);
    if (ldr) { mats.fxaa.uniforms.tIn.value = ldr.texture; mats.fxaa.uniforms.uPx.value.set(1 / rw, 1 / rh); draw(mats.fxaa, null); }
    renderer.setRenderTarget(null);

    if (query) { gl.endQuery(timer.TIME_ELAPSED_EXT); waiting = query; query = null; }
    else if (waiting && gl.getQueryParameter(waiting, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(waiting, gl.QUERY_RESULT) / 1e6; stats.gpuRaw = ms; tune.g.push(ms); if (++seen > 4) stats.gpuMs = stats.gpuMs ? stats.gpuMs * 0.8 + ms * 0.2 : ms; }
      gl.deleteQuery(waiting); waiting = null;
    }
    const m = renderer.info.memory; stats.geometries = m.geometries; stats.textures = m.textures; stats.programs = renderer.info.programs?.length ?? 0; stats.width = rw; stats.height = rh;
  }

  let last = 0;
  // The page's frame loop reports real time here (render() itself may be stepped by tests).
  function clock(now) { const ms = now - last; last = now; if (ms > 0 && ms < 1000) { stats.ms = stats.ms ? stats.ms * 0.95 + ms * 0.05 : ms; stats.fps = 1000 / stats.ms; tune.frame(ms); } }

  // Compile every shader and push every mesh and texture to the card now, so that the first look around a level does not stutter.
  async function prewarm() {
    if (lost) return;
    fitShadow(); scene.updateMatrixWorld(true);
    renderer.setRenderTarget(rt);
    try { await renderer.compileAsync(scene, camera); } catch (e) { console.warn('prewarm', e); }
    if (lost) return;
    // Draw everything once, hidden things and what is behind us included (but no hidden light: the number of lights is part of every shader).
    const cull = [], hidden = [], textures = new Set();
    scene.traverse(o => { if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; } if (!o.visible && !o.isLight) { hidden.push(o); o.visible = true; }
      for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture) textures.add(m[k]); });
    for (const x of textures) if (x.image && !x.isRenderTargetTexture) try { renderer.initTexture(x); } catch { }
    engine.snapShadow = true; render(0); for (const o of cull) o.frustumCulled = true; for (const o of hidden) o.visible = false;
    engine.snapShadow = true; tune.skip = 60; tune.t.length = tune.g.length = 0;
  }

  const events = new EventTarget();
  const onLost = e => { e.preventDefault(); lost = true; events.dispatchEvent(new Event('lost')); };
  const onBack = () => { lost = false; timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'); query = waiting = null; fitKey = ''; sun.shadow.map?.dispose(); sun.shadow.map = null; resize(true); events.dispatchEvent(new Event('restored')); };
  canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onBack);
  const ro = new ResizeObserver(() => resize()); ro.observe(canvas.parentElement || canvas);
  const onWin = () => resize(); addEventListener('resize', onWin);

  const engine = {
    THREE, renderer, scene, camera, sun, hemi, fx, stats, mood, events, texel: 0.02, quality: 'high', preset, scale, mode, hold: false, busy: false, snapShadow: true,
    gpu: name, setQuality, setMood, setGrade, onFrame: sub(onFrame), onQuality: sub(onQuality), render, clock, prewarm, resize, poolLights,
    setArea(a) { Object.assign(area, { margin: 5, h: 7 }, a); fitKey = ''; },
    get lost() { return lost; },
    get size() { return { w: cssW, h: cssH, rw, rh }; },
    dispose() {
      ro.disconnect(); removeEventListener('resize', onWin); canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onBack);
      freeLamps(); freeTargets(); for (const k in mats) mats[k].dispose(); mats.grade.uniforms.tFrost.value.dispose(); quad.geometry.dispose(); sun.shadow.map?.dispose(); renderer.dispose();
    },
  };
  setMood('golden'); setQuality(quality);
  return engine;
}
