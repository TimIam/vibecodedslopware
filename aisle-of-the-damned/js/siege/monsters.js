// Who lives in the four siege zones and in the Understock (docs/SIEGE.md). Plain data, like world.js MONSTERS but a list of
// its own: W.MONSTER[id] knows them, W.MONSTERS does not. world.js gives each its crowd-control table, skin and water.
//
// Besides what every monster has:
//   siege: true      the loot is js/siege/loot.js, not the usual tables
//   hpMult, dmgMult  times what a monster of its level and rank has (fight.js monsterStats)
//   hp               exactly this much instead (bosses, lords)
//   guard, lord      a keep's defenders and its lord      raider: marches in warbands
//   roams            a mega-boss on its rounds            wing, order: the Understock's wing, and its bosses' order there
//   endBoss          the last one
// Nobody here has 'summon': the client looks up helpers in W.MONSTERS, finds none, and a boss would call two more of itself.
// And no boss has 'roar': it scatters the group, the boss goes after them, and past its leash (fight.js, 38 m) it is whole again.
import { DEPTHS, KEEPS, RULES } from './data.js';

export const SIEGE_MONSTERS = [];
const N = 'normal', C = 'champion', B = 'boss';
let at = {};
const M = (id, name, family, model, abilities, text, opts = {}) => {
  SIEGE_MONSTERS.push({ id, name, family, zone: at.zone, levels: [25, 25], rank: N, abilities, model, siege: true, ...(at.wing ? { wing: at.wing } : {}), hpMult: 6, dmgMult: 1.7, text, ...opts });
};
const champ = (id, name, family, model, abilities, text, opts = {}) => M(id, name, family, model, abilities, text, { rank: C, scale: 1.8, ...opts, levels: opts.levels || [26, 26], hpMult: opts.hpMult || 4.5 });
const guard = (id, name, family, model, abilities, text, opts = {}) => M(id, name, family, model, abilities, text, { guard: true, hpMult: 7, scale: 1.25, ...opts });
const raider = (id, name, family, model, abilities, text, opts = {}) => M(id, name, family, model, abilities, text, { raider: true, hpMult: 3.5, dmgMult: 1.3, scale: 1.1, ...opts });
const mega = (id, name, family, model, abilities, text, opts = {}) => M(id, name, family, model, abilities, text, { rank: B, roams: true, levels: [27, 27], hpMult: 1, hp: 90000, dmgMult: 1.3, scale: 4, aggro: 16, speed: 4.2, ...opts });
const lord = (zone, name, family, model, abilities, text, opts = {}) => M(KEEPS[zone].lord, name, family, model, abilities, text, { rank: B, lord: true, levels: [27, 27], hpMult: 1, hp: RULES.lordHp, dmgMult: 1.05, scale: 2.4, aggro: 14, ...opts });
const boss = (order, id, name, family, model, abilities, text, opts = {}) => M(id, name, family, model, abilities, text, { rank: B, order, levels: [25 + order, 25 + order], hpMult: 1, dmgMult: 1.2, scale: 2.5, aggro: 14, ...opts });

