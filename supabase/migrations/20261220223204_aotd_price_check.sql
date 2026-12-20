-- Hold the listing lock from quote validation through the actual sale.
create function aotd.buy_at_price(p_buyer uuid, p_listing bigint, p_price bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform aotd.mine(p_buyer);
  perform from aotd.listings where id = p_listing and price = p_price for update;
  if not found then
    raise exception 'The listing or price changed. Check the shelf again.' using errcode = 'PT409';
  end if;
  return aotd.buy_from_shop(p_buyer, p_listing);
end;
$$;
revoke all on function aotd.buy_at_price(uuid, bigint, bigint) from public, anon;
grant execute on function aotd.buy_at_price(uuid, bigint, bigint) to authenticated, service_role;
notify pgrst, 'reload schema';
