// The six world bosses' own mechanics (js/story.js WORLD_BOSSES says what each one is; js/world.js
// WORLD_BOSS_MONSTERS gives them their plain kit, health and enrage timer). Data first: every boss is a list
// of mechanics from a small set of kinds, run by one interpreter on top of fight.js's monster AI. Pure: no DOM.
//
//   strip    every N s: one player loses their buffs and is weakened for a while        (the Repossessor Prime)
//   adds     at health marks: small monsters split off; with a fuse they blow up when it runs out, hurting
//            players near them and the boss itself if it stands close                    (the Overstock)
//   detain   every N s: stuns the player carrying the most gold                           (Loss Prevention)
//   phase    at a health mark: a lasting change to the boss                               (Loss Prevention)
//   channel  every N s: a long cast. Interrupt it (an interrupt, a silence) or hit it hard enough while it
//            casts, or the whole group pays                                               (the Queue)
//   charge   every N s: winds up, then runs through the player furthest away, trampling everyone on the line.
//            Snare, root or taunt it during the wind-up to turn it: it stumbles and takes more damage
//                                                                                         (the Stampede Sale)
//   rot      every N s: a stack of mildew on every player; a cleanse takes it off, five stacks and you are
//            eaten: a heavy hit, and the boss heals                                       (the Grand Mildew)
//   patch    every N s: a pool on the ground under a player that hurts whoever stays in it (the Grand Mildew)
//
// Numbers are multiples of the boss's own hit (fight.js monsterStats), so they scale with it. Tuned for a group
// of six at level 25; the offline group of four in level-25 gear can do every one (tools/playthrough.mjs
// --world-bosses plays them). They are open-world fights, so they size themselves to who turns up: world.js's
// health is what four bring down in about two minutes, and every player past the fourth adds CROWD.perPlayer
// of it (six players: 1.75x, so the fight is as long and every mechanic comes round). The enrage timer is
// WB_ENRAGE_SEC, a little longer than a dungeon boss's: a group with two healers still gets there.
import * as F from './fight.js';

const C = F.C;
export const WB_ENRAGE_SEC = 300;
export const CROWD = { base: 4, perPlayer: 0.375, max: 12, range: 45 };
export const crowdScale = n => 1 + CROWD.perPlayer * Math.max(0, Math.min(CROWD.max, n) - CROWD.base);

// The small monsters a boss calls or sheds. Not in world.js MONSTERS: they only exist in these fights.
export const WB_ADDS = {
  wb_repo_clerk: { id: 'wb_repo_clerk', name: 'Repossession Clerk', family: 'shrunken', model: 'mon_repossessor', scale: 1, tint: '#5a5a66', abilities: ['claw', 'chain_drag'], levels: [25, 25], rank: 'normal', cc: {} },
  wb_clearance_crate: { id: 'wb_clearance_crate', name: 'Clearance Crate', family: 'mimic', model: 'mon_mimic', scale: 0.8, tint: '#d8b040', abilities: ['bite'], levels: [25, 25], rank: 'normal', cc: {} },
  wb_impatient_customer: { id: 'wb_impatient_customer', name: 'Impatient Customer', family: 'spirit', model: 'mon_wisp', scale: 1, tint: '#b8c8e8', abilities: ['claw', 'drain'], levels: [25, 25], rank: 'normal', cc: {} },
};

