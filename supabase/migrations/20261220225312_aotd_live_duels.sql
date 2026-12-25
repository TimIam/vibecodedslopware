-- Each duel is a single locked state machine. Array index 1 is challenger,
-- index 2 is defender. Only duel() can change it. No client-provided hits,
-- clocks, character stats, ownership, rewards or victory reports.
create table aotd.duels (
  id uuid primary key default gen_random_uuid(),
  challenger uuid not null references aotd.characters(id) on delete cascade,
  defender uuid not null references aotd.characters(id) on delete cascade,
  zone text not null,
  status text not null default 'pending' check (status in ('pending','active','ended','cancelled')),
  started_at timestamptz not null,
  expires_at timestamptz not null,
  seen timestamptz[] not null default '{null,null}',
  hp integer[] not null default '{100,100}',
  ready_at timestamptz[] not null default '{null,null}',
  heavy_at timestamptz[] not null default '{null,null}',
  guard_at timestamptz[] not null default '{null,null}',
  shield_until timestamptz[] not null default '{null,null}',
  seq integer not null default 1,
  event jsonb not null,
  winner uuid,
  corpse jsonb,
  check (challenger <> defender)
);
create index duels_challenger on aotd.duels(challenger, started_at desc);
create index duels_defender on aotd.duels(defender, started_at desc);
create index duels_expiry on aotd.duels(expires_at);
alter table aotd.duels enable row level security;
revoke all on aotd.duels from public, anon, authenticated;

-- Both participants must be present on the same PvP field. Positions are
-- the latest heartbeats, not coordinates supplied in a challenge or hit.
create function aotd.duel_eligible(a aotd.characters, b aotd.characters, field text)
returns boolean language sql stable set search_path = '' as $$
  select a.user_id <> b.user_id and a.server_id = b.server_id
     and exists(select from aotd.servers s where s.id = a.server_id and s.ruleset = 'pvp')
     and a.zone = field and b.zone = field
     and field in (
       'furrowfield','millbrook_downs','scarecrow_ridge','gillshade_glen','puffcap_thicket',
       'mycelmere_bog','tinker_terraces','slagstep_pass','whistling_shafts','foothill_lots',
       'tuskgrass_plains','truffle_barrows','thornback_mesa','dewdrop_isle','moonpetal_isle',
       'tidewick_reef','middling_wood','greying_fields','the_tollroad','haggler_flats',
       'wilted_orchard','rimefrost_hollows','icebox_steppe','coldstore_peaks','dustmarket_ruins',
       'markdown_mire','ashen_outlet','vanishing_quarter','grimstock_crater','the_endcap'
     )
     and (a.pos_x::float8 - b.pos_x)^2 + (a.pos_z::float8 - b.pos_z)^2 <= 225
     and aotd.is_present(a.id) and aotd.is_present(b.id)
$$;
revoke all on function aotd.duel_eligible(aotd.characters,aotd.characters,text) from public, anon, authenticated;

-- Reuse the original report_kill validation and atomic protected-slot, bounty
-- and corpse rules. A surrender can be authorized by the losing client, so
-- ownership checks are performed at the public entry points instead.

