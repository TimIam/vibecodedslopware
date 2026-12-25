-- Aisle of the Damned: Fishing and Cooking, two secondary professions (Tim, 2026-12-21: "add fishing and cooking
-- professions", with XP for the work and buy/craft/sell for profit). The rules are js/items.js "Fishing and Cooking".
--
-- 1. professions and learn_profession take fishing and cooking. Both are secondary: skill 0..300, any number at once.
-- 2. The things: 25 fish (source 'fishing', use fish_<class>), 3 pantry goods suppliers sell through buy_supplies
--    (source 'vendor', use 'pantry'), 30 dishes (kind consumable, use 'dish', effect 'meal') with their own fair price,
--    7 cooking Trade Order crates (use 'trade') and the 37 cooking recipes (output_kind 'dish' or 'trade').
-- 3. A dish has no quality and one level, so every row of it is alike and it stacks like a material: give_stack makes
--    it with its recipe's level and its own potency, fair_value prices it at its item_defs.fair. An alchemist's
--    potion has a quality, and give_stack never tops up a row that has one.
-- 4. catch_fish: the server rolls the catch (items.js fishOdds), one per fish_cast_secs. claim_loot refuses fish by
--    name (dishes it already refused: it takes no consumables), so fish come from catch_fish and dishes from
--    craft_item only.
-- 5. craft_item takes cooking recipes: no quality roll, the gathering skill-up, the 300 cap. Cooking's Trade Orders
--    share the crafter's one trade_clock, so a second profession fills no more orders an hour.
-- 6. use_consumable needed no change: it reads its rules from config consumable_use, which gains 'meal' (one meal per
--    10 s). Eating out of combat, the healing and Well Fed are the client's, as with every other consumable.
--
-- What catch_fish does not check: that the character stands by water. On PvE servers the only position there is is the
-- client's own word in a heartbeat up to 30 s old, so a check would refuse honest players who just walked up and stop
-- no cheater; aotd.terrain knows rivers and lakes (low) but not the ponds, bays and the town's water people also fish
-- in. The tier is held to the angler's skill and level instead, as pick_mushroom and claim_loot hold theirs.
--
-- The data block is js/items.js, written by tools/gen-fishing-cooking.mjs; tools/backend-fishing.mjs checks it all on
-- PGlite. Replaced functions are the newest definitions with the change named above each; they keep their grants.
-- Safe to run again.

-- ---- 1. the professions ---------------------------------------------------------------------------------------
alter table aotd.professions drop constraint if exists professions_prof_check;
alter table aotd.professions add constraint professions_prof_check check (prof in ('armorsmith', 'weaponsmith', 'tailor', 'leatherworker',
  'alchemist', 'jeweler', 'luthier', 'herbalism', 'mining', 'skinning', 'salvaging', 'mycology', 'fishing', 'cooking'));

-- as in 20261221130000_aotd_mycology.sql, plus the two
create or replace function aotd.learn_profession(p_character uuid, p_prof text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true);
begin
  if p_prof in ('armorsmith', 'weaponsmith', 'tailor', 'leatherworker', 'alchemist', 'jeweler', 'luthier') then
    delete from aotd.professions where character_id = v_c.id and is_primary and prof <> p_prof;
  elsif p_prof not in ('herbalism', 'mining', 'skinning', 'salvaging', 'mycology', 'fishing', 'cooking') then
    raise exception 'unknown profession' using errcode = 'PT400';
  end if;
  insert into aotd.professions (character_id, prof) values (v_c.id, p_prof) on conflict do nothing;
  return jsonb_build_object('professions', (select jsonb_agg(jsonb_build_object('prof', prof, 'primary', is_primary, 'skill', skill))
                                              from aotd.professions where character_id = v_c.id));
end;
$$;

-- ---- 2. the things and the recipes ------------------------------------------------------------------------------
alter table aotd.recipes drop constraint if exists recipes_output_kind_check;
alter table aotd.recipes add constraint recipes_output_kind_check check (output_kind in ('gear', 'consumable', 'trade', 'dish'));

-- BEGIN GENERATED FISHING AND COOKING
insert into aotd.item_defs (id, name, kind, fair, tier, source, use, effect, stat, potency_base, potency_per, max_qty) values
  ('cooking_salt', 'Cooking Salt', 'material', 1, 0, 'vendor', 'pantry', null, null, null, null, 10),
  ('cooking_oil', 'Cooking Oil', 'material', 2, 0, 'vendor', 'pantry', null, null, null, null, 10),
  ('flour', 'Sack of Flour', 'material', 1, 0, 'vendor', 'pantry', null, null, null, null, 10),
  ('trade_cooking_1', 'Crate of Flimsy Boxed Lunches', 'material', 6, 1, 'craft', 'trade', null, null, null, null, 10),
  ('trade_cooking_4', 'Crate of Plain Boxed Lunches', 'material', 6, 1, 'craft', 'trade', null, null, null, null, 10),
  ('trade_cooking_7', 'Crate of Sturdy Boxed Lunches', 'material', 12, 2, 'craft', 'trade', null, null, null, null, 10),
  ('trade_cooking_10', 'Crate of Decent Boxed Lunches', 'material', 13, 2, 'craft', 'trade', null, null, null, null, 10),
  ('trade_cooking_13', 'Crate of Fine Boxed Lunches', 'material', 21, 3, 'craft', 'trade', null, null, null, null, 10),
  ('trade_cooking_16', 'Crate of Choice Boxed Lunches', 'material', 34, 4, 'craft', 'trade', null, null, null, null, 10),
  ('trade_cooking_19', 'Crate of Superior Boxed Lunches', 'material', 34, 4, 'craft', 'trade', null, null, null, null, 10),
  ('fish_soggy_flip_flop', 'Soggy Flip-Flop', 'material', 1, 1, 'fishing', 'fish_junk', null, null, null, null, 10),
  ('fish_drainpipe_minnow', 'Drainpipe Minnow', 'material', 3, 1, 'fishing', 'fish_river', null, null, null, null, 10),
  ('fish_cellar_carp', 'Cellar Carp', 'material', 3, 1, 'fishing', 'fish_lake', null, null, null, null, 10),
  ('fish_coupon_trout', 'Coupon Trout', 'material', 8, 1, 'fishing', 'fish_prize', null, null, null, null, 10),
  ('fish_golden_guppy', 'Golden Guppy', 'material', 24, 1, 'fishing', 'fish_trophy', null, null, null, null, 10),
  ('fish_waterlogged_receipt', 'Waterlogged Receipt', 'material', 1, 2, 'fishing', 'fish_junk', null, null, null, null, 10),
  ('fish_mossback_perch', 'Mossback Perch', 'material', 6, 2, 'fishing', 'fish_river', null, null, null, null, 10),
  ('fish_sporefin_bream', 'Sporefin Bream', 'material', 6, 2, 'fishing', 'fish_lake', null, null, null, null, 10),
  ('fish_bargain_bass', 'Bargain Bass', 'material', 15, 2, 'fishing', 'fish_prize', null, null, null, null, 10),
  ('fish_blue_ribbon_bluegill', 'Blue-Ribbon Bluegill', 'material', 48, 2, 'fishing', 'fish_trophy', null, null, null, null, 10),
  ('fish_rusty_cart_wheel', 'Rusty Cart Wheel', 'material', 1, 3, 'fishing', 'fish_junk', null, null, null, null, 10),
  ('fish_grave_gudgeon', 'Grave Gudgeon', 'material', 11, 3, 'fishing', 'fish_river', null, null, null, null, 10),
  ('fish_bog_eel', 'Bog Eel', 'material', 11, 3, 'fishing', 'fish_lake', null, null, null, null, 10),
  ('fish_pallbearer_pike', 'Pallbearer Pike', 'material', 28, 3, 'fishing', 'fish_prize', null, null, null, null, 10),
  ('fish_ghost_koi', 'Ghost Koi', 'material', 88, 3, 'fishing', 'fish_trophy', null, null, null, null, 10),
  ('fish_charred_tin_can', 'Charred Tin Can', 'material', 1, 4, 'fishing', 'fish_junk', null, null, null, null, 10),
  ('fish_emberscale_dace', 'Emberscale Dace', 'material', 18, 4, 'fishing', 'fish_river', null, null, null, null, 10),
  ('fish_ashpond_catfish', 'Ashpond Catfish', 'material', 18, 4, 'fishing', 'fish_lake', null, null, null, null, 10),
  ('fish_cinder_salmon', 'Cinder Salmon', 'material', 45, 4, 'fishing', 'fish_prize', null, null, null, null, 10),
  ('fish_phoenix_sturgeon', 'Phoenix Sturgeon', 'material', 144, 4, 'fishing', 'fish_trophy', null, null, null, null, 10),
  ('fish_block_of_old_ice', 'Block of Old Ice', 'material', 1, 5, 'fishing', 'fish_junk', null, null, null, null, 10),
  ('fish_frostfin_char', 'Frostfin Char', 'material', 28, 5, 'fishing', 'fish_river', null, null, null, null, 10),
  ('fish_icepond_whitefish', 'Icepond Whitefish', 'material', 28, 5, 'fishing', 'fish_lake', null, null, null, null, 10),
  ('fish_lantern_cod', 'Lantern Cod', 'material', 70, 5, 'fishing', 'fish_prize', null, null, null, null, 10),
  ('fish_last_aisle_leviathan', 'Last-Aisle Leviathan', 'material', 224, 5, 'fishing', 'fish_trophy', null, null, null, null, 10),
  ('dish_cellar_carp_stew', 'Cellar Carp Stew', 'consumable', 10, 1, 'craft', 'dish', 'meal', 'sta', 4, 0, 10),
  ('dish_pan_fried_minnow', 'Pan-Fried Minnow', 'consumable', 9, 1, 'craft', 'dish', 'meal', 'attack_power', 8, 0, 10),
  ('dish_cellar_thyme_soup', 'Cellar Thyme Soup', 'consumable', 10, 1, 'craft', 'dish', 'meal', 'healing_power', 8, 0, 10),
  ('dish_button_mushroom_pie', 'Button Mushroom Pie', 'consumable', 11, 1, 'craft', 'dish', 'meal', 'spell_power', 8, 0, 10),
  ('dish_coupon_trout_supper', 'Coupon Trout Supper', 'consumable', 17, 1, 'craft', 'dish', 'meal', 'resist_cc', 6, 0, 10),
  ('dish_golden_guppy_platter', 'Golden Guppy Platter', 'consumable', 47, 1, 'craft', 'dish', 'meal', 'attack_power', 8, 0, 10),
  ('dish_bream_in_broth', 'Bream in Broth', 'consumable', 17, 2, 'craft', 'dish', 'meal', 'sta', 6, 0, 10),
  ('dish_skillet_perch', 'Skillet Perch', 'consumable', 12, 2, 'craft', 'dish', 'meal', 'attack_power', 11, 0, 10),
  ('dish_sage_dumpling_soup', 'Sage Dumpling Soup', 'consumable', 17, 2, 'craft', 'dish', 'meal', 'healing_power', 11, 0, 10),
  ('dish_thicket_oyster_pasty', 'Thicket Oyster Pasty', 'consumable', 16, 2, 'craft', 'dish', 'meal', 'spell_power', 11, 0, 10),
  ('dish_bargain_bass_bake', 'Bargain Bass Bake', 'consumable', 30, 2, 'craft', 'dish', 'meal', 'resist_cc', 8, 0, 10),
  ('dish_blue_ribbon_fish_fry', 'Blue-Ribbon Fish Fry', 'consumable', 92, 2, 'craft', 'dish', 'meal', 'attack_power', 11, 0, 10),
  ('dish_jellied_bog_eel', 'Jellied Bog Eel', 'consumable', 30, 3, 'craft', 'dish', 'meal', 'sta', 9, 0, 10),
  ('dish_blackened_gudgeon', 'Blackened Gudgeon', 'consumable', 19, 3, 'craft', 'dish', 'meal', 'attack_power', 14, 0, 10),
  ('dish_gravebloom_broth', 'Gravebloom Broth', 'consumable', 30, 3, 'craft', 'dish', 'meal', 'healing_power', 14, 0, 10),
  ('dish_bog_shiitake_skewers', 'Bog Shiitake Skewers', 'consumable', 26, 3, 'craft', 'dish', 'meal', 'spell_power', 14, 0, 10),
  ('dish_pallbearer_pike_pie', 'Pallbearer Pike Pie', 'consumable', 52, 3, 'craft', 'dish', 'meal', 'resist_cc', 11, 0, 10),
  ('dish_ghost_koi_banquet', 'Ghost Koi Banquet', 'consumable', 167, 3, 'craft', 'dish', 'meal', 'attack_power', 14, 0, 10),
  ('dish_ashpond_gumbo', 'Ashpond Gumbo', 'consumable', 47, 4, 'craft', 'dish', 'meal', 'sta', 11, 0, 10),
  ('dish_ember_grilled_dace', 'Ember-Grilled Dace', 'consumable', 27, 4, 'craft', 'dish', 'meal', 'attack_power', 17, 0, 10),
  ('dish_emberleaf_bisque', 'Emberleaf Bisque', 'consumable', 47, 4, 'craft', 'dish', 'meal', 'healing_power', 17, 0, 10),
  ('dish_ember_chanterelle_tart', 'Ember Chanterelle Tart', 'consumable', 39, 4, 'craft', 'dish', 'meal', 'spell_power', 17, 0, 10),
  ('dish_cinder_salmon_fillet', 'Cinder Salmon Fillet', 'consumable', 82, 4, 'craft', 'dish', 'meal', 'resist_cc', 13, 0, 10),
  ('dish_phoenix_sturgeon_feast', 'Phoenix Sturgeon Feast', 'consumable', 272, 4, 'craft', 'dish', 'meal', 'attack_power', 17, 0, 10),
  ('dish_whitefish_chowder', 'Whitefish Chowder', 'consumable', 72, 5, 'craft', 'dish', 'meal', 'sta', 14, 0, 10),
  ('dish_frostfin_fish_sticks', 'Frostfin Fish Sticks', 'consumable', 40, 5, 'craft', 'dish', 'meal', 'attack_power', 20, 0, 10),
  ('dish_frostmint_soup', 'Frostmint Soup', 'consumable', 72, 5, 'craft', 'dish', 'meal', 'healing_power', 20, 0, 10),
  ('dish_snowcap_hot_pot', 'Snowcap Hot Pot', 'consumable', 57, 5, 'craft', 'dish', 'meal', 'spell_power', 20, 0, 10),
  ('dish_lantern_cod_and_chips', 'Lantern Cod and Chips', 'consumable', 126, 5, 'craft', 'dish', 'meal', 'resist_cc', 16, 0, 10),
  ('dish_leviathan_last_supper', 'Leviathan Last Supper', 'consumable', 422, 5, 'craft', 'dish', 'meal', 'attack_power', 20, 0, 10)
on conflict (id) do update set name = excluded.name, kind = excluded.kind, fair = excluded.fair, tier = excluded.tier, source = excluded.source, use = excluded.use, effect = excluded.effect, stat = excluded.stat, potency_base = excluded.potency_base, potency_per = excluded.potency_per, max_qty = excluded.max_qty;
insert into aotd.recipes (id, profession, name, level, req_skill, output_kind, output_base, output_id, mats, yields, mat_cost) values
  ('cooking:trade:1', 'cooking', 'Trade Order: Flimsy Boxed Lunches', 1, 0, 'trade', null, 'trade_cooking_1', '[{"id":"bargain_stock","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 5),
  ('cooking:trade:4', 'cooking', 'Trade Order: Plain Boxed Lunches', 4, 45, 'trade', null, 'trade_cooking_4', '[{"id":"bargain_stock","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 5),
  ('cooking:trade:7', 'cooking', 'Trade Order: Sturdy Boxed Lunches', 7, 90, 'trade', null, 'trade_cooking_7', '[{"id":"bulk_stock","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 11),
  ('cooking:trade:10', 'cooking', 'Trade Order: Decent Boxed Lunches', 10, 135, 'trade', null, 'trade_cooking_10', '[{"id":"bulk_stock","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 11),
  ('cooking:trade:13', 'cooking', 'Trade Order: Fine Boxed Lunches', 13, 180, 'trade', null, 'trade_cooking_13', '[{"id":"wholesale_stock","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 19),
  ('cooking:trade:16', 'cooking', 'Trade Order: Choice Boxed Lunches', 16, 225, 'trade', null, 'trade_cooking_16', '[{"id":"premium_stock","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 31),
  ('cooking:trade:19', 'cooking', 'Trade Order: Superior Boxed Lunches', 19, 270, 'trade', null, 'trade_cooking_19', '[{"id":"premium_stock","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 31),
  ('cooking:cellar_carp_stew:3', 'cooking', 'Cellar Carp Stew', 3, 0, 'dish', null, 'dish_cellar_carp_stew', '[{"id":"fish_cellar_carp","qty":1},{"id":"cellar_thyme","qty":1},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 7),
  ('cooking:pan_fried_minnow:3', 'cooking', 'Pan-Fried Minnow', 3, 5, 'dish', null, 'dish_pan_fried_minnow', '[{"id":"fish_drainpipe_minnow","qty":1},{"id":"cooking_oil","qty":1},{"id":"flour","qty":1}]'::jsonb, 1, 6),
  ('cooking:cellar_thyme_soup:3', 'cooking', 'Cellar Thyme Soup', 3, 10, 'dish', null, 'dish_cellar_thyme_soup', '[{"id":"cellar_thyme","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 7),
  ('cooking:button_mushroom_pie:3', 'cooking', 'Button Mushroom Pie', 3, 20, 'dish', null, 'dish_button_mushroom_pie', '[{"id":"myco_cellar_button","qty":1},{"id":"flour","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 8),
  ('cooking:coupon_trout_supper:3', 'cooking', 'Coupon Trout Supper', 3, 30, 'dish', null, 'dish_coupon_trout_supper', '[{"id":"fish_coupon_trout","qty":1},{"id":"cellar_thyme","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 13),
  ('cooking:golden_guppy_platter:3', 'cooking', 'Golden Guppy Platter', 3, 45, 'dish', null, 'dish_golden_guppy_platter', '[{"id":"fish_golden_guppy","qty":1},{"id":"fish_cellar_carp","qty":1},{"id":"fish_drainpipe_minnow","qty":1},{"id":"cellar_thyme","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 37),
  ('cooking:bream_in_broth:8', 'cooking', 'Bream in Broth', 8, 60, 'dish', null, 'dish_bream_in_broth', '[{"id":"fish_sporefin_bream","qty":1},{"id":"sporecap_sage","qty":1},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 13),
  ('cooking:skillet_perch:8', 'cooking', 'Skillet Perch', 8, 65, 'dish', null, 'dish_skillet_perch', '[{"id":"fish_mossback_perch","qty":1},{"id":"cooking_oil","qty":1},{"id":"flour","qty":1}]'::jsonb, 1, 9),
  ('cooking:sage_dumpling_soup:8', 'cooking', 'Sage Dumpling Soup', 8, 70, 'dish', null, 'dish_sage_dumpling_soup', '[{"id":"sporecap_sage","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 13),
  ('cooking:thicket_oyster_pasty:8', 'cooking', 'Thicket Oyster Pasty', 8, 80, 'dish', null, 'dish_thicket_oyster_pasty', '[{"id":"myco_thicket_oyster","qty":1},{"id":"flour","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 12),
  ('cooking:bargain_bass_bake:8', 'cooking', 'Bargain Bass Bake', 8, 90, 'dish', null, 'dish_bargain_bass_bake', '[{"id":"fish_bargain_bass","qty":1},{"id":"sporecap_sage","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 23),
  ('cooking:blue_ribbon_fish_fry:8', 'cooking', 'Blue-Ribbon Fish Fry', 8, 105, 'dish', null, 'dish_blue_ribbon_fish_fry', '[{"id":"fish_blue_ribbon_bluegill","qty":1},{"id":"fish_sporefin_bream","qty":1},{"id":"fish_mossback_perch","qty":1},{"id":"sporecap_sage","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 73),
  ('cooking:jellied_bog_eel:13', 'cooking', 'Jellied Bog Eel', 13, 120, 'dish', null, 'dish_jellied_bog_eel', '[{"id":"fish_bog_eel","qty":1},{"id":"gravebloom","qty":1},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 23),
  ('cooking:blackened_gudgeon:13', 'cooking', 'Blackened Gudgeon', 13, 125, 'dish', null, 'dish_blackened_gudgeon', '[{"id":"fish_grave_gudgeon","qty":1},{"id":"cooking_oil","qty":1},{"id":"flour","qty":1}]'::jsonb, 1, 14),
  ('cooking:gravebloom_broth:13', 'cooking', 'Gravebloom Broth', 13, 130, 'dish', null, 'dish_gravebloom_broth', '[{"id":"gravebloom","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 23),
  ('cooking:bog_shiitake_skewers:13', 'cooking', 'Bog Shiitake Skewers', 13, 140, 'dish', null, 'dish_bog_shiitake_skewers', '[{"id":"myco_bog_shiitake","qty":1},{"id":"flour","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 20),
  ('cooking:pallbearer_pike_pie:13', 'cooking', 'Pallbearer Pike Pie', 13, 150, 'dish', null, 'dish_pallbearer_pike_pie', '[{"id":"fish_pallbearer_pike","qty":1},{"id":"gravebloom","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 41),
  ('cooking:ghost_koi_banquet:13', 'cooking', 'Ghost Koi Banquet', 13, 165, 'dish', null, 'dish_ghost_koi_banquet', '[{"id":"fish_ghost_koi","qty":1},{"id":"fish_bog_eel","qty":1},{"id":"fish_grave_gudgeon","qty":1},{"id":"gravebloom","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 133),
  ('cooking:ashpond_gumbo:18', 'cooking', 'Ashpond Gumbo', 18, 180, 'dish', null, 'dish_ashpond_gumbo', '[{"id":"fish_ashpond_catfish","qty":1},{"id":"emberleaf","qty":1},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 37),
  ('cooking:ember_grilled_dace:18', 'cooking', 'Ember-Grilled Dace', 18, 185, 'dish', null, 'dish_ember_grilled_dace', '[{"id":"fish_emberscale_dace","qty":1},{"id":"cooking_oil","qty":1},{"id":"flour","qty":1}]'::jsonb, 1, 21),
  ('cooking:emberleaf_bisque:18', 'cooking', 'Emberleaf Bisque', 18, 190, 'dish', null, 'dish_emberleaf_bisque', '[{"id":"emberleaf","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 37),
  ('cooking:ember_chanterelle_tart:18', 'cooking', 'Ember Chanterelle Tart', 18, 200, 'dish', null, 'dish_ember_chanterelle_tart', '[{"id":"myco_ember_chanterelle","qty":1},{"id":"flour","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 30),
  ('cooking:cinder_salmon_fillet:18', 'cooking', 'Cinder Salmon Fillet', 18, 210, 'dish', null, 'dish_cinder_salmon_fillet', '[{"id":"fish_cinder_salmon","qty":1},{"id":"emberleaf","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 65),
  ('cooking:phoenix_sturgeon_feast:18', 'cooking', 'Phoenix Sturgeon Feast', 18, 225, 'dish', null, 'dish_phoenix_sturgeon_feast', '[{"id":"fish_phoenix_sturgeon","qty":1},{"id":"fish_ashpond_catfish","qty":1},{"id":"fish_emberscale_dace","qty":1},{"id":"emberleaf","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 217),
  ('cooking:whitefish_chowder:23', 'cooking', 'Whitefish Chowder', 23, 240, 'dish', null, 'dish_whitefish_chowder', '[{"id":"fish_icepond_whitefish","qty":1},{"id":"frostmint","qty":1},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 57),
  ('cooking:frostfin_fish_sticks:23', 'cooking', 'Frostfin Fish Sticks', 23, 245, 'dish', null, 'dish_frostfin_fish_sticks', '[{"id":"fish_frostfin_char","qty":1},{"id":"cooking_oil","qty":1},{"id":"flour","qty":1}]'::jsonb, 1, 31),
  ('cooking:frostmint_soup:23', 'cooking', 'Frostmint Soup', 23, 250, 'dish', null, 'dish_frostmint_soup', '[{"id":"frostmint","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 57),
  ('cooking:snowcap_hot_pot:23', 'cooking', 'Snowcap Hot Pot', 23, 260, 'dish', null, 'dish_snowcap_hot_pot', '[{"id":"myco_snowcap_enoki","qty":1},{"id":"flour","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 45),
  ('cooking:lantern_cod_and_chips:23', 'cooking', 'Lantern Cod and Chips', 23, 270, 'dish', null, 'dish_lantern_cod_and_chips', '[{"id":"fish_lantern_cod","qty":1},{"id":"frostmint","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 100),
  ('cooking:leviathan_last_supper:23', 'cooking', 'Leviathan Last Supper', 23, 285, 'dish', null, 'dish_leviathan_last_supper', '[{"id":"fish_last_aisle_leviathan","qty":1},{"id":"fish_icepond_whitefish","qty":1},{"id":"fish_frostfin_char","qty":1},{"id":"frostmint","qty":2},{"id":"cooking_salt","qty":1}]'::jsonb, 1, 337)
on conflict (id) do update set profession = excluded.profession, name = excluded.name, level = excluded.level, req_skill = excluded.req_skill, output_kind = excluded.output_kind, output_base = excluded.output_base, output_id = excluded.output_id, mats = excluded.mats, yields = excluded.yields, mat_cost = excluded.mat_cost;
insert into aotd.config (key, value) values
  ('fish_cast_secs', '3.5'::jsonb),
  ('fish_weights', '{"junk":[16,6],"river":[60,58],"lake":[60,58],"prize":[20,29],"trophy":[4,7]}'::jsonb)
on conflict (key) do update set value = excluded.value;
-- one more rule beside the alchemist's, which stay as they are
insert into aotd.config (key, value) values ('consumable_use', '{"meal":{"category":"meal","cooldown":10,"duration":900,"eatSecs":8,"peace":true}}'::jsonb)
on conflict (key) do update set value = aotd.config.value || excluded.value;
-- END GENERATED FISHING AND COOKING

-- When each character last landed a catch (one per fish_cast_secs). RLS on, no grants: only catch_fish reads it.
create table if not exists aotd.fishing_clock (
  character_id  uuid primary key references aotd.characters (id) on delete cascade,
  caught_at     timestamptz not null
);
alter table aotd.fishing_clock enable row level security;
revoke all on aotd.fishing_clock from public, anon, authenticated;

-- ---- 3. dishes stack ---------------------------------------------------------------------------------------------
-- fair_value as in 20261218120000_aotd_mmo.sql, plus: a dish is worth its item_defs.fair.
create or replace function aotd.fair_value(p_kind text, p_def text, p_base text, p_ilvl int, p_rarity text, p_quality int, p_qty int, p_stats jsonb) returns bigint
language sql stable security definer set search_path = '' as $$
  select greatest(1, case p_kind
    when 'gear' then (
      select aotd.jround((10 + 3 * power(p_ilvl::float8, 1.5)) * r.value::float8 * b.slot_weight::float8
                         * coalesce((select q.mult from aotd.quality q where q.q = p_quality), 1)::float8
                         * (1 + 0.08 * greatest(0, (select count(*) from jsonb_object_keys(coalesce(p_stats, '{}'))) - r.lines)))
        from aotd.rarities r, aotd.bases b where r.id = p_rarity and b.id = p_base)
    when 'consumable' then greatest(1, p_qty) * coalesce(
      (select d.fair from aotd.item_defs d where d.id = p_def and d.use = 'dish'),
      (select greatest(2, aotd.jround(rc.mat_cost * 0.75::float8 * coalesce((select q.mult from aotd.quality q where q.q = p_quality), 1)::float8))
        from aotd.recipes rc where rc.id = 'alchemist:' || p_def || ':' || p_ilvl))
    else (select d.fair from aotd.item_defs d where d.id = p_def) * greatest(1, p_qty)
  end)
$$;

-- give_stack as in 20261220120000_aotd_mmo_fixes.sql, plus: a dish gets its recipe's level and its potency.
create or replace function aotd.give_stack(p_owner uuid, p_def text, p_qty int, p_rarity text default 'common') returns int
language plpgsql security definer set search_path = '' as $$
declare v_d aotd.item_defs; v_left int := p_qty; v_i aotd.items; v_add int; v_slot smallint; v_ilvl int := 1; v_pot int;
begin
  select * into v_d from aotd.item_defs where id = p_def;
  if v_d.id is null then raise exception 'unknown item %', p_def using errcode = 'PT400'; end if;
  if p_qty < 1 then return 0; end if;
  if v_d.use = 'dish' then
    v_ilvl := (select r.level from aotd.recipes r where r.output_kind = 'dish' and r.output_id = v_d.id);
    v_pot := v_d.potency_base::int;
  end if;
  for v_i in select * from aotd.items where owner_id = p_owner and container = 'bag' and def_id = p_def and rarity = p_rarity
                and quality is null and qty < v_d.max_qty
                and looted_by is not distinct from aotd.looter() order by slot loop
    exit when v_left <= 0;
    v_add := least(v_left, v_d.max_qty - v_i.qty);
    update aotd.items set qty = qty + v_add where id = v_i.id;
    v_left := v_left - v_add;
  end loop;
  while v_left > 0 loop
    v_slot := aotd.free_bag_slot(p_owner);
    if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
    v_add := least(v_left, v_d.max_qty);
    insert into aotd.items (kind, def_id, name, ilvl, rarity, qty, potency, owner_id, container, slot, looted_by)
    values (v_d.kind, v_d.id, v_d.name, v_ilvl, p_rarity, v_add, v_pot, p_owner, 'bag', v_slot, aotd.looter());
    v_left := v_left - v_add;
  end loop;
  return p_qty;
end;
$$;

-- give_stack, returning the row the (first of the) things went to: the stack it topped up, or the new row.
create or replace function aotd.give_row(p_owner uuid, p_def text, p_qty int) returns aotd.items
language plpgsql volatile security definer set search_path = '' as $$
declare v_into bigint; v_i aotd.items;
begin
  select i.id into v_into from aotd.items i join aotd.item_defs d on d.id = i.def_id
   where i.owner_id = p_owner and i.container = 'bag' and i.def_id = p_def and i.rarity = 'common'
     and i.quality is null and i.qty < d.max_qty and i.looted_by is not distinct from aotd.looter()
   order by i.slot limit 1;
  perform aotd.give_stack(p_owner, p_def, p_qty);
  select * into v_i from aotd.items i
   where i.owner_id = p_owner and i.container = 'bag' and i.def_id = p_def and (v_into is null or i.id = v_into)
   order by i.id desc limit 1;
  return v_i;
end;
$$;

-- ---- 4. fishing ----------------------------------------------------------------------------------------------------
-- js/items.js fishOdds: a class by weight (config fish_weights: at the water's own skill, and 60 above it), then that
-- class's fish of the tier. A river has no lake fish; every other water has no river fish.
create or replace function aotd.roll_fish(p_tier int, p_water text, p_skill int) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_w jsonb := (select value from aotd.config where key = 'fish_weights');
  v_m float8 := least(1, greatest(0, p_skill - (p_tier - 1) * 60) / 60.0);
  v_not text := case when p_water = 'river' then 'lake' else 'river' end;
  v_roll float8; v_cls text; v_n float8; v_def text;
begin
  v_roll := random() * (select sum((value ->> 0)::float8 + ((value ->> 1)::float8 - (value ->> 0)::float8) * v_m)
                          from jsonb_each(v_w) where key <> v_not);
  for v_cls, v_n in select key, (value ->> 0)::float8 + ((value ->> 1)::float8 - (value ->> 0)::float8) * v_m
                      from jsonb_each(v_w) where key <> v_not
                     order by array_position(array['junk', 'river', 'lake', 'prize', 'trophy'], key) loop
    v_roll := v_roll - v_n;
    exit when v_roll < 0;
  end loop;
  select id into v_def from aotd.item_defs where source = 'fishing' and tier = p_tier and use = 'fish_' || v_cls;
  return v_def;
end;
$$;

-- One cast that was reeled in on the bite. The free bag slot is asked for before the roll, whatever the roll would
-- stack onto: otherwise a full bag with one half stack of trophies would refuse everything else, and undoing the
-- transaction undoes its clock too, so a loop could roll until the trophy came.
create or replace function aotd.catch_fish(p_character uuid, p_tier int, p_water text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);      -- locked: two casts at once wait for each other
  v_s int := aotd.skill_of(v_c.id, 'fishing');
  v_req int; v_last timestamptz; v_def text; v_i aotd.items; v_now int;
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  if v_s is null then raise exception 'learn fishing first' using errcode = 'PT409'; end if;
  if p_tier is null or p_tier < 1 or p_tier > 5 then raise exception 'no such water' using errcode = 'PT400'; end if;
  v_req := (p_tier - 1) * 60;
  if v_s < v_req then raise exception 'needs fishing %', v_req using errcode = 'PT409'; end if;
  if p_tier > aotd.tier_of(v_c.level) + 1 then raise exception 'that water is too wild for you' using errcode = 'PT409'; end if;
  select caught_at into v_last from aotd.fishing_clock where character_id = v_c.id for update;
  if v_last is not null and now() - v_last < make_interval(secs => aotd.cfg('fish_cast_secs')::float8) then
    raise exception 'your line is still out' using errcode = 'PT429';
  end if;
  if aotd.free_bag_slot(v_c.id) is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
  v_def := aotd.roll_fish(p_tier, p_water, v_s);
  perform set_config('aotd.looter', v_c.id::text, true);     -- a catch is looted by its angler, as a gathered herb is
  v_i := aotd.give_row(v_c.id, v_def, 1);
  perform set_config('aotd.looter', '', true);
  insert into aotd.fishing_clock (character_id, caught_at) values (v_c.id, now())
  on conflict (character_id) do update set caught_at = excluded.caught_at;
  perform aotd.gather_skill_up(v_c.id, 'fishing', v_req);
  v_now := aotd.skill_of(v_c.id, 'fishing');
  return jsonb_build_object('item', aotd.item_json(v_i), 'def', v_def,
                            'cls', (select substr(use, 6) from aotd.item_defs where id = v_def),
                            'skill', v_now, 'skill_up', v_now > v_s);
end;
$$;

-- claim_loot as in 20261220120000_aotd_mmo_fixes.sql, plus: it refuses fish.
create or replace function aotd.claim_loot(p_character uuid, p_drops jsonb, p_gold bigint default 0, p_xp bigint default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_pvp boolean;
  v_secs numeric; v_bonus numeric := 0;
  v_max_items int; v_max_rare int; v_max_gold bigint; v_max_xp bigint;
  v_d jsonb; v_def aotd.item_defs; v_kind text; v_rarity text; v_lvl int; v_why text; v_new aotd.items; v_req int; v_qty int;
  v_granted jsonb := '[]'::jsonb; v_refused jsonb := '[]'::jsonb; v_n int := 0; v_rare int := 0;
  v_gold bigint; v_xp bigint;
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  perform set_config('aotd.looter', v_c.id::text, true);     -- what give_gear and give_stack make from here on is this character's loot
  select s.ruleset = 'pvp' into v_pvp from aotd.servers s where s.id = v_c.server_id;
  if v_pvp then v_bonus := aotd.cfg('pvp_drop_bonus'); end if;
  v_secs := least(extract(epoch from now() - v_c.loot_claimed_at), 600);
  v_max_items := least(12, floor(v_secs / 5 * (1 + v_bonus))::int);
  v_max_rare := 1 + floor(v_secs / 300)::int;
  v_max_gold := floor(v_c.level * v_secs / 2)::bigint;
  v_max_xp := floor(v_c.level * v_secs * 4)::bigint;
  v_gold := least(greatest(coalesce(p_gold, 0), 0), v_max_gold);
  v_xp := least(greatest(coalesce(p_xp, 0), 0), v_max_xp);

  for v_d in select value from jsonb_array_elements(case when jsonb_typeof(p_drops) = 'array' then p_drops else '[]'::jsonb end) loop
    v_kind := v_d ->> 'kind';
    v_why := null;
    if v_n >= v_max_items then v_why := 'over the drop budget for this window'; end if;
    if v_why is null and v_kind = 'gear' then
      v_rarity := coalesce(v_d ->> 'rarity', 'common');
      v_lvl := coalesce((v_d ->> 'level')::int, 1);
      if v_rarity = 'masterwork' or not exists (select 1 from aotd.rarities where id = v_rarity) then v_why := 'bad rarity';
      elsif v_rarity in ('epic', 'legendary') and v_rare >= v_max_rare then v_why := 'over the epic budget for this window';
      elsif v_lvl < 1 or v_lvl > least(25, v_c.level + 3) then v_why := 'item level too high';
      elsif coalesce(v_d ->> 'name', '') !~ '^[A-Za-z0-9 ''.,:!&()-]{1,80}$' then v_why := 'bad name';
      else v_why := aotd.gear_violation(v_d ->> 'base', v_lvl, v_rarity, null, v_d ->> 'profile', coalesce(v_d -> 'stats', '{}'));
      end if;
      if v_why is null then
        begin
          v_new := aotd.give_gear(v_c.id, v_d ->> 'base', v_d ->> 'name', v_lvl, v_rarity, v_d ->> 'profile', v_d -> 'stats', null, null, coalesce(v_d -> 'display', '{}'));
          v_granted := v_granted || jsonb_build_array(aotd.item_json(v_new));
          v_n := v_n + 1;
          if v_rarity in ('epic', 'legendary') then v_rare := v_rare + 1; end if;
        exception when others then v_why := sqlerrm;
        end;
      end if;
    elsif v_why is null and v_kind in ('material', 'goods') then
      select * into v_def from aotd.item_defs where id = coalesce(v_d ->> 'id', v_d ->> 'def') and kind = v_kind;
      v_qty := least(greatest(coalesce((v_d ->> 'qty')::int, 1), 1), case when v_kind = 'goods' then 10 else 4 end);
      if v_def.id is null then v_why := 'unknown item';
      elsif v_def.source in ('vendor', 'craft') or v_def.use = 'reagent' then v_why := 'that does not drop';
      elsif v_def.source = 'fishing' then v_why := 'fish are caught (catch_fish), not looted';
      elsif coalesce(v_def.tier, 0) > aotd.tier_of(v_c.level) + 1 then v_why := 'too high a tier';
      elsif v_def.source in ('herbalism', 'mining', 'skinning') then
        v_req := greatest(0, (coalesce(v_def.tier, 1) - 1) * 60);
        if coalesce(aotd.skill_of(v_c.id, v_def.source), -1) < v_req then v_why := 'needs ' || v_def.source || ' ' || v_req; end if;
      end if;
      if v_why is null then
        begin
          perform aotd.give_stack(v_c.id, v_def.id, v_qty);
          if v_def.source in ('herbalism', 'mining', 'skinning') then perform aotd.gather_skill_up(v_c.id, v_def.source, v_req); end if;
          v_granted := v_granted || jsonb_build_array(jsonb_build_object('kind', v_kind, 'id', v_def.id, 'qty', v_qty));
          v_n := v_n + 1;
        exception when others then v_why := sqlerrm;
        end;
      end if;
    elsif v_why is null then v_why := 'unknown kind';
    end if;
    if v_why is not null then v_refused := v_refused || jsonb_build_array(jsonb_build_object('drop', v_d, 'why', v_why)); end if;
  end loop;
  perform set_config('aotd.looter', '', true);

  update aotd.characters
     set gold = least(gold + v_gold, 1000000000000), xp = xp + v_xp,
         level = greatest(level, aotd.level_for_xp(xp + v_xp)), loot_claimed_at = now()
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('items', v_granted, 'refused', v_refused, 'gold', v_gold, 'xp', v_xp,
                            'character', aotd.char_json(v_c));
end;
$$;

-- ---- 5. cooking ----------------------------------------------------------------------------------------------------
-- craft_item as in 20261221160000_aotd_trade_orders.sql, plus: cooking recipes (no quality, the gathering skill-up and
-- cap), dishes, and a crate that tops up a stack comes back as that stack (it could name another one).
create or replace function aotd.craft_item(p_character uuid, p_recipe text, p_for_class text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_r aotd.recipes; v_skill int; v_q int; v_qual aotd.quality; v_m jsonb; v_lines int; v_profile text; v_users text[];
  v_new aotd.items; v_def aotd.item_defs; v_up boolean := false; v_slot smallint; v_last timestamptz;
begin
  select * into v_r from aotd.recipes where id = p_recipe;
  if v_r.id is null then raise exception 'unknown recipe' using errcode = 'PT404'; end if;
  v_skill := aotd.skill_of(v_c.id, v_r.profession);
  if v_skill is null then raise exception 'needs %', v_r.profession using errcode = 'PT409'; end if;
  if v_skill < v_r.req_skill then raise exception 'needs skill %', v_r.req_skill using errcode = 'PT409'; end if;
  if v_r.output_kind = 'trade' then
    select filled_at into v_last from aotd.trade_clock where character_id = v_c.id for update;
    if v_last is not null and now() - v_last < make_interval(secs => aotd.cfg('trade_secs')::float8) then
      raise exception 'still filling the last order' using errcode = 'PT429';
    end if;
  end if;
  for v_m in select value from jsonb_array_elements(v_r.mats) loop
    perform aotd.take_stack(v_c.id, v_m ->> 'id', (v_m ->> 'qty')::int);
  end loop;

  if v_r.profession = 'cooking' then      -- no quality, and a gathering skill: 0..300 with the gathering skill-up
    perform aotd.gather_skill_up(v_c.id, 'cooking', v_r.req_skill);
    v_up := aotd.skill_of(v_c.id, 'cooking') > v_skill;
  else
    v_q := aotd.roll_quality(v_skill, v_r.req_skill);
    select * into v_qual from aotd.quality where q = v_q;
    if v_skill < aotd.cfg('max_craft_skill') and random() < aotd.skill_up_chance('craft', v_skill, v_r.req_skill) then
      update aotd.professions set skill = skill + 1 where character_id = v_c.id and prof = v_r.profession;
      v_up := true;
    end if;
  end if;

  if v_r.output_kind = 'dish' then
    v_new := aotd.give_row(v_c.id, v_r.output_id, v_r.yields);
  elsif v_r.output_kind = 'trade' then
    v_new := aotd.give_row(v_c.id, v_r.output_id, v_r.yields);
    insert into aotd.trade_clock (character_id, filled_at) values (v_c.id, now())
    on conflict (character_id) do update set filled_at = excluded.filled_at;
  elsif v_r.output_kind = 'gear' then
    v_users := aotd.equippers(v_r.output_base);
    v_profile := case when p_for_class = any (v_users) then p_for_class else v_users[1 + floor(random() * cardinality(v_users))::int] end;
    v_lines := (select lines from aotd.rarities where id = v_qual.rarity)
             + case when random() < v_qual.extra then 1 else 0 end
             + case when v_qual.extra2 > 0 and random() < v_qual.extra2 then 1 else 0 end;
    v_new := aotd.give_gear(v_c.id, v_r.output_base,
               case when v_qual.rarity = 'masterwork' then 'Masterwork ' else 'Handmade ' end || v_r.name,
               v_r.level, v_qual.rarity, v_profile,
               aotd.roll_stats(v_r.output_base, v_profile, v_r.level, v_qual.rarity, v_lines, v_qual.mult::float8),
               v_q, left(v_c.name, 24));
  else
    select * into v_def from aotd.item_defs where id = v_r.output_id;
    v_slot := aotd.free_bag_slot(v_c.id);
    if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
    insert into aotd.items (kind, def_id, name, ilvl, rarity, qty, quality, crafter, potency, owner_id, container, slot)
    values ('consumable', v_def.id, v_def.name, v_r.level, case when v_qual.rarity = 'masterwork' then 'masterwork' else 'common' end,
            v_r.yields, v_q, left(v_c.name, 24),
            aotd.jround((v_def.potency_base + v_def.potency_per * v_r.level)::float8 * v_qual.mult::float8), v_c.id, 'bag', v_slot)
    returning * into v_new;
  end if;
  return jsonb_build_object('item', aotd.item_json(v_new), 'quality', v_q, 'skill_up', v_up,
                            'skill', aotd.skill_of(v_c.id, v_r.profession));
end;
$$;

-- ---- 6. vendors -----------------------------------------------------------------------------------------------------
-- sell_to_vendor as in 20261221160000_aotd_trade_orders.sql, plus: Born Haggler (js/world.js, Hearthfolk: 16% of fair
-- instead of 15%), which the client has always promised and only the offline game ever paid.
create or replace function aotd.sell_to_vendor(p_character uuid, p_item bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_pay bigint; v_trade boolean;
begin
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag';
  if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
  v_trade := v_i.kind = 'material' and exists (select 1 from aotd.item_defs d where d.id = v_i.def_id and d.use = 'trade');
  v_pay := greatest(1, aotd.jround(v_i.value * case when v_trade then 1 else aotd.cfg('vendor_rate')::float8 end));
  if v_c.race = 'hearthfolk' and not v_trade then v_pay := greatest(1, aotd.jround(v_pay * 16 / 15.0)); end if;
  delete from aotd.items where id = v_i.id;
  update aotd.characters set gold = least(gold + v_pay, 1000000000000) where id = v_c.id returning * into v_c;
  insert into aotd.sales (house_id, seller_id, buyer_id, kind, item_name, rarity, qty, value, price, paid)
  values (null, v_c.id, null, 'vendor', v_i.name, v_i.rarity, v_i.qty, v_i.value, v_pay, v_pay);
  return jsonb_build_object('paid', v_pay, 'gold', v_c.gold);
end;
$$;

-- ---- grants: players call catch_fish; the rest is internal --------------------------------------------------------
revoke all on function aotd.give_row(uuid, text, int), aotd.roll_fish(int, text, int),
  aotd.catch_fish(uuid, int, text) from public, anon, authenticated;
grant execute on function aotd.give_row(uuid, text, int), aotd.roll_fish(int, text, int),
  aotd.catch_fish(uuid, int, text) to service_role;
grant execute on function aotd.catch_fish(uuid, int, text) to authenticated;
notify pgrst, 'reload schema';
