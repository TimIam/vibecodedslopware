import { stressBone, usable } from './bones.js';
// Arcade injury meters, resolved once on the duel host. The torso zones
// follow the same animated spine and shoulder pivots as the armor shells.
export const organs = ['Brain', 'Lungs', 'Heart', 'Gut'];
export function injuryState() {
  return { bones: null, flex: null, organs: [0, 0, 0, 0], bleed: 0, lostL: null, lostR: null, splash: null };
}
export const hasArm = (p, side) => !p['lost' + side];
export function organAt(pose, hit) {
  if (hit.region === 0) return 0;
  if (hit.region !== 1) return -1;
  if (hit.segment === 'Hips') return 3;
  if (!pose || !hit.pos) return 1;
  const project = (a, b) => {
    let along = 0,
      span = 0;
    for (let k = 0; k < 3; k++) {
      const d = b[k] - a[k];
      along += (hit.pos[k] - a[k]) * d;
      span += d * d;
    }
    return along / Math.max(span, 0.0001);
  };
  const level = project(pose.Chest, pose.Head);
  if (level < 0.26) return 3;
  const across = project(pose.UpperArmL, pose.UpperArmR);
  return level < 0.57 && Math.abs(across - 0.5) < 0.14 ? 2 : 1;
}

export function injury(p, hit, damage, kind, pose, impulse, plated) {
  const organ = hit.organ ?? organAt(pose, hit);
  if (organ >= 0)
    p.organs[organ] = Math.min(100, p.organs[organ] + damage * (kind === 'puncture' ? 2.05 : 1.27));
  const arm = hit.region === 2 ? 'L' : hit.region === 3 ? 'R' : null;
  const cut = kind === 'cut';
  const sever = arm && hasArm(p, arm) && cut && p.wounds[hit.region] >= 70 && damage >= 15 ? arm : null;
  if (cut || kind === 'puncture') {
    p.bleed = Math.min(5, p.bleed + damage * (cut ? 0.033 : 0.043) + (sever ? 1.65 : 0));
  }
  const fracture = kind === 'impact' ? stressBone(p, hit, impulse, plated) : null;
  return { organ, sever, fracture };
}

export function stepBleed(p, dt) {
  if (p.bleed <= 0) return false;
  // A single wound clots on its own. Repeated cuts stack up to a fixed cap.
  p.hp = Math.max(0, p.hp - p.bleed * (1 + p.organs[2] * 0.009) * dt);
  p.bleed = Math.max(0, p.bleed - dt * 0.31);
  return !p.hp;
}

export function markCut(g, p, hit, sever, puncture = false) {
  // Snapshot the origin so a late peer or a scrubbed replay gets the same spray.
  p.splash = [g.time, ...hit.pos, ...hit.direction, sever ? 1 : puncture ? 0.31 : 0.52];
}

export function validInjuries(p) {
  const inRange = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
  const tuple = (a, n) =>
    Array.isArray(a) &&
    a.length === n &&
    a.every(Number.isFinite) &&
    a[0] >= 0 &&
    a.slice(1, 4).every((x) => Math.abs(x) < 12) &&
    a.slice(4).every((x) => Math.abs(x) <= 1.001);
  return (
    (p.bones === null ||
      (Array.isArray(p.bones) && p.bones.length === 11 && p.bones.every((x) => inRange(x, 0, 100)))) &&
    (p.flex === null ||
      (Array.isArray(p.flex) && p.flex.length === 8 && p.flex.every((x) => inRange(x, -40, 40)))) &&
    Array.isArray(p.organs) &&
    p.organs.length === 4 &&
    p.organs.every((x) => inRange(x, 0, 100)) &&
    inRange(p.bleed, 0, 5) &&
    (p.splash === null || tuple(p.splash, 8)) &&
    ['L', 'R'].every(
      (s) =>
        (usable(p, s) && p['lost' + s] === null) ||
        ((p['lost' + s] === null || tuple(p['lost' + s], 6)) &&
          p[s === 'L' ? 'left' : 'right'] === -1 &&
          !p['grip' + s] &&
          !p.short &&
          !p.paired)
    )
  );
}
