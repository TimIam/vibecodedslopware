-- Aisle of the Damned: the siege endgame (aisle-of-the-damned/docs/SIEGE.md). Four zones with a keep each and the Understock,
-- the dungeon that opens to whoever holds all four. Here are the rules; the two files after this one bring the data.
--
-- 1. Sizes: the four siege zones and siege_depths are fields too (aotd.field_zones), with their own half. No road leads to
--    any of them (aotd.field_roads): only aotd.siege_travel puts a character there, and no walk can.
-- 2. aotd.siege_keeps: who holds a keep on a server, its doors, its lord and the warband. The rules are those of
--    js/siege/rules.js; change both together. Nothing runs by the clock: whoever looks settles what was due.
-- 3. A client reports its hits (monsters and doors are fought on the client, as everywhere); the server caps a report by
--    hitMax and by the time since the last one, and keeps the order gate, inner door, lord, flag.
-- 4. aotd.siege_entry: whom the server let down. Lost lanyards and whatever else has the source 'understock' drop for them
--    alone. Whoever is inside when a keep falls may stay until they leave.
-- 5. A refusal by the rules comes back as { ok: false, reason, state } (reasons: js/siege/rules.js and REASONS in
--    js/siege/net.js), so that the client gets the state it had wrong; everything else is an error as usual.
-- The game that is live while this is applied calls none of it. Nothing is dropped or deleted. Safe to run again.

-- ---- 1. sizes ---------------------------------------------------------------------------------------------------
create or replace function aotd.siege_zones() returns text[]
language sql immutable set search_path = '' as $$
  select array['siege_broiler','siege_greens','siege_bestby','siege_freezer']
$$;
create or replace function aotd.field_zones() returns text[]
language sql immutable set search_path = '' as $$
  select array['furrowfield','millbrook_downs','scarecrow_ridge','gillshade_glen','puffcap_thicket',
    'mycelmere_bog','tinker_terraces','slagstep_pass','whistling_shafts','foothill_lots',
    'tuskgrass_plains','truffle_barrows','thornback_mesa','dewdrop_isle','moonpetal_isle',
    'tidewick_reef','middling_wood','greying_fields','the_tollroad','haggler_flats',
    'wilted_orchard','rimefrost_hollows','icebox_steppe','coldstore_peaks','dustmarket_ruins',
    'markdown_mire','ashen_outlet','vanishing_quarter','grimstock_crater','the_endcap',
    'siege_broiler','siege_greens','siege_bestby','siege_freezer','siege_depths']
$$;
-- js/siege/data.js: SIEGE_HALF = 1240, DEPTHS_HALF = 900
create or replace function aotd.zone_bounds(z text) returns float8[]
language sql immutable set search_path = '' as $$
  select case when z = 'town' then array[300, 240]::float8[]
              when z = 'siege_depths' then array[900, 900]::float8[]
              when z = any (aotd.siege_zones()) then array[1240, 1240]::float8[]
              when aotd.is_field(z) then array[640, 640]::float8[] end
$$;

-- ---- 2. tables --------------------------------------------------------------------------------------------------
-- BEGIN GENERATED SIEGE CONFIG
insert into aotd.config (key, value) values ('siege', '{"doorHp":{"gate":120000,"inner":160000},"lordHp":260000,"hitMax":9000,"hitEvery":1,"holdSecs":8,"lockSecs":900,"rebuildPct":0.5,"repair":{"pct":0.1,"gold":25,"everySecs":10},"resetSecs":600,"raidEvery":[2100,3600],"raidWarnSecs":120,"raidSecs":600,"raidStrength":60,"bonus":{"damage":0.04,"health":0.04,"lanyards":0.1},"level":25,"raidWaves":5,"raidKillsMax":20,"defaultFlag":{"a":7,"b":1,"pattern":1,"emblem":1},"flag":{"colors":12,"patterns":8,"emblems":12},"lanyardsMax":200,"lanyardsPerMin":40}'::jsonb)
on conflict (key) do update set value = excluded.value;
-- END GENERATED SIEGE CONFIG

alter table aotd.syndicates add column if not exists flag jsonb;      -- { a, b, pattern, emblem }; null: the default one

create table if not exists aotd.siege_keeps (
  server_id bigint not null references aotd.servers(id) on delete cascade,
  keep text not null check (keep ~ '^siege_[a-z]{1,30}$'),
  owner_kind text check (owner_kind in ('players', 'syndicate')),      -- null: monsters
  syndicate_id bigint references aotd.syndicates(id) on delete set null,
  since timestamptz not null default now(),
  lock_until timestamptz, touched timestamptz,
  gate_hp int not null check (gate_hp >= 0), inner_hp int not null check (inner_hp >= 0), lord_hp int not null check (lord_hp >= 0),
  lord_fell timestamptz,
  raid_at timestamptz, raid_until timestamptz, raid_strength int, raid_max int, raid_wave int, next_raid timestamptz,
  primary key (server_id, keep)
);
create index if not exists siege_keeps_syndicate on aotd.siege_keeps (syndicate_id);
-- When a character last reported something: what the next report may carry.
create table if not exists aotd.siege_reports (
  character_id uuid primary key references aotd.characters(id) on delete cascade,
  hit_at timestamptz, kills_at timestamptz, repair_at timestamptz
);
create table if not exists aotd.siege_entry (
  character_id uuid primary key references aotd.characters(id) on delete cascade,
  at timestamptz not null, left_at timestamptz,
  lanyards float8 not null default 0, paid_at timestamptz not null default '-infinity'      -- what claim_loot may still pay: siege_purse
);
-- Where the portals and the keeps stand, and what the merchant sells (both generated, in the next two files).
create table if not exists aotd.siege_places (
  zone text primary key,
  x float8 not null, z float8 not null,              -- the portal
  out_x float8 not null, out_z float8 not null,      -- where it puts you
  keep_x float8, keep_z float8, keep_r float8, flag_x float8, flag_z float8
);
create table if not exists aotd.siege_offers (
  id text primary key, cost int not null check (cost > 0), item jsonb not null
);
alter table aotd.siege_keeps enable row level security;
alter table aotd.siege_reports enable row level security;
alter table aotd.siege_entry enable row level security;
alter table aotd.siege_places enable row level security;
alter table aotd.siege_offers enable row level security;
revoke all on aotd.siege_keeps, aotd.siege_reports, aotd.siege_entry, aotd.siege_places, aotd.siege_offers from public, anon, authenticated;

