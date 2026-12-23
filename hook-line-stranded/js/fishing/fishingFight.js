// The fight, as pure numbers: no three.js, so tools/fishing-balance.mjs can play thousands of them.
// The rhythm: reel while the fish rests or plods, ease off while it runs or jumps, lean the rod against the run.
// Too much tension for too long snaps the line; too little for too long and the hook slips.
import { clamp, damp, lerp } from '../core/util.js';

export const FIGHT = {
  snapGrace: 0.7,      // seconds in the red before the line goes (plus up to 0.6 from drag)
  slackLimit: 2.4,     // seconds of slack before the hook slips
  slackBelow: 0.09,
  landDist: 2.6,       // metres from the angler
  baseTime: 3.4, steady: 13, epic: 44, // seconds of honest pressure to tire a fish: base + steady*stamina + epic*stamina^2.6
};

export function createFight({ c, strength, drag, speed, dist, starving = false, perfect = false, maxDist, canSwim = () => true, r = Math.random }) {
  const junk = c.kind !== 'fish', q = c.q ?? 0.4;
  const f = junk ? { power: clamp(c.kg * 0.012, 0.02, 0.16), stamina: 0.01, erratic: 0, jumps: 0 } : c.fight;
  const power = f.power * (0.82 + 0.36 * q), rel = power / Math.max(0.05, strength), load = rel / (rel + 1) + 0.14 * power * power, outclassed = Math.max(0, load - 0.6);
  const tireTime = junk ? 0.5 : (FIGHT.baseTime + FIGHT.steady * f.stamina + FIGHT.epic * Math.pow(f.stamina, 2.6)) * (0.85 + 0.35 * q) * (1 + 0.95 * power ** 3); // giants also last longer than their stamina says
  maxDist ??= Math.min(80, Math.max(30, dist * 1.5 + 12) + 40 * drag);
  const s = {
    dist, ang: 0, angV: 0, tension: 0.3, stamina: junk ? 0 : perfect ? 0.88 : 1, dir: 0, phase: junk ? 'dead' : 'hooked', phaseT: junk ? 1e9 : 0.55,
    red: 0, slack: 0, time: 0, reelV: 0, outV: 0, jumps: 0, power, load, rel, junk, maxDist, result: null, reason: null, dock: 0, surge: 0, tireTime, lean: 0, against: 0,
    justJumped: false, justRan: false, nearLimit: false, beached: false,
  };
  let surgeT = 1.5 + r() * 2, sinceJump = 0;

  function next() {
    const tired = 1 - s.stamina;
    if (s.stamina <= 0) { s.phase = 'spent'; s.phaseT = 1e9; s.dir = 0; return; }
    const wasRun = s.phase === 'run' || s.phase === 'jump' || s.phase === 'hooked';
    const roll = r();
    if (s.phase === 'hooked' || (!wasRun && roll < 0.35 + f.erratic * 0.3 + power * 0.3 - tired * 0.3)) return run();
    if (!wasRun || roll < 0.45) { s.phase = 'pull'; s.phaseT = 1.1 + r() * 1.8; if (r() < 0.3 + f.erratic * 0.6) s.dir = r() < 0.5 ? -1 : 1; else s.dir = 0; }
    else { s.phase = 'rest'; s.phaseT = 1.3 + r() * 1.5 + tired * 1.5; s.dir = 0; }
  }
  function run(short) {
    s.phase = 'run'; s.justRan = true;
    s.phaseT = (0.8 + r() * 1.1) * (0.65 + power * 0.9) * (short ? 0.8 : 1) * lerp(0.7, 1, s.stamina);
    s.dir = r() < 0.5 ? -1 : 1;
    if (Math.abs(s.ang) > 0.45) s.dir = -Math.sign(s.ang);
  }
  function jump() { s.phase = 'jump'; s.phaseT = 0.95 + r() * 0.35 + clamp(c.m * 0.08, 0, 0.3); s.jumpLen = s.phaseT; s.justJumped = true; s.jumps++; sinceJump = 0; }

  // lean: -1 left .. 1 right (screen). dir: -1 the fish is heading left on screen, 1 right. ang > 0 is to the right.
  s.update = (dt, reeling, lean) => {
    if (s.result) return s;
    s.time += dt; s.justJumped = s.justRan = false; sinceJump += dt;
    s.lean = damp(s.lean, lean, 7, dt);
    if ((s.phaseT -= dt) <= 0) next();
    // the leap: more likely in a run and while there is still fight left
    if (f.jumps > 0 && sinceJump > 2.6 && s.stamina > 0.12 && (s.phase === 'run' || s.phase === 'pull') && s.dist > 4.5 && r() < dt * f.jumps * (s.phase === 'run' ? 0.75 : 0.22)) jump();
    // a last bolt when it sees the dock
    if (!junk && s.dist < 4.4 && s.stamina > 0.2 && s.phase !== 'run' && s.phase !== 'jump' && s.dock < 3) { s.dock++; run(true); }
    if (s.stamina <= 0 && s.phase !== 'spent' && s.phase !== 'jump' && !junk) next();

    const running = s.phase === 'run', jumping = s.phase === 'jump', spent = s.phase === 'spent' || junk;
    const against = s.dir ? -s.lean * s.dir : 0; // 1 = leaning properly
    s.against = against;
    // short head shakes: tension spikes you feather through
    surgeT -= dt;
    if (surgeT <= 0) { surgeT = (1.2 + r() * 2.4) / (0.5 + f.erratic); if (!spent && !running && !jumping) s.surge = (0.12 + 0.25 * f.erratic) * (0.4 + load); }
    s.surge = damp(s.surge, 0, 3.2, dt);

    let target;
    if (spent) target = reeling ? 0.2 + 0.35 * load : 0.07 + 0.1 * load;
    else if (jumping) target = reeling ? 0.75 + 0.8 * load : 0.14 + 0.1 * load;
    else if (running || s.phase === 'hooked') target = reeling ? 0.44 + 0.98 * load : 0.22 + 0.52 * load * (1 - 0.45 * drag) + outclassed * 1.1;
    else if (s.phase === 'rest') target = reeling ? 0.2 + 0.46 * load : 0.05;
    else target = reeling ? 0.28 + 0.62 * load + outclassed : 0.09 + 0.2 * load;
    if (!junk) target += s.surge * (reeling ? 1 : 0.5) - against * 0.2 * load * (reeling ? 1 : 0.6);
    s.nearLimit = s.dist > s.maxDist - 5;
    if (s.dist >= s.maxDist - 0.05 && (running || jumping)) target = Math.max(target, 1.15);
    s.tension = clamp(damp(s.tension, target, target > s.tension ? 3.4 : 4.6, dt), 0, 1.25);

    if (s.tension >= 0.985) s.red += dt; else s.red = Math.max(0, s.red - dt * 1.4);
    if (s.red > FIGHT.snapGrace + drag * 0.6) { s.result = 'lost'; s.reason = s.dist >= s.maxDist - 0.1 ? 'spooled' : 'snapped'; return s; }
    // nobody winding: the hook works loose, quickest on a truly slack line; a run keeps it tight for a while
    if (!reeling && !running && !jumping && s.phase !== 'hooked' && s.tension < (load < 0.75 ? 0.27 : 0.3)) s.slack += dt * (s.tension < FIGHT.slackBelow + 0.03 ? 1 : 0.55) * (spent ? 0.45 : 1);
    else s.slack = Math.max(0, s.slack - dt * (reeling ? 2.8 : 0.35));
    if (!junk && s.slack > FIGHT.slackLimit) { s.result = 'lost'; s.reason = 'slipped'; return s; }

    // work done on the fish
    if (!spent) {
      let work = reeling ? 0.55 + 0.85 * Math.min(0.9, s.tension) : (running ? 0.62 + 0.4 * drag : s.phase === 'rest' ? -0.3 : 0.15);
      if (jumping) work = 1.6;
      if (work > 0) { work *= 1.18 - 0.45 * load; if (s.dir) work *= 1 + 0.55 * against; if (starving) work *= 0.8; }
      s.stamina = clamp(s.stamina - work * dt / tireTime, 0, 1);
    }

    // line in, line out
    const wind = speed * (starving ? 0.7 : 1), fresh = 0.35 + 0.65 * s.stamina;
    let v = 0; // + is toward the angler
    const out = (0.9 + 3.6 * power) * fresh * (1 - 0.5 * drag);
    if (spent) v = reeling ? wind * (1 - 0.4 * load) : 0;
    else if (jumping) v = -out * 0.35;
    else if (running) v = reeling ? -out * 0.4 + wind * 0.12 : -out;
    else if (s.phase === 'rest') v = reeling ? wind * (1 - 0.45 * load) : -0.12;
    else if (s.phase === 'hooked') v = -out * 0.4;
    else v = reeling ? wind * (1 - 0.72 * load) : -0.3 - power * 0.6;
    s.reelV = reeling ? wind * (running || jumping ? 0.25 : 1 - 0.5 * load) : 0;
    s.outV = Math.max(0, -v);
    let nd = Math.min(s.maxDist, s.dist - v * dt);
    // sideways: runs sweep an arc, slower the further out it is
    const sweep = running ? (1.4 + 3.4 * power) : s.phase === 'pull' ? 0.7 + power : 0;
    s.angV = damp(s.angV, s.dir * sweep * fresh * (1 - 0.45 * Math.max(0, against)) / Math.max(4, s.dist) - s.ang * 0.12, 3, dt);
    let na = s.ang + s.angV * dt;
    s.beached = false;
    if (!canSwim(na, nd)) {
      if (canSwim(s.ang, nd)) { na = s.ang; s.dir = -s.dir; s.angV *= -0.5; }
      else { s.beached = nd < s.dist; nd = s.dist; if (!canSwim(na, nd)) { na = s.ang * (1 - 0.6 * dt); s.dir = -s.dir; } }
    }
    s.dist = nd; s.ang = clamp(na, -1.05, 1.05);
    if ((s.dist <= FIGHT.landDist || s.beached) && !running && !jumping && (s.stamina < 0.22 || s.dock >= 3)) s.result = 'landed';
    else if (s.dist < 2) s.dist = 2;
    return s;
  };
  return s;
}
