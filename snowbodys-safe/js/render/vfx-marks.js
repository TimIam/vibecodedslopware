// What stays for a while: splats that stick to things and slide off, the contents of people's pockets, and the rings under your team.
import * as THREE from 'three';
import { snowMaterial, lumpGeometry, FLY, Pool, PALETTE, rnd, span, clamp, smooth } from './vfx-core.js';

const dyn = (g, name, n, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };

// ---- splats: an irregular pancake with rays and a few crumbs around it, every one different (all shape comes from a seed in the shader) ----
const PATCH = /* glsl */`
attribute vec4 pA, pB, pC, pD; uniform float uT;
vec3 patchAt(float r, float th, float part, float s, float depth){
  vec3 res; if (part < .5) {
    float R = .82 + .12 * sin(th * 3. + s) + .08 * sin(th * 5. + s * 2.3) + .055 * sin(th * 8. + s * 4.1) + .035 * sin(th * 13. + s * 1.3), q = r * R;
    vec2 p = vec2(cos(th), sin(th)) * q; float n = sin(p.x * 6.1 + s) * sin(p.y * 5.3 + s * 1.7) * .5 + sin(p.x * 13. + s * 3.) * sin(p.y * 11.7 - s) * .28;
    float h = pow(max(1. - r * r, 0.), .55) * (.74 + .5 * n) * mix(1., .55, smoothstep(.35, .9, q)); res = vec3(p, r > .99 ? -.25 : h) * vec3(1., 1., depth);
  } else {
  float a = part * 2.4 + s * 5., d = .95 + .5 * fract(sin(part * 12.9 + s * 7.) * 437.), k = .06 + .09 * fract(sin(part * 4.1 + s * 3.) * 911.);
  res = vec3(cos(a) * d + cos(th) * r * k, sin(a) * d + sin(th) * r * k, (r > .99 ? -.3 : sqrt(max(1. - r * r, 0.))) * k * .8); }
  return res;
}`;
const PATCH_BODY = /* glsl */`
  float age = uT - pA.w; transformed = vec3(0., -500., 0.); objectNormal = vec3(0., 1., 0.); vSnP = position; vDent = 1.;
  if (age >= 0. && uT < pC.w) {
    vec3 n = pB.xyz, tx = pC.xyz, ty = cross(n, tx); float s = pD.x, size = pB.w * (1. - .55 * exp(-age * 26.)) * smoothstep(0., .22, pC.w - uT), st = pD.z, wall = 1. - abs(n.y);
    float r = position.x, th = position.y, part = position.z, e = .04; vec3 a = patchAt(r, th, part, s, pD.y), b = patchAt(max(r - e, 0.), th, part, s, pD.y), c = patchAt(r, th + e * 2., part, s, pD.y);
    vec3 du = a - b, dv = c - a; vec3 nn = cross(du, dv); if (r < .02 || dot(nn, nn) < 1e-12) nn = vec3(0., 0., 1.); if (nn.z < 0.) nn = -nn; nn.z = max(nn.z, .02);
    a.x *= st; nn.x /= st;
    vec3 p = (tx * a.x + ty * a.y + n * a.z) * size; float creep = pD.w * (1. - exp(-age * .22)) * wall; p.y -= creep * (1. + .5 * a.y) + wall * creep * .4 * max(0., -p.y / size);
    transformed = pA.xyz + p; objectNormal = normalize(tx * nn.x + ty * nn.y + n * nn.z); vSnP = p + s; vDent = mix(.78, 1., clamp(a.z / max(pD.y, .01) * 1.4, 0., 1.));
  }`;
function patchGeometry(detail) {
  const P = [], I = [], add = (part, rings, segs) => {
    const base = P.length / 3; for (let i = 0; i <= rings; i++) for (let j = 0; j <= segs; j++) P.push(Math.pow(i / rings, .8), j / segs * Math.PI * 2, part);
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const a = base + i * (segs + 1) + j, b = a + segs + 1; if (i) I.push(a, b, a + 1); I.push(a + 1, b, b + 1); }
  };
  add(0, detail > 1 ? 7 : 5, detail > 1 ? 30 : 20); for (let k = 1; k <= (detail ? 6 : 3); k++) add(k, 2, 7);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(1), 3)); g.setIndex(I); return g;
}

