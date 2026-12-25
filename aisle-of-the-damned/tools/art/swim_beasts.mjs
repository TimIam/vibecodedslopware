#!/usr/bin/env node
// The swim clips of the animals, insects, slimes and plants (docs/SWIMMING.md); the sporeling is in swim_folk.mjs. Adds them to the finished GLBs and leaves the
// rest of each file as it is (swimclip.mjs says how the poses are written). Run it after monsters.py: build_all.mjs does.
//   node aisle-of-the-damned/tools/art/swim_beasts.mjs [mon_wolf,mon_rat]
// LINE is where the water cuts the model (js/swim-lines.js holds the same numbers): the paws, oars and backs are posed to break it.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addClips, wave, smooth } from './swimclip.mjs';

export const LINE = { mon_wolf: 0.66, mon_boar: 0.68, mon_rat: 0.40, mon_cow: 1.12, mon_sheep: 0.40, mon_spider: 0.24, mon_crab: 0.40, mon_eel: 0.30, mon_slime: 0.30, mon_turnip: 0.44, mon_treant: 0.95 };
const D = Math.PI / 180, SIDES = [['L', 1], ['R', -1]];

// One paw's way round, u = 0..1: forward high (it breaks the surface just before the catch), back low and wide.
const round = (u, [x, y, z], ax, ay, az, sx) => [sx * (x + ax * Math.max(0, wave(u, 0.5))), y + ay * wave(u, -0.09), z - az * wave(u, 0.25)];
const fold = (u, out, back) => { const b = (out + back) / 2 - (out - back) / 2 * wave(u, 0.25); return [0, -Math.cos(b * D), Math.sin(b * D)]; };      // the shank: folded back while it comes forward, straight for the pull

// Dog paddle: the four legs in a trot, the head carried clear of the water.
//   front / hind: { at: [x, y, z] middle of the paw's way, r: [out, up, along], paw: rest point under the last joint, out / back: degrees of the last bone }
function paddle(P, t, o) {
  for (const [s, sx] of SIDES) for (const [f, leg, bend, late] of [['F', o.front, [sx * 0.35, -0.2, -1], 0], ['B', o.hind, [sx * 0.3, 0.1, 1], 0.5]]) {
    const u = (t + late + (sx > 0 ? 0 : 0.5)) % 1, b = 'leg' + f + s, last = b + '3';
    P.reach(b, b + '2', last, round(u, leg.at, ...leg.r, sx), bend);
    const d = fold(u, leg.out, leg.back); d[0] = sx * 0.12;
    if (P.id.has(b + '4')) { P.aim(last, b + '4', d); P.turn(b + '4', 'x', leg.hoof * (0.5 + 0.5 * wave(u, 0.6))); }
    else P.aim(last, [sx * leg.paw[0], leg.paw[1], leg.paw[2]], d);
  }
}
// a tail that lies on the water and steers: each joint later than the one before it
const trail = (P, t, bones, lift, swing, lag, k = 1) => bones.forEach((b, i) => { P.turn(b, 'x', lift[i] ?? 0); P.turn(b, 'y', swing[i] * wave(k * t, -lag * i)); });

