#!/usr/bin/env node
// The group's frames stand still (Tim, a healer: "like jumping up and down"): a full group with a pet in the real game, measured
// while effects come and go on them and on you, while you are hurt, and while a pet or a member falls. Needs a graphics card.
//   node tools/frames-check.mjs [--shots <dir>] [--only 1280x760|1920x1080|1280x620|390x844|844x390] [--port N]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2), opt = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null), shots = opt('--shots') && path.resolve(opt('--shots')), only = opt('--only');
if (shots) fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(+opt('--port') || 0, '127.0.0.1', r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0; const errors = [];
const SIZES = [[1280, 760], [1920, 1080], [1280, 620], [390, 844], [844, 390]];

// where the header and every frame is, in screen pixels
const places = p => p.evaluate(() => [...document.querySelectorAll('#party > :not([hidden])')].map(e => { const r = e.getBoundingClientRect(); return { who: e._m ? e._m.ent?.name || e._m.member?.name : 'header', x: +r.left.toFixed(1), y: +r.top.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; }));
const moved = (a, b) => b.map((r, i) => { const o = a[i]; return !o || o.who !== r.who ? `${r.who}: not where ${o?.who} was` : ['x', 'y', 'w', 'h'].filter(k => Math.abs(o[k] - r[k]) > 0.2).map(k => `${r.who} ${k} ${o[k]} -> ${r[k]}`).join(', '); }).filter(Boolean).concat(a.length === b.length ? [] : [`${a.length} -> ${b.length} rows`]).join('; ');
// n harmful and m good effects on these (group members by their place in the list, or 'me')
const put = (p, who, harm, good, cc = 0) => p.evaluate(([who, harm, good, cc]) => { const G = window.__ad.G, w = G.world, l = who === 'me' ? [G.hero] : who.map(i => document.querySelectorAll('#party .frame.member')[i]._m.ent);
  for (const e of l) { e.auras = []; e.cc = {}; e.dr = {};
    for (let i = 0; i < good; i++) e.auras.push({ key: 'kind' + i, name: 'Kindness ' + i, src: e.id, until: w.t + 300 + i, mods: {} });
    for (let i = 0; i < harm; i++) e.auras.push({ key: 'curse' + i, name: 'Curse ' + i, src: e.id, harmful: true, until: w.t + 400 + i, mods: {} });
    ['stun', 'root', 'snare'].slice(0, cc).forEach(k => { e.cc[k] = { until: w.t + 300, src: e.id, slow: 0.1 }; }); } }, [who, harm, good, cc]);

try {
  const todo = SIZES.filter(([w, h]) => !only || only === `${w}x${h}`), next = async () => { for (let s; (s = todo.shift());) await play(...s); };
  await Promise.all([next(), next(), next()]);      // three sizes side by side: under a minute, and light on the graphics card
  async function play(w, h) {
    const n = `${w}x${h}`, phone = Math.min(w, h) < 500, said = [n], check = (c, t) => { if (!c) bad++; said.push((c ? '  ok   ' : '  FAIL ') + t); };
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) }), p = await ctx.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(n + ': ' + e.message));
    const shot = async t => { if (shots) await p.screenshot({ path: path.join(shots, `${n}-${t}.png`) }); };
    await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&gfx=soft&seed=5&nointro=1`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 90000 });
    await p.evaluate(async () => { const A = window.__ad; await A.newChar({ name: 'Ladle', cls: 'mender', race: 'hearthfolk', ruleset: 'pve' }); A.closeModals(); A.setLevel(12); A.heal(); const c = A.net.companions();
      for (const id of ['f2', 'f3']) A.G.invite(c.find(c => c.id === id)); A.G.invite({ id: 'kw', name: 'Bram', cls: 'wrangler', level: 12 }); for (const id of ['f4', 'f5']) A.G.invite(c.find(c => c.id === id));
      // nobody else about, and nothing of their own on anybody: what is measured is put there below
      if (A.G.stream) A.G.stream.update = () => { }; A.G.folk = null; for (const e of A.G.world.ents) { if (e.kind === 'monster') { e.alive = false; e.despawn = true; } for (const a of e.abilities || []) if (e.kind === 'ally' && a.buff) a.cooldown = 1e9; } A.G.respawns = []; });
    await p.waitForFunction(() => document.querySelectorAll('#party .frame.member').length === 5 && document.querySelector('#party .fpet:not([hidden])'), null, { timeout: 20000 }); await p.waitForTimeout(900);
    const still = async (what, wait = 350) => { await p.waitForTimeout(wait); const now = await places(p), d = moved(base, now); check(!d, what + (d ? ': ' + d : '')); };
    const ALL = [0, 1, 2, 3, 4]; await put(p, ALL, 0, 0); await put(p, 'me', 0, 0); await p.waitForTimeout(350); const base = await places(p); await shot('none');
    const heights = base.filter(r => r.who !== 'header' && !base.some(b => b.who === 'Bram' && b.y === r.y)).map(r => r.h); check(new Set(heights).size === 1, `one height for everybody without a pet: ${[...new Set(heights)]}`);
    await put(p, [0], 1, 0); await still('one harmful effect on the first'); await put(p, [0], 0, 0); await still('and gone again');
    await put(p, ALL, 0, 1); await still('one good effect on everybody'); await put(p, ALL, 2, 14, 2); await still('eighteen on everybody'); await shot('many');
    const rows = await p.evaluate(() => [...document.querySelectorAll('#party .frame.member')].map(f => { const b = f.getBoundingClientRect(), l = [...f.querySelectorAll('.auras > *')].map(a => [a, a.getBoundingClientRect()]); return { bad: l.filter(([a]) => /\b(cc|debuff)\b/.test(a.className)).length, n: l.length, more: f.querySelector('.more')?.textContent || '', inside: l.every(([, r]) => r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom), lines: new Set(l.map(([, r]) => Math.round(r.top))).size }; }));
    check(rows.every(r => r.bad === 4 && r.lines === 1 && r.inside), 'the crowd control and both curses show, on one line, inside the frame: ' + JSON.stringify(rows[0])); check(rows.every(r => r.more === '+' + (18 - (r.n - 1))), 'and the rest are counted: ' + rows[0].more);
    if (!phone) { await p.locator('#party .frame .more').first().hover(); await p.waitForTimeout(150); const t = await p.locator('#tooltip').innerText(); check(/12 more/i.test(t) && /Kindness 13/.test(t), 'the pointer on the count names them'); await shot('more'); await p.mouse.move(w / 2, h / 2); }
    await put(p, ALL, 0, 0); await still('and all gone');
    for (const [a, b, c] of [[1, 0, 0], [0, 4, 0], [3, 12, 3]]) { await put(p, 'me', a, b, c); await still(`${a + b + c} on you`); } await shot('me-many');
    const mine = await p.evaluate(() => { const l = [...document.querySelectorAll('#me-auras > *')].map(a => a.getBoundingClientRect()), P = document.querySelector('#party').getBoundingClientRect(); return { n: l.length, bad: document.querySelectorAll('#me-auras :is(.cc, .debuff)').length, over: Math.round(Math.max(...l.map(r => r.bottom)) - P.top) }; }); check(mine.bad === 6 && mine.over <= 0, 'your own stay above the group: ' + JSON.stringify(mine));
    await put(p, 'me', 0, 0); await p.evaluate(() => { const h = window.__ad.G.hero; h.hp = h.maxHp * 0.6; }); await p.waitForFunction(() => document.querySelector('#combat-info').textContent, null, { timeout: 5000 }).catch(() => check(false, 'the note about healing shows')); await still('you are hurt, and the note about it shows'); await shot('hurt');
    const note = await p.evaluate(() => { const a = document.querySelector('#combat-info').getBoundingClientRect(); return ['#party > :not([hidden])', '#chat', '#actionbar', '#targetframe', '#me'].filter(s => [...document.querySelectorAll(s)].some(e => { const b = e.getBoundingClientRect(); return b.width && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1; })); }); check(!note.length, 'the note about healing lies on nothing' + (note.length ? ': ' + note : ''));
    const over = await p.evaluate(() => { const a = document.querySelector('#party').getBoundingClientRect(), b = document.querySelector('#chat').getBoundingClientRect(); return a.bottom > b.top && a.right > b.left; }); check(!over, 'the chat is clear of the group');
    // the pointer, or a finger, finds the member under it with a full row, and the pet
    await put(p, ALL, 2, 14, 2); await p.waitForTimeout(300);
    const hit = await p.evaluate(() => [...document.querySelectorAll('#party .frame.member')].map(f => { const r = f.querySelector('.bar.hp').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.frame') === f; })); check(hit.every(Boolean), 'the middle of each health bar is that member');
    await p.locator('#party .frame.member .fsel').nth(1)[phone ? 'tap' : 'click']({ position: { x: 90, y: 14 } }); check(await p.evaluate(() => window.__ad.G.target === document.querySelectorAll('#party .frame.member')[1]._m.ent), 'and selects them'); await shot('target');
    await p.evaluate(() => { const t = document.querySelector('#party .fpet:not([hidden])').closest('.frame')._m.pet; t.hp = 0; t.alive = false; }); await still('the pet falls', 600);
    await p.evaluate(() => { const e = document.querySelectorAll('#party .frame.member')[1]._m.ent; e.hp = 0; e.alive = false; }); await still('and so does a member', 600); await shot('fallen');
    await ctx.close(); console.log(said.join('\n'));
  }
} finally { await browser.close(); server.close(); }
for (const e of errors) { bad++; console.log('  FAIL page error: ' + e); }
console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
