// Waypoints shared with the group (js/waypoints.js): alone, two in a group, late, leaving, a reload, borders and junk.
//   node --test tools/waypoints.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { attachWaypoints, readWay, WAY, COLORS } from '../js/waypoints.js';
import { explore } from '../js/exploration.js';
import { createGame } from '../js/game.js';

/** A group's channel between so many players. Everybody's clock is the same one. */
function world() {
  const W = { t: 1e6, all: [], members: [], lost: false };
  W.player = (id, name, { flags = {}, zone = 'furrowfield' } = {}) => {
    const said = [], G = { char: { name, flags }, hero: { x: 0, z: 0 }, survey: null, zoneName: z => ({ furrowfield: 'Furrowfield', town: 'Brindlemarket', frostmere: 'Frostmere' })[z] || z, saves: 0, saveSoon() { G.saves++; } };
    const P = { id, G, said, sent: [], ignored: new Set(), go(z) { G.survey = z && { id: z, hx: 640, hz: 640 }; }, at(x, z) { G.hero.x = x; G.hero.z = z; G.waypoints.tick(); } };
    const inG = () => W.members.some(m => m.id === id), ch = { send(ev, m) { assert.equal(ev, 'way'); m = JSON.parse(JSON.stringify({ ...m, c: id })); P.sent.push(m); if (!W.lost) for (const o of W.all) if (o !== P && W.members.some(x => x.id === o.id)) o.G.waypoints.hear(m); } };
    attachWaypoints(G, { say: m => said.push(m), now: () => W.t });
    G.waypoints.plug({ me: () => id, channel: () => (inG() ? ch : null), members: () => (inG() ? W.members : []), inGroup: x => x !== id && inG() && W.members.some(m => m.id === x), ignores: x => P.ignored.has(x) });
    P.go(zone); P.w = G.waypoints; P.sees = () => P.w.list().map(w => `${w.name}@${w.x},${w.z}`).sort(); W.all = W.all.filter(o => o.id !== id); W.all.push(P); return P;
  };
  W.join = (...p) => W.members.push(...p.map(p => ({ id: p.id, name: p.G.char.name })));
  W.leave = p => { W.members = W.members.filter(m => m.id !== p.id); if (W.members.length < 2) W.members = []; };
  W.pass = s => { for (let i = 0; i < s; i++) { W.t += 1000; for (const p of W.all) p.w.beat(); } };
  return W;
}

