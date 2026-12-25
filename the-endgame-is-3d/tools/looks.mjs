#!/usr/bin/env node
// Contact sheets of the 3D boss, for looking at js/boss3d.js: every look option, random combinations, every ability
// and state mid-cast, the rider on each back, the Phenotype portrait, and a table of when each strike lands in its
// clip. Each sheet is drawn in the page (the game's own WebGL picture cropped round the boss, cell by cell) and
// saved as one PNG.
//
//   PORT=3155 node tools/dev.mjs                          (from the worktree root, in another terminal)
//   node the-endgame-is-3d/tools/looks.mjs --out <dir> [--port 3155] [--only slots,random,acts,rider,portrait,timing,play]
//        [--look head=2,horns=1,cow=1,fur=#7a3b2e]   the look the acts sheet wears besides the default
//        [--seed 7] [--style storm]                  random combinations and graphics style
//        [--pick tail,leap]                          acts: only the moments whose name holds one of these, drawn large
//        [--real]                                    the stylized-realism look (js/look3d.js)
//        [--eval file.js]                            run a snippet in the page (L = the helpers, B = __bh3), print its result
//
// Sheets: slot-<slot>.png (each option of a slot on the default body, front and rear), coats.png, random.png (10
// combinations), acts-default.png and acts-mixed.png (every new clip at its telling moment), rider.png (the horse guy
// and the sigil on each back), portrait.png (R.bossPortrait). Prints the timing table and any page error as JSON;
// exit code 1 on a page error or a strike that lands off its frame.

import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const port = opt('port', process.env.PORT || 3155);
const style = opt('style', 'ashen');
const out = opt('out', '.');
const only = opt('only', null)?.split(',');
const seed = Number(opt('seed', 7));
const mixed = {};
for (const kv of String(opt('look', 'head=2,horns=2,neck=4,back=1,tail=1,limbs=2,legs=1')).split(',')) { const [k, v] = kv.split('='); mixed[k] = k === 'fur' ? v : Number(v); }
fs.mkdirSync(out, { recursive: true });
const want = n => only ? only.includes(n) : !opt('eval', null);

