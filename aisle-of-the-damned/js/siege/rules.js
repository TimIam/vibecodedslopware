// The siege endgame's rules (docs/SIEGE.md "Rules in words"): who holds a keep, its doors, its lord, the warbands.
// Pure: every function takes a state and gives back a new one (the old one is never touched), times are milliseconds and
// come in as `now`, chance comes in as `rng`. Nothing here reads a clock, the world or the network. Offline the game runs on
// this file (js/siege/siege.js); online supabase/migrations/20261227* says the same in SQL, so change both together.
//
// who = { id, syndicate: null | { id, name, tag, flag } }; the warband itself is RAIDERS.
// A mutator answers { ok, reason?, state, events }. Reasons (short codes, the wording is REASON_TEXT):
//   'keep' no such keep     'door' no such door      'yours' you hold it        'held' PvE: the players hold it
//   'locked' the lock is on 'gate' the gate stands   'inner' the inner door stands  'lord' the lord lives
//   'broken' already down   'dead' the lord is dead  'syndicate' PvP: you have none
//   'whole' nothing to mend 'notyours' not your keep 'raid' no warband here (yet)
// Events: { type, keep, ... }
//   door     { door, hp, max, broken }        lord   { hp, max, dead }          taken { owner, from }
//   repaired { door, hp, max }                lost   { from }  to the monsters  reset {}  a monster keep healed
//   raid     { id, phase: 'warning' | 'start' | 'wave', at, until, strength, wave }     raidOver { id, won }
import { RULES, KEEPS, KEEP_IDS, DOORS } from './data.js';

export const RAIDERS = { id: 'raid', raid: true, syndicate: null };
export const RAID_WAVES = 5;                 // a warband comes in this many waves: the next one when a fifth of its strength is gone
export const RAID_KILLS_MAX = 20;            // most kills one report may carry
export const REASON_TEXT = {
  keep: 'There is no such keep.', door: 'There is no such door.', yours: 'Your own side holds this keep.', held: 'The players of this server hold this keep.',
  locked: 'The keep has just changed hands. Nobody can attack it yet.', gate: 'Break the gate first.', inner: 'Break the inner door first.', lord: 'Its lord still stands.',
  broken: 'It is already broken.', dead: 'The lord is already down.', syndicate: 'You need a syndicate to hold a keep.', whole: 'There is nothing to repair.', notyours: 'You do not hold this keep.', raid: 'There is no warband here.',
};

const secs = s => s * 1000;
const full = max => ({ hp: max, max });
const wholeDoors = () => Object.fromEntries(DOORS.map(d => [d, full(RULES.doorHp[d])]));
const between = ([a, b], rng) => Math.round(secs(a + rng() * (b - a)));
const monsterKeep = now => ({ owner: null, since: now, lockUntil: 0, touched: 0, doors: wholeDoors(), lord: full(RULES.lordHp), raid: null, nextRaid: null });

export function newState(ruleset, now) {
  return { ruleset: ruleset === 'pvp' ? 'pvp' : 'pve', keeps: Object.fromEntries(KEEP_IDS.map(id => [id, monsterKeep(now)])) };
}
// A state from a save or the wire: only what is known, and every keep there.
export function reviveState(s, ruleset, now) {
  const out = newState(ruleset, now);
  if (!s || s.ruleset !== out.ruleset) return out;
  for (const id of KEEP_IDS) {
    const k = s.keeps?.[id]; if (!k?.doors || !k.lord) continue;
    out.keeps[id] = { ...out.keeps[id], ...copy(k) };
  }
  return out;
}

const copy = k => ({ ...k, doors: Object.fromEntries(DOORS.map(d => [d, { ...k.doors[d] }])), lord: { ...k.lord }, raid: k.raid ? { ...k.raid } : null });
const withKeep = (state, id, k) => ({ ...state, keeps: { ...state.keeps, [id]: k } });
const no = (state, reason) => ({ ok: false, reason, state, events: [] });
const yes = (state, id, k, events) => ({ ok: true, state: withKeep(state, id, k), events });

// Is this keep that player's? PvE: whatever the players hold is everybody's. PvP: their syndicate's.
export function owns(k, who) {
  const o = k?.owner; if (!o) return false;
  return o.kind === 'players' ? !who?.raid : o.kind === 'syndicate' && !!who?.syndicate && String(o.id) === String(who.syndicate.id);
}
export const heldBy = (state, who) => KEEP_IDS.filter(id => owns(state?.keeps[id], who));
export const depthsOpen = (state, who) => heldBy(state, who).length === KEEP_IDS.length;
export function bonusFor(state, who) {
  const n = heldBy(state, who).length, b = RULES.bonus, r = v => Math.round(v * n * 1000) / 1000;
  return { keeps: n, damage: r(b.damage), health: r(b.health), lanyards: r(b.lanyards) };
}

