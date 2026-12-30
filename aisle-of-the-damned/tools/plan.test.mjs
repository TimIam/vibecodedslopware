// The group's plan (js/group-plan.js): which quest step, when they show the way and when they let you be, who starts a fight on
// what, orders first, guarding you while you work, the question and its answers.
//   node --test tools/plan.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEAD, PULL, NERVE, roleOf, starter, suitable, questGoals, choices, wish, track, attachPlan } from '../js/group-plan.js';
import { talk, temper, CODES } from '../js/plan-talk.js';
import { attachOrders, readOrder, SLICES } from '../js/orders.js';
import { march } from '../js/formation.js';
import { outdoorSurface } from '../js/nav.js';
import { dangers, settle, risky, ahead, round } from '../js/lead-way.js';
import { noticeR } from '../js/threat.js';
import * as KeepUp from '../js/keep-up.js';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';
import * as W from '../js/world.js';
import * as Q from '../js/quests.js';
import { SIEGE_QUESTS } from '../js/siege/story.js';
import { PORTAL, SIEGE_ZONE_IDS, isSiege } from '../js/siege/data.js';
import { CLASSES } from '../js/classes.js';

const DT = 1 / 30, RAT = W.MONSTERS.find(m => !m.rank && !m.livestock && m.abilities?.length < 2) || W.MONSTERS[0];
const KILL = W.QUESTS.find(q => q.objective.kill && q.level <= 6 && !W.DUNGEON[W.monsterById(q.objective.kill[0])?.zone]), SHOP = W.QUESTS.find(q => q.objective.shop_order), VISIT = W.QUESTS.find(q => q.objective.visit);
/** A field with a hero, companions of these classes and monsters at these places (each its own camp unless told), stepped the way js/game.js does. */
function rig({ you = 'hexer', team = ['bouncer'], foes = [], quest = true, prof = null, on = true, leads = true, real = 0, level = 10, r = () => 0.5, goal = null, walls = null, route = () => null, mon = KILL.objective.kill[0] } = {}) {
  const w = F.newWorld(3); if (walls) w.canStand = w.canWalk = outdoorSurface(walls, 200, 200, 0.4); const hero = F.makeHero(w, you, { x: 0, z: 0, name: 'Ann', level }), lines = [], notes = [], def = { ...RAT, id: mon };
  const G = { mode: 'field', zoneId: 'z', world: w, hero, time: 100, target: null, others: [], respawns: [], input: { dx: 0, dz: 0 }, zone: { camps: [], nodes: [] }, char: { name: 'Ann', cls: you, level, quests: Q.newQuestState(), prof: prof || { known: [], secondary: {} } }, inCombat: () => w.t - hero.lastCombatAt < 5,
    party: [{ id: 'me', name: 'Ann', me: true }], fightTarget: () => G.fight || null, nodeReady: () => true, gather: () => ({ ok: true }), social: { heard: l => lines.push(l), members: () => Array(real).fill({}), leads: () => leads } };
  const pals = team.map((cls, i) => { const id = 'pal' + i, a = F.makeHero(w, cls, { x: -1.5, z: i * 1.5 - 1.5, name: 'Pal' + i, kind: 'ally', level }); a.partyId = id; G.party.push({ id, name: a.name, cls }); return a; });
  const add = (x, z, more = {}) => { const e = F.makeMonster(w, def, { x, z, level: more.level ?? level, hp: more.hp ?? 60000, camp: more.camp ?? 'c' + x + ',' + z }); Object.assign(e, more.set || {}); e.basic.damage = 0.01; e.abilities = []; e.specials = []; return e; };
  const mobs = foes.map(([x, z, more]) => add(x, z, more));
  attachOrders(G, { say: m => notes.push(m) }); attachPlan(G, { say: m => notes.push(m), r, route });
  let goals = () => null; const ctx = () => { if (typeof G.ctx === 'function') return G.ctx(); return { level, quests: G.char.quests, prof: G.char.prof, counts: {}, zone: KILL.zone, x: hero.x, z: hero.z, npcs: [], mobs: mobs.filter(m => m.alive).map(m => ({ mon: m.monId, x: m.x, z: m.z })), nodes: [], pois: [], exits: [], dungeons: [], store: null }; };
  if (goal) { Q.accept(G.char.quests, VISIT.id); G.ctx = () => ({ level: 25, quests: { ...Q.newQuestState(), active: { [VISIT.id]: { count: 0 } } }, prof: null, counts: {}, zone: 'x', x: hero.x, z: hero.z, npcs: [], mobs: [], nodes: [], exits: [], dungeons: [], store: null, pois: [{ id: VISIT.objective.visit, x: goal[0], z: goal[1] }] }); }
  G.plan.plug({ on: () => G.on ?? on, ctx, busy: () => !!G.busy }); void goals;
  if (quest) Q.accept(G.char.quests, KILL.id);
  const move = (e, dx, dz) => { if (w.canStand) { const [x, z] = w.canStand.step(e.x, e.z, dx, dz); e.x = x; e.z = z; } else { e.x += dx; e.z += dz; } }, starts = [];
  const run = (secs, each) => { for (let i = 0; i < Math.round(secs / DT); i++) {
    G.time += DT; w.fx.length = 0; const dx = G.input.dx, dz = G.input.dz, l = H(dx, dz); hero.moving = l > 0; hero.move = l ? { x: dx / l, y: dz / l } : null; if (l) { move(hero, dx / l * 6 * DT, dz / l * 6 * DT); }
    hero.autoTarget = G.fightTarget()?.id ?? null;
    G.orders.tick(); G.plan.tick(); const form = march(w, hero, DT, {});
    const near = () => w.ents.filter(o => o.kind === 'monster' && o.alive && o.autoTarget != null && F.dist(o, hero) < 16).sort((a, b) => F.dist(a, hero) - F.dist(b, hero))[0];
    for (const e of [...w.ents]) { if (!e.alive || e === hero) continue;
      if (e.kind === 'monster') F.stepMonster(w, e, DT, move);
      else if (e.kind === 'ally') { const o = G.plan.guide(e, G.orders.guide(e, { leader: hero, target: G.fightTarget() || G.plan.prey(e) || near(), hurry: KeepUp.pace(e, hero) }, DT, move)); const was = e.autoTarget; if (o) F.stepCompanion(w, e, DT, move, { ...o, form: o.leader === hero ? form : null }); if (e.autoTarget != null && was == null && w.byId(e.autoTarget).autoTarget == null) starts.push([e.classId, e.autoTarget, G.time]); } }
    F.stepWorld(w, DT); each?.(i); } };
  const toward = (x, z) => { G.input.dx = x - hero.x; G.input.dz = z - hero.z; }, stop = () => { G.input.dx = G.input.dz = 0; };
  /** You walk behind whoever leads. */
  const after = (gap = 4) => { const L = G.plan.lead, e = L && pals.find(a => a.partyId === L.who); if (e && L.spot && H(e.x - hero.x, e.z - hero.z) > gap) toward(e.x, e.z); else stop(); };
  return { after, G, w, hero, pals, mobs, lines, notes, starts, run, toward, stop, add, P: G.plan, far: () => Math.max(...pals.map(a => F.dist(a, hero))), said: re => lines.filter(l => re.test(l.text)) };
}
const H = Math.hypot;

