// The look of every zone theme (zone.js ZONE_LAYOUT names them). Pure data; js/scenery.js, scenery-sky.js,
// scenery-post.js and scenery-weather.js draw it. Three parts:
//   LEVELS    the main levels of the whole picture, by name: retune these first
//   THEMES    what a zone is made of: ground paint, plants, rocks, border, water
//   MOODS     how it is lit and what its air does, joined onto the themes below (DUNGEON_THEMES carry their own)

export const LEVELS = {
  // light: every zone's own numbers are about 1 and are multiplied by these
  key: 5.4,            // the sun or moon
  fill: 0.46,          // the open sky in the shade (even, by which way a surface faces)
  sky: 1.35, skyPanel: 0.9,      // the sky dome: what metal and wet things mirror, and the rest of the shade's light; the pale panel opposite the sun
  exposure: 1.25,
  sat: 1.0,
  water: 1.1,          // the light on lakes and rivers
  // the air
  haze: 1.0, hazeFrom: 0.5,      // distance haze: how much, and where it starts (0 = the middle of the view, 1 = its top edge)
  mist: 1.0, mistMax: 0.42,      // mist on the ground, and the most it may ever cover
  clouds: 1.0,         // drifting cloud shadows
  shafts: 0.42,        // sun through leaves
  shade: 1.0, shadeReach: 0.95,  // the dark where things meet, and how far it reaches (metres)
  airLines: 440,       // the air pass is half the screen, and never taller than this many lines
  // real lights
  glow: 1.0, glowFrom: 1.7,      // bloom, and how bright a thing must be to have any (sunlit white is about 1.4)
  // the grade
  curve: 0.22,         // the S curve: depth in the middle tones
  balance: 0.6,        // how far the eye adapts to the sun's colour by day: 1 = white cloth in the sun is pure white (towns ask for more, late and dark places for less)
  split: 0.18,         // how far shadows and lights lean to the mood's two colours (dusk doubles it)
  green: 0.34,         // the loudest leaf and grass greens are calmed by this much (0 = as painted, neon in the sun)
  floor: 0.035,        // how deep black goes (0 = black)
  moon: 0.28,          // how far the clock's night turns unlit things to moonlight blue
  amber: 0.45,         // how far lamplight and windows are kept amber against that blue
  nightLift: 0.22, duskLift: 0.20,      // a little more light in the picture when the clock is at night or at dusk
  duskCity: 1.0,       // how much of the evening orange is taken off again in the town and the capitals
  duskShade: '#5a4a9a', duskGlow: '#ff9a50', nightShade: '#2c3c8a', nightGlow: '#ffe6c8',
};

const BASE = {
  ground: ['#5f9146', '#74a650', '#4d7c3c'],     // base, big soft patches, small patches
  path: '#c2a880', pathEdge: '#8c8658',          // worn dirt roads and their grassy edge
  plaza: 'cobble', road: 'dirt',                 // surfaces: cobble | pave | asphalt | plank | dirt (paint only)
  fleck: ['#8fc060', '#3f6e34'],                 // tiny painted strokes (light, dark)
  grass: ['#5c9a40', '#86bd52', '#4b8238'], grassN: 1.0, grassH: 1.0,
  trees: [['tree_oak', 4], ['tree_birch', 1]], treeN: 26, treeS: [0.85, 1.3],
  bushes: [['bush', 3], ['fern', 2], ['bush_flower', 1]], bushN: 70,
  rocks: ['rock_m', 'rock_l', 'rock_mossy'], rockTint: '#ffffff',
  litter: [['flowers', 90, ['#ffffff', '#ffe27a', '#ffb0c8']], ['pebbles', 40], ['mushrooms', 14], ['rock_s', 30]],
  border: 'forest', borderTrees: 1.0, borderRocks: 0.25,
  water: ['#58b8c0', '#1f5f86', '#eaf8ff'],      // shallow, deep, foam
  shore: '#b9a878',
  wind: 1,
  relief: { amp: 1 },                            // the painted lie of the land (scenery-ground.js makeRelief): amp, steps (terraces)
  mottle: null,                                  // extra ground blotches: [[colour, how many, radius from, to, alpha], ...]
  grassOwn: 0.24,                                // how far a tuft's colour goes from the ground it stands on toward the theme's grass colours
};
const mk = o => ({ ...BASE, ...o });

