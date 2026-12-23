// The jobs of a dungeon in a shared run (js/dungeon-share-jobs.js): two and three whole games over a bad wire.
//   node tools/share-jobs.test.mjs      STORMS=30: more of the storm
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/combat.js';
import { rng } from '../js/rng.js';
import { PROTO } from '../js/dungeon-net.js';
import { lab, party, mon, living, inRun, at, strong, errs } from './share-lab.mjs';

const WHERE = ['dun_root_cellar', 'dun_fungal_deeps', 'dun_bone_pantry', 'dun_ember_warehouse', 'dun_freezer_aisle', 'dun_lost_and_found', 'raid_grand_closing'];
const withJob = async (kinds, net, n = 2) => { for (let k = 0; k < 6; k++) for (const d of WHERE) { const o = await party(net, n, d), q = o.G[0].inst.quests.find(q => kinds.includes(q.kind)); if (q) { o.G.forEach(G => strong(G)); return { ...o, id: q.id, q }; } } assert.fail('no such job: ' + kinds); };
const job = (G, id) => G.inst.quests.find(q => q.id === id), goal = (G, id, k = 0) => job(G, id).objects.filter(o => o.role === 'goal')[k].i;
const calm = G => { for (const e of G.world.ents) if (e.kind === 'monster') e.ai = 'scripted'; };
const facts = G => G.inst.quests.map(({ id, state: s }) => [id, s.have, s.done, Object.keys(s.on).sort().join(), s.held || '', s.x == null ? '' : [s.x, s.z].map(v => v.toFixed(1)).join(), s.wave || 0, Object.keys(s.dead || {}).sort().join(), !!s.open]);
const things = (G, id) => G.interactables().filter(i => i.dq === id).map(i => i.act);

test('whoever carries a thing and goes leaves it behind, however they go, and it can still be brought home', async () => {
  for (const [who, how, n, net] of [[0, 'portal', 2], [0, 'portal', 2, { loss: 1, relayLoss: 0 }], [0, 'portal', 3], [1, 'portal', 2], [0, 'ends', 2], [1, 'ends', 2], [0, 'crash', 3], [2, 'crash', 3]]) {
    const { L, P, G, id } = await withJob(['carry', 'return'], net, n), X = G[who], left = G.filter(g => g !== X), what = `${how} of ${who} with ${n}`; G.forEach(calm);
    const it = job(X, id).objects.find(o => o.role === 'item'); at(X, it.x, it.z); L.run(0.5); X.questEvent({ q: id, t: 'lift', by: X.char.name }); L.run(1.2); assert.ok(G.every(g => job(g, id).state.held === X.char.name), what);
    if (how === 'portal') X.interact('portal'); else if (how === 'ends') { P[0].ch = P[1].ch = null; P[0].lonely = P[1].lonely = true; } else { P[who].on = false; L.cut.add(P[who].id); }
    L.run(how === 'crash' ? 14 : 3); const y = left[0], s = job(y, id).state;
    for (const g of left) { assert.equal(job(g, id).state.held, null, what); assert.ok(things(g, id).includes('lift'), what); assert.ok(Math.hypot(job(g, id).state.x - it.x, job(g, id).state.z - it.z) < 3, what + ': where they stood'); }
    if (how !== 'ends') assert.deepEqual(facts(left.at(-1)), facts(y));
    at(y, s.x, s.z); y.questEvent({ q: id, t: 'lift', by: y.char.name }); L.run(0.5); y.questEvent({ q: id, t: 'place' }); L.run(1); for (const g of how === 'ends' ? [y] : left) assert.ok(job(g, id).state.done, what);
  }
});

