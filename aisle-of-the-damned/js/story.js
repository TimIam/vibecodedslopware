// Story data for Aisle of the Damned: acts, race intros, the main questline, Grubb's questline,
// the level-25 legendary chains, world events and the seasonal Closing Time event.
// Pure data, no DOM, no imports: the client and the backend both read it. Prose lives in docs/STORY.md.
//
// Ids from other modules (monsters and zones from js/world.js, base materials from js/items.js) are
// listed in EXTERNAL_IDS so they can be mapped once those files exist. Everything else a step points at
// (npcs, dungeons, world bosses, story items, legendaries) is defined in this file.

export const MAX_LEVEL = 25;

// ---- shared ids (copied from docs/SHARED-IDS.md, binding) ----
export const RACES = {
  hearthfolk: { name: 'Hearthfolk', region: 'The Breadbasket Vale', start: 'Crumbton', god: 'mother_tally' },
  mosskin: { name: 'Mosskin', region: 'Sporewood', start: 'The Mulch Halls', god: 'old_returns' },
  brassborn: { name: 'Brassborn', region: 'The Cogspire Mountains', start: 'Gearhold', god: 'the_gearwright' },
  tuskling: { name: 'Tusklings', region: 'The Rootlands Steppe', start: 'Snoutfall', god: 'haggla' },
  glimmerfae: { name: 'Glimmerfae', region: 'The Lanternmere Isles', start: 'Wickhaven', god: 'the_lamplighter' },
};
export const CLASSES = ['bouncer', 'butcher', 'shift_lead', 'shoplifter', 'stocker', 'greeter', 'mender', 'wrangler', 'hexer', 'auditor'];
export const PRIMARY_PROFESSIONS = ['armorsmith', 'weaponsmith', 'tailor', 'leatherworker', 'alchemist', 'jeweler', 'luthier'];
export const GATHERING_PROFESSIONS = ['herbalism', 'mining', 'skinning', 'lumberjacking', 'farming', 'salvaging'];
export const STEP_TYPES = ['kill', 'dungeon', 'world_boss', 'craft_order', 'gather', 'sell_in_shop', 'buy_from_player', 'pvp_kills', 'deliver', 'talk'];

// ---- the gods: the five Proprietors (and the one who stayed) ----
export const PROPRIETORS = {
  mother_tally: { name: 'Mother Tally', domain: 'the scale, the bread, fair weight', race: 'hearthfolk' },
  old_returns: { name: 'Old Returns', domain: 'rot and renewal, the returns desk: everything given comes back', race: 'mosskin' },
  the_gearwright: { name: 'The Gearwright', domain: 'the stockroom, counting, things kept in their place', race: 'brassborn' },
  haggla: { name: 'Haggla of the Open Hand', domain: 'barter, the hunt, a deal both sides walk away from', race: 'tuskling' },
  the_lamplighter: { name: 'The Lamplighter', domain: 'opening hours, window light, welcome', race: 'glimmerfae' },
  the_night_manager: { name: 'Nox, the Night Manager', domain: 'locking up. The only one who never left.', race: null },
};

// ---- the five dungeons (levels 5/10/15/20/25, groups of up to 6). "overtime" is the level-25 replay mode ----
export const DUNGEONS = {
  dun_root_cellar: { name: 'The Root Cellar', level: 5, act: 1, boss: 'The Rotting Root King', bossId: 'boss_root_king', zone: 'Under Brindlemarket' },
  dun_fungal_deeps: { name: 'The Fungal Deeps', level: 10, act: 2, boss: 'Mother Mycel', bossId: 'boss_mother_mycel', zone: 'Beneath Sporewood' },
  dun_bone_pantry: { name: 'The Bone Pantry', level: 15, act: 3, boss: 'The Lich of the Late Shift', bossId: 'boss_lich', zone: 'The Shrinking Marches' },
  dun_ember_warehouse: { name: 'The Ember Warehouse', level: 20, act: 4, boss: 'The Forklift Wyrm', bossId: 'boss_forklift_wyrm', zone: 'Cogspire foothills, Vane Consolidated Lot 1' },
  dun_freezer_aisle: { name: 'The Freezer Aisle', level: 25, act: 5, boss: 'Old Freezerburn', bossId: 'boss_freezerburn', zone: 'The Walk-In at the edge of the world' },
};
export const DUNGEON_MODES = {
  normal: 'At the dungeon level. A group of up to 6; not soloable at its level.',
  overtime: 'Any dungeon scaled to level 25 with one extra mechanic per boss. Endgame loot and legendary chain steps.',
};

// ---- world bosses (open world, level 25, contested on PvP servers) ----
export const WORLD_BOSSES = {
  boss_grubb: { name: 'Grubb, Warden of Two Rocks', level: 5, zone: 'The Two Rocks, Middling Wood', note: 'Never dies. Walks between Rock and Other Rock. See questline main_a1_two_rocks.' },
  wb_repossessor_prime: { name: 'The Repossessor Prime', level: 25, zone: 'The Shrinking Marches', note: 'Walking void in a debt collector\'s coat. Removes buffs, "repossesses" one equipped item\'s stats for 20 s (never the item itself).' },
  wb_overstock: { name: 'The Overstock', level: 25, zone: 'Cogspire foothills', note: 'A hill of unsold goods that got up. Splits into Clearance adds; adds explode (Expired).' },
  wb_loss_prevention: { name: 'Loss Prevention', level: 25, zone: 'Roams the trade roads', note: 'Colossal brass guard golem. Detains (stuns) the player with the most gold in their bag.' },
  wb_the_queue: { name: 'The Queue', level: 25, zone: 'Lanternmere Isles', note: 'Ten thousand ghost customers fused into a centipede. Its head keeps asking for a manager.' },
  wb_stampede_sale: { name: 'The Stampede Sale', level: 25, zone: 'Rootlands Steppe', note: 'A herd of boar spirits running for a sale that ended centuries ago. Kite and turn them.' },
  wb_grand_mildew: { name: 'The Grand Mildew', level: 25, zone: 'Sporewood', note: 'Mold over everything that was never returned. Cleanse or be eaten.' },
  wb_night_manager: { name: 'Nox, the Night Manager', level: 25, zone: 'The Two Rocks at closing', note: 'Only fought during the Closing Time event.' },
};

// ---- named characters ----
export const NPCS = {
  npc_nox: { name: 'Nox, the Night Manager', where: 'Anywhere after dark; the Two Rocks at the end', role: 'the antagonist who is not a villain' },
  npc_grubb: { name: 'Grubb, Warden of Two Rocks', where: 'The Two Rocks', role: 'beast. Patrols. Wants nothing else.' },
  npc_prosper_vane: { name: 'Prosper Vane', where: 'Vane Consolidated', role: 'mortal antagonist, megastore magnate' },
  npc_mr_plinth: { name: 'Mr. Plinth', where: 'Brindlemarket, then everywhere Vane wants land', role: 'Vane\'s surveyor' },
  npc_auntie_brindle: { name: 'Auntie Brindle', where: 'Brindlemarket, the Founders\' Stall', role: 'founder of the market, your landlady, quest hub' },
  npc_clerk_osric: { name: 'Osric, the Lich of the Late Shift', where: 'The Bone Pantry', role: 'boss, then ghost ally' },
  npc_tagwell: { name: 'Ser Tagwell the Pricer', where: 'Brindlemarket armory', role: 'retired stocker, legendary chain giver' },
  npc_beadle_quill: { name: 'Beadle Quill', where: 'The Guild of Counting, Brindlemarket', role: 'ledger scholar, auditor trainer' },
  // race intros
  npc_miller_dunnet: { name: 'Miller Dunnet', where: 'Crumbton', race: 'hearthfolk' },
  npc_constable_brisk: { name: 'Constable Brisk', where: 'Crumbton, then the Middling Wood road', race: 'hearthfolk' },
  npc_elder_loam: { name: 'Elder Loam', where: 'The Mulch Halls', race: 'mosskin' },
  npc_spore_runner_pip: { name: 'Pip the Spore-Runner', where: 'Sporewood paths', race: 'mosskin' },
  npc_engineer_thessaly: { name: 'Chief Counter Thessaly Brassjaw', where: 'Gearhold, the Inventory Engine', race: 'brassborn' },
  npc_apprentice_cog: { name: 'Apprentice Cogsworth Fennick', where: 'Gearhold', race: 'brassborn' },
  npc_matriarch_grunna: { name: 'Matriarch Grunna Ninetusk', where: 'Snoutfall', race: 'tuskling' },
  npc_hunter_bristle: { name: 'Bristle, Hunt-Leader', where: 'The Rootlands', race: 'tuskling' },
  npc_wickwarden_ise: { name: 'Wickwarden Ise', where: 'Wickhaven', race: 'glimmerfae' },
  npc_lantern_moth: { name: 'Lumen the moth', where: 'Lanternmere, then wherever you go', race: 'glimmerfae' },
};

