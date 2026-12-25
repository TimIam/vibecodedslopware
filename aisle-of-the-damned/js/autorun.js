// Auto-run: a click on the quest arrow's card (js/main.js questArrow) runs the hero toward what the arrow points at,
// until it is in sight.
//
// It is click-to-move with a moving goal: it only sets G.moveTo, so the paths (js/nav.js round water, walls and
// buildings and over bridges, js/dungeon.js underground), the speed, the trolley and the online position reports are the
// ones of any other walk. On top of that it watches the goal and the hero:
//   - a monster, a plant or a dungeon job: stops when it can be seen (RUN.sight metres, RUN.cave underground, with a clear
//     line to it and, from above, inside the picture). Closer than RUN.near, a clear line is enough
//   - somebody to talk to, a door: stops within RUN.reach, where the interact key works
//   - a road out: takes it, as a click on it would, and runs on in the next zone toward the same quest
//   - keys, a click on the world, a skill, an attack, the interact key, a stun, a wound, death, another door, a second
//     click on the card or Escape end it; so does a goal that went away or cannot be reached
//
//   attachAutoRun(G, { target, inPicture, face })  ->  { on, goal, quest, start(), stop(msg), toggle() }
//     target(from, quest)  what the arrow points at for a hero standing at from, staying with that quest if it can: a
//                          js/questnav.js target, null for nothing, undefined while the new place is not known yet
//     inPicture(x, z)      would the spot be in the picture with the camera over the hero
//     face(x, z)           the run is over: look that way
// No DOM, no three.
import { hasCC, isHardCC } from './combat.js';
import { pickQuestTarget } from './questnav.js';