create or replace function aotd.siege_cfg() returns jsonb
language sql stable security definer set search_path = '' as $$ select value from aotd.config where key = 'siege' $$;
create or replace function aotd.siege_secs(p_key text) returns interval
language sql stable security definer set search_path = '' as $$ select make_interval(secs => (aotd.siege_cfg() ->> p_key)::float8) $$;
create or replace function aotd.siege_ms(t timestamptz) returns bigint
language sql immutable security definer set search_path = '' as $$ select floor(extract(epoch from t) * 1000)::bigint $$;

-- ---- 3. the keeps ------------------------------------------------------------------------------------------------
-- rules.js settle(): seeds what is missing, begins and ends warbands, heals what nobody has touched. p_keep null: all four.
create or replace function aotd.siege_settle(p_server bigint, p_keep text default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  r jsonb := aotd.siege_cfg(); t timestamptz := clock_timestamp(); k aotd.siege_keeps;
  v_gate int := (r #>> '{doorHp,gate}')::int; v_inner int := (r #>> '{doorHp,inner}')::int; v_lord int := (r ->> 'lordHp')::int;
  v_warn interval := aotd.siege_secs('raidWarnSecs'); v_reset interval := aotd.siege_secs('resetSecs');
  v_lo float8 := (r #>> '{raidEvery,0}')::float8; v_hi float8 := (r #>> '{raidEvery,1}')::float8;
begin
  if (select count(*) from aotd.siege_keeps where server_id = p_server) < cardinality(aotd.siege_zones()) then
    insert into aotd.siege_keeps (server_id, keep, since, gate_hp, inner_hp, lord_hp)
    select p_server, z, t, v_gate, v_inner, v_lord from unnest(aotd.siege_zones()) z on conflict do nothing;
  end if;
  for k in select * from aotd.siege_keeps s
            where s.server_id = p_server and (p_keep is null or s.keep = p_keep)
              and case when s.owner_kind = 'players' then
                         case when s.raid_at is null then s.next_raid is null or s.next_raid - v_warn <= t
                              else s.raid_until <= t or (s.raid_wave = 0 and s.raid_at <= t) end
                       else s.touched <= t - v_reset or (s.owner_kind = 'syndicate' and s.syndicate_id is null) end
            order by s.keep for update loop
    if k.owner_kind = 'players' then
      if k.raid_at is null and k.next_raid is null then
        k.next_raid := greatest(t, k.lock_until) + make_interval(secs => v_lo + random() * (v_hi - v_lo));
      end if;
      if k.raid_at is null and k.next_raid - v_warn <= t then
        k.raid_at := greatest(k.next_raid, t + v_warn); k.raid_until := k.raid_at + aotd.siege_secs('raidSecs');
        k.raid_strength := (r ->> 'raidStrength')::int; k.raid_max := k.raid_strength; k.raid_wave := 0; k.next_raid := null;
      end if;
      if k.raid_wave = 0 and k.raid_at <= t then k.raid_wave := 1; end if;
      if k.raid_until <= t then                                   -- strength left and its time is up: lost
        k := aotd.siege_fresh(k, null, null, t);
      end if;
    elsif k.owner_kind = 'syndicate' and k.syndicate_id is null then      -- the syndicate is no more
      k := aotd.siege_fresh(k, null, null, t);
    elsif k.touched <= t - v_reset then
      k.touched := null; k.lord_hp := v_lord; k.lord_fell := null;
      if k.owner_kind is null then k.gate_hp := v_gate; k.inner_hp := v_inner; end if;      -- a syndicate's doors cost gold
    end if;
    perform aotd.siege_save(k);
  end loop;
end;
$$;
-- A keep that has just changed hands (rules.js monsterKeep and held). Only the row it is given; siege_save writes it.
create or replace function aotd.siege_fresh(k aotd.siege_keeps, p_kind text, p_syndicate bigint, t timestamptz) returns aotd.siege_keeps
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb := aotd.siege_cfg(); v_pct float8 := case when p_kind is null then 1 else (r ->> 'rebuildPct')::float8 end;
begin
  k.owner_kind := p_kind; k.syndicate_id := p_syndicate; k.since := t;
  k.lock_until := case when p_kind is not null then t + aotd.siege_secs('lockSecs') end;
  k.touched := case when p_kind is not null then t end;
  k.gate_hp := aotd.jround((r #>> '{doorHp,gate}')::float8 * v_pct); k.inner_hp := aotd.jround((r #>> '{doorHp,inner}')::float8 * v_pct);
  k.lord_hp := (r ->> 'lordHp')::int; k.lord_fell := null;
  k.raid_at := null; k.raid_until := null; k.raid_strength := null; k.raid_max := null; k.raid_wave := null; k.next_raid := null;
  return k;
end;
$$;
create or replace function aotd.siege_save(k aotd.siege_keeps) returns void
language sql volatile security definer set search_path = '' as $$
  update aotd.siege_keeps set owner_kind = k.owner_kind, syndicate_id = k.syndicate_id, since = k.since, lock_until = k.lock_until,
    touched = k.touched, gate_hp = k.gate_hp, inner_hp = k.inner_hp, lord_hp = k.lord_hp, lord_fell = k.lord_fell, raid_at = k.raid_at,
    raid_until = k.raid_until, raid_strength = k.raid_strength, raid_max = k.raid_max, raid_wave = k.raid_wave, next_raid = k.next_raid
   where server_id = k.server_id and keep = k.keep
$$;

create or replace function aotd.syndicate_of(p_id uuid) returns bigint
language sql stable security definer set search_path = '' as $$ select syndicate_id from aotd.syndicate_members where character_id = p_id $$;
create or replace function aotd.syndicate_flag(p_syndicate bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(flag, aotd.siege_cfg() -> 'defaultFlag') from aotd.syndicates where id = p_syndicate
$$;
-- rules.js owns()
create or replace function aotd.siege_owns(k aotd.siege_keeps, p_syndicate bigint) returns boolean
language sql immutable security definer set search_path = '' as $$
  select coalesce(k.owner_kind = 'players' or (k.owner_kind = 'syndicate' and k.syndicate_id = p_syndicate), false)
$$;
create or replace function aotd.siege_open(p_c aotd.characters) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) = cardinality(aotd.siege_zones()) from aotd.siege_keeps k
   where k.server_id = p_c.server_id and k.keep = any (aotd.siege_zones()) and aotd.siege_owns(k, aotd.syndicate_of(p_c.id))
$$;

-- The state in the shape of rules.js, times in this server's milliseconds beside `now` (js/siege/net.js moves them to the client's clock).
create or replace function aotd.siege_json(p_c aotd.characters) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', aotd.siege_ms(clock_timestamp()),
    'ruleset', (select ruleset from aotd.servers where id = p_c.server_id),
    'depths_open', aotd.siege_open(p_c),
    'inside', p_c.zone = 'siege_depths' and exists (select from aotd.siege_entry e where e.character_id = p_c.id and e.left_at is null),
    'syndicate', (select jsonb_build_object('id', s.id, 'name', s.name, 'tag', s.tag, 'rank', m.rank, 'flag', aotd.syndicate_flag(s.id))
                    from aotd.syndicate_members m join aotd.syndicates s on s.id = m.syndicate_id where m.character_id = p_c.id),
    'keeps', (select jsonb_object_agg(k.keep, jsonb_build_object(
        'owner', case when k.owner_kind = 'players' then '{"kind":"players"}'::jsonb
                      when s.id is not null then jsonb_build_object('kind', 'syndicate', 'id', s.id, 'name', s.name, 'tag', s.tag, 'flag', aotd.syndicate_flag(s.id)) end,
        'since', aotd.siege_ms(k.since), 'lockUntil', coalesce(aotd.siege_ms(k.lock_until), 0), 'touched', coalesce(aotd.siege_ms(k.touched), 0),
        'doors', jsonb_build_object('gate', jsonb_build_object('hp', k.gate_hp, 'max', c.r #> '{doorHp,gate}'),
                                    'inner', jsonb_build_object('hp', k.inner_hp, 'max', c.r #> '{doorHp,inner}')),
        'lord', jsonb_build_object('hp', k.lord_hp, 'max', c.r -> 'lordHp'),
        'raid', case when k.raid_at is not null then jsonb_build_object('id', k.keep || ':' || aotd.siege_ms(k.raid_at), 'at', aotd.siege_ms(k.raid_at),
                  'until', aotd.siege_ms(k.raid_until), 'strength', k.raid_strength, 'max', k.raid_max, 'wave', k.raid_wave) end,
        'nextRaid', aotd.siege_ms(k.next_raid)))
      from aotd.siege_keeps k left join aotd.syndicates s on s.id = k.syndicate_id and k.owner_kind = 'syndicate', (select aotd.siege_cfg() r) c
     where k.server_id = p_c.server_id))
$$;
create or replace function aotd.siege_answer(p_c aotd.characters, p_reason text, p_more jsonb default '{}') returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', p_reason is null, 'reason', p_reason, 'state', aotd.siege_json(p_c)) || p_more
$$;

create or replace function aotd.siege_state(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character);
begin
  perform aotd.siege_settle(v_c.server_id);
  return aotd.siege_json(v_c);
end;
$$;

-- ---- 4. who is in the Understock ----------------------------------------------------------------------------------
-- What an admitted character may loot: while inside, and for three minutes after, for the game sends its loot in batches.
create or replace function aotd.siege_admitted(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from aotd.siege_entry e join aotd.characters c on c.id = e.character_id where e.character_id = p_id
    and case when e.left_at is null then c.zone = 'siege_depths' or e.at > clock_timestamp() - interval '3 minutes'
             else e.left_at > clock_timestamp() - interval '3 minutes' end)
$$;
-- Every write of a character's zone comes through here: the heartbeat of a PvE server, field_path, a ride, a recall. The
-- Understock is only for whom siege_travel let in, and leaving it ends that. Nobody else is refused with an error, for
-- that would cost them their seat: they stay where they were. A heartbeat sent just before the portal may arrive just
-- after it, so for 90 seconds a wrong zone neither ends the admission nor bars the way back.
create or replace function aotd.siege_door() returns trigger
language plpgsql security definer set search_path = '' as $$
declare e aotd.siege_entry; v_new boolean;
begin
  select * into e from aotd.siege_entry where character_id = new.id;
  v_new := coalesce(e.at > clock_timestamp() - interval '90 seconds', false);
  if new.zone = 'siege_depths' then
    if e.character_id is null or e.left_at is not null or (old.zone <> 'siege_depths' and not v_new) then
      if old.zone = 'siege_depths' then new.zone := 'middling_wood'; new.pos_x := (aotd.spawn_point('middling_wood'))[1]; new.pos_z := (aotd.spawn_point('middling_wood'))[2];
      else new.zone := old.zone; new.pos_x := old.pos_x; new.pos_y := old.pos_y; new.pos_z := old.pos_z; end if;
    end if;
  elsif e.left_at is null and not v_new then
    update aotd.siege_entry set left_at = clock_timestamp() where character_id = new.id and left_at is null;
  end if;
  return new;
end;
$$;
create or replace trigger siege_door before update of zone on aotd.characters for each row
when (old.zone = 'siege_depths' or new.zone = 'siege_depths') execute function aotd.siege_door();
-- The same for the movement row of a PvP server, which is the server's own word: a rock jump or a healer cannot bring
-- anybody in. PT422 is what field_path answers with "you are still where you were".
create or replace function aotd.siege_step() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from aotd.siege_entry where character_id = new.id and left_at is null) then
    raise exception 'the way down is shut' using errcode = 'PT422';
  end if;
  return new;
end;
$$;
create or replace trigger siege_step before insert or update of zone on aotd.field_motion for each row
when (new.zone = 'siege_depths') execute function aotd.siege_step();
-- A fall down there is like in any dungeon: the body lies outside, by the portal, whether the client reports it before
-- or after it has left. (Whom a player killed lies where they fell: aotd.settle_duel_kill, kind 'kill'.)
create or replace function aotd.siege_body() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p aotd.siege_places;
begin
  select * into p from aotd.siege_places where zone = 'middling_wood';
  if p.zone is not null then new.zone := p.zone; new.pos_x := p.out_x; new.pos_z := p.out_z; end if;
  return new;
end;
$$;
create or replace trigger siege_body before insert on aotd.corpses for each row
when (new.zone = 'siege_depths' and new.kind = 'death' and new.killer_id is null) execute function aotd.siege_body();

-- Through a portal: one of the four zones, 'siege_depths', or 'home' (the Middling Wood). From the Understock 'home' works
-- from anywhere, for that is where a fall wakes you.
create or replace function aotd.siege_travel(p_character uuid, p_zone text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.horse_rider(p_character); v_at record; v_from aotd.siege_places; v_to aotd.siege_places; v_down boolean;
begin
  select * into v_to from aotd.siege_places where zone = case when p_zone = 'home' then 'middling_wood' else p_zone end;
  if v_to.zone is null then raise exception 'the portal does not lead there' using errcode = 'PT404'; end if;
  if v_c.level < (aotd.siege_cfg() ->> 'level')::int then raise exception 'the portal is for level %', aotd.siege_cfg() ->> 'level' using errcode = 'PT403'; end if;
  select * into v_at from aotd.horse_where(v_c);
  select * into v_from from aotd.siege_places where zone = v_at.zone;
  v_down := v_at.zone = 'siege_depths' and p_zone = 'home';
  if v_from.zone is null or not (v_down or coalesce((v_at.x - v_from.x)^2 + (v_at.z - v_from.z)^2 <= 20 * 20, false)) then
    raise exception 'stand by the portal first' using errcode = 'PT409';
  end if;
  if aotd.horse_fighting(v_c.id) and not (v_down and (v_c.last_killed_at > clock_timestamp() - interval '60 seconds'
       or exists (select from aotd.field_players f where f.id = v_c.id and f.zone is not null and f.hp <= 0))) then
    raise exception 'not in the middle of a fight' using errcode = 'PT409';
  end if;
  perform aotd.siege_settle(v_c.server_id);
  if p_zone = 'siege_depths' then
    if not aotd.siege_open(v_c) then return aotd.siege_answer(v_c, 'shut'); end if;
    insert into aotd.siege_entry (character_id, at) values (v_c.id, clock_timestamp())
    on conflict (character_id) do update set at = excluded.at, left_at = null;
  else
    update aotd.siege_entry set left_at = clock_timestamp() where character_id = v_c.id and left_at is null;
  end if;
  perform aotd.horse_put(v_c, v_to.zone, v_to.out_x, v_to.out_z);
  v_c.zone := v_to.zone;
  return aotd.siege_answer(v_c, null, jsonb_build_object('zone', v_to.zone, 'x', v_to.out_x, 'z', v_to.out_z));
end;
$$;

-- ---- 5. fighting for a keep -----------------------------------------------------------------------------------------
-- The caller at a keep: level 25, a seat, in its zone; on a PvP server, where the server knows the spot, within p_reach
-- metres of its walls and on their feet.
create or replace function aotd.siege_fighter(p_character uuid, p_keep text, p_reach float8 default 60) returns aotd.characters
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.horse_rider(p_character); v_at record; v_p aotd.siege_places;
begin
  if (p_keep = any (aotd.siege_zones())) is not true then raise exception 'there is no such keep' using errcode = 'PT404'; end if;
  if v_c.level < (aotd.siege_cfg() ->> 'level')::int then raise exception 'sieges are for level %', aotd.siege_cfg() ->> 'level' using errcode = 'PT403'; end if;
  select * into v_at from aotd.horse_where(v_c);
  if v_at.zone is distinct from p_keep then raise exception 'you are not there' using errcode = 'PT409'; end if;
  if exists (select from aotd.servers where id = v_c.server_id and ruleset = 'pvp') then
    select * into v_p from aotd.siege_places where zone = p_keep;
    if v_p.keep_x is not null and ((v_at.x - v_p.keep_x)^2 + (v_at.z - v_p.keep_z)^2 <= (v_p.keep_r + p_reach)^2) is not true then
      raise exception 'you are too far from the keep' using errcode = 'PT409';
    end if;
    if exists (select from aotd.field_players f where f.id = v_c.id and f.zone is not null and f.hp <= 0) then
      raise exception 'you are down' using errcode = 'PT409';
    end if;
  end if;
  return v_c;
end;
$$;
-- The keep, settled and locked.
create or replace function aotd.siege_keep(p_server bigint, p_keep text) returns aotd.siege_keeps
language plpgsql volatile security definer set search_path = '' as $$
declare k aotd.siege_keeps;
begin
  perform aotd.siege_settle(p_server, p_keep);
  select * into k from aotd.siege_keeps where server_id = p_server and keep = p_keep for update;
  return k;
end;
$$;
-- rules.js canAttack(): null when they may.
create or replace function aotd.siege_barred(k aotd.siege_keeps, p_syndicate bigint) returns text
language sql volatile security definer set search_path = '' as $$
  select case when aotd.siege_owns(k, p_syndicate) then case when k.owner_kind = 'players' then 'held' else 'yours' end
              when k.lock_until > clock_timestamp() then 'locked' end
$$;

create or replace function aotd.siege_hit(p_character uuid, p_keep text, p_target text, p_amount float8) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.siege_fighter(p_character, p_keep); k aotd.siege_keeps; r jsonb := aotd.siege_cfg();
  t timestamptz := clock_timestamp(); v_last timestamptz; v_why text; v_n int; v_hp int;
begin
  if (p_target in ('gate', 'inner', 'lord')) is not true then return aotd.siege_answer(v_c, 'door'); end if;
  k := aotd.siege_keep(v_c.server_id, p_keep);
  v_why := aotd.siege_barred(k, aotd.syndicate_of(v_c.id));
  if v_why is null then
    v_why := case when p_target <> 'gate' and k.gate_hp > 0 then 'gate'
                  when p_target = 'lord' and k.inner_hp > 0 then 'inner'
                  when p_target = 'lord' and k.lord_hp <= 0 then 'dead'
                  when (p_target = 'gate' and k.gate_hp <= 0) or (p_target = 'inner' and k.inner_hp <= 0) then 'broken' end;
  end if;
  if v_why is not null then return aotd.siege_answer(v_c, v_why); end if;
  -- the cap grows with the time since this character's last report, up to hitMax after hitEvery seconds
  select hit_at into v_last from aotd.siege_reports where character_id = v_c.id;
  v_n := case when p_amount > 0 and p_amount < 'Infinity' then least(p_amount, (r ->> 'hitMax')::float8 *
           least(1, greatest(0, coalesce(extract(epoch from t - v_last), 1e6) / (r ->> 'hitEvery')::float8)))::int else 0 end;
  if v_n > 0 then
    insert into aotd.siege_reports as s (character_id, hit_at) values (v_c.id, t) on conflict (character_id) do update set hit_at = excluded.hit_at;
    if p_target = 'gate' then v_hp := greatest(0, k.gate_hp - v_n); k.gate_hp := v_hp;
    elsif p_target = 'inner' then v_hp := greatest(0, k.inner_hp - v_n); k.inner_hp := v_hp;
    else v_hp := greatest(0, k.lord_hp - v_n); k.lord_hp := v_hp; if v_hp = 0 then k.lord_fell := t; end if; end if;
    k.touched := t;
    perform aotd.siege_save(k);
  end if;
  return aotd.siege_answer(v_c, null, jsonb_build_object('taken', v_n));
end;
$$;

create or replace function aotd.siege_take(p_character uuid, p_keep text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.siege_fighter(p_character, p_keep, 0); k aotd.siege_keeps; v_syn bigint := aotd.syndicate_of(v_c.id);
  t timestamptz := clock_timestamp(); v_why text; v_pvp boolean; v_at record; v_p aotd.siege_places;
begin
  select ruleset = 'pvp' into v_pvp from aotd.servers where id = v_c.server_id;
  k := aotd.siege_keep(v_c.server_id, p_keep);
  v_why := aotd.siege_barred(k, v_syn);
  if v_why is null then
    v_why := case when k.gate_hp > 0 then 'gate' when k.inner_hp > 0 then 'inner' when k.lord_hp > 0 then 'lord'
                  when v_pvp and v_syn is null then 'syndicate'
                  -- the server does not see anybody hold the flag, but it knows when the lord fell (a second for the way here)
                  when k.lord_fell > t - aotd.siege_secs('holdSecs') + interval '1 second' then 'hold' end;
  end if;
  if v_why is null and v_pvp then
    select * into v_at from aotd.horse_where(v_c);
    select * into v_p from aotd.siege_places where zone = p_keep;
    if (v_at.x - v_p.flag_x)^2 + (v_at.z - v_p.flag_z)^2 > 15 * 15 then v_why := 'flag'; end if;
  end if;
  if v_why is not null then return aotd.siege_answer(v_c, v_why); end if;
  perform aotd.siege_save(aotd.siege_fresh(k, case when v_pvp then 'syndicate' else 'players' end, case when v_pvp then v_syn end, t));
  perform aotd.siege_settle(v_c.server_id, p_keep);      -- when the first warband comes
  return aotd.siege_answer(v_c, null);
end;
$$;

create or replace function aotd.siege_repair(p_character uuid, p_keep text, p_door text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.siege_fighter(p_character, p_keep); k aotd.siege_keeps; r jsonb := aotd.siege_cfg();
  t timestamptz := clock_timestamp(); v_max int; v_gold int := (r #>> '{repair,gold}')::int; v_why text; v_hp int;
begin
  if (p_door in ('gate', 'inner')) is not true then return aotd.siege_answer(v_c, 'door'); end if;
  k := aotd.siege_keep(v_c.server_id, p_keep);
  v_max := (r #>> array['doorHp', p_door])::int;
  v_hp := case when p_door = 'gate' then k.gate_hp else k.inner_hp end;
  v_why := case when not aotd.siege_owns(k, aotd.syndicate_of(v_c.id)) then 'notyours' when v_hp >= v_max then 'whole'
                when v_c.gold < v_gold then 'gold'
                when exists (select from aotd.siege_reports where character_id = v_c.id
                              and repair_at > t - make_interval(secs => (r #>> '{repair,everySecs}')::float8 - 0.5)) then 'slow' end;
  if v_why is not null then return aotd.siege_answer(v_c, v_why); end if;
  insert into aotd.siege_reports (character_id, repair_at) values (v_c.id, t) on conflict (character_id) do update set repair_at = excluded.repair_at;
  v_hp := least(v_max, v_hp + aotd.jround(v_max * (r #>> '{repair,pct}')::float8));
  if p_door = 'gate' then k.gate_hp := v_hp; else k.inner_hp := v_hp; end if;
  perform aotd.siege_save(k);
  update aotd.characters set gold = gold - v_gold where id = v_c.id returning gold into v_c.gold;
  return aotd.siege_answer(v_c, null, jsonb_build_object('gold', v_c.gold, 'paid', v_gold));
end;
$$;

-- Raiders are fought on the clients: one report carries at most raidKillsMax, and no more than one for every second since the last.
create or replace function aotd.siege_raid_kills(p_character uuid, p_keep text, p_n int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.siege_fighter(p_character, p_keep); k aotd.siege_keeps; r jsonb := aotd.siege_cfg();
  t timestamptz := clock_timestamp(); v_last timestamptz; v_n int; v_won boolean := false;
begin
  k := aotd.siege_keep(v_c.server_id, p_keep);
  if (k.raid_at <= t and t < k.raid_until) is not true then return aotd.siege_answer(v_c, 'raid'); end if;
  select kills_at into v_last from aotd.siege_reports where character_id = v_c.id;
  v_n := greatest(0, least(coalesce(p_n, 0), (r ->> 'raidKillsMax')::int, ceil(extract(epoch from t - greatest(v_last, k.raid_at)))::int));
  if v_n > 0 then
    insert into aotd.siege_reports (character_id, kills_at) values (v_c.id, t) on conflict (character_id) do update set kills_at = excluded.kills_at;
    k.raid_strength := greatest(0, k.raid_strength - v_n);
    if k.raid_strength = 0 then
      v_won := true;
      k.raid_at := null; k.raid_until := null; k.raid_strength := null; k.raid_max := null; k.raid_wave := null; k.next_raid := null;
    else
      k.raid_wave := least((r ->> 'raidWaves')::int, 1 + (k.raid_max - k.raid_strength) * (r ->> 'raidWaves')::int / k.raid_max);
    end if;
    perform aotd.siege_save(k);
    if v_won then perform aotd.siege_settle(v_c.server_id, p_keep); end if;
  end if;
  return aotd.siege_answer(v_c, null, jsonb_build_object('counted', v_n, 'won', v_won));
end;
$$;

-- ---- 6. the merchant and the flag --------------------------------------------------------------------------------------
create or replace function aotd.siege_buy(p_character uuid, p_offer text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.horse_rider(p_character); v_o aotd.siege_offers; v_new aotd.items; v_i aotd.items; v_left int; v_take int; v_have int; it jsonb;
begin
  select * into v_o from aotd.siege_offers where id = p_offer;
  if v_o.id is null then raise exception 'the merchant does not sell that' using errcode = 'PT404'; end if;
  if v_c.level < (aotd.siege_cfg() ->> 'level')::int then raise exception 'come back at level %', aotd.siege_cfg() ->> 'level' using errcode = 'PT403'; end if;
  if aotd.horse_fighting(v_c.id) then raise exception 'not in the middle of a fight' using errcode = 'PT409'; end if;
  select coalesce(sum(qty), 0) into v_have from aotd.items where owner_id = v_c.id and container = 'bag' and def_id = 'lost_lanyard';
  if v_have < v_o.cost then raise exception 'not enough lanyards: % of %', v_have, v_o.cost using errcode = 'PT402'; end if;
  v_left := v_o.cost;                                        -- out of the bag alone, the smallest stacks first
  for v_i in select * from aotd.items where owner_id = v_c.id and container = 'bag' and def_id = 'lost_lanyard' order by qty, slot for update loop
    exit when v_left <= 0;
    v_take := least(v_left, v_i.qty); v_left := v_left - v_take;
    if v_take = v_i.qty then delete from aotd.items where id = v_i.id; else update aotd.items set qty = qty - v_take where id = v_i.id; end if;
  end loop;
  it := v_o.item;                                            -- a full bag raises below, and nothing was paid
  if it ->> 'type' = 'gear' then
    v_new := aotd.give_gear(v_c.id, it ->> 'base', it ->> 'name', (it ->> 'level')::int, it ->> 'rarity', it ->> 'profile', it -> 'stats', null, null, coalesce(it -> 'display', '{}'));
  elsif it ->> 'type' = 'consumable' and it ? 'potency' then     -- brewed already, with its quality
    if aotd.free_bag_slot(v_c.id) is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
    insert into aotd.items (kind, def_id, name, ilvl, rarity, qty, quality, potency, crafter, owner_id, container, slot)
    values ('consumable', it ->> 'id', it ->> 'name', (it ->> 'level')::int, it ->> 'rarity', coalesce((it ->> 'qty')::int, 1), (it ->> 'quality')::int, (it ->> 'potency')::int, it ->> 'crafter', v_c.id, 'bag', aotd.free_bag_slot(v_c.id))
    returning * into v_new;
  else
    v_new := aotd.give_row(v_c.id, it ->> 'id', coalesce((it ->> 'qty')::int, 1));
  end if;
  return jsonb_build_object('ok', true, 'item', aotd.item_json(v_new), 'paid', v_o.cost, 'lanyards', v_have - v_o.cost);
end;
$$;

create or replace function aotd.set_syndicate_flag(p_character uuid, p_a int, p_b int, p_pattern int, p_emblem int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); v_m aotd.syndicate_members; r jsonb := aotd.siege_cfg() -> 'flag'; v_flag jsonb;
begin
  select * into v_m from aotd.syndicate_members where character_id = v_c.id;
  if v_m.syndicate_id is null then raise exception 'you are not in a syndicate' using errcode = 'PT409'; end if;
  if v_m.rank < 2 then raise exception 'only the Chair chooses the flag' using errcode = 'PT403'; end if;
  if (p_a >= 0 and p_a < (r ->> 'colors')::int and p_b >= 0 and p_b < (r ->> 'colors')::int and p_pattern >= 0 and p_pattern < (r ->> 'patterns')::int
      and p_emblem >= 0 and p_emblem < (r ->> 'emblems')::int) is not true then raise exception 'there is no such flag' using errcode = 'PT400'; end if;
  v_flag := jsonb_build_object('a', p_a, 'b', p_b, 'pattern', p_pattern, 'emblem', p_emblem);
  update aotd.syndicates set flag = v_flag where id = v_m.syndicate_id;
  return jsonb_build_object('ok', true, 'flag', v_flag);
end;
$$;

-- ---- 7. loot ----------------------------------------------------------------------------------------------------------
-- claim_loot of 20261226050000_aotd_keep_drops.sql with three things new, all about the Understock (v_down):
--   what has the source 'understock' drops for whom siege_travel let in and for nobody else;
--   lost lanyards have a budget of their own by the clock, for they buy gear, and come in any number (a boss drops dozens);
--   epics: two a claim and one more for every three minutes since the last one, not one and one for every five: a boss of the
--   Understock drops two to six pieces, most of them epic. What is over the budget the game asks for again (js/online.js
--   claimLoot, r.later), so a drop is late and never lost. Nothing changes for anybody outside.
-- What is left in the purse: it holds lanyardsMax and fills at lanyardsPerMin, whether or not one is inside.
create or replace function aotd.siege_purse(p_id uuid) returns int
language sql stable security definer set search_path = '' as $$
  select floor(least((aotd.siege_cfg() ->> 'lanyardsMax')::float8, case when e.paid_at = '-infinity' then 1e9
           else e.lanyards + extract(epoch from clock_timestamp() - e.paid_at) / 60 * (aotd.siege_cfg() ->> 'lanyardsPerMin')::float8 end))::int
    from aotd.siege_entry e where e.character_id = p_id
$$;
create or replace function aotd.claim_loot(p_character uuid, p_drops jsonb, p_gold bigint default 0, p_xp bigint default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_pvp boolean;
  v_secs numeric; v_bonus numeric := 0;
  v_max_items int; v_max_rare int; v_max_gold bigint; v_max_xp bigint;
  v_d jsonb; v_def aotd.item_defs; v_kind text; v_rarity text; v_lvl int; v_why text; v_new aotd.items; v_req int; v_qty int; v_prof text;
  v_granted jsonb := '[]'::jsonb; v_refused jsonb := '[]'::jsonb; v_n int := 0; v_rare int := 0;
  v_gold bigint; v_xp bigint;
  v_down boolean; v_lanyards int;      -- in the Understock (or just out of it); what it may still pay
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  perform set_config('aotd.looter', v_c.id::text, true);     -- what give_gear and give_stack make from here on is this character's loot
  select s.ruleset = 'pvp' into v_pvp from aotd.servers s where s.id = v_c.server_id;
  if v_pvp then v_bonus := aotd.cfg('pvp_drop_bonus'); end if;
  v_secs := least(extract(epoch from now() - v_c.loot_claimed_at), 600);
  v_max_items := least(12, floor(v_secs / 5 * (1 + v_bonus))::int);
  v_down := aotd.siege_admitted(v_c.id);
  v_max_rare := case when v_down then 2 + floor(v_secs / 180)::int else 1 + floor(v_secs / 300)::int end;
  v_lanyards := case when v_down then aotd.siege_purse(v_c.id) else 0 end;
  v_max_gold := floor(v_c.level * v_secs / 2)::bigint;
  v_max_xp := floor(v_secs * (v_c.level * 4 + 10))::bigint;      -- js/net.js lootBudget
  v_gold := least(greatest(coalesce(p_gold, 0), 0), v_max_gold);
  v_xp := least(greatest(coalesce(p_xp, 0), 0), v_max_xp);

  for v_d in select value from jsonb_array_elements(case when jsonb_typeof(p_drops) = 'array' then p_drops else '[]'::jsonb end) loop
    v_kind := v_d ->> 'kind';
    v_why := null;
    if v_n >= v_max_items then v_why := 'over the drop budget for this window'; end if;
    if v_why is null and v_kind = 'gear' then
      v_rarity := coalesce(v_d ->> 'rarity', 'common');
      v_lvl := coalesce((v_d ->> 'level')::int, 1);
      if v_rarity = 'masterwork' or not exists (select 1 from aotd.rarities where id = v_rarity) then v_why := 'bad rarity';
      elsif v_rarity in ('epic', 'legendary') and v_rare >= v_max_rare then v_why := 'over the epic budget for this window';
      elsif v_lvl < 1 or v_lvl > 25 then v_why := 'item level too high';
      elsif coalesce(v_d ->> 'name', '') !~ '^[A-Za-z0-9 ''.,:!&()-]{1,80}$' then v_why := 'bad name';
      else v_why := aotd.gear_violation(v_d ->> 'base', v_lvl, v_rarity, null, v_d ->> 'profile', coalesce(v_d -> 'stats', '{}'));
      end if;
      if v_why is null then
        begin
          v_new := aotd.give_gear(v_c.id, v_d ->> 'base', v_d ->> 'name', v_lvl, v_rarity, v_d ->> 'profile', v_d -> 'stats', null, null, coalesce(v_d -> 'display', '{}'));
          v_granted := v_granted || jsonb_build_array(aotd.item_json(v_new));
          v_n := v_n + 1;
          if v_rarity in ('epic', 'legendary') then v_rare := v_rare + 1; end if;
        exception when others then v_why := sqlerrm;
        end;
      end if;
    elsif v_why is null and v_kind in ('material', 'goods') then
      select * into v_def from aotd.item_defs where id = coalesce(v_d ->> 'id', v_d ->> 'def') and kind = v_kind;
      v_qty := least(greatest(coalesce((v_d ->> 'qty')::int, 1), 1), 20);
      if v_def.id is null then v_why := 'unknown item';
      elsif v_def.source in ('vendor', 'craft') or v_def.use = 'reagent' then v_why := 'that does not drop';
      elsif v_def.source = 'fishing' then v_why := 'fish are caught (catch_fish), not looted';
      elsif v_def.source = 'understock' and not v_down then v_why := 'that drops only in the Understock';
      elsif v_def.source = 'livestock' then v_why := 'that comes from the animals in your yard (farm_collect), not looted';
      elsif v_def.source in ('herbalism', 'mining', 'skinning', 'lumberjacking', 'farming') then
        v_req := greatest(0, (coalesce(v_def.tier, 1) - 1) * 60);
        v_prof := v_def.source;
        if v_prof = 'lumberjacking' and coalesce(aotd.skill_of(v_c.id, v_prof), -1) < greatest(0, v_req - 15)
           and extract(epoch from now()) < coalesce(aotd.cfg('wood_grace_until'), 0) then v_prof := 'herbalism'; end if;
        if v_def.source <> 'skinning' and coalesce(aotd.skill_of(v_c.id, v_prof), -1) < greatest(0, v_req - 15) then v_why := 'needs ' || v_def.source || ' ' || v_req; end if;
      end if;
      if v_why is null and v_def.id = 'lost_lanyard' then      -- all of a drop or, a little later, all of it: never a part
        v_qty := least(greatest((v_d ->> 'qty')::int, 1), (aotd.siege_cfg() ->> 'lanyardsMax')::int);
        if v_qty > v_lanyards then v_why := 'over the lanyard budget for this window'; end if;
      end if;
      if v_why is null then
        begin
          perform aotd.give_stack(v_c.id, v_def.id, v_qty);
          if v_def.source in ('herbalism', 'mining', 'skinning', 'lumberjacking', 'farming') then perform aotd.gather_skill_up(v_c.id, v_prof, v_req); end if;
          v_granted := v_granted || jsonb_build_array(jsonb_build_object('kind', v_kind, 'id', v_def.id, 'qty', v_qty));
          v_n := v_n + 1;
          if v_def.id = 'lost_lanyard' then
            v_lanyards := v_lanyards - v_qty;
            update aotd.siege_entry set lanyards = v_lanyards, paid_at = clock_timestamp() where character_id = v_c.id;
          end if;
        exception when others then v_why := sqlerrm;
        end;
      end if;
    elsif v_why is null then v_why := 'unknown kind';
    end if;
    if v_why is not null then v_refused := v_refused || jsonb_build_array(jsonb_build_object('drop', v_d, 'why', v_why)); end if;
  end loop;
  perform set_config('aotd.looter', '', true);

  update aotd.characters
     set gold = least(gold + v_gold, 1000000000000), xp = xp + v_xp,
         level = greatest(level, aotd.level_for_xp(xp + v_xp)), loot_claimed_at = now()
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('items', v_granted, 'refused', v_refused, 'gold', v_gold, 'xp', v_xp,
                            'character', aotd.char_json(v_c));
end;
$$;

-- ---- 8. crafting with the Understock's materials --------------------------------------------------------------------------
-- A recipe may have a lowest quality it can come out with (js/items.js recipe.floor): 100 for what is made of the Understock's
-- materials, 101 for the Founder's pieces. craft_item is the one of 20261221200000_aotd_fishing_cooking.sql with that one line new.
alter table aotd.recipes add column if not exists q_floor int check (q_floor between 94 and 101);
create or replace function aotd.craft_item(p_character uuid, p_recipe text, p_for_class text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_r aotd.recipes; v_skill int; v_q int; v_qual aotd.quality; v_m jsonb; v_lines int; v_profile text; v_users text[];
  v_new aotd.items; v_def aotd.item_defs; v_up boolean := false; v_slot smallint; v_last timestamptz;
begin
  select * into v_r from aotd.recipes where id = p_recipe;
  if v_r.id is null then raise exception 'unknown recipe' using errcode = 'PT404'; end if;
  v_skill := aotd.skill_of(v_c.id, v_r.profession);
  if v_skill is null then raise exception 'needs %', v_r.profession using errcode = 'PT409'; end if;
  if v_skill < v_r.req_skill then raise exception 'needs skill %', v_r.req_skill using errcode = 'PT409'; end if;
  if v_r.output_kind = 'trade' then
    select filled_at into v_last from aotd.trade_clock where character_id = v_c.id for update;
    if v_last is not null and now() - v_last < make_interval(secs => aotd.cfg('trade_secs')::float8) then
      raise exception 'still filling the last order' using errcode = 'PT429';
    end if;
  end if;
  for v_m in select value from jsonb_array_elements(v_r.mats) loop
    perform aotd.take_stack(v_c.id, v_m ->> 'id', (v_m ->> 'qty')::int);
  end loop;

  if v_r.profession = 'cooking' then      -- no quality, and a gathering skill: 0..300 with the gathering skill-up
    perform aotd.gather_skill_up(v_c.id, 'cooking', v_r.req_skill);
    v_up := aotd.skill_of(v_c.id, 'cooking') > v_skill;
  else
    v_q := greatest(aotd.roll_quality(v_skill, v_r.req_skill), coalesce(v_r.q_floor, 0));
    select * into v_qual from aotd.quality where q = v_q;
    if v_skill < aotd.cfg('max_craft_skill') and random() < aotd.skill_up_chance('craft', v_skill, v_r.req_skill) then
      update aotd.professions set skill = skill + 1 where character_id = v_c.id and prof = v_r.profession;
      v_up := true;
    end if;
  end if;

  if v_r.output_kind = 'dish' then
    v_new := aotd.give_row(v_c.id, v_r.output_id, v_r.yields);
  elsif v_r.output_kind = 'trade' then
    v_new := aotd.give_row(v_c.id, v_r.output_id, v_r.yields);
    insert into aotd.trade_clock (character_id, filled_at) values (v_c.id, now())
    on conflict (character_id) do update set filled_at = excluded.filled_at;
  elsif v_r.output_kind = 'gear' then
    v_users := aotd.equippers(v_r.output_base);
    v_profile := case when p_for_class = any (v_users) then p_for_class else v_users[1 + floor(random() * cardinality(v_users))::int] end;
    v_lines := (select lines from aotd.rarities where id = v_qual.rarity)
             + case when random() < v_qual.extra then 1 else 0 end
             + case when v_qual.extra2 > 0 and random() < v_qual.extra2 then 1 else 0 end;
    v_new := aotd.give_gear(v_c.id, v_r.output_base,
               case when v_qual.rarity = 'masterwork' then 'Masterwork ' else 'Handmade ' end || v_r.name,
               v_r.level, v_qual.rarity, v_profile,
               aotd.roll_stats(v_r.output_base, v_profile, v_r.level, v_qual.rarity, v_lines, v_qual.mult::float8),
               v_q, left(v_c.name, 24));
  else
    select * into v_def from aotd.item_defs where id = v_r.output_id;
    v_slot := aotd.free_bag_slot(v_c.id);
    if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
    insert into aotd.items (kind, def_id, name, ilvl, rarity, qty, quality, crafter, potency, owner_id, container, slot)
    values ('consumable', v_def.id, v_def.name, v_r.level, case when v_qual.rarity = 'masterwork' then 'masterwork' else 'common' end,
            v_r.yields, v_q, left(v_c.name, 24),
            aotd.jround((v_def.potency_base + v_def.potency_per * v_r.level)::float8 * v_qual.mult::float8), v_c.id, 'bag', v_slot)
    returning * into v_new;
  end if;
  return jsonb_build_object('item', aotd.item_json(v_new), 'quality', v_q, 'skill_up', v_up,
                            'skill', aotd.skill_of(v_c.id, v_r.profession));
end;
$$;

-- ---- grants -------------------------------------------------------------------------------------------------------------
revoke all on function aotd.siege_zones(), aotd.siege_cfg(), aotd.siege_secs(text), aotd.siege_ms(timestamptz), aotd.siege_settle(bigint, text),
  aotd.siege_fresh(aotd.siege_keeps, text, bigint, timestamptz), aotd.siege_save(aotd.siege_keeps), aotd.syndicate_of(uuid), aotd.syndicate_flag(bigint),
  aotd.siege_owns(aotd.siege_keeps, bigint), aotd.siege_open(aotd.characters), aotd.siege_json(aotd.characters), aotd.siege_answer(aotd.characters, text, jsonb),
  aotd.siege_admitted(uuid), aotd.siege_purse(uuid), aotd.siege_door(), aotd.siege_step(), aotd.siege_body(), aotd.siege_fighter(uuid, text, float8), aotd.siege_keep(bigint, text),
  aotd.siege_barred(aotd.siege_keeps, bigint) from public, anon, authenticated;
revoke all on function aotd.siege_state(uuid), aotd.siege_travel(uuid, text), aotd.siege_hit(uuid, text, text, float8), aotd.siege_take(uuid, text),
  aotd.siege_repair(uuid, text, text), aotd.siege_raid_kills(uuid, text, int), aotd.siege_buy(uuid, text), aotd.set_syndicate_flag(uuid, int, int, int, int) from public, anon;
grant execute on function aotd.siege_state(uuid), aotd.siege_travel(uuid, text), aotd.siege_hit(uuid, text, text, float8), aotd.siege_take(uuid, text),
  aotd.siege_repair(uuid, text, text), aotd.siege_raid_kills(uuid, text, int), aotd.siege_buy(uuid, text), aotd.set_syndicate_flag(uuid, int, int, int, int) to authenticated, service_role;
notify pgrst, 'reload schema';
