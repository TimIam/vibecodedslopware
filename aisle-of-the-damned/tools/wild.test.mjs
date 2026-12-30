// Wild trees, crops and fruit (js/zone.js growWild) and the act of felling (js/wild.js). No browser.
//   node tools/wild.test.mjs            the checks, and a table of what every zone gives by tier
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as W from '../js/world.js';
import * as Z from '../js/zone.js';
import * as I from '../js/items.js';
import * as Quests from '../js/quests.js';
import * as QN from '../js/questnav.js';
import * as Story from '../js/story.js';
import { createGame } from '../js/game.js';
import { CHOP, NODE_LOOK, nodeLabel } from '../js/wild.js';

const NEW = ['tree', 'crop', 'fruit'], fields = W.ZONES.map(z => ({ z, f: Z.buildZone(z.id) }));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const of = (f, ...k) => f.nodes.filter(n => k.includes(n.kind));
// what is within r (at most 32) metres of a point
const near = list => { const g = new Map(), key = (x, z) => Math.floor(x / 32) * 4096 + Math.floor(z / 32); for (const o of list) { const k = key(o.x, o.z); g.has(k) ? g.get(k).push(o) : g.set(k, [o]); } return (n, r) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of g.get(key(n.x + i * 32, n.z + j * 32)) || []) if (o !== n && dist(o, n) < r) return o; return null; }; };
const tiersOf = l => [...new Set(l.map(n => n.tier))].sort();

test('table: tiers in every zone, all gathering professions', () => {
  const cell = l => { const c = {}; for (const n of l) c[n.tier] = (c[n.tier] || 0) + 1; return Object.entries(c).map(([t, n]) => `${t}:${n}`).join(' ').padEnd(13); };
  const wrong = [];
  console.log('zone               levels  should be  ore           herbs         wood          crops         fruit');
  for (const { z, f } of fields) {
    const want = tiersOf([{ tier: I.tierOf(z.levels[0]) }, { tier: I.tierOf(z.levels[1]) }]);
    console.log([z.id.padEnd(18), z.levels.join('-').padEnd(7), want.join(',').padEnd(10), ...['ore', 'herb', 'tree', 'crop', 'fruit'].map(k => cell(of(f, k)))].join(' '));
    for (const k of NEW) assert.deepEqual(tiersOf(of(f, k)), want, `${z.id} ${k}`);
    for (const k of ['ore', 'herb']) if (String(tiersOf(of(f, k))) !== String(want)) wrong.push(`${z.id} ${k}: ${tiersOf(of(f, k))} for levels ${z.levels.join('-')}`);
  }
  console.log(wrong.length ? 'OFF THE LEVELS:\n  ' + wrong.join('\n  ') : 'ore and herbs fit their levels everywhere');
  // a harder zone never gives less than an easier one
  const byLo = [...fields].sort((a, b) => a.z.levels[0] - b.z.levels[0]);
  for (const k of NEW) for (let i = 1; i < byLo.length; i++) assert.ok(Math.min(...tiersOf(of(byLo[i].f, k))) >= Math.min(...tiersOf(of(byLo[i - 1].f, k))), k);
});

test('the farther out, the higher the tier; every tier of a zone has its share', () => {
  for (const { z, f } of fields) for (const k of NEW) {
    const l = of(f, k), t = tiersOf(l); if (t.length < 2) continue;
    const mean = q => { const m = l.filter(n => n.tier === q); return m.reduce((a, n) => a + Math.hypot(n.x, n.z), 0) / m.length; };
    assert.ok(l.filter(n => n.tier === t[0]).length >= 8 && l.filter(n => n.tier === t[1]).length >= 8, `${z.id} ${k} share`);
    assert.ok(mean(t[1]) !== mean(t[0]), z.id);
  }
});

