// Plays the jobs of a dungeon in the real game (js/game.js) without a browser, the way a player does: walks (is put) beside a
// thing, presses E, waits, fights, is hit, drops, carries.
//   node aisle-of-the-damned/tools/dungeon-quests-play.mjs [kind ...]
import assert from 'node:assert/strict';
import { createGame, newCharacter } from '../js/game.js';
import { closeChannel } from '../js/online.js';
import * as Z from '../js/zone.js';
import * as W from '../js/world.js';
import * as C from '../js/combat.js';
import * as F from '../js/fight.js';
import * as Cave from '../js/cave.js';
import * as Q from '../js/dungeon-quests.js';

export const KINDS = ['free', 'gather', 'light', 'hunt', 'carry', 'wreck', 'switch', 'return', 'wave', 'hidden'];
/** A dungeon and a seed that has a job of this kind. */
export function findRun(kind, from = 1) {
  const D = W.DUNGEONS.filter(d => Q.JOBS[d.id].some(j => j.kind === kind));
  for (let s = from; s < from + 60; s++) { const d = D[s % D.length], inst = Z.buildDungeon(d.id, s); if (inst.quests.some(q => q.kind === kind)) return { dungeon: d.id, seed: s, level: d.level }; }
}
export async function newGame(run, name = 'Tester') {
  const G = createGame({ seed: 5 });
  await G.start?.({ name, race: 'hearthfolk', cls: 'greeter', ruleset: 'pve', offline: true });
  if (!G.char) G.char = newCharacter({ name, race: 'hearthfolk', cls: 'greeter', ruleset: 'pve' });
  G.char.level = Math.min(25, run.level); G.enter('dungeon', run); return G;
}
export const secs = (G, t) => { for (let k = 0; k < t * 20; k++) G.step(0.05); };
export const calm = G => { for (const e of G.world.ents) if (e.kind === 'monster' && e.nid != null && !e.quest) e.calmed = e.alive = false; };        // the packs are somebody else's test
export function stand(G, x, z) { const p = Cave.nearest(G.floor, x, z, 0.42) || [x, z]; G.hero.x = p[0]; G.hero.z = p[1]; G.moveTo = null; }
/** Press E beside the thing with this action. */
export function press(G, q, act, i = null) {
  const it = G.interactables().find(t => t.kind === 'dq' && t.dq === q.id && t.act === act && (i == null || t.o === i)); assert.ok(it, `${q.id}: nothing to ${act} (${i})`);
  const n = G.inst.quests.find(b => b.id === q.id).objects[it.o]; stand(G, it.x + (n?.nx || 0) * 0.2, it.z + (n?.nz || 0) * 0.2); secs(G, 0.1);
  const near = G.nearest(2.6); assert.ok(near?.kind === 'dq', `${q.id}: the prompt beside it is ${near?.label}`);
  return G.interact(it.id);
}
const kill = (G, e) => { e.hp = 1; C.dealDamage(G.world, G.hero, e, 999999, { school: 'physical', direct: true }); secs(G, 0.1); };
export const PLAY = {
  free(G, q) { q.objects.forEach((o, k) => { press(G, q, 'use', o.i); if (!k) { secs(G, 0.5); G.hero.x += 1; secs(G, 0.2); assert.ok(!q.state.have, 'walking off lets go'); press(G, q, 'use', o.i); } secs(G, 1.8); assert.equal(q.state.have, k + 1); }); },
  gather(G, q) { for (const o of q.objects) press(G, q, 'use', o.i); },
  light(G, q) {
    const goals = Q.goalsOf(q); assert.equal(press(G, q, 'need', goals[0].i), false); press(G, q, 'source'); assert.ok(G.dq.hands());
    secs(G, 62); assert.ok(!G.dq.hands(), 'a flame does not last'); press(G, q, 'source'); for (const o of goals) press(G, q, 'use', o.i);
  },
  hunt(G, q) { const m = G.world.ents.find(e => e.nid === q.objects[0].nid); assert.ok(m.champion && m.name === q.objects[0].label); kill(G, m); },
  wreck(G, q) { for (const o of q.objects) { const m = G.world.ents.find(e => e.nid === o.nid); stand(G, o.x + 1.5, o.z); const n = G.world.ents.length; C.dealDamage(G.world, G.hero, m, 1, { school: 'physical', direct: true }); secs(G, 0.2);
    assert.equal(G.world.ents.filter(e => e.quest === q.id && !e.thing && e.alive).length, 2, 'two come to its help'); assert.ok(Math.hypot(m.x - o.x, m.z - o.z) < 0.01); G.world.ents.forEach(e => { if (e.quest === q.id && !e.thing) e.alive = false; }); kill(G, m); } },
  carry(G, q) {
    press(G, q, 'lift'); assert.equal(G.dq.slow, 0.6); G.hero.stats.dmgTaken += 5; secs(G, 0.1); assert.ok(!q.state.held, 'a hit makes you drop it'); secs(G, 1); press(G, q, 'lift');
    // both arms full: standing beside something you fight, you do not swing; a skill you cannot use leaves it in your arms; one that goes off, or an attack, puts it down
    const foe = F.makeMonster(G.world, W.MONSTER.freezer_yeti, { x: G.hero.x + 1.2, z: G.hero.z, level: 1 }); foe.hp = foe.maxHp = 1e7; foe.dmgMult = 0; foe.cc.stun = { until: 1e9, src: G.hero.id, slow: 0, soaked: 0 }; foe.nid = null;
    G.selectTarget(foe); G.looking = null; secs(G, 5); assert.equal(foe.hp, foe.maxHp, 'no swinging with it in your arms'); assert.ok(q.state.held);
    const level = G.char.level; G.char.level = 1; assert.equal(G.cast(5).reason, 'locked'); assert.ok(q.state.held, 'a locked skill does not drop it'); G.char.level = level;
    const i = G.abilityList().findIndex(a => a.target === 'enemy' && !(a.unlock > level)); G.hero.res.v = G.hero.res.max; const r = G.cast(i); assert.ok(r.ok, r.reason); assert.ok(!q.state.held, 'a skill that goes off puts it down');
    secs(G, 1); G.attack(null); foe.alive = false; secs(G, 0.1); press(G, q, 'lift'); foe.alive = true; G.attack(foe); assert.ok(!q.state.held, 'an attack puts it down'); foe.alive = false; G.target = null; secs(G, 1); press(G, q, 'lift');
    G.interact(`dq:${q.id}:down`); assert.ok(!q.state.held); secs(G, 1); press(G, q, 'lift'); press(G, q, 'place'); assert.equal(G.dq.slow, 1);
  },
  return(G, q) { press(G, q, 'lift'); G.hero.stats.dmgTaken += 5; secs(G, 0.1); assert.ok(q.state.held, 'small things stay in the hand'); const b = G.world.ents.find(e => e.dungeonBoss && e.monId === G.inst.finalBoss); b.alive = true; press(G, q, 'place'); assert.ok(C.isHardCC(G.world, b), 'the boss stops'); assert.ok(!q.state.late); },
  switch(G, q) { press(G, q, 'read'); const by = q.order.map(m => Q.goalsOf(q).find(o => o.mark === m)); press(G, q, 'use', by[1].i); assert.equal(q.state.have, 0); for (const o of by) press(G, q, 'use', o.i); },
  wave(G, q) { press(G, q, 'use'); for (let w = 0; w < 3; w++) { const l = G.world.ents.filter(e => e.quest === q.id && e.alive); assert.equal(l.length, Q.PER_WAVE[w]); l.forEach(e => kill(G, e)); } },
  hidden(G, q) { const real = q.objects.find(o => o.pocket); press(G, q, 'use', q.objects.find(o => !o.pocket).i); press(G, q, 'use', real.i); assert.ok(q.state.open); stand(G, real.pocket.x, real.pocket.z); secs(G, 0.1); },
};
async function play(kind) {
  const run = findRun(kind), G = await newGame(run), q = G.inst.quests.find(b => b.kind === kind); calm(G); G.hero.maxHp = G.hero.hp = 1e7;
  G.dq.target(); const t = G.dq.target(); assert.ok(t && Number.isFinite(t.x) && t.d > 0, 'the arrow points somewhere');
  // the map of the dungeon: nothing before its room is seen, then every open thing where it stands, and done once it is
  const seenWas = [...G.dq.seen()], of = () => G.dq.marks().filter(m => m.quest === q.id), rooms = Q.objectives(q).filter(o => !seenWas.includes(o.room)); assert.equal(of().length, Q.objectives(q).length - rooms.length, 'the map keeps quiet about rooms nobody has seen');
  for (const n of G.floor.rooms) G.dq.seen().add(n.i); assert.ok(of().length && of().every(m => Number.isFinite(m.x) && Number.isFinite(m.z) && !m.done), 'the open things of a job are on the map');
  for (const o of Q.objectives(q)) assert.ok(of().some(m => Math.hypot(m.x - o.x, m.z - o.z) < 1.5), 'the mark is where the thing is: ' + o.label);
  G.dq.seen().clear(); for (const i of seenWas) G.dq.seen().add(i);
  const xp = G.char.xp, gold = G.char.gold, bag = G.char.bag.slots.filter(Boolean).length, events = []; G.dq.onEvent = ev => events.push(structuredClone(ev));
  PLAY[kind](G, q); assert.ok(q.state.done, `${kind}: not done`);
  for (const n of G.floor.rooms) G.dq.seen().add(n.i); assert.ok(of().every(m => m.done), 'nothing left to do on the map'); if (kind !== 'wave') assert.ok(of().length, 'what is done is ticked');
  assert.ok(G.char.gold >= gold + 10 && (G.char.xp !== xp || G.char.level >= 25), 'paid'); assert.ok(G.char.bag.slots.filter(Boolean).length + G.ground.length > bag, 'an item');
  // a friend with the same seed, who only hears the events, ends in the same place
  const peer = Z.buildDungeon(run.dungeon, run.seed); for (const ev of events) Q.applyQuestEvent(peer, ev); assert.ok(Q.questOf(peer, q.id).state.done, 'a peer sees it done'); assert.deepEqual(Q.questOf(peer, q.id).state.on, q.state.on);
  // the rest by event: the chest at the end, once
  for (const o of G.inst.quests) if (!o.state.done) { o.state.have = o.n; o.state.done = true; }
  G.dq.run().bonus ||= { x: G.hero.x + 1, z: G.hero.z, opened: false, t: 0 }; assert.ok(G.interact('dq:bonus')); assert.equal(G.interact('dq:bonus'), false);
  console.log(`ok ${kind}: ${q.name} (${run.dungeon} seed ${run.seed}), ${events.length} events`);
}
if (process.argv[1]?.endsWith('dungeon-quests-play.mjs')) { for (const k of process.argv.length > 2 ? process.argv.slice(2) : KINDS) await play(k); closeChannel(); process.exit(0); }