// ---------------------------------------------------------------- the plan
const ctxOf = (quests, more = {}) => ({ level: 10, quests, prof: null, counts: {}, zone: KILL.zone, x: 0, z: 0, npcs: [], mobs: [], nodes: [], pois: [], exits: [], dungeons: [], store: null, ...more });
test('the plan: the pinned quest, else the nearest step, and never the shop', () => {
  const st = Q.newQuestState(), other = W.QUESTS.find(q => q.objective.kill && q !== KILL && q.zone === KILL.zone && q.objective.kill[0] !== KILL.objective.kill[0] && q.level < 12); for (const q of [KILL, other, SHOP]) Q.accept(st, q.id);
  const mobs = [{ mon: KILL.objective.kill[0], x: 50, z: 0 }, { mon: other.objective.kill[0], x: 20, z: 0 }], ctx = ctxOf(st, { mobs, store: { x: 2, z: 0 } });
  assert.equal(questGoals(ctx)[0].questId, other.id, 'the nearest'); assert.equal(questGoals({ ...ctx, pin: { id: KILL.id } })[0].questId, KILL.id, 'the pinned one');
  assert.ok(!questGoals(ctx).some(c => c.questId === SHOP.id || c.spot === 'store'), 'nothing about the shop'); assert.equal(questGoals({ ...ctx, pin: { id: SHOP.id } })[0].questId, other.id, 'pinned or not');
  assert.ok(questGoals(ctx).every(c => c.kind !== 'offer')); assert.equal(questGoals({ ...ctx, level: 1 }).filter(c => W.QUESTS.find(q => q.id === c.questId)?.level > 1 + LEAD.level).length, 0, 'nothing far above you');
  const giver = W.QUESTS.find(q => !q.prereqs?.length && !q.objective.shop_order && !q.crumb && q.level < 12 && q.minLevel <= 10 && q.level > 7), l = questGoals(ctxOf(Q.newQuestState(), { npcs: [{ id: giver.giver, x: 9, z: 0 }] }), { find: true }); assert.ok(l.length && l.every(c => c.kind === 'offer'), 'find: only new ones');
});
test('nobody leads you to a siege, unless you pinned it', () => {
  const siege = SIEGE_QUESTS.find(q => q.objective.siege && !q.ruleset), st = Q.newQuestState(); Q.accept(st, siege.id); st.active[siege.id] ||= { count: 0, at: 0 }; Q.accept(st, KILL.id);
  const at = zone => ctxOf(st, { level: 25, zone, portal: { x: 5, z: 0 }, keep: isSiege(zone) ? { id: zone, x: 9, z: 0 } : null, mobs: [{ mon: KILL.objective.kill[0], x: 90, z: 0 }], exits: [] });
  for (const zone of [PORTAL.zone, SIEGE_ZONE_IDS[0]]) { const l = questGoals(at(zone)); assert.ok(l.every(c => c.questId !== siege.id && !c.portal && c.spot !== 'keep'), zone + JSON.stringify(l[0])); }
  const l = questGoals({ ...at(PORTAL.zone), pin: { id: siege.id } }); assert.equal(l[0]?.questId, siege.id, 'pinned: there you go');
  assert.ok(questGoals({ ...at(PORTAL.zone), quests: Q.newQuestState() }, { find: true }).every(c => !c.portal));
});
test('a finished quest counts: hand it in', () => {
  const st = Q.newQuestState(); Q.accept(st, KILL.id); st.active[KILL.id].count = KILL.objective.kill[1]; const g = questGoals(ctxOf(st, { npcs: [{ id: Q.turnInNpc(KILL), x: 30, z: 4 }] }))[0]; assert.equal(g.kind, 'turnin'); assert.equal(g.spot, 'npc');
});
test('the choices: levels, and only the work you have learned', () => {
  const l = choices({ level: 13, prof: { known: ['mining'], secondary: { mining: 1, lumberjacking: 0 } } }).map(o => o.label);
  assert.deepEqual(l, ['Hunt until level 14', 'Hunt until level 15', 'Guard me: I mine', 'Find us a quest', 'Just follow me']);
  assert.deepEqual(choices({ level: 24 }).filter(o => o.id === 'grind').map(o => o.n), [1]); assert.deepEqual(choices({ level: 25 }).filter(o => o.id === 'grind').map(o => o.label), ['Hunt monsters']);
  assert.equal(choices({ level: 5, prof: { known: ['lumberjacking'] }, working: 'lumberjacking' })[0].label, 'Next tree');
});
test('what you say in the chat', () => {
  const is = (t, id, more = {}) => { const w = wish(t); assert.ok(w, t); assert.equal(w.id, id, t); for (const k in more) assert.equal(w[k], more[k], t); };
  is('can we grind mobs', 'grind', { n: 1 }); is('lets grind for 2 levels', 'grind', { n: 2 }); is('hey, protect me while I chop down trees', 'gather', { prof: 'lumberjacking' }); is('can you join me while I mine materials?', 'gather', { prof: 'mining' }); is('trees', 'gather', { prof: 'lumberjacking' });
  is('guard me while i pick herbs', 'gather', { prof: 'herbalism' }); is('find us a quest', 'find'); is("let's do my quests", 'quest'); is('just follow me', 'follow'); is('not now', 'no'); is('what are we doing?', 'what'); is('next tree please', 'next');
  for (const t of ['hi', 'are you a bot?', 'thanks', 'that tree over there looks like my uncle', 'nice sword', 'where is the bank?']) assert.equal(wish(t), null, t);
});
test('a way is one line to walk along', () => {
  const w = track([[0, 0], [10, 0], [10, 10]]); assert.equal(w.len, 20); assert.deepEqual(w.at(15), [10, 5]); const p = w.find(9.5, 4, 8); assert.ok(Math.abs(p.s - 14) < 0.01 && Math.abs(p.off - 0.5) < 0.01);
});