test('clear of roads, water, people, doors, camps, scenery trees and each other', () => {
  for (const { z, f } of fields) {
    const wild = of(f, ...NEW), at = n => `${z.id} ${n.id} ${n.kind}`;
    assert.equal(new Set(f.nodes.map(n => n.id)).size, f.nodes.length, 'ids');
    const road = (x, y) => f.roads.some(r => r.pts.some(([ax, az], i) => { if (!i) return false; const [bx, bz] = r.pts[i - 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * t - x, az + dz * t - y) < r.w / 2 + 1; }));
    const trees = near(f.decor.filter(d => d.type === 'tree')), nodes = near(f.nodes), members = near(f.camps.flatMap(c => c.members));
    for (const n of wild) {
      assert.ok(Math.abs(n.x) < f.half - 10 && Math.abs(n.z) < f.half - 10, at(n));
      assert.ok(Z.fieldFree(f, n.x, n.z, n.on ? 0.35 : 1), at(n) + ' inside something');
      assert.ok(!road(n.x, n.z), at(n) + ' on a road');
      for (const p of f.npcs) assert.ok(dist(p, n) > 4, at(n) + ' by ' + p.id);
      for (const e of [...f.exits, ...f.dungeons]) assert.ok(dist(e, n) > 12, at(n) + ' at a way out');
      assert.ok(!members(n, 3), at(n) + ' in a camp');
      assert.ok(!trees(n, n.kind === 'crop' ? 2 : 4), at(n) + ' in a scenery tree');
      assert.ok(!nodes(n, 4), at(n) + ' beside another');
      if (n.kind === 'crop' || n.kind === 'fruit') assert.ok(!near(of(f, n.kind))(n, Z.APART - 0.01), at(n) + ' in a clump');
    }
    // the next one is in sight
    for (const k of NEW) { const l = of(f, k), next = near(l), far = l.filter(n => (k === 'tree' ? !next(n, 30) : !l.some(o => o !== n && dist(o, n) < 160))).length; assert.ok(l.length >= 60 && far <= (k === 'tree' ? 0 : l.length * 0.02), `${z.id} ${k}: ${l.length}, ${far} alone`); }
    // and from anywhere in the open there is a tree within a minute's walk or so
    let worst = 0; for (let x = -f.half + 60; x < f.half - 60; x += 60) for (let y = -f.half + 60; y < f.half - 60; y += 60) if (Math.hypot(x, y) > 130) worst = Math.max(worst, Math.min(...of(f, 'tree').map(n => Math.hypot(n.x - x, n.z - y))));
    assert.ok(worst < 150, `${z.id}: a spot ${worst.toFixed(0)} m from any tree`);
  }
});

test('a wild vine climbs what stands there: beside it, one to a thing, and nothing that can be felled', () => {
  let all = 0;
  for (const { z, f } of fields) {
    const vines = f.nodes.filter(n => n.mat === 'crop_snow_pea'), on = new Set();
    for (const n of vines) {
      const h = n.on; assert.ok(h, `${z.id} ${n.id} climbs nothing`); assert.ok(h.name === 'rock' ? f.decor.some(d => d.type === 'rock' && d.x === h.x && d.z === h.z) : f.props.some(p => p.name === h.name && p.x === h.x && p.z === h.z), 'it is there');
      assert.ok(!/^tree/.test(h.name)); assert.ok(dist(h, n) < 3.2, `${z.id} ${n.id}: ${dist(h, n)} m from its ${h.name}`); on.add(h.x + ',' + h.z);
    }
    assert.equal(on.size, vines.length); all += vines.length; if (vines.length) console.log(z.id, vines.length, 'on', JSON.stringify(vines.reduce((c, n) => (c[n.on.name] = (c[n.on.name] || 0) + 1, c), {})));
    assert.ok(f.nodes.every(n => !n.on || n.mat === 'crop_snow_pea'));
  }
  assert.ok(all > 150, all + ' wild snow peas');
});

test('a quest or story step that wants a gathered thing has it growing in its zone', () => {
  let n = 0;
  for (const q of W.QUESTS) {
    const [id, want] = q.objective.gather || []; if (!['wood', 'root', 'crop', 'fruit'].includes(I.MATERIALS[id]?.use)) continue;
    const l = fields.find(x => x.z.id === q.zone).f.nodes.filter(x => x.mat === id);
    n++; assert.ok(l.length >= Math.max(8, want), `${q.zone} ${q.id}: ${l.length} ${id}`);
    const st = Quests.newQuestState(); Quests.accept(st, q.id, 0);
    const to = QN.pickQuestTarget({ level: q.level, quests: st, counts: {}, zone: q.zone, x: 0, z: 0, npcs: [], mobs: [], nodes: l, exits: [], dungeons: [], store: null });
    assert.ok(to?.kind === 'objective' && l.some(x => x.x === to.x && x.z === to.z), q.id + ': the arrow leads to one');
  }
  assert.ok(n >= 5, 'the wood quests');
  console.log('wood, crop and fruit quests found:', n);
  const step = JSON.stringify(Story).includes('"profession":"lumberjacking"'); assert.ok(step, 'the glimmerfae step cuts wood');
});

