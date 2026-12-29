#!/usr/bin/env node
// The damage and healing meter (js/ui-meter.js) in the real game: a real fight in its rows, the two tabs, folding, what is
// remembered, what it costs, and that it covers nothing: twelve desktop windows with and without the pet bar, both phones.
//   node tools/meter-check.mjs [--shots <dir>] [--only fight|sizes|pet|phone]      about a minute, the parts side by side
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2), val = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null), shots = val('--shots') && path.resolve(val('--shots')), only = val('--only');
if (shots) fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port, errors = []; let bad = 0; const check = (c, t) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t); return c; };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const TEAM = [['Marrow', 'butcher'], ['Pim', 'hexer'], ['Oona', 'greeter'], ['Bram', 'stocker'], ['Odalys', 'bouncer']];
async function open(name, cls, pals, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block', ...opts }); await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(name + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]));
  await p.goto(`${origin}/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1&offline`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 90000 });
  await p.evaluate(async o => { const A = window.__ad, G = A.G; await A.newChar({ name: 'Ladle', cls: o.cls, race: 'hearthfolk', ruleset: 'pve' }); A.closeModals(); A.setLevel(20); A.ui.prefs.set('tips', false); o.pals.forEach(([name, cls], i) => G.invite({ id: 'k' + i, name, cls, level: 20 })); if (o.cls === 'wrangler') G.cast(0, true); }, { cls, pals });
  await p.waitForTimeout(cls === 'wrangler' ? 3600 : 800);
  return p;
}
// an enemy that lasts, and somebody who needs healing; everybody else goes home
const fight = p => p.evaluate(async () => {
  const A = window.__ad, G = A.G, h = G.hero, F = await import('./js/fight.js'), W = await import('./js/world.js'); if (G.stream) G.stream.update = () => { };
  for (const e of G.world.ents) if (e.kind === 'monster') { e.alive = false; e.despawn = true; } G.respawns = [];
  const m = F.makeMonster(G.world, W.MONSTER.weevil_rat, { x: h.x + 3, z: h.z, level: 20 }); m.maxHp = m.hp = 90000; m.speed = 0; m.abilities = []; m.specials = []; m.autoTarget = h.id; window.__m = m; G.attack(m);
});
const calm = p => p.evaluate(() => { const G = window.__ad.G; window.__m.alive = false; window.__m.despawn = true; G.hero.autoTarget = null; });
const state = p => p.evaluate(() => window.__ad.ui.UI.Meter.state());
// what it touches of the rest of the interface, the cast bar and a long prompt shown for it
const look = p => p.evaluate(() => {
  const q = s => document.querySelector(s), box = q('#meter'), cast = q('#castbar'), prompt = q('#prompt'), was = [cast.className, prompt.className, prompt.innerHTML]; cast.classList.remove('hidden'); prompt.classList.remove('hidden'); prompt.innerHTML = '<kbd>E</kbd> Talk to Marla, who keeps the till';
  const r = box.getBoundingClientRect(), hit = [], ui = window.__ad.ui.prefs.ui.scale;
  for (const s of ['#chat', '#actionbar', '#skillbar', '#itembar', '#btn-attack', '#petbar', '#castbar', '#prompt', '#me', '#party', '#menubar .micro', '#menubar .register', '#btn-orders', '#tracker', '#topright', '#targetframe', '#questarrow', '#cards'])
    for (const e of document.querySelectorAll(s)) { const b = e.getBoundingClientRect(); if (!box.hidden && b.width > 2 && b.height > 2 && b.left < r.right - 0.5 && b.right > r.left + 0.5 && b.top < r.bottom - 0.5 && b.bottom > r.top + 0.5) hit.push(s); }
  [cast.className, prompt.className, prompt.innerHTML] = was;
  const clipped = [...box.querySelectorAll('.mhead button, .mtime, .mrow b')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.left < r.left - 0.5 || b.right > r.right + 0.5 || e.scrollWidth > e.clientWidth + 1); }).map(e => e.className || e.tagName);
  const c = q('#chat').getBoundingClientRect(), a = q('#actionbar').getBoundingClientRect(), round = x => Math.round(x / ui);
  return { ...window.__ad.ui.UI.Meter.state(), hit, clipped, inside: box.hidden || (r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight), between: r.left >= c.right && r.right <= a.left, box: [r.left, r.right, r.width, r.height].map(round), chat: round(c.width), bar: round(a.left) };
});
const shot = async (p, n) => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png') }); };
const brief = s => `${s.shown ? s.mode + (s.folded ? ' folded' : '') : 'away'}, ${s.box[2]} x ${s.box[3]}, chat ${s.chat}, ${s.rows.length} rows`;
const SIZES = [[1280, 720], [1280, 760], [1330, 760], [1366, 650], [1366, 768], [1440, 900], [1536, 730], [1600, 900], [1920, 950], [1920, 1080], [2560, 1300], [3440, 1440]];
// no room between the two (the chat would be too narrow to read) in a window under 1340 wide, with letters at 130%, and at 1440 where the pet bar reaches over: there it stands above the chat
async function sizes(p, tag) {
  for (const [width, height, ui] of [...SIZES, [1280, 760, 1.3], [1920, 1080, 1.3], [1280, 760, 0.8]]) {
    await p.setViewportSize({ width, height }); await p.evaluate(u => window.__ad.ui.prefs.set('uiScale', u), ui || 1); await p.waitForTimeout(1300); const a = await look(p); await p.waitForTimeout(700); const s = await look(p), n = `${tag} ${width}x${height}${ui ? ' at ' + ui * 100 + '%' : ''}`;
    check(s.shown && !s.hit.length && !s.clipped.length && s.inside && !s.folded && (s.mode === 'slot' ? s.between : width < 1340 || ui > 1 || (tag === 'wrangler' && width === 1440)) && a.mode === s.mode && a.box.join() === s.box.join(), `${n}: ${brief(s)}${s.hit.length ? ' OVER ' + s.hit : ''}${s.clipped.length ? ' CUT ' + s.clipped : ''}${a.box.join() !== s.box.join() ? ' MOVES' : ''}`);
    if (width === 1280 && height === 760 || width === 1920 || width === 1330 || width === 3440 || width === 1440) await shot(p, `${tag}-${width}x${height}${ui ? '-' + ui * 100 : ''}`);
  }
}
const PARTS = {
  async fight() {
    const p = await open('fight', 'mender', TEAM); let s = await state(p); check(s.shown && s.rows.length === 6 && s.rows.every(r => /^[0–]$/.test(r.per)) && !s.live, 'before the first fight: everybody, no numbers'); await fight(p);
    await p.evaluate(() => { const G = window.__ad.G; window.__t = setInterval(() => { G.hero.hp = Math.min(G.hero.hp, G.hero.maxHp * 0.6); G.cast(G.abilityList().findIndex(a => a.id === 'quick_bite'), true, G.hero); G.cast(G.abilityList().findIndex(a => a.id === 'snack_break'), true, G.hero); }, 400); });
    const d0 = (await state(p)).draws; await p.waitForTimeout(8000); s = await state(p); check(s.live && s.rows.filter(r => +r.per > 0).length >= 5 && s.rows[0].bar === 100, 'a fight: ' + s.rows.map(r => `${r.name} ${r.per}`).join(', ')); check(s.draws - d0 >= 8 && s.draws - d0 <= 19, `${s.draws - d0} drawings in 8 s`);
    const nums = s.rows.map(r => +r.per); check(nums.every((n, i) => !i || nums[i - 1] >= n), 'most first'); await shot(p, 'fight-dps');
    await p.click('#meter [data-tab="healing"]'); await p.mouse.move(640, 200); s = await state(p); check(s.tab === 'healing' && s.rows.find(r => r.name === 'Ladle').per > 0 && s.rows.every((r, i) => !i || +s.rows[i - 1].per >= +r.per), 'HPS: ' + s.rows.map(r => `${r.name} ${r.per}`).join(', ')); await p.waitForTimeout(500); await shot(p, 'fight-hps');
    const cost = await p.evaluate(() => { const M = window.__ad.ui.UI.Meter; let n = 0; const t = performance.now(); let now = t + 1e6; for (; n < 2000; n++) M.sync(now += 100); return (performance.now() - t) / n * 1000; }); check(cost < 400, `${cost.toFixed(0)} microseconds a call, ten calls a second`);
    await p.evaluate(() => clearInterval(window.__t)); await calm(p); await p.waitForTimeout(6500); s = await state(p); const d1 = s.draws; check(!s.live && +s.rows[0].per > 0 && /\d:\d\d/.test(s.time), `over: the last fight stays (${s.time})`); await p.waitForTimeout(2000); s = await state(p); check(s.draws === d1, 'and nothing is drawn again');
    const b = await p.evaluate(() => { const r = document.querySelector('#meter .mrow').getBoundingClientRect(); return [r.left + 20, r.top + 5]; }); await p.mouse.move(...b); await p.waitForTimeout(200); check(/Damage[\s\S]*Healing/i.test(await p.evaluate(() => document.querySelector('#tooltip').innerText)), 'the pointer on a row: both, in full'); await shot(p, 'fight-tip'); await p.mouse.move(640, 200);
    await p.click('#chatin'); await p.waitForTimeout(400); s = await look(p); check(!s.shown || !s.hit.includes('#chat'), 'the open chat covers nothing of it'); await p.keyboard.press('Escape'); await p.waitForTimeout(700); check((await state(p)).shown, 'and it is back afterwards');
    await p.click('#meter .mfold'); await p.mouse.move(640, 200); await p.waitForTimeout(700); s = await look(p); check(s.shown && s.folded && !s.hit.length && !s.take && s.chat >= 400, `folded: ${brief(s)}`); await shot(p, 'folded');
    await p.reload(); await p.waitForFunction(() => window.__ad?.ready); check(await p.evaluate(() => { const P = window.__ad.ui.prefs; return P.get('meterTab') === 'healing' && P.get('meterOpen') === false; }), 'the tab and the fold are remembered'); await p.context().close();
  },
  async sizes() { const p = await open('sizes', 'mender', TEAM); await fight(p); await sizes(p, 'mender'); await p.evaluate(() => window.__ad.ui.prefs.set('meter', false)); await p.waitForTimeout(300); const s = await look(p); check(!s.shown && !s.take, 'off in Settings: gone, and the chat has its width'); await p.context().close(); },
  async pet() { const p = await open('pet', 'wrangler', TEAM); await fight(p); await p.waitForFunction(() => !document.querySelector('#petbar').hidden, null, { timeout: 15000 }); check(true, 'the pet bar is out'); await sizes(p, 'wrangler'); await p.context().close(); },
  async phone() {
    for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['phone-wide', { width: 844, height: 390 }]]) for (const cls of ['mender', 'wrangler']) {
      const p = await open(name, cls, TEAM.slice(0, 3), { viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await fight(p); await p.waitForTimeout(2500); let s = await look(p);
      check(!s.hit.length && s.inside && (!s.shown || s.folded), `${name}, ${cls}: ${brief(s)}${s.hit.length ? ' OVER ' + s.hit : ''}`); await shot(p, `${name}-${cls}`);
      if (s.shown) { await p.tap('#meter .mfold'); await p.waitForTimeout(900); s = await look(p); check(!s.hit.length && s.inside && !s.clipped.length, `${name}, ${cls}, opened: ${brief(s)}${s.hit.length ? ' OVER ' + s.hit : ''}${s.clipped.length ? ' CUT ' + s.clipped : ''}`); await shot(p, `${name}-${cls}-open`); }
      await p.context().close();
    }
  },
};
try { const l = Object.entries(PARTS).filter(([n]) => !only || only === n); for (let i = 0; i < l.length; i += 2) await Promise.all(l.slice(i, i + 2).map(([n, f]) => f().catch(e => { bad++; console.log(`  FAIL ${n}: ${e.message.split('\n')[0]}`); }))); } finally { await browser.close(); server.close(); }      // two at a time: this may be the PC somebody plays on
for (const e of errors) { bad++; console.log('  FAIL page error: ' + e); }
console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