export const WORLD_BOSS_KITS = {
  wb_repossessor_prime: {
    intro: 'The Repossessor Prime takes what you are leaning on: keep your buffs short and kill its clerks.',
    mechanics: [
      { id: 'repossess', kind: 'strip', first: 10, every: 22, debuff: { key: 'repossessed', duration: 20, mods: { damageDealt: 0.75 } }, name: 'Repossessed', note: 'One piece of your gear is doing nothing for you.', text: 'REPOSSESSED' },
      { id: 'foreclosure', kind: 'adds', atHp: [0.6, 0.3], count: 2, add: 'wb_repo_clerk', hp: 1.6, dmg: 0.6, text: 'FORECLOSURE' },
    ],
  },
  wb_overstock: {
    intro: 'The Overstock sheds Clearance Crates. They expire: stand clear when they do, and let them go off beside it.',
    mechanics: [
      { id: 'clearance', kind: 'adds', atHp: [0.8, 0.55, 0.3], count: 3, add: 'wb_clearance_crate', hp: 1.2, dmg: 0.5, fuse: 16, burst: { radius: 5, damage: 1.6, bossPct: 0.035, bossRange: 9 }, text: 'CLEARANCE!' },
    ],
  },
  wb_loss_prevention: {
    intro: 'Loss Prevention detains whoever carries the most gold. Bank it first, or be the one in cuffs.',
    mechanics: [
      { id: 'detain', kind: 'detain', first: 12, every: 20, cc: { kind: 'stun', duration: 4 }, text: 'DETAINED' },
      { id: 'lockdown', kind: 'phase', atHp: 0.4, buff: { key: 'lockdown', mods: { damageDealt: 1.25, attackSpeed: 1.15 } }, name: 'Lockdown', note: 'The shutters are down: it hits harder and faster.', text: 'LOCKDOWN' },
    ],
  },
  wb_the_queue: {
    intro: 'The Queue keeps asking for the manager. Interrupt it, or hit it hard while it asks.',
    mechanics: [
      { id: 'ask_for_manager', kind: 'channel', first: 14, every: 24, cast: 4, breakPct: 0.018, name: 'Asks for the Manager',
        fail: { cc: { kind: 'fear', duration: 3 }, radius: 18, adds: { count: 2, add: 'wb_impatient_customer', hp: 1.2, dmg: 0.5 }, stack: { key: 'impatience', max: 5, mods: { damageDealt: 1.1 }, name: 'Impatience', note: 'Nobody came. It hits harder each time.' } },
        text: 'MAY I SPEAK TO THE MANAGER' },
    ],
  },
  wb_stampede_sale: {
    intro: 'The Stampede Sale runs down whoever stands furthest away. Snare, root or taunt it as it winds up to turn it.',
    mechanics: [
      { id: 'stampede', kind: 'charge', first: 10, every: 18, windup: 2.2, width: 3.5, damage: 2.0, dazed: { key: 'turned', duration: 6, mods: { damageTaken: 1.3 } }, name: 'Turned', note: 'It was turned mid-charge and takes more damage.', text: 'STAMPEDE' },
    ],
  },
  wb_grand_mildew: {
    intro: 'The Grand Mildew grows on you. A cleanse takes it off; five layers and it eats you.',
    mechanics: [
      { id: 'mildew', kind: 'rot', first: 6, every: 8, max: 5, tick: 0.1, interval: 2, range: 30, eaten: { damage: 2.6, healPct: 0.02 }, name: 'Mildew', note: 'Cleanse it. At five layers it eats you and the Grand Mildew heals.', text: 'EATEN' },
      { id: 'damp_patch', kind: 'patch', first: 9, every: 14, radius: 4, duration: 8, dps: 0.5, label: 'damp patch' },
    ],
  },
};

const players = (w, m, range = 60) => w.entities.filter(e => e.alive && e.team !== m.team && !e.isPet && !e.isMonster && F.dist(e, m) <= range);
const text = (w, m, t) => w.fx.push({ type: 'text', id: m.id, text: t, x: m.x, z: m.z });
function aura(w, tgt, src, key, duration, mods, extra = {}) {
  tgt.auras = tgt.auras.filter(a => !(a.key === key && a.src === src.id));
  const a = { key, src: src.id, until: w.t + duration, mods: mods || {}, group: null, radius: 0, ...extra };
  tgt.auras.push(a);
  return a;
}

/** Give a freshly spawned world boss its kit. The channel kinds become real cast-time skills (so interrupts work). */
export function armWorldBoss(m, id) {
  const kit = WORLD_BOSS_KITS[id];
  if (!kit) return null;
  m.wb = { id, next: {}, mark: {}, t0: null, live: false, hp0: m.maxHp };
  m.enrageSec = WB_ENRAGE_SEC;
  for (const mech of kit.mechanics) if (mech.kind === 'channel') {
    m.abilities = [...m.abilities.filter(a => a.id !== mech.id), { id: mech.id, name: mech.name, unlock: 1, type: 'cc', target: 'self', range: 0, radius: mech.fail.radius, cast: mech.cast, cooldown: 1, cost: 0,
      spell: true, cc: mech.fail.cc, scripted: true, steady: true }];
  }
  return kit;
}

