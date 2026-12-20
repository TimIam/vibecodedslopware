// World layout for the client: every js/world.js zone becomes a generated outdoor field (camps of its monsters by
// level, gathering nodes from its herb and ore lists, a town square or hub with its quest givers, exits to its
// neighbor zones, dungeon entrances), and every world.js dungeon becomes an instance on the dun_ tile kit.
// Seeded by zone id, so a zone always looks the same. Pure: no DOM.
import * as W from './world.js';
import { MATERIALS } from './items.js';
import { NPCS as STORY_NPCS, ALL_QUESTLINES } from './story.js';
import { generateFloor, canStand, TILE } from './dungeon.js';
import { DUNGEON_THEMES } from './scenery-themes.js';
import { rng, hashStr } from './rng.js';

export const HALF = 60;             // a field spans [-HALF, HALF] on x and z
export const PLAZA_R = 11;
export const TWO_ROCKS_AT = { center: [0, 30], half: 15 };   // Middling Wood: the clearing beside the Brindlemarket road
export const BRINDLE_EXIT = [0, 54];
const BIOME_GROUND = [['fung', '#4f6a52'], ['spore', '#55704c'], ['foundry', '#6a6258'], ['slag', '#5e5a55'], ['mine', '#5a5550'], ['paved', '#77736c'],
  ['steppe', '#9a9a5a'], ['tallgrass', '#8fa058'], ['mesa', '#b07a50'], ['burial', '#6f7a48'], ['tide', '#7ea88a'], ['isle', '#6fa070'], ['meadow', '#6fa860'],
  ['reef', '#6f9aa0'], ['grey', '#8a8a86'], ['salt', '#cfc8b0'], ['orchard', '#7a7048'], ['frozen', '#cfdbe6'], ['glacier', '#dfe8ef'], ['ruin', '#9a8f78'],
  ['swamp', '#56634a'], ['burn', '#4a3e38'], ['shadow', '#3e3e4a'], ['glass', '#5f7a6a'], ['megastore', '#8a8a90'], ['farm', '#8fa04e'], ['hill', '#78a050'],
  ['ridge', '#8a8a5a'], ['wood', '#4f7a40']];
export function groundColor(z) { const b = (z.biome || '').toLowerCase(); for (const [k, c] of BIOME_GROUND) if (b.includes(k)) return c; return '#6f9a4a'; }

// Where each story NPC stands: [zoneId, x, z] (race intros at their capital, the Act 1 cast at the Two Rocks and Brindlemarket).
const STORY_SPOTS = {
  npc_miller_dunnet: ['furrowfield', -5, -6], npc_constable_brisk: ['furrowfield', 6, -6],
  npc_elder_loam: ['gillshade_glen', -5, -6], npc_spore_runner_pip: ['gillshade_glen', 6, -6],
  npc_engineer_thessaly: ['tinker_terraces', -5, -6], npc_apprentice_cog: ['tinker_terraces', 6, -6],
  npc_matriarch_grunna: ['tuskgrass_plains', -5, -6], npc_hunter_bristle: ['tuskgrass_plains', 6, -6],
  npc_wickwarden_ise: ['dewdrop_isle', -5, -6], npc_lantern_moth: ['dewdrop_isle', 6, -6],
  npc_mr_plinth: ['middling_wood', 6, 38],
  npc_auntie_brindle: ['town', -4, -3], npc_beadle_quill: ['town', 4, -3], npc_tagwell: ['town', -13, -0.5],   // Ser Tagwell, by the smithy (the armory)
  // Acts 2-5: Vane comes to Brindlemarket to buy your shop; Osric's ghost waits outside the Bone Pantry;
  // Nox sits on Rock at the Two Rocks (Grubb itself is talked to where it walks: game.js interactables).
  npc_prosper_vane: ['town', 5, 13], npc_clerk_osric: ['wilted_orchard', 8, 6], npc_nox: ['middling_wood', -17, 33],
};
export const storyNpcSpot = id => STORY_SPOTS[id] || null;
export const STORY_NPC_NAMES = Object.fromEntries(Object.entries(STORY_NPCS).map(([id, n]) => [id, n.name]));

// Quest givers (world.js NPCS) of a zone; those that live in Brindlemarket stand in town.
export function zoneQuestGivers(zoneId) { return W.NPCS.filter(n => n.zone === zoneId && (zoneId !== 'middling_wood' || n.city !== 'brindlemarket')); }
export function townQuestGivers() { return W.NPCS.filter(n => n.city === 'brindlemarket'); }

// Exit position on the field edge toward the neighbor's map position.
function edgeToward(from, to) {
  const dx = to.pos[0] - from.pos[0], dz = to.pos[1] - from.pos[1];
  const m = Math.max(Math.abs(dx), Math.abs(dz)) || 1;
  return [dx / m * (HALF - 4), dz / m * (HALF - 4)];
}

