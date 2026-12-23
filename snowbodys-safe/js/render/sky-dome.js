// The dome. The costly part (ray-marched clouds, the aurora, glow) is painted into a panorama a few strips a frame and
// blended between two finished pictures, so it moves smoothly and costs next to nothing. Stars, sun and moon are drawn sharp on top.
import * as THREE from 'three';
import { atmo, ATMO_FN } from './sky-fog.js';

const TRI = /* glsl */`varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

// A small tiling block of noise: r billowy cloud shape, g fine value noise, b smooth value noise, a cells.
const NOISE = /* glsl */`
precision highp float; varying vec2 vUv; uniform float uZ;
vec3 h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn(vec3 p, float n){ vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); float r = 0.;
  for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); vec3 w = mix(1. - f, f, o); r += w.x * w.y * w.z * h3(mod(i + o, n) + n * 1.7).x; } return r; }
float cells(vec3 p, float n){ vec3 i = floor(p), f = fract(p); float d = 1.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), r = o + h3(mod(i + o, n) + n) - f; d = min(d, dot(r, r)); } return 1. - sqrt(d); }
void main(){ vec3 p = vec3(vUv, uZ);
  float s = vn(p * 4., 4.) * .5 + vn(p * 8., 8.) * .28 + vn(p * 16., 16.) * .15 + vn(p * 32., 32.) * .07;
  float w = cells(p * 5., 5.) * .6 + cells(p * 10., 10.) * .28 + cells(p * 20., 20.) * .12;
  float fine = vn(p * 16., 16.) * .55 + vn(p * 32., 32.) * .45;
  gl_FragColor = vec4(clamp((s - .28) * 1.9 * .5 + w * .5, 0., 1.), fine, vn(p * 8., 8.), w); }`;

const PANO = /* glsl */`
precision highp float; precision highp sampler3D;
varying vec2 vUv; uniform vec4 uAtmo[7]; uniform sampler3D uNoise; uniform float uT, uCover, uDense, uCirrus, uAurora, uMilky, uSpeed, uRays;
uniform vec3 uZenith, uBelt, uLit, uShade, uCirrusCol, uGlow2; uniform vec2 uWind;
${ATMO_FN}
// ray starts differ in a 2 x 2 pattern; the dome averages 2 x 2 texels, which cancels it: four times the steps for free
float jitter(){ ivec2 p = ivec2(gl_FragCoord.xy) & 1; return (float((p.x ^ p.y) * 2 + p.y) + .5) * .25; }
vec4 n3(vec3 p){ return textureLod(uNoise, p, 0.); }

float cloud(vec3 p, float h, bool fine){          // p in km, h 0..1 through the layer
  vec3 q = vec3(p.x, p.y * 1.4, p.z) * .115 + vec3(uWind.x, 0., uWind.y) * uT * uSpeed * .00035;
  float big = n3(q * .27 + .31).b, s = n3(q).r;
  float shape = smoothstep(0., .22, h) * smoothstep(1., .42, h);
  float d = s * .72 + big * .5 - (1.02 - uCover * .72) - (1. - shape) * .32;
  if (fine && d > 0.) { d -= (1. - n3(q * 3.7 + vec3(0., -uT * .0004, 0.)).a) * .20 * (1. - d); d -= (1. - n3(q * 11. + .4).g) * .05; }
  return clamp(d * 4.2, 0., 1.);
}

vec4 clouds(vec3 dir){
  if (uCover < .01 || dir.y < .012) return vec4(0., 0., 0., 1.);
  float y = dir.y + .035, t0 = 1.15 / y, t1 = 2.05 / y, far = exp(-max(t0 - 6., 0.) * .055);
  vec3 sun = normalize(uAtmo[0].xyz + vec3(0., .05, 0.));
  float dt = (t1 - t0) / float(STEPS), T = 1.; vec3 acc = vec3(0.);
  float j0 = jitter(), t = t0 + dt * j0;
  float mu = dot(dir, uAtmo[0].xyz), fwd = .30 + 1.1 * pow(max(mu, 0.), 6.) + 2.2 * pow(max(mu, 0.), 40.);
  float open = 1. - .85 * smoothstep(.955, .992, mu);                       // never in front of the sun or moon itself
  float stepK = min(dt, 1.4) * 2.3 * uDense;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = dir * t; p.y = 1.15 + .9 * (float(i) + j0) / float(STEPS); float h = (float(i) + j0) / float(STEPS);
    float d = cloud(p, h, true) * open;
    if (d > .004) {
      float o = 0.;
      for (int k = 1; k <= LIGHT; k++) { float s = float(k * k) * .13; vec3 q = p + sun * s; float hh = h + sun.y * s / .9; if (hh < 1.) o += cloud(q, hh, false) * s; }
      float lit = exp(-o * 2.6) + .28 * exp(-o * .6);
      vec3 c = uLit * lit * (fwd + .38) * (1. - .55 * exp(-d * 5.)) + uShade * (.65 + .6 * h);
      float a = 1. - exp(-d * stepK); acc += c * a * T; T *= 1. - a; if (T < .02) break;
    }
    t += dt;
  }
  vec3 hz = skHaze(dir);
  acc = mix(hz * (1. - T), acc, far); return vec4(acc, T);
}