function log(P, t, up = 0) {          // up: 0 lying .. 1 reared, face to the front
  const w = wave(t), w2 = wave(2 * t), lie = 1 - up;
  P.move('body', 0, 0.02 + 0.04 * wave(2 * t, 0.15) - 0.1 * up, -1.05 * lie - 0.35 * up).turn('body', 'y', 112 * lie + 9 * w).turn('body', 'x', 76 * lie + 26 * up + 2 * w2).turn('trunk', 'z', 5 * w);
  P.aim('crown', [0, 3.2, -0.1], [0.05 * w, 0.42 + 0.05 * wave(2 * t, -0.1) + 0.6 * up, 0.9]).turn('jaw', 'x', 8 * w2);
  for (const [b, i] of [['brL', 0], ['brR', 1], ['brB', 2]]) P.turn(b, 'z', 6 * wave(t, i * 0.3)).turn(b, 'x', 5 * wave(2 * t, i * 0.2));
  for (const [b, x] of [['appA', 0.56], ['appB', -0.62]]) { const r = P.rest(b); P.aim(b, [r[0], r[1] - 0.2, r[2]], [0.25 * w, -1, 0.15 * w2]); }      // fruit hangs
  const a = 2 * Math.PI * t, z = -Math.cos(a), y = Math.sin(a), f = a - 0.55, L = [0.88, 1.56, 0.02], tip = s => [s * 1.0, 1.05, 0.12];
  P.aim('armL', L, [0.5 + 0.15 * y, 0.16 + 0.75 * y, 0.15 + 0.9 * z]).aim('foreL', tip(1), [0.25, 0.05 + 0.6 * Math.sin(f), 0.25 - 0.9 * Math.cos(f)]);      // the upper arm goes round
  P.aim('armR', 'foreR', [-0.35 - 0.12 * w, -0.02, 1]).aim('foreR', tip(-1), [0.12 + 0.3 * wave(t, 0.1), 0.10 + 0.08 * w2, 1]);                                 // the lower one reaches and sculls
  for (const [s, sx] of SIDES) { const k = wave(2 * t, sx > 0 ? 0 : 0.5), j = wave(2 * t, (sx > 0 ? 0 : 0.5) - 0.1); P.aim('leg' + s, 'shin' + s, [0.12 * sx, 0.16 + 0.22 * k - 1.1 * up, -1]).aim('shin' + s, 'foot' + s, [0.08 * sx, 0.14 + 0.42 * j - 0.9 * up, -1]).turn('foot' + s, 'x', 50); }
}

