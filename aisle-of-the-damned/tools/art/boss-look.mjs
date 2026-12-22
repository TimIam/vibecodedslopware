#!/usr/bin/env node
// A boss in its own boss room, through the game's own three cameras: a contact sheet of posed moments.
//   node aisle-of-the-damned/tools/art/boss-look.mjs --boss the_doorbuster --out sheet.png --views c:idle:0.1,f:idle:0.4:20:5.5,t:attack:0.5
//        a view is camera[zoom]:clip:moment:turn:distance     camera c (from above, c2.6 = zoom), t (behind the hero), f (first person), p (the portrait)
//        turn: degrees the boss is turned away from the hero; distance: metres between them. clip "live" = whatever it is doing.
//        [--cols 3] [--scale 0.5] [--gfx high] [--seed 7] [--dungeon raid_grand_closing] [--size 1280x720] [--js "code"]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[i + 1]; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), [W, H] = opt('size', '1280x720').split('x').map(Number);
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright-core');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: W, height: H } }); let bad = 0;
p.on('pageerror', e => { bad++; console.log('ERROR', e.message); }); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) { bad++; console.log(m.text().slice(0, 600)); } });
await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&seed=5&nointro=1&gfx=${opt('gfx', 'high')}`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
const model = await p.evaluate(async ({ boss, d, seed }) => {
  const A = window.__ad, F = await import('./js/fight.js'), M = await import('./js/world.js');
  await A.newChar({ name: 'Cleaver', cls: 'butcher', race: 'tuskling', ruleset: 'pve' }); A.setLevel(30); A.camMode('classic'); A.teleport('dungeon', { dungeon: d, seed }); A.freeze(true);
  for (const e of A.G.world.ents) if (e.kind === 'monster') e.despawn = true; F.prune(A.G.world, e => !e.despawn);
  const f = A.G.floor, r = f.rooms.at(-1), def = M.MONSTERS.find(m => m.id === boss || m.model === boss); let x = r.cx, z = r.cz;
  const m = F.makeMonster(A.G.world, def, { x, z, level: 28, rank: 'boss' }); if (!A.G.world.ents.includes(m)) A.G.world.ents.push(m); m.ai = 'scripted'; m.speed = 0; m.aggroR = 0; window.__b = m; A.closeModals(); A.render(); return m.model;
}, { boss: opt('boss', 'the_doorbuster'), d: opt('dungeon', 'raid_grand_closing'), seed: +opt('seed', 7) });
await p.addStyleTag({ content: 'body > *:not(#view):not(canvas) { opacity: 0 !important }' });
await p.evaluate(async () => { const A = window.__ad; await A.env.S.caveReady; const { surfaceState } = await import('/aisle-of-the-damned/js/surfaces.js'); for (let i = 0; i < 80; i++) { A.render(); await new Promise(r => setTimeout(r, 150)); if (i > 8 && !surfaceState().waiting && !A.models.pending) break; } });
await p.evaluate(async model => { const A = window.__ad; let ok = 0; for (let i = 0; i < 100 && ok < 6; i++) { A.G.hero.x = window.__b.x + 3; A.G.hero.z = window.__b.z + 3; A.render(); A.env.S.group.parent.traverse(n => { if (n.name === model && n.userData.clips) ok++; }); await new Promise(r => setTimeout(r, 150)); } if (!ok) { const l = []; A.env.S.group.parent.traverse(n => { if (n.userData.model) l.push(n.name); }); console.error('never appeared; there are', l.join(' '), JSON.stringify([window.__b.alive, window.__b.model, A.G.world.ents.length])); } }, model);
const tiles = [];
for (const v of String(opt('views', 'c:idle:0.1:0:4,f:idle:0.1:0:6')).split(',')) {
  const [cam, clip, t = '0', turn = '0', dist = '5'] = v.split(':');
  await p.evaluate(({ cam, clip, t, turn, dist, js, model }) => {
    const A = window.__ad, B = window.__b, h = A.G.hero, k = Math.SQRT1_2, zoom = +cam.slice(1) || 1.7;
    h.x = B.x + dist * k; h.z = B.z + dist * k; if (cam[0] === 'c') { h.x = B.x + dist; h.z = B.z + dist * 0.25; }
    h.face = Math.atan2(B.x - h.x, B.z - h.z); B.face = Math.atan2(h.x - B.x, h.z - B.z) + turn * Math.PI / 180;
    A.camMode({ c: 'classic', t: 'third', f: 'first' }[cam[0]], cam[0] === 'c' ? null : Math.PI / 4 + (cam[0] === 't' ? 0.35 : 0), cam[0] === 'f' ? -0.12 : 0.3);
    A.overview(B.x + (cam[0] === 'c' ? 0.9 : 0), B.z + 0.9, cam[0] === 'c' ? 14 / zoom * 1.6 : 0);
    if (0) { const c = A.camera(), n = Math.round(Math.log(zoom / c.zoom) / Math.log(1.1)); for (let i = 0; i < Math.abs(n); i++) document.querySelector('#view').dispatchEvent(new WheelEvent('wheel', { deltaY: n < 0 ? 100 : -100 })); }
    if (js) (0, eval)(js); A.heal(); for (let i = 0; i < 25; i++) A.render(); A.closeModals();
    let o = null; A.env.S.group.parent.traverse(n => { if (n.name === model && n.userData.clips) o = n; }); if (!o) throw Error('the boss is not in the scene');
    if (clip !== 'live') { o.rotation.y = B.face; const cl = o.userData.clips; for (const q in cl) { cl[q].stop(); cl[q].timeScale = 1; } const c = cl[clip]; if (!c) throw Error('no clip ' + clip); c.reset().setEffectiveWeight(1).play(); c.time = t * c.getClip().duration * 0.9999; c.timeScale = 0; o.userData.update(0); o.userData.update(0.2); A.env.render(0, h); }
  }, { cam, clip, t: +t, turn: +turn, dist: +dist, js: opt('js', ''), model });
  await p.waitForTimeout(250); tiles.push({ label: v, png: (await p.screenshot()).toString('base64') });
}
const cols = +opt('cols', Math.min(3, tiles.length)), sc = +opt('scale', 0.5), rows = Math.ceil(tiles.length / cols);
const s = await b.newPage({ viewport: { width: Math.round(cols * W * sc), height: Math.round(rows * H * sc) } });
await s.setContent(`<body style="margin:0;background:#111;font:14px sans-serif;color:#fff"><div style="display:grid;grid-template-columns:repeat(${cols},1fr)">${tiles.map(t => `<div style="position:relative;line-height:0"><img style="width:100%" src="data:image/png;base64,${t.png}"><b style="position:absolute;left:6px;top:14px;text-shadow:0 0 4px #000">${t.label}</b></div>`).join('')}</div>`);
await s.waitForTimeout(300); const out = path.resolve(String(opt('out', model + '.png'))); fs.mkdirSync(path.dirname(out), { recursive: true }); await s.screenshot({ path: out }); console.log('shot', out);
await b.close(); server.close(); process.exit(bad ? 1 : 0);
