// Crowd control and who may hit what. Tim: "anytime you CC, you should not engage into combat". One place for the rule
// that an enemy held by something a blow would break is left alone, and for what the hero's own attack does about it.
//   - What breaks is CC_RULES.breaksOnDamage in classes.js: mez and sleep at once, a root or fear after a share of the health.
//     A stun, a snare and a silence last whatever you hit it with, so those keep nobody off.
//   - onlyHolds(skill): a skill that is there to control, so casting it starts no attack. Anything that puts on a hold that
//     breaks, and any other control that is not itself a blow (type 'attack': Shield Bash, Hamstring Hook, Express Jab ...).
//   - G.control.mayHit(enemy): may somebody of your group, or a pet, hit it? No while such a hold is on it, or on its way
//     from you. Yes once you hit it yourself, or order it: a deliberate act counts for the holds that were on it then.
// The swings go through w.withhold (js/combat.js), the companions' choice of target and skills through guide().
import * as C from './combat.js';
import { STATUS_SPEED, flightTime } from './projectiles.js';

const BREAKS = C.CC_RULES.breaksOnDamage;
export const breaks = kind => !!BREAKS[kind];
export const onlyHolds = ab => !!ab?.cc && (breaks(ab.cc.kind) || ab.type !== 'attack');
/** The holds on it that damage would break: [[kind, cc]]. */
export const heldBy = (w, t) => Object.entries(t?.cc || {}).filter(([k, c]) => c.until > w.t && (BREAKS[k] || c.sleep));
/** Would this skill put a hold on t that breaks: is it that kind, and does it take? */
export function willHold(w, t, ab) {
  const k = ab?.cc?.kind; if (!breaks(k) || !t?.alive) return false;
  const steps = C.CC_RULES.drSteps;
  return (t.ccResist?.[k] ?? 1) > 0 && !C.modsOf(w, t).ccImmune && steps[Math.min(C.drLevel(w, t, k), steps.length - 1)] > 0;
}
const REACH = 16, SPLASH = 0.8;      // how far off your group picks its own fights; how much wider than its circle an area skill is taken to be

