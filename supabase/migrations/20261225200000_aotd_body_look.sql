-- A body looks like the character who left it (Tim, 2026-12-25): the class, the race and the gear worn at that moment.
-- The server writes it down itself when the body is made, from what it knows is worn, for every way a body comes to be
-- (report_death, report_kill, a spilled cart). Bodies made before this file show the class and race with no gear listed,
-- which the client draws as the class's kit. Old clients ignore 'look'. Safe to run again.

alter table aotd.corpses add column if not exists look jsonb;

create or replace function aotd.corpse_look() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.look := (select jsonb_build_object('class', v.class, 'race', v.race,
      'bag', exists (select 1 from aotd.unlocks u where u.character_id = v.id and u.id = 'leg_bag_holding_on'),
      'gear', (select coalesce(jsonb_object_agg(e.gear_slot, jsonb_build_object('base', i.base, 'rarity', i.rarity, 'level', i.ilvl)
                 || case when i.rarity = 'legendary' then jsonb_build_object('name', i.name) else '{}'::jsonb end), '{}'::jsonb)
                 from aotd.equipment e join aotd.items i on i.id = e.item_id where e.character_id = v.id))
    from aotd.characters v where v.id = new.victim_id);
  return new;
end;
$$;
revoke all on function aotd.corpse_look() from public, anon, authenticated;
create or replace trigger corpse_look before insert on aotd.corpses for each row execute function aotd.corpse_look();

-- as 20261221170000_aotd_corpse_run.sql, with 'look'
create or replace function aotd.corpse_json(p_corpse bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'server_id', c.server_id, 'victim_id', c.victim_id, 'killer_id', c.killer_id,
    'victim', v.name, 'pos', jsonb_build_array(c.pos_x, c.pos_y, c.pos_z), 'zone', c.zone,
    'kind', c.kind, 'created_at', c.created_at, 'owner_only', aotd.owner_only(c),
    'look', coalesce(c.look, jsonb_build_object('class', v.class, 'race', v.race)),
    'killer_only_until', c.killer_only_until, 'expires_at', c.expires_at,
    'items', (select coalesce(jsonb_agg(aotd.item_json(i) order by i.id), '[]'::jsonb) from aotd.items i where i.corpse_id = c.id))
  from aotd.corpses c join aotd.characters v on v.id = c.victim_id where c.id = p_corpse
$$;
notify pgrst, 'reload schema';
