// Gear beside what you wear (js/ui-compare.js) and the sound of a skill that is not ready (js/game.js refusals).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as I from '../js/items.js';
import { rng } from '../js/rng.js';
import { wornFor, compareRows, slotsFor, judge, study, chip, cardHtml, spot } from '../js/ui-compare.js';
const g = (uid, slot, o = {}) => ({ uid, type: 'gear', name: uid, slot, stats: {}, ...o });
const mk = (seed, base, level, o = {}) => Object.assign(I.makeItem(rng(seed), { base, level, rarity: 'uncommon', ...o }), { uid: 'm' + seed });
const row = (it, worn, label) => compareRows(it, worn).find(r => r.label === label);
const texts = s => s.notes.map(n => n.text).join(' ');

test('one slot: the worn piece is shown and every number is compared', () => {
  const it = g('new', 'chest', { armor: 50, stats: { str: 5 } }), worn = wornFor(it, { chest: g('old', 'chest', { armor: 30, stats: { sta: 4 } }) }, ['chest']);
  assert.deepEqual(worn.map(w => [w.slot, w.item.uid, w.off]), [['chest', 'old', true]]);
  assert.equal(row(it, worn, 'Armor').change, 20);
  assert.deepEqual(compareRows(it, worn).filter(r => r.key.startsWith('s_')).map(r => [r.key, r.value, r.worn[0], r.change]).sort(), [['s_sta', 0, 4, -4], ['s_str', 5, 0, 5]]);
});
test('an empty slot, a worn piece and a piece for another class', () => {
  const it = g('new', 'chest', { armor: 9 });
  assert.deepEqual(wornFor(it, {}, ['chest']), []);
  assert.equal(wornFor(it, { chest: it }, ['chest']), null);
  assert.equal(wornFor(it, { chest: g('old', 'chest') }, []), null);
  assert.ok(compareRows(it, null).every(r => r.change === null));
  const plate = mk(1, 'plate_chest', 5), ch = { cls: 'bouncer', level: 9, equip: {} };
  assert.match(study(ch, plate).title, /Fills an empty slot/);
  const cloth = study({ ...ch, cls: 'hexer' }, plate);
  assert.equal(cloth.state, 'no'); assert.match(texts(cloth), /Worn by: .*Bouncer/);
  assert.equal(study({ ...ch, equip: { chest: plate } }, plate).state, 'on');
  assert.equal(chip({ ...ch, cls: 'hexer' }, plate), '');
});
test('rings: both are shown, and the one a double-click replaces is compared', () => {
  const r = ['ring_1', 'ring_2'], a = g('a', 'ring', { stats: { str: 9 } }), b = g('b', 'ring', { stats: { str: 1 } });
  assert.deepEqual(wornFor(g('n', 'ring'), { ring_1: a, ring_2: b }, r).map(w => w.off), [true, false]);
  assert.deepEqual(wornFor(g('n', 'ring'), { ring_1: a }, r).map(w => [w.item.uid, w.off]), [['a', false]]);
  const good = mk(2, 'ring', 20, { profile: 'bouncer', rarity: 'epic' }), weak = mk(3, 'ring', 2, { profile: 'bouncer' }), mid = mk(4, 'ring', 12, { profile: 'bouncer', rarity: 'rare' });
  assert.match(texts(study({ cls: 'bouncer', level: 20, equip: { ring_1: good, ring_2: weak } }, mid)), new RegExp('Better in place of ' + weak.name));
});
test('a two-handed weapon takes both hands off, and nothing joins one', () => {
  const axe = g('axe', 'main_hand', { hands: 2, dps: 20 }), w = wornFor(axe, { main_hand: g('m', 'main_hand', { dps: 8 }), off_hand: g('s', 'off_hand', { armor: 40 }) }, ['main_hand']);
  assert.equal(w.length, 2); assert.ok(w.every(x => x.off));
  assert.equal(row(axe, w, 'Damage a second').change, 12); assert.equal(row(axe, w, 'Armor').change, -40); assert.equal(row(axe, w, 'Item level').change, null);
  const staff = mk(5, 'staff', 9, { profile: 'hexer' }), tome = mk(6, 'tome', 9, { profile: 'hexer' });
  assert.match(texts(study({ cls: 'hexer', level: 12, equip: { main_hand: staff } }, tome)), /needs both hands/);
});
test('the verdict is what the fight does with it', () => {
  const low = mk(7, 'plate_chest', 3, { profile: 'bouncer' }), high = mk(8, 'plate_chest', 12, { profile: 'bouncer', rarity: 'epic' }), ch = { cls: 'bouncer', level: 12 };
  assert.equal(study({ ...ch, equip: { chest: low } }, high).state, 'up');
  assert.equal(study({ ...ch, equip: { chest: high } }, low).state, 'down');
  const twin = { ...low, uid: 'twin' }; assert.equal(study({ ...ch, equip: { chest: low } }, twin).state, 'same');
  const equip = { chest: low }, j = judge('bouncer', 12, equip, high, wornFor(high, equip, slotsFor('bouncer', high)));
  assert.ok(j.hp >= 0 && j.taken <= 0 && j.power >= 0); assert.deepEqual(equip, { chest: low }, 'nothing is changed');
  assert.match(texts(study({ ...ch, level: 4, equip }, high)), /You need level \d+ to wear it. You are level 4/);
});
test('every base for every class makes a card, names are escaped', () => {
  for (const cls of Object.keys(I.CLASS_GEAR)) for (const base of Object.keys(I.BASE)) { const it = mk(9, base, 8), html = cardHtml({ cls, level: 9, equip: {} }, it, { icon: () => '' }); assert.ok(!/undefined|NaN/.test(html), cls + ' ' + base + html); }
  const it = { ...mk(9, 'ring', 8), name: '<b>x' }; assert.ok(!cardHtml({ cls: 'bouncer', level: 9, equip: {} }, it, { icon: () => '' }).includes('<b>x'));
});
test('the card stays on screen and off the row it belongs to', () => {
  const rect = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h });
  for (const [w, h] of [[1280, 720], [1920, 1080]]) for (const width of [270, 490, 630]) for (const left of [12, 300, w - 740, w - 400]) for (const top of [80, 300, h - 60]) {
    const r = rect(left, top, 380, 44), [x, y] = spot(r, rect(left - 10, 50, 400, h - 60), { width, height: 330 }, { w, h });
    assert.ok(x >= 0 && y >= 0 && x + width <= w && y + 330 <= h);
    assert.ok(x + width <= r.left || x >= r.right || y + 330 <= r.top || y >= r.bottom, JSON.stringify({ w, width, left, top, x, y }));
  }
});
test('a refused press is marked and is never the error sound', () => {
  const game = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8'), audio = fs.readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');
  assert.match(game, /G\.refusals\+\+; say\(msg, 'warn', true\)/);
  assert.doesNotMatch(game.match(/G\.cast = [\s\S]*?\n  \};\n/)[0], /say\([^\n]*'warn'\)/);
  assert.match(audio, /if \(l\.pressed\) return;/);
});
