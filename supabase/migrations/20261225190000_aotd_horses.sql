-- Aisle of the Damned: horse paths and the recall (docs/ROADS.md HORSES, js/horse-paths.js, js/travel.js).
--
-- 1. aotd.stables: every place's stable: where its stablehand stands and where riders set off and arrive. The table is
--    written by aisle-of-the-damned/tools/horse-sites.mjs from js/horse-sites.js, which the game draws from.
-- 2. aotd.horse_paths: the places a character has found. The five race capitals and Brindlemarket are everybody's and
--    free, and are not stored. Whoever has finished a quest for somebody who lives in a place has been there: granted.
-- 3. horse_book, discover_place, ride_horse, recall_begin, recall_finish: the server looks where the character is (the
--    movement row on a PvP server, the heartbeat on a PvE server, as aotd.at_home does), that it is not fighting, takes
--    the fare, keeps the recall's cast and its ten minutes, and moves the character itself. The client says where it
--    would like to go and nothing else; no coordinate comes from it.
-- Until the new client is live nobody calls these; nothing the old one uses is changed. Safe to run again.

create table if not exists aotd.stables (
  place text primary key check (place ~ '^[a-z_]{1,40}$'),
  x float8 not null, z float8 not null,              -- the stablehand
  out_x float8 not null, out_z float8 not null,      -- where a ride ends
  free boolean not null default false                -- known to all, costs nothing
);
create table if not exists aotd.horse_paths (
  character_id uuid not null references aotd.characters(id) on delete cascade,
  place text not null references aotd.stables(place) on delete cascade,
  found_at timestamptz not null default now(),
  primary key (character_id, place)
);
create table if not exists aotd.recalls (
  character_id uuid primary key references aotd.characters(id) on delete cascade,
  cast_at timestamptz, cast_zone text, cast_x float8, cast_z float8,
  ready_at timestamptz not null default now()
);
alter table aotd.stables enable row level security;
alter table aotd.horse_paths enable row level security;
alter table aotd.recalls enable row level security;
revoke all on aotd.stables, aotd.horse_paths, aotd.recalls from public, anon, authenticated;

insert into aotd.stables (place, x, z, out_x, out_z) values
-- BEGIN GENERATED STABLES (tools/horse-sites.mjs)
  ('town', -20.176, -2.972, -16.64, -2.406),
  ('furrowfield', -15.926, 1.751, -12.443, 0.92),
  ('millbrook_downs', -10.872, 17.476, -10.306, 13.94),
  ('scarecrow_ridge', -10.872, 17.476, -10.306, 13.94),
  ('gillshade_glen', -12.825, 13.69, -10.949, 10.64),
  ('puffcap_thicket', -20, -1.2, -17.1, -3.3),
  ('mycelmere_bog', -10.872, 17.476, -10.306, 13.94),
  ('tinker_terraces', -15.926, 1.751, -12.443, 0.92),
  ('slagstep_pass', -14.376, -11.972, -10.84, -11.406),
  ('whistling_shafts', -14.376, -11.972, -10.84, -11.406),
  ('foothill_lots', -14.376, -11.972, -10.84, -11.406),
  ('tuskgrass_plains', -12.825, 13.69, -10.949, 10.64),
  ('truffle_barrows', -14.376, -11.972, -10.84, -11.406),
  ('thornback_mesa', -10.872, 17.476, -10.306, 13.94),
  ('dewdrop_isle', -15.926, 1.751, -12.443, 0.92),
  ('moonpetal_isle', -20, -1.2, -17.1, -3.3),
  ('tidewick_reef', -18.025, 9.29, -16.149, 6.24),
  ('middling_wood', -9.972, 20.276, -9.406, 16.74),
  ('greying_fields', -21.5, -1.4, -18.6, -3.5),
  ('the_tollroad', -20, -1.2, -17.1, -3.3),
  ('haggler_flats', 1.6, -23, 3.7, -20.1),
  ('wilted_orchard', -20, -1.2, -17.1, -3.3),
  ('rimefrost_hollows', -14.376, -11.972, -10.84, -11.406),
  ('icebox_steppe', -10.872, 17.476, -10.306, 13.94),
  ('coldstore_peaks', -18.025, 9.29, -16.149, 6.24),
  ('dustmarket_ruins', -10.872, 17.476, -10.306, 13.94),
  ('markdown_mire', -14.376, -11.972, -10.84, -11.406),
  ('ashen_outlet', -14.376, -11.972, -10.84, -11.406),
  ('vanishing_quarter', -14.376, -11.972, -10.84, -11.406),
  ('grimstock_crater', -10.872, 17.476, -10.306, 13.94),
  ('the_endcap', -20, -1.2, -17.1, -3.3)
