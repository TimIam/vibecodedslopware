#!/usr/bin/env node
// Slash commands in the real page, headless and drawn in software: every emote's movement, /help, and two players in two
// browsers on the real migrations (tools/multiplayer-local.mjs, nothing live), one following the other.
//   AOTD_PGLITE=... node tools/slash-check.mjs --shots <dir> [--only emotes|two] [--cls bouncer,hexer]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2), opt = (k, d) => (args.includes('--' + k) ? args[args.indexOf('--' + k) + 1] : d);
const shots = path.resolve(opt('shots', 'slash-shots')), only = opt('only', ''); fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port, errors = []; let ok = 0, bad = 0, sim = null;
const check = (c, what) => { if (c) ok++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + what); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
async function page(o, install) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' })); if (install) await install(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(120000);
  p.on('pageerror', e => errors.push(o.name + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL|GPU/.test(m.text())) errors.push(o.name + ': ' + m.text().slice(0, 200)); });
  await p.goto(`${origin}/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1${o.flags || ''}`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__ad?.ready);
  await p.evaluate(async o => { const A = window.__ad; await A.newChar({ name: o.name, cls: o.cls, race: o.race || 'hearthfolk', ruleset: 'pve' }); A.closeModals(); }, o);
  return p;
}
const shot = (p, n) => p.screenshot({ path: path.join(shots, n + '.png'), timeout: 120000 });
const say = async (p, text) => { await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Enter'); await p.fill('#chatin', text); await p.keyboard.press('Enter'); };
const log = p => p.evaluate(() => window.__ad.G.log.map(l => l.msg));
const until = async (p, f, a, what, ms = 60000) => { let r = true; try { await p.waitForFunction(f, a, { timeout: ms, polling: 200 }); } catch { r = false; } check(r, what); if (!r) console.log('       log:', (await log(p)).slice(-6)); };
const said = (p, t, what) => until(p, t => window.__ad.G.log.some(l => l.msg.includes(t)), t, what);

try {
  if (only !== 'two') for (const cls of opt('cls', 'bouncer,hexer').split(',')) {
    const p = await page({ name: 'Mime', cls, flags: '&offline&frozen' });
    await p.evaluate(() => { const A = window.__ad; A.teleport('town'); A.render(); });
    await p.waitForFunction(() => { window.__ad.render(); return !!window.__ad.heroObj()?.userData.char; });
    const url = await p.evaluate(async () => {
      const { EMOTES } = await import('/aisle-of-the-damned/js/commands.js'), A = window.__ad, W = 230, H = 290, cv = document.createElement('canvas'), names = [...new Set(Object.values(EMOTES).map(e => e[2]))], tiles = [['standing', 1], ...names.map(n => [n, n === 'bow' ? 1.1 : 0.8])]; tiles.push(['dance', 1.2], ['sit', 3]);
      cv.width = W * 6; cv.height = H * Math.ceil(tiles.length / 6); const g = cv.getContext('2d'), R = A.renderer, { PerspectiveCamera } = await import('three'), cam = new PerspectiveCamera(24, innerWidth / innerHeight, 0.1, 200);
      const o = A.heroObj(), c = o.userData.char, f = o.rotation.y + 0.45; for (let i = 0; i < 3; i++) await new Promise(r => setTimeout(r, 300));
      tiles.forEach(([n, t], i) => {
        c.em = null; c.emW = 0; if (n !== 'standing' && !c.emote(n)) throw Error('no gesture ' + n);
        for (let k = 0; k < t * 30; k++) o.userData.update(1 / 30);
        cam.position.set(o.position.x + Math.sin(f) * 6.4, 1.9, o.position.z + Math.cos(f) * 6.4); cam.lookAt(o.position.x, 1.15, o.position.z); cam.updateMatrixWorld();
        R.render(A.scene, cam); const s = R.domElement, h = s.height, w = h * W / H; g.drawImage(s, (s.width - w) / 2, 0, w, h, (i % 6) * W, Math.floor(i / 6) * H, W, H);
        g.fillStyle = '#fff'; g.font = 'bold 18px sans-serif'; g.fillText(n, (i % 6) * W + 8, Math.floor(i / 6) * H + 22);
      });
      return cv.toDataURL('image/png');
    });
    fs.writeFileSync(path.join(shots, `emotes-${cls}.png`), Buffer.from(url.split(',')[1], 'base64')); check(true, 'emote sheet: ' + cls);
    if (cls === 'bouncer') {
      await p.evaluate(() => window.__ad.ui.UI.Prefs.set('tips', false)); await say(p, '/help'); await p.waitForTimeout(400); await p.evaluate(() => window.__ad.render()); await shot(p, 'help');
      check((await log(p)).includes('Chat commands'), '/help prints the list'); await p.keyboard.press('Escape');
      await p.keyboard.press('Enter'); await p.fill('#chatin', '/unf'); await p.press('#chatin', 'Tab'); const a = await p.inputValue('#chatin'); await p.press('#chatin', 'Tab'); check(a === '/unfollow ' && (await p.inputValue('#chatin')) === '/unfriend ', 'Tab finishes a command, again gives the next'); await p.fill('#chatin', ''); await p.press('#chatin', 'Tab'); check((await p.textContent('#chatbar .chan')) === 'Party', 'and still changes the channel otherwise'); await p.keyboard.press('Escape');
    }
    await p.context().close();
  }
  if (only !== 'emotes') {
    const { start } = await import('./multiplayer-local.mjs'); sim = await start(); const inst = c => sim.install(c, origin);
    const A = await page({ name: 'Ann Lee', cls: 'mender', race: 'mosskin' }, inst), B = await page({ name: 'Bob', cls: 'butcher' }, inst);
    for (const p of [A, B]) await p.evaluate(() => { const G = window.__ad.G; G.enter('town'); window.__ad.closeModals(); });
    await until(A, () => window.__ad.G.others.some(o => o.real && o.name === 'Bob'), null, 'Ann sees Bob in town', 120000);
    const gap = () => A.evaluate(() => { const G = window.__ad.G, o = G.others.find(o => o.name === 'Bob'); return o ? Math.hypot(o.x - G.hero.x, o.z - G.hero.z) : 999; });
    // Bob walks off, round whatever stands in the way, 25 m or so
    const spot = await B.evaluate(async () => { const G = window.__ad.G, { pathTo } = await import('/aisle-of-the-damned/js/nav.js'), h = G.hero; for (let k = 0; k < 40; k++) { const a = k * 0.7, x = h.x + Math.sin(a) * 26, z = h.z + Math.cos(a) * 26, w = pathTo(G.world.canStand, h.x, h.z, x, z, 0.2); if (w?.length > 1 && G.world.canStand(x, z)) return { x, z, bends: w.length }; } return { x: h.x + 20, z: h.z, bends: 0 }; });
    await say(A, '/follow bob'); await said(A, 'You are following Bob', 'Ann follows Bob');
    await B.evaluate(s => { window.__ad.G.moveTo = { x: s.x, z: s.z }; }, spot);
    await A.waitForTimeout(9000); await shot(A, 'following');
    await until(B, () => !window.__ad.G.moveTo, null, `Bob got there (${spot.bends} corners)`, 180000);
    await until(A, () => { const G = window.__ad.G, o = G.others.find(o => o.name === 'Bob'); return o && Math.hypot(o.x - G.hero.x, o.z - G.hero.z) < 3.7 && window.__ad.follow.on; }, null, 'and Ann is right behind him', 120000); console.log('       ' + (await gap()).toFixed(1) + ' m'); await shot(A, 'followed');
    await say(B, '/wave Ann'); await said(A, 'Bob waves at Ann Lee.', 'Ann reads that Bob waves at her');
    check(await A.evaluate(() => { const o = window.__ad.G.others.find(o => o.name === 'Bob'); return !!window.__ad.objOf('o' + o.id)?.userData.char.em; }), 'and sees him do it'); await shot(A, 'bob-waves');
    await say(A, '/sit'); await said(B, 'Ann Lee sits down', 'Bob reads that Ann sits down'); await B.waitForTimeout(1500); await shot(B, 'ann-sits');
    await say(A, '/folow Bob'); await said(A, 'Did you mean /follow?', 'a slip is caught'); check(!(await log(B)).some(m => m.includes('folow')), 'and not said to Bob');
    await say(A, '/assist Bob'); await said(A, 'is not told what Bob is fighting', '/assist is honest about players outside a dungeon');
    await say(A, '/invite Bob'); await until(B, () => !!document.querySelector('#invites .inv'), null, 'an invite'); await say(B, '/yes'); await until(A, () => window.__ad.G.social.members().length === 1, null, '/yes takes it');
    await say(A, '/roll 5-10'); await said(B, '[Party] Ann Lee: rolls', 'the group sees the roll');
    await say(B, '/afk tea'); await say(A, '/w Bob hi'); await said(A, '[Whisper] Bob: [Away] tea', 'an away message comes back');
    const o = await A.evaluate(() => { const A = window.__ad, o = A.G.others.find(o => o.name === 'Bob'); A.G.pvp = A.G.pvp; return A.project(o.x, 1.2, o.z); }); await A.evaluate(() => document.activeElement?.blur()); await A.mouse.click(o[0], o[1], { button: 'right' });
    check(await A.locator('#pmenu button', { hasText: 'Stop following' }).count() === 1, 'the menu on Bob has Follow'); await shot(A, 'menu'); await A.keyboard.press('Escape');
    check(await A.evaluate(() => window.__ad.follow.on), 'Esc on the menu closes the menu only'); await A.keyboard.press('Escape'); check(!(await A.evaluate(() => window.__ad.follow.on)), 'the next Esc stops following');
    await say(A, '/target bob'); await say(A, '/f'); await until(A, () => window.__ad.follow.on, null, '/f alone follows the player picked with /target');
    await B.evaluate(() => window.__ad.G.enter('field', { zone: 'middling_wood', from: 'town' })); await until(A, () => !window.__ad.follow.on, null, 'Bob leaves town: it ends'); check((await A.evaluate(() => window.__ad.G.mode)) === 'town', 'and Ann stays'); console.log('       ' + (await log(A)).filter(m => /stopped following/.test(m)).at(-1));
  }
} catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 3).join(' ')); }
check(!errors.length, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
console.log(`slash check: ${ok} passed, ${bad} failed`);
await browser.close(); server.close(); await sim?.close(); process.exit(bad ? 1 : 0);
