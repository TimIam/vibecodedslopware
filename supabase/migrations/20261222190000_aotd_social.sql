-- Aisle of the Damned: playing together. Real group invites, whispers, party and syndicate chat, friends and
-- ignore lists, and syndicates (player organisations with ranks, a notice and a shared treasury).
--
-- Everything one player says to another in private goes through send_chat: the server looks up who is speaking and
-- who may hear it, and hands the line to each listener's own topic, aotd:char:<character id>, which only its owner
-- can read. Nobody else on the server receives it and nobody can sign it with another name. The text is not kept in
-- any table of ours. The same topic carries { k: 'sync' }: "something about your group, friends or syndicate
-- changed, call my_social".
--
-- Safe to run twice. Say, zone and trade chat stay on the server channel (js/online.js sendChat).

create table if not exists aotd.contacts (
  character_id  uuid not null references aotd.characters (id) on delete cascade,
  other_id      uuid not null references aotd.characters (id) on delete cascade,
  kind          text not null check (kind in ('friend', 'ignore')),
  added_at      timestamptz not null default now(),
  primary key (character_id, other_id),
  check (character_id <> other_id)
);
create index if not exists contacts_other on aotd.contacts (other_id);

create table if not exists aotd.chat_meter (
  character_id  uuid primary key references aotd.characters (id) on delete cascade,
  since         timestamptz not null default now(),
  n             int not null default 0
);

create table if not exists aotd.syndicates (
  id          bigint generated always as identity primary key,
  server_id   bigint not null references aotd.servers (id) on delete cascade,
  name        text not null check (name ~ '^[A-Za-z0-9][A-Za-z0-9 ''&-]{2,23}$'),
  tag         text not null check (tag ~ '^[A-Za-z0-9]{2,5}$'),
  notice      text not null default '' check (char_length(notice) <= 200),
  treasury    bigint not null default 0 check (treasury between 0 and 1000000000000),
  created_at  timestamptz not null default now()
);
create unique index if not exists syndicates_name on aotd.syndicates (server_id, lower(name));
create unique index if not exists syndicates_tag on aotd.syndicates (server_id, lower(tag));

-- rank 0 Associate, 1 Partner, 2 Chair
create table if not exists aotd.syndicate_members (
  syndicate_id  bigint not null references aotd.syndicates (id) on delete cascade,
  character_id  uuid not null unique references aotd.characters (id) on delete cascade,
  rank          smallint not null default 0 check (rank between 0 and 2),
  joined_at     timestamptz not null default now(),
  primary key (syndicate_id, character_id)
);
create table if not exists aotd.syndicate_invites (
  syndicate_id  bigint not null references aotd.syndicates (id) on delete cascade,
  character_id  uuid not null references aotd.characters (id) on delete cascade,
  invited_by    uuid not null references aotd.characters (id) on delete cascade,
  expires_at    timestamptz not null default now() + interval '10 minutes',
  primary key (syndicate_id, character_id)
);
create index if not exists syndicate_invites_character on aotd.syndicate_invites (character_id);
create index if not exists syndicate_invites_by on aotd.syndicate_invites (invited_by);
create table if not exists aotd.syndicate_ledger (
  id            bigint generated always as identity primary key,
  syndicate_id  bigint not null references aotd.syndicates (id) on delete cascade,
  who           text not null,
  amount        bigint not null,
  at            timestamptz not null default now()
);
create index if not exists syndicate_ledger_syndicate on aotd.syndicate_ledger (syndicate_id, id desc);

