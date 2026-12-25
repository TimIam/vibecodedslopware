-- Every Shoplifter skill has a version used in the open and one used from stealth (js/classes.js, js/field-kits.js).
-- The client always sends the skill's own id. Which version it is follows from the server's record of who is hidden,
-- so it cannot be claimed. Both versions share one cooldown, kept under the skill's id. The *_hidden rows are the
-- stealth versions; the fight's event carries that name, so clients can show the right one.
insert into aotd.field_moves(cls,action,damage,reach,cd,effect,power,duration,heal) values
  ('shoplifter','sucker_punch_hidden',12,4,8,'stun',0,2.2,0),
  ('shoplifter','expired_goods_hidden',8,4,7,'wound',45,6,0)
on conflict (cls,action) do update set damage=excluded.damage,reach=excluded.reach,cd=excluded.cd,
  effect=excluded.effect,power=excluded.power,duration=excluded.duration,heal=excluded.heal;

-- Cut in Line (the stealth version of Lost in the Crowd) slips up to 12 m to the spot 1.6 m behind a target. It joins
-- the list of dashes the movement check knows. Patched in place, so nothing else in that function can change.
do $patch$
declare
  body text := pg_get_functiondef((select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='aotd' and p.proname='apply_field_move'));
  was constant text := '(''auditor'',''paper_trail'',15,12,22)';
begin
  if strpos(body,'''lost_in_the_crowd''')>0 then return; end if;
  if array_length(string_to_array(body,was),1) is distinct from 2 then
    raise exception 'apply_field_move has changed: add the shoplifter row to its dash list by hand';
  end if;
  execute replace(body,was,was || ', (''shoplifter'',''lost_in_the_crowd'',20,14,15)');
end;
$patch$;

