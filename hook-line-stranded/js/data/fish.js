// Every creature that can come up on the line. Gameplay numbers only: how a fish LOOKS lives in js/fish/species/.
// kg / m are [min, max]. price is dollars for a mid-sized one. fight.* and jumps are 0..1.
const F = (id, name, sci, island, rarity, kg, m, price, power, stamina, erratic, jumps, baits, blurb) =>
  ({ id, name, sci, island, rarity, kg, m, price, fight: { power, stamina, erratic, jumps }, baits, blurb });

export const FISH = [
  // Castaway Cay: warm turquoise reef
  F('sardine', 'Sardine', 'Sardina pilchardus', 'castaway', 'common', [0.05, 0.25], [0.12, 0.24], 4, 0.08, 0.15, 0.5, 0, ['bread'], 'Small, silver and always in company.'),
  F('yellowtail_snapper', 'Yellowtail Snapper', 'Ocyurus chrysurus', 'castaway', 'common', [0.3, 2.2], [0.25, 0.55], 12, 0.22, 0.3, 0.4, 0, ['shrimp', 'bread'], 'A racing stripe and a forked yellow tail.'),
  F('parrotfish', 'Rainbow Parrotfish', 'Scarus guacamaia', 'castaway', 'uncommon', [1, 8], [0.35, 0.85], 18, 0.32, 0.35, 0.3, 0, ['shrimp'], 'Eats coral, makes sand. You are standing on its work.'),
  F('triggerfish', 'Queen Triggerfish', 'Balistes vetula', 'castaway', 'uncommon', [0.5, 3.5], [0.25, 0.55], 22, 0.36, 0.35, 0.65, 0, ['shrimp', 'jig'], 'Painted face, stubborn attitude.'),
  F('bonefish', 'Bonefish', 'Albula vulpes', 'castaway', 'uncommon', [0.8, 5], [0.4, 0.8], 26, 0.45, 0.55, 0.55, 0.05, ['shrimp', 'jig'], 'The grey ghost of the flats.'),
  F('barracuda', 'Great Barracuda', 'Sphyraena barracuda', 'castaway', 'rare', [3, 18], [0.6, 1.4], 48, 0.6, 0.45, 0.7, 0.35, ['jig'], 'All teeth and hurry.'),
  F('golden_trevally', 'Golden Trevally', 'Gnathanodon speciosus', 'castaway', 'legendary', [6, 15], [0.6, 1.1], 180, 0.68, 0.75, 0.6, 0.15, ['jig'], 'The Cay fishers say it only bites for the patient.'),

  // Mangrove Hollow: tannin water, roots and mud
  F('mangrove_snapper', 'Mangrove Snapper', 'Lutjanus griseus', 'mangrove', 'common', [0.3, 3], [0.22, 0.55], 26, 0.3, 0.3, 0.4, 0, ['shrimp', 'mud_crab'], 'Lives in the roots and knows every one.'),
  F('sheepshead', 'Sheepshead', 'Archosargus probatocephalus', 'mangrove', 'common', [0.5, 5], [0.3, 0.6], 34, 0.34, 0.35, 0.45, 0, ['mud_crab'], 'Convict stripes and unsettlingly human teeth.'),
  F('channel_catfish', 'Channel Catfish', 'Ictalurus punctatus', 'mangrove', 'common', [1, 12], [0.35, 0.95], 42, 0.42, 0.55, 0.2, 0, ['mud_crab', 'stink_bait'], 'Whiskers first, questions later.'),
  F('redfish', 'Red Drum', 'Sciaenops ocellatus', 'mangrove', 'uncommon', [1.5, 14], [0.4, 1.05], 62, 0.5, 0.55, 0.35, 0.05, ['mud_crab', 'popper'], 'Copper flanks and one bold spot on the tail.'),
  F('snook', 'Common Snook', 'Centropomus undecimalis', 'mangrove', 'uncommon', [1.5, 15], [0.45, 1.15], 80, 0.55, 0.5, 0.6, 0.3, ['popper'], 'A black pinstripe and a habit of cutting you off.'),
  F('tarpon', 'Atlantic Tarpon', 'Megalops atlanticus', 'mangrove', 'rare', [15, 90], [1.0, 2.1], 195, 0.75, 0.75, 0.7, 0.95, ['popper'], 'The silver king. It will leave the water. Often.'),
  F('alligator_gar', 'Alligator Gar', 'Atractosteus spatula', 'mangrove', 'legendary', [30, 120], [1.4, 2.6], 650, 0.85, 0.85, 0.45, 0.3, ['stink_bait'], 'Armour plated and older than the docks.'),

  // Frostfang Fjord: deep cold water under snow peaks
  F('herring', 'Atlantic Herring', 'Clupea harengus', 'frostfang', 'common', [0.1, 0.6], [0.18, 0.35], 19, 0.12, 0.15, 0.5, 0, ['herring_strip', 'spoon'], 'Silver fuel of the northern sea.'),
  F('atlantic_cod', 'Atlantic Cod', 'Gadus morhua', 'frostfang', 'common', [2, 20], [0.45, 1.2], 86, 0.45, 0.5, 0.2, 0, ['herring_strip'], 'Heavy, honest and hungry.'),
  F('arctic_char', 'Arctic Char', 'Salvelinus alpinus', 'frostfang', 'uncommon', [0.8, 7], [0.35, 0.8], 112, 0.45, 0.45, 0.55, 0.2, ['spoon'], 'Belly the colour of a winter sunrise.'),
  F('atlantic_salmon', 'Atlantic Salmon', 'Salmo salar', 'frostfang', 'uncommon', [2.5, 20], [0.55, 1.2], 185, 0.65, 0.65, 0.6, 0.85, ['spoon'], 'Leaps because going round is for quitters.'),
  F('wolffish', 'Atlantic Wolffish', 'Anarhichas lupus', 'frostfang', 'rare', [3, 18], [0.6, 1.4], 225, 0.6, 0.55, 0.35, 0, ['herring_strip'], 'A face only the deep could love.'),
  F('halibut', 'Atlantic Halibut', 'Hippoglossus hippoglossus', 'frostfang', 'rare', [10, 140], [0.8, 2.2], 390, 0.85, 0.7, 0.2, 0, ['herring_strip', 'deep_rig'], 'Like reeling up a barn door.'),
  F('white_sturgeon', 'White Sturgeon', 'Acipenser transmontanus', 'frostfang', 'legendary', [60, 280], [1.8, 3.4], 1900, 0.92, 0.95, 0.35, 0.45, ['deep_rig'], 'A living fossil with a century of opinions.'),

  // Lantern Harbor: dusk, neon and old stone
  F('mackerel', 'Atlantic Mackerel', 'Scomber scombrus', 'lantern', 'common', [0.3, 1.8], [0.28, 0.55], 85, 0.25, 0.25, 0.75, 0, ['sabiki', 'glow_squid'], 'Tiger stripes on polished steel.'),
  F('red_seabream', 'Red Sea Bream', 'Pagrus major', 'lantern', 'uncommon', [1, 8], [0.35, 0.85], 280, 0.45, 0.45, 0.35, 0, ['sabiki', 'slow_jig'], 'The festival fish: pink, blue-flecked and lucky.'),
  F('lionfish', 'Red Lionfish', 'Pterois volitans', 'lantern', 'uncommon', [0.3, 1.4], [0.22, 0.45], 340, 0.25, 0.25, 0.3, 0, ['slow_jig'], 'Gorgeous. Do not hug.'),
  F('moray_eel', 'Green Moray', 'Gymnothorax funebris', 'lantern', 'uncommon', [3, 20], [0.9, 2.2], 390, 0.65, 0.6, 0.5, 0, ['glow_squid'], 'Lives in the sea wall. Pays no rent.'),
  F('amberjack', 'Greater Amberjack', 'Seriola dumerili', 'lantern', 'rare', [6, 55], [0.7, 1.6], 480, 0.82, 0.8, 0.45, 0.1, ['slow_jig'], 'Pulls like it has somewhere to be.'),
  F('oarfish', 'Giant Oarfish', 'Regalecus glesne', 'lantern', 'legendary', [40, 180], [3.0, 6.5], 5500, 0.8, 0.9, 0.5, 0.1, ['glow_squid'], 'A silver ribbon with a red crown, up from the dark.'),

  // Ember Atoll: black sand under a smoking peak
  F('mahi_mahi', 'Mahi-Mahi', 'Coryphaena hippurus', 'ember', 'common', [4, 25], [0.7, 1.6], 600, 0.6, 0.55, 0.7, 0.7, ['rigged_ballyhoo', 'teaser'], 'Every colour at once.'),
  F('wahoo', 'Wahoo', 'Acanthocybium solandri', 'ember', 'uncommon', [8, 50], [1.0, 2.0], 740, 0.75, 0.6, 0.75, 0.35, ['rigged_ballyhoo'], 'The first run melts reels.'),
  F('yellowfin_tuna', 'Yellowfin Tuna', 'Thunnus albacares', 'ember', 'uncommon', [15, 140], [0.9, 2.0], 1100, 0.85, 0.9, 0.45, 0.15, ['rigged_ballyhoo', 'teaser'], 'A torpedo with golden sickles.'),
  F('sailfish', 'Sailfish', 'Istiophorus platypterus', 'ember', 'rare', [20, 90], [1.7, 3.0], 1650, 0.8, 0.8, 0.7, 0.9, ['teaser'], 'Raises its sail and dares you.'),
  F('blue_marlin', 'Blue Marlin', 'Makaira nigricans', 'ember', 'rare', [90, 450], [2.4, 4.2], 3500, 0.97, 1.0, 0.6, 0.85, ['teaser'], 'The fish people sell their houses to chase.'),
  F('coelacanth', 'Obsidian Coelacanth', 'Latimeria sp.', 'ember', 'legendary', [40, 95], [1.3, 2.0], 13500, 0.88, 0.95, 0.4, 0, ['teaser'], 'Declared extinct. Nobody told it.'),

  // Open water (phase 2)
  F('flying_fish', 'Flying Fish', 'Exocoetus volitans', 'open', 'common', [0.1, 0.8], [0.2, 0.4], 120, 0.15, 0.2, 0.9, 0.9, ['sabiki'], 'Technically airborne.'),
  F('skipjack', 'Skipjack Tuna', 'Katsuwonus pelamis', 'open', 'common', [2, 18], [0.4, 1.0], 400, 0.55, 0.5, 0.6, 0.1, ['sabiki', 'slow_jig'], 'Striped belly, never stops swimming.'),
  F('opah', 'Opah', 'Lampris guttatus', 'open', 'uncommon', [20, 90], [0.8, 1.7], 1600, 0.7, 0.7, 0.3, 0, ['glow_squid'], 'A round red moon with white spots. Warm blooded.'),
  F('giant_grouper', 'Giant Grouper', 'Epinephelus lanceolatus', 'open', 'uncommon', [40, 280], [1.1, 2.6], 1900, 0.92, 0.6, 0.2, 0, ['deep_rig'], 'Inhales the bait, then the afternoon.'),
  F('swordfish', 'Swordfish', 'Xiphias gladius', 'open', 'rare', [60, 400], [2.0, 4.0], 3600, 0.94, 0.95, 0.55, 0.7, ['teaser', 'glow_squid'], 'Brought its own blade.'),
  F('mako_shark', 'Shortfin Mako', 'Isurus oxyrinchus', 'open', 'rare', [60, 450], [1.8, 3.8], 3900, 0.96, 0.9, 0.75, 0.9, ['teaser', 'rigged_ballyhoo'], 'Fastest thing with that many teeth.'),
  F('ocean_sunfish', 'Ocean Sunfish', 'Mola mola', 'open', 'rare', [100, 900], [1.2, 3.0], 2800, 0.7, 0.75, 0.05, 0.05, ['glow_squid'], 'Mostly head. No regrets.'),
  F('bluefin_tuna', 'Atlantic Bluefin Tuna', 'Thunnus thynnus', 'open', 'legendary', [150, 600], [2.0, 3.6], 18000, 1.0, 1.0, 0.5, 0.25, ['teaser'], 'The one the tournaments are really about.'),
];

