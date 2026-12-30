// Aisle of the Damned: deterministic real-time combat core. No DOM, no clock, no Math.random.
// Same seed + same inputs = same fight, so the server can run it authoritatively and tests replay.
//
//   const w = createWorld({ seed: 7 });
//   const a = spawnFighter(w, 'bouncer', { team: 1, x: -10 });
//   const b = spawnFighter(w, 'mender', { team: 2, x: 10 });
//   a.autoTarget = b.id; a.move = { x: 1, y: 0 };
//   useAbility(w, a, 'shield_bash', b.id);
//   step(w, 0.05);
//
// Fighters are plain objects. Players and monsters share the shape; `isMonster` makes CC on
// them last CC_RULES.pveMultiplier times longer. Pets are fighters with ownerId.
import { CLASSES, CC_RULES, COMBAT, ARMOR, MAX_LEVEL, versionFor } from './classes.js';
import * as Threat from './threat.js';
import { rng as makeRng } from './rng.js';
import { STATUS_SPEED, flightTime } from './projectiles.js';

export { CLASSES, CC_RULES, COMBAT };

// ------------------------------------------------------------------ world and fighters

export function createWorld({ seed = 1, arenaRadius = 40, log = false } = {}) {
  return { t: 0, rng: makeRng(seed), entities: [], nextId: 1, arenaRadius, log, events: [], barriers: [], timers: [], pvp: false };
}

/** Level scaling for HP, damage and healing: 30% at level 1, 100% at level 25. */
export function levelScale(level) {
  return 0.3 + 0.7 * (Math.max(1, Math.min(MAX_LEVEL, level)) - 1) / (MAX_LEVEL - 1);
}

function baseEntity(w, o) {
  const e = {
    id: w.nextId++, name: o.name, classId: o.classId || null, team: o.team ?? 1,
    x: o.x ?? 0, y: o.y ?? 0, level: o.level ?? MAX_LEVEL,
    isMonster: !!o.isMonster, isPet: !!o.ownerId, ownerId: o.ownerId ?? null,
    maxHp: o.hp, hp: o.hp, mitigation: ARMOR[o.armor || 'cloth'].physical, resist: o.resist || 0,
    speed: o.speed ?? 6, stationary: !!o.stationary,
    res: { type: o.resource?.type || 'none', max: o.resource?.max || 0, regen: o.resource?.regen || 0, cur: 0 },
    basic: o.basic || null, abilities: o.abilities || [], power: o.power ?? 1,
    slots: o.slots || {},
    cooldowns: {}, gcdUntil: 0, lockoutUntil: 0, casting: null,
    auras: [], cc: {}, dr: {},
    stealthed: false, lastCombatAt: -999, swingAt: 0,
    autoTarget: null, move: null, petId: null, expiresAt: o.duration && isFinite(o.duration) ? w.t + o.duration : Infinity,
    alive: true, diedAt: null,
    stats: { dmgDone: 0, healDone: 0, dmgTaken: 0, ccApplied: 0 },
    powers: null, ps: {},        // legendary powers (LEGENDARY_POWERS) and their running state
  };
  e.res.cur = e.res.type === 'rage' ? 0 : e.res.max;
  w.entities.push(e);
  (w._ix ||= new Map()).set(e.id, e);
  return e;
}

/**
 * Spawn a player character (or a class-based NPC) of a class.
 * opts: team, x, y, name, level (1-25), isMonster, power (gear multiplier on damage/heal),
 *       toughness (gear multiplier on HP), slots (equipped gear slots; default: every class
 *       weapon slot filled, so a Greeter has an instrument), stealthed (start in stealth).
 */
export function spawnFighter(w, classId, opts = {}) {
  const c = CLASSES[classId];
  if (!c) throw new Error('unknown class ' + classId);
  const level = opts.level ?? MAX_LEVEL;
  const sc = levelScale(level);
  const slots = opts.slots || Object.fromEntries(Object.keys(c.weapons).map(s => [s, true]));
  const f = baseEntity(w, {
    name: opts.name || c.name, classId, team: opts.team, x: opts.x, y: opts.y, level,
    isMonster: opts.isMonster, hp: Math.round(c.hp * sc * (opts.toughness ?? 1)), armor: c.armor, resist: c.resist,
    speed: c.speed, resource: c.resource, basic: c.basic, slots,
    abilities: c.abilities.filter(a => a.unlock <= level),
    power: sc * (opts.power ?? 1),
  });
  if (opts.stealthed && f.abilities.some(a => a.stealth)) f.stealthed = true;
  return f;
}

/** Spawn a bare monster (or training dummy). def: { name, hp, armor, resist, speed, basic }. */
export function spawnMonster(w, def, opts = {}) {
  return baseEntity(w, { ...def, team: opts.team ?? 9, x: opts.x, y: opts.y, isMonster: true, power: opts.power ?? 1 });
}

// By id through an index (w._ix, filled when an entity is made). Whoever takes an entity out of w.entities deletes
// it from w._ix too (fight.js prune does); an id the index does not know falls back to a search (a pet put back).
export const byId = (w, id) => {
  if (id == null) return null;
  const e = w._ix?.get(id);
  if (e) return e;
  const f = w.entities.find(o => o.id === id) || null;
  if (f) (w._ix ||= new Map()).set(id, f);
  return f || w.souls?.get(id) || null;      // souls: the fallen who are not in this world, only their body is (js/raise.js)
};
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const isEnemy = (a, b) => a.team !== b.team;

// Shared runs (js/dungeon-share.js): a fighter somebody else's game owns (ent.puppet) is a puppet here. The attacker works
// out its half of a blow, w.share.act sends it to the owner, and the owner does the rest once (opts.pre). Nothing in step()
// touches a puppet.
const away = (w, kind, src, tgt, d) => w.share?.act(kind, src, tgt, d);

function emit(w, type, data) { if (w.log) w.events.push({ t: +w.t.toFixed(2), type, ...data }); }

// ------------------------------------------------------------------ auras and modifiers

/** Every aura affecting f: its own plus group auras (songs, chants) from allies in radius. */
export function aurasOn(w, f) {
  const out = [];
  for (const a of f.auras) if (!a.radius) out.push(a);
  for (const e of w.entities) {
    if (!e.auras.length || !e.alive || e.team !== f.team) continue;
    for (const a of e.auras) if (a.radius && (e === f || dist(e, f) <= a.radius * (e.powers?.auraRadius || 1))) out.push(a);
  }
  return out;
}

const MULT = ['damageDealt', 'damageTaken', 'speed', 'healTaken', 'attackSpeed', 'damageVsOthers', 'armorMult'];
/** Combined modifiers: multipliers multiply, dodge/guard/redirect take the max, regen adds. */
export function modsOf(w, f) {
  const m = { damageDealt: 1, damageTaken: 1, speed: 1, healTaken: 1, attackSpeed: 1, damageVsOthers: 1, armorMult: 1,
    dodge: 0, guard: 0, redirectToPet: 0, hpRegen: 0, resRegen: 0, ccImmune: false, calledOutBy: null, guardedBy: null };
  for (const a of aurasOn(w, f)) {
    const md = a.mods || {};
    for (const k of MULT) if (md[k] != null) {
      if (k === 'damageVsOthers') { m.damageVsOthers *= md[k]; m.calledOutBy = a.src; } else m[k] *= md[k];
    }
    if (md.dodge) m.dodge = Math.max(m.dodge, md.dodge);
    if (md.guard) { m.guard = Math.max(m.guard, md.guard); m.guardedBy = a.src; }
    if (md.redirectToPet) m.redirectToPet = Math.max(m.redirectToPet, md.redirectToPet);
    if (md.hpRegen) m.hpRegen += md.hpRegen;
    if (md.resRegen) m.resRegen += md.resRegen;
    if (md.ccImmune) m.ccImmune = true;
  }
  return m;
}

function addAura(w, tgt, src, spec, extra = {}) {
  if (spec.group) tgt.auras = tgt.auras.filter(a => a.group !== spec.group);
  const key = spec.key;
  tgt.auras = tgt.auras.filter(a => !(a.key === key && a.src === src.id));
  const a = { key, src: src.id, until: w.t + (spec.duration ?? Infinity), mods: spec.mods || {},
    group: spec.group || null, radius: spec.radius || 0, ...extra };
  tgt.auras.push(a);
  if (tgt.puppet) away(w, 'aura', src, tgt, { aura: a });
  return a;
}

export function hasAura(f, key) { return f.auras.some(a => a.key === key); }

// ------------------------------------------------------------------ crowd control

export function hasCC(w, f, kind) { const c = f.cc[kind]; return !!(c && c.until > w.t); }
// Hard CC: no skills, no swings. Fear is hard CC that still moves (the feared run, see fleeDir).
export function isHardCC(w, f) { return hasCC(w, f, 'stun') || hasCC(w, f, 'mez') || hasCC(w, f, 'fear'); }
export function isImmobile(w, f) { return hasCC(w, f, 'stun') || hasCC(w, f, 'mez') || hasCC(w, f, 'root'); }
/** Unit vector { x, y } a feared fighter runs along: straight away from whoever feared it (null if not feared). */
export function fleeDir(w, f) {
  const c = f.cc.fear;
  if (!c || c.until <= w.t) return null;
  const s = byId(w, c.src);
  const dx = s ? f.x - s.x : 0, dy = s ? f.y - s.y : 0, l = Math.hypot(dx, dy);
  if (l < 1e-3) return { x: Math.cos(c.angle || 0), y: Math.sin(c.angle || 0) };
  return { x: dx / l, y: dy / l };
}

/** Current DR step for a category on f (0 = full, 3 = immune), honoring the reset window. */
export function drLevel(w, f, kind) {
  const d = f.dr[kind];
  if (!d || w.t - d.lastAt >= CC_RULES.drReset) return 0;
  return d.level;
}