// ---------------------------------------------------------------- who starts, and on what
test('who starts the fight, for every mix of classes', () => {
  const all = Object.keys(CLASSES);
  for (const you of all) for (const a of all) for (const b of [null, ...all]) {
    const l = [a, b].filter(Boolean).map(cls => ({ cls })), s = starter(you, l), roles = l.map(m => roleOf(m.cls)), tag = [you, a, b].join();
    if (roles.includes('tank')) { assert.equal(roleOf(s.who.cls), 'tank', tag); assert.equal(s.wait, 0, tag); }
    else if (roles.includes('damage')) { assert.equal(roleOf(s.who.cls), 'damage', tag); assert.equal(s.wait, roleOf(you) === 'tank' ? PULL.tank : 0, tag); }
    else assert.equal(s.who, null, tag);
  }
  assert.equal(starter('hexer', [{ cls: 'butcher' }, { cls: 'bouncer' }]).who.cls, 'bouncer', 'the one with the shield before the one with the cleaver');
});
test('what is worth starting on', () => {
  const m = { kind: 'monster', alive: true, level: 10, autoTarget: null }, ok = (more, o = {}) => suitable({ ...m, ...more }, { level: 10, ours: new Set([1]), ...o });
  assert.ok(ok({})); assert.ok(ok({ level: 12 })); assert.ok(!ok({ level: 13 })); assert.ok(!ok({ level: 4 })); assert.ok(ok({ level: 4 }, { any: true }));
  for (const k of ['rare', 'champion', 'elite', 'boss', 'dungeonBoss', 'worldBoss', 'grubb', 'repo', 'evading', 'ai']) assert.ok(!ok({ [k]: true }), k);
  assert.ok(ok({ champion: true }, { named: true }) && ok({ rare: 'x' }, { named: true }), 'the quest names it'); assert.ok(!ok({ boss: true }, { named: true }), 'never a boss');
  assert.ok(!ok({ autoTarget: 7 }), 'somebody else is on it'); assert.ok(ok({ autoTarget: 1 })); assert.ok(!ok({ kind: 'agent' }) && !ok({ kind: 'player' }) && !ok({ alive: false }));
});

// ---------------------------------------------------------------- showing the way
test('you stand about: one of them, and only one, goes ahead, stops in sight and says where to', () => {
  const g = rig({ team: ['stocker', 'mender', 'hexer'], foes: [[60, 0]] }); g.run(LEAD.idle - 1); assert.equal(g.lines.length, 0); assert.ok(g.far() < 6);
  g.run(5); const out = g.pals.filter(a => F.dist(a, g.hero) > 8); assert.equal(out.length, 1); assert.ok(out[0].x > 9 && out[0].x < LEAD.out + 1, 'toward it: ' + out[0].x); assert.equal(out[0].partyId, 'pal0', 'not the healer');
  assert.equal(g.lines.length, 1); assert.match(g.lines[0].text, new RegExp(KILL.title.replace(/[^\w ]/g, '.'))); assert.ok(Math.abs(Math.abs(Math.atan2(g.hero.x - out[0].x, g.hero.z - out[0].z)) - Math.abs(out[0].face)) < 0.1, 'facing you'); assert.equal(g.mobs[0].autoTarget, null);
});
test('you stay: they come back, and try again only after a good while, longer every time', () => {
  const g = rig({ foes: [[60, 0]] }), at = []; let n = 0; g.run(700, () => { if (!!g.P.lead !== !!n) { n = g.P.lead ? 1 : 0; if (n) at.push(g.G.time); } if (g.G.time % 20 < DT) { g.hero.x += 0.2 * (Math.floor(g.G.time / 20) % 2 ? 1 : -1); } });
  assert.ok(at.length >= 2 && at.length <= 4, 'tries in twelve minutes: ' + at.length); assert.ok(at[1] - at[0] > LEAD.again[0]); assert.ok(at.length < 3 || at[2] - at[1] > LEAD.again[1]); assert.ok(g.lines.length <= 2 * at.length); assert.ok(g.starts.length === 0 && g.far() < 14);
});
test('looking for a way round does not wear out their patience, nor stretch it', () => {
  const g = trip({ foes: [[34, 0, { camp: 'x' }], [60, 3]], walls: GORGE }), h = trip({ foes: [] }); for (const q of [g, h]) q.run(LEAD.keen + 6 + LEAD.wait + 4); assert.equal(h.P.lead, null); assert.equal(g.P.lead, null, 'back again all the same');
});
test('a look into the bag on the way is a pause, not the end; before you came along it is the end', () => {
  let g = trip({ foes: [] }); g.go(8); assert.equal(g.P.lead?.phase, 'lead'); g.G.busy = true; g.stop(); g.run(6); assert.ok(g.P.lead && !g.P.lead.spot, 'they wait'); g.G.busy = false; g.go(20); assert.ok(F.dist(g.hero, { x: 70, z: 0 }) < 9, 'and on: ' + g.hero.x);
  g = trip({ foes: [] }); g.go(8); g.G.busy = true; g.stop(); g.run(LEAD.window + 2); assert.equal(g.P.lead, null, 'not for ever');
  g = trip({ foes: [] }); g.run(5); assert.equal(g.P.lead?.phase, 'wait'); g.G.busy = true; g.run(0.5); assert.equal(g.P.lead, null);
});
test('nobody there: nobody is prodded for ever', () => { const g = rig({ foes: [[60, 0]] }); g.run(1500); assert.ok(g.lines.length <= 4, String(g.lines.length)); });
test('you go somewhere else: it ends at once', () => {
  const g = rig({ foes: [[60, 0]] }); g.run(18); assert.ok(g.P.lead); g.toward(-90, 10); g.run(1.5); assert.equal(g.P.lead, null); g.stop(); g.run(30); assert.equal(g.P.lead, null, 'and not again straight away');
});
test('an order, or "not now", ends it at once', () => {
  let g = rig({ foes: [[60, 0]] }); g.run(18); assert.ok(g.P.lead); g.G.orders.give('back'); assert.equal(g.P.lead, null); g.run(30); assert.equal(g.P.lead, null);
  g = rig({ foes: [[60, 0]] }); g.run(18); assert.ok(g.P.hear('party', 'not now')); assert.equal(g.P.lead, null); g.run(LEAD.rest.no - 60, i => { if (i % 900 === 0) g.hero.x += 0.2; }); assert.equal(g.P.lead, null);
});
test('not while you are busy, fighting, dead, or with the setting off', () => {
  for (const [what, f] of Object.entries({ window: G => { G.busy = true; }, fishing: G => { G.fishing = {}; }, eating: G => { G.eating = {}; }, trade: G => { G.trade = { on: {} }; }, chopping: G => { G.hero.chopping = {}; }, riding: G => { G.riding = () => true; }, fight: G => { G.inCombat = () => true; }, ghost: G => { G.char.ghost = true; }, setting: G => { G.on = false; }, shop: G => { G.mode = 'shop'; }, home: G => { G.mode = 'loft'; }, pvp: G => { G.pvp = { active: true }; } })) {
    const g = rig({ foes: [[60, 0]] }); f(g.G); g.run(40); assert.equal(g.P.lead, null, what); assert.equal(g.lines.length, 0, what);
  }
});
test('you come along: they lead on, a little ahead, and start the fight themselves', () => {
  const g = rig({ you: 'hexer', team: ['bouncer', 'mender'], foes: [[60, 0, { hp: 300 }], [90, 0]] }); g.run(18); assert.ok(g.P.lead?.phase === 'wait'); let ahead = 0, n = 0;
  g.run(12, () => { if (g.mobs[0].autoTarget != null || g.P.target) return g.stop(); g.toward(60, 0); if (g.hero.x > 8 && g.hero.x < 35) { ahead += g.pals[0].x - g.hero.x; n++; } });
  assert.ok(ahead / n > 3.5 && ahead / n < 10, 'ahead by ' + ahead / n); assert.equal(g.starts[0][0], 'bouncer'); assert.equal(g.starts[0][1], g.mobs[0].id); assert.equal(g.G.target, null, 'your own attack starts nothing'); assert.equal(g.hero.autoTarget, null);
});
test('beside the road to it: another camp is walked round, not into', () => {
  const g = rig({ foes: [[60, 0], [14, 0, { set: { monId: 'other' } }]] }); g.run(20); assert.equal(g.mobs[1].autoTarget, null); assert.ok(F.dist(g.pals[0], g.mobs[1]) > g.mobs[1].aggroR);
});