// ---- The Broiler Peaks: fire
at = { zone: 'siege_broiler' };
M('sb_pilot_hound', 'Pilot-Light Hound', 'beast', 'mon_ember_hound', ['bite', 'howl', 'fire_breath'], 'Never goes out. Has asked to.', { scale: 1.35 });
M('sb_crackling_boar', 'Crackling Boar', 'beast', 'mon_boar', ['bite', 'gore', 'enrage'], 'Self-basting.', { tint: '#c8481a', scale: 1.6 });
M('sb_cinder_vulture', 'Cinder Vulture', 'bird', 'mon_crow', ['peck', 'swoop', 'screech'], 'Circles the hot counter from above.', { tint: '#6a1a10', scale: 1.7 });
M('sb_griddle_spider', 'Griddle Spider', 'spider', 'mon_spider', ['bite', 'web', 'sting'], 'The web is piping hot. So is the spider.', { tint: '#e2601a', scale: 1.7 });
M('sb_slag_shelver', 'Slag Shelver', 'construct', 'mon_slag_golem', ['slam', 'harden', 'stomp'], 'Stacked itself.', { scale: 1.3 });
M('sb_grease_imp', 'Grease-Trap Imp', 'elemental', 'mon_warehouse_imp', ['firebolt', 'flee'], 'Do not use water.', { scale: 1.3 });
M('sb_charred_cook', 'Charred Line Cook', 'undead', 'mon_pantry_skeleton', ['cleave', 'stab'], 'Still waiting on table four.', { tint: '#5a3a30', scale: 1.2 });
M('sb_toaster_wyrmling', 'Toaster Wyrmling', 'dragonkin', 'mon_drake', ['claw', 'fire_breath', 'tail_sweep'], 'Two settings: off, and this.', { tint: '#d8401a', scale: 1.3 });
champ('sb_flue_mother', 'The Flue Mother', 'spider', 'mon_spider', ['bite', 'web', 'fire_breath'], 'Every chimney is hers. You are in a chimney.', { tint: '#ff7a20', scale: 3 });
champ('sb_overtime_smelter', 'The Overtime Smelter', 'construct', 'mon_slag_golem', ['slam', 'stomp', 'harden', 'burst'], 'It has not been told about lunch.', { scale: 2.4 });
champ('sb_preheat', 'Preheat, the Pack Leader', 'beast', 'mon_ember_hound', ['bite', 'howl', 'gore', 'enrage'], 'Allow twenty minutes.', { scale: 2.6 });
mega('sb_rotisserie', 'The Rotisserie That Walks', 'bird', 'mon_crow', ['peck', 'stomp', 'swoop', 'fire_breath'], 'It turned for a hundred years. Then it turned around.', { tint: '#e07020', scale: 5.5, water: 'avoid' });
mega('sb_forge_wyrm', 'Self-Cleaning Cycle', 'dragonkin', 'boss_forklift_wyrm', ['claw', 'fire_breath', 'tail_sweep', 'stomp'], 'Locks the door, heats to nine hundred degrees, leaves nothing. Working as intended.', { tint: '#ff5a18', scale: 3, hp: 120000, dmgMult: 1.4 });
guard('sb_guard_shutter', 'Fire-Door Guard', 'construct', 'mon_shutter_guard', ['slam', 'shield_bash', 'harden'], 'Keep shut. Keep shut. Keep shut.', { tint: '#c03818' });
guard('sb_guard_stoker', 'Keep Stoker', 'elemental', 'mon_imp', ['firebolt', 'fire_breath'], 'Feeds the boilers. Eyes you up as fuel.', { tint: '#ff6a20', scale: 1.6 });
guard('sb_guard_enforcer', 'Flashpoint Enforcer', 'humanoid', 'mon_vane_enforcer', ['cleave', 'chain_drag', 'heal_other'], 'Wears an apron that says so.', { tint: '#a83a1a' });
lord('siege_broiler', 'Lord Broiler, Keeper of the Flashpoint', 'elemental', 'boss_kindling_foreman', ['slam', 'fire_breath', 'stomp', 'cleave'], 'He was asked to watch the ovens for five minutes. He is very good at it now.', { tint: '#ff4a10', scale: 2.2, dmgMult: 0.85 });
raider('sb_raid_torch', 'Warband Torchbearer', 'humanoid', 'mon_bandit', ['firebolt', 'flee'], 'Holds the light. Also the fuel.', { tint: '#d85a20' });
raider('sb_raid_hound', 'Warband Cinderhound', 'beast', 'mon_ember_hound', ['bite', 'howl'], 'Follows the smell of doors.');
raider('sb_raid_ram', 'Walking Battering Oven', 'construct', 'mon_golem', ['slam', 'stomp'], 'Door-to-door.', { tint: '#b03010', scale: 1.7, hpMult: 5.5 });

