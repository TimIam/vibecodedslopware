// Aisle of the Damned: orders to the group. The marks over enemies, the spots on the ground, what goes over the group's
// channel, and what the computer-run groupmates (hired companions, agents in the group) do about it. No DOM: the wheel, the
// symbols and the phone button are js/ui-orders.js, the ring on the ground js/orders-view.js, the notes docs/ORDERS.md.
//
//   attachOrders(G, { say }) -> G.orders
//     give(id, { foe, friend, x, z })   you choose a slice: { ok, reason }
//     quick({ foe, x, z })              a click of the middle button: attack that enemy, else the group moves there and you with it
//     hear(m)                           somebody in your group did (js/social.js hands it over)
//     tick()                            once a step, before the AI (js/game.js)
//     guide(e, opts, dt, move)          what a companion does this step: opts for F.stepCompanion, or null when it has been done here
//     of(e)                             { kind, stop } the marks on this fighter, or null
//
// An order to a real player is a word and a symbol, never more. Companions obey the player they run with; in a dungeon the
// group shares they also heed the marks of the others, because there the monsters are the same ones. "Gather" and "fall back"
// move only your own.
//
// A monster's name between two games (keyOf): in a dungeon the number js/zone.js gave it, out in the fields its camp and its
// place in it, for the zones are built alike everywhere. The monsters out there are still each player's own.
import * as C from './combat.js';
import * as W from './world.js';
import { steer } from './steer.js';
import { STATUS_SPEED, flightTime } from './projectiles.js';

// Clockwise from the top: the right half is about an enemy, the left half about the group. on: what it needs.
export const SLICES = [
  { id: 'attack', words: ['Attack'], on: 'foe' },
  { id: 'cc', words: ['Crowd', 'control'], on: 'foe' },
  { id: 'interrupt', words: ['Interrupt'], on: 'foe' },
  { id: 'leave', words: ['Leave', 'alone'], on: 'foe' },
  { id: 'gather', words: ['Gather', 'here'], on: 'ground' },
  { id: 'back', words: ['Fall back', 'to me'], on: null },
  { id: 'defend', words: ['Defend'], on: null },
  { id: 'clear', words: ['Clear', 'marks'], on: 'mark' },
  { id: 'plan', words: ['What', 'now?'], on: null, own: true },      // no order: what the group does next (js/group-plan.js). Never sent
];
const SLICE = Object.fromEntries(SLICES.map(s => [s.id, s]));
export const MARKS = ['attack', 'cc', 'leave'];
export const RULES = {
  reach: 45,                                     // companions go no farther from you than this for an order
  ground: 20, stop: 12, defend: 25, back: 7,     // seconds a spot, an interrupt, a guard and a retreat last
  lost: 45,                                      // a mark on something that is not here is dropped after this long
  again: 8,                                      // the one who made a mark repeats it this often, for whoever missed it
  most: { cc: 5, leave: 5 },
  loud: [5, 0.8], quiet: [16, 2],                // messages in a row from one sender, and how many a second come back
};
const HOLD = ['mez', 'root', 'stun', 'fear'];    // crowd control that keeps something out of a fight. A snare only slows it.

/** The slice a pointer this far from the middle is on, or -1 in the middle. */
export function sliceAt(dx, dy, dead = 34) {
  if (Math.hypot(dx, dy) < dead) return -1;
  const n = SLICES.length, a = Math.atan2(dx, -dy) / (Math.PI * 2);
  return ((Math.round(a * n) % n) + n) % n;
}

