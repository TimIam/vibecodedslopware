// The world of the Long Counter: races, regions, zones, monsters, dungeons, the Two Rocks, quest data and the
// XP curve. Pure data plus small helpers (item names from items.js). No DOM; imports the zones' quest lines (js/quest-lines.js) and the water's
// monsters (js/world-water.js, js/swim.js): loads in the browser and in node.
//
// Binding numbers come from docs/SHARED-IDS.md (max level 25, groups of 6, dungeons at 5/10/15/20/25,
// CC lasts 2.5x on monsters). The story (acts, gods, Grubb, Vane, Nox) is js/story.js + docs/STORY.md; this
// file places it on the map. Human-readable guide: docs/WORLD.md. Checks: node tools/world-check.mjs
//
// Rules this file keeps (and world-check asserts):
// - Every zone's own quests, with the kills they ask for, take you from its bottom level to its top, and then on to the
//   next zone (js/quest-lines.js, checked by tools/quest-lines.test.mjs). About half of that XP is still the kills.
// - Every zone is reachable from every race's start; every level 1-25 has a zone in safe reach for every race.
// - Every dungeon boss has mechanics that need a tank, a healer and crowd control, and its HP is set so a
//   solo player of its level cannot beat the enrage timer.

import { MATERIALS, FARM_NAMES } from './items.js';
import { WATER_MONSTERS } from './world-water.js';
import { waterKind } from './swim.js';
import { GIVERS, LINES, ROADS_ON, TEXTS } from './quest-lines.js';
import { SIEGE_ZONES, DEPTHS } from './siege/data.js';
import { SIEGE_MONSTERS } from './siege/monsters.js';

export const MAX_LEVEL = 25;
export const GROUP_SIZE = 6;
export const RAID_SIZE = 12;          // the raid is two groups of 6
export const CC_KINDS = ['stun', 'root', 'snare', 'mez', 'fear'];
export const CC_MONSTER_MULT = 2.5;   // CC on monsters lasts this many times the base (players get the base)
// A monster's resistance to one CC kind: normal = full duration, resist = half, immune = none.
export const CC_RESIST_MULT = { normal: 1, resist: 0.5, immune: 0 };
export const CONTINENT = 'The Long Counter';

// ---------------------------------------------------------------------------------------------
// Races. Perks are small and mostly flavor: nothing a min-maxer has to pick for.
// city/proprietor match js/story.js RACES.
export const RACES = [
  {
    id: 'hearthfolk', name: 'Hearthfolk', region: 'breadbasket_vale', city: 'crumbton', startZone: 'furrowfield', proprietor: 'mother_tally',
    lore: 'Humans of the mill and market towns. They invented the receipt, the rain check and "we close in five minutes," and they pray to Mother Tally for fair weight.',
    perk: { id: 'haggle', name: 'Born Haggler', text: 'NPC vendors pay 16% of fair price instead of 15%.' },
  },
  {
    id: 'mosskin', name: 'Mosskin', region: 'sporewood', city: 'mulch_halls', startZone: 'gillshade_glen', proprietor: 'old_returns',
    lore: 'Patient fungal folk who grow their halls and remember everything through the mycelium. Old Returns promised them that whatever is given comes back.',
    perk: { id: 'spore_sense', name: 'Spore Sense', text: 'Herb nodes show on the minimap from 20% farther away.' },
  },
  {
    id: 'brassborn', name: 'Brassborn', region: 'cogspire', city: 'gearhold', startZone: 'tinker_terraces', proprietor: 'the_gearwright',
    lore: 'Clockwork dwarves wound up by their ancestors. Under Gearhold the Inventory Engine counts every object in the world, and the Brassborn have never let it be wrong.',
    perk: { id: 'oil_change', name: 'Self-Oiling', text: 'Gear repair costs 5% less. You tick softly when idle.' },
  },
  {
    id: 'tuskling', name: 'Tusklings', region: 'rootlands', city: 'snoutfall', startZone: 'tuskgrass_plains', proprietor: 'haggla',
    lore: 'Boar-folk of the open steppe, famous noses, famous appetites. Haggla of the Open Hand taught them that a good deal is one both sides walk away from.',
    perk: { id: 'truffle_snout', name: 'Truffle Snout', text: '3% chance to dig up a bonus herb or truffle when gathering.' },
  },
  {
    id: 'glimmerfae', name: 'Glimmerfae', region: 'lanternmere', city: 'wickhaven', startZone: 'dewdrop_isle', proprietor: 'the_lamplighter',
    lore: 'Hand-high fae who keep the Lamplighter\'s lanterns lit. They sell by candlelight and insist the prices look better that way.',
    perk: { id: 'featherfall', name: 'Featherfall', text: 'You drift instead of falling and glow faintly at night.' },
  },
];

// ---------------------------------------------------------------------------------------------
// Regions. Five home regions around the Middling Wood at the center; the Shrinking Marches ring the wood as the
// contested middle band; the Cold Chain (north), the Clearance (south) and the Last Aisle (south-east) are the
// high-level frontier. The Lanternmere Isles lie off the south-west coast.
export const REGIONS = [
  { id: 'breadbasket_vale', name: 'The Breadbasket Vale', home: 'hearthfolk', where: 'west', text: 'Rolling wheat, mill towns and hedgerows. The continent eats what the Vale grows.' },
  { id: 'sporewood', name: 'Sporewood', home: 'mosskin', where: 'north-west', text: 'A forest of trees and toadstools of the same height, lit by glowing gills.' },
  { id: 'cogspire', name: 'The Cogspire Mountains', home: 'brassborn', where: 'north-east', text: 'Terraced peaks of foundries, rail lifts and steam vents. Vane Consolidated has bought up the foothills.' },
  { id: 'rootlands', name: 'The Rootlands Steppe', home: 'tuskling', where: 'east', text: 'Tallgrass, barrow mounds and red mesas, crossed by caravan trails.' },
  { id: 'lanternmere', name: 'The Lanternmere Isles', home: 'glimmerfae', where: 'south-west sea', text: 'Lighthouse islands joined to the mainland by lantern ferries up the Middle River.' },
  { id: 'middling_wood', name: 'The Middling Wood', home: null, where: 'center', text: 'Where all five regions meet. In a clearing are two rocks, the oldest things in the world, and a beast that walks between them. Brindlemarket grew up beside its path.' },
  { id: 'shrinking_marches', name: 'The Shrinking Marches', home: null, where: 'ring around the center', text: 'The contested middle lands where all five regions border. The Shrink drains the color out of everything, Vane sells weapons to every side, and on PvP servers this is where open war begins.' },
  { id: 'cold_chain', name: 'The Cold Chain', home: null, where: 'north', text: 'Glaciers out to the edge of the world. Things are "held for later" here, in the Walk-In.' },
  { id: 'the_clearance', name: 'The Clearance', home: null, where: 'south', text: 'A ruined trade empire sunk into dust and swamp. Everything here was marked down, then marked out.' },
  { id: 'last_aisle', name: 'The Last Aisle', home: null, where: 'south-east', text: 'The scorched end of the continent, where Vane Consolidated\'s flagship store stands open all night.' },
];

// ---------------------------------------------------------------------------------------------
// Cities. Each race's capital has a market district with shop plots; Brindlemarket is the neutral grand market
// beside the Two Rocks (a sanctuary: no PvP inside its walls on any server) where most players keep their shop.
export const CITIES = [
  { id: 'crumbton', name: 'Crumbton', zone: 'furrowfield', race: 'hearthfolk', text: 'A mill town around Miller Dunnet\'s great wheel, where the flour sacks empty overnight.' },
  { id: 'mulch_halls', name: 'The Mulch Halls', zone: 'gillshade_glen', race: 'mosskin', text: 'Halls grown inside one enormous shelf fungus, a hundred floors of gills and lanterns over the compost heaps.' },
  { id: 'gearhold', name: 'Gearhold', zone: 'tinker_terraces', race: 'brassborn', text: 'A city of terraces over the Inventory Engine, which counts every object in the world.' },
  { id: 'snoutfall', name: 'Snoutfall', zone: 'tuskgrass_plains', race: 'tuskling', text: 'Sod longhouses around a warm mud spring and the steppe\'s biggest open-air market.' },
  { id: 'wickhaven', name: 'Wickhaven', zone: 'dewdrop_isle', race: 'glimmerfae', text: 'Piers and lighthouses stacked on a sea stack, every window a candle, fewer every night.' },
  { id: 'brindlemarket', name: 'Brindlemarket', zone: 'middling_wood', race: null, sanctuary: true, text: 'Auntie Brindle\'s market at the edge of the Middling Wood, built beside the one road in the world that has never moved: Grubb\'s path. The best foot traffic and the highest rent.' },
];

// ---------------------------------------------------------------------------------------------
// Gathering nodes. Ids are js/items.js MATERIALS (world-check cross-checks them). Tiers run with level bands:
// tier 1 for levels 1-5, 2 for 6-10, 3 for 11-15, 4 for 16-20, 5 for 21-25.
export const tierForLevel = L => Math.min(5, Math.max(1, Math.ceil(L / 5)));
const matNamed = name => Object.values(MATERIALS).find(m => m.name === name).id;
export const GATHER = {
  herbs: [ // herbalism
    { id: 'cellar_thyme', name: 'Cellar Thyme', tier: 1 },
    { id: 'sporecap_sage', name: 'Sporecap Sage', tier: 2 },
    { id: 'gravebloom', name: 'Gravebloom', tier: 3 },
    { id: 'emberleaf', name: 'Emberleaf', tier: 4 },
    { id: 'frostmint', name: 'Frostmint', tier: 5 },
  ],
  wood: [ // lumberjacking: trees you fell
    { id: 'crate_pine', name: 'Cratewood', tier: 1 },
    { id: 'mossbark', name: 'Mossbark', tier: 2 },
    { id: 'boneash_wood', name: 'Bonewood', tier: 3 },
    { id: 'ember_oak', name: 'Emberwood', tier: 4 },
    { id: 'lanternwood', name: 'Lanternwood', tier: 5 },
  ],
  // farming: what grows wild. crops are dug up or picked, fruit comes off wild fruit trees
  crops: FARM_NAMES.flatMap(([root, crop], i) => [root, crop].map(name => ({ id: matNamed(name), name, tier: i + 1 }))),
  fruit: FARM_NAMES.map(([, , , fruit], i) => ({ id: matNamed(fruit), name: fruit, tier: i + 1 })),
  ore: [ // mining: ore and gems
    { id: 'tin_scrap', name: 'Tin Scrap', tier: 1 }, { id: 'cloudy_quartz', name: 'Cloudy Quartz', tier: 1, gem: true },
    { id: 'copper_coil', name: 'Copper Coil', tier: 2 }, { id: 'spore_amber', name: 'Spore Amber', tier: 2, gem: true },
    { id: 'iron_rebar', name: 'Iron Rebar', tier: 3 }, { id: 'bone_opal', name: 'Bone Opal', tier: 3, gem: true },
    { id: 'emberite_ore', name: 'Emberite Ore', tier: 4 }, { id: 'fire_garnet', name: 'Fire Garnet', tier: 4, gem: true },
    { id: 'frostsilver_ore', name: 'Frostsilver Ore', tier: 5 }, { id: 'frost_sapphire', name: 'Frost Sapphire', tier: 5, gem: true },
  ],
  // Skinning: off beast, vermin, dragonkin and Shrunken corpses; the tier follows the monster's level.
  skins: [
    { id: 'scrappy_hide', name: 'Scrappy Hide', tier: 1 }, { id: 'spongy_hide', name: 'Spongy Hide', tier: 2 },
    { id: 'grave_hide', name: 'Grave Hide', tier: 3 }, { id: 'scorched_hide', name: 'Scorched Hide', tier: 4 },
    { id: 'frostfur_hide', name: 'Frostfur Hide', tier: 5 },
  ],
};

// ---------------------------------------------------------------------------------------------
// Goods: the shop stock monsters drop. The first seven match js/data.js GOODS (same ids, same fair price);
// the rest are new. kind = which fixture holds them (dry shelf, produce bin, chilled fridge).
export const WORLD_GOODS = {
  slime_jelly: { name: 'Slime Jelly', kind: 'chilled', fair: 12 },
  bat_wings: { name: 'Bat Wings', kind: 'chilled', fair: 18 },
  mushroom_caps: { name: 'Mushroom Caps', kind: 'produce', fair: 10 },
  bone_meal: { name: 'Bone Meal', kind: 'dry', fair: 15 },
  ecto_soda: { name: 'Ectoplasm Soda', kind: 'chilled', fair: 25 },
  dragon_pepper: { name: 'Dragon Pepper', kind: 'produce', fair: 40 },
  mimic_teeth: { name: 'Mimic Teeth', kind: 'dry', fair: 60 },
  rat_tails: { name: 'Rat Tails (by the dozen)', kind: 'dry', fair: 6 },
  flour_sacks: { name: 'Flour Sacks', kind: 'dry', fair: 8 },
  crow_eggs: { name: 'Crowbird Eggs', kind: 'chilled', fair: 9 },
  honeycomb: { name: 'Wasp Honeycomb', kind: 'dry', fair: 14 },
  spore_flour: { name: 'Spore Flour', kind: 'dry', fair: 13 },
  gear_grease: { name: 'Gearbox Grease', kind: 'dry', fair: 16 },
  clockwork_springs: { name: 'Clockwork Springs', kind: 'dry', fair: 22 },
  truffles: { name: 'Boar Truffles', kind: 'produce', fair: 30 },
  thorn_jerky: { name: 'Thornhog Jerky', kind: 'dry', fair: 19 },
  glow_nectar: { name: 'Glowfly Nectar', kind: 'chilled', fair: 20 },
  lantern_oil: { name: 'Lantern Oil', kind: 'dry', fair: 12 },
  kelp_crisps: { name: 'Reef Kelp Crisps', kind: 'dry', fair: 11 },
  sea_salt: { name: 'Lanternmere Sea Salt', kind: 'dry', fair: 9 },
  fae_gossamer: { name: 'Fae Gossamer', kind: 'dry', fair: 35 },
  woodland_honey: { name: 'Middling Honey', kind: 'dry', fair: 16 },
  contraband_candy: { name: 'Contraband Candy', kind: 'dry', fair: 28 },
  grey_lint: { name: 'Grey Lint', kind: 'dry', fair: 14 },
  orchard_cider: { name: 'Wilted Cider', kind: 'chilled', fair: 26 },
  dust_fluff: { name: 'Dust Bunny Fluff', kind: 'dry', fair: 20 },
  frost_cream: { name: 'Yeti Cream', kind: 'chilled', fair: 32 },
  ice_cubes: { name: 'Everfrost Cubes', kind: 'chilled', fair: 38 },
  mire_eels: { name: 'Mire Eels', kind: 'chilled', fair: 30 },
  ember_coals: { name: 'Ember Briquettes', kind: 'dry', fair: 34 },
  vanishing_crumbs: { name: 'Vanishing Crumbs', kind: 'dry', fair: 45 },
  crater_glass: { name: 'Crater Glass', kind: 'dry', fair: 55 },
  golden_coupon: { name: 'Gilded Coupon', kind: 'dry', fair: 120 },
};

// ---------------------------------------------------------------------------------------------
// Zones. pos is on the map (docs/world-map.svg, 1000 x 800 units). contested: a meeting place of the races and
// a PvP hotspot on PvP servers. Derived at the bottom: neighbors, goods, gather (herbs/ore/skins), dungeons.
export const ZONES = [
  // Breadbasket Vale (Hearthfolk)
  { id: 'furrowfield', name: 'Furrowfield', region: 'breadbasket_vale', levels: [1, 5], biome: 'farmland', pos: [80, 430], city: 'crumbton',
    text: 'Wheat as far as the eye can see, weevil-rats in it, and something thin and grey leaving the mill every night with the flour.' },
  { id: 'millbrook_downs', name: 'Millbrook Downs', region: 'breadbasket_vale', levels: [4, 9], biome: 'hills and mill ponds', pos: [200, 395], hub: 'Millbrook',
    text: 'Water mills on every stream, grain bandits on every road, and the Middling Wood road east.' },
  { id: 'scarecrow_ridge', name: 'Scarecrow Ridge', region: 'breadbasket_vale', levels: [8, 12], biome: 'windswept ridge, harvest-moon shrines', pos: [235, 520], hub: 'Lastsheaf',
    text: 'The scarecrows came from here, and a cult that thinks the harvest should eat the farmers back.' },
  // Sporewood (Mosskin)
  { id: 'gillshade_glen', name: 'Gillshade Glen', region: 'sporewood', levels: [1, 5], biome: 'glowing fungal forest', pos: [120, 110], city: 'mulch_halls',
    text: 'Soft light under giant caps. The compost has stopped rotting, and the husks in it will not lie down.' },
  { id: 'puffcap_thicket', name: 'Puffcap Thicket', region: 'sporewood', levels: [4, 9], biome: 'dense spore thicket', pos: [240, 200], hub: 'Puffbottom',
    text: 'Every step pops a puffcap. Visibility poor, allergies worse. Pip\'s paths run from here to the Middling Wood.' },
  { id: 'mycelmere_bog', name: 'Mycelmere Bog', region: 'sporewood', levels: [8, 12], biome: 'fungal swamp', pos: [330, 245], hub: 'Rotcap Landing',
    text: 'Where Sporewood rots. The bog drains down to Old Returns\' desk in the Fungal Deeps, where nothing has come back in a year.' },
  // Cogspire Mountains (Brassborn)
  { id: 'tinker_terraces', name: 'Tinker Terraces', region: 'cogspire', levels: [1, 5], biome: 'terraced foundry slopes', pos: [880, 95], city: 'gearhold',
    text: 'Stepped workshops over the Inventory Engine. Tally gremlins have got into the gears and the count is off by thousands.' },
  { id: 'slagstep_pass', name: 'Slagstep Pass', region: 'cogspire', levels: [4, 9], biome: 'mountain pass, slag heaps', pos: [775, 185], hub: 'Switchback',
    text: 'The rail road down to the steppe and the Middling Wood, if the crate golems let you through.' },
  { id: 'whistling_shafts', name: 'The Whistling Shafts', region: 'cogspire', levels: [8, 12], biome: 'abandoned mines', pos: [680, 245], hub: 'Lamp Station Nine',
    text: 'Worked-out mines that whistle when the wind blows. The automatons were never told to stop digging.' },
  { id: 'foothill_lots', name: 'The Foothill Lots', region: 'cogspire', levels: [16, 21], biome: 'paved-over foothills, fenced lots', pos: [800, 315], hub: 'Vane Consolidated Lot 1',
    text: 'Vane Consolidated bought the Cogspire foothills, paved them and fenced them. Lot 1 is the Ember Warehouse, and his enforcers patrol the rest.' },
  // Rootlands Steppe (Tusklings)
  { id: 'tuskgrass_plains', name: 'Tuskgrass Plains', region: 'rootlands', levels: [1, 5], biome: 'tallgrass steppe', pos: [920, 455], city: 'snoutfall',
    text: 'Endless grass around Snoutfall. The herds are thinning, and not from hunting.' },
  { id: 'truffle_barrows', name: 'Truffle Barrows', region: 'rootlands', levels: [4, 9], biome: 'burial mounds, oak copses', pos: [805, 410], hub: 'Snoutholt',
    text: 'The best truffles grow on the old barrows. So do the old dead, when you dig.' },
  { id: 'thornback_mesa', name: 'Thornback Mesa', region: 'rootlands', levels: [8, 12], biome: 'red mesas, thorn scrub', pos: [745, 525], hub: 'Gutgrin\'s Fall',
    text: 'Raider country. A renegade chief taxes every caravan heading for Brindlemarket.' },
  // Lanternmere Isles (Glimmerfae)
  { id: 'dewdrop_isle', name: 'Dewdrop Isle', region: 'lanternmere', levels: [1, 5], biome: 'tidepools and meadows', pos: [90, 735], city: 'wickhaven',
    text: 'The home isle. The lanterns go out a little earlier every night, like a shop closing up.' },
  { id: 'moonpetal_isle', name: 'Moonpetal Isle', region: 'lanternmere', levels: [4, 9], biome: 'night-blooming meadows, shipwrecks', pos: [215, 650], hub: 'Petalport',
    text: 'Flowers that open only at night, the wrecks of ships that came to pick them, and the river ferry to Brindlemarket.' },
  { id: 'tidewick_reef', name: 'Tidewick Reef', region: 'lanternmere', levels: [8, 12], biome: 'coral reef shallows', pos: [385, 740], hub: 'Wickwatch Light',
    text: 'Smugglers run the reef by dark of moon. The big lighthouse ferries for Haggler\'s Landing.' },
  // The Middling Wood (center, neutral)
  { id: 'middling_wood', name: 'The Middling Wood', region: 'middling_wood', levels: [4, 9], biome: 'old mossy wood, one clearing', pos: [500, 400], city: 'brindlemarket',
    landmarks: [{ id: 'the_two_rocks', name: 'The Two Rocks', pos: [520, 410], text: 'A clearing with a worn path between Rock and Other Rock. The path has never moved.' }],
    text: 'The wood where all five regions meet. Every race\'s first story ends here, at the Two Rocks. Trade roads run through it to Brindlemarket, and Shrunken clerks have started "counting" travelers on them.' },
  // The Shrinking Marches (contested middle band)
  { id: 'greying_fields', name: 'The Greying Fields', region: 'shrinking_marches', levels: [10, 14], biome: 'fields drained of color', pos: [375, 325], hub: 'Last Color', contested: true,
    text: 'Farmland the Shrink has passed over: grey wheat, grey cows, grey farmers. The Repossessors work here openly.' },
  { id: 'the_tollroad', name: 'The Tollroad', region: 'shrinking_marches', levels: [11, 15], biome: 'paved trade road, toll forts', pos: [630, 330], hub: 'Fort Surcharge', contested: true,
    text: 'The main road east. Three toll forts, none of them legal, all of them buying Vane weapons.' },
  { id: 'haggler_flats', name: "Haggler's Flats", region: 'shrinking_marches', levels: [12, 16], biome: 'salt flats on the Brine Sound', pos: [600, 520], hub: "Haggler's Landing", contested: true,
    text: 'Salt pans and a ferry landing where the ghosts of bad bargains still try to talk you down.' },
  { id: 'wilted_orchard', name: 'The Wilted Orchard', region: 'shrinking_marches', levels: [13, 17], biome: 'dying orchard, family crypts', pos: [420, 480], hub: 'Coreheart Mill', contested: true,
    text: 'The First Market\'s orchard, half dead. The Bone Pantry opens under the orchard family\'s crypt.' },
  // The Cold Chain (north)
  { id: 'rimefrost_hollows', name: 'Rimefrost Hollows', region: 'cold_chain', levels: [15, 19], biome: 'frozen valleys', pos: [445, 175], hub: 'Thawmark',
    text: 'Glacier valleys between Sporewood and the Cogspires. Frostlings bud off the ice like icicles.' },
  { id: 'icebox_steppe', name: 'The Icebox Steppe', region: 'cold_chain', levels: [17, 21], biome: 'frozen plateau', pos: [580, 150], hub: 'Coldchain Depot', contested: true,
    text: 'A plateau so cold the First Market stored its stock here. The cult that guards it now does not take returns.' },
  { id: 'coldstore_peaks', name: 'Coldstore Peaks', region: 'cold_chain', levels: [20, 24], biome: 'glacier peaks at the edge of the world', pos: [520, 50], hub: 'Last Thaw',
    text: 'The top of the Cold Chain and the edge of the world. Frost auditors walk the drag marks to the Walk-In, the door of the Freezer Aisle.' },
  // The Clearance (south)
  { id: 'dustmarket_ruins', name: 'Dustmarket Ruins', region: 'the_clearance', levels: [15, 19], biome: 'ruined market city', pos: [300, 600], hub: 'Squatter\'s Stall',
    text: 'A dead city of empty shelves. The dust bunnies grew up.' },
  { id: 'markdown_mire', name: 'The Markdown Mire', region: 'the_clearance', levels: [17, 21], biome: 'sunken bazaar swamp', pos: [480, 625], hub: 'Half-Off Hut', contested: true,
    text: 'The old clearance district, sunk into a swamp. Everything here is cheaper, including lives.' },
  { id: 'ashen_outlet', name: 'Ashen Outlet', region: 'the_clearance', levels: [19, 23], biome: 'burned warehouse district', pos: [625, 660], hub: 'Cinder Dock', contested: true,
    text: 'Outlet warehouses that burned for a hundred years and are still warm.' },
  // The Last Aisle (endgame)
  { id: 'vanishing_quarter', name: 'The Vanishing Quarter', region: 'last_aisle', levels: [21, 25], biome: 'half-there city, shadows', pos: [770, 640], hub: 'Claim Check', contested: true,
    text: 'Streets that are only sometimes there. This is where the missing goods went, and the Lost & Found keeps them.' },
  { id: 'grimstock_crater', name: 'Grimstock Crater', region: 'last_aisle', levels: [22, 25], biome: 'glassed crater', pos: [890, 700], hub: 'Rimstock', contested: true,
    text: 'A crater of green glass where the First Market\'s biggest warehouse used to be. Drakes nest in the slag.' },
  { id: 'the_endcap', name: 'The Endcap', region: 'last_aisle', levels: [24, 25], biome: 'a megastore that never closes', pos: [730, 755], hub: 'Grand Concourse', contested: true,
    text: 'Vane Consolidated\'s flagship, "Everything Under One Roof", lit all night. Its Grand Closing is the raid.' },
];