/**
 * Apply CC with diminishing returns. Returns the duration applied (0 if immune/resisted).
 * Base durations are PvP; monsters get CC_RULES.pveMultiplier times as long.
 */
export function applyCC(w, src, tgt, cc) {
  if (!tgt.alive || tgt.ghost) return 0;
  const kind = cc.kind;
  if (tgt.puppet) { away(w, 'cc', src, tgt, { kind, duration: cc.duration, slow: cc.slow || 0 }); src.stats.ccApplied++; return cc.duration; }   // resistances and diminishing returns are its owner's to know
  if (modsOf(w, tgt).ccImmune) { emit(w, 'immune', { src: src.id, tgt: tgt.id, kind, why: 'ccImmune' }); return 0; }
  // Per-kind resistance (world.js monster families: 1 normal, 0.5 resist, 0 immune). Players have none.
  const resist = tgt.ccResist ? (tgt.ccResist[kind] ?? 1) : 1;
  if (resist <= 0) { emit(w, 'immune', { src: src.id, tgt: tgt.id, kind, why: 'resist' }); return 0; }
  const level = drLevel(w, tgt, kind);
  const mult = CC_RULES.drSteps[Math.min(level, CC_RULES.drSteps.length - 1)];
  if (mult <= 0) { emit(w, 'immune', { src: src.id, tgt: tgt.id, kind, why: 'dr' }); return 0; }
  const dur = cc.duration * mult * resist * (tgt.isMonster ? CC_RULES.pveMultiplier : 1);
  tgt.dr[kind] = { level: level + 1, lastAt: w.t };
  const cur = tgt.cc[kind];
  if (kind === 'snare' && cur && cur.until > w.t) {
    tgt.cc[kind] = { until: Math.max(cur.until, w.t + dur), src: src.id, slow: Math.max(cur.slow, cc.slow || 0.4), soaked: 0 };
  } else {
    tgt.cc[kind] = { until: w.t + dur, src: src.id, slow: cc.slow || 0, soaked: 0, ...(cc.sleep ? { sleep: true } : {}), ...(kind === 'fear' ? { angle: w.rng() * Math.PI * 2 } : {}) };
  }
  if (kind === 'stun' || kind === 'mez' || kind === 'fear') cancelCast(w, tgt, kind);
  if (kind === 'silence' && tgt.casting && isSpell(tgt.casting.ab)) cancelCast(w, tgt, kind);
  tgt.stealthed = false;
  if (!src.isMonster && !tgt.isMonster) tgt.lastPlayerCCAt = w.t;
  src.stats.ccApplied++;
  Threat.held(tgt, src);
  emit(w, 'cc', { src: src.id, tgt: tgt.id, kind, dur: +dur.toFixed(2), dr: level });
  return dur;
}

function clearCC(f, kinds) { for (const k of kinds) delete f.cc[k]; }

// ------------------------------------------------------------------ damage and healing

function roll(w, amount, canCrit) {
  let v = amount * (1 - COMBAT.variance + 2 * COMBAT.variance * w.rng());
  let crit = false;
  if (canCrit && w.rng() < COMBAT.critChance) { v *= COMBAT.critMult; crit = true; }
  return { v, crit };
}

function touchCombat(w, ...es) { for (const e of es) if (e) e.lastCombatAt = w.t; }

// Who fights whom, for those who would hide afterwards (noHiding). A pet's fight is its owner's.
function noteFight(w, src, tgt) {
  if (src === tgt) return;
  const a = src.isPet ? byId(w, src.ownerId) : src, b = tgt.isPet ? byId(w, tgt.ownerId) : tgt;
  if (!a || !b || a === b) return;
  if (b.isMonster) { b.hitBy = a.id; b.hitAt = w.t; a.mobFight = true; }
  else if (a.isMonster) b.mobFight = true;
  else a.pvpAt = b.pvpAt = w.t;
}

/**
 * Deal damage. opts: { school, direct (can interrupt/crit/be dodged), ability, fixed }. Returns damage dealt.
 * fixed: the amount is final (a potion flask, a poison, a legendary's burst): no power, roll, armor or resist;
 * only the target's damage-taken modifiers apply (an evading monster still takes none).
 * pre: the attacker's half is already in the amount (it came from another player's game), crit as it says.
 */
export function dealDamage(w, src, tgt, amount, opts = {}) {
  if (!tgt.alive || amount <= 0 || tgt.ghost) return 0;
  const school = opts.school || 'physical';
  const sm = modsOf(w, src), tm = modsOf(w, tgt);
  touchCombat(w, src, tgt);
  noteFight(w, src, tgt);
  // the last ticks of a poison whose maker is dead, gone or on its way home hurt, but they give nobody away
  if (opts.direct || (src !== tgt && !(src.isMonster && (!src.alive || src.evading)))) tgt.stealthed = false;
  if (opts.fixed) {
    const fv = amount * tm.damageTaken;
    if (fv <= 0) return 0;
    if (tgt.puppet) { away(w, 'hurt', src, tgt, { v: amount, school, fixed: true, direct: opts.direct, ability: opts.ability }); emit(w, 'hit', { src: src.id, tgt: tgt.id, ability: opts.ability, amount: Math.round(fv), crit: false, direct: !!opts.direct }); return fv; }
    applyHp(w, src, tgt, fv, school);
    emit(w, 'hit', { src: src.id, tgt: tgt.id, ability: opts.ability, amount: Math.round(fv), crit: false, direct: !!opts.direct, pre: !!opts.pre });
    if (hasCC(w, tgt, 'mez')) endCC(w, tgt, 'mez', 'broken');
    return fv;
  }
  if (!opts.pre && opts.direct && school === 'physical' && tm.dodge && w.rng() < tm.dodge) {
    if (tgt.puppet) away(w, 'avoid', src, tgt, { what: 'dodge' });
    emit(w, 'dodge', { src: src.id, tgt: tgt.id, ability: opts.ability }); w.avoided = true; return 0;
  }
  // Guard: a guardian standing close blocks a share of physical hits outright.
  if (!opts.pre && opts.direct && school === 'physical' && tm.guard && tm.guardedBy != null) {
    const g = byId(w, tm.guardedBy);
    if (g && g.alive && g !== tgt && dist(g, tgt) <= 6 && w.rng() < tm.guard) {
      if (tgt.puppet) away(w, 'avoid', src, tgt, { what: 'guard' });
      emit(w, 'guard', { src: src.id, tgt: tgt.id, guard: g.id }); touchCombat(w, g); w.avoided = true; return 0;
    }
  }
  let { v, crit } = opts.pre ? { v: amount, crit: !!opts.crit } : roll(w, amount * src.power, !!opts.direct);
  if (!opts.pre) {
    v *= sm.damageDealt;
    if (sm.calledOutBy != null && sm.calledOutBy !== tgt.id) v *= sm.damageVsOthers;
    v *= powerHitBonus(w, src, tgt, opts);          // legendary powers: Markdown, Tagged, Discrepancy
  }
  const mine = v;
  v *= tm.damageTaken * (1 - (school === 'physical' ? tgt.mitigation * tm.armorMult : tgt.resist));
  if (tgt.puppet) {                                 // its owner takes the health off; the number is ours to see at once
    away(w, 'hurt', src, tgt, { v: mine, school, direct: !!opts.direct, crit, ability: opts.ability });
    if (src.res.type === 'rage') src.res.cur = Math.min(src.res.max, src.res.cur + v * COMBAT.rageFromDealt);
    src.stats.dmgDone += v;
    emit(w, 'hit', { src: src.id, tgt: tgt.id, ability: opts.ability, amount: Math.round(v), crit, direct: !!opts.direct });
    if (opts.direct) afterDirectHit(w, src, tgt);
    return v;
  }
  // Buddy System: part of the hit goes to the pet.
  if (tm.redirectToPet && tgt.petId) {
    const pet = byId(w, tgt.petId);
    if (pet && pet.alive) { const share = v * tm.redirectToPet; v -= share; applyHp(w, src, pet, share, school); }
  }
  applyHp(w, src, tgt, v, school);
  emit(w, 'hit', { src: src.id, tgt: tgt.id, ability: opts.ability, amount: Math.round(v), crit, direct: !!opts.direct, pre: !!opts.pre });   // direct: a blow, not a DoT / burning-ground tick (chars.js flinches on blows only)
  // Breaks: mez on any damage, root and fear after soaking a share of max HP.
  if (hasCC(w, tgt, 'mez')) { endCC(w, tgt, 'mez', 'broken'); }
  if (hasCC(w, tgt, 'root')) {
    const r = tgt.cc.root; r.soaked += v;
    if (r.soaked >= CC_RULES.rootBreakFraction * tgt.maxHp) endCC(w, tgt, 'root', 'broken');
  }
  if (hasCC(w, tgt, 'fear')) {
    const r = tgt.cc.fear; r.soaked += v;
    if (r.soaked >= CC_RULES.fearBreakFraction * tgt.maxHp) endCC(w, tgt, 'fear', 'broken');
  }
  if (opts.direct && tgt.casting && !tgt.casting.ab.steady && dist(src, tgt) <= COMBAT.meleeRange && w.rng() < COMBAT.hitInterruptChance) cancelCast(w, tgt, 'hit');
  if (opts.direct && !opts.pre) afterDirectHit(w, src, tgt);
  return v;
}

