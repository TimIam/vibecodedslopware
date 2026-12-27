// The ghost is drawn over the ground, not under it (js/ghost-view.js): node --test tools/ghost-view.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { registerHooks } from 'node:module';
const three = new URL('../../the-endgame-is-3d/vendor/three/build/', import.meta.url).href, addons = new URL('../../the-endgame-is-3d/vendor/three/examples/jsm/', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three + 'three.module.js', shortCircuit: true } : s.startsWith('three/addons/') ? { url: addons + s.slice(13), shortCircuit: true } : next(s, c)) });
const { ghostFigure } = await import('../js/ghost-view.js'), { paveRibbon, paveDisc, paveRect } = await import('../js/scenery-ground.js');
const src = f => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
const parts = []; ghostFigure().traverse(m => { if (m.isMesh) parts.push(m); });
const first = Math.min(...parts.map(m => m.renderOrder)), last = Math.max(...parts.map(m => m.renderOrder));

test('every part of a ghost is drawn after the see-through ground', () => {
  assert.ok(parts.length >= 1);
  for (const kind of ['cobble', 'pave', 'plank', 'asphalt']) for (const m of [paveRibbon(kind, [[0, 0], [0, 9], [0, 18]], 4), paveDisc(kind, 0, 0, 8), paveRect(kind, 0, 0, 6, 6)]) {
    assert.ok(m.material.transparent && !m.material.depthWrite, 'paving leaves no depth: only the order keeps it under');
    assert.ok(first > m.renderOrder, kind + ' paving is drawn at ' + m.renderOrder + ', the ghost at ' + first);
  }
  for (const [file, name] of [['scenery-ground.js', 'water'], ['swim-view.js', 'swim-water'], ['scenery-scatter.js', 'pools'], ['scenery-detail.js', 'contact'], ['chars.js', 'char_blob'], ['monanim.js', 'mon_blob']]) {
    const line = src(file).split('\n').find(l => l.includes(`.name = '${name}'`) && l.includes('renderOrder')), at = +/renderOrder = ([\d.]+)/.exec(line)?.[1];
    assert.ok(first > at, name + ' is drawn at ' + at + ', the ghost at ' + first);
  }
});

test('and before the effects, behind whatever is solid', () => {
  assert.ok(last < 4, 'effects start at 4 (js/vfx.js)');
  for (const m of parts) assert.ok(m.material.depthTest, 'a wall in front of it hides it');
});
