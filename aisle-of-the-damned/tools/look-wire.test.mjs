// What the others see you wear (js/online.js): the look, and beside it the weapons' tiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeLook, encodeTiers, decodeLook } from '../js/online.js';

const kit = { head: { rarity: 'rare', level: 12 }, main_hand: { weaponType: 'mace', rarity: 'epic', level: 23 }, off_hand: { weaponType: 'shield', rarity: 'common', level: 1 } };

test('a weapon keeps its tier on the way to other players', () => {
  const look = decodeLook(encodeLook(kit), encodeTiers(kit));
  assert.equal(encodeTiers(kit), '5100');
  assert.deepEqual(look.main_hand, { base: 'mace', rarity: 'epic', level: 25 });
  assert.equal(look.off_hand.level, 5);
  assert.equal(look.ranged, undefined);
});
test('a client that sends no tiers, or nonsense, still gets its look drawn', () => {
  for (const t of [undefined, null, '', '9999', '51', 5100, {}]) {
    const look = decodeLook(encodeLook(kit), t);
    assert.deepEqual(look.main_hand, { base: 'mace', rarity: 'epic' });
  }
  assert.equal(encodeTiers(null), '');
});
