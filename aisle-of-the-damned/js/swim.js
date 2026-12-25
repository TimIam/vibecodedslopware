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
//     .surface: a grazing animal stays on the land until it bolts (e.bolt)
//     .rail(e, x, z)          where a step to (x, z) ends: [x, z], short of the rail for somebody on a deck
//     .detour(e, tx, tz, t)   a spot to go to first when a deck's rail lies on the straight way to (tx, tz), else null
//                             t: whoever stands there (somebody under a deck is not on it)
//     .settle(e, kind)        something threw it where it cannot be (a fish on land, a golem in the river): back it goes
//     .route(e, m, range)     the way of a click or an auto-run to m { x, z, follow? }: [[x, z], ...], null (straight on) or []
//                             as js/nav.js pathTo. Over a bridge when that is not much longer (BRIDGE_*), else through the water
//   inWater(e)                may a fish go for it?
// A bridge: over its end you walk on the deck, in the water you go on beneath it, and neither changes on the way.
import { deckDistance } from './water.js';
import { pathTo, navCache } from './nav.js';

export const WADE = 0.3, SWIM = 1.0, SWIM_OUT = 0.8;
export const WADE_PACE = 0.85, SWIM_PACE = 0.7;
export const FISH_DEPTH = 1.2;            // a fish lives where the water is at least this deep
export const FISH_GRACE = 1;              // seconds a fish waits for a target that has left the water
const BRIDGE_X = 1.15, BRIDGE_PLUS = 12;   // a dry way this much longer (times, plus metres) than the swim is still the better one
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

