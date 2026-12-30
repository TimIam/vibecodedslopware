// Aisle of the Damned: what the group is up to, and how its computer-run members get on with it. They show you the way when
// you stand about, start the fight when you come along, stay round you while you work, and ask when there is nothing to do.
// No DOM: the card is js/ui-plan.js, the words js/plan-talk.js, the notes docs/ORDERS.md ("The plan").
//
//   attachPlan(G, { say, route }) -> G.plan
//     plug({ on, ctx, busy, sees })     from js/main.js: the setting, what the quest arrow knows (js/questnav.js ctx), a window is open,
//                                       would a spot be in the picture
//     choose(o) .open() .hear(chan, text) .notNow()     you say what to do: a button, the wheel, the chat
//     tick()                      once a step, before the AI (js/game.js)
//     prey(e)                     the enemy this companion is to go for though nobody fights it yet, or null
//     guide(e, o)                 its step (opts of F.stepCompanion), with the place it leads from in it
//     walk(b, dt, move)           the same for an agent in town, where they are figures (js/agents-play.js)
//     posted(e)                   it is ahead of you on purpose, not lost (js/keep-up.js)
//
// The plan is this player's, and it moves only this client's own members: nobody else's game steers them. With real players
// in the group only the leader's client has one; the helpers of the others follow and fight as they always did.
// Orders (js/orders.js) come first: one of them ends what is going on here.
import * as C from './combat.js';
import { questCandidates } from './questnav.js';
import * as Q from './quests.js';
import { gatherSkill } from './items.js';
import { steer } from './steer.js';
import { THREAT, noticeR } from './threat.js';
import { dangers, settle, ahead, searching, minds } from './lead-way.js';
import { CLASSES } from './classes.js';
import { talk, temper } from './plan-talk.js';
import { answer } from './agent-talk.js';

export const LEAD = {      // showing the way. Metres and seconds
  idle: 14, keen: 3,                    // you stand still this long before one sets out; when you chose the plan yourself
  out: 11, ahead: 7, cave: 5,           // how far ahead they stop first; while you come along; in a dungeon
  come: 1.5, elsewhere: 5, off: 7,      // you moved this much: with them, or somewhere else. off: from the way, before they look again
  wait: 12,                             // they wait this long for you, and come back
  again: [90, 240, 600], chosen: [40, 120, 300],      // not followed: until the next try, longer every time
  rest: { done: 12, elsewhere: 60, order: 60, no: 480, lost: 10 },
  window: 30,                           // a window you open on the way: they wait this long
  away: 180,                            // nothing done for this long: nobody is there, and nobody is prodded
  ask: 420, card: 45,                   // "what are we doing?" again after this; how long the card stays
  boss: 18, level: 3,                   // no nearer to a boss; quests this far above you are not pushed
  // the enemies beside the way (js/lead-way.js)
  avoid: true, look: 0.5, scan: 60,     // (false: straight on, to compare with in tools/lead-sim.mjs.) They look this often, this far ahead
  berth: 3, wide: 7, shy: 1.5,          // kept from whoever would notice you: on the way, past the strong ones, and where they stand still
  detour: [1.6, 30], far: [3, 140],     // a way round may be this many times as long and so many metres more; when you said no to clearing it
  early: 40, nodes: [1200, 4000], slice: 60, retry: 2.5,      // they leave the way this long before it is needed. Cells one search may look at, and in one step of the game; none found: the next search after this
  pack: 2,                              // more enemies than this for each of you is too many
  join: 5, step: 1.5, sure: 1, answer: 25,      // asked, you come this much closer to it, right up to them, and stay a moment: that is a yes. How long they wait for one
  back: 14, help: 26,                   // attacked farther from you than this, they come back first; the others go this far to help
  loot: 4, well: { hp: 0.75, mate: 0.7, mana: 0.5, secs: 25 },      // after a fight: time to pick things up, and until everybody is well again
};
export const PULL = {      // starting a fight
  reach: 18, cave: 14, close: 14,       // the enemy from you, and the one who starts it from you
  clear: 30,                            // the same for a pack you agreed to clear out of the way
  tank: 3.5, breath: 1.5,               // you are the tank: your moment. Between two groups of enemies
  above: 2, below: 5,                   // levels, against yours
  hp: 0.6, mate: 0.5, mana: 0.3,        // not below this
  hot: 20, away: 40,                    // they go on this long after a fight for the plan; you did nothing for this long: they stop
  give: 8, skip: 30,                    // cannot get at it: another one
  cry: 0.02, cryGap: 1200, line: 0.12,  // a tank's battle cry, very rarely; a word at a pull, now and then
  guard: 2, idle: 240,                  // gathering: enemies that would notice you, and this much; no work for this long: done?
};
// How bold they are (the bar in the social window, "Group plan"): the middle one is LEAD and PULL as they stand.
//   above: levels over yours that are still fair. reach: times PULL.reach. berth, wide, detour: the way round enemies. auto: whoever is
//   in the way is cleared without asking you. pack: as LEAD.pack. low: health of you, health of a member, mana below which no fight is
//   started; well: the same, for going on after one. breath: seconds between two fights. hot: they look for the next one this long.
// Bold or not, they never start on a boss, on what is held or to be left alone, or on what somebody else fights.
export const NERVE = [
  { name: 'Careful', text: 'Wide around enemies, only fights at or below your level, long rests.', above: 0, reach: 0.6, berth: 6, wide: 10, detour: [2.2, 50], auto: false, pack: 1, low: [0.85, 0.8, 0.6], well: [0.95, 0.9, 0.8], breath: 4, hot: 8 },
  { name: 'Cautious', text: 'Around enemies where it can, and a good rest between fights.', above: 1, reach: 0.8, berth: 4, wide: 8, detour: [1.9, 40], auto: false, pack: 1.5, low: [0.7, 0.65, 0.45], well: [0.85, 0.8, 0.65], breath: 2.5, hot: 14 },
  { name: 'Balanced', text: 'Around enemies, and asks you before clearing a pack in the way.', above: PULL.above, reach: 1, berth: LEAD.berth, wide: LEAD.wide, detour: LEAD.detour, auto: false, pack: LEAD.pack, low: [PULL.hp, PULL.mate, PULL.mana], well: [LEAD.well.hp, LEAD.well.mate, LEAD.well.mana], breath: PULL.breath, hot: PULL.hot },
  { name: 'Bold', text: 'Clears what is in the way without asking. Short rests.', above: 2, reach: 1.3, berth: 2, wide: 5, detour: [1.25, 12], auto: true, pack: 2.5, low: [0.45, 0.4, 0.2], well: [0.6, 0.55, 0.35], breath: 0.8, hot: 40 },
  { name: 'Reckless', text: 'Straight through, one fight after the other, up to three levels above you.', above: 3, reach: 1.6, berth: 1, wide: 3, detour: [1, 0], auto: true, pack: 3, low: [0.35, 0.3, 0.1], well: [0.4, 0.35, 0.15], breath: 0.3, hot: 80 },
];
export const WORK = { lumberjacking: ['chop trees', 'tree'], mining: ['mine', 'vein'], herbalism: ['pick herbs', 'herb'], farming: ['harvest crops', 'crop'] };
const H = Math.hypot;