-- Read and written by the functions below only.
alter table aotd.contacts enable row level security;
alter table aotd.chat_meter enable row level security;
alter table aotd.syndicates enable row level security;
alter table aotd.syndicate_members enable row level security;
alter table aotd.syndicate_invites enable row level security;
alter table aotd.syndicate_ledger enable row level security;
revoke all on aotd.contacts, aotd.chat_meter, aotd.syndicates, aotd.syndicate_members, aotd.syndicate_invites, aotd.syndicate_ledger from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------
-- Each character's own topic. As before, plus aotd:char:<id>, open to its owner alone.
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.can_use_topic(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_topic ~ '^aotd:server:[0-9]{1,18}$' then aotd.on_server(split_part(p_topic, ':', 3)::bigint)
    when p_topic ~ '^aotd:house:[0-9]{1,18}$' then
      exists (select 1 from aotd.houses h where h.id = split_part(p_topic, ':', 3)::bigint and aotd.on_server(h.server_id))
    when p_topic ~ '^aotd:group:[0-9]{1,18}$' then
      exists (select 1 from aotd.group_members m join aotd.characters c on c.id = m.character_id
               where m.group_id = split_part(p_topic, ':', 3)::bigint and c.user_id = auth.uid())
    when p_topic ~ '^aotd:char:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      exists (select 1 from aotd.characters c where c.id = split_part(p_topic, ':', 3)::uuid and c.user_id = auth.uid())
    else false end
$$;

-- Hand something to one character, if they are in the world. (Without Supabase Realtime, as in the local checks, nothing.)
create or replace function aotd.tell(p_character uuid, p_what jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if aotd.is_present(p_character) and to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    execute 'select realtime.send($1, $2, $3, true)' using p_what, 'social', 'aotd:char:' || p_character;
  end if;
end;
$$;

create or replace function aotd.ignores(p_who uuid, p_whom uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from aotd.contacts where character_id = p_who and other_id = p_whom and kind = 'ignore')
$$;

-- The player somebody wants to invite: on this server, here now, and willing to hear from them.
create or replace function aotd.invitee(p_from aotd.characters, p_target uuid) returns aotd.characters
language plpgsql stable security definer set search_path = '' as $$
declare v_t aotd.characters;
begin
  select * into v_t from aotd.characters where id = p_target;
  if v_t.id is null or v_t.server_id <> p_from.server_id or v_t.id = p_from.id then raise exception 'no such player here' using errcode = 'PT404'; end if;
  if not aotd.is_present(v_t.id) then raise exception '% is not online', v_t.name using errcode = 'PT409'; end if;
  if aotd.ignores(v_t.id, p_from.id) then raise exception '% is not taking invites from you', v_t.name using errcode = 'PT403'; end if;
  return v_t;
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Groups. An invite nobody answered used to leave its sender in a group of one, which nobody else could then
-- invite and which could not accept an invite. A group of one no longer counts as a group.
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.group_json(p_group bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', g.id, 'leader_id', g.leader_id,
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'class', c.class, 'race', c.race, 'level', c.level,
                  'online', aotd.is_present(c.id), 'zone', c.zone) order by m.joined_at, c.id), '[]'::jsonb)
                from aotd.group_members m join aotd.characters c on c.id = m.character_id where m.group_id = g.id))
  from aotd.groups g where g.id = p_group
$$;

create or replace function aotd.tell_group(p_group bigint, p_except uuid, p_what jsonb) returns int
language sql volatile security definer set search_path = '' as $$
  select count(*)::int from (select aotd.tell(m.character_id, p_what) from aotd.group_members m
    where m.group_id = p_group and m.character_id is distinct from p_except offset 0) t
$$;

