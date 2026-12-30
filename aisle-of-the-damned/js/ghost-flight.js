// How a ghost flies (js/ghost.js): the pose of its joints and the wisps it leaves behind. It knows nothing of the body but
// userData.joints (js/ghost-view.js), so the body can be replaced alone, and it never moves or turns the figure itself.
//
//   hover ............ slow bob, arms afloat, legs loose and out of step
//   fly .............. leans the way it goes (flat out at full speed), one arm reaching, legs rippling behind
//   turn / stop ...... banks in, limbs late; a hard brake pitches it back and swings the legs through (springs)
//   climb / dive ..... upright and stretched / head down, arms swept back
//   near its body .... reaches and looks for it, trembling
//   enter() .......... a spin into the body, shrinking, wisps drawn in and thrown out again
//
// poseAt() is pure (tests); createGhostFlight() smooths what the game says and owns the trail: one mesh, one draw call,
// nothing allocated per frame. Signs: +x rotation leans a standing part forward and swings a hanging limb back; +z
// swings a hanging limb to the figure's left (+x). Look at it: tools/ghost-flight-shots.mjs.
import * as THREE from 'three';

export const FLY = { full: 9.5, lean: 0.9, spring: 8.5, damp: 0.52, near: 12, teleport: 6, life: 0.44, step: 1 / 40 };
const HIPS = 0.8, TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, w) => a + (b - a) * w;
const num = (v, d = 0) => Number.isFinite(v) ? v : d;

/** Where the body wants to lie for a velocity in its own frame (fwd, left, up, m/s): pitch, roll (sway.x, sway.z) and 0..1 how much it is flying. */
export function leanFor(fwd = 0, left = 0, up = 0) {
  const h = Math.hypot(fwd, left), sp = Math.hypot(h, up), fly = ss(0.3, FLY.full, sp);
  // straight up or down has no heading of its own: it goes over forwards
  let dl = left / Math.max(h, 2), df = fwd / Math.max(h, 2) + Math.max(0, 1 - h / 2);
  const l = Math.hypot(dl, df) || 1; dl /= l; df /= l;
  const th = Math.pow(fly, 0.8) * Math.atan2(h, up) * FLY.lean;
  return { pitch: th * df * (df < 0 ? 0.6 : 1), roll: -th * dl * 0.72, fly };
}

/**
 * The joints for one moment. Everything is optional.
 *   t: seconds, ph: phase of the ripple in the legs, fwd / left / up: velocity in the figure's frame
 *   pitch, roll: the lean if a spring has it (else leanFor), pv, rv: how fast those change (the limbs lag by it)
 *   bank: roll of a turn (+ = head to the right), swing: the legs' late answer to it, flare: 0..1 braking hard
 *   near: 0..1 excited by its body, at: { x: left, y: up, z: ahead } from the hips to the body, lead: 1 | -1 the reaching arm
 *   enter: 0..1 while going back in, calm: reduced motion
 * Returns { sway, spine, head, armL, armR, foreL, foreR, legL, legR, shinL, shinR: [x, y, z], at: [x, y, z] the sway's offset, size }.
 */