-- As before, plus the cooldowns of the other two shared keys, for the action bar before a fight has started.
create or replace function aotd.field_veil(p_character uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce((select jsonb_build_object('veil',jsonb_build_object(
    'ms',aotd.field_ms(f.stealth_until,clock_timestamp()),
    'cd',aotd.field_ms((f.cooldowns->>'stealth')::timestamptz,clock_timestamp()),
    'strike',aotd.field_ms((f.cooldowns->>'backstab')::timestamptz,clock_timestamp()),
    'cds',jsonb_build_object(
      'sucker_punch',aotd.field_ms((f.cooldowns->>'sucker_punch')::timestamptz,clock_timestamp()),
      'expired_goods',aotd.field_ms((f.cooldowns->>'expired_goods')::timestamptz,clock_timestamp()))))
    from aotd.field_players f where f.id=p_character), '{}')
$$;
revoke all on function aotd.field_veil(uuid) from public,anon,authenticated;

-- The latest field_combat (20261222170714) with the stealth versions of Sucker Punch and Expired Goods. Both may open
-- a fight, as Backstab does. Expired Goods leaves its user hidden.
create or replace function aotd.field_combat(p_character uuid,p_action text default 'poll',
  p_target uuid default null,p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me aotd.characters := aotd.mine(p_character);
  enemy aotd.characters;
  f aotd.field_players;
  foe aotd.field_players;
  pair aotd.field_pairs;
  target_id uuid := p_target;
  rear_attack boolean := p_action='ambush';
  sneak boolean := false;      -- the stealth version of Sucker Punch or Expired Goods
  quiet boolean := false;      -- does not reveal the user
  skill text;                  -- the key both versions share: cooldowns and effects are kept under it
  heading float8;
  dx float8;
  dz float8;
  t timestamptz;
  event_id bigint;
  damage integer := 0;
  blocked integer := 0;
  healing integer := 0;
  raw numeric;
  fx jsonb;
  ability aotd.field_moves;
  corpse_data jsonb;
  own_view jsonb;
  enemy_view jsonb;
begin
  if p_action='poll' then
    return aotd.field_snapshot(me.id,p_target,p_id,true) ||
      case when me.class='shoplifter' then aotd.field_veil(me.id) else '{}'::jsonb end;
  elsif p_action='dismiss' and p_id is not null then
    update aotd.field_pairs set dismissed=array_append(dismissed,me.id)
      where id=p_id and me.id in (a,b) and winner is not null and not me.id=any(dismissed);
    return jsonb_build_object('status','idle');
  end if;
  if p_action in ('stealth','reveal') then
    if me.class <> 'shoplifter' then raise exception 'Only a Shoplifter can hide.' using errcode='PT403'; end if;
    select * into strict me from aotd.characters where id=p_character for update;
    select * into f from aotd.field_players where id=p_character for update;
    t := clock_timestamp();
    if p_action='stealth' then
      if f.zone is null or f.zone<>me.zone or f.seen_at <= t-interval '3 seconds' or
          not exists (select from aotd.field_motion m join aotd.servers s on s.id=me.server_id
            join aotd.presence p on p.character_id=m.id and p.server_id=s.id and p.user_id=me.user_id
            where m.id=me.id and m.zone=me.zone and m.x=me.pos_x and m.z=me.pos_z
              and m.at_time>t-interval '3 seconds' and s.ruleset='pvp'
              and aotd.open_field(m.zone,m.x,m.z)) then
        raise exception 'Move into the open PvP field before hiding.' using errcode='PT409';
      end if;
      if (f.cooldowns->>'stealth')::timestamptz>t or f.ready_at>t or
          (f.effects#>>'{stun,until}')::timestamptz>t or me.last_killed_at>t-interval '30 seconds' then
        raise exception 'Cannot enter stealth yet.' using errcode='PT429';
      end if;
      update aotd.field_players set stealth_until=t+interval '5 seconds',
        cooldowns=f.cooldowns || jsonb_build_object('stealth',t+interval '20 seconds')
        where id=p_character;
    else
      update aotd.field_players set stealth_until=null where id=p_character;
    end if;
    return aotd.field_snapshot(me.id,null,p_id,false) || aotd.field_veil(me.id);
  end if;
  if p_action like '%\_hidden' then      -- only the server decides which version it is
    raise exception 'Ability unavailable for this class. Refresh to see your PvP abilities.' using errcode='PT400';
  end if;
  select * into ability from aotd.field_moves
    where cls=me.class and action=case when p_action='attack' then 'basic' when rear_attack then 'backstab' else p_action end;
  if not found then
    raise exception 'Ability unavailable for this class. Refresh to see your PvP abilities.' using errcode='PT400';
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
  if me.class='shoplifter' and f.stealth_until>t and p_action in ('sucker_punch','expired_goods') then
    sneak := true;
    quiet := p_action='expired_goods';
    select * into strict ability from aotd.field_moves where cls=me.class and action=p_action || '_hidden';
  end if;
  skill := case when sneak then p_action else ability.action end;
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
    if (p_action not in ('attack','ambush') and not sneak) or p_id is not null then
      raise exception 'fight ended, attack again' using errcode='PT409';
    end if;
    pair.id := null;
  end if;
  if ability.reach>0 and foe.stealth_until>t then
    raise exception 'Target is hidden.' using errcode='PT409';
  end if;
  dx := me.pos_x - enemy.pos_x;
  dz := me.pos_z - enemy.pos_z;
  if rear_attack then
    if me.class<>'shoplifter' or f.stealth_until is null or f.stealth_until<=t then
      raise exception 'Backstab requires stealth.' using errcode='PT409';
    end if;
    ability.reach := 3;
    select m.face into heading from aotd.field_motion m where m.id=target_id;
    if heading is null or dx^2+dz^2 <= 0.0001 or
       dx*sin(heading)+dz*cos(heading) > -0.5*sqrt(dx^2+dz^2)+1e-8 then
      raise exception 'Move behind the target for Backstab.' using errcode='PT409';
    end if;
  elsif ability.action='backstab' and f.stealth_until>t then
    raise exception 'Use Backstab from behind while hidden.' using errcode='PT409';
  end if;
  if ability.reach>0 and
      (me.pos_x::float8-enemy.pos_x)^2+(me.pos_z::float8-enemy.pos_z)^2>ability.reach^2 then
    raise exception 'Move within % m to attack.',ability.reach using errcode='PT409';
  end if;
  -- Test after locking both players. Taking cover does not prevent using
  -- a self skill, reset a cooldown or end the chase.
  if ability.reach>0 and aotd.field_clear(me.zone,me.pos_x,me.pos_z,enemy.pos_x,enemy.pos_z) is not true then
    raise exception 'Target behind cover. Move for a clear line of sight.' using errcode='PT409';
  end if;
  if f.ready_at>t or (f.cooldowns->>skill)::timestamptz>t then
    raise exception 'Ability cooling down.' using errcode='PT429';
  end if;
  f.effects := aotd.field_active(f.effects,t);
  foe.effects := aotd.field_active(foe.effects,t);
  if ability.effect='ward' then
    f.effects := f.effects - array['stun','weaken','wound','expose'];
  elsif f.effects ? 'stun' then
    raise exception 'Stunned. Move to safety or cleanse.' using errcode='PT429';
  end if;
  if ability.effect='stun' and foe.effects ? 'ward' then
    raise exception 'Target is briefly immune to stuns.' using errcode='PT409';
  end if;
  if f.combat_at is null or f.combat_at<=t-interval '12 seconds' then f.hp:=100; end if;
  if foe.combat_at is null or foe.combat_at<=t-interval '12 seconds' then foe.hp:=100; end if;
  f.ready_at := t+interval '1 second';
  if ability.cd>0 then
    f.cooldowns := f.cooldowns || jsonb_build_object(skill,t+ability.cd*interval '1 second');
  end if;

  -- Apply existing modifiers before attaching new effects. Stuns lock skills
  -- only. A 4s ward prevents overlapping stuns even with several attackers.
  if ability.damage>0 then
    if dx^2+dz^2 > 0.0001 then
      update aotd.field_motion set face=atan2(-dx,-dz) where id=me.id;
    end if;
    if not quiet then f.stealth_until:=null; end if;
    raw := ability.damage * (case when rear_attack or (ability.action='backstab' and foe.effects ? 'stun') then 1.5 else 1 end)
      * (100 + coalesce((f.effects#>>'{fury,power}')::int,0))
      * (100 - coalesce((f.effects#>>'{weaken,power}')::int,0))
      * (100 + coalesce((foe.effects#>>'{expose,power}')::int,0)) / 1000000.0;
    damage := round(raw * (100 - coalesce((foe.effects#>>'{shield,power}')::int,0)) / 100.0);
    blocked := round(raw) - damage;
    damage := least(damage,foe.hp);
    foe.hp := foe.hp-damage;
    f.combat_at := t;
    foe.combat_at := t;
    pair.touched_at := t;
  end if;
  if ability.heal>0 then
    healing := least(100-f.hp,round(ability.heal *
      (100-coalesce((f.effects#>>'{wound,power}')::int,0))/100.0));
    f.hp := f.hp + healing;
  end if;
  if ability.effect is not null then
    fx := jsonb_build_object(ability.effect,jsonb_build_object('id',skill,
      'power',ability.power,'until',t+ability.duration*interval '1 second'));
    if ability.effect='stun' then
      fx := fx || jsonb_build_object('ward',jsonb_build_object('id',skill,
        'power',0,'until',t+interval '4 seconds'));
    end if;
    if ability.reach=0 then f.effects:=f.effects || fx;
    else foe.effects:=foe.effects || fx; end if;
  end if;
  event_id:=nextval('aotd.field_event');
  pair.event:=jsonb_build_object('by',me.id,'target',case when ability.reach=0 then me.id else target_id end,
    'action',case when rear_attack then 'ambush' else ability.action end,'damage',damage,'heal',healing,'blocked',blocked);
  update aotd.field_players set ready_at=f.ready_at,cooldowns=f.cooldowns,effects=f.effects,stealth_until=f.stealth_until,
    combat_at=f.combat_at,hp=f.hp,seq=event_id,event=pair.event where id=me.id;
  update aotd.field_players set hp=foe.hp,effects=foe.effects,combat_at=foe.combat_at,seq=event_id,event=pair.event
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
  return aotd.field_snapshot(me.id,null,pair.id,false) ||
    case when me.class='shoplifter' then aotd.field_veil(me.id) else '{}'::jsonb end;
end;
$$;
revoke all on function aotd.field_combat(uuid,text,uuid,uuid) from public, anon, authenticated;
grant execute on function aotd.field_combat(uuid,text,uuid,uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