test('a line that was down for a while: the jobs come out the same for all, and the monsters of a wave are there', async () => {
  for (const hole of [5, 7, 9, 14]) {
    const { L, G, id } = await withJob(['wave'], {}, 3), [A, , C3] = G; G.forEach(calm); L.cut.add('c'); L.run(0.2); A.questEvent({ q: id, t: 'use', o: goal(A, id) }); L.run(hole, (p, g) => strong(g)); L.cut.clear(); L.run(9, (p, g) => { strong(g); calm(g); });
    for (const g of G) { assert.equal(inRun(g), 'a,b,c'); assert.equal(job(g, id).state.wave, 1, `${hole} s`); assert.deepEqual(living(g), living(A), `${hole} s`); assert.deepEqual(facts(g), facts(A)); }
    const host = G.find(g => g.share.hosting); assert.ok(C3 === host || C3.world.ents.filter(e => e.kind === 'monster').every(e => e.puppet));
    for (let w = 0; w < 3; w++) { for (const nid of job(host, id).nids[w]) C.slay(host.world, mon(host, nid), host.hero); L.run(2, (p, g) => { strong(g); calm(g); }); }
    for (const g of G) assert.ok(job(g, id).state.done, 'and it can be finished'); assert.deepEqual(living(C3), living(A));
  }
});

test('both halves of a split work on: nothing that was done is lost, and it pays once', async () => {
  for (const hole of [3, 7, 8.5, 14]) for (const n of [2, 3]) {
    const { L, G, id } = await withJob(['gather'], {}, n), [A, B] = G; G.forEach(calm); L.run(0.5); L.cut.add('b'); L.run(0.2);
    for (const k of [0, 1]) A.questEvent({ q: id, t: 'use', o: goal(A, id, k) }); B.questEvent({ q: id, t: 'use', o: goal(B, id, 2) }); B.questEvent({ q: id, t: 'use', o: goal(B, id, 0) });
    L.run(hole); L.cut.clear(); L.run(12); for (const g of G) { assert.equal(job(g, id).state.have, 3, `${hole} s, ${n} players: ${g.char.name}`); assert.deepEqual(facts(g), facts(A)); }
    const gold = G.map(g => g.char.gold); for (const k of [3, 4]) B.questEvent({ q: id, t: 'use', o: goal(B, id, k) }); L.run(1.5);
    for (const [i, g] of G.entries()) { assert.ok(job(g, id).state.done); assert.ok(g.char.gold > gold[i]); assert.equal(g.log.filter(l => /^Quest complete/.test(l.msg)).length, 1); }
  }
  // finished by one half alone: the other hears of it and is paid too, for they were in it
  const { L, G: [A, B], id } = await withJob(['switch'], {}, 2); calm(A); calm(B); const lever = m => job(A, id).objects.find(o => o.mark === m).i, [a, b, c] = job(A, id).order.map(lever);
  A.questEvent({ q: id, t: 'use', o: a }); L.run(1); L.cut.add('b'); L.run(12); for (const o of [b, c]) A.questEvent({ q: id, t: 'use', o }); L.run(1); const gold = B.char.gold; L.cut.clear(); L.run(12);
  for (const G of [A, B]) assert.ok(job(G, id).state.done); assert.ok(B.char.gold > gold); assert.deepEqual(living(A), living(B));
});

