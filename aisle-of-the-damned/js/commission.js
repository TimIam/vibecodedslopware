// Aisle of the Damned: crafting orders. Agents (computer players, js/agents.js) want things that a player's profession makes and
// pay for them. This file is what they want, what they pay and the limits: pure rules, no DOM, no clock. The live server
// works the same out by itself (supabase/migrations/20261229210000_aotd_commissions.sql: commission_order, commission_take,
// commission_deliver) and believes nothing a client says; offline js/net.js runs this file. tools/backend-commission.mjs
// plays both and compares them, so a change here needs a new migration. (js/orders.js is something else: orders to your group.)
//
// Every profession with recipes has a row of slots, from three a beginner can fill up to its best recipes. What stands in a slot
// is drawn from (server, profession, slot, turn) alone; a turn is SPAN seconds and each slot's starts at its own hour. An order
// is each character's own: somebody else filling it takes nothing from you. Which agent asks is js/commission-play.js's
// pick (one whose class and level the thing fits): the server only knows that there are agents about.
import * as I from './items.js';
import { MAX_LEVEL, xpToLevel, questFade } from './world.js';
import { hash } from './agent-trade.js';

export const COMMISSION = {
  span: 28800, hold: 86400,                        // seconds an order stands; seconds it is yours once you take it
  open: 5, soon: 45,                               // how many you can have at once; how far above your skill you may take one
  worth: 60, hand: (l, gear) => 3 + (gear ? l : 3 * l), best: 2,      // pay: the materials at fair, this percent of the thing's fair price, and so much a craft (potions and meals are worth little and take as long); a better piece pays more, up to this many times the order's pay
  fine: 35, tip: 15, tipPay: 20,                   // percent: orders for a rare piece (from the fourth slot), orders with a tip, the tip
  orders: skill => 6 + Math.floor(skill / 100), gold: l => 300 + 250 * l,      // a character's day (UTC). The last order of the day is paid whole
  xp: 15,                                          // percent of your level, less for work far below you (world.js questFade)
};
export const PROFS = [...I.PRIMARY, 'cooking'];
const CRAFT = [0, 0, 0, 45, 90, 135, 180, 225, 270, 315, 360].map(s => [s, s]);
const COOK = [[0, 0], [5, 15], [5, 15], [20, 45], [60, 75], [80, 105], [120, 135], [140, 165], [180, 225], [240, 285], [240, 285]];
/** The skill each slot of a profession asks for: [[from, to]]. */
export const slotsOf = prof => (prof === 'cooking' ? COOK : CRAFT);
export const SLOTS = CRAFT.length;
const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0), KINDS = { gear: 'gear', consumable: 'consumable', dish: 'consumable' };
export const matCost = r => r.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0);

const pools = new Map();
function pool(prof, slot) {      // slots that ask for the same skill share the recipes out, so they never want the same thing
  const k = prof + slot; if (pools.has(k)) return pools.get(k);
  const all = slotsOf(prof), [lo, hi] = all[slot], same = all.map((s, i) => i).filter(i => all[i][0] === lo && all[i][1] === hi), at = same.indexOf(slot);
  const l = I.RECIPES.filter(r => r.profession === prof && KINDS[r.output.kind] && r.reqSkill >= lo && r.reqSkill <= hi).sort((a, b) => byId(a.id, b.id)).filter((_, i) => i % same.length === at);
  pools.set(k, l); return l;
}
const shift = (server, prof, slot) => hash(`${server}|${prof}|${slot}|shift`) % COMMISSION.span;
export const turnAt = (server, prof, slot, secs) => Math.floor((Math.floor(secs) + shift(server, prof, slot)) / COMMISSION.span);

