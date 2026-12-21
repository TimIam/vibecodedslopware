-- Aisle of the Damned: a home of your own (js/home.js). Tim, 2026-12-21: "every player should have their own starting
-- spot on the map. one of the cheapest houses in the village that you spawn in, maybe even smaller. like a studio
-- apartment. only room for 8 shelves max. and you live in the upstairs part. the living situation should have a chest
-- for your items. like a bank in WOW".
--
-- 1. Every character has a studio flat in their race's capital: one aotd.city_plots row per character (tier 'studio',
--    prop_id 'home<k>_<character id without dashes>', aotd.home_id; k numbers the capitals as js/world.js RACES) and
--    its aotd.properties row on the character's server, owned by them. It is a real property, so the store system runs
--    in it unchanged, with these rules:
--      - an 8 x 8 floor (the cheapest stall's is 10 x 9) and at most 8 fixtures (place_fixture; a store moving in keeps
--        its till and oldest fixtures, the rest come down like any that do not fit: stock to the bag, the bank when
--        full, full cost back: aotd.studio_trim, called by open_store);
--      - never sold, listed, let, given notice or taxed (prop_begin refuses a studio for those RPCs; settle_property
--        only moves its clock); set_property_mode takes 'owner' (move the store in) and 'empty' only;
--      - a studio is listed (list_properties) only to its own character, and never seeded onto another server.
--    Every studio's door is the Studio Flats door on its capital's plaza, by the plaza's store sign: door_x/door_z
--    3.2, -19.6, and the entrance a client names for the room is that sign's own room gate ('stall'), so no terrain or
--    door row changes.
-- 2. aotd.grant_home (idempotent) makes it: for every character there is now (the backfill at the end of this file)
--    and on request (claim_home, the RPC, safe to call again), which the client calls whenever load_character comes
--    back without a 'home' (so a new character has it from its first load). create_character is unchanged: a
--    character is born homeless for an instant, as the store contract always said, and claims the studio at once.
--    A character with no store at all gets their store opened in it (one shelf and the till, as any new store); one
--    whose store is open elsewhere, or packed up, gets it empty, theirs to move into ("Move my store here").
-- 3. claim_starter_stall: a store that is in the character's own studio moves to Auntie Brindle's stall (the studio
--    stands empty); any other store still refuses.
-- 4. The bank chest upstairs is the 'bank' item container: move_item takes the bank only at home (aotd.at_home: the
--    character's last known position, the PvP server's validated one or the PvE heartbeat's, within 12 m of the Studio
--    Flats door in the home capital's zone), and puts things only into its first 28 slots (js/home.js HOME.bankSlots;
--    the 80-slot container stays as it was, so overflow the server put in slots 28-79 can still be taken out).
--    load_character also returns 'home' (the studio's prop).
-- Safe to run again: create or replace, the constraint swapped by name, the grants idempotent.

-- ---- the studio tier ----------------------------------------------------------------------------------------
alter table aotd.city_plots drop constraint if exists city_plots_tier_check;
alter table aotd.city_plots add constraint city_plots_tier_check
  check (tier in ('stall','small','medium','large','grand','studio'));

-- ---- a character's studio: its id, its door, the rule for the chest -------------------------------------------
-- js/home.js studioId: 'home' + the capital's number (hearthfolk 0, mosskin 1, brassborn 2, tuskling 3, glimmerfae 4)
-- + '_' + the character id without dashes.
create or replace function aotd.home_id(p_character uuid) returns text
language sql stable security definer set search_path = '' as $$
  select 'home' || k || '_' || replace(c.id::text, '-', '')
    from aotd.characters c,
         lateral (select case c.race when 'hearthfolk' then 0 when 'mosskin' then 1 when 'brassborn' then 2
                                     when 'tuskling' then 3 when 'glimmerfae' then 4 end as k) r
   where c.id = p_character and r.k is not null
$$;

-- At home: last seen within 12 m of the Studio Flats door (3.2, -19.6) in the home capital's zone. A PvP server
-- knows where a character is (aotd.field_motion, which stays at the door while they are inside); a PvE server
-- trusts the heartbeat, as it does for everything else about position.
create or replace function aotd.at_home(p_c aotd.characters) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select w.zone = aotd.race_zone(p_c.race) and (w.x - 3.2)^2 + (w.z + 19.6)^2 <= 144
      from aotd.servers s
      left join aotd.field_motion m on m.id = p_c.id
      cross join lateral (select case when s.ruleset = 'pvp' and m.id is not null then m.zone else p_c.zone end as zone,
                                 case when s.ruleset = 'pvp' and m.id is not null then m.x else p_c.pos_x end as x,
                                 case when s.ruleset = 'pvp' and m.id is not null then m.z else p_c.pos_z end as z) w
     where s.id = p_c.server_id), false)
