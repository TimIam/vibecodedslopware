// Professions on top of js/items.js: one primary at a time (switching throws the old skill away), any number of
// gathering secondaries (herbalism, mining, skinning, lumberjacking, farming, salvaging), recipes paid from the bag, crafted quality
// 94-101 (100-101 is yellow masterwork, 101 only at max skill). Pure: works on the character's bag.
import * as I from './items.js';
import * as Bag from './bag.js';

export const SECONDARY = I.SECONDARY;
export const PRIMARY = I.PRIMARY;
export function newProfessions(name) { return { ...I.newCrafter(name), known: [] }; }   // known: learned secondaries

export function learnSecondary(p, prof) { if (!SECONDARY.includes(prof)) return { ok: false, reason: 'not a gathering profession' }; if (!p.known.includes(prof)) p.known.push(prof); return { ok: true }; }
export function knows(p, prof) { return PRIMARY.includes(prof) ? p.primary === prof : p.known.includes(prof); }
// Switching primaries resets the skill: the caller confirms first (lostSkill tells the player what it costs).
export function choosePrimary(p, prof) {
  if (!PRIMARY.includes(prof)) return { ok: false, reason: 'not a primary profession' };
  const lostSkill = p.primary && p.primary !== prof ? p.primarySkill : 0;
  I.setPrimary(p, prof);
  return { ok: true, lostSkill };
}
export const switchCost = (p, prof) => (p.primary && p.primary !== prof ? p.primarySkill : 0);

// { id: qty } of everything stackable in the bag (mats and goods).
export function bagCounts(bag) {
  const c = {};
  for (const s of bag.slots) if (s && (s.type === 'mat' || s.type === 'good')) c[s.id] = (c[s.id] || 0) + (s.qty || 1);
  return c;
}
// Take qty of item id out of the bag, the smallest stacks first and the first slot of equals (as the server's
// take_stack does, so both bags are left with the same stacks). Returns how many were taken.
export function takeFromBag(bag, id, qty) {
  let left = qty;
  const own = bag.slots.map((s, i) => i).filter(i => { const s = bag.slots[i]; return s && s.id === id && (s.type === 'mat' || s.type === 'good'); })
    .sort((a, b) => (bag.slots[a].qty || 1) - (bag.slots[b].qty || 1) || a - b);
  for (const i of own) {
    if (left <= 0) break;
    const s = bag.slots[i], n = Math.min(left, s.qty || 1);
    s.qty = (s.qty || 1) - n; left -= n;
    if (s.qty <= 0) bag.slots[i] = null;
  }
  return qty - left;
}
export function recipesFor(p, prof = p.primary) { return prof && knows(p, prof) ? I.RECIPES.filter(r => r.profession === prof) : []; }   // prof: 'cooking' has recipes too
export function recipeState(p, recipe, counts) {
  const mats = recipe.mats.map(m => ({ ...m, name: I.MATERIALS[m.id]?.name || m.id, have: counts[m.id] || 0, vendor: I.MATERIALS[m.id]?.source === 'vendor' }));
  const skill = I.craftSkill(p, recipe.profession), skillOk = skill >= recipe.reqSkill;
  return { recipe, mats, skillOk, matsOk: mats.every(m => m.have >= m.qty), odds: I.isCooking(recipe) ? null : I.qualityOdds(skill, recipe.reqSkill, recipe.floor) };   // no quality on a dish
}

// Craft from the bag: checks skill and materials, rolls quality, takes the materials, returns the item.
export function craftFromBag(p, recipeId, bag, r, forClass) {
  const recipe = I.RECIPE[recipeId];
  if (!recipe) return { ok: false, reason: 'unknown recipe' };
  const counts = bagCounts(bag);
  if (!I.hasMats(recipe, counts)) return { ok: false, reason: 'missing materials' };
  const res = I.craft(recipe, p, r, { forClass });
  if (!res.ok) return res;
  for (const m of recipe.mats) takeFromBag(bag, m.id, m.qty);
  return { ...res, recipe, masterwork: res.quality >= 100 };
}

