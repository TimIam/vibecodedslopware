-- Persistent movement authority for PvP characters. A normal heartbeat still
-- selects the character and refreshes the seat, but cannot set a PvP location.
alter function aotd.heartbeat(uuid,real,real,real,text) rename to seat_heartbeat;
revoke all on function aotd.seat_heartbeat(uuid,real,real,real,text) from public, anon, authenticated;
create function aotd.heartbeat(p_character uuid,p_x real,p_y real,p_z real,p_zone text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c aotd.characters := aotd.mine(p_character);
begin
  if exists(select from aotd.servers where id=c.server_id and ruleset='pvp') then
    return aotd.seat_heartbeat(p_character,null,null,null,null);
  end if;
  return aotd.seat_heartbeat(p_character,p_x,p_y,p_z,p_zone);
end;
$$;
revoke all on function aotd.heartbeat(uuid,real,real,real,text) from public, anon, authenticated;
grant execute on function aotd.heartbeat(uuid,real,real,real,text) to authenticated, service_role;

create table aotd.field_motion (
  id uuid primary key references aotd.characters(id) on delete cascade,
  zone text not null, x real not null, z real not null,
  at_time timestamptz not null, credit float8 not null,
  dash_until timestamptz, respawn_until timestamptz, used_death timestamptz,
  rocks jsonb, path jsonb, rock_ready timestamptz
);
create table aotd.field_roads (
  origin text not null, destination text not null,
  door_x real not null, door_z real not null, x real not null, z real not null,
  primary key(origin,destination)
);
alter table aotd.field_motion enable row level security;
alter table aotd.field_roads enable row level security;
revoke all on aotd.field_motion,aotd.field_roads from public,anon,authenticated;
-- Generated from zone.js buildZone and arrivalPoint. movement-check.mjs
-- compares every entry to the client to catch future road changes.
insert into aotd.field_roads values
  ('furrowfield','millbrook_downs',56,-16.3333,-51.2,14.9333),
  ('millbrook_downs','furrowfield',-56,16.3333,51.2,-14.9333),
  ('millbrook_downs','scarecrow_ridge',15.68,56,-14.3319,-51.1852),
  ('millbrook_downs','middling_wood',56,0.9333,-51.0007,-0.85),
  ('millbrook_downs','puffcap_thicket',11.4872,-56,-10.4825,51.102),
  ('millbrook_downs','moonpetal_isle',3.2941,56,-3.0005,-51.0086),
  ('scarecrow_ridge','millbrook_downs',-15.68,-56,14.3319,51.1852),
  ('scarecrow_ridge','greying_fields',40.2051,-56,-37.2891,51.9384),
  ('scarecrow_ridge','dustmarket_ruins',45.5,56,-42.347,-52.1194),
  ('gillshade_glen','puffcap_thicket',56,42,-52,-39),
  ('puffcap_thicket','gillshade_glen',-56,-42,52,39),
  ('puffcap_thicket','mycelmere_bog',56,28,-51.5279,-25.7639),
  ('puffcap_thicket','middling_wood',56,43.0769,-52.0369,-40.0284),
  ('puffcap_thicket','millbrook_downs',-11.4872,56,10.4825,-51.102),
  ('mycelmere_bog','puffcap_thicket',-56,-28,51.5279,25.7639),
  ('mycelmere_bog','greying_fields',31.5,56,-29.0487,-51.6421),
  ('mycelmere_bog','rimefrost_hollows',56,-34.087,-51.729,31.4872),
  ('tinker_terraces','slagstep_pass',-56,48,52.2037,-44.746),
  ('slagstep_pass','tinker_terraces',56,-48,-52.2037,44.746),
  ('slagstep_pass','whistling_shafts',-56,35.3684,51.7726,-32.6985),
  ('slagstep_pass','middling_wood',-56,19.7818,52.061,-40.7022),
  ('slagstep_pass','truffle_barrows',7.4667,56,-6.8058,-51.0439),
  ('whistling_shafts','slagstep_pass',56,-35.3684,-51.7726,32.6985),
  ('whistling_shafts','the_tollroad',-32.9412,56,30.4061,-51.6903),
  ('whistling_shafts','rimefrost_hollows',-56,-16.6809,51.2081,15.2535),
  ('whistling_shafts','foothill_lots',56,32.6667,-51.6811,-30.1473),
  ('foothill_lots','the_tollroad',-56,4.9412,51.0194,-4.5017),
  ('foothill_lots','whistling_shafts',-56,-32.6667,51.6811,30.1473),
  ('foothill_lots','icebox_steppe',-56,-18,52,39),
  ('foothill_lots','thornback_mesa',-14.6667,56,13.3999,-51.1631),
  ('tuskgrass_plains','truffle_barrows',-56,-21.913,51.3438,20.091),
  ('truffle_barrows','tuskgrass_plains',56,21.913,-51.3438,-20.091),
  ('truffle_barrows','thornback_mesa',-29.2174,56,26.9046,-51.5671),
  ('truffle_barrows','middling_wood',-56,-1.8361,51.0027,1.6722),
  ('truffle_barrows','slagstep_pass',-7.4667,-56,6.8058,51.0439),
  ('thornback_mesa','truffle_barrows',29.2174,-56,-26.9046,51.5671),
  ('thornback_mesa','the_tollroad',-33.0256,-56,30.4857,51.6932),
  ('thornback_mesa','haggler_flats',-56,-1.931,51.003,1.7587),
  ('thornback_mesa','foothill_lots',14.6667,-56,-13.3999,51.1631),
  ('thornback_mesa','vanishing_quarter',12.1739,56,-11.1118,-51.1141),
  ('dewdrop_isle','moonpetal_isle',56,-38.08,-51.8654,35.2684),
  ('moonpetal_isle','dewdrop_isle',-56,38.08,51.8654,-35.2684),
  ('moonpetal_isle','tidewick_reef',56,29.6471,-51.5811,-27.3076),
  ('moonpetal_isle','middling_wood',56,-49.1228,-52.2412,45.8256),
  ('moonpetal_isle','millbrook_downs',-3.2941,-56,3.0005,51.0086),
  ('tidewick_reef','moonpetal_isle',-56,-29.6471,51.5811,27.3076),
  ('tidewick_reef','haggler_flats',54.7273,-56,-51.2326,52.4241),
  ('middling_wood','millbrook_downs',-56,-0.9333,51.0007,0.85),
  ('middling_wood','puffcap_thicket',-56,-43.0769,52.0369,40.0284),
  ('middling_wood','slagstep_pass',56,-43.7818,-51.2855,18.1164),
  ('middling_wood','truffle_barrows',56,1.8361,-51.0027,-1.6722),
  ('middling_wood','moonpetal_isle',-56,49.1228,52.2412,-45.8256),
  ('middling_wood','greying_fields',-56,-21.6,51.7125,31.0275),
  ('middling_wood','the_tollroad',56,-30.1538,-51.5976,27.7833),
  ('middling_wood','wilted_orchard',-56,32,52.4645,-52.4645),
  ('middling_wood','haggler_flats',46.6667,56,-43.4657,-52.1589),
  ('middling_wood','town',0,54,0,15.5),
  ('greying_fields','middling_wood',56,33.6,-51.335,-19.8006),
  ('greying_fields','scarecrow_ridge',-40.2051,56,37.2891,-51.9384),
  ('greying_fields','mycelmere_bog',-31.5,-56,29.0487,51.6421),
  ('greying_fields','wilted_orchard',16.2581,56,-14.864,-51.1983),
  ('greying_fields','rimefrost_hollows',26.1333,-56,-24.0189,51.4691),
  ('the_tollroad','middling_wood',-56,30.1538,51.5976,-27.7833),
  ('the_tollroad','whistling_shafts',32.9412,-56,-30.4061,51.6903),
  ('the_tollroad','thornback_mesa',33.0256,56,-30.4857,-51.6932),
  ('the_tollroad','icebox_steppe',-15.5556,-56,14.2173,51.1824),
  ('the_tollroad','foothill_lots',56,-4.9412,-51.0194,4.5017),
  ('haggler_flats','middling_wood',-46.6667,-56,43.4657,52.1589),
  ('haggler_flats','thornback_mesa',56,1.931,-51.003,-1.7587),
  ('haggler_flats','tidewick_reef',-54.7273,56,51.2326,-52.4241),
  ('haggler_flats','wilted_orchard',-56,-12.4444,51.1191,11.3598),
  ('haggler_flats','markdown_mire',-56,37,52.2371,-45.7075),
  ('haggler_flats','ashen_outlet',10,56,-9.121,-51.0779),
  ('wilted_orchard','middling_wood',56,-56,-51.6588,29.5193),
  ('wilted_orchard','greying_fields',-16.2581,-56,14.864,51.1983),
  ('wilted_orchard','haggler_flats',56,12.4444,-51.1191,-11.3598),
  ('wilted_orchard','dustmarket_ruins',-56,56,52.4645,-52.4645),
  ('rimefrost_hollows','mycelmere_bog',-56,34.087,51.729,-31.4872),
  ('rimefrost_hollows','greying_fields',-26.1333,56,24.0189,-51.4691),
  ('rimefrost_hollows','whistling_shafts',56,16.6809,-51.2081,-15.2535),
  ('rimefrost_hollows','icebox_steppe',56,-10.3704,-51.0836,9.4599),
  ('icebox_steppe','rimefrost_hollows',-56,10.3704,51.0836,-9.4599),
  ('icebox_steppe','the_tollroad',15.5556,56,-14.2173,-51.1824),
  ('icebox_steppe','coldstore_peaks',-33.6,-56,31.0275,51.7125),
  ('icebox_steppe','foothill_lots',56,42,-51.2399,-16.47),
  ('coldstore_peaks','icebox_steppe',33.6,56,-31.0275,-51.7125),
  ('dustmarket_ruins','scarecrow_ridge',-45.5,-56,42.347,52.1194),
  ('dustmarket_ruins','wilted_orchard',56,-56,-52.4645,52.4645),
  ('dustmarket_ruins','markdown_mire',56,7.7778,-51.0475,-7.0899),
  ('markdown_mire','dustmarket_ruins',-56,-7.7778,51.0475,7.0899),
  ('markdown_mire','haggler_flats',56,-49,-51.8283,34.2437),
  ('markdown_mire','ashen_outlet',56,13.5172,-51.1396,-12.344),
  ('ashen_outlet','markdown_mire',-56,-13.5172,51.1396,12.344),
  ('ashen_outlet','haggler_flats',-10,-56,9.121,51.0779),
  ('ashen_outlet','vanishing_quarter',56,-7.7241,-51.0469,7.041),
  ('ashen_outlet','the_endcap',56,50.6667,-52.2923,-47.3121),
  ('vanishing_quarter','ashen_outlet',-56,7.7241,51.0469,-7.041),
  ('vanishing_quarter','thornback_mesa',-12.1739,-56,11.1118,51.1141),
  ('vanishing_quarter','grimstock_crater',56,28,-51.5279,-25.7639),
  ('vanishing_quarter','the_endcap',-19.4783,56,17.8357,-51.2775),
  ('grimstock_crater','vanishing_quarter',-56,-28,51.5279,25.7639),
  ('grimstock_crater','the_endcap',-56,19.25,51.2716,-17.6246),
  ('the_endcap','vanishing_quarter',19.4783,-56,-17.8357,51.2775),
  ('the_endcap','grimstock_crater',56,-19.25,-51.2716,17.6246),
  ('the_endcap','ashen_outlet',-56,-50.6667,52.2923,47.3121),
  ('town','middling_wood',0,17.5,0,49);

-- The Middling Wood has a sixth safe plaza in addition to the race capitals.
alter function aotd.open_field(text,float8,float8) rename to outdoor_field;
create function aotd.open_field(z text,x float8,y float8)
returns boolean language sql immutable strict set search_path = '' as $$
  select aotd.outdoor_field(z,x,y) and (z <> 'middling_wood' or x*x+y*y>121)
$$;
revoke all on function aotd.open_field(text,float8,float8) from public,anon,authenticated;

create or replace function aotd.field_near(a aotd.characters,b aotd.characters,
  fa aotd.field_players,fb aotd.field_players,t timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select fa.zone=a.zone and fb.zone=a.zone
    and least(fa.seen_at,fb.seen_at)>t-interval '3 seconds'
    and aotd.open_field(a.zone,a.pos_x,a.pos_z) and aotd.open_field(b.zone,b.pos_x,b.pos_z)
    and aotd.duel_eligible(a,b,a.zone)
    and exists (select from aotd.field_motion m where m.id=a.id and m.zone=a.zone and
                m.x=a.pos_x and m.z=a.pos_z and m.at_time>t-interval '3 seconds')
    and exists (select from aotd.field_motion m where m.id=b.id and m.zone=b.zone and
                m.x=b.pos_x and m.z=b.pos_z and m.at_time>t-interval '3 seconds')
$$;

-- Internal registration is called only with validated coordinates. The function
-- keeps existing eligibility, logout, separation and warning semantics.
alter function aotd.field_heartbeat(uuid,text,real,real,boolean) rename to register_field;
revoke all on function aotd.register_field(uuid,text,real,real,boolean) from public,anon,authenticated;

create function aotd.field_move(p_character uuid,p_zone text,p_x real,p_z real,p_warned boolean,p_move text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c aotd.characters;
  m aotd.field_motion;
  road aotd.field_roads;
  f aotd.field_players;
  t timestamptz;
  dest text := coalesce(nullif(p_zone,''),'town');
  private_room boolean := dest in ('shop','dungeon','visit','duel');
  x real := p_x;
  z real := p_z;
  dist float8;
  available float8;
  dash record;
  hot boolean;
  reason text;
  result jsonb;
  anchor jsonb;
  slot_key text;
  has_rocks boolean;
begin
  -- Same order as seat_heartbeat. Lock before reading the previous position,
  -- so concurrent requests spend exactly one allowance.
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
  -- Receiving a kill, entering sanctuary or actually breaking the leash
  -- ends the travel lock even while the HP recovery timer is running.
  hot:=f.combat_at>t-interval '12 seconds' and f.hp>0 and exists (
    select from aotd.field_pairs p join aotd.field_players o
      on o.id=case when p.a=c.id then p.b else p.a end
    where c.id in (p.a,p.b) and p.winner is null and p.separated_at is null
      and p.zone=f.zone and p.zone=o.zone and o.hp>0
      and p.touched_at>t-interval '12 seconds' and o.seen_at>t-interval '5 seconds'
      and p.touched_at>=greatest(f.entered_at,o.entered_at)
  );
  if m.id is null then
    -- New characters store a race name. Existing players retain their last
    -- server save once, then all reconnects use the durable movement row.
    m.id:=c.id; m.at_time:=t; m.credit:=3;
    if (c.zone='town' and abs(c.pos_x)<=30 and abs(c.pos_z)<=26)
      or (aotd.open_field(c.zone,30,30) and abs(c.pos_x)<=60 and abs(c.pos_z)<=60) then
      m.zone:=c.zone; m.x:=c.pos_x; m.z:=c.pos_z;
    else
      m.zone:=case c.race when 'hearthfolk' then 'furrowfield' when 'mosskin' then 'gillshade_glen'
        when 'brassborn' then 'tinker_terraces' when 'tuskling' then 'tuskgrass_plains' else 'dewdrop_isle' end;
      m.x:=0; m.z:=4;
    end if;
  end if;
  -- Walking is 6-6.4 m/s, with short speed buffs. Keep a bounded allowance
  -- for network jitter and never give a per-request distance bonus.
  available:=least(8.0,m.credit+9.5*greatest(0,extract(epoch from t-m.at_time)));
  if p_move in ('rock_set0','rock_set1','rock_start0','rock_start1','rock_jump') then
    has_rocks:=exists(select from aotd.items i where i.owner_id=c.id and i.container='equip'
      and i.base='trinket' and i.rarity='legendary' and i.name='Pocket Rock, Other Pocket Rock');
    if not has_rocks or hot or private_room or f.combat_at>t-interval '10 seconds' then
      return jsonb_build_object('ok',false,'reason','rocks','zone',m.zone,'x',m.x,'z',m.z,'eligible',false);
    end if;
  end if;
  if private_room then
    -- An instance has its own coordinate system. Leave the outdoor anchor at
    -- the entrance and require proximity before dropping the combat lease.
    if m.zone<>'town' and (hot or not (
      (dest='shop' and not aotd.open_field(m.zone,m.x,m.z)) or
      (dest='dungeon' and exists(select from (values
        ('mycelmere_bog',-29.6491,4.575),('foothill_lots',-13.5263,26.7776),
        ('wilted_orchard',-14.521,26.2515),('coldstore_peaks',19.3914,-22.8905),
        ('vanishing_quarter',27.5777,11.8097),('the_endcap',-29.959,-1.567)
      ) as gates(zone,gx,gz) where gates.zone=m.zone and (m.x-gx)^2+(m.z-gz)^2<=81))
    )) then reason:='entrance'; end if;
    dest:=m.zone; x:=m.x; z:=m.z; p_warned:=false;
  elsif x is null or z is null or abs(x)>60 or abs(z)>60
        or (dest='town' and (abs(x)>30 or abs(z)>26)) then
    reason:='bounds';
  elsif p_move='rock_jump' then
    -- The destination is a previously occupied spot. Equipment is checked
    -- again on arrival. No client-provided point can authorize a teleport.
    anchor:=m.path->'to';
    if (dest=anchor->>'zone' and abs(x-(anchor->>'x')::real)<0.01 and abs(z-(anchor->>'z')::real)<0.01
        and (m.path->>'start')::timestamptz between t-interval '20 seconds' and t-interval '5 seconds'
        and (m.rock_ready is null or m.rock_ready<=t)) is not true then
      reason:='path';
    else
      m.rock_ready:=t+interval '30 minutes';
      m.path:=null;
      available:=3;
    end if;
  elsif dest='town' and c.last_killed_at>t-interval '60 seconds'
      and c.last_killed_at is distinct from m.used_death and x*x+(z-2)^2<=16 then
    m.used_death:=c.last_killed_at;
    available:=3;
  elsif dest<>m.zone then
    -- Map travel and gates share exact destination anchors. During a fight
    -- only the physical gate may be used to cross into another zone.
    select * into road from aotd.field_roads where origin=m.zone and destination=dest;
    if not found or (x-road.x)^2+(z-road.z)^2>9 or
       (hot and (m.x-road.door_x)^2+(m.z-road.door_z)^2>49) then
      reason:='road';
    else
      available:=3;
    end if;
  elsif dest='town' then
    -- Returning from a shop or home places the player at its own doorway.
    -- The only outdoor exit still leads to Middling Wood's fixed gate.
    available:=3;
  else
    dist:=sqrt((x::float8-m.x)^2+(z::float8-m.z)^2);
    if dist>available and p_move='respawn' and not hot and (m.respawn_until is null or m.respawn_until<=t)
       and x*x+(z-case when aotd.open_field(dest,0,0) then 0 else 4 end)^2<=4 then
      -- PvE deaths use this field's own spawn and can never bypass a fight.
      m.respawn_until:=t+interval '30 seconds';
      available:=3;
    elsif dist>available and p_move is not null and not hot and (m.dash_until is null or m.dash_until<=t) then
      -- The PvE engine supports two gap closers and three leaps. Bound the
      -- extra distance once per server cooldown, only for an unlocked skill.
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
      (x-(m.path->>'x')::real)^2+(z-(m.path->>'z')::real)^2>0.09) then
    m.path:=null;
  end if;
  if p_move in ('rock_set0','rock_set1','rock_start0','rock_start1') then
    slot_key:=right(p_move,1);
    if p_move in ('rock_set0','rock_set1') then
      m.path:=null;
      m.rocks:=coalesce(m.rocks,'{}') || jsonb_build_object(slot_key,jsonb_build_object('zone',dest,'x',x,'z',z));
    else
      anchor:=m.rocks->slot_key;
      if (dest=anchor->>'zone' and (x-(anchor->>'x')::real)^2+(z-(anchor->>'z')::real)^2<=36
          and m.rocks ? '0' and m.rocks ? '1' and (m.rock_ready is null or m.rock_ready<=t)) is not true then
        reason:='path';
      else
        m.path:=jsonb_build_object('x',x,'z',z,'start',t,'to',m.rocks->(case slot_key when '0' then '1' else '0' end));
      end if;
    end if;
  end if;
  if reason is not null then
    -- Never refresh a lease or a movement clock on a rejected packet.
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
revoke all on function aotd.field_move(uuid,text,real,real,boolean,text) from public,anon,authenticated;
grant execute on function aotd.field_move(uuid,text,real,real,boolean,text) to authenticated,service_role;

create function aotd.field_heartbeat(p_character uuid,p_zone text,p_x real,p_z real,p_warned boolean)
returns jsonb language sql security definer set search_path = '' as $$
  select aotd.field_move(p_character,p_zone,p_x,p_z,p_warned,null)
$$;
revoke all on function aotd.field_heartbeat(uuid,text,real,real,boolean) from public,anon,authenticated;
grant execute on function aotd.field_heartbeat(uuid,text,real,real,boolean) to authenticated,service_role;
notify pgrst,'reload schema';
