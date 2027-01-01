// The smoke bench: six ways of drawing the same smoke, over the same scene and the same simulated clouds
// (the rules' own smoke.js). tools/smoke-bench.mjs opens this page, measures and makes the contact sheet.
import * as THREE from 'three';
import { updateSmoke } from '/the-endgame-is-me/js/smoke.js';
import { smokeLayer, smokeTracker, MARCH_GLSL, smokeVolume } from '/the-endgame-is-3d/js/smoke3d.js';
import { hash } from '/the-endgame-is-me/js/art.js';

const TAU = Math.PI * 2, W = 960, H = 540;
const H1 = (a, b = 0) => hash(a | 0, b | 0), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setSize(W, H); document.body.append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#5f7d46');
scene.add(new THREE.HemisphereLight('#dfeaff', '#4a5a30', 1.6));
const sun = new THREE.DirectionalLight('#fff0d0', 2); sun.position.set(-60, 120, 40); scene.add(sun);
const mesh = (g, c, x, y, z) => { const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); scene.add(m); return m; };
mesh(new THREE.PlaneGeometry(900, 700).rotateX(-Math.PI / 2), '#7a9a55', 160, 0, 60);
for (let i = 0; i < 60; i++) mesh(new THREE.ConeGeometry(5, 16, 7), i % 2 ? '#3d6a35' : '#4b7a3c', H1(i, 1) * 420 - 50, 8, H1(i, 2) < 0.5 ? H1(i, 3) * 40 - 30 : 160 + H1(i, 3) * 40);
const HOUSES = [[90, 110], [160, 95], [225, 120], [250, 70]];
for (const [x, y] of HOUSES) { mesh(new THREE.BoxGeometry(26, 14, 18), '#b59a70', x, 7, y); mesh(new THREE.ConeGeometry(20, 11, 4).rotateY(Math.PI / 4), '#8a4a35', x, 19.5, y); }
mesh(new THREE.SphereGeometry(9, 20, 14).scale(1.4, 1, 1), '#6b4a36', 130, 9, 140);

const cams = { overhead: new THREE.PerspectiveCamera(30, W / H, 1, 2000), close: new THREE.PerspectiveCamera(55, W / H, 1, 2000) };
cams.overhead.position.set(160, 250, 300); cams.overhead.lookAt(160, 0, 85);
cams.close.position.set(105, 22, 190); cams.close.lookAt(150, 16, 90);
for (const c of Object.values(cams)) c.updateMatrixWorld(true);

// ---- the same clouds for everyone
const game = () => ({ seed: 11, t: 0, map: { n: 3, w: 320, h: 180, wind: { x: 7, y: -6 } }, cam: { x: 0, y: 0 }, fires: [{ x: 190, y: 140, r: 9, t: 0, life: 400 }], corpses: [], ashes: [],
  props: HOUSES.slice(0, 3).map(([x, y]) => ({ kind: 'bench', x, y, w: 26, h: 18, burning: true, state: 'up', burnT: 3 })) });
const SMOKE = ['#3a3733', '#57534d', '#7d776e', '#a39d92', '#c9c4b6'].map(c => new THREE.Color(c));
const tone = (v, out) => { const k = clamp(1 + (1 - v.d) * 2 + Math.min(1, v.age / 8) + v.tone * 0.5 - 0.5, 0, 4), i = Math.min(3, Math.floor(k)); return out.copy(SMOKE[i]).lerp(SMOKE[i + 1], k - i); };
const alphaOf = d => Math.min(0.9, 0.28 + 0.64 * Math.pow(d, 1.3)) * 0.8;
const riseOf = (age, r) => 5 + Math.min(age, 6) * 2.2 + r * 0.35;

