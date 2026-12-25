create function aotd.give_stack(p_owner uuid, p_def text, p_qty int, p_rarity text default 'common') returns int
language plpgsql security definer set search_path = '' as $$
declare v_d aotd.item_defs; v_left int := p_qty; v_i aotd.items; v_add int; v_slot smallint;
begin
  select * into v_d from aotd.item_defs where id = p_def;
  if v_d.id is null then raise exception 'unknown item %', p_def using errcode = 'PT400'; end if;
  if p_qty < 1 then return 0; end if;
  for v_i in select * from aotd.items where owner_id = p_owner and container = 'bag' and def_id = p_def and rarity = p_rarity
                and quality is null and qty < v_d.max_qty order by slot loop
    exit when v_left <= 0;
    v_add := least(v_left, v_d.max_qty - v_i.qty);
    update aotd.items set qty = qty + v_add where id = v_i.id;
    v_left := v_left - v_add;
  end loop;
  while v_left > 0 loop
    v_slot := aotd.free_bag_slot(p_owner);
    if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
    v_add := least(v_left, v_d.max_qty);
    insert into aotd.items (kind, def_id, name, rarity, qty, owner_id, container, slot)
    values (v_d.kind, v_d.id, v_d.name, p_rarity, v_add, p_owner, 'bag', v_slot);
    v_left := v_left - v_add;
  end loop;
  return p_qty;
end;
$$;
create function aotd.take_stack(p_owner uuid, p_def text, p_qty int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_i aotd.items; v_left int := p_qty; v_take int;
begin
  if (select coalesce(sum(qty), 0) from aotd.items where owner_id = p_owner and def_id = p_def and container in ('bag', 'bank')) < p_qty then
    raise exception 'you need % x %', p_qty, (select name from aotd.item_defs where id = p_def) using errcode = 'PT409';
  end if;
  for v_i in select * from aotd.items where owner_id = p_owner and def_id = p_def and container in ('bag', 'bank')
                order by qty, container, slot loop
    exit when v_left <= 0;
    v_take := least(v_left, v_i.qty);
    if v_take = v_i.qty then delete from aotd.items where id = v_i.id;
    else update aotd.items set qty = qty - v_take where id = v_i.id; end if;
    v_left := v_left - v_take;
  end loop;
end;
$$;
create function aotd.mat_of(p_use text, p_tier int) returns text
language sql stable security definer set search_path = '' as $$
  select id from aotd.item_defs where kind = 'material' and use = p_use and tier = p_tier order by id limit 1
$$;
create function aotd.skill_of(p_character uuid, p_prof text) returns int
language sql stable security definer set search_path = '' as $$
  select skill from aotd.professions where character_id = p_character and prof = p_prof
$$;
create function aotd.gather_skill_up(p_character uuid, p_prof text, p_req int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_s int := aotd.skill_of(p_character, p_prof);
begin
  if v_s is not null and v_s < aotd.cfg('max_gather_skill')
     and random() < greatest(0, least(1, (p_req + 50 - v_s) / 50.0)) then
    update aotd.professions set skill = skill + 1 where character_id = p_character and prof = p_prof;
  end if;
end;
$$;
create function aotd.fixture_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_h aotd.houses; v_k aotd.fixture_kinds; v_w int; v_d int;
begin
  if tg_op = 'UPDATE' and (new.house_id <> old.house_id or new.kind <> old.kind) then
    raise exception 'a fixture cannot change house or kind' using errcode = 'PT400';
  end if;
  select * into v_h from aotd.houses where id = new.house_id;
  select * into v_k from aotd.fixture_kinds where id = new.kind;
  v_w := case when new.rot in (90, 270) then v_k.h else v_k.w end;
  v_d := case when new.rot in (90, 270) then v_k.w else v_k.h end;
  if new.x < 0 or new.y < 0 or new.x + v_w > v_h.grid_w or new.y + v_d > v_h.grid_h then
    raise exception 'that does not fit inside the store' using errcode = 'PT409';
  end if;
  if exists (
    select 1 from aotd.fixtures f join aotd.fixture_kinds k on k.id = f.kind
     where f.house_id = new.house_id and f.id is distinct from new.id
       and new.x < f.x + (case when f.rot in (90, 270) then k.h else k.w end)
       and f.x < new.x + v_w
       and new.y < f.y + (case when f.rot in (90, 270) then k.w else k.h end)
       and f.y < new.y + v_d) then
    raise exception 'something is already standing there' using errcode = 'PT409';
  end if;
  return new;
end;
$$;
create trigger fixtures_check before insert or update on aotd.fixtures
  for each row execute function aotd.fixture_check();
create function aotd.server_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'servers', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'ruleset', s.ruleset, 'num', s.num, 'name', s.name,
                  'capacity', s.capacity, 'population', aotd.population(s.id)) order by s.ruleset, s.num), '[]'::jsonb)
                from aotd.servers s),
    'config', (select jsonb_object_agg(key, value) from aotd.config))