function applyHp(w, src, tgt, v, school) {
  // hpFloor: health cannot drop below it (phased encounters; Grubb never dies).
  if (tgt.hpFloor > 0 && tgt.hp - v < tgt.hpFloor) v = Math.max(0, tgt.hp - tgt.hpFloor);
  if (tgt.hp - v <= 0 && welcomeBack(w, tgt)) v = Math.max(0, tgt.hp - 1);
  const took = Math.min(v, Math.max(0, tgt.hp));   // what it really lost (no overkill) for the guards' share below
  tgt.hp -= v;
  // Idle monsters must notice a hit from outside their proximity radius. Let the
  // next AI tick validate the attacker and alert the camp, without stealing aggro.
  if (v > 0 && tgt.isMonster && tgt.autoTarget == null && src.team !== tgt.team && !tgt.ai) tgt.provokedBy ??= src.id;
  if (v > 0 && tgt.isMonster) tgt.hurtBy = src.id;      // who hit it last (a fish shot from the land swims off: js/fight.js)
  if (tgt.isMonster) Threat.struck(w, src, tgt, took);
  src.stats.dmgDone += v; tgt.stats.dmgTaken += v;
  // who hurt a monster: town guards (js/townsfolk.js), agents (js/agents-play.js) or players and their side. game.js pays no reward when the
  // guards did a big enough share (GUARD_STEAL).
  if (tgt.isMonster && v > 0) { const b = tgt.dmgBy ||= { player: 0, guard: 0, agent: 0 }, by = src.ownerId != null && src.isPet ? byId(w, src.ownerId) || src : src; b[by.kind === 'guard' || by.kind === 'agent' ? by.kind : 'player'] += took; }
  if (src.res.type === 'rage') src.res.cur = Math.min(src.res.max, src.res.cur + v * COMBAT.rageFromDealt);
  if (tgt.res.type === 'rage') tgt.res.cur = Math.min(tgt.res.max, tgt.res.cur + v * COMBAT.rageFromTaken);
  // Fractional damage must not leave a monster standing with less than one
  // point. Use the normal death event for loot, XP, quests and respawns.
  if (tgt.hp <= 0 || (tgt.isMonster && tgt.hp < 1 && !(tgt.hpFloor > 0))) kill(w, tgt, src);
}

function endCC(w, f, kind, why) {
  delete f.cc[kind];
  emit(w, 'ccEnd', { tgt: f.id, kind, why });
}

export function heal(w, src, tgt, amount, opts = {}) {
  if (!tgt.alive || amount <= 0) return 0;
  const tm = modsOf(w, tgt);
  let { v } = opts.pre ? { v: amount } : roll(w, amount * src.power, opts.canCrit !== false);
  if (tgt.puppet) away(w, 'heal', src, tgt, { v, ability: opts.ability });
  v *= tm.healTaken;
  const real = Math.min(v, tgt.maxHp - tgt.hp);
  if (!tgt.puppet) tgt.hp += real;
  if (!tgt.isMonster) Threat.healed(w, src, tgt, real);
  src.stats.healDone += real;
  const rt = src.powers?.returns;      // The Lost and Found: a share of the overhealing is kept for later
  if (rt && v > real && !src.puppet) src.ps.stored = Math.min(rt.cap * src.maxHp, (src.ps.stored || 0) + (v - real) * (pvpNow(w, src) ? rt.sharePvp : rt.share));
  emit(w, 'heal', { src: src.id, tgt: tgt.id, ability: opts.ability, amount: Math.round(real), pre: !!opts.pre });
  return real;
}

export const slay = (w, f, by) => { if (f.alive) kill(w, f, by); };
function kill(w, f, by) {
  f.hp = 0; f.alive = false; f.diedAt = w.t; f.casting = null; f.move = null;
  f.auras = []; f.cc = {};
  emit(w, 'death', { tgt: f.id, by: by && by.id });
  if (f.isPet && !f.stationary && by) petReturn(w, f);
}

// ------------------------------------------------------------------ abilities

const isSpell = ab => ab.spell ?? ((ab.cast || 0) > 0 || ab.school === 'magic');

/** f's skill by id, in the version it has right now: hidden or in the open (classes.js `stealthed`). */
export const findAbility = (f, id) => versionFor(f, f.abilities.find(a => a.id === id) || null);
// face = 0 looks down +z (combat's y). The rear arc spans 60 degrees either side of directly behind.
export function behind(attacker, target) {
  const dx = attacker.x - target.x, dz = (attacker.z ?? attacker.y) - (target.z ?? target.y), d = Math.hypot(dx, dz);
  const face = target.face || 0;
  return d > 0.01 && dx * Math.sin(face) + dz * Math.cos(face) <= -0.5 * d + 1e-8;
}

/** Can f see target? Stealthed enemies are only visible inside COMBAT.stealthDetect. */
export function canSee(f, tgt) {
  if (!tgt || !tgt.alive) return false;
  if ((tgt.ghost || f.ghost) && tgt.team !== f.team) return false;      // the dead and the living do not see each other (js/ghost.js)
  if (!tgt.stealthed || tgt.team === f.team) return true;
  if (tgt.classId === 'shoplifter' && behind(tgt, f)) return false;
  let r = COMBAT.stealthDetect;
  for (const a of tgt.auras) if (a.mods.detect) r *= a.mods.detect;
  return dist(f, tgt) <= r;
}

export function cooldownLeft(w, f, id) { return Math.max(0, (f.cooldowns[id] || 0) - w.t); }

/** The spot `gap` meters behind target, where a slip lands. */
export function slipSpot(target, gap) {
  const face = target.face || 0;
  return { x: target.x - Math.sin(face) * gap, y: target.y - Math.cos(face) * gap };
}

/** Is a living monster after f: f is its target, or a taunt binds it to f? One walking home, or after f's pet or a friend, is not. */
export function hunted(w, f) {
  for (const e of w.entities) if (e.isMonster && e.alive && !e.evading && isEnemy(e, f) && (e.autoTarget === f.id || (e.tauntedUntil > w.t && e.tauntedBy === f.id))) return true;
  return false;
}

// Is a living monster still fighting f, f's pet or a friend at f's side? One that f hit a moment ago is, though it may
// not have turned round yet (another player's game may be running it). One that died, went home or lost them is not.
const JUST_HIT = 1.2, BESIDE = 40;
export function mobFight(w, f) {
  for (const e of w.entities) if (fighting(w, e, f)) return true;
  return false;
}
/** Is this one monster in f's fight, by the same rule? hit: for how long a blow of f's keeps it in. */
export function fighting(w, e, f, hit = JUST_HIT) {
  if (!e.isMonster || !e.alive || e.evading || !isEnemy(e, f)) return false;
  if (e.autoTarget === f.id || (e.tauntedUntil > w.t && e.tauntedBy === f.id) || (e.hitBy === f.id && w.t - e.hitAt < hit)) return true;
  const o = e.autoTarget == null ? null : byId(w, e.autoTarget);
  return !!(o && o.alive && o.team === f.team && o.kind !== 'guard' && o.kind !== 'npc' && o.kind !== 'agent' && f.kind !== 'agent' && (o.ownerId === f.id || dist(o, f) < BESIDE));
}

/**
 * Why f cannot slip into stealth now ('hunted' | 'in combat'), or null. Against monsters a fight is over the moment none
 * of them is in it any more; against players COMBAT.outOfCombat seconds after the last blow, or people would hide mid-duel.
 */
export function noHiding(w, f) {
  if (hunted(w, f)) return 'hunted';
  if (w.t - (f.pvpAt ?? -999) < COMBAT.outOfCombat) return 'in combat';
  return w.t - f.lastCombatAt < COMBAT.outOfCombat && mobFight(w, f) ? 'in combat' : null;
}
const hideSkill = f => { for (const a of f.abilities) if (a.stealth && !a.vanish) return a; return null; };

/** Check whether f could use ability id on targetId right now. Returns { ok, reason, target }. */
export function canUse(w, f, id, targetId) {
  const ab = findAbility(f, id);
  if (!ab) return { ok: false, reason: 'unknown' };
  if (!f.alive) return { ok: false, reason: 'dead' };
  if (f.casting) return { ok: false, reason: 'casting' };
  if (cooldownLeft(w, f, id) > 0) return { ok: false, reason: 'cooldown' };
  if (ab.gcd !== false && f.gcdUntil > w.t) return { ok: false, reason: 'gcd' };
  if (f.res.cur < (ab.cost || 0)) return { ok: false, reason: 'resource' };
  if (isHardCC(w, f) && !ab.usableWhileCC) return { ok: false, reason: 'cc' };
  if (hasCC(w, f, 'silence') && isSpell(ab) && !ab.usableWhileCC) return { ok: false, reason: 'silenced' };
  if ((ab.cast || 0) > 0 && f.lockoutUntil > w.t) return { ok: false, reason: 'lockout' };
  if ((ab.dash || ab.slip) && hasCC(w, f, 'root')) return { ok: false, reason: 'rooted' };
  if (ab.requires === 'stealth' && !f.stealthed) return { ok: false, reason: 'needs stealth' };
  if (ab.oncePerStealth && f.sneaked?.[id]) return { ok: false, reason: 'once' };
  if (ab.requires === 'outOfCombat') {
    const why = ab.stealth ? noHiding(w, f) : w.t - f.lastCombatAt < COMBAT.outOfCombat ? 'in combat' : null;
    if (why) return { ok: false, reason: why };
  }
  const pet = f.petId ? byId(w, f.petId) : null;
  if (ab.requires === 'pet' && !(pet && pet.alive)) return { ok: false, reason: 'no pet' };
  if (ab.requires === 'noPet' && pet && pet.alive) return { ok: false, reason: 'pet out' };
  if (ab.requiresSlot && !f.slots[ab.requiresSlot]) return { ok: false, reason: 'needs ' + ab.requiresSlot };
  let target = f;
  if (ab.target === 'enemy') {
    target = byId(w, targetId);
    if (!target || !target.alive || !isEnemy(f, target)) return { ok: false, reason: 'bad target' };
    if (!canSee(f, target)) return { ok: false, reason: 'not visible' };
    const from = ab.petCommand ? pet : f;
    const d = dist(from, target);
    if (d > (ab.range || 0) + 0.01) return { ok: false, reason: 'range' };
    if (ab.minRange && d < ab.minRange) return { ok: false, reason: 'too close' };
    if (ab.rearOnly && !behind(f, target)) return { ok: false, reason: 'behind' };
    if ((ab.dash || ab.slip || ab.petCommand?.dash) && !dashEnd(w, from, target, ab)) return { ok: false, reason: 'no way' };
  } else if (ab.target === 'ally') {
    target = targetId != null ? byId(w, targetId) : f;
    if (!target || !target.alive || target.team !== f.team) return { ok: false, reason: 'bad target' };
    if (ab.allyOnly && target === f) return { ok: false, reason: 'not self' };
    if (dist(f, target) > (ab.range || 0) + 0.01 && target !== f) return { ok: false, reason: 'range' };
    if (ab.usableWhileCC === true && isHardCC(w, f) && target !== f) return { ok: false, reason: 'cc' };
  } else if (ab.target === 'pet') {
    target = pet;
    if (!target || !target.alive) return { ok: false, reason: 'no pet' };
    if (dist(f, target) > (ab.range || 0)) return { ok: false, reason: 'range' };
  } else if (ab.target === 'deadAlly') {
    target = byId(w, targetId);
    if (!target || target.alive || target.team !== f.team) return { ok: false, reason: 'bad target' };
    if (dist(f, target) > ab.range) return { ok: false, reason: 'range' };
  }
  return { ok: true, ab, target };
}

