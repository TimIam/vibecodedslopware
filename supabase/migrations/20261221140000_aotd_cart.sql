-- Aisle of the Damned: the Cart Golem's basket (js/cart.js). The Wrangler's golem is extra bag space while it
-- is out; when it dies everything in it falls on the ground, which online is a corpse anyone may loot.
--
-- The server does not see pets (combat against monsters runs on the client), so it does not know whether the
-- golem is out. What it keeps:
--   * a new item container 'cart', slots 0..cart_slots-1, for characters whose class has the cart (the Wrangler:
--     8). Items get there and back only through move_item (bag/bank <-> cart). Nothing else reads the cart:
--     crafting, selling, listing and equipping take from the bag (and bank) as before. A PvP kill
--     (report_kill) takes the bag only; the cart stays with its owner.
--   * spill_cart: the client says the golem died; every cart item moves into a new corpse at the character's
--     last known position, open to everyone at once (no killer window, killer_id null), 15 minutes like any
--     corpse. loot_corpse (unchanged) takes from it, the owner included.
--   * a spilled cart is not a PvP defeat: the corpse trigger lets spill_cart's own insert through.
-- Safe to run again: create or replace, and the constraint swap checks what is there first.

-- ---- the container ------------------------------------------------------------------------------------------
do $$
declare v_name text;
begin
  -- the column's own check (container in (...)) has no name of its own: found by what it says
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'aotd.items'::regclass and conname = 'items_container_kind') then
    for v_name in select conname from pg_catalog.pg_constraint
                   where conrelid = 'aotd.items'::regclass and contype = 'c'
                     and pg_catalog.pg_get_constraintdef(oid) like '%''corpse''%'
                     and pg_catalog.pg_get_constraintdef(oid) not like '%slot%' loop
      execute format('alter table aotd.items drop constraint %I', v_name);
    end loop;
    alter table aotd.items add constraint items_container_kind
      check (container in ('bag', 'bank', 'equip', 'shelf', 'corpse', 'cart'));
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'aotd.items'::regclass and conname = 'items_container_slot'
                   and pg_catalog.pg_get_constraintdef(oid) like '%cart%') then
    alter table aotd.items drop constraint if exists items_container_slot;
    alter table aotd.items add constraint items_container_slot check (
         (container = 'bag'    and slot >= 0 and slot <= 26 and corpse_id is null)
      or (container = 'bank'   and slot >= 0 and slot <= 79 and corpse_id is null)
      or (container = 'cart'   and slot >= 0 and slot <= 15 and corpse_id is null)
      or (container in ('equip', 'shelf') and slot is null and corpse_id is null)
      or (container = 'corpse' and slot is null and corpse_id is not null));
  end if;
end;
$$;

-- js/cart.js CART_SLOTS and CART_CLASSES: how many cart slots a character has (0: no cart).
create or replace function aotd.cart_slots(p_character uuid) returns int
language sql stable security definer set search_path = '' as $$
  select case when c.class = 'wrangler' then 8 else 0 end from aotd.characters c where c.id = p_character
$$;

-- ---- move_item: bag, bank and cart ------------------------------------------------------------------------------
create or replace function aotd.move_item(p_character uuid, p_from text, p_from_slot int, p_to text, p_to_slot int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_a aotd.items; v_b aotd.items;
begin
  if p_from not in ('bag', 'bank', 'cart') or p_to not in ('bag', 'bank', 'cart') then
    raise exception 'items move between bag, bank and cart (use equip_item for gear)' using errcode = 'PT400';
  end if;
  if (p_to = 'bag' and p_to_slot not between 0 and aotd.bag_slots(v_c.id) - 1) or (p_to = 'bank' and p_to_slot not between 0 and 79)
     or (p_to = 'cart' and p_to_slot not between 0 and aotd.cart_slots(v_c.id) - 1) then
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

-- ---- spill_cart: the golem died ---------------------------------------------------------------------------------
-- Returns the new corpse (corpse_json), or null when the cart was empty. At most one spill a second.
create or replace function aotd.spill_cart(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_corpse aotd.corpses;
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  if not exists (select 1 from aotd.items where owner_id = v_c.id and container = 'cart') then return null; end if;
  if exists (select 1 from aotd.corpses where victim_id = v_c.id and killer_id is null and created_at > now() - interval '1 second') then
    raise exception 'slow down' using errcode = 'PT429';
  end if;
  perform set_config('aotd.cart_spill', 'on', true);       -- the corpse trigger lets this one through (no defeat to confirm)
  insert into aotd.corpses (server_id, victim_id, killer_id, pos_x, pos_y, pos_z, zone, killer_only_until)
  values (v_c.server_id, v_c.id, null, v_c.pos_x, v_c.pos_y, v_c.pos_z, coalesce(v_c.zone, ''), now()) returning * into v_corpse;
  perform set_config('aotd.cart_spill', '', true);
  update aotd.items set container = 'corpse', slot = null, corpse_id = v_corpse.id where owner_id = v_c.id and container = 'cart';
  return aotd.corpse_json(v_corpse.id);
end;
$$;

-- A corpse needs both players to agree on a defeat (20261220222829_aotd_defeat_confirmation.sql). A spilled cart is
-- nobody's defeat: spill_cart sets aotd.cart_spill for its own insert, with no killer. Everything else as before.
create or replace function aotd.consume_defeat_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.killer_id is null and coalesce(current_setting('aotd.cart_spill', true), '') = 'on' then return new; end if;
  delete from aotd.defeat_confirmations
   where victim_id = new.victim_id and killer_id = new.killer_id
     and zone = new.zone and expires_at > now();
  if not found then
    raise exception 'defeat not confirmed' using errcode = 'PT403';
  end if;
  return new;
end;
$$;

-- ---- load_character: the cart comes back with the bag ------------------------------------------------------------
-- As 20261221090000_aotd_massive_world.sql, with 'cart' in the item containers.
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
                from aotd.items i where i.owner_id = v_c.id and i.container in ('bag', 'bank', 'equip', 'cart')),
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
    'house', case when v_h.property_id is not null then aotd.house_json(v_h.id, true) end,
    'closed_store', case when v_h.id is not null and v_h.property_id is null then aotd.house_json(v_h.id, true)
      || jsonb_build_object('property_id', v_h.closed_property, 'reason', v_h.closed_reason, 'at', v_h.closed_at,
                            'message', v_h.closed_message) end,
    'starter_stall', (select jsonb_build_object('property_id', sc.prop_id, 'claimed_at', sc.claimed_at)
                        from aotd.starter_claims sc where sc.character_id = v_c.id),
    'property', (select aotd.prop_json(p) from aotd.properties p where p.occupant_id = v_c.id),
    'properties', (select coalesce(jsonb_agg(aotd.prop_json(p) order by p.prop_id), '[]'::jsonb)
                     from aotd.properties p where p.owner_id = v_c.id));
end;
$$;

-- ---- grants: players call spill_cart; move_item and load_character keep the grants they had ---------------------
revoke all on function aotd.cart_slots(uuid), aotd.spill_cart(uuid) from public, anon, authenticated;
grant execute on function aotd.cart_slots(uuid), aotd.spill_cart(uuid) to service_role;
grant execute on function aotd.spill_cart(uuid) to authenticated;
