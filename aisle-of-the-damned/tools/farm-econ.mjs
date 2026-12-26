#!/usr/bin/env node
// What a yard earns a real day (js/farming.js), next to an hour of play and to what its building costs. Runs in a second.
//   node aisle-of-the-damned/tools/farm-econ.mjs          tables and checks; exit 1 if a check fails
// The player logs in twice a day, twelve hours apart: harvests, replants, waters, picks the trees, milks and shears,
// and digs in what compost the animals gave. Everything sells at fair on a shelf of their own, less the
// market's fee: the most it is worth. A vendor pays 15% of it (but the full price of a wool blanket). Cooked is the same yard with the roasts and crumbles made.
import * as I from '../js/items.js';
import { FARM, PLANTS, growMs, regrowMs, yardCap } from '../js/farming.js';
import { floorFor } from '../js/city.js';
import { ECON, PROPERTY, propertyTax, cityRentPerDay } from '../js/economy.js';
import { HOME } from '../js/home.js';

const HOUR = 3600e3, VISITS = 2, GAP = 24 / VISITS * HOUR;
export const PLAY_25 = 8900, KEPT_25 = 4500; // gold an hour of level-25 play brings in, and what is left of it after its costs (tools/econ-sim.mjs, 2026-12-24)
const CLICK = 2.5;                           // seconds a thing done in the yard takes, with the walk to it
const fair = id => I.MATERIALS[id].fair, mean = ([a, b]) => (a + b) / 2;
const GRAND = Math.round(PROPERTY.tiers.grand.price * 1.2);       // the dearest house there is: Lantern Hill
const YARDS = [['studio', HOME.grid, null], ['medium shop', floorFor('medium', PROPERTY.tiers.medium.price), PROPERTY.tiers.medium.price], ['dearest grand', floorFor('grand', GRAND), GRAND]];