-- END GENERATED STABLES
on conflict (place) do update set x = excluded.x, z = excluded.z, out_x = excluded.out_x, out_z = excluded.out_z;
update aotd.stables set free = place in ('town','furrowfield','gillshade_glen','tinker_terraces','tuskgrass_plains','dewdrop_isle');

-- Places somebody has clearly been to: a quest done for a giver who lives there (js/world.js, as of this migration).
insert into aotd.horse_paths (character_id, place)
select distinct q.character_id, v.place
  from (values
    ('millbrook_downs', 'q_slime_in_the_millrace q_sweetening_the_flour q_coyote_count q_grain_thieves q_wanted_hogshead q_flour_to_puffbottom q_jelly_for_the_millers'),
    ('scarecrow_ridge', 'q_hollow_eyes q_the_murder_on_the_ridge q_bad_moon_rising q_court_adjourned q_sage_harvest'),
    ('puffcap_thicket', 'q_stalked q_weavers_in_the_thicket q_mossbark q_briar_wolves q_old_puffbelly q_spore_flour_for_millbrook'),
    ('mycelmere_bog', 'q_shamblers q_the_rotcap_heresy q_bat_wings_by_the_tray q_the_sludgemother q_the_mother_below'),
    ('slagstep_pass', 'q_wolves_on_the_line q_crate_expectations q_hornet_nest q_ore_thieves q_clear_the_rockslide q_springs_to_snoutholt'),
    ('whistling_shafts', 'q_screechers q_stop_digging q_copper_seam q_lights_out_in_the_shafts q_boilerheart'),
    ('truffle_barrows', 'q_truffle_season q_barrow_spiders q_dug_too_deep q_poachers q_put_the_warden_to_rest q_truffles_for_switchback'),
    ('thornback_mesa', 'q_razorhogs q_dust_in_the_wind q_raider_tax q_gutgrin_s_fall q_shriek_hen_eggs'),
    ('moonpetal_isle', 'q_moths_at_the_window q_gulls q_sprite_silk q_the_drowned_crew q_lady_thistlewick_s_garden q_nectar_for_millbrook'),
    ('tidewick_reef', 'q_barnacle_brutes q_eels_in_the_light q_smuggler_s_moon q_the_brinewyrm_calf q_salt_the_reef'),
    ('middling_wood', 'q_grouse_on_the_road q_middling_honey q_uncounted'),
    ('greying_fields', 'q_grey_hounds q_marked_down q_pickpockets_of_the_marches q_bring_back_the_farmhands q_bailiff_hollowcoat q_gravebloom_for_dye'),
    ('the_tollroad', 'q_highwaymen q_not_a_real_wagon q_road_wolves q_duchess_overcharge q_confiscated_candy'),
    ('haggler_flats', 'q_scuttlers q_final_offer q_salt_dust q_the_lowball q_salt_by_the_pound'),
    ('wilted_orchard', 'q_wilted_treants q_hard_cider q_orchard_ghouls q_fruitbats q_old_wormwood q_bone_ash_wood q_the_night_shift'),
    ('rimefrost_hollows', 'q_frostlings q_rimefangs q_hoarfrost q_glacius_the_unthawed q_emberite_in_the_ice'),
    ('icebox_steppe', 'q_yeti_cream q_the_coldchain_cult q_snowpack q_brrrtha q_cold_chain_delivery'),
    ('coldstore_peaks', 'q_permafrost q_peak_yetis q_audited q_rime_drakes q_the_cold_storage_sentinel q_daily_everfrost_order'),
    ('foothill_lots', 'q_security_detail q_bad_dog q_nobody_driving q_overstocked q_site_foreman_grist q_put_out_the_fire q_daily_picket_line'),
    ('dustmarket_ruins', 'q_dust_bunnies q_closed_for_business q_scavengers q_the_last_customer q_fluff_futures'),
    ('markdown_mire', 'q_eels_by_the_bucket q_wisps_in_the_mire q_discount_ghouls q_the_half_off_hag q_soda_fountain q_daily_clearance_rush'),
    ('ashen_outlet', 'q_outlet_imps q_peppers_from_the_fire q_slagforged q_furnace_matron_kessa q_ember_oak'),
    ('vanishing_quarter', 'q_shades q_shrinkage q_unclaimed q_daily_lost_property q_daily_the_misplaced q_daily_claim_check'),
    ('grimstock_crater', 'q_crater_glass q_grimstock_ghouls q_drakes_in_the_slag q_daily_frostsilver_run q_daily_ashmaw'),
    ('the_endcap', 'q_daily_clear_the_aisles q_daily_the_floorwalker q_daily_lanternwood')
  ) as v(place, quests)
  join aotd.quest_progress q on q.quest_id = any (string_to_array(v.quests, ' ')) and q.times_completed > 0
  join aotd.stables s on s.place = v.place