function spawnAdds(w, m, mech, hooks, spec = mech) {
  const def = WB_ADDS[spec.add], out = [];
  for (let k = 0; k < spec.count; k++) {
    const a = (k / spec.count) * Math.PI * 2 + m.id, r = 2.5 + (m.def?.scale || 1) * 0.6;
    const hp = Math.round(F.MON.hp(m.level) * (spec.hp || 1));
    const e = hooks.spawn ? hooks.spawn(def, m.x + Math.cos(a) * r, m.z + Math.sin(a) * r, { level: m.level, hp, dmgMult: spec.dmg || 1 })
      : F.makeMonster(w, def, { x: m.x + Math.cos(a) * r, z: m.z + Math.sin(a) * r, level: m.level, hp, dmgMult: spec.dmg || 1 });
    w.placeBy?.(e, m);
    e.autoTarget = m.autoTarget; e.summoned = true; e.noLoot = true; e.wbAdd = m.id;
    if (spec.fuse) { e.fuseAt = w.t + spec.fuse; e.fuse = spec.burst; aura(w, e, e, 'expires_soon', spec.fuse, {}, { name: 'Best Before', text: 'Goes off when the timer runs out.' }); }
    out.push(e);
  }
  return out;
}

// The crates' fuses (they belong to the boss that shed them, and go off even if it has since died).
function stepFuses(w, m, hooks) {
  for (const e of w.entities) {
    if (!e.alive || e.wbAdd !== m.id || !e.fuseAt || w.t < e.fuseAt) continue;
    const b = e.fuse;
    e.fuseAt = null;
    w.fx.push({ type: 'text', id: e.id, text: 'EXPIRED!', x: e.x, z: e.z });
    w.fx.push({ type: 'telegraph', shape: 'circle', id: e.id, x: e.x, z: e.z, r: b.radius, dur: 0.4, burst: true });
    for (const o of w.entities) if (o.alive && o.team !== e.team && F.dist(o, e) <= b.radius) C.dealDamage(w, e, o, m.hit * b.damage, { school: 'physical', direct: false, ability: 'expired_crate' });
    if (m.alive && F.dist(m, e) <= b.bossRange) {       // its own stock going off beside it
      const src = players(w, m)[0] || e;
      C.dealDamage(w, src, m, m.maxHp * b.bossPct, { school: 'magic', direct: false, ability: 'expired_crate', fixed: true });
      hooks.onBurst?.(m, e);
    }
    e.hp = 0; e.alive = false; e.diedAt = w.t; e.auras = []; e.cc = {}; e.despawn = true;
    w.fx.push({ type: 'death', id: e.id, killer: null, x: e.x, z: e.z });
  }
}

const RUN = {
  strip(w, m, mech) {
    const ps = players(w, m);
    if (!ps.length) return false;
    const t = ps[Math.floor(w.rng() * ps.length)];
    const taken = t.auras.filter(a => !a.harmful && !a.dot && isFinite(a.until) && !a.elixir && !a.wellFed && !a.onHit).length;
    t.auras = t.auras.filter(a => a.harmful || a.dot || !isFinite(a.until) || a.elixir || a.wellFed || a.onHit);      // what you drank or ate is in you: its stats stay, so its icon does too
    aura(w, t, m, mech.debuff.key, mech.debuff.duration, mech.debuff.mods, { harmful: true, name: mech.name, text: mech.note });
    w.fx.push({ type: 'text', id: t.id, text: mech.text + (taken ? ` (${taken} buff${taken > 1 ? 's' : ''} taken)` : ''), x: t.x, z: t.z });
    return true;
  },
  detain(w, m, mech) {
    const ps = players(w, m);
    if (!ps.length) return false;
    const t = ps.sort((a, b) => (b.purse || 0) - (a.purse || 0) || a.id - b.id)[0];
    const d = C.applyCC(w, m, t, mech.cc);
    w.fx.push({ type: 'text', id: t.id, text: d > 0 ? mech.text : 'SLIPS THE CUFFS', x: t.x, z: t.z });
    return true;
  },
  patch(w, m, mech) {
    const ps = players(w, m);
    if (!ps.length) return false;
    const t = ps[Math.floor(w.rng() * ps.length)];
    w.hazards.push({ x: t.x, z: t.z, r: mech.radius, until: w.t + mech.duration, dps: m.hit * mech.dps, src: m.id, label: mech.label });
    w.fx.push({ type: 'telegraph', shape: 'circle', id: m.id, x: t.x, z: t.z, r: mech.radius, dur: mech.duration });
    return true;
  },
  rot(w, m, mech, hooks) {
    for (const t of players(w, m, mech.range)) {
      const cur = t.auras.find(a => a.key === mech.id && a.src === m.id);
      const stacks = (cur?.stacks || 0) + 1;
      if (stacks >= mech.max) {
        t.auras = t.auras.filter(a => a !== cur);
        w.fx.push({ type: 'text', id: t.id, text: mech.text, x: t.x, z: t.z });
        C.dealDamage(w, m, t, m.hit * mech.eaten.damage, { school: 'magic', direct: false, ability: mech.id });
        m.hp = Math.min(m.maxHp, m.hp + m.maxHp * mech.eaten.healPct);
        w.fx.push({ type: 'heal', id: m.id, src: m.id, amount: Math.round(m.maxHp * mech.eaten.healPct), x: m.x, z: m.z });
        hooks.onEaten?.(m, t);
        continue;
      }
      // a real damage-over-time aura (combat.js ticks it); a cleanse that takes DoTs takes the whole stack
      aura(w, t, m, mech.id, mech.every * 2 + 1, {}, { harmful: true, cleanseMe: true, stacks, name: mech.name, text: mech.note,
        dot: { damage: Math.max(1, Math.round(m.hit * mech.tick * stacks)), interval: mech.interval, school: 'magic', fixed: true }, nextTick: w.t + mech.interval });
    }
    return true;
  },
};

