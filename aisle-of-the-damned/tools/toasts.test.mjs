// What the log says and which pop-up it makes (js/ui-toasts.js): node --test tools/toasts.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { toastFor } from '../js/ui-toasts.js';
import { LEGENDARIES } from '../js/story.js';

test('only a legendary is announced as one', () => {
  for (const l of Object.values(LEGENDARIES)) { const t = toastFor(l.name + ' is yours. ' + (l.effect.shop || l.effect.pve)); assert.equal(t?.title, 'Legendary', l.name); assert.equal(t.text, l.name); }
  const bed = toastFor('You lie down for a bit. The bed is lumpy, but it is yours. You feel rested.');
  assert.equal(bed.title, 'Rested'); assert.match(bed.text, /yours\.$/);
  assert.equal(toastFor('The shop is yours. Enjoy it.'), null);
});
