// Where a body comes to that a skill puts somewhere (a charge, a slip behind somebody, the Cart Golem's rush, a pull) or that is
// called in beside somebody (adds, what a monster splits into, a pet). Walking has js/nav.js and js/steer.js; these moves are one
// step of many metres, and used to go through cliffs, houses and river walls and to end inside them.
//
//   dashTo(w, e, x, z, foe)   -> [x, z] where e's dash to (x, z) ends, or null: no way there. foe: whom it goes for
//   pullTo(w, e, x, z)        -> [x, z] how far e comes when it is dragged to (x, z): up to the first thing in the way
//   placeBy(w, e, by)         puts e, which stands where it was wished beside `by`, somewhere free that `by` can walk to
//
// A trunk is no cover from a charge, as before (js/solids.js thin), but nobody ends in one. Each kind of body has its own
// ground: a golem does not charge over a river (js/swim.js), and nobody goes over the rail of a bridge.
// Pure: no DOM, no three. (A fighter's y is its z on the map: js/combat.js.) js/game.js hangs these on every world (w.dashTo, w.pullTo, w.placeBy) for js/combat.js to ask.
import { clearLine } from './nav.js';

const thin = b => !!b.thin, STEP = 0.2;
const groundOf = (w, e) => (w.swim ? w.swim.surface(e, e.def?.water) : w.canStand);
const open = (free, x, z, tx, tz, pass) => (free.clearLine ? free.clearLine(x, z, tx, tz, pass) : clearLine(free, x, z, tx, tz));
const railed = (w, e, free, x, z, foe) => !!w.swim && !free.water && e.def?.water !== 'fly' && !!w.swim.detour(e, x, z, foe);

export function dashTo(w, e, x, z, foe = null) {
  const free = groundOf(w, e); if (!free) return [x, z];
  if (!open(free, e.x, e.y, x, z, thin) || railed(w, e, free, x, z, foe)) return null;
  const dx = e.x - x, dz = e.y - z, l = Math.hypot(dx, dz);
  for (let d = 0; d < l; d += STEP) if (free(x + dx / l * d, z + dz / l * d)) return [x + dx / l * d, z + dz / l * d];
  return free(x, z) ? [x, z] : null;
}
export function pullTo(w, e, x, z) {
  const free = groundOf(w, e); if (!free) return [x, z];
  const dx = x - e.x, dz = z - e.y, l = Math.hypot(dx, dz); let at = [e.x, e.y];
  for (let d = Math.min(STEP, l); l > 0; d = Math.min(l, d + STEP)) {
    const X = e.x + dx / l * d, Z = e.y + dz / l * d; if (!open(free, e.x, e.y, X, Z, thin)) break;
    if (free(X, Z)) at = [X, Z];
    if (d >= l) break;
  }
  return at;
}
export function placeBy(w, e, by) {
  const free = groundOf(w, e); if (!free) return;
  const dx = e.x - by.x, dz = e.y - by.y, l = Math.hypot(dx, dz), a0 = Math.atan2(dz, dx);
  let at = [by.x, by.y];
  search: for (const r of [l, l * 0.6]) for (const t of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
    const x = by.x + Math.cos(a0 + t) * r, z = by.y + Math.sin(a0 + t) * r;
    if (free(x, z) && open(free, by.x, by.y, x, z)) { at = [x, z]; break search; }
  }
  e.x = at[0]; e.y = at[1];
  if (e.home) e.home = [...at];
}
