-- The Lincoln Test, second form: one ballot per visitor, with the busts they rated in the order they
-- ranked them, and the matches of their knockout.
-- The one-against-one votes of the first form (lincoln.votes) stay and still count.
create table lincoln.ballots (
  voter       text primary key check (char_length(voter) = 32),
  addr        text not null check (char_length(addr) = 32),
  picks       jsonb not null check (jsonb_typeof(picks) = 'array' and jsonb_array_length(picks) <= 200),
  duels       jsonb not null check (jsonb_typeof(duels) = 'array' and jsonb_array_length(duels) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index ballots_addr on lincoln.ballots (addr);
alter table lincoln.ballots enable row level security;
revoke all on lincoln.ballots from public, anon, authenticated;

-- picks is [[id, stars, placed], ...], best first; stars 5 to 0 are the tiers S, A, B, C, D and the last one. Busts with the same stars count as compared only if the visitor
-- put one of them in its place by hand. A ballot of k busts gives each pair 2/k of a vote, so one long ballot
-- weighs about two votes per bust and cannot drown the rest. duels is [[winner, loser], ...], one vote each: a
-- knockout is also about two per bust. Its winner goes on top of picks, so a ballot with fewer than three picks says
-- who came first but not how many stars busts deserve.
create function lincoln.totals() returns jsonb language sql stable set search_path = '' as $$
  with p as (
    select b.voter, x.n, x.v ->> 0 as id, (x.v ->> 1)::int as stars, (x.v ->> 2)::boolean as placed, jsonb_array_length(b.picks) as k
      from lincoln.ballots b cross join lateral jsonb_array_elements(b.picks) with ordinality x(v, n)
  ), won as (
    select h.id as win, l.id as lose, sum(2.0 / h.k) as n
      from p h join p l on l.voter = h.voter and l.n > h.n and (h.stars > l.stars or h.placed or l.placed)
     group by 1, 2
    union all
    select x.v ->> 0, x.v ->> 1, count(*) from lincoln.ballots b cross join lateral jsonb_array_elements(b.duels) x(v) group by 1, 2
    union all
    select case when lo_won then lo else hi end, case when lo_won then hi else lo end, count(*) from lincoln.votes group by 1, 2
  ), pairs as (
    select least(win, lose) as lo, greatest(win, lose) as hi,
           round(coalesce(sum(n) filter (where win < lose), 0), 3) as w, round(coalesce(sum(n) filter (where win > lose), 0), 3) as l
      from won group by 1, 2
  ), busts as (
    select id, count(*) filter (where k > 2) as ballots, coalesce(sum(stars) filter (where k > 2), 0) as stars, count(*) filter (where n = 1) as firsts from p group by id
  )
  select jsonb_build_object(
    'ballots', (select count(*) from lincoln.ballots),
    'pairs', (select coalesce(jsonb_agg(jsonb_build_array(lo, hi, w, l) order by lo, hi), '[]'::jsonb) from pairs),
    'busts', (select coalesce(jsonb_object_agg(id, jsonb_build_array(ballots, stars, firsts)), '{}'::jsonb) from busts))
$$;

create function lincoln.ballot(a jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare v_n int;
begin
  perform pg_advisory_xact_lock(hashtextextended('lincoln:' || (a ->> 'addr'), 0));
  update lincoln.ballots set picks = a -> 'picks', duels = a -> 'duels', updated_at = now() where voter = a ->> 'voter';
  if found then return jsonb_build_object('counted', true); end if;
  -- addr changes every day, so this is a limit per address per day.
  select count(*) into v_n from lincoln.ballots where addr = a ->> 'addr';
  if v_n >= 5 then return jsonb_build_object('status', 429, 'error', 'enough ballots from this address for one day'); end if;
  insert into lincoln.ballots (voter, addr, picks, duels) values (a ->> 'voter', a ->> 'addr', a -> 'picks', a -> 'duels');
  return jsonb_build_object('counted', true);
end $$;

create function public.slop_lincoln_ballots(op text, a jsonb default '{}'::jsonb) returns jsonb
language sql security definer set search_path = '' as $$
  select case op when 'totals' then lincoln.totals() when 'ballot' then lincoln.ballot(a)
    else jsonb_build_object('status', 400, 'error', 'unknown request') end
$$;
revoke all on function lincoln.totals(), lincoln.ballot(jsonb), public.slop_lincoln_ballots(text, jsonb) from public, anon, authenticated;
grant execute on function public.slop_lincoln_ballots(text, jsonb) to service_role;
