-- Aisle of the Damned: the MMO backend. aisle-of-the-damned/docs/BACKEND.md explains it all;
-- docs/SHARED-IDS.md holds the shared ids and js/items.js (docs/ITEMS.md) is the source of truth for
-- every item rule. The reference rows between the GENERATED SEED markers are written from items.js,
-- classes.js, story.js and data.js by aisle-of-the-damned/tools/gen-backend-seed.mjs: never edit them
-- by hand.
--
-- Shards ("servers") of 128 players, PvE or PvP. Characters (race, class, level 1..25) carry a bag of
-- 25 slots of which 6 are protected (the bag of saving), a bank, 15 gear slots, professions (one
-- primary to skill 500, gathering to 300), quests, a group of up to 6, and a house plot on their
-- server with a shop in it: fixtures on a grid, items listed on them at a price, staff who sell while
-- the owner is away. Other players on the same server walk in and buy. Items never bind. On PvP
-- servers loot is better, and a kill drops every bag item outside the 6 protected slots into a corpse
-- the killer may loot first.
--
-- Lives in its own schema, `aotd`. Players never write a table directly except to slide their own
-- fixtures around (x, y, rot only, checked by a trigger). Money and items move only through the
-- SECURITY DEFINER functions below, which check auth.uid() and lock rows. Fair prices, vendor prices,
-- crafted quality and crafted stats are computed here, never taken from the client; looted gear is
-- checked against items.js's stat rules and stat budget. Movement and combat do not touch the
-- database: they go over Supabase Realtime broadcast on private channels (`aotd:server:<id>`,
-- `aotd:house:<id>`, `aotd:group:<id>`) that the realtime.messages policies at the bottom open only to
-- the right players.
--
-- Lock order, everywhere, to stay clear of deadlocks: listing / corpse / house / group row first, then
-- the characters involved in ascending id order. Every function that writes into a bag holds that
-- character's row lock, so two writes can never pick the same free slot.
--
-- Prerequisites on the project (not done by this file):
--   * Add `aotd` to the exposed schemas (Dashboard -> Project Settings -> Data API), so PostgREST
--     serves it with Accept-Profile / Content-Profile: aotd.
--   * Enable anonymous sign-ins (Authentication -> Sign In / Providers) if the game signs in anonymously.
--   * Optional: schedule aotd.sweep() every few minutes with pg_cron (see the end of this file).
--
-- forageAIv2 applies migrations one at a time: apply this file on its own (never `supabase db push`).
--
-- Numbers that also live in aisle-of-the-damned/js/net.js (RULES); tools/backend-check.mjs compares:
--   server capacity 128, a heartbeat counts for 2 minutes; bag 0..24 (25), exactly 6 protected; bank 0..79
--   PvP: killer-only loot 60 s, corpse 15 min, one report per victim per 30 s, within 60 units
--   NPC selling: one sale per 45 s per cashier (owner at the till counts as one), 12 h backlog at
--   most, an NPC pays at most 2x fair price. Everything from items.js is in aotd.config / the tables.

create schema if not exists aotd;
revoke all on schema aotd from public;
revoke all on schema aotd from anon;
grant usage on schema aotd to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------
-- Reference tables (rows generated from the game modules, see the GENERATED SEED block).
-- ---------------------------------------------------------------------------------------------------

create table aotd.config (key text primary key, value jsonb not null);

create table aotd.races (id text primary key, name text not null, home text not null);

-- items.js CLASS_GEAR: the one armor type a class wears, the weapon types per hand, and `uses`, every
-- stat the class gets value from (with its pick weight). `scale` shrinks a stat on that class's rolls.
create table aotd.classes (
  id             text primary key,
  name           text not null,
  roles          text[] not null,
  armor          text not null check (armor in ('cloth', 'leather', 'mail', 'plate')),
  primary_stats  text[] not null,
  main_hand      text[] not null,
  off_hand       text[] not null,
  ranged         text[] not null,
  instrument     text[] not null,
  uses           jsonb not null,
  scale          jsonb not null default '{}'
);

create table aotd.stat_cost (stat text primary key, cost numeric not null check (cost > 0));

create table aotd.rarities (
  id            text primary key,
  ord           int not null,
  lines         int not null,
  budget        numeric not null,
  value         numeric not null,
  crafted_only  boolean not null default false
);

create table aotd.quality (
  q       int primary key check (q between 94 and 101),
  mult    numeric not null,
  extra   numeric not null,
  extra2  numeric not null default 0,
  rarity  text not null
);

create table aotd.weapon_types (
  id          text primary key,
  slot        text not null check (slot in ('main_hand', 'off_hand', 'ranged', 'instrument')),
  hands       int not null check (hands in (1, 2)),
  kind        text not null,
  offhand_ok  boolean not null default false,
  weight      numeric not null
);

-- Every equippable thing a gear item can be (items.js BASES): plate_head ... cloth_feet, neck, ring,
-- trinket, and one per weapon type.
create table aotd.bases (
  id           text primary key,
  kind         text not null check (kind in ('armor', 'jewel', 'weapon')),
  armor_type   text check (armor_type in ('cloth', 'leather', 'mail', 'plate')),
  jewel        text check (jewel in ('neck', 'ring', 'trinket')),
  weapon_type  text references aotd.weapon_types (id),
  slot         text not null,
  slot_weight  numeric not null
);

-- Stackable things: shop goods (data.js), materials and consumables (items.js). Gear is not here.
create table aotd.item_defs (
  id            text primary key,
  name          text not null,
  kind          text not null check (kind in ('goods', 'material', 'consumable')),
  fair          bigint not null check (fair > 0),      -- per unit; consumables price from their recipe
  tier          int,                                   -- materials: 0 (any level) or 1..5
  source        text not null,                         -- herbalism | mining | skinning | salvage | drop | vendor | craft
  use           text,                                  -- materials: ore, hide, herb, wood, gem, cloth, dust, reagent...
  reagent       text,                                  -- goods: what salvaging them gives
  effect        text,                                  -- consumables
  stat          text,
  potency_base  numeric,
  potency_per   numeric,
  max_qty       int not null default 20 check (max_qty between 1 and 999)
);

create table aotd.recipes (
  id           text primary key,                       -- '<profession>:<base or consumable>:<level>'
  profession   text not null,
  name         text not null,
  level        int not null check (level between 1 and 25),
  req_skill    int not null,
  output_kind  text not null check (output_kind in ('gear', 'consumable')),
  output_base  text references aotd.bases (id),
  output_id    text references aotd.item_defs (id),
  mats         jsonb not null,                         -- [{id, qty}]
  yields       int not null default 1,
  mat_cost     bigint not null                         -- sum of the mats' fair prices (consumable pricing)
);

-- Questlines from story.js (one row per line; steps stay in story.js). repeat 'daily' / 'repeatable'
-- rows are the level-25 money work.
create table aotd.quests (
  id            text primary key,
  title         text not null,
  line_kind     text not null,
  min_level     int not null default 1 check (min_level between 1 and 25),
  race          text,
  class         text,
  prereqs       text[] not null default '{}',
  prereqs_any   text[] not null default '{}',
  gold          bigint not null default 0 check (gold between 0 and 100000),
  xp_pct        numeric not null default 0 check (xp_pct between 0 and 100),   -- percent of a level
  reward_items  text[] not null default '{}',
  reward_goods  jsonb not null default '[]' check (jsonb_typeof(reward_goods) = 'array'),   -- [[good id, qty], ...]
  reward_title  text,
  repeat        text not null default 'once' check (repeat in ('once', 'daily', 'repeatable')),
  min_secs      int not null default 60 check (min_secs >= 0)                  -- fastest believable turn-in
);

-- BEGIN GENERATED SEED (tools/gen-backend-seed.mjs; do not edit by hand)
insert into aotd.config (key, value) values
  ('max_level', '25'::jsonb),
  ('max_craft_skill', '500'::jsonb),
  ('max_gather_skill', '300'::jsonb),
  ('vendor_rate', '0.15'::jsonb),
  ('pvp_drop_bonus', '0.3'::jsonb),
  ('q_low', '[30,25,20,13,8,4]'::jsonb),
  ('q_high', '[4,9,16,24,27,20]'::jsonb),
  ('group_size', '6'::jsonb)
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
  ('slime_jelly', 'Slime Jelly', 'goods', 12, null, 'drop', null, 'slime_gel', null, null, null, null, 20),
  ('bat_wings', 'Bat Wings', 'goods', 18, null, 'drop', null, 'wing_membrane', null, null, null, null, 20),
  ('mushroom_caps', 'Mushroom Caps', 'goods', 10, null, 'drop', null, 'spore_powder', null, null, null, null, 20),
  ('bone_meal', 'Bone Meal', 'goods', 15, null, 'drop', null, 'bone_dust', null, null, null, null, 20),
  ('ecto_soda', 'Ectoplasm Soda', 'goods', 25, null, 'drop', null, 'ecto_essence', null, null, null, null, 20),
  ('dragon_pepper', 'Dragon Pepper', 'goods', 40, null, 'drop', null, 'pepper_oil', null, null, null, null, 20),
  ('mimic_teeth', 'Mimic Teeth', 'goods', 60, null, 'drop', null, 'mimic_enamel', null, null, null, null, 20),
  ('rat_tails', 'Rat Tails (by the dozen)', 'goods', 6, null, 'drop', null, null, null, null, null, null, 20),
  ('flour_sacks', 'Flour Sacks', 'goods', 8, null, 'drop', null, null, null, null, null, null, 20),
  ('crow_eggs', 'Crowbird Eggs', 'goods', 9, null, 'drop', null, null, null, null, null, null, 20),
  ('honeycomb', 'Wasp Honeycomb', 'goods', 14, null, 'drop', null, null, null, null, null, null, 20),
  ('spore_flour', 'Spore Flour', 'goods', 13, null, 'drop', null, null, null, null, null, null, 20),
  ('gear_grease', 'Gearbox Grease', 'goods', 16, null, 'drop', null, null, null, null, null, null, 20),
  ('clockwork_springs', 'Clockwork Springs', 'goods', 22, null, 'drop', null, null, null, null, null, null, 20),
  ('truffles', 'Boar Truffles', 'goods', 30, null, 'drop', null, null, null, null, null, null, 20),
  ('thorn_jerky', 'Thornhog Jerky', 'goods', 19, null, 'drop', null, null, null, null, null, null, 20),
  ('glow_nectar', 'Glowfly Nectar', 'goods', 20, null, 'drop', null, null, null, null, null, null, 20),
  ('lantern_oil', 'Lantern Oil', 'goods', 12, null, 'drop', null, null, null, null, null, null, 20),
  ('kelp_crisps', 'Reef Kelp Crisps', 'goods', 11, null, 'drop', null, null, null, null, null, null, 20),
  ('sea_salt', 'Lanternmere Sea Salt', 'goods', 9, null, 'drop', null, null, null, null, null, null, 20),
  ('fae_gossamer', 'Fae Gossamer', 'goods', 35, null, 'drop', null, null, null, null, null, null, 20),
  ('woodland_honey', 'Middling Honey', 'goods', 16, null, 'drop', null, null, null, null, null, null, 20),
  ('contraband_candy', 'Contraband Candy', 'goods', 28, null, 'drop', null, null, null, null, null, null, 20),
  ('grey_lint', 'Grey Lint', 'goods', 14, null, 'drop', null, null, null, null, null, null, 20),
  ('orchard_cider', 'Wilted Cider', 'goods', 26, null, 'drop', null, null, null, null, null, null, 20),
  ('dust_fluff', 'Dust Bunny Fluff', 'goods', 20, null, 'drop', null, null, null, null, null, null, 20),
  ('frost_cream', 'Yeti Cream', 'goods', 32, null, 'drop', null, null, null, null, null, null, 20),
  ('ice_cubes', 'Everfrost Cubes', 'goods', 38, null, 'drop', null, null, null, null, null, null, 20),
  ('mire_eels', 'Mire Eels', 'goods', 30, null, 'drop', null, null, null, null, null, null, 20),
  ('ember_coals', 'Ember Briquettes', 'goods', 34, null, 'drop', null, null, null, null, null, null, 20),
  ('vanishing_crumbs', 'Vanishing Crumbs', 'goods', 45, null, 'drop', null, null, null, null, null, null, 20),
  ('crater_glass', 'Crater Glass', 'goods', 55, null, 'drop', null, null, null, null, null, null, 20),
  ('golden_coupon', 'Gilded Coupon', 'goods', 120, null, 'drop', null, null, null, null, null, null, 20),
  ('cellar_thyme', 'Cellar Thyme', 'material', 3, 1, 'herbalism', 'herb', null, null, null, null, null, 200),
  ('sporecap_sage', 'Sporecap Sage', 'material', 6, 2, 'herbalism', 'herb', null, null, null, null, null, 200),
  ('gravebloom', 'Gravebloom', 'material', 11, 3, 'herbalism', 'herb', null, null, null, null, null, 200),
  ('emberleaf', 'Emberleaf', 'material', 18, 4, 'herbalism', 'herb', null, null, null, null, null, 200),
  ('frostmint', 'Frostmint', 'material', 28, 5, 'herbalism', 'herb', null, null, null, null, null, 200),
  ('crate_pine', 'Crate Pine', 'material', 3, 1, 'herbalism', 'wood', null, null, null, null, null, 200),
  ('mossbark', 'Mossbark', 'material', 6, 2, 'herbalism', 'wood', null, null, null, null, null, 200),
  ('boneash_wood', 'Bone-Ash Wood', 'material', 11, 3, 'herbalism', 'wood', null, null, null, null, null, 200),
  ('ember_oak', 'Ember Oak', 'material', 18, 4, 'herbalism', 'wood', null, null, null, null, null, 200),
  ('lanternwood', 'Lanternwood', 'material', 28, 5, 'herbalism', 'wood', null, null, null, null, null, 200),
  ('tin_scrap', 'Tin Scrap', 'material', 3, 1, 'mining', 'ore', null, null, null, null, null, 200),
  ('copper_coil', 'Copper Coil', 'material', 6, 2, 'mining', 'ore', null, null, null, null, null, 200),
  ('iron_rebar', 'Iron Rebar', 'material', 11, 3, 'mining', 'ore', null, null, null, null, null, 200),
  ('emberite_ore', 'Emberite Ore', 'material', 18, 4, 'mining', 'ore', null, null, null, null, null, 200),
  ('frostsilver_ore', 'Frostsilver Ore', 'material', 28, 5, 'mining', 'ore', null, null, null, null, null, 200),
  ('cloudy_quartz', 'Cloudy Quartz', 'material', 9, 1, 'mining', 'gem', null, null, null, null, null, 200),
  ('spore_amber', 'Spore Amber', 'material', 18, 2, 'mining', 'gem', null, null, null, null, null, 200),
  ('bone_opal', 'Bone Opal', 'material', 33, 3, 'mining', 'gem', null, null, null, null, null, 200),
  ('fire_garnet', 'Fire Garnet', 'material', 54, 4, 'mining', 'gem', null, null, null, null, null, 200),
  ('frost_sapphire', 'Frost Sapphire', 'material', 84, 5, 'mining', 'gem', null, null, null, null, null, 200),
  ('scrappy_hide', 'Scrappy Hide', 'material', 3, 1, 'skinning', 'hide', null, null, null, null, null, 200),
  ('spongy_hide', 'Spongy Hide', 'material', 6, 2, 'skinning', 'hide', null, null, null, null, null, 200),
  ('grave_hide', 'Grave Hide', 'material', 11, 3, 'skinning', 'hide', null, null, null, null, null, 200),
  ('scorched_hide', 'Scorched Hide', 'material', 18, 4, 'skinning', 'hide', null, null, null, null, null, 200),
  ('frostfur_hide', 'Frostfur Hide', 'material', 28, 5, 'skinning', 'hide', null, null, null, null, null, 200),
  ('burlap_scrap', 'Burlap Scrap', 'material', 3, 1, 'drop', 'cloth', null, null, null, null, null, 200),
  ('linen_scrap', 'Linen Scrap', 'material', 6, 2, 'drop', 'cloth', null, null, null, null, null, 200),
  ('velvet_scrap', 'Velvet Scrap', 'material', 11, 3, 'drop', 'cloth', null, null, null, null, null, 200),
  ('spidersilk', 'Spidersilk', 'material', 18, 4, 'drop', 'cloth', null, null, null, null, null, 200),
  ('moonweave', 'Moonweave', 'material', 28, 5, 'drop', 'cloth', null, null, null, null, null, 200),
  ('sinew', 'Sinew String', 'material', 4, 0, 'skinning', 'string', null, null, null, null, null, 200),
  ('glimmer_dust', 'Glimmer Dust', 'material', 8, 0, 'salvage', 'dust', null, null, null, null, null, 200),
  ('markdown_essence', 'Essence of Markdown', 'material', 25, 0, 'salvage', 'essence', null, null, null, null, null, 200),
  ('clearance_crystal', 'Clearance Crystal', 'material', 70, 0, 'salvage', 'crystal', null, null, null, null, null, 200),
  ('slime_gel', 'Slime Gel', 'material', 5, 1, 'salvage', 'reagent', null, null, null, null, null, 200),
  ('wing_membrane', 'Wing Membrane', 'material', 7, 1, 'salvage', 'reagent', null, null, null, null, null, 200),
  ('spore_powder', 'Spore Powder', 'material', 5, 2, 'salvage', 'reagent', null, null, null, null, null, 200),
  ('bone_dust', 'Bone Dust', 'material', 6, 3, 'salvage', 'reagent', null, null, null, null, null, 200),
  ('ecto_essence', 'Ecto Essence', 'material', 10, 3, 'salvage', 'reagent', null, null, null, null, null, 200),
  ('pepper_oil', 'Pepper Oil', 'material', 16, 4, 'salvage', 'reagent', null, null, null, null, null, 200),
  ('mimic_enamel', 'Mimic Enamel', 'material', 24, 5, 'salvage', 'reagent', null, null, null, null, null, 200),
  ('thread', 'Spool of Thread', 'material', 1, 0, 'vendor', 'thread', null, null, null, null, null, 200),
  ('vial', 'Empty Vial', 'material', 1, 0, 'vendor', 'vial', null, null, null, null, null, 200),
  ('flux', 'Smithing Flux', 'material', 2, 0, 'vendor', 'flux', null, null, null, null, null, 200),
  ('varnish', 'Luthier Varnish', 'material', 2, 0, 'vendor', 'varnish', null, null, null, null, null, 200),
  ('healing_tonic', 'Restock Tonic', 'consumable', 1, null, 'craft', null, null, 'heal', null, 40, 18, 20),
  ('vigor_elixir', 'Double-Shift Elixir', 'consumable', 1, null, 'craft', null, null, 'buff', 'sta', 3, 1.2, 20),
  ('focus_draught', 'Fine-Print Draught', 'consumable', 1, null, 'craft', null, null, 'buff', 'int', 3, 1.2, 20),
  ('calm_soda', 'Calm-Down Soda', 'consumable', 1, null, 'craft', null, null, 'buff', 'resist_cc', 4, 1.5, 20),
  ('shiv_poison', 'Clearance Poison', 'consumable', 1, null, 'craft', null, null, 'poison', null, 6, 2.5, 20),
  ('pepper_bomb', 'Pepper Spray Flask', 'consumable', 1, null, 'craft', null, null, 'damage', null, 30, 12, 20)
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

