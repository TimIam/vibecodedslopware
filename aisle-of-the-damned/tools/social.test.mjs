// js/social.js against a stand-in server: names with spaces, the party's six places, what is announced, who is heard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { splitName, mergeParty, news, createSocial, POLL, FRESH } from '../js/social.js';

const M = (id, name, more = {}) => ({ id, name, class: 'mender', race: 'mosskin', level: 5, online: true, zone: 'town', rank: 0, ...more });
const group = (leader, ...ms) => ({ id: 7, leader_id: leader, members: ms });

test('a whisper finds names with spaces', () => {
  const known = ['Bob', 'Bob Ross', 'Ann'];
  assert.deepEqual(splitName('bob ross hi there', known), ['Bob Ross', 'hi there']);
  assert.deepEqual(splitName('bob rossini', known), ['Bob', 'rossini']);
  assert.deepEqual(splitName('"Mad Max" hi', known), ['Mad Max', 'hi']);
  assert.deepEqual(splitName('Zed hello you', known), ['Zed', 'hello you']);
  assert.deepEqual(splitName('', known), ['', '']);
});
test('real members come before companions, and six is the limit', () => {
  const bots = ['f1', 'f2', 'f3', 'f4', 'f5'].map(id => ({ id, name: id, cls: 'hexer', level: 5 }));
  const party = [{ id: 'me', me: true, name: 'Ann' }, ...bots];
  const r = mergeParty(party, group('a', M('a', 'Ann'), M('b', 'Bob'), M('c', 'Cy')), 'a');
  assert.deepEqual(r.party.map(p => p.id), ['me', 'b', 'c', 'f1', 'f2', 'f3']);
  assert.deepEqual(r.left.map(p => p.id), ['f4', 'f5']);
  assert.deepEqual(mergeParty(r.party, null, 'a').party.map(p => p.id), ['me', 'f1', 'f2', 'f3']);
});
test('what is announced', () => {
  const D = (g, s = null) => ({ group: g, syndicate: s }), says = (a, b) => news(a, b, 'a').map(x => x[0]);
  const ab = group('a', M('a', 'Ann'), M('b', 'Bob')), abc = group('a', M('a', 'Ann'), M('b', 'Bob'), M('c', 'Cy'));
  assert.deepEqual(says(D(null), D(ab)), ['Bob joined your group.']);
  assert.deepEqual(says(D(null), D(abc)), ['You joined a group with Bob and Cy.']);
  assert.deepEqual(says(D(abc), D(ab)), ['Cy left your group.']);
  assert.deepEqual(says(D(ab), D({ ...ab, leader_id: 'b' })), ['Bob leads the group now.']);
  assert.deepEqual(says(D(ab), D(null)), ['Your group has broken up.']);
  assert.deepEqual(says(null, D(ab)), ['You are in a group with Bob.']);
  assert.deepEqual(says(D(ab), D(ab)), []);
  const y = (more, ...ms) => ({ id: 1, name: 'Salted Earth', tag: 'SALT', notice: '', members: ms, ...more });
  assert.deepEqual(says(D(null, y({}, M('a', 'Ann'))), D(null, y({ notice: 'Raid' }, M('a', 'Ann', { rank: 1 }), M('b', 'Bob')))), ['Bob joined Salted Earth.', 'You are now Partner of Salted Earth.', 'Notice: Raid']);
  assert.deepEqual(says(D(null, y({}, M('a', 'Ann'))), D(null)), ['You are no longer in Salted Earth.']);
});

