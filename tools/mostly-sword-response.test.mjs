import assert from 'node:assert/strict';
import test from 'node:test';
import { advance, blade, bot, groundPose, makeRound, neutral, STEP, tick } from '../mostly-sword/js/arena.js';
import { weaponContact } from '../mostly-sword/js/contact.js';
import { deflect } from '../mostly-sword/js/deflect.js';
import { jointPose } from '../mostly-sword/js/pose.js';
import { react, stepReaction } from '../mostly-sword/js/reaction.js';
import { measureTake, tail } from '../mostly-sword/js/yard.js';
import { packState, unpackState } from '../mostly-sword/js/packets.js';

test('a standard reversal is responsive, damped and ordered by equipment weight', () => {
  const halfTimes = [0, 1, 2].map((weapon) => {
    const game = makeRound(1, false, weapon),
      fighter = game.p[0],
      aim = neutral();
    aim.yaw = -1;
    for (let i = 0; i < 90; i++) advance(game, 0, aim, STEP);
    aim.yaw = 1;
    const response = Array.from({ length: 70 }, () => {
      advance(game, 0, aim, STEP);
      return fighter.yaw + fighter.torso;
    });
    assert.ok(Math.max(...response) < 1.12);
    assert.ok(Math.abs(response.at(-1) - 1) < 0.015);
    return (1 + response.findIndex((n) => n >= 0)) * STEP;
  });
  assert.ok(halfTimes[0] > 0 && halfTimes[0] <= 0.11);
  assert.ok(halfTimes[0] < halfTimes[1] && halfTimes[1] < halfTimes[2]);
});

test('empty hands trace the visible fists together and return to independent guard', () => {
  const game = makeRound(1, false),
    p = game.p[0];
  p.right = -1;
  const command = { ...neutral(), paired: true, yaw: 1 };
  for (let i = 0; i < 43; i++) tick(game, [command, neutral()]);
  assert.ok(p.paired && p.offYaw > 0.5);
  command.yaw = -1;
  for (let i = 0; i < 35; i++) tick(game, [command, neutral()]);
  assert.ok(p.offYaw < -0.35 && p.yaw < -0.35);
  const pose = jointPose(p, blade(p), groundPose(p), game.p[1], blade(p, 'L'));
  for (const side of ['L', 'R']) {
    const origin = blade(p, side)[0];
    assert.ok(Math.hypot(...pose['Hand' + side].map((value, k) => value - origin[k])) < 0.002);
  }
  tick(game, [{ ...command, guard: true }, neutral()]);
  assert.ok(!p.paired && p.guard);
});

test('contact rejects withdrawal and checks inward motion while leaving tangential motion free', () => {
  const line = (x) => [
    [x, 0, 0],
    [x, 1, 0]
  ];
  const crossed = weaponContact(line(-0.5), line(0.2), 0, false, line(0), line(0), 0, false);
  assert.ok(crossed && crossed.closing > 0 && crossed.normal[0] < -0.7);
  assert.equal(weaponContact(line(-0.33), line(-0.52), 0, false, line(0), line(0), 0, false), null);
  const p = makeRound().p[0];
  Object.assign(p, { yaw: 0, pitch: 0, wy: 10, wp: 4 });
  deflect(p, { ...p, yaw: -0.15 }, 'R', [-1, 0, 0], 0.2, 0.25);
  assert.ok(p.yaw < -0.1 && p.wy < 0);
  assert.equal(p.wp, 4);
});
test('a leg yields on its own side and the shared pose recovers without drift', () => {
  const g = makeRound(1, false),
    p = g.p[0];
  p.armor = 0;
  const joints = () => jointPose(p, blade(p), groundPose(p), g.p[1], blade(p, 'L'));
  const initial = joints();
  react(p, { direction: [0.8, 0, -0.6], region: 4, surface: 'cloth' }, 9);
  stepReaction(p, 0.1);
  const pose = joints();
  assert.ok(pose.Hips[1] < initial.Hips[1] - 0.05 && pose.FootL[1] > pose.FootR[1] + 0.02);
  const restored = unpackState(JSON.parse(JSON.stringify(packState(g))));
  assert.deepEqual(restored.p[0].reaction, p.reaction);
  for (let i = 0; i < 64; i++) stepReaction(p, STEP);
  assert.deepEqual(joints(), initial);
});
test('practice frames preserve the first impact and one second of settling', () => {
  const inputs = Array.from({ length: 55 }, (_, i) => ({
    ...neutral(),
    yaw: i < 9 ? -0.65 : 1.5,
    pitch: 0.13
  }));
  const frames = [];
  const metrics = measureTake(inputs, 0, 1, (g) => frames.push(structuredClone(g)));
  assert.equal(frames.length, inputs.length + tail + 1);
  assert.ok(metrics.firstHit > 0);
  assert.equal(frames[metrics.firstHit - 1].marker, undefined);
  assert.equal(frames[metrics.firstHit].marker.type, 'hit');
  assert.ok(frames[metrics.firstHit].p[1].reaction);
});
test('an opponent closes distance before committing and gives a fallen rival space', () => {
  const g = makeRound(4, false);
  g.time = 1.25;
  assert.ok(bot(g).fwd > 0);
  g.p[1].z = g.p[0].z + 1.1;
  g.p[0].recovery = 1;
  const input = bot(g);
  assert.ok(input.fwd < 0 && !input.thrust);
});