// ---------------------------------------------------------------- fighting
const hunt = o => { const g = rig({ foes: [[13, 0]], quest: false, ...o }); g.P.choose({ id: 'grind', n: 1 }); return g; };
test('hunting: they start without an order, in their roles', () => {
  let g = hunt({ you: 'hexer', team: ['mender', 'stocker', 'butcher'] }); g.run(4); assert.equal(g.starts[0]?.[0], 'butcher', 'the tank first');
  g = hunt({ you: 'mender', team: ['stocker'] }); g.run(4); assert.equal(g.starts[0]?.[0], 'stocker', 'you heal: the damage goes in');
  g = hunt({ you: 'bouncer', team: ['stocker'] }); const t0 = g.G.time; g.run(8); assert.equal(g.starts[0]?.[0], 'stocker'); assert.ok(g.starts[0][2] - t0 > PULL.tank, 'you are the tank: your moment');
  g = hunt({ you: 'bouncer', team: ['stocker'] }); g.run(1); g.G.fight = g.mobs[0]; g.run(4); assert.ok(g.pals[0].autoTarget === g.mobs[0].id, 'you went in: they follow');
  g = hunt({ you: 'hexer', team: ['mender'] }); g.run(20); assert.equal(g.starts.length, 0, 'a healer never starts'); assert.equal(g.mobs[0].autoTarget, null); assert.equal(g.lines.filter(l => /heal|patch|on your feet/i.test(l.text)).length, 1, 'and says so once');
  g.G.fight = g.mobs[0]; g.hero.x = 11; g.mobs[0].basic.damage = 0; g.hero.hp = g.hero.maxHp * 0.4; const hp = g.hero.hp; g.run(6); assert.ok(g.hero.hp > hp * 1.2, 'and then heals');
});
test('not while somebody is low, you hide, you walk away, or nobody is at the keys', () => {
  let g = hunt({}); g.hero.hp = g.hero.maxHp * 0.3; g.run(1.5, () => { g.hero.hp = g.hero.maxHp * 0.3; }); assert.equal(g.starts.length, 0);
  g = hunt({ you: 'mender' }); g.hero.res.cur = 1; g.run(1.5, () => { g.hero.res.cur = 1; }); assert.equal(g.starts.length, 0, 'the healer has no mana');
  g = hunt({ you: 'shoplifter' }); g.hero.stealthed = true; g.run(3, () => { g.hero.stealthed = true; }); assert.equal(g.starts.length, 0, 'hidden');
  g = hunt({ foes: [[17, 0]] }); g.toward(-90, 0); g.run(1); assert.equal(g.starts.length, 0);
  g = hunt({ foes: [[80, 0]] }); g.run(PULL.away + 5); g.mobs.push(g.add(14, 0)); g.run(20); assert.equal(g.starts.length, 0, 'away from the keyboard'); g.hero.x += 0.5; g.run(4); assert.ok(g.starts.length, 'back again');
});
test('one group of enemies at a time, and not one that brings an elite', () => {
  let g = hunt({ foes: [[12, 0], [0, 15], [-14, 0]] }); g.run(12); assert.equal(g.mobs.filter(m => m.autoTarget != null).length, 1);
  g = hunt({ foes: [[12, 0, { camp: 'x' }], [14, 1, { camp: 'x', set: { elite: true, champion: true } }]] }); g.run(6); assert.equal(g.starts.length, 0);
});
test('orders win: leave alone, hold, fall back, attack', () => {
  let g = hunt({ foes: [[12, 0], [0, 13]] }); g.G.orders.give('leave', { foe: g.mobs[0] }); g.run(8); assert.ok(!g.starts.some(s => s[1] === g.mobs[0].id)); assert.equal(g.starts[0]?.[1], g.mobs[1].id);
  g = hunt({}); g.G.orders.give('gather', { x: -4, z: 0 }); g.run(10); assert.equal(g.starts.length, 0, 'holding the spot');
  g = hunt({}); g.G.orders.give('back'); g.run(5); assert.equal(g.starts.length, 0, 'fallen back');
  g = hunt({ foes: [[12, 0], [0, 16]] }); g.G.orders.give('attack', { foe: g.mobs[1] }); g.run(5); assert.equal(g.starts[0]?.[1], g.mobs[1].id, 'the marked one');
});
test('a dungeon: no nearer to a boss', () => {
  const g = hunt({ foes: [[12, 0], [20, 0, { set: { boss: true, dungeonBoss: true } }]] }); g.G.mode = 'dungeon'; g.G.dq = { target: () => ({ gx: 40, gz: 0, label: 'x', quest: 'y' }) }; g.run(25); assert.equal(g.starts.length, 0); assert.ok(g.pals[0].x < 20 - LEAD.boss + 1.5, String(g.pals[0].x));
});
test('the battle cry: from tanks, and very rarely', () => {
  const g = hunt({ r: () => 0.001 }); g.run(4); assert.equal(g.lines.filter(l => l.text === l.text.toUpperCase() && /[A-Z]{4}/.test(l.text)).length, 1); assert.ok(PULL.cry <= 0.03 && PULL.cryGap >= 600);
  for (let i = 0; i < 40; i++) assert.ok(!/leeroy|jenkins/i.test(talk('cry', { r: Math.random, temper: 'lively' })));
});

