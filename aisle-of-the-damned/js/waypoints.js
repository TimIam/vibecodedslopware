// Aisle of the Damned: waypoints on the local map, shared with your group. No DOM: the pins are js/ui-waypoints.js, the
// clicking js/ui-local-map.js, the notes docs/ORDERS.md ("Waypoints").
//
//   attachWaypoints(G, { say, now }) -> G.waypoints
//     add(x, z), move(i, x, z), remove(i), clear()     your own, in the zone you are in (clear: in every zone)
//     list()          everybody's in this zone: [{ by, i, x, z, name, mine, color }]
//     elsewhere()     [{ zone, names }] of the other zones
//     tick()          once a step (js/game.js): your own go when you arrive, unless you are in a group
//     beat()          once a second (js/social.js): tells the group, forgets who left
//     hear(m)         a message from the group's channel (js/social.js)
//
// Your own are saved with the character (flags.waypoints: [zone, number, x, z], oldest first), so a reload, a border or
// leaving the group loses none. The others' are only heard, never saved. A message is always the sender's whole list, so a
// lost one is put right by the next: { v: 1, w: the list, q: 1 tell me yours, f: 1 there is a new one }.
import { bucket } from './orders.js';
export const WAY = {
  most: 5,                 // each player, all zones together: a sixth takes the place of the oldest
  reach: 4, leave: 8,      // metres: you have arrived; and you have to have been this far away first, or one at your feet would go at once
  again: 10,               // seconds: whoever has some repeats them this often
  stale: 180,              // a member not heard of for this long (gone home) takes theirs along. A sleeping tab still speaks once a minute
  rate: [10, 2],           // messages in a row from one member, and how many a second come back
  far: 4000,
};
// The first is yours alone. In a group everybody has the colour of their place in it, the same on every screen.
export const COLORS = ['#74f3ff', '#ffa552', '#ff8fd6', '#b6f069', '#bda6ff', '#ff8477'];
const ZONE = /^[a-z][a-z0-9_]{0,40}$/, ID = /^[\w:.-]{1,64}$/;
const place = (s, i, x, z) => (typeof s === 'string' && ZONE.test(s) && !(s in Object.prototype) && Number.isSafeInteger(i) && i > 0 && [x, z].every(v => Number.isFinite(v) && Math.abs(v) <= WAY.far) ? [s, i, x, z] : null);
/** A list from a save or from the network -> a clean one. Bad entries and doubled numbers are left out. */
function clean(list) {
  const out = new Map();
  if (Array.isArray(list)) for (const e of list.slice(0, WAY.most)) { const p = Array.isArray(e) && place(...e); if (p && !out.has(p[1])) out.set(p[1], p); }
  return [...out.values()];
}
/** A message as it came in -> { by, list, ask, fresh }, or null. */
export function readWay(m) {
  if (!m || typeof m !== 'object' || m.v !== 1 || typeof m.c !== 'string' || !ID.test(m.c) || !Array.isArray(m.w) || m.w.length > WAY.most) return null;
  return { by: m.c, list: clean(m.w), ask: m.q === 1, fresh: m.f === 1 };
}

