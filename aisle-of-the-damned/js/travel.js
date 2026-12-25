// Aisle of the Damned: getting about a world of 30 zones 1.28 km across.
//
//   The Runaway Trolley (a mount). X (rebindable: "Ride the trolley") summons a shopping trolley in 1.5 s standing
//   still, out of combat, in a field or a town. Riding it you go 60% faster, capped at 9.2 m/s: the live servers let a
//   walker cover 9.5 m/s, so a trolley never earns a "position restored". You fall off when you are hit, when you cast
//   or attack, when a fight starts near you, in PvP, or when you go indoors or underground.
//
//   Overnight Shipping (flight-master travel). Every town (the five capitals, each zone's plaza and Brindlemarket) has a
//   Loading Dock with a clerk. Talk to a clerk once to put that dock on your route card; from any dock you can then
//   ship yourself to any dock on the card, packed in a produce crate, for a fare that grows with the roads skipped and
//   your level. Offline (the local world) only for now: online the server checks every step you take and has no rule
//   for a crate yet, so the clerk says so and ships nobody (see docs/MASSIVE-WORLD.md "Travel").
//
// The model of the trolley is a placeholder built from boxes in js/ui-travel.js; Codex owns the art.
import * as W from './world.js';
import { WADE } from './swim.js';

export const MOUNT = { name: 'Runaway Trolley', mult: 1.6, cap: 9.2, summon: 1.5 };
// a speed while riding: faster, never past the cap, never slower than walking (a snare still bites: base is snared)
export const mountSpeed = base => (base > 0 ? Math.max(base, Math.min(MOUNT.cap, base * MOUNT.mult)) : base);

// The road network as a graph: world.js CONNECTIONS, plus Brindlemarket ('town') off the Middling Wood.
function neighbors(id) {
  if (id === 'town') return ['middling_wood'];
  const out = (W.ZONE[id]?.neighbors || []).map(n => n.zone);
  if (id === 'middling_wood') out.push('town');
  return out;
}
// roads between two places (0 = the same place, Infinity = no way there)
export function hops(from, to) {
  if (from === to) return 0;
  const seen = new Set([from]); let ring = [from], d = 0;
  while (ring.length) {
    d++; const next = [];
    for (const a of ring) for (const b of neighbors(a)) { if (b === to) return d; if (!seen.has(b)) { seen.add(b); next.push(b); } }
    ring = next;
  }
  return Infinity;
}
// the fare: a couple of gold a road at level 1, about 15 a road at 25 (a quest at 25 pays ~240)
export const fare = (roads, level) => (roads > 0 && isFinite(roads) ? roads * (2 + Math.ceil(Math.max(1, level) / 2)) : 0);
const cityOf = id => { const c = W.ZONE[id]?.city; return c && id !== 'middling_wood' ? W.CITIES.find(x => x.id === c)?.name : null; };
export const placeName = id => (id === 'town' ? 'Brindlemarket' : cityOf(id) ? `${cityOf(id)}, ${W.ZONE[id].name}` : W.ZONE[id]?.name || id);

const CLERKS = ['Dock Clerk Pallet', 'Dock Clerk Shrinkwrap', 'Dock Clerk Forklift', 'Dock Clerk Waybill', 'Dock Clerk Tare'];

/** Where a place's dock clerk stands: the first free spot round where you arrive. */
export function dockPoint(canStand, [sx, sz]) {
  const ok = (x, z) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => canStand(x + dx * 0.9, z + dz * 0.9));
  for (let r = 6; r <= 30; r += 1.5) for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2 + 0.4, x = sx + Math.cos(a) * r, z = sz + Math.sin(a) * r;
    if (ok(x, z)) return [+x.toFixed(2), +z.toFixed(2)];
  }
  return null;
}

