// The lumberjack's swing, for js/chars.js. While a fighter has e.chopping = { t, hits } (js/wild.js: seconds so far, and when
// each blow lands) it stands to the tree, axe in both hands: up over the right shoulder, down and across, the blade stuck a
// moment, wrenched out, and again. Its own weapon is put away for as long.
//
//   chopFrame(t, hits) -> how far into the swing: 0 wound up .. 1 in the wood (a touch below 0 as it gathers)
//   createChopAct(char)   one a character, made when it first picks an axe up:
//     body(S, k)           the legs, back and head, in chars.js's pose terms
//     hands(k, w)          after the bones are written: the axe on its path, and both hands put on its haft (two-bone reach,
//                          so any race's arms get there); w blends from the pose underneath
//     off()                the axe away, the weapon back as dress() left it
import * as THREE from 'three';
import { HITS } from './chop-time.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DOWN = 0.15, STUCK = 0.09, BACK = 0.36;          // seconds: the blow falls, the blade sticks, it is up over the shoulder again
export function chopFrame(t, hits = HITS) {
  let last = -9, next = 9; for (let i = 0; i < hits.length; i++) if (hits[i] <= t) last = hits[i]; else { next = hits[i]; break; }
  const v = next - t, u = t - last;
  if (v < DOWN) { const k = 1 - v / DOWN; return k * k; }
  const up = u < STUCK ? 1 : 1 - sstep(STUCK, BACK, u);
  return up - 0.05 * sstep(DOWN + 0.16, DOWN, v);
}

// In the character's frame for one metre of scale: x to its left, y up, z ahead. Where the lower hand is and which way the
// haft points, wound up and in the wood; how far up the haft the other hand holds it.
const WOUND = { hand: [-0.1, 1.22, 0.3], haft: [-0.52, 0.74, -0.42], slide: 0.5 }, BITE = { hand: [0.1, 0.93, 0.44], haft: [-0.03, -0.29, 0.95], slide: 0.24 };
const SIZE = 1.12, PALM = 0.05;
const SLOTS = { main_hand: 'p_prop_main', off_hand: 'p_prop_off', ranged: 'p_prop_ranged', instrument: 'p_prop_instrument' };
const v3 = () => new THREE.Vector3(), H0 = v3().fromArray(WOUND.haft).normalize(), H1 = v3().fromArray(BITE.haft).normalize(), TURN = v3().crossVectors(H0, H1).normalize(), ARC = H0.angleTo(H1);
const G0 = v3().fromArray(WOUND.hand), G1 = v3().fromArray(BITE.hand);
const haft = v3(), edge = v3(), low = v3(), goal = v3(), wrist = v3(), sh = v3(), el = v3(), d = v3(), pole = v3(), a = v3(), b = v3(), c = v3(), m4 = new THREE.Matrix4(), qp = new THREE.Quaternion(), qu = new THREE.Quaternion(), qf = new THREE.Quaternion(), qh = new THREE.Quaternion(), q = new THREE.Quaternion();
const rig = (x, y, z, o) => o.set(x, -z, y);           // the character's frame -> the rig's (x left, y behind, z up)