const PAINT = {
  // ---- Breadbasket Vale
  farm: mk({ surf: ['meadow', 'soil'], dressing: ['trough', 'chicken', 'wheat_sheaf', 'beehive'],
    paveTint: [1.08, 1.02, 0.92], ground: ['#7da253', '#a3ad5c', '#668f4a'], rows: ['#c9b262', '#94744a'], path: '#bda07a', grass: ['#7aa848', '#b4c060', '#5c9040'],
    trees: [['tree_oak', 3], ['tree_birch', 2]], treeN: 14, bushes: [['bush', 2], ['wheat', 5], ['bush_flower', 2]], bushN: 150,
    litter: [['flowers', 140, ['#ffffff', '#ffe27a', '#ff9a8a']], ['pebbles', 30], ['rock_s', 20]], border: 'hills', borderTrees: 0.6 }),
  downs: mk({ surf: ['grass', 'soil'], dressing: ['trough', 'chicken', 'woodpile', 'beehive'],
    ground: ['#62984a', '#7fb055', '#4f8440'], trees: [['tree_oak', 3], ['tree_willow', 2], ['tree_birch', 1]], treeN: 30,
    bushes: [['bush', 3], ['reeds', 3], ['fern', 1]], bushN: 110, border: 'hills', borderTrees: 0.8, water: ['#6cc4c4', '#256a8c', '#f0fbff'] }),
  ridge: mk({ surf: ['meadow', 'earth'], dressing: ['wheat_sheaf', 'milestone', 'wagon_wreck'],
    ground: ['#a89a56', '#c0aa5c', '#8a8648'], path: '#b89a6a', grass: ['#b8a858', '#d6c06a', '#96904c'], grassH: 1.2, fleck: ['#e0cc7a', '#7a7440'],
    trees: [['tree_dead', 2], ['tree_oak', 1], ['tree_thorn', 1]], treeN: 10, bushes: [['bush_dry', 4], ['wheat', 2]], bushN: 110, rocks: ['rock_m', 'rock_l'],
    litter: [['pebbles', 70], ['rock_s', 60], ['flowers', 30, ['#ffe27a', '#ffb060']]], border: 'cliff', borderTrees: 0.25, borderRocks: 0.8,
    wind: 1.8 }),
  // ---- Sporewood
  glowwood: mk({ surf: ['moss', 'soil'], dressing: ['spore_pod', 'snail', 'fallen_tree'],
    paveTint: [0.74, 1.0, 0.86], ground: ['#3f6a52', '#4d7f66', '#33584a'], path: '#7a7462', pathEdge: '#4a6a56', grass: ['#3f7a5c', '#5aa888', '#2f6048'], fleck: ['#6ad0a8', '#2a4a40'],
    trees: [['tree_mush_teal', 3], ['tree_mush_red', 2], ['tree_mush_purple', 2], ['tree_oak_b', 1]], treeN: 46, treeS: [0.8, 1.5],
    bushes: [['fern', 4], ['glowshrooms', 4], ['mushrooms', 3], ['bush', 1]], bushN: 190, rocks: ['rock_mossy', 'rock_m'],
    litter: [['glowshrooms', 90], ['mushrooms', 60], ['pebbles', 20], ['flowers', 40, ['#8afff0', '#c8a8ff']]], borderTrees: 1.2,
    water: ['#3fd0b8', '#145a6a', '#c8fff4'],
    wind: 0.5 }),
  thicket: mk({ surf: ['moss', 'soil'], dressing: ['snail', 'spore_pod', 'fallen_tree', 'bedroll'],
    ground: ['#4a6a48', '#5f7f52', '#3c5a40'], path: '#7a705a', grass: ['#4f8050', '#78a868', '#3c6842'], fleck: ['#a890d8', '#2e4a36'],
    trees: [['tree_mush_purple', 3], ['tree_mush_red', 3], ['tree_oak_b', 2], ['tree_mush_teal', 1]], treeN: 70, treeS: [0.8, 1.6],
    bushes: [['fern', 4], ['mushrooms', 4], ['bush', 2], ['glowshrooms', 2]], bushN: 220, rocks: ['rock_mossy'],
    litter: [['mushrooms', 110], ['glowshrooms', 40], ['flowers', 30, ['#d8b0ff', '#ffffff']]], borderTrees: 1.4,
    wind: 0.5 }),
  bog: mk({ surf: ['moss', 'earth'], dressing: ['spore_pod', 'snail', 'fallen_tree'],
    ground: ['#4c5c40', '#5f6e48', '#3c4a36'], path: '#6e6450', pathEdge: '#4a5440', grass: ['#5a7044', '#7f9454', '#46583a'], fleck: ['#8aa060', '#2c3828'],
    trees: [['tree_willow', 4], ['tree_dead', 2], ['tree_mush_purple', 1]], treeN: 40, bushes: [['reeds', 6], ['fern', 2], ['mushrooms', 2], ['lilypad', 1]], bushN: 220,
    rocks: ['rock_mossy'], litter: [['mushrooms', 50], ['glowshrooms', 30], ['pebbles', 20]], borderTrees: 1.0,
    water: ['#5a8a5a', '#243c30', '#b8d8a8'], shore: '#4a4a34',
    wind: 0.6 }),
  // ---- Cogspire
  terraces: mk({ surf: ['gravel', 'soil'], dressing: ['ore_pile', 'scaffold', 'woodpile'],
    ground: ['#a49c8c', '#b8ae9a', '#8c8478'], path: '#b0a48e', pathEdge: '#7c766c', plaza: 'pave', paveTint: [1.04, 0.98, 0.9], road: 'pave', grass: ['#7a8a50', '#98a862', '#647444'], grassN: 0.55,
    relief: { amp: 1.15, steps: 4 }, mottle: [['#7a6048', 40, 2, 6, 0.5], ['#5a544c', 26, 1.5, 4, 0.45], ['#74904a', 110, 3, 9, 0.75], ['#cdc0a4', 60, 3, 7, 0.6], ['#b0683c', 30, 1, 3, 0.6]], grassOwn: 0.5,
    fleck: ['#b0a690', '#4e4a42'], trees: [['tree_pine', 3], ['tree_pine_b', 2], ['tree_birch', 1]], treeN: 22, bushes: [['bush_dry', 3], ['bush', 2], ['fern', 1], ['hedge', 1]], bushN: 110, rocks: ['rock_m', 'rock_l'],
    litter: [['pebbles', 90], ['rock_s', 70], ['flowers', 40, ['#ffd27a', '#ff9a50', '#ffffff']]], border: 'cliff', borderTrees: 0.4, borderRocks: 1.0 }),
  slag: mk({ surf: ['earth', 'gravel'], dressing: ['ore_pile', 'drum_fire', 'scaffold'],
    ground: ['#5c5854', '#6c6660', '#4a4644'], path: '#7a7268', pathEdge: '#4c4844', grass: ['#5c6a48', '#788a58', '#4a5840'], grassN: 0.15, fleck: ['#8a847a', '#38342f'],
    trees: [['tree_pine', 3], ['tree_dead', 2]], treeN: 12, bushes: [['bush_dry', 1]], bushN: 20, rocks: ['rock_m', 'rock_l'], rockTint: '#b8b0a8',
    litter: [['pebbles', 110], ['rock_s', 90]], border: 'cliff', borderTrees: 0.3, borderRocks: 1.2 }),
  mines: mk({ surf: ['gravel', 'earth'], dressing: ['scaffold', 'ore_pile', 'drum_fire', 'bedroll'],
    hubPlaza: 'plank', ground: ['#5a5650', '#68625a', '#48443f'], path: '#7c7466', pathEdge: '#4e4a44', road: 'dirt', grass: ['#5c6848', '#74845a', '#4a5440'], grassN: 0.12, fleck: ['#8c867c', '#36322e'],
    trees: [['tree_pine', 2], ['tree_dead', 3]], treeN: 10, bushes: [['bush_dry', 1]], bushN: 16, rocks: ['rock_l', 'rock_m'], rockTint: '#b0a8a0',
    litter: [['pebbles', 120], ['rock_s', 110]], border: 'cliff', borderTrees: 0.2, borderRocks: 1.4 }),
  lots: mk({ surf: ['asphalt', 'gravel'], dressing: ['billboard', 'tire_stack', 'dumpster', 'drum_fire'],
    relief: { amp: 0.15 }, hubPlaza: 'asphalt', ground: ['#63646a', '#6c6d73', '#5a5b61'], path: '#6a6b71', pathEdge: '#5e5f65', plaza: 'asphalt', road: 'asphalt', lot: true, grass: ['#6a8048', '#869a58', '#566a3e'], grassN: 0.1,
    fleck: ['#8e8e92', '#48484c'], trees: [['tree_pine', 1]], treeN: 4, bushes: [['hedge', 2], ['bush_dry', 1]], bushN: 20, rocks: ['rock_m'],
    litter: [['pebbles', 40], ['traffic_cone', 14]], border: 'hills', borderTrees: 0.3, borderRocks: 0.4 }),
  // ---- Rootlands
  steppe: mk({ surf: ['meadow', 'soil'], dressing: ['tusk_arch', 'ox', 'drying_rack', 'cook_pot'],
    plaza: 'dirt', ground: ['#93a04e', '#b0b058', '#7c8c44'], path: '#b09a68', grass: ['#9aa850', '#c8c468', '#7f9044'], grassN: 1.5, grassH: 1.9, fleck: ['#d8d078', '#6a7438'],
    trees: [['tree_thorn', 3], ['tree_oak', 1]], treeN: 8, bushes: [['grass_tall', 8], ['bush_dry', 2]], bushN: 320, rocks: ['rock_m', 'rock_l'],
    litter: [['flowers', 70, ['#ffe27a', '#ff9a50', '#ffffff']], ['pebbles', 30], ['rock_s', 30]], border: 'hills', borderTrees: 0.2, borderRocks: 0.5,
    wind: 1.7 }),
  barrows: mk({ surf: ['grass', 'earth'], dressing: ['ribcage', 'tusk_arch', 'obelisk'],
    ground: ['#6f8c48', '#86a052', '#5a7840'], path: '#a08c62', grass: ['#6f9248', '#92b05a', '#587a3e'], grassN: 1.2, grassH: 1.2,
    trees: [['tree_oak_b', 3], ['tree_oak', 3]], treeN: 34, bushes: [['fern', 2], ['bush', 2], ['grass_tall', 3]], bushN: 130, rocks: ['rock_mossy', 'rock_m'],
    litter: [['flowers', 60, ['#ffffff', '#d8c0ff']], ['mushrooms', 30], ['rock_s', 40]], border: 'hills', borderTrees: 0.9 }),
  mesa: mk({ surf: ['earth', 'sand'], dressing: ['ribcage', 'drying_rack', 'tusk_arch', 'cook_pot'],
    ground: ['#b3764a', '#c88a56', '#9a6040'], path: '#d0a070', pathEdge: '#a06a44', grass: ['#a89a50', '#c8b060', '#8a7c44'], grassN: 0.25, grassH: 0.9, fleck: ['#e0a878', '#7a4a30'],
    trees: [['cactus', 4], ['tree_thorn', 2], ['tree_dead', 1]], treeN: 26, treeS: [0.8, 1.4], bushes: [['bush_dry', 5], ['cactus', 1]], bushN: 90, rocks: ['rock_spire', 'rock_m', 'rock_l'], rockTint: '#e8a070',
    litter: [['pebbles', 90], ['rock_s', 80], ['bones', 10]], border: 'cliff', borderTrees: 0.1, borderRocks: 1.3, cliffColor: ['#a85a38', '#c87a48'] }),
  // ---- Lanternmere
  isle: mk({ surf: ['grass', 'sand'], dressing: ['gull', 'crab', 'rowboat', 'net_rack'],
    ground: ['#6faa62', '#8cc070', '#5a9452'], path: '#d8c898', pathEdge: '#a8b078', plaza: 'plank', paveTint: [0.98, 1.06, 1.12], road: 'dirt', grass: ['#68a858', '#96cc70', '#52904a'], grassN: 1.1,
    trees: [['tree_birch', 3], ['tree_oak', 2]], treeN: 16, bushes: [['bush_flower', 4], ['fern', 2], ['reeds', 2]], bushN: 120, rocks: ['rock_m', 'rock_mossy'],
    litter: [['flowers', 220, ['#ffffff', '#ffd0e8', '#a8e8ff', '#ffe27a']], ['shells', 60], ['pebbles', 30]], border: 'sea', borderTrees: 0, borderRocks: 0.5,
    water: ['#5fd8d8', '#1f6fa8', '#ffffff'], shore: '#e6d8a8' }),
  moonisle: mk({ surf: ['moss', 'sand'], dressing: ['rowboat', 'crab', 'net_rack', 'gull'],
    ground: ['#4a6a78', '#5a8088', '#3c5868'], path: '#9a9cae', pathEdge: '#56707a', plaza: 'plank', grass: ['#4f7a88', '#78a8b0', '#3c6270'], grassN: 1.1, fleck: ['#a8d8e8', '#2c4450'],
    trees: [['tree_birch', 2], ['tree_willow', 2], ['tree_oak', 1]], treeN: 18, bushes: [['bush_flower', 5], ['fern', 2], ['glowshrooms', 2]], bushN: 150, rocks: ['rock_m'],
    litter: [['flowers', 260, ['#c8f4ff', '#e8d0ff', '#ffffff']], ['glowshrooms', 70], ['shells', 30]], border: 'sea', borderTrees: 0, borderRocks: 0.5,
    water: ['#4aa8d8', '#102a5a', '#d8f0ff'], shore: '#a8a890' }),
  reef: mk({ surf: ['sand', 'gravel'], dressing: ['crab', 'gull', 'net_rack', 'rowboat'],
    ground: ['#d8cc98', '#e6dcae', '#c4b884'], path: '#efe6c0', pathEdge: '#cfc490', plaza: 'plank', grass: ['#7ab078', '#a0d090', '#62985e'], grassN: 0.25, fleck: ['#fff4d0', '#a89a6a'],
    trees: [['coral_c', 2], ['tree_birch', 1]], treeN: 10, bushes: [['coral_a', 4], ['coral_b', 4], ['coral_c', 2], ['reeds', 1]], bushN: 190, rocks: ['rock_m'], rockTint: '#e8dcc0',
    litter: [['shells', 160], ['coral_b', 50], ['pebbles', 50]], border: 'sea', borderTrees: 0, borderRocks: 0.6,
    water: ['#6fe8dc', '#1f88b8', '#ffffff'], shore: '#f0e8c0' }),
  // ---- the middle
  wood: mk({ surf: ['grass', 'soil'], dressing: ['fallen_tree', 'cook_pot', 'bedroll', 'milestone'],
    ground: ['#4f8040', '#629650', '#3e6a36'], path: '#96825e', pathEdge: '#5a7444', grass: ['#4f8a40', '#74b054', '#3e7236'], grassN: 1.2,
    trees: [['tree_oak_b', 4], ['tree_oak', 3], ['tree_birch', 1], ['tree_pine', 1]], treeN: 170, treeS: [0.9, 1.5],
    bushes: [['fern', 5], ['bush', 3], ['bush_flower', 1], ['mushrooms', 1]], bushN: 240, rocks: ['rock_mossy', 'rock_m', 'rock_l'],
    litter: [['flowers', 120, ['#ffffff', '#ffe27a', '#d8c0ff']], ['mushrooms', 50], ['pebbles', 30], ['rock_s', 30]], borderTrees: 1.5 }),
  grey: mk({ surf: ['soil', 'earth'], dressing: ['wagon_wreck', 'statue_broken', 'wheat_sheaf'],
    ground: ['#8a8a82', '#9a9a90', '#76766e'], path: '#a8a498', pathEdge: '#7a7a72', grass: ['#8c8c84', '#aaaaa0', '#74746c'], grassN: 0.9, fleck: ['#b8b8ae', '#5c5c56'],
    trees: [['tree_dead', 3], ['tree_oak', 2]], treeN: 22, bushes: [['bush_dry', 3], ['wheat', 2], ['bush', 1]], bushN: 110, treeTint: '#b0b0a8',
    litter: [['pebbles', 50], ['rock_s', 40], ['flowers', 40, ['#d8d8d0']]], border: 'hills', borderTrees: 0.5 }),
  tollroad: mk({ surf: ['grass', 'gravel'], dressing: ['milestone', 'wagon_wreck', 'bedroll', 'cook_pot'],
    hubPlaza: 'pave', ground: ['#7c8a52', '#929a5c', '#687848'], path: '#a09684', pathEdge: '#7a7a5a', plaza: 'pave', road: 'pave', grass: ['#7c9050', '#a0ac60', '#667a44'], grassN: 0.7,
    trees: [['tree_oak', 2], ['tree_pine', 2], ['tree_birch', 1]], treeN: 16, bushes: [['bush', 2], ['bush_dry', 2], ['hedge', 1]], bushN: 70,
    litter: [['pebbles', 60], ['rock_s', 40], ['flowers', 40, ['#ffffff', '#ffe27a']]], border: 'hills', borderTrees: 0.5, borderRocks: 0.4 }),
  salt: mk({ surf: ['sand', 'earth'], dressing: ['ribcage', 'wagon_wreck', 'bedroll'],
    relief: { amp: 0.6 }, ground: ['#d6cdb4', '#e6dfca', '#c4baa0'], path: '#c8b898', pathEdge: '#d0c6ac', plaza: 'plank', cracks: '#a89c84', grass: ['#a8a878', '#c4c490', '#8e8e64'], grassN: 0.08, fleck: ['#f6f0e0', '#a89c84'],
    trees: [['tree_dead', 1]], treeN: 4, bushes: [['bush_dry', 2], ['reeds', 1]], bushN: 40, rocks: ['rock_m'], rockTint: '#e8e0d0',
    litter: [['salt_crystal', 50], ['pebbles', 60], ['shells', 40], ['bones', 6]], border: 'hills', borderTrees: 0, borderRocks: 0.4,
    water: ['#7ac8c8', '#2a6a80', '#ffffff'], shore: '#e8e0c8' }),
  orchard: mk({ surf: ['soil', 'earth'], dressing: ['beehive', 'fallen_tree', 'woodpile'],
    ground: ['#7a7446', '#8e8450', '#66603c'], path: '#96825c', pathEdge: '#6e6844', grass: ['#84804a', '#a89c58', '#6c6a3e'], grassN: 0.9, fleck: ['#c8a858', '#4e4a30'],
    trees: [['tree_apple', 5], ['tree_dead', 1]], treeN: 60, treeGrid: 9, bushes: [['bush_dry', 3], ['fern', 1], ['mushrooms', 1]], bushN: 90,
    litter: [['mushrooms', 40], ['pebbles', 30], ['flowers', 30, ['#e8c0a0']]], border: 'forest', borderTreesList: [['tree_apple', 3], ['tree_dead', 2]], borderTrees: 0.8 }),
  // ---- the Cold Chain
  frost: mk({ surf: ['snow', 'gravel'], dressing: ['sled', 'woodpile', 'fallen_tree', 'cook_pot'],
    hubPlaza: 'plank', paveTint: [0.86, 0.9, 0.98], mottle: [['#b0c4dc', 110, 4, 11, 0.6], ['#ffffff', 90, 3, 8, 0.75], ['#8a94a0', 40, 1.2, 3.4, 0.55], ['#a6d8f0', 40, 2, 5, 0.55]], frozen: true, relief: { amp: 1.5 }, grassOwn: 0.8, ground: ['#dce6ee', '#eef4f8', '#c4d4e0'], path: '#c2d2de', pathEdge: '#d4e0ea', rut: '#8aa0b4', plaza: 'pave', snow: true, grass: ['#b9b490', '#d2ceb0', '#9aa08c'], grassN: 0.34, fleck: ['#ffffff', '#a8c0d0'],
    trees: [['tree_pine_snow', 5], ['tree_dead', 1]], treeN: 46, bushes: [['snow_drift', 3], ['bush_dry', 2]], bushN: 120, rocks: ['rock_snow'],
    litter: [['snow_drift', 50], ['ice_chunk', 14], ['rock_s', 20]], border: 'ice', borderTreesList: [['tree_pine_snow', 1]], borderTrees: 0.9, borderRocks: 0.5,
    water: ['#a8e0f0', '#3f7fa8', '#ffffff'], shore: '#c8dce8' }),
  icebox: mk({ surf: ['snow', 'asphalt'], dressing: ['sled', 'dumpster', 'tire_stack'],
    mottle: [['#b0c4dc', 110, 4, 11, 0.6], ['#ffffff', 90, 3, 8, 0.75], ['#8a94a0', 40, 1.2, 3.4, 0.55], ['#a6d8f0', 40, 2, 5, 0.55]], frozen: true, relief: { amp: 1.5 }, grassOwn: 0.8, hubPlaza: 'pave', ground: ['#d0dce8', '#e4ecf4', '#b4c8d8'], path: '#bccede', pathEdge: '#cedce8', rut: '#8aa0b4', plaza: 'pave', snow: true, cracks: '#8ab0c8', grass: ['#b4b08c', '#ccc8a8', '#98a08c'], grassN: 0.16, fleck: ['#ffffff', '#9ab8cc'],
    trees: [['tree_pine_snow', 3], ['tree_dead', 1]], treeN: 16, bushes: [['snow_drift', 3], ['bush_dry', 1]], bushN: 100, rocks: ['rock_snow'],
    litter: [['snow_drift', 60], ['ice_chunk', 30]], border: 'ice', borderTreesList: [['tree_pine_snow', 1]], borderTrees: 0.2, borderRocks: 0.8,
    wind: 1.6 }),
  glacier: mk({ surf: ['snow', 'gravel'], dressing: ['sled', 'ore_pile', 'obelisk'],
    mottle: [['#b0c4dc', 110, 4, 11, 0.6], ['#ffffff', 90, 3, 8, 0.75], ['#8a94a0', 40, 1.2, 3.4, 0.55], ['#a6d8f0', 40, 2, 5, 0.55]], frozen: true, relief: { amp: 1.5 }, grassOwn: 0.8, ground: ['#cfe0ee', '#e6f0f8', '#a8c8e0'], path: '#b4cce0', pathEdge: '#c6d8e8', rut: '#7a9ab8', plaza: 'pave', snow: true, cracks: '#6aa0c8', grass: ['#b0c4cc', '#d0e0e8', '#94aeb8'], grassN: 0,
    fleck: ['#ffffff', '#88b0d0'], trees: [['ice_spike', 2], ['tree_pine_snow', 1]], treeN: 24, bushes: [['snow_drift', 2], ['ice_chunk', 1]], bushN: 110, rocks: ['rock_snow'],
    litter: [['snow_drift', 50], ['ice_chunk', 40]], border: 'ice', borderTreesList: [['ice_spike', 1]], borderTrees: 0.5, borderRocks: 1.0,
    wind: 2.2 }),
  // ---- the Clearance
  ruins: mk({ surf: ['sand', 'earth'], dressing: ['statue_broken', 'obelisk', 'wagon_wreck'],
    hubPlaza: 'pave', ground: ['#a8946c', '#b8a47a', '#90805c'], path: '#c0ac84', pathEdge: '#9a8a66', plaza: 'pave', road: 'pave', grass: ['#9a9458', '#b8ac68', '#807c4a'], grassN: 0.35, fleck: ['#d8c498', '#6e6044'],
    trees: [['tree_dead', 2], ['tree_thorn', 1]], treeN: 10, bushes: [['bush_dry', 4]], bushN: 80, rocks: ['rock_m', 'rock_l'], rockTint: '#e0d0b0',
    litter: [['pebbles', 110], ['rock_s', 90], ['d_rubble', 40]], border: 'hills', borderTrees: 0.15, borderRocks: 0.9,
    wind: 1.4 }),
  mire: mk({ surf: ['moss', 'soil'], dressing: ['statue_broken', 'fallen_tree', 'spore_pod'],
    ground: ['#56634a', '#667452', '#465240'], path: '#7a7058', pathEdge: '#505a44', plaza: 'plank', grass: ['#5e7448', '#84985a', '#4a5c3c'], fleck: ['#96a868', '#2e382a'],
    trees: [['tree_willow', 3], ['tree_dead', 3]], treeN: 36, bushes: [['reeds', 6], ['fern', 1], ['lilypad', 1], ['mushrooms', 1]], bushN: 200, rocks: ['rock_mossy'],
    litter: [['mushrooms', 40], ['pebbles', 20], ['d_rubble', 16]], borderTrees: 0.9, water: ['#6a8a58', '#2a3a2c', '#c0d4a0'], shore: '#4c4a36',
    wind: 0.6 }),
  ash: mk({ surf: ['earth', 'gravel'], dressing: ['drum_fire', 'scaffold', 'tire_stack'],
    hubPlaza: 'pave', ground: ['#4a403a', '#5a4e46', '#3a322e'], path: '#6a5c50', pathEdge: '#3e3632', plaza: 'pave', grass: ['#5a5046', '#74685a', '#463e38'], grassN: 0.12, fleck: ['#7a6c5e', '#241e1c'],
    trees: [['tree_burnt', 4], ['tree_dead', 1]], treeN: 34, bushes: [['bush_dry', 1]], bushN: 20, rocks: ['rock_m', 'rock_l'], rockTint: '#8a7a70',
    litter: [['pebbles', 70], ['rock_s', 50], ['d_rubble', 50]], border: 'hills', borderTreesList: [['tree_burnt', 1]], borderTrees: 0.7, borderRocks: 0.6,
    wind: 1.2 }),
  // ---- the Last Aisle
  shadow: mk({ surf: ['gravel', 'earth'], dressing: ['obelisk', 'statue_broken'],
    hubPlaza: 'cobble', ground: ['#55556a', '#62627a', '#474758'], path: '#5a5868', pathEdge: '#38384a', plaza: 'cobble', road: 'cobble', grass: ['#44485a', '#606680', '#34384a'], grassN: 0.4, fleck: ['#6a6a88', '#1e1e28'],
    trees: [['tree_dead', 3]], treeN: 16, treeTint: '#6a6a80', bushes: [['bush_dry', 1], ['glowshrooms', 1]], bushN: 40, rocks: ['rock_m'], rockTint: '#8a8aa0',
    litter: [['pebbles', 40], ['glowshrooms', 30]], border: 'void', borderTrees: 0.3, borderRocks: 0.3,
    wind: 0.4 }),
  crater: mk({ surf: ['earth', 'gravel'], dressing: ['obelisk', 'ore_pile', 'ribcage'],
    hubPlaza: 'pave', ground: ['#2e3a36', '#3a4a44', '#242e2c'], path: '#4a5a54', pathEdge: '#2a3632', plaza: 'pave', grass: ['#3a5048', '#567268', '#2c3e38'], grassN: 0, fleck: ['#6ad0b0', '#141c1a'],
    glass: true, trees: [['tree_crystal', 3], ['glass_shards', 2]], treeN: 30, bushes: [['glass_shards', 1]], bushN: 70, rocks: ['rock_m', 'rock_l'], rockTint: '#6a7a78',
    litter: [['glass_shards', 80], ['pebbles', 40], ['rock_s', 40]], border: 'cliff', borderTreesList: [['tree_crystal', 1]], borderTrees: 0.3, borderRocks: 1.2, cliffColor: ['#2a3432', '#3e4c48'] }),
  megastore: mk({ surf: ['asphalt', 'gravel'], dressing: ['billboard', 'dumpster', 'tire_stack', 'drum_fire'],
    relief: { amp: 0 }, hubPlaza: 'asphalt', ground: ['#5c5e66', '#666870', '#52545c'], path: '#64666e', pathEdge: '#565860', plaza: 'asphalt', road: 'asphalt', lot: true, grass: ['#607848', '#7a9058', '#4e643e'], grassN: 0.04,
    fleck: ['#84868e', '#404248'], trees: [['tree_pine', 1]], treeN: 0, bushes: [['hedge', 3]], bushN: 24, rocks: ['rock_m'],
    litter: [['traffic_cone', 20], ['shop_cart', 20], ['pebbles', 20]], border: 'void', borderTrees: 0, borderRocks: 0.1 }),
  // ---- the siege endgame (docs/SIEGE.md): under the shop. Bare swept floor; its walls and wings are js/siege/art/depths.js
  understock: mk({ surf: ['asphalt', 'gravel'], dressing: [], indoor: true, relief: { amp: 0 }, hubPlaza: 'dirt', ground: ['#34343a', '#3c3c42', '#2c2c32'], path: '#403e42', pathEdge: '#323036', plaza: 'dirt', road: 'dirt', grass: ['#3a3c40'], grassN: 0,
    fleck: ['#4a4a50', '#202024'], trees: [['tree_dead', 1]], treeN: 0, bushes: [['fern', 1]], bushN: 0, rocks: ['rock_m'], rockTint: '#6a6a72', litter: [], border: 'void', borderTrees: 0, borderRocks: 0, wind: 0 }),
};

