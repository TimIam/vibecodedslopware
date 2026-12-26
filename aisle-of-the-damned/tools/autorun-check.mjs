// Auto-run in the real game with a real mouse and keyboard, headless (js/autorun.js, the quest arrow's card in js/main.js).
//   node tools/autorun-check.mjs [--shots <dir>]
// In each camera: a click on the card runs the hero to the rats of a quest and stops with one in the picture. Also the
// tooltip and the hover, a second click, Escape (which does not open the menu as well), a key, Enter on the focused
// card (which does not open the chat), the caret that folds it, the giver of a quest, the phone layout, a road to the next zone, and a dungeon.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { open, sleep } from './cam-page.mjs';
const a = process.argv.slice(2), i = a.indexOf('--shots'), dir = path.resolve(i < 0 ? path.join(os.tmpdir(), 'aotd-autorun') : a[i + 1]); fs.mkdirSync(dir, { recursive: true });
let bad = 0, n = 0; const ok = (c, name, more = '') => { n++; if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', name, more); };
const S = await open({ size: '1280x720', level: 3 }), { p } = S;
const shot = (name, clip) => p.screenshot({ path: path.join(dir, name + '.png'), ...(clip && { clip }) });
const state = () => p.evaluate(() => { const A = __ad, h = A.G.hero, t = A.arrow(), c = document.querySelector('#questarrow'), sc = t && A.project(t.x, 0.6, t.z); return { on: A.auto.on, running: c.classList.contains('running'), x: h.x, z: h.z, yaw: A.rig.yaw, t: t && { x: t.x, z: t.z, label: t.label, spot: t.spot }, d: t ? Math.hypot(t.x - h.x, t.z - h.z) : null, at: sc && sc.map(Number), dist: c.querySelector('.qa-dist').textContent, title: c.querySelector('.qa-go').title, log: A.G.log.at(-1)?.msg }; });
const card = async () => { const b = await p.locator('#questarrow').boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; };
const click = async () => { const c = await card(); await p.mouse.click(c.x, c.y); await sleep(150); };
const until = async (f, ms) => { const t0 = Date.now(); let s; do { await sleep(150); s = await state(); if (f(s)) return s; } while (Date.now() - t0 < ms); return s; };
// about 60 m from the nearest rat, with nothing awake on the way that bites
const place = off => p.evaluate(off => {
  const A = __ad, G = A.G, h = G.hero, cs = G.world.canStand, m = G.zone.camps.flatMap(c => c.members.map(m => ({ ...m, camp: c }))).filter(m => m.def === 'weevil_rat')[0];
  for (let k = 0; k < 48; k++) { const q = off + k * 0.131, x = m.x + Math.cos(q) * 60, z = m.z + Math.sin(q) * 60; if (cs(x, z)) { h.x = x; h.z = z; break; } }
  h.hp = h.maxHp; G.moveTo = null; for (const e of G.world.ents) if (e.kind === 'monster') { e.aggroR = 0.01; e.autoTarget = null; } A.render(); A.closeModals();
}, off);
await S.go('furrowfield'); await p.evaluate(() => { __ad.freeze(false); });
const accepted = await p.evaluate(async () => { const { QUESTS } = await import('/aisle-of-the-damned/js/world.js'), q = QUESTS.find(q => q.title === 'Weevils in the Rye'); __ad.accept(q.id); __ad.G.char.flags.questPin = q.id; return !!__ad.G.char.quests.active[q.id]; }); ok(accepted, 'quest accepted');
await p.evaluate(() => { __ad.auto && setInterval(() => { for (const e of __ad.G.world.ents) if (e.kind === 'monster') e.aggroR = 0.01; }, 100); });      // (this is about the way there, not the fight)
for (const [k, mode] of ['classic', 'third', 'first'].entries()) {
  await place(k * 1.9); await p.evaluate(m => __ad.camMode(m), mode); await p.mouse.move(640, 500); await sleep(900);
  const s0 = await state(), c = await card(), clip = { x: c.b.x - 30, y: Math.max(0, c.b.y - 12), width: c.b.width + 60, height: c.b.height + 30 };
  ok(/Weevil/.test(s0.t?.label), `${mode}: the arrow points at a rat`, `${s0.t?.label} ${s0.d?.toFixed(0)} m`);
  if (!k) { await shot('card-idle', clip); await p.mouse.move(c.x, c.y); await sleep(250); await shot('card-hover', clip); ok(s0.title === 'Click to run there', 'tooltip', s0.title); }
  await click(); const s1 = await state(); ok(s1.on && s1.running, `${mode}: running after a click`, s1.dist);
  await sleep(1200); await shot(`${mode}-running`); if (!k) { await p.mouse.move(640, 500); await sleep(200); await shot('card-running', clip); }
  const s2 = await until(s => !s.on, 40000); await sleep(1300); const s3 = await state();
  ok(!s2.on && /in sight/.test(s2.log), `${mode}: stopped with a word`, s2.log); ok(s3.d <= 20 && s3.d > 2, `${mode}: near it`, `${s3.d.toFixed(1)} m`);
  ok(s3.at[0] > 0 && s3.at[0] < 1280 && s3.at[1] > 0 && s3.at[1] < 720, `${mode}: in the picture`, s3.at.slice(0, 2).map(Math.round).join()); await shot(`${mode}-arrived`);
}
await p.evaluate(() => __ad.camMode('classic'));
const go = async () => { await place(0); await sleep(700); await click(); await sleep(500); return (await state()).on; };
ok(await go(), 'runs again'); await click(); ok(!(await state()).on, 'a second click stops it');
// the ~ key: keeps running (js/forward.js), in each camera
for (const mode of ['classic', 'third', 'first']) {
  await p.mouse.move(640, 500); await place(0); await p.evaluate(m => __ad.camMode(m), mode); await sleep(700); const f0 = await state();
  await p.keyboard.press('Backquote'); await sleep(1200); const f1 = await state(); ok(Math.hypot(f1.x - f0.x, f1.z - f0.z) > 3 && !f1.on, mode + ': ~ keeps running', Math.hypot(f1.x - f0.x, f1.z - f0.z).toFixed(1) + ' m');
  await p.keyboard.press('1'); await sleep(500); const f2 = await state(); ok(Math.hypot(f2.x - f1.x, f2.z - f1.z) > 1, mode + ': a skill does not stop it');
  await p.keyboard.press(mode === 'third' ? 's' : mode === 'first' ? 'Escape' : 'Shift+Backquote'); await sleep(250); const f3 = await state(); await sleep(400); const f4 = await state(); ok(Math.hypot(f4.x - f3.x, f4.z - f3.z) < 0.2, mode + ': and stops');
}
await p.evaluate(() => { __ad.camMode('classic'); __ad.closeModals(); });
ok(await go(), 'runs again'); await p.keyboard.press('Escape'); await sleep(150); ok(!(await state()).on && !await p.evaluate(() => __ad.ui.UI.Menu.sysOpen()), 'Escape stops it, no menu');
ok(await go(), 'runs again'); await p.keyboard.down('w'); await sleep(200); await p.keyboard.up('w'); ok(!(await state()).on, 'a walking key stops it');
ok(await go(), 'runs again'); await p.mouse.click(500, 420); await sleep(200); ok(!(await state()).on, 'a click on the ground stops it');
await place(0); await sleep(600); await p.focus('#questarrow .qa-go'); await p.keyboard.press('Enter'); await sleep(300); ok((await state()).on && !await p.evaluate(() => document.activeElement?.matches('input')), 'Enter on the card runs, no chat');
await p.evaluate(() => { __ad.auto.stop(); document.activeElement.blur(); __ad.G.char.flags.questPin = null; const g = __ad.G; g.char.quests.active = {}; });
await p.evaluate(() => { const A = __ad, G = A.G, n = G.interactables().find(o => o.npc); for (let k = 0; k < 40; k++) { const x = n.x + Math.cos(k * 0.4) * 24, z = n.z + Math.sin(k * 0.4) * 24; if (G.world.canStand(x, z)) { G.hero.x = x; G.hero.z = z; break; } } A.render(); });
await sleep(800); const g0 = await state(); await click(); const g1 = await until(s => !s.on, 30000); ok(g0.t?.spot === 'npc' && /reached/.test(g1.log), 'a quest giver: up to them', `${g0.t?.label}: ${g1.log} ${await p.evaluate(() => __ad.nearest()?.label)}`); await shot('giver-arrived');
await p.setViewportSize({ width: 390, height: 844 }); await place(0); await sleep(900); await click(); await sleep(300); ok((await state()).on, 'phone size: a tap runs'); await shot('phone-running'); await p.evaluate(() => __ad.auto.stop()); await p.setViewportSize({ width: 1280, height: 720 }); await sleep(500);
{ const small = () => p.evaluate(() => { const q = document.querySelector('#questarrow'); return !q.classList.contains('hidden') && q.classList.contains('small') && q.offsetWidth; }), near = async name => { const { b } = await card(); await shot(name, { x: Math.max(0, b.x - 40), y: Math.max(0, b.y - 12), width: 420, height: 90 }); };
  await place(0); await sleep(700); await near('card-open'); await p.locator('#questarrow .qa-x').click(); await sleep(400); const w = await small(); ok(w && w < 150 && !(await state()).on, 'the caret folds the card, and it stays', w); await near('card-small');
  await click(); await sleep(400); ok((await state()).on, 'the folded card still runs'); await near('card-small-running'); await p.evaluate(() => __ad.auto.stop());
  await p.locator('#questarrow .qa-x').click(); await sleep(300); ok(!(await small()) && await p.locator('#questarrow').isVisible(), 'and opens it again'); }
await p.evaluate(() => { __ad.ui.prefs.set('questArrow', true); });
// a quest in another zone: takes the road there and runs on
const zones = await p.evaluate(async () => { const W = await import('/aisle-of-the-damned/js/world.js'); return W.ZONE.furrowfield.neighbors.map(n => n.zone); });
await p.evaluate(async z => { const { QUESTS } = await import('/aisle-of-the-damned/js/world.js'); const A = __ad, id = QUESTS.find(q => q.title === 'Weevils in the Rye').id; A.accept(id); A.G.char.flags.questPin = id; A.teleport('field', { zone: z }); A.closeModals(); }, zones[0]);
await sleep(2500); await p.evaluate(() => { const A = __ad, G = A.G, t = A.arrow(), l = Math.hypot(t.x, t.z); for (let r = 26; r > 6; r -= 2) { const x = t.x - t.x / l * r, z = t.z - t.z / l * r; if (G.world.canStand(x, z)) { G.hero.x = x; G.hero.z = z; break; } } A.render(); }); await sleep(700);
const r0 = await p.evaluate(() => ({ via: __ad.arrow()?.via, zone: __ad.G.zoneId })); await click();
let zone = r0.zone; for (let k = 0; k < 100 && zone === r0.zone; k++) { await sleep(200); zone = await p.evaluate(() => __ad.G.zoneId); }
const at0 = await state(); await sleep(3500); const at1 = await state(); ok(r0.via && zone === r0.via.to, 'takes the road out', `${r0.zone} -> ${zone}`); ok(at1.on && Math.hypot(at1.x - at0.x, at1.z - at0.z) > 8, 'and runs on in the next zone', at1.log); await shot('next-zone');
await p.evaluate(() => __ad.auto.stop());
// a dungeon with jobs: the arrow leads through the rooms (its monsters sent away: this is about the way)
await S.go('dungeon:dun_root_cellar'); await p.evaluate(() => { const G = __ad.G; for (const e of G.world.ents) if (e.kind === 'monster') e.alive = false; __ad.freeze(false); }); await sleep(800);
const d0 = await state(); if (await p.evaluate(() => !document.querySelector('#questarrow').classList.contains('hidden'))) { await click(); const on = (await state()).on; await sleep(3000); await shot('dungeon-running'); const d1 = await until(s => !s.on, 45000); ok(on && !d1.on && Math.hypot(d1.x - d0.x, d1.z - d0.z) > 5 && /in sight|reached/.test(d1.log), 'dungeon: runs to the job', d1.log); await shot('dungeon-arrived'); } else console.log('     (no jobs in this dungeon for this hero)');
ok(!S.bad(), 'no page errors', S.log.join(' | ').slice(0, 600)); console.log(`${n - bad}/${n} passed; shots in ${dir}`); await S.close(); process.exit(bad ? 1 : 0);
