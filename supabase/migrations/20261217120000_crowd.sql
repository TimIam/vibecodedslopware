-- Crowd Slop: the public idea board at /crowd/ (api/crowd.js, docs/crowd-slop.md).
--
-- People sign in with Google (Supabase Auth in the shared forageAIv2 project), post ideas and upvote
-- them. A site moderator (a storefront owner or admin) approves ideas; approved ideas are picked up by
-- Tim's own Claude Code (tools/crowd/check.mjs, run by a scheduled task in the Claude desktop app),
-- which moves them to building and later shipped.
--
-- Lives in its own schema, `crowd`. The schema is NOT exposed through the REST API and every table has
-- RLS on with no policies, so the public key or a signed-in user's token can reach none of it. The only
-- way in is public.slop_crowd(op, a), which only service_role (the server's secret key) may execute.
-- api/crowd.js decides who the caller is and passes the verified user id in.
--
-- forageAIv2 applies migrations one at a time: apply this file on its own (never `supabase db push`).

create schema if not exists crowd;
revoke all on schema crowd from public;
revoke all on schema crowd from anon, authenticated;
grant usage on schema crowd to service_role;

-- Everyone who has signed in to Crowd Slop. The email is kept so a moderator can tell who to ban; it is
-- never shown on the board.
create table crowd.people (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 40),
  email        text not null default '' check (char_length(email) <= 320),
  banned       boolean not null default false,
  ban_reason   text not null default '' check (char_length(ban_reason) <= 200),
  banned_at    timestamptz,
  created_at   timestamptz not null default now(),
  seen_at      timestamptz not null default now()
);

create table crowd.ideas (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references crowd.people (user_id) on delete cascade,
  title        text not null check (char_length(title) between 3 and 80),
  body         text not null default '' check (char_length(body) <= 1000),
  status       text not null default 'open'
               check (status in ('open', 'approved', 'building', 'shipped', 'rejected', 'hidden')),
  note         text not null default '' check (char_length(note) <= 300),    -- moderator's or Claude's note
  url          text not null default '' check (url = '' or (char_length(url) <= 300 and url ~ '^https://[^\s<>"]+$')),
  created_at   timestamptz not null default now(),
  decided_at   timestamptz,          -- approved or rejected
  picked_at    timestamptz,          -- a Claude session took it
  shipped_at   timestamptz
);
create index ideas_status on crowd.ideas (status, created_at desc);

