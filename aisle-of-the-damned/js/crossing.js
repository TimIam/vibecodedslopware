// Walking from one zone into the next: down the road, over the border, and on. No key and no menu.
//
// Every road out of a zone ends at an exit (js/zone.js), and the zone at its other end has the exit that leads back. Walk
// over the line just past the sign and you come in by that matching road, as far to its left or right as you were, going
// the way you were going. What you were doing goes with you: held keys, a click, auto-run, the forward key, a follow, the
// camera (js/crossing-view.js draws the change), the pet and its basket, hired help, cooldowns, good effects. What was
// chasing you stays behind.
//
//   roadPoint(zone, neighbour) -> { x, z, out: [ox, oz], w, to } | null     where that road meets the border.
//     zone: a zone or its id, or 'town' for Brindlemarket. out: the way out, one metre long. No world.js needed.
//   attachCrossing(G)     game.js, last of all
//   G.cross(to, { from, ride, walk })  -> { ok, reason? }
//     to: a zone id or 'town'. from: the road you come in by (default: the place you are in). walk (default when not
//     riding): you are on your feet, and go on a few steps if nothing else is steering. ride: somebody else moves you.
//   G.crossed(world)   the last crossing, if it led out of that world into this one: { from, to, world0, world, hero0, hero,
//                      turn, x0, z0, x, z, ids } else null. For whoever keeps an eye on G.world. turn: how much every
//                      direction was turned by, in radians (only Brindlemarket's gate faces the same way on both sides)
//   G.crossing.near    { to, d, road } the nearest road out and how far it is, while within CROSS.ahead metres, else null
// No DOM, no three.
import { buildZone, arrivalPoint } from './zone.js';
import { buildCity } from './city.js';
import * as C from './combat.js';

// line: metres past the sign; half: how far to its sides the line runs; wide: how far from the middle of the road you may
// come in (the server allows 3 m from the arrival point, field_roads); clear, wait: how far you must come away from the line,
// or how long you must have been here, before the same road takes you back; on: how far a click or a key walks you on
export const CROSS = { line: 1.2, half: 5, wide: 2.6, clear: 9, wait: 4, on: 7, ahead: 150 };

let gate = null;
const townGate = () => { if (!gate) { const c = buildCity('brindlemarket'); gate = { door: c.gates[0].door, arrival: c.arrival }; } return gate; };
const unit = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
export function roadPoint(zone, neighbour) {
  if (zone === 'town' || zone?.id === 'town') {
    if (neighbour !== 'middling_wood') return null;
    const { door, arrival } = townGate(); return { x: door[0], z: door[1], out: unit(door[0] - arrival[0], door[1] - arrival[1]), w: 5, to: neighbour };
  }
  const Zn = typeof zone === 'string' ? buildZone(zone) : zone, e = Zn?.exits.find(o => o.to === neighbour); if (!e) return null;
  return { x: e.x, z: e.z, out: e.out ? [...e.out] : unit(e.x, e.z), w: e.kind === 'ferry' ? 2.8 : 4.2, to: neighbour };
}
/** Where you stand on arriving in `to` by the road from `from` (the spot the server knows: aotd.field_roads). */
export const landing = (to, from) => (to === 'town' ? [...townGate().arrival] : arrivalPoint(buildZone(to), from));
/** A direction (x, z) turned by a, the way a face turns: atan2(x, z) grows by a. */
export const turned = (x, z, a) => { if (!a) return [x, z]; const s = Math.sin(a), c = Math.cos(a); return [x * c + z * s, z * c - x * s]; };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const past = (r, h) => (h.x - r.x) * r.out[0] + (h.z - r.z) * r.out[1], beside = (r, h) => (h.z - r.z) * r.out[0] - (h.x - r.x) * r.out[1];

