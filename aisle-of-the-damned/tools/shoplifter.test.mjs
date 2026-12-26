import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { C, makeMonster, makeHero, newWorld } from '../js/fight.js';
import { MONSTER } from '../js/world.js';
import { CLASSES, hiddenVersion, otherVersion } from '../js/classes.js';
import { ATLAS } from '../js/ui-atlas.js';
import { KITS, SNEAK, AMBUSH, fieldBar, sneakMove, moveOf } from '../js/field-kits.js';
import { moveHint } from '../js/ui-pvp.js';
import { attachAutoRun } from '../js/autorun.js';
import { outdoorSurface } from '../js/nav.js';
import fs from 'node:fs';
const LOOKS = fs.readFileSync(new URL('../js/vfx-styles.js', import.meta.url), 'utf8');

const KIT = CLASSES.shoplifter.abilities, ENTER = 'five_finger_discount';
const at = id => KIT.findIndex(a => a.id === id);
// a level 25 Shoplifter with a target 2 m in front of it that looks away, out of combat
async function scene(gap = 2) {
  const g = createGame();
  await g.start({ name: 'Swipe', race: 'brassborn', cls: 'shoplifter', ruleset: 'pve' });
  g.char.level = 25; g.rebuildHero();
  const h = g.hero, t = makeMonster(g.world, MONSTER.steppe_jackal, { x: h.x, z: h.z - gap, level: 25 });
  t.face = Math.PI; t.hp = t.maxHp = 1e6; t.speed = 0; g.selectTarget(t);
  const wait = (s = 60) => { g.world.t += s; h.res.cur = 100; };
  return { g, h, t, wait, hide: () => { h.lastCombatAt = -999; assert.ok(g.cast(at(ENTER)).ok); wait(2); }, now: () => g.abilityList() };
}

test('every skill but the one that enters stealth has two versions: same key and id, own name, icon, text and cooldown', () => {
  for (const ab of KIT) {
    const h = hiddenVersion(ab);
    assert.equal(h !== ab, ab.id !== ENTER, ab.id);
    if (h === ab) { assert.equal(otherVersion(ab), ''); continue; }
    assert.equal(hiddenVersion(ab), h, 'one object, so versions compare with ===');
    assert.ok(h.id === ab.id && h.unlock === ab.unlock && h.open === ab && h.requires === 'stealth');
    assert.ok(h.name !== ab.name && (h.icon || h.id) !== (ab.icon || ab.id) && h.description !== ab.description);
    assert.ok(otherVersion(ab).includes(h.name) && otherVersion(h).includes(ab.name), 'each tooltip names the other version');
    assert.ok(ab.cooldown > 0 && h.cooldown > 0, ab.id + ' can be chained');
    for (const v of [ab, h]) {
      assert.ok((v.icon || v.id) === 'garrote' || ATLAS.ability.ids.includes(v.icon || v.id), v.name + ' has no picture');
      if (v.look) assert.ok(LOOKS.includes('  ' + v.look + ': {'), v.name + ' has no effect of its own');
    }
  }
});

test('the bar and the cast follow stealth, both versions share one cooldown, and stealth breaks only where it should', async () => {
  const s = await scene();
  const { g, h, wait, hide } = s;
  // tgtFar: Cut in Line needs no particular gap. keeps: still hidden afterwards
  const keeps = { backstab: false, sucker_punch: false, expired_goods: true, dodge_the_clerk: true, lost_in_the_crowd: true };
  for (const [id, stay] of Object.entries(keeps)) {
    const i = at(id);
    wait(); h.stealthed = false;
    assert.equal(s.now()[i], KIT[i]);
    hide();
    assert.equal(s.now()[i], hiddenVersion(KIT[i]));
    assert.equal(C.findAbility(h, id), hiddenVersion(KIT[i]));
    assert.ok(g.cast(i).ok, id + ' from stealth');
    assert.equal(h.stealthed, stay, id);
    assert.ok(Math.abs(C.cooldownLeft(g.world, h, id) - hiddenVersion(KIT[i]).cooldown) < 0.01);
    h.gcdUntil = 0; h.res.cur = 100; h.stealthed = false;
    assert.equal(g.cast(i).reason, 'cooldown', id + ': the open version waits as well');
    wait();
    assert.ok(g.cast(i).ok, id + ' in the open');
    assert.ok(Math.abs(C.cooldownLeft(g.world, h, id) - KIT[i].cooldown) < 0.01);
    h.gcdUntil = 0; h.res.cur = 100; h.stealthed = true;
    assert.equal(g.cast(i).reason, 'cooldown', id + ': and so does the stealth version');
  }
});

