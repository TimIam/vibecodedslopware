// Orders to the group: the wheel's rule and slices, marks, what is taken from the channel, and that companions obey.
//   node --test tools/orders.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SLICES, RULES, sliceAt, readOrder, bucket, keyOf, orderText, heldFor, attachOrders } from '../js/orders.js';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';
import * as W from '../js/world.js';
import * as Keys from '../js/ui-keys.js';
import { createLook, HOLD, REST, STILL, QUICK } from '../js/cam-input.js';

const DT = 1 / 30, RAT = W.MONSTERS.find(m => m.kind !== 'caster' && !m.ccResist && !W.FAMILIES[m.family]?.cc) || W.MONSTERS[0];
let uid = 1;
/** A small world: a hero, companions of these classes, and monsters at these places (each its own camp). */
function rig({ team = [], foes = [[10, 0]], mode = 'field', me = 'me', group = {}, sharing = false } = {}) {
  const w = F.newWorld(7), hero = F.makeHero(w, 'bouncer', { x: 0, z: 0, name: 'Ann', level: 20 }), said = [], sent = [], lines = [];
  const G = { mode, zoneId: 'z', world: w, hero, time: 100, target: null, looking: null, others: [], char: { name: 'Ann', level: 20 }, inst: { id: 'dun' }, share: { sharing, run: sharing ? { id: 'run1' } : null },
    party: [{ id: me, name: 'Ann', me: true }], fightTarget: () => G.fight || null, social: { heard: l => lines.push(`${l.from}: ${l.text}`) } };
  attachOrders(G, { say: m => said.push(m) });
  G.orders.plug({ me: () => me, channel: () => ({ send: (ev, p) => sent.push(JSON.parse(JSON.stringify({ ...p, c: me }))) }), inGroup: id => Object.hasOwn(group, id), name: id => group[id] || null });
  for (const [id, name] of Object.entries(group)) G.party.push({ id, name, real: true });
  const mobs = foes.map(([x, z], i) => { const camp = { id: i, x, z, members: [{}] }, e = F.makeMonster(w, RAT, { x, z, level: 20, hp: 50000 }); e.ccResist = null; e.basic && (e.basic.damage = 0.01); e.spawn = { camp, m: camp.members[0] }; if (mode === 'dungeon') e.nid = i; return e; });
  const pals = team.map((cls, i) => { const id = 'pal' + i, a = F.makeHero(w, cls, { x: -2, z: i * 2 - 2, name: 'Pal ' + cls, kind: 'ally', level: 25 }); a.partyId = id; G.party.push({ id, name: a.name }); return a; });
  const move = (e, dx, dz) => { e.x += dx; e.z += dz; }, uses = [];
  const run = (secs, each) => { for (let i = 0; i < secs / DT; i++) {
    G.time += DT; w.fx.length = 0; G.orders.tick();
    for (const a of pals) { const o = G.orders.guide(a, { leader: hero, target: G.fightTarget() || mobs.filter(m => m.alive && m.autoTarget != null).sort((p, q) => C.dist(p, hero) - C.dist(q, hero))[0] }, DT, move); if (o) F.stepCompanion(w, a, DT, move, o); }
    F.stepWorld(w, DT); for (const f of w.fx) if (f.type === 'use') uses.push({ t: w.t, by: f.id, tgt: f.tgt, ab: f.ability }); each?.(i);
  } };
  return { G, w, hero, mobs, pals, said, sent, lines, uses, run, O: G.orders, give: (id, on) => G.orders.give(id, on) };
}
const msg = (o, more = {}) => ({ v: 1, c: 'bob', o, s: 'f:z', i: uid++, k: 'c:0.0', m: RAT.id, ...more });