// ---------------------------------------------------------------- moods
// words   the mood in three words: every number under it serves them
// key     [colour, strength] of the sun (or moon); el: how high it stands at noon, degrees
// fill    [colour, strength] of the light from the open sky, which is the colour of the shadows; bounce: light off the ground
// back    the sky overhead (reflections, and what lies beyond the world); haze: [colour, how thick at the top of the view]
// exposure, sat, contrast, vignette, bloom    the grade; shade, glow: the colours its shadows and its lights lean to
// mist    how thick on the ground (0..0.4), mistH: how high (metres), mistColor; shafts: sun through leaves; clouds: cloud shadows
// ao      the shade where things meet; weather: see scenery-weather.js
// tod     1 = the clock runs here, 0 = it is always this hour; night: how dark that hour is (lamps, glows, fireflies)
// balance, split    this zone's own LEVELS.balance, and its share of LEVELS.split
// nightUp a zone with dark ground: this much more light in the picture at night, so its enemies stay easy to see
// city    what changes inside the capital that stands in the middle of the zone (r: its radius)
const MOOD0 = { key: ['#ffe9c4', 1], el: 48, fill: ['#9db9ec', 1], bounce: '#8a8a5c', back: '#8fbce4', haze: ['#b4cde0', 0.15], exposure: 1, sat: 1.06, contrast: 1.02, vignette: 0.20, bloom: 0.5,
  shade: '#4a5aa0', glow: '#ffd890', mist: 0, mistH: 0.7, mistColor: null, shafts: 0, clouds: 0.5, ao: 1, tod: 1, night: 0, weather: [['pollen', '#fff0c0', 60, 'day']] };
