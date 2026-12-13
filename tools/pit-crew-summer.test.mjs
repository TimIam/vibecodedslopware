// Run with the local tools/dev.mjs server and Chrome. No production saves are read or written.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 1024, height: 628 } });
  const faults = [];
  page.on('pageerror', (e) => faults.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|Summer sprites/.test(m.text())) faults.push(m.text());
  });
  await page.goto('http://localhost:' + (process.env.PORT || 3187) + '/pit-crew-2027/?splash=0#summer');
  await page.waitForFunction(() => window.__pc?.scene);
  await page.evaluate(() => (__pc.speed = 0));
  const step = (n) => page.evaluate((n) => __pc.step(n), n);
  const button = async (k, n) => {
    await page.keyboard.down(k);
    await step(n);
    await page.keyboard.up(k);
    await step(1);
  };
  const box = await page.locator('#game').boundingBox();
  const tap = (x, y) => page.touchscreen.tap(box.x + (x * box.width) / 512, box.y + (y * box.height) / 288);
  const before = await page.evaluate(() => JSON.stringify(__pc.save()));
  for (const id of ['river', 'arcade', 'snooker', 'jetski', 'hike']) {
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => __pc.scene.scene);
    await page.evaluate(async (id) => {
      const { scenery } = await import('./js/minigames/holiday.js');
      await scenery(id).decode();
    }, id);
    await step(35);
    if (id === 'river') {
      // Halfway out after 93 ticks, halfway back after another 27.
      // Read the yellow pointer in logical pixels, independent of display scale.
      const pointer = () => page.locator('#game').evaluate((canvas) => {
        const { width, height } = canvas;
        const pixels = canvas.getContext('2d').getImageData(0, Math.floor(262.5*height/288), width, 1).data;
        for (let x = Math.floor(width/4); x < width*3/4; x++) {
          const [r,g,b] = pixels.subarray(4*x, 4*x+3);
          if (r > 210 && g > 175 && b < 175) return x*512/width;
        }
        return -1;
      });
      await button('Space', 93);
      assert.ok(Math.abs(await pointer() - 270) < 3, 'half-speed power');
      await button('Space', 27);
      assert.ok(Math.abs(await pointer() - 214) < 3, 'half-speed accuracy');
      await step(26);
      await button('Space', 19);
      await step(95);
    } else if (id === 'arcade') {
      const room = () => page.evaluate(() => __pc.scene.scene.inRoom);
      const select = () => page.evaluate(() => __pc.scene.scene.selection);
      const tokens = () => page.evaluate(async () => (await import('./js/minigames/arcade.js')).__session.tokens);
      assert.ok(await room(), 'start in the arcade');
      for (const [x, name] of [[96,'WALL BANGER'],[155,'NUT RUN'],[214,'CONE ATTACK'],[274,'SHRAPNEL'],[330,'SCAFFOLD']]) {
        await tap(x,145);
        await step(42);
        assert.equal(await select(),name);
        assert.ok(!await room());
        await button('Space',6);
        await button('ArrowLeft',25);
        await button('Escape',42);
        assert.ok(await room());
      }
      assert.equal(await tokens(),5);
      await button('ArrowRight',1);
      await button('Enter',40);
      assert.equal(await select(),'CLAW & ORDER');
      await button('v',24);
      await button('w',12);
      await button('d',16);
      await tap(206,124);
      await step(5);
      assert.equal(await tokens(),5,'aiming is free');
      await tap(450,244);
      await step(78);
      assert.equal(
        await page.evaluate(async () => (await import('./js/minigames/arcade.js')).__session.tokens),
        4,
      );
      await step(260);
      await button('Escape', 42);
      assert.ok(await room());
      await tap(38,152);
      await step(1);
      await tap(38,152);
      await step(1);
      assert.equal(await tokens(),10,'change refills six tokens');
    } else if (id === 'snooker') {
      await button('v', 3);
      await button('Space', 62);
      await step(45);
    } else {
      await button('w', 110);
      await button('d', 47);
      await step(18);
    }
    await tap(445, 12);
    await page.waitForFunction(() => !__pc.scene.scene);
    await button('ArrowDown', 1);
  }
  assert.equal(await page.evaluate(() => JSON.stringify(__pc.save())), before);
  const midseason = await page.evaluate(() => {
    const save = __pc.save();
    save.mode = 'long';
    __pc.bot = true;
    for (let r = 0; r < 6; r++) {
      __pc.race(r, 'long');
      __pc.key('enter');
      const race = __pc.scene;
      for (let i = 0; i < 45000 && __pc.scene === race; i++) race.update(1 / 60);
      __pc.key('enter');
    }
    __pc.step(1);
    return __pc.scene === __pc.breakScene && save.round === 6;
  });
  assert.ok(midseason);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => __pc.scene.scene);
  await step(60);
  await tap(445, 12);
  assert.ok(await page.evaluate(() => __pc.save().breakDone && __pc.scene !== __pc.breakScene));
  assert.deepEqual(faults, []);
  console.log('Summer Shutdown passed free play and the long-season handoff.');
} finally {
  await browser.close();
}
