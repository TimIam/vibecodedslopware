// Matching pictures with different tolerances (js/lod.js), from the same spot in the same moment: the wind and the air stand still.
//   node tools/lod-look.mjs --at middling_wood [--mode third] [--yaw 0.785] [--pitch 0.12] [--xz x,z] [--size 1280x720] [--gfx high]
//        --tol 0,1,2 [--js "run before"] --out <dir>          -> <at>-<mode>-<tol>.png
import { open } from './cam-page.mjs'; import fs from 'node:fs'; import path from 'node:path';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const out = path.resolve(opt('out', 'lod-look')); fs.mkdirSync(out, { recursive: true });
const S = await open({ gfx: opt('gfx', 'high'), size: opt('size', '1280x720'), query: '&frozen' }), { p } = S; await p.addStyleTag({ content: 'body > *:not(#view):not(canvas) { opacity: 0 !important }' });
await S.go('town');
for (const at of opt('at', 'middling_wood').split(',')) {
  await S.go(at, opt('xz', null)); await p.waitForFunction(() => { window.__ad.render(); return window.__ad.env.tiles.idle(); }, null, { timeout: 60000 });
  for (const mode of opt('mode', 'third').split(',')) for (const tol of opt('tol', '0,1').split(',')) {
    const s = await p.evaluate(async ({ tol, mode, yaw, pitch, js }) => {
      const A = window.__ad; A.env.setClock(0.3); A.camMode(mode, mode === 'classic' ? undefined : yaw, mode === 'classic' ? undefined : pitch); A.lod(tol); if (js) await (0, eval)(js);
      const wait = ms => new Promise(r => setTimeout(r, ms)); for (let i = 0, t0 = performance.now(); performance.now() - t0 < 9000; i++) { A.render(); await wait(12); if (i > 40 && !A.lod().waiting && !A.lod().fading) break; }
      A.closeModals(); A.env.S.time = 100; A.render(); return A.lod();
    }, { tol: +tol, mode, yaw: +opt('yaw', 0.785), pitch: +opt('pitch', mode === 'first' ? 0 : 0.12), js: opt('js', null) });
    await p.screenshot({ path: path.join(out, `${at}-${mode}-${tol}.png`) }); console.log(at, mode, tol, JSON.stringify(s.drawn));
  }
}
console.log(S.bad() ? S.bad() + ' problems' : 'no errors'); await S.close(); process.exit(0);