/**
 * Run a world boss's mechanics for one step (after fight.js stepMonster). hooks: { spawn(def, x, z, opts) -> the
 * monster (the game's own spawner), say(text) (a warning line for the log), onBurst, onEaten, onTurned }.
 */
export function stepWorldBoss(w, m, dt, hooks = {}) {
  const st = m.wb, kit = st && WORLD_BOSS_KITS[st.id];
  if (!kit) return;
  stepFuses(w, m, hooks);
  if (!m.alive) return;
  const fighting = m.autoTarget != null && !m.evading;
  if (!fighting) {
    if (st.live && (m.evading || m.hp >= m.maxHp)) {      // it reset: the next pull starts clean
      m.wb = { id: st.id, next: {}, mark: {}, t0: null, live: false, hp0: st.hp0 };
      m.maxHp = st.hp0; m.hp = m.maxHp; m.enrageAt = null; m.hardEnraged = false;
      m.auras = m.auras.filter(a => a.key !== 'hard_enrage');
      m.auras = m.auras.filter(a => !a.wbStack);
      for (const e of w.entities) if (e.wbAdd === m.id && e.alive) { e.alive = false; e.hp = 0; e.despawn = true; e.diedAt = w.t; }
    }
    return;
  }
  if (!st.live) {
    st.live = true; st.t0 = w.t;
    // sized to the crowd at the pull (health only: its hits are the same for everyone)
    const k = crowdScale(players(w, m, CROWD.range).length);
    if (k > 1) { const frac = m.hp / m.maxHp; m.maxHp = Math.round(st.hp0 * k); m.hp = m.maxHp * frac; }
    if (kit.intro) hooks.say?.(kit.intro);
  }
  const pct = m.hp / m.maxHp;
  for (const mech of kit.mechanics) {
    // ---- health marks
    if (mech.atHp != null) {
      const marks = Array.isArray(mech.atHp) ? mech.atHp : [mech.atHp];
      const done = st.mark[mech.id] || 0;
      if (done < marks.length && pct <= marks[done]) {
        st.mark[mech.id] = done + 1;
        text(w, m, mech.text);
        if (mech.kind === 'adds') spawnAdds(w, m, mech, hooks);
        else if (mech.kind === 'phase') m.auras.push({ key: mech.buff.key, src: m.id, until: Infinity, mods: mech.buff.mods, group: null, radius: 0, name: mech.name, text: mech.note, wbStack: true });
      }
      continue;
    }
    // ---- a running charge or channel
    if (mech.kind === 'charge' && st.charge) { stepCharge(w, m, mech, st, dt, hooks); continue; }
    if (mech.kind === 'channel' && st.channel) { stepChannel(w, m, mech, st, hooks); continue; }
    // ---- timers
    if (st.next[mech.id] == null) st.next[mech.id] = st.t0 + mech.first;
    if (w.t < st.next[mech.id] || C.isHardCC(w, m) || m.casting || st.charge || st.channel) continue;
    st.next[mech.id] = w.t + mech.every;
    if (mech.kind === 'charge') startCharge(w, m, mech, st);
    else if (mech.kind === 'channel') startChannel(w, m, mech, st, hooks);
    else RUN[mech.kind]?.(w, m, mech, hooks);
  }
}

