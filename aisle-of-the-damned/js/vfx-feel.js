// Aisle of the Damned VFX: game feel. Camera shake and hitstop as one small state machine with no three.js
// and no DOM in it, so tools/vfx-feel-sim.mjs can play whole fights through it and measure what the player
// would feel (peak travel in pixels, how long a hit keeps the screen moving, how much of a fight is frozen).
//
// Two kinds of camera motion, both in SHARES OF THE VIEW HEIGHT so they look the same at every zoom:
//   trauma  a fast two-sine rattle whose size is trauma ^ CURVE; it falls off faster the bigger it is, so a big
//           slam is over in about a third of a second and a small tap in a tenth
//   kick    one damped push along the direction of the blow (a spring that overshoots once and settles)
// Hitstop holds the simulation for a few frames on a hit that matters. A cool-down stops hits in the same
// swing from stacking and a budget caps how much of any second can be spent frozen.
//
// strength: feel.shake and feel.hitstop are multipliers (1 = as tuned, 0 = off, up to 2); the settings window
// sets them through FX.setFeel / window.__vfx.setFeel / window.__ad.fxFeel.
export const FEEL = {
  amp: 0.02, curve: 1.35,            // rattle size at trauma 1 (share of view height) and its response curve
  decay: 1.2, decayFast: 2.4,       // trauma lost per second = decay + decayFast * trauma
  hzX: [15.3, 9.1], hzY: [13.1, 7.7], mix: 0.55,   // two sines per axis: fast enough to read as impact, never a sway
  kickHz: 10.5, kickDamp: 0.5, kickMax: 0.014,     // the directional push
  max: 0.023,                       // rattle and push together never move the picture further than this
  stopCool: 0.2,                    // seconds before another hit may freeze the fight
  stopBudget: 0.13, stopRefill: 0.1,   // at most this much frozen time banked, refilled per second
  stopMin: 0.018, stopMax: 0.17,
  // what each kind of hit asks for (vfx.js and the simulator both read these)
  dealtCap: 0.3, dealtKickCap: 0.0048,   // your own hits never rattle harder than this, however many land at once
  dealt: { kick: 0.0007, kickPerFrac: 0.012, kickMax: 0.0022, trauma: 0.03, traumaPerFrac: 0.45 },
  dealtHeavy: { kick: 0.0028, stop: 0.032 },                      // one of your big skills landing
  crit: { kick: 0.0042, trauma: 0.2, stop: 0.06 },                // your critical hit
  hurt: { kick: 0.002, kickPerFrac: 0.02, kickMax: 0.006, trauma: 0.12, traumaPerFrac: 2.2, traumaMax: 0.55, stopFrac: 0.18, stop: 0.055 },
  kill: { trauma: 0.16, stop: 0.045 }, killChampion: { trauma: 0.32, stop: 0.085 }, killBoss: { trauma: 0.85, stop: 0.15 },
  heroDeath: { trauma: 0.6 },
};
const TAU = Math.PI * 2;
const PEAK = 0.546;   // peak travel of the kick spring per unit of (speed / omega) at damping 0.5

