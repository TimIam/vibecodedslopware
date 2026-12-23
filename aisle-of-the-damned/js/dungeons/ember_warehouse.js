// dun_ember_warehouse: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// A warehouse that fell into a lava cavern: straight aisles and halls where the building still stands, a cave's bends
// where it does not. The look, and what stands inside the walls (racks, basalt, falls), is ember_warehouse-view.js.
export default {
  style: 'built',
  shape: { shapes: ['hall', 'hall', 'ngon', 'cross', 'arena', 'bean'], boss: 'ngon', wobble: 0.28, k: 0.5 },
  tunnel: [1.9, 3.0],
  gap: [5, 11],
  pit: { kind: 'lava', bridges: ['solid', 'solid'], pools: 0.65, width: [7, 10], moat: 2.5 },
  surface: { kind: 'embers', share: 0.14, clear: 0.68 },      // clear: none this near the middle of the boss's room (in shares of its radius): his floor has to be read
  lights: { name: 'worklight', every: 11.5, y: 2.55, out: 0.32, colors: ['#8fc4ff', '#8fc4ff', '#ff9a4a'] },
  props: [
    // the set pieces first, while there is room: a bonfire in the dens, a small furnace in the side rooms
    { name: 'pyre', r: 1.3, where: 'floor', per: 0.3, s: [0.95, 1.1], rooms: ['den'], space: 2.6 },
    { name: 'kiln', r: 1.08, where: 'wall', per: 0.17, s: [1.0, 1.15], gap: 1.2, rooms: ['side'], space: 2.4 },
    // the lair's: the crane pours into it
    { name: 'mould', r: 1.2, where: 'wall', per: 0.32, s: [1.0, 1.0], gap: 1.45, rooms: ['lair'], space: 6 },
    { name: 'forklift', r: 1.05, where: 'wall', per: 0.32, s: [0.95, 1.05], gap: 1.2, rooms: ['start', 'den', 'lair', 'side', 'gulf'] },
    { name: 'rack', r: 1.0, where: 'floor', per: 0.55, s: [0.95, 1.1], rooms: ['den', 'lair', 'side', 'gulf'] },
    { name: 'crucible', r: 0.85, where: 'wall', per: 0.28, s: [0.9, 1.15], gap: 0.95, rooms: ['lair', 'side', 'boss', 'gulf'] },
    { name: 'crates', r: 0.78, where: 'wall', per: 1.1, s: [0.85, 1.15], gap: 0.85 },
    { name: 'ingots', r: 0.62, where: 'wall', per: 0.35, s: [0.9, 1.15], gap: 0.75 },
    { name: 'slag', r: 0.62, where: 'wall', per: 0.9, s: [0.7, 1.5], gap: 0.55, face: false },
    { name: 'drum', r: 0.34, where: 'wall', per: 0.7, cluster: 3, s: [0.9, 1.1], gap: 0.5 },
    { name: 'girder', r: 0.4, where: 'floor', per: 0.22, s: [0.9, 1.1], rooms: ['den', 'lair', 'side'] },
    { name: 'bollard', r: 0.16, where: 'edge', per: 0.8, s: [0.95, 1.05], space: 1.3 },
    { name: 'cone', r: 0, where: 'floor', per: 0.5, s: [0.85, 1.1], space: 0.5 },
    { name: 'wetfloor', r: 0, where: 'floor', per: 0.18, s: [0.95, 1.05], space: 0.6 },
    { name: 'debris', r: 0, where: 'floor', per: 1.3, s: [0.8, 1.3] },
    { name: 'rubble', r: 0, where: 'wall', per: 3.2, s: [0.6, 1.3], gap: 0.3, face: false },
  ],
};