// ---------------------------------------------------------------- the enemies on the way
const trip = o => { const g = rig({ quest: false, goal: [70, 0], team: ['bouncer', 'mender', 'hexer'], ...o }); g.P.choose({ id: 'quest' }); g.touched = new Set(); g.go = (secs, f) => g.run(secs, i => { g.after(); for (const m of g.mobs) if (m.autoTarget != null) g.touched.add(m); f?.(i); }); return g; };
test('a camp beside the way: round it, with room to spare, and nobody notices', () => {
  const g = trip({ foes: [[30, 3], [32, 4], [48, -6]], walls: [] }); let near = 1e9; g.go(30, () => { for (const m of g.mobs) for (const e of [g.hero, ...g.pals]) near = Math.min(near, F.dist(e, m) - noticeR(m)); });
  assert.ok(F.dist(g.hero, { x: 70, z: 0 }) < 9, 'there: ' + g.hero.x); assert.equal(g.touched.size, 0); assert.ok(near > 0.3, 'nearest ' + near); assert.equal(g.starts.length, 0);
});
test('straight through is what it was before: the same trip without it wakes them', () => { LEAD.avoid = false; try { const g = trip({ foes: [[30, 3], [32, 4], [48, -6]] }); g.go(25); assert.ok(g.touched.size > 0); } finally { LEAD.avoid = true; } });
test('what would not attack is no obstacle; the strong ones get more room; one going home counts at home too', () => {
  const g = rig({ foes: [[10, 0], [20, 0], [30, 0], [40, 0]] }), [cow, elite, home, rat] = g.mobs; cow.def = { ...cow.def, livestock: true }; elite.elite = true; home.home = [30, 20]; const l = dangers(g.w, 1, { x: 20, z: 0 }, 60, LEAD, { big: m => m.elite });
  assert.ok(!l.some(d => d.m === cow)); assert.equal(l.find(d => d.m === elite).r - l.find(d => d.m === rat).r, LEAD.wide - LEAD.berth); assert.equal(l.filter(d => d.m === home).length, 2); assert.ok(risky(g.w, l, 30, 15)); assert.equal(risky(g.w, l, 2, 0), null);
  assert.equal(noticeR({ aggroR: 5 }), 5); g.w.cliff = () => true; assert.equal(risky(g.w, l, 30, 15), null, 'a cliff between');
});
const GORGE = [{ x: 35, z: 105, hw: 12, hd: 100 }, { x: 35, z: -105, hw: 12, hd: 100 }];      // ten metres wide, 23 long, and no other way
test('a camp across the only way: they stop short of it and ask', () => {
  const g = trip({ foes: [[34, 0, { camp: 'x', hp: 700 }], [36, 1, { camp: 'x', hp: 700 }]], walls: GORGE }); g.run(9, () => { const L = g.P.lead; if (!L?.block?.asked) g.after(); else g.stop(); });
  const L = g.P.lead; assert.ok(L?.block?.asked); assert.equal(g.touched.size, 0); assert.ok(g.pals.every(a => g.mobs.every(m => F.dist(a, m) > noticeR(m)))); assert.equal(g.said(/way|past/i).length, 1); assert.equal(L.block.pack.length, 2);
  g.stop(); assert.ok(g.P.clear(true)); g.go(3); assert.equal(g.starts[0]?.[0], 'bouncer', 'the tank starts'); for (const m of g.mobs) m.hp = 1; g.go(30, () => { g.hero.hp = g.hero.maxHp; }); assert.ok(g.mobs.every(m => !m.alive)); assert.ok(F.dist(g.hero, { x: 70, z: 0 }) < 9, 'and on they go: ' + g.hero.x);
});
test('standing by them, or hitting one, is a yes; staying away is not', () => {
  const at = () => { const g = trip({ foes: [[34, 0, { camp: 'x' }], [36, 1, { camp: 'x' }]], walls: GORGE }); g.run(12, () => { if (g.P.lead?.block?.asked) g.stop(); else g.after(); }); return g; };
  let g = at(); assert.equal(g.starts.length, 0, 'not without you'); g.go(6, () => { const e = g.pals.find(a => a.partyId === g.P.lead?.who); if (e && F.dist(e, g.hero) > 1.6 && !g.starts.length) g.toward(e.x, e.z); }); assert.ok(g.starts.length, 'you came up beside them');
  g = at(); g.G.fight = g.mobs[0]; g.run(2); assert.ok(g.P.lead?.clear || g.starts.length || g.pals.some(a => a.autoTarget === g.mobs[0].id), 'you hit one');
  g = at(); g.run(LEAD.answer + 2); assert.equal(g.starts.length, 0); assert.equal(g.P.lead, null, 'no answer: they come back');
});
test('no: another way however long, or none', () => {
  let g = trip({ foes: [[34, 0, { camp: 'x' }]], walls: GORGE }); g.run(12, () => { if (g.P.lead?.block?.asked) g.stop(); else g.after(); }); assert.ok(g.P.hear('party', 'no')); g.run(2); assert.equal(g.P.lead, null); g.run(20); assert.equal(g.starts.length + g.touched.size, 0);
  g = trip({ foes: [[34, 0, { camp: 'x' }]], walls: [GORGE[0], { x: 35, z: -30, hw: 12, hd: 25 }] }); g.run(12, () => { if (g.P.lead?.block?.asked) g.stop(); else g.after(); }); assert.ok(g.P.lead?.block?.asked, 'longer than it is worth unasked'); assert.ok(g.P.clear(false)); g.run(2); assert.ok(g.P.lead && !g.P.lead.block, 'but there is one'); g.go(45); assert.ok(F.dist(g.hero, { x: 70, z: 0 }) < 9, String(g.hero.x)); assert.equal(g.touched.size, 0);
});
test('too strong for the group: not suggested at all', () => {
  const g = trip({ foes: [[34, 0, { set: { elite: true } }]], walls: GORGE }); g.run(14, () => g.after()); assert.ok(!g.P.lead?.block?.asked); assert.equal(g.P.lead, null); assert.equal(g.said(/odds|chew/).length, 1); assert.equal(g.touched.size + g.starts.length, 0);
});
test('something attacks on the way: they stop, a tank takes it off you, and then they lead on', () => {
  const g = trip({ foes: [] }); g.go(8); assert.ok(g.P.lead?.phase === 'lead'); const m = g.add(g.hero.x - 7, 4, { hp: 900 }); g.mobs.push(m); m.autoTarget = g.hero.id; const x = g.hero.x; g.run(0.6); g.stop(); assert.ok(!g.P.lead?.spot, 'no running on'); g.run(5); assert.ok(g.pals.filter(a => a.autoTarget === m.id).length >= 2, 'all of them on it'); assert.equal(m.autoTarget, g.pals[0].id, 'off you');
  void x; m.hp = 1; g.go(24); assert.ok(!m.alive); assert.ok(F.dist(g.hero, { x: 70, z: 0 }) < 9, 'there all the same');
});
test('the one in front is attacked far from you: back to you with it, and everybody at it', () => {
  const g = trip({ foes: [], team: ['bouncer', 'hexer'] }); g.go(8); const a = g.pals[0]; g.stop(); a.x = g.hero.x + 24; a.z = 0; const m = g.add(a.x + 4, 0); g.mobs.push(m); m.autoTarget = a.id; g.run(6); assert.ok(F.dist(a, g.hero) < LEAD.back + 2, 'back: ' + F.dist(a, g.hero)); assert.ok(g.pals.every(p => p.autoTarget === m.id)); assert.ok(F.dist(m, g.hero) < 20);
});
test('after a fight everybody gets well first', () => {
  const g = trip({ foes: [] }); g.go(8); const m = g.add(g.hero.x + 5, 3, { hp: 300 }); g.mobs.push(m); m.autoTarget = g.hero.id; g.go(5); m.alive = false; g.pals[1].hp = g.pals[1].maxHp * 0.3; const x = g.hero.x; g.run(4, () => { g.after(); g.pals[1].hp = Math.min(g.pals[1].hp, g.pals[1].maxHp * 0.5); }); assert.ok(!g.P.lead?.spot && g.hero.x - x < 3, 'they wait'); g.pals[1].hp = g.pals[1].maxHp; g.go(20); assert.ok(F.dist(g.hero, { x: 70, z: 0 }) < 9);
});
test('where they wait for you is safe, and stays so when an enemy walks up', () => {
  const g = trip({ foes: [[60, 0]] }); g.run(5); assert.equal(g.P.lead?.phase, 'wait'); const a = g.pals[0], m = g.mobs[0]; m.home = [a.x + 14, 0]; m.x = a.x + 14; let min = 1e9; g.run(5, i => { if (i < 90) { m.x -= 0.03; m.home[0] = m.x; } min = Math.min(min, F.dist(a, m) - noticeR(m)); }); assert.equal(m.autoTarget, null); assert.ok(min > 0, String(min));
});
test('held by something a blow would break: left alone and no attacker, while the others are fought; free again it counts', () => {
  const hold = (g, m, kind = 'mez', secs = 60) => { m.cc[kind] = { until: g.w.t + secs, src: g.hero.id, slow: 0, soaked: 0 }; };
  let g = hunt({ foes: [[12, 0]] }); hold(g, g.mobs[0]); g.run(6); assert.equal(g.starts.length, 0, 'not started on');
  for (const [kind, spared] of [['mez', true], ['root', true], ['fear', true], ['stun', false], ['snare', false]]) { const h = hunt({ foes: [[12, 0]] }); hold(h, h.mobs[0], kind); h.run(3); assert.equal(h.starts.length === 0, spared, kind); }
  g = trip({ foes: [] }); g.go(6); const [a, b] = [g.add(g.hero.x + 4, 5), g.add(g.hero.x + 4, -5)]; a.autoTarget = b.autoTarget = g.hero.id; hold(g, a, 'mez', 4); g.stop(); g.run(0.6); assert.ok(g.pals.every(p => p.autoTarget === b.id), 'the one that is awake'); b.alive = false; g.run(1); assert.ok(g.pals.every(p => p.autoTarget !== a.id) && a.hp === a.maxHp); assert.equal(g.P.lead?.spot ?? null, null, 'nor do they run on and leave it');
  g.run(3.2); assert.ok(g.pals.every(p => p.autoTarget === a.id), 'awake: at once again');
  g = hunt({ foes: [[12, 0], [0, 40]], team: ['hexer', 'stocker'] }); hold(g, g.mobs[0], 'mez', 30); g.run(5); assert.equal(g.starts.length, 0, 'your first cast is control: no signal to attack it'); const c = g.add(9, 6); c.autoTarget = g.hero.id; g.run(1); assert.ok(g.pals.every(p => p.autoTarget === c.id), 'but its friend that comes is'); assert.equal(g.mobs[0].hp, g.mobs[0].maxHp);
  g = hunt({ foes: [[12, 0]], team: ['bouncer', 'mender', 'greeter', 'auditor'] }); let idle = 0; g.run(14, () => { if (g.mobs[0].autoTarget != null && !g.pals.some(p => p.autoTarget === g.mobs[0].id)) idle++; }); assert.ok(g.mobs[0].hp < g.mobs[0].maxHp && idle < 15, 'their own roots do not stop their fight: ' + idle);
  const ctl = hunt({ foes: [[12, 0]] }); ctl.G.control = { mayHit: () => false }; ctl.run(4); assert.equal(ctl.starts.length, 0, 'js/control.js has the last word when it is there');
});
test('a way round is a real way: walkable, out of sight, and not looked for without end', () => {
  const g = rig({ foes: [[20, 0], [24, 6], [22, -8]], walls: [{ x: 10, z: 0, r: 3 }] }), l = dangers(g.w, 1, { x: 20, z: 0 }, 60, LEAD), p = round(g.w, l, [0, 0], [50, 0], 140, 4000); assert.ok(p?.length > 2); const t = track(p); assert.equal(ahead(g.w, l, t, 0, t.len), null);
  for (let i = 1; i < p.length; i++) assert.ok(g.w.canStand.clearLine(...p[i - 1], ...p[i])); assert.equal(round(g.w, l, [0, 0], [50, 0], 52, 4000), null, 'too long'); assert.equal(round(g.w, l, [0, 0], [50, 0], 140, 20), null, 'too many cells'); assert.equal(round(g.w, l, [0, 0], [21, 0], 140, 4000), null, 'the end is in sight of them');
});

