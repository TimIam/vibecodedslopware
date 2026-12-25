// window.__sb, on this machine only: step the game by hand, put the camera anywhere, let the machine play your seat.
import { DT } from './shared/tune.js';

export function install(app, api) {
  window.__sb = Object.assign(app, {
    // run the game by hand, in 60ths of a second, then draw
    step(ms = 1000 / 60) { app.manual = true; app.clockT ??= performance.now(); for (let left = ms / 1000; left > 1e-6;) { const d = Math.min(left, DT); left -= d; app.clockT += d * 1000; api.advance(d, app.clockT); } app.engine.render(DT); return app.state?.tick; },
    cam(...a) { app.freeCam = a.length ? a : null; if (a.length && app.stage) { api.placeFree(); if (app.manual) app.engine.render(0); } },
    run() { app.manual = false; }, go: api.goLevel, start: api.startSession, bodies: api.bodies, api,
  });
  Object.defineProperty(app, 'building', { get: api.building, configurable: true });
  if (app.Q.has('autoplay')) app.autoplay = true;

  // A mediocre player for unattended tests: wanders on its own half, packs, throws at whoever is closest, rolls now and then.
  let physics = null, seq = 0, held = 0, plan = { until: 0, mx: 0, mz: 0, act: '' }; import('./shared/physics.js').then(m => physics = m, () => { });
  const dice = () => Math.random();
  app.autopilot = () => {
    const st = app.state, me = st?.players?.[app.me]; if (!me) return null; const t = app.time;
    let foe = null, near = 1e9; for (const p of st.players) if (p.on && p.alive && p.team !== me.team) { const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < near) { near = d; foe = p; } }
    let yaw = foe ? Math.atan2(foe.x - me.x, foe.z - me.z) : me.team ? Math.PI : 0, pitch = near / 90, btn = 0;
    if (t > plan.until) { const r = dice(), canThrow = st.phase === 'fight' || st.phase === 'whiteout'; plan = { until: t + .5 + dice(), mx: dice() * 2 - 1, mz: dice() * 2 - 1, act: !me.ammo.length ? 'pack' : canThrow && r < .6 ? 'throw' : r < .7 ? 'roll' : st.phase === 'prep' && r < .8 ? 'build' : '' }; held = 0; if (plan.act === 'build') plan.until = t + 2.2; }
    held += app.dt;
    if (plan.act === 'pack') { btn |= 32; plan.mx = plan.mz = 0; } if (plan.act === 'build') { btn |= 64; plan.mx = plan.mz = 0; }
    if (plan.act === 'throw') { if (held < .8) btn |= 1; if (physics && foe) { const a = physics.solveAim({ x: me.x, y: me.y + 1.6, z: me.z }, { x: foe.x, y: foe.y + 1, z: foe.z }, { x: foe.vx, y: 0, z: foe.vz }, me.ammo.at(-1), 1, app.level, st.tick); if (a) { yaw = a.yaw; pitch = a.pitch; } } }
    if (plan.act === 'roll' && held < .1) btn |= 4;
    if (Math.abs(me.z) < 3 && Math.sign(me.z || 1) === (me.team ? 1 : -1)) plan.mz = -Math.abs(plan.mz);
    return { seq: ++seq, mx: plan.mx, mz: plan.mz, yaw, pitch, btn };
  };
}
