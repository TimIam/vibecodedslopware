#!/usr/bin/env node
// Walks a character through a zone on its quests alone (docs/ROADS.md): takes everything the hub offers, does the
// lowest one, hands in, takes what that opened, until the hub has nothing left. The only XP is the quests' and that of
// the kills they ask for, solo, at the normal rate. Uses the game's own rules (js/quests.js, js/world.js).
//   node aisle-of-the-damned/tools/quest-sim.mjs      prints the table of zones
import { pathToFileURL } from 'node:url';
import * as W from '../js/world.js';
import * as Q from '../js/quests.js';

export const DROP = 0.55 * 1.35;            // goods a kill, for a good a quest asks for (game.js rollDrops)
export const HOME1 = W.RACES.map(r => r.startZone);
// The level a character comes to a zone with: the first level of the first zone; later the level the zones before leave it at.
export const ENTRY = { middling_wood: 5, greying_fields: 12, the_tollroad: 12, haggler_flats: 12, wilted_orchard: 14, rimefrost_hollows: 15, dustmarket_ruins: 16, foothill_lots: 16,
  icebox_steppe: 19, markdown_mire: 17, ashen_outlet: 19, coldstore_peaks: 21, vanishing_quarter: 21, grimstock_crater: 23, the_endcap: 24 };
export const entryOf = zone => ENTRY[zone] || (HOME1.includes(zone) ? 1 : W.ZONE[zone].levels[1] === 9 ? 5 : 9);

export const newWalker = (level = 1) => ({ xp: W.totalXpTo(level), level, quests: Q.newQuestState(), kills: 0, killXp: 0, questXp: 0, done: 0, most: 0, mostOf: '' });
const gain = (c, xp) => { c.xp += xp; c.level = W.levelForXp(c.xp); };
const span = m => m.levels;
export function playZone(c, zone, onStep) {
  const bag = {}, line = new Set((Q.ZONE_LINE[zone] || []).map(q => q.id)), givers = [...new Set((Q.ZONE_LINE[zone] || []).map(q => q.giver))];
  const from = { xp: c.xp, level: c.level, kills: c.kills, killXp: c.killXp, questXp: c.questXp, done: c.done };
  let spare = 0;
  for (let guard = 0; guard < 500; guard++) {
    for (const g of givers) for (const q of Q.offered(c.quests, g, c.level)) if (line.has(q.id)) Q.accept(c.quests, q.id);
    for (const id of Object.keys(c.quests.active)) {
      const q = Q.quest(id), r = Q.turnIn(c.quests, id, Q.turnInNpc(q), bag);
      if (!r.ok) continue;
      if (c.level >= W.MAX_LEVEL) spare++;            // still something to do at 25, where XP stops
      for (const u of r.consume) bag[u.id] -= u.qty;
      const xp = W.questPay(W.worldQuestXp(q, c.level)); c.questXp += xp; c.done++; gain(c, xp); guard = 0;
    }
    const open = Object.keys(c.quests.active).map(Q.quest).sort((a, b) => a.level - b.level || a.minLevel - b.minLevel);
    onStep?.(c, bag);
    if (!open.length) { if (givers.some(g => Q.offered(c.quests, g, c.level).some(q => line.has(q.id)))) continue; break; }
    const q = open[0], o = Q.objectiveOf(q);
    if (o.type === 'visit') { c.quests.active[q.id].count = 1; continue; }
    const mon = W.monsterById(o.type === 'kill' ? o.target : o.from), [lo, hi] = span(mon), champion = mon.rank === 'champion';
    let n = 0;
    while (!Q.progress(c.quests, q.id, bag).done && n < 60) {
      n++; c.kills++;
      const wanted = (mon.goods || []).filter(g => Q.wants(c.quests, mon.id, g, bag));
      for (const g of wanted) bag[g] = (bag[g] || 0) + DROP / wanted.length;
      Q.onKill(c.quests, mon.id);
      const xp = W.xpForKill(Math.min(hi, Math.max(lo, q.level)), c.level, { rank: champion ? 'champion' : 'normal' });
      c.killXp += xp; gain(c, xp);
    }
    if (n > c.most) { c.most = n; c.mostOf = q.title; }
  }
  const left = (Q.ZONE_LINE[zone] || []).filter(q => !c.quests.done[q.id]).map(q => q.id);
  const top = W.ZONE[zone].levels[1], need = W.totalXpTo(top) - from.xp, got = c.xp - from.xp;
  return { zone, from: from.level, top, to: c.level, part: need > 0 ? got / need : Infinity, got, need, quests: c.done - from.done, kills: c.kills - from.kills,
    killXp: c.killXp - from.killXp, questXp: c.questXp - from.questXp, share: (c.questXp - from.questXp) / Math.max(1, got), left, spare };
}
export const nominal = zone => { const c = newWalker(entryOf(zone)), r = playZone(c, zone); return { ...r, most: c.most, mostOf: c.mostOf, char: c }; };
export const roadsFrom = zone => W.QUESTS.filter(q => q.crumb && q.zone === zone);

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('zone                in  top  out  of need  quests  kills  quest share  longest');
  for (const z of W.ZONES) {
    const r = nominal(z.id), lv = c => { const L = c.level; return L >= W.MAX_LEVEL ? '25.0' : (L + (c.xp - W.totalXpTo(L)) / W.xpToLevel(L)).toFixed(1); };
    console.log(z.id.padEnd(19), String(r.from).padStart(2), String(r.top).padStart(4), lv(r.char).padStart(5), `${Math.round(r.part * 100)}%`.padStart(7), String(r.quests).padStart(7), String(r.kills).padStart(6), `${Math.round(r.share * 100)}%`.padStart(9), `   ${r.most} ${r.mostOf}`, r.spare ? `(${r.spare} left over at 25)` : '', r.left.length ? 'LEFT ' + r.left.join(' ') : '');
  }
}
