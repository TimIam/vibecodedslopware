// How long does phase 2 take? Plays the Open Blue with rough human timings: node tools/sea-sim.mjs
// Counts what the game pays besides the line: chests in the flotsam, the rod holders, and timber and the rest bought
// at a harbour once there is money to spare. Cup prizes are the big ones, so the three win rates matter.
import { rollCatch } from '../js/core/catch.js';
import { GROUNDS, HULL_INDEX, MATS, MODULES, nextGoal, lacking, canPay } from '../js/sea/sea-data.js';
import { TOURNAMENTS } from '../js/sea/tournamentData.js';
// Seconds per piece, timed in the game by a bot that only presses inputs: 12-14 s casting and gaffing (15 here, for
// a person), 2.5 s sailing past them with the crane (4 here).
const YIELD = [1.4, 1.7, 2.1, 2.7, 3.2], PER = 3.9; // materials per piece of flotsam before the hull bonus
const CHEST = 3 / 108; // share of flotsam that is a chest (salvage.js weights)
function play(skill) { let fishT = 0, matT = 0;
  const d = { boat: 'raft', money: 400, modules: [], materials: { wood: 0, metal: 0, cloth: 0, plastic: 0 } }; let t = 0, cooler = 0, n = 0, won = 0, nextCup = 360, cupT = 0; const log = [];
  while (true) {
    const g = nextGoal(d); if (!g) break;
    const at = HULL_INDEX[d.boat], miss = lacking(d, g.cost), mats = Object.keys(miss).filter(k => k !== 'money');
    if (!Object.keys(miss).length && canPay(d, g.cost)) { for (const [k, v] of Object.entries(g.cost)) k === 'money' ? d.money -= v : d.materials[k] -= v; if (g.type === 'hull') { d.boat = g.id; log.push(`${g.id} ${(t / 60).toFixed(0)}m`); } else d.modules.push(g.id); t += 8; continue; }
    const cup = TOURNAMENTS[won]; if (skill && cup && HULL_INDEX[cup.hull] <= at && d.money >= cup.fee * 1.5 && t > nextCup) { d.money -= cup.fee; t += cup.minutes * 60 + 40; cupT += cup.minutes * 60 + 40; nextCup = t + 420; const p = Math.random(); if (p < skill) { d.money += cup.prizes[0]; won++; } else if (p < skill + 0.25) d.money += cup.prizes[1]; continue; }
    const bill = mats.reduce((a, k) => a + miss[k] * MATS[k].price, 0); // rich enough to shop for it: sail to a harbour and buy
    if (mats.length && d.money >= (g.cost.money || 0) + bill + 3000 && mats.reduce((a, k) => a + miss[k], 0) / (PER * YIELD[at] * 0.72) * (d.modules.includes('crane') ? 4 : 15) > 90) { d.money -= bill; for (const k of mats) d.materials[k] += miss[k]; t += 90; continue; }
    if (mats.length) { matT += d.modules.includes('crane') ? 4 : 15; t += d.modules.includes('crane') ? 4 : 15; const k = Math.random() < 0.72 ? mats[Math.floor(Math.random() * mats.length)] : Object.keys(MATS)[Math.floor(Math.random() * 4)]; d.materials[k] += Math.round(PER * YIELD[at] * (0.85 + Math.random() * 0.3)); if (Math.random() < CHEST) d.money += Math.round((500 + Math.random() * 900) * (1 + at * 0.5)); continue; }
    const q = GROUNDS[Math.min(GROUNDS.length - 1, Math.floor(Math.random() * (3 + at)))], c = rollCatch({ where: 'open', bait: 'teaser', hotspot: true, favour: q.favour, luck: q.luck });
    const took = 48 + (c.fight?.stamina || 0.1) * 45; fishT += took; t += took;
    if (d.modules.includes('rod_holders') && Math.random() < took / 65) { cooler += rollCatch({ where: 'open', bait: 'teaser', noJunk: true, favour: q.favour }).value * 0.6; } // a small one on the side
    if (Math.random() < (c.fight ? 1 - c.fight.power * 0.3 : 1)) { cooler += c.value; n++; }
    if (n >= 5 + at * 2) { d.money += cooler; cooler = n = 0; t += 70; }
  }
  return { t: t / 60, cup: cupT / 60, log, won, split: `fishing ${(fishT / 60).toFixed(0)}, salvage ${(matT / 60).toFixed(0)}` };
}
for (const skill of [0, 0.25, 0.5]) { const runs = Array.from({ length: 300 }, () => play(skill)).sort((a, b) => a.t - b.t); console.log(`win rate ${skill}: ${runs[30].t.toFixed(0)} / ${runs[150].t.toFixed(0)} / ${runs[270].t.toFixed(0)} min (p10/p50/p90), typical ${runs[150].log.join(', ')}, all ${MODULES.length} fittings, cups won ${runs[150].won}, ${runs[150].cup.toFixed(0)} min of it in tournaments, ${runs[150].split}`); }