// ---------------------------------------------------------------- what goes over the channel
const KEY = /^[a-z][\w:.-]{0,60}$/i, ID = /^[\w:.-]{1,64}$/;
/** A message as it came in -> a clean order, or null. Words in it are never shown: the names come from this game's own data. */
export function readOrder(m) {
  if (!m || typeof m !== 'object' || m.v !== 1 || typeof m.o !== 'string' || !Object.hasOwn(SLICE, m.o) || SLICE[m.o].own) return null;
  if (typeof m.c !== 'string' || !ID.test(m.c) || typeof m.s !== 'string' || !ID.test(m.s)) return null;
  if (!Number.isSafeInteger(m.i) || m.i < 0) return null;
  const o = { id: m.o, by: m.c, scope: m.s, n: m.i, quiet: m.q === 1, age: Number.isFinite(m.a) ? Math.max(0, Math.min(3600, m.a)) : 0 };
  const key = typeof m.k === 'string' && KEY.test(m.k) ? m.k : null, foe = SLICE[m.o].on === 'foe';
  if (foe && !key) return null;
  if (key) { o.key = key; o.mon = typeof m.m === 'string' && ID.test(m.m) ? m.m : null; }
  if (m.o === 'defend') { if (typeof m.f !== 'string' || !ID.test(m.f)) return null; o.friend = m.f; }
  if (m.o === 'gather') { if (![m.x, m.z].every(v => Number.isFinite(v) && Math.abs(v) < 1e5)) return null; o.x = m.x; o.z = m.z; }
  if (o.quiet && !MARKS.includes(o.id) && o.id !== 'clear') return null;      // only marks are repeated
  return o;
}
/** So many in a row, so many a second after that. */
export function bucket([most, rate]) {
  let left = most, at = null;
  return now => { if (at != null) left = Math.min(most, left + Math.max(0, now - at) * rate); at = now; if (left < 1) return false; left--; return true; };
}

// ---------------------------------------------------------------- names
/** What another player's game calls this enemy too, or null when only this one knows it. */
export function keyOf(e) {
  if (e.agentId) return null;                    // an agent's fights are each player's own, and nothing about agents is ever sent
  if (e.nid != null) return 'n:' + e.nid;
  if (e.spawn) { const i = e.spawn.camp.members.indexOf(e.spawn.m); return i < 0 ? null : `c:${e.spawn.camp.id}.${i}`; }
  return e.rare ? 'r:' + e.rare : e.worldBoss ? 'w:' + e.worldBoss : e.grubb ? 'g:grubb' : null;
}
const called = e => (!e ? 'that one' : e.rare || e.agentId || e.kind === 'bot' || e.boss ? e.name : 'the ' + e.name.replace(/^the /i, ''));
const monName = id => { const m = id && Object.hasOwn(W.MONSTER, id) ? W.MONSTER[id] : null; return m ? 'the ' + m.name.replace(/^the /i, '') : 'that one'; };
/** The line in the chat: what it says after "Marrow: ". */
export function orderText(id, { foe = 'that one', friend = 'me', one = false } = {}) {
  return { attack: `attack ${foe}`, cc: `crowd control ${foe}`, interrupt: `interrupt ${foe}`, leave: `leave ${foe} alone`, gather: 'gather at the flag',
    back: 'fall back to me', defend: `defend ${friend}`, clear: one ? `forget the mark on ${foe}` : 'forget the marks' }[id];
}

// ---------------------------------------------------------------- skills
const enemySkill = ab => ab && ab.target === 'enemy' && !ab.stealth && ab.requires !== 'stealth' && ab.requires !== 'outOfCombat';
const holdOf = ab => { const c = enemySkill(ab) ? ab.cc || ab.petCommand?.cc : null; return c && HOLD.includes(c.kind) ? c : null; };
/** Seconds of crowd control left on it that keep it out of the fight. */
export const heldFor = (w, e) => Math.max(0, ...HOLD.map(k => (e.cc?.[k]?.until ?? 0) - w.t));
const takes = (w, t, kind) => (t.ccResist?.[kind] ?? 1) > 0 && !C.modsOf(w, t).ccImmune;
const worn = (w, t, kind) => C.CC_RULES.drSteps[Math.min(C.drLevel(w, t, kind), C.CC_RULES.drSteps.length - 1)] <= 0;      // had too much of it lately
const flight = (a, t, ab) => (STATUS_SPEED[ab.id] ? flightTime(C.dist(a, t), STATUS_SPEED[ab.id]) : 0);
/** How long until a could use this on t: the cooldown, what it costs, and the way there. */
function wait(w, a, t, ab) {
  const short = (ab.cost || 0) - a.res.cur, regen = a.res.type === 'rage' ? 0 : a.res.regen || 0;
  const from = ab.petCommand ? C.byId(w, a.petId) : a; if (!from?.alive) return Infinity;
  return Math.max(C.cooldownLeft(w, a, ab.id), ab.gcd === false ? 0 : (a.gcdUntil || 0) - w.t, a.casting ? a.casting.endsAt - w.t : 0, short > 0 ? (regen ? short / regen : 30) : 0, heldFor(w, a))
    + Math.max(0, C.dist(from, t) - (ab.range || 0)) / Math.max(1, a.speed || 6);
}
/** The hold this one can put on t: [{ a, ab, kind, wait }], what it is immune to left out. */
function holds(w, a, t) {
  const out = [];
  for (const base of a.abilities) {
    const ab = C.findAbility(a, base.id), c = holdOf(ab); if (!c || !takes(w, t, c.kind)) continue;
    out.push({ a, ab, kind: c.kind, dead: worn(w, t, c.kind), wait: wait(w, a, t, ab) + (c.kind === 'mez' && t.auras.some(x => x.dot) ? 6 : 0) });      // a poison would wake it at once
  }
  return out;
}
/** What of a's would stop a cast. An interrupt before a stun: the stun may be wanted elsewhere. */
function stops(w, a, t) {
  const out = [];
  for (const base of a.abilities) {
    const ab = C.findAbility(a, base.id); if (!enemySkill(ab)) continue;
    const c = holdOf(ab); if (!ab.interrupt && !(c && c.kind !== 'root' && takes(w, t, c.kind) && !worn(w, t, c.kind))) continue;
    out.push({ a, ab, wait: wait(w, a, t, ab) + (ab.interrupt ? 0 : 1.5) + (ab.cast || 0) });
  }
  return out;
}

