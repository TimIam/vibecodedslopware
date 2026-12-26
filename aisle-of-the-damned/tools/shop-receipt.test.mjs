import test from 'node:test';
import assert from 'node:assert/strict';
import * as Shop from '../js/shop.js';
import { makeGood } from '../js/data.js';

for (const kind of ['self-checkout', 'cashier', 'owner', 'return', 'unstaffed']) {
  test('Receipt trigger at ' + kind, () => {
    const shop = Shop.newShop();
    Shop.placeFixture(shop, 'fix_checkout', 3, 3);
    shop.customers.push({
      x: 4, z: 4, id: 1, state: 'pay', t: 0.1, carrying: makeGood('flour_sacks'), paid: 12,
      lane: kind === 'self-checkout' ? 'reg' : 'till', returning: kind === 'return',
    });
    if (kind === 'cashier') shop.cashier = { ...Shop.CASHIERS[0], served: 0 };
    const ctx = { playerAtTill: ['return', 'owner'].includes(kind), selfCheckout: kind === 'self-checkout' };
    Shop.stepShop(shop, 0.05, ctx);
    assert.equal(Shop.chargeCount(shop), 0);
    Shop.stepShop(shop, 0.07, ctx);
    assert.equal(Shop.chargeCount(shop), ['return', 'unstaffed'].includes(kind) ? 0 : 1);
    assert.equal(shop.sales.length, Shop.chargeCount(shop));
    assert.equal(Shop.chargeCount({ ...shop }), 0, 'Reopening saved sales must not print them again');
  });
}
