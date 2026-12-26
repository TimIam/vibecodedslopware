// Aisle of the Damned: getting about a world of 30 zones 1.28 km across.
//
//   The Runaway Trolley (a mount). X (rebindable: "Ride the trolley") summons a shopping trolley in 1.5 s standing
//   still, out of combat, in a field or a town. Riding it you go 60% faster, capped at 9.2 m/s: the live servers let a
//   walker cover 9.5 m/s, so a trolley never earns a "position restored". You fall off when you are hit, when you cast
//   or attack, when a fight starts near you, in PvP, or when you go indoors or underground.
//
//   Horse paths (docs/ROADS.md HORSES; the rules are in js/horse-paths.js). Every town, hub and capital has a stable with a
//   stablehand. The race capitals and Brindlemarket are on everybody's list, any other place once you have walked into it.
//   From a stable, or on the map beside one, you pick a place and ride there: you mount up, ride out along the road,
//   through the zones between and up to the stable at the other end, about 10 s a zone and 45 s at most, untouched and
//   with your hands on the reins. A key skips to the end. Stamped loading docks of an old save count as found.
//
//   The recall. A button and a key: 6 s standing still and unhurt, out of any fight, and you are at the door of your own
//   shop (or home). Once in ten minutes.
//
//   Online the server decides all of it (20261225190000_aotd_horses.sql): it books the ride and moves the character to the
//   other stable at once; the ride is what you see meanwhile, and nothing is sent of it but a picture for other players.
import * as W from './world.js';
import * as H from './horse-paths.js';
import { SITES } from './horse-sites.js';
import { pathTo } from './nav.js';
import { buildCity, plotById } from './city.js';
import { FLATS_DOOR, isStudio, homeZoneOf } from './home.js';
import { WADE } from './swim.js';

export const MOUNT = { name: 'Runaway Trolley', mult: 1.6, cap: 9.2, summon: 1.5 };
// a speed while riding: faster, never past the cap, never slower than walking (a snare still bites: base is snared)
export const mountSpeed = base => (base > 0 ? Math.max(base, Math.min(MOUNT.cap, base * MOUNT.mult)) : base);


export { hops, fare, placeName } from './horse-paths.js';

const HANDS = ['Stablehand Fennick', 'Stablehand Marlow', 'Stablehand Oatley', 'Stablehand Bridie', 'Stablehand Tansy', 'Stablehand Crupper', 'Stablehand Hazel', 'Stablehand Dobbin'];
/** The stable of a place: { id, place, name, site: [x, z, turn], x, z (the stablehand), out (where rides start and end) }. */
const stables = new Map();
export function stableOf(place) {
  if (!stables.has(place)) {
    const site = SITES[place], at = site && H.handAt(site);
    stables.set(place, site ? { id: 'stable:' + place, place, site, x: at[0], z: at[1], out: H.arriveAt(site), name: HANDS[H.PLACES.indexOf(place) % HANDS.length] } : null);
  }
  return stables.get(place);
}
/** Its ground as people who stand there, and the spot where riders come and go, for the scenery and the townsfolk to keep off (game.js standingIn). */
export function stableGround(place) {
  const s = stableOf(place), out = []; if (!s) return out;
  for (let u = -H.FOOT.w; u <= H.FOOT.w; u += 0.65) for (let v = -H.FOOT.back; v <= H.OUT[1] + 0.8; v += 0.62) { if (v > H.FOOT.front && Math.abs(u) > 3) continue; const [x, z] = H.toWorld(s.site, u, v); out.push({ x, z, stable: true }); }
  return out;
}
/** What of it you cannot walk through (the barn, the horse at its rail, the bales, the trough), as boxes for js/nav.js. */
export function stableSolids(place) {
  const s = stableOf(place); if (!s) return [];
  const box = (u, v, hw, hd) => { const [x, z] = H.toWorld(s.site, u, v); return { x, z, hw, hd, rot: s.site[2] }; };
  return [box(0, -1.05, 3.35, 1.45), box(H.HORSE_AT[0] + 0.25, H.HORSE_AT[1] + 0.1, 0.8, 1.35), box(-2.97, 0.94, 0.5, 0.34), box(-0.85, 0.93, 0.78, 0.28)];
}

