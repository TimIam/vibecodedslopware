// The sea. Three layers of motion, coarse to fine:
//   1. a handful of Gerstner waves that move real geometry (and are mirrored on the CPU for heightAt),
//   2. four tileable spectra, ~180 smaller waves, animated with true dispersion into slope textures every frame,
//   3. analytic ripple rings and a foam map that follow the player (written by effects.js).
// Shading reads the opaque scene behind the surface (colour + depth, grabbed by pipeline.js in mid-frame) for
// refraction, absorption, caustics and contact foam, and a planar reflection for the sky and everything above water.
import * as THREE from 'three';
import { rng, clamp, smooth, lerp } from '../core/util.js';

const NW = 8, MAX_RIPPLES = 20, TILE_A = 11.0, TILE_B = 3.1, TILE_C = 57.0, TILE_D = 25.3, G = 9.81;

// What the water itself is like in each place. sigma: light lost per metre (r,g,b). Colours are linear albedo of the
// water body. ctx.sky.preset may override any of these through a `water` object (same keys).
export const WATER_LOOK = {
  castaway: { sigma: [0.50, 0.072, 0.050], shallow: [0.012, 0.30, 0.33], deep: [0.003, 0.060, 0.098], amp: 0.17, longest: 17, wind: 0.5, chop: 0.8, slope: 0.115, foam: 0.8, caustic: 0.95, swash: 0.06, lines: 1 },
  mangrove: { sigma: [0.62, 0.72, 1.45], shallow: [0.105, 0.088, 0.030], deep: [0.030, 0.030, 0.012], amp: 0.035, longest: 8, wind: 2.2, chop: 0.5, slope: 0.045, foam: 0.12, caustic: 0.5, swash: 0.012, lines: 0 },
  frostfang: { sigma: [0.80, 0.42, 0.36], shallow: [0.008, 0.040, 0.050], deep: [0.002, 0.010, 0.016], amp: 0.09, longest: 13, wind: 1.1, chop: 0.7, slope: 0.075, foam: 0.3, caustic: 0.35, swash: 0.03, lines: 0.25 },
  lantern: { sigma: [0.75, 0.36, 0.30], shallow: [0.010, 0.060, 0.072], deep: [0.003, 0.018, 0.034], amp: 0.055, longest: 10, wind: 2.8, chop: 0.6, slope: 0.062, foam: 0.25, caustic: 0.3, swash: 0.02, lines: 0 },
  ember: { sigma: [0.52, 0.16, 0.14], shallow: [0.010, 0.095, 0.105], deep: [0.003, 0.024, 0.045], amp: 0.19, longest: 22, wind: 0.2, chop: 0.95, slope: 0.115, foam: 0.9, caustic: 0.6, swash: 0.06, lines: 1 },
  open: { sigma: [0.44, 0.085, 0.052], shallow: [0.006, 0.115, 0.150], deep: [0.0025, 0.030, 0.060], amp: 0.55, longest: 46, wind: 0.7, chop: 1.0, slope: 0.135, foam: 0.8, caustic: 0.6, swash: 0, lines: 0 },
};

const WAVES_GLSL = /* glsl */`
#define NW ${NW}
uniform vec4 uWave[NW];   // kx, kz, omega, amplitude
uniform vec4 uWaveB[NW];  // steepness, phase, wavelength, -
uniform float uTime, uSwash;
uniform sampler2D uBed;   // still-water depth (positive under water)
uniform vec4 uBedBox;     // centre x,z, 1/size, edge depth
float bedDepth(vec2 p) { return texture2D(uBed, (p - uBedBox.xy) * uBedBox.z + 0.5).r; }
float shoal(float d) { return mix(0.22, 1.0, smoothstep(0.2, 7.0, d)) * smoothstep(-0.4, 0.5, d); }
float swash(vec2 p, float d) {
  float ph = uTime * 0.85 + 1.7 * sin(p.x * 0.11 + 1.3) + 1.4 * sin(p.y * 0.09 - 0.6);
  return uSwash * (sin(ph) + 0.35 * sin(ph * 2.3 + p.x * 0.21)) * (1.0 - smoothstep(0.1, 1.8, d));
}
`;

const SECTORS = 24;
function patchGeometry(RINGS = 250, SEG = 288) {
  // Rings around the camera, spaced ever wider: dense under the feet, still reaching the horizon.
  const grow = Math.log(2400) / RINGS, pos = new Float32Array((RINGS + 1) * SEG * 3), idx = [];
  for (let i = 0, o = 0; i <= RINGS; i++) for (let j = 0; j < SEG; j++) {
    const r = 2 * (Math.exp(i * grow) - 1), a = (j + (i & 1) * 0.5) / SEG * Math.PI * 2;
    pos[o++] = Math.cos(a) * r; pos[o++] = i === RINGS ? 1 : 0; pos[o++] = Math.sin(a) * r;
  }
  // indexed wedge by wedge, so that only the wedges in view need drawing (see cull)
  for (let w = 0; w < SECTORS; w++) for (let j = w * SEG / SECTORS; j < (w + 1) * SEG / SECTORS; j++) for (let i = 0; i < RINGS; i++) {
    const a = i * SEG + j, b = i * SEG + (j + 1) % SEG, c = a + SEG, d = b + SEG;
    if (i & 1) idx.push(a, b, d, a, d, c); else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  // twice round, so an arc that crosses the seam is still one run
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx.concat(idx));
  g.userData.wedge = idx.length / SECTORS;
  g.drawRange.count = idx.length;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return g;
}

