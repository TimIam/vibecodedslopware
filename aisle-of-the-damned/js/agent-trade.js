// Aisle of the Damned: what an agent (a computer player, js/agents.js) sells, buys and pays when you trade with it. Pure rules,
// no DOM, no clock. The live server works the same thing out by itself (supabase/migrations/20261227140000_aotd_trade.sql,
// agent_stock, agent_terms, agent_deal) and believes nothing a client says about an agent; offline js/net.js runs this file.
// tools/backend-swap.mjs plays both and compares them, so a change here needs a new migration.
//
// Agents own nothing. Their goods come out of nowhere, dearer than they are worth, and what they buy is gone, cheaper than it
// is worth, up to a daily limit. Nothing in the game sells below its fair price, so nothing can be bought to sell to them.
import * as I from './items.js';
import { GOODS } from './data.js';
import { ZONES } from './world.js';
import { TRADES, stock as counter } from './market.js';

export const AGENT = {
  sell: 125, sellGear: 130,                        // percent of fair the agent asks
  buy: 30, buyWanted: 45,                          // percent of fair it pays; the second for the one kind it is after that day
  deals: 10, gold: l => 50 + 25 * l,               // what one character can do with all agents in a day (UTC)
  purse: (l, roll) => Math.floor((20 + 8 * l) * (60 + roll % 81) / 100),      // one agent's, for one character, in a day
  kinds: ['gear', 'goods', 'material', 'consumable'],
};
const M = 2147483647;
/** aotd.agent_hash: small enough numbers that a double and a bigint agree. */
export function hash(text) {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 131 + text.charCodeAt(i)) % M;
  for (let k = 0; k < 3; k++) h = (h * 48271 + 11) % M;
  return h;
}
export const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const dear = (fair, pct) => Math.floor((fair * pct + 99) / 100);

const goods = Object.keys(GOODS).filter(id => GOODS[id].fair >= 5 && GOODS[id].fair <= 45).sort(byId);
const mats = tier => Object.values(I.MATERIALS).filter(m => m.tier === tier && ['herbalism', 'mining', 'skinning', 'lumberjacking'].includes(m.source) && ['herb', 'ore', 'hide', 'wood', 'gem'].includes(m.use)).map(m => m.id).sort(byId);
let gearRows = null;
function gear() {      // the town merchants' own pieces (aotd.market_goods)
  if (gearRows) return gearRows;
  gearRows = []; const seen = new Set();
  for (const z of ZONES) {
    const rank = z.levels.join('-'); if (seen.has(rank)) continue; seen.add(rank);
    for (const trade of Object.keys(TRADES)) for (const s of counter(trade, z.levels)) if (s.item.type === 'gear') gearRows.push({ key: `${rank}|${trade}|${s.key}`, item: s.item });
  }
  return gearRows.sort((a, b) => byId(a.key, b.key));
}
const stack = (kind, id, d, qty) => ({ kind, def: id, name: d.name, level: 1, rarity: 'common', qty, stats: {}, fair: d.fair * qty });

/** The three things agent `agent` of `server` has for a character of this level and class on that day: [{ key, price, item }]. */
export function agentStock(server, agent, day, { level, cls }) {
  const roll = what => hash(`${server}|${agent}|${day}|${what}`), pick = (l, what) => l[roll(what) % l.length], out = [];
  const g = pick(goods, 'goods'), gq = 2 + roll('goods qty') % 4;
  out.push({ key: `goods:${g}:${gq}`, price: dear(GOODS[g].fair * gq, AGENT.sell), item: stack('goods', g, GOODS[g], gq) });
  const m = pick(mats(I.tierOf(level)), 'mats'), mq = 3 + roll('mats qty') % 6;
  out.push({ key: `mats:${m}:${mq}`, price: dear(I.MATERIALS[m].fair * mq, AGENT.sell), item: stack('material', m, I.MATERIALS[m], mq) });
  const fits = gear().filter(r => r.item.profile === cls && r.item.level >= level - 4 && r.item.level <= level);
  if (fits.length) {
    const it = pick(fits, 'gear').item, fair = I.fairPrice(it);
    out.push({ key: `gear:${it.base}:${it.level}:${it.name}`, price: dear(fair, AGENT.sellGear), item: { kind: 'gear', base: it.base, name: it.name, level: it.level, rarity: it.rarity, qty: 1, stats: it.stats, profile: it.profile, fair } });
  }
  return out;
}
/** Everything it would tell you today. past: your deals with agents that day, [{ agent, out, got: [keys] }]. */
export function agentTerms(server, agent, day, who, past = []) {
  const roll = what => hash(`${server}|${agent}|${day}|${what}`), here = past.filter(d => d.agent === agent), sum = l => l.reduce((n, d) => n + d.out, 0);
  return { agent, day, after: AGENT.kinds[roll('after') % 4], purse: Math.max(0, AGENT.purse(who.level, roll('purse')) - sum(here)),
    gold_left: Math.max(0, AGENT.gold(who.level) - sum(past)), deals_left: Math.max(0, AGENT.deals - past.length),
    stock: agentStock(server, agent, day, who).map(s => ({ ...s, sold: here.some(d => d.got.includes(s.key)) })) };
}
/** Things no agent takes: crates have their own buyer, and nobody can tell what an unidentified mushroom is. */
export const agentWants = it => !(it.kind === 'material' && (I.MATERIALS[it.def]?.use === 'trade' || I.MATERIALS[it.def]?.source === 'forage'));
/**
 * What it says to an offer. items: [{ kind, def, name, fair }], fair for the number offered; want: keys of its stock.
 * { ok, code, n, name?, pay }: pay is the gold it puts in, n the number the code is about.
 */
export function agentAnswer(terms, { items = [], gold = 0, want = [], purse = Infinity }) {
  const no = (code, n = 0, more = {}) => ({ ok: false, code, n, ...more, pay: 0 });
  if (gold > purse) return no('nogold', purse);
  let cost = 0, worth = 0; const seen = new Set();
  for (const k of want) { const s = terms.stock.find(x => x.key === k); if (!s || s.sold || seen.has(k)) return no('sold'); seen.add(k); cost += s.price; }
  for (const it of items) { if (!agentWants(it)) return no('junk', 0, { name: it.name }); worth += it.fair * (terms.after === it.kind ? AGENT.buyWanted : AGENT.buy); }
  worth = Math.floor(worth / 100);
  const need = Math.max(0, cost - worth), pay = Math.max(0, worth - cost);
  if (!items.length && !want.length && !gold) return no('empty');
  if (!want.length && gold > 0) return no('gift');
  if (terms.deals_left < 1) return no('deals');
  if (!want.length && !pay) return no('worthless');
  if (gold < need) return no('short', need);
  if (gold > need) return no('over', need);
  if (pay > terms.gold_left) return no('day', terms.gold_left);
  if (pay > terms.purse) return no('purse', terms.purse);
  return { ok: true, code: 'yes', n: pay, pay };
}
