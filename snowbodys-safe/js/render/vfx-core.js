// Particles for snow: soft powder (lit sprites) and lumps (small real meshes). Both are flown by the vertex shader from numbers
// written once when a particle is born, so a frame costs nothing on the processor however much is in the air.
//
//   const fx = createParticles(engine, level, ground)      ground(x, z) -> y of the visible snow
//   fx.dust(x,y,z, vx,vy,vz, life, size0, size1, drag, fall, alpha, tint?, k?, delay?, frame?)
//        fall: terminal sink speed in m/s (negative rises). tint: 0 white, 1 Ember, 2 Frost, 3 ice blue; k: how much of it
//   fx.lump(x,y,z, vx,vy,vz, life, size, drag?, delay?, tint?, k?)    falls, lands, skids a little, sinks into the snow
//   fx.wind {x,z}   fx.time   fx.update(dt, app)   fx.white (how bright white snow is in open air here, for things that glow)   fx.night (extra light at night, black by day)
import * as THREE from 'three';
import { TEAMS } from '../shared/tune.js';
import { windAt } from '../shared/physics.js';
import { atmo } from './sky-fog.js';
import { snowShade, snowKey } from './surface-snow.js';

// Nobody needs these dice to be fair or repeatable.
let s0 = 0x9e3779b9;
export const rnd = () => { s0 ^= s0 << 13; s0 ^= s0 >>> 17; s0 ^= s0 << 5; return (s0 >>> 0) / 4294967296; };
export const span = (a, b) => a + (b - a) * rnd();
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- lumps ----
const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w);
  const l = (p, q, t) => p + (q - p) * t, e = (jj, kk) => l(h3(i, jj, kk), h3(i + 1, jj, kk), a);
  return l(l(e(j, k), e(j + 1, k), b), l(e(j, k + 1), e(j + 1, k + 1), b), c);
}
// A round thing pushed about by noise. Vertex colour is darker in the dents. Shared corners, so it shades smoothly.
export function lumpGeometry(detail, seed, amp, freq = 2.1) {
  const src = new THREE.IcosahedronGeometry(1, detail).attributes.position, map = new Map(), P = [], C = [], I = [], n = new THREE.Vector3();
  for (let i = 0; i < src.count; i++) {
    n.fromBufferAttribute(src, i).normalize(); const key = `${Math.round(n.x * 4096)},${Math.round(n.y * 4096)},${Math.round(n.z * 4096)}`;
    if (!map.has(key)) {
      const q = noise3(n.x * freq + seed, n.y * freq + 7, n.z * freq + 3) * .65 + noise3(n.x * freq * 2.3 + seed, n.y * freq * 2.3, n.z * freq * 2.3 + 11) * .35, k = 1 + (q - .5) * 2 * amp;
      map.set(key, P.length / 3); P.push(n.x * k, n.y * k, n.z * k); const c = .74 + .26 * smooth(.25, .6, q); C.push(c * .95, c * .98, c);
    }
    I.push(map.get(key));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// The same snow as on the ground, on a mesh whose vertices we move ourselves. `body` sets `vec3 transformed, objectNormal, vSnP`
// (world position, world normal, and a position in metres that sticks to the thing); the mesh stands at the origin.
export function snowMaterial(key, { pars, body, packed = '0.35', hollow = '1.0', fragPars = '', color = '', normal = '', uniforms = {} }) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, vertexColors: true }); m.name = 'vfx-' + key;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    if (body) sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSnP;\n${pars}`)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal, transformed; { ${body} }`).replace('#include <begin_vertex>', '');
    else sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSnP;\n${pars}`);
    snowShade(sh, { pos: 'vec3(vSnP.x + vSnP.y * .71, vSnP.y, vSnP.z + vSnP.y * .71)', packed, hollow });          // the pattern is laid on from above: lean it, or upright faces get stripes
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSnP;\n${fragPars}`);
    if (color) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `${color}\n#include <roughnessmap_fragment>`);
    if (normal) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`);
  };
  m.customProgramCacheKey = () => 'vfx-' + key + snowKey; return m;
}

// ---- soft powder pictures: four puffs. rg = which way the surface leans, b = open or shaded, a = how thick ----
let puffs = null;
function puffTexture() {
  if (puffs) return puffs;
  const S = 128, N = S * 2, d = new Uint8Array(N * N * 4), f = new Float32Array(S * S);
  const fbm = (x, y, z) => noise3(x, y, z) * .5 + noise3(x * 2.1, y * 2.1, z + 5) * .27 + noise3(x * 4.3, y * 4.3, z + 9) * .15 + noise3(x * 8.9, y * 8.9, z + 13) * .08;
  for (let c = 0; c < 4; c++) {
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = (i + .5) / S * 2 - 1, y = (j + .5) / S * 2 - 1, r = Math.hypot(x, y), z = c * 17.3;
      if (c === 3) { f[j * S + i] = smooth(.78, .1, r * (1 + .25 * Math.sin(Math.atan2(y, x) * 3 + 1))); continue; }          // a single soft crumb
      const wx = fbm(x * 1.6 + 3, y * 1.6, z) - .5, wy = fbm(x * 1.6, y * 1.6 + 8, z + 3) - .5, n = fbm((x + wx * .9) * 2.4 + 5, (y + wy * .9) * 2.4 + 2, z + 7);
      f[j * S + i] = clamp((smooth(1, .12, r + (n - .5) * .9) * (.35 + 1.1 * n)) * smooth(.98, .72, r), 0, 1);
    }
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const at = (a, b) => f[clamp(b, 0, S - 1) * S + clamp(a, 0, S - 1)], gx = at(i - 3, j) - at(i + 3, j), gy = at(i, j - 3) - at(i, j + 3), x = (i + .5) / S * 2 - 1, y = (j + .5) / S * 2 - 1, v = f[j * S + i];
      const nx = clamp(gx * 1.7 + x * .55, -1, 1), ny = clamp(gy * 1.7 + y * .55, -1, 1), k = ((c >> 1) * S + j) * N * 4 + ((c & 1) * S + i) * 4;
      d[k] = nx * 127 + 128; d[k + 1] = ny * 127 + 128; d[k + 2] = clamp(.55 + v * .6 + y * .15, 0, 1) * 255; d[k + 3] = v * 255;
    }
  }
  puffs = new THREE.DataTexture(d, N, N); puffs.minFilter = THREE.LinearMipmapLinearFilter; puffs.magFilter = THREE.LinearFilter; puffs.generateMipmaps = true; puffs.needsUpdate = true; puffs.userData.shared = true; return puffs;
}

// ---- light for things without a surface: sun through the real shadow map, lamps, sky. In the vertex shader, so it costs next to nothing ----
export const AIR_LIGHT = /* glsl */`
uniform vec3 uAir;
#if NUM_DIR_LIGHTS > 0
struct DirectionalLight { vec3 direction; vec3 color; }; uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
#endif
#if NUM_POINT_LIGHTS > 0
struct PointLight { vec3 position; vec3 color; float distance; float decay; }; uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; }; uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
#endif
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ]; uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
#endif
float airShadow(vec3 w){
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  vec4 c = directionalShadowMatrix[ 0 ] * vec4(w, 1.); c.xyz /= c.w; if (any(lessThan(c.xyz, vec3(0.))) || any(greaterThan(c.xyz, vec3(1.)))) return 1.;
  vec2 d = vec2(.0016, .0011); c.z -= .0006;
  return (texture(directionalShadowMap[ 0 ], c.xyz) + texture(directionalShadowMap[ 0 ], c.xyz + vec3(d, 0.)) + texture(directionalShadowMap[ 0 ], c.xyz - vec3(d, 0.)) + texture(directionalShadowMap[ 0 ], c.xyz + vec3(-d.y, d.x, 0.))) * .25;     // not textureLod: Direct3D cannot do that one in a vertex shader
#else
  return 1.;
#endif
}
// w: world place, v: the same seen from the eye
void airLight(vec3 w, vec3 v, out vec3 sun, out vec3 sunDir, out vec3 around){
  sun = vec3(0.); sunDir = vec3(0., 1., 0.); around = uAir;
#if NUM_DIR_LIGHTS > 0
  sunDir = directionalLights[ 0 ].direction; sun = directionalLights[ 0 ].color * .31831 * airShadow(w);
#endif
#if NUM_HEMI_LIGHTS > 0
  around += mix(hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, .62) * .31831;
#endif
#if NUM_POINT_LIGHTS > 0
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) { vec3 d = pointLights[ i ].position - v; float l = max(length(d), .35), a = 1. / pow(l, pointLights[ i ].decay); if (pointLights[ i ].distance > 0.) { float q = clamp(1. - pow(l / pointLights[ i ].distance, 4.), 0., 1.); a *= q * q; } around += pointLights[ i ].color * a * .2; }
#endif
}`;
// uniforms for a ShaderMaterial that uses AIR_LIGHT and fog
export const airUniforms = more => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uAtmo: { value: atmo }, ...more });

// Six vec4 a particle. iA place, birth  iB velocity, life  iC the velocity it settles into, drag  iD size from, size to, lands after, ground  iE tint, alpha  iF dice, picture, spin, skid
export const FLY = /* glsl */`
attribute vec4 iA, iB, iC, iD, iE, iF; uniform float uT;
vec3 fly(float age){
  float t = min(age, iD.z), k = iC.w, e = exp(-k * t); vec3 p = iA.xyz + iC.xyz * t + (iB.xyz - iC.xyz) * (1. - e) / k;
  float on = age - iD.z; if (on > 0.) { vec3 v = iC.xyz + (iB.xyz - iC.xyz) * e; p.xz += v.xz * iF.w * (1. - exp(-6. * on)); p.y = iD.w; }
  return p;
}`;
const DUST_V = /* glsl */`
${FLY}
${AIR_LIGHT}
#include <fog_pars_vertex>
varying vec2 vUv, vUv2, vRot; varying vec4 vC; varying vec3 vSun, vAround, vDir; varying float vWear, vUp, vFwd;
void main(){
  float age = uT - iA.w, u = age / iB.w; gl_Position = vec4(2., 2., 2., 1.);
  if (age < 0. || u >= 1.) return;
  vec3 p = fly(age); float size = mix(iD.x, iD.y, 1. - pow(1. - u, 2.6));
  float w = iF.x * 6.2831, sw = min(age, 1.5) * size * .28; p += vec3(sin(w + age * 2.1), .6 * sin(w * 3. + age * 1.7), cos(w * 2. + age * 1.9)) * sw;
  p.y = max(p.y, iD.w + size * .22);
  vec4 mvPosition = viewMatrix * vec4(p, 1.); float z = -mvPosition.z; if (z < .12) return;
  float a = w + iF.z * age, c = cos(a), s = sin(a); vec2 wide = iF.y > 2.5 ? vec2(1.) : vec2(1.12 + .34 * sin(w * 5.), 1. - .22 * sin(w * 5.));
  if (iF.w > 0.) { vec3 d = (viewMatrix * vec4(iB.xyz, 0.)).xyz; float l = length(d.xy); if (l > 1e-3) { c = d.x / l; s = d.y / l; wide = vec2(1. + iF.w / size * l / length(d), 1.); } }          // drawn out along its way
  vRot = vec2(c, s); vec2 q = position.xy; vec3 off = vec3(c * q.x * wide.x - s * q.y * wide.y, s * q.x * wide.x + c * q.y * wide.y, 0.) * size; mvPosition.xyz += off;
  airLight(p, mvPosition.xyz - off, vSun, vDir, vAround);
  vFwd = pow(clamp(-dot(normalize(mvPosition.xyz), -vDir), 0., 1.), 5.);
  vC = iE; vC.a *= smoothstep(0., .06, age) * smoothstep(.12, 1., z / (.35 + size * .9)); if (iF.y > 2.5) vC.a *= smoothstep(1., .75, u);
  vWear = u; vUp = (transpose(mat3(viewMatrix)) * off).y + p.y - iD.w;
  vUv = (q * .5 + .5 + vec2(mod(iF.y, 2.), floor(iF.y / 2.))) * .5;
  float f2 = mod(iF.y + 1., 3.); vec2 q2 = vec2(q.x * .8 - q.y * .6, q.x * .6 + q.y * .8) * .66 + .12 * vec2(sin(w * 9. + age * .5), cos(w * 11.)); vUv2 = (q2 * .5 + .5 + vec2(mod(f2, 2.), floor(f2 / 2.))) * .5;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const DUST_F = /* glsl */`
uniform sampler2D uPuff; varying vec2 vUv, vUv2, vRot; varying vec4 vC; varying vec3 vSun, vAround, vDir; varying float vWear, vUp, vFwd;
#include <fog_pars_fragment>
void main(){
  vec4 t = texture2D(uPuff, vUv); float hole = 1. - texture2D(uPuff, vUv2).a, wear = vWear * (.22 + .95 * hole * hole);          // it tears apart into rags, it does not fade as a disc
  float a = smoothstep(wear * .8, wear + .46 + .3 * vWear, t.a) * pow(1. - vWear, .9) * vC.a * smoothstep(-.02, .16, vUp); if (a < .004) discard;
  vec2 n2 = t.xy * 2. - 1.; vec3 n = normalize(vec3(vRot.x * n2.x - vRot.y * n2.y, vRot.y * n2.x + vRot.x * n2.y, .75));
  float day = clamp(dot(n, vDir) * .5 + .5, 0., 1.);
  vec3 c = vC.rgb * (vSun * (.36 + .72 * day * day + vFwd * (1.5 - t.a)) * .78 + vAround * (.84 + .4 * t.b) * vec3(.94, .985, 1.04));
  gl_FragColor = vec4(c, a);
  #include <fog_fragment>
  gl_FragColor.rgb *= a;
}`;
export const LUMP_BODY = /* glsl */`
  float age = uT - iA.w, u = age / iB.w; vSnP = position; objectNormal = vec3(0., 1., 0.); transformed = vec3(0., -500., 0.); vTint = vec4(1., 1., 1., 0.);
  if (age >= 0. && u < 1.) {
    float size = iD.x * smoothstep(1., .72, u), t = min(age, iD.z), w = iF.x * 6.2831; vec3 ax = normalize(vec3(sin(w), cos(w * 2.3), sin(w * 3.7 + 1.)));
    float a = w * 5. + iF.z * t, c = cos(a), s = sin(a); vec3 k = vec3(1. + .35 * sin(w * 7.), 1. - .25 * sin(w * 4.), 1. + .3 * cos(w * 9.)), q = position * k, n = normal / k;
    q = q * c + cross(ax, q) * s + ax * dot(ax, q) * (1. - c); n = n * c + cross(ax, n) * s + ax * dot(ax, n) * (1. - c);
    if (age > iD.z) q.y *= .78;
    // leaning the normal up: the bright snow around it lights its shady side
    transformed = fly(age) + q * size; objectNormal = normalize(n + vec3(0., age > iD.z ? 1.1 : .45, 0.)); vSnP = position * size + iF.x * 9.; vTint = vec4(iE.rgb, 1.);
  }`;

export const PALETTE = [new THREE.Color(1, 1, 1), new THREE.Color(TEAMS[0].color), new THREE.Color(TEAMS[1].color), new THREE.Color(0.55, 0.82, 1.0)];

export class Pool {
  constructor(max, base, material, order) {
    this.max = max; this.at = 0; this.top = 1; this.from = -1; this.wrapped = false; this.until = 0; this.r1 = { start: 0, count: 0 }; this.r2 = { start: 0, count: 0 };
    const buf = this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 24).fill(0), 24, 1); buf.setUsage(THREE.DynamicDrawUsage); this.a = buf.array;
    for (let i = 0; i < max; i++) { this.a[i * 24 + 3] = -1e6; this.a[i * 24 + 7] = 1; this.a[i * 24 + 11] = 1; }
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    ['iA', 'iB', 'iC', 'iD', 'iE', 'iF'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    g.instanceCount = 1; const m = this.mesh = new THREE.Mesh(g, material); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; m.raycast = () => { };
  }
  next(end) {
    const i = this.at; if (this.from < 0) this.from = i; else if (i === this.from) this.wrapped = true;
    this.at = (i + 1) % this.max; if (i + 1 > this.top) this.top = i + 1; this.fresh = (this.fresh || 0) + 1; if (end > this.until) this.until = end; return i * 24;
  }
  flush(time) {
    this.mesh.visible = time < this.until || time < .2;                        // the first moments count as busy, so the shaders get built while loading
    if (!this.fresh) return; const b = this.buf, n = Math.min(this.fresh, this.max), one = Math.min(n, this.max - this.from);
    b.updateRanges.length = 0; this.r1.start = this.from * 24; this.r1.count = one * 24; b.updateRanges.push(this.r1);
    if (n > one) { this.r2.start = 0; this.r2.count = (n - one) * 24; b.updateRanges.push(this.r2); }
    b.needsUpdate = true; this.mesh.geometry.instanceCount = this.top; this.fresh = 0; this.from = -1;
  }
}

