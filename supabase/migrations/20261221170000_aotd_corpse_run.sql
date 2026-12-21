-- Aisle of the Damned: corpse runs (js/corpse.js is the manual). Any death leaves your body where you fell, with
-- everything in the bag outside the protected slots (and the Bag of Holding On's goods slot); you wake at the
-- zone's town and run back for it.
--
--   PvE: only the owner can loot their body (loot_corpse). It waits 30 minutes; then what is still in it moves to
--        the owner's bank, the Counting House's Lost and Found (corpses_to_bank, run by sweep, report_death and
--        my_bodies). A full bank keeps the rest in the body until there is room: nothing is ever lost.
--   PvP: anyone can loot a body, the owner included, all at once: the killer has no head start any more
--        (killer_only_until defaults to now()). Bodies last 30 minutes, then sweep deletes them and what is in them.
--   Every death is its own body with its own clock; an older one keeps its items where it lies.
--
-- The server does not see monster fights (they run on the client), so the client reports its own death:
-- report_death, at most once per 10 s per character, records the zone and spot. PvE takes the reported spot when
-- it is in the zone's bounds (else the last known one); PvP takes it only within 80 m of the server's own
-- position in the same zone (else the server's), so a body cannot be hidden. A player kill on PvP still comes from
-- settle_duel_kill (live duels): its corpse is open to everyone at once now and lasts 30 minutes as well.
--
-- Corpses get a kind: 'kill' (a PvP kill), 'cart' (a Cart Golem's spill), 'death' (report_death). Only 'death'
-- bodies on PvE servers are owner-only and go to the bank. Safe to run again: create or replace and if-not-exists.

-- ---- the table ----------------------------------------------------------------------------------------------
alter table aotd.corpses add column if not exists kind text not null default 'kill';
do $$
begin
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'aotd.corpses'::regclass and conname = 'corpses_kind') then
    alter table aotd.corpses add constraint corpses_kind check (kind in ('kill', 'cart', 'death'));
  end if;
end;
$$;
alter table aotd.corpses alter column killer_only_until set default now();
alter table aotd.corpses alter column expires_at set default now() + interval '30 minutes';
create index if not exists corpses_victim on aotd.corpses (victim_id, kind, expires_at);
alter table aotd.characters add column if not exists last_death_at timestamptz;

-- A body only its owner may loot: a death on a PvE server.
create or replace function aotd.owner_only(c aotd.corpses) returns boolean
language sql stable security definer set search_path = '' as $$
  select c.kind = 'death' and exists (select 1 from aotd.servers s where s.id = c.server_id and s.ruleset = 'pve')
$$;

-- ---- corpse_json: with its kind, when it fell and whether only the owner may loot it --------------------------
create or replace function aotd.corpse_json(p_corpse bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'server_id', c.server_id, 'victim_id', c.victim_id, 'killer_id', c.killer_id,
    'victim', v.name, 'pos', jsonb_build_array(c.pos_x, c.pos_y, c.pos_z), 'zone', c.zone,
    'kind', c.kind, 'created_at', c.created_at, 'owner_only', aotd.owner_only(c),
    'killer_only_until', c.killer_only_until, 'expires_at', c.expires_at,
    'items', (select coalesce(jsonb_agg(aotd.item_json(i) order by i.id), '[]'::jsonb) from aotd.items i where i.corpse_id = c.id))
  from aotd.corpses c join aotd.characters v on v.id = c.victim_id where c.id = p_corpse
$$;

-- ---- the trigger: a body with no killer is nobody's defeat -------------------------------------------------------
-- As 20261221140000_aotd_cart.sql, and report_death's own insert (aotd.own_death) gets through the same way.
create or replace function aotd.consume_defeat_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.killer_id is null and (coalesce(current_setting('aotd.cart_spill', true), '') = 'on'
                                or coalesce(current_setting('aotd.own_death', true), '') = 'on') then return new; end if;
  delete from aotd.defeat_confirmations
   where victim_id = new.victim_id and killer_id = new.killer_id
     and zone = new.zone and expires_at > now();
  if not found then
    raise exception 'defeat not confirmed' using errcode = 'PT403';
  end if;
  return new;
end;
$$;

-- ---- spill_cart: as 20261221140000_aotd_cart.sql, with kind 'cart' (its one-a-second limit counts spills only) ----
create or replace function aotd.spill_cart(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_corpse aotd.corpses;
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  if not exists (select 1 from aotd.items where owner_id = v_c.id and container = 'cart') then return null; end if;
  if exists (select 1 from aotd.corpses where victim_id = v_c.id and kind = 'cart' and created_at > now() - interval '1 second') then
    raise exception 'slow down' using errcode = 'PT429';
  end if;
  perform set_config('aotd.cart_spill', 'on', true);
  insert into aotd.corpses (server_id, victim_id, killer_id, pos_x, pos_y, pos_z, zone, killer_only_until, kind)
  values (v_c.server_id, v_c.id, null, v_c.pos_x, v_c.pos_y, v_c.pos_z, coalesce(v_c.zone, ''), now(), 'cart') returning * into v_corpse;
  perform set_config('aotd.cart_spill', '', true);
  update aotd.items set container = 'corpse', slot = null, corpse_id = v_corpse.id where owner_id = v_c.id and container = 'cart';
  return aotd.corpse_json(v_corpse.id);
end;
$$;

-- ---- the Lost and Found: expired PvE bodies go to the bank -----------------------------------------------------------
-- Moves every item of the victim's expired PvE bodies (all victims when null) into free bank slots, oldest body
-- first, and deletes the bodies left empty. A full bank keeps the rest in the body for next time. Returns how
-- many items moved. Internal.
create or replace function aotd.corpses_to_bank(p_victim uuid default null) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_corpse aotd.corpses; v_i aotd.items; v_slot smallint; v_n int := 0;
begin
  for v_corpse in select c.* from aotd.corpses c join aotd.servers s on s.id = c.server_id
                   where c.kind = 'death' and s.ruleset = 'pve' and c.expires_at <= now()
                     and (p_victim is null or c.victim_id = p_victim)
                   order by c.id for update of c loop
    for v_i in select * from aotd.items where corpse_id = v_corpse.id order by id loop
      select g::smallint into v_slot from generate_series(0, 79) g
       where not exists (select 1 from aotd.items b where b.owner_id = v_corpse.victim_id and b.container = 'bank' and b.slot = g)
       order by g < 28, g limit 1;   -- the Lost and Found's own slots (28-79) first: 0-27 are the studio's bank chest
      exit when v_slot is null;
      update aotd.items set owner_id = v_corpse.victim_id, container = 'bank', slot = v_slot, corpse_id = null where id = v_i.id;
      v_n := v_n + 1;
    end loop;
    if not exists (select 1 from aotd.items where corpse_id = v_corpse.id) then delete from aotd.corpses where id = v_corpse.id; end if;
  end loop;
  return v_n;
end;
$$;

-- ---- report_death: the client died -------------------------------------------------------------------------------
-- Moves every unprotected bag item into a new body at the death spot (see the top of the file for which spot is
-- believed). Returns the body (corpse_json), or { corpse: null } when the bag held nothing to drop.
create or replace function aotd.report_death(p_character uuid, p_zone text, p_x float8, p_z float8) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_pvp boolean;
  v_zone text := v_c.zone; v_x float8 := v_c.pos_x; v_z float8 := v_c.pos_z;
  v_corpse aotd.corpses;
  v_n int;
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  if v_c.last_death_at is not null and v_c.last_death_at > now() - interval '10 seconds' then
    raise exception 'slow down' using errcode = 'PT429';
  end if;
  select s.ruleset = 'pvp' into v_pvp from aotd.servers s where s.id = v_c.server_id;
  p_zone := left(coalesce(p_zone, ''), 40);
  if p_x is not null and p_z is not null
     and (aotd.is_field(p_zone) or p_zone = 'town') and aotd.in_bounds(p_zone, p_x, p_z) then
    if not v_pvp then
      v_zone := p_zone; v_x := p_x; v_z := p_z;
    elsif p_zone = v_c.zone and sqrt(power(p_x - v_c.pos_x, 2) + power(p_z - v_c.pos_z, 2)) <= 80 then
      v_x := p_x; v_z := p_z;
    end if;
  end if;
  perform aotd.corpses_to_bank(v_c.id);
  update aotd.characters set last_death_at = now(), deaths = deaths + 1 where id = v_c.id;
  if not exists (select 1 from aotd.items i where i.owner_id = v_c.id and i.container = 'bag' and not (i.slot = any (v_c.protected_slots))
                   and not (i.slot is not distinct from v_c.goods_slot and i.kind in ('goods', 'material') and aotd.has_unlock(v_c.id, 'leg_bag_holding_on'))) then
    return jsonb_build_object('corpse', null);
  end if;
  perform set_config('aotd.own_death', 'on', true);       -- the corpse trigger lets this one through (nobody's defeat)
  insert into aotd.corpses (server_id, victim_id, killer_id, pos_x, pos_y, pos_z, zone, killer_only_until, expires_at, kind)
  values (v_c.server_id, v_c.id, null, v_x, 0, v_z, coalesce(v_zone, ''), now(), now() + interval '30 minutes', 'death')
  returning * into v_corpse;
  perform set_config('aotd.own_death', '', true);
  update aotd.items set container = 'corpse', slot = null, corpse_id = v_corpse.id
   where owner_id = v_c.id and container = 'bag' and not (slot = any (v_c.protected_slots))
     and not (slot is not distinct from v_c.goods_slot and kind in ('goods', 'material') and aotd.has_unlock(v_c.id, 'leg_bag_holding_on'));
  get diagnostics v_n = row_count;
  return aotd.corpse_json(v_corpse.id);
end;
$$;

-- ---- loot_corpse: PvE bodies are their owner's alone ----------------------------------------------------------------
-- As 20261218120000_aotd_mmo.sql, plus: a PvE death's body refuses everyone but its owner.
create or replace function aotd.loot_corpse(p_character uuid, p_corpse bigint, p_items bigint[] default null) returns jsonb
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
  if aotd.owner_only(v_corpse) and v_corpse.victim_id <> v_c.id then
    raise exception 'only its owner can recover this body' using errcode = 'PT403';
  end if;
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

-- ---- my_bodies: where your bodies are, what waits in the Lost and Found, and (PvP) other bodies in your zone ---------
-- Delivers expired PvE bodies to the bank first, so a returning player finds them there.
create or replace function aotd.my_bodies(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_pvp boolean;
begin
  perform aotd.corpses_to_bank(v_c.id);
  select s.ruleset = 'pvp' into v_pvp from aotd.servers s where s.id = v_c.server_id;
  return jsonb_build_object(
    'bodies', (select coalesce(jsonb_agg(aotd.corpse_json(c.id) order by c.id), '[]'::jsonb) from aotd.corpses c
                where c.victim_id = v_c.id and c.server_id = v_c.server_id and c.expires_at > now()
                  and exists (select 1 from aotd.items i where i.corpse_id = c.id)),
    'others', case when v_pvp then (select coalesce(jsonb_agg(aotd.corpse_json(c.id) order by c.id), '[]'::jsonb) from aotd.corpses c
                where c.victim_id <> v_c.id and c.server_id = v_c.server_id and c.zone = v_c.zone and c.expires_at > now()
                  and exists (select 1 from aotd.items i where i.corpse_id = c.id)) else '[]'::jsonb end,
    'lost_found', (select coalesce(jsonb_agg(aotd.item_json(i) order by i.slot), '[]'::jsonb) from aotd.items i
                    where i.owner_id = v_c.id and i.container = 'bank' and i.slot >= 28));   -- 0-27: the studio's bank chest
end;
$$;

-- ---- sweep: PvE bodies to the bank first, then the rest of the expired corpses go ------------------------------------
create or replace function aotd.sweep() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_corpses int; v_seats int; v_banked int;
begin
  v_banked := aotd.corpses_to_bank(null);
  delete from aotd.corpses c where c.expires_at < now()
     and not (aotd.owner_only(c) and exists (select 1 from aotd.items i where i.corpse_id = c.id));   -- a full bank: kept for next time
  get diagnostics v_corpses = row_count;
  delete from aotd.presence where heartbeat_at < now() - interval '1 day'; get diagnostics v_seats = row_count;
  delete from aotd.group_invites where expires_at < now();
  return jsonb_build_object('corpses', v_corpses, 'seats', v_seats, 'banked', v_banked);
end;
$$;

-- ---- grants -----------------------------------------------------------------------------------------------------------
revoke all on function aotd.owner_only(aotd.corpses), aotd.corpses_to_bank(uuid), aotd.report_death(uuid, text, float8, float8),
  aotd.my_bodies(uuid) from public, anon, authenticated;
grant execute on function aotd.owner_only(aotd.corpses), aotd.corpses_to_bank(uuid), aotd.report_death(uuid, text, float8, float8),
  aotd.my_bodies(uuid) to service_role;
grant execute on function aotd.report_death(uuid, text, float8, float8), aotd.my_bodies(uuid) to authenticated;
notify pgrst, 'reload schema';
