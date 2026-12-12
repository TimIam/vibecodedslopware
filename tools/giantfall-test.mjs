// node --test tools/giantfall-test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buy,
  earn,
  fresh,
  gear,
  goal,
  hit,
  layer,
  layers,
  power,
  rate,
  restore,
  speed,
  upgrades,
} from '../giantfall/mill.js';

test('earn with bare fists and buy equipment in order without losing cut progress', () => {
  const s = fresh();
  assert.equal(rate(s), 0);
  assert.equal(hit(s, 0, false).amount, 1);
  assert.equal(hit(s, 0, true).amount, 3);
  assert.equal(buy(s, 0, 1), false);
  earn(s, 346);
  assert.equal(buy(s, 0, 2), false);
  assert.equal(buy(s, 0, 1), true);
  assert.equal(buy(s, 0, 1), false);
  assert.equal(s.cut, 350);
  assert.equal(s.bank, 325);
  assert.equal(power(s), 5);
});

test('a run reaches every tool and layer before the last hit', () => {
  const s = fresh(),
    seen = new Set(),
    times = [];
  let t = 0;
  while (s.cut < goal && t < 1800) {
    seen.add(layer(s));
    const dt = 1 / speed(s);
    hit(s, Math.min(20, s.hits), false);
    earn(s, rate(s) * dt);
    if (buy(s, 0, s.tier + 1)) times.push(gear[s.tier][0] + ' at ' + Math.round(t) + 's');
    for (let i = 0; i < upgrades.length; i++) buy(s, 1, i);
    t += dt;
  }
  console.log(times.join(', '), 'finished at', Math.round(t) + 's');
  assert.equal(s.cut, goal);
  assert.equal(seen.size, layers.length);
  assert.equal(s.tier, gear.length - 1);
  assert.ok(s.bank >= 0);
  assert.ok(power(fresh(3)) > power(fresh()));
});

test('idle gains cap at four hours, pause at one timber, and preserve the finish', () => {
  const s = fresh();
  earn(s, 100);
  assert.equal(buy(s, 1, 4), false);
  assert.equal(buy(s, 1, 0), true);
  const saved = restore(JSON.stringify(s), 1e9);
  assert.equal(saved.earned, 14400);
  earn(s, goal);
  assert.equal(s.cut, goal - 1);
  assert.equal(hit(s, 3, true).amount, 1);
  assert.equal(s.cut, goal);
  assert.equal(restore(JSON.stringify(s), 2e9).s.cut, goal);
  assert.deepEqual(restore('{', 0).s, fresh());
});