// ---- The Produce Reaches: green
at = { zone: 'siege_greens' };
M('sg_hedge_boar', 'Hedge-Fed Boar', 'beast', 'mon_boar', ['bite', 'gore', 'enrage'], 'Free range. It decided how free.', { tint: '#4a6a28', scale: 1.7 });
M('sg_leek_wolf', 'Leek Wolf', 'beast', 'mon_wolf', ['bite', 'howl', 'gnaw'], 'You smell it first.', { tint: '#6fb04a', scale: 1.6 });
M('sg_crate_raven', 'Crate Raven', 'bird', 'mon_crow', ['peck', 'pickpocket', 'swoop'], 'Knows exactly which crates are yours.', { tint: '#24401c', scale: 1.6 });
M('sg_banana_spider', 'The Spider in the Bananas', 'spider', 'mon_spider', ['bite', 'web', 'sting'], 'Everybody has heard about it. Here it is.', { tint: '#e0c830', scale: 1.9 });
M('sg_windfall_wasp', 'Windfall Wasp', 'insect', 'mon_wasp', ['sting', 'swoop'], 'Drunk on old plums and looking for you by name.', { tint: '#b8d020', scale: 1.8 });
M('sg_prize_marrow', 'Prize Marrow', 'plant', 'mon_spud_brute', ['slam', 'root_vine', 'stomp'], 'First place, eleven years running. Then it started running.', { tint: '#5a9a3a', scale: 1.4 });
M('sg_moving_hedge', 'Hedge That Moved', 'plant', 'mon_treant', ['slam', 'root_vine', 'harden'], 'The map is not wrong. The hedge is.', { scale: 1.3 });
M('sg_compost_shambler', 'Compost Shambler', 'fungal', 'mon_spore_hulk', ['slam', 'spore_cloud'], 'Warm in the middle.', { tint: '#8a9a30', scale: 1.2 });
champ('sg_mother_magpie', 'Mother Magpie', 'bird', 'mon_crow', ['peck', 'swoop', 'fear_caw', 'screech'], 'One for sorrow. There is only ever the one.', { tint: '#e8f0e0', scale: 3 });
champ('sg_thornfather', 'The Thornfather', 'plant', 'mon_treant', ['slam', 'root_vine', 'stomp', 'harden'], 'Pruned once. Once.', { tint: '#6a8a20', scale: 2.3 });
champ('sg_best_in_show', 'Harvest Hog, Best in Show', 'beast', 'mon_boar', ['gore', 'stomp', 'enrage', 'cleave'], 'The rosette is load-bearing.', { tint: '#d0b060', scale: 2.8 });
mega('sg_nobody_ordered', 'The Vegetable Nobody Ordered', 'plant', 'boss_root_king', ['slam', 'root_vine', 'stomp', 'tail_sweep'], 'It is on every delivery note. Nobody has ever signed for it.', { scale: 3.2, hp: 110000 });
mega('sg_aphid_prime', 'Aphid Prime', 'insect', 'mon_wasp', ['sting', 'swoop', 'slow_spit', 'screech'], 'The ladybirds have been written to.', { tint: '#5ad040', scale: 6, dmgMult: 1.35 });
guard('sg_guard_sprout', "Greengrocer's Halberd", 'plant', 'mon_sproutling_guard', ['stab', 'root_vine', 'shield_bash'], 'Five a day. It is on its fourth.', { scale: 1.6 });
guard('sg_guard_scare', 'Keep Scarecrow', 'construct', 'mon_scarecrow', ['slam', 'fear_caw'], 'Works on people too.', { tint: '#5a8a30', scale: 1.5 });
guard('sg_guard_seedsman', 'Hold Seedsman', 'humanoid', 'mon_icebound_cultist', ['poison_spit', 'heal_other'], 'Plants things in you.', { tint: '#4a8a3a' });
lord('siege_greens', 'The Grand Greengrocer', 'plant', 'old_spudsworth', ['slam', 'root_vine', 'poison_spit', 'cleave', 'stomp'], 'Weighs you with his eyes. Rounds up.', { tint: '#58a83a', scale: 2.6 });
raider('sg_raid_tater', 'Uprooted Marcher', 'plant', 'mon_hollow_tater', ['slam', 'root_vine'], 'Left the ground over a matter of principle.', { scale: 1.3, speed: 4.4 });
raider('sg_raid_wolf', 'Warband Leek Wolf', 'beast', 'mon_wolf', ['bite', 'howl'], 'Marches in rows.', { tint: '#6fb04a', scale: 1.3 });
raider('sg_raid_cart', 'Overgrown Barrow', 'construct', 'mon_feral_cart', ['gore', 'headbutt'], 'Wants your gate. Has a wheel that pulls left.', { tint: '#4a8a30', scale: 1.6, hpMult: 5.5 });

// ---- The Best-Before Barrens: undead
at = { zone: 'siege_bestby' };
M('bb_expired_hound', 'Expired Hound', 'undead', 'mon_marrow_hound', ['bite', 'gnaw', 'howl'], 'Good boy until the end of March.', { scale: 1.4 });
M('bb_reduced_crow', 'Reduced-to-Clear Crow', 'bird', 'mon_crow', ['peck', 'fear_caw'], 'The sticker is still on.', { tint: '#8a80a0', scale: 1.6 });
M('bb_casket_spider', 'Casket Spider', 'spider', 'mon_spider', ['bite', 'web', 'drain'], 'Lives in the display model.', { tint: '#5a4a78', scale: 1.7 });
M('bb_potters_hog', "Potter's-Field Hog", 'beast', 'mon_boar', ['gore', 'gnaw'], 'Digs for its dinner. You can guess.', { tint: '#b0a8b8', scale: 1.6 });
M('bb_stale_ghoul', 'Stale Ghoul', 'undead', 'mon_pantry_ghoul', ['claw', 'gnaw', 'burst'], 'Best before. Considerably worse after.', { scale: 1.25 });
M('bb_dateless_dead', 'Dateless Dead', 'undead', 'mon_skeleton', ['cleave', 'shield_bash'], 'The label rubbed off. It has kept going to be safe.', { scale: 1.35 });
M('bb_mourning_wisp', 'Mourning Announcement', 'spirit', 'mon_wisp', ['shadow_bolt', 'lullaby'], 'Would the owner of a small grey soul please return to it.', { tint: '#a890e0', scale: 1.5 });
M('bb_departed_coat', 'Coat of the Departed', 'spirit', 'mon_forgotten_coat', ['claw', 'drain', 'chain_drag'], 'One careful owner.', { scale: 1.3 });
champ('bb_last_delivery', 'The Last Delivery', 'undead', 'mon_feral_cart', ['gore', 'stomp', 'chain_drag'], 'Sorry we missed you.', { tint: '#30283c', scale: 2.6 });
champ('bb_widow_twine', 'Widow Twine', 'spider', 'mon_spider', ['bite', 'web', 'drain', 'fear_caw'], 'Has been married to nine expeditions.', { tint: '#c8c0e0', scale: 3 });
champ('bb_registrar', 'Registrar of the Unclaimed', 'undead', 'mon_skeleton', ['shadow_bolt', 'count_off', 'heal_other'], 'Has a form for you. It is nearly filled in.', { tint: '#9080c0', scale: 2.2 });
mega('bb_bulk_bones', 'Bulk Bin of Bones', 'undead', 'boss_heap_of_unclaimed', ['slam', 'stomp', 'drain', 'chain_drag'], 'Take a scoop. It will.', { tint: '#c8c0b0', scale: 3.2, hp: 115000 });
mega('bb_final_rook', 'Rook of the Final Reduction', 'bird', 'mon_crow', ['peck', 'swoop', 'fear_caw', 'shadow_bolt'], 'When it lands, everything is ninety percent off, including you.', { tint: '#40305a', scale: 6 });
guard('bb_guard_halberd', 'Expiry Guard', 'undead', 'mon_skeleton', ['cleave', 'shield_bash', 'harden'], 'Relieved of duty in the year of the wet bread. Not told.', { tint: '#8a78a8', scale: 1.5 });
guard('bb_guard_night', 'Night Crew, Permanent', 'undead', 'mon_night_crew', ['claw', 'count_off'], 'The shift pattern is: this.', { scale: 1.4 });
guard('bb_guard_mourner', 'Keep Mourner', 'spirit', 'mon_wisp', ['shadow_bolt', 'heal_other'], 'Hums the closing-time song.', { tint: '#c0a0ff', scale: 1.8 });
lord('siege_bestby', 'Baroness Bestbefore', 'undead', 'boss_lich', ['shadow_bolt', 'cleave', 'drain', 'fear_caw', 'freeze'], 'She has read your date. She is too polite to say it aloud.', { tint: '#9a78d8', scale: 2.2 });
raider('bb_raid_dead', 'Marching Dead', 'undead', 'mon_ghoul', ['claw', 'gnaw'], 'Slow, but they have the time.', { scale: 1.3 });
raider('bb_raid_pitcher', 'Warband Bone Pitcher', 'undead', 'mon_pantry_skeleton', ['shadow_bolt'], 'Throws its own. Never seems to run out.', { scale: 1.25 });
raider('bb_raid_coffin', 'Ram in a Casket', 'mimic', 'mon_mimic', ['slam', 'headbutt'], 'Six handles, no bearers.', { tint: '#3a2c48', scale: 2, hpMult: 5.5 });