// Connections: [a, b, kind]. Roads are walkable; ferries are lantern ferries on a schedule.
export const CONNECTIONS = [
  ['furrowfield', 'millbrook_downs', 'road'], ['millbrook_downs', 'scarecrow_ridge', 'road'],
  ['gillshade_glen', 'puffcap_thicket', 'road'], ['puffcap_thicket', 'mycelmere_bog', 'road'],
  ['tinker_terraces', 'slagstep_pass', 'rail lift'], ['slagstep_pass', 'whistling_shafts', 'road'],
  ['tuskgrass_plains', 'truffle_barrows', 'road'], ['truffle_barrows', 'thornback_mesa', 'road'],
  ['dewdrop_isle', 'moonpetal_isle', 'ferry'], ['moonpetal_isle', 'tidewick_reef', 'ferry'],
  // every race walks to the Two Rocks at the end of Act 1 (levels 4-9 zones open onto the Middling Wood)
  ['millbrook_downs', 'middling_wood', 'road'], ['puffcap_thicket', 'middling_wood', 'road'],
  ['slagstep_pass', 'middling_wood', 'road'], ['truffle_barrows', 'middling_wood', 'road'],
  ['moonpetal_isle', 'middling_wood', 'ferry'],
  // borders between home regions (a second choice at levels 4-9)
  ['millbrook_downs', 'puffcap_thicket', 'road'], ['slagstep_pass', 'truffle_barrows', 'road'],
  ['moonpetal_isle', 'millbrook_downs', 'ferry'],
  // into the Shrinking Marches
  ['middling_wood', 'greying_fields', 'road'], ['middling_wood', 'the_tollroad', 'road'],
  ['middling_wood', 'wilted_orchard', 'road'], ['middling_wood', 'haggler_flats', 'road'],
  ['scarecrow_ridge', 'greying_fields', 'road'], ['mycelmere_bog', 'greying_fields', 'road'],
  ['whistling_shafts', 'the_tollroad', 'road'], ['thornback_mesa', 'the_tollroad', 'road'],
  ['thornback_mesa', 'haggler_flats', 'road'], ['tidewick_reef', 'haggler_flats', 'ferry'],
  ['greying_fields', 'wilted_orchard', 'road'], ['wilted_orchard', 'haggler_flats', 'road'],
  // the Cold Chain
  ['mycelmere_bog', 'rimefrost_hollows', 'pass'], ['greying_fields', 'rimefrost_hollows', 'road'],
  ['whistling_shafts', 'rimefrost_hollows', 'pass'], ['rimefrost_hollows', 'icebox_steppe', 'road'],
  ['the_tollroad', 'icebox_steppe', 'pass'], ['icebox_steppe', 'coldstore_peaks', 'road'],
  // the Foothill Lots
  ['the_tollroad', 'foothill_lots', 'road'], ['whistling_shafts', 'foothill_lots', 'road'],
  ['foothill_lots', 'icebox_steppe', 'road'], ['foothill_lots', 'thornback_mesa', 'road'],
  // the Clearance
  ['scarecrow_ridge', 'dustmarket_ruins', 'road'], ['wilted_orchard', 'dustmarket_ruins', 'road'],
  ['dustmarket_ruins', 'markdown_mire', 'road'], ['haggler_flats', 'markdown_mire', 'road'],
  ['markdown_mire', 'ashen_outlet', 'road'], ['haggler_flats', 'ashen_outlet', 'road'],
  // the Last Aisle
  ['ashen_outlet', 'vanishing_quarter', 'road'], ['thornback_mesa', 'vanishing_quarter', 'road'],
  ['vanishing_quarter', 'grimstock_crater', 'road'], ['vanishing_quarter', 'the_endcap', 'road'],
  ['grimstock_crater', 'the_endcap', 'road'], ['ashen_outlet', 'the_endcap', 'road'],
];

// Zones that override the default gathering (default: herbs and ore of every tier the zone's levels touch).
const GATHER_OVERRIDES = {
  dewdrop_isle: { ore: ['cloudy_quartz'] },
  coldstore_peaks: { herbs: ['frostmint', 'emberleaf'] },
  the_endcap: { herbs: ['frostmint'], ore: ['frostsilver_ore'] },
};

// Where the story's world bosses (js/story.js WORLD_BOSSES) stand on this map.
export const WORLD_BOSS_ZONES = {
  boss_grubb: 'middling_wood', wb_night_manager: 'middling_wood', wb_repossessor_prime: 'greying_fields',
  wb_overstock: 'foothill_lots', wb_loss_prevention: 'the_tollroad', wb_the_queue: 'tidewick_reef',
  wb_stampede_sale: 'thornback_mesa', wb_grand_mildew: 'mycelmere_bog',
};

// ---------------------------------------------------------------------------------------------
// Monster abilities. kind: melee | ranged | aoe | dot | heal | buff | summon | cc | charge | flee | enrage |
// stealth | onDeath. power: damage as a multiple of the monster's basic hit. cd: seconds. cc abilities name the
// CC kind and base duration they put on a player (players get the base: no 2.5x).
export const ABILITIES = {
  bite: { name: 'Bite', kind: 'melee', power: 1, cd: 0 },
  claw: { name: 'Claw', kind: 'melee', power: 1, cd: 0 },
  slam: { name: 'Slam', kind: 'melee', power: 1.1, cd: 0 },
  stab: { name: 'Stab', kind: 'melee', power: 1, cd: 0 },
  peck: { name: 'Peck', kind: 'melee', power: 0.9, cd: 0 },
  pinch: { name: 'Pinch', kind: 'melee', power: 1, cd: 0 },
  swat: { name: 'Swat', kind: 'melee', power: 1.8, cd: 2, note: 'hits whoever stands in its path and knocks them aside' },
  sting: { name: 'Poison Sting', kind: 'dot', power: 0.4, cd: 8, ticks: 5 },
  gnaw: { name: 'Gnaw', kind: 'dot', power: 0.3, cd: 10, ticks: 4, note: 'bleed' },
  cleave: { name: 'Cleave', kind: 'aoe', power: 1.3, cd: 8, arc: 'front' },
  tail_sweep: { name: 'Tail Sweep', kind: 'aoe', power: 1.5, cd: 6, arc: 'behind', note: 'hits only players standing behind it' },
  stomp: { name: 'Stomp', kind: 'aoe', power: 1.6, cd: 9, radius: 6 },
  swoop: { name: 'Swoop', kind: 'charge', power: 1.4, cd: 12 },
  gore: { name: 'Gore', kind: 'charge', power: 1.6, cd: 12, cc: 'stun', dur: 1 },
  headbutt: { name: 'Headbutt', kind: 'cc', power: 0.8, cd: 15, cc: 'stun', dur: 1.5 },
  web: { name: 'Web', kind: 'cc', power: 0, cd: 18, cc: 'root', dur: 4 },
  net_throw: { name: 'Net Throw', kind: 'cc', power: 0, cd: 20, cc: 'root', dur: 3 },
  chain_drag: { name: 'Chain Drag', kind: 'cc', power: 0.5, cd: 16, cc: 'root', dur: 2, note: 'debt-collector chains: roots, then pulls the target a few meters' },
  root_vine: { name: 'Grasping Vine', kind: 'cc', power: 0.3, cd: 18, cc: 'root', dur: 3 },
  slow_spit: { name: 'Sticky Spit', kind: 'cc', power: 0.3, cd: 12, cc: 'snare', dur: 5 },
  frostbolt: { name: 'Frostbolt', kind: 'ranged', power: 1.2, cd: 4, cc: 'snare', dur: 3 },
  fear_caw: { name: 'Terrible Caw', kind: 'cc', power: 0, cd: 25, cc: 'fear', dur: 3, note: 'fear: target runs away, can\'t act; breaks after enough damage' },
  roar: { name: 'Roar', kind: 'cc', power: 0, cd: 20, cc: 'fear', dur: 3, radius: 10, note: 'fear on everyone nearby' },
  lullaby: { name: 'Fae Lullaby', kind: 'cc', power: 0, cd: 25, cc: 'mez', dur: 4, note: 'sleep, breaks on damage' },
  count_off: { name: 'Count Off', kind: 'cc', power: 0.4, cd: 20, cc: 'mez', dur: 3, note: 'a Shrunken clerk "counts" you: you stand still, greying' },
  screech: { name: 'Screech', kind: 'aoe', power: 0.6, cd: 14, radius: 6, note: 'interrupts casts' },
  shield_bash: { name: 'Shield Bash', kind: 'melee', power: 0.8, cd: 12, note: 'interrupts casts' },
  spore_puff: { name: 'Spore Puff', kind: 'dot', power: 0.3, cd: 10, ticks: 4 },
  spore_cloud: { name: 'Spore Cloud', kind: 'aoe', power: 0.5, cd: 14, radius: 5, note: 'leaves a cloud for 6 s' },
  firebolt: { name: 'Firebolt', kind: 'ranged', power: 1.3, cd: 3, note: 'cast, interruptible' },
  fire_breath: { name: 'Fire Breath', kind: 'aoe', power: 1.4, cd: 10, arc: 'front', note: 'cone, leaves burning ground' },
  shadow_bolt: { name: 'Shadow Bolt', kind: 'ranged', power: 1.3, cd: 3, note: 'cast, interruptible' },
  poison_spit: { name: 'Poison Spit', kind: 'ranged', power: 0.6, cd: 8, note: 'adds a poison dot' },
  heal_other: { name: 'Mend Ally', kind: 'heal', power: 2.5, cd: 10, note: 'cast, interruptible: interrupt or CC the healer' },
  howl: { name: 'Pack Howl', kind: 'buff', power: 0, cd: 30, note: 'nearby allies +20% damage for 10 s' },
  harden: { name: 'Harden', kind: 'buff', power: 0, cd: 20, note: '+50% armor for 8 s' },
  split: { name: 'Split', kind: 'onDeath', power: 0, cd: 0, note: 'splits into two small copies on death' },
  burst: { name: 'Expired', kind: 'onDeath', power: 1.5, cd: 0, radius: 4, note: 'explodes on death' },
  summon: { name: 'Call for Help', kind: 'summon', power: 0, cd: 25, note: 'calls two smaller kin' },
  flee: { name: 'Flee', kind: 'flee', power: 0, cd: 0, note: 'runs for help at 20% health: snare or root it' },
  enrage: { name: 'Enrage', kind: 'enrage', power: 0, cd: 0, note: '+50% damage below 30% health' },
  ambush: { name: 'Ambush', kind: 'stealth', power: 2, cd: 0, note: 'starts stealthed, opens with a heavy hit' },
  pickpocket: { name: 'Pickpocket', kind: 'melee', power: 0.5, cd: 15, note: 'steals a little gold, then runs: snare it' },
  drain: { name: 'Drain', kind: 'dot', power: 0.5, cd: 10, ticks: 4, note: 'heals the caster' },
  markdown: { name: 'Markdown', kind: 'melee', power: 0.8, cd: 12, note: '-20% armor on target for 10 s, stacks' },
  shrink: { name: 'Shrinkage', kind: 'melee', power: 0.6, cd: 15, note: 'steals one buff from the target' },
  freeze: { name: 'Flash Freeze', kind: 'cc', power: 0.5, cd: 20, cc: 'stun', dur: 2 },
};

// Monster families. cc: default resistance per CC kind (missing = normal). skin: corpse can be skinned.
export const FAMILIES = {
  vermin: { name: 'Vermin', cc: {}, skin: true, model: 'mon_rat' },
  beast: { name: 'Beast', cc: {}, skin: true, model: 'mon_wolf' },
  bird: { name: 'Bird', cc: { root: 'resist' }, skin: false, model: 'mon_crow', note: 'flies: roots slip' },
  insect: { name: 'Insect', cc: { root: 'resist' }, skin: false, model: 'mon_wasp' },
  spider: { name: 'Spider', cc: { root: 'immune', snare: 'resist' }, skin: false, model: 'mon_spider', note: 'walks on webs' },
  crustacean: { name: 'Crustacean', cc: { stun: 'resist' }, skin: false, model: 'mon_crab' },
  plant: { name: 'Plant', cc: { root: 'immune', snare: 'resist' }, skin: false, model: 'mon_turnip', note: 'already rooted, thanks' },
  fungal: { name: 'Fungal', cc: { mez: 'resist' }, skin: false, model: 'mon_sporeling', note: 'half-asleep anyway' },
  ooze: { name: 'Ooze', cc: { stun: 'immune', mez: 'immune', fear: 'immune' }, skin: false, model: 'mon_slime', note: 'no brain to stun or charm' },
  construct: { name: 'Construct', cc: { mez: 'immune', snare: 'resist', fear: 'immune' }, skin: false, model: 'mon_golem', note: 'no mind to mez' },
  elemental: { name: 'Elemental', cc: { root: 'immune', mez: 'resist' }, skin: false, model: 'mon_imp' },
  undead: { name: 'Undead', cc: { mez: 'immune', stun: 'resist', fear: 'resist' }, skin: false, model: 'mon_skeleton', note: 'the dead do not sleep' },
  spirit: { name: 'Spirit', cc: { root: 'immune', snare: 'immune', stun: 'resist' }, skin: false, model: 'mon_wisp', note: 'incorporeal' },
  fae: { name: 'Fae', cc: { root: 'resist' }, skin: false, model: 'mon_wisp' },
  humanoid: { name: 'Humanoid', cc: {}, skin: false, model: 'mon_bandit', note: 'the best mez targets' },
  shrunken: { name: 'Shrunken', cc: { snare: 'resist' }, skin: true, model: 'mon_shrunken', note: 'grey hollow things of the Shrink; mezzable, slippery; skin for Shrinkhide' },
  mimic: { name: 'Mimic', cc: { stun: 'immune' }, skin: false, model: 'mon_mimic', note: 'it is a box' },
  dragonkin: { name: 'Dragonkin', cc: { stun: 'resist', mez: 'resist' }, skin: true, model: 'mon_drake' },
};

// Models already in docs/MODELS.md (assets/blockout). Anything else a monster names is a new model listed in
// the "Models the world needs" section of MODELS.md.
export const EXISTING_MODELS = ['mon_rat', 'mon_slime', 'mon_turnip', 'mon_sporeling', 'mon_bat', 'mon_skeleton', 'mon_ghoul',
  'mon_imp', 'mon_golem', 'mon_frostling', 'mon_mimic', 'boss_root_king', 'boss_mother_mycel', 'boss_lich', 'boss_forklift_wyrm',
  'boss_freezerburn', 'old_spudsworth', 'mama_brine', 'customer_disguised', 'fix_cart', 'town_gate', 'town_store', 'town_smithy', 'town_guildhall'];

// ---------------------------------------------------------------------------------------------
// Monsters. M(id, name, family, zone, [lo, hi], rank, abilities, opts)
// opts: model (else the family model), scale, tint, goods (drop ids), cc (overrides), text, alsoIn (more zones).
// Ids for the monsters js/story.js names are its EXTERNAL_IDS without the "mon_" prefix (mon_ is the model
// prefix here); STORY_MONSTERS maps them.
export const MONSTERS = [];
const M = (id, name, family, zone, levels, rank, abilities, opts = {}) => {
  MONSTERS.push({ id, name, family, zone, levels, rank, abilities, ...opts });
};
const N = 'normal', C = 'champion', B = 'boss';

// Furrowfield 1-5 (Hearthfolk intro: The Bread Shortage)
M('weevil_rat', 'Weevil-Rat', 'vermin', 'furrowfield', [1, 2], N, ['bite'], { goods: ['rat_tails', 'flour_sacks'], text: 'Not the cause. Not helping.' });
M('flour_mite', 'Flour Mite', 'spider', 'furrowfield', [1, 3], N, ['bite'], { scale: 0.5, tint: '#f0e8d0', goods: ['flour_sacks'] });
M('crumb_slime', 'Crumb Slime', 'ooze', 'furrowfield', [2, 4], N, ['slam', 'split'], { tint: '#f0dca8', goods: ['slime_jelly'] });
M('greedy_crow', 'Greedy Crow', 'bird', 'furrowfield', [2, 4], N, ['peck', 'pickpocket'], { goods: ['crow_eggs'] });
M('sackcloth_scarecrow', 'Sackcloth Scarecrow', 'construct', 'furrowfield', [3, 5], N, ['slam', 'fear_caw'], { model: 'mon_scarecrow' });
M('shrunken_scavenger', 'Shrunken Scavenger', 'shrunken', 'furrowfield', [3, 5], N, ['claw', 'pickpocket', 'flee'],
  { alsoIn: ['gillshade_glen', 'tinker_terraces', 'tuskgrass_plains', 'dewdrop_isle'], goods: ['grey_lint'],
    text: 'Thin grey things dragging stolen goods toward the Middling Wood. Every race\'s first mystery.' });