-- The caller must lead the group. A leader who has left the world loses the lead to whoever needs it.
create or replace function aotd.need_lead(p_group aotd.groups, p_character uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_group.leader_id = p_character then return; end if;
  if aotd.is_present(p_group.leader_id) then raise exception 'only the group leader can do that' using errcode = 'PT403'; end if;
  update aotd.groups set leader_id = p_character where id = p_group.id;
end;
$$;

create or replace function aotd.invite_to_group(p_character uuid, p_target uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_t aotd.characters := aotd.invitee(v_c, p_target);
  v_g aotd.groups; v_theirs bigint;
begin
  select g.* into v_g from aotd.groups g join aotd.group_members m on m.group_id = g.id where m.character_id = v_c.id for update of g;
  select group_id into v_theirs from aotd.group_members where character_id = v_t.id;
  if v_theirs = v_g.id then raise exception '% is already in your group', v_t.name using errcode = 'PT409'; end if;
  if v_theirs is not null and (select count(*) from aotd.group_members where group_id = v_theirs) > 1 then
    raise exception '% is already in a group', v_t.name using errcode = 'PT409';
  end if;
  if v_g.id is null then
    insert into aotd.groups (server_id, leader_id) values (v_c.server_id, v_c.id) returning * into v_g;
    insert into aotd.group_members (group_id, character_id) values (v_g.id, v_c.id);
  else
    perform aotd.need_lead(v_g, v_c.id);
  end if;
  if (select count(*) from aotd.group_members where group_id = v_g.id) >= 6 then raise exception 'the group is full' using errcode = 'PT409'; end if;
  insert into aotd.group_invites (group_id, character_id, invited_by) values (v_g.id, v_t.id, v_c.id)
  on conflict (group_id, character_id) do update set expires_at = now() + interval '2 minutes', invited_by = excluded.invited_by;
  perform aotd.tell(v_t.id, '{"k":"sync"}');
  return jsonb_build_object('group', aotd.group_json(v_g.id), 'invited', v_t.id);
end;
$$;

create or replace function aotd.accept_invite(p_character uuid, p_group bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); v_g aotd.groups; v_own bigint;
begin
  select group_id into v_own from aotd.group_members where character_id = v_c.id;
  perform 1 from aotd.groups where id in (p_group, v_own) order by id for update;       -- one order for everybody: two players may accept each other
  select * into v_g from aotd.groups where id = p_group;
  if v_g.id is null or not exists (select 1 from aotd.group_invites where group_id = p_group and character_id = v_c.id and expires_at > now()) then
    raise exception 'that invite has expired' using errcode = 'PT404';
  end if;
  select group_id into v_own from aotd.group_members where character_id = v_c.id;
  if v_own is not null then
    if (select count(*) from aotd.group_members where group_id = v_own) > 1 then raise exception 'leave your group first' using errcode = 'PT409'; end if;
    delete from aotd.groups where id = v_own;                 -- a group of one: only an invite of their own that nobody has taken
  end if;
  if (select count(*) from aotd.group_members where group_id = v_g.id) >= 6 then raise exception 'the group is full' using errcode = 'PT409'; end if;
  delete from aotd.group_invites where group_id = v_g.id and character_id = v_c.id;
  insert into aotd.group_members (group_id, character_id) values (v_g.id, v_c.id);
  perform aotd.tell_group(v_g.id, v_c.id, '{"k":"sync"}');
  return aotd.group_json(v_g.id);
end;
$$;

create or replace function aotd.decline_invite(p_character uuid, p_group bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); v_by uuid;
begin
  delete from aotd.group_invites where group_id = p_group and character_id = v_c.id returning invited_by into v_by;
  if v_by is not null then perform aotd.tell(v_by, jsonb_build_object('k', 'note', 'm', v_c.name || ' declined your group invite.')); end if;
  return jsonb_build_object('declined', v_by is not null);
end;
$$;

create or replace function aotd.leave_group(p_character uuid, p_target uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_g aotd.groups; v_who uuid := coalesce(p_target, p_character); v_next uuid; v_was uuid[]; v_id uuid; v_gone boolean := false;
begin
  select g.* into v_g from aotd.groups g join aotd.group_members m on m.group_id = g.id where m.character_id = v_who for update of g;
  if v_g.id is null then raise exception 'not in a group' using errcode = 'PT404'; end if;
  if v_who <> v_c.id then
    if not exists (select 1 from aotd.group_members where group_id = v_g.id and character_id = v_c.id) then
      raise exception 'they are not in your group' using errcode = 'PT403';
    end if;
    perform aotd.need_lead(v_g, v_c.id);
    v_g.leader_id := v_c.id;
  end if;
  select array_agg(character_id) into v_was from aotd.group_members where group_id = v_g.id;
  delete from aotd.group_members where group_id = v_g.id and character_id = v_who;
  if (select count(*) from aotd.group_members where group_id = v_g.id) <= 1 then
    delete from aotd.groups where id = v_g.id;
    v_gone := true;
  elsif v_g.leader_id = v_who then
    select m.character_id into v_next from aotd.group_members m where m.group_id = v_g.id
     order by aotd.is_present(m.character_id) desc, m.joined_at limit 1;
    update aotd.groups set leader_id = v_next where id = v_g.id;
  end if;
  foreach v_id in array v_was loop
    if v_id <> v_c.id then perform aotd.tell(v_id, '{"k":"sync"}'); end if;
  end loop;
  if v_gone then return jsonb_build_object('dissolved', true); end if;
  return aotd.group_json(v_g.id);
end;
$$;

create or replace function aotd.pass_lead(p_character uuid, p_target uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); v_g aotd.groups;
begin
  select g.* into v_g from aotd.groups g join aotd.group_members m on m.group_id = g.id where m.character_id = v_c.id for update of g;
  if v_g.id is null then raise exception 'not in a group' using errcode = 'PT404'; end if;
  perform aotd.need_lead(v_g, v_c.id);
  if not exists (select 1 from aotd.group_members where group_id = v_g.id and character_id = p_target) then
    raise exception 'they are not in your group' using errcode = 'PT404';
  end if;
  update aotd.groups set leader_id = p_target where id = v_g.id;
  perform aotd.tell_group(v_g.id, v_c.id, '{"k":"sync"}');
  return aotd.group_json(v_g.id);
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Friends and the ignore list. p_kind null takes a name off either list.
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.set_contact(p_character uuid, p_name text, p_kind text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); v_t aotd.characters;
begin
  if p_kind is not null and p_kind not in ('friend', 'ignore') then raise exception 'friend or ignore' using errcode = 'PT400'; end if;
  select * into v_t from aotd.characters where server_id = v_c.server_id and lower(name) = lower(btrim(p_name));
  if v_t.id is null then raise exception 'no player called % on this server', left(btrim(coalesce(p_name, '')), 16) using errcode = 'PT404'; end if;
  if v_t.id = v_c.id then raise exception 'that is you' using errcode = 'PT409'; end if;
  if p_kind is null then
    delete from aotd.contacts where character_id = v_c.id and other_id = v_t.id;
  else
    if (select count(*) from aotd.contacts where character_id = v_c.id and kind = p_kind and other_id <> v_t.id) >= 100 then
      raise exception 'that list is full' using errcode = 'PT409';
    end if;
    insert into aotd.contacts (character_id, other_id, kind) values (v_c.id, v_t.id, p_kind)
    on conflict (character_id, other_id) do update set kind = excluded.kind, added_at = now();
    if p_kind = 'ignore' then
      delete from aotd.group_invites where character_id = v_c.id and invited_by = v_t.id;
      delete from aotd.syndicate_invites where character_id = v_c.id and invited_by = v_t.id;
    end if;
  end if;
  return jsonb_build_object('id', v_t.id, 'name', v_t.name, 'kind', p_kind);
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Private chat: whisper, party, syndicate. 12 lines in 10 seconds is the limit.
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.send_chat(p_character uuid, p_chan text, p_text text, p_to text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character); v_t aotd.characters;
  v_text text := left(btrim(regexp_replace(coalesce(p_text, ''), '[[:cntrl:]]+', ' ', 'g')), 200);
  v_line jsonb; v_n int; v_heard int := 0; v_id uuid;
begin
  if v_text = '' then raise exception 'say something' using errcode = 'PT400'; end if;
  if not aotd.is_present(v_c.id) then raise exception 'join the server first' using errcode = 'PT409'; end if;
  insert into aotd.chat_meter as m (character_id, since, n) values (v_c.id, now(), 1)
  on conflict (character_id) do update
    set n = case when m.since < now() - interval '10 seconds' then 1 else m.n + 1 end,
        since = case when m.since < now() - interval '10 seconds' then now() else m.since end
  returning n into v_n;
  if v_n > 12 then raise exception 'you are talking too fast' using errcode = 'PT429'; end if;
  v_line := jsonb_build_object('k', 'chat', 'ch', p_chan, 'id', v_c.id, 'n', v_c.name, 'm', v_text);
  if p_chan = 'whisper' then
    select * into v_t from aotd.characters where server_id = v_c.server_id and lower(name) = lower(btrim(p_to));
    if v_t.id is null then raise exception 'no player called % on this server', left(btrim(coalesce(p_to, '')), 16) using errcode = 'PT404'; end if;
    if v_t.id = v_c.id then raise exception 'you mutter to yourself' using errcode = 'PT409'; end if;
    if aotd.ignores(v_c.id, v_t.id) then raise exception 'you are ignoring %', v_t.name using errcode = 'PT409'; end if;
    if not aotd.is_present(v_t.id) then raise exception '% is not online', v_t.name using errcode = 'PT409'; end if;
    if aotd.ignores(v_t.id, v_c.id) then raise exception '% is ignoring you', v_t.name using errcode = 'PT403'; end if;
    perform aotd.tell(v_t.id, v_line);
    return jsonb_build_object('to', v_t.name, 'id', v_t.id, 'text', v_text);
  elsif p_chan = 'party' then
    for v_id in select o.character_id from aotd.group_members me join aotd.group_members o on o.group_id = me.group_id
                 where me.character_id = v_c.id and o.character_id <> v_c.id loop
      perform aotd.tell(v_id, v_line); v_heard := v_heard + 1;
    end loop;
    if v_heard = 0 then raise exception 'you are not in a group with other players' using errcode = 'PT409'; end if;
  elsif p_chan = 'syndicate' then
    if not exists (select 1 from aotd.syndicate_members where character_id = v_c.id) then
      raise exception 'you are not in a syndicate' using errcode = 'PT409';
    end if;
    for v_id in select o.character_id from aotd.syndicate_members me join aotd.syndicate_members o on o.syndicate_id = me.syndicate_id
                 where me.character_id = v_c.id and o.character_id <> v_c.id loop
      perform aotd.tell(v_id, v_line); v_heard := v_heard + 1;
    end loop;
  else
    raise exception 'no such channel' using errcode = 'PT400';
  end if;
  return jsonb_build_object('text', v_text, 'heard', v_heard);
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Syndicates. Founding costs 100 gold. Up to 50 members. Anyone pays into the treasury; only the Chair takes out.
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.syndicate_cost() returns bigint language sql immutable security definer set search_path = '' as $$ select 100::bigint $$;

create or replace function aotd.syndicate_json(p_syndicate bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'name', s.name, 'tag', s.tag, 'notice', s.notice, 'treasury', s.treasury,
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'class', c.class, 'race', c.race, 'level', c.level, 'rank', m.rank,
                  'online', aotd.is_present(c.id), 'zone', c.zone) order by m.rank desc, m.joined_at, c.id), '[]'::jsonb)
                from aotd.syndicate_members m join aotd.characters c on c.id = m.character_id where m.syndicate_id = s.id),
    'ledger', (select coalesce(jsonb_agg(jsonb_build_object('who', l.who, 'amount', l.amount, 'at', l.at) order by l.id desc), '[]'::jsonb)
                from (select * from aotd.syndicate_ledger where syndicate_id = s.id order by id desc limit 10) l))
  from aotd.syndicates s where s.id = p_syndicate