export function createPatches(fx, level) {
  const MAX = fx.detail > 1 ? 96 : fx.detail ? 64 : 40, g = patchGeometry(fx.detail), A = dyn(g, 'pA', MAX, 4), B = dyn(g, 'pB', MAX, 4), C = dyn(g, 'pC', MAX, 4), D = dyn(g, 'pD', MAX, 4);
  const mat = snowMaterial('patch', { pars: PATCH + 'varying float vDent;', body: PATCH_BODY, fragPars: 'varying float vDent;', hollow: 'vDent', packed: '.2', uniforms: { uT: fx.uT } });
  mat.side = THREE.DoubleSide; const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.name = 'vfx:splats'; mesh.raycast = () => { };
  const recs = Array.from({ length: MAX }, () => ({ on: false, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, size: 0, falls: 0, dies: 0, creep: 0, born: 0, wall: -1 })); let next = 0, top = 1, dirty = true; const t = new THREE.Vector3(), n = new THREE.Vector3(), cold = (level.tempC ?? -8) < -14 ? 1.3 : 1;
  g.instanceCount = 1;
  return {
    mesh,
    // stick: 0..1 how well it holds. vx,vy,vz: the way the ball was going, which is the way the splat is drawn out
    add(x, y, z, nx, ny, nz, vx, vy, vz, size, depth, stick, wall = -1) {
      const i = next, r = recs[i]; next = (next + 1) % MAX; top = Math.max(top, i + 1); const now = fx.time, steep = 1 - Math.abs(ny), d = vx * nx + vy * ny + vz * nz, sp = Math.hypot(vx, vy, vz) || 1;
      n.set(nx, ny, nz).normalize(); t.set(vx - nx * d, vy - ny * d, vz - nz * d); const slant = t.length() / sp; if (slant < .05) t.set(nz, .01, -nx).cross(n); if (t.lengthSq() < 1e-6) t.set(1, 0, 0); t.addScaledVector(n, -t.dot(n)).normalize();
      // on something upright it lets go sooner or later; loose snow first
      const holds = steep > .5 ? (3 + 26 * stick * stick * (.5 + rnd())) * cold : 1e6, creep = steep > .5 ? span(.03, .14) * (1.4 - stick) : 0;
      r.on = true; r.x = x; r.y = y; r.z = z; r.nx = nx; r.ny = ny; r.nz = nz; r.size = size; r.born = now; r.creep = creep; r.falls = now + holds; r.dies = steep > .5 ? r.falls + .2 : now + 90; r.wall = wall;
      A.setXYZW(i, x, y, z, now); B.setXYZW(i, n.x, n.y, n.z, size); C.setXYZW(i, t.x, t.y, t.z, r.dies); D.setXYZW(i, rnd() * 40, depth, 1 + slant * .75, creep); dirty = true;
    },
    drop(i) { const r = recs[i]; r.on = false; const now = fx.time; if (C.getW(i) > now + .2) { C.setW(i, now + .2); dirty = true; } },
    // everything that sticks to a wall which is no more
    dropWall(id) { for (let i = 0; i < MAX; i++) if (recs[i].on && recs[i].wall === id) this.drop(i); },
    update() {
      const now = fx.time; for (let i = 0; i < top; i++) {
        const r = recs[i]; if (!r.on || now < r.falls) { if (r.on && now > r.dies) r.on = false; continue; } r.on = false; const y = r.y - r.creep * .9;
        for (let k = fx.n(5 + r.size * 14); k > 0; k--) { const a = span(-1, 1) * r.size * .7; fx.lump(r.x + r.nz * a + r.nx * .03, y + span(-.6, .6) * r.size, r.z - r.nx * a + r.nz * .03, r.nx * span(.1, .5), span(-.3, .1), r.nz * span(.1, .5), span(1.6, 2.6), span(.014, .04)); }
        for (let k = fx.n(3); k > 0; k--) fx.dust(r.x + r.nx * .08, y, r.z + r.nz * .08, r.nx * .3 + span(-.2, .2), -.6, r.nz * .3 + span(-.2, .2), .9, .08, .3, 2, .5, .35);
      }
      if (dirty) { A.needsUpdate = B.needsUpdate = C.needsUpdate = D.needsUpdate = true; g.instanceCount = top; dirty = false; }
    },
    clear() { for (let i = 0; i < MAX; i++) { recs[i].on = false; C.setW(i, -1); } next = 0; dirty = true; },
    dispose() { mesh.removeFromParent(); g.dispose(); mat.dispose(); },
  };
}

