// dun_lost_and_found: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// Bits of rooms afloat in a starry nothing, walled in with heaps of what people lost. Halls are roomy, rooms are round and odd, holes are common.
const L = ['den', 'lair', 'side', 'start'];
export default {
  style: 'mixed',
  shape: { shapes: ['blob', 'ngon', 'bean', 'hall', 'blob'], boss: 'arena', wobble: 0.75, k: 1.4 },
  tunnel: [1.9, 3.1],
  gap: [6, 13],                                            // enough nothing between the islands to see that they are islands
  pit: { kind: 'void', bridges: ['solid', 'clear'], width: [7, 10], pools: 0.45 },
  surface: { kind: 'lint', share: 0.2 },
  lights: { name: 'lamp', every: 8.5, y: 1.95, out: 0.5, r: 0.22, colors: ['#ffb45e', '#ffb45e', '#ffbe72', '#ffb45e', '#ff93ad', '#a78ae6'] },
  props: [
    { name: 'claims_counter', r: 0.8, where: 'wall', per: 1.1, s: [1, 1], rooms: ['boss'], gap: 0.72 },
    { name: 'luggage_tower', r: 0.62, where: 'wall', per: 0.75, s: [0.85, 1.1] },
    { name: 'lone_door', r: 0.72, where: 'floor', per: 0.42, s: [0.95, 1.1], rooms: L },
    { name: 'tall_clock', r: 0.42, where: 'wall', per: 0.45, s: [0.95, 1.12] },
    { name: 'phone_booth', r: 0.72, where: 'wall', per: 0.2, s: [1, 1.05], rooms: ['den', 'lair', 'side'] },
    { name: 'balloon_trunk', r: 0.6, where: 'wall', per: 0.4 },
    { name: 'armchair', r: 0.6, where: 'floor', per: 0.4, rooms: L },
    { name: 'claim_post', r: 0.24, where: 'floor', per: 0.35, rooms: L },
    { name: 'rocking_horse', r: 0.55, where: 'floor', per: 0.18, rooms: ['den', 'side'] },
    { name: 'lost_teddy', r: 0.42, where: 'wall', per: 0.45, s: [0.9, 1.35] },
    { name: 'suitcases', r: 0.52, where: 'wall', per: 1.0 },
    { name: 'suitcases', r: 0.5, where: 'tunnel', per: 0.35 },
    { name: 'litter', r: 0, where: 'floor', per: 3.2, s: [0.75, 1.1], cluster: 2 },
    { name: 'litter', r: 0, where: 'wall', per: 5, s: [0.8, 1.2], gap: 0.6, face: false, cluster: 2 },
    { name: 'dust_bunny', r: 0, where: 'floor', per: 1.6, s: [0.7, 1.3], cluster: 3 },
  ],
};
