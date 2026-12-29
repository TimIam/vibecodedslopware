// The agents' crafting orders: the rules (js/commission.js), net.js's offline world playing the server, and js/commission-play.js.
// The real server is played in tools/backend-commission.mjs, the window in tools/commission-check.mjs.
//   node --test tools/commission.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../js/items.js';
import { COMMISSION, PROFS, SLOTS, slotsOf, orderAt, turnAt, ordersAt, orderOf, worthOf, payFor, dayOfOrders, orderXp, orderLine, thing, matCost, fits } from '../js/commission.js';
import { AGENT } from '../js/agent-trade.js';
import { offlineNet, fairValue } from '../js/net.js';
import { createCast, seats } from '../js/agents.js';
import { attachCommissions, WAYS } from '../js/commission-play.js';
import { newProfessions } from '../js/crafting.js';

const T0 = 1798500000, H = 3600;
test('every profession that has recipes has work at every skill, at any hour', () => {
  assert.deepEqual([...new Set(I.RECIPES.filter(r => !r.trade).map(r => r.profession))].sort(), [...PROFS].sort());
  for (const server of [1, 3, 12]) for (let h = 0; h < 48; h += 3) {
    const l = ordersAt(server, T0 + h * H); assert.equal(l.length, PROFS.length * SLOTS); assert.equal(new Set(l.map(o => o.key)).size, l.length);
    for (const p of PROFS) {
      const mine = l.filter(o => o.prof === p), can = s => mine.filter(o => o.skill <= s).length;
      assert.ok(can(0) >= (p === 'cooking' ? 1 : 3) && can(15) >= 3, `${p}: a beginner has three`); assert.equal(new Set(mine.filter(o => o.skill <= 15).map(o => o.recipe)).size, mine.filter(o => o.skill <= 15).length, `${p}: and not twice the same`);
      const bands = p === 'cooking' ? [0, 60, 120, 180, 240] : I.RECIPE_LEVELS.map(I.recipeSkill); bands.forEach((b, i) => assert.ok(mine.some(o => o.skill >= b && o.skill < (bands[i + 1] ?? 999)), `${p} at ${b}`));
      const avg = f => { const x = mine.filter(f); return x.reduce((s, o) => s + o.pay, 0) / x.length; }; assert.ok(avg(o => o.slot > 7) > avg(o => o.slot < 3) * 2, `${p}: better work pays better`);
    }
  }
});
test('an order is what its key says, stands for its time and nothing else', () => {
  for (const o of ordersAt(3, T0)) {
    const r = I.RECIPE[o.recipe], [lo, hi] = slotsOf(o.prof)[o.slot]; assert.ok(o.start <= T0 && T0 < o.end && o.end - o.start === COMMISSION.span); assert.ok(r.reqSkill >= lo && r.reqSkill <= hi && r.reqSkill === o.skill && !r.trade && !r.siege);
    assert.deepEqual(orderOf(3, o.key), o); assert.notEqual(turnAt(3, o.prof, o.slot, o.end), turnAt(3, o.prof, o.slot, o.end - 1)); assert.equal(turnAt(3, o.prof, o.slot, o.start), turnAt(3, o.prof, o.slot, T0));
    assert.ok(o.qty % (r.yields || 1) === 0 && o.qty >= 1 && o.qty <= 6); if (o.cls) assert.ok(I.equippersOf(I.BASE[o.item]).includes(o.cls)); assert.ok(o.kind === 'gear' ? [94, 96].includes(o.quality) && (o.slot > 2 || o.quality === 94) : o.quality === 0);
  }
  for (const k of ['', null, 'mining:0:5', 'tailor:11:5', 'tailor:0:x', 'tailor:0:5:6']) assert.equal(orderOf(3, k), null);
  assert.notDeepEqual(ordersAt(3, T0).map(o => o.recipe), ordersAt(4, T0).map(o => o.recipe));
});
test('the pay: over the materials, a vendor and an agent, whatever you hand in; never over double', () => {
  let s = 1; const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (let turn = 62000; turn < 62030; turn++) for (const p of PROFS) for (let slot = 0; slot < SLOTS; slot++) {
    const o = orderAt(3, p, slot, turn), rec = I.RECIPE[o.recipe], mats = matCost(rec) * o.qty / (rec.yields || 1); assert.ok(o.pay > mats * 1.2, `${o.key} ${o.pay} for ${mats}`);
    const made = I.craft(rec, { name: 'Ann', primary: p, primarySkill: 500, secondary: { cooking: 300 } }, r, { forClass: o.cls }).item, row = { kind: made.type, def: made.id, base: made.base, level: made.level, rarity: made.rarity, quality: made.quality, stats: made.stats, crafter: made.crafter, qty: o.qty };
    assert.equal(worthOf(row), fairValue(row), o.name); if (o.kind !== 'dish') assert.equal(row.level, o.level);
    const worth = worthOf(row), pay = payFor(o, worth); assert.ok(pay >= o.pay && pay <= o.pay * COMMISSION.best);
    assert.ok(pay > Math.round(worth * I.VENDOR_RATE), 'more than a vendor'); if (row.rarity !== 'masterwork') assert.ok(pay > Math.floor(worth * AGENT.buyWanted / 100), `${o.name}: more than an agent (${pay}, ${worth})`);
    assert.equal(fits(o, row, 'Ann'), (row.quality || 0) >= o.quality); if (o.kind !== 'dish') assert.ok(!fits(o, row, 'Bob') && !fits(o, { ...row, crafter: null }, 'Ann') && !fits(o, { ...row, level: row.level + 3 }, 'Ann'));
  }
});
test('a day has an end', () => {
  assert.deepEqual(dayOfOrders({ level: 1, skill: 0, done: [] }), { most: 6, left: 6, gold: 550, gold_left: 550 }); assert.deepEqual(dayOfOrders({ level: 25, skill: 500, done: Array(11).fill(700) }), { most: 11, left: 0, gold: 6550, gold_left: 0 });
  for (let L = 1; L < 25; L++) assert.ok(orderXp({ level: L }, L) > 0 && orderXp({ level: 1 }, L) <= orderXp({ level: L }, L)); assert.equal(orderXp({ level: 25 }, 25), 0);
});
test('what they say', () => {
  for (const o of ordersAt(3, T0)) for (const c of ['chat', 'ask', 'thanks']) for (const x of [0, 0.5, 0.99]) { const t = orderLine(c, o, () => x); assert.ok(t.length < 200 && !/undefined|NaN|null/.test(t), t); if (c !== 'thanks') assert.ok(t.includes(o.name) && t.includes(`${o.pay}g`)); }
  assert.ok(orderLine('tip', { tip: 5 }, () => 0).includes('5g'));
});

