// Healers bring the fallen back (js/raise.js): node --test tools/raise.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { attachRaise } from '../js/raise.js';
import { CLASSES, RAISES } from '../js/classes.js';
import * as D from '../js/data.js';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';

const DT = 1 / 30, run = (G, s) => { for (let i = 0; i < s / DT; i++) G.step(DT); };
async function game(cls, seed = 5) {
  const G = createGame({ seed }); await G.start({ name: 'Heal' + seed, race: 'hearthfolk', cls, ruleset: 'pve' });
  G.char.level = 12; F.refreshHero(G.hero, 12, G.char.equip); G.enter('field', { zone: 'millbrook_downs' });
  for (const e of G.world.ents) if (e.kind === 'monster') e.alive = false;
  if (G.stream) G.stream.update = () => {};
  const net = { list: [], sent: [], isOnline: () => false, fallen: () => net.list, sendRaise: m => net.sent.push(m), onRaise: f => { net.offer = f; } };
  const said = []; attachRaise(G, { say: m => said.push(m), refuse: m => said.push(m), net });
  return { G, net, said };
}
const skill = G => G.abilityList().findIndex(a => a.resurrect);

test('every healer class has a resurrection', () => {
  for (const c of Object.values(CLASSES).filter(c => c.roles.includes('healer'))) assert.ok(RAISES[c.id]?.resurrect, c.id);
  for (const r of Object.values(RAISES)) assert.deepEqual([r.resurrect.hpPct, r.cast, r.cooldown], [0.35, 6, 0]);
});

test('every resurrection has the same key of its own, and no number key sets it off', async () => {
  for (const cls of Object.values(CLASSES).filter(c => c.roles.includes('healer')).map(c => c.id)) {
    const { G } = await game(cls, 20 + cls.length), l = G.abilityList(), i = skill(G);
    assert.equal(l[i].key, 'skill8', cls); assert.equal(G.skillFor('skill8'), i); assert.equal(i, l.length - 1, 'last on the bar');
    for (let n = 1; n < 8; n++) assert.notEqual(G.skillFor('skill' + n), i, cls + ' ' + n);
    G.party.push({ id: 'friend' });      // in company the Greeter's chime goes, and the bar moves up
    for (let n = 1; n < 8; n++) assert.notEqual(G.skillFor('skill' + n), skill(G), cls + ' in company ' + n);
  }
  const { G } = await game('mender', 31);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(n => G.abilityList()[G.skillFor('skill' + n)].id), ['snack_break', 'sticky_floor', 'quick_bite', 'slow_cooker', 'sanitize', 'family_pack']);
  G.char.level = 9; assert.equal(skill(G), -1, 'not before level 10'); G.char.level = 10; assert.equal(skill(G), 6);
  const b = await game('bouncer', 32); assert.equal(b.G.cast(b.G.skillFor('skill8')).ok, false, 'nothing for the others');
});

for (const cls of ['mender', 'greeter']) test(cls + ' calls a ghost back by its body, out in the field', async () => {
  const { G, net, said } = await game(cls, cls.length), h = G.hero, i = skill(G);
  assert.ok(i >= 0 && h.abilities.some(a => a.resurrect));
  assert.equal(G.cast(i).ok, false); assert.equal(h.res.cur, h.res.max, 'nobody there: nothing spent');
  net.list = [{ id: 'far', name: 'Far', body: { zone: G.zoneId, x: h.x + 40, z: h.z }, ghost: { zone: G.zoneId, x: h.x + 40, z: h.z } }];
  assert.equal(G.cast(i).ok, false, 'too far off');
  net.list.push({ id: 'bob', name: 'Bob', body: { zone: G.zoneId, x: h.x + 10, z: h.z }, ghost: { zone: 'town', x: 0, z: 0 } });
  assert.ok(G.cast(i).ok); assert.equal(h.casting.ab.resurrect.hpPct, 0.35);
  run(G, 5); assert.equal(net.sent.length, 0); run(G, 1.5);
  assert.deepEqual(net.sent.map(m => [m.to, m.zone]), [['bob', G.zoneId]]);
  net.list.push({ id: 'cy', name: 'Cy', body: { zone: G.zoneId, x: h.x + 12, z: h.z }, ghost: { zone: 'town', x: 0, z: 0 } });
  h.res.cur = h.res.max; run(G, 2); assert.ok(G.cast(i).ok, 'again at once'); run(G, 6.5);
  assert.deepEqual(net.sent.map(m => m.to), ['bob', 'cy'], 'and for the one who has not been called yet');
});

