// Trading: the rules agents trade by (js/agent-trade.js), net.js's offline world playing the server, and js/trade.js against a
// stand-in server. The real one is played in tools/backend-swap.mjs, the window in tools/trade-check.mjs.
//   node --test tools/trade.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENT, agentStock, agentTerms, agentAnswer, agentWants, dayOf } from '../js/agent-trade.js';
import { offlineNet, fairValue, loadQuestDefs } from '../js/net.js';
import { attachTrade, TRADE } from '../js/trade.js';
import { tradeLine, barter } from '../js/agent-talk.js';
import { TRADES, stock as counter } from '../js/market.js';
import { MATERIALS } from '../js/items.js';
import { ZONES } from '../js/world.js';
import { CLASSES } from '../js/classes.js';

test('nothing can be bought anywhere to sell to an agent at a profit', () => {
  for (const cls of Object.keys(CLASSES)) for (const level of [1, 9, 17, 25]) for (let a = 0; a < 127; a += 7) for (const s of agentStock(3, a, '2026-12-27', { level, cls })) {
    assert.equal(s.item.fair, fairValue(s.item)); assert.ok(s.price * 100 >= s.item.fair * AGENT.sell, s.key); assert.ok(Math.floor(s.item.fair * AGENT.buyWanted / 100) < s.price / 2, s.key + ' cannot be sold back');
    if (s.item.kind === 'gear') assert.ok(s.item.level <= level && s.item.profile === cls);
  }
  for (const z of ZONES) for (const t of Object.keys(TRADES)) for (const s of counter(t, z.levels)) {
    const it = s.item, fair = fairValue({ kind: { gear: 'gear', mat: 'material', good: 'goods', consumable: 'consumable' }[it.type], def: it.id, base: it.base, level: it.level, rarity: it.rarity, quality: it.quality, stats: it.stats, qty: 1 });
    assert.ok(s.price > fair * AGENT.buyWanted / 100, `${t} ${s.key}`);
  }
  assert.equal(agentWants({ kind: 'material', def: Object.values(MATERIALS).find(m => m.use === 'trade').id }), false); assert.equal(agentWants({ kind: 'material', def: 'unidentified_mushroom' }), false); assert.equal(agentWants({ kind: 'goods', def: 'truffles' }), true);
});
test('what an agent says to an offer', () => {
  const t = { after: 'goods', purse: 40, gold_left: 60, deals_left: 5, stock: [{ key: 'k', price: 30 }, { key: 'gone', price: 5, sold: true }] }, good = fair => ({ kind: 'goods', def: 'truffles', name: 'T', fair }), say = o => { const r = agentAnswer(t, o); return [r.code, r.n, r.pay]; };
  assert.deepEqual(say({}), ['empty', 0, 0]); assert.deepEqual(say({ gold: 5 }), ['gift', 0, 0]); assert.deepEqual(say({ want: ['k'] }), ['short', 30, 0]); assert.deepEqual(say({ want: ['k'], gold: 30 }), ['yes', 0, 0]); assert.deepEqual(say({ want: ['k'], gold: 31 }), ['over', 30, 0]);
  assert.deepEqual(say({ items: [good(80)] }), ['yes', 36, 36]); assert.deepEqual(say({ items: [good(80)], want: ['k'] }), ['yes', 6, 6]); assert.deepEqual(say({ items: [good(20)], want: ['k'] }), ['short', 21, 0]);
  assert.deepEqual(say({ items: [good(100)] }), ['purse', 40, 0]); assert.deepEqual(say({ items: [good(200)] }), ['day', 60, 0]); assert.deepEqual(say({ items: [good(1)] }), ['worthless', 0, 0]); assert.deepEqual(say({ want: ['gone'] }), ['sold', 0, 0]); assert.deepEqual(say({ want: ['k', 'k'], gold: 60 }), ['sold', 0, 0]);
  for (const code of ['yes', 'short', 'over', 'gift', 'worthless', 'junk', 'purse', 'day', 'deals', 'sold', 'nogold', 'changed', 'hello', 'ask', 'pass', 'thanks', 'bye']) for (const r of [0, 0.99]) for (const n of [0, 7]) { const s = tradeLine(code, { n, pay: n, name: 'Crate', after: 'gear', hero: 'Ann' }, () => r); assert.ok(s && !/undefined|NaN/.test(s), code + ': ' + s); }
  for (const k of ['chat', 'meet']) for (let i = 0; i < 30; i++) for (const [who, text] of barter(k, 'Ann', 'Bob', Math.random)) assert.ok((who === 0 || who === 1) && !/undefined|NaN/.test(text), text);
});
test("offline: net.js's own world keeps the same books", async () => {
  await loadQuestDefs?.(); const net = offlineNet({ getItem: () => null, setItem() { } }); await net.signIn();
  const { server } = await net.joinServer('pve', 3), c = (await net.createCharacter(server.id, 'Ann', 'hearthfolk', 'bouncer')).character, W = net._world(); await net.heartbeat(c.id, [0, 0, 0], 'town'); W.chars[c.id].gold = 500;
  const add = (def, qty) => { const id = ++W.seq; W.items[id] = { id, kind: 'goods', def, name: def, level: 1, rarity: 'common', qty, stats: {}, owner_id: c.id, container: 'bag', slot: id % 25 }; return id; };
  const t = await net.agentTrade(c.id, 5); assert.deepEqual(t.stock, agentTerms(3, 5, dayOf(Date.now()), { level: 1, cls: 'bouncer' }).stock); const s = t.stock[0], buy = { want: [s.key], gold: s.price, key: 'key-00001', pay: 0 };
  const a = await net.agentDeal(c.id, 5, buy), b = await net.agentDeal(c.id, 5, buy); assert.ok(a.done && b.again); assert.equal(W.chars[c.id].gold, 500 - s.price); assert.equal((await net.agentDeal(c.id, 5, { ...buy, key: 'key-00002' })).code, 'sold');
  let got = 0; for (let k = 6; k < 30; k++) { const id = add('truffles', 1), q = await net.agentDeal(c.id, k, { items: [{ id, qty: 1 }] }); if (q.ok) got += (await net.agentDeal(c.id, k, { items: [{ id, qty: 1 }], key: 'sell-000' + k, pay: q.pay })).pay; }
  assert.ok(got > 0 && got <= AGENT.gold(1)); const end = await net.agentTrade(c.id, 40); assert.equal(end.gold_left, AGENT.gold(1) - got); assert.ok(end.deals_left === 0 || end.gold_left < 13, 'the day is over'); await assert.rejects(net.agentDeal(c.id, 41, { items: [{ id: 99999, qty: 1 }] }), /not in your bag/);
  const plain = await net.joinServer('pve', 1), d = (await net.createCharacter(plain.server.id, 'Bea', 'hearthfolk', 'bouncer')).character; await net.heartbeat(d.id, [0, 0, 0], 'town'); await assert.rejects(net.agentTrade(d.id, 5), /nobody like that/);
});

