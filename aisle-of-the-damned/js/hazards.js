// Aisle of the Damned: what the ground does to you. Pure rules (no DOM, no three): Node tests and the game run the same.
//
// js/cave.js says WHERE the special ground is (floor.surface.kind, surfaceAt); this file says what it does:
//   ice     you keep sliding when you let go, turn wide, dash far; walls bounce you a little; the ground grips near an edge
//   wax     polished floor: a short glide, a little faster, and loose shopping carts to shove into things
//   mud     slow; a dash pulls you free for a moment
//   lint    slow; static builds up as you walk and your next blow jumps through a chain of enemies
//   embers  a warning, then small burns; a dash or a cleanse puts you out
//   spores  puffballs that swell and burst when you step near: a sting for you, a bigger one for monsters
//   bones   crunching feet wake the packs that sleep here; slow feet are quiet
//   clear bridges creak and take frosty footprints
//
//   const hz = createGround(floor, world, { seed, monsters })   once, when the monsters are in
//   hz.walk(hero, ix, iz, speed, dt, { left, held })            the hero's step; true = it moved the hero, do not move it again
//   hz.carry(e, dx, dz)                                         a companion's step, bent by its momentum
//   hz.step(dt)      before the AI      hz.after(dt)      after fight.js stepWorld (it reads world.fx)
//   hz.dashed(hero, x0, z0, ability)
//
// Things to see and hear go to world.fx as { type: 'ground', what, x, z, ... } (js/hazards-view.js draws, js/audio.js plays).
// Sharing a run: every client runs its own hero and its own companions; an entity with `puppet` set is someone else's, so
// nothing here moves or hurts it: a blow goes to its owner through combat.js, a wake-up through world.share (opts.remote(e, amount,
// ability) and opts.remoteWake(e) replace that).
// Everything is a function of time, never of frames: 30 and 144 steps a second end in the same place.
import * as C from './combat.js';
import { sample, surfaceAt, pitAt, rockAt, gradient, bridgeAt, slide, canStand, walkAt, sight } from './cave.js';
import { rng } from './rng.js';

const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const monHp = L => 60 + 22 * L;                 // fight.js MON.hp (a normal monster of that level): what the ground's blows are measured in

export const TUNE = {
  // steer/stop: how fast the velocity turns to what you want (1/s); drag: a constant brake (m/s2) so a slide ends; top: x speed;
  // auto: the steering of click-to-move and auto-run, which must arrive; bounce: the share of a hit you keep, going back
  ice: { steer: 2.7, stop: 1.45, drag: 2.6, top: 1.12, auto: 5.2, bounce: 0.34, ally: 4.2, dash: 5, leap: 8.5, past: 9 },
  wax: { steer: 5.5, stop: 3.2, drag: 1.2, top: 1.08, auto: 8, bounce: 0.18, ally: 8, dash: 3, leap: 5, past: 7 },
  off: 13,                                      // coming off a slick floor: grip (1/s)
  edge: 1.7, edgeGrip: 5,                       // within this many metres of a drop the floor grips up to this much more
  careful: 0.38, carefulTop: 2.4,               // the slow walk (hold the key); its top speed is under bones.quiet, whatever makes you fast
  mud: { speed: 0.6, free: 1.6 },
  lint: { speed: 0.8, metres: 9, stacks: 5, keep: 12, jumps: 4, reach: 6.5, dmg: 0.12 },
  embers: { warn: 0.75, tick: 0.5, dmg: 0.012, after: 1.5, safe: 1.2, ally: 0.4 },
  spores: { near: 1.25, fuse: 0.95, chain: 0.4, r: 2.6, sting: 0.04, dmg: 0.14, grow: 14, slow: 0.85, monSlow: 0.65, weak: 1.15, dur: 4 },
  bones: { quiet: 2.7, full: 1.7, calm: 0.7, stir: 0.5, wakeR: 10, napR: 1.6, share: 0.7 },
  cart: { r: 0.5, roll: 0.22, rough: 2.4, push: 1.55, min: 6.5, dmg: 0.22, stun: 1, hitAt: 3,
    again: 0.6, rest: 3, bossRest: 8 },         // a new shove needs `again` seconds out of touch; one monster is hurt by carts (any of them) once in `rest`
  step: 0.56,                                   // metres between footprints on a clear bridge
};
export const SLICK = { ice: true, wax: true };

