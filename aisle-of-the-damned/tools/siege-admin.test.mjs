// The admin menu (js/siege/admin.js): that it stays shut online, that it saves nothing, and what its buttons do.
//   node --test tools/siege-admin.test.mjs                the rules (no browser)
//   BROWSER=1 node --test tools/siege-admin.test.mjs      and in the real page (headless Chrome; SHOTS=<dir> keeps pictures)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const kept = new Map();
class Storage { getItem(k) { return kept.get(k) ?? null; } setItem(k, v) { kept.set(k, String(v)); } removeItem(k) { kept.delete(k); } }
const setItem = Storage.prototype.setItem; globalThis.Storage = Storage; globalThis.localStorage = new Storage();
const heard = {}; globalThis.addEventListener = (t, f) => (heard[t] ||= []).push(f);

const W = await import('../js/world.js'), I = await import('../js/items.js');
const { createGame } = await import('../js/game.js'), { attachAdmin, topGear, potion } = await import('../js/siege/admin.js');
let saw = null; const RIG = () => ({ lens: 'third', pitch: 0.3, yaw: 0, heading: [0, -1], follow(dt, s) { saw = s; }, shift() {} });

/** A game with a hero in the fields, no server and no picture. net: what the fake server says of itself. */
async function rig(net = {}) {
  Storage.prototype.setItem = setItem;      // each game is a page of its own
  const G = createGame({ seed: 5 }), Net = { isOnline: () => !!net.online, netMode: () => (net.online ? 'online' : 'none') }, rig3 = RIG();
  await G.start({ name: 'Ada', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); G.enter('field', { zone: 'middling_wood' });
  const A = attachAdmin({ G, W, Net, RIG: rig3, env: { setClock() {} }, TOWN: { spawn: [0, 0], spots: [] } });
  return { G, Net, net, A, RIG: rig3 };
}
const run = (R, s) => { for (let i = 0; i < s * 60; i++) { R.G.step(1 / 60); R.A.tick(1 / 60); } };
const press = (code, o = {}) => { const ev = { code, key: code, target: null, preventDefault() {}, stopImmediatePropagation() {}, ...o }; for (const f of heard.keydown || []) f(ev); };

test('online it does nothing at all', async () => {
  const R = await rig({ online: true }), { G, A } = R, save = G.saveLocal, gold = G.char.gold, cls = G.char.cls, at = [G.hero.x, G.hero.z];
  assert.equal(A.toggle(), false); assert.equal(A.open, false);
  for (const act of A.acts) assert.equal(A.run(act, 'mender', 'me'), false, act);
  assert.deepEqual([G.char.gold, G.char.cls, G.hero.x, G.hero.z], [gold, cls, ...at]);
  assert.equal(A.used, false); assert.equal(G.saveLocal, save, 'saving goes on as ever');
});
test('nor for a character that belongs to a server, nor on the title screen', async () => {
  const { G, A } = await rig(); G.char.serverCharacterId = 'abc'; assert.equal(A.run('gold'), false); assert.equal(A.used, false);
  delete G.char.serverCharacterId; const m = G.mode; G.mode = 'title'; assert.equal(A.run('gold'), false); G.mode = m; assert.equal(A.run('gold'), true);
});
test('it switches itself off when the game goes online', async () => {
  const R = await rig(), { G, A } = R; A.run('god', true); A.run('fly', true); A.run('sleep', true); run(R, 0.2); assert.ok(A.flying); assert.ok(G.hero.hpFloor > 0);
  G.netPending.items.push({ uid: 'x' }); R.net.online = true; G.step(1 / 60); A.tick(1 / 60);
  assert.equal(A.flying, false); assert.equal(A.active, false); assert.equal(G.hero.hpFloor || 0, 0); assert.equal(A.run('gold'), false);
  assert.equal(G.netPending.items.length, 1, 'what the server owes is left alone');
});
test('nothing is saved once it was used', async () => {
  const { G, A } = await rig(), first = G.saveLocal; G.char.gold = 77; A.run('gold');
  const saved = () => JSON.parse(localStorage.getItem('aotd.save.v1')).Ada;
  assert.equal(saved().gold, 77, 'saved as it was before');
  G.saveLocal(); await G.save(); first(); G.step(1 / 60);
  assert.equal(saved().gold, 77); assert.ok(G.char.gold > 10000);
  localStorage.setItem('aotd.offline.v2', 'x'); assert.equal(localStorage.getItem('aotd.offline.v2'), null);
  localStorage.setItem('aotd.prefs.v1', 'x'); assert.equal(localStorage.getItem('aotd.prefs.v1'), 'x', 'settings still are');
});
test('every class: level 25, every skill, legal legendaries in every slot', async () => {
  const { G, A } = await rig();
  for (const cls of I.CLASS_IDS) {
    A.run('class', cls); const h = G.hero; assert.equal(G.char.cls, cls); assert.equal(h.classId, cls); assert.equal(G.char.level, 25); assert.equal(h.level, 25);
    for (const s of I.slotsForClass(cls)) { const it = G.char.equip[s]; assert.ok(it, `${cls} ${s}`); assert.equal(it.rarity, 'legendary'); assert.equal(it.level, 25); assert.equal(I.statViolation(it), null); assert.ok(I.canEquip(cls, it, s)); }
    for (const a of G.classes[cls].abilities) assert.ok(h.abilities.some(b => b.id === a.id), `${cls} ${a.id}`);
    assert.equal(h.hp, h.maxHp); assert.equal(G.char.race, 'hearthfolk'); assert.ok(G.char.bag.slots.some(i => i?.id === 'healing_potion' || i?.effect === 'heal'));
  }
  assert.ok(topGear('hexer').main_hand.hands === 1); assert.ok(potion(Object.keys(I.CONSUMABLES)[0]).potency > 0);
});
test('flying: keys, height, walls, coming down', async () => {
  const R = await rig(), { G, A } = R, h = G.hero; h.x = 40; h.z = 40; A.run('fly', true); A.run('speed', 200);
  press('KeyW'); run(R, 1); const z1 = G.hero.z; assert.ok(z1 < -60, `flew north, ${z1}`); assert.ok(Math.abs(G.hero.x - 40) < 1);
  for (const f of heard.keyup) f({ code: 'KeyW' }); press('Space'); run(R, 0.5); for (const f of heard.keyup) f({ code: 'Space' }); assert.ok(A.height > 40);
  assert.ok(G.perch.lift(G.hop) > 40); R.RIG.follow(0.01, { hero: G.hero }); assert.equal(saw.y, A.height); assert.equal(G.hero.calm, true);
  press('KeyW'); A.run('speed', 400); run(R, 8); assert.ok(Math.abs(G.hero.z) <= G.zone.half - 2 && G.zoneId === 'middling_wood', 'stays in the zone');
  assert.ok(A.run('fly', false)); assert.equal(A.flying, false); assert.ok(G.world.canStand(G.hero.x, G.hero.z)); assert.ok(!G.hero.calm); assert.equal(G.perch.lift(G.hop), 0);
});
test('teleports, killing, sleeping monsters, a siege monster', async () => {
  const R = await rig(), { G, A } = R; A.run('god', true);
  for (const id of A.zones) { if (!W.ZONE[id]) continue; for (const what of ['gate', 'yard', 'hall']) { A.run('keep', id, what); assert.equal(G.zoneId, id); const k = G.zone.siege.keep, d = Math.hypot(G.hero.x - k.x, G.hero.z - k.z); assert.ok(what === 'gate' ? d > 40 : d < 45, `${id} ${what} ${d}`); assert.ok(what === 'gate' || k.inside(G.hero.x, G.hero.z), `${id} ${what}`); } }
  for (const id of ['siege_depths', 'siege_greens']) { const l = A.spots(id); assert.ok(l.length > 3); for (let i = 0; i < l.length; i++) { A.run('spot', id, i); assert.ok(Math.hypot(G.hero.x - l[i].x, G.hero.z - l[i].z) < 25, l[i].name); assert.ok(G.world.canStand(G.hero.x, G.hero.z), l[i].name); } }
  assert.ok(A.spots('siege_depths').some(s => /^Boss/.test(s.name)));
  A.run('sleep', true); A.run('god', false); const e = A.run('spawn', 'sb_forge_wyrm'); assert.ok(e?.maxHp >= 60000); const hp = G.hero.hp; run(R, 3); assert.equal(e.autoTarget ?? null, null); assert.ok(G.hero.hp >= hp);
  G.target = e; A.run('kill'); assert.equal(e.alive, false); A.run('spawn', 'sb_forge_wyrm'); A.run('killAll'); assert.ok(!G.world.ents.some(o => o.alive && o.kind === 'monster' && !o.siegeDoor && !o.def?.livestock && Math.hypot(o.x - G.hero.x, o.z - G.hero.z) < 59));
  A.run('portal'); assert.equal(G.zoneId, 'middling_wood'); A.run('dboss', 'dun_root_cellar'); assert.equal(G.mode, 'dungeon'); A.run('fly', true); run(R, 0.3); A.run('class', 'mender'); assert.equal(G.mode, 'dungeon'); A.run('fly', false);
  A.run('wboss', 'wb_overstock'); assert.equal(G.zoneId, 'foothill_lots');
});

test('the keeps', async () => {
  const { attachSiege } = await import('../js/siege/siege.js'), R = await rig(), { G, A } = R; if (!G.siege) attachSiege(G, { say: G.say });
  A.run('all', 'me'); assert.equal(G.siege.held().length, 4); assert.equal(G.siege.open(), true); A.run('all', 'monsters'); assert.equal(G.siege.held().length, 0);
  A.run('god', true); A.run('keep', 'siege_bestby', 'hall'); run(R, 1.5); const k = () => G.siege.state.keeps.siege_bestby;
  A.run('door', 'siege_bestby', 'gate', false); assert.equal(k().doors.gate.hp, 0); A.run('door', 'siege_bestby', 'gate', true); assert.ok(k().doors.gate.hp > 0);
  A.run('door', 'siege_bestby', 'gate', false); A.run('door', 'siege_bestby', 'inner', false); run(R, 1);
  G.target = G.world.ents.find(e => e.siegeLord && e.alive); assert.ok(G.target, 'the lord is in'); A.run('kill'); run(R, 1.5); assert.equal(k().lord.hp, 0, 'and the book knows he is dead');
  A.run('owner', 'siege_bestby', 'players'); A.run('raid', 'siege_bestby'); assert.ok(k().raid, A.said);
  A.run('lanyards'); assert.ok(G.char.bag.slots.some(i => i?.id === 'lost_lanyard'), A.said);
});

// ---------------------------------------------------------------- in the page
test('in the browser', { skip: !process.env.BROWSER && 'set BROWSER=1' }, async () => {
  const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..'), shots = process.env.SHOTS;
  let pw; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { pw = createRequire(path.join(t, 'package.json'))('playwright-core'); break; } catch { } } assert.ok(pw, 'playwright-core');
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
  const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html'; if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => server.listen(+process.env.PORT || 0, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ channel: 'chrome', headless: true, args: [...(process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--mute-audio'] }), errors = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.setDefaultTimeout(180000); page.on('pageerror', e => errors.push(String(e.stack || e)));
    // until js/main.js attaches it, the test does (the same lines)
    await page.route('**/js/main.js*', async r => { const res = await r.fetch(); let s = await res.text(); if (!s.includes('siege/admin.js')) s = s.replace("import * as UIDebug", "import { attachAdmin } from './siege/admin.js';\nimport * as UIDebug").replace('buildTitle();\n', 'const ADMIN = attachAdmin({ G, W, Net, RIG, env, TOWN, heroObj, landAt: LANDV.at, setLevel: debugSetLevel, snap: () => { render(1 / 60); camFollow(0, true); render(0); renderHud(); } });\nbuildTitle();\n').replace('DEBUG?.tick();', 'DEBUG?.tick(); ADMIN.tick(dt);').replace('debug: () => DEBUG,', 'debug: () => DEBUG, admin: () => ADMIN,'); if (!s.includes('admin: () => ADMIN')) s = s.replace('debug: () => DEBUG,', 'debug: () => DEBUG, admin: () => ADMIN,'); await r.fulfill({ response: res, body: s }); });
    const line = fs.readFileSync(path.join(here, '../js/siege/admin.js'), 'utf8').split('\n').find(l => l.includes('toggle(); return;')), keys = [...[...line.matchAll(/ev\.(\w+)Key\b/g)].map(m => ({ ctrl: 'Control', shift: 'Shift', alt: 'Alt' }[m[1]])), line.match(/ev\.code === '(\w+)'/)[1]].join('+');      // whatever opens it
    const ev = (f, a) => page.evaluate(f, a), shot = async n => { if (shots) await page.screenshot({ path: path.join(shots, n + '.png'), timeout: 120000 }); }, combo = () => page.keyboard.press(keys);
    await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?seed=3&gfx=low`, { timeout: 60000 }); await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
    await combo(); assert.equal(await ev(() => __ad.admin().open), false, 'not on the title screen');
    await ev(() => __ad.newChar({ name: 'Ada' })); await ev(() => { __ad.G.popup = null; document.querySelector('#popup')?.classList.add('hidden'); __ad.G.enter('field', { zone: 'middling_wood' }); __ad.camMode('third'); });
    await page.waitForFunction(() => __ad.G.mode === 'field' && document.querySelector('#loading').classList.contains('hidden'), null, { timeout: 90000 }); await page.waitForTimeout(1500);
    await combo(); assert.equal(await ev(() => __ad.admin().open), true); await shot('admin-menu');
    const fits = await ev(() => { const r = document.querySelector('#adm').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; }); assert.ok(fits);
    await page.selectOption('#adm [data-s=cls]', 'mender'); await page.click('#adm [data-p*=class]'); assert.equal(await ev(() => __ad.G.hero.classId + __ad.G.char.level), 'mender25');
    await page.check('#adm [data-c=fly]'); await page.keyboard.down('Space'); await page.waitForFunction(() => __ad.admin().height > 25, null, { timeout: 60000 }); await page.keyboard.up('Space'); await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await shot('admin-fly');
    const f = await ev(() => { const o = __ad.heroObj(), A = __ad.admin(); return { y: A.height, lift: o.userData.char.lift, cam: __ad.cam.position.y, tilt: o.userData.char.inst.rotation.x, d: Math.hypot(__ad.cam.position.x - __ad.G.hero.x, __ad.cam.position.z - __ad.G.hero.z), stand: __ad.landAt(__ad.G.hero.x, __ad.G.hero.z) }; });
    await page.keyboard.up('KeyW'); assert.ok(f.y > 15 && Math.abs(f.lift + f.stand - f.y) < 1.5 && Math.abs(f.cam - f.y) < 8 && f.d < 12 && f.tilt > 0.5, JSON.stringify(f));
    await page.click('#adm [data-a*=siege_greens][data-a*=yard]').catch(e => { throw new Error('keep button: ' + e.message); }); await page.waitForTimeout(3000); assert.equal(await ev(() => __ad.G.zoneId), 'siege_greens'); assert.equal(await ev(() => __ad.heroObj().userData.cull.out), false, 'he is in the picture'); await shot('admin-keep');
    await page.uncheck('#adm [data-c=fly]'); await page.waitForTimeout(700); assert.equal(await ev(() => __ad.heroObj().userData.char.inst.rotation.x), 0); await shot('admin-landed');
    const gold = () => ev(() => JSON.parse(localStorage.getItem('aotd.save.v1')).Ada.gold), g0 = await gold(); await ev(() => __ad.admin().run('gold')); await page.reload(); await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 }); assert.equal(await gold(), g0, 'a reload brings back the last save');
    await page.evaluate(() => __ad.newChar({ name: 'Ada' })); await ev(() => { __ad.G.char.serverCharacterId = 'x'; }); await combo(); assert.equal(await ev(() => __ad.admin().open), false, 'a server character');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); server.close(); }
});