// ---- pockets: a mitten, a pom-pom, somebody's carrot, a spare hat. They fly when a player is out, and lie in the snow for a while ----
function pocketGeometry() {
  const P = [], N = [], C = [], K = [], I = [], m = new THREE.Matrix4(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  // team: how much of the colour is the team's. pos/scale/rot place the piece, metres
  const put = (geo, kind, colour, team, [x, y, z], [sx, sy, sz] = [1, 1, 1], [rx, ry, rz] = [0, 0, 0]) => {
    if (!geo.attributes.normal) geo.computeVertexNormals(); m.compose(v.set(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)); nm.getNormalMatrix(m);
    const base = P.length / 3, p = geo.attributes.position, n = geo.attributes.normal, c = new THREE.Color(colour), q = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).applyMatrix4(m); P.push(q.x, q.y, q.z); const k = .82 + .18 * Math.sin(q.y * 330) * Math.sin(q.x * 260 + q.z * 260); q.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(q.x, q.y, q.z); C.push(c.r * k, c.g * k, c.b * k); K.push(kind, team); }
    for (let i = 0; i < (geo.index ? geo.index.count : p.count); i++) I.push(base + (geo.index ? geo.index.getX(i) : i)); geo.dispose();
  };
  const ball = (a = 12, b = 8) => new THREE.SphereGeometry(1, a, b), rib = 0xf4ead8;
  put(ball(), 0, 0xffffff, 1, [0, .02, 0], [.058, .078, .034]); put(ball(8, 6), 0, 0xffffff, 1, [.058, .0, 0], [.022, .046, .022], [0, 0, -.65]); put(new THREE.CylinderGeometry(.044, .048, .055, 14, 2), 0, rib, 0, [0, -.075, 0], [1, 1, .72]);
  put(lumpGeometry(2, 9, .22, 4.5), 1, rib, 0, [0, 0, 0], [.058, .056, .058]);
  put(new THREE.ConeGeometry(.026, .17, 10, 4).rotateX(Math.PI / 2), 2, 0xf07a1c, 0, [0, 0, .02]); put(ball(8, 6), 2, 0xd9650f, 0, [0, 0, -.066], [.026, .026, .016]); for (let i = 0; i < 3; i++) put(new THREE.ConeGeometry(.007, .055, 5), 2, 0x5c8a3a, 0, [Math.sin(i * 2.1) * .012, Math.cos(i * 2.1) * .012, -.095], [1, 1, 1], [-1.4 + i * .2, 0, (i - 1) * .4]);
  put(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 3, 0xffffff, 1, [0, 0, 0], [.115, .125, .115]); put(new THREE.TorusGeometry(.108, .022, 8, 20).rotateX(Math.PI / 2), 3, rib, 0, [0, .005, 0]); put(lumpGeometry(1, 5, .2, 4), 3, rib, 0, [0, .14, 0], [.036, .034, .036]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 2)); g.setIndex(I); return g;
}
export function createPockets(fx) {
  const mat = new THREE.MeshStandardMaterial({ roughness: .92, vertexColors: true, side: THREE.DoubleSide }); mat.name = 'vfx-pockets';
  mat.onBeforeCompile = sh => {
    sh.uniforms.uT = fx.uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${FLY}\nattribute vec2 aKind; varying vec3 vTeam;`).replace('#include <begin_vertex>', '').replace('#include <beginnormal_vertex>', /* glsl */`
      vec3 transformed = vec3(0., -500., 0.), objectNormal = vec3(0., 1., 0.); vTeam = mix(vec3(1.), iE.rgb, aKind.y);
      { float age = uT - iA.w, u = age / iB.w; if (age >= 0. && u < 1. && abs(aKind.x - iF.y) < .5) {
        float w = iF.x * 6.2831, a = w + iF.z * min(age, iD.z), c = cos(a), s = sin(a), o = 1. - c; vec3 k = normalize(vec3(cos(w), sin(w * 3.) * .5, sin(w)));
        mat3 R = mat3(c + k.x * k.x * o, k.x * k.y * o + k.z * s, k.x * k.z * o - k.y * s, k.x * k.y * o - k.z * s, c + k.y * k.y * o, k.y * k.z * o + k.x * s, k.x * k.z * o + k.y * s, k.y * k.z * o - k.x * s, c + k.z * k.z * o);
        transformed = fly(age) + R * position * iD.x * smoothstep(0., .08, age); transformed.y -= smoothstep(.86, 1., u) * .16; objectNormal = R * normal; } }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTeam;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTeam;');
  };
  mat.customProgramCacheKey = () => 'vfx-pockets'; const pool = new Pool(28, pocketGeometry(), mat, 0); pool.mesh.name = 'vfx:pockets'; pool.mesh.receiveShadow = true;
  return {
    mesh: pool.mesh,
    throw(x, y, z, dx, dz, team, count) {
      for (let i = 0; i < count; i++) { const kind = i === 0 ? 0 : 1 + Math.floor(rnd() * 3), a = span(-1.1, 1.1), c = Math.cos(a), s = Math.sin(a), v = span(1.2, 3.2);
        fx.toss(pool, x, y, z, (dx * c - dz * s) * v, span(4.2, 6.6), (dz * c + dx * s) * v, span(9, 13), 1.35, .25, i * .02, 1 + team, 1, kind, .042, 13); }
    },
    flush() { pool.flush(fx.time); },
    clear() { for (let i = 0; i < pool.max; i++) pool.a[i * 24 + 3] = -1e6; pool.buf.updateRanges.length = 0; pool.buf.needsUpdate = true; pool.until = 0; },
    dispose() { pool.mesh.removeFromParent(); pool.mesh.geometry.dispose(); mat.dispose(); },
  };
}

