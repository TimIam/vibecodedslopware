-- Aisle of the Damned: from stealth, the Shoplifter's Expired Goods is Sweet Dreams (Tim, 2026-12-25: "when you're stealthed,
-- we need to make it a different move completely. Maybe like a sap"). In a field fight: no damage, 2.5 s asleep (the
-- fight's stun, with its usual ward afterwards), and it still does not reveal you. js/field-kits.js SNEAK. Safe to run again.
update aotd.field_moves set damage = 0, effect = 'stun', power = 0, duration = 2.5
 where cls = 'shoplifter' and action = 'expired_goods_hidden';
