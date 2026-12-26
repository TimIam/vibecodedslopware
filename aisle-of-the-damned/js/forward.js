// Auto-run as in WoW: one key (~) and the hero keeps running, hands free, until it is told otherwise. No DOM, no three.
//
// From behind or through the hero's eyes forward is where the camera looks: turning the camera steers, the side keys bend
// the way, and walking forward or back by hand ends it. From above it runs the way the hero faces, and the walking keys
// point it somewhere else. The key again, Escape, a click that walks somewhere, death and a door end it. Skills and
// chat do not. (Running to the quest's objective is another thing: js/autorun.js, a click on the quest card.)
//
//   createForward(G) -> { on, toggle(), stop(), press(action, rig), keys(sx, sy, rig) -> [dx, dz] }
//     press: a key went down (js/ui-keys.js action). rig: js/camrig.js (lens, step)
import { turned } from './crossing.js';
export function createForward(G) {
  const F = { on: false, toggle, stop, press, keys };
  let dir = null, world = null;
  function stop() { const on = F.on; F.on = false; dir = null; return on; }
  function toggle() {
    if (stop()) return false;
    if (!G.hero?.alive || !G.world) return false;
    F.on = true; world = G.world;
    dir = [Math.sin(G.hero.face || 0), Math.cos(G.hero.face || 0)];
    G.moveTo = null; G.pending = null;
    return true;
  }
  // W or S by hand (one already down when it began does not count)
  function press(act, rig) { if (F.on && rig.lens !== 'classic' && (act === 'up' || act === 'down')) stop(); }
  function keys(sx, sy, rig) {
    const over = F.on && G.crossed?.(world); if (over) { world = G.world; dir = turned(dir[0], dir[1], over.turn); }      // over a border at a run: on it goes (js/crossing.js)
    if (F.on && (!G.hero?.alive || G.world !== world || G.moveTo)) stop();
    if (!F.on) return rig.step(sx, sy);
    if (rig.lens === 'classic') { if (sx || sy) dir = rig.step(sx, sy); return dir; }
    return rig.step(sx, -1);
  }
  return F;
}