async function world(name = 'Ann', num = 3) {
  const net = offlineNet({ getItem: () => null, setItem() { } }); await net.signIn(); const { server } = await net.joinServer('pve', num), c = (await net.createCharacter(server.id, name, 'hearthfolk', 'bouncer')).character, W = net._world(); await net.heartbeat(c.id, [0, 0, 0], 'town'); W.chars[c.id].gold = 100;
  const make = async (o, n = 1) => { let r; for (let k = 0; k < n; k++) { for (const m of I.RECIPE[o.recipe].mats) { const id = ++W.seq, used = Object.values(W.items).filter(i => i.owner_id === c.id && i.container === 'bag').map(i => i.slot); W.items[id] = { id, kind: 'material', def: m.id, name: m.id, level: 1, rarity: 'common', qty: m.qty, stats: {}, owner_id: c.id, container: 'bag', slot: [...Array(25).keys()].find(s => !used.includes(s)) }; } r = await net.craftItem(c.id, o.recipe, o.cls); } return r.item; };
  return { net, c, W, make, server };
}
test('offline the little server keeps the same rules', async () => {
  const { net, c, W, make } = await world(), now = Math.floor(Date.now() / 1000), all = ordersAt(3, now), of = (p, s) => all.find(o => o.prof === p && o.slot === s), o = of('tailor', 0), gold = () => W.chars[c.id].gold;
  await assert.rejects(net.commissionTake(c.id, o.key), /needs tailor/); await net.learnProfession(c.id, 'tailor'); await assert.rejects(net.commissionTake(c.id, of('tailor', 5).key), /needs skill/); await assert.rejects(net.commissionTake(c.id, `tailor:0:${+o.key.split(':')[2] - 1}`), /no longer open/);
  const b = await net.commissionTake(c.id, o.key); assert.deepEqual([b.jobs.length, b.jobs[0].key, b.day.left], [1, o.key, 6]);
  const it = await make(o); W.items[it.id].crafter = 'Bob'; await assert.rejects(net.commissionDeliver(c.id, o.key, [{ id: it.id, qty: 1 }]), /own work/); assert.ok(W.items[it.id]); W.items[it.id].crafter = 'Ann'; await assert.rejects(net.commissionDeliver(c.id, o.key, []), /name what/);
  const g = gold(), d = await net.commissionDeliver(c.id, o.key, [{ id: it.id, qty: 1 }]); assert.equal(gold() - g, d.pay + d.tip); assert.ok(!W.items[it.id] && d.pay >= o.pay && d.xp > 0); assert.ok((await net.commissionDeliver(c.id, o.key, [{ id: it.id, qty: 1 }])).again); assert.equal(gold() - g, d.pay + d.tip);
  await assert.rejects(net.commissionTake(c.id, o.key), /have filled/);
  await net.learnProfession(c.id, 'cooking'); const stew = of('cooking', 0); await net.commissionTake(c.id, stew.key); const pot = await make(stew, stew.qty); W.cooked[c.id][stew.item] = 0; await assert.rejects(net.commissionDeliver(c.id, stew.key, [{ id: pot.id, qty: stew.qty }]), /own cooking/);
  W.cooked[c.id][stew.item] = stew.qty; assert.ok((await net.commissionDeliver(c.id, stew.key, [{ id: pot.id, qty: stew.qty }])).done);
  const plain = await world('Bea', 1); await assert.rejects(plain.net.commissionBoard(plain.c.id), /nobody is asking/);
});

