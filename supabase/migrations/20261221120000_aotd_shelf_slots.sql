-- Aisle of the Damned: fixture slots match the game's (js/data.js FIXTURES).
-- The game has always drawn a shelf with 8 slots that takes gear as well as goods, a fridge with 6 and a bulk bin
-- with 4, while the server allowed 6 (goods only), 4 and 2, so online stores showed fewer slots than offline ones.
-- Raising the server's counts keeps every listing where it is (slots only grow).
update aotd.fixture_kinds k set slots = v.slots, accepts = v.accepts
  from (values ('shelf', 8, 'any'), ('fridge', 6, 'goods'), ('bin', 4, 'goods')) as v(id, slots, accepts)
 where k.id = v.id;