// ---- the way through a place: from its middle out to the road's end at a border, along the roads and streets drawn there
const near2 = (p, x, z) => (p[0] - x) ** 2 + (p[1] - z) ** 2;
export function wayOut(zone, to) {
  if (!zone) { const c = buildCity('brindlemarket'), g = c.gates[0].door; return [[0, 36], [g[0], g[1] - 4]]; }
  const exit = zone.exits.find(e => e.to === to); if (!exit) return null;
  const lines = [...zone.roads.map(r => r.pts), ...(zone.cityLayout?.streets || []).filter(s => s.kind !== 'ring').map(s => s.pts)];
  let line = zone.roads.filter(r => r.to === exit.id && r.pts.length > 2).map(r => r.pts)[0] || zone.roads.filter(r => r.to === exit.id).map(r => r.pts)[0] || [[exit.x * 0.9, exit.z * 0.9], [exit.x, exit.z]];
  if (near2(line.at(-1), exit.x, exit.z) > near2(line[0], exit.x, exit.z)) line = [...line].reverse();
  const used = new Set([line]);
  // a road that leaves another one further out, or a street of the city: back along that one, to the middle
  for (let k = 0; k < 5 && Math.hypot(...line[0]) > 34; k++) {
    let best = null;
    for (const l of lines) if (!used.has(l)) for (let i = 0; i < l.length; i++) { const d = near2(l[i], ...line[0]), r = Math.min(Math.hypot(...l[0]), Math.hypot(...l.at(-1))); if (r < Math.hypot(...line[0]) - 4 && (!best || d < best.d)) best = { d, l, i }; }
    if (!best || best.d > 60 * 60) break;
    used.add(best.l);
    const inward = Math.hypot(...best.l[0]) <= Math.hypot(...best.l.at(-1));
    line = [...(inward ? best.l.slice(0, best.i + 1) : best.l.slice(best.i).reverse()), ...line];
  }
  return line;
}