// ---- drawing kits
function quads(cap, frag, { uniforms = {}, blending = THREE.NormalBlending, depthTest = true } = {}) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const mk = n => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n);
  const A = mk(4), B = mk(4), M = mk(2); g.setAttribute('aPos', A); g.setAttribute('aCol', B); g.setAttribute('aM', M);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest, blending, uniforms: { uT: { value: 0 }, ...uniforms },
    vertexShader: `attribute vec4 aPos, aCol; attribute vec2 aM; varying vec4 vC; varying vec2 vQ, vM; varying vec3 vP, vO; varying float vR;
      void main(){ vC = aCol; vQ = position.xy; vM = aM; vR = aPos.w; vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0); mv.xy += position.xy * aPos.w;
        vP = mat3(transpose(viewMatrix)) * (mv.xyz); vO = mat3(transpose(viewMatrix)) * (viewMatrix * vec4(aPos.xyz, 1.0)).xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying vec4 vC; varying vec2 vQ, vM; varying vec3 vP, vO; varying float vR; uniform float uT;\n' + frag });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
  let n = 0;
  return { mesh: m, mat, begin(t) { n = 0; mat.uniforms.uT.value = t; }, add(x, h, y, c, a, s, p = 0, q = 0) { if (n >= cap) return; A.setXYZW(n, x, h, y, s / 2); B.setXYZW(n, c.r, c.g, c.b, a); M.setXY(n, p, q); n++; },
    end() { g.instanceCount = n; A.needsUpdate = B.needsUpdate = M.needsUpdate = true; } };
}
// today's painted puff (fx3d.js makeAtlas, the PUFF cell)
function puffTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.filter = 'blur(3px)';
  for (const [bx, by, r] of [[64, 74, 30], [42, 66, 22], [86, 64, 24], [62, 46, 24], [40, 84, 15], [90, 84, 17], [78, 40, 14]]) {
    const gr = x.createRadialGradient(bx - r * 0.4, by - r * 0.45, 0, bx - r * 0.4, by - r * 0.45, r * 1.45); gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#f2f2f2'); gr.addColorStop(1, '#a8a8a8');
    x.fillStyle = gr; x.beginPath(); x.arc(bx, by, r, 0, TAU); x.fill();
  }
  return new THREE.CanvasTexture(c);
}
const SPRITE = `uniform sampler2D uTex; void main(){ float c = cos(vM.x), s = sin(vM.x); vec2 q = mat2(c, s, -s, c) * vQ * 0.5 + 0.5; vec4 t = texture2D(uTex, q);
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) discard; gl_FragColor = vec4(vC.rgb * t.rgb, t.a * vC.a);\n#include <colorspace_fragment>\n}`;
const TECH = {
  'Today: sprites that re-roll': () => {
    const q = quads(9000, SPRITE, { uniforms: { uTex: { value: puffTex() } } }), c = new THREE.Color();
    return { meshes: [q.mesh], raw: true, draw(g, t) { q.begin(t);
      for (const k of g.smoke.clouds) { const d = Math.min(1, k.m / (k.r * k.r)), a = alphaOf(d), shade = clamp(Math.round(1 + (1 - d) * 2 + Math.min(1, k.age / 8) + k.v * 0.5 - 0.5), 0, 4), sd = Math.round((k.r * 13.7 + k.m) * 7) & 255, rise = riseOf(k.age, k.r);
        for (let j = 0; j < 4; j++) { const an = H1(sd, j) * TAU + t * 0.12 * (j % 2 ? 1 : -1), rr = k.r * 0.38 * (j ? 1 : 0); q.add(k.x + Math.cos(an) * rr, rise + j * k.r * 0.22, k.y + Math.sin(an) * rr * 0.6, c.copy(SMOKE[clamp(shade + (j === 2 ? 1 : 0), 0, 4)]), a * (j ? 0.75 : 1), k.r * (j ? 1.5 : 2.1), sd + j * 1.7 + t * 0.07); } }
      q.end(); } };
  },
  'Steady sprites': () => {
    const q = quads(9000, SPRITE, { uniforms: { uTex: { value: puffTex() } } }), c = new THREE.Color();
    return { meshes: [q.mesh], draw(views, t) { q.begin(t);
      for (const v of views) for (let j = 0; j < 4; j++) { const sd = v.seed * 9 | 0, an = H1(sd, j) * TAU + t * 0.12 * (j % 2 ? 1 : -1), rr = v.r * 0.38 * (j ? 1 : 0); q.add(v.x + Math.cos(an) * rr, riseOf(v.age, v.r) + j * v.r * 0.22, v.y + Math.sin(an) * rr * 0.6, tone(v, c), alphaOf(v.d) * v.a * (j ? 0.75 : 1), v.r * (j ? 1.5 : 2.1), sd + j * 1.7 + t * 0.07); }
      q.end(); } };
  },
  'Flowing-noise puffs': () => {
    const L = noiseLayer({ cap: 9000 }), c = new THREE.Color(); scene.add(L.mesh);
    return { meshes: [L.mesh], draw(views, t) { L.begin(t); for (const v of views) window.__cloud(L, v, tone(v, c), alphaOf(v.d) * v.a, riseOf(v.age, v.r)); L.end(); } };
  },
  'Baked flipbook': () => {
    const L = smokeLayer(renderer, { cap: 9000 }), c = new THREE.Color(); scene.add(L.mesh);
    return { meshes: [L.mesh], draw(views, t) { L.begin(t); for (const v of views) L.add(v.x, riseOf(v.age, v.r) + v.r * 0.3, v.y, tone(v, c), alphaOf(v.d) * v.a * 1.1, v.r * 3, v.seed); L.end(); } };
  },
  'Ray-marched volumes': () => {
    const q = quads(9000, `precision highp sampler3D;\n${MARCH_GLSL(14)}\nvoid main(){ vec3 rd = normalize(vP); vec4 a = march(-vO / vR, rd, vM.x, uT, normalize(vec3(-0.5, 0.8, 0.3))); if (a.a < 0.004) discard; gl_FragColor = vec4(vC.rgb * a.rgb, a.a * vC.a);\n#include <colorspace_fragment>\n}`, { uniforms: { uVol: { value: smokeVolume() } } }), c = new THREE.Color();
    return { meshes: [q.mesh], draw(views, t) { q.begin(t); for (const v of views) q.add(v.x, riseOf(v.age, v.r) + v.r * 0.3, v.y, tone(v, c), alphaOf(v.d) * v.a * 1.1, v.r * 3, v.seed); q.end(); } };
  },
  'One merged mass (screen space)': () => {
    // every cloud's softness is summed at half size, then shaded once as a single body
    const rt = new THREE.WebGLRenderTarget(W / 2, H / 2, { type: THREE.HalfFloatType });
    const q = quads(9000, `void main(){ float d = max(0.0, 1.0 - dot(vQ, vQ)); d = d * d * vC.a; gl_FragColor = vec4(vC.rgb * d, d); }`, { blending: THREE.CustomBlending }), c = new THREE.Color();
    Object.assign(q.mat, { blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation }); scene.remove(q.mesh); const s = new THREE.Scene(); s.add(q.mesh);
    const full = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uD: { value: rt.texture }, uN: { value: smokeNoise() }, uT: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D uD, uN; uniform float uT; varying vec2 u; void main(){ vec2 w = texture2D(uN, u * vec2(2.2, 1.24) + vec2(-uT * 0.01, -uT * 0.03)).rg - 0.5; vec2 p = u + w * 0.03; vec4 d = texture2D(uD, p); float e = texture2D(uD, p + vec2(-0.008, 0.014)).a;
        float a = smoothstep(0.06, 0.8, d.a + w.g * 0.25 * smoothstep(0.0, 0.3, d.a)) * 0.85; if (a < 0.004) discard; gl_FragColor = vec4(d.rgb / max(d.a, 0.001) * clamp(0.88 + (d.a - e) * 0.7 + w.r * 0.3, 0.5, 1.12), a);\n#include <colorspace_fragment>\n}` }));
    full.frustumCulled = false; full.renderOrder = 6; scene.add(full);
    return { meshes: [full], draw(views, t) { q.begin(t); for (const v of views) q.add(v.x, riseOf(v.age, v.r) + v.r * 0.3, v.y, tone(v, c), alphaOf(v.d) * v.a, v.r * 3.2); q.end(); full.material.uniforms.uT.value = t; },
      pre(cam) { renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(null); } };
  },
};
window.__cloud = (L, v, c, a, rise) => { L.add(v.x, rise + v.r * 0.25, v.y, c, a, v.r * 2.9, v.seed); L.add(v.x + Math.cos(v.seed * 5) * v.r * 0.5, rise + v.r * 0.75, v.y + Math.sin(v.seed * 5) * v.r * 0.3, c, a * 0.6, v.r * 1.9, v.seed + 31.7); };

// Four octaves of tiling value noise, two unlike fields in r and g, as a mipmapped texture: two lookups of this stand in for a
// dozen hashes per pixel.
let noiseTex = null;
function smokeNoise() {
  if (noiseTex) return noiseTex;
  const N = 256, px = new Uint8Array(N * N * 4);
  let sd = 90210;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let ch = 0; ch < 2; ch++) {
    const f = new Float32Array(N * N);
    for (let o = 0, cells = 8, amp = 0.5; o < 4; o++, cells *= 2, amp *= 0.5) {
      const lat = Float32Array.from({ length: cells * cells }, rnd), st = N / cells;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const gx = Math.floor(x / st), gy = Math.floor(y / st), ux = x / st - gx, uy = y / st - gy;
        const sx = ux * ux * (3 - 2 * ux), sy = uy * uy * (3 - 2 * uy), x1 = (gx + 1) % cells, y1 = (gy + 1) % cells;
        const a = lat[gy * cells + gx], b = lat[gy * cells + x1], c = lat[y1 * cells + gx], d = lat[y1 * cells + x1];
        f[y * N + x] += amp * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy);
      }
    }
    let lo = 9, hi = -9;
    for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < f.length; i++) px[i * 4 + ch] = Math.round((f[i] - lo) / (hi - lo) * 255);
  }
  noiseTex = new THREE.DataTexture(px, N, N);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true;
  return noiseTex;
}

