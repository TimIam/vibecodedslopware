// Aisle of the Damned: bodies in the water, for everybody who is in it (docs/SWIMMING.md; the rules are js/swim.js, the
// heroes' strokes js/swim-pose.js, the monsters' clips js/monanim.js).
//
//   sync(dt, ents, others)   after the models are posed. Lowers each one that is e.wet / e.swimming: a wader stands on the
//                            bed, a swimmer hangs with the waterline where it belongs, and both ease in and out. So does whoever stands
//                            at the edge of the sea, of a pond or on a ferry's dock (js/footing.js): dry to the rules, but not at 0.
//   surfaceOf(o, y)          y metres above a body's feet as a height over the water: labels, rings and numbers ask this
//   What it stirs up is one pool of instances in one draw call: crests that spread into a V behind a swimmer, rings round
//   one who keeps still, a splash going in, coming out and on a blow, drops off a body that has just climbed out. Flat
//   things lie on the water in its own foam colour, light and haze (they share the river's uniforms).
// A zone with no water, or one with nobody in it, costs a look at two fields per body.
import * as THREE from 'three';
import { WATER_Y } from './scenery-ground.js';
import { SWIM_LINES } from './swim-lines.js';
import { HAND_IN } from './swim-pose.js';
import { footAt } from './footing.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const RING = 0, CREST = 1, FOAM = 2, DROP = 3, CROWN = 4;
const CART_LINE = 0.43;                    // the golem floats on its undertray, the basket dry
const FAR = 34;                            // metres from the hero past which a swimmer stirs nothing up

const VERT = /* glsl */`
attribute vec4 iPos; attribute vec4 iSize; attribute vec2 iAge;
varying vec2 vUv; varying float vKind, vA, vSeed, vT, vFar;
void main(){
  vUv = position.xy * 2.0; vKind = iSize.z; vSeed = iSize.w; vT = iAge.x; vA = iAge.y;
  vec4 mv; float c = cos(iPos.w), s = sin(iPos.w);
  if (vKind < 2.5) { vec2 o = position.xy * iSize.xy; mv = viewMatrix * vec4(iPos.x + o.x * c + o.y * s, iPos.y, iPos.z - o.x * s + o.y * c, 1.0); }      // flat on the water, its y the way it heads
  else {
    mv = viewMatrix * vec4(iPos.xyz, 1.0); vec2 o = position.xy * iSize.xy;
    if (vKind > 3.5) mv.xyz += (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * (o.y + iSize.y * 0.5) + vec3(o.x, 0.0, 0.0);      // a crown of spray stands on the water
    else mv.xy += vec2(o.x * c - o.y * s, o.x * s + o.y * c);
  }
  vFar = -mv.z; gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
precision highp float;
uniform vec3 uFoam, uLight, uSun, uShallow; uniform vec4 uHaze; uniform float uHazeTo;
varying vec2 vUv; varying float vKind, vA, vSeed, vT, vFar;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float a = 0.0, r = length(vUv), lit = 0.92;
  if (vKind < 0.5) {                      // a ring: thin, a little uneven, a second fainter one inside
    float an = atan(vUv.y, vUv.x), w = 0.05 * (n(vec2(an * 2.2 + 20.0, vSeed * 9.0)) - 0.5), d = r + w;
    a = smoothstep(0.80, 0.90, d) * smoothstep(1.0, 0.92, d) + 0.4 * smoothstep(0.54, 0.62, d) * smoothstep(0.72, 0.64, d);
    a *= 0.55 + 0.6 * n(vec2(an * 1.7 + 40.0, vSeed * 5.0 + vT));
  } else if (vKind < 1.5) {               // a crest: a soft line, sharp in front, running out at both ends
    float bend = (vSeed < 0.0 ? 1.0 : -1.0) * vUv.y, end = 1.0 - vUv.x * vUv.x;
    a = smoothstep(0.7, 0.2, bend) * smoothstep(-0.95, 0.2, bend) * end * end * (0.4 + 0.45 * n(vec2(vUv.x * 3.0 + vSeed * 30.0, vUv.y * 2.0)));
  } else if (vKind < 2.5) {               // a patch of foam that breaks up into bubbles
    float q = n(vUv * 3.4 + vSeed * 40.0) * 0.6 + n(vUv * 8.0 - vSeed * 17.0) * 0.4;
    a = smoothstep(1.0, 0.25, r) * smoothstep(0.26 + 0.5 * vT, 0.62 + 0.4 * vT, q);
  } else if (vKind < 3.5) {               // a drop
    a = smoothstep(1.0, 0.55, r); lit = 0.95 + 0.25 * smoothstep(0.5, 0.0, length(vUv - vec2(-0.25, 0.35)));
  } else {                                // a crown of spray: ragged tongues, thinner toward the top
    float x = vUv.x, y = vUv.y * 0.5 + 0.5, t = n(vec2(x * 4.5 + vSeed * 50.0, vSeed * 7.0 + y * 0.7)), top = (0.35 + 0.75 * t) * (1.0 - 0.5 * x * x);
    a = smoothstep(top, top - 0.4, y) * smoothstep(1.0, 0.7, abs(x)) * (0.5 + 0.7 * n(vec2(x * 9.0 + vSeed * 20.0, y * 5.0 - vT * 4.0))) * smoothstep(0.0, 0.1, y);
  }
  a *= vA; if (a < 0.004) discard;
  vec3 col = mix(uFoam, vec3(1.0), 0.25) * (uLight * lit + uSun * 0.10 + 0.05);
  if (!isOrthographic) { col = mix(col, uHaze.rgb, smoothstep(uHaze.w, uHazeTo, vFar)); if (vKind > 2.5) a *= smoothstep(0.25, 0.9, vFar); }
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}`;

