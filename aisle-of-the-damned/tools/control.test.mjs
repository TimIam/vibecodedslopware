// Crowd control starts no attack and is not broken by one; skills on whoever is under the pointer; the attack button's state.
//   node --test tools/control.test.mjs      (in the real game: tools/hover-check.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import * as F from '../js/fight.js';
import { CLASSES, hiddenVersion } from '../js/classes.js';
import { MONSTER } from '../js/world.js';
import { breaks, onlyHolds, willHold } from '../js/control.js';
import { canGo, aimAt, ready, steady } from '../js/hover.js';
import * as Keys from '../js/ui-keys.js';
const C = F.C;

async function field(cls, { pals = [], ruleset = 'pve', level = 25 } = {}) {
  const G = createGame({ seed: 11 }); await G.start({ name: 'Holder', race: 'hearthfolk', cls, ruleset }); G.popup = null;
  G.char.level = level; G.rebuildHero(); G.step(0.05); G.folk = { step() {} };
  for (const e of G.world.ents) if (e.kind === 'monster') { e.alive = false; e.despawn = true; } if (G.stream) G.stream.update = () => {}; G.respawns = [];
  pals.forEach((c, i) => G.invite({ id: 'p' + i, name: 'Pal' + i, cls: c, level }));
  const h = G.hero; h.maxHp = h.hp = 1e6; h.res.max = h.res.cur = 1e6; for (const k in h.slots) h.slots[k] = true; for (const s of ['main_hand', 'off_hand', 'ranged', 'instrument']) h.slots[s] = true;
  const allies = () => G.world.ents.filter(e => e.kind === 'ally' && e.alive); for (const a of allies()) a.maxHp = a.hp = 1e6;
  const mob = (dx, dz = 0, angry = false) => { const m = F.makeMonster(G.world, MONSTER.weevil_rat, { x: h.x + dx, z: h.z + dz, level }); m.maxHp = m.hp = 1e6; m.speed = 0; m.aggroR = 0.01; m.ccResist = null; m.basic.damage = 0.01; m.abilities = []; m.specials = []; if (angry) m.autoTarget = h.id; return m; };
  const run = (s, each) => { for (let t = 0; t < s; t += 0.05) { each?.(); G.step(0.05); } }, at = id => { const i = G.abilityList().findIndex(a => a.id === id); assert.ok(i >= 0, id); return i; };
  return { G, h, mob, run, at, allies, cast: (id, over) => G.cast(at(id), true, over) };
}
const off = (G, m, why) => { assert.equal(G.control.attacking(), null, why); assert.equal(G.hero.autoTarget, null, why); if (m) assert.equal(G.target, m, why + ': still selected'); };

test('what breaks: mez, sleep, root and fear do; stun, snare and silence do not, and combat.js agrees', async () => {
  assert.deepEqual(['mez', 'root', 'fear', 'stun', 'snare', 'silence'].map(breaks), [true, true, true, false, false, false]);
  const { G, h, mob } = await field('auditor');
  for (const kind of ['mez', 'root', 'fear', 'stun', 'snare', 'silence']) { const m = mob(3); assert.ok(C.applyCC(G.world, h, m, { kind, duration: 8, slow: 0.4 }) > 0); C.dealDamage(G.world, h, m, m.maxHp * 0.5, { fixed: false, school: 'physical' }); assert.equal(!C.hasCC(G.world, m, kind), breaks(kind), kind); m.alive = false; }
});

