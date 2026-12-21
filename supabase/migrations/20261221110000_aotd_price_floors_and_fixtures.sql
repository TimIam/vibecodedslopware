-- Aisle of the Damned: floors by price, stores that start nearly empty, layouts that move with the store
-- (Tim, 2026-12-20: "make the layouts better some should be smaller or bigger based on the cost of the space.
-- higher level ones should be larger as you go up. and the fixures should have to be purchased so it starts empty
-- or with just 1 shelf or something.")
--
-- 1. Floors by price. A building's shop floor follows its price, not only its tier (js/city.js floorFor): the tier's
--    list-price floor, one row or column more or less (two for a grand house, one and a half for a large shop) for
--    every 5% the building costs above or below its tier's list price. A pricier building never has a smaller floor
--    in either direction: 10 x 9 for a capital's stall (1,900 g) up to 48 x 34 for a Lantern Hill grand house
--    (291,600 g). The values below are every (tier, price) the cities have, as city.js gives them
--    (tools/backend-world.mjs checks the list against city.js and that it covers every plot).
-- 2. A new store comes with one shelf and the checkout, by the door (js/shop.js starterLayout; NPC customers will
--    not buy without a till). Everything else is bought, and fixtures cost more (js/data.js FIXTURES, the same
--    numbers): shelf 150, fridge 300, bulk bin 100, armor rack 200, checkout 250 (and the kinds the client does
--    not build: end-cap 180, produce stand 220, weapon rack 200, display case 450, decor 50).
-- 3. When a store moves to a building with another floor, its whole layout moves with it (aotd.fit_layout, js/shop.js
--    layoutShift): every fixture keeps its place against the others, the layout is centred on the door with its front
--    two rows from the front wall, never past a wall. A fixture that then lies outside the new floor comes down: its
--    stock goes to the bag (the bank when full) and its full cost is refunded. Reopening a closed store in the very
--    building it was closed in keeps the larger of the two floors.
--
-- What it does to live data (20261221090000, 090100 and 100000 already applied):
--   - every aotd.city_plots row takes its floor from the list below (prices, rents, doors unchanged);
--   - every store (open, or closed in a building) keeps a floor at least as big as it has: floors only grow for
--     existing stores. A store whose building's new floor is smaller (a capital's or a docks stall, 12 x 10 -> 10 x 9
--     or 11 x 9) keeps its 12 x 10 until it moves; one whose building grew (a Market Square stall, 12 x 10 -> 14 x 11)
--     grows. No fixture is taken down and no gold moves;
--   - every store's layout moves toward its door by the rule in 3 (on its own floor; nothing comes down because the
--     layout already fits);
--   - aotd.fixture_kinds costs as in 2 (a fixture already standing keeps its place; taking one down refunds half of
--     the new price, as before);
--   - aotd.open_store (behind rent_property, buy_property, buy_listed_property, set_property_mode owner and
--     claim_starter_stall) makes the starter shelf and till by the door and moves layouts by the rule.
-- Safe to run again: the floors are set, not added to; a second shift finds every layout already in place.

-- ---- 1. floors ---------------------------------------------------------------------------------------
update aotd.city_plots k set grid_w = g.w, grid_h = g.h
  from (values
  ('stall', 1900, 10, 9),
  ('stall', 2050, 11, 9),
  ('stall', 2150, 11, 10),
  ('stall', 2600, 14, 11),
  ('stall', 2700, 14, 12),
  ('small', 4600, 16, 13),
  ('small', 4850, 17, 13),
  ('small', 5150, 17, 14),
  ('small', 5950, 19, 15),
  ('small', 6200, 20, 15),
  ('small', 6500, 20, 16),
  ('medium', 22950, 25, 18),
  ('medium', 24300, 26, 18),
  ('medium', 25650, 26, 19),
  ('medium', 29700, 28, 20),
  ('medium', 32400, 29, 21),
  ('large', 68850, 32, 23),
  ('large', 72900, 33, 24),
  ('large', 76950, 34, 24),
  ('large', 89100, 37, 26),
  ('large', 97200, 38, 28),
  ('grand', 206550, 40, 28),
  ('grand', 291600, 48, 34)
  ) as g(tier, price, w, h)
 where k.tier = g.tier and k.price = g.price and (k.grid_w <> g.w or k.grid_h <> g.h);

