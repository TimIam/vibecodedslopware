// Livestock (js/livestock.js): the lead, the walk home, the pasture. The farm is the real one: G.farmCall (js/farm-play.js)
// against the offline world (js/net.js), with a clock that is moved by hand.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/livestock.js';
import * as C from '../js/combat.js';
import * as I from '../js/items.js';
import { FARM, yardLayout } from '../js/farming.js';
import { buildZone } from '../js/zone.js';
import { createGame, CITY } from '../js/game.js';
import { rng } from '../js/rng.js';
import * as Net from '../js/online.js';
import { yardPlan } from '../js/yard.js';

const HOUR = 36e5, far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
globalThis.BroadcastChannel = undefined; const SI = globalThis.setInterval; globalThis.setInterval = (...a) => { const t = SI(...a); t.unref?.(); return t; };
const D0 = Date.now; let ahead = 0; Date.now = () => D0() + ahead; after(() => { Date.now = D0; Net.closeChannel(); });
const OPS = ['farmCatch', 'farmHouse', 'farmFeed', 'farmCollect', 'farmRename', 'farmRelease'];
let nth = 0;
async function game(cls = 'butcher') {
  await Net.init(); const G = createGame({ seed: 21 }); await G.start({ name: 'Drover' + String.fromCharCode(97 + nth++), race: 'hearthfolk', cls, ruleset: 'pve' }); G.popup = null; assert.ok(Net.hasServerCharacter());
  const n = Net._net(), id = Net.selfId(), W = n._world(), calls = []; assert.equal(n.mode, 'offline');
  G.farmNet = { ...Net }; for (const op of OPS) G.farmNet[op] = (...a) => { calls.push([op.slice(4).toLowerCase(), ...a]); return Net[op](...a); };
  G.learnSecondary('farming'); G.step(1 / 60);
  const settle = async () => { for (let i = 0; i < 60; i++) await new Promise(r => setImmediate(r)); };
  const skip = async ms => { ahead += ms; await n.heartbeat(id, [0, 0, 0]); };
  const farm = { calls, get animals() { return W.farms[id].animals; }, refuseCatch() { (W.farmCatchAt ||= {})[id] = Date.now(); }, allowCatch() { (W.farmCatchAt ||= {})[id] = 0; }, load: async () => { await settle(); await G.farmLoad(); } };
  await farm.load(); assert.ok(G.farm);
  const give = (id, n = 1) => { const i = G.char.bag.slots.indexOf(null); G.char.bag.slots[i] = I.makeMat(id, n); };
  const run = s => { for (let i = 0; i < s * 60; i++) G.step(1 / 60); };
  const beside = kind => {      // by a herd of that kind, two metres from one of it
    for (const c of buildZone('furrowfield').camps) {
      if (!c.herd || c.members[0].def !== kind) continue;
      G.hero.x = c.members[0].x; G.hero.z = c.members[0].z; G.stream.update([[G.hero.x, G.hero.z]]);
      const e = G.world.ents.find(e => e.alive && e.spawn?.camp === c && [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([a, b]) => G.world.canStand(e.x + a, e.z + b) && (G.hero.x = e.x + a, G.hero.z = e.z + b, true)));
      if (e && !G.world.ents.some(o => o.kind === 'monster' && !o.def.livestock && far(o, e) < 25)) return e;
    }
    assert.fail('no herd');
  };
  const prompt = () => { const n = G.nearest(); return n?.kind === 'stock' ? n : null; };
  return { G, farm, give, run, beside, prompt, settle, skip };
}
// an animal put on the lead by the real call, without the field
const lead = async (g, kind) => { g.farm.allowCatch(); g.give('livestock_lead'); const r = await g.G.farmCall('catch', kind); assert.ok(r.ok, r.reason); g.farm.calls.length = 0; g.run(0.05); };
// and one that lives in the yard already
const house = async (g, kind, name) => { await lead(g, kind); const id = g.G.farm.animals.find(a => a.state === 'led').id, r = await g.G.farmCall('house', id, name); assert.ok(r.ok, r.reason); g.farm.calls.length = 0; return id; };

