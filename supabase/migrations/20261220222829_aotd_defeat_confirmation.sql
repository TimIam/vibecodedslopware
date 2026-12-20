-- Two clients must agree to a defeat. Keep the existing report_kill proximity,
-- presence and cooldown checks. Consume consent atomically with the loot transfer.
create table aotd.defeat_confirmations (
  victim_id uuid primary key references aotd.characters(id) on delete cascade,
  killer_id uuid not null references aotd.characters(id) on delete cascade,
  zone text not null,
  expires_at timestamptz not null
);
alter table aotd.defeat_confirmations enable row level security;
revoke all on aotd.defeat_confirmations from public, anon, authenticated;

create function aotd.confirm_defeat(p_victim uuid, p_killer uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v aotd.characters := aotd.mine(p_victim, true);
begin
  if v.zone is null or v.zone in ('', 'town', 'shop', 'visit', 'duel', 'dungeon')
     or not aotd.is_present(v.id) or not aotd.is_present(p_killer)
     or not exists (
       select from aotd.characters k join aotd.servers s on s.id = k.server_id
        where k.id = p_killer and k.user_id <> v.user_id and k.server_id = v.server_id
          and k.zone = v.zone and s.ruleset = 'pvp'
     ) then
    raise exception 'players must share a PvP field' using errcode = 'PT403';
  end if;
  insert into aotd.defeat_confirmations(victim_id, killer_id, zone, expires_at)
  values (v.id, p_killer, v.zone, now() + interval '30 seconds')
  on conflict (victim_id) do update set killer_id = excluded.killer_id,
    zone = excluded.zone, expires_at = excluded.expires_at;
  return jsonb_build_object('confirmed', true);
end;
$$;
revoke all on function aotd.confirm_defeat(uuid, uuid) from public, anon, authenticated;
grant execute on function aotd.confirm_defeat(uuid, uuid) to authenticated, service_role;

create function aotd.consume_defeat_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from aotd.defeat_confirmations
   where victim_id = new.victim_id and killer_id = new.killer_id
     and zone = new.zone and expires_at > now();
  if not found then
    raise exception 'defeat not confirmed' using errcode = 'PT403';
  end if;
  return new;
end;
$$;
revoke all on function aotd.consume_defeat_confirmation() from public, anon, authenticated;
create trigger aotd_require_defeat_confirmation before insert on aotd.corpses
for each row execute function aotd.consume_defeat_confirmation();
notify pgrst, 'reload schema';
