// The Endgame is 3D: the registry of level modules, the 3D twins of the 2D levels' `art` blocks, keyed by
// g.map.level.id (clearing, forest, farms, village, wall, city, castle, fen). See docs/engine-core.md for the module
// interface and the ctx helper bag.
//
// clearing.js (Level 1) and generic.js (a plain meadow the size of the map, used for any level that has no module of
// its own, or whose module failed to load) are imported statically. Every other level is imported dynamically from
// ./<id>.js, so a broken module costs only its own level (a warning, then the generic meadow). To add a level, write
// js/levels3d/<id>.js with `export default { id, ... }`: nothing in this file needs to change.

import clearing from './clearing.js';
import generic from './generic.js';

export const LEVEL_IDS = ['clearing', 'forest', 'farms', 'village', 'wall', 'city', 'castle', 'fen'];
export const GENERIC = generic;
export const LEVELS3D = { clearing };

// resolves (never rejects) when every level module has been tried
export const levelsReady = Promise.all(LEVEL_IDS.filter(id => id !== 'clearing').map(id =>
  import(`./${id}.js`).then(mod => {
    const L = mod.default;
    if (!L || typeof L !== 'object') throw new Error('no default export');
    LEVELS3D[id] = L.id ? L : { ...L, id };
  }).catch(e => { console.warn(`[endgame3d] level module ${id}.js did not load; using the generic meadow`, e?.message || e); })
)).then(() => LEVELS3D);

// a module can also be put in by hand (tests, tools)
export function registerLevel3D(mod) { if (mod?.id) LEVELS3D[mod.id] = mod; return mod; }

// the module for a map (g.map), or for a level id
export const level3dFor = m => LEVELS3D[typeof m === 'string' ? m : m?.level?.id] || generic;
