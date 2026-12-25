// Rebuild the junk models: Sculta sources -> GLB (temp) -> Blender (shape, dents, AO) -> assets/junk/*.bin
//   node hook-line-stranded/tools/blender/junk/make.mjs [can tire bottle duck sock boot log chest]
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), tools = path.resolve(here, '../..'), tmp = path.join(os.tmpdir(), 'hls-junk-glb'), want = process.argv.slice(2);
fs.mkdirSync(tmp, { recursive: true });
for (const n of ['can', 'tire', 'bottle', 'chest']) if (!want.length || want.includes(n)) execSync(`sculta eval --scene --out "${path.join(tmp, n + '.glb')}" "${path.join(tools, 'sculta/junk', n + '.sculta')}"`, { stdio: 'ignore' });
execFileSync('node', [path.join(tools, 'slot.mjs'), 'C:/Program Files/Blender Foundation/Blender 5.1/blender.exe', '--background', '--factory-startup', '--python-exit-code', '1', '--python', path.join(here, 'build.py'), '--', ...want], { stdio: 'inherit', env: { ...process.env, JUNK_GLB: tmp } });