/** Start using an ability. Instant skills launch now; cast-time skills start a cast. */
export function useAbility(w, f, id, targetId) {
  const r = canUse(w, f, id, targetId);
  if (!r.ok) return r;
  const { ab, target } = r;
  f.res.cur -= ab.cost || 0;
  if (ab.gcd !== false) f.gcdUntil = w.t + COMBAT.gcd;
  if ((ab.cast || 0) > 0) {
    f.casting = { ab, targetId: target ? target.id : null, endsAt: w.t + ab.cast };
    f.move = null;
    if (!ab.stealth && !ab.quiet) f.stealthed = false;
    emit(w, 'castStart', { src: f.id, ability: ab.id });
  } else {
    f.cooldowns[ab.id] = w.t + (ab.cooldownPvp && pvpNow(w, f) ? ab.cooldownPvp : ab.cooldown || 0);
    resolve(w, f, ab, target);
  }
  return { ok: true };
}

export function cancelCast(w, f, why) {
  if (!f.casting) return;
  emit(w, 'castCancel', { src: f.id, ability: f.casting.ab.id, why });
  f.casting = null;
}

function resolve(w, f, ab, tgt) {
  if (!ab.stealth && !ab.quiet) f.stealthed = false;
  if (ab.oncePerStealth) (f.sneaked ||= {})[ab.id] = true;
  const speed = ab.target === 'enemy' && tgt && STATUS_SPEED[ab.id];
  const flight = speed ? flightTime(dist(f, tgt), speed) : 0;
  emit(w, 'use', { src: f.id, ability: ab.id, tgt: tgt && tgt.id, flight, ...(ab.look ? { look: ab.look } : {}) });
  if (flight) {
    // Pay once at launch. Damage, avoidance, immunity and DR resolve together on
    // arrival. A moving target stays locked, a removed or friendly target does not.
    w.timers.push({ at: w.t + flight, run(world) {
      if (!f.alive || !tgt.alive || !isEnemy(f, tgt) || byId(world, f.id) !== f || byId(world, tgt.id) !== tgt) return;
      deliver(world, f, ab, tgt);
    } });
    return;
  }
  deliver(w, f, ab, tgt);
}

/** Where a charge, a slip or the pet's rush at tgt ends: [x, y], or null when something stands in the way (js/reach.js; an arena has nothing). */
function dashEnd(w, f, tgt, ab) {
  let x = f.x, y = f.y;
  if (ab.slip) ({ x, y } = slipSpot(tgt, ab.slip));
  else { const d = dist(f, tgt); if (d <= 1.5) return [x, y]; const k = (d - 1.5) / d; x += (tgt.x - x) * k; y += (tgt.y - y) * k; }
  return w.dashTo ? w.dashTo(f, x, y, tgt) : [x, y];
}

function deliver(w, f, ab, tgt) {
  if (ab.dash && tgt) {
    const to = dashEnd(w, f, tgt, ab);
    if (to && !barrierStep(w, f, ...to).blocked) [f.x, f.y] = to;
  }
  if (ab.slip && tgt) { const to = dashEnd(w, f, tgt, ab); if (to && !barrierStep(w, f, ...to).blocked) { [f.x, f.y] = to; clampArena(w, f); } }
  if (ab.rope) plantRope(w, f, ab.rope);
  if (ab.resetCooldown) { if (tgt?.puppet) away(w, 'cooldown', f, tgt); else overrideCooldown(w, f, tgt || f); }
  const wb = f.powers?.welcomeBack;    // The Door Chime: a song opens the window (when the long cooldown is ready)
  if (wb && ab.buff?.group === 'song' && (f.ps.wbReadyAt || 0) <= w.t) f.ps.wbUntil = w.t + wb.window;
  if (ab.trail) {
    // Left at the starting point before the leap: CC every visible enemy within the radius.
    for (const e of w.entities) if (e.alive && isEnemy(f, e) && canSee(f, e) && dist(e, f) <= ab.trail.radius) applyCC(w, f, e, ab.trail.cc);
  }
  if (ab.leapBack) leapAway(w, f, ab.leapBack);
  if (ab.cleanse) {
    const who = ab.target === 'ally' ? (tgt || f) : f;
    clearCC(who, ab.cleanse.kinds);
    if (who.puppet) away(w, 'cleanse', f, who, ab.cleanse);
    if (ab.cleanse.dots) who.auras = who.auras.filter(a => !(a.dot || a.harmful));
    if (ab.ccImmune) addAura(w, who, f, { key: 'cc_immune', duration: ab.ccImmune, mods: { ccImmune: true } });
  }
  if (ab.stealth) {
    if (!f.stealthed) f.sneaked = null;
    f.stealthed = true;
    if (ab.vanish) {
      lose(w, f);
      if (w.share && !w.share.hosting) away(w, 'vanish', f, f);
      f.lastCombatAt = -999;
    }
  }
  if (ab.taunt && tgt && tgt.isMonster) { Threat.taunted(w, tgt, f); if (tgt.puppet) away(w, 'taunt', f, tgt, {}); }
  if (ab.pull && tgt && tgt.alive && !hasCC(w, tgt, 'root') && !modsOf(w, tgt).ccImmune) {
    const d = dist(f, tgt);
    if (tgt.puppet) away(w, 'pull', f, tgt);
    else if (d > 2) dragTo(w, tgt, f, (d - 2) / d);
    emit(w, 'pull', { src: f.id, tgt: tgt.id });
  }
  // Targets: an area around the target (or self), else the single target.
  let targets = [];
  if (ab.radius) {
    const c = ab.target === 'self' ? f : tgt;
    const wantEnemy = ab.damage != null || ab.cc || ab.target === 'enemy';
    targets = w.entities.filter(e => e.alive && dist(e, c) <= ab.radius &&
      (ab.heal ? e.team === f.team : wantEnemy ? isEnemy(f, e) && canSee(f, e) : true));
  } else if (ab.target === 'enemy') targets = [tgt];
  for (const t of targets) {
    if (ab.damage) {
      const bonus = ab.bonusVsCC && isHardCC(w, t) ? ab.bonusVsCC : 1;
      w.avoided = false;
      dealDamage(w, f, t, ab.damage * bonus, { school: ab.school, direct: true, ability: ab.id });
      if (w.avoided) { w.avoided = false; continue; } // dodged or guarded: no rider effects
    }
    if (ab.heal && ab.radius) heal(w, f, t, ab.heal, { ability: ab.id });
    const rot = ab.dot && ab.debuff?.key === ab.id;       // a poison and its weakness under one name are one aura
    if (ab.dot && t.alive) {
      addAura(w, t, f, { key: ab.id, duration: ab.dot.duration, mods: rot ? ab.debuff.mods : undefined },
        { dot: { damage: ab.dot.damage, interval: ab.dot.interval || 1, school: ab.school || 'physical' }, nextTick: w.t + (ab.dot.interval || 1), harmful: true, ...(ab.open ? { name: ab.name } : {}) });
    }
    if (ab.debuff && !rot && t.alive) addAura(w, t, f, ab.debuff, { harmful: true });
    if (ab.interrupt && t.alive) {
      if (t.casting) cancelCast(w, t, 'interrupt');
      const dz = f.powers?.discrepancy;    // The Great Ledger (Abridged): the school stays locked longer
      const lock = COMBAT.lockout + (dz ? (t.isMonster ? dz.lock : dz.lockPvp) : 0);
      t.lockoutUntil = Math.max(t.lockoutUntil, w.t + lock);
      if (t.puppet) away(w, 'interrupt', f, t, { lock });
    }
    if (ab.cc && t.alive) applyCC(w, f, t, ab.cc);
    if (ab.requires === 'stealth' && !ab.quiet && f.powers?.lift && t.alive) liftBuff(w, f, t);
    const tg = f.powers?.tag;            // Tagwell's Price Gun: the named skill lands twice on a tagged monster
    if (tg?.doubleHit && ab.id === tg.doubleHit.ability && ab.damage && t.alive && t.isMonster && t.auras.some(a => a.key === 'tagged' && a.src === f.id)) {
      dealDamage(w, f, t, ab.damage * tg.doubleHit.share, { school: ab.school, direct: true, ability: ab.id });
      emit(w, 'proc', { src: f.id, tgt: t.id, power: 'tagged_twice' });
    }
  }
  if (ab.heal && !ab.radius && tgt) heal(w, f, tgt, ab.heal, { ability: ab.id });
  if (ab.buff && ab.target !== 'enemy') addAura(w, tgt || f, f, ab.buff);
  if (ab.summon) summon(w, f, ab.summon);
  if (ab.petCommand && tgt) {
    const pet = byId(w, f.petId);
    if (pet && pet.alive) {
      const pc = ab.petCommand;
      if (pc.dash) [pet.x, pet.y] = dashEnd(w, pet, tgt, pc) || [pet.x, pet.y];
      pet.autoTarget = tgt.id; pet.orderTarget = tgt.id;     // an order: even a passive pet sees it through
      w.avoided = false;
      if (pc.damage) dealDamage(w, pet, tgt, pc.damage, { school: 'physical', direct: true, ability: ab.id });
      if (pc.cc && tgt.alive && !w.avoided) applyCC(w, pet, tgt, pc.cc);
      w.avoided = false;
    }
  }
  if (ab.resurrect && tgt?.soul) tgt.raise();
  else if (ab.resurrect && tgt && !tgt.alive && tgt.puppet) away(w, 'resurrect', f, tgt, { hpPct: ab.resurrect.hpPct });
  else if (ab.resurrect && tgt && !tgt.alive) {
    tgt.alive = true; tgt.hp = tgt.maxHp * ab.resurrect.hpPct; tgt.diedAt = null;
    emit(w, 'resurrect', { src: f.id, tgt: tgt.id });
  }
}