M('gnawbert', 'Gnawbert, King of the Grain Bin', 'vermin', 'furrowfield', [5, 5], C, ['bite', 'gnaw', 'summon', 'flee'], { scale: 1.8, goods: ['rat_tails', 'flour_sacks'] });
// Millbrook Downs 4-9
M('millpond_slime', 'Millpond Slime', 'ooze', 'millbrook_downs', [4, 6], N, ['slam', 'split'], { goods: ['slime_jelly'] });
M('brookside_wasp', 'Brookside Wasp', 'insect', 'millbrook_downs', [5, 7], N, ['sting'], { goods: ['honeycomb'] });
M('downs_coyote', 'Downs Coyote', 'beast', 'millbrook_downs', [5, 8], N, ['bite', 'howl'], { tint: '#e8c070' });
M('grainthief_bandit', 'Grainthief Bandit', 'humanoid', 'millbrook_downs', [6, 9], N, ['stab', 'net_throw', 'flee'], { goods: ['flour_sacks'] });
M('hogshead', 'Hogshead, Bandit Quartermaster', 'humanoid', 'millbrook_downs', [9, 9], C, ['cleave', 'shield_bash', 'heal_other'], { scale: 1.3 });
// Scarecrow Ridge 8-12
M('hollow_scarecrow', 'Hollow-Eyed Scarecrow', 'construct', 'scarecrow_ridge', [8, 10], N, ['slam', 'fear_caw'], { model: 'mon_scarecrow', tint: '#b05a1a' });
M('ridge_murdercrow', 'Ridge Murdercrow', 'bird', 'scarecrow_ridge', [8, 11], N, ['peck', 'swoop'], { goods: ['crow_eggs'] });
M('harvest_cultist', 'Harvest Moon Cultist', 'humanoid', 'scarecrow_ridge', [9, 12], N, ['shadow_bolt', 'heal_other']);
M('straw_magistrate', 'The Straw Magistrate', 'construct', 'scarecrow_ridge', [12, 12], C, ['slam', 'roar', 'summon'], { model: 'mon_scarecrow', scale: 1.6 });
// Gillshade Glen 1-5 (Mosskin intro: Nothing Comes Back)
M('spore_tick', 'Spore Tick', 'spider', 'gillshade_glen', [1, 2], N, ['bite'], { scale: 0.5, tint: '#b8d040' });
M('unrotting_husk', 'Unrotting Husk', 'undead', 'gillshade_glen', [1, 3], N, ['claw'], { model: 'mon_ghoul', tint: '#d08030', scale: 0.8, text: 'Compost that will not decompose. Lay it to rest.' });
M('wandering_sporeling', 'Wandering Sporeling', 'fungal', 'gillshade_glen', [1, 4], N, ['slam', 'spore_puff'], { goods: ['mushroom_caps'] });
M('mulch_crawler', 'Mulch Crawler', 'insect', 'gillshade_glen', [2, 5], N, ['bite', 'slow_spit'], { model: 'mon_spider', tint: '#c06010', goods: ['spore_flour'] });
M('gillshade_bat', 'Gillshade Bat', 'bird', 'gillshade_glen', [2, 5], N, ['bite', 'screech'], { model: 'mon_bat', goods: ['bat_wings'] });
M('grandmother_morel', 'Grandmother Morel', 'fungal', 'gillshade_glen', [5, 5], C, ['slam', 'spore_cloud', 'lullaby'], { scale: 1.7, goods: ['mushroom_caps', 'spore_flour'] });
// Puffcap Thicket 4-9
M('puffcap_stalker', 'Puffcap Stalker', 'fungal', 'puffcap_thicket', [4, 7], N, ['slam', 'spore_cloud'], { goods: ['spore_flour'] });
M('thicket_weaver', 'Thicket Weaver', 'spider', 'puffcap_thicket', [5, 8], N, ['bite', 'web']);
M('briar_wolf', 'Briar Wolf', 'beast', 'puffcap_thicket', [6, 9], N, ['bite', 'howl'], { tint: '#30801a' });
M('old_puffbelly', 'Old Puffbelly', 'fungal', 'puffcap_thicket', [9, 9], C, ['slam', 'spore_cloud', 'burst'], { scale: 2, goods: ['spore_flour', 'mushroom_caps'] });
// Mycelmere Bog 8-12
M('mire_shambler', 'Mire Shambler', 'fungal', 'mycelmere_bog', [8, 10], N, ['slam', 'spore_puff'], { tint: '#30c020' });
M('rotcap_cultist', 'Rotcap Cultist', 'humanoid', 'mycelmere_bog', [9, 12], N, ['shadow_bolt', 'heal_other']);
M('fen_bat', 'Fen Bat', 'bird', 'mycelmere_bog', [8, 11], N, ['bite', 'screech'], { model: 'mon_bat', goods: ['bat_wings'] });
M('sludgemother', 'The Sludgemother', 'ooze', 'mycelmere_bog', [12, 12], C, ['slam', 'slow_spit', 'split'], { scale: 2.2, goods: ['slime_jelly'] });
// Tinker Terraces 1-5 (Brassborn intro: Stocktake at Gearhold)
M('rust_mite', 'Rust Mite', 'construct', 'tinker_terraces', [1, 2], N, ['pinch'], { model: 'mon_clockwork', scale: 0.6, goods: ['clockwork_springs'] });
M('tally_gremlin', 'Tally Gremlin', 'fae', 'tinker_terraces', [1, 4], N, ['claw', 'pickpocket'], { model: 'mon_gremlin', goods: ['gear_grease'], text: 'Lives in the Inventory Engine and eats the count.' });
M('cog_bat', 'Cog Bat', 'construct', 'tinker_terraces', [2, 5], N, ['bite', 'screech'], { model: 'mon_bat', tint: '#c8a040', goods: ['clockwork_springs'] });
M('rust_slime', 'Rust Slime', 'ooze', 'tinker_terraces', [2, 5], N, ['slam', 'markdown'], { tint: '#d82c10', goods: ['gear_grease'] });
M('spanner_imp', 'Spanner Imp', 'elemental', 'tinker_terraces', [3, 5], N, ['firebolt']);
M('foreman_clank', 'Foreman Clank', 'construct', 'tinker_terraces', [5, 5], C, ['slam', 'harden', 'summon'], { model: 'mon_clockwork', scale: 2.2, goods: ['clockwork_springs'] });
// Slagstep Pass 4-9
M('crate_golem', 'Tumbling Crate Golem', 'construct', 'slagstep_pass', [5, 8], N, ['slam', 'harden']);
M('slagstep_wolf', 'Slagstep Wolf', 'beast', 'slagstep_pass', [4, 7], N, ['bite', 'howl'], { tint: '#2a4a9a' });
M('ore_rustler', 'Ore-Thief Rustler', 'humanoid', 'slagstep_pass', [6, 9], N, ['stab', 'net_throw']);
M('brass_hornet', 'Brass Hornet', 'construct', 'slagstep_pass', [5, 8], N, ['sting'], { model: 'mon_wasp', tint: '#d04a18', goods: ['clockwork_springs'] });
M('the_rockslide', 'The Rockslide', 'construct', 'slagstep_pass', [9, 9], C, ['stomp', 'harden', 'gore'], { scale: 1.8 });
// Whistling Shafts 8-12
M('shaft_screecher', 'Shaft Screecher', 'bird', 'whistling_shafts', [8, 10], N, ['bite', 'screech'], { model: 'mon_bat', goods: ['bat_wings'] });
M('runaway_automaton', 'Runaway Automaton', 'construct', 'whistling_shafts', [9, 12], N, ['slam', 'headbutt'], { model: 'mon_clockwork', scale: 1.4, goods: ['gear_grease'] });
M('gloom_imp', 'Gloom Imp', 'elemental', 'whistling_shafts', [8, 11], N, ['firebolt', 'flee'], { tint: '#5a3a6a' });
M('shaft_weaver', 'Shaft Weaver', 'spider', 'whistling_shafts', [9, 12], N, ['bite', 'web']);
M('boilerheart', 'Boilerheart', 'construct', 'whistling_shafts', [12, 12], C, ['slam', 'fire_breath', 'burst'], { scale: 1.9, goods: ['gear_grease', 'clockwork_springs'] });
// Tuskgrass Plains 1-5 (Tuskling intro: The Hunt That Wasn't)
M('prairie_nibbler', 'Prairie Nibbler', 'vermin', 'tuskgrass_plains', [1, 2], N, ['bite'], { tint: '#d8a040', goods: ['rat_tails'] });
M('bramble_boar', 'Bramble Boar', 'beast', 'tuskgrass_plains', [1, 4], N, ['bite', 'gore'], { model: 'mon_boar', goods: ['thorn_jerky'] });
M('steppe_jackal', 'Steppe Jackal', 'beast', 'tuskgrass_plains', [2, 4], N, ['bite', 'howl'], { model: 'mon_wolf', scale: 0.8, tint: '#f07a10' });
M('dust_vulture', 'Dust Vulture', 'bird', 'tuskgrass_plains', [2, 5], N, ['peck', 'swoop'], { goods: ['crow_eggs'] });
M('thistle_turnip', 'Thistle Turnip', 'plant', 'tuskgrass_plains', [3, 5], N, ['slam', 'root_vine'], { tint: '#8a3ac0' });
M('old_scarback', 'Old Scarback', 'beast', 'tuskgrass_plains', [5, 5], C, ['gore', 'enrage', 'stomp'], { model: 'mon_boar', scale: 1.7, goods: ['thorn_jerky'] });
// Truffle Barrows 4-9
M('truffle_hog', 'Feral Truffle Hog', 'beast', 'truffle_barrows', [4, 7], N, ['bite', 'gore'], { model: 'mon_boar', goods: ['truffles'] });
M('barrow_spider', 'Barrow Spider', 'spider', 'truffle_barrows', [5, 8], N, ['bite', 'web']);
M('barrow_shambler', 'Barrow Shambler', 'undead', 'truffle_barrows', [6, 9], N, ['claw', 'gnaw'], { model: 'mon_ghoul', goods: ['bone_meal'] });
M('truffle_poacher', 'Truffle Poacher', 'humanoid', 'truffle_barrows', [6, 9], N, ['stab', 'net_throw', 'flee'], { goods: ['truffles'] });
M('barrow_warden', 'The Barrow Warden', 'undead', 'truffle_barrows', [9, 9], C, ['cleave', 'roar', 'summon'], { model: 'mon_skeleton', scale: 1.6, goods: ['bone_meal'] });
// Thornback Mesa 8-12
M('thornback_razorhog', 'Thornback Razorhog', 'beast', 'thornback_mesa', [8, 11], N, ['gore', 'enrage'], { model: 'mon_boar', tint: '#e02a10', goods: ['thorn_jerky'] });
M('mesa_shriekhen', 'Mesa Shriek-Hen', 'bird', 'thornback_mesa', [9, 12], N, ['peck', 'screech'], { scale: 1.5, goods: ['crow_eggs'] });
M('red_dustling', 'Red Dustling', 'elemental', 'thornback_mesa', [8, 10], N, ['slam', 'slow_spit'], { model: 'mon_dustling', tint: '#c03a1e', goods: ['dust_fluff'] });
M('thornback_raider', 'Thornback Raider', 'humanoid', 'thornback_mesa', [10, 12], N, ['stab', 'net_throw', 'heal_other']);
M('chief_gutgrin', 'Chieftain Gutgrin', 'humanoid', 'thornback_mesa', [12, 12], C, ['cleave', 'roar', 'enrage'], { scale: 1.4 });
// Dewdrop Isle 1-5 (Glimmerfae intro: Lights Out)
M('wick_moth', 'Wick Moth', 'insect', 'dewdrop_isle', [1, 3], N, ['sting'], { tint: '#f0d890', goods: ['glow_nectar', 'lantern_oil'], text: 'Crowds the dying flames.' });
M('dewdrop_crab', 'Dewdrop Crab', 'crustacean', 'dewdrop_isle', [1, 3], N, ['pinch'], { goods: ['kelp_crisps'] });
M('bog_wisp', 'Bog Wisp', 'fae', 'dewdrop_isle', [2, 4], N, ['lullaby', 'pickpocket'], { tint: '#c8f060' });
M('tidepool_slime', 'Tidepool Slime', 'ooze', 'dewdrop_isle', [2, 5], N, ['slam', 'split'], { tint: '#4ab0c0', goods: ['slime_jelly', 'sea_salt'] });
M('reed_imp', 'Reed Imp', 'elemental', 'dewdrop_isle', [3, 5], N, ['firebolt', 'flee'], { model: 'mon_imp', tint: '#6a9a4a' });
M('captain_pinchley', 'Captain Pinchley', 'crustacean', 'dewdrop_isle', [5, 5], C, ['pinch', 'harden', 'summon'], { scale: 2.2, goods: ['kelp_crisps', 'sea_salt'] });
// Moonpetal Isle 4-9
M('moonpetal_moth', 'Moonpetal Moth', 'insect', 'moonpetal_isle', [4, 7], N, ['lullaby'], { tint: '#d0c0f0', goods: ['glow_nectar'] });
M('thornsprite', 'Thornsprite', 'fae', 'moonpetal_isle', [5, 8], N, ['root_vine', 'pickpocket'], { goods: ['fae_gossamer'] });
M('reef_gull', 'Reef Gull', 'bird', 'moonpetal_isle', [4, 7], N, ['peck', 'swoop'], { tint: '#f0f0f0' });
M('drowned_deckhand', 'Drowned Deckhand', 'undead', 'moonpetal_isle', [6, 9], N, ['stab', 'gnaw'], { goods: ['bone_meal', 'sea_salt'] });
M('lady_thistlewick', 'Lady Thistlewick', 'fae', 'moonpetal_isle', [9, 9], C, ['lullaby', 'root_vine', 'heal_other'], { scale: 1.6, goods: ['fae_gossamer'] });
// Tidewick Reef 8-12
M('barnacle_brute', 'Barnacle Brute', 'crustacean', 'tidewick_reef', [8, 11], N, ['pinch', 'harden'], { scale: 1.6, goods: ['kelp_crisps'] });
M('lantern_eel', 'Lantern Eel', 'beast', 'tidewick_reef', [9, 12], N, ['bite', 'headbutt'], { model: 'mon_eel', goods: ['sea_salt', 'lantern_oil'] });
M('tidewick_smuggler', 'Tidewick Smuggler', 'humanoid', 'tidewick_reef', [9, 12], N, ['stab', 'ambush', 'flee'], { goods: ['contraband_candy'] });
M('brinewyrm_calf', 'The Brinewyrm Calf', 'dragonkin', 'tidewick_reef', [12, 12], C, ['bite', 'tail_sweep', 'frostbolt'], { model: 'mon_eel', scale: 2.5 });
// The Middling Wood 4-9 (the Two Rocks, Brindlemarket, Act 1 finale and Act 2 trade roads)
M('wood_grouse', 'Middling Grouse', 'bird', 'middling_wood', [4, 6], N, ['peck'], { tint: '#c08a4a', goods: ['crow_eggs'] });
M('honey_badger', 'Middling Honey Badger', 'beast', 'middling_wood', [5, 8], N, ['claw', 'enrage'], { model: 'mon_wolf', scale: 0.7, tint: '#000000', goods: ['woodland_honey'] });
M('shrunken_clerk', 'Shrunken Clerk', 'shrunken', 'middling_wood', [6, 9], N, ['count_off', 'claw', 'flee'], { model: 'mon_shrunken', tint: '#ffffff', goods: ['grey_lint'],
  text: 'Grey clerks on the trade roads who "count" travelers until there is nothing left to count. Salvage their receipt scraps.' });
M('repossessor', 'Repossessor', 'shrunken', 'middling_wood', [5, 6], N, ['chain_drag', 'claw'], { model: 'mon_repossessor', goods: ['grey_lint'],
  text: 'Grey figures in debt collectors\' coats. At the Two Rocks they chain Other Rock and drag it toward the edge of the clearing.' });
M('boss_grubb', 'Grubb, Warden of Two Rocks', 'beast', 'middling_wood', [5, 5], B, ['swat', 'stomp', 'fire_breath', 'roar', 'tail_sweep'], {
  model: 'reuse_endgame_boss', scale: 0.2, unkillable: true, skin: null,
  text: 'A huge shaggy beast that walks from Rock to Other Rock, sniffs it, and walks back. It has done this for ten thousand years. It was never the problem.' });
// The Greying Fields 10-14 (Shrinking Marches)
M('shrunken_hound', 'Shrunken Hound', 'shrunken', 'greying_fields', [10, 13], N, ['bite', 'howl'], { model: 'mon_wolf', tint: '#f0f0f8' });
M('markdown_ghoul', 'Markdown Ghoul', 'undead', 'greying_fields', [11, 14], N, ['claw', 'markdown'], { model: 'mon_ghoul', tint: '#6078a8', goods: ['bone_meal'] });
M('brindle_pickpocket', 'Marches Pickpocket', 'humanoid', 'greying_fields', [10, 13], N, ['stab', 'ambush', 'pickpocket'], { goods: ['contraband_candy'] });
M('grey_farmhand', 'Greyed Farmhand', 'shrunken', 'greying_fields', [11, 14], N, ['slam', 'count_off'], { model: 'mon_shrunken', goods: ['grey_lint', 'flour_sacks'] });
M('bailiff_hollowcoat', 'Bailiff Hollowcoat', 'shrunken', 'greying_fields', [14, 14], C, ['chain_drag', 'shrink', 'summon', 'roar'], { model: 'mon_repossessor', scale: 1.5, goods: ['grey_lint'] });
// The Tollroad 11-15
M('tollroad_highwayman', 'Tollroad Highwayman', 'humanoid', 'the_tollroad', [11, 14], N, ['stab', 'net_throw', 'pickpocket'], { goods: ['contraband_candy'] });
M('caravan_mimic', 'Caravan Mimic', 'mimic', 'the_tollroad', [12, 15], N, ['bite', 'ambush'], { goods: ['mimic_teeth'] });
M('tollroad_wolf', 'Tollroad Wolf', 'beast', 'the_tollroad', [11, 14], N, ['bite', 'howl']);
M('duchess_overcharge', 'Duchess Overcharge', 'humanoid', 'the_tollroad', [15, 15], C, ['shadow_bolt', 'markdown', 'heal_other', 'summon'], { scale: 1.2 });
// Haggler's Flats 12-16
M('saltflat_scuttler', 'Saltflat Scuttler', 'crustacean', 'haggler_flats', [12, 15], N, ['pinch', 'harden'], { tint: '#e8e0d0', goods: ['sea_salt'] });
M('haggling_ghoul', 'Haggling Ghoul', 'undead', 'haggler_flats', [13, 16], N, ['claw', 'markdown'], { model: 'mon_ghoul', goods: ['bone_meal'] });
M('salt_dustling', 'Salt Dustling', 'elemental', 'haggler_flats', [12, 14], N, ['slam', 'slow_spit'], { model: 'mon_dustling', tint: '#f0f0e8', goods: ['dust_fluff', 'sea_salt'] });
M('the_lowball', 'The Lowball', 'spirit', 'haggler_flats', [16, 16], C, ['drain', 'markdown', 'fear_caw'], { scale: 1.6, goods: ['ecto_soda'] });
// The Wilted Orchard 13-17
M('wilted_treant', 'Wilted Treant', 'plant', 'wilted_orchard', [13, 16], N, ['slam', 'root_vine'], { model: 'mon_treant' });
M('hard_cider_slime', 'Hard Cider Slime', 'ooze', 'wilted_orchard', [13, 15], N, ['slam', 'burst'], { tint: '#f08a1a', goods: ['orchard_cider', 'slime_jelly'] });
M('orchard_ghoul', 'Orchard Ghoul', 'undead', 'wilted_orchard', [14, 17], N, ['claw', 'gnaw'], { model: 'mon_ghoul', goods: ['bone_meal'] });
M('orchard_fruitbat', 'Orchard Fruitbat', 'bird', 'wilted_orchard', [13, 16], N, ['bite', 'swoop'], { model: 'mon_bat', tint: '#d01850', goods: ['bat_wings'] });
M('old_wormwood', 'Old Wormwood', 'plant', 'wilted_orchard', [17, 17], C, ['slam', 'root_vine', 'summon', 'stomp'], { model: 'mon_treant', scale: 1.8, goods: ['orchard_cider'] });
// Rimefrost Hollows 15-19
M('rimefrost_frostling', 'Rimefrost Frostling', 'elemental', 'rimefrost_hollows', [15, 18], N, ['frostbolt', 'freeze'], { model: 'mon_frostling', goods: ['ice_cubes'] });
M('rimefang_wolf', 'Rimefang Wolf', 'beast', 'rimefrost_hollows', [15, 18], N, ['bite', 'howl'], { tint: '#70b8ff' });
M('hoarfrost_weaver', 'Hoarfrost Weaver', 'spider', 'rimefrost_hollows', [16, 19], N, ['bite', 'web', 'frostbolt'], { tint: '#90d8ff' });
M('glacius', 'Glacius the Unthawed', 'elemental', 'rimefrost_hollows', [19, 19], C, ['frostbolt', 'freeze', 'stomp'], { model: 'mon_frostling', scale: 2, goods: ['ice_cubes'] });
// The Icebox Steppe 17-21
M('icebox_yeti', 'Icebox Yeti', 'beast', 'icebox_steppe', [17, 20], N, ['claw', 'stomp'], { model: 'mon_yeti', goods: ['frost_cream'] });
M('coldchain_cultist', 'Coldchain Cultist', 'humanoid', 'icebox_steppe', [18, 21], N, ['frostbolt', 'heal_other', 'freeze']);
M('snowpack_golem', 'Snowpack Golem', 'construct', 'icebox_steppe', [18, 21], N, ['slam', 'harden'], { tint: '#f0f8ff', goods: ['ice_cubes'] });
M('brrrtha', 'Brrrtha the Avalanche', 'beast', 'icebox_steppe', [21, 21], C, ['claw', 'stomp', 'roar', 'enrage'], { model: 'mon_yeti', scale: 1.8, goods: ['frost_cream'] });
// Coldstore Peaks 20-24
M('frost_auditor', 'Frost Auditor', 'elemental', 'coldstore_peaks', [21, 23], N, ['frostbolt', 'count_off', 'freeze'], { model: 'mon_frostling', tint: '#4a78e0', goods: ['ice_cubes'],
  text: 'Ice-clerks with clipboards, walking the drag marks Other Rock left in the snow.' });
M('permafrost_elemental', 'Permafrost Elemental', 'elemental', 'coldstore_peaks', [20, 23], N, ['slam', 'freeze', 'frostbolt'], { model: 'mon_frostling', scale: 1.5, goods: ['ice_cubes'] });
M('peak_yeti', 'Peak Yeti', 'beast', 'coldstore_peaks', [21, 24], N, ['claw', 'stomp', 'enrage'], { model: 'mon_yeti', tint: '#5a98f0', goods: ['frost_cream'] });
M('rime_drake', 'Rime Drake', 'dragonkin', 'coldstore_peaks', [22, 24], N, ['bite', 'frostbolt', 'tail_sweep'], { tint: '#a0d0f0', goods: ['ice_cubes'] });
M('cold_storage_sentinel', 'The Cold Storage Sentinel', 'construct', 'coldstore_peaks', [24, 24], C, ['slam', 'freeze', 'harden', 'stomp'], { model: 'mon_golem', scale: 2.2, tint: '#4a90f0' });
// The Foothill Lots 16-21 (Act 4: Hostile Takeover)
M('vane_enforcer', 'Vane Enforcer', 'humanoid', 'foothill_lots', [16, 19], N, ['stab', 'shield_bash', 'net_throw'], { model: 'mon_vane_enforcer', text: 'Vane Consolidated security. Seizes stalls, and adventurers.' });
M('lot_guard_hound', 'Lot Guard Hound', 'beast', 'foothill_lots', [16, 19], N, ['bite', 'howl'], { tint: '#a01c10' });
M('loose_forklift', 'Unmanned Forklift', 'construct', 'foothill_lots', [17, 20], N, ['gore', 'harden'], { model: 'mon_golem', tint: '#ffd000', goods: ['gear_grease'] });
M('overstock_heap', 'Overstock Heap', 'mimic', 'foothill_lots', [18, 21], N, ['slam', 'burst'], { model: 'mon_mimic', scale: 1.3, goods: ['mimic_teeth', 'clockwork_springs'] });
M('site_foreman_grist', 'Site Foreman Grist', 'humanoid', 'foothill_lots', [21, 21], C, ['cleave', 'heal_other', 'summon', 'roar'], { model: 'mon_vane_enforcer', scale: 1.3 });
// Dustmarket Ruins 15-19
M('dust_bunny_swarm', 'Dust Bunny Swarm', 'elemental', 'dustmarket_ruins', [15, 17], N, ['slam', 'split'], { model: 'mon_dustling', goods: ['dust_fluff'] });
M('ruined_shopkeep', 'Ruined Shopkeep', 'undead', 'dustmarket_ruins', [16, 19], N, ['stab', 'markdown'], { model: 'mon_skeleton', goods: ['bone_meal'] });
M('clearance_scavenger', 'Clearance Scavenger', 'humanoid', 'dustmarket_ruins', [15, 18], N, ['stab', 'net_throw', 'heal_other']);
M('the_last_customer', 'The Last Customer', 'undead', 'dustmarket_ruins', [19, 19], C, ['claw', 'roar', 'drain', 'summon'], { model: 'mon_ghoul', scale: 1.6 });
// The Markdown Mire 17-21
M('markdown_eel', 'Markdown Mire Eel', 'beast', 'markdown_mire', [17, 20], N, ['bite', 'headbutt'], { model: 'mon_eel', tint: '#5a8a1a', goods: ['mire_eels'] });
M('ecto_wisp', 'Ectoplasm Wisp', 'spirit', 'markdown_mire', [17, 20], N, ['drain', 'fear_caw'], { tint: '#6ff0d8', goods: ['ecto_soda'] });
M('discount_ghoul', 'Discount Ghoul', 'undead', 'markdown_mire', [18, 21], N, ['claw', 'markdown', 'burst'], { model: 'mon_ghoul' });
M('half_off_hag', 'The Half-Off Hag', 'humanoid', 'markdown_mire', [21, 21], C, ['shadow_bolt', 'markdown', 'lullaby', 'heal_other'], { scale: 1.3 });
// Ashen Outlet 19-23
M('outlet_imp', 'Outlet Imp', 'elemental', 'ashen_outlet', [19, 22], N, ['firebolt', 'burst'], { model: 'mon_imp', goods: ['ember_coals'] });
M('ember_drakeling', 'Ember Drakeling', 'dragonkin', 'ashen_outlet', [20, 23], N, ['bite', 'fire_breath'], { goods: ['dragon_pepper'] });
M('slagforged_golem', 'Slagforged Golem', 'construct', 'ashen_outlet', [20, 23], N, ['slam', 'harden', 'stomp'], { tint: '#e03a10', goods: ['ember_coals'] });
M('furnace_matron', 'Furnace Matron Kessa', 'humanoid', 'ashen_outlet', [23, 23], C, ['firebolt', 'fire_breath', 'heal_other', 'summon'], { scale: 1.2 });
// The Vanishing Quarter 21-25
M('vanishing_shade', 'Vanishing Shade', 'spirit', 'vanishing_quarter', [21, 24], N, ['drain', 'shrink'], { tint: '#3a2a8a', goods: ['vanishing_crumbs'] });
M('shrinkage_thief', 'Shrinkage Thief', 'shrunken', 'vanishing_quarter', [22, 25], N, ['stab', 'ambush', 'shrink', 'flee'], { model: 'mon_shrunken', tint: '#000000' });
M('unclaimed_mimic', 'Unclaimed Mimic', 'mimic', 'vanishing_quarter', [22, 25], N, ['bite', 'ambush'], { goods: ['mimic_teeth'] });
M('the_misplaced', 'The Misplaced', 'spirit', 'vanishing_quarter', [25, 25], C, ['drain', 'shrink', 'roar', 'summon'], { scale: 2, goods: ['vanishing_crumbs'] });
// Grimstock Crater 22-25
M('crater_glass_golem', 'Crater Glass Golem', 'construct', 'grimstock_crater', [22, 25], N, ['slam', 'harden'], { tint: '#6ad07a', goods: ['crater_glass'] });
M('grimstock_drake', 'Grimstock Drake', 'dragonkin', 'grimstock_crater', [23, 25], N, ['bite', 'fire_breath', 'tail_sweep'], { goods: ['dragon_pepper'] });
M('grimstock_ghoul', 'Grimstock Ghoul', 'undead', 'grimstock_crater', [22, 24], N, ['claw', 'gnaw'], { model: 'mon_ghoul', tint: '#18a838' });
M('ashmaw', 'Ashmaw, Crater Tyrant', 'dragonkin', 'grimstock_crater', [25, 25], C, ['bite', 'fire_breath', 'tail_sweep', 'roar'], { scale: 2.6, goods: ['dragon_pepper', 'crater_glass'] });
// The Endcap 24-25
M('endcap_sentinel', 'Endcap Display Sentinel', 'construct', 'the_endcap', [24, 25], N, ['slam', 'harden', 'headbutt'], { tint: '#7a2ac0' });
M('doorbuster_zealot', 'Doorbuster Zealot', 'humanoid', 'the_endcap', [24, 25], N, ['cleave', 'heal_other', 'roar']);
M('grand_mimic', 'Grand Mimic', 'mimic', 'the_endcap', [24, 25], N, ['bite', 'ambush', 'burst'], { scale: 1.4, goods: ['mimic_teeth', 'golden_coupon'] });
M('the_floorwalker', 'The Floorwalker', 'undead', 'the_endcap', [25, 25], C, ['shadow_bolt', 'roar', 'summon', 'drain'], { model: 'mon_skeleton', scale: 1.5, goods: ['golden_coupon'] });

// --- Dungeon monsters (zone = dungeon id). Dungeon trash is elite: 2x HP and XP (see xpForKill).
// The Root Cellar (5), under Brindlemarket
M('cellar_rat', 'Cellar Rat', 'vermin', 'dun_root_cellar', [5, 6], N, ['bite', 'gnaw'], { goods: ['rat_tails'] });
M('brine_slime', 'Brine Slime', 'ooze', 'dun_root_cellar', [5, 6], N, ['slam', 'split'], { model: 'mon_brine_slime', scale: 1.3, goods: ['slime_jelly'] });
M('spud_brute', 'Spud Brute', 'plant', 'dun_root_cellar', [5, 7], N, ['slam', 'headbutt'], { model: 'mon_spud_brute', scale: 1.05 });
M('cellar_hexwife', 'Cellar Hexwife', 'humanoid', 'dun_root_cellar', [6, 6], N, ['shadow_bolt', 'heal_other'], { text: 'Mez her first: she heals the pack.' });
M('sproutling_guard', 'Sproutling Guard', 'plant', 'dun_root_cellar', [6, 7], N, ['slam', 'root_vine'], { model: 'mon_sproutling_guard', scale: 1.1 });
M('hollow_tater', 'Hollow Tater', 'shrunken', 'dun_root_cellar', [5, 6], N, ['slam', 'count_off'], { model: 'mon_hollow_tater', scale: 1.25, text: 'A potato with nothing inside but grey. Mezzable.' });
M('old_spudsworth', 'Old Spudsworth, the Many-Eyed', 'plant', 'dun_root_cellar', [7, 7], B, ['slam', 'stomp', 'summon'], { model: 'old_spudsworth', scale: 2.6, speed: 2.6 });      // scale: his reach and room; the model is built at real size
M('mama_brine', 'Mama Brine', 'ooze', 'dun_root_cellar', [7, 7], B, ['slam', 'slow_spit', 'split'], { model: 'mama_brine', scale: 3, goods: ['slime_jelly'] });
M('boss_root_king', 'The Rotting Root King', 'plant', 'dun_root_cellar', [7, 7], B, ['slam', 'root_vine', 'spore_cloud', 'summon'], { goods: ['mushroom_caps', 'truffles'],
  text: 'A giant turnip with nothing inside it but grey. The Shrink is under the market itself.' });
