// Aisle of the Damned: who a monster is angry at. Each monster keeps a table (m.threat, a Map of fighter id -> threat):
// what it lost to them, more of it for a tank or a pet, and a tank's blow is heard by the monsters round it too; half of every point healed on somebody it is fighting, shared
// between all the monsters in that fight; and a taunt puts the taunter on top. It goes for the top of the table, and
// changes its mind only when somebody is clearly ahead of the one it is on. The table lives with whoever runs the
// monster (in a shared dungeon the host), is empty again when the monster goes home, and forgets whoever vanishes.
//
// Pure: combat.js fills it (blows, heals, taunts), fight.js stepMonster asks pick().
export const THREAT = {
  class: { bouncer: 6, butcher: 2.5, shift_lead: 3 },      // the tanks. The Bouncer hits softest, so its blows count most
  around: 0.6, reach: 8,  // a tank's blow also counts this much with every monster of the fight this near to it (m)
  pet: 3,                 // the Cart Golem stands in front for its owner; a turret does not
  heal: 0.5,              // a point healed, against a point of damage by somebody who is no tank
  near: 1.1, far: 1.3,    // how far ahead one must be to pull it off another: beside it, and from a distance
  close: 6,               // m that count as beside it
  taunt: 1.1, hold: 3,    // a taunt: this much above the top, and it looks at nobody else for these seconds
};
/** How far off a monster notices somebody. The one place for it: js/fight.js goes by it, and js/lead-way.js keeps out of it. */
export const noticeR = m => m.aggroR || 9;
export const weight = f => (f.isPet ? (f.stationary ? 1 : THREAT.pet) : THREAT.class[f.classId] || 1);
export const threatOf = (m, f) => m.threat?.get(f.id) || 0;

const listens = m => m.isMonster && m.alive && !m.puppet && !m.evading && m.ai !== 'scripted';
export function add(m, f, v) {
  if (!(v > 0) || !listens(m) || f.team === m.team || f.kind === 'guard' || f.kind === 'ground') return;
  (m.threat ||= new Map()).set(f.id, threatOf(m, f) + v);
}
/** f took v off m. */
export function struck(w, f, m, v) {
  const t = v * weight(f); add(m, f, t);
  if (t > 0 && THREAT.class[f.classId] && !f.isMonster) for (const o of w.entities) {
    if (o !== m && o.isMonster && o.alive && o.autoTarget != null && o.team === m.team && Math.hypot(o.x - f.x, o.y - f.y) <= THREAT.reach) add(o, f, t * THREAT.around);
  }
}
/** f healed `on` for v: every monster that is fighting one of the two hears of it. */
export function healed(w, f, on, v) {
  if (!(v > 0) || f.isMonster) return;
  const all = w.entities.filter(m => listens(m) && m.team !== f.team && (m.autoTarget === on.id || m.autoTarget === f.id || m.threat?.has(on.id) || m.threat?.has(f.id)));
  for (const m of all) add(m, f, v * THREAT.heal / all.length);
}
export function taunted(w, m, f, secs = THREAT.hold) {
  m.autoTarget = f.id;
  if (!listens(m)) return;
  m.tauntedUntil = Math.max(m.tauntedBy === f.id ? m.tauntedUntil || 0 : 0, w.t + secs); m.tauntedBy = f.id;
  let top = 0; if (m.threat) for (const v of m.threat.values()) top = Math.max(top, v);
  (m.threat ||= new Map()).set(f.id, Math.max(1, threatOf(m, f), top * THREAT.taunt));
}
export const forget = (m, id) => { m.threat?.delete(id); };
/** Whom it goes for: cur, or whoever is far enough ahead of cur. ok(f): may it go for f at all? byId(id) -> fighter. */
export function pick(m, cur, byId, ok) {
  if (!m.threat?.size) return cur;
  const have = cur ? threatOf(m, cur) : 0;
  let best = cur, top = have;
  for (const [id, v] of m.threat) {
    if (v <= top || cur && id === cur.id) continue;
    const f = byId(id);
    if (!f || !f.alive) { m.threat.delete(id); continue; }      // the dead are forgiven
    if (!ok(f)) continue;
    if (cur && v < have * (Math.hypot(f.x - m.x, f.y - m.y) <= THREAT.close ? THREAT.near : THREAT.far)) continue;
    best = f; top = v;
  }
  return best;
}
