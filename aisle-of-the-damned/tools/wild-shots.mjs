#!/usr/bin/env node
// Felling a tree, digging up a wild crop and picking a wild fruit tree in the real client, with the E key, headless; and
// what the wild nodes cost to draw. Serves the repo root itself and drives the game through window.__ad (tools/smoke.mjs).
//   node aisle-of-the-damned/tools/wild-shots.mjs --scene fell|pick|night|third|zones|above|perf|tour|forest [--shots <dir>] [--js <another js folder>] [--gpu]
// One scene a run, small, and never longer than three minutes (--stop <seconds>).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const shots = path.resolve(opt('shots', path.join(here, '..', 'docs', 'shots', 'wild')));
fs.mkdirSync(shots, { recursive: true });
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const js = opt('js', null), at = path.join(root, 'aisle-of-the-damned', 'js') + path.sep; if (js && f.startsWith(at)) f = path.join(path.resolve(js), f.slice(at.length));
  if (!js && !f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?seed=4242&frozen&notutorial&offline&gfx=${opt('gfx', 'soft')}`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...(opt('gpu', false) ? [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [], scene = opt('scene', 'fell'); setTimeout(() => { console.log('stopped: out of time', errors.slice(0, 6).join('\n')); browser.close().finally(() => process.exit(2)); }, 1000 * opt('stop', 180));
let bad = 0;
const check = (name, ok, more = '') => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (more ? '  ' + more : '')); };
try {
  const page = await (await browser.newContext({ deviceScaleFactor: scene === 'close' ? 2 : 1, viewport: scene === 'perf' ? { width: 320, height: 180 } : { width: 960, height: 540 } })).newPage();
  await page.addInitScript(() => { Object.defineProperty(navigator, 'doNotTrack', { value: '1' }); window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 1200); });      // the script asks for its own pictures: a slow machine need not draw the rest
  page.on('pageerror', e => { errors.push(String(e.stack || e).slice(0, 700)); console.log('page error', errors.at(-1)); });
  page.on('console', m => { if (/wild model|stump model|Shader Error|INVALID_/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.setDefaultTimeout(0);
  const ev = (fn, a) => page.evaluate(fn, a);
  const shot = async name => { await ev(() => window.__ad.render()); await page.screenshot({ path: path.join(shots, name + '.png') }); console.log('shot', name, Math.round(performance.now() / 1000) + ' s'); };
  await page.goto(url, { waitUntil: 'load', timeout: 0 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 0, polling: 250 });
  console.log('loaded after', Math.round(performance.now() / 1000), 's');
  await ev(() => window.__ad.newChar({ name: 'Woody', race: 'tuskling', cls: 'bouncer', ruleset: 'pve' }));
  await page.waitForFunction(() => window.__ad.G.mode === 'field', null, { timeout: 0, polling: 250 });
  console.log('in a field after', Math.round(performance.now() / 1000), 's');
  const go = zone => ev(z => { const A = window.__ad; A.closeModals(); A.teleport('field', { zone: z }); A.closeModals(); for (const e of A.G.world.ents) if (e.kind === 'monster') e.despawn = true; A.freeze(true); }, zone);
  // stand by the nth node of a kind that has a neighbour (its stand)
  const by = (kind, tier = 0, nth = 0) => ev(([kind, tier, nth]) => { const A = window.__ad, G = A.G, n = G.zone.nodes.filter(x => x.kind === kind && G.nodeReady(x) && (!tier || x.tier === tier)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[nth]; for (const e of G.world.ents) if (e.kind === 'monster') e.despawn = true; A.teleport({ x: n.x + 1.3, z: n.z + 0.9 }); G.hero.face = Math.atan2(-1.3, -0.9); A.step(100); A.render(); return { id: n.id, mat: n.mat, name: n.name, near: G.nearest()?.id }; }, [kind, tier, nth]);
  // the rules run in full, and the picture catches up in a few frames
  const step = ms => ev(ms => { const A = window.__ad, clear = () => { for (const e of A.G.world.ents) if (e.kind === 'monster') e.despawn = true; }; for (let t = 0; t < ms - 60; t += 1000 / 60) { clear(); A.G.step(1 / 60); A.wild?.sync(1 / 60, 48); } for (let k = 0; k < 4; k++) { clear(); A.step(17); } }, ms);
  const clock = c => ev(c => { window.__ad.env.S.clock = c; }, c);
  if (scene === 'tour') {      // --spots zone/material[/how],...   how: cut (a tree half way through, then as it falls), third, or the nth one
    await ev(() => { const P = window.__ad.G; for (const k of ['farming', 'lumberjacking']) { P.learnSecondary(k); P.char.prof.secondary[k] = 300; } });
    let last = '';
    for (const spot of String(opt('spots', 'furrowfield/crate_pine/cut')).split(',')) {
      const [zone, mat, how = '0'] = spot.split('/'); if (zone !== last) { await go(zone); await clock(+opt('clock', 0.4)); last = zone; }
      await ev(([mat, nth]) => { const A = window.__ad, G = A.G, n = G.zone.nodes.filter(x => x.mat === mat && G.nodeReady(x))[nth * 7]; A.camMode('classic'); A.teleport({ x: n.x + (n.kind === 'crop' ? 1.6 : 1.1), z: n.z + (n.kind === 'crop' ? 1.2 : 0.8) }); G.hero.face = Math.atan2(n.x - G.hero.x, n.z - G.hero.z); A.step(60); A.render(); window.spot = n.id; }, [mat, +how || 0]);
      if (how === 'third') await ev(() => window.__ad.camMode('third', 0.6, 0.2));
      await page.waitForTimeout(1500);
      if (how !== 'cut') { await step(200); await shot('20-' + spot.replaceAll('/', '-')); continue; }
      await ev(() => window.__ad.G.gather(window.spot)); await step(1150); check(mat + ' under the axe', await ev(() => window.__ad.G.hero.chopping?.swing >= 1)); await shot('20-' + mat + '-cut');
      await step(1500); check(mat + ' felled', await ev(m => (window.__ad.G.counts()[m] || 0) > 0, mat)); await step(650); await shot('20-' + mat + '-falls');
    }
  } else if (scene === 'close') {      // --spots zone/material[/thing it climbs[/nth]],...   from near by, nobody in the way
    await page.addStyleTag({ content: '#hud, #labels, .banner, #zonebanner { visibility: hidden !important; }' }); let last = '';
    for (const spot of String(opt('spots', 'foothill_lots/crop_snow_pea/rock')).split(',')) {
      const [zone, mat, on = '', nth = '0'] = spot.split('/'); if (zone !== last) { await go(zone); await clock(+opt('clock', 0.4)); last = zone; }
      const got = await ev(([mat, on, nth]) => { const A = window.__ad, G = A.G, n = G.zone.nodes.filter(x => x.mat === mat && (!on || x.on?.name === on))[+nth]; if (!n) return null; A.camMode('classic'); A.teleport({ x: n.x - 2.6, z: n.z + 2.6 }); A.step(60); A.render(); window.spot = n; return n.on || n.name; }, [mat, on, nth]);
      if (!got) { check(spot, false, 'none'); continue; }
      await page.waitForTimeout(1200); await step(150); await ev(() => { window.__ad.heroObj().visible = false; });
      const w = await ev(() => { const w = window.__ad.wild.live.get(window.spot), m = []; w?.out.traverse(o => o.isMesh && m.push(Math.round(o.geometry.index.count / 3))); return m; }); check(spot, w.length > 0, 'triangles ' + w);
      await ev(() => window.__ad.render()); const [x, y] = await ev(() => { const n = window.spot, p = window.__ad.project(n.x, 0.5, n.z); return p; }); await page.screenshot({ path: path.join(shots, 'close-' + spot.replaceAll('/', '-') + '.png'), clip: { x: Math.max(0, Math.min(960 - 340, x - 170)), y: Math.max(0, Math.min(540 - 280, y - 160)), width: 340, height: 280 } });
    }
  } else if (scene === 'forest') {      // --spots zone/model[/slope|raised],...   an ordinary tree of the scenery (or, for model, a wood id: a lumber tree): chopped, fallen, a stump, grown again
    await ev(() => { const P = window.__ad.G; for (const k of ['farming', 'lumberjacking']) { P.learnSecondary(k); P.char.prof.secondary[k] = 300; } });
    let last = ''; const state = () => ev(() => { const A = window.__ad, w = A.wild.live.get(window.node), t = window.node.tree; return { copy: !t || !!w?.hold.visible, down: !t || !!t.down, stump: !!w?.stump?.visible, tree: !!w?.o.visible, live: [...A.wild.live.keys()].filter(n => n.plain).length }; });
    const close = async name => { await page.screenshot({ path: path.join(shots, '30-' + name + '.png'), clip: { x: 340, y: 60, width: 600, height: 420 } }); };
    for (const spot of String(opt('spots', 'furrowfield/tree_oak')).split(',')) {
      const [zone, model, where = ''] = spot.split('/'), pic = model + (where && '-' + where); if (zone !== last) { await go(zone); await clock(+opt('clock', 0.4)); last = zone; }
      const it = await ev(([model, where]) => {
        const A = window.__ad, G = A.G, F = G.forest(), h = G.hero, far = n => G.zone.nodes.every(o => Math.hypot(o.x - n.x, o.z - n.z) > 6);
        const L = G.zone.land, lies = n => { if (!where) return true; const h = L.at(n.x, n.z), t = Math.hypot(...L.tilt(n.x, n.z)); return !L.edgeNear(n.x, n.z, 9) && (where === 'slope' ? t > 0.25 : h > 2 && t < 0.1); };
        const n = (/^tree_/.test(model) ? F.near(0, 0, 900) : G.zone.nodes.filter(n => n.kind === 'tree' && n.mat === model)).filter(n => lies(n) && (!n.plain ? F.near(n.x, n.z, 5).length === 0 : n.tree.name === model && far(n) && F.near(n.x, n.z, 5).length === 1) && G.world.canStand(n.x + 1.1, n.z - 1.1)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[2]; if (!n) return null;
        window.node = n; Object.defineProperty(h.stats, 'dmgTaken', { get: () => 0, set() {}, configurable: true });      // a monster that comes back mid-swing must not stop the axe
        A.camMode('classic'); A.teleport({ x: n.x + 1.1, z: n.z - 1.1 }); h.face = Math.atan2(n.x - h.x, n.z - h.z); A.step(60); A.render(); return { name: n.name, mat: n.mat, all: F.count };
      }, [model, where]);
      if (!it) { check(model + ' found', false); continue; }
      await page.waitForTimeout(1500); await step(100); const near = await ev(() => window.__ad.G.nearest()?.label); check(model + ' is what E is for', /lumberjacking/.test(near) && near.startsWith(it.name), near + ', ' + it.all + ' ordinary trees in the zone');
      await shot('30-' + pic + '-stands'); const had = await ev(m => window.__ad.G.counts()[m] || 0, it.mat); await page.keyboard.press('e'); await step(1150);
      let v = await state(); check('the copy stands in for it', v.copy && v.down && v.tree && !v.stump, JSON.stringify(v)); await shot('30-' + pic + '-cut');
      const off = await ev(() => { const A = window.__ad, n = window.node, w = A.wild.live.get(n); let y = null; A.scene.onAfterRender = () => { y = w.out.matrixWorld.elements[13]; }; A.render(); A.scene.onAfterRender = () => {}; return y == null ? null : y - A.landAt(n.x, n.z) - A.env.heightAt(n.x, n.z); }); check('it stands on the ground', off != null && Math.abs(off) < 0.05, off?.toFixed(3) + ' m off');
      await step(1500); check('its wood is in the bag', await ev(([m, had]) => (window.__ad.G.counts()[m] || 0) > had, [it.mat, had]), it.mat + ': ' + await ev(() => window.__ad.G.log.slice(-2).map(l => l.msg).join(' | '))); await step(250); await close(pic + '-falls'); await step(650); await close(pic + '-down'); await step(3000); if (opt('gpu', false)) await ev(() => { for (let k = 0; k < 270; k++) window.__ad.step(17); });      // the leaves and dust in the air fall by drawn frames only
      v = await state(); check('a stump is left', v.stump && !v.tree && v.down, JSON.stringify(v)); await close(pic + '-stump');
      await ev(() => { window.__ad.G.time += 60; }); await step(200); v = await state(); check('it grows back into the wood', !/^tree_/.test(model) ? v.tree && !v.stump : !v.down && !v.copy, JSON.stringify(v)); await shot('30-' + pic + '-back');
    }
  } else if (scene === 'perf') {
    for (const zone of [opt('zone', 'middling_wood')]) {
      await go(zone); await clock(0.4); await page.waitForTimeout(4000);
      const r = await ev(async () => { const A = window.__ad, G = A.G, out = []; const R = A.renderer; R.info.autoReset = false;
        for (const mode of ['classic', 'third']) { A.camMode(mode, 0.6, 0.12); let bare = 0, bareTris = 0, calls = 0, tris = 0, inter = 0, n = 0, ms = 0;
          for (const [x, z] of [[180, 60], [-200, 140], [90, -260]]) { A.teleport({ x, z }); A.render(); await new Promise(r => setTimeout(r, 1200)); A.render(); const many = () => { R.info.reset(); for (let k = 0; k < 6; k++) A.step(17); return [R.info.render.calls / 6, R.info.render.triangles / 6]; };      // shadows are not drawn anew every frame: a mean
            const a = many(); calls += a[0]; tris += a[1]; n++; if (A.wild) A.wild.root.visible = false; const b = many(); if (A.wild) A.wild.root.visible = true; bare += b[0]; bareTris += b[1]; let t = performance.now(); for (let k = 0; k < 300; k++) G.interactables(); inter += (performance.now() - t) / 300; if (A.wild) { const h = [G.hero.x, G.hero.z]; t = performance.now(); for (let k = 0; k < 300; k++) A.wild.sync(0, mode === 'classic' ? 48 : 120); ms += (performance.now() - t) / 300; } }
          out.push({ mode, withoutWild: [Math.round(bare / n), Math.round(bareTris / n / 1000)], calls: Math.round(calls / n), ktris: Math.round(tris / n / 1000), interactablesMs: +(inter / n).toFixed(3), wildSyncMs: +(ms / n).toFixed(3) }); }
        return { nodes: G.zone.nodes.length, wild: A.wild?.stats(), out }; });
      console.log(zone, JSON.stringify(r));
    }
  } else {
    await go(scene === 'zones' ? opt('zone', 'wilted_orchard') : 'furrowfield'); await clock(scene === 'night' ? 0.95 : 0.4); let n;
    await ev(() => { window.__ad.G.learnSecondary('farming'); });
    // what the model of a node shows: { all, fruit, stump }
    const seen = id => ev(id => { const A = window.__ad, w = A.wild.live.get(A.G.zone.nodes.find(x => x.id === id)); return { all: w.o.visible, fruit: w.o.userData.fruit?.visible, stump: !!w.stump?.visible }; }, id);
    const bag = m => ev(m => window.__ad.G.counts()[m] || 0, m);
    if (scene === 'fell') {
      n = await by('tree'); await page.waitForTimeout(1500);
      await page.keyboard.press('e'); check('an axe is no use before you learn it', await ev(() => !window.__ad.G.hero.chopping && /Learn Lumberjacking/.test(window.__ad.G.log.at(-1).msg)));
      await ev(() => { window.__ad.G.learnSecondary('lumberjacking'); }); await shot('01-tree');
      await page.keyboard.press('e'); await step(1150); check('E starts to fell', await ev(() => window.__ad.G.hero.chopping?.swing === 2)); await shot('02-felling');
      await step(1450); check('the tree is down and the wood is in the bag', await bag(n.mat) > 0 && await ev(() => !window.__ad.G.hero.chopping), n.mat);
      await step(850); await shot('03-falls'); await step(3000); let v = await seen(n.id); check('a stump is left', !v.all && v.stump); await ev(() => { window.__ad.G.hero.x += 2.5; }); await shot('04-stump');
      await ev(() => { window.__ad.G.time += 60; }); await step(100); v = await seen(n.id); check('and it grows back', v.all && !v.stump);
      n = await by('tree', 0, 3); await page.keyboard.press('e'); await step(600); await page.keyboard.press('Escape'); check('Escape stops it', await ev(id => !window.__ad.G.hero.chopping && window.__ad.G.nodeReady(window.__ad.G.zone.nodes.find(x => x.id === id)), n.id));
    } else if (scene === 'pick') {
      n = await by('crop'); await page.waitForTimeout(1500); await shot('05-crop'); await page.keyboard.press('e'); await step(100); check('one act digs up a crop', await bag(n.mat) > 0 && !(await seen(n.id)).all, n.name);
      n = await by('fruit'); await page.waitForTimeout(800); await shot('07-fruit'); await page.keyboard.press('e'); await step(100); { const v = await seen(n.id); check('one act picks a fruit tree, which stays and is bare', await bag(n.mat) > 0 && v.all && v.fruit === false, n.name); } await step(700); await shot('08-fruit-picked');
    } else if (scene === 'night') { await by('tree', 0, 6); await page.waitForTimeout(1500); await shot('09-tree-night'); await by('crop', 0, 4); await shot('10-crop-night'); }
    else if (scene === 'third') {
      await ev(() => { const A = window.__ad, G = A.G, n = G.zone.nodes.filter(x => x.kind === 'tree')[8]; A.teleport({ x: n.x - 0.9, z: n.z - 1.3 }); A.render(); }); await page.waitForTimeout(1500); await shot('12-behind-the-crown');
      await by('tree', 0, 6); await ev(() => window.__ad.camMode('third', 0.6, 0.12)); await page.waitForTimeout(1000); await shot('11-third-person');
    } else if (scene === 'zones') { await by('tree', +opt('tier', 0)); await page.waitForTimeout(2000); await shot('13-' + opt('zone', 'wilted_orchard')); }
    else { await ev(() => { window.__ad.teleport({ x: 150, z: 150 }); window.__ad.overview(150, 150, 110); }); await page.waitForTimeout(2000); await shot('14-from-above'); }
    console.log('models', JSON.stringify(await ev(() => window.__ad.wild.stats())));
  }
} catch (e) { bad++; console.error(e); }
if (errors.length) { bad++; console.log('page errors:', [...new Set(errors)].slice(0, 6).join('\n')); }
await Promise.race([browser.close(), new Promise(r => setTimeout(r, 5000))]);
process.exit(bad ? 1 : 0);