vec4 cirrus(vec3 dir){
  if (uCirrus < .01 || dir.y < .01) return vec4(0., 0., 0., 1.);
  vec2 p = dir.xz / (dir.y + .16) * 5.; vec2 w = vec2(uWind.x, uWind.y) * uT * uSpeed * .0006;
  mat2 r = mat2(.88, .47, -.47, .88); p = r * p;
  float bend = n3(vec3(p * .012, .2)).b * 2.4;
  float a = n3(vec3(p.x * .020 + bend * .16, p.y * .062 + bend * .26, .5) + vec3(w, 0.)).r;
  float b = n3(vec3(p.x * .06 + bend * .4, p.y * .17 + bend * .6, .8) + vec3(w * 2., 0.)).g;
  float big = n3(vec3(p * .017 + 3.1, .11)).b;
  float d = smoothstep(.42, .95, a * .75 + b * .35 + (big - .5) * .75) * uCirrus * smoothstep(.02, .16, dir.y);
  float mu = max(dot(dir, uAtmo[0].xyz), 0.);
  d *= .62; return vec4(uCirrusCol * d * (.55 + .9 * pow(mu, 3.) + 1.6 * pow(mu, 24.)), 1. - d * .7);
}

// Curtains of light. Three long folded sheets hang between 100 and 280 km; the eye looks up through them.
vec3 aurora(vec3 dir){
  if (uAurora < .01 || dir.y < .015) return vec3(0.);
  vec3 sum = vec3(0.); float jit = jitter(), t = uT;
  for (int i = 0; i < AUR; i++) {
    float f = (float(i) + jit) / float(AUR), h = 1. + 1.9 * f * f; vec2 q = dir.xz / (dir.y + .045) * h;
    float df = 2. * f + .12;
    vec3 col = mix(vec3(.10, 1., .42), vec3(.08, .62, .80), smoothstep(1.12, 1.65, h));
    col = mix(col, vec3(.52, .16, .92), smoothstep(1.45, 2.3, h)) + vec3(.95, .12, .42) * exp(-(h - 1.) * 26.) * .9;
    float up = smoothstep(1., 1.035, h) * (exp(-(h - 1.) * 3.1) * 1.15 + .10 * exp(-(h - 1.) * .9));
    float s = 0.;
    for (int k = 0; k < 3; k++) {
      float K = float(k), z0 = K < .5 ? 2.7 : K < 1.5 ? -2.5 : .25;
      float along = q.x * .94 + q.y * .22 * (K - 1.), across = q.y - z0 + q.x * (.20 - .17 * K);
      vec4 a = n3(vec3(along * .032 + K * .37, t * .0021 + K * .21, .5)), b = n3(vec3(along * .115 + K * .11, t * .0062 + K * .3, .13));
      across += (a.b - .5) * 4.6 + (b.b - .5) * 1.15;
      // small tight folds that travel along the sheet
      across += .10 * sin(along * 4.6 + t * .32 + a.b * 14.) + .035 * sin(along * 13. - t * .55 + b.b * 16.);
      float thin = 1. / (1. + across * across * 210.) + .16 * exp(-abs(across) * 3.4) * step(0., across + .06);
      float ray = n3(vec3(along * .85 + across * .1, t * .011, .27 + K * .2)).b * .55 + n3(vec3(along * 2.6, t * .025, .6 + K * .13)).g * .45;
      ray = .16 + 2.3 * pow(smoothstep(.24, .80, ray), 2.1);
      float patchy = smoothstep(.30, .72, n3(vec3(along * .055 - t * .0035, t * .0028, K * .31 + .05)).b);
      float ends = exp(-q.x * q.x * .010) ;
      s += thin * ray * (.16 + patchy * 1.25) * ends * (K > 1.5 ? .6 : 1.);
    }
    sum += col * up * s * df;
  }
  return sum / float(AUR) * 5.2 * uAurora * smoothstep(.015, .15, dir.y);
}