// The Fungal Deeps (10), beneath Sporewood
M('deep_sporeling', 'Deep Sporeling', 'fungal', 'dun_fungal_deeps', [10, 11], N, ['slam', 'spore_puff'], { model: 'mon_deep_sporeling', goods: ['mushroom_caps'] });
M('deep_bat', 'Deep Glowbat', 'bird', 'dun_fungal_deeps', [10, 11], N, ['bite', 'screech'], { model: 'mon_deep_glowbat', goods: ['bat_wings'] });
M('morel_stalker', 'Morel Stalker', 'fungal', 'dun_fungal_deeps', [11, 12], N, ['claw', 'cleave', 'gnaw'], { model: 'mon_morel_stalker', aggro: 6, goods: ['mushroom_caps'], text: 'Stands with the other mushrooms until you are close enough to regret it. The morel of the story: count the mushrooms.' });
M('returns_clerk', 'Unreturned Clerk', 'humanoid', 'dun_fungal_deeps', [10, 12], N, ['shadow_bolt', 'heal_other'], { model: 'mon_bandit', tint: '#8a50c8', text: 'Mosskin clerks of the Returns desk, mad with waiting. Mez target, two per pack.' });
M('spore_hulk', 'Spore Hulk', 'fungal', 'dun_fungal_deeps', [11, 12], N, ['slam', 'spore_cloud', 'burst'], { model: 'mon_spore_hulk' });
M('gillmaster_fenn', 'Gillmaster Fenn', 'humanoid', 'dun_fungal_deeps', [12, 12], B, ['shadow_bolt', 'heal_other', 'lullaby', 'summon'], { model: 'boss_gillmaster_fenn', scale: 1.12 });
M('puffball_choir', 'The Puffball Choir', 'fungal', 'dun_fungal_deeps', [12, 12], B, ['spore_cloud', 'lullaby', 'burst'], { model: 'boss_puffball_choir', scale: 1.4 });
M('boss_mother_mycel', 'Mother Mycel', 'fungal', 'dun_fungal_deeps', [12, 12], B, ['slam', 'spore_cloud', 'summon', 'drain'], { goods: ['mushroom_caps', 'spore_flour'],
  text: 'The Returns steward, gone mad waiting at an empty desk.' });
// The Bone Pantry (15), Shrinking Marches
M('pantry_skeleton', 'Shelf-Stocker Skeleton', 'undead', 'dun_bone_pantry', [15, 16], N, ['stab', 'shield_bash'], { model: 'mon_pantry_skeleton', scale: 1.12, goods: ['bone_meal'] });
M('pantry_ghoul', 'Pantry Ghoul', 'undead', 'dun_bone_pantry', [15, 16], N, ['claw', 'gnaw'], { model: 'mon_pantry_ghoul', scale: 1.1, goods: ['bone_meal'] });
M('marrow_hound', 'Marrow Hound', 'undead', 'dun_bone_pantry', [15, 16], N, ['bite', 'howl'], { model: 'mon_marrow_hound', scale: 1.2, goods: ['bone_meal'], text: 'Built at the bone counter out of whatever was left. Fetches. Does not bring back.' });
M('late_shift_clerk', 'Late-Shift Temp', 'humanoid', 'dun_bone_pantry', [15, 17], N, ['shadow_bolt', 'heal_other', 'fear_caw'], { tint: '#1c2c6a', text: 'Living temps Vane hired to clear the Pantry, now working for Osric. Mez them; the undead can\'t be.' });
M('ecto_spill', 'Ectoplasm Spill', 'ooze', 'dun_bone_pantry', [15, 16], N, ['slam', 'burst'], { model: 'mon_ecto_spill', scale: 1.1, goods: ['ecto_soda'] });
M('shelf_stable_sentinel', 'The Shelf-Stable Sentinel', 'undead', 'dun_bone_pantry', [17, 17], B, ['cleave', 'shield_bash', 'harden'], { model: 'boss_shelf_sentinel', scale: 1.5 });
M('gristle', 'Gristle', 'undead', 'dun_bone_pantry', [17, 17], B, ['claw', 'gnaw', 'enrage'], { model: 'boss_gristle', scale: 1.5 });
M('marrow', 'Marrow', 'undead', 'dun_bone_pantry', [17, 17], B, ['claw', 'drain', 'enrage'], { model: 'mon_ghoul', scale: 1.8, tint: '#fff4d8' });
M('boss_lich', 'Osric, the Lich of the Late Shift', 'undead', 'dun_bone_pantry', [17, 17], B, ['shadow_bolt', 'drain', 'summon', 'fear_caw'], { goods: ['bone_meal', 'ecto_soda'],
  text: 'The First Market\'s last clerk. Never clocked out. Beaten, his ghost stays on in Brindlemarket.' });
// The Ember Warehouse (20), Vane Consolidated Lot 1
M('warehouse_imp', 'Warehouse Imp', 'elemental', 'dun_ember_warehouse', [20, 21], N, ['firebolt', 'burst'], { model: 'mon_warehouse_imp', scale: 1.12, goods: ['ember_coals'] });
M('pallet_golem', 'Slag Golem', 'construct', 'dun_ember_warehouse', [20, 22], N, ['slam', 'harden'], { model: 'mon_slag_golem', speed: 3, goods: ['ember_coals'] });
M('kindling_crew', 'Vane Night Crew', 'humanoid', 'dun_ember_warehouse', [20, 21], N, ['firebolt', 'heal_other'], { model: 'mon_night_crew', text: 'Mez target: they heal and they shield the imps.' });
M('ember_hound', 'Ember Hound', 'elemental', 'dun_ember_warehouse', [20, 21], N, ['bite', 'gnaw', 'howl'], { model: 'mon_ember_hound', goods: ['ember_coals'], text: 'A pallet that caught fire and took it personally.' });
M('ember_whelp', 'Ember Whelp', 'dragonkin', 'dun_ember_warehouse', [20, 21], N, ['bite', 'fire_breath'], { scale: 0.7, goods: ['dragon_pepper'] });
M('kindling_foreman', 'Kindling Foreman Skorch', 'elemental', 'dun_ember_warehouse', [22, 22], B, ['firebolt', 'fire_breath', 'summon'], { model: 'boss_kindling_foreman' });
M('pallet_colossus', 'The Pallet Colossus', 'construct', 'dun_ember_warehouse', [22, 22], B, ['slam', 'stomp', 'harden'], { model: 'boss_pallet_colossus' });
M('boss_forklift_wyrm', 'The Forklift Wyrm', 'dragonkin', 'dun_ember_warehouse', [22, 22], B, ['bite', 'fire_breath', 'tail_sweep', 'gore'], { goods: ['dragon_pepper', 'ember_coals'] });
// The Freezer Aisle (25), the Walk-In at the edge of the world
M('freezer_frostling', 'Freezer Frostling', 'elemental', 'dun_freezer_aisle', [25, 26], N, ['frostbolt', 'freeze'], { model: 'mon_freezer_frostling', scale: 1.15, goods: ['ice_cubes'] });
M('freezer_yeti', 'Freezer-Burned Yeti', 'beast', 'dun_freezer_aisle', [25, 26], N, ['claw', 'stomp'], { model: 'mon_freezer_yeti', goods: ['frost_cream'] });
M('icebound_cultist', 'Held-for-Later', 'humanoid', 'dun_freezer_aisle', [25, 26], N, ['frostbolt', 'heal_other'], { model: 'mon_icebound_cultist', text: 'People "held for later" who thawed out wrong. Mez target.' });
M('glacial_skitterer', 'Glacial Skitterer', 'spider', 'dun_freezer_aisle', [25, 26], N, ['pinch', 'web'], { model: 'mon_glacial_skitterer', goods: ['ice_cubes'], text: 'Hangs from the ceiling like any other icicle. Count the icicles.' });
M('rimejaw', 'Rimejaw', 'beast', 'dun_freezer_aisle', [27, 27], B, ['claw', 'stomp', 'roar', 'enrage'], { model: 'boss_rimejaw', scale: 1.3 });
M('sister_slush', 'Sister Slush', 'humanoid', 'dun_freezer_aisle', [27, 27], B, ['frostbolt', 'freeze', 'heal_other', 'summon'], { model: 'boss_sister_slush', scale: 1.1 });
M('boss_freezerburn', 'Old Freezerburn', 'elemental', 'dun_freezer_aisle', [27, 27], B, ['slam', 'freeze', 'frostbolt', 'stomp'], { goods: ['ice_cubes', 'frost_cream'],
  text: 'The oldest thing in cold storage, a frost giant asleep in a chest freezer.' });
// The Lost & Found (25), the Vanishing Quarter
M('lost_umbrella', 'Lost Umbrella', 'construct', 'dun_lost_and_found', [25, 26], N, ['bite', 'swoop'], { model: 'mon_umbrella', text: 'Hops on one boot and bites with its ribs.' });
M('claim_clerk', 'Forgotten Coat', 'shrunken', 'dun_lost_and_found', [25, 26], N, ['shadow_bolt', 'heal_other', 'chain_drag'], { model: 'mon_forgotten_coat', text: 'An empty coat that clerks for Madam Claimtag. Mez target.' });
M('unclaimed_horror', 'Suitcase Mimic', 'mimic', 'dun_lost_and_found', [25, 26], N, ['bite', 'ambush', 'burst'], { model: 'mon_suitcase', goods: ['mimic_teeth'] });
M('lost_dust_bunnies', 'Dryer-Lint Bunnies', 'elemental', 'dun_lost_and_found', [25, 26], N, ['slam', 'split'], { model: 'mon_dust_bunnies', scale: 1.2, goods: ['dust_fluff'], text: 'A swarm of lint with other people\'s buttons for eyes.' });
M('sock_serpent', 'Sock Serpent', 'beast', 'dun_lost_and_found', [25, 26], N, ['bite', 'slow_spit'], { model: 'mon_sock_serpent', scale: 1.1, text: 'One sock from every pair in the realm. They found each other.' });
M('odd_sock', 'The Odd Sock', 'spirit', 'dun_lost_and_found', [27, 27], B, ['drain', 'shrink', 'summon'], { model: 'boss_odd_sock' });
M('heap_of_unclaimed', 'The Heap of Unclaimed Things', 'mimic', 'dun_lost_and_found', [27, 27], B, ['slam', 'stomp', 'summon', 'burst'], { model: 'boss_heap_of_unclaimed' });
M('madam_claimtag', 'Madam Claimtag', 'spirit', 'dun_lost_and_found', [27, 27], B, ['drain', 'shrink', 'fear_caw', 'summon', 'shadow_bolt'], { model: 'boss_lost_and_found', goods: ['vanishing_crumbs', 'golden_coupon'] });
// The Grand Closing (25 raid), Vane Consolidated's flagship
M('closing_guard', 'Closing-Time Guard', 'construct', 'raid_grand_closing', [26, 27], N, ['slam', 'headbutt', 'harden'], { model: 'mon_shutter_guard' });
M('doorbuster_devotee', 'Doorbuster Devotee', 'humanoid', 'raid_grand_closing', [26, 27], N, ['cleave', 'heal_other', 'roar'], { model: 'mon_bargain_fiend', text: 'Mez target.' });
M('shadow_shopper', 'Shadow Shopper', 'spirit', 'raid_grand_closing', [26, 27], N, ['drain', 'shrink'], { model: 'mon_shadow_shopper', scale: 1.15 });
M('clearance_mannequin', 'Clearance Mannequin', 'construct', 'raid_grand_closing', [26, 27], N, ['slam', 'markdown'], { model: 'mon_clearance_mannequin', scale: 1.12, text: 'Marked down so often the stickers do the seeing. Hits you with its own left arm.' });
M('feral_cart', 'Feral Cart', 'construct', 'raid_grand_closing', [26, 27], N, ['bite', 'gore'], { model: 'mon_feral_cart', text: 'Broke its coin chain on the first night of the sale.' });
M('the_doorbuster', 'The Doorbuster', 'construct', 'raid_grand_closing', [28, 28], B, ['gore', 'stomp', 'harden', 'summon'], { model: 'boss_doorbuster' });
M('loss_leader', 'The Loss Leader', 'spirit', 'raid_grand_closing', [28, 28], B, ['shrink', 'drain', 'ambush', 'fear_caw'], { model: 'boss_loss_leader' });
M('the_liquidator', 'The Liquidator', 'construct', 'raid_grand_closing', [28, 28], B, ['cleave', 'markdown', 'roar', 'summon', 'stomp'], { model: 'boss_liquidator', goods: ['golden_coupon', 'crater_glass'],
  text: 'Vane Consolidated\'s liquidation engine: a walking cash register the size of a house, built to sell off the world.' });

// What lives in the rivers and lakes (js/world-water.js).
MONSTERS.push(...WATER_MONSTERS);

// Story monster ids (js/story.js EXTERNAL_IDS.monsters) -> monster ids here.
export const STORY_MONSTERS = Object.fromEntries(['weevil_rat', 'flour_mite', 'crumb_slime', 'shrunken_scavenger', 'unrotting_husk',
  'spore_tick', 'mulch_crawler', 'tally_gremlin', 'rust_mite', 'cog_bat', 'bramble_boar', 'steppe_jackal', 'dust_vulture', 'wick_moth',
  'bog_wisp', 'reed_imp', 'repossessor', 'shrunken_clerk', 'vane_enforcer', 'markdown_ghoul', 'frost_auditor'].map(id => ['mon_' + id, id]));

// ---------------------------------------------------------------------------------------------
// The Two Rocks: Grubb, Warden of Two Rocks. Open world, level 5, the end of every race's Act 1
// (js/story.js main_a1_two_rocks). Groups of 1-6, tuned for 3+. Grubb can never die.
export const TWO_ROCKS = {
  id: 'the_two_rocks', zone: 'middling_wood', level: 5, monster: 'boss_grubb', story: 'main_a1_two_rocks',
  group: { min: 1, max: GROUP_SIZE, tunedFor: 3 }, canDie: false,
  props: { rock: 'rock_a', otherRock: 'rock_b', pathLength: 30 },   // meters between the rocks
  // Grubb's whole AI. Nothing else. It never chases and never leaves the path.
  ai: ['walk_to:rock', 'sniff', 'walk_to:other_rock', 'sniff', 'repeat'],
  walkSpeed: 2.2, sniffSec: 2,
  thoughts: ['HM.', '*SNIFF*', 'NICE ROCK', 'OTHER ROCK', 'PATROL...', 'ROCK. ROCK.', 'GOOD PATH', 'MY PATH', 'ONE MORE LAP', 'STOP POKING'],
  leash: { distance: 8, onBreak: 'evade: immune, walks back to the path at full health, phase 1 restarts' },
  lapEnrage: { perLap: 0.05, note: 'each lap it completes (touch Rock, touch Other Rock) adds 5% damage for the rest of the encounter' },
  phases: [
    { id: 'patrol', untilHpPct: 50, text: 'Grubb walks rock to rock and does not attack anyone. It swats whoever stands in its path and grumbles when hit. Its health cannot drop below 50% in this phase.' },
    { id: 'other_rock', fromHpPct: 50, text: 'Repossessors arrive, chain Other Rock and drag it out of the clearing. Grubb stops walking for the first time in recorded history (OTHER ROCK?), turns on them and fights beside the players. It no longer swats players. When every Repossessor is dead, Other Rock slides back into its dent; Grubb sniffs it, heals to full and resumes its patrol, stepping around you on the way back.' },
  ],
  adds: { monster: 'repossessor', count: 4, waves: 2, dragSpeed: 0.6, note: 'If Other Rock is dragged out of the clearing (25 m) the encounter fails and resets; Grubb walks to the empty dent and sniffs it.' },
  mechanics: [
    { name: 'Rock to Rock', needs: ['tank'], text: 'Grubb never stops walking. The tank stands in its path and walks backwards ahead of it, taking the Swats so the others can hit its flanks. Taunts and knockbacks that pull it more than 8 m off the path make it evade and reset.' },
    { name: 'One More Lap', needs: ['healer'], text: 'Each completed lap adds 5% to Swat and Stomp. A slow group faces a hitting-harder Grubb: the healer keeps the tank up as the laps stack.' },
    { name: 'Roar', needs: ['healer', 'cc'], text: 'Every 20 s everyone within 10 m runs in fear for 3 s (base, players). Fear-break songs and immunities save the tank from running into the Swat lane.' },
    { name: 'Tail Sweep', needs: ['tank'], text: 'Hits everyone behind it. Stand at its flanks, never behind; the path keeps it facing down the line, so the danger zone is predictable.' },
    { name: 'Fire Breath', needs: ['healer'], text: 'A cone ahead that leaves the path burning for 6 s. The tank sidesteps and steps back onto the path past the fire.' },
    { name: 'Repossessors', adds: 'repossessor', addCount: 4, ccKind: 'mez', needs: ['cc'], text: 'At 50% four Repossessors chain Other Rock and drag it. Mez, root or stun the ones pulling (each chain stops while its holder is controlled) and kill them one by one. Grubb fights the ones in front of it.' },
  ],
  rewards: { storyItem: 'qi_grubbs_regard', goods: [['woodland_honey', 2]] },
};