export const MOODS = {
  // ---- Breadbasket Vale
  farm: { words: 'golden, buttery, bee-loud', key: ['#ffdc9c', 1.04], el: 46, fill: ['#9ab6ee', 0.95], bounce: '#a09a50', back: '#93c2ea', haze: ['#cfd6c4', 0.14], sat: 1.08, glow: '#ffd070', clouds: 0.5,
    weather: [['pollen', '#ffe9a0', 90, 'day'], ['seeds', '#fff8e4', 14, 'day']], city: { r: 150, balance: 0.68, split: 0.5, glow: '#ffc080', sat: 1.02 } },
  downs: { words: 'fresh, breezy, rain-washed', key: ['#fff0cc', 1.0], el: 50, fill: ['#94b8f4', 1.05], bounce: '#7c9650', back: '#86bdee', haze: ['#bcd6e4', 0.16], sat: 0.98, glow: '#fff0b0', exposure: 0.94, clouds: 0.85, mist: 0.05,
    weather: [['seeds', '#ffffff', 34, 'day'], ['rain', '#dcecff', 260, 'shower']] },
  ridge: { words: 'amber, restless, late', balance: 0.3, key: ['#ffc486', 1.2], el: 23, fill: ['#8c88dc', 1.15], bounce: '#96744a', back: '#d89a78', haze: ['#e8b090', 0.22], exposure: 1.05, sat: 0.94, contrast: 1.05, glow: '#ffb868', shade: '#4c4aa8', clouds: 0.55, tod: 0,
    weather: [['straw', '#f0c878', 46], ['pollen', '#ffc070', 50]] },
  // ---- Sporewood
  glowwood: { words: 'teal, hushed, glowing', key: ['#b4e4d8', 0.50], el: 56, fill: ['#5f9cba', 1.05], bounce: '#4a8a78', back: '#1c3f46', haze: ['#2f6a6c', 0.26], exposure: 1.3, sat: 1.04, bloom: 0.45, shade: '#1f4a86', glow: '#a0ffe0', mist: 0.22, mistH: 0.9, mistColor: '#3f8a8a', shafts: 0.55, clouds: 0, tod: 0, night: 0.75,
    weather: [['spores', '#8affe0', 110], ['fireflies', '#b0ffe8', 16]], city: { r: 150, balance: 0.68, split: 0.5, mist: 0.12, glow: '#d0ffb0' } },
  thicket: { words: 'violet, spongy, secretive', key: ['#ecccff', 0.62], el: 54, fill: ['#8a80cc', 1.05], bounce: '#5c7a5a', back: '#322c4c', haze: ['#5c5088', 0.26], exposure: 1.2, sat: 0.94, bloom: 0.45, shade: '#4a2c90', glow: '#ffc8f0', mist: 0.20, mistH: 0.8, mistColor: '#7a68a8', shafts: 0.6, clouds: 0, tod: 0, night: 0.6,
    weather: [['spores', '#d8a8ff', 120], ['pollen', '#ffd8f8', 40]] },
  bog: { words: 'murky, green, breathing', key: ['#dfe6a8', 0.66], el: 38, fill: ['#7f9a94', 1.0], bounce: '#5c6a3c', back: '#4a5a50', haze: ['#74866a', 0.34], exposure: 1.28, sat: 0.96, bloom: 0.6, shade: '#24504c', glow: '#e4f090', mist: 0.38, mistH: 1.0, mistColor: '#9aa880', shafts: 0.35, clouds: 0, tod: 0, night: 0.45,
    weather: [['fireflies', '#e0ff8a', 34], ['spores', '#b8d890', 40]] },
  // ---- Cogspire
  terraces: { words: 'brassy, crisp, industrious', key: ['#ffd9a0', 1.05], el: 44, fill: ['#9cb0e0', 0.95], bounce: '#a08664', back: '#a0bce0', haze: ['#cfc6bc', 0.14], sat: 1.06, glow: '#ffc470', shade: '#465090', clouds: 0.5,
    weather: [['motes', '#ffe0b0', 50, 'day'], ['embers', '#ffa850', 12]], city: { r: 150, balance: 0.68, split: 0.5, glow: '#ffb050', mist: 0.05 } },
  slag: { words: 'sooty, ochre, smouldering', nightUp: 0.6, key: ['#ffc487', 1.05], el: 40, fill: ['#8c94b8', 0.95], bounce: '#7a5a44', back: '#8a8c98', haze: ['#a08c78', 0.24], sat: 0.98, contrast: 1.04, glow: '#ffa050', exposure: 1.28, shade: '#4a3c60', mist: 0.08, mistColor: '#a89078', clouds: 0.6,
    weather: [['embers', '#ff9a50', 26], ['ash', '#c8beb4', 44]] },
  mines: { words: 'dim, hollow, lamp-lit', key: ['#ffc890', 0.72], el: 34, fill: ['#7f8cbc', 0.95], bounce: '#5c4a3c', back: '#5a6070', haze: ['#646478', 0.30], exposure: 1.32, sat: 0.98, shade: '#34386c', glow: '#ffc070', mist: 0.12, mistColor: '#84849a', clouds: 0, tod: 0, night: 0.45,
    weather: [['grit', '#d8ccb8', 60], ['motes', '#ffe0b0', 50]] },
  lots: { words: 'overcast, sodium, Sunday-empty', nightUp: 0.45, key: ['#ffe4c0', 0.9], el: 52, fill: ['#a3aec8', 1.35], bounce: '#6c6a6a', back: '#a8b2c0', haze: ['#b0b4bc', 0.20], sat: 0.96, contrast: 1.03, shade: '#465478', glow: '#ffcf80', exposure: 1.12, clouds: 0.75,
    weather: [['drizzle', '#d8e4f4', 200, 'shower'], ['grit', '#e0dccc', 26]] },
  // ---- Rootlands
  steppe: { words: 'wide, windy, honeyed', nightUp: 0.2, key: ['#ffe0ac', 1.14], el: 44, fill: ['#98b8ec', 0.92], bounce: '#a89a50', back: '#92c2e8', haze: ['#dcd4a8', 0.17], sat: 0.96, glow: '#ffdc78', exposure: 0.95, clouds: 0.9,
    weather: [['seeds', '#fffbe0', 44, 'day'], ['straw', '#ecd888', 18]], city: { r: 150, balance: 0.68, split: 0.5, glow: '#ffc068', clouds: 0.6 } },
  barrows: { words: 'ancient, loamy, hushed', nightUp: 0.25, key: ['#ffe0ac', 0.92], el: 34, fill: ['#8eaadc', 0.95], bounce: '#6c7440', back: '#88a8c0', haze: ['#a8bca8', 0.24], sat: 1.02, shade: '#34507c', glow: '#ffe0a0', mist: 0.24, mistH: 0.55, clouds: 0.4, shafts: 0.35,
    weather: [['fireflies', '#fff0a0', 18, 'night'], ['motes', '#fff0c8', 70]] },
  mesa: { words: 'baked, copper, shimmering', key: ['#fff0cc', 1.30], el: 58, fill: ['#a4a8e8', 0.90], bounce: '#c07a4c', back: '#b8cce8', haze: ['#f0bc90', 0.18], exposure: 0.8, sat: 0.94, contrast: 1.04, shade: '#5a3c90', glow: '#ffd080', clouds: 0.25,
    weather: [['dust', '#f0b888', 30], ['grit', '#ffd8b0', 40]] },
  // ---- Lanternmere
  isle: { words: 'bright, salty, breezy', key: ['#fff2d0', 1.08], el: 52, fill: ['#90c0f8', 1.05], bounce: '#8aa878', back: '#7ec8f4', haze: ['#b0e0f0', 0.15], sat: 0.96, shade: '#2c60a8', glow: '#fff0b8', exposure: 0.88, clouds: 0.6,
    weather: [['petals', '#ffe0ee', 20], ['motes', '#ffffff', 50, 'day']], city: { r: 150, balance: 0.68, split: 0.5, glow: '#ffe0a8' } },
  moonisle: { words: 'moonlit, silver, dreaming', key: ['#b4ccff', 0.62], el: 50, fill: ['#6478c8', 1.0], bounce: '#4a6078', back: '#1a2a54', haze: ['#30487c', 0.26], exposure: 1.28, sat: 0.70, bloom: 0.5, shade: '#202c7c', glow: '#e0e8ff', mist: 0.18, mistH: 0.6, mistColor: '#6880b8', shafts: 0.35, clouds: 0.35, tod: 0, night: 1,
    weather: [['fireflies', '#c8f0ff', 40], ['petals', '#dce8ff', 22]] },
  reef: { words: 'coral, dazzling, lapping', key: ['#fff0dc', 1.12], el: 56, fill: ['#94ccf6', 1.02], bounce: '#c8b890', back: '#7cd4f2', haze: ['#b8ecf0', 0.14], exposure: 0.74, sat: 0.92, shade: '#2c70a8', glow: '#ffe8c0', clouds: 0.45,
    weather: [['motes', '#ffffff', 40, 'day'], ['glints', '#ffffff', 60, 'day']] },
  // ---- the middle
  wood: { words: 'dappled, deep, green-gold', key: ['#ffe6a4', 1.10], el: 46, fill: ['#86a8d4', 0.92], bounce: '#5a7038', back: '#80b0cc', haze: ['#98bca0', 0.20], sat: 1.06, contrast: 1.03, shade: '#1f5a80', glow: '#ffe890', mist: 0.09, mistH: 0.7, shafts: 1.0, clouds: 0.35,
    weather: [['pollen', '#fff0a8', 100, 'day'], ['fireflies', '#f4ff9c', 30, 'night'], ['leaves', '#b8c060', 9]] },
  grey: { words: 'drained, silent, shrunken', key: ['#f4f0ec', 0.78], el: 36, fill: ['#a8b0c0', 1.15], bounce: '#7c7c78', back: '#aeb2b8', haze: ['#b0b2b6', 0.30], sat: 0.34, contrast: 1.03, shade: '#4a5068', glow: '#e8e4dc', mist: 0.22, mistH: 0.8, mistColor: '#c0c2c8', clouds: 0.6, tod: 0,
    weather: [['ash', '#e4e4e8', 80], ['motes', '#e0e0e8', 40]] },
  tollroad: { words: 'dusty, honest, long-shadowed', nightUp: 0.35, key: ['#ffdca6', 1.02], el: 32, fill: ['#98b0e0', 0.95], bounce: '#94845c', back: '#98bcdc', haze: ['#ccc8b0', 0.18], sat: 1.02, glow: '#ffd890', clouds: 0.6,
    weather: [['dust', '#e8d8b4', 20], ['motes', '#fff0cc', 60, 'day']] },
  salt: { words: 'bleached, thirsty, mirage-white', key: ['#fff6e6', 1.16], el: 60, fill: ['#a6c0f2', 1.05], bounce: '#d0c4a4', back: '#a8d0ec', haze: ['#e8ece8', 0.20], exposure: 0.66, sat: 1.0, contrast: 1.08, shade: '#4870b0', glow: '#fff0d0', clouds: 0.3,
    weather: [['glints', '#ffffff', 110, 'day'], ['dust', '#ffffff', 20]] },
  orchard: { words: 'cidery, rotting, autumnal', key: ['#ffc880', 0.96], el: 27, fill: ['#9c94b8', 0.95], bounce: '#7c6838', back: '#a89a90', haze: ['#b89c70', 0.28], exposure: 1.22, sat: 1.0, shade: '#503c64', glow: '#ffc068', mist: 0.20, mistH: 0.6, mistColor: '#c8a878', shafts: 0.6, clouds: 0.35, tod: 0, night: 0.25,
    weather: [['leaves', '#d88a38', 46], ['motes', '#ffdca0', 60]] },
  // ---- the Cold Chain
  frost: { words: 'crisp, blue-shadowed, breath-white', key: ['#ffeac8', 0.92], el: 28, fill: ['#8cb0f4', 1.05], bounce: '#a8bcd8', back: '#a4c8ee', haze: ['#d4e4f4', 0.22], exposure: 0.72, sat: 1.04, contrast: 1.06, shade: '#2c60c0', glow: '#fff0d8', mist: 0.12, mistH: 0.45, mistColor: '#e4eefa', clouds: 0.4,
    weather: [['snow', '#ffffff', 170], ['glints', '#ffffff', 90, 'day']] },
  icebox: { words: 'howling, steel, shut-down', key: ['#e8ecff', 0.72], el: 30, fill: ['#8cacdc', 1.2], bounce: '#94a8c0', back: '#a4bcd4', haze: ['#ccdae8', 0.34], exposure: 0.84, sat: 0.92, contrast: 1.05, shade: '#385c9c', glow: '#f0f6ff', mist: 0.26, mistH: 0.6, mistColor: '#dce8f4', clouds: 0.6,
    weather: [['drift', '#ffffff', 260], ['snow', '#ffffff', 170]] },
  glacier: { words: 'azure, sheer, thin-aired', key: ['#f4f2ff', 0.98], el: 27, fill: ['#6ea4f8', 1.05], bounce: '#88b4dc', back: '#78b0ec', haze: ['#a8d0f4', 0.28], exposure: 0.72, sat: 0.94, contrast: 1.06, shade: '#1c58d0', glow: '#ffffff', mist: 0.14, mistH: 0.5, mistColor: '#d0e6fc', clouds: 0.45,
    weather: [['snow', '#ffffff', 230], ['glints', '#e0f4ff', 100, 'day']] },
  // ---- the Clearance
  ruins: { words: 'sun-bleached, looted, dust-gold', key: ['#ffe2ac', 1.10], el: 40, fill: ['#a4a8d8', 0.95], bounce: '#a48658', back: '#c0c0c4', haze: ['#e0c490', 0.24], sat: 0.98, contrast: 1.03, shade: '#544a88', glow: '#ffd888', exposure: 0.86, mist: 0.08, mistColor: '#e0c498', clouds: 0.35,
    weather: [['dust', '#ecd09c', 40], ['grit', '#ffe8c0', 60]] },
  mire: { words: 'drizzled, olive, marked-down', key: ['#e8dfa6', 0.66], el: 34, fill: ['#8098a4', 1.05], bounce: '#5c6440', back: '#58685c', haze: ['#7c8a70', 0.34], exposure: 1.3, sat: 0.94, shade: '#2c4a5a', glow: '#f0e498', mist: 0.32, mistH: 0.8, mistColor: '#98a488', shafts: 0.2, clouds: 0.2, tod: 0, night: 0.35,
    weather: [['drizzle', '#d4e4e0', 240], ['fireflies', '#e8ff90', 18]] },
  ash: { words: 'smouldering, rust-red, choking', key: ['#ff9a5c', 0.86], el: 24, fill: ['#7c7ca8', 1.05], bounce: '#6a3c28', back: '#4a3438', haze: ['#74463a', 0.32], exposure: 1.62, sat: 1.0, contrast: 1.03, bloom: 0.7, shade: '#34344c', glow: '#ff9048', mist: 0.16, mistH: 0.8, mistColor: '#8a5444', clouds: 0, tod: 0, night: 0.5,
    weather: [['embers', '#ff8a40', 80], ['ash', '#a89c98', 90]] },
  // ---- the Last Aisle
  shadow: { words: 'ink-violet, weightless, whispering', key: ['#c8b8ff', 0.60], el: 46, fill: ['#6c68b4', 1.0], bounce: '#444460', back: '#1a1828', haze: ['#34305a', 0.34], exposure: 1.45, sat: 0.54, bloom: 0.75, shade: '#3a2490', glow: '#e0d0ff', mist: 0.28, mistH: 0.8, mistColor: '#5a5090', clouds: 0, tod: 0, night: 0.9,
    weather: [['spores', '#b8a0ff', 80], ['ash', '#9890c8', 40]] },
  crater: { words: 'vitreous, sea-green, humming', key: ['#c4ffe6', 0.62], el: 48, fill: ['#4c94a4', 1.0], bounce: '#2c4c48', back: '#122824', haze: ['#24584e', 0.32], exposure: 1.36, sat: 0.9, bloom: 0.45, shade: '#1c3c80', glow: '#c0ffe0', mist: 0.18, mistH: 0.6, mistColor: '#3c8878', clouds: 0, tod: 0, night: 0.85,
    weather: [['spores', '#80ffd0', 80], ['glints', '#b0ffe0', 90]] },
  megastore: { words: 'fluorescent, midnight, abandoned', key: ['#e8ecff', 0.78], el: 52, fill: ['#7c86bc', 0.95], bounce: '#4c4e60', back: '#1e2234', haze: ['#363e5c', 0.30], exposure: 1.4, sat: 0.8, bloom: 0.75, shade: '#28307c', glow: '#f0f4ff', mist: 0.18, mistH: 0.6, mistColor: '#606c94', clouds: 0, tod: 0, night: 0.95,
    weather: [['grit', '#e8f0ff', 50], ['drizzle', '#c8d4f0', 160, 'shower']] },
  // ---- the Understock (its wings: WINGS below)
  understock: { words: 'buried, sodium, endless', key: ['#ffd0a0', 0.7], el: 62, fill: ['#8a86a0', 1.8], bounce: '#4a4048', back: '#0c0b10', haze: ['#1c181c', 0.3], exposure: 1.4, sat: 0.95, bloom: 0.7, shade: '#2a2450', glow: '#ffd8a0', mist: 0, clouds: 0, tod: 0, night: 0.9, weather: [] },
  // ---- Brindlemarket
  town: { words: 'honest, sunny, market-day', city: { r: 500 }, balance: 0.75, exposure: 0.92, split: 0.5, key: ['#ffefd2', 1.05], el: 46, fill: ['#98b8f0', 0.98], bounce: '#a09070', back: '#90c2ec', haze: ['#c4d4dc', 0.14], sat: 1.07, glow: '#ffe0ac', clouds: 0.5, mist: 0.02,
    weather: [['motes', '#fff0c8', 60, 'day'], ['petals', '#ffd8e4', 12]] },
};
// A mood as the fields scenery.js reads. The fourth entry of tint is the mood itself: scenery-post.js takes the shade,
// the air and the weather from it. (scenery.js's own particles and cloud plane are off: fxN 0, clouds 0.)
function lit(paint, mood) {
  const m = { ...MOOD0, ...mood }, L = LEVELS;
  return { ...paint, sky: m.back, fog: m.haze[0], fogTop: m.haze[1] * L.haze, hemi: [m.fill[0], m.bounce, m.fill[1] * L.fill], sun: [m.key[0], m.key[1] * L.key], sunEl: m.el,
    exposure: m.exposure * L.exposure, sat: m.sat * L.sat, contrast: m.contrast, vignette: m.vignette, bloom: m.bloom, tint: [1, 1, 1, m], tod: m.tod, night: m.night, clouds: 0, fx: 'fireflies', fxN: 0, fxColor: '#ffffff' };
}
export const THEMES = {};
for (const [k, paint] of Object.entries(PAINT)) THEMES[k] = lit(paint, MOODS[k]);

