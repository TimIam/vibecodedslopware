// Physically based clear-sky model (Rayleigh + Mie + ozone, with multiple scattering after Hillaire 2020), solved once
// per location into a small panorama LUT. Owner: sky. Lengths in km.
import * as THREE from 'three';

// Panorama mapping shared by the sky LUT and the cloud map: u = azimuth from +Z toward +X, v = sqrt(elevation / 90deg),
// which spends most rows near the horizon where the detail is.
export const PANO_GLSL = /* glsl */`
#define PI 3.14159265359
vec2 dirToPano(vec3 d){ float el = asin(clamp(d.y, 0.0, 1.0)); return vec2(atan(d.x, d.z) / (2.0*PI) + 0.5, sqrt(el / (0.5*PI))); }
vec3 panoToDir(vec2 uv){ float a = (uv.x - 0.5)*2.0*PI, el = uv.y*uv.y*0.5*PI; return vec3(sin(a)*cos(el), sin(el), cos(a)*cos(el)); }
`;

const COMMON = /* glsl */`
precision highp float;
uniform float uMie, uMieG, uRay, uOzone;
const float RG = 6360.0, RT = 6460.0;
const float PI_ = 3.14159265359;
void media(float h, out vec3 rs, out float ms, out vec3 ext){
  float dr = exp(-h/8.0), dm = exp(-h/1.2);
  rs = vec3(5.802, 13.558, 33.1)*1e-3*dr*uRay;
  ms = 3.996e-3*dm*uMie;
  vec3 oz = vec3(0.650, 1.881, 0.085)*1e-3*max(0.0, 1.0 - abs(h - 25.0)/15.0)*uOzone;
  ext = rs + ms*1.11 + oz;
}
float hitSphere(vec3 o, vec3 d, float r){
  float b = dot(o, d), c = dot(o, o) - r*r, q = b*b - c;
  if (q < 0.0) return -1.0; q = sqrt(q);
  if (-b - q > 0.0) return -b - q; return -b + q;
}
vec3 transmit(vec3 p, vec3 d){
  float b = dot(p, d), c = dot(p, p) - RG*RG, q = b*b - c;
  if (b < 0.0 && q > 0.0) return vec3(0.0);
  float tm = hitSphere(p, d, RT); vec3 od = vec3(0.0); float prev = 0.0;
  for (int i = 0; i < 24; i++){
    float x = (float(i) + 1.0)/24.0, t = tm*x*x, dt = t - prev; vec3 rs, e; float ms;
    media(length(p + d*(prev + dt*0.5)) - RG, rs, ms, e); od += e*dt; prev = t;
  }
  return exp(-od);
}
`;
const MS_FRAG = COMMON + /* glsl */`
varying vec2 vUv;
void main(){
  float mu = vUv.x*2.0 - 1.0, h = max(0.02, vUv.y*vUv.y*100.0);
  vec3 sun = vec3(sqrt(1.0 - mu*mu), mu, 0.0), o = vec3(0.0, RG + h, 0.0), L2 = vec3(0.0), F = vec3(0.0);
  for (int i = 0; i < 64; i++){
    float fi = float(i) + 0.5, ct = 1.0 - 2.0*fi/64.0, ph = fi*2.399963, st = sqrt(1.0 - ct*ct);
    vec3 d = vec3(st*cos(ph), ct, st*sin(ph));
    float b = dot(o, d), q = b*b - (dot(o, o) - RG*RG); bool g = b < 0.0 && q > 0.0;
    float tm = g ? -b - sqrt(q) : hitSphere(o, d, RT); vec3 T = vec3(1.0), l = vec3(0.0), f = vec3(0.0); float dt = tm/20.0;
    for (int j = 0; j < 20; j++){
      vec3 p = o + d*(float(j) + 0.5)*dt, rs, e; float ms; float r = length(p); media(r - RG, rs, ms, e);
      vec3 s = rs + ms, st2 = exp(-e*dt), k = T*(1.0 - st2)/max(e, vec3(1e-7));
      l += k*s*transmit(p, sun)/(4.0*PI_); f += k*s; T *= st2;
    }
    if (g){ vec3 p = o + d*tm; l += T*transmit(p*1.00001, sun)*max(0.0, dot(normalize(p), sun))*0.12/PI_; }
    L2 += l/64.0; F += f/64.0;
  }
  gl_FragColor = vec4(L2/(1.0 - F)*20.0, 1.0);
}`;
const VIEW_FRAG = COMMON + PANO_GLSL + /* glsl */`
varying vec2 vUv; uniform sampler2D uMS; uniform vec3 uSun; uniform float uPre, uSat, uKnee, uMax; uniform vec3 uTint, uTop; uniform float uProbe;
void main(){
  vec2 uv = vUv;
  if (uProbe > 0.5) uv.y = uv.y < 0.25 ? 0.075 : uv.y < 0.5 ? 0.30 : uv.y < 0.75 ? 0.55 : 0.85;
  vec3 d = panoToDir(uv), o = vec3(0.0, RG + 0.15, 0.0);
  d.y = max(d.y, 0.0008); d = normalize(d);
  float tm = hitSphere(o, d, RT), prev = 0.0, mu = dot(d, uSun);
  float pr = 3.0/(16.0*PI_)*(1.0 + mu*mu), g = uMieG, g2 = g*g;
  float pm = 3.0/(8.0*PI_)*(1.0 - g2)*(1.0 + mu*mu)/((2.0 + g2)*pow(1.0 + g2 - 2.0*g*mu, 1.5));
  vec3 T = vec3(1.0), L = vec3(0.0);
  for (int i = 0; i < 48; i++){
    float x = (float(i) + 1.0)/48.0, t = tm*x*x, dt = t - prev; vec3 p = o + d*(prev + dt*0.4), rs, e; float ms; prev = t;
    float r = length(p), h = r - RG; media(h, rs, ms, e);
    vec3 ts = transmit(p, uSun), psi = texture2D(uMS, vec2(dot(p/r, uSun)*0.5 + 0.5, sqrt(clamp(h/100.0, 0.0, 1.0)))).rgb/20.0;
    vec3 S = ts*(rs*pr + ms*pm) + psi*(rs + ms), st = exp(-e*dt);
    L += T*(S - S*st)/max(e, vec3(1e-7)); T *= st;
  }
  L *= uPre*mix(uTint, uTop, smoothstep(0.02, 0.5, d.y)); float l = dot(L, vec3(0.2126, 0.7152, 0.0722)); L = max(vec3(0.0), mix(vec3(l), L, uSat));
  if (l > uKnee) L *= (uKnee + (uMax - uKnee)*(1.0 - exp(-(l - uKnee)/(uMax - uKnee))))/l; // roll the glare off without losing its colour
  gl_FragColor = vec4(L, 1.0);
}`;
export const FSQ_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function createFSQ(renderer) {
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  const mesh = new THREE.Mesh(g); mesh.frustumCulled = false; scene.add(mesh);
  const draw = (mat, target, layer) => {
    const rt = renderer.getRenderTarget(), ac = renderer.autoClear;
    renderer.autoClear = false; mesh.material = mat;
    renderer.setRenderTarget(target, layer); renderer.render(scene, cam);
    renderer.setRenderTarget(rt); renderer.autoClear = ac;
  };
  // start these shaders compiling all at once and resolve when they are ready, without holding the thread
  draw.compile = materials => {
    const s = new THREE.Scene(); for (const m of materials) { const q = new THREE.Mesh(g, m); q.frustumCulled = false; s.add(q); }
    const was = renderer.getRenderTarget(), t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    renderer.setRenderTarget(t);
    try { return renderer.compileAsync(s, cam).finally(() => t.dispose()); } finally { renderer.setRenderTarget(was); }
  };
  return draw;
}
const halfRT = (w, h) => {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  rt.texture.wrapS = THREE.RepeatWrapping; return rt;
};

