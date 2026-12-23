// Volumetric clouds raymarched into a panorama, a few small tiles per frame. Two snapshots are kept; the dome slides both
// along the wind and cross-fades, so the sky moves smoothly while the expensive march is spread over many seconds.
// Owner: sky. Lengths in metres.
import * as THREE from 'three';
import { PANO_GLSL, FSQ_VERT } from './sky-atmos.js';

const NOISE = /* glsl */`
precision highp float; precision highp int;
uvec3 pcg3(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 h3(ivec3 p, int per){ p = ((p % per) + per) % per; return vec3(pcg3(uvec3(p) + uvec3(7u, 31u, uint(per))))*(1.0/4294967295.0); }
float perlin(vec3 x, int per){
  ivec3 i = ivec3(floor(x)); vec3 f = fract(x), w = f*f*f*(f*(f*6.0 - 15.0) + 10.0); float r = 0.0;
  for (int k = 0; k < 8; k++){ ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); vec3 g = normalize(h3(i + o, per)*2.0 - 1.0 + 1e-4), m = mix(1.0 - w, w, vec3(o)); r += dot(g, f - vec3(o))*m.x*m.y*m.z; }
  return r;
}
float worley(vec3 x, int per){
  ivec3 i = ivec3(floor(x)); vec3 f = fract(x); float d = 9.0;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++){ ivec3 o = ivec3(a, b, c); vec3 v = vec3(o) + h3(i + o, per) - f; d = min(d, dot(v, v)); }
  return 1.0 - clamp(sqrt(d), 0.0, 1.0);
}
float pf(vec3 p, int f, int oct){ float s = 0.0, a = 0.5, n = 0.0; for (int i = 0; i < oct; i++){ s += perlin(p*float(f), f)*a; n += a; a *= 0.5; f *= 2; } return s/n; }
float wf(vec3 p, int f){ return worley(p*float(f), f)*0.625 + worley(p*float(f*2), f*2)*0.25 + worley(p*float(f*4), f*4)*0.125; }
float rm(float x, float a, float b, float c, float d){ return c + (x - a)/(b - a)*(d - c); }
`;
// R: Perlin-Worley body, G: billow detail, B: smooth warp noise
const VOL_FRAG = NOISE + /* glsl */`
varying vec2 vUv; uniform float uZ;
void main(){
  vec3 p = vec3(vUv, uZ);
  float pn = clamp(pf(p, 4, 5)*0.9 + 0.5, 0.0, 1.0), w = wf(p, 5);
  float body = clamp(rm(pn, 0.0, 1.0, w*0.72, 1.0), 0.0, 1.0); body = clamp(rm(body, (1.0 - wf(p, 9))*0.32, 1.0, 0.0, 1.0), 0.0, 1.0);
  gl_FragColor = vec4(body, wf(p, 10), clamp(pf(p, 3, 4)*0.9 + 0.5, 0.0, 1.0), wf(p, 3));
}`;
// Flat tileable noise: R fbm, G ridged streaks, B cells, A second fbm. Used by cirrus, aurora, moon and milky way.
const FLAT_FRAG = NOISE + /* glsl */`
varying vec2 vUv;
void main(){
  vec3 p = vec3(vUv, 0.37);
  float a = pf(p, 4, 7)*0.95 + 0.5, w = pf(p + 0.31, 3, 4);
  float r = 0.0, am = 0.5; int f = 4; for (int i = 0; i < 6; i++){ r += (1.0 - abs(perlin((p + vec3(w*0.12, w*0.05, 0.0))*float(f), f))*2.2)*am; am *= 0.5; f *= 2; }
  gl_FragColor = vec4(clamp(a, 0.0, 1.0), clamp(r, 0.0, 1.0), wf(p, 8), clamp(pf(p + 0.53, 5, 7)*0.95 + 0.5, 0.0, 1.0));
}`;
// Weather: R = where clouds stand, G = how tall they grow, tileable
const WEATHER_FRAG = NOISE + /* glsl */`
varying vec2 vUv; uniform float uSeed;
void main(){
  vec3 p = vec3(vUv, fract(uSeed*0.137));
  vec3 q = p + vec3(pf(p + 0.2, 6, 3), pf(p + 0.7, 6, 3), 0.0)*0.035;
  float big = clamp(pf(q, 3, 3)*1.3 + 0.5, 0.0, 1.0), cells = worley(q*13.0, 13)*0.6 + worley(q*27.0, 27)*0.4, soft = pf(q, 9, 4)*1.1 + 0.5;
  float r = big*0.42 + cells*0.42 + soft*0.22;
  float tall = clamp(pf(q + 0.41, 5, 3)*1.6 + 0.45 + (cells - 0.5)*0.7, 0.0, 1.0);
  gl_FragColor = vec4(clamp(r, 0.0, 1.0), tall, big, 1.0);
}`;