// ---- js/trade.js
const flush = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };
function rig({ online = true } = {}) {
  let t = 1e6; const said = [], calls = [], timers = [], told = [], W = { trade: null, asks: [], hold: null, answer: null };
  const G = { mode: 'town', char: { name: 'Ann', level: 5, cls: 'mender', gold: 100, bag: { slots: [{ type: 'good', id: 'truffles', name: 'Truffles', qty: 6, netId: 11, rarity: 'common' }, { type: 'gear', name: 'Mace', netId: 12, rarity: 'rare' }, { type: 'good', id: 'honeycomb', name: 'Honeycomb', qty: 2, uid: 'q1', rarity: 'common' }, null] } }, hero: { alive: true, x: 0, z: 0 }, others: [{ id: 'b', name: 'Bob', real: true, x: 2, z: 0 }],
    netPending: { gold: 30 }, inCombat: () => G.fight, syncs: 0, async syncServer() { G.syncs++; return { ok: true }; }, say: m => said.push(m), agents: { on: false, whereIs: () => ({ x: 1, z: 0 }), hold: (id, on) => { W.hold = on; }, tradeNo: () => W.no || null, tradeSay: (id, m) => told.push(m), idleNear: () => null } };
  const Net = { isOnline: () => online, canSocial: () => online, hasServerCharacter: () => true, itemFromNet: i => ({ type: 'good', name: i.name, qty: i.qty, netId: i.id, rarity: 'common' }), async trade(fn, ...a) { calls.push([fn, ...a]); const r = W.answer?.(fn, ...a); if (r) return r; return { ok: true, data: fn === 'tradeState' ? { trade: W.trade, asks: W.asks } : W.trade }; } };
  const T = attachTrade(G, { say: G.say, Net, addToBag: it => { G.char.bag.slots[3] = it; return true; }, canOffer: it => it.netId != null, now: () => t, every: () => 0, after: (f, ms) => { timers.push({ f, at: t + ms }); }, random: () => 0 });
  const pass = async ms => { for (const end = t + ms; t < end;) { t += 200; for (const x of timers.filter(x => x.at <= t)) { timers.splice(timers.indexOf(x), 1); x.f(); } if (t % 1000 === 0) T.tick(); await flush(); } };
  const table = (more = {}) => ({ id: 7, status: 'open', rev: 0, asked_by_me: true, left: 60, with: { id: 'b', name: 'Bob', class: 'butcher', level: 4 }, mine: { items: [], gold: 0, ok: false }, theirs: { items: [], gold: 0, ok: false }, ...more });
  return { G, T, W, said, calls, told, pass, table, of: fn => calls.filter(c => c[0] === fn) };
}
async function opened(o) { const R = rig(o); R.W.trade = R.table({ status: 'asked' }); await R.T.request({ id: 'b', name: 'Bob' }); R.W.trade = R.table(); R.T.hint(); await R.pass(200); assert.equal(R.T.on.status, 'open'); return R; }

