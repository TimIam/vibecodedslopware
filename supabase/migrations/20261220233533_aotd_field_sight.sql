-- Offensive abilities require a clear path in addition to reach and presence.
-- Tune outdoor spacing, control and sustain independently of PvE stats.
update aotd.field_moves set reach=11 where cls='stocker' and action='pallet_drop';
update aotd.field_moves set duration=1.3 where cls='auditor' and action='objection';
update aotd.field_moves set heal=21 where cls='mender' and action='snack_break';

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
    return aotd.field_snapshot(me.id,p_target,p_id,true);
  elsif p_action='dismiss' and p_id is not null then
    update aotd.field_pairs set dismissed=array_append(dismissed,me.id)
      where id=p_id and me.id in (a,b) and winner is not null and not me.id=any(dismissed);
    return jsonb_build_object('status','idle');
  end if;
  select * into ability from aotd.field_moves
    where cls=me.class and action=case when p_action='attack' then 'basic' else p_action end;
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
  if ability.reach>0 and
      (me.pos_x::float8-enemy.pos_x)^2+(me.pos_z::float8-enemy.pos_z)^2>ability.reach^2 then
    raise exception 'Move within % m to attack.',ability.reach using errcode='PT409';
  end if;
  -- Test after locking both players. Taking cover does not prevent using
  -- a self skill, reset a cooldown or end the chase.
  if ability.reach>0 and aotd.field_clear(me.zone,me.pos_x,me.pos_z,enemy.pos_x,enemy.pos_z) is not true then
    raise exception 'Target behind cover. Move for a clear line of sight.' using errcode='PT409';
  end if;
  if f.ready_at>t or (f.cooldowns->>ability.action)::timestamptz>t then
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
    f.cooldowns := f.cooldowns || jsonb_build_object(ability.action,t+ability.cd*interval '1 second');
  end if;

  -- Apply existing modifiers before attaching new effects. Stuns lock skills
  -- only. A 4s ward prevents overlapping stuns even with several attackers.
  if ability.damage>0 then
    raw := ability.damage * (case when ability.action='backstab' and foe.effects ? 'stun' then 1.5 else 1 end)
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
    fx := jsonb_build_object(ability.effect,jsonb_build_object('id',ability.action,
      'power',ability.power,'until',t+ability.duration*interval '1 second'));
    if ability.effect='stun' then
      fx := fx || jsonb_build_object('ward',jsonb_build_object('id',ability.action,
        'power',0,'until',t+interval '4 seconds'));
    end if;
    if ability.reach=0 then f.effects:=f.effects || fx;
    else foe.effects:=foe.effects || fx; end if;
  end if;
  event_id:=nextval('aotd.field_event');
  pair.event:=jsonb_build_object('by',me.id,'target',case when ability.reach=0 then me.id else target_id end,
    'action',ability.action,'damage',damage,'heal',healing,'blocked',blocked);
  update aotd.field_players set ready_at=f.ready_at,cooldowns=f.cooldowns,effects=f.effects,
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
  return aotd.field_snapshot(me.id,null,pair.id,false);
end;
$$;
revoke all on function aotd.field_combat(uuid,text,uuid,uuid) from public, anon, authenticated;
grant execute on function aotd.field_combat(uuid,text,uuid,uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
