// raid_grand_closing: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// A dead megastore: halls at every angle, a curved mall concourse here and there, wide aisles, one atrium with skywalks.
export default {
  style: 'built',
  scale: 1.25,
  wallH: 4.6,
  shape: { shapes: ['hall', 'ngon', 'cross', 'bean', 'hall', 'arena'], boss: 'arena', wobble: 0, k: 0.5 },
  radius: { start: [7.6, 8.6], den: [8.4, 11.3], side: [5.6, 8.2], gulf: [13, 14], lair: [10.4, 11.8], boss: [17, 18.5] },
  tunnel: [2.1, 3.3],
  gap: [6, 13],
  pit: { kind: 'atrium', bridges: ['solid', 'solid'], width: [9, 11.5], pools: 0 },
  surface: { kind: 'wax', share: 0.4 },
  lights: { name: 'lamp', every: 13, y: 2.9, out: 0.22, colors: ['#cfffe4', '#cfffe4', '#e6fff2', '#7fa8ff', '#ff2c1c'] },
  // big things first: they need the room. row: that many metres apart in a straight line (shelving, checkouts), all rows of a room side by side.
  props: [
    { name: 'fountain', r: 2.2, where: 'floor', per: 0.04, rooms: ['lair'], s: [0.95, 1.05], space: 6 },
    { name: 'checkout', r: 0.82, where: 'floor', per: 0.09, rooms: ['start'], s: [1, 1], cluster: 4, row: 2.7, across: true, space: 1.3 },
    { name: 'gondola', r: 0.74, where: 'floor', per: 0.85, rooms: ['den', 'side'], s: [1, 1], cluster: 5, row: 1.5, space: 1.9 },
    { name: 'gondola', r: 0.74, where: 'floor', per: 0.16, rooms: ['lair', 'start'], s: [1, 1], cluster: 3, row: 1.5, space: 1.9 },
    { name: 'wallshelf', r: 0.5, where: 'wall', per: 0.8, s: [1, 1], cluster: 4, row: 1.5 },
    { name: 'heap', r: 1.35, where: 'wall', per: 0.13, rooms: ['boss', 'lair'], s: [0.95, 1.15], gap: 1.5 },
    { name: 'planter', r: 0.85, where: 'floor', per: 0.14, rooms: ['lair', 'gulf', 'start'], s: [0.9, 1.15], space: 1.6 },
    { name: 'pallet', r: 0.75, where: 'wall', per: 0.4, rooms: ['side', 'den', 'boss'], s: [0.9, 1.1] },
    { name: 'bin', r: 0.62, where: 'floor', per: 0.34, rooms: ['den', 'lair', 'side', 'gulf'], s: [0.95, 1.1], space: 1.2 },
    { name: 'cart', r: 0.5, where: 'floor', per: 0.36, rooms: ['start', 'den', 'side', 'lair', 'gulf'], s: [0.95, 1.05], space: 0.9 },
    { name: 'cart_down', r: 0.5, where: 'wall', per: 0.25, s: [0.95, 1.05], face: false, gap: 0.8 },
    { name: 'mannequin_a', r: 0.3, where: 'floor', per: 0.36, rooms: ['side', 'den', 'lair', 'gulf'], cluster: 3, s: [0.97, 1.05] },
    { name: 'mannequin_b', r: 0.3, where: 'wall', per: 0.42, cluster: 2, s: [0.97, 1.05], gap: 0.75 },
    { name: 'mannequin_c', r: 0.3, where: 'wall', per: 0.35, s: [0.97, 1.05], rooms: ['side', 'boss', 'lair', 'den'], gap: 0.8 },
    { name: 'aboard', r: 0.32, where: 'floor', per: 0.3, s: [0.95, 1.1], space: 1.2 },
    { name: 'spill', r: 0, where: 'floor', per: 0.8, s: [0.8, 1.2] },
    { name: 'boxes', r: 0.45, where: 'wall', per: 0.7, s: [0.8, 1.15], cluster: 2 },
  ],
};