// f is out of sight, or was put somewhere else: nobody goes for it any more.
export function lose(w, f) {
  for (const e of w.entities) {
    if (!isEnemy(e, f)) continue;
    if (e.autoTarget === f.id) e.autoTarget = null;
    if (e.provokedBy === f.id) e.provokedBy = null;
    if (e.isMonster) Threat.forget(e, f.id);
    if (e.casting && e.casting.targetId === f.id) cancelCast(w, e, 'vanish');
  }
}

const grazing = e => !!e.def?.livestock && e.autoTarget == null;      // a cow or a sheep nobody has hurt: no foe to mind
/** t is dragged a share k of the way to f, as far as nothing is in between. */
export function dragTo(w, t, f, k) { const x = t.x + (f.x - t.x) * k, y = t.y + (f.y - t.y) * k; [t.x, t.y] = w.pullTo ? w.pullTo(t, x, y) : [x, y]; }
function leapAway(w, f, distance) {
  const foes = w.entities.filter(e => e.alive && isEnemy(f, e) && !e.isPet && !grazing(e));
  let dx = 0, dy = 0;
  if (foes.length) {
    const near = foes.reduce((a, b) => (dist(a, f) < dist(b, f) ? a : b));
    dx = f.x - near.x; dy = f.y - near.y;
  }
  const l = Math.hypot(dx, dy);
  if (l < 0.01) { dx = f.face == null ? 1 : -Math.sin(f.face); dy = f.face == null ? 0 : -Math.cos(f.face); } else { dx /= l; dy /= l; }
  // If the wall is behind us, slide along it instead.
  const R = w.arenaRadius, nx = f.x + dx * distance, ny = f.y + dy * distance;
  if (Math.hypot(nx, ny) > R - 1) {
    const r = Math.hypot(f.x, f.y) || 1, tx = -f.y / r, ty = f.x / r;
    const s = tx * dx + ty * dy >= 0 ? 1 : -1;
    dx = tx * s; dy = ty * s;
  }
  f.x += dx * distance; f.y += dy * distance;
  clampArena(w, f);
}

function summon(w, owner, def, quiet = false) {
  if (owner.petId && !def.stationary) {
    const old = byId(w, owner.petId);
    if (old && old.alive) kill(w, old, null);
  }
  const p = baseEntity(w, { ...def, team: owner.team, ownerId: owner.id, x: owner.x + 1, y: owner.y + 1,
    hp: Math.round(def.hp * levelScale(owner.level)), power: owner.power });
  w.placeBy?.(p, owner);
  p.autoTarget = owner.autoTarget;
  if (!def.stationary && owner.powers?.pet) { p.maxHp = Math.round(p.maxHp * owner.powers.pet.hp); p.hp = p.maxHp; }
  if (!def.stationary) {
    owner.petId = p.id; p.petDef = def;
    // the pet bar (js/ui-pet.js): stance and autocast carry over from the last pet; orders start fresh
    p.stance = PET_STANCES.includes(owner.petStance) ? owner.petStance : 'defensive';
    p.order = 'follow'; p.orderTarget = null; p.stayAt = null; p.recallUntil = 0;
    p.petSkills = def.petSkills || [];
    p.autocast = Object.fromEntries(p.petSkills.map(k => [k.id, owner.petAutocast?.[k.id] ?? k.autocast !== false]));
  }
  if (!quiet) emit(w, 'summon', { src: owner.id, pet: p.id, name: def.name });
  return p;
}

// ------------------------------------------------------------------ the step

function clampArena(w, f) {
  const R = w.arenaRadius, r = Math.hypot(f.x, f.y);
  if (r > R) { f.x *= R / r; f.y *= R / r; }
}

export function moveSpeed(w, f) {
  if (f.stationary || isImmobile(w, f)) return 0;
  let s = f.speed * modsOf(w, f).speed;
  if (hasCC(w, f, 'snare')) s *= 1 - f.cc.snare.slow;
  if (f.stealthed) s *= COMBAT.stealthSpeed;
  if (f.waterPace) s *= f.waterPace;      // wading, swimming (js/swim.js)
  return s;
}

// Songs and chants give health a sliver at a time. What each singer really gave is told once a second ('regen': the meter counts
// it, nothing is drawn).
function regen(w, f, v) {
  const was = f.hp; f.hp = Math.min(f.maxHp, f.hp + v);
  const got = f.hp - was; if (!(got > 0)) return;
  const from = aurasOn(w, f).filter(a => a.mods?.hpRegen > 0), all = from.reduce((n, a) => n + a.mods.hpRegen, 0), sung = f.sung ||= { at: w.t + 1, by: new Map() };
  for (const a of from) sung.by.set(a.src, (sung.by.get(a.src) || 0) + got * a.mods.hpRegen / all);
}
function tellRegen(w, f) {
  if (w.t < f.sung.at) return;
  for (const [src, n] of f.sung.by) if (n >= 1) { emit(w, 'regen', { src, tgt: f.id, amount: Math.floor(n) }); f.sung.by.set(src, n % 1); }
  f.sung.at = w.t + 1;
}

/** Advance the world by dt seconds. */
export function step(w, dt) {
  w.t += dt;
  const t = w.t;
  for (const f of w.entities) {
    if (!f.alive || f.puppet) continue;
    if (t >= f.expiresAt) { kill(w, f, null); continue; }
    // CC expiry.
    for (const k of Object.keys(f.cc)) if (f.cc[k].until <= t) endCC(w, f, k, 'expired');
    // Auras: ticks then expiry.
    for (const a of f.auras.slice()) {
      if (a.dot) {
        while (a.nextTick <= t + 1e-9 && a.nextTick <= a.until + 1e-9 && f.alive) {
          const src = byId(w, a.src) || f;
          a.dealt = (a.dealt || 0) + dealDamage(w, src, f, a.dot.damage, { school: a.dot.school, direct: false, ability: a.key, fixed: !!a.dot.fixed });
          a.nextTick += a.dot.interval;
        }
        if (a.until <= t && f.alive) dotExpired(w, f, a);     // ran out naturally (a cleanse or a death never gets here)
      }
    }
    if (!f.alive) continue;
    f.auras = f.auras.filter(a => a.until > t && !(a.mods.whileHidden && !f.stealthed));
    if (f.sneaked && !f.stealthed) f.sneaked = null;
    if (f.mobFight && !mobFight(w, f)) {      // the last of them is dead, gone or lost: ready to hide again at once
      f.mobFight = false;
      const hide = hideSkill(f);
      if (hide && w.t - (f.pvpAt ?? -999) >= COMBAT.outOfCombat) delete f.cooldowns[hide.id];
    }
    if (f.powers) stepPowers(w, f);
    const m = modsOf(w, f);
    // Regen.
    if (m.hpRegen) regen(w, f, m.hpRegen * f.power * dt);
    if (f.sung) tellRegen(w, f);
    if (f.res.type === 'rage') {
      if (t - f.lastCombatAt > COMBAT.outOfCombat) f.res.cur = Math.max(0, f.res.cur - COMBAT.rageDecay * dt);
    } else f.res.cur = Math.min(f.res.max, f.res.cur + (f.res.regen + m.resRegen) * dt);
    // Casting.
    if (f.casting) {
      if (f.move && (f.move.x || f.move.y)) cancelCast(w, f, 'moved');
      else if (t >= f.casting.endsAt) {
        const c = f.casting; f.casting = null;
        const ab = c.ab;
        f.cooldowns[ab.id] = t + (ab.cooldown || 0);
        let tgt = c.targetId != null ? byId(w, c.targetId) : f;
        if (ab.target === 'pet') tgt = byId(w, f.petId);
        const ok = ab.target === 'deadAlly' ? tgt && !tgt.alive
          : ab.target === 'self' ? true
          : tgt && tgt.alive && (ab.target !== 'enemy' || canSee(f, tgt)) && dist(f, tgt) <= (ab.range || 0) + 3;
        if (ok) resolve(w, f, ab, tgt); else emit(w, 'castFail', { src: f.id, ability: ab.id });
      }
    }
  }
  // Fear: the feared run away from whoever feared them. Skipped when the caller moves its own fighters
  // with collision (fight.js sets w.callerMoves and runs fleeDir itself).
  if (!w.callerMoves) for (const f of w.entities) {
    if (!f.alive) continue;
    const v = fleeDir(w, f);
    if (v) { f.move = v; f.fleeing = true; } else if (f.fleeing) { f.move = null; f.fleeing = false; }
  }
  // Projectile impacts, delayed legendary powers and expired ropes.
  if (w.timers.length) {
    const due = w.timers.filter(x => x.at <= t);
    w.timers = w.timers.filter(x => x.at > t);
    for (const x of due) x.run(w);
  }
  if (w.barriers.length) w.barriers = w.barriers.filter(b => b.until > t);
  // Movement.
  for (const f of w.entities) {
    if (!f.alive || !f.move || f.casting) continue;
    const l = Math.hypot(f.move.x, f.move.y);
    if (l < 1e-6) continue;
    const s = moveSpeed(w, f) * dt;
    const nx = f.x + (f.move.x / l) * s, ny = f.y + (f.move.y / l) * s;
    if (barrierStep(w, f, nx, ny).blocked) continue;
    f.x = nx; f.y = ny;
    clampArena(w, f);
  }
  // Pets: chase the owner's target and swing.
  for (const p of w.entities) {
    if (!p.alive || !p.isPet || p.puppet) continue;
    const owner = byId(w, p.ownerId);
    if (!owner || !owner.alive) { p.move = null; continue; }
    if (!p.stationary) { stepPet(w, p, owner, dt); continue; }
    let tgt = byId(w, owner.autoTarget) || byId(w, p.autoTarget);
    if (tgt && (!tgt.alive || !canSee(p, tgt) || petSpares(w, p, tgt))) tgt = null;
    if (owner.powers?.tag) {      // Tagwell's Price Gun: the turret shoots what its owner tagged
      const tagged = w.entities.find(e => e.alive && isEnemy(p, e) && canSee(p, e) && dist(p, e) <= p.basic.range && e.auras.some(a => a.key === 'tagged' && a.src === owner.id));
      if (tagged && !(tgt && tgt.auras.some(a => a.key === 'tagged' && a.src === owner.id))) tgt = tagged;
    }
    p.autoTarget = tgt ? tgt.id : null;         // the crate turret: shoots its owner's target, never moves
  }
  // Basic attacks.
  for (const f of w.entities) {
    if (!f.alive || f.puppet || !f.basic || f.autoTarget == null || f.stealthed || f.casting) continue;
    if (isHardCC(w, f)) continue;
    if (!f.basic.mobile && !f.isPet && f.move && (f.move.x || f.move.y) && f.basic.range > 4) continue;
    const tgt = byId(w, f.autoTarget);
    if (!tgt || !tgt.alive || !isEnemy(f, tgt) || !canSee(f, tgt)) continue;
    if (dist(f, tgt) > f.basic.range) continue;
    if (t < f.swingAt || w.withhold?.(f, tgt)) continue;      // withhold: it is held by something a blow would break (js/control.js)
    const m = modsOf(w, f);
    f.swingAt = t + f.basic.interval / m.attackSpeed;
    dealDamage(w, f, tgt, f.basic.damage, { school: f.basic.school, direct: true, ability: 'basic' });
  }
}

