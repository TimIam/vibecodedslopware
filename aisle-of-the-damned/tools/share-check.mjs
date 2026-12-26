#!/usr/bin/env node
// Three pages of the real game (offline world, a group over BroadcastChannel, real WebRTC between them) share a dungeon:
// one opens it, one joins by the card, one at the door; they fight, kill the first boss, the host leaves, the others go on.
//   node tools/share-check.mjs [--shots <dir>] [--headed] [--relay]      --relay: no direct lines, everything over the channel
//   node tools/share-check.mjs --jobs      the dungeon's jobs: the host walks out with a thing in hand, somebody comes when the work is done
//   AOTD_PGLITE=... node tools/share-check.mjs --online      two real accounts on the real migrations, grouped by a real invite
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const SLOW = Number(process.env.AOTD_SLOW || 1);      // AOTD_SLOW=4: four times the patience, for a busy computer
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2);
const shots = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null; if (shots) fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..'), 'C:/Projects/vibecodedslopware']) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port, errors = [], t0 = Date.now(); let ok = 0, bad = 0;
const check = (c, what) => { if (c) ok++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + what + ' (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)'); };
const browser = await chromium.launch({ channel: 'chrome', headless: !args.includes('--headed'), args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
const ctx = await browser.newContext({ viewport: { width: 1120, height: 680 }, serviceWorkers: 'block' });
await ctx.addInitScript(relay => {
  Object.defineProperty(navigator, 'doNotTrack', { value: '1' });
  const m = new Map(), ls = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } };
  Object.defineProperty(window, 'localStorage', { value: ls });      // three players, three saves
  if (relay) window.RTCPeerConnection = undefined;
}, args.includes('--relay'));
// The same with nothing plugged in: accounts, an invite, the group's own channel (tools/multiplayer-local.mjs stands in for the server).
async function online() {
  const { start } = await import('./multiplayer-local.mjs'), sim = await start();
  const enter = async (name, cls, race) => {
    const c = await browser.newContext({ viewport: { width: 1120, height: 680 }, serviceWorkers: 'block' }); await c.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' })); await sim.install(c, origin);
    const page = await c.newPage(); page.setDefaultTimeout(15000 * SLOW); page.on('pageerror', e => errors.push(name + ': ' + e.message + ' ' + String(e.stack || '').split('\n').slice(1, 5).join(' <- ')));
    await page.goto(origin + '/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
    await page.evaluate(async s => { const A = window.__ad; await A.newChar({ ...s, ruleset: 'pve' }); A.closeModals?.(); window.__up = setInterval(() => { const h = A.G.hero; if (h.alive) h.hp = h.maxHp; }, 120); }, { name, cls, race });
    return { name, page };
  };
  const A = await enter('Ann Lee', 'bouncer', 'hearthfolk'), B = await enter('Bob', 'mender', 'mosskin');
  for (const p of [A, B]) await until(p, () => window.__ad.G.social?.loaded, null, p.name + ' has the social list', 15000);
  const bob = await B.page.evaluate(() => window.__ad.net.selfId()); await A.page.evaluate(id => window.__ad.G.social.invite({ id, name: 'Bob' }), bob); await until(B, () => !!document.querySelector('#invites .inv button[data-yes]'), null, 'Bob gets the invite', 12000); await B.page.click('#invites .inv button[data-yes]');
  for (const p of [A, B]) await until(p, () => !!window.__ad.G.social.channel && window.__ad.G.social.members().length === 1, null, p.name + ' is in the group', 12000);
  const home = (await look(B)).hero;
  await A.page.evaluate(() => window.__ad.G.enter('dungeon', { dungeon: 'dun_root_cellar' }));
  await until(B, () => /opened/.test(document.querySelector('#invites .inv')?.innerText || ''), null, 'Bob gets the card'); await B.page.click('#invites .inv button[data-yes]');
  for (const p of [A, B]) await until(p, () => window.__ad.G.share.players.length === 2 && window.__ad.G.world.ents.some(e => e.real), null, p.name + ' sees the other', 14000);
  await agree([A, B], 'inside'); check(await A.page.evaluate(() => document.querySelectorAll('#party .frame').length) === 1, 'one frame for Bob, not two');
  const nid = await B.page.evaluate(() => { const G = window.__ad.G, m = G.world.ents.find(e => e.kind === 'monster' && !e.boss); let a = 0; do { G.hero.x = m.x + Math.cos(a) * 1.5; G.hero.z = m.z + Math.sin(a) * 1.5; a += 0.5; } while (!G.world.canStand(G.hero.x, G.hero.z) && a < 6.3); const h = m.hp; window.__ad.hit(m.id, 60); return { nid: m.nid, hp: h, max: m.maxHp }; });
  await until(A, n => { const m = window.__ad.G.world.ents.find(e => e.nid === n.nid); return m && m.hp < n.hp - 5 && m.hp > n.hp - 90; }, nid, 'Bob\'s blow lands once at Ann\'s');
  // the two pages are not asked in the same instant, and the monster may be biting or healing: a few looks, until they say the same
  let hps; for (let i = 0; i < 20; i++) { hps = await Promise.all([A, B].map(p => p.page.evaluate(n => window.__ad.G.world.ents.find(e => e.nid === n.nid)?.hp, nid))); if (Math.abs(hps[0] - hps[1]) < 1.5) break; await A.page.waitForTimeout(150); }
  check(Math.abs(hps[0] - hps[1]) < 1.5, `and both see ${Math.round(hps[1])} of ${nid.max} left`);
  await B.page.evaluate(() => window.__ad.G.leaveDungeon()); await until(B, () => window.__ad.G.mode === 'field', null, 'Bob goes home'); const b = (await look(B)).hero; check(Math.hypot(b[0] - home[0], b[1] - home[1]) < 0.1, 'to where he stood'); await until(A, () => window.__ad.G.share.players.length === 1, null, 'Ann goes on alone');
  const back = await B.page.evaluate(async () => { const G = window.__ad.G; G.hero.x += 3; return G.log.slice(-6).map(l => l.msg); }); await B.page.waitForTimeout(3000);
  check(await B.page.evaluate(() => window.__ad.G.mode === 'field' && window.__ad.G.hero.alive), 'and the server lets him walk on: ' + back.at(-1).slice(0, 60));
  await sim.stop?.();
}
const names = { a: 'Ann', b: 'Bob', c: 'Cat' };
// One is asked to carry something, hosts, and leaves by the portal with it; the others find it and bring it home. The third comes after that.
async function jobs() {
  const P = await Promise.all([player('a', 'bouncer', 'hearthfolk', 'rare'), player('b', 'mender', 'mosskin', 'uncommon'), player('c', 'hexer', 'tuskling', 'epic')]), [A, B, C] = P;
  const q = () => { const G = window.__ad.G, q = G.inst?.quests?.find(q => q.kind === 'return' || q.kind === 'carry'); return q ? { id: q.id, name: q.name, state: q.state, item: q.objects.find(o => o.role === 'item'), place: q.objects.find(o => o.role === 'place'), acts: G.interactables().filter(i => i.dq === q.id).map(i => i.act) } : null; };
  let job = null; for (let k = 0; k < 14 && !job; k++) { await A.page.evaluate(() => { const G = window.__ad.G; if (G.mode === 'dungeon') G.leaveDungeon(); G.enter('dungeon', { dungeon: 'dun_fungal_deeps' }); }); job = await A.page.evaluate(q); }
  check(!!job, 'a dungeon with something to carry: ' + job?.name);
  const goTo = (p, o, act) => p.page.evaluate(([id, o, act]) => { const G = window.__ad.G; for (const e of G.world.ents) if (e.kind === 'monster') e.ai = 'scripted'; G.hero.x = o.x; G.hero.z = o.z; for (let k = 0; k < 24 && !G.world.canStand(G.hero.x, G.hero.z); k++) { G.hero.x = o.x + Math.sin(k) * (1 + k / 12); G.hero.z = o.z + Math.cos(k) * (1 + k / 12); } const i = G.interactables().find(i => i.dq === id && i.act === act); return !!i && G.interact(i.id) !== false; }, [job.id, o, act]);
  await until(B, run => window.__ad.G.share.offers().length === 1, null, 'Bob gets the card', 20000); await B.page.evaluate(() => window.__ad.G.share.join(window.__ad.G.share.offers()[0].run));
  for (const p of [A, B]) await until(p, () => window.__ad.G.share.players.length === 2 && window.__ad.G.world.ents.some(e => e.real), null, p.name + ' sees the other', 14000);
  const host = await A.page.evaluate(() => window.__ad.G.share.hosting) ? A : B, stays = host === A ? B : A;
  await goTo(host, job.item, 'lift'); await until(stays, ([id, n]) => window.__ad.G.inst.quests.find(q => q.id === id).state.held === n, [job.id, host.name], `${host.name} (the host) carries it, ${stays.name} sees that`);
  await host.page.evaluate(() => window.__ad.G.interact('portal')); await until(stays, () => window.__ad.G.share.players.length === 1, null, host.name + ' walks out with it');
  await until(stays, id => !window.__ad.G.inst.quests.find(q => q.id === id).state.held && window.__ad.G.interactables().some(i => i.dq === id && i.act === 'lift'), job.id, 'it lies there to be picked up again', 4000);
  const s = (await stays.page.evaluate(q)).state; check(Math.hypot(s.x - job.item.x, s.z - job.item.z) < 4, 'where it was carried last'); await shot(stays, 'left-behind');
  await goTo(stays, s, 'lift'); await stays.page.waitForTimeout(300); await goTo(stays, job.place, 'place'); await until(stays, id => window.__ad.G.inst.quests.find(q => q.id === id).state.done, job.id, 'and it can be brought home'); await shot(stays, 'brought-home');
  const has = () => { const c = window.__ad.G.char; return [c.gold, c.xp, c.level, c.bag.slots.filter(Boolean).length].join(); }, was = await C.page.evaluate(has);
  await C.page.evaluate(() => window.__ad.G.share.join(window.__ad.G.share.offers()[0].run)); await until(C, id => window.__ad.G.share.players.length === 2 && window.__ad.G.inst.quests.find(q => q.id === id)?.state.done, job.id, 'Cat comes later and sees it done', 14000);
  await C.page.waitForTimeout(800); check(await C.page.evaluate(has) === was, 'and is not paid for it'); await shot(C, 'came-late'); await agree([stays, C], 'the same dungeon');
}
async function player(id, cls, race, rarity) {
  const page = await ctx.newPage(), name = names[id]; page.setDefaultTimeout(15000 * SLOW);
  page.on('pageerror', e => errors.push(name + ': ' + e.message + ' ' + String(e.stack || '').split('\n').slice(1, 5).join(' <- ')));
  page.on('console', m => { if ((m.type() === 'error' && !/Failed to load resource/.test(m.text())) || /shared run/.test(m.text())) errors.push(name + ': ' + m.text().slice(0, 200)); });
  await page.goto(origin + '/aisle-of-the-damned/?offline&gfx=soft&nointro=1&seed=' + (5 + id.charCodeAt(0)), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await page.evaluate(async ([id, name, cls, race, rarity, names]) => {
    const A = window.__ad; await A.newChar({ name, cls, race, ruleset: 'pve' }); A.setLevel(14); A.dress(rarity, 14); A.closeModals?.();
    A.group(id, 'g', Object.fromEntries(Object.entries(names).filter(([k]) => k !== id)));
    window.__up = setInterval(() => { const h = A.G.hero; if (h.alive && !window.__mortal) h.hp = h.maxHp; if (A.G.popup) A.closeModals(); }, 120);
  }, [id, name, cls, race, rarity, names]);
  return { id, name, page };
}
const until = async (p, f, arg, what, ms = 9000) => { ms *= SLOW; let r = true; try { await p.page.waitForFunction(f, arg, { timeout: ms, polling: 100 }); } catch { r = false; } check(r, what); if (!r) console.log('       ' + p.name + ' log:', (await p.page.evaluate(() => window.__ad.G.log.slice(-8).map(l => l.msg))).join(' | ')); return r; };
const shot = async (p, n) => { if (shots) await p.page.screenshot({ path: path.join(shots, n + '.png') }); };
const look = p => p.page.evaluate(() => { const G = window.__ad.G; return { mode: G.mode, seed: G.inst?.seed, host: G.share.hosting, cleared: G.dungeonCleared, kills: G.char.kills, hero: G.hero && [G.hero.x, G.hero.z],
  who: G.share.players.map(q => [q.id, q.direct, !!q.ent]), mon: G.world.ents.filter(e => e.kind === 'monster' && e.alive).map(e => [e.nid, Math.round(e.hp), +e.x.toFixed(1), +e.z.toFixed(1), e.maxHp]).sort((a, b) => a[0] - b[0]), pals: G.world.ents.filter(e => e.real).map(e => [e.name, +e.x.toFixed(2), +e.z.toFixed(2)]) }; });
const all = (ps, f, a) => Promise.all(ps.map(p => p.page.evaluate(f, a)));
// Do they see the same? A moment's walk apart at the most.
async function agree(ps, what, tries = 5) {      // the pages are not asked in the same instant, so a running rat may need a second look
  const l = await Promise.all(ps.map(look)); let far = 0, hp = 0;
  const ids = l.map(s => s.mon.map(m => m[0]).join()); for (const s of l) for (const m of s.mon) { const o = l[0].mon.find(x => x[0] === m[0]); if (o) { far = Math.max(far, Math.hypot(o[2] - m[2], o[3] - m[3])); hp = Math.max(hp, Math.abs(o[1] - m[1]) / m[4]); } }
  const same = ids.every(i => i === ids[0]) && far < 2.5 && hp < 0.12;
  if (!same && tries > 1) { await ps[0].page.waitForTimeout(250); return agree(ps, what, tries - 1); }
  check(same, `${what}: ${l[0].mon.length} monsters, the same for all (at most ${far.toFixed(1)} m and ${(hp * 100).toFixed(1)}% health apart)`); return l;
}

if (args.includes('--online')) { try { await online(); check(!errors.length, 'no page errors'); for (const e of errors.slice(0, 9)) console.log('       ' + e); } catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 3).join(' ')); } }
else if (args.includes('--jobs')) { try { await jobs(); check(!errors.length, 'no page errors'); for (const e of [...new Set(errors)].slice(0, 9)) console.log('       ' + e); } catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 3).join(' ')); } }
else try {
  const [A, B, C] = await Promise.all([player('a', 'bouncer', 'hearthfolk', 'rare'), player('b', 'mender', 'mosskin', 'uncommon'), player('c', 'hexer', 'tuskling', 'epic')]), P = [A, B, C];
  console.log('going in');
  await A.page.evaluate(() => window.__ad.G.enter('dungeon', { dungeon: 'dun_root_cellar' }));
  await until(B, () => /Ann/.test(document.querySelector('#invites .inv')?.innerText || ''), null, 'Bob gets a card: Ann opened the Root Cellar', 20000);
  await shot(B, 'card'); const home = (await look(B)).hero;
  await B.page.click('#invites .inv button[data-yes]');
  await C.page.evaluate(() => window.__ad.G.enter('dungeon', { dungeon: 'dun_root_cellar' }));      // what the door does
  for (const p of P) await until(p, () => window.__ad.G.share.players.length === 3 && window.__ad.G.world.ents.filter(e => e.real).length === 2, null, p.name + ' sees the other two', 14000);
  if (!args.includes('--relay')) for (const p of P) await until(p, () => window.__ad.G.share.players.every(q => q.me || q.direct), null, p.name + ' has direct lines', 12000);
  const l = await agree(P, 'on arrival'); check(l.every(s => s.seed === l[0].seed), 'the same dungeon'); check(l.filter(s => s.host).length === 1, 'one host: ' + P[l.findIndex(s => s.host)]?.name + (l[0].host ? '' : ' (Ann\'s page froze for a moment)'));
  await all(P, () => { const h = window.__ad.G.hero, i = window.__ad.G.share.run.slot; h.x += [0, 1.4, -1.4][i % 3]; h.z += [0, 0.6, 0.6][i % 3]; }); await A.page.waitForTimeout(700); await shot(A, 'together');

  console.log('the first fight');
  console.log('  seats ' + (await all(P, () => window.__ad.G.share.run?.slot)).join(' '));      // a page that fell silent is dropped and takes a new seat
  const pack = await A.page.evaluate(() => { const s = window.__ad.G.inst.spawns.find(s => !s.boss); return { nid: s.nid, x: s.x, z: s.z }; });
  await all(P, s => { const A = window.__ad, i = A.G.share.run.slot; const at = [[2, 0], [3.4, 1.5], [3.4, -1.5]][i % 3]; const c = A.G.world.canStand; let x = s.x + at[0], z = s.z + at[1]; if (!c(x, z)) { x = s.x; z = s.z; } A.G.hero.x = x; A.G.hero.z = z; const e = A.G.world.ents.find(e => e.nid === s.nid); if (e) A.G.attack(e);
    window.__bot = setInterval(() => { const G = A.G; if (!G.hero.alive || G.mode !== 'dungeon') return; if (!G.target?.alive || G.target.team === G.hero.team) { const m = G.world.ents.filter(e => e.kind === 'monster' && e.alive && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) < 14).sort((p, q) => Math.hypot(p.x - G.hero.x, p.z - G.hero.z) - Math.hypot(q.x - G.hero.x, q.z - G.hero.z))[0]; if (m) G.attack(m); return; }
      const t = G.target, d = Math.hypot(t.x - G.hero.x, t.z - G.hero.z), w = Math.max(1.5, (G.hero.basic.range || 2.5) - 0.6); if (d > w && !G.hero.casting && !G.moveTo) G.moveTo = { x: t.x, z: t.z, follow: t, range: w }; G.cast(Math.floor(Math.random() * 6), true); }, 260); }, pack);
  await until(B, () => window.__ad.G.world.ents.some(e => e.real && (e.swing > 0 || e.casting)), null, 'Bob sees a groupmate swing or cast');
  await until(A, () => window.__ad.G.world.ents.some(e => e.kind === 'monster' && e.hp < e.maxHp * 0.98), null, 'blows land'); await A.page.waitForTimeout(900);
  await Promise.all(P.map((p, i) => shot(p, 'fight-' + p.id))); await agree(P, 'in the fight');
  await until(A, nid => !window.__ad.G.world.ents.some(e => e.nid === nid && e.alive), pack.nid, 'the monster dies', 20000);
  for (const p of [B, C]) await until(p, nid => !window.__ad.G.world.ents.some(e => e.nid === nid && e.alive) && window.__ad.G.char.kills > 0, pack.nid, `for ${p.name} too, and it paid`);

  console.log('the boss');
  const boss = await A.page.evaluate(() => { const b = window.__ad.G.world.ents.find(e => e.boss && e.alive); return { nid: b.nid, name: b.name, x: b.x, z: b.z, hp: b.maxHp }; });
  await all(P, b => { const A = window.__ad, i = A.G.share.run.slot, c = A.G.world.canStand; let done = false; for (const r of [4, 3, 2]) for (let k = 0; k < 12 && !done; k++) { const a = i * 2.1 + k * 0.5, x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r; if (c(x, z)) { A.G.hero.x = x; A.G.hero.z = z; done = true; } } A.G.moveTo = null; A.G.attack(A.G.world.ents.find(e => e.nid === b.nid)); }, boss);
  await A.page.waitForTimeout(2600); await Promise.all(P.map(p => shot(p, 'boss-' + p.id))); await agree(P, 'at the boss');
  if (shots) for (const m of ['third', 'first']) { await C.page.evaluate(m => { const A = window.__ad, t = A.G.world.ents.find(e => e.boss && e.alive) || { x: 0, z: 0 }; A.camMode(m, Math.atan2(t.x - A.G.hero.x, t.z - A.G.hero.z) + Math.PI); }, m); await C.page.waitForTimeout(500); await shot(C, 'boss-c-' + m); } await C.page.evaluate(() => window.__ad.camMode('classic'));
  await B.page.evaluate(b => { const G = window.__ad.G, e = G.world.ents.find(e => e.nid === b.nid); for (let i = 0; e.alive && i < 40; i++) window.__ad.hit(e.id, e.maxHp / 45); }, boss);      // Bob hits it hard, by the usual way
  await until(B, b => { const e = window.__ad.G.world.ents.find(e => e.nid === b.nid); return !e?.alive || e.hp < e.maxHp * 0.75; }, boss, 'Bob\'s blows reach it');

  console.log('the host leaves in the middle of it');
  for (const p of P) await p.page.evaluate(() => window.__ad.G.share.hide(window.__ad.G.share.run.slot !== 0)); await until(A, () => window.__ad.G.share.hosting, null, 'Ann hosts (the others look away)', 4000); for (const p of [B, C]) await p.page.evaluate(() => window.__ad.G.share.hide(false));
  await A.page.waitForTimeout(400); await A.page.evaluate(() => { clearInterval(window.__bot); window.__ad.G.leaveDungeon(); }); const left = Date.now();
  await until(C, () => { const p = window.__ad.G.share.players; return p.length === 2 && p.some(q => q.host); }, null, 'one of the others hosts now', 3000); const two = await Promise.all([B, C].map(look)); check(two.filter(s => s.host).length === 1, 'only one of them'); console.log(`       after ${Date.now() - left} ms`);
  await C.page.waitForTimeout(500); await agree([B, C], 'after the change');
  await C.page.evaluate(b => { const G = window.__ad.G; window.__finish = setInterval(() => { const e = G.world.ents.find(e => e.nid === b.nid && e.alive); if (e) window.__ad.hit(e.id, e.maxHp / 30); }, 100); }, boss);
  await until(B, b => !window.__ad.G.world.ents.some(e => e.nid === b.nid && e.alive), boss, `${boss.name} falls`, 15000); await until(C, b => !window.__ad.G.world.ents.some(e => e.nid === b.nid && e.alive), boss, 'for Cat too');
  for (const p of [B, C]) await until(p, n => window.__ad.G.log.some(l => l.msg.includes(n + ' falls')), boss.name, `${p.name} is told once, and paid`);
  await agree([B, C], 'after the boss');

  console.log('down and up');
  await all([B, C], () => { clearInterval(window.__bot); clearInterval(window.__finish); const G = window.__ad.G; for (const e of G.world.ents) if (e.kind === 'monster' && !e.puppet) e.ai = 'scripted'; [G.hero.x, G.hero.z] = G.floor.start; G.hero.x += G.share.run.slot; G.target = null; G.moveTo = null; });
  await C.page.evaluate(() => { window.__mortal = true; const G = window.__ad.G; G.hero.hp = 1; });
  await C.page.evaluate(async () => { const F = await import('/aisle-of-the-damned/js/fight.js'), G = window.__ad.G; F.C.slay(G.world, G.hero, null); });
  await until(B, () => window.__ad.G.nearest()?.kind === 'helpup', null, 'Bob can help Cat up'); await B.page.waitForTimeout(400); await shot(B, 'help'); await shot(C, 'down');
  await B.page.evaluate(() => { document.activeElement?.blur(); }); await B.page.keyboard.press('e');
  await B.page.waitForTimeout(500); const doing = await B.page.evaluate(() => { const G = window.__ad.G; return JSON.stringify({ casting: G.hero.casting?.ab.id, near: G.nearest()?.kind, alive: G.hero.alive, ui: G.ui, t: G.world.t }); });
  if (!await until(C, () => window.__ad.G.hero.alive && window.__ad.G.mode === 'dungeon', null, 'and she is up again', 14000)) console.log('       Bob, after the key: ' + doing + ', now: ' + await B.page.evaluate(() => { const G = window.__ad.G; return JSON.stringify({ casting: G.hero.casting?.ab.id, near: G.nearest()?.kind, t: G.world.t, msgs: G.share.run?.msgs.slice(-4), log: G.log.slice(-4).map(l => l.msg) }); }));
  await B.page.evaluate(() => window.__ad.G.leaveDungeon()); const back = (await look(B)); check(back.mode === 'field' && Math.hypot(back.hero[0] - home[0], back.hero[1] - home[1]) < 0.1, 'Bob is back where he stood when he took the card');
  await until(C, () => window.__ad.G.share.hosting && window.__ad.G.share.players.length === 1, null, 'Cat goes on alone');
  check(!errors.length, 'no page errors'); for (const e of [...new Set(errors)].slice(0, 12)) console.log('       ' + e);
} catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 3).join(' ')); for (const e of [...new Set(errors)].slice(0, 12)) console.log('       ' + e); }
await browser.close(); server.close();
console.log(`${ok} ok, ${bad} failed, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(bad ? 1 : 0);
