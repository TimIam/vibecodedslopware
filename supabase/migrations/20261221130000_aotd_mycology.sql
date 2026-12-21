-- Aisle of the Damned: Mycology, a knowledge profession (Tim, 2026-12-21: mushrooms picked by anyone stay
-- unidentified until a mycologist identifies them, so unidentified mushrooms trade as a gamble and mycologists
-- know their true worth).
--
-- 1. A tenth secondary profession, mycology (js/items.js PROFESSIONS). It gathers nothing itself: it is knowledge,
--    levelled 0..300 by identifying, like the other gathering skills.
-- 2. Anyone picks (aotd.pick_mushroom): the server rolls what the mushroom really is (js/items.js rollMushroomKind:
--    a class by config myco_weights, then that class's kind in the tier) and keeps it in aotd.mushroom_secrets,
--    a table no player can read. The item row is the same for everyone: 'unidentified_mushroom', named
--    "Unidentified Mushroom", qty 1 (it never stacks), valued at its flat fair price whatever it is. It moves,
--    lists, sells and is looted like any other row, so the secret (keyed by the item id) goes with it.
-- 3. A mycologist identifies one in their bag (aotd.identify_mushroom) when their skill reaches the kind's
--    requirement (js/items.js identifySkill: (tier - 1) x 60, plus myco_rare_extra for rare finds). The row becomes
--    the real mushroom (topping up a bag stack of it when there is room) and they roll a gathering skill-up.
-- 4. A mycologist's eye (aotd.inspect_mushroom) reads an unidentified mushroom in their own bag or bank or on any
--    shop shelf on their server, at the same requirement, without changing it: the buying edge. Anyone else gets
--    'learn mycology first'; a mycologist below the requirement learns only the requirement.
-- 5. Mushrooms are only made here: a guard trigger refuses any other insert of a mushroom row, and any stack top-up
--    or change into a mushroom kind, unless pick_mushroom or identify_mushroom set aotd.mycology. So claim_loot
--    (whose give_stack call fails inside its own exception block and comes back as a refusal), buy_supplies and
--    craft_item can never mint one, real or unknown.
-- The 26 item_defs rows are js/items.js MATERIALS with source forage / mycology (tools/backend-mycology.mjs checks
-- them, the config and the RPCs against items.js and js/net.js on PGlite). Safe to run again.

-- ---- 1. the profession ----------------------------------------------------------------------------------
alter table aotd.professions drop constraint if exists professions_prof_check;
alter table aotd.professions add constraint professions_prof_check check (prof in ('armorsmith', 'weaponsmith', 'tailor', 'leatherworker',
  'alchemist', 'jeweler', 'luthier', 'herbalism', 'mining', 'skinning', 'salvaging', 'mycology'));

create or replace function aotd.learn_profession(p_character uuid, p_prof text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true);
begin
  if p_prof in ('armorsmith', 'weaponsmith', 'tailor', 'leatherworker', 'alchemist', 'jeweler', 'luthier') then
    delete from aotd.professions where character_id = v_c.id and is_primary and prof <> p_prof;
  elsif p_prof not in ('herbalism', 'mining', 'skinning', 'salvaging', 'mycology') then
    raise exception 'unknown profession' using errcode = 'PT400';
  end if;
  insert into aotd.professions (character_id, prof) values (v_c.id, p_prof) on conflict do nothing;
  return jsonb_build_object('professions', (select jsonb_agg(jsonb_build_object('prof', prof, 'primary', is_primary, 'skill', skill))
                                              from aotd.professions where character_id = v_c.id));
end;
$$;

-- ---- 2. the mushrooms (js/items.js MATERIALS, source forage / mycology) --------------------------------------
insert into aotd.item_defs (id, name, kind, fair, tier, source, use, max_qty) values
  ('unidentified_mushroom', 'Unidentified Mushroom', 'material', 5, 0, 'forage', 'unidentified', 1),
  ('myco_soggy_bracket', 'Soggy Bracket', 'material', 1, 1, 'mycology', 'mushroom_dud', 10),
  ('myco_cellar_button', 'Cellar Button', 'material', 5, 1, 'mycology', 'mushroom_food', 10),
  ('myco_gillshade_glowcap', 'Gillshade Glowcap', 'material', 8, 1, 'mycology', 'mushroom_reagent', 10),
  ('myco_false_button', 'False Button', 'material', 3, 1, 'mycology', 'mushroom_poison', 10),
  ('myco_golden_chanterelle', 'Golden Chanterelle', 'material', 30, 1, 'mycology', 'mushroom_rare', 10),
  ('myco_puffball_husk', 'Puffball Husk', 'material', 1, 2, 'mycology', 'mushroom_dud', 10),
  ('myco_thicket_oyster', 'Thicket Oyster', 'material', 9, 2, 'mycology', 'mushroom_food', 10),
  ('myco_sneezing_puffcap', 'Sneezing Puffcap', 'material', 15, 2, 'mycology', 'mushroom_reagent', 10),
  ('myco_pale_stocker', 'Pale Stocker', 'material', 6, 2, 'mycology', 'mushroom_poison', 10),
  ('myco_blue_ribbon_truffle', 'Blue-Ribbon Truffle', 'material', 60, 2, 'mycology', 'mushroom_rare', 10),
  ('myco_grave_mold', 'Grave Mold', 'material', 1, 3, 'mycology', 'mushroom_dud', 10),
  ('myco_bog_shiitake', 'Bog Shiitake', 'material', 17, 3, 'mycology', 'mushroom_food', 10),
  ('myco_mycelmere_inkcap', 'Mycelmere Inkcap', 'material', 28, 3, 'mycology', 'mushroom_reagent', 10),
  ('myco_widow_s_veil', 'Widow''s Veil', 'material', 11, 3, 'mycology', 'mushroom_poison', 10),
  ('myco_returns_desk_morel', 'Returns-Desk Morel', 'material', 110, 3, 'mycology', 'mushroom_rare', 10),
  ('myco_ashcap_crust', 'Ashcap Crust', 'material', 1, 4, 'mycology', 'mushroom_dud', 10),
  ('myco_ember_chanterelle', 'Ember Chanterelle', 'material', 27, 4, 'mycology', 'mushroom_food', 10),
  ('myco_smoulder_stinkhorn', 'Smoulder Stinkhorn', 'material', 45, 4, 'mycology', 'mushroom_reagent', 10),
  ('myco_cinder_angel', 'Cinder Angel', 'material', 18, 4, 'mycology', 'mushroom_poison', 10),
  ('myco_phoenix_truffle', 'Phoenix Truffle', 'material', 180, 4, 'mycology', 'mushroom_rare', 10),
  ('myco_frostbitten_fluff', 'Frostbitten Fluff', 'material', 1, 5, 'mycology', 'mushroom_dud', 10),
  ('myco_snowcap_enoki', 'Snowcap Enoki', 'material', 42, 5, 'mycology', 'mushroom_food', 10),
  ('myco_lantern_gill', 'Lantern Gill', 'material', 70, 5, 'mycology', 'mushroom_reagent', 10),
  ('myco_frost_deathcap', 'Frost Deathcap', 'material', 28, 5, 'mycology', 'mushroom_poison', 10),
  ('myco_last_aisle_morel', 'Last-Aisle Morel', 'material', 280, 5, 'mycology', 'mushroom_rare', 10)

on conflict (id) do update set name = excluded.name, kind = excluded.kind, fair = excluded.fair, tier = excluded.tier,
  source = excluded.source, use = excluded.use, max_qty = excluded.max_qty;

insert into aotd.config (key, value) values
  ('myco_weights', '{"dud": 30, "food": 30, "reagent": 20, "poison": 14, "rare": 6}'::jsonb),   -- js/items.js MYCO_CLASSES w
  ('myco_rare_extra', '25'::jsonb),                                                            -- MYCO_CLASSES.rare.extra
  ('myco_pick_secs', '4'::jsonb)                                                               -- js/net.js RULES.mycoPickSecs
on conflict (key) do update set value = excluded.value;

-- The secret: what each unidentified mushroom really is. RLS on and no policy, no grants: no player reads it.
create table if not exists aotd.mushroom_secrets (
  item_id    bigint primary key references aotd.items (id) on delete cascade,
  def_id     text not null references aotd.item_defs (id),
  picked_at  timestamptz not null default now()
);
-- When each character last picked (one pick per myco_pick_secs).
create table if not exists aotd.mycology_picks (
  character_id  uuid primary key references aotd.characters (id) on delete cascade,
  picked_at     timestamptz not null
);
alter table aotd.mushroom_secrets enable row level security;
alter table aotd.mycology_picks enable row level security;
revoke all on aotd.mushroom_secrets, aotd.mycology_picks from public, anon, authenticated;

-- ---- 5. only pick_mushroom and identify_mushroom make mushrooms --------------------------------------------
create or replace function aotd.mushroom_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.def_id is not null
     and (tg_op = 'INSERT' or new.def_id is distinct from old.def_id or new.qty > old.qty)
     and coalesce(current_setting('aotd.mycology', true), '') <> 'on'
     and exists (select 1 from aotd.item_defs d where d.id = new.def_id and d.source in ('forage', 'mycology')) then
    raise exception 'mushrooms are picked (and identified), not looted or made' using errcode = 'PT403';
  end if;
  return new;
end;
$$;
drop trigger if exists items_mushroom_guard on aotd.items;
create trigger items_mushroom_guard before insert or update of def_id, qty on aotd.items
  for each row execute function aotd.mushroom_guard();

-- js/items.js identifySkill: the tier's gathering skill, more for a rare find.
create or replace function aotd.identify_skill(p_def text) returns int
language sql stable security definer set search_path = '' as $$
  select (greatest(coalesce(d.tier, 1), 1) - 1) * 60 + case when d.use = 'mushroom_rare' then aotd.cfg('myco_rare_extra')::int else 0 end
    from aotd.item_defs d where d.id = p_def
$$;

-- js/items.js rollMushroomKind: a class by weight, then that class's kind in the tier.
create or replace function aotd.roll_mushroom(p_tier int) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_w jsonb := (select value from aotd.config where key = 'myco_weights');
  v_roll float8; v_cls text; v_n float8; v_def text;
begin
  v_roll := random() * (select sum(value::float8) from jsonb_each_text(v_w));
  for v_cls, v_n in select key, value::float8 from jsonb_each_text(v_w)
                     order by array_position(array['dud', 'food', 'reagent', 'poison', 'rare'], key) loop
    v_roll := v_roll - v_n;
    exit when v_roll < 0;
  end loop;
  select id into v_def from aotd.item_defs where source = 'mycology' and tier = p_tier and use = 'mushroom_' || v_cls;
  return v_def;
end;
$$;

-- ---- 2. anyone picks ---------------------------------------------------------------------------------------
create or replace function aotd.pick_mushroom(p_character uuid, p_tier int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_tier int; v_last timestamptz; v_def text; v_slot smallint; v_i aotd.items;
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  select picked_at into v_last from aotd.mycology_picks where character_id = v_c.id for update;
  if v_last is not null and now() - v_last < make_interval(secs => aotd.cfg('myco_pick_secs')::float8) then
    raise exception 'you are picking too fast' using errcode = 'PT429';
  end if;
  -- the zone's tier, never more than one above the character's (claim_loot's rule for gathered tiers)
  v_tier := least(greatest(coalesce(p_tier, 1), 1), aotd.tier_of(v_c.level) + 1, 5);
  v_slot := aotd.free_bag_slot(v_c.id);
  if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
  v_def := aotd.roll_mushroom(v_tier);
  perform set_config('aotd.mycology', 'on', true);
  insert into aotd.items (kind, def_id, name, rarity, qty, owner_id, container, slot, looted_by)
  values ('material', 'unidentified_mushroom', 'Unidentified Mushroom', 'common', 1, v_c.id, 'bag', v_slot, v_c.id)
  returning * into v_i;
  insert into aotd.mushroom_secrets (item_id, def_id) values (v_i.id, v_def);
  perform set_config('aotd.mycology', '', true);
  insert into aotd.mycology_picks (character_id, picked_at) values (v_c.id, now())
  on conflict (character_id) do update set picked_at = excluded.picked_at;
  return jsonb_build_object('item', aotd.item_json(v_i));
end;
$$;

-- ---- 3. a mycologist identifies -----------------------------------------------------------------------------
create or replace function aotd.identify_mushroom(p_character uuid, p_item bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_s int := aotd.skill_of(v_c.id, 'mycology');
  v_i aotd.items; v_into aotd.items; v_out aotd.items; v_def text; v_req int; v_d aotd.item_defs;
begin
  if v_s is null then raise exception 'learn mycology first' using errcode = 'PT409'; end if;
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag' for update;
  if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
  select def_id into v_def from aotd.mushroom_secrets where item_id = v_i.id;
  if v_def is null or v_i.def_id <> 'unidentified_mushroom' then
    raise exception 'that is not an unidentified mushroom' using errcode = 'PT409';
  end if;
  v_req := aotd.identify_skill(v_def);
  if v_s < v_req then raise exception 'beyond your knowledge (needs mycology %)', v_req using errcode = 'PT409'; end if;
  select * into v_d from aotd.item_defs where id = v_def;
  perform set_config('aotd.mycology', 'on', true);
  delete from aotd.mushroom_secrets where item_id = v_i.id;
  select * into v_into from aotd.items
   where owner_id = v_c.id and container = 'bag' and def_id = v_def and qty < v_d.max_qty and id <> v_i.id
     and looted_by is not distinct from v_i.looted_by
   order by slot limit 1 for update;
  if v_into.id is not null then
    update aotd.items set qty = qty + 1 where id = v_into.id returning * into v_out;
    delete from aotd.items where id = v_i.id;
  else
    update aotd.items set def_id = v_def, name = v_d.name where id = v_i.id returning * into v_out;
  end if;
  perform set_config('aotd.mycology', '', true);
  perform aotd.gather_skill_up(v_c.id, 'mycology', v_req);
  return jsonb_build_object('item', aotd.item_json(v_out), 'def', v_def, 'merged', v_into.id is not null,
                            'skill', aotd.skill_of(v_c.id, 'mycology'), 'req', v_req);
end;
$$;

-- ---- 4. a mycologist's eye on a shelf (or in their own bag or bank) ------------------------------------------
create or replace function aotd.inspect_mushroom(p_character uuid, p_item bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_s int := aotd.skill_of(v_c.id, 'mycology');
  v_i aotd.items; v_def text; v_req int; v_d aotd.item_defs;
begin
  if v_s is null then raise exception 'learn mycology first' using errcode = 'PT409'; end if;
  select i.* into v_i from aotd.items i
   where i.id = p_item
     and ((i.owner_id = v_c.id and i.container in ('bag', 'bank'))
       or (i.container = 'shelf' and exists (select 1 from aotd.listings l join aotd.houses h on h.id = l.house_id
                                               where l.item_id = i.id and h.server_id = v_c.server_id)));
  if v_i.id is null then raise exception 'you cannot see that item' using errcode = 'PT404'; end if;
  select def_id into v_def from aotd.mushroom_secrets where item_id = v_i.id;
  if v_def is null or v_i.def_id <> 'unidentified_mushroom' then
    raise exception 'that is not an unidentified mushroom' using errcode = 'PT409';
  end if;
  v_req := aotd.identify_skill(v_def);
  if v_s < v_req then return jsonb_build_object('known', false, 'req', v_req); end if;
  select * into v_d from aotd.item_defs where id = v_def;
  return jsonb_build_object('known', true, 'def', v_d.id, 'name', v_d.name, 'fair', v_d.fair, 'req', v_req, 'use', v_d.use);
end;
$$;

-- ---- grants: players call the four RPCs, nothing else here ---------------------------------------------------
revoke all on function aotd.mushroom_guard(), aotd.identify_skill(text), aotd.roll_mushroom(int),
  aotd.learn_profession(uuid, text), aotd.pick_mushroom(uuid, int), aotd.identify_mushroom(uuid, bigint),
  aotd.inspect_mushroom(uuid, bigint) from public, anon, authenticated;
grant execute on function aotd.mushroom_guard(), aotd.identify_skill(text), aotd.roll_mushroom(int),
  aotd.learn_profession(uuid, text), aotd.pick_mushroom(uuid, int), aotd.identify_mushroom(uuid, bigint),
  aotd.inspect_mushroom(uuid, bigint) to service_role;
grant execute on function
  aotd.learn_profession(uuid, text),
  aotd.pick_mushroom(uuid, int),
  aotd.identify_mushroom(uuid, bigint),
  aotd.inspect_mushroom(uuid, bigint)
to authenticated;