// A lone first quest target outside each capital. The radial level roll can otherwise
// leave a whole starter zone without a level-one enemy, or put a strong pack first.
const STARTER_CAMPS = {
  furrowfield: ['weevil_rat', 6, 16],
  gillshade_glen: ['spore_tick', 9, 13],
  tinker_terraces: ['rust_mite', -5, 13],
  tuskgrass_plains: ['prairie_nibbler', 6, 14],
  dewdrop_isle: ['wick_moth', 13, 12],
};
const zoneCache = new Map();
export function buildZone(zoneId) {
  if (zoneCache.has(zoneId)) return zoneCache.get(zoneId);
  const z = W.ZONE[zoneId];
  if (!z) throw new Error('unknown zone ' + zoneId);
  const r = rng(hashStr(zoneId) + 17);
  const out = { id: zoneId, name: z.name, levels: z.levels, region: z.region, contested: !!z.contested, biome: z.biome, text: z.text, ground: groundColor(z),
    city: z.city ? W.CITIES.find(c => c.id === z.city) : null, hub: z.hub || null, half: HALF,
    exits: [], npcs: [], camps: [], nodes: [], dungeons: [], decor: [], blockers: [], twoRocks: null, plaza: [0, 0] };
  // exits
  for (const n of z.neighbors) {
    let [x, zz] = edgeToward(z, W.ZONE[n.zone]);
    while (out.exits.some(e => Math.hypot(e.x - x, e.z - zz) < 12)) { if (Math.abs(x) >= Math.abs(zz)) zz += zz >= 0 ? -12 : 12; else x += x >= 0 ? -12 : 12; }
    out.exits.push({ id: 'exit:' + n.zone, to: n.zone, kind: n.kind, x, z: zz, label: `${n.kind === 'ferry' ? 'Ferry' : n.kind === 'rail lift' ? 'Rail lift' : n.kind === 'pass' ? 'Mountain pass' : 'Road'} to ${W.ZONE[n.zone].name} (${W.ZONE[n.zone].levels.join('-')})` });
  }
  if (zoneId === 'middling_wood') {
    out.exits.push({ id: 'exit:town', to: 'town', kind: 'road', x: BRINDLE_EXIT[0], z: BRINDLE_EXIT[1], label: 'Brindlemarket (town, your store)' });
    const [cx, cz] = TWO_ROCKS_AT.center;
    out.twoRocks = { rock: [cx - TWO_ROCKS_AT.half, cz], otherRock: [cx + TWO_ROCKS_AT.half, cz], center: [cx, cz], radius: 26 };
  }
  // plaza: quest givers, vendor, your stall (capitals), story NPCs
  const givers = zoneQuestGivers(zoneId);
  givers.forEach((n, i) => { const a = (i / Math.max(1, givers.length)) * Math.PI * 2 + 0.6; out.npcs.push({ id: n.id, kind: 'giver', name: n.name, role: n.role, x: Math.cos(a) * 7, z: Math.sin(a) * 7 }); });
  for (const [id, [zid, x, zz]] of Object.entries(STORY_SPOTS)) if (zid === zoneId) out.npcs.push({ id, kind: 'story', name: STORY_NPC_NAMES[id] || id, x, z: zz });
  if (out.city) {
    out.npcs.push({ id: 'vendor', kind: 'vendor', name: 'Pawnbroker (vendor)', x: -8, z: 3 });
    out.npcs.push({ id: 'stall', kind: 'store', name: 'Your stall (enter your store)', x: 0, z: -9 });
    out.npcs.push({ id: 'supplies', kind: 'supplies', name: 'Crafting supplies and trainer', x: 8, z: 3 });
  }
  // dungeon entrances (the Root Cellar's trapdoor is in Brindlemarket itself)
  for (const did of z.dungeons) {
    if (did === 'dun_root_cellar') continue;
    const d = W.DUNGEON[did]; const a = r() * Math.PI * 2;
    out.dungeons.push({ id: 'dungeon:' + did, dungeon: did, x: Math.cos(a) * 30, z: Math.sin(a) * 30, label: `${d.name} (dungeon, level ${d.level}, group of ${d.groupSize})` });
  }
  const tooClose = (x, zz, d = 9) => Math.hypot(x, zz) < PLAZA_R + 3 || out.exits.some(e => Math.hypot(e.x - x, e.z - zz) < d) || out.dungeons.some(e => Math.hypot(e.x - x, e.z - zz) < d)
    || (out.twoRocks && Math.hypot(x - out.twoRocks.center[0], zz - out.twoRocks.center[1]) < out.twoRocks.radius) || (zoneId === 'middling_wood' && Math.hypot(x - BRINDLE_EXIT[0], zz - BRINDLE_EXIT[1]) < 14);
  const spot = (min = 0) => { for (let k = 0; k < 60; k++) { const x = (r() * 2 - 1) * (HALF - 6), zz = (r() * 2 - 1) * (HALF - 6); if (Math.hypot(x, zz) >= min && !tooClose(x, zz)) return [x, zz]; } return [HALF - 8, HALF - 8]; };
  // monster camps: normals spread out, lower levels near the middle; each champion has its own far camp
  const mons = W.MONSTERS.filter(m => (m.zone === zoneId || (m.alsoIn || []).includes(zoneId)) && m.id !== 'boss_grubb' && m.id !== 'repossessor');
  const normals = mons.filter(m => m.rank === 'normal');
  const champs = mons.filter(m => m.rank === 'champion');
  const nCamps = normals.length ? 16 : 0;
  for (let i = 0; i < nCamps; i++) {
    const [x, zz] = spot();
    const def = normals[i % normals.length];
    const far = Math.min(1, Math.hypot(x, zz) / (HALF * 0.9));
    const lv = Math.round(def.levels[0] + (def.levels[1] - def.levels[0]) * far);
    const n = 1 + Math.floor(r() * 3);
    out.camps.push({ id: i, x, z: zz, members: Array.from({ length: n }, (_, k) => ({ def: def.id, level: lv, x: x + Math.cos(k * 2.1) * 2, z: zz + Math.sin(k * 2.1) * 2 })) });
  }
  champs.forEach((def, i) => { const [x, zz] = spot(HALF * 0.55); out.camps.push({ id: 100 + i, x, z: zz, champion: true, members: [{ def: def.id, level: def.levels[1], x, z: zz }] }); });
  // gathering nodes
  const herbs = z.gather?.herbs || [], ore = z.gather?.ore || [];
  for (let i = 0; i < 14; i++) {
    const kind = i % 2 ? 'ore' : 'herb';
    const list = kind === 'herb' ? herbs : ore;
    if (!list.length) continue;
    const mat = list[Math.floor(r() * list.length)];
    const [x, zz] = spot();
    out.nodes.push({ id: 'node:' + i, kind, mat, tier: MATERIALS[mat]?.tier || 1, x, z: zz, name: MATERIALS[mat]?.name || mat, prof: kind === 'herb' ? 'herbalism' : 'mining' });
  }
  // decor (trees block a little; rocks block)
  const nTrees = /glacier|frozen|salt|crater|megastore/.test(z.biome || '') ? 18 : 46;
  for (let i = 0; i < nTrees; i++) { const [x, zz] = spot(); out.decor.push({ type: r() < 0.82 ? 'tree' : 'rock', x, z: zz, s: 0.8 + r() * 0.9 }); }
  const solid = dress(out, zoneId, z);            // roads, water, landmarks, set dressing (scenery layout, below)
  for (const d of out.decor) if (d.type === 'rock') out.blockers.push({ x: d.x, z: d.z, r: 1.1 * d.s });
  out.blockers.push(...solid);
  // world bosses (world.js WORLD_BOSS_MONSTERS): one far, open spot each, on their own rng so nothing else moves
  out.worldBosses = [];
  const rb = rng(hashStr(zoneId) + 4242);
  for (const id of z.worldBosses || []) {
    if (!W.WORLD_BOSS_MONSTERS[id]) continue;
    let at = null;
    for (let k = 0; k < 200 && !at; k++) {
      const x = (rb() * 2 - 1) * (HALF - 10), zz = (rb() * 2 - 1) * (HALF - 10);
      if (Math.hypot(x, zz) >= HALF * 0.55 && !tooClose(x, zz, 14) && fieldFree(out, x, zz, 3) && !out.camps.some(c => Math.hypot(c.x - x, c.z - zz) < 12)) at = [x, zz];
    }
    if (!at) at = [HALF - 12, -(HALF - 12)];
    out.worldBosses.push({ id, x: at[0], z: at[1] });
  }
  // Append after all seeded placement so camps, resources, landmarks and bosses stay put.
  if (STARTER_CAMPS[zoneId]) {
    const [def, x, z] = STARTER_CAMPS[zoneId];
    out.camps.push({ id: nCamps, x, z, members: [{ def, level: 1, x, z }] });
  }
  zoneCache.set(zoneId, out);
  return out;
}

