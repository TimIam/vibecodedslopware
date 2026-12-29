// js/group.js and the group half of js/social.js: who may do what, what everybody is told, and leaving with nobody left behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCrew, mayDo, stateOf, leaveQuestion, FAR } from '../js/group.js';
import { createSocial, news } from '../js/social.js';
import { fit } from '../js/ui-auras.js';

const P = (more = {}) => ({ kind: 'player', online: true, sameZone: true, dist: 0, ...more });
test('who may do what', () => {
  const lead = { leads: true, live: true }, not = { leads: false, live: true };
  assert.deepEqual(mayDo(P({ near: true }), lead), { target: true, whisper: true, follow: true, lead: true, remove: true });
  assert.deepEqual(mayDo(P(), not), { target: true, whisper: true, follow: false, lead: false, remove: false });
  assert.equal(mayDo(P({ online: false }), lead).lead, false); assert.equal(mayDo(P({ online: false }), lead).remove, true);
  for (const kind of ['agent', 'hired']) { const m = mayDo({ kind, online: true }, not); assert.equal(m.remove, true, 'yours to send home, whoever leads'); assert.equal(m.lead, false); assert.equal(m.whisper, kind === 'agent'); }
});
test('what a frame says', () => {
  const k = m => stateOf(m, z => 'Zone ' + z).key;
  assert.equal(k(P()), 'here'); assert.equal(k(P({ dist: FAR + 1 })), 'far'); assert.equal(k(P({ dead: true, dist: 99 })), 'dead'); assert.equal(k(P({ online: false, dead: true })), 'offline'); assert.equal(k(P({ away: true })), 'away');
  assert.deepEqual(stateOf(P({ sameZone: false, zone: 'fen' }), z => 'Zone ' + z), { key: 'zone', text: 'Zone fen' }); assert.equal(stateOf(P({ sameZone: false, zone: 'loft' })).text, 'Indoors');
});
test('leaving is a question only when somebody real is left behind', () => {
  assert.equal(leaveQuestion([], true), null); assert.match(leaveQuestion(['Bob'], true), /^You leave Bob\. To come back/); assert.match(leaveQuestion(['Bob', 'Cy'], true, true), /Bob and Cy\. Somebody else becomes the leader\. You stay in this dungeon/);
});

const M = (id, name) => ({ id, name, class: 'mender', race: 'mosskin', level: 5, online: true, zone: 'fen' }), grp = (leader, ...ms) => ({ id: 7, leader_id: leader, members: ms }), D = g => ({ group: g, syndicate: null });
const A = M('a', 'Ann'), B = M('b', 'Bob'), C = M('c', 'Cy');
test('everybody is told in clear words', () => {
  const says = (was, now, me, ...gone) => news(D(was), D(now), me, new Map(gone.map(([id, by]) => [id, { by }]))).map(x => x[0]), abc = grp('a', A, B, C), ab = grp('a', A, B);
  assert.deepEqual(says(abc, grp('a', A, C), 'a', ['b', 'a']), ['You removed Bob from your group.']);
  assert.deepEqual(says(abc, grp('a', A, C), 'c', ['b', 'a']), ['Ann removed Bob from your group.']);
  assert.deepEqual(says(abc, null, 'b', ['b', 'a']), ['Ann removed you from the group.']);
  assert.deepEqual(says(abc, null, 'b', ['b', 'b']), ['You left the group.']);
  assert.deepEqual(says(abc, grp('b', B, C), 'c', ['a', 'a']), ['Ann left your group.', 'Bob leads the group now.']);
  assert.deepEqual(says(abc, null, 'b'), ['You are no longer in the group.'], 'an older game that says nothing');
  assert.deepEqual(says(ab, null, 'a', ['b', 'a']), ['You removed Bob from your group.']); assert.deepEqual(says(ab, null, 'a', ['b', 'b']), ['Bob left your group.']);
  assert.deepEqual(says(ab, grp('b', A, B), 'b'), ['You lead the group now.']);
  assert.deepEqual(says(ab, { ...grp('c', B, C), id: 8 }, 'b'), ['You joined a group with Cy.'], 'another group is not the old one with other people in it');
});