test('who can be asked, and when', async () => {
  const R = rig(), B = { id: 'b', name: 'Bob' }; R.G.others[0].x = 50; assert.equal(await R.T.request(B), false); assert.match(R.said.at(-1), /too far/); R.G.others[0].x = 2;
  R.G.fight = true; assert.equal(await R.T.request(B), false); R.G.fight = false; R.G.mode = 'dungeon'; assert.equal(await R.T.request(B), false); R.G.mode = 'town'; R.G.hero.alive = false; assert.equal(await R.T.request(B), false); R.G.hero.alive = true;
  assert.equal(R.of('tradeAsk').length, 0); const O = rig({ online: false }); assert.equal(await O.T.request(B), false); assert.match(O.said[0], /offline/); assert.equal(await R.T.request(null), false);
  R.W.asks = [R.table({ id: 9, status: 'asked', asked_by_me: false })]; R.T.hint(); await R.pass(200); assert.equal(R.T.asks[0].who.name, 'Bob'); await R.T.answer(R.T.asks[0], false); assert.deepEqual(R.of('tradeAnswer')[0], ['tradeAnswer', 9, false]); R.T.hint(); await R.pass(200); assert.equal(R.T.asks.length, 0, 'a declined one does not come back with a late answer');
});
test('your side goes out whole and in order; nothing leaves the bag', async () => {
  const R = await opened(), bag = JSON.stringify(R.G.char.bag); let sent = 0, busy = 0;
  R.W.answer = fn => fn === 'tradeSet' ? (async () => { assert.equal(++busy, 1, 'one at a time'); await flush(); busy--; const c = R.of('tradeSet').at(-1); sent++; return { ok: true, data: R.table({ rev: sent, mine: { items: c[2].map(i => ({ id: i.id, qty: i.qty, name: 'x' })), gold: c[3], ok: false } }) }; })() : null;
  R.T.put(0); R.T.put(0, 3); R.T.put(1); R.T.setGold(500); await flush(); await flush(); assert.deepEqual(R.of('tradeSet').at(-1), ['tradeSet', 7, [{ id: 11, qty: 3 }, { id: 12, qty: 1 }], 70], 'the last word is what counts, and gold the server has not counted stays home');
  assert.ok(sent <= 2, 'four changes, not four calls'); assert.equal(R.T.put(2), false, 'loot still on its way is not offered'); assert.equal(JSON.stringify(R.G.char.bag), bag); assert.equal(R.T.offered(R.G.char.bag.slots[0]), 3);
  R.G.char.bag.slots[1] = null; await R.pass(1000); assert.deepEqual(R.of('tradeSet').at(-1)[2], [{ id: 11, qty: 3 }], 'sold in the meantime: off the table');
});
test('an answer that comes late does not turn the clock back, and a change makes you look again', async () => {
  const R = await opened(), see = async j => { R.W.trade = j; R.T.hint(); await R.pass(200); };
  await see(R.table({ rev: 3, theirs: { items: [{ id: 5, name: 'Sword', qty: 1 }], gold: 9, ok: true } })); assert.equal(R.T.on.theirs.gold, 9); assert.ok(R.T.calm() > 0.5 && !R.T.canAccept()); assert.equal(await R.T.accept(), false); assert.equal(R.of('tradeOk').length, 0);
  await see(R.table({ rev: 2, theirs: { items: [], gold: 0, ok: false } })); assert.equal(R.T.on.theirs.gold, 9); R.W.trade = R.table({ rev: 3, theirs: { items: [{ id: 5, name: 'Sword', qty: 1 }], gold: 9, ok: true } }); await R.pass(1400); assert.ok(R.T.canAccept());
  R.W.answer = fn => (fn === 'tradeOk' ? { ok: true, data: R.table({ status: 'done', rev: 3, mine: { items: [], gold: 0 }, theirs: { items: [{ name: 'Sword', qty: 1 }], gold: 9 } }) } : null); const syncs = R.G.syncs; await Promise.all([R.T.accept(), R.T.accept(), R.T.accept()]); await flush();
  assert.deepEqual(R.of('tradeOk'), [['tradeOk', 7, 3, true]], 'three clicks, one call, for what was shown'); assert.equal(R.T.on, null); assert.equal(R.G.syncs, syncs + 1, 'the bag is read again, once'); assert.match(R.said.at(-1), /got Sword, 9g/);
  R.W.answer = null; await see(R.table({ rev: 3 })); assert.equal(R.T.on, null, 'a late "open" does not open it again');
});
test('a server without the migration: said once, and not asked again and again', async () => {
  const R = rig(); R.W.answer = () => ({ ok: false, status: 404, error: '404 Could not find the function aotd.trade_state(p_character) in the schema cache' });
  R.T.hint(); await R.pass(200); await R.pass(200e3); assert.equal(R.of('tradeState').length, 1); assert.deepEqual(R.said, []); await R.T.request({ id: 'b', name: 'Bob' }); assert.match(R.said.at(-1), /not open on this server yet/);
});
test('what ends a trade', async () => {
  for (const [why, f] of [['fight', R => { R.G.fight = true; }], ['died', R => { R.G.hero.alive = false; }], ['zone', R => { R.G.mode = 'shop'; }], ['far', R => { R.G.others[0].x = 30; }], ['far', R => { R.G.others = []; }]]) {
    const R = await opened(); f(R); await R.pass(7000); assert.equal(R.T.on, null, why); assert.deepEqual(R.of('tradeCancel').at(-1), ['tradeCancel', 7, why]);
  }
  const R = await opened(); R.W.trade = R.table({ status: 'off', why: 'closed' }); await R.pass(TRADE.poll * 1000 + 1400); assert.equal(R.T.on, null, 'the poll finds out by itself'); assert.match(R.said.at(-1), /Bob closed/);
  const S = await opened(); S.W.answer = fn => (fn === 'tradeCancel' ? { ok: true, data: S.table({ status: 'done', mine: { items: [], gold: 5 }, theirs: { items: [], gold: 0 } }) } : null); await S.T.cancel(); assert.match(S.said.at(-1), /already gone through/);
});
test('an agent: asked, answered, and a lost answer is never a second deal', async () => {
  const R = rig({ online: false }), P = { id: 'agent:3:17', name: 'Oona', agent: true, cls: 'mender', level: 6 }; let keys = [], fails = 2;
  R.W.answer = (fn, n, o) => { if (fn === 'agentTrade') { assert.equal(n, 17); return { ok: true, data: { after: 'gear', purse: 50, gold_left: 90, deals_left: 9, stock: [{ key: 'k', price: 20, item: { name: 'Hat', qty: 1 } }] } }; }
    if (fn !== 'agentDeal') return null; if (!o.key) return { ok: true, data: o.want.length && o.gold < 20 ? { ok: false, code: 'short', n: 20, pay: 0 } : { ok: true, code: 'yes', n: 0, pay: 0 } }; keys.push(o.key); if (fails-- > 0) return { ok: false, error: 'Failed to fetch' }; return { ok: true, data: { ok: true, done: true, pay: 0 } }; };
  R.T.request(P); await R.pass(1000); assert.equal(R.T.on.status, 'open'); assert.equal(R.W.hold, true); R.T.want('k'); assert.ok(!R.T.canAccept()); await R.pass(1000); assert.equal(R.T.on.says.code, 'short'); assert.match(R.told.at(-1), /20g/); assert.ok(!R.T.canAccept());
  R.T.setGold(20); await R.pass(1000); assert.ok(R.T.canAccept()); R.T.accept(); await R.pass(6000); assert.equal(keys.length, 3); assert.equal(new Set(keys).size, 1); assert.equal(R.G.char.gold, 80); assert.equal(R.G.char.bag.slots[3].name, 'Hat'); assert.equal(R.T.on.want.length, 0);
  await R.T.cancel(); assert.equal(R.W.hold, false); R.W.no = 'One second, I am in a fight.'; R.T.request(P); await R.pass(1200); assert.equal(R.T.on, null); assert.match(R.told.at(-1), /fight/);
});
test('in a dungeon: with an agent or a player who is in there with you', async () => {
  const P = { id: 'agent:3:17', name: 'Oona', agent: true, cls: 'mender', level: 6 }, answer = fn => (fn === 'agentTrade' ? { ok: true, data: { after: 'gear', purse: 50, gold_left: 90, deals_left: 9, stock: [] } } : null);
  const R = rig(); R.W.answer = answer; R.G.mode = 'dungeon'; R.T.request(P); await R.pass(2000); assert.equal(R.T.on?.status, 'open'); await R.pass(8000); assert.equal(R.T.on?.status, 'open', 'and it stays open');
  R.G.mode = 'shop'; await R.pass(1000); assert.equal(R.T.on, null, 'through a door it is over'); assert.equal(R.W.hold, false);
  const B = { id: 'b', name: 'Bob' }, D = rig(); D.G.mode = 'dungeon'; D.G.world = { ents: [] }; assert.equal(await D.T.request(B), false, 'seen last outside, but not in here'); assert.match(D.said.at(-1), /not in this dungeon/); assert.equal(D.of('tradeAsk').length, 0);
  D.G.others = []; D.G.world.ents.push({ real: true, partyId: 'b', alive: true, x: 30, z: 0 }); assert.match(D.T.tooFar(B), /^30 m/); assert.equal(await D.T.request(B), false); assert.match(D.said.at(-1), /too far/); D.G.world.ents[0].x = 3; assert.equal(D.T.tooFar(B), null);
  D.W.trade = D.table({ status: 'asked' }); await D.T.request(B); assert.equal(D.of('tradeAsk').length, 1); D.W.trade = D.table(); D.T.hint(); await D.pass(200); assert.equal(D.T.on.status, 'open'); await D.pass(9000); assert.equal(D.T.on?.status, 'open', 'and it stays open');
  D.G.world.ents.length = 0; await D.pass(7000); assert.equal(D.T.on, null, 'they left: it is over');
  const far = rig(); far.W.answer = answer; far.G.mode = 'dungeon'; far.T.request(P); await far.pass(2000); assert.equal(far.T.on?.status, 'open'); far.G.agents.whereIs = () => ({ x: 40, z: 0 }); await far.pass(4000); assert.equal(far.T.on, null, 'too far apart in there ends it');
});
