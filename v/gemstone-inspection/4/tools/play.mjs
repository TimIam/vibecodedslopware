// Plays the web page in Chrome: every lesson, scored cases up to the laboratory, instruments, handbook, saving, and a phone.
//   PORT=3391 node tools/dev.mjs   then   node gemstone-inspection/tools/play.mjs [http://localhost:3391] [lessons|cases|bench|phone] [folder for pictures]
// Things in a stone are found with the page's own "show me", then clicked and named as a player would.
import { chromium } from 'playwright-core';
const base = process.argv[2] || 'http://localhost:3391', only = process.argv[3] || '', shots = process.argv[4]; let bad = 0;
const check = (ok, what, got) => { if (!ok) { bad++; console.log('FAIL', what, got === undefined ? '' : JSON.stringify(got)); } else console.log('PASS', what); };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=' + (process.env.ANGLE || 'd3d11'), '--enable-gpu', '--ignore-gpu-blocklist'] });
async function run(name, opts, touch) {
  const does = part => touch || name === part;
  const page = await (await browser.newContext(opts)).newPage(), errors = [], T0 = Date.now();
  page.on('response', r => r.status() >= 400 && /gemstone/.test(r.url()) && errors.push(r.status() + ' ' + r.url())); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && !/favicon|api\//.test(m.text() + m.location().url) && errors.push(m.text() + ' ' + m.location().url));
  await page.goto(base + '/gemstone-inspection/'); await page.waitForFunction(() => window.__gi?.eye?.ready, null, { timeout: 60000 }); check(true, `${name}: the microscope is ready after ${((Date.now() - T0) / 1000).toFixed(1)} s`);
  const shot = async n => { if (!shots) return; await page.waitForFunction(() => document.getElementById('benchhost').hidden || __gi.eye.samples > 60, null, { timeout: 8000 }).catch(() => {}); await page.screenshot({ path: `${shots}/${name}-${n}.png` }); };
  const press = async (sel, text, exact = true) => { const b = page.locator(sel).getByRole('button', { name: text, exact }).first(); await (touch ? b.tap() : b.click()); };
  const tab = async t => { if (await page.locator('#tabs').isVisible()) await page.locator(`#tabs [data-tab=${t}]`).click(); };
  const wide = async where => { const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(o <= 0, `${name}: ${where} is not wider than the screen`, o); };
  // writes one thing down through the screen; false when it could not be done
  const note = async obs => {
    const o = await page.evaluate(o => { const x = __gi.T.obs[o]; __gi.g.showMe(o); __gi.draw(); return x; }, obs);
    if (o.kind === 0) {
      const at = await page.evaluate(o => { const { g } = __gi, r = document.getElementById('eye').getBoundingClientRect(); for (let d = 0; d < 0.9; d += 0.012) for (let a = 0; a < 6.28; a += 0.05 / Math.max(d, 0.02)) { const x = d * Math.cos(a), y = d * Math.sin(a), k = g.pick(x, y); if (!k.hit || k.no) continue; const n = g.state().notes.length, no = g.nameAt(x, y, o), s = g.state().notes; if (!no && s.length > n) { const right = s.at(-1).right; g.removeNote(s.length - 1); if (right) return [r.left + (x + 1) / 2 * r.width, r.top + (1 - y) / 2 * r.height]; } } return null; }, obs);
      if (!at) return false; if (touch) await page.touchscreen.tap(...at); else await page.mouse.click(...at);
    } else { if (o.tool === 4) await press('#controls', 'Lamp off, and watch'); await tab('book'); }
    const b = page.locator(`#book .names [data-k="o${obs}"]`); await (touch ? b.tap() : b.click()); await page.waitForTimeout(30);
    return page.evaluate(o => __gi.state.notes.some(n => n.obs === o && n.right), obs);
  };
  const sign = async short => { await tab('book'); await press('#book footer', short); await press('#book footer', 'Sign the report'); return page.evaluate(() => ({ score: __gi.result.score, good: __gi.result.good })); };
  await wide('the first screen'); await shot('title');
  const lessons = await page.evaluate(() => __gi.T.lessons);
  if (does('lessons')) for (let i = 0; i < lessons.length; i++) {
    if (touch && ![1, 5, 11].includes(i)) continue;
    await press('#lists', new RegExp(`^${i + 1}\\. `)); if ([1, 4, 7, 8, 9, 10, 11, 12].includes(i)) await shot('lesson' + i);
    let wrote = 0; for (const o of lessons[i].must) if (await note(o)) wrote++; else console.log('  could not note', await page.evaluate(o => __gi.T.obs[o].key, o));
    check(wrote === lessons[i].must.length, `${name}: lesson ${i + 1}, everything it asks for can be found and named`, [wrote, lessons[i].must.length]);
    const call = await page.evaluate(() => { const f = __gi.g.facts(); return f.settled ? __gi.T.classes[f.truth].short : 'Send to a laboratory'; });
    if (i === 1) await shot('notebook'); const r = await sign(call); check(r.good, `${name}: lesson ${i + 1} signed`, r); if (i === 1) { await wide('the report'); await shot('report'); await tab('book'); await shot('there'); await page.locator('#book .there button').first().click(); await tab('side'); }
    await press('#side', 'Back to the start');
  }
  // scored cases: up through the four stages
  if (does('cases')) {
  let good = 0, played = 0; const start = Date.now();
  for (let stage = 0; stage < (touch ? 1 : 4); stage++) for (let n = 0, ok = 0; ok < 3 && n < 7; n++) {
    if (Date.now() - start > 40000) { n = 9; break; }
    await press('#lists', new RegExp('^' + ['Training', 'Counter', 'Trade desk', 'Laboratory'][stage]));
    const f = await page.evaluate(() => __gi.g.facts()), order = await page.evaluate(l => l.sort((a, b) => __gi.T.obs[b].weight - __gi.T.obs[a].weight).filter(o => !/^(colour_|under_|over_)/.test(__gi.T.obs[o].key)), f.obs);
    for (const o of order.slice(0, 4)) await note(o); if (stage === 1 && n === 0) await shot('case');
    const r = await sign(f.settled ? await page.evaluate(c => __gi.T.classes[c].short, f.truth) : 'Send to a laboratory'); played++; if (r.good) { ok++; good++; } await tab('side'); await press('#side', 'Back to the start');
  }
  check(good >= (touch ? 3 : 12), `${name}: ${good} of ${played} cases sound, all stages opened`, good);
  const kept = await page.evaluate(() => document.getElementById('lists').innerText); await page.reload(); await page.waitForFunction(() => window.__gi?.eye?.ready, null, { timeout: 60000 });
  check(await page.evaluate(() => document.getElementById('lists').innerText) === kept, `${name}: progress is still there after a reload`);
  }
  if (does('bench')) {
  // every instrument that tells something, on one stone of each kind; instruments with nothing to tell about a gem are left out
  for (const [cls, key, many] of [['Modern HPHT', 'dia_hpht', 10], ['Heated', 'ruby_heated', 8], ['Emerald', 'em_filled', 8], ['Sapphire', 'sap_heated', 9]]) {
    await page.locator(`#lists [data-k=${key}]`).click(); const n = await page.locator('#side .tools button').count(); check(n === many, `${name}: ${cls} has every instrument`, n);
    for (let i = 0; i < n; i++) { await tab('side'); const b = page.locator('#side .tools button').nth(i), what = await b.innerText(); await b.click(); await tab('book'); const l = await page.locator('#book .names button').count(); check(l > 1, `${name}: ${cls}, ${what}: there is something to choose`, l); if (!/^(Thermal|Conduct|Magnet|Hydro|Labor)/.test(what)) check(await page.locator('#book .names button').evaluateAll(l => l.every(b => b.querySelectorAll('.pics img').length === 2)), `${name}: ${cls}, ${what}: every choice has its pictures`); if (what.startsWith('Afterglow')) { await press('#controls', 'Lamp off, and watch'); check(await page.locator('#book .names').innerText().then(t => /No glow at all/.test(t)), `${name}: no glow at all can be written down`); await tab('book'); await shot('afterglow'); } if (['Heated', 'Emerald', 'Sapphire'].includes(cls) && ['Spectroscope', 'Dichroscope', 'Refractometer', 'UV lamps', 'Laboratory analysis'].includes(what)) await shot((cls === 'Heated' ? '' : cls) + what.split(' ')[0]); }
    await tab('side'); await press('#side', 'Leave');
  }
  // the refractometer answers to the turn of the stone
  await page.locator('#lists [data-k=ruby_natural]').click(); await tab('side'); await press('#side', 'Refractometer'); const scale = page.locator('canvas.tall'), ink = () => scale.evaluate(c => c.toDataURL()), lit = await scale.evaluate(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let p = 0; p < d.length; p += 4) if (d[p] > 180 && d[p + 2] < 140) n++; return n / (d.length / 4); });
  check(lit > 0.05 && lit < 0.9, `${name}: the refractometer has a light and a dark part`, lit); const before = await ink(); await page.locator('#bench input[type=range]').first().evaluate(e => { e.value = +e.max * 0.8; e.dispatchEvent(new Event('input', { bubbles: true })); }); await page.waitForTimeout(120); check(await ink() !== before, `${name}: turning the stone moves the shadow edge`); await wide('the refractometer'); await tab('side'); await press('#side', 'Leave');
  // what is in the notebook stands out in the handbook
  await press('#lists', /^2\. /); const must = await page.evaluate(() => __gi.T.lessons[1].must); for (const o of must) await note(o); await tab('side'); await press('#side', 'Handbook'); await page.locator('#pages button').first().click();
  check(await page.locator('#page .entry.noted').count() === must.length && await page.locator('#page .mine button').count() === must.length, `${name}: what is noted is marked in the handbook`, must.length); await shot('handbook-top');
  await page.locator('#page .mine button').last().click(); await page.waitForTimeout(80); check(await page.locator(`#page [data-at="e${must.at(-1)}"]`).evaluate(e => { const r = e.getBoundingClientRect(), p = document.getElementById('page').getBoundingClientRect(); return r.top >= p.top - 2 && r.top < p.bottom; }), `${name}: its button goes there`); await shot('handbook-noted');
  await page.locator('#pages button').nth(1).click(); check(await page.locator('#page .entry.noted').count() === 0, `${name}: nothing is marked for another gem`); await page.keyboard.press('Escape'); await tab('side'); await press('#side', 'Leave');
  // every picture the handbook names is there; no word of diamonds in the emerald and sapphire chapters
  const pics = await page.evaluate(async () => { const P = (await import('./pics.js')).default, l = []; for (const d in P) for (const k in P[d]) P[d][k].forEach((_, i) => l.push(`pics/${d}/${k}-${i + 1}.webp`)); const r = await Promise.all(l.map(u => fetch(u, { method: 'HEAD' }).then(r => r.ok ? '' : u))), few = __gi.T.obs.flatMap(o => o.in.map((e, s) => e && [0, 2, 3, 4, 9, 10, 11, 12].includes(o.tool) && !P[__gi.T.species[s].key]?.[o.key] ? __gi.T.species[s].key + '/' + o.key : '')).filter(Boolean); return [l.length, r.filter(Boolean), few]; });
  check(pics[0] > 200 && !pics[1].length, `${name}: ${pics[0]} reference pictures are there`, pics[1].slice(0, 5)); check(!pics[2].length, `${name}: every sign has a picture`, pics[2]);
  check(await page.evaluate(() => __gi.T.obs.every(o => [2, 3].every(s => !o.in[s] || !/diamond/i.test(o.in[s].look + o.in[s].meaning + o.in[s].fits)))), `${name}: emerald and sapphire entries do not speak of diamonds`);
  // moving the stone
  await press('#lists', 'Early lab-grown'); const box = await page.locator('#eye').boundingBox(), mid = [box.x + box.width / 2, box.y + box.height / 2], view = () => page.evaluate(() => [...__gi.g.scene().slice(0, 60)].join());
  if (!touch) {
    for (const [what, act] of [['drag', async () => { await page.mouse.move(...mid); await page.mouse.down(); await page.mouse.move(mid[0] + 60, mid[1] + 30, { steps: 6 }); await page.mouse.up(); }], ['wheel', () => page.mouse.wheel(0, 240)], ['Ctrl and wheel', async () => { await page.keyboard.down('Control'); await page.mouse.wheel(0, -240); await page.keyboard.up('Control'); }], ['F', () => page.keyboard.press('f')], ['3', () => page.keyboard.press('3')], ['arrow', () => page.keyboard.press('ArrowLeft')], ['R', () => page.keyboard.press('r')], ['Focus wheel', async () => { const b = await page.locator('.wheel').first().boundingBox(); await page.mouse.move(b.x + 20, b.y + 10); await page.mouse.down(); await page.mouse.move(b.x + 90, b.y + 10, { steps: 4 }); await page.mouse.up(); }]]) { const was = await view(); await act(); await page.waitForTimeout(60); check(await view() !== was, `${name}: ${what} changes the view`); }
  } else {
    const cdp = await page.context().newCDPSession(page), send = (type, l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) }); const m0 = await page.evaluate(() => __gi.state.mag);
    await send('touchStart', [[mid[0] - 40, mid[1]], [mid[0] + 40, mid[1]]]); for (let k = 1; k < 8; k++) await send('touchMove', [[mid[0] - 40 - k * 8, mid[1]], [mid[0] + 40 + k * 8, mid[1]]]); await send('touchEnd', []);
    const m1 = await page.evaluate(() => __gi.state.mag); check(m1 > m0 * 1.8, `${name}: spreading two fingers magnifies`, [m0, m1]); check(await page.evaluate(() => visualViewport.scale === 1 && scrollY === 0), `${name}: the page itself stays put`);
    const was = await view(); await send('touchStart', [mid]); for (let k = 1; k < 6; k++) await send('touchMove', [[mid[0] + k * 9, mid[1] + k * 4]]); await send('touchEnd', []); check(await view() !== was, `${name}: one finger tilts`); await page.waitForTimeout(700);      // Chrome drops a tap that follows a swipe at once
  }
  await wide('the bench'); await tab('side'); await press('#side', 'Handbook'); const tabs = await page.evaluate(() => __gi.T.species.length + 2); for (let i = 0; i < tabs; i++) { await page.locator('#pages button').nth(i).click(); await shot('handbook' + i); const n = await page.locator('#page').evaluate(e => [e.children.length, e.scrollWidth - e.clientWidth]); check(n[0] > 6 && n[1] <= 0, `${name}: handbook page ${i + 1}`, n); }
  // the handbook opens where it was left: the same page, at the same place, whichever way it was closed and wherever it is opened from
  const spot = () => page.evaluate(() => [[...document.querySelectorAll('#pages [aria-pressed]')].findIndex(b => b.getAttribute('aria-pressed') === 'true'), Math.round(document.getElementById('page').scrollTop), document.getElementById('handbook').open]);
  const roll = async y => { await page.locator('#page').evaluate((e, y) => { e.scrollTop = y; }, y); await page.waitForTimeout(80); return spot(); }, shut = () => page.waitForFunction(() => !document.getElementById('handbook').open);
  await page.locator('#pages button').nth(2).click(); const left = await roll(640); check(left[1] > 500, `${name}: a handbook page can be scrolled`, left);
  await press('#pages', 'Close'); await shut(); await press('#side', 'Handbook'); check(String(await spot()) === String(left), `${name}: the handbook opens again at the page and place it was left`, [left, await spot()]); await shot('handbook-again');
  await page.locator('#pages button').nth(tabs - 1).click(); const other = await roll(410); await page.locator('#pages button').nth(2).click(); check(String(await spot()) === String(left), `${name}: each handbook page keeps its own place`, [left, await spot()]);
  await page.locator('#pages button').nth(tabs - 1).click(); await page.keyboard.press('Escape'); await shut(); await press('#side', 'Leave'); await press('#lists', 'Handbook'); check(String(await spot()) === String(other), `${name}: also from another screen`, [other, await spot()]); await page.keyboard.press('Escape'); await shut(); await press('#lists', 'Early lab-grown');
  // losing the graphics card for a moment
  await page.evaluate(async () => { const x = __gi.eye.gl.getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise(r => setTimeout(r, 300)); x.restoreContext(); }); await page.waitForTimeout(300);
  const back = await page.waitForFunction(() => __gi.eye?.ready && __gi.eye.samples > 20, null, { timeout: 30000 }).then(() => true, () => false); check(back, `${name}: the picture comes back after the graphics card was lost`);
  // progress saved before emeralds and sapphires came (42 numbers) still counts
  await page.evaluate(() => localStorage.setItem('gemstone-inspection', JSON.stringify([7, 2, 1, 4, 321, 77, 3, 3, 4, 3, 0, 0, 0, 0, ...Array(28).fill(1)]))); await page.reload(); await page.waitForFunction(() => window.__gi?.eye?.ready, null, { timeout: 60000 });
  check(await page.evaluate(() => [4, 1, 6, 41, 42].map(i => __gi.g.progressGet(i)).join() === '321,2,3,1,0' && document.getElementById('lists').innerText.includes('Points 321')), `${name}: an older save is taken over`);
  }
  check(!errors.length, `${name}: no errors in the console`, errors.slice(0, 5)); console.log(`${name}: ${((Date.now() - T0) / 1000).toFixed(0)} s`);
}
const jobs = []; for (const part of ['lessons', 'cases', 'bench']) if (!only || only === part) jobs.push(run(part, { viewport: { width: 1440, height: 860 } }, false)); if (!only || only === 'phone') jobs.push(run('phone', { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, true));
await Promise.all(jobs).catch(e => { bad++; console.log('FAIL', e.message.slice(0, 700)); }); await browser.close(); console.log(bad ? `play: ${bad} FAILED` : 'play: all passed'); process.exit(bad ? 1 : 0);
