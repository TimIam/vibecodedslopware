// The Endgame is 3D: smoke and dust. One layer draws every puff in the game (fx3d.js sends its PUFF sprites here),
// and a tracker gives the rules' smoke clouds (smoke.js, which merges and drops them between two frames) steady
// bodies that glide, swell and fade instead of jumping.
//
// The puffs are a flipbook: a little volume of smoke, turning over, is ray-marched once into 64 pictures when the
// game starts, and each puff blends between the two nearest. Of the six ways tried in tools/smoke-bench.mjs this gave
// the ray-marched look and steadiness at a plain sprite's price (docs/fx.md has the numbers and the sheet).

import * as THREE from 'three';
import { hash } from '/the-endgame-is-me/js/art.js';

// ------------------------------------------------------------------------------------------------ the volume

// 32³ of tiling noise (three octaves)
let vol = null;
export function smokeVolume() {
  if (vol) return vol;
  const N = 32, data = new Uint8Array(N ** 3), sm = v => v * v * (3 - 2 * v), mix = (a, b, t) => a + (b - a) * t;
  let i = 0;
  const octave = (o, f) => {
    const lat = Float32Array.from({ length: f ** 3 }, (_, n) => hash(n + o * 977, n * 7 + 31 * o)), at = (x, y, z) => lat[(x % f) + f * ((y % f) + f * (z % f))];
    return (x, y, z) => {
      const X = x * f / N, Y = y * f / N, Z = z * f / N, a = X | 0, b = Y | 0, c = Z | 0, u = sm(X - a), v = sm(Y - b), w = sm(Z - c);
      const face = k => mix(mix(at(a, b, k), at(a + 1, b, k), u), mix(at(a, b + 1, k), at(a + 1, b + 1, k), u), v);
      return mix(face(c), face(c + 1), w);
    };
  };
  const A = octave(0, 4), B = octave(1, 8), D = octave(2, 16);
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) data[i++] = 255 * (A(x, y, z) * 0.55 + B(x, y, z) * 0.3 + D(x, y, z) * 0.15);
  vol = new THREE.Data3DTexture(data, N, N, N);
  vol.format = THREE.RedFormat; vol.wrapS = vol.wrapT = vol.wrapR = THREE.RepeatWrapping;
  vol.magFilter = vol.minFilter = THREE.LinearFilter; vol.unpackAlignment = 1; vol.needsUpdate = true;
  return vol;
}

// body(): the density at p (in radii from the middle); march(): the light (rgb) and the cover (a) along a ray
export const MARCH_GLSL = steps => /* glsl */`
uniform mediump sampler3D uVol;
float body(vec3 p, float seed, float t){
  float n = texture(uVol, p * 0.38 + vec3(seed * 0.37, -t * 0.05, seed * 0.73)).r;
  return clamp((1.0 - length(p)) * 1.5 + (n - 0.55) * 2.4 - 0.1, 0.0, 1.0);
}
vec4 march(vec3 ro, vec3 rd, float seed, float t, vec3 L){
  float b = dot(ro, rd), h = b * b - dot(ro, ro) + 1.0;
  if (h < 0.0) return vec4(0.0);
  h = sqrt(h);
  float dt = 2.0 * h / ${steps}.0, T = 1.0, lit = 0.0;
  vec3 p = ro + rd * (-b - h + dt * 0.5);
  for (int i = 0; i < ${steps}; i++) {
    float d = body(p, seed, t);
    if (d > 0.01) {
      float s = body(p + L * 0.3, seed, t), a = 1.0 - exp(-d * dt * 4.5);
      lit += T * a * (0.62 + 0.5 * exp(-s * 1.8)); T *= 1.0 - a;
      if (T < 0.03) break;
    }
    p += rd * dt;
  }
  return vec4(vec3(lit / max(1.0 - T, 0.001)), 1.0 - T);
}`;

// 8 × 8 pictures of it, one turn of the noise long, so the last runs into the first
const GRID = 8, MARGIN = 1.1, LIGHT = 0.8;   // (the light goes over 1: it is kept at 0.8 and put back when drawn)
function bake(renderer, rt) {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { uVol: { value: smokeVolume() } },
    vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`precision highp sampler3D; in vec2 vUv; out vec4 o;
      ${MARCH_GLSL(24)}
      void main(){
        vec2 g = floor(vUv * ${GRID}.0), q = (fract(vUv * ${GRID}.0) * 2.0 - 1.0) * ${MARGIN};
        o = march(vec3(q, 3.0), vec3(0.0, 0.0, -1.0), 0.0, (g.x + g.y * ${GRID}.0) / ${GRID * GRID}.0 * 20.0, normalize(vec3(-0.5, 0.8, 0.3)));
        o.rgb *= ${LIGHT};
      }`,
  });
  const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), was = renderer.getRenderTarget(), auto = renderer.autoClear;
  m.frustumCulled = false; s.add(m);
  renderer.autoClear = true;
  renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(was);
  renderer.autoClear = auto;
  mat.dispose(); m.geometry.dispose();
}
const books = new WeakMap();   // renderer → its flipbook
function flipbook(renderer, size) {
  let rt = books.get(renderer);
  if (rt) return rt;
  rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  rt.texture.anisotropy = 1;
  books.set(renderer, rt);
  bake(renderer, rt);
  renderer.domElement.addEventListener?.('webglcontextrestored', () => setTimeout(() => bake(renderer, rt)));
  return rt;
}

// ------------------------------------------------------------------------------------------------ the layer

