-- Aisle of the Damned: follow-up to 20261218120000_aotd_mmo.sql. That file stays exactly as it was
-- applied (never edit it); everything that changed since lives here, and this file runs after it, on its
-- own (forageAIv2 applies migrations one at a time: never `supabase db push`). It is safe to run twice.
--
-- What it changes (aisle-of-the-damned/docs/BACKEND.md has the details):
--   * Levels and quest XP follow js/world.js, the one source of truth: aotd.level_for_xp walks
--     world.js XP_TO_LEVEL (seeded as config xp_to_level) where it used floor(sqrt(xp / 100)) + 1, and a
--     questline's xp_pct is a percent of world.js xpToLevel(level). World quests pay their own flat
--     world.js XP (the new quests.xp column) where they paid a percent of the character's level.
--   * Stack sizes come from js/items.js STACK_MAX (10 a slot, as the client's bag always had), where
--     item_defs.max_qty was 20 for goods and 200 for materials.
--   * turn_in_quest mints a quest's rewards where it only listed them: reward gear by items.js
--     questReward (green_starter_weapon, blue_choice_lvlN, epic_choice_lvlN, blue_dungeon_token), the
--     thirteen legendaries of js/story.js by items.js makeLegendary (the new aotd.legendaries table),
--     goods as stacks, and story items and the two legendaries that are not gear as rows in the new
--     aotd.unlocks table. A full bag refuses the turn-in whole, so nothing is half paid.
--   * Profession skill-ups follow js/items.js SKILL_UP (aotd.skill_up_chance): the old windows were
--     shorter than the gap to the next recipe level and gathering tier, so no profession could leave
--     its first tier. craft_item and gather_skill_up use it.
--   * The reference rows are regenerated from the game modules (tools/gen-backend-seed.mjs writes the
--     block between the GENERATED SEED markers below; tools/backend-check.mjs fails when it is stale).
--     The block in the first migration is frozen as applied and no longer the current one.
--   * Consumables are used through the server: aotd.use_consumable takes one off the stack and keeps
--     the cooldown of its category (items.js CONSUMABLE_USE, seeded as config consumable_use).
--   * The Bag of Holding On (an unlock): 27 bag slots where everyone else has 25, and a seventh
--     protected slot (characters.goods_slot, aotd.set_goods_slot) that keeps only goods and materials
--     through a PvP death; the killer is paid an insurer's bounty on what it kept.
--   * The Register of First Sale (an unlock): settle_shop counts it as a cashier that is always there
--     and its NPC customers tip, capped per house per day. Player purchases are untouched.
--   * Facts for the legendary chains: listings say how many days they have stood, houses say their
--     owner's level, and items remember who looted them (items.looted_by, stamped by claim_loot), so
--     a sale can be told to be of self-looted goods.

-- ---------------------------------------------------------------------------------------------------
-- Schema.
-- ---------------------------------------------------------------------------------------------------
alter table aotd.quests add column if not exists xp int not null default 0 check (xp >= 0);   -- flat XP (world.js quests)

-- The legendaries of js/story.js. base is the items.js base a gear legendary is built on; the register
-- and the bag have none (they are unlocks, not gear).
create table if not exists aotd.legendaries (
  id      text primary key,
  name    text not null check (char_length(name) between 1 and 80),
  class   text references aotd.classes (id),
  base    text references aotd.bases (id),
  slot    text not null,
  effect  text not null default ''
);

-- What a character has earned that is not an item in a bag: story items (qi_...) and the legendaries
-- that are not gear.
create table if not exists aotd.unlocks (
  character_id  uuid not null references aotd.characters (id) on delete cascade,
  id            text not null check (char_length(id) between 1 and 60),
  granted_at    timestamptz not null default now(),
  primary key (character_id, id)
);

alter table aotd.legendaries enable row level security;
alter table aotd.unlocks enable row level security;
revoke all on aotd.legendaries, aotd.unlocks from public, anon, authenticated;
grant select on aotd.legendaries, aotd.unlocks to authenticated;
grant all on aotd.legendaries, aotd.unlocks to service_role;
drop policy if exists legendaries_read on aotd.legendaries;
create policy legendaries_read on aotd.legendaries for select to authenticated using (true);
drop policy if exists unlocks_own on aotd.unlocks;
create policy unlocks_own on aotd.unlocks for select to authenticated
  using (exists (select 1 from aotd.characters c where c.id = character_id and c.user_id = (select auth.uid())));

-- Round 3 (see the end of the file for the functions).
-- The seventh protected slot of the Bag of Holding On: a bag slot that keeps goods and materials only.
alter table aotd.characters add column if not exists goods_slot smallint check (goods_slot is null or goods_slot between 0 and 26);
-- Who looted an item (claim_loot); null for everything made any other way. Trading does not clear it.
alter table aotd.items add column if not exists looted_by uuid references aotd.characters (id) on delete set null;
-- The Register of First Sale's tips: the UTC day they were last paid on and that day's total.
alter table aotd.houses add column if not exists tips_day date;
alter table aotd.houses add column if not exists tips_paid bigint not null default 0 check (tips_paid >= 0);
-- The ledger says whether the seller had looted the item themself.
alter table aotd.sales add column if not exists self_looted boolean not null default false;

-- Bag slots run to 26 now (the Bag of Holding On has 27); who may use 25 and 26 is aotd.bag_slots's
-- business, enforced by free_bag_slot and move_item. The first migration's check stopped at 24 and has
-- no name of its own, so it is found by what it says.
do $$
declare v_name text;
begin
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'aotd.items'::regclass and conname = 'items_container_slot') then
    for v_name in select conname from pg_catalog.pg_constraint
                   where conrelid = 'aotd.items'::regclass and contype = 'c'
                     and pg_catalog.pg_get_constraintdef(oid) like '%slot <= 24%' loop
      execute format('alter table aotd.items drop constraint %I', v_name);
    end loop;
    alter table aotd.items add constraint items_container_slot check (
         (container = 'bag'    and slot >= 0 and slot <= 26 and corpse_id is null)
      or (container = 'bank'   and slot >= 0 and slot <= 79 and corpse_id is null)
      or (container in ('equip', 'shelf') and slot is null and corpse_id is null)
      or (container = 'corpse' and slot is null and corpse_id is not null));
  end if;
end;
$$;

-- When each kind of consumable (potion, flask, ...) is ready again, per character.
create table if not exists aotd.consumable_cooldowns (
  character_id  uuid not null references aotd.characters (id) on delete cascade,
  category      text not null check (char_length(category) between 1 and 20),
  ready_at      timestamptz not null,
  primary key (character_id, category)
);
alter table aotd.consumable_cooldowns enable row level security;
revoke all on aotd.consumable_cooldowns from public, anon, authenticated;
grant select on aotd.consumable_cooldowns to authenticated;
grant all on aotd.consumable_cooldowns to service_role;
drop policy if exists consumable_cooldowns_own on aotd.consumable_cooldowns;
create policy consumable_cooldowns_own on aotd.consumable_cooldowns for select to authenticated
  using (exists (select 1 from aotd.characters c where c.id = character_id and c.user_id = (select auth.uid())));

-- BEGIN GENERATED SEED (tools/gen-backend-seed.mjs; do not edit by hand)
insert into aotd.config (key, value) values
  ('max_level', '25'::jsonb),
  ('max_craft_skill', '500'::jsonb),
  ('max_gather_skill', '300'::jsonb),
  ('vendor_rate', '0.15'::jsonb),
  ('pvp_drop_bonus', '0.3'::jsonb),
  ('q_low', '[30,25,20,13,8,4]'::jsonb),
  ('q_high', '[4,9,16,24,27,20]'::jsonb),
  ('group_size', '6'::jsonb),
  ('xp_to_level', '[150,280,450,690,980,1320,1710,2150,2640,3240,3900,4620,5400,6320,7310,8370,9500,10700,11970,13420,14950,16560,18250,20150]'::jsonb),
  ('skill_up', '{"craft":{"window":60,"floor":0.05},"gather":{"window":80,"floor":0.05}}'::jsonb),
  ('stack_max', '{"good":10,"mat":10,"consumable":10}'::jsonb),
  ('reward_prefix', '{"uncommon":"Trusty","rare":"Commended","epic":"Honored"}'::jsonb),
  ('legendary_stat_mult', '0.8708'::jsonb),
  ('consumable_use', '{"heal":{"category":"potion","cooldown":45,"duration":0},"buff":{"category":"elixir","cooldown":0,"duration":600},"poison":{"category":"poison","cooldown":0,"duration":600,"dotSecs":6,"tick":2,"tickShare":0.5},"damage":{"category":"flask","cooldown":30,"duration":0,"range":22,"radius":4}}'::jsonb),
  ('bag_slots_holding_on', '27'::jsonb),
  ('goods_slot_bounty', '0.1'::jsonb),
  ('register_tip', '{"pct":0.03,"capPerDay":300}'::jsonb)
on conflict (key) do update set value = excluded.value;

insert into aotd.races (id, name, home) values
  ('hearthfolk', 'Hearthfolk', 'The Breadbasket Vale'),
  ('mosskin', 'Mosskin', 'Sporewood'),
  ('brassborn', 'Brassborn', 'The Cogspire Mountains'),
  ('tuskling', 'Tusklings', 'The Rootlands Steppe'),
  ('glimmerfae', 'Glimmerfae', 'The Lanternmere Isles')
on conflict (id) do update set name = excluded.name, home = excluded.home;

insert into aotd.classes (id, name, roles, armor, primary_stats, main_hand, off_hand, ranged, instrument, uses, scale) values
  ('bouncer', 'Bouncer', '{"tank","melee"}', 'plate', '{"str","sta"}', '{"sword","mace"}', '{"shield"}', '{}', '{}', '{"str":3,"sta":4,"armor":1.5,"attack_power":1,"crit":0.7,"haste":0.5,"resist_cc":1}'::jsonb, '{}'::jsonb),
  ('butcher', 'Butcher', '{"tank","warrior","melee"}', 'plate', '{"str","sta"}', '{"great_weapon"}', '{}', '{}', '{}', '{"str":4,"sta":2,"attack_power":2,"crit":1.5,"haste":1,"resist_cc":0.7}'::jsonb, '{}'::jsonb),
  ('shift_lead', 'Shift Lead', '{"tank","hybrid","melee"}', 'plate', '{"str","wis"}', '{"sword","mace"}', '{"shield"}', '{}', '{}', '{"str":3,"wis":2.5,"sta":2,"attack_power":0.7,"healing_power":1,"crit":0.5,"haste":0.5,"resist_cc":0.8,"armor":0.5}'::jsonb, '{"healing_power":0.5}'::jsonb),
  ('shoplifter', 'Shoplifter', '{"rogue","stealth","melee"}', 'leather', '{"agi"}', '{"dagger","sword"}', '{"dagger"}', '{}', '{}', '{"agi":4,"sta":2,"attack_power":2,"crit":1.5,"haste":1.2,"resist_cc":0.7}'::jsonb, '{}'::jsonb),
  ('stocker', 'Stocker', '{"ranged","physical"}', 'leather', '{"agi"}', '{"dagger","sword"}', '{}', '{"bow","thrown"}', '{}', '{"agi":4,"sta":2,"attack_power":2,"crit":1.5,"haste":1.2,"resist_cc":0.5}'::jsonb, '{}'::jsonb),
  ('greeter', 'Greeter', '{"support","bard","healer"}', 'leather', '{"wis","cha"}', '{"dagger","mace"}', '{}', '{}', '{"lute","horn","drum"}', '{"wis":3,"cha":3.5,"sta":2,"healing_power":1.2,"haste":1.2,"crit":0.5,"resist_cc":0.7}'::jsonb, '{}'::jsonb),
  ('mender', 'Mender', '{"healer","support"}', 'mail', '{"wis"}', '{"mace","wand"}', '{"relic"}', '{}', '{}', '{"wis":4,"sta":2,"healing_power":3,"crit":1,"haste":1,"resist_cc":0.7}'::jsonb, '{}'::jsonb),
  ('wrangler', 'Wrangler', '{"pet","ranged"}', 'mail', '{"agi","wis"}', '{"great_weapon"}', '{}', '{"bow","thrown"}', '{}', '{"agi":3.5,"wis":2,"sta":2,"attack_power":2,"crit":1,"haste":1,"resist_cc":0.5}'::jsonb, '{}'::jsonb),
  ('hexer', 'Hexer', '{"caster","nuker"}', 'cloth', '{"int"}', '{"staff","wand"}', '{"tome"}', '{}', '{}', '{"int":4,"sta":2,"spell_power":3,"crit":1.2,"haste":1.2,"resist_cc":0.7}'::jsonb, '{}'::jsonb),
  ('auditor', 'Auditor', '{"caster","control"}', 'cloth', '{"int"}', '{"wand"}', '{"tome"}', '{}', '{}', '{"int":4,"sta":2,"spell_power":2.5,"crit":1,"haste":1.5,"resist_cc":1}'::jsonb, '{}'::jsonb)
on conflict (id) do update set name = excluded.name, roles = excluded.roles, armor = excluded.armor, primary_stats = excluded.primary_stats, main_hand = excluded.main_hand, off_hand = excluded.off_hand, ranged = excluded.ranged, instrument = excluded.instrument, uses = excluded.uses, scale = excluded.scale;

insert into aotd.stat_cost (stat, cost) values
  ('str', 1),
  ('agi', 1),
  ('int', 1),
  ('wis', 1),
  ('cha', 1),
  ('sta', 0.8),
  ('armor', 0.1),
  ('attack_power', 0.5),
  ('spell_power', 0.6),
  ('healing_power', 0.5),
  ('crit', 1.6),
  ('haste', 1.6),
  ('resist_cc', 1.6)
on conflict (stat) do update set cost = excluded.cost;

insert into aotd.rarities (id, ord, lines, budget, value, crafted_only) values
  ('poor', 0, 0, 0.6, 0.25, false),
  ('common', 1, 1, 1, 1, false),
  ('uncommon', 2, 2, 1.25, 2.2, false),
  ('rare', 3, 3, 1.55, 5, false),
  ('epic', 4, 4, 1.9, 12, false),
  ('legendary', 5, 5, 2.4, 30, false),
  ('masterwork', 6, 4, 2, 18, true)
on conflict (id) do update set ord = excluded.ord, lines = excluded.lines, budget = excluded.budget, value = excluded.value, crafted_only = excluded.crafted_only;

insert into aotd.quality (q, mult, extra, extra2, rarity) values
  (94, 1, 0, 0, 'uncommon'),
  (95, 1.01, 0, 0, 'uncommon'),
  (96, 1.02, 0, 0, 'rare'),
  (97, 1.03, 0, 0, 'rare'),
  (98, 1.04, 0, 0, 'rare'),
  (99, 1.05, 0.3, 0, 'rare'),
  (100, 1.1, 0.5, 0, 'masterwork'),
  (101, 1.15, 1, 0.25, 'masterwork')
on conflict (q) do update set mult = excluded.mult, extra = excluded.extra, extra2 = excluded.extra2, rarity = excluded.rarity;

insert into aotd.weapon_types (id, slot, hands, kind, offhand_ok, weight) values
  ('sword', 'main_hand', 1, 'melee', false, 1),
  ('mace', 'main_hand', 1, 'melee', false, 1),
  ('dagger', 'main_hand', 1, 'melee', true, 0.9),
  ('great_weapon', 'main_hand', 2, 'melee', false, 1.6),
  ('wand', 'main_hand', 1, 'caster', false, 1),
  ('staff', 'main_hand', 2, 'caster', false, 1.6),
  ('shield', 'off_hand', 1, 'shield', false, 0.6),
  ('tome', 'off_hand', 1, 'caster', false, 0.6),
  ('relic', 'off_hand', 1, 'holy', false, 0.6),
  ('bow', 'ranged', 2, 'ranged', false, 0.7),
  ('thrown', 'ranged', 1, 'ranged', false, 0.7),
  ('lute', 'instrument', 1, 'instrument', false, 1),
  ('horn', 'instrument', 1, 'instrument', false, 1),
  ('drum', 'instrument', 1, 'instrument', false, 1)
on conflict (id) do update set slot = excluded.slot, hands = excluded.hands, kind = excluded.kind, offhand_ok = excluded.offhand_ok, weight = excluded.weight;

insert into aotd.bases (id, kind, armor_type, jewel, weapon_type, slot, slot_weight) values
  ('cloth_head', 'armor', 'cloth', null, null, 'head', 0.9),
  ('cloth_shoulders', 'armor', 'cloth', null, null, 'shoulders', 0.75),
  ('cloth_chest', 'armor', 'cloth', null, null, 'chest', 1),
  ('cloth_hands', 'armor', 'cloth', null, null, 'hands', 0.7),
  ('cloth_waist', 'armor', 'cloth', null, null, 'waist', 0.7),
  ('cloth_legs', 'armor', 'cloth', null, null, 'legs', 1),
  ('cloth_feet', 'armor', 'cloth', null, null, 'feet', 0.7),
  ('leather_head', 'armor', 'leather', null, null, 'head', 0.9),
  ('leather_shoulders', 'armor', 'leather', null, null, 'shoulders', 0.75),
  ('leather_chest', 'armor', 'leather', null, null, 'chest', 1),
  ('leather_hands', 'armor', 'leather', null, null, 'hands', 0.7),
  ('leather_waist', 'armor', 'leather', null, null, 'waist', 0.7),
  ('leather_legs', 'armor', 'leather', null, null, 'legs', 1),
  ('leather_feet', 'armor', 'leather', null, null, 'feet', 0.7),
  ('mail_head', 'armor', 'mail', null, null, 'head', 0.9),
  ('mail_shoulders', 'armor', 'mail', null, null, 'shoulders', 0.75),
  ('mail_chest', 'armor', 'mail', null, null, 'chest', 1),
  ('mail_hands', 'armor', 'mail', null, null, 'hands', 0.7),
  ('mail_waist', 'armor', 'mail', null, null, 'waist', 0.7),
  ('mail_legs', 'armor', 'mail', null, null, 'legs', 1),
  ('mail_feet', 'armor', 'mail', null, null, 'feet', 0.7),
  ('plate_head', 'armor', 'plate', null, null, 'head', 0.9),
  ('plate_shoulders', 'armor', 'plate', null, null, 'shoulders', 0.75),
  ('plate_chest', 'armor', 'plate', null, null, 'chest', 1),
  ('plate_hands', 'armor', 'plate', null, null, 'hands', 0.7),
  ('plate_waist', 'armor', 'plate', null, null, 'waist', 0.7),
  ('plate_legs', 'armor', 'plate', null, null, 'legs', 1),
  ('plate_feet', 'armor', 'plate', null, null, 'feet', 0.7),
  ('neck', 'jewel', null, 'neck', null, 'neck', 0.6),
  ('ring', 'jewel', null, 'ring', null, 'ring_1', 0.6),
  ('trinket', 'jewel', null, 'trinket', null, 'trinket', 0.7),
  ('sword', 'weapon', null, null, 'sword', 'main_hand', 1),
  ('mace', 'weapon', null, null, 'mace', 'main_hand', 1),
  ('dagger', 'weapon', null, null, 'dagger', 'main_hand', 0.9),
  ('great_weapon', 'weapon', null, null, 'great_weapon', 'main_hand', 1.6),
  ('wand', 'weapon', null, null, 'wand', 'main_hand', 1),
  ('staff', 'weapon', null, null, 'staff', 'main_hand', 1.6),
  ('shield', 'weapon', null, null, 'shield', 'off_hand', 0.6),
  ('tome', 'weapon', null, null, 'tome', 'off_hand', 0.6),
  ('relic', 'weapon', null, null, 'relic', 'off_hand', 0.6),
  ('bow', 'weapon', null, null, 'bow', 'ranged', 0.7),
  ('thrown', 'weapon', null, null, 'thrown', 'ranged', 0.7),
  ('lute', 'weapon', null, null, 'lute', 'instrument', 1),
  ('horn', 'weapon', null, null, 'horn', 'instrument', 1),
  ('drum', 'weapon', null, null, 'drum', 'instrument', 1)
on conflict (id) do update set kind = excluded.kind, armor_type = excluded.armor_type, jewel = excluded.jewel, weapon_type = excluded.weapon_type, slot = excluded.slot, slot_weight = excluded.slot_weight;