void main(){
  float az = (vUv.x - .5) * 6.2831853, el = vUv.y * vUv.y * 1.5707963;
  vec3 dir = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
  vec3 c = skHaze(dir); c = mix(c, uZenith, smoothstep(.12, .86, dir.y));
  float mu = dot(dir, uAtmo[0].xyz);
  // across from a low sun: the earth's own shadow, blue, with a rose band above it
  float back = smoothstep(.1, -.9, dot(normalize(dir.xz + 1e-5), normalize(uAtmo[0].xz + 1e-5)));
  c += uBelt * back * exp(-pow((dir.y - .16) / .085, 2.)); 
  vec3 sx = normalize(cross(vec3(0., 1., 0.), uAtmo[0].xyz)), sy = cross(uAtmo[0].xyz, sx); float fan = atan(dot(dir, sy), dot(dir, sx));
  float beam = n3(vec3(fan * .3183, uT * .0016, .3)).b * .6 + n3(vec3(fan * 1.5915, .7, uT * .0025)).b * .4;     // rays fanning out through the clouds
  c *= 1. + uRays * (smoothstep(.25, .75, beam) - .42) * pow(max(mu, 0.), 7.) * smoothstep(.9995, .96, mu);
  c += uGlow2 * (pow(max(mu, 0.), 90.) * 1.0 + pow(max(mu, 0.), 900.) * 2.2);
  if (uMilky > .01) { vec3 n = normalize(vec3(.62, .38, -.42)); float b = dot(dir, n); vec4 m = n3(dir * .9 + .2), m2 = n3(dir * 2.3);
    float band = exp(-b * b * 16.) * smoothstep(.25, .85, m.r * .7 + m2.g * .5) * (1. - .7 * smoothstep(.5, .8, m2.r) * exp(-b * b * 90.));
    c += vec3(.050, .062, .105) * band * uMilky * smoothstep(.05, .4, dir.y); }
  c += aurora(dir);
  float T = 1.; vec4 ci = cirrus(dir); c = c * ci.a + ci.rgb; T *= ci.a;
  vec4 cl = clouds(dir); c = c * cl.a + cl.rgb; T *= cl.a;
  // all of it rests on the haze, so the join with fogged land cannot be seen
  gl_FragColor = vec4(mix(skHaze(dir), c, smoothstep(0., .05, dir.y)), T);
}`;

const DOME_V = /* glsl */`varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const PANO_AT = /* glsl */`
vec4 panoAt(vec3 d){ float e = sqrt(asin(clamp(d.y, 0., 1.)) / 1.5707963); vec2 u = vec2(atan(d.x, d.z) / 6.2831853 + .5, max(e, .002));
  vec2 q = .5 / uPano; vec4 a = vec4(0.), b = a;
  for (int i = 0; i < 4; i++) { vec2 o = u + q * vec2(float(i & 1) * 2. - 1., float(i >> 1) * 2. - 1.); o.y = max(o.y, q.y); a += textureLod(uA, o, 0.); b += textureLod(uB, o, 0.); }
  return mix(a, b, uMix) * .25; }`;
