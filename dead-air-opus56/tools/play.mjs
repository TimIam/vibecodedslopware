// Plays Dead Air from NEW GAME to every ending in headless Chrome, and checks that every person,
// chest and exit on every map can be reached.
//   PORT=3199 node tools/dev.mjs &   then   PORT=3199 node dead-air-opus56/tools/play.mjs [shotDir] [ending...]
import { chromium } from 'playwright-core';
import path from 'node:path';
const base = `http://localhost:${process.env.PORT || 3131}/dead-air-opus56/`, dir = process.argv[2] || null;
const RUNS = { bus: {}, word: { air: [1, 1, 1], sign: true }, rerun: { air: [0, 0, 0] }, signoff: { air: [0, 1, 1] }, lowpressure: { air: [1, 1, 1], reels: true } };
const want = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(RUNS);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
let failed = 0;
// The five runs share nothing, so they play side by side.
await Promise.all(want.map(async name => {
  const page = await browser.newPage({ viewport: { width: 1024, height: 960 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(base); await page.waitForFunction(() => window.__da && window.__da.scene());
  await page.evaluate(() => { const d = window.__da; d.manual(true); d.bot = false; });
  const shot = async n => { if (!dir) return; const b = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 768; c.height = 672; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(window.__da.src, 0, 0, 768, 672); return c.toDataURL().split(',')[1]; }); (await import('node:fs')).writeFileSync(path.join(dir, `${name}-${n}.png`), Buffer.from(b, 'base64')); };
  const st = () => page.evaluate(() => { const d = window.__da, c = d.cur(); return { scene: d.scene(), ask: c.ask ? { q: c.ask.q, opts: c.ask.opts } : null, busy: c.busy, goal: !!c.goal, fail: c.goal && c.goal.fail, state: c.state && { p: c.state.phase, r: c.state.round }, slot: d.data.slot && JSON.parse(JSON.stringify(d.data.slot)) }; });
  // Step a few frames at a time so async scripts get their turns.
  const run = n => page.evaluate(async n => { const d = window.__da; for (let i = 0; i < n; i++) { d.bot = d.scene().startsWith('battle'); d.step(3); await null; await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); if (!d.bot) { for (const b of ['up', 'down', 'left', 'right', 'b']) d.I.set(b, false); const c = d.cur(); if (d.scene().startsWith('ending')) return; if (c.dialog && c.dialog.active) d.tap('a'); else d.I.set('a', false); if (c.ask || (c.busy === false && !c.goal)) return; } } }, n);
  const cfg = RUNS[name], battles = []; let seen = new Set(), masters = 0, answered = '';
  const answer = async s => { // which option for this question
    const o = s.ask.opts; let i = 0;
    if (/^Air the master/.test(s.ask.q)) i = cfg.air[masters++]; else if (/contract/.test(s.ask.q)) i = cfg.sign ? 1 : 0; else if (/bus/.test(s.ask.q)) i = 1; else if (dial) i = o.findIndex(x => x.startsWith(dial));
    await page.evaluate(i => { const d = window.__da; d.step(20); for (let k = 0; k < i; k++) { d.tap('down'); d.step(3); } d.tap('a'); }, i);
  };
  let dial = null, last = '';
  // Go to a tile (adj: stand next to it and press A), then see everything through until calm.
  const act = async (at, adj = true) => {
    await page.evaluate(([at, adj]) => { window.__da.cur().goal = { at, adj }; }, [at, adj]);
    for (let k = 0; k < 900; k++) {
      await run(30); const s = await st();
      if (s.scene !== last) { last = s.scene; if (!seen.has(s.scene)) { seen.add(s.scene); await page.evaluate(() => window.__da.step(50)); await shot(s.scene.replace(':', '-')); } }
      if (s.fail) throw new Error(`no path to ${at} on ${s.slot.map}`);
      if (s.scene.startsWith('ending')) return s;
      if (s.ask) { if (answered !== s.ask.q) { answered = s.ask.q; await shot('ask-' + k); } await answer(s); continue; }
      if (s.scene.startsWith('field') && !s.busy && !s.goal) { await run(2); const z = await st(); if (!z.busy && !z.goal && z.scene === s.scene && !z.ask) return z; }
    }
    throw new Error('stuck: ' + JSON.stringify(await st()).slice(0, 400));
  };
  const calm = async () => { for (let k = 0; k < 200; k++) { await run(20); const s = await st(); if (s.scene.startsWith('field') && !s.busy) return; } throw new Error('intro never ends'); };
  const rest = async () => { await act([13, 4]); const c = (await st()).slot.cash; if (c > 40) await page.evaluate(() => { const s = window.__da.data.slot; while (s.cash >= 12 && (s.items.coffee || 0) < 6) { s.cash -= 12; s.items.coffee = (s.items.coffee || 0) + 1; } }); };
  const things = kind => page.evaluate(k => window.__da.cur().w.things.filter(o => o.kind === k && !o.gone).map(o => [o.x, o.y]), kind);
  const reach = async () => { const bad = await page.evaluate(() => { const c = window.__da.cur(); return [...c.w.people.map(p => [p.id, p.x, p.y, true]), ...c.w.things.filter(o => o.kind !== 'foe').map(o => [o.kind, o.x, o.y, o.kind !== 'exit'])].filter(([, x, y, adj]) => !c.path([x, y], adj)); }); if (bad.length) throw new Error('unreachable: ' + JSON.stringify(bad)); };
  try {
    await page.evaluate(() => { const d = window.__da; d.step(200); d.tap('a'); d.step(30); d.tap('a'); d.step(60); }); await shot('title');
    await page.evaluate(() => { const d = window.__da; if (d.scene() === 'title') { d.tap('a'); d.step(40); } }); await calm(); await reach();
    if (name === 'bus') { await act([9, 12], false); await reach(); await act([22, 14]); }
    else {
      await act([8, 6]); await act([1, 7]); await act([18, 3]);
      if (cfg.reels) { await act([9, 12], false); await reach(); await act([25, 8]); await act([13, 7], false); }
      for (const [ch, boss] of [['CH. 12', [10, 3]], ['CH. 7', [12, 3]], ['CH. 33', [10, 3]]]) {
        await rest(); dial = ch; await act([5, 2]); dial = null; await reach();
        if (ch === 'CH. 12') await act([10, 8]);
        for (const c of await things('chest')) await act(c);
        for (const f of await things('foe')) { await act(f, false).catch(e => { if (!/no path/.test(e.message)) throw e; }); }
        await act(boss); const s = await st(); battles.push(`${ch} lv${s.slot.lv}`);
        await act({ 'CH. 12': [10, 15], 'CH. 7': [12, 16], 'CH. 33': [10, 16] }[ch], false);
      }
      await rest(); dial = 'CH. 0'; await act([5, 2]); dial = null; await reach(); await act([7, 3]);
    }
    const s = await st(), ok = s.scene === 'ending:' + name; if (!ok || errors.length) failed++;
    await page.evaluate(() => window.__da.step(200)); await shot('final');
    const ended = await page.evaluate(() => { const d = window.__da; for (let i = 0; i < 60 && d.scene().startsWith('ending'); i++) { d.tap('a'); d.step(12); } return [d.scene(), Object.keys(d.data.endings)]; });
    console.log(ok ? 'PASS' : 'FAIL', name, '->', s.scene, battles.join(', '), '| after:', ended.join(' '), errors.length ? errors.slice(0, 3) : '');
  } catch (e) { failed++; console.log('FAIL', name, e.message.slice(0, 500), errors.slice(0, 3)); await shot('stuck'); }
  await page.close();
}));
await browser.close(); process.exit(failed ? 1 : 0);