$$;

create or replace function aotd.tell_syndicate(p_syndicate bigint, p_except uuid, p_what jsonb) returns int
language sql volatile security definer set search_path = '' as $$
  select count(*)::int from (select aotd.tell(m.character_id, p_what) from aotd.syndicate_members m
    where m.syndicate_id = p_syndicate and m.character_id is distinct from p_except offset 0) t
$$;

-- However a member goes (leaving, being removed, a deleted character), a syndicate always has a Chair, or is no more.
create or replace function aotd.syndicate_after_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from aotd.syndicates where id = old.syndicate_id for update;
  if not found then return null; end if;
  if not exists (select 1 from aotd.syndicate_members where syndicate_id = old.syndicate_id) then
    delete from aotd.syndicates where id = old.syndicate_id;
  elsif not exists (select 1 from aotd.syndicate_members where syndicate_id = old.syndicate_id and rank = 2) then
    update aotd.syndicate_members set rank = 2 where character_id =
      (select character_id from aotd.syndicate_members where syndicate_id = old.syndicate_id order by rank desc, joined_at, character_id limit 1);
  end if;
  return null;
end;
$$;
drop trigger if exists syndicate_after_leave on aotd.syndicate_members;
create trigger syndicate_after_leave after delete on aotd.syndicate_members for each row execute function aotd.syndicate_after_leave();