// ---- story items (quest items, chain components). Base materials are external (see EXTERNAL_IDS) ----
export const STORY_ITEMS = {
  // act items
  qi_repossession_notice: { name: 'Repossession Notice (signed "N.")' },
  qi_returns_slip: { name: 'The Returns Slip (half a Ledger page)' },
  qi_late_shift_timecard: { name: 'Osric\'s Timecard, 10,000 years unpunched' },
  qi_vane_deed: { name: 'Deed to the Two Rocks, made out to Vane Consolidated' },
  qi_other_rock: { name: 'Other Rock', note: 'A large mossy rock. Too heavy for a bag: carried on your back, slows you 30%.' },
  qi_spare_key: { name: 'The Spare Key', note: 'Keeps the store open. Proof you finished the main story.' },
  qi_grubbs_regard: { name: 'A Pebble Grubb Stepped Around', note: 'From the Two Rocks. Grubb went around you. It means something.' },
  // legendary components
  qi_first_rope_thread: { name: 'Thread of the First Queue' },
  qi_brass_stanchion: { name: 'Proprietor\'s Brass Stanchion' },
  qi_final_cut_edge: { name: 'The Last Edge of Mother Tally\'s Breadknife' },
  qi_override_tumbler: { name: 'Tumbler of the Override Lock' },
  qi_five_finger_hilt: { name: 'A Hilt Nobody Remembers Buying' },
  qi_tagwell_barrel: { name: 'Tagwell\'s Original Barrel' },
  qi_first_morning_bell: { name: 'The Cracked Door Bell of First Morning' },
  qi_lost_and_found_box: { name: 'The Lost and Found Box (empty, humming)' },
  qi_cart_corral_handle: { name: 'Handle of the First Cart Corral' },
  qi_best_before_stamp: { name: 'Old Returns\' Date Stamp' },
  qi_ledger_abridged_spine: { name: 'Spine of the Great Ledger (abridged edition)' },
  qi_first_sale_drawer: { name: 'Cash Drawer of the First Sale' },
  qi_holding_on_strap: { name: 'Strap Off Haggla\'s Trade Pack' },
  qi_pocket_rock_chips: { name: 'Two Chips: one Rock, one Other Rock (given, not taken)' },
  // story materials: gathered only from story nodes (marked on the map while a chain needs them), with the
  // named profession. Level-25 nodes in contested zones; surplus can be sold like any material.
  mat_ledgerstone_ore: { name: 'Ledgerstone Ore', profession: 'mining', note: 'Veins that read as tally marks.' },
  mat_counterweight_granite: { name: 'Counterweight Granite', profession: 'mining', note: 'Same stone as the Two Rocks. Never quarried near them.' },
  mat_lamplight_fern: { name: 'Lamplight Fern', profession: 'herbalism', note: 'Glows faintly after dark.' },
  mat_evergreen_sprig: { name: 'Evergreen Sprig', profession: 'herbalism', note: 'Comes back every year.' },
  mat_shrinkhide: { name: 'Shrinkhide', profession: 'skinning', note: 'Hide that refuses to vanish. Off Shrunken beasts.' },
  mat_stampede_hide: { name: 'Stampede Hide', profession: 'skinning', note: 'From the herds around the Stampede Sale.' },
  mat_proprietors_brass: { name: 'Proprietor\'s Brass', profession: 'salvaging', note: 'Salvaged from First Market fixtures.' },
  mat_receipt_scraps: { name: 'Receipt Scraps', profession: 'salvaging', note: 'Salvaged from what the Shrink leaves behind.' },
  // event currency
  cur_overtime_slip: { name: 'Overtime Slip', note: 'Closing Time event currency.' },
};

// ---- ids owned by other modules; mapped once js/world.js and js/items.js exist ----
export const EXTERNAL_IDS = {
  monsters: [
    'mon_weevil_rat', 'mon_flour_mite', 'mon_crumb_slime', 'mon_shrunken_scavenger',
    'mon_unrotting_husk', 'mon_spore_tick', 'mon_mulch_crawler',
    'mon_tally_gremlin', 'mon_rust_mite', 'mon_cog_bat',
    'mon_bramble_boar', 'mon_steppe_jackal', 'mon_dust_vulture',
    'mon_wick_moth', 'mon_bog_wisp', 'mon_reed_imp',
    'mon_repossessor', 'mon_shrunken_clerk', 'mon_vane_enforcer', 'mon_markdown_ghoul', 'mon_frost_auditor',
  ],
  // base materials from js/items.js MATERIALS (checked against it when present)
  materials: ['cellar_thyme', 'crate_pine', 'tin_scrap', 'scrappy_hide'],
  goods: ['slime_jelly', 'bat_wings', 'mushroom_caps', 'bone_meal', 'ecto_soda', 'dragon_pepper', 'mimic_teeth'],
  // reward tokens that js/items.js turns into rolled gear of that rarity and level
  rewards: ['green_starter_weapon', 'blue_choice_lvl5', 'blue_dungeon_token', 'blue_choice_lvl10', 'blue_choice_lvl15', 'epic_choice_lvl20', 'epic_choice_lvl25'],
};

// item wildcards a sell/buy step can name instead of one item
export const ITEM_WILDCARDS = {
  any: 'any item',
  goods_any: 'any shop good',
  gear_any: 'any gear piece',
  alchemist_any: 'anything an alchemist crafts',
  tailor_any: 'anything a tailor crafts',
};

// ---- acts of the main story ----
export const ACTS = [
  { id: 1, title: 'Opening Shift', levels: [1, 5], dungeon: 'dun_root_cellar', summary: 'Five races notice things going missing. Every road leads to the Two Rocks, a beast on patrol, and a surveyor who wants it gone.' },
  { id: 2, title: 'Stocktake', levels: [6, 10], dungeon: 'dun_fungal_deeps', summary: 'The Great Ledger is out of balance. The Proprietors\' shrines answer with a recorded message. Nothing given to the world comes back.' },
  { id: 3, title: 'Shrinkage', levels: [11, 15], dungeon: 'dun_bone_pantry', summary: 'The races fight over what is left. A dead clerk tells you who is locking up, and why.' },
  { id: 4, title: 'Hostile Takeover', levels: [16, 20], dungeon: 'dun_ember_warehouse', summary: 'Prosper Vane buys the world one lot at a time, and has a deal to own the building when the lights go out.' },
  { id: 5, title: 'Closing Time', levels: [21, 25], dungeon: 'dun_freezer_aisle', summary: 'Other Rock is stolen, the balance tips, and the Night Manager starts the countdown. You bring the rock home.' },
];

// helper for terse step lists
const S = (id, type, text, extra = {}) => ({ id, type, text, ...extra });
const pvpOr = (id, count, text, pveAlt) => S(id, 'pvp_kills', text, { count, minLevel: 23, ruleset: 'pvp', pveAlt });

