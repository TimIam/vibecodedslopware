// Aisle of the Damned: what lives in the rivers and lakes (docs/SWIMMING.md). The same form as js/world.js M(...), which
// takes the list in; every zone in ZONE_WATER (js/water.js) has two kinds, or one where it only has a small river. All of
// them are water: 'fish': js/zone.js puts them in the deep, js/fight.js sends them home when you climb out. Their six models
// are tools/art/mon_water.py. No quest asks for one. skin: null, so no zone's hides change.
//
// WATER_RARES: zone -> [def, name], one named catch in every few zones, up at times like any rare (js/zone.js out.rares).
const PIKE = { model: 'mon_w_pike', family: 'beast', voice: 'ooze' }, SNAPPER = { model: 'mon_w_snapper', family: 'beast' }, JELLY = { model: 'mon_w_bagjelly', family: 'ooze' },
  LOBSTER = { model: 'mon_w_lobster', family: 'crustacean' }, FROG = { model: 'mon_w_frog', family: 'beast', voice: 'ooze' }, EEL = { model: 'mon_w_eel', family: 'beast', voice: 'ooze' };

export const WATER_MONSTERS = [];
const W = (id, name, body, zone, levels, abilities, goods, text, opts = {}) =>
  WATER_MONSTERS.push({ id, name, zone, levels, rank: 'normal', abilities, goods, text, water: 'fish', skin: null, ...body, ...opts });

