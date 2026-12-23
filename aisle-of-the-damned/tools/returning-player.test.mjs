import test from 'node:test';
import assert from 'node:assert/strict';
import * as Net from '../js/online.js';
import * as Q from '../js/quests.js';
import { createGame } from '../js/game.js';
import { MONSTER } from '../js/world.js';
import { makeMonster, C } from '../js/fight.js';

const jackals = 'q_jackals_at_the_caravan', jerky = 'q_jerky_season', intro = 'intro_tuskling';
test('a stale browser save recovers online quests, XP and level without pagehide', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map(), key = 'aotd.save.v1';
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v)
  } });
  t.after(() => {
    Net.closeChannel();
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  await Net.init();
  const n = Net._net();
  n.mode = 'online'; // Local net.js world, with the online reconciliation path enabled.
  const hero = { name: 'Fern', race: 'tuskling', cls: 'hexer', ruleset: 'pvp' };
  const g = createGame({ seed: 20261 });
  await g.start(hero);
  const stale = storage.get(key), id = Net.selfId(), w = n._world();
  const accept = n.acceptQuest, writes = [], save = n.saveQuestProgress;
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  n.acceptQuest = async (c, q) => { if (q === jackals) await hold; return accept(c, q); };
  n.saveQuestProgress = async (c, q, progress) => {
    if (q === jackals) writes.push(progress.count);
    return save(c, q, progress);
  };
  g.talkTo('npc_matriarch_grunna');
  g.acceptQuest(jackals); g.acceptQuest(jerky);
  for (let i = 0; i < 3; i++) {
    const target = makeMonster(g.world, MONSTER.steppe_jackal, { level: 2, x: g.hero.x + 2, z: g.hero.z });
    C.dealDamage(g.world, g.hero, target, 999, { fixed: true });
    g.step(.05);
  }
  g.gainXp(150);
  await new Promise(resolve => setImmediate(resolve));
  const local = JSON.parse(storage.get(key)).Fern;
  assert.equal(local.level, 2);
  assert.equal(local.quests.active[jackals].count, 3);
  assert.deepEqual(writes, []);
  release();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(writes, [1, 2, 3]);
  assert.equal(w.quests[id][intro].progress.step, 1);
  Object.assign(w.chars[id], { level: 2, xp: 361 });
  const item = ++w.seq;
  w.items[item] = { id: item, owner_id: id, kind: 'goods', def: 'thorn_jerky', qty: 3, container: 'bag', slot: 16 };
  storage.set(key, stale);
  const resumed = createGame();
  await resumed.start(hero);
  assert.equal(resumed.char.level, 2);
  assert.equal(resumed.char.xp, 211);
  assert.equal(resumed.questLog().story[0].stepNo, 2);
  const quests = Object.fromEntries(resumed.questLog().quests.map(q => [q.quest.id, [q.have, q.n]]));
  assert.deepEqual(quests, { [jackals]: [3, 8], [jerky]: [3, 6] });
  resumed.gainXp(68);
  assert.equal(resumed.char.level, 2);
  resumed.gainXp(1);
  assert.equal(resumed.char.level, 3);
});

test('legacy acceptance, local lead, abandoned quests and completed rows reconcile without rewards', () => {
  const state = Q.newQuestState();
  const row = (quest, progress = {}) => ({ quest, state: 'active', progress });
  Q.restoreProgress(state, [row(jerky), row(jackals), row(intro), row('unknown')], 'pvp');
  assert.equal(state.active[jackals].count, 0);
  assert.equal(state.story[intro].step, 0);
  Q.onKill(state, 'steppe_jackal');
  Q.storyEvent(state, { type: 'talk', id: 'npc_matriarch_grunna' });
  assert.deepEqual(Q.restoreProgress(state, [row(jackals), row(intro)], 'pvp'), [jackals, intro]);
  assert.equal(state.active[jackals].count, 1);
  Q.abandon(state, jackals);
  const abandoned = Q.checkpoint(state, jackals);
  assert.equal(abandoned.abandoned, true);
  Q.restoreProgress(state, [row(jackals, abandoned)], 'pvp');
  assert.equal(state.active[jackals], undefined);
  Q.accept(state, jackals);
  assert.deepEqual(Q.checkpoint(state, jackals), { count: 0 });
  state.owed = [{ line: intro, tokens: ['starter'] }];
  Q.restoreProgress(state, [jerky, intro].map(quest => ({ quest, state: 'done', times: 1 })), 'pvp');
  assert.ok(state.story[intro].done);
  assert.equal(state.active[jerky], undefined);
  assert.equal(state.done[jerky].n, 1);
  assert.deepEqual(state.owed, []);
});
