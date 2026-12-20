#!/usr/bin/env node
// Round 2 character screenshots: the real game at the DEFAULT camera (no wheel), in town, in a field fight and in a
// dungeon, with gear equipped. Also a close-up strip of races and gear tiers (wheel zoomed in).
//
//   node aisle-of-the-damned/tools/art/char-r2-shots.mjs [--cls bouncer] [--race hearthfolk] [--prefix r2-characters-]
//        [--out docs/art] [--size 1600x900] [--only town,fight,dungeon,gear,races] [--gear epic|none] [--level 12]
// Exit 1 on a page error.
//
// Round 3: line-ups drawn by the real game at the default camera (the people in them are "other players" standing in
// town, so they go through the same path as a remote player: model by race, look, name label), on the real GPU:
//   node aisle-of-the-damned/tools/art/char-r2-shots.mjs --gpu --size 1920x1080 --prefix r3-characters- --only others,trim,starters,labels,skills,behind,allies,npc
//     others    your hero with other players around it, each in the gear it sent    trim      one class in every rarity
//     starters  all ten classes as new level 1 characters                           labels    the five races and their names
//     skills    the auditor's and the mender's skills, mid-strike                   behind    the wrangler and the greeter from behind
//     allies    a group in the field and the duel bot                               npc       townsfolk in each race's capital, a shop
//   [--gpu] runs on the machine's GPU (ANGLE D3D11) instead of SwiftShader; [--hud] keeps the HUD in the line-ups.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const game = path.resolve(here, '..', '..');
const root = path.resolve(game, '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const cls = opt('cls', 'bouncer'), race = opt('race', 'hearthfolk'), prefix = opt('prefix', 'r2-characters-');
const out = path.resolve(opt('out', path.join(game, 'docs', 'art')));
const [W, H] = String(opt('size', '1600x900')).split('x').map(Number);
const only = opt('only', 'town,fight,dungeon').split(',');
const gear = opt('gear', 'rare'), level = Number(opt('level', 12));
fs.mkdirSync(out, { recursive: true });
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
const url = `http://localhost:${server.address().port}/aisle-of-the-damned/` + (opt('gfx', false) ? `?gfx=${opt('gfx')}` : '');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: opt('gpu', false) ? ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio']
  : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  page.on('pageerror', e => { console.log('PAGEERROR', String(e.stack || e.message || e).slice(0, 900)); code = 1; });
  page.on('console', m => { if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(m.text())) { console.log('CONSOLE', m.text().slice(0, 300)); code = 1; } });
  const ev = (fn, a) => page.evaluate(fn, a);
  const shot = async (name, clip) => { const f = path.join(out, prefix + name + '.png'); await page.screenshot({ path: f, clip }); console.log('shot', f); };
  const tidy = () => ev(() => { window.__ad.closeModals(); document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); });
  const wheel = async n => { await page.mouse.move(W / 2, H / 2); for (let i = 0; i < Math.abs(n); i++) { await page.mouse.wheel(0, n > 0 ? -100 : 100); await page.waitForTimeout(20); } };
  // the hero's height on screen in px (feet to the top of the head)
  const heroPx = () => ev(() => { const A = window.__ad, h = A.G.hero, o = A.heroObj?.(); const top = o?.userData.char?.height?.() || 1.8; const a = A.project(h.x, 0, h.z), b = A.project(h.x, top, h.z); return a && b ? Math.round(Math.hypot(a[0] - b[0], a[1] - b[1])) : null; }).catch(() => null);
  // equip a full set of the given rarity (every slot the class fills)
  const dress = rarity => ev(([rarity, level]) => {
    const A = window.__ad, G = A.G;
    if (rarity === 'none' || !A.dress) return false;
    return A.dress(rarity, level);
  }, [rarity, level]);

  // hold the hero mid-strike of a skill (0 = first, 1 = second ...) with the fight frozen, long enough for the hit flash
  // (js/vfx.js) to fade, so the shot shows the character and not a white silhouette
  const skill = Number(opt('skill', 0)), skill2 = Number(opt('skill2', 2));
  const hold = async n => { await ev(n => { const A = window.__ad, h = A.G.hero, t = A.G.target; A.freeze(true); if (t) h.face = Math.atan2(t.x - h.x, t.z - h.z); A.heroObj().userData.char.force = { atk: 0.52, ability: (h.abilities[n] || h.abilities[0]).id }; }, n); await page.waitForTimeout(900); };
  const release = () => ev(() => { const A = window.__ad; A.heroObj().userData.char.force = null; A.freeze(false); });
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await ev(([cls, race]) => window.__ad.newChar({ cls, race, name: 'Tester' }), [cls, race]);
  await page.waitForFunction(() => window.__ad.G.mode === 'field' || window.__ad.G.mode === 'town', null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  await tidy();
  await ev(l => { window.__ad.setLevel(l); }, level);
  await dress(gear);

  if (only.includes('town')) {
    await ev(() => window.__ad.teleport('town'));
    await page.waitForTimeout(800);
    await ev(() => {
      const A = window.__ad, G = A.G;
      const npcs = G.interactables().filter(o => /^(staff|customer)_/.test(o.model || ''));
      const c = npcs.reduce((a, o) => ({ x: a.x + o.x / npcs.length, z: a.z + o.z / npcs.length }), { x: 0, z: 0 });
      const near = npcs.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0] || { x: 0, z: 0 };
      A.teleport({ x: near.x + 1.6, z: near.z + 1.8 });
      G.hero.face = Math.PI * 0.25;
    });
    await tidy();
    await ev(() => window.__ad.step(400));
    await ev(() => window.__ad.render());
    await page.waitForTimeout(900);
    console.log('hero px (town)', await heroPx());
    await shot('town');
  }
  if (only.includes('fight')) {
    await ev(() => window.__ad.teleport('field'));
    await page.waitForTimeout(600);
    await tidy();
    for (let i = 0; i < 40; i++) {
      const st = await ev(n => { const A = window.__ad, h = A.G.hero; if (!A.G.target || !A.G.target.alive) A.attackNearest(); A.cast(n); if (h.hp < h.maxHp * 0.5) A.heal(); A.step(250); const t = A.G.target; return { d: t ? Math.hypot(t.x - h.x, t.z - h.z) : 99, swing: h.swing }; }, skill);
      if (st.d < 4 && st.swing > 0.2 && i > 6) break;
    }
    await hold(skill);
    console.log('hero px (fight)', await heroPx());
    await shot('fight');
    await release();
  }
  if (only.includes('dungeon')) {
    await ev(() => window.__ad.teleport('dungeon'));
    await page.waitForTimeout(900);
    await tidy();
    for (let i = 0; i < 30; i++) {
      const st = await ev(n => { const A = window.__ad, h = A.G.hero; if (!A.G.target || !A.G.target.alive) A.attackNearest(); A.cast(n); A.heal(); A.step(250); const t = A.G.target; return { d: t ? Math.hypot(t.x - h.x, t.z - h.z) : 99, swing: h.swing }; }, skill2);
      if (st.d < 4 && st.swing > 0.2 && i > 4) break;
    }
    await hold(skill2);
    console.log('hero px (dungeon)', await heroPx());
    await shot('dungeon');
    await release();
  }
  if (only.includes('run')) {       // mid-run in the field: coat / robe hems, capes, the balloon
    await ev(() => window.__ad.teleport('field'));
    await page.waitForTimeout(500);
    await tidy();
    await wheel(5);
    await ev(() => { const A = window.__ad, G = A.G; G.moveTo = { x: G.hero.x - 14, z: G.hero.z + 9 }; A.step(900); });
    await page.waitForTimeout(250);
    await shot('run');
    await wheel(-5);
  }

  // ---------------------------------------------------------------- round 3
  const R3 = ['others', 'trim', 'starters', 'labels', 'skills', 'behind', 'allies', 'npc'].filter(s => only.includes(s));
  if (R3.length) {
    const CLASSES = ['bouncer', 'butcher', 'shift_lead', 'shoplifter', 'stocker', 'hexer', 'auditor', 'mender', 'greeter', 'wrangler'];
    const RACES = ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'];
    const hud = on => ev(on => { for (const id of ['hud', 'prompt']) { const e = document.getElementById(id); if (e) e.style.visibility = on ? '' : 'hidden'; } }, on || !!opt('hud', false));
    // Stand people in town as other players. people: [{ name, cls, race, look: 'starter' | a rarity | 'kit' | { ... }, col, row,
    // turn (radians from facing the camera), pose: a chars.js force }]. The game is frozen, so they stay where they are put.
    const lineup = async (people, { at = [-1.34, 8.69], hero = [0, -0.85], heroFace = 0, showHero = false } = {}) => {
      await ev(() => { const A = window.__ad; A.freeze(false); if (A.G.mode !== 'town') A.teleport('town'); A.closeModals(); });
      await page.waitForTimeout(400);
      await ev(async ([people, at, hero, heroFace, showHero]) => {
        const A = window.__ad, G = A.G, C = await import('/aisle-of-the-damned/js/chars.js');
        const RX = Math.SQRT1_2, FACE = Math.PI / 4;      // screen-right on the ground is (+x, -z), up the screen (-x, -z); FACE looks at the camera
        const look = (cls, what) => { if (what == null || what === 'kit') return null; if (typeof what === 'object') return what; if (what === 'starter') return C.classLook(cls, 0); const l = C.classLook(cls, 4, 1); for (const k in l) l[k] = { base: l[k].base, rarity: what }; return l; };
        A.step(50); A.freeze(true);
        const put = (col, row) => ({ x: at[0] + col * RX - row * RX, z: at[1] - col * RX - row * RX });
        Object.assign(G.hero, put(hero[0], hero[1])); G.hero.face = FACE + heroFace; G.moveTo = null; G.target = null;
        G.others = people.map((p, i) => ({ id: 'L' + i, name: p.name, cls: p.cls, race: p.race, look: look(p.cls, p.look), ...put(p.col, p.row), face: FACE + (p.turn || 0), zone: 'town', pose: p.pose || null }));
        A.render();
        A.heroObj().visible = showHero;      // the line-up is the subject: your own hero steps out unless asked for
      }, [people, at, hero, heroFace, showHero]);
      await page.waitForFunction(() => { const A = window.__ad; return A.G.others.every(o => A.objOf('o' + o.id)?.userData.char); }, null, { timeout: 30000 });
      await ev(z => { const A = window.__ad; for (const o of A.G.others) { const c = A.objOf('o' + o.id).userData.char; c.force = o.pose ? { speed: 0, ...o.pose } : { speed: 0 }; } A.heroObj().userData.char.force = { speed: 0 }; if (z) A.rig.setZoom(z, true); A.render(); }, Number(opt('zoom', 0)));      // --zoom 3: a closer look (the default camera is 1.7)
      await page.waitForTimeout(1300);
    };
    const done = () => ev(() => { const A = window.__ad; A.G.others = []; const o = A.heroObj(), c = o?.userData.char; if (o) o.visible = true; if (c) c.force = null; A.freeze(false); });
    await ev(l => { const A = window.__ad; A.setLevel(l); }, level);
    await hud(false);

    if (R3.includes('trim')) {        // one class, every rarity, side by side (the hero wears the legendary set)
      for (const c of ['bouncer', 'hexer']) {
        const rar = ['starter', 'poor', 'common', 'uncommon', 'rare', 'epic', 'legendary', 'masterwork'];
        await lineup(rar.map((r, i) => ({ name: r, cls: c, race: 'hearthfolk', look: r, col: (i % 4 - 1.5) * 2.6, row: i < 4 ? 1.3 : -3.0 })));
        await shot('trim' + (c === 'bouncer' ? '' : '-' + c));
      }
    }
    if (R3.includes('starters')) {    // ten new characters
      await lineup(CLASSES.map((c, i) => ({ name: c.replace('_', ' '), cls: c, race: RACES[i % 5 === 0 ? 0 : (i * 3) % 5], look: 'starter', col: (i % 5 - 2) * 2.15, row: i < 5 ? 1.3 : -3.0 })));
      await shot('starters');
    }
    if (R3.includes('labels')) {      // the five races and where their names sit
      await lineup(RACES.flatMap((r, i) => [{ name: r, cls: 'shift_lead', race: r, look: 'rare', col: (i - 2) * 2.15, row: 1.3 }, { name: r + ' (new)', cls: ['hexer', 'wrangler', 'greeter', 'butcher', 'mender'][i], race: r, look: 'starter', col: (i - 2) * 2.15, row: -3.0 }]));
      await shot('labels');
    }
    if (R3.includes('skills')) {      // every skill of the two, held mid-strike
      for (const c of ['auditor', 'mender']) {
        const ab = await ev(c => window.__ad.G.classes[c].abilities.map(a => ({ id: a.id, name: a.name, cast: !!a.cast })), c);
        const st = [{ name: 'basic', pose: { atk: 0.36 } }];
        for (const a of ab) { if (a.cast) st.push({ name: a.name + ' (cast)', pose: { cast: true, castAbility: a.id } }); st.push({ name: a.name, pose: { atk: 0.46, ability: a.id } }); }
        const cols = Math.ceil(st.length / 2);
        await lineup(st.map((s, i) => ({ name: s.name, cls: c, race: 'hearthfolk', look: 'starter', pose: s.pose, turn: -0.5, col: (i % cols - (cols - 1) / 2) * 2.2, row: i < cols ? 1.3 : -3.0 })));
        await shot('skills-' + c);
      }
    }
    if (R3.includes('behind')) {      // the back-mounted bow and quiver, the hip weapon: from behind and from the side
      const turns = [Math.PI, Math.PI * 0.72, Math.PI * 1.28, Math.PI / 2];
      const row = (cls, look, name, r, race) => turns.map((t, i) => ({ name: i ? '' + Math.round(t * 180 / Math.PI) + ' deg' : name, cls, race: race || 'hearthfolk', look, turn: t, col: (i - 1.5) * 2.6, row: r }));
      const bow = { chest: { base: 'armor', rarity: 'rare' }, main_hand: { base: 'great_weapon', rarity: 'rare' }, ranged: { base: 'bow', rarity: 'rare' } };
      const quiver = { ...bow, ranged: { base: 'thrown', rarity: 'epic' } };
      const hip = (t, r) => ({ chest: { base: 'armor', rarity: 'rare' }, instrument: { base: 'horn', rarity: 'rare' }, main_hand: { base: t, rarity: r } });
      await lineup([...row('wrangler', bow, 'wrangler: bow', 1.3), ...row('greeter', hip('dagger', 'rare'), 'greeter: dagger', -3.0)], { heroFace: Math.PI });
      await shot('behind');
      await lineup([...row('wrangler', quiver, 'wrangler: quiver', 1.3, 'tuskling'), ...row('greeter', hip('mace', 'epic'), 'greeter: mace', -3.0, 'glimmerfae')], { heroFace: Math.PI });
      await shot('behind-2');
    }
    if (R3.includes('others')) {      // other players in the gear they sent, next to your hero (the last one sent no look: an old client)
      await ev(() => window.__ad.dress('rare'));
      await lineup([{ name: 'Pellwyn', cls: 'mender', race: 'glimmerfae', look: 'uncommon', col: -2.6, row: -0.6 }, { name: 'Brakk', cls: 'butcher', race: 'tuskling', look: 'epic', col: 2.6, row: -0.4 },
        { name: 'Ozzle (new)', cls: 'hexer', race: 'mosskin', look: 'starter', col: -4.6, row: -2.6 }, { name: 'Dorrit', cls: 'bouncer', race: 'brassborn', look: 'legendary', col: 4.6, row: -2.4 },
        { name: 'Old client (no look)', cls: 'stocker', race: 'hearthfolk', look: 'kit', col: 0.3, row: -3.4 }], { showHero: true });
      await hud(true); await shot('others-gear'); await hud(false);
    }
    await done();
    if (R3.includes('allies')) {      // a group in the field: each member in its own kit; then the duel bot
      await ev(() => { const A = window.__ad; A.teleport('town'); A.closeModals(); A.step(600); for (const o of A.G.others.slice(0, 3)) A.G.invite(o); A.teleport('field'); A.closeModals(); A.step(1500); });
      await page.waitForFunction(() => { const A = window.__ad; return A.G.world.ents.filter(e => e.kind === 'ally').every(e => A.objOf('e' + e.id)?.userData.char); }, null, { timeout: 30000 });
      await ev(() => { const A = window.__ad, G = A.G, h = G.hero, RX = Math.SQRT1_2; A.step(600); A.freeze(true);      // stand them in a row beside you, facing the camera
        h.face = Math.PI / 4; G.world.ents.filter(e => e.kind === 'ally').forEach((e, i) => { const c = [-2.3, 2.3, 4.6][i] ?? (i + 2) * 2.3; e.x = h.x + c * RX; e.z = h.z - c * RX; e.face = Math.PI / 4; });
        for (const e of G.world.ents) A.objOf('e' + e.id)?.userData.char && (A.objOf('e' + e.id).userData.char.force = { speed: 0 }); A.render(); });
      await page.waitForTimeout(4200);      // the zone title fades
      await hud(true); await shot('allies-gear');
      await ev(() => { const A = window.__ad; for (const e of A.G.world.ents) { const c = A.objOf('e' + e.id)?.userData.char; if (c) c.force = null; } for (const p of A.G.party.filter(p => !p.me)) A.G.leaveParty(p.id); });
      await ev(() => { const A = window.__ad; A.freeze(false); A.teleport('duel'); A.closeModals(); });
      await page.waitForFunction(() => { const A = window.__ad, b = A.G.duel?.bot; return b && A.objOf('e' + b.id)?.userData.char; }, null, { timeout: 30000 });
      await ev(() => { const A = window.__ad; A.step(60); A.freeze(true); A.render(); });
      await page.waitForTimeout(4200);
      await shot('duel-bot-gear'); await hud(false);
      await ev(() => window.__ad.freeze(false));
    }
    if (R3.includes('npc')) {         // townsfolk in each race's capital (mostly that race), Brindlemarket (a mix), a shop
      const caps = [['hearthfolk', 'furrowfield'], ['mosskin', 'gillshade_glen'], ['brassborn', 'tinker_terraces'], ['tuskling', 'tuskgrass_plains'], ['glimmerfae', 'dewdrop_isle']];
      for (const [r, z] of caps) {
        await ev(z => { const A = window.__ad, G = A.G; A.teleport('field', { zone: z }); A.closeModals();
          const n = G.zone.npcs.filter(o => o.kind !== 'store'), c = n.reduce((a, o) => ({ x: a.x + o.x / n.length, z: a.z + o.z / n.length }), { x: 0, z: 0 });
          const near = n.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
          A.teleport({ x: near.x + 1.6, z: near.z + 1.9 }); G.hero.face = Math.PI * 1.25; A.step(300); A.freeze(true); A.render(); }, z);
        await page.waitForTimeout(2500);
        await ev(() => window.__ad.render());
        await page.waitForTimeout(600);
        await shot('npc-capital-' + r);
        await ev(() => window.__ad.freeze(false));
      }
    }
  }
} catch (e) { console.log('FAILED', e.message); code = 1; } finally { await browser.close(); server.close(); }
process.exit(code);
