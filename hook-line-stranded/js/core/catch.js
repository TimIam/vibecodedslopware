// What is on the end of the line. Used by fishing and by the tournament AI.
import { FISH, JUNK, FISH_BY_ID, RARITY } from '../data/fish.js';
import { locationInfo } from '../data/islands.js';
import { GEAR_BY_ID } from '../data/gear.js';
import { clamp } from './util.js';

const rare = { common: 0, uncommon: 1, rare: 2, legendary: 3 };

// where: location id. hotspot: true when the cast landed on a swirl. r: random function.
// luck: extra luck on top of the bait's. favour: {fishId: weight multiplier} (fishing grounds in the Open Blue).
export function rollCatch({ where, bait = 'bread', rod = 'driftwood', hotspot = false, r = Math.random, noJunk = false, luck: extra = 0, favour = null }) {
  const loc = locationInfo(where), b = GEAR_BY_ID[bait], luck = (b?.stats.luck || 0) + extra + (hotspot ? 0.3 : 0);
  if (!noJunk && r() < loc.junkRate * (hotspot ? 0.3 : 1)) {
    const chest = r() < 0.025 + luck * 0.02;
    const j = chest ? JUNK.find(x => x.id === 'chest') : JUNK.filter(x => x.id !== 'chest')[Math.floor(r() * (JUNK.length - 1))];
    const value = Math.round(j.value * (1 + loc.index * (j.id === 'chest' ? 4 : 1.5)));
    return { kind: 'junk', id: j.id, name: j.name, kg: j.kg, m: j.m, value, rarity: j.id === 'chest' ? 'rare' : 'common', materials: j.materials, where, blurb: j.blurb };
  }
  const pool = FISH.filter(f => f.island === where);
  const weights = pool.map(f => {
    let w = RARITY[f.rarity].weight * (1 + rare[f.rarity] * luck * 1.6);
    if (f.baits.includes(bait)) w *= 1.8 + rare[f.rarity] * 0.5;
    // the legend wants one of its own baits
    if (f.rarity === 'legendary' && !f.baits.includes(bait)) w *= 0.05;
    // bread does not tempt predators
    if (bait === 'bread' && f.rarity === 'rare') w *= 0.3;
    if (favour?.[f.id]) w *= favour[f.id];
    return w;
  });
  let t = r() * weights.reduce((a, c) => a + c, 0), i = 0;
  while (i < pool.length - 1 && (t -= weights[i]) > 0) i++;
  return makeFish(pool[i].id, { where, r, sizeBoost: hotspot ? 0.12 : 0, rod });
}

export function makeFish(id, { where, r = Math.random, sizeBoost = 0, size } = {}) {
  const f = FISH_BY_ID[id];
  // most fish are smallish, a few are monsters
  const q = size ?? clamp(Math.pow(r(), 1.7) + sizeBoost * r(), 0, 1);
  const m = f.m[0] + (f.m[1] - f.m[0]) * q;
  const kg = f.kg[0] + (f.kg[1] - f.kg[0]) * Math.pow(q, 1.6);
  const value = Math.max(1, Math.round(f.price * (0.55 + q * 1.1 + (q > 0.85 ? (q - 0.85) * 4 : 0))));
  const quality = q > 0.9 ? 'Trophy' : q > 0.65 ? 'Big' : q > 0.3 ? 'Good' : 'Small';
  return { kind: 'fish', id, name: f.name, sci: f.sci, kg: +kg.toFixed(3), m: +m.toFixed(3), q, quality, value, rarity: f.rarity, fight: f.fight, where: where || f.island, blurb: f.blurb };
}