// soft: how blurred the edge is (the realistic look is softer than the painted ones)
function noiseLayer({ cap = 3000, order = 6, soft = 0.55 } = {}) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const mk = n => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
  const aPos = mk(4), aCol = mk(4), aSeed = mk(1);   // (x, height, y, radius) · colour and alpha · seed
  geo.setAttribute('aPos', aPos); geo.setAttribute('aCol', aCol); geo.setAttribute('aSeed', aSeed);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uNoise: { value: smokeNoise() }, uT: { value: 0 }, uSoft: { value: soft } },
    vertexShader: /* glsl */`
      attribute vec4 aPos; attribute vec4 aCol; attribute float aSeed;
      varying vec4 vC; varying vec2 vQ; varying float vS; varying float vH;
      void main(){
        vC = aCol; vQ = position.xy; vS = aSeed;
        vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
        float r = aPos.w;
        // (one the camera is standing in would be a wall of grey: it thins out as the lens reaches it)
        vC.a *= smoothstep(r * 0.25, r * 1.3 + 2.0, -mv.z);
        mv.xy += position.xy * r;
        // how high this corner is over the ground, in radii: the puff melts into the ground, with no cut line
        vH = (aPos.y + viewMatrix[1][1] * position.y * r) / max(r, 0.5);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uNoise; uniform float uT, uSoft;
      varying vec4 vC; varying vec2 vQ; varying float vS; varying float vH;
      void main(){
        float d = length(vQ);
        vec2 off = vec2(fract(vS * 0.3719), fract(vS * 0.6173));
        // a slow wide field pushes a finer one about: the lobes roll over instead of sliding
        vec2 w = texture2D(uNoise, vQ * 0.11 + off + vec2(0.0, -uT * 0.016)).rg - 0.5;
        vec2 uv = vQ * 0.17 + off.yx + w * 0.16 + vec2(0.0, -uT * 0.034);
        vec2 n = texture2D(uNoise, uv).rg;
        // the same field a step towards the light: the difference is the light on the lobes
        float n2 = texture2D(uNoise, uv + vec2(-0.022, 0.026)).r;
        float body = 1.0 - d * d + (n.r - 0.5) * 1.15 * smoothstep(0.1, 0.75, d) + (n.g - 0.5) * 0.25;
        float a = smoothstep(0.1, 0.1 + uSoft, body) * (1.0 - smoothstep(0.8, 1.0, d)) * smoothstep(-0.15, 0.5, vH);
        a *= vC.a;
        if (a < 0.004) discard;
        float light = 0.80 + 0.17 * dot(vQ, vec2(-0.55, 0.83)) + (n.r - n2) * 0.95;
        gl_FragColor = vec4(vC.rgb * clamp(light, 0.5, 1.12), a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'smoke'; mesh.frustumCulled = false; mesh.renderOrder = order;
  let n = 0;
  const P = aPos.array, K = aCol.array, D = aSeed.array;
  return {
    mesh, mat,
    begin(t = 0) { n = 0; mat.uniforms.uT.value = t; },
    // as the particle layers' add(): world x, height, world y, colour, alpha, diameter; then a seed, which may drift
    // slowly but must not jump
    add(x, h, y, c, a, s, seed = 0) {
      if (n >= cap || a <= 0.003 || s <= 0) return;
      const i = n * 4;
      P[i] = x; P[i + 1] = h; P[i + 2] = y; P[i + 3] = s * 0.5;
      K[i] = c.r; K[i + 1] = c.g; K[i + 2] = c.b; K[i + 3] = a > 1 ? 1 : a;
      D[n++] = seed;
    },
    end() {
      geo.instanceCount = n; mesh.visible = n > 0;
      for (const at of [aPos, aCol, aSeed]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * at.itemSize); at.needsUpdate = true; }
    },
    get count() { return n; },
  };
}

const gl = renderer.getContext(), buf = new Uint8Array(W * H * 4);
const grab = () => { gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf); const l = new Float32Array(W * H); for (let i = 0; i < l.length; i++) l[i] = buf[i * 4] * 0.3 + buf[i * 4 + 1] * 0.59 + buf[i * 4 + 2] * 0.11; return l; };
const shot = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(renderer.domElement, 0, 0); return c.toDataURL('image/jpeg', 0.92); };

window.names = Object.keys(TECH);
window.run = async name => {
  const T = TECH[name](), g = game(), tr = smokeTracker(); let t = 0;
  const step = (dt = 1 / 60) => { t += dt; g.t = t; updateSmoke(g, dt); tr.track(g.smoke, dt); };
  const load = (a, n) => n > 1 ? Array.from({ length: n }, () => a).flat() : a;
  const view = (cam, n = 1) => { T.draw(T.raw ? { smoke: { clouds: load(g.smoke.clouds, n) } } : load([...tr.views.values()], n), t); T.pre?.(cam); renderer.render(scene, cam); };
  const only = on => T.meshes.forEach(m => m.visible = on);
  for (let i = 0; i < 60 * 9; i++) step();
  const out = { name, pics: [], clouds: 0 };
  // steadiness: 150 frames at 60 a second, from overhead
  only(false); renderer.render(scene, cams.overhead); const plate = grab(); only(true);
  let a = null, b = null, jerk = 0, mass = 0, worst = 0, flow = [];
  for (let f = 0; f < 150; f++) {
    step(); view(cams.overhead); const c = grab();
    if (a) { let j = 0, m = 0, d = 0; for (let i = 0; i < c.length; i++) { j += Math.abs(c[i] - 2 * b[i] + a[i]); m += Math.abs(c[i] - plate[i]); d += Math.abs(c[i] - b[i]); } jerk += j; mass += m; flow.push(d / m); }
    a = b; b = c;
    if (f % 15 === 0 && f < 60) out.pics.push(shot());
  }
  flow.sort((x, y) => x - y);
  out.flicker = jerk / mass * 100; out.pop = flow[flow.length - 1] / flow[flow.length >> 1];
  view(cams.close); out.close = shot(); out.clouds = g.smoke.clouds.length;
  // the price: ten times the 128 clouds a busy level has (then divided by ten), many frames back to back, then wait for the card;
  // less the same without smoke
  const time = (cam, on) => { only(on); const N = 40; view(cam, 80); gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf); const s = performance.now(); for (let i = 0; i < N; i++) { if (on) view(cam, 80); else renderer.render(scene, cam); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf); return (performance.now() - s) / N; };
  renderer.setPixelRatio(2);
  const med = (cam) => { const v = []; for (let i = 0; i < 5; i++) v.push(time(cam, true) - time(cam, false)); return v.sort((x, y) => x - y)[2]; };
  out.ms = med(cams.overhead) / 10; out.msClose = med(cams.close) / 10;
  renderer.setPixelRatio(1);
  only(false); scene.remove(...T.meshes);
  return out;
};
window.ready = true;
