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
  // (Shift used to make the boss hop: it stays on the ground now, and keeps walking)
  const walk = await page.evaluate(() => {
    const game = __bh3, b = game.g.boss, start = b.y;
    let top = 0;
    for (let i=0; i<16; i++) { game.step(1,game.input()); top = Math.max(top,b.z || 0); }
    return { top, distance:b.y - start, guide:document.querySelector('#playControls').textContent };
  });
  await page.keyboard.up('w');
  assert(walk.top === 0 && walk.distance > 4 && !/hop/i.test(walk.guide));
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
  console.log('Camera switching, movement and saved selection passed on Dustwave.');
} finally {
  await browser.close();
}