// Adds the trolley, the stables, the ride and the recall to a game made by createGame (game.js).
// deps: { say, online, net, clock }. net: js/online.js (its horse() calls); clock: milliseconds, for tests.
export function attachTravel(G, { say, online = () => false, net = null, clock = () => Date.now() }) {
  const T = { summon: null, riding: false, taken: 0, heroRef: null, ride: null, recall: null, busy: null, asking: null, bookAt: 0, veil: 0, found: null, told: 0, asked: new Map(), book: null };
  G.travelState = T;
  const here = () => (G.mode === 'town' ? 'town' : G.mode === 'field' ? G.zoneId : null);

  // ---------- stables and the places you know
  const known = () => { const q = G.char?.quests; if (!q) return []; if (!q.paths) q.paths = [...(q.docks || [])].filter(p => !H.FREE.has(p)); return q.paths; };
  G.knowsPlace = p => H.FREE.has(p) || known().includes(p);
  G.stableHere = () => { const k = here(); return k && G.char ? stableOf(k) : null; };
  // the stable you stand by (within r metres of its stablehand), or null
  G.stableNear = (r = H.RIDE.near) => { const s = G.stableHere(), h = G.hero; return s && h && Math.hypot(h.x - s.x, h.z - s.z) <= r ? s : null; };
  G.horseBoard = () => H.board(known(), G.stableNear()?.place || null, G.char?.level || 1);

  function learn(place, quiet) {
    if (G.knowsPlace(place)) return false;
    known().push(place);
    if (!quiet) { T.found = { place, name: H.placeName(place), zone: H.placeIn(place), levels: H.levelsOf(place) }; say(`Horse path found: ${H.placeName(place)}${H.placeName(place) === H.placeIn(place) ? '' : `, ${H.placeIn(place)}`}. Any stable will take you there from now on.`, 'quest'); }
    return true;
  }
  // Walking into a place finds it. Online the server has the list: it looks where you are and writes it down.
  function discover(place) {
    if (G.knowsPlace(place)) return;
    if (!online()) { learn(place); G.saveLocal?.(); return; }
    const last = T.asked.get(place) ?? -1e9; if (T.asking || clock() - last < 12000) return;
    T.asked.set(place, clock());
    T.asking = net.horse('discoverPlace', place).then(r => { if (r?.ok) { learn(place); G.saveLocal?.(); } }).finally(() => { T.asking = null; });
  }
  // the server's list, once for each character that comes in
  function readBook() {
    if (!online() || T.book === G.char || T.bookAt > clock()) return;
    const who = G.char; T.bookAt = clock() + 15000;
    net.horse('horseBook').then(r => {
      if (!r?.ok || G.char !== who) return;
      T.book = who;
      const here0 = known().slice(); who.quests.paths = (r.data?.places || []).filter(p => H.PLACES.includes(p) && !H.FREE.has(p));
      T.lost = here0.filter(p => !who.quests.paths.includes(p));
      who.quests.recallAt = clock() + Math.max(0, r.data?.recall_left || 0) * 1000;
    });
  }
  let watchT = 0;
  function watch(dt) {
    if ((watchT -= dt) > 0) return; watchT = 0.4;
    readBook();
    const h = G.hero, k = here();
    if (!k || !h.alive || G.pvp?.active || (online() && T.book !== G.char)) return;
    const p = H.placeAt(k, h.x, h.z, SITES[k]); if (p) discover(p);
  }

  const baseInteractables = G.interactables, baseInteract = G.interact;
  G.interactables = () => {
    const out = baseInteractables(), s = G.stableHere();
    if (s) out.push({ id: s.id, kind: 'stable', label: `${s.name} (Stable)`, x: s.x, z: s.z, model: 'customer_villager', rot: s.site[2] });
    return out;
  };
  G.interact = id => {
    if (T.ride) return false;
    stopRecall(null);
    if (typeof id === 'string' && id.startsWith('stable:')) {
      const s = G.stableNear(H.RIDE.reach); if (!s || s.id !== id || G.pvp?.active || !G.hero.alive) return false;
      discover(s.place); G.ui = 'stable'; return true;
    }
    return baseInteract(id);
  };

  // ---------- the ride
  const no = reason => ({ ok: false, reason });
  function whyNot(to) {
    const s = G.stableNear(), h = G.hero;
    if (T.ride || T.busy === 'ride') return 'You are already on your way.';
    if (!h?.alive) return 'You are in no state to ride.';
    if (!s) return 'Stand by a stable first.';
    if (G.inCombat()) return 'No horse will stand still for a fight. Finish it first.';
    if (!G.knowsPlace(to)) return `You have not found the way to ${H.placeName(to)} yet. Walk there once.`;
    if (to === s.place) return 'You are there already.';
    const roads = H.hops(s.place, to), cost = H.fare(roads, G.char.level, to);
    if (!isFinite(roads)) return 'No road goes there.';
    if (G.char.gold < cost) return `The fare is ${cost}g and you have ${G.char.gold}g.`;
    return null;
  }
  // Pick a place at a stable. Offline the answer is there at once; online it is the server's (a promise).
  G.rideTo = to => {
    const why = whyNot(to); if (why) return no(why);
    const from = G.stableNear().place, cost = H.fare(H.hops(from, to), G.char.level, to), out = stableOf(to).out;
    const go = (paid, x, z) => { G.char.gold = Math.max(0, G.char.gold - paid); setOff(from, to, x, z); say(paid ? `You pay ${paid}g and swing into the saddle. Next stop: ${H.placeName(to)}.` : `You swing into the saddle. Next stop: ${H.placeName(to)}.`); return { ok: true, fare: paid, to }; };
    if (!online()) return go(cost, ...out);
    const who = G.char; T.busy = 'ride';
    return (async () => {
      try {
        await G.fieldSettle?.();
        G.fieldHold = true;                    // from here the server has you at the other stable
        const r = await net.horse('rideHorse', from, to);
        if (!r?.ok || G.char !== who) { G.fieldHold = false; return no(plain(r, 'The stable is closed for the moment.')); }
        if (here() !== from) { G.fieldHold = false; land(to, r.data.x, r.data.z); return { ok: true, fare: r.data.fare, to }; }
        return go(r.data.fare, r.data.x, r.data.z);
      } finally { T.busy = null; }
    })();
  };
  const plain = (r, other) => { const m = String(r?.error || '').replace(/^\d+ /, ''); return !m || r?.status === 404 || !(r?.status >= 400 && r.status < 500) ? other : m[0].toUpperCase() + m.slice(1) + (/[.!?]$/.test(m) ? '' : '.'); };

  function setOff(from, to, x, z) {
    const places = H.route(from, to), time = H.rideTime(places.length), s = stableOf(from);
    dismount(null); stopRecall(null); G.stopFishing?.(null); G.stopEating?.(null);
    G.channel = null; G.target = null; G.moveTo = null; G.pending = null; G.ui = null;
    T.ride = { places, i: 0, to, x, z, each: time.each, all: time.all, t: 0, v: 0, gait: 0, d: 0, leg: 0, legs: [], state: 'ride', wait: 0, calm: new Set() };
    net?.setRiding?.(true);
    const [hx, hz] = H.toWorld(s.site, ...H.HORSE_AT);
    G.hero.x = hx; G.hero.z = hz; G.hero.face = s.site[2]; G.hero.stealthed = false;
    legsOf(T.ride, [hx, hz]);
  }
  const dry = () => G.world.canWalk || G.world.canStand;      // a horse keeps to the land and the bridges
  const canStand = (x, z) => dry() ? dry()(x, z) : true;
  // from a stable to the road: round whatever stands in between
  function link(a, b) { const p = pathTo(dry(), a[0], a[1], b[0], b[1], 1.5) || []; return [a, ...p.slice(0, -1), b]; }
  // The stretches of the ride through this place: one when it is short, else its two ends with a cut between them.
  function legsOf(R, start) {
    const k = R.places[R.i], last = R.i === R.places.length - 1, zone = k === 'town' ? null : G.zone, site = stableOf(k).site;
    const inn = R.i ? wayOut(zone, R.places[R.i - 1]) : null, out = last ? null : wayOut(zone, R.places[R.i + 1]);
    // the part of a road outside the middle, where people stand
    const open = l => { let i = 0; while (i < l.length - 2 && Math.hypot(l[i][0], l[i][1]) < 25) i++; return l.slice(i); };
    const S = H.toWorld(site, H.OUT[0], H.OUT[1] + 1.2);
    let line;
    if (!inn) { const o = open(out); line = [start, S, ...link(S, o[0]).slice(1), ...o.slice(1)]; }
    else if (!out) { const o = open(inn).reverse(); line = [...o, ...link(o.at(-1), S).slice(1), [R.x, R.z]]; }
    else line = [...[...inn].reverse(), ...out];
    if (inn && start) line = trimTo(line, start);
    const room = Math.max(24, H.RIDE.speed * R.each - 14);
    R.legs = H.lengthOf(line) <= room * 1.15 ? [line] : [H.cut(line, room / 2), H.cut(line, room / 2, true)];
    R.leg = 0; R.d = 0; R.len = H.lengthOf(R.legs[0]); R.wait = 0;
  }
  // you come in where the road crosses the border, or a little way along it
  function trimTo(line, [x, z]) {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < Math.min(line.length, 40); i++) { const d = near2(line[i], x, z); if (d < bd) { bd = d; bi = i; } }
    return bd < 40 * 40 ? [[x, z], ...line.slice(bi + 1)] : line;
  }
  function holdRider() {
    const h = G.hero, R = T.ride;
    G.input.dx = 0; G.input.dz = 0; G.moveTo = null; G.pending = null; G.target = null;
    if (!h) return;
    if (!h.calm) { h.calm = true; if (!h.auras.some(a => a.key === 'ride')) h.auras.push({ key: 'ride', src: h.id, until: Infinity, mods: { damageTaken: 0 }, group: null, radius: 0 }); }
    R.hp = h.hp;
    for (const e of G.world.ents) if (e !== h && e.alive && !e.puppet && ((e.kind === 'pet' && e.ownerId === h.id && !e.stationary) || e.kind === 'ally') && !R.calm.has(e)) { R.calm.add(e); e.calm = true; e.autoTarget = null; }
  }
  const P = {}, Q = {}, B = {};
  function stepRide(dt) {
    const R = T.ride, h = G.hero, k = here();
    if (!h.alive) return endRide(false);
    if (h.hp < R.hp) h.hp = R.hp;
    if (R.state === 'cross') {
      if (k === R.places[R.i + 1]) { R.i++; R.state = 'ride'; R.calm.clear(); legsOf(R, [h.x, h.z]); }
      else if ((R.wait += dt) > 6) return arrive();
      return;
    }
    if (k !== R.places[R.i]) return endRide(false);                 // something else took you away
    if (G.rideWait?.()) return;                                     // the picture is still behind its cover
    R.t += dt;
    const lastLeg = R.leg === R.legs.length - 1, lastPlace = R.i === R.places.length - 1, ends = lastLeg && lastPlace, rem = R.len - R.d;
    const goal = ends ? Math.min(H.RIDE.speed, 1.7 + Math.max(0, rem - 1) * 0.62) : R.i === 0 && R.leg === 0 && R.d < 5 ? 2.6 : H.RIDE.speed;
    R.v += Math.max(-9 * dt, Math.min(5.5 * dt, goal - R.v));
    const step = Math.min(rem, R.v * dt); R.d += step; R.gait = (R.gait + step) % 1000;
    const line = R.legs[R.leg];
    H.along(line, R.d - 1.1, B); H.along(line, R.d + 1.1, Q); H.along(line, R.d, P);
    const edge = R.d < 1.1 || R.len - R.d < 1.1;
    h.x = edge ? P.x : (B.x + P.x * 2 + Q.x) / 4; h.z = edge ? P.z : (B.z + P.z * 2 + Q.z) / 4;
    H.along(line, R.d + 2.4, Q);
    if (Math.hypot(Q.x - h.x, Q.z - h.z) > 0.3) turn(h, Math.atan2(Q.x - h.x, Q.z - h.z), dt * 4.5);
    h.moving = R.v > 0.3; h.move = null;
    // whoever goes with you keeps up behind the horse
    let n = 0;
    for (const e of R.calm) if (e.alive) { H.along(line, R.d - 3 - n * 1.7, Q); const side = n % 2 ? 1.1 : -1.1; e.x = Q.x + Math.cos(h.face) * side; e.z = Q.z - Math.sin(h.face) * side; e.face = h.face; e.moving = h.moving; e.autoTarget = null; n++; }
    // the veil: down before a cut (and before a border while nothing smoother takes you over it), up after it
    const veiled = !ends && (!lastLeg || typeof G.cross !== 'function'), left = (R.len - R.d) / Math.max(2, R.v);
    if (veiled && left < 0.4) T.veil = Math.max(T.veil, 1 - left / 0.4); else T.veil = Math.max(0, T.veil - dt / 0.45);
    if (R.t > R.all + 25) return arrive();                          // never stuck on a horse
    if (R.len - R.d > 0.02) return;
    if (!lastLeg) { R.leg++; R.d = 0; R.len = H.lengthOf(R.legs[R.leg]); snap(); return; }
    if (lastPlace) return arrive();
    const to = R.places[R.i + 1]; R.state = 'cross'; R.wait = 0;
    if (typeof G.cross === 'function') G.cross(to, { from: k, ride: true });
    else if (to === 'town') G.enter('town', { from: 'field' }); else G.enter('field', { zone: to, from: k });
  }
  function snap() { const l = T.ride.legs[T.ride.leg], h = G.hero; h.x = l[0][0]; h.z = l[0][1]; H.along(l, 3, Q); h.face = Math.atan2(Q.x - h.x, Q.z - h.z); G.stream?.update([[h.x, h.z]]); }
  function turn(h, to, k) { const d = Math.atan2(Math.sin(to - h.face), Math.cos(to - h.face)); h.face += d * Math.min(1, k); }
  // off the horse, wherever you are
  function endRide(there) {
    const R = T.ride; if (!R) return;
    T.ride = null; G.fieldHold = false; net?.setRiding?.(false);
    const free = e => { if (e?.auras) { e.calm = false; e.auras = e.auras.filter(a => a.key !== 'ride'); } };
    free(G.hero); for (const e of R.calm) free(e);
    if (!there) { T.veil = 0; if (online()) land(R.to, R.x, R.z); }
  }
  // to a spot of a place, at once
  function land(place, x, z) {
    if (here() !== place) { if (place === 'town') G.enter('town', { at: [x, z] }); else G.enter('field', { zone: place, at: [x, z] }); }
    const h = G.hero; h.x = x; h.z = z; h.moving = false;
    for (const e of G.world.ents) if (e.kind === 'pet' && e.ownerId === h.id && !e.stationary) { e.x = x - Math.sin(h.face) * 1.6; e.z = z - Math.cos(h.face) * 1.6; }
    net?.beatNow?.({ x, z, face: h.face, zone: place });
  }
  G.landAt = (place, x, z) => { T.veil = 1; land(place, x, z); };      // js/raise.js
  function arrive() {
    const R = T.ride; if (!R) return;
    const jump = here() !== R.to || Math.hypot(G.hero.x - R.x, G.hero.z - R.z) > 6;
    if (jump) T.veil = 1;
    endRide(true); land(R.to, R.x, R.z);
    if (jump) G.hero.face = stableOf(R.to).site[2];
    learn(R.to, true);
    say(`${stableOf(R.to).name} takes the reins. Welcome to ${H.placeName(R.to)}.`);
    G.save?.();
  }
  G.skipRide = () => { if (!T.ride) return false; arrive(); return true; };
  // what the picture needs: { v, gait (metres gone), part (0..1 of the way) }, or null
  G.rideState = () => { const R = T.ride; return R ? { v: R.v, gait: R.gait, to: R.to, part: Math.min(1, (R.i + (R.leg + Math.min(1, R.d / R.len)) / R.legs.length) / R.places.length) } : null; };

  // ---------- the recall
  G.recallHome = () => {
    const at = (id, city, door, zone) => ({ place: city === 'brindlemarket' ? 'town' : zone, x: door[0], z: door[1], id });
    const own = [G.store, ...(G.owned || [])].find(p => p && !isStudio(p.id)), store = G.store;
    const pl = store && !isStudio(store.id) ? plotById(store.id) : !store && own ? plotById(own.id) : null;
    if (pl) return at(pl.id, pl.city, pl.exit, pl.zone);
    return { place: homeZoneOf(G.char.race), x: FLATS_DOOR[0], z: +(FLATS_DOOR[1] + 0.8).toFixed(2), id: 'home' };
  };
  G.recallLeft = () => Math.max(0, ((G.char?.quests?.recallAt || 0) - clock()) / 1000);
  function whyNoRecall() {
    const h = G.hero;
    if (!h?.alive) return 'You are in no state to go anywhere.';
    if (T.ride) return 'You are riding.';
    if (T.recall) return 'You are already on your way home.';
    if (!['field', 'town', 'dungeon'].includes(G.mode)) return G.mode === 'duel' ? 'Not in a duel.' : G.mode === 'yard' ? 'You are home already.' : 'Step outside first.';
    if (G.pvp?.active || G.inCombat()) return 'Not in the middle of a fight.';
    if (G.recallLeft() > 0) { const s = Math.ceil(G.recallLeft()); return `You can go home again in ${s > 90 ? Math.ceil(s / 60) + ' minutes' : s + ' seconds'}.`; }
    if (h.moving || G.input.dx || G.input.dz) return 'Stand still for it.';
    return null;
  }
  G.recall = () => {
    if (T.recall?.until) { stopRecall('You think better of it.'); return no('stopped'); }
    const why = whyNoRecall(); if (why) { say(why, 'warn'); return no(why); }
    dismount(null); G.stopFishing?.(null); G.stopEating?.(null); G.stopChop?.(); G.moveTo = null; G.pending = null;
    const h = G.hero, R = T.recall = { x: h.x, z: h.z, hero: h, taken: h.stats.dmgTaken, from: 0, until: 0 };
    const cast = () => { R.from = G.time; R.until = G.time + H.RECALL.cast; };
    if (!online()) { cast(); return { ok: true }; }
    return (async () => {
      await G.fieldSettle?.();
      const r = await net.horse('recallBegin');
      if (T.recall !== R) return no('stopped');
      if (!r?.ok) { T.recall = null; const m = plain(r, 'The way home is closed for the moment.'); say(m, 'warn'); return no(m); }
      cast(); return { ok: true };
    })();
  };
  function stopRecall(why) { if (!T.recall || T.recall.going) return; T.recall = null; if (why) say(why, 'warn'); }
  function stepRecall() {
    const R = T.recall, h = G.hero; if (!R || R.going) return;
    if (h !== R.hero || !h.alive || G.pvp?.active) return stopRecall('The recall is broken.');
    if (h.stats.dmgTaken > R.taken || G.inCombat()) return stopRecall('You are hit, and the recall is broken.');
    if (Math.hypot(h.x - R.x, h.z - R.z) > H.RECALL.drift) return stopRecall('You moved, and the recall is broken.');
    if (h.chopping) return stopRecall('You take up the axe instead.');
    if (!R.until || G.time < R.until) return;
    if (!online()) { T.recall = null; G.char.quests.recallAt = clock() + H.RECALL.cooldown * 1000; const at = G.recallHome(); goHome(at.place, at.x, at.z); return; }
    R.going = true; const who = G.char;
    (async () => {
      try {
        await G.fieldSettle?.(); G.fieldHold = true;
        const r = await net.horse('recallFinish');
        if (G.char !== who) return;
        if (!r?.ok) return say(plain(r, 'The recall came to nothing. Try again.'), 'warn');
        who.quests.recallAt = clock() + (r.data.recall_left ?? H.RECALL.cooldown) * 1000;
        T.recall = null; G.fieldHold = false; goHome(r.data.zone, r.data.x, r.data.z);
      } finally { G.fieldHold = false; if (T.recall === R) T.recall = null; }
    })();
  }
  function goHome(place, x, z) {
    T.veil = 1;
    if (here() === place) { if (place === 'town') G.enter('town', { at: [x, z] }); else G.enter('field', { zone: place, at: [x, z] }); }
    land(place, x, z); G.hero.face = 0;
    say('You are home. The stable is a short walk from here.', 'loot');
    G.save?.();
  }
  G.recallState = () => ({ casting: !!T.recall, part: T.recall?.until ? Math.max(0, Math.min(1, (G.time - T.recall.from) / H.RECALL.cast)) : 0, left: G.recallLeft() });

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
    if (T.ride) return { ok: false, reason: 'riding' };
    if (G.mode !== 'field' && G.mode !== 'town') { say('No trolleys indoors or underground. Store policy.', 'warn'); return { ok: false, reason: 'indoors' }; }
    if (G.pvp?.active || G.inCombat()) { say('You cannot fetch a trolley in the middle of a fight.', 'warn'); return { ok: false, reason: 'combat' }; }
    if (h.wet >= WADE) { say('A trolley sinks. Get out of the water first.', 'warn'); return { ok: false, reason: 'in the water' }; }
    if (T.summon) return { ok: false, reason: 'already fetching' };
    stopRecall(null);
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
  G.cast = (...a) => { if (T.ride) return { ok: false, reason: 'You are riding.' }; stopRecall(null); if (T.riding || T.summon) dismount(null); return baseCast(...a); };
  G.attack = (...a) => { if (T.ride) return false; stopRecall(null); if (T.riding || T.summon) dismount(null); return baseAttack(...a); };

  const baseStep = G.step;
  G.step = dt => {
    if (T.ride) holdRider();
    baseStep(dt);
    const h = G.hero;
    if (!h || G.mode === 'title') return;
    if (T.ride) { stepRide(dt); return; }
    if (T.veil > 0) T.veil = Math.max(0, T.veil - dt / 0.5);
    stepRecall();
    watch(dt);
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
