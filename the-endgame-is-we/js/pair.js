// The Endgame is We: what it means to be two. Whose turn it is, how a downed boss is brought round, the bond meter and
// the one attack only a couple can do, and the hero classes that were trained to split couples up. No DOM; part of the
// rules, so it runs the same on both players' machines.
import * as P from './props.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hyp = Math.hypot;

// ------------------------------------------------------------------------------------------------ whose turn it is

// What each boss has of its own. On g these are read through g.who, so `g.boss` is the boss whose turn it is. The page
// sets g.who to its own player before drawing; a copy made with Object.create(g) and another who sees the other one.
const OWN = ['boss', 'abil', 'lvl', 'slots', 'owned', 'look', 'points', 'spent', 'thought', 'thoughtT', 'lastThought', 'entering'];
export function pairUp(g) {
  for (const k of OWN) Object.defineProperty(g, k, { configurable: true, enumerable: false, get() { return this.kits[this.who][k]; }, set(v) { this.kits[this.who][k] = v; } });
  g.love ||= 0;
  return g;
}
export const use = (g, i) => { g.who = i; };
export const living = g => (g.kits[0].boss.dead ? [] : [0]).concat(g.kits[1].boss.dead ? [] : [1]);
export function nearWho(g, x, y, cur = null, lean = null) {
  const A = g.kits[0].boss, B = g.kits[1].boss;
  if (A.dead) return B.dead ? cur ?? 0 : 1;
  if (B.dead) return 0;
  const s = (b, i) => hyp(b.x - x, b.y - y) - (cur === i ? 20 : 0) - (lean === i ? 60 : 0);
  return s(A, 0) <= s(B, 1) ? 0 : 1;
}
export const nearBoss = (g, x, y) => g.kits[nearWho(g, x, y)].boss;
export const gap = g => hyp(g.kits[0].boss.x - g.kits[1].boss.x, g.kits[0].boss.y - g.kits[1].boss.y);
export const middle = g => ({ x: (g.kits[0].boss.x + g.kits[1].boss.x) / 2, y: (g.kits[0].boss.y + g.kits[1].boss.y) / 2 });

export function resetPair(g) {
  g.flasks = []; g.goo = []; g.zones = []; g.duo = null; g.chap = 0;
}

// ------------------------------------------------------------------------------------------------ the two of you

export const REVIVE = { r: 30, t: 3.2, hp: 0.4 };
export const DUO = { near: 72, r: 135, dmg: 650, at: 0.95, t: 1.6, heal: 0.35 };
export const duoReady = g => g.love >= 1 && living(g).length === 2 && gap(g) < DUO.near && !g.duo && !g.scene && !(g.chap > g.t);