const fsQuad = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; };
const FS_VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Slope spectrum: every wave is periodic in the tile and moves at its own real speed.
function spectrum(res, seed, tiles, N = 46) {
  const r = rng(seed), waves = [];
  const cascade = (tile, lo, hi, spread) => {
    const list = [];
    for (let i = 0; i < N; i++) {
      const lam = lo * Math.pow(hi / lo, (i + r()) / N), a = (r() + r() + r() - 1.5) / 1.5 * spread;
      let nx = Math.round(Math.cos(a) * tile / lam), nz = Math.round(Math.sin(a) * tile / lam);
      if (!nx && !nz) nx = 1;
      const kx = nx * Math.PI * 2 / tile, kz = nz * Math.PI * 2 / tile, k = Math.hypot(kx, kz);
      const om = Math.sqrt(G * k + 7.4e-5 * k * k * k); // gravity + surface tension
      const s = Math.pow(lam / hi, 0.12) * Math.sqrt(2 / N);
      list.push({ n: [nx, nz], dir: [kx / k * s, kz / k * s], om, ph: r() * 6.283 });
    }
    waves.push(list);
  };
  for (const c of tiles) cascade(...c);
  const arr = (list) => list.map(w => new THREE.Vector4(w.n[0], w.n[1], w.om, w.ph));
  const dir = (list) => list.map(w => new THREE.Vector2(w.dir[0], w.dir[1]));
  const rt = new THREE.WebGLRenderTarget(res, res, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { uA: { value: arr(waves[0]) }, uAd: { value: dir(waves[0]) }, uB: { value: arr(waves[1]) }, uBd: { value: dir(waves[1]) }, uTime: { value: 0 } },
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */`
      varying vec2 vUv; uniform vec4 uA[${N}], uB[${N}]; uniform vec2 uAd[${N}], uBd[${N}]; uniform float uTime;
      void main() {
        vec2 a = vec2(0.0), b = vec2(0.0); vec2 q = vUv * 6.28318530718;
        for (int i = 0; i < ${N}; i++) {
          // a little sharpened: crests narrower than troughs
          float t = dot(uA[i].xy, q) - uA[i].z * uTime + uA[i].w; a += uAd[i] * (cos(t) + 0.28 * cos(2.0 * t + 1.57));
          t = dot(uB[i].xy, q) - uB[i].z * uTime + uB[i].w; b += uBd[i] * cos(t);
        }
        gl_FragColor = vec4(a, b);
      }`,
  });
  const mesh = new THREE.Mesh(fsQuad(), mat); mesh.frustumCulled = false;
  return { rt, mesh, mat };
}

// Real caustics: a sheet of light refracted through the wave tile; brightness is how much each patch got squeezed.
function causticPass(slopeTex) {
  const N = 144, g = new THREE.PlaneGeometry(1.36, 1.36, N, N); // finer than the slopes it bends by
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, transparent: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    uniforms: { uSlope: { value: slopeTex }, uPower: { value: 0.3 } },
    vertexShader: /* glsl */`
      uniform sampler2D uSlope; uniform float uPower; varying vec2 vOld, vNew;
      void main() {
        vOld = position.xy; vec4 s = textureLod(uSlope, position.xy + 0.5, 2.4);
        vNew = vOld - s.xy * uPower; gl_Position = vec4(vNew * 2.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vOld, vNew;
      void main() {
        vec2 a = dFdx(vOld), b = dFdy(vOld), c = dFdx(vNew), d = dFdy(vNew);
        float r = abs(a.x * b.y - a.y * b.x) / max(abs(c.x * d.y - c.y * d.x), 1e-9);
        gl_FragColor = vec4(vec3(min(r, 9.0)), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  const rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  return { rt, mesh, mat };
}

// r: foam lace, g: fine bubbles, b: broad noise, a: medium noise. Tileable, made once on the GPU.
function foamTexture(renderer) {
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, vertexShader: FS_VERT,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      vec2 worley(vec2 uv, float n, float seed) {
        vec2 p = uv * n, i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(x, y), o = h2(mod(i + g, n) + seed); float d = length(g + o - f);
          if (d < a) { b = a; a = d; } else if (d < b) b = d;
        }
        return vec2(a, b);
      }
      float vn(vec2 uv, float n, float seed) {
        vec2 p = uv * n, i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        float a = h2(mod(i, n) + seed).x, b = h2(mod(i + vec2(1, 0), n) + seed).x, c = h2(mod(i + vec2(0, 1), n) + seed).x, d = h2(mod(i + 1.0, n) + seed).x;
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 uv, float n, float s) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * vn(uv, n, s + float(i) * 7.0); n *= 2.0; a *= 0.5; } return v / 0.97; }
      void main() {
        vec2 w = vUv + 0.030 * (vec2(fbm(vUv, 6.0, 3.0), fbm(vUv, 6.0, 19.0)) - 0.5) + 0.010 * (vec2(fbm(vUv, 24.0, 5.0), fbm(vUv, 24.0, 23.0)) - 0.5);
        vec2 a = worley(w, 11.0, 1.0), b = worley(w, 27.0, 41.0), c = worley(w, 70.0, 77.0), d = worley(vUv, 150.0, 12.0);
        float web = (1.0 - smoothstep(0.0, 0.30, a.y - a.x)) * 0.95;
        web = max(web, (1.0 - smoothstep(0.0, 0.34, b.y - b.x)) * 0.72);
        web = max(web, (1.0 - smoothstep(0.0, 0.40, c.y - c.x)) * 0.5);
        float big = fbm(vUv, 5.0, 90.0), mid = fbm(vUv, 16.0, 60.0);
        web = web * (0.35 + 1.1 * mid) + 0.22 * mid;
        float bub = 1.0 - smoothstep(0.12, 0.5, d.x);
        gl_FragColor = vec4(clamp(web, 0.0, 1.0), bub, big, mid);
      }`,
  });
  const mesh = new THREE.Mesh(fsQuad(), mat), s = new THREE.Scene(), cam = new THREE.Camera(); mesh.frustumCulled = false; s.add(mesh);
  const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(s, cam); renderer.setRenderTarget(prev);
  mesh.geometry.dispose(); mat.dispose();
  return rt.texture;
}

