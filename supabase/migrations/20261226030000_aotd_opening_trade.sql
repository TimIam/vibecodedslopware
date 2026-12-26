-- Aisle of the Damned: the opening trade (Tim, 2026-12-26: "you got traded your first weapon to start your adventure
-- with ... it should have like +1 to agility. Like the first best stat for that character class").
-- A character is still born with a plain "Worn" weapon in hand (create_character is unchanged), so nobody is ever
-- without one. The trade in their own shop (js/opening.js) turns that weapon into the one the customer pays with: a
-- name of its own and +1 to the class's first stat. It works once by itself, for only a plain worn weapon qualifies.
-- The names and stats are js/opening.js PAYMENT and STAT (tools/opening.test.mjs compares them). Safe to run again.
create or replace function aotd.trade_opening(p_character uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items;
begin
  select i.* into v_i from aotd.equipment e join aotd.items i on i.id = e.item_id
   where e.character_id = v_c.id and e.gear_slot = 'main_hand' for update of i;
  if v_i.id is null or v_c.level > 3 or v_i.ilvl <> 1 or v_i.rarity <> 'common' or v_i.stats <> '{}'::jsonb or v_i.name not like 'Worn %' then
    raise exception 'nobody is waiting to trade' using errcode = 'PT409';
  end if;
  update aotd.items set
    name = case v_c.race when 'hearthfolk' then 'Baker''s Old ' when 'mosskin' then 'Forager''s Old ' when 'brassborn' then 'Tinker''s Old '
                         when 'tuskling' then 'Herder''s Old ' when 'glimmerfae' then 'Lamplighter''s Old ' else 'Neighbor''s Old ' end
        || case v_i.base when 'sword' then 'Sword' when 'mace' then 'Mallet' when 'dagger' then 'Knife' when 'great_weapon' then 'Cleaver'
                         when 'wand' then 'Wand' when 'staff' then 'Staff' else 'Tool' end,
    stats = jsonb_build_object(case when v_c.class in ('bouncer', 'butcher', 'shift_lead') then 'str'
                                    when v_c.class in ('shoplifter', 'stocker', 'wrangler') then 'agi'
                                    when v_c.class in ('greeter', 'mender') then 'wis' else 'int' end, 1)
   where id = v_i.id returning * into v_i;
  return jsonb_build_object('ok', true, 'item', aotd.item_json(v_i));
end;
$$;
revoke all on function aotd.trade_opening(uuid) from public, anon;
grant execute on function aotd.trade_opening(uuid) to authenticated;