// ---- questlines: race intros, main story, Grubb, legendaries ----
// prereqs: all must be done. prereqsAny: at least one must be done. rewards.xpPct is percent of a level
// (quests are not the main XP source: kept at or under 10%).
export const QUESTLINES = [
  // ===== Act 1: race intros (levels 1-5), all ending at the Two Rocks =====
  {
    id: 'intro_hearthfolk', kind: 'race_intro', act: 1, race: 'hearthfolk', title: 'The Bread Shortage', level: [1, 5], prereqs: [],
    steps: [
      S('s1', 'talk', 'Miller Dunnet\'s flour sacks are filling, then emptying overnight. Ask him what he\'s seen.', { npc: 'npc_miller_dunnet' }),
      S('s2', 'kill', 'Clear the weevil-rats from the mill (they\'re not the cause, but they aren\'t helping).', { target: 'mon_weevil_rat', count: 10 }),
      S('s3', 'gather', 'Gather cellar thyme to season an emergency loaf.', { profession: 'herbalism', item: 'cellar_thyme', count: 5 }),
      S('s4', 'sell_in_shop', 'Sell five goods in Crumbton so the town can eat tonight: from a stall of your own, or to the pawnbroker on the plaza if you have none yet.', { item: 'goods_any', count: 5, orVendor: true }),
      S('s5', 'kill', 'Something thin and grey is leaving the mill with sacks. Catch it.', { target: 'mon_shrunken_scavenger', count: 6 }),
      S('s6', 'talk', 'Constable Brisk: the sacks were dragged toward the Middling Wood, where "the monster" lives. Join the posse.', { npc: 'npc_constable_brisk' }),
    ],
    rewards: { gold: 25, xpPct: 8, items: ['green_starter_weapon'], unlocks: ['main_a1_two_rocks'] },
  },
  {
    id: 'intro_mosskin', kind: 'race_intro', act: 1, race: 'mosskin', title: 'Nothing Comes Back', level: [1, 5], prereqs: [],
    steps: [
      S('s1', 'talk', 'Elder Loam: the compost heaps have stopped rotting. Things just... go. Nothing returns to the soil.', { npc: 'npc_elder_loam' }),
      S('s2', 'kill', 'Put the husks that won\'t decompose to rest.', { target: 'mon_unrotting_husk', count: 8 }),
      S('s3', 'gather', 'Gather mushroom caps for the Mulch Halls\' larder.', { profession: 'herbalism', item: 'mushroom_caps', count: 6 }),
      S('s4', 'sell_in_shop', 'Sell the spare caps: from a stall of your own, or to the pawnbroker in the Halls if you have none yet. The Halls need coin for seed.', { item: 'mushroom_caps', count: 4, orVendor: true }),
      S('s5', 'kill', 'Follow the bare ground. Something is eating the returns.', { target: 'mon_shrunken_scavenger', count: 6 }),
      S('s6', 'talk', 'Pip the Spore-Runner traces the bare ground to the greenest place in the world: a mossy rock in the Middling Wood.', { npc: 'npc_spore_runner_pip' }),
    ],
    rewards: { gold: 25, xpPct: 8, items: ['green_starter_weapon'], unlocks: ['main_a1_two_rocks'] },
  },
  {
    id: 'intro_brassborn', kind: 'race_intro', act: 1, race: 'brassborn', title: 'Stocktake at Gearhold', level: [1, 5], prereqs: [],
    steps: [
      S('s1', 'talk', 'Chief Counter Thessaly: the Inventory Engine, which counts every object in the world, is off by thousands a night.', { npc: 'npc_engineer_thessaly' }),
      S('s2', 'kill', 'Clear the tally gremlins out of the counting gears.', { target: 'mon_tally_gremlin', count: 10 }),
      S('s3', 'gather', 'Mine tin scrap to recalibrate the Engine.', { profession: 'mining', item: 'tin_scrap', count: 5 }),
      S('s4', 'sell_in_shop', 'Gearhold runs on trade. Sell five goods to fund the repair: from a stall of your own, or to the pawnbroker if you have none yet.', { item: 'goods_any', count: 5, orVendor: true }),
      S('s5', 'kill', 'The Engine finds the losses walking downhill. Stop the scavengers.', { target: 'mon_shrunken_scavenger', count: 6 }),
      S('s6', 'talk', 'Apprentice Fennick reads the one count that never changes: "Beast, one, Middling Wood, walking. Lap 4,112,880,013." Go see.', { npc: 'npc_apprentice_cog' }),
    ],
    rewards: { gold: 25, xpPct: 8, items: ['green_starter_weapon'], unlocks: ['main_a1_two_rocks'] },
  },
  {
    id: 'intro_tuskling', kind: 'race_intro', act: 1, race: 'tuskling', title: 'The Hunt That Wasn\'t', level: [1, 5], prereqs: [],
    steps: [
      S('s1', 'talk', 'Matriarch Grunna: the herds are thinning, and not from hunting. A young tusk earns their name with a great pelt.', { npc: 'npc_matriarch_grunna' }),
      S('s2', 'kill', 'Prove yourself on the bramble boars.', { target: 'mon_bramble_boar', count: 8 }),
      S('s3', 'gather', 'Skin your kills properly. Haggla wastes nothing.', { profession: 'skinning', item: 'scrappy_hide', count: 5 }),
      S('s4', 'sell_in_shop', 'Trade the hides: at a stall of your own, or with the pawnbroker if you have none yet. A deal both sides walk away from.', { item: 'scrappy_hide', count: 3, orVendor: true,
        noSkill: { profession: 'skinning', item: 'goods_any', text: 'Trade three goods: at a stall of your own, or with the pawnbroker if you have none yet. A deal both sides walk away from.' } }),
      S('s5', 'kill', 'Grey things are dragging away whole carcasses. Run them down.', { target: 'mon_shrunken_scavenger', count: 6 }),
      S('s6', 'talk', 'Bristle names your quarry: the Great Shaggy of the Middling Wood, the biggest pelt alive. Ride out.', { npc: 'npc_hunter_bristle' }),
    ],
    rewards: { gold: 25, xpPct: 8, items: ['green_starter_weapon'], unlocks: ['main_a1_two_rocks'] },
  },
  {
    id: 'intro_glimmerfae', kind: 'race_intro', act: 1, race: 'glimmerfae', title: 'Lights Out', level: [1, 5], prereqs: [],
    steps: [
      S('s1', 'talk', 'Wickwarden Ise: the Isles\' lanterns go out one by one each dusk, earlier every night. Like a shop closing.', { npc: 'npc_wickwarden_ise' }),
      S('s2', 'kill', 'Shoo the wick moths gorging on the dying flames.', { target: 'mon_wick_moth', count: 10 }),
      S('s3', 'gather', 'Cut crate pine to rebuild the harbor lamp posts.', { profession: 'lumberjacking', item: 'crate_pine', count: 5 }),
      S('s4', 'sell_in_shop', 'Sell five goods, from a stall of your own or to the pawnbroker if you have none yet. Light is the Isles\' oldest trade.', { item: 'goods_any', count: 5, orVendor: true }),
      S('s5', 'kill', 'Something is pinching out the lamps. Catch it.', { target: 'mon_shrunken_scavenger', count: 6 }),
      S('s6', 'talk', 'Lumen the moth flies one direction only, toward the one lantern the Lamplighter left lit: over two rocks in the Middling Wood.', { npc: 'npc_lantern_moth' }),
    ],
    rewards: { gold: 25, xpPct: 8, items: ['green_starter_weapon'], unlocks: ['main_a1_two_rocks'] },
  },

  // ===== Act 1: the first boss =====
  {
    id: 'main_a1_two_rocks', kind: 'main', act: 1, title: 'Warden of Two Rocks', level: [5, 5],
    prereqs: [], prereqsAny: ['intro_hearthfolk', 'intro_mosskin', 'intro_brassborn', 'intro_tuskling', 'intro_glimmerfae'],
    steps: [
      S('s1', 'talk', 'Mr. Plinth of Vane Consolidated waits at the clearing with a clipboard. "The beast. The site. You. Clear it."', { npc: 'npc_mr_plinth' }),
      S('s2', 'world_boss', 'Grubb walks from Rock to Other Rock and back. Stand in its path and it swats you aside. Bring it to half health.', { boss: 'boss_grubb', phase: 1, group: [1, 6] }),
      S('s3', 'kill', 'Repossessors arrive to haul Other Rock away. Grubb stops dead. Fight beside it.', { target: 'mon_repossessor', count: 6, phase: 2 }),
      S('s4', 'talk', 'Grubb reaches Other Rock, sniffs it, and resumes its patrol. It steps around you on the way back.', { npc: 'npc_grubb', grants: 'qi_grubbs_regard' }),
      S('s5', 'deliver', 'Plinth dropped a Repossession Notice signed "N." Bring it to Auntie Brindle in Brindlemarket.', { item: 'qi_repossession_notice', to: 'npc_auntie_brindle' }),
    ],
    rewards: { gold: 60, xpPct: 10, items: ['qi_grubbs_regard', 'blue_choice_lvl5'], unlocks: ['main_a1_root_cellar'], title: 'Rock Friend' },
  },
  {
    id: 'main_a1_root_cellar', kind: 'main', act: 1, title: 'Under the Floorboards', level: [5, 6], prereqs: ['main_a1_two_rocks'],
    steps: [
      S('s1', 'talk', 'Auntie Brindle rents you a corner stall on the Market Square, the first week paid (if you have no store yet: it comes with one shelf and a till, the rest you buy), and tells you why Brindlemarket was built beside a beast: its path is the one road that never moved.', { npc: 'npc_auntie_brindle' }),
      S('s2', 'sell_in_shop', 'Open your shop for the first real day.', { item: 'goods_any', count: 10 }),
      S('s3', 'dungeon', 'Something is hollowing out the market from below. Take a group into the Root Cellar.', { dungeon: 'dun_root_cellar', boss: 'boss_root_king', mode: 'normal' }),
      S('s4', 'talk', 'The Root King was hollow inside, packed with the same grey nothing. Auntie Brindle sends you to the Guild of Counting.', { npc: 'npc_beadle_quill' }),
    ],
    rewards: { gold: 80, xpPct: 6, items: ['blue_dungeon_token'], unlocks: ['main_a2_stocktake'] },
  },

  // ===== Act 2: Stocktake (6-10) =====
  {
    id: 'main_a2_stocktake', kind: 'main', act: 2, title: 'Stocktake', level: [6, 9], prereqs: ['main_a1_root_cellar'],
    steps: [
      S('s1', 'talk', 'Beadle Quill explains the Great Ledger: everything that exists is an entry, and the books must balance.', { npc: 'npc_beadle_quill' }),
      S('s2', 'talk', 'Visit a Proprietor shrine. It plays a recorded message: "Back in five minutes." The constellation overhead says the same.', { npc: 'npc_wickwarden_ise' }),
      S('s3', 'kill', 'Shrunken clerks are "counting" travelers out of existence on the trade roads.', { target: 'mon_shrunken_clerk', count: 12 }),
      S('s4', 'gather', 'Salvage receipt scraps from what the Shrink left behind. Quill can read them.', { profession: 'salvaging', item: 'mat_receipt_scraps', count: 8 }),
      S('s5', 'buy_from_player', 'Quill needs ink only a player alchemist sells. Buy it from another player\'s shop.', { item: 'alchemist_any', count: 1 }),
    ],
    rewards: { gold: 120, xpPct: 6, unlocks: ['main_a2_fungal_deeps'] },
  },
  {
    id: 'main_a2_fungal_deeps', kind: 'main', act: 2, title: 'The Returns Desk', level: [9, 10], prereqs: ['main_a2_stocktake'],
    steps: [
      S('s1', 'talk', 'The receipts all point to the Fungal Deeps, Old Returns\' desk, where everything given comes back. Nothing has come back in a year.', { npc: 'npc_elder_loam' }),
      S('s2', 'dungeon', 'Mother Mycel, the Returns steward, has gone mad waiting. Release her.', { dungeon: 'dun_fungal_deeps', boss: 'boss_mother_mycel', mode: 'normal' }),
      S('s3', 'deliver', 'She gives you half a Ledger page as she fades. Bring it to Quill.', { item: 'qi_returns_slip', to: 'npc_beadle_quill' }),
    ],
    rewards: { gold: 160, xpPct: 6, items: ['qi_returns_slip', 'blue_choice_lvl10'], unlocks: ['main_a3_shrinkage'] },
  },

  // ===== Act 3: Shrinkage (11-15) =====
  {
    id: 'main_a3_shrinkage', kind: 'main', act: 3, title: 'Shrinkage', level: [11, 14], prereqs: ['main_a2_fungal_deeps'],
    steps: [
      S('s1', 'talk', 'In the Shrinking Marches the five races meet and fight over what\'s left. Vane Consolidated sells weapons to every side.', { npc: 'npc_mr_plinth' }),
      S('s2', 'kill', 'Break up Vane\'s enforcers selling "peace of mind" at sword point.', { target: 'mon_vane_enforcer', count: 10 }),
      S('s3', 'sell_in_shop', 'Undercut Vane: stock food your race\'s rivals need and sell it to them at fair prices.', { item: 'goods_any', count: 20 }),
      pvpOr('s4', 5, 'On PvP servers the Marches are open war. Hold the crossroads.', { type: 'kill', target: 'mon_markdown_ghoul', count: 15, text: 'Clear the ghouls from the crossroads.' }),
    ],
    rewards: { gold: 220, xpPct: 5, unlocks: ['main_a3_bone_pantry'] },
  },
  {
    id: 'main_a3_bone_pantry', kind: 'main', act: 3, title: 'The Late Shift', level: [14, 15], prereqs: ['main_a3_shrinkage'],
    steps: [
      S('s1', 'dungeon', 'In the Bone Pantry a clerk who stayed after closing for ten thousand years is still on shift.', { dungeon: 'dun_bone_pantry', boss: 'boss_lich', mode: 'normal' }),
      S('s2', 'talk', 'Defeated, Osric\'s ghost explains: the Proprietors left, the Night Manager stayed, and the store is closing.', { npc: 'npc_clerk_osric' }),
      S('s3', 'deliver', 'Take Osric\'s timecard to Auntie Brindle so someone, finally, clocks him out.', { item: 'qi_late_shift_timecard', to: 'npc_auntie_brindle' }),
    ],
    rewards: { gold: 280, xpPct: 6, items: ['qi_late_shift_timecard', 'blue_choice_lvl15'], unlocks: ['main_a4_takeover'] },
  },

  // ===== Act 4: Hostile Takeover (16-20) =====
  {
    id: 'main_a4_takeover', kind: 'main', act: 4, title: 'Hostile Takeover', level: [16, 19], prereqs: ['main_a3_bone_pantry'],
    steps: [
      S('s1', 'talk', 'Prosper Vane himself visits your shop and offers to buy it. Generously. Say no.', { npc: 'npc_prosper_vane' }),
      S('s2', 'sell_in_shop', 'Vane floods the market with cheap stock. Outsell his nearest branch this week.', { gold: 2500 }),
      S('s3', 'buy_from_player', 'Band together: buy stock from three different players\' shops so the money stays on the street.', { item: 'goods_any', count: 3, distinctSellers: 3 }),
      S('s4', 'kill', 'Vane\'s enforcers are seizing stalls. Stop them.', { target: 'mon_vane_enforcer', count: 15 }),
    ],
    rewards: { gold: 400, xpPct: 5, unlocks: ['main_a4_ember_warehouse'] },
  },
  {
    id: 'main_a4_ember_warehouse', kind: 'main', act: 4, title: 'Lot One', level: [19, 20], prereqs: ['main_a4_takeover'],
    steps: [
      S('s1', 'dungeon', 'Vane Consolidated Lot 1, the Ember Warehouse. Its forklift has grown wings.', { dungeon: 'dun_ember_warehouse', boss: 'boss_forklift_wyrm', mode: 'normal' }),
      S('s2', 'deliver', 'In Vane\'s office: a deed to the Two Rocks, countersigned "N." Bring it to Auntie Brindle.', { item: 'qi_vane_deed', to: 'npc_auntie_brindle' }),
    ],
    rewards: { gold: 550, xpPct: 6, items: ['qi_vane_deed', 'epic_choice_lvl20'], unlocks: ['grubb_other_rock'] },
  },

  // ===== Act 5: Closing Time (21-25), with Grubb's questline in the middle =====
  {
    id: 'grubb_other_rock', kind: 'grubb', act: 5, title: 'Rock, and No Other Rock', level: [21, 23], prereqs: ['main_a4_ember_warehouse'],
    steps: [
      S('s1', 'talk', 'Other Rock is gone. Grubb walks to where it was, sniffs the dent, walks back. Again. Again. The sky dims a little each lap.', { npc: 'npc_grubb' }),
      S('s2', 'kill', 'Follow the drag marks north. Frost auditors are guarding the trail.', { target: 'mon_frost_auditor', count: 12 }),
      S('s3', 'gather', 'Moss off Other Rock\'s dent, so you\'ll know the rock when you see it.', { profession: 'herbalism', item: 'mat_evergreen_sprig', count: 3 }),
      S('s4', 'talk', 'Mr. Plinth, left behind and freezing, tells you: Vane took it into the Walk-In. "He wanted to own the balance."', { npc: 'npc_mr_plinth' }),
    ],
    rewards: { gold: 300, xpPct: 5, unlocks: ['main_a5_freezer_aisle'] },
  },
  {
    id: 'main_a5_freezer_aisle', kind: 'main', act: 5, title: 'The Walk-In', level: [24, 25], prereqs: ['grubb_other_rock'],
    steps: [
      S('s1', 'dungeon', 'The Freezer Aisle at the edge of the world. Old Freezerburn keeps what is "held for later".', { dungeon: 'dun_freezer_aisle', boss: 'boss_freezerburn', mode: 'normal' }),
      S('s2', 'talk', 'Past the boss: Prosper Vane, frozen solid, both arms around Other Rock. Pry it loose. Leave him a blanket.', { npc: 'npc_prosper_vane', grants: 'qi_other_rock' }),
      S('s3', 'deliver', 'Carry Other Rock home on your back. It is heavy. Grubb is waiting.', { item: 'qi_other_rock', to: 'npc_grubb' }),
    ],
    rewards: { gold: 900, xpPct: 8, items: ['epic_choice_lvl25'], unlocks: ['main_a5_spare_key'] },
  },
  {
    id: 'main_a5_spare_key', kind: 'main', act: 5, title: 'The Spare Key', level: [25, 25], prereqs: ['main_a5_freezer_aisle'],
    steps: [
      S('s1', 'talk', 'At the Two Rocks, at closing, a tired man in a long coat is sitting on Rock. Nox, the Night Manager. Hear him out.', { npc: 'npc_nox' }),
      S('s2', 'sell_in_shop', 'Prove the store pays its way: sell 50 items in your shop between dusk and closing.', { item: 'any', count: 50 }),
      S('s3', 'talk', 'Nox gives you the Spare Key. "It stays open as long as somebody keeps trading. I\'m going to sit here a while."', { npc: 'npc_nox', grants: 'qi_spare_key' }),
    ],
    rewards: { gold: 1500, xpPct: 0, items: ['qi_spare_key'], title: 'Keyholder', unlocks: ['legendary_chains', 'closing_time_event'] },
  },
];

