// The story of the siege zones and the Understock: js/siege/story.js, played through js/quests.js and js/questnav.js.
//   node --test aisle-of-the-damned/tools/siege-story.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/world.js';
import * as D from '../js/data.js';
import { MATERIALS } from '../js/items.js';
import * as Q from '../js/quests.js';
import * as Z from '../js/zone.js';
import { ALL_QUESTLINES } from '../js/story.js';
import { pickQuestTarget, routeStep } from '../js/questnav.js';
import { SIEGE_ZONE_IDS, DEPTHS, KEEP_IDS, WINGS, PORTAL, isSiege } from '../js/siege/data.js';
import { SIEGE_POIS } from '../js/siege/zones.js';
import { SIEGE_NPCS, SIEGE_QUESTS, SIEGE_LORE, DEPTHS_PLACES } from '../js/siege/story.js';

const DAILY = SIEGE_QUESTS.filter(q => q.daily), LINE = SIEGE_QUESTS.filter(q => !q.daily);
const fields = new Map(), field = id => fields.get(id) || fields.set(id, Z.buildZone(id)).get(id);
const ascii = /^[\x20-\x7e\n]+$/, FILLER = /\b(lorem|todo|tbd|placeholder|brave adventurer|seasoned hero|chosen one|destiny|greetings|epic|tapestry|ancient evil)\b/i;
const placesOf = zone => (zone === DEPTHS.id ? field(zone).pois : SIEGE_POIS[zone]);
const zoneOf = q => (Q.objectiveOf(q).type === 'talk' ? W.NPC[Q.objectiveOf(q).to].zone : q.zone);

test('ids, titles and words are nobody else\'s, and every row carries the siege mark', () => {
  const ids = new Set([...W.QUESTS.map(q => q.id), ...ALL_QUESTLINES.map(l => l.id)]), titles = new Set(W.QUESTS.map(q => q.title)), texts = new Set(W.QUESTS.map(q => q.text));
  for (const q of SIEGE_QUESTS) {
    assert.ok(!ids.has(q.id), `${q.id} twice`); ids.add(q.id);
    assert.ok(!titles.has(q.title), `${q.title} twice`); titles.add(q.title);
    assert.ok(q.text && !texts.has(q.text), `${q.id}: words`); texts.add(q.text);
    assert.ok(q.text.length <= 230, `${q.id}: ${q.text.length} letters`);
    assert.match(q.text + q.title, ascii, q.id); assert.doesNotMatch(q.text + q.title, FILLER, q.id);
    assert.ok(q.siege && q.minLevel === 25 && q.level === 25 && q.rewards.xpPct === 0 && q.rewards.gold > 0, q.id);
    assert.ok(!W.QUESTS.includes(q));
  }
  const people = new Set(W.NPCS.flatMap(n => [n.id, n.name]));
  for (const n of SIEGE_NPCS) {
    for (const k of [n.id, n.name]) { assert.ok(!people.has(k), `${k} twice`); people.add(k); }
    assert.ok(n.siege && n.role && n.text, n.id); assert.equal(W.NPC[n.id], n); assert.ok(!W.NPCS.includes(n)); assert.match(n.name + n.role + n.text, ascii);
  }
});

test('people stand where a player arrives, two or more to a zone', () => {
  for (const zone of SIEGE_ZONE_IDS) {
    const here = SIEGE_NPCS.filter(n => n.zone === zone); assert.ok(here.length >= 2, zone);
    for (const n of here) { const d = Math.hypot(n.x, n.z); assert.ok(d >= 6 && d <= 16, `${n.id} ${d}`); assert.ok(field(zone).npcs.some(m => m.id === n.id), `${n.id} is not in the zone`); }
  }
  assert.equal(SIEGE_NPCS.filter(n => n.spot === 'portal' && n.zone === PORTAL.zone).length, 1);
  for (const n of SIEGE_NPCS.filter(n => n.zone === DEPTHS.id)) { const [x, z] = field(DEPTHS.id).arrive || [0, 806]; assert.ok(Math.hypot(n.x - x, n.z - z) <= 25, n.id); assert.ok(field(DEPTHS.id).npcs.some(m => m.id === n.id), `${n.id} is not in the Understock`); }
  assert.ok(SIEGE_NPCS.some(n => n.id === 'npc_siege_merchant'));
});

