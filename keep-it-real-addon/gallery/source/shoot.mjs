// Screenshots each gallery page (page.html?img=<name>) at 1600x900 with headless Edge into keep-it-real-addon/gallery/.
// Run gallery.lua first (its header says how). usage: node keep-it-real-addon/gallery/source/shoot.mjs [name ...]
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '..');
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!edge) throw new Error('Microsoft Edge not found');
const SHOTS = [['hero', 1], ['group', 2], ['inside', 3], ['dungeons', 4], ['alts', 5]];
const pick = process.argv.slice(2);
const profile = join(process.env.TEMP || out, 'kir-gallery-edge'); // its own profile, so a running Edge does not swallow the call
for (const [name, n] of SHOTS) {
  if (pick.length && !pick.includes(name)) continue;
  const file = join(out, `keep-it-real-${n}-${name}.png`);
  const url = pathToFileURL(join(here, 'page.html')).href + '?img=' + name;
  // Edge sometimes returns before writing when launched right after another headless run: wait and try again
  if (existsSync(file)) rmSync(file);
  for (let tries = 0; tries < 4 && !existsSync(file); tries++) {
    if (tries) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2500);
    execFileSync(edge, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--allow-file-access-from-files',
      '--window-size=1600,900', '--virtual-time-budget=2000', `--user-data-dir=${profile}-${name}`, `--screenshot=${file}`, url], { stdio: 'pipe' });
  }
  if (!existsSync(file)) throw new Error('Edge wrote no screenshot for ' + name);
  console.log(`${file} (${Math.round(statSync(file).size / 1024)} KB)`);
}
