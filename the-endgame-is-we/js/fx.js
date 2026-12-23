// The Endgame is We: fx3d.js as the renderer sees it here. The 3D game's effects drawn twice: once for this page's
// player with everything in the world, and once for the partner with only what belongs to a boss (breath, telegraphs,
// the beam, haste). Then what is new in this game: flasks and goo, marked circles, harpoon lines, the bond.
import { createFx as make } from '/the-endgame-is-3d/js/fx3d.js?orig';
import { theirs, side } from './boss.js';
import { createPairFx } from './pairfx.js';

const NONE = [];
const HIDE = ['fires', 'rings', 'parts', 'bolts', 'drains', 'ghosts', 'loot', 'balls', 'ice', 'ashes', 'corpses', 'units', 'critters', 'adds', 'texts', 'shots', 'stuck', 'craters'];
const alone = new WeakMap();
function only(g) {
  const p = theirs(g);
  let v = alone.get(p);
  if (!v) { v = Object.create(p); for (const k of HIDE) Object.defineProperty(v, k, { value: NONE }); Object.defineProperty(v, 'scene', { value: null }); alone.set(p, v); }
  return v;
}
export function createFx(scene, helpers) {
  const A = make(scene, helpers), B = make(scene, helpers), pair = createPairFx(scene, helpers);
  return {
    ...A,
    begin() { A.begin(); B.begin(); },
    update(g, dt, view) {
      pair.update(g, A.layers, dt, view);
      A.update(g, dt, view);
      side.other = true;
      try { B.update(only(g), dt, view); } finally { side.other = false; }
    },
    reset() { A.reset(); B.reset(); },
  };
}
