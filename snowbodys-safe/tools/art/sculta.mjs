#!/usr/bin/env node
// Turn tools/art/sculta/<name>.sculta into a raw GLB for kit.py (kit.py calls this by itself when the source is newer).
//   node tools/art/sculta.mjs <name> [name...]      add --look for a quick grey preview PNG too
// The macros in sculta/_common.sculta are put in front of every file.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';
export const HERE = path.dirname(fileURLToPath(import.meta.url)), TMP = path.join(os.tmpdir(), 'snowbody-art');

export function sculta(name, look = false) {
  const dir = path.join(HERE, 'sculta'), src = path.join(dir, name + '.sculta'), common = path.join(dir, '_common.sculta');
  if (!fs.existsSync(src)) throw new Error(`no ${src}`);
  fs.mkdirSync(TMP, { recursive: true });
  const head = fs.existsSync(common) ? fs.readFileSync(common, 'utf8') + '\n' : '', file = path.join(TMP, `${name}.${process.pid}.sculta`), out = path.join(TMP, name + '.sculta.glb');
  fs.writeFileSync(file, head + fs.readFileSync(src, 'utf8'));
  const tmp = out.replace(/\.glb$/, `.${process.pid}.glb`), args = ['eval', '--scene', '--json', '--no-strict', '--out', tmp, file];
  if (look) args.splice(1, 0, '--render', path.join(TMP, name + '.sculta.png'), '--size', '900');
  // Run the CLI's own script with node: no shell in between, so spaces and quotes are safe.
  const root = [process.env.APPDATA && path.join(process.env.APPDATA, 'npm', 'node_modules'), '/usr/local/lib/node_modules', '/usr/lib/node_modules'].filter(Boolean).map(d => path.join(d, 'sculta-3d', 'bin', 'sculta.mjs')).find(f => fs.existsSync(f));
  const r = root ? spawnSync(process.execPath, [root, ...args], { encoding: 'utf8' }) : spawnSync('sculta', args, { encoding: 'utf8', shell: true });
  fs.rmSync(file, { force: true });
  let j = null; try { j = JSON.parse(r.stdout); } catch { }
  if (r.status || !j?.ok || !fs.existsSync(tmp)) { fs.rmSync(tmp, { force: true }); throw new Error(`sculta ${name}: ${j ? j.error || j.text || r.stdout : r.stdout + r.stderr}\n(line numbers count the ${head.split('\n').length - 1} lines of _common.sculta first)`); }
  fs.renameSync(tmp, out);
  const parts = Object.entries(j.parts || {});
  return { out, look: look ? path.join(TMP, name + '.sculta.png') : null, tris: parts.reduce((a, [, p]) => a + p.tris, 0), parts: parts.map(([n, p]) => `${n} ${p.tris}${p.watertight ? '' : ' (open)'}`), warnings: j.warnings || [] };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const names = process.argv.slice(2).filter(a => !a.startsWith('--')), look = process.argv.includes('--look');
  if (!names.length) { console.log('usage: node tools/art/sculta.mjs <name> [--look]'); process.exit(2); }
  for (const n of names) try { const r = sculta(n, look); console.log(`${n}: ${r.tris} tris in ${r.parts.length} parts [${r.parts.join(', ')}]${r.look ? '\n  ' + r.look : ''}`); for (const w of r.warnings) console.log('  ', typeof w === 'string' ? w : JSON.stringify(w)); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