test('the renderer is told which version was used: its effect, animation and sound follow', async () => {
  for (const hidden of [false, true]) for (const id of ['backstab', 'sucker_punch', 'expired_goods', 'dodge_the_clerk', 'lost_in_the_crowd']) {
    const { g, h, wait } = await scene(); wait(); h.stealthed = hidden;
    const v = g.abilityList()[at(id)]; assert.ok(g.cast(at(id)).ok, v.name); g.step(1 / 60);
    const ev = g.world.fx.findLast(e => e.type === 'use' && e.id === h.id && e.ability === id);
    assert.equal(ev.look || ev.ability, v.look || id, v.name);
  }
});

test('no stealth while a monster has you as its target, however long ago the last blow was; a vanish still works', async () => {
  const { g, h, t, wait } = await scene(), enter = at(ENTER), quiet = () => { wait(); h.lastCombatAt = g.world.t - 60; h.stealthed = false; };
  const refused = () => { const cd = { ...h.cooldowns }, n = g.refusals, e = h.res.cur; assert.equal(g.cast(enter).reason, 'hunted'); assert.equal(h.stealthed, false); assert.deepEqual(h.cooldowns, cd); assert.equal(h.res.cur, e); assert.equal(g.refusals, n + 1); assert.equal(g.log.at(-1).msg, 'Something is after you'); };
  quiet(); t.autoTarget = h.id; h.lastCombatAt = g.world.t; refused();          // chased, in the fight
  quiet(); refused();                                                            // chased past the combat timer
  t.autoTarget = null; t.tauntedBy = h.id; t.tauntedUntil = g.world.t + 3; refused(); t.tauntedUntil = 0;
  t.autoTarget = h.id;
  t.evading = true; assert.ok(g.cast(enter).ok, 'one walking home'); t.evading = false;
  quiet(); t.alive = false; assert.ok(g.cast(enter).ok, 'a dead one'); t.alive = true;
  quiet(); t.autoTarget = null; assert.ok(g.cast(enter).ok, 'merely nearby');
  const pet = makeHero(g.world, 'wrangler', { x: h.x + 1, z: h.z, level: 25 }); pet.isPet = true; pet.ownerId = h.id;
  quiet(); t.autoTarget = pet.id; assert.ok(g.cast(enter).ok, 'after the pet, or a friend');
  quiet(); t.autoTarget = h.id; h.lastCombatAt = g.world.t; assert.ok(g.cast(at('lost_in_the_crowd')).ok);
  assert.ok(h.stealthed); assert.equal(t.autoTarget, null, 'it lost you'); assert.equal(C.hunted(g.world, h), false);
});

