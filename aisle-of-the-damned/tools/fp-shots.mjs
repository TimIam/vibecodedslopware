// First person arms on one sheet: races x classes x states, each cell the real game's own picture (the panels left out).
//   node tools/fp-shots.mjs --out <dir> [--name sheet] [--race hearthfolk,glimmerfae|all] [--cls butcher,mender|all] [--state idle,guard|all]
//        [--fov 74,100] [--pitch 0.05] (up is less than 0) [--gear none|common|rare|legendary] [--at furrowfield] [--cell 480x270] [--cols 6] [--hud] [--look '{"instrument":{"base":"lute"}}']
//        [--js "code run before each cell"]    --hud: also a full picture with the panels, for each cell
// --look: worn instead of the hero's own gear.
import { open } from './cam-page.mjs'; import fs from 'node:fs'; import path from 'node:path';
import { RACES, CLASSES, STATES, pose } from './fp-poses.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[i + 1]; };
const many = (k, all, d) => { const v = opt(k, d); return v === 'all' ? all : String(v).split(','); }, out = path.resolve(opt('out', 'fp-shots')), name = opt('name', 'sheet'); fs.mkdirSync(out, { recursive: true });
const races = many('race', RACES, 'hearthfolk'), classes = many('cls', CLASSES, 'shoplifter'), states = many('state', Object.keys(STATES), 'idle'), fovs = many('fov', [50, 74, 100], '74').map(Number), pitches = many('pitch', [-0.6, 0.05, 0.6], '0.05').map(Number), gear = opt('gear', 'none'), look = opt('look', null);
const [w, h] = opt('cell', '480x270').split('x').map(Number), S = await open({ size: opt('size', '1134x638'), cls: classes[0], race: races[0] }), { p } = S; let n = 0; const total = races.length * classes.length * states.length * fovs.length * pitches.length, cols = Math.min(total, +opt('cols', Math.max(1, states.length * fovs.length * pitches.length)));
await p.evaluate(({ w, h, cols, rows }) => { const c = window.__sheet = document.createElement('canvas'); c.width = w * cols; c.height = h * rows; }, { w, h, cols, rows: Math.ceil(total / cols) });
for (const cls of classes) for (const race of races) {
  if (n) await p.evaluate(async o => { await __ad.newChar({ name: 'Cleaver', cls: o.cls, race: o.race, ruleset: 'pve' }); __ad.closeModals(); __ad.setLevel(30); __ad.heal(); }, { cls, race });
  if (gear !== 'none') await p.evaluate(g => __ad.dress(g), gear);
  if (n) await p.evaluate(at => { __ad.teleport('field', { zone: at }); __ad.freeze(true); }, opt('at', 'furrowfield')); else await S.go(opt('at', 'furrowfield')); await S.settle(n ? 4000 : 6000);
  for (const state of states) for (const fov of fovs) for (const pitch of pitches) {
    await p.evaluate(pose, { state: STATES[state], look: look && JSON.parse(look), pitch, fov, js: opt('js', null) });
    await p.evaluate(({ i, w, h, cols, text }) => { const A = __ad, x = __sheet.getContext('2d'), X = i % cols * w, Y = Math.floor(i / cols) * h; A.render(); x.drawImage(A.renderer.domElement, X, Y, w, h); x.font = '13px sans-serif'; x.fillStyle = '#000a'; x.fillRect(X, Y, x.measureText(text).width + 10, 18); x.fillStyle = '#fff'; x.fillText(text, X + 5, Y + 13); }, { i: n, w, h, cols, text: [cls, race, state, fov === 74 ? '' : 'fov ' + fov, pitch === 0.05 ? '' : 'pitch ' + pitch].filter(Boolean).join(' ') });
    if (opt('hud', false)) await p.screenshot({ path: path.join(out, [name, cls, race, state, fov, pitch].join('-') + '.png'), timeout: 180000 }); n++;
  }
  console.log(cls, race, n + '/' + total);
}
const url = await p.evaluate(() => __sheet.toDataURL('image/png')); fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
console.log(path.join(out, name + '.png'), S.bad() ? S.bad() + ' problems' : 'no errors'); await S.close(); process.exit(0);