$$;

-- A store in a studio keeps 8 fixtures: its till first, then its oldest. The rest come down as fixtures that do not
-- fit do (open_store): stock to the bag (the bank when full), full cost refunded. js/net.js trimStudio offline.
create or replace function aotd.studio_trim(p_house bigint) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses; v_f record; v_l aotd.listings; v_slot smallint; v_where text; v_refund bigint := 0;
begin
  select * into v_h from aotd.houses where id = p_house;
  if v_h.id is null or v_h.property_id is null
     or not exists (select from aotd.city_plots where prop_id = v_h.property_id and tier = 'studio') then
    return;
  end if;
  for v_f in
    select f.id, k.cost from aotd.fixtures f join aotd.fixture_kinds k on k.id = f.kind
     where f.house_id = p_house
       and f.id not in (select f2.id from aotd.fixtures f2 where f2.house_id = p_house
                         order by (f2.kind = 'checkout') desc, f2.id limit 8)
     order by f.id
  loop
    for v_l in select * from aotd.listings where fixture_id = v_f.id order by id loop
      v_where := 'bag'; v_slot := aotd.free_bag_slot(v_h.character_id);
      if v_slot is null then v_where := 'bank'; v_slot := aotd.free_bank_slot(v_h.character_id); end if;
      if v_slot is null then
        raise exception 'your bag and bank are too full to take down the fixtures that do not fit' using errcode = 'PT409';
      end if;
      delete from aotd.listings where id = v_l.id;
      update aotd.items set container = v_where, slot = v_slot where id = v_l.item_id;
    end loop;
    delete from aotd.fixtures where id = v_f.id;
    v_refund := v_refund + v_f.cost;
  end loop;
  if v_refund > 0 then
    update aotd.characters set gold = least(gold + v_refund, 1000000000000) where id = v_h.character_id;
  end if;
end;
$$;

