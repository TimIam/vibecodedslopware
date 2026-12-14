// Run against a local game with its __bh3 test interface enabled.
// node the-endgame-is-3d/tools/cameras.mjs http://localhost:3141/the-endgame-is-3d/
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = new URL(process.argv[2] || 'http://localhost:3141/the-endgame-is-3d/');
url.searchParams.set('graphics','dust');
url.searchParams.set('camera','first');
const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']});
try {
  const page = await browser.newPage({viewport:{width:960,height:600},reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
  await page.goto(url.href);
  await page.waitForSelector('.titleStage.on');
  await page.click('#titleStyle');
  await page.waitForSelector('[data-camera=first][aria-pressed=true]');
  await page.click('[data-camera=third]');
  await page.click('#graphics .goBack');
  await page.click('[data-go=new]');
  const shot = async mode => {
    const current = await page.evaluate(() => {
      __bh3.shot();
      return localStorage.getItem('bosshours.camera3d');
    });
    assert.equal(current,mode);
  };
  await page.evaluate(() => {
    __bh3.freeze();
    __bh3.g.boss.face = Math.PI/2;
  });
  await shot('third');
  for (const key of ['w','d']) {
    await page.keyboard.down(key);
    const { ax, ay } = await page.evaluate(() => __bh3.input());
    assert(key==='w' ? ay>.999 : ax<-.999);
    await page.keyboard.up(key);
  }
  await page.waitForSelector('#playControls .keyGuide');
  await page.keyboard.down('w');
  await page.keyboard.press('Shift');
  const hop = await page.evaluate(() => {
    const game = __bh3, b = game.g.boss, start = b.y;
    game.step(16,game.input());
    const apex = b.z, distance = b.y - start;
    game.step(18,{ ax:1, ay:0 });
    return { apex, distance, landed:b.z === 0 && !b.hopT };
  });
  await page.keyboard.up('w');
  assert(hop.apex > 7 && hop.distance > 4 && hop.landed);
  for (let i=1; i<=8; i++) {
    await page.evaluate(n => __bh3.jump(n),i);
    for (const mode of ['first','overhead','third']) {
      await page.keyboard.press(i % 2 ? 't' : 'v');
      await shot(mode);
    }
  }
  await page.reload();
  await page.waitForSelector('.titleStage.on');
  await page.click('#titleStyle');
  await page.waitForSelector('[data-camera=third][aria-pressed=true]');
  assert.deepEqual(errors,[]);
  console.log('Camera switching, movement, hopping and saved selection passed on Dustwave.');
} finally {
  await browser.close();
}