// ---- legendaries: one per class + three for everyone ----
// PvP fairness rules for every legendary (enforced by the combat code, see docs/STORY.md "Keeping legendaries fair"):
//  - stat budget is an epic item of the same slot +10%, no more;
//  - every proc has a pvp value: weaker or slower against players, never stronger;
//  - any CC a legendary adds uses its class's DR category and the 15 s immunity;
//  - at most one class legendary and one cross-class trinket equipped at a time.
export const LEGENDARY_RULES = {
  statBudgetVsEpic: 1.10,
  maxEquipped: { class: 1, cross_trinket: 1 },
  ccUsesDiminishingReturns: true,
  tradeable: true,   // items never bind (DESIGN.md). Equipped gear never drops on a PvP death.
};

// base: the js/items.js base a gear legendary is built on (items.js makeLegendary rolls it: level 25, five stat
// lines, an epic's stat budget + 10%). The register and the bag have no base: they are unlocks, not gear.
export const LEGENDARIES = {
  leg_velvet_rope: {
    name: 'The Velvet Rope', class: 'bouncer', slot: 'off_hand', kind: 'shield', base: 'shield', rarity: 'legendary',
    fantasy: 'The brass-posted rope that held the queue on the world\'s Grand Opening. Nobody has ever got past it without being on the list.',
    effect: { pve: 'Guest List (60 s cd): plant the rope across a line 8 m wide for 6 s. Monsters cannot cross; the first to touch it is taunted for 4 s.',
      pvp: 'Players can cross but are snared 40% for 2 s (snare DR); cooldown 90 s.' },
  },
  leg_final_cut: {
    name: 'The Final Cut', class: 'butcher', slot: 'main_hand', kind: '2h cleaver', base: 'great_weapon', rarity: 'legendary',
    fantasy: 'Forged from the last edge of Mother Tally\'s breadknife, the knife that portioned the first loaf so everyone got a fair slice.',
    effect: { pve: 'Markdown: every 5th hit deals +30% damage and lowers the target\'s armor 15% for 6 s (no stacking).',
      pvp: 'Every 6th hit; armor reduction 8%.' },
  },
  leg_override_key: {
    name: 'Override, the Manager\'s Key', class: 'shift_lead', slot: 'main_hand', kind: '1h mace (a very large key)', base: 'mace', rarity: 'legendary',
    fantasy: 'The key that opened any till in the First Market. Shift leads still jangle a ring of lesser copies.',
    effect: { pve: 'Override (120 s cd): reset one ally\'s longest cooldown (not another Override). Auras +10% radius.',
      pvp: 'Cooldown 180 s; cannot reset an ally\'s CC ability or immunity.' },
  },
  leg_five_finger_discount: {
    name: 'Five-Finger Discount', class: 'shoplifter', slot: 'main_hand', kind: 'dagger', base: 'dagger', rarity: 'legendary',
    fantasy: 'A dagger nobody remembers buying. Every shopkeeper in history has a gap on a shelf where it used to be.',
    effect: { pve: 'Lift: your stealth opener steals one beneficial effect from the target and gives it to you for its remaining time.',
      pvp: 'Stolen effect lasts half as long (max 10 s); cannot steal immunities.' },
  },
  leg_tagwell_price_gun: {
    name: 'Tagwell\'s Price Gun', class: 'stocker', slot: 'ranged', kind: 'ranged', base: 'bow', rarity: 'legendary',
    fantasy: 'Ser Tagwell priced the whole First Market in a single shift with it. Whatever it tags, it knows the worth of.',
    effect: { pve: 'Tagged: shots tag targets for 10 s. Your crate turret prioritizes tagged targets and deals +15% to them. Knockback can hit a tagged target twice.',
      pvp: 'Turret bonus +8%; double knockback disabled against players.' },
  },
  leg_first_morning_chime: {
    name: 'The Door Chime of First Morning', class: 'greeter', slot: 'instrument', kind: 'instrument (a brass bell)', base: 'horn', rarity: 'legendary',
    fantasy: 'The bell over the door the Lamplighter rang to open the world for business. "Welcome" was the first word.',
    effect: { pve: 'Welcome Back (10 min cd): the first party member who would die in the next 8 s after your song is left at 1 HP instead.',
      pvp: 'Cooldown 15 min; cannot trigger in the 10 s after the ally was CC\'d by a player.' },
  },
  leg_lost_and_found: {
    name: 'The Lost and Found', class: 'mender', slot: 'off_hand', kind: 'relic (a humming box)', base: 'relic', rarity: 'legendary',
    fantasy: 'Old Returns\' own box. Whatever is lost ends up in it, eventually, and comes back.',
    effect: { pve: 'Returns: 15% of your overhealing is stored (cap 20% of your max HP) and released on the lowest-health ally every 6 s.',
      pvp: 'Stores 8% of overhealing, same cap.' },
  },
  leg_corralbreaker: {
    name: 'Corralbreaker', class: 'wrangler', slot: 'main_hand', kind: '2h pole (the handle of the first cart corral)', base: 'great_weapon', rarity: 'legendary',
    fantasy: 'Haggla rounded up the world\'s first runaway carts with it. Beasts follow whoever holds it.',
    effect: { pve: 'Your pet gains +15% health and, once per fight, comes back at 40% health 3 s after dying. Cosmetic: your pet can take the look of a tiny shaggy beast that paces between two pebbles when idle.',
      pvp: 'Pet returns at 25% health, once per 3 min.' },
  },
  leg_best_before: {
    name: 'Best Before', class: 'hexer', slot: 'main_hand', kind: 'staff', base: 'staff', rarity: 'legendary',
    fantasy: 'Old Returns\' date stamp on a stick. Everything has a date. The hexer just reads it out loud.',
    effect: { pve: 'Expired: when one of your damage-over-time effects runs out naturally, it bursts for 30% of the total it dealt, to the target and 3 m around it.',
      pvp: 'Burst 15%, single target only.' },
  },
  leg_ledger_abridged: {
    name: 'The Great Ledger (Abridged)', class: 'auditor', slot: 'off_hand', kind: 'tome', base: 'tome', rarity: 'legendary',
    fantasy: 'The pocket edition of the book the world is written in. Every page is a balance. The auditor finds the discrepancy.',
    effect: { pve: 'Discrepancy: your interrupts lock the school 1 s longer; mezzed targets take 10% more damage from the first hit that breaks the mez.',
      pvp: 'School lock +0.5 s. Mez durations are unchanged and follow normal DR.' },
  },
  // ---- cross-class ----
  leg_register_first_sale: {
    name: 'The Register of First Sale', class: null, slot: 'shop_fixture', kind: 'checkout counter', rarity: 'legendary',
    fantasy: 'The till that rang up the first sale in the world: a loaf, to a beast, for a pebble. It has never once been short.',
    effect: { shop: 'An extra checkout lane that never lets the queue pass 3 customers, works with no cashier, and gives your store rating +0.25 stars. NPC customers at this till tip 3% (capped at 300 gold a day).',
      pvp: 'No combat effect. It cannot change what other players pay: player purchases always use your posted price.' },
  },
  leg_bag_holding_on: {
    name: 'The Bag of Holding On', class: null, slot: 'bag', kind: 'bag', rarity: 'legendary',
    fantasy: 'Haggla\'s trade pack. Haggla never lost a deal, and never lost the bag.',
    effect: { pve: 'Bag becomes 27 slots and the protected count goes from 6 to 7.',
      pvp: 'The 7th protected slot only holds goods and crafting materials (no gear, no legendaries), and it does not stack with any other protected-slot bonus. A killer who loots a Bag of Holding On owner\'s corpse gets a 10% gold bounty on what would have been in that slot, paid by the NPC insurer, so carrying it does not make you a worthless target.' },
  },
  leg_pocket_rocks: {
    name: 'Pocket Rock, Other Pocket Rock', class: null, slot: 'trinket', kind: 'trinket (two pebbles on a string)', base: 'trinket', rarity: 'legendary',
    fantasy: 'Two chips Grubb let you have: one off Rock, one off Other Rock. Wherever you set them down, there\'s a path between them.',
    effect: { pve: 'Walk the Path: set two points anywhere in the open world. Travel between them with a 5 s channel, 30 min cooldown. While standing still near either point you regenerate 2% health per second.',
      pvp: 'Channel breaks on any damage and cannot start within 10 s of taking player damage. Points cannot be set inside a dungeon or within 40 m of a world boss.' },
  },
};

