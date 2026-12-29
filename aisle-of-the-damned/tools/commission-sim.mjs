#!/usr/bin/env node
// What a day of the agents' crafting orders (js/commission.js) pays, against an hour of fighting, a quest, the Trade Orders, the shop and
// the agents' own deals. The crafter fills the day's limit with the best orders there are (the greedy case), buys every material at
// fair price and crafts until the piece is good enough; what was not is sold to a vendor. A few seconds.   node tools/commission-sim.mjs
import * as I from '../js/items.js';
import * as W from '../js/world.js';
import { rng } from '../js/rng.js';
import { AGENT } from '../js/agent-trade.js';
import { fightingHour } from './econ-sim.mjs';
import { COMMISSION, PROFS, ordersAt, payFor, worthOf, orderXp, dayOfOrders, matCost } from '../js/commission.js';

const DAYS = 10, g = n => Math.round(n).toLocaleString('en-US'), r = rng(9);
export function day(prof, L, d) {
  const cook = prof === 'cooking', skill = Math.min(cook ? 300 : 500, cook ? L * 12 : I.recipeSkill(L) + 20), who = { name: 'A', primary: prof, primarySkill: skill, secondary: { cooking: skill } };
  const seen = new Map(); for (let h = 0; h < 24; h += 4) for (const o of ordersAt(3, 1798500000 + (d * 24 + h) * 3600, [prof])) if (o.skill <= skill) seen.set(o.key, o);
  const l = [...seen.values()].sort((a, b) => (b.pay - b.own) - (a.pay - a.own)), out = { gold: 0, mats: 0, back: 0, xp: 0, craftXp: 0, n: 0, crafts: 0, fair: 0 }, paid = [];
  for (const o of l) {
    const left = dayOfOrders({ level: L, skill, done: paid }); if (!left.left || !left.gold_left) break;
    const rec = I.RECIPE[o.recipe]; let have = 0, worth = 0;
    while (have < o.qty) {
      out.mats += matCost(rec); out.crafts++; out.craftXp += W.xpForWork(cook ? 'cook' : 'craft', rec.level, L);
      const it = I.craft(rec, { ...who, secondary: { ...who.secondary } }, r, { forClass: o.cls }).item, w = worthOf({ kind: it.type, def: it.id, base: it.base, level: it.level, rarity: it.rarity, quality: it.quality, stats: it.stats, qty: it.qty || 1 });
      if ((it.quality || 0) < o.quality) { out.back += w * I.VENDOR_RATE; continue; } have += it.qty || 1; worth += w;
    }
    const p = payFor(o, worth) * (1 + COMMISSION.tip * COMMISSION.tipPay / 1e4); paid.push(p); out.gold += p; out.fair += worth; out.xp += orderXp(o, L); out.n++;
  }
  out.net = out.gold + out.back - out.mats; return out;
}
if (process.argv[1]?.endsWith('commission-sim.mjs')) {
  console.log('lvl  profession       orders  crafts   paid  materials    net   XP (levels)   | an hour of kills: coins, all to a vendor | shop, same things at fair | agent deals/day');
  let bad = 0;
  for (const L of [1, 4, 7, 10, 13, 16, 19, 22, 25]) {
    const f = fightingHour(L, 2000), rows = PROFS.map(p => { const t = {}; for (let d = 0; d < DAYS; d++) for (const [k, v] of Object.entries(day(p, L, d))) t[k] = (t[k] || 0) + v / DAYS; return { p, ...t }; });
    for (const x of rows) console.log(`${String(L).padStart(3)}  ${x.p.padEnd(14)} ${x.n.toFixed(1).padStart(7)} ${x.crafts.toFixed(1).padStart(7)} ${g(x.gold).padStart(6)} ${g(x.mats).padStart(10)} ${g(x.net).padStart(6)}   ${L < 25 ? `${g(x.xp + x.craftXp)} (${((x.xp + x.craftXp) / W.xpToLevel(L)).toFixed(2)})`.padEnd(13) : '-'.padEnd(13)} | ${g(f.coins)}, ${g(f.pawned)} | ${g(x.fair - x.mats)} | ${AGENT.gold(L)}   = ${(x.net / f.pawned).toFixed(2)} h of fighting`);
    for (const x of rows) if (x.net <= 0 || x.net > f.pawned * 1.2) { bad++; console.log(`  OUT OF BOUNDS: ${x.p} at ${L}`); }
  }
  console.log(bad ? `${bad} out of bounds` : 'a day of orders is worth something in every profession at every level, and never more than 1.2 hours of fighting'); process.exit(bad ? 1 : 0);
}
