-- Buying back what you sold to a shopkeeper by mistake.
--
-- 1. aotd.buyback: the last 12 things a character sold to an NPC, each for up to 7 days, with the price that was paid.
--    The whole item row is kept, so what comes back is the same row: id, stats, maker, quality, provenance, everything.
-- 2. sell_to_vendor: as in 20261221200000_aotd_fishing_cooking.sql, and it also puts the item on that list. Same
--    signature and the same answer plus 'buyback'. Old clients ignore it.
-- 3. buyback_list: what the shopkeeper still has. buy_back: one of them returns for exactly what was paid.
--
-- A sale that is bought back is undone: the item and the gold go back where they were, and its line in aotd.sales goes.
-- So going round in circles makes no gold, no items, no XP and no rows. Nothing here touches XP, quests or clocks.
-- Safe to run again.

create table if not exists aotd.buyback (
  item_id       bigint primary key,                 -- the id the item had, and gets again
  character_id  uuid not null references aotd.characters (id) on delete cascade,
  price         bigint not null check (price >= 1),
  item          jsonb not null,                     -- the aotd.items row as it was sold
  secret        text,                               -- an unidentified mushroom's real kind. Never leaves the server
  sale_id       bigint,                             -- its line in aotd.sales
  seq           bigint generated always as identity,
  sold_at       timestamptz not null default clock_timestamp()
);
create index if not exists buyback_character on aotd.buyback (character_id, seq desc);
alter table aotd.buyback enable row level security;      -- and no policy: only the functions below read it
revoke all on aotd.buyback from public, anon, authenticated;

-- Fighting another player, or down: the same rule as buy_market's.
create or replace function aotd.in_field_fight(c aotd.characters) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from aotd.field_players f where f.id = c.id and f.zone = c.zone
    and (f.hp <= 0 or f.combat_at > clock_timestamp() - interval '12 seconds'))
$$;

create or replace function aotd.sell_to_vendor(p_character uuid, p_item bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_pay bigint; v_trade boolean; v_sale bigint; v_secret text; v_keep boolean;
begin
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag' for update;
  if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
  v_trade := v_i.kind = 'material' and exists (select 1 from aotd.item_defs d where d.id = v_i.def_id and d.use = 'trade');
  v_pay := greatest(1, aotd.jround(v_i.value * case when v_trade then 1 else aotd.cfg('vendor_rate')::float8 end));
  if v_c.race = 'hearthfolk' and not v_trade then v_pay := greatest(1, aotd.jround(v_pay * 16 / 15.0)); end if;
  select def_id into v_secret from aotd.mushroom_secrets where item_id = v_i.id;
  delete from aotd.items where id = v_i.id;
  update aotd.characters set gold = least(gold + v_pay, 1000000000000) where id = v_c.id returning * into v_c;
  insert into aotd.sales (house_id, seller_id, buyer_id, kind, item_name, rarity, qty, value, price, paid)
  values (null, v_c.id, null, 'vendor', v_i.name, v_i.rarity, v_i.qty, v_i.value, v_pay, v_pay)
  returning id into v_sale;
  -- What is sold in a fight with another player is gone for good: a shopkeeper is no place to hide a bag that is about to be lost.
  v_keep := not aotd.in_field_fight(v_c);
  if v_keep then
    insert into aotd.buyback (item_id, character_id, price, item, secret, sale_id)
    values (v_i.id, v_c.id, v_pay, to_jsonb(v_i), v_secret, v_sale);
    delete from aotd.buyback b where b.character_id = v_c.id
       and (b.sold_at < now() - interval '7 days'
         or b.item_id in (select o.item_id from aotd.buyback o where o.character_id = v_c.id order by o.seq desc offset 12));
  end if;
  return jsonb_build_object('paid', v_pay, 'gold', v_c.gold, 'buyback', v_keep);
end;
$$;

create or replace function aotd.buyback_list(p_character uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_c aotd.characters := aotd.mine(p_character);
begin
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object('price', b.price, 'sold_at', b.sold_at,
             'item', aotd.item_json(jsonb_populate_record(null::aotd.items, b.item))) order by b.seq desc)
      from aotd.buyback b where b.character_id = v_c.id and b.sold_at >= now() - interval '7 days'), '[]'::jsonb));
end;
$$;

-- p_item: the id it had (buyback_list's item.id). The character row is locked first, so two clicks or two tabs take
-- turns, and the second finds nothing left to buy.
create or replace function aotd.buy_back(p_character uuid, p_item bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_b aotd.buyback; v_slot smallint; v_row jsonb; v_cols text; v_i aotd.items;
begin
  select * into v_b from aotd.buyback where item_id = p_item and character_id = v_c.id for update;
  if v_b.item_id is null or v_b.sold_at < now() - interval '7 days' then
    raise exception 'The shopkeeper no longer has that.' using errcode = 'PT404';
  end if;
  if aotd.in_field_fight(v_c) then raise exception 'Finish the fight before trading.' using errcode = 'PT409'; end if;
  if v_c.gold < v_b.price then raise exception 'Not enough gold.' using errcode = 'PT402'; end if;
  -- the slot it was sold from if that is free (so a locked slot protects it again), else the first free one
  v_slot := (v_b.item->>'slot')::smallint;
  if v_slot is null or v_slot >= aotd.bag_slots(v_c.id)
     or exists (select 1 from aotd.items i where i.owner_id = v_c.id and i.container = 'bag' and i.slot = v_slot) then
    v_slot := aotd.free_bag_slot(v_c.id);
  end if;
  if v_slot is null then raise exception 'Your bag is full.' using errcode = 'PT409'; end if;

  v_row := v_b.item || jsonb_build_object('owner_id', v_c.id, 'container', 'bag', 'slot', v_slot);
  if not exists (select 1 from aotd.characters l where l.id = (v_row->>'looted_by')::uuid) then
    v_row := v_row - 'looted_by';                                                              -- whoever looted it is gone
  end if;
  delete from aotd.buyback where item_id = v_b.item_id;
  delete from aotd.sales where id = v_b.sale_id and seller_id = v_c.id and kind = 'vendor';
  -- every column the saved row has: one added to aotd.items after this file comes along, or keeps its default
  select string_agg(format('%I', a.attname), ', ') into v_cols from pg_catalog.pg_attribute a
   where a.attrelid = 'aotd.items'::pg_catalog.regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and v_row ? a.attname;
  perform set_config('aotd.mycology', 'on', true);
  execute format('insert into aotd.items (%1$s) overriding system value select %1$s from jsonb_populate_record(null::aotd.items, $1) returning *', v_cols)
    into v_i using v_row;
  if v_b.secret is not null then insert into aotd.mushroom_secrets (item_id, def_id) values (v_i.id, v_b.secret); end if;
  perform set_config('aotd.mycology', '', true);
  update aotd.characters set gold = gold - v_b.price where id = v_c.id returning * into v_c;
  return jsonb_build_object('item', aotd.item_json(v_i), 'paid', v_b.price, 'gold', v_c.gold);
end;
$$;

revoke all on function aotd.in_field_fight(aotd.characters), aotd.sell_to_vendor(uuid, bigint),
  aotd.buyback_list(uuid), aotd.buy_back(uuid, bigint) from public, anon, authenticated;
grant execute on function aotd.in_field_fight(aotd.characters), aotd.sell_to_vendor(uuid, bigint),
  aotd.buyback_list(uuid), aotd.buy_back(uuid, bigint) to service_role;
grant execute on function aotd.sell_to_vendor(uuid, bigint), aotd.buyback_list(uuid), aotd.buy_back(uuid, bigint) to authenticated;
notify pgrst, 'reload schema';