// ---- the legendary chains (all level 25, all start from the Spare Key) ----
const LEG_PRE = ['main_a5_spare_key'];
export const LEGENDARY_CHAINS = [
  {
    id: 'leg_chain_bouncer', kind: 'legendary', class: 'bouncer', legendary: 'leg_velvet_rope', title: 'Nobody Gets Past', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Nox remembers the Grand Opening line. "Thousands. One rope. One bouncer, and she never let anyone cut." Find the rope.', { npc: 'npc_nox' }),
      S('s2', 'dungeon', 'The rope\'s thread is wrapped around the Rotting Root King\'s heart, now in Overtime.', { dungeon: 'dun_root_cellar', boss: 'boss_root_king', mode: 'overtime', grants: 'qi_first_rope_thread' }),
      S('s3', 'world_boss', 'The Queue still waits for the doors to open. Hold it back so others can get past.', { boss: 'wb_the_queue' }),
      S('s4', 'gather', 'Salvage brass from old Proprietor fixtures for the stanchions.', { profession: 'salvaging', item: 'mat_proprietors_brass', count: 20 }),
      S('s5', 'craft_order', 'Commission the stanchion-shield from a master weaponsmith (shields are theirs).', { profession: 'weaponsmith', minQuality: 99, item: 'qi_brass_stanchion' }),
      S('s6', 'buy_from_player', 'Buy velvet from a player tailor\'s shop.', { item: 'tailor_any', count: 4 }),
      S('s7', 'sell_in_shop', 'Run a door policy: sell 40 items in your shop while you guard it yourself.', { item: 'any', count: 40 }),
      pvpOr('s8', 15, 'Stand at the Two Rocks road and turn back players for a week.', { type: 'kill', target: 'mon_repossessor', count: 40, text: 'Turn back 40 repossessors at the Two Rocks road.' }),
      S('s9', 'deliver', 'Bring the rope and stanchion to Grubb\'s clearing. Nox ties the knot.', { item: 'qi_brass_stanchion', to: 'npc_nox' }),
    ],
    rewards: { items: ['leg_velvet_rope'], gold: 500, title: 'Not On The List' },
  },
  {
    id: 'leg_chain_butcher', kind: 'legendary', class: 'butcher', legendary: 'leg_final_cut', title: 'A Fair Slice', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Auntie Brindle has the handle of Mother Tally\'s breadknife over her stall. The blade is missing.', { npc: 'npc_auntie_brindle' }),
      S('s2', 'dungeon', 'The Forklift Wyrm swallowed the last edge, in Overtime.', { dungeon: 'dun_ember_warehouse', boss: 'boss_forklift_wyrm', mode: 'overtime', grants: 'qi_final_cut_edge' }),
      S('s3', 'world_boss', 'The Stampede Sale. Carve a path through it.', { boss: 'wb_stampede_sale' }),
      S('s4', 'gather', 'Mine ledgerstone for an edge that remembers fair weight.', { profession: 'mining', item: 'mat_ledgerstone_ore', count: 30 }),
      S('s5', 'craft_order', 'A master weaponsmith reforges the cleaver.', { profession: 'weaponsmith', minQuality: 99, item: 'leg_final_cut' }),
      S('s6', 'sell_in_shop', 'Cut fair portions: sell 60 goods at or under fair price.', { item: 'goods_any', count: 60, maxPricePct: 100 }),
      S('s7', 'buy_from_player', 'Buy sharpening oil from a player alchemist.', { item: 'alchemist_any', count: 2 }),
      pvpOr('s8', 20, 'Win 20 fights in the Shrinking Marches.', { type: 'kill', target: 'mon_markdown_ghoul', count: 50, text: 'Butcher 50 markdown ghouls.' }),
    ],
    rewards: { items: ['leg_final_cut'], gold: 500, title: 'The Fair Slice' },
  },
  {
    id: 'leg_chain_shift_lead', kind: 'legendary', class: 'shift_lead', legendary: 'leg_override_key', title: 'Manager on Duty', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Nox lost the Override key ten thousand years ago. "I locked up with a spare. I\'d like it back."', { npc: 'npc_nox' }),
      S('s2', 'dungeon', 'Osric kept the lock\'s tumbler in the Bone Pantry. Beat his Overtime shift.', { dungeon: 'dun_bone_pantry', boss: 'boss_lich', mode: 'overtime', grants: 'qi_override_tumbler' }),
      S('s3', 'world_boss', 'Loss Prevention has the key ring. Take it.', { boss: 'wb_loss_prevention' }),
      S('s4', 'gather', 'Salvage proprietor\'s brass for the shaft.', { profession: 'salvaging', item: 'mat_proprietors_brass', count: 25 }),
      S('s5', 'craft_order', 'A master jeweler cuts the bit of the key.', { profession: 'jeweler', minQuality: 98, item: 'leg_override_key' }),
      S('s6', 'craft_order', 'A master weaponsmith gives it a mace\'s weight.', { profession: 'weaponsmith', minQuality: 99, item: 'leg_override_key' }),
      S('s7', 'sell_in_shop', 'Run a full shift: earn 5,000 gold in your shop with at least two staff on.', { gold: 5000, minStaff: 2 }),
      S('s8', 'buy_from_player', 'Buy a staff uniform from another player\'s shop for your newest hire.', { item: 'gear_any', count: 1 }),
      pvpOr('s9', 10, 'Lead: win 10 group fights where you are the party leader.', { type: 'dungeon', dungeon: 'dun_fungal_deeps', boss: 'boss_mother_mycel', mode: 'overtime', text: 'Lead a group through Fungal Deeps Overtime.' }),
    ],
    rewards: { items: ['leg_override_key'], gold: 500, title: 'Manager on Duty' },
  },
  {
    id: 'leg_chain_shoplifter', kind: 'legendary', class: 'shoplifter', legendary: 'leg_five_finger_discount', title: 'Nobody Remembers Buying It', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Every shopkeeper has a gap on a shelf. Auntie Brindle has one too. She\'d like to know what used to be there.', { npc: 'npc_auntie_brindle' }),
      S('s2', 'world_boss', 'The Repossessor Prime took it. Take it back.', { boss: 'wb_repossessor_prime', grants: 'qi_five_finger_hilt' }),
      S('s3', 'dungeon', 'Old Freezerburn keeps the blade "held for later". Later is now. Overtime.', { dungeon: 'dun_freezer_aisle', boss: 'boss_freezerburn', mode: 'overtime' }),
      S('s4', 'gather', 'Skin shrinkhide for a grip no one can see.', { profession: 'skinning', item: 'mat_shrinkhide', count: 20 }),
      S('s5', 'craft_order', 'A master weaponsmith rebuilds the dagger.', { profession: 'weaponsmith', minQuality: 99, item: 'leg_five_finger_discount' }),
      S('s6', 'craft_order', 'A master alchemist coats it with a poison that forgets itself.', { profession: 'alchemist', minQuality: 98, item: 'leg_five_finger_discount' }),
      S('s7', 'buy_from_player', 'The honest part: buy back three items a player sold cheap in their shop, and pay asking.', { item: 'any', count: 3 }),
      S('s8', 'sell_in_shop', 'Sell 30 items in your shop with no guard on duty, and catch any shoplifters yourself.', { item: 'any', count: 30, noGuard: true }),
      pvpOr('s9', 15, 'Open 15 player kills from stealth.', { type: 'kill', target: 'mon_vane_enforcer', count: 30, text: 'Ambush 30 Vane enforcers from stealth.' }),
    ],
    rewards: { items: ['leg_five_finger_discount'], gold: 500, title: 'Five-Finger' },
  },
  {
    id: 'leg_chain_stocker', kind: 'legendary', class: 'stocker', legendary: 'leg_tagwell_price_gun', title: 'Price Check', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Ser Tagwell, retired, still twitches at unpriced goods. His gun was sold at a Vane liquidation.', { npc: 'npc_tagwell' }),
      S('s2', 'buy_from_player', 'Someone on the server bought the barrel cheap. Find it in a player\'s shop and pay their price.', { item: 'qi_tagwell_barrel', count: 1, fallback: 'drops from wb_overstock if no shop lists it within 7 days', fallbackBoss: 'wb_overstock' }),
      S('s3', 'world_boss', 'The Overstock: price every one of its Clearance adds before they expire.', { boss: 'wb_overstock' }),
      S('s4', 'dungeon', 'Recalibrate the sight on the Forklift Wyrm, Overtime.', { dungeon: 'dun_ember_warehouse', boss: 'boss_forklift_wyrm', mode: 'overtime' }),
      S('s5', 'gather', 'Mine counterweight granite for the stock.', { profession: 'mining', item: 'mat_counterweight_granite', count: 20 }),
      S('s6', 'craft_order', 'A master luthier (ranged weapons) rebuilds the gun.', { profession: 'luthier', minQuality: 99, item: 'leg_tagwell_price_gun' }),
      S('s7', 'sell_in_shop', 'Price your whole store right: sell 50 items with every price within 10% of fair.', { item: 'any', count: 50, priceWithinPct: 10 }),
      pvpOr('s8', 15, 'Tag and finish 15 players.', { type: 'kill', target: 'mon_frost_auditor', count: 40, text: 'Tag and finish 40 frost auditors.' }),
    ],
    rewards: { items: ['leg_tagwell_price_gun'], gold: 500, title: 'Price Checker' },
  },
  {
    id: 'leg_chain_greeter', kind: 'legendary', class: 'greeter', legendary: 'leg_first_morning_chime', title: 'Welcome', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Wickwarden Ise has the cracked door bell the Lamplighter rang on the first morning. It hasn\'t rung since.', { npc: 'npc_wickwarden_ise', grants: 'qi_first_morning_bell' }),
      S('s2', 'world_boss', 'The Queue has waited for the doors forever. Greet it. (Kill it, politely.)', { boss: 'wb_the_queue' }),
      S('s3', 'dungeon', 'Mother Mycel\'s Overtime: recover the bell\'s clapper from the Returns desk.', { dungeon: 'dun_fungal_deeps', boss: 'boss_mother_mycel', mode: 'overtime' }),
      S('s4', 'gather', 'Lamplight fern to polish brass until it sings.', { profession: 'herbalism', item: 'mat_lamplight_fern', count: 25 }),
      S('s5', 'craft_order', 'Only a master luthier can recast a bell into an instrument.', { profession: 'luthier', minQuality: 100, item: 'leg_first_morning_chime' }),
      S('s6', 'sell_in_shop', 'Stand at your own door and greet: 100 customers through your shop in one day.', { customers: 100 }),
      S('s7', 'buy_from_player', 'Buy one thing from four different players\' shops, and say hello to each.', { item: 'any', count: 4, distinctSellers: 4 }),
      pvpOr('s8', 10, 'Keep your group alive through 10 PvP fights you win.', { type: 'world_boss', boss: 'wb_grand_mildew', text: 'Keep your group alive through the Grand Mildew.' }),
    ],
    rewards: { items: ['leg_first_morning_chime'], gold: 500, title: 'First Morning' },
  },
  {
    id: 'leg_chain_mender', kind: 'legendary', class: 'mender', legendary: 'leg_lost_and_found', title: 'Everything Comes Back', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Elder Loam: Mother Mycel\'s spores are returning. With them, Old Returns\' box, empty and humming.', { npc: 'npc_elder_loam', grants: 'qi_lost_and_found_box' }),
      S('s2', 'world_boss', 'The Grand Mildew holds everything never returned. Cleanse it.', { boss: 'wb_grand_mildew' }),
      S('s3', 'dungeon', 'Heal a group through the Bone Pantry in Overtime with no deaths.', { dungeon: 'dun_bone_pantry', boss: 'boss_lich', mode: 'overtime', noDeaths: true }),
      S('s4', 'gather', 'Evergreen sprigs: things that come back every year.', { profession: 'herbalism', item: 'mat_evergreen_sprig', count: 25 }),
      S('s5', 'craft_order', 'A master jeweler sets the box\'s lock.', { profession: 'jeweler', minQuality: 99, item: 'leg_lost_and_found' }),
      S('s6', 'craft_order', 'A master tailor lines it so nothing rattles.', { profession: 'tailor', minQuality: 98, item: 'leg_lost_and_found' }),
      S('s7', 'sell_in_shop', 'Open a returns desk: buy back 20 items customers return and resell them.', { item: 'any', count: 20, returns: true }),
      S('s8', 'buy_from_player', 'Buy 10 healing potions from player shops for the next group that needs them.', { item: 'alchemist_any', count: 10 }),
      pvpOr('s9', 10, 'Resurrect allies 10 times on a contested field.', { type: 'kill', target: 'mon_repossessor', count: 30, text: 'Drive off 30 repossessors from fallen travelers.' }),
    ],
    rewards: { items: ['leg_lost_and_found'], gold: 500, title: 'Lost and Found' },
  },
  {
    id: 'leg_chain_wrangler', kind: 'legendary', class: 'wrangler', legendary: 'leg_corralbreaker', title: 'Round Up', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Matriarch Grunna: Haggla rounded up the first runaway carts with a pole. It lies under the Steppe somewhere.', { npc: 'npc_matriarch_grunna' }),
      S('s2', 'world_boss', 'Turn the Stampede Sale. Under it, the pole.', { boss: 'wb_stampede_sale', grants: 'qi_cart_corral_handle' }),
      S('s3', 'dungeon', 'Tame something in the Root Cellar\'s Overtime and bring it out alive.', { dungeon: 'dun_root_cellar', boss: 'boss_root_king', mode: 'overtime' }),
      S('s4', 'gather', 'Stampede hides for the grip.', { profession: 'skinning', item: 'mat_stampede_hide', count: 25 }),
      S('s5', 'craft_order', 'A master leatherworker binds the harness.', { profession: 'leatherworker', minQuality: 99, item: 'leg_corralbreaker' }),
      S('s6', 'craft_order', 'A master weaponsmith puts a head on the pole.', { profession: 'weaponsmith', minQuality: 98, item: 'leg_corralbreaker' }),
      S('s7', 'sell_in_shop', 'Sell 30 pet treats (any goods) in your shop.', { item: 'goods_any', count: 30 }),
      S('s7b', 'buy_from_player', 'Buy a saddle blanket from another player\'s shop for your pet.', { item: 'gear_any', count: 1 }),
      S('s8', 'talk', 'Walk once from Rock to Other Rock beside Grubb, with your pet. Grubb allows it.', { npc: 'npc_grubb' }),
      pvpOr('s9', 12, 'Let your pet land the killing blow on 12 players.', { type: 'kill', target: 'mon_steppe_jackal', count: 50, text: 'Let your pet finish 50 steppe jackals.' }),
    ],
    rewards: { items: ['leg_corralbreaker'], gold: 500, title: 'Corral Boss' },
  },
  {
    id: 'leg_chain_hexer', kind: 'legendary', class: 'hexer', legendary: 'leg_best_before', title: 'Use By', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Beadle Quill found Old Returns\' date stamp in the Ledger margins. It stamps everything, eventually.', { npc: 'npc_beadle_quill' }),
      S('s2', 'dungeon', 'Mother Mycel, Overtime: the stamp is in her cap.', { dungeon: 'dun_fungal_deeps', boss: 'boss_mother_mycel', mode: 'overtime', grants: 'qi_best_before_stamp' }),
      S('s3', 'world_boss', 'The Overstock: let its Expired adds blow up on it.', { boss: 'wb_overstock' }),
      S('s4', 'gather', 'Herbalism: lamplight fern, dried past its date.', { profession: 'herbalism', item: 'mat_lamplight_fern', count: 20 }),
      S('s5', 'craft_order', 'A master alchemist brews the preservative that keeps the curse fresh.', { profession: 'alchemist', minQuality: 99, item: 'leg_best_before' }),
      S('s6', 'craft_order', 'A master luthier (staves are theirs) mounts it on a staff.', { profession: 'luthier', minQuality: 98, item: 'leg_best_before' }),
      S('s7', 'sell_in_shop', 'Run a clearance: sell 40 goods at 50% off before they spoil.', { item: 'goods_any', count: 40, maxPricePct: 50 }),
      S('s8', 'buy_from_player', 'Buy the oldest stock on the server: any item listed in a player shop for over 7 days.', { item: 'any', count: 1, listedDays: 7 }),
      pvpOr('s9', 15, 'Let damage over time finish 15 players.', { type: 'kill', target: 'mon_markdown_ghoul', count: 50, text: 'Let damage over time finish 50 markdown ghouls.' }),
    ],
    rewards: { items: ['leg_best_before'], gold: 500, title: 'Best Before' },
  },
  {
    id: 'leg_chain_auditor', kind: 'legendary', class: 'auditor', legendary: 'leg_ledger_abridged', title: 'The Discrepancy', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Beadle Quill has half a page (the Returns Slip). The Ledger\'s abridged edition needs a spine.', { npc: 'npc_beadle_quill' }),
      S('s2', 'dungeon', 'Interrupt Osric\'s closing announcement every time in Bone Pantry Overtime.', { dungeon: 'dun_bone_pantry', boss: 'boss_lich', mode: 'overtime', grants: 'qi_ledger_abridged_spine' }),
      S('s3', 'world_boss', 'Loss Prevention keeps its own books. Audit them.', { boss: 'wb_loss_prevention' }),
      S('s4', 'gather', 'Salvage receipt scraps for the pages.', { profession: 'salvaging', item: 'mat_receipt_scraps', count: 40 }),
      S('s5', 'craft_order', 'A master tailor binds the tome.', { profession: 'tailor', minQuality: 99, item: 'leg_ledger_abridged' }),
      S('s6', 'sell_in_shop', 'Balance your own books: a week where your shop takes in more than it pays out.', { profitWeek: 1 }),
      S('s7', 'buy_from_player', 'Find a player shop pricing over 150% of fair, and buy from it anyway. Note it in the Ledger.', { item: 'any', count: 1, overFairPct: 150 }),
      pvpOr('s8', 15, 'Mez or interrupt your way to 15 group wins.', { type: 'kill', target: 'mon_frost_auditor', count: 40, text: 'Out-audit 40 frost auditors.' }),
    ],
    rewards: { items: ['leg_ledger_abridged'], gold: 500, title: 'Auditor of the Ledger' },
  },
  // ---- cross-class ----
  {
    id: 'leg_chain_register', kind: 'legendary', class: null, legendary: 'leg_register_first_sale', title: 'The First Sale', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Nox tells the story of the first sale: a loaf, to a shaggy beast, for a pebble. The register is in the Walk-In.', { npc: 'npc_nox' }),
      S('s2', 'dungeon', 'Old Freezerburn, Overtime. The drawer is frozen shut.', { dungeon: 'dun_freezer_aisle', boss: 'boss_freezerburn', mode: 'overtime', grants: 'qi_first_sale_drawer' }),
      S('s3', 'world_boss', 'Loss Prevention guards every till in the world. Make it stand down.', { boss: 'wb_loss_prevention' }),
      S('s4', 'gather', 'Mine counterweight granite for the base.', { profession: 'mining', item: 'mat_counterweight_granite', count: 30 }),
      S('s5', 'craft_order', 'A master armorsmith hammers the casing.', { profession: 'armorsmith', minQuality: 99, item: 'leg_register_first_sale' }),
      S('s6', 'craft_order', 'A master jeweler sets the keys.', { profession: 'jeweler', minQuality: 99, item: 'leg_register_first_sale' }),
      S('s7', 'sell_in_shop', 'Earn 25,000 gold in your shop.', { gold: 25000 }),
      S('s8', 'buy_from_player', 'Make the world\'s second first sale: buy a loaf (any good) from a level-1 to 10 player\'s shop.', { item: 'goods_any', count: 1, sellerMaxLevel: 10 }),
      pvpOr('s9', 10, 'Defend your own shop district: 10 kills within sight of your door.', { type: 'world_boss', boss: 'wb_repossessor_prime', text: 'Drive off the Repossessor Prime.' }),
      S('s10', 'deliver', 'Pay Grubb a pebble. It doesn\'t want it. Leave it by Rock anyway.', { item: 'qi_grubbs_regard', to: 'npc_grubb' }),
    ],
    rewards: { items: ['leg_register_first_sale'], gold: 0, title: 'First Sale' },
  },
  {
    id: 'leg_chain_bag', kind: 'legendary', class: null, legendary: 'leg_bag_holding_on', title: 'Holding On', level: 25, prereqs: LEG_PRE,
    steps: [
      S('s1', 'talk', 'Matriarch Grunna: Haggla\'s trade pack lost its strap in a deal gone wrong, the only one ever.', { npc: 'npc_matriarch_grunna' }),
      S('s2', 'world_boss', 'The Repossessor Prime has the strap. It repossesses things. Repossess it back.', { boss: 'wb_repossessor_prime', grants: 'qi_holding_on_strap' }),
      S('s3', 'dungeon', 'The Fungal Deeps, Overtime: Mother Mycel\'s spores mend leather.', { dungeon: 'dun_fungal_deeps', boss: 'boss_mother_mycel', mode: 'overtime' }),
      S('s4', 'gather', 'Skin 30 shrinkhide: hide that refuses to vanish.', { profession: 'skinning', item: 'mat_shrinkhide', count: 30 }),
      S('s5', 'craft_order', 'A master leatherworker cuts the body.', { profession: 'leatherworker', minQuality: 99, item: 'leg_bag_holding_on' }),
      S('s6', 'craft_order', 'A master tailor finishes the bag. Only a perfect 100 holds on.', { profession: 'tailor', minQuality: 100, item: 'leg_bag_holding_on' }),
      S('s7', 'sell_in_shop', 'Sell 100 goods you carried home from the dungeon yourself.', { item: 'goods_any', count: 100, selfLooted: true }),
      S('s8', 'buy_from_player', 'Buy a bag from a player tailor\'s shop and give it to a level 1 to 10 player.', { item: 'tailor_any', count: 1 }),
      pvpOr('s9', 5, 'Carry a full bag home through the Marches five times without dying.', { type: 'gather', profession: 'mining', item: 'mat_ledgerstone_ore', count: 60, text: 'Carry 60 ledgerstone home from the Marches.' }),
    ],
    rewards: { items: ['leg_bag_holding_on'], gold: 0, title: 'Holding On' },
  },
  {
    id: 'leg_chain_pocket_rocks', kind: 'legendary', class: null, legendary: 'leg_pocket_rocks', title: 'Two Pebbles', level: 25, prereqs: [...LEG_PRE, 'grubb_other_rock'],
    steps: [
      S('s1', 'talk', 'Sit at the Two Rocks for a full day-night. Grubb passes you 200 times. On lap 201 it stops and drops two chips at your feet.', { npc: 'npc_grubb', grants: 'qi_pocket_rock_chips' }),
      S('s2', 'world_boss', 'The Repossessor Prime wants the chips. It does not get them.', { boss: 'wb_repossessor_prime' }),
      S('s3', 'dungeon', 'Freezer Aisle Overtime: free the moss Vane scraped off Other Rock.', { dungeon: 'dun_freezer_aisle', boss: 'boss_freezerburn', mode: 'overtime' }),
      S('s4', 'gather', 'Mine counterweight granite to learn what the rocks are made of.', { profession: 'mining', item: 'mat_counterweight_granite', count: 20 }),
      S('s5', 'craft_order', 'A master jeweler drills and strings the two chips without cracking either.', { profession: 'jeweler', minQuality: 100, item: 'leg_pocket_rocks' }),
      S('s6', 'sell_in_shop', 'Put a "Rock" and an "Other Rock" display at each end of your shop and sell 50 items between them.', { item: 'any', count: 50 }),
      S('s7', 'buy_from_player', 'Buy a rock from another player\'s shop. Any rock. It\'s about the gesture.', { item: 'any', count: 1 }),
      pvpOr('s8', 10, 'Protect the Two Rocks clearing from 10 players who came to bother Grubb.', { type: 'kill', target: 'mon_repossessor', count: 30, text: 'Protect the clearing from 30 repossessors.' }),
    ],
    rewards: { items: ['leg_pocket_rocks'], gold: 0, title: 'Walks the Path' },
  },
];