// Adds the trolley and the docks to a game made by createGame (game.js). deps: { say, online, townSpawn }.
export function attachTravel(G, { say, online = () => false, townSpawn = () => [0, 0] }) {
  const T = { summon: null, riding: false, taken: 0, heroRef: null, docks: new Map() };
  G.travelState = T;
  const here = () => (G.mode === 'town' ? 'town' : G.mode === 'field' ? G.zoneId : null);

  // ---------- the dock: a free spot a few metres from where you arrive in town
  function dockSpot() {
    const key = here(); if (!key || !G.world?.canStand) return null;
    if (T.docks.has(key)) return T.docks.get(key);
    const at = dockPoint(G.world.canWalk || G.world.canStand, G.mode === 'town' ? townSpawn() : (G.zone.city ? [0, 4] : [0, 0]));
    const name = CLERKS[[...key].reduce((s, c) => s + c.charCodeAt(0), 0) % CLERKS.length];
    const d = at && { id: 'dock:' + key, place: key, x: at[0], z: at[1], name };
    T.docks.set(key, d); return d;
  }
  const known = () => (G.char?.quests ? (G.char.quests.docks ||= []) : []);
  G.dockList = () => {
    const from = here(), lv = G.char?.level || 1;
    return known().filter(p => p !== from).map(p => ({ to: p, name: placeName(p), roads: hops(from, p), fare: fare(hops(from, p), lv) }))
      .filter(o => isFinite(o.roads)).sort((a, b) => a.roads - b.roads || a.name.localeCompare(b.name));
  };
  G.dockHere = () => dockSpot();
  G.shipTo = to => {
    const from = here();
    if (online()) return { ok: false, reason: 'Overnight Shipping is local-world only for now: the live server checks every step and has no rule for a crate yet.' };
    if (!from || !dockSpot()) return { ok: false, reason: 'There is no loading dock here.' };
    const d = dockSpot(); if (Math.hypot(G.hero.x - d.x, G.hero.z - d.z) > 4) return { ok: false, reason: 'Stand at the loading dock first.' };
    if (G.inCombat()) return { ok: false, reason: 'The clerk will not pack anyone who is still fighting.' };
    if (!known().includes(to)) return { ok: false, reason: 'That dock is not on your route card yet.' };
    const roads = hops(from, to), cost = fare(roads, G.char.level);
    if (!isFinite(roads) || roads === 0) return { ok: false, reason: 'No route.' };
    if (G.char.gold < cost) return { ok: false, reason: `The fare is ${cost}g and you have ${G.char.gold}g.` };
    G.char.gold -= cost;
    dismount(null);
    if (to === 'town') G.enter('town', {}); else G.enter('field', { zone: to });
    const nd = dockSpot();
    if (nd) { G.hero.x = nd.x + 1.6; G.hero.z = nd.z + 1.2; if (!G.world.canStand(G.hero.x, G.hero.z)) { G.hero.x = nd.x; G.hero.z = nd.z + 1.4; } }
    say(`${cost}g, a produce crate and a long night on the back of a van. You climb out at ${placeName(to)}, smelling faintly of leeks.`, 'loot');
    return { ok: true, fare: cost, to };
  };

  const baseInteractables = G.interactables, baseInteract = G.interact;
  G.interactables = () => {
    const out = baseInteractables();
    if ((G.mode === 'town' || G.mode === 'field') && G.char) { const d = dockSpot(); if (d) out.push({ id: d.id, kind: 'dock', label: `${d.name} (Loading Dock)`, x: d.x, z: d.z, model: 'staff_stocker' }); }
    return out;
  };
  G.interact = id => {
    if (typeof id === 'string' && id.startsWith('dock:')) {
      const d = dockSpot(); if (!d || d.id !== id) return false;
      if (G.pvp?.active) return false;
      if (!online() && !known().includes(d.place)) { known().push(d.place); say(`${d.name} stamps your route card: ${placeName(d.place)} is a stop on Overnight Shipping now.`, 'quest'); }
      G.ui = 'dock'; return true;
    }
    return baseInteract(id);
  };

  // ---------- the trolley
  function dismount(why) {
    const was = T.riding || T.summon;
    T.riding = false; T.summon = null;
    if (was && why) say(why, 'warn');
  }
  G.mountUp = () => {
    const h = G.hero;
    if (T.riding) { dismount(null); say('You step off the trolley and leave it by a bin.'); return { ok: true, riding: false }; }
    if (!h?.alive) return { ok: false, reason: 'dead' };
    if (G.mode !== 'field' && G.mode !== 'town') { say('No trolleys indoors or underground. Store policy.', 'warn'); return { ok: false, reason: 'indoors' }; }
    if (G.pvp?.active || G.inCombat()) { say('You cannot fetch a trolley in the middle of a fight.', 'warn'); return { ok: false, reason: 'combat' }; }
    if (h.wet >= WADE) { say('A trolley sinks. Get out of the water first.', 'warn'); return { ok: false, reason: 'in the water' }; }
    if (T.summon) return { ok: false, reason: 'already fetching' };
    T.summon = { until: G.time + MOUNT.summon, x: h.x, z: h.z, taken: h.stats.dmgTaken };
    return { ok: true, summoning: true };
  };
  // game.js: you sat down to eat or cast a line. Off the trolley, and one still on its way is sent back, or it would
  // roll up mid-cast and end it.
  G.leaveTrolley = () => { if (T.riding) G.mountUp(); else T.summon = null; };
  G.mountSpeed = base => (T.riding ? mountSpeed(base) : base);
  G.riding = () => T.riding;
  G.mountState = () => ({ riding: T.riding, summoning: !!T.summon, left: T.summon ? Math.max(0, T.summon.until - G.time) : 0 });

  const baseCast = G.cast, baseAttack = G.attack;
  G.cast = (...a) => { if (T.riding || T.summon) dismount(null); return baseCast(...a); };
  G.attack = (...a) => { if (T.riding || T.summon) dismount(null); return baseAttack(...a); };

  const baseStep = G.step;
  G.step = dt => {
    baseStep(dt);
    const h = G.hero;
    if (!h || G.mode === 'title') return;
    if (!T.riding && !T.summon) return;
    if (G.mode !== 'field' && G.mode !== 'town') return dismount(null);
    if (!h.alive) return dismount(null);
    if (G.pvp?.active) return dismount('The trolley rolls off without you.');
    if (h.wet >= WADE) return dismount('You leave the trolley on the bank.');
    if (T.summon) {
      if (h.stats.dmgTaken > T.summon.taken || G.inCombat()) return dismount('Something hits you and the trolley rolls away.');
      if (Math.hypot(h.x - T.summon.x, h.z - T.summon.z) > 0.3 && h.moving) { T.summon = null; return; }   // walking off cancels it quietly
      if (G.time >= T.summon.until) { T.summon = null; T.riding = true; if (h.stealthed) { h.stealthed = false; G.pvp?.reveal(); }      // nobody sneaks on that wheel
        T.taken = h.stats.dmgTaken; T.heroRef = h; say(`You hop on the back of a ${MOUNT.name}. One wheel squeaks. (X again to get off.)`); }
      return;
    }
    if (h !== T.heroRef) { T.heroRef = h; T.taken = h.stats.dmgTaken; }    // a new zone: a new hero, same trolley
    if (h.stats.dmgTaken > T.taken) return dismount('You are knocked off your trolley!');
    if (G.inCombat() || h.casting) return dismount('You hop off the trolley to fight.');
  };
  return T;
}
