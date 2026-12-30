// Aisle of the Damned: the agents of an agent server, as you meet them. Who they are and where is js/agents.js; what they
// say is js/agent-talk.js. Here one that comes near you out in the fields is handed over from its timetable to the fight
// simulation: a fighter of its own class, level and gear (kind 'agent'), with the same skills and the same rules as a
// companion, that hunts, defends itself, heals who stands by it, and on a PvP server may have a go at you. Far away, and in
// town, it is a place on a timetable and a figure to draw, like another player whose position came over the network.
//
// Everything here happens in this browser only. Another player sees the same agents in the same places, but the monster one
// of them is hitting, and its health, are each player's own (as every monster out in the fields already is). So is what
// it has earned there: q.a.level is its level for you, q.a.base the cast's (js/growth.js).
//
//   attachAgents(G, deps) -> G.agents, on every server; .on only where there are any
import * as F from './fight.js';
import * as C from './combat.js';
import * as W from './world.js';
import * as A from './agents.js';
import { chatter, answer, emoteBack, danceBack, barter } from './agent-talk.js';
import { exposed } from './field-session.js';
import { march } from './formation.js';
import { behind } from './keep-up.js';

export const PLAY = {
  spawn: 82, away: 112, max: 14,             // metres at which one becomes a fighter and stops being one; how many at once
  unseen: 46,                                // it turns up, and leaves, no nearer than this
  hunt: 15, shy: 11,                         // it looks for monsters this near its spot, and leaves you those this near you
  rest: [4, 13],                             // seconds between two pulls
  steal: 0.7,                                // agents did more than this share of the damage: the kill is theirs
  levels: 4,                                 // how far apart in level it will still group with you
  ambush: { every: 240, first: 75, level: 6, gap: 3, reach: 24, odds: 0.07 }, chase: 42, forget: 18, down: 75,
  dance: 9,                                  // seconds it stands and dances with you (js/chars.js EMOTES)
};
const H = Math.hypot;