test('stealth costs a fifth of the pace: measured in the fields, a dungeon and a duel, by keys, click-to-move and auto-run', async () => {
  const DT = 1 / 60, SECS = 2, g = createGame({ seed: 7 });
  await g.start({ name: 'Swipe', race: 'brassborn', cls: 'shoplifter', ruleset: 'pvp' }); g.popup = null;
  const AUTO = attachAutoRun(g, { target: () => ({ kind: 'turnin', spot: 'npc', name: 'Marrow', questId: 'q', label: 'Marrow', x: goal.x, z: goal.z }) });
  let goal = null;
  const ways = {
    keys: (x, z) => { g.input.dx = x; g.input.dz = z; },
    click: (x, z) => { g.moveTo = { x: g.hero.x + x * 30, z: g.hero.z + z * 30 }; },
    'auto-run': (x, z) => { goal = { x: g.hero.x + x * 30, z: g.hero.z + z * 30 }; assert.ok(AUTO.start()); },
  };
  for (const place of ['field', 'dungeon', 'duel']) {
    if (place === 'field') g.enter('field', { zone: 'furrowfield' }); else if (place === 'dungeon') g.enter('dungeon', { dungeon: 'dun_root_cellar' }); else g.enter('duel');
    g.popup = null; assert.equal(g.mode, place);
    for (const e of g.world.ents) if (e !== g.hero) { if (e.kind === 'monster') e.alive = false; else { e.x += 60; e.speed = 0; } }
    if (g.stream) g.stream.update = () => {}; g.respawns = [];
    g.floor = null; g.world.canStand = outdoorSurface([], 300, 300, 0, {});      // open floor: this is about the pace
    const from = [g.hero.x = 0, g.hero.z = 0];
    const go = (way, hidden, half) => {
      const h = g.hero; [h.x, h.z] = from; h.stealthed = hidden; h.lastCombatAt = -999; h.auras = []; h.cc = {}; g.moveTo = null; g.input.dx = g.input.dz = 0;
      ways[way](1, 0); let mid = 0;
      for (let i = 0; i < SECS / DT; i++) { if (half && i === SECS / DT / 2) { mid = h.x; h.stealthed = false; } g.step(DT); assert.equal(h.stealthed, hidden && !(half && i >= SECS / DT / 2), place + ' ' + way); }
      AUTO.stop?.(); g.input.dx = 0; g.moveTo = null;
      return half ? h.x - mid : h.x;
    };
    for (const way of Object.keys(ways)) {
      const open = go(way, false), hidden = go(way, true), after = go(way, true, true);
      assert.ok(Math.abs(open - CLASSES.shoplifter.speed * SECS) < 0.4, `${place} ${way}: ${open.toFixed(2)} m in ${SECS} s`);
      assert.ok(Math.abs(hidden / open - 0.8) < 0.01, `${place} ${way}: ${(hidden / open).toFixed(3)} of the pace`);
      assert.ok(Math.abs(after - open / 2) < 0.12, place + ' ' + way + ': full pace from the step stealth ends');
    }
  }
});

test('stealth is ready the moment the fight is: the last monster dead, gone home or lost; players still cost 5 s', async () => {
  const { g, h, t } = await scene(), enter = at(ENTER), DT = 1 / 60;
  for (const e of g.world.ents) if (e.kind === 'monster' && e !== t) e.alive = false;
  if (g.stream) g.stream.update = () => {}; g.respawns = [];
  const rat = () => { const m = makeMonster(g.world, MONSTER.steppe_jackal, { x: h.x, z: h.z - 2, level: 5 }); m.basic = { ...m.basic, damage: 1 }; return m; };
  const blow = m => C.dealDamage(g.world, h, m, 1, { fixed: true, direct: true }), kill = m => C.dealDamage(g.world, h, m, 1e9, { fixed: true, direct: true });
  const steps = (n = 1) => { for (let i = 0; i < n; i++) { h.hp = h.maxHp; g.step(DT); } };
  t.alive = false; h.stealthed = false; steps(2);
  // two of them: the first dead, the other still after you
  const [a, b] = [rat(), rat()]; blow(a); blow(b); steps(5); h.cooldowns[ENTER] = g.world.t + 6;
  kill(a); steps(); assert.ok(b.autoTarget === h.id); assert.equal(g.cast(enter).ok, false); assert.equal(C.noHiding(g.world, h), 'hunted');
  assert.ok(C.cooldownLeft(g.world, h, ENTER) > 5, 'the fight goes on, and so does the wait');
  kill(b); steps(); assert.ok(g.world.t - h.lastCombatAt < 0.1); assert.ok(g.inCombat(), 'everybody else still counts to five');
  assert.equal(g.noHiding(), false); assert.ok(g.cast(enter).ok, 'the last one dead: on the next step'); assert.ok(h.stealthed);
  // hidden, one blow, dead at once: the skill's own wait goes with the fight too
  const c = rat(); c.maxHp = c.hp = 1; h.res.cur = 100; h.gcdUntil = 0; kill(c); h.stealthed = false; steps(); assert.ok(g.cast(enter).ok, 'a fight of one blow');
  // just hit, not turned round yet
  h.stealthed = false; const d = rat(); d.ai = 'scripted'; blow(d); assert.equal(C.noHiding(g.world, h), 'in combat');
  // on its way home
  d.autoTarget = h.id; steps(3); assert.equal(C.noHiding(g.world, h), 'hunted'); d.autoTarget = null; d.evading = true; steps(); assert.ok(g.cast(enter).ok, 'gone home');
  d.alive = false; h.stealthed = false;
  // a friend beside you still in it, then a friend far off
  const pal = makeHero(g.world, 'mender', { x: h.x + 3, z: h.z, level: 25 }), e = rat(); pal.team = h.team; e.ai = 'scripted'; blow(e); e.hitAt = -99; e.autoTarget = pal.id;
  assert.equal(C.noHiding(g.world, h), 'in combat'); pal.x += 100; assert.equal(C.noHiding(g.world, h), null);
  // its poison outlives a monster: it hurts, it does not hold you, and it does not give you away
  h.auras.push({ key: 'venom', src: e.id, until: g.world.t + 5, mods: {}, group: null, radius: 0, nextTick: g.world.t + 0.05, dot: { damage: 1, interval: 0.2, school: 'magic', fixed: true } });
  e.autoTarget = h.id; steps(10); assert.equal(h.stealthed, false); kill(e); h.stealthed = false; steps(); assert.ok(g.cast(enter).ok);
  const took = h.stats.dmgTaken; steps(60); assert.ok(h.stats.dmgTaken > took, 'still ticking'); assert.equal(h.stealthed, true, 'and still hidden');
  // while the one that made it lives and fights on, its ticks show you as before
  const v = rat(); v.ai = 'scripted'; C.dealDamage(g.world, v, h, 1, { fixed: true, direct: false }); assert.equal(h.stealthed, false); v.alive = false;
  // a player: 5 s after the last damage, given or taken, and no cooldown forgiven
  const foe = makeHero(g.world, 'butcher', { x: h.x + 50, z: h.z, level: 25 }); foe.team = 7; foe.speed = 0;
  for (const hit of [() => C.dealDamage(g.world, foe, h, 1, { fixed: true, direct: true }), () => C.dealDamage(g.world, h, foe, 1, { fixed: true, direct: true })]) {
    h.auras = []; h.stealthed = false; hit(); h.cooldowns[ENTER] = 0; g.world.t += 2;
    assert.equal(g.cast(enter).reason, 'in combat', 'a player 2 s ago'); g.world.t += 3.1; assert.ok(g.cast(enter).ok, 'after 5 s');
  }
});