test('who comes when the work is done sees it done and is not paid; who comes in the middle is paid for what is left', async () => {
  const finish = (G, q) => { for (let i = 0; i < 4 && !q.state.done; i++) { for (const o of [...q.objects].sort((x, y) => (q.order ? q.order.indexOf(x.mark) - q.order.indexOf(y.mark) : 0))) G.questEvent({ q: q.id, t: 'use', o: o.i }); for (const nid of [...(q.nids || []).flat(), ...q.objects.map(o => o.nid)]) if (nid != null) { const m = mon(G, nid); if (m) { m.hp = 1; C.slay(G.world, m, G.hero); } G.questEvent({ q: q.id, t: 'dead', nid }); } G.questEvent({ q: q.id, t: 'lift', by: G.char.name }); G.questEvent({ q: q.id, t: 'place' }); G.questEvent({ q: q.id, t: 'enter' }); } };
  for (const did of WHERE) for (const before of [99, 1]) {
    const L = lab(), a = await L.join('a', 'Ann'), b = await L.join('b', 'Bob', 'mender'), [A, B] = [a.G, b.G]; L.run(0.3); A.enter('dungeon', { dungeon: did }); strong(A); calm(A); L.run(1);
    for (const q of A.inst.quests.slice(0, before)) { finish(A, q); assert.ok(q.state.done, did + ' ' + q.kind); } L.run(5, () => strong(A)); assert.equal(!!A.dq.bonus(), before === 99, 'Ann did them all');
    const has = () => [B.char.gold, B.char.xp, B.char.level, B.char.bag.slots.filter(Boolean).length], was = has(); B.share.join(B.share.offers()[0].run); L.run(4); strong(B);
    assert.deepEqual(facts(B), facts(A), did); assert.deepEqual(living(B), living(A)); assert.deepEqual(has(), was, did + ': not paid'); assert.equal(B.dq.bonus(), null); assert.ok(B.log.some(l => /^Already done before you came/.test(l.msg))); assert.ok(!B.log.some(l => /^Quest complete/.test(l.msg)));
    if (before === 99) continue;
    for (const q of A.inst.quests.slice(1)) finish(A, q); L.run(3); assert.deepEqual(facts(B), facts(A)); assert.ok(B.char.gold > was[0], 'paid for the rest'); assert.ok(A.dq.bonus() && !B.dq.bonus(), 'the chest is for who did them all');
  }
});

test('forged job events: nobody else\'s hands, nowhere out of reach', async () => {
  const { L, P, G: [A, B], id } = await withJob(['carry', 'return'], { loss: 0, relayLoss: 0 }, 2), run = A.share.run, slot = B.share.run.slot, s = job(A, id).state; let n = 5e6, m = 5e6; calm(A); const it = job(A, id).objects.find(o => o.role === 'item'); at(B, it.x, it.z); L.run(1); P[1].on = false;
  const send = (kind, ...a) => { L.shout('b', { k: 'pk', p: { v: PROTO, run: run.id, s: slot, n: n++, t: L.t, ep: run.epoch, hs: run.host, r: [[m++, -1, kind, ...a]] } }); L.run(0.2); };
  const fine = what => { assert.ok(s.held == null || s.held === 'Bob' || s.held === 'Ann', what + s.held); if (s.x != null) assert.ok(Math.hypot(s.x - it.x, s.z - it.z) < 14, `${what}: ${s.x}, ${s.z}`); assert.ok(Number.isInteger(s.have)); };
  send('jb', { q: id, t: 'lift', by: '<b>Zed</b>' }); assert.equal(s.held, 'Bob');
  for (const [x, z] of [[1e12, -1e300], ['a', null], [it.x + 60, it.z], [NaN, 0]]) { send('jb', { q: id, t: 'drop', x, z }); assert.equal(s.held, null); fine('drop'); send('jb', { q: id, t: 'lift' }); }
  send('jb', { q: id, t: 'drop', x: it.x, z: it.z }); A.questEvent({ q: id, t: 'lift', by: 'Ann' }); send('jb', { q: id, t: 'drop', x: 0, z: 0 }); assert.equal(s.held, 'Ann'); send('jb', { q: id, t: 'place' }); assert.ok(!s.done, 'Ann carries it, not Bob');
  at(A, it.x, it.z); A.dq.putDown(); for (const v of [null, 5, 'x', [], [[id]], [[id, 0, [1e9, 'x'], 77, 1e300, -1e300, 1, 1e9, [NaN], ['__proto__'], 1, 1]], [['__proto__', 1]], [[id, 0, {}, slot, 'x', {}, 1]]]) { send('js', v); fine('js ' + JSON.stringify(v)); }
  for (const ev of [null, 5, [], { q: id }, { q: id, t: 'use', o: '__proto__' }, { q: '__proto__', t: 'use', o: 0 }, { q: id, t: 'dead', nid: 3 }, { q: id, t: 'constructor' }]) send('jb', ev);
  fine('junk'); assert.deepEqual(errs, []);
});

