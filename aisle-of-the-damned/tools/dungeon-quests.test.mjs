// The jobs inside the dungeons (js/dungeon-quests.js), without a browser.
//   node aisle-of-the-damned/tools/dungeon-quests.test.mjs [seeds=300]
// Over many seeds and all seven dungeons: 2 or 3 jobs, never two of a kind, everything reachable and apart, every job can be
// finished by its events (sent twice, as a network may), the same seed gives the same jobs, and every text fits its place.
import assert from 'node:assert/strict';
import * as Z from '../js/zone.js';
import * as W from '../js/world.js';
import * as Cave from '../js/cave.js';
import * as Q from '../js/dungeon-quests.js';

const SEEDS = +process.argv[2] || 300, ids = W.DUNGEONS.map(d => d.id), KINDS = ['free', 'gather', 'light', 'hunt', 'carry', 'wreck', 'switch', 'return', 'wave', 'hidden'];
let ran = 0; const test = (name, fn) => { const t = Date.now(); fn(); ran++; console.log(`ok ${name} (${Date.now() - t} ms)`); };

test('the texts fit and every dungeon has five jobs of five kinds', () => {
  const names = new Set();
  for (const id of ids) {
    const jobs = Q.JOBS[id]; assert.ok(jobs?.length >= 4, id); assert.equal(new Set(jobs.map(j => j.kind)).size, jobs.length, `${id}: two of a kind`);
    for (const j of jobs) {
      const at = `${id}/${j.id}`; assert.ok(KINDS.includes(j.kind), at); assert.ok(!names.has(j.name), `${at}: name used twice`); names.add(j.name);
      for (const [k, max] of [['name', 30], ['story', 215], ['objective', 44], ['done', 150], ['giver', 24]]) assert.ok(j[k]?.length && j[k].length <= max, `${at}: ${k} is ${j[k]?.length} letters, ${max} fit`);
      for (const t of [j.label, j.place, j.source, j.rare, j.note, ...(j.marks || [])]) assert.ok(!t || t.length <= 28, `${at}: label "${t}"`);
      for (const t of [...(j.each || []), j.hint, j.late].filter(Boolean)) assert.ok(t.length <= 150, `${at}: line "${t}"`);
      assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(j)), `${at}: plain dashes only`);
      if (j.kind === 'return') assert.ok(j.late, `${at}: what is said when the boss is already dead`);
      if (j.monster) assert.ok(W.MONSTER[j.monster] || Q.THINGS[j.monster], `${at}: monster ${j.monster}`);
    }
  }
  assert.deepEqual([...new Set(ids.flatMap(id => Q.JOBS[id].map(j => j.kind)))].sort(), [...KINDS].sort());
});