/** Half the classes have no dash: their words name another way out. */
export const hasDash = (abilities, level = 99) => (abilities || []).some(a => (a.dash || a.leapBack) && (a.unlock || 1) <= level);
/** What each ground is called on the buff row: name, words (slowText: for somebody without a dash), picture (ui-icons.js glyph, palette). */
export const WORDS = {
  ice: { name: 'Slippery', text: 'Ice. You keep sliding: turn early, let go early. Dashes carry you further.', glyph: 'boots', pal: 'frost' },
  wax: { name: 'Fresh wax', text: 'A polished floor. A short glide, and loose carts roll a long way: shove one into something.', glyph: 'cart', pal: 'amber' },
  mud: { name: 'Stuck in the mud', text: 'You wade. A dash pulls you free.', slowText: 'You wade. Take the short way out, or go round it.', glyph: 'boots', pal: 'rust' },
  lint: { name: 'Knee-deep in lint', text: 'You wade through lint, and it builds up static.', glyph: 'spool', pal: 'violet' },
  static: { name: 'Static', text: 'Walk through lint to charge up. At 5, your next hit jumps to nearby enemies. It passes over anything mezzed.', glyph: 'bolt', pal: 'util' },
  hot: { name: 'Hot soles', text: 'Embers underfoot. Move on, or you start to burn.', glyph: 'flame', pal: 'amber' },
  burn: { name: 'Burning', text: 'Small burns while you stand in embers. A dash or a cleanse puts you out.', slowText: 'Small burns while you stand in embers. Step off and the fire soon goes out; a cleanse puts it out at once.', glyph: 'flame', pal: 'crimson' },
  spores: { name: 'Glowing spores', text: 'You are covered in spores: a little slower for a moment.', glyph: 'mushroom', pal: 'teal' },
  noise: { name: 'Crunching bones', text: 'Running on bones wakes what sleeps nearby. Walk slowly, or stand still, and it stays asleep.', glyph: 'bell', pal: 'sand' },
};

// ------------------------------------------------------------------ gliding
const _o = { x: 0, z: 0, vx: 0, vz: 0, bump: 0, nx: 0, nz: 0 };
/** One step of sliding: velocity (vx, vz) turns toward the wanted velocity (wx, wz) at rate k; with nothing wanted it runs
 *  down, `drag` m/s2 on top, and stops for good. Walls take the part of the speed that goes into them and give `bounce` back;
 *  the edge of a pit gives nothing back. Exact in time (no error from the size of dt), split so no step is longer than 0.2 m. */
export function glide(floor, x, z, vx, vz, wx, wz, k, drag, bounce, dt, rad = 0.4, out = _o) {
  const n = Math.max(1, Math.ceil(Math.max(Math.hypot(vx, vz), Math.hypot(wx, wz)) * dt / 0.2)), h = dt / n;
  out.bump = 0;
  for (let i = 0; i < n; i++) {
    // near a drop: more grip, and the part of the speed that goes over the edge fades first
    let kk = k, near = 0;
    const pd = pitAt(floor, x, z);
    if (pd < TUNE.edge + rad) {
      near = 1 - clamp((pd - rad) / TUNE.edge); kk = k * (1 + near * (TUNE.edgeGrip - 1));
      const [gx, gz] = gradient(floor, floor.pit, x, z), into = vx * gx + vz * gz;
      if (into < 0) { const f = into * (1 - Math.exp(-near * 9 * h)); vx -= gx * f; vz -= gz * f; }
    }
    let dx, dz;
    if (wx || wz) {
      const e = Math.exp(-kk * h), q = (1 - e) / kk;
      dx = wx * h + (vx - wx) * q; dz = wz * h + (vz - wz) * q;
      vx = wx + (vx - wx) * e; vz = wz + (vz - wz) * e;
    } else {
      const s = Math.hypot(vx, vz); if (s < 1e-4) { vx = vz = 0; break; }
      const c = drag / kk, stop = Math.log((s + c) / c) / kk, t = Math.min(h, stop), e = Math.exp(-kk * t);
      const s1 = t < h ? 0 : (s + c) * e - c, d = (s + c) * (1 - e) / kk - c * t;
      dx = vx / s * d; dz = vz / s * d; vx *= s1 / s; vz *= s1 / s;
    }
    const [nx, nz] = slide(floor, x, z, dx, dz, rad), miss = Math.hypot(nx - x - dx, nz - z - dz);
    if (miss > 1e-5 && !canStand(floor, x + dx, z + dz, rad)) {
      const [gx, gz] = gradient(floor, floor.walk, x + dx, z + dz), into = vx * gx + vz * gz;
      if (into < 0) {
        const pit = pitAt(floor, nx, nz) < rockAt(floor, nx, nz) && pitAt(floor, nx, nz) < rad + 0.3, hard = -into > 1.4;
        const back = pit || !hard ? 0 : bounce * -into;
        vx -= gx * (into - back); vz -= gz * (into - back);
        if (!pit && hard && -into > out.bump) { out.bump = -into; out.nx = gx; out.nz = gz; }
      }
    }
    x = nx; z = nz;
  }
  out.x = x; out.z = z; out.vx = vx; out.vz = vz;
  return out;
}