const VERT = /* glsl */`
${WAVES_GLSL}
varying vec3 vWorld; varying vec2 vFlat; varying float vDepth, vZ, vCrest;
void main() {
  vec2 p = position.xz + cameraPosition.xz; float dist = length(position.xz);
  float d = bedDepth(p), att = shoal(d); vec3 o = vec3(p.x, 0.0, p.y);
  for (int i = 0; i < NW; i++) {
    float lam = uWaveB[i].z, f = 1.0 - smoothstep(lam * 9.0, lam * 18.0, dist);
    float th = dot(uWave[i].xy, p) - uWave[i].z * uTime + uWaveB[i].y, a = uWave[i].w * att * f;
    o.y += a * cos(th); o.xz -= uWave[i].xy * (lam / 6.2831853) * uWaveB[i].x * a * sin(th);
  }
  vCrest = o.y;
  o.y += swash(p, d);
  if (position.y > 0.5) o.y = cameraPosition.y - 0.4; // last ring closes the gap to the true horizon
  vWorld = o; vFlat = p; vDepth = d;
  vec4 mv = viewMatrix * vec4(o, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv;
}`;

const FALLBACK_FOG = 'vec3 hlsHorizon(vec3 d){ return uFogColor; } float hlsMist(float y, vec3 p){ return 0.0; }';
const FRAG = fogGLSL => /* glsl */`
${WAVES_GLSL}
varying vec3 vWorld; varying vec2 vFlat; varying float vDepth, vZ, vCrest;
uniform sampler2D uSlope, uBroad, uCaustic, uFoamTex, uScene, uReflect, uTrail;
uniform samplerCube uSkyCube;
uniform highp sampler2D uSceneDepth, uReflectDepth;
uniform vec2 uRes, uProj; uniform vec4 uNearFar, uTrailBox;
uniform mat4 uReflectVP, uReflectInv; uniform vec3 uMirrorCam;
uniform vec3 uSigma, uShallow, uDeep, uSunDir, uSunCol, uAmbient, uFogColor;
uniform float uFogDensity, uSlopeAmt, uFoam, uCausticAmt, uChop, uLines, uSunSize, uGlintMax, uPixel;
uniform vec4 uRipple[${MAX_RIPPLES}]; uniform int uRipples;
uniform vec2 uWind;
${fogGLSL || FALLBACK_FOG}
float linZ(float d) { return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)); }
float sq(float x) { return x * x; }

void main() {
  vec3 toCam = cameraPosition - vWorld; float dist = length(toCam); vec3 V = toCam / dist;
  vec2 suv = gl_FragCoord.xy / uRes;
  float graze = max(abs(V.y), 0.02);
  float foot = dist * uPixel, footLong = foot / graze;              // metres covered by one pixel, across and along
  float filt = max(foot, footLong / 8.0);

  // --- surface slope -------------------------------------------------------------------------------------------
  float att = shoal(vDepth), lost = 0.0; vec2 g = vec2(0.0); float jx = 1.0, jz = 1.0, jc = 0.0;
  for (int i = 0; i < NW; i++) {
    vec2 k = uWave[i].xy; float lam = uWaveB[i].z, keep = 1.0 - smoothstep(0.15, 0.6, filt / lam);
    float a = uWave[i].w * att, th = dot(k, vFlat) - uWave[i].z * uTime + uWaveB[i].y;
    float s = sin(th) * a, c = cos(th) * a * uWaveB[i].x * lam / 6.2831853;
    g -= k * s * keep; jx -= k.x * k.x * c * keep; jz -= k.y * k.y * c * keep; jc -= k.x * k.y * c * keep;
    lost += 0.5 * a * a * dot(k, k) * (1.0 - keep * keep);
  }
  float J = jx * jz - jc * jc;
  g = vec2(g.x * jz - g.y * jc, g.y * jx - g.x * jc) / max(J, 0.35);

  // gusts: slow patches of rougher and smoother water, so the texture never reads as a repeat
  vec4 n1 = texture2D(uFoamTex, vFlat * 0.0043 + uWind * uTime * 0.0021), n2 = texture2D(uFoamTex, vFlat.yx * 0.0171 - uWind * uTime * 0.004);
  float gust = clamp(0.35 + 1.5 * (n1.b * 0.65 + n2.b * 0.35 - 0.2), 0.3, 1.6);
  float lee = mix(0.55, 1.0, smoothstep(0.0, 5.0, vDepth));          // calmer water in the shallows
  float amt = uSlopeAmt * gust * lee;
  mat2 wr = mat2(uWind.x, uWind.y, -uWind.y, uWind.x);
  vec2 pw = vFlat * wr;                                              // into wind space
  pw += vec2(n1.b - 0.5, n2.b - 0.5) * vec2(9.0, 2.0);               // bend the tiles so rows never line up
  vec4 sc = texture2D(uBroad, pw / ${TILE_C.toFixed(1)}), sa = texture2D(uSlope, pw / ${TILE_A.toFixed(1)} + sc.xy * 0.025), sb = texture2D(uSlope, pw / ${TILE_B.toFixed(1)} + sc.xy * 0.11 + sa.xy * 0.010);
  vec2 sd = texture2D(uBroad, pw / ${TILE_D.toFixed(1)}).zw, micro = texture2D(uSlope, mat2(0.41, 0.72, -0.72, 0.41) * pw + sc.yx * 0.13 + sa.yx * 0.02).zw;
  float deepW = smoothstep(0.5, 6.0, vDepth);
  vec2 fine = (sc.xy * 0.55 + sd * 0.55) * deepW + sa.xy * 0.62 + (sb.zw * 0.80 + micro * 0.50 * (gust - 0.2)) * (0.45 + 1.1 * n2.a);
  g += (wr * fine) * amt;
  float la = clamp(log2(filt / 0.25) / 2.4, 0.0, 1.0), lb = clamp(log2(filt / 0.03) / 3.4, 0.0, 1.0), lc = clamp(log2(filt / 1.0) / 3.5, 0.0, 1.0);
  lost += amt * amt * (0.38 * la + 0.75 * lb + 0.60 * lc * deepW) * 0.5;

  // ripple rings
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    if (i >= uRipples) break;
    vec2 q = vWorld.xz - uRipple[i].xy; float r = length(q), age = uRipple[i].z, sc = abs(uRipple[i].w);
    float front = age * 0.95 + 0.04, wid = 0.16 * sqrt(sc) + age * 0.20;
    if (r > front + wid * 2.0 || r < 0.001) continue;
    float env = exp(-sq((r - front * 0.72) / (wid + front * 0.22))) * exp(-age * 0.95 / sqrt(sc)) * min(1.0, age * 7.0);
    // far off a pixel is long across the water and fine rings would shimmer as moire: broaden them, then let them go
    float lam0 = 0.10 * sqrt(sc) + age * 0.045, lam = max(lam0, footLong * 4.0);
    g += (q / r) * cos((r - front) * 6.2831853 / lam) * env * 0.42 * min(1.4, sc) * sqrt(lam0 / lam) * (1.0 - smoothstep(0.25, 0.8, filt / lam)) * (1.0 - smoothstep(20.0, 45.0, dist));
  }

  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  bool under = !gl_FrontFacing; if (under) N = -N;
  // never let a normal face away from the eye
  float nv = dot(N, V); if (nv < 0.03) { N = normalize(N + V * (0.03 - nv) * 1.02); nv = 0.03; }
  float sigmaV = sqrt(lost + 0.00012);
  float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sigmaV)) / (1.0 + 22.7 * pow(sigmaV, 1.5));

  // --- through the surface: refraction, absorption, caustics ---------------------------------------------------
  vec3 ray = -toCam / vZ;                                           // world units per unit of view depth
  float z0 = linZ(texture2D(uSceneDepth, suv).r), thick0 = max(z0 - vZ, 0.0);
  float vd0 = max(0.0, vWorld.y - (cameraPosition.y + ray.y * z0));
  vec2 nView = (viewMatrix * vec4(N.x, 0.0, N.z, 0.0)).xy;
  vec2 off = nView * min(vd0, 2.6) * 0.30 / max(vZ, 0.6) * uProj * 0.5;
  off *= clamp(thick0 * 2.0, 0.0, 1.0);
  vec2 ruv = clamp(suv + off, vec2(0.001), vec2(0.999));
  float z1 = linZ(texture2D(uSceneDepth, ruv).r);
  if (z1 < vZ || cameraPosition.y + ray.y * z1 > vWorld.y + 0.01) { ruv = suv; z1 = z0; }
  vec3 bedPos = cameraPosition + ray * z1;
  float vd = max(0.0, vWorld.y - bedPos.y);
  vec3 bed = texture2D(uScene, ruv).rgb;
  float path = vd * 1.32 + min(0.35 * (z1 - vZ) * length(ray), 6.0) * 0.12;
  vec3 light = uSunCol * max(uSunDir.y, 0.0) * 0.3183 + uAmbient;

  float glow = 1.0;
  if (uCausticAmt > 0.001) glow = 1.0 + uCausticAmt * 0.09 * (textureLod(uCaustic, (vFlat - V.xz * 1.6) * wr / 17.0, 3.2 + max(0.0, log2(filt * 14.0))).r - 1.0);
  if (uCausticAmt > 0.001 && vd < 14.0) {
    vec2 cp = (bedPos.xz + uSunDir.xz / max(uSunDir.y, 0.25) * 0.72 * vd) * wr / ${TILE_A.toFixed(1)};
    float zlod = log2(max(z1 * uPixel / max(graze, 0.25) * 512.0 / ${TILE_A.toFixed(1)}, 1.0));
    float clod = max(zlod, 0.9 + abs(vd - 1.3) * 0.40);
    vec2 sp = vec2(0.0006, 0.00035) * min(vd, 3.0);
    vec3 c3 = vec3(textureLod(uCaustic, cp + sp, clod).r, textureLod(uCaustic, cp, clod).r, textureLod(uCaustic, cp - sp, clod).r);
    vec3 c4 = textureLod(uCaustic, cp * 0.61 + 0.31, clod).rrr;
    c3 = min(c3 * 0.7 + c4 * 0.3, vec3(4.0));
    float k = uCausticAmt * smoothstep(0.02, 0.55, vd) * exp(-vd * 0.13);
    bed *= max(vec3(0.25), 1.0 + (c3 - 1.0) * k * 0.85);
  }
  vec3 T = exp(-uSigma * path);
  vec3 body = mix(uShallow, uDeep, 1.0 - exp(-vd * 0.16)) * light * glow;
  vec3 kb = 1.0 - exp(-(uSigma.gbb * 0.55 + 0.10) * path);
  // facets leaning toward the sun let more light in and out: this is what draws small waves on water seen from above
  float facet = clamp(1.0 + dot(g, normalize(uSunDir.xz + 1e-4)) * 1.5 + dot(g, V.xz) * 0.5, 0.55, 1.6);
  // The bottom is lost by 20 m, and sooner for a deep flank seen far through the water: the straight-line lookup drew a
  // sunken island's sides like a glass slab, where a real (bent) ray would have gone down into the dark.
  float sunk = max(smoothstep(9.0, 20.0, vd), smoothstep(10.0, 40.0, (z1 - vZ) * length(ray)) * smoothstep(2.0, 7.0, vd));
  vec3 col = bed * T * (1.0 - sunk) * mix(1.0, facet, 0.6 * smoothstep(0.1, 1.5, vd)) + body * kb * facet;

  // light glowing through the thin tops of waves that stand between the eye and the sun
  float sss = pow(max(dot(-V, normalize(vec3(uSunDir.x, 0.12, uSunDir.z))), 0.0), 3.0) * smoothstep(0.0, 0.8, vCrest + length(g) * 0.35) * (1.0 - V.y);
  col += uShallow * uSunCol * sss * 0.42 * smoothstep(0.5, 3.0, vDepth);

  // --- off the surface: planar reflection, sun glitter ---------------------------------------------------------
  vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.004; R = normalize(R);
  float reach = 7.0 + dist * 0.35;
  vec4 rp = uReflectVP * vec4(vWorld.x + R.x * reach, max(vWorld.y, 0.0) * 0.0 + R.y * reach, vWorld.z + R.z * reach, 1.0);
  vec2 ru = rp.xy / rp.w * 0.5 + 0.5, ref = clamp(ru, vec2(0.002), vec2(0.998)), rb = abs(ru - 0.5);
  float rl = clamp(log2(1.0 + sigmaV * 60.0) * 0.9, 0.0, 4.5);
  vec3 refl = textureLod(uReflect, ref, rl).rgb;
  float h = 0.012 + sigmaV * 0.55;                                  // small unseen waves smear reflections up and down
  refl = refl * 0.4 + 0.3 * textureLod(uReflect, clamp(ref + vec2(0.0, h * 0.5), 0.002, 0.998), rl + 0.5).rgb + 0.3 * textureLod(uReflect, clamp(ref - vec2(0.0, h * 0.35), 0.002, 0.998), rl + 0.5).rgb;
  float outside = smoothstep(0.46, 0.51, max(rb.x, rb.y)) + step(rp.w, 0.0);  // bent past the mirror's frame: ask the sky itself
  if (outside > 0.0) refl = mix(refl, textureLod(uSkyCube, vec3(-R.x, R.yz), rl * 0.6).rgb, min(outside, 1.0));
  refl = min(refl, vec3(3.5));

  // is something standing between this spot and the sun? ask the mirror's depth
  float rd = textureLod(uReflectDepth, ref, 0.0).r;
  vec4 rw = uReflectInv * vec4(ref * 2.0 - 1.0, rd * 2.0 - 1.0, 1.0);
  float open = rd > 0.99999 ? 1.0 : smoothstep(900.0, 1400.0, length(rw.xyz / rw.w - uMirrorCam));
  vec3 H = normalize(V + uSunDir); float nh = max(dot(N, H), 0.0), nl = max(dot(N, uSunDir), 0.0);
  float a2 = max(2.0 * lost, uSunSize); float cos2 = max(nh * nh, 1e-3);
  float D = exp(-(1.0 - cos2) / (cos2 * a2)) / (3.14159 * a2 * cos2 * cos2);
  float Fh = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  float gl = D * Fh * 0.25 / max(nv, 0.12) * smoothstep(0.0, 0.02, nl);
  // under the moon the cap is low, so let the brightest facets still stand out a little instead of clipping flat
  vec3 glint = uSunCol * (gl < uGlintMax ? gl : uGlintMax * (uGlintMax < 4.0 ? pow(gl / uGlintMax, 0.16) : 1.0)) * open;

  // film: at the very edge the water is a skin over wet sand
  float skin = smoothstep(0.0, 0.05, vd0);
  col = mix(col, refl, F * mix(0.25, 1.0, skin)) + glint * skin * (under ? 0.0 : 1.0);

  // --- foam ----------------------------------------------------------------------------------------------------
  vec2 drift = uWind * uTime * 0.05;
  float lace = texture2D(uFoamTex, vFlat * 0.21 + g * 0.05 - drift * 0.4).r, lace2 = texture2D(uFoamTex, vFlat.yx * 0.083 + g * 0.03 + drift * 0.3).r;
  float bub = texture2D(uFoamTex, vFlat * 0.9 + g * 0.08).g, pat = lace * 0.62 + lace2 * 0.5;
  float cov = 0.0;
  float d = vDepth + vWorld.y;
  // small breakers rolling up the beach
  float ph = d * 1.25 + uTime * 0.24 + (n2.b - 0.5) * 2.6 + (n1.b - 0.5) * 3.0;
  float saw = fract(ph), front = smoothstep(0.0, 0.10, saw) * exp(-saw * 3.4);
  cov += uLines * front * smoothstep(1.7, 0.25, d) * smoothstep(-0.15, 0.05, d) * (0.45 + 0.8 * smoothstep(0.3, 0.65, n2.a));
  float edge = 0.10 + 0.26 * smoothstep(0.35, 0.7, n2.a) * (0.6 + 0.4 * sin(uTime * 0.85 + vFlat.x * 0.19 + vFlat.y * 0.15));
  cov += uLines * (0.30 + 0.55 * n2.b) * smoothstep(edge, 0.0, d) * smoothstep(-0.25, 0.0, d);
  // whatever stands in the water wears a collar
  float touch = 1.0 - smoothstep(0.0, 0.10 + 0.16 * n2.a, vd0); float solid = smoothstep(0.35, 1.2, vDepth);
  cov += touch * mix(0.55, 0.5 + 0.35 * sin(uTime * 1.3 + vFlat.x * 2.0 + vFlat.y), solid);
  // whitecaps where the swell folds over
  float fold = 1.0 - J; cov += smoothstep(0.34, 0.75, fold + 0.10 * (n2.a - 0.5) + length(fine) * 0.03) * uChop * 0.9;
  cov *= uFoam;
  vec2 tuv = (vWorld.xz - uTrailBox.xy) * uTrailBox.z + 0.5; vec2 te = smoothstep(vec2(0.0), vec2(0.06), tuv) * smoothstep(vec2(1.0), vec2(0.94), tuv);
  float trail = texture2D(uTrail, tuv).r * te.x * te.y; cov += trail * 1.1;
  cov = clamp(cov, 0.0, 1.15);
  float fa = smoothstep(1.02 - cov, 1.34 - cov * 0.72, pat + 0.12 + 0.16 * bub) * min(1.0, cov * 2.2);
  float mist = 0.16 * cov * cov;
  fa = clamp(fa * (0.75 + 0.25 * bub) + mist, 0.0, 0.96) * smoothstep(0.0, 0.012, vd0 + 0.004);
  vec3 foamCol = (uSunCol * (0.30 + 0.70 * nl) * 0.3183 * mix(1.0, open, 0.5) + uAmbient * 1.15) * vec3(0.80, 0.84, 0.86) * (0.82 + 0.25 * lace);
  col = mix(col, foamCol, fa);

  // the first centimetre fades into the beach
  col = mix(texture2D(uScene, suv).rgb, col, smoothstep(0.0, 0.018, vd0));

  float fog = 1.0 - exp(-sq(uFogDensity * dist) - hlsMist(cameraPosition.y, -toCam));
  col = mix(col, hlsHorizon(-V), fog);
  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;


export function createWater(ctx) {
  const { renderer, scene } = ctx;
  const slopes = spectrum(512, 4711, [[TILE_A, 0.5, 2.6, 1.35], [TILE_B, 0.06, 0.62, 1.9]]), broad = spectrum(256, 977, [[TILE_C, 4.5, 15, 1.0], [TILE_D, 1.8, 6, 1.25]], 36), caustics = causticPass(slopes.rt.texture), foamTex = foamTexture(renderer);
  const tile = new THREE.Scene(), tileCam = new THREE.Camera(), cScene = new THREE.Scene(); tile.add(slopes.mesh); const tile2 = new THREE.Scene(); tile2.add(broad.mesh); cScene.add(caustics.mesh);
  const BED = 224, bed = new Float32Array(BED * BED).fill(40), bedHalf = new Uint16Array(BED * BED).fill(THREE.DataUtils.toHalfFloat(40));
  const bedTex = new THREE.DataTexture(bedHalf, BED, BED, THREE.RedFormat, THREE.HalfFloatType);
  bedTex.minFilter = bedTex.magFilter = THREE.LinearFilter; bedTex.needsUpdate = true;
  let bedSize = 200, bedX = 0, bedZ = 0, filling = null, swashA = 0;
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
  const waves = [];
  const U = {
    uWave: { value: Array.from({ length: NW }, () => new THREE.Vector4()) }, uWaveB: { value: Array.from({ length: NW }, () => new THREE.Vector4()) },
    uTime: { value: 0 }, uSwash: { value: 0 }, uBed: { value: bedTex }, uBedBox: { value: new THREE.Vector4(0, 0, 1 / 200, 40) },
    uSlope: { value: slopes.rt.texture }, uBroad: { value: broad.rt.texture }, uCaustic: { value: caustics.rt.texture }, uFoamTex: { value: foamTex },
    uScene: { value: blank }, uSceneDepth: { value: blank }, uReflect: { value: blank }, uReflectDepth: { value: blank }, uTrail: { value: blank }, uSkyCube: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) }, uProj: { value: new THREE.Vector2(1, 1) }, uNearFar: { value: new THREE.Vector4(0.1, 5000, 0, 0) }, uTrailBox: { value: new THREE.Vector4(0, 0, 0.01, 0) },
    uReflectVP: { value: new THREE.Matrix4() }, uReflectInv: { value: new THREE.Matrix4() }, uMirrorCam: { value: new THREE.Vector3() },
    uSigma: { value: new THREE.Vector3() }, uShallow: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uAmbient: { value: new THREE.Color() }, uFogColor: { value: new THREE.Color() },
    uFogDensity: { value: 0 }, uSlopeAmt: { value: 0.1 }, uFoam: { value: 1 }, uCausticAmt: { value: 1 }, uChop: { value: 1 }, uLines: { value: 1 }, uSunSize: { value: 0.0006 }, uGlintMax: { value: 90 }, uPixel: { value: 0.001 },
    uRipple: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4()) }, uRipples: { value: 0 }, uWind: { value: new THREE.Vector2(1, 0) },
  };
  Object.assign(U, ctx.sky?.fogUniforms || {});
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG(ctx.sky?.fogGLSL), side: THREE.DoubleSide, transparent: true, blending: THREE.NoBlending, depthWrite: true });
  const mesh = new THREE.Mesh(patchGeometry(), mat);
  mesh.name = 'ocean'; mesh.frustumCulled = false; mesh.renderOrder = -100; mesh.castShadow = mesh.receiveShadow = false;
  mesh.raycast = () => {};
  scene.add(mesh);

  function buildWaves(look, seed) {
    const r = rng(seed), W = [];
    for (let i = 0; i < NW; i++) {
      const u = i / (NW - 1), lam = look.longest * Math.pow(0.17, u) * (0.92 + 0.16 * r());
      const a = look.wind + (r() - 0.5) * (0.7 + u * 1.5) + (i % 3 === 2 ? 0.7 : 0);
      W.push({ lam, a, amp: Math.pow(lam, 0.85), ph: r() * 6.283 });
    }
    const sum = W.reduce((s, w) => s + w.amp, 0);
    waves.length = 0;
    W.forEach((w, i) => {
      const k = Math.PI * 2 / w.lam, kx = Math.cos(w.a) * k, kz = Math.sin(w.a) * k, om = Math.sqrt(G * k), amp = w.amp / sum * look.amp * 1.75;
      const q = Math.min(1, look.chop * 1.1) ;
      waves.push({ kx, kz, om, amp, q, ph: w.ph, lam: w.lam, inv: w.lam / (Math.PI * 2) });
      U.uWave.value[i].set(kx, kz, om, amp); U.uWaveB.value[i].set(q, w.ph, w.lam, 0);
    });
  }

  // --- CPU mirror of the vertex shader ---
  function depthAt(x, z) {
    const u = clamp(((x - bedX) / bedSize + 0.5) * BED - 0.5, 0, BED - 1.001), v = clamp(((z - bedZ) / bedSize + 0.5) * BED - 0.5, 0, BED - 1.001);
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, o = j * BED + i;
    return lerp(lerp(bed[o], bed[o + 1], fu), lerp(bed[o + BED], bed[o + BED + 1], fu), fv);
  }
  const shoal = d => lerp(0.22, 1, smooth(0.2, 7, d)) * smooth(-0.4, 0.5, d);
  const tmp = { x: 0, y: 0, z: 0 };
  function displace(x, z, t) {
    const d = depthAt(x, z), att = shoal(d); let ox = 0, oy = 0, oz = 0;
    for (const w of waves) {
      const th = w.kx * x + w.kz * z - w.om * t + w.ph, a = w.amp * att, s = Math.sin(th) * a * w.q * w.inv;
      oy += a * Math.cos(th); ox -= w.kx * s; oz -= w.kz * s;
    }
    if (swashA && d < 1.8) { const ph = t * 0.85 + 1.7 * Math.sin(x * 0.11 + 1.3) + 1.4 * Math.sin(z * 0.09 - 0.6); oy += swashA * (Math.sin(ph) + 0.35 * Math.sin(ph * 2.3 + x * 0.21)) * (1 - smooth(0.1, 1.8, d)); }
    tmp.x = ox; tmp.y = oy; tmp.z = oz; return tmp;
  }
  function heightAt(x, z, t = ctx.time.t) {
    let px = x, pz = z, o;
    for (let i = 0; i < 4; i++) { o = displace(px, pz, t); px = x - o.x; pz = z - o.z; }
    return displace(px, pz, t).y;
  }
  function normalAt(x, z, out = new THREE.Vector3(), t = ctx.time.t) {
    const e = 0.25; return out.set(heightAt(x - e, z, t) - heightAt(x + e, z, t), 2 * e, heightAt(x, z - e, t) - heightAt(x, z + e, t)).normalize();
  }

  const OPEN_SIZE = 448, OPEN_STEP = 60;                              // metres across, and how far you go before it moves
  const next = new Float32Array(BED * BED);
  // Sample the sea floor into a window centred on cx,cz. A generator, so a moving window can be filled over some frames.
  function* fillBed(loc, cx, cz, size) {
    for (let j = 0, o = 0; j < BED; j++) {
      for (let i = 0; i < BED; i++, o++) {
        let h = -20; try { h = loc ? loc.heightAt(cx + ((i + 0.5) / BED - 0.5) * size, cz + ((j + 0.5) / BED - 0.5) * size) : -20; } catch { /* builder without terrain */ }
        // toward the rim of the map everything becomes open sea
        const e = Math.max(Math.abs((i + 0.5) / BED - 0.5), Math.abs((j + 0.5) / BED - 0.5)) * 2;
        next[o] = clamp(lerp(Number.isFinite(h) ? -h : 20, 30, smooth(0.86, 0.985, e)), -4, 60);
      }
      if (j % 16 === 15) yield;
    }
    bed.set(next); for (let o = 0; o < bed.length; o++) bedHalf[o] = THREE.DataUtils.toHalfFloat(bed[o]);
    bedX = cx; bedZ = cz; bedSize = size; U.uBedBox.value.set(cx, cz, 1 / size, 40); bedTex.needsUpdate = true;
  }
  function followBed() {
    if (locId !== 'open') return;
    if (filling) { if (filling.next().done) filling = null; return; }
    const c = ctx.camera.position;
    if (Math.max(Math.abs(c.x - bedX), Math.abs(c.z - bedZ)) > OPEN_STEP) filling = fillBed(ctx.world?.current, Math.round(c.x), Math.round(c.z), OPEN_SIZE);
  }

  let look = WATER_LOOK.castaway, locId = 'castaway';
  function setLocation(id) {
    locId = id; look = { ...(WATER_LOOK[id] || WATER_LOOK.open), ...(ctx.sky?.preset?.water || {}) };
    buildWaves(look, 11 + id.length * 7 + id.charCodeAt(0));
    swashA = U.uSwash.value = look.swash;
    const loc = ctx.world?.current, rad = Math.max(34, loc?.radius || { castaway: 34, mangrove: 46, frostfang: 52, lantern: 56, ember: 60 }[id] || 50);
    // An island fits in one map. The open sea is far too wide for that, so its map is a window that travels with you.
    filling = null;
    if (id === 'open') { const m = loc?.mooring || { x: 0, z: 0 }; for (const _ of fillBed(loc, m.x, m.z, OPEN_SIZE)); }
    else for (const _ of fillBed(loc, 0, 0, rad * 4.4));
    U.uSigma.value.fromArray(look.sigma); U.uShallow.value.setRGB(...look.shallow); U.uDeep.value.setRGB(...look.deep);
    U.uSlopeAmt.value = look.slope; U.uFoam.value = look.foam; U.uCausticAmt.value = look.caustic; U.uChop.value = look.chop; U.uLines.value = look.lines;
    U.uWind.value.set(Math.cos(look.wind), Math.sin(look.wind));
    syncSky();
  }
  const c1 = new THREE.Color(); let hemi = null;
  function syncSky() {
    const s = ctx.sky || {}, p = s.preset || {}, sun = s.sun;
    U.uSunDir.value.copy(s.sunDir || U.uSunDir.value);
    U.uSunCol.value.copy(sun?.color || s.sunColor || c1.set(1, 1, 1)).multiplyScalar(sun?.intensity ?? 3);
    if (sun && sun.visible === false) U.uSunCol.value.setScalar(0);
    const f = scene.fog; if (f) { U.uFogColor.value.copy(f.color); U.uFogDensity.value = f.density ?? 1.6 / f.far; } else U.uFogDensity.value = 0;
    // by night the moon's path is a broken silver, not a white slab: cap it far below the sun's sparkle
    U.uGlintMax.value = lerp(90, 0.75, clamp((p.night || 0) * 1.2));
    hemi ||= scene.children.find(o => o.isHemisphereLight);
    if (hemi) U.uAmbient.value.copy(hemi.color).lerp(U.uFogColor.value, 0.25); else U.uAmbient.value.copy(U.uFogColor.value).multiplyScalar(0.55);
    U.uCausticAmt.value = look.caustic * (1 - 0.92 * (p.night || 0)) * smooth(0.02, 0.35, U.uSunDir.value.y);
  }

  // only the wedges of sea the camera can see (all of them when it looks steeply down)
  const look3 = new THREE.Vector3();
  function cull(camera) {
    const g = mesh.geometry, w = g.userData.wedge;
    camera.getWorldDirection(look3);
    const flat = Math.hypot(look3.x, look3.z), v = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / camera.zoom;
    const den = flat - Math.abs(look3.y) * v; // flat = cos(pitch)
    let first = 0, count = SECTORS;
    if (den > 0.15 && Math.abs(camera.matrixWorld.elements[1]) < 0.12) {
      const half = Math.atan(v * camera.aspect / den) + 0.3, step = Math.PI * 2 / SECTORS, a = Math.atan2(look3.z, look3.x);
      first = Math.floor((a - half) / step); count = Math.min(SECTORS, Math.floor((a + half) / step) - first + 1);
      first = ((first % SECTORS) + SECTORS) % SECTORS;
    }
    g.setDrawRange(first * w, count * w);
  }

  return {
    mesh, uniforms: U, cull, look: () => look, heightAt, normalAt, depthAt, setLocation,
    // ripple rings, newest first; effects.js owns the list
    setRipples(list) { const n = Math.min(MAX_RIPPLES, list.length); for (let i = 0; i < n; i++) { const r = list[i]; U.uRipple.value[i].set(r.x, r.z, r.age, r.scale); } U.uRipples.value = n; },
    setTrail(tex, x, z, size) { U.uTrail.value = tex; U.uTrailBox.value.set(x, z, 1 / size, 0); },
    update(dt, t) { U.uTime.value = t; followBed(); syncSky(); },
    // called by the pipeline once per frame, before the scene
    renderTiles() {
      slopes.mat.uniforms.uTime.value = U.uTime.value;
      caustics.mat.uniforms.uPower.value = 0.034;
      const prev = renderer.getRenderTarget(), auto = renderer.autoClear, c = renderer.getClearColor(c1.clone()), ca = renderer.getClearAlpha();
      renderer.autoClear = true; renderer.setClearColor(0x000000, 1);
      renderer.setRenderTarget(slopes.rt); renderer.render(tile, tileCam); broad.mat.uniforms.uTime.value = U.uTime.value; renderer.setRenderTarget(broad.rt); renderer.render(tile2, tileCam);
      if (U.uCausticAmt.value > 0.001) { renderer.setRenderTarget(caustics.rt); renderer.render(cScene, tileCam); }
      renderer.setRenderTarget(prev); renderer.autoClear = auto; renderer.setClearColor(c, ca);
    },
  };
}