export const CLIPS = {
  mon_wolf: { seconds: 0.8, pose(P, t) {
    const w = wave(t), w2 = wave(2 * t, 0.1);
    P.move('body', 0, 0.02 * w2, 0).turn('body', 'x', -9 + 1.5 * w2).turn('body', 'z', 3 * w).turn('body', 'y', 2.5 * w);
    P.turn('chest', 'y', -3 * w).turn('neck', 'x', -26).turn('neck', 'z', -3 * w).turn('head', 'x', 28 - 3 * w2).turn('jaw', 'x', 5 + 4 * w2).turn('earL', 'x', -16).turn('earR', 'x', -16);
    P.turn('saus1', 'x', -30).turn('saus2', 'x', -30 + 10 * w2);
    paddle(P, t, { front: { at: [0.25, 0.60, 0.47], r: [0.05, 0.19, 0.17], paw: [0.15, 0.02, 0.25], out: 65, back: -50 }, hind: { at: [0.17, 0.36, -0.58], r: [0.04, 0.09, 0.13], paw: [0.15, 0.03, -0.36], out: 0, back: -95 } });
    trail(P, t, ['tail1', 'tail2', 'tail3'], [14, 6, -10], [9, 14, 18], 0.14);
  } },
  mon_boar: { seconds: 0.9, pose(P, t) {
    const w = wave(t), w2 = wave(2 * t, 0.1);
    P.move('body', 0, 0.022 * w2, 0).turn('body', 'x', -11 + 1.5 * w2).turn('body', 'z', 4 * w).turn('chest', 'y', -3 * w);
    P.turn('head', 'x', -16 - 3 * w2).turn('head', 'z', -3 * w).turn('earL', 'z', 14 + 8 * w2).turn('earR', 'z', -14 - 8 * w2);
    paddle(P, t, { front: { at: [0.36, 0.60, 0.47], r: [0.06, 0.20, 0.16], paw: [0.20, 0.0, 0.20], out: 70, back: -45 }, hind: { at: [0.25, 0.36, -0.68], r: [0.04, 0.08, 0.11], paw: [0.20, 0.0, -0.45], out: 0, back: -95 } });
    trail(P, t, ['tail', 'tail2'], [-28, -20], [16, 26], 0.2, 2);
  } },
  mon_rat: { seconds: 0.8, pose(P, t) {          // flat out, nose up, the sack kept dry, a long tail that does half the work
    const w = wave(t), w2 = wave(2 * t, 0.1);
    P.move('body', 0, 0.015 * w2, 0).turn('body', 'x', -8 + 1.5 * w2).turn('body', 'z', 4 * w).turn('body', 'y', 4 * w).turn('chest', 'y', -6 * w);
    P.turn('head', 'x', -10 - 2 * w2).turn('earL', 'x', -22 + 5 * w2).turn('earR', 'x', -22 + 5 * w2).turn('sack', 'z', -7 * w).turn('sack', 'x', 4 * w2);
    paddle(P, t, { front: { at: [0.25, 0.34, 0.34], r: [0.05, 0.10, 0.11], paw: [0.15, 0.0, 0.24], out: 75, back: -40 }, hind: { at: [0.29, 0.24, -0.40], r: [0.05, 0.10, 0.11], paw: [0.22, 0.0, -0.2], out: 10, back: -90 } });
    trail(P, t, ['tail1', 'tail2', 'tail3', 'tail4'], [44, 8, -24, -18], [12, 24, 32, 34], 0.17);
  } },
  mon_cow: { seconds: 1.6, pose(P, t) {          // in no hurry: chin on the water, the bell under it, the daisy dry
    const w = wave(t), w2 = wave(2 * t, 0.12);
    P.move('body', 0, 0.03 * w2, 0).turn('body', 'x', -5 + w2).turn('body', 'z', 2.5 * w).turn('chest', 'y', -1.5 * w);
    P.turn('neck', 'x', -4 - 2 * w2).turn('neck2', 'x', 4).turn('head', 'x', -13 + 3 * w2).turn('head', 'z', 3 * wave(t, 0.3)).turn('jaw', 'y', 5 * wave(2 * t)).turn('earL', 'z', 10 * wave(t, 0.1)).turn('earR', 'z', 10 * wave(t, 0.4)).turn('collar', 'x', -20).turn('bell', 'x', 14 * w2);
    const lid = smooth(0.42, 0.5, t) * (1 - smooth(0.56, 0.64, t)); P.turn('lidL', 'x', 60 * lid).turn('lidR', 'x', 60 * lid);
    paddle(P, t, { front: { at: [0.36, 0.96, 0.78], r: [0.07, 0.24, 0.18], out: 70, back: -45, hoof: 40 }, hind: { at: [0.27, 0.60, -0.86], r: [0.04, 0.10, 0.14], out: 0, back: -80, hoof: 30 } });
    trail(P, t, ['tail1', 'tail2', 'tail3', 'tail4'], [38, 32, 14, 4], [10, 16, 20, 24], 0.15);
  } },
  mon_sheep: { seconds: 1.4, pose(P, t) {          // all that wool: it floats like a loaf and paddles underneath
    const w = wave(t), w2 = wave(2 * t, 0.1), b = 1 + 0.035 * w2;
    P.move('body', 0, 0.028 * w2, 0).turn('body', 'z', 6 * w).turn('body', 'x', -5 + 2 * wave(2 * t, 0.3)).turn('neck', 'x', -12 - 4 * w2).turn('head', 'x', 4 + 3 * w2).turn('head', 'z', -5 * w).turn('jaw', 'x', 5 + 5 * w2);
    P.turn('earL', 'z', 12 * w2).turn('earR', 'z', -12 * w2).turn('tag', 'x', 12 * w).size('woolL', 1.02 * b, 2 - b, b).size('woolR', 1.02 * b, 2 - b, b).size('woolF', b, b, b);
    paddle(P, t, { front: { at: [0.25, 0.31, 0.36], r: [0.05, 0.11, 0.09], out: 45, back: -55, hoof: 35 }, hind: { at: [0.17, 0.26, -0.40], r: [0.03, 0.06, 0.08], out: 0, back: -80, hoof: 30 } });
    P.turn('tail', 'y', 26 * wave(3 * t)); P.turn('end', 'z', -30).turn('end2', 'y', 25 * w);
  } },
  // Legs flat out on the water like oars: both sides pull together, the pairs one after the other from the back.
  mon_spider: { seconds: 1.0, pose(P, t) {
    const L = LINE.mon_spider, pull = wave(t, 0.05);
    P.move('body', 0, 0.02 * wave(t, 0.3), 0.045 * wave(t, 0.62)).turn('body', 'x', -4 - 3 * pull).turn('abd', 'x', 4 + 4 * wave(t, 0.8)).turn('abd', 'y', 4 * wave(t, 0.4)).turn('fangL', 'z', 8 * wave(2 * t)).turn('fangR', 'z', -8 * wave(2 * t));
    for (const [s, sx] of SIDES) for (let i = 0; i < 4; i++) {
      const u = (t + 0.10 * (3 - i) * 0.9) % 1, b = `leg${s}${i}`, foot = P.rest(b + '3'), az = [34, 64, 104, 142][i] - [14, 24, 24, 16][i] * -wave(u, 0.25), far = [0.66, 0.74, 0.74, 0.68][i], up = Math.max(0, wave(u, -0.02)), lie = [0.06, 0.02, 0.02, 0.04][i];
      const dir = [sx * Math.sin(az * D), 0, Math.cos(az * D)], h = L + lie + 0.17 * up - 0.05 * Math.max(0, -wave(u, -0.02)), knee = L + 0.17 + 0.10 * up;
      P.aim(b, b + '2', [dir[0] * 0.38, knee - P.at(b)[1], dir[2] * 0.38]);
      const k = P.at(b + '2'), hip = P.at(b), a = [hip[0] + dir[0] * far, h, hip[2] + dir[2] * far];
      P.aim(b + '2', b + '3', [a[0] - k[0], a[1] - k[1], a[2] - k[2]]);
      P.aim(b + '3', [foot[0] * 1.08, 0.01, foot[2] * 1.08], [dir[0], -0.14 + 0.35 * up, dir[2]]);
    }
  } },
  // Side on, as crabs go: the legs of one side draw the water in, those of the other shove it away, and the hindmost pair sculls.
  mon_crab: { seconds: 0.9, pose(P, t) {
    const w = wave(t), L = LINE.mon_crab;
    P.move('body', 0.05 * wave(t, 0.1), 0.025 * wave(2 * t, 0.2), 0).turn('body', 'z', 7 + 5 * w).turn('body', 'y', -14 + 4 * wave(t, 0.2)).turn('body', 'x', -5);
    P.turn('armL', 'z', 10 + 5 * w).turn('armL', 'x', -14).turn('handL', 'x', -10 + 6 * wave(t, 0.3)).turn('armR', 'z', -24 + 6 * w).turn('armR', 'y', -18 + 12 * wave(t, 0.25)).turn('pincerR', 'x', -14 - 14 * wave(2 * t)).turn('tag', 'x', 20 * wave(t, 0.4)).turn('eyeL', 'z', 9 * w).turn('eyeR', 'z', 9 * w);
    for (const [s, sx] of SIDES) for (let i = 0; i < 3; i++) {
      const b = `leg${s}${i}`, foot = P.rest(b + '3'), base = P.at(b), back = i === 2, u = (t + i * 0.13 + (sx > 0 ? 0 : 0.5)) % 1, az = [82, 112, 150][i], up = wave(u, -0.02), io = wave(u, 0.25);
      let far = 0.44 - 0.09 * io * 1, h = L + 0.03 + (up > 0 ? 0.20 : 0.06) * up, a = az * D;
      if (back) { a += 24 * D * wave(2 * u); far = 0.44; h = L + 0.12 + 0.08 * wave(2 * u, 0.25); }          // the paddles: a figure of eight over the stern
      const dir = [sx * Math.sin(a), 0, Math.cos(a)];
      P.reach(b, b + '2', b + '3', [base[0] + dir[0] * far, h, base[2] + dir[2] * far], [dir[0] * 0.2, 1, dir[2] * 0.2]);
      P.aim(b + '3', [foot[0] * 1.06, 0.0, foot[2] * 1.06 - 0.01], [dir[0], back ? 0.25 * wave(2 * u) : -0.75 + 0.6 * Math.max(0, up), dir[2]]);
      if (back) P.turn(b + '3', dir, 55 * wave(2 * u, 0.1));
    }
  } },
  // Uncoiled: the head and its lantern go first, the back comes after in humps.
  mon_eel: { seconds: 1.2, pose(P, t) {
    const chain = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'up1'], step = [0.45, 0.48, 0.48, 0.44, 0.42, 0.34], at = [], way = [0]; for (const s of step) way.push(way.at(-1) + s);
    const end = way.at(-1);
    chain.forEach((b, i) => { const d = end - way[i], k = smooth(-0.3, 1.4, d), z = -0.05 - 0.92 * d; at.push([0.27 * k * wave(t, 0.55 * -d + 0.1), 0.21 + 0.085 * wave(t, 0.62 * -d + 0.3) - 0.05 * smooth(1.4, 2.6, d), z]); });
    chain.forEach((b, i) => { const r = P.rest(b); P.move(b, at[i][0] - r[0], at[i][1] - r[1], at[i][2] - r[2]); });
    chain.forEach((b, i) => { if (i > 5) return; const a = P.rest(b), c = P.rest(chain[i + 1]), d = [0, 1, 2].map(k => at[i + 1][k] - at[i][k]); P.turn(b, 'y', (Math.atan2(d[0], d[2]) - Math.atan2(c[0] - a[0], c[2] - a[2])) / D).aim(b, chain[i + 1], d); });      // round first, so that the fin stays on top
    const s = wave(t, 0.1), n = wave(t, 0.35);
    P.aim('up1', 'up2', [0.10 * s, 0.42, 0.9]).aim('up2', 'up3', [-0.10 * s, 0.86 + 0.05 * n, 0.5]).aim('up3', 'neck', [-0.12 * s, 0.9, 0.42 + 0.06 * n]).aim('neck', 'head', [0.04 * s, 0.22, 1]);
    P.turn('head', 'x', 3 * n).turn('head', 'y', -5 * s).turn('jaw', 'x', 5 + 5 * n).turn('lure1', 'x', -8 * n).turn('lure2', 'z', 12 * s).turn('lamp', 'z', -20 * s).turn('lamp', 'x', 10 * n);
  } },
  // Draws itself up tall, then spreads and shoots along: a jellyfish with eyes. The shopping sloshes.
  mon_slime: { seconds: 1.3, pose(P, t) {
    const L = LINE.mon_slime, q = wave(t) + 0.28 * wave(2 * t, 0.2), l = wave(t, -0.13), m = wave(t, -0.25), sy = 1 + 0.17 * q, sx = 1 - 0.11 * q;
    P.size('body', sx, sy, sx * 1.03).move('body', 0, L * (1 - sy) + 0.05 * wave(t, 0.1), 0.05 * wave(t, 0.7)).turn('body', 'x', 5 * l).turn('body', 'z', 3.5 * wave(t, 0.4));
    P.turn('mid', 'x', 5 * m).size('mid', 1 - 0.05 * l, 1 + 0.06 * l, 1 - 0.05 * l).turn('top', 'x', 7 * m).turn('top', 'z', -5 * wave(t, 0.2)).move('top', 0, 0.02 * m, 0.03 * m).size('jaw', 1 + 0.12 * l, 1 + 0.35 * Math.max(0, m), 1);
    ['milk', 'egg', 'carrot', 'tin', 'fish'].forEach((b, i) => { const a = wave(t, i * 0.21), c = wave(t, i * 0.21 + 0.25); P.move(b, 0.03 * a, 0.025 * c, 0.035 * c).turn(b, 'z', 16 * a).turn(b, 'x', 14 * c); });
  } },
  // Bobs like the last one in the barrel, windmills its arms and kicks up behind.
  mon_turnip: { seconds: 1.0, pose(P, t) {
    const w = wave(t), w2 = wave(2 * t, 0.15);
    P.move('body', 0, 0.045 * w2, -0.02).turn('body', 'x', -9 + 4 * wave(2 * t, 0.4)).turn('body', 'z', 11 * w).turn('body', 'y', -8 * w).turn('jaw', 'x', -4 * w2).turn('band', 'z', -8 * wave(t, -0.1)).turn('tag', 'x', 18 * w);
    for (const [l, k] of [['A', 1], ['B', 1.2], ['C', 1.2]]) P.turn('leaf' + l, 'x', -8 + 6 * k * wave(2 * t, -0.1)).turn('leaf' + l, 'z', -7 * k * wave(t, -0.12)).turn('leaf' + l + '2', 'x', -8 + 10 * wave(2 * t, -0.2)).turn('leaf' + l + '2', 'z', -10 * wave(t, -0.2));
    for (const [s, sx] of SIDES) {
      const u = t + (sx > 0 ? 0 : 0.5), a = 2 * Math.PI * u, z = Math.cos(a), y = Math.sin(a);                              // round and round: up over the top, down in front, back through the water
      P.aim('arm' + s, 'fore' + s, [sx * 0.75, 0.05 + 0.85 * y, 0.12 + 0.8 * -z]); P.aim('fore' + s, [sx * 0.76, 0.36, 0.13], [sx * 0.35, 0.1 + 0.8 * Math.sin(a - 0.5), 0.15 - 0.85 * Math.cos(a - 0.5)]);
      const k = wave(2 * t, sx > 0 ? 0 : 0.5); P.aim('leg' + s, 'shin' + s, [sx * 0.35, -0.35 + 0.25 * k, -0.9]).aim('shin' + s, 'foot' + s, [sx * 0.15, 0.10 + 0.45 * k, -0.9]).turn('foot' + s, 'x', 35 - 20 * k);
    }
  } },
  // Timber floats. It lies along the water on its side, face up out of it, one arm out ahead, the other pulling, and kicks up a wash.
  mon_treant: { seconds: 1.6, pose(P, t) { log(P, t); } },
};