const MARCH_FRAG = /* glsl */`
precision highp float; precision highp sampler3D;
varying vec2 vUv;
uniform sampler3D uVol; uniform sampler2D uWeather, uFlat, uSkyLut;
uniform float uGain, uTime, uCover, uDensity, uBase, uThick, uType, uScale, uDetail, uHaze, uLight, uAmb, uBuild, uStretch, uSheet;
uniform float uClear, uCiCover, uCiDens, uCiScale, uCiStretch, uCiHeight, uCiRipple;
uniform vec3 uSunDir, uSunCol, uGlow, uGround; uniform vec2 uWind, uPx; uniform int uSteps, uRays;
${PANO_GLSL}
const float ER = 6360000.0;
float sat(float x){ return clamp(x, 0.0, 1.0); }
float rm(float x, float a, float b){ return clamp((x - a)/(b - a), 0.0, 1.0); }
float shell(vec3 d, float H){ float c2 = 1.0 - d.y*d.y; return 2.0*H/(d.y + sqrt(d.y*d.y + 2.0*H*c2/ER)); }
float altOf(vec3 p){ return p.y + dot(p.xz, p.xz)/(2.0*ER); }
vec2 windDir(){ return normalize(uWind + 1e-4); }
vec2 stretchXZ(vec2 p){ vec2 w = windDir(); return vec2(dot(p, w)/uStretch, dot(p, vec2(-w.y, w.x))); }

// lod 0 = full detail, 1 = body only
float density(vec3 p, float lod, out float h){
  h = (altOf(p) - uBase)/uThick;
  if (h <= 0.0 || h >= 1.0) return 0.0;
  float dist = length(p.xz);
  vec3 q = p; q.xz -= uWind*uTime; q.xz = stretchXZ(q.xz); 
  vec4 w = texture2D(uWeather, q.xz/(42000.0*uScale));
  float cov = uCover + uBuild*smoothstep(12000.0, 42000.0, dist);
  cov -= 0.16*uClear*smoothstep(0.955, 0.998, dot(normalize(p), uSunDir));
  float cell = rm(w.r, 1.0 - cov, 1.06 - cov*0.55);
  if (uSheet > 0.0) cell = mix(cell, rm(w.b*0.8 + w.r*0.35, 1.0 - cov, 1.10 - cov*0.6), uSheet);
  if (cell <= 0.0) return 0.0;
  float top = mix(0.30, 1.0, sat(w.g*uType + (uType - 0.5)*0.4))*mix(0.30, 1.0, sat(cell*1.3));
  float hh = h/top; if (hh >= 1.0) return 0.0;
  // flat base, domed crown: the cell must be stronger to reach higher
  float prof = smoothstep(0.0, mix(0.12, 0.05, uType), h)*(1.0 - pow(hh, mix(1.5, 2.6, uType)));
  vec3 bq = (q + vec3(0.0, uTime*1.2, 0.0))/(mix(8200.0, 4300.0, uSheet)*uScale);
  float body = texture(uVol, bq).r*0.87 + texture(uVol, bq*2.63 + 0.4).g*0.13;
  float d = rm(body, 1.0 - min(0.90, cell*1.25)*prof, 1.0)*mix(0.7, 1.0, cell);
  { float f = cell*1.25*prof; d = mix(rm(f*1.25 + (body - 0.55)*1.35, 0.42, 1.10)*smoothstep(0.36, 0.56, f), d, uSheet); } // no loose crumbs where only the noise peaks survive
  if (d <= 0.0) return 0.0;
  if (lod < 0.5){
    vec3 e = q/(1700.0*sqrt(uScale)) + vec3(0.0, -uTime*0.0011, uTime*0.0006);
    e += (texture(uVol, q/(3300.0*sqrt(uScale))).b - 0.5)*0.16;
    float n = texture(uVol, e).g*0.80 + texture(uVol, e*1.83 + 0.31).g*0.20;
    n = mix(1.0 - n, n, sat(h*5.0)); n = sat((n - 0.5)*1.35 + 0.5);               // wisps under the base, billows above
    d = rm(d, (1.0 - n)*0.80*uDetail*(1.0 - d*0.35) + 0.035, 1.0); d *= smoothstep(0.0, 0.09, d);
  }
  return d*mix(0.55, 1.25, sat(h*1.6));
}
float hg(float c, float g){ float g2 = g*g; return (1.0 - g2)/pow(1.0 + g2 - 2.0*g*c, 1.5); }
float phase(float c, float k){ return mix(hg(c, 0.82*k)*0.55, hg(c, 0.45*k), 0.5) + hg(c, -0.22*k)*0.28; }
float sunDepth(vec3 p, vec3 l, float j){
  float od = 0.0, s = 0.0, st = 32.0*sqrt(uScale), h;
  for (int i = 0; i < 7; i++){ vec3 q = p + l*(s + st*(0.3 + 0.7*j)); od += density(q, i < 3 ? 0.0 : 1.0, h)*st; s += st; st *= 1.85; if (altOf(q) > uBase + uThick) break; }
  return od;
}
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
vec3 sky(vec3 d){ return texture2D(uSkyLut, dirToPano(d)).rgb*uGain; }

vec4 trace(vec3 d, float jit){
  float t0 = shell(d, uBase), t1 = min(shell(d, uBase + uThick), 90000.0);
  float mu = dot(d, uSunDir), T = 1.0, depth = 0.0, wsum = 0.0; vec3 L = vec3(0.0);
  vec3 ambT = (sky(normalize(vec3(0.2, 1.0, 0.1))) + sky(normalize(vec3(-d.x, 0.9, -d.z))))*0.5;
  vec3 ambB = mix(sky(normalize(vec3(d.x, 0.12, d.z))), uGround*uSunCol + uGround*ambT*2.0, 0.45)*0.6;
  float sigma = 0.030*uDensity, far = 0.0;
  if (t0 < 85000.0){
    float t = t0 + jit*max(34.0, t0*0.006), empty = 0.0;
    for (int i = 0; i < uSteps; i++){
      if (t > t1 || T < 0.006) break;
      float dt = max(20.0*sqrt(uScale), t*0.0056)*(empty > 3.5 ? 2.6 : 1.0), h; vec3 p = d*t;
      float r = density(p, 0.0, h);
      if (r > 0.002){
        if (empty > 3.5){ t -= dt*0.62; empty = 0.0; continue; } empty = 0.0;
        float s = r*sigma, od = sunDepth(p, uSunDir, 0.35 + 0.3*jit)*sigma;
        // three orders of scattering, each flatter and deeper reaching than the last
        float lit = 0.0, a = 1.0, b = 1.0, c = 1.0;
        for (int k = 0; k < 4; k++){ lit += a*phase(mu, c)*exp(-od*b); a *= 0.56; b *= 0.36; c *= 0.55; }
        float powder = mix(1.0, 1.0 - exp(-od*2.4 - r*2.0), 0.55*sat(0.6 - mu*0.6));
        vec3 S = uSunCol*uLight*lit*0.235*powder;
        S += mix(ambB, ambT, sat(h*1.15 + 0.12))*uAmb*0.72*(0.45 + 0.55*exp(-r*1.4));
        S += uGlow*(1.0 - sat(h*1.4))*(0.35 + 0.65*pow(sat(dot(normalize(d.xz), normalize(uSunDir.xz))*0.5 + 0.5), 2.0));
        float e = exp(-s*dt), wgt = T*(1.0 - e);
        L += S*wgt; depth += t*wgt; wsum += wgt; T *= e;
      } else empty += 1.0;
      t += dt;
    }
  }
  vec3 bg = sky(d);
  float A = 1.0 - T;
  if (wsum > 0.0){ float a = exp(-pow(depth/wsum/(uHaze*1000.0), 1.35)); L = L*a + bg*A*(1.0 - a); }
  // high ice cloud: a thin sheet, combed by the wind
  if (uCiDens > 0.0 && T > 0.01){
    float tc = shell(d, uCiHeight); vec2 p = d.xz*tc - uWind*uTime*2.2, w = windDir();
    p = vec2(dot(p, w), dot(p, vec2(-w.y, w.x)))/(26000.0*uCiScale);
    vec2 wp = (texture2D(uFlat, p*0.35).ra - 0.5)*0.24;
    vec2 s = vec2(p.x/uCiStretch, p.y) + wp*vec2(0.35, 1.0);
    float zone = rm(texture2D(uFlat, p*0.21 + 0.17).a, 0.72 - uCiCover*0.55, 0.95 - uCiCover*0.35);
    float st = texture2D(uFlat, s*0.9).g*0.5 + texture2D(uFlat, vec2(s.x*2.1, s.y*3.4) + 0.3).g*0.3 + texture2D(uFlat, vec2(s.x*4.0, s.y*9.0)).r*0.2;
    float ci = pow(rm(st, 0.42, 0.92), 1.7);
    float rp = texture2D(uFlat, p*vec2(2.2, 3.0) + wp*0.6).b*0.65 + texture2D(uFlat, p*vec2(6.0, 8.0)).b*0.35;
    ci = mix(ci, pow(rm(rp, 0.36, 0.74), 1.2), uCiRipple*rm(texture2D(uFlat, p*0.3 + 0.6).r, 0.35, 0.6));
    float o = ci*zone*uCiDens; o = 1.0 - exp(-o*1.6*min(2.4, 1.0/sqrt(max(d.y, 0.05))));
    float ph = 0.34 + hg(mu, 0.72)*0.10 + hg(mu, 0.3)*0.16;
    vec3 c = uSunCol*uLight*ph*0.62 + ambT*0.5 + uGlow*0.55*pow(sat(mu*0.5 + 0.5), 3.0);
    float a = exp(-pow(tc/(uHaze*2600.0), 1.4)); c = mix(bg, c, a);
    L += T*c*o; A = 1.0 - T*(1.0 - o);
  }
  return vec4(L, A);
}
void main(){
  vec4 s = vec4(0.0);
  for (int i = 0; i < uRays; i++){
    vec2 px = gl_FragCoord.xy; float j = hash(px + float(i)*17.3);
    vec2 o = uRays > 1 ? vec2(fract(float(i)*0.7549 + 0.25), fract(float(i)*0.5698 + 0.25)) - 0.5 : vec2(0.0);
    vec3 d = panoToDir(vUv + o*uPx); d.y = max(d.y, 0.0005); d = normalize(d);
    s += trace(d, (j + float(i))/float(uRays));
  }
  gl_FragColor = s/float(uRays);
}`;