on conflict do nothing;

-- ---- where a character is, as far as this server knows ---------------------------------------------------------
create or replace function aotd.horse_where(p_c aotd.characters, out zone text, out x float8, out z float8)
language sql stable security definer set search_path = '' as $$
  select case when s.ruleset = 'pvp' and m.id is not null then m.zone else p_c.zone end,
         case when s.ruleset = 'pvp' and m.id is not null then m.x else p_c.pos_x end,
         case when s.ruleset = 'pvp' and m.id is not null then m.z else p_c.pos_z end
    from aotd.servers s left join aotd.field_motion m on m.id = p_c.id
   where s.id = p_c.server_id
$$;

-- Fighting another player, or fallen to one and not up again. (Monsters are fought on the client, which checks for them.)
create or replace function aotd.horse_fighting(p_id uuid, p_since timestamptz default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from aotd.field_players f where f.id = p_id
                  and ((f.zone is not null and f.hp <= 0)
                    or f.combat_at > clock_timestamp() - interval '12 seconds'
                    or f.combat_at > p_since))
      or exists (select from aotd.characters c where c.id = p_id and c.last_killed_at > clock_timestamp() - interval '5 seconds')
      or exists (select from aotd.duels d where d.status = 'active' and d.expires_at > clock_timestamp() and p_id in (d.challenger, d.defender))
$$;

-- The caller's character, locked, with a seat on its server.
create or replace function aotd.horse_rider(p_character uuid) returns aotd.characters
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters;
begin
  perform 1 from aotd.presence where user_id = auth.uid() for update;
  v_c := aotd.mine(p_character, true);
  if not exists (select from aotd.presence p where p.user_id = v_c.user_id and p.character_id = v_c.id
                  and p.server_id = v_c.server_id and p.heartbeat_at > now() - interval '2 minutes') then
    raise exception 'rejoin the server first' using errcode = 'PT409';
  end if;
  return v_c;
end;
$$;

create or replace function aotd.horse_knows(p_id uuid, p_place text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from aotd.stables where place = p_place and free)
      or exists (select from aotd.horse_paths where character_id = p_id and place = p_place)
$$;

-- Roads between two places along aotd.field_roads; null when there is no way. js/horse-paths.js hops().
create or replace function aotd.horse_roads(p_from text, p_to text) returns int
language sql stable security definer set search_path = '' as $$
  with recursive walk(place, roads) as (
    select p_from, 0
    union
    select r.destination, w.roads + 1 from walk w join aotd.field_roads r on r.origin = w.place where w.roads < 16
  )
  select min(roads) from walk where place = p_to
$$;
-- js/horse-paths.js fare()
create or replace function aotd.horse_fare(p_roads int, p_level int, p_to text) returns bigint
language sql stable security definer set search_path = '' as $$
  select case when (select free from aotd.stables where place = p_to) then 0
              else p_roads * (1 + ceil(greatest(1, p_level) / 3.0))::bigint end
$$;

-- Puts a character down somewhere: the server's own word, so the next step from there is accepted, and nobody can
-- strike it on the way. The movement credit starts small, as after any other arrival.
create or replace function aotd.horse_put(p_c aotd.characters, p_zone text, p_x float8, p_z float8) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_t timestamptz := clock_timestamp();
begin
  update aotd.characters set zone = p_zone, pos_x = p_x, pos_y = 0, pos_z = p_z where id = p_c.id;
  if exists (select from aotd.servers where id = p_c.server_id and ruleset = 'pvp') then
    insert into aotd.field_motion (id, zone, x, z, at_time, credit) values (p_c.id, p_zone, p_x, p_z, v_t, 3)
    on conflict (id) do update set zone = excluded.zone, x = excluded.x, z = excluded.z, at_time = excluded.at_time,
      credit = excluded.credit, path = null, room_exit = null;
    update aotd.field_players set zone = null where id = p_c.id and zone is not null;
  end if;