// ------------------------------------------------------------------ where the things on the ground stand (the same for everyone in a run)
const roomy = (floor, x, z) => !floor.busy.some(([bx, bz, r]) => Math.hypot(x - bx, z - bz) < r + 0.5);
export function placePuffs(floor, seed = 1, max = 70) {
  if (floor.surface?.kind !== 'spores') return [];
  const r = rng((seed * 7919 + 101) | 0), out = [], W = floor.w * 0.5, H = floor.h * 0.5;
  for (let k = 0; k < 6000 && out.length < max; k++) {
    const x = floor.ox + r() * W, z = floor.oz + r() * H;
    if (sample(floor, floor.surf, x, z) < 0.45 || !canStand(floor, x, z, 0.5) || !roomy(floor, x, z) || out.some(p => Math.hypot(p.x - x, p.z - z) < 4.4)) continue;
    // a clump: a big one and up to two small ones close enough to set each other off
    out.push(puff(x, z, 1));
    for (let j = 0, n = r.int(0, 2); j < n; j++) {
      const a = r() * Math.PI * 2, d = 1.5 + r() * 0.8, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (sample(floor, floor.surf, px, pz) > 0 && canStand(floor, px, pz, 0.45) && !out.some(p => Math.hypot(p.x - px, p.z - pz) < 1.2)) out.push(puff(px, pz, 0.62 + r() * 0.2));
    }
  }
  return out;
}
const puff = (x, z, s) => ({ x, z, s, state: 'ready', t: 0, by: null });
export function placeCarts(floor, seed = 1, max = 7) {
  if (floor.surface?.kind !== 'wax') return [];
  const r = rng((seed * 6151 + 17) | 0), out = [];
  for (const n of floor.rooms) {
    if (out.length >= max || n.type === 'start') continue;
    for (let k = 0; k < 80; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * n.r * 0.8, x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d;
      if (sample(floor, floor.surf, x, z) < 0.8 || walkAt(floor, x, z) < 1.1 || !roomy(floor, x, z)) continue;
      out.push({ x, z, vx: 0, vz: 0, yaw: r() * Math.PI * 2, spin: 0, by: null, touch: -9, loud: -9, dist: 0 }); break;
    }
  }
  return out;
}

