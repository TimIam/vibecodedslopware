// Usage with the site's local dev server running: node tools/check-play.mjs [port]
// Disposable Chrome profile. Do not join public rooms or send gameplay telemetry.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const port = Number(process.argv[2]) || 3131;
const browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 830 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.route('**/api/**', r => r.abort());
  await page.route('**/*supabase*', r => r.abort());
  await page.routeWebSocket('**/*', ws => ws.close());
  await page.addInitScript(() => localStorage.setItem('pftc-save', 'v1-marker'));
  await page.goto('http://localhost:' + port + '/par-for-the-curse-v2/');
  await page.waitForFunction(() => window.__g?.S.mode === 'title');
  const ascent = await page.evaluate(async () => (await import('./tools/ascent-check.mjs')).checkAscent(window.__g));
  assert.equal(ascent.lines.length, 9);
  console.log('All greens reachable. Roll to base in', ascent.fullFallSeconds, 's.');
  await page.locator('#play').click();
  const opening = await page.evaluate(() => {
    const g = window.__g, { S, tick, keys } = g;
    tick(225);
    const mouse = (button, down) => document.getElementById('game').dispatchEvent(
      new MouseEvent(down ? 'mousedown' : 'mouseup', { bubbles: true, button }));
    const move = (n, dx = 0) => {
      for (let i = 0; i < n; i++) { g.input(dx/n, 0); tick(1); }
    };
    function stroke(back, across, frames) {
      mouse(0, true); move(24, -back); move(14); move(frames, across);
      mouse(0, false); tick(18);
      for (let i = 0; S.ballLive && i < 1200; i++) tick(1);
      if (S.ballLive || !Number.isFinite(g.ball.p.length())) throw Error('Shot failed to settle');
      return S.shotInfo?.kind;
    }
    g.walkTo = (p, radius) => {
      keys.add('shift'); keys.add('w');
      for (let i = 0; S.golferG.distanceTo(p) > radius && i < 900; i++) {
        S.camYaw = Math.atan2(p.x - S.golferG.x, p.z - S.golferG.z);
        tick(1);
      }
      keys.clear(); tick(18);
      if (S.golferG.distanceTo(p) > radius) throw Error('Cannot reach ' + p.toArray());
    };
    mouse(2, true); mouse(2, false);
    mouse(0, true); tick(100); mouse(0, false); tick(20);
    if (S.strokes) throw Error('Holding and releasing fired a shot');
    const drive = stroke(336, 600, 10);
    g.walkTo(g.ball.p, 1.9);
    g.setClub(0); g.toggleGolf(); tick(35);
    const putt = stroke(219, 438, 9);
    return [drive, putt, S.best, S.strokes];
  });
  assert.deepEqual(opening, ['pure', 'putt', 1, 2]);
  await page.waitForFunction(() => window.__g.S.awaitPark === 1);
  const road = await page.evaluate(() => {
    const g = window.__g, {S, course, keys, tick} = g;
    g.walkTo(course.holes[1].tee, 1.3);
    g.walkTo(g.carts[0].pos, 1.6);
    g.interact();
    const c = S.cart, F = course.holes[1].frame;
    const route = course.cartRoute[1].map(p => F.local(p));
    function line(x) {
      const i = route.findIndex(p => p.x >= x);
      if (i < 1) return -15.6;
      const a = route[i-1], b = route[i];
      return a.z + (b.z-a.z) * (x-a.x)/(b.x-a.x);
    }
    for (let j = 0; j < 1350 && S.awaitPark; j++) {
      const { x, z } = F.local(c.pos), ahead = Math.max(1.3, Math.abs(c.speed)*0.4);
      const err = F.yaw - Math.atan2(line(x+ahead)-z, ahead) - c.yaw;
      keys.clear();
      if (Math.abs(err) > 0.04) keys.add(err > 0 ? 'a' : 'd');
      if (c.speed < 7.5) keys.add('w');
      if (c.speed > 8.1) keys.add(' ');
      tick(1);
    }
    keys.clear(); keys.add(' '); tick(45); keys.clear();
    g.interact(); g.walkTo(g.ball.p, 1.65);
    g.setClub(2); g.toggleGolf();
    return [S.mode, S.hole, S.awaitPark, S.bays];
  });
  assert.deepEqual(road, ['address', 2, 0, 2]);
  console.log('First drive, putt, cart puzzle and next stance passed.');
  await page.reload();
  await page.waitForFunction(() => window.__g?.S.mode === 'title');
  assert.deepEqual(await page.evaluate(() => [window.__g.S.hole, window.__g.S.bays, localStorage.getItem('pftc-save')]), [2, 2, 'v1-marker']);
  await page.locator('#play').click();
  const fall = await page.evaluate(() => {
    const g = window.__g, { S, tick } = g;
    g.teleport(9); g.leaveAddress();
    for (const w of g.course.winds) w.gust.v = 1;
    S.shotY = 162 + g.course.holes[1].tee.y; S.shotHole = 9;
    g.put(6.2, S.shotY, -711);
    g.ball.v.z = 28;
    tick(120);
    if (!S.rollingBack) throw Error('Missed downhill roll');
    g.resetBall();
    if (!S.ballLive) throw Error('Reset cancelled a downhill roll');
    for (let i = 0; S.ballLive && i < 3600; i++) tick(1);
    g.resetBall();
    return [S.hole, S.falls, S.best, Math.round(g.ball.p.y), S.ballLive];
  });
  assert.deepEqual(fall, [1, 1, 8, 0, false]);
  console.log('V1 isolation, resume and downhill recovery passed.');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
