import { RECOVERY } from './footwork.js';
import { Vector3 } from '../vendor/three.js';

// Slide out over the shoulder as the two bodies meet. Looking straight down
// their shared axis hides the opponent's hands and knees behind the player.
export function duelCamera(player, rival, aspect, shoulder = -1) {
  const range = Math.hypot(rival.x - player.x, rival.z - player.z);
  const near = Math.max(0, Math.min(1, (2.7 - range) / 1.9));
  const blend = near * near * (3 - 2 * near);
  const narrow = aspect < 0.95 ? 1.2 : 1;
  const arc = (0.31 + 0.49 * blend) * shoulder;
  const boom = (3.66 + 0.13 * blend) * narrow;
  const offset = Math.sin(arc) * boom;
  const back = Math.cos(arc) * boom;
  const s = Math.sin(player.face),
    c = Math.cos(player.face);
  // Lift above a rolling fighter so their knees and the approaching rival
  // stay in shot, then follow the shoulders back up through the rise.
  const ground = (p) =>
    p.down ? 1 : Math.max(0, Math.min(1, (RECOVERY - p.recovery) / 0.44, p.recovery / 1.27));
  const self = ground(player);
  const low = Math.max(self, ground(rival));
  const eye = new Vector3(
    player.x - s * back + c * offset,
    1.82 + 0.49 * blend + 0.86 * self,
    player.z - c * back - s * offset
  );
  const radius = Math.hypot(eye.x, eye.z);
  if (radius > 9.15) {
    eye.x *= 9.15 / radius;
    eye.z *= 9.15 / radius;
    // An outward-facing wall can shorten the camera arm. Lift the camera
    // progressively so the viewer keeps sight of both grounded fighters.
    eye.y += Math.min(0.94, (radius - 9.15) * 0.55);
  }
  const aim = Math.min(0.49, 1.75 / Math.max(0.01, range));
  const target = new Vector3(
    player.x + (rival.x - player.x) * aim,
    1.01 - 0.24 * low - 0.15 * self,
    player.z + (rival.z - player.z) * aim
  );
  return [eye, target];
}
