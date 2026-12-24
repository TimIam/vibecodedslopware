-- Aisle of the Damned: Lumberjacking, Farming, the yard behind your store and what lives in it (Tim, 2026-12-23).
-- The rules are js/farming.js and js/items.js; docs/FARMING.md is the contract.
--
-- 1. professions and learn_profession take lumberjacking and farming. Both are secondary: skill 0..300. Once, every
--    character who has Herbalism gets Lumberjacking at the same skill, because wood used to come with Herbalism.
-- 2. The things: what grows, seeds, saplings, milk, wool, compost, hay and leads (vendor goods, so buy_supplies sells
--    them), ten dishes and the wool blanket (use 'trade', recipe output_kind 'trade': craft_item holds it to the one
--    trade clock and sell_to_vendor pays its full price, with no change to either). Wood's source is 'lumberjacking'.
-- 3. claim_loot holds five gathered sources (items.js GATHERING) to skill and tier. What animals give is refused: only
--    farm_collect makes it. For seven days wood is also taken on Herbalism: a tab opened before the release still
--    gathers it that way (config wood_grace_until, set once by the first run).
-- 4. The yard is the one behind the building the character's store is in (properties.occupant_id), else the studio's.
--    aotd.yard_cap is js/farming.js yardCap over the building's grid in city_plots. Contents are the character's.
--    aotd.farm_settle keeps one rule: a plot or animal past the yard's room rests, its clocks stopped (rested_at), and
--    what rests moves into the first free place there is and its clocks move on by the time it stood still. A deferred
--    trigger on properties.occupant_id runs it as each move commits, and so does every farm call, so no time in a small
--    yard is ever counted, and moving back and forth gains and loses nothing.
-- 5. The farm_* RPCs: own character (row locked, so calls wait for each other), on the server, Farming learned,
--    the server's clock. Bag room for the most a harvest could give is asked for before anything is rolled, whatever it
--    would stack onto: a refusal that depended on the roll could be repeated until the roll was a good one (see
--    catch_fish). Times are whole milliseconds, as the client reads them.
--
-- Not checked: that a cow stands where the character is (see catch_fish: a PvE position is the client's own word). A
-- catch costs a lead, one per catch_secs, one led at a time, and the yard holds only so many.
--
-- The data block is written by tools/gen-farming.mjs; tools/backend-farming.mjs checks it all on PGlite. Replaced
-- functions are the newest definitions with the change named above each; they keep their grants. Safe to run again.

-- ---- 1. the professions ---------------------------------------------------------------------------------------
alter table aotd.professions drop constraint if exists professions_prof_check;
alter table aotd.professions add constraint professions_prof_check check (prof in ('armorsmith', 'weaponsmith', 'tailor', 'leatherworker',
  'alchemist', 'jeweler', 'luthier', 'herbalism', 'mining', 'skinning', 'salvaging', 'mycology', 'fishing', 'cooking',
  'lumberjacking', 'farming'));

-- as in 20261221200000_aotd_fishing_cooking.sql, plus the two
create or replace function aotd.learn_profession(p_character uuid, p_prof text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true);
begin
  if p_prof in ('armorsmith', 'weaponsmith', 'tailor', 'leatherworker', 'alchemist', 'jeweler', 'luthier') then
    delete from aotd.professions where character_id = v_c.id and is_primary and prof <> p_prof;
  elsif p_prof not in ('herbalism', 'mining', 'skinning', 'salvaging', 'mycology', 'fishing', 'cooking', 'lumberjacking', 'farming') then
    raise exception 'unknown profession' using errcode = 'PT400';
  end if;
  insert into aotd.professions (character_id, prof) values (v_c.id, p_prof) on conflict do nothing;
  return jsonb_build_object('professions', (select jsonb_agg(jsonb_build_object('prof', prof, 'primary', is_primary, 'skill', skill))
                                              from aotd.professions where character_id = v_c.id));
end;
$$;

-- Once: a later run must not raise anybody who took up Herbalism since.
do $$
begin
  insert into aotd.applied_steps (step) values ('lumberjacking_from_herbalism') on conflict do nothing;
  if found then
    insert into aotd.professions (character_id, prof, skill)
    select character_id, 'lumberjacking', skill from aotd.professions where prof = 'herbalism'
    on conflict do nothing;
  end if;
end;
$$;
insert into aotd.config (key, value) values ('wood_grace_until', to_jsonb(floor(extract(epoch from now() + interval '7 days'))::bigint))
on conflict (key) do nothing;

-- ---- 2. the things, the recipes and what can be planted ---------------------------------------------------------
-- js/farming.js PLANTS. regrow_secs: a tree bears again this long after each picking.
create table if not exists aotd.farm_plants (
  item        text primary key references aotd.item_defs (id),
  crop        text not null unique references aotd.item_defs (id),
  kind        text not null check (kind in ('root', 'crop', 'herb', 'tree')),
  tier        int not null check (tier between 1 and 5),
  req         int not null check (req >= 0),
  grow_secs   int not null check (grow_secs > 0),
  regrow_secs int check (regrow_secs > 0),
  yield_min   int not null check (yield_min >= 1),
  yield_max   int not null check (yield_max >= yield_min),
  seed_back   numeric not null check (seed_back between 0 and 1),
  check ((kind = 'tree') = (regrow_secs is not null))
);
-- BEGIN GENERATED FARMING
insert into aotd.item_defs (id, name, kind, fair, tier, source, use, effect, stat, potency_base, potency_per, max_qty) values
  ('crate_pine', 'Crate Pine', 'material', 3, 1, 'lumberjacking', 'wood', null, null, null, null, 10),
  ('mossbark', 'Mossbark', 'material', 6, 2, 'lumberjacking', 'wood', null, null, null, null, 10),
  ('boneash_wood', 'Bone-Ash Wood', 'material', 11, 3, 'lumberjacking', 'wood', null, null, null, null, 10),
  ('ember_oak', 'Ember Oak', 'material', 18, 4, 'lumberjacking', 'wood', null, null, null, null, 10),
  ('lanternwood', 'Lanternwood', 'material', 28, 5, 'lumberjacking', 'wood', null, null, null, null, 10),
  ('crop_lumpy_potato', 'Lumpy Potato', 'material', 3, 1, 'farming', 'root', null, null, null, null, 10),
  ('crop_crooked_carrot', 'Crooked Carrot', 'material', 3, 1, 'farming', 'crop', null, null, null, null, 10),
  ('seed_crooked_carrot', 'Carrot Seeds', 'material', 3, 1, 'farming', 'seed', null, null, null, null, 10),
  ('crop_bruised_apple', 'Bruised Apple', 'material', 4, 1, 'farming', 'fruit', null, null, null, null, 10),
  ('sapling_bruised_apple', 'Apple Sapling', 'material', 24, 1, 'farming', 'sapling', null, null, null, null, 10),
  ('crop_bog_onion', 'Bog Onion', 'material', 6, 2, 'farming', 'root', null, null, null, null, 10),
  ('crop_moss_cabbage', 'Moss Cabbage', 'material', 6, 2, 'farming', 'crop', null, null, null, null, 10),
  ('seed_moss_cabbage', 'Cabbage Seeds', 'material', 6, 2, 'farming', 'seed', null, null, null, null, 10),
  ('crop_puddle_pear', 'Puddle Pear', 'material', 8, 2, 'farming', 'fruit', null, null, null, null, 10),
  ('sapling_puddle_pear', 'Pear Sapling', 'material', 48, 2, 'farming', 'sapling', null, null, null, null, 10),
  ('crop_grave_beet', 'Grave Beet', 'material', 11, 3, 'farming', 'root', null, null, null, null, 10),
  ('crop_pale_pumpkin', 'Pale Pumpkin', 'material', 11, 3, 'farming', 'crop', null, null, null, null, 10),
  ('seed_pale_pumpkin', 'Pumpkin Seeds', 'material', 11, 3, 'farming', 'seed', null, null, null, null, 10),
  ('crop_coffin_plum', 'Coffin Plum', 'material', 14, 3, 'farming', 'fruit', null, null, null, null, 10),
  ('sapling_coffin_plum', 'Plum Sapling', 'material', 88, 3, 'farming', 'sapling', null, null, null, null, 10),
  ('crop_cinder_yam', 'Cinder Yam', 'material', 18, 4, 'farming', 'root', null, null, null, null, 10),
  ('crop_scorched_corn', 'Scorched Corn', 'material', 18, 4, 'farming', 'crop', null, null, null, null, 10),
  ('seed_scorched_corn', 'Corn Seeds', 'material', 18, 4, 'farming', 'seed', null, null, null, null, 10),
  ('crop_ember_cherry', 'Ember Cherry', 'material', 23, 4, 'farming', 'fruit', null, null, null, null, 10),
  ('sapling_ember_cherry', 'Cherry Sapling', 'material', 144, 4, 'farming', 'sapling', null, null, null, null, 10),
  ('crop_frost_radish', 'Frost Radish', 'material', 28, 5, 'farming', 'root', null, null, null, null, 10),
  ('crop_snow_pea', 'Snow Pea', 'material', 28, 5, 'farming', 'crop', null, null, null, null, 10),
  ('seed_snow_pea', 'Pea Seeds', 'material', 28, 5, 'farming', 'seed', null, null, null, null, 10),
  ('crop_glacier_peach', 'Glacier Peach', 'material', 36, 5, 'farming', 'fruit', null, null, null, null, 10),
  ('sapling_glacier_peach', 'Peach Sapling', 'material', 224, 5, 'farming', 'sapling', null, null, null, null, 10),
  ('seed_cellar_thyme', 'Cellar Thyme Seeds', 'material', 3, 1, 'herbalism', 'herbseed', null, null, null, null, 10),
  ('seed_sporecap_sage', 'Sporecap Sage Seeds', 'material', 6, 2, 'herbalism', 'herbseed', null, null, null, null, 10),
  ('seed_gravebloom', 'Gravebloom Seeds', 'material', 11, 3, 'herbalism', 'herbseed', null, null, null, null, 10),
  ('seed_emberleaf', 'Emberleaf Seeds', 'material', 18, 4, 'herbalism', 'herbseed', null, null, null, null, 10),
  ('seed_frostmint', 'Frostmint Seeds', 'material', 28, 5, 'herbalism', 'herbseed', null, null, null, null, 10),
  ('farm_milk', 'Bottle of Milk', 'material', 8, 1, 'livestock', 'milk', null, null, null, null, 10),
  ('farm_wool', 'Till-Roll Wool', 'material', 10, 1, 'livestock', 'wool', null, null, null, null, 10),
  ('farm_compost', 'Sack of Compost', 'material', 6, 1, 'livestock', 'compost', null, null, null, null, 10),
  ('hay_bale', 'Hay Bale', 'material', 2, 0, 'vendor', 'feed', null, null, null, null, 10),
  ('livestock_lead', 'Livestock Lead', 'material', 10, 0, 'vendor', 'lead', null, null, null, null, 10),
  ('trade_wool_blanket', 'Till-Roll Wool Blanket', 'material', 36, 1, 'craft', 'trade', null, null, null, null, 10),
  ('dish_lumpy_potato_roast', 'Lumpy Potato Roast', 'consumable', 15, 1, 'craft', 'dish', 'meal', 'healing_power', 8, 0, 10),
  ('dish_bruised_apple_crumble', 'Bruised Apple Crumble', 'consumable', 22, 1, 'craft', 'dish', 'meal', 'spell_power', 8, 0, 10),
  ('dish_bubble_and_moss', 'Bubble and Moss', 'consumable', 26, 2, 'craft', 'dish', 'meal', 'healing_power', 11, 0, 10),
  ('dish_puddle_pear_cobbler', 'Puddle Pear Cobbler', 'consumable', 32, 2, 'craft', 'dish', 'meal', 'spell_power', 11, 0, 10),
  ('dish_beet_and_pumpkin_bake', 'Beet and Pumpkin Bake', 'consumable', 45, 3, 'craft', 'dish', 'meal', 'healing_power', 14, 0, 10),
  ('dish_coffin_plum_clafoutis', 'Coffin Plum Clafoutis', 'consumable', 47, 3, 'craft', 'dish', 'meal', 'spell_power', 14, 0, 10),
  ('dish_fire_roast_corn_and_yam', 'Fire-Roast Corn and Yam', 'consumable', 71, 4, 'craft', 'dish', 'meal', 'healing_power', 17, 0, 10),
  ('dish_ember_cherry_pie', 'Ember Cherry Pie', 'consumable', 70, 4, 'craft', 'dish', 'meal', 'spell_power', 17, 0, 10),
  ('dish_snow_pea_gratin', 'Snow Pea Gratin', 'consumable', 109, 5, 'craft', 'dish', 'meal', 'healing_power', 20, 0, 10),
  ('dish_glacier_peach_melba', 'Glacier Peach Melba', 'consumable', 102, 5, 'craft', 'dish', 'meal', 'spell_power', 20, 0, 10)
on conflict (id) do update set name = excluded.name, kind = excluded.kind, fair = excluded.fair, tier = excluded.tier, source = excluded.source, use = excluded.use, effect = excluded.effect, stat = excluded.stat, potency_base = excluded.potency_base, potency_per = excluded.potency_per, max_qty = excluded.max_qty;
insert into aotd.recipes (id, profession, name, level, req_skill, output_kind, output_base, output_id, mats, yields, mat_cost) values
  ('tailor:wool_blanket:4', 'tailor', 'Till-Roll Wool Blanket', 4, 45, 'trade', null, 'trade_wool_blanket', '[{"id":"farm_wool","qty":3},{"id":"thread","qty":1}]'::jsonb, 1, 31),
  ('cooking:lumpy_potato_roast:3', 'cooking', 'Lumpy Potato Roast', 3, 15, 'dish', null, 'dish_lumpy_potato_roast', '[{"id":"crop_lumpy_potato","qty":2},{"id":"crop_crooked_carrot","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 11),
  ('cooking:bruised_apple_crumble:3', 'cooking', 'Bruised Apple Crumble', 3, 35, 'dish', null, 'dish_bruised_apple_crumble', '[{"id":"crop_bruised_apple","qty":2},{"id":"farm_milk","qty":1},{"id":"flour","qty":1}]'::jsonb, 1, 17),
  ('cooking:bubble_and_moss:8', 'cooking', 'Bubble and Moss', 8, 75, 'dish', null, 'dish_bubble_and_moss', '[{"id":"crop_bog_onion","qty":2},{"id":"crop_moss_cabbage","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 20),
  ('cooking:puddle_pear_cobbler:8', 'cooking', 'Puddle Pear Cobbler', 8, 95, 'dish', null, 'dish_puddle_pear_cobbler', '[{"id":"crop_puddle_pear","qty":2},{"id":"farm_milk","qty":1},{"id":"flour","qty":1}]'::jsonb, 1, 25),
  ('cooking:beet_and_pumpkin_bake:13', 'cooking', 'Beet and Pumpkin Bake', 13, 135, 'dish', null, 'dish_beet_and_pumpkin_bake', '[{"id":"crop_grave_beet","qty":2},{"id":"crop_pale_pumpkin","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 35),
  ('cooking:coffin_plum_clafoutis:13', 'cooking', 'Coffin Plum Clafoutis', 13, 155, 'dish', null, 'dish_coffin_plum_clafoutis', '[{"id":"crop_coffin_plum","qty":2},{"id":"farm_milk","qty":1},{"id":"flour","qty":1}]'::jsonb, 1, 37),
  ('cooking:fire_roast_corn_and_yam:18', 'cooking', 'Fire-Roast Corn and Yam', 18, 195, 'dish', null, 'dish_fire_roast_corn_and_yam', '[{"id":"crop_cinder_yam","qty":2},{"id":"crop_scorched_corn","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 56),
  ('cooking:ember_cherry_pie:18', 'cooking', 'Ember Cherry Pie', 18, 215, 'dish', null, 'dish_ember_cherry_pie', '[{"id":"crop_ember_cherry","qty":2},{"id":"farm_milk","qty":1},{"id":"flour","qty":1}]'::jsonb, 1, 55),
  ('cooking:snow_pea_gratin:23', 'cooking', 'Snow Pea Gratin', 23, 255, 'dish', null, 'dish_snow_pea_gratin', '[{"id":"crop_frost_radish","qty":2},{"id":"crop_snow_pea","qty":1},{"id":"cooking_oil","qty":1}]'::jsonb, 1, 86),
  ('cooking:glacier_peach_melba:23', 'cooking', 'Glacier Peach Melba', 23, 275, 'dish', null, 'dish_glacier_peach_melba', '[{"id":"crop_glacier_peach","qty":2},{"id":"farm_milk","qty":1},{"id":"flour","qty":1}]'::jsonb, 1, 81)
on conflict (id) do update set profession = excluded.profession, name = excluded.name, level = excluded.level, req_skill = excluded.req_skill, output_kind = excluded.output_kind, output_base = excluded.output_base, output_id = excluded.output_id, mats = excluded.mats, yields = excluded.yields, mat_cost = excluded.mat_cost;
insert into aotd.farm_plants (item, crop, kind, tier, req, grow_secs, regrow_secs, yield_min, yield_max, seed_back) values
  ('crop_lumpy_potato', 'crop_lumpy_potato', 'root', 1, 0, 1200, null, 3, 5, 0),
  ('seed_crooked_carrot', 'crop_crooked_carrot', 'crop', 1, 0, 1800, null, 2, 3, 0.75),
  ('seed_cellar_thyme', 'cellar_thyme', 'herb', 1, 0, 1800, null, 2, 4, 0.6),
  ('sapling_bruised_apple', 'crop_bruised_apple', 'tree', 1, 0, 14400, 7200, 2, 4, 0),
  ('crop_bog_onion', 'crop_bog_onion', 'root', 2, 60, 2400, null, 3, 5, 0),
  ('seed_moss_cabbage', 'crop_moss_cabbage', 'crop', 2, 60, 3600, null, 2, 3, 0.75),
  ('seed_sporecap_sage', 'sporecap_sage', 'herb', 2, 60, 3600, null, 2, 4, 0.6),
  ('sapling_puddle_pear', 'crop_puddle_pear', 'tree', 2, 60, 28800, 10800, 2, 4, 0),
  ('crop_grave_beet', 'crop_grave_beet', 'root', 3, 120, 4800, null, 3, 5, 0),
  ('seed_pale_pumpkin', 'crop_pale_pumpkin', 'crop', 3, 120, 7200, null, 2, 3, 0.75),
  ('seed_gravebloom', 'gravebloom', 'herb', 3, 120, 7200, null, 2, 4, 0.6),
  ('sapling_coffin_plum', 'crop_coffin_plum', 'tree', 3, 120, 43200, 14400, 2, 4, 0),
  ('crop_cinder_yam', 'crop_cinder_yam', 'root', 4, 180, 9000, null, 3, 5, 0),
  ('seed_scorched_corn', 'crop_scorched_corn', 'crop', 4, 180, 12600, null, 2, 3, 0.75),
  ('seed_emberleaf', 'emberleaf', 'herb', 4, 180, 12600, null, 2, 4, 0.6),
  ('sapling_ember_cherry', 'crop_ember_cherry', 'tree', 4, 180, 64800, 21600, 2, 4, 0),
  ('crop_frost_radish', 'crop_frost_radish', 'root', 5, 240, 14400, null, 3, 5, 0),
  ('seed_snow_pea', 'crop_snow_pea', 'crop', 5, 240, 19800, null, 2, 3, 0.75),
  ('seed_frostmint', 'frostmint', 'herb', 5, 240, 19800, null, 2, 4, 0.6),
  ('sapling_glacier_peach', 'crop_glacier_peach', 'tree', 5, 240, 86400, 28800, 2, 4, 0)
on conflict (item) do update set crop = excluded.crop, kind = excluded.kind, tier = excluded.tier, req = excluded.req, grow_secs = excluded.grow_secs, regrow_secs = excluded.regrow_secs, yield_min = excluded.yield_min, yield_max = excluded.yield_max, seed_back = excluded.seed_back;
insert into aotd.market_goods (rank,trade,sku,price,item) values
('4-9','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('4-9','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('1-5','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('1-5','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('8-12','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('8-12','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('16-21','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('16-21','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('10-14','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('10-14','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('11-15','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('11-15','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('12-16','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('12-16','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('13-17','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('13-17','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('15-19','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('15-19','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('17-21','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('17-21','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('20-24','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('20-24','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('19-23','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('19-23','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('21-25','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('21-25','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('22-25','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('22-25','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}'),
('24-25','supplier','hay_bale',2,'{"type":"mat","id":"hay_bale","name":"Hay Bale","rarity":"common"}'),
('24-25','supplier','livestock_lead',10,'{"type":"mat","id":"livestock_lead","name":"Livestock Lead","rarity":"common"}')
on conflict (rank, trade, sku) do update set price = excluded.price, item = excluded.item;
insert into aotd.config (key, value) values ('farm', '{"water_cut":0.25,"compost_bonus":2,"feed_secs":86400,"compost_chance":0.35,"catch_secs":60,"name_max":20,"animals":{"cow":{"name":"Dairy Cow","makes":"farm_milk","secs":14400,"min":1,"max":2},"sheep":{"name":"Till-Roll Sheep","makes":"farm_wool","secs":21600,"min":1,"max":2}}}'::jsonb)
on conflict (key) do update set value = excluded.value;
-- END GENERATED FARMING

-- ---- what each character grows and keeps. RLS on, no policy, no grants: only the farm_* RPCs touch them -----------
create table if not exists aotd.farm_plots (
  character_id uuid not null references aotd.characters (id) on delete cascade,
  kind         text not null check (kind in ('bed', 'tree')),
  slot         int not null check (slot between 0 and 999),
  crop         text not null references aotd.farm_plants (crop),
  planted_at   timestamptz not null,
  ready_at     timestamptz not null,
  grown        boolean not null default false,      -- a tree that has borne before
  watered      boolean not null default false,
  compost      boolean not null default false,
  rested_at    timestamptz,                         -- past the yard's room since then
  primary key (character_id, kind, slot)
);
create table if not exists aotd.farm_animals (
  id           bigint generated always as identity primary key,
  character_id uuid not null references aotd.characters (id) on delete cascade,
  kind         text not null check (kind in ('cow', 'sheep')),
  name         text not null check (char_length(name) between 1 and 40),
  state        text not null default 'led' check (state in ('led', 'yard')),
  slot         int check (slot between 0 and 999),
  fed_until    timestamptz,
  ready_at     timestamptz,
  rested_at    timestamptz,
  check ((state = 'led') = (slot is null)),
  unique (character_id, slot)
);
create unique index if not exists farm_animals_led on aotd.farm_animals (character_id) where state = 'led';     -- one on the lead (FARM.leadMax)
-- When each character last caught an animal (one per catch_secs).
create table if not exists aotd.farm_clock (
  character_id uuid primary key references aotd.characters (id) on delete cascade,
  caught_at    timestamptz not null
);
alter table aotd.farm_plants enable row level security;
alter table aotd.farm_plots enable row level security;
alter table aotd.farm_animals enable row level security;
alter table aotd.farm_clock enable row level security;
revoke all on aotd.farm_plants, aotd.farm_plots, aotd.farm_animals, aotd.farm_clock from public, anon, authenticated;

-- ---- 3. claim_loot ------------------------------------------------------------------------------------------------
-- as in 20261221200000_aotd_fishing_cooking.sql, plus: lumberjacking and farming, no milk or wool, wood on Herbalism
-- until wood_grace_until.
create or replace function aotd.claim_loot(p_character uuid, p_drops jsonb, p_gold bigint default 0, p_xp bigint default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_pvp boolean;
  v_secs numeric; v_bonus numeric := 0;
  v_max_items int; v_max_rare int; v_max_gold bigint; v_max_xp bigint;
  v_d jsonb; v_def aotd.item_defs; v_kind text; v_rarity text; v_lvl int; v_why text; v_new aotd.items; v_req int; v_qty int; v_prof text;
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
      elsif v_def.source = 'livestock' then v_why := 'that comes from the animals in your yard (farm_collect), not looted';
      elsif coalesce(v_def.tier, 0) > aotd.tier_of(v_c.level) + 1 then v_why := 'too high a tier';
      elsif v_def.source in ('herbalism', 'mining', 'skinning', 'lumberjacking', 'farming') then
        v_req := greatest(0, (coalesce(v_def.tier, 1) - 1) * 60);
        v_prof := v_def.source;
        if v_prof = 'lumberjacking' and coalesce(aotd.skill_of(v_c.id, v_prof), -1) < v_req
           and extract(epoch from now()) < coalesce(aotd.cfg('wood_grace_until'), 0) then v_prof := 'herbalism'; end if;
        if coalesce(aotd.skill_of(v_c.id, v_prof), -1) < v_req then v_why := 'needs ' || v_def.source || ' ' || v_req; end if;
      end if;
      if v_why is null then
        begin
          perform aotd.give_stack(v_c.id, v_def.id, v_qty);
          if v_def.source in ('herbalism', 'mining', 'skinning', 'lumberjacking', 'farming') then perform aotd.gather_skill_up(v_c.id, v_prof, v_req); end if;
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

-- ---- 4. the yard ----------------------------------------------------------------------------------------------------
-- js/farming.js yardCap: the room behind a building with this shop floor.
create or replace function aotd.yard_cap(p_w int, p_h int, out beds int, out trees int, out animals int)
language sql immutable security definer set search_path = '' as $$
  select 2 + round(p_w * p_h / 34.0)::int, 1 + p_w * p_h / 150, 1 + p_w * p_h / 130
$$;

-- The character's yard now: the building their store is in, else their studio (8 x 8, made or not).
create or replace function aotd.farm_yard(p_character uuid, out property text, out w int, out h int,
  out beds int, out trees int, out animals int)
language plpgsql stable security definer set search_path = '' as $$
begin
  select p.prop_id, k.grid_w, k.grid_h into property, w, h
    from aotd.properties p join aotd.city_plots k on k.prop_id = p.prop_id
   where p.occupant_id = p_character;
  if property is null then property := aotd.home_id(p_character); w := 8; h := 8; end if;
  select c.beds, c.trees, c.animals into beds, trees, animals from aotd.yard_cap(w, h) c;
end;
$$;

create or replace function aotd.farm_now() returns timestamptz
language sql stable security definer set search_path = '' as $$ select date_trunc('milliseconds', now()) $$;
create or replace function aotd.farm_ms(t timestamptz) returns bigint
language sql stable security definer set search_path = '' as $$ select round(extract(epoch from t) * 1000)::bigint $$;
create or replace function aotd.farm_cfg() returns jsonb
language sql stable security definer set search_path = '' as $$ select value from aotd.config where key = 'farm' $$;

-- Holds the yard to its room (see the header). Changes nothing when everything is where it belongs.
create or replace function aotd.farm_settle(p_character uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_y record; v_now timestamptz := aotd.farm_now(); r record; v_free int;
begin
  perform 1 from aotd.characters where id = p_character for update;      -- a farm call and a move wait for each other
  if not found then return; end if;                                      -- the character is being deleted
  select * into v_y from aotd.farm_yard(p_character);
  for r in select kind, slot, case kind when 'bed' then v_y.beds else v_y.trees end as cap from aotd.farm_plots
            where character_id = p_character and slot >= case kind when 'bed' then v_y.beds else v_y.trees end order by kind, slot loop
    select g into v_free from generate_series(0, r.cap - 1) g
     where not exists (select 1 from aotd.farm_plots p where p.character_id = p_character and p.kind = r.kind and p.slot = g) order by g limit 1;
    if found then update aotd.farm_plots set slot = v_free where character_id = p_character and kind = r.kind and slot = r.slot; end if;
  end loop;
  for r in select id from aotd.farm_animals where character_id = p_character and slot >= v_y.animals order by slot loop
    select g into v_free from generate_series(0, v_y.animals - 1) g
     where not exists (select 1 from aotd.farm_animals a where a.character_id = p_character and a.slot = g) order by g limit 1;
    if found then update aotd.farm_animals set slot = v_free where id = r.id; end if;
  end loop;
  update aotd.farm_plots set planted_at = planted_at + greatest(v_now - rested_at, interval '0'),
         ready_at = ready_at + greatest(v_now - rested_at, interval '0'), rested_at = null
   where character_id = p_character and rested_at is not null and slot < case kind when 'bed' then v_y.beds else v_y.trees end;
  update aotd.farm_animals set fed_until = fed_until + greatest(v_now - rested_at, interval '0'),
         ready_at = ready_at + greatest(v_now - rested_at, interval '0'), rested_at = null
   where character_id = p_character and rested_at is not null and slot < v_y.animals;
  update aotd.farm_plots set rested_at = v_now
   where character_id = p_character and rested_at is null and slot >= case kind when 'bed' then v_y.beds else v_y.trees end;
  update aotd.farm_animals set rested_at = v_now
   where character_id = p_character and rested_at is null and slot >= v_y.animals;
end;
$$;

-- Every way a store changes buildings (rent, buy, leave, eviction, repossession ...) writes properties.occupant_id.
-- Deferred: it sees where the store ended up, not the moment between two buildings.
create or replace function aotd.farm_moved() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_was uuid; v_is uuid;
begin
  if tg_op <> 'INSERT' then v_was := old.occupant_id; end if;
  if tg_op <> 'DELETE' then v_is := new.occupant_id; end if;
  if v_was is distinct from v_is then
    if v_was is not null then perform aotd.farm_settle(v_was); end if;
    if v_is is not null then perform aotd.farm_settle(v_is); end if;
  end if;
  return null;
end;
$$;
drop trigger if exists properties_farm_moved on aotd.properties;
create constraint trigger properties_farm_moved after insert or update of occupant_id or delete on aotd.properties
  deferrable initially deferred for each row execute function aotd.farm_moved();

-- What every farm call answers. A resting plot's or animal's clocks are shown as they would be if it woke now.
create or replace function aotd.farm_json(p_character uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', aotd.farm_ms(aotd.farm_now()),
    'yard', (select jsonb_build_object('property', y.property, 'grid', jsonb_build_array(y.w, y.h), 'beds', y.beds, 'trees', y.trees, 'animals', y.animals)
               from aotd.farm_yard(p_character) y),
    'plots', (select coalesce(jsonb_agg(jsonb_build_object('kind', p.kind, 'slot', p.slot, 'crop', p.crop,
                'planted_at', aotd.farm_ms(p.planted_at + r.gone), 'ready_at', aotd.farm_ms(p.ready_at + r.gone),
                'grown', p.grown, 'watered', p.watered, 'compost', p.compost, 'resting', p.rested_at is not null) order by p.kind, p.slot), '[]'::jsonb)
                from aotd.farm_plots p, lateral (select greatest(coalesce(aotd.farm_now() - p.rested_at, interval '0'), interval '0') as gone) r
               where p.character_id = p_character),
    'animals', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'name', a.name, 'state', a.state, 'slot', a.slot,
                'fed_until', aotd.farm_ms(a.fed_until + r.gone), 'ready_at', aotd.farm_ms(a.ready_at + r.gone),
                'resting', a.rested_at is not null) order by a.id), '[]'::jsonb)
                from aotd.farm_animals a, lateral (select greatest(coalesce(aotd.farm_now() - a.rested_at, interval '0'), interval '0') as gone) r
               where a.character_id = p_character))
$$;

-- ---- 5. the calls -----------------------------------------------------------------------------------------------------
-- The caller's own character, locked, on the server, a farmer (unless p_any), the yard settled.
create or replace function aotd.farm_begin(p_character uuid, p_any boolean default false) returns aotd.characters
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true);
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  if not p_any and aotd.skill_of(v_c.id, 'farming') is null then raise exception 'learn farming first' using errcode = 'PT409'; end if;
  perform aotd.farm_settle(v_c.id);
  return v_c;
end;
$$;

-- Is there such a bed or tree hole in the yard?
create or replace function aotd.farm_place(p_character uuid, p_kind text, p_slot int) returns void
language plpgsql stable security definer set search_path = '' as $$
declare v_y record;
begin
  if p_kind is null or p_kind not in ('bed', 'tree') then raise exception 'plants grow in a bed or a tree hole' using errcode = 'PT400'; end if;
  select * into v_y from aotd.farm_yard(p_character);
  if p_slot is null or p_slot < 0 or p_slot >= (case p_kind when 'bed' then v_y.beds else v_y.trees end) then
    raise exception 'your yard has no such %', case p_kind when 'bed' then 'bed' else 'tree hole' end using errcode = 'PT404';
  end if;
end;
$$;

create or replace function aotd.farm_plot(p_character uuid, p_kind text, p_slot int) returns aotd.farm_plots
language plpgsql volatile security definer set search_path = '' as $$
declare v_p aotd.farm_plots;
begin
  perform aotd.farm_place(p_character, p_kind, p_slot);
  select * into v_p from aotd.farm_plots where character_id = p_character and kind = p_kind and slot = p_slot for update;
  if not found then raise exception 'nothing grows there' using errcode = 'PT404'; end if;
  return v_p;
end;
$$;

-- An animal of theirs; p_state: 'led', 'yard' (there, and not waiting for room) or null (any).
create or replace function aotd.farm_animal(p_character uuid, p_id bigint, p_state text) returns aotd.farm_animals
language plpgsql volatile security definer set search_path = '' as $$
declare v_a aotd.farm_animals;
begin
  select * into v_a from aotd.farm_animals where id = p_id and character_id = p_character for update;
  if not found then raise exception 'you have no such animal' using errcode = 'PT404'; end if;
  if p_state = 'led' and v_a.state <> 'led' then raise exception '% is not on your lead', v_a.name using errcode = 'PT409'; end if;
  if p_state = 'yard' and v_a.state <> 'yard' then raise exception 'put % in your pasture first', v_a.name using errcode = 'PT409'; end if;
  if p_state = 'yard' and v_a.rested_at is not null then raise exception '% is waiting until your yard has the room', v_a.name using errcode = 'PT409'; end if;
  return v_a;
end;
$$;

-- One of a thing out of the bag (the bag only), off the smallest stack. Says which row and what is left on it.
create or replace function aotd.farm_take(p_character uuid, p_def text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_i aotd.items;
begin
  select * into v_i from aotd.items where owner_id = p_character and container = 'bag' and def_id = p_def order by qty, slot limit 1 for update;
  if not found then
    raise exception 'you need a % in your bag', (select name from aotd.item_defs where id = p_def) using errcode = 'PT409';
  end if;
  if v_i.qty <= 1 then delete from aotd.items where id = v_i.id;
  else update aotd.items set qty = qty - 1 where id = v_i.id; end if;
  return jsonb_build_object('def', p_def, 'qty', 1, 'item', v_i.id, 'left', v_i.qty - 1);
end;
$$;

-- Refuses unless p_n bag slots are free, whatever stacks there are. Asked before the roll.
create or replace function aotd.farm_room(p_character uuid, p_n int) returns void
language plpgsql stable security definer set search_path = '' as $$
declare v_free int;
begin
  select count(*) into v_free from generate_series(0, aotd.bag_slots(p_character) - 1) g
   where not exists (select 1 from aotd.items i where i.owner_id = p_character and i.container = 'bag' and i.slot = g);
  if v_free = 0 then raise exception 'your bag is full' using errcode = 'PT409'; end if;
  if v_free < p_n then raise exception 'you need % free bag slots', p_n using errcode = 'PT409'; end if;
end;
$$;

-- Into the bag as the farmer's own loot (as a catch is): one entry of got.
create or replace function aotd.farm_give(p_character uuid, p_def text, p_qty int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_i aotd.items;
begin
  perform set_config('aotd.looter', p_character::text, true);
  v_i := aotd.give_row(p_character, p_def, p_qty);
  perform set_config('aotd.looter', '', true);
  return jsonb_build_object('def', p_def, 'qty', p_qty, 'item', aotd.item_json(v_i));
end;
$$;

-- The skill-up, and the answer of a call something came of.
create or replace function aotd.farm_done(p_character uuid, p_req int, p_got jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_was int := aotd.skill_of(p_character, 'farming'); v_is int;
begin
  perform aotd.gather_skill_up(p_character, 'farming', p_req);
  v_is := aotd.skill_of(p_character, 'farming');
  perform aotd.farm_settle(p_character);
  return aotd.farm_json(p_character) || jsonb_build_object('got', p_got, 'skill', v_is, 'skill_up', v_is > v_was);
end;
$$;

create or replace function aotd.farm_state(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true);
begin
  v_c := aotd.farm_begin(v_c.id, true);      -- anybody may look at their yard
  return aotd.farm_json(v_c.id);
end;
$$;

create or replace function aotd.farm_plant(p_character uuid, p_kind text, p_slot int, p_item text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true); v_p aotd.farm_plants; v_took jsonb; v_now timestamptz := aotd.farm_now();
begin
  v_c := aotd.farm_begin(v_c.id);
  select * into v_p from aotd.farm_plants where item = p_item;
  if not found then raise exception 'that does not grow' using errcode = 'PT400'; end if;
  perform aotd.farm_place(v_c.id, p_kind, p_slot);
  if (v_p.kind = 'tree') <> (p_kind = 'tree') then
    raise exception '%', case when v_p.kind = 'tree' then 'a sapling goes in a tree hole' else 'that goes in a bed' end using errcode = 'PT409';
  end if;
  if aotd.skill_of(v_c.id, 'farming') < v_p.req then raise exception 'needs farming %', v_p.req using errcode = 'PT409'; end if;
  if exists (select 1 from aotd.farm_plots where character_id = v_c.id and kind = p_kind and slot = p_slot) then
    raise exception 'something is already growing there' using errcode = 'PT409';
  end if;
  v_took := aotd.farm_take(v_c.id, v_p.item);
  insert into aotd.farm_plots (character_id, kind, slot, crop, planted_at, ready_at)
  values (v_c.id, p_kind, p_slot, v_p.crop, v_now, v_now + make_interval(secs => v_p.grow_secs));
  return aotd.farm_json(v_c.id) || jsonb_build_object('took', v_took);
end;
$$;

create or replace function aotd.farm_water(p_character uuid, p_kind text, p_slot int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true); v_p aotd.farm_plots; v_now timestamptz := aotd.farm_now();
begin
  v_c := aotd.farm_begin(v_c.id);
  v_p := aotd.farm_plot(v_c.id, p_kind, p_slot);
  if v_p.ready_at <= v_now then raise exception 'it is ripe: there is nothing left to water' using errcode = 'PT409'; end if;
  if v_p.watered then raise exception 'you have watered it already' using errcode = 'PT409'; end if;
  update aotd.farm_plots set watered = true,
         ready_at = v_now + make_interval(secs => round(extract(epoch from v_p.ready_at - v_now) * 1000 * (1 - (aotd.farm_cfg() ->> 'water_cut')::numeric))::float8 / 1000)
   where character_id = v_c.id and kind = p_kind and slot = p_slot;
  return aotd.farm_json(v_c.id);
end;
$$;

create or replace function aotd.farm_compost(p_character uuid, p_kind text, p_slot int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true); v_p aotd.farm_plots; v_took jsonb;
begin
  v_c := aotd.farm_begin(v_c.id);
  v_p := aotd.farm_plot(v_c.id, p_kind, p_slot);
  if v_p.compost then raise exception 'there is compost dug in already' using errcode = 'PT409'; end if;
  v_took := aotd.farm_take(v_c.id, 'farm_compost');
  update aotd.farm_plots set compost = true where character_id = v_c.id and kind = p_kind and slot = p_slot;
  return aotd.farm_json(v_c.id) || jsonb_build_object('took', v_took);
end;
$$;

-- js/farming.js harvestOf
create or replace function aotd.farm_harvest(p_character uuid, p_kind text, p_slot int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_p aotd.farm_plots; v_k aotd.farm_plants; v_now timestamptz := aotd.farm_now(); v_got jsonb; v_qty int;
begin
  v_c := aotd.farm_begin(v_c.id);
  v_p := aotd.farm_plot(v_c.id, p_kind, p_slot);
  if v_p.ready_at > v_now then raise exception 'it is not ripe yet' using errcode = 'PT409'; end if;
  select * into strict v_k from aotd.farm_plants where crop = v_p.crop;
  perform aotd.farm_room(v_c.id, case when v_k.seed_back > 0 then 2 else 1 end);
  if v_k.kind = 'tree' then
    update aotd.farm_plots set grown = true, watered = false, compost = false, planted_at = v_now, ready_at = v_now + make_interval(secs => v_k.regrow_secs)
     where character_id = v_c.id and kind = p_kind and slot = p_slot;
  else
    delete from aotd.farm_plots where character_id = v_c.id and kind = p_kind and slot = p_slot;
  end if;
  v_qty := v_k.yield_min + floor(random() * (v_k.yield_max - v_k.yield_min + 1))::int + case when v_p.compost then (aotd.farm_cfg() ->> 'compost_bonus')::int else 0 end;
  v_got := jsonb_build_array(aotd.farm_give(v_c.id, v_k.crop, v_qty));
  if random() < v_k.seed_back then v_got := v_got || jsonb_build_array(aotd.farm_give(v_c.id, v_k.item, 1)); end if;
  return aotd.farm_done(v_c.id, v_k.req, v_got);
end;
$$;

create or replace function aotd.farm_uproot(p_character uuid, p_kind text, p_slot int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true); v_p aotd.farm_plots;
begin
  v_c := aotd.farm_begin(v_c.id);
  v_p := aotd.farm_plot(v_c.id, p_kind, p_slot);
  delete from aotd.farm_plots where character_id = v_c.id and kind = v_p.kind and slot = v_p.slot;
  perform aotd.farm_settle(v_c.id);
  return aotd.farm_json(v_c.id);
end;
$$;

create or replace function aotd.farm_catch(p_character uuid, p_animal text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_k jsonb := aotd.farm_cfg() -> 'animals' -> p_animal; v_took jsonb; v_last timestamptz;
begin
  v_c := aotd.farm_begin(v_c.id);
  if v_k is null then raise exception 'nobody keeps those' using errcode = 'PT400'; end if;
  if exists (select 1 from aotd.farm_animals where character_id = v_c.id and state = 'led') then
    raise exception 'you already lead an animal' using errcode = 'PT409';
  end if;
  select caught_at into v_last from aotd.farm_clock where character_id = v_c.id for update;
  if v_last is not null and now() - v_last < make_interval(secs => (aotd.farm_cfg() ->> 'catch_secs')::float8) then
    raise exception 'the herd is still wary of you' using errcode = 'PT429';
  end if;
  v_took := aotd.farm_take(v_c.id, 'livestock_lead');
  insert into aotd.farm_animals (character_id, kind, name, state) values (v_c.id, p_animal, v_k ->> 'name', 'led');
  insert into aotd.farm_clock (character_id, caught_at) values (v_c.id, now())
  on conflict (character_id) do update set caught_at = excluded.caught_at;
  return aotd.farm_json(v_c.id) || jsonb_build_object('took', v_took);
end;
$$;

-- An animal's name as typed, or its kind's own when there is none.
create or replace function aotd.farm_name(p_name text, p_kind text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_name text := btrim(coalesce(p_name, '')); v_max int := (aotd.farm_cfg() ->> 'name_max')::int;
begin
  if v_name = '' then return aotd.farm_cfg() -> 'animals' -> p_kind ->> 'name'; end if;
  if char_length(v_name) > v_max or v_name !~ '^[A-Za-z0-9 ''.!-]+$' then
    raise exception 'names are 1 to % letters or numbers', v_max using errcode = 'PT400';
  end if;
  return v_name;
end;
$$;

create or replace function aotd.farm_house(p_character uuid, p_id bigint, p_name text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_a aotd.farm_animals; v_cap int; v_slot int; v_now timestamptz := aotd.farm_now();
begin
  v_c := aotd.farm_begin(v_c.id);
  v_a := aotd.farm_animal(v_c.id, p_id, 'led');
  v_cap := (select animals from aotd.farm_yard(v_c.id));
  select g into v_slot from generate_series(0, v_cap - 1) g
   where not exists (select 1 from aotd.farm_animals a where a.character_id = v_c.id and a.slot = g) order by g limit 1;
  if v_slot is null then raise exception 'your pasture is full' using errcode = 'PT409'; end if;
  update aotd.farm_animals set state = 'yard', slot = v_slot, name = case when btrim(coalesce(p_name, '')) = '' then name else aotd.farm_name(p_name, kind) end,
         fed_until = v_now + make_interval(secs => (aotd.farm_cfg() ->> 'feed_secs')::float8),
         ready_at = v_now + make_interval(secs => (aotd.farm_cfg() -> 'animals' -> v_a.kind ->> 'secs')::float8)
   where id = v_a.id;
  return aotd.farm_json(v_c.id);
end;
$$;

-- js/farming.js fedAt: a hungry animal starts its wait again; one that is content or has something ready keeps its clock
create or replace function aotd.farm_feed(p_character uuid, p_id bigint, p_item text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true); v_a aotd.farm_animals; v_took jsonb; v_now timestamptz := aotd.farm_now();
begin
  v_c := aotd.farm_begin(v_c.id);
  v_a := aotd.farm_animal(v_c.id, p_id, 'yard');
  if not exists (select 1 from aotd.item_defs where id = p_item and (use = 'feed' or (source = 'farming' and use in ('root', 'crop')))) then
    raise exception '% will not eat that', v_a.name using errcode = 'PT409';
  end if;
  v_took := aotd.farm_take(v_c.id, p_item);
  update aotd.farm_animals set fed_until = v_now + make_interval(secs => (aotd.farm_cfg() ->> 'feed_secs')::float8),
         ready_at = case when ready_at is not null and (fed_until > v_now or (ready_at <= v_now and ready_at <= fed_until)) then ready_at
                         else v_now + make_interval(secs => (aotd.farm_cfg() -> 'animals' -> kind ->> 'secs')::float8) end
   where id = v_a.id;
  return aotd.farm_json(v_c.id) || jsonb_build_object('took', v_took);
end;
$$;

create or replace function aotd.farm_collect(p_character uuid, p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_a aotd.farm_animals; v_k jsonb; v_got jsonb; v_now timestamptz := aotd.farm_now();
begin
  v_c := aotd.farm_begin(v_c.id);
  v_a := aotd.farm_animal(v_c.id, p_id, 'yard');
  v_k := aotd.farm_cfg() -> 'animals' -> v_a.kind;
  if not (v_a.ready_at <= v_now and v_a.ready_at <= v_a.fed_until) then
    raise exception '%', case when v_a.fed_until > v_now then v_a.name || ' has nothing for you yet' else v_a.name || ' is hungry' end using errcode = 'PT409';
  end if;
  perform aotd.farm_room(v_c.id, 2);
  update aotd.farm_animals set ready_at = v_now + make_interval(secs => (v_k ->> 'secs')::float8) where id = v_a.id;
  v_got := jsonb_build_array(aotd.farm_give(v_c.id, v_k ->> 'makes', (v_k ->> 'min')::int + floor(random() * ((v_k ->> 'max')::int - (v_k ->> 'min')::int + 1))::int));
  if random() < (aotd.farm_cfg() ->> 'compost_chance')::float8 then v_got := v_got || jsonb_build_array(aotd.farm_give(v_c.id, 'farm_compost', 1)); end if;
  return aotd.farm_done(v_c.id, 0, v_got);
end;
$$;

create or replace function aotd.farm_rename(p_character uuid, p_id bigint, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true); v_a aotd.farm_animals;
begin
  v_c := aotd.farm_begin(v_c.id);
  v_a := aotd.farm_animal(v_c.id, p_id, null);
  update aotd.farm_animals set name = aotd.farm_name(p_name, kind) where id = v_a.id;
  return aotd.farm_json(v_c.id);
end;
$$;

-- For good: on the lead, in the yard or waiting for room.
create or replace function aotd.farm_release(p_character uuid, p_id bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true); v_a aotd.farm_animals;
begin
  v_c := aotd.farm_begin(v_c.id);
  v_a := aotd.farm_animal(v_c.id, p_id, null);
  delete from aotd.farm_animals where id = v_a.id;
  perform aotd.farm_settle(v_c.id);
  return aotd.farm_json(v_c.id);
end;
$$;

-- ---- grants: players call the twelve RPCs, nothing else here --------------------------------------------------------------
revoke all on function aotd.yard_cap(int, int), aotd.farm_yard(uuid), aotd.farm_now(), aotd.farm_ms(timestamptz),
  aotd.farm_cfg(), aotd.farm_settle(uuid), aotd.farm_moved(), aotd.farm_json(uuid),
  aotd.farm_begin(uuid, boolean), aotd.farm_place(uuid, text, int), aotd.farm_plot(uuid, text, int), aotd.farm_animal(uuid, bigint, text),
  aotd.farm_take(uuid, text), aotd.farm_room(uuid, int), aotd.farm_give(uuid, text, int), aotd.farm_done(uuid, int, jsonb),
  aotd.farm_name(text, text), aotd.farm_state(uuid), aotd.farm_plant(uuid, text, int, text), aotd.farm_water(uuid, text, int),
  aotd.farm_compost(uuid, text, int), aotd.farm_harvest(uuid, text, int), aotd.farm_uproot(uuid, text, int), aotd.farm_catch(uuid, text),
  aotd.farm_house(uuid, bigint, text), aotd.farm_feed(uuid, bigint, text), aotd.farm_collect(uuid, bigint), aotd.farm_rename(uuid, bigint, text),
  aotd.farm_release(uuid, bigint) from public, anon, authenticated;
grant execute on function aotd.yard_cap(int, int), aotd.farm_yard(uuid), aotd.farm_now(), aotd.farm_ms(timestamptz),
  aotd.farm_cfg(), aotd.farm_settle(uuid), aotd.farm_moved(), aotd.farm_json(uuid),
  aotd.farm_begin(uuid, boolean), aotd.farm_place(uuid, text, int), aotd.farm_plot(uuid, text, int), aotd.farm_animal(uuid, bigint, text),
  aotd.farm_take(uuid, text), aotd.farm_room(uuid, int), aotd.farm_give(uuid, text, int), aotd.farm_done(uuid, int, jsonb),
  aotd.farm_name(text, text), aotd.farm_state(uuid), aotd.farm_plant(uuid, text, int, text), aotd.farm_water(uuid, text, int),
  aotd.farm_compost(uuid, text, int), aotd.farm_harvest(uuid, text, int), aotd.farm_uproot(uuid, text, int), aotd.farm_catch(uuid, text),
  aotd.farm_house(uuid, bigint, text), aotd.farm_feed(uuid, bigint, text), aotd.farm_collect(uuid, bigint), aotd.farm_rename(uuid, bigint, text),
  aotd.farm_release(uuid, bigint) to service_role;
grant execute on function aotd.farm_state(uuid), aotd.farm_plant(uuid, text, int, text), aotd.farm_water(uuid, text, int), aotd.farm_compost(uuid, text, int),
  aotd.farm_harvest(uuid, text, int), aotd.farm_uproot(uuid, text, int), aotd.farm_catch(uuid, text), aotd.farm_house(uuid, bigint, text),
  aotd.farm_feed(uuid, bigint, text), aotd.farm_collect(uuid, bigint), aotd.farm_rename(uuid, bigint, text), aotd.farm_release(uuid, bigint) to authenticated;
notify pgrst, 'reload schema';
