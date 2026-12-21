-- Massive world (aisle-of-the-damned/docs/MASSIVE-WORLD.md, "RPC contract"): WoW-sized zones, real cities and
-- buildings you buy or rent. Part one: rules and RPCs. The generated world (terrain, doors, roads, spawns, city
-- plots) is the next migration, 20261221090100_aotd_world_data.sql, which also runs the one-time conversion of saves
-- made at the old sizes (aotd.massive_world_convert) after the plots exist.
--
-- 1. Sizes come from aotd.zone_bounds() / aotd.plaza_r(), mirroring js/scale.js. No size literal stays in SQL.
-- 2. Positions are double precision. The movement RPCs are recreated with float8 arguments (same names, same
--    argument names, so PostgREST calls are unchanged); field_path gains p_gate (the door used for a room).
-- 3. Terrain: circles (aotd.terrain) plus oriented boxes (aotd.terrain_box), both read through (zone, x) btree
--    ranges, so a segment touches only nearby rows at ~150k obstacles. Tolerance is relative to the coordinates.
-- 4. Doors are per building: aotd.room_gates has an id (a property id or a civic id) and an index.
-- 5. Property: aotd.city_plots (generated catalog), aotd.properties (one row per plot per server), buy / sell /
--    list / rent / modes / notice, all settled per real day (86,400 s, three times the per-shop-day amounts) inside settle_properties (and settle_shop). A new
--    character has no house; the store is the building it occupies.

-- ---------------------------------------------------------------------------------------------------
-- 1. Sizes
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.field_zones() returns text[]
language sql immutable set search_path = '' as $$
  select array['furrowfield','millbrook_downs','scarecrow_ridge','gillshade_glen','puffcap_thicket',
    'mycelmere_bog','tinker_terraces','slagstep_pass','whistling_shafts','foothill_lots',
    'tuskgrass_plains','truffle_barrows','thornback_mesa','dewdrop_isle','moonpetal_isle',
    'tidewick_reef','middling_wood','greying_fields','the_tollroad','haggler_flats',
    'wilted_orchard','rimefrost_hollows','icebox_steppe','coldstore_peaks','dustmarket_ruins',
    'markdown_mire','ashen_outlet','vanishing_quarter','grimstock_crater','the_endcap']
$$;
create or replace function aotd.is_field(z text) returns boolean
language sql immutable strict set search_path = '' as $$
  select z = any (aotd.field_zones())
$$;
-- js/scale.js: TOWN_HALF = [300, 240], FIELD_HALF = 640, PLAZA_R = 24.
create or replace function aotd.zone_bounds(z text) returns float8[]
language sql immutable set search_path = '' as $$
  select case when z = 'town' then array[300, 240]::float8[]
              when aotd.is_field(z) then array[640, 640]::float8[] end
