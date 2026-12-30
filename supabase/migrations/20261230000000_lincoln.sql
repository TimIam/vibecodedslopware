-- The Lincoln Test (lincoln-test/, api/lincoln.js): blind votes between two marble Lincolns.
--
-- Own schema, not exposed through the REST API; RLS on with no policies. The only way in is
-- public.slop_lincoln(op, a), which only service_role may execute. api/lincoln.js hands out signed pairings
-- and passes in keyed hashes: no address and no browser id is ever stored in the clear.
--
-- forageAIv2 applies migrations one at a time: apply this file on its own (never `supabase db push`).

create schema if not exists lincoln;
revoke all on schema lincoln from public, anon, authenticated;
grant usage on schema lincoln to service_role;

-- One row per vote. lo < hi are the two entries (folder names in lincoln-test/busts/); lo_won says which was picked.
create table lincoln.votes (
  nonce       text primary key check (char_length(nonce) between 16 and 64),   -- a pairing can be spent once
  voter       text not null check (char_length(voter) = 32),                    -- keyed hash of the browser's random id
  addr        text not null check (char_length(addr) = 32),                     -- keyed hash of address + day
  lo          text not null check (lo ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  hi          text not null check (hi ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  lo_won      boolean not null,
  created_at  timestamptz not null default now(),
  check (lo < hi),
  unique (voter, lo, hi)
);
create index votes_addr on lincoln.votes (addr);
create index votes_pair on lincoln.votes (lo, hi);
alter table lincoln.votes enable row level security;
revoke all on lincoln.votes from public, anon, authenticated;

create function lincoln.pairs() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_array(lo, hi, w, l) order by lo, hi), '[]'::jsonb)
    from (select lo, hi, count(*) filter (where lo_won) w, count(*) filter (where not lo_won) l
            from lincoln.votes group by lo, hi) p
$$;

create function lincoln.api(op text, a jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare v_n int;
begin
  case op
  when 'pairs' then
    return jsonb_build_object('pairs', lincoln.pairs());

  -- Everything needed to choose this visitor's next pairing.
  when 'next' then
    return jsonb_build_object('pairs', lincoln.pairs(), 'seen', (
      select coalesce(jsonb_agg(jsonb_build_array(lo, hi)), '[]'::jsonb) from lincoln.votes where voter = a ->> 'voter'));

  when 'vote' then
    perform pg_advisory_xact_lock(hashtextextended('lincoln:' || (a ->> 'addr'), 0));
    select count(*) into v_n from lincoln.votes where addr = a ->> 'addr';
    if v_n >= 400 then return jsonb_build_object('status', 429, 'error', 'that is a lot of Lincolns for one day; come back tomorrow'); end if;
    -- A household may disagree about a pair; one address may not settle it.
    select count(*) into v_n from lincoln.votes where addr = a ->> 'addr' and lo = a ->> 'lo' and hi = a ->> 'hi';
    if v_n >= 4 then return jsonb_build_object('counted', false); end if;
    insert into lincoln.votes (nonce, voter, addr, lo, hi, lo_won)
    values (a ->> 'nonce', a ->> 'voter', a ->> 'addr', a ->> 'lo', a ->> 'hi', (a ->> 'lo_won')::boolean)
    on conflict do nothing;
    get diagnostics v_n = row_count;
    return jsonb_build_object('counted', v_n = 1);

  else
    return jsonb_build_object('status', 400, 'error', 'unknown request');
  end case;
end $$;

create function public.slop_lincoln(op text, a jsonb default '{}'::jsonb) returns jsonb
language sql security definer set search_path = '' as $$ select lincoln.api(op, a) $$;
revoke all on function lincoln.pairs(), lincoln.api(text, jsonb), public.slop_lincoln(text, jsonb) from public, anon, authenticated;
grant execute on function public.slop_lincoln(text, jsonb) to service_role;
