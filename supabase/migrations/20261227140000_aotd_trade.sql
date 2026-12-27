-- Aisle of the Damned: trading face to face. Two players put items from their bags and gold on a table that only the
-- server keeps, both accept, and one transaction swaps it all. And trading with an agent (a computer player, js/agents.js):
-- agents live in the browsers and own nothing, so what one has, wants and pays is worked out here, from the server, the
-- agent's number and the day, and what a client says about it counts for nothing.
--
-- Players: trade_ask -> trade_answer -> trade_set (the whole offer, every time) -> trade_ok, twice -> done.
--   * Every change to an offer counts trades.rev up and clears both accepts, and trade_ok names the rev it was shown: nobody
--     accepts something other than what is on their screen.
--   * Lock order, everywhere: both characters by id (as buy_from_shop), then the trade, then the items by id.
--   * Offers are only names of items. Nothing is reserved: who owns what, how many, the gold, the room in both bags, the
--     distance and the fights are looked at again at the swap, under the locks. Anything off: nothing moves.
--   * A trade ends by itself when either side leaves, dies, fights, changes zone, walks off or goes quiet.
--   * Asked again after a lost answer, every call here says how things stand and does nothing twice.
-- A finished trade stays in the table as its record. Every other row is used again by whoever asked.
--
-- Safe to run twice. The rules for agents are the same as js/agent-trade.js; tools/backend-swap.mjs compares the two.

create table if not exists aotd.trades (
  id          bigint generated always as identity primary key,
  a_id        uuid not null references aotd.characters (id) on delete cascade,      -- who asked
  b_id        uuid not null references aotd.characters (id) on delete cascade,
  status      text not null default 'asked' check (status in ('asked', 'open', 'done', 'off')),
  why         text,                                       -- off: what ended it
  note        text,                                       -- why the last swap did not go through
  rev         int not null default 0,
  a_items     jsonb not null default '[]',                -- [{ id, qty, was }], was: the item as it was offered
  b_items     jsonb not null default '[]',
  a_gold      bigint not null default 0 check (a_gold >= 0),
  b_gold      bigint not null default 0 check (b_gold >= 0),
  a_ok        boolean not null default false,
  b_ok        boolean not null default false,
  a_seen      timestamptz not null default clock_timestamp(),
  b_seen      timestamptz not null default clock_timestamp(),
  asked_at    timestamptz not null default clock_timestamp(),
  opened_at   timestamptz,
  ended_at    timestamptz,
  check (a_id <> b_id)
);
create unique index if not exists trades_asker on aotd.trades (a_id) where status <> 'done';      -- one question at a time
create index if not exists trades_a on aotd.trades (a_id);
create index if not exists trades_b on aotd.trades (b_id, status);

create table if not exists aotd.agent_deals (
  id            bigint generated always as identity primary key,
  character_id  uuid not null references aotd.characters (id) on delete cascade,
  server_id     bigint not null references aotd.servers (id) on delete cascade,
  agent         int not null check (agent between 0 and 127),
  day           date not null,
  key           text not null check (char_length(key) between 8 and 60),             -- the client's name for this one deal: sent twice, done once
  gold_in       bigint not null check (gold_in >= 0),
  gold_out      bigint not null check (gold_out >= 0),
  gave          jsonb not null,
  got           jsonb not null,                           -- the names of what was taken from the agent's stock
  answer        jsonb not null,
  at            timestamptz not null default now(),
  unique (character_id, key)
);
create index if not exists agent_deals_day on aotd.agent_deals (character_id, day);
create index if not exists agent_deals_server on aotd.agent_deals (server_id);

alter table aotd.trades enable row level security;
alter table aotd.agent_deals enable row level security;
revoke all on aotd.trades, aotd.agent_deals from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------
-- Player with player
-- ---------------------------------------------------------------------------------------------------
-- What an item is, whatever slot it lies in and however many are left. An offer keeps it: an item that became
-- something else since it was put on the table (an identified mushroom) is not what the other side accepted.
create or replace function aotd.trade_mark(i aotd.items) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind', i.kind, 'def', i.def_id, 'base', i.base, 'name', i.name, 'level', i.ilvl, 'rarity', i.rarity,
    'quality', i.quality, 'profile', i.profile, 'stats', i.stats, 'potency', i.potency)
$$;

