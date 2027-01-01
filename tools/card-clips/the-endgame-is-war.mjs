// The map, then two real battles with both sides run by the game's own captains.
const A = ['general', 'sword', 'sword', 'spear', 'pike', 'archer', 'archer', 'knight', 'knight', 'catapult', 'cannon', 'cannon'], D = ['general', 'risen', 'spear', 'spear', 'sword', 'graveguard', 'archer', 'archer', 'lightcav', 'horsearcher'];
const battle = (page, o, t, cam) => page.evaluate(([o, t, cam]) => {
  const W = window.__war; if (W.G.battle) { W.G.battle.b.withdraw(0); W.G.battle.finish(); }
  W.fight(o); const B = W.G.battle, b = B.b; B.act('begin'); b.ai = [true, true]; while (b.t < t && !b.over) { B.v.sync(); b.step(0.05); b.ev.length = 0; } B.v.sync(); const u = b.units.slice().sort((p, q) => q.eng - p.eng)[0], a = B.v.at; a.x = a.x1 = u.x + (cam[2] || 0); a.z = a.z1 = u.z; a.y = null; a.d = a.d1 = cam[0]; a.yaw = a.yaw1 = cam[1];
}, [o, t, cam]);
const turn = page => page.evaluate(() => { const a = window.__war.G.battle.v.at; a.yaw1 += 0.0035; a.d1 *= 0.9985; });
export default {
  path: '/the-endgame-is-war/', css: '.site-topbar,#bui,#ui,#labels,#modal,#toast{display:none!important}#stage{inset:0!important}', viewport: [960, 540], poster: 4, crf: 29,
  async setup(page) {
    await page.waitForFunction(() => window.READY, null, { timeout: 90000 });
    await page.evaluate(() => { const W = window.__war; W.start({ player: 'crown', seed: 5, level: 1 }); dispatchEvent(new Event('resize')); const v = W.G.view; v.look(113, 62, 260); Object.assign(v.at, { x: v.at.x1, z: v.at.z1, d: 260, yaw: 0.4, yaw1: 0.4 }); });
  },
  async play(page, clip) {
    await clip.run(2.4, () => page.evaluate(() => { const a = window.__war.G.view.at; a.yaw1 += 0.002; a.d1 *= 0.992; }));
    await battle(page, { x: 137, y: 84, att: A, def: D, season: 1 }, 33, [130, 0.5]); await clip.run(3.4, () => turn(page));
    await battle(page, { x: 113, y: 66, place: 'kingsrest', walls: 2, af: 'barrow', df: 'crown', att: A, def: ['general', 'levy', 'sword', 'spear', 'spear', 'archer', 'archer', 'halberd'], season: 1 }, 78, [210, 0.9]); await clip.run(3.4, () => turn(page));
  },
};
