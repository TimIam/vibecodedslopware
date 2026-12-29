-- Aisle of the Damned: servers with agents (computer-run players, aisle-of-the-damned/js/agents.js) beside the ones without.
-- An agent server is an ordinary server with a flag on it: the agents themselves live in the players' browsers, and nothing
-- about them is stored or sent. join_server never crosses from one kind to the other, and somebody who names no server
-- (every client from before this) lands on one without agents, as always.
alter table aotd.servers add column if not exists agents boolean not null default false;

-- numbered from 101, so the ordinary ones go on counting from where they are
insert into aotd.servers (ruleset, num, name, agents) values ('pve', 101, 'PvE-A1', true), ('pvp', 101, 'PvP-A1', true)
on conflict (ruleset, num) do nothing;

create or replace function aotd.server_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'servers', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'ruleset', s.ruleset, 'num', s.num, 'name', s.name,
                  'capacity', s.capacity, 'population', aotd.population(s.id), 'agents', s.agents) order by s.ruleset, s.num), '[]'::jsonb)
                from aotd.servers s),
    'config', (select jsonb_object_agg(key, value) from aotd.config))
$$;

-- Seat the caller on a server of this ruleset, with agents when p_server is one that has them: the one they are already on,
-- else p_server if it has room, else the lowest-numbered one of its kind with room, else a brand-new one ("PvP-2", "PvP-A2").
create or replace function aotd.join_server(p_ruleset text, p_server bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_s aotd.servers;
  v_agents boolean;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = 'PT401'; end if;
  if p_ruleset is null or p_ruleset not in ('pve', 'pvp') then
    raise exception 'ruleset must be pve or pvp' using errcode = 'PT400';
  end if;
  v_agents := coalesce((select s.agents from aotd.servers s where s.id = p_server and s.ruleset = p_ruleset), false);
  -- One join per ruleset at a time, so two players cannot both take the 128th seat or both create PvP-2.
  perform pg_advisory_xact_lock(hashtext('aotd.join_server'), hashtext(p_ruleset));

  select s.* into v_s from aotd.presence p join aotd.servers s on s.id = p.server_id
   where p.user_id = v_uid and s.ruleset = p_ruleset and s.agents = v_agents and p.heartbeat_at > now() - interval '2 minutes'
     and (p_server is null or p_server = s.id);

  if v_s.id is null and p_server is not null then
    select * into v_s from aotd.servers where id = p_server and ruleset = p_ruleset;
    if v_s.id is not null and aotd.population(v_s.id, v_uid) >= v_s.capacity then v_s := null; end if;
  end if;

  if v_s.id is null then
    select s.* into v_s from aotd.servers s
     where s.ruleset = p_ruleset and s.agents = v_agents and aotd.population(s.id, v_uid) < s.capacity
     order by s.num limit 1;
  end if;

  if v_s.id is null then
    insert into aotd.servers (ruleset, num, name, agents)
    select p_ruleset, n, (case p_ruleset when 'pvp' then 'PvP-' else 'PvE-' end) || case when v_agents then 'A' || (n - 100) else n::text end, v_agents
      from (select coalesce(max(num), case when v_agents then 100 else 0 end) + 1 as n from aotd.servers where ruleset = p_ruleset and agents = v_agents) x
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
                                 'capacity', v_s.capacity, 'population', aotd.population(v_s.id), 'agents', v_s.agents),
    'characters', (select coalesce(jsonb_agg(aotd.char_json(c) order by c.created_at), '[]'::jsonb)
                     from aotd.characters c where c.user_id = v_uid and c.server_id = v_s.id));
end;
$$;