export function createFeel(opt = {}) {
  let trauma = 0, t = 0, kx = 0, kz = 0, kvx = 0, kvz = 0, stop = 0, cool = 0, spent = 0;
  const w = TAU * FEEL.kickHz, z = FEEL.kickDamp, wd = w * Math.sqrt(1 - z * z);
  const f = {
    shake: 1, hitstop: 1, calm: !!opt.calm,
    sx: 0, sy: 0,          // the rattle, in screen right / up, share of view height
    wx: 0, wz: 0,          // the kick, along world x / z, share of view height
    get trauma() { return trauma; }, get stop() { return stop; },
    // v: 0..1. Reduced-motion players get a quarter of it.
    // cap: this source cannot push the rattle past it (a bigger one already running is left alone)
    addTrauma(v, cap = 1) { trauma = Math.max(trauma, Math.min(cap, trauma + v * (f.calm ? 0.25 : 1))); },
    setTrauma(v) { trauma = Math.max(trauma, Math.min(1, v * (f.calm ? 0.25 : 1))); },
    // push the view along (dx, dz) (a unit vector on the ground) so it peaks `amt` of the view height away
    kick(dx, dz, amt, cap = FEEL.kickMax) {
      if (f.calm || !(amt > 0)) return;
      const lim = cap * w / PEAK; if (Math.hypot(kvx, kvz) >= lim) return;
      const v = amt * w / PEAK; kvx += dx * v; kvz += dz * v;
      const l = Math.hypot(kvx, kvz); if (l > lim) { kvx *= lim / l; kvz *= lim / l; }
    },
    // ask for s seconds of hitstop; returns what was granted
    freeze(s) {
      if (f.calm || cool > 0 || f.hitstop <= 0) return 0;
      s = Math.min(FEEL.stopMax, s * f.hitstop, FEEL.stopBudget * Math.max(1, f.hitstop) - spent);
      if (s < FEEL.stopMin) return 0;
      stop = Math.max(stop, s); spent += s; cool = FEEL.stopCool;
      return s;
    },
    // once per rendered frame with the real time step: true while the simulation should hold still
    hold(dt) {
      if (cool > 0) cool -= dt;
      spent = Math.max(0, spent - dt * FEEL.stopRefill);
      if (stop <= 0) return false;
      stop -= dt; return true;
    },
    // advance the camera motion; read sx, sy, wx, wz afterwards
    step(dt) {
      t += dt;
      trauma = Math.max(0, trauma - dt * (FEEL.decay + FEEL.decayFast * trauma));
      const k = f.shake;
      if (trauma > 0.0005 && k > 0) {
        const a = Math.min(Math.pow(trauma, FEEL.curve) * FEEL.amp, Math.max(0, FEEL.max - Math.hypot(kx, kz)) / 1.3) * k / (1 + FEEL.mix);
        f.sx = (Math.sin(t * TAU * FEEL.hzX[0]) + Math.sin(t * TAU * FEEL.hzX[1] + 1.7) * FEEL.mix) * a;
        f.sy = (Math.sin(t * TAU * FEEL.hzY[0] + 0.4) + Math.sin(t * TAU * FEEL.hzY[1] + 4.1) * FEEL.mix) * a;
      } else { f.sx = 0; f.sy = 0; }
      if (kx !== 0 || kz !== 0 || kvx !== 0 || kvz !== 0) {
        // exact step of the under-damped spring (stable at any frame time)
        const e = Math.exp(-z * w * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt);
        const ax = (kvx + z * w * kx) / wd, az = (kvz + z * w * kz) / wd;
        const nx = e * (kx * c + ax * s), nz = e * (kz * c + az * s);
        kvx = e * (kvx * c - (kx * wd + z * w * ax) * s) ; kvz = e * (kvz * c - (kz * wd + z * w * az) * s);
        kx = nx; kz = nz;
        if (Math.abs(kx) + Math.abs(kz) < 2e-5 && Math.abs(kvx) + Math.abs(kvz) < 2e-3) { kx = kz = kvx = kvz = 0; }
      }
      f.wx = kx * k; f.wz = kz * k;
    },
    // ---- what the fight asks for. (dx, dz) is the direction of the blow on the ground, frac the share of the
    // victim's health it took, k a 0..1 falloff with distance from the hero.
    onDealt(dx, dz, frac, crit, heavy, k = 1) {
      const D = FEEL.dealt;
      const C = FEEL.dealtCap, KC = FEEL.dealtKickCap;
      if (crit) { f.kick(dx, dz, FEEL.crit.kick * k, KC); f.addTrauma(FEEL.crit.trauma * k, C); if (k > 0.3) f.freeze(FEEL.crit.stop); return; }
      f.kick(dx, dz, Math.min(D.kickMax, D.kick + frac * D.kickPerFrac) * k, KC); f.addTrauma((D.trauma + frac * D.traumaPerFrac) * k, C);
      if (heavy) { f.kick(dx, dz, FEEL.dealtHeavy.kick * k, KC); if (k > 0.3) f.freeze(FEEL.dealtHeavy.stop); }
    },
    onHurt(dx, dz, frac, crit) {
      const H = FEEL.hurt;
      f.kick(dx, dz, Math.min(H.kickMax, H.kick + frac * H.kickPerFrac)); f.addTrauma(Math.min(H.traumaMax, H.trauma + frac * H.traumaPerFrac));
      if (frac > H.stopFrac || crit) f.freeze(H.stop);
    },
    onKill(kind, k = 1) { const K = FEEL[kind] || FEEL.kill; f.addTrauma(K.trauma * k, kind === 'killBoss' ? 1 : 0.45); if (K.stop && k > 0.3) f.freeze(K.stop); },
    reset() { trauma = 0; kx = kz = kvx = kvz = 0; stop = 0; cool = 0; spent = 0; f.sx = f.sy = f.wx = f.wz = 0; },
  };
  return f;
}