export function canAttack(state, keep, who, now) {
  const k = state.keeps[keep]; if (!k) return { ok: false, reason: 'keep' };
  if (who?.raid) return k.raid && now >= k.raid.at ? { ok: true } : { ok: false, reason: 'raid' };
  if (owns(k, who)) return { ok: false, reason: k.owner.kind === 'players' ? 'held' : 'yours' };
  if (now < k.lockUntil) return { ok: false, reason: 'locked' };
  return { ok: true };
}

const amountOf = a => Math.max(0, Math.min(RULES.hitMax, Math.round(Number(a) || 0)));
export function hitDoor(state, keep, door, amount, who, now) {
  if (state.keeps[keep] && !DOORS.includes(door)) return no(state, 'door');
  const may = canAttack(state, keep, who, now); if (!may.ok) return no(state, may.reason);
  const was = state.keeps[keep];
  if (door === 'inner' && was.doors.gate.hp > 0) return no(state, 'gate');
  if (was.doors[door].hp <= 0) return no(state, 'broken');
  const k = copy(was), d = k.doors[door];
  d.hp = Math.max(0, d.hp - amountOf(amount)); k.touched = now;
  return yes(state, keep, k, [{ type: 'door', keep, door, hp: d.hp, max: d.max, broken: d.hp <= 0 }]);
}
export function hitLord(state, keep, amount, who, now) {
  const may = who?.raid ? { ok: false, reason: 'held' } : canAttack(state, keep, who, now); if (!may.ok) return no(state, may.reason);
  const was = state.keeps[keep];
  for (const d of DOORS) if (was.doors[d].hp > 0) return no(state, d);
  if (was.lord.hp <= 0) return no(state, 'dead');
  const k = copy(was);
  k.lord.hp = Math.max(0, k.lord.hp - amountOf(amount)); k.touched = now;
  return yes(state, keep, k, [{ type: 'lord', keep, hp: k.lord.hp, max: k.lord.max, dead: k.lord.hp <= 0 }]);
}
// Whoever calls this has stood at the flag for RULES.holdSecs. The doors start half mended, the lord's place is filled
// again (PvP: the steward), and nobody may attack for lockSecs. settle() then sets when the first warband comes.
export function takeKeep(state, keep, who, now) {
  const may = canAttack(state, keep, who, now); if (!may.ok) return no(state, may.reason);
  if (who?.raid) return no(state, 'raid');
  const was = state.keeps[keep], pvp = state.ruleset === 'pvp';
  for (const d of DOORS) if (was.doors[d].hp > 0) return no(state, d);
  if (was.lord.hp > 0) return no(state, 'lord');
  if (pvp && !who?.syndicate) return no(state, 'syndicate');
  const { id, name, tag, flag } = who?.syndicate || {}, owner = pvp ? { kind: 'syndicate', id, name, tag, flag } : { kind: 'players' };
  return yes(state, keep, held(owner, now), [{ type: 'taken', keep, owner, from: was.owner }]);
}
function held(owner, now) {
  const k = monsterKeep(now);
  for (const d of DOORS) k.doors[d].hp = Math.round(k.doors[d].max * RULES.rebuildPct);
  return { ...k, owner, lockUntil: now + secs(RULES.lockSecs), touched: now };
}
// One repair: RULES.repair.pct of the door. Its price and how often one player may do it (everySecs) are the caller's to keep.
export function repairDoor(state, keep, door, who, now) {
  const was = state.keeps[keep]; if (!was) return no(state, 'keep');
  if (!DOORS.includes(door)) return no(state, 'door');
  if (!owns(was, who)) return no(state, 'notyours');
  if (was.doors[door].hp >= was.doors[door].max) return no(state, 'whole');
  const k = copy(was), d = k.doors[door];
  d.hp = Math.min(d.max, d.hp + Math.round(d.max * RULES.repair.pct));
  return yes(state, keep, k, [{ type: 'repaired', keep, door, hp: d.hp, max: d.max }]);
}

