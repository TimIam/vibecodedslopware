// The swim clips in the monster models (tools/art/swimclip.mjs) and how js/monanim.js plays them. No browser.
// Run: node --test aisle-of-the-damned/tools/swim-clips.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { registerHooks } from 'node:module';
import { DIR, readGlb, strip } from './art/swimclip.mjs';
import { CLIPS, LINE } from './art/swim_beasts.mjs';
import { SWIM_LINES } from '../js/swim-lines.js';
import { MONSTER, LIVESTOCK } from '../js/world.js';
import { ZONE_WATER } from '../js/water.js';
import { buildZone } from '../js/zone.js';
import { BLOCKOUT_MODELS, clientModel } from '../js/fight.js';
const three = new URL('../../the-endgame-is-3d/vendor/three/build/three.module.js', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three, shortCircuit: true } : next(s, c)) });

const glbs = fs.readdirSync(DIR).filter(f => /^mon_.*\.glb$/.test(f)).map(f => [f.slice(0, -4), readGlb(path.join(DIR, f))]), SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5126: 4 }, WIDE = { SCALAR: 1, VEC3: 3, VEC4: 4 };
function values({ json, bin }, i) {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView], n = WIDE[a.type], s = SIZE[a.componentType], at = (v.byteOffset || 0) + (a.byteOffset || 0), out = [];
  for (let k = 0; k < a.count; k++) out.push(Array.from({ length: n }, (_, j) => { const o = at + (k * n + j) * s; return s === 4 ? bin.readFloatLE(o) : bin.readInt16LE(o) / 32767; }));
  return out;
}

test('every swimming model has a clean loop: its last frame is its first', () => {
  let n = 0;
  for (const [name, glb] of glbs) for (const a of glb.json.animations || []) if (a.name === 'swim') {
    n++;
    let end = 0;
    for (const c of a.channels) {
      const s = a.samplers[c.sampler], t = values(glb, s.input).map(v => v[0]), v = values(glb, s.output), where = `${name} ${glb.json.nodes[c.target.node].name} ${c.target.path}`;
      end = Math.max(end, t.at(-1)); assert.equal(t[0], 0, where);
      const far = (p, q) => Math.max(...p.map((x, j) => Math.abs(x - q[j]))), turn = c.target.path === 'rotation';
      const gap = turn ? Math.min(far(v[0], v.at(-1)), far(v[0], v.at(-1).map(x => -x))) : far(v[0], v.at(-1));
      assert.ok(gap < 2e-3, `${where}: a seam of ${gap}`);
      if (turn) for (let k = 1; k < v.length; k++) assert.ok(v[k].reduce((q, x, j) => q + x * v[k - 1][j], 0) > 0.6, `${where}: snaps round at frame ${k}`);
    }
    assert.ok(end > 0.79 && end < 1.61, `${name}: ${end} s`);
    assert.ok(SWIM_LINES[name] > 0, `${name} has no row in js/swim-lines.js`);
  }
  assert.ok(n >= Object.keys(CLIPS).length, n + ' models swim');
});

test('the clips are small, and the lines they were posed for are the ones the game uses', () => {
  for (const m of Object.keys(CLIPS)) {
    const g = glbs.find(([n]) => n === m)[1], s = strip(g), size = g.bin.length - s.bin.length + JSON.stringify(g.json).length - JSON.stringify(s.json).length;
    assert.ok(size > 1000 && size < 30 * 1024, `${m}: ${size} bytes`);
    assert.equal(SWIM_LINES[m], LINE[m], m);
    assert.ok(g.json.animations.some(a => a.name === 'swim') && !s.json.animations.some(a => /^swim/.test(a.name)) && s.json.animations.length >= 5, m);
  }
});

test('whatever goes into the water in a zone that has some can swim there', { skip: !MONSTER.weevil_rat.water && 'js/swim.js is not here yet' }, () => {
  const bare = new Set();
  const siege = Object.values(MONSTER).filter(m => m.siege && m.zone !== 'siege_depths');      // guards, raiders and roaming bosses too
  assert.ok(siege.length > 40);
  for (const id of [...Object.keys(ZONE_WATER), null]) { const z = id && buildZone(id); for (const def of z ? [...z.camps.flatMap(c => c.members.map(m => m.def)), ...z.rares.map(r => r.def)] : siege.map(m => m.id)) {
    const d = MONSTER[def] || LIVESTOCK[def]; if (d.water !== 'swim' && d.water !== 'fish') continue;
    const model = BLOCKOUT_MODELS.has(d.id) ? d.id : clientModel(d.model).model; if (!glbs.find(([n]) => n === model)?.[1].json.animations?.some(a => a.name === 'swim')) bare.add(model);
  } }
  assert.deepEqual([...bare], []);
});

test('afloat it swims, faster the faster it goes, and strikes the way it can', async () => {
  const { swimRate, swimState } = await import('../js/monanim.js'), all = () => true, plain = c => c === 'swim', bare = () => false;
  assert.equal(swimRate(0), 0.45); assert.ok(swimRate(1) < swimRate(2) && Math.abs(swimRate(2.8) - 1) < 1e-9 && swimRate(99) === 1.6 && swimRate(2, 2) < swimRate(2, 1));
  for (const st of ['idle', 'move', 'run', 'graze', 'lurk', 'wait', 'rage']) { assert.equal(swimState(st, plain), 'swim'); assert.equal(swimState(st, bare), 'move'); }
  assert.deepEqual(['attack', 'hit', 'cast', 'death'].map(st => swimState(st, plain)), ['attack', 'hit', 'cast', 'death']);
  assert.deepEqual(['attack', 'hit', 'cast', 'death'].map(st => swimState(st, all)), ['swim_attack', 'swim', 'cast', 'death']);
});
