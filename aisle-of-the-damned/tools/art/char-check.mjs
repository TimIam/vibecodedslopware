#!/usr/bin/env node
// Checks for the character pass, in the real game (headless Chrome):
//   - a DoT tick does not make the target flinch, a direct blow does
//   - each class skill plays its own attack (not the basic swing)
//   - gear: the equip map shows / hides the helmet, shoulders and signature weapons, and hangs kit weapons
//   - race: a hero of another race loads its own model
//   - the camera: default zoom, wheel range, the shop and a boss frame still fit
//   - a shop customer carries what it picked in its hands
// Round 3:
//   - looks: the wire format round-trips, another client's hero shows the gear it sent (two pages on one server),
//     a group member and the duel bot wear a kit, an old client (no look) is still the full class kit
//   - staff and customers come in every race, mostly the home race in a capital; the trench coat has no race
//   - trim: the rarities differ on every armour slot and the bands on the models are wide
//   - a new character carries its class's signature weapons; the plate classes keep their own shoulder plates
//   - name labels sit on each race's own head
//   - the auditor's and the mender's skills are all different poses, with their own props
//
//   node aisle-of-the-damned/tools/art/char-check.mjs        exit 1 on a failed check or a page error
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const game = path.resolve(here, '..', '..'), root = path.resolve(game, '..');
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(root, u);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/aisle-of-the-damned/`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
let code = 0;
const check = (name, ok, info = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!ok) code = 1; };
try {
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  page.on('pageerror', e => { console.log('PAGEERROR', String(e.message || e).slice(0, 600)); code = 1; });
  page.on('console', m => { if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(m.text())) { console.log('CONSOLE', m.text().slice(0, 300)); code = 1; } });
  const ev = (fn, a) => page.evaluate(fn, a);
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await ev(() => window.__ad.newChar({ cls: 'butcher', race: 'tuskling', name: 'Checker' }));
  await page.waitForFunction(() => window.__ad.G.mode !== 'title' && window.__ad.heroObj()?.userData.char, null, { timeout: 30000 });
  await ev(() => { window.__ad.closeModals(); window.__ad.setLevel(20); });

  // ---- race model
  const model = await ev(() => ({ loaded: window.__ad.models.loaded.filter(n => /__/.test(n)), parts: Object.keys(window.__ad.heroObj().userData.char.parts) }));
  check('a tuskling butcher loads its own model', model.loaded.includes('hero_butcher__tuskling'), JSON.stringify(model.loaded));

  // ---- camera
  const cam = await ev(() => { const A = window.__ad; A.render(); const c = A.camera(); return { zoom: c.zoom, view: c.view, px: (() => { const h = A.G.hero, o = A.heroObj(); const a = A.project(h.x, 0, h.z), b = A.project(h.x, o.userData.char.height(), h.z); return Math.round(Math.hypot(a[0] - b[0], a[1] - b[1])); })() }; });
  check('default camera: the hero is 85-130 px tall at 900p', cam.px >= 85 && cam.px <= 130, JSON.stringify(cam));
  await page.mouse.move(800, 450);
  for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 100);
  await page.waitForTimeout(700);
  const out = await ev(() => window.__ad.camera().view);
  for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -100);
  await page.waitForTimeout(700);
  const inn = await ev(() => window.__ad.camera().view);
  check('the wheel zooms between a wide and a close view', out > 26 && out < 30 && inn > 6 && inn < 8, `out ${out} m, in ${inn} m`);
  await ev(() => window.__ad.rig.setZoom(1.7, true));

  // ---- gear
  const gear = await ev(async () => {
    const A = window.__ad, c = A.heroObj().userData.char, vis = p => (c.parts[p] || []).some(m => m.visible);
    const snap = () => ({ hat: vis('p_hat'), helm: vis('p_helm'), shoulders: vis('p_shoulders'), sig: vis('p_prop_main'), kit: Object.keys(c.kitOn), R: c.style.R });
    A.dress('none'); A.step(50); const starter = snap();
    A.dress('epic'); A.step(50); const epic = snap();
    delete A.G.char.equip.main_hand; A.step(50); const unarmed = snap();
    A.dress('rare'); A.step(50);
    return { starter, epic, unarmed };
  });
  check('starter kit: the class hat, no helmet, the signature weapon (a plate class keeps its own shoulder plates)', gear.starter.hat && !gear.starter.helm && gear.starter.shoulders && gear.starter.sig, JSON.stringify(gear.starter));
  check('a full set: helmet and shoulders on, hat off', !gear.epic.hat && gear.epic.helm && gear.epic.shoulders && (gear.epic.sig || gear.epic.kit.includes('main_hand')), JSON.stringify(gear.epic));
  check('no weapon equipped: empty hands', !gear.unarmed.sig && gear.unarmed.R === 'free', JSON.stringify(gear.unarmed));
  await ev(() => window.__ad.newChar({ cls: 'bouncer', race: 'hearthfolk', name: 'Checker' }));
  await page.waitForFunction(() => window.__ad.heroObj()?.userData.char && window.__ad.G.char.cls === 'bouncer', null, { timeout: 30000 });
  await ev(() => { window.__ad.closeModals(); window.__ad.setLevel(20); });
  await page.waitForTimeout(1500);
  const fresh = await ev(() => { const A = window.__ad; A.step(100); const c = A.heroObj().userData.char; return { equip: A.G.char.equip.main_hand?.base, kit: Object.keys(c.kitOn), sig: (c.parts.p_prop_main || []).some(m => m.visible), shield: (c.parts.p_prop_off || []).some(m => m.visible), shoulders: (c.parts.p_shoulders || []).some(m => m.visible) }; });
  check('a new bouncer starts with its club and tower shield and its own shoulder plates', fresh.equip === 'mace' && fresh.sig && fresh.shield && fresh.shoulders && !fresh.kit.length, JSON.stringify(fresh));
  await ev(() => window.__ad.dress('rare', 20, ['main_hand']));      // the first main-hand type of the class: a sword
  await page.waitForFunction(() => { const A = window.__ad; A.step(34); return !!A.heroObj()?.userData.char?.kitOn.main_hand; }, null, { timeout: 30000 }).catch(() => {});      // the kit file itself, however long it takes
  const kit = await ev(() => { const A = window.__ad; A.step(100); const c = A.heroObj().userData.char; return { equip: A.G.char.equip.main_hand?.base, kit: Object.keys(c.kitOn), sig: (c.parts.p_prop_main || []).some(m => m.visible), shield: (c.parts.p_prop_off || []).some(m => m.visible) }; });
  check('a bouncer with a sword (not its signature club): a kit sword in the hand, the club hidden, the tower shield shown', kit.equip === 'sword' && kit.kit.includes('main_hand') && !kit.sig && kit.shield, JSON.stringify(kit));

  // ---- round 3: pure parts (the look on the wire, starter kits, which race a townsperson is)
  const pure = await ev(async () => {
    const A = window.__ad, Net = A.net, C = await import('/aisle-of-the-damned/js/chars.js'), Gm = await import('/aisle-of-the-damned/js/game.js'), M = await import('/aisle-of-the-damned/js/models.js');
    const eq = A.G.char.equip, code = Net.encodeLook(eq), back = Net.decodeLook(code);
    const same = Object.keys(back).every(s => eq[s] && back[s].rarity === eq[s].rarity) && ['main_hand', 'off_hand'].every(s => back[s] && back[s].base === eq[s].base) && ['head', 'shoulders', 'chest', 'hands', 'waist', 'legs', 'feet', 'main_hand', 'off_hand'].every(s => !!eq[s] === !!back[s]);
    const starters = {};
    for (const cls of Object.keys(A.G.classes)) { const ch = Gm.newCharacter({ name: 'New ' + cls, race: 'hearthfolk', cls, ruleset: 'pve' }), want = C.classLook(cls, 0); starters[cls] = Object.keys(want).filter(s => s !== 'chest' && ch.equip[s]?.base !== want[s].base).map(s => `${s}: ${ch.equip[s]?.base} not ${want[s].base}`); }
    let home = 0; const mix = {};
    for (let i = 0; i < 400; i++) { if (C.npcRace('npc:' + i, 'tuskling') === 'tuskling') home++; const r = C.npcRace('npc:' + i, null); mix[r] = (mix[r] || 0) + 1; }
    return { code, same, bad: [undefined, 'xx', 42, '?'.repeat(15), '-------r-------', '--------s------'].map(Net.decodeLook), empty: Net.encodeLook(null),
      emptyOutfit: Net.decodeLook('-'.repeat(15)), starters, home: home / 400, mix,
      files: [M.heroFile('staff_guard', 'tuskling'), M.heroFile('customer_villager', 'glimmerfae'), M.heroFile('customer_disguised', 'mosskin'), M.heroFile('hero_hexer', 'hearthfolk'), M.heroFile('mon_rat', 'mosskin')] };
  });
  check('a look goes over the wire in 15 characters and comes back the same', pure.code.length === 15 && pure.same, pure.code);
  check('no look, or a damaged one, decodes to nothing (the full class kit, as before)', pure.bad.every(x => x === null) && pure.empty === '', JSON.stringify(pure.bad));
  check('an intentionally empty outfit stays empty', pure.emptyOutfit && !Object.keys(pure.emptyOutfit).length);
  check('every class starts with its signature weapon types', Object.values(pure.starters).every(x => !x.length), JSON.stringify(Object.fromEntries(Object.entries(pure.starters).filter(([, v]) => v.length))));
  check('townsfolk: about three in four are the home race in a capital, an even mix elsewhere', pure.home > 0.68 && pure.home < 0.88 && Object.keys(pure.mix).length === 5 && Object.values(pure.mix).every(n => n > 40 && n < 130), `home ${pure.home} mix ${JSON.stringify(pure.mix)}`);
  check('staff and customers have a model per race; the trench coat and monsters do not', pure.files.join() === 'staff_guard__tuskling,customer_villager__glimmerfae,customer_disguised,hero_hexer,mon_rat', pure.files.join());

  // ---- round 3: trim. Each rarity styles every armour slot differently, and the bands on the model are wide.
  const trim = await ev(() => {
    const A = window.__ad, c = A.heroObj().userData.char, out = { rar: {}, span: {} };
    const REG = ['none', 'chest', 'legs', 'feet', 'hands', 'waist', 'head', 'shoulders'];
    for (const r of ['common', 'uncommon', 'rare', 'epic', 'legendary']) { A.dress(r); A.step(34); out.rar[r] = REG.slice(1).map(k => { const i = REG.indexOf(k), a = c.unis[0].a.value[i], b = c.unis[0].b.value[i]; return [a.x, a.y, a.z, a.w, b.z].map(v => +v.toFixed(2)).join(); }); }
    const lo = {}, hi = {}, n = {};
    A.heroObj().traverse(m => {
      if (!m.isMesh || !m.geometry.attributes.uv || !m.skeleton || /^p_(skill|prop)_/.test(m.name)) return;
      const uv = m.geometry.attributes.uv, p = m.geometry.attributes.position;
      for (let i = 0; i < uv.count; i++) { if (uv.getY(i) > 0.5) continue; const k = REG[Math.floor(uv.getX(i) * 16)]; if (!k) continue; const y = p.getY(i); n[k] = (n[k] || 0) + 1; lo[k] = Math.min(lo[k] ?? 9, y); hi[k] = Math.max(hi[k] ?? -9, y); }
    });
    for (const k of REG.slice(1)) out.span[k] = n[k] ? +(hi[k] - lo[k]).toFixed(3) : 0;
    out.n = n;
    return out;
  });
  const lit = r => trim.rar[r].every(s => { const v = s.split(',').map(Number); return v[3] >= 0.9 && v[4] > 0.05; });
  check('uncommon, rare, epic and legendary each colour and light the trim of every armour slot, each its own colour', ['uncommon', 'rare', 'epic', 'legendary'].every(lit) && new Set(['common', 'uncommon', 'rare', 'epic', 'legendary'].map(r => trim.rar[r][0])).size === 5, JSON.stringify(trim.rar.epic[0]));
  check('the trim bands on the model are wide: belt, helmet, shoulders, chest, boots', trim.span.waist >= 0.06 && trim.span.head >= 0.06 && trim.span.shoulders >= 0.05 && trim.span.chest >= 0.06 && trim.span.feet >= 0.06, JSON.stringify(trim.span));

  // ---- round 3: people standing in town (the path every other player takes). Names sit on each race's own head.
  await ev(() => { const A = window.__ad; A.teleport('town'); A.closeModals(); });
  await page.waitForTimeout(500);
  const crowd = await ev(async () => {
    const A = window.__ad, G = A.G, C = await import('/aisle-of-the-damned/js/chars.js');
    A.step(100); A.freeze(true);
    G.hero.x = 3; G.hero.z = 6;
    const RX = Math.SQRT1_2, races = ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'];
    const rare = C.classLook('greeter', 2, 5);
    G.others = [...races, 'old client'].map((r, i) => ({ id: 'T' + i, name: r, cls: 'greeter', race: i < 5 ? r : 'hearthfolk', look: i < 5 ? rare : null, x: 3 + (i - 2.5) * 2.6 * RX - 2 * RX, z: 6 - (i - 2.5) * 2.6 * RX - 2 * RX, face: Math.PI / 4, zone: 'town' }));
    A.render();
    return races;
  });
  await page.waitForFunction(() => { const A = window.__ad; return A.G.others.length === 6 && A.G.others.every(o => A.objOf('o' + o.id)?.userData.char); }, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const heads = await ev(() => {
    const A = window.__ad; A.render();
    return A.G.others.map(o => { const g = A.objOf('o' + o.id), c = g.userData.char, top = A.project(o.x, c.height(), o.z), d = A.ui.labels.get('o' + o.id);
      return { race: o.name, h: +c.height().toFixed(2), gap: Math.round(top[1] - d._y), on: d._on, kit: c.lookSig === 'kit', helm: (c.parts.p_helm || []).some(m => m.visible), hat: (c.parts.p_hat || []).some(m => m.visible) }; });
  });
  const byRace = Object.fromEntries(heads.map(h => [h.race, h]));
  check('a glimmerfae and a brassborn stand shorter than a hearthfolk, a tuskling taller', byRace.glimmerfae.h < byRace.hearthfolk.h - 0.25 && byRace.brassborn.h < byRace.hearthfolk.h - 0.15 && byRace.tuskling.h > byRace.hearthfolk.h, JSON.stringify(heads.map(h => `${h.race} ${h.h} m`)));
  check('every name label sits just above its own head (4-40 px), whatever the race', heads.every(h => h.on && h.gap >= 4 && h.gap <= 40), JSON.stringify(heads.map(h => `${h.race} ${h.gap} px`)));
  check('another player with no look is the full class kit; one with a look wears it (helmet on)', byRace['old client'].kit && !byRace['old client'].helm && byRace['old client'].hat && !byRace.mosskin.kit && byRace.tuskling.helm && byRace.hearthfolk.helm, JSON.stringify(heads.map(h => `${h.race} kit:${h.kit} helm:${h.helm}`)));

  // ---- round 3: the auditor's and the mender's skills: every one its own pose, with its own prop
  const skills = {};
  for (const cls of ['auditor', 'mender']) {
    const ab = await ev(c => window.__ad.G.classes[c].abilities.map(a => ({ id: a.id, cast: !!a.cast })), cls);
    const states = [{ name: 'basic', pose: { atk: 0.3 } }];
    for (const a of ab) { if (a.cast) states.push({ name: a.id + ' cast', pose: { cast: true, castAbility: a.id } }); states.push({ name: a.id, pose: { atk: 0.46, ability: a.id } }); }      // past the strike, before anything thrown is let go
    await ev(([cls, states]) => { const A = window.__ad, G = A.G, RX = Math.SQRT1_2; G.others = states.map((s, i) => ({ id: cls + i, name: s.name, cls, race: 'hearthfolk', look: null, x: 3 + (i - 5) * 2.4 * RX - 2 * RX, z: 6 - (i - 5) * 2.4 * RX - 2 * RX, face: Math.PI / 4, zone: 'town', pose: s.pose })); A.render(); }, [cls, states]);
    await page.waitForFunction(() => { const A = window.__ad; return A.G.others.every(o => A.objOf('o' + o.id)?.userData.char); }, null, { timeout: 30000 });
    await ev(() => { const A = window.__ad; for (const o of A.G.others) A.objOf('o' + o.id).userData.char.force = { speed: 0, ...o.pose }; });
    await page.waitForTimeout(900);
    skills[cls] = await ev(() => {
      const A = window.__ad; A.render();
      return A.G.others.map(o => { const g = A.objOf('o' + o.id), c = g.userData.char, v = [];
        for (const b of ['hand_L', 'hand_R', 'head']) { const n = g.getObjectByName(b); n.updateWorldMatrix(true, false); const e = n.matrixWorld.elements; v.push(e[12] - g.position.x, e[13], e[14] - g.position.z); }
        return { name: o.name, v, prop: Object.keys(c.parts).filter(p => /^p_skill_/.test(p) && c.parts[p].some(m => m.visible)).map(p => p.slice(8)).join(), main: (c.parts.p_prop_main || []).some(m => m.visible) }; });
    });
  }
  await ev(() => { const A = window.__ad; A.G.others = []; A.freeze(false); });
  for (const cls of ['auditor', 'mender']) {
    const S = skills[cls]; let worst = 9, pair = '';
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { let d = 0; for (let k = 0; k < 9; k++) d = Math.max(d, Math.abs(S[i].v[k] - S[j].v[k])); if (d < worst) { worst = d; pair = S[i].name + ' / ' + S[j].name; } }
    check(`${cls}: the basic attack, every skill and every cast are different poses (a hand or the head moves 15 cm or more)`, worst >= 0.15, `closest: ${pair} ${worst.toFixed(2)} m`);
  }
  const propOf = (cls, name) => skills[cls].find(s => s.name === name) || {};
  check('auditor props: the stamp replaces the pen for Compound Interest, the bill unrolls for Itemized Bill, none otherwise', propOf('auditor', 'compound_interest').prop === 'stamp' && !propOf('auditor', 'compound_interest').main && propOf('auditor', 'itemized_bill').prop === 'bill' && propOf('auditor', 'objection').prop === '' && propOf('auditor', 'objection').main, JSON.stringify(skills.auditor.map(s => `${s.name}:${s.prop || '-'}`)));
  check('mender props: lunchbox, apple, jam jar, spray bottle, family pack, each with its own skill', propOf('mender', 'basic').prop === 'lunchbox' && propOf('mender', 'quick_bite').prop === 'snack' && propOf('mender', 'sticky_floor').prop === 'jar' && propOf('mender', 'sanitize').prop === 'spray' && propOf('mender', 'family_pack cast').prop === 'pack' && propOf('mender', 'snack_break').prop === '', JSON.stringify(skills.mender.map(s => `${s.name}:${s.prop || '-'}`)));

  // ---- round 3: a group member wears its own kit in the field, the duel bot one for its level
  const ally = await ev(async () => {
    const A = window.__ad, G = A.G;
    A.step(1500);
    const o = G.others.find(x => x.look) || G.others[0];
    G.invite(o); A.teleport('field'); A.closeModals(); A.step(300);
    const e = G.world.ents.find(x => x.kind === 'ally');
    return e ? { id: e.id, cls: e.cls, sent: Object.keys(o.look || {}).length, race: o.race } : null;
  });
  await page.waitForFunction(id => window.__ad.objOf('e' + id)?.userData.char, ally?.id, { timeout: 30000 });
  const allyLook = await ev(id => { const A = window.__ad; A.step(100); const g = A.objOf('e' + id), c = g.userData.char, l = g.userData.look; return { slots: l ? Object.keys(l).length : 0, kit: c.lookSig === 'kit', raced: A.models.loaded.filter(n => n.startsWith('hero_') && n.includes('__')) }; }, ally.id);
  check('a group member shows the gear it was seen in (its own race too), not the default kit', allyLook.slots >= 3 && !allyLook.kit && allyLook.raced.includes(`hero_${ally.cls}__${ally.race}`), JSON.stringify({ ally, allyLook }));
  await ev(() => { const A = window.__ad; A.G.leaveParty?.(A.G.party.find(p => !p.me)?.id); });

  // ---- skills play their own attack; DoT ticks do not flinch
  await ev(() => window.__ad.teleport('duel'));
  await page.waitForFunction(() => { const A = window.__ad, b = A.G.duel?.bot; return b && A.objOf('e' + b.id)?.userData.char; }, null, { timeout: 30000 });
  const fight = await ev(() => {
    const A = window.__ad, G = A.G, bot = G.duel.bot, bc = A.objOf('e' + bot.id).userData.char, hc = A.heroObj().userData.char;
    const out = { skills: [], botLook: Object.keys(A.objOf('e' + bot.id).userData.look || {}), botKit: bc.lookSig };
    A.heal(); A.step(400);
    bc.hit = 1; hc.atk = 1;
    A.hit(bot.id, 5); A.step(34);                 // __ad.hit deals indirect damage (a DoT tick)
    out.dotFlinch = bc.hit < 1;
    G.hero.x = bot.x + 1.5; G.hero.z = bot.z; G.target = bot;
    for (let i = 0; i < 6; i++) {
      A.heal(); for (const k of Object.keys(G.hero.cooldowns)) G.hero.cooldowns[k] = 0; G.hero.gcdUntil = 0;
      hc.atk = 1; hc.atkStyle = null; bc.hit = 1;
      const ab = G.hero.abilities[i]; if (!ab) continue;
      G.hero.x = bot.x + 1.5; G.hero.z = bot.z;
      A.cast(i); A.step(34);
      out.skills.push({ id: ab.id, dur: +hc.atkDur.toFixed(2), started: hc.atk < 1, botFlinch: bc.hit < 1, dmg: !!ab.damage });
      A.step(900);
    }
    return out;
  });
  check('a DoT tick does not flinch the target', fight.dotFlinch === false, JSON.stringify(fight.dotFlinch));
  check('the duel bot wears a kit for its level (weapons and armour, not the default)', fight.botLook.includes('main_hand') && fight.botLook.includes('chest') && fight.botKit !== 'kit', JSON.stringify(fight.botLook));
  const started = fight.skills.filter(s => s.started), durs = new Set(started.map(s => s.dur));
  check('skills that could be used started an attack', started.length >= 3, JSON.stringify(fight.skills.map(s => `${s.id}:${s.started ? s.dur : '-'}`)));
  check('skills are not all the basic swing (several different timings)', durs.size >= 3, [...durs].join(' '));
  check('a direct skill hit flinches the target', fight.skills.some(s => s.dmg && s.botFlinch), JSON.stringify(fight.skills.filter(s => s.dmg).map(s => `${s.id}:${s.botFlinch}`)));

  // ---- shop: the room is framed whole; a customer holds what it picked in its hands
  await ev(() => { const A = window.__ad; A.teleport('shop'); A.closeModals(); });
  await page.waitForTimeout(600);
  const shop = await ev(() => {
    const A = window.__ad, G = A.G;
    A.give('gold', 1000); A.give('bone_meal', 6); A.give('mushroom_caps', 6); A.give('mimic_teeth', 4);
    const f = G.shop.fixtures.find(x => x.type === 'fix_shelf');
    let si = 0;
    G.char.bag.slots.forEach((it, i) => { if (it && it.type === 'good' && f && si < 6) A.stock(f.id, si++, i, 4); });
    A.open(true);
    const cam = A.camera();
    return { held: null, fixtures: G.shop.fixtures.length, view: cam.view };
  });
  check('the shop is framed whole (a wide view, not the close default)', shop.view > 15, `view ${shop.view} m`);
  for (let i = 0; i < 150 && !shop.held; i++) {          // models load between steps, so step from out here
    shop.held = await ev(() => {
      const A = window.__ad, G = A.G; A.step(400);
      for (const c of G.shop.customers) { const o = A.objOf('c' + c.id); if (c.carrying && o?.userData.char?.carried) { const p = o.userData.char.carried.position; return { y: +p.y.toFixed(2), z: +p.z.toFixed(2), inHands: !!o.userData.sv.inHands, n: G.shop.customers.length }; } }
      return null;
    });
    await page.waitForTimeout(30);
  }
  if (process.argv[2]) {       // a close look at the customer with its hands full
    const at = await ev(() => { const A = window.__ad, G = A.G; A.rig.setZoom(3.4, true); A.render(); const c = G.shop.customers.find(x => x.carrying); if (!c) return null; const o = A.objOf('c' + c.id); return A.project(o.position.x, 1, o.position.z); });
    await page.waitForTimeout(200);
    const clip = at ? { x: Math.max(0, Math.min(1600 - 520, at[0] - 260)), y: Math.max(0, Math.min(900 - 420, at[1] - 230)), width: 520, height: 420 } : undefined;
    await page.screenshot({ path: path.resolve(process.argv[2]), clip }); console.log('shot', process.argv[2]);
    await ev(() => window.__ad.rig.setZoom(1.7, true));
  }
  check('a customer carries its pick in its hands', !!shop.held && shop.held.inHands && shop.held.y > 0.6 && shop.held.y < 1.4, JSON.stringify(shop));

  // ---- round 3: two clients on one server. The second one's hero shows up on the first with the gear it wears.
  const ctx = page.context(), page2 = await ctx.newPage();
  page2.on('pageerror', e => { console.log('PAGEERROR (2)', String(e.message || e).slice(0, 600)); code = 1; });
  await page2.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page2.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await page2.evaluate(() => window.__ad.newChar({ cls: 'wrangler', race: 'mosskin', name: 'Second' }));
  await page2.waitForFunction(() => window.__ad.G.mode !== 'title' && window.__ad.heroObj()?.userData.char, null, { timeout: 30000 });
  const sent = await page2.evaluate(() => { const A = window.__ad; A.closeModals(); A.setLevel(20); A.dress('epic'); A.teleport('town'); A.closeModals(); A.freeze(true); return { look: A.net.encodeLook(A.G.char.equip), mode: A.net.netMode(), server: A.G.server?.id }; });
  await ev(() => { const A = window.__ad; A.teleport('town'); A.closeModals(); A.freeze(true); });
  let seen = null;
  await ev(() => { window.__waited = 0; });
  for (let i = 0; i < 60 && !seen; i++) {
    await page2.evaluate(() => window.__ad.step(1100));          // a position (and the look with it) goes out once a second
    await page.waitForTimeout(150);
    seen = await ev(() => { const A = window.__ad; A.step(200); const o = A.G.others.find(x => x.real && x.name === 'Second'); const g = o && A.objOf('o' + o.id), c = g?.userData.char;
      return o && c && c.lookSig !== null && (c.kitOn.ranged || window.__waited++ > 30) ? { cls: o.cls, race: o.race, look: A.net.encodeLook(o.look), worn: A.net.encodeLook(g.userData.look), kit: c.lookSig === 'kit', helm: (c.parts.p_helm || []).some(m => m.visible), back: Object.keys(c.kitOn), model: g.userData.model, files: A.models.loaded.filter(n => n.startsWith('hero_wrangler')) } : null; });
  }
  check('another client appears with its name, class and race', !!seen && seen.cls === 'wrangler' && seen.race === 'mosskin' && seen.files.includes('hero_wrangler__mosskin'), JSON.stringify({ net: sent.mode, server: sent.server, seen: seen && { cls: seen.cls, race: seen.race, files: seen.files } }));
  check('... wearing exactly the look it sent: epic set, helmet on, the bow on its back', !!seen && seen.look === sent.look && seen.worn === sent.look && !seen.kit && seen.helm && seen.back.includes('ranged'), JSON.stringify({ sent: sent.look, seen: seen && { look: seen.look, helm: seen.helm, back: seen.back } }));
  await page2.close();
  await ev(() => window.__ad.freeze(false));
} catch (e) { console.log('FAILED', e.message); code = 1; } finally { await browser.close(); server.close(); }
console.log(code ? 'CHARACTER CHECKS FAILED' : 'character checks passed');
process.exit(code);