// ---- The Endless Freezer: frost
at = { zone: 'siege_freezer' };
M('ef_frostbite_wolf', 'Frostbite Wolf', 'beast', 'mon_wolf', ['bite', 'howl', 'gnaw'], 'Its bark is worse. Its bite is medically interesting.', { tint: '#b8e0f8', scale: 1.6 });
M('ef_permafrost_boar', 'Permafrost Boar', 'beast', 'mon_boar', ['gore', 'harden'], 'Thaw for forty-eight hours before approaching.', { tint: '#88b0d0', scale: 1.7 });
M('ef_icicle_bat', 'Icicle Bat', 'bird', 'mon_bat', ['bite', 'screech', 'swoop'], 'Hangs there. Then does not.', { tint: '#a0d8ff', scale: 1.9 });
M('ef_aisle_spider', 'Aisle-Long Spider', 'spider', 'mon_glacial_skitterer', ['bite', 'web', 'freeze'], 'You have been walking beside it for some time.', { scale: 1.7 });
M('ef_walk_in_yeti', 'Walk-In Yeti', 'beast', 'mon_freezer_yeti', ['claw', 'stomp', 'roar'], 'It walked in. Nobody saw it walk out.', { scale: 1.15 });
M('ef_frozen_picker', 'Frozen Picker', 'elemental', 'mon_freezer_frostling', ['frostbolt', 'flee'], 'Still holds the list. Item one: warmth.', { scale: 1.4 });
M('ef_counter_lobster', 'Counter Lobster, Freed', 'crustacean', 'mon_w_lobster', ['pinch', 'harden', 'headbutt'], 'The bands came off years ago.', { tint: '#5a90c8', scale: 1.8, water: 'swim' });
M('ef_expedition', 'Expedition Member', 'undead', 'mon_icebound_cultist', ['frostbolt', 'heal_other', 'chain_drag'], 'Would like to report that there is no far end.', { scale: 1.2 });
champ('ef_snowblind', 'Snowblind, the Pale Alpha', 'beast', 'mon_wolf', ['bite', 'howl', 'gore', 'freeze'], 'You will not see it. It has the same problem.', { tint: '#ffffff', scale: 2.8 });
champ('ef_compressor', 'The Compressor', 'construct', 'mon_golem', ['slam', 'stomp', 'harden', 'frostbolt'], 'That hum you stopped hearing an hour ago.', { tint: '#70a8d8', scale: 2.6 });
champ('ef_lady_hoarfrost', 'Lady Hoarfrost', 'spider', 'mon_glacial_skitterer', ['bite', 'web', 'freeze', 'slow_spit'], 'Keeps her guests beautifully.', { scale: 3 });
mega('ef_glacier_grudge', 'The Glacier With a Grudge', 'elemental', 'boss_freezerburn', ['slam', 'frostbolt', 'freeze', 'stomp'], 'Moves a metre a year, except on days like this.', { scale: 3.2, hp: 120000 });
mega('ef_bigger_yeti', 'Bigger Yeti', 'beast', 'mon_freezer_yeti', ['claw', 'stomp', 'cleave', 'enrage'], 'There was a yeti. This is what it was running from.', { scale: 4.2, dmgMult: 1.4 });
guard('ef_guard_ice', 'Coldcut Halberdier', 'undead', 'mon_skeleton', ['cleave', 'shield_bash', 'freeze'], 'Sliced thin. Stacked deep.', { tint: '#90c8f0', scale: 1.5 });
guard('ef_guard_chiller', 'Citadel Chiller', 'elemental', 'mon_frostling', ['frostbolt', 'heal_other'], 'Set to minus eighteen. Set in its ways.', { scale: 1.7 });
guard('ef_guard_door', 'Freezer-Door Warden', 'construct', 'mon_shutter_guard', ['slam', 'shield_bash', 'harden'], 'Please close the door. Please. Close the door.', { tint: '#80b8e8' });
lord('siege_freezer', 'Count Coldcut', 'undead', 'boss_gristle', ['cleave', 'frostbolt', 'freeze', 'stomp'], 'By the slice, by the pound, by the visitor.', { tint: '#88c8f8', scale: 2.4, dmgMult: 0.85 });
raider('ef_raid_yeti', 'Warband Yeti', 'beast', 'mon_yeti', ['claw', 'stomp'], 'Volunteered. It thinks.', { tint: '#c0e0f8', scale: 1.1 });
raider('ef_raid_chillmonger', 'Warband Chillmonger', 'humanoid', 'mon_icebound_cultist', ['frostbolt', 'heal_other'], 'Sells cold to the cold.');
raider('ef_raid_block', 'Marching Ice Block', 'construct', 'mon_golem', ['slam', 'harden'], 'Somebody is in there. Do not wave.', { tint: '#a8e0ff', scale: 1.7, hpMult: 5.5 });