// ---- js/commission-play.js on the offline world
async function rig(people = 1) {
  const w = await world(), said = [], told = [], cast = createCast(3); let at = null, t = Date.now();
  const G = { grown: 0, server: { id: 3 }, mode: 'town', time: 0, char: { name: 'Ann', cls: 'bouncer', level: 1, gold: 100, xp: 0, flags: {}, prof: newProfessions('Ann'), bag: { slots: Array(25).fill(null), protected: [] } }, hero: { x: 0, z: 0, alive: true }, inCombat: () => false, nearSmith: () => G.smith, counts: () => ({}),
    interactables: () => [{ kind: 'smithy', x: 50, z: 0 }], trade: { unfit: () => null, on: null, asks: [] }, agents: { on: true, list: () => cast.slice(0, seats(people)).map(a => ({ ...a, level: a.level + G.grown })), get: id => ({ a: { ...cast.find(a => a.id === id), base: cast.find(a => a.id === id).level } }), whereIs: id => (at === id ? { x: 2, z: 0 } : null), tradeSay: (id, m) => told.push([id, m]), idleNear: (d, f) => (at && f(at) ? { id: at } : null) } };
  const Net = { hasServerCharacter: () => true, isOnline: () => false, trade: async (fn, ...a) => { try { return { ok: true, data: await w.net[fn](w.c.id, ...a) }; } catch (e) { return { ok: false, status: e.status, error: `${e.status} ${e.message}` }; } } };
  const C = attachCommissions(G, { say: m => said.push(m), Net, gainXp: n => { G.char.xp += n; }, canOffer: it => it.netId != null, now: () => t, random: () => 0, every: () => 0 }); C.start(); await C.refresh();
  return { ...w, G, C, said, told, cast, near: id => { at = id; }, pass: ms => { t += ms; } };
}
test('each order has a buyer it fits, and nobody asks for everything', async () => {
  for (const people of [1, 40, 100]) { const { C } = await rig(people), l = C.all(), n = {}; assert.equal(l.length, PROFS.length * SLOTS); for (const o of l) { n[o.who.id] = (n[o.who.id] || 0) + 1; if (o.cls && people < 50) assert.equal(o.who.cls, o.cls); if (people === 1 && o.level < 25) assert.ok(o.who.level >= o.level, `${o.name} for level ${o.who.level}`); } if (people === 1) assert.ok(Math.max(...Object.values(n)) <= 3, JSON.stringify(n)); }
});
test('an agent that has gained levels with one player asks the same of everybody', async () => {
  const a = await rig(), b = await rig(); b.G.grown = 4; b.C.start(); assert.deepEqual(a.C.all().map(o => o.who.id), b.C.all().map(o => o.who.id)); assert.equal(b.C.all()[0].who.level, a.C.all()[0].who.level + 4);
});
test('take, make, hand over: the thing goes only when you say so, and only near the buyer or a supplier', async () => {
  const R = await rig(), { C, G, W, c, net } = R; assert.equal(C.reach(C.all()[0]), 'other'); assert.equal(C.chat(), null, 'nobody asks who cannot');
  await net.learnProfession(c.id, 'tailor'); G.char.prof.primary = 'tailor'; const o = C.list().find(o => o.prof === 'tailor' && o.slot === 0); assert.equal(C.reach(o), 'can'); assert.ok(await C.take(o.key)); const j = C.job(o.key); assert.equal(j.who.id, o.who.id); assert.equal(C.list().some(x => x.key === o.key), false);
  assert.equal(C.pin(C.pinId(o.key)).goal, undefined); assert.equal(C.rows()[0].done, false); assert.equal(await C.deliver(o.key), false); assert.match(R.said.at(-1), /Take it to/);
  const row = await R.make(o); G.char.bag.slots[3] = { type: 'gear', base: row.base, level: row.level, rarity: row.rarity, quality: row.quality, stats: row.stats, crafter: row.crafter, name: row.name, netId: row.id, qty: 1 };
  assert.equal(C.rows()[0].done, true); assert.equal(C.pin(C.pinId(o.key)).goal.x, 50, 'the supplier'); assert.equal(await C.deliver(o.key), false); assert.ok(G.char.bag.slots[3]); R.near(o.who.id); assert.equal(C.pin(C.pinId(o.key)).goal.x, 2, 'the buyer'); assert.equal(C.from(o.who.id)[0].key, o.key);
  const gold = G.char.gold, pay = C.pick(j).pay; assert.ok(await C.deliver(o.key)); assert.equal(G.char.bag.slots[3], null); assert.ok(G.char.gold >= gold + pay && G.char.gold === W.chars[c.id].gold); assert.ok(G.char.xp > 0 && R.told.length === 1); assert.equal(C.jobs().length, 0); assert.equal(C.pin(C.pinId(o.key)), null);
});
test('asking: in trade chat, and now and then somebody beside you; the line opens the order', async () => {
  const R = await rig(), { C, G, net, c } = R; await net.learnProfession(c.id, 'luthier'); G.char.prof.primary = 'luthier'; const a = C.chat(), who = R.cast.find(q => q.id === a.id), key = C.keyOf(`[Trade] ${who.name}: ${a.text}`); assert.equal(C.find(key).prof, 'luthier'); assert.ok(C.find(key).skill <= COMMISSION.soon); assert.equal(C.keyOf(`[Trade] ${who.name}: hello`), null);
  const o = C.list().find(o => o.prof === 'luthier' && o.slot === 1); R.near(o.who.id); C.tick(); assert.equal(R.told.length, 0); R.pass(WAYS.first[1] * 1000 + 1000); C.tick(); assert.equal(R.told.length, 1); assert.ok(C.keyOf(`[Say] ${o.who.name}: ${R.told[0][1]}`)); for (let i = 0; i < 60; i++) { R.pass(10e3); C.tick(); } assert.equal(R.told.length, 1, 'no nagging'); R.pass(WAYS.ask[1] * 1000); G.inCombat = () => true; G.trade.unfit = () => ['fight', '']; C.tick(); assert.equal(R.told.length, 1, 'nor in a fight');
});
