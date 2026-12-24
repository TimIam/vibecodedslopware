// Aisle of the Damned: the words on farm goods and on wood, and how the craft window sorts supplies and dishes.
//   goodsLines(it)            the tooltip of a crop, seed, sapling, log, milk, wool, compost, hay, lead or wool blanket; null for the rest
//   supplyText(id)            what a supplier's thing is for, in a few words
//   suppliesHtml(list, UI)    the supplies, grouped; vendorGroups(rows) sorts a supplier's counter the same way
//   dishHeads(recipes, row)   the cooking list with a heading for each kind of dish
//   tradeNote(recipe)         what a Trade Order says under its materials
// Numbers come from js/farming.js. No DOM: tools/goods.test.mjs reads these in node.
import * as I from './items.js';
import { FARM, PLANTS, growMs, regrowMs, isFeed } from './farming.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** '20 minutes', '1 hour 20 minutes', '4 hours' */
export function span(ms) {
  const m = Math.round(ms / 60e3), h = Math.floor(m / 60), r = m % 60, n = (x, w) => `${x} ${w}${x === 1 ? '' : 's'}`;
  return [h && n(h, 'hour'), (r || !h) && n(r, 'minute')].filter(Boolean).join(' ');
}
const range = ([a, b]) => (a === b ? `${a}` : `${a} to ${b}`);
const nameOf = id => I.MATERIALS[id]?.name || id;
const list = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
const usedIn = id => I.RECIPES.filter(r => r.mats.some(m => m.id === id));
const cooksInto = id => { const n = usedIn(id).filter(r => r.output.kind === 'dish').map(r => r.name); return n.length ? [{ text: `Cooks into: ${n.join(', ')}`, color: '#9eff9e' }] : []; };
const animal = made => Object.values(FARM.animals).find(a => a.makes === made);
const needs = req => (req ? `Farming ${req}` : 'any Farming skill');

// where it goes in the ground, what it takes and what comes of it, in one line
function planting(id) {
  const p = PLANTS[id]; if (!p) return [];
  if (p.kind === 'tree') return [{ text: `Plant it in a tree hole in your yard: ${needs(p.req)}, first fruit after ${span(growMs(p))}, then again every ${span(regrowMs(p))}.` }];
  const y = FARM.yield[p.kind], what = p.kind === 'root' ? 'back' : nameOf(p.gives) + (p.kind === 'crop' && !/corn$/i.test(p.gives) ? 's' : '');
  return [{ text: `Plant it in a bed in your yard: ${needs(p.req)}, ripe in ${span(growMs(p))}, gives ${range(y)} ${what}.` }];
}
const feedLine = id => (isFeed(id) && id !== 'hay_bale' ? [{ text: `Feeds a cow or a sheep for ${FARM.feedHours} hours.`, cls: 'dim' }] : []);
const KIND = { root: 'Root', crop: 'Crop', fruit: 'Fruit', seed: 'Seeds', herbseed: 'Herb seeds', sapling: 'Sapling' };
const SHELF = 'Shoppers buy it from a shelf or a produce bin.';
const WORDS = {
  farm_milk: () => ['From a cow', [{ text: 'Goes in every crumble and cobbler. Shoppers buy it from a fridge or a shelf.' }, ...cooksInto('farm_milk')]],
  farm_wool: () => ['From a sheep', [{ text: `A tailor weaves ${I.RECIPE['tailor:wool_blanket:4'].mats[0].qty} of these into a Wool Blanket. Shoppers buy it from a shelf.` }]],
  farm_compost: () => ['From the pasture', [{ text: `Dig it into a bed or under a tree: ${FARM.compostBonus} more from the next harvest.` }]],
  hay_bale: () => ['Animal feed', [{ text: `Feeds a cow or a sheep for ${FARM.feedHours} hours. A fed cow gives milk every ${FARM.animals.cow.hours} hours, a fed sheep wool every ${FARM.animals.sheep.hours}.` }, { text: 'Any root or crop does the same job.', cls: 'dim' }]],
  livestock_lead: () => ['For catching animals', [{ text: 'Walk up to a calm cow or sheep in Furrowfield or Millbrook Downs and lead it home to your yard. Each catch uses one lead.' }]],
  trade_wool_blanket: () => ['Trade goods, made by a tailor', [{ text: `Any vendor pays its full ${I.MATERIALS.trade_wool_blanket.fair}g. No shelf needed.` }]],
};
const isWood = m => m?.source === 'lumberjacking';
export const isGoods = id => !!I.MATERIALS[id] && (id in WORDS || !!PLANTS[id] || isWood(I.MATERIALS[id]) || I.MATERIALS[id].source === 'farming');

