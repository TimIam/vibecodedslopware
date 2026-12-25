// Aisle of the Damned: who is in the water, and what that means (docs/SWIMMING.md). Pure: no DOM, no three.
//
//   def.water                 how a monster takes to water: 'swim' | 'fly' | 'avoid' | 'fish' (waterKind below; js/world.js puts it on every def)
//   createSwim(zone, solid, walk)  ->  one zone's water, or null where nobody can swim (ponds, bays, city basins stay shut)
//     solid: the ground with the water open (nav.js outdoorSurface without the low walls), walk: with them, as it always was
//     .touch(e, kind)         sets the fields everybody reads, from where e stands now and stood at the last call:
//         e.wet       metres of water under it (0 on land, and on a bridge)
//         e.swimming  boolean: past SWIM, until it is back under SWIM_OUT (so it does not flicker), or still under a deck
//         e.deck      the bridge it walks over water on, or null;  e.under: the bridge it is in the water beneath, or null
//         e.waterPace what its speed is multiplied by (js/combat.js moveSpeed)
//     .surface(e, kind)       the canStand it moves and finds its way on: { swim: solid, fly: solid, avoid: walk, fish: deep water }
//     .step(e, x, z)          where a step to (x, z) may end: nobody goes over the rail of a deck
//     .detour(e, tx, tz, t)   a spot to go to first when a deck's rail lies on the straight way to (tx, tz), else null
//                             t: whoever stands there (somebody under a deck is not on it)
// A bridge: over its end you walk on the deck, in the water you go on beneath it, and neither changes on the way.
import { deckDistance } from './water.js';

export const WADE = 0.3, SWIM = 1.0, SWIM_OUT = 0.8;
export const WADE_PACE = 0.85, SWIM_PACE = 0.7;
export const FISH_DEPTH = 1.2;            // a fish lives where the water is at least this deep
export const FISH_GRACE = 1;              // seconds a fish waits for a target that has left the water
const RAIL = 0.4;                         // a body on a deck stays this far from its side

// ---- how each monster takes to water: by id, else by model, else by family. A def that says so itself (water: 'fish') keeps it.
const BY_ID = {
  outlet_imp: 'avoid',                    // a furnace imp would go out
  overstock_heap: 'avoid',                // wet cardboard
  boss_grubb: 'avoid', sackcloth_scarecrow: 'avoid', hollow_scarecrow: 'avoid', straw_magistrate: 'avoid',
};
const BY_MODEL = {
  mon_wasp: 'fly', mon_bat: 'fly', mon_crow: 'fly', mon_wisp: 'fly', mon_drake: 'fly', mon_deep_glowbat: 'fly', mon_lost_umbrella: 'fly', mon_umbrella: 'fly',
  mon_imp: 'swim', mon_frostling: 'swim', mon_eel: 'swim', mon_gremlin: 'swim',
  mon_golem: 'avoid', mon_clockwork: 'avoid', mon_scarecrow: 'avoid', mon_dustling: 'avoid', mon_dust_bunnies: 'avoid', mon_ember_hound: 'avoid',
};
const BY_FAMILY = {
  vermin: 'swim', spider: 'swim', ooze: 'swim', insect: 'swim', beast: 'swim', humanoid: 'swim', shrunken: 'swim', undead: 'swim', fungal: 'swim', plant: 'swim',
  crustacean: 'swim', mimic: 'swim', fae: 'swim', bird: 'fly', spirit: 'fly', dragonkin: 'fly', construct: 'avoid', elemental: 'avoid',
};
export const waterKind = def => def.water || (def.worldBoss ? 'avoid' : BY_ID[def.id] || BY_MODEL[def.model] || BY_FAMILY[def.family] || 'avoid');

export function createSwim(zone, solid, walk) {
  const water = zone?.water;
  if (!water) return null;
  const { depth, bridges } = water;
  const under = (x, z) => { for (const b of bridges) if (Math.abs(b.x - x) < b.len && Math.abs(b.z - z) < b.len && deckDistance(b, x, z) === 0) return b; return null; };
  const deep = (x, z) => depth(x, z) >= FISH_DEPTH && solid(x, z);
  deep.clearLine = (x, z, tx, tz) => {
    if (!deep(tx, tz)) return false;
    for (let d = Math.hypot(tx - x, tz - z), n = Math.ceil(d / 0.6), i = 1; i < n; i++) if (depth(x + (tx - x) * i / n, z + (tz - z) * i / n) < FISH_DEPTH) return false;
    return solid.clearLine(x, z, tx, tz);
  };
  deep.seeLine = solid.seeLine; deep.water = true;
  const surfaces = { swim: solid, fly: solid, avoid: walk, fish: deep };

  function touch(e, kind = 'swim') {
    if (kind === 'fly') { e.wet = 0; e.swimming = false; e.deck = e.under = null; e.waterPace = 1; return e; }
    const d = depth(e.x, e.z);
    if (kind === 'fish') { e.wet = Math.max(0, d); e.swimming = true; e.deck = e.under = null; e.waterPace = 1; return e; }
    const b = d > 0 && bridges.length ? under(e.x, e.z) : null;
    // on the boards or beneath them? As it came: in the water a moment ago (or under this one already) goes beneath
    const dry = !!b && e.under !== b && (e.deck === b || !(e.wet > 0));
    if (b && (dry || kind === 'avoid')) { e.deck = b; e.under = null; e.wet = 0; e.swimming = false; e.waterPace = 1; return e; }
    e.deck = null; e.under = b;
    e.wet = d > 0 ? d : 0;
    e.swimming = kind !== 'avoid' && (d >= SWIM || !!e.swimming && (d >= SWIM_OUT || !!b && d >= WADE));
    e.waterPace = e.swimming ? SWIM_PACE : e.wet >= WADE ? WADE_PACE : 1;
    return e;
  }
  return { depth, bridges, surfaces, touch, surface: (e, kind = 'swim') => surfaces[kind] || solid, under, RAIL };
}