-- ---- 2. fixture prices -------------------------------------------------------------------------------
update aotd.fixture_kinds f set cost = v.cost
  from (values ('shelf', 150), ('fridge', 300), ('endcap', 180), ('bin', 100), ('produce_stand', 220),
               ('armor_rack', 200), ('weapon_rack', 200), ('display_case', 450), ('checkout', 250), ('decor', 50)) as v(id, cost)
 where f.id = v.id and f.cost <> v.cost;

-- ---- 3. moving a layout ------------------------------------------------------------------------------
-- Put a store's whole layout on a floor of p_w x p_h (js/shop.js layoutShift): shift every fixture by the same
-- (dx, dy) so the layout is centred on the door (column p_w / 2) with its front edge two rows from the front wall
-- (y = p_h), clamped so it never passes a wall (a layout bigger than the floor keeps its back-left corner). A
-- fixture that then lies outside the floor comes down: stock to the owner's bag (bank when full), full cost
-- refunded. Sets the house's grid to p_w x p_h. The caller holds the locks (house, character). Returns the refund.
-- Fixtures move one at a time in an order that never lets one cross another (along x first, the far side first,
-- then along y), so aotd.fixture_check passes at every step.
create or replace function aotd.fit_layout(p_house bigint, p_w int, p_h int) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses; v_x0 int; v_x1 int; v_y0 int; v_y1 int; v_dx int := 0; v_dy int := 0;
  v_f record; v_l aotd.listings; v_where text; v_slot smallint; v_refund bigint := 0;
begin
  select * into strict v_h from aotd.houses where id = p_house;
  select min(f.x), max(f.x + f.fw), min(f.y), max(f.y + f.fh) into v_x0, v_x1, v_y0, v_y1
    from (select f.x, f.y, case when f.rot in (90, 270) then k.h else k.w end fw, case when f.rot in (90, 270) then k.w else k.h end fh
            from aotd.fixtures f join aotd.fixture_kinds k on k.id = f.kind where f.house_id = p_house) f;
  if v_x0 is not null then
    v_dx := greatest(-v_x0, least(p_w - v_x1, p_w / 2 - (v_x0 + v_x1) / 2));
    v_dy := greatest(-v_y0, least(p_h - v_y1, p_h - 2 - v_y1));
  end if;
  -- what will lie outside the floor comes down first
  for v_f in
    select f.id, k.cost from aotd.fixtures f join aotd.fixture_kinds k on k.id = f.kind
     where f.house_id = p_house
       and (f.x + v_dx < 0 or f.y + v_dy < 0
            or f.x + v_dx + (case when f.rot in (90, 270) then k.h else k.w end) > p_w
            or f.y + v_dy + (case when f.rot in (90, 270) then k.w else k.h end) > p_h)
     order by f.id
  loop
    for v_l in select * from aotd.listings where fixture_id = v_f.id order by id loop
      v_where := 'bag'; v_slot := aotd.free_bag_slot(v_h.character_id);
      if v_slot is null then v_where := 'bank'; v_slot := aotd.free_bank_slot(v_h.character_id); end if;
      if v_slot is null then
        raise exception 'your bag and bank are too full to take down the fixtures that do not fit' using errcode = 'PT409';
      end if;
      delete from aotd.listings where id = v_l.id;
      update aotd.items set container = v_where, slot = v_slot where id = v_l.item_id;
    end loop;
    delete from aotd.fixtures where id = v_f.id;
    v_refund := v_refund + v_f.cost;
  end loop;
  -- room to move in, then the moves, then the floor itself
  update aotd.houses set grid_w = greatest(grid_w, p_w), grid_h = greatest(grid_h, p_h) where id = p_house;
  if v_dx <> 0 then
    for v_f in select id from aotd.fixtures where house_id = p_house
                order by case when v_dx > 0 then -x else x end, id loop
      update aotd.fixtures set x = x + v_dx where id = v_f.id;
    end loop;
  end if;
  if v_dy <> 0 then
    for v_f in select id from aotd.fixtures where house_id = p_house
                order by case when v_dy > 0 then -y else y end, id loop
      update aotd.fixtures set y = y + v_dy where id = v_f.id;
    end loop;
  end if;
  update aotd.houses set grid_w = p_w, grid_h = p_h where id = p_house;
  if v_refund > 0 then
    update aotd.characters set gold = least(gold + v_refund, 1000000000000) where id = v_h.character_id;
  end if;
  return v_refund;
