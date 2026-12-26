// Gathering pays four times the XP (Tim, 2026-12-26): js/world.js xpForWork, what the game pays for each kind, and the
// budget that must let it through (js/net.js lootBudget; aotd.claim_loot is run for real in tools/backend-xp.mjs).
//   node --test aisle-of-the-damned/tools/gather-xp.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/world.js';
import * as I from '../js/items.js';
import * as N from '../js/net.js';
import * as Net from '../js/online.js';
import { createGame } from '../js/game.js';

globalThis.BroadcastChannel = undefined;
const SI = globalThis.setInterval; globalThis.setInterval = (...a) => { const t = SI(...a); t.unref?.(); return t; };
console.warn = () => {};
after(() => Net.closeChannel());

const base = (kind, level, mine) => Math.max(1, Math.round(W.killBase(level) * W.XP_FROM[kind] * W.levelMod(level, mine) * W.XP_MULT));      // as it was
const each = f => { for (let L = 1; L < W.MAX_LEVEL; L++) for (let t = 1; t <= Math.min(5, I.tierOf(L) + 1); t++) f(L, t, W.TIER_LEVEL(t)); };

test('gathering pays exactly four times what it did, crafting and cooking what they did', () => {
  assert.deepEqual([...W.GATHER_WORK].sort(), ['fish', 'gather', 'identify', 'pick', 'skin']);
  each((L, t, job) => { for (const k of Object.keys(W.XP_FROM)) assert.equal(W.xpForWork(k, job, L), base(k, job, L) * (['craft', 'cook'].includes(k) ? 1 : 4), `${k}, tier ${t} at level ${L}`); });
  assert.deepEqual([1, 5, 10, 15, 20].map((L, i) => W.xpForWork('gather', W.TIER_LEVEL(Math.max(1, i)), L)), [80, 40, 76, 116, 152]);
  for (const k of W.GATHER_WORK) assert.equal(W.xpForWork(k, 25, 25), 0, 'nothing at the cap');
});

test('a few gathers do not skip whole levels', () => {
  for (let L = 1; L < W.MAX_LEVEL; L++) for (const k of W.GATHER_WORK) assert.ok(W.xpForWork(k, W.TIER_LEVEL(I.tierOf(L)), L) <= W.xpToLevel(L) * (L === 1 ? 0.55 : 0.25), `${k} at level ${L}`);
});

test('the claim budget lets a busy gatherer through: one of the best node every 10 seconds, as often as the game claims', () => {
  each((L, t, job) => { if (t > 1 && L < 4) return;      // tier 2 asks for 60 skill: nobody has it before level 4
    for (const k of W.GATHER_WORK) assert.ok(N.lootBudget(L, 10, false).xp >= W.xpForWork(k, job, L), `${k}, tier ${t} at level ${L}`); });
});

test('the game pays it: herb, ore, tree, hide, and a mushroom picked and identified', async () => {
  const G = createGame({ seed: 61 });
  await G.start({ name: 'Reaper', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  G.enter('field', { zone: 'furrowfield' });
  G.world.ents = G.world.ents.filter(e => e === G.hero);
  for (const p of ['herbalism', 'mining', 'skinning', 'lumberjacking', 'mycology']) assert.ok(G.learnSecondary(p).ok, p);
  const total = () => W.totalXpTo(G.char.level) + G.char.xp;
  const paid = (what, kind, tier, run) => {
    const L = G.char.level, was = total(), queued = G.netPending.xp, r = run(), want = W.xpForWork(kind, W.TIER_LEVEL(tier), L);
    assert.ok(r.ok, `${what}: ${r.reason}`); assert.equal(total() - was, want, what); assert.equal(G.netPending.xp - queued, want, what + ' is claimed from the server');
  };
  for (const kind of ['herb', 'ore']) { const n = G.zone.nodes.find(n => n.kind === kind && n.tier === 1); assert.ok(n, kind); paid(kind, 'gather', 1, () => G.gather(n.id)); }
  G.corpses.push({ id: 'corpse:x', name: 'Wolf', skin: true, tier: 1, x: G.hero.x, z: G.hero.z, until: G.time + 60 });
  paid('a hide', 'skin', 1, () => G.skin('corpse:x'));
  const cap = G.zone.nodes.find(n => n.kind === 'mushroom');
  paid('a mushroom', 'pick', cap.tier, () => G.gather(cap.id));
  G.char.level = 1; G.char.xp = 0;
  paid('a tier 5 mushroom at level 1 counts as tier 2, as on the server', 'pick', 2, () => G.pickMushroom({ ...cap, id: 'far', tier: 5 }));
  G.char.bag.slots.fill(null); G.give(I.pickMushroom(1, () => 0.5));
  paid('identifying it', 'identify', 1, () => G.identify(G.char.bag.slots.findIndex(x => I.isUnidentified(x))));
  const tree = G.zone.nodes.find(n => n.kind === 'tree' && n.tier === 1);
  G.hero.x = tree.x + 1.3; G.hero.z = tree.z;
  const L = G.char.level, was = total(); assert.ok(G.gather(tree.id).ok);
  for (let i = 0; i < 400 && G.hero.chopping; i++) { G.world.ents = G.world.ents.filter(e => e === G.hero); G.step(1 / 20); }
  assert.equal(total() - was, W.xpForWork('gather', W.TIER_LEVEL(1), L), 'a tree');
});