// ------------------------------------------------------------------ scenery layout (drawn by js/scenery.js)
// What stands where in a field beyond the gameplay objects: the roads from the plaza to every exit and dungeon,
// ponds, the capital or warehouse landmark, set dressing for the zone's theme and fence runs. Everything solid
// adds a blocker, and nothing is placed on a camp, node, NPC, exit or road. Seeded by zone id like the rest.
const T = (theme, set = {}, o = {}) => ({ theme, set, ponds: 0, fences: 0, fence: 'fence', ...o });
export const ZONE_LAYOUT = {
  furrowfield: T('farm', { windmill: 1, haystack: 5, hay_bale: 7, scarecrow: 3, cart: 2, well: 1, crates: 2 }, { fences: 6, ponds: 1 }),
  millbrook_downs: T('downs', { windmill: 2, hay_bale: 4, cart: 1, well: 1, log: 3, stump: 4 }, { ponds: 4, fences: 2 }),
  scarecrow_ridge: T('ridge', { shrine: 4, scarecrow: 6, standing_stone: 3, haystack: 2, tent: 1, campfire: 1 }, { fences: 2 }),
  gillshade_glen: T('glowwood', { log: 4, stump: 3, standing_stone: 2, crates: 1 }, { ponds: 1 }),
  puffcap_thicket: T('thicket', { log: 5, stump: 4, tent: 1, campfire: 1 }),
  mycelmere_bog: T('bog', { log: 4, stump: 3, wreck: 1, crates: 1 }, { ponds: 7 }),
  tinker_terraces: T('terraces', { chimney_stack: 5, boiler: 5, pipe_run: 9, cog_pile: 6, workbench: 4, pipe_vent: 6, gear_half: 3, crates: 3, barrels: 2, minecart: 2, rail: 3 }, { fences: 7, fence: 'terrace_wall', ponds: 1 }),
  slagstep_pass: T('slag', { slag_heap: 7, pipe_vent: 3, minecart: 3, gear_half: 2, crates: 2, chimney_stack: 2, pipe_run: 3, cog_pile: 2 }),
  whistling_shafts: T('mines', { mine_frame: 3, minecart: 4, slag_heap: 3, crates: 3, barrels: 2, tent: 1, campfire: 1 }),
  foothill_lots: T('lots', { pallet: 8, shop_cart: 6, traffic_cone: 10, crates: 4, lamp_lot: 8 }, { fences: 7, fence: 'fence_chain' }),
  tuskgrass_plains: T('steppe', { totem: 4, tent: 4, campfire: 2, bones: 4, standing_stone: 2 }, { ponds: 1 }),
  truffle_barrows: T('barrows', { mound: 4, standing_stone: 7, totem: 2, bones: 3, log: 2 }),
  thornback_mesa: T('mesa', { rock_spire: 8, bones: 6, tent: 2, campfire: 1, totem: 2 }),
  dewdrop_isle: T('isle', { tidepool: 6, lamp_post_fae: 6, crates: 2, barrels: 1 }, { ponds: 1 }),
  moonpetal_isle: T('moonisle', { wreck: 3, tidepool: 3, lamp_post_fae: 6, standing_stone: 3, crates: 2 }, { ponds: 1 }),
  tidewick_reef: T('reef', { tidepool: 8, wreck: 2, lamp_post_fae: 4 }, { ponds: 4 }),
  middling_wood: T('wood', { log: 6, stump: 6, standing_stone: 3, cart: 1, tent: 1, campfire: 1 }, { ponds: 1 }),
  greying_fields: T('grey', { scarecrow: 4, haystack: 3, hay_bale: 4, cart: 1, ruin_wall: 2, gravestone: 5 }, { fences: 4 }),
  the_tollroad: T('tollroad', { toll_tower: 3, crates: 4, barrels: 3, cart: 3, tent: 2, campfire: 1 }, { fences: 3, fence: 'fence_stone' }),
  haggler_flats: T('salt', { salt_crystal: 12, wreck: 2, crates: 3, barrels: 2, tent: 2, bones: 3 }, { ponds: 2 }),
  wilted_orchard: T('orchard', { crypt: 3, gravestone: 14, cart: 1, hay_bale: 2, ruin_wall: 1 }, { fences: 4 }),
  rimefrost_hollows: T('frost', { ice_spike: 7, ice_chunk: 6, snow_cairn: 6, ice_arch: 3, snowman: 3, frozen_crate: 3, log: 4, stump: 4, tent: 2, campfire: 2 }, { ponds: 3, fences: 3 }),
  icebox_steppe: T('icebox', { frozen_crate: 10, freezer_chest: 8, frost_banner: 7, ice_spike: 8, ice_chunk: 6, snow_cairn: 4, pallet: 4, crates: 3, shop_cart: 4 }, { ponds: 2, fences: 3, fence: 'fence_chain' }),
  coldstore_peaks: T('glacier', { ice_spike: 12, ice_chunk: 8, ice_arch: 5, frost_banner: 8, freezer_chest: 4, snow_cairn: 6, frozen_crate: 4, standing_stone: 3 }, { ponds: 2 }),
  dustmarket_ruins: T('ruins', { ruin_wall: 8, ruin_column: 9, ruin_arch: 4, ruin_stall: 6, crates: 2 }),
  markdown_mire: T('mire', { ruin_stall: 6, ruin_column: 4, ruin_wall: 3, log: 3, wreck: 1 }, { ponds: 7 }),
  ashen_outlet: T('ash', { burnt_frame: 7, slag_heap: 4, pallet: 4, crates: 3, barrels: 2 }),
  vanishing_quarter: T('shadow', { shadow_house: 7, lamp_post_shadow: 10, ruin_wall: 2, crates: 2 }, { fences: 2, fence: 'fence_stone' }),
  grimstock_crater: T('crater', { tree_crystal: 10, glass_shards: 16, slag_heap: 3 }),
  the_endcap: T('megastore', { lamp_lot: 10, shop_cart: 12, traffic_cone: 12, pallet: 6, crates: 3 }, { fences: 6, fence: 'fence_chain' }),
};
// What stands round a wayside hub's trodden plaza (a capital gets market stalls instead), by theme.
const HUB_KIT = {
  default: ['tent', 'campfire', 'crates', 'barrels', 'cart', 'signpost', 'tent', 'bench'],
  farm: ['cart', 'haystack', 'crates', 'barrels', 'well', 'bench'], downs: ['well', 'cart', 'crates', 'barrels', 'tent', 'campfire', 'bench', 'hay_bale'],
  terraces: ['boiler', 'workbench', 'cog_pile', 'crates', 'barrels', 'pipe_vent', 'chimney_stack'], slag: ['minecart', 'crates', 'barrels', 'pipe_vent', 'tent', 'campfire'], mines: ['minecart', 'crates', 'barrels', 'tent', 'campfire', 'mine_frame'],
  lots: ['pallet', 'pallet', 'crates', 'shop_cart', 'traffic_cone', 'traffic_cone', 'shop_cart', 'pallet'], megastore: ['pallet', 'shop_cart', 'crates', 'shop_cart', 'traffic_cone', 'traffic_cone', 'pallet', 'shop_cart'],
  isle: ['crates', 'barrels', 'tidepool', 'bench', 'cart'], moonisle: ['crates', 'barrels', 'standing_stone', 'bench', 'tent', 'campfire'], reef: ['crates', 'barrels', 'tidepool', 'tent', 'campfire', 'wreck'],
  salt: ['tent', 'campfire', 'crates', 'barrels', 'cart', 'salt_crystal', 'tent'], ruins: ['ruin_column', 'ruin_wall', 'ruin_stall', 'crates', 'campfire', 'ruin_column', 'tent', 'ruin_arch'],
  mire: ['ruin_stall', 'crates', 'barrels', 'campfire', 'tent', 'ruin_column'], ash: ['burnt_frame', 'crates', 'barrels', 'campfire', 'tent', 'pallet'], shadow: ['shadow_house', 'crates', 'shadow_house', 'barrels', 'ruin_wall', 'shadow_house'],
  crater: ['tree_crystal', 'crates', 'campfire', 'tent', 'glass_shards', 'tree_crystal'], frost: ['tent', 'campfire', 'crates', 'barrels', 'snow_cairn', 'tent', 'log', 'snowman'], icebox: ['freezer_chest', 'frozen_crate', 'tent', 'campfire', 'frost_banner', 'barrels', 'pallet', 'frost_banner'],
  glacier: ['tent', 'campfire', 'crates', 'frost_banner', 'snow_cairn', 'tent', 'freezer_chest', 'frost_banner'], orchard: ['cart', 'crates', 'barrels', 'gravestone', 'tent', 'campfire', 'hay_bale'], grey: ['cart', 'crates', 'barrels', 'tent', 'campfire', 'scarecrow', 'hay_bale'],
  tollroad: ['toll_tower', 'crates', 'barrels', 'cart', 'tent', 'campfire', 'bench'], steppe: ['tent', 'campfire', 'totem', 'tent', 'crates', 'bones'], barrows: ['standing_stone', 'tent', 'campfire', 'crates', 'totem', 'standing_stone'],
  mesa: ['tent', 'campfire', 'totem', 'crates', 'barrels', 'bones', 'tent'], ridge: ['shrine', 'tent', 'campfire', 'crates', 'scarecrow', 'haystack'],
};
// A capital is its race's own: the store behind the stall, the houses round the back of the plaza, the market
// stalls, the lamps on the plaza's edge and what else stands about. (Brindlemarket's corner of the Middling Wood
// has no race: it keeps the town's own red-roofed store and striped stalls.)
export const RACE_KIT = {
  hearthfolk: { store: 'bld_store_hearthfolk', house: 'bld_house_hearthfolk', stalls: ['stall_a', 'stall_c', 'stall_b'], lamp: 'lamp_post', kit: ['well', 'cart', 'haystack', 'barrels', 'bench', 'bench', 'crates', 'scarecrow'] },
  mosskin: { store: 'bld_store_mosskin', house: 'bld_house_mosskin', stalls: ['stall_moss', 'stall_moss', 'stall_moss'], lamp: 'lamp_post_moss', kit: ['well', 'log', 'stump', 'crates', 'barrels', 'standing_stone', 'stump', 'log'] },
  brassborn: { store: 'bld_store_brassborn', house: 'bld_house_brassborn', stalls: ['stall_brass', 'stall_brass', 'stall_brass'], lamp: 'lamp_post_brass', kit: ['boiler', 'cog_pile', 'workbench', 'pipe_vent', 'crates', 'barrels', 'chimney_stack', 'bench'] },
  tuskling: { store: 'bld_store_tuskling', house: 'bld_house_tuskling', stalls: ['stall_tusk', 'stall_tusk', 'stall_tusk'], lamp: 'lamp_post_tusk', kit: ['totem', 'campfire', 'tent', 'bones', 'crates', 'barrels', 'totem', 'standing_stone'] },
  glimmerfae: { store: 'bld_store_glimmerfae', house: 'bld_house_glimmerfae', stalls: ['stall_fae', 'stall_fae', 'stall_fae'], lamp: 'lamp_post_fae', kit: ['well', 'tidepool', 'crates', 'barrels', 'bench', 'buoy', 'bench'] },
};
// How much room each set piece takes (blocker radius; 0 = you can walk through it).
const PIECE_R = { windmill: 3.0, haystack: 1.4, hay_bale: 0.9, scarecrow: 0.4, cart: 1.3, well: 1.4, crates: 1.0, barrels: 0.9, tent: 1.8, campfire: 0.6,
  totem: 0.5, standing_stone: 0.6, gravestone: 0.45, crypt: 2.5, shrine: 1.3, ruin_column: 0.6, ruin_wall: 1.5, ruin_arch: 0, ruin_stall: 1.3, mound: 3.6,
  pipe_vent: 0.5, gear_half: 1.3, minecart: 0.9, mine_frame: 2.4, toll_tower: 2.2, burnt_frame: 0, shadow_house: 2.6, shop_cart: 0, traffic_cone: 0, pallet: 0.9,
  wreck: 1.2, tidepool: 1.5, slag_heap: 1.8, ice_spike: 0.9, ice_chunk: 1.0, salt_crystal: 0.6, glass_shards: 0.5, tree_crystal: 0.7, rock_spire: 1.9,
  bench: 0.7, bones: 0, log: 0.9, stump: 0.45, lamp_lot: 0.3, lamp_post: 0.2, lamp_post_fae: 0.2, lamp_post_shadow: 0.2, stall_a: 1.5, stall_b: 1.5, stall_c: 1.5, signpost: 0.2,
  stall_moss: 1.5, stall_brass: 1.5, stall_tusk: 1.5, stall_fae: 1.5, lamp_post_moss: 0.2, lamp_post_brass: 0.2, lamp_post_tusk: 0.2, buoy: 0.4, rail: 0,
  terrace_wall: 1.0, pipe_run: 1.5, boiler: 1.1, cog_pile: 0.9, chimney_stack: 0.8, workbench: 1.0, frozen_crate: 1.0, freezer_chest: 1.1, snow_cairn: 0.8, frost_banner: 0.3, ice_arch: 2.0, snowman: 0.5 };