// ------------------------------------------------------------------ pet control
//
// The pet bar (js/ui-pet.js) drives a controllable pet (owner.petId; the Wrangler's Cart Golem). Timed, stationary
// summons (the Stocker's Crate Turret) are not controllable and keep the old rule: shoot the owner's target.
//   stance  aggressive: also goes for any hostile within PET.aggroR of itself
//           defensive (default): what its owner attacks, and whatever is attacking its owner or itself
//           passive: nothing on its own; only an order (Attack, Sic 'Em) sends it in
//   orders  attack: the given target until it dies (whatever the stance)
//           follow: drops the fight, comes back and picks no new fight for PET.recall s
//           stay:   holds its spot; hits what its stance picks only if it is in reach, chases only an Attack order
// Leash: a pet more than PET.leash m from its owner drops a fight it picked itself and comes back.
export const PET_STANCES = ['aggressive', 'defensive', 'passive'];
export const PET_ORDERS = ['attack', 'follow', 'stay'];
// Following, a pet farther than PET.hurry m runs PET.hurryMult as fast (its owner may be riding), and one that has lost
// its owner altogether (PET.lost m) is put back beside them.
export const PET = { aggroR: 12, helpR: 20, leash: 40, recall: 4, follow: 3, hurry: 7, hurryMult: 1.6, lost: 48 };

/** The owner's live controllable pet, or null. */
export function petOf(w, owner) {
  const p = owner?.petId != null ? byId(w, owner.petId) : null;
  return p && p.alive && !p.stationary ? p : null;
}

/** The owner's pet, packed for a door or a zone line (every place is a world of its own); null without a live one. */
export function packPet(w, owner) {
  const p = petOf(w, owner);
  return p && p.petDef ? { def: p.petDef, name: p.name, hp: p.hp / p.maxHp, stance: p.stance, autocast: { ...p.autocast },
    cooldowns: Object.fromEntries(Object.entries(p.cooldowns).map(([k, at]) => [k, at - w.t]).filter(([, left]) => left > 0)) } : null;
}
/** ... and out again beside its owner in the new world w, at (x, y): as hurt, as tired and in the same stance. It follows. */
export function unpackPet(w, owner, pack, x, y) {
  if (!pack || petOf(w, owner)) return null;
  owner.petStance = pack.stance; owner.petAutocast = { ...pack.autocast };
  const p = summon(w, owner, pack.def, true);
  p.name = pack.name; p.x = x; p.y = y; p.autoTarget = null;
  p.hp = Math.max(1, Math.min(p.maxHp, Math.round(p.maxHp * pack.hp)));
  for (const [k, left] of Object.entries(pack.cooldowns)) p.cooldowns[k] = w.t + left;
  return p;
}

const petCanHit = (p, e) => e && e.alive && isEnemy(p, e) && canSee(p, e) && e.kind !== 'npc' && !e.calm && !e.evading;
const petSpares = (w, p, e) => !!w.spare?.(p, e) || !!w.withhold?.(p, e);      // a companion's pet, and an enemy marked to be left out of the fight (js/orders.js)

/** Give the pet a stance or an order. cmd: a PET_STANCES or PET_ORDERS id. targetId: for attack. */
export function petCommand(w, owner, cmd, targetId = null) {
  const p = petOf(w, owner);
  if (!p) return { ok: false, reason: 'no pet' };
  if (PET_STANCES.includes(cmd)) {
    p.stance = owner.petStance = cmd;
    if (cmd === 'passive' && p.orderTarget == null) p.autoTarget = null;
  } else if (cmd === 'attack') {
    const t = targetId != null ? byId(w, targetId) : null;
    if (!petCanHit(p, t)) return { ok: false, reason: 'bad target' };
    p.orderTarget = p.autoTarget = t.id; p.recallUntil = 0;
  } else if (cmd === 'follow') {
    p.order = 'follow'; p.orderTarget = p.autoTarget = null; p.stayAt = null; p.recallUntil = w.t + PET.recall;
  } else if (cmd === 'stay') {
    p.order = 'stay'; p.stayAt = { x: p.x, y: p.y };
  } else return { ok: false, reason: 'unknown' };
  emit(w, 'petCommand', { src: owner.id, pet: p.id, cmd });
  return { ok: true, pet: p };
}

/** Switch a pet skill's autocast (right-click on the bar). Returns the new state. */
export function petAutocast(w, owner, id, on) {
  const p = petOf(w, owner), k = p?.petSkills.find(x => x.id === id);
  if (!k) return null;
  p.autocast[id] = on ?? !p.autocast[id];
  (owner.petAutocast ||= {})[id] = p.autocast[id];
  return p.autocast[id];
}

/** Use a pet skill now (a click on the bar): on the pet's target, else the owner's. */
export function petSkill(w, owner, id) {
  const p = petOf(w, owner), k = p?.petSkills.find(x => x.id === id);
  if (!k) return { ok: false, reason: 'no pet' };
  if (cooldownLeft(w, p, id) > 0) return { ok: false, reason: 'cooldown' };
  if (isHardCC(w, p)) return { ok: false, reason: 'cc' };
  const t = [byId(w, p.autoTarget), byId(w, owner.autoTarget)].find(e => petCanHit(p, e));
  if (!t) return { ok: false, reason: 'bad target' };
  if (dist(p, t) > k.range) return { ok: false, reason: 'range' };
  resolvePetSkill(w, p, k, t);
  return { ok: true };
}

function resolvePetSkill(w, p, k, t) {
  p.cooldowns[k.id] = w.t + k.cooldown;
  if (k.taunt && t.isMonster) { Threat.taunted(w, t, p, k.taunt); if (t.puppet) away(w, 'taunt', p, t, { secs: k.taunt }); }
  if (k.damage) dealDamage(w, p, t, k.damage, { school: 'physical', direct: true, ability: k.id });
  emit(w, 'petSkill', { src: p.id, tgt: t.id, ability: k.id, name: k.name });
}

/** What the pet goes for this tick, by order then stance. */
export function petPick(w, p, owner) {
  const ord = p.orderTarget != null ? byId(w, p.orderTarget) : null;
  if (petCanHit(p, ord) && !w.withhold?.(p, ord)) return ord;
  p.orderTarget = null;
  if (p.stance === 'passive' || w.t < (p.recallUntil || 0)) return null;
  const ot = owner.autoTarget != null ? byId(w, owner.autoTarget) : null;
  if (petCanHit(p, ot) && !petSpares(w, p, ot)) return ot;                                   // what its owner attacks
  const cur = p.autoTarget != null ? byId(w, p.autoTarget) : null;
  if (petCanHit(p, cur) && dist(cur, owner) < PET.leash && !petSpares(w, p, cur)) return cur;  // a fight it is already in
  let best = null, bd = Infinity;
  for (const e of w.entities) {
    if (!petCanHit(p, e)) continue;
    const d = dist(p, e), onUs = e.autoTarget === owner.id || e.autoTarget === p.id;
    if (onUs ? d > PET.helpR : p.stance !== 'aggressive' || d > PET.aggroR || e.def?.livestock) continue;      // not even an aggressive pet goes for the cows by itself
    const score = d - (onUs ? 100 : 0);                                // whoever is on us first
    if (score < bd && !petSpares(w, p, e)) { bd = score; best = e; }
  }
  return best;
}