test('Express Jab stops a cast and stuns briefly; Sucker Punch stuns for long', () => {
  const w = newWorld(3), h = makeHero(w, 'shoplifter', { level: 25 }), foe = makeHero(w, 'mender', { team: 2, level: 25, x: 2 });
  foe.res.cur = 1000;
  const spell = foe.abilities.find(a => a.cast && a.target !== 'enemy');
  assert.ok(C.useAbility(w, foe, spell.id, foe.id).ok && foe.casting);
  for (let k = 0; k < 20 && !C.hasCC(w, foe, 'stun'); k++) { h.cooldowns = {}; h.gcdUntil = 0; h.res.cur = 100; C.useAbility(w, h, 'sucker_punch', foe.id); }
  assert.equal(foe.casting, null);
  const short = foe.cc.stun.until - w.t;
  w.t += 200; h.res.cur = 100; h.stealthed = true;
  assert.ok(C.useAbility(w, h, 'sucker_punch', foe.id).ok);
  assert.ok(short <= 1.5 && foe.cc.stun.until - w.t === 4);
});

test('Expired Goods is strong poison in the open: a hit, 16 a second, less healing', async () => {
  const s = await scene(), { g, h, t, wait } = s, i = at('expired_goods'), ab = KIT[i];
  assert.ok(ab.damage + ab.dot.damage * ab.dot.duration >= 3 * (15 + 5 * 12), 'three times what it was');
  h.stealthed = false; assert.ok(g.cast(i).ok);
  const mine = t.auras.filter(a => a.src === h.id); assert.deepEqual(mine.map(a => [a.dot.damage, a.mods.healTaken]), [[16, 0.6]]);
});

