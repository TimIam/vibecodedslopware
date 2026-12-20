-- Open PvP on PvP realms only. A client with a field warning renews a short
-- eligibility lease. A legacy heartbeat cannot opt an older character in.
-- Combatants own HP and timers. A pair is a targeting handle, not a private
-- arena. Two attackers share one victim and a single corpse can be awarded.
revoke execute on function aotd.duel(uuid,text,uuid,uuid),
  aotd.confirm_defeat(uuid,uuid), aotd.report_kill(uuid,uuid) from public, anon, authenticated;

create sequence aotd.field_event;
revoke all on sequence aotd.field_event from public, anon, authenticated;

create table aotd.field_players (
  id uuid primary key references aotd.characters(id) on delete cascade,
  zone text,
  entered_at timestamptz not null,
  seen_at timestamptz not null,
  hp integer not null default 100 check (hp between 0 and 100),
  combat_at timestamptz,
  ready_at timestamptz,
  heavy_at timestamptz,
  guard_at timestamptz,
  shield_until timestamptz,
  seq bigint not null default 0,
  event jsonb
);
create table aotd.field_pairs (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references aotd.characters(id) on delete cascade,
  b uuid not null references aotd.characters(id) on delete cascade,
  zone text not null,
  touched_at timestamptz not null,
  separated_at timestamptz,
  event jsonb not null,
  seq bigint not null,
  winner uuid,
  corpse jsonb,
  final_a jsonb,
  final_b jsonb,
  dismissed uuid[] not null default '{}',
  check (a <> b)
);
create index field_pairs_a on aotd.field_pairs(a,touched_at desc);
create index field_pairs_b on aotd.field_pairs(b,touched_at desc);
create index field_pairs_cleanup on aotd.field_pairs(touched_at);
alter table aotd.field_players enable row level security;
alter table aotd.field_pairs enable row level security;
revoke all on aotd.field_players, aotd.field_pairs from public, anon, authenticated;

-- Match the outdoor zones from world.js and the five protected plazas.
create function aotd.open_field(z text, x float8, y float8)
returns boolean language sql immutable strict set search_path = '' as $$
  select z in (
    'furrowfield','millbrook_downs','scarecrow_ridge','gillshade_glen','puffcap_thicket',
    'mycelmere_bog','tinker_terraces','slagstep_pass','whistling_shafts','foothill_lots',
    'tuskgrass_plains','truffle_barrows','thornback_mesa','dewdrop_isle','moonpetal_isle',
    'tidewick_reef','middling_wood','greying_fields','the_tollroad','haggler_flats',
    'wilted_orchard','rimefrost_hollows','icebox_steppe','coldstore_peaks','dustmarket_ruins',
    'markdown_mire','ashen_outlet','vanishing_quarter','grimstock_crater','the_endcap')
    and abs(x) <= 60 and abs(y) <= 60
    and (z not in ('furrowfield','gillshade_glen','tinker_terraces','tuskgrass_plains','dewdrop_isle')
         or x*x + y*y > 121)
$$;
revoke all on function aotd.open_field(text,float8,float8) from public, anon, authenticated;

-- Revoke on changing zone, returning to safety, switching characters or logging
-- out, even if the client is using the original heartbeat or leave_server.
create function aotd.exit_field() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'characters' then
    if old.zone <> new.zone or not aotd.open_field(new.zone,new.pos_x,new.pos_z) then
      update aotd.field_players set zone=null where id=new.id and zone is not null;
    end if;
  elsif tg_op = 'DELETE' or old.character_id is distinct from new.character_id then
    update aotd.field_players set zone=null where id=old.character_id and zone is not null;
  end if;
  return null;
end;
$$;
revoke all on function aotd.exit_field() from public, anon, authenticated;
create trigger field_safety after update of zone,pos_x,pos_z on aotd.characters
for each row execute function aotd.exit_field();
create trigger field_logout after delete or update of character_id on aotd.presence
for each row execute function aotd.exit_field();