// Landmark footprints: circles [x, z, r] in the model's own space (front is +z).
const FOOTPRINT = {
  town_store: [[0, 0, 4.2]], bld_store_hearthfolk: [[-1.6, 0, 3.4], [1.9, 0, 3.4]], bld_store_mosskin: [[0, 0, 3.9]], bld_store_brassborn: [[-1.6, 0, 3.4], [1.9, 0, 3.4]], bld_store_tuskling: [[0, 0, 3.8], [-2.6, 3.6, 1.3], [3.6, 3.4, 0.6]],
  bld_store_glimmerfae: [[0, 0, 4.2]], bld_house_hearthfolk: [[0, 0, 2.6]], bld_house_mosskin: [[0, 0, 2.2]], bld_house_brassborn: [[0, 0, 2.6]], bld_house_tuskling: [[0, 0, 2.4]], bld_house_glimmerfae: [[0, 0, 2.2], [0, 2.8, 0.7]],
  bld_capital_hearthfolk: [[-5, 0, 3], [-0.6, 0, 3.4], [4.2, 0, 3.6]], bld_capital_mosskin: [[0, 0, 2.7]],
  bld_capital_brassborn: [[-2.6, 0.2, 3.8], [2.6, 0.2, 3.8]], bld_capital_tuskling: [[-3, 0, 3.1], [3, 0, 3.1], [4.6, 5.2, 2.5], [-4.4, 4.6, 0.6]],
  bld_capital_glimmerfae: [[0, 0, 5.6]], bld_vane_warehouse: [[-3.2, 0, 4.6], [3.2, 0, 4.6]], dun_entrance: [[0, -2.4, 3.4]], crypt: [[0, 0, 3.6]],
  town_gate: [[-5, 0, 2.6], [5, 0, 2.6]],
};
const DUN_ENTRANCE = { dun_ember_warehouse: 'bld_vane_warehouse', raid_grand_closing: 'bld_vane_warehouse', dun_bone_pantry: 'crypt' };
const rotXZ = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];