-- ---- the grant ----------------------------------------------------------------------------------------------
-- Makes a character's studio once (later calls change nothing). Returns { granted, property_id }, or null for a
-- character with no capital (an unknown race).
create or replace function aotd.grant_home(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters; v_id text; v_city text;
begin
  select * into v_c from aotd.characters where id = p_character;
  v_id := aotd.home_id(p_character);
  if v_c.id is null or v_id is null then return null; end if;
  v_city := case v_c.race when 'hearthfolk' then 'crumbton' when 'mosskin' then 'mulch_halls' when 'brassborn' then 'gearhold'
                          when 'tuskling' then 'snoutfall' else 'wickhaven' end;
  insert into aotd.city_plots (prop_id, city, zone, name, district, tier, price, rent_day, grid_w, grid_h, x, z, door_x, door_z)
  values (v_id, v_city, aotd.race_zone(v_c.race), 'Studio flat', 'flats', 'studio', 1, 1, 8, 8, 3.2, -19.6, 3.2, -19.6)
  on conflict (prop_id) do nothing;
  insert into aotd.properties (server_id, prop_id, owner_id, mode, bought_at)
  values (v_c.server_id, v_id, v_c.id, 'empty', now())
  on conflict (server_id, prop_id) do nothing;
  if not found then return jsonb_build_object('granted', false, 'property_id', v_id); end if;
  -- a character with no store at all opens it here (one shelf and the till); a store that is open or packed up
  -- somewhere stays where it is until its owner moves it
  if not exists (select from aotd.properties where occupant_id = v_c.id)
     and not exists (select from aotd.houses where character_id = v_c.id) then
    perform aotd.lock_owners(array[v_c.id]);
    perform aotd.open_store(v_c.id, v_c.server_id, v_id);
    update aotd.properties set occupant_id = v_c.id, mode = 'owner', tenant_since = now()
     where server_id = v_c.server_id and prop_id = v_id;
  end if;
  return jsonb_build_object('granted', true, 'property_id', v_id);
end;
$$;

-- The RPC: your studio (made now if it was not there yet), as prop_result plus { granted, home }. The client asks
-- for it whenever load_character has no home (a new character, or one made before this migration on another path).
create or replace function aotd.claim_home(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  r jsonb; v_id text;
begin
  r := aotd.grant_home(v_c.id);
  if r is null then raise exception 'your race has no capital to live in' using errcode = 'PT409'; end if;
  v_id := r ->> 'property_id';
  return aotd.prop_result(v_c.id, v_c.server_id, v_id) || jsonb_build_object('granted', (r ->> 'granted')::boolean,
    'home', (select aotd.prop_json(p) from aotd.properties p where p.server_id = v_c.server_id and p.prop_id = v_id));
end;
$$;



-- ---- the studio is never sold, let or taxed ----------------------------------------------------------------------

create or replace function aotd.settle_property(p_server bigint, p_prop text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  p aotd.properties; k aotd.city_plots;
  v_day float8 := aotd.prop_rule('property_day');
  v_mult float8 := aotd.prop_rule('day_mult');
  v_notice interval := make_interval(secs => aotd.prop_rule('property_day') * aotd.prop_rule('notice_days'));
  v_days int; v_n int; t_i timestamptz;
  v_owner uuid; v_tenant uuid; v_tenant0 uuid; og bigint; tg bigint;
  v_rent bigint; v_tax bigint; v_npc bigint;
  r_rent bigint := 0; r_income bigint := 0; r_npc bigint := 0; r_tax bigint := 0;
  v_evicted uuid; v_reposs boolean := false; v_why text;
begin
  select * into p from aotd.properties where server_id = p_server and prop_id = p_prop for update;
  if p.prop_id is null then return null; end if;
  -- a studio flat costs nothing and nobody else is ever in it: its clock just moves
  if exists (select from aotd.city_plots where prop_id = p_prop and tier = 'studio') then
    update aotd.properties set settled_at = now(), tax_unpaid = 0, unpaid_days = 0 where server_id = p_server and prop_id = p_prop;
    return jsonb_build_object('id', p_prop, 'days', 0);
  end if;
  v_days := floor(extract(epoch from now() - p.settled_at) / v_day)::int;
  if v_days <= 0 then return jsonb_build_object('id', p_prop, 'days', 0); end if;
  select * into strict k from aotd.city_plots where prop_id = p_prop;
  v_owner := p.owner_id;
  v_tenant := case when p.occupant_id is distinct from p.owner_id then p.occupant_id end;
  v_tenant0 := v_tenant;
  perform aotd.lock_owners(array[v_owner, p.occupant_id]);
  select gold into og from aotd.characters where id = v_owner;
  select gold into tg from aotd.characters where id = v_tenant;
  v_n := least(v_days, aotd.prop_rule('max_catchup')::int);
  -- Per real day: three times the per-shop-day amounts (rent, tax, the NPC's rent).
  v_rent := (case when p.mode = 'player_rent' then p.asking_rent else k.rent_day end) * v_mult::bigint;
  v_tax := greatest(1, aotd.jround(k.price * aotd.prop_rule('tax') * v_mult));
  v_npc := aotd.jround(k.rent_day * aotd.prop_rule('npc_share') * v_mult);
  for i in 1..v_n loop
    t_i := p.settled_at + make_interval(secs => v_day * i);
    if v_tenant is not null then
      if p.notice_at is not null and p.notice_at + v_notice <= t_i then
        v_evicted := v_tenant; v_tenant := null; v_why := 'notice';
      elsif p.rent_credit > 0 then
        p.rent_credit := p.rent_credit - 1;
      elsif tg >= v_rent then
        tg := tg - v_rent; r_rent := r_rent + v_rent; p.unpaid_days := 0;
        if v_owner is not null then og := least(og + v_rent, 1000000000000); r_income := r_income + v_rent; end if;
      else
        p.unpaid_days := p.unpaid_days + 1;
        if p.unpaid_days >= aotd.prop_rule('evict_after') then v_evicted := v_tenant; v_tenant := null; v_why := 'evicted'; end if;
      end if;
    end if;
    if v_owner is not null and p.mode = 'npc' then
      og := least(og + v_npc, 1000000000000); r_npc := r_npc + v_npc;
    end if;
    if v_owner is not null then
      if og >= v_tax then
        og := og - v_tax; r_tax := r_tax + v_tax; p.tax_unpaid := 0;
      else
        p.tax_unpaid := p.tax_unpaid + 1;
        if p.tax_unpaid >= aotd.prop_rule('repossess_after') then v_reposs := true; exit; end if;
      end if;
    end if;
  end loop;
  if v_owner is not null then update aotd.characters set gold = og where id = v_owner; end if;
  if v_tenant0 is not null then update aotd.characters set gold = tg where id = v_tenant0; end if;
  if v_evicted is not null then
    perform aotd.close_store(v_evicted, v_why);
    p.occupant_id := null; p.tenant_since := null; p.unpaid_days := 0; p.rent_credit := 0; p.notice_at := null;
  end if;
  if v_reposs then
    if p.occupant_id is not null and p.occupant_id = v_owner then
      perform aotd.close_store(v_owner, 'repossessed'); p.occupant_id := null; p.tenant_since := null;
    end if;
    p.mode := 'city'; p.owner_id := null; p.npc_name := null; p.asking_price := null; p.asking_rent := null;
    p.tax_unpaid := 0; p.unpaid_days := 0; p.notice_at := null; p.bought_at := null;
  end if;
  update aotd.properties set owner_id = p.owner_id, occupant_id = p.occupant_id, mode = p.mode, npc_name = p.npc_name,
         asking_price = p.asking_price, asking_rent = p.asking_rent, tenant_since = p.tenant_since,
         rent_credit = p.rent_credit, unpaid_days = p.unpaid_days, tax_unpaid = p.tax_unpaid, notice_at = p.notice_at,
         bought_at = p.bought_at, settled_at = p.settled_at + make_interval(secs => v_day * v_days)
   where server_id = p_server and prop_id = p_prop;
  return jsonb_build_object('id', p_prop, 'days', v_days, 'owner', v_owner, 'tenant', v_tenant0,
    'rent_paid', r_rent, 'rent_income', r_income, 'npc_income', r_npc, 'tax', r_tax,
    'evicted', v_evicted, 'repossessed', v_reposs);
end;
$$;

create or replace function aotd.seed_properties(p_server bigint) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  insert into aotd.properties (server_id, prop_id) select p_server, k.prop_id from aotd.city_plots k
   where k.tier <> 'studio'                       -- a studio flat is its own character's, on its own server
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function aotd.list_properties(p_server bigint, p_city text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not aotd.on_server(p_server) then raise exception 'join that server first' using errcode = 'PT403'; end if;
  return jsonb_build_object('server_id', p_server, 'city', p_city,
    'rules', (select value from aotd.config where key = 'property'),
    'properties', (select coalesce(jsonb_agg(aotd.prop_json(p) order by p.prop_id), '[]'::jsonb)
                     from aotd.properties p join aotd.city_plots k on k.prop_id = p.prop_id
                    where p.server_id = p_server and (p_city is null or k.city = p_city)
                      and (k.tier <> 'studio' or p.owner_id in (select c.id from aotd.characters c where c.user_id = auth.uid()))));
end;
$$;

create or replace function aotd.prop_begin(p_c aotd.characters, p_prop text, p_home boolean) returns aotd.properties
language plpgsql volatile security definer set search_path = '' as $$
declare v_old text; v_p aotd.properties;
begin
  select prop_id into v_old from aotd.properties where occupant_id = p_c.id;
  perform aotd.lock_props(p_c.server_id, array[p_prop, v_old]);
  if p_prop is null or not exists (select from aotd.properties where server_id = p_c.server_id and prop_id = p_prop) then
    raise exception 'no such building' using errcode = 'PT404';
  end if;
  if not p_home and exists (select from aotd.city_plots where prop_id = p_prop and tier = 'studio') then
    raise exception 'your studio flat is yours for good: it is not for sale or to let' using errcode = 'PT409';
  end if;
  perform aotd.lock_owners(array(select unnest(array[owner_id, occupant_id]) from aotd.properties
                                  where server_id = p_c.server_id and prop_id in (p_prop, v_old)) || p_c.id);
  perform aotd.settle_property(p_c.server_id, p_prop);
  if v_old is not null and v_old <> p_prop then perform aotd.settle_property(p_c.server_id, v_old); end if;
  select * into v_p from aotd.properties where server_id = p_c.server_id and prop_id = p_prop;
  return v_p;
end;
$$;

create or replace function aotd.prop_begin(p_c aotd.characters, p_prop text) returns aotd.properties
language sql volatile security definer set search_path = '' as $$
  select aotd.prop_begin(p_c, p_prop, false)
$$;

create or replace function aotd.leave_property(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_old text;
begin
  select prop_id into v_old from aotd.properties where occupant_id = v_c.id;
  if v_old is null then raise exception 'you have no store to leave' using errcode = 'PT404'; end if;
  perform aotd.prop_begin(v_c, v_old, true);          -- leaving the studio flat is allowed (it stands empty)
  perform aotd.vacate_property(v_c.server_id, v_old);
  return aotd.prop_result(v_c.id, v_c.server_id, v_old);
end;
$$;

create or replace function aotd.set_property_mode(p_character uuid, p_property text, p_mode text, p_rent bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_p aotd.properties; v_old text; v_tenant uuid; v_home boolean;
begin
  if p_mode is null or p_mode not in ('empty','npc','player_rent','owner') then
    raise exception 'unknown mode' using errcode = 'PT400';
  end if;
  if p_mode = 'player_rent' and (p_rent is null or p_rent < 1 or p_rent > 1000000000) then
    raise exception 'rent must be 1 to 1,000,000,000' using errcode = 'PT400';
  end if;
  v_home := exists (select from aotd.city_plots where prop_id = p_property and tier = 'studio');
  if v_home and p_mode not in ('owner','empty') then
    raise exception 'your studio flat is yours for good: it is not for sale or to let' using errcode = 'PT409';
  end if;
  select prop_id into v_old from aotd.properties where occupant_id = v_c.id;
  v_p := aotd.prop_begin(v_c, p_property, v_home);
  if v_p.owner_id is distinct from v_c.id then raise exception 'you do not own that building' using errcode = 'PT403'; end if;
  v_tenant := case when v_p.occupant_id is not null and v_p.occupant_id <> v_c.id then v_p.occupant_id end;
  if p_mode = 'owner' then
    if v_tenant is not null then raise exception 'give your tenant notice first' using errcode = 'PT409'; end if;
    if v_p.occupant_id is null then
      if v_old is not null and v_old <> p_property then perform aotd.vacate_property(v_c.server_id, v_old); end if;
      perform aotd.open_store(v_c.id, v_c.server_id, p_property);
    end if;
    update aotd.properties set mode = 'owner', occupant_id = v_c.id, npc_name = null, asking_rent = null
     where server_id = v_c.server_id and prop_id = p_property;
  else
    if v_p.occupant_id = v_c.id then raise exception 'move your store out first' using errcode = 'PT409'; end if;
    if v_tenant is not null and not (p_mode = 'player_rent' and p_rent = v_p.asking_rent) then
      raise exception 'give your tenant notice first' using errcode = 'PT409';
    end if;
    update aotd.properties set mode = p_mode,
           npc_name = case when p_mode = 'npc' then aotd.npc_tenant_name(p_property) end,
           asking_rent = case when p_mode = 'player_rent' then p_rent end
     where server_id = v_c.server_id and prop_id = p_property;
  end if;
  return aotd.prop_result(v_c.id, v_c.server_id, p_property);
end;
$$;



-- ---- a store opens in the studio: one shelf and the till; it keeps 8 fixtures ------------------------------------

create or replace function aotd.claim_starter_stall(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_prop text; v_p aotd.properties; v_old text;
begin
  if exists (select from aotd.starter_claims where character_id = v_c.id) then
    raise exception 'Auntie Brindle has already given you a stall' using errcode = 'PT409';
  end if;
  -- a store in the character's own studio flat moves to the stall (the flat stands empty, theirs to move back to)
  if exists (select from aotd.properties p join aotd.city_plots k on k.prop_id = p.prop_id
              where p.occupant_id = v_c.id and k.tier <> 'studio') then
    raise exception 'you already have a store' using errcode = 'PT409';
  end if;
  if not exists (select from aotd.quest_progress where character_id = v_c.id and quest_id = 'main_a1_root_cellar') then
    raise exception 'talk to Auntie Brindle first' using errcode = 'PT403';
  end if;
  -- The claim row is the once-only guard: a second concurrent claim waits here, then fails.
  insert into aotd.starter_claims (character_id, server_id, prop_id) values (v_c.id, v_c.server_id, '')
  on conflict (character_id) do nothing;
  if not found then raise exception 'Auntie Brindle has already given you a stall' using errcode = 'PT409'; end if;
  select p.prop_id into v_prop from aotd.properties p join aotd.city_plots k on k.prop_id = p.prop_id
   where p.server_id = v_c.server_id and k.city = 'brindlemarket' and k.tier = 'stall' and k.district = 'market'
     and p.mode = 'city' and p.owner_id is null and p.occupant_id is null
   order by k.price, p.prop_id limit 1 for update of p skip locked;
  if v_prop is null then raise exception 'no market stall is free' using errcode = 'PT409'; end if;
  v_p := aotd.prop_begin(v_c, v_prop);     -- locked above, so it is still vacant
  select prop_id into v_old from aotd.properties where occupant_id = v_c.id;
  if v_old is not null then perform aotd.vacate_property(v_c.server_id, v_old); end if;
  perform aotd.open_store(v_c.id, v_c.server_id, v_prop);
  update aotd.properties set occupant_id = v_c.id, tenant_since = now(), unpaid_days = 0, notice_at = null,
         rent_credit = aotd.prop_rule('starter_days')::int
   where server_id = v_c.server_id and prop_id = v_prop;
  update aotd.starter_claims set prop_id = v_prop where character_id = v_c.id;
  return aotd.prop_result(v_c.id, v_c.server_id, v_prop)
      || jsonb_build_object('paid', 0, 'days', aotd.prop_rule('starter_days')::int);
end;
$$;

create or replace function aotd.open_store(p_character uuid, p_server bigint, p_prop text) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_k aotd.city_plots; v_h aotd.houses; v_c aotd.characters; v_plot int; v_w int; v_d int;
begin
  select * into strict v_k from aotd.city_plots where prop_id = p_prop;
  select * into strict v_c from aotd.characters where id = p_character;
  select * into v_h from aotd.houses where character_id = p_character;
  if v_h.id is null then
    perform pg_advisory_xact_lock(hashtext('aotd.house_plot'), p_server::int);
    select coalesce(max(plot), 0) + 1 into v_plot from aotd.houses where server_id = p_server;
    insert into aotd.houses (server_id, character_id, plot, name, owner_name, grid_w, grid_h, property_id)
    values (p_server, p_character, v_plot, v_c.name || '''s Mart', v_c.name, v_k.grid_w, v_k.grid_h, p_prop)
    returning * into v_h;
    -- the starter: a shelf just left of the door three rows in, the till right of it two rows in (shop.js starterLayout)
    insert into aotd.fixtures (house_id, kind, x, y, rot)
    values (v_h.id, 'shelf', greatest(1, v_k.grid_w / 2 - 3), v_k.grid_h - 4, 0),
           (v_h.id, 'checkout', least(v_k.grid_w - 3, v_k.grid_w / 2 + 2), v_k.grid_h - 3, 0);
    return v_h.id;
  end if;
  v_w := v_k.grid_w; v_d := v_k.grid_h;
  if p_prop = coalesce(v_h.property_id, v_h.closed_property) then
    v_w := greatest(v_w, v_h.grid_w); v_d := greatest(v_d, v_h.grid_h);
  end if;
  if v_h.grid_w <> v_w or v_h.grid_h <> v_d then
    perform aotd.fit_layout(v_h.id, v_w, v_d);
  end if;
  update aotd.houses set property_id = p_prop,
         closed_property = null, closed_reason = null, closed_at = null, closed_message = null,
         last_settled_at = case when property_id is null then now() else last_settled_at end,
         wages_paid_at = case when property_id is null then now() else wages_paid_at end
   where id = v_h.id;
  perform aotd.studio_trim(v_h.id);         -- a studio flat keeps 8 fixtures
  return v_h.id;
end;
$$;

create or replace function aotd.place_fixture(p_character uuid, p_kind text, p_x int, p_y int, p_rot int default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_k aotd.fixture_kinds;
  v_f aotd.fixtures;
begin
  select * into v_k from aotd.fixture_kinds where id = p_kind;
  if v_k.id is null then raise exception 'unknown fixture' using errcode = 'PT400'; end if;
  if (select count(*) from aotd.fixtures where house_id = v_h.id) >= 120 then
    raise exception 'the store is full of fixtures' using errcode = 'PT409';
  end if;
  if exists (select from aotd.city_plots where prop_id = v_h.property_id and tier = 'studio')
     and (select count(*) from aotd.fixtures where house_id = v_h.id) >= 8 then
    raise exception 'your studio has room for 8 fixtures' using errcode = 'PT409';
  end if;
  if v_c.gold < v_k.cost then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  insert into aotd.fixtures (house_id, kind, x, y, rot) values (v_h.id, v_k.id, p_x, p_y, coalesce(p_rot, 0)) returning * into v_f;
  update aotd.characters set gold = gold - v_k.cost where id = v_c.id;
  return jsonb_build_object('id', v_f.id, 'kind', v_f.kind, 'x', v_f.x, 'y', v_f.y, 'rot', v_f.rot, 'gold', v_c.gold - v_k.cost);
end;
$$;



-- ---- the bank chest: only at home, 28 slots of its own -----------------------------------------------------------
-- Bank slots 28-79 are the Counting House's Lost and Found (expired PvE bodies, things that did not fit the bag):
-- overflow lands there first, and they come back to the bag from anywhere (the Counting House). 0-27: the chest.
create or replace function aotd.free_bank_slot(p_character uuid) returns smallint
language sql stable security definer set search_path = '' as $$
  select g::smallint from generate_series(0, 79) g
   where not exists (select 1 from aotd.items i where i.owner_id = p_character and i.container = 'bank' and i.slot = g)
   order by g < 28, g limit 1
$$;


create or replace function aotd.move_item(p_character uuid, p_from text, p_from_slot int, p_to text, p_to_slot int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_a aotd.items; v_b aotd.items;
begin
  if p_from not in ('bag', 'bank', 'cart') or p_to not in ('bag', 'bank', 'cart') then
    raise exception 'items move between bag, bank and cart (use equip_item for gear)' using errcode = 'PT400';
  end if;
  if (p_to = 'bag' and p_to_slot not between 0 and aotd.bag_slots(v_c.id) - 1) or (p_to = 'bank' and p_to_slot not between 0 and 27)
     or (p_to = 'cart' and p_to_slot not between 0 and aotd.cart_slots(v_c.id) - 1) then
    raise exception 'no such slot' using errcode = 'PT400';
  end if;
  if (p_from = 'bank' or p_to = 'bank') and not aotd.at_home(v_c)
     and not (p_from = 'bank' and p_from_slot >= 28 and p_to <> 'bank') then   -- the Lost and Found hands back from anywhere
    raise exception 'your bank chest is at home: go up to your studio flat' using errcode = 'PT409';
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
    'home', (select aotd.prop_json(p) from aotd.properties p where p.server_id = v_c.server_id and p.prop_id = aotd.home_id(v_c.id)),
    'properties', (select coalesce(jsonb_agg(aotd.prop_json(p) order by p.prop_id), '[]'::jsonb)
                     from aotd.properties p where p.owner_id = v_c.id));
end;
$$;

-- ---- every character there is now gets their studio ---------------------------------------------------------------
select aotd.grant_home(c.id) from aotd.characters c order by c.id;

-- ---- grants: players call claim_home; the rest is internal (replaced functions keep the grants they had) ---------
revoke all on function aotd.home_id(uuid), aotd.at_home(aotd.characters), aotd.studio_trim(bigint), aotd.grant_home(uuid),
  aotd.prop_begin(aotd.characters, text, boolean), aotd.claim_home(uuid) from public, anon, authenticated;
grant execute on function aotd.home_id(uuid), aotd.at_home(aotd.characters), aotd.studio_trim(bigint), aotd.grant_home(uuid),
  aotd.prop_begin(aotd.characters, text, boolean), aotd.claim_home(uuid) to service_role;
grant execute on function aotd.claim_home(uuid) to authenticated;
notify pgrst, 'reload schema';
