// The damage and healing meter (js/meter.js) against known blows over a known time: the hero, a companion, a pet, songs, potions,
// one fight and the next, and a dungeon shared with a real player. In the real game: tools/meter-check.mjs.
//   node --test tools/meter.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { createMeter, METER } from '../js/meter.js';
import * as F from '../js/fight.js';
import { MONSTER } from '../js/world.js';
import { party, strong, mon, errs } from './share-lab.mjs';
const C = F.C, near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} against ${b}`), of = (G, what, key) => G.meter.list(what).find(r => r.key === key);

// ---- the sums alone, by hand
function bench() {
  const ents = [], who = (id, o) => { const e = { id, alive: true, team: 1, name: 'n' + id, ...o }; ents.push(e); return e; };
  const G = { time: 100, party: [{ id: 'x', me: true, name: 'Ladle', cls: 'mender' }, { id: 'p0', name: 'Marrow', cls: 'butcher' }, { id: 'r1', name: 'Zed', cls: 'hexer', real: true }], char: { name: 'Ladle', cls: 'mender' }, world: { ents, byId: id => ents.find(e => e.id === id) || null } };
  G.hero = who(1, { kind: 'player' }); who(2, { kind: 'ally', partyId: 'p0', name: 'Marrow' }); who(3, { kind: 'pet', isPet: true, ownerId: 1 }); who(4, { kind: 'pet', isPet: true, ownerId: 2 }); who(9, { kind: 'monster', isMonster: true, team: 2 }); who(8, { kind: 'agent' });
  G.meter = createMeter(G); const at = (t, type, src, id, amount, more) => { while (G.time < 100 + t - 1e-9) { G.time = Math.min(100 + t, Math.round((G.time + 0.05) * 100) / 100); G.meter.tick(); } G.meter.hear({ type, src, id, amount, ...more }); };
  return { G, ents, at, wait: s => at(G.time - 100 + s, 'none') };
}
test('known blows over ten seconds: the hero with their pet, a companion with theirs', () => {
  const { G, at } = bench(); at(0, 'dmg', 1, 9, 100); at(2, 'dmg', 3, 9, 50); at(4, 'dmg', 2, 9, 300); at(4, 'heal', 1, 2, 80); at(6, 'dmg', 4, 9, 40); at(7, 'dmg', 8, 9, 999); at(10, 'dmg', 9, 1, 25);
  assert.equal(G.meter.secs(), 10); const l = G.meter.list('damage');
  assert.deepEqual(l.map(r => [r.key, r.total, r.per]), [['p0', 340, 34], ['me', 150, 15], ['r1', null, null]], 'most first; a stranger is not in it; a player whose game says nothing has no number');
  near(l[0].part, 340 / 490, 1e-9, 'share'); assert.deepEqual(G.meter.list('healing').map(r => r.total), [80, 0, null]); assert.equal(of(G, 'healing', 'me').per, 8);
});
test('one fight and the next: 5 s of quiet between them, the last one stays readable', () => {
  const { G, at, wait } = bench(); at(0, 'heal', 1, 2, 500); assert.equal(G.meter.secs(), 0, 'healing alone is no fight'); assert.ok(G.meter.list().every(r => r.total === null));
  at(1, 'dmg', 1, 9, 100); at(5, 'dmg', 1, 9, 100); wait(4.9); assert.ok(G.meter.on); wait(0.3); assert.ok(!G.meter.on, 'over');
  wait(60); assert.equal(of(G, 'damage', 'me').per, 50, 'still there a minute later'); const rev = G.meter.rev; wait(10); assert.equal(G.meter.rev, rev, 'and nothing is told to draw'); at(80, 'heal', 1, 1, 70); assert.equal(of(G, 'healing', 'me').total, 0, 'resting is not healing');
  at(90, 'dmg', 2, 9, 30); assert.ok(G.meter.on); assert.deepEqual(G.meter.list().map(r => r.total), [30, 0, null], 'a new fight starts from nothing'); assert.equal(G.meter.secs(), METER.least, 'one blow is not endless damage a second');
});
test('healing up afterwards does not thin out the damage; an enemy still after you holds the fight open', () => {
  const { G, at, wait, ents } = bench(); for (const t of [0, 4, 8, 10]) at(t, 'dmg', 1, 9, 50); at(14, 'heal', 1, 2, 140);
  assert.equal(of(G, 'damage', 'me').per, 20); assert.equal(of(G, 'healing', 'me').per, 10);
  ents.find(e => e.id === 9).autoTarget = 1; wait(5); assert.ok(G.meter.on, '9 s without a blow, and it is coming'); wait(7); assert.ok(!G.meter.on, 'not for ever');
  at(40, 'dmg', 9, 2, 5); G.world = { ents: [...ents], byId: G.world.byId }; G.meter.tick(); assert.ok(!G.meter.on, 'another place ends it');
});
test('a blow of ours told back to us counts once, a burn of ours on their monster does', () => {
  const { G, at } = bench(); at(0, 'dmg', 1, 9, 100); at(0.1, 'dmg', 1, 9, 100, { away: true, pre: true }); at(0.2, 'dmg', 1, 9, 7, { away: true, pre: false }); assert.equal(of(G, 'damage', 'me').total, 107);
});

// ---- the real game
async function field(cls, pals = [], level = 20) {
  const G = createGame({ seed: 11 }); await G.start({ name: 'Ladle', race: 'hearthfolk', cls, ruleset: 'pve' }); G.popup = null; G.char.level = level; G.rebuildHero(); G.step(0.05); G.folk = { step() {} };
  for (const e of G.world.ents) if (e.kind === 'monster') { e.alive = false; e.despawn = true; } if (G.stream) G.stream.update = () => {}; G.respawns = [];
  pals.forEach((c, i) => G.invite({ id: 'p' + i, name: 'Pal' + i, cls: c, level })); const h = G.hero; for (const s of ['main_hand', 'off_hand', 'ranged', 'instrument']) h.slots[s] = true; h.res.max = h.res.cur = 1e6;
  const allies = () => G.world.ents.filter(e => e.kind === 'ally'); for (const e of [h, ...allies()]) e.maxHp = e.hp = 1e6;
  const mob = (dx, dz = 0) => { const m = F.makeMonster(G.world, MONSTER.weevil_rat, { x: h.x + dx, z: h.z + dz, level }); m.maxHp = m.hp = 1e6; m.speed = 0; m.basic.damage = 1; m.abilities = []; m.specials = []; return m; };
  const run = (s, each) => { for (let i = 0; i < Math.round(s * 20); i++) { each?.(); G.step(0.05); } }; return { G, h, allies, mob, run, cast: (id, over) => G.cast(G.abilityList().findIndex(a => a.id === id), true, over) };
}
test('a Wrangler with a golem and two companions, 20 s: the meter has what the monster lost', async () => {
  const { G, h, allies, mob, run } = await field('wrangler', ['butcher', 'stocker']); assert.ok(G.cast(0, true).ok); run(3.5); const pet = G.pet(); assert.ok(pet); pet.maxHp = pet.hp = 1e6;
  const m = mob(3), t0 = G.time, pets = new Set(); G.attack(m); let first = null, last = 0, hp = m.hp; run(20, () => { m.autoTarget = h.id; for (const e of G.world.ents) if (e.ownerId != null) pets.add(e); if (m.hp < hp) { hp = m.hp; first ??= G.time; last = G.time; } });
  const lost = m.maxHp - m.hp, l = G.meter.list('damage'), sum = l.reduce((n, r) => n + r.total, 0), mine = [h, ...[...pets].filter(e => e.ownerId === h.id)], done = es => es.reduce((n, e) => n + e.stats.dmgDone, 0);
  assert.ok(lost > 1000 && pet.stats.dmgDone > 0 && allies().every(a => a.stats.dmgDone > 0)); near(sum, lost, lost * 0.02, 'all of it'); near(of(G, 'damage', 'me').total, done(mine), done(mine) * 0.03, 'you and the golem'); assert.ok(of(G, 'damage', 'me').total > h.stats.dmgDone * 1.05, 'the golem is in it');
  allies().forEach((a, i) => { const es = [a, ...[...pets].filter(e => e.ownerId === a.id)]; near(of(G, 'damage', 'p' + i).total, done(es), done(es) * 0.03, a.name); });
  near(G.meter.secs(), last - first, 2.1, 'the time from the first blow to the last'); near(of(G, 'damage', 'me').per, done(mine) / G.meter.secs(), done(mine) / G.meter.secs() * 0.03, 'a second'); assert.ok(l[0].total >= l[1].total && l[1].total >= l[2].total); assert.ok(G.time - t0 < 21);
});
test('a Mender: what was given back, not what went over; a potion counts', async () => {
  const { G, h, allies, mob, run, cast } = await field('mender', ['butcher']), pal = allies()[0], m = mob(3); G.attack(m); run(2, () => { m.autoTarget = h.id; }); const was = h.stats.healDone;
  pal.hp = pal.maxHp - 20; assert.ok(cast('quick_bite', pal).ok); run(0.3); near(of(G, 'healing', 'me').total, 20, 1, 'only the 20 that were missing');
  run(8, () => { m.autoTarget = h.id; }); pal.hp = 5e5; const hp = pal.hp; assert.ok(cast('quick_bite', pal).ok); G.step(0.05); near(of(G, 'healing', 'me').total - 20, pal.hp - hp, 2, 'the whole of it'); near(of(G, 'healing', 'me').total, h.stats.healDone - was, 3, 'as combat.js has it');
  const before = of(G, 'healing', 'me').total; h.hp = 5e5; const at = h.hp; const i = G.char.bag.slots.findIndex(s => !s); G.char.bag.slots[i] = { type: 'consumable', id: 'healing_tonic', level: 20, qty: 1 };
  assert.ok(G.useConsumable(i).ok); assert.ok(h.hp > at); near(of(G, 'healing', 'me').total - before, h.hp - at, 1, 'the potion');
});
test('a song: what it gives everybody goes to whoever sings it', async () => {
  const { G, h, allies, mob, run, cast } = await field('greeter', ['butcher']), pal = allies()[0], m = mob(3); assert.ok(cast('song_free_samples').ok); G.attack(m); run(2, () => { m.autoTarget = h.id; });
  h.hp = pal.hp = 5e5; const was = of(G, 'healing', 'me')?.total || 0, taken = h.stats.dmgTaken + pal.stats.dmgTaken, healed = h.stats.healDone + pal.stats.healDone; run(10, () => { m.autoTarget = h.id; });
  const got = h.hp + pal.hp - 1e6 + (h.stats.dmgTaken + pal.stats.dmgTaken - taken) - (h.stats.healDone + pal.stats.healDone - healed); assert.ok(got > 100, 'it gives: ' + got); near(of(G, 'healing', 'me').total - was, got, got * 0.12, 'told once a second');
});
test('the overall cost: nothing is told to draw while nobody fights, and hearing is cheap', async () => {
  const { G, run } = await field('mender', ['butcher']); run(1); const rev = G.meter.rev; run(20); assert.equal(G.meter.rev, rev);
  const { G: B, at } = bench(); at(0, 'dmg', 1, 9, 1); const t = performance.now(); for (let i = 0; i < 1e5; i++) B.meter.hear({ type: 'dmg', src: 3, id: 9, amount: 1 }); const us = (performance.now() - t) / 100; assert.ok(us < 20, us.toFixed(2) + ' microseconds a blow');
});
test('a shared dungeon: each of two players sees the other\'s true numbers, over a bad line', async () => {
  const { L, G: [A, B] } = await party(); strong(A); strong(B); L.run(1);
  const nid = A.world.ents.find(e => e.nid != null && e.alive && !e.boss).nid, am = mon(A, nid), bm = mon(B, nid); for (const e of [am, bm]) { e.maxHp = e.hp = 1e6; e.baseHp = 1e6; }
  for (const G of [A, B]) { G.hero.x = am.x + 2; G.hero.z = am.z; } L.run(1);
  const hold = () => { am.hp = Math.max(am.hp, 9e5); A.hero.hp = Math.max(A.hero.hp, 3e4); B.hero.hp = Math.max(B.hero.hp, 3e4); };
  A.meter.clear(); B.meter.clear(); const a0 = A.hero.stats.dmgDone, b0 = B.hero.stats.dmgDone;
  for (let i = 0; i < 20; i++) { C.dealDamage(A.world, A.hero, am, 100, { school: 'magic', fixed: true }); C.dealDamage(B.world, B.hero, bm, 40, { school: 'magic', fixed: true }); L.run(0.3, hold); }
  const ah = B.world.ents.find(e => e.real && e.partyId === 'a'); ah.hp = ah.maxHp - 5000; C.heal(B.world, B.hero, ah, 100, { canCrit: false }); L.run(1.5, hold);
  const see = (G, what, key) => of(G, what, key).total, ann = see(A, 'damage', 'me'), bob = see(B, 'damage', 'me'), ds = of(A, 'damage', 'b');
  assert.ok(ann >= 2000 && bob >= 800, `${ann} and ${bob}`); near(see(B, 'damage', 'a'), ann, ann * 0.03, 'Ann on Bob\'s screen'); near(ds.total, bob, bob * 0.05, 'Bob on Ann\'s screen');
  assert.ok(see(B, 'healing', 'me') > 0); near(see(A, 'healing', 'b'), see(B, 'healing', 'me'), 2, 'his heal, once on both'); near(A.meter.secs(), B.meter.secs(), 1.5, 'the same fight'); assert.ok(a0 >= 0 && b0 >= 0); assert.deepEqual(errs.filter(e => /shared run/.test(e)), []);
});
