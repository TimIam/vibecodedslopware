#!/usr/bin/env node
// The one entry point for building the models of Aisle of the Damned, in the order that is safe.
//
// Every model lives in assets/blockout/<name>.glb. These scripts write there, and later ones write names
// earlier ones also know:
//   1. tools/build_blockouts.py      rough stand-ins for every name (primitives, flat colours)
//   2. tools/art/characters.py       the finished heroes, staff and customers
//   3. tools/art/monsters.py         the finished monsters and bosses
//   4. tools/art/environment.py      the finished town, dungeon kit, rocks, nodes, loot and the props atlas
//   5. tools/art/bld_a.mjs, bld_b.py  the second-edition buildings, which replace the ones in 4
//   6. tools/art/shop.py             the finished fixtures, goods, gear pieces and shop decor
//   7. tools/art/gear.py             the second-edition weapons and gear, which replace the ones in 2 and 6
// Run out of order, the blockout script used to flatten finished models back to boxes. Two guards now:
// build_blockouts.py keeps any name whose GLB on disk is a finished model (it only fills in names that are missing
// or still blockouts), and this runner always runs the blockouts first and the finished sets after them.
//
//   node aisle-of-the-damned/tools/art/build_all.mjs                     everything, in order (takes a long time)
//   node aisle-of-the-damned/tools/art/build_all.mjs --status            what is on disk now: finished, blockout, missing
//   node aisle-of-the-damned/tools/art/build_all.mjs --dry-run           print the commands, run nothing
//   node aisle-of-the-damned/tools/art/build_all.mjs --steps monsters,shop      only these sets (still in order)
//   node aisle-of-the-damned/tools/art/build_all.mjs --steps shop -- --only fix_shelf      arguments after -- go to the step's script
//   --force-blockouts   let step 1 overwrite finished models (only sensible with every finished set after it)
//   --blender <path>    the Blender executable (or the BLENDER environment variable)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const game = path.resolve(here, '..', '..'), out = path.join(game, 'assets', 'blockout');
const argv = process.argv.slice(2);
const cut = argv.indexOf('--'), own = cut < 0 ? argv : argv.slice(0, cut), pass = cut < 0 ? [] : argv.slice(cut + 1);
const has = k => own.includes('--' + k), val = k => { const i = own.indexOf('--' + k); return i < 0 ? null : own[i + 1]; };

const STEPS = [
  { id: 'blockouts', script: path.join(game, 'tools', 'build_blockouts.py'), what: 'stand-ins for names with no finished model yet' },
  { id: 'characters', script: path.join(here, 'characters.py'), what: 'heroes, staff, customers' },
  { id: 'monsters', script: path.join(here, 'monsters.py'), what: 'monsters and bosses' },
  { id: 'swim_beasts', script: path.join(here, 'swim_beasts.mjs'), what: 'swim clips of the animals, insects, slimes and plants, into their finished GLBs' },
  { id: 'swim_folk', script: path.join(here, 'swim_folk.mjs'), what: 'swim clips of the people, the undead and the small monsters, into their finished GLBs' },
  { id: 'environment', script: path.join(here, 'environment.py'), what: 'town, dungeon kit, rocks, nodes, loot, props atlas' },
  { id: 'buildings_a', script: path.join(here, 'bld_a.mjs'), what: 'Hearthfolk, Brassborn and Brindlemarket buildings (second edition)' },
  { id: 'buildings_b', script: path.join(here, 'bld_b.py'), what: 'Mosskin, Tuskling and Glimmerfae buildings, warehouses, hatch, dock (second edition)' },
  { id: 'shop', script: path.join(here, 'shop.py'), what: 'fixtures, goods, gear pieces, shop decor' },
  { id: 'gear', script: path.join(here, 'gear.py'), what: 'weapons in the hand and on the shelf (second edition)' },
];
// Older scripts still write names a second-edition script owns now: running one of them always runs its successors after it.
const THEN = { monsters: ['swim_beasts', 'swim_folk'], environment: ['buildings_a', 'buildings_b'], characters: ['gear'], shop: ['gear'] };