export function pairStep(g, ins, dt, api) {
  const [A, B] = g.kits.map(k => k.boss), both = !A.dead && !B.dead;
  let dx = B.x - A.x, dy = B.y - A.y, d = hyp(dx, dy) || 0.001;
  if (!g.scene) {
    // two bosses do not fit in one place
    const min = A.r + B.r - 1;
    if (both && d < min && !(A.act?.z > 0 || B.act?.z > 0) && !g.kits[0].entering) {
      const p = (min - d) / 2 / d;
      api.push(g, 0, -dx * p, -dy * p); api.push(g, 1, dx * p, dy * p);
    }
    // and one screen has to hold them both
    const over = Math.max(0, Math.abs(B.x - A.x) - 282), overY = Math.max(0, Math.abs(B.y - A.y) - 122);
    if (over || overY) {
      const sx = Math.sign(B.x - A.x) * over / 2, sy = Math.sign(B.y - A.y) * overY / 2;
      // (one that is down does not get dragged: the other does the stretching)
      const a = A.dead ? 0 : B.dead ? 2 : 1, b = B.dead ? 0 : A.dead ? 2 : 1;
      if (a) api.push(g, 0, sx * a, sy * a);
      if (b) api.push(g, 1, -sx * b, -sy * b);
    }
  }
  g.who = 0;
  dx = B.x - A.x; dy = B.y - A.y; d = hyp(dx, dy);
  const kept = g.chap > g.t;

  // bringing the other one round
  g.kits.forEach((k, i) => {
    const b = k.boss, o = g.kits[1 - i].boss;
    if (!b.dead) return;
    if (o.dead || g.scene) return;
    if (d < (g.map.reviveR || REVIVE.r) && !kept) {
      b.rev = (b.rev || 0) + dt / REVIVE.t;
      if (g.rng() < dt * 14) api.part(g, b.x + (g.rng() - 0.5) * 20, b.y - 4, (g.rng() - 0.5) * 8, -16 - g.rng() * 10, 0.9, '#ff7ab8');
      if (b.rev >= 1) {
        b.dead = false; b.hp = b.maxhp * REVIVE.hp; b.deadT = 0; b.rev = 0; b.calmT = 0; b.flash = 0;
        for (const c in b.cd) b.cd[c] = 0;
        g.events.push('smooch');
        api.text(g, b.x, b.y - 24, 'SMOOCH', 'pink', 1.8);
        g.rings.push({ x: b.x, y: b.y, r: 6, max: 60, t: 0, col: 'roar' });
        for (const u of g.units) if (!u.dead && hyp(u.x - b.x, u.y - b.y) < 60) api.knock(u, b, 26);
        for (let j = 0; j < 24; j++) { const a = g.rng() * TAU, s = 20 + g.rng() * 40; api.part(g, b.x, b.y - 4, Math.cos(a) * s, Math.sin(a) * s - 10, 0.9, '#ff7ab8'); }
      }
    } else b.rev = Math.max(0, (b.rev || 0) - dt / 8);
  });

  // the bond: it grows while you fight side by side, and faster when you finish somebody off together (world.js kill)
  if (both && d < 64 && !kept && g.parties.some(p => p.engaged)) g.love = Math.min(1, g.love + dt * 0.009);
  if (g.love >= 1 && !g.loveTold) { g.loveTold = true; g.events.push('lovefull'); }
  if (g.love < 1) g.loveTold = false;
  if ((ins[0]?.press?.duo || ins[1]?.press?.duo) && duoReady(g)) {
    const m = middle(g);
    g.duo = { t: 0, x: m.x, y: m.y }; g.love = 0; g.loveTold = false;
    for (const k of g.kits) { k.boss.act = null; k.boss.queue = null; k.boss.pinned = 0; k.boss.pin = null; k.boss.stunT = 0; k.boss.slowT = 0; }
    g.events.push('duo');
  }
  if (g.duo) {
    const q = g.duo, was = q.t;
    q.t += dt;
    if (g.rng() < 0.8) { const a = g.rng() * TAU, r = 10 + g.rng() * 40; api.part(g, q.x + Math.cos(a) * r, q.y + Math.sin(a) * r, -Math.cos(a) * r, -Math.sin(a) * r - 12, 0.7, '#ff7ab8'); }
    if (was < DUO.at && q.t >= DUO.at) {
      g.shake = 0.7; g.duoBlasts = (g.duoBlasts || 0) + 1;
      for (const u of g.units) {
        if (u.dead || u.gone || (u.role === 'rider' && u.state === 'climb') || hyp(u.x - q.x, u.y - q.y) > DUO.r) continue;
        (u.hb ||= {})[0] = g.t; u.hb[1] = g.t;
        u.stun = Math.max(u.stun || 0, u.role === 'rider' ? 0 : 1.2);
        api.knock(u, q, 30);
        api.hurtUnit(g, u, DUO.dmg * (u.cls === 'officiant' ? 2.5 : 1));
      }
      P.damageZone(g, (x, y) => hyp(x - q.x, y - q.y) < 84, 600, q.x, q.y, 90);
      for (let i = 0; i < 3; i++) g.rings.push({ x: q.x, y: q.y, r: 4 + i * 8, max: DUO.r - i * 18, t: -i * 0.06, col: 'roar' });
      for (const k of g.kits) { const b = k.boss; b.hp = Math.min(b.maxhp, b.hp + b.maxhp * DUO.heal); }
      for (let i = 0; i < 60; i++) { const a = g.rng() * TAU, s = 40 + g.rng() * 90; api.part(g, q.x, q.y, Math.cos(a) * s, Math.sin(a) * s, 0.9, i % 3 ? '#ff7ab8' : '#fff1c8'); }
      api.text(g, q.x, q.y - 26, 'WE', 'pink', 1.6);
      g.events.push('duoblast');
    }
    if (q.t >= DUO.t) g.duo = null;
  }
}

// ------------------------------------------------------------------------------------------------ trouble

// hurts boss i (nothing here is a hero's own swing, so it goes in as raid damage)
export const hit = (g, i, amt, api) => { const was = g.who; g.who = i; api.hurtBoss(g, amt); g.who = was; };
// a marked circle that goes off after T seconds
export const zone = (g, x, y, r, T, dmg, kind = 'holy') => g.zones.push({ x, y, r, T, t: 0, dmg, kind });

const foe = g => g.boss;
const power = u => u.party.power;

