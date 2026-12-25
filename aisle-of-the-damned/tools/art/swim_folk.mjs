#!/usr/bin/env node
// How folk, undead, imps and things swim: the clips `swim` and `swim_attack` of the models mon_folk.py, mon_things.py and the
// mimic's script build, written into their finished GLBs by swimclip.mjs (which also says what P can do).
//   node aisle-of-the-damned/tools/art/swim_folk.mjs [mon_x ...]      write them (again); needed after monsters.py has built a model anew
//   node aisle-of-the-damned/tools/art/swim_folk_sheet.mjs            pictures, with the waterline
// W is the model's row in js/swim-lines.js: where the water cuts it. Everybody swims toward +z, face to the target.
// swim_attack is as long as the land attack and lands its blow at the same moment.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { addClips, wave, smooth } from './swimclip.mjs';
import { SWIM_LINES } from '../../js/swim-lines.js';

const { sin, cos, PI, max, min } = Math, TAU = 2 * PI, mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const SIDES = [['L', 1], ['R', -1]];
// a blow: 0 .. 1 .. 0 for the wind-up, and for the strike that follows it
const wind = t => smooth(0, 0.26, t) * (1 - smooth(0.29, 0.43, t)), strike = t => smooth(0.29, 0.43, t) * (1 - smooth(0.58, 1, t));

// Turns a bone so that it stands in the world as it did at rest, turned by (x, then z, then y) degrees: a match held upright, a crow that keeps its balance.
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const about = (i, deg) => { const a = deg * PI / 360, q = [0, 0, 0, cos(a)]; q[i] = sin(a); return q; };
function stand(P, bone, x = 0, z = 0, y = 0) { const i = P.n(bone), n = P.now(i).q; P._face(i, qm(qm(qm(about(1, y), qm(about(2, z), about(0, x))), P.world[i].q), [-n[0], -n[1], -n[2], n[3]])); }

// The body laid on the water: hips at `y` over the model's origin, leaning `pitch` forward (90 = flat), rolled and yawed.
function lay(P, { y, z = 0, x = 0, pitch, roll = 0, yaw = 0 }) { const r = P.rest('body'); P.move('body', x, y - r[1], z - r[2]); P.turn('body', 'x', pitch); if (roll) P.turn('body', 'z', roll); if (yaw) P.turn('body', 'y', yaw); }
// A hand (a rest point of the forearm) to a place seen from its shoulder, the elbow toward `bend`. Then the upper arm is turned about
// itself until the elbow folds the way it folds at rest: an arm that comes round over the shoulder never flips over.
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
function hand(P, s, sd, tip, off, bend = null) {
  if (!bend) { const u = unit(off); bend = [sd * 0.6, -u[2], u[1]]; }       // of an arm that goes round: the elbow behind the hand when it hangs, under it when it reaches ahead
  const a = 'arm' + s, f = 'fore' + s, p = P.at(a), i = P.n(a), to = off.map((v, k) => v + p[k]), S = P.rest(a), E = P.rest(f);
  P.aim(a, f, [sd * 0.35, -1, 0.25]); P.reach(a, f, tip, to, bend);
  const e = P.at(f), h = P.at([f, ...tip]), ax = unit(sub(e, p)), want = unit(cross(ax, sub(h, e))), hinge = unit(cross(unit(sub(E, S)), sub(tip, E)));
  const has = unit(sub(P.at([a, ...S.map((v, k) => v + hinge[k])]), p)), w = Math.atan2(dot(cross(has, want), ax), dot(has, want)) / 2;
  P._face(i, [...ax.map(v => v * sin(w)), cos(w)]); P.aim(f, tip, sub(h, P.at(f)));
}
// One pull of an arm of length L, u = 0 .. 1: it goes in ahead, pulls under the body, comes out at the hip and swings round above the water.
function pull(u, sd, L, { out = 0.3, wide = 0.62, high = 0.42, deep = 0.72 } = {}) {
  const a = TAU * u, up = max(0, -sin(a)), dn = max(0, sin(a));
  return { off: [sd * L * (out + (wide - out) * up - 0.2 * dn), L * (high * up - deep * dn), L * 0.86 * cos(a)] };
}
function flutter(P, t, n, deg, rest = -6, knee = 14) { for (const [s, sd] of SIDES) { const w = sd * wave(t * n); P.turn('leg' + s, 'x', rest + deg * w); P.turn('shin' + s, 'x', knee + deg * 0.7 * sd * wave(t * n, -0.14)); P.turn('foot' + s, 'x', 48); } }
// Both legs together, k = 0 stretched .. 1 drawn up, frog fashion
function frog(P, k, spread = 38) { for (const [s, sd] of SIDES) { P.turn('leg' + s, 'x', -62 * k); P.turn('leg' + s, 'z', sd * spread * k); P.turn('shin' + s, 'x', 92 * k + 4); P.turn('foot' + s, 'x', 50 - 60 * k); } }