test('every monster, place, keep, person and reward exists, where the quest says', () => {
  for (const q of SIEGE_QUESTS) {
    const o = Q.objectiveOf(q); assert.ok(W.NPC[q.giver]?.siege, `${q.id}: ${q.giver}`); assert.ok(isSiege(q.zone), q.id);
    if (o.type === 'kill') {
      const m = W.monsterById(o.target); assert.ok(m?.siege, `${q.id}: no ${o.target}`); assert.equal(m.zone, q.zone, q.id);
      assert.ok(!m.guard && !m.lord && !m.raider, `${q.id}: ${m.id} is not always there`);
      assert.equal(!!o.bounty, m.rank !== 'normal', `${q.id}: ${m.rank}`); assert.ok(o.n <= 12);
      const f = field(q.zone), all = [...f.camps.flatMap(c => c.members), ...(f.siege.bosses || [])].filter(e => e.def === m.id);
      assert.ok(all.length >= (o.bounty ? 1 : 12), `${q.id}: ${all.length} ${m.id} in ${q.zone}`);
    } else if (o.type === 'visit') {
      const p = placesOf(q.zone).find(p => p.id === o.target); assert.ok(p, `${q.id}: no ${o.target}`); assert.equal(Q.poi(o.target).name, p.name);
      assert.ok(field(q.zone).pois.some(p => p.id === o.target), `${q.id}: ${o.target} found no room in the zone`);
    } else if (o.type === 'siege') assert.ok(['taken', 'repaired', 'raidWon'].includes(o.event) && (o.target === 'any' || KEEP_IDS.includes(o.target)) && o.n > 0, q.id);
    else { assert.equal(o.type, 'talk', q.id); assert.ok(W.NPC[o.to]?.siege, q.id); }
    for (const [id, n] of q.rewards.goods) assert.ok((D.GOODS[id] || MATERIALS[id]) && n > 0, `${q.id}: pays ${id}, which is nothing`);
    assert.ok(!/undefined|_/.test(Q.describe(q)), Q.describe(q));
    if (o.event === 'raidWon') assert.equal(q.ruleset, 'pve', 'warbands march on PvE servers only');
  }
  for (const [id, name] of Object.entries(DEPTHS_PLACES)) assert.equal(field(DEPTHS.id).pois.find(p => p.id === id)?.name, name, id);
});

test('lines: every prerequisite is there, there is no ring, and each zone has its own', () => {
  const by = new Map(LINE.map(q => [q.id, q]));
  for (const q of SIEGE_QUESTS) for (const p of q.prereqs) assert.ok(by.has(p), `${q.id} after ${p}`);
  const left = new Set(LINE); for (let moved = true; moved;) { moved = false; for (const q of left) if (q.prereqs.every(p => !left.has(by.get(p)))) { left.delete(q); moved = true; } }
  assert.equal(left.size, 0);
  for (const zone of SIEGE_ZONE_IDS) {
    const own = LINE.filter(q => q.zone === zone && W.NPC[q.giver].zone === zone); assert.ok(own.length >= 6, `${zone}: ${own.length}`);
    for (const e of ['taken', 'repaired']) assert.ok(own.some(q => Q.objectiveOf(q).event === e && Q.objectiveOf(q).target === zone), `${zone}: ${e}`);
  }
  for (const wing of Object.keys(WINGS)) assert.ok(LINE.some(q => { const o = Q.objectiveOf(q); return o.type === 'kill' && W.monsterById(o.target).wing === wing; }), `nothing to do in ${wing}`);
  assert.ok(LINE.some(q => W.monsterById(Q.objectiveOf(q).target)?.endBoss)); assert.ok(DAILY.length >= 4 && DAILY.length <= 6);
});

test('pages: one for every zone and wing, and for what happens once', () => {
  for (const k of ['portal', ...SIEGE_ZONE_IDS, ...Object.keys(WINGS).map(w => 'wing_' + w), 'first_capture', 'first_loss', 'depths_open', 'founder_falls']) {
    const p = SIEGE_LORE[k]; assert.ok(p?.title && p.kind === 'story', k); assert.ok(p.text.length >= 150 && p.text.length <= 800, `${k}: ${p.text.length}`); assert.match(p.text, ascii, k); assert.doesNotMatch(p.text, FILLER, k);
  }
});