export function poseAt(s = {}) {
  const t = num(s.t), ph = num(s.ph, t * 4), fwd = num(s.fwd), left = num(s.left), up = num(s.up), calm = !!s.calm;
  const L = leanFor(fwd, left, up), fly = L.fly, sp = Math.hypot(fwd, left, up), vert = sp > 0.5 ? up / sp : 0;
  const dive = fly * ss(0.25, 0.85, -vert), climb = fly * ss(0.35, 0.85, vert), ahead = ss(-0.2, 0.6, sp > 0.5 ? fwd / sp + Math.abs(vert) : 0);
  const flare = clamp(num(s.flare), -0.35, 1), near = clamp(num(s.near)), pv = clamp(num(s.pv), -7, 7), rv = clamp(num(s.rv), -7, 7);
  const bank = num(s.bank) * (calm ? 1 / 3 : 1), swing = num(s.swing) * (calm ? 1 / 3 : 1), lead = s.lead === 1 ? 1 : -1;
  const still = 1 - fly, move = calm ? 0.25 : 1, at = s.at;
  let pitch = num(s.pitch, L.pitch), roll = num(s.roll, L.roll);
  // hovering right over its body it bends down to it
  const over = at && at.y < 0 ? near * still * ss(3, 0.6, Math.hypot(at.x, at.z)) : 0;
  pitch += 0.75 * over - 0.9 * flare; roll += bank;
  const shake = calm ? 0 : near * 0.03 * Math.sin(t * 37) * Math.sin(t * 11.3 + 1);
  const wave = (rate, o) => Math.sin(t * rate + o) * move;

  const P = {
    sway: [pitch, 0.07 * still * wave(0.7, 1), roll + 0.035 * still * wave(0.9, 0)],
    at: [calm ? 0 : 0.05 * still * Math.sin(t * 0.83) + shake, calm ? 0 : (0.085 * Math.sin(t * 1.9) + 0.025 * Math.sin(t * 3.1 + 1)) * still + 0.03 * Math.sin(ph) * fly, 0], size: 1,
    spine: [0.09 * still * (1 + wave(1.9, -1) * 0.5) - (0.17 * fly - 0.06 * Math.sin(ph + 1.4) * fly * move) * (1 - dive) - 0.12 * flare, -0.12 * lead * fly * ahead * (1 - dive), 0],
    head: [0, 0, 0],
  };
  // looking where it goes: chin up out of the lean, level when upright
  P.head = [clamp(-pitch * mix(0.68, 0.22, ss(1.6, 2.3, pitch)), -1.1, 0.6) + 0.08 * still * wave(1.3, 2) - 0.2 * climb, 0.22 * still * wave(0.55, 0.4), clamp(-roll * 0.45, -0.5, 0.5)];

  const back = fly * ss(0.1, 0.7, sp > 0.5 ? -fwd / sp : 0) * (1 - dive);
  for (const side of [1, -1]) {                                   // 1 = the figure's left
    const n = side > 0 ? 'L' : 'R', o = side > 0 ? 0 : 2.3, isLead = side === lead;
    // arms: [forward/back, out, elbow]
    let ax = -0.24 + 0.19 * wave(1.3, o), az = 0.68 + 0.16 * wave(1.1, o + 1), ae = -0.55 + 0.24 * wave(1.6, o - 1);
    let fx, fz, fe;
    if (isLead) { fx = -2.88 + 0.1 * wave(2.3, 0); fz = 0.8; fe = -0.06; }
    else { fx = 0.42 + 0.13 * Math.sin(ph * 0.5 + 1) * move; fz = 0.52; fe = -0.38 + 0.12 * Math.sin(ph - 0.6) * move; }
    const reach = isLead ? ahead : 0;                              // going backwards nobody reaches ahead
    if (isLead) { fx = mix(-0.5, fx, reach); fz = mix(0.8, fz, reach); fe = mix(-0.7, fe, reach); }
    fx = mix(fx, 0.3, dive); fz = mix(fz, 0.24, dive); fe = mix(fe, -0.08, dive);
    if (!isLead) { fx = mix(fx, 0.08, climb); fz = mix(fz, 0.16, climb); } else fz = mix(fz, 0.45, climb);
    let turnIn = isLead ? -side * 0.34 * fly * ahead * (1 - dive) * (1 - climb) : 0;      // the hand points ahead again
    ax = mix(ax, fx, fly); az = mix(az, fz, fly); ae = mix(ae, fe, fly);
    ax = mix(ax, -1.05 + 0.12 * wave(2, o), back); az = mix(az, 0.55, back); ae = mix(ae, -0.45, back);      // backing off, they trail in front
    // legs: thigh and, a beat behind it, shin
    const beat = ph + (side > 0 ? 0 : 2.35);
    let lx = mix(side > 0 ? -0.02 + 0.14 * wave(1.2, 0) : 0.26 + 0.12 * wave(1.05, 2.1), 0.08 + (side > 0 ? -0.05 : 0.14) + 0.27 * Math.sin(beat) * move, fly);
    let k = mix(side > 0 ? 0.38 + 0.18 * wave(1.2, -1.1) : 0.82 + 0.17 * wave(1.05, 1), (side > 0 ? 0.34 : 0.56) + 0.31 * Math.sin(beat - 1.35) * move, fly);
    let lz = 0.07 + 0.04 * wave(0.8, o) * still;
    lx = mix(lx, 0.04 + 0.1 * Math.sin(beat) * move, dive); k = mix(k, 0.18 + 0.14 * Math.sin(beat - 1.35) * move, dive); lz = mix(lz, 0.02, dive);
    lx = mix(lx, 0.05 + (side > 0 ? 0 : -0.3), climb); k = mix(k, side > 0 ? 0.15 : 0.85, climb);
    // braking: legs swing through, arms thrown forward and out
    const f = Math.max(0, flare);
    lx -= (side > 0 ? 1.15 : 0.8) * flare; k += (side > 0 ? 0.25 : 0.6) * f;
    ax = mix(ax, -1.45 + (side > 0 ? 0.35 : -0.25), f * 0.85); az += 0.22 * f; ae = mix(ae, -0.3, f);
    // follow-through: the limbs are late for every turn of the body
    ax -= pv * 0.11; lx -= pv * 0.14; let shin = k + clamp(pv * 0.12, -0.3, 0.7);
    az = clamp(side * az - rv * 0.11 + swing * 0.5, -1.1, 1.1); lz = clamp(side * lz - rv * 0.09 + swing * 0.65, -0.48, 0.48);
    let fore = Math.min(0, ae + pv * 0.05);

    if (near > 0 && at) {                                          // both hands for it
      // the direction to it, in the frame of the leaning body
      const c = Math.cos(roll), sn = Math.sin(roll), cp = Math.cos(pitch), spn = Math.sin(pitch);
      const x1 = at.x * c + at.y * sn, y1 = -at.x * sn + at.y * c, y2 = y1 * cp + at.z * spn, z2 = -y1 * spn + at.z * cp;
      const l = Math.hypot(x1, y2, z2) || 1;
      let tx = Math.atan2(-z2 / l, -y2 / l); if (tx > 1.4) tx -= TAU;
      const tz = Math.asin(clamp(x1 / l, -1, 1)), w = near * (isLead ? 1 : 0.92);
      ax = mix(ax, clamp(tx - 0.4, -3.1, 0.6) + 0.08 * wave(7, o) + shake * 2, w);      // a little high: eager
      az = mix(az, clamp(tz, -0.9, 0.9) + side * 0.3 + shake, w);
      fore = mix(fore, -0.1 + 0.1 * wave(8, o), w); turnIn *= 1 - w;
    }
    P['arm' + n] = [ax, 0, az]; P['fore' + n] = [fore, 0, turnIn * (1 - Math.min(1, Math.abs(flare)))];
    P['leg' + n] = [clamp(lx, -1.5, 1.2), 0, lz]; P['shin' + n] = [clamp(shin, 0.03, 2.3), 0, 0];
  }
  if (near > 0 && at) {                                            // and its eyes on it
    const c = Math.cos(roll), sn = Math.sin(roll), cp = Math.cos(pitch), spn = Math.sin(pitch);
    const x1 = at.x * c + at.y * sn, y1 = -at.x * sn + at.y * c, y2 = y1 * cp + at.z * spn, z2 = -y1 * spn + at.z * cp;
    P.head[0] = mix(P.head[0], clamp(Math.atan2(-y2, Math.hypot(x1, z2)) - P.spine[0], -1.15, 0.9), near);
    P.head[1] = mix(P.head[1], clamp(Math.atan2(x1, Math.abs(z2) + 0.15), -1.1, 1.1), near);
    P.head[2] *= 1 - near;
  }
  const e = s.enter;
  if (e >= 0) {                                                    // head first, curling up, spinning, gone
    const k = clamp(e), dart = ss(0, 0.2, k), curl = ss(0.22, 0.65, k), to = (n, x, z, w) => { P[n][0] = mix(P[n][0], x, w); P[n][2] = mix(P[n][2], z, w); };
    P.sway[0] = mix(P.sway[0], 2.1, dart); P.sway[2] *= 1 - dart; P.sway[1] = calm ? 0 : TAU * 2 * k * k * (3 - 2 * k);
    to('spine', 0.75, 0, curl); to('head', 0.6, 0, curl);
    for (const [n, sd] of [['L', 1], ['R', -1]]) {
      to('arm' + n, -2.95, sd * 0.12, dart); to('fore' + n, -0.1, 0, dart); to('arm' + n, -0.9, -sd * 0.15, curl); to('fore' + n, -1.9, 0, curl);
      to('leg' + n, sd > 0 ? -1.35 : -1.05, sd * 0.1, curl); to('shin' + n, sd > 0 ? 2.1 : 1.75, 0, curl);
    }
    P.size = mix(1 + 0.12 * Math.sin(Math.PI * clamp(k / 0.4)), 0.001, ss(0.3, 0.97, k));
    P.at[1] -= 0.45 * ss(0, 0.8, k);
  }
  return P;
}