test('the fallen says yes and stands up at the body with everything back; elsewhere at the healer', async () => {
  for (const near of [true, false]) {
    const { G, net } = await game('bouncer', near ? 8 : 9); let h = G.hero;
    G.char.bag.slots.fill(null); G.give(D.makeGood('mimic_teeth', 2));
    h.x = 200; h.z = -150; h.hp = 1; h.mitigation = 0;
    const foe = F.makeMonster(G.world, Object.values(D.MONSTERS)[0], { x: 201, z: -150, level: 1 });
    C.dealDamage(G.world, foe, h, 1e6, { direct: false }); foe.alive = false; G.step(DT);
    assert.ok(G.char.ghost);
    net.offer({ id: 'x', name: 'Thief', cls: 'butcher', zone: G.zoneId, x: 0, z: 0 }); assert.equal(G.raiseOffer, null, 'only a healer');
    const at = near ? [206, -150] : [120, 60];
    net.offer({ id: 'a', name: 'Ann', cls: 'greeter', zone: G.zoneId, x: at[0], z: at[1] }); assert.equal(G.raiseOffer.from, 'Ann');
    assert.ok((await G.acceptRaise()).ok);
    h = G.hero;      // waking made a new one
    assert.ok(!G.char.ghost && !h.ghost && h.alive); assert.ok(Math.abs(h.hp / h.maxHp - 0.35) < 0.02, `${near} ${h.hp}/${h.maxHp} ${G.mode}`);
    assert.ok(Math.hypot(h.x - (near ? 200 : 120), h.z - (near ? -150 : 60)) < 1);
    assert.equal(G.bodies().length, near ? 0 : 1); assert.equal(G.char.bag.slots.some(s => s?.id === 'mimic_teeth'), near);
    assert.equal(G.raiseOffer, null);
  }
});

test('an offer runs out, and coming alive by yourself ends it', async () => {
  const { G, net } = await game('bouncer', 11);
  G.becomeGhost({ zone: G.zoneId, x: 1, z: 1 }); G.ghostWoke();
  const o = { id: 'a', name: 'Ann', cls: 'mender', zone: G.zoneId, x: 0, z: 0 };
  net.offer(o); G.raiseOffer.until = Date.now() - 1; G.step(DT); assert.equal(G.raiseOffer, null);
  net.offer(o); G.comeAlive(); G.step(DT); assert.equal(G.raiseOffer, null);
  net.offer(o); assert.equal(G.raiseOffer, null, 'the living are left alone');
});

test('Slow Cooker heals over time and then stops, and a companion gives it to the hurt', async () => {
  // the same healer twice, with the pot and without: the difference is the skill's, whatever they get back by themselves
  const heal = async on => { const { G } = await game('mender', 41), h = G.hero; h.maxHp = 4000; h.hp = 200; h.res.cur = h.res.max; if (on) assert.ok(G.cast(G.skillFor('skill4')).ok); const at = [h.hp]; for (const secs of [1, 5, 7, 4]) { run(G, secs); at.push(h.hp); } return { at, h, G }; };
  const a = await heal(true), b = await heal(false), d = a.at.map((x, k) => x - b.at[k]);
  assert.ok(d[0] === 0 && d[1] > 5 && d[2] > d[1] * 3 && d[3] > d[2], 'bit by bit: ' + d); assert.ok(d[3] > 100, 'worth its mana: ' + d); assert.ok(Math.abs(d[4] - d[3]) < 2, 'and it ends: ' + d); assert.ok(!a.h.auras.some(x => x.key === 'slow_cooker'));
  const { G, h } = a, w = G.world, pal = (name, cls, dx) => F.makeHero(w, cls, { x: h.x + dx, z: h.z, name, level: 12, kind: 'ally', equip: {} }), m = pal('Oona', 'mender', 1), t = pal('Pim', 'bouncer', 2), move = () => {};
  m.team = t.team = h.team; h.hp = h.maxHp; t.hp = t.maxHp * 0.85; for (let k = 0; k < 90 && !t.auras.some(x => x.key === 'slow_cooker'); k++) { F.stepCompanion(w, m, DT, move, { leader: h }); F.stepWorld(w, DT); }
  assert.ok(t.auras.some(x => x.key === 'slow_cooker' && x.src === m.id), 'the companion fed the hurt one'); assert.ok(!m.auras.some(x => x.key === 'slow_cooker'), 'and not themself');
});
