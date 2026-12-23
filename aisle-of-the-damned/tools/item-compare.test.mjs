// Gear beside what you wear (js/ui.js wornFor, compareLines) and the sound of a skill that is not ready (js/game.js refusals).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
globalThis.document ||= { querySelector: () => null, addEventListener() { }, documentElement: { style: { setProperty() { } } } };
globalThis.localStorage ||= { getItem: () => null, setItem() { }, removeItem() { } };
globalThis.addEventListener ||= () => { };
const UI = await import('../js/ui.js');
const g = (uid, slot, o = {}) => ({ uid, type: 'gear', name: uid, slot, stats: {}, ...o });
const row = (lines, k) => lines.find(l => l.row?.[0] === k)?.row[1];

test('one slot: the worn piece is shown and every number is compared', () => {
  const worn = UI.wornFor(g('new', 'chest', { armor: 50, stats: { str: 5 } }), { chest: g('old', 'chest', { armor: 30, stats: { sta: 4 } }) }, ['chest']);
  assert.deepEqual(worn.map(w => [w.slot, w.item.uid, w.off]), [['chest', 'old', true]]);
  const l = UI.compareLines(g('new', 'chest', { armor: 50, stats: { str: 5 } }), worn);
  assert.equal(row(l, 'Armor'), '+20'); assert.equal(row(l, 'str'), '+5'); assert.equal(row(l, 'sta'), '-4');
});
test('an empty slot, a worn piece and a piece for another class', () => {
  const it = g('new', 'chest');
  assert.deepEqual(UI.wornFor(it, {}, ['chest']), []);
  assert.match(UI.compareLines(it, [])[1].text, /Nothing in that slot/);
  assert.equal(UI.wornFor(it, { chest: it }, ['chest']), null);
  assert.equal(UI.wornFor(it, { chest: g('old', 'chest') }, []), null);
  assert.deepEqual(UI.compareLines(it, null), []);
});
test('rings: both are shown, and the one a double-click replaces is compared', () => {
  const r = ['ring_1', 'ring_2'], a = g('a', 'ring', { stats: { str: 9 } }), b = g('b', 'ring', { stats: { str: 1 } });
  assert.deepEqual(UI.wornFor(g('n', 'ring'), { ring_1: a, ring_2: b }, r).map(w => w.off), [true, false]);
  assert.deepEqual(UI.wornFor(g('n', 'ring'), { ring_1: a }, r).map(w => [w.item.uid, w.off]), [['a', false]]);
});
test('a two-handed weapon takes both hands off', () => {
  const w = UI.wornFor(g('axe', 'main_hand', { hands: 2, dps: 20 }), { main_hand: g('m', 'main_hand', { dps: 8 }), off_hand: g('s', 'off_hand', { armor: 40 }) }, ['main_hand']);
  assert.equal(w.length, 2); assert.ok(w.every(x => x.off));
  const l = UI.compareLines(g('axe', 'main_hand', { hands: 2, dps: 20 }), w);
  assert.equal(row(l, 'Damage per second'), '+12'); assert.equal(row(l, 'Armor'), '-40');
});
test('a refused press is marked and is never the error sound', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8'), audio = fs.readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');
  assert.match(game, /G\.refusals\+\+; say\(msg, 'warn', true\)/);
  assert.doesNotMatch(game.match(/G\.cast = [\s\S]*?\n  \};\n/)[0], /say\([^\n]*'warn'\)/);
  assert.match(audio, /if \(l\.pressed\) return;/);
});