create function aotd.settle_duel_kill(p_killer uuid, p_victim uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_k aotd.characters;
  v_v aotd.characters;
  v_s aotd.servers;
  v_corpse aotd.corpses;
  v_n int; v_bounty bigint := 0;
begin
  select * into strict v_k from aotd.characters where id = p_killer;
  select * into v_s from aotd.servers where id = v_k.server_id;
  if v_s.ruleset <> 'pvp' then raise exception 'there is no PvP on this server' using errcode = 'PT403'; end if;
  select * into v_v from aotd.characters where id = p_victim;
  if v_v.id is null or v_v.server_id <> v_k.server_id then raise exception 'no such player here' using errcode = 'PT404'; end if;
  if v_v.id = v_k.id or v_v.user_id = v_k.user_id then raise exception 'you cannot kill yourself for loot' using errcode = 'PT400'; end if;
  if not aotd.is_present(v_k.id) or not aotd.is_present(v_v.id) then
    raise exception 'both players must be in the world' using errcode = 'PT409';
  end if;

  perform 1 from aotd.characters where id in (v_k.id, v_v.id) order by id for update;
  select * into v_k from aotd.characters where id = p_killer;
  select * into v_v from aotd.characters where id = p_victim;
  if v_v.zone <> v_k.zone or sqrt(power(v_v.pos_x - v_k.pos_x, 2) + power(v_v.pos_z - v_k.pos_z, 2)) > 60 then
    raise exception 'too far away' using errcode = 'PT409';
  end if;
  if v_v.last_killed_at is not null and v_v.last_killed_at > now() - interval '30 seconds' then
    raise exception 'that player was just killed' using errcode = 'PT429';
  end if;
  if v_k.last_kill_at is not null and v_k.last_kill_at > now() - interval '3 seconds' then
    raise exception 'slow down' using errcode = 'PT429';
  end if;

  insert into aotd.corpses (server_id, victim_id, killer_id, pos_x, pos_y, pos_z, zone)
  values (v_s.id, v_v.id, v_k.id, v_v.pos_x, v_v.pos_y, v_v.pos_z, v_v.zone) returning * into v_corpse;
  update aotd.items set container = 'corpse', slot = null, corpse_id = v_corpse.id
   where owner_id = v_v.id and container = 'bag' and not (slot = any (v_v.protected_slots))
     and not (slot is not distinct from v_v.goods_slot and kind in ('goods', 'material') and aotd.has_unlock(v_v.id, 'leg_bag_holding_on'));
  get diagnostics v_n = row_count;
  -- The Bag of Holding On kept its goods slot: the NPC insurer pays the killer a bounty on that stack.
  select greatest(1, aotd.jround(i.value * aotd.cfg('goods_slot_bounty')::float8)) into v_bounty from aotd.items i
   where i.owner_id = v_v.id and i.container = 'bag' and i.slot = v_v.goods_slot and i.kind in ('goods', 'material')
     and not (i.slot = any (v_v.protected_slots)) and aotd.has_unlock(v_v.id, 'leg_bag_holding_on');
  v_bounty := coalesce(v_bounty, 0);
  update aotd.characters set last_killed_at = now(), deaths = deaths + 1 where id = v_v.id;
  update aotd.characters set last_kill_at = now(), kills = kills + 1, gold = least(gold + v_bounty, 1000000000000) where id = v_k.id;
  insert into aotd.kills (server_id, killer_id, victim_id, corpse_id, items) values (v_s.id, v_k.id, v_v.id, v_corpse.id, v_n);
  return aotd.corpse_json(v_corpse.id) || jsonb_build_object('bounty', v_bounty);
end;
$$;
revoke all on function aotd.settle_duel_kill(uuid,uuid) from public, anon, authenticated;

-- Call only after locking both characters in UUID order. Lock the duel itself
-- before comparing its expiry, since a poll can extend that deadline.
create function aotd.duel_busy(first_id uuid, second_id uuid) returns boolean
language plpgsql set search_path = '' as $$
declare deadline timestamptz;
begin
  for deadline in
    select x.expires_at from aotd.duels x
     where x.status in ('pending','active')
       and (x.challenger in (first_id,second_id) or x.defender in (first_id,second_id))
     order by x.id for update
  loop
    if deadline > clock_timestamp() then return true; end if;
  end loop;
  return false;
end;
$$;
revoke all on function aotd.duel_busy(uuid,uuid) from public, anon, authenticated;

-- Legacy explicit two-party confirmations cannot be used on either side of
-- an open duel. Serialize against invitations using the same character order.
create or replace function aotd.report_kill(p_killer uuid, p_victim uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform aotd.mine(p_killer);
  perform 1 from aotd.characters where id in (p_killer,p_victim) order by id for update;
  if aotd.duel_busy(p_killer,p_victim) then
    raise exception 'finish your duel first' using errcode = 'PT409';
  end if;
  return aotd.settle_duel_kill(p_killer,p_victim);
end;
$$;

create function aotd.duel_fighter(c aotd.characters, d aotd.duels, i int, t timestamptz)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'race', c.race, 'cls', c.class,
    'hp', d.hp[i], 'max', 100,
    'cd_ms', greatest(0,ceil(extract(epoch from d.ready_at[i] - t)*1000)),
    'heavy_ms', greatest(0,ceil(extract(epoch from d.heavy_at[i] - t)*1000)),
    'guard_ms', greatest(0,ceil(extract(epoch from d.shield_until[i] - t)*1000)),
    'guard_cd_ms', greatest(0,ceil(extract(epoch from d.guard_at[i] - t)*1000))
  )
$$;
revoke all on function aotd.duel_fighter(aotd.characters,aotd.duels,int,timestamptz) from public, anon, authenticated;

create function aotd.duel(p_character uuid, p_action text default 'poll',
                          p_target uuid default null, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me aotd.characters := aotd.mine(p_character);
  d aotd.duels;
  a aotd.characters;
  b aotd.characters;
  t timestamptz;
  i integer;
  j integer;
  damage integer := 0;
  defeated uuid;
  dirty boolean := false;
begin
  if p_action is null or p_action not in
      ('poll','challenge','cancel','decline','accept','strike','heavy','guard','surrender') then
    raise exception 'unknown duel action' using errcode = 'PT400';
  end if;
  if p_action = 'challenge' then
    if p_target is null or p_target = me.id or p_id is not null then
      raise exception 'choose another player to duel' using errcode = 'PT400';
    end if;
    -- No two invitations can simultaneously reserve either participant.
    perform 1 from aotd.characters where id in (me.id,p_target) order by id for update;
    select * into a from aotd.characters where id = me.id;
    select * into b from aotd.characters where id = p_target;
    if aotd.duel_eligible(a,b,a.zone) is not true then
      raise exception 'meet within 15 units in the same PvP field' using errcode = 'PT409';
    end if;
    if aotd.duel_busy(a.id,b.id) then
      raise exception 'a player is already in a duel' using errcode = 'PT409';
    end if;
    t := clock_timestamp();
    if greatest(a.last_killed_at,b.last_killed_at) > t - interval '30 seconds' then
      raise exception 'wait 30 seconds after a PvP death' using errcode = 'PT429';
    end if;
    if greatest(a.last_kill_at,b.last_kill_at) > t - interval '3 seconds' then
      raise exception 'wait 3 seconds after a PvP win' using errcode = 'PT429';
    end if;
    -- Keep recent results available for reconnects without growing forever.
    delete from aotd.duels where id in (select x.id from aotd.duels x
      where x.expires_at < t - interval '10 minutes' limit 100 for update skip locked);
    insert into aotd.duels(challenger,defender,zone,started_at,expires_at,seen,event)
    values (a.id,b.id,a.zone,t,t+interval '20 seconds',array[t,t],
            jsonb_build_object('by',me.id,'action','challenge','damage',0))
    returning * into d;
  else
    if p_action <> 'poll' and p_id is null then
      raise exception 'a duel id is required' using errcode = 'PT400';
    end if;
    select * into d from aotd.duels x
      where (x.challenger = me.id or x.defender = me.id)
        and (case when p_id is not null then x.id = p_id
                  else x.expires_at > clock_timestamp() - interval '60 seconds' end)
      order by x.started_at desc limit 1;
    if not found then
      if p_action = 'poll' then return jsonb_build_object('status','idle'); end if;
      raise exception 'duel not found' using errcode = 'PT404';
    end if;

    if d.status in ('active','pending') then
      -- Take character locks before the match on actions. Polling only takes
      -- the match lock and never waits for a heartbeat or inventory change.
      if p_action <> 'poll' then
        perform 1 from aotd.characters where id in (d.challenger,d.defender) order by id for update;
      end if;
      select * into strict d from aotd.duels x where x.id = d.id for update;
    end if;
    select * into strict a from aotd.characters where id = d.challenger;
    select * into strict b from aotd.characters where id = d.defender;
    t := clock_timestamp();
    i := case when me.id = a.id then 1 else 2 end;
    j := 3-i;

    -- Replays and late packets see the terminal snapshot, never another kill.
    if d.status in ('active','pending') then
      if t >= d.expires_at or aotd.duel_eligible(a,b,d.zone) is not true then
        d.status := 'cancelled';
        d.event := jsonb_build_object('action','expired','by',null,'damage',0);
        d.seq := d.seq + 1;
        d.expires_at := least(t,d.expires_at);
        dirty := true;
      elsif p_action <> 'poll' then
        if d.status = 'pending' then
          if (i = 2 and p_action = 'decline') or (i = 1 and p_action = 'cancel') then
            d.status := 'cancelled';
            d.expires_at := t;
          elsif i = 2 and p_action = 'accept' then
            d.status := 'active';
            d.ready_at := array[t + interval '3 seconds',t + interval '3 seconds'];
            d.seen := array[t,t];
          else
            raise exception 'waiting for the other player' using errcode = 'PT409';
          end if;
        elsif p_action = 'surrender' then
          defeated := me.id;
          d.winner := case when i = 1 then b.id else a.id end;
          d.hp[i] := 0;
        elsif p_action in ('strike','heavy','guard') then
          if d.ready_at[i] > t or (p_action = 'heavy' and d.heavy_at[i] > t)
                               or (p_action = 'guard' and d.guard_at[i] > t) then
            raise exception 'ability cooling down' using errcode = 'PT429';
          end if;
          d.ready_at[i] := t + interval '1 second';
          if p_action = 'guard' then
            d.shield_until[i] := t + interval '2 seconds';
            d.guard_at[i] := t + interval '6 seconds';
          else
            damage := case when p_action = 'heavy' then 30 else 15 end;
            if p_action = 'heavy' then d.heavy_at[i] := t + interval '5 seconds'; end if;
            if d.shield_until[j] > t then damage := (damage + 3) / 4; end if;
            damage := least(d.hp[j],damage);
            d.hp[j] := d.hp[j] - damage;
            if d.hp[j] = 0 then
              d.winner := me.id;
              defeated := case when j = 1 then a.id else b.id end;
            end if;
          end if;
        else
          raise exception 'duel already started' using errcode = 'PT409';
        end if;
        if defeated is not null then
          -- Consent comes from accepting the duel. Mint and consume a single
          -- matching confirmation inside this transaction, including surrender.
          insert into aotd.defeat_confirmations(victim_id,killer_id,zone,expires_at)
          values(defeated,d.winner,d.zone,t+interval '30 seconds')
          on conflict(victim_id) do update set killer_id=excluded.killer_id,
            zone=excluded.zone, expires_at=excluded.expires_at;
          d.corpse := aotd.settle_duel_kill(d.winner,defeated);
          d.status := 'ended';
          d.expires_at := t;
        end if;
        d.seq := d.seq + 1;
        d.event := jsonb_build_object('by',me.id,'action',p_action,'damage',damage);
        dirty := true;
      end if;

      if d.status = 'active' then
        -- Avoid writing on every poll. Each fighter maintains their own
        -- deadline, with a hard overall limit of three minutes from acceptance.
        if dirty or t >= d.seen[i] + interval '1 second' then
          d.seen[i] := t;
          if p_action = 'accept' then d.started_at := t; end if;
          d.expires_at := least(d.started_at + interval '3 minutes',
                                least(d.seen[1],d.seen[2]) + interval '15 seconds');
          dirty := true;
        end if;
      end if;
      if dirty then
        update aotd.duels set status=d.status, started_at=d.started_at, expires_at=d.expires_at,
          seen=d.seen, hp=d.hp, ready_at=d.ready_at, heavy_at=d.heavy_at,
          guard_at=d.guard_at, shield_until=d.shield_until, seq=d.seq, event=d.event,
          winner=d.winner, corpse=d.corpse where id=d.id;
      end if;
    end if;
  end if;
  return jsonb_build_object('id',d.id,'status',d.status,'seq',d.seq,'zone',d.zone,
    'a',aotd.duel_fighter(a,d,1,t),'b',aotd.duel_fighter(b,d,2,t),
    'expires_ms',greatest(0,ceil(extract(epoch from d.expires_at - t)*1000)),
    'round_ms',case when d.status = 'active' then
      greatest(0,ceil(extract(epoch from d.started_at + interval '3 minutes' - t)*1000)) else 0 end,
    'winner',d.winner,'corpse',d.corpse,'last',d.event);
end;
$$;
revoke all on function aotd.duel(uuid,text,uuid,uuid) from public, anon, authenticated;
grant execute on function aotd.duel(uuid,text,uuid,uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