test('a way that doubles back is no standoff: they wait a step further on, not beside you', () => {
  const g = trip({ goal: [0, 60], foes: [], route: () => [[12, 0], [0.5, 0.5], [-6, 8], [0, 60]] }); let most = 0, still = 0, x = 0, z = 0, there = false; g.go(20, () => { there ||= F.dist(g.hero, { x: 0, z: 60 }) < 9; if (there) return; still = H(g.hero.x - x, g.hero.z - z) > 0.01 || !g.P.lead?.followed ? 0 : still + DT; x = g.hero.x; z = g.hero.z; most = Math.max(most, still); }); assert.ok(there); assert.ok(most < 3, 'stood ' + most);
  const near = settle([{ x: 10, z: 0, r: 12, core: 6 }, { x: -4, z: 0, r: 12, core: 6 }, { x: 40, z: 0, r: 12, core: 6 }], [0, 0], LEAD.shy); assert.equal(near.length, 2, 'the one that sees you already is no reason to turn'); assert.ok(near[0].r < 10 && near[0].r > 6); assert.equal(near[1].r, 12);
});

// ---------------------------------------------------------------- your work
const lumber = { known: ['lumberjacking'], secondary: { lumberjacking: 50 } };
test('guarding you: they stay round you, take what comes near off you, and leave the rest be', () => {
  const g = rig({ quest: false, prof: lumber, team: ['bouncer', 'stocker'], foes: [[26, 0], [0, 40]] }); assert.ok(g.P.choose({ id: 'gather', prof: 'lumberjacking' })); g.run(40, i => { if (i % 200 === 0) g.G.gather('n'); }); assert.equal(g.starts.length, 0, 'far ones stay'); assert.ok(g.far() < 5, 'no wandering'); assert.equal(g.P.lead, null);
  const near = g.add(g.hero.x - 10.5, 0); near.aggroR = 9; g.run(3); assert.equal(g.starts[0]?.[1], near.id, 'before it notices you');
  const on = g.add(g.hero.x + 9, 3); near.alive = false; on.autoTarget = g.hero.id; g.run(2); assert.ok(g.pals.every(a => a.autoTarget === on.id), 'off you');
});
test('the next tree on request, and "done?" when the work has stopped', () => {
  const g = rig({ quest: false, prof: lumber }); g.run(0.5); g.G.zone.nodes = [{ id: 'a', prof: 'lumberjacking', tier: 1, name: 'Red Oak', x: 30, z: 0 }, { id: 'b', prof: 'mining', tier: 1, name: 'Tin', x: 8, z: 0 }];
  g.P.choose({ id: 'gather', prof: 'lumberjacking' }); assert.ok(g.P.hear('party', 'next tree')); g.run(6); assert.equal(g.P.lead?.goal.name, 'Red Oak'); assert.ok(g.pals[0].x > 8);
  g.toward(30, 0); g.run(4.4); g.stop(); g.run(1); assert.equal(g.P.lead, null, 'there'); g.run(PULL.idle + 10, i => { if (i % 600 === 0) g.hero.x += 0.2; }); assert.equal(g.P.now.id, 'quest'); assert.ok(g.P.card(), 'and what next?');
  const h = rig({ quest: false }); assert.equal(h.P.choose({ id: 'gather', prof: 'mining' }), false, 'not learned');
});