// ---- the pool: flat arrays, a slot per thing, the oldest overwritten when it is full
const CAP = 460;
function createPool(scene) {
  const F = {}; for (const k of ['x', 'y', 'z', 'rot', 'vx', 'vy', 'vz', 'w0', 'w1', 'l0', 'l1', 'kind', 'seed', 't', 'life', 'a', 'fall']) F[k] = new Float32Array(CAP);
  const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position);
  const mk = (n, size) => { const at = new THREE.InstancedBufferAttribute(new Float32Array(CAP * size), size); at.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, at); return at; };
  const pos = mk('iPos', 4), size = mk('iSize', 4), age = mk('iAge', 2);
  const white = () => ({ value: new THREE.Color(1, 1, 1) });
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uFoam: white(), uLight: white(), uSun: white(), uShallow: white(), uHaze: { value: new THREE.Vector4(0, 0, 0, 1e6) }, uHazeTo: { value: 1e7 } } });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.visible = false; mesh.name = 'swim-water'; mesh.raycast = () => {}; scene.add(mesh);
  let n = 0;
  return {
    mesh, mat, get count() { return n; },
    add(kind, x, y, z, rot, w0, w1, l0, l1, life, a) {
      let i = n; if (n < CAP) n++; else { i = 0; for (let j = 1; j < CAP; j++) if (F.t[j] / F.life[j] > F.t[i] / F.life[i]) i = j; }
      F.kind[i] = kind; F.x[i] = x; F.y[i] = y; F.z[i] = z; F.rot[i] = rot; F.w0[i] = w0; F.w1[i] = w1; F.l0[i] = l0; F.l1[i] = l1; F.life[i] = life; F.a[i] = a;
      F.vx[i] = F.vy[i] = F.vz[i] = F.fall[i] = F.t[i] = 0; F.seed[i] = Math.random(); return i;
    },
    F,
    step(dt, onDrop) {
      let i = 0;
      while (i < n) {
        F.t[i] += dt; F.vy[i] -= F.fall[i] * dt; F.x[i] += F.vx[i] * dt; F.y[i] += F.vy[i] * dt; F.z[i] += F.vz[i] * dt;
        const wet = F.fall[i] > 0 && F.vy[i] < 0 && F.y[i] < WATER_Y;
        if (F.t[i] >= F.life[i] || wet) { if (wet) onDrop(F.x[i], F.z[i], F.w0[i]); n--; for (const k in F) F[k][i] = F[k][n]; continue; }
        if (F.kind[i] === CREST || F.kind[i] === FOAM) { const d = Math.max(0, 1 - 0.9 * dt); F.vx[i] *= d; F.vz[i] *= d; }
        i++;
      }
      mesh.visible = n > 0; geo.instanceCount = n; if (!n) return;
      for (i = 0; i < n; i++) {
        const u = F.t[i] / F.life[i], e = 1 - (1 - u) * (1 - u), k = F.kind[i], p = i * 4;
        pos.array[p] = F.x[i]; pos.array[p + 1] = F.y[i]; pos.array[p + 2] = F.z[i]; pos.array[p + 3] = F.rot[i];
        size.array[p] = F.w0[i] + (F.w1[i] - F.w0[i]) * e; size.array[p + 1] = F.l0[i] + (F.l1[i] - F.l0[i]) * e; size.array[p + 2] = k; size.array[p + 3] = F.seed[i];
        age.array[i * 2] = u; age.array[i * 2 + 1] = F.a[i] * (k === DROP ? 1 : Math.min(1, u * (k === CROWN ? 12 : 7)) * (1 - u) * (k === CREST ? 1 - u * 0.4 : 1));
      }
      for (const at of [pos, size, age]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * at.itemSize); at.needsUpdate = true; }
    },
  };
}