// ------------------------------------------------------------------ the rules
export function createGround(floor, w, o = {}) {
  const kind = floor.surface?.kind || null, seed = o.seed ?? floor.seed0 ?? floor.seed ?? 1, slick = SLICK[kind] ? TUNE[kind] : null;
  // a step starts by emptying world.fx, and a skill key is pressed between steps: what happens out there waits for G.step
  const bodies = new Map(), rammed = new Map(), late = []; let live = false;
  const fx = (what, x, z, more) => (live ? w.fx : late).push({ type: 'ground', what, x, z, ...more });
  const puffs = placePuffs(floor, seed), carts = placeCarts(floor, seed);
  floor.steps ||= [];                           // footprints on the clear bridges, newest last: { x, z, a, side, t } (the views may read them)
  // the ground's own hand in a fight: dealDamage wants somebody to have done it
  const hand = { id: -901, name: 'The floor', kind: 'ground', team: -9, alive: true, auras: [], cooldowns: {}, cc: {}, stats: { dmgDone: 0, dmgTaken: 0, healDone: 0 }, res: { type: 'none', cur: 0, max: 0 }, powers: {}, power: 1, x: 0, y: 0 };
  const G = { kind, slick: !!slick, puffs, carts, under: null, noise: 0, bodies, tune: TUNE, seen: new Set() };
  let dt0 = 1 / 60, hero = null;

  const body = e => { let b = bodies.get(e.id); if (!b) bodies.set(e.id, b = { vx: 0, vz: 0, tick: -1, on: null, x: e.x, z: e.z, skid: 0, heat: 0, burn: 0, tickT: 0, safe: 0, free: 0, walked: 0, charge: 0, chargeT: 0, foot: 1, footD: 0, bridge: null, bumpT: 0, brake: false, speed: 0, stung: 0, had: null }); return b; };
  G.body = body;
  const mine = e => !e.puppet, monsters = () => w.entities.filter(e => e.alive && e.kind === 'monster');
  const at = e => { const s = surfaceAt(floor, e.x, e.z); return s && !bridgeAt(floor, e.x, e.z) ? s : null; };

  // ---- auras: a state of being, not a cast; they last while the ground says so
  function aura(e, key, what, mods, more) {
    let a = e.auras.find(q => q.key === key);
    if (!a) { const d = WORDS[what]; e.auras.push(a = { key, src: e.id, until: Infinity, mods: mods || {}, group: null, radius: 0, name: d.name, text: d.slowText && !hasDash(e.abilities, e.level) ? d.slowText : d.text, glyph: d.glyph, pal: d.pal, ground: true }); }
    if (more) Object.assign(a, more);
    return a;
  }
  const bare = (e, key) => { const i = e.auras.findIndex(a => a.key === key); if (i >= 0) e.auras.splice(i, 1); };
  const wears = (e, key) => e.auras.some(a => a.key === key);
  // a nudge, never a killer: it always leaves a little health
  function sting(e, amount, ability) {
    const v = Math.min(amount, e.hp - Math.max(1, e.maxHp * 0.05)); if (v <= 0) return;
    hand.x = e.x; hand.y = e.z; C.dealDamage(w, hand, e, v, { fixed: true, direct: false, ability, school: 'magic' });
  }
  // somebody else's monster: combat.js sends the blow to its owner (only one of our own fighters can deal it)
  function strike(src, m, amount, ability) {
    if (!mine(m) && o.remote) return o.remote(m, amount, ability);
    if (!mine(m) && !(src?.alive && mine(src))) return;
    C.dealDamage(w, src?.alive ? src : hand, m, amount, { fixed: true, direct: false, ability, school: 'magic' });
  }

  // ---- the hero's feet. ix, iz: a unit vector (or 0, 0); left: metres still to go when something else is steering
  G.walk = (h, ix, iz, speed, dt, { left = 0, held = false } = {}) => {
    hero = h; dt0 = dt;
    const b = body(h), on = slick && at(h) ? kind : null, want = ix || iz;
    b.tick = w.t; b.wish = want ? 1 : 0;
    if (left) b.brake = true; else if (want) b.brake = false;
    let v = Math.hypot(b.vx, b.vz);
    if (!on) {
      // ordinary ground: only what is left of a slide is ours, and it goes fast
      if (v < 0.15 || !b.slid) { b.vx = ix * speed; b.vz = iz * speed; b.slid = false; b.skid = Math.max(0, b.skid - dt * 5); return false; }
      return run(h, b, ix * speed, iz * speed, TUNE.off, 6, 0, dt, speed);
    }
    b.slid = true;
    if (held) { b.vx = b.vz = 0; b.skid = 0; return true; }         // rooted: the ice holds you too
    const T = slick;
    let sp = speed * T.top, k = want ? T.steer : T.stop, drag = T.drag;
    if (left) { k = T.auto; sp = Math.min(sp, left * T.auto * 0.62 + 0.5); }
    else if (!want && b.brake) { k = T.auto * 1.7; drag = 5; }      // a walk that has arrived stands still
    else if (o.careful?.()) { k *= 2.4; drag *= 3; }                // small steps: you dig your heels in
    return run(h, b, ix * sp, iz * sp, k, drag, T.bounce, dt, speed);
  };
  function run(h, b, wx, wz, k, drag, bounce, dt, speed) {
    const g = glide(floor, h.x, h.z, b.vx, b.vz, wx, wz, k, drag, bounce, dt);
    h.x = g.x; h.z = g.z; b.vx = g.vx; b.vz = g.vz;
    const v = Math.hypot(g.vx, g.vz), base = Math.max(3, speed), slip = Math.hypot(g.vx - wx, g.vz - wz) / base;
    b.skid += (clamp(slip * 1.25 - 0.1) * clamp(v / 2.2) - b.skid) * (1 - Math.exp(-14 * dt));
    if (g.bump > 2 && w.t > b.bumpT) { b.bumpT = w.t + 0.35; fx('bump', h.x - g.nx * 0.4, h.z - g.nz * 0.4, { id: h.id, nx: g.nx, nz: g.nz, s: clamp(g.bump / 7), ground: kind }); }
    return true;
  }
  /** The careful walk (the key is held): quiet on bones, sure-footed on ice. */
  G.pace = speed => o.careful?.() ? Math.min(speed * TUNE.careful, TUNE.carefulTop) : speed;
  G.dashed = (h, x0, z0, ab) => {
    const b = body(h), dx = h.x - x0, dz = h.z - z0, d = Math.hypot(dx, dz);
    if (d < 0.5) return;
    if (slick && at(h)) { const s = ab.leapBack ? slick.leap : slick.dash; b.vx = dx / d * s; b.vz = dz / d * s; b.slid = true; b.brake = false; fx('dash', h.x, h.z, { id: h.id, dx: dx / d, dz: dz / d, ground: kind }); }
    freed(h, b, true);
  };
  function freed(h, b, dash) {
    b.had = null;                                 // said once: the next step must not take the missing aura for a cleanse
    if (kind === 'mud' && (wears(h, 'ground_mud') || at(h))) { b.free = w.t + TUNE.mud.free; bare(h, 'ground_mud'); fx('free', h.x, h.z, { id: h.id, ground: 'mud' }); }
    if (b.heat > 0 || b.burn > 0) { const lit = b.burn > 0; b.heat = b.burn = 0; b.safe = w.t + TUNE.embers.safe; bare(h, 'ground_embers'); if (lit || dash) fx('douse', h.x, h.z, { id: h.id }); }
  }

  // ---- companions: the mover asks what their step becomes on a slick floor (their legs are not the hero's: they grip sooner)
  G.carry = (e, dx, dz) => {
    if (!slick || e.kind !== 'ally' || !mine(e)) return null;
    const b = body(e), on = at(e);
    if (!on && !b.slid) return null;
    const k = 1 - Math.exp(-(on ? slick.ally : TUNE.off) * dt0), px = dx / dt0, pz = dz / dt0;
    if (b.tick !== w.t) { b.vx += (px - b.vx) * k; b.vz += (pz - b.vz) * k; b.tick = w.t; b.slid = !!on || Math.hypot(b.vx - px, b.vz - pz) > 0.2; }
    return [b.vx * dt0, b.vz * dt0];
  };

  // ---- before the AI
  G.step = dt => {
    dt0 = dt; live = true; w.fx.push(...late.splice(0));
    for (const e of w.entities) {
      const own = (e.kind === 'player' || e.kind === 'ally') && mine(e);
      if (own) { if (e.kind === 'player') hero = e; feet(e, body(e), dt); }
      else if (e.sleeping && e.alive) doze(e);
    }
    if (kind === 'spores') stepPuffs(dt);
    if (carts.length) stepCarts(dt);
  };
  function feet(e, b, dt) {
    const me = e === hero;
    if (!e.alive) { bodies.delete(e.id); e.skid = 0; if (me) { G.noise = 0; G.under = null; } return; }
    if (me && b.tick !== w.t) { b.vx = b.vz = 0; b.slid = false; b.skid = 0; }                // something else moved you (fear, a door)
    const moved = Math.hypot(e.x - b.x, e.z - b.z), far = moved > 1.5; b.x = e.x; b.z = e.z;   // (a dash or a warp is not a walk)
    b.speed = far ? 0 : moved / dt; e.skid = b.skid;
    const on = at(e), T = w.t;
    if (on !== b.on) { if (on && kind !== 'bones') fx('enter', e.x, e.z, { id: e.id, ground: on, s: clamp(b.speed / 6) }); b.on = on; if (on) b.since = T; }
    if (on) { b.last = T; if (me) G.seen.add(on); }
    const near = on || T - (b.last ?? -9) < 0.25;                                              // the seam of a patch does not flicker
    // clear bridges
    const br = bridgeAt(floor, e.x, e.z, 0.1), clear = br && br.kind === 'clear' ? br : null;
    if (clear && !b.bridge) { fx('creak', e.x, e.z, { id: e.id, s: 1 }); if (me) G.seen.add('bridge'); b.footD = 0; b.creakD = 0; }
    b.bridge = clear;
    if (clear && !far) {
      b.footD -= moved; b.creakD = (b.creakD || 0) + moved;
      if (b.footD <= 0 && moved > 0) {
        b.footD = TUNE.step; b.foot = -b.foot; const a = e.face || 0;
        const s = { x: e.x + Math.cos(a) * 0.13 * b.foot, z: e.z - Math.sin(a) * 0.13 * b.foot, a, side: b.foot, t: T, id: e.id };
        floor.steps.push(s); if (floor.steps.length > 48) floor.steps.shift();
        fx('print', s.x, s.z, { id: e.id, a, side: b.foot });
      }
      if (b.creakD > 2.4) { b.creakD = 0; fx('crackle', e.x, e.z, { id: e.id }); }
    }
    if (me) G.under = clear ? 'bridge' : on;
    switch (kind) {
      case 'ice': case 'wax': if (me) near ? aura(e, 'ground_' + kind, kind) : bare(e, 'ground_' + kind); break;
      case 'mud': {
        if (b.had && near && !wears(e, 'ground_mud')) freed(e, b);                             // somebody cleansed it
        const stuck = near && T >= b.free; b.had = stuck;
        stuck ? aura(e, 'ground_mud', 'mud', { speed: TUNE.mud.speed }, { harmful: true }) : bare(e, 'ground_mud'); break;
      }
      case 'lint': {
        near ? aura(e, 'ground_lint', 'lint', { speed: TUNE.lint.speed }, { harmful: true }) : bare(e, 'ground_lint');
        if (!me) break;
        const L = TUNE.lint;
        if (on && !far) { b.walked += moved; while (b.walked >= L.metres / L.stacks) { b.walked -= L.metres / L.stacks; if (b.charge < L.stacks) { b.charge++; fx(b.charge === L.stacks ? 'charged' : 'static', e.x, e.z, { id: e.id, n: b.charge }); } b.chargeT = T + L.keep; } }
        if (b.charge && T > b.chargeT) { b.charge = 0; b.walked = 0; }
        b.charge ? aura(e, 'ground_static', 'static', null, { stacks: b.charge, until: b.chargeT, full: b.charge === L.stacks }) : bare(e, 'ground_static');
        break;
      }
      case 'embers': {
        const E = TUNE.embers;
        if (b.had && !wears(e, 'ground_embers')) freed(e, b);
        if (on && T >= b.safe) { b.heat = Math.min(1, b.heat + dt / E.warn); if (b.heat >= 1) { if (!b.burn) { b.tickT = 0; fx('alight', e.x, e.z, { id: e.id }); } b.burn = E.after; } }
        else { b.heat = Math.max(0, b.heat - dt / E.warn); b.burn = Math.max(0, b.burn - dt); }
        if (b.burn > 0) { b.tickT -= dt; if (b.tickT <= 0) { b.tickT += E.tick; sting(e, e.maxHp * E.dmg * (me ? 1 : E.ally), 'ember_burn'); } }
        const st = b.burn > 0 ? 'burn' : b.heat > 0.05 ? 'hot' : null; b.had = st;
        const a = e.auras.find(q => q.key === 'ground_embers');
        if (a && a.what !== st) bare(e, 'ground_embers');
        if (st) aura(e, 'ground_embers', st, null, { harmful: true, what: st, until: st === 'burn' && !on ? T + b.burn : Infinity });
        break;
      }
      case 'bones': if (me) noise(e, b, on && !far, dt); break;
      default: break;
    }
  }

  // ---- bones: a noise that grows with speed. Sleepers stir at half, and wake when it is full
  function noise(e, b, on, dt) {
    const B = TUNE.bones, loud = on ? Math.max(0, b.speed - B.quiet) / 3.5 : 0, n0 = G.noise;
    G.noise = loud > 0 ? Math.min(1, n0 + loud * dt / B.full) : Math.max(0, n0 - B.calm * dt);
    if (n0 < B.stir && G.noise >= B.stir) for (const m of sleepers(e, B.wakeR)) fx('stir', m.x, m.z, { id: m.id });
    if (G.noise >= 1) {
      const up = sleepers(e, B.wakeR); G.noise = 0.35;
      fx('racket', e.x, e.z, { id: e.id, r: B.wakeR, n: up.length });
      for (const m of up) if (mine(m)) wake(m, e); else o.remoteWake ? o.remoteWake(m) : w.share?.act('wake', e, m, {});
    }
    on || G.noise > 0.05 ? aura(e, 'ground_noise', 'noise', null, { stacks: G.noise > 0.05 ? Math.ceil(G.noise * 5) : 0 }) : bare(e, 'ground_noise');
  }
  const sleepers = (e, r) => w.entities.filter(m => m.sleeping && m.alive && Math.hypot(m.x - e.x, m.z - e.z) < r);
  function doze(m) { if (m.autoTarget != null || m.provokedBy != null || m.hp < m.maxHp) wake(m, null); }
  function wake(m, who) {
    if (!m.sleeping) return;
    m.sleeping = false; m.aggroR = m.wakeR; if (who && m.autoTarget == null) m.autoTarget = who.id;
    fx('wake', m.x, m.z, { id: m.id });
    for (const q of w.entities) if (q !== m && q.sleeping && q.camp === m.camp && m.camp != null) wake(q, who);    // a pack gets up together
  }
  G.wake = wake;
  if (kind === 'bones') {
    const naps = new Map(), r = rng((seed * 3571 + 5) | 0);
    for (const m of o.monsters || []) {
      if (m.boss || m.dungeonBoss || m.rank !== 'normal' || m.ai === 'scripted') continue;      // scripted: a thing of a dungeon job
      if (!naps.has(m.camp)) naps.set(m.camp, r() < TUNE.bones.share);
      if (naps.get(m.camp)) { m.sleeping = true; m.wakeR = m.aggroR; m.aggroR = TUNE.bones.napR; }
    }
    G.naps = [...naps.values()].filter(Boolean).length;
  }

  // ---- spores: ready -> swell -> burst -> grow
  function stepPuffs(dt) {
    const S = TUNE.spores;
    for (const p of puffs) {
      if (p.state === 'ready') {
        for (const e of w.entities) if (e.alive && (e.kind === 'player' || e.kind === 'ally') && Math.abs(e.x - p.x) < 2 && Math.hypot(e.x - p.x, e.z - p.z) < S.near) { swell(p, S.fuse, e.id); break; }
      } else {
        p.t -= dt;
        if (p.t <= 0) { if (p.state === 'swell') burst(p); else { p.state = 'ready'; p.t = 0; } }
      }
    }
  }
  function swell(p, t, by) { p.state = 'swell'; p.t = p.fuse = t; p.by = by; fx('swell', p.x, p.z, { i: puffs.indexOf(p), r: rOf(p), dur: t }); }
  const rOf = p => TUNE.spores.r * (0.72 + 0.28 * p.s);
  function burst(p) {
    const S = TUNE.spores, r = rOf(p), src = p.by != null ? C.byId(w, p.by) : null;
    p.state = 'grow'; p.t = S.grow;
    fx('burst', p.x, p.z, { i: puffs.indexOf(p), r });
    for (const q of puffs) if (q !== p && q.state === 'ready' && Math.hypot(q.x - p.x, q.z - p.z) < r) swell(q, S.chain, p.by);
    for (const e of [...w.entities]) {
      if (!e.alive || Math.hypot(e.x - p.x, e.z - p.z) > r + (e.kind === 'monster' ? 0.4 : 0)) continue;
      if (e.kind === 'monster') {
        if (mine(e)) { bare(e, 'ground_spores'); aura(e, 'ground_spores', 'spores', { speed: S.monSlow, damageTaken: S.weak }, { until: w.t + S.dur, harmful: true, text: 'Choking on spores: slower, and every hit hurts more.' }); }
        if ((!src || mine(src)) && !held(e)) strike(src, e, monHp(e.level || 1) * S.dmg, 'spore_burst');
      } else if ((e.kind === 'player' || e.kind === 'ally') && mine(e)) {
        const b = body(e); if (w.t < b.stung) continue; b.stung = w.t + 1;                       // a chain of them stings once
        aura(e, 'ground_spores', 'spores', { speed: S.slow }, { until: w.t + S.dur, harmful: true }); sting(e, e.maxHp * S.sting * (e.kind === 'ally' ? 0.5 : 1), 'spore_burst');
      }
    }
  }

  // ---- loose carts on the wax: walk into one and it goes
  function stepCarts(dt) {
    const K = TUNE.cart;
    for (const c of carts) {
      const h = hero;
      if (h?.alive) {
        const b = body(h), dx = c.x - h.x, dz = c.z - h.z, d = Math.hypot(dx, dz) || 1e-3;
        if (d < K.r + 0.45 && b.speed > 1) {
          const nx = dx / d, nz = dz / d, vx = b.tick === w.t ? b.vx : 0, vz = b.tick === w.t ? b.vz : 0, into = vx * nx + vz * nz, rel = into - (c.vx * nx + c.vz * nz);
          if (into > 0.5) {
            if (rel > 0 && w.t - (c.touch ?? -9) < K.again) { c.vx += nx * rel; c.vz += nz * rel; c.loud = w.t + 0.3; }      // still leaning on it: it only rolls along in front of you
            else if (rel > 0) {
              // it goes mostly the way you are going, a little off the side you caught it on
              const s = Math.max(K.min, into * K.push), l = Math.hypot(vx, vz) || 1, ax = vx / l * 0.75 + nx * 0.25, az = vz / l * 0.75 + nz * 0.25, al = Math.hypot(ax, az) || 1;
              c.vx = ax / al * s; c.vz = az / al * s; c.by = h.id; fx('shove', c.x, c.z, { s: clamp(s / 11) });
            }
            c.touch = w.t;
          }
        }
      }
      const v = Math.hypot(c.vx, c.vz); if (v < 1e-3) continue;
      const wax = surfaceAt(floor, c.x, c.z) === 'wax', g = glide(floor, c.x, c.z, c.vx, c.vz, 0, 0, wax ? K.roll : K.rough, wax ? 0.5 : 2, w.t < (c.loud ?? -9) ? 0 : 0.45, dt, K.r);
      c.dist += Math.hypot(g.x - c.x, g.z - c.z); c.x = g.x; c.z = g.z; c.vx = g.vx; c.vz = g.vz;
      if (g.bump > 1.5 && w.t >= (c.loud ?? -9)) { c.loud = w.t + 0.3; fx('clang', c.x, c.z, { s: clamp(g.bump / 9) }); c.spin += (c.x * 7.3 % 1 - 0.5) * g.bump; }
      const to = Math.atan2(c.vx, c.vz), turn = Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw)); c.yaw += turn * (1 - Math.exp(-4 * dt)) + c.spin * dt; c.spin *= Math.exp(-3 * dt);
      if (v > K.hitAt) for (const m of monsters()) {
        const R = K.r + Math.min(1.6, 0.45 * (m.def?.scale || 1)), mx = m.x - c.x, mz = m.z - c.z, d = Math.hypot(mx, mz); if (d > R) continue;
        const big = m.boss || m.dungeonBoss, into = d > 1e-3 ? (c.vx * mx + c.vz * mz) / d : 0;
        if (big && into <= 0) continue;                                                       // it is on its way off the boss
        if (w.t < (rammed.get(m.id) ?? -9)) { if (big) { c.vx -= mx / d * into; c.vz -= mz / d * into; } continue; }      // hurt a moment ago: a boss just stops it, others are rolled past
        rammed.set(m.id, w.t + (big ? K.bossRest : K.rest)); const src = c.by != null ? C.byId(w, c.by) : null, f = clamp(v / 9, 0.4, 1.2);
        fx('crash', c.x, c.z, { id: m.id, s: f }); strike(src, m, monHp(m.level || 1) * K.dmg * f, 'loose_cart');
        if (m.alive && !big && src?.alive && mine(src)) C.applyCC(w, src, m, { kind: 'stun', duration: K.stun });
        c.vx *= big ? -0.35 : 0.62; c.vz *= big ? -0.35 : 0.62; if (big) break;
      }
    }
  }

  // ---- after the fight's own step: what the blows of this tick set off
  G.after = dt => {
    live = true;
    const list = w.fx.slice();
    for (const ev of list) {
      if (kind === 'lint' && hero && ev.type === 'dmg' && ev.src === hero.id && ev.direct && ev.id !== hero.id) zap(ev);
      // a monster that charges onto ice (or wax) does not stop where it meant to
      if (slick && ev.type === 'use') { const m = C.byId(w, ev.id), t = ev.tgt != null ? C.byId(w, ev.tgt) : null; if (m?.kind === 'monster' && m.alive && mine(m) && t && m.abilities?.find(a => a.id === ev.ability)?.dash && at(m)) skidPast(m, t); }
    }
    for (const [id, b] of bodies) {
      if (b.past > 0) {
        const m = C.byId(w, id); if (!m?.alive || C.isImmobile(w, m)) { b.past = 0; if (m) m.skid = 0; continue; }
        const g = glide(floor, m.x, m.z, b.vx, b.vz, 0, 0, 0.8, 3, 0.2, dt, 0.5); m.x = g.x; m.z = g.z; b.vx = g.vx; b.vz = g.vz; b.past -= dt; m.holdStill = true; m.skid = b.past > 0 ? 1 : 0;
        if (g.bump > 2) fx('bump', m.x - g.nx, m.z - g.nz, { id, nx: g.nx, nz: g.nz, s: 1, ground: kind });
        continue;
      }
      if (!slick) continue;
      const e = C.byId(w, id); if (!e) { bodies.delete(id); continue; }
      if (e.kind !== 'ally' || !mine(e)) continue;
      if (b.slid && b.tick !== w.t && !(b.tick > w.t - dt * 1.5)) {                              // it stopped walking: it slides to a stand
        const g = glide(floor, e.x, e.z, b.vx, b.vz, 0, 0, at(e) ? slick.ally : TUNE.off, 2, 0.1, dt); e.x = g.x; e.z = g.z; b.vx = g.vx; b.vz = g.vz; if (Math.hypot(b.vx, b.vz) < 0.05) b.slid = false;
        b.skid = clamp(Math.hypot(b.vx, b.vz) / 4);
      } else b.skid *= Math.exp(-6 * dt);
    }
    live = false;
  };
  function skidPast(m, t) {
    const b = body(m); let dx = t.x - m.x, dz = t.z - m.z, d = Math.hypot(dx, dz); if (d < 0.05) { dx = Math.sin(m.face || 0); dz = Math.cos(m.face || 0); d = 1; }
    b.vx = dx / d * slick.past; b.vz = dz / d * slick.past; b.past = 0.6; m.holdStill = true;
    fx('past', m.x, m.z, { id: m.id, dx: dx / d, dz: dz / d, ground: kind });
  }
  // damage nobody aimed must not undo the group's crowd control
  const held = m => C.hasCC(w, m, 'mez');
  function zap(ev) {
    const b = body(hero), L = TUNE.lint; if (b.charge < L.stacks) return;
    const first = C.byId(w, ev.id); if (!first || first.kind !== 'monster') return;
    b.charge = 0; b.walked = 0; bare(hero, 'ground_static');
    const hit = [first], pts = [[hero.x, hero.z], [first.x, first.z]];
    for (let from = first; hit.length <= L.jumps;) {
      let best = null, bd = L.reach;
      for (const m of monsters()) {
        // never a mezzed one, never through a wall, never a pack that has not noticed you
        if (hit.includes(m) || m.team === hero.team || held(m) || m.sleeping || (m.autoTarget == null && m.camp !== first.camp) || !sight(floor, from.x, from.z, m.x, m.z)) continue;
        const d = Math.hypot(m.x - from.x, m.z - from.z); if (d < bd) { bd = d; best = m; }
      }
      if (!best) break; hit.push(best); pts.push([best.x, best.z]); from = best;
    }
    fx('zap', first.x, first.z, { id: hero.id, pts, ids: hit.map(m => m.id) });
    for (const m of hit) if (m.alive) strike(hero, m, monHp(m.level || 1) * L.dmg, 'static_chain');
  }
  /** Take everything the ground put on somebody off again (leaving the dungeon). */
  G.leave = e => { if (e) { e.auras = e.auras.filter(a => !a.ground); e.skid = 0; } };
  return G;
}