create function aotd.field_heartbeat(p_character uuid, p_zone text, p_x real, p_z real, p_warned boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t timestamptz;
  eligible boolean;
begin
  -- Also verifies ownership, selected seat and server, and locks the character.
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
    -- Once a chase is broken, walking back into range requires a fresh attack.
    update aotd.field_pairs set separated_at=t where id in (
      select p.id from aotd.field_pairs p join aotd.characters o
        on o.id = case when p.a=p_character then p.b else p.a end
      where p_character in (p.a,p.b) and p.winner is null and p.separated_at is null
        and p.touched_at > t-interval '12 seconds'
        and (o.pos_x::float8-p_x)^2 + (o.pos_z::float8-p_z)^2 > 225
      order by p.id for update of p
    );
  else
    update aotd.field_players set zone=null where id=p_character and zone is not null;
  end if;
  return jsonb_build_object('ok',true,'eligible',eligible);
end;
$$;
revoke all on function aotd.field_heartbeat(uuid,text,real,real,boolean) from public, anon, authenticated;
grant execute on function aotd.field_heartbeat(uuid,text,real,real,boolean) to authenticated, service_role;

-- One predicate for reads and attacks. Check current heartbeats as well as
-- leases, so neither a stale client nor an old fight can confer eligibility.
create function aotd.field_near(a aotd.characters, b aotd.characters,
  fa aotd.field_players, fb aotd.field_players, t timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select fa.zone = a.zone and fb.zone = a.zone
    and least(fa.seen_at,fb.seen_at) > t - interval '5 seconds'
    and aotd.open_field(a.zone,a.pos_x,a.pos_z)
    and aotd.open_field(b.zone,b.pos_x,b.pos_z)
    and aotd.duel_eligible(a,b,a.zone)
$$;
revoke all on function aotd.field_near(aotd.characters,aotd.characters,aotd.field_players,aotd.field_players,timestamptz) from public, anon, authenticated;

create function aotd.field_fighter(c aotd.characters, f aotd.field_players, t timestamptz)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'race', c.race, 'cls', c.class,
    'x', c.pos_x,'z',c.pos_z, 'max',100,
    'hp',case when f.combat_at > t-interval '12 seconds' then f.hp else 100 end,
    'cd_ms', greatest(0,ceil(extract(epoch from f.ready_at - t)*1000)),
    'heavy_ms', greatest(0,ceil(extract(epoch from f.heavy_at - t)*1000)),
    'guard_ms', greatest(0,ceil(extract(epoch from f.shield_until - t)*1000)),
    'guard_cd_ms', greatest(0,ceil(extract(epoch from f.guard_at - t)*1000)))
$$;
revoke all on function aotd.field_fighter(aotd.characters,aotd.field_players,timestamptz) from public, anon, authenticated;

-- Return all live opponents while retaining the requested focus. An unacknowledged
-- result takes precedence on polls so a quick target switch cannot hide a death.
create function aotd.field_snapshot(p_character uuid,p_target uuid,p_id uuid,p_poll boolean)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  me aotd.characters;
  f aotd.field_players;
  x record;
  t timestamptz := statement_timestamp();
  self_view jsonb;
  other_view jsonb;
  others jsonb := '[]';
  chosen jsonb;
  remaining integer;
  active boolean;
begin
  -- Snapshot timers are measured after any row-lock waits and after the action.
  t := clock_timestamp();
  select * into me from aotd.characters where id=p_character;
  select * into f from aotd.field_players where id=p_character;
  if not found then return jsonb_build_object('status','idle'); end if;
  self_view := aotd.field_fighter(me,f,t);
  for x in
    select p.*, o as opponent, fo as foe
    from aotd.field_pairs p
    join aotd.characters o on o.id = case when p.a=p_character then p.b else p.a end
    join aotd.field_players fo on fo.id=o.id
    where p_character in (p.a,p.b) and (
      p.id=p_id or (p.winner is null and p.touched_at > t-interval '12 seconds') or
      (p_poll and p.winner is not null and p.touched_at > t-interval '60 seconds'
       and not p_character = any(p.dismissed)))
    order by (p.winner is not null) desc, (p.id=p_id) desc, (o.id=p_target) desc, p.seq desc
  loop
    active := x.winner is null and x.separated_at is null
      and x.touched_at > t-interval '12 seconds'
      and x.touched_at >= greatest(f.entered_at,(x.foe).entered_at)
      and x.zone = me.zone and f.hp > 0 and (x.foe).hp > 0
      and aotd.field_near(me,x.opponent,f,x.foe,t) is true;
    if active then
      other_view := aotd.field_fighter(x.opponent,x.foe,t);
      others := others || jsonb_build_array(other_view || jsonb_build_object('pair',x.id));
    end if;
    if chosen is not null then continue; end if;
    if x.winner is not null then
      chosen := jsonb_build_object('status','ended','id',x.id,'zone',x.zone,'seq',x.seq,
        'a',x.final_a,'b',x.final_b,'last',x.event,'winner',x.winner,'corpse',x.corpse,
        'expires_ms',0,'round_ms',0);
    elsif x.id = p_id or (p_id is null and active and (p_target is null or p_target=(x.opponent).id)) then
      if not active then
        -- No current location is disclosed for someone who left the field.
        other_view := jsonb_build_object('id',(x.opponent).id,'name',(x.opponent).name,
          'race',(x.opponent).race,'cls',(x.opponent).class,'hp',0,'max',100);
      end if;
      remaining := case when active then ceil(extract(epoch from x.touched_at + interval '12 seconds'-t)*1000) else 0 end;
      chosen := jsonb_build_object('status',case when active then 'active' else 'cancelled' end,
        'id',x.id,'zone',x.zone,'seq',greatest(x.seq,f.seq) + case when active then 0 else 1 end,
        'a',case when x.a=p_character then self_view else other_view end,
        'b',case when x.b=p_character then self_view else other_view end,
        'last',case when not active then jsonb_build_object('action','expired','damage',0)
                    when f.seq>x.seq then f.event else x.event end,
        'winner',null,'corpse',null,'expires_ms',remaining,'round_ms',remaining);
    end if;
  end loop;
  return coalesce(chosen,jsonb_build_object('status','idle')) || jsonb_build_object('others',others);
end;
$$;
revoke all on function aotd.field_snapshot(uuid,uuid,uuid,boolean) from public, anon, authenticated;

-- Each attack locks characters in deterministic order, then their shared
-- combat states. The client supplies an action and opponent, never damage.
create function aotd.field_combat(p_character uuid,p_action text default 'poll',
  p_target uuid default null,p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me aotd.characters := aotd.mine(p_character);
  enemy aotd.characters;
  f aotd.field_players;
  foe aotd.field_players;
  pair aotd.field_pairs;
  target_id uuid := p_target;
  t timestamptz;
  event_id bigint;
  damage integer := 0;
  corpse_data jsonb;
  own_view jsonb;
  enemy_view jsonb;
begin
  if p_action='poll' then
    return aotd.field_snapshot(me.id,p_target,p_id,true);
  elsif p_action='dismiss' and p_id is not null then
    update aotd.field_pairs set dismissed=array_append(dismissed,me.id)
      where id=p_id and me.id in (a,b) and winner is not null and not me.id=any(dismissed);
    return jsonb_build_object('status','idle');
  elsif p_action is null or p_action not in ('attack','strike','heavy','guard') then
    raise exception 'unknown combat action' using errcode='PT400';
  end if;
  if p_id is not null then
    select * into pair from aotd.field_pairs p where p.id=p_id and me.id in (p.a,p.b);
    if not found then raise exception 'fight not found' using errcode='PT404'; end if;
    target_id := case when me.id=pair.a then pair.b else pair.a end;
    if p_target is not null and p_target<>target_id then
      raise exception 'choose the current opponent' using errcode='PT400';
    end if;
  end if;
  if target_id is null or target_id=me.id then
    raise exception 'choose another player' using errcode='PT400';
  end if;
  perform 1 from aotd.characters where id in (p_character,target_id) order by id for update;
  perform 1 from aotd.field_players where id in (p_character,target_id) order by id for update;
  select * into strict me from aotd.characters where id=p_character;
  select * into enemy from aotd.characters where id=target_id;
  select * into f from aotd.field_players where id=p_character;
  select * into foe from aotd.field_players where id=target_id;
  t := clock_timestamp();
  select * into pair from aotd.field_pairs p
    where ((p.a=p_character and p.b=target_id) or (p.a=target_id and p.b=p_character))
      and (case when p_id is not null then p.id=p_id else p.winner is null end)
    order by p.seq desc limit 1;
  if pair.winner is not null then
    return aotd.field_snapshot(p_character,null,p_id,false);
  end if;
  if aotd.field_near(me,enemy,f,foe,t) is not true then
    raise exception 'both players must be in the same open PvP field within 15 units' using errcode='PT409';
  end if;
  if greatest(me.last_killed_at,enemy.last_killed_at)>t-interval '30 seconds' then
    raise exception '30 seconds of protection after a PvP death' using errcode='PT429';
  end if;
  if pair.id is null or pair.separated_at is not null or pair.zone<>me.zone or
     pair.touched_at<=t-interval '12 seconds' or pair.touched_at<greatest(f.entered_at,foe.entered_at) then
    if p_action<>'attack' or p_id is not null then
      raise exception 'fight ended, attack again' using errcode='PT409';
    end if;
    pair.id := null;
  end if;
  if p_action<>'guard' and (me.pos_x::float8-enemy.pos_x)^2+(me.pos_z::float8-enemy.pos_z)^2>64 then
    raise exception 'move within 8 units to attack' using errcode='PT409';
  end if;
  if f.ready_at>t or (p_action='heavy' and f.heavy_at>t) or (p_action='guard' and f.guard_at>t) then
    raise exception 'ability cooling down' using errcode='PT429';
  end if;
  if f.combat_at is null or f.combat_at<=t-interval '12 seconds' then f.hp:=100; end if;
  if foe.combat_at is null or foe.combat_at<=t-interval '12 seconds' then foe.hp:=100; end if;
  f.ready_at:=t+interval '1 second';
  if p_action='guard' then
    f.shield_until:=t+interval '2 seconds';
    f.guard_at:=t+interval '6 seconds';
  else
    damage:=case when p_action='heavy' then 30 else 15 end;
    if p_action='heavy' then f.heavy_at:=t+interval '5 seconds'; end if;
    if foe.shield_until>t then damage:=(damage+3)/4; end if;
    damage:=least(damage,foe.hp);
    foe.hp:=foe.hp-damage;
    f.combat_at:=t;
    foe.combat_at:=t;
    pair.touched_at:=t;
  end if;
  event_id:=nextval('aotd.field_event');
  pair.event:=jsonb_build_object('by',me.id,'target',target_id,'action',p_action,'damage',damage);
  update aotd.field_players set ready_at=f.ready_at,heavy_at=f.heavy_at,guard_at=f.guard_at,
    shield_until=f.shield_until,combat_at=f.combat_at,hp=f.hp,seq=event_id,event=pair.event where id=me.id;
  update aotd.field_players set hp=foe.hp,combat_at=foe.combat_at,seq=event_id,event=pair.event
    where id=target_id;
  if pair.id is null then
    -- Clear only old engagement history. The separate kill and loot ledger remains.
    delete from aotd.field_pairs where id in (select p.id from aotd.field_pairs p
      where p.touched_at<t-interval '10 minutes' limit 100 for update skip locked);
    insert into aotd.field_pairs(a,b,zone,touched_at,seq,event)
    values(me.id,target_id,me.zone,t,event_id,pair.event) returning * into pair;
  else
    update aotd.field_pairs set touched_at=pair.touched_at,seq=event_id,event=pair.event where id=pair.id;
  end if;
  if foe.hp=0 then
    -- Only a validated lethal hit can mint a one-use settlement authorization.
    -- This is consumed by the corpse trigger within the same transaction.
    insert into aotd.defeat_confirmations(victim_id,killer_id,zone,expires_at)
    values(target_id,me.id,me.zone,t+interval '30 seconds')
    on conflict(victim_id) do update set killer_id=excluded.killer_id,
      zone=excluded.zone,expires_at=excluded.expires_at;
    corpse_data:=aotd.settle_duel_kill(me.id,target_id);
    own_view:=aotd.field_fighter(me,f,t);
    enemy_view:=aotd.field_fighter(enemy,foe,t);
    update aotd.field_pairs set winner=me.id,corpse=corpse_data,
      final_a=case when pair.a=me.id then own_view else enemy_view end,
      final_b=case when pair.b=me.id then own_view else enemy_view end where id=pair.id;
    update aotd.field_players set zone=null where id=target_id;
  end if;
  return aotd.field_snapshot(me.id,null,pair.id,false);
end;
$$;
revoke all on function aotd.field_combat(uuid,text,uuid,uuid) from public, anon, authenticated;
grant execute on function aotd.field_combat(uuid,text,uuid,uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