// ---- The Understock. Deeper wings hit harder; every wing's bosses get worse in order.
const deep = (wing, level, hpMult, dmgMult) => { at = { zone: DEPTHS.id, wing }; return { levels: [level, level], hpMult, dmgMult }; };
let D = deep('dock', 25, 7, 1.75);
M('ud_pallet_rat', 'Pallet Rat', 'vermin', 'mon_rat', ['bite', 'gnaw', 'flee'], 'Forklift certified.', { ...D, scale: 2.2 });
M('ud_pallet_truck', 'Feral Pallet Truck', 'construct', 'mon_feral_cart', ['gore', 'headbutt'], 'Beeps when reversing. It is never reversing.', { ...D, scale: 1.6 });
M('ud_undeclared', 'Undeclared Contents', 'mimic', 'mon_mimic', ['bite', 'slam', 'ambush'], 'This way up, it says, on every side.', { ...D, scale: 1.6 });
M('ud_night_loader', 'Night Loader', 'undead', 'mon_night_crew', ['claw', 'chain_drag'], 'Clocked in. That was the last anyone heard.', { ...D, scale: 1.3 });
M('ud_tape_spider', 'Packing-Tape Spider', 'spider', 'mon_spider', ['bite', 'web', 'slow_spit'], 'You hear the screech of the roll first.', { ...D, tint: '#c8a060', scale: 1.7 });
champ('ud_bay_foreman', 'Foreman of Bay Zero', 'humanoid', 'mon_vane_enforcer', ['cleave', 'chain_drag', 'shield_bash'], 'There is no Bay Zero on the plan.', { ...D, hpMult: 5, levels: [26, 26] });
boss(1, 'ud_boss_load', 'The Load That Shifted', 'construct', 'boss_pallet_colossus', ['slam', 'stomp', 'harden'], 'Contents may have settled. They have not settled for this.', { hp: 90000, scale: 1.8 });
boss(2, 'ud_boss_inward', 'Goods Inward', 'mimic', 'mon_mimic', ['bite', 'slam', 'chain_drag', 'stomp'], 'Sign here. Here. And here. It eats the pen, then the arm.', { hp: 130000, dmgMult: 1.3, tint: '#7a5028', scale: 4.5 });

