// Selling fixtures back: the only register stays, everything else goes for half. No browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame } from '../js/game.js';
import * as D from '../js/data.js';
import * as Shop from '../js/shop.js';

test('the only register cannot be sold; one of two can; other fixtures go for half', async () => {
  const G = createGame({ seed: 3 }); await G.start({ name: 'Till', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); G.enter('shop'); G.char.gold = 5000;
  if (!Shop.checkouts(G.shop).length) assert.ok(place('fix_checkout'));
  function place(type) { for (let z = 0; z < G.shop.d; z++) for (let x = 0; x < G.shop.w; x++) { const r = G.placeFixture(type, x, z, 0); if (r.ok) return r.fixture; } return null; }
  const till = Shop.checkouts(G.shop)[0], n = G.shop.fixtures.length, gold = G.char.gold;
  assert.equal(G.canSellFixture(till.id).last, true); assert.equal(G.removeFixture(till.id), false); assert.equal(G.shop.fixtures.length, n); assert.equal(G.char.gold, gold);
  G.shop.maxFixtures = 40; const second = place('fix_checkout'); assert.ok(second, 'room for a second'); const g2 = G.char.gold;
  assert.equal(G.removeFixture(till.id), true); assert.equal(G.char.gold, g2 + Math.floor(D.FIXTURES.fix_checkout.cost / 2)); assert.equal(G.removeFixture(second.id), false);
  const shelf = G.shop.fixtures.find(f => f.type === 'fix_shelf') || place('fix_shelf'); assert.equal(G.canSellFixture(shelf.id).refund, 75); assert.equal(G.removeFixture(shelf.id), true);
  assert.equal(G.canSellFixture(99999).ok, false);
});
