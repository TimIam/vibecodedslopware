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
      await scenery(id === 'jetski' ? 'lagoon' : id).decode();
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
      const speaker = () => page.evaluate(() => __pc.scene.scene.speaker);
      const player = await page.evaluate(() => __pc.scene.scene.player);
      assert.ok(['TOBY','BIG LOU','PIP'].includes(player));
      await button('d',83);
      await button('w',116);
      assert.equal(await select(), 'POWER SWITCH');
      await button('Space',1);
      assert.ok(await page.evaluate(() => __pc.scene.scene.crane.powerOff));
      assert.equal(await speaker(), player);
      await step(104);
      assert.ok(await page.evaluate(async () => !__pc.scene.scene.crane.powerOff &&
        (await import('./js/minigames/arcade.js')).__session.rebooted));
      await button('s',116);
      await button('a',83);
      await button('d',98);
      await button('w',50);
      assert.equal(await speaker(),'LOCAL KID','approaching the kid starts the conversation');
      await step(183);
      assert.equal(await speaker(),player,'the selected mechanic answers');
      await tap(51,95);
      await step(3);
      assert.equal(await select(),'DIET APRICOT');
      assert.equal(await speaker(),player);
      await tap(221,91);
      await step(3);
      assert.equal(await select(),'OUT OF ORDER');
      assert.ok(await room());
      for (const [x,y,name] of [[102,91,'WALL BANGER'],[140,91,'NUT RUN'],[179,91,'CONE ATTACK'],[211,177,'SHRAPNEL'],[255,177,'SCAFFOLD']]) {
        await tap(x,y);
        await step(42);
        assert.equal(await select(),name);
        assert.ok(!await room());
        await button('Space',6);
        await button('ArrowLeft',25);
        await button('Escape',42);
        assert.ok(await room());
      }
      assert.equal(await tokens(),5);
      await tap(330,90);
      await step(42);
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
      await button('Escape', 42);
      await step(260);
      assert.deepEqual(await page.evaluate(() => {
        const {phase,x,z,open} = __pc.scene.scene.crane;
        return [phase,x,z,open];
      }), ['idle',53,0,1], 'finish at chute even when leaving the cabinet');
      assert.ok(await room());
      await tap(262,100);
      await step(1);
      await tap(262,100);
      await step(1);
      assert.equal(await tokens(),10,'change refills six tokens');
    } else if (id === 'snooker') {
      const area = () => page.evaluate(() => __pc.scene.scene.area);
      const cue = () => page.evaluate(() => __pc.scene.scene.cue);
      assert.equal(await area(), 'lounge');
      await tap(278, 181);
      await step(40);
      assert.equal(await area(), 'table');
      await button('m', 1);
      assert.ok(await page.evaluate(() => __pc.scene.scene.frame.versus));
      const start = await cue();
      await button('d', 16);
      await button('s', 12);
      const spin = await cue();
      assert.equal(spin.aim, start.aim);
      assert.ok(spin.tip.x > .3 && spin.tip.y > .2);
      await tap(445, 80);
      await step(1);
      assert.ok((await cue()).tip.x < 0);
      await button('c', 1);
      assert.deepEqual((await cue()).tip, {x: 0, y: 0});
      const hover = async (x, y) => {
        await page.mouse.move(box.x + x * box.width / 512, box.y + y * box.height / 288);
        await step(2);
      };
      await hover(332, 98);
      const upper = await cue();
      assert.ok(upper.aim < -0.2 && upper.power === 0);
      assert.equal(await page.locator('#game').evaluate(c => c.style.cursor), 'crosshair');
      await page.mouse.click(box.x + 332 * box.width / 512, box.y + 98 * box.height / 288, {button:'right'});
      await hover(290, 195);
      assert.equal((await cue()).aim, upper.aim, 'right-click locks the direction');
      await button('a', 1);
      const delta = upper.aim - (await cue()).aim;
      assert.ok(delta>0 && delta*Math.hypot(380,190)<.25, 'subpixel trim while locked');
      assert.equal((await cue()).tip.x,0);
      await button('d',1);
      assert.equal((await cue()).aim,upper.aim);
      await button('q', 1);
      await hover(300, 203);
      assert.ok((await cue()).aim > 0.2);
      const lower = await cue();
      await button('a', 2);
      await button('w', 3);
      assert.ok((await cue()).tip.x<0 && (await cue()).tip.y<0);
      assert.equal((await cue()).aim,lower.aim);
      await button('c', 1);
      await hover(435,169);
      await page.mouse.down();
      await step(2);
      await hover(466,169);
      await page.mouse.up();
      await step(2);
      const preset=await cue();
      assert.ok(!preset.moving && Math.abs(preset.power-.5)<.025,'drag sets power without shooting');
      await button('Escape',1);
      assert.equal((await cue()).power,0);
      const trim = (await cue()).aim;
      await page.keyboard.down('Space');
      await step(34);
      await hover(300, 119);
      assert.equal((await cue()).aim, trim, 'charging preserves keyboard trim');
      await button('Escape', 1);
      await page.keyboard.up('Space');
      await step(2);
      assert.equal((await cue()).power, 0);
      assert.equal(await area(), 'table');
      await hover(335, 154);
      const line = (await cue()).aim;
      await page.mouse.down();
      await step(77);
      await hover(355, 86);
      assert.equal((await cue()).power, 1);
      assert.equal((await cue()).aim, line);
      await page.mouse.up();
      await step(1);
      const speed = await page.evaluate(() => {
        const w = __pc.scene.scene.frame.white;
        return Math.hypot(w.vx, w.vy);
      });
      assert.ok(speed >= 1051.99);
      assert.ok((await cue()).moving);
      await button('Space', 360);
      assert.ok(!(await cue()).moving);
      await button('Escape', 40);
      assert.equal(await area(), 'lounge');
      await tap(203, 88);
      await step(40);
      assert.equal(await area(), 'bar');
      await tap(390, 125);
      await step(180);
      assert.equal(await page.evaluate(() => __pc.scene.scene.order), 'The Chicane');
      const drinks = () => page.evaluate(() => __pc.scene.scene.drinks);
      await button('Enter',1);
      assert.equal(await drinks(),0,'cannot drink while preparing');
      await step(86);
      assert.ok(await page.evaluate(()=>__pc.scene.scene.ready));
      assert.equal(await drinks(),0,'ordering alone does not shorten the guide');
      await tap(409,219);
      await step(85);
      assert.equal(await drinks(),1);
      for(let i=2;i<=4;i++){
        await button('ArrowDown',1);
        await button('Enter',265);
        assert.equal(await drinks(),i-1);
        await button('Enter',82);
        assert.equal(await drinks(),i);
      }
      await tap(50, 274);
      await step(40);
      await button('t', 40);
      assert.equal(await area(), 'table');
      assert.equal(await page.evaluate(() => __pc.scene.scene.frame.shots), 1);
      assert.equal(await drinks(),4);
      await button('Space',10);
      await step(640);
      assert.equal(await drinks(),0,'the incoming player retains their own guide');
    } else if (id === 'hike') {
      const hike = () => page.evaluate(() => __pc.scene.scene.hiking);
      assert.equal((await hike()).zone, 0);
      await button('w', 65); // clear the rocks at the trailhead
      await button('a', 175);
      assert.ok((await hike()).x < -110, 'hike beyond former trail boundary');
      await button('d', 175);
      await button('d', 38);
      await tap(68, 270);
      await step(1210);
      const bridge = await hike();
      assert.ok(bridge.auto && bridge.zone === 2, 'follow trail across Silver Burn');
      await button('c', 35);
      const camera = await hike();
      assert.equal(camera.mode, 'camera');
      await button('ArrowLeft', 21);
      await tap(250, 270);
      await step(20);
      assert.equal((await hike()).time, camera.time, 'pause daylight for photographs');
      assert.equal((await hike()).shots, 1);
      await tap(457, 269);
      await step(2);
      assert.equal((await hike()).mode, 'journal');
      await tap(96, 84);
      await step(2);
      const photo = page.waitForEvent('download', {timeout:5000});
      await tap(452, 270);
      await step(1);
      const image = await photo;
      assert.match(image.suggestedFilename(), /Silver Burn.*\.png/);
      assert.equal(await image.failure(), null);
      await button('Escape', 1);
      await button('Escape', 1);
      assert.equal((await hike()).mode, 'walk');
      await button('Space', 2300);
      assert.equal((await hike()).zone, 6, 'reach the loch');
      assert.equal((await hike()).auto, false);
      await button('Space', 620);
      assert.equal((await hike()).mode, 'end');
      await button('Enter', 3);
      assert.equal((await hike()).zone, 0, 'replay at trailhead');
    } else if (id === 'jetski') {
      await page.keyboard.down('w');
      await step(110);
      assert.ok(await page.evaluate(() => {
        const {p,f,boats,sails} = __pc.scene.scene.ride;
        return [p,f,...boats,...sails].every(c => c.wake.length);
      }), 'all watercraft contribute wakes');
      await button('d', 26);
      const bank = () => page.evaluate(async () => {
        const {bankAngle} = await import('./js/minigames/lagoon.js');
        return bankAngle(__pc.scene.scene.ride.p);
      });
      assert.ok(await bank() > .2, 'lean right');
      await button('a', 80);
      assert.ok(await bank() < -.2, 'lean left');
      await page.keyboard.up('w');
      const stats = await page.evaluate(async () => {
        const {default:make} = await import('./js/minigames/jetski.js');
        const {wakeAt}=await import('./js/minigames/lagoon.js');
        const jump=sp=>wakeAt({x:21,y:0,vx:180,vy:0},[{wake:[{x:0,y:0,nx:1,ny:0,age:1,sp}]}]);
        if(!(jump(160).lift>jump(60).lift && jump(60).height>0 && jump(0).lift===0))throw Error('wake lift');
        const {hulls, WW, S0} = await import('./js/minigames/lagoon.js');
        const drivers = [];
        const random = Math.random;
        let min = Infinity;
        for (const seed of [.1,.9]) {
          const ride = make({A:{sfx(){}}, W:512, H:288, done(){}});
          try {
            Math.random = () => seed;
            ride.enter();
          } finally {
            Math.random = random;
          }
          const {p,f} = ride.ride;
          drivers.push([p.driver,f.driver]);
          for (let i=0;i<7200;i++) {
            const chase = Math.atan2(f.y-p.y,f.x-p.x)-p.a;
            const steer = i<3600 ? Math.sign(Math.sin(chase)) : Math.sin(i/117);
            ride.update(1/60,{held:k=>k==='KeyW',axis:x=>x*steer});
            min = Math.min(min,Math.hypot(p.x-f.x,p.y-f.y));
          }
        }
        return {drivers,min,dimensions:[WW,S0,hulls.sail.length,hulls.launch.length]};
      });
      assert.deepEqual(stats.dimensions,[10800,8040,132,153]);
      assert.deepEqual(stats.drivers,[['sanna','nico'],['nico','sanna']]);
      assert.ok(stats.min > 57.9, 'companion yields to pursuit and swerves');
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