// A tiny server: the group as the database keeps it, and a client for each player. Channels deliver at once, answers on the next turn.
function world(...people) {
  const db = { group: grp('a', ...people), fail: null }, all = [];
  const read = id => structuredClone({ group: db.group?.members.some(m => m.id === id) ? db.group : null, invites: [], friends: [], ignored: [], syndicate: null, offers: [], cost: 100 });
  function join({ id, name }) {
    const h = {}, pub = { on: (e, f) => { (h[e] ||= []).push(f); }, send(e, p) { for (const o of all) if (o !== me && db.group?.members.some(m => m.id === o.id)) for (const f of o.h[e] || []) f({ c: id, ...p }); }, close() { } }, mineH = {};
    const G = { party: [{ id: 'me', me: true, name, level: 5 }], hero: { hp: 50, maxHp: 80, x: 0, z: 0 }, char: { level: 5 }, mode: 'field', zoneId: 'fen', said: [], home: [], asked: [], world: { ents: [] }, say(m) { G.said.push(m); }, dropAlly() { }, leaveParty(id) { G.party = G.party.filter(p => p.id !== id); G.home.push(id); }, selectTarget(e) { G.target = e; } };
    const Net = { canSocial: () => true, selfId: () => id, players: () => [], isHere: () => true, openMyChannel: () => ({ on: (e, f) => { mineH[e] = f; }, close() { } }), openGroupChannel: () => pub,
      async social(fn, target) {
        await 0; if (fn === 'mySocial') return { ok: true, data: read(id) };
        if (db.fail) return { ok: false, error: db.fail };
        const g = db.group, who = target || id; if (!g || !g.members.some(m => m.id === who)) return { ok: false, error: 'not in a group' };
        if (who !== id && g.leader_id !== id || fn === 'passLead' && g.leader_id !== id) return { ok: false, error: 'only the group leader can do that' };
        if (fn === 'passLead') g.leader_id = who;
        else { g.members = g.members.filter(m => m.id !== who); if (g.members.length < 2) db.group = null; else if (g.leader_id === who) g.leader_id = g.members[0].id; }
        for (const o of all) if (o !== me) o.S.refresh(); return { ok: true, data: {} };
      } };
    const S = createSocial(G, Net, { now: () => 1000, every: () => 0 }), crew = createCrew(G, S, { ask: (t, b, yes, label) => G.asked.push({ t, b, yes, label }) });
    const me = { id, h, G, S, crew }; all.push(me); return me;
  }
  return { db, all: people.map(join) };
}
const settle = () => new Promise(r => setTimeout(r, 15)), hire = (c, ...ids) => { for (const id of ids) c.G.party.push({ id, name: id, cls: 'hexer', level: 5 }); };
test('the leader removes a player: asked first, everybody told, the rest stay', async () => {
  const { all: [a, b, c] } = world(A, B, C); for (const p of [a, b, c]) await p.S.start();
  assert.equal(b.crew.remove('c'), false); assert.equal(b.G.said.at(-1), 'Only the group leader can do that.');
  a.crew.remove('b'); assert.equal(a.G.party.length, 3, 'nothing yet'); assert.equal(a.G.asked[0].t, 'Remove Bob?'); a.G.asked[0].yes(); await settle();
  assert.equal(a.G.said.at(-1), 'You removed Bob from your group.'); assert.equal(b.G.said.at(-1), 'Ann removed you from the group.'); assert.equal(c.G.said.at(-1), 'Ann removed Bob from your group.');
  assert.ok(b.S.removed); assert.equal(b.G.party.length, 1); assert.deepEqual(c.G.party.map(p => p.id), ['me', 'a']);
});
test('leaving a mixed group takes everybody home; companions go without a question', async () => {
  const { all: [a, b, c] } = world(A, B, C); for (const p of [a, b, c]) await p.S.start(); hire(a, 'f1', 'f2');
  a.crew.remove('f1'); assert.equal(a.G.asked.length, 0); assert.deepEqual(a.G.home, ['f1']);
  a.crew.leave(); assert.equal(a.G.asked.length, 1); a.G.asked[0].yes(); await settle();
  assert.equal(a.G.party.length, 1); assert.deepEqual(a.G.home, ['f1', 'f2']); assert.ok(a.G.said.includes('You left the group.')); assert.equal(a.G.said.at(-1), 'f2 went home.');
  assert.deepEqual(b.G.said.slice(-2), ['Ann left your group.', 'You lead the group now.']); assert.deepEqual(c.G.said.slice(-2), ['Ann left your group.', 'Bob leads the group now.']);
  hire(a, 'f1'); a.crew.leave(); await settle(); assert.equal(a.G.asked.length, 1, 'only companions: no question'); assert.equal(a.G.party.length, 1); assert.equal(a.G.said.at(-1), 'You left the group. f1 went home.');
});
test('when the server says no, nobody has gone anywhere', async () => {
  const { db, all: [a] } = world(A, B); await a.S.start(); hire(a, 'f1'); db.fail = 'try again'; await a.crew.quit();
  assert.equal(a.G.party.length, 3); assert.equal(a.G.said.at(-1), 'Try again.'); db.fail = null;
});
test('two people act at once', async () => {
  const { db, all: [a, b, c] } = world(A, B, C); for (const p of [a, b, c]) await p.S.start();
  a.crew.remove('b'); await Promise.all([b.crew.quit(), a.G.asked[0].yes()]); await settle();
  assert.deepEqual(db.group.members.map(m => m.id), ['a', 'c']); assert.equal(b.G.party.length, 1); assert.equal(a.G.party.length, 2);
  a.crew.remove('c'); await c.crew.quit(); await settle(); assert.equal(db.group, null); a.G.asked[1].yes(); await settle(); assert.equal(a.G.said.at(-1), 'Cy is not in your group.', 'the question was answered too late');
  assert.equal(a.crew.on, false); assert.equal(a.crew.leave(), false);
});
test('passing the lead, and who may invite', async () => {
  const { all: [a, b] } = world(A, B); await a.S.start(); await b.S.start(); hire(a, 'f1', 'f2', 'f3', 'f4');
  assert.equal(b.crew.canInvite(), false); assert.equal(a.crew.size, 6); assert.equal(a.crew.canInvite(), true, 'a player takes the place of a companion');
  await a.crew.lead('f1'); assert.equal(a.G.said.at(-1), 'f1 would rather follow.');
  await a.crew.lead('b'); await settle(); assert.equal(a.G.said.at(-1), 'Bob leads the group now.'); assert.equal(b.G.said.at(-1), 'You lead the group now.'); assert.equal(a.crew.canInvite(), false); assert.equal(b.crew.canInvite(), true);
});
test('a word from somebody who does not lead is not believed, and health carries over', async () => {
  const { all: [a, b, c], db } = world(A, B, C); for (const p of [a, b, c]) await p.S.start();
  for (const f of a.h.bye) f({ c: 'c', id: 'b' }); db.group.members = [A, C]; await a.S.refresh(); assert.equal(a.G.said.at(-1), 'Bob left your group.');
  for (const f of a.h.vit) f({ c: 'c', hp: 0, max: 60, l: 7, a: 'fen', x: 0, z: 90, r: 500, rm: 100, d: 1 });
  const m = a.crew.get('c'); assert.equal(m.dead, true); assert.equal(m.level, 7); assert.equal(m.dist, 90); assert.deepEqual([m.res, m.resMax], [100, 100]);
});

test('a row of effects that is too full keeps what a healer can act on, and counts the rest', () => {
  const it = (type, id) => ({ type, id, name: id }), l = [it('cc', 'stun'), it('dr', 'root'), it('debuff', 'curse'), it('debuff', 'burn'), it('buff', 'a'), it('buff', 'b'), it('buff', 'c')];
  assert.equal(fit(l, 7), l);
  const r = fit(l, 5); assert.deepEqual(r.map(i => i.id), ['stun', 'curse', 'burn', 'a', 'more']); assert.equal(r[4].count, '+3'); assert.deepEqual(r[4].lines, ['root', 'b', 'c']);
  assert.equal(fit([...l, it('buff', 'd')], 5).length, 5);
});
