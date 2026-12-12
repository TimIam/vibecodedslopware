import test from 'node:test';
import assert from 'node:assert/strict';
import { Sweep } from '../fell-swoop/js/sweep.js';
import { fresh, hit, buy, restore, goal, gear } from '../fell-swoop/js/mill.js';

function rig(tier = 2) {
  const m = new Sweep(),
    hits = [];
  const advance = (n, key = false) => {
    for (let i = 0; i < n; i++) m.step(1 / 60, tier, 3, key, (h) => hits.push(h));
  };
  return { m, hits, advance };
}

test('swipes from either side land once and reversing re-arms the head', () => {
  for (const start of [-1, 1]) {
    const { m, hits, advance } = rig();
    m.press(start, 0);
    for (let i = 0; i < 6; i++) {
      m.move((i % 2 ? 1 : -1) * start, 0.6);
      advance(26);
      assert.equal(hits.length, i + 1);
      assert.equal(hits[i].side, i % 2 ? -1 : 1);
      assert.equal(m.grip, 1);
      assert.ok(hits[i].height > 0);
    }
    m.release();
    advance(60);
    assert.equal(hits.length, 6);
  }
});

test('a faster sweep cuts deeper, a short adjustment stays clear', () => {
  function stroke(frames) {
    const { m, hits, advance } = rig();
    m.press(1, 0);
    m.move(0.82, 0);
    advance(8);
    assert.equal(hits.length, 0);
    for (let i = 1; i <= frames; i++) {
      m.move(0.82 - (1.8 * i) / frames, 0);
      advance(1);
    }
    m.release();
    advance(40);
    assert.equal(hits.length, 1);
    return hits[0].force;
  }
  assert.ok(stroke(3) > stroke(36));
});

test('a tap hits once, Space repeats, cancel clears input', () => {
  for (let i = 0; i < gear.length; i++) {
    const { m, hits, advance } = rig(i);
    m.press(0, 0);
    m.release();
    advance(60);
    assert.equal(hits.length, 1);
    advance(120, true);
    assert.ok(hits.length >= 5);
    const n = hits.length;
    m.release(true);
    advance(60);
    assert.equal(hits.length, n);
  }
});

test('powered machines keep running while steering and stop on release', () => {
  const { m, hits, advance } = rig(8);
  m.press(0.4, 0);
  m.move(0.1, 0.3);
  advance(120);
  assert.ok(hits.length >= 5);
  const n = hits.length;
  m.release();
  advance(100);
  assert.equal(hits.length, n);
});

test('all tools unlock in order and offline earnings leave the last swing', () => {
  const s = fresh();
  for (let i = 1; i < gear.length; i++) {
    s.cut += gear[i][1];
    s.bank += gear[i][1];
    assert.equal(buy(s, 0, i), true);
  }
  s.cut = goal - 50;
  s.levels[0] = 1;
  const saved = restore(JSON.stringify(s), 10000).s;
  assert.equal(saved.cut, goal - 1);
  hit(saved, 0, false);
  assert.equal(saved.cut, goal);
});