const pano = (w, h) => {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  rt.texture.wrapS = THREE.RepeatWrapping; return rt;
};

export function createClouds(renderer, fsq, { low = false } = {}) {
  const mk = (f, u = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
  // tileable noise, built once
  const N = low ? 96 : 128, vol = new THREE.WebGL3DRenderTarget(N, N, N, { depthBuffer: false });
  Object.assign(vol.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const vm = mk(VOL_FRAG, { uZ: { value: 0 } });
  const tile2 = n => { const rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; return rt; };
  const flat = tile2(1024), weather = tile2(512), wm = mk(WEATHER_FRAG, { uSeed: { value: 0 } });
  weather.texture.generateMipmaps = false; weather.texture.minFilter = THREE.LinearFilter;
  const fm = mk(FLAT_FRAG);
  // the two noise textures, drawn once their shaders have compiled
  function start() {
    for (let i = 0; i < N; i++) { vm.uniforms.uZ.value = (i + 0.5) / N; fsq(vm, vol, i); }
    fsq(fm, flat); fm.dispose(); vm.dispose();
  }

  const v = x => ({ value: x });
  const u = {
    uVol: v(vol.texture), uWeather: v(weather.texture), uFlat: v(flat.texture), uSkyLut: v(null), uGain: v(1), uTime: v(0),
    uCover: v(0), uDensity: v(1), uBase: v(0), uThick: v(0), uType: v(0), uScale: v(1), uDetail: v(1), uHaze: v(30), uLight: v(1), uAmb: v(1), uBuild: v(0), uStretch: v(1), uSheet: v(0),
    uClear: v(1), uCiCover: v(0), uCiDens: v(0), uCiScale: v(1), uCiStretch: v(1), uCiHeight: v(8000), uCiRipple: v(0),
    uSunDir: v(new THREE.Vector3()), uSunCol: v(new THREE.Vector3()), uGlow: v(new THREE.Vector3()), uGround: v(new THREE.Vector3()), uWind: v(new THREE.Vector2()), uPx: v(new THREE.Vector2()), uSteps: v(200), uRays: v(2),
  };
  const mat = mk(MARCH_FRAG, u);
  const W = low ? 2048 : 4096, H = low ? 512 : 1024, bufs = [pano(W, H), pano(W, H)], quick = pano(low ? 1024 : 2048, low ? 256 : 512);
  const TW = low ? 128 : 256, TH = 64, tiles = (W / TW) * (H / TH), PERIOD = 26, FADE = 9;
  let back = 0, done = 0, t0 = 0, snap = 0, first = true, live = false;
  const out = { uCloudA: v(quick.texture), uCloudB: v(quick.texture), uAgeA: v(0), uAgeB: v(0), uFade: v(0), uCloudH: v(2000), uCloudWind: u.uWind };
  let snapA = 0, snapB = 0, fadeStart = -1, fadeLen = 1, phase = 'march';

  function tile(rt, i) {
    const x = i % (rt.width / TW), y = Math.floor(i / (rt.width / TW));
    rt.scissorTest = true; rt.scissor.set(x * TW, y * TH, TW, TH); u.uPx.value.set(1 / rt.width, 1 / rt.height);
    fsq(mat, rt);
  }
  return {
    start, materials: [vm, fm, wm, mat],
    uniforms: out, flat: flat.texture, vol: vol.texture, W, H,
    onRefined: null,
    get refined() { return !first; },
    set(p, { sunDir, sunCol, skyLut, gain, time }) {
      const c = p.clouds, i = p.cirrus;
      wm.uniforms.uSeed.value = c.seed; fsq(wm, weather);
      u.uSkyLut.value = skyLut; u.uGain.value = gain; u.uSunDir.value.copy(sunDir); u.uSunCol.value.copy(sunCol);
      u.uCover.value = c.cover; u.uDensity.value = c.density; u.uBase.value = c.base; u.uThick.value = c.thick; u.uType.value = c.type; u.uScale.value = c.scale; u.uDetail.value = c.detail;
      u.uHaze.value = c.haze; u.uLight.value = c.light; u.uAmb.value = c.ambient; u.uBuild.value = c.horizonBuild; u.uStretch.value = c.stretch || 1; u.uSheet.value = c.sheet || 0; u.uClear.value = c.clear ?? 1; u.uGlow.value.fromArray(c.glow || [0, 0, 0]);
      u.uGround.value.fromArray(p.ground); u.uWind.value.fromArray(c.wind);
      u.uCiCover.value = i.cover; u.uCiDens.value = i.density; u.uCiScale.value = i.scale; u.uCiStretch.value = i.stretch; u.uCiHeight.value = i.height; u.uCiRipple.value = i.ripple;
      out.uCloudH.value = c.base + c.thick * 0.35;
      // the whole sky at a quarter of the pixels, at once; the full map follows over the next seconds
      const n = (quick.width / TW) * (quick.height / TH); u.uSteps.value = 130; u.uRays.value = 1; u.uTime.value = c.seed * 100;
      for (let k = 0; k < n; k++) tile(quick, k);
      out.uCloudA.value = out.uCloudB.value = quick.texture; out.uFade.value = 0; snapA = snapB = time; u.uSteps.value = 280; u.uRays.value = 4;
      first = true; live = true; back = 0; done = 0; t0 = snap = time; phase = 'march'; this.base = c.seed * 100 - time;
    },
    update(time) {
      if (!live) return;
      out.uAgeA.value = time - snapA; out.uAgeB.value = time - snapB;
      if (phase === 'march') {
        const span = first ? 2.2 : PERIOD - FADE, want = Math.min(tiles, Math.ceil((time - t0) / span * tiles) + 1);
        u.uTime.value = this.base + snap;
        for (let n = 0; done < want && n < (first ? 14 : 6); n++) tile(bufs[back], done++);
        if (done >= tiles) { phase = 'fade'; fadeStart = time; fadeLen = first ? 0.7 : FADE; out.uCloudB.value = bufs[back].texture; snapB = snap; out.uAgeB.value = time - snapB; }
      } else {
        const f = Math.min(1, (time - fadeStart) / fadeLen); out.uFade.value = f * f * (3 - 2 * f);
        if (f >= 1) {
          out.uCloudA.value = out.uCloudB.value; snapA = snapB; out.uAgeA.value = time - snapA; out.uFade.value = 0;
          back = 1 - back; done = 0; t0 = snap = time; phase = 'march';
          if (first) { first = false; this.onRefined?.(); }
        }
      }
    },
  };
}
