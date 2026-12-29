// Headless Godot, at below-normal priority.
//   node bling-of-the-damned/tools/godot.mjs import                 import the project's files (needed after adding assets)
//   node bling-of-the-damned/tools/godot.mjs check                  load every script and report parse errors
//   node bling-of-the-damned/tools/godot.mjs test                   the automatic play-through (tests/play.gd)
//   node bling-of-the-damned/tools/godot.mjs export                 build the web game into bling-of-the-damned/
//   node bling-of-the-damned/tools/godot.mjs script res://x.gd      run one SceneTree script
//   node bling-of-the-damned/tools/godot.mjs shot 1280x720 <dir> "new;wait:90;shot:a"   pictures, see tests/shot.gd
// Where Godot is: GODOT=<path to the 4.6 console exe>, else the path written in tools/godot-path.txt
// (this computer only, never committed), else `godot` on the PATH.
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.join(here, 'game');
const pathFile = path.join(here, 'godot-path.txt');
const godot = process.env.GODOT || (fs.existsSync(pathFile) ? fs.readFileSync(pathFile, 'utf8').trim() : 'godot');
const [what = 'check', extra] = process.argv.slice(2);

function run(args, timeoutMs = 240000, windowed = false) {
  return new Promise((resolve) => {
    let out = '';
    const child = spawn(godot, [...(windowed ? [] : ['--headless']), '--path', project, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
    const timer = setTimeout(() => { out += '\nTIMED OUT\n'; console.error('TIMED OUT'); child.kill(); }, timeoutMs);
    for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { out += d; process.stdout.write(d); });
    child.on('error', (e) => { clearTimeout(timer); console.error(`cannot start Godot (${e.message}): see the top of godot.mjs`); resolve({ code: 1, out }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? 1, out }); });
  });
}

// One import at a time: two of the same project at once damage its cache. Everything else only reads
// it, so tests may run side by side once no import is going on.
const lock = path.join(os.tmpdir(), 'bling-of-the-damned-godot.lock');
const writes = what === 'import' || what === 'export';
for (let waited = 0; ; waited += 1) {
  if (!writes && !fs.existsSync(lock)) break;
  if (writes) try { fs.mkdirSync(lock); break; } catch {}
  let age = 0;
  try { age = Date.now() - fs.statSync(lock).mtimeMs; } catch { continue; }
  if (age > 600000 || waited > 900) { try { fs.rmdirSync(lock); } catch {} continue; }
  await new Promise((r) => setTimeout(r, 1000));
}
if (writes) process.on('exit', () => { try { fs.rmdirSync(lock); } catch {} });

const bad = /SCRIPT ERROR|Parse Error|Failed to load script|TIMED OUT/;
let result;
if (what === 'import') result = await run(['--import']);
else if (what === 'check') result = await run(['--script', 'res://tests/check.gd']);
else if (what === 'test') result = await run(['--script', 'res://tests/play.gd'], 900000);    // parts of it play in real time
else if (what === 'script') result = await run(['--script', extra], /bubbles/.test(extra) ? 1800000 : /test_cutting|test_walk/.test(extra) ? 1800000 : undefined);    // these play in real time, for minutes
else if (what === 'shot') {
  // shot <WxH> <out folder> "<steps>": see tests/shot.gd. A real window, placed off the screen.
  // It draws on the graphics card, so it refuses while Tim is playing something.
  if (process.platform === 'win32') {
    const running = execSync('tasklist /fo csv /nh').toString();
    const game = running.match(/"(RDR2|RocketLeague|UnrealEditor|Wow|WowClassic|WowB|WowT|GTA5)\.exe"/i);
    const freeGB = os.freemem() / 2 ** 30;
    // SHOT_WHILE_PLAYING=1 is only for when Tim has said to go ahead; it still stops if memory runs short.
    if (game && (!process.env.SHOT_WHILE_PLAYING || freeGB < 3)) {
      console.error(`shot refused: ${game[1]} is running, ${freeGB.toFixed(1)} GB free. Use headless checks and take pictures once it is closed.`);
      process.exit(3);
    }
  }
  const [size, folder, steps] = process.argv.slice(3);
  result = await run(['--windowed', '--resolution', size, '--position', '5200,100', '--audio-driver', 'Dummy', '--script', process.env.SHOT_SCRIPT || 'res://tests/shot.gd', '--', path.resolve(folder), steps], 180000, true);
}
else if (what === 'export') {
  await run(['--import']);
  result = await run(['--export-release', 'Web', path.join(here, '..', 'index.html')]);
} else {
  console.error('unknown command: ' + what);
  process.exit(2);
}
process.exit(result.code || (bad.test(result.out) ? 1 : 0));