// ---------------------------------------------------------------------------------------------------------------- the trail
const VERT = /* glsl */`
attribute vec3 aDir; attribute vec4 aData;   // half width, opacity, age 0..1, phase it was born with
attribute float aSide;
varying vec4 vD; varying float vS;
void main() {
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vec3 eye = projectionMatrix[3][3] > 0.5 ? vec3(0.0, 0.0, 1.0) : -mv.xyz / max(length(mv.xyz), 1e-4);
  vec3 s = cross(mat3(viewMatrix) * aDir, eye); float l = length(s);
  mv.xyz += s / max(l, 0.3) * aData.x * aSide;
  vD = aData; vS = aSide;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform vec3 uColor; uniform float uTime;
varying vec4 vD; varying float vS;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  // The game's target is half float, multisampled and bloomed: varyings run a hair past their ends at an edge, and one
  // pow() of a negative there is a pixel that is not a number, which the bloom spreads into a blob. Hold everything in range.
  float u = clamp(vD.z, 0.0, 1.0), ph = vD.w, v = clamp(vS, -1.0, 1.0);
  // smoke that stays where it was left, thinning into shreds towards the tail
  float n = noise(vec2(ph * 1.3, v * 1.6 + uTime * 0.7)) * 0.65 + noise(vec2(ph * 3.7, v * 3.1 - uTime * 1.1)) * 0.35;
  float edge = 1.0 - smoothstep(0.1, 1.0, abs(v + (n - 0.5) * 0.9));
  float a = clamp(vD.y * edge * pow(max(1.0 - u, 0.0), 1.2) * smoothstep(u * 0.75 - 0.2, u * 0.75 + 0.25, n + 0.08), 0.0, 1.0);
  if (a < 0.004) discard;
  gl_FragColor = vec4(clamp(uColor * (1.0 + 0.25 * edge * (1.0 - u)), 0.0, 1.25), a);
  #include <colorspace_fragment>
}`;