end;
$$;

-- ---- what players call ------------------------------------------------------------------------------------------
create or replace function aotd.horse_book(p_character uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character);
begin
  return jsonb_build_object(
    'places', coalesce((select jsonb_agg(place order by found_at, place) from aotd.horse_paths where character_id = v_c.id), '[]'),
    'recall_left', coalesce((select greatest(0, ceil(extract(epoch from ready_at - clock_timestamp()))) from aotd.recalls where character_id = v_c.id), 0));
end;
$$;

-- Found by walking there: the character stands on the place's green (28 m round the middle, and 6 m of slack for the
-- last heartbeat) or by its stable.
create or replace function aotd.discover_place(p_character uuid, p_place text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.horse_rider(p_character); v_at record; v_s aotd.stables;
begin
  select * into v_s from aotd.stables where place = p_place;
  if v_s.place is null then raise exception 'there is no such place' using errcode = 'PT404'; end if;
  select * into v_at from aotd.horse_where(v_c);
  if (v_at.zone = p_place and (v_at.x^2 + v_at.z^2 <= 34 * 34 or (v_at.x - v_s.x)^2 + (v_at.z - v_s.z)^2 <= 20 * 20)) is not true then
    raise exception 'you are not there' using errcode = 'PT409';
  end if;
  if not v_s.free then insert into aotd.horse_paths (character_id, place) values (v_c.id, p_place) on conflict do nothing; end if;
  return jsonb_build_object('place', p_place);
end;
$$;

create or replace function aotd.ride_horse(p_character uuid, p_from text, p_to text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.horse_rider(p_character);
  v_at record; v_s aotd.stables; v_d aotd.stables; v_roads int; v_fare bigint;
begin
  select * into v_s from aotd.stables where place = p_from;
  select * into v_d from aotd.stables where place = p_to;
  if v_s.place is null or v_d.place is null or p_from = p_to then raise exception 'no horse goes there' using errcode = 'PT404'; end if;
  select * into v_at from aotd.horse_where(v_c);
  if (v_at.zone = p_from and (v_at.x - v_s.x)^2 + (v_at.z - v_s.z)^2 <= 20 * 20) is not true then
    raise exception 'stand by the stable first' using errcode = 'PT409';
  end if;
  if aotd.horse_fighting(v_c.id) then raise exception 'not in the middle of a fight' using errcode = 'PT409'; end if;
  if not aotd.horse_knows(v_c.id, p_to) then raise exception 'you have not found the way there yet' using errcode = 'PT403'; end if;
  v_roads := aotd.horse_roads(p_from, p_to);
  if v_roads is null then raise exception 'no road goes there' using errcode = 'PT404'; end if;
  v_fare := aotd.horse_fare(v_roads, v_c.level, p_to);
  if v_c.gold < v_fare then raise exception 'not enough gold: the fare is %', v_fare using errcode = 'PT402'; end if;
  if v_fare > 0 then update aotd.characters set gold = gold - v_fare where id = v_c.id; end if;
  perform aotd.horse_put(v_c, p_to, v_d.out_x, v_d.out_z);
  return jsonb_build_object('zone', p_to, 'x', v_d.out_x, 'z', v_d.out_z, 'fare', v_fare, 'gold', v_c.gold - v_fare, 'roads', v_roads);
end;
$$;

-- The door of a character's shop: the building its store is in; with no store, one it owns or rents; else its studio
-- flat above the home capital's plaza. js/travel.js recallHome.
create or replace function aotd.recall_door(p_c aotd.characters, out zone text, out x float8, out z float8)
language plpgsql stable security definer set search_path = '' as $$
declare v_prop text;
begin
  select h.property_id into v_prop from aotd.houses h where h.character_id = p_c.id;
  if v_prop is null then
    select p.prop_id into v_prop from aotd.properties p join aotd.city_plots c on c.prop_id = p.prop_id
     where p.server_id = p_c.server_id and (p.owner_id = p_c.id or p.occupant_id = p_c.id) and c.tier <> 'studio'
     order by (p.occupant_id = p_c.id) desc nulls last, p.bought_at nulls last, p.prop_id limit 1;
  end if;
  select g.zone, coalesce(g.exit_x, g.x), coalesce(g.exit_z, g.z) into zone, x, z
    from aotd.room_gates g join aotd.city_plots c on c.prop_id = g.id and c.zone = g.zone
   where g.id = v_prop and c.tier <> 'studio';
  if zone is null then zone := aotd.race_zone(p_c.race); x := 3.2; z := -18.8; end if;
end;
$$;

-- The recall is two calls: begin when the cast starts, finish when it is through. Between them the server wants six
-- seconds (less what the network may eat of the first call's answer), the same spot and no blow taken.
create or replace function aotd.recall_begin(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.horse_rider(p_character); v_at record; v_r aotd.recalls;
begin
  if aotd.horse_fighting(v_c.id) then raise exception 'not in the middle of a fight' using errcode = 'PT409'; end if;
  select * into v_r from aotd.recalls where character_id = v_c.id;
  if v_r.ready_at > clock_timestamp() then
    raise exception 'you can go home again in % s', ceil(extract(epoch from v_r.ready_at - clock_timestamp())) using errcode = 'PT409';
  end if;
  select * into v_at from aotd.horse_where(v_c);
  insert into aotd.recalls (character_id, cast_at, cast_zone, cast_x, cast_z, ready_at)
  values (v_c.id, clock_timestamp(), v_at.zone, v_at.x, v_at.z, clock_timestamp())
  on conflict (character_id) do update set cast_at = excluded.cast_at, cast_zone = excluded.cast_zone, cast_x = excluded.cast_x, cast_z = excluded.cast_z;
  return jsonb_build_object('cast', 6);
end;
$$;

create or replace function aotd.recall_finish(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.horse_rider(p_character); v_at record; v_r aotd.recalls; v_door record; v_why text;
begin
  select * into v_r from aotd.recalls where character_id = v_c.id for update;
  if v_r.cast_at is null then raise exception 'start the recall first' using errcode = 'PT409'; end if;
  select * into v_at from aotd.horse_where(v_c);
  if v_r.ready_at > clock_timestamp() then v_why := 'you went home a short while ago';
  elsif v_r.cast_at > clock_timestamp() - interval '5.8 seconds' then v_why := 'the recall is not through yet';
  elsif v_r.cast_at < clock_timestamp() - interval '40 seconds' then v_why := 'the recall has run out';
  elsif (v_at.zone is not distinct from v_r.cast_zone and
         (v_at.x - v_r.cast_x)^2 + (v_at.z - v_r.cast_z)^2 <= 2.25) is not true then v_why := 'you moved, and the recall is broken';
  elsif aotd.horse_fighting(v_c.id, v_r.cast_at) then v_why := 'you were hit, and the recall is broken'; end if;
  if v_why is not null then raise exception '%', v_why using errcode = 'PT409'; end if;
  select * into v_door from aotd.recall_door(v_c);
  update aotd.recalls set cast_at = null, ready_at = clock_timestamp() + interval '10 minutes' where character_id = v_c.id;
  perform aotd.horse_put(v_c, v_door.zone, v_door.x, v_door.z);
  return jsonb_build_object('zone', v_door.zone, 'x', v_door.x, 'z', v_door.z, 'recall_left', 600);
end;
$$;

revoke all on function aotd.horse_where(aotd.characters), aotd.horse_fighting(uuid, timestamptz), aotd.horse_rider(uuid),
  aotd.horse_knows(uuid, text), aotd.horse_roads(text, text), aotd.horse_fare(int, int, text),
  aotd.horse_put(aotd.characters, text, float8, float8), aotd.recall_door(aotd.characters) from public, anon, authenticated;
revoke all on function aotd.horse_book(uuid), aotd.discover_place(uuid, text), aotd.ride_horse(uuid, text, text),
  aotd.recall_begin(uuid), aotd.recall_finish(uuid) from public, anon;
grant execute on function aotd.horse_book(uuid), aotd.discover_place(uuid, text), aotd.ride_horse(uuid, text, text),
  aotd.recall_begin(uuid), aotd.recall_finish(uuid) to authenticated, service_role;
