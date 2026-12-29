// The siege endgame's shared numbers and ids (docs/SIEGE.md). Pure data, no imports: every other siege file, the tests and
// the SQL generator read them from here, so a number lives in one place.

export const SIEGE_LEVEL = 25;
// Four zones of 2.48 km a side: together 24.6 km², half of the thirty zones of 1.28 km.
export const SIEGE_HALF = 1240;
export const DEPTHS_HALF = 900;

export const ELEMENTS = ['fire', 'green', 'undead', 'frost'];
// W.ZONE entries (js/world.js registers them; they are NOT in W.ZONES, which stays the thirty zones of the 1-25 world).
const zone = (id, name, theme, biome, element, text) => ({ id, name, levels: [25, 25], region: 'siege', pos: null, biome, theme, element, siege: true, half: SIEGE_HALF, contested: true, neighbors: [], dungeons: [], text });
export const SIEGE_ZONES = [
  zone('siege_broiler', 'The Broiler Peaks', 'ash', 'burnt volcano', 'fire', 'Somebody left the ovens on. That was four hundred years ago, and nobody has wanted to be the one to mention it.'),
  zone('siege_greens', 'The Produce Reaches', 'downs', 'meadow and wood', 'green', 'Everything here is fresh. It has been fresh for a very long time, and it has started to have opinions.'),
  zone('siege_bestby', 'The Best-Before Barrens', 'shadow', 'grey burial', 'undead', 'Where things go after the date on the label. Management calls it storage.'),
  zone('siege_freezer', 'The Endless Freezer', 'glacier', 'frozen glacier', 'frost', 'The aisle has no far end. Several expeditions have confirmed this by not returning.'),
];
// The great dungeon. It is a "field" too (streamed, shared with the other players of the server), but indoors: walls, no weather, no ghosts.
export const DEPTHS = { id: 'siege_depths', name: 'The Understock', levels: [25, 25], region: 'siege', pos: null, biome: 'understock', theme: 'understock', element: null, siege: true, indoor: true, half: DEPTHS_HALF, contested: false, neighbors: [], dungeons: [],
  text: 'Under every shop there is a stockroom. Under every stockroom there is this one.' };
export const SIEGE_ZONE_IDS = SIEGE_ZONES.map(z => z.id);
export const isSiege = id => id === DEPTHS.id || SIEGE_ZONE_IDS.includes(id);

// One keep per zone; the keep's id is its zone's.
export const KEEPS = {
  siege_broiler: { id: 'siege_broiler', name: 'Flashpoint Keep', lord: 'siege_lord_broiler', short: 'Flashpoint', color: '#e2501e' },
  siege_greens: { id: 'siege_greens', name: "Greengrocer's Hold", lord: 'siege_lord_greens', short: 'Greengrocer', color: '#4f9a3a' },
  siege_bestby: { id: 'siege_bestby', name: 'Expiry Keep', lord: 'siege_lord_bestby', short: 'Expiry', color: '#7a62a8' },
  siege_freezer: { id: 'siege_freezer', name: 'Coldcut Citadel', lord: 'siege_lord_freezer', short: 'Coldcut', color: '#4a9ad0' },
};
export const KEEP_IDS = Object.keys(KEEPS);
export const DOORS = ['gate', 'inner'];      // the gate in the outer wall, then the door of the inner keep

// The way in: one portal in the Middling Wood, by the road to Brindlemarket. It leads to all four zones and, with four keeps held, down.
export const PORTAL = { id: 'siege:portal', zone: 'middling_wood', name: 'The Mouth of Receiving', reach: 7, level: SIEGE_LEVEL };

// The dungeon's wings (js/siege/depths.js lays them out). tier: how deep, 1 shallow .. 5 the bottom.
export const WINGS = {
  dock: { id: 'dock', name: 'The Loading Dock', tier: 1, look: 'dock' },
  sun: { id: 'sun', name: 'The Skylight', tier: 2, look: 'sun' },                  // central: sun and heaven
  fungal: { id: 'fungal', name: 'The Damp Section', tier: 2, look: 'fungal' },     // the mushroom cave
  astral: { id: 'astral', name: 'The Astral Aisle', tier: 3, look: 'astral' },     // space, stars, astrology
  bone: { id: 'bone', name: 'The Bone Stacks', tier: 3, look: 'bone' },            // an ossuary of returned goods
  office: { id: 'office', name: 'Head Office', tier: 5, look: 'office' },          // the bottom: raid bosses and the end boss
};

// Rules (js/siege/rules.js and the migration both read these: tools/gen-siege-sql.mjs writes them into aotd.config 'siege').
export const RULES = {
  doorHp: { gate: 120000, inner: 160000 },
  lordHp: 260000,
  hitMax: 9000,               // most one player's report can take off a door or a lord
  hitEvery: 1,                // seconds between a player's reports that count
  holdSecs: 8,                // standing at the flag to take a keep
  lockSecs: 15 * 60,          // nobody can attack a keep this long after it changed hands
  rebuildPct: 0.5,            // what the doors of a taken keep start with
  repair: { pct: 0.1, gold: 25, everySecs: 10 },     // one repair: this much of a door's health for this much gold
  resetSecs: 10 * 60,         // nobody hit a monster-held keep for this long: doors and lord are whole again
  raidEvery: [35 * 60, 60 * 60], raidWarnSecs: 120, raidSecs: 10 * 60, raidStrength: 60,      // strength: raiders to kill
  bonus: { damage: 0.04, health: 0.04, lanyards: 0.1 },      // for each keep held
};
// The dungeon's currency: the lanyards of staff who went down and did not clock out.
export const CURRENCY = { id: 'lost_lanyard', name: 'Lost Lanyard', plural: 'Lost Lanyards' };

// A flag: two colours, a pattern and an emblem, by index into these lists (the server stores and checks the four numbers).
export const FLAG = {
  colors: ['#1c1c22', '#f2efe6', '#b3202a', '#e2701e', '#e8b820', '#3f8f3a', '#1f8a86', '#2a55b0', '#6a35a0', '#d05a96', '#7a4a28', '#8a8f98'],
  patterns: ['plain', 'halves', 'stripes', 'bars', 'cross', 'diagonal', 'border', 'checks'],
  emblems: ['none', 'cart', 'crown', 'skull', 'coin', 'flame', 'leaf', 'snowflake', 'star', 'key', 'mushroom', 'fish'],
};
export const DEFAULT_FLAG = { a: 7, b: 1, pattern: 1, emblem: 1 };
export const PLAYERS_FLAG = { a: 4, b: 2, pattern: 6, emblem: 2 };      // PvE: the flag of "the players of this server"
export const MONSTER_FLAG = { a: 0, b: 2, pattern: 4, emblem: 3 };
export const validFlag = f => !!f && ['a', 'b'].every(k => Number.isInteger(f[k]) && f[k] >= 0 && f[k] < FLAG.colors.length) && Number.isInteger(f.pattern) && f.pattern >= 0 && f.pattern < FLAG.patterns.length && Number.isInteger(f.emblem) && f.emblem >= 0 && f.emblem < FLAG.emblems.length;