D = deep('sun', 26, 7.5, 1.8);
M('ud_strip_moth', 'Strip-Light Moth', 'insect', 'mon_wasp', ['sting', 'lullaby'], 'Found the light. Is not impressed.', { ...D, tint: '#fff0b0', scale: 1.9 });
M('ud_chorister', 'Hold-Music Chorister', 'spirit', 'mon_wisp', ['firebolt', 'heal_other'], 'Your prayer is important to us.', { ...D, tint: '#ffe890', scale: 1.7 });
M('ud_upper_fleece', 'Fleece of the Upper Shelf', 'beast', 'mon_sheep', ['headbutt', 'gore', 'stomp'], 'Not for sale. Not for petting.', { ...D, tint: '#ffd860', scale: 1.9 });
M('ud_skylight_drake', 'Skylight Drake', 'dragonkin', 'mon_drake', ['claw', 'fire_breath', 'swoop'], 'Sleeps in the one warm patch on the floor.', { ...D, tint: '#ffc830', scale: 1.4 });
M('ud_light_usher', 'Usher of the Light', 'construct', 'mon_clearance_mannequin', ['slam', 'count_off'], 'This way, please. Mind the end.', { ...D, tint: '#fff8e0', scale: 1.4 });
champ('ud_neon_seraph', 'Neon Seraph', 'spirit', 'mon_umbrella', ['firebolt', 'screech', 'heal_other'], 'Be not afraid. It is only the ballast failing.', { ...D, hpMult: 5.5, levels: [27, 27], tint: '#fff0a0', scale: 2.8 });
boss(1, 'ud_boss_noon', 'Perpetual Noon', 'elemental', 'boss_kindling_foreman', ['slam', 'fire_breath', 'firebolt', 'stomp'], 'No shadows in here. It took them.', { hp: 140000, dmgMult: 1.35, tint: '#ffe060', scale: 2 });
boss(2, 'ud_boss_tannoy', 'The Heavenly Tannoy', 'spirit', 'boss_puffball_choir', ['screech', 'firebolt', 'lullaby', 'count_off'], 'A staff announcement, from slightly too high up.', { hp: 170000, dmgMult: 1.4, tint: '#fff4c0', scale: 2.4 });
boss(3, 'ud_boss_fluorescent', 'Saint Fluorescent', 'construct', 'boss_shelf_sentinel', ['cleave', 'fire_breath', 'headbutt', 'stomp', 'enrage'], 'Flickers. In between flickers it is closer.', { hp: 210000, dmgMult: 1.5, tint: '#fff080', scale: 2.4 });

D = deep('fungal', 26, 7.5, 1.8);
M('ud_damp_sporeling', 'Damp-Patch Sporeling', 'fungal', 'mon_deep_sporeling', ['slam', 'spore_puff'], 'Was a stain. Applied itself.', { ...D, scale: 1.6 });
M('ud_mould_hulk', 'Black-Mould Hulk', 'fungal', 'mon_spore_hulk', ['slam', 'spore_cloud', 'stomp'], 'The landlord says it is condensation.', { ...D, tint: '#3a4438', scale: 1.5 });
M('ud_exit_bat', 'Exit-Sign Bat', 'bird', 'mon_deep_glowbat', ['bite', 'screech', 'swoop'], 'Glows green. Leads nowhere.', { ...D, scale: 1.8 });
M('ud_loose_morel', 'Loose Morel', 'fungal', 'mon_morel_stalker', ['claw', 'ambush', 'spore_puff'], 'Every one of its morels is loose.', { ...D, scale: 1.4 });
M('ud_sump_frog', 'Sump Frog', 'beast', 'mon_w_frog', ['slam', 'slow_spit', 'poison_spit'], 'Lick at own risk.', { ...D, tint: '#7a9a30', scale: 2, water: 'swim' });
champ('ud_wet_matron', 'Matron of the Wet Floor', 'fungal', 'mon_sporeling', ['slam', 'spore_cloud', 'root_vine'], 'The sign is hers. She put it there after.', { ...D, hpMult: 5.5, levels: [27, 27], tint: '#90c890', scale: 2.8 });
boss(1, 'ud_boss_drain', 'What the Drain Kept', 'ooze', 'boss_sister_slush', ['slam', 'slow_spit', 'poison_spit'], 'Hair, mostly. Then more.', { hp: 140000, dmgMult: 1.35, tint: '#6a8a40', scale: 2.2 });
boss(2, 'ud_boss_swine', 'The Swine Who Found It', 'beast', 'mon_boar', ['gore', 'spore_cloud', 'stomp', 'enrage'], 'It went looking for truffles. The truffles have it now.', { hp: 170000, dmgMult: 1.45, tint: '#5a6a4a', scale: 4 });
boss(3, 'ud_boss_underfloor', 'Grandmother Underfloor', 'fungal', 'boss_mother_mycel', ['slam', 'spore_cloud', 'root_vine', 'lullaby', 'drain'], 'The carpet, the walls, the smell: all of it is her, and she is so pleased you came.', { hp: 220000, dmgMult: 1.5, tint: '#b8d0a0', scale: 2.4 });

