#!/usr/bin/env node
// The farm, played once through the real game, offline and headless: learn Farming, buy a lead, catch a cow, walk it to
// Crumbton, through the shop and out of the back door, name it, feed it, milk it, and grow beds and an apple tree in the
// same yard. Keys and buttons where a player has them; nothing of the farm is faked, only the wall clock is moved.
//   node aisle-of-the-damned/tools/farm-playthrough.mjs [--shots <dir>] [--no-shots]      three minutes at most
// Given, not earned: level 20 (the walk home is 190 m past the wildlife), gold, a sapling, roots and compost. The hero is
// set down beside the supplier, a wild root and the herd; the way home is walked.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..'), args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const shots = args.includes('--no-shots') ? null : path.resolve(opt('shots', path.join(here, '..', 'docs', 'shots', 'farm-playthrough')));
if (shots) fs.mkdirSync(shots, { recursive: true });
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, 'C:/Projects/vibecodedslopware']) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => { server.listen(0, '127.0.0.1', r); });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [], t0 = Date.now(); let bad = 0, n = 0, page = null;
const stop = setTimeout(async () => { console.error('stopped: three minutes are up'); await browser.close().catch(() => {}); process.exit(2); }, 180e3);
try {
  page = await (await browser.newContext({ viewport: { width: 960, height: 540 }, reducedMotion: 'reduce' })).newPage(); page.setDefaultTimeout(25000);
  page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1' });
    const D = Date.now.bind(Date); window.ahead = 0; Date.now = () => D() + window.ahead;
    const raf = window.requestAnimationFrame.bind(window), held = []; window.requestAnimationFrame = f => (window.still ? held.push(f) : raf(f));      // still: nothing is drawn but what is asked for
  });
  const ev = (fn, a) => page.evaluate(fn, a);
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?seed=4242&frozen&notutorial&nointro=1&offline&gfx=${opt('gfx', 'low')}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 120000 });
  // a click where a player could make one: shown, not greyed out, nothing on top of it (page.click waits for frames, and there are none here)
  const tap = sel => ev(sel => { const b = document.querySelector(sel); if (!b) throw new Error('not there: ' + sel); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (!r.width || b.disabled || !(b === top || b.contains(top))) throw new Error(`cannot be clicked: ${sel} (${b.disabled ? 'greyed out' : 'under ' + (top?.id || top?.className || top?.tagName)})`); b.click(); }, sel);
  const check = (what, ok, info = '') => { n++; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${info === '' ? '' : '  ' + (typeof info === 'string' ? info : JSON.stringify(info))}  [${((Date.now() - t0) / 1000).toFixed(0)}s]`); return ok; };
  const shot = async (name, ms = 100) => { if (!shots) return; await ev(async ms => { const A = window.__ad; A.render(); await new Promise(r => setTimeout(r, 150)); A.step(ms); }, ms); await page.screenshot({ path: path.join(shots, name + '.png'), timeout: 90000 }); };
  const key = async k => { await page.keyboard.press(k); await ev(() => window.idle()); };
  const last = (k = 1) => ev(k => window.__ad.G.log.slice(-k).map(l => l.msg).join(' | '), k), at = () => ev(() => window.at());
  await ev(async () => {
    const A = window.__ad, G = A.G; await A.newChar({ name: 'Tilly', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); window.still = true; A.closeModals(); document.querySelectorAll('#intro, .intro').forEach(x => x.remove());
    A.setLevel(20); A.give('gold', 60 - G.char.gold); A.env.setClock(0.3);
    window.run = s => { for (let i = 0; i < s * 60; i++) G.step(1 / 60); };
    window.idle = async () => { for (let i = 0; i < 400; i++) { await new Promise(r => setTimeout(r, 5)); if (i > 4 && !G.farmBusy() && !G.farmRun) break; } window.run(0.1); };
    window.has = id => G.char.bag.slots.reduce((n, s) => n + (s?.id === id ? s.qty || 1 : 0), 0);
    window.said = re => G.log.some(l => new RegExp(re).test(l.msg));
    window.at = () => { const n = G.nearest(); return n && { id: n.id, kind: n.kind, what: n.what, label: n.label }; };
    window.skip = async h => { window.ahead += h * 36e5; await A.net._net().heartbeat(A.net.selfId(), [0, 0, 0]); window.run(0.1); await window.idle(); };
    // walk as a click on the ground does; far: the most the cow fell behind, wall: steps it stood where nobody can
    window.walk = (x, z, near = 0.6, secs = 90) => { const h = G.hero; let far = 0, wall = 0, i = 0; for (; i < secs * 60; i++) { if (Math.hypot(h.x - x, h.z - z) <= near) break; if (!G.moveTo && i % 20 === 0) G.moveTo = { x, z }; G.step(1 / 60); const l = G.herd.led; if (l) { far = Math.max(far, Math.hypot(l.x - h.x, l.z - h.z)); if (!G.world.canStand(l.x, l.z)) wall++; } } G.moveTo = null; G.step(1 / 60); return { left: +Math.hypot(h.x - x, h.z - z).toFixed(1), secs: +(i / 60).toFixed(1), far: +far.toFixed(1), wall, mode: G.mode }; };
    window.toPlot = (kind, slot) => { const p = G.farmLayout()[kind + 's'][slot]; return { ...window.walk(p.x, p.z + (kind === 'tree' ? 1.2 : 1.35), 0.35, 25), at: window.at()?.id }; };
    window.plot = (kind, slot) => G.farm.plots.find(p => p.kind === kind && p.slot === slot);
    await window.idle();
  });
  check('in Furrowfield, with a studio flat in Crumbton', await ev(() => { const G = window.__ad.G; return G.mode === 'field' && G.zoneId === 'furrowfield' && G.home?.city === 'crumbton' && G.store?.id === G.home.id; }));

  // ---- Farming, and a lead from the supplier
  await ev(() => { const A = window.__ad; A.craftPage('farming'); A.panel('craft'); }); await tap('#craft .learnbox [data-sec="farming"]'); await ev(() => window.idle());
  check('learned Farming on its page', await ev(() => window.__ad.G.char.prof.known.includes('farming')));
  check('the page: no animals yet, says how to get one', /None yet.*Lead/.test(await page.textContent('#farm-animals')));
  await ev(() => { const A = window.__ad, G = A.G; A.panel('craft', false); const s = G.zone.npcs.find(n => n.kind === 'supplies'); window.walk(s.x, s.z + 1.4, 0.5, 20); });
  await key('e'); await ev(() => window.__ad.render()); const gold = await ev(() => window.__ad.G.char.gold); check('E at the supplier opens his counter', await page.locator('#craft [data-buy="livestock_lead"]').first().isVisible(), await at());
  for (const id of ['livestock_lead', 'hay_bale']) await tap(`#craft [data-buy="${id}"]`);
  await ev(() => window.idle()); check('bought a lead and hay', await ev(() => window.has('livestock_lead') === 1 && window.has('hay_bale') === 1), `${gold}g -> ${await ev(() => window.__ad.G.char.gold)}g`); await ev(() => window.__ad.panel('craft', false));

  // ---- a wild root, then the cow
  const wild = await ev(() => { const G = window.__ad.G, r = G.zone.nodes.find(n => n.mat === 'crop_lumpy_potato'); if (!r) return null; G.hero.x = r.x + 0.9; G.hero.z = r.z; window.run(0.3); return window.at(); });
  if (!await ev(() => window.__ad.G.zone.nodes.some(n => n.prof === 'farming'))) console.log('--   no wild crops in this build (js/wild.js is not in it): roots are given'); else if (check('a wild potato to dig up', !!wild, wild)) { await key('e'); await ev(() => { window.run(4); return window.idle(); }); check('dug up', await ev(() => window.has('crop_lumpy_potato')) > 0, await last()); }
  await ev(() => { const G = window.__ad.G, d = c => Math.hypot(c.members[0].x, c.members[0].z), c = G.zone.camps.filter(c => c.herd && c.members[0].def === 'cow').sort((a, b) => d(a) - d(b))[0]; G.hero.x = c.members[0].x + 1; G.hero.z = c.members[0].z + 6; window.run(0.5); window.nearCow = () => { const e = G.world.ents.filter(e => e.alive && e.monId === 'cow').sort((a, b) => Math.hypot(a.x - G.hero.x, a.z - G.hero.z) - Math.hypot(b.x - G.hero.x, b.z - G.hero.z))[0]; if (e) window.walk(e.x, e.z, 1.7, 10); }; window.nearCow(); });
  const calm = await at(); check('the prompt by a calm cow', /^Put the lead on/.test(calm?.label || ''), calm); await shot('1-catch');
  let caught = false; for (let i = 0; i < 4 && !caught; i++) { await key('e'); caught = await ev(async () => { window.run(1.6); await window.idle(); if (window.__ad.G.herd.led) return true; window.run(2); window.nearCow(); return false; }); }
  check('caught, and the lead is used up', caught && await ev(() => window.has('livestock_lead') === 0 && window.said('on the lead and walks behind you')), await last());
  if (!caught) throw new Error('no cow, no farm');

  // ---- to town, through the shop, out of the back door
  const trip = await ev(async () => { const G = window.__ad.G, H = await import('./js/home.js'), [x, z] = H.FLATS_DOOR, from = [G.hero.x | 0, G.hero.z | 0]; return { from, ...window.walk(x, z, 1.6, 120) }; });
  check('walked home, the cow behind all the way', trip.left < 2 && trip.far < 12 && trip.wall === 0, trip); await shot('2-town');
  check('E at the flats', (await at())?.kind === 'home', await at()); await key('e');
  const inside = await ev(() => { const G = window.__ad.G, l = G.herd.led; return { mode: G.mode, cow: l && +Math.hypot(l.x - G.hero.x, l.z - G.hero.z).toFixed(1), free: !!l && G.world.canStand(l.x, l.z) }; }); check('in the shop, the cow too', inside.mode === 'shop' && inside.free && inside.cow < 4, inside); await shot('3-shop');
  const back = await ev(() => { const d = window.__ad.G.interactables().find(o => o.id === 'yard-door'); return { ...window.walk(d.x, d.z, 1.3, 20), at: window.at() }; }); check('across the floor to the back door', back.at?.id === 'yard-door', back); await key('e');
  await ev(() => { const L = window.__ad.G.yard.layout; window.walk(L.gate[0] - 1.2, L.gate[1], 0.7, 15); }); check('in the yard at the pasture gate', (await at())?.id === 'stock:gate', await at());

  // ---- in, a name, hay
  await key('e'); const offered = await page.inputValue('#stockcard input'); check('the box offers a name', !!offered && offered !== 'Dairy Cow', offered); await page.fill('#stockcard input', 'Two Percent'); await tap('#stockcard [data-y]'); await ev(() => window.idle());
  check('housed and named', await ev(() => { const a = window.__ad.G.farm.animals[0]; return a.state === 'yard' && a.name === 'Two Percent' && window.said('^Two Percent is home'); }), await last()); await ev(() => window.run(9));
  const beside = () => ev(() => { const G = window.__ad.G; for (let i = 0; i < 12; i++) { const p = G.herd.pen.agents[0], c = Math.cos(p.face), s = Math.sin(p.face), k = [1, -1].find(k => G.world.canStand(p.x + c * k * 1.1, p.z - s * k * 1.1)); if (k) { window.walk(p.x + c * k * 1.1, p.z - s * k * 1.1, 0.4, 8); const n = window.at(); if (n?.kind === 'stock') return n; } window.run(1); } return window.at(); });
  const fed0 = await ev(() => window.__ad.G.farm.animals[0].fed_until); await ev(() => window.skip(3)); const by = await beside(); await key('e'); check('its card opens', await page.isVisible('#stockcard'), { by, card: await page.textContent('#stockcard') });
  await tap('#stockcard [data-f]'); await ev(async () => { window.run(1.2); await window.idle(); }); check('fed: the hay is gone, it lasts longer', await ev(f => window.has('hay_bale') === 0 && window.__ad.G.farm.animals[0].fed_until > f, fed0), await last());

  // ---- the ground, by hand: plant, water, compost
  const roots = await ev(async () => { const A = window.__ad, G = A.G; A.give('sapling_bruised_apple'); A.give('farm_compost', 3); A.give('crop_lumpy_potato', 4); G.netPending.items.push((await import('./js/items.js')).makeMat('crop_lumpy_potato', 4)); window.ahead += 60e3; await G.flushClaim({ sync: false }); window.run(0.1);      // give() fills only the client's bag
    return window.has('crop_lumpy_potato'); });
  for (const [kind, name] of [['bed', 'potatoes'], ['tree', 'an apple tree']]) {
    const where = await ev(k => window.toPlot(k, 0), kind); await key('e'); const pick = await ev(() => window.__ad.G.farmPick); await key('e'); check('planted ' + name, !!pick && await ev(k => !!window.plot(k, 0), kind), { where, last: await last() });
    const before = await ev(k => window.plot(k, 0).ready_at, kind); await key('e'); check('  watered, and it comes sooner', await ev(([k, b]) => window.plot(k, 0).watered && window.plot(k, 0).ready_at < b, [kind, before]), await last());
    const c = await ev(() => window.has('farm_compost')); await key('e'); check('  composted', await ev(([k, c]) => window.plot(k, 0).compost && window.has('farm_compost') === c - 1, [kind, c]), await last());
    await key('e'); check('  too soon to pick: a line, nothing else', /Watching does not help/.test(await last()), await last());
  }
  check('one root and the sapling left the bag', await ev(r => window.has('crop_lumpy_potato') === r - 1 && window.has('sapling_bruised_apple') === 0, roots));
  // ---- and all at once, on the page
  const page_ = () => ev(() => { const A = window.__ad; A.craftPage('farming'); A.panel('craft'); }), all = async sel => { await tap(sel); await ev(async () => { await window.idle(); window.__ad.craftPage('farming'); }); };
  await page_(); await all('#craft [data-farmplant="crop_lumpy_potato"]'); check('plant all: the other three beds', await ev(() => window.__ad.G.farm.plots.filter(p => p.kind === 'bed').length) === 4, await last());
  await all('#craft [data-farmall="water"]'); check('water all', await ev(() => window.__ad.G.farm.plots.every(p => p.watered)), await last());
  await all('#craft [data-farmall="compost"]'); check('compost all, as far as it goes', await ev(() => window.has('farm_compost') === 0 && window.__ad.G.farm.plots.filter(p => p.compost).length === 3), await last()); await ev(() => window.__ad.panel('craft', false));

  // ---- time
  await ev(() => window.skip(4.2)); check('all is ready by the clock', await ev(() => { const G = window.__ad.G; return G.farm.plots.every(p => p.ready_at <= G.farmNow()) && G.farm.animals[0].ready_at <= G.farmNow(); }));
  await ev(() => window.toPlot('tree', 0)); await shot('4-ripe'); const had = await ev(() => window.has('crop_bruised_apple')); await key('e'); check('picked apples, four at least with compost; the tree stays', await ev(h => window.has('crop_bruised_apple') >= h + 4 && window.plot('tree', 0)?.grown, had), await last());
  await ev(() => window.toPlot('bed', 0)); const pot = await ev(() => window.has('crop_lumpy_potato')); await key('e'); check('dug a bed: five potatoes at least', await ev(h => window.has('crop_lumpy_potato') >= h + 5 && !window.plot('bed', 0), pot), await last());
  await page_(); await all('#craft [data-farmall="harvest"]'); check('harvest all: the rest', await ev(h => window.has('crop_lumpy_potato') >= h + 14 && !window.__ad.G.farm.plots.some(p => p.kind === 'bed'), pot), await last()); await ev(() => window.__ad.panel('craft', false));
  const ready = await beside(); check('it wants milking', /^Milk Two Percent/.test(ready?.label || ''), ready); await key('e'); await ev(() => window.run(0.8)); await shot('5-milking', 50); await ev(async () => { window.run(1.5); await window.idle(); });
  check('milk in the bag', await ev(() => window.has('farm_milk')) > 0, await last());
  const owed = await ev(async () => { const G = window.__ad.G, before = G.netPending.items.map(i => [i.id, i.qty]); window.ahead += 60e3; const r = await G.flushClaim({ sync: false }); return { before, refused: r?.data?.refused, later: G.netPending.items.map(i => [i.id, i.qty]) }; }); console.log('--   still to be claimed', JSON.stringify(owed));      // a dug root is claimed a few seconds later
  check('what the client holds is what the offline world holds', await ev(() => { const n = window.__ad.net, W = n._net()._world(), me = n.selfId(), its = Object.values(W.items).filter(i => i.owner_id === me && i.container === 'bag'); return ['farm_milk', 'crop_bruised_apple', 'crop_lumpy_potato'].every(d => its.filter(i => i.def === d).reduce((s, i) => s + i.qty, 0) === window.has(d)); }), await ev(() => { const n = window.__ad.net, W = n._net()._world(), me = n.selfId(); return Object.fromEntries(['farm_milk', 'crop_bruised_apple', 'crop_lumpy_potato'].map(d => [d, [window.has(d), Object.values(W.items).filter(i => i.owner_id === me && i.container === 'bag' && i.def === d).reduce((s, i) => s + i.qty, 0)]])); }));

  // ---- the animal's buttons on the page
  await page_(); await shot('6-page'); await tap('#farm-animals [data-stockname]'); await page.fill('#stockcard input', 'Señor Moo, Jr.'); await tap('#stockcard [data-y]'); await ev(() => window.idle());
  check('renamed on the page, in letters the server takes', await ev(() => window.__ad.G.farm.animals[0].name) === 'Senor Moo Jr.' && /Senor Moo Jr\./.test(await page.textContent('#farm-animals')), await page.textContent('#farm-animals'));
  await tap('#farm-animals [data-stockgo]'); await tap('#confirm-yes'); await ev(() => window.idle()); check('let go on the page', await ev(() => window.__ad.G.farm.animals.length === 0 && window.said('trots off')) && /None yet/.test(await page.textContent('#farm-animals')), await last());
} catch (e) { bad++; console.error(String(e.stack || e).slice(0, 900)); if (page && shots) await page.screenshot({ path: path.join(shots, 'x-stopped.png'), timeout: 30000 }).catch(() => {}); }
finally { clearTimeout(stop); await browser.close().catch(() => {}); server.close(); }
if (errors.length) { console.error('page errors:', [...new Set(errors)].slice(0, 8)); bad++; }
console.log(`${n} checks, ${bad} failed, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(bad ? 1 : 0);