// A road as a smooth polyline from a to b with a sideways wander.
function roadPoints(a, b, bend, n = 28) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
  const mx = (a[0] + b[0]) / 2 - dz / l * bend, mz = (a[1] + b[1]) / 2 + dx / l * bend;
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * mx + t * t * b[0], u * u * a[1] + 2 * u * t * mz + t * t * b[1]]); }
  return pts;
}

function dress(out, zoneId, z) {
  const L = ZONE_LAYOUT[zoneId] || T('wood');
  const r = rng(hashStr(zoneId) * 3 + 991);
  out.theme = L.theme; out.roads = []; out.ponds = []; out.props = []; out.landmarks = []; out.bays = [];
  const keep = [];                                  // circles nothing solid may overlap
  const solid = [];                                 // blockers this pass adds
  const hold = (x, zz, rad) => keep.push({ x, z: zz, r: rad });
  hold(0, 0, PLAZA_R + 1);
  for (const e of out.exits) hold(e.x, e.z, 5.5);
  for (const d of out.dungeons) hold(d.x, d.z, 4);
  for (const n of out.npcs) hold(n.x, n.z, 2.4);
  for (const c of out.camps) for (const m of c.members) hold(m.x, m.z, 3.6);
  for (const n of out.nodes) hold(n.x, n.z, 2.2);
  if (out.twoRocks) hold(out.twoRocks.center[0], out.twoRocks.center[1], out.twoRocks.radius + 1);
  const free = (x, zz, rad) => {
    if (Math.abs(x) > HALF - 3 - rad || Math.abs(zz) > HALF - 3 - rad) return false;
    for (const k of keep) if (Math.hypot(x - k.x, zz - k.z) < k.r + rad) return false;
    return true;
  };
  const block = (x, zz, rad) => { if (rad > 0) { solid.push({ x, z: zz, r: rad }); } hold(x, zz, Math.max(rad, 0.6) + 0.4); };

  // ---- roads: plaza to every exit (and on off the map), plaza to every dungeon door
  const road = (kind, a, b, bend, w) => { const pts = roadPoints(a, b, bend); out.roads.push({ kind, w, pts }); return pts; };
  for (const e of out.exits) {
    const l = Math.hypot(e.x, e.z) || 1, ox = e.x / l, oz = e.z / l;
    let pts;
    if (zoneId === 'middling_wood' && e.to === 'town') {
      // the Brindlemarket road swings east of the Two Rocks clearing's worn path
      pts = [...roadPoints([0, 0], [21, 30], -5, 16), ...roadPoints([21, 30], [e.x, e.z], -7, 14).slice(1)];
      out.roads.push({ kind: 'road', w: 3.4, pts });
    } else pts = road(e.kind, [0, 0], [e.x, e.z], (r() - 0.5) * 16, e.kind === 'ferry' ? 2.6 : 3.2);
    e.out = [ox, oz];
    if (e.kind === 'ferry') out.bays.push({ x: e.x + ox * 19, z: e.z + oz * 19, r: 17, exit: e.id });
    else out.roads.push({ kind: e.kind, w: 3.2, pts: [[e.x, e.z], [e.x + ox * 60, e.z + oz * 60]] });
  }
  for (const d of out.dungeons) road('path', [0, 0], [d.x, d.z], (r() - 0.5) * 10, 2.2);
  for (const rd of out.roads) for (let i = 0; i < rd.pts.length; i += 1) hold(rd.pts[i][0], rd.pts[i][1], rd.w / 2 + 0.5);
  // rocks that ended up on a road move out of the game (a boulder in the road is no fun)
  const onRoad = (x, zz, rad) => out.roads.some(rd => rd.pts.some(p => Math.hypot(p[0] - x, p[1] - zz) < rd.w / 2 + rad));
  const onSpawn = (x, zz, rad) => out.camps.some(c => c.members.some(m => Math.hypot(m.x - x, m.z - zz) < rad + 1)) || out.nodes.some(n => Math.hypot(n.x - x, n.z - zz) < rad + 1);
  out.decor = out.decor.filter(d => !(d.type === 'rock' && (onRoad(d.x, d.z, 1.1 * d.s) || onSpawn(d.x, d.z, 1.1 * d.s))));

  // ---- landmarks: the capital beside the plaza, the stall's store, dungeon doors, the road gate to Brindlemarket
  const place = (model, x, zz, rot, scale = 1, must = false) => {
    const fp = (FOOTPRINT[model] || []).map(([fx, fz, fr]) => { const [wx, wz] = rotXZ(fx * scale, fz * scale, rot); return [x + wx, zz + wz, fr * scale]; });
    const ok = fp.every(([cx, cz, cr]) => !keep.some(k => k.r < 9 && Math.hypot(cx - k.x, cz - k.z) < k.r * 0.6 + cr));
    if (!ok && !must) return false;
    out.landmarks.push({ model, x, z: zz, rot, s: scale });
    if (ok) for (const [cx, cz, cr] of fp) block(cx, cz, cr); else for (const [cx, cz, cr] of fp) hold(cx, cz, cr);
    return true;
  };
  const race = out.city ? W.RACES.find(x => x.city === out.city.id)?.id : null, RK = RACE_KIT[race] || null;
  out.race = race || null;
  if (out.city) {
    if (RK) place(RK.store, 0, -15, 0, 1, true); else place('town_store', 0, -14, 0, 1, true);
    if (race) for (const [x, zz, rot] of [[-22, -3, Math.PI / 2], [-21, 9, Math.PI / 2], [-19, -15, Math.PI / 4], [14, -22, 0], [-24, 2, Math.PI / 2], [22, -6, -Math.PI / 2]]) if (place('bld_capital_' + race, x, zz, rot)) break;
    // the race's houses stand round the back of the plaza (the camera looks from +x +z, so they never hide it)
    if (RK) for (let k = 0, n = 0; k < 14 && n < 5; k++) {
      const a = Math.PI * 0.75 + 0.12 + (k / 13) * (Math.PI - 0.24) + (r() - 0.5) * 0.12, d = 19.5 + (k % 3) * 4.2 + r() * 1.5, x = Math.cos(a) * d, zz = Math.sin(a) * d;
      if (free(x, zz, 3.6) && place(RK.house, x, zz, Math.atan2(-x, -zz) + (r() - 0.5) * 0.5)) n++;
    }
  }
  for (const d of out.dungeons) {
    const l = Math.hypot(d.x, d.z) || 1, bx = d.x / l, bz = d.z / l, rot = Math.atan2(-bx, -bz);
    const model = DUN_ENTRANCE[d.dungeon] || 'dun_entrance';
    const off = model === 'bld_vane_warehouse' ? rotXZ(2.6, -6.2, rot) : model === 'crypt' ? rotXZ(0, -5.2, rot) : rotXZ(0, -3.4, rot);
    place(model, d.x + off[0], d.z + off[1], rot, model === 'crypt' ? 1.5 : 1, true);
  }
  if (zoneId === 'middling_wood') place('town_gate', BRINDLE_EXIT[0], BRINDLE_EXIT[1] + 3.4, Math.PI, 1, true);
  if (L.theme === 'lots' || L.theme === 'megastore') for (let k = 0; k < 40; k++) { const x = (r() * 2 - 1) * 44, zz = (r() * 2 - 1) * 44; if (free(x, zz, 9) && place('bld_vane_warehouse', x, zz, Math.floor(r() * 4) * Math.PI / 2)) break; }

  // ---- ponds
  for (let i = 0; i < L.ponds; i++) for (let k = 0; k < 50; k++) {
    const R = 3.6 + r() * 3.2, x = (r() * 2 - 1) * (HALF - 12), zz = (r() * 2 - 1) * (HALF - 12);
    if (!free(x, zz, R + 2.5)) continue;
    out.ponds.push({ x, z: zz, r: R, seed: r() * 100 }); block(x, zz, R * 0.8); break;
  }
  // ---- the plaza: lamps round the edge, market stalls in a capital
  const lampName = RK ? RK.lamp : /isle|reef/.test(L.theme) ? 'lamp_post_fae' : L.theme === 'shadow' ? 'lamp_post_shadow' : /lots|megastore/.test(L.theme) ? 'lamp_lot' : 'lamp_post';
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.35, x = Math.cos(a) * (PLAZA_R + 0.4), zz = Math.sin(a) * (PLAZA_R + 0.4);
    if (onRoad(x, zz, 0.6) || out.npcs.some(n => Math.hypot(n.x - x, n.z - zz) < 1.6)) continue;
    out.props.push({ name: lampName, x, z: zz, rot: -a + Math.PI / 2, s: 1 }); solid.push({ x, z: zz, r: 0.25 });
  }
  if (out.city) (RK ? RK.stalls : ['stall_a', 'stall_b', 'stall_c']).forEach((name, i) => {
    for (let k = 0; k < 70; k++) {
      const a = Math.PI * (0.55 + 0.5 * i) + (r() - 0.5) * (0.5 + k * 0.012), d = PLAZA_R + 3 + r() * (2.5 + k * 0.05), x = Math.cos(a) * d, zz = Math.sin(a) * d;
      if (keep.slice(1).some(q => Math.hypot(x - q.x, zz - q.z) < q.r + 1.9)) continue;
      out.props.push({ name, x, z: zz, rot: Math.atan2(-x, -zz), s: 1 }); block(x, zz, 1.5); break;
    }
  });
  // a hub's camp: its kit in a ring round the plaza, tall things to the back (the camera looks from +x +z)
  const kit = RK ? RK.kit : out.city ? ['well', 'cart', 'crates', 'barrels', 'bench', 'bench'] : (HUB_KIT[L.theme] || HUB_KIT.default);
  kit.forEach((name, i) => {
    const pr = PIECE_R[name] ?? 0.8, tall = pr >= 1.3 || /tent|totem|shrine|stone|column|crystal|tower|frame|house|boiler|stack|banner|cairn|scarecrow/.test(name);
    for (let k = 0; k < 40; k++) {
      const a = tall ? Math.PI * (0.55 + r() * 0.9) + Math.PI / 4 : r() * Math.PI * 2, d = PLAZA_R + 1.6 + pr + r() * 4.5, x = Math.cos(a) * d, zz = Math.sin(a) * d;
      if (keep.slice(1).some(q => Math.hypot(x - q.x, zz - q.z) < q.r + Math.max(pr, 0.7) + 0.9)) continue;
      const face = Math.atan2(-x, -zz);
      out.props.push({ name, x, z: zz, rot: /tent|stall|cart|bench|shrine|house|frame|tower|stone/.test(name) ? face + (r() - 0.5) * 0.5 : r() * Math.PI * 2, s: 1 }); block(x, zz, pr); break;
    }
  });
  // ---- set pieces for the theme
  for (const [name, count] of Object.entries(L.set)) {
    const pr = PIECE_R[name] ?? 0.8;
    for (let i = 0; i < count; i++) for (let k = 0; k < 60; k++) {
      const x = (r() * 2 - 1) * (HALF - 7), zz = (r() * 2 - 1) * (HALF - 7), s = 0.9 + r() * 0.25;
      if (!free(x, zz, Math.max(pr, 0.7) * s + 1.2)) continue;
      out.props.push({ name, x, z: zz, rot: r() * Math.PI * 2, s }); block(x, zz, pr * s); break;
    }
  }
  // ---- fence runs
  for (let i = 0; i < L.fences; i++) for (let k = 0; k < 40; k++) {
    let x = (r() * 2 - 1) * (HALF - 12), zz = (r() * 2 - 1) * (HALF - 12), a = Math.floor(r() * 4) * Math.PI / 2 + (r() - 0.5) * 0.3;
    const n = 4 + Math.floor(r() * 6), run = [];
    for (let j = 0; j < n; j++) {
      if (!free(x, zz, 1.5)) break;
      run.push([x, zz, a]);
      x += Math.cos(a) * 2; zz += Math.sin(a) * 2;
      if (j === Math.floor(n / 2) && r() < 0.5) a += (r() < 0.5 ? 1 : -1) * Math.PI / 2;      // an L-shaped corner
    }
    if (run.length < 3) continue;
    for (const [fx, fz, fa] of run) { out.props.push({ name: L.fence, x: fx, z: fz, rot: -fa, s: 1 }); block(fx, fz, 1.0); }
    break;
  }
  out.keep = keep;
  return solid;
}