test('the prompt: Farming, a calm animal in reach, nothing on the lead yet', async () => {
  const g = await game(), { G } = g, e = g.beside('cow'); g.run(0.2);
  assert.match(g.prompt().label, /Livestock Lead would/); G.interact(g.prompt().id); assert.equal(G.herd.catching, null);
  g.give('livestock_lead'); assert.match(g.prompt().label, /Put the lead on/);
  const known = G.char.prof.known; G.char.prof.known = []; assert.equal(g.prompt(), null); G.char.prof.known = known;
  C.dealDamage(G.world, G.hero, e, 1, { school: 'physical', direct: true }); assert.ok(!L.isCalm(G.world, e)); assert.ok(g.prompt()?.ent !== e);
});
test('caught: it leaves the herd without a kill, is on the lead where it stood, and one like it comes back', async () => {
  const g = await game(), { G } = g, e = g.beside('cow'); g.give('livestock_lead'); G.r = () => 0.99; g.run(0.3);
  const xp = G.char.xp, kills = G.char.kills, it = g.prompt(), c = it.ent, at = [c.x, c.z]; G.interact(it.id); assert.ok(G.herd.catching);
  assert.equal(g.farm.calls.length, 0); g.run(1.4); await g.settle(); assert.deepEqual(g.farm.calls, [['catch', 'cow']]);
  g.run(0.05); assert.ok(G.herd.led); assert.ok(Math.hypot(G.herd.led.x - at[0], G.herd.led.z - at[1]) < 0.5, 'where it stood: ' + [G.herd.led.x, G.herd.led.z, ...at, G.hero.x, G.hero.z]);
  assert.ok(!G.world.ents.includes(c)); assert.equal(G.char.xp, xp); assert.equal(G.char.kills, kills); assert.equal(G.corpses.length, 0);
  assert.ok(!G.char.bag.slots.some(s => s?.id === 'livestock_lead')); assert.ok(G.log.some(l => /on the lead and walks behind you/.test(l.msg))); assert.equal(G.log.filter(l => /lead/i.test(l.msg) && l.kind === 'warn').length, 0); assert.equal(g.prompt(), null, 'one at a time');
  assert.ok(!G.world.ents.some(o => o.id === G.herd.led.id), 'no fighter, no target');
  G.hero.x += 40; G.herd.led = null; g.run(1); const back = () => G.world.ents.some(o => o.alive && o.spawn?.m === c.spawn.m); assert.ok(!back()); g.run(50); G.hero.x -= 20; g.run(2); assert.ok(back(), 'back after a while');
});
test('a refusal leaves the animal where it was; stepping away or a fight breaks it off', async () => {
  const g = await game(), { G } = g; g.beside('cow'); g.give('livestock_lead', 2); G.r = () => 0.99; g.run(0.3); g.farm.refuseCatch(); let warned = 0; const len = () => G.log.filter(l => /wary of you/.test(l.msg)).length;
  let it = g.prompt(); G.interact(it.id); g.run(1.5); await g.settle(); warned = len(); assert.equal(warned, 1, 'said why, once'); assert.ok(it.ent.alive && G.world.ents.includes(it.ent)); g.run(0.1); assert.equal(G.herd.led, null); assert.equal(G.herd.catching, null);
  g.farm.allowCatch(); g.run(1); it = g.prompt(); G.interact(it.id); g.run(0.5); G.hero.x += 0.6; g.run(1.5); await g.settle(); assert.equal(g.farm.calls.length, 1); assert.equal(G.herd.catching, null);
  it = g.prompt(); if (it) { G.interact(it.id); g.run(0.3); C.dealDamage(G.world, G.hero, it.ent, 1, { school: 'physical', direct: true }); g.run(2); await g.settle(); assert.equal(g.farm.calls.length, 1); }
});
test('a sheep may shy once, never twice; going slowly or hay in the bag makes it rarer', async () => {
  assert.ok(L.shyChance('sheep', { pace: 6 }) > L.shyChance('sheep', { pace: 0 })); assert.ok(L.shyChance('sheep', { pace: 6, hay: true }) < L.shyChance('sheep', { pace: 6 }));
  assert.equal(L.shyChance('sheep', { pace: 0, hay: true }), 0); assert.equal(L.shyChance('cow', { pace: 6, shied: true }), 0); assert.ok(L.shyChance('sheep', { pace: 6 }) < 0.5);
  const g = await game(), { G } = g; g.beside('sheep'); g.give('livestock_lead'); G.r = () => 0; G.herd.pace = 6; const it = g.prompt(), e = it.ent; G.interact(it.id); g.run(1.9);
  assert.equal(g.farm.calls.length, 0); assert.ok(e.shied); const d = far(e, G.hero); assert.ok(d > 3 && d < 9, 'a few steps: ' + d); g.run(1); assert.ok(L.isCalm(G.world, e));
  G.hero.x = e.x + 1.5; G.hero.z = e.z; g.run(0.1); const again = G.interactables().find(o => o.ent === e); assert.ok(again); G.interact(again.id); g.run(1.5); await g.settle(); assert.equal(g.farm.calls.length, 1);
});