// ---------------------------------------------------------------------------------------------
// Dungeons. Boss HP comes from bossHp(): the group's expected damage over most of the enrage timer, which is
// far more than one player can deal in that time. needs on a mechanic = which role it tests.
export const DUNGEONS = [
  {
    id: 'dun_root_cellar', name: 'The Root Cellar', level: 5, levels: [5, 7], kind: 'dungeon', groupSize: GROUP_SIZE, act: 1,
    entrances: ['middling_wood'], entranceNote: 'A trapdoor under the Founders\' Stall in Brindlemarket.',
    lore: 'Something is hollowing out Brindlemarket from below. Every cellar in the market goes down a little too far, and they all end in the same place, where the vegetables nobody ate went grey inside.',
    recommended: { tank: 1, healer: 1, dps: 4, note: 'Bring a mez or a stun. Hexwives heal; the Sproutling Guards are root-immune.' },
    rooms: [
      { id: 'pickling_racks', name: 'The Pickling Racks', encounters: [{ monsters: [['cellar_rat', 4]], note: 'Rat swarms: AoE them down' }, { monsters: [['brine_slime', 2], ['cellar_hexwife', 1]], note: 'Mez the Hexwife; slimes split' }], boss: 'old_spudsworth' },
      { id: 'brine_vats', name: 'The Brine Vats', encounters: [{ monsters: [['hollow_tater', 3], ['cellar_hexwife', 1]], note: 'Hollow Taters "count" you: interrupt or kill fast' }], boss: 'mama_brine' },
      { id: 'root_throne', name: 'The Root Throne', encounters: [{ monsters: [['spud_brute', 2], ['sproutling_guard', 2]], note: 'Brutes stun the tank: healer, be ready' }], boss: 'boss_root_king' },
    ],
    bosses: [
      { monster: 'old_spudsworth', enrageSec: 210, mechanics: [
        { name: 'Mash', needs: ['tank'], text: 'A heavy two-hit combo on his target; anyone but the tank dies to it.' },
        { name: 'Starch Burst', needs: ['healer'], text: 'Group-wide damage every 25 s.' },
        { name: 'Tater Tots', adds: 'cellar_rat', addCount: 3, ccKind: 'mez', needs: ['cc'], text: 'Rats pour out of his eyes and run for the healer. Mez, root or snare them.' },
      ] },
      { monster: 'mama_brine', enrageSec: 240, mechanics: [
        { name: 'Acid Coat', needs: ['tank'], text: 'Stacking armor melt on her target. The tank must hold her: if she turns to a DPS the stacks one-shot them.' },
        { name: 'Vinegar Bath', needs: ['healer'], text: 'Group-wide acid damage for 8 s every 40 s.' },
        { name: 'Pickle Jars', adds: 'brine_slime', addCount: 2, ccKind: 'root', needs: ['cc'], text: 'At 66% and 33% she spits out two Brine Slimes that crawl back to merge and heal her. Root or snare them and burn them (oozes ignore stun and mez).' },
      ] },
      { monster: 'boss_root_king', enrageSec: 300, mechanics: [
        { name: 'Taproot Slam', needs: ['tank'], text: 'A huge hit that knocks back. The tank keeps a wall behind them so the King doesn\'t walk onto his throne pad, where he heals.' },
        { name: 'Rot Bloom', needs: ['healer'], text: 'A disease on three players at once. Cleanse it or heal through it; it jumps to a neighbor if left 10 s.' },
        { name: 'Sproutling Guards', adds: 'sproutling_guard', addCount: 2, ccKind: 'mez', needs: ['cc'], text: 'Two guards sprout at 50%. They are root-immune: mez or stun them until the King is dead.' },
        { name: 'Royal Decree', needs: ['cc'], text: 'A 3 s cast that heals him 15%. Interrupt it.' },
      ] },
    ],
  },
  {
    id: 'dun_fungal_deeps', name: 'The Fungal Deeps', level: 10, levels: [10, 12], kind: 'dungeon', groupSize: GROUP_SIZE, act: 2,
    entrances: ['mycelmere_bog'],
    lore: 'Old Returns\' desk, where everything given away comes back. Nothing has come back in a year, and the Returns steward has gone mad waiting.',
    recommended: { tank: 1, healer: 1, dps: 4, note: 'Two Unreturned Clerks per pack: bring a mezzer.' },
    rooms: [
      { id: 'drain_tunnels', name: 'The Drain Tunnels', encounters: [{ monsters: [['deep_bat', 4]] }, { monsters: [['returns_clerk', 2], ['deep_sporeling', 2]], note: 'Mez one clerk, interrupt the other' }, { monsters: [['morel_stalker', 1], ['deep_sporeling', 2]], note: 'One of these mushrooms is not a mushroom' }], boss: 'gillmaster_fenn' },
      { id: 'choir_cavern', name: 'The Choir Cavern', encounters: [{ monsters: [['spore_hulk', 1], ['deep_sporeling', 3]], note: 'Hulks explode on death: tank faces it away' }, { monsters: [['morel_stalker', 2], ['deep_bat', 2]] }], boss: 'puffball_choir' },
      { id: 'returns_desk', name: 'The Returns Desk', encounters: [{ monsters: [['returns_clerk', 2], ['spore_hulk', 1]] }, { monsters: [['spore_hulk', 1], ['morel_stalker', 1], ['deep_sporeling', 2]] }], boss: 'boss_mother_mycel' },
    ],
    bosses: [
      { monster: 'gillmaster_fenn', enrageSec: 240, mechanics: [
        { name: 'Bodyguard', needs: ['tank'], text: 'Fenn calls two clerks and stands behind them. The tank drags him out of their circle.' },
        { name: 'Clerks', adds: 'returns_clerk', addCount: 2, ccKind: 'mez', needs: ['cc'], text: 'Mez one, kill the other. Unmezzed, they heal Fenn for 10% a cast.' },
        { name: 'Rot Lullaby', needs: ['healer'], text: 'Sleeps a random player while spores tick on everyone. Cleanse the sleeper or heal through.' },
      ] },
      { monster: 'puffball_choir', enrageSec: 270, mechanics: [
        { name: 'Three Voices', needs: ['tank'], text: 'Three puffballs, one health pool. Each hits hard: the tank holds all three on one spot.' },
        { name: 'Harmony', needs: ['healer'], text: 'When all three sing together, heavy group damage for 6 s.' },
        { name: 'Break the Chord', needs: ['cc'], text: 'Stun or interrupt one singer when Harmony starts to cut it to a third.' },
      ] },
      { monster: 'boss_mother_mycel', enrageSec: 330, mechanics: [
        { name: 'Root Crush', needs: ['tank'], text: 'A stacking hit; at 5 stacks the tank is rooted. The tank pops a cooldown at 4.' },
        { name: 'Spore Season', needs: ['healer'], text: 'Clouds cover half the room each minute. Constant damage on anyone in them.' },
        { name: 'Her Children', adds: 'deep_sporeling', addCount: 4, ccKind: 'stun', needs: ['cc'], text: 'Four sporelings walk to her to be "returned" (heals her 5% each). Stun, root and snare them; mez is resisted.' },
        { name: 'Drain', needs: ['cc'], text: 'A channeled drain on a random player. Interrupt it.' },
      ] },
    ],
  },
  {
    id: 'dun_bone_pantry', name: 'The Bone Pantry', level: 15, levels: [15, 17], kind: 'dungeon', groupSize: GROUP_SIZE, act: 3,
    entrances: ['wilted_orchard'],
    lore: 'The First Market\'s emergency larder, under the orchard crypt in the Shrinking Marches. Osric, the last clerk, is still on shift.',
    recommended: { tank: 1, healer: 1, dps: 4, note: 'Undead cannot be mezzed: stuns, roots and the living temps are your CC work.' },
    rooms: [
      { id: 'stockroom', name: 'The Cold Stockroom', encounters: [{ monsters: [['pantry_skeleton', 3], ['late_shift_clerk', 1]], note: 'Mez the temp' }, { monsters: [['marrow_hound', 2], ['pantry_skeleton', 1]] }], boss: 'shelf_stable_sentinel' },
      { id: 'meat_locker', name: 'The Meat Locker', encounters: [{ monsters: [['pantry_ghoul', 2], ['marrow_hound', 1]] }, { monsters: [['ecto_spill', 2], ['late_shift_clerk', 1]] }], boss: 'gristle' },
      { id: 'the_till', name: 'The Last Till', encounters: [{ monsters: [['late_shift_clerk', 2], ['pantry_skeleton', 2]] }], boss: 'boss_lich' },
    ],
    bosses: [
      { monster: 'shelf_stable_sentinel', enrageSec: 270, mechanics: [
        { name: 'Shelf Life', needs: ['tank'], text: 'Gains armor every 20 s that only an armor-shred debuff removes. The tank keeps it up.' },
        { name: 'Shield Bash', needs: ['healer'], text: 'Stuns the tank; heavy hits follow. The healer pre-heals.' },
        { name: 'Restock', adds: 'pantry_skeleton', addCount: 3, ccKind: 'root', needs: ['cc'], text: 'Three skeletons step off the shelves. Root or stun them away from the healer; they can\'t be mezzed.' },
      ] },
      { monster: 'gristle', enrageSec: 300, mechanics: [
        { name: 'Two Butchers', needs: ['tank'], text: 'Gristle and Marrow fight together, each stacking a bleed on its own target. Tanks swap (a second plate class or a Wrangler pet holds one) every 5 stacks.' },
        { name: 'Shared Larder', needs: ['healer'], text: 'Within 10 m of each other they heal each other: keep them apart, which splits the healer between two tanks.' },
        { name: 'Feeding Frenzy', needs: ['cc'], text: 'Below 30% each enrages. Stun or root the one you are not killing so they don\'t meet.' },
      ] },
      { monster: 'boss_lich', enrageSec: 360, mechanics: [
        { name: 'Overtime', needs: ['tank'], text: 'He summons the night staff on the tank\'s spot; the tank moves him off the circles.' },
        { name: 'Closing Announcement', needs: ['cc'], text: 'A 4 s cast that fears the group for 8 s. Interrupt it.' },
        { name: 'Drain the Till', needs: ['healer'], text: 'Drains three players at once. Heavy healing phase every 45 s.' },
        { name: 'Night Staff', adds: 'late_shift_clerk', addCount: 2, ccKind: 'mez', needs: ['cc'], text: 'Living temps: mez them or they heal him.' },
      ] },
    ],
  },
  {
    id: 'dun_ember_warehouse', name: 'The Ember Warehouse', level: 20, levels: [20, 22], kind: 'dungeon', groupSize: GROUP_SIZE, act: 4,
    entrances: ['foothill_lots'],
    lore: 'Vane Consolidated Lot 1, in the Cogspire foothills. Vane\'s forklift has grown wings, and the warehouse has been burning since.',
    recommended: { tank: 1, healer: 1, dps: 4, note: 'Fire resist helps. Night Crews must be mezzed.' },
    rooms: [
      { id: 'loading_dock', name: 'The Loading Dock', encounters: [{ monsters: [['warehouse_imp', 3], ['kindling_crew', 1]] }, { monsters: [['ember_hound', 2]] }], boss: 'kindling_foreman' },
      { id: 'pallet_maze', name: 'The Pallet Maze', encounters: [{ monsters: [['pallet_golem', 2]] }, { monsters: [['ember_hound', 2], ['kindling_crew', 1]] }, { monsters: [['ember_whelp', 3], ['kindling_crew', 1]] }], boss: 'pallet_colossus' },
      { id: 'forklift_bay', name: 'The Forklift Bay', encounters: [{ monsters: [['ember_whelp', 2], ['pallet_golem', 1]] }, { monsters: [['ember_hound', 2], ['warehouse_imp', 2]] }], boss: 'boss_forklift_wyrm' },
    ],
    bosses: [
      { monster: 'kindling_foreman', enrageSec: 270, mechanics: [
        { name: 'Stoke', needs: ['tank'], text: 'Each hit on the tank stacks fire damage; the tank drags him through the sprinklers to put it out.' },
        { name: 'Crew Call', adds: 'kindling_crew', addCount: 2, ccKind: 'mez', needs: ['cc'], text: 'Two Night Crew run in to shield him. Mez them; while shielded he is immune.' },
        { name: 'Flashover', needs: ['healer'], text: 'Room-wide fire every 30 s.' },
      ] },
      { monster: 'pallet_colossus', enrageSec: 300, mechanics: [
        { name: 'Crush', needs: ['tank'], text: 'A huge hit that needs a tank cooldown every third swing.' },
        { name: 'Avalanche of Crates', needs: ['healer'], text: 'Falling crates hit random players hard.' },
        { name: 'Shed Pallets', adds: 'pallet_golem', addCount: 2, ccKind: 'stun', needs: ['cc'], text: 'At 50% two Slag Golems break off. No mez: stun-lock and root them.' },
      ] },
      { monster: 'boss_forklift_wyrm', enrageSec: 360, mechanics: [
        { name: 'Tines', needs: ['tank'], text: 'Lifts the tank and throws them; a second player must taunt or the Wyrm runs free.' },
        { name: 'Forklift Charge', needs: ['cc'], text: 'Charges down an aisle. Snare or root it as the charge starts to cut it short, then kite it through the sprinklers.' },
        { name: 'Burning Aisles', needs: ['healer'], text: 'Leaves fire on the floor the group must cross. Healing check.' },
        { name: 'Whelp Clutch', adds: 'ember_whelp', addCount: 3, ccKind: 'root', needs: ['cc'], text: 'Three whelps hatch at 30%. Root them (mez is resisted) and AoE.' },
      ] },
    ],
  },
  {
    id: 'dun_freezer_aisle', name: 'The Freezer Aisle', level: 25, levels: [25, 27], kind: 'dungeon', groupSize: GROUP_SIZE, act: 5,
    entrances: ['coldstore_peaks'], entranceNote: 'The Walk-In, at the edge of the world.',
    lore: 'Where things are "held for later". Old Freezerburn guards it, and past him Prosper Vane sits frozen solid with both arms around Other Rock.',
    recommended: { tank: 1, healer: 1, dps: 4, note: 'Frost resist helps; one mezzer and one cleanser.' },
    rooms: [
      { id: 'cold_hall', name: 'The Cold Hall', encounters: [{ monsters: [['freezer_frostling', 2], ['glacial_skitterer', 1], ['icebound_cultist', 1]] }], boss: 'rimejaw' },
      { id: 'slush_chapel', name: 'The Slush Chapel', encounters: [{ monsters: [['icebound_cultist', 2], ['freezer_yeti', 1], ['glacial_skitterer', 1]] }], boss: 'sister_slush' },
      { id: 'deep_freeze', name: 'The Deep Freeze', encounters: [{ monsters: [['freezer_yeti', 2], ['freezer_frostling', 1], ['glacial_skitterer', 2]] }], boss: 'boss_freezerburn' },
    ],
    bosses: [
      { monster: 'rimejaw', enrageSec: 300, mechanics: [
        { name: 'Frostbite', needs: ['tank'], text: 'Stacking slow on the tank; swap or cooldown at 6 stacks.' },
        { name: 'Avalanche Roar', needs: ['healer'], text: 'Group damage plus fear.' },
        { name: 'Pack', adds: 'freezer_yeti', addCount: 2, ccKind: 'mez', needs: ['cc'], text: 'Two yetis join at 50%: mez one, root the other.' },
      ] },
      { monster: 'sister_slush', enrageSec: 300, mechanics: [
        { name: 'Ice Ward', needs: ['tank'], text: 'A ward that reflects melee from the front; the tank turns her so the ward faces a wall.' },
        { name: 'Flash Freeze', needs: ['healer', 'cc'], text: 'Stuns two players. Cleanse or heal through; interrupt her follow-up Shatter.' },
        { name: 'Congregation', adds: 'icebound_cultist', addCount: 2, ccKind: 'mez', needs: ['cc'], text: 'Two Held-for-Later who heal her. Mez both.' },
      ] },
      { monster: 'boss_freezerburn', enrageSec: 420, mechanics: [
        { name: 'Lid Slam', needs: ['tank'], text: 'Slams his freezer lid on the tank: a huge hit every 15 s.' },
        { name: 'Stand in the Cold Aisle', needs: ['healer'], text: 'The room warms up and he gets stronger unless players stand in the cold aisle, which hurts. The healer keeps them alive in it.' },
        { name: 'Ice Cubes', adds: 'freezer_frostling', addCount: 3, ccKind: 'stun', needs: ['cc'], text: 'Frostlings that refreeze him if they reach the freezer. Stun or snare them (no roots on elementals).' },
      ] },
    ],
  },
  {
    id: 'dun_lost_and_found', name: 'The Lost & Found', level: 25, levels: [25, 27], kind: 'dungeon', groupSize: GROUP_SIZE,
    entrances: ['vanishing_quarter'],
    lore: 'Everything that goes missing on the Long Counter ends up here: socks, umbrellas, keys, whole streets, and lately people. Madam Claimtag keeps it all.',
    recommended: { tank: 1, healer: 1, dps: 4, note: 'Spirits ignore roots and snares: bring stuns and a mezzer.' },
    rooms: [
      { id: 'umbrella_stand', name: 'The Umbrella Stand', encounters: [{ monsters: [['lost_umbrella', 3], ['lost_dust_bunnies', 1]] }, { monsters: [['claim_clerk', 2], ['unclaimed_horror', 1]] }], boss: 'odd_sock' },
      { id: 'heap', name: 'The Heap', encounters: [{ monsters: [['unclaimed_horror', 1], ['lost_dust_bunnies', 1], ['sock_serpent', 1]] }], boss: 'heap_of_unclaimed' },
      { id: 'claim_desk', name: 'The Claim Desk', encounters: [{ monsters: [['claim_clerk', 2], ['lost_umbrella', 1], ['sock_serpent', 1]] }], boss: 'madam_claimtag' },
    ],
    bosses: [
      { monster: 'odd_sock', enrageSec: 300, mechanics: [
        { name: 'Mismatched', needs: ['tank'], text: 'Splits in two; each is tanked apart or they pair back up and heal.' },
        { name: 'Static Cling', needs: ['healer'], text: 'Players linked in pairs share damage.' },
        { name: 'Lint', needs: ['cc'], text: 'Lint wisps drift to it to heal it: stun them (roots don\'t work on spirits).' },
      ] },
      { monster: 'heap_of_unclaimed', enrageSec: 330, mechanics: [
        { name: 'Collapse', needs: ['tank'], text: 'Falls on whoever is in front. The tank keeps it facing a wall.' },
        { name: 'Sharp Objects', needs: ['healer'], text: 'Bleeds on random players.' },
        { name: 'Unclaimed', adds: 'claim_clerk', addCount: 2, ccKind: 'mez', needs: ['cc'], text: 'Clerks come to claim it back and heal it: mez them.' },
      ] },
      { monster: 'madam_claimtag', enrageSec: 420, mechanics: [
        { name: 'Claim Ticket', needs: ['tank'], text: 'Tags the tank; after 10 s the tag pulls them into the Lost pile. A second player taunts for the 10 s it takes to escape.' },
        { name: 'Finders Keepers', needs: ['healer'], text: 'Steals a buff from every player and heals off them. Heavy healing check.' },
        { name: 'Lost Souls', adds: 'claim_clerk', addCount: 3, ccKind: 'mez', needs: ['cc'], text: 'Mez the clerks before they file the group as lost (wipe at 3 files).' },
        { name: 'Last Call', needs: ['cc'], text: 'A long fear cast. Interrupt it.' },
      ] },
    ],
  },
  {
    id: 'raid_grand_closing', name: 'The Grand Closing', level: 25, levels: [26, 28], kind: 'raid', groupSize: RAID_SIZE,
    entrances: ['the_endcap'],
    lore: 'Vane Consolidated\'s flagship, where the Liquidator has been running a closing-down sale on the whole world. The deals are to die for.',
    recommended: { tank: 2, healer: 3, dps: 7, note: 'Two groups of six. Two tanks, three healers, at least two mezzers.' },
    rooms: [
      { id: 'front_doors', name: 'The Front Doors', encounters: [{ monsters: [['feral_cart', 2], ['closing_guard', 1], ['doorbuster_devotee', 2]] }], boss: 'the_doorbuster' },
      { id: 'stockroom_dark', name: 'The Dark Stockroom', encounters: [{ monsters: [['clearance_mannequin', 2], ['shadow_shopper', 2], ['doorbuster_devotee', 2]] }], boss: 'loss_leader' },
      { id: 'liquidation_floor', name: 'The Liquidation Floor', encounters: [{ monsters: [['closing_guard', 1], ['clearance_mannequin', 1], ['feral_cart', 1], ['doorbuster_devotee', 2]] }], boss: 'the_liquidator' },
    ],
    bosses: [
      { monster: 'the_doorbuster', enrageSec: 420, mechanics: [
        { name: 'Ram', needs: ['tank'], text: 'Rams its tank across the room; the off-tank picks it up before it rams the healers.' },
        { name: 'Stampede', needs: ['healer'], text: 'Waves of shadow shoppers trample the raid.' },
        { name: 'Devotees', adds: 'doorbuster_devotee', addCount: 4, ccKind: 'mez', needs: ['cc'], text: 'Four devotees: mez two, kill two, swap.' },
      ] },
      { monster: 'loss_leader', enrageSec: 420, mechanics: [
        { name: 'Vanish', needs: ['tank'], text: 'Disappears and reappears behind a random player. Tanks taunt it back within 3 s.' },
        { name: 'Shrinkage', needs: ['healer'], text: 'Steals 5% max health from the raid each minute until it dies.' },
        { name: 'Shadow Shoppers', adds: 'shadow_shopper', addCount: 4, ccKind: 'stun', needs: ['cc'], text: 'Spirits that drain healers. Stun-chain them (no roots).' },
      ] },
      { monster: 'the_liquidator', enrageSec: 540, mechanics: [
        { name: 'Final Markdown', needs: ['tank'], text: 'Stacking armor loss; tank swap at 4 stacks.' },
        { name: 'Everything Must Go', needs: ['healer'], text: 'Raid-wide damage that grows every phase.' },
        { name: 'Closing Staff', adds: 'doorbuster_devotee', addCount: 3, ccKind: 'mez', needs: ['cc'], text: 'Mez the staff it calls each phase.' },
        { name: 'Attention Shoppers', needs: ['cc'], text: 'Interrupt the announcement or the raid is feared for 10 s.' },
      ] },
    ],
  },
];

// ---------------------------------------------------------------------------------------------
// Quest givers for leveling and economy quests. Most are townsfolk who become customers of your shop when you
// finish their quests. (The story's named characters live in js/story.js NPCS.)
export const NPCS = [
  { id: 'baker_crumley', name: 'Baker Crumley', zone: 'furrowfield', city: 'crumbton', role: 'baker' },
  { id: 'farmer_wendt', name: 'Farmer Wendt', zone: 'furrowfield', role: 'farmer' },
  { id: 'miller_ossa', name: 'Miller Ossa', zone: 'millbrook_downs', role: 'miller' },
  { id: 'sheriff_tallow', name: 'Sheriff Tallow', zone: 'millbrook_downs', role: 'lawkeeper' },
  { id: 'reeve_marrowby', name: 'Reeve Marrowby', zone: 'scarecrow_ridge', role: 'reeve' },
  { id: 'nurse_chanterelle', name: 'Nurse Chanterelle', zone: 'gillshade_glen', city: 'mulch_halls', role: 'nursery keeper' },
  { id: 'grocer_lichen', name: 'Grocer Lichen', zone: 'gillshade_glen', city: 'mulch_halls', role: 'grocer' },
  { id: 'warden_puffbottom', name: 'Warden Puffbottom', zone: 'puffcap_thicket', role: 'ranger' },
  { id: 'brother_inkcap', name: 'Brother Inkcap', zone: 'mycelmere_bog', role: 'priest of Old Returns' },
  { id: 'tinker_bolla', name: 'Tinker Bolla', zone: 'tinker_terraces', city: 'gearhold', role: 'tinker' },
  { id: 'quartermaster_gant', name: 'Quartermaster Gant', zone: 'tinker_terraces', city: 'gearhold', role: 'supplier' },
  { id: 'railwarden_kess', name: 'Railwarden Kess', zone: 'slagstep_pass', role: 'rail warden' },
  { id: 'lampwright_doyle', name: 'Lampwright Doyle', zone: 'whistling_shafts', role: 'miner' },
  { id: 'aunt_snorra', name: 'Aunt Snorra', zone: 'tuskgrass_plains', city: 'snoutfall', role: 'smokehouse keeper' },
  { id: 'trader_grunwick', name: 'Trader Grunwick', zone: 'tuskgrass_plains', city: 'snoutfall', role: 'caravan master' },
  { id: 'digger_ferra', name: 'Digger Ferra', zone: 'truffle_barrows', role: 'truffle digger' },
  { id: 'caravan_boss_hroth', name: 'Caravan Boss Hroth', zone: 'thornback_mesa', role: 'caravan guard' },
  { id: 'keeper_wisplight', name: 'Keeper Wisplight', zone: 'dewdrop_isle', city: 'wickhaven', role: 'lighthouse keeper' },
  { id: 'chandler_pip', name: 'Chandler Pipkin', zone: 'dewdrop_isle', city: 'wickhaven', role: 'candle seller' },
  { id: 'petalwright_vee', name: 'Petalwright Vee', zone: 'moonpetal_isle', role: 'florist' },
  { id: 'harbormaster_quill', name: 'Harbormaster Tamsin', zone: 'tidewick_reef', role: 'harbormaster' },
  { id: 'guildmistress_vell', name: 'Guildmistress Vell', zone: 'middling_wood', city: 'brindlemarket', role: 'Merchants\' Guild' },
  { id: 'ratcatcher_oddny', name: 'Ratcatcher Oddny', zone: 'middling_wood', city: 'brindlemarket', role: 'ratcatcher' },
  { id: 'bounty_clerk_morrow', name: 'Bounty Clerk Morrow', zone: 'middling_wood', city: 'brindlemarket', role: 'bounty board' },
  { id: 'woodward_alder', name: 'Woodward Alder', zone: 'middling_wood', role: 'keeper of the wood roads' },
  { id: 'last_color_maud', name: 'Maud of Last Color', zone: 'greying_fields', role: 'dyer, the last one with color' },
  { id: 'tollbreaker_ines', name: 'Tollbreaker Ines', zone: 'the_tollroad', role: 'road warden' },
  { id: 'salter_bram', name: 'Salter Bram', zone: 'haggler_flats', role: 'salt merchant' },
  { id: 'cidermaker_hesk', name: 'Cidermaker Hesk', zone: 'wilted_orchard', role: 'cider maker' },
  { id: 'iceman_ruddle', name: 'Iceman Ruddle', zone: 'rimefrost_hollows', role: 'ice cutter' },
  { id: 'depot_chief_ylva', name: 'Depot Chief Ylva', zone: 'icebox_steppe', role: 'depot chief' },
  { id: 'peak_guide_orr', name: 'Peak Guide Orr', zone: 'coldstore_peaks', role: 'mountain guide' },
  { id: 'union_rep_hobb', name: 'Union Rep Hobb', zone: 'foothill_lots', role: 'organizer of the paved-over' },
  { id: 'squatter_maddox', name: 'Squatter Maddox', zone: 'dustmarket_ruins', role: 'salvager' },
  { id: 'eelwife_brannagh', name: 'Eelwife Brannagh', zone: 'markdown_mire', role: 'eel seller' },
  { id: 'dockmaster_cinder', name: 'Dockmaster Cinder', zone: 'ashen_outlet', role: 'dockmaster' },
  { id: 'claimkeeper_ebb', name: 'Claimkeeper Ebb', zone: 'vanishing_quarter', role: 'finder of things' },
  { id: 'glassblower_sefa', name: 'Glassblower Sefa', zone: 'grimstock_crater', role: 'glassblower' },
  { id: 'concierge_halloway', name: 'Concierge Halloway', zone: 'the_endcap', role: 'Vane employee with a conscience' },
  ...GIVERS,                          // the second giver of a hub (js/quest-lines.js)
];
for (const n of NPCS) n.becomesCustomer = true;

// ---------------------------------------------------------------------------------------------
// Points of interest: the named places of each field zone (4-7 a zone). js/zone.js spreads them out from the
// plaza into the wilds, joins them to the road network and builds each as a cluster of set pieces (by kind) with
// its own camps. kind picks the set pieces (zone.js POI_KIT); mons are monster ids its camps favour (they live in
// the zone); dungeon: this place holds that dungeon's entrance. Pure data, checked by world-check.
const P = (id, name, kind, text, mons = [], o = {}) => ({ id, name, kind, text, mons, ...o });
export const POI_KINDS = ['mill', 'farmstead', 'shrine', 'pond', 'camp', 'grove', 'barrow', 'spires', 'ruin', 'wreck', 'works', 'lot', 'mine',
  'burnt', 'tollfort', 'pools', 'saltworks', 'market', 'graveyard', 'icefield', 'depot', 'warehouse', 'shadow', 'crystal'];