// Gathering a node (herbalism / mining) or skinning a corpse.
// mat: the node's own material (a wood or gem node yields that, the profession's other finds stay as extras).
export function gatherWith(p, prof, tier, r, { bonusChance = 0, mat = null } = {}) {
  if (!knows(p, prof)) return { ok: false, reason: `learn ${prof} first` };
  const res = I.gather(prof, { tier, skill: p.secondary[prof] || 0, rng: r, mat });
  if (!res.ok) return res;
  if (mat && I.MATERIALS[mat] && res.mats[0] && res.mats[0].id !== mat) { const q = res.mats[0].qty; res.mats = [I.makeMat(mat, I.MATERIALS[mat].use === 'gem' ? 1 : q), ...res.mats.slice(1).filter(m => m.id !== mat)]; }
  if (res.skillUp) p.secondary[prof] = Math.min(I.MAX_GATHER_SKILL, (p.secondary[prof] || 0) + 1);
  if (bonusChance && r() < bonusChance && res.mats[0]) res.mats.push(I.makeMat(res.mats[0].id, 1));   // Tuskling Truffle Snout
  return res;
}
// Fishing: one cast that was reeled in on the bite. water: 'river' or 'lake'.
export function catchWith(p, tier, water, r) {
  if (!knows(p, 'fishing')) return { ok: false, reason: 'learn Fishing first' };
  const res = I.catchFish({ tier, water, skill: p.secondary.fishing || 0, rng: r });
  if (res.ok && res.skillUp) p.secondary.fishing = Math.min(I.MAX_GATHER_SKILL, (p.secondary.fishing || 0) + 1);
  return res;
}
// Salvage one bag slot into parts.
export function salvageSlot(p, bag, idx, r) {
  if (!knows(p, 'salvaging')) return { ok: false, reason: 'learn salvaging first' };
  const it = bag.slots[idx];
  if (!it) return { ok: false, reason: 'empty slot' };
  const res = I.salvage(it, { skill: p.secondary.salvaging || 0, rng: r });
  if (!res.ok) return res;
  bag.slots[idx] = null;
  if (res.skillUp) p.secondary.salvaging = Math.min(I.MAX_GATHER_SKILL, (p.secondary.salvaging || 0) + 1);
  return { ...res, from: it };
}
// Mycology: identify the unidentified mushroom in one bag slot (the caller puts the real one back in the bag).
export function identifySlot(p, bag, idx, r) {
  if (!knows(p, 'mycology')) return { ok: false, reason: 'learn Mycology first' };
  const it = bag.slots[idx];
  if (!I.isUnidentified(it)) return { ok: false, reason: 'that is not an unidentified mushroom' };
  const res = I.identifyMushroom(it, { skill: p.secondary.mycology || 0, rng: r });
  if (!res.ok) return res;
  bag.slots[idx] = null;
  if (res.skillUp) p.secondary.mycology = Math.min(I.MAX_GATHER_SKILL, (p.secondary.mycology || 0) + 1);
  return { ...res, from: it };
}
// What this character's eye makes of an unidentified mushroom (theirs, or on someone's shelf).
export const mycoEye = (p, item) => I.mycoRead(item, p.secondary.mycology || 0, { mycologist: knows(p, 'mycology') });
// Vendor materials (thread, vials, flux, varnish) at their fair price.
export const SUPPLIES = Object.values(I.MATERIALS).filter(m => m.source === 'vendor');
export function qualityColor(q) { return q >= 100 ? '#ffd100' : I.RARITY[I.QUALITY[q]?.rarity]?.color || '#1eff00'; }
export const addMats = (bag, mats, give) => mats.map(m => ({ mat: m, ok: give ? give(m) : Bag.addItem(bag, m) }));
