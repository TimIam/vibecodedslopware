// /follow: the hero runs behind another player at their own ordinary pace.
//
// Like auto-run (js/autorun.js) it only sets G.moveTo, so the paths, the speed, the collision and the position reports are
// the ones of any other walk. It never presses a door. It does walk over a border after somebody who did
// (js/crossing.js): when they are last seen on their way out by a road, and then in the zone it leads to.
//
//   attachFollow(G, { others, zoneOf, before })  ->  { on, name, id, start(who), stop(msg) }
//     others()    the players this client may see right now: { id, name, x, z }. Whoever is not in it cannot be followed:
//                 a hidden player, one indoors and one in another zone all end it, and none of them is told apart
//     zoneOf(id)  the zone they say they are in (as /who shows), or null
//     before()    something else is steering (auto-run): let go
//   who: { id, name }
// No DOM, no three.
import { hasCC, isHardCC } from './combat.js';

// gap: how far behind it stops; run, near: the same behind a runner (go again, ease off); again: a standing one has moved off
export const FOLLOW = { start: 40, lose: 55, gap: 2.2, run: 3, near: 2.6, close: 1.6, again: 3.4, lead: 0.3, still: 0.45, think: 0.1, stall: 5, tries: 3, gone: 1.5, road: 30 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function attachFollow(G, { others, zoneOf = () => null, before = () => {} }) {
  const A = { on: false, id: null, name: null, start, stop };
  let mine = null, world, place, hero, taken, fightAt, last, vel, movedAt, seenAt, think, tries, here, waiting;
  const find = id => others().find(o => o.id === id) || null;
  const where = () => (G.mode === 'field' ? G.zoneId : G.mode);
  const refuse = msg => { G.say(msg, 'warn'); return false; };

  function start(who) {
    const h = G.hero;
    if (!h?.alive || !who) return false;
    const o = find(who.id);
    if (!o || dist(h, o) > FOLLOW.start) return refuse(`${who.name} is not close enough to follow.`);
    if (G.inCombat()) return refuse('You cannot follow anybody in the middle of a fight.');
    if (isHardCC(G.world, h)) return refuse('You cannot do that right now.');
    if (A.on && A.id === o.id) { G.say(`You are already following ${o.name}.`); return true; }
    stop(); before(); G.stopFishing?.('moved'); G.stopEating?.('moved');
    G.stopAttack();
    G.pending = null; G.moveTo = null;
    Object.assign(A, { on: true, id: o.id, name: o.name });
    world = G.world; place = where(); hero = h; taken = h.stats.dmgTaken; fightAt = h.lastCombatAt;
    last = { x: o.x, z: o.z }; vel = { x: 0, z: 0 }; movedAt = -9; seenAt = G.time; think = tries = 0; waiting = false; mine = null; mark();
    G.say(`You are following ${o.name}. Move or press Esc to stop.`);
    look(0);
    return true;
  }
  const mark = () => { here = { x: G.hero.x, z: G.hero.z, t: G.time }; };
  function drop() { if (mine && G.moveTo === mine) G.moveTo = null; mine = null; }
  // true when somebody was being followed. msg: why it ended; null says nothing
  function stop(msg = null, kind = 'info') {
    if (!A.on) return false;
    drop(); Object.assign(A, { on: false, id: null, name: null });
    if (msg) G.say(msg, kind);
    return true;
  }
  const off = why => stop(`You stopped following ${A.name}${why ? ': ' + why : ''}.`, why ? 'warn' : 'info');

  function look(dt) {
    const h = G.hero;
    if (hero !== h) { hero = h; taken = h.stats.dmgTaken; fightAt = h.lastCombatAt; }      // a new level, a meal worn off: rebuilt on the spot
    if (h.stats.dmgTaken > taken) return off('you are under attack');
    if (G.pvp?.active || h.lastCombatAt > fightAt || G.fightTarget()) return off('you are in a fight');
    if (G.moveTo && G.moveTo !== mine) return off();                                          // a click on the ground, a drop, a door
    if (isHardCC(G.world, h)) return off('you cannot move');
    const o = find(A.id);
    if (!o) {
      const z = zoneOf(A.id);
      if (z && z !== place) return after(z) || off('they went somewhere else');
      if (G.time - seenAt > FOLLOW.gone) return off('you lost sight of them');                // one missed report is not a goodbye
      return;
    }
    seenAt = G.time;
    // Their position comes a few times a second. Between two of them they are taken to run on, or the hero would run in hops.
    const step = Math.hypot(o.x - last.x, o.z - last.z);
    if (step > 0.02) { const t = Math.max(0.05, Math.min(0.6, G.time - movedAt)), k = Math.min(1, 9 / (step / t)) / t; vel = { x: (o.x - last.x) * k, z: (o.z - last.z) * k }; last = { x: o.x, z: o.z }; movedAt = G.time; }
    const since = G.time - movedAt, moving = since < FOLLOW.still, on = moving ? Math.min(since, FOLLOW.lead) : 0;
    const to = { x: o.x + vel.x * on, z: o.z + vel.z * on }, d = dist(h, to);
    if (d > FOLLOW.lose) return off('they are too far away');
    // busy with something of your own (a heal, a plant): stay and catch up after
    if (h.casting || G.channel || G.fishing || G.eating) { drop(); mark(); return; }
    const over = mine && !G.moveTo;
    if (over) {                                                                               // it arrived, or there is no way
      if (d > FOLLOW.again + 1 && (mine.path?.length === 0 || mine.stuck > 0.5) && ++tries >= FOLLOW.tries) return off('there is no way to them');
      mine = null; think = tries ? 0.6 : 0;
    }
    if (dist(h, o) <= FOLLOW.close) drop();                                                   // they pulled up short: do not run into them
    if (!mine && (dist(h, o) <= FOLLOW.close || d <= (moving ? FOLLOW.run : FOLLOW.again))) { mark(); tries = 0; h.face = Math.atan2(o.x - h.x, o.z - h.z); return; }
    if ((think -= dt) > 0) return;
    think = FOLLOW.think;
    if (hasCC(G.world, h, 'root')) mark();
    if (dist(h, here) > 1.5) { mark(); tries = 0; }
    if (G.time - here.t > FOLLOW.stall) return off('the way is blocked');
    const range = moving ? FOLLOW.near : FOLLOW.gap;
    if (mine) { if (dist(mine, to) > 4) mine.repath = 0; mine.x = to.x; mine.z = to.z; mine.range = range; }
    else mine = G.moveTo = { x: to.x, z: to.z, range, auto: true };
  }

  // they are in the next zone: by the road they took, if it was near enough
  function after(z) {
    const r = G.crossing?.near?.road; if (!r || r.to !== z || dist(last, r) > FOLLOW.road) return false;
    if (!mine || G.moveTo !== mine) { if (mine && ++tries >= FOLLOW.tries) return false; mine = G.moveTo = { auto: true }; }
    mine.x = r.x + r.out[0] * 2; mine.z = r.z + r.out[1] * 2; mine.range = 0.3; seenAt = G.time;
    return true;
  }
  function over() { world = G.world; place = where(); hero = G.hero; taken = hero.stats.dmgTaken; fightAt = hero.lastCombatAt; mine = G.moveTo; last = { x: hero.x, z: hero.z }; vel = { x: 0, z: 0 }; movedAt = -9; seenAt = G.time + 2.5; think = tries = 0; mark(); }

  const base = { step: G.step, cast: G.cast, attack: G.attack, interact: G.interact };
  G.step = dt => {
    if (A.on && (G.input.dx || G.input.dz)) off();
    base.step(dt);
    if (!A.on) return;
    if (!G.hero?.alive || G.deathReport) off('you died');
    else if (G.mode === 'title') stop();
    else if (G.world !== world && zoneOf(A.id) === where() && G.crossed?.(world)) over();
    else if (G.world !== world) off('you went somewhere else');
    else look(dt);
  };
  // a cast needs you to stand: the step after it sees whether it was a heal (wait) or a blow (stop)
  G.cast = (...a) => { if (A.on) drop(); return base.cast(...a); };
  G.attack = (...a) => { if (A.on) off('you are in a fight'); return base.attack(...a); };
  G.interact = (...a) => { if (A.on) off(); return base.interact(...a); };
  return A;
}