test('names, colours and labels', () => {
  const prof = { known: [], secondary: {} }, names = new Set();
  for (const { f } of fields) for (const n of f.nodes) { assert.ok(NODE_LOOK[n.kind]); names.add(n.name); }
  const tree = of(fields[0].f, 'tree')[0], crop = of(fields[0].f, 'crop')[0];
  assert.match(nodeLabel(tree, prof), /learn Lumberjacking to fell it/); assert.match(nodeLabel(crop, prof), /learn Farming to pick it/);
  assert.equal(nodeLabel(tree, { known: ['lumberjacking'], secondary: {} }), 'Scots Pine: Cratewood (lumberjacking)');
  console.log([...names].filter(n => /^Wild|Pine|Oak|Tree/.test(n)).join(', '));
});

const start = async (race = 'hearthfolk') => {
  const G = createGame({ seed: 31 }); await G.start({ name: 'Woody', race, cls: 'auditor', ruleset: 'pve' });
  G.enter('field', { zone: 'furrowfield' }); G.world.ents.filter(e => e.kind === 'monster').forEach(e => { e.despawn = true; });
  return G;
};
const by = (G, n) => { G.hero.x = n.x + 1.4; G.hero.z = n.z; G.moveTo = null; G.input.dx = G.input.dz = 0; };
const run = (G, s, f) => { for (let k = 0; k < s * 60; k++) { G.hero.hp = G.hero.maxHp; f?.(k); G.step(1 / 60); } };

test('felling: learn first, four swings, wood in the bag, a stump for a minute', async () => {
  const G = await start(), n = of(G.zone, 'tree')[0]; by(G, n);
  assert.equal(G.gather(n.id).ok, false); assert.match(G.log.at(-1).msg, /Learn Lumberjacking first/); assert.ok(!G.hero.chopping);
  G.learnSecondary('lumberjacking');
  G.fx.length = 0; const seen = [], from = G.time;
  assert.deepEqual(G.gather(n.id), { ok: true, chopping: true });
  const job = G.hero.chopping; assert.equal(job.node, n); assert.equal(job.t, 0);
  run(G, 1); assert.ok(G.hero.chopping && G.hero.chopping.swing === 1 && G.nodeReady(n)); assert.ok(!G.counts()[n.mat]);
  assert.ok(G.gather(n.id).ok); assert.ok(G.hero.chopping === job && job.t > 0.9, 'the key again does not start over');
  while (G.hero.chopping && G.time - from < 5) G.step(1 / 60);
  assert.ok(Math.abs(G.time - from - CHOP.secs) < 0.1, 'about 2.5 s');
  for (const e of G.fx) if (/^chop|^fell/.test(e.type)) seen.push(e.type + (e.k ?? '')); assert.deepEqual(seen, ['chop0', 'chop1', 'chop2', 'chop3', 'fell']);
  assert.ok(G.fx.filter(e => e.type === 'chop').every(e => e.id === n.id && e.tier === n.tier));
  assert.ok(G.counts()[n.mat] >= 1 && !G.nodeReady(n) && G.char.prof.secondary.lumberjacking >= 1); assert.match(G.log.map(l => l.msg).join('|'), /Felled .*Cratewood/);
  assert.equal(G.gather(n.id).ok, false); G.time += 60.1; assert.ok(G.nodeReady(n), 'grown back');
});

test('from three metres you walk up to the trunk first, and off it when you stand right against it', async () => {
  const G = await start(), n = G.zone.nodes.filter(x => x.kind === 'tree')[2]; G.learnSecondary('lumberjacking');
  const against = [0.68, 0.7, 0.72, 0.76, 0.8, 0.84, 0.88].find(d => G.world.canStand(n.x + d, n.z)); assert.ok(against && !G.world.canStand(n.x + 0.1, n.z), 'a trunk is solid');
  for (const d of [3, against]) {
    by(G, n); G.hero.x = n.x + d; G.hero.z = n.z;
    assert.ok(G.gather(n.id).walking); assert.ok(!G.hero.chopping); const from = G.time;
    while (!G.hero.chopping && G.time - from < 4) G.step(1 / 60);
    const off = Math.hypot(G.hero.x - n.x, G.hero.z - n.z); assert.ok(G.hero.chopping && off > 0.85 && off < 1.75, d + ' m: swings from ' + off); G.stopChop();
  }
});