// The look of each wing of the Understock, eased into as the hero walks in (scenery.js mood()). fogTo: from where to where the
// haze thickens, metres; stars: how much of a night sky stands over it.
const UNDER = MOODS.understock, wing = (o, fogTo = [34, 190], stars = 0) => ({ ...lit(PAINT.understock, { ...UNDER, ...o }), fogNear: fogTo[0], fogFar: fogTo[1], stars });
export const WINGS = {
  dock: wing({ key: ['#ffb060', 0.95], fill: ['#a08c80', 1.9], bounce: '#5a4230', back: '#120d0a', haze: ['#2e1f14', 0.3], shade: '#2a2848', glow: '#ffb858' }),
  sun: wing({ key: ['#ffe0a0', 1.05], el: 58, fill: ['#b8c4f0', 1.25], bounce: '#c8a870', back: '#8cb4e8', haze: ['#f0dcb0', 0.2], exposure: 0.92, sat: 1.04, shade: '#6a5a98', glow: '#fff0b8', night: 0, mist: 0.22, mistH: 0.8, mistColor: '#fff4dc', shafts: 0.6, clouds: 0.4, weather: [['motes', '#fff0c0', 60]] }, [50, 230]),
  fungal: wing({ key: ['#90f0dc', 0.6], fill: ['#4c98a0', 1.9], bounce: '#24504c', back: '#04100f', haze: ['#0c2c2c', 0.3], shade: '#183c70', glow: '#90ffe0', mist: 0.24, mistH: 0.7, mistColor: '#3c9088', weather: [['spores', '#80ffe0', 90]] }, [24, 150]),
  astral: wing({ key: ['#b8c0ff', 0.8], fill: ['#7070c4', 2.3], bounce: '#302c58', back: '#03030a', haze: ['#080818', 0.3], shade: '#30208c', glow: '#d8d0ff', weather: [['motes', '#c0c8ff', 60]] }, [60, 260], 1),
  bone: wing({ key: ['#e8f0ff', 0.85], fill: ['#98a4b8', 1.6], bounce: '#6c6c70', back: '#14161a', haze: ['#4a5058', 0.3], sat: 0.62, shade: '#38486c', glow: '#f0f0e8', mist: 0.2, mistH: 0.6, mistColor: '#a0a8b4', weather: [['ash', '#e4e4e8', 40]] }, [28, 170]),
  office: wing({ key: ['#ff8070', 0.75], fill: ['#8c5c68', 1.9], bounce: '#481c1c', back: '#0a0304', haze: ['#280a0a', 0.3], shade: '#401040', glow: '#ff9070', mist: 0.12, mistColor: '#702020', weather: [['embers', '#ff5030', 30]] }, [30, 180]),
};

