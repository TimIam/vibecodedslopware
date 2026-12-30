-- Aisle of the Damned: ghosts fly (js/fly.js). On PvP servers aotd.field_path sweeps every step against walls, trees and cliffs and
-- gives 9.5 m a second. A ghost goes through all of that at twice a walk (12.8 m/s at the most), so it has a call of its own.
-- field_path, and so everything the living do, is left as it is. PvE servers never checked the way and do not here.
--
--   field_fly(character, zone, x, z)      zone null: only asks whether this server knows ghosts that fly
--     Who may: whoever died in the last 31 minutes (a body lies 30), until they are in the open again as a living player.
--     What is checked: inside the zone, in the zone the server has them in (roads go through field_path as before), no farther
--     than 14 m a second, of which 80 m are kept for a slow line. Nobody flies out of a fight: only after the death.
--     A ghost is never exposed (aotd.field_players), so it cannot be attacked and cannot attack.
-- Safe on the running game: it adds one table, one function and one trigger. Older clients never call it.
create table if not exists aotd.ghost_flights (
  id uuid primary key references aotd.characters(id) on delete cascade,
  died timestamptz not null,
  credit float8 not null,
  at_time timestamptz not null,
  done boolean not null default false
);
alter table aotd.ghost_flights enable row level security;
revoke all on aotd.ghost_flights from public, anon, authenticated;

create or replace function aotd.field_fly(p_character uuid, p_zone text, p_x float8, p_z float8) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  c aotd.characters;
  m aotd.field_motion;
  f aotd.field_players;
  g aotd.ghost_flights;
  t timestamptz;
  died timestamptz;
  metres float8;
  reason text;
begin
  perform 1 from aotd.presence where user_id = auth.uid() for update;      -- lock order as in field_path
  c := aotd.mine(p_character, true);
  if p_zone is null then return jsonb_build_object('ok', true, 'flies', true); end if;
  if not exists (select from aotd.servers where id = c.server_id and ruleset = 'pvp') then
    return aotd.register_field(c.id, p_zone, p_x, p_z, false);
  end if;
  if not exists (select from aotd.presence where user_id = c.user_id and character_id = c.id
      and server_id = c.server_id and heartbeat_at > now() - interval '2 minutes') then
    raise exception 'rejoin the server before moving' using errcode = 'PT409';
  end if;
  select * into m from aotd.field_motion where id = c.id;
  select * into f from aotd.field_players where id = c.id;
  select * into g from aotd.ghost_flights where id = c.id;
  t := clock_timestamp();
  died := greatest(c.last_death_at, c.last_killed_at, m.respawn_until - interval '30 seconds');      -- (an empty bag is not reported: there the waking tells)
  if m.id is null then raise exception 'walk first' using errcode = 'PT409'; end if;
  if g.id is null or g.died is distinct from died then      -- a new death, a new flight
    g.id := c.id; g.died := died; g.credit := 20; g.at_time := greatest(died, m.at_time); g.done := false;
  end if;
  g.credit := least(80, g.credit + 14 * greatest(0, extract(epoch from t - g.at_time)));
  metres := sqrt((p_x - m.x)^2 + (p_z - m.z)^2);
  if died is null or died < t - interval '31 minutes' or g.done then reason := 'alive';
  elsif f.zone is not null and f.seen_at > t - interval '5 seconds' and f.combat_at > died + interval '2 seconds' then reason := 'warning';
  elsif p_zone <> m.zone then reason := 'road';
  elsif p_x is null or p_z is null or not aotd.in_bounds(p_zone, p_x, p_z, 0.35) then reason := 'bounds';
  elsif (metres <= g.credit) is not true then reason := 'speed';
  end if;
  if reason is not null then
    return jsonb_build_object('ok', false, 'eligible', false, 'reason', reason, 'zone', m.zone, 'x', m.x, 'z', m.z);
  end if;
  insert into aotd.ghost_flights as q (id, died, credit, at_time, done) values (c.id, g.died, g.credit - metres, t, false)
    on conflict (id) do update set died = excluded.died, credit = excluded.credit, at_time = excluded.at_time, done = false;
  update aotd.field_motion set x = p_x, z = p_z, at_time = t, credit = 3, path = null, room_exit = null where id = c.id;
  update aotd.characters set zone = p_zone, pos_x = p_x, pos_y = 0, pos_z = p_z where id = c.id;
  return aotd.register_field(c.id, p_zone, p_x, p_z, false) || jsonb_build_object('zone', p_zone, 'x', p_x, 'z', p_z);
end;
$$;

-- In the open again, to be attacked like anybody: alive. The flight of that death is over.
create or replace function aotd.ghost_landed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update aotd.ghost_flights set done = true where id = new.id and not done;
  return new;
end;
$$;
create or replace trigger ghost_landed after insert or update of zone on aotd.field_players
  for each row when (new.zone is not null) execute function aotd.ghost_landed();

revoke all on function aotd.field_fly(uuid, text, float8, float8), aotd.ghost_landed() from public, anon, authenticated;
grant execute on function aotd.field_fly(uuid, text, float8, float8) to authenticated, service_role;
