// Win chance per tournament for a few kinds of player. node tools/tournament-sim.mjs [runs]
// Fights use js/fishing/fishingFight.js; casting, waiting and the catch card are the constants in `secs`.
import { rollCatch } from '../js/core/catch.js';
import { GEAR_BY_ID } from '../js/data/gear.js';
import { createFight } from '../js/fishing/fishingFight.js';
import { rng } from '../js/core/util.js';
import { TOURNAMENTS } from '../js/sea/tournamentData.js';
import { planDay, scoreOf, compare, crewDay } from '../js/sea/tournamentEngine.js';
const runs = +process.argv[2] || 300, r = rng(7);
const PLAYERS = {
  'cay tackle': { rod: 'fiberglass', reel: 'spinning', bait: 'jig', hot: 0.1, mods: [] },
  'harbor tackle': { rod: 'jigging', reel: 'lever', bait: 'glow_squid', hot: 0.25, mods: [] },
  'best, casual': { rod: 'big_game', reel: 'titan', bait: 'teaser', hot: 0.25, mods: [] },
  'best + swirls': { rod: 'big_game', reel: 'titan', bait: 'teaser', hot: 0.75, mods: [] },
  'best + ship': { rod: 'big_game', reel: 'titan', bait: 'teaser', hot: 0.75, mods: ['rod_holders', 'outriggers', 'crane', 'fish_finder'] },
  'best bait pick': { rod: 'big_game', reel: 'titan', bait: null, hot: 0.75, mods: ['rod_holders', 'outriggers'] },
};
// the "ok" bot of tools/fishing-balance.mjs: real fight rules, human reaction time
function fight(c, rod, reel) {
  if (c.kind !== 'fish') return { result: 'landed', time: 5 };
  const R = GEAR_BY_ID[rod].stats, L = GEAR_BY_ID[reel].stats, f = createFight({ c, strength: R.strength, drag: L.drag, speed: L.speed, dist: R.cast * (0.6 + r() * 0.35), r }), hist = [];
  let on = false;
  while (!f.result && f.time < 300) {
    hist.push([f.phase, f.tension, f.dir]); if (hist.length > 19) hist.shift();
    const [ph, t, d] = hist[0]; on = ph !== 'jump' && !(ph === 'run' && f.load > 0.33) && t < (on ? 0.86 : 0.7); f.update(1 / 60, on, -d);
  }
  return f;
}
const PICK = { count: 'sabiki', best3: 'teaser', biggest: 'teaser', slam: 'glow_squid', total: 'teaser' };
function day(p, tour) {
  const bait = p.bait || PICK[tour.format], g = GEAR_BY_ID, dur = tour.minutes * 60 + 15, out = [];
  let t = 4;
  while (true) {
    const c = rollCatch({ where: 'open', bait, hotspot: r() < p.hot, r });
    const w = fight(c, p.rod, p.reel), lost = w.result !== 'landed', secs = 6 + 9 / g[bait].stats.bite + w.time; // the clock stops for the catch card
    t += secs; if (t > dur) return out; if (!lost) out.push(c);
  }
}
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return +s[Math.floor(s.length * p)].toFixed(0); };
for (const tour of TOURNAMENTS) {
  console.log(`\n${tour.name} (${tour.format}, winner's band ${tour.band})`);
  const t0 = Date.now(), plans = Array.from({ length: runs }, () => planDay(tour, { r }));
  const tops = plans.map(p => p.end[0].score), wins = {}; for (const p of plans) wins[p.end[0].id] = (wins[p.end[0].id] || 0) + 1;
  console.log('  best rival', q(tops, 0.1), q(tops, 0.5), q(tops, 0.9), `| in band ${Math.round(plans.filter(p => p.value >= 0).length / runs * 100)}% | ${((Date.now() - t0) / runs).toFixed(1)} ms a plan |`, JSON.stringify(wins));
  for (const [name, p] of Object.entries(PLAYERS)) {
    let win = 0, pod = 0; const sc = [];
    for (const plan of plans) {
      const c = day(p, tour); for (const e of crewDay(p.mods, tour, { r, bait: p.bait || PICK[tour.format] })) c.push(e.catch);
      const s = scoreOf(tour.format, c); sc.push(s.score);
      const place = [...plan.end, { you: true, ...s }].sort(compare).findIndex(x => x.you); if (!place) win++; if (place < 3) pod++;
    }
    console.log(`  ${name.padEnd(16)} score ${q(sc, 0.1)}/${q(sc, 0.5)}/${q(sc, 0.9)}`.padEnd(48), `win ${Math.round(win / runs * 100)}%  podium ${Math.round(pod / runs * 100)}%`);
  }
}
