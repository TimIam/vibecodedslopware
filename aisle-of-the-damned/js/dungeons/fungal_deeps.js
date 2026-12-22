// dun_fungal_deeps: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// Wide wet halls that lean into each other, a spore gulf crossed on mushroom caps, giants against the walls.
const mix = (...a) => a.flatMap(([c, n]) => Array(n).fill(c));
export default {
  style: 'cave',
  wobble: 1.35,
  tunnel: [1.9, 3.1],
  gap: [6, 13],
  pit: { kind: 'spore', bridges: ['solid', 'solid'], width: [6.5, 9], pools: 0.45 },
  surface: { kind: 'spores', share: 0.2 },
  // the lamps are lantern mushrooms that lean out of the wall
  lights: { name: 'lantern', every: 10.5, y: 2.1, out: 0.55, colors: mix(['#2fe6c4', 4], ['#38b8ff', 3], ['#9a62ff', 3], ['#ff6a52', 3]) },
  props: [
    // one of each room's own big thing first, while there is room for it
    { name: 'mother', r: 1.9, where: 'wall', gap: 1.1, per: 0.035, tries: 900, rooms: ['boss'], s: [1, 1] },
    { name: 'desk', r: 1.15, where: 'wall', gap: 0.95, per: 0.035, tries: 900, rooms: ['start'], s: [1, 1] },
    { name: 'pillar', r: 0.95, where: 'floor', per: 0.064, tries: 1500, rooms: ['lair'], s: [0.95, 1.15], space: 2 },
    { name: 'giant', r: 0.5, where: 'wall', gap: 1.05, per: 1.1, rooms: ['start', 'den', 'lair', 'boss'], s: [0.82, 1.2], space: 1.9 },
    { name: 'umbrella', r: 0.42, where: 'floor', per: 0.3, rooms: ['den', 'lair', 'side'], s: [0.8, 1.15], space: 2.2 },
    { name: 'shelves', r: 0.5, where: 'wall', gap: 0.3, per: 0.9, s: [0.85, 1.15], space: 0.9 },
    { name: 'shelves', r: 0.45, where: 'tunnel', per: 0.3, s: [0.75, 1] },
    { name: 'coral', r: 0.42, where: 'wall', gap: 0.9, per: 0.75, rooms: ['side', 'lair', 'boss'], s: [0.8, 1.35] },
    { name: 'trio', r: 0.5, where: 'wall', gap: 0.75, per: 1.7, s: [0.75, 1.3] },
    { name: 'trio', r: 0.5, where: 'floor', per: 0.35, s: [0.7, 1.1] },
    { name: 'parcels', r: 0.8, where: 'wall', gap: 0.95, per: 0.7, s: [0.85, 1.15] },
    { name: 'puffs', r: 0.4, where: 'edge', per: 0.4, s: [0.7, 1.2] },
    { name: 'puffs', r: 0.4, where: 'wall', per: 0.6, s: [0.6, 1.1] },
  ],
};
