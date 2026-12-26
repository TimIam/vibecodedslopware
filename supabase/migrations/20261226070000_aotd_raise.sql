-- Aisle of the Damned: a healer brings a fallen player back out in the world (js/raise.js).
-- Only PvP servers ask: there the server holds where everybody is, so it is the server that moves the fallen.
-- Two calls. raise_player: the healer's cast is through; the server keeps who, and where the healer stood. rise: the
-- fallen says yes, and is put down within 18 m of that spot. Deaths to monsters happen on the client, so the server cannot
-- know that the caller is a ghost; what it holds to is: a healer of level 10, once a minute, who has to be there, and the
-- same zone (or a player killed by another in the last half hour, who woke in town), and nobody in the middle of a fight.
create table if not exists aotd.raises (
  healer uuid primary key references aotd.characters(id) on delete cascade,
  target uuid references aotd.characters(id) on delete cascade,
  zone text not null, x float8 not null, z float8 not null,
  at_time timestamptz not null default now()
);
create index if not exists raises_target on aotd.raises (target);
alter table aotd.raises enable row level security;
revoke all on aotd.raises from public, anon, authenticated;

create or replace function aotd.raise_player(p_character uuid, p_target uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.horse_rider(p_character); v_t aotd.characters; v_at record; v_to record;
begin
  if v_c.class not in ('mender', 'greeter') or v_c.level < 10 then raise exception 'only a healer of level 10 can do that' using errcode = 'PT403'; end if;
  select * into v_t from aotd.characters where id = p_target;
  if v_t.id is null or v_t.id = v_c.id or v_t.server_id <> v_c.server_id or not exists (
      select from aotd.presence p where p.character_id = v_t.id and p.server_id = v_c.server_id and p.heartbeat_at > now() - interval '2 minutes') then
    raise exception 'they are not on this server' using errcode = 'PT404';
  end if;
  if exists (select from aotd.raises r where r.healer = v_c.id and r.at_time > clock_timestamp() - interval '55 seconds') then
    raise exception 'you need a moment before you can do that again' using errcode = 'PT409';
  end if;
  if exists (select from aotd.field_players f where f.id = v_c.id and f.zone is not null and f.hp <= 0) then
    raise exception 'you are down yourself' using errcode = 'PT409';
  end if;
  select * into v_at from aotd.horse_where(v_c);
  select * into v_to from aotd.horse_where(v_t);
  if v_at.zone is null or v_at.x is null or v_at.z is null then raise exception 'not from in here' using errcode = 'PT409'; end if;
  if v_to.zone is distinct from v_at.zone and (v_t.last_killed_at > clock_timestamp() - interval '30 minutes') is not true then
    raise exception 'their ghost is too far away' using errcode = 'PT409';
  end if;
  insert into aotd.raises (healer, target, zone, x, z, at_time) values (v_c.id, v_t.id, v_at.zone, v_at.x, v_at.z, clock_timestamp())
  on conflict (healer) do update set target = excluded.target, zone = excluded.zone, x = excluded.x, z = excluded.z, at_time = excluded.at_time;
  return jsonb_build_object('raised', v_t.id);
end;
$$;

create or replace function aotd.rise(p_character uuid, p_x float8, p_z float8) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.horse_rider(p_character); v_r aotd.raises;
begin
  select * into v_r from aotd.raises where target = v_c.id and at_time > clock_timestamp() - interval '75 seconds'
   order by at_time desc limit 1 for update;
  if v_r.healer is null then raise exception 'nobody is bringing you back' using errcode = 'PT409'; end if;
  if ((p_x - v_r.x)^2 + (p_z - v_r.z)^2 <= 324) is not true then raise exception 'too far from whoever brought you back' using errcode = 'PT409'; end if;
  if aotd.horse_fighting(v_c.id) then raise exception 'not in the middle of a fight' using errcode = 'PT409'; end if;
  update aotd.raises set target = null where target = v_c.id;
  perform aotd.horse_put(v_c, v_r.zone, p_x, p_z);
  return jsonb_build_object('zone', v_r.zone, 'x', p_x, 'z', p_z);
end;
$$;

revoke all on function aotd.raise_player(uuid, uuid), aotd.rise(uuid, float8, float8) from public, anon;
grant execute on function aotd.raise_player(uuid, uuid), aotd.rise(uuid, float8, float8) to authenticated, service_role;
