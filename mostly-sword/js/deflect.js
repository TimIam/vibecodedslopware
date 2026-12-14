import { heldHand } from './hands.js';
import { dot } from './shapes.js';

// Project a contact normal onto the two motor axes. Resist only the component
// driving through the surface so an oblique drag can still slide along it.
export function deflect(p, previous, side, normal, time, bounce) {
  const main = side === heldHand(p);
  const [yaw, pitch, torso, wy, wp, wt] = main
    ? ['yaw', 'pitch', 'torso', 'wy', 'wp', 'torsoSpeed']
    : ['offYaw', 'offPitch', 'offTorso', 'offWY', 'offWP', 'offTorsoSpeed'];
  const angle = p.face + p[torso] + p[yaw],
    s = Math.sin(angle),
    c = Math.cos(angle);
  const cp = Math.cos(p[pitch]),
    sp = Math.sin(p[pitch]);
  const horizontal = dot([c * cp, 0, -s * cp], normal);
  const vertical = dot([-s * sp, cp, -c * sp], normal);
  const magnitude = horizontal ** 2 + vertical ** 2;
  if (magnitude < 0.005) return;
  const inward = (x, y) => Math.min(0, x * horizontal + y * vertical) / magnitude;
  const delta = p[yaw] + p[torso] - previous[yaw] - previous[torso];
  const penetration = inward(delta, p[pitch] - previous[pitch]) * (1 - time);
  p[yaw] -= penetration * horizontal;
  p[pitch] -= penetration * vertical;
  const impulse = inward(p[wy] + p[wt], p[wp]) * (1 + bounce);
  p[wy] -= impulse * horizontal;
  p[wp] -= impulse * vertical;
}