test('nine slices, clockwise from the top, with a dead middle', () => {
  assert.equal(SLICES.length, 9); assert.equal(sliceAt(0, 0), -1); assert.equal(sliceAt(20, -20), -1);
  SLICES.forEach((s, i) => { const a = i * 2 * Math.PI / 9; for (const off of [-0.32, 0, 0.32]) assert.equal(sliceAt(Math.sin(a + off) * 80, -Math.cos(a + off) * 80), i, s.id); });
});
test('the key is free, and the wheel is in the list of keys', () => {
  const r = Keys.report(); assert.equal(r.dupes, 0); assert.deepEqual(r.binds.orders, ['shift+e', '0']); assert.equal(Keys.actionOf('0'), 'orders'); assert.equal(Keys.actionOf('p'), null, 'P opens the Property window (js/ui-property.js)'); assert.ok(Keys.FIXED.some(f => f[0] === 'Order wheel'));
});

// ---- the middle button: camera or wheel
function hand({ locked = false, can = true } = {}) {
  const on = {}, win = { innerWidth: 1600, innerHeight: 900, addEventListener: (k, f) => (on[k] ??= []).push(f) }, turns = [], log = []; let t = 0, lock = null, x = 500, y = 400;
  const canvas = { classList: { toggle() { } } }, doc = { get pointerLockElement() { return lock; }, addEventListener: win.addEventListener, exitPointerLock() { lock = null; } };
  const fire = (k, e = {}) => { for (const f of on[k] || []) f({ preventDefault() { }, ...e }); };
  const wheel = { on: false, can: () => can, look: (a, b) => ({ x: a, z: b }), hold(a, b, seen) { wheel.on = true; wheel.pick = null; log.push(['open', a, b, seen]); return true; }, move(dx, dy) { if (Math.hypot(dx, dy) > 34) wheel.pick = 'attack'; log.push(['move', dx, dy]); }, click: seen => log.push(['click', seen]), release() { wheel.on = false; log.push(['release']); }, cancel() { if (wheel.on) log.push(['cancel']); wheel.on = false; } };
  const look = createLook({ canvas, doc, win, wheel, now: () => t, rig: { lens: 'third', look: (a, b) => turns.push([a, b]), north() { } }, prefs: { get: k => (k === 'camLook' ? locked : undefined) } });
  if (locked) { lock = canvas; fire('pointerlockchange'); }
  return { look, wheel, turns, log, down: () => look.down({ button: 1, clientX: x, clientY: y }), up: () => fire('mouseup', { button: 1 }), wait(ms) { for (let i = 0; i < ms; i += 10) { t += 10; look.tick(0.01); } }, move(dx, dy = 0, buttons = 4) { x += dx; y += dy; fire('mousemove', { movementX: dx, movementY: dy, clientX: x, clientY: y, buttons }); }, fire };
}
test('middle button: a drag turns the camera and never opens the wheel', () => {
  const h = hand(); h.down(); h.wait(60); for (let i = 0; i < 20; i++) { h.move(4); h.wait(20); } h.wait(1000); h.move(3); h.up();
  assert.ok(h.turns.length >= 18); assert.deepEqual(h.log, []);
});
test('middle button: a slow start is still a drag', () => {
  const h = hand(); h.down(); for (let i = 0; i < 14; i++) { h.wait(30); h.move(1); } for (let i = 0; i < 5; i++) h.move(10); h.up(); assert.deepEqual(h.log, []); assert.ok(h.turns.length > 4);
});
test('middle button: held still, with a hand that shakes, opens the wheel, and then the camera stays', () => {
  const h = hand(); h.down(); h.wait(40); h.move(2); h.move(-2, 1); h.move(1, -1); h.wait(HOLD - 60); assert.equal(h.wheel.on, false, 'too soon'); h.wait(REST + 40); assert.equal(h.wheel.on, true);
  assert.deepEqual(h.log[0].slice(0, 3), ['open', 500, 400]); assert.deepEqual(h.log[0][3], { x: 500, z: 400 }, 'about what was there when it went down'); h.move(60, 10); assert.equal(h.turns.length, 0); h.up(); assert.deepEqual(h.log.at(-1), ['release']);
  h.move(50, 0, 0); assert.equal(h.turns.length, 0); assert.ok(STILL >= 5 && HOLD <= 250);
});
test('middle button: a quick click is an order about what was under it, not the wheel; a turn or a long press is none', () => {
  let h = hand(); h.down(); h.wait(100); h.move(2, 1); h.up(); h.wait(500); assert.deepEqual(h.log, [['click', { x: 500, z: 400 }]]); assert.equal(h.turns.length, 0);
  h = hand(); h.down(); h.wait(HOLD + 60); h.up(); assert.deepEqual(h.log.map(l => l[0]), ['open', 'cancel', 'click'], 'a slow finger: the wheel had only just come up');
  h = hand(); h.down(); h.wait(QUICK + 50); h.up(); assert.deepEqual(h.log.map(l => l[0]), ['open', 'release']);
  h = hand(); h.down(); h.move(30); h.up(); assert.deepEqual(h.log, [], 'the camera\'s');
  h = hand({ can: false }); h.down(); h.wait(80); h.up(); assert.deepEqual(h.log, []);
  h = hand({ locked: true }); h.down(); h.wait(90); h.up(); assert.deepEqual(h.log.map(l => l[0]), ['open', 'cancel', 'click']); assert.deepEqual(h.log.at(-1)[1], { x: 800, z: 450 });
});
test('middle button: losing the window cancels, and where the wheel may not open it only turns', () => {
  let h = hand(); h.down(); h.wait(400); h.fire('blur'); assert.deepEqual(h.log.at(-1), ['cancel']); h = hand(); h.down(); h.wait(400); h.move(9, 0, 0); assert.deepEqual(h.log.at(-1), ['cancel'], 'let go outside the window');
  h = hand(); h.down(); h.wait(400); h.wheel.on = false; h.move(40); h.move(10); assert.equal(h.turns.length, 0, 'after Esc the rest of the press turns nothing'); h.up(); h.down(); h.move(40); assert.equal(h.turns.length, 1);
  h = hand({ can: false }); h.down(); h.wait(500); h.move(30); h.move(10); assert.deepEqual(h.log, []); assert.ok(h.turns.length);
});
test('with the pointer taken the wheel opens at once, at the crosshair, and the view stays', () => {
  const h = hand({ locked: true }); h.move(10, 0, 0); assert.equal(h.turns.length, 1); h.down(); assert.deepEqual(h.log[0].slice(0, 3), ['open', 800, 450]); h.move(40); assert.equal(h.turns.length, 1); h.up(); assert.deepEqual(h.log.at(-1), ['release']); h.move(10, 0, 0); assert.equal(h.turns.length, 2);
});

