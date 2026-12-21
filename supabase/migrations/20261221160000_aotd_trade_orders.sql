-- Aisle of the Damned: Trade Orders (Tim, 2026-12-21: "buy goods from a vendor, craft something and vendor it back
-- for more than the goods are worth, so you can level and profit from crafting").
-- 1. Trade Stock: one grade a tier, sold by suppliers through buy_supplies like thread and flux (source 'vendor').
-- 2. Trade Order recipes, one per primary profession and recipe level: stock plus the profession's own supply make a
--    crate (source 'craft', use 'trade'). claim_loot already refuses source 'craft', so crates are only crafted.
-- 3. craft_item makes crates (output_kind 'trade') and holds a crafter to one order per config trade_secs.
-- 4. sell_to_vendor pays a crate's full value (everything else stays at vendor_rate), a little over its stock.
-- The data block is js/items.js, written by tools/gen-trade-orders.mjs; tools/backend-trade.mjs checks it all on
-- PGlite. Character XP for crafting is claimed through claim_loot like a kill's. Safe to run again.

alter table aotd.recipes drop constraint if exists recipes_output_kind_check;
alter table aotd.recipes add constraint recipes_output_kind_check check (output_kind in ('gear', 'consumable', 'trade'));

-- BEGIN GENERATED TRADE ORDERS
insert into aotd.item_defs (id, name, kind, fair, tier, source, use, max_qty) values
  ('bargain_stock', 'Bargain Stock', 'material', 2, 1, 'vendor', 'stock', 10),
  ('bulk_stock', 'Bulk Stock', 'material', 5, 2, 'vendor', 'stock', 10),
  ('wholesale_stock', 'Wholesale Stock', 'material', 9, 3, 'vendor', 'stock', 10),
  ('premium_stock', 'Premium Stock', 'material', 15, 4, 'vendor', 'stock', 10),
  ('import_stock', 'Import Stock', 'material', 24, 5, 'vendor', 'stock', 10),
  ('trade_armorsmith_1', 'Crate of Flimsy Display Breastplates', 'material', 7, 1, 'craft', 'trade', 10),
  ('trade_armorsmith_4', 'Crate of Plain Display Breastplates', 'material', 7, 1, 'craft', 'trade', 10),
  ('trade_armorsmith_7', 'Crate of Sturdy Display Breastplates', 'material', 13, 2, 'craft', 'trade', 10),
  ('trade_armorsmith_10', 'Crate of Decent Display Breastplates', 'material', 14, 2, 'craft', 'trade', 10),
  ('trade_armorsmith_13', 'Crate of Fine Display Breastplates', 'material', 22, 3, 'craft', 'trade', 10),
  ('trade_armorsmith_16', 'Crate of Choice Display Breastplates', 'material', 35, 4, 'craft', 'trade', 10),
  ('trade_armorsmith_19', 'Crate of Superior Display Breastplates', 'material', 35, 4, 'craft', 'trade', 10),
  ('trade_armorsmith_22', 'Crate of Deluxe Display Breastplates', 'material', 54, 5, 'craft', 'trade', 10),
  ('trade_armorsmith_25', 'Crate of Masterly Display Breastplates', 'material', 54, 5, 'craft', 'trade', 10),
  ('trade_weaponsmith_1', 'Crate of Flimsy Practice Blades', 'material', 7, 1, 'craft', 'trade', 10),
  ('trade_weaponsmith_4', 'Crate of Plain Practice Blades', 'material', 7, 1, 'craft', 'trade', 10),
  ('trade_weaponsmith_7', 'Crate of Sturdy Practice Blades', 'material', 13, 2, 'craft', 'trade', 10),
  ('trade_weaponsmith_10', 'Crate of Decent Practice Blades', 'material', 14, 2, 'craft', 'trade', 10),
  ('trade_weaponsmith_13', 'Crate of Fine Practice Blades', 'material', 22, 3, 'craft', 'trade', 10),
  ('trade_weaponsmith_16', 'Crate of Choice Practice Blades', 'material', 35, 4, 'craft', 'trade', 10),
  ('trade_weaponsmith_19', 'Crate of Superior Practice Blades', 'material', 35, 4, 'craft', 'trade', 10),
  ('trade_weaponsmith_22', 'Crate of Deluxe Practice Blades', 'material', 54, 5, 'craft', 'trade', 10),
  ('trade_weaponsmith_25', 'Crate of Masterly Practice Blades', 'material', 54, 5, 'craft', 'trade', 10),
  ('trade_tailor_1', 'Crate of Flimsy Bolt-End Aprons', 'material', 6, 1, 'craft', 'trade', 10),
  ('trade_tailor_4', 'Crate of Plain Bolt-End Aprons', 'material', 6, 1, 'craft', 'trade', 10),
  ('trade_tailor_7', 'Crate of Sturdy Bolt-End Aprons', 'material', 12, 2, 'craft', 'trade', 10),
  ('trade_tailor_10', 'Crate of Decent Bolt-End Aprons', 'material', 13, 2, 'craft', 'trade', 10),
  ('trade_tailor_13', 'Crate of Fine Bolt-End Aprons', 'material', 21, 3, 'craft', 'trade', 10),
  ('trade_tailor_16', 'Crate of Choice Bolt-End Aprons', 'material', 34, 4, 'craft', 'trade', 10),
  ('trade_tailor_19', 'Crate of Superior Bolt-End Aprons', 'material', 34, 4, 'craft', 'trade', 10),
  ('trade_tailor_22', 'Crate of Deluxe Bolt-End Aprons', 'material', 53, 5, 'craft', 'trade', 10),
  ('trade_tailor_25', 'Crate of Masterly Bolt-End Aprons', 'material', 53, 5, 'craft', 'trade', 10),
  ('trade_leatherworker_1', 'Crate of Flimsy Stitched Belts', 'material', 6, 1, 'craft', 'trade', 10),
  ('trade_leatherworker_4', 'Crate of Plain Stitched Belts', 'material', 6, 1, 'craft', 'trade', 10),
  ('trade_leatherworker_7', 'Crate of Sturdy Stitched Belts', 'material', 12, 2, 'craft', 'trade', 10),
  ('trade_leatherworker_10', 'Crate of Decent Stitched Belts', 'material', 13, 2, 'craft', 'trade', 10),
  ('trade_leatherworker_13', 'Crate of Fine Stitched Belts', 'material', 21, 3, 'craft', 'trade', 10),
  ('trade_leatherworker_16', 'Crate of Choice Stitched Belts', 'material', 34, 4, 'craft', 'trade', 10),
  ('trade_leatherworker_19', 'Crate of Superior Stitched Belts', 'material', 34, 4, 'craft', 'trade', 10),
  ('trade_leatherworker_22', 'Crate of Deluxe Stitched Belts', 'material', 53, 5, 'craft', 'trade', 10),
  ('trade_leatherworker_25', 'Crate of Masterly Stitched Belts', 'material', 53, 5, 'craft', 'trade', 10),
  ('trade_alchemist_1', 'Crate of Flimsy Bottled Tonics', 'material', 6, 1, 'craft', 'trade', 10),
  ('trade_alchemist_4', 'Crate of Plain Bottled Tonics', 'material', 6, 1, 'craft', 'trade', 10),
  ('trade_alchemist_7', 'Crate of Sturdy Bottled Tonics', 'material', 12, 2, 'craft', 'trade', 10),
  ('trade_alchemist_10', 'Crate of Decent Bottled Tonics', 'material', 13, 2, 'craft', 'trade', 10),
  ('trade_alchemist_13', 'Crate of Fine Bottled Tonics', 'material', 21, 3, 'craft', 'trade', 10),
  ('trade_alchemist_16', 'Crate of Choice Bottled Tonics', 'material', 34, 4, 'craft', 'trade', 10),
  ('trade_alchemist_19', 'Crate of Superior Bottled Tonics', 'material', 34, 4, 'craft', 'trade', 10),
  ('trade_alchemist_22', 'Crate of Deluxe Bottled Tonics', 'material', 53, 5, 'craft', 'trade', 10),
  ('trade_alchemist_25', 'Crate of Masterly Bottled Tonics', 'material', 53, 5, 'craft', 'trade', 10),
  ('trade_jeweler_1', 'Crate of Flimsy Costume Rings', 'material', 7, 1, 'craft', 'trade', 10),
  ('trade_jeweler_4', 'Crate of Plain Costume Rings', 'material', 7, 1, 'craft', 'trade', 10),
  ('trade_jeweler_7', 'Crate of Sturdy Costume Rings', 'material', 13, 2, 'craft', 'trade', 10),
  ('trade_jeweler_10', 'Crate of Decent Costume Rings', 'material', 14, 2, 'craft', 'trade', 10),
  ('trade_jeweler_13', 'Crate of Fine Costume Rings', 'material', 22, 3, 'craft', 'trade', 10),
  ('trade_jeweler_16', 'Crate of Choice Costume Rings', 'material', 35, 4, 'craft', 'trade', 10),
  ('trade_jeweler_19', 'Crate of Superior Costume Rings', 'material', 35, 4, 'craft', 'trade', 10),
  ('trade_jeweler_22', 'Crate of Deluxe Costume Rings', 'material', 54, 5, 'craft', 'trade', 10),
  ('trade_jeweler_25', 'Crate of Masterly Costume Rings', 'material', 54, 5, 'craft', 'trade', 10),
  ('trade_luthier_1', 'Crate of Flimsy Tin Whistles', 'material', 7, 1, 'craft', 'trade', 10),
  ('trade_luthier_4', 'Crate of Plain Tin Whistles', 'material', 7, 1, 'craft', 'trade', 10),
  ('trade_luthier_7', 'Crate of Sturdy Tin Whistles', 'material', 13, 2, 'craft', 'trade', 10),
  ('trade_luthier_10', 'Crate of Decent Tin Whistles', 'material', 14, 2, 'craft', 'trade', 10),
  ('trade_luthier_13', 'Crate of Fine Tin Whistles', 'material', 22, 3, 'craft', 'trade', 10),
  ('trade_luthier_16', 'Crate of Choice Tin Whistles', 'material', 35, 4, 'craft', 'trade', 10),
  ('trade_luthier_19', 'Crate of Superior Tin Whistles', 'material', 35, 4, 'craft', 'trade', 10),
  ('trade_luthier_22', 'Crate of Deluxe Tin Whistles', 'material', 54, 5, 'craft', 'trade', 10),
  ('trade_luthier_25', 'Crate of Masterly Tin Whistles', 'material', 54, 5, 'craft', 'trade', 10)
on conflict (id) do update set name = excluded.name, kind = excluded.kind, fair = excluded.fair, tier = excluded.tier,
  source = excluded.source, use = excluded.use, max_qty = excluded.max_qty;
insert into aotd.recipes (id, profession, name, level, req_skill, output_kind, output_base, output_id, mats, yields, mat_cost) values
  ('armorsmith:trade:1', 'armorsmith', 'Trade Order: Flimsy Display Breastplates', 1, 0, 'trade', null, 'trade_armorsmith_1', '[{"id":"bargain_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 6),
  ('armorsmith:trade:4', 'armorsmith', 'Trade Order: Plain Display Breastplates', 4, 45, 'trade', null, 'trade_armorsmith_4', '[{"id":"bargain_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 6),
  ('armorsmith:trade:7', 'armorsmith', 'Trade Order: Sturdy Display Breastplates', 7, 90, 'trade', null, 'trade_armorsmith_7', '[{"id":"bulk_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 12),
  ('armorsmith:trade:10', 'armorsmith', 'Trade Order: Decent Display Breastplates', 10, 135, 'trade', null, 'trade_armorsmith_10', '[{"id":"bulk_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 12),
  ('armorsmith:trade:13', 'armorsmith', 'Trade Order: Fine Display Breastplates', 13, 180, 'trade', null, 'trade_armorsmith_13', '[{"id":"wholesale_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 20),
  ('armorsmith:trade:16', 'armorsmith', 'Trade Order: Choice Display Breastplates', 16, 225, 'trade', null, 'trade_armorsmith_16', '[{"id":"premium_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 32),
  ('armorsmith:trade:19', 'armorsmith', 'Trade Order: Superior Display Breastplates', 19, 270, 'trade', null, 'trade_armorsmith_19', '[{"id":"premium_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 32),
  ('armorsmith:trade:22', 'armorsmith', 'Trade Order: Deluxe Display Breastplates', 22, 315, 'trade', null, 'trade_armorsmith_22', '[{"id":"import_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 50),
  ('armorsmith:trade:25', 'armorsmith', 'Trade Order: Masterly Display Breastplates', 25, 360, 'trade', null, 'trade_armorsmith_25', '[{"id":"import_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 50),
  ('weaponsmith:trade:1', 'weaponsmith', 'Trade Order: Flimsy Practice Blades', 1, 0, 'trade', null, 'trade_weaponsmith_1', '[{"id":"bargain_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 6),
  ('weaponsmith:trade:4', 'weaponsmith', 'Trade Order: Plain Practice Blades', 4, 45, 'trade', null, 'trade_weaponsmith_4', '[{"id":"bargain_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 6),
  ('weaponsmith:trade:7', 'weaponsmith', 'Trade Order: Sturdy Practice Blades', 7, 90, 'trade', null, 'trade_weaponsmith_7', '[{"id":"bulk_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 12),
  ('weaponsmith:trade:10', 'weaponsmith', 'Trade Order: Decent Practice Blades', 10, 135, 'trade', null, 'trade_weaponsmith_10', '[{"id":"bulk_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 12),
  ('weaponsmith:trade:13', 'weaponsmith', 'Trade Order: Fine Practice Blades', 13, 180, 'trade', null, 'trade_weaponsmith_13', '[{"id":"wholesale_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 20),
  ('weaponsmith:trade:16', 'weaponsmith', 'Trade Order: Choice Practice Blades', 16, 225, 'trade', null, 'trade_weaponsmith_16', '[{"id":"premium_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 32),
  ('weaponsmith:trade:19', 'weaponsmith', 'Trade Order: Superior Practice Blades', 19, 270, 'trade', null, 'trade_weaponsmith_19', '[{"id":"premium_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 32),
  ('weaponsmith:trade:22', 'weaponsmith', 'Trade Order: Deluxe Practice Blades', 22, 315, 'trade', null, 'trade_weaponsmith_22', '[{"id":"import_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 50),
  ('weaponsmith:trade:25', 'weaponsmith', 'Trade Order: Masterly Practice Blades', 25, 360, 'trade', null, 'trade_weaponsmith_25', '[{"id":"import_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 50),
  ('tailor:trade:1', 'tailor', 'Trade Order: Flimsy Bolt-End Aprons', 1, 0, 'trade', null, 'trade_tailor_1', '[{"id":"bargain_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 5),
  ('tailor:trade:4', 'tailor', 'Trade Order: Plain Bolt-End Aprons', 4, 45, 'trade', null, 'trade_tailor_4', '[{"id":"bargain_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 5),
  ('tailor:trade:7', 'tailor', 'Trade Order: Sturdy Bolt-End Aprons', 7, 90, 'trade', null, 'trade_tailor_7', '[{"id":"bulk_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 11),
  ('tailor:trade:10', 'tailor', 'Trade Order: Decent Bolt-End Aprons', 10, 135, 'trade', null, 'trade_tailor_10', '[{"id":"bulk_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 11),
  ('tailor:trade:13', 'tailor', 'Trade Order: Fine Bolt-End Aprons', 13, 180, 'trade', null, 'trade_tailor_13', '[{"id":"wholesale_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 19),
  ('tailor:trade:16', 'tailor', 'Trade Order: Choice Bolt-End Aprons', 16, 225, 'trade', null, 'trade_tailor_16', '[{"id":"premium_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 31),
  ('tailor:trade:19', 'tailor', 'Trade Order: Superior Bolt-End Aprons', 19, 270, 'trade', null, 'trade_tailor_19', '[{"id":"premium_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 31),
  ('tailor:trade:22', 'tailor', 'Trade Order: Deluxe Bolt-End Aprons', 22, 315, 'trade', null, 'trade_tailor_22', '[{"id":"import_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 49),
  ('tailor:trade:25', 'tailor', 'Trade Order: Masterly Bolt-End Aprons', 25, 360, 'trade', null, 'trade_tailor_25', '[{"id":"import_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 49),
  ('leatherworker:trade:1', 'leatherworker', 'Trade Order: Flimsy Stitched Belts', 1, 0, 'trade', null, 'trade_leatherworker_1', '[{"id":"bargain_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 5),
  ('leatherworker:trade:4', 'leatherworker', 'Trade Order: Plain Stitched Belts', 4, 45, 'trade', null, 'trade_leatherworker_4', '[{"id":"bargain_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 5),
  ('leatherworker:trade:7', 'leatherworker', 'Trade Order: Sturdy Stitched Belts', 7, 90, 'trade', null, 'trade_leatherworker_7', '[{"id":"bulk_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 11),
  ('leatherworker:trade:10', 'leatherworker', 'Trade Order: Decent Stitched Belts', 10, 135, 'trade', null, 'trade_leatherworker_10', '[{"id":"bulk_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 11),
  ('leatherworker:trade:13', 'leatherworker', 'Trade Order: Fine Stitched Belts', 13, 180, 'trade', null, 'trade_leatherworker_13', '[{"id":"wholesale_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 19),
  ('leatherworker:trade:16', 'leatherworker', 'Trade Order: Choice Stitched Belts', 16, 225, 'trade', null, 'trade_leatherworker_16', '[{"id":"premium_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 31),
  ('leatherworker:trade:19', 'leatherworker', 'Trade Order: Superior Stitched Belts', 19, 270, 'trade', null, 'trade_leatherworker_19', '[{"id":"premium_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 31),
  ('leatherworker:trade:22', 'leatherworker', 'Trade Order: Deluxe Stitched Belts', 22, 315, 'trade', null, 'trade_leatherworker_22', '[{"id":"import_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 49),
  ('leatherworker:trade:25', 'leatherworker', 'Trade Order: Masterly Stitched Belts', 25, 360, 'trade', null, 'trade_leatherworker_25', '[{"id":"import_stock","qty":2},{"id":"thread","qty":1}]'::jsonb, 1, 49),
  ('alchemist:trade:1', 'alchemist', 'Trade Order: Flimsy Bottled Tonics', 1, 0, 'trade', null, 'trade_alchemist_1', '[{"id":"bargain_stock","qty":2},{"id":"vial","qty":1}]'::jsonb, 1, 5),
  ('alchemist:trade:4', 'alchemist', 'Trade Order: Plain Bottled Tonics', 4, 45, 'trade', null, 'trade_alchemist_4', '[{"id":"bargain_stock","qty":2},{"id":"vial","qty":1}]'::jsonb, 1, 5),
  ('alchemist:trade:7', 'alchemist', 'Trade Order: Sturdy Bottled Tonics', 7, 90, 'trade', null, 'trade_alchemist_7', '[{"id":"bulk_stock","qty":2},{"id":"vial","qty":1}]'::jsonb, 1, 11),
  ('alchemist:trade:10', 'alchemist', 'Trade Order: Decent Bottled Tonics', 10, 135, 'trade', null, 'trade_alchemist_10', '[{"id":"bulk_stock","qty":2},{"id":"vial","qty":1}]'::jsonb, 1, 11),
  ('alchemist:trade:13', 'alchemist', 'Trade Order: Fine Bottled Tonics', 13, 180, 'trade', null, 'trade_alchemist_13', '[{"id":"wholesale_stock","qty":2},{"id":"vial","qty":1}]'::jsonb, 1, 19),
  ('alchemist:trade:16', 'alchemist', 'Trade Order: Choice Bottled Tonics', 16, 225, 'trade', null, 'trade_alchemist_16', '[{"id":"premium_stock","qty":2},{"id":"vial","qty":1}]'::jsonb, 1, 31),
  ('alchemist:trade:19', 'alchemist', 'Trade Order: Superior Bottled Tonics', 19, 270, 'trade', null, 'trade_alchemist_19', '[{"id":"premium_stock","qty":2},{"id":"vial","qty":1}]'::jsonb, 1, 31),
  ('alchemist:trade:22', 'alchemist', 'Trade Order: Deluxe Bottled Tonics', 22, 315, 'trade', null, 'trade_alchemist_22', '[{"id":"import_stock","qty":2},{"id":"vial","qty":1}]'::jsonb, 1, 49),
  ('alchemist:trade:25', 'alchemist', 'Trade Order: Masterly Bottled Tonics', 25, 360, 'trade', null, 'trade_alchemist_25', '[{"id":"import_stock","qty":2},{"id":"vial","qty":1}]'::jsonb, 1, 49),
  ('jeweler:trade:1', 'jeweler', 'Trade Order: Flimsy Costume Rings', 1, 0, 'trade', null, 'trade_jeweler_1', '[{"id":"bargain_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 6),
  ('jeweler:trade:4', 'jeweler', 'Trade Order: Plain Costume Rings', 4, 45, 'trade', null, 'trade_jeweler_4', '[{"id":"bargain_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 6),
  ('jeweler:trade:7', 'jeweler', 'Trade Order: Sturdy Costume Rings', 7, 90, 'trade', null, 'trade_jeweler_7', '[{"id":"bulk_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 12),
  ('jeweler:trade:10', 'jeweler', 'Trade Order: Decent Costume Rings', 10, 135, 'trade', null, 'trade_jeweler_10', '[{"id":"bulk_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 12),
  ('jeweler:trade:13', 'jeweler', 'Trade Order: Fine Costume Rings', 13, 180, 'trade', null, 'trade_jeweler_13', '[{"id":"wholesale_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 20),
  ('jeweler:trade:16', 'jeweler', 'Trade Order: Choice Costume Rings', 16, 225, 'trade', null, 'trade_jeweler_16', '[{"id":"premium_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 32),
  ('jeweler:trade:19', 'jeweler', 'Trade Order: Superior Costume Rings', 19, 270, 'trade', null, 'trade_jeweler_19', '[{"id":"premium_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 32),
  ('jeweler:trade:22', 'jeweler', 'Trade Order: Deluxe Costume Rings', 22, 315, 'trade', null, 'trade_jeweler_22', '[{"id":"import_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 50),
  ('jeweler:trade:25', 'jeweler', 'Trade Order: Masterly Costume Rings', 25, 360, 'trade', null, 'trade_jeweler_25', '[{"id":"import_stock","qty":2},{"id":"flux","qty":1}]'::jsonb, 1, 50),
  ('luthier:trade:1', 'luthier', 'Trade Order: Flimsy Tin Whistles', 1, 0, 'trade', null, 'trade_luthier_1', '[{"id":"bargain_stock","qty":2},{"id":"varnish","qty":1}]'::jsonb, 1, 6),
  ('luthier:trade:4', 'luthier', 'Trade Order: Plain Tin Whistles', 4, 45, 'trade', null, 'trade_luthier_4', '[{"id":"bargain_stock","qty":2},{"id":"varnish","qty":1}]'::jsonb, 1, 6),
  ('luthier:trade:7', 'luthier', 'Trade Order: Sturdy Tin Whistles', 7, 90, 'trade', null, 'trade_luthier_7', '[{"id":"bulk_stock","qty":2},{"id":"varnish","qty":1}]'::jsonb, 1, 12),
  ('luthier:trade:10', 'luthier', 'Trade Order: Decent Tin Whistles', 10, 135, 'trade', null, 'trade_luthier_10', '[{"id":"bulk_stock","qty":2},{"id":"varnish","qty":1}]'::jsonb, 1, 12),
  ('luthier:trade:13', 'luthier', 'Trade Order: Fine Tin Whistles', 13, 180, 'trade', null, 'trade_luthier_13', '[{"id":"wholesale_stock","qty":2},{"id":"varnish","qty":1}]'::jsonb, 1, 20),
  ('luthier:trade:16', 'luthier', 'Trade Order: Choice Tin Whistles', 16, 225, 'trade', null, 'trade_luthier_16', '[{"id":"premium_stock","qty":2},{"id":"varnish","qty":1}]'::jsonb, 1, 32),
  ('luthier:trade:19', 'luthier', 'Trade Order: Superior Tin Whistles', 19, 270, 'trade', null, 'trade_luthier_19', '[{"id":"premium_stock","qty":2},{"id":"varnish","qty":1}]'::jsonb, 1, 32),
  ('luthier:trade:22', 'luthier', 'Trade Order: Deluxe Tin Whistles', 22, 315, 'trade', null, 'trade_luthier_22', '[{"id":"import_stock","qty":2},{"id":"varnish","qty":1}]'::jsonb, 1, 50),
  ('luthier:trade:25', 'luthier', 'Trade Order: Masterly Tin Whistles', 25, 360, 'trade', null, 'trade_luthier_25', '[{"id":"import_stock","qty":2},{"id":"varnish","qty":1}]'::jsonb, 1, 50)
on conflict (id) do update set profession = excluded.profession, name = excluded.name, level = excluded.level, req_skill = excluded.req_skill,
  output_kind = excluded.output_kind, output_base = excluded.output_base, output_id = excluded.output_id, mats = excluded.mats,
  yields = excluded.yields, mat_cost = excluded.mat_cost;
-- END GENERATED TRADE ORDERS

insert into aotd.config (key, value) values ('trade_secs', '10'::jsonb)   -- js/items.js TRADE.secs
on conflict (key) do update set value = excluded.value;

-- When each character last filled a Trade Order. RLS on, no grants: only craft_item reads it.
create table if not exists aotd.trade_clock (
  character_id  uuid primary key references aotd.characters (id) on delete cascade,
  filled_at     timestamptz not null
);
alter table aotd.trade_clock enable row level security;
revoke all on aotd.trade_clock from public, anon, authenticated;

create or replace function aotd.craft_item(p_character uuid, p_recipe text, p_for_class text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_r aotd.recipes; v_skill int; v_q int; v_qual aotd.quality; v_m jsonb; v_lines int; v_profile text; v_users text[];
  v_new aotd.items; v_def aotd.item_defs; v_up boolean := false; v_slot smallint; v_last timestamptz;
begin
  select * into v_r from aotd.recipes where id = p_recipe;
  if v_r.id is null then raise exception 'unknown recipe' using errcode = 'PT404'; end if;
  v_skill := aotd.skill_of(v_c.id, v_r.profession);
  if v_skill is null then raise exception 'needs %', v_r.profession using errcode = 'PT409'; end if;
  if v_skill < v_r.req_skill then raise exception 'needs skill %', v_r.req_skill using errcode = 'PT409'; end if;
  if v_r.output_kind = 'trade' then
    select filled_at into v_last from aotd.trade_clock where character_id = v_c.id for update;
    if v_last is not null and now() - v_last < make_interval(secs => aotd.cfg('trade_secs')::float8) then
      raise exception 'still filling the last order' using errcode = 'PT429';
    end if;
  end if;
  for v_m in select value from jsonb_array_elements(v_r.mats) loop
    perform aotd.take_stack(v_c.id, v_m ->> 'id', (v_m ->> 'qty')::int);
  end loop;

  v_q := aotd.roll_quality(v_skill, v_r.req_skill);
  select * into v_qual from aotd.quality where q = v_q;
  if v_skill < aotd.cfg('max_craft_skill') and random() < aotd.skill_up_chance('craft', v_skill, v_r.req_skill) then
    update aotd.professions set skill = skill + 1 where character_id = v_c.id and prof = v_r.profession;
    v_up := true;
  end if;

  if v_r.output_kind = 'trade' then
    perform aotd.give_stack(v_c.id, v_r.output_id, v_r.yields);
    select * into v_new from aotd.items where owner_id = v_c.id and container = 'bag' and def_id = v_r.output_id order by id desc limit 1;
    insert into aotd.trade_clock (character_id, filled_at) values (v_c.id, now())
    on conflict (character_id) do update set filled_at = excluded.filled_at;
  elsif v_r.output_kind = 'gear' then
    v_users := aotd.equippers(v_r.output_base);
    v_profile := case when p_for_class = any (v_users) then p_for_class else v_users[1 + floor(random() * cardinality(v_users))::int] end;
    v_lines := (select lines from aotd.rarities where id = v_qual.rarity)
             + case when random() < v_qual.extra then 1 else 0 end
             + case when v_qual.extra2 > 0 and random() < v_qual.extra2 then 1 else 0 end;
    v_new := aotd.give_gear(v_c.id, v_r.output_base,
               case when v_qual.rarity = 'masterwork' then 'Masterwork ' else 'Handmade ' end || v_r.name,
               v_r.level, v_qual.rarity, v_profile,
               aotd.roll_stats(v_r.output_base, v_profile, v_r.level, v_qual.rarity, v_lines, v_qual.mult::float8),
               v_q, left(v_c.name, 24));
  else
    select * into v_def from aotd.item_defs where id = v_r.output_id;
    v_slot := aotd.free_bag_slot(v_c.id);
    if v_slot is null then raise exception 'your bag is full' using errcode = 'PT409'; end if;
    insert into aotd.items (kind, def_id, name, ilvl, rarity, qty, quality, crafter, potency, owner_id, container, slot)
    values ('consumable', v_def.id, v_def.name, v_r.level, case when v_qual.rarity = 'masterwork' then 'masterwork' else 'common' end,
            v_r.yields, v_q, left(v_c.name, 24),
            aotd.jround((v_def.potency_base + v_def.potency_per * v_r.level)::float8 * v_qual.mult::float8), v_c.id, 'bag', v_slot)
    returning * into v_new;
  end if;
  return jsonb_build_object('item', aotd.item_json(v_new), 'quality', v_q, 'skill_up', v_up,
                            'skill', aotd.skill_of(v_c.id, v_r.profession));
end;
$$;

-- A Trade Order crate sells at its full value; everything else at vendor_rate (as before).
create or replace function aotd.sell_to_vendor(p_character uuid, p_item bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c aotd.characters := aotd.mine(p_character, true);
  v_i aotd.items; v_pay bigint; v_trade boolean;
begin
  select * into v_i from aotd.items where id = p_item and owner_id = v_c.id and container = 'bag';
  if v_i.id is null then raise exception 'that item is not in your bag' using errcode = 'PT404'; end if;
  v_trade := v_i.kind = 'material' and exists (select 1 from aotd.item_defs d where d.id = v_i.def_id and d.use = 'trade');
  v_pay := greatest(1, aotd.jround(v_i.value * case when v_trade then 1 else aotd.cfg('vendor_rate')::float8 end));
  delete from aotd.items where id = v_i.id;
  update aotd.characters set gold = least(gold + v_pay, 1000000000000) where id = v_c.id returning * into v_c;
  insert into aotd.sales (house_id, seller_id, buyer_id, kind, item_name, rarity, qty, value, price, paid)
  values (null, v_c.id, null, 'vendor', v_i.name, v_i.rarity, v_i.qty, v_i.value, v_pay, v_pay);
  return jsonb_build_object('paid', v_pay, 'gold', v_c.gold);
end;
$$;