export function createChopAct(char) {
  const bones = char.bones, at = n => bones.findIndex(o => o?.name === n), chainUp = ['hips', 'spine', 'chest'].map(at);
  const arms = ['L', 'R'].map(s => ({ s: s === 'L' ? 1 : -1, u: bones[at('upperarm_' + s)], f: bones[at('forearm_' + s)], h: bones[at('hand_' + s)] }));
  const root = bones[chainUp[0]]?.parent, ok = !!root && arms.every(r => r.u && r.f && r.h) && chainUp.every(i => i >= 0);
  let axe = null, out = false;
  for (const r of arms) if (ok) { r.lu = r.f.position.length(); r.lf = r.h.position.length(); r.du = r.f.position.clone().normalize(); r.df = r.h.position.clone().normalize(); }
  // our own weapon: hidden every frame it lasts (a change of gear shows it again), then as it was
  function weapon(on) {
    for (const s in SLOTS) {
      const p = char.parts[SLOTS[s]]; if (p) for (let i = 0; i < p.length; i++) p[i].visible = on && !!char.partVis[SLOTS[s]];
      if (char.kitOn[s]) char.kitOn[s].node.visible = on;
    }
  }
  function reach(r, y) {                                 // one arm to the haft, its palm y metres up it
    goal.copy(low).addScaledVector(haft, y); wrist.copy(goal);
    qp.identity(); sh.set(0, 0, 0); for (let i = 0; i < 3; i++) { const o = bones[chainUp[i]]; sh.add(a.copy(o.position).applyQuaternion(qp)); qp.multiply(o.quaternion); }
    sh.add(a.copy(r.u.position).applyQuaternion(qp));
    pole.set(r.s * 0.75, 0.25, -1).normalize();          // elbows down and out
    for (let n = 0; n < 3; n++) {
      d.subVectors(wrist, sh); const L = clamp(d.length(), Math.abs(r.lu - r.lf) + 0.01, (r.lu + r.lf) * 0.995); d.normalize();
      const x = (r.lu * r.lu - r.lf * r.lf + L * L) / (2 * L), hh = Math.sqrt(Math.max(0, r.lu * r.lu - x * x));
      b.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); el.copy(sh).addScaledVector(d, x).addScaledVector(b, hh); c.copy(sh).addScaledVector(d, L);
      // the fist: its hold axis (hand -y) along the haft, its back in line with the forearm as far as the haft lets it
      a.subVectors(el, c).normalize(); a.addScaledVector(haft, -a.dot(haft)); if (a.lengthSq() < 1e-4) a.copy(b); a.normalize();
      m4.makeBasis(b.copy(haft).negate().cross(a), wrist.copy(haft).negate(), a); qh.setFromRotationMatrix(m4);
      wrist.copy(goal).add(a.set(0, 0, PALM * char.h).applyQuaternion(qh));
    }
    a.subVectors(el, sh).normalize(); qu.setFromUnitVectors(r.du, a); a.subVectors(c, el).normalize();
    qf.setFromUnitVectors(b.copy(r.df).applyQuaternion(qu), a).multiply(qu);
    return wrist.sub(c);                                 // what the arm fell short by
  }
  const put = (r, w) => { r.u.quaternion.slerp(q.copy(qp).invert().multiply(qu), w); r.f.quaternion.slerp(q.copy(qu).invert().multiply(qf), w); r.h.quaternion.slerp(q.copy(qf).invert().multiply(qh), w); };
  return {
    body(S, k, add, guardLegs, DZ, leg) {
      const s = clamp(k, 0, 1), z = -34 + 50 * s;
      guardLegs(S, 0.62 + 0.42 * s, 0, leg);
      add(S, 'spine', 2 + 12 * s, 0, z * 0.4); add(S, 'chest', -4 + 16 * s, 4 - 6 * s, z * 0.6); add(S, 'neck', -4 * s, 0, -z * 0.35); add(S, 'head', 4 - 12 * s, 0, -z * 0.55); S[DZ] -= 0.03 * s * leg;
    },
    hands(k, w, axeOf) {
      if (!ok) return;
      const on = w > 0.3; if (on) weapon(false); else if (out) weapon(true); out = on;
      if (!axe) { if (!on) return; axe = axeOf(); axe.traverse(o => { o.userData.noFlash = true; o.frustumCulled = false; }); root.add(axe); }
      axe.visible = on; if (w < 0.01) return;
      const s = clamp(k, 0, 1), h = char.h, g = v => v * h;
      q.setFromAxisAngle(TURN, ARC * k); a.copy(H0).applyQuaternion(q); edge.crossVectors(TURN, a).normalize(); rig(a.x, a.y, a.z, haft); a.copy(edge); rig(a.x, a.y, a.z, edge);
      a.lerpVectors(G0, G1, s); a.y += 0.1 * Math.sin(Math.PI * s); rig(g(a.x), g(a.y), g(a.z), low);
      const at = i => g(i ? WOUND.slide + (BITE.slide - WOUND.slide) * s : 0.03);
      for (let n = 0; n < 4; n++) { const short = reach(arms[n % 2], at(n % 2)); if (short.lengthSq() > 1e-6) low.sub(short); }      // too far for these arms: the axe comes to them
      for (let i = 0; i < 2; i++) { reach(arms[i], at(i)); put(arms[i], w); }
      m4.makeBasis(a.crossVectors(haft, edge), haft, edge); axe.quaternion.setFromRotationMatrix(m4); axe.scale.setScalar(h * SIZE); axe.position.copy(low);
    },
    off() { if (axe) axe.visible = false; if (out) weapon(true); out = false; },
    get axe() { return axe; },
  };
}
