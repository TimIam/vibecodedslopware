// Companions keep up with you (the group members the computer plays: hired ones and agents). They walk after you on their
// own feet (js/fight.js stepCompanion), so a cliff, a river, a leap or the trolley could leave one behind for good: its
// health bar stayed, and nobody was there. Now they hurry when they fall behind, and one that is lost, or walks and gets
// no nearer, turns up at your side, as a pet does (js/combat.js PET.lost).
//   pace(a, h)          how much faster than its usual step it walks
//   behind(a, h, dt)    true when it should be put at your side now
export const KEEP = { hurry: 9, mult: 1.7, lost: 45, stuck: 14, wait: 5, gain: 1 };
const gap = (a, h) => Math.hypot(a.x - h.x, a.z - h.z);
export const pace = (a, h) => (a.autoTarget == null && gap(a, h) > KEEP.hurry ? KEEP.mult : 1);
export function behind(a, h, dt) {
  const d = gap(a, h);
  if (!h.alive || h.ghost || a.casting || a.calm) { a.trail = null; return false; }      // (calm: on horseback, js/travel.js brings them along)
  if (d > KEEP.lost) { a.trail = null; return true; }
  if (d < KEEP.stuck || a.autoTarget != null) { a.trail = null; return false; }
  const t = a.trail ||= { best: d, t: 0 };
  if (d < t.best - KEEP.gain) { t.best = d; t.t = 0; } else t.t += dt;
  if (t.t < KEEP.wait) return false;
  a.trail = null; return true;
}