// Do what a quest asks, the way the game tells js/quests.js about it.
function work(st, q) {
  const o = Q.objectiveOf(q), before = () => Q.progress(st, q.id).have;
  if (o.type === 'kill') { assert.deepEqual(Q.onKill(st, 'weevil_rat'), []); for (let i = 0; i < o.n; i++) assert.ok(Q.onKill(st, o.target).includes(q.id)); }
  if (o.type === 'visit') { const p = field(q.zone).pois.find(p => p.id === o.target); assert.ok(Q.onVisit(st, field(q.zone).pois, p.x, p.z).includes(q.id)); }
  if (o.type === 'siege') {
    const keep = o.target === 'any' ? KEEP_IDS[1] : o.target, other = KEEP_IDS.find(k => k !== o.target);
    if (o.target !== 'any') assert.ok(!Q.onSiege(st, { type: o.event, keep: other }).includes(q.id));
    assert.equal(before(), 0); for (let i = 0; i < o.n; i++) assert.ok(Q.onSiege(st, { type: o.event, keep }).includes(q.id));
    assert.ok(!Q.onSiege(st, { type: o.event, keep }).includes(q.id), 'never past the end');
  }
}
test('play: from the herald to the last page, every quest offered by its giver, taken, done and handed in', () => {
  const st = Q.newQuestState(); st.ruleset = 'pve'; const order = [];
  for (const n of SIEGE_NPCS) assert.deepEqual(Q.offered(st, n.id, 24), [], 'nothing before 25');
  for (let round = 0; round < 80; round++) {
    const q = SIEGE_NPCS.flatMap(n => Q.npcBoard(st, n.id, 25, {}).offers).find(q => !q.daily); if (!q) break;
    assert.ok(Q.accept(st, q.id).ok); work(st, q);
    assert.ok(Q.npcBoard(st, Q.turnInNpc(q), 25, {}).active.find(a => a.quest.id === q.id)?.ready, q.id);
    const r = Q.turnIn(st, q.id, Q.turnInNpc(q), {}); assert.ok(r.ok && r.gold === q.rewards.gold, q.id); order.push(q.id);
  }
  assert.equal(order.length, LINE.length); assert.ok(order.indexOf('q_siege_four_signatures') > order.indexOf('q_siege_take_freezer'));
  for (const q of DAILY) { assert.ok(Q.available(st, q, 25), q.id); Q.accept(st, q.id); work(st, q); assert.ok(Q.turnIn(st, q.id, q.giver, {}).ok); assert.ok(!Q.available(st, q, 25)); assert.ok(Q.available(st, q, 25, Date.now() + 86400000)); }
  assert.ok(!Q.available({ ...st, ruleset: 'pvp', done: { ...st.done, q_siege_daily_warband: undefined } }, Q.quest('q_siege_daily_warband'), 25));
});
test('a keep your side holds already counts as taken, and a warband seen off as its repairs', () => {
  const st = Q.newQuestState(); Q.accept(st, 'q_siege_take_greens'); Q.accept(st, 'q_siege_mend_greens');
  assert.deepEqual(Q.onSiege(st, { type: 'held', keep: 'siege_greens' }), ['q_siege_take_greens']);
  assert.deepEqual(Q.onSiege(st, { type: 'raidWon', keep: 'siege_greens' }), ['q_siege_mend_greens']);
  assert.ok(Q.progress(st, 'q_siege_mend_greens').done); assert.deepEqual(Q.onSiege(st, { type: 'lost', keep: 'siege_greens' }), []);
});

function ctxOf(zone, quests) {
  const f = field(zone), k = f.siege?.keep;
  return { zone, level: 25, quests, counts: {}, x: 0, z: 0, npcs: [...f.npcs, ...SIEGE_NPCS.filter(n => n.zone === zone && !f.npcs.some(m => m.id === n.id)).map(n => ({ id: n.id, x: n.x ?? 5, z: n.z ?? 5 }))], nodes: [], store: null, dungeons: f.dungeons, exits: f.exits, pois: f.pois,
    mobs: [...f.camps.flatMap(c => c.members), ...(f.siege?.bosses || [])].map(e => ({ mon: e.def, x: e.x, z: e.z })), portal: f.siege?.portal || (zone === PORTAL.zone ? { x: 50, z: 60 } : null), keep: k ? { id: k.id, x: k.flag.x, z: k.flag.z } : null };
}
test('arrow: points at the thing in its own zone, at the portal from any other, and by road to the portal from home', () => {
  for (const q of SIEGE_QUESTS) {
    const st = Q.newQuestState(); Q.accept(st, q.id); const pin = { id: q.id, title: q.title, hint: '' }, there = zoneOf(q), t = pickQuestTarget({ ...ctxOf(there, st), pin });
    assert.ok(t && t.kind !== 'hint' && !t.portal && t.zone === there, `${q.id} in ${there}: ${JSON.stringify(t)}`);
    const away = [...SIEGE_ZONE_IDS, PORTAL.zone].find(z => z !== there && !(Q.objectiveOf(q).target === 'any' && KEEP_IDS.includes(z))), c = ctxOf(away, st), a = pickQuestTarget({ ...c, pin });
    assert.ok(a?.portal && a.x === c.portal.x && a.spot === 'dungeon', `${q.id} from ${away}: ${JSON.stringify(a)}`);
  }
  assert.equal(routeStep('town', DEPTHS.id).next, PORTAL.zone); assert.equal(routeStep('siege_broiler', 'town').next, PORTAL.zone);
  assert.ok(routeStep('furrowfield', 'siege_greens').hops >= 2);
});