// every control skill there is, and what it is taken for
const HOLD = { velvet_rope: 0, wet_floor: 0, shrinkflation: 0, objection: 0, lasso: 0, glazed_over: 1, quarterly_review: 1, sticky_floor: 1, welcome_mat: 1, hold_music: 1, 'expired_goods*': 1 };      // 1: a blow would break it
const BLOW = ['shield_bash', 'hamstring_hook', 'write_up', 'sucker_punch', 'sucker_punch*'];
test('the list of control skills is complete', () => {
  const hold = {}, blow = [];
  for (const c of Object.values(CLASSES)) for (const a of c.abilities) for (const v of new Set([a, hiddenVersion(a)])) if (v.cc && v.target === 'enemy') { const id = a.id + (v === a ? '' : '*'); if (onlyHolds(v)) hold[id] = +breaks(v.cc.kind); else blow.push(id); }
  assert.deepEqual(hold, HOLD); assert.deepEqual(blow.sort(), BLOW.slice().sort());
});
for (const [cls, c] of Object.entries(CLASSES)) for (const ab of c.abilities.filter(a => a.cc && a.target === 'enemy')) test(`${cls}, ${ab.name}: ${onlyHolds(ab) ? 'holds and starts nothing' : 'a blow, which starts the fight'}`, async () => {
  const { G, h, mob, run, cast } = await field(cls), m = mob(2), stop = breaks(ab.cc.kind);
  G.selectTarget(m); assert.ok(cast(ab.id).ok); run(0.6 + (ab.cast || 0));
  assert.ok(C.hasCC(G.world, m, ab.cc.kind), 'it took');
  if (!onlyHolds(ab)) { assert.equal(G.control.attacking(), m); return; }
  const hp = m.hp; run(3); off(G, m, 'only selected'); assert.equal(m.hp, hp, 'nobody touched it');
  // nothing selected: it is, and that is all
  const G2 = await field(cls), n = G2.mob(2); assert.ok(G2.cast(ab.id).ok); G2.run(1 + (ab.cast || 0)); off(G2.G, n, 'picked by the skill');
  // while it is being attacked
  const G3 = await field(cls), a = G3.mob(2); G3.G.attack(a); G3.run(1); assert.ok(G3.cast(ab.id).ok); G3.run(0.8 + (ab.cast || 0)); const was = a.hp; G3.run(3);
  if (stop) { off(G3.G, a, 'it would break'); assert.equal(a.hp, was); G3.G.attack(a); G3.run(3); assert.ok(a.hp < was, 'a right-click goes through'); }
  else { assert.equal(G3.G.control.attacking(), a, 'it holds whatever you hit it with'); assert.ok(a.hp < was); }
});
test('Sweet Dreams from stealth: asleep, still hidden, nobody attacks', async () => {
  const { G, h, mob, run, cast } = await field('shoplifter', { pals: ['butcher'] }), m = mob(2); G.selectTarget(m); h.stealthed = true; assert.ok(cast('expired_goods').ok); run(3);
  assert.ok(h.stealthed); off(G, m, 'asleep'); assert.equal(m.hp, m.maxHp);
  h.stealthed = true; assert.ok(cast('sucker_punch').ok); run(0.5); assert.equal(G.control.attacking(), m, 'an opener is still an opener');
});
test('immune to it: the attack goes on', async () => {
  const { G, mob, run, cast } = await field('mender'), m = mob(3); m.ccResist = { root: 0 }; assert.equal(willHold(G.world, m, CLASSES.mender.abilities.find(a => a.id === 'sticky_floor')), false);
  G.attack(m); run(1); cast('sticky_floor'); run(2); assert.equal(G.control.attacking(), m);
});
test('a control skill out of reach walks up and starts nothing either', async () => {
  const { G, mob, run, cast } = await field('bouncer'), m = mob(17); G.selectTarget(m); cast('velvet_rope'); assert.ok(G.pending); run(2); assert.ok(C.hasCC(G.world, m, 'snare')); off(G, m, 'only roped');
});