// Blows struck afloat, for those whose land blow would go under or was made standing (js/monanim.js plays 'swim_attack' for them, and
// no land flinch). The same beats as on land: drawn back at a quarter, landed by a third, then back into the stroke.
const beat = t => { const w = smooth(0, 0.17, t) * (1 - smooth(0.23, 0.31, t)), k = smooth(0.24, 0.35, t) * (1 - smooth(0.5, 1, t)); return [w, k]; };
CLIPS.mon_eel.also = [{ name: 'swim_attack', seconds: 0.62, keys: 21, pose(P, t) {          // up out of the water, then the whole neck goes over and shuts on it
  const [w, k] = beat(t); CLIPS.mon_eel.pose(P, t);
  P.move('body', 0, 0.05 * w, -0.16 * w + 0.34 * k).turn('up1', 'x', -20 * w + 22 * k).turn('up2', 'x', -26 * w + 22 * k).turn('up3', 'x', -18 * w + 10 * k).turn('neck', 'x', 26 * w - 24 * k).turn('head', 'x', 8 * w - 22 * k);
  P.turn('jaw', 'x', 40 * w + 30 * smooth(0.2, 0.28, t) * (1 - smooth(0.31, 0.37, t))).turn('lure1', 'x', 26 * w - 34 * k);
} }];
CLIPS.mon_treant.also = [{ name: 'swim_attack', seconds: 0.7, keys: 21, pose(P, t) {        // the log rears up face on and brings both arms down flat on the water
  const [w, k] = beat(t), up = smooth(0, 0.2, t) * (1 - smooth(0.6, 1, t)); log(P, t, up); P.turn('body', 'x', -20 * w + 26 * k).turn('jaw', 'x', 16 * k);
  for (const [s, sx] of SIDES) {
    P.aim('arm' + s, 'fore' + s, [sx * 0.55, 1, 0.1], w).aim('fore' + s, [sx * 1.0, 1.05, 0.12], [sx * 0.1, 1, 0.3], w);
    P.aim('arm' + s, 'fore' + s, [sx * 0.42, -0.25, 1], k).aim('fore' + s, [sx * 1.0, 1.05, 0.12], [sx * 0.02, -0.3, 1], k);
  }
} }];

