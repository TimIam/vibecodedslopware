-- Crowd Slop, 2026-12-17 (Tim's ask): people may upvote their own ideas, and may change the display
-- name shown on their cards (it starts as their Google name). Replaces crowd.api; nothing else changes.
-- forageAIv2 applies migrations one at a time: apply this file on its own (never `supabase db push`).

create or replace function crowd.api(op text, a jsonb) returns jsonb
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

  -- The name on your cards. Starts as your Google name; never your email.
  when 'rename' then
    if v_me.user_id is null then return crowd.err(401, 'sign in required'); end if;
    if v_me.banned then return crowd.err(403, 'you can no longer change anything here'); end if;
    if char_length(coalesce(a ->> 'name', '')) not between 2 and 40 then return crowd.err(400, 'names are 2 to 40 characters'); end if;
    if exists (select 1 from crowd.people where lower(name) = lower(a ->> 'name') and user_id <> v_uid) then
      return crowd.err(409, 'somebody already goes by that name');
    end if;
    update crowd.people set name = a ->> 'name' where user_id = v_uid returning * into v_me;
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

revoke execute on function crowd.api(text, jsonb) from public, anon, authenticated;
grant execute on function crowd.api(text, jsonb) to service_role;
