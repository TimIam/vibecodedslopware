// Warbands (docs/SIEGE.md, rule 2): while the players hold a keep and rules.js says a raid is on, raiders gather at
// zone.siege.raid.spawn, march along its path to the gate, beat on it, then on the inner door, then stand at the flag. They
// fight whoever comes near and go on when nobody does. Every kill takes strength off the raid (S.kills). What decides the
// raid is rules.js or the server; this file only plays it, and only for a player who is in the zone.
//
//   createRaids(G, S) -> { step(dt), clear(), band: [entities], stage }      S: what js/siege/siege.js lends it (below)
//   dressDef(id)      -> a monster's def, or a plain stand-in when world.js does not know it
import * as F from '../fight.js';
import * as W from '../world.js';
import { steer } from '../steer.js';
import { DOORS } from './data.js';

export const BAND = { size: 4, solo: 3, pause: 8, fall: 150, aggroR: 13 };      // a wave's size (solo: offline), seconds between waves, seconds a whole wave needs for a whole door
const C = F.C;
const STAND_IN = id => ({ id, name: 'Unlisted Staff', family: 'undead', model: 'mon_repossessor', scale: 1, abilities: ['claw'], levels: [25, 25], rank: 'normal', cc: {} });
export const dressDef = id => W.MONSTER[id] || STAND_IN(id);
const near = (a, x, z) => Math.hypot(a.x - x, a.z - z);
/** In front of a door: d metres out from its middle, s metres to its side. A door's box looks outwards along its own +z. */
export const before = (box, d, s = 0) => { const c = Math.cos(box.rot || 0), n = Math.sin(box.rot || 0); return [box.x + n * d + c * s, box.z + c * d - n * s]; };

// S: { raid(), keep(), plan(), zone(), solo(), kills(n), hitDoor(door, amount) }
export function createRaids(G, S) {
  let band = [], of = null, last = -99, beat = 0, acc = 0;
  const B = {
    get band() { return band; }, get stage() { return stageOf(); },
    clear() { drop(); of = null; last = -99; },
    step(dt) {
      const raid = S.raid(), plan = S.plan();
      if (!plan || !raid || Date.now() < raid.at) { if (band.length) drop(); of = null; last = -99; return; }
      if (of !== raid.id) { drop(); of = raid.id; last = -99; }
      const fell = band.filter(e => !e.alive && !e.despawn).length;
      if (fell) S.kills(fell);
      if (fell || band.some(e => !e.alive)) band = band.filter(e => e.alive);
      if ((acc += dt) > 0.5) { acc = 0; muster(raid); }
      const stage = stageOf(); let at = 0;
      for (const e of band) if (march(e, dt, plan, stage)) at++;
      if ((beat += dt) >= 1) { beat = 0; const d = stage < 2 && S.keep().doors[DOORS[stage]]; if (at && d) S.hitDoor(DOORS[stage], d.max / BAND.fall * at / size()); }
    },
  };
  const size = () => (S.solo() ? BAND.solo : BAND.size);
  const stageOf = () => { const k = S.keep(); return !k || k.doors.gate.hp > 0 ? 0 : k.doors.inner.hp > 0 ? 1 : 2; };
  function drop() { const gone = new Set(band); band = []; for (const e of gone) { e.alive = false; e.despawn = true; } if (gone.size && G.world) { if (gone.has(G.target)) G.target = null; F.prune(G.world, e => !gone.has(e)); } }

  function muster(raid) {
    const want = Math.min(size(), S.waiting(raid)) - band.length;
    if (want <= 0 || band.length > 1 || G.world.t - last < BAND.pause) return;
    last = G.world.t;
    const kin = Object.values(W.MONSTER).filter(m => m.raider && m.zone === G.zoneId), R = S.zone().siege.raid, path = [R.spawn, ...R.path];
    // you came late: the first of them are already on their way
    let gone = band.length || raid.met ? 0 : Math.max(0, (Date.now() - raid.at) / 1000 - 5) * 3, i = 0, at = path[0]; raid.met = true;
    for (; i < path.length - 1; i++) { const [a, b] = [path[i], path[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (gone < l) { at = [a[0] + (b[0] - a[0]) * gone / l, a[1] + (b[1] - a[1]) * gone / l]; break; } gone -= l; at = b; }
    for (let k = 0; k < want; k++) {
      const a = k * 2.4, free = G.world.canWalk || G.world.canStand; let x = at[0] + Math.cos(a) * 2, z = at[1] + Math.sin(a) * 2; if (free && !free(x, z)) [x, z] = at;
      const e = F.makeMonster(G.world, kin.length ? kin[Math.floor(G.r() * kin.length)] : dressDef('siege_raider'), { x, z, level: 25, camp: 'raid:' + of });
      Object.assign(e, { raider: of, aggroR: BAND.aggroR, legs: path.slice(i + 1), stage: 0, slot: k }); band.push(e);
    }
  }

  // One raider that nobody keeps busy: on towards what still stands. True when it is at a door and hitting it.
  function march(e, dt, plan, stage) {
    if (!e.alive || e.autoTarget != null || e.evading || e.casting || C.isHardCC(G.world, e) || C.isImmobile(G.world, e)) return false;
    if (e.stage !== stage) {
      e.stage = stage; const g = plan.doors.gate, n = plan.doors.inner;
      e.legs = stage === 1 ? [before(g, 3), before(g, -4), before(n, 4)] : [before(n, 3), before(n, -3)];
    }
    e.home = [e.x, e.z];      // wherever it is by now is where it goes back to after a fight
    const side = ((e.slot % 5) - 2) * 1.3, goal = stage < 2 ? before(plan.doors[DOORS[stage]], 2.2, side) : [plan.flag.x + Math.cos(e.slot * 2.1) * 2.5, plan.flag.z + Math.sin(e.slot * 2.1) * 2.5];
    while (e.legs.length && near(e, ...e.legs[0]) < 3.5) e.legs.shift();
    const [x, z] = e.legs[0] || goal, d = near(e, x, z);
    if (e.legs.length || d > 0.9) {
      e.face = Math.atan2(x - e.x, z - e.z); e.nailed = false;
      if (steer(G.world, e, x, z, Math.min(d, C.moveSpeed(G.world, e) * dt), G.move, 0.5) > 5) { [e.x, e.z] = e.legs.shift() || goal; e.nav = null; }      // wedged for good: on the next stretch of the way
      return near(e, ...goal) < 2.5 && stage < 2;
    }
    if (stage === 2) return false;
    const b = plan.doors[DOORS[stage]]; e.face = Math.atan2(b.x - e.x, b.z - e.z);
    if ((e.beatAt || 0) <= G.world.t) { e.beatAt = G.world.t + 1.6 + (e.slot % 3) * 0.2; e.swing = 0.4; }
    return true;
  }
  return B;
}