// ---- marks
test('one attack mark, several to hold, and one mark an enemy', () => {
  const R = rig({ foes: [[10, 0], [12, 0], [14, 0]] }), [a, b, c] = R.mobs, k = e => R.O.of(e)?.kind || null;
  R.give('attack', { foe: a }); R.give('attack', { foe: b }); assert.deepEqual([k(a), k(b)], [null, 'attack']); R.G.time += 9;
  R.give('cc', { foe: a }); R.give('cc', { foe: c }); assert.deepEqual([k(a), k(b), k(c)], ['cc', 'attack', 'cc']); R.give('leave', { foe: b }); assert.equal(k(b), 'leave'); assert.equal(R.O.marks.length, 3);
  R.G.time += 9; R.give('interrupt', { foe: a }); assert.deepEqual(R.O.of(a), { kind: 'cc', stop: true }); R.give('clear', { foe: a }); assert.equal(R.O.of(a), null); assert.equal(R.O.marks.length, 2); R.give('clear', {}); assert.equal(R.O.marks.length, 0);
  assert.equal(R.G.target, null, 'your own target is left alone'); assert.equal(R.hero.autoTarget ?? null, null);
});
test('marks go with death, the walk home, the zone and the group; a spot fades', () => {
  const R = rig({ team: ['butcher'], foes: [[10, 0], [12, 0]] }), [a, b] = R.mobs;
  R.give('attack', { foe: a }); C.slay(R.w, a, R.hero); R.run(0.1); assert.equal(R.O.marks.length, 0); assert.ok(R.sent.some(m => m.o === 'clear' && m.q === 1 && m.k === 'c:0.0'), 'the others are told');
  R.give('leave', { foe: b }); b.evading = true; R.run(0.1); assert.equal(R.O.marks.length, 0); b.evading = false;
  R.give('leave', { foe: b }); R.G.zoneId = 'elsewhere'; R.run(0.1); assert.equal(R.O.marks.length, 0); R.G.zoneId = 'z'; R.run(0.1); R.G.time += 9;
  R.give('leave', { foe: b }); R.G.party.length = 1; R.run(0.1); assert.equal(R.O.marks.length, 0);
  R.give('gather', { x: 3, z: 4 }); assert.equal(R.O.spots.length, 1); R.G.time += RULES.ground + 1; R.O.tick(); assert.equal(R.O.spots.length, 0);
});
test('alone it works too, and says so without a group', () => {
  const R = rig(); for (const s of SLICES) { if (s.own) continue; R.G.time += 5; assert.equal(R.give(s.id, { foe: R.mobs[0], x: 1, z: 1 }).ok, true, s.id); R.run(0.3); } assert.deepEqual(R.lines, []); assert.ok(R.said.includes(`Attack ${orderText('attack', { foe: 'the ' + RAT.name }).slice(7)}.`), R.said.join('|'));
  assert.equal(R.give('attack', {}).ok, false); assert.equal(R.give('attack', { foe: R.hero }).ok, false); assert.equal(R.give('gather', {}).ok, false); assert.equal(R.give('nonsense', {}).ok, false);
});