const TEAM = ['butcher', 'hexer', 'mender', 'greeter', 'stocker'];
test('the group and the pet keep off who is held, area skills and all, and hit the other one', async () => {
  const { G, h, mob, run, allies } = await field('wrangler', { pals: TEAM }); assert.ok(G.cast(0, true).ok); run(3.5); const pet = G.pet(); assert.ok(pet);
  const held = mob(4, 0, true), other = mob(4, 2.5, true); C.applyCC(G.world, h, held, { kind: 'mez', duration: 12 });
  assert.equal(G.control.mayHit(held), false); assert.equal(G.control.mayHit(other), true);
  run(15, () => { other.autoTarget = h.id; }); assert.equal(held.hp, held.maxHp, 'not a scratch'); assert.ok(other.hp < other.maxHp); assert.ok(C.hasCC(G.world, held, 'mez')); assert.ok(pet.stats.dmgDone > 0);
  run(18, () => { held.autoTarget = other.autoTarget = h.id; }); assert.ok(held.hp < held.maxHp || !allies().some(a => a.autoTarget === held.id), 'over: it is an enemy like any other'); assert.equal(G.control.mayHit(held), true);
});
// Tim: "do not hit the controlled one" must never turn into "the group stands still"
const PARTY = ['bouncer', 'butcher', 'mender', 'hexer'];
const count = (G, run, secs, l) => { const n = new Map(l.map(m => [m, 0])), on = new Map(l.map(m => [m, 0])), taunts = []; let steps = 0; run(secs, () => { steps++; for (const f of G.world.fx) { const m = l.find(m => m.id === f.id), s = G.world.byId(f.src); if (m && f.type === 'dmg' && s?.kind === 'ally') n.set(m, n.get(m) + f.amount); if (f.type === 'use' && f.ability === 'not_on_the_list') taunts.push(f.tgt); } for (const a of G.world.ents) if (a.kind === 'ally') { const m = l.find(m => m.id === a.autoTarget); if (m) on.set(m, on.get(m) + 1); } }); return { n, on, taunts, steps }; };
test('opening with control on one of three: the others come, the group fights those two and not the first; when it is over it counts again at once', async () => {
  const { G, h, mob, run, cast } = await field('mender', { pals: PARTY }), three = [mob(8, 0), mob(9, 3), mob(9, -3)], [held, b, c] = three;
  for (const m of three) { m.camp = 'three'; m.aggroR = 9.5; m.speed = 4; }
  G.selectTarget(held); assert.ok(cast('sticky_floor').ok); run(1.5); assert.ok(C.hasCC(G.world, held, 'root')); assert.ok(b.autoTarget != null && c.autoTarget != null, 'they come'); assert.equal(G.control.attacking(), null, 'you attack nobody');
  const r = count(G, run, 8, three); assert.equal(held.hp, held.maxHp, 'the first is left alone'); assert.equal(r.on.get(held), 0); assert.ok(!r.taunts.includes(held.id)); assert.ok(r.n.get(b) + r.n.get(c) > 3000, 'and nobody stands about'); assert.ok(r.on.get(b) + r.on.get(c) > r.steps * PARTY.length * 0.95);
  assert.equal(G.control.attacking(), null, 'still nobody'); b.alive = c.alive = false; held.autoTarget = h.id; run(1); assert.equal(held.hp, held.maxHp, 'nobody else left: they wait');
  let t = 0; while (C.hasCC(G.world, held, 'root') && t++ < 600) { held.autoTarget = h.id; run(0.05); } held.autoTarget = h.id; run(0.1); assert.ok(G.world.ents.filter(a => a.kind === 'ally').every(a => a.autoTarget === held.id), 'over: all of them, at once'); run(3); assert.ok(held.hp < held.maxHp);
});
test('control in the middle of a fight: whoever was on it goes over to the others; your attack on another one goes on', async () => {
  const { G, h, mob, run, cast } = await field('auditor', { pals: PARTY }), a = mob(4, 0, true), b = mob(5, 3, true); G.attack(a); run(3); assert.ok(G.world.ents.filter(e => e.kind === 'ally').every(e => e.autoTarget === a.id), 'they attack with you');
  for (const m of [a, b]) m.auras = m.auras.filter(x => !x.dot); assert.ok(cast('glazed_over').ok); run(0.2); off(G, a, 'you held it'); a.auras = a.auras.filter(x => !x.dot); C.applyCC(G.world, h, a, { kind: 'mez', duration: 7 }); const hp = a.hp;
  const r = count(G, run, 6, [a, b]); assert.equal(a.hp, hp); assert.equal(r.on.get(a), 0); assert.ok(r.n.get(b) > 1500); assert.ok(!r.taunts.includes(a.id));
  G.attack(b); run(1); h.cooldowns = {}; h.gcdUntil = 0; C.applyCC(G.world, h, a, { kind: 'mez', duration: 3 }); run(2); assert.equal(G.control.attacking(), b); assert.equal(a.hp, hp);
});
test('a tank does not take a held enemy off you, nor on a Defend order', async () => {
  const { G, h, mob, run } = await field('hexer', { pals: ['bouncer', 'bouncer'] }), held = mob(3, 0, true), b = mob(3, 4, true); C.applyCC(G.world, h, held, { kind: 'mez', duration: 12 });
  for (const order of [false, true]) { if (order) assert.ok(G.orders.give('defend', {}).ok); const seen = []; run(9, () => { held.autoTarget = b.autoTarget = h.id; b.tauntedUntil = 0; for (const f of G.world.fx) if (f.type === 'use' && f.ability === 'not_on_the_list') seen.push(f.tgt); C.applyCC(G.world, h, held, { kind: 'mez', duration: 1 }); held.dr = {}; }); assert.ok(seen.length, 'they do taunt'); assert.ok(!seen.includes(held.id), order ? 'told to defend' : 'by themselves'); assert.equal(held.hp, held.maxHp); }
});
test('nobody else about: they wait. You hit it: they join in. An order goes through too', async () => {
  const { G, h, mob, run } = await field('mender', { pals: TEAM }), m = mob(5, 0, true); G.selectTarget(m); assert.ok(G.cast(1, true).ok);
  run(5, () => { m.autoTarget = h.id; }); assert.equal(m.hp, m.maxHp); assert.ok(C.hasCC(G.world, m, 'root'));
  G.attack(m); run(3); assert.ok(m.hp < m.maxHp - 200, 'all of them');
  const n = mob(-5, 0, true); G.selectTarget(n); C.applyCC(G.world, h, n, { kind: 'mez', duration: 20 }); run(3, () => { n.autoTarget = h.id; }); assert.equal(n.hp, n.maxHp);
  assert.ok(G.orders.give('attack', { foe: n }).ok); run(3); assert.ok(n.hp < n.maxHp, 'the attack mark'); assert.equal(G.control.attacking(), null, 'and that is their attack, not yours');
});
test('an order to the pet is older than the hold: it lets go; a new one counts', async () => {
  const { G, h, mob, run } = await field('wrangler'); G.cast(0, true); run(3.5); const m = mob(3); G.selectTarget(m); assert.ok(G.petCommand('attack', true).ok); run(2); assert.ok(m.hp < m.maxHp);
  C.applyCC(G.world, h, m, { kind: 'mez', duration: 20 }); const hp = m.hp; run(3); assert.equal(m.hp, hp); assert.equal(G.pet().orderTarget, null);
  assert.ok(G.petCommand('attack', true).ok); run(2); assert.ok(m.hp < hp);
});
test('slowed or stunned, it is hit like before; companions do not hold by themselves what the group is hitting', async () => {
  const { G, h, mob, run, allies } = await field('butcher', { pals: ['mender', 'auditor', 'hexer'] }), m = mob(2, 0, true); C.applyCC(G.world, h, m, { kind: 'snare', duration: 9, slow: 0.4 }); C.applyCC(G.world, h, m, { kind: 'stun', duration: 9 }); assert.ok(G.control.mayHit(m));
  let held = false; G.attack(m); run(12, () => { m.autoTarget = h.id; held ||= C.hasCC(G.world, m, 'root') || C.hasCC(G.world, m, 'mez'); }); assert.ok(m.hp < m.maxHp); assert.equal(held, false); assert.ok(allies().every(a => a.stats.dmgDone > 0));
});

