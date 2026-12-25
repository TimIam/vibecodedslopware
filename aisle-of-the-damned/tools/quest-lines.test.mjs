// The quests of every zone take a character through it, and on to the next (docs/ROADS.md, QUESTS).
//   node --test aisle-of-the-damned/tools/quest-lines.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/world.js';
import * as Q from '../js/quests.js';
import * as Z from '../js/zone.js';
import * as T from '../js/townsfolk.js';
import { pickQuestTarget, routeStep } from '../js/questnav.js';
import { GIVERS, ROADS_ON, TEXTS, LINES } from '../js/quest-lines.js';
import { nominal, entryOf, playZone, newWalker, roadsFrom, HOME1 } from './quest-sim.mjs';

const LINE = Object.values(Q.ZONE_LINE).flat(), ADDED = W.QUESTS.filter(q => q.added), ROADS = W.QUESTS.filter(q => q.crumb);
const fields = new Map(), field = id => fields.get(id) || fields.set(id, Z.buildZone(id)).get(id);
// What main.js questCtx tells the arrow, with everything where the zone really has it.
const maps = new Map();
function ctxOf(zone, c, counts = {}) {
  let m = maps.get(zone);
  if (!m) {
    if (zone === 'town') m = { npcs: Z.townQuestGivers().map((n, i) => ({ id: n.id, x: i * 4, z: 0 })), mobs: [], pois: null, exits: [{ to: 'middling_wood', x: 0, z: 90 }], dungeons: [], x: 0, z: 5 };
    else {
      const f = field(zone);
      m = { npcs: f.npcs.map(n => ({ id: n.id, x: n.x, z: n.z })), mobs: f.camps.flatMap(k => k.members.map(e => ({ mon: e.def, x: e.x, z: e.z }))), pois: f.pois,
        exits: f.exits.map(e => ({ to: e.to, x: e.x, z: e.z })), dungeons: f.dungeons, x: 0, z: 0 };
    }
    maps.set(zone, m);
  }
  return { ...m, nodes: [], store: null, zone, level: c.level, quests: c.quests, counts };
}
const pick = (zone, c, counts) => pickQuestTarget(ctxOf(zone, c, counts));
const once = t => t && !Q.quest(t.questId)?.repeatable;

test('data: every quest of a line exists where it says, at a sensible level, with its own words', () => {
  const ids = new Set(), titles = new Set(), texts = new Set();
  for (const q of W.QUESTS) { assert.ok(!ids.has(q.id), `${q.id} twice`); ids.add(q.id); }
  for (const g of GIVERS) assert.equal(W.NPCS.filter(n => n.name === g.name || n.id === g.id).length, 1, `${g.name} is somebody else too`);
  for (const id of Object.keys(TEXTS)) assert.ok(ids.has(id), `words for a quest that is not there: ${id}`);
  for (const q of W.QUESTS) {
    assert.ok(q.text, `${q.id} says nothing`); assert.ok(!texts.has(q.text), `${q.id} repeats another's words`); texts.add(q.text);
    assert.ok(!titles.has(q.title), `${q.title} twice`); titles.add(q.title);
    assert.ok(q.text.length <= 230, `${q.id}: ${q.text.length} letters`);
    assert.match(q.text, /^[\x20-\x7e]+$/, q.id);
  }
  for (const q of LINE) {
    const o = Q.objectiveOf(q), zone = W.ZONE[q.zone], giver = W.NPC[q.giver];
    assert.equal(giver.zone, q.zone, `${q.id}: ${q.giver} lives elsewhere`);
    assert.ok(q.level >= zone.levels[0] && q.level <= zone.levels[1], `${q.id}: level ${q.level} in ${q.zone} ${zone.levels}`);
    assert.ok(q.minLevel >= zone.levels[0] - 3 && q.minLevel <= q.level, `${q.id}: opens at ${q.minLevel}`);
    assert.ok(q.rewards.xpPct >= 5 && q.rewards.xpPct <= 15, `${q.id}: ${q.rewards.xpPct}%`);
    if (o.type === 'visit') { assert.ok(W.ZONE_POIS[q.zone].some(p => p.id === o.target), `${q.id}: no ${o.target} in ${q.zone}`); continue; }
    const m = W.monsterById(o.type === 'kill' ? o.target : o.from);
    const here = field(q.zone).camps.flatMap(c => c.members).filter(e => e.def === m?.id);
    assert.ok(here.length >= (o.bounty ? 1 : 12), `${q.id}: ${here.length} ${m?.id} in ${q.zone}`);
    if (!o.bounty) assert.ok(here.filter(e => Math.abs(e.level - q.level) <= 2).length >= 8, `${q.id}: ${m.id} of level ${q.level}`);
    assert.ok(q.level >= m.levels[0] - 1 && q.level <= m.levels[1] + 1, `${q.id}: level ${q.level}, ${m.id} ${m.levels}`);
    assert.ok(o.n <= 12, `${q.id}: ${o.n}`);
    if (o.type !== 'kill') { assert.ok(W.WORLD_GOODS[o.target], q.id); assert.ok(m.goods?.includes(o.target), `${q.id}: ${m.id} does not carry ${o.target}`); }
    if (o.to) assert.equal(W.NPC[o.to].zone, q.zone, `${q.id}: ${o.to}`);
  }
  for (const q of ADDED) for (const p of q.prereqs) assert.ok(Q.quest(p).minLevel <= q.minLevel && Q.quest(p).zone === q.zone, `${q.id} after ${p}`);
  for (const zone of Object.keys(LINES)) {
    const own = LINE.filter(q => q.zone === zone);
    assert.ok(new Set(own.map(q => q.giver)).size >= 2, `${zone}: one giver`);
    assert.ok(new Set(own.map(q => Q.objectiveOf(q).type)).size >= 2, `${zone}: one kind of work`);
  }
});