$$;
create function aotd.join_server(p_ruleset text, p_server bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_s aotd.servers;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = 'PT401'; end if;
  if p_ruleset is null or p_ruleset not in ('pve', 'pvp') then
    raise exception 'ruleset must be pve or pvp' using errcode = 'PT400';
  end if;
  perform pg_advisory_xact_lock(hashtext('aotd.join_server'), hashtext(p_ruleset));
  select s.* into v_s from aotd.presence p join aotd.servers s on s.id = p.server_id
   where p.user_id = v_uid and s.ruleset = p_ruleset and p.heartbeat_at > now() - interval '2 minutes'
     and (p_server is null or p_server = s.id);
  if v_s.id is null and p_server is not null then
    select * into v_s from aotd.servers where id = p_server and ruleset = p_ruleset;
    if v_s.id is not null and aotd.population(v_s.id, v_uid) >= v_s.capacity then v_s := null; end if;
  end if;
  if v_s.id is null then
    select s.* into v_s from aotd.servers s
     where s.ruleset = p_ruleset and aotd.population(s.id, v_uid) < s.capacity
     order by s.num limit 1;
  end if;
  if v_s.id is null then
    insert into aotd.servers (ruleset, num, name)
    select p_ruleset, n, (case p_ruleset when 'pvp' then 'PvP-' else 'PvE-' end) || n
      from (select coalesce(max(num), 0) + 1 as n from aotd.servers where ruleset = p_ruleset) x
    returning * into v_s;
  end if;
  insert into aotd.presence (user_id, server_id, character_id, joined_at, heartbeat_at)
  values (v_uid, v_s.id, null, now(), now())
  on conflict (user_id) do update
    set character_id = case when aotd.presence.server_id = excluded.server_id then aotd.presence.character_id end,
        joined_at    = case when aotd.presence.server_id = excluded.server_id then aotd.presence.joined_at else now() end,
        server_id    = excluded.server_id,
        heartbeat_at = now();
  return jsonb_build_object(
    'server', jsonb_build_object('id', v_s.id, 'ruleset', v_s.ruleset, 'num', v_s.num, 'name', v_s.name,
                                 'capacity', v_s.capacity, 'population', aotd.population(v_s.id)),
    'characters', (select coalesce(jsonb_agg(aotd.char_json(c) order by c.created_at), '[]'::jsonb)
                     from aotd.characters c where c.user_id = v_uid and c.server_id = v_s.id));
end;
$$;
create function aotd.leave_server() returns void
language sql volatile security definer set search_path = '' as $$
  delete from aotd.presence where user_id = auth.uid()
$$;
create function aotd.heartbeat(p_character uuid, p_x real, p_y real, p_z real, p_zone text default null) returns jsonb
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
create function aotd.create_character(p_server bigint, p_name text, p_race text, p_class text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_c aotd.characters;
  v_cls aotd.classes;
  v_h aotd.houses;
  v_i aotd.items;
  v_wt text;
  v_plot int;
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
  select g into v_plot from generate_series(1, (select count(*)::int + 1 from aotd.houses where server_id = p_server)) g
   where not exists (select 1 from aotd.houses h where h.server_id = p_server and h.plot = g)
   order by g limit 1;
  insert into aotd.houses (server_id, character_id, plot, name, owner_name)
  values (p_server, v_c.id, v_plot, p_name || '''s Mart', p_name)
  returning * into v_h;
  insert into aotd.fixtures (house_id, kind, x, y, rot) values (v_h.id, 'shelf', 2, 2, 0), (v_h.id, 'checkout', 8, 8, 0);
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
  raise exception 'that name or plot was just taken; try again' using errcode = 'PT409';
end;
$$;
create function aotd.load_character(p_character uuid) returns jsonb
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
    'group', case when v_g is null then null else aotd.group_json(v_g) end,
    'house', aotd.house_json(v_h.id, true));
end;
$$;
create function aotd.move_item(p_character uuid, p_from text, p_from_slot int, p_to text, p_to_slot int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_a aotd.items; v_b aotd.items;
begin
  if p_from not in ('bag', 'bank') or p_to not in ('bag', 'bank') then
    raise exception 'items move between bag and bank (use equip_item for gear)' using errcode = 'PT400';
  end if;
  if (p_to = 'bag' and p_to_slot not between 0 and 24) or (p_to = 'bank' and p_to_slot not between 0 and 79) then
    raise exception 'no such slot' using errcode = 'PT400';
  end if;
  select * into v_a from aotd.items where owner_id = v_c.id and container = p_from and slot = p_from_slot;
  if v_a.id is null then raise exception 'nothing in that slot' using errcode = 'PT404'; end if;
  select * into v_b from aotd.items where owner_id = v_c.id and container = p_to and slot = p_to_slot;
  if v_b.id = v_a.id then return jsonb_build_object('ok', true); end if;
  update aotd.items set container = p_to, slot = p_to_slot where id = v_a.id;
  if v_b.id is not null then
    update aotd.items set container = p_from, slot = p_from_slot where id = v_b.id;
  end if;
  return jsonb_build_object('ok', true, 'moved', v_a.id, 'swapped', v_b.id);
end;
$$;
create function aotd.equip_item(p_character uuid, p_item bigint, p_gear_slot text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_hands int; v_main_hands int; v_old bigint; v_off bigint; v_slot smallint;
begin
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container in ('bag', 'bank');
  if v_i.id is null then raise exception 'that item is not in your bag or bank' using errcode = 'PT404'; end if;
  if v_i.kind <> 'gear' then raise exception 'that is not something you can wear' using errcode = 'PT400'; end if;
  if v_i.ilvl > v_c.level then raise exception 'you need level % for that', v_i.ilvl using errcode = 'PT409'; end if;
  if not aotd.can_equip(v_c.class, v_c.level, v_i.base, v_i.ilvl, p_gear_slot) then
    raise exception 'your class cannot use that there' using errcode = 'PT409';
  end if;
  select w.hands into v_hands from aotd.bases b join aotd.weapon_types w on w.id = b.weapon_type where b.id = v_i.base;
  if p_gear_slot = 'off_hand' then
    select w.hands into v_main_hands from aotd.equipment e join aotd.items i on i.id = e.item_id
      join aotd.bases b on b.id = i.base join aotd.weapon_types w on w.id = b.weapon_type
     where e.character_id = v_c.id and e.gear_slot = 'main_hand';
    if v_main_hands = 2 then raise exception 'your main hand holds a two-handed weapon' using errcode = 'PT409'; end if;
  end if;
  select item_id into v_old from aotd.equipment where character_id = v_c.id and gear_slot = p_gear_slot;
  if p_gear_slot = 'main_hand' and v_hands = 2 then
    select item_id into v_off from aotd.equipment where character_id = v_c.id and gear_slot = 'off_hand';
  end if;
  if v_off is not null then
    v_slot := aotd.free_bag_slot(v_c.id);
    if v_slot is null and v_old is null and v_i.container = 'bag' then v_slot := v_i.slot; end if;
    if v_slot is null then raise exception 'no room in your bag for your off-hand item' using errcode = 'PT409'; end if;
    delete from aotd.equipment where character_id = v_c.id and gear_slot = 'off_hand';
    update aotd.items set container = 'bag', slot = v_slot where id = v_off;
  end if;
  if v_old is not null then
    update aotd.items set container = v_i.container, slot = v_i.slot where id = v_old;
    delete from aotd.equipment where character_id = v_c.id and gear_slot = p_gear_slot;
  end if;
  update aotd.items set container = 'equip', slot = null where id = v_i.id;
  insert into aotd.equipment (character_id, gear_slot, item_id) values (v_c.id, p_gear_slot, v_i.id);
  return jsonb_build_object('ok', true, 'equipped', v_i.id, 'gear_slot', p_gear_slot, 'unequipped', v_old, 'off_hand_removed', v_off);
end;
$$;
create function aotd.unequip_item(p_character uuid, p_gear_slot text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_item bigint; v_slot smallint;
begin
  select item_id into v_item from aotd.equipment where character_id = v_c.id and gear_slot = p_gear_slot;
  if v_item is null then raise exception 'nothing worn there' using errcode = 'PT404'; end if;
  v_slot := aotd.free_bag_slot(v_c.id);
  if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
  delete from aotd.equipment where character_id = v_c.id and gear_slot = p_gear_slot;
  update aotd.items set container = 'bag', slot = v_slot where id = v_item;
  return jsonb_build_object('item', v_item, 'slot', v_slot);
end;
$$;
create function aotd.set_protected_slots(p_character uuid, p_slots int[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_s smallint[];
begin
  select coalesce(array_agg(distinct x::smallint order by x::smallint), '{}') into v_s from unnest(p_slots) x;
  if not aotd.valid_protected(v_s) then
    raise exception 'pick exactly 6 different bag slots (0 to 24)' using errcode = 'PT400';
  end if;
  update aotd.characters set protected_slots = v_s where id = v_c.id;
  return jsonb_build_object('protected_slots', to_jsonb(v_s));
end;
$$;
create function aotd.give_item(p_character uuid, p_item bigint, p_to uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_t aotd.characters; v_slot smallint;
begin
  select * into v_t from aotd.characters where id = p_to;
  if v_t.id is null or v_t.server_id <> v_c.server_id or v_t.id = v_c.id then raise exception 'no such player here' using errcode = 'PT404'; end if;
  if not aotd.is_present(v_c.id) or not aotd.is_present(v_t.id) then raise exception 'both players must be in the world' using errcode = 'PT409'; end if;
  perform 1 from aotd.characters where id in (v_c.id, v_t.id) order by id for update;
  if not exists (select 1 from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag') then
    raise exception 'that item is not in your bag' using errcode = 'PT404';
  end if;
  v_slot := aotd.free_bag_slot(v_t.id);
  if v_slot is null then raise exception 'their bag is full' using errcode = 'PT409'; end if;
  update aotd.items set owner_id = v_t.id, slot = v_slot where id = p_item;
  return jsonb_build_object('ok', true, 'slot', v_slot);
end;
$$;
create function aotd.sell_to_vendor(p_character uuid, p_item bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_pay bigint;
begin
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag';
  if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
  v_pay := greatest(1, aotd.jround(v_i.value * aotd.cfg('vendor_rate')::float8));
  delete from aotd.items where id = v_i.id;
  update aotd.characters set gold = least(gold + v_pay, 1000000000000) where id = v_c.id returning * into v_c;
  insert into aotd.sales (house_id, seller_id, buyer_id, kind, item_name, rarity, qty, value, price, paid)
  values (null, v_c.id, null, 'vendor', v_i.name, v_i.rarity, v_i.qty, v_i.value, v_pay, v_pay);
  return jsonb_build_object('paid', v_pay, 'gold', v_c.gold);
end;
$$;
create function aotd.buy_supplies(p_character uuid, p_def text, p_qty int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_d aotd.item_defs; v_cost bigint;
begin
  select * into v_d from aotd.item_defs where id = p_def and source = 'vendor';
  if v_d.id is null then raise exception 'suppliers do not sell that' using errcode = 'PT404'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 200 then raise exception 'buy 1 to 200' using errcode = 'PT400'; end if;
  v_cost := v_d.fair * p_qty;
  if v_c.gold < v_cost then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  perform aotd.give_stack(v_c.id, v_d.id, p_qty);
  update aotd.characters set gold = gold - v_cost where id = v_c.id returning * into v_c;
  return jsonb_build_object('paid', v_cost, 'gold', v_c.gold);
end;
$$;
create function aotd.claim_loot(p_character uuid, p_drops jsonb, p_gold bigint default 0, p_xp bigint default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_pvp boolean;
  v_secs numeric; v_bonus numeric := 0;
  v_max_items int; v_max_rare int; v_max_gold bigint; v_max_xp bigint;
  v_d jsonb; v_def aotd.item_defs; v_kind text; v_rarity text; v_lvl int; v_why text; v_new aotd.items; v_req int; v_qty int;
  v_granted jsonb := '[]'::jsonb; v_refused jsonb := '[]'::jsonb; v_n int := 0; v_rare int := 0;
  v_gold bigint; v_xp bigint;
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  select s.ruleset = 'pvp' into v_pvp from aotd.servers s where s.id = v_c.server_id;
  if v_pvp then v_bonus := aotd.cfg('pvp_drop_bonus'); end if;
  v_secs := least(extract(epoch from now() - v_c.loot_claimed_at), 600);
  v_max_items := least(12, floor(v_secs / 5 * (1 + v_bonus))::int);
  v_max_rare := 1 + floor(v_secs / 300)::int;
  v_max_gold := floor(v_c.level * v_secs / 2)::bigint;
  v_max_xp := floor(v_c.level * v_secs * 4)::bigint;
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
      elsif v_lvl < 1 or v_lvl > least(25, v_c.level + 3) then v_why := 'item level too high';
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
      v_qty := least(greatest(coalesce((v_d ->> 'qty')::int, 1), 1), case when v_kind = 'goods' then 10 else 4 end);
      if v_def.id is null then v_why := 'unknown item';
      elsif v_def.source in ('vendor', 'craft') or v_def.use = 'reagent' then v_why := 'that does not drop';
      elsif coalesce(v_def.tier, 0) > aotd.tier_of(v_c.level) + 1 then v_why := 'too high a tier';
      elsif v_def.source in ('herbalism', 'mining', 'skinning') then
        v_req := greatest(0, (coalesce(v_def.tier, 1) - 1) * 60);
        if coalesce(aotd.skill_of(v_c.id, v_def.source), -1) < v_req then v_why := 'needs ' || v_def.source || ' ' || v_req; end if;
      end if;
      if v_why is null then
        begin
          perform aotd.give_stack(v_c.id, v_def.id, v_qty);
          if v_def.source in ('herbalism', 'mining', 'skinning') then perform aotd.gather_skill_up(v_c.id, v_def.source, v_req); end if;
          v_granted := v_granted || jsonb_build_array(jsonb_build_object('kind', v_kind, 'id', v_def.id, 'qty', v_qty));
          v_n := v_n + 1;
        exception when others then v_why := sqlerrm;
        end;
      end if;
    elsif v_why is null then v_why := 'unknown kind';
    end if;
    if v_why is not null then v_refused := v_refused || jsonb_build_array(jsonb_build_object('drop', v_d, 'why', v_why)); end if;
  end loop;
  update aotd.characters
     set gold = least(gold + v_gold, 1000000000000), xp = xp + v_xp,
         level = greatest(level, aotd.level_for_xp(xp + v_xp)), loot_claimed_at = now()
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('items', v_granted, 'refused', v_refused, 'gold', v_gold, 'xp', v_xp,
                            'character', aotd.char_json(v_c));
end;
$$;
create function aotd.learn_profession(p_character uuid, p_prof text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true);
begin
  if p_prof in ('armorsmith', 'weaponsmith', 'tailor', 'leatherworker', 'alchemist', 'jeweler', 'luthier') then
    delete from aotd.professions where character_id = v_c.id and is_primary and prof <> p_prof;
  elsif p_prof not in ('herbalism', 'mining', 'skinning', 'salvaging') then
    raise exception 'unknown profession' using errcode = 'PT400';
  end if;
  insert into aotd.professions (character_id, prof) values (v_c.id, p_prof) on conflict do nothing;
  return jsonb_build_object('professions', (select jsonb_agg(jsonb_build_object('prof', prof, 'primary', is_primary, 'skill', skill))
                                              from aotd.professions where character_id = v_c.id));
end;
$$;
create function aotd.unlearn_profession(p_character uuid, p_prof text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true);
begin
  delete from aotd.professions where character_id = v_c.id and prof = p_prof;
  return jsonb_build_object('ok', found);
end;
$$;

create function aotd.craft_item(p_character uuid, p_recipe text, p_for_class text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_r aotd.recipes; v_skill int; v_q int; v_qual aotd.quality; v_m jsonb; v_lines int; v_profile text; v_users text[];
  v_new aotd.items; v_def aotd.item_defs; v_up boolean := false; v_slot smallint;
begin
  select * into v_r from aotd.recipes where id = p_recipe;
  if v_r.id is null then raise exception 'unknown recipe' using errcode = 'PT404'; end if;
  v_skill := aotd.skill_of(v_c.id, v_r.profession);
  if v_skill is null then raise exception 'needs %', v_r.profession using errcode = 'PT409'; end if;
  if v_skill < v_r.req_skill then raise exception 'needs skill %', v_r.req_skill using errcode = 'PT409'; end if;
  for v_m in select value from jsonb_array_elements(v_r.mats) loop
    perform aotd.take_stack(v_c.id, v_m ->> 'id', (v_m ->> 'qty')::int);
  end loop;
  v_q := aotd.roll_quality(v_skill, v_r.req_skill);
  select * into v_qual from aotd.quality where q = v_q;
  if v_skill < aotd.cfg('max_craft_skill') and random() < greatest(0, least(1, (v_r.req_skill + 40 - v_skill) / 40.0)) then
    update aotd.professions set skill = skill + 1 where character_id = v_c.id and prof = v_r.profession;
    v_up := true;
  end if;
  if v_r.output_kind = 'gear' then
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
create function aotd.salvage_item(p_character uuid, p_item bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_skill int := aotd.skill_of(p_character, 'salvaging');
  v_b aotd.bases; v_t int; v_req int; v_n int := 0; v_use text; v_ri int; v_reagent aotd.item_defs; k int;
  v_out jsonb := '{}';
begin
  if v_skill is null then raise exception 'learn salvaging first' using errcode = 'PT409'; end if;
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag';
  if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
  if v_i.kind = 'goods' then
    select r.* into v_reagent from aotd.item_defs g join aotd.item_defs r on r.id = g.reagent where g.id = v_i.def_id;
    if v_reagent.id is null then raise exception 'cannot salvage that' using errcode = 'PT409'; end if;
    v_req := greatest(0, (v_reagent.tier - 1) * 60);
    if v_skill < v_req then raise exception 'needs salvaging %', v_req using errcode = 'PT409'; end if;
    for k in 1..v_i.qty loop v_n := v_n + case when random() < 0.5 then 2 else 1 end; end loop;
    v_out := jsonb_build_object(v_reagent.id, v_n);
  elsif v_i.kind = 'gear' then
    select * into v_b from aotd.bases where id = v_i.base;
    v_t := aotd.tier_of(v_i.ilvl);
    v_req := (v_t - 1) * 60;
    if v_skill < v_req then raise exception 'needs salvaging %', v_req using errcode = 'PT409'; end if;
    v_n := greatest(1, aotd.jround(v_b.slot_weight::float8 * (1 + random() * 2)));
    v_use := case
      when v_b.kind = 'armor' then case v_b.armor_type when 'leather' then 'hide' when 'cloth' then 'cloth' else 'ore' end
      when v_b.weapon_type in ('bow', 'staff', 'wand', 'lute', 'horn', 'drum') then 'wood'
      when v_b.weapon_type = 'tome' then 'cloth'
      when v_b.weapon_type = 'relic' then 'gem'
      else 'ore' end;
    v_out := jsonb_build_object(aotd.mat_of(v_use, v_t), case when v_use = 'gem' then 1 else v_n end);
    if v_b.kind = 'jewel' and random() < 0.4 then
      v_out := v_out || jsonb_build_object(aotd.mat_of('gem', v_t), coalesce((v_out ->> aotd.mat_of('gem', v_t))::int, 0) + 1);
    end if;
    v_ri := (select ord from aotd.rarities where id = v_i.rarity);
    if v_ri >= 2 then v_out := v_out || jsonb_build_object('glimmer_dust', 1 + floor(random() * (case when v_ri >= 4 then 4 else 2 end))::int); end if;
    if v_ri = 3 and random() < 0.5 then v_out := v_out || jsonb_build_object('markdown_essence', 1); end if;
    if v_ri >= 4 then v_out := v_out || jsonb_build_object('markdown_essence', 1 + floor(random() * 2)::int); end if;
    if v_ri >= 5 or (v_ri = 4 and random() < 0.4) then v_out := v_out || jsonb_build_object('clearance_crystal', 1); end if;
  else
    raise exception 'cannot salvage that' using errcode = 'PT409';
  end if;
  delete from aotd.items where id = v_i.id;
  for v_use, v_n in select key, (value #>> '{}')::int from jsonb_each(v_out) loop
    perform aotd.give_stack(v_c.id, v_use, v_n);
  end loop;
  perform aotd.gather_skill_up(v_c.id, 'salvaging', v_req);
  return jsonb_build_object('mats', v_out, 'skill', aotd.skill_of(v_c.id, 'salvaging'));
end;
$$;
create function aotd.group_json(p_group bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'leader_id', g.leader_id,
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'class', c.class, 'level', c.level,
                  'online', aotd.is_present(c.id)) order by m.joined_at), '[]'::jsonb)
                from aotd.group_members m join aotd.characters c on c.id = m.character_id where m.group_id = g.id))
  from aotd.groups g where g.id = p_group
$$;
create function aotd.invite_to_group(p_character uuid, p_target uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_t aotd.characters; v_g aotd.groups;
begin
  select * into v_t from aotd.characters where id = p_target;
  if v_t.id is null or v_t.server_id <> v_c.server_id or v_t.id = v_c.id then raise exception 'no such player here' using errcode = 'PT404'; end if;
  if exists (select 1 from aotd.group_members where character_id = v_t.id) then raise exception 'they are already in a group' using errcode = 'PT409'; end if;
  select g.* into v_g from aotd.groups g join aotd.group_members m on m.group_id = g.id where m.character_id = v_c.id for update of g;
  if v_g.id is null then
    insert into aotd.groups (server_id, leader_id) values (v_c.server_id, v_c.id) returning * into v_g;
    insert into aotd.group_members (group_id, character_id) values (v_g.id, v_c.id);
  elsif v_g.leader_id <> v_c.id then
    raise exception 'only the leader can invite' using errcode = 'PT403';
  end if;
  if (select count(*) from aotd.group_members where group_id = v_g.id) >= 6 then raise exception 'the group is full' using errcode = 'PT409'; end if;
  insert into aotd.group_invites (group_id, character_id, invited_by) values (v_g.id, v_t.id, v_c.id)
  on conflict (group_id, character_id) do update set expires_at = now() + interval '2 minutes';
  return jsonb_build_object('group', aotd.group_json(v_g.id), 'invited', v_t.id);
end;
$$;
create function aotd.my_invites(p_character uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('group_id', i.group_id, 'from', c.name, 'expires_at', i.expires_at)), '[]'::jsonb)
            from aotd.group_invites i join aotd.characters c on c.id = i.invited_by
           where i.character_id = v_c.id and i.expires_at > now());
end;
$$;
create function aotd.accept_invite(p_character uuid, p_group bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); v_g aotd.groups;
begin
  select * into v_g from aotd.groups where id = p_group for update;
  if v_g.id is null or not exists (select 1 from aotd.group_invites where group_id = p_group and character_id = v_c.id and expires_at > now()) then
    raise exception 'that invite has expired' using errcode = 'PT404';
  end if;
  if exists (select 1 from aotd.group_members where character_id = v_c.id) then raise exception 'leave your group first' using errcode = 'PT409'; end if;
  if (select count(*) from aotd.group_members where group_id = v_g.id) >= 6 then raise exception 'the group is full' using errcode = 'PT409'; end if;
  delete from aotd.group_invites where group_id = v_g.id and character_id = v_c.id;
  insert into aotd.group_members (group_id, character_id) values (v_g.id, v_c.id);
  return aotd.group_json(v_g.id);
end;
$$;
create function aotd.leave_group(p_character uuid, p_target uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_g aotd.groups; v_who uuid := coalesce(p_target, p_character); v_next uuid;
begin
  select g.* into v_g from aotd.groups g join aotd.group_members m on m.group_id = g.id where m.character_id = v_who for update of g;
  if v_g.id is null then raise exception 'not in a group' using errcode = 'PT404'; end if;
  if v_who <> v_c.id and v_g.leader_id <> v_c.id then raise exception 'only the leader can remove people' using errcode = 'PT403'; end if;
  delete from aotd.group_members where group_id = v_g.id and character_id = v_who;
  if (select count(*) from aotd.group_members where group_id = v_g.id) <= 1 then
    delete from aotd.groups where id = v_g.id;
    return jsonb_build_object('dissolved', true);
  end if;
  if v_g.leader_id = v_who then
    select character_id into v_next from aotd.group_members where group_id = v_g.id order by joined_at limit 1;
    update aotd.groups set leader_id = v_next where id = v_g.id;
  end if;
  return aotd.group_json(v_g.id);
end;
$$;
create function aotd.accept_quest(p_character uuid, p_quest text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_q aotd.quests; v_p aotd.quest_progress;
begin
  select * into v_q from aotd.quests where id = p_quest;
  if v_q.id is null then raise exception 'unknown quest' using errcode = 'PT404'; end if;
  if v_c.level < v_q.min_level then raise exception 'you need level %', v_q.min_level using errcode = 'PT409'; end if;
  if v_q.race is not null and v_q.race <> v_c.race then raise exception 'that story is for another people' using errcode = 'PT409'; end if;
  if v_q.class is not null and v_q.class <> v_c.class then raise exception 'that story is for another class' using errcode = 'PT409'; end if;
  if v_q.repeat = 'daily' and v_c.level < 25 then raise exception 'daily work opens at level 25' using errcode = 'PT409'; end if;
  if exists (select 1 from unnest(v_q.prereqs) pre
              where not exists (select 1 from aotd.quest_progress qp where qp.character_id = v_c.id and qp.quest_id = pre and qp.times_completed > 0)) then
    raise exception 'finish the earlier chapters first' using errcode = 'PT409';
  end if;
  if cardinality(v_q.prereqs_any) > 0 and not exists (select 1 from aotd.quest_progress qp
       where qp.character_id = v_c.id and qp.quest_id = any (v_q.prereqs_any) and qp.times_completed > 0) then
    raise exception 'finish the earlier chapters first' using errcode = 'PT409';
  end if;
  select * into v_p from aotd.quest_progress where character_id = v_c.id and quest_id = v_q.id;
  if v_p.state = 'active' then return jsonb_build_object('state', 'active', 'accepted_at', v_p.accepted_at); end if;
  if v_p.state = 'done' and v_q.repeat = 'once' then raise exception 'you already did that one' using errcode = 'PT409'; end if;
  if v_p.state = 'done' and v_q.repeat = 'daily' and v_p.completed_at >= date_trunc('day', now()) then
    raise exception 'come back tomorrow' using errcode = 'PT429';
  end if;
  insert into aotd.quest_progress (character_id, quest_id, state, progress, accepted_at)
  values (v_c.id, v_q.id, 'active', '{}', now())
  on conflict (character_id, quest_id) do update set state = 'active', progress = '{}', accepted_at = now();
  return jsonb_build_object('state', 'active', 'quest', v_q.id);
end;
$$;
create function aotd.quest_progress_save(p_character uuid, p_quest text, p_progress jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character);
begin
  update aotd.quest_progress set progress = case when jsonb_typeof(p_progress) = 'object' and octet_length(p_progress::text) <= 2000 then p_progress else progress end
   where character_id = v_c.id and quest_id = p_quest and state = 'active';
  return jsonb_build_object('ok', found);
end;
$$;
create function aotd.turn_in_quest(p_character uuid, p_quest text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_q aotd.quests; v_p aotd.quest_progress; v_xp bigint;
begin
  select * into v_q from aotd.quests where id = p_quest;
  select * into v_p from aotd.quest_progress where character_id = v_c.id and quest_id = p_quest for update;
  if v_q.id is null or v_p.state is distinct from 'active' then raise exception 'that quest is not active' using errcode = 'PT404'; end if;
  if v_p.accepted_at > now() - make_interval(secs => v_q.min_secs) then raise exception 'not done yet' using errcode = 'PT429'; end if;
  v_xp := floor(v_q.xp_pct / 100 * 100 * (2 * v_c.level - 1))::bigint;
  update aotd.quest_progress set state = 'done', completed_at = now(), times_completed = times_completed + 1
   where character_id = v_c.id and quest_id = p_quest;
  update aotd.characters set gold = least(gold + v_q.gold, 1000000000000), xp = xp + v_xp,
         level = greatest(level, aotd.level_for_xp(xp + v_xp))
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('gold', v_q.gold, 'xp', v_xp, 'items', to_jsonb(v_q.reward_items), 'goods', v_q.reward_goods, 'title', v_q.reward_title,
                            'character', aotd.char_json(v_c));
end;
$$;
create function aotd.house_json(p_house bigint, p_owner boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', h.id, 'server_id', h.server_id, 'plot', h.plot, 'name', h.name, 'owner', h.owner_name,
    'owner_id', h.character_id, 'grid', jsonb_build_array(h.grid_w, h.grid_h),
    'fixtures', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'x', f.x, 'y', f.y, 'rot', f.rot) order by f.id), '[]'::jsonb)
                   from aotd.fixtures f where f.house_id = h.id),
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'fixture_id', l.fixture_id, 'shelf_slot', l.shelf_slot,
                                   'price', l.price, 'item', aotd.item_json(i)) order by l.id), '[]'::jsonb)
                   from aotd.listings l join aotd.items i on i.id = l.item_id where l.house_id = h.id),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'role', s.role, 'name', s.name, 'wage', s.wage) order by s.id), '[]'::jsonb)
                from aotd.staff s where s.house_id = h.id),
    'sales', case when p_owner then
               (select coalesce(jsonb_agg(x order by (x ->> 'id')::bigint desc), '[]'::jsonb) from (
                  select jsonb_build_object('id', s.id, 'kind', s.kind, 'item', s.item_name, 'qty', s.qty, 'value', s.value,
                                            'price', s.price, 'paid', s.paid, 'at', s.at) x
                    from aotd.sales s where s.house_id = h.id order by s.id desc limit 30) z)
             end)
  from aotd.houses h where h.id = p_house
$$;
create function aotd.list_houses(p_server bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not aotd.on_server(p_server) then raise exception 'join that server first' using errcode = 'PT403'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'plot', h.plot, 'name', h.name, 'owner', h.owner_name,
            'listings', (select count(*) from aotd.listings l where l.house_id = h.id),
            'online', aotd.is_present(h.character_id)) order by h.plot), '[]'::jsonb)
          from aotd.houses h where h.server_id = p_server);
end;
$$;
create function aotd.list_shop(p_house bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_h aotd.houses;
begin
  select * into v_h from aotd.houses where id = p_house;
  if v_h.id is null then raise exception 'no such house' using errcode = 'PT404'; end if;
  if not aotd.on_server(v_h.server_id) then raise exception 'that house is on another server' using errcode = 'PT403'; end if;
  return aotd.house_json(v_h.id, exists (select 1 from aotd.characters c where c.id = v_h.character_id and c.user_id = auth.uid()));
end;
$$;
create function aotd.my_house(p_character uuid) returns aotd.houses
language plpgsql volatile security definer set search_path = '' as $$
declare v_h aotd.houses;
begin
  perform aotd.mine(p_character);
  select * into v_h from aotd.houses where character_id = p_character for update;
  if v_h.id is null then raise exception 'you have no house' using errcode = 'PT404'; end if;
  return v_h;
end;
$$;
create function aotd.place_fixture(p_character uuid, p_kind text, p_x int, p_y int, p_rot int default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_k aotd.fixture_kinds;
  v_f aotd.fixtures;
begin
  select * into v_k from aotd.fixture_kinds where id = p_kind;
  if v_k.id is null then raise exception 'unknown fixture' using errcode = 'PT400'; end if;
  if (select count(*) from aotd.fixtures where house_id = v_h.id) >= 60 then
    raise exception 'the store is full of fixtures' using errcode = 'PT409';
  end if;
  if v_c.gold < v_k.cost then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  insert into aotd.fixtures (house_id, kind, x, y, rot) values (v_h.id, v_k.id, p_x, p_y, coalesce(p_rot, 0)) returning * into v_f;
  update aotd.characters set gold = gold - v_k.cost where id = v_c.id;
  return jsonb_build_object('id', v_f.id, 'kind', v_f.kind, 'x', v_f.x, 'y', v_f.y, 'rot', v_f.rot, 'gold', v_c.gold - v_k.cost);
end;
$$;
create function aotd.remove_fixture(p_character uuid, p_fixture bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_f aotd.fixtures; v_refund bigint;
begin
  select * into v_f from aotd.fixtures where id = p_fixture and house_id = v_h.id;
  if v_f.id is null then raise exception 'no such fixture in your store' using errcode = 'PT404'; end if;
  if exists (select 1 from aotd.listings where fixture_id = v_f.id) then
    raise exception 'take the items off it first' using errcode = 'PT409';
  end if;
  select cost / 2 into v_refund from aotd.fixture_kinds where id = v_f.kind;
  delete from aotd.fixtures where id = v_f.id;
  update aotd.characters set gold = least(gold + v_refund, 1000000000000) where id = v_c.id;
  return jsonb_build_object('ok', true, 'refund', v_refund);
end;
$$;
create function aotd.expand_house(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_cost bigint;
begin
  if v_h.grid_w >= 32 then raise exception 'the store cannot grow any wider' using errcode = 'PT409'; end if;
  v_cost := 500 * ((v_h.grid_w - 12) / 4 + 1);
  if v_c.gold < v_cost then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  update aotd.houses set grid_w = least(grid_w + 4, 32) where id = v_h.id;
  update aotd.characters set gold = gold - v_cost where id = v_c.id;
  return jsonb_build_object('grid', jsonb_build_array(least(v_h.grid_w + 4, 32), v_h.grid_h), 'cost', v_cost);
end;
$$;
create function aotd.list_item(p_character uuid, p_item bigint, p_fixture bigint, p_shelf_slot int, p_price bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_f aotd.fixtures; v_k aotd.fixture_kinds;
  v_l aotd.listings;
begin
  if p_price is null or p_price < 1 or p_price > 1000000000 then raise exception 'price must be 1 to 1,000,000,000' using errcode = 'PT400'; end if;
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container in ('bag', 'bank');
  if v_i.id is null then raise exception 'that item is not in your bag or bank' using errcode = 'PT404'; end if;
  select * into v_f from aotd.fixtures where id = p_fixture and house_id = v_h.id;
  if v_f.id is null then raise exception 'no such fixture in your store' using errcode = 'PT404'; end if;
  select * into v_k from aotd.fixture_kinds where id = v_f.kind;
  if p_shelf_slot is null or p_shelf_slot < 0 or p_shelf_slot >= v_k.slots then
    raise exception 'that fixture has no such shelf slot' using errcode = 'PT400';
  end if;
  if v_k.accepts = 'none' or (v_k.accepts = 'gear' and v_i.kind <> 'gear') or (v_k.accepts = 'goods' and v_i.kind = 'gear') then
    raise exception '% does not hold that', v_k.name using errcode = 'PT409';
  end if;
  if exists (select 1 from aotd.listings where fixture_id = v_f.id and shelf_slot = p_shelf_slot) then
    raise exception 'that shelf slot is taken' using errcode = 'PT409';
  end if;
  update aotd.items set container = 'shelf', slot = null where id = v_i.id;
  insert into aotd.listings (house_id, fixture_id, shelf_slot, item_id, price)
  values (v_h.id, v_f.id, p_shelf_slot, v_i.id, p_price) returning * into v_l;
  return jsonb_build_object('id', v_l.id, 'fixture_id', v_l.fixture_id, 'shelf_slot', v_l.shelf_slot, 'price', v_l.price);
end;
$$;
create function aotd.reprice(p_character uuid, p_listing bigint, p_price bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_h aotd.houses := aotd.my_house(p_character);
begin
  if p_price is null or p_price < 1 or p_price > 1000000000 then raise exception 'price must be 1 to 1,000,000,000' using errcode = 'PT400'; end if;
  update aotd.listings set price = p_price where id = p_listing and house_id = v_h.id;
  if not found then raise exception 'no such listing in your store' using errcode = 'PT404'; end if;
  return jsonb_build_object('id', p_listing, 'price', p_price);
end;
$$;
create function aotd.unlist_item(p_character uuid, p_listing bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_l aotd.listings; v_h aotd.houses; v_c aotd.characters; v_slot smallint; v_where text := 'bag';
begin
  perform aotd.mine(p_character);
  select * into v_l from aotd.listings where id = p_listing for update;      -- lock order: listing first
  select * into v_h from aotd.houses where id = v_l.house_id;
  if v_l.id is null or v_h.character_id <> p_character then
    raise exception 'no such listing in your store' using errcode = 'PT404';
  end if;
  v_c := aotd.mine(p_character, true);
  v_slot := aotd.free_bag_slot(v_c.id);
  if v_slot is null then v_where := 'bank'; v_slot := aotd.free_bank_slot(v_c.id); end if;
  if v_slot is null then raise exception 'your bag and bank are both full' using errcode = 'PT409'; end if;
  delete from aotd.listings where id = v_l.id;
  update aotd.items set container = v_where, slot = v_slot where id = v_l.item_id;
  return jsonb_build_object('item', v_l.item_id, 'container', v_where, 'slot', v_slot);
end;
$$;
create function aotd.buy_from_shop(p_buyer uuid, p_listing bigint) returns jsonb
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
  insert into aotd.sales (house_id, seller_id, buyer_id, kind, item_name, rarity, qty, value, price, paid)
  values (v_h.id, v_h.character_id, v_b.id, 'player', v_i.name, v_i.rarity, v_i.qty, v_i.value, v_l.price, v_l.price);
  return jsonb_build_object('item', aotd.item_json(v_i), 'paid', v_l.price, 'gold', v_gold - v_l.price);
end;
$$;
create function aotd.hire_staff(p_character uuid, p_role text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_wage bigint; v_s aotd.staff;
begin
  v_wage := case p_role when 'cashier' then 20 when 'stocker' then 15 when 'janitor' then 10
                        when 'guard' then 25 when 'barker' then 12 end;
  if v_wage is null then raise exception 'unknown role' using errcode = 'PT400'; end if;
  if (select count(*) from aotd.staff where house_id = v_h.id) >= 8 then
    raise exception 'eight staff is all the store can hold' using errcode = 'PT409';
  end if;
  if v_c.gold < v_wage * 2 then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  insert into aotd.staff (house_id, role, name, wage)
  values (v_h.id, p_role, left(coalesce(nullif(btrim(p_name), ''), initcap(p_role)), 24), v_wage) returning * into v_s;
  update aotd.characters set gold = gold - v_wage * 2 where id = v_c.id;
  return jsonb_build_object('id', v_s.id, 'role', v_s.role, 'name', v_s.name, 'wage', v_s.wage);
end;
$$;
create function aotd.fire_staff(p_character uuid, p_staff bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_h aotd.houses := aotd.my_house(p_character);
begin
  delete from aotd.staff where id = p_staff and house_id = v_h.id;
  if not found then raise exception 'no such employee' using errcode = 'PT404'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

create function aotd.settle_shop(p_character uuid, p_listings bigint[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);   -- lock order: house first
  v_c aotd.characters;
  v_cashiers int; v_secs numeric; v_budget int; v_interval numeric;
  v_id bigint; v_l aotd.listings; v_i aotd.items; v_paid bigint;
  v_sold int := 0; v_income bigint := 0; v_wages bigint; v_wage_due bigint;
  v_results jsonb := '[]'::jsonb;
begin
  v_c := aotd.mine(p_character, true);
  v_cashiers := (select count(*) from aotd.staff where house_id = v_h.id and role = 'cashier')::int
              + case when aotd.is_present(v_c.id) then 1 else 0 end;
  v_secs := least(extract(epoch from now() - v_h.last_settled_at), 12 * 3600);
  v_interval := 45.0 / greatest(v_cashiers, 1);
  v_budget := case when v_cashiers = 0 then 0 else floor(v_secs / v_interval)::int end;
  foreach v_id in array coalesce(p_listings[1:200], '{}') loop
    exit when v_sold >= v_budget;
    select * into v_l from aotd.listings where id = v_id and house_id = v_h.id for update;
    continue when v_l.id is null;
    select * into v_i from aotd.items where id = v_l.item_id;
    v_paid := least(v_l.price, v_i.value * 2);
    insert into aotd.sales (house_id, seller_id, buyer_id, kind, item_name, rarity, qty, value, price, paid)
    values (v_h.id, v_c.id, null, 'npc', v_i.name, v_i.rarity, v_i.qty, v_i.value, v_l.price, v_paid);
    delete from aotd.listings where id = v_l.id;
    delete from aotd.items where id = v_i.id;
    v_income := v_income + v_paid; v_sold := v_sold + 1;
    v_results := v_results || jsonb_build_array(jsonb_build_object('listing', v_l.id, 'paid', v_paid));
  end loop;
  update aotd.houses
     set last_settled_at = case when v_sold < v_budget or v_budget = 0 then now()
                                else least(now(), last_settled_at + make_interval(secs => (v_sold * v_interval)::double precision)) end
   where id = v_h.id;
  v_wages := coalesce((select sum(wage) from aotd.staff where house_id = v_h.id), 0);
  v_wage_due := floor(v_wages * least(extract(epoch from now() - v_h.wages_paid_at), 12 * 3600) / 3600)::bigint;
  update aotd.houses set wages_paid_at = now() where id = v_h.id;
  update aotd.characters
     set gold = greatest(0, least(gold + v_income, 1000000000000) - v_wage_due)
   where id = v_c.id returning * into v_c;
  return jsonb_build_object('sold', v_results, 'income', v_income, 'wages', v_wage_due, 'gold', v_c.gold,
                            'budget', v_budget);
end;
$$;
create function aotd.report_kill(p_killer uuid, p_victim uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_k aotd.characters := aotd.mine(p_killer);
  v_v aotd.characters;
  v_s aotd.servers;
  v_corpse aotd.corpses;
  v_n int;
begin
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
   where owner_id = v_v.id and container = 'bag' and not (slot = any (v_v.protected_slots));
  get diagnostics v_n = row_count;
  update aotd.characters set last_killed_at = now(), deaths = deaths + 1 where id = v_v.id;
  update aotd.characters set last_kill_at = now(), kills = kills + 1 where id = v_k.id;
  insert into aotd.kills (server_id, killer_id, victim_id, corpse_id, items) values (v_s.id, v_k.id, v_v.id, v_corpse.id, v_n);
  return aotd.corpse_json(v_corpse.id);
end;
$$;
create function aotd.corpse_json(p_corpse bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'server_id', c.server_id, 'victim_id', c.victim_id, 'killer_id', c.killer_id,
    'victim', v.name, 'pos', jsonb_build_array(c.pos_x, c.pos_y, c.pos_z), 'zone', c.zone,
    'killer_only_until', c.killer_only_until, 'expires_at', c.expires_at,
    'items', (select coalesce(jsonb_agg(aotd.item_json(i) order by i.id), '[]'::jsonb) from aotd.items i where i.corpse_id = c.id))
  from aotd.corpses c join aotd.characters v on v.id = c.victim_id where c.id = p_corpse
$$;
create function aotd.list_corpses(p_server bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not aotd.on_server(p_server) then raise exception 'join that server first' using errcode = 'PT403'; end if;
  return (select coalesce(jsonb_agg(aotd.corpse_json(c.id) order by c.id), '[]'::jsonb) from aotd.corpses c
           where c.server_id = p_server and c.expires_at > now()
             and exists (select 1 from aotd.items i where i.corpse_id = c.id));
end;
$$;
create function aotd.loot_corpse(p_character uuid, p_corpse bigint, p_items bigint[] default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_corpse aotd.corpses; v_i aotd.items; v_slot smallint;
  v_taken jsonb := '[]'::jsonb;
begin
  select * into v_corpse from aotd.corpses where id = p_corpse for update;      -- lock order: corpse first
  if v_corpse.id is null or v_corpse.expires_at <= now() then raise exception 'that corpse is gone' using errcode = 'PT404'; end if;
  if v_corpse.server_id <> v_c.server_id then raise exception 'that corpse is on another server' using errcode = 'PT403'; end if;
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  if now() < v_corpse.killer_only_until and v_corpse.killer_id is distinct from v_c.id then
    raise exception 'only the killer may loot this for now' using errcode = 'PT403';
  end if;
  v_c := aotd.mine(p_character, true);
  for v_i in select * from aotd.items where corpse_id = v_corpse.id and (p_items is null or id = any (p_items)) order by id loop
    v_slot := aotd.free_bag_slot(v_c.id);
    exit when v_slot is null;
    update aotd.items set owner_id = v_c.id, container = 'bag', slot = v_slot, corpse_id = null where id = v_i.id returning * into v_i;
    v_taken := v_taken || jsonb_build_array(aotd.item_json(v_i));
  end loop;
  return jsonb_build_object('taken', v_taken,
                            'left', (select count(*) from aotd.items where corpse_id = v_corpse.id));
end;
$$;
create function aotd.sweep() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_corpses int; v_seats int;
begin
  delete from aotd.corpses where expires_at < now(); get diagnostics v_corpses = row_count;
  delete from aotd.presence where heartbeat_at < now() - interval '1 day'; get diagnostics v_seats = row_count;
  delete from aotd.group_invites where expires_at < now();
  return jsonb_build_object('corpses', v_corpses, 'seats', v_seats);
end;
$$;
create function aotd.can_use_topic(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_topic ~ '^aotd:server:[0-9]{1,18}$' then aotd.on_server(split_part(p_topic, ':', 3)::bigint)
    when p_topic ~ '^aotd:house:[0-9]{1,18}$' then
      exists (select 1 from aotd.houses h where h.id = split_part(p_topic, ':', 3)::bigint and aotd.on_server(h.server_id))
    when p_topic ~ '^aotd:group:[0-9]{1,18}$' then
      exists (select 1 from aotd.group_members m join aotd.characters c on c.id = m.character_id
               where m.group_id = split_part(p_topic, ':', 3)::bigint and c.user_id = auth.uid())
    else false end
$$;
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy aotd_realtime_read on realtime.messages for select to authenticated
                using (realtime.topic() like 'aotd:%' and aotd.can_use_topic(realtime.topic()))$p$;
    execute $p$create policy aotd_realtime_write on realtime.messages for insert to authenticated
                with check (realtime.topic() like 'aotd:%' and aotd.can_use_topic(realtime.topic()))$p$;
  end if;
end $$;
alter table aotd.config enable row level security;
alter table aotd.races enable row level security;
alter table aotd.classes enable row level security;
alter table aotd.stat_cost enable row level security;
alter table aotd.rarities enable row level security;
alter table aotd.quality enable row level security;
alter table aotd.weapon_types enable row level security;
alter table aotd.bases enable row level security;
alter table aotd.item_defs enable row level security;
alter table aotd.recipes enable row level security;
alter table aotd.quests enable row level security;
alter table aotd.servers enable row level security;
alter table aotd.characters enable row level security;
alter table aotd.presence enable row level security;
alter table aotd.corpses enable row level security;
alter table aotd.items enable row level security;
alter table aotd.equipment enable row level security;
alter table aotd.professions enable row level security;
alter table aotd.houses enable row level security;
alter table aotd.fixture_kinds enable row level security;
alter table aotd.fixtures enable row level security;
alter table aotd.listings enable row level security;
alter table aotd.staff enable row level security;
alter table aotd.sales enable row level security;
alter table aotd.kills enable row level security;
alter table aotd.groups enable row level security;
alter table aotd.group_members enable row level security;
alter table aotd.group_invites enable row level security;
alter table aotd.quest_progress enable row level security;
revoke all on all tables in schema aotd from public, anon, authenticated;
grant select on all tables in schema aotd to authenticated;
grant update (x, y, rot) on aotd.fixtures to authenticated;
grant all on all tables in schema aotd to service_role;
create policy config_read        on aotd.config        for select to authenticated using (true);
create policy races_read         on aotd.races         for select to authenticated using (true);
create policy classes_read       on aotd.classes       for select to authenticated using (true);
create policy stat_cost_read     on aotd.stat_cost     for select to authenticated using (true);
create policy rarities_read      on aotd.rarities      for select to authenticated using (true);
create policy quality_read       on aotd.quality       for select to authenticated using (true);
create policy weapon_types_read  on aotd.weapon_types  for select to authenticated using (true);
create policy bases_read         on aotd.bases         for select to authenticated using (true);
create policy item_defs_read     on aotd.item_defs     for select to authenticated using (true);
create policy recipes_read       on aotd.recipes       for select to authenticated using (true);
create policy fixture_kinds_read on aotd.fixture_kinds for select to authenticated using (true);
create policy quests_read        on aotd.quests        for select to authenticated using (true);
create policy servers_read       on aotd.servers       for select to authenticated using (true);
create policy characters_own     on aotd.characters    for select to authenticated using (user_id = (select auth.uid()));
create policy presence_own       on aotd.presence      for select to authenticated using (user_id = (select auth.uid()));
create policy items_own          on aotd.items         for select to authenticated
  using (exists (select 1 from aotd.characters c where c.id = owner_id and c.user_id = (select auth.uid())));
create policy equipment_own      on aotd.equipment     for select to authenticated
  using (exists (select 1 from aotd.characters c where c.id = character_id and c.user_id = (select auth.uid())));
create policy professions_own    on aotd.professions   for select to authenticated
  using (exists (select 1 from aotd.characters c where c.id = character_id and c.user_id = (select auth.uid())));
create policy quest_progress_own on aotd.quest_progress for select to authenticated
  using (exists (select 1 from aotd.characters c where c.id = character_id and c.user_id = (select auth.uid())));
create policy houses_server      on aotd.houses        for select to authenticated using (aotd.on_server(server_id));
create policy fixtures_server    on aotd.fixtures      for select to authenticated
  using (exists (select 1 from aotd.houses h where h.id = house_id and aotd.on_server(h.server_id)));
create policy fixtures_move      on aotd.fixtures      for update to authenticated
  using (exists (select 1 from aotd.houses h join aotd.characters c on c.id = h.character_id
                  where h.id = house_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from aotd.houses h join aotd.characters c on c.id = h.character_id
                  where h.id = house_id and c.user_id = (select auth.uid())));
create policy listings_server    on aotd.listings      for select to authenticated
  using (exists (select 1 from aotd.houses h where h.id = house_id and aotd.on_server(h.server_id)));
create policy staff_server       on aotd.staff         for select to authenticated
  using (exists (select 1 from aotd.houses h where h.id = house_id and aotd.on_server(h.server_id)));
create policy sales_mine         on aotd.sales         for select to authenticated
  using (exists (select 1 from aotd.characters c where c.user_id = (select auth.uid()) and (c.id = seller_id or c.id = buyer_id)));
create policy corpses_server     on aotd.corpses       for select to authenticated using (aotd.on_server(server_id));
create policy kills_mine         on aotd.kills         for select to authenticated
  using (exists (select 1 from aotd.characters c where c.user_id = (select auth.uid()) and (c.id = killer_id or c.id = victim_id)));
create policy groups_server      on aotd.groups        for select to authenticated using (aotd.on_server(server_id));
create policy group_members_server on aotd.group_members for select to authenticated
  using (exists (select 1 from aotd.groups g where g.id = group_id and aotd.on_server(g.server_id)));
create policy group_invites_mine on aotd.group_invites for select to authenticated
  using (exists (select 1 from aotd.characters c where c.user_id = (select auth.uid()) and (c.id = character_id or c.id = invited_by)));
revoke all on all functions in schema aotd from public, anon, authenticated;
grant execute on all functions in schema aotd to service_role;
grant execute on function
  aotd.on_server(bigint),
  aotd.can_use_topic(text),
  aotd.valid_protected(smallint[]),
  aotd.server_list(),
  aotd.join_server(text, bigint),
  aotd.leave_server(),
  aotd.heartbeat(uuid, real, real, real, text),
  aotd.create_character(bigint, text, text, text),
  aotd.load_character(uuid),
  aotd.move_item(uuid, text, int, text, int),
  aotd.equip_item(uuid, bigint, text),
  aotd.unequip_item(uuid, text),
  aotd.set_protected_slots(uuid, int[]),
  aotd.give_item(uuid, bigint, uuid),
  aotd.sell_to_vendor(uuid, bigint),
  aotd.buy_supplies(uuid, text, int),
  aotd.claim_loot(uuid, jsonb, bigint, bigint),
  aotd.learn_profession(uuid, text),
  aotd.unlearn_profession(uuid, text),
  aotd.craft_item(uuid, text, text),
  aotd.salvage_item(uuid, bigint),
  aotd.invite_to_group(uuid, uuid),
  aotd.my_invites(uuid),
  aotd.accept_invite(uuid, bigint),
  aotd.leave_group(uuid, uuid),
  aotd.accept_quest(uuid, text),
  aotd.quest_progress_save(uuid, text, jsonb),
  aotd.turn_in_quest(uuid, text),
  aotd.list_houses(bigint),
  aotd.list_shop(bigint),
  aotd.place_fixture(uuid, text, int, int, int),
  aotd.remove_fixture(uuid, bigint),
  aotd.expand_house(uuid),
  aotd.list_item(uuid, bigint, bigint, int, bigint),
  aotd.reprice(uuid, bigint, bigint),
  aotd.unlist_item(uuid, bigint),
  aotd.buy_from_shop(uuid, bigint),
  aotd.hire_staff(uuid, text, text),
  aotd.fire_staff(uuid, bigint),
  aotd.settle_shop(uuid, bigint[]),
  aotd.report_kill(uuid, uuid),
  aotd.list_corpses(bigint),
  aotd.loot_corpse(uuid, bigint, bigint[])
to authenticated;
