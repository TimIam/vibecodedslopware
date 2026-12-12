import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { blit, WITCH_FRAMES } from '../js/sprites.js';

const art = new URL('../art/', import.meta.url);
const metadata = name => JSON.parse(readFileSync(new URL(name + '.json', art)));

test('sheet dimensions, row indices and animation extents agree with the exported WebP files', () => {
  for (const file of readdirSync(art).filter(n => n.endsWith('.json'))) {
    const name = file.slice(0, -5);
    const { scale, w, h, anims } = metadata(name);
    const rows = Object.values(anims);
    const image = readFileSync(new URL(name + '.webp', art));
    // Extended WebP stores canvas dimensions minus one as 24-bit integers.
    assert.equal(image.toString('ascii', 8, 16), 'WEBPVP8X', name);
    assert.equal(image.readUIntLE(24, 3) + 1, w * scale * Math.max(...rows.map(a => a.frames)), name);
    assert.equal(image.readUIntLE(27, 3) + 1, h * scale * rows.length, name);
    rows.forEach((row, index) => assert.equal(row.row, index, name));
  }
});

test('both witches have all gameplay frames and matching title poses', () => {
  for (const name of ['mags', 'pip']) {
    const sheet = metadata(name);
    for (const [pose, n] of Object.entries(WITCH_FRAMES)) assert.equal(sheet.anims[pose].frames, n, name + ' ' + pose);
    const title = metadata(name + '_title');
    assert.equal(title.anims.ride.frames, WITCH_FRAMES.ride);
    assert.equal(title.scale, sheet.scale * 2);
  }
});

test('a portrait crops from the original atlas without changing its HUD size', () => {
  const calls = [];
  const ctx = { drawImage(...args) { calls.push(args); } };
  const sprite = { atlas: {}, sx: 224, sy: 448, scale: 4, width: 56, height: 56 };
  blit(ctx, sprite, 30, 6, 21, 27, 15, 15);
  assert.deepEqual(calls[0], [sprite.atlas, 308, 556, 60, 60, 30, 6, 15, 15]);
});
