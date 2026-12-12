import assert from 'node:assert/strict';
import test from 'node:test';
import { makeRound, blade, neutral, tick, advance, STEP, groundPose } from '../mostly-sword/js/arena.js';
import { bodyContact, applyWound } from '../mostly-sword/js/contact.js';
import { jointPose, supportDistance } from '../mostly-sword/js/pose.js';
import { makeYard, stepYard, measureTake } from '../mostly-sword/js/yard.js';
import { heldHand, loseArm, updateHands } from '../mostly-sword/js/hands.js';
import { stressBone, fractured } from '../mostly-sword/js/bones.js';
import { packState, unpackState } from '../mostly-sword/js/packets.js';
import { validInjuries, stepBleed, organAt } from '../mostly-sword/js/injuries.js';
const poseOf = (p) => jointPose(p, blade(p), groundPose(p), null, blade(p, heldHand(p) === 'R' ? 'L' : 'R'));
const distance = (a, b) => Math.hypot(...a.map((n, i) => n - b[i]));
test('actual F input drives the point first, through a range of starting positions', () => {
  for (const d of [1.16, 1.32, 1.45, 1.55, 1.65, 1.78, 1.9]) {
    const g = makeYard(0, 0);
    g.p[0].z = g.p[1].z - d;
    for (let i = 0; i < 55; i++) stepYard(g, { ...neutral(), thrust: i < 3 });
    assert.equal(g.event?.kind, 'puncture', String(d));
    assert.equal(g.event.part, 'point');
    assert.equal(g.serial, 1);
    assert.ok(g.event.organ >= 0);
  }
});
test('fast point, sideways edge, flat and blunt sweeps have distinct results at the same body', () => {
  const target = makeRound().p[0];
  target.z = 0;
  const pose = poseOf(target);
  const hit = (shape, id = 0, armor = 0) => {
    const c = bodyContact(shape(0), shape(0.7), pose, pose, id, 0.05, false, armor);
    assert.ok(c && c.time > 0 && c.time < 1);
    const p = makeRound().p[0],
      details = applyWound(p, c, id, 9, 1, pose);
    return { p, ...details };
  };
  const axial = (u) => [
    [0, 1.2, -1.35 + u],
    [0, 1.2, -0.35 + u]
  ];
  const lateral = (u) => [
    [-0.6 + u, 1.2, -1],
    [-0.6 + u, 1.2, 0]
  ];
  const poke = hit(axial),
    cut = hit(lateral),
    blunt = hit(lateral, 1);
  const flat = hit((u) => [
    [0, 0.5, -0.35 + u],
    [0, 1.5, -0.35 + u]
  ]);
  assert.deepEqual([poke.kind, cut.kind, flat.kind, blunt.kind], ['puncture', 'cut', 'impact', 'impact']);
  assert.ok(poke.p.balance > cut.p.balance);
  assert.ok(Math.max(...poke.p.organs) > Math.max(...cut.p.organs));
  assert.equal(cut.p.bones, null);
  assert.ok(blunt.p.bones.some((x) => x > 0));
  assert.equal(blunt.p.bleed, 0);
  const plate = hit(axial, 0, 2);
  assert.equal(plate.surface, 'plate');
  assert.equal(plate.kind, 'impact');
  assert.equal(plate.p.bleed, 0);
  assert.ok(plate.p.hp > poke.p.hp);
  assert.equal(bodyContact(axial(0.16), axial(0), pose, pose, 0, STEP), null);
});
test('organ zones track the spine and shoulders while a fighter turns', () => {
  const p = makeRound().p[0];
  for (const face of [0, 1.5, 3.1]) {
    p.face = face;
    const pose = poseOf(p);
    const pos = pose.Chest.map((x, i) => x + 0.4 * (pose.Head[i] - x));
    const chest = { segment: 'Chest', region: 1, pos };
    assert.equal(organAt(pose, chest), 2);
    const side = pos.map((x, i) => x + 0.34 * (pose.UpperArmL[i] - pose.UpperArmR[i]));
    assert.equal(organAt(pose, { ...chest, pos: side }), 1);
    assert.equal(organAt(pose, { ...chest, segment: 'Hips' }), 3);
    assert.equal(organAt(pose, { region: 0 }), 0);
  }
});
test('wounded organs alter balance, breathing, movement and bleeding independently', () => {
  function sample(organ) {
    const g = makeRound(1, false),
      p = g.p[0];
    if (organ >= 0) p.organs[organ] = 80;
    p.balance = 20;
    p.bleed = 1.5;
    for (let i = 0; i < 65; i++) {
      advance(g, 0, { ...neutral(), fwd: 1, run: true }, STEP);
      stepBleed(p, STEP);
    }
    return p;
  }
  const normal = sample(-1);
  assert.ok(sample(0).balance < normal.balance);
  assert.ok(sample(1).fatigue > normal.fatigue);
  assert.ok(sample(2).hp < normal.hp);
  assert.ok(sample(3).vz < normal.vz);
});
test('an actual duel can remove or fracture an arm without ending the round', () => {
  for (const weapon of [0, 1]) {
    const g = makeRound(1, false, weapon),
      [p, o] = g.p;
    Object.assign(o, { armor: 0, z: 1.25, right: -1 });
    p.z = 0;
    for (let i = 0; i < 180 && !o.lostL && !fractured(o, 'L'); i++) {
      tick(g, [
        { ...neutral(), yaw: i % 76 < 38 ? -1.45 : 1.35, pitch: 0.17, fwd: i > 80 ? 0.14 : 0 },
        neutral()
      ]);
    }
    assert.ok(weapon === 0 ? o.lostL : fractured(o, 'L'));
    assert.ok(o.hp > 0);
    assert.equal(g.winner, -1);
    assert.equal(heldHand(o), 'R');
    assert.ok(validInjuries(unpackState(JSON.parse(JSON.stringify(packState(g)))).p[1]));
  }
});
test('losing the right arm drops one item, releases opposing grips, and leaves a working left hand', () => {
  const g = makeRound(1, false),
    [p, rival] = g.p;
  rival.gripL = true;
  rival.grabL = { side: 'R' };
  p.gripR = true;
  p.grabR = { side: 'R' };
  const shoulder = poseOf(p).UpperArmR;
  loseArm(g, 0, 'R', shoulder, [1, 0, 0]);
  loseArm(g, 0, 'R', shoulder, [1, 0, 0]);
  assert.equal(g.loot.length, 3);
  assert.equal(p.right, -1);
  assert.equal(p.grabR, null);
  assert.equal(rival.grabL, null);
  assert.equal(heldHand(p), 'L');
  updateHands(g, [{ ...neutral(), rightId: 1, leftId: 2, swapId: 3 }, neutral()], STEP);
  assert.equal(p.right, -1);
  assert.equal(p.left, 0);
  assert.equal(supportDistance(p, 1), 0);
  for (let i = 0; i < 40; i++) advance(g, 0, { ...neutral(), yaw: 1.4, guard: true, short: true }, STEP);
  assert.ok(p.yaw > 0.6 && p.guard && !p.short);
  assert.ok(validInjuries(p));
  assert.ok(!validInjuries({ ...p, right: 0 }));
});
test('the empty arm volume cannot block another contact', () => {
  const p = makeRound().p[0],
    v = poseOf(p);
  const center = v.UpperArmL.map((x, i) => (x + v.ForearmL[i]) / 2);
  const path = (dx) => [
    center.map((x, i) => (i ? x : x + dx)),
    center.map((x, i) => (i ? x : x + dx - 0.04))
  ];
  const scan = () => bodyContact(path(0.35), path(0.04), v, v, -1, STEP);
  assert.equal(scan()?.region, 2);
  v.lostL = true;
  assert.equal(scan(), null);
});
test('only the loaded bone fails, changing the joint and preserving segment lengths', () => {
  const g = makeYard(),
    p = g.p[0];
  const hit = { segment: 'ForearmL', direction: [0, 0, 1] };
  stressBone(p, hit, 9, false);
  stressBone(p, { ...hit, segment: 'UpperArmL' }, 9, false);
  assert.equal(fractured(p, 'L'), false);
  assert.equal(stressBone(p, hit, 9, false), 4);
  const before = poseOf(p);
  for (let i = 0; i < 9; i++) advance(g, 0, neutral(), STEP);
  const after = poseOf(p);
  assert.ok(distance(before.HandL, after.HandL) > 0.04);
  assert.ok(Math.abs(distance(after.HandL, after.ForearmL) - 0.2433) < 0.001);
  assert.equal(fractured(p, 'R'), false);
  assert.equal(fractured(p, 'L', true), false);
  stressBone(p, { ...hit, segment: 'ShinR' }, 11, false);
  advance(g, 0, { ...neutral(), jumpId: 1, jumpPower: 1, run: true, fwd: 1 }, STEP);
  assert.ok(!p.height && !p.running);
  assert.equal(fractured(p, 'R', true), true);
});
test('blood loss clots or ends the bout once, including at long range', () => {
  const g = makeRound(1, false),
    p = g.p[0];
  p.bleed = 0.5;
  for (let i = 0; i < 200; i++) tick(g, [neutral(), neutral()]);
  assert.equal(p.bleed, 0);
  p.hp = 0.01;
  p.bleed = 3;
  tick(g, [neutral(), neutral()]);
  assert.equal(g.winner, 1);
  assert.equal(g.event.bleedOut, true);
  const n = g.serial;
  tick(g, [neutral(), neutral()]);
  assert.equal(g.serial, n);
});
test('injury drills survive replay and reset between takes', () => {
  const clip = [neutral(), neutral()];
  measureTake(
    clip,
    0,
    1,
    (g) => {
      assert.ok(g.p[0].lostR);
      assert.equal(g.p[0].left, 0);
    },
    1,
    'lostR'
  );
  const p = makeYard().p[0];
  assert.equal(p.lostR, null);
  assert.equal(p.bones, null);
});
