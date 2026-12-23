-- Snowbody's Safe (snowbodys-safe/): the matchmaker. It answers three questions: which room am I in,
-- who hosts it, and how long is the queue. It never sees a snowball: the game itself runs between browsers.
--
-- A browser makes up a secret uuid per visit and proves who it is with that. Everyone else only ever sees
-- its public id (10 hex digits). Nothing here outlives a visit: a player who stops calling is gone after
-- 17 seconds and an empty room goes with its last player.
--
-- Every call takes one advisory lock first, so no two callers can both take the last seat or the tenth
-- room. The tables stay tiny (10 rooms, some hundred players), so a call holds it for a few milliseconds.
-- Refusals come back as {"error": "..."} and not as exceptions, which would undo the call counter.

create schema if not exists snow;
revoke all on schema snow from public, anon, authenticated;

create sequence if not exists snow.line;          -- one line for everything: who came first

create unlogged table if not exists snow.rooms (
  id uuid primary key default gen_random_uuid(),  -- only told to people seated in it: it names the signalling channels
  code text unique,                               -- private rooms only
  private boolean not null default false,
  proto int not null,
  host text not null,                             -- public id
  host_since timestamptz not null,
  term int not null default 1,                    -- goes up by one with every new host
  maker text,                                     -- salted hash of the address that opened it
  created_at timestamptz not null
);

create unlogged table if not exists snow.players (
  id uuid primary key,                            -- the secret
  pub text not null unique default substr(md5(gen_random_uuid()::text), 1, 10),
  name text not null,
  look text not null,
  proto int not null,
  room uuid references snow.rooms (id) on delete set null,      -- null: waiting in the queue
  queued bigint not null default nextval('snow.line'),          -- order of arrival in the queue; kept once seated
  place bigint not null default nextval('snow.line'),           -- order of arrival in the room: who hosts next
  seated_at timestamptz,
  last_beat timestamptz not null,
  want_private boolean not null default false,
  want_code text,
  want_id uuid,
  avoid uuid[] not null default '{}',
  lost text,                                      -- the host this player has lost touch with
  lost_at timestamptz,
  demoted timestamptz,                            -- was host and was replaced: last in line to host again
  addr text
);
create index if not exists snow_players_room on snow.players (room);

create unlogged table if not exists snow.calls (k text primary key, since timestamptz not null, n int not null);

create table if not exists snow.meta (one boolean primary key default true check (one), salt text not null);
insert into snow.meta (salt) values (gen_random_uuid()::text) on conflict do nothing;

alter table snow.rooms enable row level security;
alter table snow.players enable row level security;
alter table snow.calls enable row level security;
alter table snow.meta enable row level security;
revoke all on all tables in schema snow from public, anon, authenticated;
revoke all on all sequences in schema snow from public, anon, authenticated;

-- The clock, read after the lock was won. (now() is the moment the call arrived, which may be long ago.)
create or replace function snow.clock() returns timestamptz language sql volatile set search_path = '' as $$ select clock_timestamp() $$;

-- Letters and digits that do not read alike: no I, L, O, 0 or 1.
create or replace function snow.new_code() returns text language plpgsql volatile set search_path = '' as $$
declare abc constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; c text; b bytea;
begin
  loop
    b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    c := '';
    for i in 0..4 loop c := c || substr(abc, 1 + get_byte(b, i) % 31, 1); end loop;
    exit when not exists (select 1 from snow.rooms r where r.code = c)
          and not exists (select 1 from snow.players p where p.want_code = c and p.room is null);
  end loop;
  return c;
end $$;

-- Whose computer is calling, as a salted hash; null when there is no such header. Cloudflare sets
-- cf-connecting-ip itself, so a caller cannot make one up. An IPv6 home owns a whole /64.
create or replace function snow.addr() returns text language plpgsql stable set search_path = '' as $$
declare h jsonb; a text; i inet;
begin
  h := nullif(current_setting('request.headers', true), '')::jsonb;
  a := nullif(btrim(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1))), '');
  if a is null then return null; end if;
  i := left(a, 60)::inet;
  if family(i) = 6 then i := network(set_masklen(i, 64)); end if;
  return md5((select m.salt from snow.meta m) || host(i));
exception when others then return null;
end $$;

