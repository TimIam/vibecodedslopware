// node the-endgame-is-war/tools/shot.mjs <url path> <out.png> [WxH] [--eval "js"] [--wait ms]   (dev server on PORT, default 3377)
import { createRequire } from 'node:module'; import fs from 'node:fs';
let pw; for (const p of ['../../', 'C:/Projects/vibecodedslopware/']) { try { pw = createRequire(new URL(p + 'x.js', p[0] === '.' ? import.meta.url : 'file:///'))('playwright-core'); break; } catch {} }
const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i < 0 ? null : a[i + 1]; }, [w, h] = (/^\d+x\d+$/.test(a[2] || '') ? a[2] : '1600x900').split('x').map(Number);
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
const b = await pw.chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('console', m => /error|warn/i.test(m.type()) && console.log(m.type(), m.text().slice(0, 1500))); let bad; const failed = new Promise(r => bad = r); p.on('pageerror', e => { bad(); console.log('PAGEERROR', e.stack?.slice(0, 900)); });
await p.goto(`http://localhost:${process.env.PORT || 3377}${a[0]}`); await Promise.race([failed, p.waitForFunction(() => document.title === 'READY' || window.READY, null, { timeout: 30000 }).catch(e => console.log('not ready', e.message.slice(0, 80)))]);
if (opt('eval')) console.log(JSON.stringify(await p.evaluate(opt('eval'))));
await p.waitForTimeout(+opt('wait') || 300); await p.screenshot({ path: a[1] }); await b.close();