test('Sweet Dreams puts the target to sleep, starts nothing, stays hidden, and any damage wakes it', async () => {
  const s = await scene(), { g, h, t, wait, hide } = s, i = at('expired_goods'), hp = t.hp;
  hide(); assert.ok(g.cast(i).ok);
  assert.equal(g.looking, t, 'the fight has not started'); assert.equal(h.autoTarget, null);
  assert.ok(Math.abs(t.cc.mez.until - g.world.t - 20) < 0.01, 'a monster sleeps 20 s'); assert.equal(t.auras.length, 0, 'no poison, which would wake it');
  assert.ok(t.hp === hp && h.stealthed);
  const w = newWorld(5), a = makeHero(w, 'shoplifter', { level: 25 }), b = makeHero(w, 'butcher', { team: 2, level: 25, x: 2 });
  a.stealthed = true; a.autoTarget = null; assert.ok(C.useAbility(w, a, 'expired_goods', b.id).ok);
  assert.ok(Math.abs(b.cc.mez.until - w.t - 8) < 0.01, 'a player 8 s');
  for (let k = 0; k < 40; k++) C.step(w, 0.1);
  assert.ok(C.hasCC(w, b, 'mez') && a.stealthed, 'left alone it sleeps on, and nobody is caught');
  a.gcdUntil = 0; a.res.cur = 100; b.face = Math.PI / 2; assert.ok(C.useAbility(w, a, 'sucker_punch', b.id).ok); assert.ok(!C.hasCC(w, b, 'mez'), 'a blow wakes it');
});

test('a monster put to sleep in the field stays asleep, notices nobody and goes for nobody when it wakes', async () => {
  const s = await scene(3), { g, h, t, hide } = s, i = at('expired_goods');
  h.x = t.x += 170; g.world.ents = g.world.ents.filter(e => e === h || e === t || !e.isMonster);      // out of the guards' reach, who hit anything near a town
  hide(); assert.ok(g.cast(i).ok);
  const until = t.cc.mez.until, x = t.x, z = t.z; let woke = 0;
  h.x -= 30; for (let k = 0; k < 230; k++) { g.step(0.1); if (g.world.t < until - 0.2) assert.ok(C.hasCC(g.world, t, 'mez') && Math.hypot(t.x - x, t.z - z) < 0.01, `asleep at ${k}: ${JSON.stringify(t.cc)} ${t.x - x} ${t.z - z} ${t.hp}`); else woke++; }
  assert.ok(woke > 10 && !C.hasCC(g.world, t, 'mez') && !t.casting && t.hp === t.maxHp && h.hp === h.maxHp);
});

test('Just Looking: faster, noticed from less far, and gone with the stealth', () => {
  const w = newWorld(9), h = makeHero(w, 'shoplifter', { level: 25 }), foe = makeHero(w, 'butcher', { team: 2, level: 25, x: 1.5 });
  h.stealthed = true;
  const pace = C.moveSpeed(w, h);
  assert.equal(C.canSee(foe, h), true);
  assert.ok(C.useAbility(w, h, 'dodge_the_clerk', h.id).ok);
  assert.equal(C.canSee(foe, h), false);
  assert.ok(Math.abs(C.moveSpeed(w, h) / pace - 1.4) < 0.01);
  h.stealthed = false;
  C.step(w, 0.1);
  assert.equal(h.auras.length, 0);
});

test('Cut in Line: behind the target and still hidden; not when rooted, and not through a wall', async () => {
  const s = await scene(9), { g, h, t, wait, hide } = s, i = at('lost_in_the_crowd');
  t.face = 0;                                          // looks at the hero
  hide();
  const clear = g.world.canStand.clearLine;
  g.world.canStand.clearLine = () => false;
  const x = h.x, z = h.z;
  assert.equal(g.cast(i).reason, 'blocked');
  assert.ok(h.x === x && h.z === z && !C.cooldownLeft(g.world, h, 'lost_in_the_crowd'));
  g.world.canStand.clearLine = clear;
  C.applyCC(g.world, t, h, { kind: 'root', duration: 3 }); h.stealthed = true;
  assert.equal(g.cast(i).reason, 'rooted');
  h.cc = {};
  assert.ok(g.cast(i).ok);
  assert.ok(h.stealthed && C.behind(h, t) && Math.abs(C.dist(h, t) - 1.6) < 0.05);
  wait(1.1);
  assert.ok(g.cast(at('backstab')).ok, 'the way to Backstab');
});

test('a queued skill does not turn into its other version on the way', async () => {
  const s = await scene(7), { g, h } = s, i = at('sucker_punch');
  s.hide();
  assert.equal(g.cast(i).reason, 'range');
  assert.equal(g.pending.ab, hiddenVersion(KIT[i]));
  h.stealthed = false;
  assert.notEqual(g.pending.ab, g.abilityList()[i]);
});

