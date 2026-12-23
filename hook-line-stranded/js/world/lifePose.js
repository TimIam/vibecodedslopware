// How each animal moves: small pose functions shared by the game and the studio page (tools/life-view.html).
import { F, P } from './lifeBirdModels.js';
import { SPINE, SEAL, TURTLE, RAY, GATOR, CRAB_LEG } from './lifeSeaModels.js';
const { sin, cos, max } = Math;

// Flight. ph = wingbeat phase, flap 0..1, dih = resting dihedral, fold 0..1 tucks the wings, drop lowers the legs
const BEAT = { gull: [0.62, 0.42, 0.34, 0.11, -0.2], frigate: [0.42, 0.34, 0.26, 0.1, -0.22], puffin: [0.95, 0.35, 0.25, 0.05, -0.08], heron: [0.62, 0.36, 0.3, 0.16, -0.2] };
export function flyer(h, kind, { ph, flap, fold = 0, drop = 0, head = 0, tail = 0, spread = 0, bankL = 0 }) {
  const [A, B, C, dih, crook] = BEAT[kind] || BEAT.heron, up = max(0, cos(ph)) * flap; // wrist flexes on the way up
  const az = dih + spread * 0.25 + A * sin(ph) * flap, fz = crook * (0.55 + 0.45 * (1 - flap)) + B * sin(ph - 0.75) * flap - up * 0.18, hz = -0.05 + C * sin(ph - 1.35) * flap - up * 0.22;
  const tw = -0.16 * cos(ph) * flap - spread * 0.35;
  for (const [a, f, d, s] of [[F.armL, F.foreL, F.handL, 1], [F.armR, F.foreR, F.handR, -1]]) {
    h.rot(a, tw, s * (-up * 0.12 + fold * 0.75), s * (az * (1 - fold) + s * bankL));
    h.rot(f, 0, s * (up * 0.32 - fold * 1.15 + (1 - flap) * 0.04), s * fz * (1 - fold)); h.rot(d, 0, s * (up * 0.22 + fold * 1.35), s * hz * (1 - fold));
  }
  h.rot(F.head, -head * 0.6 - spread * 0.3, 0, 0); h.rot(F.tail, tail + spread * 0.5 - 0.05 * sin(ph) * flap, 0, 0); h.rot(F.leg, -drop * 1.35, 0, 0);
}
// Standing. look yaw/pitch, lean body, walk phase, preen 0..1
export function percher(h, { yaw = 0, pitch = 0, breathe = 0, lean = 0, walk = null, amp = 0, neck = 0, tail = 0, stretch = 0, side = 1 }) {
  h.rot(P.body, lean + breathe * 0.012, 0, 0);
  h.rot(P.neck, neck - stretch * 0.12, yaw * 0.3, 0); h.rot(P.neck2, -neck * 0.4 + stretch * 0.2, yaw * 0.25, 0); h.rot(P.head, pitch - lean - neck * 0.6, yaw * 0.55, yaw * 0.12 * side);
  h.rot(P.tail, tail, 0, 0);
  if (walk !== null && amp > 0) for (const [l, f, o] of [[P.legL, P.footL, 0], [P.legR, P.footR, Math.PI]]) { const s = sin(walk + o) * amp; h.rot(l, s, 0, 0); h.rot(f, -s + max(0, cos(walk + o)) * amp * 0.9, 0, 0); }
}
// Dolphin and whale: vertical body wave
export function cetacean(h, { ph, amp = 1, arch = 0, fin = 0 }) {
  h.rot(SPINE.front, -0.06 * sin(ph + 0.6) * amp + arch * 0.5, 0, 0);
  h.rot(SPINE.back1, 0.1 * sin(ph) * amp - arch * 0.35, 0, 0); h.rot(SPINE.back2, 0.16 * sin(ph - 0.7) * amp - arch * 0.45, 0, 0); h.rot(SPINE.tail, 0.32 * sin(ph - 1.5) * amp - arch * 0.5, 0, 0);
  h.pair(SPINE.finL, SPINE.finR, 0, 0.12 + fin, -0.15 + 0.08 * sin(ph * 0.5));
}
export function sealLying(h, { breathe = 0, lift = 0, yaw = 0, pitch = 0, feet = 0, roll = 0, scratch = 0 }) {
  h.s[SEAL.root] = 1 + breathe * 0.012;
  h.rot(SEAL.chest, -lift * 0.3, yaw * 0.25, 0); h.rot(SEAL.head, pitch - lift * 0.22, yaw * 0.75, roll);
  h.rot(SEAL.rear, lift * 0.24, -yaw * 0.12, 0); h.rot(SEAL.feet, lift * 0.35 + feet * 0.12, feet * 0.2, 0);
  h.rot(SEAL.finL, scratch * 0.3, 0, scratch * 0.5); h.rot(SEAL.finR, 0, 0, 0);
}
export function turtleSwim(h, { ph, amp = 1, yaw = 0, pitch = 0 }) {
  const f = sin(ph), g = sin(ph - 0.9);
  h.pair(TURTLE.armL, TURTLE.armR, -0.3 * cos(ph) * amp, 0.12 - 0.22 * cos(ph) * amp, (0.05 + 0.62 * f) * amp); h.pair(TURTLE.tipL, TURTLE.tipR, -0.2 * cos(ph) * amp, 0.15 * amp, 0.36 * g * amp);
  h.pair(TURTLE.legL, TURTLE.legR, 0.1 * g, 0.12 * sin(ph * 0.5), -0.05); h.rot(TURTLE.head, -pitch, yaw, 0);
}
export function raySwim(h, { ph, amp = 1, turn = 0 }) {
  h.rot(RAY.inL, -0.12 * cos(ph) * amp, 0, (0.08 + 0.4 * sin(ph)) * amp).rot(RAY.inR, -0.12 * cos(ph) * amp, 0, -(0.08 + 0.4 * sin(ph)) * amp);
  h.pair(RAY.outL, RAY.outR, -0.18 * cos(ph - 0.8) * amp, 0, (0.05 + 0.5 * sin(ph - 0.95)) * amp);
  [RAY.tail1, RAY.tail2, RAY.tail3].forEach((b, i) => h.rot(b, 0.05 * sin(ph - 1 - i * 0.7), turn * 0.3 + 0.07 * sin(ph * 0.5 - i * 0.8), 0));
}
export function gatorSwim(h, { ph, amp = 1, yaw = 0, jaw = 0 }) {
  h.rot(GATOR.head, 0, yaw - 0.05 * sin(ph) * amp, 0); h.rot(GATOR.jaw, jaw, 0, 0);
  [GATOR.t1, GATOR.t2, GATOR.t3].forEach((b, i) => h.rot(b, 0, (0.12 + i * 0.12) * sin(ph - 0.9 * i) * amp, 0));
}
// gait: phase in steps, amp 0 still .. 1 running; dir = +1 walks to its +X side; claw raises the claws
export function crabWalk(h, { gait = 0, amp = 0, claw = 0, feed = 0, t = 0 }) {
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? 1 : -1, b = CRAB_LEG(i), ph = gait * 6.283 + (i % 2 ? Math.PI : 0) + (i < 4 ? 0 : Math.PI) + (i % 4) * 0.35, lift = max(0, sin(ph)) * amp, reach = cos(ph) * amp;
    h.rot(b, 0, s * 0.05 * sin(ph) * amp, s * (lift * 0.42 + reach * 0.1)); h.rot(b + 1, 0, 0, s * (reach * 0.42 + lift * 0.12));
  }
  const f = feed * (0.5 + 0.5 * sin(t * 5));
  h.rot(1, -claw * 0.75 - f * 0.25, claw * -0.35 - f * 0.15, claw * 0.3); h.rot(2, -claw * 0.35 - f * 0.7, -f * 0.3, 0);
  h.rot(3, -claw * 0.75 - feed * 0.25 + f * 0.25, claw * 0.35, -claw * 0.3); h.rot(4, -claw * 0.35 - (feed - f) * 0.7, (feed - f) * 0.3, 0);
}
export const wings2 = (h, a, sweep = 0) => h.pair(1, 2, 0, sweep, a);
export const minnowSwim = (h, ph, amp) => h.rot(0, 0, 0.1 * sin(ph) * amp, 0).rot(1, 0, 0.22 * sin(ph - 1.1) * amp, 0).rot(2, 0, 0.42 * sin(ph - 2.1) * amp, 0);