// Brindlemarket's set dressing and the blockers it adds to the town (game.js townFree).
export const TOWN_SCENERY = (() => {
  const props = [], blockers = [];
  const add = (name, x, z, rot = 0, s = 1, r = PIECE_R[name] ?? 0) => { props.push({ name, x, z, rot, s }); if (r > 0) blockers.push({ x, z, r: r * s }); };
  add('well', 4.2, 3.6, 0.4, 1.1);
  add('stall_a', -11.5, -11, Math.PI / 2); add('stall_b', -11.5, -16.5, Math.PI / 2); add('stall_c', 11.5, -11, -Math.PI / 2); add('stall_a', 11.5, -16.5, -Math.PI / 2);
  add('stall_b', -12, 17.5, Math.PI * 0.25); add('cart', 12.5, 15, 2.2); add('crates', 9.6, -8.6, 0.3); add('barrels', -9.6, -8.4, 1.1);
  add('crates', -24, 2.5, 1.2); add('barrels', 24.5, 3, 0.2); add('haystack', 26, -8, 0, 0.9); add('bench', -9.4, 9.2, Math.PI / 2, 1, 0.7); add('bench', 9.4, -1.6, -Math.PI / 2, 1, 0.7);
  for (const [x, z, rot] of [[-8.8, -3.8, 0], [8.8, -3.8, Math.PI], [-8.8, 7.8, 0], [8.8, 7.8, Math.PI], [-8.8, -20, 0], [8.8, -20, Math.PI], [-8.8, 16.5, 0], [8.8, 16.5, Math.PI],
    [-15.5, -3.8, Math.PI / 2], [15.5, -3.8, Math.PI / 2], [-15.5, 7.8, -Math.PI / 2], [15.5, 7.8, -Math.PI / 2], [-27, -3.8, Math.PI / 2], [27, 7.8, -Math.PI / 2]]) add('lamp_post', x, z, rot, 1, 0.2);
  return { props, blockers, dock: { x: 33.4, z: 9, rot: Math.PI / 2 }, river: { x0: 35.5, x1: 52 } };
})();
export const TOWN_BLOCKERS = TOWN_SCENERY.blockers;