// Brindlemarket (the town)
export const TOWN_THEME = lit(mk({ ground: ['#6c9a50', '#84ac5c', '#5b8746'], path: '#bfa57e', plaza: 'cobble', road: 'cobble', grass: ['#5fa044', '#8cc458', '#4c8a3a'], grassN: 1.0,
  trees: [['tree_oak', 3], ['tree_birch', 2], ['tree_oak_b', 1]], treeN: 0, bushes: [['bush', 2], ['bush_flower', 3], ['hedge', 1]], bushN: 60,
  litter: [['flowers', 160, ['#ffffff', '#ffe27a', '#ffb0c8', '#ff9a8a']]], border: 'forest', borderTrees: 1.0, water: ['#62c0cc', '#225f8c', '#f0fbff'] }), MOODS.town);

// Dungeon instances, by world.js dungeon id. props: against the far walls (zone.js dressFloor gives the big ones
// collision); decals: flat marks on the floor (stain crack spill puddle scorch moss frost straw); litter: small
// things you walk over; spill: the colour of spilled goods / frost.
const DUN = {
  props: [['barrel', 3], ['crates', 2], ['d_shelf', 2], ['d_rubble', 2], ['sacks', 1]], glow: 'glow_fire' };
const DEEP = {
  default: DUN,
  dun_root_cellar: { ...DUN, decals: [['stain', 4], ['crack', 3], ['spill', 3], ['straw', 3], ['puddle', 1]], spill: '#f2e8cc', litter: [['pebbles', 3], ['d_rubble', 1], ['sacks', 1], ['mushrooms', 1]], props: [['barrel', 4], ['d_shelf', 3], ['sacks', 3], ['d_roots', 4], ['crates', 2], ['d_rubble', 1]] },
  dun_fungal_deeps: { ...DUN, decals: [['moss', 6], ['puddle', 3], ['crack', 2], ['stain', 2]], litter: [['mushrooms', 3], ['glowshrooms', 2], ['pebbles', 1]],
    props: [['glowshrooms', 6], ['mushrooms', 4], ['d_roots', 3], ['tree_mush_teal', 1], ['d_rubble', 1]] },
  dun_bone_pantry: { ...DUN, decals: [['crack', 4], ['stain', 4], ['spill', 2]], spill: '#d8d0e4', litter: [['bones', 4], ['d_rubble', 1], ['pebbles', 1]],
    props: [['bones', 5], ['d_shelf', 4], ['gravestone', 2], ['barrel', 2], ['d_rubble', 2]] },
  dun_ember_warehouse: { ...DUN, decals: [['scorch', 5], ['crack', 3], ['stain', 3]], litter: [['d_rubble', 2], ['pebbles', 2]],
    props: [['d_pallet', 5], ['crates', 3], ['barrel', 2], ['slag_heap', 1], ['pallet', 2]] },
  dun_freezer_aisle: { ...DUN, decals: [['frost', 6], ['crack', 3], ['puddle', 2]], spill: '#eaf6ff', litter: [['snow_drift', 3], ['pebbles', 1]],
    props: [['ice_chunk', 4], ['ice_spike', 3], ['d_pallet', 2], ['crates', 2], ['snow_drift', 3]], glow: 'glow_ice' },
  dun_lost_and_found: { ...DUN, decals: [['stain', 3], ['crack', 3], ['spill', 2], ['straw', 1]], spill: '#e0d4f0', litter: [['pebbles', 2], ['d_rubble', 1], ['bones', 1]],
    props: [['crates', 4], ['d_shelf', 4], ['sacks', 2], ['barrel', 2], ['shop_cart', 2]] },
  raid_grand_closing: { ...DUN, decals: [['crack', 3], ['stain', 3], ['puddle', 2], ['scorch', 1]], litter: [['traffic_cone', 2], ['pebbles', 2], ['d_rubble', 1]],
    props: [['shop_cart', 4], ['d_pallet', 4], ['d_shelf', 3], ['crates', 2], ['traffic_cone', 2]], glow: 'glow_white' } };
