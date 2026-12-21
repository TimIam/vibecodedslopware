// The cards that wait while you fight (js/ui-cards.js), without a browser: node --test aisle-of-the-damned/tools/cards.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Queue, fromToast, fits, column, MAX, hold, holding, story } from '../js/ui-cards.js';

const minor = (title, text = 'x') => ({ kind: 'quest', title, text });
const keys = v => v.show.map(c => c.title);

test('repeats group into one card that remembers every line', () => {
  const q = new Queue();
  for (const t of ['Rats', 'Bats', 'Wolves']) q.push(minor('Objective complete', t));
  q.push(minor('Quest accepted', 'Eggs'));
  assert.equal(q.size, 2);
  const c = q.list[0];
  assert.equal(c.n, 3);
  assert.deepEqual(c.lines.map(l => l.text), ['Rats', 'Bats', 'Wolves']);
  for (let i = 0; i < 40; i++) q.push(minor('Objective complete', 'n' + i));
  assert.equal(c.n, 43);
  assert.ok(c.lines.length <= 12 && c.lines.at(-1).text === 'n39');
});

test('a card with a key is replaced, not counted: the newest level-up or tip is the one that waits', () => {
  const q = new Queue();
  q.push({ key: 'level', kind: 'level', title: 'Level up', text: 'Level 5', weight: 'keep' });
  q.push({ key: 'level', kind: 'level', title: '2 levels up', text: 'Level 6', weight: 'keep' });
  assert.equal(q.size, 1);
  assert.equal(q.list[0].n, 1);
  assert.equal(q.list[0].title, '2 levels up');
  assert.deepEqual(q.list[0].lines.map(l => l.text), ['Level 6']);
});

test('too many: arrival order on screen, the oldest unimportant ones fold away first', () => {
  const q = new Queue();
  q.push({ ...minor('Level up'), weight: 'keep' });
  for (const t of 'abcde') q.push(minor(t));
  q.push({ ...minor('Page'), weight: 'story' });
  const v = q.view(4);
  assert.deepEqual(keys(v), ['Level up', 'd', 'e', 'Page']);
  assert.equal(v.more, 3);
  assert.deepEqual(keys(q.view(Infinity)).length, 7);
  assert.deepEqual(q.view(0), { show: [], more: 7 });
  // under the pointer nothing gives up its place
  const pinned = v.show.map(c => c.key);
  q.push(minor('f'));
  assert.deepEqual(keys(q.view(4, pinned)), ['Level up', 'd', 'e', 'Page']);
  assert.deepEqual(keys(q.view(4)), ['Level up', 'e', 'Page', 'f']);
});

test('after the fight: small news leaves one at a time, a level-up much later, a tip or a story page never', () => {
  const q = new Queue(), gone = [];
  for (const t of 'abc') q.push(minor(t));
  q.push({ key: 'level', kind: 'level', title: 'Level up', text: 'Level 5', weight: 'keep' });
  q.push({ key: 'tip', kind: 'tip', title: 'Tip', text: 'Loot', weight: 'tip' });
  q.push({ key: 's', kind: 'story', title: 'Story', text: 'Once', weight: 'story' });
  for (let t = 0.1; t < 600; t += 0.1) { const c = q.settle(0.1, q.view(MAX).show); if (c) gone.push([c.title, t]); }
  assert.deepEqual(gone.map(g => g[0]).sort(), ['Level up', 'a', 'b', 'c']);
  for (let i = 1; i < gone.length; i++) assert.ok(gone[i][1] - gone[i - 1][1] > 0.8, 'never two at once');
  assert.ok(gone.at(-1)[0] === 'Level up' && gone.at(-1)[1] > 40);
  assert.deepEqual(q.list.map(c => c.key), ['tip', 's']);
});

test('a card that is not on screen does not age, and a repeat starts its time again', () => {
  const q = new Queue(), a = q.push(minor('a')), b = q.push(minor('b'));
  for (let i = 0; i < 50; i++) q.settle(0.1, [a]);
  assert.ok(a.age > 4.9 && b.age === 0);
  q.push(minor('a', 'again'));
  assert.equal(a.age, 0);
});

test('toasts: what is worth keeping, and where a click goes', () => {
  assert.equal(fromToast({ kind: 'questdone', title: 'Quest complete', text: 'Rats' }).weight, 'keep');
  assert.equal(fromToast({ kind: 'loot', title: 'Legendary', text: 'The Register', cls: 'r-legendary' }).weight, 'keep');
  assert.equal(fromToast({ kind: 'loot', title: 'Rare loot', text: 'Cap', cls: 'r-rare' }).weight, 'minor');
  assert.equal(fromToast({ kind: 'quest', title: 'Quest accepted', text: 'Rats' }).panel, 'quests');
  assert.equal(fromToast({ kind: 'questdone', title: 'Quest complete', text: 'Rats' }).panel, undefined);
});

test('how many fit: never more than the room, with a line kept for "+N more"', () => {
  assert.equal(fits(3, 1000), 3);
  assert.equal(fits(9, 1000), MAX);
  assert.equal(fits(1, 42), 1);
  assert.equal(fits(2, 42), 0);
  assert.equal(fits(2, 70), 1);
  for (let n = 1; n < 12; n++) for (let room = 0; room < 400; room += 7) {
    const k = fits(n, room), used = k * 46 - 4 + (k < n && k ? 26 : 0);
    assert.ok(k <= n && k <= MAX && (k === 0 || used <= room), `${n} cards in ${room}: ${k}`);
  }
});

test('the column drops below what covers its head and stops above what is under it', () => {
  const chat = { l: 12, r: 400, t: 600, b: 790 }, target = { l: 118, r: 438, t: 12, b: 170 }, far = { l: 900, r: 1100, t: 0, b: 800 };
  assert.deepEqual(column(12, 130, 236, [chat, far], 800), { top: 130, room: 464 });
  assert.deepEqual(column(12, 130, 236, [target, chat], 800), { top: 176, room: 418 });
  assert.equal(column(12, 590, 236, [chat], 800).room <= 4, true);
});

test('without a page nothing is ever held back', () => {
  assert.equal(holding(), false);
  assert.equal(hold(minor('a')), false);
  assert.equal(story({ title: 'x', text: 'y' }), false);
});