// Where you appear when you arrive from a zone (at the exit that leads back), else the plaza / the town road.
export function arrivalPoint(zone, fromZone) {
  const e = zone.exits.find(x => x.to === fromZone);
  if (e) { const l = Math.hypot(e.x, e.z) || 1; return [e.x - e.x / l * 5, e.z - e.z / l * 5]; }
  if (zone.city) return [0, 4];
  if (zone.id === 'middling_wood') return [BRINDLE_EXIT[0], BRINDLE_EXIT[1] - 6];
  return [0, 0];
}

// Can a body stand at (x, z) in this field?
export function fieldFree(zone, x, z, rad = 0.4) {
  if (Math.abs(x) > zone.half - rad || Math.abs(z) > zone.half - rad) return false;
  for (const b of zone.blockers) if (Math.hypot(x - b.x, z - b.z) < b.r + rad) return false;
  return true;
}

// ------------------------------------------------------------------ dungeon instances

// A world.js dungeon on the tile kit: entrance, then per dungeon room an encounter room and its boss room.
// Returns the floor plus spawns [{ def, level, x, z, boss?, hp?, enrageSec? }] and the final boss id.
// Overtime (story.js DUNGEON_MODES): the same dungeon scaled to level 25 for the legendary chains. Trash is
// level 25, bosses one above, boss health is world.js's boss formula at that level, and every boss gets one
// extra mechanic it does not normally have (it enrages; if it already does, it calls for help; else it stomps).
export const OVERTIME = { level: W.MAX_LEVEL, extra: ['enrage', 'summon', 'stomp'] };
export function overtimeBoss(def, enrageSec) {
  const extra = OVERTIME.extra.find(a => !def.abilities.includes(a));
  const level = Math.max(def.levels[1], OVERTIME.level + 1);
  return { def: extra ? { ...def, abilities: [...def.abilities, extra] } : def, level, extra: extra || null,
    hp: Math.round(W.playerDps(level) * W.GROUP_DPS_FACTOR * (enrageSec || 240) * W.BOSS_HP_FRACTION) };
}
export function buildDungeon(dungeonId, seed = 1, { overtime = false } = {}) {
  const D = W.DUNGEON[dungeonId];
  if (!D) throw new Error('unknown dungeon ' + dungeonId);
  const want = 1 + D.rooms.length * 2;
  let floor = null;
  for (let k = 0; k < 20; k++) { floor = generateFloor(seed + k * 101, { rooms: want, depth: 1 }); if (floor.rooms.length >= want) break; }
  floor.boss = null; floor.spawns = [];
  floor.chests = floor.chests.filter(c => !floor.rooms.slice(-1).some(rm => Math.hypot(c.x - rm.cx, c.z - rm.cz) < 8));
  const r = rng(seed * 31 + 7);
  const spawns = [];
  const rooms = floor.rooms;
  D.rooms.forEach((room, i) => {
    const enc = rooms[Math.min(rooms.length - 1, 1 + i * 2)], bossRoom = rooms[Math.min(rooms.length - 1, 2 + i * 2)];
    room.encounters.forEach((e, k) => {
      const list = e.monsters.flatMap(([id, n]) => Array(n).fill(id));
      list.forEach((id, j) => {
        const a = (j / list.length) * Math.PI * 2 + k, rad = 1.5 + k * 2 + r() * 1.2;
        const def = W.MONSTER[id];
        const lvl = def.levels[0] + Math.floor(r() * (def.levels[1] - def.levels[0] + 1));
        spawns.push({ def: id, level: overtime ? Math.max(lvl, OVERTIME.level) : lvl, x: enc.cx + Math.cos(a) * rad, z: enc.cz + Math.sin(a) * rad, pack: `${i}:${k}` });
      });
    });
    const b = D.bosses.find(x => x.monster === room.boss);
    const bdef = W.MONSTER[room.boss];
    const ot = overtime ? overtimeBoss(bdef, b?.enrageSec) : null;
    spawns.push({ def: room.boss, level: ot ? ot.level : bdef.levels[1], x: bossRoom.cx, z: bossRoom.cz, boss: true, hp: ot ? ot.hp : b?.hp, enrageSec: b?.enrageSec, mechanics: b?.mechanics || [], pack: `boss${i}`,
      ...(ot ? { overtimeDef: ot.def, extra: ot.extra } : {}) });
  });
  const lastRoom = rooms[rooms.length - 1];
  dressFloor(floor, dungeonId, seed, spawns, [lastRoom.cx, lastRoom.cz + (lastRoom.h * TILE) / 2 - 2]);
  return { id: dungeonId, name: D.name, level: overtime ? OVERTIME.level : D.level, overtime: !!overtime, floor, spawns, finalBoss: D.rooms.at(-1).boss, exit: [lastRoom.cx, lastRoom.cz + (lastRoom.h * TILE) / 2 - 2], lore: D.lore, recommended: D.recommended };
}