test('zones: the quests of every zone, alone, take you from its bottom to its top', () => {
  for (const z of W.ZONES) {
    const r = nominal(z.id);
    assert.ok((r.part >= 1.02 || r.spare >= 2) && r.to >= r.top, `${z.id}: ${Math.round(r.part * 100)}% of the way from ${r.from} to ${r.top}`);
    assert.deepEqual(r.left, [], `${z.id}: never offered`);
    assert.ok(r.most <= 15, `${z.id}: ${r.most} kills for ${r.mostOf}`);
  }
});

test('roads: every hub but the last sends you on, every zone but the first is somewhere you are sent', () => {
  const to = new Set(ROADS.map(q => q.crumb));
  for (const z of W.ZONES) {
    if (z.id !== 'the_endcap') assert.ok(roadsFrom(z.id).length, `${z.id} leads nowhere`);
    if (!HOME1.includes(z.id)) assert.ok(to.has(z.id), `nobody sends you to ${z.id}`);
  }
  for (const q of ROADS) {
    const a = W.ZONE[q.zone].levels, b = W.ZONE[q.crumb].levels;
    assert.ok((b[1] > a[1] || b[0] > a[0]) && b[0] <= a[1] + 1, `${q.title}: ${q.zone} ${a} to ${q.crumb} ${b}`);
    assert.ok(routeStep(q.zone, q.crumb), q.title);
    assert.equal(W.NPC[q.giver].zone, q.zone);
  }
  assert.equal(ROADS.length, ROADS_ON.length);
});

test('every race: from level 1 to 25 on quests alone, by every road, with a next step at every moment', () => {
  const seen = new Set(), reached = new Set(); let walks = 0, steps = 0;
  const go = (zone, c, trail) => {
    walks++; reached.add(zone);
    const r = playZone(c, zone, (c, bag) => {
      if (c.level >= W.MAX_LEVEL) return;
      const t = pick(zone, c, bag); steps++;
      assert.ok(once(t), `${trail} ${zone} level ${c.level}: nothing to do, or only repeatable work (${t?.questId})`);
    });
    assert.ok(c.level >= r.top, `${trail} ${zone}: leaves at ${c.level}, not ${r.top}`);
    assert.deepEqual(r.left.filter(id => Q.quest(id).minLevel <= c.level), []);
    if (c.level >= W.MAX_LEVEL) return;
    const roads = ROADS.filter(q => q.zone === zone && Q.available(c.quests, q, c.level));
    assert.ok(roads.length, `${trail} ${zone} level ${c.level}: nobody sends you on`);
    for (const q of roads) {
      const key = q.crumb + '|' + c.level + '|' + Math.round((c.xp - W.totalXpTo(c.level)) / W.xpToLevel(c.level) * 4);
      if (seen.has(key)) continue; seen.add(key);
      const n = { ...c, quests: structuredClone(c.quests) };
      assert.ok(Q.accept(n.quests, q.id).ok);
      // the arrow leads there, road by road
      let at = zone;
      for (let i = 0; i < 12; i++) {
        const t = pickQuestTarget({ ...ctxOf(at, n), pin: { id: q.id } });
        assert.equal(t?.kind, 'turnin', `${q.title} in ${at}`);
        if (!t.via) break; at = t.via.to;
      }
      assert.equal(at, q.crumb, `${q.title}: the arrow ends in ${at}`);
      assert.ok(!Q.canTurnIn(n.quests, q.id, q.giver, {}));
      assert.ok(Q.turnIn(n.quests, q.id, Q.turnInNpc(q), {}).ok);
      const xp = W.questPay(W.worldQuestXp(q, n.level)); assert.ok(xp > 0); n.xp += xp; n.level = W.levelForXp(n.xp);
      go(q.crumb, n, `${trail} ${zone} >`);
    }
  };
  for (const r of W.RACES) go(r.startZone, newWalker(1), r.id + ':');
  // the Endcap is past the end of a finished line (25 by then): you are sent there on the way, at 24
  // (quests pay so much that a walk which does every quest of every zone is 25 before it has seen them all: those are on the way at their own level)
  const sent = z => ROADS.some(q => q.crumb === z && Q.available(newWalker(1).quests, q, Math.max(q.at, entryOf(z))));
  for (const z of W.ZONES) assert.ok(reached.has(z.id) || sent(z.id) || z.id === 'the_endcap', `${z.id} was never on the way`);
  for (const z of ['vanishing_quarter', 'grimstock_crater']) {
    const c = newWalker(24); assert.ok(ROADS.some(q => q.zone === z && q.crumb === 'the_endcap' && Q.available(c.quests, q, 24)), z);
  }
  const last = newWalker(24); playZone(last, 'the_endcap', c => assert.ok(c.level >= 25 || once(pick('the_endcap', c)))); assert.equal(last.level, 25);
  assert.ok(walks > 30 && steps > 300, `${walks} ${steps}`);
});

