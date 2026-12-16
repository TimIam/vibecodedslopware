// Run with tools/dev.mjs on localhost. Isolated Chrome profile.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (/GL_INVALID|Using sprite renderer/.test(m.text())) errors.push(m.text());
  });
  const root = 'http://localhost:' + (process.env.PORT || 3187) + '/pit-crew-2027/';
  await page.goto(root + '?splash=1');
  assert.equal(await page.title(), "Pit Crew '27");
  assert.equal(await page.evaluate(() => SlopwareSplash.playing), false);
  await page.locator('#enter').click();
  await page.waitForFunction(() => SlopwareSplash.playing);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__pc?.scene);
  await page.evaluate(() => (__pc.speed = 0));
  const result = await page.evaluate(async () => {
    const check = (v, m) => {
      if (!v) throw Error(m);
    };
    const { catchBand, PitStop } = await import('./js/stop.js');
    const { Race } = await import('./js/race.js');
    const { calendar } = await import('./js/season.js');
    const { makeRadar } = await import('./js/radar.js');
    for (const [err, grade] of [
      [-0.261, 'miss'],
      [-0.26, 'good'],
      [-0.1, 'perfect'],
      [0, 'perfect'],
      [0.26, 'good'],
      [0.261, 'miss'],
    ]) {
      check(catchBand(err) === grade, 'stop margin ' + err);
    }
    const { Director } = await import('./js/banter.js');
    const { courseFor, gridX } = await import('./js/track.js');
    const radio = new Director({},()=>.5);
    for(const order of ['box','stay out','box again']){
      radio.say([['dev',order]],{},3);
      radio.update(1/60,false);
    }
    check(radio.cur.text==='box again' && !radio.queue.length,'latest order only');
    const { finishRadio } = await import('./js/banter.js');
    for (const [a,b,want] of [[0,0,'DOUBLE'],[1,0,'PODIUM'],[0,1,'WIN'],[1,1,undefined]]) {
      check(finishRadio([{pos:1,penalty:a},{pos:2,penalty:b}]).pool === want, 'penalty-aware radio');
    }
    const target = document.createElement('canvas');
    target.width = 512;
    target.height = 288;
    let fronts = 0;
    for (const track of calendar('long')) {
      const race = new Race(track, { seed: 13, flagChance: 0 });
      const {point,nodes}=courseFor(track);
      const metres=nodes.reduce((sum,[x,z],i)=>{
        const [u,v]=nodes[(i+1)%nodes.length];
        return sum+Math.hypot(x-u,z-v);
      },0);
      check(Math.abs(metres-track.length)<.001,'circuit length');
      for(const [i,c] of race.order.entries()){
        const [x,z]=point(c.dist);
        check(c.dist<0 && Math.abs(x-gridX(i))<.001 && z===-13,'grid '+track.id);
      }
      race.start();
      const radar = makeRadar(track);
      for (const w of track.weather) {
        for (const c of race.cars) {
          c.dist = w.lap - 0.02;
          c.plans = [];
          c.fuel = 4;
          c.box = false;
          c.state = 'run';
        }
        race.time = 1;
        race.update(1 / 60);
        check(race.wetTarget !== w.wet, 'premature front');
        const scan = race.scan;
        for (const c of race.cars) c.dist = w.lap + 0.001;
        for (let i = 0; i < 17; i++) race.update(1 / 60);
        check(scan === race.scan, 'scan changed early');
        radar(target.getContext('2d'), race.scan, race.wetTarget);
        for (let i = 0; i < 4; i++) race.update(1 / 60);
        check(race.scan !== scan && race.wetTarget === w.wet, 'scan / rain disagreement');
        radar(target.getContext('2d'), race.scan, race.wetTarget);
        fronts++;
      }
    }
    const desert = calendar('long').find((t) => t.theme === 'desert' && t.weather.length);
    const race = new Race(desert, { flagChance: 0 });
    race.start();
    const [a, b] = race.cars;
    const stop = (car) =>
      new PitStop({ car, track: desert, rng: race.r, compound: 'wet', fuelNow: 1, fuelNeed: 2 });
    for(const error of [-.2,-.08,.08,.2]){
      const st=stop(a);
      st.update(1.7+error);
      const x=st.carX;
      st.press('space');
      check(st.carX===x && Math.sign(st.offset)===Math.sign(error),'catch without snapping');
      st.update(st.gather + st.pushTime/2);
      check(Math.abs(st.offset-st.startOffset/2)<.0001,'correction in motion');
      st.update(st.pushTime/2);
      check(st.offset===0,'correction complete');
    }
    for (const n of [5,8]){
      const track={...desert, mods:n===5?[]:['cold']};
      const st=new PitStop({car:a,track,rng:race.r,compound:'wet',fuelNow:1,fuelNeed:2});
      st.stopCar(1);
      const w=st.wheels[0];
      st.jacks[w.end].st='up';
      for(let i=0;i<n;i++){
        st.press(w.key);st.releaseKey(w.key);
        check(w.st===(i===n-1?'swap':'off'),'wheel gun taps');
      }
      st.update(.34);
      check(w.st==='on' && !('initialWear' in st.result()),'pre-warmed tyre');
    }
    const service = (car) => race.service(car, { tyres: false, fuel: 2 });
    const setLap = (lap) => {
      for (const c of race.cars) c.dist = lap;
      race.time += 1;
      race.update(1 / 60);
    };
    const rainLap = desert.weather[0].lap;
    setLap(rainLap);
    check(race.wetTarget > 0 && race.sandBlowing, 'sand stopped with first drops');
    service(a);
    setLap(rainLap + 0.99);
    check(race.sandBlowing && stop(a).intake, 'sand exposure before cutoff');
    b.state = 'box';
    service(b);
    setLap(rainLap + 1);
    check(!race.sandBlowing && !stop(b).intake && stop(a).intake, 'sand carried by exposed car only');
    service(a);
    setLap(rainLap + 1.5);
    check(!stop(a).intake && !stop(a).mods.has('sand') && stop(a).mods.has('heat'), 'one final clean');
    check(desert.mods.includes('sand'), 'calendar mutated');
    const { portrait } = await import('./js/gfx.js'),
      { PEOPLE } = await import('./js/data.js'),
      custom = await import('./js/custom.js');
    const sprite = () => portrait(PEOPLE.nico).toDataURL();
    const before = sprite();
    custom.set('helmet', '#2457d6');
    custom.apply();
    check(before !== sprite(), 'helmet keying');
    custom.reset();
    __pc.race(0);
    __pc.key('enter');
    __pc.step(500);
    const scene = __pc.scene,
      S = scene.S;
    const rival = S.race.cars[2], oldState = rival.state;
    rival.state = 'box';
    scene.actions(['w']);
    check(S.showRadar, 'rival stop should allow radar');
    rival.state = oldState;
    scene.actions(['w']);
    check(!S.showRadar, 'toggle back to map');
    scene.actions(['box11']);
    scene.actions(['box7']);
    __pc.step(1);
    check(S.pickers.length === 2 && S.pickers[0].car.i === 1, 'picker priority');
    scene.actions(['pick_hard']);
    scene.actions(['pick_soft']);
    const canvas = document.querySelector('#game');
    let flashes = 0,
      last = false;
    for (let i = 0; i < 18; i++) {
      __pc.step(i ? 1 : 0);
      check(S.pickers.length === 2 && S.pickers[0].choice === 'hard', 'locked confirmation');
      const lit =
        canvas
          .getContext('2d')
          .getImageData(((512 - 150 + 61.5) * canvas.width) / 512, (159.5 * canvas.height) / 288, 1, 1).data[0] ===
        255;
      if (lit && !last) flashes++;
      last = lit;
    }
    check(flashes === 4, 'tyre confirmation pulses');
    __pc.step(1);
    check(S.pickers.length === 1 && S.pickers[0].car.i === 0, 'manual dismissal');
    return fronts;
  });
  await page.keyboard.press('Tab');
  assert.equal(
    await page.evaluate(() => {
      const S = __pc.scene.S;
      const [a, b] = S.race.cars;
      if (a.box || S.pickers.length || !b.box) return false;
      b.dist = 0.9299;
      b.lapsDone = 0;
      __pc.step(5);
      if (S.pickers.length) return false;
      __pc.step(145);
      __pc.scene.actions(['w']);
      return !S.showRadar && S.stop?.compound === 'hard';
    }),
    true,
  );
  await page.evaluate(() => {
    __pc.bot = true;
    __pc.step(860);
    __pc.bot = false;
  });
  const active = () => page.evaluate(() => __pc.scene.S.replay.active);
  const holdReplay = async () => {
    await page.evaluate(() => __pc.step(59));
    assert.equal(await active(), false);
    await page.evaluate(() => __pc.step(1));
    assert.equal(await active(), true);
  };
  await page.keyboard.down('r');
  await holdReplay();
  await page.keyboard.up('r');
  const clock = await page.evaluate(() => __pc.scene.S.race.time);
  await page.keyboard.press('ArrowRight');
  await page.evaluate(() => __pc.step(240));
  assert.equal(await page.evaluate(() => __pc.scene.S.race.time), clock);
  await page.keyboard.press('Escape');
  await page.evaluate(() => __pc.step(2));
  const canvas = await page.locator('#game').boundingBox();
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height * 277 / 288);
  await page.mouse.down();
  await page.evaluate(() => __pc.step(45));
  await page.mouse.up();
  await page.mouse.down();
  await holdReplay();
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const save = __pc.save();
    save.mode = 'long';
    save.round = 12;
    save.team.brw = 234;
    save.results = [
      { a: 1, b: 2 },
      { a: 3, b: 9 },
    ];
    localStorage.setItem('pitcrew27.v1', JSON.stringify(save));
  });
  await page.goto(root + '?splash=0');
  await page.waitForFunction(() => window.__pc?.scene);
  await page.evaluate(() => {
    __pc.speed = 0;
    __pc.go('title');
    __pc.step(313);
    __pc.key('up');
    __pc.key('enter');
    __pc.key('enter');
  });
  await page.waitForFunction(() => __pc.scene.scene);
  await page.evaluate(() => {
    __pc.go('season');
    __pc.step(610);
    __pc.key('right');
    __pc.key('enter');
  });
  await page.waitForFunction(() => __pc.scene === __pc.laurelsScene && __pc.scene.scene);
  const game=await page.locator('#game').boundingBox();
  const drink=async (x,y)=>{
    await page.mouse.click(game.x+x*game.width/512,game.y+y*game.height/288);
    return page.evaluate(()=>{__pc.step(2);return __pc.scene.scene.scotch;});
  };
  for(const n of [.75,.5,.25,0,0])assert.equal(await drink(366,146),n);
  assert.equal(await drink(389,137),1,'refill from decanter');
  await page.mouse.move(540, 568);
  await page.keyboard.press('l');
  await page.evaluate(() => {
    __pc.step(32);
    __pc.step(78);
  });
  assert.deepEqual(errors, []);
  console.log(
    'Passed launch, ' +
      result +
      ' weather transitions, timing, radio livery, double call, TAB, free play and trophy room.',
  );
} finally {
  await browser.close();
}
