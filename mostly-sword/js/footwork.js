import { usable, broken } from './bones.js';
// Normalized to the original half-plate starter. Read the occupied hands on
// every step, including an empty hand or two copies of the same item.
const carried = [0.12, 0.23, 0.36];
export function load(p) {
  return (p.armor - 1) * 0.65 + (carried[p.left] ?? 0) + (carried[p.right] ?? 0) - carried[0];
}

export const RECOVERY = 2.85;
export const RISE = 0.45;
export const CATCH = 0.46;
export const ROLL_WINDOW = 0.8;
const PLANT = 0.46;
export const brakingTime = CATCH * (1 - PLANT);

// A planted stance absorbs more of the shove. A hit during flight, landing
// or a sprint has less support. The contact itself still determines the wound.
export function footing(p) {
  if (p.height > 0 || p.vy) return 1.28;
  if (p.landing || p.running) return 1.18;
  if (p.catchTime) return 1.08;
  const planted = Math.max(0, 1 - Math.hypot(p.vx, p.vz) / 1.5);
  return 1 - planted * (0.22 * p.bend + (p.guard ? 0.13 : 0));
}

// Use the resulting horizontal momentum, so that a moving fighter can
// absorb a glancing impulse. A second impulse can still finish a fall.
export function catchBalance(p, momentum) {
  if (p.recovery || p.hp <= 0) return;
  if (p.balance < 12 && momentum >= 4) {
    p.recovery = RECOVERY;
    const left = usable(p, 'L') && p.left < 0,
      right = usable(p, 'R') && p.right < 0;
    const freeSide = left && !right ? -1 : right && !left ? 1 : 0;
    p.rollSide = freeSide || (p.reaction?.side >= 0 ? -1 : 1);
    p.rollIntent = p.catchTime = 0;
    p.guard = p.running = p.paired = false;
    p.bind = p.stun = p.extension = p.thrustTime = 0;
    p.wy = p.wp = p.torsoSpeed = p.offWY = p.offWP = p.offTorsoSpeed = 0;
    return;
  }
  if (p.catchTime || p.height || p.vy || p.balance > 48 || momentum < 2) return;
  const speed = Math.hypot(p.vx, p.vz);
  if (speed < 0.48 && p.balance >= 12) return;
  p.catchX = speed > 0.1 ? p.vx / speed : -Math.sin(p.face);
  p.catchZ = speed > 0.1 ? p.vz / speed : -Math.cos(p.face);
  // Lock the stepping foot as the body turns to face the other player.
  const side = p.catchX * Math.cos(p.face) - p.catchZ * Math.sin(p.face);
  const front = p.catchX * Math.sin(p.face) + p.catchZ * Math.cos(p.face);
  p.catchFoot = Math.sign(Math.abs(side) > 0.22 ? side : front);
  p.catchTime = CATCH;
  p.running = false;
}

// One foot reaches into the drift, then the knee accepts weight before
// both feet return to the ordinary gait. Values are local to the fighter.
export function catchPose(p) {
  if (!p.catchTime) return null;
  const t = 1 - p.catchTime / CATCH;
  const c = Math.cos(p.face),
    s = Math.sin(p.face);
  const side = c * p.catchX - s * p.catchZ;
  const forward = s * p.catchX + c * p.catchZ;
  const swing = Math.min(1, t / PLANT);
  const settle = Math.max(0, (t - PLANT) / (1 - PLANT));
  const reach = Math.sin((swing * Math.PI) / 2) ** 2 * Math.cos((settle * Math.PI) / 2) ** 2;
  return {
    side,
    forward,
    reach,
    foot: p.catchFoot,
    lift: Math.sin(swing * Math.PI),
    sink: Math.sin(t * Math.PI) ** 2
  };
}

export function stepBalance(p, dt) {
  const still = Math.hypot(p.vx, p.vz) < 0.36;
  if (p.catchTime) {
    p.catchTime = Math.max(0, p.catchTime - dt);
    if (!p.catchTime) p.balance = Math.min(100, p.balance + (still || p.guard ? 13 : 6));
  } else if (!p.stun && !p.height && !p.landing) {
    const rate = p.running ? 3 : still ? 15 : 9;
    p.balance = Math.min(
      100,
      p.balance + dt * rate * (1 - p.organs[0] * 0.005) * (broken(p, 0) ? 0.6 : 1) * (p.exhausted ? 0.6 : 1)
    );
  }
}

export function stepRoll(p, input, dt) {
  const t = RECOVERY - p.recovery;
  // Commit before the shoulders start to turn. Never reverse a planted arm.
  if (t <= ROLL_WINDOW && Math.abs(input.side) >= 0.28) {
    p.rollSide = Math.sign(input.side);
    p.rollIntent = 1;
  }
  const progress = Math.min(1, Math.max(0, (t - ROLL_WINDOW) / 1.05));
  const travel = p.rollIntent * p.rollSide * Math.sin(progress * Math.PI) * (0.9 - load(p) * 0.14);
  p.x += (p.vx - Math.cos(p.face) * travel) * dt;
  p.z += (p.vz + Math.sin(p.face) * travel) * dt;
  p.vx *= Math.exp(-7 * dt);
  p.vz *= Math.exp(-7 * dt);
}