export const inWater = e => !!e && (!!e.swimming || e.wet >= WADE);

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

  // livestock keeps out of the water unless it bolts; once in it, it comes out as it went in
  const surface = (e, kind = 'swim') => (e.def?.livestock && !e.bolt && !(e.wet > 0) && walk(e.x, e.z) ? walk : surfaces[kind] || solid);

  // ---- decks. (t, s): metres along a bridge and across it, from its middle
  const across = (b, x, z) => -(x - b.x) * b.uz + (z - b.z) * b.ux, along = (b, x, z) => (x - b.x) * b.ux + (z - b.z) * b.uz;
  const spot = (b, t, s) => [b.x + b.ux * t - b.uz * s, b.z + b.uz * t + b.ux * s];
  function rail(e, x, z) {
    const b = e.deck;
    if (!b) return [x, z];
    const t = along(b, x, z), s = across(b, x, z), lim = b.w / 2 - RAIL, was = Math.abs(across(b, e.x, e.z));
    if (Math.abs(s) <= lim || Math.abs(t) >= b.len / 2 || depth(...spot(b, t, Math.sign(s) * (b.w / 2 + 0.3))) <= 0) return [x, z];
    const step = Math.hypot(x - e.x, z - e.z), at = spot(b, t, Math.sign(s) * Math.max(lim, Math.min(Math.abs(s), was - step / 2)));      // too near the edge already: in a little with every step
    return solid(...at) ? at : [e.x, e.z];
  }
  // the part of a way that lies over a deck: [first, last] as shares of it, or null
  function over(b, x, z, tx, tz) {
    const t0 = along(b, x, z), s0 = across(b, x, z), dt = along(b, tx, tz) - t0, ds = across(b, tx, tz) - s0;
    let u0 = 0, u1 = 1;
    for (const [p, d, h] of [[t0, dt, b.len / 2], [s0, ds, b.w / 2]]) {
      if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) return null; continue; }
      const a = (-h - p) / d, c = (h - p) / d;
      u0 = Math.max(u0, Math.min(a, c)); u1 = Math.min(u1, Math.max(a, c));
      if (u0 >= u1) return null;
    }
    return [u0, u1];
  }
  function detour(e, tx, tz, t = null) {
    let best = null, near = Infinity;
    const x = e.x, z = e.z;
    for (const b of bridges) {
      const reach = b.len / 2 + b.w, l2 = (tx - x) ** 2 + (tz - z) ** 2 || 1, k = Math.max(0, Math.min(1, ((b.x - x) * (tx - x) + (b.z - z) * (tz - z)) / l2));
      if (Math.hypot(x + (tx - x) * k - b.x, z + (tz - z) * k - b.z) > reach) continue;
      const o = over(b, x, z, tx, tz);
      if (!o || o[0] >= near) continue;
      const wetAt = u => depth(x + (tx - x) * u, z + (tz - z) * u) > 0.02, goal = o[1] === 1 && wetAt(1) && (!t || t.deck === b);
      const up = e.deck === b || (!(e.wet > 0) && !wetAt(o[0]));      // does this way go on over the boards?
      if (up ? goal || !wetAt(o[1]) : !goal) continue;
      // off a deck round the post at one of its ends, on the side it wants; onto one over an end
      const s = goal ? 0 : Math.sign(across(b, tx, tz)) * (b.w / 2 + 0.8);
      for (const end of [-1, 1]) {
        const p = spot(b, end * (b.len / 2 + (goal ? 0.6 : 0.9)), s), post = spot(b, end * (b.len / 2 + 0.6), 0);
        const d = Math.hypot(p[0] - x, p[1] - z) + Math.hypot(tx - p[0], tz - p[1]);
        if (Math.hypot(p[0] - x, p[1] - z) < 0.45 || !solid(...p)) continue;
        if (!best || near !== o[0] || d < best.d) { best = { at: e.deck === b && !goal && Math.abs(along(b, x, z)) < b.len / 2 - 1 ? post : p, d }; near = o[0]; }
      }
    }
    return best && best.at;
  }

  function settle(e, kind) {
    if (kind !== 'avoid' && kind !== 'fish') return false;
    const d = depth(e.x, e.z), ok = kind === 'fish' ? d >= FISH_DEPTH : d <= 0 || !!e.deck;
    if (ok) { (e.safe ||= [0, 0])[0] = e.x; e.safe[1] = e.z; return false; }
    let at = e.safe;
    for (let r = 0.5; !at && r <= 16; r += 0.5) for (let i = 0; i < 16 && !at; i++) { const x = e.x + Math.cos(i * 0.3927) * r, z = e.z + Math.sin(i * 0.3927) * r; if (surfaces[kind](x, z)) at = [x, z]; }
    if (at) { e.x = at[0]; e.z = at[1]; e.nav = null; }
    return !!at;
  }

  // ---- the way to a click
  // metres as they feel: a stretch in the water counts for as long as it takes; .wet: is there any
  function cost(x, z, pts, tx, tz) {
    let c = 0, wet = false;
    for (const [px, pz] of pts?.length ? pts : [[tx, tz]]) {
      const l = Math.hypot(px - x, pz - z), n = Math.max(1, Math.ceil(l / 1.5));
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, d = depth(x + (px - x) * u, z + (pz - z) * u); if (d > 0) wet = true; c += l / n / (d >= SWIM ? SWIM_PACE : d >= WADE ? WADE_PACE : 1); }
      x = px; z = pz;
    }
    return { c, wet };
  }
  const far = (x, z, pts) => { let c = 0; for (const [px, pz] of pts) { c += Math.hypot(px - x, pz - z); x = px; z = pz; } return c; };
  const bank = (x, z) => { if (walk(x, z)) return [x, z]; for (let r = 0.3; r <= 1.8; r += 0.3) for (let i = 0; i < 12; i++) { const px = x + Math.cos(i * 0.5236) * r, pz = z + Math.sin(i * 0.5236) * r; if (walk(px, pz)) return [px, pz]; } return null; };
  function dryWay(e, m, range) {
    const a = bank(e.x, e.z), b = depth(m.x, m.z) <= 0 || under(m.x, m.z) ? bank(m.x, m.z) : null;
    if (!a || !b) return null;
    const p = pathTo(walk, ...a, ...b, range, walk._heroCache ||= navCache());
    if (p && !p.length) return null;
    const out = p ? p.slice() : [b];
    if (Math.hypot(out.at(-1)[0] - b[0], out.at(-1)[1] - b[1]) > Math.max(1.5, range)) return null;      // it ends on the wrong bank
    if (a[0] !== e.x || a[1] !== e.z) out.unshift(a);
    else if (!p) return { straight: true };
    if (b[0] !== m.x || b[1] !== m.z) out.push([m.x, m.z]);
    return { pts: out };
  }
  function route(e, m, range = 0.15) {
    if (m.way && Math.hypot(m.x - m.wayX, m.z - m.wayZ) > 6) m.way = null;      // whoever it follows has moved on: think again
    if (e.wet > 0) m.way = null;
    if (m.way === 'dry') { const d = dryWay(e, m, range); if (d) return d.straight ? null : d.pts; m.way = null; }
    const via = detour(e, m.x, m.z, m.follow), from = via || [e.x, e.z];
    const p = pathTo(solid, ...from, m.x, m.z, range, solid._heroCache ||= navCache());
    const wet = via ? [via, ...(p || [[m.x, m.z]])] : p;
    if (p && !p.length) return p;
    if (!(e.wet > 0) && m.way !== 'wet') {
      const w = cost(e.x, e.z, wet, m.x, m.z);
      if (w.wet) {
        const d = dryWay(e, m, range), c = d ? far(e.x, e.z, d.pts || [[m.x, m.z]]) : Infinity;
        m.way = c <= w.c * BRIDGE_X + BRIDGE_PLUS ? 'dry' : 'wet'; m.wayX = m.x; m.wayZ = m.z;
        if (m.way === 'dry') return d.straight ? null : d.pts;
      }
    }
    if (!via && wet?.length) { const v = detour(e, ...wet[0]); if (v) return [v, ...wet]; }      // a rail on the way to its first bend
    return wet;
  }
  return { depth, bridges, surfaces, touch, surface, under, rail, detour, settle, route };
}