export const ZONE_POIS = {
  furrowfield: [
    P('ff_lower_wheel', "Dunnet's Lower Wheel", 'mill', 'The old mill downstream of Crumbton. The flour sacks here empty overnight too.', ['flour_mite', 'weevil_rat']),
    P('ff_rye_rows', 'The Rye Rows', 'farmstead', 'Hedged fields where the weevil-rats have dug a second, smaller farm under the first.', ['weevil_rat', 'greedy_crow']),
    P('ff_crowtop', 'Crowtop Hill', 'shrine', 'A bald hill where the crows hold court around a harvest shrine nobody tends.', ['greedy_crow', 'sackcloth_scarecrow']),
    P('ff_sackcloth_yard', 'Sackcloth Yard', 'farmstead', "A scarecrow maker's yard. Some of the stock got up and left.", ['sackcloth_scarecrow']),
    P('ff_crumbpond', 'Crumbpond', 'pond', 'A mill pond gone thick and sweet with spilled flour. The slimes love it.', ['crumb_slime']),
    P('ff_thin_camp', "The Thin Men's Camp", 'camp', 'Where the grey scavengers stack what they carry off from the mill.', ['shrunken_scavenger']),
  ],
  millbrook_downs: [
    P('md_threewheel', 'Threewheel Mills', 'mill', 'Three water mills on one stream, and one miller still working them.', ['millpond_slime']),
    P('md_grainthief_hollow', 'Grainthief Hollow', 'camp', 'A hollow full of stolen sacks and the bandits sleeping on them.', ['grainthief_bandit']),
    P('md_hive_banks', 'The Hive Banks', 'grove', 'Stream banks honeycombed by brookside wasps. Bring something for the swelling.', ['brookside_wasp']),
    P('md_coyote_downs', 'Coyote Downs', 'barrow', 'High grass and old stones where the coyotes den.', ['downs_coyote']),
    P('md_great_millpond', 'The Great Millpond', 'pond', 'The biggest pond on the Downs. The slimes in it are the size of carts.', ['millpond_slime']),
  ],
  scarecrow_ridge: [
    P('sr_harvest_moon', 'The Harvest Moon Shrine', 'shrine', "The cult's high shrine, where the harvest is asked to eat the farmers back.", ['harvest_cultist']),
    P('sr_stuffing_sheds', 'The Stuffing Sheds', 'farmstead', 'Where scarecrows were made. The hollow ones still come back here to be refilled.', ['hollow_scarecrow']),
    P('sr_murdercrow_roost', 'Murdercrow Roost', 'spires', 'Wind-cut rocks white with crows. They count you as you climb.', ['ridge_murdercrow']),
    P('sr_reapers_camp', "The Reapers' Camp", 'camp', 'Tents of the harvest cult, sharpening scythes by the fire.', ['harvest_cultist']),
    P('sr_straw_court', 'The Straw Court', 'ruin', 'A ring of fallen walls where the Straw Magistrate holds its trials.', ['hollow_scarecrow']),
  ],
  gillshade_glen: [
    P('gg_unrotting_heaps', 'The Unrotting Heaps', 'grove', 'Compost that will not rot. The husks in it will not lie down either.', ['unrotting_husk', 'mulch_crawler']),
    P('gg_tickmoss', 'Tickmoss Meadow', 'pond', 'A glowing meadow round a still pool, thick with spore ticks.', ['spore_tick']),
    P('gg_old_ring', 'The Old Ring', 'shrine', 'A fairy ring of standing caps. The sporelings wander it in circles.', ['wandering_sporeling']),
    P('gg_batroot', 'Batroot Hollow', 'grove', 'Hollow roots where the gillshade bats hang in rows.', ['gillshade_bat']),
    P('gg_grey_gatherers', "Grey Gatherers' Camp", 'camp', 'The Shrunken scavengers have camped right under the Mulch Halls.', ['shrunken_scavenger']),
  ],
  puffcap_thicket: [
    P('pt_pips_paths', "Pip's Paths", 'grove', "The runner's trails, kept open with a stick and a lot of sneezing.", ['puffcap_stalker']),
    P('pt_weaver_nests', 'The Weaver Nests', 'grove', 'Webs strung between puffcaps, heavy with spores and worse.', ['thicket_weaver']),
    P('pt_briarwolf_den', 'Briarwolf Den', 'barrow', 'A thorn den under a fallen cap. The wolves come out at the pop of a puffcap.', ['briar_wolf']),
    P('pt_popping_ring', 'The Popping Ring', 'shrine', 'A clearing of standing stones where the stalkers wait to be stepped on.', ['puffcap_stalker']),
    P('pt_rangers_camp', "Ranger's Old Camp", 'camp', "Warden Puffbottom's first camp, abandoned to the thicket.", ['briar_wolf', 'thicket_weaver']),
  ],
  mycelmere_bog: [
    P('mb_deep_drain', 'The Deep Drain', 'ruin', "Where the bog drains down to Old Returns' desk. Nothing has come back up in a year.", ['rotcap_cultist'], { dungeon: 'dun_fungal_deeps' }),
    P('mb_shambler_flats', 'Shambler Flats', 'pond', 'Black water and the things that walk out of it.', ['mire_shambler']),
    P('mb_rotcap_chapel', 'The Rotcap Chapel', 'shrine', 'A cult chapel grown from one huge rotting cap.', ['rotcap_cultist']),
    P('mb_sunk_barge', 'The Sunk Barge', 'wreck', 'A spore barge that sank where the fen bats roost.', ['fen_bat']),
    P('mb_sludge_pool', "Sludgemother's Pool", 'pond', 'The thickest, warmest part of the bog. Something big lives in it.', ['mire_shambler']),
  ],
  tinker_terraces: [
    P('tt_counting_floor', 'The Counting Floor', 'works', 'An open terrace of the Inventory Engine where the tally gremlins have got in.', ['tally_gremlin']),
    P('tt_rust_yard', 'The Rust Yard', 'lot', 'Scrap left out in the rain. The rust mites eat it from the inside.', ['rust_mite', 'rust_slime']),
    P('tt_boiler_row', 'Boiler Row', 'works', 'A terrace of boilers that no one is allowed to switch off.', ['spanner_imp']),
    P('tt_bat_flues', 'The Bat Flues', 'works', 'Chimneys the cog bats moved into when the fires went out.', ['cog_bat']),
    P('tt_scrap_tents', 'The Scrap Tents', 'camp', 'Grey scavengers carrying off Gearhold one bolt at a time.', ['shrunken_scavenger']),
  ],
  slagstep_pass: [
    P('sp_long_switchback', 'The Long Switchback', 'mine', 'Rail switchbacks down the pass, crates stacked by the track.', ['crate_golem']),
    P('sp_slag_fields', 'The Slag Fields', 'burnt', 'Heaps of foundry slag, still warm. The wolves sleep on them.', ['slagstep_wolf']),
    P('sp_rustlers_hideout', "Rustlers' Hideout", 'camp', 'Ore rustlers waiting for the next cart down.', ['ore_rustler']),
    P('sp_hornet_works', 'The Hornet Works', 'works', 'A brass workshop the hornets took over. They are made of the same stuff.', ['brass_hornet']),
    P('sp_rockslide', 'The Rockslide', 'spires', 'Where half the mountain came down, and some of it still moves.', ['crate_golem']),
  ],
  whistling_shafts: [
    P('ws_shaft_one', 'Shaft One', 'mine', 'The first shaft, and the loudest. The screechers nest in the whistle.', ['shaft_screecher']),
    P('ws_digging_works', 'The Digging Works', 'works', 'Automatons still digging, never told to stop.', ['runaway_automaton']),
    P('ws_gloom_galleries', 'The Gloom Galleries', 'mine', 'Dark galleries where the gloom imps play with the lamps.', ['gloom_imp']),
    P('ws_webbed_shaft', 'Webbed Shaft', 'mine', 'A shaft strung shut with web.', ['shaft_weaver']),
    P('ws_boilerheart_pit', 'The Boilerheart Pit', 'burnt', 'A pit round a boiler that grew a temper.', ['runaway_automaton']),
  ],
  foothill_lots: [
    P('fl_lot_one', 'Lot 1: The Ember Warehouse', 'warehouse', "Vane Consolidated's first lot. Its warehouse is still burning inside.", ['vane_enforcer'], { dungeon: 'dun_ember_warehouse' }),
    P('fl_kennels', 'Lot 4 Kennels', 'lot', "The guard hounds' lot, fenced twice.", ['lot_guard_hound']),
    P('fl_forklift_yard', 'The Forklift Yard', 'lot', 'Forklifts with no drivers, still loading.', ['loose_forklift']),
    P('fl_overstock_lot', 'Overstock Lot', 'warehouse', 'A lot buried in stock nobody ordered. Some of the heaps move.', ['overstock_heap']),
    P('fl_picket_line', 'The Picket Line', 'camp', "The paved-over's picket camp, Union Rep Hobb's people.", ['vane_enforcer']),
    P('fl_site_office', 'The Site Office', 'lot', "Site Foreman Grist's hut and the lot he will not let anyone leave.", ['vane_enforcer']),
  ],
  tuskgrass_plains: [
    P('tg_nibbler_warrens', 'The Nibbler Warrens', 'barrow', 'Grass holes everywhere. Mind your ankles.', ['prairie_nibbler']),
    P('tg_bramble_wallow', 'Bramble Wallow', 'pond', 'A muddy wallow the bramble boars will not share.', ['bramble_boar']),
    P('tg_vulture_rocks', 'Vulture Rocks', 'spires', 'Red rocks the dust vultures circle all day.', ['dust_vulture']),
    P('tg_thin_hunt', 'The Thin Hunt Camp', 'camp', 'A hunting camp with no meat on the racks.', ['steppe_jackal', 'shrunken_scavenger']),
    P('tg_thistle_patch', 'The Thistle Patch', 'farmstead', 'A field of turnips that bite back.', ['thistle_turnip']),
  ],
  truffle_barrows: [
    P('tb_first_barrow', 'The First Barrow', 'barrow', 'The oldest mound, with the best truffles and the worst neighbours.', ['barrow_shambler']),
    P('tb_hog_copse', 'Hog Copse', 'grove', 'An oak copse rooted up by truffle hogs.', ['truffle_hog']),
    P('tb_spider_mound', 'The Spider Mound', 'barrow', 'A barrow webbed shut from the inside.', ['barrow_spider']),
    P('tb_poachers_hide', "Poachers' Hide", 'camp', "Truffle poachers who dig where they shouldn't.", ['truffle_poacher']),
    P('tb_wardens_ring', "The Warden's Ring", 'shrine', 'Standing stones round the barrow the Warden guards.', ['barrow_shambler']),
  ],
  thornback_mesa: [
    P('tm_gutgrins_toll', "Gutgrin's Toll", 'camp', "The renegade chief's toll camp across the caravan trail.", ['thornback_raider']),
    P('tm_razorback_scrub', 'Razorback Scrub', 'spires', 'Thorn scrub and red spires where the razorhogs run.', ['thornback_razorhog']),
    P('tm_shriekhen_nests', 'Shriekhen Nests', 'spires', 'Nests on every ledge. Earplugs recommended.', ['mesa_shriekhen']),
    P('tm_red_bowl', 'The Red Bowl', 'burnt', 'A bowl of red dust that gets up and walks.', ['red_dustling']),
    P('tm_raider_lookout', 'Raider Lookout', 'tollfort', 'A lookout tower over the trail to Brindlemarket.', ['thornback_raider']),
  ],
  dewdrop_isle: [
    P('di_glass_tidepools', 'The Glass Tidepools', 'pools', 'Clear pools full of crabs that pinch candles out.', ['dewdrop_crab', 'tidepool_slime']),
    P('di_mothlight', 'Mothlight Meadow', 'pond', 'A meadow pond where the wick moths gather at dusk.', ['wick_moth']),
    P('di_reed_banks', 'The Reed Banks', 'grove', 'Tall reeds and the imps that hide in them.', ['reed_imp', 'bog_wisp']),
    P('di_pinchleys_wreck', "Pinchley's Wreck", 'wreck', 'A wrecked lantern ship. A very large crab lives aboard.', ['dewdrop_crab']),
    P('di_snuffers_camp', "The Snuffers' Camp", 'camp', "Grey scavengers carrying off the island's candles.", ['shrunken_scavenger']),
  ],
  moonpetal_isle: [
    P('mi_night_meadow', 'The Night Meadow', 'pond', 'Flowers that open only at night, and moths that come to them.', ['moonpetal_moth']),
    P('mi_wreck_cove', 'Wreck Cove', 'wreck', 'The wrecks of the ships that came for the flowers. The crews never left.', ['drowned_deckhand']),
    P('mi_thorn_garden', 'The Thorn Garden', 'grove', 'A wild garden kept by thornsprites, who do not like visitors.', ['thornsprite']),
    P('mi_gull_rocks', 'Gull Rocks', 'spires', 'Sea stacks loud with reef gulls.', ['reef_gull']),
    P('mi_thistlewick_bower', "Lady Thistlewick's Bower", 'shrine', 'A ring of moon stones round a bower of thorns.', ['thornsprite']),
  ],
  tidewick_reef: [
    P('tr_smugglers_cove', "Smugglers' Cove", 'wreck', 'Where the smugglers run the reef by dark of moon.', ['tidewick_smuggler']),
    P('tr_barnacle_flats', 'Barnacle Flats', 'pools', 'Shallows crusted with barnacles, some of them very large.', ['barnacle_brute']),
    P('tr_eel_lights', 'The Eel Lights', 'pools', 'Pools lit from below by lantern eels.', ['lantern_eel']),
    P('tr_old_light', 'The Old Light', 'ruin', 'A fallen lighthouse, its lamp long out.', ['tidewick_smuggler']),
    P('tr_brinewyrm_shoal', 'Brinewyrm Shoal', 'pools', 'Deep water where something young and very hungry swims.', ['lantern_eel']),
  ],
  middling_wood: [
    P('mw_honey_oaks', 'The Honey Oaks', 'grove', 'Old oaks dripping with Middling honey, and the badgers who think it is theirs.', ['honey_badger']),
    P('mw_grouse_glade', 'Grouse Glade', 'grove', 'A glade where the wood grouse drum all morning.', ['wood_grouse']),
    P('mw_counting_post', 'The Counting Post', 'tollfort', 'A Shrunken checkpoint on the trade road, "counting" travellers.', ['shrunken_clerk']),
    P('mw_woodwards_lodge', "Woodward's Lodge", 'farmstead', "Woodward Alder's lodge, where the wood roads are mapped and mended.", ['wood_grouse']),
    P('mw_elder_stones', 'The Elder Stones', 'shrine', 'Standing stones older than Brindlemarket, younger than the Two Rocks.', ['honey_badger', 'shrunken_clerk']),
  ],
  greying_fields: [
    P('gf_last_color', 'Last Color Dyeworks', 'farmstead', "Maud's dyeworks, the last place with color, under siege by grey.", ['grey_farmhand']),
    P('gf_grey_barns', 'The Grey Barns', 'farmstead', 'Barns of grey wheat and grey cows that do not moo.', ['grey_farmhand']),
    P('gf_hound_rows', 'The Hound Rows', 'ruin', 'Kennels of the Shrunken hounds, chained to nothing.', ['shrunken_hound']),
    P('gf_marked_furrows', 'The Marked Furrows', 'graveyard', 'Fields of marked-down graves. The ghouls rise at a discount.', ['markdown_ghoul']),
    P('gf_pickpockets_camp', "Pickpockets' Camp", 'camp', 'Brindle pickpockets resting between jobs.', ['brindle_pickpocket']),
    P('gf_bailiffs_post', "The Bailiff's Post", 'tollfort', 'Where Bailiff Hollowcoat signs the repossession orders.', ['shrunken_hound']),
  ],
  the_tollroad: [
    P('tl_fort_surcharge', 'Fort Surcharge Outworks', 'tollfort', "The first toll fort's outer works, bristling with Vane weapons.", ['tollroad_highwayman']),
    P('tl_fort_levy', 'Fort Levy', 'tollfort', 'The second toll fort. It charges you for leaving, too.', ['tollroad_highwayman']),
    P('tl_wolf_ditch', 'The Wolf Ditch', 'grove', 'A ditch by the road where the tollroad wolves wait for stragglers.', ['tollroad_wolf']),
    P('tl_broken_caravans', 'The Broken Caravans', 'market', 'Abandoned caravans. Some of the crates have teeth.', ['caravan_mimic']),
    P('tl_duchess_booth', "The Duchess's Booth", 'tollfort', "Duchess Overcharge's gilded toll booth.", ['tollroad_highwayman']),
  ],
  haggler_flats: [
    P('hf_salt_pans', 'The Salt Pans', 'saltworks', 'White pans to the horizon, and scuttlers under the crust.', ['saltflat_scuttler']),
    P('hf_bad_bargain', 'The Bad Bargain', 'ruin', 'A ruined trading post where the ghosts still try to talk you down.', ['haggling_ghoul']),
    P('hf_dustling_basin', 'Dustling Basin', 'saltworks', 'A basin where the salt rises in whirling dustlings.', ['salt_dustling']),
    P('hf_brine_wrecks', 'Brine Sound Wrecks', 'wreck', 'Hulks on the shore of the Brine Sound.', ['saltflat_scuttler']),
    P('hf_lowballs_camp', "The Lowball's Camp", 'camp', 'Where the Lowball makes offers nobody can refuse.', ['haggling_ghoul']),
  ],
  wilted_orchard: [
    P('wo_coreheart_crypt', 'The Coreheart Crypt', 'graveyard', "The orchard family's crypt. The Bone Pantry opens beneath it.", ['orchard_ghoul'], { dungeon: 'dun_bone_pantry' }),
    P('wo_wilting_rows', 'The Wilting Rows', 'grove', 'Rows of dying trees, some of them walking.', ['wilted_treant']),
    P('wo_cider_press', 'The Old Cider Press', 'mill', 'A press leaking hard cider that has gone very hard indeed.', ['hard_cider_slime']),
    P('wo_fruit_barn', 'The Fruit Barn', 'farmstead', 'A barn of rotting apples and the bats that came for them.', ['orchard_fruitbat']),
    P('wo_wormwood_hollow', "Wormwood's Hollow", 'grove', 'The oldest tree in the orchard, rotten through and very awake.', ['wilted_treant']),
  ],
  rimefrost_hollows: [
    P('rh_thaw_springs', 'The Thaw Springs', 'pond', 'Warm springs in a frozen valley, crowded with frostlings budding off the ice.', ['rimefrost_frostling']),
    P('rh_rimefang_pass', 'Rimefang Pass', 'icefield', 'A narrow pass where the wolves hunt in white.', ['rimefang_wolf']),
    P('rh_ice_cutters', "The Ice Cutters' Camp", 'camp', "Iceman Ruddle's crews, cutting blocks for the Depot.", ['rimefrost_frostling']),
    P('rh_hoarfrost_caves', 'The Hoarfrost Caves', 'icefield', 'Ice caves strung with frozen web.', ['hoarfrost_weaver']),
    P('rh_glacius_tongue', "Glacius's Tongue", 'icefield', "The glacier's snout, where Glacius wakes.", ['rimefrost_frostling']),
  ],
  icebox_steppe: [
    P('is_depot_yard', 'The Depot Yard', 'depot', 'Freezer chests stacked by the thousand, waiting to be "held for later".', ['coldchain_cultist']),
    P('is_cold_chain_camp', 'The Cold Chain Camp', 'camp', 'The cult that guards the stock. They do not take returns.', ['coldchain_cultist']),
    P('is_yeti_fields', 'Yeti Fields', 'icefield', 'Snowfields where the yetis graze on ice.', ['icebox_yeti']),
    P('is_snowpack_lines', 'The Snowpack Lines', 'depot', 'Golems of packed snow standing in rows, guarding pallets.', ['snowpack_golem']),
    P('is_brrrthas_store', "Brrrtha's Cold Store", 'depot', 'The coldest store on the steppe, and its keeper.', ['icebox_yeti']),
  ],
  coldstore_peaks: [
    P('cp_walk_in', 'The Walk-In', 'icefield', 'The door of the Freezer Aisle, at the edge of the world.', ['frost_auditor'], { dungeon: 'dun_freezer_aisle' }),
    P('cp_drag_marks', 'The Drag Marks', 'icefield', 'Frost auditors walk the drag marks up to the Walk-In.', ['frost_auditor']),
    P('cp_drake_eyrie', 'Rime Drake Eyrie', 'spires', 'Peaks where the rime drakes nest.', ['rime_drake']),
    P('cp_last_thaw_camp', 'Last Thaw Camp', 'camp', "Peak Guide Orr's high camp, the last warm fire.", ['peak_yeti']),
    P('cp_sentinels_shelf', "The Sentinel's Shelf", 'depot', 'A shelf of ice the Cold Storage Sentinel guards.', ['permafrost_elemental']),
  ],
  dustmarket_ruins: [
    P('dr_empty_shelves', 'The Empty Shelves', 'market', 'Street after street of empty market stalls.', ['ruined_shopkeep']),
    P('dr_dust_warrens', 'The Dust Warrens', 'ruin', 'Where the dust bunnies grew up, and up.', ['dust_bunny_swarm']),
    P('dr_clearance_camp', 'Clearance Camp', 'camp', 'Scavengers picking over what the Clearance left.', ['clearance_scavenger']),
    P('dr_old_arcade', 'The Old Arcade', 'ruin', 'A colonnade of shopfronts, every door ajar.', ['ruined_shopkeep']),
    P('dr_last_till', 'The Last Till', 'market', 'One stall still open, and its one customer.', ['dust_bunny_swarm']),
  ],
  markdown_mire: [
    P('mm_sunken_bazaar', 'The Sunken Bazaar', 'market', 'Stalls up to their awnings in swamp water.', ['discount_ghoul']),
    P('mm_eel_runs', 'The Eel Runs', 'pond', 'Channels thick with markdown eels.', ['markdown_eel']),
    P('mm_clearance_lights', 'The Clearance Lights', 'ruin', 'Ecto wisps drifting over drowned columns.', ['ecto_wisp']),
    P('mm_half_off_hollow', 'Half-Off Hollow', 'camp', 'A camp of ghouls haggling over the dead.', ['discount_ghoul']),
    P('mm_hags_pool', "The Hag's Pool", 'pond', 'Where the Half-Off Hag stirs her pot.', ['markdown_eel']),
  ],
  ashen_outlet: [
    P('ao_burning_rows', 'The Burning Rows', 'burnt', 'Warehouses that burned for a hundred years and are still warm.', ['outlet_imp']),
    P('ao_drakeling_kilns', 'The Drakeling Kilns', 'burnt', 'Kilns where the ember drakelings hatch.', ['ember_drakeling']),
    P('ao_slag_foundry', 'The Slag Foundry', 'works', 'A foundry the golems never left.', ['slagforged_golem']),
    P('ao_warehouse_nine', 'Outlet Warehouse 9', 'warehouse', 'The last warehouse standing, smoking at the seams.', ['outlet_imp']),
    P('ao_matrons_furnace', "The Matron's Furnace", 'burnt', 'The great furnace and its keeper.', ['slagforged_golem']),
  ],
  vanishing_quarter: [
    P('vq_lost_and_found', 'The Lost & Found', 'shadow', 'Where the missing goods went. The counter is sometimes there.', ['unclaimed_mimic'], { dungeon: 'dun_lost_and_found' }),
    P('vq_shade_streets', 'The Shade Streets', 'shadow', 'Streets that are only sometimes there, and their shades.', ['vanishing_shade']),
    P('vq_shrinkage_row', 'Shrinkage Row', 'market', 'Where the shrinkage thieves fence what they took.', ['shrinkage_thief']),
    P('vq_half_square', 'Half Square', 'ruin', 'A square with half its buildings missing.', ['vanishing_shade']),
    P('vq_misplaced_corner', 'The Misplaced Corner', 'shadow', 'A corner of the city nobody can find twice.', ['unclaimed_mimic']),
  ],
  grimstock_crater: [
    P('gc_glass_fields', 'The Glass Fields', 'crystal', 'Green glass to the crater wall, and golems made of it.', ['crater_glass_golem']),
    P('gc_slag_nests', 'The Slag Nests', 'burnt', "Drakes nesting in the slag of the First Market's warehouse.", ['grimstock_drake']),
    P('gc_ghoul_pit', 'The Ghoul Pit', 'graveyard', 'A pit where the warehouse staff were buried in a hurry.', ['grimstock_ghoul']),
    P('gc_rim_camp', 'Rim Camp', 'camp', "A glassblowers' camp on the crater rim.", ['crater_glass_golem']),
    P('gc_ashmaw_hollow', "Ashmaw's Hollow", 'crystal', "The crater's deepest point, and the oldest drake.", ['grimstock_drake']),
  ],
  the_endcap: [
    P('ec_front_doors', 'The Front Doors', 'warehouse', "The flagship's doors, open all night. The Grand Closing begins inside.", ['endcap_sentinel'], { dungeon: 'raid_grand_closing' }),
    P('ec_far_lots', 'The Far Lots', 'lot', 'Parking lots to the horizon, lit all night.', ['doorbuster_zealot']),
    P('ec_returns_dock', 'The Returns Dock', 'lot', 'Where returns go to be refused.', ['grand_mimic']),
    P('ec_the_queue', 'The Queue', 'camp', 'Doorbuster zealots camped out for the sale.', ['doorbuster_zealot']),
    P('ec_garden_centre', 'The Garden Centre', 'lot', "The Floorwalker's own department.", ['endcap_sentinel']),
  ],
};