/** What things are worth: { kind, def, base, level, rarity, quality, stats, qty } at fair price, as aotd.fair_value has it. */
export function worthOf(it) {
  if (it.kind === 'gear') return I.fairPrice({ type: 'gear', base: it.base, level: it.level, rarity: it.rarity, quality: it.quality, stats: it.stats || {} });
  if (I.DISHES[it.def]) return I.DISHES[it.def].fair * it.qty;
  return Math.max(2, Math.round(matCost(I.RECIPE[`alchemist:${it.def}:${it.level}`]) * 0.75 * (I.QUALITY[it.quality]?.mult ?? 1))) * it.qty;
}
/** One order. key: `${prof}:${slot}:${turn}`; quality: the least that will do (0: it does not matter); start and end in seconds. */
export function orderAt(server, prof, slot, turn) {
  const roll = what => hash(`${server}|${prof}|${slot}|${turn}|${what}`), l = pool(prof, slot), r = l[roll('recipe') % l.length], k = r.output.kind, cost = matCost(r);
  const qty = k === 'gear' ? 1 : k === 'consumable' ? r.yields * (1 + roll('qty') % 3) : cost <= 40 ? 1 + roll('qty') % 3 : 1;
  const crafts = qty / (r.yields || 1), quality = k !== 'gear' ? 0 : slot > 2 && roll('quality') % 100 < COMMISSION.fine ? 96 : 94;
  const users = k === 'gear' ? I.equippersOf(I.BASE[r.output.base]).sort(byId) : null, start = turn * COMMISSION.span - shift(server, prof, slot);
  const worth = worthOf({ kind: KINDS[k], def: r.output.id, base: r.output.base, level: r.level, rarity: I.QUALITY[quality || 94].rarity, quality: quality || 94, qty });
  const own = cost * crafts + COMMISSION.hand(r.level, k === 'gear') * crafts;      // the materials and the work
  return { key: `${prof}:${slot}:${turn}`, prof, slot, recipe: r.id, name: r.name, kind: k, item: k === 'gear' ? r.output.base : r.output.id, level: r.level, skill: r.reqSkill,
    qty, quality, cls: users ? users[roll('class') % users.length] : null, own, pay: own + Math.floor(worth * COMMISSION.worth / 100), start, end: start + COMMISSION.span };
}
/** Everything the agents of a server are asking for at that moment. */
export function ordersAt(server, secs, profs = PROFS) { return profs.flatMap(p => slotsOf(p).map((_, s) => orderAt(server, p, s, turnAt(server, p, s, secs)))); }
/** The order a key names, if there can be such a one. */
export function orderOf(server, key) {
  const m = /^([a-z]+):(\d{1,2}):(\d{1,8})$/.exec(key || '');
  return m && PROFS.includes(m[1]) && +m[2] < SLOTS ? orderAt(server, m[1], +m[2], +m[3]) : null;
}
/** What they pay for the very things you hand over, worth so much at fair price. */
export const payFor = (o, worth) => Math.min(o.pay * COMMISSION.best, Math.max(o.pay, o.own + Math.floor(worth * COMMISSION.worth / 100)));
export const tipFor = (server, character, o, pay) => (hash(`${server}|${o.key}|${character}|tip`) % 100 < COMMISSION.tip ? Math.max(1, Math.floor(pay * COMMISSION.tipPay / 100)) : 0);
export const orderXp = (o, level) => (level >= MAX_LEVEL ? 0 : Math.floor(xpToLevel(level) * COMMISSION.xp * questFade(o.level, level) / 10000));
/** What is left of a character's day: skill, the better of its primary craft and its cooking; done, [gold paid] for each order that day. */
export function dayOfOrders({ level, skill, done }) {
  const most = COMMISSION.orders(skill), gold = COMMISSION.gold(level), had = done.reduce((s, g) => s + g, 0);
  return { most, left: Math.max(0, most - done.length), gold, gold_left: Math.max(0, gold - had) };
}
/** Would this thing do? it: { kind, def, base, level, quality, crafter } (a server row), name: whose hands it has to be from. */
export function fits(o, it, name) {
  if (o.kind === 'dish') return it.kind === 'consumable' && it.def === o.item;      // a dish has no mark: the server counts what you cook
  return it.kind === o.kind && (it.kind === 'gear' ? it.base : it.def) === o.item && it.level === o.level && (it.quality || 0) >= o.quality && !!it.crafter && it.crafter === String(name).slice(0, 24);
}

// ---------------------------------------------------------------- words
const MAKER = { armorsmith: 'an armorsmith', weaponsmith: 'a weaponsmith', tailor: 'a tailor', leatherworker: 'a leatherworker', alchemist: 'an alchemist', jeweler: 'a jeweler', luthier: 'a luthier', cooking: 'a cook' };
export const maker = prof => MAKER[prof] || 'a crafter';
export const thing = o => `${o.qty > 1 ? `${o.qty} x ` : ''}${o.name}${o.quality >= 96 ? ', rare or better' : ''}`;
const pick = (r, l) => l[Math.floor(r() * l.length)];
const TALK = {
  chat: [o => `need ${maker(o.prof)} for ${thing(o)}. paying ${o.pay}g`, o => `anyone make ${thing(o)}? ${o.pay}g for it`, o => `looking for ${maker(o.prof)}: ${thing(o)}, ${o.pay}g`, o => `${o.pay}g to whoever makes me ${thing(o)}`, o => `is there ${maker(o.prof)} about? I want ${thing(o)}, ${o.pay}g`],
  ask: [o => `You are ${maker(o.prof)}, right? I would pay ${o.pay}g for ${thing(o)}.`, o => `Could you make me ${thing(o)}? ${o.pay}g.`, o => `A question for ${maker(o.prof)}: ${thing(o)}, ${o.pay}g. Interested?`],
  thanks: [() => 'Exactly what I wanted. Thank you!', () => 'Lovely work. Here is your gold.', () => 'You made this? Impressive.', () => 'Perfect fit. I will tell my friends.'],
  tip: [x => `This is better than I hoped. Keep ${x.tip}g on top.`, x => `And ${x.tip}g extra, you earned it.`],
};
export const orderLine = (code, x, r = Math.random) => pick(r, TALK[code])(x);
