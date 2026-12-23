// Pure rules: scoring, and rolling a believable day for each rival. No DOM, no three.js (tools/tournament-sim.mjs
// runs this in node).
import { rollCatch } from '../core/catch.js';
import { clamp, fmtKg } from '../core/util.js';
import { RIVALS } from './tournamentData.js';

export const POINTS = { common: 1, uncommon: 2, rare: 4, legendary: 10 };
const kgOf = list => list.reduce((s, c) => s + c.kg, 0);

// list of catches -> { score, tie, counting:Set }. Junk never scores.
export function scoreOf(format, catches) {
  const fish = catches.filter(c => c.kind === 'fish'), heavy = [...fish].sort((a, b) => b.kg - a.kg), all = kgOf(fish);
  if (format === 'best3') { const top = heavy.slice(0, 3); return { score: kgOf(top), tie: all, counting: new Set(top) }; }
  if (format === 'biggest') { const top = heavy.slice(0, 1); return { score: kgOf(top), tie: all, counting: new Set(top) }; }
  if (format === 'count') return { score: fish.length, tie: all, counting: new Set(fish) };
  if (format === 'slam') {
    const seen = new Map(); for (const c of heavy) if (!seen.has(c.id)) seen.set(c.id, c);
    const top = [...seen.values()]; return { score: top.reduce((s, c) => s + POINTS[c.rarity], 0), tie: all, counting: new Set(top) };
  }
  return { score: all, tie: all, counting: new Set(fish) };
}
export const fmtScore = (format, s) => format === 'count' ? `${s} fish` : format === 'slam' ? `${s} pt${s === 1 ? '' : 's'}` : s > 0 ? fmtKg(s) : '0 kg';
export const compare = (a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0) || b.score - a.score || b.tie - a.tie || (b.you ? 1 : 0) - (a.you ? 1 : 0);

function rivalDay(tour, id, dur, r) {
  const v = RIVALS[id], gap = tour.pace * v.pace * (v.style === 'gambler' ? 1.3 : 1), events = [];
  let t = 10 + r() * gap * 0.9, streak = 0;
  while (t < dur - 1.5) {
    if (r() < v.lose) events.push({ t, id, lost: true });
    else events.push({ t, id, catch: rollCatch({ where: 'open', bait: v.bait, hotspot: r() < v.hot, r }) });
    const p = t / dur;
    let k = 0.6 + r() * 0.8;
    if (v.style === 'early') k *= 0.7 + p * 0.8;
    if (v.style === 'closer') k *= 1.3 - p * 0.7;
    if (v.style === 'streaky') { if (streak > 0) { k *= 0.45; streak--; } else if (r() < 0.3) streak = 2; else k *= 1.25; }
    t += gap * k;
  }
  return events;
}
function standings(tour, events, until, out) {
  return tour.rivals.filter(id => id !== out).map(id => { const s = scoreOf(tour.format, events.filter(e => e.id === id && e.catch && e.t <= until).map(e => e.catch)); return { id, score: s.score, tie: s.tie }; }).sort(compare);
}
// The whole day for every rival. mercy (0..0.3) lowers the band a little after each loss.
export function planDay(tour, { r = Math.random, mercy = 0, tries = 500 } = {}) {
  const dur = tour.minutes * 60, lo = tour.band[0] * (1 - mercy), hi = Math.max(lo, tour.band[1] * (1 - mercy));
  let best = null, found = 0;
  for (let i = 0; i < tries && found < 5; i++) {
    const cheat = tour.rivals.find(id => RIVALS[id].cheat && r() < RIVALS[id].cheat) || null;
    const events = tour.rivals.flatMap(id => rivalDay(tour, id, dur, r)).sort((a, b) => a.t - b.t);
    const end = standings(tour, events, dur, cheat), top = end[0].score;
    const miss = top < lo ? (lo - top) / lo : top > hi ? (top - hi) / hi : 0;
    if (!miss) found++;
    // among days that fit, prefer a late change of leader and a close second
    const before = standings(tour, events, dur - 60, cheat);
    const drama = (before[0].id !== end[0].id ? 1 : 0) + clamp((end[1]?.score || 0) / (top || 1)) * 0.6 + (tour.final && end[0].id === 'commodore' ? 1.2 : 0);
    const value = miss ? -miss - 1 : drama;
    if (!best || value > best.value) best = { value, events, cheat, end };
  }
  if (best.cheat) best.events.push({ t: dur - 32 - r() * 14, id: best.cheat, disqualified: true });
  best.events.sort((a, b) => a.t - b.t);
  return best;
}

// Ship modules put extra lines in the water, worked by your deckhand during a tournament.
export const CREW = {
  rod_holders: { label: 'Rod holders', gap: 95, max: 'uncommon' },
  outriggers: { label: 'Outriggers', gap: 110, max: 'rare' },
};
const RANK = ['common', 'uncommon', 'rare', 'legendary'];
export function crewDay(modules, tour, { r = Math.random, bait = 'sabiki' } = {}) {
  const dur = tour.minutes * 60, quick = (modules.includes('fish_finder') ? 0.85 : 1), out = [];
  for (const [id, m] of Object.entries(CREW)) {
    if (!modules.includes(id)) continue;
    const cap = RANK.indexOf(modules.includes('crane') ? 'rare' : m.max);
    for (let t = 20 + r() * m.gap * quick; t < dur - 3; t += m.gap * quick * (0.7 + r() * 0.6)) {
      let c; do c = rollCatch({ where: 'open', bait, r, noJunk: true }); while (RANK.indexOf(c.rarity) > cap);
      out.push({ t, crew: id, catch: c });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}