// Their light. Torches are the key down here: a warm pool every few steps against stone that is nearly neutral, so the
// goods, the enemies and the loot keep their own colours. floor, wall: the tint of the stone (white = as modelled);
// torch, torchI: their colour and strength; hero: the lantern you carry; hemi, key: what little light the hall itself has;
// bg, fog: the dark beyond. The other fields are a mood's (above).
const DARK0 = { floor: '#e8e4e0', wall: '#ece8e4', rock: '#201e23', torch: '#ffa040', torchI: 34, hero: ['#ffecd2', 5.8], hemi: ['#8c92b8', '#4a4048', 1.25], key: ['#b4bce0', 1.1], bg: '#07060a', haze: ['#0b0a10', 0.75],
  exposure: 1.42, sat: 1.0, contrast: 1.04, vignette: 0.34, bloom: 0.7, shade: '#36385e', glow: '#ffc880', mist: 0, mistH: 0.5, mistColor: null, shafts: 0, clouds: 0, ao: 1.25, tod: 0, night: 1, weather: [['motes', '#ffd8a0', 60]] };
export const DUNGEON_MOODS = {
  default: { words: 'dark, cold, torch-lit' },
  dun_root_cellar: { words: 'earthy, cosy, cobwebbed', floor: '#e6d6be', wall: '#ecdcc6', rock: '#26201b', torch: '#ffae58', hemi: ['#9c96a0', '#5c4a38', 1.3], key: ['#d0c4b8', 1.0], glow: '#ffcc88', shade: '#403b55', weather: [['motes', '#ffe0a8', 90]] },
  dun_fungal_deeps: { words: 'wet, luminous, spored', floor: '#c0d4c8', wall: '#c4d8cc', rock: '#121f1d', torch: '#7af0c8', torchI: 28, hero: ['#ffecd2', 5.8], hemi: ['#6a98a4', '#2c443c', 1.25], key: ['#8cc8c0', 1.0], bg: '#050c0b', haze: ['#0a1614', 0.75], shade: '#26405a', glow: '#c0ffd8',
    mist: 0.30, mistH: 0.6, mistColor: '#2c6058', weather: [['spores', '#8affe0', 110], ['fireflies', '#c8ffb0', 10]] },
  dun_bone_pantry: { words: 'pale, violet, picked-clean', floor: '#dcd6d8', wall: '#e0dadc', rock: '#1e1d26', torch: '#c4a0ff', torchI: 30, hero: ['#ffecd2', 6.1], hemi: ['#8480ac', '#38323c', 1.25], key: ['#b4acd8', 1.0], bg: '#07060c', haze: ['#0c0a14', 0.75], shade: '#3b3267', glow: '#f4e4ff',
    mist: 0.14, mistColor: '#5c5480', weather: [['motes', '#d8ccff', 70]] },
  dun_ember_warehouse: { words: 'scorched, stacked, furnace-warm', floor: '#d8ccc4', wall: '#d4c4b8', rock: '#231813', torch: '#ff7e34', torchI: 40, hero: ['#ffecd2', 5.4], hemi: ['#8c84a0', '#6c3c28', 1.2], key: ['#e8b898', 0.9], bg: '#0a0504', haze: ['#140a08', 0.75], shade: '#3f3059', glow: '#ffa858',
    weather: [['embers', '#ff8a40', 60], ['ash', '#a09490', 50]] },
  dun_freezer_aisle: { words: 'blue, brittle, humming', floor: '#d0dee8', wall: '#d4e4ee', rock: '#19222c', torch: '#a4dcff', torchI: 30, hero: ['#ffecd2', 5.8], hemi: ['#7ca0d0', '#34445c', 1.3], key: ['#b8d4f4', 1.1], bg: '#060a10', haze: ['#0a1018', 0.75], shade: '#324882', glow: '#f0faff',
    mist: 0.26, mistH: 0.4, mistColor: '#6888ac', weather: [['snow', '#e8f4ff', 60], ['glints', '#d0f0ff', 60]] },
  dun_lost_and_found: { words: 'mislaid, lilac, dreamlike', floor: '#dcd4e0', wall: '#e0d8e8', rock: '#1f1b28', torch: '#e0a8ff', torchI: 30, hero: ['#ffecd2', 5.8], hemi: ['#8c80b8', '#3c3044', 1.25], key: ['#c0b0e0', 1.0], bg: '#07050c', haze: ['#0c0914', 0.75], shade: '#463373', glow: '#ffd8f4',
    mist: 0.16, mistColor: '#5c4880', weather: [['spores', '#d8b8ff', 70], ['petals', '#c8b8e0', 10]] },
  raid_grand_closing: { words: 'stark, fluorescent, final', floor: '#e4e4e8', wall: '#e0e2e8', rock: '#1e2027', torch: '#f4f6ff', torchI: 34, hero: ['#ffecd2', 5.8], hemi: ['#949cc0', '#40424c', 1.3], key: ['#d8deff', 1.2], bg: '#07080c', haze: ['#0c0e16', 0.75], shade: '#313966', glow: '#ffffff', sat: 1.02,
    mist: 0.08, mistColor: '#6c7490', weather: [['motes', '#ffffff', 60]] },
};
export const DUNGEON_THEMES = {};
for (const [k, d] of Object.entries(DUNGEON_MOODS)) {
  const { bg, haze, ...m } = { ...DARK0, ...d };
  DUNGEON_THEMES[k] = { ...(DEEP[k] || DUN), floor: m.floor, wall: m.wall, rock: m.rock, torch: m.torch, torchI: m.torchI, hero: m.hero, hemi: m.hemi, key: m.key, bg, fog: haze[0], fogTop: haze[1],
    exposure: m.exposure * LEVELS.exposure, sat: m.sat * LEVELS.sat, contrast: m.contrast, vignette: m.vignette, bloom: m.bloom, tint: [1, 1, 1, m], fx: 'motes', fxN: 0, fxColor: '#ffffff' };
}
