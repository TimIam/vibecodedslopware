-- Aisle of the Damned: bigger shop interiors (Tim, 2026-12-20: "make the shop interiors bigger too", after the
-- outdoor world grew about tenfold). A store's floor is its building's grid (js/city.js TIERS), and every tier's
-- grid grows (cells, w x h):
--   stall 8 x 8 -> 12 x 10, small 12 x 10 -> 20 x 16, medium 16 x 12 -> 28 x 20, large 22 x 16 -> 36 x 26,
--   grand 28 x 22 -> 48 x 34.
-- What it does to live data:
--   - aotd.houses and aotd.city_plots allow grids up to 64 (was 32);
--   - every aotd.city_plots row takes its tier's new grid (prices, rents and doors stay as they are);
--   - every store grows to its building's new grid: an open store to the building it is in, a closed store to the
--     building it was closed in. Nothing shrinks and no fixture moves: the grids only grow, so every fixture still
--     stands inside its store, on the same cells (aotd.fixture_check only runs when a fixture changes);
--   - place_fixture: at most 120 fixtures a store (was 60; js/shop.js MAX_FIXTURES). Only that line changes.
-- Safe to run again (and on a fresh install after 20261221090000 / 20261221090100, whose data already carries the
-- new grids: then it changes nothing but the checks and the cap).

alter table aotd.houses drop constraint if exists houses_grid_w_check;
alter table aotd.houses drop constraint if exists houses_grid_h_check;
alter table aotd.houses add constraint houses_grid_w_check check (grid_w between 8 and 64);
alter table aotd.houses add constraint houses_grid_h_check check (grid_h between 8 and 64);
alter table aotd.city_plots drop constraint if exists city_plots_grid_w_check;
alter table aotd.city_plots drop constraint if exists city_plots_grid_h_check;
alter table aotd.city_plots add constraint city_plots_grid_w_check check (grid_w between 8 and 64);
alter table aotd.city_plots add constraint city_plots_grid_h_check check (grid_h between 8 and 64);

-- every building's floor, by tier (js/city.js TIERS; tools/backend-world.mjs checks the two agree)
update aotd.city_plots k set grid_w = g.w, grid_h = g.h
  from (values ('stall', 12, 10), ('small', 20, 16), ('medium', 28, 20), ('large', 36, 26), ('grand', 48, 34)) as g(tier, w, h)
 where k.tier = g.tier and (k.grid_w <> g.w or k.grid_h <> g.h);

-- every store grows to its building's floor (an open store's building, else the one it was closed in)
update aotd.houses h set grid_w = greatest(h.grid_w, k.grid_w), grid_h = greatest(h.grid_h, k.grid_h)
  from aotd.city_plots k
 where k.prop_id = coalesce(h.property_id, h.closed_property)
   and (h.grid_w < k.grid_w or h.grid_h < k.grid_h);

-- place_fixture as 20261218120000_aotd_mmo.sql made it, with the cap at 120 fixtures a store (was 60)
create or replace function aotd.place_fixture(p_character uuid, p_kind text, p_x int, p_y int, p_rot int default 0) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_h aotd.houses := aotd.my_house(p_character);
  v_c aotd.characters := aotd.mine(p_character, true);
  v_k aotd.fixture_kinds;
  v_f aotd.fixtures;
begin
  select * into v_k from aotd.fixture_kinds where id = p_kind;
  if v_k.id is null then raise exception 'unknown fixture' using errcode = 'PT400'; end if;
  if (select count(*) from aotd.fixtures where house_id = v_h.id) >= 120 then
    raise exception 'the store is full of fixtures' using errcode = 'PT409';
  end if;
  if v_c.gold < v_k.cost then raise exception 'not enough gold' using errcode = 'PT402'; end if;
  insert into aotd.fixtures (house_id, kind, x, y, rot) values (v_h.id, v_k.id, p_x, p_y, coalesce(p_rot, 0)) returning * into v_f;
  update aotd.characters set gold = gold - v_k.cost where id = v_c.id;
  return jsonb_build_object('id', v_f.id, 'kind', v_f.kind, 'x', v_f.x, 'y', v_f.y, 'rot', v_f.rot, 'gold', v_c.gold - v_k.cost);
end;
$$;
revoke all on function aotd.place_fixture(uuid, text, int, int, int) from public, anon;
grant execute on function aotd.place_fixture(uuid, text, int, int, int) to authenticated;