const N = 22, HIST = 5, WISPS = 8, STREAMS = HIST + WISPS;
// hips, feet, hands: joint, how far down it the end is, where that is without the joint, half width, opacity, curl
const EMIT = [
  { j: 'sway', down: -0.18, rest: [0, 0.98, -0.05], w: 0.27, a: 0.32, curl: 0.1 },
  { j: 'shinL', down: 0.37, rest: [0.08, 0.08, 0], w: 0.13, a: 0.62, curl: 0.26 },
  { j: 'shinR', down: 0.37, rest: [-0.08, 0.08, 0], w: 0.13, a: 0.62, curl: 0.26 },
  { j: 'foreL', down: 0.25, rest: [0.2, 0.85, 0], w: 0.14, a: 0.26, curl: 0.07, hand: true },
  { j: 'foreR', down: 0.25, rest: [-0.2, 0.85, 0], w: 0.14, a: 0.26, curl: 0.07, hand: true },
];
const JOINTS = ['sway', 'spine', 'head', 'armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'shinL', 'shinR'];

function makeTrail() {
  const V = STREAMS * N * 2, geo = new THREE.BufferGeometry();
  const attr = (name, size) => { const a = new THREE.BufferAttribute(new Float32Array(V * size), size); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const pos = attr('position', 3), dir = attr('aDir', 3), data = attr('aData', 4);
  const side = new Float32Array(V), idx = [];
  for (let v = 0; v < V; v++) side[v] = v & 1 ? 1 : -1;
  for (let s = 0; s < STREAMS; s++) for (let i = 0; i < N - 1; i++) { const b = (s * N + i) * 2; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1)); geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color('#dff2ff') }, uTime: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ghost-trail'; mesh.renderOrder = 3.4; mesh.frustumCulled = false; mesh.raycast = () => {}; mesh.userData.grounded = true; mesh.visible = false;
  return { mesh, geo, mat, pos, dir, data };
}

