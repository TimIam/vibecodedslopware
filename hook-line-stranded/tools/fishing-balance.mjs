// Plays thousands of fights and whole islands with a bot, no browser. node hook-line-stranded/tools/fishing-balance.mjs
import { FISH } from '../js/data/fish.js';
import { GEAR_BY_ID } from '../js/data/gear.js';
import { ISLANDS } from '../js/data/islands.js';
import { rollCatch, makeFish } from '../js/core/catch.js';
import { createFight } from '../js/fishing/fishingFight.js';
import { rng } from '../js/core/util.js';
const r = rng(7);
// skill: how late the bot reacts, and whether it reads the fight at all
export function play(c, rod, reel, skill = 'ok') {
  const R = GEAR_BY_ID[rod].stats, L = GEAR_BY_ID[reel].stats, dist = R.cast * (0.6 + r() * 0.35);
  const f = createFight({ c, strength: R.strength, drag: L.drag, speed: L.speed, dist, r });
  const lag = { good: 0.16, ok: 0.32, casual: 0.45, hold: 0 }[skill], hist = [];
  let on = false;
  while (!f.result && f.time < 400) {
    hist.push([f.phase, f.tension, f.dir]); if (hist.length > Math.max(1, lag * 60)) hist.shift();
    const [ph, t, d] = hist[0];
    on = skill === 'hold' || (skill === 'casual' ? t < (on ? 0.84 : 0.6) : ph !== 'jump' && !(ph === 'run' && f.load > 0.33) && t < (on ? 0.86 : 0.7));
    f.update(1 / 60, on, skill === 'hold' || skill === 'casual' ? 0 : -d);
  }
  return f;
}
const row = (id, rod, reel, skill, n = 300) => {
  let won = 0, time = 0; const why = {};
  for (let i = 0; i < n; i++) { const f = play(makeFish(id, { r }), rod, reel, skill); if (f.result === 'landed') { won++; time += f.time; } else why[f.reason] = (why[f.reason] || 0) + 1; }
  return `${Math.round(won / n * 100)}% ${(time / Math.max(1, won)).toFixed(0)}s ${JSON.stringify(why)}`;
};
const kits = [['driftwood', 'handline'], ['fiberglass', 'spinning'], ['carbon', 'baitcaster'], ['graphite', 'arbor'], ['jigging', 'lever'], ['big_game', 'titan']];
const where = ['castaway', 'mangrove', 'frostfang', 'lantern', 'ember', 'open'];
for (const f of FISH) { const i = where.indexOf(f.island), a = kits[i], b = kits[Math.min(5, i + 1)]; console.log(f.id.padEnd(20), 'arrive', row(f.id, ...a, 'ok').padEnd(34), 'best', row(f.id, ...b, 'ok').padEnd(28), 'casual', row(f.id, ...a, 'casual').padEnd(34), 'hold', row(f.id, ...a, 'hold')); }
// escape each island: sell everything, buy upgrades in a sensible order, count catches
const plans = [['shrimp', 'bamboo', 'jig', 'spinning', 'fiberglass'], ['popper', 'baitcaster', 'carbon'], ['spoon', 'arbor', 'graphite'], ['glow_squid', 'lever', 'jigging'], ['teaser', 'titan', 'big_game']];
const eq = { rod: 'driftwood', reel: 'handline', bait: 'bread' };
ISLANDS.forEach((isl, k) => {
  let sum = 0, tsum = 0, casts = 0; const N = 300, start = { ...eq };
  for (let g = 0; g < N; g++) {
    Object.assign(eq, start); let money = 0, n = 0; const todo = [...plans[k]];
    while (todo.length || money < isl.passage.price) {
      casts++; const hotspot = r() < 0.4, c = rollCatch({ where: isl.id, bait: eq.bait, rod: eq.rod, hotspot, r }), f = play(c, eq.rod, eq.reel, 'casual');
      tsum += f.time + 14; if (f.result !== 'landed') continue;
      n++; money += c.value;
      while (todo.length && money >= GEAR_BY_ID[todo[0]].price) { const G = GEAR_BY_ID[todo.shift()]; money -= G.price; eq[G.kind] = G.id; }
      if (n > 2000) break;
    }
    sum += n;
  }
  console.log(isl.id, 'catches to escape', (sum / N).toFixed(1), 'casts', (casts / N).toFixed(1), 'minutes', (tsum / N / 60).toFixed(1));
});
