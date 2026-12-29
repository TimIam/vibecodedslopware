#!/usr/bin/env node
// The pointer over somebody, crowd control and the attack button in the real game: one enemy is attacked, a second is held by key
// from under the pointer, a friend is healed the same way; the crosshairs, the lit skills, the button for a melee and a ranged class.
//   node tools/hover-check.mjs [--shots <dir>] [--only mender|pet|butcher|ground|phone]      each about a quarter of a minute; they may run side by side
//   (a screenshot has no pointer in it: the shots draw the very picture the pointer has, where the pointer is)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2), shots = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (shots) fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port, errors = []; let bad = 0; const check = (c, t) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
async function open(name, cls, { online = null, ...opts } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block', ...opts }); await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' })); if (online) await online.install(ctx, origin);
  const page = await ctx.newPage(); page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(name + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]));
  await page.goto(`${origin}/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1${online ? '' : '&offline'}`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 90000 });
  await page.evaluate(async o => { const A = window.__ad; await A.newChar({ name: o.name, cls: o.cls, race: 'hearthfolk', ruleset: 'pve' }); A.closeModals(); if (!o.online) A.setLevel(20); window.__up = setInterval(() => { const h = A.G.hero; if (h?.alive) h.hp = h.maxHp; }, 100); }, { name, cls, online: !!online });
  return page;
}
const shot = async (p, n, clip) => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), ...(clip ? { clip } : {}) }); };
const until = async (p, f, arg, what, ms = 9000) => { let r = true; try { await p.waitForFunction(f, arg, { timeout: ms, polling: 60 }); } catch { r = false; } check(r, what); return r; };
// enemies at these places from the hero (metres), that do not walk or die, and nobody else about; the pointer's picture drawn for the shots
const stage = (p, at) => p.evaluate(async at => {
  const A = window.__ad, G = A.G, h = G.hero, F = await import('./js/fight.js'), W = await import('./js/world.js'), ok = G.world.canStand; if (G.stream) G.stream.update = () => { }; G.folk = null;
  for (const e of G.world.ents) if (e.kind === 'monster') { e.alive = false; e.despawn = true; } G.respawns = [];
  let k = 0; const free = (x, z) => { for (let i = 0; i < 16; i++) for (const r of [3, 7, 10]) if (!ok(x + Math.cos(i * 0.393) * r, z + Math.sin(i * 0.393) * r)) return false; return ok(x, z); };
  const x0 = h.x, z0 = h.z; for (; k < 6000 && !free(h.x, h.z); k++) { h.x = x0 + Math.cos(k * 2.4) * Math.sqrt(k) * 1.6; h.z = z0 + Math.sin(k * 2.4) * Math.sqrt(k) * 1.6; }
  G.world.ents.filter(e => e.kind === 'ally').forEach((e, i) => { e.x = h.x - 3; e.z = h.z + 2 + i * 2; e.maxHp = e.hp = 90000; });
  h.maxHp = h.hp = 90000; const l = at.map(([x, z]) => { const m = F.makeMonster(G.world, W.MONSTER.weevil_rat, { x: h.x + x, z: h.z + z, level: 20 }); m.maxHp = m.hp = 90000; m.speed = 0; m.ccResist = null; m.basic.damage = 0.1; m.abilities = []; m.specials = []; m.autoTarget = h.id; return m; });
  if (!document.querySelector('#fakecur')) { const c = document.createElement('div'); c.id = 'fakecur'; c.style.cssText = 'position:fixed;z-index:99;pointer-events:none;width:0;height:0'; document.body.append(c); let x = 0, y = 0; addEventListener('mousemove', ev => { x = ev.clientX; y = ev.clientY; }, true);
    setInterval(() => { const el = document.elementFromPoint(x, y), m = el && getComputedStyle(el).cursor.match(/^(url\("[^"]+"\)) (\d+) (\d+)/); if (!m) { c.innerHTML = ''; return; } c.style.left = x - m[2] + 'px'; c.style.top = y - m[3] + 'px'; if (c._m !== m[1]) { c._m = m[1]; c.innerHTML = `<img src=${m[1].slice(4, -1)}>`; } }, 30); }
  await new Promise(f => setTimeout(f, 700)); return l.map(m => m.id);
}, at);
const at = (p, id) => p.evaluate(id => { const A = window.__ad, e = A.G.world.byId(id); return A.project(e.x, 0.9 * (e.scale || 1), e.z); }, id);
const look = p => p.evaluate(() => { const A = window.__ad, G = A.G, b = document.querySelector('#btn-attack'), l = k => [...document.querySelectorAll('#skillbar .slot.' + k)].map(s => s.dataset.skill).join(); return { mood: A.hover.mood, who: A.hover.who?.id ?? null, body: document.body.dataset.aim || null, foe: l('aim-foe'), ally: l('aim-ally'), on: b.classList.contains('on'), pressed: b.getAttribute('aria-pressed'), target: G.target?.id ?? null, auto: G.hero.autoTarget ?? null, said: G.log.at(-1)?.msg }; });
const hp = (p, id) => p.evaluate(id => { const e = window.__ad.G.world.byId(id); return e.hp / e.maxHp; }, id);
const pals = (p, l) => p.evaluate(l => { const G = window.__ad.G; l.forEach((cls, i) => G.invite({ id: 'k' + i, name: ['Marrow', 'Pim', 'Oona'][i], cls, level: 20 })); }, l);
const button = async p => { const r = await p.evaluate(() => { const r = document.querySelector('#btn-attack').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); return r; };
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null, part = n => !only || only === n;
try {
  if (part('mender')) {
    console.log('a Mender with two companions'); const p = await open('Ladle', 'mender'); await pals(p, ['butcher', 'hexer']); const [one, two] = await stage(p, [[4.5, -1], [1, -6.5]]);
    await p.mouse.move(5, 400); const [x1, y1] = await at(p, one), [x2, y2] = await at(p, two);
    await p.mouse.click(x1, y1, { button: 'right' }); await until(p, id => window.__ad.G.world.byId(id).hp < 90000, one, 'a right-click attacks the first'); await until(p, id => window.__ad.G.control.attacking()?.id === id && document.querySelector('#btn-attack').classList.contains('on'), one, 'and lights the button', 1000); let s;
    await p.mouse.move(x2, y2, { steps: 3 }); await until(p, id => window.__ad.hover.who?.id === id && document.body.dataset.aim === 'foe', two, 'red over the second'); s = await look(p); check(/Sticky Floor/.test(s.foe) && !/Snack/.test(s.foe) && !s.ally, 'lit: ' + s.foe); check(/url/.test(await p.evaluate(() => getComputedStyle(document.querySelector('#view')).cursor)), 'the pointer is the reticle'); await p.waitForTimeout(1600); await shot(p, 'red');
    await p.keyboard.press('2'); await until(p, id => window.__ad.G.world.byId(id).cc.root?.until > window.__ad.G.world.t, two, '2 roots it'); s = await look(p); check(s.target === one && s.auto === one && s.on, 'the first is still the target and still attacked'); const h1 = await hp(p, one); await p.waitForTimeout(4000);
    check(await hp(p, two) === 1, 'nobody has touched the second'); check(await hp(p, one) < h1, 'the first goes on losing health'); check(await p.evaluate(id => { const w = window.__ad.G.world; return w.ents.filter(e => e.kind === 'ally').every(e => e.autoTarget !== id); }, two), 'nobody of the group is after it'); await shot(p, 'held');
    const pal = await p.evaluate(() => { const e = window.__ad.G.world.ents.find(e => e.kind === 'ally' && e.cls === 'hexer'); e.hp = 20000; return e.id; }); let [x3, y3] = await at(p, pal); await p.mouse.move(x3, y3, { steps: 3 }); await until(p, id => window.__ad.hover.who?.id === id && document.body.dataset.aim === 'ally', pal, 'green over a friend'); s = await look(p); check(/Quick Bite/.test(s.ally) && !s.foe, 'lit: ' + s.ally); await shot(p, 'green');
    const was = await hp(p, pal); await p.keyboard.press('3'); await p.waitForTimeout(200); check(await hp(p, pal) > was + 0.0005, 'and the heal lands on them'); s = await look(p); check(s.target === one && s.auto === one, 'target and attack as before');
    const f = await p.evaluate(() => { const r = [...document.querySelectorAll('#party .frame')].find(f => f._m.ent?.cls === 'butcher').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await p.mouse.move(...f); await until(p, () => window.__ad.hover.who?.cls === 'butcher' && document.body.dataset.aim === 'ally', null, 'green over a group frame'); await shot(p, 'frame');
    // the plate over a head, the camera, the interface
    const pl = await p.evaluate(id => { const d = [...document.querySelectorAll('.lbl')].find(d => d._e?.id === id), r = d.getBoundingClientRect(); return [r.left + r.width / 2, r.top + 4]; }, two); await p.mouse.move(...pl); await until(p, id => window.__ad.hover.who?.id === id, two, 'the name over an enemy counts');
    await p.mouse.move(x2, y2); await p.waitForTimeout(120); await p.mouse.down({ button: 'middle' }); await p.mouse.move(x2 + 30, y2, { steps: 4 }); await p.mouse.move(x2, y2, { steps: 4 }); await p.waitForTimeout(150); check((await look(p)).mood === null, 'not while the camera turns'); await p.mouse.up({ button: 'middle' });
    await p.mouse.move(...await button(p)); await p.waitForTimeout(200); check((await look(p)).mood === null, 'not over the action bar'); await shot(p, 'tip'); await p.context().close();
  }
  if (part('pet')) {
    console.log('a groupmate\'s pet: its bar in the owner\'s frame'); const p = await open('Ladle', 'mender');
    await p.evaluate(() => window.__ad.G.invite({ id: 'kw', name: 'Bram', cls: 'wrangler', level: 20 })); await until(p, () => document.querySelector('#party .fpet:not([hidden])'), null, "a Wrangler's pet has a bar", 15000);
    const pb = await p.evaluate(() => { const b = document.querySelector('#party .fpet:not([hidden])'), r = b.getBoundingClientRect(), e = b.closest('.frame')._m.pet; e.hp = e.maxHp * 0.3; return { id: e.id, at: [r.left + r.width / 2, r.top + r.height / 2] }; }); await p.mouse.move(...pb.at); await until(p, id => window.__ad.hover.who?.id === id && document.body.dataset.aim === 'ally', pb.id, 'green over the bar of a pet');
    const pw = await hp(p, pb.id); await until(p, () => window.__ad.G.world.t > window.__ad.G.hero.gcdUntil && !window.__ad.G.hero.cast, null, 'free to cast'); await p.keyboard.press('3'); await until(p, ([id, h]) => { const e = window.__ad.G.world.byId(id); return e.hp / e.maxHp > h + 0.01; }, [pb.id, pw], 'and the heal lands on the pet'); await shot(p, 'pet'); await p.context().close();
  }
  if (part('butcher')) {
    console.log('a Butcher, and what the button shows'); const p = await open('Cleaver', 'butcher'); const [one] = await stage(p, [[7, -2]]); await p.mouse.move(5, 400); let s = await look(p); check(!s.on && s.pressed === 'false', 'off'); await shot(p, 'button-off', { x: 340, y: 600, width: 600, height: 160 });
    await p.keyboard.press('Shift+R'); await until(p, id => window.__ad.G.world.byId(id).hp < 90000, one, 'Shift+R: runs up and hits the nearest'); s = await look(p); check(s.on && s.target === one, 'lit, and it is selected'); await p.mouse.move(5, 400); await shot(p, 'button-on', { x: 340, y: 600, width: 600, height: 160 });
    await p.mouse.click(...await button(p)); s = await look(p); check(!s.on && s.auto === null && s.target === one, 'a click turns it off, the enemy stays selected'); const h = await hp(p, one); await p.waitForTimeout(2800); check(await hp(p, one) === h, 'nothing more happens');
    await p.mouse.click(...await button(p)); await p.waitForTimeout(100); check((await look(p)).on, 'and on again'); await p.mouse.move(5, 400); await p.waitForTimeout(300); await shot(p, 'button-on', { x: 340, y: 600, width: 600, height: 160 }); await p.emulateMedia({ reducedMotion: 'reduce' }); check(await p.evaluate(() => getComputedStyle(document.querySelector('#btn-attack .lit')).animationName) === 'none', 'still when motion is reduced');
    await p.evaluate(id => { const G = window.__ad.G; G.world.byId(id).hp = 1; }, one); await until(p, () => !document.querySelector('#btn-attack').classList.contains('on'), null, 'out when it dies'); await p.context().close();
    const q = await open('Quill', 'hexer'); const [two] = await stage(q, [[9, -2]]); const x0 = await q.evaluate(() => window.__ad.G.hero.x); await q.mouse.click(...await button(q)); await until(q, id => window.__ad.G.world.byId(id).hp < 90000, two, 'a Hexer hits from where they stand'); check(await q.evaluate(() => window.__ad.G.hero.x) === x0 && (await look(q)).on, 'lit'); await shot(q, 'button-hexer', { x: 340, y: 600, width: 600, height: 160 }); await q.keyboard.press('Shift+R'); await until(q, () => !document.querySelector('#btn-attack').classList.contains('on'), null, 'off by key'); await q.context().close();
  }
  if (part('ground')) {
    console.log('from behind, in the snow, at 130%'); const p = await open('Ladle', 'mender'); await pals(p, ['butcher']); await p.evaluate(() => { const A = window.__ad; A.teleport('field', { zone: 'rimefrost_hollows' }); A.closeModals(); }); await p.waitForTimeout(2500); const ids = await stage(p, [[4, -5]]); await p.evaluate(() => { const A = window.__ad; A.ui.prefs.set('uiScale', 1.3); dispatchEvent(new Event('resize')); A.camMode('third', 0.6); }); await p.waitForTimeout(1500); await p.evaluate(id => { const A = window.__ad, h = A.G.hero, [x, z] = A.rig.heading, e = A.G.world.byId(id); e.x = h.x + x * 7 - z * 1.6; e.z = h.z + z * 7 + x * 1.6; }, ids[0]); await p.waitForTimeout(900);
    const [x, y] = await at(p, ids[0]); await p.mouse.move(x, y, { steps: 3 }); await until(p, () => document.body.dataset.aim === 'foe', null, 'red, from the ground'); await shot(p, 'ground-red'); const c = await p.evaluate(() => { const b = s => document.querySelector(s).getBoundingClientRect(), a = b('#btn-attack'), m = b('#menubar .micro'); return a.right < m.left || a.bottom <= m.top; }); check(c, 'at 130% the button is clear of the menu keys'); await p.context().close();
  }
  if (part('phone')) {
    console.log('a phone'); for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['phone-wide', { width: 844, height: 390 }]]) {
      const p = await open('Cart', 'wrangler', { viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await p.evaluate(() => { window.__ad.G.cast(0, true); }); await p.waitForTimeout(3500); await stage(p, [[4, -3]]);
      const [x, y] = await button(p); await p.touchscreen.tap(x, y); await p.waitForTimeout(300); check((await look(p)).on, name + ': a tap turns it on'); check((await look(p)).mood === null, 'and a finger is no pointer');
      const r = await p.evaluate(() => { const b = s => document.querySelector(s)?.getBoundingClientRect(), a = b('#btn-attack'), hit = r => r && r.width && !(r.right <= a.left || r.left >= a.right || r.bottom <= a.top || r.top >= a.bottom); return { size: Math.round(a.width), inside: a.left >= 0 && a.right <= innerWidth && a.bottom <= innerHeight, over: ['#petbar', '#skillbar', '#menubar .micro', '#menubar .register', '#btn-orders', '#chat', '#castbar', '#party', '#targetframe'].filter(s => hit(b(s))), bar: [Math.round(b('#actionbar').left), Math.round(b('#actionbar').right)], pet: !document.querySelector('#petbar').hidden }; });
      check(r.pet && r.inside && !r.over.length && r.size >= 40, `${name}: ${JSON.stringify(r)}`); await shot(p, name); await p.context().close();
    }
  }
} finally { await browser.close(); server.close(); }
for (const e of errors) { bad++; console.log('  FAIL page error: ' + e); }
console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
