-- Aisle of the Damned: two players of one group trade inside the dungeon they share.
--
-- A dungeon runs in the players' browsers (js/dungeon-share.js), and the server has whoever is in one at the spot outdoors
-- they were last seen at. Somebody who came by the card may have come from the other end of the world, so trade_why
-- (20261227140000) called the two of them too far apart. Now a client says which run it is in while it trades, and
--   * two who are in the same run, and in the same group, are together, wherever they were outdoors;
--   * one who is in a run and one who is not, or who is in another, are not.
-- On a PvP server saying so carries nobody anywhere: there you walk in at the door, the server saw it, and it has both of
-- them standing at it, so the distance is measured as before.
-- What a client says here is believed as far as a PvE server believes where it stands, and no further: it moves no item and
-- no gold, and everything else about a trade is looked at as before. It holds for 45 seconds, as long as a quiet trade does.
-- A client that has never heard of it never says so, and trades exactly as it did.
--
-- Safe to run twice.

create table if not exists aotd.trade_rooms (
  character_id  uuid primary key references aotd.characters (id) on delete cascade,
  run           text,                                     -- the run they are in, null: none
  at            timestamptz not null default clock_timestamp()
);
alter table aotd.trade_rooms enable row level security;
revoke all on aotd.trade_rooms from public, anon, authenticated;

-- The run a character said they are in a moment ago, or null.
create or replace function aotd.trade_room(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select r.run from aotd.trade_rooms r where r.character_id = p_id and r.at > clock_timestamp() - interval '45 seconds'
$$;

-- I am in this run now (null: in none).
create or replace function aotd.trade_inside(p_character uuid, p_run text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character);
begin
  if p_run is not null and p_run !~ '^[A-Za-z0-9_-]{1,40}$' then raise exception 'that is no dungeon run' using errcode = 'PT400'; end if;
  insert into aotd.trade_rooms as r (character_id, run, at) values (v_c.id, p_run, clock_timestamp())
  on conflict (character_id) do update set run = excluded.run, at = excluded.at;
  return true;
end;
$$;

-- As in 20261227140000, with the dungeon.
create or replace function aotd.trade_why(t aotd.trades) returns text
language plpgsql stable security definer set search_path = '' as $$
declare a aotd.characters; b aotd.characters; wa record; wb record; ra text; rb text;
begin
  select * into a from aotd.characters where id = t.a_id;
  select * into b from aotd.characters where id = t.b_id;
  if a.server_id is distinct from b.server_id or not aotd.is_present(a.id) or not aotd.is_present(b.id)
     or (t.status = 'open' and least(t.a_seen, t.b_seen) < clock_timestamp() - interval '45 seconds') then return 'away'; end if;
  if t.opened_at is not null and greatest(a.last_death_at, b.last_death_at, a.last_killed_at, b.last_killed_at) > t.opened_at then return 'died'; end if;
  if aotd.horse_fighting(a.id) or aotd.horse_fighting(b.id) then return 'fight'; end if;
  ra := aotd.trade_room(a.id);
  rb := aotd.trade_room(b.id);
  if ra is distinct from rb then return 'zone'; end if;
  if ra is not null
     and exists (select from aotd.servers s where s.id = a.server_id and s.ruleset = 'pve')
     and exists (select from aotd.group_members x join aotd.group_members y on y.group_id = x.group_id where x.character_id = a.id and y.character_id = b.id) then
    return null;
  end if;
  select * into wa from aotd.horse_where(a);
  select * into wb from aotd.horse_where(b);
  if wa.zone is distinct from wb.zone or not aotd.trade_outside(wa.zone) then return 'zone'; end if;
  if ((wa.x - wb.x)^2 + (wa.z - wb.z)^2 <= 900) is not true then return 'far'; end if;      -- 30 m; the clients keep to 14
  return null;
end;
$$;

revoke all on function aotd.trade_room(uuid), aotd.trade_inside(uuid, text), aotd.trade_why(aotd.trades) from public, anon, authenticated;
grant execute on function aotd.trade_inside(uuid, text) to authenticated, service_role;
notify pgrst, 'reload schema';
