// The five islands of phase 1, plus open water. Shared layout rules (every island builder obeys them):
//   * centre of the island at x=0, z=0; sea level y=0; the island fits inside `radius`.
//   * the dock/pier heads out toward +Z from the shore near (0, radius*0.7) and reaches water at least 3 m deep.
//   * the player starts near `spawn` on land, facing +Z (yaw = PI), i.e. looking out to sea past the dock.
//   * the vendor stall stands near `vendor`, facing the spawn/dock side.
//   * the boat is moored beside the far end of the dock.
export const ISLANDS = [
  { id: 'castaway', index: 0, name: 'Castaway Cay', subtitle: 'A speck of white sand and one very old jetty', radius: 34,
    spawn: { x: 0, z: 10 }, vendor: { x: 9, z: 13 },
    vendorName: 'Barnacle Bev', vendorTitle: 'Beachcomber & tackle',
    greetings: ['Washed up, did you? They all do. Sell me fish and we will get you off this sandbar.', 'Cast near the ripples, hon. That is where supper is.', 'Get the best rod, reel and bait I have, and I will find you a boat.'],
    food: { name: 'Coconut & smoked fish', price: 6, restore: 45 },
    passage: { to: 'mangrove', boat: 'Patched Dinghy', price: 140 }, junkRate: 0.14 },
  { id: 'mangrove', index: 1, name: 'Mangrove Hollow', subtitle: 'Root mazes, stilt huts and something very old in the water', radius: 46,
    spawn: { x: 0, z: 14 }, vendor: { x: -10, z: 18 },
    vendorName: 'Old Thibodeaux', vendorTitle: 'Bait shack proprietor',
    greetings: ['Water is brown, fish are not. Watch your line round them roots.', 'That gar took my brother\'s hat in ninety-eight.', 'You want the skiff? Earn the good tackle first, cher.'],
    food: { name: 'Bowl of gumbo', price: 18, restore: 60 },
    passage: { to: 'frostfang', boat: 'Outboard Skiff', price: 560 }, junkRate: 0.13 },
  { id: 'frostfang', index: 2, name: 'Frostfang Fjord', subtitle: 'Black water, snow on the peaks and steam on your breath', radius: 52,
    spawn: { x: 0, z: 16 }, vendor: { x: 11, z: 19 },
    vendorName: 'Sigrun Halvard', vendorTitle: 'Harbour chandler',
    greetings: ['Cold hands, warm coffee, sharp hooks.', 'The sturgeon under the pier is older than this shop.', 'My cruiser is for people with proper gear.'],
    food: { name: 'Fish stew & rye', price: 45, restore: 70 },
    passage: { to: 'lantern', boat: 'Cabin Cruiser', price: 1200 }, junkRate: 0.11 },
  { id: 'lantern', index: 3, name: 'Lantern Harbor', subtitle: 'Paper lanterns, stone quays and lights on the water', radius: 56,
    spawn: { x: 0, z: 20 }, vendor: { x: -12, z: 23 },
    vendorName: 'Mei Tanabe', vendorTitle: 'Night market angler',
    greetings: ['The harbour wakes at dusk. So do the big ones.', 'A silver ribbon as long as a bus. I saw it once. Nobody believes me.', 'Bring me the best catch of the night and we will talk trawlers.'],
    food: { name: 'Hot ramen', price: 140, restore: 80 },
    passage: { to: 'ember', boat: 'Harbour Trawler', price: 3800 }, junkRate: 0.1 },
  { id: 'ember', index: 4, name: 'Ember Atoll', subtitle: 'Black sand, warm rain and a mountain that grumbles', radius: 60,
    spawn: { x: 0, z: 22 }, vendor: { x: 12, z: 25 },
    vendorName: 'Captain Rua', vendorTitle: 'Charter skipper',
    greetings: ['Out here the fish are bigger than your plans.', 'One more season and you will have your own hull. Then the whole ocean is yours.', 'Do not fish angry. Marlin can smell it.'],
    food: { name: 'Seared tuna bowl', price: 450, restore: 90 },
    passage: { to: 'open', boat: 'Your Own Hull', price: 16000 }, junkRate: 0.09 },
];
export const ISLAND_BY_ID = Object.fromEntries(ISLANDS.map(i => [i.id, i]));
export const OPEN_SEA = { id: 'open', index: 5, name: 'The Open Blue', subtitle: 'Your boat, your rules', radius: 0, junkRate: 0.1 };
export const locationInfo = id => ISLAND_BY_ID[id] || OPEN_SEA;