/** See the top. update() once a drawn frame, after the game has placed and turned the figure. */
export function createGhostFlight(figure, { scene, calm = () => false } = {}) {
  const J = figure.userData?.joints || {}, sway = J.sway;
  const restAt = sway?.position.clone(), restSize = sway?.scale.clone();
  if (sway) sway.rotation.order = 'ZXY';                           // twist, then the lean, then the roll about the way it goes
  if (J.head) J.head.rotation.order = 'ZXY';
  const T = makeTrail(), P = T.pos.array, D = T.dir.array, A = T.data.array; scene?.add(T.mesh);
  const hist = new Float32Array(HIST * N * 3), age = new Float32Array(N), now = new Float32Array(HIST * 3), was = new Float32Array(HIST * 3);
  const line = new Float32Array(N * 3), lineW = new Float32Array(N), lineA = new Float32Array(N), lineU = new Float32Array(N), lineP = new Float32Array(N);
  const v = new THREE.Vector3(), o = new THREE.Vector3();
  const lead = Math.random() < 0.5 ? 1 : -1, at = { x: 0, y: 0, z: 0 }, state = { at: null, lead };
  let t = Math.random() * 20, ph = Math.random() * TAU, first = true, head = 0, count = 0, acc = 0;
  let hands = 0, sx = 0, sy = 0, sz = 0, px = 0, py = 0, pz = 0, face0 = 0, yaw = 0, side = 0, brake = 0, near = 0, glow = 0;
  let pitch = 0, pv = 0, roll = 0, rv = 0, flare = 0, fv = 0, bank = 0, bv = 0, swing = 0, sv = 0;
  let ent = null;

  // a damped spring, solved exactly so that any step gives the same motion; the speed is left in `vel`
  let vel = 0;
  function spring(x, u, to, w, z, dt) {
    const wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt), d = x - to, B = (u + z * w * d) / wd;
    vel = e * ((B * wd - z * w * d) * c - (d * wd + z * w * B) * s);
    return to + e * (d * c + B * s);
  }

  function emitters(x, y, z, face) {
    figure.updateWorldMatrix(true, false); o.setFromMatrixPosition(figure.matrixWorld);
    const fc = Math.cos(face), fs = Math.sin(face);
    for (let i = 0; i < HIST; i++) {
      const E = EMIT[i], j = J[E.j];
      if (j) { j.updateWorldMatrix(true, false); v.set(0, -E.down, 0).applyMatrix4(j.matrixWorld).sub(o); v.x += x; v.y += y; v.z += z; }
      else v.set(x + E.rest[0] * fc + E.rest[2] * fs, y + E.rest[1], z - E.rest[0] * fs + E.rest[2] * fc);
      now[i * 3] = v.x; now[i * 3 + 1] = v.y; now[i * 3 + 2] = v.z;
    }
  }

  // one stream of line[] (newest first) into the buffers
  function strip(s, n) {
    for (let i = 0; i < N; i++) {
      const j = Math.min(i, n - 1), a = Math.max(0, j - 1) * 3, b = Math.min(n - 1, j + 1) * 3;
      let dx = line[a] - line[b], dy = line[a + 1] - line[b + 1], dz = line[a + 2] - line[b + 2];
      const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      for (let q = 0; q < 2; q++) {
        const k = (s * N + i) * 2 + q, p = k * 3, d = k * 4;
        P[p] = line[j * 3]; P[p + 1] = line[j * 3 + 1]; P[p + 2] = line[j * 3 + 2];
        D[p] = dx; D[p + 1] = dy; D[p + 2] = dz;
        A[d] = lineW[j]; A[d + 1] = i < n ? lineA[j] : 0; A[d + 2] = lineU[j]; A[d + 3] = lineP[j];
      }
    }
  }

  function trail(dt, x, y, z, speed, quiet) {
    if (ent && ent.t >= ent.secs) { T.mesh.visible = false; count = 0; acc = 0; glow = 0; was.set(now); return; }
    for (let i = 0; i < N; i++) age[i] += dt;
    acc += dt;
    while (acc >= FLY.step) {                                      // samples at even times, however long the frame was
      acc -= FLY.step; const f = dt > 0 ? clamp(1 - acc / dt) : 1;
      head = (head + 1) % N; age[head] = acc; count = Math.min(N, count + 1);
      for (let s = 0; s < HIST; s++) for (let c = 0; c < 3; c++) hist[(s * N + head) * 3 + c] = mix(was[s * 3 + c], now[s * 3 + c], f);
    }
    was.set(now);
    const want = ent ? Math.max(0, 1 - ent.t / ent.secs) : ss(1.2, 7, speed);
    glow += (want - glow) * (1 - Math.exp(-(want > glow ? 9 : 4.5) * dt));
    if (ent) glow = Math.min(glow, want * 1.5);
    if (speed < 0.3 && glow < 0.03 && !ent) glow = 0;
    const life = FLY.life * (quiet ? 0.35 : 0.45 + 0.55 * ss(2, 12, speed)), strong = glow * (1 + 0.35 * near);
    // hands trail only in steady flight: while the arms swing (setting off, stopping) their wisps would tie loops
    const steady = ss(5, 11.5, speed) * clamp(1 - Math.abs(pv) / 2.5 - Math.max(0, flare) * 3);
    hands += (steady - hands) * (1 - Math.exp(-(steady > hands ? 3.5 : 18) * dt));
    T.mat.uniforms.uTime.value = t % 1000;
    const on = strong > 0 && count > 1 || !!ent;
    T.mesh.visible = on; if (!on) return;
    for (let s = 0; s < HIST; s++) {
      const E = EMIT[s]; let n = 0;
      for (let i = 0; i <= count && n < N; i++) {
        const k = (head - i + 1 + N) % N, a = i ? age[k] : 0, u = Math.min(1, a / life), src = i ? hist : now, p = i ? (s * N + k) * 3 : s * 3;
        const born = (t - a) % 500, curl = (quiet ? 0.3 : 1) * E.curl * u;
        line[n * 3] = src[p] + curl * Math.sin(born * 13 + s * 2.1);
        line[n * 3 + 1] = src[p + 1] + curl * 0.8 * Math.sin(born * 17 + s * 4.3) + 0.3 * a;
        line[n * 3 + 2] = src[p + 2] + curl * Math.cos(born * 11 + s * 1.3);
        lineW[n] = E.w * (0.35 + 0.65 * ss(0, 0.2, u)) * (1 - 0.45 * u) * (1 + 0.3 * Math.sin(born * 21 + s));
        lineA[n] = E.a * (E.hand ? hands * (1 - u) : 1) * strong * ss(0, s ? 0.06 : 0.22, u + (s ? 0.04 : 0)); lineU[n] = u; lineP[n] = born * 6 + s * 17; n++;
        if (u >= 1) break;
      }
      strip(s, n);
    }
    if (ent) wisps(quiet);       // (after the history: the draw range covers them only while entering)
    T.geo.setDrawRange(0, (ent ? STREAMS : HIST) * (N - 1) * 6);
    T.pos.needsUpdate = T.dir.needsUpdate = T.data.needsUpdate = true;
  }

  // drawn in to the body in a closing spiral, then thrown out from it
  function wisps(quiet) {
    const K = clamp(ent.t / ent.secs), to = ent.to, TURN = 0.55;
    for (let w = 0; w < WISPS; w++) {
      const a0 = w / WISPS * TAU + ent.seed, high = 0.5 + 0.5 * Math.sin(w * 2.4);
      for (let i = 0; i < N; i++) {
        const k = K - i * 0.012, inw = k < TURN, q = inw ? clamp(k / TURN) : clamp((k - TURN) / (1 - TURN));
        const r = inw ? (1.5 + 0.5 * high) * (1 - q * q) + 0.05 : 0.05 + (1.9 + high) * (1 - (1 - q) * (1 - q) * (1 - q));
        const ang = a0 + (quiet ? 0.6 : 3.4) * (inw ? q : 1 + 0.35 * q);
        line[i * 3] = to.x + Math.cos(ang) * r; line[i * 3 + 2] = to.z + Math.sin(ang) * r;
        line[i * 3 + 1] = to.y + 0.25 + (inw ? (0.3 + 1.1 * high) * (1 - q) : (0.4 + 1.3 * high) * q * (1.6 - q));
        const u = i / (N - 1);
        lineW[i] = (inw ? 0.1 : 0.14) * (1 - u * 0.7) * (0.12 + 0.88 * ss(0, 0.25, u)); lineU[i] = u * 0.9; lineP[i] = k * 14 + w * 9;
        lineA[i] = k <= 0 ? 0 : 0.95 * ss(0, 0.12, k) * (1 - ss(0.72, 1, K));
      }
      strip(HIST + w, N);
    }
  }

  function apply(pose) {
    for (const n of JOINTS) { const j = J[n], r = pose[n]; if (j) j.rotation.set(r[0], r[1], r[2]); }
    if (sway) { sway.position.set(restAt.x + pose.at[0], restAt.y + pose.at[1], restAt.z + pose.at[2]); sway.scale.copy(restSize).multiplyScalar(pose.size); }
  }

  return {
    update(dt, { x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0, face = 0, floor = null, body = null } = {}) {
      dt = clamp(num(dt), 0, 0.1); vx = clamp(num(vx), -30, 30); vy = clamp(num(vy), -30, 30); vz = clamp(num(vz), -30, 30);
      x = num(x, px); y = num(y, py); z = num(z, pz); face = num(face, face0);
      const quiet = !!calm(), jumped = first || Math.hypot(x - px, y - py, z - pz) > FLY.teleport;
      if (first) { sx = vx; sy = vy; sz = vz; face0 = face; }
      px = x; py = y; pz = z; t += dt;
      // smoothed velocity, and from it what the body feels
      const k = 1 - Math.exp(-9 * dt), ox = sx, oy = sy, oz = sz;
      sx += (vx - sx) * k; sy += (vy - sy) * k; sz += (vz - sz) * k;
      const fs = Math.sin(face), fc = Math.cos(face), fwd = sx * fs + sz * fc, left = sx * fc - sz * fs, speed = Math.hypot(sx, sy, sz), flat = Math.hypot(sx, sz);
      if (dt > 1e-4) {
        let turn = face - face0; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); face0 = face;
        yaw += (clamp(turn / dt, -7, 7) - yaw) * (1 - Math.exp(-8 * dt));
        const ax = (sx - ox) / dt, ay = (sy - oy) / dt, az = (sz - oz) / dt, inv = 1 / Math.max(speed, 3);
        side += ((flat > 0.5 ? (ax * sz - az * sx) / flat : 0) - side) * (1 - Math.exp(-7 * dt));
        brake += (-(ax * sx + ay * sy + az * sz) * inv - brake) * (1 - Math.exp(-10 * dt));
      }
      const L = leanFor(fwd, left, sy);
      if (floor !== null && L.pitch > 1.6) L.pitch = Math.min(L.pitch, Math.max(1.6, Math.acos(-clamp((y + HIPS - floor) / 1.1))));    // not head first into the ground
      // turning: the head goes into the turn (+ yaw is to the left)
      const toBank = clamp(-(yaw * Math.min(speed, 13) * 0.6 + side * 0.4) / 17, -0.8, 0.8);
      const toFlare = clamp((brake - 5) / 22);
      // over the far side of a somersault there is no short way back: head down stays head down
      if (first) { pitch = L.pitch; roll = L.roll; bank = swing = toBank; }
      pitch = spring(pitch, pv, L.pitch, FLY.spring, FLY.damp, dt); pv = vel;
      roll = spring(roll, rv, L.roll, FLY.spring, 0.6, dt); rv = vel;
      bank = spring(bank, bv, toBank, 9, 0.45, dt); bv = vel;
      swing = spring(swing, sv, toBank, 6, 0.3, dt); sv = vel;
      flare = spring(flare, fv, toFlare, 8.5, 0.38, dt); fv = vel;
      // its body
      let wantNear = 0;
      if (body) {
        const dx = num(body.x, x) - x, dy = num(body.y, y) + 0.2 - y - HIPS, dz = num(body.z, z) - z, d = Math.hypot(dx, dy, dz);
        wantNear = 1 - ss(FLY.near * 0.55, FLY.near, d);
        at.x = dx * fc - dz * fs; at.y = dy; at.z = dx * fs + dz * fc; state.at = at;
      }
      near += (wantNear - near) * (1 - Math.exp(-5 * dt));
      ph = (ph + dt * (3.6 + Math.min(speed, 13) * 0.6 + 4 * near) * (quiet ? 0.5 : 1)) % (TAU * 100);

      // once in, it stays gone (the game may draw it a while yet), until it is somewhere else or long after
      if (ent) { ent.t += dt; if (ent.t >= ent.secs && (ent.t > ent.secs + 3 || Math.hypot(x - ent.to.x, z - ent.to.z) > 2)) ent = null; }
      state.t = t; state.ph = ph; state.fwd = fwd; state.left = left; state.up = sy; state.pitch = pitch; state.roll = roll; state.pv = pv; state.rv = rv;
      state.bank = bank; state.swing = swing - bank * 0.3; state.flare = flare; state.near = state.at ? near : 0; state.calm = quiet;
      state.enter = ent ? clamp(ent.t / ent.secs) : -1;
      apply(poseAt(state));

      emitters(x, y, z, face);
      if (jumped) { count = 0; acc = 0; glow = 0; hands = 0; was.set(now); first = false; }
      trail(dt, x, y, z, speed, quiet);
    },
    /** Back into the body at `to` (from where it was): a spin, a shrink, wisps. Keep calling update(); done in `secs`, gone after. */
    enter(from, to, secs = 0.55) {
      const p = to || from || { x: px, y: py, z: pz };
      ent = { t: 0, secs: Math.max(0.05, num(secs, 0.55)), to: { x: num(p.x, px), y: num(p.y, py), z: num(p.z, pz) }, seed: Math.random() * TAU };
    },
    dispose() {
      T.mesh.removeFromParent(); T.geo.dispose(); T.mat.dispose();
      if (sway) { sway.position.copy(restAt); sway.scale.copy(restSize); }
    },
  };
}