// ---- the channel
test('only a whole order is read', () => {
  assert.ok(readOrder(msg('attack')));
  for (const bad of [null, 5, 'attack', {}, msg('attack', { v: 2 }), msg('explode'), msg('constructor'), msg('__proto__'), msg('attack', { k: null }), msg('attack', { k: '<img src=x>' }), msg('attack', { k: 'c'.repeat(99) }), msg('attack', { c: 7 }), msg('attack', { s: 'a b' }), msg('attack', { i: -1 }), msg('attack', { i: 1.5 }), msg('gather', { x: 'a', z: 1 }), msg('gather', { x: 1e9, z: 1 }), msg('gather', { x: NaN, z: 1 }), msg('defend'), msg('defend', { f: '<b>' }), msg('back', { q: 1 })]) assert.equal(readOrder(bad), null, JSON.stringify(bad));
  const o = readOrder(msg('attack', { text: 'boo', a: 1e9, m: '<b>x</b>' })); assert.equal(o.text, undefined); assert.equal(o.age, 3600); assert.equal(o.mon, null);
  const b = bucket([2, 1]); assert.deepEqual([b(0), b(0), b(0), b(1), b(1)], [true, true, false, true, false]);
});
test('from your own group only, not from somebody you ignore, not too many, and none twice', () => {
  const R = rig({ group: { bob: 'Bob' } });
  assert.equal(R.O.hear(msg('attack', { c: 'eve' })), false); assert.equal(R.O.hear(msg('attack', { c: 'me' })), false); assert.equal(R.O.marks.length, 0);
  const m = msg('cc'); assert.equal(R.O.hear(m), true); assert.equal(R.O.of(R.mobs[0]).kind, 'cc'); assert.deepEqual(R.lines, [`Bob: crowd control the ${RAT.name}.`]); assert.equal(R.O.hear(m), false);
  let n = 0; for (let i = 0; i < 40; i++) n += R.O.hear(msg('attack')) ? 1 : 0; assert.ok(n <= RULES.loud[0], 'took ' + n);
  const Q = rig({ group: { bob: 'Bob' } }); Q.O.plug({ me: () => 'me', channel: () => null, inGroup: () => true, ignores: () => true, name: () => 'Bob' }); assert.equal(Q.O.hear(msg('attack')), false);
});
test('two games in one group show the same marks, also to one who comes late', () => {
  const A = rig({ me: 'ann', group: { bob: 'Bob' }, foes: [[10, 0], [12, 0]] }), B = rig({ me: 'bob', group: { ann: 'Ann' }, foes: [[10, 0], [12, 0]] }), pass = () => { for (const m of A.sent.splice(0)) B.O.hear(m); for (const m of B.sent.splice(0)) A.O.hear(m); };
  A.give('attack', { foe: A.mobs[0] }); B.give('cc', { foe: B.mobs[1] }); pass();
  for (const R of [A, B]) assert.deepEqual(R.mobs.map(e => R.O.of(e)?.kind), ['attack', 'cc']); assert.ok(B.lines.includes(`Ann: attack the ${RAT.name}.`)); assert.ok(A.lines.includes(`Bob: crowd control the ${RAT.name}.`));
  const L = rig({ me: 'bob', group: { ann: 'Ann' }, foes: [[10, 0], [12, 0]] }); A.run(RULES.again + 0.5); for (const m of A.sent.splice(0)) L.O.hear(m); assert.equal(L.O.of(L.mobs[0])?.kind, 'attack'); assert.deepEqual(L.lines, [], 'quietly');
  A.G.time += 5; A.give('clear', {}); pass(); assert.equal(B.O.marks.length, 0);
});
test('an older attack mark does not push out a newer one, and marks of somebody who left go', () => {
  const R = rig({ group: { bob: 'Bob' }, foes: [[10, 0], [12, 0]] }); R.give('attack', { foe: R.mobs[1] }); R.O.hear(msg('attack', { q: 1, a: 30 })); assert.equal(R.O.of(R.mobs[1])?.kind, 'attack'); assert.equal(R.O.of(R.mobs[0]), null);
  R.G.time += 5; R.O.hear(msg('leave')); assert.equal(R.O.of(R.mobs[0])?.kind, 'leave'); R.O.plug({ me: () => 'me', channel: () => null, inGroup: () => false, name: () => null }); R.run(0.1); assert.equal(R.O.of(R.mobs[0]), null); assert.equal(R.O.of(R.mobs[1])?.kind, 'attack');
});
test('somewhere else: a line, no mark. And nothing is sent about agents or what only you can see', () => {
  const R = rig({ group: { bob: 'Bob' } }); assert.equal(R.O.hear(msg('attack', { s: 'f:far' })), true); assert.equal(R.O.marks.length, 0); assert.match(R.lines[0], /somewhere else/);
  assert.equal(keyOf({ agentId: 'ag7' }), null); const e = R.mobs[0]; e.spawn = null; R.give('attack', { foe: e }); assert.equal(R.O.of(e).kind, 'attack'); R.give('defend', { friend: { id: 'ag7' } }); assert.equal(R.sent.filter(m => m.o === 'attack').length, 0); assert.ok(!JSON.stringify(R.sent).includes('ag7'));
});