-- The caller's membership with the syndicate row locked, at least at this rank.
create or replace function aotd.syndicate_seat(p_character uuid, p_rank int) returns aotd.syndicate_members
language plpgsql volatile security definer set search_path = '' as $$
declare v_m aotd.syndicate_members;
begin
  perform 1 from aotd.syndicates s join aotd.syndicate_members m on m.syndicate_id = s.id where m.character_id = p_character for update of s;
  select * into v_m from aotd.syndicate_members where character_id = p_character;
  if v_m.character_id is null then raise exception 'you are not in a syndicate' using errcode = 'PT409'; end if;
  if v_m.rank < p_rank then
    raise exception '%', case when p_rank = 2 then 'only the Chair can do that' else 'only the Chair and Partners can do that' end using errcode = 'PT403';
  end if;
  return v_m;
end;
$$;

create or replace function aotd.found_syndicate(p_character uuid, p_name text, p_tag text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); v_tag text := btrim(coalesce(p_tag, '')); v_id bigint;
begin
  if v_name !~ '^[A-Za-z0-9][A-Za-z0-9 ''&-]{2,23}$' then raise exception 'a name is 3 to 24 letters, digits, spaces, '' & or -' using errcode = 'PT400'; end if;
  if v_tag !~ '^[A-Za-z0-9]{2,5}$' then raise exception 'a tag is 2 to 5 letters or digits' using errcode = 'PT400'; end if;
  if exists (select 1 from aotd.syndicate_members where character_id = v_c.id) then raise exception 'leave your syndicate first' using errcode = 'PT409'; end if;
  if v_c.gold < aotd.syndicate_cost() then raise exception 'founding a syndicate costs % gold', aotd.syndicate_cost() using errcode = 'PT402'; end if;
  begin
    insert into aotd.syndicates (server_id, name, tag) values (v_c.server_id, v_name, v_tag) returning id into v_id;
  exception when unique_violation then
    raise exception 'that name or tag is taken' using errcode = 'PT409';
  end;
  insert into aotd.syndicate_members (syndicate_id, character_id, rank) values (v_id, v_c.id, 2);
  update aotd.characters set gold = gold - aotd.syndicate_cost() where id = v_c.id;
  delete from aotd.syndicate_invites where character_id = v_c.id;
  return aotd.syndicate_json(v_id);