// Set dressing of an instance that the rules must know about (drawn by js/scenery.js):
//   floor.doors  [{ x, z, rot }]            a dun_door arch where a corridor enters the next room
//   floor.props  [{ name, x, z, rot, s }]   barrels, shelves, crates against the far walls, never in a walk lane
//   floor.pillars [{ x, z }]               a dun_pillar in each far corner
//   floor.solids [{ x, z, r }]              what you cannot walk through (door jambs, pillars, the bigger props); dungeon.js canStand reads it
// Boss rooms keep their floor clear. If anything were ever walled off, the solids are dropped.
const DPROP_R = { barrel: 0.42, crates: 0.75, crate: 0.42, d_shelf: 0.62, sacks: 0.5, d_pallet: 0.7, pallet: 0.7, slag_heap: 0.75, ice_chunk: 0.55, ice_spike: 0.45, gravestone: 0.32, tree_mush_teal: 0.35, shop_cart: 0.45 };
const DDIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function dressFloor(floor, dungeonId, seed, spawns, exit) {
  const r = rng(seed * 17 + 23), has = (x, z) => floor.tiles.has(x + ',' + z), T = DUNGEON_THEMES[dungeonId] || DUNGEON_THEMES.default;
  const roomAt = (x, z) => floor.rooms.findIndex(rm => x >= rm.x && x < rm.x + rm.w && z >= rm.z && z < rm.z + rm.h);
  const doors = [], props = [], solids = [], mouths = new Set();
  // doors: where a corridor meets the later of the two rooms it joins
  for (const k of floor.tiles) {
    const [x, z] = k.split(',').map(Number);
    if (roomAt(x, z) >= 0) continue;
    for (const [dx, dz] of DDIRS) {
      const i = roomAt(x + dx, z + dz);
      if (i < 0) continue;
      mouths.add((x + dx) + ',' + (z + dz));
      let bx = x - dx, bz = z - dz, j = -1;                       // walk back down the corridor to the room at its other end
      for (let n = 0; n < 6 && has(bx, bz); n++) { j = roomAt(bx, bz); if (j >= 0) break; bx -= dx; bz -= dz; }
      if (j < 0 || j >= i) continue;
      const cx = x * TILE + TILE / 2 + dx * TILE / 2, cz = z * TILE + TILE / 2 + dz * TILE / 2;
      doors.push({ x: cx, z: cz, rot: Math.atan2(dx, dz) });
      for (const s of [-1, 1]) solids.push({ x: cx + dz * 1.55 * s, z: cz + dx * 1.55 * s, r: 0.5, door: true });
    }
  }
  // props along the far walls of rooms (the camera looks from +x +z, so those are the -x and -z walls)
  const busy = [[floor.start[0], floor.start[1], 3], [floor.start[0], floor.start[1] - 3.5, 1.6], [floor.stairs[0], floor.stairs[1], 3], [exit[0], exit[1], 2.4],
    ...floor.chests.map(c => [c.x, c.z, 1.7]), ...spawns.map(sp => [sp.x, sp.z, 1.7]), ...doors.map(d => [d.x, d.z, 2.6])];
  const clear = (x, z, rad) => !busy.some(([bx, bz, br]) => Math.hypot(x - bx, z - bz) < br + rad);
  const tot = T.props.reduce((a, [, w]) => a + w, 0), pick = () => { let k = r() * tot; for (const [n, w] of T.props) { k -= w; if (k <= 0) return n; } return T.props[0][0]; };
  floor.rooms.forEach((rm, ri) => {
    const bossRoom = ri >= 2 && ri % 2 === 0;
    for (let ix = 0; ix < rm.w; ix++) for (let iz = 0; iz < rm.h; iz++) {
      const tx = rm.x + ix, tz = rm.z + iz, cx = tx * TILE + TILE / 2, cz = tz * TILE + TILE / 2;
      for (const [dx, dz] of [[-1, 0], [0, -1]]) {
        if (has(tx + dx, tz + dz) || r() > 0.5) continue;
        const name = pick(), pr = DPROP_R[name] || 0, solid = pr > 0 && !bossRoom && !mouths.has(tx + ',' + tz);
        if (pr > 0 && !solid && r() < 0.7) continue;                 // boss rooms and doorways: a few small things only
        const s = name.startsWith('tree_') ? 0.5 : name === 'slag_heap' ? 0.5 : 0.85 + r() * 0.25, back = TILE / 2 - Math.max(0.45, pr * s + 0.22), lat = (r() - 0.5) * 2.4;
        const x = cx + dx * back + (dz ? lat : 0), z = cz + dz * back + (dx ? lat : 0);
        if (!clear(x, z, Math.max(0.7, pr + 0.3))) continue;
        props.push({ name, x, z, rot: /shelf|banner|pallet/.test(name) ? (dx ? Math.PI / 2 : 0) : r() * 6.28, s: solid || !pr ? s : s * 0.8 });
        if (solid) solids.push({ x, z, r: pr * s });
        busy.push([x, z, Math.max(0.9, pr * s + 0.5)]);
      }
    }
  });
  // pillars in the far corners of rooms
  const pillars = [];
  for (const rm of floor.rooms) for (const [cx, cz] of [[rm.x, rm.z], [rm.x + rm.w, rm.z], [rm.x, rm.z + rm.h]]) {
    const px = cx * TILE + (cx === rm.x ? 0.75 : -0.75), pz = cz * TILE + (cz === rm.z ? 0.75 : -0.75), tx = Math.floor(px / TILE), tz = Math.floor(pz / TILE);
    if (!has(tx, tz)) continue;
    const wx = cx === rm.x ? !has(tx - 1, tz) : !has(tx + 1, tz), wz = cz === rm.z ? !has(tx, tz - 1) : !has(tx, tz + 1);
    if (wx && wz && clear(px, pz, 0.2)) { pillars.push({ x: px, z: pz }); solids.push({ x: px, z: pz, r: 0.42 }); }
  }
  // nothing solid where something stands
  const taken = [...spawns.map(sp => [sp.x, sp.z]), ...floor.chests.map(c => [c.x, c.z]), floor.start, floor.stairs, exit];
  floor.doors = doors; floor.props = props; floor.pillars = pillars; floor.solids = solids.filter(s => !taken.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < s.r + 0.6));
  // everything that matters must still be reachable on foot
  const goals = [floor.stairs, exit, ...floor.chests.map(c => [c.x, c.z]), ...spawns.map(sp => [sp.x, sp.z]), ...floor.rooms.map(rm => [rm.cx, rm.cz])];
  const ok = () => {
    const st = 0.5, key = (x, z) => Math.round(x / st) + ',' + Math.round(z / st), seen = new Set([key(...floor.start)]), q = [[floor.start[0], floor.start[1]]];
    while (q.length) { const [x, z] = q.pop(); for (const [dx, dz] of DDIRS) { const X = x + dx * st, Z = z + dz * st, k = key(X, Z); if (seen.has(k) || !canStand(floor, X, Z, 0.4)) continue; seen.add(k); q.push([X, Z]); } }
    return goals.every(([gx, gz]) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (seen.has(key(gx + a * st, gz + b * st))) return true; return !canStand({ tiles: floor.tiles }, gx, gz, 0.4); });
  };
  if (!ok()) { floor.solids = floor.solids.filter(s => s.door); if (!ok()) floor.solids = []; }
}

// The quest lines of a race's story the client runs: its intro, the main story Acts 1-5 and Grubb's Other Rock
// line (quests.js STORY_KINDS), in story.js order.
export function storyChainFor(race) {
  return ALL_QUESTLINES.filter(q => (q.kind === 'race_intro' && q.race === race) || q.kind === 'main' || q.kind === 'grubb');
}
