import { catchBalance } from './footwork.js';
import { react } from './reaction.js';
import { stressBone } from './bones.js';
import { jointPose } from './pose.js';
import { disableArm, heldHand, loseArm } from './hands.js';
import { blade, groundPose, makeRound, neutral, STEP, tick } from './arena.js';

export const maxFrames = 540,
  tail = 90;
const idle = neutral();
export function makeYard(weapon = 0, armor = 1, myArmor = 1, drill = '') {
  const g = makeRound(1, false, weapon);
  g.practice = true;
  g.p[0].z = -0.58;
  g.p[0].armor = myArmor;
  Object.assign(g.p[1], { z: 0.58, left: -1, right: -1, armor });
  g.loot = [
    { w: 0, x: -0.64, z: -0.7 },
    { w: 1, x: 0, z: -1.33 },
    { w: 2, x: 0.68, z: -0.71 }
  ];
  // Start each take at the same rested motor pose.
  for (let i = 0; i < 75; i++) tick(g, [idle, idle]);
  g.time = 0;
  g.event = null;
  g.serial = 0;
  const p = g.p[0];
  if (drill === 'lostL' || drill === 'lostR') {
    const side = drill.at(-1);
    const frame = jointPose(p, blade(p), groundPose(p), g.p[1], blade(p, 'L'));
    if (side === 'R') {
      p.left = p.right;
      p.right = -1;
    }
    loseArm(g, 0, side, frame['UpperArm' + side], [side === 'L' ? 1 : -1, 0.2, 0.22]);
  } else if (drill === 'ForearmL' || drill === 'ShinR') {
    stressBone(p, { segment: drill, direction: [0, 0, -1] }, 11, false);
    if (drill === 'ForearmL') disableArm(g, 0, 'L');
  } else if (drill === 'lungs') p.organs[1] = 85;
  return g;
}
// A controlled shove uses the ordinary recovery path and leaves health,
// inventory, the dummy and any recorded take intact.
export function balanceDrill(g, fall) {
  const p = g.p[0];
  if (!g.practice || p.height || p.catchTime || p.recovery) return false;
  const s = Math.sin(p.face),
    c = Math.cos(p.face);
  const x = 0.6 * c - 0.8 * s,
    z = -0.6 * s - 0.8 * c;
  p.balance = fall ? 7 : 29;
  p.vx = x * 1.7;
  p.vz = z * 1.7;
  react(p, { direction: [x, 0, z], region: 1 }, 8);
  catchBalance(p, 8);
  return true;
}

export function frameInput(clip, index) {
  if (index < clip.length) return clip[index];
  const last = clip.at(-1);
  return {
    ...idle,
    yaw: last.yaw,
    pitch: last.pitch,
    offYaw: last.offYaw,
    offPitch: last.offPitch,
    short: last.short,
    guard: last.guard,
    leftId: last.leftId,
    rightId: last.rightId,
    swapId: last.swapId,
    jumpId: last.jumpId
  };
}
export function stepYard(g, input) {
  const serial = g.serial;
  tick(g, [input, idle], STEP);
  if (g.event?.type === 'hit' && serial !== g.serial) {
    g.marker = g.event;
    g.hitAt = g.time;
  }
}
export function yardSample(g) {
  const p = g.p[0],
    side = p.offhand ? 'L' : heldHand(p);
  return { tip: blade(p, side)[1], id: side + (side === 'L' ? p.left : p.right) };
}
export function measureTake(clip, weapon, armor, capture, myArmor = 1, drill = '') {
  const world = makeYard(weapon, armor, myArmor, drill),
    pose = () => blade(world.p[0]);
  capture?.(world);
  let prior = pose(),
    lastInput = idle,
    firstMotion = null,
    onset = null,
    reversal = null,
    reversed = null,
    lastMove = null;
  let priorDirection = null,
    reverseDirection = null,
    still = 0,
    settle = null,
    firstHit = null;
  for (let index = 0; index < clip.length + tail; index++) {
    const input = frameInput(clip, index),
      dx = input.yaw - lastInput.yaw,
      dy = input.pitch - lastInput.pitch;
    if (Math.hypot(dx, dy) > 0.0001) {
      lastMove = index;
      still = 0;
      settle = null;
      if (onset === null) onset = index;
      const norm = Math.hypot(dx, dy),
        direction = [dx / norm, dy / norm];
      if (
        priorDirection &&
        reversal === null &&
        direction[0] * priorDirection[0] + direction[1] * priorDirection[1] < -0.5
      ) {
        reversal = index;
        reverseDirection = direction;
      }
      priorDirection = direction;
    }
    const p = world.p[0],
      oldYaw = p.yaw + p.torso,
      oldPitch = p.pitch,
      serial = world.serial;
    stepYard(world, input);
    capture?.(world);
    const next = pose();
    const speed = (a, b) => Math.hypot(...a.map((v, k) => v - b[k])) / STEP;
    if (onset !== null && firstMotion === null && speed(next[0], prior[0]) > 0.045) firstMotion = index;
    if (
      reverseDirection &&
      reversed === null &&
      (p.yaw + p.torso - oldYaw) * reverseDirection[0] + (p.pitch - oldPitch) * reverseDirection[1] >
        0.12 * STEP
    )
      reversed = index;
    if (lastMove !== null && index > lastMove) {
      still = speed(next[1], prior[1]) < 0.09 ? still + 1 : 0;
      if (still === 5 && settle === null) settle = index - 4;
      if (!still) settle = null;
    }
    if (firstHit === null && serial !== world.serial && world.event?.type === 'hit') firstHit = index + 1;
    lastInput = input;
    prior = next;
  }
  const ms = (end, start) =>
    end === null || start === null ? null : Math.round((end - start + 1) * STEP * 1000);
  return {
    start: ms(firstMotion, onset),
    reverse: ms(reversed, reversal),
    settle: ms(settle, lastMove),
    firstHit
  };
}
