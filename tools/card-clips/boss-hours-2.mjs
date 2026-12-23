// Real runs, steered through the game's localhost test hooks (window.__bh2) by a small bot: a boss that has already
// taken a lot of level-up cards, against the 40-man, on three of the maps.
function installBot() {
  const B = window.__bh2, C = (window.__cc = { i: 0 });
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const live = () => B.g.units.filter(u => !u.dead && !u.gone && u.state !== 'climb').sort((p, q) => D(p, B.g.boss) - D(q, B.g.boss));
  C.input = () => {
    const g = B.g, b = g.boss, i = C.i++, foes = live();
    if (!b.dead && b.hp < b.maxhp * 0.45) b.hp = b.maxhp * 0.8;
    const props = (g.props || []).filter(p => p.state === 'up').sort((p, q) => D(p, b) - D(q, b));
    const foe = foes[0] && D(foes[0], b) < 130 ? foes[0] : null, t = foe || props[0];
    const inp = { mx: t ? t.x : b.x + 40, my: t ? t.y : b.y, ax: 0, ay: 0, press: {}, hold: {} };
    if (t) { const d = D(t, b) || 1, k = d < (foe ? 24 : 8) ? 0.15 : 1; inp.ax = (t.x - b.x) / d * k; inp.ay = (t.y - b.y) / d * k; }
    // aim at the thick of them, not at the nearest straggler
    if (foe) { const q = foes.filter(u => D(u, b) < 75).slice(0, 14); if (q.length) { inp.mx = q.reduce((a, u) => a + u.x, 0) / q.length; inp.my = q.reduce((a, u) => a + u.y, 0) / q.length; } }
    if (g.units.some(u => u.role === 'rider' && u.state === 'climb') && i % 12 === 0) inp.press.shake = true;
    if (!b.act && i % 6 === 0 && t) {
      const reach = { swipe: 34, stomp: 38, breath: 72, tail: 40, summon: 170, beam: 165, ice: 46, charge: 80, roar: 40 };
      const s = [1, 2, 3, 4, 0].find(s => { const k = g.slots[s]; return k && !(b.cd[k] > 0) && D(t, b) < (reach[k] || 60) + (foe ? 0 : 10); });
      if (s !== undefined) inp.press['slot' + s] = true;
    }
    return inp;
  };
  C.scene = async (level, slots, inv, warm) => {
    B.freeze(true);
    B.g.noLevel = true;   // no level-up cards in the middle of a shot
    await B.level(level);
    slots.forEach((k, i) => { B.g.slots[i] = k; B.g.owned.add(k); });
    B.evolve(inv);
    for (let i = 0; i < warm * 60; i++) B.step(1, C.input());
    // the level's own update() is handed the rules' spawnRaid: borrow it from there
    const L = B.g.map.level, up = L.update;
    let api; L.update = (g, dt, a) => { api = a; return up?.call(L, g, dt, a); };
    B.step(1, C.input()); L.update = up;
    api.spawnRaid(B.g, 40);
    let n = 0;
    for (; n < 1500 && live().filter(u => D(u, B.g.boss) < 60).length < 16; n++) B.step(1, { ...C.input(), ax: 0, ay: 0, press: {} });
    for (const k in B.g.boss.cd) B.g.boss.cd[k] = 0;
    B.g.banner = null; B.g.dir.next = B.g.t + 60;
    return [B.g.map.name, B.g.units.length, n, B.mode].join(' ');
  };
  C.go = () => { for (let k = 0; k < 2; k++) B.step(1, C.input()); };
}
const scene = (page, ...a) => page.evaluate(a => window.__cc.scene(...a), a).then(r => console.log(r));
const play = page => page.evaluate(() => window.__cc.go());

export default {
  viewport: [640, 360], poster: 7.6, crf: 28,
  css: 'main{padding:0!important}#game{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;margin:0!important}',
  async setup(page) {
    await page.waitForFunction(() => window.__bh2, null, { timeout: 30000 });
    await page.waitForTimeout(800);
    await page.evaluate(() => { window.__bh2.start(); });
    await page.evaluate(installBot);
    await scene(page, 2, ['swipe', 'breath', 'stomp', 'beam', 'ice'], { breath: 6, swipe: 4, hp: 4 }, 2);
  },
  async play(page, clip) {
    await clip.run(3, () => play(page));
    await scene(page, 4, ['swipe', 'stomp', 'beam', 'breath', 'tail'], { beam: 9, stomp: 6, hp: 9, legend: 1 }, 2);
    await clip.run(3, () => play(page));
    await scene(page, 3, ['swipe', 'ice', 'breath', 'stomp', 'beam'], { ice: 9, beam: 9, tail: 9, hp: 9, breath: 9, legend: 3 }, 2);
    await clip.run(3, () => play(page));
  },
};