function rig(answer) {
  let t = 0, tick; const said = [], calls = [], chans = {}, here = new Set(), heard = [];
  const chan = name => () => { const h = {}; return chans[name] = { h, sent: [], closed: false, on: (e, f) => { h[e] = f; }, send(e, p) { this.sent.push([e, p]); }, close() { this.closed = true; } }; };
  const G = { party: [{ id: 'me', me: true, name: 'Ann', level: 5 }], hero: { hp: 50.4, maxHp: 80, x: 1, z: 2 }, char: { level: 5 }, mode: 'field', zoneId: 'middling_wood', say: (m, k) => said.push(m), syncs: 0, async syncServer() { G.syncs++; }, dropAlly() { } };
  const Net = { canSocial: () => true, selfId: () => 'a', players: () => [], isHere: id => here.has(id), openMyChannel: chan('mine'), openGroupChannel: chan('group'),
    async social(fn, ...a) { calls.push([fn, ...a]); return answer(fn, ...a) || { ok: true, data: {} }; } };
  const S = createSocial(G, Net, { now: () => t, every: f => { tick = f; return 0; }, onChat: m => heard.push(m) });
  return { G, S, said, calls, chans, here, heard, pass(sec) { for (let i = 0; i < sec; i++) { t += 1000; tick(); } } };
}
test('the copy, the group channel, health, chat and invites that run out', async () => {
  let d = { group: group('a', M('a', 'Ann'), M('b', 'Bob')), invites: [], friends: [], ignored: [{ id: 'x', name: 'Xan' }], syndicate: null, offers: [], cost: 100 };
  const R = rig(fn => fn === 'mySocial' ? { ok: true, data: structuredClone(d) } : null);
  await R.S.start();
  assert.deepEqual(R.G.party.map(p => p.id), ['me', 'b']);
  assert.equal(R.S.frame(R.S.members()[0]).away, true, 'nothing heard yet');
  const vit = R.chans.group.h.vit;
  vit({ c: 'b', hp: 30, max: 60, l: 9, a: 'town', x: 1, z: 1 }); vit({ c: 'zz', hp: 1, max: 1, l: 1 }); vit({ c: 'b', hp: 'x', max: 1, l: 1 });
  const f = R.S.frame(R.S.members()[0]); assert.deepEqual([f.hp, f.max, f.level, f.away], [30, 60, 9, false]);
  R.pass(FRESH + 1); assert.equal(R.S.frame(R.S.members()[0]).away, true, 'a silent member is away');
  assert.deepEqual(R.chans.group.sent[0], ['vit', { hp: 50, max: 80, l: 5, a: 'middling_wood', x: 1, z: 2 }]);
  const hear = R.chans.mine.h.social;
  hear({ k: 'chat', ch: 'whisper', id: 'b', n: 'Bob', m: 'hi' }); hear({ k: 'chat', ch: 'whisper', id: 'x', n: 'Xan', m: 'spam' });
  assert.deepEqual(R.heard.map(m => m.text), ['hi'], 'an ignored player is not heard');
  d = { ...d, group: null, invites: [{ group_id: 9, id: 'c', from: 'Cy', class: 'hexer', level: 3, size: 1, left: 5 }] };
  hear({ k: 'sync' }); await new Promise(r => setTimeout(r, 200));
  assert.equal(R.chans.group.closed, true); assert.equal(R.S.data.invites.length, 1); assert.deepEqual(R.G.party.map(p => p.id), ['me']);
  R.pass(6); assert.equal(R.S.data.invites.length, 0, 'the invite ran out');
  const n = R.calls.length; R.pass(POLL + 1); assert.ok(R.calls.length > n, 'and it asks again by itself');
});
test('a refusal is shown in the server\'s words, and gold is read back', async () => {
  const R = rig(fn => fn === 'mySocial' ? { ok: true, data: {} } : fn === 'foundSyndicate' ? { ok: false, error: 'that name or tag is taken' } : null);
  await R.S.start();
  assert.equal(await R.S.found('A', 'B'), null);
  assert.equal(R.said.at(-1), 'That name or tag is taken.'); assert.equal(R.G.syncs, 2);
});
test('friends coming online are announced once, and a flicker is not', async () => {
  const R = rig(fn => fn === 'mySocial' ? { ok: true, data: { friends: [M('b', 'Bob', { online: false })] } } : null);
  await R.S.start(); R.pass(2); R.here.add('b'); R.pass(1); R.here.delete('b'); R.pass(3); assert.deepEqual(R.said, []);
  R.here.add('b'); R.pass(8); assert.deepEqual(R.said, ['Bob has come online.']);
});
