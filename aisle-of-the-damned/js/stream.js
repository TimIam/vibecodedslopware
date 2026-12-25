// Aisle of the Damned: simulation streaming. A field zone holds every camp it will ever have (zone.js builds them,
// deterministically), but only the camps near a player exist as monsters: the rest cost nothing.
//
//   const S = createStream(camps, { spawn, sleep, busy, pending, activeR, sleepR, cell, always })
//     camps:   zone.js camps ({ id, x, z, members: [{ def, level, x, z }] }); repo patrols and any other list too
//     spawn(camp, m)  -> the entity made for member m (game.js spawnCampMonster; it calls S.track itself or not)
//     sleep(camp, ents) take these (alive) entities out of the world: the camp is being put away
//     busy(e)  -> true while e is in a fight (a target, evading home, hit lately): its camp stays awake
//     pending(camp, m) -> true while m waits on a respawn timer (game.js G.respawns): it is not spawned on wake
//     activeR / sleepR: scale.js ACTIVE_R and SLEEP_R (camps wake within activeR of a player and are put away past
//              sleepR, so walking along the line between the two does not spawn and despawn the same camp)
//     always(camp) -> true for a camp that must never sleep (none of the zone camps need it: see below)
//   S.update(points)      points: [[x, z], ...] every player in the zone (the hero, party members, other players).
//                         Wakes and sleeps camps; returns { woke, slept } (counts). Call it a few times a second.
//   S.track(camp, m, e)   the entity standing for member m now (a respawn made it)
//   S.isAwake(camp)       is the camp spawned?
//   S.wakeAll()           spawn everything (a zone small enough that streaming buys nothing)
//   S.stats()             { camps, awake, monsters }
//
// What does not stream (game.js keeps them always on): Grubb and his encounter (grubb.js, the two rocks), world
// bosses (few, and their respawn clock is per zone), dungeon spawns (a dungeon is small), quest summons and splits.
// Quests count kills by monster id (quests.js onKill, the story's kill steps), so a camp that wakes as the player
// comes near is all a kill step needs: nothing a quest asks for lives only in a sleeping camp.
// A camp put away remembers its dead: their respawn timers keep running in G.respawns (pending), so walking away
// and back does not refill a camp you just cleared before its timer is up. The living are put away whole and come
// back at full health at their spots, as if they had walked home.
import { ACTIVE_R, SLEEP_R } from './scale.js';

export function createStream(camps, { spawn, sleep, busy = () => false, pending = () => false, always = () => false,
  activeR = ACTIVE_R, sleepR = SLEEP_R, cell = 64 } = {}) {
  const states = new Map();       // camp -> { camp, awake, ents: Map(member -> entity) }
  const grid = new Map();         // cell -> [state]
  const ck = (ix, iz) => (ix + 0x8000) * 0x10000 + (iz + 0x8000);
  const add = camp => {
    if (states.has(camp)) return states.get(camp);
    const st = { camp, awake: false, ents: new Map(), always: !!always(camp), k: camp.fill ? 0.52 : 1 };      // k: its own radii, squared. The packs between the camps are many, and few are big: 108 m will do
    states.set(camp, st);
    const k = ck(Math.floor(camp.x / cell), Math.floor(camp.z / cell));
    let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(st);
    return st;
  };
  for (const c of camps) add(c);
  const awakeSet = new Set();
  function wake(st) {
    if (st.awake) return false;
    st.awake = true; awakeSet.add(st);
    for (const m of st.camp.members) {
      const e = st.ents.get(m);
      if (e && e.alive) continue;
      if (pending(st.camp, m)) continue;
      const made = spawn(st.camp, m);
      if (made) st.ents.set(m, made);
    }
    return true;
  }
  function put(st) {
    st.awake = false; awakeSet.delete(st);
    const live = [];
    for (const [m, e] of st.ents) if (e.alive) { live.push(e); st.ents.delete(m); }
    sleep?.(st.camp, live);
  }
  const S = {
    add(camp) { const st = add(camp); return st; },
    track(camp, m, e) { const st = states.get(camp) || add(camp); st.ents.set(m, e); },
    isAwake(camp) { return !!states.get(camp)?.awake; },
    wakeAll() { let n = 0; for (const st of states.values()) if (wake(st)) n++; return n; },
    update(points) {
      let woke = 0, slept = 0;
      const r2 = activeR * activeR, s2 = sleepR * sleepR;
      for (const st of states.values()) if (st.always && !st.awake) { wake(st); woke++; }
      for (const [px, pz] of points) {
        const x0 = Math.floor((px - activeR) / cell), x1 = Math.floor((px + activeR) / cell);
        const z0 = Math.floor((pz - activeR) / cell), z1 = Math.floor((pz + activeR) / cell);
        for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
          const a = grid.get(ck(ix, iz));
          if (a) for (const st of a) if (!st.awake && (st.camp.x - px) ** 2 + (st.camp.z - pz) ** 2 <= r2 * st.k) { wake(st); woke++; }
        }
      }
      for (const st of [...awakeSet]) {
        if (st.always) continue;
        let near = false;
        for (const [px, pz] of points) {
          if ((st.camp.x - px) ** 2 + (st.camp.z - pz) ** 2 <= s2 * st.k) { near = true; break; }
          for (const e of st.ents.values()) if (e.alive && (e.x - px) ** 2 + (e.z - pz) ** 2 <= s2 * st.k) { near = true; break; }
          if (near) break;
        }
        if (near) continue;
        let fighting = false;
        for (const e of st.ents.values()) if (e.alive && busy(e)) { fighting = true; break; }
        if (fighting) continue;
        put(st); slept++;
      }
      return { woke, slept };
    },
    stats() {
      let monsters = 0;
      for (const st of awakeSet) for (const e of st.ents.values()) if (e.alive) monsters++;
      return { camps: states.size, awake: awakeSet.size, monsters };
    },
  };
  return S;
}

// The points a stream listens to: the hero, the party's companions in this world, and the other real players the
// position channel says are in this zone (game.js G.others).
export function streamPoints(G) {
  const out = [];
  if (G.hero) out.push([G.hero.x, G.hero.z]);
  for (const e of G.world?.ents || []) if (e.kind === 'ally' && e.alive) out.push([e.x, e.z]);
  for (const o of G.others || []) if (o.real && o.zone === G.zoneId && Number.isFinite(o.x) && Number.isFinite(o.z)) out.push([o.x, o.z]);
  return out;
}
