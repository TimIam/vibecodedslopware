import { v, clamp } from './stage.js';

// Pelvis-relative bone positions in metres. A rigid boot or glove is the end
// effector. The pole keeps flexion outboard even when a limb is nearly straight.
function chain(root, goal, pole, upper, lower) {
  const axis = goal.clone().sub(root);
  const reach = Math.max(Math.abs(upper - lower) + 0.001, Math.min(axis.length(), upper + lower - 0.001));
  axis.normalize();
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const along = (reach * reach + upper * upper - lower * lower) / (2 * reach);
  const high = Math.sqrt(Math.max(0, upper * upper - along * along));
  const joint = root.clone().addScaledVector(axis, along).addScaledVector(pole, high);
  const end = root.clone().addScaledVector(axis, reach);
  return { root, joint, end, flex: clamp(high / upper) };
}

export function skeleton(t, bend, grip, height, span, step, { gait, relax = 0, fold = 0, hands = null } = {}) {
  let hip = 0.914 - 0.436 * bend + 0.009 * Math.sin(t * 3.1) - (gait?.bob || 0);
  // Lower the pelvis when a long step would pull a planted heel clear.
  if (gait)
    for (const side of [-1, 1]) {
      const f = gait.feet[side];
      hip = Math.min(hip, f.y + Math.sqrt(Math.max(0, 0.913 ** 2 - f.x ** 2 - (f.z - 0.116 * side) ** 2)));
    }
  const angle = 0.18 + 0.57 * bend - 0.12 * relax;
  const spine = v(Math.sin(angle), Math.cos(angle), 0);
  const pelvis = v(0, hip, 0);
  const chest = pelvis.clone().addScaledVector(spine, 0.461);
  const neck = pelvis.clone().addScaledVector(spine, 0.65);
  const limbs = [];
  for (const side of [-1, 1]) {
    const strideX = side * (gait?.swing || 0);
    const target = gait?.feet[side];
    const foot = target
      ? v(target.x, target.y, target.z)
      : v(0.058 + side * (0.125 + 0.136 * bend + step), 0.106, 0.181 * side);
    const leg = chain(v(0, hip, 0.116 * side), foot, v(1, -0.15, side * 0.41), 0.457, 0.458);
    // A raised knee must not pass through a bent elbow or the ground.
    if (leg.joint.y < 0.123) leg.joint.y = 0.123;
    const shoulder = chest.clone().add(v(0, 0, 0.222 * side));
    const hand = hands?.[side] || v(grip, height, side * span);
    if (relax && !hands) {
      hand.lerp(v(0.112 - 0.223 * strideX, 0.846 + 0.057 * Math.cos(t + side), side * 0.315), relax);
    }
    const pole = v(-0.69, -0.91, side * 1.14);
    if (fold && !hands) {
      // Stack the forearms in front of the suit, with each glove on the opposite bicep.
      hand.lerp(v(chest.x + 0.3, chest.y - 0.143 + side * 0.108, -side * 0.096), fold);
      hand.x += 0.138 * Math.sin(Math.PI * fold);
      pole.lerp(v(0.72, -0.82 + side * 0.36, side * 0.42), fold);
    }
    const arm = chain(shoulder, hand, pole, 0.358, 0.36);
    limbs.push({ side, arm, leg });
  }
  return { pelvis, chest, neck, angle, limbs };
}
// Muscle bellies shorten and thicken under load. The volumes carry the suit
// between the joint caps so there are no holes when a knee folds.
export function muscle(G, limb, diameter, color) {
  const { root, joint, flex } = limb;
  const start = root.clone().lerp(joint, 0.09 + 0.11 * flex);
  const end = root.clone().lerp(joint, 0.95 - 0.055 * flex);
  G.link(start, end, diameter * (1 + 0.105 * flex), color, 'cloth', 'ball', diameter * (0.94 + 0.09 * flex));
}