export const FISH_BY_ID = Object.fromEntries(FISH.map(f => [f.id, f]));

// Junk and treasure. model ids are built by js/fish/junk.js createJunk(id).
const J = (id, name, value, blurb, m, kg, materials) => ({ id, name, value, blurb, m, kg, materials: materials || {} });
export const JUNK = [
  J('boot', 'Old Boot', 2, 'Size eleven. Just the one.', 0.34, 1.4, { cloth: 1 }),
  J('tin_can', 'Rusty Tin Can', 1, 'Label gone. Mystery remains.', 0.12, 0.2, { metal: 1 }),
  J('seaweed', 'Clump of Seaweed', 0, 'It put up no fight at all.', 0.45, 0.6, {}),
  J('tire', 'Bald Tire', 3, 'Far from any road.', 0.65, 8, { plastic: 2 }),
  J('bottle', 'Message in a Bottle', 15, 'There is a note, and a few damp bills.', 0.3, 0.5, { plastic: 1 }),
  J('rubber_duck', 'Rubber Duck', 8, 'Has seen oceans you would not believe.', 0.14, 0.1, { plastic: 1 }),
  J('sock', 'Single Wet Sock', 1, 'The dryer was only ever a cover story.', 0.28, 0.2, { cloth: 1 }),
  J('driftwood_log', 'Waterlogged Timber', 4, 'Good plank in there somewhere.', 0.8, 5, { wood: 3 }),
  J('license_plate', 'Licence Plate', 6, 'SLOP 4U.', 0.3, 0.4, { metal: 2 }),
  J('chest', 'Barnacled Chest', 120, 'It rattles. Oh, it rattles.', 0.55, 12, { wood: 2, metal: 2 }),
];
export const JUNK_BY_ID = Object.fromEntries(JUNK.map(j => [j.id, j]));
export const RARITY = {
  common: { label: 'Common', color: '#cfd8dc', weight: 60 },
  uncommon: { label: 'Uncommon', color: '#6fd38a', weight: 28 },
  rare: { label: 'Rare', color: '#5aa9ff', weight: 10 },
  legendary: { label: 'Legendary', color: '#ffb43d', weight: 1.2 },
};
