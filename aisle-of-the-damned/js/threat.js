// Aisle of the Damned: who a monster is angry at. Each monster keeps a table (m.threat, a Map of fighter id -> threat):
// what it lost to them, more of it for a tank or a pet, and a tank's blow is heard by the monsters round it too; half of every point healed on somebody it is fighting, shared
// between all the monsters in that fight; and a taunt puts the taunter on top. It goes for the top of the table, and
// changes its mind only when somebody is clearly ahead of the one it is on. The table lives with whoever runs the
// monster (in a shared dungeon the host), is empty again when the monster goes home, and forgets whoever vanishes.
//
// Its attention is local, for everybody alike (Tim, 2026-12-29: monsters came from far away for no reason): it can only move
// to somebody who did something to it (hit, controlled, taunted: threat.did) or who is inside its own aggro distance now
// (near). Being in a group with, healing or standing by somebody it fights is not enough from farther away: may().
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
  leash: 38,              // m from its home at which it gives up; nor does it turn to somebody farther from there than this
  help: 12,               // m within which its camp comes to help the one that found somebody
};
/** How far off a monster notices somebody. The one place for it: js/fight.js goes by it, and js/lead-way.js keeps out of it. */
export const noticeR = m => m.aggroR || 9;
export const weight = f => (f.isPet ? (f.stationary ? 1 : THREAT.pet) : THREAT.class[f.classId] || 1);
export const threatOf = (m, f) => m.threat?.get(f.id) || 0;

const listens = m => m.isMonster && m.alive && !m.puppet && !m.evading && m.ai !== 'scripted';
const minds = (m, f) => listens(m) && f.team !== m.team && f.kind !== 'guard' && f.kind !== 'ground';
/** direct: f did it to m itself. */
export function add(m, f, v, direct = false) {
  if (!(v > 0) || !minds(m, f)) return;
  (m.threat ||= new Map()).set(f.id, threatOf(m, f) + v);
  if (direct) (m.threat.did ||= new Set()).add(f.id);
}
/** Is f inside the distance at which m notices somebody? */
export const near = (m, f) => Math.hypot(f.x - m.x, f.y - m.y) <= noticeR(m);
/** May m's attention move to f? */
export const may = (m, f) => near(m, f) || !!m.threat?.did?.has(f.id) && (m.dungeon || !m.home || Math.hypot(f.x - m.home[0], f.y - m.home[1]) <= THREAT.leash);
// what f did to somebody else in m's fight: from too far away it is no threat, but f had a hand in it (js/growth.js pays by who is on the list)
const hear = (m, f, v) => { if (near(m, f)) add(m, f, v); else if (minds(m, f)) (m.threat ||= new Map()).set(f.id, threatOf(m, f)); };
/** f took v off m. */
export function struck(w, f, m, v) {
  const t = v * weight(f); add(m, f, t, true);
  if (t > 0 && THREAT.class[f.classId] && !f.isMonster) for (const o of w.entities) {
    if (o !== m && o.isMonster && o.alive && o.autoTarget != null && o.team === m.team && Math.hypot(o.x - f.x, o.y - f.y) <= THREAT.reach) hear(o, f, t * THREAT.around);
  }
}
/** f controlled m (combat.js applyCC): the least there is, so that a monster in a fight knows of it. One at peace is not drawn by it. */
export function held(m, f) { if (m.isMonster && m.autoTarget != null) add(m, f, 1, true); }
/** f healed `on` for v: every monster that is fighting one of the two hears of it, if f is near enough for it to notice. */
export function healed(w, f, on, v) {
  if (!(v > 0) || f.isMonster) return;
  const all = w.entities.filter(m => listens(m) && m.team !== f.team && (m.autoTarget === on.id || m.autoTarget === f.id || m.threat?.has(on.id) || m.threat?.has(f.id)));
  for (const m of all) hear(m, f, v * THREAT.heal / all.length);
}
export function taunted(w, m, f, secs = THREAT.hold) {
  if (m.evading) return;      // on its way home it hears nobody, and does not come back for them either
  m.autoTarget = f.id;
  if (!listens(m)) return;
  m.tauntedUntil = Math.max(m.tauntedBy === f.id ? m.tauntedUntil || 0 : 0, w.t + secs); m.tauntedBy = f.id;
  let top = 0; if (m.threat) for (const v of m.threat.values()) top = Math.max(top, v);
  (m.threat ||= new Map()).set(f.id, Math.max(1, threatOf(m, f), top * THREAT.taunt)); (m.threat.did ||= new Set()).add(f.id);
}
/** Whoever died, hid or was put somewhere else: neither what they did nor a taunt of theirs holds it. */
export const forget = (m, id) => { m.threat?.delete(id); m.threat?.did?.delete(id); if (m.tauntedBy === id) m.tauntedUntil = 0; };
/** What m falls apart into goes for whoever m was after, or else for whoever hit it last: never for somebody else. */
export function passOn(m, half) { half.autoTarget = m.autoTarget ?? m.hurtBy ?? null; }
/** Whom it goes for: cur, or whoever is far enough ahead of cur. ok(f): may it go for f at all? byId(id) -> fighter. */
export function pick(m, cur, byId, ok) {
  if (!m.threat?.size) return cur;
  const have = cur ? threatOf(m, cur) : 0;
  let best = cur, top = have;
  for (const [id, v] of m.threat) {
    if (v <= top || cur && id === cur.id) continue;
    const f = byId(id);
    if (!f || !f.alive) { forget(m, id); continue; }      // the dead are forgiven
    if (!ok(f) || !may(m, f)) continue;
    if (cur && v < have * (Math.hypot(f.x - m.x, f.y - m.y) <= THREAT.close ? THREAT.near : THREAT.far)) continue;
    best = f; top = v;
  }
  return best;
}
