// A real "Blind date" game (the solo mode with a bot partner), our own boss steered by the game's bot too.
const begin = (page, n) => page.evaluate(async n => {
  const w = window.__we;
  w.solo({ n, kits: [0, 1].map(() => ({ owned: ['swipe', 'stomp', 'breath', 'roar', 'beam'], lvl: { stomp: 1, breath: 1, beam: 1 }, slots: ['swipe', 'stomp', 'breath', 'beam', null], points: 0, hp: 0 })) });
  const bot = w.createBot(1); w.auto = (g, i) => { const k = g.who; g.who = i; const r = bot(g, i); g.who = k; return r; };
}, n);
const state = page => page.evaluate(() => { const w = window.__we, g = w.G; return JSON.stringify({ mode: w.mode, panel: w.panel, ok: w.levelOk, hold: g?.hold?.id, anime: w.anime.on, map: g?.map.name, units: g?.units.length, t: g?.t, love: g?.love, slots: g?.kits.map(k => k.slots) }); });
async function ready(page, clip, n, warm) {
  await begin(page, n);
  for (let i = 0; i < 60; i++) {
    await clip.skip(0.5); await page.waitForTimeout(100);
    if (await page.evaluate(() => { const w = window.__we; if (w.anime.on && !w.anime.done) w.anime.skip(); return w.levelOk && w.G && !w.G.hold && !w.anime.on; })) break;
  }
  await clip.skip(warm);
  // a 40-man (the level's own update() is handed the rules' spawnRaid: borrowed from there) and a nearly full bond, so
  // the two of them have a crowd to use the WE attack on; their abilities wait until
  // the crowd has arrived, which is when the shot starts
  await page.evaluate(() => {
    const g = window.__we.G, L = g.map.level, up = L.update;
    L.update = (g, dt, api) => { L.update = up; api.spawnRaid(g, 40); g.dir.next = g.t + 90; return up?.call(L, g, dt, api); };
  });
  for (let i = 0; i < 90; i++) {
    await clip.skip(0.25);
    if (await page.evaluate(() => { const g = window.__we.G; for (const k of g.kits) { k.boss.hp = Math.max(k.boss.hp, k.boss.maxhp * 0.7); for (const a of ['swipe', 'stomp', 'breath', 'beam', 'roar']) k.boss.cd[a] = 1; } g.love = Math.min(g.love, 0.9); return g.units.filter(u => !u.dead && !u.gone && g.kits.some(k => Math.hypot(u.x - k.boss.x, u.y - k.boss.y) < 60)).length > 14; })) break;
  }
  await page.evaluate(() => { const g = window.__we.G; g.banner = null; g.love = 0.995; for (const k of g.kits) for (const a in k.boss.cd) k.boss.cd[a] = 0; });
  console.log(n, await state(page));
}
export default {
  path: '/the-endgame-is-we/?skip=1&graphics=sugar',
  css: 'main{inset:0!important}',
  viewport: [960, 540], poster: 1.6, crf: 29,
  async setup(page, clip) {
    await page.evaluate(() => { document.querySelector('.site-topbar')?.remove(); dispatchEvent(new Event('resize')); });
    await page.waitForFunction(() => window.READY, null, { timeout: 90000 });
    await ready(page, clip, 1, 1);
  },
  async play(page, clip) {
    await clip.run(3);
    await ready(page, clip, 2, 3);
    await clip.run(3);
    await ready(page, clip, 5, 3);
    await clip.run(3);
  },
};