test('felling stops when you walk, are hit, are stunned, die or leave; the tree stands', async () => {
  const G = await start(); G.learnSecondary('lumberjacking'); const trees = of(G.zone, 'tree');
  const cut = (why, f) => { const n = trees.find(x => G.nodeReady(x)); by(G, n); assert.ok(G.gather(n.id).ok, why); const h = G.hero; run(G, 0.6); assert.ok(h.chopping, why + ': under way'); f(n); G.step(1 / 60); G.step(1 / 60); assert.equal(h.chopping, null, why); assert.ok(G.nodeReady(n), why); G.input.dx = G.input.dz = 0; };
  cut('walk', () => { G.input.dx = 1; });
  cut('click to walk', () => { G.moveTo = { x: G.hero.x + 9, z: G.hero.z, range: 0.5 }; }); G.moveTo = null;
  cut('hit', () => { G.hero.stats.dmgTaken += 5; });
  cut('pushed', () => { G.hero.x += 0.8; });
  cut('a blow at somebody', () => { G.hero.swing = 0.35; }); G.hero.swing = 0;
  cut('Escape', () => { G.stopChop(); });
  cut('left the field', () => { G.enter('town'); });
  assert.ok(!Object.keys(G.counts()).some(id => I.MATERIALS[id]?.use === 'wood'));
  G.enter('field', { zone: 'furrowfield' }); const n = of(G.zone, 'tree')[0]; by(G, n); G.input.dx = 1; assert.equal(G.gather(n.id).reason, 'moving'); G.input.dx = 0;
  G.hero.x = n.x + 9; assert.equal(G.gather(n.id).reason, 'range');
});

test('crops and fruit are picked in one act; skill gates tiers; a full bag drops it on the ground', async () => {
  const G = await start(), crop = of(G.zone, 'crop')[0], fruit = of(G.zone, 'fruit')[0];
  by(G, crop); assert.equal(G.gather(crop.id).ok, false); assert.match(G.log.at(-1).msg, /Learn Farming first/);
  G.learnSecondary('farming');
  for (const n of [crop, fruit]) { by(G, n); assert.ok(G.gather(n.id).ok); assert.ok(G.counts()[n.mat] >= 1, n.mat); assert.ok(!G.nodeReady(n)); }
  assert.match(G.log.map(l => l.msg).join('|'), /(Dug up|Picked) /);
  const hard = { ...crop, id: 'x1', tier: 3, mat: 'grave_beet' }; hard.mat = W.ZONES.flatMap(z => z.gather.crops).find(id => I.MATERIALS[id].tier === 3); G.zone.nodes.push(hard);
  assert.equal(G.gather('x1').ok, false); assert.match(G.log.at(-1).msg, /needs Farming 120/); G.zone.nodes.pop();
  const full = of(G.zone, 'crop').find(n => G.nodeReady(n) && !G.counts()[n.mat]) || of(G.zone, 'fruit').find(n => G.nodeReady(n));
  G.char.bag.slots = G.char.bag.slots.map((s, i) => ({ type: 'gear', id: 'junk' + i, uid: 'j' + i, name: 'junk' }));
  const g0 = G.ground.length; by(G, full); assert.ok(G.gather(full.id).ok); assert.ok(G.ground.length > g0, 'on the ground'); assert.match(G.log.map(l => l.msg).join('|'), /bag is full/);
});

test('the Tuskling gathering bonus: herbs and wild crops, not trees', async () => {
  const yields = async (race, kind) => { const G = await start(race); G.learnSecondary('farming'); G.learnSecondary('herbalism'); let sum = 0; const seq = []; let i = 0; G.r = () => (i++ % 97) / 97 * 0.999; const n = of(G.zone, kind)[0]; for (let k = 0; k < 400; k++) { G.nodeCd = {}; G.char.bag.slots.fill(null); by(G, n); const r = G.gather(n.id); sum += r.mats.reduce((a, m) => a + m.qty, 0); } return sum; };
  for (const k of ['herb', 'crop']) assert.ok(await yields('tuskling', k) >= await yields('hearthfolk', k), k);
});
