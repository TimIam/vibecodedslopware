import { injuryState, stepBleed, markCut } from './injuries.js';
import { stepFlex, bothUsable, usable, fractured, broken } from './bones.js';
import { heldArm, refreshGrips, restrainedAim } from './grabs.js';
import { deflect } from './deflect.js';
import { react, stepReaction } from './reaction.js';
import {
  brakingTime,
  catchBalance,
  footing,
  load,
  RECOVERY,
  RISE,
  ROLL_WINDOW,
  stepBalance,
  stepRoll
} from './footwork.js';
import { driveArm } from './motors.js';
import { applyWound, bodyContact, weaponContact, touchingBody } from './contact.js';
import { disableArm, handState, heldHand, loseArm, nearestLoot, updateHands } from './hands.js';
import { jointPose, reachableGrip, supportDistance } from './pose.js';
// Fixed-step rules shared by the solo run and the duel host. Units are metres and seconds.
export const STEP = 1 / 90;
export const weapons = [
  { name: 'Arming sword', mesh: 'sword', reach: 1.0, spring: 60, impact: 1.0 },
  { name: 'Flanged mace', mesh: 'mace', reach: 0.79, spring: 45, impact: 1.28 },
  { name: 'Poleaxe', mesh: 'poleaxe', reach: 1.38, spring: 33, impact: 1.18 }
];
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const neutral = () => ({
  fwd: 0,
  side: 0,
  yaw: -0.65,
  pitch: 0.53,
  guard: false,
  paired: false,
  short: false,
  leftId: 0,
  rightId: 0,
  swapId: 0,
  offhand: false,
  offYaw: 0.54,
  offPitch: 0.56,
  thrust: false,
  run: false,
  crouch: false,
  jumpId: 0,
  jumpPower: 0
});
export const ranks = ['The Lamplighter', 'The Toll Keeper', 'The Iron Bailiff'];
function fighter(i, weapon) {
  return {
    x: 0,
    z: i ? 1.75 : -1.75,
    face: i ? Math.PI : 0,
    vx: 0,
    vz: 0,
    yaw: -0.65,
    pitch: 0.53,
    wy: 0,
    wp: 0,
    ...handState(weapon),
    ...injuryState(),
    weapon,
    wounds: [0, 0, 0, 0, 0, 0],
    armor: 1,
    offhand: false,
    offYaw: 0.36,
    offPitch: 0.56,
    offTorso: 0.18,
    offWY: 0,
    offWP: 0,
    offTorsoSpeed: 0,
    hp: 100,
    balance: 100,
    stun: 0,
    recoil: 0,
    reaction: null,
    paired: false,
    guard: false,
    short: false,
    cooldown: 0,
    walk: 0,
    down: 0,
    recovery: 0,
    rollSide: 1,
    rollIntent: 0,
    catchTime: 0,
    catchFoot: 1,
    catchX: 0,
    catchZ: 0,
    torso: 0,
    torsoSpeed: 0,
    thrustLatch: false,
    thrustTime: 0,
    extension: 0,
    height: 0,
    vy: 0,
    landing: 0,
    bend: 0,
    running: false,
    jumpId: 0,
    fatigue: 0,
    exhausted: false,
    bind: 0
  };
}
export function makeRound(round = 1, solo = true, loadout = 0) {
  const tier = Math.min(2, Math.floor((round - 1) / 2));
  const game = {
    round,
    solo,
    time: 0,
    winner: -1,
    event: null,
    serial: 0,
    scouting: solo,
    p: [fighter(0, loadout), fighter(1, solo ? tier : 0)],
    loot: [
      { x: -0.95, z: -1.9, w: solo && round < 3 ? 1 : 2 },
      { x: 0.95, z: 1.9, w: 1 }
    ],
    clashDelay: 0
  };
  if (solo) {
    game.p[0].z = -3.9;
    game.p[1].z = 3.5;
    game.p[1].armor = tier;
    game.loot = [
      { x: -1.2, z: -3.1, w: tier > 0 ? 2 : 1 },
      { x: 1.2, z: -3.1, w: 0 }
    ];
  }
  return game;
}
// The reference take shows a fall onto the back, a side roll, then a low rise.
export { RECOVERY };
function ease(t) {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}
export function groundPose(p) {
  const t = RECOVERY - p.recovery;
  const fall = ease(t / 0.48);
  const low = fall * (1 - ease((t - 1.22) / 1.63));
  const back = fall * (1 - ease((t - 1.05) / 1.04));
  const side = ease((t - ROLL_WINDOW) / 0.72) * (1 - ease((t - 1.72) / 0.92)) * p.rollSide;
  const tuck = ease((t - 0.22) / 0.56) * (1 - ease((t - 1.48) / 0.94));
  const post = ease((t - 0.96) / 0.42) * (1 - ease((t - 1.69) / 0.66));
  return { low, back, side, tuck, post };
}
export function blade(p, side = heldHand(p)) {
  const pose = groundPose(p),
    primary = heldHand(p) === side;
  const weapon = side === 'L' ? p.left : p.right;
  const sign = side === 'L' ? 1 : -1;
  const yaw = primary ? p.yaw : p.offYaw;
  const elevation = primary ? p.pitch : p.offPitch;
  const angle = p.face + (primary ? p.torso : p.offTorso);
  const s = Math.sin(angle),
    c = Math.cos(angle);
  const empty = p.left < 0 && p.right < 0;
  const reach = weapon >= 0 ? weapons[weapon].reach * (primary && p.short ? 0.71 : 1) : 0.105;
  const gripSide = empty
    ? sign * 0.205 + Math.sin(yaw) * 0.285
    : sign * (primary ? 0.25 : 0.32) + Math.sin(yaw) * 0.23;
  const front = empty ? (p.guard ? 0.235 : 0.37) + 0.11 * Math.cos(yaw) : 0.32 + 0.1 * Math.cos(yaw);
  const elapsed = 0.55 - p.thrustTime;
  const gather = primary ? ease(elapsed / 0.085) * (1 - ease((elapsed - 0.2) / 0.106)) : 0;
  const gripFront = front + p.extension * 0.16 - pose.back * 0.35 - gather * 0.598;
  const a = angle + yaw,
    pitch = elevation * (1 - pose.low) + 0.1 * pose.low;
  const direction = [Math.sin(a) * Math.cos(pitch), Math.sin(pitch), Math.cos(a) * Math.cos(pitch)];
  const support = primary && !pose.low ? supportDistance(p, reach) : 0;
  const h = reachableGrip(
    p,
    side,
    [
      p.x + c * gripSide + s * gripFront,
      1.13 +
        p.height -
        p.bend * 0.24 * (1 - pose.low) +
        0.15 * Math.sin(elevation) +
        0.09 * p.extension -
        0.84 * pose.low -
        (empty ? -0.2 - 0.13 * Math.sin(elevation) : primary ? 0 : 0.11),
      p.z - s * gripSide + c * gripFront
    ],
    pose,
    support ? direction.map((n) => n * support) : null
  );
  return [h, h.map((n, i) => n + direction[i] * reach)];
}
function event(g, type, pos, target, details = {}) {
  g.event = { n: ++g.serial, type, pos, target, ...details };
}
export const nearby = (g, p) => nearestLoot(g, p);