test('something told is heard once by everybody: over a hole in the line, after a split, and by who comes late', async () => {
  const L = lab(), P = [await L.join('a', 'Ann'), await L.join('b', 'Bob', 'mender'), await L.join('c', 'Cat', 'hexer')], [A, B, C3] = P.map(p => p.G), got = P.map(() => []); P.forEach((p, i) => p.G.share.hear('news', d => got[i].push(d))); L.run(0.3);
  A.enter('dungeon', { dungeon: 'dun_root_cellar' }); L.run(4); B.share.join(B.share.offers()[0].run); L.run(3); [A, B].forEach(G => { strong(G); calm(G); });
  A.share.tell('news', 1); L.run(1); L.cut.add('b'); A.share.tell('news', 2); L.run(7.5); L.cut.clear(); L.run(6); L.cut.add('b'); L.run(12); A.share.tell('news', 3); B.share.tell('news', 4); L.run(1); L.cut.clear(); L.run(12);
  C3.share.join(C3.share.offers()[0].run); L.run(4); assert.deepEqual(got.map(l => l.sort().join()), ['4', '1,2,3', '1,2,3,4']);
});

test('a storm over the jobs: they stand the same for all in the end, and what is carried is in somebody\'s hands or on the floor', async () => {
  for (let k = 0; k < +(process.env.STORMS || 7); k++) {
    const { L, P, G } = await party({ loss: 0.15 }, 3, WHERE[k % 7]), r = rng(4000 + k), up = (p, g) => { strong(g); calm(g); }, done = new Set(); L.run(0.2, up);
    for (let i = 0; i < 16; i++) {
      const p = P[Math.floor(r() * 3)], g = p.G, x = r(); if (x < 0.25) L.cut.has(p.id) ? L.cut.delete(p.id) : L.cut.add(p.id); else if (x < 0.32) p.on = !p.on; else if (x < 0.4) g.share.hide(r() < 0.5);
      for (const p of P) if (p.on && r() < 0.7) { const g = p.G, q = r.pick(g.inst.quests), o = r.pick(q.objects), t = r.pick(['use', 'use', 'lift', 'place', 'drop', 'enter']); if (q.state.held && q.state.held !== g.char.name) continue; if (o.role === 'goal' && o.nid == null || t !== 'use') g.questEvent({ q: q.id, t, o: o.i, by: g.char.name, x: g.hero.x, z: g.hero.z }); const w = q.kind === 'wave' && q.nids.flat().map(n => mon(g, n)).find(Boolean); if (w) w.puppet ? C.dealDamage(g.world, g.hero, w, 900, { fixed: true, direct: true }) : C.slay(g.world, w, g.hero); }
      L.run(r() * 5, up); for (const g of G) for (const q of g.inst.quests) if (q.state.done && g.log.some(l => l.msg.includes(q.name) && /^Quest complete/.test(l.msg))) done.add(q.id);
    }
    L.cut.clear(); for (const p of P) { p.on = true; p.G.share.hide(false); } L.run(24, up); const tell = `storm ${k}`;
    for (const g of G) { assert.equal(inRun(g), 'a,b,c', tell); assert.deepEqual(facts(g), facts(G[0]), tell); assert.deepEqual(living(g), living(G[0]), tell); for (const q of g.inst.quests) { assert.ok(!q.state.held || ['Ann', 'Bob', 'Cat'].includes(q.state.held)); if (done.has(q.id)) assert.ok(q.state.done, `${tell}: ${q.id} was done`); assert.ok(g.log.filter(l => l.msg.startsWith('Quest complete: ' + q.name)).length === (q.state.done ? 1 : 0), `${tell}: ${g.char.name} ${q.id}`); } }
    assert.deepEqual(errs, []);
  }
});
