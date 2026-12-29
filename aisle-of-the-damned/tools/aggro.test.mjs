// Whose way a monster may go (js/threat.js may, near): only somebody who did something to it, or who is inside its own aggro
// distance. The same for the hero, other players, companions, agents and pets. How it plays out: tools/aggro-sim.mjs.
//   node --test tools/aggro.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';
import { MONSTER } from '../js/world.js';
import { threatOf } from '../js/threat.js';
import { createGame } from '../js/game.js';
import { watch } from './aggro-sim.mjs';

const move = (e, dx, dz) => { e.x += dx; e.z += dz; };
const world = () => F.newWorld({ seed: 5 });
const man = (w, cls, x, z, kind = 'player') => { const e = F.makeHero(w, cls, { level: 20, x, z }); e.kind = kind; return e; };
const mob = (w, x = 0, z = 0, o = {}) => F.makeMonster(w, MONSTER.weevil_rat, { x, z, level: 20, hp: 60000, ...o });
const hit = (w, a, m, v = 50) => C.dealDamage(w, a, m, v, { fixed: true });
const think = (w, ...l) => { w.t += 0.05; w._grid = null; for (const m of l) F.stepMonster(w, m, 0.05, move); };
const KINDS = ['player', 'ally', 'agent'];

test('1: it notices somebody inside its own aggro distance and nobody farther, whoever they are', () => {
  for (const kind of KINDS) for (const aggro of [5.5, 7.5, 9]) {
    const w = world(), m = mob(w), a = man(w, 'hexer', 0, aggro + 0.3, kind); m.aggroR = aggro;
    think(w, m); assert.equal(m.autoTarget, null, `${kind} at ${aggro} + 0.3`); a.z = aggro - 0.3; think(w, m); assert.equal(m.autoTarget, a.id);
  }
});
test('2, 4: when the one it fights dies, vanishes or hides, a friend of theirs farther off is left alone, and it goes home', () => {
  for (const kind of KINDS) for (const how of ['dies', 'gone', 'hides']) {
    const w = world(), m = mob(w), a = man(w, 'butcher', 0, 2, kind), hero = man(w, 'hexer', 0, 14); hit(w, a, m); think(w, m); assert.equal(m.autoTarget, a.id); m.x = 5;
    if (how === 'dies') C.slay(w, a, m); else if (how === 'gone') F.prune(w, e => e !== a); else { C.lose(w, a); a.stealthed = true; a.z = 60; }
    for (let i = 0; i < 100; i++) think(w, m); assert.equal(m.autoTarget, null, `${kind} ${how}`); assert.ok(Math.abs(m.x) < 1.6 && !m.evading, 'home on foot');
    assert.ok(hero.alive);
  }
});
test('2, 4: it goes on to the next who did hit it, from any reach, as long as the leash allows', () => {
  const w = world(), m = mob(w), tank = man(w, 'bouncer', 0, 2), bow = man(w, 'hexer', 0, 20), idle = man(w, 'mender', 0, 12); hit(w, tank, m); hit(w, bow, m, 5); think(w, m); assert.equal(m.autoTarget, tank.id);
  C.slay(w, tank, m); think(w, m); assert.equal(m.autoTarget, bow.id); assert.ok(idle.alive);
  const w2 = world(), n = mob(w2), t2 = man(w2, 'bouncer', 0, 2), b2 = man(w2, 'hexer', 0, 20); hit(w2, t2, n); hit(w2, b2, n, 5); think(w2, n); b2.z = 43; C.slay(w2, t2, n); think(w2, n); assert.equal(n.autoTarget, null, 'out past its leash');
});
test('2: whoever controls a monster that is in a fight counts as well; one at peace is not drawn by it', () => {
  const w = world(), m = mob(w), a = man(w, 'butcher', 0, 2), b = man(w, 'hexer', 0, 15); C.applyCC(w, b, m, { kind: 'snare', duration: 3, slow: 0.3 }); assert.equal(threatOf(m, b), 0);
  hit(w, a, m); think(w, m); assert.equal(m.autoTarget, a.id); C.applyCC(w, b, m, { kind: 'snare', duration: 3, slow: 0.3 }); assert.ok(threatOf(m, b) > 0); think(w, m); assert.equal(m.autoTarget, a.id);
  C.slay(w, a, m); think(w, m); assert.equal(m.autoTarget, b.id);
});
test('3: healing draws it only from inside its aggro distance, and stops counting when the healer walks out', () => {
  const heal = (z, back) => { const w = world(), m = mob(w), a = man(w, 'butcher', 0, 2), b = man(w, 'mender', 0, z); hit(w, a, m, 1); think(w, m); a.hp -= 2000; for (let i = 0; i < 40; i++) C.heal(w, b, a, 60); if (back) b.z = back; think(w, m); return [m.autoTarget === b.id, threatOf(m, b)]; };
  assert.deepEqual(heal(12), [false, 0]); const [on, v] = heal(8); assert.ok(on && v > 0); assert.equal(heal(8, 14)[0], false);
});
test('7: a tank keeps those round it, but one it never touched and that would not notice it stays with whom it fights', () => {
  const w = world(), a = mob(w), b = mob(w, 6.4), eye = mob(w, 3), tank = man(w, 'butcher', 0, 0.5), mate = man(w, 'mender', 6.4, 2); b.aggroR = 5.5; b.autoTarget = eye.autoTarget = mate.id;
  hit(w, tank, a, 500); assert.equal(threatOf(b, tank), 0); assert.ok(threatOf(eye, tank) > 0); think(w, b, eye); assert.equal(b.autoTarget, mate.id); assert.equal(eye.autoTarget, tank.id);
});
test('5: the camp helps from close by; one that is far off or on its way home does not, and does not come back for you once there', () => {
  const w = world(), pack = [[0, 0], [2, 0], [0, -3], [15, 0], [6, -8]].map(([x, z]) => mob(w, x, z, { camp: 7 })), [m, a, b, far, tired] = pack, hero = man(w, 'hexer', -8.5, 0);
  tired.home = [6, -30]; tired.evading = true; think(w, m); assert.equal(m.autoTarget, hero.id); assert.deepEqual([a, b].map(x => x.autoTarget), [hero.id, hero.id]); assert.equal(far.autoTarget, null); assert.equal(tired.autoTarget, null);
  hero.x = -500; for (let i = 0; i < 400 && tired.evading; i++) think(w, tired); think(w, tired); assert.ok(!tired.evading && tired.autoTarget == null);
});
test('5: a taunt does not hold one that is walking home either', () => {
  const w = world(), m = mob(w), t = man(w, 'bouncer', 0, 3); hit(w, t, m); think(w, m); m.x = 60; think(w, m); assert.ok(m.evading); t.x = 58; F.cast(w, t, 'not_on_the_list', m.id); assert.equal(m.autoTarget, null);
});
test('6: a pet that is fetched to its owner leaves its fight behind; so does whoever rides off', () => {
  const w = world(), h = man(w, 'wrangler', 0, 0); assert.ok(F.cast(w, h, 'call_the_cart').ok); for (let i = 0; i < 60; i++) F.stepWorld(w, 0.05); const pet = C.byId(w, h.petId), m = mob(w, 60, 0);
  pet.x = 58; pet.z = 0; hit(w, pet, m); think(w, m); assert.equal(m.autoTarget, pet.id); C.petCommand(w, h, 'passive'); C.petCommand(w, h, 'follow'); F.stepWorld(w, 0.05); assert.ok(F.dist(pet, h) < 5, 'fetched'); think(w, m); assert.equal(m.autoTarget, null);
  const r = man(w, 'hexer', 60, 5); hit(w, r, m); think(w, m); assert.equal(m.autoTarget, r.id); r.calm = true; r.x = 80; think(w, m); assert.equal(m.autoTarget, null);
});
test('4: a taunt lets go as well when the taunter is taken away', () => {
  const w = world(), m = mob(w), t = man(w, 'bouncer', 0, 3); assert.ok(F.cast(w, t, 'not_on_the_list', m.id).ok); think(w, m); assert.equal(m.autoTarget, t.id);
  C.lose(w, t); t.z = 60; think(w, m); assert.equal(m.autoTarget, null);
});