// ---- server-wide world events ----
export const WORLD_EVENTS = [
  { id: 'ev_inventory_night', name: 'Inventory Night', cadence: 'weekly, 2 h', levels: [10, 25],
    desc: 'The Ledger is counted. Every shop on the server reports stock; Shrunken clerks spawn in every zone. Kill them before they "count" travelers. Server-wide bar: if it fills, all shops get +10% NPC foot traffic for 24 h.' },
  { id: 'ev_bulk_buy', name: 'Bulk Buy Caravan', cadence: 'twice a week', levels: [5, 25],
    desc: 'A Haggla caravan crosses the continent wanting one good in huge quantity. Players fill the order from their shops at caravan prices; the caravan can be ambushed on PvP servers (escort it).' },
  { id: 'ev_grubb_lap', name: 'Grubb\'s Long Lap', cadence: 'monthly, 1 day', levels: [1, 25],
    desc: 'Grubb walks a lap so long it reaches every region. Players line the route, clear Shrink off the path ahead, and leave goods by its rocks. Everyone who helped gets a cosmetic pebble. PvP is disabled on the path itself.' },
  { id: 'ev_repossession', name: 'Repossession Day', cadence: 'random, about every 10 days', levels: [15, 25],
    desc: 'Repossessors try to haul away a player district\'s fixtures. Defenders fight in the street; a district that holds gets a free fixture upgrade for its shops for a week.' },
  { id: 'ev_world_bosses', name: 'World boss rotation', cadence: 'one of the six world bosses up every 3 h', levels: [25, 25],
    desc: 'wb_repossessor_prime, wb_overstock, wb_loss_prevention, wb_the_queue, wb_stampede_sale, wb_grand_mildew. On PvP servers the zone goes contested while the boss is up; tagging is per group.' },
];