$$;
create or replace function aotd.plaza_r() returns float8
language sql immutable set search_path = '' as $$ select 24::float8 $$;
-- The five race capitals and the Middling Wood (Brindlemarket's road) have a safe plaza around (0, 0).
create or replace function aotd.safe_plaza(z text) returns boolean
language sql immutable strict set search_path = '' as $$
  select z in ('furrowfield','gillshade_glen','tinker_terraces','tuskgrass_plains','dewdrop_isle','middling_wood')
$$;
-- The tangency slack, the same rule as js/nav.js slackAt: max(1e-5, |largest coordinate| * 2.4e-7).
create or replace function aotd.pos_eps(m float8) returns float8
language sql immutable strict set search_path = '' as $$ select greatest(1e-5, abs(m) * 2.4e-7) $$;
-- In bounds as nav.js `inside`: |x| <= half - pad, exactly.
create or replace function aotd.in_bounds(z text, x float8, y float8, pad float8 default 0) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(abs(x) <= b[1] - pad and abs(y) <= b[2] - pad, false)
    from (select aotd.zone_bounds(z) b) s
$$;
-- Largest obstacle extents the (zone, x) range queries widen by: circle radius, box half-diagonal.
create or replace function aotd.circle_max() returns float8 language sql immutable set search_path = '' as $$ select 12::float8 $$;
create or replace function aotd.box_max() returns float8 language sql immutable set search_path = '' as $$ select 24::float8 $$;

-- open_field: outdoors in a PvP-able field, outside a safe plaza. outdoor_field kept its old meaning (the five
-- capitals' plazas only); open_field also protects the Middling Wood plaza.
create or replace function aotd.outdoor_field(z text, x float8, y float8)
returns boolean language sql immutable strict set search_path = '' as $$
  select aotd.is_field(z) and aotd.in_bounds(z, x, y)
    and (z not in ('furrowfield','gillshade_glen','tinker_terraces','tuskgrass_plains','dewdrop_isle')
         or x*x + y*y > aotd.plaza_r()^2)
$$;
create or replace function aotd.open_field(z text, x float8, y float8)
returns boolean language sql immutable strict set search_path = '' as $$
  select aotd.outdoor_field(z, x, y) and (z <> 'middling_wood' or x*x + y*y > aotd.plaza_r()^2)
$$;

-- Duels: the same field list (no longer spelled out).
create or replace function aotd.duel_eligible(a aotd.characters, b aotd.characters, field text)
returns boolean language sql stable set search_path = '' as $$
  select a.user_id <> b.user_id and a.server_id = b.server_id
     and exists(select from aotd.servers s where s.id = a.server_id and s.ruleset = 'pvp')
     and a.zone = field and b.zone = field and aotd.is_field(field)
     and (a.pos_x - b.pos_x)^2 + (a.pos_z - b.pos_z)^2 <= 225
     and aotd.is_present(a.id) and aotd.is_present(b.id)
$$;

-- ---------------------------------------------------------------------------------------------------
-- 2. Positions in double precision
-- ---------------------------------------------------------------------------------------------------
drop trigger field_safety on aotd.characters;
alter table aotd.characters alter column pos_x type float8, alter column pos_y type float8, alter column pos_z type float8;
create trigger field_safety after update of zone,pos_x,pos_z on aotd.characters
for each row execute function aotd.exit_field();
alter table aotd.corpses alter column pos_x type float8, alter column pos_y type float8, alter column pos_z type float8;
alter table aotd.field_motion alter column x type float8, alter column z type float8;
alter table aotd.field_roads alter column door_x type float8, alter column door_z type float8,
  alter column x type float8, alter column z type float8;

-- ---------------------------------------------------------------------------------------------------
-- 3. Terrain, doors and spawns (filled by the generated world migration)
-- ---------------------------------------------------------------------------------------------------
alter table aotd.terrain drop constraint terrain_r_check;
alter table aotd.terrain add constraint terrain_r_check check (r > 0 and r <= 12);
create table aotd.terrain_box (
  zone text not null, x float8 not null, z float8 not null,
  hw float8 not null check (hw > 0), hd float8 not null check (hd > 0), rot float8 not null default 0,
  check (hw*hw + hd*hd <= 576)
);
create index terrain_box_by_zone on aotd.terrain_box(zone, x) include (z, hw, hd, rot);
alter table aotd.terrain_box enable row level security;
revoke all on aotd.terrain_box from public, anon, authenticated;

alter table aotd.room_gates add column id text;
create index room_gates_by_zone on aotd.room_gates(zone, x) include (z, kind, id);
create unique index room_gates_id on aotd.room_gates(zone, id) where id is not null;

create table aotd.zone_spawns (zone text primary key, x float8 not null, z float8 not null);
alter table aotd.zone_spawns enable row level security;
revoke all on aotd.zone_spawns from public, anon, authenticated;

-- Where a zone respawns a body (and where a broken save resets to). Data first, then the old defaults.
create or replace function aotd.spawn_point(p_zone text) returns float8[]
language sql stable set search_path = '' as $$
  select coalesce((select array[s.x, s.z] from aotd.zone_spawns s where s.zone = p_zone),
    case when p_zone = 'town' then array[0, 2]::float8[] when aotd.safe_plaza(p_zone) then array[0, 4]::float8[]
         else array[0, 0]::float8[] end)
$$;
create or replace function aotd.race_zone(p_race text) returns text
language sql immutable set search_path = '' as $$
  select case p_race when 'hearthfolk' then 'furrowfield' when 'mosskin' then 'gillshade_glen'
    when 'brassborn' then 'tinker_terraces' when 'tuskling' then 'tuskgrass_plains' else 'dewdrop_isle' end
$$;

-- Distance from the segment a + t u (t in [0, 1]) to the rectangle [-hw, hw] x [-hd, hd]; 0 when they meet.
-- js/nav.js segRectDist, step for step.
create or replace function aotd.seg_rect_dist(ax float8, az float8, ux float8, uz float8, hw float8, hd float8)
returns float8 language plpgsql immutable strict set search_path = '' as $$
declare
  t0 float8 := 0; t1 float8 := 1; meet boolean := true; pp float8[]; qq float8[]; r float8;
  d float8; uu float8; t float8; e float8; cx float8; cz float8;
begin
  pp := array[-ux, ux, -uz, uz]; qq := array[ax + hw, hw - ax, az + hd, hd - az];
  for i in 1..4 loop
    if pp[i] = 0 then
      if qq[i] < 0 then meet := false; exit; end if;
    else
      r := qq[i] / pp[i];
      if pp[i] < 0 then
        if r > t1 then meet := false; exit; end if;
        if r > t0 then t0 := r; end if;
      else
        if r < t0 then meet := false; exit; end if;
        if r < t1 then t1 := r; end if;
      end if;
    end if;
  end loop;
  if meet then return 0; end if;
  d := least(sqrt((ax - greatest(-hw, least(hw, ax)))^2 + (az - greatest(-hd, least(hd, az)))^2),
             sqrt((ax + ux - greatest(-hw, least(hw, ax + ux)))^2 + (az + uz - greatest(-hd, least(hd, az + uz)))^2));
  uu := ux*ux + uz*uz;
  if uu > 0 then
    for k in 0..3 loop
      cx := case when k < 2 then hw else -hw end; cz := case when k % 2 = 0 then hd else -hd end;
      t := greatest(0, least(1, ((cx - ax)*ux + (cz - az)*uz) / uu));
      e := sqrt((ax + t*ux - cx)^2 + (az + t*uz - cz)^2);
      if e < d then d := e; end if;
    end loop;
  end if;
  return d;
end;
$$;

-- An oriented box (centre cx,cz, half extents hw,hd, rot as three.js rotation.y) against the segment A-B, as
-- js/nav.js: a rounded rectangle of radius pad, entered by more than the slack (full slack when the nearest point
-- of the segment is its start, else half); with no pad the segment must get inside the box by the slack.
create or replace function aotd.seg_box_blocked(ax float8, az float8, bx float8, bz float8,
  cx float8, cz float8, hw float8, hd float8, rot float8, pad float8, slack float8)
returns boolean language plpgsql immutable strict set search_path = '' as $$
declare
  c float8 := cos(rot); s float8 := sin(rot);
  px float8 := ax - cx; pz float8 := az - cz; dx float8 := bx - ax; dz float8 := bz - az;
  lx float8 := px*c - pz*s; lz float8 := px*s + pz*c;
  ux float8 := dx*c - dz*s; uz float8 := dx*s + dz*c;
  d float8; d0 float8; m float8;
begin
  d := aotd.seg_rect_dist(lx, lz, ux, uz, hw, hd);
  d0 := sqrt((lx - greatest(-hw, least(hw, lx)))^2 + (lz - greatest(-hd, least(hd, lz)))^2);
  m := pad - case when d0 <= d + 1e-12 then slack else slack / 2 end;
  if m > 0 then return d < m; end if;
  return hw + m > 0 and hd + m > 0 and aotd.seg_rect_dist(lx, lz, ux, uz, hw + m, hd + m) = 0;
end;
$$;

-- A segment is clear when both ends are in bounds (with the body's pad) and no circle or box blocks it, by the
-- rule of js/nav.js outdoorSurface. Both obstacle tables are read through a (zone, x) range widened by the largest
-- extent, so a segment touches only nearby rows.
create or replace function aotd.segment_clear(area text, ax float8, az float8, bx float8, bz float8, body boolean)
returns boolean language sql stable strict set search_path = '' as $$
  with k as (
    select bx-ax dx, bz-az dz, (bx-ax)^2+(bz-az)^2 len2,
      case when body and area <> 'town' then 0.4 else 0.0 end as pad,
      aotd.pos_eps(greatest(abs(ax),abs(az),abs(bx),abs(bz))) slack,
      aotd.zone_bounds(area) hb
  )
  select hb is not null
    and greatest(abs(ax),abs(bx)) <= hb[1]-pad and greatest(abs(az),abs(bz)) <= hb[2]-pad
    and not exists(
      select from aotd.terrain b
      cross join lateral (select case when len2>0 then
        greatest(0,least(1,((b.x-ax)*dx+(b.z-az)*dz)/len2)) else 0 end as u) q
      where b.zone=area
        and b.x between least(ax,bx)-aotd.circle_max()-pad and greatest(ax,bx)+aotd.circle_max()+pad
        and b.z between least(az,bz)-aotd.circle_max()-pad and greatest(az,bz)+aotd.circle_max()+pad
        and (b.x-ax-q.u*dx)^2 + (b.z-az-q.u*dz)^2
            < (b.r+pad-case when q.u=0 then slack else slack/2 end)^2)
    and not exists(
      select from aotd.terrain_box b
      where b.zone=area
        and b.x between least(ax,bx)-aotd.box_max()-pad and greatest(ax,bx)+aotd.box_max()+pad
        and b.z between least(az,bz)-aotd.box_max()-pad and greatest(az,bz)+aotd.box_max()+pad
        and aotd.seg_box_blocked(ax,az,bx,bz,b.x,b.z,b.hw,b.hd,b.rot,pad,slack))
  from k
$$;

-- The door of a private room: by id when the client names it, else the nearest of a matching kind, within 9 m.
-- A store or a visit uses any building door (and the old 'shop' / 'visit' doors).
create or replace function aotd.find_gate(p_zone text, p_kind text, p_gate text, p_x float8, p_z float8)
returns aotd.room_gates language sql stable set search_path = '' as $$
  select g.* from aotd.room_gates g
   where g.zone = p_zone
     and g.kind = any (case when p_kind in ('shop','visit') then array['shop','visit','building'] else array[p_kind] end)
     and (p_gate is null or g.id = p_gate)
     and g.x between p_x - 9 and p_x + 9
     and (g.x - p_x)^2 + (g.z - p_z)^2 <= 81
   order by (g.x - p_x)^2 + (g.z - p_z)^2 limit 1
$$;

-- ---------------------------------------------------------------------------------------------------
-- 4. Movement RPCs, recreated with float8 coordinates (bodies as before, literals replaced)
-- ---------------------------------------------------------------------------------------------------
drop function aotd.field_heartbeat(uuid,text,real,real,boolean);
drop function aotd.field_move(uuid,text,real,real,boolean,text);
drop function aotd.field_path(uuid,text,real,real,boolean,text,jsonb);
drop function aotd.apply_field_move(uuid,text,real,real,boolean,text);
drop function aotd.register_field(uuid,text,real,real,boolean);
drop function aotd.heartbeat(uuid,real,real,real,text);
drop function aotd.seat_heartbeat(uuid,real,real,real,text);

-- The original heartbeat (the seat refresh). Internal.
create function aotd.seat_heartbeat(p_character uuid, p_x float8, p_y float8, p_z float8, p_zone text default null) returns jsonb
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

-- A normal heartbeat refreshes the seat but cannot set a PvP location.
create function aotd.heartbeat(p_character uuid, p_x float8, p_y float8, p_z float8, p_zone text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c aotd.characters := aotd.mine(p_character);
begin
  if exists(select from aotd.servers where id=c.server_id and ruleset='pvp') then
    return aotd.seat_heartbeat(p_character,null,null,null,null);
  end if;
  return aotd.seat_heartbeat(p_character,p_x,p_y,p_z,p_zone);
end;
$$;

-- Internal registration (was field_heartbeat), only called with validated coordinates.
create function aotd.register_field(p_character uuid, p_zone text, p_x float8, p_z float8, p_warned boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz;
  eligible boolean;
begin
  perform aotd.heartbeat(p_character,p_x,0,p_z,coalesce(nullif(p_zone,''),'town'));
  t := clock_timestamp();
  eligible := p_warned is true and aotd.open_field(p_zone,p_x,p_z) is true and
    exists(select from aotd.characters c join aotd.servers s on s.id = c.server_id
            where c.id = p_character and s.ruleset = 'pvp');
  if eligible then
    insert into aotd.field_players as fp(id,zone,entered_at,seen_at)
    values (p_character,p_zone,t,t)
    on conflict(id) do update set
      entered_at=case when fp.zone=p_zone and fp.seen_at > t-interval '5 seconds'
                      then fp.entered_at else t end,
      seen_at=t, zone=p_zone;
    -- Once a chase is broken (15 m), walking back into range requires a fresh attack.
    update aotd.field_pairs set separated_at=t where id in (
      select p.id from aotd.field_pairs p join aotd.characters o
        on o.id = case when p.a=p_character then p.b else p.a end
      where p_character in (p.a,p.b) and p.winner is null and p.separated_at is null
        and p.touched_at > t-interval '12 seconds'
        and (o.pos_x-p_x)^2 + (o.pos_z-p_z)^2 > 225
      order by p.id for update of p
    );
  else
    update aotd.field_players set zone=null where id=p_character and zone is not null;
  end if;
  return jsonb_build_object('ok',true,'eligible',eligible);
end;
$$;

-- Seat, warning, road, ability and speed checks (was field_move). Internal: field_path validates the walk.
create function aotd.apply_field_move(p_character uuid,p_zone text,p_x float8,p_z float8,p_warned boolean,p_move text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c aotd.characters;
  m aotd.field_motion;
  road aotd.field_roads;
  f aotd.field_players;
  t timestamptz;
  dest text := coalesce(nullif(p_zone,''),'town');
  private_room boolean := dest in ('shop','dungeon','visit','duel');
  x float8 := p_x;
  z float8 := p_z;
  dist float8;
  available float8;
  dash record;
  hot boolean;
  reason text;
  result jsonb;
  anchor jsonb;
  slot_key text;
  has_rocks boolean;
  sp float8[];
begin
  perform 1 from aotd.presence where user_id=auth.uid() for update;
  c:=aotd.mine(p_character,true);
  if not exists(select from aotd.servers where id=c.server_id and ruleset='pvp') then
    return aotd.register_field(c.id,p_zone,p_x,p_z,false);
  end if;
  if not exists(select from aotd.presence where user_id=c.user_id and server_id=c.server_id
      and character_id=c.id and heartbeat_at>now()-interval '2 minutes') then
    raise exception 'rejoin the server before moving' using errcode='PT409';
  end if;
  select * into m from aotd.field_motion where id=c.id;
  select * into f from aotd.field_players where id=c.id;
  t:=clock_timestamp();
  hot:=f.combat_at>t-interval '12 seconds' and f.hp>0 and exists (
    select from aotd.field_pairs p join aotd.field_players o
      on o.id=case when p.a=c.id then p.b else p.a end
    where c.id in (p.a,p.b) and p.winner is null and p.separated_at is null
      and p.zone=f.zone and p.zone=o.zone and o.hp>0
      and p.touched_at>t-interval '12 seconds' and o.seen_at>t-interval '5 seconds'
      and p.touched_at>=greatest(f.entered_at,o.entered_at)
  );
  if m.id is null then
    -- New characters store a race name. Existing players keep their last server save once (if it is inside the
    -- zone's bounds), then all reconnects use the durable movement row.
    m.id:=c.id; m.at_time:=t; m.credit:=3;
    if (c.zone='town' or aotd.is_field(c.zone)) and aotd.in_bounds(c.zone,c.pos_x,c.pos_z) then
      m.zone:=c.zone; m.x:=c.pos_x; m.z:=c.pos_z;
    else
      m.zone:=aotd.race_zone(c.race);
      sp:=aotd.spawn_point(m.zone); m.x:=sp[1]; m.z:=sp[2];
    end if;
  end if;
  available:=least(8.0,m.credit+9.5*greatest(0,extract(epoch from t-m.at_time)));
  if p_move in ('rock_set0','rock_set1','rock_start0','rock_start1','rock_jump') then
    has_rocks:=exists(select from aotd.items i where i.owner_id=c.id and i.container='equip'
      and i.base='trinket' and i.rarity='legendary' and i.name='Pocket Rock, Other Pocket Rock');
    if not has_rocks or hot or private_room or f.combat_at>t-interval '10 seconds' then
      return jsonb_build_object('ok',false,'reason','rocks','zone',m.zone,'x',m.x,'z',m.z,'eligible',false);
    end if;
  end if;
  if private_room then
    -- An instance has its own coordinates. Leave the outdoor anchor at the entrance and require proximity
    -- before dropping the combat lease. Doors (capital buildings, field stores, dungeons) are room_gates rows.
    if m.zone<>'town' and (hot or dest='duel' or (aotd.find_gate(m.zone,dest,null,m.x,m.z)).kind is null)
    then reason:='entrance'; end if;
    dest:=m.zone; x:=m.x; z:=m.z; p_warned:=false;
  elsif x is null or z is null or not aotd.in_bounds(dest,x,z) then
    reason:='bounds';
  elsif p_move='rock_jump' then
    anchor:=m.path->'to';
    if (dest=anchor->>'zone' and abs(x-(anchor->>'x')::float8)<0.01 and abs(z-(anchor->>'z')::float8)<0.01
        and (m.path->>'start')::timestamptz between t-interval '20 seconds' and t-interval '5 seconds'
        and (m.rock_ready is null or m.rock_ready<=t)) is not true then
      reason:='path';
    else
      m.rock_ready:=t+interval '30 minutes';
      m.path:=null;
      available:=3;
    end if;
  elsif dest='town' and c.last_killed_at>t-interval '60 seconds'
      and c.last_killed_at is distinct from m.used_death
      and (x-(aotd.spawn_point('town'))[1])^2+(z-(aotd.spawn_point('town'))[2])^2<=16 then
    m.used_death:=c.last_killed_at;
    available:=3;
  elsif dest<>m.zone then
    select * into road from aotd.field_roads where origin=m.zone and destination=dest;
    if not found or (x-road.x)^2+(z-road.z)^2>9 or
       (hot and (m.x-road.door_x)^2+(m.z-road.door_z)^2>49) then
      reason:='road';
    else
      available:=3;
    end if;
  elsif dest='town' then
    available:=3;
  else
    dist:=sqrt((x-m.x)^2+(z-m.z)^2);
    sp:=aotd.spawn_point(dest);
    if dist>available and p_move='respawn' and not hot and (m.respawn_until is null or m.respawn_until<=t)
       and (x-sp[1])^2+(z-sp[2])^2<=4 then
      m.respawn_until:=t+interval '30 seconds';
      available:=3;
    elsif dist>available and p_move is not null and not hot and (m.dash_until is null or m.dash_until<=t) then
      select * into dash from (values
        ('bouncer','bum_rush',15,18.5,18), ('butcher','rush_the_counter',15,18.5,22),
        ('stocker','back_stock',6,11,12), ('hexer','return_policy',15,13,20),
        ('auditor','paper_trail',15,12,22)
      ) as skills(cls,ability,unlock,metres,cd) where cls=c.class and ability=p_move and unlock<=c.level;
      if found and dist<=dash.metres+least(available,4.0) then
        available:=greatest(0,available-greatest(0,dist-dash.metres));
        m.dash_until:=t+make_interval(secs=>dash.cd);
      else reason:='speed'; end if;
    elsif dist>available then
      reason:='speed';
    else
      available:=available-dist;
    end if;
  end if;
  if not private_room and p_warned is not true and aotd.open_field(dest,x,z)
     and f.zone is not null and f.seen_at>t-interval '5 seconds' then
    reason:=coalesce(reason,'warning');
  end if;
  if m.path is not null and (private_room or dest<>m.zone or hot or
      (x-(m.path->>'x')::float8)^2+(z-(m.path->>'z')::float8)^2>0.09) then
    m.path:=null;
  end if;
  if p_move in ('rock_set0','rock_set1','rock_start0','rock_start1') then
    slot_key:=right(p_move,1);
    if p_move in ('rock_set0','rock_set1') then
      m.path:=null;
      m.rocks:=coalesce(m.rocks,'{}') || jsonb_build_object(slot_key,jsonb_build_object('zone',dest,'x',x,'z',z));
    else
      anchor:=m.rocks->slot_key;
      if (dest=anchor->>'zone' and (x-(anchor->>'x')::float8)^2+(z-(anchor->>'z')::float8)^2<=36
          and m.rocks ? '0' and m.rocks ? '1' and (m.rock_ready is null or m.rock_ready<=t)) is not true then
        reason:='path';
      else
        m.path:=jsonb_build_object('x',x,'z',z,'start',t,'to',m.rocks->(case slot_key when '0' then '1' else '0' end));
      end if;
    end if;
  end if;
  if reason is not null then
    return jsonb_build_object('ok',false,'eligible',false,'zone',m.zone,'x',m.x,'z',m.z,'reason',reason);
  end if;

  insert into aotd.field_motion(id,zone,x,z,at_time,credit,dash_until,respawn_until,used_death,rocks,path,rock_ready)
    values(c.id,dest,x,z,t,available,m.dash_until,m.respawn_until,m.used_death,m.rocks,m.path,m.rock_ready)
    on conflict(id) do update set zone=excluded.zone,x=excluded.x,z=excluded.z,
      at_time=excluded.at_time,credit=excluded.credit,dash_until=excluded.dash_until,
      respawn_until=excluded.respawn_until,used_death=excluded.used_death,
      rocks=excluded.rocks,path=excluded.path,rock_ready=excluded.rock_ready;
  update aotd.characters set zone=dest,pos_x=x,pos_z=z,pos_y=0 where id=c.id;
  result:=aotd.register_field(c.id,dest,x,z,p_warned);
  return result || jsonb_build_object('zone',dest,'x',x,'z',z);
end;
$$;

-- The public walk: every bend of the travelled polyline is swept against the terrain. p_gate names the door of
-- a private room (a property id or a civic id); without it the nearest matching door within 9 m is used.
create function aotd.field_path(p_character uuid,p_zone text,p_x float8,p_z float8,p_warned boolean,
                               p_move text,p_points jsonb,p_gate text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c aotd.characters;
  m aotd.field_motion;
  after_move aotd.field_motion;
  room aotd.room_gates;
  dest text:=coalesce(nullif(p_zone,''),'town');
  private_room boolean:=dest in ('shop','visit','duel','dungeon');
  from_zone text;
  ox float8; oz float8;
  ax float8; az float8; bx float8; bz float8;
  metres float8:=0; extra float8; room_entry jsonb;
  pt jsonb;
  sp float8[];
  reason text;
  result jsonb;
begin
  perform 1 from aotd.presence where user_id=auth.uid() for update;
  c:=aotd.mine(p_character,true);
  if not exists(select from aotd.servers where id=c.server_id and ruleset='pvp') then
    return aotd.apply_field_move(c.id,p_zone,p_x,p_z,p_warned,p_move);
  end if;
  if not exists(select from aotd.presence where user_id=c.user_id and character_id=c.id
    and server_id=c.server_id and heartbeat_at>now()-interval '2 minutes') then
    raise exception 'rejoin the server before moving' using errcode='PT409';
  end if;
  select * into m from aotd.field_motion where id=c.id;
  from_zone:=coalesce(m.zone,c.zone);
  ox:=coalesce(m.x,c.pos_x);
  oz:=coalesce(m.z,c.pos_z);
  if aotd.walk_clear(from_zone,ox,oz,ox,oz) is not true then
    -- Race-name markers and saves in solid geometry both resolve to the zone's open spawn.
    if from_zone<>'town' and not aotd.is_field(from_zone) then from_zone:=aotd.race_zone(c.race); end if;
    sp:=aotd.spawn_point(from_zone); ox:=sp[1]; oz:=sp[2];
    if not aotd.walk_clear(from_zone,ox,oz,ox,oz) then raise exception 'blocked map spawn'; end if;
    update aotd.field_motion set zone=from_zone,x=ox,z=oz,credit=3,at_time=clock_timestamp(),
      room_exit=null,path=null where id=c.id returning * into m;
    update aotd.characters set zone=from_zone,pos_x=ox,pos_z=oz where id=c.id;
    update aotd.field_players set zone=null where id=c.id;
  end if;
  p_points:=coalesce(p_points,'[]'::jsonb);
  if jsonb_typeof(p_points)<>'array' then reason:='terrain';
  elsif jsonb_array_length(p_points)>32 or pg_column_size(p_points)>8192 then reason:='terrain';
  elsif private_room then
    -- Keep only an entrance-derived return anchor: the door's exit point.
    room:=aotd.find_gate(from_zone,dest,p_gate,ox,oz);
    -- The walk is checked to the exit point when it is next to the door (a building's step), else to the door.
    if room.kind is null or jsonb_array_length(p_points)>0 or not aotd.walk_clear(from_zone,ox,oz,
         case when (coalesce(room.exit_x,room.x)-room.x)^2+(coalesce(room.exit_z,room.z)-room.z)^2<=9 then coalesce(room.exit_x,room.x) else room.x end,
         case when (coalesce(room.exit_x,room.x)-room.x)^2+(coalesce(room.exit_z,room.z)-room.z)^2<=9 then coalesce(room.exit_z,room.z) else room.z end)
    then reason:='entrance';
    else room_entry:=jsonb_build_object('x',coalesce(room.exit_x,room.x),'z',coalesce(room.exit_z,room.z)); end if;
  end if;
  if reason is not null then
    return jsonb_build_object('ok',false,'reason',reason,'zone',from_zone,'x',ox,'z',oz,'eligible',false);
  end if;

  begin
    result:=aotd.apply_field_move(c.id,p_zone,p_x,p_z,p_warned,p_move);
    if (result->>'ok')::boolean is not true then return result; end if;
    if private_room then
      update aotd.field_motion set room_exit=room_entry where id=c.id;
      return result;
    end if;
    select * into strict after_move from aotd.field_motion where id=c.id;
    ax:=ox; az:=oz;
    sp:=aotd.spawn_point(dest);
    if after_move.rock_ready is distinct from m.rock_ready then
      ax:=after_move.x; az:=after_move.z;
    elsif after_move.used_death is distinct from m.used_death then
      sp:=aotd.spawn_point('town'); ax:=sp[1]; az:=sp[2];
    elsif after_move.respawn_until is distinct from m.respawn_until then
      ax:=sp[1]; az:=sp[2];
    elsif p_move='respawn' and from_zone=dest and dest<>'town' and p_x=sp[1] and p_z=sp[2]
      and (m.respawn_until is null or m.respawn_until<=after_move.at_time)
      and not exists(select from aotd.field_players where id=c.id
                     and combat_at>after_move.at_time-interval '12 seconds') then
      ax:=p_x; az:=p_z;
      update aotd.field_motion set respawn_until=after_move.at_time+interval '30 seconds' where id=c.id;
    elsif from_zone<>dest then
      select r.x,r.z into strict ax,az from aotd.field_roads r
        where r.origin=from_zone and r.destination=dest;
    elsif m.room_exit->>'x' is not null and
      ((m.room_exit->>'x')::float8-p_x)^2+((m.room_exit->>'z')::float8-p_z)^2<=4 then
      ax:=(m.room_exit->>'x')::float8; az:=(m.room_exit->>'z')::float8;
    end if;
    if (ax<>ox or az<>oz or from_zone<>dest) and jsonb_array_length(p_points)>0 then
      raise exception 'unexpected path after travel' using errcode='PT422';
    end if;
    for pt in select value from jsonb_array_elements(p_points || jsonb_build_array(
          jsonb_build_array(after_move.x,after_move.z)))
    loop
      if jsonb_typeof(pt)<>'array' or jsonb_typeof(pt->0) is distinct from 'number'
         or jsonb_typeof(pt->1) is distinct from 'number' or pt->2 is not null then
        raise exception 'invalid segment' using errcode='PT422';
      end if;
      bx:=(pt->>0)::float8; bz:=(pt->>1)::float8;
      if not aotd.walk_clear(dest,ax,az,bx,bz) then
        raise exception 'terrain' using errcode='PT422';
      end if;
      metres:=metres+sqrt((bx-ax)^2+(bz-az)^2);
      ax:=bx; az:=bz;
    end loop;

    if from_zone=dest and dest='town' then
      after_move.credit:=least(8,coalesce(m.credit,3)+
        9.5*greatest(0,extract(epoch from after_move.at_time-m.at_time)))-metres;
    else
      extra:=greatest(0,metres-sqrt((after_move.x-ox)^2+(after_move.z-oz)^2));
      after_move.credit:=after_move.credit-extra;
    end if;
    if after_move.credit < -aotd.pos_eps(8) then
      reason:='speed';
      raise exception 'movement budget' using errcode='PT422';
    end if;
    if m.room_exit is not null or dest='town' or extra>0 then
      update aotd.field_motion set room_exit=null,credit=greatest(0,after_move.credit) where id=c.id;
    end if;
    return result;
  exception when sqlstate 'PT422' or numeric_value_out_of_range then
    return jsonb_build_object('ok',false,'reason',coalesce(reason,'terrain'),
      'zone',from_zone,'x',ox,'z',oz,'eligible',false);
  end;
end;
$$;

create function aotd.field_move(p_character uuid,p_zone text,p_x float8,p_z float8,p_warned boolean,p_move text)
returns jsonb language sql security definer set search_path = '' as $$
  select aotd.field_path(p_character,p_zone,p_x,p_z,p_warned,p_move,'[]',null)
$$;
create function aotd.field_heartbeat(p_character uuid,p_zone text,p_x float8,p_z float8,p_warned boolean)
returns jsonb language sql security definer set search_path = '' as $$
  select aotd.field_path(p_character,p_zone,p_x,p_z,p_warned,null,'[]',null)
$$;

revoke all on function aotd.seat_heartbeat(uuid,float8,float8,float8,text),
  aotd.register_field(uuid,text,float8,float8,boolean),
  aotd.apply_field_move(uuid,text,float8,float8,boolean,text) from public, anon, authenticated;
revoke all on function aotd.heartbeat(uuid,float8,float8,float8,text),
  aotd.field_path(uuid,text,float8,float8,boolean,text,jsonb,text),
  aotd.field_move(uuid,text,float8,float8,boolean,text),
  aotd.field_heartbeat(uuid,text,float8,float8,boolean) from public, anon;
grant execute on function aotd.heartbeat(uuid,float8,float8,float8,text),
  aotd.field_path(uuid,text,float8,float8,boolean,text,jsonb,text),
  aotd.field_move(uuid,text,float8,float8,boolean,text),
  aotd.field_heartbeat(uuid,text,float8,float8,boolean) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------
-- 5. Property: schema
-- ---------------------------------------------------------------------------------------------------
-- The rules, also read by the client from server_list().config.property.
insert into aotd.config (key, value) values ('property',
  '{"property_day": 86400, "day_mult": 3, "shop_day": 1200, "tax": 0.002, "npc_share": 0.7, "sell_back": 0.6, "evict_after": 3, "notice_days": 1, "repossess_after": 3, "max_catchup": 7, "first_days_paid": 1, "max_owned": 12, "starter_days": 7}'::jsonb)
on conflict (key) do update set value = excluded.value;
create or replace function aotd.prop_rule(p_key text) returns float8
language sql stable security definer set search_path = '' as $$
  select (value ->> p_key)::float8 from aotd.config where key = 'property'
$$;

-- Every city plot, generated from js/city.js buildCity() (next migration).
create table aotd.city_plots (
  prop_id   text primary key check (prop_id ~ '^[a-z0-9_]{1,40}$'),
  city      text not null,
  zone      text not null,
  name      text not null check (char_length(name) between 1 and 60),
  district  text,
  tier      text not null check (tier in ('stall','small','medium','large','grand')),
  price     bigint not null check (price between 1 and 1000000000000),
  rent_day  bigint not null check (rent_day between 1 and 1000000000),
  grid_w    int not null check (grid_w between 8 and 64),     -- a store's floor (js/city.js TIERS); 64 since 20261221100000
  grid_h    int not null check (grid_h between 8 and 64),
  x float8 not null, z float8 not null, door_x float8 not null, door_z float8 not null
);
create index city_plots_city on aotd.city_plots(city);

-- One row per plot per server. owner_id null: the city owns it. occupant_id: the character whose store is
-- inside (the owner in mode 'owner', else a tenant renting from the city or the owner).
create table aotd.properties (
  server_id     bigint not null references aotd.servers(id) on delete cascade,
  prop_id       text not null references aotd.city_plots(prop_id),
  owner_id      uuid references aotd.characters(id) on delete set null,
  occupant_id   uuid references aotd.characters(id) on delete set null,
  mode          text not null default 'city' check (mode in ('city','empty','npc','player_rent','owner')),
  npc_name      text,
  asking_rent   bigint check (asking_rent between 1 and 1000000000),
  asking_price  bigint check (asking_price between 1 and 1000000000000),
  tenant_since  timestamptz,
  rent_credit   int not null default 0 check (rent_credit between 0 and 72),
  unpaid_days   int not null default 0 check (unpaid_days >= 0),
  tax_unpaid    int not null default 0 check (tax_unpaid >= 0),
  notice_at     timestamptz,
  bought_at     timestamptz,
  settled_at    timestamptz not null default now(),
  primary key (server_id, prop_id)
);
create unique index properties_occupant on aotd.properties(occupant_id) where occupant_id is not null;
create index properties_owner on aotd.properties(owner_id) where owner_id is not null;
alter table aotd.city_plots enable row level security;
alter table aotd.properties enable row level security;
revoke all on aotd.city_plots, aotd.properties from public, anon, authenticated;

-- One-time steps (the save conversion).
create table aotd.applied_steps (step text primary key, at timestamptz not null default now());
alter table aotd.applied_steps enable row level security;
revoke all on aotd.applied_steps from public, anon, authenticated;

-- A store is open while it sits in a building.
alter table aotd.houses add column property_id text;
alter table aotd.houses add constraint houses_property foreign key (server_id, property_id)
  references aotd.properties(server_id, prop_id);
create unique index houses_by_property on aotd.houses(server_id, property_id) where property_id is not null;
-- Why a store closed, told to the player once (load_character.closed_store).
alter table aotd.houses add column closed_property text, add column closed_reason text
  check (closed_reason in ('evicted','notice','repossessed','sold','left')),
  add column closed_at timestamptz, add column closed_message text;

-- Auntie Brindle's corner stall: once per character, ever.
create table aotd.starter_claims (
  character_id uuid primary key references aotd.characters(id) on delete cascade,
  server_id bigint not null references aotd.servers(id) on delete cascade,
  prop_id text not null,
  claimed_at timestamptz not null default now()
);
alter table aotd.starter_claims enable row level security;
revoke all on aotd.starter_claims from public, anon, authenticated;

-- Every server has every plot, also ones join_server makes later.
create or replace function aotd.seed_properties(p_server bigint) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  insert into aotd.properties (server_id, prop_id) select p_server, k.prop_id from aotd.city_plots k
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
create or replace function aotd.servers_seed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform aotd.seed_properties(new.id);
  return null;
end;
$$;
create trigger servers_seed after insert on aotd.servers for each row execute function aotd.servers_seed();

-- ---------------------------------------------------------------------------------------------------
-- 6. Property: internals. Lock order everywhere: properties (by prop_id), then houses, then characters (by id).
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.lock_chars(p_ids uuid[]) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform 1 from aotd.characters where id = any (p_ids) order by id for update;
end;
$$;
create or replace function aotd.lock_props(p_server bigint, p_ids text[]) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform 1 from aotd.properties where server_id = p_server and prop_id = any (p_ids) order by prop_id for update;
end;
$$;
create or replace function aotd.lock_owners(p_ids uuid[]) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform 1 from aotd.houses where character_id = any (p_ids) order by id for update;
  perform aotd.lock_chars(p_ids);
end;
$$;

create or replace function aotd.prop_json(p aotd.properties) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.prop_id, 'city', k.city, 'zone', k.zone, 'name', k.name, 'district', k.district, 'tier', k.tier,
    'price', k.price, 'rent_day', k.rent_day, 'grid', jsonb_build_array(k.grid_w, k.grid_h),
    'door', jsonb_build_array(k.door_x, k.door_z),
    'mode', p.mode, 'owner_id', p.owner_id, 'owner_name', o.name,
    'occupant_id', p.occupant_id, 'occupant_name', t.name,
    'occupant', case when p.mode = 'npc' then 'npc' when p.occupant_id is null then null
                     when p.occupant_id = p.owner_id then 'owner' else 'tenant' end,
    'npc_name', p.npc_name, 'house_id', h.id, 'store_name', coalesce(h.name, case when p.mode = 'npc' then p.npc_name end),
    'for_sale', (p.owner_id is null and p.occupant_id is null) or (p.owner_id is not null and p.asking_price is not null),
    'sale_price', case when p.owner_id is null then k.price else p.asking_price end,
    'for_rent', p.occupant_id is null and (p.mode = 'city' or (p.mode = 'player_rent' and p.asking_rent is not null)),
    'rent', case p.mode when 'city' then k.rent_day when 'player_rent' then p.asking_rent end,
    'rent_per_day', (case p.mode when 'city' then k.rent_day when 'player_rent' then p.asking_rent end) * aotd.prop_rule('day_mult')::bigint,
    'tax_per_day', greatest(1, aotd.jround(k.price * aotd.prop_rule('tax') * aotd.prop_rule('day_mult'))),
    'tenant_since', p.tenant_since, 'notice_at', p.notice_at,
    'evict_at', p.notice_at + make_interval(secs => aotd.prop_rule('property_day') * aotd.prop_rule('notice_days')),
    'mine', case when o.user_id = auth.uid() then 'owner' when t.user_id = auth.uid() then 'tenant' end,
    'unpaid_days', case when auth.uid() in (o.user_id, t.user_id) then p.unpaid_days end,
    'rent_credit', case when auth.uid() in (o.user_id, t.user_id) then p.rent_credit end,
    'asking_rent', case when auth.uid() in (o.user_id, t.user_id) then p.asking_rent end,
    'asking_price', case when auth.uid() in (o.user_id, t.user_id) then p.asking_price end,
    'settled_at', case when auth.uid() in (o.user_id, t.user_id) then p.settled_at end,
    'next_day_at', case when auth.uid() in (o.user_id, t.user_id)
                        then p.settled_at + make_interval(secs => aotd.prop_rule('property_day')) end)
  from aotd.city_plots k
  left join aotd.characters o on o.id = p.owner_id
  left join aotd.characters t on t.id = p.occupant_id
  left join aotd.houses h on h.server_id = p.server_id and h.property_id = p.prop_id
  where k.prop_id = p.prop_id
$$;

-- Close a store (the building is left or lost). Fixtures, stock and staff stay with the house.
create or replace function aotd.close_store(p_character uuid, p_reason text default 'left') returns void
language sql volatile security definer set search_path = '' as $$
  update aotd.houses set closed_property = property_id, property_id = null, closed_reason = p_reason, closed_at = now(),
         closed_message = case p_reason
           when 'evicted' then 'Three days of rent went unpaid and the landlord changed the locks.'
           when 'notice' then 'Your landlord''s notice ran out and you had to move out.'
           when 'repossessed' then 'Three days of property tax went unpaid and the city took the building back.'
           when 'sold' then 'You sold the building your store was in.'
           else 'You gave up the building your store was in.' end
          || ' Your fixtures, staff and stock wait packed up until you rent or buy again.'
   where character_id = p_character and property_id is not null
$$;

-- Open (or move) the character's store into a building. Makes the house with a starter kit the first time.
-- Fixtures that do not fit the building's grid come down: stock to the bag (bank when full), cost refunded.
-- The caller has locked the property rows, the house and the character, and cleared the old occupancy.
create or replace function aotd.open_store(p_character uuid, p_server bigint, p_prop text) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_k aotd.city_plots; v_h aotd.houses; v_c aotd.characters;
  v_f record; v_l aotd.listings; v_slot smallint; v_where text; v_refund bigint := 0; v_plot int;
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
    insert into aotd.fixtures (house_id, kind, x, y, rot)
    values (v_h.id, 'shelf', 1, 1, 0), (v_h.id, 'checkout', v_k.grid_w - 3, v_k.grid_h - 2, 0);
    return v_h.id;
  end if;
  for v_f in
    select f.id, k.cost, f.x + (case when f.rot in (90, 270) then k.h else k.w end) as x1,
           f.y + (case when f.rot in (90, 270) then k.w else k.h end) as y1
      from aotd.fixtures f join aotd.fixture_kinds k on k.id = f.kind where f.house_id = v_h.id order by f.id
  loop
    continue when v_f.x1 <= v_k.grid_w and v_f.y1 <= v_k.grid_h;
    for v_l in select * from aotd.listings where fixture_id = v_f.id order by id loop
      v_where := 'bag'; v_slot := aotd.free_bag_slot(p_character);
      if v_slot is null then v_where := 'bank'; v_slot := aotd.free_bank_slot(p_character); end if;
      if v_slot is null then
        raise exception 'your bag and bank are too full to take down the fixtures that do not fit' using errcode = 'PT409';
      end if;
      delete from aotd.listings where id = v_l.id;
      update aotd.items set container = v_where, slot = v_slot where id = v_l.item_id;
    end loop;
    delete from aotd.fixtures where id = v_f.id;
    v_refund := v_refund + v_f.cost;
  end loop;
  update aotd.houses set grid_w = v_k.grid_w, grid_h = v_k.grid_h, property_id = p_prop,
         closed_property = null, closed_reason = null, closed_at = null, closed_message = null,
         last_settled_at = case when property_id is null then now() else last_settled_at end,
         wages_paid_at = case when property_id is null then now() else wages_paid_at end
   where id = v_h.id;
  if v_refund > 0 then
    update aotd.characters set gold = least(gold + v_refund, 1000000000000) where id = p_character;
  end if;
  return v_h.id;
end;
$$;

-- End the occupancy of a building (locked by the caller): the store inside closes. An owner's own building
-- becomes empty; a rented one stays the city's / stays listed for rent.
create or replace function aotd.vacate_property(p_server bigint, p_prop text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_p aotd.properties;
begin
  select * into v_p from aotd.properties where server_id = p_server and prop_id = p_prop;
  if v_p.occupant_id is null then return; end if;
  perform aotd.close_store(v_p.occupant_id);
  update aotd.properties set occupant_id = null, tenant_since = null, unpaid_days = 0, rent_credit = 0, notice_at = null,
         mode = case when mode = 'owner' then 'empty' else mode end
   where server_id = p_server and prop_id = p_prop;
end;
$$;

-- Settle whole real days of one building: the tenant's rent (to the owner, or to the city), the NPC tenant's
-- rent to the owner, the owner's property tax; then notice, eviction (3 unpaid days) and repossession (3 days
-- of unpaid tax). Days are real days (property_day, 86,400 s) at day_mult times the per-shop-day amounts.
-- At most max_catchup days are charged; the clock still moves over the rest.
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

-- Lock, settle and return a building (and settle the caller's current building too). Raises for unknown ids.
create or replace function aotd.prop_begin(p_c aotd.characters, p_prop text) returns aotd.properties
language plpgsql volatile security definer set search_path = '' as $$
declare v_old text; v_p aotd.properties;
begin
  select prop_id into v_old from aotd.properties where occupant_id = p_c.id;
  perform aotd.lock_props(p_c.server_id, array[p_prop, v_old]);
  if p_prop is null or not exists (select from aotd.properties where server_id = p_c.server_id and prop_id = p_prop) then
    raise exception 'no such building' using errcode = 'PT404';
  end if;
  perform aotd.lock_owners(array(select unnest(array[owner_id, occupant_id]) from aotd.properties
                                  where server_id = p_c.server_id and prop_id in (p_prop, v_old)) || p_c.id);
  perform aotd.settle_property(p_c.server_id, p_prop);
  if v_old is not null and v_old <> p_prop then perform aotd.settle_property(p_c.server_id, v_old); end if;
  select * into v_p from aotd.properties where server_id = p_c.server_id and prop_id = p_prop;
  return v_p;
end;
$$;

create or replace function aotd.prop_result(p_character uuid, p_server bigint, p_prop text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', true,
    'property', (select aotd.prop_json(p) from aotd.properties p where p.server_id = p_server and p.prop_id = p_prop),
    'gold', (select gold from aotd.characters where id = p_character),
    'store', (select aotd.house_json(h.id, true) from aotd.houses h where h.character_id = p_character and h.property_id is not null))
$$;

create or replace function aotd.npc_tenant_name(p_prop text) returns text
language sql immutable set search_path = '' as $$
  select (array['Madame Ledger','Old Tallow','The Brothers Bin','Widow Wicket','Corwin Crate','Hessa Hookline',
                'Pell the Pickler','Aunt Marrow','Gristle and Daughter','Mister Moth','Fenn Furlong','Nan Notch'])
         [1 + abs(hashtext(p_prop)) % 12]
$$;

-- ---------------------------------------------------------------------------------------------------
-- 7. Property: RPCs (contract in docs/MASSIVE-WORLD.md)
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.list_properties(p_server bigint, p_city text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not aotd.on_server(p_server) then raise exception 'join that server first' using errcode = 'PT403'; end if;
  return jsonb_build_object('server_id', p_server, 'city', p_city,
    'rules', (select value from aotd.config where key = 'property'),
    'properties', (select coalesce(jsonb_agg(aotd.prop_json(p) order by p.prop_id), '[]'::jsonb)
                     from aotd.properties p join aotd.city_plots k on k.prop_id = p.prop_id
                    where p.server_id = p_server and (p_city is null or k.city = p_city)));
end;
$$;

create or replace function aotd.buy_property(p_character uuid, p_property text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_p aotd.properties; v_price bigint; v_old text;
begin
  select prop_id into v_old from aotd.properties where occupant_id = v_c.id;
  v_p := aotd.prop_begin(v_c, p_property);
  if v_p.owner_id is not null or (v_p.occupant_id is not null and v_p.occupant_id <> v_c.id) then
    raise exception 'that building is not for sale' using errcode = 'PT409';
  end if;
  select price into v_price from aotd.city_plots where prop_id = p_property;
  if (select count(*) from aotd.properties where owner_id = v_c.id) >= aotd.prop_rule('max_owned') then
    raise exception 'you own as many buildings as one character can' using errcode = 'PT409';
  end if;
  select * into v_c from aotd.characters where id = v_c.id;
  if v_c.gold < v_price then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  update aotd.characters set gold = gold - v_price where id = v_c.id;
  if v_p.occupant_id = v_c.id then
    update aotd.properties set owner_id = v_c.id, mode = 'owner', tenant_since = null, rent_credit = 0, unpaid_days = 0,
           notice_at = null, tax_unpaid = 0, bought_at = now() where server_id = v_c.server_id and prop_id = p_property;
  elsif v_old is null then
    perform aotd.open_store(v_c.id, v_c.server_id, p_property);
    update aotd.properties set owner_id = v_c.id, mode = 'owner', occupant_id = v_c.id, tax_unpaid = 0, bought_at = now()
     where server_id = v_c.server_id and prop_id = p_property;
  else
    update aotd.properties set owner_id = v_c.id, mode = 'empty', tax_unpaid = 0, bought_at = now()
     where server_id = v_c.server_id and prop_id = p_property;
  end if;
  return aotd.prop_result(v_c.id, v_c.server_id, p_property);
end;
$$;

create or replace function aotd.sell_property(p_character uuid, p_property text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_p aotd.properties; v_refund bigint;
begin
  v_p := aotd.prop_begin(v_c, p_property);
  if v_p.owner_id is distinct from v_c.id then raise exception 'you do not own that building' using errcode = 'PT403'; end if;
  v_refund := floor((select price from aotd.city_plots where prop_id = p_property) * aotd.prop_rule('sell_back'))::bigint;
  if v_p.occupant_id = v_c.id then perform aotd.close_store(v_c.id, 'sold'); v_p.occupant_id := null; end if;
  -- A player tenant stays, renting from the city from now on.
  update aotd.properties set owner_id = null, mode = 'city', npc_name = null, asking_price = null, asking_rent = null,
         occupant_id = v_p.occupant_id, tenant_since = case when v_p.occupant_id is null then null else tenant_since end,
         unpaid_days = 0, notice_at = null, tax_unpaid = 0, bought_at = null,
         rent_credit = case when v_p.occupant_id is null then 0 else rent_credit end
   where server_id = v_c.server_id and prop_id = p_property;
  update aotd.characters set gold = least(gold + v_refund, 1000000000000) where id = v_c.id;
  return aotd.prop_result(v_c.id, v_c.server_id, p_property) || jsonb_build_object('refund', v_refund);
end;
$$;

create or replace function aotd.list_property_for_sale(p_character uuid, p_property text, p_price bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_p aotd.properties;
begin
  if p_price is not null and (p_price < 1 or p_price > 1000000000000) then
    raise exception 'price must be 1 to 1,000,000,000,000' using errcode = 'PT400';
  end if;
  v_p := aotd.prop_begin(v_c, p_property);
  if v_p.owner_id is distinct from v_c.id then raise exception 'you do not own that building' using errcode = 'PT403'; end if;
  update aotd.properties set asking_price = p_price where server_id = v_c.server_id and prop_id = p_property;
  return aotd.prop_result(v_c.id, v_c.server_id, p_property);
end;
$$;

create or replace function aotd.buy_listed_property(p_character uuid, p_property text, p_price bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_p aotd.properties; v_old text; v_seller uuid; v_mode text; v_occ uuid;
begin
  select prop_id into v_old from aotd.properties where occupant_id = v_c.id;
  v_p := aotd.prop_begin(v_c, p_property);
  if v_p.owner_id is null or v_p.asking_price is null then raise exception 'that building is not for sale' using errcode = 'PT409'; end if;
  if v_p.owner_id = v_c.id then raise exception 'you already own that building' using errcode = 'PT409'; end if;
  if p_price is distinct from v_p.asking_price then raise exception 'the price changed' using errcode = 'PT409'; end if;
  v_seller := v_p.owner_id;
  if (select count(*) from aotd.properties where owner_id = v_c.id) >= aotd.prop_rule('max_owned') then
    raise exception 'you own as many buildings as one character can' using errcode = 'PT409';
  end if;
  select * into v_c from aotd.characters where id = v_c.id;
  if v_c.gold < v_p.asking_price then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  update aotd.characters set gold = gold - v_p.asking_price where id = v_c.id;
  update aotd.characters set gold = least(gold + v_p.asking_price, 1000000000000) where id = v_seller;
  v_mode := v_p.mode; v_occ := v_p.occupant_id;
  if v_occ = v_seller then perform aotd.close_store(v_seller, 'sold'); v_occ := null; v_mode := 'empty'; end if;
  if v_occ = v_c.id then
    v_mode := 'owner';                         -- the tenant bought the building it rents
  elsif v_occ is null and v_old is null and v_mode in ('empty','player_rent') then
    perform aotd.open_store(v_c.id, v_c.server_id, p_property);
    v_occ := v_c.id; v_mode := 'owner';
  end if;
  update aotd.properties set owner_id = v_c.id, occupant_id = v_occ, mode = v_mode, asking_price = null,
         asking_rent = case when v_mode = 'player_rent' then asking_rent end,
         tenant_since = case when v_mode = 'owner' then null else tenant_since end,
         rent_credit = case when v_mode = 'owner' then 0 else rent_credit end,
         unpaid_days = case when v_mode = 'owner' then 0 else unpaid_days end,
         notice_at = case when v_mode = 'owner' then null else notice_at end,
         tax_unpaid = 0, bought_at = now()
   where server_id = v_c.server_id and prop_id = p_property;
  return aotd.prop_result(v_c.id, v_c.server_id, p_property) || jsonb_build_object('paid', v_p.asking_price);
end;
$$;

create or replace function aotd.set_property_mode(p_character uuid, p_property text, p_mode text, p_rent bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_p aotd.properties; v_old text; v_tenant uuid;
begin
  if p_mode is null or p_mode not in ('empty','npc','player_rent','owner') then
    raise exception 'unknown mode' using errcode = 'PT400';
  end if;
  if p_mode = 'player_rent' and (p_rent is null or p_rent < 1 or p_rent > 1000000000) then
    raise exception 'rent must be 1 to 1,000,000,000' using errcode = 'PT400';
  end if;
  select prop_id into v_old from aotd.properties where occupant_id = v_c.id;
  v_p := aotd.prop_begin(v_c, p_property);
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

create or replace function aotd.rent_property(p_character uuid, p_property text, p_rent bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_p aotd.properties; v_old text; v_rent bigint;
begin
  select prop_id into v_old from aotd.properties where occupant_id = v_c.id;
  v_p := aotd.prop_begin(v_c, p_property);
  if v_p.owner_id = v_c.id then
    raise exception 'that is your own building: use set_property_mode' using errcode = 'PT409';
  end if;
  if v_p.occupant_id is not null or not (v_p.mode = 'city' or (v_p.mode = 'player_rent' and v_p.asking_rent is not null)) then
    raise exception 'that building is not for rent' using errcode = 'PT409';
  end if;
  v_rent := case when v_p.mode = 'city' then (select rent_day from aotd.city_plots where prop_id = p_property) else v_p.asking_rent end;
  if p_rent is not null and p_rent <> v_rent then raise exception 'the rent changed' using errcode = 'PT409'; end if;
  v_rent := v_rent * aotd.prop_rule('day_mult')::bigint;     -- the first real day, paid now
  select * into v_c from aotd.characters where id = v_c.id;
  if v_c.gold < v_rent then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  if v_old is not null then perform aotd.vacate_property(v_c.server_id, v_old); end if;
  update aotd.characters set gold = gold - v_rent where id = v_c.id;
  if v_p.owner_id is not null then
    update aotd.characters set gold = least(gold + v_rent, 1000000000000) where id = v_p.owner_id;
  end if;
  perform aotd.open_store(v_c.id, v_c.server_id, p_property);
  update aotd.properties set occupant_id = v_c.id, tenant_since = now(), unpaid_days = 0, notice_at = null,
         rent_credit = aotd.prop_rule('first_days_paid')::int
   where server_id = v_c.server_id and prop_id = p_property;
  return aotd.prop_result(v_c.id, v_c.server_id, p_property) || jsonb_build_object('paid', v_rent);
end;
$$;

create or replace function aotd.leave_property(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_old text;
begin
  select prop_id into v_old from aotd.properties where occupant_id = v_c.id;
  if v_old is null then raise exception 'you have no store to leave' using errcode = 'PT404'; end if;
  perform aotd.prop_begin(v_c, v_old);
  perform aotd.vacate_property(v_c.server_id, v_old);
  return aotd.prop_result(v_c.id, v_c.server_id, v_old);
end;
$$;

create or replace function aotd.give_notice(p_character uuid, p_property text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_p aotd.properties;
begin
  v_p := aotd.prop_begin(v_c, p_property);
  if v_p.owner_id is distinct from v_c.id then raise exception 'you do not own that building' using errcode = 'PT403'; end if;
  if v_p.occupant_id is null or v_p.occupant_id = v_c.id then
    raise exception 'there is no tenant to give notice to' using errcode = 'PT409';
  end if;
  if v_p.notice_at is not null then raise exception 'your tenant already has notice' using errcode = 'PT409'; end if;
  update aotd.properties set notice_at = now() where server_id = v_c.server_id and prop_id = p_property;
  return aotd.prop_result(v_c.id, v_c.server_id, p_property);
end;
$$;

-- Auntie Brindle's corner stall (story line main_a1_root_cellar, step s1): the cheapest vacant Market Square stall in
-- Brindlemarket, rented from the city like rent_property but nothing charged and starter_days real days paid.
-- Once per character (aotd.starter_claims), for a character with no store that has taken up that story line on the
-- server (accept_quest checks its level and that the earlier chapter was turned in). Trust: the step inside the line is
-- client-reported, so a client could claim right after accepting the line without the talk; that costs nothing extra.
create or replace function aotd.claim_starter_stall(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_prop text; v_p aotd.properties;
begin
  if exists (select from aotd.starter_claims where character_id = v_c.id) then
    raise exception 'Auntie Brindle has already given you a stall' using errcode = 'PT409';
  end if;
  if exists (select from aotd.properties where occupant_id = v_c.id) then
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
  perform aotd.open_store(v_c.id, v_c.server_id, v_prop);
  update aotd.properties set occupant_id = v_c.id, tenant_since = now(), unpaid_days = 0, notice_at = null,
         rent_credit = aotd.prop_rule('starter_days')::int
   where server_id = v_c.server_id and prop_id = v_prop;
  update aotd.starter_claims set prop_id = v_prop where character_id = v_c.id;
  return aotd.prop_result(v_c.id, v_c.server_id, v_prop)
      || jsonb_build_object('paid', 0, 'days', aotd.prop_rule('starter_days')::int);
end;
$$;

-- Settle every building the character owns or occupies (the other party of each is settled with it).
create or replace function aotd.settle_properties(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_ids text[]; v_id text; r jsonb;
  v_days int := 0; v_rent bigint := 0; v_income bigint := 0; v_npc bigint := 0; v_tax bigint := 0;
  v_evicted jsonb := '[]'; v_reposs jsonb := '[]';
begin
  v_ids := array(select prop_id from aotd.properties where server_id = v_c.server_id
                    and (owner_id = v_c.id or occupant_id = v_c.id) order by prop_id);
  perform aotd.lock_props(v_c.server_id, v_ids);
  perform aotd.lock_owners(array(select unnest(array[owner_id, occupant_id]) from aotd.properties
                                  where server_id = v_c.server_id and prop_id = any (v_ids)) || v_c.id);
  foreach v_id in array v_ids loop
    r := aotd.settle_property(v_c.server_id, v_id);
    continue when r is null or (r ->> 'days')::int = 0;
    v_days := greatest(v_days, (r ->> 'days')::int);
    if (r ->> 'tenant')::uuid = v_c.id then v_rent := v_rent + (r ->> 'rent_paid')::bigint; end if;
    if (r ->> 'owner')::uuid = v_c.id then
      v_income := v_income + (r ->> 'rent_income')::bigint; v_npc := v_npc + (r ->> 'npc_income')::bigint;
      v_tax := v_tax + (r ->> 'tax')::bigint;
      if (r ->> 'repossessed')::boolean then v_reposs := v_reposs || to_jsonb(v_id); end if;
    end if;
    if r ->> 'evicted' is not null then v_evicted := v_evicted || to_jsonb(v_id); end if;
  end loop;
  return jsonb_build_object('days', v_days, 'rent_paid', v_rent, 'rent_income', v_income, 'npc_income', v_npc,
    'tax', v_tax, 'evicted', v_evicted, 'repossessed', v_reposs,
    'gold', (select gold from aotd.characters where id = v_c.id));
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- 8. Stores live in buildings
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.my_house(p_character uuid) returns aotd.houses
language plpgsql volatile security definer set search_path = '' as $$
declare v_h aotd.houses;
begin
  perform aotd.mine(p_character);
  select * into v_h from aotd.houses where character_id = p_character and property_id is not null for update;
  if v_h.id is null then raise exception 'you have no store yet' using errcode = 'PT404'; end if;
  return v_h;
end;
$$;

-- create_character: as before, without a house (the store comes with the first rented or bought building).
create or replace function aotd.create_character(p_server bigint, p_name text, p_race text, p_class text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_c aotd.characters;
  v_cls aotd.classes;
  v_i aotd.items;
  v_wt text;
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
  raise exception 'that name was just taken; try again' using errcode = 'PT409';
end;
$$;

-- load_character: the store only while it is open, plus the building it is in, the buildings owned, and a
-- closed store (so its stock can be taken back with unlist_item).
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

-- list_houses: open stores only, with the building they are in.
create or replace function aotd.list_houses(p_server bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not aotd.on_server(p_server) then raise exception 'join that server first' using errcode = 'PT403'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'plot', h.plot, 'name', h.name, 'owner', h.owner_name,
            'owner_level', (select c.level from aotd.characters c where c.id = h.character_id),
            'listings', (select count(*) from aotd.listings l where l.house_id = h.id),
            'online', aotd.is_present(h.character_id),
            'property', h.property_id, 'city', k.city, 'door', jsonb_build_array(k.door_x, k.door_z)) order by h.plot), '[]'::jsonb)
          from aotd.houses h join aotd.city_plots k on k.prop_id = h.property_id
         where h.server_id = p_server and h.property_id is not null);
end;
$$;

create or replace function aotd.list_shop(p_house bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_h aotd.houses;
begin
  select * into v_h from aotd.houses where id = p_house;
  if v_h.id is null then raise exception 'no such house' using errcode = 'PT404'; end if;
  if not aotd.on_server(v_h.server_id) then raise exception 'that house is on another server' using errcode = 'PT403'; end if;
  if v_h.property_id is null then raise exception 'that store is closed' using errcode = 'PT404'; end if;
  return aotd.house_json(v_h.id, exists (select 1 from aotd.characters c where c.id = v_h.character_id and c.user_id = auth.uid()));
end;
$$;

-- buy_from_shop: as in the fixes migration, and a closed store sells nothing.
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
  if v_h.property_id is null then raise exception 'that store is closed' using errcode = 'PT404'; end if;
  if not aotd.is_present(v_b.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;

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

-- A store's grid is its building's.
create or replace function aotd.expand_house(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform aotd.my_house(p_character);
  raise exception 'buy or rent a bigger building to grow your store' using errcode = 'PT409';
end;
$$;

-- settle_shop settles the buildings first, then the store as before (now aotd.settle_store).
alter function aotd.settle_shop(uuid, bigint[]) rename to settle_store;
revoke all on function aotd.settle_store(uuid, bigint[]) from public, anon, authenticated;
create function aotd.settle_shop(p_character uuid, p_listings bigint[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_prop jsonb;
begin
  v_prop := aotd.settle_properties(p_character);
  perform aotd.my_house(p_character);
  return aotd.settle_store(p_character, p_listings)
      || jsonb_build_object('property', v_prop, 'gold', (select gold from aotd.characters where id = p_character));
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- 9. One-time conversion of saves made at the old sizes (run by the world data migration, after the plots,
--    roads and spawns exist). Field positions scale by FIELD_HALF / LEGACY.fieldHalf (js/scale.js); town
--    positions go to the town arrival; old houses become stores in Brindlemarket buildings rented from the
--    city (the smallest free building whose grid holds the old store, stalls first; three days paid).
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.legacy_field_half() returns float8
language sql immutable set search_path = '' as $$ select 60::float8 $$;

create or replace function aotd.adopt_legacy_houses() returns int
language plpgsql volatile security definer set search_path = '' as $$
declare v_h aotd.houses; v_k aotd.city_plots; n int := 0;
begin
  for v_h in select * from aotd.houses where property_id is null order by id loop
    v_k := null;
    select k.* into v_k from aotd.city_plots k
      join aotd.properties p on p.prop_id = k.prop_id and p.server_id = v_h.server_id
     where k.city = 'brindlemarket' and p.mode = 'city' and p.owner_id is null and p.occupant_id is null
       and k.grid_w >= v_h.grid_w and k.grid_h >= v_h.grid_h
     order by k.grid_w * k.grid_h, k.tier <> 'stall', k.prop_id limit 1;
    continue when v_k.prop_id is null;     -- no building fits: the store stays closed until they rent one
    update aotd.properties set occupant_id = v_h.character_id, tenant_since = now(), rent_credit = 3
     where server_id = v_h.server_id and prop_id = v_k.prop_id;
    update aotd.houses set property_id = v_k.prop_id, grid_w = v_k.grid_w, grid_h = v_k.grid_h,
           last_settled_at = now() where id = v_h.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

create or replace function aotd.massive_world_convert() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_k float8; v_town float8[]; v_chars int; v_houses int;
begin
  if exists (select from aotd.applied_steps where step = 'massive_world_convert') then
    return jsonb_build_object('skipped', true);
  end if;
  v_k := (aotd.zone_bounds('furrowfield'))[1] / aotd.legacy_field_half();
  select array[r.x, r.z] into v_town from aotd.field_roads r where r.origin = 'middling_wood' and r.destination = 'town';
  v_town := coalesce(v_town, aotd.spawn_point('town'));
  update aotd.characters set pos_x = pos_x * v_k, pos_z = pos_z * v_k where aotd.is_field(zone);
  get diagnostics v_chars = row_count;
  update aotd.characters set pos_x = v_town[1], pos_z = v_town[2] where zone = 'town';
  update aotd.corpses set pos_x = pos_x * v_k, pos_z = pos_z * v_k where aotd.is_field(zone);
  update aotd.corpses set pos_x = v_town[1], pos_z = v_town[2] where zone = 'town';
  update aotd.field_motion set x = x * v_k, z = z * v_k where aotd.is_field(zone);
  update aotd.field_motion set x = v_town[1], z = v_town[2] where zone = 'town';
  update aotd.field_motion set rocks = null, path = null, room_exit = null;
  update aotd.field_players set zone = null where zone is not null;
  v_houses := aotd.adopt_legacy_houses();
  insert into aotd.applied_steps (step) values ('massive_world_convert');
  return jsonb_build_object('scaled', v_chars, 'stores', v_houses);
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- 10. Grants: new functions are born with PUBLIC execute; take that back and hand players the RPCs.
-- ---------------------------------------------------------------------------------------------------
revoke execute on all functions in schema aotd from public, anon;
grant execute on all functions in schema aotd to service_role;
grant execute on function
  aotd.list_properties(bigint, text),
  aotd.buy_property(uuid, text),
  aotd.sell_property(uuid, text),
  aotd.list_property_for_sale(uuid, text, bigint),
  aotd.buy_listed_property(uuid, text, bigint),
  aotd.set_property_mode(uuid, text, text, bigint),
  aotd.rent_property(uuid, text, bigint),
  aotd.leave_property(uuid),
  aotd.give_notice(uuid, text),
  aotd.claim_starter_stall(uuid),
  aotd.settle_properties(uuid),
  aotd.settle_shop(uuid, bigint[])
to authenticated, service_role;
notify pgrst, 'reload schema';
