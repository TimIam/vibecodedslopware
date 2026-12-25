// One rule for the simulation, the compass and the player's instructions.
export const RESPAWN = { normal:45, champion:120, clearance:14 };
export const distanceToSpawn = (hero, m) => Math.hypot(hero.x-m.x, hero.z-m.z);
export function canRespawn(rs, hero, time) {
  return time >= rs.at && distanceToSpawn(hero,rs.m) >= RESPAWN.clearance;
}
export function spawnHint(rs, hero, time) {
  const d = distanceToSpawn(hero,rs.m), left = Math.ceil(rs.at-time-1e-6);
  const step = Math.ceil(RESPAWN.clearance-d);
  if (step > 0) return (left > 0 ? left+'s' : 'Ready')+' · Move '+step+' m farther away';
  return left > 0 ? 'Returns in '+left+'s · You can wait here' : 'Returning';
}

// Awake monsters may have chased the player away from their spawn point.
// Sleeping camps still have a known location. Never count a pending spawn as alive.
export function questMobs(zone, entities, respawns) {
  const waiting = new Map(respawns.map(rs => [rs.m,rs])), live = new Set(), mobs = [];
  for (const e of entities) {
    if (e.kind !== 'monster' || !e.alive || !e.monId) continue;
    if (e.spawn) live.add(e.spawn.m);
    mobs.push({mon:e.monId, x:e.x, z:e.z});
  }
  for (const c of zone.camps) for (const m of c.members) {
    if (!live.has(m)) mobs.push({mon:m.def, x:m.x, z:m.z, respawn:waiting.get(m)});
  }
  return mobs;
}
