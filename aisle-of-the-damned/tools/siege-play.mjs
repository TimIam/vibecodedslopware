#!/usr/bin/env node
// The siege endgame played through in Chrome, offline (docs/SIEGE.md): portal, four zones, a keep's gate, guards, lord and flag, a warband,
// the Understock and a fall in it. Pictures go to --shots <dir> (keep them out of the repository).
//   node tools/siege-play.mjs [--shots dir] [--gfx soft|low|medium|high] [--gl swiftshader|metal] [--only play|shots] [--ruleset pve|pvp]
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const shots = path.resolve(opt('shots', path.join(os.tmpdir(), 'aotd-siege'))), only = opt('only', 'all'); fs.mkdirSync(shots, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const errors = []; let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, info); };
const gl = opt('gl', 'metal');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=' + gl, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  page.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 700)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 500)); });
  const ev = (f, a) => page.evaluate(f, a);
  const shot = async (n, look = null) => { await ev(look => { const G = window.__ad.G; let t = look && window.looks[look]?.(); if (t) window.__ad.camMode('third', Math.atan2(G.hero.x - t.x, G.hero.z - t.z), look === 'view' ? 0.12 : 0.05); else window.__ad.camMode('classic'); window.__ad.closeModals(); window.__ad.G.popup = null; for (let i = 0; i < 40; i++) window.__ad.frame(1 / 30); if (t) window.__ad.camMode('third', Math.atan2(G.hero.x - t.x, G.hero.z - t.z), look === 'view' ? 0.12 : 0.05); window.__ad.frame(1 / 60); }, look); await page.waitForTimeout(700); await page.screenshot({ path: path.join(shots, n + '.png'), timeout: 120000 }); };
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&seed=7&notutorial&frozen&gfx=${opt('gfx', 'medium')}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await ev(async r => { await window.__ad.newChar({ name: 'Tester', cls: 'bouncer', ruleset: r }); window.__ad.setLevel(25); window.__ad.closeModals(); }, opt('ruleset', 'pve'));
  await page.waitForTimeout(1500);
  // god: this is a tour of the rules, not of the player's skill
  await ev(async () => { const A = window.__ad, G = A.G, { topGear } = await import('./js/siege/admin.js'); G.char.equip = topGear(G.char.cls); G.rebuildHero();
    window.looks = { portal: () => G.siege.portal(), keep: () => G.siege.plan, gate: () => G.siege.plan.doors.gate, lord: () => G.world.ents.find(e => e.siegeLord && e.alive) || G.siege.plan.flag, flag: () => G.siege.plan.flag, raid: () => G.world.ents.find(e => e.raider && e.alive), boss: () => G.world.ents.find(e => e.monId === 'uo_end_founder'), view: () => window.lookAt }; window.god = () => { G.hero.hp = G.hero.maxHp; }; window.calm = () => { for (let k = 0; k < 8 && G.inCombat(); k++) { for (const e of G.world.ents) if (e.kind === 'monster' && !e.siegeDoor && !e.siegeLord && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) < 90) { e.alive = false; e.despawn = true; } const p = G.siege.portal(); if (p) { G.hero.x = p.x + Math.sin(p.rot || 0) * 4; G.hero.z = p.z + Math.cos(p.rot || 0) * 4; } G.target = null; window.run(2); } }; window.run = (s, f) => { for (let i = 0; i < s * 30; i++) { window.god(); f?.(); G.step(1 / 30); if (G.siege.done?.()) break; } }; });

  // ---- the portal
  let s = await ev(() => { const G = window.__ad.G; G.enter('field', { zone: 'middling_wood', at: [0, 605] }); const p = G.siege.portal(); G.hero.x = p.x + Math.sin(p.rot) * 8; G.hero.z = p.z + Math.cos(p.rot) * 8; window.run(1); return { p, near: G.nearest()?.id, it: G.interactables().some(i => i.id === 'siege:portal') }; });
  check('the portal stands in the Middling Wood', s.it, JSON.stringify(s)); await ev(() => { const G = window.__ad.G, p = G.siege.portal(); G.hero.x = p.x + Math.sin(p.rot) * 17; G.hero.z = p.z + Math.cos(p.rot) * 17; window.run(1); }); await shot('portal', 'portal');
  s = await ev(() => { const G = window.__ad.G, p = G.siege.portal(); G.hero.x = p.x + Math.sin(p.rot) * 4; G.hero.z = p.z + Math.cos(p.rot) * 4; G.interact('siege:portal'); window.__ad.frame(0.1); return { shut: G.siege.mayTravel('siege_depths'), ui: document.body.innerText.includes('Broiler Peaks') }; });
  check('its window opens', s.ui); check('the Understock is shut', s.shut.ok === false, s.shut.reason);
  await page.waitForTimeout(400); await page.screenshot({ path: path.join(shots, 'portal-window.png') });

  const zones = ['siege_broiler', 'siege_greens', 'siege_bestby', 'siege_freezer'];
  for (const [i, z] of zones.entries()) {
    s = await ev(z => { const G = window.__ad.G, p = G.siege.portal(); window.calm(); G.hero.x = p.x + Math.sin(p.rot || 0) * 4; G.hero.z = p.z + Math.cos(p.rot || 0) * 4; const t = performance.now(), r = G.siege.travel(z); const ms = performance.now() - t; window.run(1); return { r, z: G.zoneId, ms: Math.round(ms), at: [G.hero.x, G.hero.z], ents: G.world.ents.length }; }, z);
    check('through the portal to ' + z, s.r.ok && s.z === z, JSON.stringify(s)); await shot(z + '-arrival', 'portal');
    if (only !== 'play') {
      const views = await ev(() => { const G = window.__ad.G; return G.zone.siege.bosses.slice(0, 1).map(b => [b.x, b.z]).concat(G.zone.pois.filter(p => p.spot).slice(1, 3).map(p => p.spot)); });
      for (const [k, [x, y]] of views.entries()) { await ev(([x, z]) => { const G = window.__ad.G; G.hero.x = x + 14; G.hero.z = z + 14; window.lookAt = { x, z }; window.run(1.5); }, [x, y]); await shot(`${z}-view${k}`, 'view'); }
    }
    // the keep: before its gate, then the whole of it from above
    await ev(() => { const G = window.__ad.G, k = G.siege.plan; const g = k.doors.gate, d = 26; G.hero.x = g.x + Math.sin(k.rot) * d; G.hero.z = g.z + Math.cos(k.rot) * d; window.run(1); });
    await shot(z + '-keep', 'keep'); await ev(() => { const G = window.__ad.G, k = G.siege.plan, d = k.r + 75; G.hero.x = k.x + Math.sin(k.rot) * d; G.hero.z = k.z + Math.cos(k.rot) * d; window.run(1); }); await shot(z + '-keep-far', 'keep');
    if (only !== 'play') { const k = await ev(() => { const k = window.__ad.G.siege.plan; return { x: k.x, z: k.z, span: k.r * 2.6 }; }); await ev(k => window.__ad.overview(k.x, k.z, k.span), k); await shot(z + '-keep-above'); await ev(() => window.__ad.overview()); }
    if (i === 0 || only !== 'shots') {
      s = await ev(z => {
        const G = window.__ad.G, S = G.siege, k = S.plan, out = {}, st = () => S.state.keeps[z];
        const beat = (e, sec) => { for (let i = 0; i < sec * 30 && e.alive; i++) { window.god(); G.target = e; if (i % 30 === 0) G.attack?.(e); if (Math.hypot(e.x - G.hero.x, e.z - G.hero.z) > 3.2 && !e.siegeDoor) { G.hero.x = e.x + 1.5; G.hero.z = e.z; } G.step(1 / 30); } };
        const g = k.doors.gate, inn = k.doors.inner;
        const through = G.world.canStand(g.x, g.z); out.gateShut = !through;
        G.hero.x = g.x + Math.sin(k.rot) * 3; G.hero.z = g.z + Math.cos(k.rot) * 3;
        const hp0 = st().doors.gate.hp; S.attackDoor('gate'); window.run(12, () => { if (!G.target?.siegeDoor) S.attackDoor('gate'); }); out.gateHit = hp0 - st().doors.gate.hp;
        S.debug.setDoor(z, 'gate', 1500); window.run(12, () => { if (!G.target?.siegeDoor) S.attackDoor('gate'); }); out.gate = st().doors.gate.hp; out.gateOpen = G.world.canStand(g.x, g.z);
        S.debug.setDoor(z, 'inner', 1500); G.hero.x = inn.x + Math.sin(inn.rot) * 3; G.hero.z = inn.z + Math.cos(inn.rot) * 3; for (let t = 0; t < 12 && st().doors.inner.hp > 0; t++) { G.hero.x = inn.x + Math.sin(inn.rot) * 3; G.hero.z = inn.z + Math.cos(inn.rot) * 3; window.run(4, () => { if (!G.target?.siegeDoor) S.attackDoor('inner'); }); } out.inner = st().doors.inner.hp; out.at = Math.hypot(G.hero.x - inn.x, G.hero.z - inn.z); out.target = G.target?.name; out.auras = G.hero.auras.map(a => a.key || a.name); out.log = G.log.slice(-3).map(l => l.msg);
        const lord = G.world.ents.find(e => e.siegeLord && e.alive); out.lord = lord?.name; if (lord) { const l0 = st().lord.hp; G.hero.x = lord.x + 2; G.hero.z = lord.z; beat(lord, 12); out.lordHit = l0 - st().lord.hp; }
        window.lord = lord?.id; return out;
      }, z);
      check('the gate shuts the keep', s.gateShut); check('the gate takes damage', s.gateHit > 0, s.gateHit); check('the gate breaks and lets you in', s.gate <= 0 && s.gateOpen); check('the inner door breaks', s.inner <= 0, s.inner <= 0 ? '' : JSON.stringify(s)); check('the lord fights', s.lordHit > 0, `${s.lord} -${s.lordHit}`);
      await shot(z + '-lord', 'lord');
      s = await ev(z => {
        const G = window.__ad.G, S = G.siege, st = () => S.state.keeps[z]; let t = 0;
        while (st().lord.hp > 0 && t++ < 400) { const e = G.world.ents.find(e => e.siegeLord && e.alive); if (!e) break; G.hero.x = e.x + 1.8; G.hero.z = e.z; G.target = e; G.attack(e); window.run(1); }
        const dead = st().lord.hp <= 0;
        // a hit makes the flag slip (that is the rule): clear the hall and stand there again, as a player would
        let r, tries = 0;
        while (!st().owner && tries++ < 4) {
          for (const e of G.world.ents) if (e.kind === 'monster' && e.alive && Math.hypot(e.x - S.plan.flag.x, e.z - S.plan.flag.z) < 45) { e.hp = 0; e.alive = false; e.despawn = true; }
          G.hero.x = S.plan.flag.x + .8; G.hero.z = S.plan.flag.z; window.run(1); r = G.interact('siege:flag'); window.run(9.5);
        }
        return { dead, secs: t, r, tries, owner: st().owner, bonus: S.bonus(), log: G.log.slice(-4).map(l => l.msg) };
      }, z);
      check('the lord falls', s.dead, s.secs + ' s'); check('the keep is taken', !!s.owner, JSON.stringify(s)); await shot(z + '-taken', 'flag');
    } else await ev(z => window.__ad.G.siege.debug.setOwner(z, 'me'), z);
    if (i === 0 && opt('ruleset', 'pve') === 'pve') {
      s = await ev(z => { const G = window.__ad.G, S = G.siege; const r = S.startRaid(z), out = { r: r.ok, reason: r.reason }; window.run(60 * 2.4); const k = S.state.keeps[z]; out.raid = k.raid && { ...k.raid }; const b = S.raiders(); out.band = [...(b?.values?.() || b || [])].length; const e = G.world.ents.find(e => e.raider && e.alive); if (e) { const p = S.plan.doors.gate; out.dist = Math.hypot(e.x - p.x, e.z - p.z); G.hero.x = e.x + 9; G.hero.z = e.z + 9; } window.run(0.5); return out; }, z);
      check('a warband marches', s.r && s.band > 0, JSON.stringify(s)); await shot('raid', 'raid');
      s = await ev(z => { const G = window.__ad.G, S = G.siege, d0 = S.state.keeps[z].doors.gate.hp; const far = S.plan.flag; G.hero.x = far.x; G.hero.z = far.z; window.run(200); const k = S.state.keeps[z]; return { d0, d1: k.doors.gate.hp, inner: k.doors.inner.hp, raid: k.raid, owner: k.owner }; }, z);
      check('it breaks the doors when nobody stops it', s.d1 < s.d0, JSON.stringify(s)); await shot('raid-at-gate', 'gate');
      s = await ev(z => { const G = window.__ad.G, S = G.siege; let n = 0; for (let t = 0; t < 400 && S.state.keeps[z].raid; t++) { const e = G.world.ents.find(e => e.raider && e.alive); if (e) { G.F?.x; G.hero.x = e.x + 1.5; G.hero.z = e.z; e.hp = 1; G.target = e; G.attack(e); n++; } window.run(1); } const k = S.state.keeps[z]; return { n, raid: k.raid, owner: k.owner, log: G.log.slice(-3).map(l => l.msg) }; }, z);
      check('the warband is beaten and the keep stays', !s.raid && s.owner, JSON.stringify(s));
    }
  }

  // ---- down
  s = await ev(() => { const G = window.__ad.G, S = G.siege, p = S.portal(); window.calm(); G.hero.x = p.x + Math.sin(p.rot || 0) * 4; G.hero.z = p.z + Math.cos(p.rot || 0) * 4; window.run(0.1); const t = performance.now(), r = S.travel('siege_depths'); const ms = performance.now() - t; window.run(1); return { held: S.held(), r, z: G.zoneId, ms: Math.round(ms) }; });
  check('with four keeps held the Understock opens', s.r.ok && s.z === 'siege_depths', JSON.stringify(s)); await ev(() => { window.lookAt = { x: 0, z: 700 }; }); await shot('depths-arrival', 'view');
  s = await ev(() => { const G = window.__ad.G; G.interact('npc:siege_desk'); window.__ad.frame(0.1); return { npc: G.zone.npcs.map(n => n.id) }; }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(shots, 'merchant.png') });
  const rooms = await ev(() => { const seen = {}, out = []; for (const r of window.__ad.G.zone.siege.rooms) { const n = seen[r.wing] = (seen[r.wing] || 0) + 1; if (n <= 2 || r.id === 'top_floor') out.push({ id: r.id, wing: r.wing, x: r.x, z: r.z, r: r.r || Math.min(r.hw || 20, r.hd || 20) }); } return out; });
  if (only !== 'play') for (const r of rooms) { await ev(r => { const G = window.__ad.G, can = G.world.canStand; let x = r.x, z = r.z + r.r * .5; for (let k = 0; !can(x, z) && k < 80; k++) { const a = k * 2.4; x = r.x + Math.cos(a) * k * .4; z = r.z + Math.sin(a) * k * .4; } G.hero.x = x; G.hero.z = z; window.lookAt = { x: r.x, z: r.z - r.r }; window.run(1.5); }, r); await shot(`wing-${r.wing}-${r.id}`, 'view'); }
  s = await ev(() => { const G = window.__ad.G, c = G.zone.camps.find(c => c.members.some(m => m.def === 'uo_end_founder')), m = c.members[0]; G.hero.x = m.x + 9; G.hero.z = m.z + 9; window.run(2); const e = G.world.ents.find(e => e.monId === 'uo_end_founder'); G.target = e; return { name: e?.name, hp: e?.maxHp, boss: e?.boss, scale: e?.scale }; });
  check('the end boss is there', s.boss, JSON.stringify(s)); await shot('end-boss', 'boss');
  s = await ev(() => { const G = window.__ad.G, C = G.hero; G.hero.hp = 1; G.giveUp({ name: 'a test' }); G.step(1 / 30); return { mode: G.mode, zone: G.zoneId, ghost: !!G.char.ghost, alive: G.hero.alive, body: G.bodies().map(b => b.zone) }; });
  check('a fall down there puts you out by the portal, no ghost', s.zone === 'middling_wood' && !s.ghost && s.alive, JSON.stringify(s));
  check('no page errors', !errors.length, errors.slice(0, 6).join('\n'));
} catch (e) { bad++; console.log('CRASH', e.message.slice(0, 1500), errors.slice(0, 5)); }
await browser.close(); server.close();
console.log(bad ? `${bad} failed` : 'all passed', shots); process.exit(bad ? 1 : 0);
