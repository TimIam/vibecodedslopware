// The Blender segments have independent load histories. Never add hits
// from opposite limbs together to decide whether a joint loses support.
export const segments = [
  'Head',
  'Chest',
  'Hips',
  'UpperArmL',
  'ForearmL',
  'UpperArmR',
  'ForearmR',
  'ThighL',
  'ShinL',
  'ThighR',
  'ShinR'
];
export const boneNames = [
  'Skull',
  'Ribs',
  'Pelvis',
  'Left upper arm',
  'Left forearm',
  'Right upper arm',
  'Right forearm',
  'Left thigh',
  'Left shin',
  'Right thigh',
  'Right shin'
];
export const broken = (p, index) => p.bones?.[index] === 100;
export function fractured(p, side, leg = false) {
  const i = (leg ? 7 : 3) + (side === 'R' ? 2 : 0);
  return broken(p, i) || broken(p, i + 1);
}
export const usable = (p, side) => !p['lost' + side] && !fractured(p, side);
export const bothUsable = (p) => usable(p, 'L') && usable(p, 'R');

export function stressBone(p, hit, impulse, plated) {
  const index = segments.indexOf(hit.segment);
  if (index < 0 || broken(p, index)) return null;
  // Relative normal impulse drives the stress, not the tangential speed
  // of a sliding contact. Spread loads from armor over a larger area.
  const stress = Math.max(0, impulse - 2.2) ** 2 * 1.43 * (plated ? 0.64 : 1) * (index < 3 ? 0.78 : 1);
  if (!stress) return null;
  p.bones ??= Array(segments.length).fill(0);
  p.bones[index] = Math.min(100, p.bones[index] + stress);
  if (!broken(p, index)) return null;
  if (index >= 3) {
    p.flex ??= Array(8).fill(0);
    const joint = Math.floor((index - 3) / 2);
    const dir = hit.direction ?? [0, 0, 1];
    p.flex[joint + 4] =
      (dir[0] * Math.sin(p.face) + dir[2] * Math.cos(p.face) + dir[1] * 0.25) * Math.min(9, impulse);
    if (index >= 7) p.balance = Math.max(0, p.balance - 27);
  }
  return index;
}

// A damped hinge with gravity and soft limits. The unpowered arm swings
// with body acceleration. A damaged knee yields on its own stance phase.
export function stepFlex(p, dt, ax, az) {
  if (!p.flex) return;
  const f = p.flex.slice();
  const acceleration = Math.max(-18, Math.min(18, ax * Math.sin(p.face) + az * Math.cos(p.face)));
  for (let i = 0; i < 4; i++) {
    const leg = i >= 2;
    const side = i % 2 ? 'R' : 'L';
    if (!fractured(p, side, leg) || (!leg && p['lost' + side])) continue;
    const a = f[i],
      speed = f[4 + i];
    const weight =
      leg && !p.height && !p.recovery ? 0.5 + 0.5 * Math.sin(p.walk + (side === 'L' ? 0 : Math.PI)) : 0;
    const rest = leg ? -0.28 - 0.42 * weight : 0.13;
    const length = leg ? 0.33 : 0.24;
    const torque =
      -(9.81 * Math.sin(a) + acceleration * Math.cos(a)) / length +
      (rest - a) * (leg ? 68 : 12) -
      speed * (leg ? 9 : 4.2);
    const next = speed + torque * dt;
    f[i] = Math.max(-1.35, Math.min(leg ? 0.18 : 1.35, a + next * dt));
    f[i + 4] = Math.abs(f[i] - a - next * dt) > 1e-6 ? -0.18 * next : next;
  }
  p.flex = f;
}