D = deep('astral', 27, 8.5, 1.9);
M('ud_star_hound', 'Hound of the Lesser Dipper', 'beast', 'mon_marrow_hound', ['bite', 'howl', 'shadow_bolt'], 'Fetches things you have not thrown yet.', { ...D, tint: '#6a70ff', scale: 1.6 });
M('ud_nebula_eel', 'Nebula Eel', 'beast', 'mon_eel', ['bite', 'drain'], 'Swims in the gaps between the shelves, which is to say, all of it.', { ...D, tint: '#8a40e0', scale: 2, water: 'swim' });
M('ud_horoscope', 'Walking Horoscope', 'spirit', 'mon_wisp', ['shadow_bolt', 'fear_caw'], 'Today is a bad day for travel, money and legs.', { ...D, tint: '#80a0ff', scale: 1.8 });
M('ud_orb_spider', 'Orb-Weaver, Actual Orbs', 'spider', 'mon_spider', ['bite', 'web', 'shadow_bolt'], 'The web has a small moon in it.', { ...D, tint: '#4048b0', scale: 2 });
M('ud_lost_satellite', 'Lost Satellite', 'construct', 'mon_clockwork', ['slam', 'headbutt', 'harden'], 'Still transmitting. Nobody has had the heart.', { ...D, tint: '#a0a8d0', scale: 2 });
M('ud_elsewhere_shopper', 'Shopper From Elsewhere', 'shrunken', 'mon_shadow_shopper', ['claw', 'shrink', 'count_off'], 'Asks if you have this in a different dimension.', { ...D, scale: 1.4 });
champ('ud_thirteenth_sign', 'The Thirteenth Sign', 'crustacean', 'mon_crab', ['pinch', 'harden', 'stomp', 'shadow_bolt'], 'Compatible with nobody.', { ...D, hpMult: 6, levels: [28, 28], tint: '#7060ff', scale: 3 });
champ('ud_comet_raven', 'Comet Raven', 'bird', 'mon_crow', ['peck', 'swoop', 'shadow_bolt'], 'Comes back every seventy-six years. It is early.', { ...D, hpMult: 5.5, levels: [28, 28], tint: '#a0c0ff', scale: 2.8 });
boss(1, 'ud_boss_astrologer', 'The Sign Reader', 'humanoid', 'customer_disguised', ['shadow_bolt', 'count_off', 'lullaby', 'heal_other'], 'Foresaw this. Came to work anyway.', { hp: 180000, dmgMult: 1.45, tint: '#7a80ff', scale: 3, levels: [27, 27] });
boss(2, 'ud_boss_eclipse', 'Total Eclipse of the Aisle', 'spirit', 'mon_lost_umbrella', ['shadow_bolt', 'drain', 'screech', 'fear_caw'], 'It opened indoors. All the bad luck went one way.', { hp: 230000, dmgMult: 1.55, tint: '#181830', scale: 5, levels: [28, 28] });
boss(3, 'ud_boss_gap', 'The Hungry Gap Between Shelves', 'elemental', 'boss_odd_sock', ['bite', 'shadow_bolt', 'chain_drag', 'drain', 'stomp'], 'Where the other socks went. Where everything went.', { hp: 280000, dmgMult: 1.6, tint: '#5030c0', scale: 2.8, levels: [28, 28] });

D = deep('bone', 27, 8.5, 1.9);
M('ud_index_bones', 'Card-Index Skeleton', 'undead', 'mon_skeleton', ['cleave', 'shield_bash'], 'Filed under B.', { ...D, scale: 1.5 });
M('ud_returned_ghoul', 'Returned Without Receipt', 'undead', 'mon_ghoul', ['claw', 'gnaw', 'burst'], 'They would not take it back. It came back by itself.', { ...D, scale: 1.5 });
M('ud_archive_hound', 'Archive Hound', 'undead', 'mon_marrow_hound', ['bite', 'gnaw', 'howl'], 'Buried a bone here. All of these, in fact.', { ...D, scale: 1.6 });
M('ud_rib_spider', 'Ribcage Spider', 'spider', 'mon_spider', ['bite', 'web', 'gnaw'], 'Moved in when the heart moved out.', { ...D, tint: '#e8e0c8', scale: 1.9 });
M('ud_overdue_bat', 'Overdue Bat', 'bird', 'mon_bat', ['bite', 'screech', 'drain'], 'Collects fines.', { ...D, tint: '#d0c8b0', scale: 2 });
M('ud_suitcase', 'Suitcase of Someone', 'mimic', 'mon_suitcase', ['bite', 'slam', 'ambush'], 'Packed in a hurry. Packed thoroughly.', { ...D, scale: 1.7 });
champ('ud_librarian', 'The Quiet Librarian', 'spirit', 'mon_forgotten_coat', ['shadow_bolt', 'lullaby', 'drain'], 'Shh.', { ...D, hpMult: 6, levels: [28, 28], tint: '#d8d0e8', scale: 2.4 });
champ('ud_sir_femur', 'Sir Femur of the Bottom Drawer', 'undead', 'mon_pantry_skeleton', ['cleave', 'shield_bash', 'harden', 'enrage'], 'Knighted with his own leg.', { ...D, hpMult: 6, levels: [28, 28], scale: 2.2 });
boss(1, 'ud_boss_refused', 'The Refund Refused', 'undead', 'boss_lost_and_found', ['slam', 'chain_drag', 'drain', 'stomp'], 'Everything ever returned here, and it wants exchanging.', { hp: 180000, dmgMult: 1.45, scale: 2, levels: [27, 27] });
boss(2, 'ud_boss_calcium', 'Calcium, Lord of Strong Bones', 'undead', 'mon_skeleton', ['cleave', 'stomp', 'shield_bash', 'headbutt'], 'Drank his milk.', { hp: 230000, dmgMult: 1.55, tint: '#ffffff', scale: 5, levels: [28, 28] });
boss(3, 'ud_boss_returns', 'The Keeper of Returns', 'undead', 'boss_lich', ['shadow_bolt', 'drain', 'freeze', 'fear_caw', 'cleave'], 'Thirty days, unopened, with proof of purchase. You have been opened.', { hp: 280000, dmgMult: 1.6, tint: '#e0d8b8', scale: 2.8, levels: [28, 28] });

