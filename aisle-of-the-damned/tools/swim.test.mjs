// Rivers and lakes you can swim in (docs/SWIMMING.md, js/swim.js): who gets wet, who goes round, what lives in there.
//   node --test tools/swim.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import * as F from '../js/fight.js';
import * as W from '../js/world.js';
import { buildZone } from '../js/zone.js';
import { buildZone as buildAgain } from '../js/zone.js?without-fish';      // the same rules with a cache of their own
import { deckDistance, bridgeEnds } from '../js/water.js';
import { outdoorSurface } from '../js/nav.js';
import { createSwim, waterKind, WADE, SWIM, FISH_DEPTH, SWIM_PACE } from '../js/swim.js';

const DT = 1 / 20, hyp = Math.hypot;
// ---- an example of what lives in the water, for every zone; whatever js/world.js has of its own stands aside
const PIKE = { ...W.MONSTERS.find(m => m.id === 'lantern_eel'), id: 'test_pike', name: 'Test Pike', water: 'fish', alsoIn: Object.keys(W.ZONE), levels: [1, 60] };
const real = W.MONSTERS.filter(m => m.water === 'fish');
for (const m of real) W.MONSTERS.splice(W.MONSTERS.indexOf(m), 1);
const before = new Map(Object.keys(W.ZONE).map(id => [id, buildAgain(id)]));
W.MONSTERS.push(PIKE); W.MONSTER[PIKE.id] = PIKE;
const zones = W.ZONES.map(z => buildZone(z.id)), wet = zones.filter(z => z.water);      // the thirty zones: the siege zones' lava kills (tools/siege-zones.test.mjs has their bridges)

