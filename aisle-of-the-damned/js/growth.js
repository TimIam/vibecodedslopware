// Aisle of the Damned: the computer-run players earn experience and level up as you do: your group's (hired companions and
// agents) and the agents that fight near you. What they have earned is kept with your character (G.char.grown: id -> all the
// XP of their life, as the server keeps yours), on top of the level they start at, so it outlasts the group, a zone, a
// dungeon, their death and a reload. Another character, or another player, starts from the cast as it is (js/agents.js).
//
// The rules:
//   - your group gets exactly what you get, the same number for everybody, whatever their level and wherever they stand
//     (Tim, 2026-12-29: "They should be the exact same"): kills, work, quests, story. Only when you are at the level cap,
//     and earn nothing yourself, is it worked out at their own level, so that they can still catch up.
//   - an agent outside your group gets a whole kill it took part in (a blow, or a heal on somebody in that fight).
//   - level cap 25. Outside a group nobody leaves their band of levels (LEVELS in agents.js) once that would leave less than
//     GROW.keep of it, so there is always company at every level.
//   - real players in one group tell each other what the agents near them have earned, and the higher number counts for all.
//     A word from outside is believed only up to GROW.over levels above the member who says it (their level by the server).
//
//   attachGrowth(G, deps) -> G.growth
import * as F from './fight.js';
import * as W from './world.js';
import { LEVELS } from './agents.js';

export const GROW = { keep: 0.75, over: 4 };
const CAP = W.totalXpTo(W.MAX_LEVEL);
export const bandOf = level => LEVELS.findIndex(([lo, hi]) => level >= lo && level <= hi);
/** May a, one of the cast, go up a level without a group? */
export function mayRise(cast, a) {
  const b = bandOf(a.level); if (b < 0 || bandOf(a.level + 1) === b) return true;
  return cast.reduce((n, o) => n + (bandOf(o.level) === b ? 1 : 0), 0) > Math.ceil(LEVELS[b][2] * GROW.keep);
}

export function attachGrowth(G, { say, allyKit }) {
  const book = () => (G.char.grown ||= {}), S = {};
  const total = (id, base) => { const n = +book()[id]; return Math.min(CAP, Math.max(W.totalXpTo(base), n > 0 ? n : 0)); };
  const bots = () => G.party.filter(p => !p.me && !p.real), agent = id => G.agents.get(id), baseOf = p => agent(p.id)?.a.base ?? p.base ?? p.level;
  const allyOf = id => G.world?.ents.find(e => e.kind === 'ally' && e.partyId === id && !e.puppet && !e.real) || null;

  S.levelOf = (id, base) => W.levelForXp(total(id, base));
  /** Somebody joins: { base, level }. A hired companion comes at your level, and as far into it as you are. */
  S.join = o => {
    const a = agent(o.id)?.a; if (a) return { base: a.base, level: a.level };
    const base = o.level || G.char.level; if (base === G.char.level) book()[o.id] = Math.max(total(o.id, base), Math.min(CAP, W.totalXpTo(base) + G.char.xp));
    return { base, level: S.levelOf(o.id, base) };
  };
  // the new level, on whatever stands for them right now. quiet: heard from a groupmate, so no show and no healing
  function rise(id, level, quiet) {
    const q = agent(id), p = G.party.find(p => p.id === id && !p.real), who = q?.a || p; if (!who) return; const from = who.level;
    if (p) p.level = level; if (q) G.agents.grew(id, level);
    const e = p ? allyOf(id) : q.ent;
    if (e) {
      e.gear = allyKit({ id, cls: who.cls, base: q ? q.a.base : p.base }, level); F.refreshHero(e, level, e.gear);
      if (!e.alive) e.hp = 0; else if (!quiet) e.hp = e.maxHp;      // as yours is (js/game.js gainXp)
      if (e.alive && !quiet) G.fx.push({ type: 'levelup', id: e.id, level, x: e.x, z: e.z, t: G.time + 1e-4 });      // (a quest is handed in between two steps)
    }
    if (quiet) return;
    if (p) { const learned = G.classes[who.cls].abilities.filter(a => a.unlock > from && a.unlock <= level).map(a => a.name); say(`${who.name} is now level ${level}${learned.length ? ' and learned ' + learned.join(', ') : ''}.`, 'party'); }
    G.agents.cheer(id);
    G.saveSoon();
  }
  function give(id, base, xp, hold = false) {
    if (!(xp > 0)) return;
    const was = total(id, base), lv = W.levelForXp(was); let now = Math.min(CAP, was + Math.round(xp));
    if (hold && W.levelForXp(now) > lv) now = W.totalXpTo(lv + 1) - 1;
    book()[id] = now; const next = W.levelForXp(now); if (next > lv) rise(id, next);
  }
  /** Something you are paid for: pay(level) -> XP. Call it before the XP is yours: it is worked out at your level, for all. */
  S.share = pay => { const lv = G.char.level, xp = lv < W.MAX_LEVEL ? pay(lv) : null; for (const p of bots()) give(p.id, baseOf(p), xp ?? pay(p.level)); };
  /** A monster fell: the agents outside your group that had a hand in it. */
  S.kill = (e, pay) => {
    if (!G.agents.on || !e.threat?.size) return;
    const hands = new Set(); for (const id of e.threat.keys()) { const f = G.world.byId(id); hands.add(f?.isPet ? f.ownerId : id); }
    for (const q of G.agents.fighters()) if (hands.has(q.ent.id) && !q.foe) give(q.a.id, q.a.base, pay(q.a.level), !mayRise(G.agents.cast(), q.a));      // (not while it fights you: a level heals)
  };

  // ---- between real players of one group (js/social.js 'vit'): [[number of the agent, XP], ...]
  S.tell = () => {
    if (!G.agents.on) return null;
    const out = [...bots().map(p => agent(p.id)), ...G.agents.fighters()].filter(q => q && book()[q.a.id] > W.totalXpTo(q.a.base)).map(q => [q.a.i, book()[q.a.id]]);
    return out.length ? out.slice(0, 20) : null;
  };
  S.heard = (list, level) => {
    if (!G.agents.on || !Array.isArray(list)) return;
    const top = W.totalXpTo(Math.min(W.MAX_LEVEL, (level | 0) + GROW.over)), cast = G.agents.cast();
    for (const m of list.slice(0, 20)) {
      const a = cast[m?.[0]], n = Math.min(top, Math.floor(m?.[1])); if (!a || !(n > total(a.id, a.base))) continue;
      const lv = a.level; book()[a.id] = n; const next = W.levelForXp(n); if (next > lv) rise(a.id, next, true);
    }
  };
  G.growth = S;
  return S;
}