export function createParticles(engine, level, ground) {
  const amount = clamp(engine.preset?.particles ?? 1, .3, 1.5), detail = engine.preset?.detail ?? 2;
  const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const uT = { value: 0 }, uAir = { value: new THREE.Vector3(.2, .25, .35) };
  const dustMat = new THREE.ShaderMaterial({ name: 'vfx-dust', vertexShader: DUST_V, fragmentShader: DUST_F, uniforms: airUniforms({ uT, uAir, uPuff: { value: puffTexture() } }), lights: true, fog: true, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const wind = { x: 0, y: 0, z: 0 }, white = new THREE.Color(1, 1, 1), night = new THREE.Color(0, 0, 0);          // night: a little light of their own for things that must be seen in the dark; black by day
  const lumpMat = snowMaterial('lump', { pars: FLY + 'varying vec4 vTint;', body: LUMP_BODY, fragPars: 'varying vec4 vTint; uniform vec3 uNight;', color: 'diffuseColor.rgb *= vTint.rgb; totalEmissiveRadiance += uNight * vTint.rgb * .8;', packed: '.25', uniforms: { uT, uNight: { value: night } } });
  const dust = new Pool(Math.round(2000 * amount), quad, dustMat, 6), lump = new Pool(Math.round(900 * amount), lumpGeometry(detail > 1 ? 1 : 0, 4, .24, 1.7), lumpMat, 0);
  dust.mesh.name = 'vfx:dust'; lump.mesh.name = 'vfx:lumps'; dust.mesh.receiveShadow = true; lump.mesh.receiveShadow = true;
  const tintAt = (a, i, t, k) => { const c = PALETTE[t]; a[i] = 1 + (c.r - 1) * k; a[i + 1] = 1 + (c.g - 1) * k; a[i + 2] = 1 + (c.b - 1) * k; };

  // When does it touch the snow? Walk along its path, then split the last step.
  function landing(x, y, z, vx, vy, vz, tx, ty, tz, k, sink, life) {
    let was = 0, h0 = y - ground(x, z) - sink; if (h0 <= 0) return 0;
    for (let t = .06; t < life; t += .06) {
      const e = (1 - Math.exp(-k * t)) / k, px = x + tx * t + (vx - tx) * e, pz = z + tz * t + (vz - tz) * e, h = y + ty * t + (vy - ty) * e - ground(px, pz) - sink;
      if (h <= 0) return was + (t - was) * h0 / (h0 - h); was = t; h0 = h;
    }
    return 1e6;
  }
  const fx = {
    wind, white, night, amount, detail, group: null, ground, meshes: [dust.mesh, lump.mesh], uT, uAir, get time() { return uT.value; },
    // how many of n to make at this quality
    n: n => { const v = n * Math.min(amount, 1.25), i = Math.floor(v); return i + (rnd() < v - i ? 1 : 0); },
    dust(x, y, z, vx, vy, vz, life, a, b, drag, fall, alpha, tint = 0, k = 0, delay = 0, frame = -1, along = 0) {
      const t = uT.value + delay, i = dust.next(t + life), A = dust.a, carry = .8;
      A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = t; A[i + 4] = vx; A[i + 5] = vy; A[i + 6] = vz; A[i + 7] = life;
      A[i + 8] = wind.x * carry; A[i + 9] = -fall; A[i + 10] = wind.z * carry; A[i + 11] = drag; A[i + 12] = a; A[i + 13] = b; A[i + 14] = 1e6; A[i + 15] = ground(x, z);
      tintAt(A, i + 16, tint, k); A[i + 19] = alpha; A[i + 20] = rnd(); A[i + 21] = frame < 0 ? Math.floor(rnd() * 3) : frame; A[i + 22] = span(-.9, .9); A[i + 23] = along;
    },
    lump(x, y, z, vx, vy, vz, life, size, drag = .5, delay = 0, tint = 0, k = 0) { fx.toss(lump, x, y, z, vx, vy, vz, life, size, drag, delay, tint, k, 0, .35, 14); },
    // the same for any pool of small solid things. kind: which picture; sink: how far out of the snow it lies, in sizes; spin: at most this many rad/s
    toss(pool, x, y, z, vx, vy, vz, life, size, drag, delay, tint, k, kind, sink, spin) {
      const t = uT.value + delay, i = pool.next(t + life), A = pool.a, tx = wind.x * .4, tz = wind.z * .4, ty = -9.81 / drag, up = size * sink, land = landing(x, y, z, vx, vy, vz, tx, ty, tz, drag, up, life);
      let floor = -500; if (land < 1e5) { const e = (1 - Math.exp(-drag * land)) / drag; floor = ground(x + tx * land + (vx - tx) * e, z + tz * land + (vz - tz) * e) + up; }
      A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = t; A[i + 4] = vx; A[i + 5] = vy; A[i + 6] = vz; A[i + 7] = life;
      A[i + 8] = tx; A[i + 9] = ty; A[i + 10] = tz; A[i + 11] = drag; A[i + 12] = size; A[i + 13] = size; A[i + 14] = land; A[i + 15] = floor;
      tintAt(A, i + 16, tint, k); A[i + 19] = 1; A[i + 20] = rnd(); A[i + 21] = kind; A[i + 22] = span(-spin, spin); A[i + 23] = .035;
    },
    update(dt, app) {
      uT.value += dt; const st = app?.state, storm = st?.storm || 0, P = app?.stage?.sky?.preset; windAt(level, st?.tick ?? uT.value * 60, 0, 1.2, 0, storm, wind);
      // light of the sky as an even glow; the sun, the hemisphere and the lamps are read by the shader itself
      const e = engine.scene.environmentIntensity ?? 1, sky = engine.hemi;
      const glow = (i, k) => P ? (P.zenith[i] * .35 + P.mid[i] * .35 + (P.anti[i] + P.toward[i]) * .10 + P.ground[i] * .10) * e : k;
      uAir.value.set(glow(0, .16), glow(1, .19), glow(2, .25));
      const h = sky ? sky.intensity * .28 : 0, s = engine.sun.intensity * .16, c = sky?.color, d = engine.sun.color, v = uAir.value;
      white.setRGB(v.x + (c ? c.r * h : 0) + d.r * s, v.y + (c ? c.g * h : 0) + d.g * s, v.z + (c ? c.b * h : 0) + d.b * s);
      // powder against a dark town would look like smoke; snow never does
      if (P && P.sunI <= 3) { night.copy(white).multiplyScalar(.5); v.x += night.r; v.y += night.g; v.z += night.b; } else night.setRGB(0, 0, 0);
    },
    // last thing in the frame: hand what was born to the graphics card
    flush() { dust.flush(uT.value); lump.flush(uT.value); },
    clear() { for (const p of [dust, lump]) { for (let i = 0; i < p.max; i++) p.a[i * 24 + 3] = -1e6; p.buf.updateRanges.length = 0; p.buf.needsUpdate = true; p.fresh = 0; p.from = -1; p.at = 0; p.top = 1; } },
    dispose() { for (const p of [dust, lump]) { p.mesh.removeFromParent(); p.mesh.geometry.dispose(); p.mesh.material.dispose(); } },
  };
  return fx;
}
