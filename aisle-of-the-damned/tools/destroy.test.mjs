// Destroying an item from the bag, offline and in net.js's offline world. The database's side: tools/backend-destroy.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../js/items.js';
import { rng } from '../js/rng.js';
import { createGame } from '../js/game.js';

const mk = seed => Object.assign(I.makeItem(rng(seed), { base: 'mace', level: 5, rarity: 'rare', profile: 'bouncer' }), { uid: 'g' + seed });
async function start() {
  const g = createGame({ seed: 7 }); await g.start({ name: 'Tidy', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  g.char.bag.slots.fill(null); return g;
}
const rest = g => JSON.stringify([g.char.gold, g.char.xp, g.char.level, g.char.quests, g.buyback.list()]);

test('the whole stack goes, for nothing, and only that one', async () => {
  const g = await start(), s = g.char.bag.slots, a = rest(g);
  const jelly = q => ({ type: 'mat', id: 'slime_jelly', name: 'Slime Jelly', rarity: 'common', qty: q });
  s[1] = mk(1); s[2] = jelly(17); s[3] = jelly(4);
  assert.ok((await g.destroyItem(s[2])).ok);
  assert.equal(s[2], null); assert.equal(s[1].uid, 'g1'); assert.equal(s[3].qty, 4);
  assert.equal(rest(g), a, 'no gold, XP, quest credit or buy back'); assert.match(g.log.at(-1).msg, /destroyed Slime Jelly ×17/);
});
test('it follows the item that was agreed to, not the slot', async () => {
  const g = await start(), s = g.char.bag.slots, bad = s[0] = mk(2), good = s[5] = mk(3);
  g.moveBag(0, 5);                                                   // swapped while the question was open
  assert.ok((await g.destroyItem(bad)).ok); assert.equal(s[0], good); assert.equal(s[5], null);
  assert.equal((await g.destroyItem(bad)).ok, false); assert.equal(s[0], good); assert.match(g.log.at(-1).msg, /no longer in your bag/);
});
test('not while down', async () => {
  const g = await start(), it = g.char.bag.slots[0] = mk(4); g.hero.alive = false;
  assert.equal((await g.destroyItem(it)).ok, false); assert.equal(g.char.bag.slots[0], it);
});
test("net.js's offline world keeps the server's rules", async () => {
  const { offlineNet } = await import('../js/net.js'), net = offlineNet({ getItem: () => null, setItem() { } }); await net.signIn();
  const { server } = await net.joinServer('pve'), me = (await net.createCharacter(server.id, 'Lodger', 'hearthfolk', 'bouncer')).character.id;
  let W = net._world(), it = Object.values(W.items).find(i => i.owner_id === me); const gold = W.chars[me].gold, sales = W.sales.length;
  it.container = 'equip'; await assert.rejects(net.destroyItem(me, it.id), /not in your bag/); W = net._world(); it = W.items[it.id]; assert.ok(it);   // a refusal puts the saved world back
  it.container = 'bag'; it.slot = 2; assert.equal((await net.destroyItem(me, it.id)).destroyed, it.id); W = net._world();
  assert.equal(W.items[it.id], undefined); assert.equal(W.chars[me].gold, gold); assert.equal(W.sales.length, sales); assert.deepEqual((await net.buybackList(me)).items, []);
  await assert.rejects(net.destroyItem(me, it.id), /not in your bag/);
});
