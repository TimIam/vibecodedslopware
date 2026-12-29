// Computer-run players earn XP and level (js/growth.js): the group, the agents that fight near you, what lasts, who hears of it.
//   node --test tools/growth.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/agents.js';
import * as W from '../js/world.js';
import * as C from '../js/combat.js';
import * as F from '../js/fight.js';
import * as Net from '../js/online.js';
import { GROW, mayRise, bandOf } from '../js/growth.js';
import { chatter } from '../js/agent-talk.js';
import { createSocial } from '../js/social.js';
import { createGame } from '../js/game.js';

const store = new Map(); globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
let clock = 1.8e9;
async function game({ level = 1, name = 'Tess', agents = true, cls = 'butcher', fresh = true } = {}) {
  const G = createGame({ seed: 5 }); G.agents.now = () => clock; await G.start({ name, race: 'hearthfolk', cls, ruleset: 'pve', agents }); G.popup = null;
  if (fresh) { G.char.level = G.party[0].level = level; G.char.xp = 0; G.rebuildHero(); G.hero.hp = G.hero.maxHp; }
  G.run = (secs, each) => { for (let t = 0; t < secs; t += 0.05) { clock += 0.05; G.hero.hp = G.hero.maxHp; G.step(0.05); each?.(); } }; return G;
}
const cast = (G, ok) => G.agents.debug().recs.find(q => q.on && ok(q.a));
const hire = (G, q) => G.invite({ id: q.a.id, name: q.a.name, cls: q.a.cls, level: q.a.level }), ally = (G, id) => G.world.ents.find(e => e.kind === 'ally' && e.partyId === id), mate = (G, id) => G.party.find(p => p.id === id);
const clear = G => { for (const e of G.world.ents) if (e.kind === 'monster') { e.x = e.home[0] = 900; e.z = e.home[1] = 900; e.autoTarget = null; } };
/** A monster beside the hero, felled by one blow of by. */
function fell(G, { level = 1, by = G.hero, rank = 'normal', helped = [], ...more } = {}) {
  const def = { ...W.creature(Object.keys(W.MONSTER).find(id => !W.MONSTER[id].livestock && !W.MONSTER[id].specials?.length && (W.MONSTER[id].rank || 'normal') === 'normal')) }, m = F.makeMonster(G.world, def, { x: G.hero.x + 2, z: G.hero.z, level, champion: rank === 'champion' });
  Object.assign(m, more); for (const e of helped) C.dealDamage(G.world, e, m, 1, { fixed: true, direct: true }); C.dealDamage(G.world, by, m, 1e6, { fixed: true, direct: true }); G.run(0.05); assert.ok(!m.alive);
}
const earned = (G, id) => G.char.grown?.[id] || 0;