// crisp 0..1: how far the soft edge is drawn in (the painted looks have a clearer edge than the realistic one)
export function smokeLayer(renderer, { cap = 3000, order = 6, crisp = 0, size = 2048 } = {}) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const mk = n => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
  const aPos = mk(4), aCol = mk(4), aSeed = mk(1);   // (x, height, y, radius) · colour and alpha · seed
  geo.setAttribute('aPos', aPos); geo.setAttribute('aCol', aCol); geo.setAttribute('aSeed', aSeed);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uBook: { value: flipbook(renderer, size).texture }, uT: { value: 0 }, uCrisp: { value: crisp } },
    vertexShader: /* glsl */`
      attribute vec4 aPos; attribute vec4 aCol; attribute float aSeed; uniform float uT;
      varying vec4 vC; varying vec2 vQ; varying float vF; varying float vH;
      void main(){
        vC = aCol;
        // (leaning a little one way or the other, so that no two look alike; not right round, as the light is baked in)
        float lean = sin(aSeed * 1.3) * 0.7, c = cos(lean), s = sin(lean);
        vQ = mat2(c, s, -s, c) * position.xy;
        vF = uT * 3.2 + aSeed * 7.0;
        float r = aPos.w;
        vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
        // (one the camera is standing in would be a wall of grey: it thins out as the lens reaches it)
        vC.a *= smoothstep(r * 0.25, r * 1.3 + 2.0, -mv.z);
        mv.xy += position.xy * r;
        // this corner's height over the ground, in radii: a puff melts into the ground and shows no cut line
        vH = (aPos.y + viewMatrix[1][1] * position.y * r) / max(r, 0.5);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uBook; uniform float uCrisp;
      varying vec4 vC; varying vec2 vQ; varying float vF; varying float vH;
      vec4 page(float f){ f = mod(f, ${GRID * GRID}.0); return texture2D(uBook, (vec2(mod(f, ${GRID}.0), floor(f / ${GRID}.0)) + clamp(vQ * 0.5 + 0.5, 0.015, 0.985)) / ${GRID}.0); }
      void main(){
        float f = floor(vF);
        vec4 t = mix(page(f), page(f + 1.0), vF - f);
        float a = mix(t.a, smoothstep(0.1, 0.62, t.a), uCrisp) * smoothstep(-0.2, 0.45, vH) * vC.a;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vC.rgb * min(t.rgb * ${(1 / LIGHT).toFixed(3)}, 1.12), a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'smoke'; mesh.frustumCulled = false; mesh.renderOrder = order;
  let n = 0;
  const P = aPos.array, K = aCol.array, D = aSeed.array;
  return {
    mesh, mat,
    begin(t = mat.uniforms.uT.value) { n = 0; mat.uniforms.uT.value = t; },
    // as the particle layers' add(): world x, height, world y, colour, alpha, diameter; then a seed, which may drift
    // slowly but must not jump
    add(x, h, y, c, a, s, seed = 0) {
      if (n >= cap || a <= 0.003 || s <= 0) return;
      const i = n * 4;
      P[i] = x; P[i + 1] = h; P[i + 2] = y; P[i + 3] = s * 0.5;
      K[i] = c.r; K[i + 1] = c.g; K[i + 2] = c.b; K[i + 3] = a > 1 ? 1 : a;
      D[n++] = seed;
    },
    end(t = mat.uniforms.uT.value) {
      mat.uniforms.uT.value = t;
      geo.instanceCount = n; mesh.visible = n > 0;
      for (const at of [aPos, aCol, aSeed]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * at.itemSize); at.needsUpdate = true; }
    },
    get count() { return n; },
  };
}

// The rules' clouds as things that last. track(smoke, dt) → views { x, y, r, d (density 0..1), a (fade 0..1), age, seed }.
// dt is game time, so a paused game shows still smoke.
const IN = 0.45, OUT = 0.9;
export function smokeTracker() {
  const views = new Map();
  let of = null, born = 0, stamp = 0;
  return {
    views,
    reset() { views.clear(); of = null; },
    track(smoke, dt) {
      if (smoke !== of) { views.clear(); of = smoke; }
      if (!smoke) return views;
      const first = !views.size && smoke.clouds.length > 6;   // (joined midway: no fading in of what was there)
      stamp++;
      const k = 1 - Math.exp(-5 * dt);
      for (const c of smoke.clouds) {
        const d = Math.min(1, c.m / (c.r * c.r));
        let v = views.get(c);
        if (!v) views.set(c, v = { x: c.x, y: c.y, r: first ? c.r : c.r * 0.6, d, a: first ? 1 : 0, age: c.age || 0, tone: c.v || 0, seed: (born++ * 0.618034 * 7) % 97, vx: c.vx, vy: c.vy, stamp });
        else {
          // it goes along with the cloud, and closes on it where a merge has moved it
          v.x += c.vx * dt; v.y += c.vy * dt;
          v.x += (c.x - v.x) * k; v.y += (c.y - v.y) * k;
          v.r += (c.r - v.r) * k; v.d += (d - v.d) * k; v.tone += ((c.v || 0) - v.tone) * k * 0.4;
          v.age += dt; v.vx = c.vx; v.vy = c.vy; v.stamp = stamp;
          v.a = Math.min(1, v.a + dt / IN);
        }
      }
      for (const [c, v] of views) {
        if (v.stamp === stamp) continue;
        v.a -= dt / OUT; v.age += dt; v.r += dt * 1.5; v.x += v.vx * dt; v.y += v.vy * dt;
        if (v.a <= 0) views.delete(c);
      }
      return views;
    },
  };
}
