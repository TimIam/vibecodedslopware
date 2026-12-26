// Farming from the player's side (js/farm-play.js) against a small fake server (tools/farm-fake.mjs) with a clock that
// moves when it is told to: node --test aisle-of-the-damned/tools/farm-play.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../js/items.js';
import * as W from '../js/world.js';
import * as Net from '../js/online.js';
import * as Farm from '../js/farming.js';
import { waitWords, plantName } from '../js/farm-play.js';
import { createGame } from '../js/game.js';
import { createFake } from './farm-fake.mjs';

globalThis.BroadcastChannel = undefined;
const SI = globalThis.setInterval; globalThis.setInterval = (...a) => { const t = SI(...a); t.unref?.(); return t; };
console.warn = () => {};
after(() => Net.closeChannel());

const MIN = 60e3, POTATO = 'crop_lumpy_potato', CARROT = 'crop_crooked_carrot', SEED = 'seed_crooked_carrot', APPLE = 'crop_bruised_apple', SAPLING = 'sapling_bruised_apple';
const count = (G, id) => G.char.bag.slots.reduce((n, s) => n + (s?.id === id ? s.qty || 1 : 0), 0);
const said = (G, re) => G.log.some(l => re.test(l.msg)), xpTexts = G => G.xpGot;
const wait = () => new Promise(r => { setTimeout(r, 5); });
async function farmer({ skill = 0, learn = true, yard = true, ...o } = {}) {
  const G = createGame({ seed: 5 });
  await G.start({ name: 'Tull', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  const S = createFake({ G, Net, ...o }).plug();
  if (learn) S.learn(skill);
  await S.sync();
  G.log.length = 0; G.farm = null;
  await G.farmLoad();
  if (yard) stand(G);
  const push = G.fx.push.bind(G.fx); G.xpGot = 0; G.fx.push = f => { if (/^\+\d+ XP$/.test(f.text || '')) G.xpGot++; return push(f); };
  return { G, S };
}
// the yard as js/yard.js will have it: the mode and a place to stand
function stand(G, kind = 'bed', slot = 0) { G.mode = 'yard'; G.zone = null; const p = G.farmLayout()[kind + 's'][slot]; G.hero.x = p.x; G.hero.z = p.z; }

test('waits in plain words', () => {
  assert.equal(waitWords(20e3), 'less than a minute'); assert.equal(waitWords(60e3), '1 minute'); assert.equal(waitWords(12 * MIN), '12 minutes');
  assert.equal(waitWords(80 * MIN), '1 hour 20 minutes'); assert.equal(waitWords(120 * MIN), '2 hours'); assert.equal(waitWords(26 * 60 * MIN), '1 day 2 hours');
  assert.equal(plantName(APPLE), 'Apple tree'); assert.equal(plantName(POTATO), 'Lumpy Potato');
});

test('one key: plant, water, compost, wait, harvest; the bag, the skill and one lot of XP', async () => {
  const { G, S } = await farmer();
  await S.give(POTATO, 3); await S.give('farm_compost', 1);
  assert.equal(G.nearest().kind, 'farmplot'); assert.equal(G.farmHere().act, 'plant');
  G.interact('bed:0'); assert.deepEqual(G.farmPick, { kind: 'bed', slot: 0, sel: POTATO });
  await G.farmAct('bed', 0);
  assert.equal(count(G, POTATO), 2); assert.equal(G.farmPick, null); assert.ok(said(G, /^Planted Lumpy Potato\. Ripe in 20 minutes\.$/));
  assert.equal(G.farmHere().act, 'water'); await G.farmAct('bed', 0);
  assert.ok(said(G, /^Watered\. 15 minutes left\.$/)); assert.equal(G.farmHere().act, 'compost'); await G.farmAct('bed', 0);
  assert.equal(count(G, 'farm_compost'), 0); assert.equal(G.farmHere().act, 'wait');
  assert.equal((await G.farmAct('bed', 0)).ok, false);
  S.tick(15 * MIN); assert.equal(G.farmHere().act, 'harvest');
  const xp0 = G.char.xp, r = await G.farmAct('bed', 0);
  assert.equal(G.char.xp - xp0, W.xpForWork('gather', W.TIER_LEVEL(1), 1), 'a harvest pays what a herb does');
  assert.ok(r.ok); assert.equal(G.farm.plots.length, 0); assert.equal(count(G, POTATO), 2 + r.got[0].qty); assert.ok(r.got[0].qty >= 5, 'compost adds two');
  assert.equal(G.char.prof.secondary.farming, 1); assert.equal(xpTexts(G), 1);
  assert.ok(G.char.bag.slots.filter(Boolean).every(x => x.netId), 'everything has the id the server knows it by');
});

test('a tree keeps bearing, a sapling wants a hole, a carrot leaves its seed', async () => {
  const { G, S } = await farmer(); await S.give(SAPLING); await S.give(SEED, 1);
  assert.deepEqual(G.farmSeeds('tree').map(s => s.id), [SAPLING]); assert.deepEqual(G.farmSeeds('bed').map(s => s.id), [SEED]);
  assert.equal((await G.farmCall('plant', 'bed', 0, SAPLING)).ok, false); assert.ok(said(G, /tree hole/));
  assert.ok((await G.farmCall('farmPlant', 'tree', 0, SAPLING)).ok); assert.ok(said(G, /^Planted an Apple Sapling\. First fruit in 4 hours\.$/));
  S.tick(4 * 60 * MIN); assert.ok((await G.farmCall('farm_harvest', 'tree', 0)).ok);
  const t = G.farm.plots[0]; assert.ok(t.grown); assert.equal(t.ready_at, S.now + 2 * 60 * MIN); assert.ok(said(G, /^Picked \d Bruised Apple \(farming 1\)\.$/));
});

test('refusals are said before the server is asked', async () => {
  const { G, S } = await farmer(); const n = () => S.calls.filter(c => c[0] !== 'farmState').length;
  assert.equal((await G.farmCall('plant', 'bed', 0, POTATO)).reason, 'none left');
  await S.give('crop_bog_onion', 2); const need = I.gatherSkill(2);
  assert.equal((await G.farmCall('plant', 'bed', 0, 'crop_bog_onion')).reason, `needs Farming ${need}`); assert.equal(G.farmSeeds('bed')[0].ok, false);
  await S.give(POTATO, 2);
  assert.equal((await G.farmCall('plant', 'bed', 99, POTATO)).reason, 'no room');
  assert.equal((await G.farmCall('water', 'bed', 0)).reason, 'nothing there');
  assert.equal(n(), 0);
  await G.farmCall('plant', 'bed', 0, POTATO);
  assert.equal((await G.farmCall('plant', 'bed', 0, POTATO)).reason, 'taken');
  assert.equal((await G.farmCall('harvest', 'bed', 0)).reason, 'not ripe'); assert.ok(said(G, /^Not ripe yet: 20 minutes to go\.$/));
  await G.farmCall('water', 'bed', 0); assert.equal((await G.farmCall('water', 'bed', 0)).reason, 'watered');
  assert.equal(n(), 2); assert.equal(count(G, POTATO), 1);
});

test('nothing without Farming, and nothing from outside the yard', async () => {
  const { G, S } = await farmer({ learn: false }); await S.give(POTATO, 1);
  assert.equal(G.farmHere().act, 'learn'); G.interact('bed:0'); assert.equal(G.ui, 'farm');
  assert.equal((await G.farmCall('plant', 'bed', 0, POTATO)).reason, 'learn Farming first');
  S.learn(); G.mode = 'field'; assert.equal((await G.farmAct('bed', 0)).reason, 'not in the yard'); assert.equal((await G.farmAll('harvest')).done, 0);
});

test('the server refuses what we thought was fine: its word stands and the farm is looked at again', async () => {
  const { G, S } = await farmer(); await S.give(POTATO, 1); S.grow('bed', 0, POTATO, 0.5);       // planted from another tab
  const r = await G.farmCall('plant', 'bed', 0, POTATO);
  assert.equal(r.ok, false); assert.equal(count(G, POTATO), 1); assert.equal(G.farm.plots.length, 1); assert.ok(said(G, /^Something grows there\.$/));
});

test('a full bag: not harvested, not lost', async () => {
  const { G, S } = await farmer(); S.grow('bed', 0, POTATO, 1); S.grow('bed', 1, CARROT, 1);
  for (let i = 0; i < 24; i++) S.bag[i] = { id: 900 + i, def: 'iron_rebar', qty: 20 };
  await S.sync(); await G.farmLoad();
  assert.equal((await G.farmCall('harvest', 'bed', 1)).reason, 'bag full', 'carrots and their seed need two slots');
  const r = await G.farmAll('harvest'); assert.equal(r.done, 1); assert.equal(r.reason, 'bag full');
  assert.equal(G.farm.plots.length, 1); assert.ok(said(G, /^Bag is full\.$/)); assert.ok(said(G, /^Harvested 1 of 2: /)); assert.equal(xpTexts(G), 1);
});

test('a plot past the yard rests: no act, no run touches it, no news of it', async () => {
  const { G, S } = await farmer({ grid: [8, 8] }); S.grow('bed', 1, POTATO, 1); S.grow('bed', 9, POTATO, 1); await G.farmLoad();
  assert.ok(G.farm.plots.find(p => p.slot === 9).resting); assert.deepEqual(G.farmJobs('harvest'), [['bed', 1]]);
  assert.equal((await G.farmCall('harvest', 'bed', 9)).reason, 'no room');
  assert.equal(G.farmThings([]).length, 5);
});

test('lost on the way there: nothing spent, nothing gained', async () => {
  const { G, S } = await farmer(); await S.give(POTATO, 2); S.fail = 'lost';
  const r = await G.farmCall('plant', 'bed', 0, POTATO);
  assert.equal(r.reason, 'no answer'); assert.equal(count(G, POTATO), 2); assert.ok(said(G, /did not get through/));
  assert.ok((await G.farmCall('plant', 'bed', 0, POTATO)).ok, 'and the plot is free to try again');
});

test('lost on the way back: it was done, and it counts once', async () => {
  const { G, S } = await farmer(); await S.give(POTATO, 2); S.fail = 'lostAfter';
  const r = await G.farmCall('plant', 'bed', 0, POTATO); assert.ok(r.ok && r.late); assert.equal(count(G, POTATO), 1);
  S.tick(20 * MIN); S.fail = 'lostAfter';
  const h = await G.farmCall('harvest', 'bed', 0); assert.ok(h.ok); assert.equal(xpTexts(G), 1); assert.ok(count(G, POTATO) >= 4); assert.equal(G.char.prof.secondary.farming, 1);
});

test('no line at all: said so, the farm stays as last seen, and it comes back', async () => {
  const { G, S } = await farmer(); await S.give(POTATO, 1); S.dead = true;
  assert.equal((await G.farmCall('plant', 'bed', 0, POTATO)).lost, true); assert.ok(said(G, /^No word from your yard\./)); assert.ok(G.farmError); assert.ok(G.farm);
  S.dead = false; for (let i = 0; i < 40; i++) G.farmStep(0.5);      // it asks again by itself
  await wait(); await wait(); assert.equal(G.farmError, null);
});

test('one call at a time per plot, others go on', async () => {
  const { G, S } = await farmer(); await S.give(POTATO, 3); S.delay = 3;
  const a = G.farmCall('plant', 'bed', 0, POTATO), b = G.farmCall('plant', 'bed', 0, POTATO), c = G.farmCall('plant', 'bed', 1, POTATO);
  assert.equal((await b).busy, true); assert.ok((await a).ok && (await c).ok); assert.equal(count(G, POTATO), 1); assert.equal(G.farm.plots.length, 2);
});

test('the whole yard: in turn, through "slow down", and one sync at the end', async () => {
  const { G, S } = await farmer({ grid: [48, 34] }); const beds = G.farm.yard.beds; assert.equal(beds, 50);
  await S.give(POTATO, 20); await S.give(POTATO, 20); S.syncs = 0; S.fail = 'slow'; S.fails = 2;
  const r = await G.farmAll('plant', POTATO);
  assert.equal(r.done, 40, 'as many as there are potatoes'); assert.equal(S.most, 1); assert.equal(S.syncs, 1); assert.equal(count(G, POTATO), 0);
  assert.ok((await G.farmAll('water')).ok); assert.equal((await G.farmAll('water')).reason, 'nothing to do');
  S.tick(15 * MIN); const h = await G.farmAll('harvest'); assert.equal(h.done, 40); assert.equal(xpTexts(G), 40); assert.equal(count(G, POTATO), h.got[POTATO]);
  assert.equal(G.farmRun, null); assert.ok(said(G, /^Harvested 40 plots: \d+ Lumpy Potato\.$/));
});

test('a run stops at the first real no, when told to, and when you walk out', async () => {
  const { G, S } = await farmer({ grid: [48, 34] }); await S.give(POTATO, 20);
  S.grow('bed', 3, CARROT, 0.2);                       // we do not know of it yet
  const r = await G.farmAll('plant', POTATO); assert.equal(r.done, 3); assert.equal(r.ok, false); assert.ok(said(G, /^Planted Lumpy Potato in 3 of 20\.$/));
  const p = G.farmAll('plant', POTATO); await wait(); G.farmStop(); assert.equal((await p).reason, 'stopped');
  const q = G.farmAll('water'); G.mode = 'field'; assert.equal((await q).reason, 'stopped');
});

test('fresh from the field: the server has not counted it, so it waits', async () => {
  const { G, S } = await farmer(); G.give(I.makeMat(POTATO, 2));
  const n = S.calls.length; assert.equal((await G.farmCall('plant', 'bed', 0, POTATO)).ok, false); assert.equal(S.calls.length, n); assert.equal(count(G, POTATO), 2);
});

test('offline the bag we hold is the true one', async () => {
  const { G, S } = await farmer({ online: false }); G.give(I.makeMat(POTATO, 2));         // the little world never heard of these
  assert.ok((await G.farmCall('plant', 'bed', 0, POTATO)).ok); assert.equal(count(G, POTATO), 1);
  S.tick(20 * MIN); const r = await G.farmCall('harvest', 'bed', 0); assert.ok(r.ok); assert.equal(count(G, POTATO), 1 + r.got[0].qty);
});

test('the clock is the server\'s, whatever this computer thinks, and never ahead of it', async () => {
  const { G, S } = await farmer({ skew: 7 * 3600e3 }); assert.equal(G.farmNow(), S.now);
  S.tick(1000); await G.farmLoad(); assert.equal(G.farmNow(), S.now); S.skew = 0; await G.farmLoad(); assert.equal(G.farmNow(), S.now);
});

test('ripe while you are out: one word for the lot, none for what was ripe already', async () => {
  const { G, S } = await farmer(); S.grow('bed', 0, POTATO, 0.9); S.grow('bed', 1, POTATO, 0.9); S.grow('bed', 2, CARROT, 0.9); S.grow('bed', 3, CARROT, 1); await G.farmLoad();
  G.mode = 'field'; G.log.length = 0; let t = 0; const run = s => { for (let i = 0; i < s; i++) { G.time = (t += 1); G.farmStep(1); } };
  run(10); await wait(); assert.ok(!said(G, /Ripe in your yard/)); S.tick(2 * MIN); run(1); S.tick(2 * MIN); run(10);
  const lines = G.log.filter(l => /Ripe in your yard/.test(l.msg)); assert.equal(lines.length, 1); assert.match(lines[0].msg, /^Ripe in your yard: Lumpy Potato, Crooked Carrot \(3 plots\)\.$/); assert.equal(G.farmNews.n, 3);
  run(100); assert.equal(G.log.filter(l => /Ripe in your yard/.test(l.msg)).length, 1);
});