test('in your group they get exactly the XP you get from a kill, whatever their level', async () => {
  const G = await game({ level: 3 }), q = cast(G, a => a.level === 1), r = cast(G, a => a.level === 5), id = q.a.id; hire(G, q); hire(G, r); G.run(0.2, () => clear(G)); clear(G);
  for (const o of [{ level: 3 }, { level: 1 }, { level: 7 }, { level: 3, rank: 'champion' }, { level: 3, rare: 'x' }, { level: 3, dungeon: true }]) {
    const xp = W.totalXpTo(G.char.level) + G.char.xp, was = Math.max(earned(G, id), W.totalXpTo(q.a.base)), was2 = Math.max(earned(G, r.a.id), W.totalXpTo(5)), k = o.rare ? 2 : 1;
    const pay = L => Math.round(W.xpForKill(o.level, L, { rank: o.rank || 'normal', groupSize: 3, dungeon: !!o.dungeon }) * k), mine = pay(G.char.level);
    fell(G, o); assert.equal(W.totalXpTo(G.char.level) + G.char.xp - xp, mine, 'yours'); assert.equal(earned(G, id) - was, mine, 'the same below you'); assert.equal(earned(G, r.a.id) - was2, mine, 'and above you');
  }
  const total = () => W.totalXpTo(G.char.level) + G.char.xp, same = (what, act) => { const a = total(), b = earned(G, id), c = earned(G, r.a.id); act(); assert.ok(total() > a, what); assert.equal(earned(G, id) - b, total() - a, what); assert.equal(earned(G, r.a.id) - c, total() - a, what); };
  const e = ally(G, id); same('it struck too', () => fell(G, { level: 3, helped: [e] })); same('it struck the last blow', () => fell(G, { level: 3, by: e }));
  same('far off', () => { e.x = e.z = 5000; fell(G, { level: 3 }); }); same('down', () => { e.alive = false; e.hp = 0; fell(G, { level: 4 }); }); same('PvP', () => G.pvpXp('v1', 4));
  const n = earned(G, id), t = total(); fell(G, { level: 3, noLoot: true }); assert.equal(earned(G, id), n); assert.equal(total(), t, 'nothing for you, nothing for them');
  // at the cap you earn nothing: they still do, at their own level
  G.char.level = 25; G.char.xp = 0; const lv = mate(G, id).level, had = earned(G, id); G.growth.share(L => W.xpForKill(5, L)); assert.equal(earned(G, id) - had, W.xpForKill(5, lv)); assert.ok(earned(G, id) > had);
});

test('a level: at your thresholds, real on the fighter, with a word and an effect', async () => {
  const G = await game({ level: 1 }), q = cast(G, a => a.level === 1), id = q.a.id; hire(G, q); G.run(0.1); clear(G);
  const e = ally(G, id), was = { hp: e.maxHp, power: e.power, skills: e.abilities.length, gear: e.gear };
  G.growth.share(() => W.xpToLevel(1) - 1); assert.equal(mate(G, id).level, 1); e.hp = 5; G.growth.share(() => 1);
  assert.equal(mate(G, id).level, 2); assert.equal(e.level, 2); assert.equal(q.a.level, 2); assert.equal(ally(G, id), e, 'the same fighter goes on');
  assert.ok(e.maxHp > was.hp && e.power > was.power); assert.equal(e.hp, e.maxHp, 'as yours'); assert.ok(G.fx.some(f => f.type === 'levelup' && f.id === e.id && f.level === 2)); assert.ok(G.log.some(l => l.msg.startsWith(`${q.a.name} is now level 2`)));
  assert.equal(Net.players().find(p => p.id === id).level, 2, 'the player lists say so');
  G.growth.share(() => W.totalXpTo(10)); assert.ok(e.abilities.length > was.skills, 'new skills'); assert.ok(G.classes[q.a.cls].abilities.filter(a => a.unlock > 2 && a.unlock <= e.level).every(a => G.log.at(-1).msg.includes(a.name)), G.log.at(-1).msg); assert.equal(e.level, mate(G, id).level);
  const same = Object.keys(e.gear).filter(s => e.gear[s].level > e.level || e.gear[s].level < e.level - 2); assert.deepEqual(same, [], 'gear of about their level');
  const before = e.gear, slots = Object.keys(before); G.growth.share(() => W.xpToLevel(e.level)); const kept = slots.filter(s => JSON.stringify(before[s]) === JSON.stringify(e.gear[s])).length; assert.ok(kept >= slots.length / 2 && kept < slots.length, `${kept} of ${slots.length} pieces stay`);
  G.growth.share(() => 1e9); assert.equal(e.level, 25); assert.equal(earned(G, id), W.totalXpTo(25)); G.growth.share(() => 1e9); assert.equal(earned(G, id), W.totalXpTo(25), 'and no further');
  e.alive = false; e.hp = 0; assert.ok(!e.alive);
});