export function updateSpecials(g, dt, api) {
  for (const o of g.flasks) {
    o.t += dt;
    if (o.t < o.T) continue;
    o.done = true;
    g.goo.push({ x: o.x, y: o.y, r: 17, t: 0, life: 6.5, dmg: o.dmg, seed: Math.floor(g.rng() * 1e6) });
    if (g.goo.length > 9) g.goo.shift();
    g.events.push('spit');
    for (let i = 0; i < 12; i++) { const a = g.rng() * TAU; api.part(g, o.x, o.y, Math.cos(a) * 34, Math.sin(a) * 24 - 10, 0.5, '#9ae03a'); }
  }
  if (g.flasks.length) g.flasks = g.flasks.filter(o => !o.done);
  for (const o of g.goo) {
    o.t += dt;
    for (let i = 0; i < 2; i++) { const b = g.kits[i].boss; if (!b.dead && !(b.z > 0) && hyp(b.x - o.x, b.y - o.y) < o.r + 5) { b.slowT = Math.max(b.slowT || 0, 0.15); hit(g, i, o.dmg * dt, api); } }
  }
  if (g.goo.length) g.goo = g.goo.filter(o => o.t < o.life);
  for (const z of g.zones) {
    z.t += dt;
    if (z.t < z.T || z.done) continue;
    z.done = true; g.shake = Math.max(g.shake, 0.25);
    g.rings.push({ x: z.x, y: z.y, r: 4, max: z.r, t: 0, col: z.kind === 'holy' ? 'roar' : 'dust' });
    g.events.push('slam');
    for (let i = 0; i < 16; i++) { const a = g.rng() * TAU, s = 20 + g.rng() * 40; api.part(g, z.x, z.y, Math.cos(a) * s, Math.sin(a) * s, 0.5, z.kind === 'holy' ? '#ffe9a0' : 'dust'); }
    for (let i = 0; i < 2; i++) { const b = g.kits[i].boss; if (!b.dead && hyp(b.x - z.x, b.y - z.y) < z.r + 3) { hit(g, i, z.dmg, api); z.hit = true; } }
    z.end?.(g, z, api);
  }
  if (g.zones.length) g.zones = g.zones.filter(z => !z.done || z.t < z.T + 0.3);

  for (const u of g.units) {
    if (u.dead || u.gone) continue;
    if (u.hook) {
      const b = g.kits[u.hook.w].boss;
      u.hook.t += dt;
      if (b.dead || u.fear > 0 || u.stun > 0 || u.burn || u.state !== 'fight' || u.hook.t > 4 || g.duo || hyp(b.x - u.x, b.y - u.y) > 120) { u.hook = null; u.hcd = 7; continue; }
      if (u.hook.t > 0.35) {
        const dx = u.x - b.x, dy = u.y - b.y, l = hyp(dx, dy) || 1;
        if (l > 26) { api.push(g, u.hook.w, dx / l * 19 * dt, dy / l * 19 * dt); }
      }
    } else if (u.cls === 'turret') {
      if (u.state === 'flee') { u.gone = true; u.party.units = u.party.units.filter(v => v !== u); continue; }
      if (!u.party.units.some(v => v.cls === 'engineer' && !v.dead && !v.gone)) api.hurtUnit(g, u, 40 * dt);
    }
  }
}

// ------------------------------------------------------------------------------------------------ the new classes

const say = (g, u, dt, k, lines, api) => { if (g.rng() < k * dt) api.bark(g, u, lines[Math.floor(g.rng() * lines.length)]); };