create table crowd.votes (
  idea_id      bigint not null references crowd.ideas (id) on delete cascade,
  user_id      uuid not null references crowd.people (user_id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (idea_id, user_id)
);
create index votes_user on crowd.votes (user_id);

alter table crowd.people enable row level security;
alter table crowd.ideas enable row level security;
alter table crowd.votes enable row level security;

create function crowd.err(status int, msg text) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('status', status, 'error', msg)
$$;

-- One card as the board shows it. `viewer` may be null (signed out).
create function crowd.card(i crowd.ideas, viewer uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', i.id, 'title', i.title, 'body', i.body, 'status', i.status, 'note', i.note, 'url', i.url,
    'author', p.name, 'created_at', i.created_at, 'decided_at', i.decided_at, 'picked_at', i.picked_at,
    'shipped_at', i.shipped_at,
    'votes', (select count(*) from crowd.votes v where v.idea_id = i.id),
    'mine', viewer is not null and i.user_id = viewer,
    'voted', viewer is not null and exists (select 1 from crowd.votes v where v.idea_id = i.id and v.user_id = viewer))
  from crowd.people p where p.user_id = i.user_id
$$;

create function crowd.api(op text, a jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_uid  uuid := nullif(a ->> 'user_id', '')::uuid;
  v_me   crowd.people;
  v_idea crowd.ideas;
  v_n    int;
  v_min  int := greatest(1, coalesce((a ->> 'threshold')::int, 1));
begin
  if v_uid is not null then select * into v_me from crowd.people where user_id = v_uid; end if;

  case op
  -- ---- anyone ----
  when 'board' then
    -- Rejected ideas stay up for two weeks so their authors see the answer; hidden ones never show.
    return jsonb_build_object('ideas', (select coalesce(jsonb_agg(crowd.card(i, v_uid)), '[]'::jsonb) from (
      select * from crowd.ideas i
       where i.status <> 'hidden'
         and not exists (select 1 from crowd.people p where p.user_id = i.user_id and p.banned)
         and (i.status <> 'rejected' or i.decided_at > now() - interval '14 days')
       order by i.created_at desc limit 400) i));

  -- ---- signed in (the server verified the Supabase session and passes name and email) ----
  when 'hello' then
    insert into crowd.people (user_id, name, email) values (v_uid, left(a ->> 'name', 40), left(coalesce(a ->> 'email', ''), 320))
    on conflict (user_id) do update set email = excluded.email, seen_at = now()
    returning * into v_me;
    return jsonb_build_object('name', v_me.name, 'banned', v_me.banned);

  when 'submit' then
    if v_me.user_id is null then return crowd.err(401, 'sign in required'); end if;
    if v_me.banned then return crowd.err(403, 'you can no longer post here'); end if;
    select count(*) into v_n from crowd.ideas where user_id = v_uid and created_at > now() - interval '1 day';
    if v_n >= 5 then return crowd.err(429, 'five ideas a day is plenty; come back tomorrow'); end if;
    if exists (select 1 from crowd.ideas where lower(title) = lower(a ->> 'title') and status in ('open', 'approved', 'building')) then
      return crowd.err(409, 'that idea is already on the board: vote for it instead');
    end if;
    insert into crowd.ideas (user_id, title, body) values (v_uid, a ->> 'title', coalesce(a ->> 'body', ''))
    returning * into v_idea;
    return crowd.card(v_idea, v_uid);

  when 'vote' then
    if v_me.user_id is null then return crowd.err(401, 'sign in required'); end if;
    if v_me.banned then return crowd.err(403, 'you can no longer vote here'); end if;
    select * into v_idea from crowd.ideas where id = (a ->> 'id')::bigint;
    if v_idea.id is null or v_idea.status = 'hidden' then return crowd.err(404, 'no such idea'); end if;
    if v_idea.status <> 'open' then return crowd.err(409, 'voting on that one is closed'); end if;
    if v_idea.user_id = v_uid then return crowd.err(400, 'you cannot vote for your own idea'); end if;
    if coalesce((a ->> 'up')::boolean, true) then
      insert into crowd.votes (idea_id, user_id) values (v_idea.id, v_uid) on conflict do nothing;
    else
      delete from crowd.votes where idea_id = v_idea.id and user_id = v_uid;
    end if;
    return crowd.card(v_idea, v_uid);

  -- The author may take back an idea nobody has acted on yet.
  when 'withdraw' then
    update crowd.ideas set status = 'hidden', note = 'withdrawn by the author'
     where id = (a ->> 'id')::bigint and user_id = v_uid and status = 'open' returning * into v_idea;
    if v_idea.id is null then return crowd.err(404, 'no such idea of yours that is still open'); end if;
    return jsonb_build_object('ok', true);

  -- ---- moderators (the server checked the caller is a storefront owner or admin) ----
  when 'admin_board' then
    return jsonb_build_object(
      'ideas', (select coalesce(jsonb_agg(crowd.card(i, v_uid) || jsonb_build_object(
                  'author_email', p.email, 'author_id', p.user_id, 'author_banned', p.banned)), '[]'::jsonb)
                from (select * from crowd.ideas order by created_at desc limit 600) i
                join crowd.people p on p.user_id = i.user_id),
      'banned', (select coalesce(jsonb_agg(jsonb_build_object('user_id', user_id, 'name', name, 'email', email,
                  'reason', ban_reason, 'banned_at', banned_at) order by banned_at desc), '[]'::jsonb)
                from crowd.people where banned));

  when 'admin_set' then
    if (a ->> 'status') not in ('open', 'approved', 'building', 'shipped', 'rejected', 'hidden') then
      return crowd.err(400, 'bad status');
    end if;
    update crowd.ideas set
        status = a ->> 'status',
        note = coalesce(left(a ->> 'note', 300), note),
        url = coalesce(a ->> 'url', url),
        decided_at = case when a ->> 'status' in ('approved', 'rejected') then now()
                          when a ->> 'status' = 'open' then null else decided_at end,
        picked_at = case when a ->> 'status' = 'building' then coalesce(picked_at, now())
                         when a ->> 'status' in ('open', 'approved') then null else picked_at end,
        shipped_at = case when a ->> 'status' = 'shipped' then coalesce(shipped_at, now()) else null end
     where id = (a ->> 'id')::bigint returning * into v_idea;
    if v_idea.id is null then return crowd.err(404, 'no such idea'); end if;
    return crowd.card(v_idea, v_uid);

  -- Ban by account. Their ideas disappear from the board (and come back if unbanned).
  when 'admin_ban' then
    update crowd.people set banned = coalesce((a ->> 'banned')::boolean, true),
                            ban_reason = coalesce(left(a ->> 'reason', 200), ''),
                            banned_at = case when coalesce((a ->> 'banned')::boolean, true) then now() end
     where user_id = nullif(a ->> 'target', '')::uuid returning * into v_me;
    if v_me.user_id is null then return crowd.err(404, 'no such person'); end if;
    return jsonb_build_object('ok', true, 'banned', v_me.banned);

  -- ---- Tim's Claude Code (the server checked the pickup secret) ----
  -- What needs doing: approved ideas to build, and open ideas with enough votes to need a decision.
  when 'queue' then
    return jsonb_build_object(
      'approved', (select coalesce(jsonb_agg(crowd.card(i, null) order by i.decided_at), '[]'::jsonb)
                   from crowd.ideas i where i.status = 'approved'),
      'building', (select coalesce(jsonb_agg(crowd.card(i, null) order by i.picked_at), '[]'::jsonb)
                   from crowd.ideas i where i.status = 'building'),
      'waiting', (select coalesce(jsonb_agg(c order by (c ->> 'votes')::int desc), '[]'::jsonb) from (
                   select crowd.card(i, null) c from crowd.ideas i
                    where i.status = 'open'
                      and not exists (select 1 from crowd.people p where p.user_id = i.user_id and p.banned)
                      and (select count(*) from crowd.votes v where v.idea_id = i.id) >= v_min) w),
      'threshold', v_min);

  -- Take one approved idea. Only one session wins it.
  when 'claim' then
    update crowd.ideas set status = 'building', picked_at = now(), note = coalesce(left(a ->> 'note', 300), note)
     where id = (a ->> 'id')::bigint and status = 'approved' returning * into v_idea;
    if v_idea.id is null then return crowd.err(409, 'that idea is not waiting to be built'); end if;
    return crowd.card(v_idea, null);

  when 'progress' then
    if (a ->> 'status') not in ('building', 'shipped', 'approved') then return crowd.err(400, 'bad status'); end if;
    update crowd.ideas set status = a ->> 'status',
                           note = coalesce(left(a ->> 'note', 300), note),
                           url = coalesce(a ->> 'url', url),
                           shipped_at = case when a ->> 'status' = 'shipped' then now() else shipped_at end,
                           picked_at = case when a ->> 'status' = 'approved' then null else picked_at end
     where id = (a ->> 'id')::bigint and status in ('approved', 'building', 'shipped') returning * into v_idea;
    if v_idea.id is null then return crowd.err(404, 'no such idea in progress'); end if;
    return crowd.card(v_idea, null);

  else
    return crowd.err(400, 'unknown operation');
  end case;
end $$;

revoke all on all tables in schema crowd from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema crowd to service_role;
revoke execute on all functions in schema crowd from public, anon, authenticated;
grant execute on all functions in schema crowd to service_role;

-- The REST-visible door. Supabase grants execute on new public functions to anon and authenticated by
-- default, so those are revoked by name.
create function public.slop_crowd(op text, a jsonb default '{}'::jsonb) returns jsonb
language sql set search_path = '' as $$
  select crowd.api(op, a)
$$;
revoke execute on function public.slop_crowd(text, jsonb) from public;
revoke execute on function public.slop_crowd(text, jsonb) from anon, authenticated;
grant execute on function public.slop_crowd(text, jsonb) to service_role;