insert into aotd.item_defs (id, name, kind, fair, tier, source, use, reagent, effect, stat, potency_base, potency_per, max_qty) values
  ('slime_jelly', 'Slime Jelly', 'goods', 12, null, 'drop', null, 'slime_gel', null, null, null, null, 10),
  ('bat_wings', 'Bat Wings', 'goods', 18, null, 'drop', null, 'wing_membrane', null, null, null, null, 10),
  ('mushroom_caps', 'Mushroom Caps', 'goods', 10, null, 'drop', null, 'spore_powder', null, null, null, null, 10),
  ('bone_meal', 'Bone Meal', 'goods', 15, null, 'drop', null, 'bone_dust', null, null, null, null, 10),
  ('ecto_soda', 'Ectoplasm Soda', 'goods', 25, null, 'drop', null, 'ecto_essence', null, null, null, null, 10),
  ('dragon_pepper', 'Dragon Pepper', 'goods', 40, null, 'drop', null, 'pepper_oil', null, null, null, null, 10),
  ('mimic_teeth', 'Mimic Teeth', 'goods', 60, null, 'drop', null, 'mimic_enamel', null, null, null, null, 10),
  ('rat_tails', 'Rat Tails (by the dozen)', 'goods', 6, null, 'drop', null, null, null, null, null, null, 10),
  ('flour_sacks', 'Flour Sacks', 'goods', 8, null, 'drop', null, null, null, null, null, null, 10),
  ('crow_eggs', 'Crowbird Eggs', 'goods', 9, null, 'drop', null, null, null, null, null, null, 10),
  ('honeycomb', 'Wasp Honeycomb', 'goods', 14, null, 'drop', null, null, null, null, null, null, 10),
  ('spore_flour', 'Spore Flour', 'goods', 13, null, 'drop', null, null, null, null, null, null, 10),
  ('gear_grease', 'Gearbox Grease', 'goods', 16, null, 'drop', null, null, null, null, null, null, 10),
  ('clockwork_springs', 'Clockwork Springs', 'goods', 22, null, 'drop', null, null, null, null, null, null, 10),
  ('truffles', 'Boar Truffles', 'goods', 30, null, 'drop', null, null, null, null, null, null, 10),
  ('thorn_jerky', 'Thornhog Jerky', 'goods', 19, null, 'drop', null, null, null, null, null, null, 10),
  ('glow_nectar', 'Glowfly Nectar', 'goods', 20, null, 'drop', null, null, null, null, null, null, 10),
  ('lantern_oil', 'Lantern Oil', 'goods', 12, null, 'drop', null, null, null, null, null, null, 10),
  ('kelp_crisps', 'Reef Kelp Crisps', 'goods', 11, null, 'drop', null, null, null, null, null, null, 10),
  ('sea_salt', 'Lanternmere Sea Salt', 'goods', 9, null, 'drop', null, null, null, null, null, null, 10),
  ('fae_gossamer', 'Fae Gossamer', 'goods', 35, null, 'drop', null, null, null, null, null, null, 10),
  ('woodland_honey', 'Middling Honey', 'goods', 16, null, 'drop', null, null, null, null, null, null, 10),
  ('contraband_candy', 'Contraband Candy', 'goods', 28, null, 'drop', null, null, null, null, null, null, 10),
  ('grey_lint', 'Grey Lint', 'goods', 14, null, 'drop', null, null, null, null, null, null, 10),
  ('orchard_cider', 'Wilted Cider', 'goods', 26, null, 'drop', null, null, null, null, null, null, 10),
  ('dust_fluff', 'Dust Bunny Fluff', 'goods', 20, null, 'drop', null, null, null, null, null, null, 10),
  ('frost_cream', 'Yeti Cream', 'goods', 32, null, 'drop', null, null, null, null, null, null, 10),
  ('ice_cubes', 'Everfrost Cubes', 'goods', 38, null, 'drop', null, null, null, null, null, null, 10),
  ('mire_eels', 'Mire Eels', 'goods', 30, null, 'drop', null, null, null, null, null, null, 10),
  ('ember_coals', 'Ember Briquettes', 'goods', 34, null, 'drop', null, null, null, null, null, null, 10),
  ('vanishing_crumbs', 'Vanishing Crumbs', 'goods', 45, null, 'drop', null, null, null, null, null, null, 10),
  ('crater_glass', 'Crater Glass', 'goods', 55, null, 'drop', null, null, null, null, null, null, 10),
  ('golden_coupon', 'Gilded Coupon', 'goods', 120, null, 'drop', null, null, null, null, null, null, 10),
  ('cellar_thyme', 'Cellar Thyme', 'material', 3, 1, 'herbalism', 'herb', null, null, null, null, null, 10),
  ('sporecap_sage', 'Sporecap Sage', 'material', 6, 2, 'herbalism', 'herb', null, null, null, null, null, 10),
  ('gravebloom', 'Gravebloom', 'material', 11, 3, 'herbalism', 'herb', null, null, null, null, null, 10),
  ('emberleaf', 'Emberleaf', 'material', 18, 4, 'herbalism', 'herb', null, null, null, null, null, 10),
  ('frostmint', 'Frostmint', 'material', 28, 5, 'herbalism', 'herb', null, null, null, null, null, 10),
  ('crate_pine', 'Crate Pine', 'material', 3, 1, 'herbalism', 'wood', null, null, null, null, null, 10),
  ('mossbark', 'Mossbark', 'material', 6, 2, 'herbalism', 'wood', null, null, null, null, null, 10),
  ('boneash_wood', 'Bone-Ash Wood', 'material', 11, 3, 'herbalism', 'wood', null, null, null, null, null, 10),
  ('ember_oak', 'Ember Oak', 'material', 18, 4, 'herbalism', 'wood', null, null, null, null, null, 10),
  ('lanternwood', 'Lanternwood', 'material', 28, 5, 'herbalism', 'wood', null, null, null, null, null, 10),
  ('tin_scrap', 'Tin Scrap', 'material', 3, 1, 'mining', 'ore', null, null, null, null, null, 10),
  ('copper_coil', 'Copper Coil', 'material', 6, 2, 'mining', 'ore', null, null, null, null, null, 10),
  ('iron_rebar', 'Iron Rebar', 'material', 11, 3, 'mining', 'ore', null, null, null, null, null, 10),
  ('emberite_ore', 'Emberite Ore', 'material', 18, 4, 'mining', 'ore', null, null, null, null, null, 10),
  ('frostsilver_ore', 'Frostsilver Ore', 'material', 28, 5, 'mining', 'ore', null, null, null, null, null, 10),
  ('cloudy_quartz', 'Cloudy Quartz', 'material', 9, 1, 'mining', 'gem', null, null, null, null, null, 10),
  ('spore_amber', 'Spore Amber', 'material', 18, 2, 'mining', 'gem', null, null, null, null, null, 10),
  ('bone_opal', 'Bone Opal', 'material', 33, 3, 'mining', 'gem', null, null, null, null, null, 10),
  ('fire_garnet', 'Fire Garnet', 'material', 54, 4, 'mining', 'gem', null, null, null, null, null, 10),
  ('frost_sapphire', 'Frost Sapphire', 'material', 84, 5, 'mining', 'gem', null, null, null, null, null, 10),
  ('scrappy_hide', 'Scrappy Hide', 'material', 3, 1, 'skinning', 'hide', null, null, null, null, null, 10),
  ('spongy_hide', 'Spongy Hide', 'material', 6, 2, 'skinning', 'hide', null, null, null, null, null, 10),
  ('grave_hide', 'Grave Hide', 'material', 11, 3, 'skinning', 'hide', null, null, null, null, null, 10),
  ('scorched_hide', 'Scorched Hide', 'material', 18, 4, 'skinning', 'hide', null, null, null, null, null, 10),
  ('frostfur_hide', 'Frostfur Hide', 'material', 28, 5, 'skinning', 'hide', null, null, null, null, null, 10),
  ('burlap_scrap', 'Burlap Scrap', 'material', 3, 1, 'drop', 'cloth', null, null, null, null, null, 10),
  ('linen_scrap', 'Linen Scrap', 'material', 6, 2, 'drop', 'cloth', null, null, null, null, null, 10),
  ('velvet_scrap', 'Velvet Scrap', 'material', 11, 3, 'drop', 'cloth', null, null, null, null, null, 10),
  ('spidersilk', 'Spidersilk', 'material', 18, 4, 'drop', 'cloth', null, null, null, null, null, 10),
  ('moonweave', 'Moonweave', 'material', 28, 5, 'drop', 'cloth', null, null, null, null, null, 10),
  ('sinew', 'Sinew String', 'material', 4, 0, 'skinning', 'string', null, null, null, null, null, 10),
  ('glimmer_dust', 'Glimmer Dust', 'material', 8, 0, 'salvage', 'dust', null, null, null, null, null, 10),
  ('markdown_essence', 'Essence of Markdown', 'material', 25, 0, 'salvage', 'essence', null, null, null, null, null, 10),
  ('clearance_crystal', 'Clearance Crystal', 'material', 70, 0, 'salvage', 'crystal', null, null, null, null, null, 10),
  ('slime_gel', 'Slime Gel', 'material', 5, 1, 'salvage', 'reagent', null, null, null, null, null, 10),
  ('wing_membrane', 'Wing Membrane', 'material', 7, 1, 'salvage', 'reagent', null, null, null, null, null, 10),
  ('spore_powder', 'Spore Powder', 'material', 5, 2, 'salvage', 'reagent', null, null, null, null, null, 10),
  ('bone_dust', 'Bone Dust', 'material', 6, 3, 'salvage', 'reagent', null, null, null, null, null, 10),
  ('ecto_essence', 'Ecto Essence', 'material', 10, 3, 'salvage', 'reagent', null, null, null, null, null, 10),
  ('pepper_oil', 'Pepper Oil', 'material', 16, 4, 'salvage', 'reagent', null, null, null, null, null, 10),
  ('mimic_enamel', 'Mimic Enamel', 'material', 24, 5, 'salvage', 'reagent', null, null, null, null, null, 10),
  ('thread', 'Spool of Thread', 'material', 1, 0, 'vendor', 'thread', null, null, null, null, null, 10),
  ('vial', 'Empty Vial', 'material', 1, 0, 'vendor', 'vial', null, null, null, null, null, 10),
  ('flux', 'Smithing Flux', 'material', 2, 0, 'vendor', 'flux', null, null, null, null, null, 10),
  ('varnish', 'Luthier Varnish', 'material', 2, 0, 'vendor', 'varnish', null, null, null, null, null, 10),
  ('healing_tonic', 'Restock Tonic', 'consumable', 1, null, 'craft', null, null, 'heal', null, 40, 18, 10),
  ('vigor_elixir', 'Double-Shift Elixir', 'consumable', 1, null, 'craft', null, null, 'buff', 'sta', 3, 1.2, 10),
  ('focus_draught', 'Fine-Print Draught', 'consumable', 1, null, 'craft', null, null, 'buff', 'int', 3, 1.2, 10),
  ('calm_soda', 'Calm-Down Soda', 'consumable', 1, null, 'craft', null, null, 'buff', 'resist_cc', 4, 1.5, 10),
  ('shiv_poison', 'Clearance Poison', 'consumable', 1, null, 'craft', null, null, 'poison', null, 6, 2.5, 10),
  ('pepper_bomb', 'Pepper Spray Flask', 'consumable', 1, null, 'craft', null, null, 'damage', null, 30, 12, 10)
on conflict (id) do update set name = excluded.name, kind = excluded.kind, fair = excluded.fair, tier = excluded.tier, source = excluded.source, use = excluded.use, reagent = excluded.reagent, effect = excluded.effect, stat = excluded.stat, potency_base = excluded.potency_base, potency_per = excluded.potency_per, max_qty = excluded.max_qty;

