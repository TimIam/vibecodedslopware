// The far country: real ground from 60 m to 800 m out, so it slides against the fence as you move. Hills with forests,
// peaks, a city, or pack ice with bergs, lit once by the mood's light (with real mountain shadows) and sunk in the same haze as the sky.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { atmo, ATMO_FN } from './sky-fog.js';

const fract = v => v - Math.floor(v), sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const ha = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vn(x, y) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return mix(mix(ha(i, j), ha(i + 1, j), u), mix(ha(i, j + 1), ha(i + 1, j + 1), u), v); }
const fbm = (x, y, n) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * vn(x, y); const t = x * 1.62 + y * 1.18; y = y * 1.62 - x * 1.18 + 7.3; x = t + 3.1; a *= 0.5; } return s; };
const ridge = (x, y, n) => { let s = 0, a = 0.55, w = 1; for (let i = 0; i < n; i++) { let r = 1 - Math.abs(vn(x, y) * 2 - 1); r *= r; s += a * r * w; w = Math.min(1, r * 1.7); const t = x * 1.62 + y * 1.18; y = y * 1.62 - x * 1.18 + 11.7; x = t + 5.3; a *= 0.5; } return s; };

// height(x, z, r) for each kind of country; tree(x, z, y) = chance of a tree; colours: rock, wood (dark forest seen from afar).
const LANDS = {
  hills: { trees: 900, near: 96, far: 330, rock: [0.20, 0.17, 0.17], wood: [0.050, 0.070, 0.062], woodTop: 70, steep: 0.55,
    h: (x, z, r) => sm(95, 260, r) * (6 + 30 * fbm(x * 0.008, z * 0.008, 4)) + sm(330, 700, r) * (125 * Math.pow(ridge(x * 0.0024 + 4, z * 0.0024, 5), 1.35)) },
  city: { trees: 0, near: 90, far: 300, rock: [0.05, 0.05, 0.07], wood: [0.018, 0.022, 0.034], woodTop: 60, steep: 0.6,
    h: (x, z, r) => sm(380, 720, r) * (34 + 105 * fbm(x * 0.0035, z * 0.0035, 5)) },
  peaks: { trees: 800, near: 110, far: 340, rock: [0.075, 0.09, 0.12], wood: [0.010, 0.022, 0.028], woodTop: 46, steep: 0.42,
    h: (x, z, r) => sm(105, 200, r) * 7 * fbm(x * 0.02, z * 0.02, 3) + sm(210, 640, r) * (30 + 265 * Math.pow(ridge(x * 0.0031 + 9, z * 0.0031 + 2, 6), 1.5)) },
  alps: { trees: 900, near: 92, far: 330, rock: [0.23, 0.20, 0.23], wood: [0.040, 0.058, 0.070], woodTop: 62, steep: 0.44,
    h: (x, z, r) => sm(85, 230, r) * (4 + 34 * fbm(x * 0.009, z * 0.009, 4)) + sm(230, 620, r) * (35 + 235 * Math.pow(ridge(x * 0.0027 + 1.4, z * 0.0027 + 6, 6), 1.55)) },
  ice: { trees: 0, near: 0, far: 0, rock: [0.12, 0.24, 0.34], wood: [0, 0, 0], woodTop: -99, steep: 0.36,
    h: (x, z, r) => {
      const slab = Math.pow(ridge(x * 0.021, z * 0.021, 4), 3) * 7 * sm(62, 130, r);
      const b = fbm(x * 0.0125 + 20, z * 0.0125, 3), berg = sm(0.55, 0.585, b) * (14 + 46 * vn(x * 0.017, z * 0.017)) * sm(190, 300, r);
      return slab + berg + 2.2 * fbm(x * 0.06, z * 0.06, 2) * sm(62, 110, r);
    } },
};

