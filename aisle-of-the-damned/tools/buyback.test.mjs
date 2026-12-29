// Buying back what you sold to a shopkeeper, offline and against a stand-in server (js/buyback.js). The database's
// side is checked by tools/backend-buyback.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../js/items.js';
import { rng } from '../js/rng.js';
import { createGame } from '../js/game.js';
import { attachBuyback, remember, fresh, homeSlot, newBook, owedUnits, soldUnits, boughtUnits, KEEP } from '../js/buyback.js';

const mk = (seed, o = {}) => Object.assign(I.makeItem(rng(seed), { base: 'mace', level: 5, rarity: 'rare', profile: 'bouncer' }), { uid: 'g' + seed, crafter: 'Someone', lootedBy: 'Tess' }, o);
async function start(seed = 7) {
  const g = createGame({ seed }); await g.start({ name: 'Seller', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  g.nearVendor = () => true; g.char.gold = 100; g.char.bag.slots.fill(null); return g;
}
const book = g => JSON.stringify([g.char.gold, g.char.xp, g.char.level, g.char.bag.slots]);
const last = g => g.log.at(-1).msg;

test('the list: newest first, twelve, seven days', () => {
  let rows = []; for (let i = 0; i < 15; i++) rows = remember(rows, { id: i, item: {}, price: 1, at: 1000 + i }, 2000);
  assert.deepEqual(rows.map(r => r.id), [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3]); assert.equal(rows.length, KEEP);
  assert.equal(fresh(rows, 1010 + 7 * 864e5).length, 4);
  assert.deepEqual([[[null, 1], 0], [[1, null], 0], [[1, 1], 0], [[1, null], 9]].map(([slots, was]) => homeSlot({ slots }, was)), [0, 1, -1, 1]);
});
test('the very same item for exactly what was paid, whole stacks unmerged, round and round for nothing', async () => {
  const g = await start(), s = g.char.bag.slots;
  s[4] = mk(1); s[6] = { uid: 'j', type: 'mat', id: 'slime_jelly', name: 'Slime Jelly', rarity: 'common', qty: 17 };
  const a = book(g), sword = s[4], text = JSON.stringify(sword);
  for (let i = 0; i < 20; i++) {
    const p1 = g.sellToVendor(4), p2 = g.sellToVendor(6); assert.equal(g.char.gold, 100 + p1 + p2);
    const l = g.buyback.list(); assert.deepEqual(l.map(r => [r.id, r.price]), [['j', p2], ['g1', p1]]);
    assert.ok((await g.buyback.buy('g1')).ok); assert.ok((await g.buyback.buy('j')).ok);
    assert.equal(book(g), a);
  }
  assert.equal(JSON.stringify(s[4]), text); assert.deepEqual(g.buyback.list(), []);
});
test('no gold, no room, no shopkeeper, gone: a clear word and nothing moves', async () => {
  const g = await start(); g.char.bag.slots[0] = mk(2); g.sellToVendor(0);
  const no = async (re) => { const a = book(g), n = g.buyback.list().length, r = await g.buyback.buy('g2'); assert.equal(r.ok, false); assert.match(last(g), re); assert.equal(book(g), a); assert.equal(g.buyback.list().length, n); };
  const gold = g.char.gold; g.char.gold = 0; await no(/You need \d+g to buy that back\. You have 0g/); g.char.gold = gold;
  for (let i = 0; i < g.char.bag.slots.length; i++) g.char.bag.slots[i] = mk(100 + i); await no(/bag is full/); g.char.bag.slots[3] = null;
  g.nearVendor = () => false; await no(/Move back to the shopkeeper/); g.nearVendor = () => true;
  const both = await Promise.all([g.buyback.buy('g2'), g.buyback.buy('g2')]); assert.deepEqual(both.map(r => r.ok), [true, false]);
  assert.equal(g.char.bag.slots.filter(i => i?.uid === 'g2').length, 1); assert.match(last(g), /no longer has that/);
});
test('the list is in the save: it is there after logging out', async () => {
  const g = await start(); g.char.bag.slots[0] = mk(3); const price = g.sellToVendor(0), save = JSON.parse(JSON.stringify(g.snapshot()));
  assert.deepEqual(save.buyback.map(r => [r.item.uid, r.item.crafter, r.price]), [['g3', 'Someone', price]]);
});
test('an unidentified mushroom comes back sealed with the same kind', async () => {
  const g = await start(), it = { uid: 'm', type: 'mat', id: I.UNIDENTIFIED, name: 'Unidentified Mushroom', rarity: 'common', qty: 1, spore: 'sealed-kind' };
  g.char.bag.slots[0] = it; g.sellToVendor(0); assert.ok((await g.buyback.buy('m')).ok); assert.equal(g.char.bag.slots[0].spore, 'sealed-kind');
});
test('the same goods count once for a story, however often they go round, split or merged', () => {
  const b = newBook(), jelly = q => ({ type: 'mat', id: 'j', qty: q }); let counted = 0;
  const sell = q => { const it = jelly(q), s = owedUnits(b, it); counted += q - s; soldUnits(b, it, s, q - s); };
  sell(3); for (let i = 0; i < 9; i++) { boughtUnits(b, jelly(3)); sell(3); } assert.equal(counted, 3);
  boughtUnits(b, jelly(3)); sell(1); sell(2); assert.equal(counted, 3); sell(2); assert.equal(counted, 5);
  const c = newBook(); soldUnits(c, jelly(4), 0, 0); boughtUnits(c, jelly(4)); assert.equal(owedUnits(c, jelly(4)), 0, 'a sale no story counted does not use up the goods');
});
test('online: the server moves it; its answers are said, and a server without it hides the page', async () => {
  const says = [], calls = [], G = { char: { gold: 50, bag: { slots: [null, null] } }, hero: { alive: true }, time: 0, nearVendor: () => true, syncServer: async () => { calls.push('sync'); return { ok: true }; } };
  let list = { ok: true, rows: [{ id: 9, item: { name: 'Mace', type: 'gear', netId: 9 }, price: 20, at: 5 }] }, answer = { ok: true };
  const Net = { isOnline: () => true, buybackList: async () => { calls.push('list'); return list; }, buyBack: async id => { calls.push('buy ' + id); return answer; } };
  const B = attachBuyback(G, { say: m => says.push(m), Net, flushClaim: async () => { }, storyEvt: () => [], now: () => 10 });
  B.sold({ name: 'Mace', type: 'gear', netId: 9 }, 20, 0, Promise.resolve({ ok: true, data: { buyback: true } }));
  await new Promise(r => setTimeout(r, 5)); assert.equal(B.list().length, 1);
  answer = { ok: false, error: '402 Not enough gold.' }; assert.equal((await B.buy(9)).ok, false); assert.equal(says.at(-1), 'Not enough gold.'); await new Promise(r => setTimeout(r, 5));
  answer = { ok: true }; const two = await Promise.all([B.buy(9), B.buy(9)]); assert.deepEqual(two.map(r => r.ok), [true, false]);
  assert.equal(calls.filter(c => c === 'buy 9').length, 2, 'one refused, one bought'); assert.equal(calls.at(-1), 'sync'); assert.equal(G.char.gold, 50, 'gold comes from the server');
  assert.equal(G.buying, false); assert.equal(G.char.buyback, undefined);
  B.sold({ name: 'Mace', type: 'gear', netId: 9 }, 20, 0, Promise.resolve({ ok: true, data: { buyback: false } })); await new Promise(r => setTimeout(r, 5)); assert.match(says.at(-1), /will not keep it/);
  list = { ok: false, missing: true, status: 404 }; await B.refresh(); assert.equal(B.on(), false); const n = calls.length; await B.refresh(); assert.equal(calls.length, n);
});
test("net.js's offline world keeps the server's rules", async () => {
  const { offlineNet } = await import('../js/net.js'), net = offlineNet({ getItem: () => null, setItem() { } }); await net.signIn();
  const { server } = await net.joinServer('pve'), me = (await net.createCharacter(server.id, 'Lodger', 'hearthfolk', 'bouncer')).character.id, W = net._world();
  const it = Object.values(W.items).find(i => i.owner_id === me && i.container === 'bag') || Object.assign(Object.values(W.items).find(i => i.owner_id === me), { container: 'bag', slot: 2 });
  const was = JSON.stringify({ ...it }), gold = W.chars[me].gold, sales = W.sales.length, { paid, buyback } = await net.sellToVendor(me, it.id);
  assert.equal(buyback, true); assert.deepEqual((await net.buybackList(me)).items.map(x => [x.item.id, x.price]), [[it.id, paid]]);
  W.chars[me].gold = paid - 1; await assert.rejects(net.buyBack(me, it.id), /Not enough gold/); W.chars[me].gold = gold + paid;
  const r = await net.buyBack(me, it.id); assert.equal(r.gold, gold); assert.equal(JSON.stringify(W.items[it.id]), was); assert.equal(W.sales.length, sales);
  await assert.rejects(net.buyBack(me, it.id), /no longer has that/);
});