const DOME_F = /* glsl */`
precision highp float; precision highp sampler3D;
varying vec3 vDir; uniform vec4 uAtmo[7]; uniform sampler2D uA, uB; uniform vec2 uPano; uniform sampler3D uNoise; uniform float uMix, uStars, uTime, uMoon, uDiscCos, uOver; uniform vec3 uDisc;
${ATMO_FN}${PANO_AT}
vec3 h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
vec3 stars(vec3 d, float n, float keep, float px){
  vec3 p = d * n, i = floor(p), r = h3(i); if (r.x > keep) return vec3(0.);
  vec3 r2 = h3(i + 71.); vec3 c = i + .3 + .4 * r2; c = normalize(c);          // the star sits on the sphere inside this cell
  float dist = length(c - d), size = max(px * .85, .00062 + .0009 * pow(r2.z, 8.));
  float mag = .10 + 2.4 * pow(r.y, 9.);
  float tw = 1. + .45 * sin(uTime * (2. + 5. * r.z) + r.y * 40.) * (1. - d.y);
  return mix(vec3(1., .78, .58), vec3(.66, .80, 1.), r.z) * mag * tw * smoothstep(size, size * .25, dist) * min(1., .0011 / size); }
void main(){
  vec3 d = normalize(vDir); vec4 p = panoAt(d); vec3 c = d.y > 0. ? p.rgb : skHaze(d);
  float px = length(fwidth(d));
  if (uStars > .01 && d.y > 0.) { float up = smoothstep(.02, .30, d.y); c += (stars(d, 46., .20, px) + stars(d, 97., .11, px) * .5) * uStars * up * p.a * p.a; }
  vec3 s = uAtmo[0].xyz; float m = dot(d, s);
  if (uDiscCos < 1. && m > uDiscCos - .01) {
    float R = sqrt(1. - uDiscCos * uDiscCos); vec3 x = normalize(cross(vec3(0., 1., 0.), s)), y = cross(s, x); vec2 q = vec2(dot(d, x), dot(d, y)) / R; float r = length(q), aa = px / R + .02;
    float disc = smoothstep(1. + aa, 1. - aa, r);
    if (uMoon > 0.) {        // a real ball: lit from the side for a crescent, dark seas, a few bright craters
      vec3 n = vec3(q, sqrt(max(1. - r * r, 0.))); float a = (1. - uMoon) * 3.14159; vec3 l = vec3(sin(a) * .8, sin(a) * .6, cos(a));
      float seas = texture(uNoise, n * .21 + .37).b * .7 + texture(uNoise, n * .43 + .1).r * .4, rough = texture(uNoise, n * 1.1).g;
      float alb = mix(.42, 1., smoothstep(.40, .66, seas)) * (.86 + .28 * rough);
      float lit = smoothstep(-.03, .16, dot(n, l));
      c = mix(c, c * .75 + uDisc * alb * (lit + .003), disc * p.a);
    } else c += uDisc * disc * (.55 + .45 * sqrt(max(1. - r * r, 0.))) * p.a * p.a * smoothstep(-.02, .03, d.y);
  }
  c = mix(skStorm(d), c, uOver);
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// For reflections and soft light: the panorama above, lit snow below, no sun disc.
const ENV_F = /* glsl */`
precision highp float; varying vec3 vDir; uniform vec4 uAtmo[7]; uniform sampler2D uA, uB; uniform vec2 uPano; uniform float uMix; uniform vec3 uGround;
${ATMO_FN}${PANO_AT}
void main(){ vec3 d = normalize(vDir); vec3 c = min(panoAt(d).rgb, vec3(3.)); c = mix(c, mix(skHaze(vec3(d.x, 0., d.z)), uGround, smoothstep(0., .22, -d.y)), smoothstep(.01, -.01, d.y)); gl_FragColor = vec4(c, 1.); }`;

const SIZES = [[1024, 320, 12, 14, 2, 26], [1536, 448, 14, 18, 3, 36], [2048, 640, 14, 24, 4, 52], [2560, 768, 14, 28, 4, 64]];   // w, h, strips, steps, light steps, aurora steps

export function createDome(renderer, P, wind) {
  const flat = new THREE.Scene(), cam = new THREE.Camera(); flat.matrixWorldAutoUpdate = false;
  const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
  tri.frustumCulled = false; flat.add(tri);
  const pass = (fs, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: TRI, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
  const v3 = a => ({ value: new THREE.Vector3(...a) });
  const draw = (mat, target, layer) => {
    const old = renderer.getRenderTarget(), clear = renderer.autoClear; renderer.autoClear = false;
    tri.material = mat; renderer.setRenderTarget(target, layer); renderer.render(flat, cam);
    renderer.setRenderTarget(old); renderer.autoClear = clear;
  };

  const N = 64, noise = new THREE.WebGL3DRenderTarget(N, N, N, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  noise.texture.wrapS = noise.texture.wrapT = noise.texture.wrapR = THREE.RepeatWrapping;
  const nm = pass(NOISE, { uZ: { value: 0 } });
  const makeNoise = () => { for (let z = 0; z < N; z++) { nm.uniforms.uZ.value = (z + 0.5) / N; draw(nm, noise, z); } };
  makeNoise();

  const cl = P.cloud;
  const pu = { uAtmo: { value: atmo }, uNoise: { value: noise.texture }, uT: { value: 0 }, uCover: { value: cl.cover }, uDense: { value: cl.dense }, uCirrus: { value: cl.cirrus }, uAurora: { value: P.aurora }, uMilky: { value: P.milky },
    uSpeed: { value: cl.speed }, uRays: { value: P.rays || 0 }, uZenith: v3(P.zenith), uBelt: v3(P.belt), uLit: v3(cl.lit), uShade: v3(cl.shade), uCirrusCol: v3(cl.cirrusCol), uGlow2: v3(P.glow), uWind: { value: new THREE.Vector2(wind.x || 1, wind.z || 0.4) } };
  const pano = pass(PANO, pu, { STEPS: 24, LIGHT: 4, AUR: 42 });

  const du = { uAtmo: { value: atmo }, uA: { value: null }, uB: { value: null }, uPano: { value: new THREE.Vector2(1, 1) }, uNoise: { value: noise.texture }, uMix: { value: 0 }, uStars: { value: P.stars }, uTime: { value: 0 }, uMoon: { value: P.moon },
    uDiscCos: { value: P.discSize ? Math.cos(P.discSize * Math.PI / 180) : 2 }, uOver: { value: 1 }, uDisc: v3(P.discCol) };
  const mat = new THREE.ShaderMaterial({ vertexShader: DOME_V, fragmentShader: DOME_F, uniforms: du, side: THREE.BackSide, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat); mesh.frustumCulled = false; mesh.name = 'sky'; mesh.renderOrder = 900;   // after everything solid, so hidden sky costs nothing
  mesh.raycast = () => {};

  let targets = [], strips = 10, strip = 0, cur = 0, level = -1;           // targets[cur], [cur+1] are on show, [cur+2] is being painted
  function paint(rt, from, to) {
    const h = rt.height, y0 = Math.floor(h * from / strips), y1 = Math.floor(h * to / strips);
    rt.scissorTest = true; rt.scissor.set(0, y0, rt.width, y1 - y0); draw(pano, rt); rt.scissorTest = false;
  }
  function setLevel(l, t) {
    if (l === level) return; level = l;
    const [w, h, s, steps, light, aur] = SIZES[l]; for (const x of targets) x.dispose(); strips = s; du.uPano.value.set(w, h);
    targets = [0, 1, 2].map(() => { const x = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); x.texture.wrapS = THREE.RepeatWrapping; return x; });
    Object.assign(pano.defines, { STEPS: steps, LIGHT: light, AUR: aur }); pano.needsUpdate = true;
    repaint(t);
  }
  function repaint(t) {
    cur = 0; strip = 0; pu.uT.value = t; paint(targets[0], 0, strips); paint(targets[1], 0, strips);
    du.uA.value = targets[0].texture; du.uB.value = targets[1].texture; du.uMix.value = 0;
  }

  let envRT = null; const pm = new THREE.PMREMGenerator(renderer);
  function environment() {
    const m = new THREE.ShaderMaterial({ vertexShader: DOME_V, fragmentShader: ENV_F, side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { uAtmo: du.uAtmo, uA: du.uA, uB: du.uB, uPano: du.uPano, uMix: du.uMix, uGround: v3(P.ground) } });
    const g = new THREE.SphereGeometry(10, 32, 24), s = new THREE.Scene(); s.add(new THREE.Mesh(g, m));
    const was = renderer.toneMapping, old = renderer.getRenderTarget(); renderer.toneMapping = THREE.NoToneMapping;
    envRT?.dispose(); envRT = pm.fromScene(s, 0, 0.1, 100); renderer.toneMapping = was; renderer.setRenderTarget(old); g.dispose(); m.dispose();
    return envRT.texture;
  }

  return {
    mesh, noise: noise.texture, setLevel, environment,
    restore(t) { makeNoise(); repaint(t); },                                // the graphics card forgot everything
    update(t, seen) {
      du.uTime.value = t; du.uOver.value = seen;
      if (seen < 0.004) return;                                              // lost in the storm: paint nothing
      if (strip === 0) pu.uT.value = t;
      paint(targets[(cur + 2) % 3], strip, strip + 1); strip++; du.uMix.value = strip / strips;
      if (strip === strips) { strip = 0; cur = (cur + 1) % 3; du.uA.value = targets[cur].texture; du.uB.value = targets[(cur + 1) % 3].texture; du.uMix.value = 0; }
    },
    dispose() { for (const x of targets) x.dispose(); noise.dispose(); envRT?.dispose(); pm.dispose(); nm.dispose(); pano.dispose(); mat.dispose(); mesh.geometry.dispose(); tri.geometry.dispose(); },
  };
}
