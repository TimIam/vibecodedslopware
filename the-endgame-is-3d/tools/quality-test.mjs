#!/usr/bin/env node
// The quality governor on made-up frame times (no browser): node the-endgame-is-3d/tools/quality-test.mjs
// Each case feeds frames of a length that depends on the tier in force (a pretend GPU) and checks where it settles
// and how often it moved.
import { createGovernor, TIERS, TIER_MAX, parseQuality } from '../js/quality3d.js';

let failed = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${extra ? '  ' + extra : ''}`); if (!cond) failed++; };
// runs `seconds` of frames; cost(tier, tSec) → the frame's ms
function run(gov, seconds, cost, trace) {
  let t = 0, changes = 0;
  while (t < seconds * 1000) {
    const ms = cost(gov.tier, t / 1000);
    t += ms;
    const to = gov.frame(ms);
    if (to != null) { changes++; trace?.push([+(t / 1000).toFixed(1), to]); }
  }
  return changes;
}
const vsync = ms => Math.ceil(ms / (1000 / 60) - 1e-9) * (1000 / 60);   // a 60 Hz screen: whole refreshes

{ // a fast GPU: stays at the top and never moves
  const g = createGovernor({ tier: 4 });
  const n = run(g, 120, () => vsync(6));
  ok('fast GPU holds the top tier', g.tier === 4 && n === 0, `tier ${g.tier}, ${n} changes`);
}
{ // a laptop GPU that manages 60 at tier 2 and below, 40 at tiers 3 and 4
  const g = createGovernor({ tier: 4 }), tr = [];
  const n = run(g, 600, tier => vsync(tier >= 3 ? 25 : 12), tr);
  ok('laptop settles at tier 2', g.tier === 2, `tier ${g.tier}`);
  ok('laptop: first step down after about 2 s', tr[0] && tr[0][0] >= 2 && tr[0][0] <= 5 && tr[0][1] === 3, JSON.stringify(tr.slice(0, 3)));
  ok('laptop: at most a few tries in ten minutes (no flicker)', n <= 9, `${n} changes: ${JSON.stringify(tr)}`);
  // every try upward is further apart than the last
  const ups = tr.filter(([, to], i) => i && to > tr[i - 1][1]).map(([t]) => t);
  ok('laptop: tries upward back off', ups.every((t, i) => i < 2 || t - ups[i - 1] >= (ups[i - 1] - ups[i - 2]) * 0.99) && g.ceiling === 2, `ups at ${ups} ceiling ${g.ceiling}`);
}
{ // a phone that only makes its frame time at the floor
  const g = createGovernor({ tier: 2 }), tr = [];
  run(g, 600, tier => vsync([14, 24, 30, 40, 50][tier]), tr);
  ok('phone goes to the floor and stays', g.tier === 0 && g.ceiling === 0 && tr.length <= 8 && tr[tr.length - 1][0] < 90, JSON.stringify(tr));
}
{ // too slow even at the floor, but lower tiers do help: stays at the floor, never below it
  const g = createGovernor({ tier: 4 });
  run(g, 120, tier => 30 + tier * 12);
  ok('never below the floor', g.tier === 0);
}
{ // the frame is waiting for something else (CPU, a 30 Hz screen): lowering buys nothing, so quality is not thrown away
  const g = createGovernor({ tier: 4 }), tr = [];
  const n = run(g, 1200, () => 33.3, tr);
  ok('no gain: goes back up', g.tier >= 3, `tier ${g.tier} ${JSON.stringify(tr)}`);
  const tops = tr.filter(([, to]) => to === 4).map(([t]) => t);
  ok('no gain: five looks at the floor in 20 minutes, further and further apart', n <= 25 && tops.every((t, i) => i < 2 || t - tops[i - 1] > (tops[i - 1] - tops[i - 2]) * 1.5), `${n} changes, back at the top at ${tops}`);
}
{ // bound by pixels on a 1x screen: tiers 4, 3 and 2 draw the same pixels and cost the same; 1 and 0 are fewer
  const g = createGovernor({ tier: 4 }), tr = [];
  run(g, 600, tier => vsync(tier >= 2 ? 26 : 14), tr);
  ok('pixel-bound laptop gets down to tier 1 and stays', g.tier === 1 && g.ceiling === 1, JSON.stringify(tr));
}
{ // a heavy moment, then calm: comes down, then climbs back
  const g = createGovernor({ tier: 4 }), tr = [];
  run(g, 20, tier => vsync(tier >= 3 ? 26 : 13), tr);
  const low = g.tier;
  run(g, 400, () => vsync(8), tr);
  ok('heavy then calm: down then back to the top', low === 2 && g.tier === 4, `low ${low}, now ${g.tier} ${JSON.stringify(tr)}`);
}
{ // hitches and a hidden tab do not count
  const g = createGovernor({ tier: 4 });
  let i = 0;
  const n = run(g, 60, () => (++i % 40 === 0 ? 900 : vsync(7)));
  ok('spikes are ignored', g.tier === 4 && n === 0);
}
{ // the dead band: 55 a second is neither slow nor fast
  const g = createGovernor({ tier: 2 });
  const n = run(g, 120, () => 18.2);
  ok('dead band: nothing moves', n === 0 && g.tier === 2);
}
{ // a short dip (under 2 s) is not enough
  const g = createGovernor({ tier: 4 });
  const n = run(g, 60, (tier, t) => (t % 10 < 1.4 ? 30 : vsync(7)));
  ok('short dips do not step down', n === 0, `${n} changes`);
}
{ // hold(): a level being built
  const g = createGovernor({ tier: 4 });
  g.hold(3000);
  const n = run(g, 2.5, () => 40);
  ok('hold() ignores frames', n === 0);
}
{ // limits and manual
  const g = createGovernor({ tier: 4, min: 1 });
  run(g, 60, tier => 30 + tier * 12);
  ok('min is respected', g.tier === 1);
  ok('parseQuality', parseQuality('low').tier === 2 && !parseQuality('low').auto && parseQuality('high').tier === TIER_MAX && parseQuality('auto').auto && parseQuality(null).auto && parseQuality('0').tier === 0 && parseQuality('9').tier === TIER_MAX);
  ok('tiers are ordered', TIERS.every((t, i) => !i || (t.pr >= TIERS[i - 1].pr && t.shadow >= TIERS[i - 1].shadow && t.grass >= TIERS[i - 1].grass && t.outline >= TIERS[i - 1].outline)));
}
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
