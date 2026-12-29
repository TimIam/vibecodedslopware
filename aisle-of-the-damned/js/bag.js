// The 50-slot bag with up to 6 protected slots (the Bag of Saving). Pure data, no DOM.
// A protected slot keeps its item through a death; everything else in the bag stays in your body (js/corpse.js).
// Equipped gear is never in the bag, so it is never looted.

import { STACK_MAX, fairPrice, isUnidentified, isDish } from './items.js';
import { ECON } from './economy.js';

export const BAG_SIZE = 50;              // was 25 (Tim, 2026-12-29: "double bag size"); the server's is aotd.bag_slots
export const BAG_SIZE_HOLDING_ON = 52;   // the Bag of Holding On (js/story.js leg_bag_holding_on)
export const MAX_PROTECTED = 6;
export const STACK = STACK_MAX.good;   // goods and materials stack to the same size (items.js owns the number)

export const stacks = it => it && (it.type === 'good' || it.type === 'mat');
export const merges = it => stacks(it) || isDish(it);   // what tops up a stack in the bag: a dish has no quality of its own, unlike a potion

export function newBag() { return { slots: new Array(BAG_SIZE).fill(null), protected: [] }; }

// The Bag of Holding On: 52 slots, and a seventh lock (bag.goodsSlot) that only protects goods and materials.
// maxProtected marks a bag that has it (7); bag.protected is always the six ordinary locks, as the server keeps them.
export function cloneBag(b) { return { slots: b.slots.map(x => (x ? { ...x } : null)), protected: [...b.protected], ...(b.maxProtected ? { maxProtected: b.maxProtected } : {}), ...(b.goodsSlot != null ? { goodsSlot: b.goodsSlot } : {}), ...(b.size ? { size: b.size } : {}) }; }
// A bag saved when bags were smaller gets the slots it lacks.
export function grow(bag) { delete bag.size; while (bag.slots.length < BAG_SIZE) bag.slots.push(null); return bag; }
export const sizeOf = bag => bag.slots.length;
export const hasHoldingOn = bag => (bag.maxProtected || MAX_PROTECTED) > MAX_PROTECTED;
// Turn a bag into the Bag of Holding On (idempotent): two more slots and the seventh lock.
export function upgradeToHoldingOn(bag) {
  while ((bag.size || bag.slots.length) < BAG_SIZE_HOLDING_ON) if (bag.size) bag.slots.splice(bag.size++, 0, null); else bag.slots.push(null);
  bag.maxProtected = MAX_PROTECTED + 1;
  return bag;
}

export function isProtected(bag, i) {
  return bag.protected.includes(i) || (bag.goodsSlot === i && (!bag.slots[i] || stacks(bag.slots[i])));
}
// What the seventh lock is actually protecting right now: the stack in it if it is goods or materials, else null
// (gear, a legendary or a potion parked there is not protected).
export function goodsSlotHolds(bag) { const it = bag.goodsSlot != null ? bag.slots[bag.goodsSlot] : null; return stacks(it) ? it : null; }
export const stackValue = it => (!it ? 0 : it.type === 'mat' ? fairPrice(it) : (it.fair || 0) * (it.qty || 1));

// Toggle the lock on slot i. Returns { ok, reason, locked, goods }. With six locks set, a Bag of Holding On
// takes a seventh on a slot that is empty or holds goods or materials.
export function toggleProtect(bag, i) {
  if (i < 0 || i >= (bag.size || bag.slots.length)) return { ok: false, reason: 'no such slot' };
  if (bag.goodsSlot === i) { delete bag.goodsSlot; return { ok: true, locked: false, goods: true }; }
  const k = bag.protected.indexOf(i);
  if (k >= 0) { bag.protected.splice(k, 1); return { ok: true, locked: false }; }
  if (bag.protected.length >= MAX_PROTECTED) {
    if (!hasHoldingOn(bag)) return { ok: false, reason: `only ${MAX_PROTECTED} slots can be protected` };
    if (bag.goodsSlot != null) return { ok: false, reason: `only ${MAX_PROTECTED + 1} slots can be protected` };
    const it = bag.slots[i];
    if (it && !stacks(it)) return { ok: false, reason: 'the seventh lock only holds goods and materials' };
    bag.goodsSlot = i;
    return { ok: true, locked: true, goods: true };
  }
  bag.protected.push(i);
  bag.protected.sort((a, b) => a - b);
  return { ok: true, locked: true };
}