test('no level makes anybody weaker, whatever they wear', async () => {
  const G = await game({ level: 1 });
  for (const cls of Object.keys(G.classes)) for (const id of ['x' + cls, 'y' + cls]) {
    G.invite({ id, name: id, cls, level: 1 }); let was = [0, 0];
    for (let l = 1; l < 25; l++) { G.growth.share(() => W.xpToLevel(l)); const e = ally(G, id); assert.equal(e.level, l + 1); assert.ok(e.maxHp >= was[0] && e.power >= was[1], `${cls} at ${e.level}: ${was} -> ${e.maxHp}, ${e.power}`); was = [e.maxHp, e.power]; }
    G.leaveParty(id);
  }
});

test('whoever plays with you stays about your level, quests and all; hired companions level with you', async () => {
  const G = await game({ level: 1 }), q = cast(G, a => a.level === 1); hire(G, q); G.char.xp = 40; G.invite({ id: 'f1', name: 'Pellwyn', cls: 'mender' }); G.run(0.1);
  const quest = W.QUESTS.find(x => x.rewards.xpPct); let worst = 0, n = 0;
  while (G.char.level < 25 && n++ < 6000) {
    const lv = G.char.level, kill = L => W.xpForKill(lv, L, { groupSize: 3 }); G.growth.share(kill); G.gainXp(kill(G.char.level));
    if (n % 9 === 0) { const at = G.char.level, pay = L => W.questPay(W.worldQuestXp({ ...quest, minLevel: at }, L)); G.growth.share(pay); G.gainXp(pay(at)); }
    for (const p of G.party) worst = Math.max(worst, Math.abs(p.level - G.char.level));
  }
  assert.equal(G.char.level, 25); assert.ok(worst <= 1, `never more than a level apart: ${worst}`);
});

test('whatever pays you reaches the whole group, here or not', async () => {
  const G = await game({ level: 2 }), q = cast(G, a => a.level === 1), id = q.a.id; hire(G, q); G.run(0.1); clear(G); const e = ally(G, id);
  G.growth.share(() => 10); assert.equal(earned(G, id), 10); e.x = G.hero.x + 900; G.growth.share(() => 10); assert.equal(earned(G, id), 20);
  G.enter('town'); assert.ok(!ally(G, id)); G.growth.share(() => 10); assert.equal(earned(G, id), 30); G.growth.share(L => L * 7); assert.equal(earned(G, id), 44, 'at your level (2), not at its own (1)');
});

test('outside your group an agent earns from what it kills or helps kill, and only then', async () => {
  const G = await game({ level: 3 }); G.enter('field', { zone: 'furrowfield' }); let q = null;
  for (let i = 0; i < 300 && !q; i++) { G.run(2); q = G.agents.debug().recs.find(q => q.on && q.shown && q.line && q.place.zone === G.zoneId && q.place.part === 'roads' && q.pos?.hunt && !q.leaveAt && q.a.level <= 4 && G.agents.now() - q.start < A.TURN - 200); }
  assert.ok(q); [G.hero.x, G.hero.z] = [q.pos.x + 8, q.pos.z]; G.run(1.5); assert.ok(q.ent?.alive); clear(G); G.world.ents.filter(e => e.agentId && e !== q.ent).forEach(e => { e.x = e.z = 4000; });
  const id = q.a.id, start = () => Math.max(earned(G, id), W.totalXpTo(q.a.base)); let was = start(), lv = q.a.level; fell(G, { level: 3 }); assert.equal(start(), was, 'your kill alone');
  const xp = G.char.xp; fell(G, { level: 3, by: q.ent }); assert.equal(start() - was, W.xpForKill(3, lv)); assert.equal(G.char.xp, xp, 'theirs is not yours'); was = start(); lv = q.a.level;
  fell(G, { level: 3, helped: [q.ent] }); assert.equal(start() - was, W.xpForKill(3, lv)); assert.ok(G.char.xp > xp, 'helped: both are paid');
  was = start(); q.foe = true; fell(G, { level: 3, by: q.ent }); assert.equal(start(), was, 'not while it fights you'); q.foe = false;
  const at = q.a.level; for (let i = 0; i < 40 && q.a.level === at; i++) fell(G, { level: 5, by: q.ent }); assert.equal(q.a.level, at + 1); assert.equal(q.ent.level, at + 1); assert.equal(G.agents.near().find(o => o.id === id).level, at + 1); assert.ok(!mate(G, id));
});