test('The Five-Finger Discount lifts on either opener, not on what keeps you hidden', () => {
  for (const [id, lifts] of [['backstab', true], ['sucker_punch', true], ['expired_goods', false]]) {
    const w = newWorld(11), h = makeHero(w, 'shoplifter', { level: 25 }), foe = makeHero(w, 'butcher', { team: 2, level: 25, x: 2 });
    foe.face = Math.PI / 2; h.stealthed = true;
    h.powers = { ...h.powers, lift: { pvpShare: 0.5, pvpMax: 10 } };
    foe.auras.push({ key: 'overtime_frenzy', src: foe.id, until: w.t + 30, mods: { damageDealt: 1.3 }, group: null, radius: 0 });
    assert.ok(C.useAbility(w, h, id, foe.id).ok, id);
    assert.equal(!foe.auras.some(a => a.key === 'overtime_frenzy'), lifts, id);
  }
});

test('the field kit follows the same rule: same ids and keys, both versions named in the texts', () => {
  const open = fieldBar('shoplifter'), hidden = fieldBar('shoplifter', true);
  assert.equal(hidden.length, open.length);
  assert.equal(KITS.shoplifter.length, 4);
  assert.ok(hidden[0] === AMBUSH && hidden[1] === open[1] && hidden[4] === open[4]);
  for (const i of [2, 3]) {
    const o = open[i], h = hidden[i];
    assert.ok(h.id === o.id && h.cd === o.cd && h !== o && h.title !== o.title && sneakMove(o.id) === h && moveOf('shoplifter', h.action) === h);
    assert.ok(moveHint(o).includes(h.title) && moveHint(h).includes(o.title));
    assert.ok((h.damage ? moveHint(o).includes(h.damage + ' damage') : moveHint(o).includes('no damage')) && moveHint(h).includes(o.damage + ' damage'), 'the numbers in the texts are the real ones');
    const ab = KIT[at(o.id)];
    assert.ok(o.title === ab.name && h.title === hiddenVersion(ab).name);
  }
  assert.ok(hidden[3].quiet && !hidden[2].quiet);
});

test('Garrote works face to face, and the same key becomes a rear attack under either stealth skill', async () => {
  const g = createGame();
  await g.start({ name: 'Swipe', race: 'brassborn', cls: 'shoplifter', ruleset: 'pve' });
  g.char.level = 25; g.rebuildHero();
  const h = g.hero, t = makeMonster(g.world, MONSTER.steppe_jackal, { x: h.x, z: h.z - 2, level: 25 });
  g.selectTarget(t);
  t.face = 0;
  assert.equal(g.abilityList()[0].name, 'Garrote');
  assert.ok(g.cast(0).ok);
  g.world.t += 12;
  for (const i of [1, 5]) {
    h.res.cur = 100;
    t.hp = t.maxHp; t.alive = true; t.face = 0;
    assert.ok(g.cast(i).ok);
    const attack = g.abilityList()[0];
    assert.equal(attack.name, 'Backstab');
    const hp = t.hp, energy = h.res.cur, gcd = h.gcdUntil;
    for (const face of [0, Math.PI / 2, -Math.PI / 2]) {
      t.face = face;
      assert.equal(g.cast(0).reason, 'behind');
      assert.equal(h.stealthed, true);
      assert.equal(h.res.cur, energy);
      assert.equal(h.gcdUntil, gcd);
      assert.equal(t.hp, hp);
    }
    t.face = Math.PI;
    assert.equal(C.canSee(t, h), false);
    assert.ok(g.cast(0).ok);
    assert.ok(t.hp < hp);
    assert.equal(h.stealthed, false);
    assert.equal(h.res.cur, energy - 40);
    assert.equal(g.abilityList()[0].name, 'Garrote');
    assert.equal(g.cast(0).reason, 'cooldown');
    g.world.t += 12;
  }
});

test('rear checks follow the defender through a turn, with range and overlap enforced', () => {
  const w = newWorld(1337), hero = makeHero(w,'shoplifter',{level:10}), foe = makeHero(w,'butcher',{team:2,level:10});
  hero.stealthed = true;
  const attempt = () => C.canUse(w, hero, 'backstab', foe.id);
  foe.face = Math.PI/2;
  assert.equal(attempt().reason,'behind');
  hero.x = -5;
  assert.equal(attempt().reason,'range');
  hero.x = -2;
  assert.ok(attempt().ok);
  foe.face = -Math.PI/2;
  assert.equal(attempt().reason,'behind');
  assert.equal(C.canSee(foe,hero),true);
  hero.stealthed = false;
  assert.ok(attempt().ok);
});