function stepPet(w, p, owner, dt) {
  let tgt = petPick(w, p, owner);
  if (tgt && p.orderTarget == null && dist(p, owner) > PET.leash && p.order !== 'stay') { tgt = null; p.recallUntil = w.t + PET.recall; }
  p.autoTarget = tgt ? tgt.id : null;
  if (tgt && !isHardCC(w, p)) for (const k of p.petSkills) {                          // autocast
    if (!p.autocast[k.id] || cooldownLeft(w, p, k.id) > 0 || dist(p, tgt) > k.range) continue;
    if (k.taunt && (!tgt.isMonster || tgt.autoTarget === p.id || tgt.autoTarget == null)) continue;   // taunt only what is on someone else
    resolvePetSkill(w, p, k, tgt); break;
  }
  let goal = null, want = 0;
  if (tgt && (p.order !== 'stay' || p.orderTarget != null)) { goal = tgt; want = p.basic.range - 0.4; }
  else if (!tgt && p.order === 'stay' && p.stayAt) { goal = p.stayAt; want = 0.3; }
  else if (!tgt) { goal = owner; want = PET.follow; }
  p.move = null;
  if (!goal) return;
  const d = dist(p, goal);
  if (goal === owner && d > PET.lost) { lose(w, p); [p.x, p.y] = w.besideOwner?.(owner) || [owner.x, owner.y]; p.nav = null; return; }
  if (d > want && !isImmobile(w, p) && !hasCC(w, p, 'fear')) {
    const s = Math.min(moveSpeed(w, p) * (goal === owner && d > PET.hurry ? PET.hurryMult : 1) * dt, d - want);
    if (w.walkPet && p.kind) w.walkPet(p, goal.x, goal.y, s, want);     // the game's way: round walls and shelves (js/steer.js)
    else { p.x += ((goal.x - p.x) / d) * s; p.y += ((goal.y - p.y) / d) * s; }
  }
}

/** Snapshot of a fighter for UIs and network sync. */
export function view(w, f) {
  return {
    id: f.id, name: f.name, classId: f.classId, team: f.team, x: +f.x.toFixed(2), y: +f.y.toFixed(2),
    hp: Math.round(f.hp), maxHp: f.maxHp, res: Math.round(f.res.cur), resMax: f.res.max, resType: f.res.type,
    alive: f.alive, stealthed: f.stealthed,
    casting: f.casting ? { ability: f.casting.ab.id, left: +(f.casting.endsAt - w.t).toFixed(2) } : null,
    cc: Object.fromEntries(Object.entries(f.cc).map(([k, c]) => [k, +(c.until - w.t).toFixed(2)])),
    auras: f.auras.map(a => a.key),
  };
}

// ------------------------------------------------------------------ legendary powers
//
// What the thirteen legendaries of js/story.js do in a fight, as data. fight.js gives a fighter the powers of
// what it has equipped (equipPowers); everything below reads the numbers from here. The rules of docs/STORY.md
// "Keeping legendaries fair" are built in: every power has a value against players (the ...Pvp fields) that is
// weaker or slower and never stronger, any crowd control goes through applyCC (diminishing returns and the
// immunity window), and a fighter carries one class legendary and one cross-class trinket at most.
// Against a monster the PvE number is used; against a player, or for a power with no target while an enemy
// player is about (w.pvp, a duel), the PvP one.
export const LEGENDARY_POWERS = {
  leg_velvet_rope: { class: 'bouncer', ability: { id: 'guest_list', name: 'Guest List', unlock: 1, type: 'utility', target: 'self', range: 0, cooldown: 60, cooldownPvp: 90, cost: 0, gcd: false, spell: false,
    rope: { width: 8, duration: 6, taunt: 4, ahead: 2.5, snare: { kind: 'snare', duration: 2, slow: 0.4 } },
    description: 'Plant the velvet rope across the way for 6 s. Monsters cannot cross it and the first to touch it is taunted; players who cross are snared.' } },
  leg_final_cut: { class: 'butcher', markdown: { every: 5, everyPvp: 6, bonus: 0.30, armorCut: 0.15, armorCutPvp: 0.08, duration: 6 } },
  leg_override_key: { class: 'shift_lead', auraRadius: 1.10, ability: { id: 'override', name: 'Override', unlock: 1, type: 'utility', target: 'ally', range: 30, cooldown: 120, cooldownPvp: 180, cost: 0, gcd: false, spell: false,
    resetCooldown: true, description: 'Reset an ally\'s longest cooldown (not another Override; against players, not a crowd-control skill or an immunity).' } },
  leg_five_finger_discount: { class: 'shoplifter', lift: { pvpShare: 0.5, pvpMax: 10 } },
  leg_tagwell_price_gun: { class: 'stocker', tag: { duration: 10, turret: 0.15, turretPvp: 0.08, doubleHit: { ability: 'pallet_drop', share: 0.5 } } },
  leg_first_morning_chime: { class: 'greeter', welcomeBack: { window: 8, cooldown: 600, cooldownPvp: 900, pvpCcLock: 10, range: 40 } },
  leg_lost_and_found: { class: 'mender', returns: { share: 0.15, sharePvp: 0.08, cap: 0.20, every: 6, range: 40 } },
  leg_corralbreaker: { class: 'wrangler', pet: { hp: 1.15, back: 0.40, backPvp: 0.25, delay: 3, cooldownPvp: 180 } },
  leg_best_before: { class: 'hexer', expired: { share: 0.30, sharePvp: 0.15, radius: 3 } },
  leg_ledger_abridged: { class: 'auditor', discrepancy: { lock: 1, lockPvp: 0.5, mezBreak: 0.10 } },
  // for everyone. The trinket's power is the game's (two points in the open world: game.js); the register and
  // the bag are not combat items.
  leg_pocket_rocks: { class: null, trinket: true, rocks: { channel: 5, cooldown: 1800, regenPct: 0.02, radius: 6, pvpDamageLock: 10, bossRange: 40 } },
  leg_register_first_sale: { class: null, shop: true },
  leg_bag_holding_on: { class: null, bag: true },
};
const POWER_KEYS = ['markdown', 'auraRadius', 'lift', 'tag', 'welcomeBack', 'returns', 'pet', 'expired', 'discrepancy', 'rocks'];

/** Is f fighting players right now? (A duel or PvP world, or a living enemy player in the world.) */
export function pvpNow(w, f) {
  return !!w.pvp || w.entities.some(e => e.alive && !e.isMonster && !e.isPet && e.team !== f.team);
}

/**
 * Give f the powers of the legendaries it wears (ids of LEGENDARY_POWERS). One class legendary (its own class's)
 * and one cross-class trinket count; the rest are ignored. Replaces whatever powers it had; returns the ids in use.
 */
export function equipPowers(f, ids = []) {
  const used = [];
  let cls = null, trinket = null;
  for (const id of ids) {
    const p = LEGENDARY_POWERS[id];
    if (!p) continue;
    if (p.class && p.class === f.classId && !cls) cls = id;
    else if (p.trinket && !trinket) trinket = id;
  }
  f.abilities = f.abilities.filter(a => !a.legendary);
  f.powers = null;
  for (const id of [cls, trinket]) {
    if (!id) continue;
    const p = LEGENDARY_POWERS[id];
    f.powers = f.powers || {};
    for (const k of POWER_KEYS) if (p[k] != null) f.powers[k] = p[k];
    if (p.ability) f.abilities = [...f.abilities, { ...p.ability, legendary: id }];
    used.push(id);
  }
  if (!used.length) f.ps = {};
  return used;
}