const LIT = /* glsl */`
uniform vec4 uAtmo[7]; uniform vec3 uLight, uSunCol, uSkyAmb; ${ATMO_FN}`;
const END = /* glsl */`gl_FragColor = vec4(skFog(c, vRel, cameraPosition.y), 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

function land(L, detail, light, disc) {
  // the land lies low where the sun comes up or goes down, so that you see it
  const da = Math.atan2(disc[0], disc[2]), low = disc[1] < 0.2 ? 0.72 : 0;
  const gap = (a, r) => { let d = Math.abs(a - da) % 6.28319; if (d > 3.14159) d = 6.28319 - d; return 1 - low * Math.exp(-d * d * 14) * sm(200, 420, r); };
  const segs = [240, 360, 540, 640][detail], rows = [30, 42, 62, 72][detail], R0 = 58, R1 = 800;
  const pos = new Float32Array((segs + 1) * rows * 3), shade = new Float32Array((segs + 1) * rows), H = new Float32Array((segs + 1) * rows), rad = [];
  for (let j = 0; j < rows; j++) { const t = j / (rows - 1); rad.push(t < 0.28 ? R0 * Math.pow(200 / R0, t / 0.28) : t < 0.9 ? 200 + (t - 0.28) / 0.62 * 480 : 680 + (t - 0.9) * 1200); }      // most rows where the peaks are
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i <= segs; i++, k++) {
    const a = (i % segs) / segs * Math.PI * 2, r = rad[j], x = Math.sin(a) * r, z = Math.cos(a) * r;
    const y = L.h(x, z, r) * gap(a, r) - 2.2; H[k] = y; pos[k * 3] = x; pos[k * 3 + 1] = j === rows - 1 ? y - 60 : y; pos[k * 3 + 2] = z;
  }
  const at = (x, z) => { const r = Math.hypot(x, z); if (r < R0 || r > R1) return -2.2; const a = fract(Math.atan2(x, z) / (Math.PI * 2)) * segs, i = Math.floor(a), f = (r < 200 ? Math.log(r / R0) / Math.log(200 / R0) * 0.28 : r < 680 ? 0.28 + (r - 200) / 480 * 0.62 : 0.9 + (r - 680) / 1200) * (rows - 1), j = Math.min(rows - 2, Math.floor(f));
    const g = (jj, ii) => H[jj * (segs + 1) + ii]; return mix(mix(g(j, i), g(j, i + 1), a - i), mix(g(j + 1, i), g(j + 1, i + 1), a - i), f - j); };
  // shadows of peaks on each other, looked up once
  const [lx, ly, lz] = light, ll = Math.hypot(lx, lz), sx = lx / ll, sz = lz / ll, slope = ly / ll;
  for (let k = 0; k < shade.length; k++) { const x = pos[k * 3], y = H[k], z = pos[k * 3 + 2]; let s = 1;
    for (let d = 14, n = 0; n < 11; n++, d *= 1.36) s = Math.min(s, 1 - (at(x + sx * d, z + sz * d) - y - slope * d) / (4 + d * 0.06)); shade[k] = Math.max(0, Math.min(1, s)); }
  const idx = new Uint32Array(segs * (rows - 1) * 6);
  for (let j = 0, k = 0; j < rows - 1; j++) for (let i = 0; i < segs; i++) { const a = j * (segs + 1) + i, b = a + segs + 1; idx[k++] = a; idx[k++] = b; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = b; idx[k++] = b + 1; }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('shade', new THREE.BufferAttribute(shade, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const n = g.attributes.normal; for (let j = 0; j < rows; j++) { const a = j * (segs + 1), b = a + segs; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z); n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return { g, at };
}

const LAND_V = /* glsl */`attribute float shade; varying vec3 vP, vN, vRel; varying float vS;
void main(){ vP = position; vN = normal; vS = shade; vRel = position - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const LAND_F = /* glsl */`
precision highp float; precision highp sampler3D;
varying vec3 vP, vN, vRel; varying float vS; uniform sampler3D uNoise; uniform vec3 uRock, uWood; uniform float uWoodTop, uSteep, uIce; ${LIT}
void main(){
  float far = length(vRel);
  vec4 a = texture(uNoise, vP * .0041), b = texture(uNoise, vP * .019), c2 = texture(uNoise, vP * .083);
  vec3 N = normalize(normalize(vN) + (vec3(a.g, b.g, a.b) - .5) * vec3(1.1, .3, 1.1) + (vec3(c2.g, .5, c2.b) - .5) * .5 * smoothstep(420., 90., far));
  float snowy = smoothstep(uSteep, uSteep + .20, N.y + (b.r - .5) * .42 + (a.r - .5) * .2);
  vec3 alb = mix(uRock * (.6 + .9 * b.r), vec3(.80, .84, .91), snowy);
  if (uIce > .5) alb = mix(vec3(.16, .40, .54) * (.7 + .5 * b.r), vec3(.74, .81, .90), snowy);
  // forest seen from afar: dark, broken by clearings, thinning towards the tree line
  float wood = smoothstep(.36, .52, a.r * .6 + b.r * .4 + .10) * smoothstep(uWoodTop, uWoodTop * .45, vP.y + (b.g - .5) * 34.) * smoothstep(3., 9., vP.y);
  alb = mix(alb, uWood * (.6 + 1.1 * c2.r) + vec3(.10, .11, .125) * smoothstep(.45, .8, c2.g), wood * .90);
  float nl = max(dot(N, uLight), 0.);
  float sh = smoothstep(.15, .75, vS);
  vec3 c = alb * (uSunCol * nl * sh * .46 + uSkyAmb * (.55 + .45 * N.y) * (1. + uIce * 1.6));
  ${END}
}`;

// A conifer: tiers of drooping boughs with ragged hems, snow lying on the upper side of each.
function conifer(tiers, sides) {
  const p = [], w = [];
  for (let k = 0; k < tiers; k++) { const f = k / tiers, r = 0.21 * Math.pow(1 - f, 0.85) + 0.015, y0 = 0.05 + f * 0.86, y1 = Math.min(1, y0 + 0.30 * (1 - f * 0.45)), n = sides * 2;
    const at = i => { const j = ((i % n) + n) % n, a = (j + k * 0.7) / n * 6.28318, q = r * (j & 1 ? 0.66 : 0.92 + 0.16 * ha(j, k)); return [Math.sin(a) * q, y0 - (j & 1 ? -0.030 : 0.012) * (1 - f * 0.5), Math.cos(a) * q]; };
    for (let i = 0; i < n; i++) { p.push(...at(i), ...at(i + 1), 0, y1, 0); w.push(i & 1 ? 0.18 : 0, i & 1 ? 0 : 0.18, 1); } }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('up', new THREE.Float32BufferAttribute(w, 1)); g.computeVertexNormals(); return g;
}
const TREE_V = /* glsl */`attribute float up; attribute vec4 at; attribute vec2 form; varying vec3 vRel, vN; varying float vUp, vR; varying vec3 vP;
void main(){ float a = form.y * 6.28; mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a)); vec3 p = position; p.xz = r * p.xz * form.x; vN = normal; vN.xz = r * vN.xz; p = p * at.w + at.xyz; vP = p; vUp = up; vR = form.y; vRel = p - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const TREE_F = /* glsl */`precision highp float; precision highp sampler3D;
varying vec3 vRel, vN, vP; varying float vUp, vR; uniform sampler3D uNoise; uniform vec3 uWood; ${LIT}
void main(){ float n = texture(uNoise, vP * .055).b, s = smoothstep(.10, .34, vUp + (n - .5) * .5 + (vR - .5) * .2);
  vec3 alb = mix(uWood * (.7 + 1.1 * vR), vec3(.62, .68, .78), s * .78); vec3 N = normalize(vN + vec3(0., .35, 0.));
  float through = pow(max(dot(normalize(vRel), uAtmo[0].xyz), 0.), 12.) * (1. - s) * .10;
  vec3 c = alb * (uSunCol * max(dot(N, uLight), 0.) * .42 + uSkyAmb * (.30 + .5 * vUp)) + uSunCol * through; ${END} }`;

// ---- the city beyond the market: towers, gabled streets, a cathedral. One mesh; windows are worked out in the shader ----
function city(R) {
  const parts = [];
  const add = (geo, x, y, z, ry, kind, seed) => { geo = geo.index ? geo.toNonIndexed() : geo; geo.deleteAttribute('uv'); geo.computeVertexNormals(); const n = geo.attributes.position.count, w = new Float32Array(n * 3), q = geo.attributes.position, m = geo.attributes.normal;
    for (let i = 0; i < n; i++) { const side = Math.abs(m.getX(i)) > 0.7; w[i * 3] = (side ? q.getZ(i) : q.getX(i)) + seed * 37; w[i * 3 + 1] = Math.abs(m.getY(i)) > 0.35 ? -1 : q.getY(i) + 0.001; w[i * 3 + 2] = kind + (Math.floor(seed * 63) + 0.5) / 64; }
    geo.setAttribute('win', new THREE.BufferAttribute(w, 3)); geo.rotateY(ry).translate(x, y, z); parts.push(geo); };
  const box = (w, h, d, y = 0) => new THREE.BoxGeometry(w, h, d).translate(0, y + h / 2, 0);
  const gable = (w, h, d, y) => { const s = new THREE.CylinderGeometry(0.001, Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).scale(w, h, d).translate(0, y + h / 2, 0); return s; };
  const ridgeRoof = (w, h, d, y) => { const g = new THREE.BoxGeometry(w, h, d), q = g.attributes.position; for (let i = 0; i < q.count; i++) if (q.getY(i) > 0) q.setX(i, 0); return g.translate(0, y + h / 2, 0); };
  for (let ring = 0; ring < 3; ring++) { const n = [58, 64, 60][ring], r0 = [118, 175, 262][ring];
    for (let i = 0; i < n; i++) {
      const a = (i + R() * 0.7) / n * Math.PI * 2, r = r0 + R() * 42, x = Math.sin(a) * r, z = Math.cos(a) * r, ry = a + (R() - 0.5) * 0.5, s = R();
      const w = 9 + R() * 9, d = 9 + R() * 8, tall = ring === 0 ? 7 + R() * 9 : ring === 1 ? 12 + R() * 17 : 20 + Math.pow(R(), 2.4) * 74;
      if (tall > 34) { add(box(w, tall * 0.66, d), x, -3, z, ry, 0, s); add(box(w * 0.74, tall * 0.26, d * 0.74, tall * 0.66), x, -3, z, ry, 0, s); add(box(w * 0.42, tall * 0.10, d * 0.42, tall * 0.92), x, -3, z, ry, 1, s); if (s > 0.45) add(new THREE.CylinderGeometry(0.12, 0.5, tall * 0.2, 5).translate(0, tall * 1.12, 0), x, -3, z, ry, 1, s); }
      else { add(box(w, tall, d), x, -3, z, ry, 0, s); add((R() < 0.72 ? ridgeRoof : gable)(w * 1.12, 4 + R() * 5, d * 1.12, tall), x, -3, z, ry, 1, s); if (s > 0.5) add(box(1.1, 4, 1.1, tall + 0.6).translate(w * 0.27, 0, 0), x, -3, z, ry, 1, s); }
    } }
  for (const [a, r, k] of [[0.42, 150, 1], [3.75, 165, 0.85], [2.2, 210, 1.15]]) { const x = Math.sin(a) * r, z = Math.cos(a) * r;    // steeples you can steer by
    add(box(11 * k, 30 * k, 11 * k), x, -3, z, a, 2, 0.3); add(new THREE.CylinderGeometry(0.05, 7.6 * k, 34 * k, 8).translate(0, 47 * k, 0), x, -3, z, a, 1, 0.3); add(box(16 * k, 17 * k, 34 * k).translate(0, 0, 20 * k), x, -3, z, a, 2, 0.6); add(gable(17 * k, 11 * k, 36 * k, 17 * k).translate(0, 0, 20 * k), x, -3, z, a, 1, 0.6);
    for (const [u, v] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) add(new THREE.CylinderGeometry(0.03, 1.4 * k, 9 * k, 5).translate(u * k, 33 * k, v * k), x, -3, z, a, 1, 0.3); }
  const g = mergeGeometries(parts); for (const p of parts) p.dispose(); return g;
}
const CITY_V = /* glsl */`attribute vec3 win; varying vec3 vRel, vN, vWin; varying float vY;
void main(){ vN = normal; vWin = win; vY = position.y; vRel = position - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const CITY_F = /* glsl */`precision highp float; varying vec3 vRel, vN, vWin; varying float vY; ${LIT}
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  float kind = floor(vWin.z + .002), seed = (floor(fract(vWin.z) * 64.) + .5) / 64., up = smoothstep(.25, .6, vN.y);
  vec3 alb = mix(vec3(.085, .070, .085), vec3(.16, .10, .085), seed); alb = mix(alb, vec3(.72, .77, .86), up);
  vec3 c = alb * (uSunCol * max(dot(vN, uLight), 0.) * .32 + uSkyAmb * (.6 + .4 * vN.y));
  c += vec3(.20, .095, .035) * exp(-max(vY, 0.) * .11) * (1. - up);                      // street lamps far below
  if (vWin.y > 0. && kind != 1.) {
    vec2 g = kind > 1.5 ? vec2(3.2, 9.) : vec2(2.1, 3.1), u = vec2(vWin.x, vWin.y) / g, f = fract(u), i = floor(u), w = fwidth(u);
    float r = h(i + seed * 91.), on = step(kind > 1.5 ? .2 : .56, r);
    vec2 e = kind > 1.5 ? vec2(.17, .30) : vec2(.23, .27); vec2 m = smoothstep(e + w, e - w, abs(f - .5));
    float soft = clamp(max(w.x, w.y) * 1.4 - .4, 0., 1.), pane = mix(m.x * m.y, 4. * e.x * e.y, soft); on = mix(on, .42, soft);
    vec3 warm = mix(vec3(1., .50, .17), vec3(1., .74, .42), h(i * 1.7 + 3.)); if (r > .965) warm = vec3(.45, .70, 1.);
    c = mix(c, c * .5, pane * .5) + warm * pane * on * (.55 + 1.5 * h(i + 9.) * h(i + 5.));
  }
  ${END}
}`;

// Small far lamps: cabins, a village, a ship's anchor watch. Soft dots that twinkle a little.
const LAMP_V = /* glsl */`attribute vec4 col; varying vec3 vC; uniform float uTime, uPx; uniform vec4 uAtmo[7]; ${ATMO_FN}
void main(){ vec3 rel = position - cameraPosition; float d = length(rel); vec2 t = skSeen(rel, cameraPosition.y); vC = col.rgb * (.82 + .18 * sin(uTime * (1.3 + col.a) + col.a * 50.)) * sqrt(t.x) * t.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_PointSize = clamp(uPx * 2.6 / d, 2., 14.); }`;
const LAMP_F = /* glsl */`precision highp float; varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * (exp(-r * r * 7.) * 2.2 + .25 * max(0., 1. - r)), 1.); }`;

export function createFar(P, noise, light, disc, detail, rand) {
  const L = LANDS[P.far], group = new THREE.Group(); group.name = 'far'; const bin = [];
  const v3 = a => ({ value: new THREE.Vector3(...a) }), I = P.sunI;
  const shared = { uAtmo: { value: atmo }, uNoise: { value: noise }, uLight: v3(light), uSunCol: v3(P.sun.map(c => c * I)), uSkyAmb: v3(P.hemiSky.map((c, i) => mix(c * P.hemiI, P.mid[i], 0.55) * (I > 3 ? 0.62 : 0.55))) };
  const add = (o, order) => { o.frustumCulled = false; o.renderOrder = order; o.matrixAutoUpdate = false; o.castShadow = o.receiveShadow = false; o.raycast = () => {}; group.add(o); bin.push(o.geometry, o.material); return o; };
  const mat = (vs, fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { ...shared, ...u }, ...o });
  const { g, at } = land(L, detail, light, disc);
  add(new THREE.Mesh(g, mat(LAND_V, LAND_F, { uRock: v3(L.rock), uWood: v3(L.wood), uWoodTop: { value: L.woodTop }, uSteep: { value: L.steep }, uIce: { value: P.far === 'ice' ? 1 : 0 } })), 880);

  if (L.trees) {
    const n = Math.round(L.trees * [0.5, 0.8, 1.2, 1.5][detail]), a = [], f = [];
    for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
      const r = L.near + (L.far - L.near) * Math.pow(rand(), 1.5), b = rand() * 6.28318, x = Math.sin(b) * r, z = Math.cos(b) * r;
      if (vn(x * 0.022 + 9, z * 0.022) < 0.40 + 0.25 * rand()) continue;            // in stands, with gaps between
      a.push(x, at(x, z) - 0.7, z, 8 + rand() * 9); f.push(0.85 + rand() * 0.5, rand()); i++;
    }
    const base = conifer([4, 5, 6, 7][detail], [4, 5, 6, 7][detail]), ig = new THREE.InstancedBufferGeometry(); ig.setAttribute('position', base.attributes.position); ig.setAttribute('normal', base.attributes.normal); ig.setAttribute('up', base.attributes.up);
    ig.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); ig.setAttribute('form', new THREE.InstancedBufferAttribute(new Float32Array(f), 2)); ig.instanceCount = f.length / 2;
    add(new THREE.Mesh(ig, mat(TREE_V, TREE_F, { uWood: v3(L.wood) }, { side: THREE.DoubleSide })), 870);
  }
  if (P.far === 'city') add(new THREE.Mesh(city(rand), mat(CITY_V, CITY_F, {})), 870);

  // lamps
  const lp = [], lc = [], lamp = (x, y, z, c, k) => { lp.push(x, y, z); lc.push(c[0] * k, c[1] * k, c[2] * k, rand()); }, amber = [1, 0.52, 0.17], cool = [0.75, 0.86, 1], red = [1, 0.10, 0.05];
  const spots = { hills: [30, 1.3], alps: [16, 1.4], peaks: [14, 1.1], city: [90, 0.8], ice: [0, 0] }[P.far];
  for (let c = 0; c < spots[0]; c++) { const b = rand() * 6.28318, r = 130 + rand() * 230; for (let i = 0, m = 1 + Math.floor(rand() * 4); i < m; i++) { const x = Math.sin(b) * r + rand() * 26, z = Math.cos(b) * r + rand() * 26; lamp(x, at(x, z) + 2.5 + rand() * 2, z, rand() > 0.12 ? amber : cool, spots[1] * (0.6 + rand())); } }
  if (P.far === 'city') for (let i = 0; i < 12; i++) { const b = rand() * 6.28318, r = 270 + rand() * 40; lamp(Math.sin(b) * r, 55 + rand() * 30, Math.cos(b) * r, red, 1.2); }
  let lamps = null;
  if (lp.length) { const lg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)).setAttribute('col', new THREE.Float32BufferAttribute(lc, 4));
    lamps = add(new THREE.Points(lg, new THREE.ShaderMaterial({ vertexShader: LAMP_V, fragmentShader: LAMP_F, uniforms: { uAtmo: shared.uAtmo, uTime: { value: 0 }, uPx: { value: 900 } }, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })), 905); }

  return { group, at, update(t, px) { if (lamps) { lamps.material.uniforms.uTime.value = t; lamps.material.uniforms.uPx.value = px; } }, dispose() { for (const b of bin) b.dispose(); } };
}