-- At most p_max calls in ten seconds for one key.
create or replace function snow.allow(p_key text, p_max int, t timestamptz) returns boolean language plpgsql set search_path = '' as $$
declare c int;
begin
  insert into snow.calls as x (k, since, n) values (p_key, t, 1)
  on conflict (k) do update set
    n = case when x.since < t - interval '10 seconds' then 1 else x.n + 1 end,
    since = case when x.since < t - interval '10 seconds' then t else x.since end
  returning x.n into c;
  return c <= p_max;
end $$;

-- The front door of every call: the lock, then the caps. A normal page calls 2 to 5 times in ten seconds,
-- about 15 while it looks for a new host. An address may be a whole house, school or phone network.
create or replace function snow.door(p_id uuid) returns text language plpgsql set search_path = '' as $$
declare t timestamptz; a text := snow.addr();
begin
  perform pg_advisory_xact_lock(7766902112);
  if p_id is null then return 'bad_request'; end if;
  t := snow.clock();
  if a is not null and not snow.allow('a:' || a, 600, t) then return 'slow_down'; end if;
  if not snow.allow('p:' || p_id::text, 40, t) then return 'slow_down'; end if;
  return null;
end $$;

-- Gives a room a new host when it needs one: the player who has been in it longest and is still here.
-- The host is replaced when
--   it left, or has been silent for 12 seconds;
--   it has been silent for 4.5 seconds (it calls every 2) and somebody in the room has lost it;
--   at least two others, and more than half of all others, have lost it, however well it says it feels;
--   it asks to be (it reports itself).
-- So one player with a bad line can say what they like: a host that is there stays.
create or replace function snow.heal(t timestamptz) returns void language plpgsql set search_path = '' as $$
declare r record; heir text;
begin
  for r in
    select rm.id, rm.host, h.pub as there, h.lost as own_lost, greatest(h.last_beat, rm.host_since) as heard,
      (select count(*) from snow.players p where p.room = rm.id and p.pub <> rm.host and p.last_beat > t - interval '8 seconds') as others,
      (select count(*) from snow.players p where p.room = rm.id and p.pub <> rm.host and p.lost = rm.host and p.lost_at > t - interval '4 seconds') as reports
    from snow.rooms rm left join snow.players h on h.pub = rm.host and h.room = rm.id
  loop
    if r.there is null
      or r.heard < t - interval '12 seconds'
      or (r.heard < t - interval '4500 milliseconds' and r.reports > 0)
      or (r.reports >= 2 and r.reports * 2 > r.others)
      or r.own_lost = r.host
    then
      select p.pub into heir from snow.players p
      where p.room = r.id and p.pub <> r.host and (r.there is null or p.last_beat > t - interval '8 seconds')
      order by (p.last_beat > t - interval '8 seconds') desc, (p.demoted is null) desc, p.place limit 1;
      if heir is not null then
        update snow.players set demoted = t where pub = r.host;
        update snow.players set lost = null where pub = heir;
        update snow.rooms set host = heir, host_since = t, term = term + 1 where id = r.id;
      end if;
    end if;
  end loop;
end $$;

-- Lets people in from the queue, strictly in order of arrival. Someone who cannot use what is free (they
-- want a room of their own, or have to avoid the only one with a seat) keeps their place and does not hold
-- up the people behind them.
create or replace function snow.admit(t timestamptz) returns void language plpgsql set search_path = '' as $$
declare q record; rid uuid; live int;
begin
  for q in select * from snow.players p where p.room is null and p.last_beat > t - interval '8 seconds' order by p.queued loop
    select count(*) into live from snow.rooms;
    rid := null;
    if not q.want_private then
      -- the fullest room first, so that people meet people and not bots
      select rm.id into rid from snow.rooms rm
        cross join lateral (select count(*) as n from snow.players p where p.room = rm.id) s
        left join snow.players h on h.pub = rm.host
      where not rm.private and rm.proto = q.proto and s.n < 16 and rm.id <> all (q.avoid)
      order by (rm.id = q.want_id) desc nulls last, (h.last_beat > t - interval '5 seconds') desc nulls last, s.n desc, rm.created_at limit 1;
    end if;
    if rid is null and live < 10 then
      insert into snow.rooms (id, code, private, proto, host, host_since, maker, created_at)
      values (case when q.want_id is null or exists (select 1 from snow.rooms x where x.id = q.want_id) then gen_random_uuid() else q.want_id end,
        case when q.want_private then
          case when q.want_code is null or exists (select 1 from snow.rooms x where x.code = q.want_code) then snow.new_code() else q.want_code end end,
        q.want_private, q.proto, q.pub, t, q.addr, t)
      returning id into rid;
      live := live + 1;
    end if;
    if rid is not null then
      update snow.players set room = rid, seated_at = t, place = nextval('snow.line'), lost = null, demoted = null where id = q.id;
    elsif live >= 10 and not exists (select 1 from snow.rooms rm where not rm.private
        and (select count(*) from snow.players p where p.room = rm.id) < 16) then
      return;      -- full house: no need to ask for everyone behind them
    end if;
  end loop;