export function attachCrossing(G) {
  let near = null, nearIn = null;      // (a road of the world it was found in, never of the next one)
  const X = G.crossing = { last: null, guard: null, get near() { return nearIn === G.world ? near : null; }, set near(v) { near = v; nearIn = G.world; } };
  const here = () => (G.mode === 'town' ? 'town' : G.mode === 'field' ? G.zoneId : null);
  let roads = [], of = null, think = 0;
  function roadsHere() {
    const key = here(); if (key === of) return roads; of = key;
    return (roads = !key ? [] : key === 'town' ? [roadPoint('town', 'middling_wood')] : G.zone.exits.map(e => roadPoint(G.zone, e.to)));
  }

  // ---------- what comes along
  function pack() {
    const w = G.world, h = G.hero, left = o => Object.fromEntries(Object.entries(o || {}).filter(([, at]) => at > w.t).map(([k, at]) => [k, at - w.t]));
    const at = e => ({ dx: e.x - h.x, dz: e.z - h.z, face: e.face, id: e.id, hp: e.hp / e.maxHp });
    const pet = C.petOf(w, h);
    return { hero: h, face: h.face, move: h.moving && h.move ? [h.move.x, h.move.y] : null, stealthed: h.stealthed, cooldowns: left(h.cooldowns), itemCd: left(h.itemCd), gcd: h.gcdUntil - w.t,
      fight: h.lastCombatAt - w.t, res: h.res.cur, auras: h.auras.filter(a => !a.dot && !a.harmful && a.src === h.id && a.until > w.t).map(a => ({ ...a, left: a.until - w.t })), ps: { ...h.ps }, t: w.t,
      pet: pet && !pet.stationary ? at(pet) : null, allies: new Map(w.ents.filter(e => e.kind === 'ally' && e.alive && !e.real).map(e => [e.partyId, at(e)])) };
  }
  function unpack(p, turn, ids) {
    const w = G.world, h = G.hero;
    ids.set(p.hero.id, h.id);
    h.face = wrap(p.face + turn);
    if (p.move) { const [x, y] = turned(p.move[0], p.move[1], turn); h.moving = true; h.move = { x, y }; }
    for (const [k, s] of Object.entries(p.cooldowns)) h.cooldowns[k] = w.t + s;
    for (const [k, s] of Object.entries(p.itemCd)) (h.itemCd ||= {})[k] = w.t + s;
    if (p.gcd > 0) h.gcdUntil = w.t + p.gcd;
    if (p.fight > -30) h.lastCombatAt = w.t + p.fight;
    if (h.res.type === 'rage') h.res.cur = Math.min(h.res.max, p.res);
    h.stealthed = p.stealthed;
    for (const { left, ...a } of p.auras) if (!h.auras.some(o => o.key === a.key)) h.auras.push({ ...a, src: h.id, until: w.t + left });
    for (const [k, v] of Object.entries(p.ps)) h.ps[k] = typeof v === 'number' && /(At|Until)$/.test(k) ? v - p.t + w.t : v;      // (a power's own clocks)
    // whoever walked beside you still does, unless something stands there
    const beside = (e, o) => {
      if (!e || !o) return; ids.set(o.id, e.id); e.face = wrap(o.face + turn);
      const [dx, dz] = turned(o.dx, o.dz, turn), x = h.x + dx, z = h.z + dz;
      if (Math.hypot(dx, dz) < 7 && (G.world.canWalk || G.world.canStand)(x, z) && (!(G.world.canWalk || G.world.canStand).clearLine || (G.world.canWalk || G.world.canStand).clearLine(h.x, h.z, x, z))) { e.x = x; e.z = z; }
    };
    beside(C.petOf(w, h), p.pet);
    for (const e of w.ents) if (e.kind === 'ally' && p.allies.has(e.partyId)) { const o = p.allies.get(e.partyId); beside(e, o); e.hp = Math.max(1, Math.round(e.maxHp * o.hp)); }
  }

  G.crossed = world => (X.last && X.last.world0 === world && X.last.world === G.world ? X.last : null);
  G.cross = (to, { from = here(), ride = false, walk = !ride } = {}) => {
    const h = G.hero, src = here();
    if (!src || !h?.alive || G.deathReport) return { ok: false, reason: 'You cannot travel from here' };
    let road, back;
    try { road = roadPoint(src, to); back = roadPoint(to, from); } catch { return { ok: false, reason: 'no such place' }; }
    if (G.pvp?.active) G.pvp.update({ status: 'idle' });      // out of the fight by the road, as always
    if (G.pvp?.active) return { ok: false, reason: 'You are in a fight' };
    // a road that is there on both sides: in by the other end of it, at the same place across its width
    const on = road && back, turn = on ? wrap(Math.atan2(-back.out[0], -back.out[1]) - Math.atan2(road.out[0], road.out[1])) : 0, spin = Math.abs(turn) < 1e-3 ? 0 : turn;
    const p = pack(), x0 = h.x, z0 = h.z, world0 = G.world, steer = G.moveTo, keys = !!(G.input.dx || G.input.dz);
    const side = on && !ride && Math.abs(past(road, h)) < 9 ? Math.max(-CROSS.wide, Math.min(CROSS.wide, beside(road, h))) : 0;
    const [ax, az] = landing(to, from), across = back ? [back.out[1], -back.out[0]] : [0, 0];
    if (to === 'town') G.enter('town', { from: 'field', at: [ax, az] }); else G.enter('field', { zone: to, from, at: [ax, az] });
    if (G.world === world0) return { ok: false, reason: 'You cannot travel from here' };
    const n = G.hero;
    // (in smaller and smaller steps toward the middle of the road, if something stands beside it there)
    for (let k = side; Math.abs(k) > 0.2; k *= 0.7) { const x = ax + across[0] * k, z = az + across[1] * k, ok = G.world.canWalk || G.world.canStand; if (ok(x, z) && (!ok.clearLine || ok.clearLine(ax, az, x, z))) { n.x = x; n.z = z; break; } }
    const ids = new Map(); if (!p.move && on) p.face = Math.atan2(road.out[0], road.out[1]);
    unpack(p, spin, ids);
    if (!on && back) n.face = Math.atan2(-back.out[0], -back.out[1]);
    if (spin) [G.input.dx, G.input.dz] = turned(G.input.dx, G.input.dz, spin);
    X.guard = back && { road: back, at: G.time }; X.near = null; think = 0;
    X.last = { from: src, to, world0, world: G.world, hero0: h, hero: n, turn: spin, x0, z0, x: n.x, z: n.z, ids, ride };
    // nobody holds a key: on for a few steps, as if the click had been on the far side
    if (walk && back && !keys && (steer || !p.move)) G.moveTo = { x: n.x - back.out[0] * CROSS.on, z: n.z - back.out[1] * CROSS.on, range: 0.3 };
    X.onCross?.(X.last);
    return { ok: true };
  };

  // ---------- the line
  function look(dt) {
    const h = G.hero, list = roadsHere(); if (!list.length || !h?.alive) { X.near = null; return; }
    if (X.guard && (past(X.guard.road, h) < CROSS.line - CROSS.clear || G.time - X.guard.at > CROSS.wait || G.world !== X.last.world)) X.guard = null;
    if ((think -= dt) <= 0) { think = 0.2; X.near = null; for (const r of list) { const d = Math.hypot(r.x - h.x, r.z - h.z); if (d < (X.near?.d ?? CROSS.ahead)) X.near = { to: r.to, d, road: r }; } }
    if (!X.near || X.near.d > 12) return;
    const r = X.near.road, d = past(r, h);
    if (d < CROSS.line || Math.abs(beside(r, h)) > CROSS.half || X.guard?.road.to === r.to) return;
    if (!h.moving || !h.move || h.move.x * r.out[0] + h.move.y * r.out[1] <= 0.15 * Math.hypot(h.move.x, h.move.y) || C.fleeDir(G.world, h)) return;      // walking out, of your own will
    G.cross(r.to);
  }
  // just come in: the sign beside you leads back, and nobody wants to be asked about that
  const nearest = G.nearest;
  G.nearest = (...a) => { const o = nearest(...a); return X.guard && G.world === X.last.world && G.time - X.guard.at < CROSS.wait && (o?.kind === 'gate' || (o?.kind === 'exit' && o.to === X.guard.road.to)) ? null : o; };
  const step = G.step;
  G.step = dt => { const w = G.world; step(dt); if (G.world === w) look(dt); };
}