// ---- the pointer
test('whom a skill can go to', async () => {
  const { G, h, mob, allies } = await field('mender', { pals: ['bouncer'] }), m = mob(3), a = allies()[0], ab = id => CLASSES.mender.abilities.find(x => x.id === id);
  assert.ok(canGo(ab('sticky_floor'), m, h)); assert.ok(!canGo(ab('sticky_floor'), a, h)); assert.ok(canGo(ab('snack_break'), a, h)); assert.ok(!canGo(ab('snack_break'), m, h)); assert.ok(!canGo(ab('family_pack'), a, h)); assert.ok(canGo(ab('snack_break'), h, h)); assert.ok(!canGo(ab('sticky_floor'), null, h));
  assert.ok(!canGo(ab('second_shift'), a, h)); a.alive = false; assert.ok(canGo(ab('second_shift'), a, h)); assert.ok(!canGo(ab('snack_break'), a, h)); a.alive = true;
  assert.equal(aimAt(m, h), 'foe'); assert.equal(aimAt(a, h), 'ally'); assert.equal(aimAt({ ...a, kind: 'npc' }, h), null); assert.equal(aimAt({ ...a, kind: 'guard' }, h), null);
  const x = await field('hexer', { pals: ['bouncer'] }); assert.equal(aimAt(x.allies()[0], x.h), null, 'nothing a Hexer could do for them');
  const w = G.world; assert.ok(ready(w, h, ab('sticky_floor'), m)); h.gcdUntil = w.t + 1; assert.ok(ready(w, h, ab('sticky_floor'), m)); assert.equal(h.gcdUntil, w.t + 1); m.x += 90; assert.ok(!ready(w, h, ab('sticky_floor'), m), 'too far'); m.x -= 90; h.cooldowns.sticky_floor = w.t + 5; assert.ok(!ready(w, h, ab('sticky_floor'), m), 'not ready');
});
test('it goes to the one under the pointer; target and attack stay', async () => {
  const { G, h, mob, run, cast, allies } = await field('mender', { pals: ['butcher', 'hexer'] }), a = mob(4, 0, true), b = mob(4, 6, true); G.attack(a); run(1);
  assert.ok(cast('sticky_floor', b).ok); run(4, () => { a.autoTarget = b.autoTarget = h.id; }); assert.ok(C.hasCC(G.world, b, 'root')); assert.equal(G.target, a); assert.equal(G.control.attacking(), a); assert.equal(b.hp, b.maxHp); assert.ok(a.hp < a.maxHp);
  const pal = allies()[0]; pal.hp = 1000; assert.ok(cast('quick_bite', pal).ok); assert.ok(pal.hp > 1000); assert.equal(G.target, a); assert.equal(G.control.attacking(), a);
  h.gcdUntil = 0; h.hp = 1000; assert.ok(cast('snack_break', b).ok, 'a heal is not for an enemy: it goes where it always goes'); run(2.2); assert.ok(h.hp > 1000); assert.equal(G.control.attacking(), a, 'and a cast ends no attack');
});
test('a cast stays on whom it was begun; out of reach is said, and nobody else gets it', async () => {
  const { G, h, mob, run, at } = await field('hexer'), a = mob(5), b = mob(-5), far = mob(60); G.selectTarget(a); const i = at('final_notice');
  assert.ok(G.cast(i, true, b).ok); run(1); G.selectTarget(null); run(1.5); assert.ok(b.hp < b.maxHp); assert.equal(a.hp, a.maxHp); G.selectTarget(a); h.gcdUntil = 0;
  const said = G.refusals, r = G.cast(i, false, far); assert.equal(r.reason, 'range'); assert.equal(G.refusals, said + 1); assert.match(G.log.at(-1).msg, /out of range/); assert.equal(G.pending, null); assert.equal(G.moveTo, null); run(3); assert.equal(a.hp, a.maxHp); assert.equal(G.target, a); off(G, a, 'nothing began');
});
test('a blow on the one under the pointer starts no attack on it, by you or your golem', async () => {
  const { G, h, mob, run, cast } = await field('wrangler'); G.cast(0, true); run(3.5); const a = mob(3), b = mob(3, 8), p = G.pet(); G.attack(a); run(1);
  assert.ok(cast('sic_em', b).ok); assert.ok(b.hp < b.maxHp); const hp = b.hp; run(4); assert.equal(b.hp, hp); assert.equal(p.autoTarget, a.id); assert.equal(G.control.attacking(), a);
  const x = await field('hexer'), m = x.mob(5); assert.ok(x.cast('fine_print', m).ok); x.run(4); assert.equal(x.G.target, null); off(x.G, null, 'nothing selected, nothing attacked'); assert.ok(m.hp < m.maxHp);
  x.G.selectTarget(m); x.run(5); assert.ok(x.cast('fine_print', m).ok); x.run(0.2); assert.equal(x.G.control.attacking(), m, 'selected as well: a skill like any other');
});
test('two neighbours do not take turns', () => {
  const s = steady(70), a = {}, b = {}; assert.equal(s(a, 0), a); for (let t = 10; t < 400; t += 10) assert.equal(s(t % 20 ? b : a, t), a); assert.equal(s(b, 410), a); assert.equal(s(b, 450), a); assert.equal(s(b, 490), b); assert.equal(s(null, 500), b); assert.equal(s(null, 580), null); assert.equal(s(a, 590), a);
});