insert into aotd.recipes (id, profession, name, level, req_skill, output_kind, output_base, output_id, mats, yields, mat_cost) values
  ('armorsmith:plate_head:1', 'armorsmith', 'Tin-Can Hard Hat', 1, 0, 'gear', 'plate_head', null, '[{"id":"tin_scrap","qty":5},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 20),
  ('armorsmith:plate_head:4', 'armorsmith', 'Tin-Can Hard Hat', 4, 45, 'gear', 'plate_head', null, '[{"id":"tin_scrap","qty":5},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 20),
  ('armorsmith:plate_head:7', 'armorsmith', 'Shopping-Cart Hard Hat', 7, 90, 'gear', 'plate_head', null, '[{"id":"copper_coil","qty":5},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 38),
  ('armorsmith:plate_head:10', 'armorsmith', 'Shopping-Cart Hard Hat', 10, 135, 'gear', 'plate_head', null, '[{"id":"copper_coil","qty":5},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 46),
  ('armorsmith:plate_head:13', 'armorsmith', 'Freezer-Door Hard Hat', 13, 180, 'gear', 'plate_head', null, '[{"id":"iron_rebar","qty":5},{"id":"grave_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 76),
  ('armorsmith:plate_head:16', 'armorsmith', 'Forklift-Forged Hard Hat', 16, 225, 'gear', 'plate_head', null, '[{"id":"emberite_ore","qty":5},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 118),
  ('armorsmith:plate_head:19', 'armorsmith', 'Forklift-Forged Hard Hat', 19, 270, 'gear', 'plate_head', null, '[{"id":"emberite_ore","qty":5},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 159),
  ('armorsmith:plate_head:22', 'armorsmith', 'Vault-Grade Hard Hat', 22, 315, 'gear', 'plate_head', null, '[{"id":"frostsilver_ore","qty":5},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 219),
  ('armorsmith:plate_head:25', 'armorsmith', 'Vault-Grade Hard Hat', 25, 360, 'gear', 'plate_head', null, '[{"id":"frostsilver_ore","qty":5},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 219),
  ('armorsmith:plate_shoulders:1', 'armorsmith', 'Tin-Can Pauldrons', 1, 0, 'gear', 'plate_shoulders', null, '[{"id":"tin_scrap","qty":5},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 20),
  ('armorsmith:plate_shoulders:4', 'armorsmith', 'Tin-Can Pauldrons', 4, 45, 'gear', 'plate_shoulders', null, '[{"id":"tin_scrap","qty":5},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 20),
  ('armorsmith:plate_shoulders:7', 'armorsmith', 'Shopping-Cart Pauldrons', 7, 90, 'gear', 'plate_shoulders', null, '[{"id":"copper_coil","qty":5},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 38),
  ('armorsmith:plate_shoulders:10', 'armorsmith', 'Shopping-Cart Pauldrons', 10, 135, 'gear', 'plate_shoulders', null, '[{"id":"copper_coil","qty":5},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 46),
  ('armorsmith:plate_shoulders:13', 'armorsmith', 'Freezer-Door Pauldrons', 13, 180, 'gear', 'plate_shoulders', null, '[{"id":"iron_rebar","qty":5},{"id":"grave_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 76),
  ('armorsmith:plate_shoulders:16', 'armorsmith', 'Forklift-Forged Pauldrons', 16, 225, 'gear', 'plate_shoulders', null, '[{"id":"emberite_ore","qty":5},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 118),
  ('armorsmith:plate_shoulders:19', 'armorsmith', 'Forklift-Forged Pauldrons', 19, 270, 'gear', 'plate_shoulders', null, '[{"id":"emberite_ore","qty":5},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 159),
  ('armorsmith:plate_shoulders:22', 'armorsmith', 'Vault-Grade Pauldrons', 22, 315, 'gear', 'plate_shoulders', null, '[{"id":"frostsilver_ore","qty":5},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 219),
  ('armorsmith:plate_shoulders:25', 'armorsmith', 'Vault-Grade Pauldrons', 25, 360, 'gear', 'plate_shoulders', null, '[{"id":"frostsilver_ore","qty":5},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 219),
  ('armorsmith:plate_chest:1', 'armorsmith', 'Tin-Can Breastplate', 1, 0, 'gear', 'plate_chest', null, '[{"id":"tin_scrap","qty":6},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 23),
  ('armorsmith:plate_chest:4', 'armorsmith', 'Tin-Can Breastplate', 4, 45, 'gear', 'plate_chest', null, '[{"id":"tin_scrap","qty":6},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 23),
  ('armorsmith:plate_chest:7', 'armorsmith', 'Shopping-Cart Breastplate', 7, 90, 'gear', 'plate_chest', null, '[{"id":"copper_coil","qty":6},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 44),
  ('armorsmith:plate_chest:10', 'armorsmith', 'Shopping-Cart Breastplate', 10, 135, 'gear', 'plate_chest', null, '[{"id":"copper_coil","qty":6},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 52),
  ('armorsmith:plate_chest:13', 'armorsmith', 'Freezer-Door Breastplate', 13, 180, 'gear', 'plate_chest', null, '[{"id":"iron_rebar","qty":6},{"id":"grave_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 87),
  ('armorsmith:plate_chest:16', 'armorsmith', 'Forklift-Forged Breastplate', 16, 225, 'gear', 'plate_chest', null, '[{"id":"emberite_ore","qty":6},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 136),
  ('armorsmith:plate_chest:19', 'armorsmith', 'Forklift-Forged Breastplate', 19, 270, 'gear', 'plate_chest', null, '[{"id":"emberite_ore","qty":6},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 177),
  ('armorsmith:plate_chest:22', 'armorsmith', 'Vault-Grade Breastplate', 22, 315, 'gear', 'plate_chest', null, '[{"id":"frostsilver_ore","qty":6},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 247),
  ('armorsmith:plate_chest:25', 'armorsmith', 'Vault-Grade Breastplate', 25, 360, 'gear', 'plate_chest', null, '[{"id":"frostsilver_ore","qty":6},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 247),
  ('armorsmith:plate_hands:1', 'armorsmith', 'Tin-Can Gauntlets', 1, 0, 'gear', 'plate_hands', null, '[{"id":"tin_scrap","qty":4},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 17),
  ('armorsmith:plate_hands:4', 'armorsmith', 'Tin-Can Gauntlets', 4, 45, 'gear', 'plate_hands', null, '[{"id":"tin_scrap","qty":4},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 17),
  ('armorsmith:plate_hands:7', 'armorsmith', 'Shopping-Cart Gauntlets', 7, 90, 'gear', 'plate_hands', null, '[{"id":"copper_coil","qty":4},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 32),
  ('armorsmith:plate_hands:10', 'armorsmith', 'Shopping-Cart Gauntlets', 10, 135, 'gear', 'plate_hands', null, '[{"id":"copper_coil","qty":4},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 40),
  ('armorsmith:plate_hands:13', 'armorsmith', 'Freezer-Door Gauntlets', 13, 180, 'gear', 'plate_hands', null, '[{"id":"iron_rebar","qty":4},{"id":"grave_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 65),
  ('armorsmith:plate_hands:16', 'armorsmith', 'Forklift-Forged Gauntlets', 16, 225, 'gear', 'plate_hands', null, '[{"id":"emberite_ore","qty":4},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 100),
  ('armorsmith:plate_hands:19', 'armorsmith', 'Forklift-Forged Gauntlets', 19, 270, 'gear', 'plate_hands', null, '[{"id":"emberite_ore","qty":4},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 141),
  ('armorsmith:plate_hands:22', 'armorsmith', 'Vault-Grade Gauntlets', 22, 315, 'gear', 'plate_hands', null, '[{"id":"frostsilver_ore","qty":4},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 191),
  ('armorsmith:plate_hands:25', 'armorsmith', 'Vault-Grade Gauntlets', 25, 360, 'gear', 'plate_hands', null, '[{"id":"frostsilver_ore","qty":4},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 191),
  ('armorsmith:plate_waist:1', 'armorsmith', 'Tin-Can Girdle', 1, 0, 'gear', 'plate_waist', null, '[{"id":"tin_scrap","qty":4},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 17),
  ('armorsmith:plate_waist:4', 'armorsmith', 'Tin-Can Girdle', 4, 45, 'gear', 'plate_waist', null, '[{"id":"tin_scrap","qty":4},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 17),
  ('armorsmith:plate_waist:7', 'armorsmith', 'Shopping-Cart Girdle', 7, 90, 'gear', 'plate_waist', null, '[{"id":"copper_coil","qty":4},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 32),
  ('armorsmith:plate_waist:10', 'armorsmith', 'Shopping-Cart Girdle', 10, 135, 'gear', 'plate_waist', null, '[{"id":"copper_coil","qty":4},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 40),
  ('armorsmith:plate_waist:13', 'armorsmith', 'Freezer-Door Girdle', 13, 180, 'gear', 'plate_waist', null, '[{"id":"iron_rebar","qty":4},{"id":"grave_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 65),
  ('armorsmith:plate_waist:16', 'armorsmith', 'Forklift-Forged Girdle', 16, 225, 'gear', 'plate_waist', null, '[{"id":"emberite_ore","qty":4},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 100),
  ('armorsmith:plate_waist:19', 'armorsmith', 'Forklift-Forged Girdle', 19, 270, 'gear', 'plate_waist', null, '[{"id":"emberite_ore","qty":4},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 141),
  ('armorsmith:plate_waist:22', 'armorsmith', 'Vault-Grade Girdle', 22, 315, 'gear', 'plate_waist', null, '[{"id":"frostsilver_ore","qty":4},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 191),
  ('armorsmith:plate_waist:25', 'armorsmith', 'Vault-Grade Girdle', 25, 360, 'gear', 'plate_waist', null, '[{"id":"frostsilver_ore","qty":4},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 191),
  ('armorsmith:plate_legs:1', 'armorsmith', 'Tin-Can Greaves', 1, 0, 'gear', 'plate_legs', null, '[{"id":"tin_scrap","qty":6},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 23),
  ('armorsmith:plate_legs:4', 'armorsmith', 'Tin-Can Greaves', 4, 45, 'gear', 'plate_legs', null, '[{"id":"tin_scrap","qty":6},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 23),
  ('armorsmith:plate_legs:7', 'armorsmith', 'Shopping-Cart Greaves', 7, 90, 'gear', 'plate_legs', null, '[{"id":"copper_coil","qty":6},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 44),
  ('armorsmith:plate_legs:10', 'armorsmith', 'Shopping-Cart Greaves', 10, 135, 'gear', 'plate_legs', null, '[{"id":"copper_coil","qty":6},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 52),
  ('armorsmith:plate_legs:13', 'armorsmith', 'Freezer-Door Greaves', 13, 180, 'gear', 'plate_legs', null, '[{"id":"iron_rebar","qty":6},{"id":"grave_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 87),
  ('armorsmith:plate_legs:16', 'armorsmith', 'Forklift-Forged Greaves', 16, 225, 'gear', 'plate_legs', null, '[{"id":"emberite_ore","qty":6},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 136),
  ('armorsmith:plate_legs:19', 'armorsmith', 'Forklift-Forged Greaves', 19, 270, 'gear', 'plate_legs', null, '[{"id":"emberite_ore","qty":6},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 177),
  ('armorsmith:plate_legs:22', 'armorsmith', 'Vault-Grade Greaves', 22, 315, 'gear', 'plate_legs', null, '[{"id":"frostsilver_ore","qty":6},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 247),
  ('armorsmith:plate_legs:25', 'armorsmith', 'Vault-Grade Greaves', 25, 360, 'gear', 'plate_legs', null, '[{"id":"frostsilver_ore","qty":6},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 247),
  ('armorsmith:plate_feet:1', 'armorsmith', 'Tin-Can Steel-Toes', 1, 0, 'gear', 'plate_feet', null, '[{"id":"tin_scrap","qty":4},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 17),
  ('armorsmith:plate_feet:4', 'armorsmith', 'Tin-Can Steel-Toes', 4, 45, 'gear', 'plate_feet', null, '[{"id":"tin_scrap","qty":4},{"id":"scrappy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 17),
  ('armorsmith:plate_feet:7', 'armorsmith', 'Shopping-Cart Steel-Toes', 7, 90, 'gear', 'plate_feet', null, '[{"id":"copper_coil","qty":4},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 32),
  ('armorsmith:plate_feet:10', 'armorsmith', 'Shopping-Cart Steel-Toes', 10, 135, 'gear', 'plate_feet', null, '[{"id":"copper_coil","qty":4},{"id":"spongy_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 40),
  ('armorsmith:plate_feet:13', 'armorsmith', 'Freezer-Door Steel-Toes', 13, 180, 'gear', 'plate_feet', null, '[{"id":"iron_rebar","qty":4},{"id":"grave_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 65),
  ('armorsmith:plate_feet:16', 'armorsmith', 'Forklift-Forged Steel-Toes', 16, 225, 'gear', 'plate_feet', null, '[{"id":"emberite_ore","qty":4},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 100),
  ('armorsmith:plate_feet:19', 'armorsmith', 'Forklift-Forged Steel-Toes', 19, 270, 'gear', 'plate_feet', null, '[{"id":"emberite_ore","qty":4},{"id":"scorched_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 141),
  ('armorsmith:plate_feet:22', 'armorsmith', 'Vault-Grade Steel-Toes', 22, 315, 'gear', 'plate_feet', null, '[{"id":"frostsilver_ore","qty":4},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 191),
  ('armorsmith:plate_feet:25', 'armorsmith', 'Vault-Grade Steel-Toes', 25, 360, 'gear', 'plate_feet', null, '[{"id":"frostsilver_ore","qty":4},{"id":"frostfur_hide","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 191),
  ('armorsmith:mail_head:1', 'armorsmith', 'Chain-Link Coif', 1, 0, 'gear', 'mail_head', null, '[{"id":"tin_scrap","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 18),
  ('armorsmith:mail_head:4', 'armorsmith', 'Chain-Link Coif', 4, 45, 'gear', 'mail_head', null, '[{"id":"tin_scrap","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 18),
  ('armorsmith:mail_head:7', 'armorsmith', 'Copper-Coil Coif', 7, 90, 'gear', 'mail_head', null, '[{"id":"copper_coil","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 30),
  ('armorsmith:mail_head:10', 'armorsmith', 'Copper-Coil Coif', 10, 135, 'gear', 'mail_head', null, '[{"id":"copper_coil","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 38),
  ('armorsmith:mail_head:13', 'armorsmith', 'Ironlink Coif', 13, 180, 'gear', 'mail_head', null, '[{"id":"iron_rebar","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 58),
  ('armorsmith:mail_head:16', 'armorsmith', 'Emberlink Coif', 16, 225, 'gear', 'mail_head', null, '[{"id":"emberite_ore","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 86),
  ('armorsmith:mail_head:19', 'armorsmith', 'Emberlink Coif', 19, 270, 'gear', 'mail_head', null, '[{"id":"emberite_ore","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 127),
  ('armorsmith:mail_head:22', 'armorsmith', 'Frostsilver Coif', 22, 315, 'gear', 'mail_head', null, '[{"id":"frostsilver_ore","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 167),
  ('armorsmith:mail_head:25', 'armorsmith', 'Frostsilver Coif', 25, 360, 'gear', 'mail_head', null, '[{"id":"frostsilver_ore","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 167),
  ('armorsmith:mail_shoulders:1', 'armorsmith', 'Chain-Link Mantle', 1, 0, 'gear', 'mail_shoulders', null, '[{"id":"tin_scrap","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 18),
  ('armorsmith:mail_shoulders:4', 'armorsmith', 'Chain-Link Mantle', 4, 45, 'gear', 'mail_shoulders', null, '[{"id":"tin_scrap","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 18),
  ('armorsmith:mail_shoulders:7', 'armorsmith', 'Copper-Coil Mantle', 7, 90, 'gear', 'mail_shoulders', null, '[{"id":"copper_coil","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 30),
  ('armorsmith:mail_shoulders:10', 'armorsmith', 'Copper-Coil Mantle', 10, 135, 'gear', 'mail_shoulders', null, '[{"id":"copper_coil","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 38),
  ('armorsmith:mail_shoulders:13', 'armorsmith', 'Ironlink Mantle', 13, 180, 'gear', 'mail_shoulders', null, '[{"id":"iron_rebar","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 58),
  ('armorsmith:mail_shoulders:16', 'armorsmith', 'Emberlink Mantle', 16, 225, 'gear', 'mail_shoulders', null, '[{"id":"emberite_ore","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 86),
  ('armorsmith:mail_shoulders:19', 'armorsmith', 'Emberlink Mantle', 19, 270, 'gear', 'mail_shoulders', null, '[{"id":"emberite_ore","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 127),
  ('armorsmith:mail_shoulders:22', 'armorsmith', 'Frostsilver Mantle', 22, 315, 'gear', 'mail_shoulders', null, '[{"id":"frostsilver_ore","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 167),
  ('armorsmith:mail_shoulders:25', 'armorsmith', 'Frostsilver Mantle', 25, 360, 'gear', 'mail_shoulders', null, '[{"id":"frostsilver_ore","qty":4},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 167),
  ('armorsmith:mail_chest:1', 'armorsmith', 'Chain-Link Hauberk', 1, 0, 'gear', 'mail_chest', null, '[{"id":"tin_scrap","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 21),
  ('armorsmith:mail_chest:4', 'armorsmith', 'Chain-Link Hauberk', 4, 45, 'gear', 'mail_chest', null, '[{"id":"tin_scrap","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 21),
  ('armorsmith:mail_chest:7', 'armorsmith', 'Copper-Coil Hauberk', 7, 90, 'gear', 'mail_chest', null, '[{"id":"copper_coil","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 36),
  ('armorsmith:mail_chest:10', 'armorsmith', 'Copper-Coil Hauberk', 10, 135, 'gear', 'mail_chest', null, '[{"id":"copper_coil","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 44),
  ('armorsmith:mail_chest:13', 'armorsmith', 'Ironlink Hauberk', 13, 180, 'gear', 'mail_chest', null, '[{"id":"iron_rebar","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 69),
  ('armorsmith:mail_chest:16', 'armorsmith', 'Emberlink Hauberk', 16, 225, 'gear', 'mail_chest', null, '[{"id":"emberite_ore","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 104),
  ('armorsmith:mail_chest:19', 'armorsmith', 'Emberlink Hauberk', 19, 270, 'gear', 'mail_chest', null, '[{"id":"emberite_ore","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 145),
  ('armorsmith:mail_chest:22', 'armorsmith', 'Frostsilver Hauberk', 22, 315, 'gear', 'mail_chest', null, '[{"id":"frostsilver_ore","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 195),
  ('armorsmith:mail_chest:25', 'armorsmith', 'Frostsilver Hauberk', 25, 360, 'gear', 'mail_chest', null, '[{"id":"frostsilver_ore","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 195),
  ('armorsmith:mail_hands:1', 'armorsmith', 'Chain-Link Grips', 1, 0, 'gear', 'mail_hands', null, '[{"id":"tin_scrap","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 15),
  ('armorsmith:mail_hands:4', 'armorsmith', 'Chain-Link Grips', 4, 45, 'gear', 'mail_hands', null, '[{"id":"tin_scrap","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 15),
  ('armorsmith:mail_hands:7', 'armorsmith', 'Copper-Coil Grips', 7, 90, 'gear', 'mail_hands', null, '[{"id":"copper_coil","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 24),
  ('armorsmith:mail_hands:10', 'armorsmith', 'Copper-Coil Grips', 10, 135, 'gear', 'mail_hands', null, '[{"id":"copper_coil","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 32),
  ('armorsmith:mail_hands:13', 'armorsmith', 'Ironlink Grips', 13, 180, 'gear', 'mail_hands', null, '[{"id":"iron_rebar","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 47),
  ('armorsmith:mail_hands:16', 'armorsmith', 'Emberlink Grips', 16, 225, 'gear', 'mail_hands', null, '[{"id":"emberite_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 68),
  ('armorsmith:mail_hands:19', 'armorsmith', 'Emberlink Grips', 19, 270, 'gear', 'mail_hands', null, '[{"id":"emberite_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 109),
  ('armorsmith:mail_hands:22', 'armorsmith', 'Frostsilver Grips', 22, 315, 'gear', 'mail_hands', null, '[{"id":"frostsilver_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 139),
  ('armorsmith:mail_hands:25', 'armorsmith', 'Frostsilver Grips', 25, 360, 'gear', 'mail_hands', null, '[{"id":"frostsilver_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 139),
  ('armorsmith:mail_waist:1', 'armorsmith', 'Chain-Link Chain Belt', 1, 0, 'gear', 'mail_waist', null, '[{"id":"tin_scrap","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 15),
  ('armorsmith:mail_waist:4', 'armorsmith', 'Chain-Link Chain Belt', 4, 45, 'gear', 'mail_waist', null, '[{"id":"tin_scrap","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 15),
  ('armorsmith:mail_waist:7', 'armorsmith', 'Copper-Coil Chain Belt', 7, 90, 'gear', 'mail_waist', null, '[{"id":"copper_coil","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 24),
  ('armorsmith:mail_waist:10', 'armorsmith', 'Copper-Coil Chain Belt', 10, 135, 'gear', 'mail_waist', null, '[{"id":"copper_coil","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 32),
  ('armorsmith:mail_waist:13', 'armorsmith', 'Ironlink Chain Belt', 13, 180, 'gear', 'mail_waist', null, '[{"id":"iron_rebar","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 47),
  ('armorsmith:mail_waist:16', 'armorsmith', 'Emberlink Chain Belt', 16, 225, 'gear', 'mail_waist', null, '[{"id":"emberite_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 68),
  ('armorsmith:mail_waist:19', 'armorsmith', 'Emberlink Chain Belt', 19, 270, 'gear', 'mail_waist', null, '[{"id":"emberite_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 109),
  ('armorsmith:mail_waist:22', 'armorsmith', 'Frostsilver Chain Belt', 22, 315, 'gear', 'mail_waist', null, '[{"id":"frostsilver_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 139),
  ('armorsmith:mail_waist:25', 'armorsmith', 'Frostsilver Chain Belt', 25, 360, 'gear', 'mail_waist', null, '[{"id":"frostsilver_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 139),
  ('armorsmith:mail_legs:1', 'armorsmith', 'Chain-Link Leggings', 1, 0, 'gear', 'mail_legs', null, '[{"id":"tin_scrap","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 21),
  ('armorsmith:mail_legs:4', 'armorsmith', 'Chain-Link Leggings', 4, 45, 'gear', 'mail_legs', null, '[{"id":"tin_scrap","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 21),
  ('armorsmith:mail_legs:7', 'armorsmith', 'Copper-Coil Leggings', 7, 90, 'gear', 'mail_legs', null, '[{"id":"copper_coil","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 36),
  ('armorsmith:mail_legs:10', 'armorsmith', 'Copper-Coil Leggings', 10, 135, 'gear', 'mail_legs', null, '[{"id":"copper_coil","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 44),
  ('armorsmith:mail_legs:13', 'armorsmith', 'Ironlink Leggings', 13, 180, 'gear', 'mail_legs', null, '[{"id":"iron_rebar","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 69),
  ('armorsmith:mail_legs:16', 'armorsmith', 'Emberlink Leggings', 16, 225, 'gear', 'mail_legs', null, '[{"id":"emberite_ore","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 104),
  ('armorsmith:mail_legs:19', 'armorsmith', 'Emberlink Leggings', 19, 270, 'gear', 'mail_legs', null, '[{"id":"emberite_ore","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 145),
  ('armorsmith:mail_legs:22', 'armorsmith', 'Frostsilver Leggings', 22, 315, 'gear', 'mail_legs', null, '[{"id":"frostsilver_ore","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 195),
  ('armorsmith:mail_legs:25', 'armorsmith', 'Frostsilver Leggings', 25, 360, 'gear', 'mail_legs', null, '[{"id":"frostsilver_ore","qty":5},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 195),
  ('armorsmith:mail_feet:1', 'armorsmith', 'Chain-Link Treads', 1, 0, 'gear', 'mail_feet', null, '[{"id":"tin_scrap","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 15),
  ('armorsmith:mail_feet:4', 'armorsmith', 'Chain-Link Treads', 4, 45, 'gear', 'mail_feet', null, '[{"id":"tin_scrap","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 15),
  ('armorsmith:mail_feet:7', 'armorsmith', 'Copper-Coil Treads', 7, 90, 'gear', 'mail_feet', null, '[{"id":"copper_coil","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1}]'::jsonb, 1, 24),
  ('armorsmith:mail_feet:10', 'armorsmith', 'Copper-Coil Treads', 10, 135, 'gear', 'mail_feet', null, '[{"id":"copper_coil","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 32),
  ('armorsmith:mail_feet:13', 'armorsmith', 'Ironlink Treads', 13, 180, 'gear', 'mail_feet', null, '[{"id":"iron_rebar","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 47),
  ('armorsmith:mail_feet:16', 'armorsmith', 'Emberlink Treads', 16, 225, 'gear', 'mail_feet', null, '[{"id":"emberite_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 68),
  ('armorsmith:mail_feet:19', 'armorsmith', 'Emberlink Treads', 19, 270, 'gear', 'mail_feet', null, '[{"id":"emberite_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 109),
  ('armorsmith:mail_feet:22', 'armorsmith', 'Frostsilver Treads', 22, 315, 'gear', 'mail_feet', null, '[{"id":"frostsilver_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 139),
  ('armorsmith:mail_feet:25', 'armorsmith', 'Frostsilver Treads', 25, 360, 'gear', 'mail_feet', null, '[{"id":"frostsilver_ore","qty":3},{"id":"sinew","qty":1},{"id":"flux","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 139),
  ('weaponsmith:sword:1', 'weaponsmith', 'Shelf-Edge Blade', 1, 0, 'gear', 'sword', null, '[{"id":"tin_scrap","qty":5},{"id":"crate_pine","qty":1},{"id":"scrappy_hide","qty":1}]'::jsonb, 1, 21),
  ('weaponsmith:sword:4', 'weaponsmith', 'Shelf-Edge Blade', 4, 45, 'gear', 'sword', null, '[{"id":"tin_scrap","qty":5},{"id":"crate_pine","qty":1},{"id":"scrappy_hide","qty":1}]'::jsonb, 1, 21),
  ('weaponsmith:sword:7', 'weaponsmith', 'Bread Saber', 7, 90, 'gear', 'sword', null, '[{"id":"copper_coil","qty":5},{"id":"mossbark","qty":1},{"id":"spongy_hide","qty":1}]'::jsonb, 1, 42),
  ('weaponsmith:sword:10', 'weaponsmith', 'Bread Saber', 10, 135, 'gear', 'sword', null, '[{"id":"copper_coil","qty":5},{"id":"mossbark","qty":1},{"id":"spongy_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 50),
  ('weaponsmith:sword:13', 'weaponsmith', 'Cleaver-Sword', 13, 180, 'gear', 'sword', null, '[{"id":"iron_rebar","qty":5},{"id":"boneash_wood","qty":1},{"id":"grave_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 85),
  ('weaponsmith:sword:16', 'weaponsmith', 'Emberbrand', 16, 225, 'gear', 'sword', null, '[{"id":"emberite_ore","qty":5},{"id":"ember_oak","qty":1},{"id":"scorched_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 134),
  ('weaponsmith:sword:19', 'weaponsmith', 'Emberbrand', 19, 270, 'gear', 'sword', null, '[{"id":"emberite_ore","qty":5},{"id":"ember_oak","qty":1},{"id":"scorched_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 175),
  ('weaponsmith:sword:22', 'weaponsmith', 'Frostcut Saber', 22, 315, 'gear', 'sword', null, '[{"id":"frostsilver_ore","qty":5},{"id":"lanternwood","qty":1},{"id":"frostfur_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 245),
  ('weaponsmith:sword:25', 'weaponsmith', 'Frostcut Saber', 25, 360, 'gear', 'sword', null, '[{"id":"frostsilver_ore","qty":5},{"id":"lanternwood","qty":1},{"id":"frostfur_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 245),
  ('weaponsmith:mace:1', 'weaponsmith', 'Mop Handle', 1, 0, 'gear', 'mace', null, '[{"id":"tin_scrap","qty":5},{"id":"crate_pine","qty":1},{"id":"scrappy_hide","qty":1}]'::jsonb, 1, 21),
  ('weaponsmith:mace:4', 'weaponsmith', 'Mop Handle', 4, 45, 'gear', 'mace', null, '[{"id":"tin_scrap","qty":5},{"id":"crate_pine","qty":1},{"id":"scrappy_hide","qty":1}]'::jsonb, 1, 21),
  ('weaponsmith:mace:7', 'weaponsmith', 'Price-Gun Mace', 7, 90, 'gear', 'mace', null, '[{"id":"copper_coil","qty":5},{"id":"mossbark","qty":1},{"id":"spongy_hide","qty":1}]'::jsonb, 1, 42),
  ('weaponsmith:mace:10', 'weaponsmith', 'Price-Gun Mace', 10, 135, 'gear', 'mace', null, '[{"id":"copper_coil","qty":5},{"id":"mossbark","qty":1},{"id":"spongy_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 50),
  ('weaponsmith:mace:13', 'weaponsmith', 'Femur Club', 13, 180, 'gear', 'mace', null, '[{"id":"iron_rebar","qty":5},{"id":"boneash_wood","qty":1},{"id":"grave_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 85),
  ('weaponsmith:mace:16', 'weaponsmith', 'Furnace Hammer', 16, 225, 'gear', 'mace', null, '[{"id":"emberite_ore","qty":5},{"id":"ember_oak","qty":1},{"id":"scorched_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 134),
  ('weaponsmith:mace:19', 'weaponsmith', 'Furnace Hammer', 19, 270, 'gear', 'mace', null, '[{"id":"emberite_ore","qty":5},{"id":"ember_oak","qty":1},{"id":"scorched_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 175),
  ('weaponsmith:mace:22', 'weaponsmith', 'Frozen Tenderizer', 22, 315, 'gear', 'mace', null, '[{"id":"frostsilver_ore","qty":5},{"id":"lanternwood","qty":1},{"id":"frostfur_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 245),
  ('weaponsmith:mace:25', 'weaponsmith', 'Frozen Tenderizer', 25, 360, 'gear', 'mace', null, '[{"id":"frostsilver_ore","qty":5},{"id":"lanternwood","qty":1},{"id":"frostfur_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 245),
  ('weaponsmith:dagger:1', 'weaponsmith', 'Box Cutter', 1, 0, 'gear', 'dagger', null, '[{"id":"tin_scrap","qty":4},{"id":"crate_pine","qty":1},{"id":"scrappy_hide","qty":1}]'::jsonb, 1, 18),
  ('weaponsmith:dagger:4', 'weaponsmith', 'Box Cutter', 4, 45, 'gear', 'dagger', null, '[{"id":"tin_scrap","qty":4},{"id":"crate_pine","qty":1},{"id":"scrappy_hide","qty":1}]'::jsonb, 1, 18),
  ('weaponsmith:dagger:7', 'weaponsmith', 'Paring Knife', 7, 90, 'gear', 'dagger', null, '[{"id":"copper_coil","qty":4},{"id":"mossbark","qty":1},{"id":"spongy_hide","qty":1}]'::jsonb, 1, 36),
  ('weaponsmith:dagger:10', 'weaponsmith', 'Paring Knife', 10, 135, 'gear', 'dagger', null, '[{"id":"copper_coil","qty":4},{"id":"mossbark","qty":1},{"id":"spongy_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 44),
  ('weaponsmith:dagger:13', 'weaponsmith', 'Bone Shiv', 13, 180, 'gear', 'dagger', null, '[{"id":"iron_rebar","qty":4},{"id":"boneash_wood","qty":1},{"id":"grave_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 74),
  ('weaponsmith:dagger:16', 'weaponsmith', 'Ember Stiletto', 16, 225, 'gear', 'dagger', null, '[{"id":"emberite_ore","qty":4},{"id":"ember_oak","qty":1},{"id":"scorched_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 116),
  ('weaponsmith:dagger:19', 'weaponsmith', 'Ember Stiletto', 19, 270, 'gear', 'dagger', null, '[{"id":"emberite_ore","qty":4},{"id":"ember_oak","qty":1},{"id":"scorched_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 157),
  ('weaponsmith:dagger:22', 'weaponsmith', 'Icicle Dirk', 22, 315, 'gear', 'dagger', null, '[{"id":"frostsilver_ore","qty":4},{"id":"lanternwood","qty":1},{"id":"frostfur_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 217),
  ('weaponsmith:dagger:25', 'weaponsmith', 'Icicle Dirk', 25, 360, 'gear', 'dagger', null, '[{"id":"frostsilver_ore","qty":4},{"id":"lanternwood","qty":1},{"id":"frostfur_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 217),
  ('weaponsmith:great_weapon:1', 'weaponsmith', 'Pallet Axe', 1, 0, 'gear', 'great_weapon', null, '[{"id":"tin_scrap","qty":8},{"id":"crate_pine","qty":1},{"id":"scrappy_hide","qty":1}]'::jsonb, 1, 30),
  ('weaponsmith:great_weapon:4', 'weaponsmith', 'Pallet Axe', 4, 45, 'gear', 'great_weapon', null, '[{"id":"tin_scrap","qty":8},{"id":"crate_pine","qty":1},{"id":"scrappy_hide","qty":1}]'::jsonb, 1, 30),
  ('weaponsmith:great_weapon:7', 'weaponsmith', 'Butcher Block Cleaver', 7, 90, 'gear', 'great_weapon', null, '[{"id":"copper_coil","qty":8},{"id":"mossbark","qty":1},{"id":"spongy_hide","qty":1}]'::jsonb, 1, 60),
  ('weaponsmith:great_weapon:10', 'weaponsmith', 'Butcher Block Cleaver', 10, 135, 'gear', 'great_weapon', null, '[{"id":"copper_coil","qty":8},{"id":"mossbark","qty":1},{"id":"spongy_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 68),
  ('weaponsmith:great_weapon:13', 'weaponsmith', 'Bone Reaver', 13, 180, 'gear', 'great_weapon', null, '[{"id":"iron_rebar","qty":8},{"id":"boneash_wood","qty":1},{"id":"grave_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 118),
  ('weaponsmith:great_weapon:16', 'weaponsmith', 'Forklift Tine', 16, 225, 'gear', 'great_weapon', null, '[{"id":"emberite_ore","qty":8},{"id":"ember_oak","qty":1},{"id":"scorched_hide","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 188),
  ('weaponsmith:great_weapon:19', 'weaponsmith', 'Forklift Tine', 19, 270, 'gear', 'great_weapon', null, '[{"id":"emberite_ore","qty":8},{"id":"ember_oak","qty":1},{"id":"scorched_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 229),
  ('weaponsmith:great_weapon:22', 'weaponsmith', 'Freezer Greataxe', 22, 315, 'gear', 'great_weapon', null, '[{"id":"frostsilver_ore","qty":8},{"id":"lanternwood","qty":1},{"id":"frostfur_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 329),
  ('weaponsmith:great_weapon:25', 'weaponsmith', 'Freezer Greataxe', 25, 360, 'gear', 'great_weapon', null, '[{"id":"frostsilver_ore","qty":8},{"id":"lanternwood","qty":1},{"id":"frostfur_hide","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 329),
  ('weaponsmith:shield:1', 'weaponsmith', 'Trash-Can Lid', 1, 0, 'gear', 'shield', null, '[{"id":"tin_scrap","qty":4},{"id":"crate_pine","qty":2}]'::jsonb, 1, 18),
  ('weaponsmith:shield:4', 'weaponsmith', 'Trash-Can Lid', 4, 45, 'gear', 'shield', null, '[{"id":"tin_scrap","qty":4},{"id":"crate_pine","qty":2}]'::jsonb, 1, 18),
  ('weaponsmith:shield:7', 'weaponsmith', 'Hubcap Buckler', 7, 90, 'gear', 'shield', null, '[{"id":"copper_coil","qty":4},{"id":"mossbark","qty":2}]'::jsonb, 1, 36),
  ('weaponsmith:shield:10', 'weaponsmith', 'Hubcap Buckler', 10, 135, 'gear', 'shield', null, '[{"id":"copper_coil","qty":4},{"id":"mossbark","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 44),
  ('weaponsmith:shield:13', 'weaponsmith', 'Bone Tower', 13, 180, 'gear', 'shield', null, '[{"id":"iron_rebar","qty":4},{"id":"boneash_wood","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 74),
  ('weaponsmith:shield:16', 'weaponsmith', 'Oven-Door Shield', 16, 225, 'gear', 'shield', null, '[{"id":"emberite_ore","qty":4},{"id":"ember_oak","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 116),
  ('weaponsmith:shield:19', 'weaponsmith', 'Oven-Door Shield', 19, 270, 'gear', 'shield', null, '[{"id":"emberite_ore","qty":4},{"id":"ember_oak","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 157),
  ('weaponsmith:shield:22', 'weaponsmith', 'Freezer-Door Bulwark', 22, 315, 'gear', 'shield', null, '[{"id":"frostsilver_ore","qty":4},{"id":"lanternwood","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 217),
  ('weaponsmith:shield:25', 'weaponsmith', 'Freezer-Door Bulwark', 25, 360, 'gear', 'shield', null, '[{"id":"frostsilver_ore","qty":4},{"id":"lanternwood","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 217),
  ('tailor:cloth_head:1', 'tailor', 'Paper-Bag Hairnet', 1, 0, 'gear', 'cloth_head', null, '[{"id":"burlap_scrap","qty":5},{"id":"thread","qty":2}]'::jsonb, 1, 17),
  ('tailor:cloth_head:4', 'tailor', 'Paper-Bag Hairnet', 4, 45, 'gear', 'cloth_head', null, '[{"id":"burlap_scrap","qty":5},{"id":"thread","qty":2}]'::jsonb, 1, 17),
  ('tailor:cloth_head:7', 'tailor', 'Dish-Towel Hairnet', 7, 90, 'gear', 'cloth_head', null, '[{"id":"linen_scrap","qty":5},{"id":"thread","qty":2}]'::jsonb, 1, 32),
  ('tailor:cloth_head:10', 'tailor', 'Dish-Towel Hairnet', 10, 135, 'gear', 'cloth_head', null, '[{"id":"linen_scrap","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 40),
  ('tailor:cloth_head:13', 'tailor', 'Velvet-Rope Hairnet', 13, 180, 'gear', 'cloth_head', null, '[{"id":"velvet_scrap","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 65),
  ('tailor:cloth_head:16', 'tailor', 'Spidersilk Hairnet', 16, 225, 'gear', 'cloth_head', null, '[{"id":"spidersilk","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 100),
  ('tailor:cloth_head:19', 'tailor', 'Spidersilk Hairnet', 19, 270, 'gear', 'cloth_head', null, '[{"id":"spidersilk","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 141),
  ('tailor:cloth_head:22', 'tailor', 'Moonweave Hairnet', 22, 315, 'gear', 'cloth_head', null, '[{"id":"moonweave","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 191),
  ('tailor:cloth_head:25', 'tailor', 'Moonweave Hairnet', 25, 360, 'gear', 'cloth_head', null, '[{"id":"moonweave","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 191),
  ('tailor:cloth_shoulders:1', 'tailor', 'Paper-Bag Shawl', 1, 0, 'gear', 'cloth_shoulders', null, '[{"id":"burlap_scrap","qty":5},{"id":"thread","qty":2}]'::jsonb, 1, 17),
  ('tailor:cloth_shoulders:4', 'tailor', 'Paper-Bag Shawl', 4, 45, 'gear', 'cloth_shoulders', null, '[{"id":"burlap_scrap","qty":5},{"id":"thread","qty":2}]'::jsonb, 1, 17),
  ('tailor:cloth_shoulders:7', 'tailor', 'Dish-Towel Shawl', 7, 90, 'gear', 'cloth_shoulders', null, '[{"id":"linen_scrap","qty":5},{"id":"thread","qty":2}]'::jsonb, 1, 32),
  ('tailor:cloth_shoulders:10', 'tailor', 'Dish-Towel Shawl', 10, 135, 'gear', 'cloth_shoulders', null, '[{"id":"linen_scrap","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 40),
  ('tailor:cloth_shoulders:13', 'tailor', 'Velvet-Rope Shawl', 13, 180, 'gear', 'cloth_shoulders', null, '[{"id":"velvet_scrap","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 65),
  ('tailor:cloth_shoulders:16', 'tailor', 'Spidersilk Shawl', 16, 225, 'gear', 'cloth_shoulders', null, '[{"id":"spidersilk","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 100),
  ('tailor:cloth_shoulders:19', 'tailor', 'Spidersilk Shawl', 19, 270, 'gear', 'cloth_shoulders', null, '[{"id":"spidersilk","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 141),
  ('tailor:cloth_shoulders:22', 'tailor', 'Moonweave Shawl', 22, 315, 'gear', 'cloth_shoulders', null, '[{"id":"moonweave","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 191),
  ('tailor:cloth_shoulders:25', 'tailor', 'Moonweave Shawl', 25, 360, 'gear', 'cloth_shoulders', null, '[{"id":"moonweave","qty":5},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 191),
  ('tailor:cloth_chest:1', 'tailor', 'Paper-Bag Smock', 1, 0, 'gear', 'cloth_chest', null, '[{"id":"burlap_scrap","qty":6},{"id":"thread","qty":2}]'::jsonb, 1, 20),
  ('tailor:cloth_chest:4', 'tailor', 'Paper-Bag Smock', 4, 45, 'gear', 'cloth_chest', null, '[{"id":"burlap_scrap","qty":6},{"id":"thread","qty":2}]'::jsonb, 1, 20),
  ('tailor:cloth_chest:7', 'tailor', 'Dish-Towel Smock', 7, 90, 'gear', 'cloth_chest', null, '[{"id":"linen_scrap","qty":6},{"id":"thread","qty":2}]'::jsonb, 1, 38),
  ('tailor:cloth_chest:10', 'tailor', 'Dish-Towel Smock', 10, 135, 'gear', 'cloth_chest', null, '[{"id":"linen_scrap","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 46),
  ('tailor:cloth_chest:13', 'tailor', 'Velvet-Rope Smock', 13, 180, 'gear', 'cloth_chest', null, '[{"id":"velvet_scrap","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 76),
  ('tailor:cloth_chest:16', 'tailor', 'Spidersilk Smock', 16, 225, 'gear', 'cloth_chest', null, '[{"id":"spidersilk","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 118),
  ('tailor:cloth_chest:19', 'tailor', 'Spidersilk Smock', 19, 270, 'gear', 'cloth_chest', null, '[{"id":"spidersilk","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 159),
  ('tailor:cloth_chest:22', 'tailor', 'Moonweave Smock', 22, 315, 'gear', 'cloth_chest', null, '[{"id":"moonweave","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 219),
  ('tailor:cloth_chest:25', 'tailor', 'Moonweave Smock', 25, 360, 'gear', 'cloth_chest', null, '[{"id":"moonweave","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 219),
  ('tailor:cloth_hands:1', 'tailor', 'Paper-Bag Oven Mitts', 1, 0, 'gear', 'cloth_hands', null, '[{"id":"burlap_scrap","qty":4},{"id":"thread","qty":2}]'::jsonb, 1, 14),
  ('tailor:cloth_hands:4', 'tailor', 'Paper-Bag Oven Mitts', 4, 45, 'gear', 'cloth_hands', null, '[{"id":"burlap_scrap","qty":4},{"id":"thread","qty":2}]'::jsonb, 1, 14),
  ('tailor:cloth_hands:7', 'tailor', 'Dish-Towel Oven Mitts', 7, 90, 'gear', 'cloth_hands', null, '[{"id":"linen_scrap","qty":4},{"id":"thread","qty":2}]'::jsonb, 1, 26),
  ('tailor:cloth_hands:10', 'tailor', 'Dish-Towel Oven Mitts', 10, 135, 'gear', 'cloth_hands', null, '[{"id":"linen_scrap","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 34),
  ('tailor:cloth_hands:13', 'tailor', 'Velvet-Rope Oven Mitts', 13, 180, 'gear', 'cloth_hands', null, '[{"id":"velvet_scrap","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 54),
  ('tailor:cloth_hands:16', 'tailor', 'Spidersilk Oven Mitts', 16, 225, 'gear', 'cloth_hands', null, '[{"id":"spidersilk","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 82),
  ('tailor:cloth_hands:19', 'tailor', 'Spidersilk Oven Mitts', 19, 270, 'gear', 'cloth_hands', null, '[{"id":"spidersilk","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 123),
  ('tailor:cloth_hands:22', 'tailor', 'Moonweave Oven Mitts', 22, 315, 'gear', 'cloth_hands', null, '[{"id":"moonweave","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 163),
  ('tailor:cloth_hands:25', 'tailor', 'Moonweave Oven Mitts', 25, 360, 'gear', 'cloth_hands', null, '[{"id":"moonweave","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 163),
  ('tailor:cloth_waist:1', 'tailor', 'Paper-Bag Apron Sash', 1, 0, 'gear', 'cloth_waist', null, '[{"id":"burlap_scrap","qty":4},{"id":"thread","qty":2}]'::jsonb, 1, 14),
  ('tailor:cloth_waist:4', 'tailor', 'Paper-Bag Apron Sash', 4, 45, 'gear', 'cloth_waist', null, '[{"id":"burlap_scrap","qty":4},{"id":"thread","qty":2}]'::jsonb, 1, 14),
  ('tailor:cloth_waist:7', 'tailor', 'Dish-Towel Apron Sash', 7, 90, 'gear', 'cloth_waist', null, '[{"id":"linen_scrap","qty":4},{"id":"thread","qty":2}]'::jsonb, 1, 26),
  ('tailor:cloth_waist:10', 'tailor', 'Dish-Towel Apron Sash', 10, 135, 'gear', 'cloth_waist', null, '[{"id":"linen_scrap","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 34),
  ('tailor:cloth_waist:13', 'tailor', 'Velvet-Rope Apron Sash', 13, 180, 'gear', 'cloth_waist', null, '[{"id":"velvet_scrap","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 54),
  ('tailor:cloth_waist:16', 'tailor', 'Spidersilk Apron Sash', 16, 225, 'gear', 'cloth_waist', null, '[{"id":"spidersilk","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 82),
  ('tailor:cloth_waist:19', 'tailor', 'Spidersilk Apron Sash', 19, 270, 'gear', 'cloth_waist', null, '[{"id":"spidersilk","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 123),
  ('tailor:cloth_waist:22', 'tailor', 'Moonweave Apron Sash', 22, 315, 'gear', 'cloth_waist', null, '[{"id":"moonweave","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 163),
  ('tailor:cloth_waist:25', 'tailor', 'Moonweave Apron Sash', 25, 360, 'gear', 'cloth_waist', null, '[{"id":"moonweave","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 163),
  ('tailor:cloth_legs:1', 'tailor', 'Paper-Bag Slacks', 1, 0, 'gear', 'cloth_legs', null, '[{"id":"burlap_scrap","qty":6},{"id":"thread","qty":2}]'::jsonb, 1, 20),
  ('tailor:cloth_legs:4', 'tailor', 'Paper-Bag Slacks', 4, 45, 'gear', 'cloth_legs', null, '[{"id":"burlap_scrap","qty":6},{"id":"thread","qty":2}]'::jsonb, 1, 20),
  ('tailor:cloth_legs:7', 'tailor', 'Dish-Towel Slacks', 7, 90, 'gear', 'cloth_legs', null, '[{"id":"linen_scrap","qty":6},{"id":"thread","qty":2}]'::jsonb, 1, 38),
  ('tailor:cloth_legs:10', 'tailor', 'Dish-Towel Slacks', 10, 135, 'gear', 'cloth_legs', null, '[{"id":"linen_scrap","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 46),
  ('tailor:cloth_legs:13', 'tailor', 'Velvet-Rope Slacks', 13, 180, 'gear', 'cloth_legs', null, '[{"id":"velvet_scrap","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 76),
  ('tailor:cloth_legs:16', 'tailor', 'Spidersilk Slacks', 16, 225, 'gear', 'cloth_legs', null, '[{"id":"spidersilk","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 118),
  ('tailor:cloth_legs:19', 'tailor', 'Spidersilk Slacks', 19, 270, 'gear', 'cloth_legs', null, '[{"id":"spidersilk","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 159),
  ('tailor:cloth_legs:22', 'tailor', 'Moonweave Slacks', 22, 315, 'gear', 'cloth_legs', null, '[{"id":"moonweave","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 219),
  ('tailor:cloth_legs:25', 'tailor', 'Moonweave Slacks', 25, 360, 'gear', 'cloth_legs', null, '[{"id":"moonweave","qty":6},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 219),
  ('tailor:cloth_feet:1', 'tailor', 'Paper-Bag Slippers', 1, 0, 'gear', 'cloth_feet', null, '[{"id":"burlap_scrap","qty":4},{"id":"thread","qty":2}]'::jsonb, 1, 14),
  ('tailor:cloth_feet:4', 'tailor', 'Paper-Bag Slippers', 4, 45, 'gear', 'cloth_feet', null, '[{"id":"burlap_scrap","qty":4},{"id":"thread","qty":2}]'::jsonb, 1, 14),
  ('tailor:cloth_feet:7', 'tailor', 'Dish-Towel Slippers', 7, 90, 'gear', 'cloth_feet', null, '[{"id":"linen_scrap","qty":4},{"id":"thread","qty":2}]'::jsonb, 1, 26),
  ('tailor:cloth_feet:10', 'tailor', 'Dish-Towel Slippers', 10, 135, 'gear', 'cloth_feet', null, '[{"id":"linen_scrap","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 34),
  ('tailor:cloth_feet:13', 'tailor', 'Velvet-Rope Slippers', 13, 180, 'gear', 'cloth_feet', null, '[{"id":"velvet_scrap","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 54),
  ('tailor:cloth_feet:16', 'tailor', 'Spidersilk Slippers', 16, 225, 'gear', 'cloth_feet', null, '[{"id":"spidersilk","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 82),
  ('tailor:cloth_feet:19', 'tailor', 'Spidersilk Slippers', 19, 270, 'gear', 'cloth_feet', null, '[{"id":"spidersilk","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 123),
  ('tailor:cloth_feet:22', 'tailor', 'Moonweave Slippers', 22, 315, 'gear', 'cloth_feet', null, '[{"id":"moonweave","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 163),
  ('tailor:cloth_feet:25', 'tailor', 'Moonweave Slippers', 25, 360, 'gear', 'cloth_feet', null, '[{"id":"moonweave","qty":4},{"id":"thread","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 163),
  ('tailor:tome:1', 'tailor', 'Coupon Book', 1, 0, 'gear', 'tome', null, '[{"id":"burlap_scrap","qty":3},{"id":"scrappy_hide","qty":1},{"id":"cellar_thyme","qty":1}]'::jsonb, 1, 15),
  ('tailor:tome:4', 'tailor', 'Coupon Book', 4, 45, 'gear', 'tome', null, '[{"id":"burlap_scrap","qty":3},{"id":"scrappy_hide","qty":1},{"id":"cellar_thyme","qty":1}]'::jsonb, 1, 15),
  ('tailor:tome:7', 'tailor', 'Spore Ledger', 7, 90, 'gear', 'tome', null, '[{"id":"linen_scrap","qty":3},{"id":"spongy_hide","qty":1},{"id":"sporecap_sage","qty":1}]'::jsonb, 1, 30),
  ('tailor:tome:10', 'tailor', 'Spore Ledger', 10, 135, 'gear', 'tome', null, '[{"id":"linen_scrap","qty":3},{"id":"spongy_hide","qty":1},{"id":"sporecap_sage","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 38),
  ('tailor:tome:13', 'tailor', 'Book of Late Fees', 13, 180, 'gear', 'tome', null, '[{"id":"velvet_scrap","qty":3},{"id":"grave_hide","qty":1},{"id":"gravebloom","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 63),
  ('tailor:tome:16', 'tailor', 'Burnt Catalog', 16, 225, 'gear', 'tome', null, '[{"id":"spidersilk","qty":3},{"id":"scorched_hide","qty":1},{"id":"emberleaf","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 98),
  ('tailor:tome:19', 'tailor', 'Burnt Catalog', 19, 270, 'gear', 'tome', null, '[{"id":"spidersilk","qty":3},{"id":"scorched_hide","qty":1},{"id":"emberleaf","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 139),
  ('tailor:tome:22', 'tailor', 'Frozen Inventory', 22, 315, 'gear', 'tome', null, '[{"id":"moonweave","qty":3},{"id":"frostfur_hide","qty":1},{"id":"frostmint","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 189),
  ('tailor:tome:25', 'tailor', 'Frozen Inventory', 25, 360, 'gear', 'tome', null, '[{"id":"moonweave","qty":3},{"id":"frostfur_hide","qty":1},{"id":"frostmint","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 189),
  ('leatherworker:leather_head:1', 'leatherworker', 'Scuffed Ball Cap', 1, 0, 'gear', 'leather_head', null, '[{"id":"scrappy_hide","qty":5},{"id":"thread","qty":1}]'::jsonb, 1, 16),
  ('leatherworker:leather_head:4', 'leatherworker', 'Scuffed Ball Cap', 4, 45, 'gear', 'leather_head', null, '[{"id":"scrappy_hide","qty":5},{"id":"thread","qty":1}]'::jsonb, 1, 16),
  ('leatherworker:leather_head:7', 'leatherworker', 'Stitched-Hide Ball Cap', 7, 90, 'gear', 'leather_head', null, '[{"id":"spongy_hide","qty":5},{"id":"thread","qty":1}]'::jsonb, 1, 31),
  ('leatherworker:leather_head:10', 'leatherworker', 'Stitched-Hide Ball Cap', 10, 135, 'gear', 'leather_head', null, '[{"id":"spongy_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 39),
  ('leatherworker:leather_head:13', 'leatherworker', 'Grave-Tanned Ball Cap', 13, 180, 'gear', 'leather_head', null, '[{"id":"grave_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 64),
  ('leatherworker:leather_head:16', 'leatherworker', 'Scorchhide Ball Cap', 16, 225, 'gear', 'leather_head', null, '[{"id":"scorched_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 99),
  ('leatherworker:leather_head:19', 'leatherworker', 'Scorchhide Ball Cap', 19, 270, 'gear', 'leather_head', null, '[{"id":"scorched_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 140),
  ('leatherworker:leather_head:22', 'leatherworker', 'Frostfur Ball Cap', 22, 315, 'gear', 'leather_head', null, '[{"id":"frostfur_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 190),
  ('leatherworker:leather_head:25', 'leatherworker', 'Frostfur Ball Cap', 25, 360, 'gear', 'leather_head', null, '[{"id":"frostfur_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 190),
  ('leatherworker:leather_shoulders:1', 'leatherworker', 'Scuffed Shoulderpads', 1, 0, 'gear', 'leather_shoulders', null, '[{"id":"scrappy_hide","qty":5},{"id":"thread","qty":1}]'::jsonb, 1, 16),
  ('leatherworker:leather_shoulders:4', 'leatherworker', 'Scuffed Shoulderpads', 4, 45, 'gear', 'leather_shoulders', null, '[{"id":"scrappy_hide","qty":5},{"id":"thread","qty":1}]'::jsonb, 1, 16),
  ('leatherworker:leather_shoulders:7', 'leatherworker', 'Stitched-Hide Shoulderpads', 7, 90, 'gear', 'leather_shoulders', null, '[{"id":"spongy_hide","qty":5},{"id":"thread","qty":1}]'::jsonb, 1, 31),
  ('leatherworker:leather_shoulders:10', 'leatherworker', 'Stitched-Hide Shoulderpads', 10, 135, 'gear', 'leather_shoulders', null, '[{"id":"spongy_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 39),
  ('leatherworker:leather_shoulders:13', 'leatherworker', 'Grave-Tanned Shoulderpads', 13, 180, 'gear', 'leather_shoulders', null, '[{"id":"grave_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 64),
  ('leatherworker:leather_shoulders:16', 'leatherworker', 'Scorchhide Shoulderpads', 16, 225, 'gear', 'leather_shoulders', null, '[{"id":"scorched_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 99),
  ('leatherworker:leather_shoulders:19', 'leatherworker', 'Scorchhide Shoulderpads', 19, 270, 'gear', 'leather_shoulders', null, '[{"id":"scorched_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 140),
  ('leatherworker:leather_shoulders:22', 'leatherworker', 'Frostfur Shoulderpads', 22, 315, 'gear', 'leather_shoulders', null, '[{"id":"frostfur_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 190),
  ('leatherworker:leather_shoulders:25', 'leatherworker', 'Frostfur Shoulderpads', 25, 360, 'gear', 'leather_shoulders', null, '[{"id":"frostfur_hide","qty":5},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 190),
  ('leatherworker:leather_chest:1', 'leatherworker', 'Scuffed Work Vest', 1, 0, 'gear', 'leather_chest', null, '[{"id":"scrappy_hide","qty":6},{"id":"thread","qty":1}]'::jsonb, 1, 19),
  ('leatherworker:leather_chest:4', 'leatherworker', 'Scuffed Work Vest', 4, 45, 'gear', 'leather_chest', null, '[{"id":"scrappy_hide","qty":6},{"id":"thread","qty":1}]'::jsonb, 1, 19),
  ('leatherworker:leather_chest:7', 'leatherworker', 'Stitched-Hide Work Vest', 7, 90, 'gear', 'leather_chest', null, '[{"id":"spongy_hide","qty":6},{"id":"thread","qty":1}]'::jsonb, 1, 37),
  ('leatherworker:leather_chest:10', 'leatherworker', 'Stitched-Hide Work Vest', 10, 135, 'gear', 'leather_chest', null, '[{"id":"spongy_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 45),
  ('leatherworker:leather_chest:13', 'leatherworker', 'Grave-Tanned Work Vest', 13, 180, 'gear', 'leather_chest', null, '[{"id":"grave_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 75),
  ('leatherworker:leather_chest:16', 'leatherworker', 'Scorchhide Work Vest', 16, 225, 'gear', 'leather_chest', null, '[{"id":"scorched_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 117),
  ('leatherworker:leather_chest:19', 'leatherworker', 'Scorchhide Work Vest', 19, 270, 'gear', 'leather_chest', null, '[{"id":"scorched_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 158),
  ('leatherworker:leather_chest:22', 'leatherworker', 'Frostfur Work Vest', 22, 315, 'gear', 'leather_chest', null, '[{"id":"frostfur_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 218),
  ('leatherworker:leather_chest:25', 'leatherworker', 'Frostfur Work Vest', 25, 360, 'gear', 'leather_chest', null, '[{"id":"frostfur_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 218),
  ('leatherworker:leather_hands:1', 'leatherworker', 'Scuffed Stockroom Gloves', 1, 0, 'gear', 'leather_hands', null, '[{"id":"scrappy_hide","qty":4},{"id":"thread","qty":1}]'::jsonb, 1, 13),
  ('leatherworker:leather_hands:4', 'leatherworker', 'Scuffed Stockroom Gloves', 4, 45, 'gear', 'leather_hands', null, '[{"id":"scrappy_hide","qty":4},{"id":"thread","qty":1}]'::jsonb, 1, 13),
  ('leatherworker:leather_hands:7', 'leatherworker', 'Stitched-Hide Stockroom Gloves', 7, 90, 'gear', 'leather_hands', null, '[{"id":"spongy_hide","qty":4},{"id":"thread","qty":1}]'::jsonb, 1, 25),
  ('leatherworker:leather_hands:10', 'leatherworker', 'Stitched-Hide Stockroom Gloves', 10, 135, 'gear', 'leather_hands', null, '[{"id":"spongy_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 33),
  ('leatherworker:leather_hands:13', 'leatherworker', 'Grave-Tanned Stockroom Gloves', 13, 180, 'gear', 'leather_hands', null, '[{"id":"grave_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 53),
  ('leatherworker:leather_hands:16', 'leatherworker', 'Scorchhide Stockroom Gloves', 16, 225, 'gear', 'leather_hands', null, '[{"id":"scorched_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 81),
  ('leatherworker:leather_hands:19', 'leatherworker', 'Scorchhide Stockroom Gloves', 19, 270, 'gear', 'leather_hands', null, '[{"id":"scorched_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 122),
  ('leatherworker:leather_hands:22', 'leatherworker', 'Frostfur Stockroom Gloves', 22, 315, 'gear', 'leather_hands', null, '[{"id":"frostfur_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 162),
  ('leatherworker:leather_hands:25', 'leatherworker', 'Frostfur Stockroom Gloves', 25, 360, 'gear', 'leather_hands', null, '[{"id":"frostfur_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 162),
  ('leatherworker:leather_waist:1', 'leatherworker', 'Scuffed Tool Belt', 1, 0, 'gear', 'leather_waist', null, '[{"id":"scrappy_hide","qty":4},{"id":"thread","qty":1}]'::jsonb, 1, 13),
  ('leatherworker:leather_waist:4', 'leatherworker', 'Scuffed Tool Belt', 4, 45, 'gear', 'leather_waist', null, '[{"id":"scrappy_hide","qty":4},{"id":"thread","qty":1}]'::jsonb, 1, 13),
  ('leatherworker:leather_waist:7', 'leatherworker', 'Stitched-Hide Tool Belt', 7, 90, 'gear', 'leather_waist', null, '[{"id":"spongy_hide","qty":4},{"id":"thread","qty":1}]'::jsonb, 1, 25),
  ('leatherworker:leather_waist:10', 'leatherworker', 'Stitched-Hide Tool Belt', 10, 135, 'gear', 'leather_waist', null, '[{"id":"spongy_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 33),
  ('leatherworker:leather_waist:13', 'leatherworker', 'Grave-Tanned Tool Belt', 13, 180, 'gear', 'leather_waist', null, '[{"id":"grave_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 53),
  ('leatherworker:leather_waist:16', 'leatherworker', 'Scorchhide Tool Belt', 16, 225, 'gear', 'leather_waist', null, '[{"id":"scorched_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 81),
  ('leatherworker:leather_waist:19', 'leatherworker', 'Scorchhide Tool Belt', 19, 270, 'gear', 'leather_waist', null, '[{"id":"scorched_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 122),
  ('leatherworker:leather_waist:22', 'leatherworker', 'Frostfur Tool Belt', 22, 315, 'gear', 'leather_waist', null, '[{"id":"frostfur_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 162),
  ('leatherworker:leather_waist:25', 'leatherworker', 'Frostfur Tool Belt', 25, 360, 'gear', 'leather_waist', null, '[{"id":"frostfur_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 162),
  ('leatherworker:leather_legs:1', 'leatherworker', 'Scuffed Cargo Trousers', 1, 0, 'gear', 'leather_legs', null, '[{"id":"scrappy_hide","qty":6},{"id":"thread","qty":1}]'::jsonb, 1, 19),
  ('leatherworker:leather_legs:4', 'leatherworker', 'Scuffed Cargo Trousers', 4, 45, 'gear', 'leather_legs', null, '[{"id":"scrappy_hide","qty":6},{"id":"thread","qty":1}]'::jsonb, 1, 19),
  ('leatherworker:leather_legs:7', 'leatherworker', 'Stitched-Hide Cargo Trousers', 7, 90, 'gear', 'leather_legs', null, '[{"id":"spongy_hide","qty":6},{"id":"thread","qty":1}]'::jsonb, 1, 37),
  ('leatherworker:leather_legs:10', 'leatherworker', 'Stitched-Hide Cargo Trousers', 10, 135, 'gear', 'leather_legs', null, '[{"id":"spongy_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 45),
  ('leatherworker:leather_legs:13', 'leatherworker', 'Grave-Tanned Cargo Trousers', 13, 180, 'gear', 'leather_legs', null, '[{"id":"grave_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 75),
  ('leatherworker:leather_legs:16', 'leatherworker', 'Scorchhide Cargo Trousers', 16, 225, 'gear', 'leather_legs', null, '[{"id":"scorched_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 117),
  ('leatherworker:leather_legs:19', 'leatherworker', 'Scorchhide Cargo Trousers', 19, 270, 'gear', 'leather_legs', null, '[{"id":"scorched_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 158),
  ('leatherworker:leather_legs:22', 'leatherworker', 'Frostfur Cargo Trousers', 22, 315, 'gear', 'leather_legs', null, '[{"id":"frostfur_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 218),
  ('leatherworker:leather_legs:25', 'leatherworker', 'Frostfur Cargo Trousers', 25, 360, 'gear', 'leather_legs', null, '[{"id":"frostfur_hide","qty":6},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 218),
  ('leatherworker:leather_feet:1', 'leatherworker', 'Scuffed Boots', 1, 0, 'gear', 'leather_feet', null, '[{"id":"scrappy_hide","qty":4},{"id":"thread","qty":1}]'::jsonb, 1, 13),
  ('leatherworker:leather_feet:4', 'leatherworker', 'Scuffed Boots', 4, 45, 'gear', 'leather_feet', null, '[{"id":"scrappy_hide","qty":4},{"id":"thread","qty":1}]'::jsonb, 1, 13),
  ('leatherworker:leather_feet:7', 'leatherworker', 'Stitched-Hide Boots', 7, 90, 'gear', 'leather_feet', null, '[{"id":"spongy_hide","qty":4},{"id":"thread","qty":1}]'::jsonb, 1, 25),
  ('leatherworker:leather_feet:10', 'leatherworker', 'Stitched-Hide Boots', 10, 135, 'gear', 'leather_feet', null, '[{"id":"spongy_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 33),
  ('leatherworker:leather_feet:13', 'leatherworker', 'Grave-Tanned Boots', 13, 180, 'gear', 'leather_feet', null, '[{"id":"grave_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 53),
  ('leatherworker:leather_feet:16', 'leatherworker', 'Scorchhide Boots', 16, 225, 'gear', 'leather_feet', null, '[{"id":"scorched_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 81),
  ('leatherworker:leather_feet:19', 'leatherworker', 'Scorchhide Boots', 19, 270, 'gear', 'leather_feet', null, '[{"id":"scorched_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 122),
  ('leatherworker:leather_feet:22', 'leatherworker', 'Frostfur Boots', 22, 315, 'gear', 'leather_feet', null, '[{"id":"frostfur_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 162),
  ('leatherworker:leather_feet:25', 'leatherworker', 'Frostfur Boots', 25, 360, 'gear', 'leather_feet', null, '[{"id":"frostfur_hide","qty":4},{"id":"thread","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 162),
  ('jeweler:neck:1', 'jeweler', 'Lanyard', 1, 0, 'gear', 'neck', null, '[{"id":"tin_scrap","qty":2},{"id":"cloudy_quartz","qty":1}]'::jsonb, 1, 15),
  ('jeweler:neck:4', 'jeweler', 'Lanyard', 4, 45, 'gear', 'neck', null, '[{"id":"tin_scrap","qty":2},{"id":"cloudy_quartz","qty":1}]'::jsonb, 1, 15),
  ('jeweler:neck:7', 'jeweler', 'Name-Tag Chain', 7, 90, 'gear', 'neck', null, '[{"id":"copper_coil","qty":2},{"id":"spore_amber","qty":1}]'::jsonb, 1, 30),
  ('jeweler:neck:10', 'jeweler', 'Name-Tag Chain', 10, 135, 'gear', 'neck', null, '[{"id":"copper_coil","qty":2},{"id":"spore_amber","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 38),
  ('jeweler:neck:13', 'jeweler', 'Bone Pendant', 13, 180, 'gear', 'neck', null, '[{"id":"iron_rebar","qty":2},{"id":"bone_opal","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 63),
  ('jeweler:neck:16', 'jeweler', 'Ember Locket', 16, 225, 'gear', 'neck', null, '[{"id":"emberite_ore","qty":2},{"id":"fire_garnet","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 98),
  ('jeweler:neck:19', 'jeweler', 'Ember Locket', 19, 270, 'gear', 'neck', null, '[{"id":"emberite_ore","qty":2},{"id":"fire_garnet","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 139),
  ('jeweler:neck:22', 'jeweler', 'Frost Choker', 22, 315, 'gear', 'neck', null, '[{"id":"frostsilver_ore","qty":2},{"id":"frost_sapphire","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 189),
  ('jeweler:neck:25', 'jeweler', 'Frost Choker', 25, 360, 'gear', 'neck', null, '[{"id":"frostsilver_ore","qty":2},{"id":"frost_sapphire","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 189),
  ('jeweler:ring:1', 'jeweler', 'Key Ring', 1, 0, 'gear', 'ring', null, '[{"id":"tin_scrap","qty":2},{"id":"cloudy_quartz","qty":1}]'::jsonb, 1, 15),
  ('jeweler:ring:4', 'jeweler', 'Key Ring', 4, 45, 'gear', 'ring', null, '[{"id":"tin_scrap","qty":2},{"id":"cloudy_quartz","qty":1}]'::jsonb, 1, 15),
  ('jeweler:ring:7', 'jeweler', 'Loyalty Band', 7, 90, 'gear', 'ring', null, '[{"id":"copper_coil","qty":2},{"id":"spore_amber","qty":1}]'::jsonb, 1, 30),
  ('jeweler:ring:10', 'jeweler', 'Loyalty Band', 10, 135, 'gear', 'ring', null, '[{"id":"copper_coil","qty":2},{"id":"spore_amber","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 38),
  ('jeweler:ring:13', 'jeweler', 'Bone Signet', 13, 180, 'gear', 'ring', null, '[{"id":"iron_rebar","qty":2},{"id":"bone_opal","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 63),
  ('jeweler:ring:16', 'jeweler', 'Ember Band', 16, 225, 'gear', 'ring', null, '[{"id":"emberite_ore","qty":2},{"id":"fire_garnet","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 98),
  ('jeweler:ring:19', 'jeweler', 'Ember Band', 19, 270, 'gear', 'ring', null, '[{"id":"emberite_ore","qty":2},{"id":"fire_garnet","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 139),
  ('jeweler:ring:22', 'jeweler', 'Frost Loop', 22, 315, 'gear', 'ring', null, '[{"id":"frostsilver_ore","qty":2},{"id":"frost_sapphire","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 189),
  ('jeweler:ring:25', 'jeweler', 'Frost Loop', 25, 360, 'gear', 'ring', null, '[{"id":"frostsilver_ore","qty":2},{"id":"frost_sapphire","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 189),
  ('jeweler:trinket:1', 'jeweler', 'Lucky Coupon', 1, 0, 'gear', 'trinket', null, '[{"id":"tin_scrap","qty":2},{"id":"cloudy_quartz","qty":1}]'::jsonb, 1, 15),
  ('jeweler:trinket:4', 'jeweler', 'Lucky Coupon', 4, 45, 'gear', 'trinket', null, '[{"id":"tin_scrap","qty":2},{"id":"cloudy_quartz","qty":1}]'::jsonb, 1, 15),
  ('jeweler:trinket:7', 'jeweler', 'Rubber Duck', 7, 90, 'gear', 'trinket', null, '[{"id":"copper_coil","qty":2},{"id":"spore_amber","qty":1}]'::jsonb, 1, 30),
  ('jeweler:trinket:10', 'jeweler', 'Rubber Duck', 10, 135, 'gear', 'trinket', null, '[{"id":"copper_coil","qty":2},{"id":"spore_amber","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 38),
  ('jeweler:trinket:13', 'jeweler', 'Bone Whistle', 13, 180, 'gear', 'trinket', null, '[{"id":"iron_rebar","qty":2},{"id":"bone_opal","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 63),
  ('jeweler:trinket:16', 'jeweler', 'Smoldering Receipt', 16, 225, 'gear', 'trinket', null, '[{"id":"emberite_ore","qty":2},{"id":"fire_garnet","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 98),
  ('jeweler:trinket:19', 'jeweler', 'Smoldering Receipt', 19, 270, 'gear', 'trinket', null, '[{"id":"emberite_ore","qty":2},{"id":"fire_garnet","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 139),
  ('jeweler:trinket:22', 'jeweler', 'Frozen Price Tag', 22, 315, 'gear', 'trinket', null, '[{"id":"frostsilver_ore","qty":2},{"id":"frost_sapphire","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 189),
  ('jeweler:trinket:25', 'jeweler', 'Frozen Price Tag', 25, 360, 'gear', 'trinket', null, '[{"id":"frostsilver_ore","qty":2},{"id":"frost_sapphire","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 189),
  ('jeweler:relic:1', 'jeweler', 'Lucky Penny', 1, 0, 'gear', 'relic', null, '[{"id":"cloudy_quartz","qty":1},{"id":"bone_dust","qty":2}]'::jsonb, 1, 21),
  ('jeweler:relic:4', 'jeweler', 'Lucky Penny', 4, 45, 'gear', 'relic', null, '[{"id":"cloudy_quartz","qty":1},{"id":"bone_dust","qty":2}]'::jsonb, 1, 21),
  ('jeweler:relic:7', 'jeweler', 'Moss Idol', 7, 90, 'gear', 'relic', null, '[{"id":"spore_amber","qty":1},{"id":"bone_dust","qty":2}]'::jsonb, 1, 30),
  ('jeweler:relic:10', 'jeweler', 'Moss Idol', 10, 135, 'gear', 'relic', null, '[{"id":"spore_amber","qty":1},{"id":"bone_dust","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 38),
  ('jeweler:relic:13', 'jeweler', 'Knucklebone Charm', 13, 180, 'gear', 'relic', null, '[{"id":"bone_opal","qty":1},{"id":"bone_dust","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 53),
  ('jeweler:relic:16', 'jeweler', 'Ember Votive', 16, 225, 'gear', 'relic', null, '[{"id":"fire_garnet","qty":1},{"id":"bone_dust","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 74),
  ('jeweler:relic:19', 'jeweler', 'Ember Votive', 19, 270, 'gear', 'relic', null, '[{"id":"fire_garnet","qty":1},{"id":"bone_dust","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 115),
  ('jeweler:relic:22', 'jeweler', 'Frost Reliquary', 22, 315, 'gear', 'relic', null, '[{"id":"frost_sapphire","qty":1},{"id":"bone_dust","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 145),
  ('jeweler:relic:25', 'jeweler', 'Frost Reliquary', 25, 360, 'gear', 'relic', null, '[{"id":"frost_sapphire","qty":1},{"id":"bone_dust","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 145),
  ('luthier:lute:1', 'luthier', 'Cigar-Box Lute', 1, 0, 'gear', 'lute', null, '[{"id":"crate_pine","qty":4},{"id":"sinew","qty":3},{"id":"varnish","qty":1}]'::jsonb, 1, 26),
  ('luthier:lute:4', 'luthier', 'Cigar-Box Lute', 4, 45, 'gear', 'lute', null, '[{"id":"crate_pine","qty":4},{"id":"sinew","qty":3},{"id":"varnish","qty":1}]'::jsonb, 1, 26),
  ('luthier:lute:7', 'luthier', 'Mushroom Mandolin', 7, 90, 'gear', 'lute', null, '[{"id":"mossbark","qty":4},{"id":"sinew","qty":3},{"id":"varnish","qty":1}]'::jsonb, 1, 38),
  ('luthier:lute:10', 'luthier', 'Mushroom Mandolin', 10, 135, 'gear', 'lute', null, '[{"id":"mossbark","qty":4},{"id":"sinew","qty":3},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 46),
  ('luthier:lute:13', 'luthier', 'Bone Lute', 13, 180, 'gear', 'lute', null, '[{"id":"boneash_wood","qty":4},{"id":"sinew","qty":3},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 66),
  ('luthier:lute:16', 'luthier', 'Ember Lute', 16, 225, 'gear', 'lute', null, '[{"id":"ember_oak","qty":4},{"id":"sinew","qty":3},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 94),
  ('luthier:lute:19', 'luthier', 'Ember Lute', 19, 270, 'gear', 'lute', null, '[{"id":"ember_oak","qty":4},{"id":"sinew","qty":3},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 135),
  ('luthier:lute:22', 'luthier', 'Frost-Strung Lute', 22, 315, 'gear', 'lute', null, '[{"id":"lanternwood","qty":4},{"id":"sinew","qty":3},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 175),
  ('luthier:lute:25', 'luthier', 'Frost-Strung Lute', 25, 360, 'gear', 'lute', null, '[{"id":"lanternwood","qty":4},{"id":"sinew","qty":3},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 175),
  ('luthier:horn:1', 'luthier', 'Paper-Towel Horn', 1, 0, 'gear', 'horn', null, '[{"id":"crate_pine","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1}]'::jsonb, 1, 18),
  ('luthier:horn:4', 'luthier', 'Paper-Towel Horn', 4, 45, 'gear', 'horn', null, '[{"id":"crate_pine","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1}]'::jsonb, 1, 18),
  ('luthier:horn:7', 'luthier', 'Spore Horn', 7, 90, 'gear', 'horn', null, '[{"id":"mossbark","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1}]'::jsonb, 1, 30),
  ('luthier:horn:10', 'luthier', 'Spore Horn', 10, 135, 'gear', 'horn', null, '[{"id":"mossbark","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 38),
  ('luthier:horn:13', 'luthier', 'Bone Bugle', 13, 180, 'gear', 'horn', null, '[{"id":"boneash_wood","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 58),
  ('luthier:horn:16', 'luthier', 'Ember Horn', 16, 225, 'gear', 'horn', null, '[{"id":"ember_oak","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 86),
  ('luthier:horn:19', 'luthier', 'Ember Horn', 19, 270, 'gear', 'horn', null, '[{"id":"ember_oak","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 127),
  ('luthier:horn:22', 'luthier', 'Glacier Horn', 22, 315, 'gear', 'horn', null, '[{"id":"lanternwood","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 167),
  ('luthier:horn:25', 'luthier', 'Glacier Horn', 25, 360, 'gear', 'horn', null, '[{"id":"lanternwood","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 167),
  ('luthier:drum:1', 'luthier', 'Bucket Drum', 1, 0, 'gear', 'drum', null, '[{"id":"crate_pine","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"scrappy_hide","qty":2}]'::jsonb, 1, 24),
  ('luthier:drum:4', 'luthier', 'Bucket Drum', 4, 45, 'gear', 'drum', null, '[{"id":"crate_pine","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"scrappy_hide","qty":2}]'::jsonb, 1, 24),
  ('luthier:drum:7', 'luthier', 'Toadstool Drum', 7, 90, 'gear', 'drum', null, '[{"id":"mossbark","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"spongy_hide","qty":2}]'::jsonb, 1, 42),
  ('luthier:drum:10', 'luthier', 'Toadstool Drum', 10, 135, 'gear', 'drum', null, '[{"id":"mossbark","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"spongy_hide","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 50),
  ('luthier:drum:13', 'luthier', 'Skull Bongos', 13, 180, 'gear', 'drum', null, '[{"id":"boneash_wood","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"grave_hide","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 80),
  ('luthier:drum:16', 'luthier', 'Kettle Drum', 16, 225, 'gear', 'drum', null, '[{"id":"ember_oak","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"scorched_hide","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 122),
  ('luthier:drum:19', 'luthier', 'Kettle Drum', 19, 270, 'gear', 'drum', null, '[{"id":"ember_oak","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"scorched_hide","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 163),
  ('luthier:drum:22', 'luthier', 'Ice-Box Drum', 22, 315, 'gear', 'drum', null, '[{"id":"lanternwood","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"frostfur_hide","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 223),
  ('luthier:drum:25', 'luthier', 'Ice-Box Drum', 25, 360, 'gear', 'drum', null, '[{"id":"lanternwood","qty":4},{"id":"sinew","qty":1},{"id":"varnish","qty":1},{"id":"frostfur_hide","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 223),
  ('luthier:bow:1', 'luthier', 'Bungee Bow', 1, 0, 'gear', 'bow', null, '[{"id":"crate_pine","qty":4},{"id":"sinew","qty":2}]'::jsonb, 1, 20),
  ('luthier:bow:4', 'luthier', 'Bungee Bow', 4, 45, 'gear', 'bow', null, '[{"id":"crate_pine","qty":4},{"id":"sinew","qty":2}]'::jsonb, 1, 20),
  ('luthier:bow:7', 'luthier', 'Mossbark Longbow', 7, 90, 'gear', 'bow', null, '[{"id":"mossbark","qty":4},{"id":"sinew","qty":2}]'::jsonb, 1, 32),
  ('luthier:bow:10', 'luthier', 'Mossbark Longbow', 10, 135, 'gear', 'bow', null, '[{"id":"mossbark","qty":4},{"id":"sinew","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 40),
  ('luthier:bow:13', 'luthier', 'Ribcage Bow', 13, 180, 'gear', 'bow', null, '[{"id":"boneash_wood","qty":4},{"id":"sinew","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 60),
  ('luthier:bow:16', 'luthier', 'Ember Recurve', 16, 225, 'gear', 'bow', null, '[{"id":"ember_oak","qty":4},{"id":"sinew","qty":2},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 88),
  ('luthier:bow:19', 'luthier', 'Ember Recurve', 19, 270, 'gear', 'bow', null, '[{"id":"ember_oak","qty":4},{"id":"sinew","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 129),
  ('luthier:bow:22', 'luthier', 'Frostwood Bow', 22, 315, 'gear', 'bow', null, '[{"id":"lanternwood","qty":4},{"id":"sinew","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 169),
  ('luthier:bow:25', 'luthier', 'Frostwood Bow', 25, 360, 'gear', 'bow', null, '[{"id":"lanternwood","qty":4},{"id":"sinew","qty":2},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 169),
  ('luthier:thrown:1', 'luthier', 'Bottle Caps', 1, 0, 'gear', 'thrown', null, '[{"id":"tin_scrap","qty":2},{"id":"crate_pine","qty":1}]'::jsonb, 1, 9),
  ('luthier:thrown:4', 'luthier', 'Bottle Caps', 4, 45, 'gear', 'thrown', null, '[{"id":"tin_scrap","qty":2},{"id":"crate_pine","qty":1}]'::jsonb, 1, 9),
  ('luthier:thrown:7', 'luthier', 'Spore Darts', 7, 90, 'gear', 'thrown', null, '[{"id":"copper_coil","qty":2},{"id":"mossbark","qty":1}]'::jsonb, 1, 18),
  ('luthier:thrown:10', 'luthier', 'Spore Darts', 10, 135, 'gear', 'thrown', null, '[{"id":"copper_coil","qty":2},{"id":"mossbark","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 26),
  ('luthier:thrown:13', 'luthier', 'Bone Jacks', 13, 180, 'gear', 'thrown', null, '[{"id":"iron_rebar","qty":2},{"id":"boneash_wood","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 41),
  ('luthier:thrown:16', 'luthier', 'Ember Darts', 16, 225, 'gear', 'thrown', null, '[{"id":"emberite_ore","qty":2},{"id":"ember_oak","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 62),
  ('luthier:thrown:19', 'luthier', 'Ember Darts', 19, 270, 'gear', 'thrown', null, '[{"id":"emberite_ore","qty":2},{"id":"ember_oak","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 103),
  ('luthier:thrown:22', 'luthier', 'Icicle Stars', 22, 315, 'gear', 'thrown', null, '[{"id":"frostsilver_ore","qty":2},{"id":"lanternwood","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 133),
  ('luthier:thrown:25', 'luthier', 'Icicle Stars', 25, 360, 'gear', 'thrown', null, '[{"id":"frostsilver_ore","qty":2},{"id":"lanternwood","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 133),
  ('luthier:staff:1', 'luthier', 'Broom Staff', 1, 0, 'gear', 'staff', null, '[{"id":"crate_pine","qty":5},{"id":"cloudy_quartz","qty":1}]'::jsonb, 1, 24),
  ('luthier:staff:4', 'luthier', 'Broom Staff', 4, 45, 'gear', 'staff', null, '[{"id":"crate_pine","qty":5},{"id":"cloudy_quartz","qty":1}]'::jsonb, 1, 24),
  ('luthier:staff:7', 'luthier', 'Mycel Stave', 7, 90, 'gear', 'staff', null, '[{"id":"mossbark","qty":5},{"id":"spore_amber","qty":1}]'::jsonb, 1, 48),
  ('luthier:staff:10', 'luthier', 'Mycel Stave', 10, 135, 'gear', 'staff', null, '[{"id":"mossbark","qty":5},{"id":"spore_amber","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 56),
  ('luthier:staff:13', 'luthier', 'Ossuary Staff', 13, 180, 'gear', 'staff', null, '[{"id":"boneash_wood","qty":5},{"id":"bone_opal","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 96),
  ('luthier:staff:16', 'luthier', 'Kindling Staff', 16, 225, 'gear', 'staff', null, '[{"id":"ember_oak","qty":5},{"id":"fire_garnet","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 152),
  ('luthier:staff:19', 'luthier', 'Kindling Staff', 19, 270, 'gear', 'staff', null, '[{"id":"ember_oak","qty":5},{"id":"fire_garnet","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 193),
  ('luthier:staff:22', 'luthier', 'Rime Staff', 22, 315, 'gear', 'staff', null, '[{"id":"lanternwood","qty":5},{"id":"frost_sapphire","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 273),
  ('luthier:staff:25', 'luthier', 'Rime Staff', 25, 360, 'gear', 'staff', null, '[{"id":"lanternwood","qty":5},{"id":"frost_sapphire","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 273),
  ('luthier:wand:1', 'luthier', 'Price Wand', 1, 0, 'gear', 'wand', null, '[{"id":"crate_pine","qty":2},{"id":"cloudy_quartz","qty":1}]'::jsonb, 1, 15),
  ('luthier:wand:4', 'luthier', 'Price Wand', 4, 45, 'gear', 'wand', null, '[{"id":"crate_pine","qty":2},{"id":"cloudy_quartz","qty":1}]'::jsonb, 1, 15),
  ('luthier:wand:7', 'luthier', 'Spore Wand', 7, 90, 'gear', 'wand', null, '[{"id":"mossbark","qty":2},{"id":"spore_amber","qty":1}]'::jsonb, 1, 30),
  ('luthier:wand:10', 'luthier', 'Spore Wand', 10, 135, 'gear', 'wand', null, '[{"id":"mossbark","qty":2},{"id":"spore_amber","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 38),
  ('luthier:wand:13', 'luthier', 'Bone Pointer', 13, 180, 'gear', 'wand', null, '[{"id":"boneash_wood","qty":2},{"id":"bone_opal","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 63),
  ('luthier:wand:16', 'luthier', 'Ember Rod', 16, 225, 'gear', 'wand', null, '[{"id":"ember_oak","qty":2},{"id":"fire_garnet","qty":1},{"id":"glimmer_dust","qty":1}]'::jsonb, 1, 98),
  ('luthier:wand:19', 'luthier', 'Ember Rod', 19, 270, 'gear', 'wand', null, '[{"id":"ember_oak","qty":2},{"id":"fire_garnet","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 139),
  ('luthier:wand:22', 'luthier', 'Frost Scepter', 22, 315, 'gear', 'wand', null, '[{"id":"lanternwood","qty":2},{"id":"frost_sapphire","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 189),
  ('luthier:wand:25', 'luthier', 'Frost Scepter', 25, 360, 'gear', 'wand', null, '[{"id":"lanternwood","qty":2},{"id":"frost_sapphire","qty":1},{"id":"glimmer_dust","qty":3},{"id":"markdown_essence","qty":1}]'::jsonb, 1, 189),
  ('alchemist:healing_tonic:1', 'alchemist', 'Restock Tonic (rank 1)', 1, 0, 'consumable', null, 'healing_tonic', '[{"id":"cellar_thyme","qty":2},{"id":"slime_gel","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 12),
  ('alchemist:healing_tonic:4', 'alchemist', 'Restock Tonic (rank 2)', 4, 45, 'consumable', null, 'healing_tonic', '[{"id":"cellar_thyme","qty":2},{"id":"slime_gel","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 12),
  ('alchemist:healing_tonic:7', 'alchemist', 'Restock Tonic (rank 3)', 7, 90, 'consumable', null, 'healing_tonic', '[{"id":"sporecap_sage","qty":2},{"id":"slime_gel","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 18),
  ('alchemist:healing_tonic:10', 'alchemist', 'Restock Tonic (rank 4)', 10, 135, 'consumable', null, 'healing_tonic', '[{"id":"sporecap_sage","qty":2},{"id":"slime_gel","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 18),
  ('alchemist:healing_tonic:13', 'alchemist', 'Restock Tonic (rank 5)', 13, 180, 'consumable', null, 'healing_tonic', '[{"id":"gravebloom","qty":2},{"id":"slime_gel","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 28),
  ('alchemist:healing_tonic:16', 'alchemist', 'Restock Tonic (rank 6)', 16, 225, 'consumable', null, 'healing_tonic', '[{"id":"emberleaf","qty":2},{"id":"slime_gel","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 42),
  ('alchemist:healing_tonic:19', 'alchemist', 'Restock Tonic (rank 7)', 19, 270, 'consumable', null, 'healing_tonic', '[{"id":"emberleaf","qty":2},{"id":"slime_gel","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 42),
  ('alchemist:healing_tonic:22', 'alchemist', 'Restock Tonic (rank 8)', 22, 315, 'consumable', null, 'healing_tonic', '[{"id":"frostmint","qty":2},{"id":"slime_gel","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 62),
  ('alchemist:healing_tonic:25', 'alchemist', 'Restock Tonic (rank 9)', 25, 360, 'consumable', null, 'healing_tonic', '[{"id":"frostmint","qty":2},{"id":"slime_gel","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 62),
  ('alchemist:vigor_elixir:7', 'alchemist', 'Double-Shift Elixir (rank 3)', 7, 90, 'consumable', null, 'vigor_elixir', '[{"id":"sporecap_sage","qty":2},{"id":"bone_dust","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 19),
  ('alchemist:vigor_elixir:10', 'alchemist', 'Double-Shift Elixir (rank 4)', 10, 135, 'consumable', null, 'vigor_elixir', '[{"id":"sporecap_sage","qty":2},{"id":"bone_dust","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 19),
  ('alchemist:vigor_elixir:13', 'alchemist', 'Double-Shift Elixir (rank 5)', 13, 180, 'consumable', null, 'vigor_elixir', '[{"id":"gravebloom","qty":2},{"id":"bone_dust","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 29),
  ('alchemist:vigor_elixir:16', 'alchemist', 'Double-Shift Elixir (rank 6)', 16, 225, 'consumable', null, 'vigor_elixir', '[{"id":"emberleaf","qty":2},{"id":"bone_dust","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 43),
  ('alchemist:vigor_elixir:19', 'alchemist', 'Double-Shift Elixir (rank 7)', 19, 270, 'consumable', null, 'vigor_elixir', '[{"id":"emberleaf","qty":2},{"id":"bone_dust","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 43),
  ('alchemist:vigor_elixir:22', 'alchemist', 'Double-Shift Elixir (rank 8)', 22, 315, 'consumable', null, 'vigor_elixir', '[{"id":"frostmint","qty":2},{"id":"bone_dust","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 63),
  ('alchemist:vigor_elixir:25', 'alchemist', 'Double-Shift Elixir (rank 9)', 25, 360, 'consumable', null, 'vigor_elixir', '[{"id":"frostmint","qty":2},{"id":"bone_dust","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 63),
  ('alchemist:focus_draught:1', 'alchemist', 'Fine-Print Draught (rank 1)', 1, 0, 'consumable', null, 'focus_draught', '[{"id":"cellar_thyme","qty":2},{"id":"spore_powder","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 12),
  ('alchemist:focus_draught:4', 'alchemist', 'Fine-Print Draught (rank 2)', 4, 45, 'consumable', null, 'focus_draught', '[{"id":"cellar_thyme","qty":2},{"id":"spore_powder","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 12),
  ('alchemist:focus_draught:7', 'alchemist', 'Fine-Print Draught (rank 3)', 7, 90, 'consumable', null, 'focus_draught', '[{"id":"sporecap_sage","qty":2},{"id":"spore_powder","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 18),
  ('alchemist:focus_draught:10', 'alchemist', 'Fine-Print Draught (rank 4)', 10, 135, 'consumable', null, 'focus_draught', '[{"id":"sporecap_sage","qty":2},{"id":"spore_powder","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 18),
  ('alchemist:focus_draught:13', 'alchemist', 'Fine-Print Draught (rank 5)', 13, 180, 'consumable', null, 'focus_draught', '[{"id":"gravebloom","qty":2},{"id":"spore_powder","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 28),
  ('alchemist:focus_draught:16', 'alchemist', 'Fine-Print Draught (rank 6)', 16, 225, 'consumable', null, 'focus_draught', '[{"id":"emberleaf","qty":2},{"id":"spore_powder","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 42),
  ('alchemist:focus_draught:19', 'alchemist', 'Fine-Print Draught (rank 7)', 19, 270, 'consumable', null, 'focus_draught', '[{"id":"emberleaf","qty":2},{"id":"spore_powder","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 42),
  ('alchemist:focus_draught:22', 'alchemist', 'Fine-Print Draught (rank 8)', 22, 315, 'consumable', null, 'focus_draught', '[{"id":"frostmint","qty":2},{"id":"spore_powder","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 62),
  ('alchemist:focus_draught:25', 'alchemist', 'Fine-Print Draught (rank 9)', 25, 360, 'consumable', null, 'focus_draught', '[{"id":"frostmint","qty":2},{"id":"spore_powder","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 62),
  ('alchemist:calm_soda:7', 'alchemist', 'Calm-Down Soda (rank 3)', 7, 90, 'consumable', null, 'calm_soda', '[{"id":"sporecap_sage","qty":2},{"id":"ecto_essence","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 23),
  ('alchemist:calm_soda:10', 'alchemist', 'Calm-Down Soda (rank 4)', 10, 135, 'consumable', null, 'calm_soda', '[{"id":"sporecap_sage","qty":2},{"id":"ecto_essence","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 23),
  ('alchemist:calm_soda:13', 'alchemist', 'Calm-Down Soda (rank 5)', 13, 180, 'consumable', null, 'calm_soda', '[{"id":"gravebloom","qty":2},{"id":"ecto_essence","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 33),
  ('alchemist:calm_soda:16', 'alchemist', 'Calm-Down Soda (rank 6)', 16, 225, 'consumable', null, 'calm_soda', '[{"id":"emberleaf","qty":2},{"id":"ecto_essence","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 47),
  ('alchemist:calm_soda:19', 'alchemist', 'Calm-Down Soda (rank 7)', 19, 270, 'consumable', null, 'calm_soda', '[{"id":"emberleaf","qty":2},{"id":"ecto_essence","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 47),
  ('alchemist:calm_soda:22', 'alchemist', 'Calm-Down Soda (rank 8)', 22, 315, 'consumable', null, 'calm_soda', '[{"id":"frostmint","qty":2},{"id":"ecto_essence","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 67),
  ('alchemist:calm_soda:25', 'alchemist', 'Calm-Down Soda (rank 9)', 25, 360, 'consumable', null, 'calm_soda', '[{"id":"frostmint","qty":2},{"id":"ecto_essence","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 67),
  ('alchemist:shiv_poison:1', 'alchemist', 'Clearance Poison (rank 1)', 1, 0, 'consumable', null, 'shiv_poison', '[{"id":"cellar_thyme","qty":1},{"id":"wing_membrane","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 11),
  ('alchemist:shiv_poison:4', 'alchemist', 'Clearance Poison (rank 2)', 4, 45, 'consumable', null, 'shiv_poison', '[{"id":"cellar_thyme","qty":1},{"id":"wing_membrane","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 11),
  ('alchemist:shiv_poison:7', 'alchemist', 'Clearance Poison (rank 3)', 7, 90, 'consumable', null, 'shiv_poison', '[{"id":"sporecap_sage","qty":1},{"id":"wing_membrane","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 14),
  ('alchemist:shiv_poison:10', 'alchemist', 'Clearance Poison (rank 4)', 10, 135, 'consumable', null, 'shiv_poison', '[{"id":"sporecap_sage","qty":1},{"id":"wing_membrane","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 14),
  ('alchemist:shiv_poison:13', 'alchemist', 'Clearance Poison (rank 5)', 13, 180, 'consumable', null, 'shiv_poison', '[{"id":"gravebloom","qty":1},{"id":"wing_membrane","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 19),
  ('alchemist:shiv_poison:16', 'alchemist', 'Clearance Poison (rank 6)', 16, 225, 'consumable', null, 'shiv_poison', '[{"id":"emberleaf","qty":1},{"id":"wing_membrane","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 26),
  ('alchemist:shiv_poison:19', 'alchemist', 'Clearance Poison (rank 7)', 19, 270, 'consumable', null, 'shiv_poison', '[{"id":"emberleaf","qty":1},{"id":"wing_membrane","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 26),
  ('alchemist:shiv_poison:22', 'alchemist', 'Clearance Poison (rank 8)', 22, 315, 'consumable', null, 'shiv_poison', '[{"id":"frostmint","qty":1},{"id":"wing_membrane","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 36),
  ('alchemist:shiv_poison:25', 'alchemist', 'Clearance Poison (rank 9)', 25, 360, 'consumable', null, 'shiv_poison', '[{"id":"frostmint","qty":1},{"id":"wing_membrane","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 36),
  ('alchemist:pepper_bomb:13', 'alchemist', 'Pepper Spray Flask (rank 5)', 13, 180, 'consumable', null, 'pepper_bomb', '[{"id":"gravebloom","qty":1},{"id":"pepper_oil","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 28),
  ('alchemist:pepper_bomb:16', 'alchemist', 'Pepper Spray Flask (rank 6)', 16, 225, 'consumable', null, 'pepper_bomb', '[{"id":"emberleaf","qty":1},{"id":"pepper_oil","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 35),
  ('alchemist:pepper_bomb:19', 'alchemist', 'Pepper Spray Flask (rank 7)', 19, 270, 'consumable', null, 'pepper_bomb', '[{"id":"emberleaf","qty":1},{"id":"pepper_oil","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 35),
  ('alchemist:pepper_bomb:22', 'alchemist', 'Pepper Spray Flask (rank 8)', 22, 315, 'consumable', null, 'pepper_bomb', '[{"id":"frostmint","qty":1},{"id":"pepper_oil","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 45),
  ('alchemist:pepper_bomb:25', 'alchemist', 'Pepper Spray Flask (rank 9)', 25, 360, 'consumable', null, 'pepper_bomb', '[{"id":"frostmint","qty":1},{"id":"pepper_oil","qty":1},{"id":"vial","qty":1}]'::jsonb, 2, 45)
on conflict (id) do update set profession = excluded.profession, name = excluded.name, level = excluded.level, req_skill = excluded.req_skill, output_kind = excluded.output_kind, output_base = excluded.output_base, output_id = excluded.output_id, mats = excluded.mats, yields = excluded.yields, mat_cost = excluded.mat_cost;

insert into aotd.quests (id, title, line_kind, min_level, race, class, prereqs, prereqs_any, gold, xp, xp_pct, reward_items, reward_goods, reward_title, repeat, min_secs) values
  ('intro_hearthfolk', 'The Bread Shortage', 'race_intro', 1, 'hearthfolk', null, '{}', '{}', 25, 0, 8, '{"green_starter_weapon"}', '[]'::jsonb, null, 'once', 360),
  ('intro_mosskin', 'Nothing Comes Back', 'race_intro', 1, 'mosskin', null, '{}', '{}', 25, 0, 8, '{"green_starter_weapon"}', '[]'::jsonb, null, 'once', 360),
  ('intro_brassborn', 'Stocktake at Gearhold', 'race_intro', 1, 'brassborn', null, '{}', '{}', 25, 0, 8, '{"green_starter_weapon"}', '[]'::jsonb, null, 'once', 360),
  ('intro_tuskling', 'The Hunt That Wasn''t', 'race_intro', 1, 'tuskling', null, '{}', '{}', 25, 0, 8, '{"green_starter_weapon"}', '[]'::jsonb, null, 'once', 360),
  ('intro_glimmerfae', 'Lights Out', 'race_intro', 1, 'glimmerfae', null, '{}', '{}', 25, 0, 8, '{"green_starter_weapon"}', '[]'::jsonb, null, 'once', 360),
  ('main_a1_two_rocks', 'Warden of Two Rocks', 'main', 5, null, null, '{}', '{"intro_hearthfolk","intro_mosskin","intro_brassborn","intro_tuskling","intro_glimmerfae"}', 60, 0, 10, '{"qi_grubbs_regard","blue_choice_lvl5"}', '[]'::jsonb, 'Rock Friend', 'once', 300),
  ('main_a1_root_cellar', 'Under the Floorboards', 'main', 5, null, null, '{"main_a1_two_rocks"}', '{}', 80, 0, 6, '{"blue_dungeon_token"}', '[]'::jsonb, null, 'once', 240),
  ('main_a2_stocktake', 'Stocktake', 'main', 6, null, null, '{"main_a1_root_cellar"}', '{}', 120, 0, 6, '{}', '[]'::jsonb, null, 'once', 300),
  ('main_a2_fungal_deeps', 'The Returns Desk', 'main', 9, null, null, '{"main_a2_stocktake"}', '{}', 160, 0, 6, '{"qi_returns_slip","blue_choice_lvl10"}', '[]'::jsonb, null, 'once', 180),
  ('main_a3_shrinkage', 'Shrinkage', 'main', 11, null, null, '{"main_a2_fungal_deeps"}', '{}', 220, 0, 5, '{}', '[]'::jsonb, null, 'once', 240),
  ('main_a3_bone_pantry', 'The Late Shift', 'main', 14, null, null, '{"main_a3_shrinkage"}', '{}', 280, 0, 6, '{"qi_late_shift_timecard","blue_choice_lvl15"}', '[]'::jsonb, null, 'once', 180),
  ('main_a4_takeover', 'Hostile Takeover', 'main', 16, null, null, '{"main_a3_bone_pantry"}', '{}', 400, 0, 5, '{}', '[]'::jsonb, null, 'once', 240),
  ('main_a4_ember_warehouse', 'Lot One', 'main', 19, null, null, '{"main_a4_takeover"}', '{}', 550, 0, 6, '{"qi_vane_deed","epic_choice_lvl20"}', '[]'::jsonb, null, 'once', 120),
  ('grubb_other_rock', 'Rock, and No Other Rock', 'grubb', 21, null, null, '{"main_a4_ember_warehouse"}', '{}', 300, 0, 5, '{}', '[]'::jsonb, null, 'once', 240),
  ('main_a5_freezer_aisle', 'The Walk-In', 'main', 24, null, null, '{"grubb_other_rock"}', '{}', 900, 0, 8, '{"epic_choice_lvl25"}', '[]'::jsonb, null, 'once', 180),
  ('main_a5_spare_key', 'The Spare Key', 'main', 25, null, null, '{"main_a5_freezer_aisle"}', '{}', 1500, 0, 0, '{"qi_spare_key"}', '[]'::jsonb, 'Keyholder', 'once', 180),
  ('leg_chain_bouncer', 'Nobody Gets Past', 'legendary', 25, null, 'bouncer', '{"main_a5_spare_key"}', '{}', 500, 0, 0, '{"leg_velvet_rope"}', '[]'::jsonb, 'Not On The List', 'once', 540),
  ('leg_chain_butcher', 'A Fair Slice', 'legendary', 25, null, 'butcher', '{"main_a5_spare_key"}', '{}', 500, 0, 0, '{"leg_final_cut"}', '[]'::jsonb, 'The Fair Slice', 'once', 480),
  ('leg_chain_shift_lead', 'Manager on Duty', 'legendary', 25, null, 'shift_lead', '{"main_a5_spare_key"}', '{}', 500, 0, 0, '{"leg_override_key"}', '[]'::jsonb, 'Manager on Duty', 'once', 540),
  ('leg_chain_shoplifter', 'Nobody Remembers Buying It', 'legendary', 25, null, 'shoplifter', '{"main_a5_spare_key"}', '{}', 500, 0, 0, '{"leg_five_finger_discount"}', '[]'::jsonb, 'Five-Finger', 'once', 540),
  ('leg_chain_stocker', 'Price Check', 'legendary', 25, null, 'stocker', '{"main_a5_spare_key"}', '{}', 500, 0, 0, '{"leg_tagwell_price_gun"}', '[]'::jsonb, 'Price Checker', 'once', 480),
  ('leg_chain_greeter', 'Welcome', 'legendary', 25, null, 'greeter', '{"main_a5_spare_key"}', '{}', 500, 0, 0, '{"leg_first_morning_chime"}', '[]'::jsonb, 'First Morning', 'once', 480),
  ('leg_chain_mender', 'Everything Comes Back', 'legendary', 25, null, 'mender', '{"main_a5_spare_key"}', '{}', 500, 0, 0, '{"leg_lost_and_found"}', '[]'::jsonb, 'Lost and Found', 'once', 540),
  ('leg_chain_wrangler', 'Round Up', 'legendary', 25, null, 'wrangler', '{"main_a5_spare_key"}', '{}', 500, 0, 0, '{"leg_corralbreaker"}', '[]'::jsonb, 'Corral Boss', 'once', 600),
  ('leg_chain_hexer', 'Use By', 'legendary', 25, null, 'hexer', '{"main_a5_spare_key"}', '{}', 500, 0, 0, '{"leg_best_before"}', '[]'::jsonb, 'Best Before', 'once', 540),
  ('leg_chain_auditor', 'The Discrepancy', 'legendary', 25, null, 'auditor', '{"main_a5_spare_key"}', '{}', 500, 0, 0, '{"leg_ledger_abridged"}', '[]'::jsonb, 'Auditor of the Ledger', 'once', 480),
  ('leg_chain_register', 'The First Sale', 'legendary', 25, null, null, '{"main_a5_spare_key"}', '{}', 0, 0, 0, '{"leg_register_first_sale"}', '[]'::jsonb, 'First Sale', 'once', 600),
  ('leg_chain_bag', 'Holding On', 'legendary', 25, null, null, '{"main_a5_spare_key"}', '{}', 0, 0, 0, '{"leg_bag_holding_on"}', '[]'::jsonb, 'Holding On', 'once', 540),
  ('leg_chain_pocket_rocks', 'Two Pebbles', 'legendary', 25, null, null, '{"main_a5_spare_key","grubb_other_rock"}', '{}', 0, 0, 0, '{"leg_pocket_rocks"}', '[]'::jsonb, 'Walks the Path', 'once', 480),
  ('q_weevils_in_the_rye', 'Weevils in the Rye', 'leveling', 1, null, null, '{}', '{}', 9, 3, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_eggs_for_the_ovens', 'Eggs for the Ovens', 'leveling', 1, null, null, '{}', '{}', 13, 6, 0, '{}', '[["crow_eggs",2]]'::jsonb, null, 'once', 60),
  ('q_crumbs_everywhere', 'Crumbs Everywhere', 'leveling', 1, null, null, '{}', '{}', 17, 9, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_thyme_for_the_herb_loaf', 'Thyme for the Herb Loaf', 'leveling', 1, null, null, '{}', '{}', 17, 7, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_stuffing_the_scarecrows', 'Stuffing the Scarecrows', 'leveling', 2, null, null, '{}', '{}', 22, 14, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_grain_bin_king', 'The Grain Bin King', 'leveling', 3, null, null, '{}', '{}', 55, 39, 0, '{}', '[["rat_tails",5]]'::jsonb, null, 'once', 60),
  ('q_crumbton_bake_sale', 'Crumbton Bake Sale', 'repeatable', 1, null, null, '{}', '{}', 24, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_slime_in_the_millrace', 'Slime in the Millrace', 'leveling', 3, null, null, '{}', '{}', 27, 20, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_sweetening_the_flour', 'Sweetening the Flour', 'leveling', 4, null, null, '{}', '{}', 33, 26, 0, '{}', '[["honeycomb",2]]'::jsonb, null, 'once', 60),
  ('q_coyote_count', 'Coyote Count', 'leveling', 5, null, null, '{}', '{}', 39, 34, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_grain_thieves', 'Grain Thieves', 'leveling', 6, null, null, '{}', '{}', 46, 43, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_wanted_hogshead', 'Wanted: Hogshead', 'leveling', 7, null, null, '{}', '{}', 107, 106, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_flour_to_puffbottom', 'Flour to Puffbottom', 'leveling', 4, null, null, '{}', '{}', 30, 20, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_jelly_for_the_millers', 'Jelly for the Millers', 'repeatable', 5, null, null, '{}', '{}', 55, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_hollow_eyes', 'Hollow Eyes', 'leveling', 7, null, null, '{}', '{}', 53, 53, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_murder_on_the_ridge', 'The Murder on the Ridge', 'leveling', 8, null, null, '{}', '{}', 61, 65, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bad_moon_rising', 'Bad Moon Rising', 'leveling', 9, null, null, '{}', '{}', 69, 78, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_court_adjourned', 'Court Adjourned', 'leveling', 10, null, null, '{}', '{}', 156, 185, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_sage_harvest', 'Sage Harvest', 'repeatable', 8, null, null, '{}', '{}', 61, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_ticks_in_the_nursery', 'Ticks in the Nursery', 'leveling', 1, null, null, '{}', '{}', 9, 3, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_sporelings_who_wandered_off', 'Sporelings Who Wandered Off', 'leveling', 1, null, null, '{}', '{}', 13, 6, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_wings_for_the_window', 'Wings for the Window', 'leveling', 1, null, null, '{}', '{}', 17, 9, 0, '{}', '[["bat_wings",2]]'::jsonb, null, 'once', 60),
  ('q_crawlers_in_the_mulch', 'Crawlers in the Mulch', 'leveling', 2, null, null, '{}', '{}', 22, 14, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_grandmother_morel_won_t_wake_up', 'Grandmother Morel Won''t Wake Up', 'leveling', 3, null, null, '{}', '{}', 55, 39, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_caps_by_the_sack', 'Caps by the Sack', 'repeatable', 1, null, null, '{}', '{}', 24, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_stalked', 'Stalked', 'leveling', 3, null, null, '{}', '{}', 27, 20, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_weavers_in_the_thicket', 'Weavers in the Thicket', 'leveling', 4, null, null, '{}', '{}', 33, 26, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_mossbark', 'Mossbark', 'leveling', 5, null, null, '{}', '{}', 39, 26, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_briar_wolves', 'Briar Wolves', 'leveling', 6, null, null, '{}', '{}', 46, 43, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_old_puffbelly', 'Old Puffbelly', 'leveling', 7, null, null, '{}', '{}', 107, 106, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_spore_flour_for_millbrook', 'Spore Flour for Millbrook', 'leveling', 5, null, null, '{}', '{}', 35, 26, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_shamblers', 'Shamblers', 'leveling', 7, null, null, '{}', '{}', 53, 53, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_rotcap_heresy', 'The Rotcap Heresy', 'leveling', 9, null, null, '{}', '{}', 69, 78, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bat_wings_by_the_tray', 'Bat Wings by the Tray', 'leveling', 8, null, null, '{}', '{}', 61, 65, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_sludgemother', 'The Sludgemother', 'leveling', 10, null, null, '{}', '{}', 156, 185, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_rust_mites', 'Rust Mites', 'leveling', 1, null, null, '{}', '{}', 9, 3, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_springs_from_the_bats', 'Springs from the Bats', 'leveling', 1, null, null, '{}', '{}', 13, 6, 0, '{}', '[["clockwork_springs",2]]'::jsonb, null, 'once', 60),
  ('q_rust_never_sleeps', 'Rust Never Sleeps', 'leveling', 1, null, null, '{}', '{}', 17, 9, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_tin_for_the_terraces', 'Tin for the Terraces', 'leveling', 1, null, null, '{}', '{}', 17, 7, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_imps_in_the_spanners', 'Imps in the Spanners', 'leveling', 2, null, null, '{}', '{}', 22, 14, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_foreman_clank_s_last_shift', 'Foreman Clank''s Last Shift', 'leveling', 3, null, null, '{}', '{}', 55, 39, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_grease_monkey', 'Grease Monkey', 'repeatable', 2, null, null, '{}', '{}', 31, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_wolves_on_the_line', 'Wolves on the Line', 'leveling', 3, null, null, '{}', '{}', 27, 20, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_crate_expectations', 'Crate Expectations', 'leveling', 4, null, null, '{}', '{}', 33, 26, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_hornet_nest', 'Hornet Nest', 'leveling', 5, null, null, '{}', '{}', 39, 34, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_ore_thieves', 'Ore Thieves', 'leveling', 6, null, null, '{}', '{}', 46, 43, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_clear_the_rockslide', 'Clear the Rockslide', 'leveling', 7, null, null, '{}', '{}', 107, 106, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_springs_to_snoutholt', 'Springs to Snoutholt', 'leveling', 5, null, null, '{}', '{}', 35, 26, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_screechers', 'Screechers', 'leveling', 7, null, null, '{}', '{}', 53, 53, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_stop_digging', 'Stop Digging', 'leveling', 8, null, null, '{}', '{}', 61, 65, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_copper_seam', 'Copper Seam', 'leveling', 8, null, null, '{}', '{}', 61, 49, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_lights_out_in_the_shafts', 'Lights Out in the Shafts', 'leveling', 9, null, null, '{}', '{}', 69, 78, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_boilerheart', 'Boilerheart', 'leveling', 10, null, null, '{}', '{}', 156, 185, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_nibblers', 'Nibblers', 'leveling', 1, null, null, '{}', '{}', 9, 3, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_jerky_season', 'Jerky Season', 'leveling', 1, null, null, '{}', '{}', 13, 6, 0, '{}', '[["thorn_jerky",2]]'::jsonb, null, 'once', 60),
  ('q_jackals_at_the_caravan', 'Jackals at the Caravan', 'leveling', 1, null, null, '{}', '{}', 17, 9, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_thistle_turnips', 'Thistle Turnips', 'leveling', 2, null, null, '{}', '{}', 22, 14, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_old_scarback', 'Old Scarback', 'leveling', 3, null, null, '{}', '{}', 55, 39, 0, '{}', '[["thorn_jerky",3]]'::jsonb, null, 'once', 60),
  ('q_jerky_for_the_road', 'Jerky for the Road', 'repeatable', 2, null, null, '{}', '{}', 31, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_truffle_season', 'Truffle Season', 'leveling', 3, null, null, '{}', '{}', 27, 20, 0, '{}', '[["truffles",1]]'::jsonb, null, 'once', 60),
  ('q_barrow_spiders', 'Barrow Spiders', 'leveling', 4, null, null, '{}', '{}', 33, 26, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_dug_too_deep', 'Dug Too Deep', 'leveling', 5, null, null, '{}', '{}', 39, 34, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_poachers', 'Poachers', 'leveling', 6, null, null, '{}', '{}', 46, 43, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_put_the_warden_to_rest', 'Put the Warden to Rest', 'leveling', 7, null, null, '{}', '{}', 107, 106, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_truffles_for_switchback', 'Truffles for Switchback', 'leveling', 5, null, null, '{}', '{}', 35, 26, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_razorhogs', 'Razorhogs', 'leveling', 7, null, null, '{}', '{}', 53, 53, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_dust_in_the_wind', 'Dust in the Wind', 'leveling', 8, null, null, '{}', '{}', 61, 65, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_raider_tax', 'Raider Tax', 'leveling', 9, null, null, '{}', '{}', 69, 78, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_gutgrin_s_fall', 'Gutgrin''s Fall', 'leveling', 10, null, null, '{}', '{}', 156, 185, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_shriek_hen_eggs', 'Shriek-Hen Eggs', 'repeatable', 8, null, null, '{}', '{}', 61, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_crabs_with_opinions', 'Crabs with Opinions', 'leveling', 1, null, null, '{}', '{}', 9, 3, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_oil_from_the_moths', 'Oil from the Moths', 'leveling', 1, null, null, '{}', '{}', 13, 6, 0, '{}', '[["lantern_oil",2]]'::jsonb, null, 'once', 60),
  ('q_tidepool_trouble', 'Tidepool Trouble', 'leveling', 1, null, null, '{}', '{}', 17, 9, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_pine_for_the_pier', 'Pine for the Pier', 'leveling', 1, null, null, '{}', '{}', 17, 7, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_reed_imps', 'Reed Imps', 'leveling', 2, null, null, '{}', '{}', 22, 14, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_captain_pinchley', 'Captain Pinchley', 'leveling', 3, null, null, '{}', '{}', 55, 39, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_candlelight_special', 'Candlelight Special', 'repeatable', 2, null, null, '{}', '{}', 31, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_moths_at_the_window', 'Moths at the Window', 'leveling', 3, null, null, '{}', '{}', 27, 20, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_gulls', 'Gulls', 'leveling', 4, null, null, '{}', '{}', 33, 26, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_sprite_silk', 'Sprite Silk', 'leveling', 5, null, null, '{}', '{}', 39, 34, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_drowned_crew', 'The Drowned Crew', 'leveling', 6, null, null, '{}', '{}', 46, 43, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_lady_thistlewick_s_garden', 'Lady Thistlewick''s Garden', 'leveling', 7, null, null, '{}', '{}', 107, 106, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_nectar_for_millbrook', 'Nectar for Millbrook', 'leveling', 4, null, null, '{}', '{}', 30, 20, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_barnacle_brutes', 'Barnacle Brutes', 'leveling', 7, null, null, '{}', '{}', 53, 53, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_eels_in_the_light', 'Eels in the Light', 'leveling', 8, null, null, '{}', '{}', 61, 65, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_smuggler_s_moon', 'Smuggler''s Moon', 'leveling', 9, null, null, '{}', '{}', 69, 78, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_brinewyrm_calf', 'The Brinewyrm Calf', 'leveling', 10, null, null, '{}', '{}', 156, 185, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_salt_the_reef', 'Salt the Reef', 'repeatable', 8, null, null, '{}', '{}', 61, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_grouse_on_the_road', 'Grouse on the Road', 'leveling', 3, null, null, '{}', '{}', 27, 20, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_middling_honey', 'Middling Honey', 'leveling', 5, null, null, '{}', '{}', 39, 34, 0, '{}', '[["woodland_honey",2]]'::jsonb, null, 'once', 60),
  ('q_uncounted', 'Uncounted', 'leveling', 6, null, null, '{}', '{}', 46, 43, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_down_the_cellar_stairs', 'Down the Cellar Stairs', 'leveling', 3, null, null, '{}', '{}', 27, 20, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_guild_stock_order', 'Guild Stock Order', 'repeatable', 4, null, null, '{}', '{}', 46, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_bounty_board_the_marches', 'Bounty Board: the Marches', 'repeatable', 12, null, null, '{}', '{}', 194, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_grey_hounds', 'Grey Hounds', 'leveling', 9, null, null, '{}', '{}', 69, 78, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_marked_down', 'Marked Down', 'leveling', 10, null, null, '{}', '{}', 78, 92, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_pickpockets_of_the_marches', 'Pickpockets of the Marches', 'leveling', 10, null, null, '{}', '{}', 78, 92, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bring_back_the_farmhands', 'Bring Back the Farmhands', 'leveling', 11, null, null, '{}', '{}', 87, 108, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bailiff_hollowcoat', 'Bailiff Hollowcoat', 'leveling', 12, null, null, '{}', '{}', 194, 253, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_gravebloom_for_dye', 'Gravebloom for Dye', 'repeatable', 10, null, null, '{}', '{}', 78, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_highwaymen', 'Highwaymen', 'leveling', 10, null, null, '{}', '{}', 78, 92, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_not_a_real_wagon', 'Not a Real Wagon', 'leveling', 11, null, null, '{}', '{}', 87, 108, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_road_wolves', 'Road Wolves', 'leveling', 11, null, null, '{}', '{}', 87, 108, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_duchess_overcharge', 'Duchess Overcharge', 'leveling', 13, null, null, '{}', '{}', 215, 292, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_confiscated_candy', 'Confiscated Candy', 'repeatable', 11, null, null, '{}', '{}', 87, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_scuttlers', 'Scuttlers', 'leveling', 11, null, null, '{}', '{}', 87, 108, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_final_offer', 'Final Offer', 'leveling', 12, null, null, '{}', '{}', 97, 126, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_salt_dust', 'Salt Dust', 'leveling', 12, null, null, '{}', '{}', 97, 126, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_lowball', 'The Lowball', 'leveling', 14, null, null, '{}', '{}', 236, 335, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_salt_by_the_pound', 'Salt by the Pound', 'repeatable', 12, null, null, '{}', '{}', 136, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_wilted_treants', 'Wilted Treants', 'leveling', 12, null, null, '{}', '{}', 97, 126, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_hard_cider', 'Hard Cider', 'leveling', 13, null, null, '{}', '{}', 107, 146, 0, '{}', '[["orchard_cider",2]]'::jsonb, null, 'once', 60),
  ('q_orchard_ghouls', 'Orchard Ghouls', 'leveling', 14, null, null, '{}', '{}', 118, 167, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_fruitbats', 'Fruitbats', 'leveling', 13, null, null, '{}', '{}', 107, 146, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_old_wormwood', 'Old Wormwood', 'leveling', 15, null, null, '{}', '{}', 259, 380, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bone_ash_wood', 'Bone-Ash Wood', 'repeatable', 13, null, null, '{}', '{}', 107, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_frostlings', 'Frostlings', 'leveling', 14, null, null, '{}', '{}', 118, 167, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_rimefangs', 'Rimefangs', 'leveling', 15, null, null, '{}', '{}', 129, 190, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_hoarfrost', 'Hoarfrost', 'leveling', 16, null, null, '{}', '{}', 141, 214, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_glacius_the_unthawed', 'Glacius the Unthawed', 'leveling', 17, null, null, '{}', '{}', 307, 479, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_emberite_in_the_ice', 'Emberite in the Ice', 'repeatable', 15, null, null, '{}', '{}', 129, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_yeti_cream', 'Yeti Cream', 'leveling', 16, null, null, '{}', '{}', 141, 214, 0, '{}', '[["frost_cream",2]]'::jsonb, null, 'once', 60),
  ('q_the_coldchain_cult', 'The Coldchain Cult', 'leveling', 17, null, null, '{}', '{}', 153, 239, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_snowpack', 'Snowpack', 'leveling', 18, null, null, '{}', '{}', 166, 268, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_brrrtha', 'Brrrtha', 'leveling', 19, null, null, '{}', '{}', 359, 598, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_cold_chain_delivery', 'Cold Chain Delivery', 'repeatable', 17, null, null, '{}', '{}', 215, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_permafrost', 'Permafrost', 'leveling', 19, null, null, '{}', '{}', 179, 299, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_peak_yetis', 'Peak Yetis', 'leveling', 20, null, null, '{}', '{}', 193, 331, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_audited', 'Audited', 'leveling', 20, null, null, '{}', '{}', 193, 331, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_rime_drakes', 'Rime Drakes', 'leveling', 21, null, null, '{}', '{}', 207, 365, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_cold_storage_sentinel', 'The Cold Storage Sentinel', 'leveling', 22, null, null, '{}', '{}', 444, 806, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_security_detail', 'Security Detail', 'leveling', 15, null, null, '{}', '{}', 129, 190, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bad_dog', 'Bad Dog', 'leveling', 15, null, null, '{}', '{}', 129, 190, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_nobody_driving', 'Nobody Driving', 'leveling', 16, null, null, '{}', '{}', 141, 214, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_overstocked', 'Overstocked', 'leveling', 17, null, null, '{}', '{}', 153, 239, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_site_foreman_grist', 'Site Foreman Grist', 'leveling', 19, null, null, '{}', '{}', 359, 598, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_put_out_the_fire', 'Put Out the Fire', 'leveling', 18, null, null, '{}', '{}', 166, 268, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_dust_bunnies', 'Dust Bunnies', 'leveling', 14, null, null, '{}', '{}', 118, 167, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_closed_for_business', 'Closed for Business', 'leveling', 15, null, null, '{}', '{}', 129, 190, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_scavengers', 'Scavengers', 'leveling', 15, null, null, '{}', '{}', 129, 190, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_last_customer', 'The Last Customer', 'leveling', 17, null, null, '{}', '{}', 307, 479, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_fluff_futures', 'Fluff Futures', 'repeatable', 15, null, null, '{}', '{}', 181, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_eels_by_the_bucket', 'Eels by the Bucket', 'leveling', 16, null, null, '{}', '{}', 141, 214, 0, '{}', '[["mire_eels",2]]'::jsonb, null, 'once', 60),
  ('q_wisps_in_the_mire', 'Wisps in the Mire', 'leveling', 17, null, null, '{}', '{}', 153, 239, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_discount_ghouls', 'Discount Ghouls', 'leveling', 18, null, null, '{}', '{}', 166, 268, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_half_off_hag', 'The Half-Off Hag', 'leveling', 19, null, null, '{}', '{}', 359, 598, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_soda_fountain', 'Soda Fountain', 'repeatable', 17, null, null, '{}', '{}', 215, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_outlet_imps', 'Outlet Imps', 'leveling', 18, null, null, '{}', '{}', 166, 268, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_peppers_from_the_fire', 'Peppers from the Fire', 'leveling', 19, null, null, '{}', '{}', 179, 299, 0, '{}', '[["dragon_pepper",1]]'::jsonb, null, 'once', 60),
  ('q_slagforged', 'Slagforged', 'leveling', 20, null, null, '{}', '{}', 193, 331, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_furnace_matron_kessa', 'Furnace Matron Kessa', 'leveling', 21, null, null, '{}', '{}', 415, 730, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_ember_oak', 'Ember Oak', 'repeatable', 19, null, null, '{}', '{}', 179, 0, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_shades', 'Shades', 'leveling', 20, null, null, '{}', '{}', 193, 331, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_shrinkage', 'Shrinkage', 'leveling', 21, null, null, '{}', '{}', 207, 365, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_unclaimed', 'Unclaimed', 'leveling', 22, null, null, '{}', '{}', 222, 403, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_crater_glass', 'Crater Glass', 'leveling', 21, null, null, '{}', '{}', 207, 365, 0, '{}', '[["crater_glass",1]]'::jsonb, null, 'once', 60),
  ('q_grimstock_ghouls', 'Grimstock Ghouls', 'leveling', 21, null, null, '{}', '{}', 207, 365, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_drakes_in_the_slag', 'Drakes in the Slag', 'leveling', 22, null, null, '{}', '{}', 222, 403, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_mother_below', 'The Mother Below', 'leveling', 8, null, null, '{}', '{}', 61, 65, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_night_shift', 'The Night Shift', 'leveling', 13, null, null, '{}', '{}', 107, 146, 0, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_daily_lost_property', 'Daily: Lost Property', 'daily', 25, null, null, '{}', '{}', 356, 0, 0, '{}', '[["vanishing_crumbs",3]]'::jsonb, null, 'daily', 60),
  ('q_daily_the_misplaced', 'Daily: The Misplaced', 'daily', 25, null, null, '{}', '{}', 712, 0, 0, '{}', '[["vanishing_crumbs",5]]'::jsonb, null, 'daily', 60),
  ('q_daily_frostsilver_run', 'Daily: Frostsilver Run', 'daily', 25, null, null, '{}', '{}', 356, 0, 0, '{}', '[["crater_glass",2]]'::jsonb, null, 'daily', 60),
  ('q_daily_ashmaw', 'Daily: Ashmaw', 'daily', 25, null, null, '{}', '{}', 712, 0, 0, '{}', '[["dragon_pepper",4]]'::jsonb, null, 'daily', 60),
  ('q_daily_clear_the_aisles', 'Daily: Clear the Aisles', 'daily', 25, null, null, '{}', '{}', 356, 0, 0, '{}', '[["golden_coupon",1]]'::jsonb, null, 'daily', 60),
  ('q_daily_the_floorwalker', 'Daily: The Floorwalker', 'daily', 25, null, null, '{}', '{}', 712, 0, 0, '{}', '[["golden_coupon",1]]'::jsonb, null, 'daily', 60),
  ('q_daily_lanternwood', 'Daily: Lanternwood', 'daily', 25, null, null, '{}', '{}', 356, 0, 0, '{}', '[]'::jsonb, null, 'daily', 60),
  ('q_daily_everfrost_order', 'Daily: Everfrost Order', 'daily', 25, null, null, '{}', '{}', 498, 0, 0, '{}', '[]'::jsonb, null, 'daily', 60),
  ('q_daily_grand_market_order', 'Daily: Grand Market Order', 'daily', 25, null, null, '{}', '{}', 498, 0, 0, '{}', '[["golden_coupon",1]]'::jsonb, null, 'daily', 60),
  ('q_daily_contested_ground', 'Daily: Contested Ground', 'daily', 25, null, null, '{}', '{}', 712, 0, 0, '{}', '[]'::jsonb, null, 'daily', 60),
  ('q_daily_clearance_rush', 'Daily: Clearance Rush', 'daily', 25, null, null, '{}', '{}', 498, 0, 0, '{}', '[]'::jsonb, null, 'daily', 60),
  ('q_daily_claim_check', 'Daily: Claim Check', 'daily', 25, null, null, '{}', '{}', 356, 0, 0, '{}', '[["vanishing_crumbs",6]]'::jsonb, null, 'daily', 60),
  ('q_daily_picket_line', 'Daily: Picket Line', 'daily', 25, null, null, '{}', '{}', 356, 0, 0, '{}', '[["clockwork_springs",4]]'::jsonb, null, 'daily', 60)
on conflict (id) do update set title = excluded.title, line_kind = excluded.line_kind, min_level = excluded.min_level, race = excluded.race, class = excluded.class, prereqs = excluded.prereqs, prereqs_any = excluded.prereqs_any, gold = excluded.gold, xp = excluded.xp, xp_pct = excluded.xp_pct, reward_items = excluded.reward_items, reward_goods = excluded.reward_goods, reward_title = excluded.reward_title, repeat = excluded.repeat, min_secs = excluded.min_secs;

insert into aotd.legendaries (id, name, class, base, slot, effect) values
  ('leg_velvet_rope', 'The Velvet Rope', 'bouncer', 'shield', 'off_hand', 'Guest List (60 s cd): plant the rope across a line 8 m wide for 6 s. Monsters cannot cross; the first to touch it is taunted for 4 s.'),
  ('leg_final_cut', 'The Final Cut', 'butcher', 'great_weapon', 'main_hand', 'Markdown: every 5th hit deals +30% damage and lowers the target''s armor 15% for 6 s (no stacking).'),
  ('leg_override_key', 'Override, the Manager''s Key', 'shift_lead', 'mace', 'main_hand', 'Override (120 s cd): reset one ally''s longest cooldown (not another Override). Auras +10% radius.'),
  ('leg_five_finger_discount', 'Five-Finger Discount', 'shoplifter', 'dagger', 'main_hand', 'Lift: your stealth opener steals one beneficial effect from the target and gives it to you for its remaining time.'),
  ('leg_tagwell_price_gun', 'Tagwell''s Price Gun', 'stocker', 'bow', 'ranged', 'Tagged: shots tag targets for 10 s. Your crate turret prioritizes tagged targets and deals +15% to them. Knockback can hit a tagged target twice.'),
  ('leg_first_morning_chime', 'The Door Chime of First Morning', 'greeter', 'horn', 'instrument', 'Welcome Back (10 min cd): the first party member who would die in the next 8 s after your song is left at 1 HP instead.'),
  ('leg_lost_and_found', 'The Lost and Found', 'mender', 'relic', 'off_hand', 'Returns: 15% of your overhealing is stored (cap 20% of your max HP) and released on the lowest-health ally every 6 s.'),
  ('leg_corralbreaker', 'Corralbreaker', 'wrangler', 'great_weapon', 'main_hand', 'Your pet gains +15% health and, once per fight, comes back at 40% health 3 s after dying. Cosmetic: your pet can take the look of a tiny shaggy beast that paces between two pebbles when idle.'),
  ('leg_best_before', 'Best Before', 'hexer', 'staff', 'main_hand', 'Expired: when one of your damage-over-time effects runs out naturally, it bursts for 30% of the total it dealt, to the target and 3 m around it.'),
  ('leg_ledger_abridged', 'The Great Ledger (Abridged)', 'auditor', 'tome', 'off_hand', 'Discrepancy: your interrupts lock the school 1 s longer; mezzed targets take 10% more damage from the first hit that breaks the mez.'),
  ('leg_register_first_sale', 'The Register of First Sale', null, null, 'shop_fixture', 'An extra checkout lane that never lets the queue pass 3 customers, works with no cashier, and gives your store rating +0.25 stars. NPC customers at this till tip 3% (capped at 300 gold a day).'),
  ('leg_bag_holding_on', 'The Bag of Holding On', null, null, 'bag', 'Bag becomes 27 slots and the protected count goes from 6 to 7.'),
  ('leg_pocket_rocks', 'Pocket Rock, Other Pocket Rock', null, 'trinket', 'trinket', 'Walk the Path: set two points anywhere in the open world. Travel between them with a 5 s channel, 30 min cooldown. While standing still near either point you regenerate 2% health per second.')
on conflict (id) do update set name = excluded.name, class = excluded.class, base = excluded.base, slot = excluded.slot, effect = excluded.effect;
-- END GENERATED SEED

-- ---------------------------------------------------------------------------------------------------
-- Levels: js/world.js is the source of truth (config xp_to_level is its XP_TO_LEVEL: the XP from level
-- n to n + 1 for n = 1..24).
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.xp_to_level(p_level int) returns bigint
language sql stable security definer set search_path = '' as $$
  select case when p_level between 1 and 24
              then coalesce(((select value from aotd.config where key = 'xp_to_level') ->> (p_level - 1))::bigint, 0)
              else 0 end
$$;

-- The level a total XP amounts to (world.js levelForXp): one more than the number of level-ups paid for.
create or replace function aotd.level_for_xp(p_xp bigint) returns int
language sql stable security definer set search_path = '' as $$
  select 1 + count(*)::int
    from (select sum((t.v #>> '{}')::bigint) over (order by t.ord) as total
            from jsonb_array_elements((select value from aotd.config where key = 'xp_to_level')) with ordinality as t (v, ord)) s
   where s.total <= greatest(p_xp, 0)
$$;

-- ---------------------------------------------------------------------------------------------------
-- Profession skill-ups (items.js SKILL_UP, seeded as config skill_up): certain at the requirement,
-- fading over `window` points, never under `floor` below the cap. The first migration's windows (40 for
-- crafts, 50 for gathering, no floor) were shorter than the gap to the next recipe level (45) and the
-- next gathering tier (60), so no profession could ever leave its first tier.
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.skill_up_chance(p_kind text, p_skill int, p_req int) returns float8
language sql stable security definer set search_path = '' as $$
  select greatest((c.value -> p_kind ->> 'floor')::float8,
                  least(1, (p_req + (c.value -> p_kind ->> 'window')::float8 - p_skill) / (c.value -> p_kind ->> 'window')::float8))
    from aotd.config c where c.key = 'skill_up'
$$;

create or replace function aotd.gather_skill_up(p_character uuid, p_prof text, p_req int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_s int := aotd.skill_of(p_character, p_prof);
begin
  if v_s is not null and v_s < aotd.cfg('max_gather_skill')
     and random() < aotd.skill_up_chance('gather', v_s, p_req) then
    update aotd.professions set skill = skill + 1 where character_id = p_character and prof = p_prof;
  end if;
end;
$$;

-- craft_item as in the first migration; only the skill-up roll changed (aotd.skill_up_chance).
create or replace function aotd.craft_item(p_character uuid, p_recipe text, p_for_class text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_r aotd.recipes; v_skill int; v_q int; v_qual aotd.quality; v_m jsonb; v_lines int; v_profile text; v_users text[];
  v_new aotd.items; v_def aotd.item_defs; v_up boolean := false; v_slot smallint;
begin
  select * into v_r from aotd.recipes where id = p_recipe;
  if v_r.id is null then raise exception 'unknown recipe' using errcode = 'PT404'; end if;
  v_skill := aotd.skill_of(v_c.id, v_r.profession);
  if v_skill is null then raise exception 'needs %', v_r.profession using errcode = 'PT409'; end if;
  if v_skill < v_r.req_skill then raise exception 'needs skill %', v_r.req_skill using errcode = 'PT409'; end if;
  for v_m in select value from jsonb_array_elements(v_r.mats) loop
    perform aotd.take_stack(v_c.id, v_m ->> 'id', (v_m ->> 'qty')::int);
  end loop;

  v_q := aotd.roll_quality(v_skill, v_r.req_skill);
  select * into v_qual from aotd.quality where q = v_q;
  if v_skill < aotd.cfg('max_craft_skill') and random() < aotd.skill_up_chance('craft', v_skill, v_r.req_skill) then
    update aotd.professions set skill = skill + 1 where character_id = v_c.id and prof = v_r.profession;
    v_up := true;
  end if;

  if v_r.output_kind = 'gear' then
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

-- ---------------------------------------------------------------------------------------------------
-- Quest rewards, minted by items.js's rules.
-- ---------------------------------------------------------------------------------------------------

-- items.js questReward: a reward token -> one gear item in the bag, rolled for the character's class.
--   green_starter_weapon   uncommon, level max(2, yours), the class's first main-hand weapon type
--   blue_choice_lvlN       rare, level N, any base the class can equip (epic_choice_lvlN: epic)
--   blue_dungeon_token     rare, one level above yours
-- Named '<config reward_prefix for the rarity> <the base's plain name at that level>', as items.js names it.
-- Returns a null row for a token that is not one of these. Raises when the bag is full.
create or replace function aotd.reward_gear(p_character uuid, p_token text) returns aotd.items
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters; v_rarity text; v_lvl int; v_base text; v_m text[]; v_name text; v_none aotd.items;
begin
  select * into v_c from aotd.characters where id = p_character;
  if p_token = 'green_starter_weapon' then
    v_rarity := 'uncommon'; v_lvl := greatest(2, v_c.level);
    v_base := (select main_hand[1] from aotd.classes where id = v_c.class);
  elsif p_token = 'blue_dungeon_token' then
    v_rarity := 'rare'; v_lvl := v_c.level + 1;
  else
    v_m := regexp_match(p_token, '^(blue|epic)_choice_lvl(\d+)$');
    if v_m is null then return v_none; end if;
    v_rarity := case v_m[1] when 'epic' then 'epic' else 'rare' end;
    v_lvl := v_m[2]::int;
  end if;
  v_lvl := least(25, greatest(1, v_lvl));
  if v_base is null then
    select b.id into v_base from aotd.bases b where v_c.class = any (aotd.equippers(b.id)) order by random() limit 1;
  end if;
  v_name := ((select value from aotd.config where key = 'reward_prefix') ->> v_rarity) || ' '
         || (select r.name from aotd.recipes r where r.output_base = v_base and aotd.tier_of(r.level) = aotd.tier_of(v_lvl) order by r.level limit 1);
  return aotd.give_gear(v_c.id, v_base, v_name, v_lvl, v_rarity, v_c.class,
           aotd.roll_stats(v_base, v_c.class, v_lvl, v_rarity, (select lines from aotd.rarities where id = v_rarity), 1));
end;
$$;

-- items.js makeLegendary: a gear legendary is a level-25 legendary of its base with five stat lines and
-- the stat budget of an epic of the same slot + 10% (config legendary_stat_mult scales the legendary
-- rarity's budget down to that), rolled for its class, or for the earner when it is for everyone.
-- Returns a null row for a legendary that is not gear. Raises when the bag is full.
create or replace function aotd.reward_legendary(p_character uuid, p_id text) returns aotd.items
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters; v_l aotd.legendaries; v_users text[]; v_profile text; v_none aotd.items;
begin
  select * into v_c from aotd.characters where id = p_character;
  select * into v_l from aotd.legendaries where id = p_id;
  if v_l.id is null or v_l.base is null then return v_none; end if;
  v_users := aotd.equippers(v_l.base);
  v_profile := case when v_l.class = any (v_users) then v_l.class when v_c.class = any (v_users) then v_c.class else v_users[1] end;
  return aotd.give_gear(v_c.id, v_l.base, v_l.name, 25, 'legendary', v_profile,
           aotd.roll_stats(v_l.base, v_profile, 25, 'legendary', (select lines from aotd.rarities where id = 'legendary'),
                           aotd.cfg('legendary_stat_mult')::float8));
end;
$$;

-- Turn in: pays gold and XP from aotd.quests (never from the client), no faster than min_secs after
-- accepting, and mints the rewards: gear and legendaries into the bag, goods as stacks, story items and
-- the legendaries that are not gear as unlocks. XP is the row's flat xp (world.js quests) plus xp_pct
-- percent of world.js xpToLevel(level) (story questlines). A full bag raises PT409 and nothing is paid.
create or replace function aotd.turn_in_quest(p_character uuid, p_quest text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_q aotd.quests; v_p aotd.quest_progress; v_xp bigint; v_tok text; v_new aotd.items; v_g jsonb;
  v_minted jsonb := '[]'::jsonb; v_unlocks jsonb := '[]'::jsonb;
begin
  select * into v_q from aotd.quests where id = p_quest;
  select * into v_p from aotd.quest_progress where character_id = v_c.id and quest_id = p_quest for update;
  if v_q.id is null or v_p.state is distinct from 'active' then raise exception 'that quest is not active' using errcode = 'PT404'; end if;
  if v_p.accepted_at > now() - make_interval(secs => v_q.min_secs) then raise exception 'not done yet' using errcode = 'PT429'; end if;
  v_xp := v_q.xp + aotd.jround(v_q.xp_pct::float8 / 100 * aotd.xp_to_level(v_c.level));

  foreach v_tok in array v_q.reward_items loop
    if left(v_tok, 3) = 'qi_' or exists (select 1 from aotd.legendaries l where l.id = v_tok and l.base is null) then
      insert into aotd.unlocks (character_id, id) values (v_c.id, v_tok) on conflict do nothing;
      v_unlocks := v_unlocks || to_jsonb(v_tok);
    else
      if exists (select 1 from aotd.legendaries l where l.id = v_tok) then v_new := aotd.reward_legendary(v_c.id, v_tok);
      else v_new := aotd.reward_gear(v_c.id, v_tok);
      end if;
      if v_new.id is not null then v_minted := v_minted || jsonb_build_array(aotd.item_json(v_new)); end if;
    end if;
  end loop;
  for v_g in select value from jsonb_array_elements(v_q.reward_goods) loop
    perform aotd.give_stack(v_c.id, v_g ->> 0, (v_g ->> 1)::int);
  end loop;

  update aotd.quest_progress set state = 'done', completed_at = now(), times_completed = times_completed + 1
   where character_id = v_c.id and quest_id = p_quest;
  update aotd.characters set gold = least(gold + v_q.gold, 1000000000000), xp = xp + v_xp,
         level = greatest(level, aotd.level_for_xp(xp + v_xp))
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('gold', v_q.gold, 'xp', v_xp, 'items', to_jsonb(v_q.reward_items), 'minted', v_minted,
                            'unlocks', v_unlocks, 'goods', v_q.reward_goods, 'title', v_q.reward_title,
                            'character', aotd.char_json(v_c));
end;
$$;

-- load_character, with the character's unlocks and the consumable cooldowns still running (the character
-- json carries goods_slot and bag_slots, see char_json below).
create or replace function aotd.load_character(p_character uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_h aotd.houses;
  v_g bigint;
begin
  select * into v_h from aotd.houses where character_id = v_c.id;
  select group_id into v_g from aotd.group_members where character_id = v_c.id;
  return jsonb_build_object(
    'character', aotd.char_json(v_c),
    'items', (select coalesce(jsonb_agg(aotd.item_json(i) order by i.container, i.slot), '[]'::jsonb)
                from aotd.items i where i.owner_id = v_c.id and i.container in ('bag', 'bank', 'equip')),
    'equipment', (select coalesce(jsonb_object_agg(e.gear_slot, e.item_id), '{}'::jsonb) from aotd.equipment e where e.character_id = v_c.id),
    'professions', (select coalesce(jsonb_agg(jsonb_build_object('prof', p.prof, 'primary', p.is_primary, 'skill', p.skill)), '[]'::jsonb)
                      from aotd.professions p where p.character_id = v_c.id),
    'quests', (select coalesce(jsonb_agg(jsonb_build_object('quest', q.quest_id, 'state', q.state, 'progress', q.progress,
                 'accepted_at', q.accepted_at, 'completed_at', q.completed_at, 'times', q.times_completed)), '[]'::jsonb)
                 from aotd.quest_progress q where q.character_id = v_c.id),
    'unlocks', (select coalesce(jsonb_agg(u.id order by u.granted_at, u.id), '[]'::jsonb) from aotd.unlocks u where u.character_id = v_c.id),
    'cooldowns', (select coalesce(jsonb_object_agg(k.category, k.ready_at), '{}'::jsonb) from aotd.consumable_cooldowns k
                   where k.character_id = v_c.id and k.ready_at > now()),
    'group', case when v_g is null then null else aotd.group_json(v_g) end,
    'house', aotd.house_json(v_h.id, true));
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Round 3: consumables, the Bag of Holding On, the Register of First Sale, and the facts the legendary
-- chains' conditions ask about (how long a listing has stood, the seller's level, who looted an item).
-- Functions the first migration made are replaced whole with their change marked in the comment above
-- each; their signatures are the same, so every grant and caller stands.
-- ---------------------------------------------------------------------------------------------------

create or replace function aotd.has_unlock(p_character uuid, p_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from aotd.unlocks u where u.character_id = p_character and u.id = p_id)
$$;

-- The bag: 25 slots, 27 for the owner of the Bag of Holding On (config bag_slots_holding_on).
create or replace function aotd.bag_slots(p_character uuid) returns int
language sql stable security definer set search_path = '' as $$
  select case when aotd.has_unlock(p_character, 'leg_bag_holding_on') then aotd.cfg('bag_slots_holding_on')::int else 25 end
$$;

-- Who is looting in this transaction (set by claim_loot only): give_gear and give_stack stamp it on the
-- rows they make as looted_by. Null everywhere else (crafts, quest rewards, supplies, salvage).
create or replace function aotd.looter() returns uuid
language sql stable security definer set search_path = '' as $$
  select nullif(current_setting('aotd.looter', true), '')::uuid
$$;

-- free_bag_slot: the first free slot of the character's own bag size (was always 25).
create or replace function aotd.free_bag_slot(p_character uuid) returns smallint
language sql stable security definer set search_path = '' as $$
  select g::smallint from generate_series(0, aotd.bag_slots(p_character) - 1) g
   where not exists (select 1 from aotd.items i where i.owner_id = p_character and i.container = 'bag' and i.slot = g)
   order by g limit 1
$$;

-- item_json: with looted_by (the character who looted it; null for anything not looted).
create or replace function aotd.item_json(i aotd.items) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', i.id, 'kind', i.kind, 'def', i.def_id, 'base', i.base, 'name', i.name,
    'level', i.ilvl, 'rarity', i.rarity, 'qty', i.qty, 'stats', i.stats, 'profile', i.profile, 'quality', i.quality,
    'crafter', i.crafter, 'potency', i.potency, 'display', i.display, 'fair', i.value,
    'vendor', greatest(1, aotd.jround(i.value * aotd.cfg('vendor_rate')::float8)),
    'container', i.container, 'slot', i.slot, 'looted_by', i.looted_by,
    'gear_slot', (select e.gear_slot from aotd.equipment e where e.item_id = i.id)))
$$;

-- char_json: with goods_slot and bag_slots.
create or replace function aotd.char_json(c aotd.characters) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'server_id', c.server_id, 'name', c.name, 'race', c.race, 'class', c.class,
    'level', c.level, 'xp', c.xp, 'gold', c.gold, 'protected_slots', to_jsonb(c.protected_slots),
    'goods_slot', c.goods_slot, 'bag_slots', aotd.bag_slots(c.id),
    'pos', jsonb_build_array(c.pos_x, c.pos_y, c.pos_z), 'zone', c.zone, 'kills', c.kills, 'deaths', c.deaths)
$$;

-- give_gear: stamps looted_by while a loot claim is running.
create or replace function aotd.give_gear(p_owner uuid, p_base text, p_name text, p_ilvl int, p_rarity text, p_profile text, p_stats jsonb,
                               p_quality int default null, p_crafter text default null, p_display jsonb default '{}') returns aotd.items
language plpgsql security definer set search_path = '' as $$
declare v_slot smallint := aotd.free_bag_slot(p_owner); v_i aotd.items;
begin
  if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
  insert into aotd.items (kind, base, name, ilvl, rarity, profile, stats, quality, crafter, display, owner_id, container, slot, looted_by)
  values ('gear', p_base, p_name, p_ilvl, p_rarity, p_profile, coalesce(p_stats, '{}'), p_quality, p_crafter,
          case when jsonb_typeof(p_display) = 'object' and octet_length(p_display::text) <= 600 then p_display else '{}' end,
          p_owner, 'bag', v_slot, aotd.looter())
  returning * into v_i;
  return v_i;
end;
$$;

-- give_stack: stamps looted_by while a loot claim is running, and only tops up a stack with the same
-- looted_by, so looted goods never blend into bought ones (and the other way round).
create or replace function aotd.give_stack(p_owner uuid, p_def text, p_qty int, p_rarity text default 'common') returns int
language plpgsql security definer set search_path = '' as $$
declare v_d aotd.item_defs; v_left int := p_qty; v_i aotd.items; v_add int; v_slot smallint;
begin
  select * into v_d from aotd.item_defs where id = p_def;
  if v_d.id is null then raise exception 'unknown item %', p_def using errcode = 'PT400'; end if;
  if p_qty < 1 then return 0; end if;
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
    insert into aotd.items (kind, def_id, name, rarity, qty, owner_id, container, slot, looted_by)
    values (v_d.kind, v_d.id, v_d.name, p_rarity, v_add, p_owner, 'bag', v_slot, aotd.looter());
    v_left := v_left - v_add;
  end loop;
  return p_qty;
end;
$$;

-- move_item: the bag's last slot is the character's own (24, or 26 with the Bag of Holding On).
create or replace function aotd.move_item(p_character uuid, p_from text, p_from_slot int, p_to text, p_to_slot int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_a aotd.items; v_b aotd.items;
begin
  if p_from not in ('bag', 'bank') or p_to not in ('bag', 'bank') then
    raise exception 'items move between bag and bank (use equip_item for gear)' using errcode = 'PT400';
  end if;
  if (p_to = 'bag' and p_to_slot not between 0 and aotd.bag_slots(v_c.id) - 1) or (p_to = 'bank' and p_to_slot not between 0 and 79) then
    raise exception 'no such slot' using errcode = 'PT400';
  end if;
  select * into v_a from aotd.items where owner_id = v_c.id and container = p_from and slot = p_from_slot;
  if v_a.id is null then raise exception 'nothing in that slot' using errcode = 'PT404'; end if;
  select * into v_b from aotd.items where owner_id = v_c.id and container = p_to and slot = p_to_slot;
  if v_b.id = v_a.id then return jsonb_build_object('ok', true); end if;
  update aotd.items set container = p_to, slot = p_to_slot where id = v_a.id;
  if v_b.id is not null then
    update aotd.items set container = p_from, slot = p_from_slot where id = v_b.id;
  end if;
  return jsonb_build_object('ok', true, 'moved', v_a.id, 'swapped', v_b.id);
end;
$$;

-- set_protected_slots: a slot cannot be both one of the six and the goods slot; picking it as one of the
-- six clears the goods slot.
create or replace function aotd.set_protected_slots(p_character uuid, p_slots int[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_s smallint[];
begin
  select coalesce(array_agg(distinct x::smallint order by x::smallint), '{}') into v_s from unnest(p_slots) x;
  if not aotd.valid_protected(v_s) then
    raise exception 'pick exactly 6 different bag slots (0 to 24)' using errcode = 'PT400';
  end if;
  update aotd.characters set protected_slots = v_s,
         goods_slot = case when goods_slot = any (v_s) then null else goods_slot end
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('protected_slots', to_jsonb(v_s), 'goods_slot', v_c.goods_slot);
end;
$$;

-- The seventh protected slot (the Bag of Holding On only): it keeps goods and materials through a PvP
-- death and nothing else. p_slot null clears it. It cannot be one of the six protected slots.
create or replace function aotd.set_goods_slot(p_character uuid, p_slot int default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true);
begin
  if p_slot is not null then
    if not aotd.has_unlock(v_c.id, 'leg_bag_holding_on') then
      raise exception 'only the Bag of Holding On has a seventh protected slot' using errcode = 'PT403';
    end if;
    if p_slot < 0 or p_slot >= aotd.bag_slots(v_c.id) then raise exception 'no such slot' using errcode = 'PT400'; end if;
    if p_slot = any (v_c.protected_slots) then raise exception 'that slot is already protected' using errcode = 'PT409'; end if;
  end if;
  update aotd.characters set goods_slot = p_slot where id = v_c.id;
  return jsonb_build_object('goods_slot', p_slot, 'protected_slots', to_jsonb(v_c.protected_slots), 'bag_slots', aotd.bag_slots(v_c.id));
end;
$$;

-- Drink, apply or throw one consumable from the bag (items.js CONSUMABLE_USE, seeded as config
-- consumable_use: per effect the cooldown category, its cooldown and how long the effect lasts). One
-- comes off the stack, the category's cooldown starts, and the caller is told what to apply: the
-- fight runs on the client, the server owns the stack and the cooldown.
create or replace function aotd.use_consumable(p_character uuid, p_item bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_def aotd.item_defs; v_rule jsonb; v_cat text; v_cd numeric; v_dur numeric; v_ready timestamptz; v_left int;
begin
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag' for update;
  if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
  if v_i.kind <> 'consumable' then raise exception 'that is not something you can use' using errcode = 'PT400'; end if;
  select * into v_def from aotd.item_defs where id = v_i.def_id;
  v_rule := (select value -> v_def.effect from aotd.config where key = 'consumable_use');
  if v_rule is null then raise exception 'that does nothing' using errcode = 'PT400'; end if;
  v_cat := v_rule ->> 'category';
  v_cd := coalesce((v_rule ->> 'cooldown')::numeric, 0);
  v_dur := coalesce((v_rule ->> 'duration')::numeric, 0);
  select ready_at into v_ready from aotd.consumable_cooldowns where character_id = v_c.id and category = v_cat;
  if v_ready is not null and v_ready > now() then
    raise exception 'not ready yet (% s)', ceil(extract(epoch from v_ready - now()))::int using errcode = 'PT409';
  end if;
  v_left := v_i.qty - 1;
  if v_left <= 0 then delete from aotd.items where id = v_i.id;
  else update aotd.items set qty = v_left where id = v_i.id; end if;
  v_ready := now() + make_interval(secs => v_cd::double precision);
  if v_cd > 0 then
    insert into aotd.consumable_cooldowns (character_id, category, ready_at) values (v_c.id, v_cat, v_ready)
    on conflict (character_id, category) do update set ready_at = excluded.ready_at;
  end if;
  return jsonb_build_object('def', v_i.def_id, 'effect', v_def.effect, 'stat', v_def.stat, 'potency', v_i.potency, 'category', v_cat,
                            'cooldown_secs', v_cd, 'duration_secs', v_dur, 'ready_at', v_ready, 'left', greatest(v_left, 0));
end;
$$;

-- claim_loot: what it grants is stamped as this character's loot (items.looted_by).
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

-- house_json: the owner's level, whether the Register of First Sale stands in the store, each listing's
-- listed_at and whole listed_days, and self_looted on the owner's ledger rows.
create or replace function aotd.house_json(p_house bigint, p_owner boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', h.id, 'server_id', h.server_id, 'plot', h.plot, 'name', h.name, 'owner', h.owner_name,
    'owner_id', h.character_id, 'owner_level', (select c.level from aotd.characters c where c.id = h.character_id),
    'register', aotd.has_unlock(h.character_id, 'leg_register_first_sale'), 'grid', jsonb_build_array(h.grid_w, h.grid_h),
    'fixtures', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'x', f.x, 'y', f.y, 'rot', f.rot) order by f.id), '[]'::jsonb)
                   from aotd.fixtures f where f.house_id = h.id),
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'fixture_id', l.fixture_id, 'shelf_slot', l.shelf_slot,
                                   'price', l.price, 'listed_at', l.listed_at,
                                   'listed_days', floor(extract(epoch from now() - l.listed_at) / 86400)::int,
                                   'item', aotd.item_json(i)) order by l.id), '[]'::jsonb)
                   from aotd.listings l join aotd.items i on i.id = l.item_id where l.house_id = h.id),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'role', s.role, 'name', s.name, 'wage', s.wage) order by s.id), '[]'::jsonb)
                from aotd.staff s where s.house_id = h.id),
    'sales', case when p_owner then
               (select coalesce(jsonb_agg(x order by (x ->> 'id')::bigint desc), '[]'::jsonb) from (
                  select jsonb_build_object('id', s.id, 'kind', s.kind, 'item', s.item_name, 'qty', s.qty, 'value', s.value,
                                            'price', s.price, 'paid', s.paid, 'self_looted', s.self_looted, 'at', s.at) x
                    from aotd.sales s where s.house_id = h.id order by s.id desc limit 30) z)
             end)
  from aotd.houses h where h.id = p_house
$$;

-- list_houses: with the owner's level.
create or replace function aotd.list_houses(p_server bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not aotd.on_server(p_server) then raise exception 'join that server first' using errcode = 'PT403'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'plot', h.plot, 'name', h.name, 'owner', h.owner_name,
            'owner_level', (select c.level from aotd.characters c where c.id = h.character_id),
            'listings', (select count(*) from aotd.listings l where l.house_id = h.id),
            'online', aotd.is_present(h.character_id)) order by h.plot), '[]'::jsonb)
          from aotd.houses h where h.server_id = p_server);
end;
$$;

-- buy_from_shop: the ledger row says whether the seller looted the item themself. The price is the
-- posted price, as it always was (no legendary changes what a player pays).
create or replace function aotd.buy_from_shop(p_buyer uuid, p_listing bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_b aotd.characters := aotd.mine(p_buyer);
  v_l aotd.listings; v_h aotd.houses; v_i aotd.items; v_slot smallint; v_gold bigint;
begin
  select * into v_l from aotd.listings where id = p_listing for update;      -- lock order: listing first
  if v_l.id is null then raise exception 'that item is already gone' using errcode = 'PT404'; end if;
  select * into v_h from aotd.houses where id = v_l.house_id;
  if v_h.character_id = v_b.id then raise exception 'that is your own shelf' using errcode = 'PT400'; end if;
  if v_h.server_id <> v_b.server_id then raise exception 'that shop is on another server' using errcode = 'PT403'; end if;
  if not aotd.is_present(v_b.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;

  -- Both characters, ascending id, so two crossing purchases cannot deadlock.
  perform 1 from aotd.characters where id in (v_b.id, v_h.character_id) order by id for update;
  select gold into v_gold from aotd.characters where id = v_b.id;
  if v_gold < v_l.price then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  v_slot := aotd.free_bag_slot(v_b.id);
  if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;

  update aotd.characters set gold = gold - v_l.price where id = v_b.id;
  update aotd.characters set gold = least(gold + v_l.price, 1000000000000) where id = v_h.character_id;
  delete from aotd.listings where id = v_l.id;
  update aotd.items set owner_id = v_b.id, container = 'bag', slot = v_slot where id = v_l.item_id returning * into v_i;
  insert into aotd.sales (house_id, seller_id, buyer_id, kind, item_name, rarity, qty, value, price, paid, self_looted)
  values (v_h.id, v_h.character_id, v_b.id, 'player', v_i.name, v_i.rarity, v_i.qty, v_i.value, v_l.price, v_l.price,
          coalesce(v_i.looted_by = v_h.character_id, false));
  return jsonb_build_object('item', aotd.item_json(v_i), 'paid', v_l.price, 'gold', v_gold - v_l.price);
end;
$$;

-- settle_shop: the Register of First Sale is one more cashier that is always there (also with the owner
-- away and nobody hired), and its NPC customers tip config register_tip.pct of what they paid, at most
-- register_tip.capPerDay gold per house per UTC day. Each sold listing says whether it was self-looted.
create or replace function aotd.settle_shop(p_character uuid, p_listings bigint[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);   -- lock order: house first
  v_c aotd.characters;
  v_cashiers int; v_secs numeric; v_budget int; v_interval numeric;
  v_id bigint; v_l aotd.listings; v_i aotd.items; v_paid bigint;
  v_sold int := 0; v_income bigint := 0; v_wages bigint; v_wage_due bigint;
  v_register boolean; v_tip jsonb; v_today date := (now() at time zone 'utc')::date; v_tipped bigint; v_tips bigint := 0; v_self boolean;
  v_results jsonb := '[]'::jsonb;
begin
  v_c := aotd.mine(p_character, true);
  v_register := aotd.has_unlock(v_c.id, 'leg_register_first_sale');
  v_cashiers := (select count(*) from aotd.staff where house_id = v_h.id and role = 'cashier')::int
              + case when aotd.is_present(v_c.id) then 1 else 0 end
              + case when v_register then 1 else 0 end;
  v_secs := least(extract(epoch from now() - v_h.last_settled_at), 12 * 3600);
  v_interval := 45.0 / greatest(v_cashiers, 1);
  v_budget := case when v_cashiers = 0 then 0 else floor(v_secs / v_interval)::int end;

  foreach v_id in array coalesce(p_listings[1:200], '{}') loop
    exit when v_sold >= v_budget;
    select * into v_l from aotd.listings where id = v_id and house_id = v_h.id for update;
    continue when v_l.id is null;
    select * into v_i from aotd.items where id = v_l.item_id;
    v_paid := least(v_l.price, v_i.value * 2);
    v_self := coalesce(v_i.looted_by = v_c.id, false);
    insert into aotd.sales (house_id, seller_id, buyer_id, kind, item_name, rarity, qty, value, price, paid, self_looted)
    values (v_h.id, v_c.id, null, 'npc', v_i.name, v_i.rarity, v_i.qty, v_i.value, v_l.price, v_paid, v_self);
    delete from aotd.listings where id = v_l.id;
    delete from aotd.items where id = v_i.id;
    v_income := v_income + v_paid; v_sold := v_sold + 1;
    v_results := v_results || jsonb_build_array(jsonb_build_object('listing', v_l.id, 'paid', v_paid, 'self_looted', v_self));
  end loop;

  update aotd.houses
     set last_settled_at = case when v_sold < v_budget or v_budget = 0 then now()
                                else least(now(), last_settled_at + make_interval(secs => (v_sold * v_interval)::double precision)) end
   where id = v_h.id;

  v_wages := coalesce((select sum(wage) from aotd.staff where house_id = v_h.id), 0);
  v_wage_due := floor(v_wages * least(extract(epoch from now() - v_h.wages_paid_at), 12 * 3600) / 3600)::bigint;
  update aotd.houses set wages_paid_at = now() where id = v_h.id;

  -- The Register of First Sale: NPC customers tip a share of what they paid, capped per house per day.
  if v_register and v_income > 0 then
    v_tip := (select value from aotd.config where key = 'register_tip');
    v_tipped := case when v_h.tips_day is not distinct from v_today then v_h.tips_paid else 0 end;
    v_tips := greatest(0, least(floor(v_income * (v_tip ->> 'pct')::numeric)::bigint, (v_tip ->> 'capPerDay')::bigint - v_tipped));
    update aotd.houses set tips_day = v_today, tips_paid = v_tipped + v_tips where id = v_h.id;
  end if;

  update aotd.characters
     set gold = greatest(0, least(gold + v_income + v_tips, 1000000000000) - v_wage_due)
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('sold', v_results, 'income', v_income, 'tips', v_tips, 'wages', v_wage_due, 'gold', v_c.gold,
                            'budget', v_budget);
end;
$$;

-- report_kill: the goods slot of a Bag of Holding On keeps its stack when that is goods or materials
-- (anything else in it drops like the rest), and then the NPC insurer pays the killer config
-- goods_slot_bounty of the stack's fair value (new gold). The result carries the bounty.
create or replace function aotd.report_kill(p_killer uuid, p_victim uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_k aotd.characters := aotd.mine(p_killer);
  v_v aotd.characters;
  v_s aotd.servers;
  v_corpse aotd.corpses;
  v_n int; v_bounty bigint := 0;
begin
  select * into v_s from aotd.servers where id = v_k.server_id;
  if v_s.ruleset <> 'pvp' then raise exception 'there is no PvP on this server' using errcode = 'PT403'; end if;
  select * into v_v from aotd.characters where id = p_victim;
  if v_v.id is null or v_v.server_id <> v_k.server_id then raise exception 'no such player here' using errcode = 'PT404'; end if;
  if v_v.id = v_k.id or v_v.user_id = v_k.user_id then raise exception 'you cannot kill yourself for loot' using errcode = 'PT400'; end if;
  if not aotd.is_present(v_k.id) or not aotd.is_present(v_v.id) then
    raise exception 'both players must be in the world' using errcode = 'PT409';
  end if;

  perform 1 from aotd.characters where id in (v_k.id, v_v.id) order by id for update;
  select * into v_k from aotd.characters where id = p_killer;
  select * into v_v from aotd.characters where id = p_victim;
  if v_v.zone <> v_k.zone or sqrt(power(v_v.pos_x - v_k.pos_x, 2) + power(v_v.pos_z - v_k.pos_z, 2)) > 60 then
    raise exception 'too far away' using errcode = 'PT409';
  end if;
  if v_v.last_killed_at is not null and v_v.last_killed_at > now() - interval '30 seconds' then
    raise exception 'that player was just killed' using errcode = 'PT429';
  end if;
  if v_k.last_kill_at is not null and v_k.last_kill_at > now() - interval '3 seconds' then
    raise exception 'slow down' using errcode = 'PT429';
  end if;

  insert into aotd.corpses (server_id, victim_id, killer_id, pos_x, pos_y, pos_z, zone)
  values (v_s.id, v_v.id, v_k.id, v_v.pos_x, v_v.pos_y, v_v.pos_z, v_v.zone) returning * into v_corpse;
  update aotd.items set container = 'corpse', slot = null, corpse_id = v_corpse.id
   where owner_id = v_v.id and container = 'bag' and not (slot = any (v_v.protected_slots))
     and not (slot is not distinct from v_v.goods_slot and kind in ('goods', 'material') and aotd.has_unlock(v_v.id, 'leg_bag_holding_on'));
  get diagnostics v_n = row_count;
  -- The Bag of Holding On kept its goods slot: the NPC insurer pays the killer a bounty on that stack.
  select greatest(1, aotd.jround(i.value * aotd.cfg('goods_slot_bounty')::float8)) into v_bounty from aotd.items i
   where i.owner_id = v_v.id and i.container = 'bag' and i.slot = v_v.goods_slot and i.kind in ('goods', 'material')
     and not (i.slot = any (v_v.protected_slots)) and aotd.has_unlock(v_v.id, 'leg_bag_holding_on');
  v_bounty := coalesce(v_bounty, 0);
  update aotd.characters set last_killed_at = now(), deaths = deaths + 1 where id = v_v.id;
  update aotd.characters set last_kill_at = now(), kills = kills + 1, gold = least(gold + v_bounty, 1000000000000) where id = v_k.id;
  insert into aotd.kills (server_id, killer_id, victim_id, corpse_id, items) values (v_s.id, v_k.id, v_v.id, v_corpse.id, v_n);
  return aotd.corpse_json(v_corpse.id) || jsonb_build_object('bounty', v_bounty);
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Function grants, again: the new functions were born with PUBLIC execute. Take it all back, then hand
-- signed-in players exactly the RPCs: the first migration's list, plus use_consumable and set_goods_slot.
-- ---------------------------------------------------------------------------------------------------
revoke all on all functions in schema aotd from public, anon, authenticated;
grant execute on all functions in schema aotd to service_role;
grant execute on function
  aotd.on_server(bigint),
  aotd.can_use_topic(text),
  aotd.valid_protected(smallint[]),
  aotd.server_list(),
  aotd.join_server(text, bigint),
  aotd.leave_server(),
  aotd.heartbeat(uuid, real, real, real, text),
  aotd.create_character(bigint, text, text, text),
  aotd.load_character(uuid),
  aotd.move_item(uuid, text, int, text, int),
  aotd.equip_item(uuid, bigint, text),
  aotd.unequip_item(uuid, text),
  aotd.set_protected_slots(uuid, int[]),
  aotd.give_item(uuid, bigint, uuid),
  aotd.sell_to_vendor(uuid, bigint),
  aotd.buy_supplies(uuid, text, int),
  aotd.claim_loot(uuid, jsonb, bigint, bigint),
  aotd.learn_profession(uuid, text),
  aotd.unlearn_profession(uuid, text),
  aotd.craft_item(uuid, text, text),
  aotd.salvage_item(uuid, bigint),
  aotd.invite_to_group(uuid, uuid),
  aotd.my_invites(uuid),
  aotd.accept_invite(uuid, bigint),
  aotd.leave_group(uuid, uuid),
  aotd.accept_quest(uuid, text),
  aotd.quest_progress_save(uuid, text, jsonb),
  aotd.turn_in_quest(uuid, text),
  aotd.list_houses(bigint),
  aotd.list_shop(bigint),
  aotd.place_fixture(uuid, text, int, int, int),
  aotd.remove_fixture(uuid, bigint),
  aotd.expand_house(uuid),
  aotd.list_item(uuid, bigint, bigint, int, bigint),
  aotd.reprice(uuid, bigint, bigint),
  aotd.unlist_item(uuid, bigint),
  aotd.buy_from_shop(uuid, bigint),
  aotd.hire_staff(uuid, text, text),
  aotd.fire_staff(uuid, bigint),
  aotd.settle_shop(uuid, bigint[]),
  aotd.report_kill(uuid, uuid),
  aotd.list_corpses(bigint),
  aotd.loot_corpse(uuid, bigint, bigint[]),
  aotd.use_consumable(uuid, bigint),
  aotd.set_goods_slot(uuid, int)
to authenticated;