export function createAtmosphere(renderer, fsq) {
  const u = { uMie: { value: 1 }, uMieG: { value: 0.8 }, uRay: { value: 1 }, uOzone: { value: 1 }, uMS: { value: null }, uSun: { value: new THREE.Vector3() }, uPre: { value: 10 }, uSat: { value: 1 }, uKnee: { value: 1e9 }, uMax: { value: 2e9 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uTop: { value: new THREE.Vector3(1, 1, 1) }, uProbe: { value: 0 } };
  const mk = f => new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
  const msMat = mk(MS_FRAG), viewMat = mk(VIEW_FRAG), ms = halfRT(48, 48), view = halfRT(512, 256), probe = halfRT(32, 4);
  ms.texture.wrapS = THREE.ClampToEdgeWrapping;
  const buf = new Uint16Array(32 * 4 * 4);
  return {
    texture: view.texture, materials: [msMat, viewMat],
    // Solves the sky; returns a probe: rgb at 32 azimuths for 4 elevations (0.5, 8, 27, 65 deg), already in LUT units.
    solve(air, sunDir, sunEl, knee = 1e9, max = 2e9) {
      u.uKnee.value = knee; u.uMax.value = max;
      u.uMie.value = air.mie; u.uMieG.value = air.mieG; u.uRay.value = air.rayleigh; u.uOzone.value = air.ozone;
      u.uSun.value.copy(sunDir); u.uSat.value = air.sat; u.uTint.value.fromArray(air.tint); u.uTop.value.fromArray(air.top || air.tint);
      u.uPre.value = 10 * Math.pow(10, Math.max(0, -sunEl) * 0.5); // keep twilight inside half-float precision
      fsq(msMat, ms); u.uMS.value = ms.texture;
      u.uProbe.value = 0; fsq(viewMat, view);
      u.uProbe.value = 1; fsq(viewMat, probe);
      renderer.readRenderTargetPixels(probe, 0, 0, 32, 4, buf);
      const out = new Float32Array(32 * 4 * 3);
      for (let i = 0; i < 128; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = THREE.DataUtils.fromHalfFloat(buf[i * 4 + k]);
      return out;
    },
  };
}