// Walk a hero round on a map; the animal must stay out of the walls, go nose first, and keep up.
function walkTest(kind, free, path, { speed = 6, grass = true } = {}) {
  const f = L.createFollower(kind, kind + '1'), h = { x: path[0][0], z: path[0][1], face: Math.atan2(path[1][0] - path[0][0], path[1][1] - path[0][1]), moving: false }, env = { free, grass, jump: 14 };
  L.placeBeside(f, h, env); let side = 0, n = 0, worst = 0, off = 0, fast = 0;
  const step = () => {
    const x = f.x, z = f.z; L.stepFollower(f, 1 / 60, h, env); const d = Math.hypot(f.x - x, f.z - z); n++; assert.ok(free(f.x, f.z), `in a wall at ${f.x.toFixed(2)}, ${f.z.toFixed(2)}`);
    if (d > 0.004) { const k = Math.abs(Math.sin(Math.atan2(f.x - x, f.z - z) - f.face)); if (k > 0.05 || Math.cos(Math.atan2(f.x - x, f.z - z) - f.face) < 0) side++; } fast = Math.max(fast, d * 60);
    worst = Math.max(worst, Math.hypot(f.x - h.x, f.z - h.z)); if (!L.fits(free, kind, f.x, f.z, f.face)) off++;
  };
  for (let i = 1; i < path.length; i++) { const [tx, tz] = path[i]; h.moving = true; for (;;) { const d = Math.hypot(tx - h.x, tz - h.z); if (d < 0.01) break; const s = Math.min(d, speed / 60); h.face = Math.atan2(tx - h.x, tz - h.z); h.x += (tx - h.x) / d * s; h.z += (tz - h.z) / d * s; step(); } }
  h.moving = false; for (let i = 0; i < 60 * 12; i++) step();
  return { f, h, side, n, worst, off, fast };
}
test('it walks behind you: through a doorway, round corners, keeping up, never sideways', () => {
  // two rooms and a doorway 1.8 m wide (free already keeps 0.4 off the walls: 1.0 m of it can be stood in), then a corridor
  const free = (x, z) => (x > -8 && x < 8 && z > -8 && z < 0) || (Math.abs(x) < 0.5 && z >= 0 && z <= 1.2) || (x > -8 && x < 20 && z > 1.2 && z < 3.4) || (x > 18 && x < 20 && z > 1.2 && z < 20);
  for (const kind of ['cow', 'sheep']) for (const speed of [2, 6, 9.2]) {
    const r = walkTest(kind, free, [[0, -7], [0, 2.3], [19, 2.3], [19, 18], [19, 2.6], [0, 2.3], [0, -6], [6, -6]], { speed });
    assert.ok(r.side / r.n < 0.003, `${kind} at ${speed}: ${r.side} of ${r.n} steps sideways`); assert.ok(r.worst < (speed > 8 ? 13 : 9), `${kind} at ${speed}: ${r.worst.toFixed(1)} m behind`);
    const d = Math.hypot(r.f.x - r.h.x, r.f.z - r.h.z); assert.ok(d > 0.9 && d < 4, `${kind} stands ${d.toFixed(1)} m off`); assert.ok(L.fits(free, kind, r.f.x, r.f.z, r.f.face), kind + ' does not end with its head in the wall'); assert.ok(r.off / r.n < 0.12, `${kind} at ${speed}: ${(100 * r.off / r.n).toFixed(1)}% brushing a corner`);
  }
});
test('it grazes on grass when you stop, not on stone, and moves off you when you stand in it', () => {
  const open = () => true; let r = walkTest('cow', open, [[0, 0], [0, 12]]); let g = 0; const env = { free: open, grass: true, jump: 14 }; for (let i = 0; i < 1800; i++) { L.stepFollower(r.f, 1 / 60, r.h, env); if (r.f.graze) g++; } assert.ok(g > 600 && g < 1750, 'grazed ' + g); assert.equal(r.f.v, 0);
  r = walkTest('sheep', open, [[0, 0], [0, 12]], { grass: false }); assert.equal(r.f.graze, false);
  r.h.x = r.f.x; r.h.z = r.f.z; for (let i = 0; i < 400; i++) L.stepFollower(r.f, 1 / 60, r.h, env); assert.ok(Math.hypot(r.f.x - r.h.x, r.f.z - r.h.z) > 1);
});
test('through every door: fields, towns, shops, the studio; it waits outside a dungeon and a duel; the Cart Golem comes too', async () => {
  const g = await game('wrangler'), { G } = g; await lead(g, 'cow'); assert.ok(G.herd.led);
  const cart = () => { const w = G.world; if (!G.pet()) { G.hero.resource = G.hero.maxResource; G.hero.res.cur = G.hero.res.max; C.summon(w, G.hero, 'cart_golem', true); } return G.pet(); };
  const here = why => { g.run(0.1); assert.ok(G.herd.led, why); assert.equal(G.herd.led.id, G.farm.animals[0].id); assert.ok(far(G.herd.led, G.hero) < 4, `${why}: ${far(G.herd.led, G.hero).toFixed(1)} m`); assert.ok(G.world.canStand(G.herd.led.x, G.herd.led.z), why + ': stands free'); };
  G.enter('field', { zone: 'furrowfield' }); here('the field'); G.enter('field', { zone: 'millbrook_downs' }); here('the next field'); G.enter('town', { from: 'field' }); here('town'); if (G.store) { G.enter('shop'); here('the shop'); }
  G.home ||= { id: 'x', city: 'brindlemarket' }; G.enter('loft'); here('the studio'); G.enter('town'); here('town again');
  G.enter('dungeon', { dungeon: 'dun_root_cellar' }); g.run(0.1); assert.equal(G.herd.led, null); assert.ok(G.herd.away); G.leaveDungeon(); here('out of the dungeon');
  G.enter('duel'); g.run(0.1); assert.equal(G.herd.led, null); G.enter('town', { from: 'duel' }); here('after the duel');
  let p = null; try { p = cart(); } catch { } if (p) { G.enter('field', { zone: 'furrowfield' }); here('with the cart'); assert.ok(G.pet(), 'the pet is still there'); }
  G.farm = null; g.run(0.1); assert.equal(G.herd.led, null); await g.farm.load(); here('after a login');
});
test('in town it follows a walk through the streets without entering a wall; if you die it is still yours', async () => {
  const g = await game(), { G } = g; await lead(g, 'sheep'); G.enter('town', { from: 'field' }); g.run(0.2);
  const s = CITY.spawn; let bad = 0; for (const [x, z] of [[s[0] + 14, s[1]], [s[0], s[1] - 16], [s[0] - 14, s[1] + 4], [CITY.arrival[0], CITY.arrival[1]]]) { G.moveTo = { x, z }; for (let i = 0; i < 60 * 8; i++) { G.step(1 / 60); if (!G.world.canStand(G.herd.led.x, G.herd.led.z)) bad++; } }
  assert.equal(bad, 0); assert.ok(far(G.herd.led, G.hero) < 5);
  G.enter('field', { zone: 'furrowfield' }); g.run(0.1); G.hero.hp = 0; G.hero.alive = false; g.run(1); assert.ok(!G.hero.alive); assert.ok(G.herd.led); assert.ok(G.herd.ledOne());
});
test('others: the animal of another player runs behind them', async () => {
  const g = await game(), { G } = g; let O = []; Object.defineProperty(G, 'others', { get: () => O, set() {}, configurable: true }); G.enter('field', { zone: 'furrowfield' }); const o = { id: 'p1', real: true, zone: 'furrowfield', x: G.hero.x + 5, z: G.hero.z, face: 0, led: 'sheep' };
  O = [o]; g.run(0.1); assert.equal(G.herd.peers.size, 1); for (let i = 0; i < 60; i++) { o.z += 0.1; O = [o]; g.run(1 / 60); } O = [o]; g.run(0.02); assert.ok(far(G.herd.peers.get('p1'), o) < 6); O = []; g.run(0.1); assert.equal(G.herd.peers.size, 0);
});