test('a healer too far off to be noticed still had a hand in the kill (js/growth.js), and is never gone for', () => {
  const w = world(), m = mob(w), a = man(w, 'butcher', 0, 2), b = man(w, 'mender', 0, 12, 'agent'); hit(w, a, m, 1); think(w, m); a.hp -= 500; C.heal(w, b, a, 60);
  assert.ok(m.threat.has(b.id)); assert.equal(threatOf(m, b), 0); C.slay(w, a, m); think(w, m); assert.equal(m.autoTarget, null);
});

// ---------------------------------------------------------------- the real game
let clock = 1.8e9;
async function game({ zone = 'furrowfield', level = 4, agents = true, ruleset = 'pve', cls = 'hexer', at = [0, 200] } = {}) {
  const G = createGame({ seed: 5 }); G.agents.now = () => clock; await G.start({ name: 'Tess', race: 'hearthfolk', cls, ruleset, agents }); G.popup = null; G.char.level = level; G.rebuildHero(); G.enter('field', { zone }); G.popup = null;
  [G.hero.x, G.hero.z] = at; const S = watch(G), run = (secs, each) => { for (let t = 0; t < secs; t += 0.05) { clock += 0.05; G.hero.hp = G.hero.maxHp; G.step(0.05); S.each(0.05); each?.(); } };
  return { G, S, run };
}
const clear = G => { for (const e of G.world.ents) if (e.kind === 'monster') { e.alive = false; e.despawn = true; } if (G.stream) G.stream.update = () => {}; G.respawns = []; if (G.folk) G.folk.guards.length = 0; };
const stranger = (G, x, z, kind = 'agent') => { const e = F.makeHero(G.world, 'butcher', { level: 8, x, z, name: 'Bram', kind }); if (kind === 'agent') e.agentId = 'test'; return e; };

