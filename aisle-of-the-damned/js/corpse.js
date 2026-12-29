// Corpse runs. Pure rules, no DOM: what a death leaves behind and who may take it back.
//
// Any death outside a practice duel (a monster, a world boss, a player) leaves your body where you fell. Everything
// in the bag outside the protected slots (and the Bag of Holding On's goods slot) goes into it; you keep those and
// everything you wear, and you wake at the zone's town (its plaza or hub) or outside the dungeon you died in.
//
//   PvE: only you can loot your body. It waits CORPSE.pveSecs; after that what is still in it goes to your bank,
//        the Counting House's Lost and Found, never into the void.
//   PvP: anyone can loot it, you included, all at once (no killer head start: the race is the point). It lasts
//        CORPSE.pvpSecs, then it rots away with whatever is still in it.
//   Dying again before you are back: every death leaves its own body with its own clock. The old one keeps its
//        items where it lies; the newest is the one the death card, the compass and the map point at first.
//
// Online the server owns all of it (supabase/migrations/20261221170000_aotd_corpse_run.sql: report_death,
// loot_corpse, list_corpses, the sweep to the bank); offline game.js keeps the same rules on G.char.bodies with
// these functions, and js/net.js's offline world mirrors the SQL with them too.

import { lookId } from './siege/art/gear/index.js';

export const CORPSE = Object.freeze({
  pveSecs: 30 * 60,          // a PvE body waits half an hour, then goes to the Lost and Found
  pvpSecs: 30 * 60,          // a PvP body lasts half an hour, then it is gone
  recoverRange: 3,           // metres from the body to recover it (the server allows a little more: lag)
  serverRange: 8,
  reportSecs: 10,            // the server takes one death report per character this often
  pvpDriftM: 80,             // PvP: a reported death spot this far from the server's own position is not believed
});

// The ruleset a body follows: PvE bodies are their owner's alone.
export const ownerOnly = ruleset => ruleset !== 'pvp';
export const lifeSecs = ruleset => (ruleset === 'pvp' ? CORPSE.pvpSecs : CORPSE.pveSecs);

// A new body. at: wall-clock ms (bodies outlive a logout). id: the server's, or a local one.
// look: what the character was when it fell (lookOf), face: which way it stood. main.js draws the body from them.
export function makeBody({ id, owner, ownerName, ruleset, zone, x, z, items, at = Date.now(), killer = null, look = null, face = null }) {
  return { id, owner, ownerName: ownerName || owner, ruleset, zone, x, z, items: items.map(it => ({ ...it })),
    at, until: at + lifeSecs(ruleset) * 1000, killer, look, face };
}

// The class, the race and what is worn, as chars.js draws them; the numbers on the gear are nobody's business here.
export function lookOf({ cls, race, equip = {}, bag = false }) {
  const gear = {};
  for (const [slot, it] of Object.entries(equip)) if (it) gear[slot] = { base: it.base, rarity: it.rarity, level: it.level, ...(it.legendary ? { legendary: it.legendary } : lookId(it) ? { art: lookId(it) } : {}) };
  return { cls, race, gear, bag: !!bag };
}
// The server's (corpse_json 'look'). No gear listed (a body from before it was written down): null = the class's kit.
export function lookFromNet(l, legendaryId = () => null) {
  if (!l?.class) return null;
  const gear = l.gear && typeof l.gear === 'object' ? {} : null;
  for (const [slot, it] of Object.entries(l.gear || {})) { const id = it.name && legendaryId(it.name), art = !id && lookId(it); gear[slot] = { base: it.base, rarity: it.rarity, level: it.level, ...(id ? { legendary: id } : art ? { art } : {}) }; }
  return { cls: l.class, race: l.race, gear, bag: !!l.bag };
}

// Why `looter` may not loot `body` now, or null when they may.
export function cannotLoot(body, looter, now = Date.now()) {
  if (!body || now >= body.until) return 'that body is gone';
  if (ownerOnly(body.ruleset) && looter !== body.owner) return `only ${body.ownerName} can recover this body`;
  return null;
}

// Take what fits from a body into a bag (Bag.addItem-like `put(item) -> bool`). Returns the items taken; what did
// not fit stays in the body.
export function recover(body, put) {
  const taken = [], left = [];
  for (const it of body.items) (put(it) ? taken : left).push(it);
  body.items = left;
  return taken;
}

// Bodies whose time is up: PvE ones hand their items to the Lost and Found, PvP ones are gone.
// Returns { live, toBank, lost } (bodies with nothing left in them are dropped too).
export function expire(bodies, now = Date.now()) {
  const live = [], toBank = [], lost = [];
  for (const b of bodies) {
    if (!b.items.length) continue;
    if (now < b.until) { live.push(b); continue; }
    (ownerOnly(b.ruleset) ? toBank : lost).push(...b.items);
  }
  return { live, toBank, lost };
}

// The one to point at: the newest of yours in this zone, else the newest of yours anywhere.
export function pointAt(bodies, owner, zone) {
  const mine = bodies.filter(b => b.owner === owner && b.items.length).sort((a, b) => b.at - a.at);
  return mine.find(b => b.zone === zone) || mine[0] || null;
}

// "29:41" for a body's time left.
export function clock(body, now = Date.now()) {
  const s = Math.max(0, Math.ceil((body.until - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