// The same test build_blockouts.py uses (is_blockout_glb): a blockout has only flat palette materials named m_<key>,
// no painted vertex colours and no skin.
function kindOf(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.toString('latin1', 0, 4) !== 'glTF') return 'unreadable';
    const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
    const mats = (j.materials || []).map(m => m.name || '');
    const painted = (j.meshes || []).some(m => m.primitives.some(p => 'COLOR_0' in (p.attributes || {})));
    return mats.length && mats.every(n => n.startsWith('m_')) && !painted && !(j.skins || []).length ? 'blockout' : 'finished';
  } catch { return 'unreadable'; }
}
function status() {
  const names = [...fs.readFileSync(STEPS[0].script, 'utf8').matchAll(/^@model\("([a-z0-9_]+)"\)/gm)].map(m => m[1]);
  const files = fs.existsSync(out) ? fs.readdirSync(out).filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4)) : [];
  const by = { finished: [], blockout: [], unreadable: [] };
  for (const f of files) by[kindOf(path.join(out, f + '.glb'))].push(f);
  const missing = names.filter(n => !files.includes(n));
  console.log(`assets/blockout: ${files.length} models: ${by.finished.length} finished, ${by.blockout.length} still blockouts${by.unreadable.length ? `, ${by.unreadable.length} unreadable` : ''}`);
  console.log(`build_blockouts.py knows ${names.length} names: ${names.filter(n => by.finished.includes(n)).length} now owned by a finished set (it will not touch them), ${names.filter(n => by.blockout.includes(n)).length} still its own, ${missing.length} missing`);
  if (by.blockout.length) console.log('  still blockouts:', by.blockout.join(' '));
  if (missing.length) console.log('  missing:', missing.join(' '));
  if (by.unreadable.length) console.log('  unreadable:', by.unreadable.join(' '));
  return by;
}

function findBlender() {
  const tries = [val('blender'), process.env.BLENDER,
    'C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe', 'C:\\Program Files\\Blender Foundation\\Blender 5.0\\blender.exe',
    'C:\\Program Files\\Blender Foundation\\Blender 4.5\\blender.exe', '/Applications/Blender.app/Contents/MacOS/Blender'].filter(Boolean);
  return tries.find(t => fs.existsSync(t)) || 'blender';
}

if (has('status')) { status(); process.exit(0); }
const want = val('steps') ? val('steps').split(',') : STEPS.map(s => s.id);
for (const w of [...want]) for (const n of THEN[w] || []) if (!want.includes(n)) { want.push(n); console.log(`${w} is followed by ${n}`); }
const bad = want.filter(w => !STEPS.some(s => s.id === w));
if (bad.length) { console.error(`unknown step: ${bad.join(', ')} (steps: ${STEPS.map(s => s.id).join(', ')})`); process.exit(2); }
const THEN_ONLY = new Set(want.filter(w => val('steps') && !val('steps').split(',').includes(w)));   // added as successors: they run whole, without the arguments after --
const steps = STEPS.filter(s => want.includes(s.id));      // always in build order, whatever order they were asked in
const blender = findBlender(), dry = has('dry-run');
if (has('force-blockouts') && STEPS.slice(1).some(s => !want.includes(s.id))) {
  console.error('--force-blockouts flattens every finished model, so it needs every finished set after it: drop --steps'); process.exit(2);
}
console.log(`Blender: ${blender}`);
if (!dry) status();
let failed = null;
for (const s of steps) {
  const extra = s.id === 'blockouts' ? [...(has('force-blockouts') ? ['--force'] : []), ...(want.length === 1 ? pass : [])] : pass;
  const node = s.script.endsWith('.mjs'), own = THEN_ONLY.has(s.id) ? [] : extra;
  const args = node ? [s.script, ...own] : ['--background', '--factory-startup', '--python-exit-code', '1', '--python', s.script, ...(own.length ? ['--', ...own] : [])], program = node ? process.execPath : blender;
  console.log(`\n== ${s.id}: ${s.what}\n   "${program}" ${args.map(a => /\s/.test(a) ? `"${a}"` : a).join(' ')}`);
  if (dry) continue;
  const t0 = Date.now();
  const r = spawnSync(program, args, { cwd: game, encoding: 'utf8', maxBuffer: 1 << 28 });
  const text = (r.stdout || '') + (r.stderr || '');
  const lines = text.split(/\r?\n/).filter(l => /^(BLOCKOUTS|BUILT|WROTE|DONE|OK|Error|Traceback|\s+File ".*\.py")|Error:|error:/.test(l));
  for (const l of lines.slice(-30)) console.log('   ' + l.slice(0, 240));
  if (r.error || r.status !== 0) { failed = s.id; console.error(`   FAILED (${r.error?.message || 'exit ' + r.status}); last output:\n${text.split(/\r?\n/).slice(-25).join('\n')}`); break; }
  console.log(`   done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
if (!dry) { console.log(''); status(); }
if (failed) { console.error(`\nstopped at ${failed}: the sets after it were not built`); process.exit(1); }