test('left alone, some agents really do level where you hunt', async () => {
  const G = await game({ level: 4 }); G.enter('field', { zone: 'furrowfield' }); let q = null; for (let i = 0; i < 300 && !q; i++) { G.run(2); q = G.agents.debug().recs.find(q => q.on && q.shown && q.place?.zone === G.zoneId && q.pos?.hunt && q.a.level <= 4); }
  [G.hero.x, G.hero.z] = [q.pos.x + 14, q.pos.z]; G.run(400); assert.ok(Object.keys(G.char.grown).length >= 1, 'they earned something');
});

test('it lasts: leaving the group, zones, a dungeon, death, a reload, and only for this character', async () => {
  store.clear(); const G = await game({ level: 1, name: 'Mara' }), q = cast(G, a => a.level === 1), id = q.a.id; hire(G, q); G.run(0.1); G.growth.share(() => W.totalXpTo(4) + 7); assert.equal(mate(G, id).level, 4);
  const sane = what => { assert.equal(mate(G, id).level, 4, what); const e = ally(G, id); if (G.mode !== 'town') assert.equal(e.level, 4, what); };
  G.enter('field', { zone: 'middling_wood' }); G.run(1); sane('zone'); G.enter('dungeon', { dungeon: 'dun_root_cellar' }); G.run(0.5); sane('dungeon');
  { const e = ally(G, id); e.hp = 0; e.alive = false; G.growth.share(() => 1); assert.ok(!e.alive && e.hp === 0); } G.enter('town'); G.run(1); sane('town'); G.enter('field', { zone: 'furrowfield' }); G.run(1); sane('field');
  G.leaveParty(id); G.run(3); assert.equal(q.a.level, 4); assert.equal(Net.players().find(p => p.id === id).level, 4); G.saveLocal();
  const G2 = await game({ name: 'Mara', fresh: false }), q2 = G2.agents.get(id); assert.equal(q2.a.level, 4); assert.equal(q2.a.base, 1); hire(G2, q2); G2.run(0.1); assert.equal(ally(G2, id).level, 4); assert.equal(earned(G2, id), W.totalXpTo(4) + 8, 'to the point');
  const G3 = await game({ name: 'Nils' }); assert.equal(G3.agents.get(id).a.level, 1, 'a new character meets the cast as it is');
  store.clear(); const bad = await game({ name: 'Oda' }); bad.char.grown = { [id]: 'x', x: NaN }; assert.equal(bad.growth.levelOf(id, 1), 1); bad.char.grown[id] = -5; assert.equal(bad.growth.levelOf(id, 3), 3);
});

test('where they go follows from their new level', () => {
  const a = { ...A.createCast(3).find(a => a.level === 2) }, was = new Set(), now = new Set();
  for (let n = 0; n < 60; n++) { was.add(A.placeOf(a, n).zone); now.add(A.placeOf({ ...a, level: 12 }, n).zone); }
  for (const z of now) if (z !== 'town') assert.ok(W.ZONE[z].levels[0] <= 12 && W.ZONE[z].levels[1] >= 12); assert.notDeepEqual([...was].sort(), [...now].sort());
});

