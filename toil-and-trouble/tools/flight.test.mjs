// Run with node --test tools/flight.test.mjs. No canvas, timeouts or frame skips.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allLevels } from '../js/worlds.js';
import { createWorld, step, T } from '../js/world.js';

const stages = allLevels();
function start(level, witch = 'mags') {
  return createWorld(level, { cards: 0, lives: 5 }, { nofx: true, party: [witch, witch === 'mags' ? 'pip' : 'mags'] });
}

test('Mags clears five tiles, glides on hold and drops on release without a pickup', () => {
  const g = start(stages[0]), p = g.p;
  for (let i = 0; i < 15; i++) step(g, {});
  const y = p.y;
  for (let i = 0; i < 30; i++) step(g, { jump: 1 });
  assert.ok(y - p.y > 4.8 * T && p.floating && !p.mount && p.vy < 1.3);
  step(g, {});
  assert.ok(!p.floating && p.vy > 1.5);
  step(g, { jump: 1 });
  assert.ok(p.floating);
  for (let i = 0; i < 80; i++) step(g, { jump: 1 });
  assert.ok(p.onGround && !p.floating);
});

for (const L of stages.filter(l => !l.isBoss)) {
  test(L.id + ' follows every chain through both lanes and lands', () => {
    const g0 = start(L);
    const pots = g0.ents.filter(c => c.type === 'cannon' && c.room === null);
    assert.equal(pots.length, L.cannons.length);
    assert.deepEqual(g0.ents.filter(e => e.type === 'letter').map(e => e.i).sort(), [0, 1, 2, 3]);
    for (const c of pots) assert.ok(c.link || c.exit, 'dangling link');
    const entries = pots.filter(c => !pots.some(other => other.link === c || other.high === c));
    assert.ok(entries.length >= 2);
    for (const first of entries) {
      for (const jump of first.high ? [0, 1] : [0]) for (const witch of ['mags', 'pip']) for (const act of [0, 1]) {
        const g = start(L, witch), p = g.p;
        g.frame = witch === 'mags' ? 2 : 55;
        const entry = g.ents.find(e => e.type === 'cannon' && e.x0 === first.x0 && e.y0 === first.y0);
        const label = witch + ' at ' + (entry.x0 + 12) / T + (jump ? ' high' : ' low');
        p.x = entry.x + 20 - p.w / 2; p.y = entry.y + 20 - p.h / 2;
        p.cartSpd = L.railSpeed || 0;
        step(g, {});
        assert.equal(p.cannon, entry, label);
        let last = entry;
        for (let i = 0; i < 200 && (p.state === 'cannon' || p.state === 'blast'); i++) {
          step(g, { jump, act });
          if (p.state === 'blast' && act) assert.ok(Math.abs(Math.hypot(p.vx, p.vy) - 14) < 0.01, label);
          if (p.cannon && last !== p.cannon) {
            assert.equal(p.cannon, jump && last.high ? last.high : last.link, label);
            last = p.cannon;
          }
        }
        assert.ok(last.exit, label + ' missed a launcher');
        assert.equal(p.state, L.rail ? 'cart' : 'normal', label);
        assert.ok(Math.abs(p.x + p.w / 2 - last.aim[0]) <= 8, label + ' missed exit');
        if (jump) assert.ok(g.run.got >= 10, label + ' missed deck');
        for (let i = 0; !p.onGround && i < 50; i++) step(g, {});
        assert.ok(p.onGround && g.partner && p.state !== 'dead', label + ' unsafe landing');
      }
    }
  });
}

// Only normal controller inputs from spawn to goal. Run to the flank away from
// the boss (nearer flank for Cupid) and jump as the launchers recharge.
function fight(L, witch = 'mags') {
  const g = start(L, witch), p = g.p;
  const sides = g.ents.filter(e => e.type === 'cannon' && !e.track);
  for (let i = 0; i < 2400 && p.state !== 'dead' && g.state !== 'clear'; i++) {
    const x = p.x + p.w / 2;
    const goal = g.ents.find(e => e.type === 'goal');
    const pot = (g.boss.B.fly ? x < g.map.wpx / 2 : g.boss.x + g.boss.w / 2 > g.map.wpx / 2) ? sides[0] : sides[1];
    const dx = goal ? (p.y + p.h < 144 ? 192 : goal.x + 16) - x : pot.x + 20 - x;
    const dir = dx - p.vx * 4;
    const jump = !goal && !g.boss.dying && (((pot.cool < 20 || g.boss.B.fly) && Math.abs(dx) < 64) || (Math.abs(dx) > 64 && p.onGround && p.y > 108));
    step(g, { left: dir < -4, right: dir > 4, act: Math.abs(dx) > 66, jump: jump && (!p.onGround || !g.inp.jump) });
  }
  return g;
}

for (const level of stages.filter(l => l.isBoss)) {
  test(level.name + ' can be defeated with blast chains', () => {
    const g = fight(level);
    assert.equal(g.boss.hp, 0);
    assert.equal(g.state, 'clear');
  });
}