// ---------------------------------------------------------------------------------------------
// XP. Killing monsters is the leveling path; quests add a sliver of XP on top of their gold and goods.
export const KILL_TARGET = n => Math.round(10 + 4 * (n - 1) + 0.1 * (n - 1) ** 2);   // same-level kills from n to n+1
export const killBase = L => 10 + 5 * L;                                              // XP for a same-level normal kill
// XP needed to go from level n to n + 1 (n = 1..24). Level 25 is the cap: returns 0.
export function xpToLevel(n) {
  if (n < 1 || n >= MAX_LEVEL) return 0;
  return killBase(n) * KILL_TARGET(n);
}
export const totalXpTo = L => { let s = 0; for (let n = 1; n < L; n++) s += xpToLevel(n); return s; };
// The same curve for whoever keeps a character's total XP (the server, the offline world): XP_TO_LEVEL[n - 1]
// is the XP from level n to n + 1, and levelForXp turns a total into a level. This file is the one source of
// truth: tools/gen-backend-seed.mjs writes XP_TO_LEVEL into the database (aotd.config xp_to_level).
export const XP_TO_LEVEL = Array.from({ length: MAX_LEVEL - 1 }, (_, i) => xpToLevel(i + 1));
export function levelForXp(total) {
  let L = 1, left = Math.max(0, total || 0);
  while (L < MAX_LEVEL && left >= XP_TO_LEVEL[L - 1]) { left -= XP_TO_LEVEL[L - 1]; L++; }
  return L;
}
// A story questline's XP: xpPct percent of the level the character is in (nothing at the cap).
export const questlineXp = (xpPct, level) => (level >= MAX_LEVEL || level < 1 ? 0 : Math.round(xpToLevel(level) * (xpPct || 0) / 100));
export const RANK_XP = { normal: 1, champion: 3, boss: 10 };
// Tim, 2026-12-21: kill and quest XP 20% higher, a real bonus for grouping and for fighting above your level.
// Quest XP is paid x XP_MULT x QUEST_XP_MULT where it is paid (questPay: game.js, net.js turn_in_quest; aotd.turn_in_quest
// with config xp_mult, which is the two multiplied), so the quest rows themselves keep their base values.
export const XP_MULT = 1.2;
export const QUEST_XP_MULT = 10;                            // Tim, 2026-12-25: "quests need to give like 10 times as much experience": about a level a quest
export const XP_UP = { perLevel: 0.15, maxLevels: 5 };     // +15% a level above you, up to +75%
export const XP_GRAY = { at: 0.1, step: 0.8, floor: 0.05 };   // gray kills: Tim wants much less XP, not none
export const XP_GROUP = 0.5;                                // a group shares (1 + 0.5 per extra member) x a solo kill
export const questPay = xp => Math.round((xp || 0) * XP_MULT * QUEST_XP_MULT);
export const DUNGEON_XP_MULT = 2;   // dungeon trash is elite
// XP one player gets for a kill. opts: rank, groupSize (XP is split with a group bonus), dungeon.
// How a kill's (or a job's) level against yours scales its XP: +15% a level above you up to +75%, less below,
// and far below (gray) still a little: 10% at the gray line, x0.8 a level past it, never under 5%.
export function levelMod(level, playerLevel) {
  const diff = level - playerLevel, gray = playerLevel <= 5 ? -4 : -5;
  return diff <= gray ? Math.max(XP_GRAY.floor, XP_GRAY.at * XP_GRAY.step ** (gray - diff))
    : diff > 0 ? 1 + XP_UP.perLevel * Math.min(diff, XP_UP.maxLevels) : 1 + 0.18 * diff;
}
// XP for work (Tim, 2026-12-21: "killing players and farming nodes and crafting things should give xp also, so people
// should be able to level off of crafting"): a share of a same-level kill at the job's level, scaled like a kill.
//   craft     any recipe, at the recipe's level (Trade Orders take items.js TRADE.secs each, so crafting levels
//             about three quarters as fast as killing: econ-sim check 5b)
//   gather    a herb, ore or wood node, at its tier's level (TIER_LEVEL); skin a corpse; pick a mushroom;
//   identify  a mushroom, at its tier's level
// PvP kills pay xpForKill at the victim's level as a champion (game.js pvpXp), once per victim per PVP_XP_SECS.
//   fish      a catch, at the water's tier;
//   cook      a dish, at its tier's level (its ingredients already paid for the gathering)
// Tim, 2026-12-26: "increase the gathering experience by like 4x": the kinds in GATHER_WORK pay GATHER_XP_MULT times
// that, to the point; crafting and cooking do not. A farm harvest is 'gather'. The most XP the server takes in one claim
// is net.js lootBudget and aotd.claim_loot (keep the two alike, and above what a busy gatherer earns: gather-xp.test.mjs).
export const XP_FROM = { craft: 0.25, gather: 0.5, skin: 0.3, pick: 0.25, identify: 0.35, fish: 0.2, cook: 0.12 };
export const GATHER_XP_MULT = 4, GATHER_WORK = ['gather', 'skin', 'pick', 'identify', 'fish'];
export const TIER_LEVEL = t => [3, 8, 13, 18, 23][Math.max(1, Math.min(5, t || 1)) - 1];
export const PVP_XP_SECS = 600;
export function xpForWork(kind, level, playerLevel) {
  if (playerLevel >= MAX_LEVEL || !XP_FROM[kind]) return 0;
  return Math.max(1, Math.round(killBase(level) * XP_FROM[kind] * levelMod(level, playerLevel) * XP_MULT)) * (GATHER_WORK.includes(kind) ? GATHER_XP_MULT : 1);
}
export function xpForKill(monsterLevel, playerLevel, opts = {}) {
  const { rank = 'normal', groupSize = 1, dungeon = false } = opts;
  if (playerLevel >= MAX_LEVEL) return 0;
  const mod = levelMod(monsterLevel, playerLevel);
  const g = Math.max(1, Math.min(RAID_SIZE, groupSize));
  const groupBonus = 1 + XP_GROUP * (g - 1);
  const xp = killBase(monsterLevel) * mod * (RANK_XP[rank] || 1) * (dungeon ? DUNGEON_XP_MULT : 1) * groupBonus / g;
  return Math.max(1, Math.round(xp * XP_MULT));
}

// Quest rewards. XP goes by the level of whoever does the quest (Tim, 2026-12-25: "quests need to give exp relational to
// the players level"): so many percent of the level they are in. Repeatable and daily quests give gold and goods only.
export const QUEST_XP_PCT = { kill: 8, collect: 8, deliver: 7, gather: 7, bounty: 14, shop_order: 6 };
// The zones' own lines (js/quest-lines.js). The higher the level, the smaller a part of it ten kills are, so the quest
// pays a larger part.
export const LINE_XP_PCT = { visit: 8, talk: 5, bounty: 14 };
export const lineXpPct = (type, level) => (level < 5 ? 5 : LINE_XP_PCT[type] || Math.min(15, Math.round(9 + level * 0.5)));
// A quest you have outgrown by more than five levels pays a tenth less a level, down to a quarter (never nothing).
export const QUEST_FADE = { after: 5, step: 10, floor: 25 };
export const questFade = (minLevel, level) => Math.max(QUEST_FADE.floor, 100 - QUEST_FADE.step * Math.max(0, level - minLevel - QUEST_FADE.after));
// Whole numbers until the last division, so aotd.turn_in_quest rounds to the same XP. Before questPay.
export const worldQuestXp = (q, level) => (level >= MAX_LEVEL || level < 1 ? 0 : Math.round(xpToLevel(level) * (q.rewards.xpPct || 0) * questFade(q.minLevel, level) / 10000));
export const QUEST_GOLD_MULT = { kill: 1, collect: 1, deliver: 0.9, gather: 1, bounty: 2, shop_order: 1.4 };
export const goldForQuest = (level, type, repeat) => Math.round((6 + 3 * level + 0.25 * level * level) * (QUEST_GOLD_MULT[type] || 1) * (repeat === 'daily' ? 1.5 : 1));