test('however long you hunt beside them, every zone keeps its company', () => {
  for (const server of [3, 4, 9]) {
    const cast = A.createCast(server).map(a => ({ ...a })); for (let k = 0; k < 30; k++) for (const a of cast) if (a.level < 25 && mayRise(cast, a)) a.level++;
    const low = cast.filter(a => a.level <= 5).length; assert.ok(low >= 25, `${low} of level 1 to 5`);
    for (const [zone, z] of Object.entries(W.ZONE)) {
      if (!A.createCast(server).some(a => A.zonesFor(a.level).includes(zone))) continue; let least = 99;
      for (let h = 0; h < 24; h++) { const t = 1.8e9 + h * 3600; least = Math.min(least, cast.filter(a => A.placeOf(a, A.turnOf(a, t).n, [zone]).zone === zone).length); }
      assert.ok(least >= 2, `${zone} (${z.levels}): only ${least}`);
    }
  }
  assert.equal(bandOf(1), 0); assert.equal(bandOf(26), -1);
});

test('two players in one group: the higher number counts for both, within bounds', async () => {
  const P = await game({ level: 2, name: 'Ann' }), Q = await game({ level: 2, name: 'Bob' }), q = cast(P, a => a.level === 1), id = q.a.id, n = q.a.i; assert.equal(P.growth.tell(), null);
  hire(P, q); hire(Q, Q.agents.get(id)); P.run(0.1); Q.run(0.1); P.growth.share(() => W.totalXpTo(3) + 5); const e = ally(Q, id); e.hp = 3;
  assert.deepEqual(P.growth.tell(), [[n, W.totalXpTo(3) + 5]]); Q.growth.heard(JSON.parse(JSON.stringify(P.growth.tell())), 2); assert.equal(mate(Q, id).level, 3); assert.equal(e.level, 3); assert.ok(e.hp < e.maxHp / 2, 'a word heals nobody');
  Q.growth.heard([[n, 5]], 2); assert.equal(mate(Q, id).level, 3, 'never down'); Q.growth.heard([[n, 1e9]], 2); assert.equal(mate(Q, id).level, 2 + GROW.over, 'no more than a few levels above who says so');
  for (const junk of [null, 'x', [null], [[n]], [[n, 'x']], [[n, NaN]], [[999, 50]], [['constructor', 1e6]], [{}]]) Q.growth.heard(junk, 20); assert.equal(mate(Q, id).level, 6);
  // over the group's channel (js/social.js)
  const sent = [], h = {}; let t = 1e5, tick; const ch = { on: (e, f) => { h[e] = f; }, send: (e, m) => sent.push([e, m]), close() { } };
  const S = createSocial(P, { canSocial: () => true, selfId: () => 'a', players: () => [], isHere: () => true, openMyChannel: () => ch, openGroupChannel: () => ch, social: async () => ({ ok: true, data: { group: { id: 1, leader_id: 'a', members: [{ id: 'a', name: 'Ann', class: 'butcher', level: 2 }, { id: 'b', name: 'Bob', class: 'mender', level: 2 }] } } }) }, { now: () => t, every: f => { tick = f; return 0; } });
  await S.start(); for (let i = 0; i < 11; i++) { t += 1000; tick(); } assert.equal(sent.filter(([e, m]) => e === 'vit' && m.g).length, 3, 'every five seconds'); assert.deepEqual(sent[0][1].g, P.growth.tell());
  const o = cast(P, a => a.level === 3); h.vit({ c: 'b', hp: 1, max: 1, l: 25, g: [[o.a.i, 1e9]] }); assert.equal(o.a.level, 2 + GROW.over, 'by the level the server says they are'); h.vit({ c: 'z', hp: 1, max: 1, l: 25, g: [[0, 1e9]] }); assert.equal(earned(P, P.agents.cast()[0].id), 0, 'nobody else is heard');
});

test('they have something to say about it', () => { const x = { r: Math.random, zone: 'Furrowfield', doing: 'x', hero: { name: 'Tess', level: 4 }, cls: 'Mender' }; for (let i = 0; i < 40; i++) assert.ok(!/undefined|NaN/.test(chatter('level', { level: 7 }, x))); });