// ---------------------------------------------------------------- the question
test('no quest: one asks, you answer, they do it, say when it is done and ask again', () => {
  const g = rig({ quest: false, team: ['bouncer', 'mender'], foes: [[14, 0]] }); g.run(LEAD.idle + 4); const c = g.P.card(); assert.ok(c); assert.equal(c.by, 'them'); assert.equal(g.lines.length, 1); assert.ok(c.options.length >= 4);
  assert.ok(g.P.hear('party', 'can we grind for a level')); assert.equal(g.P.card(), null); assert.deepEqual([g.P.now.id, g.P.now.to], ['grind', 11]); assert.equal(g.lines.length, 2, 'confirmed'); g.run(4); assert.equal(g.starts[0]?.[0], 'bouncer'); g.run(3);
  assert.equal(g.P.card(), null); g.P.open(); assert.equal(g.P.card(), null, 'never in a fight'); g.P.shut(); g.mobs[0].alive = false; g.G.char.level = 11; g.run(1); assert.ok(g.said(/11/).length >= 1, 'done'); g.run(12); assert.ok(g.P.card(), 'and what next?');
});
test('unanswered, it is not asked again for a long time; with a quest it is not asked', () => {
  const g = rig({ quest: false }); g.run(400, i => { if (i % 900 === 0) g.hero.x += 0.2; }); assert.equal(g.lines.length, 1); const q = rig({ foes: [[60, 0]] }); q.run(25); assert.equal(q.P.card(), null);
});
test('with real players: only the leader has a plan, and nothing about it goes over the channel', () => {
  let g = rig({ foes: [[60, 0]], real: 1, leads: false }); g.run(40); assert.equal(g.P.lead, null); assert.equal(g.lines.length, 0); assert.equal(g.P.choose({ id: 'grind', n: 1 }), false); assert.equal(g.P.now.id, 'quest');
  g = rig({ foes: [[60, 0]], real: 1, leads: true }); g.run(18); assert.ok(g.P.lead); assert.equal(readOrder({ v: 1, c: 'bob', o: 'plan', s: 'f:z', i: 1 }), null); assert.ok(SLICES.some(s => s.id === 'plan'));
});
test('a fighter who is in no list of the group is left to itself', () => {
  const g = rig({ foes: [[60, 0]] }); delete g.pals[0].partyId; assert.equal(g.P.posted(g.pals[0]), false); g.run(20); assert.equal(g.P.lead, null); assert.equal(g.P.prey(g.pals[0]), null);
});
test('the group is gone: so is the plan', () => { const g = hunt({}); g.run(1); g.G.party.length = 1; g.run(0.5); assert.equal(g.P.now.chosen, false); assert.equal(g.P.target, null); });