// ---- the seasonal endgame: Closing Time ----
export const CLOSING_TIME = {
  id: 'closing_time_event', name: 'Closing Time', season: '10 weeks; the event is the last 2 weeks', level: 25, prereqs: ['main_a5_spare_key'],
  premise: 'Every season Nox gets tired again, and the sign in the sky starts flashing: CLOSING IN 14 DAYS. The server has two weeks to prove the store is worth keeping open.',
  phases: [
    { id: 'ct_last_call', name: 'Last Call', days: [1, 7],
      desc: 'The Ledger opens a server-wide balance. Every sale in a player shop, every Shrink kill, every crafted masterwork adds to it. The lights dim zone by zone as it falls behind.',
      goals: { serverSales: 'scales with active players', shrinkKills: 'scales', masterworksCrafted: 'scales' } },
    { id: 'ct_final_announcement', name: 'The Final Announcement', days: [8, 13],
      desc: 'Repossessors pour out of every dungeon. Each region\'s city must hold; on PvP servers the Marches become a free-for-all where kills feed the balance too. Overtime dungeons drop Overtime Slips.' },
    { id: 'ct_lock_up', name: 'Lock-Up', days: [14, 14],
      desc: 'Nox walks to the Two Rocks and turns the key. Raid-style fight in groups of 6, many groups at once around the clearing. He is not trying to win; he is trying to be talked out of it. Every interrupted "closing announcement" is a reason to stay open. Grubb keeps patrolling through the fight and must not be blocked.',
      boss: 'wb_night_manager' },
  ],
  outcomes: {
    open: 'Balance met: the sign reads OPEN. Next season starts with +5% drop rates and a server title for everyone who took part.',
    closed: 'Balance missed: the world does not end. Nox locks up for one night: shops can\'t trade with NPCs for 24 h, the sky goes dark, and Grubb walks its patrol by lantern light. Next morning he lets everyone back in. "Five more minutes," he says.',
  },
  rewards: {
    currency: 'cur_overtime_slip',
    shop: ['cosmetic "Open Late" sign', 'Night Manager\'s coat (cosmetic)', 'epic trinkets', 'one legendary chain step skip per season (not the craft order or PvP steps)'],
  },
};

// every questline in one list, for loaders and the checker
export const ALL_QUESTLINES = [...QUESTLINES, ...LEGENDARY_CHAINS];