test('nobody below 25 is without a next step: new, outlevelled, or with every old quest done, wherever they stand', () => {
  for (const r of W.RACES) for (let level = 1; level < W.MAX_LEVEL; level++) {
    const fresh = { level, quests: Q.newQuestState() }, old = { level, quests: Q.newQuestState() }, all = { level, quests: Q.newQuestState() };
    for (const q of W.QUESTS) if (!q.added && !q.repeatable && q.minLevel <= level) old.quests.done[q.id] = { n: 1, day: 1 };        // a save from before
    // a character who did everything in every zone it has finished, also the way on
    for (const q of W.QUESTS) if (!q.repeatable && (q.crumb ? W.ZONE[q.zone].levels[1] < level : W.ZONE[q.zone].levels[1] <= level)) all.quests.done[q.id] = { n: 1, day: 1 };
    const zones = [r.startZone, ...W.reachableZones(r.id, level)];
    for (const zone of new Set([...zones, 'town'])) for (const [who, c] of Object.entries({ fresh, old, all })) {
      const t = pick(zone, c);
      assert.ok(once(t), `${r.id} level ${level} (${who}) in ${zone}: ${t ? t.quest : 'nothing'}`);
    }
  }
});

test('the way on opens when the hub has nothing left, or you have outgrown it, and closes when it is no use', () => {
  const road = Q.quest('q_a_letter_for_the_miller'), st = Q.newQuestState();
  assert.ok(!Q.available(st, road, 4), 'quests left, level 4');
  assert.ok(Q.available(st, road, 5), 'the top of the zone, quests left');
  for (const q of Q.ZONE_LINE.furrowfield) st.done[q.id] = { n: 1, day: 1 };
  assert.ok(Q.available(st, road, 4), 'nothing left');
  // the Middling Wood ends at 9 too: past every zone this hub knows its roads stay open, or nobody would send you on
  assert.ok(Q.available(st, road, 9), 'past Millbrook as well'); assert.ok(!Q.available(st, road, 25), 'nowhere left to go');
  const two = ROADS.filter(q => q.zone === 'haggler_flats' || q.zone === 'greying_fields'), z = two.map(q => q.zone).find(z => new Set(two.filter(q => q.zone === z).map(q => W.ZONE[q.crumb].levels[1])).size > 1);
  if (z) { const own = two.filter(q => q.zone === z).sort((a, b) => W.ZONE[a.crumb].levels[1] - W.ZONE[b.crumb].levels[1]), L = W.ZONE[own[0].crumb].levels[1]; assert.ok(!Q.available(Q.newQuestState(), own[0], L), 'no use while another road is'); assert.ok(Q.available(Q.newQuestState(), own.at(-1), L)); }
  assert.equal(Q.describe(road), 'Talk to Miller Ossa in Millbrook Downs');
  assert.ok(Q.accept(st, road.id).ok);
  assert.deepEqual(Q.npcBoard(st, 'miller_ossa', 5, {}).active.map(a => [a.quest.id, a.ready]), [[road.id, true]]);
});