// How high up a monster the water comes, in metres above its origin (docs/SWIMMING.md: the table, else 55 % of its height).
const box = new THREE.Box3();
function lineOf(o, e) {
  const u = o.userData, k = (o.children[0]?.scale.y || 1);
  if (u.cart || e?.model === 'fix_cart') return CART_LINE;
  const own = u.swimLine ?? SWIM_LINES[u.model ?? e?.model]; if (own != null) return own * k;
  if (u.swimTall === undefined || u.swimKids !== o.children[0]?.children.length) {      // measured once its model is there
    u.swimKids = o.children[0]?.children.length; box.makeEmpty(); o.updateWorldMatrix(true, true);
    o.traverse(m => { if (m.isMesh && m.geometry && m.name !== 'shadow' && m.name !== 'char_blob' && !/blob/i.test(m.name)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld); if (isFinite(b.max.y) && b.max.y - b.min.y > 0.02) box.union(b); } });
    u.swimTall = box.isEmpty() ? 0.8 : Math.max(0.2, (box.max.y - o.position.y) / (o.scale.y || 1));
  }
  return u.swimTall * 0.55;
}
export const surfaceOf = (o, y) => { const s = o?.userData.swim; return s ? s.top != null && s.W > 0 ? y + (s.top - y) * s.W + s.base * (1 - s.W) : y + s.base : y; };

