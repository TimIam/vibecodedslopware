// Real runs of the pixel game, steered through its localhost test hooks (window.__bh) by a small bot.
// Runs in the page. Shared with the-endgame-is-3d.mjs, whose hooks (window.__bh3) have the same names.
export function installBot(name) {
  const B = window[name], C = (window.__cc = { i: 0 });
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  C.input = () => {
    const g = B.g, b = g.boss, i = C.i++;
    if (!b.dead && b.hp < b.maxhp * 0.45) b.hp = b.maxhp * 0.8;
    const foes = g.units.filter(u => !u.dead && !u.gone && u.state !== 'climb').sort((p, q) => D(p, b) - D(q, b));
    const props = (g.props || []).filter(p => p.state === 'up').sort((p, q) => D(p, b) - D(q, b));
    const foe = foes[0] && D(foes[0], b) < 130 ? foes[0] : null, t = foe || (props[0] && D(props[0], b) < 200 ? props[0] : null);
    const inp = { mx: t ? t.x : b.x + 40, my: t ? t.y : b.y, ax: 0, ay: 0, press: {}, hold: {} };
    if (t) { const d = D(t, b) || 1, k = d < (foe ? 24 : 8) ? 0.15 : 1; inp.ax = (t.x - b.x) / d * k; inp.ay = (t.y - b.y) / d * k; }
    // aim at the thick of them, not at the nearest straggler
    if (foe) { const q = foes.filter(u => D(u, b) < 75).slice(0, 14); if (q.length) { inp.mx = q.reduce((a, u) => a + u.x, 0) / q.length; inp.my = q.reduce((a, u) => a + u.y, 0) / q.length; } }
    if (g.units.some(u => u.role === 'rider' && u.state === 'climb') && i % 12 === 0) inp.press.space = true;
    if (!b.act && i % 6 === 0) {
      const reach = { swipe: 34, stomp: 38, breath: 72, tail: 40, summon: 170, beam: 165, ice: 46, charge: 80 };
      const s = (C.order || [1, 2, 3, 4, 0]).find(s => { const k = g.slots[s]; return k && !(b.cd[k] > 0) && t && D(t, b) < (reach[k] || 60) + (foe ? 0 : 10); });
      if (s !== undefined) inp.press['slot' + s] = true;
    }
    return inp;
  };
  C.go = n => { for (let k = 0; k < n; k++) B.step(1, C.input()); };
}
// jumps to a level with these abilities on the bar, and fights for `warm` seconds unseen
export async function scene(page, name, level, slots, warm, prep = '') {
  return page.evaluate(async ([name, level, slots, warm, prep]) => {
    const B = window[name], W = await B.world();
    if (B.mode !== 'play') name === '__bh3' ? B.start() : B.newRun();
    B.freeze(true);
    for (const a of W.ABILITIES) if (!a.passive) { if (!B.g.owned.has(a.id)) W.buyAbility(B.g, a.id, true); W.upgradeAbility(B.g, a.id, true); }
    await (B.jump ? B.jump(level) : B.level(level));
    slots.forEach((id, i) => W.setSlot(B.g, i + 1, id));
    window.__cc.order = null;
    // unseen: `warm` seconds of fighting, then the raid is let come close, so the shot opens with a crowd and every ability ready
    const run = x => (B.tick ? B.tick(x) : B.step(1, x));
    for (let i = 0; i < warm * 60; i++) run(window.__cc.input());
    if (prep) {
      new Function('g', 'W', prep)(B.g, W);
      const near = () => B.g.units.filter(u => !u.dead && !u.gone && Math.hypot(u.x - B.g.boss.x, u.y - B.g.boss.y) < 60).length;
      let i = 0; for (; i < 1500 && near() < 16; i++) { const t = window.__cc.input(); run({ ...t, ax: 0, ay: 0, press: {} }); }
      for (const k in B.g.boss.cd) B.g.boss.cd[k] = 0;
      window.__cc.waited = i;
    }
    const g = B.g; g.banner = null; g.dir.next = g.t + 60;   // (no new party, and its banner, during the shot)
    return [g.map.name, g.units.length, window.__cc.waited, B.mode].join(' ');
  }, [name, level, slots, warm, prep]);
}
const play = page => page.evaluate(() => window.__cc.go(2));
const RAID = 'W.TEST.spawnRaid(g, 40);';

export default {
  viewport: [640, 360], poster: 4, crf: 28,
  css: 'main{padding:0!important}#game{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;margin:0!important}',
  async setup(page) {
    await page.waitForFunction(() => window.__bh, null, { timeout: 30000 });
    for (let i = 0; i < 40 && !(await page.evaluate(() => window.__bh.booted)); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(400); }
    await page.evaluate(installBot, '__bh');
    console.log(await scene(page, '__bh', 3, ['breath', 'beam', 'stomp', 'ice'], 3, RAID));
  },
  async play(page, clip) {
    await clip.run(3, () => play(page));
    console.log(await scene(page, '__bh', 1, ['breath', 'beam', 'stomp', 'charge'], 0, RAID));
    await clip.run(3, () => play(page));
    console.log(await scene(page, '__bh', 5, ['stomp', 'breath', 'beam', 'ice'], 3, RAID));
    await clip.run(3, () => play(page));
  },
};