export function advance(g, i, input, dt) {
  const p = g.p[i],
    other = g.p[1 - i];
  stepReaction(p, dt);
  const burden = load(p);
  const oldVX = p.vx,
    oldVZ = p.vz;
  if (p.recovery > 0) {
    p.recovery = Math.max(0, p.recovery - dt);
    if (!p.recovery) {
      p.balance = 52;
      p.rollIntent = 0;
    }
  }
  if (p.recovery > RISE) {
    stepRoll(p, input, dt);
    stepFlex(p, dt, 0, 0);
    const radius = Math.hypot(p.x, p.z);
    if (radius > 7.8) {
      p.x *= 7.8 / radius;
      p.z *= 7.8 / radius;
    }
    p.landing = 0;
    p.fatigue = Math.max(0, p.fatigue - dt * 6);
    p.vy -= 9.81 * dt;
    p.height = Math.max(0, p.height + p.vy * dt);
    if (!p.height) p.vy = 0;
    p.recoil = Math.max(0, p.recoil - dt * 3);
    p.cooldown = 0.12;
    p.jumpId = input.jumpId || p.jumpId;
    p.thrustLatch = input.thrust;
    if (p.recovery < 1.1) p.bend += (0.4 - p.bend) * Math.min(1, dt * 8);
    return;
  }
  const angle = Math.atan2(other.x - p.x, other.z - p.z) - p.face;
  p.face += clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -5.8 * dt, 5.8 * dt);
  const s = Math.sin(p.face),
    c = Math.cos(p.face);
  p.stun = Math.max(0, p.stun - dt);
  p.cooldown = Math.max(0, p.cooldown - dt);
  p.recoil = Math.max(0, p.recoil - dt * 3);
  if (!p.recovery) stepBalance(p, dt);
  const regaining = p.catchTime > 0 || p.recovery > 0;
  p.offhand = !!(input.offhand && p.left >= 0 && p.right >= 0 && !p.stun);
  const empty = p.left < 0 && p.right < 0;
  p.guard = input.guard && !p.stun;
  p.paired = !!(empty && bothUsable(p) && input.paired && !p.guard && !p.stun);
  p.short = !!(
    input.short &&
    bothUsable(p) &&
    (p.left >= 0 || p.right >= 0) &&
    (p.left < 0 || p.right < 0) &&
    !p.gripL &&
    !p.gripR
  );
  const grounded = p.height === 0;
  const brokenLegs = Number(fractured(p, 'L', true)) + Number(fractured(p, 'R', true));
  const impaired = brokenLegs > 0 || broken(p, 2);
  p.landing = Math.max(0, p.landing - dt);
  p.bind = Math.max(0, p.bind - dt);
  if (input.jumpId && input.jumpId !== p.jumpId) {
    p.jumpId = input.jumpId;
    if (grounded && !regaining && !impaired && !p.stun && !p.landing && !p.exhausted) {
      p.vy =
        (2.05 + 1.1 * input.jumpPower) *
        (1 - burden * 0.12) *
        (1 - Math.max(p.wounds[4], p.wounds[5]) * 0.004);
      p.fatigue = Math.min(100, p.fatigue + 13 + 5 * burden);
    }
  }
  p.running = Boolean(
    input.run &&
    !impaired &&
    !regaining &&
    grounded &&
    !p.vy &&
    !p.guard &&
    !p.stun &&
    !input.crouch &&
    !p.exhausted &&
    !p.landing &&
    Math.hypot(input.fwd, input.side) > 0.18
  );
  const breath = 1 - p.organs[1] * 0.005 - (broken(p, 1) ? 0.18 : 0);
  p.fatigue = clamp(
    p.fatigue + dt * (p.running ? (16 + burden * 7) / breath : grounded ? -14 * breath : 0),
    0,
    100
  );
  if (p.fatigue >= 99) p.exhausted = true;
  if (p.fatigue < 68) p.exhausted = false;
  const bend = grounded
    ? Math.max(
        input.crouch ? 0.88 : 0,
        p.running ? 0.22 : 0,
        p.recovery ? (0.45 * p.recovery) / RISE : 0,
        p.guard ? 0.2 : 0,
        (p.landing / 0.23) * 0.64
      )
    : 0.22;
  p.bend += (bend - p.bend) * Math.min(1, dt * 15);
  const pace = p.stun ? 0.48 : input.crouch ? 0.86 : p.guard ? 1.35 : p.running ? 4.05 : 1.8;
  const legInjury =
    (Math.max(p.wounds[4], p.wounds[5]) * 0.72 + Math.min(p.wounds[4], p.wounds[5]) * 0.28) / 100;
  const speed =
    pace *
    (1 - p.organs[3] * 0.002) *
    (impaired ? (brokenLegs === 2 ? 0.28 : 0.57) : 1) *
    (1 - 0.56 * legInjury) *
    (1 - burden * (p.running ? 0.19 : 0.12)) *
    (regaining ? 0.62 : 1);
  const magnitude = Math.max(1, Math.hypot(input.fwd, input.side));
  const f = (input.fwd * (input.fwd < 0 ? 0.68 : 1)) / magnitude,
    r = (input.side * 0.8) / magnitude;
  const dx = (s * f - c * r) * speed - p.vx,
    dz = (c * f + s * r) * speed - p.vz;
  // The free foot has to touch down before it can brake a stumble.
  const support = p.landing ? 0.5 : p.catchTime > brakingTime ? 0.33 : 1;
  const acceleration = grounded ? (p.running ? 8.4 : 10.8) * support * (1 - 0.29 * burden) : 1.4;
  const fraction = Math.min(1, (acceleration * dt) / Math.max(0.0001, Math.hypot(dx, dz)));
  p.vx += dx * fraction;
  p.vz += dz * fraction;
  stepFlex(p, dt, (p.vx - oldVX) / dt, (p.vz - oldVZ) / dt);
  if (p.vy || !grounded) {
    p.vy -= 9.81 * dt;
    p.height += p.vy * dt;
    if (p.height <= 0) {
      p.height = 0;
      p.vy = 0;
      p.landing = 0.23;
    }
  }
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  const radius = Math.hypot(p.x, p.z);
  if (radius > 7.8) {
    p.x *= 7.8 / radius;
    p.z *= 7.8 / radius;
  }
  if (grounded) p.walk += Math.hypot(p.vx, p.vz) * dt * (p.running ? 3.9 : 5.4);
  if (input.thrust && !regaining && !p.thrustLatch && !p.stun && !p.guard && grounded && p.thrustTime === 0) {
    p.thrustTime = 0.55;
    p.lastThrust = g.time;
  }
  p.thrustLatch = input.thrust;
  const prior = p.thrustTime;
  p.thrustTime = Math.max(0, p.thrustTime - dt);
  const phase = 0.55 - p.thrustTime;
  // First gather the hand while the springs settle into line. Only then
  // extend and transfer weight. Contact geometry still decides the result.
  const align = ease((phase - 0.025) / 0.064) * (1 - ease((phase - 0.35) / 0.2));
  p.extension = ease((phase - 0.2) / 0.106) * (1 - ease((phase - 0.35) / 0.2));
  if (prior > 0.35 && p.thrustTime <= 0.35 && grounded && !p.guard && !regaining) {
    p.vx += s * 2.1;
    p.vz += c * 2.1;
  }
  const aim = (heldHand(p) === 'R' ? 1 : -1) * 0.17 + clamp(input.yaw + 0.65, -1, 1) * 0.15;
  const targetY = p.guard ? clamp(input.yaw * 1.12, -1.5, 1.5) : input.yaw * (1 - align) + aim * align;
  const targetP = p.guard
    ? clamp(0.46 + input.pitch * 0.78, -0.45, 1.28)
    : input.pitch * (1 - align) + (input.pitch - 0.53) * 0.45 * align;
  const spring =
    (empty ? 76 : weapons[p.weapon].spring) * (p.short ? 1.5 : 1) * (p.stun ? 0.28 : 1) * (p.bind ? 0.24 : 1);
  const armStrength = 1 - p.wounds[heldHand(p) === 'L' ? 2 : 3] * 0.005;
  const hold = restrainedAim(other, p, heldHand(p));
  driveArm(p, hold?.yaw ?? targetY, hold?.pitch ?? targetP, spring * armStrength, dt);
  if ((empty && bothUsable(p)) || (p.left >= 0 && p.right >= 0)) {
    const off = {
      yaw: p.offYaw,
      pitch: p.offPitch,
      torso: p.offTorso,
      wy: p.offWY,
      wp: p.offWP,
      torsoSpeed: p.offTorsoSpeed
    };
    const stiffness = (empty ? 72 : weapons[p.left].spring) * (1 - p.wounds[2] * 0.005) * (p.bind ? 0.24 : 1);
    const offHold = restrainedAim(other, p, 'L');
    const follow = p.paired || (empty && p.guard);
    driveArm(
      off,
      offHold?.yaw ?? (follow ? targetY + 0.16 : (input.offYaw ?? 0.54)),
      offHold?.pitch ?? (follow ? targetP - 0.07 : (input.offPitch ?? 0.56)),
      stiffness,
      dt
    );
    p.offYaw = off.yaw;
    p.offPitch = off.pitch;
    p.offTorso = off.torso;
    p.offWY = off.wy;
    p.offWP = off.wp;
    p.offTorsoSpeed = off.torsoSpeed;
  }
}
// The rival reads visible motion at intervals and commits to each exchange.
// Resetting the round creates new fighters and drops their previous decisions.
const decisions = new WeakMap();
export function bot(g, i = 1) {
  const p = g.p[i],
    other = g.p[1 - i],
    time = g.time,
    tier = g.round;
  const range = Math.hypot(p.x - other.x, p.z - other.z);
  const unarmed = p.right < 0 && p.left < 0;
  const reach = unarmed ? 0.81 : 0.53 + weapons[p.weapon].reach;
  const pickup = unarmed && !p.recovery && !p.gripL && !p.gripR && nearestLoot(g, p, heldHand(p));
  let plan = decisions.get(p);
  if (!plan || time < plan.started) {
    plan = { started: time, ready: time + 0.28, commit: Infinity, end: 0, beat: i, readAt: 0, coverUntil: 0 };
    decisions.set(p, plan);
  }
  if (time >= plan.readAt) {
    plan.readAt = time + 0.24 - 0.024 * tier;
    const sweeping = Math.hypot(other.wy + other.torsoSpeed, other.wp) > 3.1;
    if (
      tier > 1 &&
      !other.recovery &&
      range < weapons[other.weapon].reach + 0.9 &&
      (sweeping || other.extension > 0.25) &&
      time >= plan.end
    ) {
      plan.coverUntil = time + 0.29;
      plan.coverYaw = clamp(-other.yaw * 0.5 + 0.2, -0.8, 0.8);
      plan.coverPitch = clamp(other.pitch - 0.12, -0.58, 0.62);
    }
  }
  const tired = p.balance < 24 || p.exhausted;
  const covering = time < plan.coverUntil;
  if (p.recovery || p.stun || other.recovery) {
    plan.ready = time + 0.32;
    plan.commit = Infinity;
    plan.end = 0;
  }
  if (time >= plan.ready && !covering && !tired && range < reach + 0.22) {
    plan.beat++;
    plan.commit = time + 0.43 - 0.035 * tier + (plan.beat % 3) * 0.066;
    plan.end = plan.commit + 0.33;
    plan.ready = plan.end + 0.61 - 0.065 * tier + (plan.beat % 2) * 0.16;
    plan.close = tier >= 3 && plan.beat % 4 === 2;
    plan.thrust = tier >= 3 && plan.beat % 4 === 0 && range > 1.04;
  }
  const active = time < plan.end;
  const striking = active && time >= plan.commit;
  const close = active && plan.close;
  const wantsGrip = close && range < 0.76 && p.left < 0 && bothUsable(p) && !unarmed;
  const release = p.gripL && !close;
  const approach = range > reach - 0.14;
  const retreat = tired || other.recovery || (!active && range < reach - 0.28);
  const dir = plan.beat % 2 ? 1 : -1;
  const guard = covering || (tier > 1 && !active && !approach);
  const yaw = active ? (striking ? 1 : -1) * dir * 1.35 : -0.43 * dir;
  const pitch = striking ? [0.16, -0.6, 0.35, -0.08][plan.beat % 4] : 0.48;
  return {
    fwd: retreat ? -0.72 : close && !p.gripL ? 0.96 : approach ? 0.9 : striking ? 0.38 : 0,
    side: active ? 0.06 * dir : Math.cos(time * 1.22 + i) * 0.42,
    yaw: covering ? plan.coverYaw : yaw,
    pitch: covering ? plan.coverPitch : pitch,
    guard,
    short: range < 0.99 && !p.gripL,
    run: range > 2.8 && tier > 1 && !retreat,
    crouch: !!pickup,
    leftId:
      (wantsGrip && !p.gripL) || release || (pickup && p.bend > 0.5 && heldHand(p) === 'L')
        ? p.leftId + 1
        : p.leftId,
    rightId: pickup && p.bend > 0.5 && heldHand(p) === 'R' ? p.rightId + 1 : p.rightId,
    thrust: !!(striking && plan.thrust)
  };
}
// A host-private contact latch for each physical hand. Snapshot consumers never
// resolve damage. A weapon must clear the body or start a fresh reversed stroke.
const embedded = new WeakMap();
export function tick(g, input, dt = STEP) {
  g.time += dt;
  if (g.winner >= 0) {
    g.p[1 - g.winner].down += dt;
    return;
  }
  if (!g.practice && !g.scouting)
    for (const [i, p] of g.p.entries()) {
      if (stepBleed(p, dt)) {
        g.winner = 1 - i;
        event(g, 'fall', [p.x, p.height + 1, p.z], i, {
          region: 1,
          kind: 'cut',
          surface: 'cloth',
          bleedOut: true
        });
        return;
      }
    }
  updateHands(g, input, dt);
  if (g.scouting) {
    advance(g, 0, input[0], dt);
    if (Math.hypot(g.p[0].x, g.p[0].z) < 1.22) {
      g.scouting = false;
      g.time = 0;
      event(g, 'summon', [0, 0, 0], 0);
    }
    return;
  }
  const old = g.p.map((p) => ({ ...p }));
  g.p.forEach((_, i) => {
    if (!g.practice || i === 0) advance(g, i, input[i], dt);
  });
  if (g.practice) {
    stepReaction(g.p[1], dt);
    g.p[1].recoil = Math.max(0, g.p[1].recoil - 3 * dt);
  }
  const [a, b] = g.p,
    dx = b.x - a.x,
    dz = b.z - a.z,
    distance = Math.max(0.0001, Math.hypot(dx, dz));
  if (distance < 0.64) {
    const push = (0.64 - distance) * (g.practice ? 1 : 0.5);
    a.x -= (dx / distance) * push;
    a.z -= (dz / distance) * push;
    if (!g.practice) {
      b.x += (dx / distance) * push;
      b.z += (dz / distance) * push;
    }
  }
  refreshGrips(g);
  g.clashDelay = Math.max(0, g.clashDelay - dt);
  // Include both the old and new spacing for fighters crossing the broad phase.
  if (distance > 3.8 && Math.hypot(old[0].x - old[1].x, old[0].z - old[1].z) > 3.8) {
    embedded.delete(a);
    embedded.delete(b);
    return;
  }
  // A new grip changes the weapon's extent discretely. Begin that sweep in
  // the new grip so merely changing stance cannot deal damage.
  for (const [i, p] of g.p.entries()) old[i].short = p.short;
  const hands = ['L', 'R'];
  const oldBlades = old.map((p) => Object.fromEntries(hands.map((side) => [side, blade(p, side)])));
  const blades = g.p.map((p) => Object.fromEntries(hands.map((side) => [side, blade(p, side)])));
  const held = (p, side) => (side === 'L' ? p.left : p.right);
  const speed = (seg, prev) => Math.hypot(...seg[1].map((n, k) => n - prev[1][k])) / dt;
  const geometry = (p, paths, rival) => {
    const primary = heldHand(p);
    return jointPose(p, paths[primary], groundPose(p), rival, paths[primary === 'R' ? 'L' : 'R']);
  };
  const oldPoses = old.map((p, i) => geometry(p, oldBlades[i], old[1 - i]));
  const poses = g.p.map((p, i) => geometry(p, blades[i], g.p[1 - i]));
  // Compare events by time-of-impact: a later weapon crossing cannot
  // retroactively block an earlier body contact in the same physics tick.
  const contacts = [];
  for (let i = 0; i < 2; i++) {
    const p = g.p[i],
      j = 1 - i;
    if (g.practice && i === 1) continue;
    const previous = embedded.get(p) || {};
    for (const side of hands) {
      const was = previous[side];
      const secondary = side !== heldHand(p) && !p.paired;
      const targetYaw = secondary ? input[i].offYaw : input[i].yaw;
      const targetPitch = secondary ? input[i].offPitch : input[i].pitch;
      if (was && Math.hypot(targetYaw - was.yaw, targetPitch - was.pitch) > 0.45) was.redirected = true;
      if (was && was.weapon !== held(p, side)) delete previous[side];
      else if (was && !was.clear && !touchingBody(blades[i][side], poses[j], was.width)) was.clear = true;
      if (!usable(p, side) || p.cooldown || p.guard || p.stun || p.recovery) continue;
      const active = p.offhand ? 'L' : heldHand(p);
      if ((!p.paired && side !== active) || p['grip' + side] || heldArm(g.p[j], side)) continue;
      const weapon = held(p, side);
      // Relative speed is measured on the actual contacting feature, including a moving target.
      const hit = bodyContact(
        oldBlades[i][side],
        blades[i][side],
        oldPoses[j],
        poses[j],
        weapon,
        dt,
        p.short && side === heldHand(p),
        g.p[j].armor
      );
      if (!hit) continue;
      if (previous[side]) {
        const changed = was.redirected;
        const reversed = hit.direction.reduce((sum, n, k) => sum + n * was.direction[k], 0) < -0.2;
        const advanced = Math.hypot(p.x - was.x, p.z - was.z) > 0.42 || p.lastThrust !== was.thrust;
        if (!(was.clear && (changed || advanced)) && !(changed && reversed)) continue;
      }
      contacts.push({ i, side, weapon, hit, targetYaw, targetPitch });
    }
  }
  let clash = null,
    clashSpeed = [0, 0],
    clashSides;
  // During the last part of a rise a deliberate guard can still intercept.
  // Passive ragdoll motion never counts as a clash or an attack.
  if ((!a.recovery || a.guard) && (!b.recovery || b.guard) && !g.practice && distance < 3.3)
    for (const lhs of hands)
      for (const rhs of hands) {
        if (held(a, lhs) < 0 || held(b, rhs) < 0) continue;
        const contact = weaponContact(
          oldBlades[0][lhs],
          blades[0][lhs],
          held(a, lhs),
          a.short && lhs === heldHand(a),
          oldBlades[1][rhs],
          blades[1][rhs],
          held(b, rhs),
          b.short && rhs === heldHand(b)
        );
        if (contact && (!clash || contact.time < clash.time)) {
          clash = contact;
          clashSides = [lhs, rhs];
          clashSpeed = [speed(blades[0][lhs], oldBlades[0][lhs]), speed(blades[1][rhs], oldBlades[1][rhs])];
        }
      }
  const ordered = contacts.sort((a, b) => a.hit.time - b.hit.time);
  const blocked = new Set();
  if (clash) {
    const force = clash.closing / dt;
    const strike = force > 1.25 && !g.clashDelay;
    for (const [i, p] of g.p.entries()) {
      const side = clashSides[i];
      // A contact on the other hand or earlier in this tick still lands.
      if (ordered.some((c) => c.i === i && c.side === side && c.hit.time < clash.time)) continue;
      blocked.add(i);
      const stable = p.guard && !p.height && p.balance > 14;
      const normal = i === 0 ? clash.normal : clash.normal.map((v) => -v);
      deflect(p, old[i], side, normal, clash.time, strike && !stable ? 0.38 : 0.04);
      if (!strike) continue;
      p.bind = stable ? 0.045 : 0.105;
      p.recoil = stable ? 0.12 : 0.39;
      const impulse = Math.min(force, clashSpeed[1 - i]);
      const loss = Math.min(18, impulse * (stable ? 0.75 : 1.35)) * footing(p);
      p.balance = Math.max(0, p.balance - loss);
      if (p.balance < 48 && loss > 4) {
        p.vx += normal[0] * loss * 0.052;
        p.vz += normal[2] * loss * 0.052;
        catchBalance(p, Math.min(3.9, impulse));
      }
    }
    if (strike && blocked.size === 2) {
      g.clashDelay = 0.17;
      event(g, 'clash', clash.pos, -1, { part: clash.part, piece: clash.piece, normal: clash.normal });
    }
  }
  for (const { i, weapon, side, hit: contact, targetYaw, targetPitch } of ordered) {
    const p = g.p[i],
      o = g.p[1 - i];
    if (!usable(p, side) || p.cooldown || p.recovery || p.stun) continue;
    if (blocked.has(i) && clashSides[i] === side) continue;
    const arm = 1 - p.wounds[side === 'L' ? 2 : 3] * 0.0035;
    const momentum = clamp(contact.speed * (weapon >= 0 ? weapons[weapon].impact : 0.7) * arm, 1, 11);
    const support = footing(o);
    const details = applyWound(o, contact, weapon, momentum, support, poses[1 - i]);
    const latch = embedded.get(p) || {};
    latch[side] = {
      weapon,
      width: contact.width,
      direction: contact.direction,
      clear: false,
      x: p.x,
      z: p.z,
      thrust: p.lastThrust,
      yaw: targetYaw,
      pitch: targetPitch
    };
    embedded.set(p, latch);
    if (details.surface === 'plate' && weapon >= 0) {
      deflect(p, old[i], side, contact.normal, contact.time, weapon === 1 ? 0.15 : 0.3);
      p.bind = Math.max(p.bind, weapon === 1 ? 0.07 : 0.105);
      p.recoil = Math.max(p.recoil, 0.25);
    }
    react(o, contact, momentum);
    o.recoil = 0.3;
    p.cooldown = weapon === 2 ? 0.22 : weapon === 1 ? 0.19 : 0.155;
    if (g.practice && i === 0) {
      o.hp = o.balance = 100;
      o.wounds.fill(0);
      Object.assign(o, injuryState());
      event(g, 'hit', contact.pos, 1, details);
      continue;
    }
    if (details.sever) {
      loseArm(g, 1 - i, details.sever, poses[1 - i]['UpperArm' + details.sever], contact.direction);
    } else {
      if (details.kind !== 'impact') markCut(g, o, contact, false, details.kind === 'puncture');
      if (details.fracture >= 3 && details.fracture <= 6)
        disableArm(g, 1 - i, details.fracture < 5 ? 'L' : 'R');
    }
    // Only part of the impulse goes through the center of mass. The rest bends the rig.
    const transfer =
      momentum *
      (0.32 + 0.68 * contact.closing) *
      (details.kind === 'puncture' ? 0.68 : 1) *
      support *
      (o.guard && !o.height ? 0.13 : 0.21);
    o.vx += (0.38 * Math.sin(p.face) + 0.62 * contact.direction[0]) * transfer;
    o.vz += (0.38 * Math.cos(p.face) + 0.62 * contact.direction[2]) * transfer;
    catchBalance(o, momentum);
    event(g, 'hit', contact.pos, 1 - i, details);
    if (!o.hp) {
      g.winner = i;
      event(g, 'fall', contact.pos, 1 - i, details);
      break;
    }
  }
}