export function attachControl(G, { pick = () => null } = {}) {
  let told = new WeakMap(), soon = new WeakMap();      // told: the holds that were on it when you said to hit it. soon: until when one of yours is on its way
  let trail = null, run = null, paused = false;         // the attack that is followed, the walk that does it, and whether a cast stopped that walk
  const same = (t, a, [k, c]) => a.k === k && (a.c === c || (t.puppet && a.src === c.src && Math.abs(a.until - c.until) < 1));      // (a puppet's are written anew with every message)
  const fresh = t => { const l = heldBy(G.world, t), was = told.get(t); return was ? l.filter(h => !was.some(a => same(t, a, h))) : l; };
  const S = {};
  /** You mean it: whatever holds it now is no reason to spare it. */
  S.allow = t => { if (!t) return; soon.delete(t); told.set(t, heldBy(G.world, t).map(([k, c]) => ({ k, c, src: c.src, until: c.until }))); };
  /** Is it held by you, by something put on it since you last said to hit it? */
  S.mine = t => fresh(t).some(([, c]) => c.src === G.hero.id);
  S.mayHit = t => {
    if (!t || !G.hero) return true;
    const l = fresh(t), mine = l.some(([, c]) => c.src === G.hero.id), coming = (soon.get(t) || 0) > G.world.t;
    return !(l.length || coming) || (!mine && G.fightTarget() === t);      // somebody else's hold on what you go on hitting is lost anyway
  };
  const ours = f => f.kind === 'ally' || (f.isPet && (f.ownerId === G.hero?.id || G.world.byId(f.ownerId)?.kind === 'ally'));
  const withhold = (f, t) => (f === G.hero ? S.mine(t) : ours(f) && !S.mayHit(t));

  /** The hero used ab on t. over: it was only under the pointer, so nothing about the attack changes. fought: he was attacking it. */
  S.used = (ab, t, { over = false, fought = false } = {}) => {
    const w = G.world, h = G.hero;
    const holds = willHold(w, t, ab);
    if (holds) soon.set(t, w.t + (ab.cast || 0) + (STATUS_SPEED[ab.id] ? flightTime(C.dist(h, t), STATUS_SPEED[ab.id]) : 0) + 0.2);
    if (over) return;
    if (onlyHolds(ab)) { if (!fought) G.looking = t; else if (holds && !ab.cast) G.stopAttack(); }      // with a cast time: when it lands (endFight in js/game.js)
    else if (ab.quiet && !fought) G.looking = t;      // nothing has started: pets and party stay out of it
    else { S.allow(t); h.autoTarget = t.id; if (t === G.looking) G.looking = null; }      // a skill starts the fight
  };

  // ---------------------------------------------------------------- your companions
  const foe = (o, h) => o.alive && o.kind === 'monster' && o.team !== h.team && o.autoTarget != null && !o.evading && !(o.def?.livestock && o.bolt);
  /** The nearest enemy in the fight round you that may be hit. */
  S.nearest = () => {
    const h = G.hero; let best = null, bd = REACH;
    for (const o of G.world.ents) { if (!foe(o, h)) continue; const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < bd && S.mayHit(o) && !G.orders?.spared(o)) { bd = d; best = o; } }
    return best;
  };
  // A skill they had better not use: a hold on what the group is about to hit (the wheel's Crowd control asks for one by
  // itself), a taunt on somebody who is held, or a circle with somebody in it who is held.
  function careless(e, ab, t) {
    if (breaks(ab.cc?.kind) && ab.target !== 'ally') return true;
    if (ab.taunt && t && !S.mayHit(t)) return true;      // held, it is after nobody: a tank has the others to see to
    if (!ab.radius || ab.heal || (ab.damage == null && !ab.cc && ab.target !== 'enemy')) return false;
    const c = ab.target === 'self' ? e : t; if (!c) return false;
    for (const o of G.world.ents) if (o.alive && o.team !== e.team && C.dist(o, c) < ab.radius + SPLASH && !S.mayHit(o)) return true;
    return false;
  }
  /** What a companion was going to do (js/orders.js guide, or null: it has done its step), with the held ones left alone. */
  S.guide = (e, o) => {
    const c = e.casting, at = c && G.world.byId(c.targetId);      // begun before the hold landed: not finished on it
    if (at && at.team !== e.team && !breaks(c.ab.cc?.kind) && (!S.mayHit(at) || careless(e, c.ab, at))) C.cancelCast(G.world, e, 'held');
    if (!o) return o;
    const t = o.target && !S.mayHit(o.target) ? (G.orders?.rally ? null : S.nearest()) : o.target;
    return { ...o, target: t, skip: (ab, at) => !!o.skip?.(ab, at) || careless(e, ab, at) };
  };

  // ---------------------------------------------------------------- the attack button, and running after them
  /** What you are attacking right now, or null: the button shows this and nothing else. */
  S.attacking = () => { const h = G.hero; return h?.alive && !G.char?.ghost && !G.pvp?.active && !(G.mode === 'dungeon' && G.dq?.heavy()) && !S.mine(G.fightTarget()) ? G.fightTarget() : null; };
  S.toggle = () => {
    if (G.pvp?.active || !G.hero?.alive || G.char?.ghost) return null;
    if (S.attacking()) { G.stopAttack(); return null; }
    const t = G.target?.alive && G.target.team !== G.hero.team ? G.target : pick();
    if (!t) { G.refuse?.('There is no enemy near you.'); return null; }
    G.attack(t); return S.attacking();
  };
  S.follow = t => { trail = t; run = G.moveTo; paused = false; };
  /** The attack is over: nobody runs after anything. */
  S.halt = () => { trail = run = null; };
  /** Once a step, before the hero walks. */
  S.step = () => {
    const h = G.hero, w = G.world; if (!w || !h) return;
    w.withhold = withhold;
    const t = G.fightTarget(); if (t && (!h.alive || G.riding?.() || G.rideState?.())) { G.stopAttack(); return; }
    if (!t) { S.halt(); return; }
    // Melee stays on what it attacks. Your own steps, or a click on the ground, end the running until you are in reach again.
    if (G.input.dx || G.input.dz || (G.moveTo && G.moveTo.follow !== t) || G.pending) { S.halt(); return; }
    const reach = h.basic?.range || 2.8;
    if (h.casting || C.fleeDir(w, h)) { if (G.moveTo?.follow === t) { G.moveTo = null; paused = true; } return; }      // stand still for a cast, then go on
    if (C.dist(h, t) <= reach) { if (!G.moveTo) { trail = reach < 5 ? t : null; run = null; } paused = false; return; }
    if (trail !== t || G.moveTo) return;
    if (run && !paused) { trail = run = null; return; }      // it gave up on the way: there is none
    paused = false; run = G.moveTo = { x: t.x, z: t.z, follow: t, range: Math.max(1.2, reach - 0.4) };
  };
  G.control = S;
  return S;
}