end $$;

create or replace function snow.tidy(t timestamptz) returns void language plpgsql set search_path = '' as $$
begin
  delete from snow.players p where p.last_beat < t - interval '17 seconds';
  delete from snow.calls c where c.since < t - interval '30 seconds';
  delete from snow.rooms r where not exists (select 1 from snow.players p where p.room = r.id);
  perform snow.heal(t);
  perform snow.admit(t);
end $$;

-- What one player may know.
create or replace function snow.view(p_id uuid) returns json language sql volatile set search_path = '' as $$
  select json_build_object(
    'me', m.pub,
    'room', (select json_build_object('id', r.id, 'code', r.code, 'private', r.private, 'host', r.host, 'term', r.term) from snow.rooms r where r.id = m.room),
    'roster', case when m.room is null then '[]'::json else
      (select json_agg(json_build_object('id', p.pub, 'name', p.name, 'look', p.look) order by p.place) from snow.players p where p.room = m.room) end,
    'queue', case when m.room is null then (select count(*) from snow.players p where p.room is null and p.queued <= m.queued) end,
    'waiting', (select count(*) from snow.players p where p.room is null),
    'rooms', (select count(*) from snow.rooms), 'max', 10)
  from snow.players m where m.id = p_id
$$;

-- Come in: anywhere (the default), into a room of one's own (p_private), or into a friend's (p_code).
--   p_avoid  rooms this browser could not open a line to
--   p_back   the room it was in when the matchmaker lost sight of it (a laptop lid, a dead spot): straight
--            back there if it still stands. Knowing the id is the proof of having been in it.
-- p_private with p_code: that room if it still stands, else a new one under the same code.
create or replace function public.snow_enter(p_id uuid, p_name text, p_look text, p_proto int,
  p_private boolean default false, p_code text default null, p_avoid uuid[] default null, p_back uuid default null) returns json