// Markdown (every Nth hit), Tagged (the turret on a tagged target), Discrepancy (the hit that breaks the mez).
function powerHitBonus(w, src, tgt, opts) {
  let k = 1;
  const md = src.powers?.markdown;
  if (md && opts.direct) {
    src.ps.hits = (src.ps.hits || 0) + 1;
    if (src.ps.hits >= (tgt.isMonster ? md.every : md.everyPvp)) { src.ps.hits = 0; src.ps.markdown = true; k *= 1 + md.bonus; }
  }
  if (src.isPet && src.stationary) {
    const owner = byId(w, src.ownerId), tg = owner?.powers?.tag;
    if (tg && tgt.auras.some(a => a.key === 'tagged' && a.src === owner.id)) k *= 1 + (tgt.isMonster ? tg.turret : tg.turretPvp);
  }
  if (hasCC(w, tgt, 'mez')) {
    const by = byId(w, tgt.cc.mez.src), dz = by?.powers?.discrepancy;
    if (dz) { k *= 1 + dz.mezBreak; emit(w, 'proc', { src: by.id, tgt: tgt.id, power: 'discrepancy' }); }
  }
  return k;
}
// After a blow lands: Markdown's armor cut, the price gun's tag, a poisoned weapon.
function afterDirectHit(w, src, tgt) {
  if (!tgt.alive) { if (src.ps) src.ps.markdown = false; return; }
  const md = src.powers?.markdown;
  if (md && src.ps.markdown) {
    src.ps.markdown = false;
    addAura(w, tgt, src, { key: 'markdown', duration: md.duration, mods: { armorMult: 1 - (tgt.isMonster ? md.armorCut : md.armorCutPvp) } }, { harmful: true, name: 'Markdown', text: 'Armor cut by The Final Cut.' });
    emit(w, 'proc', { src: src.id, tgt: tgt.id, power: 'markdown' });
  }
  const tg = src.powers?.tag;
  if (tg && !src.isPet) addAura(w, tgt, src, { key: 'tagged', duration: tg.duration, mods: {} }, { harmful: true, name: 'Tagged', text: 'Priced by Tagwell\'s gun: its owner\'s crate turret aims here and hits harder.' });
  for (const a of src.auras) {
    if (!a.onHit || a.until <= w.t) continue;      // a poison on the blade (a consumable): the blow leaves a DoT
    const d = a.onHit.dot;
    addAura(w, tgt, src, { key: a.onHit.key, duration: d.duration }, { dot: { damage: d.damage, interval: d.interval, school: d.school || 'physical', fixed: true }, nextTick: w.t + d.interval, harmful: true, name: a.onHit.name });
  }
}
// Welcome Back: tgt is about to die. True when a Greeter's chime leaves it at 1 health instead.
function welcomeBack(w, tgt) {
  if (tgt.isMonster || tgt.isPet) return false;
  for (const g of w.entities) {
    const wb = g.powers?.welcomeBack;
    if (!wb || !g.alive || g.team !== tgt.team || !(g.ps.wbUntil > w.t) || dist(g, tgt) > wb.range) continue;
    const pvp = pvpNow(w, g);
    if (pvp && tgt.lastPlayerCCAt != null && w.t - tgt.lastPlayerCCAt < wb.pvpCcLock) continue;
    g.ps.wbUntil = 0; g.ps.wbReadyAt = w.t + (pvp ? wb.cooldownPvp : wb.cooldown);
    if (g.puppet) away(w, 'chime', tgt, g);
    emit(w, 'proc', { src: g.id, tgt: tgt.id, power: 'welcome_back' });
    return true;
  }
  return false;
}
/** Seconds until a Greeter's Welcome Back can open again (0 = ready). */
export const welcomeBackLeft = (w, f) => Math.max(0, (f.ps?.wbReadyAt || 0) - w.t);
// Corralbreaker: the pet comes back once a fight (against players: once per cooldown).
function petReturn(w, pet) {
  const owner = byId(w, pet.ownerId), pp = owner?.powers?.pet;
  if (!pp || !owner.alive) return;
  const pvp = pvpNow(w, owner);
  if (pvp ? (owner.ps.petBackAt || 0) > w.t : owner.ps.petBackUsed) return;
  if (pvp) owner.ps.petBackAt = w.t + pp.cooldownPvp; else owner.ps.petBackUsed = true;
  w.timers.push({ at: w.t + pp.delay, run: w2 => {
    const cur = owner.petId != null ? byId(w2, owner.petId) : null;
    if (!owner.alive || (cur && cur.alive && cur !== pet)) return;
    if (!w2.entities.includes(pet)) w2.entities.push(pet);
    pet.alive = true; pet.diedAt = null; pet.hp = Math.max(1, Math.round(pet.maxHp * (pvp ? pp.backPvp : pp.back)));
    pet.x = owner.x + 1; pet.y = owner.y + 1; w2.placeBy?.(pet, owner); pet.cc = {}; pet.auras = [];
    owner.petId = pet.id;
    emit(w2, 'resurrect', { src: owner.id, tgt: pet.id });
    emit(w2, 'proc', { src: owner.id, tgt: pet.id, power: 'pet_return' });
  } });
}
// Best Before: a damage-over-time effect that ran its course bursts for a share of what it dealt.
function dotExpired(w, f, a) {
  const src = byId(w, a.src), ex = src?.powers?.expired;
  if (!ex || !(a.dealt > 0)) return;
  const amount = a.dealt * (f.isMonster ? ex.share : ex.sharePvp);
  const x = f.x, y = f.y;
  emit(w, 'proc', { src: src.id, tgt: f.id, power: 'expired' });
  dealDamage(w, src, f, amount, { school: a.dot.school, direct: false, ability: 'expired', fixed: true });
  if (!f.isMonster) return;                      // against players: the one target only
  for (const o of w.entities) if (o !== f && o.alive && isEnemy(src, o) && o.isMonster && Math.hypot(o.x - x, o.y - y) <= ex.radius) dealDamage(w, src, o, amount, { school: a.dot.school, direct: false, ability: 'expired', fixed: true });
}
// The powers that run on a clock: the Lost and Found's release, the once-a-fight flags.
function stepPowers(w, f) {
  const rt = f.powers.returns;
  if (rt) {
    if (f.ps.releaseAt == null) f.ps.releaseAt = w.t + rt.every;
    if (w.t >= f.ps.releaseAt) {
      f.ps.releaseAt = w.t + rt.every;
      if (f.ps.stored >= 1) {
        const low = w.entities.filter(e => e.alive && e.team === f.team && e.hp < e.maxHp && dist(e, f) <= rt.range).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (low) {
          const real = Math.min(f.ps.stored, low.maxHp - low.hp);
          if (low.puppet) away(w, 'heal', f, low, { v: real, ability: 'returns' }); else low.hp += real;
          f.ps.stored -= real; f.stats.healDone += real;
          emit(w, 'heal', { src: f.id, tgt: low.id, ability: 'returns', amount: Math.round(real) });
          emit(w, 'proc', { src: f.id, tgt: low.id, power: 'returns' });
        }
      }
    }
  }
  if (f.powers.pet && f.ps.petBackUsed && w.t - f.lastCombatAt > COMBAT.outOfCombat) f.ps.petBackUsed = false;
}
// Five-Finger Discount: the opener takes one beneficial effect off the target for what is left of it.
function liftBuff(w, f, t) {
  const lf = f.powers.lift, pvp = !t.isMonster;
  const a = t.auras.find(x => !x.harmful && !x.dot && !x.radius && isFinite(x.until) && x.until > w.t && x.key !== 'evade'
    && !(pvp && (x.mods?.ccImmune || x.mods?.damageTaken === 0)));
  if (!a) return null;
  t.auras = t.auras.filter(x => x !== a);
  if (t.puppet) away(w, 'lift', f, t, { key: a.key });
  const left = a.until - w.t;
  const mine = { ...a, src: f.id, until: w.t + (pvp ? Math.min(lf.pvpMax, left * lf.pvpShare) : left), stolen: true };
  f.auras = f.auras.filter(x => !(x.key === a.key && x.src === f.id));
  f.auras.push(mine);
  emit(w, 'proc', { src: f.id, tgt: t.id, power: 'lift', aura: a.key });
  return mine;
}
// Override: the ally's longest running cooldown is ready again.
export function overrideCooldown(w, f, tgt) {
  const pvp = pvpNow(w, f);
  const isCC = a => !!(a.cc || a.trail || a.petCommand?.cc || a.ccImmune || a.cleanse || a.buff?.mods?.ccImmune);
  let best = null, left = 0;
  for (const a of tgt.abilities) {
    if (a.resetCooldown || (pvp && isCC(a))) continue;
    const l = cooldownLeft(w, tgt, a.id);
    if (l > left) { left = l; best = a; }
  }
  if (best) { tgt.cooldowns[best.id] = w.t; emit(w, 'proc', { src: f.id, tgt: tgt.id, power: 'override', ability: best.id }); }
  return best;
}
// The Velvet Rope: a line across the way, in front of the bouncer, square to whoever it is facing down.
function plantRope(w, f, rope) {
  const foe = byId(w, f.autoTarget) || w.entities.filter(e => e.alive && isEnemy(f, e) && !grazing(e)).sort((a, b) => dist(a, f) - dist(b, f))[0];
  let dx = foe ? foe.x - f.x : 1, dy = foe ? foe.y - f.y : 0;
  const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  const ahead = Math.min(rope.ahead, foe ? l / 2 : rope.ahead);
  const cx = f.x + dx * ahead, cy = f.y + dy * ahead, h = rope.width / 2;
  const b = { id: w.nextId++, src: f.id, team: f.team, x1: cx - dy * h, y1: cy + dx * h, x2: cx + dy * h, y2: cy - dx * h, until: w.t + rope.duration, taunt: rope.taunt, snare: rope.snare, taunted: false, snared: {} };
  w.barriers.push(b);
  emit(w, 'barrier', { src: f.id, id: b.id, x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2, dur: rope.duration });
  return b;
}
const side = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
/**
 * e wants to step to (nx, ny). A rope of the other side in the way: a monster is stopped (and the first to touch
 * it is taunted by the bouncer), a player crosses and is snared. Returns { blocked }. The game's own mover calls
 * this too (fight.js), since it moves fighters with collision.
 */
export function barrierStep(w, e, nx, ny) {
  if (!w.barriers || !w.barriers.length) return { blocked: false };
  for (const b of w.barriers) {
    if (b.team === e.team || b.until <= w.t) continue;
    const s1 = side(b.x1, b.y1, b.x2, b.y2, e.x, e.y), s2 = side(b.x1, b.y1, b.x2, b.y2, nx, ny);
    if ((s1 > 0) === (s2 > 0) || s1 === 0) continue;
    const t1 = side(e.x, e.y, nx, ny, b.x1, b.y1), t2 = side(e.x, e.y, nx, ny, b.x2, b.y2);
    if ((t1 > 0) === (t2 > 0)) continue;
    const owner = byId(w, b.src);
    if (e.isMonster) {
      if (!b.taunted && owner && owner.alive) {
        b.taunted = true; Threat.taunted(w, e, owner, b.taunt);
        emit(w, 'proc', { src: owner.id, tgt: e.id, power: 'guest_list' });
      }
      return { blocked: true, barrier: b };
    }
    if (!b.snared[e.id] && owner) { b.snared[e.id] = true; applyCC(w, owner, e, b.snare); }
  }
  return { blocked: false };
}