const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [], warnings = new Set();
let bad = 0;
const report = {};
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage();
  page.on('pageerror', e => errors.push(String(e.message || e).slice(0, 400)));
  page.on('console', m => { if (/GPU stall/.test(m.text())) return; if (m.type() === 'error') errors.push('error: ' + m.text().slice(0, 300)); else if (m.type() === 'warning') warnings.add(m.text().slice(0, 200)); });
  // (--real: the stylized-realism look, which is drawn on the Storybook style)
  await page.goto(`http://localhost:${port}/the-endgame-is-3d/${opt('real', false) ? '?look=real' : '?graphics=' + encodeURIComponent(style)}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 30000 });
  const wantStyle = opt('real', false) ? 'storybook' : style;   // (the real look is drawn on Storybook)
  if (await page.locator('html').getAttribute('data-style') !== wantStyle) throw Error('Unknown style ' + wantStyle);
  await page.evaluate(() => window.__bh3.assetsReady);
  await page.exposeFunction('__save', (name, url) => { fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(url.split(',')[1], 'base64')); });

  // the helpers every sheet uses, kept on window.L
  await page.evaluate(async ([seed, mixed]) => {
    const B = window.__bh3, Wd = await B.world(), T = Wd.TEST;
    B.start(); B.freeze(true); B.step(1);
    const gl = B.R.renderer.domElement;
    const DEF = { head: 0, horns: 0, neck: 0, back: 0, tail: 0, limbs: 0, legs: 0, fur: null, cow: false };
    const L = window.L = { B, Wd, T, DEF, mixed, LOOKS: Wd.LOOKS };
    L.g = () => B.g;
    L.look = l => { B.g.look = { ...DEF, marker: 0, ...l }; };
    // A cow must be a spotted, unarmoured model on every toggle.
    const edition = document.documentElement.dataset.style;
    if (['ashen','storm','choir','brass'].includes(edition)) {
      for (const cow of [true, false, true, false]) {
        L.look({ cow }); B.shot();
        const roles = new Set();
        B.R.bossView().root.traverse(o => { if (o.isSkinnedMesh) roles.add(o.material.userData.role); });
        const armoured = edition === 'ashen'
          ? roles.has('blackiron') || roles.has('slag')
          : [...roles].some(role => role?.startsWith('gear_'));
        if (armoured === cow || (cow && !roles.has('fur_spot'))) {
          throw Error('Unexpected armour for Cow Skin = ' + cow);
        }
      }
    }
    // the boss back at the middle of the field, at rest, facing `face`
    L.fresh = (face = 0) => {
      const g = B.g, b = g.boss;
      Object.assign(b, { x: 160, y: 98, face, act: null, queue: null, evade: null, taunt: null, haste: 0, flash: 0, pinned: 0, pin: null, stunT: 0, slowT: 0, carry: null, z: 0, scale: 1, dead: false, moving: false, hp: b.maxhp });
      for (const k in b.cd) b.cd[k] = 0;
      g.entering = null; g.scene = null; g.end = null; g.units.length = 0; g.parties.length = 0; g.shake = 0;
      for (const k of ['rings', 'ice', 'fires', 'parts', 'texts', 'barks', 'adds', 'balls']) if (Array.isArray(g[k])) g[k].length = 0;
    };
    L.aim = () => { const b = B.g.boss; return { mx: b.x + Math.cos(b.face) * 40, my: b.y + Math.sin(b.face) * 40 }; };
    L.step = (n = 1, inp = {}) => B.step(n, { ...L.aim(), ...inp });
    L.own = (k, lvl = 0) => { const g = B.g; g.owned.add(k); g.lvl[k] = lvl; Wd.applyLevels(g); };
    L.cast = k => { const g = B.g; if (!g.owned.has(k)) L.own(k, g.lvl[k] || 0); g.boss.cd[k] = 0; return T.tryCast(g, k); };
    L.clip = () => { const v = B.R.bossView(); return v?.inst ? { clip: v.inst.curName, time: +(v.inst.cur?.time ?? 0).toFixed(3) } : null; };
    // a sheet of cells: cell(label, cam) paints the game and copies the middle of it in
    L.sheet = (cols, rows, cw = 384, ch = 330) => {
      const cv = document.createElement('canvas'); cv.width = cols * cw; cv.height = rows * ch;
      const c = cv.getContext('2d'); c.fillStyle = '#20251c'; c.fillRect(0, 0, cv.width, cv.height);
      let i = 0;
      return {
        cv,
        cell(label, cam = {}) {
          const b = B.g.boss;
          B.R.debugCam = { x: b.x + (cam.dx || 0), y: b.y + (cam.dy || 0), dist: cam.dist || 98, pitch: cam.pitch ?? 0.62, h: cam.h ?? 6, yaw: cam.yaw || 0 };
          B.shot(); B.shot();
          const x = (i % cols) * cw, y = Math.floor(i / cols) * ch, k = gl.height / 720 * (cam.zoom || 1), sw = cw * 1.6 * k, sh = ch * 1.6 * k;
          c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
          c.drawImage(gl, (gl.width - sw) / 2, (gl.height - sh) / 2, sw, sh, x, y, cw, ch);
          c.fillStyle = 'rgba(20,16,12,.7)'; c.fillRect(x, y, cw, 18);
          c.fillStyle = '#fff3d6'; c.font = '12px monospace'; c.fillText(label, x + 5, y + 13);
          c.strokeStyle = '#14100c'; c.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
          i++;
        },
        skip() { i++; },
        save: name => window.__save(name, cv.toDataURL('image/png')),
      };
    };
    let s = seed >>> 0;
    L.rnd = n => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor(s / 2 ** 32 * n); };
    L.FRONT = 0.62; L.REAR = -2.45;
  }, [seed, mixed]);

  // ---- each option of each slot once, on the default body, front and rear
  if (want('slots')) {
    await page.evaluate(async () => {
      const { L } = window;
      for (const slot of ['head', 'horns', 'neck', 'back', 'tail', 'limbs', 'legs']) {
        const names = L.LOOKS[slot], sh = L.sheet(4, Math.ceil(names.length / 2));
        names.forEach((nm, i) => {
          L.look({ [slot]: i });
          L.fresh(L.FRONT); sh.cell(`${slot} ${i} ${nm}`);
          L.fresh(L.REAR); sh.cell(`${slot} ${i} ${nm} (rear)`);
        });
        await sh.save('slot-' + slot);
      }
      // coats: cow skin, a picked fur colour, both
      const sh = L.sheet(4, 2);
      for (const [nm, l] of [['natural', {}], ['fur #7a3b2e', { fur: '#7a3b2e' }], ['fur #3b6ea8', { fur: '#3b6ea8' }], ['fur #e8e0d0', { fur: '#e8e0d0' }],
        ['cow', { cow: true }], ['cow + fur #a8442e', { cow: true, fur: '#a8442e' }], ['cow booper short switch', { cow: true, head: 5, horns: 4, tail: 5, limbs: 1 }], ['cow mane fox six', { cow: true, neck: 1, tail: 4, legs: 1, fur: '#2e2a36' }]]) {
        L.look(l); L.fresh(nm.includes('six') || nm.includes('booper') ? L.REAR + 3.6 : L.FRONT); sh.cell(nm);
      }
      await sh.save('coats');
    });
  }

  // ---- ten random combinations, front and rear
  if (want('random')) {
    report.random = await page.evaluate(async () => {
      const { L } = window, sh = L.sheet(4, 5), list = [];
      for (let n = 0; n < 10; n++) {
        const l = {};
        for (const slot of ['head', 'horns', 'neck', 'back', 'tail', 'limbs', 'legs']) l[slot] = L.rnd(L.LOOKS[slot].length);
        if (L.rnd(4) === 0) l.cow = true;
        if (L.rnd(3) === 0) l.fur = ['#7a3b2e', '#3b6ea8', '#2e2a36', '#c9a227', '#5d8a3a'][L.rnd(5)];
        const tag = ['head', 'horns', 'neck', 'back', 'tail', 'limbs', 'legs'].map(k => l[k]).join('') + (l.cow ? ' cow' : '') + (l.fur ? ' ' + l.fur : '');
        list.push(tag);
        L.look(l);
        L.fresh(L.FRONT); sh.cell(tag);
        L.fresh(L.REAR); sh.cell(tag + ' (rear)');
      }
      await sh.save('random');
      return list;
    });
  }

  // ---- every new clip at its telling moment, on the default look and on a mixed one
  if (want('acts')) {
    await page.evaluate(async pick => {
      const { L, } = window, B = L.B, T = L.T;
      const SIDE = { dist: 112, pitch: 0.5, h: 6 }, WIDE = { dist: 150, pitch: 0.55, h: 6 };
      // (until: steps the rules without drawing; one drawn step at the end puts the view on that frame)
      const until = (f, max = 400) => { for (let i = 0; i < max && !f(); i++) B.tick(L.aim()); L.step(1); };
      const drawn = (f, max = 400) => { for (let i = 0; i < max && !f(); i++) L.step(1); };
      const act = () => B.g.boss.act;
      const MOMENTS = [
        ['tail wind-up', () => { L.own('tail', 3); L.cast('tail'); until(() => act().t >= 0.14); }, SIDE],
        ['tail strike 1 (hit)', () => { L.cast('tail'); until(() => act().fired); }, SIDE],
        ['tail strike 2 (mirrored)', () => { L.cast('tail'); until(() => act().n === 1 && act().fired); }, SIDE],
        ['tail strike 3', () => { L.own('tail', 3); L.cast('tail'); until(() => act().n === 2 && act().fired); L.step(3); }, SIDE],
        ['summon stamp (hit)', () => { L.own('summon', 0); L.cast('summon'); until(() => act().fired); L.step(2); }, SIDE],
        ['summon bellow', () => { L.cast('summon'); until(() => act().fired); L.step(12); }, SIDE],
        ['beam wind-up', () => { L.own('beam', 3); L.cast('beam'); until(() => act().t >= 0.55); }, SIDE],
        ['beam firing', () => { L.own('beam', 3); L.cast('beam'); until(() => act().fired); L.step(30); }, WIDE],
        ['ice stamp (hit)', () => { L.own('ice', 0); L.cast('ice'); until(() => act().fired); L.step(1); }, SIDE],
        ['charge wind-up', () => { L.own('charge', 0); L.cast('charge'); until(() => act().t >= 0.3); }, SIDE],
        ['charge run', () => { L.cast('charge'); until(() => act().fired); L.step(9); }, SIDE],
        ['charge skid', () => { L.cast('charge'); until(() => act().back); L.step(4); }, SIDE],
        ['charge home', () => { L.cast('charge'); until(() => act().back && !(act().pause > 0)); L.step(8); }, SIDE],
        ['charge leap (lvl 3)', () => { L.own('charge', 3); L.cast('charge'); until(() => act().from && act().z > 8); }, SIDE],
        ['leap landing', () => { L.cast('charge'); drawn(() => !act()); L.step(3); L.own('charge', 0); }, SIDE],
        ['zoomies buck', () => { L.own('haste', 0); L.cast('haste'); for (let i = 0; i < 9; i++) L.step(1); }, SIDE],
        ['zoomies run', () => { L.cast('haste'); L.step(50, { ax: 1, ay: 0.4 }); }, SIDE],
        ['swipe x2: strike 2', () => { L.own('swipe', 3); L.cast('swipe'); until(() => act().n === 1 && act().fired); L.step(1); L.g().lvl.swipe = 0; L.Wd.applyLevels(L.g()); }, SIDE],
        ['stomp x2: rear 2', () => { L.own('stomp', 3); L.cast('stomp'); until(() => act().n === 1 && act().t > 0.4); L.g().lvl.stomp = 0; L.Wd.applyLevels(L.g()); }, SIDE],
        ['pinned', () => { const b = B.g.boss; b.pinned = 6; b.pin = { lx: -2, ly: 1, a: 2.2 }; L.step(25); }, SIDE],
        ['stunned', () => { B.g.boss.stunT = 5; L.step(40); }, SIDE],
        ['slowed walk', () => { B.g.boss.slowT = 6; L.step(70, { ax: 1, ay: 0.3 }); }, SIDE],
        ['drop-in', () => { const g = B.g; g.entering = { drop: true }; g.boss.z = 90; drawn(() => g.boss.z < 34); }, { ...SIDE, h: 22, dist: 140 }],
        ['landing squash', () => { const g = B.g; g.entering = { drop: true }; g.boss.z = 90; drawn(() => g.boss.z <= 0); L.step(4); }, SIDE],
        ['landed', () => { const g = B.g; g.entering = { drop: true }; g.boss.z = 90; drawn(() => !g.entering); L.step(30); }, SIDE],
        ['vortex (scale .6)', () => { const g = B.g; g.scene = { kind: 'cow', t: 0, x: 160, y: 98, seed: 1 }; g.boss.scale = 0.6; B.shot(); const s = g.scene; g.scene = null; B.shot(); g.scene = s; }, SIDE],
        ['carrying', () => { const g = B.g, b = g.boss; const p = { id: 99999, kind: 'rubble', state: 'carried', x: b.x, y: b.y, r: 3, w: 6, h: 6, seed: 5, hp: 1 }; b.carry = p; try { L.step(30, { ax: 1, ay: 0.2 }); } catch (e) { console.warn('carry step: ' + e.message); } b.carry = p; B.shot(); }, { ...SIDE, dist: 96 }],
        ['carrying, idle', () => { const g = B.g, b = g.boss; const p = { id: 99999, kind: 'rubble', state: 'carried', x: b.x, y: b.y, r: 3, w: 6, h: 6, seed: 5, hp: 1 }; b.carry = p; try { L.step(20); } catch (e) { console.warn('carry step: ' + e.message); } b.carry = p; B.shot(); }, { ...SIDE, dist: 96 }],
        ['ending: rock pat', () => { const g = B.g; g.end = { wp: [], t: 0, phase: 'x', caption: '', capT: 0, hearts: [], at: null, done: false }; L.step(1, { press: { shake: true } }); L.step(8); }, SIDE],
      ];
      // (--pick: only the moments whose name holds one of these, drawn large)
      const list = pick ? MOMENTS.filter(m => pick.some(p => m[0].includes(p))) : MOMENTS;
      for (const [tag, look] of [['default', {}], ['mixed', L.mixed]]) {
        const sh = pick ? L.sheet(3, Math.ceil(list.length / 3), 640, 500) : L.sheet(5, Math.ceil(list.length / 5), 384, 300);
        for (const [name, run, cam] of list) {
          if (pick && !/x2|leap|land/.test(name)) for (const k of ['swipe', 'stomp', 'charge']) B.g.lvl[k] = 0;
          L.look(look); L.fresh(0.5); for (let i = 0; i < 40; i++) B.tick(L.aim()); L.step(2);
          const g = B.g;
          try { run(); } catch (e) { console.warn('moment ' + name + ': ' + e.message); }
          const c = L.clip();
          sh.cell(`${name}  [${c?.clip} ${c?.time}]`, cam);
          if (g.end && !g.end.side) g.end = null;
        }
        await sh.save('acts-' + tag + (pick ? '-pick' : ''));
      }
      L.look({}); L.fresh(0);
    }, opt('pick', null) ? String(opt('pick')).split(',') : null);
  }

  // ---- the horse guy up on each back, with the sigil
  if (want('rider')) {
    report.rider = await page.evaluate(async () => {
      const { L } = window, B = L.B, T = L.T, out = [];
      L.look({}); L.fresh(0.5); L.step(2);
      T.spawnRider(B.g);
      const r = B.g.units.find(u => u.role === 'rider');
      for (let i = 0; i < 2400 && r.state !== 'climb'; i++) L.step(1);
      for (let i = 0; i < 400 && Math.hypot(-4 - (r.lx ?? 9), r.ly ?? 9) > 1.3; i++) L.step(1);
      out.push({ state: r.state, lx: r.lx, ly: r.ly });
      const sh = L.sheet(5, 2, 384, 330);
      L.LOOKS.back.forEach((nm, i) => {
        L.look({ back: i }); L.step(1);
        sh.cell(`rider on back ${i} ${nm}`, { dist: 64, pitch: 0.6, h: 9 });
        const v = B.R.views('rider')[0];
        out.push({ back: nm, riderY: v ? +v.root.position.y.toFixed(2) : null });
      });
      // (crawling up the flank, on the widest and the oddest)
      for (const [nm, l, lx, ly] of [['shell flank', { back: 2 }, 2, 5], ['plates flank', { back: 1 }, -6, -4], ['wings', { back: 4 }, 1, 3], ['mushrooms', { back: 3 }, -7, 3], ['long neck + mane', { neck: 1, back: 0 }, 5, 0]]) {
        L.look(l); r.lx = lx; r.ly = ly; B.shot();
        sh.cell(`rider at (${lx}, ${ly}) ${nm}`, { dist: 64, pitch: 0.6, h: 9 });
      }
      await sh.save('rider');
      L.fresh(0); L.look({});
      return out;
    });
  }

  // ---- the Phenotype portrait: R.bossPortrait onto a transparent 2D canvas, here over the panel's green
  if (want('portrait')) {
    report.portrait = await page.evaluate(async () => {
      const { L } = window, B = L.B;
      if (typeof B.R.bossPortrait !== 'function') return 'R.bossPortrait is missing';
      const N = 300, list = [[{}, 0.6], [{}, 2.4], [{}, -1.6], [{ head: 4, horns: 2, neck: 3, back: 4, tail: 3, limbs: 3, legs: 2 }, 0.5], [{ head: 2, horns: 1, neck: 4, back: 1, tail: 1, limbs: 2, legs: 1 }, 0.9],
        [{ cow: true, head: 5, horns: 4, tail: 5, limbs: 1 }, 0.4], [{ head: 1, horns: 3, neck: 2, back: 2, tail: 2, legs: 3, fur: '#3b6ea8' }, 0.7], [{ head: 3, neck: 1, back: 3, tail: 4, fur: '#c9a227' }, -2.5]];
      const cv = document.createElement('canvas'); cv.width = 4 * N; cv.height = 2 * N;
      const c = cv.getContext('2d'), one = document.createElement('canvas'); one.width = one.height = 464;
      const oks = [], alphas = [];
      list.forEach(([l, yaw], i) => {
        const x = (i % 4) * N, y = Math.floor(i / 4) * N;
        c.fillStyle = '#2c3e23'; c.fillRect(x, y, N, N);
        let ok = false;
        // (twice: the first call builds the view, and a later one must draw the same thing)
        for (let k = 0; k < 2; k++) ok = B.R.bossPortrait(one, { ...L.DEF, ...l }, yaw, { frozen: k === 0 });
        oks.push(ok);
        const d = one.getContext('2d').getImageData(0, 0, 464, 464).data;
        let clear = 0, solid = 0, edge = 0;
        for (let p = 3; p < d.length; p += 4) { if (d[p] === 0) clear++; else if (d[p] === 255) solid++; }
        for (let q = 0; q < 464; q++) for (const [px, py] of [[q, 0], [q, 463], [0, q], [463, q]]) if (d[(py * 464 + px) * 4 + 3] > 0) edge++;
        alphas.push({ clear: +(clear / 215296).toFixed(2), solid: +(solid / 215296).toFixed(2), edge });
        c.drawImage(one, x, y, N, N);
        c.strokeStyle = '#14100c'; c.strokeRect(x + 0.5, y + 0.5, N - 1, N - 1);
      });
      await window.__save('portrait', cv.toDataURL('image/png'));
      B.shot();
      return { oks, alphas };
    });
  }

  // ---- where the mouth is for each head (px ahead of the boss's centre, px up), and with the Long neck
  if (want('timing')) {
    report.mouths = await page.evaluate(() => {
      const { L } = window, B = L.B, out = {};
      const at = l => { L.look(l); L.fresh(0); B.shot(); B.shot(); const v = B.R.bossView(), b = B.g.boss; v.root.updateMatrixWorld(true); const p = v.mouthTip.getWorldPosition(new (v.root.position.constructor)()); return v.mouthTip.name + ' ' + (p.x - b.x).toFixed(1) + ' ahead, ' + p.y.toFixed(1) + ' up, ' + (p.z - b.y).toFixed(1) + ' aside'; };
      L.LOOKS.head.forEach((nm, i) => { out[nm] = at({ head: i }); });
      out['Bird beak + Long neck'] = at({ head: 4, neck: 3 });
      L.look({});
      return out;
    });
  }

  // ---- when each strike lands in its clip: the frame a.fired turns true, the clip should be at its hit time
  if (want('timing')) {
    const rows = await page.evaluate(async () => {
      const { L } = window, B = L.B, rows = [];
      const HIT = { swipe: 0.22, stomp: 0.85, breath: 0.45, roar: 0.35, tail: 0.30, summon: 0.50, beam: 0.90, ice: 0.30, charge: 0.333 };
      const run = (k, lvl, tag) => {
        L.look({}); L.fresh(0); L.step(2);
        L.own(k, lvl);
        if (!L.cast(k)) { rows.push({ k: tag, error: 'cast refused' }); return; }
        const a = B.g.boss.act, d = B.g.abil[k];
        let fired = false, n = 0, seq = [];
        for (let i = 0; i < 400 && B.g.boss.act === a; i++) {
          L.step(1);
          if (B.g.boss.act !== a) break;
          if (a.n !== n) { n = a.n; fired = false; }
          if (a.fired && !fired) {
            fired = true;
            const c = L.clip(), sp = HIT[k] / d.wind;
            // (the clip is pinned to a.t x speed: at the firing frame a.t is within a step of the wind-up)
            seq.push({ strike: n + 1, at: +a.t.toFixed(3), wind: d.wind, clip: c.clip, clipTime: c.time, want: HIT[k], off: +(c.time - HIT[k]).toFixed(3), ok: Math.abs(c.time - Math.min(HIT[k], 9)) <= 1 / 60 * sp + 0.012 || (k === 'beam' && c.clip === 'beam_hold') || (k === 'charge' && /charge_(wind|run)/.test(c.clip)) });
          }
        }
        rows.push({ k: tag, strikes: seq });
        if (lvl) { B.g.lvl[k] = 0; L.Wd.applyLevels(B.g); }
      };
      run('swipe', 0, 'swipe'); run('swipe', 3, 'swipe x2'); run('stomp', 0, 'stomp'); run('stomp', 3, 'stomp x2');
      run('breath', 0, 'breath'); run('roar', 0, 'roar');
      run('tail', 0, 'tail (2 strikes)'); run('tail', 3, 'tail (3 strikes)');
      run('summon', 0, 'summon'); run('beam', 0, 'beam'); run('ice', 0, 'ice'); run('charge', 0, 'charge'); run('charge', 3, 'charge + leap');
      L.fresh(0);
      return rows;
    });
    report.timing = rows.map(r => r.error ? `${r.k}: ${r.error}` : `${r.k}: ` + r.strikes.map(s => `#${s.strike} a.t ${s.at} -> ${s.clip}@${s.clipTime} (hit ${s.want}${s.ok ? '' : ' OFF'})`).join('; '));
    for (const r of rows) if (r.error || !r.strikes.length || r.strikes.some(s => !s.ok)) bad++;
  }
  // ---- a bot fights 5-mans on this level wearing random looks (check.mjs cannot be given a look): every ability it
  // owns, a look change mid-fight, drawn every other step; what was drawn is counted, page errors fail the run
  if (want('play')) {
    report.play = await page.evaluate(async frames => {
      const { L } = window, B = L.B, T = L.T, out = [];
      for (let n = 0; n < 3; n++) {
        const l = {};
        for (const slot of ['head', 'horns', 'neck', 'back', 'tail', 'limbs', 'legs']) l[slot] = L.rnd(L.LOOKS[slot].length);
        if (n === 1) l.cow = true;
        if (n === 2) l.fur = '#3b6ea8';
        L.fresh(0); L.look(l); B.R.debugCam = null;
        const g = B.g, b = g.boss, keys = ['tail', 'summon', 'beam', 'ice', 'charge', 'haste'];
        keys.forEach(k => L.own(k, n === 2 ? (k === 'summon' ? 2 : 3) : 0));
        T.spawnDungeon(g); if (n) T.spawnRider(g);
        let boss = 0, changes = 0;
        for (let i = 0; i < frames; i++) {
          const u = g.units.find(u => !u.dead && !u.gone) || null;
          if (!u && i % 240 === 0) T.spawnDungeon(g);
          const inp = { mx: u ? u.x : b.x + 30, my: u ? u.y : b.y, ax: u ? Math.sign(u.x - b.x) * 0.6 : 0, ay: u ? Math.sign(u.y - b.y) * 0.6 : 0, press: {}, hold: {} };
          if (i % 45 === 20) { const k = keys[(i / 45 | 0) % keys.length]; b.cd[k] = 0; T.tryCast(g, k); }
          if (i % 70 === 5) inp.press.slot0 = true;
          if (i % 50 === 9) inp.press.space = true;
          if (i === (frames >> 1)) { L.look({ ...l, back: (l.back + 1) % 5, cow: !l.cow }); changes++; }
          B.tick(inp);
          if (i % 2 === 0) { const s = B.shot(); boss += s.boss || 0; }
        }
        out.push({ look: ['head', 'horns', 'neck', 'back', 'tail', 'limbs', 'legs'].map(k => l[k]).join('') + (l.cow ? ' cow' : '') + (l.fur ? ' ' + l.fur : ''), frames, bossDrawn: boss, changes, hp: Math.round(b.hp), units: g.units.length, calls: B.stats().calls });
      }
      L.fresh(0); L.look({});
      return out;
    }, Number(opt('frames', 900)));
  }

  // ---- --eval <file.js>: run a snippet in the page with L (the helpers above) and print what it returns
  if (opt('eval', null)) report.eval = await page.evaluate(code => (new Function('L', 'B', `return (async () => { ${code} })()`))(window.L, window.__bh3), fs.readFileSync(opt('eval'), 'utf8'));
  await page.close();
} finally { await browser.close(); }
report.errors = errors; report.warnings = [...warnings];
console.log(JSON.stringify(report, null, 1));
process.exit(errors.length || bad ? 1 : 0);
