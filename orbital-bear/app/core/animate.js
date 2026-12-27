// Turns the state that arrives ~30 times a second into smooth motion at screen rate, and adds
// what makes him feel alive: idle sway, blinks, glances, breath, body follow-through, springs.
// Every avatar draws from the same pose object, so they all move alike.
import { NEUTRAL, REACTIONS, clamp, merge } from './state.js';

const RATE = { yaw: 20, pitch: 20, roll: 20, x: 12, y: 14, z: 9, tYaw: 9, tRoll: 9, mouth: 34, pucker: 20, smile: 14, frown: 14, brow: 18, gazeX: 26, gazeY: 26, blinkL: 48, blinkR: 48, helmet: 9, afk: 7, shades: 8, live: 5 };
// What each reaction does to the face, on top of whatever the streamer is doing.
const FACE = {
  happy: { smile: 1, brow: 0.35, frown: 0 }, angry: { brow: -1, frown: 0.55, smile: 0 },
  shocked: { brow: 1, mouth: 0.55, smile: 0 }, sad: { brow: 0.45, frown: 1, smile: 0, lid: 0.3 }, smug: { smile: 0.6, brow: -0.15, lid: 0.35, gazeX: 0.55 },
  pog: { mouth: 1, brow: 1, smile: 0.25, frown: 0 }, laugh: { smile: 1, mouth: 0.75, brow: 0.4, frown: 0, lid: 1 }, cry: { frown: 1, smile: 0, mouth: 0.5, brow: 0.5, lid: 0.3 }, nervous: { frown: 0.35, smile: 0, brow: 0.9 },
  dance: { smile: 1, brow: 0.3, mouth: 0.25, frown: 0, lid: 0.35 }, love: { smile: 1, brow: 0.6, mouth: 0.3, frown: 0 }, sleepy: { smile: 0, brow: 0.1, lid: 0.8, frown: 0 },
};

export function createSpring(stiff, damp) {
  let x = 0, v = 0;
  const s = (to, dt) => { // small fixed steps: a dropped frame must not make it explode
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { v += (stiff * (to - x) - damp * v) * h; x += v * h; }
    return x;
  };
  s.kick = (d) => { v += d; };
  return s;
}

export function createAnimator(random = Math.random) {
  const target = { ...NEUTRAL, limbs: null };
  const p = { ...NEUTRAL, limbs: null, t: 0, dt: 0, breath: 0, reaction: 'none', mix: 0, squash: 0, pop: 0, shake: 0, room: 1, // room: how far the stage has backed the camera off, feet staying where they are
    body: { roll: 0, x: 0, bob: 0, zoom: 1 }, ears: [{ x: 0, y: 0 }, { x: 0, y: 0 }] };
  const squash = createSpring(240, 15), pop = createSpring(300, 18);
  const ear = [0, 1].map(() => [createSpring(260, 12), createSpring(260, 12)]);
  let nextBlink = 1.5, blinkAt = -9, nextGlance = 3, glance = [0, 0], expr = 0;

  function step(dt) {
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    const t = (p.t += dt), w = { ...target }, k = (r) => 1 - Math.exp(-dt * r);
    p.dt = dt; p.live += (target.live - p.live) * k(RATE.live);
    const idle = 1 - p.live;
    w.roll += idle * 0.035 * Math.sin(t * 0.7); w.yaw += idle * 0.16 * Math.sin(t * 0.43); w.pitch += idle * 0.06 * Math.sin(t * 0.61 + 1);
    if (target.live < 0.5) {
      if (t > nextBlink) { blinkAt = t; nextBlink = t + (random() < 0.15 ? 0.28 : 2 + random() * 4); }
      const b = Math.max(0, 1 - Math.abs((t - blinkAt) / 0.085 - 1)); w.blinkL = Math.max(w.blinkL, b); w.blinkR = Math.max(w.blinkR, b);
      if (t > nextGlance) { const look = glance[0] === 0 && random() < 0.6; glance = look ? [random() < 0.5 ? -0.9 : 0.9, random() * 0.6 - 0.3] : [0, 0]; nextGlance = t + (look ? 0.8 + random() : 2.5 + random() * 4); }
      w.gazeX += glance[0]; w.gazeY += glance[1];
    }
    // reactions: a pop on every change, then the face blends over
    const e = clamp(Math.round(target.expr) || 0, 0, REACTIONS.length - 1);
    if (e !== expr) { expr = e; pop.kick(1.5); squash.kick(0.9); if (e) p.reaction = REACTIONS[e]; }
    p.expr = expr; p.mix += ((expr ? 1 : 0) - p.mix) * k(16);
    const face = FACE[p.reaction];
    if (face && p.mix > 0.01) {
      const m = p.mix, blend = (key) => { if (key in face) w[key] += (face[key] - w[key]) * m; };
      blend('smile'); blend('frown'); blend('brow');
      if (face.mouth) w.mouth = Math.max(w.mouth, face.mouth * m);
      if (face.lid) { w.blinkL = Math.max(w.blinkL, face.lid * m); w.blinkR = Math.max(w.blinkR, face.lid * m); }
      if (face.gazeX) w.gazeX += face.gazeX * m;
    }
    for (const key in RATE) if (key !== 'live') p[key] += (w[key] - p[key]) * k(RATE[key]);
    p.frame = clamp(Math.round(target.frame), 0, 2); p.limbs = target.limbs; p.hat = target.hat; p.prop = target.prop; p.wear = target.wear; p.santa = target.santa; p.skin = target.skin;
    p.breath = Math.sin(t * 1.6);
    // the body trails the head, so a turn or a lean carries through the shoulders a beat later
    const follow = (key, to, r) => { p.body[key] += (to - p.body[key]) * k(r); };
    follow('roll', clamp(0.22 * p.roll + 0.05 * p.yaw + 0.25 * p.tRoll, -0.09, 0.09) + idle * 0.012 * Math.sin(t * 0.5), 7);
    follow('x', 0.05 * p.yaw + p.x, 7); follow('bob', p.y - 0.03 * p.pitch, 12); follow('zoom', 1 + clamp(p.z, -0.03, 0.07), 7);
    // voice bounce, stretch on a shout, shake when angry
    const shout = Math.max(0, (p.mouth - 0.65) / 0.35);
    p.squash = clamp(squash(0.018 * p.mouth + 0.03 * shout, dt), -0.07, 0.12); p.pop = clamp(pop(0.025 * shout, dt), -0.06, 0.12);
    p.shake = p.reaction === 'angry' ? 0.005 * p.mix * Math.sin(t * 58) : 0;
    // ears hang on springs from where the head has gone, so they trail and overshoot
    const hx = p.yaw * 0.13 + p.roll * 0.5, hy = p.pitch * 0.1 - p.squash * 0.5;
    ear.forEach(([sx, sy], i) => { const ax = hx, ay = hy + (i ? 1 : -1) * p.roll * 0.26; p.ears[i].x = clamp(sx(ax, dt) - ax, -0.035, 0.035); p.ears[i].y = clamp(sy(ay, dt) - ay, -0.035, 0.035); });
    return p;
  }
  return { pose: p, target, step, set: (s) => merge(target, s),
    rest() { for (const k in NEUTRAL) if (!['helmet', 'afk', 'shades', 'frame', 'hat', 'prop', 'wear', 'santa', 'skin'].includes(k)) target[k] = 0; target.limbs = null; } };
}