end;
$$;

create or replace function aotd.syndicate_invite(p_character uuid, p_target uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character);
  v_m aotd.syndicate_members := aotd.syndicate_seat(v_c.id, 1);
  v_t aotd.characters := aotd.invitee(v_c, p_target); v_theirs bigint;
begin
  select syndicate_id into v_theirs from aotd.syndicate_members where character_id = v_t.id;
  if v_theirs is not null then
    raise exception '% is already in %', v_t.name, case when v_theirs = v_m.syndicate_id then 'your syndicate' else 'a syndicate' end using errcode = 'PT409';
  end if;
  if (select count(*) from aotd.syndicate_members where syndicate_id = v_m.syndicate_id) >= 50 then raise exception 'the syndicate is full' using errcode = 'PT409'; end if;
  delete from aotd.syndicate_invites where expires_at < now();
  insert into aotd.syndicate_invites (syndicate_id, character_id, invited_by) values (v_m.syndicate_id, v_t.id, v_c.id)
  on conflict (syndicate_id, character_id) do update set expires_at = now() + interval '10 minutes', invited_by = excluded.invited_by;
  perform aotd.tell(v_t.id, '{"k":"sync"}');
  return jsonb_build_object('invited', v_t.id);
end;
$$;

create or replace function aotd.syndicate_answer(p_character uuid, p_syndicate bigint, p_accept boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true); v_by uuid;
begin
  perform 1 from aotd.syndicates where id = p_syndicate for update;
  delete from aotd.syndicate_invites where syndicate_id = p_syndicate and character_id = v_c.id and expires_at > now() returning invited_by into v_by;
  if v_by is null then
    if not coalesce(p_accept, false) then return jsonb_build_object('declined', false); end if;
    raise exception 'that invite has expired' using errcode = 'PT404';
  end if;
  if not coalesce(p_accept, false) then
    perform aotd.tell(v_by, jsonb_build_object('k', 'note', 'm', v_c.name || ' declined your syndicate invite.'));
    return jsonb_build_object('declined', true);
  end if;
  if exists (select 1 from aotd.syndicate_members where character_id = v_c.id) then raise exception 'leave your syndicate first' using errcode = 'PT409'; end if;
  if (select count(*) from aotd.syndicate_members where syndicate_id = p_syndicate) >= 50 then raise exception 'the syndicate is full' using errcode = 'PT409'; end if;
  insert into aotd.syndicate_members (syndicate_id, character_id) values (p_syndicate, v_c.id);
  delete from aotd.syndicate_invites where character_id = v_c.id;
  perform aotd.tell_syndicate(p_syndicate, v_c.id, '{"k":"sync"}');
  return aotd.syndicate_json(p_syndicate);
end;
$$;