export const CLIPS = {
  // A crawl with the head up, as in water polo: the hood, the mask and the cultist's face stay dry, the loot rides on the back.
  mon_bandit(W) {
    const H = { L: [0.47, 1.0, 0.56], R: [-0.54, 1.16, 0.5] }, L = 0.72;
    const at = (P, t, w = 0, k = 0) => {
      const roll = 15 * wave(t), q = max(w, k);
      lay(P, { y: W - 0.12 + 0.03 * wave(2 * t) + 0.16 * w, z: -0.3 + 0.12 * k, pitch: 66 - 34 * w + 6 * k, roll: roll * (1 - q) - 10 * w + 12 * k });
      P.turn('chest', 'x', -10 - 8 * w + 14 * k); P.turn('chest', 'y', 10 * wave(t) - 20 * w + 24 * k); P.turn('head', 'x', -46 + 20 * w - 10 * k); P.turn('head', 'y', -10 * wave(t)); P.turn('head', 'z', -0.5 * roll * (1 - q));
      P.turn('peak', 'x', 14 + 14 * wave(2 * t, 0.2)); P.turn('sack', 'x', 5 * wave(2 * t, 0.1) + 14 * k); P.turn('sack', 'y', -9 * wave(t, -0.1)); P.turn('loot', 'x', 8 * wave(2 * t, -0.05) + 10 * k);
      for (const [s, sd] of SIDES) {
        const c = pull(t + (sd > 0 ? 0 : 0.5), sd, L, { high: 0.56 });
        const up = sd < 0 ? [-0.24, 0.66, -0.05] : [0.5, -0.1, 0.3], hit = sd < 0 ? [0.08, -0.16, 0.7] : [0.52, -0.2, 0.05];
        hand(P, s, sd, H[s], mix3(mix3(c.off, up, w), hit, k));
      }
      flutter(P, t, 3, 20);
    };
    return { swim: [1.1, 23, (P, t) => at(P, t)], swim_attack: [0.62, 25, (P, t) => at(P, 0.5, wind(t), strike(t))] };
  },
  // Lies on the water and drifts at you, both arms stretched out, fingers dipping, the legs trailing after.
  mon_ghoul(W) {
    const H = { L: [0.58, 0.68, 0.72], R: [-0.44, 0.86, 1.0] }, L = 0.86;
    const at = (P, t, w = 0, k = 0) => {
      const q = max(w, k);
      lay(P, { y: W - 0.1 + 0.03 * wave(t) + 0.12 * w, z: -0.42 + 0.2 * k, pitch: 36 + 4 * wave(t, 0.25) - 26 * w + 6 * k, roll: 7 * wave(t, 0.1) * (1 - q), yaw: 6 * wave(t) * (1 - q) });
      P.turn('chest', 'x', 6 * wave(t, 0.05) - 10 * w + 10 * k); P.turn('chest', 'y', -7 * wave(t)); P.turn('head', 'x', -26 + 5 * wave(t, -0.1) + 8 * w - 8 * k); P.turn('head', 'z', 13 * wave(t, -0.15) * (1 - q)); P.turn('jaw', 'x', 9 + 7 * wave(t, 0.3) + 22 * w - 12 * k); P.turn('belly', 'x', 4 * wave(2 * t));
      for (const [s, sd] of SIDES) {
        const c = [sd * (0.2 + 0.09 * wave(t, 0.3 + (sd > 0 ? 0 : 0.2))), -0.04 + 0.13 * wave(t, sd > 0 ? 0 : 0.42), L * 0.95];
        hand(P, s, sd, H[s], mix3(mix3(c, [sd * 0.3, 0.74, -0.02], w), [sd * 0.08, -0.22, L * 0.85], k), [sd * 0.9, 0.3, -0.2]);
        P.turn('leg' + s, 'x', 26 + 11 * wave(t, sd > 0 ? 0.15 : 0.45)); P.turn('leg' + s, 'z', sd * 7); P.turn('shin' + s, 'x', 12 + 12 * wave(t, sd > 0 ? 0.0 : 0.3)); P.turn('foot' + s, 'x', 52);
      }
      stand(P, 'bag', -8 + 16 * wave(t, 0.1) + 40 * k, 0);
    };
    return { swim: [1.6, 21, (P, t) => at(P, t)], swim_attack: [0.62, 25, (P, t) => at(P, 0, wind(t), strike(t))] };
  },
  // Bones do not float. It paddles like a dog that was thrown in, chin up, and every joint of it rattles.
  mon_skeleton(W) {
    const H = { L: [0.55, 1.1, 0.42], R: [-0.48, 1.2, 0.48] }, L = 0.58;
    const at = (P, t, w = 0, k = 0) => {
      const j = (n, p) => wave(n * t, p) * (1 - 0.6 * max(w, k));
      lay(P, { y: W - 0.27 + 0.045 * wave(2 * t) + 0.16 * w + 0.07 * k, z: -0.22 + 0.12 * k, pitch: 44 - 20 * w + 18 * k, roll: 9 * wave(t) + 2.5 * j(7, 0) });
      P.turn('chest', 'y', 13 * wave(t, 0.05) + 3 * j(8, 0.3)); P.turn('chest', 'z', 2.5 * j(9, 0.1)); P.turn('chest', 'x', -8 * w + 14 * k); P.turn('head', 'x', -36 + 4 * j(8, 0) - 6 * k + 10 * w); P.turn('head', 'z', 9 * wave(t, 0.5) + 4 * j(7, 0.2)); P.turn('head', 'y', 7 * j(3, 0.1));
      P.turn('jaw', 'x', 11 + 11 * wave(5 * t)); P.turn('apron', 'x', 16 + 12 * wave(2 * t)); P.turn('tag', 'x', 20 * wave(4 * t));
      for (const [s, sd] of SIDES) {
        const a = TAU * (2 * t + (sd > 0 ? 0 : 0.5)), c = [sd * (0.14 + 0.05 * sin(a)), -0.06 - 0.26 * sin(a), L * (0.7 + 0.26 * cos(a))];
        hand(P, s, sd, H[s], mix3(mix3(c, sd < 0 ? [-0.2, 0.52, -0.1] : [0.36, 0.1, 0.3], w), sd < 0 ? [0.05, -0.1, 0.56] : [0.4, -0.12, 0.2], k), [sd * 0.8, -0.2, -0.5]);
        const b = 2 * t + (sd > 0 ? 0.5 : 0); P.turn('leg' + s, 'x', -34 + 30 * wave(b)); P.turn('leg' + s, 'z', sd * 9); P.turn('shin' + s, 'x', 50 + 34 * wave(b, -0.22)); P.turn('foot' + s, 'x', 24 + 26 * wave(b, -0.3));
      }
      P.turn('bask', 'x', 14 * wave(2 * t, 0.2)); P.turn('bask', 'z', 10 * wave(3 * t));
    };
    return { swim: [1.2, 37, (P, t) => at(P, t)], swim_attack: [0.62, 25, (P, t) => at(P, 0, wind(t), strike(t))] };
  },
  // Straw floats. On its back, arms out on the pole, hat to the front, kicking for all it is worth; the crows stay aboard.
  mon_scarecrow(W) {
    const at = (P, t, w = 0, k = 0) => {
      const b = 0.03 * wave(2 * t), rock = 6 * wave(t);
      const r = P.rest('body'); P.move('body', 0, W - 0.06 + b - r[1] + 0.08 * w, 0.25 - r[2] + 0.12 * k); P.turn('body', 'x', -84 + 22 * w - 6 * k); P.turn('body', 'z', rock); P.turn('body', 'y', 180 + 5 * wave(t, 0.25));
      P.turn('chest', 'x', 7 + 2 * wave(2 * t, 0.2) - 10 * k + 12 * w); P.turn('head', 'x', 4 + 3 * wave(2 * t, 0.1) - 30 * k); P.turn('head', 'z', 7 * wave(t, 0.2)); P.turn('hat', 'x', -46 + 4 * wave(2 * t)); P.move('hat', 0, -0.04, -0.08);
      for (const [s, sd] of SIDES) {
        P.turn('arm' + s, 'z', sd * (6 * wave(t, sd > 0 ? 0 : 0.5) + 6)); P.turn('fore' + s, 'z', sd * (-10 + 13 * wave(t, sd > 0 ? 0.1 : 0.6))); P.turn('fore' + s, 'y', -sd * (6 + 6 * wave(2 * t)));
        P.turn('arm' + s, 'y', -sd * 46 * w); P.turn('arm' + s, 'z', sd * 74 * k); P.turn('fore' + s, 'z', sd * 22 * k);       // both arms up off the water, then over the head and down on whoever is there
        const l = sd * wave(3 * t); P.turn('leg' + s, 'x', -16 + 26 * l); P.turn('shin' + s, 'x', 16 + 20 * sd * wave(3 * t, -0.17));
      }
      for (const [c, y, hop] of [['crowL', -150, 0], ['crowR', 200, 0.3]]) {
        stand(P, c, 4 * wave(2 * t, hop), 5 * wave(t, hop), y); const up = max(w, k);
        P.turn(c + 'h', 'x', 10 * wave(2 * t, hop + 0.2)); P.turn(c + 'l', 'z', -(6 + 5 * wave(3 * t)) - 60 * up); P.turn(c + 'r', 'z', 6 + 5 * wave(3 * t) + 60 * up);
      }
    };
    return { swim: [1.2, 25, (P, t) => at(P, t)], swim_attack: [0.62, 25, (P, t) => at(P, 0, wind(t), strike(t))] };
  },
  // What is left of a customer: a small, careful breaststroke, the shopping towed along.
  mon_shrunken(W) {
    const H = { L: [0.28, 0.5, 0.52], R: [-0.38, 0.42, 0.18] }, L = 0.72;
    const at = (P, t, w = 0, k = 0) => {
      const g = smooth(0.12, 0.5, t) * (1 - smooth(0.62, 0.86, t)), draw = smooth(0.42, 0.66, t) * (1 - smooth(0.7, 0.84, t)), q = max(w, k);
      lay(P, { y: W - 0.13 + 0.05 * g + 0.14 * w + 0.06 * k, z: -0.3 + 0.05 * wave(t, 0.1) + 0.14 * k, pitch: 48 - 16 * g - 20 * w + 6 * k, roll: 2 * wave(t) });
      P.turn('chest', 'x', -8 * g + 10 * k); P.turn('head', 'x', -40 + 12 * g + 12 * w); P.turn('head', 'z', 5 * wave(t, 0.2)); if (P.id.has('lid')) P.turn('lid', 'x', -10 * g);
      const a = smooth(0.1, 0.42, t), b = smooth(0.42, 0.62, t), c = smooth(0.64, 0.9, t);
      for (const [s, sd] of SIDES) {
        let o = mix3([sd * -0.1, 0, L * 0.93], [sd * 0.58, -0.05, L * 0.3], a); o = mix3(o, [sd * -0.02, -0.24, L * 0.26], b); o = mix3(o, [sd * -0.1, 0, L * 0.93], c);
        hand(P, s, sd, H[s], mix3(mix3(o, [sd * 0.12, 0.62, 0.0], w), [sd * 0.02, -0.16, L * 0.86], k), [sd, -0.1, -0.35]);
      }
      frog(P, draw * (1 - q), 40); stand(P, 'sack', -30 + 24 * g, 6 * wave(t, 0.3));
    };
    return { swim: [1.6, 25, (P, t) => at(P, t)], swim_attack: [0.62, 25, (P, t) => at(P, 0, wind(t), strike(t))] };
  },
  // Sidestroke in hat and coat, the paperwork held high and dry.
  mon_repossessor(W) {
    const H = { L: [0.31, 1.36, 0.62], R: [-0.47, 1.18, 0.6] }, L = 0.78;
    const at = (P, t, w = 0, k = 0) => {
      const go = smooth(0, 0.4, t) * (1 - smooth(0.5, 1, t)), q = max(w, k);
      lay(P, { y: W - 0.2 + 0.05 * go + 0.22 * w + 0.07 * k, z: -0.42 + 0.14 * k, pitch: 68 - 7 * go - 36 * w, roll: (-26 + 6 * wave(t)) * (1 - q) });
      P.turn('chest', 'x', -8 + 14 * k); P.turn('head', 'x', -50 + 7 * go + 20 * w); P.turn('head', 'z', 18 * (1 - q)); P.turn('hat', 'x', 3 * wave(2 * t)); P.turn('coat', 'x', -10 + 6 * wave(t, 0.2)); P.turn('chain1', 'x', 10 * wave(t, 0.1)); P.turn('chain2', 'x', 14 * wave(t));
      const c = pull(t, -1, L, { out: 0.35, wide: 0.75, high: 0.42, deep: 0.75 });
      hand(P, 'L', 1, H.L, mix3([0.14, 0.52 + 0.03 * wave(2 * t), 0.4], [0.42, 0.4, 0.3], q), [1, -0.5, 0]);
      hand(P, 'R', -1, H.R, mix3(mix3(c.off, [-0.2, 0.7, -0.1], w), [0.05, -0.14, L * 0.88], k));
      stand(P, 'board', -24 + 3 * wave(2 * t, 0.2), -6 + 4 * wave(t)); P.turn('page', 'x', -8 - 10 * wave(2 * t, 0.3) * wave(2 * t, 0.3));
      const o = go * (1 - q); for (const [s, sd] of SIDES) { P.turn('leg' + s, 'x', -6 - sd * 18 * o); P.turn('shin' + s, 'x', 10 + 26 * o * (sd > 0 ? 1 : 0.5)); P.turn('foot' + s, 'x', 46); }
    };
    return { swim: [1.5, 23, (P, t) => at(P, t)], swim_attack: [0.62, 25, (P, t) => at(P, 0, wind(t), strike(t))] };
  },
  // In full uniform: the shutter lies on the water like a kickboard, he hangs on to it, digs with the free arm and kicks.
  mon_vane_enforcer(W) {
    const H = { L: [0.72, 1.22, 0.4], R: [-0.52, 1.24, 0.46] }, L = 0.7;
    const at = (P, t, w = 0, k = 0) => {
      const q = max(w, k);
      lay(P, { y: W - 0.24 + 0.025 * wave(2 * t) + 0.2 * w + 0.05 * k, z: -0.5 + 0.1 * k, pitch: 66 + 2 * wave(2 * t, 0.2) - 30 * w + 4 * k, roll: 6 * wave(t, 0.5) * (1 - q) - 8 * w });
      P.turn('chest', 'x', -12 + 10 * k - 6 * w); P.turn('chest', 'y', -8 + 9 * wave(t, 0.5) - 14 * w + 20 * k); P.turn('head', 'x', -46 + 14 * w); P.turn('head', 'y', -6 * wave(t, 0.5)); P.turn('card', 'x', 20 * wave(2 * t));
      const c = pull(t, -1, L, { wide: 0.6, high: 0.5 });
      hand(P, 'L', 1, H.L, [0.02, -0.06 + 0.02 * wave(2 * t, 0.3) - 0.12 * w, L * 0.86], [1, 0.1, -0.2]);
      hand(P, 'R', -1, H.R, mix3(mix3(c.off, [-0.2, 0.62, -0.1], w), [0.0, -0.06, L * 0.9], k));
      stand(P, 'shield', -80 + 4 * wave(2 * t, 0.15) + 6 * w, 5 * wave(t), 8);
      flutter(P, t, 4, 22, -4, 16);
    };
    return { swim: [1.3, 33, (P, t) => at(P, t)], swim_attack: [0.62, 25, (P, t) => at(P, 0, wind(t), strike(t))] };
  },
  // Butterfly. It heaves itself out with both arms at once and comes down like a wardrobe.
  mon_yeti(W) {
    const H = { L: [0.78, 1.05, 0.84], R: [-0.76, 1.06, 0.9] }, L = 0.98;
    const at = (P, t, w = 0, k = 0) => {
      const up = wave(t, -0.5), q = max(w, k);
      lay(P, { y: W - 0.16 + 0.08 * up * (1 - q) + 0.14 * w, z: -0.5 + 0.1 * wave(t, -0.4) + 0.1 * k, pitch: 34 - 11 * wave(t, -0.45) * (1 - q) - 22 * w + 8 * k });
      P.turn('chest', 'x', -6 - 9 * wave(t, -0.55) * (1 - q) - 8 * w + 12 * k); P.turn('head', 'x', -22 - 7 * wave(t, -0.5) * (1 - q) + 14 * w - 8 * k); P.turn('jaw', 'x', 10 + 10 * max(0, up) + 16 * w);
      for (const [s, sd] of SIDES) {
        const c = pull(t, sd, L, { out: 0.2, wide: 0.86, high: 0.4, deep: 0.62 }); hand(P, s, sd, H[s], mix3(mix3(c.off, [sd * 0.3, 0.86, 0.05], w), [sd * 0.1, -0.18, L * 0.84], k));
        P.turn('leg' + s, 'x', 14 + 18 * wave(2 * t, 0.1)); P.turn('leg' + s, 'z', sd * 4); P.turn('shin' + s, 'x', 20 + 24 * wave(2 * t, -0.08)); P.turn('foot' + s, 'x', 44);
      }
    };
    return { swim: [1.5, 25, (P, t) => at(P, t)], swim_attack: [0.62, 25, (P, t) => at(P, 0, wind(t), strike(t))] };
  },
  // Whatever happens, the fire stays lit: the match is held up out of the water, the tail curls high, the rest of it paddles like mad.
  mon_imp(W) {
    const H = { L: [0.42, 0.66, 0.44], R: [-0.4, 0.6, 0.34] }, L = 0.52;
    const at = (P, t, w = 0, k = 0) => {
      const q = max(w, k);
      lay(P, { y: W - 0.15 + 0.022 * wave(2 * t) + 0.1 * w, z: -0.16 + 0.1 * k, pitch: 58 - 18 * w + 6 * k, roll: 7 * wave(2 * t, 0.25) * (1 - q) + 6 });
      P.turn('chest', 'y', 8 * wave(2 * t)); P.turn('head', 'x', -46 + 8 * w); P.turn('head', 'z', -6 + 5 * wave(t)); P.turn('jaw', 'x', 8 + 8 * wave(2 * t) + 14 * q);
      for (const [s, sd] of SIDES) { P.turn('ear' + s, 'z', sd * (10 * wave(2 * t, 0.1) + 6)); P.turn('ear' + s, 'y', sd * 14 * wave(2 * t)); }
      const c = pull(2 * t, 1, L, { wide: 0.8, high: 0.45, deep: 0.8 });
      hand(P, 'L', 1, H.L, mix3(c.off, [0.3, 0.02, 0.24], q));
      hand(P, 'R', -1, H.R, mix3(mix3([-0.16, 0.26 + 0.02 * wave(2 * t), 0.2], [-0.14, 0.34, -0.16], w), [0.02, 0.3, 0.42], k), [-1, -0.4, 0]);
      stand(P, 'foreR', 4 * wave(2 * t, 0.2) - 34 * w + 58 * k, 8 + 4 * wave(t)); P.turn('mflame', 'x', -12 + 8 * wave(3 * t) - 30 * k); P.turn('mflame2', 'z', 14 * wave(4 * t)); const fl = 1 + 0.12 * wave(3 * t, 0.2); P.size('mflame', fl, 1.05 + 0.16 * wave(4 * t), fl);
      P.turn('tail1', 'x', -30 + 6 * wave(2 * t)); P.turn('tail1', 'y', 12 * wave(t)); P.turn('tail2', 'x', -18 + 8 * wave(2 * t, -0.1)); P.turn('tail3', 'x', -10 + 8 * wave(2 * t, -0.2)); stand(P, 'flame', 6 * wave(3 * t)); P.size('flame', 1.3, 1.45 + 0.25 * wave(4 * t), 1.3);
      flutter(P, t, 4, 26, -8, 18);
    };
    return { swim: [1.0, 33, (P, t) => at(P, t)], swim_attack: [0.55, 25, (P, t) => at(P, 0, wind(t), strike(t))] };
  },
  // Flat out on its own abacus, as on a raft. The ears do the rowing.
  mon_gremlin(W) {
    const H = { L: [0.5, 0.6, 0.48], R: [-0.44, 0.62, 0.38] }, L = 0.56;
    const at = (P, t, w = 0, k = 0) => {
      const q = max(w, k), row = TAU * t;
      lay(P, { y: W - 0.07 + 0.03 * wave(t, 0.1) + 0.1 * w, z: -0.22 + 0.05 * wave(t, 0.3) + 0.1 * k, pitch: 72 + 4 * wave(t, 0.2) - 30 * w + 4 * k, roll: 3 * wave(t) });
      P.turn('chest', 'x', -8 - 6 * w + 10 * k); P.turn('head', 'x', -50 + 5 * wave(t, 0.4) + 16 * w); P.turn('jaw', 'x', 8 + 8 * wave(t, 0.2) + 14 * q);
      for (const [s, sd] of SIDES) {
        P.turn('ear' + s, 'x', 16); P.turn('ear' + s, 'z', -sd * (18 + 30 * sin(row)) * (1 - 0.7 * q)); P.turn('ear' + s, 'y', sd * 42 * cos(row) * (1 - 0.7 * q));      // forward above the water, back through it
        const c = pull(2 * t + (sd > 0 ? 0 : 0.5), sd, L, { out: 0.4, wide: 0.8, high: 0.4, deep: 0.75 });
        hand(P, s, sd, H[s], mix3(mix3(c.off, sd < 0 ? [-0.16, 0.46, -0.06] : c.off, w), sd < 0 ? [0.02, -0.08, L * 0.9] : c.off, k));
      }
      const d = smooth(0.1, 0.45, t) * (1 - smooth(0.5, 0.72, t)); frog(P, 0.85 * d * (1 - q), 40);
      for (let r = 0; r < 4; r++) for (const [b, sd] of [['a', 1], ['b', -1]]) P.move('b' + r + b, 0.022 * wave(t, r * 0.21) * sd, 0, 0);
      P.turn('cog', 'z', 24 * wave(t)); P.turn('cog2', 'z', -34 * wave(t));
    };
    return { swim: [1.0, 33, (P, t) => at(P, t)], swim_attack: [0.58, 25, (P, t) => at(P, 0.25, wind(t), strike(t))] };
  },
  // Tipped over backwards into its own cap, which floats like a coracle. It lies there with its feet in the air and rows with its hands.
  mon_sporeling(W) {
    const at = (P, t, w = 0, k = 0) => {
      const s2 = wave(2 * t), tip = -60 + 7 * s2 - 14 * w + 74 * k, r = P.rest('body');
      P.move('body', 0, W - 0.2 + 0.03 * wave(2 * t, 0.2) + 0.08 * w + 0.05 * k - r[1], 0.18 + 0.03 * s2 - r[2] + 0.1 * k); P.turn('body', 'x', tip); P.turn('body', 'z', 9 * wave(t)); P.turn('body', 'y', 7 * wave(t, 0.25));
      P.turn('cap', 'x', -7 - 3 * s2 + 14 * k); P.turn('cap', 'z', 4 * wave(t, 0.1));
      for (const [s, sd] of SIDES) {
        const a = TAU * 2 * t; P.turn('arm' + s, 'z', sd * (58 + 26 * sin(a))); P.turn('arm' + s, 'y', sd * 34 * cos(a)); P.turn('fore' + s, 'z', sd * 18);
        P.turn('leg' + s, 'x', -28 + 26 * sd * wave(2 * t, 0.1)); P.turn('shin' + s, 'x', 24 - 22 * sd * wave(2 * t)); P.turn('foot' + s, 'x', 12 * wave(2 * t, 0.3));
      }
    };
    return { swim: [1.6, 29, (P, t) => at(P, t)], swim_attack: [0.58, 25, (P, t) => at(P, 0, wind(t), strike(t))] };
  },
  // A crate floats by nature. The lid swings up, claps down and shoves it along; the legs row, the tongue trails.
  mon_mimic(W) {
    const at = (P, t) => {
      const open = smooth(0, 0.46, t) * (1 - smooth(0.52, 0.72, t)), hop = smooth(0.56, 0.72, t) * (1 - smooth(0.74, 1, t));
      P.move('body', 0, 0.035 * wave(t, 0.1) + 0.05 * hop, -0.07 * open + 0.12 * hop); P.turn('body', 'x', 5 * open - 13 * hop); P.turn('body', 'z', 5 * wave(t)); 
      P.turn('lid', 'x', -56 * open + 3 * (1 - open)); P.move('eyes', 0, -0.2 * (1 - smooth(0, 0.45, open)), 0); P.turn('eyes', 'y', 8 * wave(t, 0.2)); P.turn('lids', 'x', -14 * open);
      const back = smooth(0.5, 0.78, t) * (1 - smooth(0.82, 1, t)) - smooth(0.05, 0.4, t) * (1 - smooth(0.5, 0.78, t));      // the blades: forward while the lid opens, back when it claps
      for (const [s, sd] of SIDES) for (const e of ['F', 'B']) {
        const l = 'leg' + e + s, lift = open; P.turn(l, 'z', sd * (52 + 22 * lift)); P.turn(l, 'y', sd * 40 * back); P.turn(l + '2', 'z', sd * (8 - 14 * lift)); P.turn(l + '3', 'x', 34 * back); P.turn(l + '3', 'z', sd * 12);
      }
      P.turn('tongue1', 'x', -8 * open + 10 * hop); P.turn('tongue1', 'y', 16 * wave(t, 0.1)); P.turn('tongue2', 'x', -26 + 12 * wave(t)); P.turn('tongue2', 'y', 22 * wave(t, -0.05)); P.turn('tongue3', 'x', -30 + 14 * wave(t, -0.2)); P.turn('tongue3', 'y', 26 * wave(t, -0.2));
    };
    return { swim: [1.2, 25, at] };
  },
  // Seven eighths of it are under water, as with any iceberg. It paddles upright, one great scoop on either side.
  mon_frostling(W) {
    const H = { L: [0.55, 0.48, 0.3], R: [-0.55, 0.48, 0.3] }, L = 0.56;
    const at = (P, t) => {
      P.move('body', 0, 0.04 * wave(2 * t, 0.1), 0.03 * wave(2 * t)); P.turn('body', 'x', 16 + 5 * wave(2 * t, 0.2)); P.turn('body', 'z', 13 * wave(t)); P.turn('body', 'y', 10 * wave(t, 0.25));
      P.turn('chest', 'y', 16 * wave(t, 0.25)); P.turn('head', 'x', -16 - 3 * wave(2 * t)); P.turn('head', 'z', -9 * wave(t)); P.turn('head', 'y', -18 * wave(t, 0.25)); P.move('crown', 0, 0.02 * wave(2 * t, 0.3), 0);
      for (const [s, sd] of SIDES) {
        const c = pull(t + (sd > 0 ? 0 : 0.5), sd, L, { out: 0.45, wide: 0.85, high: 0.5, deep: 0.62 }); hand(P, s, sd, H[s], c.off);
        P.move('sh' + s, sd * 0.02 * wave(2 * t, 0.2), 0.035 * wave(t, sd > 0 ? 0.4 : 0.9), 0); P.turn('sh' + s, 'z', sd * 7 * wave(t, 0.3));
      }
      P.move('shB', 0, 0.03 * wave(2 * t, 0.5), 0); P.turn('bag', 'x', 6 * wave(2 * t, -0.1)); P.turn('swirl', 'y', 14 * wave(t));
    };
    return { swim: [1.6, 25, at] };
  },
};

export const build = (model, dir) => addClips(model, Object.entries(CLIPS[model](SWIM_LINES[model])).map(([name, [seconds, keys, pose]]) => ({ name, seconds, keys, pose, round: true })), dir);
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const want = process.argv.slice(2); for (const m of want.length ? want : Object.keys(CLIPS)) { const r = build(m); console.log(m.padEnd(20), r.clips.join(' + ').padEnd(20), (r.bytes / 1024).toFixed(1) + ' KB'); }
}