// The paddlers heave their front half out of the water and come down on it. bite: [bone, wind-up, blow] degrees; high, far: metres
const lunge = (name, { rear = 13, high = 0.12, far = 0.24, bite, jaw = 34, seconds = 0.62 }) => { CLIPS[name].also = [{ name: 'swim_attack', seconds, keys: 19, pose(P, t) {
  const [w, k] = beat(t); CLIPS[name].pose(P, t); P.move('body', 0, high * (w + 0.6 * k), far * (k - 0.35 * w)).turn('body', 'x', -rear * w - 0.2 * rear * k);
  for (const [b, u, d] of bite) P.turn(b, 'x', u * w + d * k);
  if (jaw) P.turn('jaw', 'x', jaw * Math.max(w, smooth(0.15, 0.26, t) * (1 - smooth(0.31, 0.36, t))));
} }]; };
lunge('mon_wolf', { bite: [['neck', -8, 14], ['head', 4, 4]], jaw: 38 });
lunge('mon_boar', { bite: [['head', 20, -24]], jaw: 14, far: 0.30 });          // tusks: down first, then up and through
lunge('mon_rat', { bite: [['head', -12, 14]], high: 0.08, far: 0.18 });
lunge('mon_cow', { bite: [['neck', -8, 10], ['neck2', -6, 12], ['head', 10, 14]], jaw: 0, high: 0.16, rear: 9, seconds: 0.7 });
lunge('mon_sheep', { bite: [['neck', -14, 16], ['head', 0, 14]], jaw: 0, high: 0.09, far: 0.22, seconds: 0.6 });

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const only = process.argv[2]?.split(',');
  for (const [model, c] of Object.entries(CLIPS)) if (!only || only.includes(model)) { const r = addClips(model, [{ name: 'swim', keys: 17, ...c }, ...(c.also || [])]); console.log(`OK ${model}: ${r.clips.join(', ')}, ${(r.bytes / 1024).toFixed(1)} KB more`); }
}
