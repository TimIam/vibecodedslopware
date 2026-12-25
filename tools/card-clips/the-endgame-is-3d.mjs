// Real runs of the 3D game in its Realism look, steered by the same bot as the pixel game's clip (the hooks match).
import { installBot, scene } from './the-endgame-is-me.mjs';
const play = page => page.evaluate(() => window.__cc.go(2));
const camera = (page, mode) => page.evaluate(m => document.querySelector(`[data-camera=${m}]`).click(), mode);
const RAID = 'W.TEST.spawnRaid(g, 40);';

export default {
  path: '/the-endgame-is-3d/?graphics=real',
  css: 'main{inset:0!important}#playControls{display:none!important}',
  viewport: [960, 540], poster: 7.2, crf: 29,
  async setup(page) {
    await page.waitForFunction(() => window.__bh3, null, { timeout: 60000 });
    for (let i = 0; i < 60 && !(await page.evaluate(() => window.__bh3.booted)); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
    await page.evaluate(() => window.__bh3.assetsReady);
    await page.evaluate(installBot, '__bh3');
    // the page keeps room for the site bar: without it the game fills the window
    await page.evaluate(() => { document.querySelector('.site-topbar')?.remove(); dispatchEvent(new Event('resize')); });
    await camera(page, 'third');
    console.log(await scene(page, '__bh3', 4, ['beam', 'breath', 'stomp', 'ice'], 2, RAID));
    await page.waitForTimeout(1500);   // the camera's name fades
  },
  async play(page, clip) {
    await clip.run(3.2, () => play(page));
    await camera(page, 'overhead');
    console.log(await scene(page, '__bh3', 3, ['breath', 'stomp', 'beam', 'ice'], 3, RAID));
    await clip.skip(1.5);
    await clip.run(3, () => play(page));
    await camera(page, 'third');
    console.log(await scene(page, '__bh3', 1, ['breath', 'stomp', 'beam', 'charge'], 0, RAID));
    await clip.skip(1.5);
    await clip.run(3.2, () => play(page));
  },
};
