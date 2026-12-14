-- Slop TV: live streaming for vibecodedslopware.com (/live/, api/stream.js, docs/slop-tv.md).
--
-- Lives in its own schema, `stream`, inside the shared forageAIv2 project. The schema is NOT exposed
-- through the REST API and every table has RLS on with no policies, so a browser holding the public
-- key or a signed-in user's token can reach none of it. The only way in is public.slop_stream(op, a),
-- which only service_role (the server's secret key) may execute. api/stream.js decides who the caller
-- is (Supabase Auth, a stream key, or nobody) and passes the verified user id in.
--
-- Stream keys are stored as SHA-256 hashes; the key itself is shown once and never kept.
--
-- forageAIv2 applies migrations one at a time: apply this file on its own (never `supabase db push`).

create schema if not exists stream;
revoke all on schema stream from public;
revoke all on schema stream from anon, authenticated;
grant usage on schema stream to service_role;

create table stream.channels (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  handle       text not null unique check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  bio          text not null default '' check (char_length(bio) <= 300),
  approved     boolean not null default false,
  banned       boolean not null default false,
  created_at   timestamptz not null default now()
);

create table stream.keys (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references stream.channels (user_id) on delete cascade,
  key_hash     text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  hint         text not null check (char_length(hint) <= 8),
  created_at   timestamptz not null default now(),
  revoked_at   timestamptz,
  last_used_at timestamptz
);
create unique index keys_one_active on stream.keys (user_id) where revoked_at is null;

create table stream.lives (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references stream.channels (user_id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 100),
  mode         text not null check (mode in ('single', 'multi')),
  monitors     jsonb not null,                -- [{"id":1,"label":"Monitor 1"}, ...]
  audio        boolean not null default false,
  transport    text not null check (transport in ('p2p', 'sfu')),
  sfu          jsonb,                         -- server only: {"session": "...", "tracks": [...]}
  thumb        text check (char_length(thumb) <= 90000),   -- base64 JPEG of monitor 1
  thumb_at     timestamptz,
  started_at   timestamptz not null default now(),
  last_beat_at timestamptz not null default now(),
  ended_at     timestamptz,
  end_reason   text
);
create unique index lives_one_open on stream.lives (user_id) where ended_at is null;
create index lives_open on stream.lives (last_beat_at) where ended_at is null;

-- Peer-to-peer signalling: a viewer leaves an offer, the broadcaster's next heartbeat collects it and
-- leaves the answer. Rows live for a minute.
create table stream.signals (
  id          uuid primary key default gen_random_uuid(),
  live_id     uuid not null references stream.lives (id) on delete cascade,
  offer       text not null check (char_length(offer) <= 30000),
  answer      text check (char_length(answer) <= 30000),
  taken_at    timestamptz,
  created_at  timestamptz not null default now()
);
create index signals_live on stream.signals (live_id, created_at);

create table stream.viewers (
  live_id   uuid not null references stream.lives (id) on delete cascade,
  viewer    text not null check (viewer ~ '^[A-Za-z0-9_-]{16,64}$'),
  last_seen timestamptz not null default now(),
  primary key (live_id, viewer)
);

create table stream.reports (
  id         uuid primary key default gen_random_uuid(),
  live_id    uuid references stream.lives (id) on delete set null,
  handle     text not null,
  reason     text not null check (char_length(reason) between 1 and 500),
  reporter   text not null,                  -- HMAC of the address, to spot one person filing many
  created_at timestamptz not null default now()
);

create table stream.rate (
  bucket text not null,
  slot   timestamptz not null,
  n      integer not null default 1,
  primary key (bucket, slot)
);

alter table stream.channels enable row level security;
alter table stream.keys     enable row level security;
alter table stream.lives    enable row level security;
alter table stream.signals  enable row level security;
alter table stream.viewers  enable row level security;
alter table stream.reports  enable row level security;
alter table stream.rate     enable row level security;

-- ---------------------------------------------------------------------------------------------
-- Helpers

-- Count one hit against a bucket; false once the bucket is over its limit for the current window.
create function stream.hit(p_bucket text, p_limit integer, p_secs integer) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_slot timestamptz := to_timestamp(floor(extract(epoch from now()) / p_secs) * p_secs);
  v_n integer;
begin
  insert into stream.rate (bucket, slot) values (p_bucket, v_slot)
  on conflict (bucket, slot) do update set n = stream.rate.n + 1
  returning n into v_n;
  return v_n <= p_limit;
end $$;

-- Close streams whose broadcaster stopped sending heartbeats, and sweep short-lived rows.
create function stream.reap() returns void
language plpgsql set search_path = '' as $$
begin
  update stream.lives set ended_at = now(), end_reason = 'timeout', sfu = null, thumb = null
   where ended_at is null and last_beat_at < now() - interval '45 seconds';
  delete from stream.signals where created_at < now() - interval '60 seconds';
  delete from stream.viewers where last_seen < now() - interval '60 seconds';
  delete from stream.rate where slot < now() - interval '2 hours';
end $$;

create function stream.viewer_count(p_live uuid) returns integer
language sql stable set search_path = '' as $$
  select count(*)::integer from stream.viewers where live_id = p_live and last_seen > now() - interval '45 seconds'
$$;

create function stream.err(p_status integer, p_message text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('error', p_message, 'status', p_status)
$$;

-- What the public may know about a stream.
create function stream.live_public(l stream.lives) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', l.id, 'title', l.title, 'mode', l.mode, 'monitors', l.monitors, 'audio', l.audio,
    'transport', l.transport, 'started_at', l.started_at, 'viewers', stream.viewer_count(l.id),
    'thumb_at', l.thumb_at)
$$;

-- ---------------------------------------------------------------------------------------------
-- The one entry point. `a` carries arguments; user ids in it were verified by the server.
create function stream.api(op text, a jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_uid  uuid := nullif(a ->> 'user_id', '')::uuid;
  v_live stream.lives;
  v_chan stream.channels;
  v_key  stream.keys;
  v_id   uuid;
  v_n    integer;
  v_txt  text;
  v_out  jsonb;
begin
  case op

  when 'rate' then
    return to_jsonb(stream.hit(a ->> 'bucket', (a ->> 'limit')::integer, (a ->> 'secs')::integer));

  -- ---- account ----
  when 'me' then
    perform stream.reap();
    select * into v_chan from stream.channels where user_id = v_uid;
    select * into v_key from stream.keys where user_id = v_uid and revoked_at is null;
    select * into v_live from stream.lives where user_id = v_uid and ended_at is null;
    return jsonb_build_object(
      'channel', case when v_chan.user_id is null then null else jsonb_build_object(
        'handle', v_chan.handle, 'display_name', v_chan.display_name, 'bio', v_chan.bio,
        'approved', v_chan.approved, 'banned', v_chan.banned) end,
      'key', case when v_key.id is null then null else jsonb_build_object(
        'hint', v_key.hint, 'created_at', v_key.created_at, 'last_used_at', v_key.last_used_at) end,
      'live', case when v_live.id is null then null else stream.live_public(v_live) end);

  when 'channel_save' then
    select * into v_chan from stream.channels where user_id = v_uid;
    if v_chan.user_id is not null and v_chan.banned then return stream.err(403, 'this channel is suspended'); end if;
    if exists (select 1 from stream.channels where handle = a ->> 'handle' and user_id <> v_uid) then
      return stream.err(409, 'that handle is taken');
    end if;
    insert into stream.channels (user_id, handle, display_name, bio, approved)
    values (v_uid, a ->> 'handle', a ->> 'display_name', coalesce(a ->> 'bio', ''), coalesce((a ->> 'auto_approve')::boolean, false))
    on conflict (user_id) do update
      set handle = excluded.handle, display_name = excluded.display_name, bio = excluded.bio;
    return jsonb_build_object('ok', true);

  when 'key_rotate' then
    if not exists (select 1 from stream.channels where user_id = v_uid and not banned) then
      return stream.err(403, 'set up your channel first');
    end if;
    update stream.keys set revoked_at = now() where user_id = v_uid and revoked_at is null;
    insert into stream.keys (user_id, key_hash, hint) values (v_uid, a ->> 'key_hash', a ->> 'hint');
    return jsonb_build_object('ok', true);

  when 'key_revoke' then
    update stream.keys set revoked_at = now() where user_id = v_uid and revoked_at is null;
    return jsonb_build_object('ok', true);

  -- Who does this stream key belong to? Null when it is unknown or revoked.
  when 'key_auth' then
    update stream.keys set last_used_at = now()
     where key_hash = a ->> 'key_hash' and revoked_at is null
    returning user_id into v_id;
    if v_id is null then return null; end if;
    return jsonb_build_object('user_id', v_id);

  -- ---- broadcasting ----
  when 'go_live' then
    perform stream.reap();
    select * into v_chan from stream.channels where user_id = v_uid;
    if v_chan.user_id is null then return stream.err(403, 'set up your channel first'); end if;
    if v_chan.banned then return stream.err(403, 'this channel is suspended'); end if;
    if not v_chan.approved then return stream.err(403, 'this channel is waiting for approval'); end if;
    update stream.lives set ended_at = now(), end_reason = 'replaced', sfu = null, thumb = null
     where user_id = v_uid and ended_at is null;
    insert into stream.lives (user_id, title, mode, monitors, audio, transport)
    values (v_uid, a ->> 'title', a ->> 'mode', a -> 'monitors', coalesce((a ->> 'audio')::boolean, false), a ->> 'transport')
    returning id into v_id;
    return jsonb_build_object('live_id', v_id, 'handle', v_chan.handle);

  -- Heartbeat. Hands the broadcaster any viewer offers it has not seen yet.
  when 'beat' then
    select * into v_live from stream.lives where id = (a ->> 'live_id')::uuid and user_id = v_uid;
    if v_live.id is null then return stream.err(404, 'no such stream'); end if;
    if v_live.ended_at is not null then return jsonb_build_object('ended', true, 'reason', v_live.end_reason); end if;
    update stream.lives set last_beat_at = now(),
           thumb = coalesce(a ->> 'thumb', thumb),
           thumb_at = case when a ->> 'thumb' is null then thumb_at else now() end
     where id = v_live.id;
    with taken as (
      update stream.signals set taken_at = now()
       where live_id = v_live.id and taken_at is null and created_at > now() - interval '30 seconds'
      returning id, offer, created_at)
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'offer', offer) order by created_at), '[]'::jsonb) into v_out from taken;
    return jsonb_build_object('ok', true, 'signals', v_out, 'viewers', stream.viewer_count(v_live.id));

  when 'answer' then
    update stream.signals s set answer = a ->> 'answer'
      from stream.lives l
     where s.id = (a ->> 'signal_id')::uuid and l.id = s.live_id and l.user_id = v_uid and l.ended_at is null and s.answer is null;
    return jsonb_build_object('ok', found);

  when 'end_live' then
    update stream.lives set ended_at = now(), end_reason = 'ended', sfu = null, thumb = null
     where user_id = v_uid and ended_at is null;
    return jsonb_build_object('ok', true);

  when 'sfu_set' then
    update stream.lives set sfu = a -> 'sfu', monitors = coalesce(a -> 'monitors', monitors), audio = coalesce((a ->> 'audio')::boolean, audio)
     where id = (a ->> 'live_id')::uuid and user_id = v_uid and ended_at is null;
    return jsonb_build_object('ok', found);

  -- Server only: the SFU session behind a stream. Also used by the owner's own stream (WHIP adds a monitor).
  when 'sfu_get' then
    select * into v_live from stream.lives where id = (a ->> 'live_id')::uuid and ended_at is null
       and last_beat_at > now() - interval '45 seconds';
    if v_live.id is null then return stream.err(404, 'that stream is not live'); end if;
    return jsonb_build_object('sfu', v_live.sfu, 'monitors', v_live.monitors, 'audio', v_live.audio, 'user_id', v_live.user_id, 'transport', v_live.transport);

  when 'my_live' then
    select * into v_live from stream.lives where user_id = v_uid and ended_at is null;
    if v_live.id is null then return null; end if;
    return jsonb_build_object('live_id', v_live.id, 'sfu', v_live.sfu, 'monitors', v_live.monitors, 'audio', v_live.audio, 'transport', v_live.transport);

  -- ---- watching ----
  when 'live_list' then
    perform stream.reap();
    select coalesce(jsonb_agg(x.j order by x.viewers desc, x.started_at), '[]'::jsonb) into v_out from (
      select stream.live_public(l) || jsonb_build_object('handle', c.handle, 'display_name', c.display_name) as j,
             stream.viewer_count(l.id) as viewers, l.started_at
        from stream.lives l join stream.channels c on c.user_id = l.user_id
       where l.ended_at is null and not c.banned
       limit 60) x;
    return jsonb_build_object('live', v_out);

  when 'channel_view' then
    perform stream.reap();
    select * into v_chan from stream.channels where handle = a ->> 'handle' and not banned;
    if v_chan.user_id is null then return stream.err(404, 'no such channel'); end if;
    select * into v_live from stream.lives where user_id = v_chan.user_id and ended_at is null;
    return jsonb_build_object(
      'channel', jsonb_build_object('handle', v_chan.handle, 'display_name', v_chan.display_name, 'bio', v_chan.bio),
      'live', case when v_live.id is null then null else stream.live_public(v_live) end);

  when 'watch' then
    select l.* into v_live from stream.lives l join stream.channels c on c.user_id = l.user_id
     where l.id = (a ->> 'live_id')::uuid and l.ended_at is null and not c.banned
       and l.last_beat_at > now() - interval '45 seconds' and l.transport = 'p2p';
    if v_live.id is null then return stream.err(404, 'that stream is not live'); end if;
    select count(*) into v_n from stream.viewers
     where live_id = v_live.id and last_seen > now() - interval '45 seconds' and viewer <> coalesce(a ->> 'viewer', '');
    if v_n >= coalesce((a ->> 'cap')::integer, 8) then return stream.err(503, 'this stream is full right now'); end if;
    select count(*) into v_n from stream.signals where live_id = v_live.id and answer is null;
    if v_n >= 12 then return stream.err(503, 'this stream is busy, try again in a moment'); end if;
    insert into stream.signals (live_id, offer) values (v_live.id, a ->> 'offer') returning id into v_id;
    return jsonb_build_object('signal_id', v_id);

  when 'signal_get' then
    select s.id, to_jsonb(s.answer) into v_id, v_out from stream.signals s where s.id = (a ->> 'signal_id')::uuid;
    if v_id is null then return stream.err(404, 'expired'); end if;
    return jsonb_build_object('answer', v_out);

  when 'viewer_ping' then
    select l.* into v_live from stream.lives l where l.id = (a ->> 'live_id')::uuid and l.ended_at is null
       and l.last_beat_at > now() - interval '45 seconds';
    if v_live.id is null then return jsonb_build_object('live', false); end if;
    insert into stream.viewers (live_id, viewer) values (v_live.id, a ->> 'viewer')
    on conflict (live_id, viewer) do update set last_seen = now();
    return jsonb_build_object('live', true, 'viewers', stream.viewer_count(v_live.id));

  when 'thumb' then
    select to_jsonb(l.thumb) into v_out from stream.lives l join stream.channels c on c.user_id = l.user_id
     where l.id = (a ->> 'live_id')::uuid and l.ended_at is null and not c.banned;
    return jsonb_build_object('thumb', v_out);

  when 'report' then
    select c.handle, l.id into v_txt, v_id from stream.channels c left join stream.lives l on l.user_id = c.user_id and l.ended_at is null
     where c.handle = a ->> 'handle';
    if v_txt is null then return stream.err(404, 'no such channel'); end if;
    insert into stream.reports (live_id, handle, reason, reporter) values (v_id, v_txt, a ->> 'reason', a ->> 'reporter');
    return jsonb_build_object('ok', true);

  -- ---- moderation (the server checks the caller is a storefront owner or admin first) ----
  when 'admin_list' then
    perform stream.reap();
    return jsonb_build_object(
      'channels', (select coalesce(jsonb_agg(jsonb_build_object(
          'handle', c.handle, 'display_name', c.display_name, 'approved', c.approved, 'banned', c.banned,
          'created_at', c.created_at,
          'live', exists (select 1 from stream.lives l where l.user_id = c.user_id and l.ended_at is null)) order by c.approved, c.created_at desc), '[]'::jsonb)
        from (select * from stream.channels order by approved, created_at desc limit 200) c),
      'reports', (select coalesce(jsonb_agg(jsonb_build_object('handle', r.handle, 'reason', r.reason, 'created_at', r.created_at) order by r.created_at desc), '[]'::jsonb)
        from (select * from stream.reports order by created_at desc limit 50) r));

  when 'admin_set' then
    update stream.channels set approved = coalesce((a ->> 'approved')::boolean, approved), banned = coalesce((a ->> 'banned')::boolean, banned)
     where handle = a ->> 'handle' returning user_id into v_id;
    if v_id is null then return stream.err(404, 'no such channel'); end if;
    if coalesce((a ->> 'banned')::boolean, false) or coalesce((a ->> 'end')::boolean, false) then
      update stream.lives set ended_at = now(), end_reason = 'moderator', sfu = null, thumb = null where user_id = v_id and ended_at is null;
    end if;
    if coalesce((a ->> 'banned')::boolean, false) then
      update stream.keys set revoked_at = now() where user_id = v_id and revoked_at is null;
    end if;
    return jsonb_build_object('ok', true);

  else
    return stream.err(400, 'unknown operation');
  end case;
end $$;

revoke all on all tables in schema stream from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema stream to service_role;
revoke execute on all functions in schema stream from public, anon, authenticated;
grant execute on all functions in schema stream to service_role;

-- The REST-visible door. Supabase grants execute on new public functions to anon and authenticated by
-- default, so those are revoked by name.
create function public.slop_stream(op text, a jsonb default '{}'::jsonb) returns jsonb
language sql set search_path = '' as $$
  select stream.api(op, a)
$$;
revoke execute on function public.slop_stream(text, jsonb) from public;
revoke execute on function public.slop_stream(text, jsonb) from anon, authenticated;
grant execute on function public.slop_stream(text, jsonb) to service_role;
