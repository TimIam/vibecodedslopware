// Aisle of the Damned: your home. Every character has a studio flat of their own in their race's capital, the
// village they start in (Tim, 2026-12-21: "every player should have their own starting spot on the map. one of the
// cheapest houses in the village that you spawn in, maybe even smaller. like a studio apartment. only room for 8
// shelves max. and you live in the upstairs part. the living situation should have a chest for your items. like a
// bank in WOW").
//
//   downstairs  a studio shop, smaller than the cheapest stall (8 x 8 cells, a stall is 10 x 9 or more) with room
//               for HOME.maxFixtures (8) fixtures. It is a real property (tier 'studio'): owned by you, free of rent
//               and tax, never for sale or to let. A new character's store opens in it (one shelf and the till).
//               Rent or buy a bigger building and the store can move out; the studio then stands empty and the
//               store can move back with "Move my store here".
//   upstairs    the loft you live in (G.mode 'loft'): a bed and the bank chest, up the stairs from the shop (or
//               straight up from the door when your store is elsewhere).
//   the chest   a WoW-style bank: HOME.bankSlots (28) slots of your own that keep what you put in them, items moved
//               in and out by drag or click, only at the chest. It is the server's 'bank' item container
//               (aotd.items, 80 slots, which the server already used as overflow when the bag is full): the chest
//               shows its first 28 slots, and anything the server overflowed into the rest shows below them, to be
//               taken out.
//
// Every studio is one building on the map: the Studio Flats door on each capital's plaza (FLATS_DOOR, next to the
// plaza's store sign; the server's door for it is that sign's room gate, FLATS_GATE). Behind it each character has a
// flat of their own: its property id is studioId(), one per character, made by the server's aotd.grant_home
// (supabase/migrations/20261221180000_aotd_starter_home.sql) and by js/net.js offline. js/city.js plotById knows
// these ids (studioPlot).
//
// Pure rules, no DOM.
import { PLAZA_R } from './scale.js';
import * as W from './world.js';

export const HOME = {
  tier: 'studio', name: 'Studio flat', grid: [8, 8], maxFixtures: 8, bankSlots: 28,
  price: 1, rentDay: 1,        // the property rows need a price and a rent; a studio is never sold, let or taxed
  stairs: [7, 0],              // the cell at the foot of the stairs up to the loft (the shop's back right corner, kept clear)
  range: 12,                   // the chest opens for a character last seen within this many metres of the Studio Flats door
};
// The capitals, in the order the studio ids number them (js/world.js RACES: hearthfolk 0 ... glimmerfae 4).
export const HOME_CITIES = W.RACES.map(r => r.city);
export const homeCityOf = race => W.RACE[race]?.city || null;
export const homeZoneOf = race => W.RACE[race]?.startZone || null;
// Where the Studio Flats door stands in a capital's zone (the capital is centred on its plaza at 0, 0): beside the
// plaza's store sign (js/zone.js, the 'stall' npc at 0, -PLAZA_R * 0.8), whose room gate the server checks.
export const FLATS_DOOR = [3.2, -(PLAZA_R * 0.8 + 0.4)];
export const FLATS_GATE = 'stall';
export const FLATS_NAME = 'The Studio Flats';

const hexOf = id => String(id || '').toLowerCase().replace(/[^0-9a-z]/g, '').slice(0, 32);
/** A character's studio property id: 'home' + the capital's number + '_' + the character id without dashes. */
export function studioId(cityOrRace, charId) {
  const city = HOME_CITIES.includes(cityOrRace) ? cityOrRace : homeCityOf(cityOrRace);
  const k = HOME_CITIES.indexOf(city), hex = hexOf(charId);
  return k >= 0 && hex ? `home${k}_${hex}` : null;
}
export const isStudio = id => typeof id === 'string' && /^home[0-9]_[0-9a-z]{1,32}$/.test(id);
export const studioCity = id => (isStudio(id) ? HOME_CITIES[+id[4]] || null : null);

// ---- the loft upstairs: a small room in shop cells (js/shop-view.js draws it with the shop room's walls) -------------
// The stairs come up at the front (the room's "door"); the bed against the back wall, the chest on the right.
export const LOFT = { w: 8, d: 6, door: 4, chest: [6, 1], bed: [1, 1], beds: [[1, 1], [2, 1], [1, 2], [2, 2]], desk: [4, 0], plant: [7, 4] };
/** The cells of the loft nobody can stand on (the bed, the chest, the desk). */
export function loftBlocked() {
  const s = new Set(LOFT.beds.map(([x, z]) => x + ',' + z));
  for (const c of [LOFT.chest, LOFT.desk, LOFT.plant]) s.add(c.join(','));
  return s;
}

// ---- the bank chest ------------------------------------------------------------------------------------------------
// Shaped like a bag (slots + protected) so js/bag.js can stack into it. Slots past HOME.bankSlots are the server's
// overflow: items may come out of them, nothing new goes in.
export function newBank(n = HOME.bankSlots) { return { slots: new Array(n).fill(null), protected: [] }; }
export function cloneBank(b) {
  const out = newBank(Math.max(HOME.bankSlots, b?.slots?.length || 0));
  (b?.slots || []).forEach((x, i) => { out.slots[i] = x ? { ...x } : null; });
  return out;
}
export const bankUsed = b => (b?.slots || []).filter(Boolean).length;
/** The first free slot of the chest's own slots, or -1. */
export const bankFree = b => { for (let i = 0; i < HOME.bankSlots; i++) if (!b.slots[i]) return i; return -1; };
/**
 * Move one slot between bag and bank (or within either): a swap when the target is taken, as the server's move_item.
 * Into the bank only its own HOME.bankSlots slots (an overflow slot only gives).
 */
export function bankMove(bag, bank, from, fromSlot, to, toSlot) {
  const A = from === 'bank' ? bank : bag, B = to === 'bank' ? bank : bag;
  if (!A?.slots || !B?.slots) return { ok: false, reason: 'no such container' };
  const limit = to === 'bank' ? Math.min(HOME.bankSlots, B.slots.length) : B.slots.length;
  if (!(fromSlot >= 0 && fromSlot < A.slots.length) || !(toSlot >= 0 && toSlot < limit)) return { ok: false, reason: 'no such slot' };
  const a = A.slots[fromSlot];
  if (!a) return { ok: false, reason: 'nothing in that slot' };
  if (A === B && fromSlot === toSlot) return { ok: true };
  const b = B.slots[toSlot];
  B.slots[toSlot] = a; A.slots[fromSlot] = b || null;
  return { ok: true, swapped: !!b };
}
/** Is a last-known position at home (the Studio Flats door of the character's capital)? pos: { zone, x, z }. */
export function atHome(race, pos) {
  if (!pos || pos.zone !== homeZoneOf(race)) return false;
  return Math.hypot(pos.x - FLATS_DOOR[0], pos.z - FLATS_DOOR[1]) <= HOME.range;
}