export const RUN = { sight: 18, cave: 11, near: 7, reach: 2.2, road: 1.6, room: 1.5, slack: 5, think: 0.25, wait: 5, stall: 6, tries: 3 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** The arrow's pick seen from a spot, staying with one quest where that one still has something to point at. */
export function pickFor(ctx, from, quest) {
  if (!ctx) return null;
  const c = { ...ctx, x: from.x, z: from.z };
  if (quest && !c.pin) { const t = pickQuestTarget({ ...c, pin: { id: quest } }); if (t && t.kind !== 'hint') return t; }
  return pickQuestTarget(c);
}
/** How a goal is reached: 'road' (take it), 'touch' (stand by it) or 'sight' (see it). */
export function goalKind(t) {
  if (t.via) return 'road';
  return ['npc', 'store', 'dungeon', 'room'].includes(t.spot) ? 'touch' : 'sight';
}
const rangeOf = t => (t.via ? RUN.road : t.spot === 'room' ? RUN.room : goalKind(t) === 'touch' ? RUN.reach : 1.5);
/** A clear line from the hero to just short of it (it may stand in something solid itself: a rock, a stall). */
export function clearSight(canStand, h, t) {
  const see = canStand?.sight || canStand?.seeLine || canStand?.clearLine;
  if (!see) return true;
  const d = dist(h, t), k = d > 1.5 ? (d - 1.5) / d : 0;
  return !k || see(h.x, h.z, h.x + (t.x - h.x) * k, h.z + (t.z - h.z) * k);
}
export function arrived(G, t, inPicture = () => true) {
  const d = dist(G.hero, t), kind = goalKind(t);
  if (kind !== 'sight') return d <= rangeOf(t) + 0.05;
  return d <= (G.mode === 'dungeon' ? RUN.cave : RUN.sight) && (d <= RUN.near || inPicture(t.x, t.z)) && clearSight(G.world.canStand, G.hero, t);
}
/** A camera's yaw turned toward a direction on the ground, up to slack radians off it. */
export function turnToward(yaw, dx, dz, dt, slack = 0.15, rate = 6) {
  const off = Math.atan2(Math.sin(Math.atan2(-dx, -dz) - yaw), Math.cos(Math.atan2(-dx, -dz) - yaw)), over = Math.abs(off) - slack;
  return over <= 0 ? yaw : yaw + Math.sign(off) * over * (1 - Math.exp(-dt * rate));
}

export function attachAutoRun(G, { target, inPicture = () => true, face = () => {} }) {
  const A = { on: false, goal: null, quest: null, start, stop, toggle: () => (A.on ? stop('Auto-run stopped.') : start()) };
  let mine = null, world = null, hero = null, taken = 0, think = 0, lost = 0, tries = 0, crossing = false, here = null, far = null;

  const nameOf = t => t.name || t.label;
  const mark = () => { here = { x: G.hero.x, z: G.hero.z, t: G.time }; far = { ...here }; };
  const place = () => { world = G.world; hero = G.hero; taken = hero.stats.dmgTaken; mine = null; lost = tries = think = 0; mark(); };
  const aim = t => { A.goal = { ...t }; A.quest = t.questId || null; };

  function start() {
    const h = G.hero;
    if (A.on || !h?.alive) return false;
    const t = target(h, null);
    if (!t || t.kind === 'hint') { G.say('The arrow has no place to run to.', 'warn'); return false; }
    if (isHardCC(G.world, h)) { G.say('You cannot run right now.', 'warn'); return false; }
    if (goalKind(t) === 'touch' ? dist(h, t) <= RUN.reach + 0.6 : !t.via && arrived(G, t, inPicture)) {
      G.say(goalKind(t) === 'touch' ? `You are already there: ${nameOf(t)}.` : `${nameOf(t)} is already in sight.`); face(t.x, t.z); return false;
    }
    A.on = true; aim(t); place(); G.pending = null; steer();
    return true;
  }
  // true when there was a run to end
  function stop(msg, kind = 'info') {
    if (!A.on) return false;
    A.on = false; A.goal = null; A.quest = null;
    if (mine && G.moveTo === mine) G.moveTo = null;
    mine = null;
    if (msg) G.say(msg, kind);
    return true;
  }
  function done(t) {
    stop(goalKind(t) === 'touch' ? `You have reached ${nameOf(t)}.` : t.respawn ? `This is where you find ${nameOf(t)}. Give it a moment.` : `${nameOf(t)} is in sight.`);
    G.hero.face = Math.atan2(t.x - G.hero.x, t.z - G.hero.z); face(t.x, t.z);
  }
  function steer() {
    const g = A.goal;
    if (mine && G.moveTo === mine) { if (dist(mine, g) > 0.5) { if (dist(mine, g) > 4) mine.repath = 0; mine.x = g.x; mine.z = g.z; } mine.range = rangeOf(g); return; }
    mine = G.moveTo = { x: g.x, z: g.z, range: rangeOf(g), auto: true };
  }
  function takeRoad(t) {
    const road = G.interactables().find(o => (o.kind === 'exit' && o.to === t.via.to) || (o.kind === 'gate' && G.mode === 'town'));
    crossing = true;
    try { if (road) G.interact(road.id); } finally { crossing = false; }
    if (G.world === world) { stop(`You have reached the road: ${nameOf(t)}.`); return; }
    over();
  }
  // in the next zone, still walking (js/crossing.js): the same quest from here
  function over() {
    place(); mine = G.moveTo; if (A.goal) A.goal = { ...A.goal, x: G.hero.x, z: G.hero.z, via: null, crossed: true };
  }
  const reach = t => (t.via ? takeRoad(t) : done(t));

  function look(dt) {
    const h = G.hero;
    if (hero !== h) { hero = h; taken = h.stats.dmgTaken; }                // a new level, a meal worn off: rebuilt on the spot
    if (h.stats.dmgTaken > taken) return stop('You are hurt! Auto-run stopped.', 'warn');
    if (isHardCC(G.world, h)) return stop('Auto-run stopped.', 'warn');
    if (G.pvp?.active || (G.moveTo && G.moveTo !== mine)) return stop();
    // the walk ended by itself: there, as near as one can get, or no way
    const over = mine && !G.moveTo;
    if (!over && (think -= dt) > 0) return;
    think = RUN.think;
    const crossed = A.goal.crossed, t = target(crossed ? h : A.goal, A.quest);
    if (t === undefined) { if ((lost += RUN.think) > RUN.wait) stop('The arrow has no place to run to.', 'warn'); return; }
    if (!t || t.kind === 'hint') return stop('The arrow has nowhere further to go. Auto-run stopped.');
    lost = 0;
    if (over) {
      const d = dist(h, A.goal);
      if (!crossed && d <= Math.max(A.goal.spot === 'room' ? 0 : RUN.slack, rangeOf(A.goal) + 0.05)) return reach(A.goal);
      if (mine.path?.length === 0 || ++tries >= RUN.tries) return stop(`There is no way to ${nameOf(A.goal)} from here.`, 'warn');
      mine = null;
    }
    // another of the same kind that is nearer than the one it set out for
    const by = crossed ? null : target(h, A.quest);
    if (by && by.kind !== 'hint' && !by.via && goalKind(by) === 'sight' && by.label === t.label && arrived(G, by, inPicture)) return done(by);
    aim(t);
    if (arrived(G, t, inPicture)) return reach(t);
    // no headway (rooted does not count): look for the way again, then give up. far: walking in circles
    if (hasCC(G.world, h, 'root')) mark();
    if (dist(h, here) > 2) { here = { x: h.x, z: h.z, t: G.time }; tries = 0; }
    if (dist(h, far) > 12) far = { x: h.x, z: h.z, t: G.time };
    if (G.time - here.t > RUN.stall || G.time - far.t > RUN.stall * 5) return stop(`The way to ${nameOf(t)} is blocked. Auto-run stopped.`, 'warn');
    steer();
  }

  const base = { step: G.step, cast: G.cast, attack: G.attack, legendary: G.castLegendary, interact: G.interact };
  G.step = dt => {
    if (A.on && (G.input.dx || G.input.dz)) stop();
    base.step(dt);
    if (!A.on) return;
    if (G.world !== world && A.goal?.via && G.crossed?.(world)) return over();      // over the line before it got to the sign
    if (G.world !== world || !G.hero?.alive || G.mode === 'title') stop();  // a door, a fall
    else look(dt);
  };
  G.cast = (...a) => { stop(); return base.cast(...a); };
  G.attack = (...a) => { stop(); return base.attack(...a); };
  if (base.legendary) G.castLegendary = (...a) => { stop(); return base.legendary(...a); };
  G.interact = (...a) => { if (!crossing) stop(); return base.interact(...a); };
  return A;
}
