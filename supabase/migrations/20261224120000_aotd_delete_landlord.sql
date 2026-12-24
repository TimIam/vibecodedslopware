-- Deleting a landlord left the building in player_rent mode with no asking rent. settle_property then worked out
-- a null rent, counted every day as unpaid and evicted the tenant after three days, however much gold they had.
create or replace function aotd.delete_character(p_character uuid, p_confirm_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  c aotd.characters := aotd.mine(p_character);
  studio text := aotd.home_id(c.id);
begin
  if p_confirm_name is distinct from c.name then
    raise exception 'Type the exact character name to confirm.' using errcode = 'PT400';
  end if;
  perform aotd.lock_owners(array[c.id]);
  if aotd.duel_busy(c.id, c.id) or exists (
    select from aotd.field_players where id = c.id and combat_at > clock_timestamp() - interval '12 seconds'
  ) then
    raise exception 'Finish combat before deleting this character.' using errcode = 'PT409';
  end if;
  if exists (select from aotd.group_members where character_id = c.id) then
    perform aotd.leave_group(c.id);
  end if;

  -- Listings restrict fixture deletion. Remove only this character's listings first.
  delete from aotd.listings l using aotd.houses h where l.house_id = h.id and h.character_id = c.id;
  -- A tenant of this character keeps their store: the city becomes the landlord at its own rent, as after a repossession.
  update aotd.properties set owner_id = null, asking_price = null, asking_rent = null,
    bought_at = null, notice_at = null, tax_unpaid = 0,
    mode = 'city',
    npc_name = null
  where owner_id = c.id;
  update aotd.properties set occupant_id = null, tenant_since = null, notice_at = null,
    rent_credit = 0, unpaid_days = 0, mode = case when owner_id is null then 'city' else 'empty' end
  where occupant_id = c.id;

  -- Character-owned inventory, quests, shops and combat state have cascading foreign keys.
  delete from aotd.characters where id = c.id and user_id = auth.uid() and name = p_confirm_name;
  if not found then raise exception 'Character no longer available.' using errcode = 'PT404'; end if;
  delete from aotd.properties where server_id = c.server_id and prop_id = studio
    and owner_id is null and occupant_id is null;
  delete from aotd.city_plots where prop_id = studio and tier = 'studio'
    and not exists (select from aotd.properties where prop_id = studio);
  return jsonb_build_object('deleted', c.id);
end;
$$;
revoke all on function aotd.delete_character(uuid, text) from public, anon, authenticated;
grant execute on function aotd.delete_character(uuid, text) to authenticated;

-- Any tenancy already left that way goes to the city too, with the days wrongly counted as unpaid cleared.
update aotd.properties set mode = 'city', asking_rent = null, unpaid_days = 0
 where owner_id is null and mode = 'player_rent';