// Loot the server has no room for yet lies past the bag's own slots (bag.size, set by a sync), in sight until there is room:
// it was hidden once, and things seemed to pop in and out of a full bag (Tim, 2026-12-29).
export const waiting = bag => (bag.size ? bag.slots.slice(bag.size).filter(Boolean).length : 0);
export function overflow(bag, item) { bag.size ||= bag.slots.length; bag.slots.push(item); }
export function freeSlots(bag) { return Math.max(0, bag.slots.slice(0, bag.size || undefined).filter(s => !s).length - waiting(bag)); }
export const firstFree = bag => (freeSlots(bag) > 0 ? bag.slots.indexOf(null) : -1);      // a slot that comes free is for what waits

// Add an item: goods stack onto a slot of the same good first. Returns true if it all fit.
// An unidentified mushroom never stacks: each one hides its own kind (items.js Mycology).
export function addItem(bag, item) {
  if (merges(item) && !isUnidentified(item)) {
    let left = item.qty || 1;
    for (const s of bag.slots) {
      if (left <= 0) break;
      if (s && s.type === item.type && s.id === item.id && s.qty < STACK && (s.lootedBy || null) === (item.lootedBy || null)) {   // looted and bought stacks stay apart
        const n = Math.min(left, STACK - s.qty); s.qty += n; left -= n;
      }
    }
    while (left > 0) {
      const i = firstFree(bag);
      if (i < 0) { item.qty = left; return false; }
      const n = Math.min(left, STACK);
      bag.slots[i] = { ...item, qty: n, uid: item.uid + (left !== (item.qty || 1) ? '_' + left : '') };
      left -= n;
    }
    return true;
  }
  const i = firstFree(bag);
  if (i < 0) return false;
  bag.slots[i] = { ...item };
  return true;
}

// Potions can come in stacks but do not qualify for the goods-only lock or merge across potencies.
export function takeFrom(bag, i, n = 1) {
  const s = bag.slots[i];
  if (!s) return null;
  if ((stacks(s) || s.type === 'consumable') && s.qty > n) { s.qty -= n; return { ...s, qty: n }; }
  bag.slots[i] = null;
  return s;
}

export function moveSlot(bag, from, to) {
  if (from === to) return;
  const a = bag.slots[from], b = bag.slots[to];
  bag.slots[to] = a; bag.slots[from] = b;
}

export function countItems(bag) { return bag.slots.reduce((n, s) => n + (s ? (s.qty || 1) : 0), 0); }

// PvP death: split the bag. kept = a bag with only the protected slots, dropped = the loot list, insured = the
// stack the Bag of Holding On's seventh lock saved (goods or materials only; anything else in it drops).
export function splitOnDeath(bag) {
  const kept = newBag();
  kept.slots = new Array(bag.slots.length).fill(null);
  kept.protected = [...bag.protected];
  if (bag.maxProtected) kept.maxProtected = bag.maxProtected;
  if (bag.goodsSlot != null) kept.goodsSlot = bag.goodsSlot;
  const dropped = [], insured = goodsSlotHolds(bag);
  bag.slots.forEach((s, i) => {
    if (!s) return;
    if (bag.protected.includes(i) || (i === bag.goodsSlot && insured)) kept.slots[i] = { ...s };
    else dropped.push({ ...s });
  });
  return { kept, dropped, insured: insured ? { ...insured } : null };
}

// Any death (js/corpse.js): take everything outside the protected slots (and the goods slot's stack) out of the
// bag, in place, and return it. The very same item objects move, so a server id that lands on one later (a loot
// claim still in flight) is on the body's copy too.
export function dropOnDeath(bag) {
  const insured = goodsSlotHolds(bag), dropped = [];
  bag.slots.forEach((s, i) => {
    if (!s || bag.protected.includes(i) || (i === bag.goodsSlot && insured)) return;
    dropped.push(s); bag.slots[i] = null;
  });
  return dropped;
}

// What the killer takes, by server rules (the practice duel's rival, and what a PvP kill hands the killer).
// Since corpse runs (js/corpse.js) a death to anything else still empties the bag into your body, not to the killer.
// Death outcome by server rules. PvE: keep everything. PvP killed by a player: lose the unprotected items to them.
// bounty: what the NPC insurer pays the killer for the stack a Bag of Holding On kept from them (economy.js).
export function resolveDeath(bag, { pvp, killerIsPlayer }) {
  if (!pvp || !killerIsPlayer) return { bag: cloneBag(bag), lost: [], bounty: 0 };
  const { kept, dropped, insured } = splitOnDeath(bag);
  return { bag: kept, lost: dropped, insured, bounty: insured ? Math.max(1, Math.round(stackValue(insured) * ECON.bounty)) : 0 };
}
