import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createRecovery } from '../app/tracking-recovery.mjs';

const center = { yaw: .025, pitch: -.035, roll: .05, tx: 0, ty: 0, tz: -27 };
const pose = (delta = {}) => ({ ...center, ...delta, jaw: .15, blinkL: 0, blinkR: 0 });
test('manual recenter uses a stable median and does not store pixels or expression', () => {
  const tracker = createRecovery();
  tracker.begin(0);
  for (const t of [0, 100, 200, 300, 400]) assert.equal(tracker.tick(t, pose()).savedPose, undefined);
  const sample = tracker.tick(450, pose({ yaw: .06 }));
  assert.deepEqual(sample.savedPose, center);
  assert.equal(sample.calibrating, false);
});
test('failed recenter keeps the saved center, even when looking far to the side', () => {
  const tracker = createRecovery(center);
  tracker.begin(0);
  for (let t = 0; t <= 4500; t += 90) assert.equal(tracker.tick(t, pose({ yaw: .91 })).savedPose, undefined);
  assert.equal(tracker.tick(4501, pose({ yaw: .91 })).warning, 'kept');
  assert.deepEqual(tracker.neutral, center);
});
test('loss and a one-frame jump cannot recenter or spike the last good pose', () => {
  const tracker = createRecovery(center);
  tracker.tick(0, pose());
  assert.equal(tracker.tick(33, pose({ yaw: 2.1 })).raw.yaw, center.yaw);
  tracker.tick(66, null);
  assert.equal(tracker.tick(500, null).raw, null);
  assert.equal(tracker.tick(1700, null).warning, 'lost');
  assert.equal(tracker.tick(1733, pose()).raw, null);
  assert.deepEqual(tracker.tick(1766, pose()).raw, pose());
  assert.deepEqual(tracker.neutral, center);
});
test('large intentional motion passes and existing signed axis limits stay unchanged', () => {
  const tracker = createRecovery(center);
  tracker.tick(0, pose());
  for (const [time, delta] of [[33, .35], [66, .7], [99, 1.05], [132, .7], [165, .35], [198, 0]]) {
    const expected = pose({ yaw: center.yaw + delta, pitch: center.pitch + delta * .7, roll: center.roll - delta * .3 });
    assert.deepEqual(tracker.tick(time, expected).raw, expected);
  }
  const studio = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  for (const statement of [
    'state.yaw = clamp((raw.yaw - neutral.yaw) * k * fy, -0.9, 0.9);',
    'state.pitch = clamp((raw.pitch - neutral.pitch) * k * fp, -0.7, 0.7);',
    'state.roll = clamp((raw.roll - neutral.roll) * k * fr, -0.5, 0.5);',
  ]) assert.ok(studio.includes(statement));
});
test('invalid pose data is missing data; a saved center survives camera restart', () => {
  const tracker = createRecovery(center);
  assert.equal(tracker.tick(0, pose({ tx: NaN })).raw, null);
  assert.equal(tracker.tick(1601, null).warning, 'lost');
  tracker.reset();
  assert.equal(tracker.tick(1700, pose()).warning, undefined);
  assert.deepEqual(tracker.neutral, center);
});