// ---------------------------------------------------------------- the words
test('every line is short, whole and not said twice in a row', () => {
  const x = { hero: 'Ann', me: 'Pim', level: 4, name: 'Flour Mite', quest: 'The Long Loaf', to: 'Furrowfield', what: 'tree', work: 'chop trees' };
  for (const code of CODES) for (const t of ['lively', 'friendly', 'shy', 'grumpy']) { let last = null; for (let i = 0; i < 25; i++) { const s = talk(code, { ...x, temper: t, r: Math.random, not: last ? [last] : [] }); assert.ok(s && s.length < 130 && !/undefined|null|\$\{/.test(s), code + ': ' + s); assert.ok(!/—/.test(s)); last = s; } }
  assert.equal(temper('pal0'), temper('pal0')); assert.equal(talk('nope', x), null);
});
test('are you a computer? A hired companion says yes', () => {
  const g = rig({}); assert.ok(g.P.hear('party', 'are you a bot?')); assert.match(g.lines[0].text, /computer|bot|run by the game/i); assert.equal(g.P.hear('party', 'nice weather'), false);
});

// ---------------------------------------------------------------- how bold they are
const NERVES = [0, 1, 2, 3, 4], withNerve = (g, n) => { g.P.plug({ nerve: () => n }); return g; };
test('the bar: five steps, the middle one is what it always was, and each is bolder than the one before', () => {
  assert.equal(NERVE.length, 5); const m = NERVE[2]; assert.deepEqual([m.above, m.berth, m.wide, m.detour, m.pack, m.breath, m.hot, m.low], [PULL.above, LEAD.berth, LEAD.wide, LEAD.detour, LEAD.pack, PULL.breath, PULL.hot, [PULL.hp, PULL.mate, PULL.mana]]);
  for (let i = 1; i < 5; i++) { const a = NERVE[i - 1], b = NERVE[i]; assert.ok(b.above >= a.above && b.reach > a.reach && b.berth < a.berth && b.detour[1] < a.detour[1] && b.pack > a.pack && b.breath < a.breath && b.hot > a.hot && b.low.every((x, k) => x < a.low[k]) && b.well.every((x, k) => x < a.well[k]), b.name); assert.ok(b.reach * PULL.reach < PULL.clear); }
});
test('a pack in the way: the careful ask, the bold clear it', () => {
  for (const n of NERVES) { const g = withNerve(trip({ foes: [[34, 0, { camp: 'x', hp: 700 }], [36, 1, { camp: 'x', hp: 700 }]], walls: GORGE }), n); let asked = false; g.run(16, () => { asked ||= !!g.P.lead?.block?.asked; if (asked) g.stop(); else g.after(); g.hero.hp = g.hero.maxHp; }); assert.equal(asked, n < 3, NERVE[n].name); assert.equal(g.starts.length > 0, n >= 3, NERVE[n].name + ' starts'); }
});
test('levels, distance and health decide by the bar; a boss never', () => {
  const pulls = (n, foes, f) => { const g = withNerve(hunt({ foes }), n); f?.(g); g.run(6); return g.starts.length > 0; };
  assert.deepEqual(NERVES.map(n => pulls(n, [[10, 0, { level: 13 }]])), [false, false, false, false, true]); assert.deepEqual(NERVES.map(n => pulls(n, [[10, 0, { level: 11 }]])), [false, true, true, true, true]);
  assert.deepEqual(NERVES.map(n => pulls(n, [[22, 0]])), [false, false, false, true, true]); assert.deepEqual(NERVES.map(n => pulls(n, [[9, 0]], g => { g.hero.hp = g.hero.maxHp * 0.5; })), [false, false, false, true, true]);
  assert.ok(NERVES.every(n => !pulls(n, [[9, 0, { set: { boss: true } }]])));
});
test('the pack is cleared too when you never chose a plan yourself', () => {
  const g = trip({ foes: [[34, 0, { camp: 'x', hp: 700 }]], walls: GORGE }); g.P.now.chosen = false; g.run(LEAD.idle + 20, () => { if (g.P.lead?.block?.asked) g.stop(); else g.after(); }); assert.ok(g.P.lead?.block?.asked); assert.ok(g.P.clear(true)); g.run(5); assert.ok(g.starts.length, 'they start');
});