-- One side of the table, as items the client can draw. Only what is still there to give.
create or replace function aotd.trade_side(p_owner uuid, p_items jsonb, p_gold bigint, p_ok boolean, p_done boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('gold', p_gold, 'ok', p_ok, 'items', coalesce((
    select jsonb_agg(case when p_done then jsonb_build_object('name', o.v -> 'was' ->> 'name', 'qty', (o.v ->> 'qty')::int)
             else (aotd.item_json(i) - 'slot' - 'container' - 'vendor') || jsonb_build_object('qty', (o.v ->> 'qty')::int,
               'fair', aotd.fair_value(i.kind, i.def_id, i.base, i.ilvl, i.rarity, i.quality, (o.v ->> 'qty')::int, i.stats)) end order by o.n)
      from jsonb_array_elements(p_items) with ordinality o(v, n)
      left join aotd.items i on i.id = (o.v ->> 'id')::bigint and i.owner_id = p_owner and i.container = 'bag'
     where p_done or i.id is not null), '[]'::jsonb))
$$;

create or replace function aotd.trade_json(t aotd.trades, p_me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'status', t.status, 'why', t.why, 'note', t.note, 'rev', t.rev, 'asked_by_me', t.a_id = p_me,
    'left', greatest(0, ceil(extract(epoch from t.asked_at + interval '60 seconds' - clock_timestamp()))),
    'with', jsonb_build_object('id', c.id, 'name', c.name, 'class', c.class, 'race', c.race, 'level', c.level),
    'mine', case when t.a_id = p_me then aotd.trade_side(t.a_id, t.a_items, t.a_gold, t.a_ok, t.status = 'done') else aotd.trade_side(t.b_id, t.b_items, t.b_gold, t.b_ok, t.status = 'done') end,
    'theirs', case when t.a_id = p_me then aotd.trade_side(t.b_id, t.b_items, t.b_gold, t.b_ok, t.status = 'done') else aotd.trade_side(t.a_id, t.a_items, t.a_gold, t.a_ok, t.status = 'done') end)
    from aotd.characters c where c.id = case when t.a_id = p_me then t.b_id else t.a_id end
$$;

-- Out in the open: in a town or a field, where the server knows where somebody is.
create or replace function aotd.trade_outside(p_zone text) returns boolean
language sql immutable security definer set search_path = '' as $$ select coalesce(p_zone = 'town' or aotd.is_field(p_zone), false) $$;

-- Why these two cannot trade right now, or null. A quiet client (its poll comes every few seconds) counts as gone.
create or replace function aotd.trade_why(t aotd.trades) returns text
language plpgsql stable security definer set search_path = '' as $$
declare a aotd.characters; b aotd.characters; wa record; wb record;
begin
  select * into a from aotd.characters where id = t.a_id;
  select * into b from aotd.characters where id = t.b_id;
  if a.server_id is distinct from b.server_id or not aotd.is_present(a.id) or not aotd.is_present(b.id)
     or (t.status = 'open' and least(t.a_seen, t.b_seen) < clock_timestamp() - interval '45 seconds') then return 'away'; end if;
  if t.opened_at is not null and greatest(a.last_death_at, b.last_death_at, a.last_killed_at, b.last_killed_at) > t.opened_at then return 'died'; end if;
  if aotd.horse_fighting(a.id) or aotd.horse_fighting(b.id) then return 'fight'; end if;
  select * into wa from aotd.horse_where(a);
  select * into wb from aotd.horse_where(b);
  if wa.zone is distinct from wb.zone or not aotd.trade_outside(wa.zone) then return 'zone'; end if;
  if ((wa.x - wb.x)^2 + (wa.z - wb.z)^2 <= 900) is not true then return 'far'; end if;      -- 30 m; the clients keep to 14
  return null;
end;
$$;

create or replace function aotd.trade_tell(t aotd.trades) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform aotd.tell(t.a_id, jsonb_build_object('k', 'trade', 'id', t.id));
  perform aotd.tell(t.b_id, jsonb_build_object('k', 'trade', 'id', t.id));
end;
$$;

create or replace function aotd.trade_off(p_trade bigint, p_why text) returns aotd.trades
language plpgsql volatile security definer set search_path = '' as $$
declare t aotd.trades;
begin
  update aotd.trades set status = 'off', why = p_why, a_ok = false, b_ok = false, ended_at = clock_timestamp()
   where id = p_trade and status in ('asked', 'open') returning * into t;
  if t.id is not null then perform aotd.trade_tell(t); end if;
  return t;
end;
$$;

-- The caller's trade with both characters and the trade locked, in that order. Being asked for keeps their side alive.
create or replace function aotd.trade_mine(p_character uuid, p_trade bigint) returns aotd.trades
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); t aotd.trades;
begin
  select * into t from aotd.trades where id = p_trade and v_c.id in (a_id, b_id);
  if t.id is null then raise exception 'that trade is over' using errcode = 'PT404'; end if;
  perform aotd.lock_chars(array[t.a_id, t.b_id]);
  update aotd.trades set a_seen = case when a_id = v_c.id then clock_timestamp() else a_seen end,
                         b_seen = case when b_id = v_c.id then clock_timestamp() else b_seen end
   where id = p_trade returning * into t;
  if t.id is null then raise exception 'that trade is over' using errcode = 'PT404'; end if;      -- its row was used again meanwhile
  return t;
end;
$$;

-- The open trade a character is in. One that has ended without anybody saying so is closed on the way.
-- Needs that character's lock: every trade is opened under it.
create or replace function aotd.trade_busy(p_character uuid) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare t aotd.trades; v_why text;
begin
  for t in select * from aotd.trades where status = 'open' and p_character in (a_id, b_id) order by id loop
    v_why := aotd.trade_why(t);
    if v_why is null then return t.id; end if;
    perform aotd.trade_off(t.id, v_why);
  end loop;
  return null;
end;
$$;