// ---------------------------------------------------------------- the rules, as plain functions
/** tank, healer or damage. The Greeter mends too, so it is nobody to send in first. */
export const roleOf = cls => (THREAT.class[cls] ? 'tank' : CLASSES[cls]?.roles.includes('healer') ? 'healer' : 'damage');
/** Who starts the fight: { who, wait }. who: a member, or null when it has to be you. you: your class. */
export function starter(you, members) {
  const of = r => members.filter(m => roleOf(m.cls) === r), tank = of('tank').sort((a, b) => THREAT.class[b.cls] - THREAT.class[a.cls])[0];
  if (tank) return { who: tank, wait: 0 };
  return { who: of('damage')[0] || null, wait: roleOf(you) === 'tank' ? PULL.tank : 0 };
}
/** An enemy to start on. named: the quest asks for this very one. any: too weak for you is fine too. ours: the ids of you and yours. */
export function suitable(m, { level, named = false, any = false, ours = new Set(), above = PULL.above }) {
  if (m.kind !== 'monster' || !m.alive || m.evading || m.ai || m.boss || m.dungeonBoss || m.grubb || m.repo || m.worldBoss || m.wbAdd) return false;
  if (m.autoTarget != null && !ours.has(m.autoTarget)) return false;
  if (!named && (m.rare || m.champion || m.elite || m.def?.livestock || !any && m.level < level - PULL.below)) return false;
  return m.level <= level + above;
}
// Work for your own shop is yours alone.
const shopWork = (c, stories) => {
  const q = Q.quest(c.questId); if (q) return Q.objectiveOf(q).type === 'shop_order';
  return c.spot === 'store' || ['sell_in_shop', 'buy_from_player'].includes(stories.find(s => s.line.id === c.questId)?.step?.type);
};
/** The step to do next out of what the quest arrow sees: the pinned quest's, else the nearest. find: a new quest instead. */
export function questGoals(ctx, { find = false } = {}) {
  if (!ctx) return [];
  const stories = Q.storyActive(ctx.quests, ctx.prof), ok = c => !shopWork(c, stories) && (find ? c.kind === 'offer' : c.kind !== 'offer') && !((Q.quest(c.questId)?.level || 0) > ctx.level + LEAD.level);
  const pinned = !find && ctx.pin ? questCandidates(ctx).filter(ok) : [];
  // through the portal to the siege zones, and up to a keep (docs/SIEGE.md), only when you pinned that quest: a siege is your idea
  return pinned.length ? pinned : questCandidates({ ...ctx, pin: null, offers: find }).filter(c => ok(c) && !c.portal && c.spot !== 'keep');
}
/** What you can choose between. */
export function choices({ level, max = 25, prof = null, quests = false, working = null }) {
  const out = [];
  if (working) out.push({ id: 'next', label: `Next ${WORK[working][1]}` });
  if (quests) out.push({ id: 'quest', label: 'Do my quests' });
  if (level < max) out.push({ id: 'grind', n: 1, label: `Hunt until level ${level + 1}` }); else out.push({ id: 'grind', n: 0, label: 'Hunt monsters' });
  if (level + 1 < max) out.push({ id: 'grind', n: 2, label: `Hunt until level ${level + 2}` });
  for (const p of Object.keys(WORK)) if (prof?.known?.includes(p) && p !== working) out.push({ id: 'gather', prof: p, label: `Guard me: I ${WORK[p][0]}` });
  return [...out, { id: 'find', label: 'Find us a quest' }, { id: 'follow', label: 'Just follow me' }];
}
/** What somebody means by a line in the group's chat: { id, n?, prof? }, or null when it is about something else. */
export function wish(text) {
  const s = String(text || '').toLowerCase(), few = s.split(/\s+/).filter(Boolean).length <= 3;
  if (/\bwhat('?s| is)? (are we|should we|do we|shall we|now|next|the plan)\b/.test(s)) return { id: 'what' };
  if (/\b(not now|no thanks|give me a (minute|moment|sec)|stop (that|it|nagging))\b/.test(s)) return { id: 'no' };
  if (/^(yes|yeah|yep|ok|okay|sure|do it|go)\b|\bclear (it|them|the way)\b/.test(s) && few) return { id: 'yes' };
  if (/\b(go )?(round|around) (it|them)\b|\bavoid\b/.test(s) || /^(no|nope)\b/.test(s) && few) return { id: 'around' };
  if (/\bnext (tree|vein|herb|crop|node|one)\b/.test(s)) return { id: 'next' };
  if (/\bgrind(ing)?\b|\bhunt(ing)?\b|\b(farm|kill)(ing)? (some )?(mobs|monsters|stuff|things)\b|\blevel up\b/.test(s)) {
    const n = /\b(\d)\b|\b(two|couple|few)\b/.exec(s); return { id: 'grind', n: n ? (n[1] ? Math.max(1, Math.min(5, +n[1])) : 2) : 1 };
  }
  const work = [['lumberjacking', /\b(chop(ping)?|trees?|wood|lumber)\b/], ['mining', /\b(mine|mining|ore|veins?)\b/], ['herbalism', /\b(herbs?|herbalism)\b/], ['farming', /\b(farm(ing)?|crops?|harvest(ing)?)\b/]].find(([, re]) => re.test(s));
  if (work && (few || /\b(protect|guard|cover|watch|join|help|while|let'?s|want)\b/.test(s))) return { id: 'gather', prof: work[0] };
  if (/\bfind\b.*\bquests?\b|\bnew quests?\b/.test(s)) return { id: 'find' };
  if (/\bquests?\b|\bquesting\b/.test(s) && (few || /\b(do|let'?s|my|our|want)\b/.test(s))) return { id: 'quest' };
  if (/\b(just )?follow me\b|\bjust follow\b|\bstay with me\b/.test(s)) return { id: 'follow' };
  return null;
}
/** The way as one line to walk along: { pts, len, at(s) -> [x, z], find(x, z, from) -> { s, off } }. */
export function track(pts) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + H(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = cum.at(-1);
  return { pts, len,
    at(s) { s = Math.max(0, Math.min(len, s)); let i = 1; while (i < pts.length - 1 && cum[i] < s) i++; const d = cum[i] - cum[i - 1] || 1, k = (s - cum[i - 1]) / d, a = pts[i - 1], b = pts[i] || a; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; },
    cut(a, b) { if (b <= a) return []; const out = [this.at(a)]; for (let i = 0; i < pts.length; i++) if (cum[i] > a + 0.01 && cum[i] < b - 0.01) out.push(pts[i]); out.push(this.at(b)); return out; },
    /** Where on it somebody is: only the part round where they were, and of two stretches as near the later one, so that a way
     *  that doubles back past them is cut short and does not hold them up. */
    find(x, z, from, back = 6) {
      let best = { s: from, off: Infinity };
      for (let i = 1; i < pts.length; i++) {
        if (cum[i] < from - back || cum[i - 1] > from + 20) continue;
        const [ax, az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][1] - az, l = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), off = H(x - ax - dx * k, z - az - dz * k), s = cum[i - 1] + Math.sqrt(l) * k;
        if (off < best.off || off < best.off + 1 && s > best.s + 4) best = { s: Math.max(from - back, s), off };
      }
      return best;
    } };
}
const NEAR = { person: 6.5, road: 8, node: 6.5, place: 7.5, room: 7.5, kill: 0 };      // you are there: they stand at it, and you a few steps behind them

export function attachPlan(G, { say = () => { }, route = () => null, r = Math.random } = {}) {
  const DEFAULT = () => ({ id: 'quest', chosen: false });
  let env = { on: () => true, nerve: () => 2, ctx: () => null, busy: () => false, sees: () => true }, plan = DEFAULT(), lead = null, prey = null, asking = null, world = null, had = 0;
  let thinkAt = 0, was = null, acted = 0, still = 0, restAt = 0, askAt = 0, asks = 0, missed = 0, hotAt = -1e9, breath = 0, goal = null, goalAt = -1e9, wants = new Set(), team = [], foes = [], asleep = [], last = null, worked = 0;
  const skip = new Map(), said = new Map(), words = new Map(), gaps = new Map(), rested = {};
  const T = () => G.time, D = (a, b) => H(a.x - b.x, a.z - b.z), cave = () => G.mode === 'dungeon';
  /** How bold they are: a row of NERVE. */
  const nerve = () => NERVE[env.nerve()] || NERVE[2];
  const S = { over: null, plug(l) { env = { ...env, ...l }; }, get now() { return plan; }, get lead() { return lead; }, get target() { return prey; }, get goal() { return goal; } };

  // ---------------------------------------------------------------- who
  /** Your own computer-run members who are here: { id, name, cls, e }. In town they are figures and have no fighter. */
  function members() {
    const of = (id, e) => { const p = G.party.find(p => p.id === id && !p.me && !p.real); return p && { id, name: p.name, cls: p.cls, e }; };
    if (G.mode === 'town') return (G.agents?.walking?.() || []).map(b => of(b.key, b)).filter(Boolean);
    if (G.mode !== 'field' && !cave()) return [];
    return G.world.ents.filter(e => e.kind === 'ally' && e.alive && !e.puppet && !e.real && !e.calm).map(e => of(e.partyId, e)).filter(Boolean);
  }
  /** With real players in the group there is one plan, the leader's. */
  S.mine = () => !G.social?.members?.().length || !!G.social.leads?.();
  S.can = () => G.party.some(p => !p.me && !p.real);
  const ordered = () => { const o = G.orders; return !!o && (!!o.rally || !!o.retreat || !!o.guard || o.marks.some(m => m.kind === 'attack')); };
  const idleWork = () => G.fishing || G.eating || G.channel || G.hero.chopping || G.trade?.on || G.dialog || G.popup || G.deathReport || G.riding?.() || G.rideState?.() || G.pvp?.active || G.dq?.heavy?.();

  /** Held by something a blow would break: nobody of yours hits it, and it counts as no attacker until it is free. The one place
   *  for it; js/control.js (G.control.mayHit) has the rule, and without it the same holds count. */
  const held = m => (G.control ? !G.control.mayHit(m) : Object.entries(m.cc || {}).some(([k, c]) => c.until > G.world.t && (C.CC_RULES.breaksOnDamage[k] || c.sleep)));

  // ---------------------------------------------------------------- talk: one voice at a time, and nothing twice in a row
  function speak(m, code, x = {}, gap = 0) {
    const t = T(); if (!m || G.agents?.muted?.(m.id)) return false;
    if (gap) { if (t < (gaps.get(code) ?? -1e9)) return false; gaps.set(code, t + gap); }
    const old = said.get(code) || [], text = talk(code, { r, temper: temper(m.id), hero: G.char.name, me: m.name, level: G.char.level, not: old, ...x }); if (!text) return false;
    said.set(code, [...old, text].slice(-3)); words.set(m.id, { text: text.length > 70 ? text.slice(0, 68) + '...' : text, until: t + 5 });
    if (G.social?.heard) G.social.heard({ chan: 'party', from: m.name, text }); else say(`[Party] ${m.name}: ${text}`, 'party');
    return true;
  }
  /** What a member just said, for the bubble over their head. */
  S.saying = id => { const w = words.get(id); return w && T() < w.until ? w.text : null; };
  const voice = () => (lead && team.find(m => m.id === lead.who)) || team.find(m => m.id === last) || team[0];

  // ---------------------------------------------------------------- the plan
  S.text = () => (plan.id === 'grind' ? (plan.to ? `Hunting until level ${plan.to}` : 'Hunting monsters') : plan.id === 'gather' ? `Guarding you while you ${WORK[plan.prof][0]}` : plan.id === 'find' ? 'Looking for a quest' : plan.id === 'follow' ? 'Following you' : goal?.quest ? `Your quests: ${goal.quest}` : 'Your quests');
  S.options = () => choices({ level: G.char.level, prof: G.char.prof, quests: plan.id !== 'quest', working: plan.id === 'gather' && G.mode === 'field' ? plan.prof : null });
  const fresh = () => { lead = prey = goal = null; goalAt = -1e9; restAt = askAt = missed = 0; skip.clear(); };
  function set(p) { plan = p; asking = null; fresh(); still = acted = worked = T(); had = Object.keys(G.char.quests?.active || {}).length; }
  /** You pick one. */
  S.choose = o => {
    const no = !S.can() ? 'You have no companions or agents with you.' : !S.mine() ? 'The group leader makes the plan.' : null;
    if (no) { say(no, 'warn'); return false; }
    team = members(); const v = voice();
    if (o.id === 'next') return S.next();
    if (o.id === 'gather' && !(WORK[o.prof] && G.char.prof?.known?.includes(o.prof))) { speak(v, 'unskilled'); return false; }
    if (o.id === 'grind') set({ id: 'grind', chosen: true, to: o.n && G.char.level < 25 ? Math.min(25, G.char.level + o.n) : 0 });
    else if (o.id === 'gather') set({ id: 'gather', chosen: true, prof: o.prof });
    else if (o.id === 'find' || o.id === 'follow') set({ id: o.id, chosen: true });
    else set({ id: 'quest', chosen: true });
    if (!speak(v, 'ok_' + plan.id, { to: plan.to, work: WORK[plan.prof]?.[0] })) say(S.text() + '.', 'party');
    return true;
  };
  /** The next tree or vein: one of them walks there with you. */
  S.next = () => {
    if (plan.id !== 'gather') return false; team = members(); asking = null; worked = T();
    const n = nextNode(); if (!n) { speak(voice(), 'nonode', { what: WORK[plan.prof][1] }); return false; }
    end(null); goal = n; goalAt = T(); return start(n);
  };
  S.notNow = () => { const v = voice(); asks++; askAt = T() + LEAD.rest.no; asking = null; end('no'); restAt = T() + LEAD.rest.no; speak(v, 'no'); };
  /** The choice, asked for by you. */
  S.open = () => { if (!S.can()) { say('You have no companions or agents with you.', 'warn'); return false; } if (!S.mine()) { say('The group leader makes the plan.', 'warn'); return false; } team = members(); asking = { who: voice()?.id || null, by: 'you', at: T(), until: T() + LEAD.card }; return true; };
  /** The card on the screen: { who, name, cls, text, options, left }, or null. Never in a fight. */
  S.card = () => {
    if (!asking || foes.length || asleep.length || G.inCombat?.()) return null;
    const p = G.party.find(p => p.id === asking.who); return { id: asking.at, name: p?.name || 'Your group', cls: p?.cls, by: asking.by, now: S.text(), options: S.options(), left: asking.until - T(), span: LEAD.card };
  };
  S.shut = () => { if (asking?.by === 'you') asking = null; else if (asking) S.notNow(); };
  /** You said something to the group. True: it was about the plan, and is answered. */
  S.hear = (chan, text) => {
    if (!S.can() || !['party', 'say'].includes(chan)) return false;
    const low = String(text).toLowerCase(), named = G.party.find(p => !p.me && !p.real && low.includes(p.name.toLowerCase()));
    if (chan === 'say' && !named && !(asking && T() < asking.until)) return false;
    const w = wish(text);
    if (!w) {      // a hired companion that is asked what it is says so too; agents answer for themselves (js/agent-talk.js)
      const p = named || G.party.find(p => !p.me && !p.real); if (G.agents?.get?.(p.id) || G.party.some(p => G.agents?.get?.(p.id)) || !/\b(are|r) (you|u)\b.*\b(bots?|npcs?|ai|human|computer|real|people|persons?)\b/i.test(text)) return false;
      const back = answer(text, { level: p.level }, { r, party: true, hero: { name: G.char.name }, cls: p.cls, doing: 'following you', zone: '' }); if (back) G.social?.heard?.({ chan: 'party', from: p.name, text: back }); return !!back;
    }
    if (!S.mine()) return false;
    if (w.id === 'yes' || w.id === 'around') return S.clear(w.id === 'yes');
    if (w.id === 'no') { if (!lead && !asking) return false; S.notNow(); }
    else if (w.id === 'what') S.open();
    else if (w.id === 'next') { if (plan.id !== 'gather') return false; S.next(); }
    else S.choose(w);
    return true;
  };
  /** /plan */
  S.command = rest => {
    const s = String(rest || '').trim(); if (!s) { if (S.open()) say(`${S.text()}. Pick one, or type /plan hunt 2, trees, mining, herbs, crops, quests, find quest, follow or not now.`, 'sys'); return; }
    const w = wish(s) || { follow: { id: 'follow' }, find: { id: 'find' }, off: { id: 'follow' }, next: { id: 'next' }, no: { id: 'no' } }[s.toLowerCase()];
    if (!w) say('Plan what? /plan hunt, hunt 2, trees, mining, herbs, crops, quests, find quest, follow or not now.', 'sys'); else if (w.id === 'no') S.notNow(); else if (w.id === 'what') S.open(); else S.choose(w);
  };

  // ---------------------------------------------------------------- where to
  const spotOf = c => ({ key: [c.questId, c.kind, c.label.replace(/ \d+\/\d+/, ''), c.via?.to].join('|'), kind: c.via ? 'road' : c.spot === 'mon' ? 'kill' : c.spot === 'npc' ? 'person' : c.spot === 'node' || c.spot === 'profession' ? 'node' : 'place', x: c.x, z: c.z, name: c.name, quest: c.quest, deed: c.kind, to: c.via ? (c.via.to === 'town' ? 'Brindlemarket' : G.zoneName?.(c.via.to) || c.via.to) : null, respawn: !!c.respawn });
  const level = () => Math.min(G.char.level, G.hero.level ?? G.char.level), ours = () => { const s = new Set([G.hero.id]); for (const m of team) s.add(m.e.id); for (const e of G.world.ents) if (e.kind === 'ally') s.add(e.id); else if (e.ownerId != null && s.has(e.ownerId)) s.add(e.id); return s; };
  const wayOut = ctx => { const e = ctx?.exits?.[0]; return e ? { key: 'out', kind: 'road', x: e.x, z: e.z, name: 'the way out', to: G.zoneName?.(e.to) || 'the fields' } : null; };
  function prowl() {      // the nearest that is worth hunting: one that is out there, else a camp of the right level
    const h = G.hero, L = level(); let best = null, bd = Infinity;
    const take = (x, z, lv, name) => { const spot = `${Math.round(x / 4)},${Math.round(z / 4)}`; if (skip.get(spot) > T()) return; const d = H(x - h.x, z - h.z) + Math.max(0, L - lv) * 8; if (d < bd) { bd = d; best = { key: 'hunt', kind: 'kill', x, z, name, spot }; } };
    for (const m of G.world.ents) if (suitable(m, { level: L, above: nerve().above }) && !(skip.get(m.id) > T())) take(m.x, m.z, m.level, m.name);
    if (best && bd < 60 || !G.zone) return best;
    const gone = new Set(G.respawns?.map(rs => rs.camp));
    for (const c of G.zone.camps) { if (c.champion || c.elite || c.herd || c.water || !c.members.length || gone.has(c)) continue; const lv = Math.max(...c.members.map(m => m.level)); if (lv <= L + 1 && lv >= L - PULL.below) take(c.x, c.z, lv, null); }
    return best;
  }
  function nextNode() {
    if (G.mode !== 'field' || !G.zone) return null; const h = G.hero, p = plan.prof, skill = G.char.prof.secondary?.[p] || 0, ok = n => n.prof === p && gatherSkill(n.tier) <= skill && G.nodeReady(n) && H(n.x - h.x, n.z - h.z) > 3.5;
    let best = null, bd = Infinity; for (const n of G.zone.nodes) if (ok(n)) { const d = H(n.x - h.x, n.z - h.z); if (d < bd) { bd = d; best = n; } }
    const wild = p === 'lumberjacking' && G.forest?.()?.nearest(h.x, h.z, Math.min(bd, 60), ok); if (wild) best = wild;
    return best && { key: 'node|' + best.id, kind: 'node', x: best.x, z: best.z, name: best.name, node: best };
  }
  function look() {
    const t = T(); goalAt = t; wants = new Set();
    if (cave()) { const d = G.dq?.target?.(); return goal = d ? { key: ['dq', d.questId, d.label].join('|'), kind: 'room', x: d.gx, z: d.gz, name: d.label, quest: d.quest } : null; }
    if (plan.id === 'follow') return goal = null;
    if (plan.id === 'gather') return goal = goal?.node && lead && G.nodeReady(goal.node) ? goal : null;
    if (plan.id === 'grind') return goal = G.mode === 'town' ? wayOut(env.ctx()) : prowl();
    const l = questGoals(env.ctx(), { find: plan.id === 'find' });
    for (const c of l) if (c.spot === 'mon' && !c.via && c.id) wants.add(c.id);
    const c = l.find(c => !(skip.get(spotOf(c).key) > t)); return goal = c ? spotOf(c) : null;
  }

  // ---------------------------------------------------------------- showing the way
  const strong = m => !!(m.rare || m.champion || m.elite || m.boss || m.dungeonBoss || m.worldBoss || m.grubb || m.repo);
  const eyes = far => { const h = G.hero, l = []; if (LEAD.avoid) for (const m of G.world.ents) { if (!m.isMonster || Math.abs(m.x - h.x) > far || Math.abs(m.z - h.z) > far || !minds(m) || m.evading || m.team === h.team) continue; l.push([m, (m.boss || m.dungeonBoss ? LEAD.boss : noticeR(m) + LEAD.shy) ** 2]); } return l; };
  const danger = (x, z, l = eyes(60)) => l.some(([m, r2]) => (m.x - x) ** 2 + (m.z - z) ** 2 < r2 && !G.world.cliff?.(m.x, m.z, x, z));
  /** Is it what they are leading you to? The rest of its camp too: those are met on purpose. */
  const meant = m => lead.goal.kind === 'kill' && (H(m.x - lead.goal.x, m.z - lead.goal.z) < 12 && (plan.id === 'grind' || wants.has(m.monId)) || lead.clear?.has(m.id));
  /** Looks along the next stretch of the way for whoever would notice you, and if there is somebody for a way round them. The
   *  search goes on a slice at a time (dig), and until it is over they stop short. far: however long (1: too strong for you, 2: you said no). */
  function survey(far = 0) {
    const t = T(), w = G.world; if (!LEAD.avoid || G.mode !== 'field' || lead.search || t < lead.seeAt && !far) return; lead.seeAt = t + LEAD.look;
    const [cx, cz] = lead.way.at(lead.s + LEAD.scan / 2), L = level(), list = settle(dangers(w, G.hero.team, { x: cx, z: cz }, LEAD.scan + 30, nerve(), { skip: meant, big: m => strong(m) || m.level > L + nerve().above }), lead.way.at(lead.s), LEAD.shy);
    const hit = ahead(w, list, lead.way, lead.s, lead.s + LEAD.scan); lead.hold = hit ? hit.s0 : Infinity; if (!hit) { lead.block = null; return; }
    if (lead.block && t < lead.tryAt && !far) { lead.block.s = hit.s0; return; } lead.tryAt = t + LEAD.retry;
    const s1 = hit.s1 ?? ahead(w, list, lead.way, hit.s0, hit.s0 + LEAD.scan * 2)?.s1, a = Math.max(lead.s, hit.s0 - LEAD.early), [k, plus] = far ? LEAD.far : nerve().detour;
    lead.search = { far, hit, a, s1, way: lead.way, steps: s1 == null ? null : searching(w, list, lead.way.at(a), lead.way.at(s1), (s1 - a) * k + plus, LEAD.nodes[far ? 1 : 0], LEAD.slice * (far ? 2 : 1)) };
  }
  function dig() {
    const q = lead.search, r = q.steps ? q.steps.next() : { done: true, value: null }; if (!r.done) return; lead.search = null; if (lead.way !== q.way) return;
    const m = team.find(m => m.id === lead.who), p = r.value, was = lead.block;
    if (p) {
      lead.way = track([...lead.way.cut(Math.min(lead.s, q.a), q.a), ...p, ...lead.way.cut(q.s1, lead.way.len)]); lead.s = lead.most = 0; lead.bent = (lead.bent || 0) + 1; lead.block = null; lead.hold = Infinity;
      if (q.far === 2) speak(m, 'round'); aim(); return;
    }
    if (q.far) { speak(m, q.far === 2 ? 'no' : 'toobig', { name: q.hit.who[0].name }, q.far === 2 ? 0 : 30); skip.set(lead.goal.spot || lead.goal.key, T() + 120); goal = null; end('elsewhere'); return; }
    // the whole pack, not only the ones that see the way
    const pack = G.world.ents.filter(m => minds(m) && m.team !== G.hero.team && q.hit.who.some(o => o === m || o.camp != null && o.camp === m.camp && D(o, m) < 16));
    lead.block = { s: q.hit.s0, pack, name: q.hit.who[0].name, big: pack.some(m => strong(m) || m.level > level() + nerve().above) || pack.length > nerve().pack * (team.length + 1), asked: false, at: T() };
    if (was?.asked && was.pack.some(m => pack.includes(m))) Object.assign(lead.block, { asked: true, at: was.at, by: was.by, d0: was.d0 });
  }
  const clear = (x, z) => { const f = G.world.canStand; return !f || (f.clearLine ? f.clearLine(G.hero.x, G.hero.z, x, z) : true); };
  /** How far along the way it may stand: short of the goal, of anything that would notice it, and in your sight. */
  function reachable(want) {
    const w = lead.way, stop = { person: 1.6, road: 3, node: 2, place: 2, room: 3, kill: 6 }[lead.goal.kind], far = Math.max(lead.s, Math.min(want, w.len - stop, Math.min(lead.hold, lead.block?.s ?? Infinity) - 1)); let s = lead.s;
    const l = eyes(want - lead.s + 40);
    for (let k = lead.s + 1; ; k += 1) { const at = Math.min(k, far), [x, z] = w.at(at); if (danger(x, z, l) || (lead.phase !== 'lead' && at > lead.s + 4 && !(clear(x, z) && env.sees(x, z)))) break; s = at; if (at >= far) break; }
    return s;
  }
  function way(g) { const h = G.hero, p = route(g.x, g.z); if (p && !p.length) return null; const pts = [[h.x, h.z], ...(p || []).map(q => [q[0], q[1]])], e = pts.at(-1); if (pts.length < 2 || H(e[0] - g.x, e[1] - g.z) > 0.5 && !p) pts.push([g.x, g.z]); return track(pts); }
  /** The one who goes: whoever would start the fight, so that they are in front; among equals not the same one again. */
  function guideOf() { const o = { tank: 0, damage: 1, healer: 2 }; return [...team].sort((a, b) => o[roleOf(a.cls)] - o[roleOf(b.cls)] || (a.id === last) - (b.id === last))[0]; }
  function start(g, go = false) {
    const m = lead && team.find(m => m.id === lead.who) || guideOf(), w = m && way(g); if (!w) { skip.set(g.spot || g.key, T() + 120); goal = null; return false; }
    const h = G.hero; lead = { who: m.id, goal: g, way: w, s: 0, phase: go ? 'lead' : 'out', followed: go, at: T(), x: h.x, z: h.z, lookAt: T(), told: go, near: D(h, m.e), spot: null, seeAt: 0, tryAt: 0, hold: Infinity }; last = m.id; survey(); aim(); return true;
  }
  const aim = () => {
    const far = lead.phase === 'lead' ? (cave() ? LEAD.cave : LEAD.ahead) : cave() ? LEAD.ahead : LEAD.out; let want = lead.s + far;
    // round a corner that much of the way can be a step beside you, and then each of you waits for the other
    for (let k = 0; k < far * 4; k++) { const [x, z] = lead.way.at(want); if (H(x - G.hero.x, z - G.hero.z) > far * 0.8 || want > lead.way.len) break; want++; }
    const s = reachable(want); lead.spot = s - lead.s > (lead.phase === 'lead' ? 1.5 : 0.8) ? lead.way.at(s) : null; lead.at_ = s;
  };
  function end(why) {
    if (!lead) return; S.over = why; const chosen = plan.chosen, m = team.find(m => m.id === lead.who), came = lead.followed; lead = null; still = T();
    if (why === 'ignored') { const l = chosen ? LEAD.chosen : LEAD.again; restAt = T() + l[Math.min(missed++, l.length - 1)]; if (missed === 1 && !came) speak(m, 'back'); }
    else if (why) { restAt = T() + (LEAD.rest[why] ?? 0); if (why === 'done') missed = 0; }
  }
  function tell(m) {
    const g = lead.goal, code = g.kind === 'kill' ? (plan.id === 'grind' ? 'hunt' : 'kill') : g.kind === 'person' ? { turnin: 'turnin', offer: 'offer' }[g.deed] || 'person' : g.kind;
    speak(m, code, { name: g.name, quest: g.quest, to: g.to, healer: roleOf(m.cls) === 'healer' && !team.some(o => roleOf(o.cls) !== 'healer') });
  }
  function guiding() {
    const t = T(), h = G.hero, m = team.find(m => m.id === lead.who); if (!m) { end('lost'); return; }
    if (foes.length || prey || asleep.length) { if (foes.length) lead.fought = t; lead.at = t; lead.x = h.x; lead.z = h.z; lead.spot = null; if (lead.clear && !foes.length) lead.asked = t; return; }      // first things first
    if (lead.fought) {      // over: what lies about is picked up, everybody gets well, and on from here
      const b = LEAD.well, [mine, mate] = nerve().well, sore = h.hp < h.maxHp * mine || tired(h) || team.some(o => o.e.hp < o.e.maxHp * mate || roleOf(o.cls) === 'healer' && tired(o.e)), loot = (G.ground || []).some(g => H(g.x - h.x, g.z - h.z) < 12);
      if (t - lead.fought < (loot ? LEAD.loot : 1) || sore && t - lead.fought < b.secs) { if (sore) speak(m, 'rest', {}, 60); lead.at = t; lead.x = h.x; lead.z = h.z; return; }
      const clear = lead.clear; if (!goal) look(); if (!goal || !start(goal, lead.followed)) { end('lost'); return; } if (clear && [...clear].some(id => G.world.byId(id)?.alive)) lead.clear = clear; return;
    }
    if (lead.clear && ![...lead.clear].some(id => G.world.byId(id)?.alive)) lead.clear = null;
    // the quest moved on, or the next enemy is another one
    if (!goal) { end('lost'); return; }
    if (goal.key !== lead.goal.key || (goal.kind === 'kill' && H(goal.x - lead.goal.x, goal.z - lead.goal.z) > 4)) {
      if (lead.phase !== 'lead' && goal.key === lead.goal.key) lead.goal = goal; else { const other = goal.key !== lead.goal.key, g = goal, went = lead.followed; if (!went) { end('lost'); return; } if (!start(g, true)) { end('lost'); return; } if (other) tell(m); }
    }
    survey(); if (lead.search) { aim(); return; } if (blocked(m)) return;      // (a moment, while they look for a way round)
    const p = lead.way.find(h.x, h.z, lead.s), moved = H(h.x - lead.x, h.z - lead.z); if (p.off < LEAD.off) lead.s = p.s;
    if (lead.phase !== 'lead') {
      const near = D(h, m.e), with_ = lead.s > moved * 0.5 || lead.phase === 'wait' && near < lead.near - moved * 0.5;
      if (moved > LEAD.come && with_) { Object.assign(lead, { phase: 'lead', followed: true, at: t, x: h.x, z: h.z }); if (!lead.told) { lead.told = true; tell(m); } missed = 0; }
      else if (moved > LEAD.elsewhere) { end('elsewhere'); return; }
      else if (lead.phase === 'out' && (!lead.spot || H(m.e.x - lead.spot[0], m.e.z - lead.spot[1]) < 1.2 || t - lead.at > 6)) { lead.phase = 'wait'; lead.at = t; lead.near = D(h, m.e); lead.told = true; tell(m); }
      else if (lead.phase === 'wait' && t - lead.at > LEAD.wait) { end('ignored'); return; }
      if (lead.phase !== 'wait' || lead.spot && danger(...lead.spot)) aim();      // (where they wait is safe, and stays so)
      return;
    }
    if (moved > 0.8) { lead.at = t; lead.x = h.x; lead.z = h.z; }
    const left = lead.way.len - lead.s, straight = H(goal.x - h.x, goal.z - h.z); lead.best = Math.min(lead.best ?? Infinity, straight);
    if (straight < NEAR[goal.kind]) { if (goal.kind === 'person' || goal.kind === 'node' || goal.kind === 'road') speak(m, 'here_' + goal.kind, { name: goal.name, to: goal.to }); end('done'); return; }
    if (goal.kind === 'kill' && goal.respawn && straight < 16) { speak(m, 'respawn', { name: goal.name }, 60); end('done'); return; }
    if (p.off >= LEAD.off && t - lead.lookAt > 2) {      // you took another way: is it still the same direction?
      const w = way(goal); lead.lookAt = t; if (!w || w.len > left + LEAD.off * 2) { end('elsewhere'); return; } lead.way = w; lead.s = 0;
    } else if (goal.kind !== 'kill' ? turned(p) : straight > lead.best + 14 && p.off >= LEAD.off) { end('elsewhere'); return; }
    if (t - lead.at > LEAD.wait) { end('ignored'); return; }
    aim();
  }
  /** Somebody is across the way, and going round is no use: they stop short of it and say so. True: that is all for now. */
  const off = b => { const [x, z] = lead.way.at(b.s); return H(G.hero.x - x, G.hero.z - z); };
  function blocked(m) {
    const b = lead.block, t = T(), h = G.hero; if (!b || lead.clear) return false; const near = D(m.e, h) < LEAD.ahead + 4;
    if (lead.at_ < b.s - 2 || !near) { b.by = 0; return false; }      // not there yet
    if (b.big) { survey(1); return true; }      // a way round, or not at all
    if (nerve().auto) { if (low()) { speak(m, 'rest', {}, 60); lead.at = t; aim(); return true; } speak(m, 'clearing', {}, 30); return yes(); }      // bold enough not to ask
    if (!b.asked) { b.asked = true; b.at = t; b.d0 = off(b); lead.told = true; speak(m, b.pack.length > 1 ? 'inway' : 'inway1', { name: b.name }); }
    if (b.pack.includes(G.fightTarget?.())) { yes(); return true; }
    if (D(m.e, h) < LEAD.join && off(b) < b.d0 - LEAD.step) { b.by ||= t; if (t - b.by > LEAD.sure) { yes(); return true; } } else b.by = 0;
    if (t - b.at > LEAD.answer) { end('ignored'); return true; }
    const s = lead.way.find(h.x, h.z, lead.s); if (s.off < LEAD.off) lead.s = Math.min(s.s, Math.max(lead.s, b.s));
    if (H(h.x - lead.way.at(b.s)[0], h.z - lead.way.at(b.s)[1]) > (lead.far ??= H(h.x - lead.way.at(b.s)[0], h.z - lead.way.at(b.s)[1]) + 12)) { end('elsewhere'); return true; }
    aim(); return true;
  }
  function yes() { const b = lead?.block; if (!b) return false; lead.clear = new Set(b.pack.map(m => m.id)); lead.block = null; lead.followed = true; lead.phase = 'lead'; lead.at = acted = T(); breath = 0; return true; }
  /** "Shall we clear it?" yes, or no: then another way, however long, or none. */
  S.clear = on => {
    const b = lead?.block, m = b && team.find(m => m.id === lead.who); if (!b?.asked) return false; if (on) { speak(m, 'clearing'); return yes(); }
    lead.search = null; lead.block = null; survey(2); return true;
  };
  // back along the way they came: that is not coming along either
  function turned(p) { lead.most = Math.max(lead.most ?? 0, lead.s); return p.off < LEAD.off && lead.s < lead.most - 8; }

  // ---------------------------------------------------------------- starting the fight
  const tired = e => e.res?.type === 'mana' && e.res.cur < e.res.max * nerve().well[2];
  const mana = e => e.res?.type === 'mana' && e.res.cur < e.res.max * nerve().low[2];
  /** Somebody has to catch their breath first. */
  const low = () => { const h = G.hero; return h.hp < h.maxHp * nerve().low[0] || mana(h) || team.some(m => m.e.hp < m.e.maxHp * nerve().low[1] || roleOf(m.cls) === 'healer' && mana(m.e)); };
  function hunting() {
    const t = T(), h = G.hero, w = G.world; if (G.mode === 'town') return;
    const clearing = lead?.clear, wanted = m => clearing ? clearing.has(m.id) : (plan.id === 'quest' || plan.id === 'find') && (cave() || wants.has(m.monId)) || plan.id === 'grind';
    if (foes.length) { if (foes.some(wanted)) hotAt = t; breath = t + nerve().breath; if (prey && !foes.includes(prey.m) && prey.hit) prey = null; }
    if (prey) {
      const m = prey.m; if (m.autoTarget != null) prey.hit = true;
      if (!m.alive || m.evading || w.byId(m.id) !== m || held(m) || G.orders?.spared?.(m) || D(m, h) > PULL.clear || foes.length && !prey.hit || h.ghost) prey = null;
      else if (!prey.hit && t > prey.at + PULL.give) { skip.set(m.id, t + PULL.skip); prey = null; }
      if (prey) return;
    }
    const guard = plan.id === 'gather' && !clearing, ready = !!clearing || (plan.id === 'grind' ? plan.chosen : guard || (lead?.followed && lead.phase === 'lead') || (env.on() || plan.chosen) && plan.id !== 'follow' && t - hotAt < nerve().hot);
    if (!ready || foes.length || asleep.length || t < breath || h.stealthed || t - acted > PULL.away && !guard) return;
    const L = level(), us = ours(), reach = clearing ? PULL.clear : (cave() ? PULL.cave : PULL.reach) * nerve().reach, bosses = w.ents.filter(m => m.alive && (m.boss || m.dungeonBoss)), left = w.ents.filter(m => m.kind === 'monster' && m.alive && G.orders?.spared?.(m));
    const fair = m => suitable(m, { level: cave() ? L + 1 : L, named: !guard && !cave() && wants.has(m.monId), any: guard || cave() || !!clearing, ours: us, above: nerve().above });
    let best = null, bd = Infinity;
    for (const m of w.ents) {
      if (m.kind !== 'monster' || !m.alive || m.team === h.team || Math.abs(m.x - h.x) > reach || Math.abs(m.z - h.z) > reach || !fair(m) || skip.get(m.id) > t || held(m)) continue;
      const d = D(m, h); if (d > (guard ? noticeR(m) + PULL.guard : reach) || !guard && !wanted(m)) continue;
      if (!clearing && h.moving && h.move && (m.x - h.x) * h.move.x + (m.z - h.z) * h.move.y < 0) continue;      // you are walking away from it
      if (!C.canSee(h, m) || !clearing && (!clear(m.x, m.z) || w.cliff?.(h.x, h.z, m.x, m.z)) || bosses.some(b => D(b, m) < LEAD.boss)) continue;
      if (left.some(o => o.camp != null && o.camp === m.camp || D(o, m) < 6)) continue;      // it would bring one that is to be left alone
      const pack = w.ents.filter(o => o.kind === 'monster' && o.alive && o !== m && D(o, m) < 14 && (o.camp != null && o.camp === m.camp)); if (pack.some(o => o.level > L + nerve().above || !(wants.has(o.monId) && !clearing) && strong(o))) continue;
      if (w.ents.some(a => a.kind === 'agent' && a.alive && a.autoTarget === m.id)) continue;
      const k = d + Math.max(0, pack.length + 1 - 2 * (team.length + 1)) * 6; if (k < bd) { bd = k; best = m; }
    }
    if (!best) return;
    const s = starter(G.char.cls, team.filter(m => D(m.e, h) < PULL.close || lead?.who === m.id));
    if (!s.who) { speak(team[0], 'healer', { name: best.name }, 45); return; }
    if (low()) { speak(voice(), 'rest', {}, 60); return; }
    prey = { m: best, by: s.who.id, at: t + s.wait, hit: false }; const tank = roleOf(s.who.cls) === 'tank';
    if (s.wait) speak(s.who, 'yours', { name: best.name }, 60);
    else if (tank && r() < PULL.cry && speak(s.who, 'cry', { name: best.name }, PULL.cryGap)) { /* once in a blue moon */ }
    else if (roleOf(G.char.cls) === 'healer') speak(s.who, 'healme', { name: best.name }, 90); else if (r() < PULL.line) speak(s.who, tank ? 'charge' : 'pull', { name: best.name }, 45);
  }
  S.prey = e => {
    if (!prey && !(lead && foes.length) && plan.id !== 'gather' || G.mode === 'town') return null;
    if (lead && foes.length) {      // attacked on the way: a tank takes it off the others, and whoever it is on hits it
      const at = l => l.sort((a, b) => D(a, e) - D(b, e))[0], tank = roleOf(e.classId) === 'tank', on = at(foes.filter(m => D(m, G.hero) < LEAD.help && (tank ? roleOf(G.world.byId(m.autoTarget)?.classId) !== 'tank' : m.autoTarget === e.id)));
      if (on) return on; if (!foes.some(m => D(m, G.hero) < 16)) return at(foes.filter(m => D(m, G.hero) < LEAD.help)) || null;
    }
    if (plan.id === 'gather' && foes.length) { const on = foes.find(m => m.autoTarget === G.hero.id && D(m, G.hero) < PULL.reach); if (on) return on; }      // off you first
    if (!prey || !prey.m.alive || prey.m.evading) return null;
    return prey.hit || (e.partyId === prey.by && T() >= prey.at) ? prey.m : null;
  };
  /** Along the way, not across its bends: those are there for a reason. How far along they are is kept, for a way can double back. */
  const step = b => { if (lead.on !== lead.way) { lead.on = lead.way; lead.g = Math.max(0, lead.s - 6); } const p = lead.way.find(b.x, b.z, lead.g, 0); if (p.off < 4) lead.g = p.s; return p.off > 4 || lead.at_ - p.s < 3 ? lead.spot : lead.way.at(Math.min(lead.at_, p.s + 3)); };
  S.guide = (e, o) => {
    if (o && !G.control && (lead || plan.chosen || asleep.length)) {      // js/control.js sees to all of this once it is there. A hold that a blow breaks is for a mark (js/orders.js): cast in passing it would stop their own fight
      const free = m => !held(m) || m === G.fightTarget?.() || G.orders?.of(m)?.kind === 'attack', skip = o.skip;
      o = { ...o, target: !o.target || free(o.target) ? o.target : foes.find(m => D(m, G.hero) < PULL.reach) || null, skip: (ab, t) => !!skip?.(ab, t) || ab.target !== 'ally' && !!C.CC_RULES.breaksOnDamage[ab.cc?.kind] || !!ab.radius && ab.damage != null && asleep.some(m => !free(m) && D(m, ab.target === 'self' ? e : t || e) < ab.radius + 1) };
    }
    if (!o || !lead || lead.who !== e.partyId || o.leader !== G.hero) return o;
    if (foes.length && D(e, G.hero) > LEAD.back && foes.some(m => m.autoTarget === e.id)) return { ...o, target: null, follow: LEAD.back - 5, hurry: 1.3 };      // back to you with it, and then at it
    if (!lead.spot || o.target) return o;
    const [x, z] = step(e), d = H(lead.spot[0] - e.x, lead.spot[1] - e.z); if (d < 0.8 && !G.hero.moving) e.face = Math.atan2(G.hero.x - e.x, G.hero.z - e.z);
    return { ...o, leader: { x, z }, follow: 0.4, hurry: d > 2 ? 1.3 : 1 };
  };
  S.walk = (b, dt, move) => {
    if (!lead?.spot || lead.who !== b.key) return false;
    const [x, z] = step(b), d = H(lead.spot[0] - b.x, lead.spot[1] - b.z);
    if (d > 0.4) { b.face = Math.atan2(x - b.x, z - b.z); steer(G.world, b, x, z, Math.min(H(x - b.x, z - b.z), (d > 2 ? 7.8 : 6) * dt), move, 0.3); } else if (!G.hero.moving) b.face = Math.atan2(G.hero.x - b.x, G.hero.z - b.z);
    return true;
  };
  S.posted = e => { const on = !!lead?.spot && lead.who === (e.partyId ?? e.key) && D(e, G.hero) < 30; if (on) e.trail = null; return on; };

  // ---------------------------------------------------------------- once a step
  S.tick = () => {
    const h = G.hero, t = T(); if (!h || G.party.length < 2) { if (plan.chosen || lead || asking) { plan = DEFAULT(); fresh(); asking = null; } team = []; foes = []; return; }
    if (G.world !== world) { world = G.world; lead = prey = goal = null; goalAt = -1e9; still = t; restAt = Math.min(restAt, t + 5); skip.clear(); hotAt = -1e9; was = null; }
    // what you do yourself: walking, a skill, picking a target
    const sig = [Math.round(h.x * 10), Math.round(h.z * 10), h.casting ? 1 : 0, h.gcdUntil || 0, G.target?.id].join(); if (sig !== was) { was = sig; acted = still = t; }
    if (lead?.search) dig();
    if (t < thinkAt && t > thinkAt - 1) return; thinkAt = t + 0.25; think();
  };
  function think() {
    const t = T(), h = G.hero; team = members(); foes = []; asleep = [];
    if (asking && t > asking.until) { if (asking.by !== 'you') { asks++; askAt = t + LEAD.ask * asks; } asking = null; }
    if (!S.mine()) { if (plan.chosen) plan = DEFAULT(); lead = prey = asking = null; return; }
    if (!team.length || !h.alive || h.ghost || G.char.ghost || G.pvp?.active) { end(null); prey = null; still = t; return; }
    if (G.mode !== 'town') { const us = ours(); const on = G.world.ents.filter(m => m.kind === 'monster' && m.alive && !m.evading && m.team !== h.team && D(m, h) < 45); foes = on.filter(m => m.autoTarget != null && us.has(m.autoTarget) && !held(m)); asleep = on.filter(m => D(m, h) < 20 && held(m) && (us.has(m.autoTarget) || Object.values(m.cc || {}).some(c => us.has(c.src)))); }
    if (plan.id === 'grind' && plan.to && G.char.level >= plan.to) { speak(voice(), 'done_grind', { level: G.char.level }); wrap(); }
    else if (plan.id === 'gather') { if (h.chopping || G.channel) worked = t; if (t - worked > PULL.idle && t - acted < LEAD.away) { speak(voice(), 'done_gather'); wrap(); } }
    if (plan.id === 'find' && Object.keys(G.char.quests?.active || {}).length > had) { set({ id: 'quest', chosen: true }); speak(voice(), 'ok_quest'); }
    if (ordered()) { if (lead) end('order'); prey = null; still = t; return; }
    const busy = env.busy() || idleWork(); if (busy) still = t;
    if (lead && !foes.length) {      // a look into the bag on the way: they stand still for it. Before you came along, or for long, it is the end of it
      if (!busy) lead.idle = 0; else { lead.idle ||= t; if (!lead.followed || t - lead.idle > LEAD.window) end('lost'); else { lead.spot = null; lead.at = t; lead.x = h.x; lead.z = h.z; } }
    }
    const wait = plan.chosen ? LEAD.keen : LEAD.idle, bored = !foes.length && !asleep.length && !G.inCombat?.() && !busy && t - still > wait && t - acted < LEAD.away, may = env.on() || plan.chosen;
    if ((lead || bored && may || foes.length || t - hotAt < nerve().hot || plan.id === 'grind') && t - goalAt > (lead || bored ? 1 : 2)) look();
    if (!busy || foes.length) hunting();
    if (lead) { if (!busy || foes.length) guiding(); }
    else if (bored && may && !prey && t >= restAt && goalAt === t) {
      if (goal) { if (plan.id !== 'grind' || H(goal.x - h.x, goal.z - h.z) > PULL.reach || G.mode === 'town') start(goal); }      // (nearer than that hunting() has it, or somebody has to rest or start)
      else if (plan.id === 'find' || plan.id === 'grind') { speak(voice(), plan.id === 'find' ? 'noquest' : 'noprey'); wrap(); }
    }
    if (rested.ask && t > rested.ask || bored && may && plan.id === 'quest' && !goal && !lead && !cave() && goalAt >= t - 2 && t >= askAt && t >= restAt) { if (!foes.length && !busy && !asking) { rested.ask = 0; const v = voice(); if (plan.id === 'quest') { asking = { who: v.id, by: 'them', at: t, until: t + LEAD.card }; askAt = t + LEAD.ask; speak(v, 'what'); } } }
  }
  function wrap() { plan = DEFAULT(); fresh(); asking = null; askAt = T() + LEAD.ask; rested.ask = T() + 5; }      // done: and then what is next

  // ---------------------------------------------------------------- an order, a line in the chat and a tree felled come past here
  if (G.orders) { const give = G.orders.give; G.orders.give = (id, on) => { if (id === 'plan') return { ok: S.open() }; const res = give(id, on); if (res.ok) { end('order'); prey = null; } return res; }; }
  if (G.agents?.hear) { const hear = G.agents.hear; G.agents.hear = (chan, text) => S.hear(chan, text) || hear(chan, text); }
  if (G.gather) { const gather = G.gather; G.gather = (...a) => { const res = gather(...a); if (res?.ok) worked = T(); return res; }; }
  G.plan = S;
  return S;
}
