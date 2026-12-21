#!/usr/bin/env node
// Turns every .sculta source here into a .glb of named parts for tools/art/bld_a.py. Pass --render for a picture too.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url)), out = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : dir;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.sculta'))) {
  const n = f.slice(0, -7), a = ['eval', '--scene', '--no-strict', '--json', '--out', path.join(out, n + '.glb')];
  if (process.argv.includes('--render')) a.push('--render', path.join(out, n + '.png'), '--size', '900');
  const r = JSON.parse(execFileSync('sculta', [...a, path.join(dir, f)], { encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 1e8 }));
  console.log(n + ':', Object.entries(r.parts || {}).map(([k, p]) => `${k} ${p.tris}`).join(', '));
}
