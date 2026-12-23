// Pictures of the open world and the shop from all three cameras (dungeons: tools/dungeon-shots.mjs).
//   node tools/camera-shots.mjs --at furrowfield,town,city:brindlemarket,shop --out <dir> [--modes classic,third,first] [--yaw 0.8,2.4] [--pitch 0.1]
//        [--xz x,z] [--phase 0.3] (hour of the day, 0..1) [--gfx high] [--clean] [--cls butcher] [--race hearthfolk] [--size 1280x720] [--js "code run before each picture"]
// Prints page errors and, for each picture, draw calls, triangles and the time of a frame.
import { open, sleep } from './cam-page.mjs'; import fs from 'node:fs'; import path from 'node:path';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[i + 1]; };
const out = path.resolve(opt('out', 'camera-shots')); fs.mkdirSync(out, { recursive: true });
const S = await open({ size: opt('size', '1280x720'), cls: opt('cls', 'butcher'), race: opt('race', 'hearthfolk'), gfx: opt('gfx', null) }), { p } = S;
if (opt('clean', false)) await p.addStyleTag({ content: 'body > *:not(#view):not(canvas) { opacity: 0 !important }' });
for (const place of opt('at', 'furrowfield').split(',')) {
  await S.go(place, opt('xz', null));
  for (const phase of String(opt('phase', '0.3')).split(',')) for (const m of opt('modes', 'classic,third,first').split(',')) for (const yaw of String(opt('yaw', '0.785')).split(',')) {
    const s = await S.shot(m, m === 'classic' && opt('yaw', null) == null ? null : +yaw, opt('pitch', null) == null ? undefined : +opt('pitch'), +phase, opt('js', null));
    await sleep(300); await p.evaluate(() => window.__ad.render());
    const f = `${place.replace(':', '-')}-${phase}-${m}-${yaw}.png`; await p.screenshot({ path: path.join(out, f) }); console.log(f, JSON.stringify(s));
  }
}
console.log(S.bad() ? S.bad() + ' problems' : 'no errors'); await S.close(); process.exit(0);