export function goodsLines(it) {
  const id = it.id, m = I.MATERIALS[id]; if (!isGoods(id)) return null;
  const head = { text: it.name + ((it.qty || 1) > 1 ? ` x${it.qty}` : ''), color: '#fff' };
  if (WORDS[id]) { const [sub, body] = WORDS[id](); return [head, { text: sub, color: '#ccc' }, ...body]; }
  if (isWood(m)) {
    const by = [...new Set(usedIn(id).map(r => I.PROFESSIONS[r.profession].name.toLowerCase()))], req = I.gatherSkill(m.tier);
    return [head, { text: `Wood · tier ${m.tier}`, color: '#ccc' }, { text: `Chopped from trees with ${req ? `Lumberjacking ${req}` : 'any Lumberjacking skill'}.${by.length ? ` Used by the ${list(by)}.` : ''}` }];
  }
  const sub = { text: `${KIND[m.use] || 'Produce'} · tier ${m.tier}`, color: '#ccc' };
  if (m.use === 'fruit') { const p = Object.values(PLANTS).find(x => x.gives === id); return [head, sub, { text: `${SHELF} Grows on your own tree from ${/^[aeiou]/i.test(nameOf(p.item)) ? 'an' : 'a'} ${nameOf(p.item)}.` }, ...cooksInto(id)]; }
  if (m.use === 'crop') { const p = Object.values(PLANTS).find(x => x.gives === id); return [head, sub, { text: `${SHELF} Grows at home from ${nameOf(p.item)}.` }, ...feedLine(id), ...cooksInto(id)]; }
  return [head, sub, ...planting(id), ...feedLine(id), ...cooksInto(id)];
}

// ---------------------------------------------------------------- supplies, by who needs them
export const SUPPLY_GROUPS = [
  ['craft', 'Workshop', 'Thread, vials, flux and varnish for the primary crafts.', m => !['pantry', 'feed', 'lead', 'stock'].includes(m.use)],
  ['kitchen', 'Kitchen', 'Salt, oil and flour for cooking.', m => m.use === 'pantry'],
  ['farm', 'Farm', 'Hay feeds a cow or a sheep for a day. A lead walks a wild one home.', m => m.use === 'feed' || m.use === 'lead'],
  ['stock', 'Trade stock', 'For Trade Orders: crafted into a crate, any vendor buys it back.', m => m.use === 'stock'],
];
const groupOf = m => SUPPLY_GROUPS.find(g => g[3](m));
const SUPPLY = { hay_bale: 'Feeds a cow or sheep for a day', livestock_lead: 'Leads one wild animal home', pantry: 'For cooking', stock: 'For Trade Orders' };
export const supplyText = id => SUPPLY[id] || SUPPLY[I.MATERIALS[id]?.use] || (isGoods(id) ? KIND[I.MATERIALS[id].use] || 'Farm goods' : 'Crafting material');
export function suppliesHtml(items, UI, first = null) {
  const groups = SUPPLY_GROUPS.map(g => [g, items.filter(m => groupOf(m) === g)]).filter(([, l]) => l.length);
  if (first) groups.sort((a, b) => (b[0][0] === first) - (a[0][0] === first));        // the kitchen leads on the cooking page
  return groups.map(([[id, name, text], l]) => `<div class="supgroup" data-supplies="${id}"><p><b>${name}</b> ${text}</p><div class="supplies">${l.map(m => `<button data-buy="${m.id}" title="${esc(supplyText(m.id))}"><i>${UI.itemIcon({ type: 'mat', id: m.id }, { source: 'vendor' })}</i>${esc(m.name)} ${UI.coins(m.fair)}</button>`).join('')}</div></div>`).join('');
}

/** A supplier's counter in the same groups: the rows sorted, the first of each with `head`. Any other merchant's rows come back as they are. */
export function vendorGroups(rows) {
  if (!rows.length || !rows.every(r => I.MATERIALS[r.item.id]?.source === 'vendor')) return rows;
  return SUPPLY_GROUPS.flatMap(g => rows.filter(r => groupOf(I.MATERIALS[r.item.id]) === g).map((r, i) => (i ? r : { ...r, head: { name: g[1], text: g[2] } })));
}

// ---------------------------------------------------------------- the cooking list
const DISH_HEAD = { stew: 'Stews', fry: 'From the pan', soup: 'Soups', pie: 'Pies', supper: 'Suppers', roast: 'Roasts', crumble: 'Crumbles and puddings', feast: 'Feasts' };
export function dishHeads(recipes, row) {
  const by = new Map([...Object.keys(I.DISH_KINDS).map(k => [k, []]), ['trade', []]]);
  for (const r of recipes) by.get(r.trade ? 'trade' : I.DISHES[r.output.id].dish)?.push(r);
  return [...by].filter(([, l]) => l.length).map(([k, l]) => `<h5 class="dishkind">${k === 'trade' ? 'Trade Orders' : DISH_HEAD[k] || k}</h5>${l.map(row).join('')}`).join('');
}

export function tradeNote(r, xp) {
  const got = I.MATERIALS[r.output.id].fair, more = I.tradeProfit(r), own = r.mats.filter(m => I.MATERIALS[m.id].source !== 'vendor');
  const where = own.length ? `The ${list(own.map(m => nameOf(m.id).toLowerCase()))} comes from your own sheep or another player's shelf` : 'Buy the supplies from any supplier';
  return `<p class="trade-note">${own.length ? 'Trade goods' : 'Trade Order'}: any vendor buys the ${own.length ? 'finished piece' : 'crate back'} for <b>${got}g</b>, ${more}g more than its ${own.length ? 'materials are worth' : 'supplies cost'}. ${where}; each one takes ${I.TRADE.secs} s and pays ${xp} XP.</p>`;
}