test('alone: add, move, remove, clear, and the oldest makes room', () => {
  const W = world(), a = W.player('a', 'Ann');
  const i = a.w.add(100, -50); assert.ok(i); assert.deepEqual(a.sees(), ['Ann@100,-50']); assert.ok(a.w.list()[0].mine); assert.equal(a.w.list()[0].color, COLORS[0]);
  assert.ok(a.w.move(i, 120, -60)); assert.deepEqual(a.sees(), ['Ann@120,-60']); assert.equal(a.G.saves, 2);
  assert.equal(a.w.add(700, 0), null, 'outside the zone'); assert.equal(a.w.move(i, 0, 9999), false); assert.equal(a.w.add(NaN, 0), null);
  for (let k = 0; k < WAY.most; k++) a.w.add(k, 200);
  assert.equal(a.w.count, WAY.most); assert.ok(!a.sees().includes('Ann@120,-60')); assert.match(a.said[0], /oldest/);
  assert.ok(a.w.remove(a.w.list()[0].i)); assert.equal(a.w.remove(12345), false); assert.equal(a.w.count, WAY.most - 1);
  a.w.clear(); assert.deepEqual(a.sees(), []); assert.equal(a.sent.length, 0, 'nobody to tell');
});
test('alone it goes when you arrive, but not when you set it at your feet', () => {
  const W = world(), a = W.player('a', 'Ann'); a.w.add(1, 1); a.at(0, 0); assert.equal(a.w.count, 1);
  a.at(20, 0); a.at(2, 1); assert.equal(a.w.count, 0);
  a.go('town'); a.w.add(50, 0); a.at(0, 0); a.go('furrowfield'); a.at(50, 0); assert.equal(a.w.count, 1, 'the same spot in another zone is another spot');
});
test('two in a group see each other’s at once, moved and removed too', () => {
  const W = world(), a = W.player('a', 'Ann'), b = W.player('b', 'Bob'); W.join(a, b); W.pass(5);
  const i = a.w.add(100, 50); assert.deepEqual(b.sees(), ['Ann@100,50']); const seen = b.w.list()[0];
  assert.equal(seen.mine, false); assert.equal(seen.color, a.w.list()[0].color, 'one colour on both screens'); assert.deepEqual(b.said, ['Ann set a waypoint on your map.']);
  W.pass(1); b.w.add(-30, 0); assert.deepEqual(a.sees(), ['Ann@100,50', 'Bob@-30,0']); assert.deepEqual(a.sees(), b.sees()); assert.notEqual(b.w.list().find(w => w.mine).color, seen.color);
  W.pass(1); a.w.move(i, 110, 50); assert.ok(b.sees().includes('Ann@110,50'));
  assert.equal(b.w.remove(seen.i + 50), false); W.pass(1); a.w.remove(i); assert.deepEqual(b.sees(), ['Bob@-30,0']);
  // clicks faster than the messages: the last state arrives with the next beat
  a.w.add(1, 1); a.w.add(2, 2); a.w.add(3, 3); W.pass(1); assert.equal(b.sees().length, 4);
});
test('nobody’s arrival takes one from the group', () => {
  const W = world(), a = W.player('a', 'Ann'), b = W.player('b', 'Bob'); W.join(a, b); W.pass(5);
  a.w.add(100, 0); b.at(100, 0); assert.equal(b.sees().length, 1); a.at(100, 0); assert.equal(a.w.count, 1); assert.equal(b.sees().length, 1);
});
test('who comes late or reloads gets what is there, and a lost message is made good', () => {
  const W = world(), a = W.player('a', 'Ann'), b = W.player('b', 'Bob'); a.w.add(10, 10); W.join(a, b); W.pass(3);
  assert.deepEqual(b.sees(), ['Ann@10,10'], 'set before there was a group'); assert.deepEqual(b.said, [], 'no news, only what was there');
  b.w.add(20, 20); const c = W.player('c', 'Cy'); W.join(c); W.pass(3); assert.deepEqual(c.sees(), ['Ann@10,10', 'Bob@20,20']);
  const b2 = W.player('b', 'Bob', { flags: JSON.parse(JSON.stringify(b.G.char.flags)) }); W.pass(3);
  assert.deepEqual(b2.sees(), ['Ann@10,10', 'Bob@20,20'], 'after a reload'); assert.ok(b2.w.add(5, 5) > b.w.list().find(w => w.mine).i);
  W.pass(2); W.lost = true; a.w.clear(); W.lost = false; assert.ok(c.sees().includes('Ann@10,10')); W.pass(WAY.again + 1); assert.ok(!c.sees().includes('Ann@10,10'), 'an empty list is repeated too');
});
test('leaving: theirs go, your own stay', () => {
  const W = world(), a = W.player('a', 'Ann'), b = W.player('b', 'Bob'), c = W.player('c', 'Cy'); W.join(a, b, c); W.pass(4);
  a.w.add(1, 100); b.w.add(2, 100); c.w.add(3, 100); W.pass(2); assert.equal(a.sees().length, 3);
  W.leave(b); W.pass(1); assert.deepEqual(a.sees(), ['Ann@1,100', 'Cy@3,100']); assert.deepEqual(b.sees(), ['Bob@2,100']);
  W.leave(c); W.pass(1); assert.deepEqual(a.sees(), ['Ann@1,100']); assert.deepEqual(c.sees(), ['Cy@3,100']);
  W.join(a, b); W.pass(4); assert.deepEqual(b.sees(), ['Ann@1,100', 'Bob@2,100'], 'and back');
});
test('a member who went home takes theirs along, one who sleeps does not', () => {
  const W = world(), a = W.player('a', 'Ann'), b = W.player('b', 'Bob'); W.join(a, b); W.pass(4); a.w.add(9, 9);
  W.all = [b]; W.pass(70); assert.equal(b.sees().length, 1); W.pass(WAY.stale); assert.equal(b.sees().length, 0);
  W.all = [a, b]; W.pass(1); assert.equal(b.sees().length, 1);
});
test('they belong to a zone', () => {
  const W = world(), a = W.player('a', 'Ann'), b = W.player('b', 'Bob', { zone: 'town' }); W.join(a, b); W.pass(4);
  a.w.add(7, 7); assert.deepEqual(b.sees(), []); assert.deepEqual(b.said, ['Ann set a waypoint in Furrowfield.']); assert.deepEqual(b.w.elsewhere(), [{ zone: 'furrowfield', names: ['Ann'] }]); assert.deepEqual(a.w.elsewhere(), []);
  b.go('furrowfield'); assert.deepEqual(b.sees(), ['Ann@7,7']); b.go(null); assert.deepEqual(b.sees(), [], 'in a dungeon'); assert.equal(b.w.add(1, 1), null);
  a.go('town'); assert.deepEqual(a.w.elsewhere(), [{ zone: 'furrowfield', names: ['You'] }]); a.w.clear(); assert.deepEqual(a.w.elsewhere(), [], 'clear takes them everywhere');
});
test('junk, strangers, the ignored and floods are not taken', () => {
  const ok = { v: 1, c: 'a', w: [['furrowfield', 1, 5, 5]] };
  assert.deepEqual(readWay(ok), { by: 'a', list: ok.w, ask: false, fresh: false });
  for (const m of [null, 7, 'x', [], {}, { ...ok, v: 2 }, { ...ok, c: 5 }, { ...ok, c: '<b>' }, { ...ok, w: 'x' }, { ...ok, w: null }, { ...ok, w: Array(WAY.most + 1).fill(ok.w[0]) }]) assert.equal(readWay(m), null, JSON.stringify(m));
  for (const e of [null, 5, {}, [], ['furrowfield', 1, 5], ['furrowfield', 1, NaN, 5], ['furrowfield', 1, 1e9, 5], ['furrowfield', 1, '5', 5], ['furrowfield', -1, 5, 5], ['furrowfield', 1.5, 5, 5], ['<img>', 1, 5, 5], ['constructor', 1, 5, 5], [['furrowfield'], 1, 5, 5]]) assert.deepEqual(readWay({ ...ok, w: [e] }).list, [], JSON.stringify(e));
  assert.equal(readWay({ ...ok, w: [ok.w[0], ok.w[0]] }).list.length, 1);
  const W = world(), a = W.player('a', 'Ann'), b = W.player('b', 'Bob'); W.join(a, b); W.pass(4);
  assert.equal(b.w.hear({ ...ok, c: 'zz' }), false, 'a stranger'); assert.equal(b.w.hear({ ...ok, c: 'b' }), false, 'somebody who says they are you');
  assert.equal(b.w.hear({ ...ok, w: [['furrowfield', 1, 3000, 0], ['no_such_zone', 2, 1, 1]] }), true); assert.deepEqual(b.sees(), [], 'beyond the edge of this zone');
  b.ignored.add('a'); assert.equal(b.w.hear(ok), false); b.ignored.clear();
  W.pass(20); b.said.length = 0; let n = 0; for (let i = 0; i < 200; i++) n += b.w.hear({ ...ok, f: 1, w: [['no_such_zone', i + 1, 1, 1]] }); assert.equal(n, WAY.rate[0]); assert.deepEqual(b.said, ['Ann set a waypoint in another zone.']);
});
test('a spoiled save is read with care', () => {
  const W = world(); for (const waypoints of ['x', 5, {}, [null, ['furrowfield', 1, 'a', 2]], Array(50).fill(['furrowfield', 3, 1, 2])]) { const p = W.player('a', 'Ann', { flags: { waypoints } }); assert.ok(p.w.count <= 1); assert.ok(p.w.add(4, 4)); }
});
test('in the game: saved with the character, there again after a border, and none lifts the mist', async () => {
  const g = createGame({ seed: 83 }); await g.start({ name: 'Scout', cls: 'greeter', race: 'hearthfolk', ruleset: 'pve' });
  const zone = g.zoneId, n = g.survey.count; assert.equal(g.survey.seen(500, 500), false); assert.ok(g.waypoints.add(500, 500)); g.step(.05); assert.equal(g.survey.count, n);
  g.enter('town'); assert.equal(g.waypoints.list().length, 0); assert.equal(g.waypoints.elsewhere()[0].zone, zone);
  const saved = JSON.parse(JSON.stringify(g.snapshot().flags)); assert.deepEqual(saved.waypoints, [[zone, 1, 500, 500]]); assert.ok(explore(saved, zone, [640, 640]).count > 0);
  g.enter('field', { zone }); assert.equal(g.waypoints.list().length, 1); g.hero.x = 499; g.hero.z = 499; g.step(.05); assert.equal(g.waypoints.list().length, 0);
});