end;
$$;
revoke all on function aotd.fit_layout(bigint, int, int) from public, anon, authenticated;

-- Open (or move) the character's store into a building. Makes the house the first time, with one shelf and the
-- checkout by the door (js/shop.js starterLayout). Moving to a building with another floor moves the whole layout
-- (aotd.fit_layout): what then lies outside the floor comes down, stock to the bag (bank when full), cost refunded.
-- Back into the building it was closed in, a store keeps the larger of its floor and the building's.
-- The caller has locked the property rows, the house and the character, and cleared the old occupancy.
create or replace function aotd.open_store(p_character uuid, p_server bigint, p_prop text) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_k aotd.city_plots; v_h aotd.houses; v_c aotd.characters; v_plot int; v_w int; v_d int;
begin
  select * into strict v_k from aotd.city_plots where prop_id = p_prop;
  select * into strict v_c from aotd.characters where id = p_character;
  select * into v_h from aotd.houses where character_id = p_character;
  if v_h.id is null then
    perform pg_advisory_xact_lock(hashtext('aotd.house_plot'), p_server::int);
    select coalesce(max(plot), 0) + 1 into v_plot from aotd.houses where server_id = p_server;
    insert into aotd.houses (server_id, character_id, plot, name, owner_name, grid_w, grid_h, property_id)
    values (p_server, p_character, v_plot, v_c.name || '''s Mart', v_c.name, v_k.grid_w, v_k.grid_h, p_prop)
    returning * into v_h;
    -- the starter: a shelf just left of the door three rows in, the till right of it two rows in (shop.js starterLayout)
    insert into aotd.fixtures (house_id, kind, x, y, rot)
    values (v_h.id, 'shelf', greatest(1, v_k.grid_w / 2 - 3), v_k.grid_h - 4, 0),
           (v_h.id, 'checkout', least(v_k.grid_w - 3, v_k.grid_w / 2 + 2), v_k.grid_h - 3, 0);
    return v_h.id;
  end if;
  v_w := v_k.grid_w; v_d := v_k.grid_h;
  if p_prop = coalesce(v_h.property_id, v_h.closed_property) then
    v_w := greatest(v_w, v_h.grid_w); v_d := greatest(v_d, v_h.grid_h);
  end if;
  if v_h.grid_w <> v_w or v_h.grid_h <> v_d then
    perform aotd.fit_layout(v_h.id, v_w, v_d);
  end if;
  update aotd.houses set property_id = p_prop,
         closed_property = null, closed_reason = null, closed_at = null, closed_message = null,
         last_settled_at = case when property_id is null then now() else last_settled_at end,
         wages_paid_at = case when property_id is null then now() else wages_paid_at end
   where id = v_h.id;
  return v_h.id;
end;
$$;

-- ---- live stores: floors only grow, then every layout moves toward its door -----------------------------
update aotd.houses h set grid_w = greatest(h.grid_w, k.grid_w), grid_h = greatest(h.grid_h, k.grid_h)
  from aotd.city_plots k
 where k.prop_id = coalesce(h.property_id, h.closed_property)
   and (h.grid_w < k.grid_w or h.grid_h < k.grid_h);
select aotd.fit_layout(h.id, h.grid_w, h.grid_h)
  from aotd.houses h
 where exists (select from aotd.fixtures f where f.house_id = h.id)
 order by h.id;
