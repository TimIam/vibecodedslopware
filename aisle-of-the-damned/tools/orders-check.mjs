#!/usr/bin/env node
// The order wheel in the real game: the middle button (held still: the wheel; dragged: the camera), the key, a phone, marks on
// the screen, companions that obey, and two real players in one group who see the same marks.
//   node tools/orders-check.mjs [--shots <dir>] [--only solo|phone|two]      about half a minute each; two of them at once are fine
//   They need a Postgres: @electric-sql/pglite, or AOTD_PGLITE=<its folder> (tools/multiplayer-local.mjs)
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
  const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', e => errors.push(name + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]));
  await page.goto(`${origin}/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1${online ? '' : '&offline'}`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 90000 });
  await page.evaluate(async o => { const A = window.__ad; await A.newChar({ name: o.name, cls: o.cls, race: 'hearthfolk', ruleset: 'pve' }); A.closeModals(); if (!o.online) A.setLevel(20); window.__up = setInterval(() => { const h = A.G.hero; if (h?.alive) h.hp = h.maxHp; }, 100); }, { name, cls, online: !!online });
  return page;
}
const shot = async (p, n) => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png') }); };
const until = async (p, f, arg, what, ms = 9000) => { let r = true; try { await p.waitForFunction(f, arg, { timeout: ms, polling: 100 }); } catch { r = false; } check(r, what); return r; };
const marks = p => p.evaluate(() => window.__ad.G.orders.marks.map(m => m.kind + ' ' + m.key).sort().join(', '));
// two monsters near the hero, out of the zone's own, that hardly bite and do not die
const stage = p => p.evaluate(async () => {
  const A = window.__ad, G = A.G, h = G.hero, camp = G.zone.camps.map(c => [c, Math.hypot(c.x - h.x, c.z - h.z)]).filter(([c]) => c.members.length >= 2 && !c.fill && Math.abs(c.x) < G.zone.half - 60).sort((a, b) => a[1] - b[1])[0][0];
  const thick = () => { for (const e of G.world.ents) if (e.kind === 'monster' && e.maxHp < 90000) { e.maxHp = e.hp = 90000; e.ccResist = null; if (e.basic) e.basic.damage = 0.1; e.abilities = []; } }; setInterval(thick, 15); A.freeze(true);
  let a = 0, r = 9; do { h.x = camp.x + Math.cos(a) * r; h.z = camp.z + Math.sin(a) * r; a += 0.4; } while (!G.world.canStand(h.x, h.z) && a < 20);
  for (const e of G.world.ents) if (e.kind === 'ally') { h.i = (h.i || 0) + 1; e.x = h.x + Math.cos(h.i) * 2; e.z = h.z + Math.sin(h.i) * 2; }
  G.stream.update([[h.x, h.z]]); thick(); await new Promise(f => setTimeout(f, 600)); thick(); A.freeze(false);
  const two = G.world.ents.filter(e => e.kind === 'monster' && e.alive && e.spawn?.camp.id === camp.id).slice(0, 2);
  if (two.length < 2) throw Error(`no camp: ${camp.id} at ${camp.x},${camp.z}, hero ${h.x},${h.z} ${G.mode} ${G.zoneId} ${G.hero === h} ${G.world.ents.length} ` + G.world.ents.filter(e => e.kind === 'monster').filter(e => e.spawn?.camp.id === camp.id).map(e => [e.alive, e.hp, e.maxHp, e.hurtBy, e.team, h.team].join('/')).join());
  return two.map(e => e.id);
});
const at = (p, id) => p.evaluate(id => { const A = window.__ad, e = A.G.world.byId(id); return A.project(e.x, 0.9 * (e.scale || 1), e.z); }, id);
const wheel = p => p.evaluate(() => { const w = window.__ad.wheel; return { on: w.on, how: w.how, pick: w.pick, foe: w.about?.foe?.id ?? null, friend: w.about?.friend?.id ?? null, ...w.place() }; });
const spot = (p, id) => p.evaluate(id => window.__ad.wheel.spot(id), id);
async function byWheel(p, x, y, id) {      // the middle button, held still, then to a slice
  await p.mouse.move(x, y); await p.mouse.down({ button: 'middle' }); await p.waitForTimeout(420); const w = await wheel(p); if (!w.on) { await p.mouse.up({ button: 'middle' }); return w; }
  const [sx, sy] = await spot(p, id); await p.mouse.move(x + sx - w.x, y + sy - w.y, { steps: 4 }); await p.waitForTimeout(80); const r = await wheel(p); return r;
}
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null, part = n => !only || only === n;
try {
  if (part('solo')) {
  console.log('one player, three companions');
  const p = await open('Cleaver', 'butcher');
  await p.evaluate(() => { const G = window.__ad.G; for (const c of [{ id: 'k1', name: 'Marrow', cls: 'auditor' }, { id: 'k2', name: 'Pim', cls: 'stocker' }, { id: 'k3', name: 'Oona', cls: 'bouncer' }]) G.invite({ ...c, level: 20 }); }); await p.waitForTimeout(600);
  const [one, two] = await stage(p); await p.waitForTimeout(900);
  const before = await p.evaluate(() => { const G = window.__ad.G; return { target: G.target?.id ?? null, auto: G.hero.autoTarget ?? null }; });
  let [x, y] = await at(p, one), w = await byWheel(p, x, y, 'attack'); check(w.on && w.how === 'held', 'held still, the middle button opens the wheel'); check(w.foe === one, 'it is about the enemy under the pointer'); check(w.pick === 'attack', 'moving up picks Attack: ' + w.pick);
  await shot(p, 'wheel'); await p.mouse.up({ button: 'middle' }); check(!(await wheel(p)).on, 'letting go closes it'); check(/^attack c:/.test(await marks(p)), 'the enemy is marked: ' + await marks(p));
  [x, y] = await at(p, two); w = await byWheel(p, x, y, 'cc'); check(w.pick === 'cc', 'Crowd control: ' + w.pick); await shot(p, 'wheel-cc'); await p.mouse.up({ button: 'middle' }); await p.waitForTimeout(300); check(/attack .*cc /.test(await marks(p)), 'one to attack, one to hold: ' + await marks(p));
  const after = await p.evaluate(() => { const G = window.__ad.G; return { target: G.target?.id ?? null, auto: G.hero.autoTarget ?? null }; }); check(JSON.stringify(after) === JSON.stringify(before), 'your own target and attack are as they were: ' + JSON.stringify(after));
  check(await p.evaluate(() => window.__ad.G.log.some(l => /^\[Party\] Cleaver: crowd control the /.test(l.msg))), 'and it stands in the chat');
  await until(p, id => window.__ad.G.world.ents.some(e => e.kind === 'ally' && e.autoTarget === id), one, 'they go for the attack mark');
  await until(p, id => window.__ad.G.world.ents.find(e => e.id === id).cc.mez?.until > window.__ad.G.world.t, two, 'the Auditor holds the other');
  await p.waitForTimeout(2500); check(await p.evaluate(id => { const e = window.__ad.G.world.byId(id); return e.hp >= e.maxHp - 1; }, two), 'and nobody hurts it');
  check(await p.evaluate(() => document.querySelectorAll('#labels .omark').length) === 2, 'a symbol over both'); await shot(p, 'marks');
  await p.evaluate(id => window.__ad.G.selectTarget(window.__ad.G.world.byId(id)), two); await p.waitForTimeout(400); check(await p.evaluate(() => !!document.querySelector('#targetframe .omark svg')), 'and in the target frame'); await shot(p, 'target');
  // a quick click, no wheel: attack, or everybody there
  await p.evaluate(() => { const G = window.__ad.G; G.orders.wipe(); G.selectTarget(null); G.moveTo = null; }); await p.waitForTimeout(200);
  [x, y] = await at(p, two); await p.mouse.move(x, y); await p.mouse.down({ button: 'middle' }); await p.waitForTimeout(60); await p.mouse.up({ button: 'middle' }); check(/^attack c:/.test(await marks(p)) && !(await wheel(p)).on, 'a quick middle click on an enemy: attack it: ' + await marks(p));
  check(await p.evaluate(id => { const G = window.__ad.G; return !!G.orders.of(G.world.byId(id)) && !G.target && G.hero.autoTarget == null && !G.moveTo; }, two), 'that one, and you neither select it, attack nor walk');
  const go = await p.evaluate(() => { const A = window.__ad, h = A.G.hero; for (let r = 6; r < 12; r++) for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, gx = h.x + Math.cos(a) * r, gz = h.z + Math.sin(a) * r, [sx, sy] = A.project(gx, 0, gz); if (sx > 300 && sx < 980 && sy > 150 && sy < 520 && document.elementFromPoint(sx, sy)?.tagName === 'CANVAS' && A.G.world.canStand(gx, gz) && A.G.world.walkClear?.(h.x, h.z, gx, gz) !== false && !A.G.world.ents.some(e => e !== h && e.alive && Math.hypot(e.x - gx, e.z - gz) < 3)) return { sx, sy, gx, gz }; } return null; });
  check(!!go, 'an open spot to click'); await p.mouse.move(go.sx, go.sy); await p.mouse.down({ button: 'middle' }); await p.waitForTimeout(60); await p.mouse.up({ button: 'middle' });
  check(await p.evaluate(g => { const G = window.__ad.G, m = G.moveTo; return !!m && Math.hypot(m.x - g.gx, m.z - g.gz) < 3 && G.orders.spots.length === 1 && !!G.orders.rally?.go; }, go), 'a quick middle click on the ground: a flag there, and you are on your way');
  await until(p, g => { const h = window.__ad.G.hero; return Math.hypot(h.x - g.gx, h.z - g.gz) < 4; }, go, 'you got there'); await until(p, g => { const G = window.__ad.G; return !G.orders.rally && G.world.ents.filter(e => e.kind === 'ally' && e.alive).every(e => Math.hypot(e.x - g.gx, e.z - g.gz) < 12); }, go, 'and so did they, free to follow again');
  await p.evaluate(id => { const G = window.__ad.G; G.moveTo = null; G.selectTarget(G.world.byId(id)); }, one);
  // cancelling
  await p.mouse.move(640, 300); await p.mouse.down({ button: 'middle' }); await p.waitForTimeout(400); check((await wheel(p)).on, 'open again'); await p.keyboard.press('Escape'); check(!(await wheel(p)).on, 'Esc closes it'); check(await p.evaluate(() => !!window.__ad.G.target), 'and Esc did not drop the target'); await p.mouse.move(700, 380, { steps: 3 }); await p.mouse.up({ button: 'middle' });
  const had = await marks(p); await p.mouse.move(640, 300); await p.mouse.down({ button: 'middle' }); await p.waitForTimeout(400); await p.mouse.move(646, 306); await p.mouse.up({ button: 'middle' }); check(await marks(p) === had && !(await wheel(p)).on, 'let go in the middle: nothing');
  // the camera, in every mode
  for (const m of ['classic', 'third', 'first']) {
    const yaw = () => p.evaluate(() => window.__ad.rig.yaw); await p.evaluate(m => { window.__ad.camMode(m, m === 'classic' ? undefined : 0.785); }, m); await p.waitForTimeout(900); const y0 = await yaw(); await p.keyboard.down('w');
    await p.mouse.move(640, 300); await p.mouse.down({ button: 'middle' }); await p.mouse.move(660, 300, { steps: 3 }); await p.waitForTimeout(350); await p.mouse.move(800, 300, { steps: 8 }); const open = (await wheel(p)).on; await p.mouse.up({ button: 'middle' }); await p.keyboard.up('w'); const y1 = await yaw();
    check(!open && Math.abs(y1 - y0) > 0.3, `${m}: a drag turns the camera while running (${(y1 - y0).toFixed(2)}), no wheel`);
    await p.mouse.move(640, 300); await p.mouse.down({ button: 'middle' }); await p.waitForTimeout(400); const o = (await wheel(p)).on; await p.mouse.move(740, 300, { steps: 4 }); const k = (await wheel(p)).pick; await p.waitForTimeout(100); if (m !== 'classic') await shot(p, 'wheel-' + m); const y2 = await yaw(); await p.keyboard.press('Escape'); await p.mouse.up({ button: 'middle' }); check(o && k === 'interrupt' && Math.abs(y2 - y1) < 0.02, `${m}: held still it opens, and then the camera stays (${o}, ${k}, ${(y2 - y1).toFixed(3)})`);
  }
  await p.evaluate(() => window.__ad.camMode('classic')); await p.waitForTimeout(700);
  // the key: held, and tapped
  await p.evaluate(() => { const A = window.__ad, h = A.G.hero, c = A.G.world.ents.find(e => e.kind === 'monster' && e.spawn); void c; h.x -= 9; h.z += 3; }); await p.waitForTimeout(700);
  await p.mouse.move(700, 420); await p.keyboard.down('Shift'); await p.keyboard.down('e'); await p.waitForTimeout(350); w = await wheel(p); check(w.on && w.how === 'held', 'Shift+E held opens it'); const [gx, gy] = await spot(p, 'gather'); await p.mouse.move(700 + gx - w.x, 420 + gy - w.y, { steps: 4 }); await p.keyboard.up('e'); await p.keyboard.up('Shift'); await p.waitForTimeout(300); check(await p.evaluate(() => window.__ad.G.orders.spots.length === 1 && window.__ad.ordersView.count === 1), 'down is Gather here: a flag on the ground');
  await until(p, () => { const G = window.__ad.G, s = G.orders.spots[0]; return s && G.world.ents.filter(e => e.kind === 'ally' && e.alive).every(e => Math.hypot(e.x - s.x, e.z - s.z) < 3.2); }, null, 'they gather there', 12000); await shot(p, 'gather');
  await p.keyboard.press('0'); await p.waitForTimeout(200); w = await wheel(p); check(w.how === 'open', 'a tap on 0 leaves it open'); const [bx, by] = await spot(p, 'back'); await p.mouse.click(bx, by); await p.waitForTimeout(150); check(!(await wheel(p)).on && await p.evaluate(() => !!window.__ad.G.orders.retreat && !window.__ad.G.moveTo), 'a click picks Fall back, and nobody walks to it');
  await p.waitForTimeout(3500); check(await p.evaluate(() => { const G = window.__ad.G; return G.world.ents.filter(e => e.kind === 'ally').every(e => Math.hypot(e.x - G.hero.x, e.z - G.hero.z) < 6); }), 'they come to you');
  await p.evaluate(() => window.__ad.G.orders.wipe()); await p.fill('#chatin', '/mark leave'); await p.press('#chatin', 'Enter'); await p.waitForTimeout(200); check(/^leave/.test(await marks(p)), '/mark leave: ' + await marks(p));
  await p.evaluate(() => { document.activeElement?.blur(); window.__ad.G.enter('town'); }); await p.waitForTimeout(1500); check(await marks(p) === '', 'gone with the zone'); await p.context().close();
  }

  if (part('phone')) for (const [n, vp] of [['upright', { width: 390, height: 844 }], ['sideways', { width: 844, height: 390 }]]) {
    console.log('a phone, ' + n);
    const f = await open('Thumb', 'butcher', { viewport: vp, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await f.evaluate(() => window.__ad.G.invite({ id: 'k1', name: 'Marrow', cls: 'auditor', level: 20 })); const [m1] = await stage(f); await f.evaluate(id => window.__ad.G.selectTarget(window.__ad.G.world.byId(id)), m1); await f.waitForTimeout(700); await shot(f, 'phone-' + n + '-button');
    check(await f.isVisible('#btn-orders'), n + ': there is a button'); await f.tap('#btn-orders'); await f.waitForTimeout(250); let v = await wheel(f); check(v.how === 'open' && v.foe === m1 && v.x - v.size / 2 >= 0 && v.x + v.size / 2 <= vp.width && v.y - v.size / 2 >= 0 && v.y + v.size / 2 <= vp.height, n + ': the wheel fits, about the target'); await shot(f, 'phone-' + n);
    await f.touchscreen.tap(...await spot(f, 'cc')); await f.waitForTimeout(300); check(/^cc/.test(await marks(f)) && !(await f.evaluate(() => !!window.__ad.G.moveTo)), n + ': a tap marks it, and the tap goes no further'); await shot(f, 'phone-' + n + '-mark');
    // a finger held on the enemy
    const q = await at(f, m1), cdp = await f.context().newCDPSession(f), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
    if (await f.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id === 'view', q)) { await T('touchStart', [q]); await f.waitForTimeout(700); v = await wheel(f); check(v.on && v.foe === m1, n + ': a finger held on an enemy opens it'); await T('touchMove', [[q[0], q[1] - 70]]); await T('touchEnd', []); await f.waitForTimeout(250); check(/^attack/.test(await marks(f)), n + ': slide and let go: ' + await marks(f)); }
    await f.context().close();
  }

  if (part('two')) {
    console.log('two players');
    const sim = await (await import('./multiplayer-local.mjs')).start(), A = await open('Ann Lee', 'bouncer', { online: sim }), B = await open('Bob', 'mender', { online: sim });
    for (const q of [A, B]) await until(q, () => window.__ad.G.social?.loaded, null, 'the social list is there', 15000);
    const bob = await B.evaluate(() => window.__ad.net.selfId()); await A.evaluate(id => window.__ad.G.social.invite({ id, name: 'Bob' }), bob); await until(B, () => !!document.querySelector('#invites .inv button[data-yes]'), null, 'an invite'); await B.click('#invites .inv button[data-yes]');
    for (const q of [A, B]) await until(q, () => !!window.__ad.G.social.channel && window.__ad.G.social.members().length === 1, null, 'in the group', 12000);
    // the same camp in both games
    const cid = await A.evaluate(() => { const G = window.__ad.G, h = G.hero; return G.zone.camps.filter(c => c.members.length >= 2 && !c.fill).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0].id; });
    for (const q of [A, B]) await q.evaluate(async cid => { const A = window.__ad, G = A.G, h = G.hero, c = G.zone.camps.find(c => c.id === cid); clearInterval(window.__hold); window.__put = () => { let a = 0; do { h.x = c.x + Math.cos(a) * 13; h.z = c.z + Math.sin(a) * 13; a += 0.4; } while (!G.world.canStand(h.x, h.z) && a < 20); }; window.__put(); }, cid);
    await A.waitForTimeout(1500);
    const pair = await A.evaluate(cid => { const G = window.__ad.G; return G.world.ents.filter(e => e.alive && e.spawn?.camp.id === cid).slice(0, 2).map(e => e.id); }, cid); check(pair.length === 2, 'Ann has the camp before her');
    await A.evaluate(([a, b]) => { const G = window.__ad.G, w = G.world; G.orders.give('attack', { foe: w.byId(a) }); G.orders.give('cc', { foe: w.byId(b) }); }, pair);
    await until(B, () => window.__ad.G.orders.marks.filter(m => m.ent).length === 2, null, 'Bob has both marks on his own monsters'); check(await marks(A) === await marks(B) && /attack .*cc /.test(await marks(A)), 'the same ones: ' + await marks(B));
    check(await B.evaluate(() => window.__ad.G.log.some(l => /^\[Party\] Ann Lee: attack the /.test(l.msg))), 'and the line'); await B.waitForTimeout(500); await shot(B, 'two-bob'); await shot(A, 'two-ann');
    check(await B.evaluate(() => !window.__ad.G.target && window.__ad.G.hero.autoTarget == null && !window.__ad.G.moveTo), "Bob's character does nothing by itself");
    await B.evaluate(() => window.__ad.G.orders.give('clear', {})); await until(A, () => !window.__ad.G.orders.marks.length, null, 'Bob clears them for both');
    await A.evaluate(id => { const G = window.__ad.G; G.orders.give('leave', { foe: G.world.byId(id) }); }, pair[0]); await until(B, () => window.__ad.G.orders.marks.length === 1, null, 'one more'); await A.evaluate(() => window.__ad.G.social.leave()); await until(A, () => !window.__ad.G.orders.marks.length, null, 'the group breaks up: gone for Ann', 15000); await until(B, () => !window.__ad.G.orders.marks.length, null, 'and for Bob', 15000);
  }
} catch (e) { bad++; console.log('  FAIL ' + e.stack.split('\n').slice(0, 4).join(' ')); }
check(!errors.length, 'no page errors ' + errors.slice(0, 3).join(' | ')); await browser.close(); server.close(); console.log(bad ? `orders check: ${bad} FAILED` : 'orders check ok'); process.exit(bad ? 1 : 0);