export function attachOrders(G, { say = () => { } } = {}) {
  let marks = new Map(), calls = new Map(), spots = [], guard = null, retreat = null, rally = null;      // calls: "interrupt this". guard, retreat, rally: what your companions are at
  let scope = null, count = 0, grouped = false, byEnt = new Map(), jobs = new Map(), kept = new Map(), thinkAt = 0, askAt = null, spokeAt = -1e9, world = null;
  const seen = new Set(), rates = new Map(), mineRate = bucket(RULES.loud);
  // who is in the group and how to reach them: js/social.js, unless a test plugs in something else
  let link = { me: () => G.social?.me?.() ?? null, channel: () => G.social?.channel || null, inGroup: id => !!G.social?.inGroup?.(id), ignores: id => !!G.social?.ignores?.(id),
    name: id => G.social?.members?.().find(m => m.id === id)?.name || G.party.find(p => p.id === id)?.name || null };
  const me = () => String(link.me() ?? 'me'), T = () => G.time, H = Math.hypot;
  const place = () => (G.mode === 'field' ? 'f:' + G.zoneId : G.mode === 'dungeon' ? `d:${G.inst?.id}:${G.share?.run?.id || me()}` : `${G.mode}:${G.mode === 'town' ? 'all' : me()}`);
  const S = { rev: 0, onOrder: null, get spots() { return spots; }, get marks() { return [...marks.values()]; }, get calls() { return calls; }, get guard() { return guard; }, get retreat() { return retreat; }, get rally() { return rally; }, get jobs() { return jobs; } };
  S.plug = l => { link = { ignores: () => false, ...l }; };
  const shared = () => G.mode === 'dungeon' && !!G.share?.sharing;
  const key = e => keyOf(e) || 'x:' + e.id;
  const foeOk = e => !!e && e.alive && e.team !== G.hero?.team && !e.evading && ['monster', 'agent', 'bot'].includes(e.kind);
  const find = k => { for (const e of G.world?.ents || []) if (e.alive && e.team !== G.hero.team && (e.kind === 'monster' || e.agentId || e.kind === 'bot') && key(e) === k) return e; return null; };
  const allies = () => (G.world?.ents || []).filter(e => e.kind === 'ally' && e.alive && !e.puppet && !e.calm && !e.ghost);

  // ---------------------------------------------------------------- what can be asked for
  /** Why this slice is not for now, or null. on: { foe, friend, x, z } */
  S.cannot = (id, on = {}) => {
    const s = SLICE[id]; if (!s) return 'There is no such order.';
    if (!G.hero?.alive || G.char?.ghost) return 'Not while you are dead.';
    if (G.pvp?.active) return 'Not while you fight a player.';
    if (id === 'plan') return !G.plan?.can() ? 'You have no companions or agents with you.' : !G.plan.mine() ? 'The group leader makes the plan.' : null;
    if (s.on === 'foe' && !foeOk(on.foe)) return 'Point at an enemy, or select one first.';
    if (s.on === 'ground' && !(Number.isFinite(on.x) && Number.isFinite(on.z))) return 'Point at a spot on the ground.';
    if (s.on === 'mark' && !marks.size && !calls.size && !spots.length) return 'Nothing is marked.';
    return null;
  };
  S.give = (id, on = {}) => {
    const no = S.cannot(id, on); if (no) { say(no, 'warn'); return { ok: false, reason: no }; }
    if (!mineRate(T())) { say('One order at a time.', 'warn'); return { ok: false, reason: 'rate' }; }
    settle();
    const s = SLICE[id], o = { id, by: me(), scope, n: ++count, age: 0, quiet: false, mine: true };
    if (s.on === 'foe' || (id === 'clear' && foeOk(on.foe) && (marks.has(key(on.foe)) || calls.has(key(on.foe))))) { o.key = key(on.foe); o.mon = on.foe.monId || on.foe.def?.id || null; }
    if (id === 'defend') o.friend = on.friend?.id != null ? String(on.friend.id) : me();
    if (id === 'gather') { const [x, z] = room(on.x, on.z, 5); o.x = Math.round(x * 100) / 100; o.z = Math.round(z * 100) / 100; o.go = !!on.go; }
    apply(o); post(o); tell(o); thinkAt = 0;
    if (MARKS.includes(id) || id === 'interrupt') askAt = { t: T() + 0.5, o };
    return { ok: true };
  };
  /** Without the wheel: only the enemy under the pointer counts, never your target, or a click on the ground would attack. */
  S.quick = ({ foe, x, z } = {}) => {
    if (foe) return S.give('attack', { foe });
    const no = S.cannot('gather', { x, z }); if (no) { say(no, 'warn'); return { ok: false, reason: no }; }
    const [gx, gz] = room(x, z, 5); G.moveTo = { x: gx, z: gz }; G.pending = null;
    for (const m of [...marks.values()]) if (m.kind === 'attack' && m.mine) { marks.delete(m.key); S.rev++; index(); post({ id: 'clear', scope, n: ++count, key: m.key, mon: m.mon, quiet: true }); }      // or they would turn round and go back to it
    return G.party.length > 1 ? S.give('gather', { x: gx, z: gz, go: true }) : { ok: true };
  };
  function post(o) {
    if (o.key?.startsWith('x:')) return;      // nobody else has this one
    const ch = link.channel(); if (!ch) return;
    ch.send('order', { v: 1, o: o.id, s: o.scope, i: o.n, ...(o.key ? { k: o.key, m: o.mon } : {}), ...(o.friend ? { f: o.friend === me() || link.inGroup(o.friend) ? o.friend : 'helper' } : {}), ...(o.id === 'gather' ? { x: o.x, z: o.z } : {}), ...(o.quiet ? { q: 1 } : {}), ...(o.age ? { a: Math.round(o.age * 10) / 10 } : {}) });
  }
  /** From the group's channel. False: not taken. */
  S.hear = m => {
    const o = readOrder(m); if (!o || !G.hero || o.by === me() || !link.inGroup(o.by) || link.ignores(o.by)) return false;
    let r = rates.get(o.by); if (!r) { if (rates.size > 20) rates.clear(); rates.set(o.by, r = { loud: bucket(RULES.loud), quiet: bucket(RULES.quiet) }); }
    if (!(o.quiet ? r.quiet : r.loud)(T())) return false;
    settle();
    const here = o.scope === scope, once = `${o.by}/${o.n}`;
    if (here) { if (seen.has(once) && o.id !== 'clear') return false; if (seen.size > 400) seen.clear(); seen.add(once); apply(o); thinkAt = 0; }
    if (!o.quiet) tell(o, !here);
    return here || !o.quiet;
  };
  // the line in the chat, and the sound (js/ui-orders.js)
  function tell(o, far = false) {
    const e = !far && o.key ? find(o.key) : null, who = o.mine ? G.char.name : link.name(o.by) || 'Somebody';
    const friend = o.friend == null || o.friend === o.by ? 'me' : o.friend === me() ? G.char.name : link.name(o.friend) || G.party.find(p => p.id === o.friend)?.name || 'their companion';
    const text = orderText(o.id, { foe: e ? called(e) : monName(o.mon), friend, one: !!o.key }) + (far ? ' (they are somewhere else)' : '') + '.';
    if (G.party.length > 1 || !o.mine) line(who, text); else say(text[0].toUpperCase() + text.slice(1), 'party');
    S.onOrder?.(o, far);
  }
  const line = (from, text) => (G.social?.heard ? G.social.heard({ chan: 'party', from, text }) : say(`[Party] ${from}: ${text}`, 'party'));

  // ---------------------------------------------------------------- the marks
  const heed = o => o.mine || shared();      // do your companions listen to this one?
  function apply(o) {
    S.rev++;
    const at = T() - o.age;
    if (MARKS.includes(o.id)) {
      const was = marks.get(o.key); if (was && was.at > at) return;
      if (o.id === 'attack') { for (const m of marks.values()) if (m.kind === 'attack') { if (m.at > at) return; marks.delete(m.key); } }
      marks.delete(o.key); marks.set(o.key, { kind: o.id, key: o.key, mon: o.mon, by: o.by, n: o.n, at, seen: T(), sent: T(), ent: null, busy: 0, mine: !!o.mine });
      const l = [...marks.values()].filter(m => m.kind === o.id).sort((a, b) => a.at - b.at); while (l.length > (RULES.most[o.id] || 1)) marks.delete(l.shift().key);
      if (o.id === 'attack' && heed(o)) { retreat = rally = null; if (!o.quiet) G.control?.allow(find(o.key)); }      // even one that is held (js/control.js)
    } else if (o.id === 'interrupt') calls.set(o.key, { key: o.key, by: o.by, until: T() + RULES.stop, heed: heed(o), ent: null });
    else if (o.id === 'gather') { spots = [...spots.filter(s => s.by !== o.by), { x: o.x, z: o.z, by: o.by, at: T(), until: T() + RULES.ground }].slice(-6); if (o.mine) { rally = { x: o.x, z: o.z, until: T() + RULES.ground, go: !!o.go }; retreat = null; } }
    else if (o.id === 'defend') { if (heed(o)) { guard = { id: o.friend, until: T() + RULES.defend }; retreat = rally = null; } }
    else if (o.id === 'back') { for (const m of [...marks.values()]) if (m.kind === 'attack') marks.delete(m.key); if (o.mine) { retreat = { until: T() + RULES.back }; rally = guard = null; } }
    else if (o.id === 'clear') { if (o.key) { const m = marks.get(o.key); if (!o.quiet || (m && m.by === o.by)) { marks.delete(o.key); calls.delete(o.key); } } else wipe(); }
    index();
  }
  function wipe() { if (marks.size || calls.size || spots.length || guard || retreat || rally) S.rev++; marks = new Map(); calls = new Map(); spots = []; guard = retreat = rally = null; jobs = new Map(); kept = new Map(); byEnt = new Map(); askAt = null; }
  S.wipe = wipe;
  function settle() { const p = place(); if (p !== scope || world !== G.world) { if (scope != null) wipe(); seen.clear(); scope = p; world = G.world; } }
  function index() {
    byEnt = new Map();
    const put = (e, k, v) => { let o = byEnt.get(e.id); if (!o) byEnt.set(e.id, o = { kind: null, stop: false }); o[k] = v; };
    for (const m of marks.values()) { m.ent = find(m.key); if (m.ent) { m.seen = T(); put(m.ent, 'kind', m.kind); } }
    for (const c of calls.values()) { c.ent = find(c.key); if (c.ent) put(c.ent, 'stop', true); }
  }
  S.of = e => (byEnt.size ? byEnt.get(e.id) || null : null);

  S.tick = () => {
    if (!G.hero) return;
    settle();
    const others = G.party.length > 1; if (grouped && !others) wipe(); grouped = others;
    if (!(marks.size || calls.size || spots.length || guard || retreat || rally)) return;
    const t = T(), h = G.hero;
    // gone: dead, on its way home, or of somebody who is no longer with you
    for (const m of [...marks.values()]) {
      const e = m.ent && G.world.byId(m.ent.id) === m.ent ? m.ent : null, over = e && (!e.alive || e.evading || e.team === h.team);
      if (over || (!m.mine && !link.inGroup(m.by)) || t - m.seen > RULES.lost) { marks.delete(m.key); S.rev++; if (over && m.mine) post({ id: 'clear', scope, n: ++count, key: m.key, mon: m.mon, quiet: true }); }
      else if (m.mine && t - m.sent > RULES.again) { m.sent = t; post({ id: m.kind, scope, n: m.n, key: m.key, mon: m.mon, quiet: true, age: t - m.at }); }
    }
    for (const c of [...calls.values()]) if (c.until < t || (c.ent && (!c.ent.alive || c.ent.evading))) { calls.delete(c.key); S.rev++; }
    if (spots.some(s => s.until <= t)) { spots = spots.filter(s => s.until > t); S.rev++; }
    if (guard && guard.until < t) guard = null;
    if (retreat && retreat.until < t) retreat = null;
    if (rally && (rally.until < t || H(rally.x - h.x, rally.z - h.z) > RULES.reach)) rally = null;
    if (rally?.go) {      // you went along: it is over when all are there, or when you are there and walk on
      const d = H(rally.x - h.x, rally.z - h.z); if (d < 2) rally.here = true;
      if (rally.here && (d > 3.5 || allies().every(e => H(e.x - rally.x, e.z - rally.z) < 4))) rally = null;
    }
    if (t >= thinkAt || t < thinkAt - 1) { thinkAt = t + 0.2; index(); think(); }
    if (askAt && t >= askAt.t) { const o = askAt.o; askAt = null; answer(o); }
  };

  // ---------------------------------------------------------------- the companions: who does what
  /** The nearest spot somebody can stand on: a click on a cliff or a tree means the ground beside it. */
  function room(x, z, most) {
    const free = G.world.canStand; if (!free || free(x, z)) return [x, z];
    for (let r = 0.5; r <= most; r += 0.5) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (free(px, pz)) return [px, pz]; }
    return [x, z];
  }
  const near = e => !!e && e.alive && C.dist(e, G.hero) < RULES.reach && C.canSee(G.hero, e);
  const heeds = m => m.mine || shared();
  /** Is this enemy to be left out of the fight? A marked one you go for yourself, once nothing else is left, is not. */
  function spared(e) {
    const k = byEnt.get(e.id)?.kind; if (k !== 'cc' && k !== 'leave') return false;
    if (k === 'leave') return true;
    return !(G.fightTarget?.() === e && !G.world.ents.some(o => o !== e && o.kind === 'monster' && o.alive && o.team !== G.hero.team && o.autoTarget != null && !byEnt.get(o.id)?.kind && C.dist(o, G.hero) < 16));
  }
  S.spared = spared;
  function think() {
    const w = G.world, team = allies(); jobs = new Map(); kept = new Map();
    if (!team.length) return;
    const free = new Set(team), keep = (a, ab) => { let s = kept.get(a.id); if (!s) kept.set(a.id, s = new Set()); s.add(ab.id); };
    for (const c of calls.values()) {
      if (!c.heed || !near(c.ent)) continue;
      const best = [...free].flatMap(a => stops(w, a, c.ent)).sort((x, y) => x.wait - y.wait)[0]; if (!best) continue;
      keep(best.a, best.ab); jobs.set(best.a.id, { kind: 'stop', t: c.ent, ab: best.ab, call: c }); free.delete(best.a);
    }
    for (const m of marks.values()) {
      if (m.kind !== 'cc' || !heeds(m) || !near(m.ent)) continue;
      const all = [...free].flatMap(a => holds(w, a, m.ent)); for (const o of all) keep(o.a, o.ab);      // not to be spent on something else
      const best = all.filter(o => !o.dead).sort((x, y) => x.wait - y.wait)[0];
      if (!best || m.busy > w.t) continue;
      if (heldFor(w, m.ent) > Math.max(0.7, best.wait + (best.ab.cast || 0) + flight(best.a, m.ent, best.ab) + 0.3)) continue;
      if (C.cooldownLeft(w, best.a, best.ab.id) > 1) continue;      // it goes on fighting until then
      jobs.set(best.a.id, { kind: 'cc', t: m.ent, ab: best.ab, mark: m }); free.delete(best.a);
    }
  }
  // When nobody can: one of them says so, once.
  function answer(o) {
    const team = allies(), w = G.world, t = o.key && (marks.get(o.key) || calls.get(o.key))?.ent; if (!team.length || !t) return;
    const speak = (a, text) => { if (T() - spokeAt < 2) return; spokeAt = T(); line(a.name, text); };
    if (!near(t)) { speak(team[0], 'That is too far off for us.'); return; }
    if (o.id !== 'cc' && o.id !== 'interrupt') return;
    if (o.id === 'cc' && (heldFor(w, t) > 0 || marks.get(o.key).busy > w.t)) return;      // done already
    const all = team.flatMap(a => (o.id === 'cc' ? holds(w, a, t) : stops(w, a, t))).sort((x, y) => x.wait - y.wait), best = all.find(x => !x.dead);
    if (best) { const s = Math.ceil(best.wait); if (s > 4) speak(best.a, s < 30 ? `I can in ${s} seconds.` : 'Not any time soon.'); return; }
    const could = team.find(a => a.abilities.some(b => holdOf(C.findAbility(a, b.id))));
    speak(all[0]?.a || could || team[0], o.id === 'interrupt' ? 'None of us can interrupt it.' : all.length || could ? 'It shrugs that off.' : 'None of us can hold it.');
  }
  S.answer = answer;

  const person = id => (id === me() ? G.hero : G.world.ents.find(e => e.kind === 'ally' && e.partyId === id) || G.others?.find(o => o.id === id) || null);
  function walk(e, x, z, dt, move, range) {
    const d = H(x - e.x, z - e.z); if (d <= range) return false;
    e.face = Math.atan2(x - e.x, z - e.z); steer(G.world, e, x, z, Math.min(d - range, C.moveSpeed(G.world, e) * dt), move, range); return true;
  }
  const use = (e, ab, t) => { const r = C.useAbility(G.world, e, ab.id, t.id); if (r.ok) { e.swing = 0.35; if (t !== e) e.face = Math.atan2(t.x - e.x, t.z - e.z); } return r.ok; };
  /** Would this skill touch somebody it must not? tgt: whom it is thrown at. */
  function careless(e, ab, tgt) {
    if (kept.get(e.id)?.has(ab.id)) return true;
    if (ab.taunt && tgt && spared(tgt)) return true;
    if (!ab.radius || ab.heal || (ab.damage == null && !ab.cc && ab.target !== 'enemy')) return false;
    const c = ab.target === 'self' ? e : tgt; if (!c) return false;
    for (const id of byEnt.keys()) { const o = G.world.byId(id); if (o?.alive && spared(o) && C.dist(o, c) < ab.radius + 0.8) return true; }
    return false;
  }
  S.guide = (e, opts, dt, move) => {
    if (!(marks.size || calls.size || guard || retreat || rally) || e.calm || !G.hero?.alive || G.char?.ghost) return opts;
    const w = G.world, h = G.hero, out = { ...opts, skip: (ab, tgt) => careless(e, ab, tgt) };
    if (!w.spare) w.spare = (pet, t) => byEnt.size > 0 && w.byId(pet.ownerId)?.kind === 'ally' && spared(t);      // their pets keep off it too (js/combat.js)
    if (C.isHardCC(w, e) || e.casting) return out;
    if (retreat) { out.target = null; return out; }
    const job = jobs.get(e.id);
    const reach = job && C.dist(job.ab.petCommand ? w.byId(e.petId) || e : e, job.t);
    if (job && job.t.alive && w.byId(job.t.id) === job.t && !(rally && reach > job.ab.range - 0.2)) {      // told to stand somewhere, they do it from there or not at all
      const { t, ab } = job, d = reach;
      if (job.kind === 'cc' && !(job.mark.busy > w.t)) {
        e.autoTarget = null;
        if (d > ab.range - 0.2 && !ab.petCommand) { walk(e, t.x, t.z, dt, move, Math.max(1.2, ab.range - 0.5)); return null; }
        const fly = flight(e, t, ab); if (use(e, ab, t)) job.mark.busy = w.t + (ab.cast || 0) + fly + 0.4;
        return null;
      }
      if (job.kind === 'stop') {
        if (t.casting) {
          e.autoTarget = null;
          if (d > ab.range - 0.2 && !ab.petCommand) { walk(e, t.x, t.z, dt, move, Math.max(1.2, ab.range - 0.5)); return null; }
          if (use(e, ab, t)) { calls.delete(job.call.key); jobs.delete(e.id); S.rev++; return null; }
        } else if (d > ab.range - 0.2 && !ab.petCommand && !C.isImmobile(w, e)) { e.autoTarget = null; walk(e, t.x, t.z, dt, move, Math.max(1.2, ab.range - 0.6)); return null; }      // in reach beforehand: a cast is short
        if (!spared(t)) { out.target = t; return out; }
      }
    }
    if (rally) {
      const i = allies().indexOf(e), a = i * 2.399, r = i || rally.go ? 1.5 : 0.4, [x, z] = (rally.at ||= new Map()).get(e.id) || rally.at.set(e.id, room(rally.x + Math.cos(a) * r, rally.z + Math.sin(a) * r, 2)).get(e.id);
      if (!e.rallied || e.rallied !== rally) { e.autoTarget = null; if (walk(e, x, z, dt, move, 0.8)) return null; e.rallied = rally; }
      out.leader = { x, z }; out.follow = 0.8;
    }
    let tgt = opts.target;
    const a = [...marks.values()].find(m => m.kind === 'attack' && heeds(m) && near(m.ent)), who = guard && person(guard.id);
    const guards = who && who !== e && C.dist({ x: who.x, y: who.z }, h) < RULES.reach, tough = guards && (!a || e.abilities.some(b => b.taunt || (b.heal && b.target === 'ally')));
    if (a) tgt = a.ent;
    else if (tgt && spared(tgt)) tgt = nearest(o => C.dist(o, h) < 16, h);
    if (tough) {
      out.leader = who;
      if (who.maxHp && who.alive && who.hp < who.maxHp * 0.85) { const ab = e.abilities.map(b => C.findAbility(e, b.id)).find(b => b.heal && b.target === 'ally' && !b.radius && C.canUse(w, e, b.id, who.id).ok); if (ab && use(e, ab, who)) return null; }
      const on = who.id != null && nearest(o => o.autoTarget === who.id && C.dist(o, h) < RULES.reach, who);
      if (on) { tgt = on; const ab = e.abilities.find(b => b.taunt && C.canUse(w, e, b.id, on.id).ok); if (ab) use(e, ab, on); }
    }
    if (rally && tgt && H(tgt.x - rally.x, tgt.z - rally.z) > Math.max(3, Math.min(e.basic?.range || 3, 14)) + 1.5) tgt = null;      // holding the spot comes first
    out.target = tgt || null;
    return out;
  };
  /** Sent somewhere away from you just now, so not to be fetched back as one that got lost (js/keep-up.js). */
  S.posted = e => { const on = !!rally || jobs.has(e.id) || (!!guard && guard.id !== me() && C.dist(e, G.hero) < RULES.reach); if (on) e.trail = null; return on; };
  function nearest(ok, to) {
    let best = null, bd = 1e9;
    for (const o of G.world.ents) { if (!o.alive || o.kind !== 'monster' || o.team === G.hero.team || o.autoTarget == null || o.evading || (o.def?.livestock && o.bolt) || spared(o) || G.control?.mayHit(o) === false || !ok(o)) continue; const d = H(o.x - to.x, o.z - to.z); if (d < bd) { bd = d; best = o; } }
    return best;
  }

  // ---------------------------------------------------------------- the slash commands (js/ui-chat.js)
  const WORDS = { attack: 'attack', kill: 'attack', cc: 'cc', control: 'cc', leave: 'leave', ignore: 'leave', interrupt: 'interrupt', stop: 'interrupt', off: 'clear', clear: 'clear', none: 'clear' };
  S.command = (id, rest = '') => {
    const t = G.target?.alive ? G.target : null, foe = foeOk(t) ? t : null, friend = t?.kind === 'ally' ? { id: t.partyId } : null, h = G.hero, word = rest.trim().toLowerCase();
    if (id === 'mark') { const o = word ? (Object.hasOwn(WORDS, word) ? WORDS[word] : null) : 'attack'; if (!o) { say('Mark it how? /mark attack, /mark cc, /mark leave, /mark interrupt or /mark off.'); return id; } S.give(o, { foe }); }
    else if (id === 'gather') S.give('gather', { x: h?.x, z: h?.z });
    else if (id === 'fallback') S.give('back');
    else if (id === 'defend') S.give('defend', { friend: word === 'me' ? null : friend });
    return id;
  };
  G.orders = S;
  return S;
}