/** One plant's day in one plot: gold at fair, net of what is put back in the ground. extra: compost doses a harvest (0..1) */
function plotDay(p, extra = 0) {
  const tree = p.kind === 'tree', waited = (tree ? regrowMs(p) : growMs(p)) * (1 - FARM.waterCut), crops = Math.min(VISITS, VISITS * GAP / Math.max(GAP, Math.ceil(waited / GAP) * GAP));
  const qty = mean(FARM.yield[tree ? 'fruit' : p.kind]) + extra * FARM.compostBonus, back = tree ? 0 : fair(p.item) * (1 - (FARM.seedBack[p.kind] || 0));
  return { units: crops * qty, gold: crops * (qty * fair(p.gives) - back), harvests: crops, clicks: crops * (tree ? 2 : 3) };
}
export function yardDay(grid, tier) {
  const cap = yardCap(grid), of = kind => Object.values(PLANTS).find(p => p.kind === kind && p.tier === tier);
  const herd = Object.values(FARM.animals).map(a => { const n = Math.min(VISITS, 24 / a.hours); return { a, n, gold: n * mean(a.qty) * fair(a.makes) - fair('hay_bale') * 24 / FARM.feedHours }; });
  const cows = Math.ceil(cap.animals / 2), sheep = cap.animals - cows, beasts = cows * herd[0].gold + sheep * herd[1].gold;
  const doses = FARM.compostChance * VISITS * cap.animals, spots = cap.beds + cap.trees, each = Math.min(1, doses / (spots * VISITS));
  const beds = ['root', 'crop', 'herb'].map(k => ({ k, ...plotDay(of(k), each) })).sort((x, y) => y.gold - x.gold), tree = plotDay(of('tree'), each);
  const till = 1 - ECON.marketFee, raw = cap.beds * beds[0].gold + cap.trees * tree.gold + beasts, gold = raw * till;
  // cooked: roasts take 2 roots to 1 crop, crumbles 2 fruit and a milk
  const dish = k => Object.values(I.DISHES).find(d => d.tier === tier && d.dish === k);
  const milk = cows * herd[0].n * mean(herd[0].a.qty), root = plotDay(of('root'), each), crop = plotDay(of('crop'), each), mix = cap.beds * (2 / 3 * root.gold + 1 / 3 * crop.gold);
  const roasts = Math.min(cap.beds * 2 / 3 * root.units / 2, cap.beds / 3 * crop.units), crumbles = Math.min(cap.trees * tree.units / 2, milk);
  const recipeOf = d => I.RECIPES.find(r => r.output.kind === 'dish' && r.output.id === d.id), plus = d => d.fair - recipeOf(d).mats.reduce((s, m) => s + fair(m.id) * m.qty, 0);
  const cooked = (mix + cap.trees * tree.gold + beasts + roasts * plus(dish('roast')) + crumbles * plus(dish('crumble'))) * till;
  const mins = (cap.beds * beds[0].clicks + cap.trees * tree.clicks + cap.animals * (VISITS + 1)) * CLICK / 60;
  return { cap, best: beds[0].k, raw, gold, cooked, mins, units: cap.beds * beds[0].units + cap.trees * tree.units + cap.animals * 3, saplings: cap.trees * fair(of('tree').item), blankets: Math.floor(sheep * herd[1].n * 1.5 / 3) };
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
  const g = n => Math.round(n).toLocaleString('en-US'), pad = (s, n) => String(s).padStart(n), rows = [];
  for (const [name, grid, price] of YARDS) {
    const rent = price ? cityRentPerDay(Math.round(PROPERTY.tiers[name === 'medium shop' ? 'medium' : 'grand'].rentDay * (name === 'medium shop' ? 1 : 1.2))) : 0, tax = price ? propertyTax(price) : 0, c = yardCap(grid);
    console.log(`\n${name} ${grid.join(' x ')}: ${c.beds} beds, ${c.trees} trees, ${c.animals} animals; ${price ? `price ${g(price)}, city rent ${g(rent)} a day, tax ${g(tax)}` : 'free'}`);
    console.log('tier  best bed   raw/day  cooked/day  hours of L25 play  things sold  minutes of work  of the rent  saplings');
    for (let t = 1; t <= 5; t++) { const d = yardDay(grid, t); rows.push({ name, t, rent, tax, price, ...d }); console.log(`${pad(t, 4)}  ${pad(d.best, 8)}  ${pad(g(d.gold), 8)}  ${pad(g(d.cooked), 10)}  ${pad((d.cooked / PLAY_25).toFixed(2), 17)}  ${pad(g(d.units), 11)}  ${pad(d.mins.toFixed(0), 15)}  ${pad(rent ? (100 * d.cooked / rent).toFixed(0) + '%' : '-', 11)}  ${pad(g(d.saplings), 8)}`); }
  }
  const at = (n, t) => rows.find(r => r.name === n && r.t === t), S = at('studio', 5), M = at('medium shop', 5), L = at('dearest grand', 5);
  const checks = [
    ['the free studio yard is worth a visit', S.cooked >= PLAY_25 * 0.05 && S.cooked <= PLAY_25 * 0.25, `${g(S.cooked)} a day at tier 5, ${(S.cooked / PLAY_25 * 60).toFixed(0)} minutes of level-25 play (3 to 15)`],
    ['a medium yard helps with the rent and does not pay all of a day', M.cooked >= M.rent * 0.5 && M.cooked <= PLAY_25, `${g(M.cooked)} a day against ${g(M.rent)} rent and ${g(PLAY_25)} an hour of play (${g(KEPT_25)} of it kept)`],
    ['the grandest yard is not a job for nobody', L.cooked <= PLAY_25 * 2, `${g(L.cooked)} a day, ${(L.cooked / PLAY_25).toFixed(2)} hours of play (at most 2)`],
    ['no yard pays for its own building quickly', L.price / (L.cooked - L.tax) >= 21 && M.price / (M.cooked - M.tax) >= 7, `grand ${Math.round(L.price / (L.cooked - L.tax))} days, medium ${Math.round(M.price / (M.cooked - M.tax))} days (at least 21 and 7), if every last thing sells`],
    ['a better tier always earns more', YARDS.every(([n]) => [2, 3, 4, 5].every(t => at(n, t).cooked > at(n, t - 1).cooked)), 'in every yard'],
    ['dumped on a vendor it is pocket money', L.raw * I.VENDOR_RATE <= PLAY_25 * 0.3, `${g(L.raw * I.VENDOR_RATE)} a day from the grandest yard; its wool as blankets ${g(L.blankets * fair('trade_wool_blanket'))} more`],
  ];
  console.log(); for (const [name, ok, text] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${text}`); if (!ok) process.exitCode = 1; }
}
