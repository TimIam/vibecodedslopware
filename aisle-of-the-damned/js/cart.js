// Aisle of the Damned: the Cart Golem's basket. The Wrangler's golem is extra bag space while it is out and alive;
// when it dies, everything in it falls on the ground at its body. Pure rules here; js/game.js wires them in and
// js/ui-pet.js / main.js draw it (the Cart section of the bag window, the Cart button on the pet bar).
//
// What happens to what is in it:
//   alive        open: items move between bag and cart; loot that does not fit the bag goes in the cart (offline)
//   killed       every item spills as ground loot at the golem's body (anyone may pick it up; online the server
//                turns the cart into a corpse: aotd.spill_cart in 20261221140000_aotd_cart.sql)
//   through a door, a road to another zone or a respawn
//                the golem comes along, basket and all (game.js G.enter); it waits outside a duel
//   dismissed, logged out
//                nothing is lost: the items stay in the cart (saved with the character) and are there again on
//                the next Call the Cart. The cart is closed (no moves) until the golem is out again.
// A PvP death of the owner takes only the bag (js/bag.js resolveDeath); the cart is the golem's, not the owner's
// pockets, and only the golem's death spills it.
import * as Bag from './bag.js';

export const CART_SLOTS = 8;                 // the Wrangler's talents are text only for now; a +slots talent would go here
export const CART_CLASSES = ['wrangler'];
export const hasCart = cls => CART_CLASSES.includes(cls);

// shaped like a bag (slots + protected) so js/bag.js can stack into it
export function newCart(n = CART_SLOTS) { return { slots: new Array(n).fill(null), protected: [] }; }
export function cloneCart(c) {
  const out = newCart(Math.max(CART_SLOTS, c?.slots?.length || 0));
  (c?.slots || []).forEach((x, i) => { out.slots[i] = x ? { ...x } : null; });
  return out;
}
export const freeSlots = cart => cart.slots.filter(s => !s).length;
export const isEmpty = cart => !cart || cart.slots.every(s => !s);
/** Put an item in the cart, stacking like the bag. false (and item.qty = what is left) when it does not fit. */
export const add = (cart, item) => Bag.addItem(cart, item);

/** Move one slot between bag and cart (or within either). A swap when the target is taken, as the server's move_item. */
export function move(bag, cart, from, fromSlot, to, toSlot) {
  const A = from === 'cart' ? cart : bag, B = to === 'cart' ? cart : bag;
  if (!A?.slots || !B?.slots) return { ok: false, reason: 'no such container' };
  if (!(fromSlot >= 0 && fromSlot < A.slots.length) || !(toSlot >= 0 && toSlot < B.slots.length)) return { ok: false, reason: 'no such slot' };
  const a = A.slots[fromSlot];
  if (!a) return { ok: false, reason: 'nothing in that slot' };
  if (A === B && fromSlot === toSlot) return { ok: true };
  const b = B.slots[toSlot];
  B.slots[toSlot] = a; A.slots[fromSlot] = b || null;
  return { ok: true, swapped: !!b };
}
/** The first free slot of a container, or -1. */
export const firstFree = c => c.slots.indexOf(null);

/** Empty the cart: every item in it, for the ground (the golem died). */
export function spill(cart) {
  const out = cart.slots.filter(Boolean);
  cart.slots = cart.slots.map(() => null);
  return out;
}