// ---------- warbands (PvE, on keeps the players hold)
const waveOf = r => Math.min(RAID_WAVES, 1 + Math.floor((r.max - r.strength) * RAID_WAVES / r.max));
const raidEvent = (keep, r, phase) => ({ type: 'raid', keep, phase, id: r.id, at: r.at, until: r.until, strength: r.strength, wave: r.wave });
const raidAt = (keep, at) => ({ id: `${keep}:${at}`, at, until: at + secs(RULES.raidSecs), strength: RULES.raidStrength, max: RULES.raidStrength, wave: 0 });
export function hitRaid(state, keep, kills, now) {
  const was = state.keeps[keep]; if (!was) return no(state, 'keep');
  if (!was.raid || now < was.raid.at || now >= was.raid.until) return no(state, 'raid');
  const k = copy(was), r = k.raid, n = Math.max(0, Math.min(RAID_KILLS_MAX, Math.floor(Number(kills) || 0)));
  r.strength = Math.max(0, r.strength - n);
  if (!r.strength) { k.raid = null; k.nextRaid = null; return yes(state, keep, k, [{ type: 'raidOver', keep, id: r.id, won: true }]); }
  const wave = waveOf(r), next = r.wave > 0 && wave > r.wave; r.wave = Math.max(1, wave);
  return yes(state, keep, k, next ? [raidEvent(keep, r, 'wave')] : []);
}
// A warband right now, or after the usual warning (the debug panel and tests).
export function startRaid(state, keep, now, warning = false) {
  const was = state.keeps[keep]; if (!was) return no(state, 'keep');
  if (was.owner?.kind !== 'players') return no(state, 'notyours');
  const k = copy(was); k.raid = raidAt(keep, now + (warning ? secs(RULES.raidWarnSecs) : 0)); k.nextRaid = null;
  if (!warning) k.raid.wave = 1;
  return yes(state, keep, k, [raidEvent(keep, k.raid, warning ? 'warning' : 'start')]);
}

// What time does by itself. Call it as often as you like: the same state comes back when nothing was due.
// A warband always gives its full warning from the moment somebody looks (nobody online at the hour: it waits for you),
// and when its time is up and it has strength left, the keep is the monsters' again, whether or not anybody was there.
export function settle(state, now, rng = Math.random) {
  let out = state; const events = [];
  for (const id of KEEP_IDS) {
    const was = out.keeps[id]; let k = was;
    const edit = () => (k === was ? (k = copy(was)) : k);
    if (k.owner?.kind === 'players') {
      if (!k.raid && !k.nextRaid) edit().nextRaid = Math.max(now, k.lockUntil) + between(RULES.raidEvery, rng);
      if (!k.raid && now >= k.nextRaid - secs(RULES.raidWarnSecs)) {
        edit(); k.raid = raidAt(id, Math.max(k.nextRaid, now + secs(RULES.raidWarnSecs))); k.nextRaid = null;
        events.push(raidEvent(id, k.raid, 'warning'));
      }
      if (k.raid && !k.raid.wave && now >= k.raid.at) { edit(); k.raid.wave = 1; events.push(raidEvent(id, k.raid, 'start')); }
      if (k.raid && now >= k.raid.until) {
        const from = k.owner, raid = k.raid.id;
        k = monsterKeep(now);
        events.push({ type: 'raidOver', keep: id, id: raid, won: false }, { type: 'lost', keep: id, from });
      }
    } else if (k.touched && now - k.touched >= secs(RULES.resetSecs)) {
      // nobody was here for a while: a monster keep is whole again; in a syndicate's keep only the steward is (doors cost gold)
      const hurt = k.lord.hp < k.lord.max || (!k.owner && DOORS.some(d => k.doors[d].hp < k.doors[d].max));
      edit(); k.touched = 0; k.lord = full(k.lord.max); if (!k.owner) k.doors = wholeDoors();
      if (hurt) events.push({ type: 'reset', keep: id });
    }
    if (k !== was) out = withKeep(out, id, k);
  }
  return { state: out, events };
}

// ---------- straight to it (offline debug and the admin tool)
export function setOwner(state, keep, owner, now) {
  if (!KEEPS[keep]) return no(state, 'keep');
  const k = owner ? { ...held(owner, now), lockUntil: 0 } : monsterKeep(now);
  return yes(state, keep, k, [owner ? { type: 'taken', keep, owner, from: state.keeps[keep].owner } : { type: 'lost', keep, from: state.keeps[keep].owner }]);
}
export function setDoor(state, keep, door, hp) {
  const was = state.keeps[keep]; if (!was || !DOORS.includes(door)) return no(state, was ? 'door' : 'keep');
  const k = copy(was), d = k.doors[door]; d.hp = Math.max(0, Math.min(d.max, Math.round(hp)));
  return yes(state, keep, k, [{ type: 'door', keep, door, hp: d.hp, max: d.max, broken: d.hp <= 0 }]);
}
// Time stood still while nobody played (offline): every hour in the state moves on by `ms`.
export function shiftTimes(state, ms) {
  const on = t => (t ? t + ms : t);
  return { ...state, keeps: Object.fromEntries(Object.entries(state.keeps).map(([id, w]) => { const k = copy(w); k.since = on(k.since); k.lockUntil = on(k.lockUntil); k.touched = on(k.touched); k.nextRaid = on(k.nextRaid); if (k.raid) { k.raid.at = on(k.raid.at); k.raid.until = on(k.raid.until); } return [id, k]; })) };
}
