#!/usr/bin/env node
// The hero on the character screens (js/ui-hero-stage.js), checked in a real page: the one being made follows race
// and class, an owned one wears its own gear (from this browser's save, or from the server online), it walks, turns
// and can be dragged, one hero is on show whatever is clicked in a hurry, and nothing of it is left in the world.
//   node aisle-of-the-damned/tools/hero-stage.mjs [--out <dir>]      (pictures only with --out)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), o = process.argv.indexOf('--out'), out = o > 0 ? path.resolve(process.argv[o + 1]) : null;
if (out) fs.mkdirSync(out, { recursive: true });
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright-core');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const failed = [], errors = [];
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : info); if (!ok) failed.push(name); };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  p.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 400)));
  const st = () => p.evaluate(() => __ad.ui.UI.Menu.heroState());
  const until = async (test, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms;) { const s = await st(); if (s && test(s)) return s; await p.waitForTimeout(80); } return (await st()) || {}; };
  const shows = model => until(s => s.model === model && !s.waiting && s.drawn > 4);
  const shot = n => out && p.screenshot({ path: path.join(out, n + '.png') });
  const load = async () => { await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 }); };
  const toChars = async () => { await p.click('.fe-title [data-fe="play"]'); await p.click('.fe-servers [data-fe="pick"]'); };
  await p.goto(`http://127.0.0.1:${srv.address().port}/aisle-of-the-damned/?offline&fullflow&seed=7`); await load(); await toChars();

  // ---- making one
  let s = await shows('bouncer|hearthfolk');
  check('somebody stands there before a class is picked', s.model === 'bouncer|hearthfolk', JSON.stringify(s));
  await p.click('#races .card-opt:nth-child(4)'); await p.click('#classes .card-opt[data-cls="butcher"]');
  s = await shows('butcher|tuskling');
  check('it follows race and class, in a new hire\'s clothes', s.model === 'butcher|tuskling' && s.look?.main_hand && !s.look.head, JSON.stringify(s));
  const later = await until(x => x.walking > 1.2 && Math.abs(x.yaw - s.yaw) > 0.1);
  check('it walks and turns', later.walking > 1.2 && later.yaw > s.yaw, JSON.stringify(later));
  await shot('create');
  for (const c of ['hexer', 'greeter', 'stocker', 'mender']) await p.click(`#classes .card-opt[data-cls="${c}"]`);
  s = await shows('mender|tuskling'); await p.waitForTimeout(700); s = await st();
  check('clicking in a hurry ends on the last one', s.model === 'mender|tuskling' && await p.locator('.hero-stage canvas').count() === 1, JSON.stringify(s));
  check('its name says who it is', /Mender/.test(await p.textContent('.hs-cap b')));
  const fits = await p.evaluate(() => document.querySelector('#join').getBoundingClientRect().bottom <= innerHeight);
  check('the form still fits a 1280x800 window', fits);

  // ---- choosing one of yours
  await p.evaluate(() => {
    const g = (base, rarity, level) => ({ type: 'gear', base, rarity, level }), suit = (r, l) => Object.fromEntries(['head', 'shoulders', 'chest', 'hands', 'waist', 'legs', 'feet'].map(k => [k, g('armor', r, l)]));
    const mk = (name, cls, race, level, equip, flags = {}) => ({ name, cls, race, level, gold: 900, ruleset: 'pve', zone: 'town', equip, flags });
    localStorage.setItem('aotd.save.v1', JSON.stringify({ Marrow: mk('Marrow', 'bouncer', 'tuskling', 24, { ...suit('epic', 24), main_hand: g('mace', 'epic', 25) }, { legendaries: ['leg_bag_holding_on'] }), Pip: mk('Pip', 'shoplifter', 'mosskin', 6, { chest: g('armor', 'uncommon', 6), main_hand: g('dagger', 'uncommon', 6) }) }));
    localStorage.setItem('aotd.last.v1', JSON.stringify({ name: 'Marrow', ruleset: 'pve', played: { Marrow: Date.now() } }));
  });
  await p.reload(); await load(); await toChars();
  s = await shows('bouncer|tuskling');
  check('your character wears its own gear', s.look?.head?.rarity === 'epic' && s.look.main_hand?.level === 25 && !s.look.off_hand && s.bag, JSON.stringify(s));
  await shot('characters');
  await p.click('.cslot[data-name="Pip"]'); s = await shows('shoplifter|mosskin');
  check('picking another shows that one', s.look?.main_hand?.base === 'dagger' && !s.look.head && !s.bag && await p.textContent('.hs-cap b') === 'Pip', JSON.stringify(s));
  const box = await p.locator('.hero-stage').boundingBox();
  await p.mouse.move(box.x + 100, box.y + 150); await p.mouse.down(); await p.mouse.move(box.x + 300, box.y + 150, { steps: 4 }); await p.mouse.up();
  check('dragging turns it', (await st()).yaw - s.yaw > 1.5);

  // ---- online the server says what it wears, not an old save here
  await p.evaluate(() => {
    const net = __ad.net._net(); window.__was = { mode: net.mode, r: net.characterRoster };
    const row = (id, name, cls, race) => ({ serverCharacterId: id, serverId: 1, server: 'PvE-1', ruleset: 'pve', agents: false, name, race, cls, level: 24, gold: 5, zone: 'town' });
    net.mode = 'online'; net.characterRoster = async () => [row('a1', 'Marrow', 'bouncer', 'tuskling'), row('b2', 'Pip', 'shoplifter', 'mosskin')];
    net.rosterGear = async ids => { if (ids.join() !== 'a1,b2') throw new Error('ids'); await new Promise(r => setTimeout(r, 300)); return { a1: { equip: { chest: { base: 'armor', rarity: 'rare', level: 20 } }, bag: false }, b2: { equip: {}, bag: false } }; };
    __ad.ui.UI.Menu.go('servers');
  });
  await p.click('.fe-servers [data-fe="pick"]'); await p.waitForSelector('.cslot[data-key="a1"]'); await p.click('.cslot[data-key="a1"]');
  s = await until(x => x.model === 'bouncer|tuskling' && !x.waiting && x.look?.chest?.rarity === 'rare');
  check('online it wears what the server says', s.look?.chest?.rarity === 'rare' && !s.look.head && !s.bag, JSON.stringify(s));
  await p.click('.cslot[data-key="b2"]'); s = await shows('shoplifter|mosskin');
  check('and nothing at all when it wears nothing', s.look && !Object.keys(s.look).length, JSON.stringify(s));

  // ---- a phone, then into the world
  await p.reload(); await load(); await p.setViewportSize({ width: 390, height: 844 }); await toChars(); await shows('bouncer|tuskling');
  check('nothing runs off a phone', await p.evaluate(() => document.querySelector('#title').scrollWidth <= innerWidth + 1 && document.querySelector('.hero-stage canvas').getBoundingClientRect().height > 100));
  await shot('phone'); await p.setViewportSize({ width: 1280, height: 800 });
  await p.click('.fe-chars [data-fe="enter"]'); await p.waitForFunction(() => document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 }); await p.waitForTimeout(500);
  s = await st();
  check('in the world it is gone', !s.on && !s.model && await p.locator('.hero-stage').count() === 0, JSON.stringify(s));
  check('and your hero stands there', await p.evaluate(() => !!__ad.heroObj()?.userData.char));
} catch (e) { errors.push(String(e.stack || e).slice(0, 600)); }
await b.close(); srv.close();
console.log(JSON.stringify({ failed, errors })); process.exit(failed.length || errors.length ? 1 : 0);