-- Leave, or (p_target) remove somebody of a lower rank. The last one out takes what is in the treasury.
create or replace function aotd.syndicate_leave(p_character uuid, p_target uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true); v_who uuid := coalesce(p_target, p_character);
  v_m aotd.syndicate_members; v_t aotd.syndicate_members; v_paid bigint := 0;
begin
  v_m := aotd.syndicate_seat(v_c.id, case when v_who = v_c.id then 0 else 1 end);
  if v_who <> v_c.id then
    select * into v_t from aotd.syndicate_members where syndicate_id = v_m.syndicate_id and character_id = v_who;
    if v_t.character_id is null then raise exception 'they are not in your syndicate' using errcode = 'PT404'; end if;
    if v_t.rank >= v_m.rank then raise exception 'you can only remove somebody of a lower rank' using errcode = 'PT403'; end if;
  elsif (select count(*) from aotd.syndicate_members where syndicate_id = v_m.syndicate_id) = 1 then
    select treasury into v_paid from aotd.syndicates where id = v_m.syndicate_id;
    update aotd.syndicates set treasury = 0 where id = v_m.syndicate_id;
    update aotd.characters set gold = gold + v_paid where id = v_c.id;
  end if;
  delete from aotd.syndicate_members where character_id = v_who;
  if v_who <> v_c.id then perform aotd.tell(v_who, '{"k":"sync"}'); end if;
  perform aotd.tell_syndicate(v_m.syndicate_id, v_c.id, '{"k":"sync"}');
  return jsonb_build_object('left', v_who, 'paid', v_paid);
end;
$$;

-- The Chair makes Partners and Associates; making somebody else Chair hands the seat over.
create or replace function aotd.syndicate_rank(p_character uuid, p_target uuid, p_rank int) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); v_m aotd.syndicate_members := aotd.syndicate_seat(v_c.id, 2);
begin
  if p_rank is null or p_rank not between 0 and 2 then raise exception 'no such rank' using errcode = 'PT400'; end if;
  if p_target = v_c.id then raise exception 'make somebody else Chair first' using errcode = 'PT409'; end if;
  update aotd.syndicate_members set rank = p_rank where syndicate_id = v_m.syndicate_id and character_id = p_target;
  if not found then raise exception 'they are not in your syndicate' using errcode = 'PT404'; end if;
  if p_rank = 2 then update aotd.syndicate_members set rank = 1 where character_id = v_c.id; end if;
  perform aotd.tell_syndicate(v_m.syndicate_id, v_c.id, '{"k":"sync"}');
  return aotd.syndicate_json(v_m.syndicate_id);
end;
$$;

create or replace function aotd.syndicate_notice(p_character uuid, p_text text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); v_m aotd.syndicate_members := aotd.syndicate_seat(v_c.id, 1);
begin
  update aotd.syndicates set notice = left(btrim(regexp_replace(coalesce(p_text, ''), '[[:cntrl:]]+', ' ', 'g')), 200) where id = v_m.syndicate_id;
  perform aotd.tell_syndicate(v_m.syndicate_id, v_c.id, '{"k":"sync"}');
  return aotd.syndicate_json(v_m.syndicate_id);
end;
$$;

