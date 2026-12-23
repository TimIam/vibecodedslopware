// Rods, reels and baits. `at` = the island index whose vendor sells it (0..4). Each island sells a good one and a
// best one of each; owning the island's three best unlocks the passage off it (core/state.js).
// rod: cast = max cast distance in metres, strength = how hard a fish it can hold without the tension spiking (0..1).
// reel: speed = metres of line per second, drag = how forgiving a run is (0..1).
// bait: bite = how fast something shows up (multiplier), luck = rarity boost (0..1).
const G = (kind, id, name, at, price, best, stats, desc) => ({ kind, id, name, at, price, best, stats, desc });

export const RODS = [
  G('rod', 'driftwood', 'Driftwood Pole', 0, 0, false, { cast: 14, strength: 0.18 }, 'A stick with ambitions.'),
  G('rod', 'bamboo', 'Bamboo Rod', 0, 35, false, { cast: 19, strength: 0.34 }, 'Springy, light and honest.'),
  G('rod', 'fiberglass', 'Fiberglass Spinner', 0, 95, true, { cast: 24, strength: 0.5 }, 'The best rod on the Cay.'),
  G('rod', 'mangrove_stick', 'Heavy Flats Rod', 1, 170, false, { cast: 27, strength: 0.6 }, 'Built to steer fish away from roots.'),
  G('rod', 'carbon', 'Carbon Baitcasting Rod', 1, 340, true, { cast: 31, strength: 0.7 }, 'Stiff backbone, quick tip.'),
  G('rod', 'ice_rod', 'Fjord Rod', 2, 420, false, { cast: 32, strength: 0.75 }, 'Wrapped for frozen hands.'),
  G('rod', 'graphite', 'Graphite Salmon Rod', 2, 750, true, { cast: 38, strength: 0.82 }, 'Long, whippy and deadly accurate.'),
  G('rod', 'harbor_pole', 'Lacquered Harbor Rod', 3, 1200, false, { cast: 36, strength: 0.85 }, 'Red lacquer and brass guides.'),
  G('rod', 'jigging', 'Offshore Jigging Rod', 3, 2100, true, { cast: 40, strength: 0.9 }, 'Short, thick and unbothered.'),
  G('rod', 'trolling', 'Bluewater Stand-up Rod', 4, 5200, false, { cast: 40, strength: 0.94 }, 'Roller guides. Serious business.'),
  G('rod', 'big_game', 'Big Game Rod', 4, 9000, true, { cast: 45, strength: 1.0 }, 'For fish larger than your boat.'),
];
export const REELS = [
  G('reel', 'handline', 'Hand Line', 0, 0, false, { speed: 1.6, drag: 0.1 }, 'String around your knuckles.'),
  G('reel', 'rusty', 'Rusty Reel', 0, 30, false, { speed: 2.1, drag: 0.25 }, 'Squeals, but turns.'),
  G('reel', 'spinning', 'Spinning Reel', 0, 75, true, { speed: 2.7, drag: 0.4 }, 'Smooth enough to brag about.'),
  G('reel', 'flats', 'Sealed Flats Reel', 1, 140, false, { speed: 3.0, drag: 0.48 }, 'Mud proof.'),
  G('reel', 'baitcaster', 'Baitcasting Reel', 1, 280, true, { speed: 3.5, drag: 0.58 }, 'Brass gears, no nonsense.'),
  G('reel', 'fly', 'Palm Drag Reel', 2, 350, false, { speed: 3.7, drag: 0.66 }, 'You are the drag.'),
  G('reel', 'arbor', 'Large Arbor Reel', 2, 650, true, { speed: 4.2, drag: 0.74 }, 'Takes up line in big gulps.'),
  G('reel', 'star_drag', 'Star Drag Reel', 3, 1000, false, { speed: 4.4, drag: 0.78 }, 'Click it, set it, trust it.'),
  G('reel', 'lever', 'Lever Drag Reel', 3, 1900, true, { speed: 5.0, drag: 0.86 }, 'Precise pressure under load.'),
  G('reel', 'two_speed', 'Two-Speed Reel', 4, 4500, false, { speed: 5.4, drag: 0.9 }, 'Low gear for stubborn giants.'),
  G('reel', 'titan', 'Titan 80W', 4, 7500, true, { speed: 6.2, drag: 0.97 }, 'Machined from a single very expensive block.'),
];
export const BAITS = [
  G('bait', 'bread', 'Bread Crust', 0, 0, false, { bite: 0.85, luck: 0 }, 'Free. Fish can tell.'),
  G('bait', 'shrimp', 'Fresh Shrimp', 0, 20, false, { bite: 1.0, luck: 0.12 }, 'Everything on the reef eats shrimp.'),
  G('bait', 'jig', 'Feather Jig', 0, 55, true, { bite: 1.15, luck: 0.3 }, 'Flash and flutter. Predators love it.'),
  G('bait', 'mud_crab', 'Mud Crab', 1, 110, false, { bite: 1.1, luck: 0.2 }, 'Crunchy. Irresistible to anything with molars.'),
  G('bait', 'popper', 'Surface Popper', 1, 220, true, { bite: 1.2, luck: 0.38 }, 'Chugs on top and starts fights.'),
  G('bait', 'stink_bait', 'Aged Stink Bait', 1, 180, false, { bite: 1.25, luck: 0.3 }, 'Catfish and monsters only. Do not sniff.'),
  G('bait', 'herring_strip', 'Herring Strip', 2, 170, false, { bite: 1.15, luck: 0.25 }, 'Oily and honest.'),
  G('bait', 'spoon', 'Hammered Spoon', 2, 300, true, { bite: 1.25, luck: 0.42 }, 'Flashes like a wounded baitfish.'),
  G('bait', 'deep_rig', 'Deep Rig', 2, 260, false, { bite: 1.0, luck: 0.48 }, 'Heavy lead for the bottom of the fjord.'),
  G('bait', 'sabiki', 'Sabiki Rig', 3, 400, false, { bite: 1.45, luck: 0.2 }, 'Six little flies, one busy day.'),
  G('bait', 'slow_jig', 'Slow-Pitch Jig', 3, 600, false, { bite: 1.2, luck: 0.45 }, 'Falls like a dying fish.'),
  G('bait', 'glow_squid', 'Glow Squid', 3, 900, true, { bite: 1.3, luck: 0.55 }, 'A little green lantern in the dark.'),
  G('bait', 'rigged_ballyhoo', 'Rigged Ballyhoo', 4, 2000, false, { bite: 1.25, luck: 0.5 }, 'Trolled the old way.'),
  G('bait', 'teaser', 'Trolling Teaser', 4, 3800, true, { bite: 1.4, luck: 0.7 }, 'Brings the billfish up to look.'),
];
export const GEAR = [...RODS, ...REELS, ...BAITS];
export const GEAR_BY_ID = Object.fromEntries(GEAR.map(g => [g.id, g]));
export const START_GEAR = { rod: 'driftwood', reel: 'handline', bait: 'bread' };