const G = createGame({ seed: 11 });
await G.start({ name: 'Swimmer', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); G.popup = null;
function enter(zone, x, z) {
  G.enter('field', { zone });
  for (const e of G.world.ents) if (e !== G.hero && e.kind === 'monster') e.alive = false;      // the test's own only
  if (G.stream) G.stream.update = () => {}; G.respawns = [];
  put(x, z); G.hero.maxHp = G.hero.hp = 1e7;
  return G.zone;
}
function put(x, z) { const h = G.hero; h.x = x; h.z = z; h.wet = 0; h.swimming = false; h.deck = h.under = null; h.moving = false; G.moveTo = null; }
const spawn = (def, x, z) => { const e = F.makeMonster(G.world, def, { x, z, level: 5 }); e.maxHp = e.hp = 1e7; return e; };
const free = z => outdoorSurface(z.blockers, z.half, z.half, { radius: 0.4, boxes: z.boxes, portals: z.water.bridges.map(bridgeEnds) });
const open = z => outdoorSurface(z.blockers.filter(b => !b.low), z.half, z.half, { radius: 0.4, boxes: z.boxes.filter(b => !b.low) });
// places to swim straight across a river, `far` metres or more from a bridge: { a, b: the banks, m: the middle }
function crossings(z, far = 45, most = 3) {
  const out = [], s = free(z), o = open(z);
  for (const rv of z.water.rivers) for (let i = 6; i < rv.pts.length - 6 && out.length < most; i++) {
    const [x, zz, hw] = rv.pts[i], [px, pz] = rv.pts[i - 1], l = hyp(x - px, zz - pz) || 1, d = hw + 3, ux = -(zz - pz) / l * d, uz = (x - px) / l * d;
    const a = [x + ux, zz + uz], b = [x - ux, zz - uz];
    if (Math.max(Math.abs(x), Math.abs(zz)) > z.half - 40 || z.water.depth(x, zz) < 2 || z.water.bridges.some(q => hyp(q.x - x, q.z - zz) < far) || out.some(q => hyp(q.m[0] - x, q.m[1] - zz) < 60)) continue;
    if (s(...a) && s(...b) && o.clearLine(...a, ...b) && !s.clearLine(...a, ...b)) out.push({ a, b, m: [x, zz] });
  }
  return out;
}
const steps = (secs, each) => { for (let t = 0; t < secs; t += DT) { G.step(DT); if (each?.(t) === false) return t; } return secs; };
const FURROW = buildZone('furrowfield'), spots = crossings(FURROW);

test('the test has a river to swim', () => assert.ok(spots.length >= 2 && wet.length >= 27));

test('every zone is built as it always was, apart from what lives in the water', () => {
  let n = 0;
  const wild = q => /^(tree|crop|fruit)$/.test(q.kind);      // wild plants keep their distance from what lives in the water, so they may stand elsewhere
  for (const z of zones) {
    const strip = ({ camps, rares, nodes, sown, ...rest }) => JSON.stringify([rest, nodes.filter(q => !wild(q)), camps.filter(c => !c.water), rares.filter(r => !r.water)]);
    assert.equal(strip(z), strip(before.get(z.id)), z.id);
    assert.ok(before.get(z.id).camps.every(c => !c.water));
    n += z.camps.filter(c => c.water).length;
  }
  assert.ok(n > 200, n + ' water camps');
});

test('water camps: in the deep of rivers and lakes, spread out, off the bridges, off the map', () => {
  for (const z of wet) {
    const w = z.water, camps = z.camps.filter(c => c.water);
    if (!w.rivers.length && !w.lakes.length) continue;
    assert.ok(camps.length >= 2, `${z.id}: ${camps.length} water camps`);
    assert.equal(new Set(z.camps.map(c => c.id)).size, z.camps.length, z.id + ': camp ids');
    for (const c of camps) {
      assert.ok(c.fill, 'never a mark on the map');
      for (const m of c.members) { assert.equal(W.MONSTER[m.def].water, 'fish'); assert.ok(w.depth(m.x, m.z) >= FISH_DEPTH, `${z.id}: a fish in ${w.depth(m.x, m.z)} m`); assert.ok(!w.bridges.some(b => deckDistance(b, m.x, m.z) < 4), z.id + ': under a bridge'); }
      assert.ok(!camps.some(o => o !== c && hyp(o.x - c.x, o.z - c.z) < 16), z.id + ': on top of each other');
    }
    for (const c of z.camps) if (!c.water) for (const m of c.members) assert.notEqual(W.MONSTER[m.def]?.water, 'fish', z.id + ': a fish on land');
  }
});

test('wading and swimming: the depths, and no flicker between them', () => {
  let d = 0; const zone = { water: { depth: () => d, bridges: [], rivers: [], lakes: [] } }, s = createSwim(zone, () => true, () => true), e = { x: 0, z: 0 };
  const at = (depth, kind) => { d = depth; s.touch(e, kind); return e; };
  assert.equal(at(-3).wet, 0); assert.equal(e.swimming, false); assert.equal(e.waterPace, 1);
  assert.equal(at(0.2).waterPace, 1); assert.equal(at(WADE).waterPace, 0.85); assert.equal(e.swimming, false);
  assert.equal(at(SWIM + 0.01).swimming, true); assert.equal(e.waterPace, SWIM_PACE); assert.equal(e.wet, SWIM + 0.01);
  let turns = 0, was = e.swimming;
  for (let i = 0; i < 400; i++) { at(SWIM + Math.sin(i) * 0.12); if (e.swimming !== was) { turns++; was = e.swimming; } }
  assert.equal(turns, 0, 'bobbing at the edge');
  assert.equal(at(0.7).swimming, false); assert.equal(at(0.95).swimming, false);
  assert.equal(at(5, 'fly').swimming, false); assert.equal(e.wet, 0);
  assert.equal(at(5, 'avoid').swimming, false);
  assert.equal(createSwim({ water: null }, null, null), null);
});

test('every monster has a way with water', () => {
  for (const m of W.MONSTERS) assert.ok(['swim', 'fly', 'avoid', 'fish'].includes(m.water), m.id);
  for (const m of Object.values(W.LIVESTOCK)) assert.equal(m.water, 'swim');
  assert.equal(W.MONSTER.weevil_rat.water, 'swim');
  // as the models were given their clips: straw floats, golems, clockwork, dust and wet cardboard do not
  for (const id of ['sackcloth_scarecrow', 'hollow_scarecrow', 'straw_magistrate', 'caravan_mimic', 'rimefrost_frostling']) assert.equal(W.MONSTER[id].water, 'swim', id);
  for (const id of ['crate_golem', 'rust_mite', 'red_dustling', 'boss_grubb', 'overstock_heap']) assert.equal(W.MONSTER[id].water, 'avoid', id);
  assert.equal(W.MONSTER.bog_wisp.water, 'fly');
  for (const m of W.MONSTERS) if (/wasp|hornet/.test(m.id) || m.model === 'mon_wasp') assert.equal(m.water, 'fly', m.id);
  assert.equal(waterKind({ family: 'construct' }), 'avoid'); assert.equal(waterKind({ water: 'fish', family: 'beast' }), 'fish');
});

test('the hero swims a river, slower than it walks, and walks out on the other side', () => {
  const { a, b, m } = spots[0]; enter('furrowfield', ...a); const h = G.hero, land = F.moveSpeed(G.world, h);
  const l = hyp(b[0] - a[0], b[1] - a[1]); let swam = 0, top = 0;
  for (let t = 0; t < 30 && hyp(h.x - b[0], h.z - b[1]) > 0.5; t += DT) {
    G.input.dx = (b[0] - h.x) / l; G.input.dz = (b[1] - h.z) / l; const n = hyp(G.input.dx, G.input.dz); G.input.dx /= n; G.input.dz /= n;
    const x = h.x, z = h.z, was = h.swimming; G.step(DT); if (was) { swam++; top = Math.max(top, hyp(h.x - x, h.z - z) / DT); }
  }
  G.input.dx = G.input.dz = 0;
  assert.ok(hyp(h.x - b[0], h.z - b[1]) <= 0.6, `stopped at ${h.x},${h.z}`); assert.ok(swam > 20, swam + ' steps swum');
  assert.ok(top <= land * SWIM_PACE + 0.01, `${top} m/s in the water, ${land} on land`);
  G.step(DT); assert.equal(h.wet, 0); assert.equal(h.swimming, false); void m;
});

test('a click over the water: by the bridge when that is not much longer, else swimming', () => {
  const { a, b } = spots[0]; enter('furrowfield', ...a); let swam = false;
  G.moveTo = { x: b[0], z: b[1] }; steps(60, () => { swam ||= G.hero.swimming; return !!G.moveTo; });
  assert.ok(swam && hyp(G.hero.x - b[0], G.hero.z - b[1]) < 1, 'far from a bridge it swims');
  let dry = 0;
  for (const br of FURROW.water.bridges) {
    const p = (t, s) => [br.x + br.ux * t - br.uz * s, br.z + br.uz * t + br.ux * s], from = p(-(br.len / 2 + 4), 5), to = p(br.len / 2 + 4, 5), s = free(FURROW);
    if (!s(...from) || !s(...to) || s.clearLine(...from, ...to)) continue;
    put(...from); let wetHere = 0; G.moveTo = { x: to[0], z: to[1] };
    steps(40, () => { wetHere = Math.max(wetHere, G.hero.wet); return !!G.moveTo; });
    assert.ok(hyp(G.hero.x - to[0], G.hero.z - to[1]) < 1, `over the bridge at ${br.x},${br.z}`); assert.ok(wetHere < SWIM, 'with dry feet'); dry++;
  }
  assert.ok(dry >= 1, dry + ' bridges');
});

test('on the deck and under it', () => {
  let n = 0;
  for (const br of FURROW.water.bridges) {
    const p = (t, s) => [br.x + br.ux * t - br.uz * s, br.z + br.uz * t + br.ux * s], o = open(FURROW);
    enter('furrowfield', ...p(-(br.len / 2 + 2), 0)); const h = G.hero;
    if (!o.clearLine(...p(-(br.len / 2 + 2), 0), ...p(br.len / 2 + 2, 0)) || FURROW.water.depth(br.x, br.z) < 1.3 || !o.clearLine(...p(0, -(br.w / 2 + 3)), ...p(0, br.w / 2 + 3)) || FURROW.water.depth(...p(0, br.w / 2 + 3)) < 1.1 || FURROW.water.depth(...p(0, -(br.w / 2 + 3))) < 1.1) continue;
    let over = false; const walkTo = (to, each) => { for (let t = 0; t < 20 && hyp(h.x - to[0], h.z - to[1]) > 0.4; t += DT) { const l = hyp(to[0] - h.x, to[1] - h.z); G.input.dx = (to[0] - h.x) / l; G.input.dz = (to[1] - h.z) / l; G.step(DT); each?.(); } G.input.dx = G.input.dz = 0; };
    walkTo(p(br.len / 2 + 2, 0), () => { over ||= h.deck === br; assert.equal(h.swimming, false, 'on the boards'); assert.equal(h.wet, 0); });
    assert.ok(over);
    // off the side of the deck? the rail holds
    put(...p(-(br.len / 2 + 2), 0)); walkTo([br.x, br.z]); assert.equal(h.deck, br);
    const side = p(0, br.w / 2 + 4); for (let i = 0; i < 60; i++) { G.input.dx = (side[0] - br.x); G.input.dz = (side[1] - br.z); const l = hyp(G.input.dx, G.input.dz); G.input.dx /= l; G.input.dz /= l; G.step(DT); assert.equal(h.wet, 0, 'through the rail'); } G.input.dx = G.input.dz = 0;
    // swimming up to it goes beneath, and out on the other side
    put(...p(0, -(br.w / 2 + 3))); G.step(DT); assert.ok(h.swimming); let under = false;
    walkTo(p(0, br.w / 2 + 3), () => { under ||= h.under === br; assert.equal(h.deck, null); assert.ok(h.swimming, 'still swimming beneath'); });
    assert.ok(under); n++;
  }
  assert.ok(n >= 1, n + ' bridges');
});

// ---- monsters: the hero on one bank, something angry on the other
const SEEN = process.env.SWIM_LOG ? console.log : () => {};
function chase(def, spot, secs = 25) {
  const { a, b } = spot; enter('furrowfield', ...a);
  const m = spawn(def, ...b), log = { swam: false, wet: 0, evaded: false, near: Infinity, wrong: 0, ranged: !!m.ranged, hurt: 0 }, taken = G.hero.stats.dmgTaken;
  m.autoTarget = G.hero.id; m.lastCombatAt = G.world.t;
  steps(secs, () => {
    if (!m.evading && m.autoTarget == null) { log.evaded = true; return false; }
    log.swam ||= m.swimming; log.wet = Math.max(log.wet, m.wet); log.evaded ||= m.evading; log.near = Math.min(log.near, hyp(m.x - G.hero.x, m.z - G.hero.z));
    if (G.zone.water.depth(m.x, m.z) > 0 && !m.deck) log.wrong++;
    log.hurt = G.hero.stats.dmgTaken - taken;
  });
  SEEN(def.id, def.water, JSON.stringify(log)); return log;
}
const rank = (kind, n) => W.MONSTERS.filter(m => m.water === kind && m.rank === 'normal' && !m.dungeon && m.model !== PIKE.model).filter((m, i, l) => l.findIndex(o => o.model === m.model) === i).slice(0, n);

test('a walker swims after you, a flyer flies, whoever keeps out of the water never gets in', () => {
  for (const def of rank('swim', 5)) { const r = chase(def, spots[0]); assert.ok(r.swam && r.near < 14, `${def.id} did not come: ${JSON.stringify(r)}`); }
  for (const def of rank('fly', 5)) { const r = chase(def, spots[0], 14); assert.equal(r.swam, false, def.id); assert.equal(r.wet, 0, def.id); assert.ok(r.near < 14, `${def.id} did not come`); }
  for (const def of rank('avoid', 5)) for (const s of spots) { const r = chase(def, s); assert.equal(r.swam, false, def.id); assert.equal(r.wrong, 0, `${def.id} in the water`); assert.ok(r.evaded || r.near < 3 || r.ranged && r.hurt > 0, `${def.id} neither came, nor gave up, nor shot across: ${JSON.stringify(r)}`); }
});

test('thrown into the river, a golem gets out again and is never swimming', () => {
  const { a, b, m: mid } = spots[0], def = rank('avoid', 1)[0]; enter('furrowfield', ...a); const g = spawn(def, ...b);
  G.step(DT); g.x = mid[0]; g.z = mid[1]; G.step(DT);
  assert.equal(g.swimming, false); assert.ok(G.zone.water.depth(g.x, g.z) <= 0);
});

test('a fish fights whoever is in the water, and leaves whoever gets out of it', () => {
  const { a, m: mid } = spots[0]; enter('furrowfield', ...mid); const h = G.hero; G.step(DT); assert.ok(h.swimming);
  const f = spawn(PIKE, mid[0], mid[1]); G.step(DT);
  steps(3, () => f.autoTarget == null); assert.equal(f.autoTarget, h.id, 'it comes for a swimmer');
  steps(2); assert.ok(!f.evading);
  put(...a); G.step(DT); const t = steps(3, () => !f.evading); assert.ok(f.evading && t <= 1.3, `evades after ${t} s`);
  steps(6); assert.equal(f.evading, false); assert.equal(f.hp, f.maxHp); assert.equal(f.autoTarget, null, 'and takes no notice of somebody on the bank');
});

test('shot at from the land a fish swims home; shot at from the water it fights', () => {
  const { a, m: mid } = spots[0]; enter('furrowfield', ...a); const h = G.hero, f = spawn(PIKE, ...mid); G.step(DT); G.step(DT);
  const shoot = () => F.C.dealDamage(G.world, h, f, 50, { school: 'physical' });
  shoot(); assert.ok(f.hp < f.maxHp, 'the shot counts');
  let t = 0; for (; t < 3 && !f.evading; t += DT) { G.step(DT); if (Math.round(t / DT) % 12 === 0 && !f.evading) shoot(); }
  assert.ok(f.evading && t <= 1.4, `evades after ${t} s`); assert.ok(G.zone.water.depth(f.x, f.z) >= FISH_DEPTH);
  steps(4); put(...mid); G.step(DT); shoot(); steps(2.5); assert.ok(!f.evading && f.autoTarget === h.id, 'in the water it fights back');
});

test('fish: never on land, never still for good, always nose first, in every zone with water', () => {
  for (const z of wet) {
    const camps = z.camps.filter(c => c.water); if (!camps.length) continue;
    const c0 = camps[0]; enter(z.id, c0.x, c0.z);
    const fish = camps.slice(0, 14).flatMap(c => c.members.map(m => spawn(PIKE, m.x, m.z))), was = fish.map(f => [f.x, f.z]), far = fish.map(() => 0);
    let moved = 0, sideways = 0;
    for (let i = 0; i < 45 * 12; i++) {
      if (i % 160 === 80) { const c = camps[(i / 80 | 0) % camps.length]; put(c.x, c.z); }      // somebody to hunt, now here, now there
      if (i % 160 === 150) put(0, 4);
      const px = fish.map(f => [f.x, f.z]); G.step(1 / 12);
      fish.forEach((f, k) => {
        assert.ok(z.water.depth(f.x, f.z) >= FISH_DEPTH, `${z.id}: a fish in ${z.water.depth(f.x, f.z).toFixed(2)} m at ${f.x},${f.z}`); assert.ok(f.swimming);
        const dx = f.x - px[k][0], dz = f.z - px[k][1], l = hyp(dx, dz); far[k] = Math.max(far[k], hyp(f.x - was[k][0], f.z - was[k][1]));
        if (l > 0.01 && f.autoTarget == null) { moved++; if ((dx * Math.sin(f.face) + dz * Math.cos(f.face)) / l < 0.7) sideways++; }
      });
    }
    assert.ok(moved > 100, z.id + ': fish that do not swim'); assert.ok(sideways < moved * 0.03, `${z.id}: ${sideways} of ${moved} steps sideways`);
    assert.ok(far.filter(d => d > 1.5).length >= fish.length * 0.7, z.id + ': some never leave their spot');
  }
});

test('nothing that keeps out of the water is ever swimming, in fields as they come', () => {
  for (const id of ['furrowfield', 'mycelmere_bog', 'tidewick_reef', 'markdown_mire']) {
    const z = buildZone(id), s = crossings(z, 0, 2)[0]; if (!s) continue;
    G.enter('field', { zone: id }); put(...s.a); G.hero.maxHp = G.hero.hp = 1e7;
    for (let i = 0; i < 20 * 30; i++) {
      if (i % 200 === 100) put(...s.m); if (i % 200 === 199) put(...s.a);
      G.step(DT);
      for (const e of G.world.ents) if (e.alive && e.kind === 'monster') {
        const k = e.def.water; if (k === 'avoid' || k === 'fly') { assert.equal(e.swimming, false, `${id}: ${e.def.id}`); assert.ok(!(e.wet > 0), `${id}: ${e.def.id} is wet`); }
        if (k === 'avoid') assert.ok(z.water.depth(e.x, e.z) <= 0 || e.deck, `${id}: ${e.def.id} in the water`);
        if (k === 'fish') assert.ok(z.water.depth(e.x, e.z) >= FISH_DEPTH, `${id}: ${e.def.id} on land`);
      }
    }
  }
});

test('fishing and the trolley need dry feet; other players are wet where they stand', () => {
  const { a, m: mid } = spots[0]; enter('furrowfield', ...a); const h = G.hero; h.lastCombatAt = -99;
  put(...mid); G.step(DT); assert.ok(h.swimming);
  assert.equal(G.mountUp().reason, 'in the water'); assert.equal(G.castLine().reason, 'wet');
  assert.ok(!G.interactables().some(o => o.kind === 'fish'), 'no line to cast from the water');
  const list = [{ id: 'p1', x: mid[0], z: mid[1], zone: 'furrowfield' }, { id: 'p2', x: a[0], z: a[1], zone: 'furrowfield' }, { id: 'p3', x: mid[0], z: mid[1], zone: 'town' }];
  Object.defineProperty(G, 'others', { get: () => list, set() {}, configurable: true });      // instead of the practice neighbours
  G.step(DT); assert.equal(list[0].swimming, true); assert.ok(list[0].wet > 1); assert.equal(list[1].swimming, false); assert.equal(list[2].swimming, false);
  Object.defineProperty(G, 'others', { value: [], writable: true, configurable: true });
});

test('the Cart Golem swims along and loses nothing', async () => {
  const P = createGame({ seed: 11 });
  await P.start({ name: 'Carter', race: 'hearthfolk', cls: 'wrangler', ruleset: 'pve' }); P.popup = null;
  const { a, b, m } = spots[0]; P.enter('field', { zone: 'furrowfield' });
  for (const e of P.world.ents) if (e !== P.hero && e.kind === 'monster') e.alive = false; if (P.stream) P.stream.update = () => {}; P.respawns = [];
  const h = P.hero; h.x = a[0]; h.z = a[1];
  assert.ok(P.cast(0, true).ok); for (let t = 0; t < 3; t += DT) P.step(DT);
  const pet = P.pet(); assert.ok(pet, 'the golem is out');
  const leek = { id: 'leek', uid: 'u1', name: 'Leek', qty: 3 }; P.char.cart.slots[2] = leek;
  let swam = false;
  for (const to of [m, b]) { P.moveTo = { x: to[0], z: to[1] }; for (let t = 0; t < 30 && P.moveTo; t += DT) { P.step(DT); swam ||= pet.swimming; } for (let t = 0; t < 5; t += DT) { P.step(DT); swam ||= pet.swimming; } }
  assert.ok(swam && pet.alive && P.world.ents.includes(pet), 'it swam'); assert.ok(hyp(pet.x - h.x, pet.z - h.z) < 6, 'and came out beside its owner');
  assert.equal(h.wet, 0); assert.equal(P.char.cart.slots[2], leek);
});

test('cattle keep their feet dry, and one that bolted into the river comes out again', () => {
  const { a, b, m } = spots[0]; enter('furrowfield', b[0] + 60, b[1] + 60);
  const cow = spawn(Object.values(W.LIVESTOCK)[0], ...a);
  steps(40, () => { assert.equal(cow.wet, 0, 'grazing in the river'); });
  cow.x = m[0]; cow.z = m[1]; G.step(DT); assert.ok(cow.swimming);
  const t = steps(40, () => cow.wet > 0); assert.ok(t < 40, 'still in the water'); steps(5); assert.equal(cow.wet, 0);
});