-- p_amount > 0 pays in, < 0 takes out (the Chair).
create or replace function aotd.syndicate_bank(p_character uuid, p_amount bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character, true); v_m aotd.syndicate_members; v_s aotd.syndicates;
begin
  if p_amount is null or p_amount = 0 or p_amount not between -1000000000 and 1000000000 then raise exception 'how much gold?' using errcode = 'PT400'; end if;
  v_m := aotd.syndicate_seat(v_c.id, case when p_amount < 0 then 2 else 0 end);
  select * into v_s from aotd.syndicates where id = v_m.syndicate_id;
  if p_amount > 0 and v_c.gold < p_amount then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  if v_s.treasury + p_amount < 0 then raise exception 'the treasury does not hold that much' using errcode = 'PT409'; end if;
  update aotd.characters set gold = gold - p_amount where id = v_c.id;
  update aotd.syndicates set treasury = treasury + p_amount where id = v_s.id;
  insert into aotd.syndicate_ledger (syndicate_id, who, amount) values (v_s.id, v_c.name, p_amount);
  delete from aotd.syndicate_ledger where syndicate_id = v_s.id and id <= coalesce((select id from aotd.syndicate_ledger where syndicate_id = v_s.id order by id desc offset 100 limit 1), 0);
  perform aotd.tell_syndicate(v_s.id, v_c.id, '{"k":"sync"}');
  return aotd.syndicate_json(v_s.id);
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- One read for the whole social window. A friend's zone shows only when they have you as a friend too.
-- ---------------------------------------------------------------------------------------------------
create or replace function aotd.my_social(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character); v_g bigint; v_s bigint;
begin
  select group_id into v_g from aotd.group_members where character_id = v_c.id;
  select syndicate_id into v_s from aotd.syndicate_members where character_id = v_c.id;
  return jsonb_build_object(
    'group', aotd.group_json(v_g),
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('group_id', i.group_id, 'id', c.id, 'from', c.name, 'class', c.class, 'level', c.level,
                  'size', (select count(*) from aotd.group_members m where m.group_id = i.group_id),
                  'left', ceil(extract(epoch from i.expires_at - now()))) order by i.expires_at), '[]'::jsonb)
                  from aotd.group_invites i join aotd.characters c on c.id = i.invited_by where i.character_id = v_c.id and i.expires_at > now()),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'class', f.class, 'race', f.race, 'level', f.level, 'online', aotd.is_present(f.id),
                  'zone', case when exists (select 1 from aotd.contacts b where b.character_id = f.id and b.other_id = v_c.id and b.kind = 'friend') then f.zone end) order by lower(f.name)), '[]'::jsonb)
                  from aotd.contacts k join aotd.characters f on f.id = k.other_id where k.character_id = v_c.id and k.kind = 'friend'),
    'ignored', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by lower(f.name)), '[]'::jsonb)
                  from aotd.contacts k join aotd.characters f on f.id = k.other_id where k.character_id = v_c.id and k.kind = 'ignore'),
    'syndicate', aotd.syndicate_json(v_s),
    'offers', (select coalesce(jsonb_agg(jsonb_build_object('syndicate_id', s.id, 'name', s.name, 'tag', s.tag, 'id', c.id, 'from', c.name,
                  'size', (select count(*) from aotd.syndicate_members m where m.syndicate_id = s.id),
                  'left', ceil(extract(epoch from i.expires_at - now()))) order by i.expires_at), '[]'::jsonb)
                  from aotd.syndicate_invites i join aotd.syndicates s on s.id = i.syndicate_id join aotd.characters c on c.id = i.invited_by
                 where i.character_id = v_c.id and i.expires_at > now()),
    'cost', aotd.syndicate_cost());
end;
$$;

-- ---------------------------------------------------------------------------------------------------
-- Grants: the helpers stay the server's own; players get exactly the calls the game makes.
-- ---------------------------------------------------------------------------------------------------
revoke all on function
  aotd.tell(uuid, jsonb), aotd.ignores(uuid, uuid), aotd.invitee(aotd.characters, uuid), aotd.tell_group(bigint, uuid, jsonb),
  aotd.need_lead(aotd.groups, uuid), aotd.syndicate_cost(), aotd.syndicate_json(bigint), aotd.tell_syndicate(bigint, uuid, jsonb),
  aotd.syndicate_after_leave(), aotd.syndicate_seat(uuid, int),
  aotd.decline_invite(uuid, bigint), aotd.pass_lead(uuid, uuid), aotd.set_contact(uuid, text, text), aotd.send_chat(uuid, text, text, text),
  aotd.found_syndicate(uuid, text, text), aotd.syndicate_invite(uuid, uuid), aotd.syndicate_answer(uuid, bigint, boolean),
  aotd.syndicate_leave(uuid, uuid), aotd.syndicate_rank(uuid, uuid, int), aotd.syndicate_notice(uuid, text), aotd.syndicate_bank(uuid, bigint),
  aotd.my_social(uuid)
from public, anon, authenticated;
grant execute on function
  aotd.decline_invite(uuid, bigint), aotd.pass_lead(uuid, uuid), aotd.set_contact(uuid, text, text), aotd.send_chat(uuid, text, text, text),
  aotd.found_syndicate(uuid, text, text), aotd.syndicate_invite(uuid, uuid), aotd.syndicate_answer(uuid, bigint, boolean),
  aotd.syndicate_leave(uuid, uuid), aotd.syndicate_rank(uuid, uuid, int), aotd.syndicate_notice(uuid, text), aotd.syndicate_bank(uuid, bigint),
  aotd.my_social(uuid)
to authenticated;