const seen = {}, counts = {}; let total = 0;
const send = (inst, ev) => { const a = Q.applyQuestEvent(inst, structuredClone(ev)); const again = ev.t === 'lift' || ev.t === 'use' && a?.did === 'wrong' ? null : Q.applyQuestEvent(inst, structuredClone(ev)); if (ev.t !== 'enter') assert.ok(!again, `${ev.q} ${ev.t} counted twice`); return a; };
function finish(inst, q) {
  const id = q.id, goals = Q.goalsOf(q), use = o => send(inst, { q: id, t: 'use', o: o.i });
  assert.ok(Q.objectives(q, id).length, `${id}: nothing to do`); assert.ok(Q.line(q).length <= 48);
  if (['free', 'gather', 'light'].includes(q.kind)) goals.forEach((o, k) => { assert.ok(!q.state.done); assert.equal(Q.objectives(q, id).length, goals.length - k); assert.equal(use(o).did, 'use'); });
  if (q.kind === 'hunt') send(inst, { q: id, t: 'dead', nid: goals[0].nid });
  if (q.kind === 'wreck') for (const o of goals) { assert.equal(send(inst, { q: id, t: 'rouse', o: o.i }).did, 'rouse'); assert.ok(inst.spawns.filter(s => s.hold === `${id}:${o.i}`).length === 2); send(inst, { q: id, t: 'dead', nid: o.nid }); }
  if (q.kind === 'switch') {
    const by = q.order.map(m => goals.find(o => o.mark === m)); assert.ok(goals.every(o => q.hint.toLowerCase().includes(o.label.toLowerCase())));
    assert.equal(use(by[0]).did, 'use'); assert.equal(use(by[2]).did, 'wrong'); assert.equal(q.state.have, 0); by.forEach(use);
  }
  if (q.kind === 'wave') {
    use(goals[0]); assert.equal(q.state.wave, 1);
    q.nids.forEach((l, w) => { assert.equal(l.length, Q.PER_WAVE[w]); for (const nid of l) { assert.equal(inst.spawns[nid].nid, nid); assert.equal(inst.spawns[nid].hold, `${id}:${w + 1}`); send(inst, { q: id, t: 'dead', nid }); } });
  }
  if (q.kind === 'carry' || q.kind === 'return') {
    assert.equal(send(inst, { q: id, t: 'place' }), null, 'nothing in hand yet');
    assert.equal(send(inst, { q: id, t: 'lift', by: 'a' }).did, 'lift'); assert.equal(send(inst, { q: id, t: 'lift', by: 'b' }), null);
    send(inst, { q: id, t: 'drop', x: 3, z: 4 }); assert.equal(Q.itemAt(q).x, 3); send(inst, { q: id, t: 'lift', by: 'b' }); assert.equal(send(inst, { q: id, t: 'place' }).did, 'place');
  }
  if (q.kind === 'hidden') {
    const real = goals.find(o => o.pocket), p = real.pocket, f = inst.floor; assert.equal(goals.length, 3); assert.equal(goals.filter(o => o.pocket).length, 1);
    assert.ok(Cave.rockAt(f, p.x, p.z) < -3, 'solid rock before'); assert.equal(send(inst, { q: id, t: 'enter' }), null);
    use(goals.find(o => !o.pocket)); assert.equal(use(real).did, 'open');
    const s = Cave.reach(f, 0.45); assert.ok(Cave.reached(f, s, p.x, p.z), 'the hidden room can be walked into'); assert.ok(Cave.connected(f));
    assert.ok(Cave.findPath(f, ...f.start, p.x, p.z).length > 0); send(inst, { q: id, t: 'enter' });
  }
  assert.ok(q.state.done, `${id} (${q.kind}) did not finish`); assert.equal(Q.objectives(q).length, 0); assert.equal(Q.progress(q)[0], q.n);
}
test(`${SEEDS} seeds over all dungeons`, () => {
  for (let n = 0; n < SEEDS; n++) {
    const id = ids[n % ids.length], seed = 1 + n * 37, inst = Z.buildDungeon(id, seed), at = `${id} seed ${seed}`, f = inst.floor, qs = inst.quests;
    assert.ok(qs.length === 2 || qs.length === 3, `${at}: ${qs.length} jobs`); assert.equal(new Set(qs.map(q => q.kind)).size, qs.length, at); counts[qs.length] = (counts[qs.length] || 0) + 1;
    inst.spawns.forEach((s, i) => assert.equal(s.nid, i, `${at}: nid`));
    const walk = Cave.reach(f, 0.45), all = qs.flatMap(q => q.objects.map(o => ({ ...o, q: q.id })));
    for (const o of all) {
      let near = false; for (let a = 0; a < 16 && !near; a++) { const x = o.x + Math.cos(a / 8 * Math.PI) * 1.4, z = o.z + Math.sin(a / 8 * Math.PI) * 1.4; near = Cave.canStand(f, x, z, 0.4) && Cave.reached(f, walk, x, z); }
      assert.ok(near || Cave.reached(f, walk, o.x, o.z), `${at}: ${o.q} ${o.role} ${o.i} cannot be reached`);
      for (const b of all) if (b !== o && Math.hypot(b.x - o.x, b.z - o.z) < 1.5) assert.fail(`${at}: ${o.q} and ${b.q} stand in each other`);
      for (const c of f.chests) assert.ok(Math.hypot(c.x - o.x, c.z - o.z) > 1.2, `${at}: ${o.q} on a chest`);
      assert.ok(f.rooms[o.room], at);
    }
    for (const s of inst.spawns) if (s.quest) assert.ok(Cave.reached(f, walk, s.x, s.z), `${at}: a quest monster cannot be reached`);
    for (const q of qs) { total++; (seen[id] ||= {})[q.id] = (seen[id][q.id] || 0) + 1; if (['light', 'gather', 'free', 'wreck'].includes(q.kind)) assert.equal(new Set(q.objects.map(o => f.rooms[o.room].act)).size, 3, `${at}: ${q.id} is not in all three acts`); finish(inst, q); }
    assert.ok(Q.allDone(inst));
  }
  for (const id of ids) for (const j of Q.JOBS[id]) if (SEEDS >= 200) assert.ok(seen[id][j.id], `${id}/${j.id} never came up`);
  console.log('   jobs a run:', counts, 'jobs finished:', total); console.log('  ', JSON.stringify(seen));
});
test('the same seed gives everyone the same jobs, places and monsters', () => {
  for (const id of ids) { const a = Z.buildDungeon(id, 4242), b = Z.buildDungeon(id, 4242); assert.deepEqual(a.quests, b.quests); assert.deepEqual(a.spawns, b.spawns); assert.deepEqual(a.quests, structuredClone(a.quests)); }
});
// A job that found no room is taken back whole: a post nobody draws once stayed behind (these three seeds, and about 1 run in 100).
test('nothing solid is left of a job that was not used', () => {
  const alone = (id, seed) => { const inst = Z.buildDungeon(id, seed), f = inst.floor, own = inst.quests.flatMap(q => q.objects), posts = f.solids.filter(s => s.job);
    for (const s of posts) assert.ok(own.some(o => o.x === s.x && o.z === s.z), `${id} seed ${seed}: a post at ${s.x.toFixed(1)}, ${s.z.toFixed(1)} that nothing stands on`); return posts.length; };
  let n = 0; for (const [id, seed] of [['dun_bone_pantry', 604736], ['dun_bone_pantry', 2101427], ['dun_root_cellar', 2584486]]) n += alone(id, seed);
  for (let k = 0; k < 60; k++) n += alone(ids[k % ids.length], 9001 + k * 131);
  assert.ok(n > 60);                              // the filter does find the posts
  // by force: no third act and no boss room, so most jobs fail after they have put some of their things down
  const { floor, spawns } = Z.buildDungeon('dun_bone_pantry', 5), D = W.DUNGEONS.find(d => d.id === 'dun_bone_pantry'), walk = floor.walk.slice(), had = floor.solids.length;
  floor.rooms = floor.rooms.map(m => m.act === 2 || m.type === 'boss' ? { ...m, type: 'none' } : m);
  const q = Q.questsFor({ id: D.id, level: 15, spawns, floor }, D), own = q.flatMap(b => b.objects); assert.ok(q.every(b => !['light', 'free', 'gather', 'wreck', 'return'].includes(b.kind)));
  for (const p of floor.solids.slice(had)) assert.ok(own.some(o => o.x === p.x && o.z === p.z), 'a post left behind');
  floor.walk.forEach((v, k) => { if (v !== walk[k]) { const x = floor.ox + k % floor.w * floor.cell, z = floor.oz + Math.floor(k / floor.w) * floor.cell; assert.ok(own.some(o => Math.hypot(o.x - x, o.z - z) < 5), 'the way is still blocked where nothing stands'); } });
});
test('a thing brought to a boss who is already dead has its own ending', () => {
  let n = 0; for (let s = 1; n < 3 && s < 200; s++) for (const id of ['dun_fungal_deeps', 'dun_bone_pantry', 'dun_lost_and_found']) {
    const inst = Z.buildDungeon(id, s), q = inst.quests.find(b => b.kind === 'return'); if (!q || q.state.done) continue; n++;
    Q.applyQuestEvent(inst, { q: q.id, t: 'lift', by: 'a' }); assert.equal(Q.endOf(q), q.done); Q.applyQuestEvent(inst, { q: q.id, t: 'place', late: 1 }); assert.ok(q.state.done); assert.equal(Q.endOf(q), q.late); break;
  }
  assert.equal(n, 3);
});
test('nonsense from the network does nothing', () => {
  const inst = Z.buildDungeon('dun_root_cellar', 9), before = JSON.stringify(inst.quests);
  for (const ev of [null, {}, { q: 'nope', t: 'use', o: 0 }, ...inst.quests.flatMap(q => [{ q: q.id }, { q: q.id, t: 'use', o: 99 }, { q: q.id, t: 'use', o: '__proto__' }, { q: q.id, t: 'dead', nid: -1 }, { q: q.id, t: 'enter' }, { q: q.id, t: 'drop', x: NaN, z: 0 }, { q: q.id, t: 'rouse', o: 99 }])]) assert.equal(Q.applyQuestEvent(inst, ev), null);
  assert.equal(JSON.stringify(inst.quests), before);
});
console.log(`${ran} tests passed`);
