#!/usr/bin/env node
// Everything for one prop or several:  node tools/art/make.mjs <name...> [--no-view] [view.mjs options]
// Runs tools/art/props/<name>.py in Blender (which evaluates the .sculta when it needs it), checks the GLB, takes its picture.
import path from 'node:path'; import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), SLOT = 'C:/Users/twill/AppData/Local/Temp/claude/s/695927813862/scratchpad/slot.mjs', BLENDER = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.1/blender.exe';
const args = process.argv.slice(2), cut = args.findIndex(a => a.startsWith('--')), names = (cut < 0 ? args : args.slice(0, cut)).map(n => path.basename(n, '.py')), rest = cut < 0 ? [] : args.slice(cut), noView = rest.includes('--no-view');
if (!names.length) { console.log('usage: node tools/art/make.mjs <name...> [--no-view] [--mood dawn] [--close] [--row]'); process.exit(2); }
for (const n of names) if (!fs.existsSync(path.join(HERE, 'props', n + '.py'))) { console.error(`no tools/art/props/${n}.py`); process.exit(2); }
const b = [BLENDER, '--background', '--factory-startup', '--python', path.join(HERE, 'kit.py'), '--', ...names], q = fs.existsSync(SLOT) ? [process.execPath, SLOT, ...b] : b;
const r = spawnSync(q[0], q.slice(1), { encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } }), log = (r.stdout || '') + (r.stderr || '');
console.log(log.split(/\r?\n/).filter(l => l && !/^(Blender \d|Blender quit|\d\d:\d\d(:|\.)\d+.*(INFO|glTF|Draco)|INFO|Warning: region type)/.test(l) && !/Draco|Data are loaded|glTF import/.test(l)).join('\n'));
if (r.status) { console.error('build failed'); process.exit(1); }
const c = spawnSync(process.execPath, [path.join(HERE, 'prop_check.mjs'), ...names], { stdio: 'inherit' });
if (!noView) spawnSync(process.execPath, [path.join(HERE, 'view.mjs'), ...names, ...rest], { stdio: 'inherit' });
process.exit(c.status);