const live = new Set();
// how far below the usual ground a mark on the ground here has to lie: on the water, if somebody is in it here
export function dip(x, z) { for (const s of live) if (s.W > 0.3 && (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + 2.2) ** 2) return WATER_Y * s.W; return 0; }
export function inWater(x, z) { for (const s of live) if ((s.W > 0 || s.wet > 0.15) && (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + 1) ** 2) return true; return false; }
// a swimmer's height over the usual ground, for effects that aim at a body: what of it is out of the water
export const swimTall = (o, h) => { const s = o?.userData.swim; return s && s.top != null ? h + (Math.max(0.12, s.top) - h) * s.W : h; };
export function createSwimView({ scene, env, G, objOf, sound = null }) {
  const pool = createPool(scene), F = pool.F, calmMq = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let t = 0, few = 1, seenFx = -1, hx = 0, hz = 0;
  const rnd = (a, b) => a + Math.random() * (b - a), W = WATER_Y + 0.025;
  const ring = (x, z, r0, r1, life, a) => pool.add(RING, x, W, z, rnd(0, 6.28), r0 * 2, r1 * 2, r0 * 2, r1 * 2, life, a);
  function drops(x, z, n, r, up, out, s = 1) {
    for (let i = Math.round(n * few); i > 0; i--) {
      const a = rnd(0, 6.28), d = r * Math.sqrt(Math.random()), w = rnd(0.045, 0.1) * s, j = pool.add(DROP, x + Math.cos(a) * d, W + 0.05, z + Math.sin(a) * d, 0, w, w * 0.6, w * 1.3, w * 0.7, 1.4, rnd(0.65, 0.95));
      const o = rnd(0.25, 1) * out; F.vx[j] = Math.cos(a) * o; F.vz[j] = Math.sin(a) * o; F.vy[j] = rnd(0.5, 1) * up; F.fall[j] = 9;
    }
  }
  // big: 1 a hero jumping in, .4 a hand slapping the water
  function splash(x, z, big, size = 1) {
    const r = 0.45 * size * (0.5 + 0.6 * big);
    ring(x, z, r * 0.5, r * (2.2 + 1.6 * big), 0.7 + 0.5 * big, 0.75); if (big > 0.5 && few > 0.5) ring(x, z, r * 0.2, r * 2.4, 1.3, 0.45);
    pool.add(FOAM, x, W - 0.005, z, rnd(0, 6.28), r * 1.6, r * 3.2, r * 1.6, r * 3.2, 0.7 + 0.9 * big, 0.85);
    if (calmMq?.matches) return;
    if (big > 0.3) { const h = 0.75 * big * size; pool.add(CROWN, x, WATER_Y, z, 0, r * 2.1, r * 3.0, h * 0.45, h, 0.4 + 0.15 * big, 0.8); }
    drops(x, z, 4 + 15 * big, r, 1.8 + 2.2 * big, 0.7 + 1.1 * big, 0.8 + 0.4 * big);
  }
  const onDrop = (x, z, w) => { if (few > 0.5 && Math.random() < 0.4) ring(x, z, 0.03, 0.12 + w, 0.45, 0.4); };

  const fresh = o => ({ o, wet: 0, swimming: false, W: 0, base: 0, top: null, line: 0, x: o.position.x, z: o.position.z, v: 0, dir: 0, step: 0, still: 0, was: false, seen: 0, strokes: 0, foot: 0, r: 0.4, dead: false, drip: 0, hits: 0 });
  function one(o, src, dt, e) {
    const u = o.userData; let s = u.swim; const wet = src?.wet > 0 ? src.wet : 0, on = !!src?.swimming;
    const bed = G.mode !== 'field' || !G.zone || e?.def?.water === 'fly' && !e.dead ? 0 : wet ? Math.min(0, env.heightAt(o.position.x, o.position.z)) : src?.deck ? 0 : footAt(G.zone, env.heightAt, o.position.x, o.position.z);
    if (!s) { if (!wet && !on && Math.abs(bed) < 0.01) return; s = u.swim = fresh(o); live.add(s); if (on) { s.was = true; s.W = 1; s.first = true; } }
    s.seen = t; s.wet = wet; s.swimming = on; s.dead = !!e?.dead;
    const c = u.char, sc = o.scale.y || 1, x = o.position.x, z = o.position.z;
    // ---- how it moves over the water
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); s.x = x; s.z = z;
    const v = dt > 0 && d < 2.5 ? d / dt : 0; s.v += (v - s.v) * Math.min(1, dt * 8);
    if (d > 0.004) s.dir = Math.atan2(dx, dz);
    // ---- how deep it sits
    if (c?.sw) { if (s.first) c.sw.W = c.sw.stowW = 1; s.first = false; s.W = c.sw.W; s.line = c.sw.line * (o.children[0]?.scale.y || 1) * sc; s.r = 0.42 * c.h * sc; }
    else if (!c) { s.W = clamp(s.W + (on ? dt : -dt) / 0.35, 0, 1); s.line = lineOf(o, e) * sc; s.r = clamp(s.line * 0.8, 0.25, 1.4); }
    if (s.stood === undefined) s.base = bed; s.stood = bed;      // (somebody new stands there already)
    s.base += (bed - s.base) * Math.min(1, dt * 9); if (!wet && !bed && Math.abs(s.base) < 0.004) s.base = 0; s.shallow = !wet && bed < WATER_Y - 0.04;
    const size = clamp(s.r / 0.42, 0.6, 2.4), k = s.W * s.W * (3 - 2 * s.W);
    let sink = s.line;
    if (!c && s.dead) { s.up = Math.min(1, (s.up || 0) + dt / 1.2); sink = s.line * (1 - 0.72 * s.up); } else s.up = 0;      // a dead beast comes up and drifts
    const bob = calmMq?.matches ? 0 : (Math.sin(t * 1.7 + o.id) * 0.022 + Math.sin(t * 2.9 + o.id * 2) * 0.01) * size;
    o.position.y = s.base + (WATER_Y - sink + bob - s.base) * k;
    // ---- what is over the water, for names and numbers: a swimmer's head, lower when it lies flat
    if (c?.sw) { const S = c.sw, flat = Math.max(S.C * (1 - S.F), c.deadW); s.top = WATER_Y + (c.height() - s.line) * (1 - flat) + 0.42 * sc * flat; } else if (!c) s.top = WATER_Y + Math.max(0.35, (u.swimTall ?? s.line / 0.55) * sc - s.line);
    if (u.cart) floatCart(o, s, dt, k);
    if (dt <= 0) return;
    // ---- what it stirs up
    const near = (x - hx) ** 2 + (z - hz) ** 2 < FAR * FAR;
    if (on !== s.was) { s.was = on; if (near) { splash(x + Math.sin(s.dir) * 0.3, z + Math.cos(s.dir) * 0.3, on ? clamp(0.55 + s.v * 0.09, 0.55, 1) : 0.45, size); sound?.(on ? 'swim_in' : 'swim_out', x, z, clamp(0.45 + 0.35 * size, 0.6, 1.2) * (e?.stealthed ? 0.4 : 1)); } if (!on) s.drip = 2.6; }
    if (near) stir(s, o, c, size, dt); else s.step = 0;
    if (!wet && !on && s.W <= 0 && s.base === 0 && s.drip <= 0) { o.position.y = 0; delete u.swim; live.delete(s); }
  }
  // One side of the V: a long soft line lying along the arm of the wake, sliding outward. Each overlaps the next, so they
  // read as one line that bends when the swimmer turns.
  const crest = (s, side, size, a) => {
    const fx = Math.sin(s.dir), fz = Math.cos(s.dir), lx = fz * side, lz = -fx * side, w = s.r * 0.62, out = clamp(s.v * 0.3, 0.35, 1.1), k = out / Math.max(1, s.v) * 1.25;
    const ax = -fx + lx * k, az = -fz + lz * k, i = pool.add(CREST, s.x + fx * s.r * 0.2 + lx * w, W, s.z + fz * s.r * 0.2 + lz * w, Math.atan2(-az, ax), 0.75 * size, 1.9 * size, 0.13 * size, 0.42 * size, 1.7, a);
    F.vx[i] = lx * out; F.vz[i] = lz * out; F.seed[i] = side > 0 ? F.seed[i] : -F.seed[i] - 0.001;      // (its sharp edge is the outer one)
  };
  function stir(s, o, c, size, dt) {
    const { x, z } = s;
    if (s.swimming && s.W > 0.4) {
      if (s.v > 0.7 && !s.dead) {
        s.step += s.v * dt; const gap = (few > 0.5 ? 0.3 : 0.55) * size;
        if (s.step > gap) {
          s.step %= gap; const a = clamp(0.3 + s.v * 0.13, 0.3, 0.8); crest(s, 1, size, a); crest(s, -1, size, a);
          if (few > 0.5 || Math.random() < 0.5) { const b = s.r * 2.1; pool.add(FOAM, x - Math.sin(s.dir) * b + rnd(-0.1, 0.1), W - 0.005, z - Math.cos(s.dir) * b + rnd(-0.1, 0.1), rnd(0, 6.28), 0.35 * size, 1.05 * size, 0.35 * size, 1.05 * size, 1.5, 0.6); }
        }
        s.still = 0.3;
      } else if ((s.still -= dt) <= 0) { s.still = rnd(0.75, 1.05) / Math.max(0.5, few); ring(x + rnd(-0.06, 0.06), z + rnd(-0.06, 0.06), s.r * 0.95, s.r * 3.1, 2.1, 0.45); }
      // a hand going in, feet at the surface
      const S = c?.sw;
      if (S && S.C * (1 - S.F) > 0.5 && !s.dead) {
        const q = Math.floor((S.ph + 0.25 - HAND_IN) * 2);
        if (q !== s.strokes) {
          s.strokes = q; const left = q % 2 === 0 ? 1 : -1, yaw = o.rotation.y + (c.stf?.hips || 0), fx = Math.sin(yaw), fz = Math.cos(yaw), hx = x + fx * 0.72 * size + fz * 0.17 * left * size, hz = z + fz * 0.72 * size - fx * 0.17 * left * size;
          ring(hx, hz, 0.08, 0.42 * size, 0.6, 0.55); drops(hx, hz, 3, 0.1, 1.2, 0.6, 0.7); sound?.('swim_stroke', x, z, o.userData.ent?.stealthed ? 0.4 : 0.9);
        }
        s.foot -= dt; if (s.foot <= 0) { s.foot = few > 0.5 ? 0.12 : 0.3; const b = 1.05 * size * (c.legLen / 0.88), yaw = o.rotation.y + (c.stf?.hips || 0), fx = -Math.sin(yaw) * b, fz = -Math.cos(yaw) * b; pool.add(FOAM, x + fx + rnd(-0.12, 0.12), W, z + fz + rnd(-0.12, 0.12), rnd(0, 6.28), 0.22, 0.6, 0.22, 0.6, 0.55, 0.8); drops(x + fx, z + fz, 1.6, 0.14, 1.5, 0.5, 0.75); }
      }
    } else if ((s.wet > 0.12 || s.shallow) && s.v > 0.5) {      // wading: a ring and a kick of water at every step
      s.step += s.v * dt; if (s.step > 0.72) { s.step %= 0.72; s.foot ^= 1; const side = s.foot ? 0.13 : -0.13, fx = Math.sin(s.dir), fz = Math.cos(s.dir), px = x + fz * side + fx * 0.2, pz = z - fx * side + fz * 0.2; ring(px, pz, 0.12 * size, 0.62 * size, 0.85, 0.6); if (s.wet > 0.35) { crest(s, 1, size * 0.62, 0.35); crest(s, -1, size * 0.62, 0.35); } drops(px, pz, 3, 0.12, 1.5, 0.8, 0.8); }
    } else if ((s.wet > 0.12 || s.shallow) && (s.still -= dt) <= 0) { s.still = rnd(1.3, 1.9); ring(x, z, s.r * 0.5, s.r * 1.7, 1.8, 0.32); }
    if (s.drip > 0) { s.drip -= dt; if (Math.random() < dt * 16 * few * Math.min(1, s.drip)) { const a = rnd(0, 6.28), w = rnd(0.03, 0.055), j = pool.add(DROP, x + Math.cos(a) * s.r * 0.6, o.position.y + rnd(0.5, 1.2) * size, z + Math.sin(a) * s.r * 0.6, 0, w, w, w * 1.7, w * 1.7, 0.42, 0.75); F.vy[j] = -0.4; F.fall[j] = 7; } }
  }
  // The Cart Golem: it bobs like a trolley somebody pushed into the canal, and the front wheels turn over by themselves.
  function floatCart(o, s, dt, k) {
    const h = o.children[0], c = o.userData.cart; if (!h) return;
    const m = calmMq?.matches ? 0.3 : 1;
    h.rotation.x = (-0.05 - Math.min(0.1, s.v * 0.022) + Math.sin(t * 1.3) * 0.045 * m) * k; h.rotation.z = Math.sin(t * 1.02 + 1) * 0.075 * m * k;
    if (k <= 0) { h.rotation.x = h.rotation.z = 0; return; }
    if (c?.front) for (let i = 0; i < 2; i++) { c.front[i].w.rotation.x = c.front[i].w.rotation.x * (1 - k) + (t * (0.7 + i * 0.35)) % 6.283 * k; c.front[i].g.rotation.y += Math.sin(t * 0.8 + i * 2) * 0.6 * k; }
  }
  const peers = new Map();
  return {
    pool, live,
    sync(dt, ents, others, peerObj) {
      t += dt; const water = G.zone && G.mode === 'field' || ents?.some?.(e => e.wet > 0); if (!water && !live.size && !pool.count) return;
      few = env.quality === 'low' || env.quality === 'soft' ? 0.4 : 1; hx = G.hero?.x || 0; hz = G.hero?.z || 0;
      const w = env.S.ctx?.waterMat; if (w && w !== peers.w) { peers.w = w; const a = pool.mat.uniforms, b = w.uniforms; for (const k of ['uFoam', 'uLight', 'uSun', 'uShallow', 'uHaze', 'uHazeTo']) if (b[k]) a[k] = b[k]; }
      if (ents) for (const e of ents) { const o = objOf(e.id); if (o && !o.userData.spirit) one(o, e, dt, e); }
      if (others) for (const p of others) { const o = peerObj(p.id); if (o && !o.userData.spirit) one(o, p, dt, null); }
      for (const s of live) if (s.seen !== t) { live.delete(s); if (s.o.userData.swim === s) { delete s.o.userData.swim; s.o.position.y = 0; } }
      // a blow that lands on somebody in the water throws some of it up
      const fx = G.fx; if (fx && fx.length) for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; if (f.t <= seenFx) break; if (f.type === 'dmg' && f.direct !== false && f.amount > 0) this.hit(objOf(f.id)); }
      if (fx?.length) seenFx = fx[fx.length - 1].t; else seenFx = -1;
      pool.step(dt, onDrop);
    },
    hit(o) { const s = o?.userData.swim; if (s && s.W > 0.5 && t - s.hits > 0.18) { s.hits = t; splash(s.x + rnd(-0.2, 0.2), s.z + rnd(-0.2, 0.2), 0.42, clamp(s.r / 0.42, 0.6, 2)); } },
    splash,
    // where the camera's eye goes with a body in the water: just over the surface through its own eyes, a little higher behind it
    eye(o, y, first) { const s = o?.userData.swim; return s ? y + s.base * (1 - s.W) + (WATER_Y + (first ? 0.5 : 0.95) - y) * s.W : y; },
  };
}