// CLASS entries (world.js). ai(g, u, dt, api): the unit's own behaviour in a fight; true if it has moved for this step.
// guard(g, u, amt, api): what a blow really does. bite(g, u): a multiplier on its own. brave: a Roar does nothing.
export const SPECIALS = {
  // plays them all half again as fast. Kill the music
  bard: { role: 'healer', col: 'pink', hp: 110, spd: 27, heal: 18, rate: 1.6, look: 'druid', pts: 120, ai(g, u, dt, api) {
    u.song = (u.song || 0) - dt;
    if (u.song <= 0) {
      u.song = 0.5;
      for (const v of u.party.units) if (v !== u && !v.dead && hyp(v.x - u.x, v.y - u.y) < 60) v.tempo = g.t + 0.7;
      api.part(g, u.x + (g.rng() - 0.5) * 6, u.y - 9, (g.rng() - 0.5) * 12, -14, 1, '#ffd76a');
    }
    say(g, u, dt, 0.05, ['THIS ONES IN 7/8', 'WONDERWALL?', 'ENCORE', 'LA LA LA', 'BASED ON A TRUE RAID'], api);
    return false;
  } },
  // picks one of you and stays on them. Vicious when you are apart, hopeless when you are not
  duelist: { role: 'melee', col: 'red', hp: 260, spd: 30, dmg: 17, rate: 0.85, look: 'rogue', pts: 140, bite: g => gap(g) > 74 && living(g).length === 2 ? 2.2 : 0.5, ai(g, u, dt, api) {
    if (!u.locked) { u.locked = true; api.bark(g, u, '1V1 ME'); }
    if (gap(g) < 60) say(g, u, dt, 0.12, ['NO FAIR', 'THATS A 2V1', 'REPORTED', 'I SAID 1V1'], api);
    return false;
  } },
  // spears one of you and hauls them off from the other
  harpooner: { role: 'ranged', col: 'steel', hp: 140, spd: 26, dmg: 7, rate: 1.7, bolt: 'arrow', look: 'hunter', pts: 160, ai(g, u, dt, api) {
    if (u.hook) { u.moving = false; u.cast = 0; const b = g.kits[u.hook.w].boss; u.fx = b.x > u.x ? 1 : -1; return true; }
    u.hcd = (u.hcd ?? 2 + g.rng() * 4) - dt;
    const b = foe(g), d = hyp(b.x - u.x, b.y - u.y);
    if (u.hcd <= 0 && d < 100 && !b.dead && !b.evade && !g.units.some(v => v.hook?.w === g.who && !v.dead)) {
      u.hook = { w: g.who, t: 0 }; hit(g, g.who, 40 * power(u), api);
      api.text(g, b.x, b.y - 22, 'HARPOONED', 'steelHi', 1.2); g.events.push('thunk');
      api.bark(g, u, ['GET OVER HERE', 'THAR SHE GOES', 'REEL IT'][Math.floor(g.rng() * 3)]);
      return true;
    }
    return false;
  } },
  // leaves turrets about. They stop when he does
  engineer: { role: 'ranged', col: 'orange', hp: 120, spd: 25, dmg: 6, rate: 1.4, bolt: 'arrow', look: 'berserker', pts: 160, ai(g, u, dt, api) {
    if (u.build > 0) {
      u.build -= dt; u.moving = false;
      if (g.rng() < dt * 12) api.part(g, u.x + 5, u.y - 2, (g.rng() - 0.5) * 30, -20, 0.3, 'spark');
      if (u.build <= 0) {
        const t = api.mkUnit(g, u.party, 'turret', u.x + 6, u.y + 1);
        t.state = 'fight'; t.owner = u; g.events.push('boltland');
        api.bark(g, u, ['TURRET UP', 'ITS SAFE. PROBABLY', 'PATENT PENDING'][Math.floor(g.rng() * 3)]);
      }
      return true;
    }
    u.bcd = (u.bcd ?? 1.5 + g.rng() * 3) - dt;
    if (u.bcd <= 0 && u.party.units.filter(v => v.cls === 'turret' && !v.dead).length < 3) { u.bcd = 10; u.build = 1.2; return true; }
    return false;
  } },
  turret: { role: 'ranged', col: 'steel', hp: 150, spd: 0, dmg: 6, rate: 0.75, bolt: 'arrow', pet: true, brave: true, pts: 60, ai(g, u, dt) {
    const b = foe(g), d = hyp(b.x - u.x, b.y - u.y), c = SPECIALS.turret;
    u.moving = false; u.kx = u.ky = 0; u.aim = Math.atan2(b.y - u.y, b.x - u.x);
    if (d < 105 && !b.dead) { u.cast += dt; if (u.cast > c.rate) { u.cast = 0; g.bolts.push({ x: u.x, y: u.y - 4, dmg: c.dmg * power(u), kind: 'arrow', u, t: 0 }); } }
    return true;
  } },
  // lobs flasks. Where they burst the ground eats your feet
  alchemist: { role: 'ranged', col: 'green', hp: 95, spd: 26, dmg: 5, rate: 1.8, bolt: 'shadow', look: 'warlock', pts: 140, ai(g, u, dt, api) {
    u.fcd = (u.fcd ?? 1 + g.rng() * 4) - dt;
    const b = foe(g), d = hyp(b.x - u.x, b.y - u.y);
    if (u.fcd <= 0 && d < 95 && !b.dead) {
      u.fcd = 5.5 + g.rng() * 2; u.swing = 0.3;
      const o = g.kits[1 - g.who].boss, m = !o.dead && gap(g) < 40 ? middle(g) : b;
      g.flasks.push({ x0: u.x, y0: u.y - 5, x: m.x + (g.rng() - 0.5) * 14, y: m.y + (g.rng() - 0.5) * 14, t: 0, T: 1.15, dmg: 70 * power(u) });
      say(g, u, 1, 0.4, ['SHAKE WELL', 'ITS NOT TOXIC', 'ITS VERY TOXIC', 'OOPS'], api);
    }
    return false;
  } },
  // stands between you. While that shield is up there is no love in the room: no bond, no bringing anyone round
  chaperone: { role: 'tank', col: 'gold', hp: 620, spd: 29, dmg: 9, rate: 1.3, brave: true, look: 'paladin', pts: 260, ai(g, u, dt, api) {
    if (living(g).length < 2 && !g.kits.some(k => k.boss.rev > 0)) return false;
    const m = middle(g), l = gap(g);
    if (l > 130 || hyp(u.x - m.x, u.y - m.y) > 110) return false;
    api.moveTo(u, m.x, m.y, 29, dt);
    if (hyp(u.x - m.x, u.y - m.y) < 22) {
      g.chap = g.t + 0.4; g.chapBy = u.id;
      if (l < 58 && l > 1 && living(g).length === 2 && !g.duo) {
        const [A, B] = g.kits.map(k => k.boss), nx = (B.x - A.x) / l, ny = (B.y - A.y) / l;
        api.push(g, 0, -nx * 9 * dt, -ny * 9 * dt); api.push(g, 1, nx * 9 * dt, ny * 9 * dt); g.who = u.tb;
      }
      say(g, u, dt, 0.18, ['LEAVE ROOM', 'ARMS LENGTH', 'HANDS WHERE I CAN SEE THEM', 'NOT ON MY SHIFT', 'I AM TELLING YOUR MOTHER'], api);
    }
    return true;
  } },
  // the last one: a holy man nine feet wide. His blessing only breaks if you both hit him in the same breath
  officiant: { role: 'tank', col: 'gold', hp: 5200, spd: 17, dmg: 0, rate: 9, brave: true, look: 'king', pts: 25000, big: 2.6,
    guard(g, u, amt, api) {
      if (!(u.bless > 0)) return amt;
      (u.hb ||= {})[g.who] = g.t;
      if (u.hb[0] > g.t - 1.4 && u.hb[1] > g.t - 1.4 && amt > 3) {
        u.bless = 0; u.open = 9; g.shake = 0.5; g.events.push('objection');
        api.text(g, u.x, u.y - 34, 'WE OBJECT', 'pink', 2.2);
        for (let i = 0; i < 30; i++) { const a = g.rng() * TAU, s = 30 + g.rng() * 60; api.part(g, u.x, u.y - 8, Math.cos(a) * s, Math.sin(a) * s, 0.7, '#ffe9a0'); }
        return amt;
      }
      if (amt > 3 && (u.immT || 0) < g.t) { u.immT = g.t + 1; api.text(g, u.x, u.y - 30, 'BLESSED', 'gold', 0.9); }
      return 0;
    },
    ai(g, u, dt, api) {
      if (u.open > 0) { u.open -= dt; if (u.open <= 0) { u.bless = 1; api.text(g, u.x, u.y - 34, 'BLESSED AGAIN', 'gold', 1.6); g.events.push('rez'); } }
      const b = foe(g), d = hyp(b.x - u.x, b.y - u.y);
      if (u.rite > 0) { u.rite -= dt; u.moving = false; return true; }
      u.acd = (u.acd ?? 3) - dt;
      if (u.acd <= 0) {
        const n = u.nact = (u.nact || 0) + 1, low = u.hp < u.maxhp * 0.5;
        u.acd = low ? 3.4 : 4.6; u.rite = 1; u.swing = 0.5;
        if (n % 4 === 0) {        // the rings: one on each of you
          for (const k of g.kits) if (!k.boss.dead) zone(g, k.boss.x, k.boss.y, 26, 1.5, 520);
          api.bark(g, u, 'THE RINGS');
        } else if (n % 4 === 2) { // the aisle: a line of them
          const a = Math.atan2(b.y - u.y, b.x - u.x);
          for (let i = 1; i <= 6; i++) zone(g, u.x + Math.cos(a) * i * 24, u.y + Math.sin(a) * i * 24, 15, 0.9 + i * 0.16, 380);
          api.bark(g, u, 'WALK THE AISLE');
        } else {                  // his staff, all round him
          zone(g, u.x, u.y, low ? 52 : 44, 1.35, 460);
          api.bark(g, u, n % 2 ? 'DEARLY BELOVED' : 'SPEAK NOW');
        }
        return true;
      }
      if (d > 30) api.moveTo(u, b.x, b.y, u.hp < u.maxhp * 0.5 ? 22 : 17, dt); else u.moving = false;
      return true;
    } },
};