// ---------------------------------------------------------------------------------------------
// Quests. Leveling, economy and repeatables only (the story and the epic endgame chains live in js/story.js).
// Objective forms: { kill: [monster, n] } { collect: [good, n, fromMonster] } { deliver: [good, n, toNpc] }
// { gather: [materialId, n] } { bounty: monster } { shop_order: [good, n] } (stock and sell N in your own shop)
// { visit: poi } (walk to a place of ZONE_POIS) { talk: npc } (done when you get there); deliver may name the monster the
// goods come off as a fourth word.
export const QUESTS = [];
// was: the title a quest had when the database was given it. Its id is made of that one and never changes.
const Q = (zone, giver, type, level, title, obj, extra = {}) => {
  const id = 'q_' + (extra.id || (extra.was || title).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
  const repeat = extra.daily ? 'daily' : extra.repeatable ? 'repeatable' : null;
  QUESTS.push({
    id, title, ...(extra.was ? { was: extra.was } : {}), zone, giver, type, level, objective: obj, text: extra.text || TEXTS[id] || '',
    repeatable: !!extra.repeatable || !!extra.daily, daily: !!extra.daily, minLevel: extra.minLevel || Math.max(1, level - 2),
    rewards: { gold: goldForQuest(level, type, repeat), goods: extra.goods || [], xpPct: repeat ? 0 : QUEST_XP_PCT[type] },
  });
};
const R = { repeatable: true }, DAILY = { daily: true, minLevel: 25 };

// Furrowfield
Q('furrowfield', 'farmer_wendt', 'kill', 1, 'Weevils in the Rye', { kill: ['weevil_rat', 8] }, { text: 'They ate the seed corn. And the scarecrow\'s hat.' });
Q('furrowfield', 'baker_crumley', 'collect', 2, 'Eggs for the Ovens', { collect: ['crow_eggs', 6, 'greedy_crow'] }, { goods: [['crow_eggs', 2]] });
Q('furrowfield', 'farmer_wendt', 'kill', 3, 'Crumbs Everywhere', { kill: ['crumb_slime', 8] });
Q('furrowfield', 'baker_crumley', 'gather', 3, 'Thyme for the Herb Loaf', { gather: ['cellar_thyme', 6] });
Q('furrowfield', 'farmer_wendt', 'kill', 4, 'Stuffing the Scarecrows', { kill: ['sackcloth_scarecrow', 6] });
Q('furrowfield', 'baker_crumley', 'bounty', 5, 'The Grain Bin King', { bounty: 'gnawbert' }, { goods: [['rat_tails', 5]] });
Q('furrowfield', 'baker_crumley', 'shop_order', 3, 'Crumbton Bake Sale', { shop_order: ['flour_sacks', 5] }, R);
// Millbrook Downs
Q('millbrook_downs', 'miller_ossa', 'kill', 5, 'Slime in the Millrace', { kill: ['millpond_slime', 8] });
Q('millbrook_downs', 'miller_ossa', 'collect', 6, 'Sweetening the Flour', { collect: ['honeycomb', 6, 'brookside_wasp'] }, { goods: [['honeycomb', 2]] });
Q('millbrook_downs', 'sheriff_tallow', 'kill', 7, 'Coyote Count', { kill: ['downs_coyote', 10] });
Q('millbrook_downs', 'sheriff_tallow', 'kill', 8, 'Grain Thieves', { kill: ['grainthief_bandit', 8] });
Q('millbrook_downs', 'sheriff_tallow', 'bounty', 9, 'Wanted: Hogshead', { bounty: 'hogshead' });
Q('millbrook_downs', 'miller_ossa', 'deliver', 6, 'Flour to Puffbottom', { deliver: ['flour_sacks', 3, 'warden_puffbottom'] }, { text: 'A trade run across the Sporewood border.' });
Q('millbrook_downs', 'miller_ossa', 'shop_order', 7, 'Jelly for the Millers', { shop_order: ['slime_jelly', 8] }, R);
// Scarecrow Ridge
Q('scarecrow_ridge', 'reeve_marrowby', 'kill', 9, 'Hollow Eyes', { kill: ['hollow_scarecrow', 10] });
Q('scarecrow_ridge', 'reeve_marrowby', 'kill', 10, 'The Murder on the Ridge', { kill: ['ridge_murdercrow', 10] });
Q('scarecrow_ridge', 'reeve_marrowby', 'kill', 11, 'Bad Moon Rising', { kill: ['harvest_cultist', 10] });
Q('scarecrow_ridge', 'reeve_marrowby', 'bounty', 12, 'Court Adjourned', { bounty: 'straw_magistrate' });
Q('scarecrow_ridge', 'reeve_marrowby', 'gather', 10, 'Sage Harvest', { gather: ['sporecap_sage', 8] }, R);
// Gillshade Glen
Q('gillshade_glen', 'nurse_chanterelle', 'kill', 1, 'Ticks in the Nursery', { kill: ['spore_tick', 8] });
Q('gillshade_glen', 'nurse_chanterelle', 'kill', 2, 'Sporelings Who Wandered Off', { kill: ['wandering_sporeling', 8] }, { text: 'They have gone feral. Gently, please.' });
Q('gillshade_glen', 'grocer_lichen', 'collect', 3, 'Wings for the Window', { collect: ['bat_wings', 6, 'gillshade_bat'] }, { goods: [['bat_wings', 2]] });
Q('gillshade_glen', 'grocer_lichen', 'kill', 4, 'Crawlers in the Mulch', { kill: ['mulch_crawler', 8] });
Q('gillshade_glen', 'nurse_chanterelle', 'bounty', 5, 'Grandmother Morel Won\'t Wake Up', { bounty: 'grandmother_morel' });
Q('gillshade_glen', 'grocer_lichen', 'shop_order', 3, 'Caps by the Sack', { shop_order: ['mushroom_caps', 10] }, R);
// Puffcap Thicket
Q('puffcap_thicket', 'warden_puffbottom', 'kill', 5, 'Stalked', { kill: ['puffcap_stalker', 8] });
Q('puffcap_thicket', 'warden_puffbottom', 'kill', 6, 'Weavers in the Thicket', { kill: ['thicket_weaver', 8] });
Q('puffcap_thicket', 'warden_puffbottom', 'gather', 7, 'Mossbark', { gather: ['mossbark', 8] });
Q('puffcap_thicket', 'warden_puffbottom', 'kill', 8, 'Briar Wolves', { kill: ['briar_wolf', 10] });
Q('puffcap_thicket', 'warden_puffbottom', 'bounty', 9, 'Old Puffbelly', { bounty: 'old_puffbelly' });
Q('puffcap_thicket', 'warden_puffbottom', 'deliver', 7, 'Spore Flour for Millbrook', { deliver: ['spore_flour', 4, 'miller_ossa'] });
// Mycelmere Bog
Q('mycelmere_bog', 'brother_inkcap', 'kill', 9, 'Shamblers', { kill: ['mire_shambler', 10] });
Q('mycelmere_bog', 'brother_inkcap', 'kill', 11, 'The Rotcap Heresy', { kill: ['rotcap_cultist', 10] });
Q('mycelmere_bog', 'brother_inkcap', 'collect', 10, 'Bat Wings by the Tray', { collect: ['bat_wings', 8, 'fen_bat'] });
Q('mycelmere_bog', 'brother_inkcap', 'bounty', 12, 'The Sludgemother', { bounty: 'sludgemother' });
// Tinker Terraces
Q('tinker_terraces', 'tinker_bolla', 'kill', 1, 'Rust Mites', { kill: ['rust_mite', 8] });
Q('tinker_terraces', 'tinker_bolla', 'collect', 2, 'Springs from the Bats', { collect: ['clockwork_springs', 6, 'cog_bat'] }, { goods: [['clockwork_springs', 2]] });
Q('tinker_terraces', 'quartermaster_gant', 'kill', 3, 'Rust Never Sleeps', { kill: ['rust_slime', 8] });
Q('tinker_terraces', 'quartermaster_gant', 'gather', 3, 'Tin for the Terraces', { gather: ['tin_scrap', 6] });
Q('tinker_terraces', 'tinker_bolla', 'kill', 4, 'Imps in the Spanners', { kill: ['spanner_imp', 8] });
Q('tinker_terraces', 'quartermaster_gant', 'bounty', 5, 'Foreman Clank\'s Last Shift', { bounty: 'foreman_clank' });
Q('tinker_terraces', 'quartermaster_gant', 'shop_order', 4, 'Grease Monkey', { shop_order: ['gear_grease', 8] }, R);
// Slagstep Pass
Q('slagstep_pass', 'railwarden_kess', 'kill', 5, 'Wolves on the Line', { kill: ['slagstep_wolf', 8] });
Q('slagstep_pass', 'railwarden_kess', 'kill', 6, 'Crate Expectations', { kill: ['crate_golem', 8] });
Q('slagstep_pass', 'railwarden_kess', 'kill', 7, 'Hornet Nest', { kill: ['brass_hornet', 8] });
Q('slagstep_pass', 'railwarden_kess', 'kill', 8, 'Ore Thieves', { kill: ['ore_rustler', 8] });
Q('slagstep_pass', 'railwarden_kess', 'bounty', 9, 'Clear the Rockslide', { bounty: 'the_rockslide' });
Q('slagstep_pass', 'railwarden_kess', 'deliver', 7, 'Springs to Snoutholt', { deliver: ['clockwork_springs', 4, 'digger_ferra'] });
// Whistling Shafts
Q('whistling_shafts', 'lampwright_doyle', 'kill', 9, 'Screechers', { kill: ['shaft_screecher', 10] });
Q('whistling_shafts', 'lampwright_doyle', 'kill', 10, 'Stop Digging', { kill: ['runaway_automaton', 10] });
Q('whistling_shafts', 'lampwright_doyle', 'gather', 10, 'Copper Seam', { gather: ['copper_coil', 8] });
Q('whistling_shafts', 'lampwright_doyle', 'kill', 11, 'Lights Out in the Shafts', { kill: ['gloom_imp', 10] });
Q('whistling_shafts', 'lampwright_doyle', 'bounty', 12, 'Boilerheart', { bounty: 'boilerheart' });
// Tuskgrass Plains
Q('tuskgrass_plains', 'aunt_snorra', 'kill', 1, 'Nibblers', { kill: ['prairie_nibbler', 8] });
Q('tuskgrass_plains', 'aunt_snorra', 'collect', 2, 'Jerky Season', { collect: ['thorn_jerky', 6, 'bramble_boar'] }, { goods: [['thorn_jerky', 2]] });
Q('tuskgrass_plains', 'trader_grunwick', 'kill', 3, 'Jackals at the Caravan', { kill: ['steppe_jackal', 8] });
Q('tuskgrass_plains', 'trader_grunwick', 'kill', 4, 'Thistle Turnips', { kill: ['thistle_turnip', 8] });
Q('tuskgrass_plains', 'aunt_snorra', 'bounty', 5, 'Old Scarback', { bounty: 'old_scarback' }, { goods: [['thorn_jerky', 3]] });
Q('tuskgrass_plains', 'trader_grunwick', 'shop_order', 4, 'Jerky for the Road', { shop_order: ['thorn_jerky', 6] }, R);
// Truffle Barrows
Q('truffle_barrows', 'digger_ferra', 'collect', 5, 'Truffle Season', { collect: ['truffles', 6, 'truffle_hog'] }, { goods: [['truffles', 1]] });
Q('truffle_barrows', 'digger_ferra', 'kill', 6, 'Barrow Spiders', { kill: ['barrow_spider', 8] });
Q('truffle_barrows', 'digger_ferra', 'kill', 7, 'Dug Too Deep', { kill: ['barrow_shambler', 10] });
Q('truffle_barrows', 'digger_ferra', 'kill', 8, 'Poachers', { kill: ['truffle_poacher', 8] });
Q('truffle_barrows', 'digger_ferra', 'bounty', 9, 'Put the Warden to Rest', { bounty: 'barrow_warden' });
Q('truffle_barrows', 'digger_ferra', 'deliver', 7, 'Truffles for Switchback', { deliver: ['truffles', 3, 'railwarden_kess'] });
// Thornback Mesa
Q('thornback_mesa', 'caravan_boss_hroth', 'kill', 9, 'Razorhogs', { kill: ['thornback_razorhog', 10] });
Q('thornback_mesa', 'caravan_boss_hroth', 'kill', 10, 'Dust in the Wind', { kill: ['red_dustling', 10] });
Q('thornback_mesa', 'caravan_boss_hroth', 'kill', 11, 'Raider Tax', { kill: ['thornback_raider', 10] });
Q('thornback_mesa', 'caravan_boss_hroth', 'bounty', 12, 'Gutgrin\'s Fall', { bounty: 'chief_gutgrin' });
Q('thornback_mesa', 'caravan_boss_hroth', 'collect', 10, 'Shriek-Hen Eggs', { collect: ['crow_eggs', 8, 'mesa_shriekhen'] }, R);
// Dewdrop Isle
Q('dewdrop_isle', 'keeper_wisplight', 'kill', 1, 'Crabs with Opinions', { kill: ['dewdrop_crab', 8] });
Q('dewdrop_isle', 'chandler_pip', 'collect', 2, 'Oil from the Moths', { collect: ['lantern_oil', 6, 'wick_moth'] }, { goods: [['lantern_oil', 2]] });
Q('dewdrop_isle', 'keeper_wisplight', 'kill', 3, 'Tidepool Trouble', { kill: ['tidepool_slime', 8] });
Q('dewdrop_isle', 'chandler_pip', 'gather', 3, 'Planks for the Pier', { gather: ['crate_pine', 6] }, { was: 'Pine for the Pier' });
Q('dewdrop_isle', 'keeper_wisplight', 'kill', 4, 'Reed Imps', { kill: ['reed_imp', 8] });
Q('dewdrop_isle', 'keeper_wisplight', 'bounty', 5, 'Captain Pinchley', { bounty: 'captain_pinchley' });
Q('dewdrop_isle', 'chandler_pip', 'shop_order', 4, 'Candlelight Special', { shop_order: ['lantern_oil', 6] }, R);
// Moonpetal Isle
Q('moonpetal_isle', 'petalwright_vee', 'kill', 5, 'Moths at the Window', { kill: ['moonpetal_moth', 8] });
Q('moonpetal_isle', 'petalwright_vee', 'kill', 6, 'Gulls', { kill: ['reef_gull', 8] });
Q('moonpetal_isle', 'petalwright_vee', 'collect', 7, 'Sprite Silk', { collect: ['fae_gossamer', 5, 'thornsprite'] });
Q('moonpetal_isle', 'petalwright_vee', 'kill', 8, 'The Drowned Crew', { kill: ['drowned_deckhand', 10] });
Q('moonpetal_isle', 'petalwright_vee', 'bounty', 9, 'Lady Thistlewick\'s Garden', { bounty: 'lady_thistlewick' });
Q('moonpetal_isle', 'petalwright_vee', 'deliver', 6, 'Nectar for Millbrook', { deliver: ['glow_nectar', 3, 'miller_ossa'] });
// Tidewick Reef
Q('tidewick_reef', 'harbormaster_quill', 'kill', 9, 'Barnacle Brutes', { kill: ['barnacle_brute', 10] });
Q('tidewick_reef', 'harbormaster_quill', 'kill', 10, 'Eels in the Light', { kill: ['lantern_eel', 10] });
Q('tidewick_reef', 'harbormaster_quill', 'kill', 11, 'Smuggler\'s Moon', { kill: ['tidewick_smuggler', 10] });
Q('tidewick_reef', 'harbormaster_quill', 'bounty', 12, 'The Brinewyrm Calf', { bounty: 'brinewyrm_calf' });
Q('tidewick_reef', 'harbormaster_quill', 'collect', 10, 'Salt the Reef', { collect: ['sea_salt', 8, 'lantern_eel'] }, R);
// The Middling Wood and Brindlemarket
Q('middling_wood', 'woodward_alder', 'kill', 5, 'Grouse on the Road', { kill: ['wood_grouse', 8] });
Q('middling_wood', 'woodward_alder', 'collect', 7, 'Middling Honey', { collect: ['woodland_honey', 6, 'honey_badger'] }, { goods: [['woodland_honey', 2]] });
Q('middling_wood', 'woodward_alder', 'kill', 8, 'Uncounted', { kill: ['shrunken_clerk', 10] }, { text: 'Clerks on my roads, counting travelers. I have lost three carters this week. Not killed. Counted.' });
Q('middling_wood', 'ratcatcher_oddny', 'kill', 5, 'Down the Cellar Stairs', { kill: ['boss_root_king', 1] }, { text: 'Every cellar in the market smells of rot. Go and find out why.' });
Q('middling_wood', 'guildmistress_vell', 'shop_order', 6, 'Guild Stock Order', { shop_order: ['bat_wings', 10] }, R);
Q('middling_wood', 'bounty_clerk_morrow', 'bounty', 14, 'Bounty Board: the Marches', { bounty: 'bailiff_hollowcoat' }, R);
// The Greying Fields
Q('greying_fields', 'last_color_maud', 'kill', 11, 'Grey Hounds', { kill: ['shrunken_hound', 10] });
Q('greying_fields', 'last_color_maud', 'kill', 12, 'Marked Down', { kill: ['markdown_ghoul', 10] });
Q('greying_fields', 'last_color_maud', 'kill', 12, 'Pickpockets of the Marches', { kill: ['brindle_pickpocket', 10] });
Q('greying_fields', 'last_color_maud', 'kill', 13, 'Bring Back the Farmhands', { kill: ['grey_farmhand', 10] }, { text: 'They aren\'t dead. They\'re just grey all the way through. Put them out of it.' });
Q('greying_fields', 'last_color_maud', 'bounty', 14, 'Bailiff Hollowcoat', { bounty: 'bailiff_hollowcoat' });
Q('greying_fields', 'last_color_maud', 'gather', 12, 'Gravebloom for Dye', { gather: ['gravebloom', 8] }, R);
// The Tollroad
Q('the_tollroad', 'tollbreaker_ines', 'kill', 12, 'Highwaymen', { kill: ['tollroad_highwayman', 10] });
Q('the_tollroad', 'tollbreaker_ines', 'kill', 13, 'Not a Real Wagon', { kill: ['caravan_mimic', 8] });
Q('the_tollroad', 'tollbreaker_ines', 'kill', 13, 'Road Wolves', { kill: ['tollroad_wolf', 10] });
Q('the_tollroad', 'tollbreaker_ines', 'bounty', 15, 'Duchess Overcharge', { bounty: 'duchess_overcharge' });
Q('the_tollroad', 'tollbreaker_ines', 'collect', 13, 'Confiscated Candy', { collect: ['contraband_candy', 8, 'tollroad_highwayman'] }, R);
// Haggler's Flats
Q('haggler_flats', 'salter_bram', 'kill', 13, 'Scuttlers', { kill: ['saltflat_scuttler', 10] });
Q('haggler_flats', 'salter_bram', 'kill', 14, 'Final Offer', { kill: ['haggling_ghoul', 10] });
Q('haggler_flats', 'salter_bram', 'kill', 14, 'Salt Dust', { kill: ['salt_dustling', 10] });
Q('haggler_flats', 'salter_bram', 'bounty', 16, 'The Lowball', { bounty: 'the_lowball' });
Q('haggler_flats', 'salter_bram', 'shop_order', 14, 'Salt by the Pound', { shop_order: ['sea_salt', 12] }, R);
// The Wilted Orchard
Q('wilted_orchard', 'cidermaker_hesk', 'kill', 14, 'Wilted Treants', { kill: ['wilted_treant', 10] });
Q('wilted_orchard', 'cidermaker_hesk', 'collect', 15, 'Hard Cider', { collect: ['orchard_cider', 8, 'hard_cider_slime'] }, { goods: [['orchard_cider', 2]] });
Q('wilted_orchard', 'cidermaker_hesk', 'kill', 16, 'Orchard Ghouls', { kill: ['orchard_ghoul', 10] });
Q('wilted_orchard', 'cidermaker_hesk', 'kill', 15, 'Fruitbats', { kill: ['orchard_fruitbat', 10] });
Q('wilted_orchard', 'cidermaker_hesk', 'bounty', 17, 'Old Wormwood', { bounty: 'old_wormwood' });
Q('wilted_orchard', 'cidermaker_hesk', 'gather', 15, 'Bonewood', { gather: ['boneash_wood', 10] }, { ...R, was: 'Bone-Ash Wood' });
// Rimefrost Hollows
Q('rimefrost_hollows', 'iceman_ruddle', 'kill', 16, 'Frostlings', { kill: ['rimefrost_frostling', 10] });
Q('rimefrost_hollows', 'iceman_ruddle', 'kill', 17, 'Rimefangs', { kill: ['rimefang_wolf', 10] });
Q('rimefrost_hollows', 'iceman_ruddle', 'kill', 18, 'Hoarfrost', { kill: ['hoarfrost_weaver', 10] });
Q('rimefrost_hollows', 'iceman_ruddle', 'bounty', 19, 'Glacius the Unthawed', { bounty: 'glacius' });
Q('rimefrost_hollows', 'iceman_ruddle', 'gather', 17, 'Emberite in the Ice', { gather: ['emberite_ore', 10] }, R);
// The Icebox Steppe
Q('icebox_steppe', 'depot_chief_ylva', 'collect', 18, 'Yeti Cream', { collect: ['frost_cream', 8, 'icebox_yeti'] }, { goods: [['frost_cream', 2]] });
Q('icebox_steppe', 'depot_chief_ylva', 'kill', 19, 'The Coldchain Cult', { kill: ['coldchain_cultist', 10] });
Q('icebox_steppe', 'depot_chief_ylva', 'kill', 20, 'Snowpack', { kill: ['snowpack_golem', 10] });
Q('icebox_steppe', 'depot_chief_ylva', 'bounty', 21, 'Brrrtha', { bounty: 'brrrtha' });
Q('icebox_steppe', 'depot_chief_ylva', 'shop_order', 19, 'Cold Chain Delivery', { shop_order: ['frost_cream', 10] }, R);
// Coldstore Peaks
Q('coldstore_peaks', 'peak_guide_orr', 'kill', 21, 'Permafrost', { kill: ['permafrost_elemental', 10] });
Q('coldstore_peaks', 'peak_guide_orr', 'kill', 22, 'Peak Yetis', { kill: ['peak_yeti', 10] });
Q('coldstore_peaks', 'peak_guide_orr', 'kill', 22, 'Audited', { kill: ['frost_auditor', 10] });
Q('coldstore_peaks', 'peak_guide_orr', 'kill', 23, 'Rime Drakes', { kill: ['rime_drake', 10] });
Q('coldstore_peaks', 'peak_guide_orr', 'bounty', 24, 'The Cold Storage Sentinel', { bounty: 'cold_storage_sentinel' });
// The Foothill Lots
Q('foothill_lots', 'union_rep_hobb', 'kill', 17, 'Security Detail', { kill: ['vane_enforcer', 10] });
Q('foothill_lots', 'union_rep_hobb', 'kill', 17, 'Bad Dog', { kill: ['lot_guard_hound', 10] });
Q('foothill_lots', 'union_rep_hobb', 'kill', 18, 'Nobody Driving', { kill: ['loose_forklift', 10] });
Q('foothill_lots', 'union_rep_hobb', 'kill', 19, 'Overstocked', { kill: ['overstock_heap', 8] });
Q('foothill_lots', 'union_rep_hobb', 'bounty', 21, 'Site Foreman Grist', { bounty: 'site_foreman_grist' });
Q('foothill_lots', 'union_rep_hobb', 'kill', 20, 'Put Out the Fire', { kill: ['boss_forklift_wyrm', 1] });
// Dustmarket Ruins
Q('dustmarket_ruins', 'squatter_maddox', 'kill', 16, 'Dust Bunnies', { kill: ['dust_bunny_swarm', 10] });
Q('dustmarket_ruins', 'squatter_maddox', 'kill', 17, 'Closed for Business', { kill: ['ruined_shopkeep', 10] });
Q('dustmarket_ruins', 'squatter_maddox', 'kill', 17, 'Scavengers', { kill: ['clearance_scavenger', 10] });
Q('dustmarket_ruins', 'squatter_maddox', 'bounty', 19, 'The Last Customer', { bounty: 'the_last_customer' });
Q('dustmarket_ruins', 'squatter_maddox', 'shop_order', 17, 'Fluff Futures', { shop_order: ['dust_fluff', 10] }, R);
// The Markdown Mire
Q('markdown_mire', 'eelwife_brannagh', 'collect', 18, 'Eels by the Bucket', { collect: ['mire_eels', 8, 'markdown_eel'] }, { goods: [['mire_eels', 2]] });
Q('markdown_mire', 'eelwife_brannagh', 'kill', 19, 'Wisps in the Mire', { kill: ['ecto_wisp', 10] });
Q('markdown_mire', 'eelwife_brannagh', 'kill', 20, 'Discount Ghouls', { kill: ['discount_ghoul', 10] });
Q('markdown_mire', 'eelwife_brannagh', 'bounty', 21, 'The Half-Off Hag', { bounty: 'half_off_hag' });
Q('markdown_mire', 'eelwife_brannagh', 'shop_order', 19, 'Soda Fountain', { shop_order: ['ecto_soda', 10] }, R);
// Ashen Outlet
Q('ashen_outlet', 'dockmaster_cinder', 'kill', 20, 'Outlet Imps', { kill: ['outlet_imp', 10] });
Q('ashen_outlet', 'dockmaster_cinder', 'collect', 21, 'Peppers from the Fire', { collect: ['dragon_pepper', 6, 'ember_drakeling'] }, { goods: [['dragon_pepper', 1]] });
Q('ashen_outlet', 'dockmaster_cinder', 'kill', 22, 'Slagforged', { kill: ['slagforged_golem', 10] });
Q('ashen_outlet', 'dockmaster_cinder', 'bounty', 23, 'Furnace Matron Kessa', { bounty: 'furnace_matron' });
Q('ashen_outlet', 'dockmaster_cinder', 'gather', 21, 'Emberwood', { gather: ['ember_oak', 10] }, { ...R, was: 'Ember Oak' });
// The Vanishing Quarter
Q('vanishing_quarter', 'claimkeeper_ebb', 'kill', 22, 'Shades', { kill: ['vanishing_shade', 10] });
Q('vanishing_quarter', 'claimkeeper_ebb', 'kill', 23, 'Shrinkage', { kill: ['shrinkage_thief', 10] });
Q('vanishing_quarter', 'claimkeeper_ebb', 'kill', 24, 'Unclaimed', { kill: ['unclaimed_mimic', 8] });
// Grimstock Crater
Q('grimstock_crater', 'glassblower_sefa', 'collect', 23, 'Crater Glass', { collect: ['crater_glass', 6, 'crater_glass_golem'] }, { goods: [['crater_glass', 1]] });
Q('grimstock_crater', 'glassblower_sefa', 'kill', 23, 'Grimstock Ghouls', { kill: ['grimstock_ghoul', 10] });
Q('grimstock_crater', 'glassblower_sefa', 'kill', 24, 'Drakes in the Slag', { kill: ['grimstock_drake', 10] });
// Other dungeon quests (given in the zone of the entrance)
Q('mycelmere_bog', 'brother_inkcap', 'kill', 10, 'The Mother Below', { kill: ['boss_mother_mycel', 1] });
Q('wilted_orchard', 'cidermaker_hesk', 'kill', 15, 'The Night Shift', { kill: ['boss_lich', 1] });

// Level-25 dailies and repeatables: gold and materials, no XP.
Q('vanishing_quarter', 'claimkeeper_ebb', 'kill', 25, 'Daily: Lost Property', { kill: ['vanishing_shade', 12] }, { ...DAILY, goods: [['vanishing_crumbs', 3]] });
Q('vanishing_quarter', 'claimkeeper_ebb', 'bounty', 25, 'Daily: The Misplaced', { bounty: 'the_misplaced' }, { ...DAILY, goods: [['vanishing_crumbs', 5]] });
Q('grimstock_crater', 'glassblower_sefa', 'gather', 25, 'Daily: Frostsilver Run', { gather: ['frostsilver_ore', 12] }, { ...DAILY, goods: [['crater_glass', 2]] });
Q('grimstock_crater', 'glassblower_sefa', 'bounty', 25, 'Daily: Ashmaw', { bounty: 'ashmaw' }, { ...DAILY, goods: [['dragon_pepper', 4]] });
Q('the_endcap', 'concierge_halloway', 'kill', 25, 'Daily: Clear the Aisles', { kill: ['doorbuster_zealot', 12] }, { ...DAILY, goods: [['golden_coupon', 1]] });
Q('the_endcap', 'concierge_halloway', 'bounty', 25, 'Daily: The Floorwalker', { bounty: 'the_floorwalker' }, { ...DAILY, goods: [['golden_coupon', 1]] });
Q('the_endcap', 'concierge_halloway', 'gather', 25, 'Daily: Lanternwood', { gather: ['lanternwood', 12] }, DAILY);
Q('coldstore_peaks', 'peak_guide_orr', 'shop_order', 25, 'Daily: Everfrost Order', { shop_order: ['ice_cubes', 12] }, DAILY);
Q('middling_wood', 'guildmistress_vell', 'shop_order', 25, 'Daily: Grand Market Order', { shop_order: ['mimic_teeth', 8] }, { ...DAILY, goods: [['golden_coupon', 1]] });
Q('middling_wood', 'bounty_clerk_morrow', 'bounty', 25, 'Daily: Contested Ground', { bounty: 'ashmaw' }, { ...DAILY, text: 'On PvP servers, bonus gold for 5 kills of level-25 players in contested zones.' });
Q('markdown_mire', 'eelwife_brannagh', 'shop_order', 25, 'Daily: Clearance Rush', { shop_order: ['mire_eels', 12] }, DAILY);
Q('vanishing_quarter', 'claimkeeper_ebb', 'kill', 25, 'Daily: Claim Check', { kill: ['madam_claimtag', 1] }, { ...DAILY, goods: [['vanishing_crumbs', 6]] });
Q('foothill_lots', 'union_rep_hobb', 'kill', 25, 'Daily: Picket Line', { kill: ['vane_enforcer', 15] }, { ...DAILY, goods: [['clockwork_springs', 4]] });

// The zones' own lines and the way on (js/quest-lines.js). added: not in the first seed of aotd.quests, which is applied
// and stays as it is; tools/gen-zone-quests.mjs writes these. after / prereqs: opens when those are handed in.
// crumb: sends you to the next zone, see js/quests.js.
const slug = title => 'q_' + title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const zoneQuest = (zone, q, more) => QUESTS.push({
  id: slug(q.title), title: q.title, zone, giver: q.giver, type: q.type, level: q.level, objective: q.objective, text: q.text,
  repeatable: false, daily: false, added: true, ...more,
  rewards: { gold: q.type === 'visit' || q.type === 'talk' ? Math.round(goldForQuest(q.level, 'kill') * 0.6) : goldForQuest(q.level, q.type), goods: [], xpPct: lineXpPct(q.type, q.level) },
});
for (const [zone, chains] of Object.entries(LINES)) for (const chain of chains) {
  let last = null, low = 1;
  for (const q of chain) { low = Math.max(low, q.extra?.minLevel || q.level - 2); zoneQuest(zone, q, { prereqs: last ? [last] : [], minLevel: low }); last = slug(q.title); }
}
const levelsOf = zone => ZONES.find(z => z.id === zone).levels;
for (const [giver, to, title, text, at] of ROADS_ON) {
  const zone = NPCS.find(n => n.id === giver).zone, next = NPCS.find(n => n.id === to).zone, [low, top] = levelsOf(zone);
  zoneQuest(zone, { giver, type: 'talk', level: top, title, objective: { talk: to }, text }, { minLevel: at || low, prereqs: [], crumb: next, at: at || top });
}

// ---------------------------------------------------------------------------------------------
// Derived data and lookups.
// The siege endgame (docs/SIEGE.md) is found by id here, but stays out of ZONES and MONSTERS: those are the thirty zones of levels 1-25.
export const ZONE = Object.fromEntries([...ZONES, ...SIEGE_ZONES, DEPTHS].map(z => [z.id, z]));
export const MONSTER = Object.fromEntries([...MONSTERS, ...SIEGE_MONSTERS].map(m => [m.id, m]));
export const DUNGEON = Object.fromEntries(DUNGEONS.map(d => [d.id, d]));
export const RACE = Object.fromEntries(RACES.map(r => [r.id, r]));
export const NPC = Object.fromEntries(NPCS.map(n => [n.id, n]));
export const ALL_NODES = [...GATHER.herbs, ...GATHER.wood, ...GATHER.crops, ...GATHER.fruit, ...GATHER.ore, ...GATHER.skins];
// Look up a monster by its id here or by a story id (mon_ + id).
export const monsterById = id => MONSTER[id] || MONSTER[STORY_MONSTERS[id]] || null;

// Resolved CC resistances: family defaults, then rank (champions resist stuns; bosses are immune to stun and
// mez and resist roots and snares), then the monster's own overrides.
const STEP = { normal: 0, resist: 1, immune: 2 }, BACK = ['normal', 'resist', 'immune'];
const atLeast = (a, b) => BACK[Math.max(STEP[a || 'normal'], STEP[b || 'normal'])];
for (const m of [...MONSTERS, ...SIEGE_MONSTERS]) {
  const fam = FAMILIES[m.family];
  const cc = {};
  for (const k of CC_KINDS) cc[k] = fam ? (fam.cc[k] || 'normal') : 'normal';
  if (m.rank === 'champion') cc.stun = atLeast(cc.stun, 'resist');
  if (m.rank === 'boss') { cc.stun = 'immune'; cc.mez = 'immune'; cc.fear = 'immune'; cc.root = atLeast(cc.root, 'resist'); cc.snare = atLeast(cc.snare, 'resist'); }
  Object.assign(cc, m.cc || {});
  m.cc = cc;
  if (!m.model) m.model = fam ? fam.model : 'mon_bandit';
  if (m.skin === undefined && fam && fam.skin) m.skin = GATHER.skins[tierForLevel(m.levels[1]) - 1].id;
  m.dungeon = m.zone.startsWith('dun_') || m.zone.startsWith('raid_');
  m.water = waterKind(m);      // 'swim' | 'fly' | 'avoid' | 'fish' (js/swim.js, docs/SWIMMING.md)
}
// How long a CC lasts on this monster as a multiple of the base duration (before diminishing returns).
export const ccMultFor = (monster, kind) => CC_MONSTER_MULT * CC_RESIST_MULT[monster.cc[kind] || 'normal'];

// Farm animals (Tim, 2026-12-23: cows and sheep you can kill). Kept out of MONSTERS, so no camp, rare, quest or server
// table ever picks one: zone.js puts them out in herds, on the farms and downs only. Peaceful: they graze, and mind you
// only once they are hurt (fight.js stepStock). hp, hit, xp: shares of an ordinary monster of their level. They carry no
// coins and no gear: a hide to skin, and at times what drops says.
export const LIVESTOCK = {
  cow: { id: 'cow', name: 'Dairy Cow', model: 'mon_cow', voice: 'cow', hp: 1.1, hit: 0.6, walk: 1.2, run: 4.6, nerve: 'fight', herd: [2, 4], drops: ['cloth', 0.35] },
  sheep: { id: 'sheep', name: 'Till-Roll Sheep', model: 'mon_sheep', voice: 'sheep', hp: 0.6, hit: 0.35, walk: 1.1, run: 5.2, nerve: 'run', herd: [3, 6], drops: ['cloth', 0.6] },
};
for (const m of Object.values(LIVESTOCK)) Object.assign(m, { family: 'beast', rank: 'normal', levels: [1, 1], abilities: [], goods: [], livestock: true, dungeon: false, water: 'swim', cc: Object.fromEntries(CC_KINDS.map(k => [k, 'normal'])) });
export const creature = id => MONSTER[id] || LIVESTOCK[id];
// what grazes where, and how many herds a zone holds
export const HERDS = { furrowfield: { cow: 26, sheep: 20 }, millbrook_downs: { sheep: 34, cow: 8 } };

// Zone neighbors, goods, gathering.
for (const z of ZONES) { z.neighbors = []; z.contested = !!z.contested; }
for (const [a, b, kind] of CONNECTIONS) { ZONE[a].neighbors.push({ zone: b, kind }); ZONE[b].neighbors.push({ zone: a, kind }); }
for (const z of ZONES) {
  const tiers = new Set(); for (let L = z.levels[0]; L <= z.levels[1]; L++) tiers.add(tierForLevel(L));
  const pick = list => list.filter(n => tiers.has(n.tier)).map(n => n.id);
  const mons = MONSTERS.filter(m => m.zone === z.id || (m.alsoIn || []).includes(z.id));
  z.gather = {
    herbs: GATHER_OVERRIDES[z.id]?.herbs || pick(GATHER.herbs),
    wood: pick(GATHER.wood),
    crops: pick(GATHER.crops),
    fruit: pick(GATHER.fruit),
    ore: GATHER_OVERRIDES[z.id]?.ore || pick(GATHER.ore),
    skins: [...new Set(mons.filter(m => m.skin).map(m => m.skin))],
  };
  z.goods = [...new Set(mons.flatMap(m => m.goods || []))];
  z.dungeons = DUNGEONS.filter(d => d.entrances.includes(z.id)).map(d => d.id);
  z.worldBosses = Object.keys(WORLD_BOSS_ZONES).filter(k => WORLD_BOSS_ZONES[k] === z.id);
}
// The same fields for the siege zones and the Understock: tier 5 everywhere, no roads out (a portal leads there).
for (const z of [...SIEGE_ZONES, DEPTHS]) {
  const top = list => (z.indoor ? [] : list.filter(n => n.tier === 5).map(n => n.id)), mons = SIEGE_MONSTERS.filter(m => m.zone === z.id);
  z.gather = { herbs: top(GATHER.herbs), wood: top(GATHER.wood), crops: top(GATHER.crops), fruit: top(GATHER.fruit), ore: top(GATHER.ore), skins: [...new Set(mons.filter(m => m.skin).map(m => m.skin))] };
  z.goods = [...new Set(mons.flatMap(m => m.goods || []))];
  z.worldBosses = [];
}

// Boss tuning targets (for combat.js to match): one player's sustained DPS at a level, a group's, and boss HP.
export const playerDps = L => 8 + 4 * L;
export const GROUP_DPS_FACTOR = 4.2;   // 4 DPS at full, tank and healer chip in
export const RAID_DPS_FACTOR = 8.4;
export const BOSS_HP_FRACTION = 0.55;  // a group kills the boss in 55% of the enrage timer
export function bossHp(dungeon, boss) {
  const L = MONSTER[boss.monster].levels[1];
  const f = dungeon.kind === 'raid' ? RAID_DPS_FACTOR : GROUP_DPS_FACTOR;
  return Math.round(playerDps(L) * f * boss.enrageSec * BOSS_HP_FRACTION);
}
for (const d of DUNGEONS) for (const b of d.bosses) b.hp = bossHp(d, b);
// Grubb: phase 1 ends at 50%. Its laps are the soft enrage: after SOFT_ENRAGE_LAPS laps its hits outpace a
// level-5 healer. Half its HP is sized so 3 players get there in ~6 laps; one player needs ~18.
TWO_ROCKS.lapSec = Math.round(2 * TWO_ROCKS.props.pathLength / TWO_ROCKS.walkSpeed + 2 * TWO_ROCKS.sniffSec);
TWO_ROCKS.softEnrageLaps = 10;
TWO_ROCKS.hp = Math.round(2 * playerDps(5) * 2.6 * 6 * TWO_ROCKS.lapSec);

// The six open-world bosses of js/story.js WORLD_BOSSES (level 25; legendary chain steps), as monsters. They
// are not in MONSTERS (they stand in zones far below their level, where WORLD_BOSS_ZONES puts them, and the
// client spawns them only for level-25 characters). HP is sized like a dungeon boss: a group of 6 at level 25
// over most of the enrage timer.
const WB = (id, name, family, abilities, opts = {}) => ({ id, name, family, zone: WORLD_BOSS_ZONES[id], levels: [MAX_LEVEL, MAX_LEVEL], rank: 'boss', abilities, worldBoss: true, enrageSec: 240, ...opts });
export const WORLD_BOSS_MONSTERS = Object.fromEntries([
  WB('wb_repossessor_prime', 'The Repossessor Prime', 'shrunken', ['claw', 'chain_drag', 'shrink', 'fear_caw'], { model: 'mon_repossessor', scale: 2.6, tint: '#f0f0f8', goods: ['grey_lint'] }),
  WB('wb_overstock', 'The Overstock', 'mimic', ['slam', 'stomp', 'summon', 'burst'], { model: 'mon_mimic', scale: 3.2 }),
  WB('wb_loss_prevention', 'Loss Prevention', 'construct', ['slam', 'headbutt', 'harden', 'stomp'], { model: 'mon_golem', scale: 3, tint: '#0c0c10' }),
  WB('wb_the_queue', 'The Queue', 'spirit', ['drain', 'roar', 'summon', 'shadow_bolt'], { model: 'mon_wisp', scale: 3, tint: '#b8c8e8' }),
  WB('wb_stampede_sale', 'The Stampede Sale', 'beast', ['gore', 'stomp', 'howl', 'cleave'], { model: 'mon_boar', scale: 2.8, tint: '#ffd040', skin: null }),
  WB('wb_grand_mildew', 'The Grand Mildew', 'fungal', ['slam', 'spore_cloud', 'spore_puff', 'root_vine'], { model: 'mon_sporeling', scale: 3.2, tint: '#a8c8b8' }),
].map(m => [m.id, m]));
for (const m of Object.values(WORLD_BOSS_MONSTERS)) {
  const fam = FAMILIES[m.family], cc = {};
  for (const k of CC_KINDS) cc[k] = fam.cc[k] || 'normal';
  Object.assign(cc, { stun: 'immune', mez: 'immune', fear: 'immune', root: atLeast(cc.root, 'resist'), snare: atLeast(cc.snare, 'resist') });
  m.cc = cc; m.dungeon = false; m.water = waterKind(m);
  m.hp = Math.round(playerDps(MAX_LEVEL) * GROUP_DPS_FACTOR * m.enrageSec * BOSS_HP_FRACTION);
}

// Which zones a race can safely reach at a level: walking from the start zone through zones whose minimum
// level is at most level + 2.
export const SAFE_MARGIN = 2;
export function reachableZones(raceId, level, margin = SAFE_MARGIN) {
  const start = RACE[raceId].startZone, seen = new Set([start]), queue = [start];
  while (queue.length) {
    const z = queue.shift();
    for (const n of ZONE[z].neighbors) {
      if (seen.has(n.zone) || ZONE[n.zone].levels[0] > level + margin) continue;
      seen.add(n.zone); queue.push(n.zone);
    }
  }
  return [...seen];
}
// Zones a race can level in at a level: in safe reach and covering the level.
export const levelingZones = (raceId, level) => reachableZones(raceId, level).filter(id => ZONE[id].levels[0] <= level && level <= ZONE[id].levels[1]);

// The XP table: per level, kills to level at same level, and the quest XP on offer at that level.
export function xpTable() {
  const rows = [];
  for (let n = 1; n < MAX_LEVEL; n++) {
    const quests = QUESTS.filter(q => !q.repeatable && q.level === n);
    rows.push({ level: n, xp: xpToLevel(n), killXp: xpForKill(n, n), kills: Math.ceil(xpToLevel(n) / xpForKill(n, n)), quests: quests.length, questXp: quests.reduce((s, q) => s + worldQuestXp(q, n), 0) });
  }
  return rows;
}
// Quest XP share of the XP from 1 to 25. No raceId = every one-off quest in the world (an upper bound no
// character reaches); with a raceId = the quests in that race's home region plus every neutral region.
export function questXpShare(raceId = null) {
  const total = totalXpTo(MAX_LEVEL);
  let qs = QUESTS.filter(q => !q.repeatable && q.level < MAX_LEVEL);
  if (raceId) {
    const home = RACE[raceId].region;
    qs = qs.filter(q => { const r = ZONE[q.zone].region; return r === home || !REGIONS.find(x => x.id === r).home; });
  }
  const q = qs.reduce((s, x) => s + worldQuestXp(x, x.level), 0);
  return { questXp: q, totalXp: total, share: q / total, quests: qs.length };
}
