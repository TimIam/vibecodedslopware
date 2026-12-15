// Run after npm run stage: node --test storybook.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

test('staged Storybook models are complete and premium data is DLC-only', () => {
  const path = 'app/storybook/assets/';
  for (const f of JSON.parse(fs.readFileSync(path + 'manifest.json', 'utf8'))) {
    assert(fs.existsSync(path + f), f);
  }
  assert(!fs.existsSync('app/storybook/assets-real'));
  assert(!fs.existsSync(path + 'ashen'));
  assert(!fs.existsSync('app/storybook/graphics/real.webp'));
  assert(fs.existsSync('app/storybook/graphics/storybook.webp'));
  assert(fs.existsSync('dlc3d/assets-real/hero_paladin.glb'));
  assert.match(fs.readFileSync('app/storybook/index.html', 'utf8'), /href="\/index.html">Play the 2D game/);
});

test('free desktop gates premium chooser entries and ignores a saved or linked premium look', async () => {
  const written = [];
  globalThis.window = globalThis;
  globalThis.slopDesktop = { hasRemastered: false };
  globalThis.location = { href: 'https://example.invalid/?graphics=real&look=real', search: '?graphics=real&look=real' };
  globalThis.localStorage = { getItem: () => 'real', setItem: (...args) => written.push(args) };
  assert.equal((await import('../the-endgame-is-3d/js/look3d.js')).REAL, false);
  assert.equal((await import('../the-endgame-is-3d/js/style3d.js')).graphics(), 'storybook');
  assert.deepEqual(written, []);
  const { createGraphics } = await import('../the-endgame-is-me/js/graphics.js');
  const fakeNode = () => ({
    append() {}, setAttribute() {}, addEventListener() {}, querySelector: () => fakeNode(), querySelectorAll: () => []
  });
  globalThis.document = { createElement: fakeNode, head: fakeNode(), body: fakeNode() };
  const make = () => createGraphics({ current: () => 'storybook' }, {}).dialog.innerHTML;
  const entries = html => [...html.matchAll(/data-graphics="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(entries(make()), ['storybook', 'pixel']);
  globalThis.slopDesktop.hasRemastered = true;
  const full = entries(make());
  assert.equal(full.length, 9);
  assert(full.includes('real'));
});
