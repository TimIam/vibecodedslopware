// Queue for heavy jobs (Blender, a headless browser) so many builders can share one PC.
//   node tools/slot.mjs <command> [args...]      runs the command while holding one of N slots
// import { withSlot } from './slot.mjs'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = path.join(os.tmpdir(), 'hls-slots'), N = 4, STALE = 6 * 60e3;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

async function take() {
  fs.mkdirSync(DIR, { recursive: true });
  for (;;) {
    for (let i = 0; i < N; i++) {
      const f = path.join(DIR, `slot${i}`);
      try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); return f; } catch { /* taken */ }
      try { const pid = +fs.readFileSync(f, 'utf8'), age = Date.now() - fs.statSync(f).mtimeMs; if (!alive(pid) || age > STALE) fs.unlinkSync(f); } catch { /* just freed */ }
    }
    await sleep(700 + Math.random() * 600);
  }
}
export async function withSlot(fn) {
  const f = await take();
  const free = () => { try { fs.unlinkSync(f); } catch { /* gone */ } };
  process.once('exit', free);
  try { return await fn(); } finally { free(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);
  const code = await withSlot(() => new Promise(res => {
    const p = spawn(cmd, args, { stdio: 'inherit' });
    const timer = setTimeout(() => p.kill(), STALE - 10e3);
    p.on('exit', c => { clearTimeout(timer); res(c ?? 1); });
    p.on('error', e => { console.error(e.message); clearTimeout(timer); res(1); });
  }));
  process.exit(code);
}