// ---- the button
test('the key is its own', () => { const r = Keys.report(); assert.equal(r.dupes, 0); assert.deepEqual(r.binds.attack, ['shift+r']); });
for (const cls of ['butcher', 'hexer']) test(`${cls}: on, off, and what turns it off`, async () => {
  const { G, h, mob, run } = await field(cls), S = G.control, on = () => S.attacking(); assert.equal(S.toggle(), null, 'nobody there'); off(G, null, 'nobody');
  const near = mob(6), far = mob(-9); assert.equal(S.toggle(), near, 'nothing selected: the nearest'); assert.equal(G.target, near); run(3); assert.ok(near.hp < near.maxHp); assert.equal(on(), near);
  assert.equal(S.toggle(), null); off(G, near, 'off'); assert.equal(G.moveTo, null); const hp = near.hp; run(3); assert.equal(near.hp, hp); G.selectTarget(far); assert.equal(on(), null); assert.equal(S.toggle(), far, 'the selected one'); G.attack(near); assert.equal(on(), near, 'right-click lights it');
  near.alive = false; run(0.1); off(G, null, 'dead'); run(2); assert.equal(on(), null, 'and it picks no other'); assert.equal(far.hp, far.maxHp);
  const e = mob(2); G.attack(e); run(1); e.home = [e.x + 9, e.z]; e.evading = true; e.autoTarget = null; run(0.1); off(G, e, 'evades');
  const c = mob(2); G.attack(c); run(1); C.applyCC(G.world, h, c, { kind: 'root', duration: 5 }); run(0.1); off(G, c, 'you hold it'); S.toggle(); assert.equal(on(), c, 'the button is a word of yours'); run(1); assert.equal(on(), c);
  h.stealthed = true; run(0.1); off(G, c, 'hidden'); h.stealthed = false; G.attack(c); const was = G.riding; G.riding = () => true; run(0.1); G.riding = was; off(G, c, 'riding');
  G.attack(c); h.alive = false; assert.equal(on(), null, 'you are dead'); G.control.step(); h.alive = true; off(G, c, 'and it does not go on by itself when you get up');
});
test('melee stays on it; a ranged attack does not run after it; your own steps come first', async () => {
  const { G, h, mob, run } = await field('butcher'), m = mob(8); G.control.toggle(); run(3); assert.ok(C.dist(h, m) < 3); m.x += 7; run(2.5); assert.ok(C.dist(h, m) < 3, 'after it');
  G.input.dx = -1; run(1); G.input.dx = 0; const x = h.x; run(1); assert.equal(h.x, x, 'you walked off: it does not pull you back'); assert.equal(G.control.attacking(), m); run(3); off(G, m, 'out of reach for three seconds');
  const r = await field('hexer'), n = r.mob(8); r.G.attack(n); r.run(1); n.x += 30; const x0 = r.h.x; r.run(2); assert.equal(r.h.x, x0); r.run(2); off(r.G, n, 'as before');
});
test('a cast on the way to it is not cut short, and the running goes on', async () => {
  const { G, h, mob, run, cast } = await field('shift_lead'), m = mob(14); G.attack(m); run(0.3); h.hp = 1000; assert.ok(cast('pep_rally').ok); run(1); assert.ok(h.casting); run(1.3); assert.ok(h.hp > 1000); run(3); assert.ok(C.dist(h, m) < 3); assert.ok(m.hp < m.maxHp);
});
test('PvP server: the button and a hover never open a fight with a person', async () => {
  const { G, h, run, at } = await field('hexer', { ruleset: 'pvp' }); G.others.push({ id: 'x', name: 'Real', real: true, cls: 'mender', x: h.x + 3, z: h.z, zone: G.zoneId });
  assert.equal(G.control.toggle(), null); assert.equal(G.cast(at('fine_print'), true, G.others.at(-1)).ok, false); run(1); assert.equal(G.target, null); assert.ok(!G.pvp?.active);
});
