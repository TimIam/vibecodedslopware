// Skills on whoever is under the pointer (Tim: "if my mouse is hovering over the target, and I'm auto attacking one, I should
// be able to hit 2"). The rules, without the screen: js/ui-hover.js has the pointer, the crosshair and the lit skills.
import * as C from './combat.js';

const BYSTANDER = new Set(['npc', 'guard']);
/** Is e somebody this skill is for? Range, cooldown and cost are asked when it is cast. */
export function canGo(ab, e, h) {
  if (!ab || !e || !h || BYSTANDER.has(e.kind)) return false;
  if (ab.target === 'enemy') return e.alive && e.team !== h.team && !e.evading;
  if (ab.target === 'ally') return e.alive && e.team === h.team && !(ab.allyOnly && e === h);
  return ab.target === 'deadAlly' && !e.alive && e.team === h.team;
}
/** The crosshair over e: 'foe', 'ally' when one of the hero's own skills could help them, or null. */
export function aimAt(e, h) {
  if (!e || !h?.alive) return null;
  if (e.team !== h.team) return e.alive && !BYSTANDER.has(e.kind) ? 'foe' : null;
  return h.abilities.some(a => canGo(C.findAbility(h, a.id), e, h)) ? 'ally' : null;
}
/** Could the hero cast it on e this moment? The second between two skills is not counted: every one would blink with every cast. */
export function ready(w, h, ab, e) {
  if (!canGo(ab, e, h)) return false;
  const gcd = h.gcdUntil; h.gcdUntil = 0;
  try { return C.canUse(w, h, ab.id, e.id).ok; } finally { h.gcdUntil = gcd; }
}
/** Two neighbours take turns under a pointer between them: the one it was on stays until another has been there for `wait` ms. */
export function steady(wait = 70) {
  let cur = null, next = null, since = 0;
  return (raw, now) => {
    if (raw === cur) next = cur;
    else if (!cur) cur = next = raw;
    else if (raw !== next) { next = raw; since = now; }
    else if (now - since >= wait) cur = raw;
    return cur;
  };
}
