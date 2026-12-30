// What a body stands on where the drawn ground is not the flat map's 0 (docs/TERRAIN.md): on the bed where the sea, a pond or a river's
// edge runs over it, on the boards of a ferry's dock, on the deck of a bridge. Only for the eye: play stays flat, and the hills are
// js/land-view.js's. Pure: tools/footing.test.mjs and tools/height-sweep.mjs run it as it is.
//   footAt(zone, plain, x, z, under)    metres over the plain. plain(x, z): the ground without its hills (env.heightAt);
//                                       under: it is in the water, and beneath a bridge, not on it
//   lieAt(zone, plain, x, z)            the same for a thing: it floats where the water is deep
//   riseOf(landAt, o)                   how much js/land-view.js will lift o, for what is drawn from one body to another in the world's own metres
import { deckDistance } from './water.js';

export const WATER_Y = -0.3;               // the water's level (js/scenery-ground.js)
// the boards of assets/blockout/bld_ferry_dock.glb, as js/scenery.js puts it: AT metres out from the exit and 0.4 m down. SIDE and LONG: from where to where they
// run, across and outward, in the model's own space; EDGE: how far before them one steps up
export const DOCK = { at: 4.2, top: 0.3, side: [-1.35, 1.5], long: [-3, 2.9], edge: 0.35 };
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

function dockAt(zone, x, z) {
  let y = 0;
  for (const e of zone.exits) {
    if (e.kind !== 'ferry' || e.to === 'town' || Math.abs(e.x - x) > 9 || Math.abs(e.z - z) > 9) continue;
    const [ox, oz] = e.out || [0, 1], l = Math.hypot(ox, oz), dx = x - e.x - ox * DOCK.at, dz = z - e.z - oz * DOCK.at, a = (dx * oz - dz * ox) / l, b = (dx * ox + dz * oz) / l;
    y = Math.max(y, DOCK.top * smooth(1 - Math.hypot(Math.max(0, DOCK.side[0] - a, a - DOCK.side[1]), Math.max(0, DOCK.long[0] - b, b - DOCK.long[1])) / DOCK.edge));
  }
  return y;
}
// The bed as it is drawn: a mesh with a point every CELL metres (js/scenery-ground.js), which cuts the corner of a steep shore.
const CELL = 128 / 108;
function bed(zone, plain, x, z) {
  const h = plain(x, z), rim = zone.half - 6; if (h > -0.01 && Math.abs(x) < rim && Math.abs(z) < rim) return h;
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL), s = x / CELL - i, t = z / CELL - j, at = (a, b) => plain((i + a) * CELL, (j + b) * CELL);
  return s + t <= 1 ? at(0, 0) * (1 - s - t) + at(1, 0) * s + at(0, 1) * t : at(1, 1) * (s + t - 1) + at(0, 1) * (1 - s) + at(1, 0) * (1 - t);
}
export function footAt(zone, plain, x, z, under = false) {
  const dock = dockAt(zone, x, z), h = bed(zone, plain, x, z); if (dock >= DOCK.top * 0.999 || h > -0.01) return dock;
  if (!under) for (const b of zone.water?.bridges || []) if (Math.abs(b.x - x) < b.len && Math.abs(b.z - z) < b.len && deckDistance(b, x, z, 0.9) === 0) return 0;
  return h + (DOCK.top - h) * dock / DOCK.top;
}
export const lieAt = (zone, plain, x, z) => Math.max(WATER_Y - 0.06, footAt(zone, plain, x, z));
export const riseOf = (landAt, o) => landAt(o.position.x, o.position.z) + (o.userData.over || 0);