test('the gap between two bodies, and between a body and a post, whichever way they lie', () => {
  const r = rng(5), v = () => r() * 4 - 2; for (let i = 0; i < 400; i++) {
    const s = [v(), v(), v(), v()], t = i % 2 ? [v(), v(), v(), v()] : [v(), v()]; if (t.length === 2) t.push(t[0], t[1]); let best = 9;
    for (let a = 0; a <= 60; a++) for (let b = 0; b <= 60; b++) best = Math.min(best, Math.hypot(s[0] + (s[2] - s[0]) * a / 60 - t[0] - (t[2] - t[0]) * b / 60, s[1] + (s[3] - s[1]) * a / 60 - t[1] - (t[3] - t[1]) * b / 60));
    assert.ok(Math.abs(L.capGap(...s, ...t) - best) < 0.07, `${s} | ${t}: ${L.capGap(...s, ...t)} for ${best}`);
  }
});
test('the shelter in the pasture: its posts are walked round', () => {
  const lay = yardLayout([20, 18]), P = lay.pasture, posts = [{ x: P.x - 1, z: P.z, r: 0.1 }, { x: P.x + 1.4, z: P.z - 0.4, r: 0.1 }], pen = L.createPen(lay, rng(9), posts); pen.sync(herdOf(3));
  for (let i = 0; i < 12000; i++) { pen.step(0.05, {}); for (const a of pen.agents) for (const p of posts) assert.ok(L.capGap(a.x + Math.sin(a.face) * (L.BODY[a.kind].nose - L.BODY[a.kind].r), a.z + Math.cos(a.face) * (L.BODY[a.kind].nose - L.BODY[a.kind].r), a.x - Math.sin(a.face) * (L.BODY[a.kind].tail - L.BODY[a.kind].r), a.z - Math.cos(a.face) * (L.BODY[a.kind].tail - L.BODY[a.kind].r), p.x, p.z, p.x, p.z) > L.BODY[a.kind].r + 0.09); }
});
const herdOf = n => Array.from({ length: n }, (_, i) => ({ id: 'a' + i, kind: i % 3 ? 'sheep' : 'cow', name: 'N' + i, state: 'yard', slot: i, fed_until: 9e15, ready_at: 8e15 }));
function check(pen, why) {
  const P = pen.layout.pasture, A = pen.agents;
  for (const a of A) { if (!a.entering) for (const [o, s] of [['nose', 1], ['tail', -1]]) { const x = a.x + Math.sin(a.face) * L.BODY[a.kind][o] * s, z = a.z + Math.cos(a.face) * L.BODY[a.kind][o] * s; assert.ok(Math.abs(x - P.x) < P.hw && Math.abs(z - P.z) < P.hd, `${why}: ${a.id}'s ${o} is through the fence`); } for (const b of A) if (a.id < b.id && !a.entering && !b.entering) assert.ok(L.bodyGap(a, b) > 0, `${why}: ${a.id} and ${b.id} overlap by ${L.bodyGap(a, b).toFixed(2)}`); }
}
test('the pasture: thirteen animals for twenty minutes, never through each other or the fence, all of them busy', () => {
  for (const [grid, n, kinds] of [[[48, 34], 13], [[48, 34], 13, 'cow'], [[20, 18], 3], [[12, 12], 2, 'cow'], [[8, 8], 1, 'cow']]) {
    const lay = yardLayout(grid); assert.equal(lay.cap.animals, n); const pen = L.createPen(lay, rng(7)), list = herdOf(n).map(a => kinds ? { ...a, kind: kinds } : a), seen = new Map(list.map(a => [a.id, { far: 0, graze: 0, drink: 0, sleep: 0 }]));
    pen.sync(list); assert.equal(pen.agents.length, n); const from = new Map(pen.agents.map(a => [a.id, [a.x, a.z]]));
    for (let i = 0; i < 20 * 60 * 20; i++) {
      const night = i > 20 * 60 * 14 ? 1 : 0; pen.step(1 / 20, { now: 1e12, night }); if (i % 5 === 0) check(pen, `${n} on ${grid}`);
      for (const a of pen.agents) { const s = seen.get(a.id); s.far = Math.max(s.far, Math.hypot(a.x - from.get(a.id)[0], a.z - from.get(a.id)[1])); if (a.graze) s.graze++; if (a.drink > 0.9) s.drink++; if (a.down > 0.9) s.sleep++; }
    }
    for (const [id, s] of seen) { assert.ok(s.far > 1.5, `${id} hardly moved on ${grid}: ${s.far.toFixed(1)}`); assert.ok(s.graze > 200 && s.sleep > 1500, `${id} on ${grid} ${JSON.stringify(s)}`); } assert.ok([...seen.values()].some(s => s.drink > 0), 'somebody drank on ' + grid);
  }
});
test('through the gate, over to somebody with feed, and out of the way of somebody without', () => {
  const lay = yardLayout([20, 18]), pen = L.createPen(lay, rng(3)), [gx, gz] = lay.gate, list = herdOf(3); pen.sync(list.slice(0, 2)); for (let i = 0; i < 400; i++) pen.step(0.05, {});
  pen.sync(list, { a2: { x: gx - 3, z: gz, face: Math.PI / 2 } }); const a = pen.agents.find(o => o.id === 'a2'); assert.ok(a.entering); let t = 0; while (a.entering && t++ < 400) pen.step(0.05, {}); assert.ok(t < 300, 'in after ' + t / 20 + ' s'); check(pen, 'let in'); assert.ok(a.x > gx);
  const P = lay.pasture, hero = { x: P.x - P.hw - 0.7, z: P.z }; const near = () => pen.agents.filter(o => far(o, hero) < 3.6).length; for (let i = 0; i < 160; i++) { pen.step(0.05, { hero, feed: true }); check(pen, 'coming'); } assert.ok(pen.agents.some(o => o.state === 'come')); assert.ok(near() >= 1, 'one at the fence');
  for (let i = 0; i < 400; i++) pen.step(0.05, { hero, feed: false }); assert.ok(!pen.agents.some(o => o.state === 'come'));
  for (let seed = 1; seed <= 30; seed++) {      // stood in by you, it moves off, wherever it was
    const p = L.createPen(lay, rng(seed)); p.sync(list); for (let i = 0; i < 600; i++) p.step(0.05, {}); const b = p.agents[seed % 3], me = { x: b.x, z: b.z };
    let run = 0; for (let i = 0; i < 600; i++) { p.step(0.05, { hero: me }); if (i % 5 === 0) check(p, 'giving way ' + seed); run = far(b, me) < 0.45 ? run + 1 : 0; assert.ok(run < 160, `pen ${seed}: the ${b.kind} stands on you`); }
  }
});