// ---- the Queue's question
function startChannel(w, m, mech, st, hooks) {
  m.cooldowns[mech.id] = 0;
  if (!C.useAbility(w, m, mech.id, null).ok) return;
  st.channel = { id: mech.id, hp0: m.hp };
  text(w, m, mech.text);
  hooks.say?.(`${m.name}: ${mech.name}. Interrupt it, or hit it hard!`);
}
function stepChannel(w, m, mech, st, hooks) {
  const ch = st.channel;
  if (m.casting && m.casting.ab.id === mech.id) {
    if (ch.hp0 - m.hp >= m.maxHp * mech.breakPct) { C.cancelCast(w, m, 'interrupt'); st.channel = null; text(w, m, 'SERVED'); hooks.onServed?.(m); }
    return;
  }
  st.channel = null;
  if (C.cooldownLeft(w, m, mech.id) <= 0) { hooks.onServed?.(m); return; }      // it never finished: somebody interrupted it
  // nobody came: the fear has landed (combat.js resolved the cast); now the rest of the bill
  const f = mech.fail;
  if (f.adds) spawnAdds(w, m, mech, hooks, f.adds);
  if (f.stack) {
    const cur = m.auras.find(a => a.key === f.stack.key);
    const n = Math.min(f.stack.max, (cur?.stacks || 0) + 1);
    m.auras = m.auras.filter(a => a !== cur);
    m.auras.push({ key: f.stack.key, src: m.id, until: Infinity, mods: Object.fromEntries(Object.entries(f.stack.mods).map(([k, v]) => [k, Math.pow(v, n)])), group: null, radius: 0, stacks: n, name: f.stack.name, text: f.stack.note, wbStack: true });
  }
}

// ---- the Stampede Sale's run
function startCharge(w, m, mech, st) {
  const ps = players(w, m);
  if (!ps.length) return;
  const t = ps.sort((a, b) => F.dist(b, m) - F.dist(a, m))[0];
  const d = F.dist(t, m) || 1, ux = (t.x - m.x) / d, uz = (t.z - m.z) / d, len = d + 6;
  st.charge = { until: w.t + mech.windup, ux, uz, x0: m.x, z0: m.z, len, tgt: t.id, snare0: m.cc.snare?.until || 0, root0: m.cc.root?.until || 0, taunt0: m.tauntedUntil || 0, target0: m.autoTarget };
  m.face = Math.atan2(ux, uz);
  text(w, m, mech.text);
  w.fx.push({ type: 'telegraph', shape: 'line', id: m.id, x: m.x, z: m.z, x2: m.x + ux * len, z2: m.z + uz * len, w: mech.width, dur: mech.windup });
}
function stepCharge(w, m, mech, st, dt, hooks) {
  const c = st.charge;
  // turned: a new snare or root landed, or it was taunted (a taunt skill changes its target; the rope taunts)
  const turned = (m.cc.snare && m.cc.snare.until > c.snare0 && m.cc.snare.until > w.t) || (m.cc.root && m.cc.root.until > c.root0 && m.cc.root.until > w.t)
    || (m.tauntedUntil || 0) > Math.max(w.t, c.taunt0) || (m.autoTarget !== c.target0 && m.autoTarget != null && m.auras.some(a => a.key === 'called_out' && a.until > w.t));
  if (turned) {
    st.charge = null;
    aura(w, m, m, mech.dazed.key, mech.dazed.duration, mech.dazed.mods, { harmful: true, name: mech.name, text: mech.note });
    text(w, m, 'TURNED');
    hooks.onTurned?.(m);
    return;
  }
  m.holdStill = true;
  if (w.t < c.until) return;
  st.charge = null; m.holdStill = false;
  // everyone standing on the line is trampled; the herd ends up at the far end of it
  for (const o of w.entities) {
    if (!o.alive || o.team === m.team) continue;
    const px = o.x - c.x0, pz = o.z - c.z0, along = px * c.ux + pz * c.uz, off = Math.abs(px * -c.uz + pz * c.ux);
    if (along < -1 || along > c.len || off > mech.width / 2 + 0.5) continue;
    C.dealDamage(w, m, o, m.hit * mech.damage, { school: 'physical', direct: true, ability: mech.id });
  }
  const steps = Math.max(12, Math.ceil((c.len - 2) / 0.5)), step = (c.len - 2) / steps;      // short ones, or it steps over a wall
  for (let k = 0; k < steps; k++) { if (hooks.move) hooks.move(m, c.ux * step, c.uz * step); else { m.x += c.ux * step; m.z += c.uz * step; } }
  w.fx.push({ type: 'use', id: m.id, ability: mech.id, x: m.x, z: m.z });
}