test('visits: the place is where the arrow points, reachable, and seeing it is enough', () => {
  for (const q of LINE.filter(q => q.objective.visit)) {
    const f = field(q.zone), p = f.pois.find(p => p.id === q.objective.visit), st = Q.newQuestState();
    assert.ok(p, q.id); Q.accept(st, q.id);
    assert.deepEqual(Q.onVisit(st, f.pois, 0, 0), [], `${q.id}: done from the plaza`);
    const t = pickQuestTarget({ ...ctxOf(q.zone, { level: q.level, quests: st }), pin: { id: q.id } });
    assert.equal(t.kind, 'objective'); assert.equal(t.spot, 'poi');
    // 17 m short of the arrow's spot, where an auto-run stops
    const l = Math.hypot(t.x, t.z), k = (l - 17) / l;
    assert.deepEqual(Q.onVisit(st, f.pois, t.x * k, t.z * k), [q.id], q.id);
    assert.ok(Q.progress(st, q.id).done); assert.deepEqual(Q.onVisit(st, f.pois, t.x, t.z), []);
  }
});

test('a good a quest asks for: from that monster, until there are enough', () => {
  const st = Q.newQuestState(); Q.accept(st, 'q_wings_in_the_mash');
  assert.ok(Q.wants(st, 'orchard_fruitbat', 'bat_wings', {})); assert.ok(!Q.wants(st, 'fen_bat', 'bat_wings', {})); assert.ok(!Q.wants(st, 'orchard_fruitbat', 'bat_wings', { bat_wings: 9 }));
});

test('old saves: quests done and under way before stay as they are, and the new ones open', () => {
  const st = { active: { q_grain_thieves: { count: 3, at: 5 }, q_flour_to_puffbottom: { count: 0, at: 5 } }, done: { q_coyote_count: { n: 1, day: 3 } }, story: {}, storyItems: [] };
  const back = JSON.parse(JSON.stringify(st));
  assert.deepEqual(Q.restoreProgress(back, [{ quest: 'q_grain_thieves', state: 'active', progress: { count: 3 }, times: 0, accepted_at: '2026-12-20' }, { quest: 'q_coyote_count', state: 'done', times: 1, completed_at: '2026-12-20' }, { quest: 'q_gone_from_the_game', state: 'active', times: 0 }]), []);
  assert.equal(back.active.q_grain_thieves.count, 3);
  for (let i = 0; i < 5; i++) Q.onKill(back, 'grainthief_bandit');
  assert.ok(Q.canTurnIn(back, 'q_grain_thieves', 'sheriff_tallow', {})); assert.ok(Q.turnIn(back, 'q_grain_thieves', 'sheriff_tallow', {}).ok);
  assert.equal(Q.turnInNpc(Q.quest('q_flour_to_puffbottom')), 'warden_puffbottom');
  assert.ok(Q.offered(back, 'sheriff_tallow', 7).some(q => q.added));
  // nothing old waits for anything new, or for a higher level than before
  for (const q of W.QUESTS) if (!q.added) assert.ok(!q.prereqs?.length && q.minLevel === (q.daily ? 25 : Math.max(1, q.level - 2)), q.id);
});

test('the new people: on free ground, not on top of anybody, and nobody in the hub looks like them', () => {
  for (const g of GIVERS) {
    const f = field(g.zone), me = f.npcs.find(n => n.id === g.id), place = T.placeFor({ zone: f });
    const surface = [...f.blockers, ...(f.pois || []).flatMap(() => [])];
    for (const b of surface) assert.ok(Math.hypot(b.x - me.x, b.z - me.z) > b.r + 0.6, `${g.name} stands in something`);
    for (const n of f.npcs) if (n !== me) assert.ok(Math.hypot(n.x - me.x, n.z - me.z) > 3, `${g.name} and ${n.name}`);
    assert.ok(place.inside(me.x, me.z));
    const home = f.homeRace || null, region = W.RACES.find(r => r.region === W.ZONE[g.zone].region)?.id;
    const race = id => (home ? T.npcRace('npc:' + id, home) : T.npcRace('npc:' + id, region, 0.4)), clothes = n => T.outfit(n).clothes;
    const by = (x, z) => Math.abs(Math.round(x * 7) * 31 + Math.round(z * 7) * 17) % T.OUTFITS;
    const others = [...f.npcs.filter(n => n.kind === 'giver' && n !== me).map(n => [n.name, race(n.id), W.NPC[n.id].outfit ?? by(n.x, n.z)]),
      ...T.createFolk(place).walkers.filter(w => w.model === 'customer_villager').map(w => [w.id, w.race, w.outfit])];
    for (const [name, r, o] of others) assert.ok(r !== race(g.id) || clothes(o) !== clothes(g.outfit), `${g.name} is dressed like ${name} in ${g.zone}`);
  }
});