test('the cause: the halves of a slime go for whoever it was after, not for the hero of this browser', async () => {
  const { G, run } = await game(); run(1); clear(G); const h = G.hero, slime = () => F.makeMonster(G.world, MONSTER.crumb_slime, { x: h.x + 40, z: h.z, level: 3 }), halves = () => G.world.ents.filter(e => e.isSplit && e.alive);
  const a = stranger(G, h.x + 42, h.z); let m = slime(); C.dealDamage(G.world, a, m, 5, { fixed: true }); run(0.1); assert.equal(m.autoTarget, a.id); const kills = G.char.kills, xp = G.char.xp;
  C.slay(G.world, m, a); run(0.1); assert.equal(halves().length, 2); assert.ok(halves().every(x => x.autoTarget === a.id)); assert.deepEqual([G.char.kills, G.char.xp], [kills, xp], 'the kill was theirs, as ever');
  a.alive = false; run(3); assert.ok(halves().every(x => x.autoTarget == null), 'and with nobody left they stay where they are'); clear(G); run(0.1);
  m = slime(); C.dealDamage(G.world, h, m, 1e5, { fixed: true }); run(0.1); assert.equal(halves().length, 2); assert.ok(halves().every(x => x.autoTarget === h.id), 'shot by you from afar: they are yours');
});
test('an agent that dies, disappears or is asked along in the middle of a fight leaves nothing on you', async () => {
  for (const how of ['dies', 'leaves', 'invited']) {
    const { G, S, run } = await game({ level: 5 }), h = G.hero; let q = null; G.social = { heard() {}, ignores: () => false };
    for (let i = 0; i < 300 && !q; i++) { run(2); q = G.agents.debug().recs.find(o => o.on && o.shown && o.line && o.place.zone === G.zoneId && o.place.part === 'roads' && o.pos?.hunt && !o.leaveAt && Math.abs(o.a.level - 5) <= 4); }
    assert.ok(q); [h.x, h.z] = [q.pos.x + 20, q.pos.z]; run(1.5); clear(G); assert.ok(q.ent?.alive); const e = q.ent; [h.x, h.z] = [e.x + 20, e.z];
    const m = F.makeMonster(G.world, MONSTER.weevil_rat, { x: e.x - 2, z: e.z, level: 4, hp: 9000 }); C.dealDamage(G.world, e, m, 5, { fixed: true }); run(0.2); assert.equal(m.autoTarget, e.id, how); S.turns.length = 0;
    if (how === 'dies') C.slay(G.world, e, m); else if (how === 'leaves') F.prune(G.world, x => x !== e); else { h.lastCombatAt = -99; G.invite({ id: q.a.id, name: q.a.name, agent: true }); }
    run(how === 'invited' ? 4 : 2, () => { h.lastCombatAt = -99; }); if (how === 'invited') assert.ok(G.party.some(p => p.id === q.a.id));
    assert.ok(!S.turns.some(t => t.who === 'hero'), how + JSON.stringify(S.turns)); assert.deepEqual(S.turns.filter(t => !t.ok), []);
  }
});
test('a member who is left behind and turns up at your side does not bring what it was fighting', async () => {
  const { G, run } = await game({ agents: false }); G.party.push({ id: 'm0', name: 'Mate', cls: 'butcher', level: 4 }); G.enter('field', { zone: 'furrowfield' }); run(0.5); clear(G); const h = G.hero, a = G.world.ents.find(e => e.kind === 'ally');
  a.x = h.x + 60; a.z = h.z; const m = F.makeMonster(G.world, MONSTER.weevil_rat, { x: a.x + 2, z: a.z, level: 4, hp: 9000 }); C.dealDamage(G.world, a, m, 5, { fixed: true }); run(0.3); assert.ok(F.dist(a, h) < 6, 'fetched'); run(3); assert.equal(m.autoTarget, null); assert.ok(F.dist(m, h) > 50);
});
test('minutes among agents: nobody comes for you unasked', async () => {
  const { G, S, run } = await game({ level: 3 }), h = G.hero; let q = null, n = 0;
  run(120, () => { if (n++ % 400 === 0) q = G.agents.debug().recs.find(o => o !== q && o.on && o.shown && !o.downUntil && o.place?.zone === G.zoneId && o.pos?.hunt); const p = q && (q.ent || q.pos); if (p && Math.hypot(p.x - h.x, p.z - h.z) > 22) { h.x = p.x + 15; h.z = p.z; } });
  assert.ok(S.turns.length > 5, `${S.turns.length} turns`); assert.deepEqual(S.turns.filter(t => !t.ok), []);
});