insert into aotd.quests (id, title, line_kind, min_level, race, class, prereqs, prereqs_any, gold, xp_pct, reward_items, reward_goods, reward_title, repeat, min_secs) values
  ('intro_hearthfolk', 'The Bread Shortage', 'race_intro', 1, 'hearthfolk', null, '{}', '{}', 25, 8, '{"green_starter_weapon"}', '[]'::jsonb, null, 'once', 360),
  ('intro_mosskin', 'Nothing Comes Back', 'race_intro', 1, 'mosskin', null, '{}', '{}', 25, 8, '{"green_starter_weapon"}', '[]'::jsonb, null, 'once', 360),
  ('intro_brassborn', 'Stocktake at Gearhold', 'race_intro', 1, 'brassborn', null, '{}', '{}', 25, 8, '{"green_starter_weapon"}', '[]'::jsonb, null, 'once', 360),
  ('intro_tuskling', 'The Hunt That Wasn''t', 'race_intro', 1, 'tuskling', null, '{}', '{}', 25, 8, '{"green_starter_weapon"}', '[]'::jsonb, null, 'once', 360),
  ('intro_glimmerfae', 'Lights Out', 'race_intro', 1, 'glimmerfae', null, '{}', '{}', 25, 8, '{"green_starter_weapon"}', '[]'::jsonb, null, 'once', 360),
  ('main_a1_two_rocks', 'Warden of Two Rocks', 'main', 5, null, null, '{}', '{"intro_hearthfolk","intro_mosskin","intro_brassborn","intro_tuskling","intro_glimmerfae"}', 60, 10, '{"qi_grubbs_regard","blue_choice_lvl5"}', '[]'::jsonb, 'Rock Friend', 'once', 300),
  ('main_a1_root_cellar', 'Under the Floorboards', 'main', 5, null, null, '{"main_a1_two_rocks"}', '{}', 80, 6, '{"blue_dungeon_token"}', '[]'::jsonb, null, 'once', 240),
  ('main_a2_stocktake', 'Stocktake', 'main', 6, null, null, '{"main_a1_root_cellar"}', '{}', 120, 6, '{}', '[]'::jsonb, null, 'once', 300),
  ('main_a2_fungal_deeps', 'The Returns Desk', 'main', 9, null, null, '{"main_a2_stocktake"}', '{}', 160, 6, '{"qi_returns_slip","blue_choice_lvl10"}', '[]'::jsonb, null, 'once', 180),
  ('main_a3_shrinkage', 'Shrinkage', 'main', 11, null, null, '{"main_a2_fungal_deeps"}', '{}', 220, 5, '{}', '[]'::jsonb, null, 'once', 240),
  ('main_a3_bone_pantry', 'The Late Shift', 'main', 14, null, null, '{"main_a3_shrinkage"}', '{}', 280, 6, '{"qi_late_shift_timecard","blue_choice_lvl15"}', '[]'::jsonb, null, 'once', 180),
  ('main_a4_takeover', 'Hostile Takeover', 'main', 16, null, null, '{"main_a3_bone_pantry"}', '{}', 400, 5, '{}', '[]'::jsonb, null, 'once', 240),
  ('main_a4_ember_warehouse', 'Lot One', 'main', 19, null, null, '{"main_a4_takeover"}', '{}', 550, 6, '{"qi_vane_deed","epic_choice_lvl20"}', '[]'::jsonb, null, 'once', 120),
  ('grubb_other_rock', 'Rock, and No Other Rock', 'grubb', 21, null, null, '{"main_a4_ember_warehouse"}', '{}', 300, 5, '{}', '[]'::jsonb, null, 'once', 240),
  ('main_a5_freezer_aisle', 'The Walk-In', 'main', 24, null, null, '{"grubb_other_rock"}', '{}', 900, 8, '{"epic_choice_lvl25"}', '[]'::jsonb, null, 'once', 180),
  ('main_a5_spare_key', 'The Spare Key', 'main', 25, null, null, '{"main_a5_freezer_aisle"}', '{}', 1500, 0, '{"qi_spare_key"}', '[]'::jsonb, 'Keyholder', 'once', 180),
  ('leg_chain_bouncer', 'Nobody Gets Past', 'legendary', 25, null, 'bouncer', '{"main_a5_spare_key"}', '{}', 500, 0, '{"leg_velvet_rope"}', '[]'::jsonb, 'Not On The List', 'once', 540),
  ('leg_chain_butcher', 'A Fair Slice', 'legendary', 25, null, 'butcher', '{"main_a5_spare_key"}', '{}', 500, 0, '{"leg_final_cut"}', '[]'::jsonb, 'The Fair Slice', 'once', 480),
  ('leg_chain_shift_lead', 'Manager on Duty', 'legendary', 25, null, 'shift_lead', '{"main_a5_spare_key"}', '{}', 500, 0, '{"leg_override_key"}', '[]'::jsonb, 'Manager on Duty', 'once', 540),
  ('leg_chain_shoplifter', 'Nobody Remembers Buying It', 'legendary', 25, null, 'shoplifter', '{"main_a5_spare_key"}', '{}', 500, 0, '{"leg_five_finger_discount"}', '[]'::jsonb, 'Five-Finger', 'once', 540),
  ('leg_chain_stocker', 'Price Check', 'legendary', 25, null, 'stocker', '{"main_a5_spare_key"}', '{}', 500, 0, '{"leg_tagwell_price_gun"}', '[]'::jsonb, 'Price Checker', 'once', 480),
  ('leg_chain_greeter', 'Welcome', 'legendary', 25, null, 'greeter', '{"main_a5_spare_key"}', '{}', 500, 0, '{"leg_first_morning_chime"}', '[]'::jsonb, 'First Morning', 'once', 480),
  ('leg_chain_mender', 'Everything Comes Back', 'legendary', 25, null, 'mender', '{"main_a5_spare_key"}', '{}', 500, 0, '{"leg_lost_and_found"}', '[]'::jsonb, 'Lost and Found', 'once', 540),
  ('leg_chain_wrangler', 'Round Up', 'legendary', 25, null, 'wrangler', '{"main_a5_spare_key"}', '{}', 500, 0, '{"leg_corralbreaker"}', '[]'::jsonb, 'Corral Boss', 'once', 600),
  ('leg_chain_hexer', 'Use By', 'legendary', 25, null, 'hexer', '{"main_a5_spare_key"}', '{}', 500, 0, '{"leg_best_before"}', '[]'::jsonb, 'Best Before', 'once', 540),
  ('leg_chain_auditor', 'The Discrepancy', 'legendary', 25, null, 'auditor', '{"main_a5_spare_key"}', '{}', 500, 0, '{"leg_ledger_abridged"}', '[]'::jsonb, 'Auditor of the Ledger', 'once', 480),
  ('leg_chain_register', 'The First Sale', 'legendary', 25, null, null, '{"main_a5_spare_key"}', '{}', 0, 0, '{"leg_register_first_sale"}', '[]'::jsonb, 'First Sale', 'once', 600),
  ('leg_chain_bag', 'Holding On', 'legendary', 25, null, null, '{"main_a5_spare_key"}', '{}', 0, 0, '{"leg_bag_holding_on"}', '[]'::jsonb, 'Holding On', 'once', 540),
  ('leg_chain_pocket_rocks', 'Two Pebbles', 'legendary', 25, null, null, '{"main_a5_spare_key","grubb_other_rock"}', '{}', 0, 0, '{"leg_pocket_rocks"}', '[]'::jsonb, 'Walks the Path', 'once', 480),
  ('q_weevils_in_the_rye', 'Weevils in the Rye', 'leveling', 1, null, null, '{}', '{}', 9, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_eggs_for_the_ovens', 'Eggs for the Ovens', 'leveling', 1, null, null, '{}', '{}', 13, 2, '{}', '[["crow_eggs",2]]'::jsonb, null, 'once', 60),
  ('q_crumbs_everywhere', 'Crumbs Everywhere', 'leveling', 1, null, null, '{}', '{}', 17, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_thyme_for_the_herb_loaf', 'Thyme for the Herb Loaf', 'leveling', 1, null, null, '{}', '{}', 17, 1.5, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_stuffing_the_scarecrows', 'Stuffing the Scarecrows', 'leveling', 2, null, null, '{}', '{}', 22, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_grain_bin_king', 'The Grain Bin King', 'leveling', 3, null, null, '{}', '{}', 55, 4, '{}', '[["rat_tails",5]]'::jsonb, null, 'once', 60),
  ('q_crumbton_bake_sale', 'Crumbton Bake Sale', 'repeatable', 1, null, null, '{}', '{}', 24, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_slime_in_the_millrace', 'Slime in the Millrace', 'leveling', 3, null, null, '{}', '{}', 27, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_sweetening_the_flour', 'Sweetening the Flour', 'leveling', 4, null, null, '{}', '{}', 33, 2, '{}', '[["honeycomb",2]]'::jsonb, null, 'once', 60),
  ('q_coyote_count', 'Coyote Count', 'leveling', 5, null, null, '{}', '{}', 39, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_grain_thieves', 'Grain Thieves', 'leveling', 6, null, null, '{}', '{}', 46, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_wanted_hogshead', 'Wanted: Hogshead', 'leveling', 7, null, null, '{}', '{}', 107, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_flour_to_puffbottom', 'Flour to Puffbottom', 'leveling', 4, null, null, '{}', '{}', 30, 1.5, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_jelly_for_the_millers', 'Jelly for the Millers', 'repeatable', 5, null, null, '{}', '{}', 55, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_hollow_eyes', 'Hollow Eyes', 'leveling', 7, null, null, '{}', '{}', 53, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_murder_on_the_ridge', 'The Murder on the Ridge', 'leveling', 8, null, null, '{}', '{}', 61, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bad_moon_rising', 'Bad Moon Rising', 'leveling', 9, null, null, '{}', '{}', 69, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_court_adjourned', 'Court Adjourned', 'leveling', 10, null, null, '{}', '{}', 156, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_sage_harvest', 'Sage Harvest', 'repeatable', 8, null, null, '{}', '{}', 61, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_ticks_in_the_nursery', 'Ticks in the Nursery', 'leveling', 1, null, null, '{}', '{}', 9, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_sporelings_who_wandered_off', 'Sporelings Who Wandered Off', 'leveling', 1, null, null, '{}', '{}', 13, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_wings_for_the_window', 'Wings for the Window', 'leveling', 1, null, null, '{}', '{}', 17, 2, '{}', '[["bat_wings",2]]'::jsonb, null, 'once', 60),
  ('q_crawlers_in_the_mulch', 'Crawlers in the Mulch', 'leveling', 2, null, null, '{}', '{}', 22, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_grandmother_morel_won_t_wake_up', 'Grandmother Morel Won''t Wake Up', 'leveling', 3, null, null, '{}', '{}', 55, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_caps_by_the_sack', 'Caps by the Sack', 'repeatable', 1, null, null, '{}', '{}', 24, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_stalked', 'Stalked', 'leveling', 3, null, null, '{}', '{}', 27, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_weavers_in_the_thicket', 'Weavers in the Thicket', 'leveling', 4, null, null, '{}', '{}', 33, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_mossbark', 'Mossbark', 'leveling', 5, null, null, '{}', '{}', 39, 1.5, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_briar_wolves', 'Briar Wolves', 'leveling', 6, null, null, '{}', '{}', 46, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_old_puffbelly', 'Old Puffbelly', 'leveling', 7, null, null, '{}', '{}', 107, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_spore_flour_for_millbrook', 'Spore Flour for Millbrook', 'leveling', 5, null, null, '{}', '{}', 35, 1.5, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_shamblers', 'Shamblers', 'leveling', 7, null, null, '{}', '{}', 53, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_rotcap_heresy', 'The Rotcap Heresy', 'leveling', 9, null, null, '{}', '{}', 69, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bat_wings_by_the_tray', 'Bat Wings by the Tray', 'leveling', 8, null, null, '{}', '{}', 61, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_sludgemother', 'The Sludgemother', 'leveling', 10, null, null, '{}', '{}', 156, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_rust_mites', 'Rust Mites', 'leveling', 1, null, null, '{}', '{}', 9, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_springs_from_the_bats', 'Springs from the Bats', 'leveling', 1, null, null, '{}', '{}', 13, 2, '{}', '[["clockwork_springs",2]]'::jsonb, null, 'once', 60),
  ('q_rust_never_sleeps', 'Rust Never Sleeps', 'leveling', 1, null, null, '{}', '{}', 17, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_tin_for_the_terraces', 'Tin for the Terraces', 'leveling', 1, null, null, '{}', '{}', 17, 1.5, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_imps_in_the_spanners', 'Imps in the Spanners', 'leveling', 2, null, null, '{}', '{}', 22, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_foreman_clank_s_last_shift', 'Foreman Clank''s Last Shift', 'leveling', 3, null, null, '{}', '{}', 55, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_grease_monkey', 'Grease Monkey', 'repeatable', 2, null, null, '{}', '{}', 31, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_wolves_on_the_line', 'Wolves on the Line', 'leveling', 3, null, null, '{}', '{}', 27, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_crate_expectations', 'Crate Expectations', 'leveling', 4, null, null, '{}', '{}', 33, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_hornet_nest', 'Hornet Nest', 'leveling', 5, null, null, '{}', '{}', 39, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_ore_thieves', 'Ore Thieves', 'leveling', 6, null, null, '{}', '{}', 46, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_clear_the_rockslide', 'Clear the Rockslide', 'leveling', 7, null, null, '{}', '{}', 107, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_springs_to_snoutholt', 'Springs to Snoutholt', 'leveling', 5, null, null, '{}', '{}', 35, 1.5, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_screechers', 'Screechers', 'leveling', 7, null, null, '{}', '{}', 53, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_stop_digging', 'Stop Digging', 'leveling', 8, null, null, '{}', '{}', 61, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_copper_seam', 'Copper Seam', 'leveling', 8, null, null, '{}', '{}', 61, 1.5, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_lights_out_in_the_shafts', 'Lights Out in the Shafts', 'leveling', 9, null, null, '{}', '{}', 69, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_boilerheart', 'Boilerheart', 'leveling', 10, null, null, '{}', '{}', 156, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_nibblers', 'Nibblers', 'leveling', 1, null, null, '{}', '{}', 9, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_jerky_season', 'Jerky Season', 'leveling', 1, null, null, '{}', '{}', 13, 2, '{}', '[["thorn_jerky",2]]'::jsonb, null, 'once', 60),
  ('q_jackals_at_the_caravan', 'Jackals at the Caravan', 'leveling', 1, null, null, '{}', '{}', 17, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_thistle_turnips', 'Thistle Turnips', 'leveling', 2, null, null, '{}', '{}', 22, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_old_scarback', 'Old Scarback', 'leveling', 3, null, null, '{}', '{}', 55, 4, '{}', '[["thorn_jerky",3]]'::jsonb, null, 'once', 60),
  ('q_jerky_for_the_road', 'Jerky for the Road', 'repeatable', 2, null, null, '{}', '{}', 31, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_truffle_season', 'Truffle Season', 'leveling', 3, null, null, '{}', '{}', 27, 2, '{}', '[["truffles",1]]'::jsonb, null, 'once', 60),
  ('q_barrow_spiders', 'Barrow Spiders', 'leveling', 4, null, null, '{}', '{}', 33, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_dug_too_deep', 'Dug Too Deep', 'leveling', 5, null, null, '{}', '{}', 39, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_poachers', 'Poachers', 'leveling', 6, null, null, '{}', '{}', 46, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_put_the_warden_to_rest', 'Put the Warden to Rest', 'leveling', 7, null, null, '{}', '{}', 107, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_truffles_for_switchback', 'Truffles for Switchback', 'leveling', 5, null, null, '{}', '{}', 35, 1.5, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_razorhogs', 'Razorhogs', 'leveling', 7, null, null, '{}', '{}', 53, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_dust_in_the_wind', 'Dust in the Wind', 'leveling', 8, null, null, '{}', '{}', 61, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_raider_tax', 'Raider Tax', 'leveling', 9, null, null, '{}', '{}', 69, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_gutgrin_s_fall', 'Gutgrin''s Fall', 'leveling', 10, null, null, '{}', '{}', 156, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_shriek_hen_eggs', 'Shriek-Hen Eggs', 'repeatable', 8, null, null, '{}', '{}', 61, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_crabs_with_opinions', 'Crabs with Opinions', 'leveling', 1, null, null, '{}', '{}', 9, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_oil_from_the_moths', 'Oil from the Moths', 'leveling', 1, null, null, '{}', '{}', 13, 2, '{}', '[["lantern_oil",2]]'::jsonb, null, 'once', 60),
  ('q_tidepool_trouble', 'Tidepool Trouble', 'leveling', 1, null, null, '{}', '{}', 17, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_pine_for_the_pier', 'Pine for the Pier', 'leveling', 1, null, null, '{}', '{}', 17, 1.5, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_reed_imps', 'Reed Imps', 'leveling', 2, null, null, '{}', '{}', 22, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_captain_pinchley', 'Captain Pinchley', 'leveling', 3, null, null, '{}', '{}', 55, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_candlelight_special', 'Candlelight Special', 'repeatable', 2, null, null, '{}', '{}', 31, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_moths_at_the_window', 'Moths at the Window', 'leveling', 3, null, null, '{}', '{}', 27, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_gulls', 'Gulls', 'leveling', 4, null, null, '{}', '{}', 33, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_sprite_silk', 'Sprite Silk', 'leveling', 5, null, null, '{}', '{}', 39, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_drowned_crew', 'The Drowned Crew', 'leveling', 6, null, null, '{}', '{}', 46, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_lady_thistlewick_s_garden', 'Lady Thistlewick''s Garden', 'leveling', 7, null, null, '{}', '{}', 107, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_nectar_for_millbrook', 'Nectar for Millbrook', 'leveling', 4, null, null, '{}', '{}', 30, 1.5, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_barnacle_brutes', 'Barnacle Brutes', 'leveling', 7, null, null, '{}', '{}', 53, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_eels_in_the_light', 'Eels in the Light', 'leveling', 8, null, null, '{}', '{}', 61, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_smuggler_s_moon', 'Smuggler''s Moon', 'leveling', 9, null, null, '{}', '{}', 69, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_brinewyrm_calf', 'The Brinewyrm Calf', 'leveling', 10, null, null, '{}', '{}', 156, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_salt_the_reef', 'Salt the Reef', 'repeatable', 8, null, null, '{}', '{}', 61, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_grouse_on_the_road', 'Grouse on the Road', 'leveling', 3, null, null, '{}', '{}', 27, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_middling_honey', 'Middling Honey', 'leveling', 5, null, null, '{}', '{}', 39, 2, '{}', '[["woodland_honey",2]]'::jsonb, null, 'once', 60),
  ('q_uncounted', 'Uncounted', 'leveling', 6, null, null, '{}', '{}', 46, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_down_the_cellar_stairs', 'Down the Cellar Stairs', 'leveling', 3, null, null, '{}', '{}', 27, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_guild_stock_order', 'Guild Stock Order', 'repeatable', 4, null, null, '{}', '{}', 46, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_bounty_board_the_marches', 'Bounty Board: the Marches', 'repeatable', 12, null, null, '{}', '{}', 194, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_grey_hounds', 'Grey Hounds', 'leveling', 9, null, null, '{}', '{}', 69, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_marked_down', 'Marked Down', 'leveling', 10, null, null, '{}', '{}', 78, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_pickpockets_of_the_marches', 'Pickpockets of the Marches', 'leveling', 10, null, null, '{}', '{}', 78, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bring_back_the_farmhands', 'Bring Back the Farmhands', 'leveling', 11, null, null, '{}', '{}', 87, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bailiff_hollowcoat', 'Bailiff Hollowcoat', 'leveling', 12, null, null, '{}', '{}', 194, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_gravebloom_for_dye', 'Gravebloom for Dye', 'repeatable', 10, null, null, '{}', '{}', 78, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_highwaymen', 'Highwaymen', 'leveling', 10, null, null, '{}', '{}', 78, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_not_a_real_wagon', 'Not a Real Wagon', 'leveling', 11, null, null, '{}', '{}', 87, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_road_wolves', 'Road Wolves', 'leveling', 11, null, null, '{}', '{}', 87, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_duchess_overcharge', 'Duchess Overcharge', 'leveling', 13, null, null, '{}', '{}', 215, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_confiscated_candy', 'Confiscated Candy', 'repeatable', 11, null, null, '{}', '{}', 87, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_scuttlers', 'Scuttlers', 'leveling', 11, null, null, '{}', '{}', 87, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_final_offer', 'Final Offer', 'leveling', 12, null, null, '{}', '{}', 97, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_salt_dust', 'Salt Dust', 'leveling', 12, null, null, '{}', '{}', 97, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_lowball', 'The Lowball', 'leveling', 14, null, null, '{}', '{}', 236, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_salt_by_the_pound', 'Salt by the Pound', 'repeatable', 12, null, null, '{}', '{}', 136, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_wilted_treants', 'Wilted Treants', 'leveling', 12, null, null, '{}', '{}', 97, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_hard_cider', 'Hard Cider', 'leveling', 13, null, null, '{}', '{}', 107, 2, '{}', '[["orchard_cider",2]]'::jsonb, null, 'once', 60),
  ('q_orchard_ghouls', 'Orchard Ghouls', 'leveling', 14, null, null, '{}', '{}', 118, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_fruitbats', 'Fruitbats', 'leveling', 13, null, null, '{}', '{}', 107, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_old_wormwood', 'Old Wormwood', 'leveling', 15, null, null, '{}', '{}', 259, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bone_ash_wood', 'Bone-Ash Wood', 'repeatable', 13, null, null, '{}', '{}', 107, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_frostlings', 'Frostlings', 'leveling', 14, null, null, '{}', '{}', 118, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_rimefangs', 'Rimefangs', 'leveling', 15, null, null, '{}', '{}', 129, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_hoarfrost', 'Hoarfrost', 'leveling', 16, null, null, '{}', '{}', 141, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_glacius_the_unthawed', 'Glacius the Unthawed', 'leveling', 17, null, null, '{}', '{}', 307, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_emberite_in_the_ice', 'Emberite in the Ice', 'repeatable', 15, null, null, '{}', '{}', 129, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_yeti_cream', 'Yeti Cream', 'leveling', 16, null, null, '{}', '{}', 141, 2, '{}', '[["frost_cream",2]]'::jsonb, null, 'once', 60),
  ('q_the_coldchain_cult', 'The Coldchain Cult', 'leveling', 17, null, null, '{}', '{}', 153, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_snowpack', 'Snowpack', 'leveling', 18, null, null, '{}', '{}', 166, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_brrrtha', 'Brrrtha', 'leveling', 19, null, null, '{}', '{}', 359, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_cold_chain_delivery', 'Cold Chain Delivery', 'repeatable', 17, null, null, '{}', '{}', 215, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_permafrost', 'Permafrost', 'leveling', 19, null, null, '{}', '{}', 179, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_peak_yetis', 'Peak Yetis', 'leveling', 20, null, null, '{}', '{}', 193, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_audited', 'Audited', 'leveling', 20, null, null, '{}', '{}', 193, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_rime_drakes', 'Rime Drakes', 'leveling', 21, null, null, '{}', '{}', 207, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_cold_storage_sentinel', 'The Cold Storage Sentinel', 'leveling', 22, null, null, '{}', '{}', 444, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_security_detail', 'Security Detail', 'leveling', 15, null, null, '{}', '{}', 129, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_bad_dog', 'Bad Dog', 'leveling', 15, null, null, '{}', '{}', 129, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_nobody_driving', 'Nobody Driving', 'leveling', 16, null, null, '{}', '{}', 141, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_overstocked', 'Overstocked', 'leveling', 17, null, null, '{}', '{}', 153, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_site_foreman_grist', 'Site Foreman Grist', 'leveling', 19, null, null, '{}', '{}', 359, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_put_out_the_fire', 'Put Out the Fire', 'leveling', 18, null, null, '{}', '{}', 166, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_dust_bunnies', 'Dust Bunnies', 'leveling', 14, null, null, '{}', '{}', 118, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_closed_for_business', 'Closed for Business', 'leveling', 15, null, null, '{}', '{}', 129, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_scavengers', 'Scavengers', 'leveling', 15, null, null, '{}', '{}', 129, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_last_customer', 'The Last Customer', 'leveling', 17, null, null, '{}', '{}', 307, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_fluff_futures', 'Fluff Futures', 'repeatable', 15, null, null, '{}', '{}', 181, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_eels_by_the_bucket', 'Eels by the Bucket', 'leveling', 16, null, null, '{}', '{}', 141, 2, '{}', '[["mire_eels",2]]'::jsonb, null, 'once', 60),
  ('q_wisps_in_the_mire', 'Wisps in the Mire', 'leveling', 17, null, null, '{}', '{}', 153, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_discount_ghouls', 'Discount Ghouls', 'leveling', 18, null, null, '{}', '{}', 166, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_half_off_hag', 'The Half-Off Hag', 'leveling', 19, null, null, '{}', '{}', 359, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_soda_fountain', 'Soda Fountain', 'repeatable', 17, null, null, '{}', '{}', 215, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_outlet_imps', 'Outlet Imps', 'leveling', 18, null, null, '{}', '{}', 166, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_peppers_from_the_fire', 'Peppers from the Fire', 'leveling', 19, null, null, '{}', '{}', 179, 2, '{}', '[["dragon_pepper",1]]'::jsonb, null, 'once', 60),
  ('q_slagforged', 'Slagforged', 'leveling', 20, null, null, '{}', '{}', 193, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_furnace_matron_kessa', 'Furnace Matron Kessa', 'leveling', 21, null, null, '{}', '{}', 415, 4, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_ember_oak', 'Ember Oak', 'repeatable', 19, null, null, '{}', '{}', 179, 0, '{}', '[]'::jsonb, null, 'repeatable', 60),
  ('q_shades', 'Shades', 'leveling', 20, null, null, '{}', '{}', 193, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_shrinkage', 'Shrinkage', 'leveling', 21, null, null, '{}', '{}', 207, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_unclaimed', 'Unclaimed', 'leveling', 22, null, null, '{}', '{}', 222, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_crater_glass', 'Crater Glass', 'leveling', 21, null, null, '{}', '{}', 207, 2, '{}', '[["crater_glass",1]]'::jsonb, null, 'once', 60),
  ('q_grimstock_ghouls', 'Grimstock Ghouls', 'leveling', 21, null, null, '{}', '{}', 207, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_drakes_in_the_slag', 'Drakes in the Slag', 'leveling', 22, null, null, '{}', '{}', 222, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_mother_below', 'The Mother Below', 'leveling', 8, null, null, '{}', '{}', 61, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_the_night_shift', 'The Night Shift', 'leveling', 13, null, null, '{}', '{}', 107, 2, '{}', '[]'::jsonb, null, 'once', 60),
  ('q_daily_lost_property', 'Daily: Lost Property', 'daily', 25, null, null, '{}', '{}', 356, 0, '{}', '[["vanishing_crumbs",3]]'::jsonb, null, 'daily', 60),
  ('q_daily_the_misplaced', 'Daily: The Misplaced', 'daily', 25, null, null, '{}', '{}', 712, 0, '{}', '[["vanishing_crumbs",5]]'::jsonb, null, 'daily', 60),
  ('q_daily_frostsilver_run', 'Daily: Frostsilver Run', 'daily', 25, null, null, '{}', '{}', 356, 0, '{}', '[["crater_glass",2]]'::jsonb, null, 'daily', 60),
  ('q_daily_ashmaw', 'Daily: Ashmaw', 'daily', 25, null, null, '{}', '{}', 712, 0, '{}', '[["dragon_pepper",4]]'::jsonb, null, 'daily', 60),
  ('q_daily_clear_the_aisles', 'Daily: Clear the Aisles', 'daily', 25, null, null, '{}', '{}', 356, 0, '{}', '[["golden_coupon",1]]'::jsonb, null, 'daily', 60),
  ('q_daily_the_floorwalker', 'Daily: The Floorwalker', 'daily', 25, null, null, '{}', '{}', 712, 0, '{}', '[["golden_coupon",1]]'::jsonb, null, 'daily', 60),
  ('q_daily_lanternwood', 'Daily: Lanternwood', 'daily', 25, null, null, '{}', '{}', 356, 0, '{}', '[]'::jsonb, null, 'daily', 60),
  ('q_daily_everfrost_order', 'Daily: Everfrost Order', 'daily', 25, null, null, '{}', '{}', 498, 0, '{}', '[]'::jsonb, null, 'daily', 60),
  ('q_daily_grand_market_order', 'Daily: Grand Market Order', 'daily', 25, null, null, '{}', '{}', 498, 0, '{}', '[["golden_coupon",1]]'::jsonb, null, 'daily', 60),
  ('q_daily_contested_ground', 'Daily: Contested Ground', 'daily', 25, null, null, '{}', '{}', 712, 0, '{}', '[]'::jsonb, null, 'daily', 60),
  ('q_daily_clearance_rush', 'Daily: Clearance Rush', 'daily', 25, null, null, '{}', '{}', 498, 0, '{}', '[]'::jsonb, null, 'daily', 60),
  ('q_daily_claim_check', 'Daily: Claim Check', 'daily', 25, null, null, '{}', '{}', 356, 0, '{}', '[["vanishing_crumbs",6]]'::jsonb, null, 'daily', 60),
  ('q_daily_picket_line', 'Daily: Picket Line', 'daily', 25, null, null, '{}', '{}', 356, 0, '{}', '[["clockwork_springs",4]]'::jsonb, null, 'daily', 60)
on conflict (id) do update set title = excluded.title, line_kind = excluded.line_kind, min_level = excluded.min_level, race = excluded.race, class = excluded.class, prereqs = excluded.prereqs, prereqs_any = excluded.prereqs_any, gold = excluded.gold, xp_pct = excluded.xp_pct, reward_items = excluded.reward_items, reward_goods = excluded.reward_goods, reward_title = excluded.reward_title, repeat = excluded.repeat, min_secs = excluded.min_secs;
-- END GENERATED SEED


create function aotd.cfg(p_key text) returns numeric
language sql stable security definer set search_path = '' as $$
  select (value #>> '{}')::numeric from aotd.config where key = p_key
$$;

-- JavaScript's Math.round for the positive numbers prices use (Postgres rounds float ties to even).
create function aotd.jround(x double precision) returns bigint
language sql immutable set search_path = '' as $$
  select floor(x + 0.5)::bigint
$$;

create function aotd.tier_of(p_level int) returns int
language sql immutable set search_path = '' as $$
  select least(5, greatest(1, ceil(p_level / 5.0)::int))
$$;

create function aotd.level_for_xp(p_xp bigint) returns int
language sql immutable set search_path = '' as $$
  select least(25, floor(sqrt(greatest(p_xp, 0) / 100.0))::int + 1)
$$;

-- Exactly 6 distinct bag slots, each 0..24. Used by a CHECK, so it must stay immutable.
create function aotd.valid_protected(s smallint[]) returns boolean
language sql immutable set search_path = '' as $$
  select s is not null
     and cardinality(s) = 6
     and s <@ '{0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24}'::smallint[]
     and (select count(distinct x) from unnest(s) x) = 6
$$;

-- ---------------------------------------------------------------------------------------------------
-- Item rules, ported from items.js.
-- ---------------------------------------------------------------------------------------------------

-- items.js fairPrice, per stack. Gear: (10 + 3 x level^1.5) x rarity value x slot weight x quality
-- multiplier x (1 + 0.08 per stat line beyond the rarity's). Goods and materials: fair x qty.
-- Consumables: max(2, round(recipe mat cost x 0.75 x quality multiplier)) per unit, x qty.
create function aotd.fair_value(p_kind text, p_def text, p_base text, p_ilvl int, p_rarity text, p_quality int, p_qty int, p_stats jsonb) returns bigint
language sql stable security definer set search_path = '' as $$
  select greatest(1, case p_kind
    when 'gear' then (
      select aotd.jround((10 + 3 * power(p_ilvl::float8, 1.5)) * r.value::float8 * b.slot_weight::float8
                         * coalesce((select q.mult from aotd.quality q where q.q = p_quality), 1)::float8
                         * (1 + 0.08 * greatest(0, (select count(*) from jsonb_object_keys(coalesce(p_stats, '{}'))) - r.lines)))
        from aotd.rarities r, aotd.bases b where r.id = p_rarity and b.id = p_base)
    when 'consumable' then greatest(1, p_qty) * (
      select greatest(2, aotd.jround(rc.mat_cost * 0.75::float8 * coalesce((select q.mult from aotd.quality q where q.q = p_quality), 1)::float8))
        from aotd.recipes rc where rc.id = 'alchemist:' || p_def || ':' || p_ilvl)
    else (select d.fair from aotd.item_defs d where d.id = p_def) * greatest(1, p_qty)
  end)
$$;

-- Classes that can equip a base (items.js equippersOf).
create function aotd.equippers(p_base text) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(c.id order by c.id), '{}') from aotd.classes c, aotd.bases b
   where b.id = p_base and case b.kind
     when 'armor' then c.armor = b.armor_type
     when 'jewel' then true
     else b.weapon_type = any (c.main_hand || c.off_hand || c.ranged || c.instrument) end
$$;

-- The stats a class may roll on a base (items.js statPool): its `uses`, without spell power unless
-- the base is cloth, jewelry or a caster weapon, without armor unless it is armor or a shield.
create function aotd.stat_pool(p_base text, p_class text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select c.uses
         - case when (b.kind = 'armor' and b.armor_type = 'cloth') or b.kind = 'jewel' or b.weapon_type in ('wand', 'staff', 'tome')
                then '' else 'spell_power' end
         - case when b.kind = 'armor' or b.weapon_type = 'shield' then '' else 'armor' end
    from aotd.classes c, aotd.bases b where c.id = p_class and b.id = p_base
$$;

-- Gear slots an item fits (items.js fitsSlots).
create function aotd.fits_slots(p_base text) returns text[]
language sql stable security definer set search_path = '' as $$
  select case when b.jewel = 'ring' then '{ring_1,ring_2}'::text[]
              when w.offhand_ok then '{main_hand,off_hand}'::text[]
              else array[b.slot] end
    from aotd.bases b left join aotd.weapon_types w on w.id = b.weapon_type where b.id = p_base
$$;

-- items.js canEquip, plus the level requirement (reqLevel = item level).
create function aotd.can_equip(p_class text, p_level int, p_base text, p_ilvl int, p_gear_slot text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p_ilvl <= p_level and p_gear_slot = any (aotd.fits_slots(b.id)) and case b.kind
      when 'armor' then c.armor = b.armor_type
      when 'jewel' then true
      else b.weapon_type = any (case p_gear_slot when 'main_hand' then c.main_hand when 'off_hand' then c.off_hand
                                                 when 'ranged' then c.ranged when 'instrument' then c.instrument end) end
    from aotd.classes c, aotd.bases b where c.id = p_class and b.id = p_base), false)
$$;

-- Null when a rolled gear item is legal, else the broken rule. items.js statViolation, plus what the
-- server needs on top because the stats come from a client: every value a positive integer, no more
-- lines than the rarity (and crafted quality) allow, and every stat within the item's stat budget
-- ((3 + level x 1.6) x slot weight x rarity budget x quality multiplier, priced by stat_cost and the
-- profile class's scale).
create function aotd.gear_violation(p_base text, p_ilvl int, p_rarity text, p_quality int, p_profile text, p_stats jsonb) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  b aotd.bases; r aotd.rarities; q aotd.quality;
  v_users text[]; v_keys text[]; v_n int; v_budget float8; v_scale jsonb := '{}'; v_total float8 := 0; v_slack float8 := 0;
  v_k text; v_v jsonb; v_cost float8; v_sc float8;
  has_ boolean;
begin
  select * into b from aotd.bases where id = p_base;
  if b.id is null then return 'unknown base'; end if;
  select * into r from aotd.rarities where id = p_rarity;
  if r.id is null then return 'unknown rarity'; end if;
  if p_quality is not null then select * into q from aotd.quality where quality.q = p_quality; end if;
  if jsonb_typeof(p_stats) is distinct from 'object' then return 'stats must be an object'; end if;
  v_keys := array(select jsonb_object_keys(p_stats));
  v_users := aotd.equippers(p_base);
  if p_profile is not null and not (p_profile = any (v_users)) then return 'profile class cannot use it'; end if;
  for v_k, v_v in select key, value from jsonb_each(p_stats) loop
    if not exists (select 1 from aotd.stat_cost where stat = v_k) then return 'unknown stat ' || v_k; end if;
    if jsonb_typeof(v_v) <> 'number' or (v_v::text)::numeric < 1 or (v_v::text)::numeric <> floor((v_v::text)::numeric) then
      return 'stat values are positive integers';
    end if;
  end loop;
  -- statViolation
  if b.kind = 'armor' and b.armor_type = 'cloth' and v_keys && '{str,agi}' then return 'cloth with str/agi'; end if;
  if b.kind = 'armor' and b.armor_type <> 'cloth' and v_keys && '{int,spell_power}' then return b.armor_type || ' with int/spell_power'; end if;
  if b.kind = 'armor' and b.armor_type in ('leather', 'mail') and 'str' = any (v_keys) then return b.armor_type || ' with str'; end if;
  if 'healing_power' = any (v_keys) and not (v_users && '{mender,greeter,shift_lead}') then return 'healing_power on non-healer item'; end if;
  if 'spell_power' = any (v_keys) and not (b.kind = 'jewel' or (b.kind = 'armor' and b.armor_type = 'cloth') or b.weapon_type in ('wand', 'staff', 'tome')) then
    return 'spell_power on non-caster item';
  end if;
  if b.kind = 'weapon' and (select kind from aotd.weapon_types where id = b.weapon_type) = 'instrument'
     and exists (select 1 from unnest(v_keys) k where not ((select uses from aotd.classes where id = 'greeter') ? k)) then
    return 'instrument with non-greeter stat';
  end if;
  if 'healing_power' = any (v_keys) and p_profile in ('bouncer', 'butcher') then return 'tank/warrior item with healing_power'; end if;
  if not exists (select 1 from unnest(v_users) u
                  where (p_profile is null or u = p_profile)
                    and not exists (select 1 from unnest(v_keys) k where not (aotd.stat_pool(p_base, u) ? k))) then
    return 'no single equipper uses all these stats';
  end if;
  -- lines and budget
  v_n := cardinality(v_keys);
  if v_n > r.lines + (case when coalesce(q.extra, 0) > 0 then 1 else 0 end) + (case when coalesce(q.extra2, 0) > 0 then 1 else 0 end) then
    return 'too many stat lines for the rarity';
  end if;
  if p_profile is not null then select scale into v_scale from aotd.classes where id = p_profile; end if;
  v_budget := (3 + p_ilvl * 1.6::float8) * b.slot_weight::float8 * r.budget::float8 * coalesce(q.mult, 1)::float8;
  for v_k, v_v in select key, value from jsonb_each(p_stats) loop
    select cost into v_cost from aotd.stat_cost where stat = v_k;
    v_sc := coalesce((v_scale ->> v_k)::float8, 1);
    if (v_v::text)::numeric > greatest(1, aotd.jround(v_budget / v_cost * v_sc)) then return v_k || ' is over the stat budget'; end if;
    v_total := v_total + (v_v::text)::float8 * v_cost / v_sc;
    v_slack := v_slack + v_cost / v_sc;
  end loop;
  if v_total > v_budget + v_slack + 1e-9 then return 'stats are over the item budget'; end if;
  return null;
end;
$$;

-- items.js qualityOdds: 94..99 lean from Q_LOW to Q_HIGH as skill passes the recipe by up to 200;
-- 100 = 0.4% .. 4%; 101 only at max skill, 0.5% .. 2.5%.
create function aotd.quality_odds(p_skill int, p_req int) returns table (q int, p float8)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_lean float8 := least(1, greatest(0, p_skill - p_req) / 200.0);
  v_p101 float8 := case when p_skill >= aotd.cfg('max_craft_skill') then 0.005 + 0.02 * v_lean else 0 end;
  v_p100 float8 := 0.004 + 0.036 * v_lean;
  v_low jsonb := (select value from aotd.config where key = 'q_low');
  v_high jsonb := (select value from aotd.config where key = 'q_high');
  v_w float8[] := '{}'; v_sum float8 := 0; i int;
begin
  for i in 0..5 loop
    v_w := v_w || ((v_low ->> i)::float8 + ((v_high ->> i)::float8 - (v_low ->> i)::float8) * v_lean);
    v_sum := v_sum + v_w[i + 1];
  end loop;
  for i in 0..5 loop q := 94 + i; p := v_w[i + 1] / v_sum * (1 - v_p100 - v_p101); return next; end loop;
  q := 100; p := v_p100; return next;
  q := 101; p := v_p101; return next;
end;
$$;

create function aotd.roll_quality(p_skill int, p_req int) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare v_r float8 := random(); v_acc float8 := 0; v_row record;
begin
  for v_row in select * from aotd.quality_odds(p_skill, p_req) order by 1 loop
    v_acc := v_acc + v_row.p;
    if v_r < v_acc and v_row.p > 0 then return v_row.q; end if;
  end loop;
  return 99;
end;
$$;

-- Weighted pick from a {key: weight} object.
create function aotd.weighted_pick(p_weights jsonb) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v_sum float8; v_r float8; v_k text; v_w float8; v_last text;
begin
  select sum((value #>> '{}')::float8) into v_sum from jsonb_each(p_weights);
  if v_sum is null or v_sum <= 0 then return null; end if;
  v_r := random() * v_sum;
  for v_k, v_w in select key, (value #>> '{}')::float8 from jsonb_each(p_weights) loop
    v_last := v_k;
    if v_r < v_w then return v_k; end if;
    v_r := v_r - v_w;
  end loop;
  return v_last;
end;
$$;

-- items.js rollStats, for crafted gear (the server rolls those itself): a primary stat first, then
-- weighted picks from the profile's pool, the budget shared out 0.6-1.4 with the first share x1.5.
create function aotd.roll_stats(p_base text, p_profile text, p_ilvl int, p_rarity text, p_lines int, p_mult float8) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_pool jsonb := aotd.stat_pool(p_base, p_profile);
  v_scale jsonb := (select scale from aotd.classes where id = p_profile);
  v_prim text[] := array(select s from unnest((select primary_stats from aotd.classes where id = p_profile)) s where v_pool ? s);
  v_budget float8 := (3 + p_ilvl * 1.6::float8) * (select slot_weight from aotd.bases where id = p_base)::float8
                     * (select budget from aotd.rarities where id = p_rarity)::float8 * p_mult;
  v_picked text[] := '{}'; v_left jsonb; v_s text; v_shares float8[] := '{}'; v_total float8 := 0; v_out jsonb := '{}'; i int;
begin
  if p_lines > 0 and cardinality(v_prim) > 0 then v_picked := array[v_prim[1 + floor(random() * cardinality(v_prim))::int]]; end if;
  v_left := v_pool;
  foreach v_s in array v_picked loop v_left := v_left - v_s; end loop;
  while cardinality(v_picked) < p_lines and v_left <> '{}'::jsonb loop
    v_s := aotd.weighted_pick(v_left);
    v_picked := v_picked || v_s; v_left := v_left - v_s;
  end loop;
  for i in 1..coalesce(cardinality(v_picked), 0) loop
    v_shares := v_shares || ((0.6 + random() * 0.8) * case when i = 1 then 1.5 else 1 end);
    v_total := v_total + v_shares[i];
  end loop;
  if v_total = 0 then v_total := 1; end if;
  for i in 1..coalesce(cardinality(v_picked), 0) loop
    v_out := v_out || jsonb_build_object(v_picked[i], greatest(1, aotd.jround((v_budget * v_shares[i] / v_total)
               / (select cost from aotd.stat_cost where stat = v_picked[i])::float8 * coalesce((v_scale ->> v_picked[i])::float8, 1))));
  end loop;
  return v_out;
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Tables.
-- ---------------------------------------------------------------------------------------------------

create table aotd.servers (
  id          bigint generated always as identity primary key,
  ruleset     text not null check (ruleset in ('pve', 'pvp')),
  num         int not null check (num >= 1),
  name        text not null,
  capacity    int not null default 128 check (capacity between 1 and 128),
  created_at  timestamptz not null default now(),
  unique (ruleset, num)
);
insert into aotd.servers (ruleset, num, name) values ('pve', 1, 'PvE-1'), ('pvp', 1, 'PvP-1');

create table aotd.characters (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  server_id        bigint not null references aotd.servers (id) on delete cascade,
  name             text not null check (name ~ '^[A-Za-z][A-Za-z'' -]{1,15}$'),
  race             text not null references aotd.races (id),
  class            text not null references aotd.classes (id),
  level            int not null default 1 check (level between 1 and 25),
  xp               bigint not null default 0 check (xp >= 0),
  gold             bigint not null default 50 check (gold >= 0 and gold <= 1000000000000),
  protected_slots  smallint[] not null default '{0,1,2,3,4,5}' check (aotd.valid_protected(protected_slots)),
  pos_x            real not null default 0,
  pos_y            real not null default 0,
  pos_z            real not null default 0,
  zone             text not null check (char_length(zone) <= 40),
  kills            int not null default 0,
  deaths           int not null default 0,
  last_killed_at   timestamptz,           -- as a victim: blocks a second report within 30 s
  last_kill_at     timestamptz,           -- as a killer: one report per 3 s
  loot_claimed_at  timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  last_seen        timestamptz not null default now()
);
create unique index characters_name on aotd.characters (server_id, lower(name));
create index characters_user on aotd.characters (user_id);

-- Who is on which server right now. One row per signed-in user; a row whose heartbeat is older than
-- 2 minutes no longer counts toward the 128.
create table aotd.presence (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  server_id     bigint not null references aotd.servers (id) on delete cascade,
  character_id  uuid references aotd.characters (id) on delete set null,
  joined_at     timestamptz not null default now(),
  heartbeat_at  timestamptz not null default now()
);
create index presence_server on aotd.presence (server_id, heartbeat_at);

create table aotd.corpses (
  id                 bigint generated always as identity primary key,
  server_id          bigint not null references aotd.servers (id) on delete cascade,
  victim_id          uuid not null references aotd.characters (id) on delete cascade,
  killer_id          uuid references aotd.characters (id) on delete set null,
  pos_x              real not null,
  pos_y              real not null,
  pos_z              real not null,
  zone               text not null,
  created_at         timestamptz not null default now(),
  killer_only_until  timestamptz not null default now() + interval '60 seconds',
  expires_at         timestamptz not null default now() + interval '15 minutes'
);
create index corpses_server on aotd.corpses (server_id, expires_at);

-- Every item instance. Where it is:
--   bag     owner's bag, slot 0..24          bank    owner's bank, slot 0..79
--   equip   worn (aotd.equipment says where) shelf   listed in the owner's shop (aotd.listings)
--   corpse  dropped on a PvP death; owner_id stays the victim until someone loots it
-- Gear (kind 'gear') is items.js makeItem's shape: base, level (ilvl), rarity, profile (the class the
-- stats were rolled for), stats, and for crafted gear quality 94..101 and crafter. `display` holds the
-- client-derived numbers (armor rating, weapon damage) for showing; no rule reads it. Stackables point
-- at item_defs. `value` is the fair price, set by a trigger. Nothing binds.
create table aotd.items (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('gear', 'goods', 'material', 'consumable')),
  def_id      text references aotd.item_defs (id),
  base        text references aotd.bases (id),
  name        text not null check (char_length(name) between 1 and 80),
  ilvl        int not null default 1 check (ilvl between 1 and 25),
  rarity      text not null default 'common' references aotd.rarities (id),
  qty         int not null default 1 check (qty between 1 and 999),
  stats       jsonb not null default '{}' check (jsonb_typeof(stats) = 'object' and octet_length(stats::text) <= 1000),
  profile     text references aotd.classes (id),
  quality     int check (quality between 94 and 101),
  crafter     text check (char_length(crafter) <= 24),
  potency     int,
  display     jsonb not null default '{}' check (jsonb_typeof(display) = 'object' and octet_length(display::text) <= 600),
  value       bigint not null default 1,
  owner_id    uuid not null references aotd.characters (id) on delete cascade,
  container   text not null check (container in ('bag', 'bank', 'equip', 'shelf', 'corpse')),
  slot        smallint,
  corpse_id   bigint references aotd.corpses (id) on delete cascade,
  created_at  timestamptz not null default now(),
  check ((kind = 'gear') = (base is not null)),
  check ((kind = 'gear') = (def_id is null)),
  check (kind <> 'gear' or qty = 1),
  check ((rarity = 'masterwork') = (coalesce(quality, 0) >= 100)),
  check (
       (container = 'bag'    and slot between 0 and 24 and corpse_id is null)
    or (container = 'bank'   and slot between 0 and 79 and corpse_id is null)
    or (container in ('equip', 'shelf') and slot is null and corpse_id is null)
    or (container = 'corpse' and slot is null and corpse_id is not null)),
  -- Deferred so a swap of two slots inside one function does not trip over itself. Equip, shelf and
  -- corpse rows have a null slot, and nulls never collide.
  constraint items_one_per_slot unique (owner_id, container, slot) deferrable initially deferred
);
create index items_owner on aotd.items (owner_id, container);
create index items_corpse on aotd.items (corpse_id) where corpse_id is not null;

create function aotd.items_value() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.value := aotd.fair_value(new.kind, new.def_id, new.base, new.ilvl, new.rarity, new.quality, new.qty, new.stats);
  return new;
end;
$$;
create trigger items_value before insert or update of kind, def_id, base, ilvl, rarity, quality, qty, stats, value on aotd.items
  for each row execute function aotd.items_value();

-- The 15 gear slots.
create table aotd.equipment (
  character_id  uuid not null references aotd.characters (id) on delete cascade,
  gear_slot     text not null check (gear_slot in ('head', 'shoulders', 'chest', 'hands', 'waist', 'legs', 'feet',
                  'neck', 'ring_1', 'ring_2', 'trinket', 'main_hand', 'off_hand', 'ranged', 'instrument')),
  item_id       bigint not null unique references aotd.items (id) on delete cascade,
  primary key (character_id, gear_slot)
);

-- One primary at a time (switching resets it), any secondaries. Primary skill 0..500, gathering 0..300.
create table aotd.professions (
  character_id  uuid not null references aotd.characters (id) on delete cascade,
  prof          text not null check (prof in ('armorsmith', 'weaponsmith', 'tailor', 'leatherworker', 'alchemist',
                                              'jeweler', 'luthier', 'herbalism', 'mining', 'skinning', 'salvaging')),
  is_primary    boolean not null generated always as (prof in ('armorsmith', 'weaponsmith', 'tailor', 'leatherworker',
                                                               'alchemist', 'jeweler', 'luthier')) stored,
  skill         int not null default 0 check (skill between 0 and 500),
  learned_at    timestamptz not null default now(),
  primary key (character_id, prof),
  check (is_primary or skill <= 300)
);
create unique index professions_one_primary on aotd.professions (character_id) where is_primary;

create table aotd.houses (
  id               bigint generated always as identity primary key,
  server_id        bigint not null references aotd.servers (id) on delete cascade,
  character_id     uuid not null unique references aotd.characters (id) on delete cascade,
  plot             int not null check (plot >= 1),
  name             text not null check (char_length(name) between 1 and 40),
  owner_name       text not null,                       -- copied so visitors need no access to characters
  grid_w           int not null default 12 check (grid_w between 8 and 32),
  grid_h           int not null default 10 check (grid_h between 8 and 32),
  last_settled_at  timestamptz not null default now(),  -- NPC sales counted up to here
  wages_paid_at    timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  unique (server_id, plot)
);

create table aotd.fixture_kinds (
  id       text primary key,
  name     text not null,
  cost     bigint not null check (cost >= 0),
  slots    int not null check (slots between 0 and 12),
  accepts  text not null check (accepts in ('goods', 'gear', 'any', 'none')),   -- goods = any stackable
  w        int not null check (w between 1 and 4),
  h        int not null check (h between 1 and 4)
);
insert into aotd.fixture_kinds (id, name, cost, slots, accepts, w, h) values
  ('shelf',         'Shelf',             40, 6, 'goods', 2, 1),
  ('fridge',        'Fridge',           120, 4, 'goods', 1, 1),
  ('endcap',        'End-cap display',   60, 3, 'any',   1, 1),
  ('bin',           'Bulk bin',          30, 2, 'goods', 1, 1),
  ('produce_stand', 'Produce stand',     80, 4, 'goods', 2, 2),
  ('armor_rack',    'Armor rack',        90, 4, 'gear',  1, 1),
  ('weapon_rack',   'Weapon rack',       90, 4, 'gear',  1, 1),
  ('display_case',  'Display case',     200, 3, 'any',   2, 1),
  ('checkout',      'Checkout counter', 150, 0, 'none',  2, 1),
  ('decor',         'Decor',             20, 0, 'none',  1, 1);

create table aotd.fixtures (
  id         bigint generated always as identity primary key,
  house_id   bigint not null references aotd.houses (id) on delete cascade,
  kind       text not null references aotd.fixture_kinds (id),
  x          int not null check (x >= 0),
  y          int not null check (y >= 0),
  rot        int not null default 0 check (rot in (0, 90, 180, 270)),
  created_at timestamptz not null default now()
);
create index fixtures_house on aotd.fixtures (house_id);

create table aotd.listings (
  id          bigint generated always as identity primary key,
  house_id    bigint not null references aotd.houses (id) on delete cascade,
  fixture_id  bigint not null references aotd.fixtures (id) on delete restrict,
  shelf_slot  int not null check (shelf_slot between 0 and 11),
  item_id     bigint not null unique references aotd.items (id) on delete cascade,
  price       bigint not null check (price between 1 and 1000000000),
  listed_at   timestamptz not null default now(),
  unique (fixture_id, shelf_slot)
);
create index listings_house on aotd.listings (house_id);

create table aotd.staff (
  id         bigint generated always as identity primary key,
  house_id   bigint not null references aotd.houses (id) on delete cascade,
  role       text not null check (role in ('cashier', 'stocker', 'janitor', 'guard', 'barker')),
  name       text not null check (char_length(name) between 1 and 24),
  wage       bigint not null check (wage between 1 and 1000),   -- gold per hour
  hired_at   timestamptz not null default now()
);
create index staff_house on aotd.staff (house_id);

-- The ledger. buyer_id null = an NPC customer (kind 'npc'); kind 'vendor' = sold to the NPC vendor.
create table aotd.sales (
  id          bigint generated always as identity primary key,
  house_id    bigint references aotd.houses (id) on delete cascade,
  seller_id   uuid not null references aotd.characters (id) on delete cascade,
  buyer_id    uuid references aotd.characters (id) on delete set null,
  kind        text not null check (kind in ('player', 'npc', 'vendor')),
  item_name   text not null,
  rarity      text not null,
  qty         int not null,
  value       bigint not null,      -- the item's fair price at the time
  price       bigint not null,      -- what the seller asked
  paid        bigint not null,      -- what actually moved
  at          timestamptz not null default now()
);
create index sales_seller on aotd.sales (seller_id, at desc);
create index sales_buyer on aotd.sales (buyer_id, at desc) where buyer_id is not null;

create table aotd.kills (
  id         bigint generated always as identity primary key,
  server_id  bigint not null references aotd.servers (id) on delete cascade,
  killer_id  uuid references aotd.characters (id) on delete set null,
  victim_id  uuid references aotd.characters (id) on delete set null,
  corpse_id  bigint references aotd.corpses (id) on delete set null,
  items      int not null,
  at         timestamptz not null default now()
);

-- Groups of up to 6 on one server.
create table aotd.groups (
  id          bigint generated always as identity primary key,
  server_id   bigint not null references aotd.servers (id) on delete cascade,
  leader_id   uuid not null references aotd.characters (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create table aotd.group_members (
  group_id      bigint not null references aotd.groups (id) on delete cascade,
  character_id  uuid not null unique references aotd.characters (id) on delete cascade,
  joined_at     timestamptz not null default now(),
  primary key (group_id, character_id)
);
create table aotd.group_invites (
  group_id      bigint not null references aotd.groups (id) on delete cascade,
  character_id  uuid not null references aotd.characters (id) on delete cascade,
  invited_by    uuid not null references aotd.characters (id) on delete cascade,
  expires_at    timestamptz not null default now() + interval '2 minutes',
  primary key (group_id, character_id)
);

create table aotd.quest_progress (
  character_id       uuid not null references aotd.characters (id) on delete cascade,
  quest_id           text not null references aotd.quests (id) on delete cascade,
  state              text not null check (state in ('active', 'done')),
  progress           jsonb not null default '{}' check (octet_length(progress::text) <= 2000),
  accepted_at        timestamptz not null default now(),
  completed_at       timestamptz,
  times_completed    int not null default 0,
  primary key (character_id, quest_id)
);

-- ---------------------------------------------------------------------------------------------------
-- Helpers (not callable by players).
-- ---------------------------------------------------------------------------------------------------

create function aotd.population(p_server bigint, p_except uuid default null) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from aotd.presence p
   where p.server_id = p_server and p.heartbeat_at > now() - interval '2 minutes'
     and (p_except is null or p.user_id <> p_except)
$$;

create function aotd.is_present(p_character uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from aotd.presence p join aotd.characters c on c.id = p.character_id
                  where p.character_id = p_character and p.server_id = c.server_id
                    and p.heartbeat_at > now() - interval '2 minutes')
$$;

create function aotd.on_server(p_server bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    exists (select 1 from aotd.presence p where p.user_id = auth.uid() and p.server_id = p_server)
    or exists (select 1 from aotd.characters c where c.user_id = auth.uid() and c.server_id = p_server))
$$;

create function aotd.mine(p_character uuid, p_lock boolean default false) returns aotd.characters
language plpgsql security definer set search_path = '' as $$
declare v aotd.characters;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = 'PT401'; end if;
  if p_lock then
    select * into v from aotd.characters where id = p_character and user_id = auth.uid() for update;
  else
    select * into v from aotd.characters where id = p_character and user_id = auth.uid();
  end if;
  if v.id is null then raise exception 'not your character' using errcode = 'PT403'; end if;
  return v;
end;
$$;

create function aotd.free_bag_slot(p_character uuid) returns smallint
language sql stable security definer set search_path = '' as $$
  select g::smallint from generate_series(0, 24) g
   where not exists (select 1 from aotd.items i where i.owner_id = p_character and i.container = 'bag' and i.slot = g)
   order by g limit 1
$$;

create function aotd.free_bank_slot(p_character uuid) returns smallint
language sql stable security definer set search_path = '' as $$
  select g::smallint from generate_series(0, 79) g
   where not exists (select 1 from aotd.items i where i.owner_id = p_character and i.container = 'bank' and i.slot = g)
   order by g limit 1
$$;

create function aotd.item_json(i aotd.items) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', i.id, 'kind', i.kind, 'def', i.def_id, 'base', i.base, 'name', i.name,
    'level', i.ilvl, 'rarity', i.rarity, 'qty', i.qty, 'stats', i.stats, 'profile', i.profile, 'quality', i.quality,
    'crafter', i.crafter, 'potency', i.potency, 'display', i.display, 'fair', i.value,
    'vendor', greatest(1, aotd.jround(i.value * aotd.cfg('vendor_rate')::float8)),
    'container', i.container, 'slot', i.slot,
    'gear_slot', (select e.gear_slot from aotd.equipment e where e.item_id = i.id)))
$$;

create function aotd.char_json(c aotd.characters) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'server_id', c.server_id, 'name', c.name, 'race', c.race, 'class', c.class,
    'level', c.level, 'xp', c.xp, 'gold', c.gold, 'protected_slots', to_jsonb(c.protected_slots),
    'pos', jsonb_build_array(c.pos_x, c.pos_y, c.pos_z), 'zone', c.zone, 'kills', c.kills, 'deaths', c.deaths)
$$;

-- Put one new gear item in the first free bag slot. Raises when the bag is full.
create function aotd.give_gear(p_owner uuid, p_base text, p_name text, p_ilvl int, p_rarity text, p_profile text, p_stats jsonb,
                               p_quality int default null, p_crafter text default null, p_display jsonb default '{}') returns aotd.items
language plpgsql security definer set search_path = '' as $$
declare v_slot smallint := aotd.free_bag_slot(p_owner); v_i aotd.items;
begin
  if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
  insert into aotd.items (kind, base, name, ilvl, rarity, profile, stats, quality, crafter, display, owner_id, container, slot)
  values ('gear', p_base, p_name, p_ilvl, p_rarity, p_profile, coalesce(p_stats, '{}'), p_quality, p_crafter,
          case when jsonb_typeof(p_display) = 'object' and octet_length(p_display::text) <= 600 then p_display else '{}' end,
          p_owner, 'bag', v_slot)
  returning * into v_i;
  return v_i;
end;
$$;

-- Add a stackable to the bag: tops up existing plain stacks (same def and rarity, no quality) to the
-- def's max_qty, then opens new slots. Raises when it does not all fit (the caller's transaction rolls
-- back, nothing is half given).
create function aotd.give_stack(p_owner uuid, p_def text, p_qty int, p_rarity text default 'common') returns int
language plpgsql security definer set search_path = '' as $$
declare v_d aotd.item_defs; v_left int := p_qty; v_i aotd.items; v_add int; v_slot smallint;
begin
  select * into v_d from aotd.item_defs where id = p_def;
  if v_d.id is null then raise exception 'unknown item %', p_def using errcode = 'PT400'; end if;
  if p_qty < 1 then return 0; end if;
  for v_i in select * from aotd.items where owner_id = p_owner and container = 'bag' and def_id = p_def and rarity = p_rarity
                and quality is null and qty < v_d.max_qty order by slot loop
    exit when v_left <= 0;
    v_add := least(v_left, v_d.max_qty - v_i.qty);
    update aotd.items set qty = qty + v_add where id = v_i.id;
    v_left := v_left - v_add;
  end loop;
  while v_left > 0 loop
    v_slot := aotd.free_bag_slot(p_owner);
    if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
    v_add := least(v_left, v_d.max_qty);
    insert into aotd.items (kind, def_id, name, rarity, qty, owner_id, container, slot)
    values (v_d.kind, v_d.id, v_d.name, p_rarity, v_add, p_owner, 'bag', v_slot);
    v_left := v_left - v_add;
  end loop;
  return p_qty;
end;
$$;

-- Take p_qty of a material out of the bag and bank. Raises when there is not enough.
create function aotd.take_stack(p_owner uuid, p_def text, p_qty int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_i aotd.items; v_left int := p_qty; v_take int;
begin
  if (select coalesce(sum(qty), 0) from aotd.items where owner_id = p_owner and def_id = p_def and container in ('bag', 'bank')) < p_qty then
    raise exception 'you need % x %', p_qty, (select name from aotd.item_defs where id = p_def) using errcode = 'PT409';
  end if;
  for v_i in select * from aotd.items where owner_id = p_owner and def_id = p_def and container in ('bag', 'bank')
                order by qty, container, slot loop
    exit when v_left <= 0;
    v_take := least(v_left, v_i.qty);
    if v_take = v_i.qty then delete from aotd.items where id = v_i.id;
    else update aotd.items set qty = qty - v_take where id = v_i.id; end if;
    v_left := v_left - v_take;
  end loop;
end;
$$;

-- The material of a use and tier (items.js matOf).
create function aotd.mat_of(p_use text, p_tier int) returns text
language sql stable security definer set search_path = '' as $$
  select id from aotd.item_defs where kind = 'material' and use = p_use and tier = p_tier order by id limit 1
$$;

create function aotd.skill_of(p_character uuid, p_prof text) returns int
language sql stable security definer set search_path = '' as $$
  select skill from aotd.professions where character_id = p_character and prof = p_prof
$$;

-- Gathering skill-up (items.js gatherSkillUpChance): certain at the requirement, gone 50 points above.
create function aotd.gather_skill_up(p_character uuid, p_prof text, p_req int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_s int := aotd.skill_of(p_character, p_prof);
begin
  if v_s is not null and v_s < aotd.cfg('max_gather_skill')
     and random() < greatest(0, least(1, (p_req + 50 - v_s) / 50.0)) then
    update aotd.professions set skill = skill + 1 where character_id = p_character and prof = p_prof;
  end if;
end;
$$;

-- Fixture footprint fits the house grid and overlaps no other fixture.
create function aotd.fixture_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_h aotd.houses; v_k aotd.fixture_kinds; v_w int; v_d int;
begin
  if tg_op = 'UPDATE' and (new.house_id <> old.house_id or new.kind <> old.kind) then
    raise exception 'a fixture cannot change house or kind' using errcode = 'PT400';
  end if;
  select * into v_h from aotd.houses where id = new.house_id;
  select * into v_k from aotd.fixture_kinds where id = new.kind;
  v_w := case when new.rot in (90, 270) then v_k.h else v_k.w end;
  v_d := case when new.rot in (90, 270) then v_k.w else v_k.h end;
  if new.x < 0 or new.y < 0 or new.x + v_w > v_h.grid_w or new.y + v_d > v_h.grid_h then
    raise exception 'that does not fit inside the store' using errcode = 'PT409';
  end if;
  if exists (
    select 1 from aotd.fixtures f join aotd.fixture_kinds k on k.id = f.kind
     where f.house_id = new.house_id and f.id is distinct from new.id
       and new.x < f.x + (case when f.rot in (90, 270) then k.h else k.w end)
       and f.x < new.x + v_w
       and new.y < f.y + (case when f.rot in (90, 270) then k.w else k.h end)
       and f.y < new.y + v_d) then
    raise exception 'something is already standing there' using errcode = 'PT409';
  end if;
  return new;
end;
$$;
create trigger fixtures_check before insert or update on aotd.fixtures
  for each row execute function aotd.fixture_check();

-- ---------------------------------------------------------------------------------------------------
-- Servers and presence.
-- ---------------------------------------------------------------------------------------------------

create function aotd.server_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'servers', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'ruleset', s.ruleset, 'num', s.num, 'name', s.name,
                  'capacity', s.capacity, 'population', aotd.population(s.id)) order by s.ruleset, s.num), '[]'::jsonb)
                from aotd.servers s),
    'config', (select jsonb_object_agg(key, value) from aotd.config))
$$;

-- Seat the caller on a server of this ruleset: the one they are already on, else p_server if it has
-- room, else the lowest-numbered one with room, else a brand-new one ("PvP-2").
create function aotd.join_server(p_ruleset text, p_server bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_s aotd.servers;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = 'PT401'; end if;
  if p_ruleset is null or p_ruleset not in ('pve', 'pvp') then
    raise exception 'ruleset must be pve or pvp' using errcode = 'PT400';
  end if;
  -- One join per ruleset at a time, so two players cannot both take the 128th seat or both create PvP-2.
  perform pg_advisory_xact_lock(hashtext('aotd.join_server'), hashtext(p_ruleset));

  select s.* into v_s from aotd.presence p join aotd.servers s on s.id = p.server_id
   where p.user_id = v_uid and s.ruleset = p_ruleset and p.heartbeat_at > now() - interval '2 minutes'
     and (p_server is null or p_server = s.id);

  if v_s.id is null and p_server is not null then
    select * into v_s from aotd.servers where id = p_server and ruleset = p_ruleset;
    if v_s.id is not null and aotd.population(v_s.id, v_uid) >= v_s.capacity then v_s := null; end if;
  end if;

  if v_s.id is null then
    select s.* into v_s from aotd.servers s
     where s.ruleset = p_ruleset and aotd.population(s.id, v_uid) < s.capacity
     order by s.num limit 1;
  end if;

  if v_s.id is null then
    insert into aotd.servers (ruleset, num, name)
    select p_ruleset, n, (case p_ruleset when 'pvp' then 'PvP-' else 'PvE-' end) || n
      from (select coalesce(max(num), 0) + 1 as n from aotd.servers where ruleset = p_ruleset) x
    returning * into v_s;
  end if;

  insert into aotd.presence (user_id, server_id, character_id, joined_at, heartbeat_at)
  values (v_uid, v_s.id, null, now(), now())
  on conflict (user_id) do update
    set character_id = case when aotd.presence.server_id = excluded.server_id then aotd.presence.character_id end,
        joined_at    = case when aotd.presence.server_id = excluded.server_id then aotd.presence.joined_at else now() end,
        server_id    = excluded.server_id,
        heartbeat_at = now();

  return jsonb_build_object(
    'server', jsonb_build_object('id', v_s.id, 'ruleset', v_s.ruleset, 'num', v_s.num, 'name', v_s.name,
                                 'capacity', v_s.capacity, 'population', aotd.population(v_s.id)),
    'characters', (select coalesce(jsonb_agg(aotd.char_json(c) order by c.created_at), '[]'::jsonb)
                     from aotd.characters c where c.user_id = v_uid and c.server_id = v_s.id));
end;
$$;

create function aotd.leave_server() returns void
language sql volatile security definer set search_path = '' as $$
  delete from aotd.presence where user_id = auth.uid()
$$;

create function aotd.heartbeat(p_character uuid, p_x real, p_y real, p_z real, p_zone text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_p aotd.presence;
  v_s aotd.servers;
begin
  select * into v_p from aotd.presence where user_id = auth.uid() for update;
  if v_p.user_id is null or v_p.server_id <> v_c.server_id then
    raise exception 'join this character''s server first' using errcode = 'PT409';
  end if;
  if v_p.heartbeat_at <= now() - interval '2 minutes' then
    select * into v_s from aotd.servers where id = v_p.server_id;
    if aotd.population(v_s.id, auth.uid()) >= v_s.capacity then
      delete from aotd.presence where user_id = auth.uid();
      raise exception 'the server filled up while you were away; join again' using errcode = 'PT409';
    end if;
  end if;
  update aotd.presence set heartbeat_at = now(), character_id = p_character where user_id = auth.uid();
  update aotd.characters
     set pos_x = coalesce(p_x, pos_x), pos_y = coalesce(p_y, pos_y), pos_z = coalesce(p_z, pos_z),
         zone = coalesce(left(p_zone, 40), zone), last_seen = now()
   where id = p_character;
  return jsonb_build_object('ok', true, 'population', aotd.population(v_c.server_id));
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Characters.
-- ---------------------------------------------------------------------------------------------------

create function aotd.create_character(p_server bigint, p_name text, p_race text, p_class text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_c aotd.characters;
  v_cls aotd.classes;
  v_h aotd.houses;
  v_i aotd.items;
  v_wt text;
  v_plot int;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = 'PT401'; end if;
  if not exists (select 1 from aotd.presence where user_id = v_uid and server_id = p_server) then
    raise exception 'join the server first' using errcode = 'PT409';
  end if;
  select * into v_cls from aotd.classes where id = p_class;
  if v_cls.id is null then raise exception 'unknown class' using errcode = 'PT400'; end if;
  if not exists (select 1 from aotd.races where id = p_race) then raise exception 'unknown race' using errcode = 'PT400'; end if;
  p_name := btrim(coalesce(p_name, ''));
  if p_name !~ '^[A-Za-z][A-Za-z'' -]{1,15}$' then
    raise exception 'names are 2 to 16 letters (spaces, hyphens and apostrophes allowed)' using errcode = 'PT400';
  end if;
  if (select count(*) from aotd.characters where user_id = v_uid and server_id = p_server) >= 4 then
    raise exception 'four characters per server is the limit' using errcode = 'PT409';
  end if;
  perform pg_advisory_xact_lock(hashtext('aotd.create_character'), p_server::int);
  if exists (select 1 from aotd.characters where server_id = p_server and lower(name) = lower(p_name)) then
    raise exception 'that name is taken on this server' using errcode = 'PT409';
  end if;

  insert into aotd.characters (user_id, server_id, name, race, class, zone)
  values (v_uid, p_server, p_name, p_race, p_class, p_race)
  returning * into v_c;

  select g into v_plot from generate_series(1, (select count(*)::int + 1 from aotd.houses where server_id = p_server)) g
   where not exists (select 1 from aotd.houses h where h.server_id = p_server and h.plot = g)
   order by g limit 1;
  insert into aotd.houses (server_id, character_id, plot, name, owner_name)
  values (p_server, v_c.id, v_plot, p_name || '''s Mart', p_name)
  returning * into v_h;

  -- Starter store and kit: a common main-hand weapon the class wields and a chest of its armor, worn.
  insert into aotd.fixtures (house_id, kind, x, y, rot) values (v_h.id, 'shelf', 2, 2, 0), (v_h.id, 'checkout', 8, 8, 0);
  v_wt := v_cls.main_hand[1];
  v_i := aotd.give_gear(v_c.id, v_wt, 'Worn ' || initcap(replace(v_wt, '_', ' ')), 1, 'common', p_class, '{}');
  update aotd.items set container = 'equip', slot = null where id = v_i.id;
  insert into aotd.equipment (character_id, gear_slot, item_id) values (v_c.id, 'main_hand', v_i.id);
  v_i := aotd.give_gear(v_c.id, v_cls.armor || '_chest', 'Work Apron', 1, 'common', p_class, '{}');
  update aotd.items set container = 'equip', slot = null where id = v_i.id;
  insert into aotd.equipment (character_id, gear_slot, item_id) values (v_c.id, 'chest', v_i.id);
  perform aotd.give_stack(v_c.id, 'slime_jelly', 5);

  update aotd.presence set character_id = v_c.id, heartbeat_at = now() where user_id = v_uid;
  return aotd.load_character(v_c.id);
exception when unique_violation then
  raise exception 'that name or plot was just taken; try again' using errcode = 'PT409';
end;
$$;

create function aotd.load_character(p_character uuid) returns jsonb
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
    'group', case when v_g is null then null else aotd.group_json(v_g) end,
    'house', aotd.house_json(v_h.id, true));
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Inventory and equipment.
-- ---------------------------------------------------------------------------------------------------

create function aotd.move_item(p_character uuid, p_from text, p_from_slot int, p_to text, p_to_slot int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_a aotd.items; v_b aotd.items;
begin
  if p_from not in ('bag', 'bank') or p_to not in ('bag', 'bank') then
    raise exception 'items move between bag and bank (use equip_item for gear)' using errcode = 'PT400';
  end if;
  if (p_to = 'bag' and p_to_slot not between 0 and 24) or (p_to = 'bank' and p_to_slot not between 0 and 79) then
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

-- Wear an item from the bag or bank. Whatever was in that slot goes where the new item came from. A
-- two-handed main-hand weapon (great_weapon, staff) also takes off the off hand.
create function aotd.equip_item(p_character uuid, p_item bigint, p_gear_slot text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_hands int; v_main_hands int; v_old bigint; v_off bigint; v_slot smallint;
begin
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container in ('bag', 'bank');
  if v_i.id is null then raise exception 'that item is not in your bag or bank' using errcode = 'PT404'; end if;
  if v_i.kind <> 'gear' then raise exception 'that is not something you can wear' using errcode = 'PT400'; end if;
  if v_i.ilvl > v_c.level then raise exception 'you need level % for that', v_i.ilvl using errcode = 'PT409'; end if;
  if not aotd.can_equip(v_c.class, v_c.level, v_i.base, v_i.ilvl, p_gear_slot) then
    raise exception 'your class cannot use that there' using errcode = 'PT409';
  end if;
  select w.hands into v_hands from aotd.bases b join aotd.weapon_types w on w.id = b.weapon_type where b.id = v_i.base;
  if p_gear_slot = 'off_hand' then
    select w.hands into v_main_hands from aotd.equipment e join aotd.items i on i.id = e.item_id
      join aotd.bases b on b.id = i.base join aotd.weapon_types w on w.id = b.weapon_type
     where e.character_id = v_c.id and e.gear_slot = 'main_hand';
    if v_main_hands = 2 then raise exception 'your main hand holds a two-handed weapon' using errcode = 'PT409'; end if;
  end if;

  select item_id into v_old from aotd.equipment where character_id = v_c.id and gear_slot = p_gear_slot;
  if p_gear_slot = 'main_hand' and v_hands = 2 then
    select item_id into v_off from aotd.equipment where character_id = v_c.id and gear_slot = 'off_hand';
  end if;
  if v_off is not null then
    -- The new item's own bag slot frees up unless the old main hand is about to take it.
    v_slot := aotd.free_bag_slot(v_c.id);
    if v_slot is null and v_old is null and v_i.container = 'bag' then v_slot := v_i.slot; end if;
    if v_slot is null then raise exception 'no room in your bag for your off-hand item' using errcode = 'PT409'; end if;
    delete from aotd.equipment where character_id = v_c.id and gear_slot = 'off_hand';
    update aotd.items set container = 'bag', slot = v_slot where id = v_off;
  end if;

  if v_old is not null then
    update aotd.items set container = v_i.container, slot = v_i.slot where id = v_old;
    delete from aotd.equipment where character_id = v_c.id and gear_slot = p_gear_slot;
  end if;
  update aotd.items set container = 'equip', slot = null where id = v_i.id;
  insert into aotd.equipment (character_id, gear_slot, item_id) values (v_c.id, p_gear_slot, v_i.id);
  return jsonb_build_object('ok', true, 'equipped', v_i.id, 'gear_slot', p_gear_slot, 'unequipped', v_old, 'off_hand_removed', v_off);
end;
$$;

create function aotd.unequip_item(p_character uuid, p_gear_slot text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_item bigint; v_slot smallint;
begin
  select item_id into v_item from aotd.equipment where character_id = v_c.id and gear_slot = p_gear_slot;
  if v_item is null then raise exception 'nothing worn there' using errcode = 'PT404'; end if;
  v_slot := aotd.free_bag_slot(v_c.id);
  if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
  delete from aotd.equipment where character_id = v_c.id and gear_slot = p_gear_slot;
  update aotd.items set container = 'bag', slot = v_slot where id = v_item;
  return jsonb_build_object('item', v_item, 'slot', v_slot);
end;
$$;

create function aotd.set_protected_slots(p_character uuid, p_slots int[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_s smallint[];
begin
  select coalesce(array_agg(distinct x::smallint order by x::smallint), '{}') into v_s from unnest(p_slots) x;
  if not aotd.valid_protected(v_s) then
    raise exception 'pick exactly 6 different bag slots (0 to 24)' using errcode = 'PT400';
  end if;
  update aotd.characters set protected_slots = v_s where id = v_c.id;
  return jsonb_build_object('protected_slots', to_jsonb(v_s));
end;
$$;

-- Hand a bag item to another player standing on the same server (a trade without a shop).
create function aotd.give_item(p_character uuid, p_item bigint, p_to uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_t aotd.characters; v_slot smallint;
begin
  select * into v_t from aotd.characters where id = p_to;
  if v_t.id is null or v_t.server_id <> v_c.server_id or v_t.id = v_c.id then raise exception 'no such player here' using errcode = 'PT404'; end if;
  if not aotd.is_present(v_c.id) or not aotd.is_present(v_t.id) then raise exception 'both players must be in the world' using errcode = 'PT409'; end if;
  perform 1 from aotd.characters where id in (v_c.id, v_t.id) order by id for update;
  if not exists (select 1 from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag') then
    raise exception 'that item is not in your bag' using errcode = 'PT404';
  end if;
  v_slot := aotd.free_bag_slot(v_t.id);
  if v_slot is null then raise exception 'their bag is full' using errcode = 'PT409'; end if;
  update aotd.items set owner_id = v_t.id, slot = v_slot where id = p_item;
  return jsonb_build_object('ok', true, 'slot', v_slot);
end;
$$;

-- The NPC vendor buys anything from the bag at items.js vendorPrice: max(1, round(fair x 0.15)).
create function aotd.sell_to_vendor(p_character uuid, p_item bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_pay bigint;
begin
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag';
  if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
  v_pay := greatest(1, aotd.jround(v_i.value * aotd.cfg('vendor_rate')::float8));
  delete from aotd.items where id = v_i.id;
  update aotd.characters set gold = least(gold + v_pay, 1000000000000) where id = v_c.id returning * into v_c;
  insert into aotd.sales (house_id, seller_id, buyer_id, kind, item_name, rarity, qty, value, price, paid)
  values (null, v_c.id, null, 'vendor', v_i.name, v_i.rarity, v_i.qty, v_i.value, v_pay, v_pay);
  return jsonb_build_object('paid', v_pay, 'gold', v_c.gold);
end;
$$;

-- Supplier NPCs sell the vendor materials (thread, vials, flux, varnish) at fair price.
create function aotd.buy_supplies(p_character uuid, p_def text, p_qty int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_d aotd.item_defs; v_cost bigint;
begin
  select * into v_d from aotd.item_defs where id = p_def and source = 'vendor';
  if v_d.id is null then raise exception 'suppliers do not sell that' using errcode = 'PT404'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 200 then raise exception 'buy 1 to 200' using errcode = 'PT400'; end if;
  v_cost := v_d.fair * p_qty;
  if v_c.gold < v_cost then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  perform aotd.give_stack(v_c.id, v_d.id, p_qty);
  update aotd.characters set gold = gold - v_cost where id = v_c.id returning * into v_c;
  return jsonb_build_object('paid', v_cost, 'gold', v_c.gold);
end;
$$;

-- Dungeon drops and gathering. Combat runs on the client, so this cannot prove the drops happened; it
-- checks they are items items.js could have made and clamps them to what this character could
-- plausibly have earned since the last claim (BACKEND.md, "What the server cannot check"):
--   * at most secs/5 drops per window (10 min max, x(1 + pvp_drop_bonus) on PvP servers, 12 per call)
--     and 1 epic-or-better + 1 per 5 min of window
--   * gear: a known base, level <= character level + 3, not masterwork, a legal profile, stats that
--     pass items.js statViolation and fit the stat budget, a sane name
--   * materials: gathered ones (herbalism/mining/skinning) need that profession at items.js
--     gatherSkill(tier); salvage reagents and supplier goods never drop; at most 4 per drop
--   * gold <= level x secs / 2, xp <= level x secs x 4
-- p_drops: [{kind:'gear', base, level, rarity, profile, stats, name, display}
--           | {kind:'material'|'goods', id, qty}]
create function aotd.claim_loot(p_character uuid, p_drops jsonb, p_gold bigint default 0, p_xp bigint default 0) returns jsonb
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

  update aotd.characters
     set gold = least(gold + v_gold, 1000000000000), xp = xp + v_xp,
         level = greatest(level, aotd.level_for_xp(xp + v_xp)), loot_claimed_at = now()
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('items', v_granted, 'refused', v_refused, 'gold', v_gold, 'xp', v_xp,
                            'character', aotd.char_json(v_c));
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Professions, crafting, salvage.
-- ---------------------------------------------------------------------------------------------------

-- Learn a profession. A new primary replaces the old one, whose skill is lost (items.js setPrimary).
create function aotd.learn_profession(p_character uuid, p_prof text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true);
begin
  if p_prof in ('armorsmith', 'weaponsmith', 'tailor', 'leatherworker', 'alchemist', 'jeweler', 'luthier') then
    delete from aotd.professions where character_id = v_c.id and is_primary and prof <> p_prof;
  elsif p_prof not in ('herbalism', 'mining', 'skinning', 'salvaging') then
    raise exception 'unknown profession' using errcode = 'PT400';
  end if;
  insert into aotd.professions (character_id, prof) values (v_c.id, p_prof) on conflict do nothing;
  return jsonb_build_object('professions', (select jsonb_agg(jsonb_build_object('prof', prof, 'primary', is_primary, 'skill', skill))
                                              from aotd.professions where character_id = v_c.id));
end;
$$;

create function aotd.unlearn_profession(p_character uuid, p_prof text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true);
begin
  delete from aotd.professions where character_id = v_c.id and prof = p_prof;
  return jsonb_build_object('ok', found);
end;
$$;

-- Craft a recipe from aotd.recipes (items.js RECIPES) with the primary profession: skill >= the
-- recipe's, its materials taken from bag and bank, then the SERVER rolls quality (items.js
-- qualityOdds; 101 only at max skill), rarity from the quality table, extra stat lines from the
-- quality's odds, and the stats themselves (items.js rollStats) for p_for_class if that class can
-- use it, else a random class that can. Skill-up: certain at the requirement, gone 40 points above.
create function aotd.craft_item(p_character uuid, p_recipe text, p_for_class text default null) returns jsonb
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
  if v_skill < aotd.cfg('max_craft_skill') and random() < greatest(0, least(1, (v_r.req_skill + 40 - v_skill) / 40.0)) then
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

-- Salvage a gear item or a stack of goods from the bag (items.js salvage). Needs salvaging at
-- gatherSkill(tier). Goods give their reagent (1-2 per unit); gear gives its material by armor/weapon
-- type, plus glimmer dust, essence and crystals by rarity.
create function aotd.salvage_item(p_character uuid, p_item bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_skill int := aotd.skill_of(p_character, 'salvaging');
  v_b aotd.bases; v_t int; v_req int; v_n int := 0; v_use text; v_ri int; v_reagent aotd.item_defs; k int;
  v_out jsonb := '{}';
begin
  if v_skill is null then raise exception 'learn salvaging first' using errcode = 'PT409'; end if;
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag';
  if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
  if v_i.kind = 'goods' then
    select r.* into v_reagent from aotd.item_defs g join aotd.item_defs r on r.id = g.reagent where g.id = v_i.def_id;
    if v_reagent.id is null then raise exception 'cannot salvage that' using errcode = 'PT409'; end if;
    v_req := greatest(0, (v_reagent.tier - 1) * 60);
    if v_skill < v_req then raise exception 'needs salvaging %', v_req using errcode = 'PT409'; end if;
    for k in 1..v_i.qty loop v_n := v_n + case when random() < 0.5 then 2 else 1 end; end loop;
    v_out := jsonb_build_object(v_reagent.id, v_n);
  elsif v_i.kind = 'gear' then
    select * into v_b from aotd.bases where id = v_i.base;
    v_t := aotd.tier_of(v_i.ilvl);
    v_req := (v_t - 1) * 60;
    if v_skill < v_req then raise exception 'needs salvaging %', v_req using errcode = 'PT409'; end if;
    v_n := greatest(1, aotd.jround(v_b.slot_weight::float8 * (1 + random() * 2)));
    v_use := case
      when v_b.kind = 'armor' then case v_b.armor_type when 'leather' then 'hide' when 'cloth' then 'cloth' else 'ore' end
      when v_b.weapon_type in ('bow', 'staff', 'wand', 'lute', 'horn', 'drum') then 'wood'
      when v_b.weapon_type = 'tome' then 'cloth'
      when v_b.weapon_type = 'relic' then 'gem'
      else 'ore' end;
    v_out := jsonb_build_object(aotd.mat_of(v_use, v_t), case when v_use = 'gem' then 1 else v_n end);
    if v_b.kind = 'jewel' and random() < 0.4 then
      v_out := v_out || jsonb_build_object(aotd.mat_of('gem', v_t), coalesce((v_out ->> aotd.mat_of('gem', v_t))::int, 0) + 1);
    end if;
    v_ri := (select ord from aotd.rarities where id = v_i.rarity);
    if v_ri >= 2 then v_out := v_out || jsonb_build_object('glimmer_dust', 1 + floor(random() * (case when v_ri >= 4 then 4 else 2 end))::int); end if;
    if v_ri = 3 and random() < 0.5 then v_out := v_out || jsonb_build_object('markdown_essence', 1); end if;
    if v_ri >= 4 then v_out := v_out || jsonb_build_object('markdown_essence', 1 + floor(random() * 2)::int); end if;
    if v_ri >= 5 or (v_ri = 4 and random() < 0.4) then v_out := v_out || jsonb_build_object('clearance_crystal', 1); end if;
  else
    raise exception 'cannot salvage that' using errcode = 'PT409';
  end if;
  delete from aotd.items where id = v_i.id;
  for v_use, v_n in select key, (value #>> '{}')::int from jsonb_each(v_out) loop
    perform aotd.give_stack(v_c.id, v_use, v_n);
  end loop;
  perform aotd.gather_skill_up(v_c.id, 'salvaging', v_req);
  return jsonb_build_object('mats', v_out, 'skill', aotd.skill_of(v_c.id, 'salvaging'));
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Groups (up to 6, same server).
-- ---------------------------------------------------------------------------------------------------

create function aotd.group_json(p_group bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'leader_id', g.leader_id,
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'class', c.class, 'level', c.level,
                  'online', aotd.is_present(c.id)) order by m.joined_at), '[]'::jsonb)
                from aotd.group_members m join aotd.characters c on c.id = m.character_id where m.group_id = g.id))
  from aotd.groups g where g.id = p_group
$$;

create function aotd.invite_to_group(p_character uuid, p_target uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_t aotd.characters; v_g aotd.groups;
begin
  select * into v_t from aotd.characters where id = p_target;
  if v_t.id is null or v_t.server_id <> v_c.server_id or v_t.id = v_c.id then raise exception 'no such player here' using errcode = 'PT404'; end if;
  if exists (select 1 from aotd.group_members where character_id = v_t.id) then raise exception 'they are already in a group' using errcode = 'PT409'; end if;
  select g.* into v_g from aotd.groups g join aotd.group_members m on m.group_id = g.id where m.character_id = v_c.id for update of g;
  if v_g.id is null then
    insert into aotd.groups (server_id, leader_id) values (v_c.server_id, v_c.id) returning * into v_g;
    insert into aotd.group_members (group_id, character_id) values (v_g.id, v_c.id);
  elsif v_g.leader_id <> v_c.id then
    raise exception 'only the leader can invite' using errcode = 'PT403';
  end if;
  if (select count(*) from aotd.group_members where group_id = v_g.id) >= 6 then raise exception 'the group is full' using errcode = 'PT409'; end if;
  insert into aotd.group_invites (group_id, character_id, invited_by) values (v_g.id, v_t.id, v_c.id)
  on conflict (group_id, character_id) do update set expires_at = now() + interval '2 minutes';
  return jsonb_build_object('group', aotd.group_json(v_g.id), 'invited', v_t.id);
end;
$$;

create function aotd.my_invites(p_character uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('group_id', i.group_id, 'from', c.name, 'expires_at', i.expires_at)), '[]'::jsonb)
            from aotd.group_invites i join aotd.characters c on c.id = i.invited_by
           where i.character_id = v_c.id and i.expires_at > now());
end;
$$;

create function aotd.accept_invite(p_character uuid, p_group bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); v_g aotd.groups;
begin
  select * into v_g from aotd.groups where id = p_group for update;
  if v_g.id is null or not exists (select 1 from aotd.group_invites where group_id = p_group and character_id = v_c.id and expires_at > now()) then
    raise exception 'that invite has expired' using errcode = 'PT404';
  end if;
  if exists (select 1 from aotd.group_members where character_id = v_c.id) then raise exception 'leave your group first' using errcode = 'PT409'; end if;
  if (select count(*) from aotd.group_members where group_id = v_g.id) >= 6 then raise exception 'the group is full' using errcode = 'PT409'; end if;
  delete from aotd.group_invites where group_id = v_g.id and character_id = v_c.id;
  insert into aotd.group_members (group_id, character_id) values (v_g.id, v_c.id);
  return aotd.group_json(v_g.id);
end;
$$;

create function aotd.leave_group(p_character uuid, p_target uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_g aotd.groups; v_who uuid := coalesce(p_target, p_character); v_next uuid;
begin
  select g.* into v_g from aotd.groups g join aotd.group_members m on m.group_id = g.id where m.character_id = v_who for update of g;
  if v_g.id is null then raise exception 'not in a group' using errcode = 'PT404'; end if;
  if v_who <> v_c.id and v_g.leader_id <> v_c.id then raise exception 'only the leader can remove people' using errcode = 'PT403'; end if;
  delete from aotd.group_members where group_id = v_g.id and character_id = v_who;
  if (select count(*) from aotd.group_members where group_id = v_g.id) <= 1 then
    delete from aotd.groups where id = v_g.id;
    return jsonb_build_object('dissolved', true);
  end if;
  if v_g.leader_id = v_who then
    select character_id into v_next from aotd.group_members where group_id = v_g.id order by joined_at limit 1;
    update aotd.groups set leader_id = v_next where id = v_g.id;
  end if;
  return aotd.group_json(v_g.id);
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Quests.
-- ---------------------------------------------------------------------------------------------------

-- Accept a quest or questline: level, race and class must fit, every prereq done (and one of prereqs_any).
-- Dailies open at level 25 and run once per UTC day; repeatables (world.js shop orders, gathering) need only
-- their own min_level and can be taken again as soon as they are turned in.
create function aotd.accept_quest(p_character uuid, p_quest text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_q aotd.quests; v_p aotd.quest_progress;
begin
  select * into v_q from aotd.quests where id = p_quest;
  if v_q.id is null then raise exception 'unknown quest' using errcode = 'PT404'; end if;
  if v_c.level < v_q.min_level then raise exception 'you need level %', v_q.min_level using errcode = 'PT409'; end if;
  if v_q.race is not null and v_q.race <> v_c.race then raise exception 'that story is for another people' using errcode = 'PT409'; end if;
  if v_q.class is not null and v_q.class <> v_c.class then raise exception 'that story is for another class' using errcode = 'PT409'; end if;
  if v_q.repeat = 'daily' and v_c.level < 25 then raise exception 'daily work opens at level 25' using errcode = 'PT409'; end if;
  if exists (select 1 from unnest(v_q.prereqs) pre
              where not exists (select 1 from aotd.quest_progress qp where qp.character_id = v_c.id and qp.quest_id = pre and qp.times_completed > 0)) then
    raise exception 'finish the earlier chapters first' using errcode = 'PT409';
  end if;
  if cardinality(v_q.prereqs_any) > 0 and not exists (select 1 from aotd.quest_progress qp
       where qp.character_id = v_c.id and qp.quest_id = any (v_q.prereqs_any) and qp.times_completed > 0) then
    raise exception 'finish the earlier chapters first' using errcode = 'PT409';
  end if;
  select * into v_p from aotd.quest_progress where character_id = v_c.id and quest_id = v_q.id;
  if v_p.state = 'active' then return jsonb_build_object('state', 'active', 'accepted_at', v_p.accepted_at); end if;
  if v_p.state = 'done' and v_q.repeat = 'once' then raise exception 'you already did that one' using errcode = 'PT409'; end if;
  if v_p.state = 'done' and v_q.repeat = 'daily' and v_p.completed_at >= date_trunc('day', now()) then
    raise exception 'come back tomorrow' using errcode = 'PT429';
  end if;
  insert into aotd.quest_progress (character_id, quest_id, state, progress, accepted_at)
  values (v_c.id, v_q.id, 'active', '{}', now())
  on conflict (character_id, quest_id) do update set state = 'active', progress = '{}', accepted_at = now();
  return jsonb_build_object('state', 'active', 'quest', v_q.id);
end;
$$;

create function aotd.quest_progress_save(p_character uuid, p_quest text, p_progress jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character);
begin
  update aotd.quest_progress set progress = case when jsonb_typeof(p_progress) = 'object' and octet_length(p_progress::text) <= 2000 then p_progress else progress end
   where character_id = v_c.id and quest_id = p_quest and state = 'active';
  return jsonb_build_object('ok', found);
end;
$$;

-- Turn in: pays gold and xp_pct of the current level from aotd.quests (never from the client), no
-- faster than min_secs after accepting. Reward items, goods and titles are returned for the client to show;
-- the server does not mint them yet (see BACKEND.md).
create function aotd.turn_in_quest(p_character uuid, p_quest text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_q aotd.quests; v_p aotd.quest_progress; v_xp bigint;
begin
  select * into v_q from aotd.quests where id = p_quest;
  select * into v_p from aotd.quest_progress where character_id = v_c.id and quest_id = p_quest for update;
  if v_q.id is null or v_p.state is distinct from 'active' then raise exception 'that quest is not active' using errcode = 'PT404'; end if;
  if v_p.accepted_at > now() - make_interval(secs => v_q.min_secs) then raise exception 'not done yet' using errcode = 'PT429'; end if;
  v_xp := floor(v_q.xp_pct / 100 * 100 * (2 * v_c.level - 1))::bigint;
  update aotd.quest_progress set state = 'done', completed_at = now(), times_completed = times_completed + 1
   where character_id = v_c.id and quest_id = p_quest;
  update aotd.characters set gold = least(gold + v_q.gold, 1000000000000), xp = xp + v_xp,
         level = greatest(level, aotd.level_for_xp(xp + v_xp))
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('gold', v_q.gold, 'xp', v_xp, 'items', to_jsonb(v_q.reward_items), 'goods', v_q.reward_goods, 'title', v_q.reward_title,
                            'character', aotd.char_json(v_c));
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Houses and shops.
-- ---------------------------------------------------------------------------------------------------

create function aotd.house_json(p_house bigint, p_owner boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', h.id, 'server_id', h.server_id, 'plot', h.plot, 'name', h.name, 'owner', h.owner_name,
    'owner_id', h.character_id, 'grid', jsonb_build_array(h.grid_w, h.grid_h),
    'fixtures', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'x', f.x, 'y', f.y, 'rot', f.rot) order by f.id), '[]'::jsonb)
                   from aotd.fixtures f where f.house_id = h.id),
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'fixture_id', l.fixture_id, 'shelf_slot', l.shelf_slot,
                                   'price', l.price, 'item', aotd.item_json(i)) order by l.id), '[]'::jsonb)
                   from aotd.listings l join aotd.items i on i.id = l.item_id where l.house_id = h.id),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'role', s.role, 'name', s.name, 'wage', s.wage) order by s.id), '[]'::jsonb)
                from aotd.staff s where s.house_id = h.id),
    'sales', case when p_owner then
               (select coalesce(jsonb_agg(x order by (x ->> 'id')::bigint desc), '[]'::jsonb) from (
                  select jsonb_build_object('id', s.id, 'kind', s.kind, 'item', s.item_name, 'qty', s.qty, 'value', s.value,
                                            'price', s.price, 'paid', s.paid, 'at', s.at) x
                    from aotd.sales s where s.house_id = h.id order by s.id desc limit 30) z)
             end)
  from aotd.houses h where h.id = p_house
$$;

create function aotd.list_houses(p_server bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not aotd.on_server(p_server) then raise exception 'join that server first' using errcode = 'PT403'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'plot', h.plot, 'name', h.name, 'owner', h.owner_name,
            'listings', (select count(*) from aotd.listings l where l.house_id = h.id),
            'online', aotd.is_present(h.character_id)) order by h.plot), '[]'::jsonb)
          from aotd.houses h where h.server_id = p_server);
end;
$$;

create function aotd.list_shop(p_house bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_h aotd.houses;
begin
  select * into v_h from aotd.houses where id = p_house;
  if v_h.id is null then raise exception 'no such house' using errcode = 'PT404'; end if;
  if not aotd.on_server(v_h.server_id) then raise exception 'that house is on another server' using errcode = 'PT403'; end if;
  return aotd.house_json(v_h.id, exists (select 1 from aotd.characters c where c.id = v_h.character_id and c.user_id = auth.uid()));
end;
$$;

create function aotd.my_house(p_character uuid) returns aotd.houses
language plpgsql volatile security definer set search_path = '' as $$
declare v_h aotd.houses;
begin
  perform aotd.mine(p_character);
  select * into v_h from aotd.houses where character_id = p_character for update;
  if v_h.id is null then raise exception 'you have no house' using errcode = 'PT404'; end if;
  return v_h;
end;
$$;

create function aotd.place_fixture(p_character uuid, p_kind text, p_x int, p_y int, p_rot int default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_k aotd.fixture_kinds;
  v_f aotd.fixtures;
begin
  select * into v_k from aotd.fixture_kinds where id = p_kind;
  if v_k.id is null then raise exception 'unknown fixture' using errcode = 'PT400'; end if;
  if (select count(*) from aotd.fixtures where house_id = v_h.id) >= 60 then
    raise exception 'the store is full of fixtures' using errcode = 'PT409';
  end if;
  if v_c.gold < v_k.cost then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  insert into aotd.fixtures (house_id, kind, x, y, rot) values (v_h.id, v_k.id, p_x, p_y, coalesce(p_rot, 0)) returning * into v_f;
  update aotd.characters set gold = gold - v_k.cost where id = v_c.id;
  return jsonb_build_object('id', v_f.id, 'kind', v_f.kind, 'x', v_f.x, 'y', v_f.y, 'rot', v_f.rot, 'gold', v_c.gold - v_k.cost);
end;
$$;

create function aotd.remove_fixture(p_character uuid, p_fixture bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_f aotd.fixtures; v_refund bigint;
begin
  select * into v_f from aotd.fixtures where id = p_fixture and house_id = v_h.id;
  if v_f.id is null then raise exception 'no such fixture in your store' using errcode = 'PT404'; end if;
  if exists (select 1 from aotd.listings where fixture_id = v_f.id) then
    raise exception 'take the items off it first' using errcode = 'PT409';
  end if;
  select cost / 2 into v_refund from aotd.fixture_kinds where id = v_f.kind;
  delete from aotd.fixtures where id = v_f.id;
  update aotd.characters set gold = least(gold + v_refund, 1000000000000) where id = v_c.id;
  return jsonb_build_object('ok', true, 'refund', v_refund);
end;
$$;

create function aotd.expand_house(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_cost bigint;
begin
  if v_h.grid_w >= 32 then raise exception 'the store cannot grow any wider' using errcode = 'PT409'; end if;
  v_cost := 500 * ((v_h.grid_w - 12) / 4 + 1);
  if v_c.gold < v_cost then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  update aotd.houses set grid_w = least(grid_w + 4, 32) where id = v_h.id;
  update aotd.characters set gold = gold - v_cost where id = v_c.id;
  return jsonb_build_object('grid', jsonb_build_array(least(v_h.grid_w + 4, 32), v_h.grid_h), 'cost', v_cost);
end;
$$;

-- Put an item from the bag or bank on a fixture's shelf slot at a price. Worn gear: unequip it first.
create function aotd.list_item(p_character uuid, p_item bigint, p_fixture bigint, p_shelf_slot int, p_price bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_f aotd.fixtures; v_k aotd.fixture_kinds;
  v_l aotd.listings;
begin
  if p_price is null or p_price < 1 or p_price > 1000000000 then raise exception 'price must be 1 to 1,000,000,000' using errcode = 'PT400'; end if;
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container in ('bag', 'bank');
  if v_i.id is null then raise exception 'that item is not in your bag or bank' using errcode = 'PT404'; end if;
  select * into v_f from aotd.fixtures where id = p_fixture and house_id = v_h.id;
  if v_f.id is null then raise exception 'no such fixture in your store' using errcode = 'PT404'; end if;
  select * into v_k from aotd.fixture_kinds where id = v_f.kind;
  if p_shelf_slot is null or p_shelf_slot < 0 or p_shelf_slot >= v_k.slots then
    raise exception 'that fixture has no such shelf slot' using errcode = 'PT400';
  end if;
  if v_k.accepts = 'none' or (v_k.accepts = 'gear' and v_i.kind <> 'gear') or (v_k.accepts = 'goods' and v_i.kind = 'gear') then
    raise exception '% does not hold that', v_k.name using errcode = 'PT409';
  end if;
  if exists (select 1 from aotd.listings where fixture_id = v_f.id and shelf_slot = p_shelf_slot) then
    raise exception 'that shelf slot is taken' using errcode = 'PT409';
  end if;
  update aotd.items set container = 'shelf', slot = null where id = v_i.id;
  insert into aotd.listings (house_id, fixture_id, shelf_slot, item_id, price)
  values (v_h.id, v_f.id, p_shelf_slot, v_i.id, p_price) returning * into v_l;
  return jsonb_build_object('id', v_l.id, 'fixture_id', v_l.fixture_id, 'shelf_slot', v_l.shelf_slot, 'price', v_l.price);
end;
$$;

create function aotd.reprice(p_character uuid, p_listing bigint, p_price bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_h aotd.houses := aotd.my_house(p_character);
begin
  if p_price is null or p_price < 1 or p_price > 1000000000 then raise exception 'price must be 1 to 1,000,000,000' using errcode = 'PT400'; end if;
  update aotd.listings set price = p_price where id = p_listing and house_id = v_h.id;
  if not found then raise exception 'no such listing in your store' using errcode = 'PT404'; end if;
  return jsonb_build_object('id', p_listing, 'price', p_price);
end;
$$;

create function aotd.unlist_item(p_character uuid, p_listing bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_l aotd.listings; v_h aotd.houses; v_c aotd.characters; v_slot smallint; v_where text := 'bag';
begin
  perform aotd.mine(p_character);
  select * into v_l from aotd.listings where id = p_listing for update;      -- lock order: listing first
  select * into v_h from aotd.houses where id = v_l.house_id;
  if v_l.id is null or v_h.character_id <> p_character then
    raise exception 'no such listing in your store' using errcode = 'PT404';
  end if;
  v_c := aotd.mine(p_character, true);
  v_slot := aotd.free_bag_slot(v_c.id);
  if v_slot is null then v_where := 'bank'; v_slot := aotd.free_bank_slot(v_c.id); end if;
  if v_slot is null then raise exception 'your bag and bank are both full' using errcode = 'PT409'; end if;
  delete from aotd.listings where id = v_l.id;
  update aotd.items set container = v_where, slot = v_slot where id = v_l.item_id;
  return jsonb_build_object('item', v_l.item_id, 'container', v_where, 'slot', v_slot);
end;
$$;

-- A player buys a listed item. Gold moves buyer -> seller, the item lands in the buyer's first free bag
-- slot, a ledger row is written, all in one transaction under row locks.
create function aotd.buy_from_shop(p_buyer uuid, p_listing bigint) returns jsonb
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
  insert into aotd.sales (house_id, seller_id, buyer_id, kind, item_name, rarity, qty, value, price, paid)
  values (v_h.id, v_h.character_id, v_b.id, 'player', v_i.name, v_i.rarity, v_i.qty, v_i.value, v_l.price, v_l.price);
  return jsonb_build_object('item', aotd.item_json(v_i), 'paid', v_l.price, 'gold', v_gold - v_l.price);
end;
$$;

create function aotd.hire_staff(p_character uuid, p_role text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_wage bigint; v_s aotd.staff;
begin
  v_wage := case p_role when 'cashier' then 20 when 'stocker' then 15 when 'janitor' then 10
                        when 'guard' then 25 when 'barker' then 12 end;
  if v_wage is null then raise exception 'unknown role' using errcode = 'PT400'; end if;
  if (select count(*) from aotd.staff where house_id = v_h.id) >= 8 then
    raise exception 'eight staff is all the store can hold' using errcode = 'PT409';
  end if;
  if v_c.gold < v_wage * 2 then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  insert into aotd.staff (house_id, role, name, wage)
  values (v_h.id, p_role, left(coalesce(nullif(btrim(p_name), ''), initcap(p_role)), 24), v_wage) returning * into v_s;
  update aotd.characters set gold = gold - v_wage * 2 where id = v_c.id;
  return jsonb_build_object('id', v_s.id, 'role', v_s.role, 'name', v_s.name, 'wage', v_s.wage);
end;
$$;

create function aotd.fire_staff(p_character uuid, p_staff bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_h aotd.houses := aotd.my_house(p_character);
begin
  delete from aotd.staff where id = p_staff and house_id = v_h.id;
  if not found then raise exception 'no such employee' using errcode = 'PT404'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- NPC customers (and hired cashiers while the owner is away) bought these listings. The owner's client
-- runs the shop simulation and reports which listings sold; the server believes one sale per 45 s per
-- cashier (the owner at the till counts as one), from the last settle and never more than 12 h back.
-- An NPC pays the listed price but never more than twice the item's fair price. Wages since the last
-- payday come out of the owner's gold (never below 0).
create function aotd.settle_shop(p_character uuid, p_listings bigint[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);   -- lock order: house first
  v_c aotd.characters;
  v_cashiers int; v_secs numeric; v_budget int; v_interval numeric;
  v_id bigint; v_l aotd.listings; v_i aotd.items; v_paid bigint;
  v_sold int := 0; v_income bigint := 0; v_wages bigint; v_wage_due bigint;
  v_results jsonb := '[]'::jsonb;
begin
  v_c := aotd.mine(p_character, true);
  v_cashiers := (select count(*) from aotd.staff where house_id = v_h.id and role = 'cashier')::int
              + case when aotd.is_present(v_c.id) then 1 else 0 end;
  v_secs := least(extract(epoch from now() - v_h.last_settled_at), 12 * 3600);
  v_interval := 45.0 / greatest(v_cashiers, 1);
  v_budget := case when v_cashiers = 0 then 0 else floor(v_secs / v_interval)::int end;

  foreach v_id in array coalesce(p_listings[1:200], '{}') loop
    exit when v_sold >= v_budget;
    select * into v_l from aotd.listings where id = v_id and house_id = v_h.id for update;
    continue when v_l.id is null;
    select * into v_i from aotd.items where id = v_l.item_id;
    v_paid := least(v_l.price, v_i.value * 2);
    insert into aotd.sales (house_id, seller_id, buyer_id, kind, item_name, rarity, qty, value, price, paid)
    values (v_h.id, v_c.id, null, 'npc', v_i.name, v_i.rarity, v_i.qty, v_i.value, v_l.price, v_paid);
    delete from aotd.listings where id = v_l.id;
    delete from aotd.items where id = v_i.id;
    v_income := v_income + v_paid; v_sold := v_sold + 1;
    v_results := v_results || jsonb_build_array(jsonb_build_object('listing', v_l.id, 'paid', v_paid));
  end loop;

  update aotd.houses
     set last_settled_at = case when v_sold < v_budget or v_budget = 0 then now()
                                else least(now(), last_settled_at + make_interval(secs => (v_sold * v_interval)::double precision)) end
   where id = v_h.id;

  v_wages := coalesce((select sum(wage) from aotd.staff where house_id = v_h.id), 0);
  v_wage_due := floor(v_wages * least(extract(epoch from now() - v_h.wages_paid_at), 12 * 3600) / 3600)::bigint;
  update aotd.houses set wages_paid_at = now() where id = v_h.id;

  update aotd.characters
     set gold = greatest(0, least(gold + v_income, 1000000000000) - v_wage_due)
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('sold', v_results, 'income', v_income, 'wages', v_wage_due, 'gold', v_c.gold,
                            'budget', v_budget);
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- PvP.
-- ---------------------------------------------------------------------------------------------------

-- The killer's client reports a kill. On a PvP server, with both characters present and close, every
-- bag item outside the victim's 6 protected slots moves into a new corpse. Equipped gear and the bank
-- never drop. The game client decides the kill happened; the server only checks it was possible.
create function aotd.report_kill(p_killer uuid, p_victim uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_k aotd.characters := aotd.mine(p_killer);
  v_v aotd.characters;
  v_s aotd.servers;
  v_corpse aotd.corpses;
  v_n int;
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
   where owner_id = v_v.id and container = 'bag' and not (slot = any (v_v.protected_slots));
  get diagnostics v_n = row_count;
  update aotd.characters set last_killed_at = now(), deaths = deaths + 1 where id = v_v.id;
  update aotd.characters set last_kill_at = now(), kills = kills + 1 where id = v_k.id;
  insert into aotd.kills (server_id, killer_id, victim_id, corpse_id, items) values (v_s.id, v_k.id, v_v.id, v_corpse.id, v_n);
  return aotd.corpse_json(v_corpse.id);
end;
$$;

create function aotd.corpse_json(p_corpse bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'server_id', c.server_id, 'victim_id', c.victim_id, 'killer_id', c.killer_id,
    'victim', v.name, 'pos', jsonb_build_array(c.pos_x, c.pos_y, c.pos_z), 'zone', c.zone,
    'killer_only_until', c.killer_only_until, 'expires_at', c.expires_at,
    'items', (select coalesce(jsonb_agg(aotd.item_json(i) order by i.id), '[]'::jsonb) from aotd.items i where i.corpse_id = c.id))
  from aotd.corpses c join aotd.characters v on v.id = c.victim_id where c.id = p_corpse
$$;

create function aotd.list_corpses(p_server bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not aotd.on_server(p_server) then raise exception 'join that server first' using errcode = 'PT403'; end if;
  return (select coalesce(jsonb_agg(aotd.corpse_json(c.id) order by c.id), '[]'::jsonb) from aotd.corpses c
           where c.server_id = p_server and c.expires_at > now()
             and exists (select 1 from aotd.items i where i.corpse_id = c.id));
end;
$$;

-- Take items off a corpse (all of them when p_items is null) into free bag slots, until the bag is full.
-- For 60 s only the killer may; after that anyone on the server, the victim included.
create function aotd.loot_corpse(p_character uuid, p_corpse bigint, p_items bigint[] default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_corpse aotd.corpses; v_i aotd.items; v_slot smallint;
  v_taken jsonb := '[]'::jsonb;
begin
  select * into v_corpse from aotd.corpses where id = p_corpse for update;      -- lock order: corpse first
  if v_corpse.id is null or v_corpse.expires_at <= now() then raise exception 'that corpse is gone' using errcode = 'PT404'; end if;
  if v_corpse.server_id <> v_c.server_id then raise exception 'that corpse is on another server' using errcode = 'PT403'; end if;
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  if now() < v_corpse.killer_only_until and v_corpse.killer_id is distinct from v_c.id then
    raise exception 'only the killer may loot this for now' using errcode = 'PT403';
  end if;
  v_c := aotd.mine(p_character, true);
  for v_i in select * from aotd.items where corpse_id = v_corpse.id and (p_items is null or id = any (p_items)) order by id loop
    v_slot := aotd.free_bag_slot(v_c.id);
    exit when v_slot is null;
    update aotd.items set owner_id = v_c.id, container = 'bag', slot = v_slot, corpse_id = null where id = v_i.id returning * into v_i;
    v_taken := v_taken || jsonb_build_array(aotd.item_json(v_i));
  end loop;
  return jsonb_build_object('taken', v_taken,
                            'left', (select count(*) from aotd.items where corpse_id = v_corpse.id));
end;
$$;

create function aotd.sweep() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_corpses int; v_seats int;
begin
  delete from aotd.corpses where expires_at < now(); get diagnostics v_corpses = row_count;
  delete from aotd.presence where heartbeat_at < now() - interval '1 day'; get diagnostics v_seats = row_count;
  delete from aotd.group_invites where expires_at < now();
  return jsonb_build_object('corpses', v_corpses, 'seats', v_seats);
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Realtime: private channels, open only to the right players.
-- ---------------------------------------------------------------------------------------------------
create function aotd.can_use_topic(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_topic ~ '^aotd:server:[0-9]{1,18}$' then aotd.on_server(split_part(p_topic, ':', 3)::bigint)
    when p_topic ~ '^aotd:house:[0-9]{1,18}$' then
      exists (select 1 from aotd.houses h where h.id = split_part(p_topic, ':', 3)::bigint and aotd.on_server(h.server_id))
    when p_topic ~ '^aotd:group:[0-9]{1,18}$' then
      exists (select 1 from aotd.group_members m join aotd.characters c on c.id = m.character_id
               where m.group_id = split_part(p_topic, ':', 3)::bigint and c.user_id = auth.uid())
    else false end
$$;

do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy aotd_realtime_read on realtime.messages for select to authenticated
                using (realtime.topic() like 'aotd:%' and aotd.can_use_topic(realtime.topic()))$p$;
    execute $p$create policy aotd_realtime_write on realtime.messages for insert to authenticated
                with check (realtime.topic() like 'aotd:%' and aotd.can_use_topic(realtime.topic()))$p$;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------
-- Row level security. Reads only; the one write is moving your own fixtures.
-- ---------------------------------------------------------------------------------------------------
alter table aotd.config enable row level security;
alter table aotd.races enable row level security;
alter table aotd.classes enable row level security;
alter table aotd.stat_cost enable row level security;
alter table aotd.rarities enable row level security;
alter table aotd.quality enable row level security;
alter table aotd.weapon_types enable row level security;
alter table aotd.bases enable row level security;
alter table aotd.item_defs enable row level security;
alter table aotd.recipes enable row level security;
alter table aotd.quests enable row level security;
alter table aotd.servers enable row level security;
alter table aotd.characters enable row level security;
alter table aotd.presence enable row level security;
alter table aotd.corpses enable row level security;
alter table aotd.items enable row level security;
alter table aotd.equipment enable row level security;
alter table aotd.professions enable row level security;
alter table aotd.houses enable row level security;
alter table aotd.fixture_kinds enable row level security;
alter table aotd.fixtures enable row level security;
alter table aotd.listings enable row level security;
alter table aotd.staff enable row level security;
alter table aotd.sales enable row level security;
alter table aotd.kills enable row level security;
alter table aotd.groups enable row level security;
alter table aotd.group_members enable row level security;
alter table aotd.group_invites enable row level security;
alter table aotd.quest_progress enable row level security;

revoke all on all tables in schema aotd from public, anon, authenticated;
grant select on all tables in schema aotd to authenticated;
grant update (x, y, rot) on aotd.fixtures to authenticated;
grant all on all tables in schema aotd to service_role;

create policy config_read        on aotd.config        for select to authenticated using (true);
create policy races_read         on aotd.races         for select to authenticated using (true);
create policy classes_read       on aotd.classes       for select to authenticated using (true);
create policy stat_cost_read     on aotd.stat_cost     for select to authenticated using (true);
create policy rarities_read      on aotd.rarities      for select to authenticated using (true);
create policy quality_read       on aotd.quality       for select to authenticated using (true);
create policy weapon_types_read  on aotd.weapon_types  for select to authenticated using (true);
create policy bases_read         on aotd.bases         for select to authenticated using (true);
create policy item_defs_read     on aotd.item_defs     for select to authenticated using (true);
create policy recipes_read       on aotd.recipes       for select to authenticated using (true);
create policy fixture_kinds_read on aotd.fixture_kinds for select to authenticated using (true);
create policy quests_read        on aotd.quests        for select to authenticated using (true);
create policy servers_read       on aotd.servers       for select to authenticated using (true);
create policy characters_own     on aotd.characters    for select to authenticated using (user_id = (select auth.uid()));
create policy presence_own       on aotd.presence      for select to authenticated using (user_id = (select auth.uid()));
create policy items_own          on aotd.items         for select to authenticated
  using (exists (select 1 from aotd.characters c where c.id = owner_id and c.user_id = (select auth.uid())));
create policy equipment_own      on aotd.equipment     for select to authenticated
  using (exists (select 1 from aotd.characters c where c.id = character_id and c.user_id = (select auth.uid())));
create policy professions_own    on aotd.professions   for select to authenticated
  using (exists (select 1 from aotd.characters c where c.id = character_id and c.user_id = (select auth.uid())));
create policy quest_progress_own on aotd.quest_progress for select to authenticated
  using (exists (select 1 from aotd.characters c where c.id = character_id and c.user_id = (select auth.uid())));
create policy houses_server      on aotd.houses        for select to authenticated using (aotd.on_server(server_id));
create policy fixtures_server    on aotd.fixtures      for select to authenticated
  using (exists (select 1 from aotd.houses h where h.id = house_id and aotd.on_server(h.server_id)));
create policy fixtures_move      on aotd.fixtures      for update to authenticated
  using (exists (select 1 from aotd.houses h join aotd.characters c on c.id = h.character_id
                  where h.id = house_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from aotd.houses h join aotd.characters c on c.id = h.character_id
                  where h.id = house_id and c.user_id = (select auth.uid())));
create policy listings_server    on aotd.listings      for select to authenticated
  using (exists (select 1 from aotd.houses h where h.id = house_id and aotd.on_server(h.server_id)));
create policy staff_server       on aotd.staff         for select to authenticated
  using (exists (select 1 from aotd.houses h where h.id = house_id and aotd.on_server(h.server_id)));
create policy sales_mine         on aotd.sales         for select to authenticated
  using (exists (select 1 from aotd.characters c where c.user_id = (select auth.uid()) and (c.id = seller_id or c.id = buyer_id)));
create policy corpses_server     on aotd.corpses       for select to authenticated using (aotd.on_server(server_id));
create policy kills_mine         on aotd.kills         for select to authenticated
  using (exists (select 1 from aotd.characters c where c.user_id = (select auth.uid()) and (c.id = killer_id or c.id = victim_id)));
create policy groups_server      on aotd.groups        for select to authenticated using (aotd.on_server(server_id));
create policy group_members_server on aotd.group_members for select to authenticated
  using (exists (select 1 from aotd.groups g where g.id = group_id and aotd.on_server(g.server_id)));
create policy group_invites_mine on aotd.group_invites for select to authenticated
  using (exists (select 1 from aotd.characters c where c.user_id = (select auth.uid()) and (c.id = character_id or c.id = invited_by)));

-- ---------------------------------------------------------------------------------------------------
-- Function grants. Postgres gives PUBLIC execute on every new function: take it all back, then hand
-- signed-in players exactly the RPCs, plus on_server / can_use_topic, which RLS and the realtime
-- policies call with the caller's privileges.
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
  aotd.loot_corpse(uuid, bigint, bigint[])
to authenticated;

-- Optional, once pg_cron is enabled on the project:
--   select cron.schedule('aotd-sweep', '*/5 * * * *', $$select aotd.sweep()$$);
