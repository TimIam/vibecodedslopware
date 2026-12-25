-- Nun of Your Business (dreidel/): gelt wallets, the daily 1,000, buy-ins and the shop.
-- Browsers hold a secret player id (pid) and only ever call these functions; the table itself is
-- closed to them (RLS on, no policies). Games are run by one browser at each table, so a cash-out is
-- trusted up to ten times what that player bought in with since their last cash-out.

create table if not exists public.dreidel_players (
  pid uuid primary key,
  pub uuid not null default gen_random_uuid() unique,
  name text not null,
  gelt bigint not null default 0 check (gelt >= 0),
  stake bigint not null default 0 check (stake >= 0),
  last_bonus date,
  last_handout timestamptz,
  owned text[] not null default array['dreidel:maple', 'menorah:clay', 'table:pine'],
  equip jsonb not null default '{"dreidel":"maple","menorah":"clay","table":"pine"}',
  won bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.dreidel_players enable row level security;
revoke all on public.dreidel_players from anon, authenticated;

create or replace function public.dreidel_clean_name(p text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(left(btrim(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9 .!?''-]', '', 'g')), 16), ''), 'Guest')
$$;

-- Prices live here and in dreidel/js/catalog.js; keep them the same.
create or replace function public.dreidel_price(p_item text) returns bigint
language sql immutable set search_path = '' as $$
  select case p_item
    when 'dreidel:maple' then 0 when 'dreidel:painted' then 400 when 'dreidel:olive' then 1200
    when 'dreidel:ceramic' then 2500 when 'dreidel:brass' then 5000 when 'dreidel:silver' then 10000
    when 'dreidel:glass' then 20000 when 'dreidel:lapis' then 40000 when 'dreidel:gold' then 80000
    when 'dreidel:lights' then 150000
    when 'menorah:clay' then 0 when 'menorah:tin' then 800 when 'menorah:brass' then 3000
    when 'menorah:silver' then 9000 when 'menorah:crystal' then 25000 when 'menorah:gold' then 60000
    when 'menorah:grand' then 150000
    when 'table:pine' then 0 when 'table:linen' then 600 when 'table:walnut' then 2000
    when 'table:velvet' then 7000 when 'table:marble' then 20000
    else null end
$$;

create or replace function public.dreidel_json(r public.dreidel_players, p_bonus boolean default false) returns json
language sql stable set search_path = '' as $$
  select json_build_object('pub', r.pub, 'name', r.name, 'gelt', r.gelt, 'stake', r.stake, 'bonus', p_bonus,
    'owned', r.owned, 'equip', r.equip, 'won', r.won,
    'next_bonus', ((now() at time zone 'utc')::date + 1)::timestamp at time zone 'utc',
    'handout_ok', (r.gelt + r.stake < 100 and (r.last_handout is null or r.last_handout < now() - interval '30 minutes')))
$$;

-- Sign in: creates the player, renames them, and pays the day's 1,000 gelt once per UTC day.
create or replace function public.dreidel_me(p_pid uuid, p_name text) returns json
language plpgsql security definer set search_path = '' as $$
declare r public.dreidel_players; today date := (now() at time zone 'utc')::date; b boolean := false;
begin
  insert into public.dreidel_players (pid, name) values (p_pid, public.dreidel_clean_name(p_name))
  on conflict (pid) do update set name = excluded.name, updated_at = now()
  returning * into r;
  if r.last_bonus is null or r.last_bonus < today then
    update public.dreidel_players set gelt = gelt + 1000, last_bonus = today where pid = p_pid returning * into r;
    b := true;
  end if;
  return public.dreidel_json(r, b);
end $$;

create or replace function public.dreidel_buyin(p_pid uuid, p_amount bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare r public.dreidel_players;
begin
  if p_amount is null or p_amount < 1 or p_amount > 1000000 then raise exception 'bad amount'; end if;
  update public.dreidel_players set gelt = gelt - p_amount, stake = stake + p_amount, updated_at = now()
  where pid = p_pid and gelt >= p_amount returning * into r;
  if not found then raise exception 'not enough gelt'; end if;
  return public.dreidel_json(r);
end $$;

create or replace function public.dreidel_cashout(p_pid uuid, p_amount bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare r public.dreidel_players; amt bigint;
begin
  select * into r from public.dreidel_players where pid = p_pid for update;
  if not found then raise exception 'no such player'; end if;
  amt := least(greatest(coalesce(p_amount, 0), 0), r.stake * 10);
  update public.dreidel_players set gelt = gelt + amt, won = won + greatest(amt - stake, 0), stake = 0, updated_at = now()
  where pid = p_pid returning * into r;
  return json_build_object('credited', amt, 'me', public.dreidel_json(r));
end $$;

create or replace function public.dreidel_buy(p_pid uuid, p_item text) returns json
language plpgsql security definer set search_path = '' as $$
declare r public.dreidel_players; price bigint := public.dreidel_price(p_item);
begin
  if price is null then raise exception 'no such item'; end if;
  select * into r from public.dreidel_players where pid = p_pid for update;
  if not found then raise exception 'no such player'; end if;
  if p_item = any(r.owned) then raise exception 'already owned'; end if;
  if r.gelt < price then raise exception 'not enough gelt'; end if;
  update public.dreidel_players set gelt = gelt - price, owned = array_append(owned, p_item),
    equip = jsonb_set(equip, array[split_part(p_item, ':', 1)], to_jsonb(split_part(p_item, ':', 2))), updated_at = now()
  where pid = p_pid returning * into r;
  return public.dreidel_json(r);
end $$;

create or replace function public.dreidel_equip(p_pid uuid, p_item text) returns json
language plpgsql security definer set search_path = '' as $$
declare r public.dreidel_players;
begin
  update public.dreidel_players set equip = jsonb_set(equip, array[split_part(p_item, ':', 1)], to_jsonb(split_part(p_item, ':', 2))), updated_at = now()
  where pid = p_pid and p_item = any(owned) returning * into r;
  if not found then raise exception 'not owned'; end if;
  return public.dreidel_json(r);
end $$;

-- Broke? Bubbe slips you 250 gelt, at most every half hour.
create or replace function public.dreidel_handout(p_pid uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare r public.dreidel_players;
begin
  update public.dreidel_players set gelt = gelt + 250, last_handout = now(), updated_at = now()
  where pid = p_pid and gelt + stake < 100 and (last_handout is null or last_handout < now() - interval '30 minutes')
  returning * into r;
  if not found then raise exception 'not yet'; end if;
  return public.dreidel_json(r);
end $$;

create or replace function public.dreidel_leaderboard() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(x), '[]'::json) from (
    select name, gelt, won, equip->>'dreidel' as dreidel, equip->>'menorah' as menorah, pub
    from public.dreidel_players where updated_at > now() - interval '60 days'
    order by gelt desc limit 15) x
$$;

revoke all on function public.dreidel_json(public.dreidel_players, boolean) from public, anon, authenticated;
revoke all on function public.dreidel_me(uuid, text), public.dreidel_buyin(uuid, bigint), public.dreidel_cashout(uuid, bigint),
  public.dreidel_buy(uuid, text), public.dreidel_equip(uuid, text), public.dreidel_handout(uuid), public.dreidel_leaderboard() from public;
grant execute on function public.dreidel_me(uuid, text), public.dreidel_buyin(uuid, bigint), public.dreidel_cashout(uuid, bigint),
  public.dreidel_buy(uuid, text), public.dreidel_equip(uuid, text), public.dreidel_handout(uuid), public.dreidel_leaderboard()
  to anon, authenticated;
