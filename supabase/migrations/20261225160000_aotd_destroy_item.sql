-- Destroying an item on purpose: a stack in your own bag is gone for good, for nothing. No gold, no XP, no quest credit,
-- no line in aotd.sales and nothing to buy back (20261225120000_aotd_buy_back.sql, which must come first).
-- Not in a fight with another player, and not while you are down: a bag that is about to be lost cannot be emptied to
-- spite the winner. The same rule as selling and buying back (aotd.in_field_fight). Safe to run again.

create or replace function aotd.destroy_item(p_character uuid, p_item bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items;
begin
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag' for update;
  if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
  if aotd.in_field_fight(v_c) then raise exception 'Finish the fight first.' using errcode = 'PT409'; end if;
  delete from aotd.items where id = v_i.id;
  return jsonb_build_object('destroyed', v_i.id, 'name', v_i.name, 'qty', v_i.qty);
end;
$$;

revoke all on function aotd.destroy_item(uuid, bigint) from public, anon, authenticated;
grant execute on function aotd.destroy_item(uuid, bigint) to authenticated, service_role;
notify pgrst, 'reload schema';