// Breadbasket Vale
W('slip_hazard', 'Slip Hazard', FROG, 'furrowfield', [1, 3], ['slam'], ['slime_jelly'], 'The sign went in first. The frog moved in under it.', { scale: 0.8 });
W('reduced_pike', 'Reduced Pike', PIKE, 'furrowfield', [3, 5], ['bite'], ['kelp_crisps', 'sea_salt'], 'Yellow sticker, best before Tuesday. It disagrees.', { scale: 0.85 });
W('basket_snapper', 'Basket Snapper', SNAPPER, 'millbrook_downs', [4, 7], ['bite', 'harden'], ['flour_sacks', 'honeycomb'], 'Ten items or fewer. One of them is your thumb.');
W('millrace_eel', 'Millrace Eel', EEL, 'millbrook_downs', [6, 9], ['bite', 'drain'], ['kelp_crisps', 'clockwork_springs'], 'It ate the belt off the old mill till and has been open ever since.', { scale: 0.9 });
W('stubble_pike', 'Stubble Pike', PIKE, 'scarecrow_ridge', [8, 11], ['bite', 'gnaw'], ['sea_salt', 'kelp_crisps'], 'Lies in the reeds like a cut stalk. Count the teeth.', { tint: '#d08a20' });
// Sporewood
W('lost_carrier', 'Lost Carrier', JELLY, 'gillshade_glen', [1, 3], ['sting'], ['slime_jelly'], 'In a glen where nothing rots, it feels at home.', { scale: 0.8, tint: '#c8e890' });
W('caution_toad', 'Caution Toad', FROG, 'gillshade_glen', [2, 5], ['slam'], ['mushroom_caps', 'slime_jelly'], 'Caution: toad.', { scale: 0.9, tint: '#9a5a30' });
W('half_done_crayfish', 'Half-Done Crayfish', LOBSTER, 'puffcap_thicket', [4, 7], ['pinch'], ['spore_flour', 'sea_salt'], 'Raw on one side, cooked on the other. The cook has not been found.', { scale: 0.85, tint: '#5a8a30' });
W('puffbrook_conveyor', 'Puffbrook Conveyor', EEL, 'puffcap_thicket', [6, 9], ['bite', 'tail_sweep'], ['mushroom_caps', 'gear_grease'], 'It only goes one way, and you are on it.', { tint: '#6a8a3a' });
W('bog_basket', 'Bog Basket', SNAPPER, 'mycelmere_bog', [8, 10], ['bite', 'harden'], ['mushroom_caps', 'spore_flour'], 'Somebody put it down for a second. In a bog.', { tint: '#4a8a2a' });
W('mycelmere_gulper', 'Mycelmere Gulper', FROG, 'mycelmere_bog', [9, 12], ['slam', 'slow_spit'], ['slime_jelly', 'mushroom_caps'], 'Swallows first and checks the ingredients later.', { scale: 1.15, tint: '#7a4a9a' });
// Cogspire
W('rivet_crayfish', 'Rivet Crayfish', LOBSTER, 'tinker_terraces', [1, 3], ['pinch'], ['clockwork_springs', 'gear_grease'], 'Holds two plates together until somebody finds a rivet.', { scale: 0.7, tint: '#8a6a4a' });
W('bag_in_the_works', 'Bag in the Works', JELLY, 'tinker_terraces', [2, 5], ['sting'], ['gear_grease', 'slime_jelly'], 'It blocks the intake of the Inventory Engine twice a week.', { scale: 0.9, tint: '#e0b070' });
W('slagwater_short', 'Slagwater Short', EEL, 'slagstep_pass', [4, 8], ['bite', 'headbutt'], ['gear_grease', 'clockwork_springs'], 'As in circuit. It is quite long.', { tint: '#7a4438' });
W('shaft_drifter', 'Shaft Drifter', JELLY, 'whistling_shafts', [8, 11], ['sting', 'slow_spit'], ['slime_jelly', 'gear_grease'], 'The miners carried their lunch in it. Now it carries the miners.', { tint: '#8090b0' });
W('repossessed_lobster', 'Repossessed Lobster', LOBSTER, 'foothill_lots', [16, 20], ['pinch', 'cleave'], ['sea_salt', 'ice_cubes'], 'Vane Consolidated took the tank. The lobster was still in it.', { scale: 1.15, tint: '#5a5a68' });
// Rootlands
W('wallow_snapper', 'Wallow Snapper', SNAPPER, 'tuskgrass_plains', [1, 3], ['bite'], ['thorn_jerky'], 'Tusklings wash here. Quickly.', { scale: 0.75, tint: '#d08a30' });
W('tallgrass_pike', 'Tallgrass Pike', PIKE, 'tuskgrass_plains', [3, 5], ['bite'], ['thorn_jerky', 'sea_salt'], 'Hunts along the bank and knows what you paid for your boots.', { scale: 0.85, tint: '#a8a040' });
W('barrow_bellower', 'Barrow Bellower', FROG, 'truffle_barrows', [4, 7], ['slam'], ['truffles', 'slime_jelly'], 'The dead asked for quiet. Nobody told the frog.', { tint: '#b0a040' });
W('graveside_buffet', 'Graveside Buffet', LOBSTER, 'truffle_barrows', [6, 9], ['pinch', 'harden'], ['bone_meal', 'sea_salt'], 'With lemon. The mourners never got to it.', { tint: '#6a3a7a' });
W('redwater_snapper', 'Redwater Snapper', SNAPPER, 'thornback_mesa', [8, 12], ['bite', 'enrage'], ['thorn_jerky', 'sea_salt'], 'Carries its own basket and does not want a hand with it.', { tint: '#a04a28' });
// Lanternmere
W('paper_lantern_jelly', 'Paper-Lantern Jelly', JELLY, 'dewdrop_isle', [1, 3], ['sting'], ['lantern_oil', 'slime_jelly'], 'Lights out, says the island. Not this one.', { scale: 0.8, tint: '#ffd070' });
W('two_for_one_lobster', 'Two-for-One Lobster', LOBSTER, 'dewdrop_isle', [3, 5], ['pinch'], ['sea_salt', 'kelp_crisps'], 'One raw, one cooked, one claw each.', { scale: 0.85 });
W('silver_scanner', 'Silver Scanner', PIKE, 'moonpetal_isle', [4, 7], ['bite'], ['kelp_crisps', 'glow_nectar'], 'It goes beep in the dark. That was your price.', { tint: '#8aa0c0' });
W('moonlit_carrier', 'Moonlit Carrier', JELLY, 'moonpetal_isle', [6, 9], ['sting', 'lullaby'], ['glow_nectar', 'slime_jelly'], 'Came off a wreck full of duty-free. Sings the jingle.', { tint: '#c0a0e8' });
W('reef_thermidor', 'Reef Thermidor', LOBSTER, 'tidewick_reef', [8, 10], ['pinch', 'cleave'], ['sea_salt', 'kelp_crisps'], 'Served on the half shell. The shell objects.', { tint: '#1a7a8a' });
W('reef_extension_lead', 'Reef Extension Lead', EEL, 'tidewick_reef', [9, 12], ['bite', 'headbutt'], ['kelp_crisps', 'lantern_oil'], 'Do not plug anything into it. It has tried.', { scale: 1.1, tint: '#3a7a80' });
// The Middling Wood
W('old_path_croaker', 'Old Path Croaker', FROG, 'middling_wood', [4, 7], ['slam'], ['woodland_honey', 'slime_jelly'], 'Older than the path. The sign is newer.');
W('unclaimed_snapper', 'Unclaimed Snapper', SNAPPER, 'middling_wood', [6, 9], ['bite', 'harden'], ['woodland_honey', 'contraband_candy'], 'Every shopper in the Wood has lost a basket. This is where they go.', { tint: '#2a6ac0' });
// The Shrinking Marches
W('unscannable_pike', 'Unscannable Pike', PIKE, 'greying_fields', [10, 12], ['bite', 'gnaw'], ['grey_lint', 'sea_salt'], 'Its bars have faded, so it cannot be sold. It has time now.', { tint: '#a0a0a0' });
W('greyed_out_bag', 'Greyed-Out Bag', JELLY, 'greying_fields', [11, 14], ['sting', 'drain'], ['grey_lint', 'slime_jelly'], 'This option is not available.', { tint: '#808088' });
W('exact_change_eel', 'Exact Change Eel', EEL, 'the_tollroad', [11, 13], ['bite', 'pickpocket'], ['mire_eels'], 'The toll under the bridge. It gives none.', { tint: '#c09a30' });
W('express_lane_snapper', 'Express Lane Snapper', SNAPPER, 'the_tollroad', [12, 15], ['bite', 'gore'], ['contraband_candy', 'sea_salt'], 'You would not think so to look at it.', { tint: '#e8b020' });
W('brine_haggler', 'Brine Haggler', LOBSTER, 'haggler_flats', [12, 16], ['pinch', 'harden'], ['sea_salt', 'kelp_crisps'], 'Asks for the arm. Will settle for the hand.', { tint: '#3a8a6a' });
W('five_cent_jelly', 'Five-Cent Jelly', JELLY, 'haggler_flats', [12, 16], ['sting', 'slow_spit'], ['slime_jelly', 'sea_salt'], 'They used to be free. They used to be calmer.', { scale: 1.1, tint: '#f0a0a0' });
W('cider_croaker', 'Cider Croaker', FROG, 'wilted_orchard', [13, 15], ['slam', 'slow_spit'], ['orchard_cider'], 'Fell in the vat, drank its way out, came back.', { scale: 1.1, tint: '#c87028' });
W('press_house_eel', 'Press-House Eel', EEL, 'wilted_orchard', [14, 17], ['bite', 'drain'], ['orchard_cider', 'mire_eels'], 'Went down the drain of the old press. The press went after it.', { tint: '#8a5a80' });
// The Cold Chain
W('flash_frozen_pike', 'Flash-Frozen Pike', PIKE, 'rimefrost_hollows', [15, 17], ['bite', 'freeze'], ['ice_cubes'], 'Thaw fully before use. Too late.', { scale: 1.1, tint: '#70b8d8' });
W('cold_counter_lobster', 'Cold Counter Lobster', LOBSTER, 'rimefrost_hollows', [16, 19], ['pinch', 'harden'], ['ice_cubes', 'sea_salt'], 'Left the crushed ice for a colder job.', { scale: 1.1, tint: '#8ac0e0' });
W('frostbitten_basket', 'Frostbitten Basket', SNAPPER, 'icebox_steppe', [17, 19], ['bite', 'frostbolt'], ['ice_cubes', 'frost_cream'], 'The basket froze to the turtle, or the other way about.', { scale: 1.1, tint: '#50a8d8' });
W('compressor_eel', 'Compressor Eel', EEL, 'icebox_steppe', [18, 21], ['bite', 'headbutt'], ['frost_cream', 'mire_eels'], 'That humming all night was not the fridge.', { scale: 1.15, tint: '#5a80b0' });
W('freezer_bag', 'Freezer Bag', JELLY, 'coldstore_peaks', [20, 22], ['sting', 'freeze'], ['ice_cubes', 'frost_cream'], 'Write the date on it. It would rather write yours.', { scale: 1.2, tint: '#80d0f0' });
W('best_before_pike', 'Best-Before Pike', PIKE, 'coldstore_peaks', [21, 24], ['bite', 'gnaw', 'enrage'], ['ice_cubes', 'mire_eels'], 'Three hundred years past it, and never fitter.', { scale: 1.2, tint: '#7068a8' });
// The Clearance and the Last Aisle
W('cistern_crier', 'Cistern Crier', FROG, 'dustmarket_ruins', [15, 19], ['slam', 'screech'], ['dust_fluff', 'slime_jelly'], 'Still calls out the offers of a market that shut an age ago.', { scale: 1.1, tint: '#c0a878' });
W('checkout_ancient', 'Checkout Ancient', SNAPPER, 'dustmarket_ruins', [15, 19], ['bite', 'harden'], ['dust_fluff', 'mimic_teeth'], 'First in the queue. It has been first since the market fell.', { scale: 1.2, tint: '#907860' });
W('final_reduction', 'Final Reduction', PIKE, 'markdown_mire', [17, 19], ['bite', 'markdown'], ['mire_eels'], 'Stickers on stickers. Under them, a pike.', { scale: 1.1, tint: '#c04030' });
W('clearance_croaker', 'Clearance Croaker', FROG, 'markdown_mire', [18, 21], ['slam', 'slow_spit'], ['mire_eels', 'slime_jelly'], 'Everything must go. It means you.', { scale: 1.2, tint: '#386858' });
W('last_in_line', 'Last in Line', EEL, 'vanishing_quarter', [21, 25], ['bite', 'drain', 'shrink'], ['vanishing_crumbs', 'mire_eels'], 'Nobody has ever seen the end of it.', { scale: 1.25, tint: '#6a50a0' });

export const WATER_RARES = {
  moonpetal_isle: ['moonlit_carrier', 'The Bag for Life'],
  middling_wood: ['unclaimed_snapper', 'Basket Case'],
  mycelmere_bog: ['mycelmere_gulper', 'Old Caution'],
  tidewick_reef: ['reef_thermidor', 'Sir Thermidor the Half-Done'],
  the_tollroad: ['exact_change_eel', 'The Next Customer'],
  icebox_steppe: ['compressor_eel', 'The Power Bill'],
  coldstore_peaks: ['best_before_pike', 'Best Before the Flood'],
  markdown_mire: ['final_reduction', 'Everything Must Go'],
};