// the yard itself: its plan from js/yard.js, entered as the game does
const inYard = g => { const { G } = g; if (G.mode !== 'yard') G.enter('yard'); assert.equal(G.mode, 'yard'); g.run(0.1); assert.deepEqual(G.yard.grid, G.farm.yard.grid); return G.yard.layout; };
test('housing: a name in the box or a default one, in through the gate; a full pasture says so', async () => {
  const g = await game(), { G } = g; await lead(g, 'cow'); const lay = inYard(g); assert.ok(G.herd.led); assert.equal(lay.cap.animals, 1, 'the studio has room for one'); [G.hero.x, G.hero.z] = [lay.gate[0] - 1.2, lay.gate[1]]; g.run(0.5);
  assert.equal(g.prompt()?.what, 'house'); assert.equal(g.prompt().label, 'Let the cow into the pasture'); let asked; G.herd.ask = a => { asked = a; return Promise.resolve('  Sir <b>Loïn</b>, of the Whole Long Name '); }; G.interact('stock:gate'); await g.settle();
  assert.ok(L.NAMES.cow.includes(asked.name), 'a fun name is offered: ' + asked.name); const a = G.farm.animals[0]; assert.equal(a.state, 'yard'); assert.ok(a.name.startsWith('Sir bLoinb of') && a.name.length <= FARM.nameMax, a.name); g.run(0.1); assert.equal(G.herd.led, null); assert.equal(G.herd.pen.agents.length, 1); g.run(12); assert.ok(!G.herd.pen.agents[0].entering);
  await lead(g, 'sheep'); g.run(0.1); const gate = G.interactables().find(o => o.id === 'stock:gate'); assert.equal(gate.what, 'full'); G.herd.use(gate); assert.ok(G.log.some(l => /pasture is full/.test(l.msg)));
  assert.equal((await G.herd.release(G.farm.animals.find(a => a.state === 'led').id)).ok, true); g.run(0.1); assert.equal(G.herd.led, null);
});
test('every name it can offer is one the server takes', async () => {
  for (const k of ['cow', 'sheep']) for (const n of L.NAMES[k]) { assert.ok(n.length <= FARM.nameMax, n); assert.equal(L.cleanName(n), n); assert.match(n, /^[A-Za-z0-9 '.!-]+$/); }
  assert.equal(L.defaultName({ id: 7, kind: 'sheep' }), L.defaultName({ id: 7, kind: 'sheep' })); assert.notEqual(L.defaultName({ id: 7, kind: 'sheep' }, [L.defaultName({ id: 7, kind: 'sheep' })]), L.defaultName({ id: 7, kind: 'sheep' }));
  const g = await game(), id = await house(g, 'cow', 'Clover'); for (const n of L.NAMES.cow) { await g.skip(2000); const r = await g.G.herd.rename(id, n); assert.ok(r.ok, n + ': ' + r.reason); assert.equal(g.G.farm.animals[0].name, n); } assert.equal((await g.G.herd.rename(id, '!!<>')).ok, true); assert.equal((await g.G.herd.rename(id, '<>')).ok, false);
});
test('hungry, ready, content: by the clock, with the prompt and the work that go with each', async () => {
  const g = await game(), { G } = g, cow = await house(g, 'cow', 'Clover'); inYard(g); g.run(0.2);
  const me = () => { g.run(0.05); const p = G.herd.pen.agents[0], c = Math.cos(p.face), s = Math.sin(p.face), k = [1, -1].find(k => G.world.canStand(p.x + c * k, p.z - s * k)) || 1; [G.hero.x, G.hero.z] = [p.x + c * k, p.z - s * k]; return G.interactables().find(o => o.animal === cow); }, mood = () => L.moodOf(G.farm.animals[0], G.farmNow()), has = id => G.char.bag.slots.reduce((n, s) => n + (s?.id === id ? s.qty || 1 : 0), 0);
  assert.equal(mood().key, 'content'); assert.match(mood().text, /milk in 4 h/); assert.equal(me().what, 'card'); let carded = 0; G.herd.card = () => carded++; G.interact(me().id); assert.equal(carded, 1);
  await g.skip(4 * HOUR); assert.equal(mood().key, 'ready'); assert.match(me().label, /Milk Clover/); G.interact(me().id); assert.ok(G.herd.work); G.hero.x += 1; g.run(0.1); assert.equal(G.herd.work, null, 'walking off stops it');
  G.interact(me().id); g.run(2); await g.settle(); assert.deepEqual(g.farm.calls.at(-1), ['collect', cow]); assert.equal(mood().key, 'content'); const milk = has('farm_milk'); assert.ok(milk >= 1 && milk <= 2, 'milk in the bag: ' + milk); assert.ok(G.log.some(l => /^\d Fresh Milk|^\d .*Milk/.test(l.msg)), 'and a line about it'); assert.ok(G.fx.some(f => f.type === 'stock' && f.phase === 'milk'));
  await g.skip(30 * HOUR); assert.equal(mood().key, 'ready', 'what it made before it went hungry is kept'); G.interact(me().id); g.run(2); await g.settle(); assert.equal(mood().key, 'hungry'); assert.equal(me().what, 'card'); assert.equal(G.herd.begin(cow, 'feed'), false);
  g.give('hay_bale'); assert.equal(me().what, 'feed'); G.interact(me().id); g.run(1.2); await g.settle(); assert.deepEqual(g.farm.calls.at(-1), ['feed', cow, 'hay_bale']); assert.equal(has('hay_bale'), 0); assert.equal(mood().key, 'content'); assert.ok(G.log.some(l => /Clover eats/.test(l.msg)));
  G.char.bag.slots.forEach((s, i, b) => { b[i] ||= I.makeMat('iron_rebar', 20); }); await g.skip(5 * HOUR); const before = has('farm_milk'); G.interact(me().id); g.run(2); await g.settle(); assert.ok(has('farm_milk') >= before);
  await G.herd.release(cow); assert.equal(G.farm.animals.length, 0); g.run(0.1); assert.equal(G.herd.pen.agents.length, 0);
});
test('shearing: the wool comes in, the sheep looks shorn until it is back', async () => {
  const g = await game(), { G } = g, id = await house(g, 'sheep', 'Lint'); inYard(g); g.run(0.2); assert.equal(typeof id, 'number'); assert.equal(G.herd.isShorn(G.farm.animals[0]), false);
  await g.skip(6 * HOUR); assert.ok(G.herd.begin(id, 'collect')); g.run(2); await g.settle(); assert.ok(G.char.bag.slots.some(s => s?.id === 'farm_wool')); assert.ok(G.herd.isShorn(G.farm.animals[0]));
  await g.skip(6 * HOUR); g.run(0.1); assert.equal(G.herd.isShorn(G.farm.animals[0]), false);
});
test('a smaller yard: the one without room rests and is not in the pasture', async () => {
  const g = await game(), { G } = g; await house(g, 'cow', 'Colby'); g.farm.animals.push({ ...g.farm.animals[0], id: 99999, name: 'Pat', slot: 1 }); inYard(g); await g.farm.load(); g.run(0.1);
  const pat = G.farm.animals.find(a => a.name === 'Pat'); assert.ok(pat.resting); assert.equal(L.moodOf(pat, G.farmNow()).key, 'resting'); assert.equal(G.herd.pen.agents.length, 1);
});