language plpgsql security definer set search_path = '' as $$
declare t timestamptz; no text; me snow.players; r snow.rooms; a text; c text; nm text; lk text; keep bigint; priv boolean := coalesce(p_private, false);
begin
  no := snow.door(p_id);
  if no is not null then return json_build_object('error', no); end if;
  if p_proto is null or p_proto < 0 or p_proto > 1000000 then return json_build_object('error', 'bad_request'); end if;
  t := snow.clock();
  a := snow.addr();
  -- no control characters, no invisible or right-to-left tricks, nothing that could be markup
  nm := btrim(regexp_replace(left(coalesce(p_name, ''), 64), '[\u0001-\u001f\u007f-\u009f<>&"`\\\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]', '', 'g'));
  nm := coalesce(nullif(btrim(left(nm, 16)), ''), 'Snowbody');
  lk := left(regexp_replace(lower(left(coalesce(p_look, ''), 32)), '[^a-z0-9-]', '', 'g'), 16);
  if array_ndims(p_avoid) > 1 then p_avoid := '{}'; end if;
  p_avoid := coalesce(array_remove(p_avoid[1:8], null), '{}');

  update snow.players set last_beat = t where id = p_id returning * into me;
  perform snow.tidy(t);
  select * into me from snow.players where id = p_id;

  c := upper(regexp_replace(left(coalesce(p_code, ''), 32), '[^A-Za-z0-9]', '', 'g'));
  if c <> '' or priv then
    if c <> '' and c !~ '^[A-HJKMNP-Z2-9]{5}$' then
      delete from snow.players where id = p_id;
      return json_build_object('error', 'no_room');
    end if;
    select * into r from snow.rooms where code = nullif(c, '');
    if r.id is not null then
      if r.proto <> p_proto then no := 'version';
      elsif (select count(*) from snow.players where room = r.id and id <> p_id) >= 16 then no := 'room_full'; end if;
    elsif not priv then no := 'no_room';
    elsif a is not null and (select count(*) from snow.rooms where private and maker = a and id is distinct from me.room) >= 3 then no := 'too_many'; end if;
  elsif p_back is not null then
    select * into r from snow.rooms where id = p_back and not private and proto = p_proto and id <> all (p_avoid);
    if r.id is not null and (select count(*) from snow.players where room = r.id and id <> p_id) >= 16 then r := null; end if;
  end if;
  if no is null and me.id is null then
    if (select count(*) from snow.players) >= 1500 then no := 'busy';
    elsif a is not null and (select count(*) from snow.players where addr = a) >= 40 then no := 'too_many'; end if;
  end if;
  if no is not null then
    delete from snow.players where id = p_id;
    perform snow.tidy(t);
    return json_build_object('error', no);
  end if;

  -- Already seated where this call wants to be (the last answer got lost on the way): nothing to do.
  if me.room is not null and me.room <> all (p_avoid) and me.proto = p_proto and (r.id = me.room
     or (r.id is null and exists (select 1 from snow.rooms x where x.id = me.room and x.private = priv and (c = '' or x.code = c)))) then
    update snow.players set name = nm, look = lk where id = p_id;
    return snow.view(p_id);
  end if;
  -- Whoever is still waiting, or only just got a seat and could not reach it, keeps their place in line.
  if me.room is null or me.seated_at > t - interval '40 seconds' then keep := me.queued; end if;

  insert into snow.players as p (id, name, look, proto, room, seated_at, last_beat, want_private, want_code, want_id, avoid, addr)
  values (p_id, nm, lk, p_proto, r.id, case when r.id is not null then t end, t, priv, case when priv then nullif(c, '') end,
    case when p_back <> all (p_avoid) then p_back end, p_avoid, a)
  on conflict (id) do update set name = excluded.name, look = excluded.look, proto = excluded.proto, room = excluded.room, seated_at = excluded.seated_at,
    queued = coalesce(keep, excluded.queued), place = excluded.place,
    want_private = excluded.want_private, want_code = excluded.want_code, want_id = excluded.want_id, avoid = excluded.avoid,
    addr = excluded.addr, lost = null, lost_at = null, demoted = null;
  perform snow.tidy(t);
  return snow.view(p_id);
end $$;

-- Still here (every few seconds). p_lost: the public id of a host this player cannot hear any more; a host
-- that names itself hands the room on.
create or replace function public.snow_beat(p_id uuid, p_lost text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare t timestamptz; no text;
begin
  no := snow.door(p_id);
  if no is not null then return json_build_object('error', no); end if;
  t := snow.clock();
  update snow.players set last_beat = t, lost = left(p_lost, 10), lost_at = case when p_lost is not null then t end where id = p_id;
  if not found then return json_build_object('error', 'gone'); end if;
  perform snow.tidy(t);
  return snow.view(p_id);
end $$;

create or replace function public.snow_leave(p_id uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare no text;
begin
  no := snow.door(p_id);
  if no is not null then return json_build_object('error', no); end if;
  delete from snow.players where id = p_id;
  perform snow.tidy(snow.clock());
  return json_build_object('ok', true);
end $$;

-- For the menu: how busy it is. Reads only.
create or replace function public.snow_status() returns json
language sql volatile security definer set search_path = '' as $$
  select json_build_object(
    'rooms', count(distinct p.room), 'players', count(p.room), 'waiting', count(*) - count(p.room), 'max', 10)
  from snow.players p where p.last_beat > snow.clock() - interval '17 seconds'
$$;

revoke all on all functions in schema snow from public, anon, authenticated;
revoke all on function public.snow_enter(uuid, text, text, int, boolean, text, uuid[], uuid), public.snow_beat(uuid, text),
  public.snow_leave(uuid), public.snow_status() from public, anon, authenticated;
grant execute on function public.snow_enter(uuid, text, text, int, boolean, text, uuid[], uuid), public.snow_beat(uuid, text),
  public.snow_leave(uuid), public.snow_status() to anon;

notify pgrst, 'reload schema';