// ---- the companions
test('without an order nothing about them changes', () => { const R = rig({ team: ['mender'] }), opts = { leader: R.hero, target: null }; assert.equal(R.O.guide(R.pals[0], opts, DT, () => { }), opts); });
test('they go for the attack mark, whatever you fight', () => {
  const R = rig({ team: ['butcher', 'hexer', 'stocker'], foes: [[8, 0], [12, 4]] }), [a, b] = R.mobs; R.G.fight = a; R.run(2); assert.ok(R.pals.some(p => p.autoTarget === a.id)); R.give('attack', { foe: b }); R.run(3); for (const p of R.pals) assert.equal(p.autoTarget, b.id, p.name);
});
test('one of them holds what is marked, keeps holding it, and no blow of theirs wakes it', () => {
  const R = rig({ team: ['auditor', 'butcher', 'hexer', 'stocker'], foes: [[8, 0], [9, 2]] }), [a, b] = R.mobs; b.autoTarget = R.hero.id; a.autoTarget = R.hero.id;
  R.give('attack', { foe: a }); R.give('cc', { foe: b }); let held = 0, n = 0, broken = 0; const hp = b.hp;
  R.run(20, i => { if (i * DT < 2.5) return; n++; if (heldFor(R.w, b) > 0) held++; for (const f of R.w.fx) if (f.type === 'ccEnd' && f.id === b.id && f.why === 'broken') broken++; });
  assert.ok(held / n > 0.9, `held ${(100 * held / n).toFixed(0)}% of the time`); assert.equal(broken, 0); assert.equal(b.hp, hp); assert.ok(a.hp < a.maxHp); assert.ok(R.uses.some(u => u.by === R.pals[0].id && u.tgt === b.id && u.ab === 'glazed_over'));
});
test('two to hold and two who can: one each', () => {
  const R = rig({ team: ['auditor', 'mender'], foes: [[8, 0], [9, 4]] }); for (const e of R.mobs) R.give('cc', { foe: e }); R.run(4); for (const e of R.mobs) assert.ok(heldFor(R.w, e) > 0, e.id + ' runs free');
});
test('when one cannot, another does; when none can, one says so once', () => {
  const R = rig({ team: ['auditor', 'mender'] }), [a] = R.mobs, [x, m] = R.pals; for (const b of x.abilities) x.cooldowns[b.id] = R.w.t + 60; R.give('cc', { foe: a }); R.run(3); assert.ok(R.uses.some(u => u.by === m.id && u.ab === 'sticky_floor')); assert.deepEqual(R.lines.slice(1), []);
  const N = rig({ team: ['butcher', 'hexer'] }); N.give('cc', { foe: N.mobs[0] }); N.run(3); assert.deepEqual(N.lines.slice(1).map(l => l.split(': ')[1]), ['None of us can hold it.']);
  const D = rig({ team: ['auditor'] }); for (const b of D.pals[0].abilities) D.pals[0].cooldowns[b.id] = D.w.t + 12; D.give('cc', { foe: D.mobs[0] }); D.run(1); assert.match(D.lines[1], /I can in 1\d seconds/); D.run(14); assert.ok(heldFor(D.w, D.mobs[0]) > 0, 'and then does it');
  const I = rig({ team: ['auditor'] }); I.mobs[0].ccResist = { mez: 0, root: 0, stun: 0, fear: 0 }; I.give('cc', { foe: I.mobs[0] }); I.run(1); assert.match(I.lines[1], /shrugs/);
  const L = rig({ team: ['auditor'], foes: [[80, 0]] }); L.give('attack', { foe: L.mobs[0] }); L.run(1); assert.match(L.lines[1], /too far/); assert.ok(Math.abs(L.pals[0].x) < 5);
});
test('what is to be left alone is left alone, also when you hit it, and by what spills over', () => {
  const R = rig({ team: ['butcher', 'stocker', 'auditor'], foes: [[8, 0], [9, 1]] }), [a, b] = R.mobs; a.autoTarget = b.autoTarget = R.hero.id; R.G.fight = b; const hp = b.hp;
  R.give('leave', { foe: b }); R.run(12); assert.equal(b.hp, hp); assert.ok(a.hp < a.maxHp, 'the other one is fair game'); assert.ok(!R.uses.some(u => u.tgt === b.id));
});
test('no tank takes off a friend what is to be left alone', () => {
  const R = rig({ team: ['bouncer', 'hexer'], foes: [[8, 0]] }), [b] = R.mobs; b.autoTarget = R.pals[1].id; R.give('leave', { foe: b }); R.run(5); assert.ok(!R.uses.some(u => u.tgt === b.id)); R.G.time += 5; R.give('clear', {}); b.autoTarget = R.pals[1].id; R.run(3); assert.ok(R.uses.some(u => u.tgt === b.id && u.ab === 'not_on_the_list'), 'without the mark they do');
});
test("a wrangler's cart keeps off it too, and yours is not asked", () => {
  const R = rig({ team: ['wrangler'], foes: [[6, 0], [7, 2]] }), [a, b] = R.mobs; a.autoTarget = b.autoTarget = R.pals[0].id; R.give('leave', { foe: b }); const hp = b.hp; R.run(14); const pet = R.w.ents.find(e => e.isPet); assert.ok(pet, 'a cart is out'); assert.equal(b.hp, hp); assert.ok(a.hp < a.maxHp);
  assert.equal(R.w.spare({ ownerId: R.hero.id }, b), false);
});
test('a cast is stopped', () => {
  for (const cls of ['bouncer', 'shift_lead', 'auditor']) {
    const R = rig({ team: [cls, 'hexer'], foes: [[14, 0]] }), [a] = R.mobs; R.give('interrupt', { foe: a }); R.run(4); a.casting = { ab: { id: 'big', name: 'Big', cast: 3, cooldown: 1, target: 'self', spell: true, steady: true }, targetId: a.id, endsAt: R.w.t + 3 };
    let when = null; const t0 = R.w.t; R.run(2.5, () => { if (when == null && !a.casting) when = R.w.t - t0; }); assert.ok(when != null && when < 2, `${cls}: ${when}`); assert.equal(R.O.calls.size, 0);
  }
  const N = rig({ team: ['hexer'] }); N.give('interrupt', { foe: N.mobs[0] }); N.run(1); assert.match(N.lines[1], /None of us can interrupt/);
});
test('defend: they stand by them, take off who is on them, and heal them first', () => {
  const R = rig({ team: ['bouncer', 'mender', 'hexer'], foes: [[6, 0], [6, 8]] }), [a, b] = R.mobs, [tank, healer, frail] = R.pals; R.G.fight = a; b.autoTarget = frail.id; frail.hp = frail.maxHp * 0.8;
  R.give('defend', { friend: { id: frail.partyId, name: frail.name } }); assert.match(R.lines[0], /defend Pal hexer/); R.run(4); assert.ok(R.uses.some(u => u.by === tank.id && u.ab === 'not_on_the_list' && u.tgt === b.id), 'the taunt'); assert.ok(R.uses.some(u => u.by === healer.id && u.tgt === frail.id), 'the heal');
  const M = rig({ team: ['butcher'] }); M.give('defend', {}); assert.match(M.lines[0], /defend me/); assert.equal(M.O.guard.id, 'me');
});
test('gather: to the spot, spread out, and they hold it. Fall back: out of the fight and to you', () => {
  const R = rig({ team: ['butcher', 'stocker', 'mender'], foes: [[14, 0]] }), [a] = R.mobs; R.give('gather', { x: -10, z: 6 }); R.G.fight = a; R.run(6);
  for (const p of R.pals) assert.ok(Math.hypot(p.x + 10, p.z - 6) < 3, `${p.name} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`); assert.ok(C.dist(R.pals[0], R.pals[1]) > 0.5);
  R.G.time += 5; R.give('attack', { foe: a }); R.run(5); assert.ok(C.dist(R.pals[0], a) < 4, 'attack calls them off the spot'); R.give('back'); R.run(4); for (const p of R.pals) { assert.ok(C.dist(p, R.hero) < 4.5, p.name); assert.equal(p.autoTarget, null); } assert.equal(R.O.marks.length, 0);
});
test('a quick click: on an enemy they attack it and you do nothing; on the ground you all go, and then they follow you again', () => {
  const R = rig({ team: ['butcher', 'stocker', 'mender'], foes: [[14, 0], [16, 4]] }), [a, b] = R.mobs, go = secs => R.run(secs, () => { const m = R.G.moveTo; if (!m) return; const d = Math.hypot(m.x - R.hero.x, m.z - R.hero.z), k = Math.min(1, 6 * DT / (d || 1)); R.hero.x += (m.x - R.hero.x) * k; R.hero.z += (m.z - R.hero.z) * k; if (d < 0.2) R.G.moveTo = null; });
  R.G.target = b; assert.equal(R.O.quick({ foe: a, x: 14, z: 0 }).ok, true); assert.equal(R.O.of(a).kind, 'attack'); assert.equal(R.O.of(b), null, 'not your target'); assert.equal(R.G.moveTo ?? null, null); assert.equal(R.hero.autoTarget ?? null, null); R.run(4); assert.ok(a.hp < a.maxHp); assert.equal(b.hp, b.maxHp);
  R.G.pending = { pickup: 1 }; assert.equal(R.O.quick({ x: -18, z: 6 }).ok, true); assert.deepEqual([R.G.moveTo, R.G.pending], [{ x: -18, z: 6 }, null]); assert.equal(R.O.of(a), null, 'the attack is called off'); assert.equal(R.sent.at(-2).o, 'clear'); assert.equal(R.O.rally.go, true); assert.ok(!('go' in R.sent.at(-1)), 'the others get the same message as ever');
  go(9); assert.ok(Math.hypot(R.hero.x + 18, R.hero.z - 6) < 0.5); for (const p of R.pals) assert.ok(Math.hypot(p.x + 18, p.z - 6) < 9, p.name); assert.equal(R.O.rally, null, 'there');
  for (const m of R.mobs) { m.alive = false; } R.O.wipe(); R.hero.x = -30; R.hero.z = 20; go(6); for (const p of R.pals) assert.ok(C.dist(p, R.hero) < 9, p.name + ' came along');
  const alone = rig(); assert.equal(alone.O.quick({ x: 5, z: 5 }).ok, true); assert.deepEqual(alone.G.moveTo, { x: 5, z: 5 }); assert.equal(alone.O.spots.length, 0, 'alone it is only a walk'); assert.equal(alone.O.quick({}).ok, false);
});
test('one sent somewhere is not fetched back as lost', () => { const R = rig({ team: ['butcher'] }); assert.equal(R.O.posted(R.pals[0]), false); R.give('gather', { x: 20, z: 20 }); assert.equal(R.O.posted(R.pals[0]), true); R.G.time += 5; R.give('back'); assert.equal(R.O.posted(R.pals[0]), false); });
test("your companions heed another player's marks in a shared dungeon only, and never walk off to them", () => {
  const f = rig({ team: ['butcher'], group: { bob: 'Bob' }, foes: [[10, 0]] }); f.O.hear(msg('attack')); f.run(2); assert.equal(f.O.of(f.mobs[0])?.kind, 'attack'); assert.equal(f.pals[0].autoTarget, null);
  const d = rig({ team: ['butcher'], group: { bob: 'Bob' }, mode: 'dungeon', sharing: true }); assert.equal(d.O.hear(msg('attack', { s: 'd:dun:run1', k: 'n:0' })), true); d.run(2); assert.equal(d.pals[0].autoTarget, d.mobs[0].id);
  d.O.hear(msg('gather', { s: 'd:dun:run1', x: -20, z: 0 })); d.run(1); assert.equal(d.O.rally, null); assert.equal(d.O.spots.length, 1);
});
test('what another client moves is not steered', () => { const R = rig({ team: ['butcher', 'hexer'], mode: 'dungeon' }); R.pals[1].puppet = true; R.give('attack', { foe: R.mobs[0] }); R.run(1); assert.ok(![...R.O.jobs.keys()].includes(R.pals[1].id)); });
test('slash commands', () => {
  const R = rig({ foes: [[10, 0]] }); R.G.target = R.mobs[0]; R.O.command('mark', 'cc'); assert.equal(R.O.of(R.mobs[0]).kind, 'cc'); R.O.command('mark', 'off'); assert.equal(R.O.of(R.mobs[0]), null); R.O.command('mark', 'purple'); assert.match(R.said.at(-1), /Mark it how/); R.O.command('gather'); assert.equal(R.O.spots.length, 1); R.O.command('mark', 'constructor'); assert.match(R.said.at(-1), /Mark it how/);
});