export function attachAgents(G, { say, Net, allyKit, lootGear, dropAt, queueClaim, storyEvt, besideHero, roomNear }) {
  let recs = [], byId = new Map(), world = null, zone = null, key = '', scanAt = 0, slowAt = 0, fresh = true, walkers = new Map();
  let nextAmbush = 0, lookAt = 0, chatAt = { zone: 0, trade: 0, say: 0, barter: 0 }, later = [], last = 0, quietUntil = 0, cheerAt = 0;
  const r = Math.random, pick = l => l[Math.floor(r() * l.length)], between = ([a, b]) => a + r() * (b - a);
  const S = { get on() { return recs.length > 0; }, now: () => Date.now() / 1000 };
  const myZone = () => (G.mode === 'field' ? G.zoneId : G.mode === 'town' ? 'town' : null);
  const pvp = () => G.char?.ruleset === 'pvp';
  const people = () => Net.players?.({ agents: false }) || [];
  const cls = id => G.classes[id]?.name || id;
  const inParty = id => G.party.some(p => p.id === id);
  const wait = (secs, f) => later.push({ at: S.now() + secs, f });

  S.start = server => {
    recs = !server?.agents ? [] : A.createCast(server.id).map(a => ({ a: { ...a, base: a.level, level: G.growth.levelOf(a.id, a.level) }, n: null, key: '', place: null, line: null, lag: 0, ent: null, shown: false, on: a.i < A.seats(1), downUntil: 0, leaveAt: 0, rest: 0, foeT: 0 }));
    byId = new Map(recs.map(q => [q.a.id, q])); world = zone = null; key = ''; fresh = true; later = []; cheerAt = 0; walkers.clear();
    const t = S.now(); scanAt = slowAt = lookAt = 0; nextAmbush = t + PLAY.ambush.first; chatAt = { zone: t + 14, trade: t + 60, say: t + 25, barter: t + 40 };
    Net.setAgentSource?.(recs.length ? S.list : null);
  };
  /** Who is on, for the lists: { id, name, cls, race, level, zone, agent: true }. */
  S.list = () => recs.filter(q => q.on).map(({ a, place }) => ({ id: a.id, name: a.name, cls: a.cls, race: a.race, level: a.level, zone: inParty(a.id) ? myZone() || (G.mode === 'dungeon' ? 'dungeon' : null) : place?.zone || null, agent: true }));
  S.count = () => recs.reduce((n, q) => n + (q.on ? 1 : 0), 0);
  S.get = id => byId.get(id) || null;
  /** For js/growth.js: the whole cast, those who are fighters now, a new level, and what one says to it. */
  S.cast = () => recs.map(q => q.a);
  S.fighters = () => (world === G.world ? recs.filter(q => q.ent?.alive) : []);
  S.grew = (id, level) => { const q = byId.get(id); q.a.level = level; q.kit = null; if (q.o) { q.o.level = level; q.o.look = kitOf(q); } };      // where it goes next, and what it hunts, follows from its level; the round it is on it finishes
  S.cheer = id => {
    const q = byId.get(id), mate = q && inParty(id), t = S.now(); if (!q || t < cheerAt || r() > (mate ? 0.5 : 0.25) || !mate && toHero(q.ent) > 24) return;
    cheerAt = t + 40; wait(1 + r(), () => S.line(q, chatter('level', q.a, context(q)), mate ? 'party' : 'say'));
  };
  const muted = new Set();
  S.muted = id => muted.has(id);
  S.mute = (id, on = true) => { if (on) muted.add(id); else muted.delete(id); };
  const kitOf = q => (q.kit ||= allyKit(q.a, q.a.level));
  const tOf = q => S.now() - A.turnOf(q.a, S.now()).start;
  const spot = q => (q.leaveAt ? q.pos : (q.pos = A.at(q.line, Math.max(0, S.now() - q.start - q.lag)) || q.pos));
  const toHero = p => (p && G.hero ? H(p.x - G.hero.x, p.z - G.hero.z) : 1e9);
  const doing = q => (inParty(q.a.id) ? `following ${G.char.name}` : q.foe ? 'in the middle of something' : q.place?.zone === 'town' || q.place?.part === 'streets' ? pick(['looking round the shops', 'waiting for a friend', 'comparing prices'])
    : q.pos?.hunt ? `hunting ${W.MONSTER[q.pos.hunt.mon]?.name || 'monster'}s` : 'on the road');
  const context = (q, more) => ({ r, zone: q.place ? G.zoneName(q.place.zone) : 'the road', doing: doing(q), hero: { name: G.char.name, level: G.char.level }, pvp: pvp(), cls: cls(q.a.cls), party: inParty(q.a.id), ...more });

  // ---------------------------------------------------------------- the timetable: who is on, and who is in this zone
  function assign(q, zones, at) {
    const turn = A.turnOf(q.a, at);
    q.n = turn.n; q.start = turn.start; q.key = key; q.lag = 0; q.leaveAt = 0; q.pos = null; q.line = null; q.shown = false;
    q.place = A.placeOf(q.a, turn.n, zones); plan(q); if (fresh) q.shown = true;
  }
  function plan(q) {
    if (q.line || q.place?.zone !== zone) return;
    const seed = A.seedOf('way', q.a.id, q.n);
    if (q.place.part === 'streets' || zone === 'town') { const p = G.folk?.plan; q.line = p?.nodes.length ? A.planStreets(p, seed) : null; }
    if (!q.line && G.mode === 'field' && G.zone) { q.place = { ...q.place, part: 'roads' }; q.line = A.planRoads(G.zone, q.a, seed); }
    if (q.line) spot(q);
  }
  function drop(q) { if (q.ent && q.world === G.world) { const id = q.ent.id; if (G.target === q.ent) G.selectTarget(null); F.prune(G.world, e => e.id !== id && e.ownerId !== id); } q.ent = null; q.foe = false; }
  function scan() {
    const t = S.now(), here = people(), names = new Set(here.map(p => p.name.toLowerCase())), room = A.seats(here.length + 1);
    names.add(G.char.name.toLowerCase());
    const zones = [...new Set([zone || S.lastZone, ...here.map(p => p.zone)].filter(z => W.ZONE[z]))].sort(); key = zones.join();
    for (const q of recs) {
      const mine = inParty(q.a.id);
      q.on = mine || q.a.i < room && !names.has(q.a.name.toLowerCase());
      if (mine) { drop(q); q.shown = false; q.n = null; q.place = { zone, part: 'roads' }; q.line = null; continue; }
      if (!q.on) { drop(q); q.shown = false; continue; }
      if (q.downUntil) { if (t < q.downUntil) continue; q.downUntil = 0; q.n = null; }
      const seen = q.shown && q.place?.zone === zone && (q.ent || toHero(q.pos) < PLAY.unseen), over = q.n !== A.turnOf(q.a, t).n;
      if (over && q.held) continue;      // it finishes its trade first
      if (over && seen && !q.leaveAt) { if (!q.foe && !fighting(q)) { q.leaveAt = t + 3.5; if (q.a.chatty > 0.8 && toHero(q.pos) < 16) S.speak(q, 'Right, I am off. See you around.'); } continue; }
      if (over && q.leaveAt > t) continue;
      if (over || (q.key !== key && !seen)) { drop(q); assign(q, zones, t); }
      else plan(q);
    }
    fresh = false;
  }
  const fighting = q => !!q.ent?.alive && G.world.t - q.ent.lastCombatAt < 4;

  // ---------------------------------------------------------------- what others see of them: a list like other players'
  S.peers = list => {
    if (!recs.length) return list;
    const out = list.filter(o => o.real), z = myZone(); if (!z || z !== zone) return out;
    for (const q of recs) {
      if (!q.on || q.downUntil) continue;
      const mate = inParty(q.a.id);
      if (mate ? G.mode !== 'town' : !q.shown || q.ent || q.place?.zone !== z || !q.pos) continue;
      const o = q.o ||= { id: q.a.id, name: q.a.name, cls: q.a.cls, race: q.a.race, level: q.a.level, look: kitOf(q), tag: null, agent: true, x: 0, z: 0, face: 0 };
      if (mate) { const b = walkers.get(q); if (!b) continue; o.x = b.x; o.z = b.z; o.face = b.face; }
      else { o.x = q.pos.x; o.z = q.pos.z; o.face = q.held ? Math.atan2(G.hero.x - o.x, G.hero.z - o.z) : q.pos.face; }
      o.zone = z; out.push(o);
    }
    return out;
  };
  /** The ones that are fighters right now, for whatever goes through the players nearby. */
  S.near = () => (world && world === G.world ? recs.filter(q => q.ent?.alive).map(q => ({ id: q.a.id, name: q.a.name, cls: q.a.cls, level: q.a.level, x: q.ent.x, z: q.ent.z, agent: true, ent: q.ent })) : []);

  // ---------------------------------------------------------------- near you: a fighter
  function enlist(q) {
    const [x, z] = roomNear(G.world.canWalk || G.world.canStand, q.pos.x, q.pos.z);
    const e = q.ent = F.makeHero(G.world, q.a.cls, { x, z, name: q.a.name, kind: 'agent', level: q.a.level, equip: kitOf(q) });
    e.agentId = q.a.id; e.raceId = q.a.race; e.face = q.pos.face; q.world = G.world; q.rest = S.now() + r() * 5; q.lost = 0;
    if (q.hp) { e.hp = Math.max(1, e.maxHp * q.hp); q.hp = 0; }
  }
  const fair = (m, q) => m.kind === 'monster' && m.alive && !m.rare && !m.champion && !m.boss && !m.elite && !m.grubb && !m.repo && !m.worldBoss && !m.wbAdd && !m.def?.livestock && !m.evading && !m.ai && m.level <= q.a.level + 2;
  function quarry(q, near) {
    const e = q.ent, h = G.hero, w = G.world;
    if (q.foe) return h.alive && !h.ghost && C.canSee(e, h) ? h : null;
    let best = null, bd = 22;
    for (const m of near) if (m.alive && (m.autoTarget === e.id || (e.hitBy === m.id && w.t - e.hitAt < 4)) && !m.evading) { const d = F.dist(m, e); if (d < bd) { bd = d; best = m; } }
    if (best) return best;
    if (q.held) return null;      // busy trading with you
    // somebody in trouble next to it: the likely ones lend a hand
    if (q.a.chatty > 0.55 && h.alive && h.hp < h.maxHp * 0.45 && F.dist(h, e) < 16) { const m = near.find(m => m.alive && m.autoTarget === h.id && fair(m, q)); if (m) { if (q.helped !== m.id) { q.helped = m.id; if (r() < 0.6) S.speak(q, chatter('help', q.a, context(q))); } return m; } }
    const was = q.prey && w.byId(q.prey); if (was?.alive && fair(was, q) && F.dist(was, e) < 26 && G.fightTarget() !== was) return was; q.prey = null;
    if (!q.pos?.hunt || q.leaveAt || S.now() < q.rest || e.hp < e.maxHp * 0.65 || H(e.x - q.pos.x, e.z - q.pos.z) > 14) return null;
    bd = PLAY.hunt;
    for (const m of near) {
      if (!fair(m, q) || m.autoTarget != null || m === G.target || F.dist(m, h) < PLAY.shy || recs.some(o => o !== q && o.prey === m.id)) continue;
      const d = F.dist(m, e); if (d < bd) { bd = d; best = m; }
    }
    if (best) { q.prey = best.id; if (r() < 0.05 && F.dist(best, h) < 24) S.speak(q, chatter('pull', q.a, context(q))); } else q.rest = S.now() + 2;
    return best;
  }
  /** One tick of them all, before the fight simulation's own (js/game.js). */
  S.step = (dt, move) => {
    if (!recs.length || !G.hero) return;
    const t = S.now(), z = myZone(), h = G.hero;
    if (t - last > 5 && last) { fresh = true; scanAt = 0; for (const q of recs) if (q.leaveAt) q.n = null; }      // the tab slept: everybody has moved on
    const gone = Math.min(1, Math.max(0, t - last)); last = t;
    if (world !== G.world || zone !== z) { for (const q of recs) { if (q.ent) { q.ent = null; q.foe = false; } if (zone !== z) { q.line = null; q.shown = false; q.key = ''; } } walkers.clear(); if (zone !== z) fresh = true; world = G.world; zone = z; scanAt = 0; if (W.ZONE[z]) S.lastZone = z; }
    if (!z) return;
    if (t >= scanAt) { scanAt = t + 1; scan(); }
    if (G.mode === 'town') stroll(dt, move, h);
    let n = recs.reduce((k, q) => k + (q.ent ? 1 : 0), 0);
    const slow = t >= slowAt; if (slow) slowAt = t + 0.25;
    for (const q of recs) {
      if (!q.on || q.downUntil || q.place?.zone !== z || !q.line) continue;
      if (dancing(q) || q.held) q.lag += gone;      // its rounds wait
      const p = spot(q), d = toHero(p);
      if (dancing(q)) { p.face = Math.atan2(h.x - p.x, h.z - p.z); p.moving = false; }
      if (!q.shown) { if (d > PLAY.unseen) q.shown = true; continue; }
      if (q.ent && !q.ent.alive) continue;
      if (G.mode !== 'field' || q.place.part === 'streets') continue;
      const od = q.ent ? F.dist(q.ent, h) : d;
      if (!q.ent) { if (slow && od < PLAY.spawn && n < PLAY.max && !G.pvp?.active) { enlist(q); n++; } }
      else if (od > PLAY.away && !q.foe) { q.hp = q.ent.hp / q.ent.maxHp; if (q.hp > 0.95) q.hp = 0; drop(q); n--; }
    }
    ambush(t, h);
    speakUp(t, h);
    for (let i = later.length - 1; i >= 0; i--) if (later[i].at <= t) later.splice(i, 1)[0].f();
    if (G.pvp?.active || G.mode !== 'field') return;
    const near = n ? G.world.ents.filter(e => e.kind === 'monster' && e.alive) : [];
    for (const q of recs) if (q.ent?.alive) act(q, dt, move, near, t);
  };
  // the agents of your group in town are figures, not fighters: they walk in the same formation (js/formation.js)
  function stroll(dt, move, h) {
    for (const q of walkers.keys()) if (!q.on || !inParty(q.a.id)) walkers.delete(q);
    for (const q of recs) if (q.on && !walkers.has(q) && inParty(q.a.id)) { const [x, z] = besideHero(h); walkers.set(q, { id: 1e6 + q.a.i, key: q.a.id, alive: true, x, z, face: h.face, nav: null }); }
    const l = [...walkers.values()], form = march(G.world, h, dt, { others: G.others, bodies: l }); if (!form) return;
    for (const [q, b] of walkers) { if (!G.plan?.walk(b, dt, move)) form.walk(b, dt, move); if (!G.plan?.posted(b) && behind(b, h, dt)) { [b.x, b.z] = besideHero(h); b.nav = null; } if (q.o) { q.o.x = b.x; q.o.z = b.z; q.o.face = b.face; } }
  }
  S.walking = () => (G.mode === 'town' ? [...walkers.values()] : []);
  function act(q, dt, move, near, t) {
    const e = q.ent, h = G.hero, tgt = quarry(q, near), was = q.busy;
    if (q.foe) {      // a fight with you ends when one of you is down, gets away, or lets it be
      const gone = !h.alive || h.ghost || !exposed(G) || !exposed(G, e) || F.dist(e, h) > PLAY.chase || G.world.t - Math.max(e.lastCombatAt, q.foeT) > PLAY.forget;
      if (gone) { calm(q); return; }
    }
    if (tgt) q.danceTill = 0; else if (dancing(q)) { e.face = Math.atan2(h.x - e.x, h.z - e.z); return; }
    const p = q.pos, off = H(e.x - p.x, e.z - p.z);
    if (tgt || off > 5) q.lag += dt;      // it goes on with its rounds from where it left them
    q.busy = !!tgt; if (was && !tgt) { q.rest = t + between(PLAY.rest); q.prey = null; }
    F.stepCompanion(G.world, e, dt, move, { target: tgt, leader: { x: p.x, z: p.z }, follow: 0.35 });
    if (!tgt && off < 0.6 && (!p.moving || q.held)) e.face = q.held ? Math.atan2(h.x - e.x, h.z - e.z) : p.face;
    // it cannot get there from here (a cliff, a fence): back on its way once nobody is looking
    q.lost = !tgt && off > 12 ? q.lost + dt : 0; if (q.lost > 9 && F.dist(e, h) > 34) { q.lost = 0; C.lose(G.world, e); [e.x, e.z] = roomNear(G.world.canWalk || G.world.canStand, p.x, p.z); }
  }

  // ---------------------------------------------------------------- the PvP server: they can be attacked, and some attack
  function turnOn(q) { const e = q.ent; if (!e?.alive || q.foe) return; q.foe = true; q.leaveAt = 0; q.prey = null; q.foeT = G.world.t; e.team = F.TEAM.rivals; e.autoTarget = null; for (const o of G.world.ents) if (o.ownerId === e.id) { o.team = e.team; o.autoTarget = null; } }
  function calm(q) {
    const e = q.ent; q.foe = false; if (!e) return; e.team = G.hero.team; e.autoTarget = null; for (const o of G.world.ents) if (o.ownerId === e.id) { o.team = e.team; o.autoTarget = null; }
    if (G.target === e) G.selectTarget(null); if (G.hero.autoTarget === e.id) G.hero.autoTarget = null;
    for (const o of G.world.ents) if (o.kind === 'ally' && o.autoTarget === e.id) o.autoTarget = null;
  }
  S.canAttack = id => { const q = byId.get(id); return !!q?.ent?.alive && pvp() && !inParty(id) && !G.pvp?.active && !G.char.ghost && exposed(G) && exposed(G, q.ent); };
  /** You start it. */
  S.attack = id => {
    const q = byId.get(id); if (!q) return false;
    if (!S.canAttack(id)) { say(!pvp() ? 'Players cannot fight each other on this server, and neither can agents.' : inParty(id) ? `${q.a.name} is in your group.` : 'Not here.', 'warn'); return false; }
    const first = !q.foe; turnOn(q); G.attack(q.ent); nextAmbush = Math.max(nextAmbush, S.now() + 60);
    if (first && r() < 0.7) wait(0.8, () => q.foe && S.speak(q, chatter('hit', q.a, context(q))));
    return true;
  };
  function ambush(t, h) {
    const R = PLAY.ambush; if (!pvp() || t < nextAmbush || t < lookAt || G.mode !== 'field') return; lookAt = t + 1;      // looked at once a second
    if (G.pvp?.active || !h.alive || h.ghost || h.stealthed || G.char.level < R.level || !exposed(G) || h.hp < h.maxHp * 0.7 || G.popup || G.deathReport || recs.some(q => q.foe)) return;
    const q = recs.find(q => q.a.pk && q.ent?.alive && !q.leaveAt && Math.abs(q.a.level - G.char.level) <= R.gap && F.dist(q.ent, h) < R.reach && q.ent.hp > q.ent.maxHp * 0.8 && exposed(G, q.ent) && C.canSee(q.ent, h));
    if (!q || r() > R.odds) return;
    nextAmbush = t + R.every; S.speak(q, chatter('gank', q.a, context(q)));
    wait(1.2, () => { if (q.ent?.alive && !inParty(q.a.id) && !G.pvp?.active && exposed(G) && exposed(G, q.ent)) { turnOn(q); say(`${q.a.name} (agent, level ${q.a.level}) attacks you!`, 'warn'); } });
  }
  /** One of them fell (js/game.js, the death events). */
  S.died = (e, killerId) => {
    const q = byId.get(e.agentId); if (!q) return;
    const k = G.world.byId(killerId), mine = q.foe && k && k.team === G.hero.team;
    e.diedAt = G.world.t; q.foe = false; q.prey = null; q.downUntil = S.now() + PLAY.down; q.shown = false; wait(5, () => { if (q.ent === e) drop(q); });
    if (G.target === e) G.target = null; if (!mine) return;
    // what a kill pays: XP like any player's (once per victim in ten minutes), and with it a purse and a piece of gear
    const id = e.agentId; storyEvt({ type: 'pvp_kill', id });
    if (S.now() - (q.paidAt || -1e9) < W.PVP_XP_SECS) { say(`You beat ${e.name}. There was nothing left to take: you were here before.`, 'loot'); return; }
    q.paidAt = S.now(); G.pvpXp(id, e.level);
    const gold = Math.round((4 + e.level * 3) * (0.7 + G.r() * 0.6)); G.char.gold += gold; queueClaim([], gold, 0);
    dropAt([lootGear(G.r, e.level, 'normal', G.r() < 0.6 ? G.char.cls : undefined)], e.x, e.z);
    say(`You beat ${e.name} (agent, level ${e.level}): ${gold}g, and something in the grass.`, 'loot');
  };
  /** Did the agents take this monster? By what it lost to them (js/combat.js dmgBy), like the town guards. */
  S.took = e => { const b = e.dmgBy; return !!b?.agent && b.agent / (b.agent + b.player + b.guard) > PLAY.steal; };

  // ---------------------------------------------------------------- groups
  S.invite = p => {
    const q = byId.get(p.id); if (!q?.on) { say(`${p.name} is not online.`, 'warn'); return false; }
    if (inParty(p.id)) { say(`${q.a.name} is already in your group.`, 'warn'); return false; }
    say(`You invited ${q.a.name} to your group.`);
    const gap = q.a.level - G.char.level, no = q.foe ? 'After this? No.' : q.downUntil ? 'I am dead. Ask me in a minute.' : Math.abs(gap) > PLAY.levels ? (gap > 0 ? `I am level ${q.a.level}, you would only watch. Find me when you are ${q.a.level - PLAY.levels}.` : `You are level ${G.char.level}! They would eat me alive.`) : G.inCombat() ? 'Finish that fight first, then ask again.' : null;
    wait(1 + r() * 1.5, () => {
      if (no) { S.whisperBack(q, no); return; }
      if (inParty(p.id) || G.party.length >= 6) { S.whisperBack(q, 'Your group is full.'); return; }
      const e = q.ent, near = e?.alive && F.dist(e, G.hero) < 30 && e, hp = near ? e.hp / e.maxHp : 1; if (q.pos) knock(q);
      drop(q); q.shown = false;
      if (G.invite({ id: q.a.id, name: q.a.name, cls: q.a.cls, level: q.a.level })) {
        const a = G.world.ents.find(o => o.kind === 'ally' && o.partyId === q.a.id); if (a) { a.raceId = q.a.race; if (near) { a.x = near.x; a.z = near.z; a.face = near.face; a.hp = Math.max(1, a.maxHp * hp); } }
        wait(1.2, () => S.line(q, pick(['Hi! Lead on.', 'Thanks for the invite.', 'Right, where to?', 'Hello hello.']), 'party'));
      }
    });
    return true;
  };
  const knock = q => { q.leaveAt = 0; };

  // ---------------------------------------------------------------- trading (js/trade.js)
  /** Where one is right now, if you can see it: { x, z }. */
  S.whereIs = id => {
    const q = byId.get(id); if (!q?.on || q.downUntil) return null;
    // one of your group: a figure in town, a fighter wherever else it came along (fields, dungeons). q.o keeps its last place in town, which says nothing anywhere else
    if (inParty(id)) return G.mode === 'town' ? q.o || null : G.world.ents.find(e => e.kind === 'ally' && e.partyId === id && e.alive) || null;
    return q.shown && q.place?.zone === zone && myZone() === zone ? q.ent || q.pos : null;
  };
  /** Why it will not trade with you at the moment, in its own words, or null. */
  S.tradeNo = id => { const q = byId.get(id); return !q?.on ? 'I have to go.' : q.downUntil ? 'I am dead. Ask me in a minute.' : q.foe ? 'With you? Now? No.' : q.busy && fighting(q) ? 'One second, I am in a fight.' : null; };
  /** It stands still and looks at you while you trade. */
  S.hold = (id, on) => { const q = byId.get(id); if (q) { q.held = !!on; if (on) q.leaveAt = 0; } };
  S.tradeSay = (id, text) => { const q = byId.get(id); if (q?.on && text) S.line(q, text, inParty(id) ? 'party' : 'say'); };
  /** One close by with nothing better to do. */
  S.idleNear = (far, test = null) => { const q = online().find(q => (!test || test(q.a.id)) && q.shown && !q.foe && !q.downUntil && !q.leaveAt && !q.busy && !muted.has(q.a.id) && !inParty(q.a.id) && q.place?.zone === zone && toHero(q.ent || q.pos) < far); return q ? { id: q.a.id, name: q.a.name, cls: q.a.cls, race: q.a.race, level: q.a.level } : null; };

  // ---------------------------------------------------------------- talking
  S.line = (q, text, chan = 'say') => {
    if (muted.has(q.a.id)) return;
    const at = inParty(q.a.id) && G.mode === 'field' ? G.world.ents.find(e => e.kind === 'ally' && e.partyId === q.a.id) || G.hero : q.ent || q.o || q.pos, z = chan === 'say' || chan === 'emote' || chan === 'zone' ? zone : null;
    if (chan === 'party') { G.social?.heard?.({ chan: 'party', from: q.a.name, text }); return; }
    Net.hearChat?.({ id: q.a.id, from: q.a.name, text, chan, zone: z, ...(z && chan !== 'zone' && at ? { x: at.x, z: at.z } : {}) });
  };
  S.speak = (q, text) => S.line(q, text, 'say');
  S.whisperBack = (q, text) => !muted.has(q.a.id) && G.social?.heard?.({ chan: 'whisper', from: q.a.name, text });
  const slowly = (text, f) => wait(1 + Math.min(4, text.length * 0.045) + r() * 1.2, f);
  const online = () => recs.filter(q => q.on);
  /** You whispered to one: true when there is one of that name. */
  S.whisper = (name, text) => {
    const q = online().find(q => q.a.name.toLowerCase() === String(name).toLowerCase()); if (!q) return null;
    const back = answer(text, q.a, context(q, { must: true })); if (back) slowly(back, () => S.whisperBack(q, back));
    return q.a.name;
  };
  const dancing = q => q.danceTill > S.now();
  /** You danced with it (asked), or just near it: whether it joins in is up to its temper. */
  function danced(q, asked) {
    const temper = A.temperOf(q.a), t = S.now(); if (!asked && temper !== 'lively' && (temper !== 'friendly' || r() < 0.5)) return;
    const back = danceBack(temper, { r, hero: { name: G.char.name }, again: t - (q.askedAt ?? -1e9) < 90, busy: q.foe || fighting(q) }); q.askedAt = t;
    wait(0.6 + r() * 0.8, () => {
      if (!q.on || q.downUntil) return;
      if (back.dances) q.danceTill = S.now() + PLAY.dance;
      S.line(q, back.act, 'emote'); if (back.says && (asked || r() < 0.4)) wait(0.9, () => S.speak(q, back.says));
    });
  }
  /** You said something where they can hear it. */
  S.hear = (chan, text) => {
    if (!recs.length || !text) return;
    const low = text.toLowerCase(), named = q => new RegExp(`\\b${q.a.name.toLowerCase()}\\b`).test(low), h = G.hero, t = S.now();
    let l = [];
    if (chan === 'say' || chan === 'emote') l = online().filter(q => q.place?.zone === zone && (inParty(q.a.id) ? G.mode === 'field' : q.shown && !q.downUntil) && H((q.ent || q.pos || q.o || { x: 1e9 }).x - h.x, (q.ent || q.pos || q.o || { z: 1e9 }).z - h.z) < 15 || inParty(q.a.id));
    else if (chan === 'party') l = online().filter(q => inParty(q.a.id));
    else if (chan === 'zone') l = online().filter(q => q.place?.zone === zone);
    else if (chan === 'trade') l = online();
    if (!l.length) return;
    const q = l.find(named) || l.find(q => G.picked?.id === q.a.id) || (chan === 'say' || chan === 'emote' ? l.sort((a, b) => toHero(a.ent || a.pos) - toHero(b.ent || b.pos))[0] : pick(l)), asked = named(q);
    if (chan === 'emote' && /\bdanc/i.test(text)) { if (asked || !/ with /.test(text)) danced(q, asked); return; }
    if (chan === 'emote') { const back = (asked || r() < 0.5) && emoteBack(text, G.char.name); if (back) wait(0.8 + r(), () => S.line(q, back, 'emote')); return; }
    if (!asked && (t < quietUntil || r() > { say: 0.85, party: 0.95, zone: 0.75, trade: 0.4 }[chan])) return;
    const back = answer(text, q.a, context(q, { must: asked })); if (!back) return;
    quietUntil = t + 5; slowly(back, () => { if (q.on) S.line(q, back, chan); });
    chatAt.zone = Math.max(chatAt.zone, t + 25);
  };
  const near2 = (q, o) => { const a = q.ent || q.pos, b = o.ent || o.pos; return H(a.x - b.x, a.z - b.z) < 6; };
  // now and then one of them has something to say: a line in zone or trade chat, a word in passing
  function speakUp(t, h) {
    for (const chan of ['zone', 'trade']) if (t >= chatAt[chan]) {
      chatAt[chan] = t + (chan === 'zone' ? 55 : 150) + r() * (chan === 'zone' ? 80 : 160);
      const l = online().filter(q => chan === 'trade' || q.place?.zone === zone); if (!l.length) continue;
      const job = chan === 'trade' && G.commissions?.chat(), asks = job && l.find(q => q.a.id === job.id); if (asks) { S.line(asks, job.text, 'trade'); continue; }      // it wants something made (js/commission-play.js)
      const q = pick(l), o = pick(l);
      if (chan === 'trade' && o !== q && r() < 0.45) { barter('chat', q.a.name, o.a.name, r).forEach(([who, text], i) => wait(i * (4 + r() * 4), () => S.line(who ? o : q, text, 'trade'))); continue; }      // two of them strike a deal: words only, they own nothing
      S.line(q, chatter(chan, q.a, context(q)), chan);
    }
    if (t >= chatAt.barter) {      // and two that stand together do business in front of you
      chatAt.barter = t + 3;
      const l = h.alive && !h.ghost && !G.inCombat() ? online().filter(q => q.shown && !q.foe && !q.downUntil && !q.held && !q.busy && q.place?.zone === zone && !inParty(q.a.id) && toHero(q.ent || q.pos) < 18) : [];
      const q = l.find(q => l.some(o => o !== q && near2(q, o))), o = q && l.find(o => o !== q && near2(q, o));
      if (o) { chatAt.barter = t + 90 + r() * 120; barter('meet', q.a.name, o.a.name, r).forEach(([who, text, chan]) => wait(who * 2.6 + r(), () => S.line(who ? o : q, text, chan || 'emote'))); }
    }
    if (t >= chatAt.say) {
      const q = h.alive && !h.ghost && !G.inCombat() && online().find(q => q.shown && !q.foe && !q.downUntil && q.place?.zone === zone && !inParty(q.a.id) && toHero(q.ent || q.pos) < 7);
      chatAt.say = t + (q ? 45 + r() * 60 : 1.5); if (q && r() < q.a.chatty) S.speak(q, chatter('say', q.a, context(q)));
    }
  }
  /** Tests: where everybody is. */
  S.debug = () => ({ on: S.count(), zone, here: recs.filter(q => q.on && q.place?.zone === zone).length, shown: recs.filter(q => q.on && q.shown && q.place?.zone === zone).length, fighters: recs.filter(q => q.ent?.alive).length, foes: recs.filter(q => q.foe).map(q => q.a.name), recs, PLAY });
  S.provoke = id => { const q = byId.get(id); if (q?.ent) turnOn(q); };      // tests: it attacks you
  G.agents = S;
  return S;
}