export function attachWaypoints(G, { say = () => { }, now = () => Date.now() } = {}) {
  const others = new Map(), rates = new Map(), left = new Set();      // others: member -> { list, t }. left: numbers of yours you have been away from
  let book = null, last = 0, ch = null, asks = 0, dirty = false, fresh = false, sent = 0, changed = -1e12;
  let link = { me: () => G.social?.me?.() ?? 'me', channel: () => G.social?.channel || null, members: () => G.social?.group?.members || [],
    inGroup: id => !!G.social?.inGroup?.(id), ignores: id => !!G.social?.ignores?.(id) };
  const S = { rev: 0, plug(l) { link = { ...link, ...l }; } };
  const here = () => G.survey?.id || null, round = v => Math.round(v * 10) / 10;
  const inside = (x, z) => !!G.survey && Math.abs(x) <= G.survey.hx && Math.abs(z) <= G.survey.hz;
  // your own, as the character has them. Another character, or one just loaded: read it with care
  function mine() {
    const flags = G.char?.flags; if (!flags) return [];
    if (flags !== book) { book = flags; left.clear(); if (flags.waypoints) flags.waypoints = clean(flags.waypoints); S.rev++; dirty = true; }
    return flags.waypoints ||= [];
  }
  function touch(isNew = false) { S.rev++; dirty = true; changed = now(); if (isNew) fresh = true; G.saveSoon?.(); if (now() - sent >= 300) post(); }
  function post(ask = false) {
    const c = link.channel(); if (!c) { dirty = fresh = false; return; }
    c.send('way', { v: 1, w: mine().map(p => [...p]), ...(ask ? { q: 1 } : {}), ...(fresh ? { f: 1 } : {}) });
    sent = now(); dirty = fresh = false;
  }
  const heard = () => [...others].filter(([id]) => link.inGroup(id) && !link.ignores(id));
  const nameOf = id => link.members().find(m => m.id === id)?.name || 'Somebody';
  const colorOf = id => { const i = link.members().findIndex(m => m.id === id); return COLORS[Math.max(0, i) % COLORS.length]; };
  const zoneName = z => { const n = G.zoneName?.(z); return !n || n === z ? 'another zone' : n; };

  S.add = (x, z) => {
    if (!inside(x, z)) return null;
    const l = mine(), i = last = Math.max(last, 0, ...l.map(p => p[1])) + 1;
    l.push([here(), i, round(x), round(z)]);
    if (l.length > WAY.most) { l.shift(); say(`You can have ${WAY.most} waypoints: your oldest one made room.`); }
    touch(true); return i;
  };
  S.move = (i, x, z) => {
    const p = mine().find(p => p[1] === i && p[0] === here()); if (!p || !inside(x, z)) return false;
    p[2] = round(x); p[3] = round(z); left.delete(i); touch(); return true;
  };
  S.remove = i => { const l = mine(), k = l.findIndex(p => p[1] === i); if (k < 0) return false; l.splice(k, 1); left.delete(i); touch(); return true; };
  S.clear = () => { const l = mine(); if (l.length) { l.length = 0; left.clear(); touch(); } };
  Object.defineProperties(S, { count: { get: () => mine().length }, shared: { get: () => !!link.channel() } });
  S.list = () => {
    const z = here(), me = link.me(); if (!z) return [];
    return [...heard().map(([by, o]) => [by, o.list]), [me, mine()]].flatMap(([by, l]) => l.filter(p => p[0] === z && inside(p[2], p[3]))
      .map(([, i, x, y]) => ({ by, i, x, z: y, mine: by === me, name: by === me ? G.char.name : nameOf(by), color: colorOf(by) })));
  };
  S.elsewhere = () => {
    const out = new Map(), z = here();
    for (const [name, l] of [['You', mine()], ...heard().map(([id, o]) => [nameOf(id), o.list])]) for (const p of l) if (p[0] !== z) { if (!out.has(p[0])) out.set(p[0], new Set()); out.get(p[0]).add(name); }
    return [...out].map(([zone, names]) => ({ zone, names: [...names] }));
  };
  /** Changes when anything to be seen of them does. */
  S.sig = () => { mine(); return S.rev + ':' + link.members().map(m => m.id).join(); };

  S.tick = () => {
    const h = G.hero, z = here(); if (!h || !z) return;
    for (const [s, i, x, y] of [...mine()]) {
      if (s !== z) continue;
      const d = Math.hypot(x - h.x, y - h.z);
      if (d > WAY.leave) left.add(i); else if (d < WAY.reach && left.has(i) && !link.channel()) S.remove(i);      // the group may still be on its way there
    }
  };
  S.beat = () => {
    const t = now(), c = link.channel();
    for (const [id, o] of others) if (!link.inGroup(id) || t - o.t > WAY.stale * 1000) { others.delete(id); rates.delete(id); S.rev++; }
    if (c !== ch) { ch = c; asks = 3; }      // a group, or the line to it, is new: ask, and more than once, for the first may go out before the line stands
    const l = mine(); if (!c) return;
    if (asks > 0) { asks--; post(true); }
    else if (dirty || (t - sent >= WAY.again * 1000 && (l.length || t - changed < 60000))) post();      // "none left" is repeated for a while too
  };
  /** From the group's channel. False: not taken. */
  S.hear = m => {
    const o = readWay(m); if (!o || o.by === link.me() || !link.inGroup(o.by) || link.ignores(o.by)) return false;
    let r = rates.get(o.by); if (!r) rates.set(o.by, r = { ok: bucket(WAY.rate), said: -1e12 });
    const t = now(); if (!r.ok(t / 1000)) return false;
    const was = others.get(o.by)?.list || [], news = o.fresh && o.list.find(p => !was.some(q => q[1] === p[1]));
    others.set(o.by, { list: o.list, t });
    if (JSON.stringify(was) !== JSON.stringify(o.list)) S.rev++;
    if (o.ask && mine().length) dirty = true;      // answered with the next beat
    if (news && t - r.said > 4000) { r.said = t; say(`${nameOf(o.by)} set a waypoint ${news[0] === here() ? 'on your map' : 'in ' + zoneName(news[0])}.`, 'party'); }
    return true;
  };
  G.waypoints = S;
  return S;
}
