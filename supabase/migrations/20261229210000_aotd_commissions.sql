-- Aisle of the Damned: crafting orders. Agents (computer players, js/agents.js) want things that players' professions make, and pay
-- for them. Agents live in the browsers and own nothing, so what they want and pay is worked out here, from the server, the
-- profession, the slot and the turn, and what a client says about it counts for nothing.
--
--   commission_board    what you have taken, what is left of your day, what you have cooked. (The orders themselves every
--                       client works out alone: js/commission.js.)
--   commission_take     an order that stands now becomes yours for a day; five at a time
--   commission_drop     and is given back
--   commission_deliver  the things from your bag for the pay, once for each order, in one transaction
--
--   * Only what this character made counts: gear and potions carry their maker's name (items.crafter), and dishes, which
--     carry none, are counted as they are cooked (dishes_cooked, written by craft_item, the only thing changed in it).
--   * An order is each character's own, so nobody takes one from another, and nobody can fill one twice.
--   * Locks: the character, then the order, then the items by id, as agent_deal and trade_ok have it.
--   * A day (UTC) pays 6 orders and one more for every 100 skill, and stops after 300 + 250 x level gold. These are not the
--     limits of agent_deal: selling to agents and working for them are two purses.
--   * The server does not know which agent asks, nor where it stands (each client's own reckoning), only that there are some on this
--     server now. The thing can be left with a crafting supplier as well, so it does not matter.
--
-- Nothing calls these yet when this runs, so the client from before it goes on as it was. Safe to run twice. The rules are the
-- same as js/commission.js; tools/backend-commission.mjs compares the two.

create table if not exists aotd.commissions (
  id            bigint generated always as identity primary key,
  character_id  uuid not null references aotd.characters (id) on delete cascade,
  key           text not null check (char_length(key) between 5 and 40),            -- profession:slot:turn
  status        text not null default 'open' check (status in ('open', 'off', 'done')),
  ord           jsonb not null,                           -- the order as it was taken
  due_at        timestamptz not null,
  done_at       timestamptz,
  day           date,                                     -- done: the day it counts for
  paid          bigint not null default 0 check (paid >= 0),
  answer        jsonb,
  unique (character_id, key)
);
create index if not exists commissions_day on aotd.commissions (character_id, day);
create table if not exists aotd.dishes_cooked (
  character_id  uuid not null references aotd.characters (id) on delete cascade,
  def_id        text not null references aotd.item_defs (id),
  made          bigint not null default 0,
  used          bigint not null default 0,                -- handed in for an order
  primary key (character_id, def_id),
  check (used between 0 and made)
);
alter table aotd.commissions enable row level security;
alter table aotd.dishes_cooked enable row level security;
revoke all on aotd.commissions, aotd.dishes_cooked from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------
-- What they want. Every number here is also in js/commission.js (COMMISSION).
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.commission_order(p_server bigint, p_prof text, p_slot int, p_turn bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_lo int[] := case when p_prof = 'cooking' then array[0,5,5,20,60,80,120,140,180,240,240] else array[0,0,0,45,90,135,180,225,270,315,360] end;
  v_hi int[] := case when p_prof = 'cooking' then array[0,15,15,45,75,105,135,165,225,285,285] else array[0,0,0,45,90,135,180,225,270,315,360] end;
  v_seed text := p_server || '|' || p_prof || '|' || p_slot || '|' || p_turn || '|';
  v_at int; v_of int; v_ids text[]; r aotd.recipes; v_qty int; v_crafts int; v_q int := 0; v_users text[]; v_cls text; v_own bigint; v_start bigint;
begin
  if p_slot not between 0 and 10 or p_turn < 0 then return null; end if;
  -- slots that ask for the same skill share the recipes out, so they never want the same thing
  select count(*) filter (where i < p_slot + 1), count(*) into v_at, v_of from generate_subscripts(v_lo, 1) i where v_lo[i] = v_lo[p_slot + 1] and v_hi[i] = v_hi[p_slot + 1];
  select array_agg(x.id order by x.id collate "C") into v_ids from (
    select c.id, row_number() over (order by c.id collate "C") - 1 as n from aotd.recipes c
     where c.profession = p_prof and c.output_kind in ('gear', 'consumable', 'dish') and c.req_skill between v_lo[p_slot + 1] and v_hi[p_slot + 1]) x
   where x.n % v_of = v_at;
  if v_ids is null then return null; end if;      -- no such profession
  select * into r from aotd.recipes where id = v_ids[1 + aotd.agent_hash(v_seed || 'recipe') % cardinality(v_ids)];
  v_qty := case r.output_kind when 'gear' then 1 when 'consumable' then r.yields * (1 + aotd.agent_hash(v_seed || 'qty') % 3)
           else case when r.mat_cost <= 40 then 1 + aotd.agent_hash(v_seed || 'qty') % 3 else 1 end end;
  v_crafts := v_qty / r.yields;
  if r.output_kind = 'gear' then
    v_q := case when p_slot > 2 and aotd.agent_hash(v_seed || 'quality') % 100 < 35 then 96 else 94 end;
    select array_agg(u order by u collate "C") into v_users from unnest(aotd.equippers(r.output_base)) u;
    v_cls := v_users[1 + aotd.agent_hash(v_seed || 'class') % cardinality(v_users)];
  end if;
  v_own := (r.mat_cost + 3 + r.level * case when r.output_kind = 'gear' then 1 else 3 end) * v_crafts;
  v_start := p_turn * 28800 - aotd.agent_hash(p_server || '|' || p_prof || '|' || p_slot || '|shift') % 28800;
  return jsonb_build_object('key', p_prof || ':' || p_slot || ':' || p_turn, 'prof', p_prof, 'slot', p_slot, 'recipe', r.id, 'name', r.name, 'kind', r.output_kind,
    'item', coalesce(r.output_base, r.output_id), 'level', r.level, 'skill', r.req_skill, 'qty', v_qty, 'quality', v_q, 'cls', v_cls, 'own', v_own,
    'pay', v_own + aotd.fair_value(case when r.output_kind = 'gear' then 'gear' else 'consumable' end, r.output_id, r.output_base, r.level,
      (select q.rarity from aotd.quality q where q.q = case when v_q = 0 then 94 else v_q end), case when v_q = 0 then 94 else v_q end, v_qty, '{}'::jsonb) * 60 / 100,
    'start', v_start, 'end', v_start + 28800);
end;
$$;

-- What is left of a character's day.
create or replace function aotd.commission_day(p_character uuid, p_level int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('most', m.most, 'left', greatest(0, m.most - d.n), 'gold', 300 + 250 * p_level, 'gold_left', greatest(0, 300 + 250 * p_level - d.paid))
    from (select 6 + coalesce(max(p.skill), 0) / 100 as most from aotd.professions p join (select distinct profession from aotd.recipes) r on r.profession = p.prof where p.character_id = p_character) m,
         (select count(*)::int as n, coalesce(sum(c.paid), 0) as paid from aotd.commissions c where c.character_id = p_character and c.day = (now() at time zone 'utc')::date) d
$$;

create or replace function aotd.commission_state(c aotd.characters) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('now', floor(extract(epoch from now()))::bigint, 'day', aotd.commission_day(c.id, c.level),
    'jobs', (select coalesce(jsonb_agg(j.ord || jsonb_build_object('due', floor(extract(epoch from j.due_at))::bigint) order by j.due_at, j.id), '[]'::jsonb)
               from aotd.commissions j where j.character_id = c.id and j.status = 'open' and j.due_at > now()),
    'done', (select coalesce(jsonb_agg(j.key order by j.id), '[]'::jsonb) from aotd.commissions j where j.character_id = c.id and j.status = 'done' and j.done_at > now() - interval '2 days'),
    'cooked', (select coalesce(jsonb_object_agg(d.def_id, d.made - d.used), '{}'::jsonb) from aotd.dishes_cooked d where d.character_id = c.id and d.made > d.used))
$$;

create or replace function aotd.commission_board(p_character uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character);
begin
  if not exists (select 1 from aotd.servers s where s.id = v_c.server_id and s.agents) then raise exception 'nobody is asking for anything here' using errcode = 'PT409'; end if;
  return aotd.commission_state(v_c);
end;
$$;

create or replace function aotd.commission_take(p_character uuid, p_key text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true); v_o jsonb; v_row aotd.commissions; v_skill int; v_now bigint := floor(extract(epoch from now()));
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  if not exists (select 1 from aotd.servers s where s.id = v_c.server_id and s.agents) then raise exception 'nobody is asking for anything here' using errcode = 'PT409'; end if;
  if coalesce(p_key, '') !~ '^[a-z]{1,20}:[0-9]{1,2}:[0-9]{1,8}$' then raise exception 'there is no such order' using errcode = 'PT404'; end if;
  select * into v_row from aotd.commissions where character_id = v_c.id and key = p_key for update;
  if v_row.status = 'open' and v_row.due_at > now() then return aotd.commission_state(v_c); end if;      -- taken already
  if v_row.status = 'done' then raise exception 'you have filled that order' using errcode = 'PT409'; end if;
  v_o := aotd.commission_order(v_c.server_id, split_part(p_key, ':', 1), split_part(p_key, ':', 2)::int, split_part(p_key, ':', 3)::bigint);
  if v_o is null or v_o ->> 'key' <> p_key then raise exception 'there is no such order' using errcode = 'PT404'; end if;
  if v_now < (v_o ->> 'start')::bigint or v_now >= (v_o ->> 'end')::bigint then raise exception 'that order is no longer open' using errcode = 'PT409'; end if;
  v_skill := aotd.skill_of(v_c.id, v_o ->> 'prof');
  if v_skill is null then raise exception 'needs %', v_o ->> 'prof' using errcode = 'PT409'; end if;
  if v_skill < (v_o ->> 'skill')::int - 45 then raise exception 'needs skill %', v_o ->> 'skill' using errcode = 'PT409'; end if;
  if (select count(*) from aotd.commissions where character_id = v_c.id and status = 'open' and due_at > now()) >= 5 then raise exception 'five orders at a time' using errcode = 'PT409'; end if;
  insert into aotd.commissions (character_id, key, ord, due_at) values (v_c.id, p_key, v_o, now() + interval '1 day')
  on conflict (character_id, key) do update set status = 'open', ord = excluded.ord, due_at = excluded.due_at;
  return aotd.commission_state(v_c);
end;
$$;

create or replace function aotd.commission_drop(p_character uuid, p_key text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true);
begin
  update aotd.commissions set status = 'off' where character_id = v_c.id and key = p_key and status = 'open';
  return aotd.commission_state(v_c);
end;
$$;

-- Hand it over: p_items [{ id, qty }] from your bag, exactly as many as were asked for. Asked again after a lost answer it says the same
-- again and does nothing. Anything wrong raises, and then nothing has moved.
create or replace function aotd.commission_deliver(p_character uuid, p_key text, p_items jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true); v_row aotd.commissions; v_o jsonb; v_day jsonb; v_x jsonb; v_i aotd.items; v_qty int; v_n int := 0;
  v_seen bigint[] := '{}'; v_worth bigint := 0; v_pay bigint; v_tip bigint := 0; v_xp bigint := 0; v_skill int; v_up boolean := false; v_prof text; v_req int; v_kind text; v_out jsonb;
begin
  select * into v_row from aotd.commissions where character_id = v_c.id and key = p_key for update;
  if v_row.id is null then raise exception 'you have not taken that order' using errcode = 'PT404'; end if;
  if v_row.status = 'done' then return v_row.answer || jsonb_build_object('again', true); end if;
  if v_row.status <> 'open' or v_row.due_at <= now() then raise exception 'that order has run out' using errcode = 'PT409'; end if;
  v_c := aotd.agent_customer(p_character, 0);      -- seated, outside, not in a fight, and there are agents about
  v_o := v_row.ord; v_prof := v_o ->> 'prof'; v_req := (v_o ->> 'skill')::int; v_kind := v_o ->> 'kind';
  v_day := aotd.commission_day(v_c.id, v_c.level);
  if (v_day ->> 'left')::int < 1 or (v_day ->> 'gold_left')::bigint < 1 then raise exception 'that is all the work they can pay for today: come back tomorrow' using errcode = 'PT409'; end if;

  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'name what you hand over' using errcode = 'PT400'; end if;
  if jsonb_array_length(p_items) not between 1 and 12 then raise exception 'name what you hand over' using errcode = 'PT400'; end if;
  for v_x in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_x) is distinct from 'object' or coalesce(v_x ->> 'id', '') !~ '^[0-9]{1,18}$' or coalesce(v_x ->> 'qty', '') !~ '^[0-9]{1,4}$' then raise exception 'name what you hand over' using errcode = 'PT400'; end if;
  end loop;
  for v_x in select value from jsonb_array_elements(p_items) order by (value ->> 'id')::bigint loop
    v_qty := (v_x ->> 'qty')::int;
    select * into v_i from aotd.items where id = (v_x ->> 'id')::bigint and owner_id = v_c.id and container = 'bag' for update;
    if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
    if v_i.id = any (v_seen) then raise exception 'the same item twice' using errcode = 'PT400'; end if;
    if v_qty < 1 or v_qty > v_i.qty then raise exception 'you have % of %', v_i.qty, v_i.name using errcode = 'PT409'; end if;
    v_seen := v_seen || v_i.id; v_n := v_n + v_qty;
    if (v_i.kind = 'gear') <> (v_kind = 'gear') or v_i.kind not in ('gear', 'consumable') or coalesce(v_i.base, v_i.def_id) is distinct from v_o ->> 'item'
       or (v_kind <> 'dish' and v_i.ilvl <> (v_o ->> 'level')::int) then raise exception '% is not what they asked for', v_i.name using errcode = 'PT409'; end if;
    if v_kind <> 'dish' then
      if v_i.crafter is distinct from left(v_c.name, 24) then raise exception 'it has to be your own work' using errcode = 'PT409'; end if;
      if coalesce(v_i.quality, 0) < (v_o ->> 'quality')::int then raise exception 'they asked for better work than that' using errcode = 'PT409'; end if;
    end if;
    v_worth := v_worth + aotd.fair_value(v_i.kind, v_i.def_id, v_i.base, v_i.ilvl, v_i.rarity, v_i.quality, v_qty, v_i.stats);
  end loop;
  if v_n <> (v_o ->> 'qty')::int then raise exception 'they asked for %, not %', v_o ->> 'qty', v_n using errcode = 'PT409'; end if;
  if v_kind = 'dish' then
    update aotd.dishes_cooked set used = used + v_n where character_id = v_c.id and def_id = v_o ->> 'item' and made - used >= v_n;
    if not found then raise exception 'it has to be your own cooking' using errcode = 'PT409'; end if;
  end if;

  v_pay := least((v_o ->> 'pay')::bigint * 2, greatest((v_o ->> 'pay')::bigint, (v_o ->> 'own')::bigint + v_worth * 60 / 100));
  if aotd.agent_hash(v_c.server_id || '|' || p_key || '|' || v_c.id || '|tip') % 100 < 15 then v_tip := greatest(1, v_pay * 20 / 100); end if;
  if v_c.level < 25 then v_xp := aotd.xp_to_level(v_c.level) * 15 * greatest(25, 100 - 10 * greatest(0, v_c.level - (v_o ->> 'level')::int - 5)) / 10000; end if;

  for v_x in select value from jsonb_array_elements(p_items) order by (value ->> 'id')::bigint loop
    v_qty := (v_x ->> 'qty')::int;
    select * into v_i from aotd.items where id = (v_x ->> 'id')::bigint;
    if v_qty = v_i.qty then perform aotd.destroy_item(v_c.id, v_i.id);
    else update aotd.items set qty = qty - v_qty where id = v_i.id; end if;
  end loop;
  -- the work teaches you once more, by the rule of the craft
  v_skill := aotd.skill_of(v_c.id, v_prof);
  if v_prof = 'cooking' then perform aotd.gather_skill_up(v_c.id, 'cooking', v_req);
  elsif v_skill < aotd.cfg('max_craft_skill') and random() < aotd.skill_up_chance('craft', v_skill, v_req) then
    update aotd.professions set skill = skill + 1 where character_id = v_c.id and prof = v_prof;
  end if;
  v_up := coalesce(aotd.skill_of(v_c.id, v_prof) > v_skill, false);
  update aotd.characters set gold = least(gold + v_pay + v_tip, 1000000000000), xp = xp + v_xp, level = greatest(level, aotd.level_for_xp(xp + v_xp))
   where id = v_c.id returning * into v_c;
  v_out := jsonb_build_object('done', true, 'key', p_key, 'pay', v_pay, 'tip', v_tip, 'xp', v_xp, 'gold', v_c.gold, 'skill_up', v_up, 'skill', aotd.skill_of(v_c.id, v_prof));
  update aotd.commissions set status = 'done', done_at = now(), day = (now() at time zone 'utc')::date, paid = v_pay + v_tip, answer = v_out where id = v_row.id;
  return v_out || jsonb_build_object('state', aotd.commission_state(v_c));
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- craft_item as 20261229120000_aotd_siege.sql left it, and one thing more: a dish is counted for whoever cooked it.
-- ---------------------------------------------------------------------------------------------------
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
    insert into aotd.dishes_cooked (character_id, def_id, made) values (v_c.id, v_r.output_id, v_r.yields)
    on conflict (character_id, def_id) do update set made = aotd.dishes_cooked.made + excluded.made;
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

-- ---------------------------------------------------------------------------------------------------
-- Grants: the helpers stay the server's own; players get exactly the calls the game makes.
-- ---------------------------------------------------------------------------------------------------
revoke all on function
  aotd.commission_order(bigint, text, int, bigint), aotd.commission_day(uuid, int), aotd.commission_state(aotd.characters),
  aotd.commission_board(uuid), aotd.commission_take(uuid, text), aotd.commission_drop(uuid, text), aotd.commission_deliver(uuid, text, jsonb), aotd.craft_item(uuid, text, text)
from public, anon, authenticated;
grant execute on function
  aotd.commission_board(uuid), aotd.commission_take(uuid, text), aotd.commission_drop(uuid, text), aotd.commission_deliver(uuid, text, jsonb), aotd.craft_item(uuid, text, text)
to authenticated, service_role;
notify pgrst, 'reload schema';