D = deep('office', 28, 10, 2);
M('uo_middle_manager', 'Middle Manager, Middle Missing', 'shrunken', 'mon_repossessor', ['claw', 'shrink', 'count_off'], 'Reports upward. Bites sideways.', { ...D, scale: 1.5 });
M('uo_badge_inspector', 'Badge Inspector', 'humanoid', 'mon_vane_enforcer', ['cleave', 'shield_bash', 'net_throw'], 'Your lanyard, please. All of them.', { ...D, tint: '#1c2030', scale: 1.5 });
M('uo_shredder', 'The Shredder on Four', 'construct', 'mon_clockwork', ['bite', 'gnaw', 'harden'], 'Cross-cut.', { ...D, tint: '#303038', scale: 2.2 });
M('uo_exit_interview', 'Exit Interview', 'spirit', 'mon_wisp', ['shadow_bolt', 'lullaby', 'heal_other'], 'Where do you see yourself in five minutes?', { ...D, tint: '#ff4060', scale: 1.9 });
M('uo_accounts_spider', 'Web of Accounts', 'spider', 'mon_spider', ['bite', 'web', 'markdown'], 'Everything connects back to it.', { ...D, tint: '#202028', scale: 2.2 });
M('uo_vested_hound', 'Guard Dog With Shares', 'beast', 'mon_ember_hound', ['bite', 'howl', 'gore'], 'Fully vested.', { ...D, tint: '#d0a030', scale: 1.8 });
champ('uo_external_auditor', 'External Auditor', 'undead', 'mon_night_crew', ['shadow_bolt', 'count_off', 'markdown'], 'Found a discrepancy. It is breathing.', { ...D, hpMult: 7, levels: [29, 29], scale: 2.3 });
champ('uo_lift', 'The Lift That Only Goes Down', 'construct', 'mon_shutter_guard', ['slam', 'stomp', 'harden', 'headbutt'], 'Doors closing.', { ...D, hpMult: 7, levels: [29, 29], scale: 2.6 });
boss(1, 'uo_boss_liquidation', 'Vice President of Everything Must Go', 'construct', 'boss_liquidator', ['slam', 'stomp', 'markdown', 'chain_drag', 'enrage'], 'Has one idea. It is a good one, from where he stands.', { hp: 380000, dmgMult: 1.6, scale: 2.2, levels: [29, 29] });
boss(2, 'uo_boss_losses', 'Director of Acceptable Losses', 'humanoid', 'boss_loss_leader', ['shadow_bolt', 'cleave', 'shrink', 'markdown', 'count_off'], 'You are in the forecast.', { hp: 460000, dmgMult: 1.65, scale: 2.6, levels: [29, 29] });
boss(3, 'uo_boss_board', 'The Board, All Twelve of Them', 'undead', 'boss_doorbuster', ['slam', 'stomp', 'drain', 'chain_drag', 'fear_caw'], 'One body. A quorum is present.', { hp: 560000, dmgMult: 1.7, tint: '#3a2a40', scale: 2.8, levels: [30, 30] });
boss(4, 'uo_end_founder', 'The Founder, Who Never Closed', 'shrunken', 'boss_shelf_sentinel', ['cleave', 'shadow_bolt', 'fire_breath', 'chain_drag', 'count_off', 'shrink', 'enrage'],
  'He opened one shop and swore it would never shut. Everything under every shop is the promise being kept. He looks up from the desk. He asks if you have a loyalty card.',
  { endBoss: true, hp: 1100000, dmgMult: 1.7, tint: '#ffb020', scale: 4.5, aggro: 18, levels: [30, 30] });

// Models without a swim animation walk round the water (tools/swim-clips.test.mjs has them all).
const DRY = ['boss_gristle', 'boss_heap_of_unclaimed', 'boss_lich', 'boss_root_king', 'mon_feral_cart', 'mon_freezer_yeti', 'mon_glacial_skitterer', 'mon_hollow_tater', 'mon_icebound_cultist', 'mon_marrow_hound', 'mon_night_crew', 'mon_pantry_ghoul', 'mon_pantry_skeleton', 'mon_spore_hulk', 'mon_sproutling_guard', 'mon_spud_brute', 'old_spudsworth'];
for (const m of SIEGE_MONSTERS) if (DRY.includes(m.model)) m.water = 'avoid';