// ---- rings: whose side somebody is on, at a glance. A quiet arrowhead under yourself ----
const RING_V = /* glsl */`
attribute vec4 rA, rB, rC; uniform vec3 uWhite; varying vec2 vQ; varying vec4 vC; varying float vMe;
#include <fog_pars_vertex>
void main(){
  gl_Position = vec4(2., 2., 2., 1.); if (rA.w <= 0.) return; vec2 q = position.xy * .62; float c = cos(rB.z), s = sin(rB.z); vec2 o = vec2(c * q.x + s * q.y, -s * q.x + c * q.y);
  vec4 mvPosition = viewMatrix * vec4(rA.x + o.x, rA.y + o.x * rB.x + o.y * rB.y + .045, rA.z + o.y, 1.); mvPosition.z += .03; vQ = position.xy * 1.476; vMe = rB.w; vC = vec4(rC.rgb * (uWhite * .75 + .16), rA.w); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const RING_F = /* glsl */`
varying vec2 vQ; varying vec4 vC; varying float vMe;
#include <fog_pars_fragment>
void main(){
  float d = length(vQ), w = fwidth(d) + .015, ring = smoothstep(.085 + w, .03, abs(d - 1.)), a = ring * .92 + .16 * smoothstep(1., .35, d) * step(d, 1.);
  if (vMe > .5) { float g = smoothstep(.62, .80, vQ.y / max(d, .01)); a = ring * (.30 + .7 * g) * .8; vec2 q = vec2(abs(vQ.x), vQ.y - 1.12); float tip = max(q.x * .8 + q.y * .75 - .13, -q.y - .02); a = max(a, smoothstep(.02 + w, 0., tip) * .95); }
  a *= vC.a; if (a < .01) discard; gl_FragColor = vec4(vC.rgb, a);
  #include <fog_fragment>
  gl_FragColor.rgb *= a;
}`;
export function createRings(fx, airUniforms) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = dyn(g, 'rA', 16, 4), B = dyn(g, 'rB', 16, 4), C = dyn(g, 'rC', 16, 4), shown = new Float32Array(16); g.instanceCount = 1;
  const mat = new THREE.ShaderMaterial({ name: 'vfx-rings', vertexShader: RING_V, fragmentShader: RING_F, uniforms: airUniforms({ uWhite: { value: fx.white } }), fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 4; mesh.name = 'vfx:rings'; mesh.raycast = () => { };
  return {
    mesh,
    update(dt, app) {
      const me = app?.playing ? app.myView : null; let n = 0;
      for (let i = 0; i < 16; i++) {
        const v = app?.views?.[i], mine = me && i === app.me, want = me && v && v.alive && v.team === me.team && !(mine && app.camera?.first && app.watching === i) ? (mine ? .64 : .78) : 0;
        shown[i] += (want - shown[i]) * Math.min(1, dt * 8); if (!v || shown[i] < .02 || !me) { if (!me) shown[i] = 0; continue; }
        const y = fx.ground(v.x, v.z), e = .3, c = PALETTE[1 + v.team];
        A.setXYZW(n, v.x, y, v.z, shown[i] * (1 - .7 * smooth(.5, 1.6, v.y - y))); B.setXYZW(n, clamp((fx.ground(v.x + e, v.z) - fx.ground(v.x - e, v.z)) / (2 * e), -1, 1), clamp((fx.ground(v.x, v.z + e) - fx.ground(v.x, v.z - e)) / (2 * e), -1, 1), v.yaw, mine ? 1 : 0); C.setXYZW(n, c.r, c.g, c.b, 1); n++;
      }
      g.instanceCount = n; mesh.visible = n > 0; if (n) A.needsUpdate = B.needsUpdate = C.needsUpdate = true;
    },
    dispose() { mesh.removeFromParent(); g.dispose(); mat.dispose(); },
  };
}