create or replace function aotd.trade_answer(p_character uuid, p_trade bigint, p_yes boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t aotd.trades := aotd.trade_mine(p_character, p_trade); v_other aotd.characters; v_why text; v_id bigint;
begin
  if t.status <> 'asked' then return aotd.trade_json(t, p_character); end if;      -- answered already
  if t.b_id <> p_character then raise exception 'they have to answer that' using errcode = 'PT403'; end if;
  if t.asked_at < clock_timestamp() - interval '60 seconds' then raise exception 'that request has expired' using errcode = 'PT404'; end if;
  if not coalesce(p_yes, false) then return aotd.trade_json(aotd.trade_off(t.id, 'no'), p_character); end if;
  select * into v_other from aotd.characters where id = t.a_id;
  if aotd.trade_busy(t.b_id) is not null then raise exception 'finish the trade you are in first' using errcode = 'PT409'; end if;
  if aotd.trade_busy(t.a_id) is not null then raise exception '% is trading with somebody else', v_other.name using errcode = 'PT409'; end if;
  v_why := aotd.trade_why(t);
  if v_why is not null then
    raise exception '%', case v_why when 'away' then v_other.name || ' is not online' when 'fight' then 'not in the middle of a fight'
      when 'zone' then 'you both have to be out in the open, in the same place' else v_other.name || ' is too far away: stand next to each other' end using errcode = 'PT409';
  end if;
  update aotd.trades set status = 'open', opened_at = clock_timestamp(), a_seen = clock_timestamp(), b_seen = clock_timestamp() where id = t.id returning * into t;
  -- anything else either of them had asked is off the table
  for v_id in select id from aotd.trades where status = 'asked' and a_id in (t.a_id, t.b_id) and id <> t.id order by id loop perform aotd.trade_off(v_id, 'closed'); end loop;
  perform aotd.trade_tell(t);
  return aotd.trade_json(t, p_character);
end;
$$;

create or replace function aotd.trade_ask(p_character uuid, p_target uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_t aotd.characters := aotd.invitee(v_c, p_target);
  t aotd.trades; v_at record;
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  if aotd.ignores(v_c.id, v_t.id) then raise exception 'you are ignoring %', v_t.name using errcode = 'PT409'; end if;
  perform aotd.lock_chars(array[v_c.id, v_t.id]);
  select * into t from aotd.trades where id = aotd.trade_busy(v_c.id);
  if t.id is not null and v_t.id in (t.a_id, t.b_id) then return aotd.trade_json(t, v_c.id); end if;      -- the two of you are at it
  if t.id is not null then raise exception 'finish the trade you are in first' using errcode = 'PT409'; end if;
  if aotd.trade_busy(v_t.id) is not null then raise exception '% is trading with somebody else', v_t.name using errcode = 'PT409'; end if;
  -- they asked you a moment ago: that is a yes
  select * into t from aotd.trades where a_id = v_t.id and b_id = v_c.id and status = 'asked' and asked_at > clock_timestamp() - interval '60 seconds';
  if t.id is not null then return aotd.trade_answer(v_c.id, t.id, true); end if;
  if aotd.horse_fighting(v_c.id) then raise exception 'not in the middle of a fight' using errcode = 'PT409'; end if;
  select * into v_at from aotd.horse_where(v_c);
  if not aotd.trade_outside(v_at.zone) then raise exception 'you have to be out in the open to trade' using errcode = 'PT409'; end if;
  select * into t from aotd.trades where a_id = v_c.id and status <> 'done' for update;
  if t.b_id = v_t.id and t.status = 'asked' and t.asked_at > clock_timestamp() - interval '60 seconds' then return aotd.trade_json(t, v_c.id); end if;      -- asked already
  if t.b_id = v_t.id and t.why = 'no' and t.ended_at > clock_timestamp() - interval '20 seconds' then raise exception '% said no just now', v_t.name using errcode = 'PT429'; end if;
  if t.asked_at > clock_timestamp() - interval '3 seconds' then raise exception 'one at a time: wait a moment' using errcode = 'PT429'; end if;
  if t.id is null then
    insert into aotd.trades (a_id, b_id) values (v_c.id, v_t.id) returning * into t;
  else
    if t.status = 'asked' then perform aotd.tell(t.b_id, jsonb_build_object('k', 'trade', 'id', t.id)); end if;      -- whoever was asked before need not answer any more
    update aotd.trades set id = default, b_id = v_t.id, status = 'asked', why = null, note = null, rev = 0, a_items = '[]', b_items = '[]', a_gold = 0, b_gold = 0,
      a_ok = false, b_ok = false, a_seen = clock_timestamp(), b_seen = clock_timestamp(), asked_at = clock_timestamp(), opened_at = null, ended_at = null
     where id = t.id returning * into t;
  end if;
  perform aotd.tell(v_t.id, jsonb_build_object('k', 'trade', 'id', t.id));
  return aotd.trade_json(t, v_c.id);
end;
$$;

-- Your whole side of the table: p_items [{ id, qty }]. Sent again unchanged it changes nothing.
create or replace function aotd.trade_set(p_character uuid, p_trade bigint, p_items jsonb, p_gold bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  t aotd.trades := aotd.trade_mine(p_character, p_trade); v_why text; v_o jsonb; v_i aotd.items; v_qty int; v_new jsonb := '[]'; v_a boolean; v_gold bigint := coalesce(p_gold, 0);
begin
  if t.status <> 'open' then return aotd.trade_json(t, p_character); end if;
  v_why := aotd.trade_why(t);
  if v_why is not null then return aotd.trade_json(aotd.trade_off(t.id, v_why), p_character); end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'items must be a list' using errcode = 'PT400'; end if;
  if jsonb_array_length(p_items) > 12 then raise exception 'twelve things at a time' using errcode = 'PT400'; end if;
  if v_gold < 0 then raise exception 'gold cannot be less than nothing' using errcode = 'PT400'; end if;
  if v_gold > (select gold from aotd.characters where id = p_character) then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  for v_o in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_o) is distinct from 'object' or coalesce(v_o ->> 'id', '') !~ '^[0-9]{1,18}$' or coalesce(v_o ->> 'qty', '') !~ '^[0-9]{1,4}$' then
      raise exception 'an offer names items and how many' using errcode = 'PT400';
    end if;
    v_qty := (v_o ->> 'qty')::int;
    select * into v_i from aotd.items where id = (v_o ->> 'id')::bigint and owner_id = p_character and container = 'bag';
    if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
    if v_qty < 1 or v_qty > v_i.qty then raise exception 'you have % of %', v_i.qty, v_i.name using errcode = 'PT409'; end if;
    if exists (select from jsonb_array_elements(v_new) x where (x ->> 'id')::bigint = v_i.id) then raise exception 'the same item twice' using errcode = 'PT400'; end if;
    v_new := v_new || jsonb_build_array(jsonb_build_object('id', v_i.id, 'qty', v_qty, 'was', aotd.trade_mark(v_i)));
  end loop;
  v_a := t.a_id = p_character;
  if (v_new = case when v_a then t.a_items else t.b_items end and v_gold = case when v_a then t.a_gold else t.b_gold end) then return aotd.trade_json(t, p_character); end if;
  update aotd.trades set rev = rev + 1, a_ok = false, b_ok = false, note = null,
    a_items = case when v_a then v_new else a_items end, a_gold = case when v_a then v_gold else a_gold end,
    b_items = case when v_a then b_items else v_new end, b_gold = case when v_a then b_gold else v_gold end
   where id = t.id returning * into t;
  perform aotd.trade_tell(t);
  return aotd.trade_json(t, p_character);
end;
$$;

-- Both have accepted: look at everything again and swap it. Returns what is wrong instead, having moved nothing.
-- Only trade_ok calls this, with both characters and the trade locked.
create or replace function aotd.trade_swap(t aotd.trades) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_a aotd.characters; v_b aotd.characters; v_giver aotd.characters; v_taker aotd.characters;
  v_o jsonb; v_i aotd.items; v_side int; v_list jsonb; v_free int[]; v_n int; v_qty int; v_plan jsonb := '[]';
begin
  select * into v_a from aotd.characters where id = t.a_id;
  select * into v_b from aotd.characters where id = t.b_id;
  if v_a.gold < t.a_gold then return v_a.name || ' no longer has that much gold.'; end if;
  if v_b.gold < t.b_gold then return v_b.name || ' no longer has that much gold.'; end if;
  if v_a.gold - t.a_gold + t.b_gold > 1000000000000 or v_b.gold - t.b_gold + t.a_gold > 1000000000000 then return 'Nobody can carry that much gold.'; end if;
  perform 1 from aotd.items where id in (select (x ->> 'id')::bigint from jsonb_array_elements(t.a_items || t.b_items) x) order by id for update;

  for v_side in 1..2 loop      -- 1: from a to b
    if v_side = 1 then v_giver := v_a; v_taker := v_b; v_list := t.a_items; else v_giver := v_b; v_taker := v_a; v_list := t.b_items; end if;
    -- the taker's empty slots, and the ones their own whole stacks leave
    select coalesce(array_agg(g order by g), '{}') into v_free from generate_series(0, aotd.bag_slots(v_taker.id) - 1) g
     where not exists (select 1 from aotd.items i where i.owner_id = v_taker.id and i.container = 'bag' and i.slot = g
       and not exists (select 1 from jsonb_array_elements(case when v_side = 1 then t.b_items else t.a_items end) x where (x ->> 'id')::bigint = i.id and (x ->> 'qty')::int = i.qty));
    v_n := jsonb_array_length(v_list);
    if v_n > cardinality(v_free) then return format('%s has no room in the bag: %s free slot%s for %s.', v_taker.name, cardinality(v_free), case when cardinality(v_free) = 1 then '' else 's' end, v_n); end if;
    v_n := 0;
    for v_o in select value from jsonb_array_elements(v_list) loop
      v_n := v_n + 1; v_qty := (v_o ->> 'qty')::int;
      select * into v_i from aotd.items where id = (v_o ->> 'id')::bigint and owner_id = v_giver.id and container = 'bag';
      if v_i.id is null or v_i.qty < v_qty or aotd.trade_mark(v_i) <> v_o -> 'was' then return format('%s no longer has %s.', v_giver.name, v_o -> 'was' ->> 'name'); end if;
      v_plan := v_plan || jsonb_build_array(jsonb_build_object('id', v_i.id, 'qty', v_qty, 'all', v_qty = v_i.qty, 'to', v_taker.id, 'slot', v_free[v_n]));
    end loop;
  end loop;

  -- nothing below can be refused any more. Slots are checked at the end of the transaction, so crossing pieces do not collide.
  perform set_config('aotd.mycology', 'on', true);          -- a split stack of mushrooms is not a new mushroom (mushroom_guard)
  for v_o in select value from jsonb_array_elements(v_plan) order by (value ->> 'id')::bigint loop
    v_qty := (v_o ->> 'qty')::int;
    if (v_o ->> 'all')::boolean then
      update aotd.items set owner_id = (v_o ->> 'to')::uuid, slot = (v_o ->> 'slot')::smallint where id = (v_o ->> 'id')::bigint;
    else
      update aotd.items set qty = qty - v_qty where id = (v_o ->> 'id')::bigint returning * into v_i;
      insert into aotd.items (kind, def_id, base, name, ilvl, rarity, qty, stats, profile, quality, crafter, potency, display, owner_id, container, slot, looted_by)
      values (v_i.kind, v_i.def_id, v_i.base, v_i.name, v_i.ilvl, v_i.rarity, v_qty, v_i.stats, v_i.profile, v_i.quality, v_i.crafter, v_i.potency, v_i.display,
              (v_o ->> 'to')::uuid, 'bag', (v_o ->> 'slot')::smallint, v_i.looted_by);
    end if;
  end loop;
  perform set_config('aotd.mycology', '', true);
  if t.a_gold <> t.b_gold then
    update aotd.characters set gold = gold - t.a_gold + t.b_gold where id = t.a_id;
    update aotd.characters set gold = gold - t.b_gold + t.a_gold where id = t.b_id;
  end if;
  return null;
end;
$$;

-- Accept what is on the table at p_rev, or (p_yes false) take that back.
create or replace function aotd.trade_ok(p_character uuid, p_trade bigint, p_rev int, p_yes boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t aotd.trades := aotd.trade_mine(p_character, p_trade); v_why text; v_wrong text;
begin
  if t.status <> 'open' then return aotd.trade_json(t, p_character); end if;      -- done already: a second click, or a lost answer
  v_why := aotd.trade_why(t);
  if v_why is not null then return aotd.trade_json(aotd.trade_off(t.id, v_why), p_character); end if;
  if coalesce(p_yes, true) then
    if p_rev is distinct from t.rev then raise exception 'the offer has changed: look at it again' using errcode = 'PT409'; end if;
    if t.a_items = '[]' and t.b_items = '[]' and t.a_gold = 0 and t.b_gold = 0 then raise exception 'there is nothing on the table yet' using errcode = 'PT400'; end if;
  end if;
  update aotd.trades set a_ok = case when a_id = p_character then coalesce(p_yes, true) else a_ok end,
                         b_ok = case when b_id = p_character then coalesce(p_yes, true) else b_ok end
   where id = t.id returning * into t;
  if t.a_ok and t.b_ok then
    v_wrong := aotd.trade_swap(t);
    if v_wrong is null then update aotd.trades set status = 'done', note = null, ended_at = clock_timestamp() where id = t.id returning * into t;
    else update aotd.trades set a_ok = false, b_ok = false, rev = rev + 1, note = v_wrong where id = t.id returning * into t; end if;
  end if;
  perform aotd.trade_tell(t);
  return aotd.trade_json(t, p_character);
end;
$$;

create or replace function aotd.trade_cancel(p_character uuid, p_trade bigint, p_why text default 'closed') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t aotd.trades := aotd.trade_mine(p_character, p_trade);
begin
  if t.status not in ('asked', 'open') then return aotd.trade_json(t, p_character); end if;
  return aotd.trade_json(aotd.trade_off(t.id, case when p_why in ('closed', 'away', 'died', 'fight', 'zone', 'far') then p_why else 'closed' end), p_character);
end;
$$;

-- How things stand: the trade you are in (or p_trade, over or not), and who is asking you.
create or replace function aotd.trade_state(p_character uuid, p_trade bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); t aotd.trades; v_id bigint; v_why text;
begin
  select id into v_id from aotd.trades where v_c.id in (a_id, b_id) and (id = p_trade or status = 'open')
   order by (id is not distinct from p_trade) desc, id desc limit 1;
  if v_id is not null then
    t := aotd.trade_mine(v_c.id, v_id);
    if t.status = 'open' then
      v_why := aotd.trade_why(t);
      if v_why is not null then t := aotd.trade_off(t.id, v_why); end if;
    elsif t.status = 'asked' and t.asked_at < clock_timestamp() - interval '60 seconds' then t := aotd.trade_off(t.id, 'late');
    end if;
  end if;
  return jsonb_build_object('trade', case when t.id is not null then aotd.trade_json(t, v_c.id) end,
    'asks', (select coalesce(jsonb_agg(aotd.trade_json(k, v_c.id) order by k.id), '[]'::jsonb) from aotd.trades k
              where k.b_id = v_c.id and k.status = 'asked' and k.asked_at > clock_timestamp() - interval '60 seconds'));
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Player with agent. Every number here is also in js/agent-trade.js (AGENT).
--   sells  three things a day: a stack of goods, a stack of materials of your tier, a piece of gear of your class near your
--          level (a town merchant's own piece). At 125% of fair (gear 130%), each once a day to each character.
--   buys   anything from the bag but Trade Order crates and unidentified mushrooms: 30% of fair, 45% for the one kind of
--          thing it is after that day. Nothing in the game can be bought below fair, so nothing can be bought to sell here.
--   limits a character makes 10 deals with agents a day and takes at most 50 + 25 x level gold from all of them together; one
--          agent's purse for one character is (20 + 8 x level) x 0.6 to 1.4 a day. Days are UTC.
-- The server does not know where an agent stands (that is each client's own reckoning), only that there is one of that number
-- on this server now. The terms are such that it does not matter.
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.agent_hash(p_text text) returns bigint
language plpgsql immutable security definer set search_path = '' as $$
declare h bigint := 7; k int;
begin
  for k in 1..char_length(p_text) loop h := (h * 131 + ascii(substr(p_text, k, 1))) % 2147483647; end loop;
  for k in 1..3 loop h := (h * 48271 + 11) % 2147483647; end loop;
  return h;
end;
$$;

-- What agent p_agent has for this character on that day: [{ key, price, item }], item as item_json gives one.
create or replace function aotd.agent_stock(c aotd.characters, p_agent int, p_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_seed text := c.server_id || '|' || p_agent || '|' || to_char(p_day, 'YYYY-MM-DD') || '|';
  v_out jsonb := '[]'; d aotd.item_defs; v_n int; v_qty int; v_fair bigint; g jsonb;
begin
  select count(*) into v_n from aotd.item_defs where kind = 'goods' and fair between 5 and 45;
  select * into d from aotd.item_defs where kind = 'goods' and fair between 5 and 45 order by id collate "C" offset aotd.agent_hash(v_seed || 'goods') % v_n limit 1;
  v_qty := 2 + aotd.agent_hash(v_seed || 'goods qty') % 4;
  v_out := v_out || jsonb_build_array(jsonb_build_object('key', 'goods:' || d.id || ':' || v_qty, 'price', (d.fair * v_qty * 125 + 99) / 100,
    'item', jsonb_build_object('kind', d.kind, 'def', d.id, 'name', d.name, 'level', 1, 'rarity', 'common', 'qty', v_qty, 'stats', '{}'::jsonb, 'fair', d.fair * v_qty)));

  select count(*) into v_n from aotd.item_defs where kind = 'material' and tier = aotd.tier_of(c.level) and source in ('herbalism', 'mining', 'skinning', 'lumberjacking') and use in ('herb', 'ore', 'hide', 'wood', 'gem');
  select * into d from aotd.item_defs where kind = 'material' and tier = aotd.tier_of(c.level) and source in ('herbalism', 'mining', 'skinning', 'lumberjacking') and use in ('herb', 'ore', 'hide', 'wood', 'gem')
   order by id collate "C" offset aotd.agent_hash(v_seed || 'mats') % v_n limit 1;
  v_qty := 3 + aotd.agent_hash(v_seed || 'mats qty') % 6;
  v_out := v_out || jsonb_build_array(jsonb_build_object('key', 'mats:' || d.id || ':' || v_qty, 'price', (d.fair * v_qty * 125 + 99) / 100,
    'item', jsonb_build_object('kind', d.kind, 'def', d.id, 'name', d.name, 'level', 1, 'rarity', 'common', 'qty', v_qty, 'stats', '{}'::jsonb, 'fair', d.fair * v_qty)));

  select count(*) into v_n from aotd.market_goods m where m.item ->> 'type' = 'gear' and m.item ->> 'profile' = c.class and (m.item ->> 'level')::int between c.level - 4 and c.level;
  if v_n > 0 then
    select m.item into g from aotd.market_goods m where m.item ->> 'type' = 'gear' and m.item ->> 'profile' = c.class and (m.item ->> 'level')::int between c.level - 4 and c.level
     order by (m.rank || '|' || m.trade || '|' || m.sku) collate "C" offset aotd.agent_hash(v_seed || 'gear') % v_n limit 1;
    v_fair := aotd.fair_value('gear', null, g ->> 'base', (g ->> 'level')::int, g ->> 'rarity', null, 1, g -> 'stats');
    v_out := v_out || jsonb_build_array(jsonb_build_object('key', 'gear:' || (g ->> 'base') || ':' || (g ->> 'level') || ':' || (g ->> 'name'), 'price', (v_fair * 130 + 99) / 100,
      'item', jsonb_build_object('kind', 'gear', 'base', g ->> 'base', 'name', g ->> 'name', 'level', (g ->> 'level')::int, 'rarity', g ->> 'rarity', 'qty', 1, 'stats', g -> 'stats', 'profile', g ->> 'profile', 'fair', v_fair)));
  end if;
  return v_out;
end;
$$;

-- Everything an agent would tell this character today.
create or replace function aotd.agent_terms(c aotd.characters, p_agent int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_day date := (now() at time zone 'utc')::date; v_seed text; v_purse bigint; v_spent bigint; v_all bigint; v_n int; v_had jsonb;
begin
  v_seed := c.server_id || '|' || p_agent || '|' || to_char(v_day, 'YYYY-MM-DD') || '|';
  v_purse := (20 + 8 * c.level) * (60 + aotd.agent_hash(v_seed || 'purse') % 81) / 100;
  select coalesce(sum(gold_out) filter (where agent = p_agent), 0), coalesce(sum(gold_out), 0), count(*) into v_spent, v_all, v_n
    from aotd.agent_deals where character_id = c.id and day = v_day;
  select coalesce(jsonb_agg(k.value), '[]'::jsonb) into v_had from aotd.agent_deals x, jsonb_array_elements(x.got) k where x.character_id = c.id and x.day = v_day and x.agent = p_agent;
  return jsonb_build_object('agent', p_agent, 'day', v_day, 'after', (array['gear', 'goods', 'material', 'consumable'])[1 + aotd.agent_hash(v_seed || 'after') % 4],
    'purse', greatest(0, v_purse - v_spent), 'gold_left', greatest(0, 50 + 25 * c.level - v_all), 'deals_left', greatest(0, 10 - v_n),
    'stock', (select coalesce(jsonb_agg(s.value || jsonb_build_object('sold', v_had ? (s.value ->> 'key'))), '[]'::jsonb) from jsonb_array_elements(aotd.agent_stock(c, p_agent, v_day)) s));
end;
$$;

-- The caller, seated, outside and not in a fight, on a server where that agent is about.
create or replace function aotd.agent_customer(p_character uuid, p_agent int) returns aotd.characters
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true); v_at record;
begin
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  if p_agent is null or p_agent not between 0 and 127 or not exists (select 1 from aotd.servers s where s.id = v_c.server_id and s.agents)
     or p_agent >= 128 - aotd.population(v_c.server_id) then raise exception 'nobody like that is here any more' using errcode = 'PT404'; end if;
  if aotd.horse_fighting(v_c.id) then raise exception 'not in the middle of a fight' using errcode = 'PT409'; end if;
  select * into v_at from aotd.horse_where(v_c);
  if not aotd.trade_outside(v_at.zone) then raise exception 'you have to be out in the open to trade' using errcode = 'PT409'; end if;
  return v_c;
end;
$$;

create or replace function aotd.agent_trade(p_character uuid, p_agent int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  return aotd.agent_terms(aotd.agent_customer(p_character, p_agent), p_agent);
end;
$$;

-- What the agent says to an offer: p_items [{ id, qty }] and p_gold from you, p_want the keys of what you want of its stock.
-- { ok, code, n, name, pay }: pay is the gold it puts in, n the number the code is about.
-- With p_key it is a deal and not a question: done if the agent still says yes and still pays p_pay, and done once for each key.
create or replace function aotd.agent_deal(p_character uuid, p_agent int, p_items jsonb, p_gold bigint, p_want jsonb, p_key text default null, p_pay bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters; v_terms jsonb; v_o jsonb; v_s jsonb; v_i aotd.items; v_def aotd.item_defs; v_qty int; v_worth bigint := 0; v_cost bigint := 0; v_need bigint; v_pay bigint;
  v_gave jsonb := '[]'; v_got jsonb := '[]'; v_seen bigint[] := '{}'; v_gold bigint := coalesce(p_gold, 0); v_row record; v_out jsonb;
begin
  v_c := aotd.mine(p_character, true);
  if p_key is not null then
    if p_key !~ '^[A-Za-z0-9_-]{8,60}$' then raise exception 'that deal has no name' using errcode = 'PT400'; end if;
    select answer into v_out from aotd.agent_deals where character_id = v_c.id and key = p_key;
    if v_out is not null then return v_out || jsonb_build_object('again', true); end if;
  end if;
  v_c := aotd.agent_customer(p_character, p_agent);
  v_terms := aotd.agent_terms(v_c, p_agent);
  p_items := coalesce(p_items, '[]'); p_want := coalesce(p_want, '[]');
  if jsonb_typeof(p_items) <> 'array' or jsonb_typeof(p_want) <> 'array' or jsonb_array_length(p_items) > 12 or jsonb_array_length(p_want) > 6 or v_gold < 0 then
    raise exception 'that is no offer' using errcode = 'PT400';
  end if;
  if v_gold > v_c.gold then return jsonb_build_object('ok', false, 'code', 'nogold', 'n', v_c.gold, 'pay', 0); end if;

  for v_o in select value from jsonb_array_elements(p_want) loop
    select value into v_s from jsonb_array_elements(v_terms -> 'stock') where jsonb_typeof(v_o) = 'string' and value ->> 'key' = v_o #>> '{}';
    if not found or (v_s ->> 'sold')::boolean or v_got @> jsonb_build_array(v_o) then return jsonb_build_object('ok', false, 'code', 'sold', 'n', 0, 'pay', 0); end if;
    v_got := v_got || jsonb_build_array(v_o); v_cost := v_cost + (v_s ->> 'price')::bigint;
  end loop;
  for v_o in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_o) is distinct from 'object' or coalesce(v_o ->> 'id', '') !~ '^[0-9]{1,18}$' or coalesce(v_o ->> 'qty', '') !~ '^[0-9]{1,4}$' then
      raise exception 'an offer names items and how many' using errcode = 'PT400';
    end if;
    v_qty := (v_o ->> 'qty')::int;
    select * into v_i from aotd.items where id = (v_o ->> 'id')::bigint and owner_id = v_c.id and container = 'bag' for update;
    if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
    if v_qty < 1 or v_qty > v_i.qty then raise exception 'you have % of %', v_i.qty, v_i.name using errcode = 'PT409'; end if;
    if v_i.id = any (v_seen) then raise exception 'the same item twice' using errcode = 'PT400'; end if;
    v_seen := v_seen || v_i.id;
    select * into v_def from aotd.item_defs where id = v_i.def_id;
    if v_i.kind = 'material' and (v_def.use = 'trade' or v_def.source = 'forage') then return jsonb_build_object('ok', false, 'code', 'junk', 'n', 0, 'name', v_i.name, 'pay', 0); end if;
    v_worth := v_worth + aotd.fair_value(v_i.kind, v_i.def_id, v_i.base, v_i.ilvl, v_i.rarity, v_i.quality, v_qty, v_i.stats) * case when v_terms ->> 'after' = v_i.kind then 45 else 30 end;
    v_gave := v_gave || jsonb_build_array(jsonb_build_object('id', v_i.id, 'qty', v_qty, 'all', v_qty = v_i.qty, 'was', aotd.trade_mark(v_i)));
  end loop;
  v_worth := v_worth / 100;

  v_need := greatest(0, v_cost - v_worth); v_pay := greatest(0, v_worth - v_cost);
  v_out := case
    when v_gave = '[]' and v_got = '[]' and v_gold = 0 then jsonb_build_object('code', 'empty', 'n', 0)
    when v_got = '[]' and v_gold > 0 then jsonb_build_object('code', 'gift', 'n', 0)
    when (v_terms ->> 'deals_left')::int < 1 then jsonb_build_object('code', 'deals', 'n', 0)
    when v_got = '[]' and v_pay = 0 then jsonb_build_object('code', 'worthless', 'n', 0)
    when v_gold < v_need then jsonb_build_object('code', 'short', 'n', v_need)
    when v_gold > v_need then jsonb_build_object('code', 'over', 'n', v_need)
    when v_pay > (v_terms ->> 'gold_left')::bigint then jsonb_build_object('code', 'day', 'n', (v_terms ->> 'gold_left')::bigint)
    when v_pay > (v_terms ->> 'purse')::bigint then jsonb_build_object('code', 'purse', 'n', (v_terms ->> 'purse')::bigint)
    else jsonb_build_object('ok', true, 'code', 'yes', 'n', v_pay) end;
  v_out := jsonb_build_object('ok', false) || v_out || jsonb_build_object('pay', case when v_out ->> 'code' = 'yes' then v_pay else 0 end);
  if p_key is null or not (v_out ->> 'ok')::boolean then return v_out; end if;
  if p_pay is distinct from v_pay then return v_out || jsonb_build_object('ok', false, 'code', 'changed'); end if;

  for v_row in select (value ->> 'id')::bigint as id, (value ->> 'qty')::int as qty, (value ->> 'all')::boolean as whole from jsonb_array_elements(v_gave) order by 1 loop
    if v_row.whole then perform aotd.destroy_item(v_c.id, v_row.id);
    else update aotd.items set qty = qty - v_row.qty where id = v_row.id; end if;
  end loop;
  for v_s in select s.value from jsonb_array_elements(v_terms -> 'stock') s where v_got ? (s.value ->> 'key') loop
    v_o := v_s -> 'item';
    if v_o ->> 'kind' = 'gear' then perform aotd.give_gear(v_c.id, v_o ->> 'base', v_o ->> 'name', (v_o ->> 'level')::int, v_o ->> 'rarity', v_o ->> 'profile', v_o -> 'stats');
    else perform aotd.give_stack(v_c.id, v_o ->> 'def', (v_o ->> 'qty')::int); end if;
  end loop;
  update aotd.characters set gold = least(gold - v_gold + v_pay, 1000000000000) where id = v_c.id returning * into v_c;
  v_out := v_out || jsonb_build_object('done', true, 'gold', v_c.gold, 'paid', v_gold,
    'got', (select coalesce(jsonb_agg(s.value -> 'item'), '[]'::jsonb) from jsonb_array_elements(v_terms -> 'stock') s where v_got ? (s.value ->> 'key')));
  insert into aotd.agent_deals (character_id, server_id, agent, day, key, gold_in, gold_out, gave, got, answer)
  values (v_c.id, v_c.server_id, p_agent, (v_terms ->> 'day')::date, p_key, v_gold, v_pay, v_gave, v_got, v_out);
  return v_out;
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Grants: the helpers stay the server's own; players get exactly the calls the game makes.
-- ---------------------------------------------------------------------------------------------------
revoke all on function
  aotd.trade_mark(aotd.items), aotd.trade_side(uuid, jsonb, bigint, boolean, boolean), aotd.trade_json(aotd.trades, uuid), aotd.trade_outside(text),
  aotd.trade_why(aotd.trades), aotd.trade_tell(aotd.trades), aotd.trade_off(bigint, text), aotd.trade_mine(uuid, bigint), aotd.trade_busy(uuid), aotd.trade_swap(aotd.trades),
  aotd.trade_ask(uuid, uuid), aotd.trade_answer(uuid, bigint, boolean), aotd.trade_set(uuid, bigint, jsonb, bigint), aotd.trade_ok(uuid, bigint, int, boolean),
  aotd.trade_cancel(uuid, bigint, text), aotd.trade_state(uuid, bigint),
  aotd.agent_hash(text), aotd.agent_stock(aotd.characters, int, date), aotd.agent_terms(aotd.characters, int), aotd.agent_customer(uuid, int),
  aotd.agent_trade(uuid, int), aotd.agent_deal(uuid, int, jsonb, bigint, jsonb, text, bigint)
from public, anon, authenticated;
grant execute on function
  aotd.trade_ask(uuid, uuid), aotd.trade_answer(uuid, bigint, boolean), aotd.trade_set(uuid, bigint, jsonb, bigint), aotd.trade_ok(uuid, bigint, int, boolean),
  aotd.trade_cancel(uuid, bigint, text), aotd.trade_state(uuid, bigint), aotd.agent_trade(uuid, int), aotd.agent_deal(uuid, int, jsonb, bigint, jsonb, text, bigint)
to authenticated, service_role;
