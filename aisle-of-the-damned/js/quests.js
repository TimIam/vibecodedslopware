// Quest tracking for the client: world.js leveling/economy quests (accept, track, turn in) and the story.js
// questlines (race intro, Acts 1-5, Grubb's Other Rock, then the level-25 legendary chains). Quests pay gold and
// goods; their XP is the small sweetener world.js sets (kills are how you level). Pure: state is plain JSON on
// the character.
import * as W from './world.js';
import { QUESTLINES, ALL_QUESTLINES, STORY_ITEMS } from './story.js';
import { MATERIALS, PROFESSIONS, gatherSkill } from './items.js';
import { SIEGE_QUESTS, SIEGE_NPCS, DEPTHS_PLACES } from './siege/story.js';
import { SIEGE_POIS } from './siege/zones.js';
import { KEEPS } from './siege/data.js';

export function newQuestState() { return { active: {}, done: {}, story: {}, storyItems: [] }; }
const today = now => Math.floor((now ?? Date.now()) / 86400000);
// The siege endgame's quests (js/siege/story.js) are on every board, in the log and under the arrow like any other, but not
// in W.QUESTS: that list is the way from 1 to 25. Its people are in the lookup W.NPC and not in W.NPCS, for the same reason.
export const ALL_QUESTS = [...W.QUESTS, ...SIEGE_QUESTS];
for (const n of SIEGE_NPCS) W.NPC[n.id] ||= n;
const QUEST = new Map(ALL_QUESTS.map(q => [q.id, q]));
export const quest = id => QUEST.get(id) || null;

// Objective as one shape: { type, target, n, from?, to? }
export function objectiveOf(q) {
  const o = q.objective;
  if (o.kill) return { type: 'kill', target: o.kill[0], n: o.kill[1] };
  if (o.bounty) return { type: 'kill', target: o.bounty, n: 1, bounty: true };
  if (o.collect) return { type: 'collect', target: o.collect[0], n: o.collect[1], from: o.collect[2] };
  if (o.deliver) return { type: 'deliver', target: o.deliver[0], n: o.deliver[1], to: o.deliver[2], from: o.deliver[3] };
  if (o.gather) return { type: 'gather', target: o.gather[0], n: o.gather[1] };
  if (o.visit) return { type: 'visit', target: o.visit, n: 1 };
  if (o.talk) return { type: 'talk', target: o.talk, n: 1, to: o.talk };
  if (o.shop_order) return { type: 'shop_order', target: o.shop_order[0], n: o.shop_order[1] };
  if (o.siege) return { type: 'siege', event: o.siege[0], target: o.siege[1], n: o.siege[2] };      // a keep's id, or 'any'
  return { type: 'unknown', target: null, n: 1 };
}
const POI = new Map([...Object.values(W.ZONE_POIS).flat(), ...Object.values(SIEGE_POIS).flat(), ...Object.entries(DEPTHS_PLACES).map(([id, name]) => ({ id, name }))].map(p => [p.id, p]));
export const poi = id => POI.get(id) || null;
// What a siege quest asks for, by its event.
const SIEGE_WORK = {
  taken: keep => `Take ${keep || 'a keep'}, or stand at its flag while your side holds it`,
  repaired: (keep, n) => `Repair the doors of ${keep || 'a keep your side holds'}${n > 1 ? ` ${n} times` : ''}, or see a warband off`,
  raidWon: (keep, n) => `See ${n > 1 ? `${n} warbands` : 'a warband'} off ${keep || 'any keep'}`,
};
export function describe(q) {
  const o = objectiveOf(q);
  const mon = id => W.monsterById(id)?.name || id, good = id => W.WORLD_GOODS[id]?.name || id, npc = id => W.NPC[id]?.name || id;
  switch (o.type) {
    case 'kill': return o.bounty ? `Kill ${mon(o.target)} (bounty)` : `Kill ${o.n} ${mon(o.target)}`;
    case 'collect': return `Bring ${o.n} ${good(o.target)} (from ${mon(o.from)})`;
    case 'deliver': return `Carry ${o.n} ${good(o.target)}${o.from ? ` (from ${mon(o.from)})` : ''} to ${npc(o.to)}`;
    case 'visit': return `Go to ${poi(o.target)?.name || o.target}`;
    case 'talk': return `Talk to ${npc(o.to)} in ${W.NPC[o.to]?.city === 'brindlemarket' ? 'Brindlemarket' : W.ZONE[W.NPC[o.to]?.zone]?.name || 'the next zone'}`;
    case 'gather': return `Gather ${o.n} ${W.ALL_NODES.find(n => n.id === o.target)?.name || o.target}`;
    case 'shop_order': return `Sell ${o.n} ${good(o.target)} in your own shop`;
    case 'siege': return SIEGE_WORK[o.event](KEEPS[o.target]?.name, o.n);
    default: return q.title;
  }
}

// ---- the skill a quest takes. prof is the character's professions ({ known, secondary }); without one nothing is asked.
const needOf = (item, profession, prof) => {
  if (!prof || !profession || W.WORLD_GOODS[item]) return null;            // monsters drop it (mushroom caps): anybody can bring it
  const skill = MATERIALS[item]?.tier ? gatherSkill(MATERIALS[item].tier) : 0, name = PROFESSIONS[profession]?.name || profession;
  if (prof.known.includes(profession) && (prof.secondary?.[profession] || 0) >= skill) return null;
  return { profession, skill, name, text: skill ? `${name} ${skill}` : name };
};
// What this character still lacks to do a quest from the board: { profession, skill, name, text } or null.
export function questNeeds(q, prof) { const o = objectiveOf(q); return o.type === 'gather' ? needOf(o.target, MATERIALS[o.target]?.source, prof) : null; }
// The same for a whole line (the legendary chains): the first gathering step it has no skill for.
export function lineNeeds(l, prof) { for (const s of l.steps) { const n = s.type === 'gather' && needOf(s.item, s.profession, prof); if (n) return n; } return null; }

// ---- what is on offer
// A zone's own line: the quests anybody can finish there alone. Not in it: work for a profession or a shop, deliveries that
// begin with goods from nowhere in particular, bosses of a dungeon, repeatables and the way on itself.
const solo = q => { const o = objectiveOf(q); return !['gather', 'shop_order', 'talk'].includes(o.type) && !(o.type === 'deliver' && !o.from) && !(o.type === 'kill' && W.DUNGEON[W.monsterById(o.target)?.zone]); };
export const ZONE_LINE = {};
for (const q of W.QUESTS) if (!q.repeatable && !q.crumb && solo(q)) (ZONE_LINE[q.zone] ||= []).push(q);
export const lineDone = (state, zone) => (ZONE_LINE[zone] || []).every(q => state.done[q.id]);
// Is there a next zone left for you to be sent to? Its people have something for you until you reach its top level.
// Quests pay about a level each (world.js QUEST_XP_MULT), so you can outgrow every zone a hub knows: then its roads all
// stay open, and the people at the end of them send you on in turn. Nobody is ever left without a way on before 25.
const ROADS = W.QUESTS.filter(q => q.crumb), below = (q, level) => level < W.ZONE[q.crumb].levels[1];
const usefulRoad = (q, level) => level < W.MAX_LEVEL && (below(q, level) || !ROADS.some(r => r.zone === q.zone && below(r, level)));
// The way on (crumb) opens when the hub has nothing left for you, or when you have outgrown it with quests still open.
const roadOpen = (state, q, level) => usefulRoad(q, level) && (level >= q.at || lineDone(state, q.zone));
/** Could this character take this quest from its giver now? */
export function available(state, q, level, now) {
  if (level < q.minLevel || state.active[q.id]) return false;
  if (q.ruleset && state.ruleset && q.ruleset !== state.ruleset) return false;      // warbands march on PvE servers only
  const d = state.done[q.id];
  if (d && !(q.daily ? d.day !== today(now) : q.repeatable)) return false;
  if (q.prereqs?.some(id => !state.done[id])) return false;
  return !q.crumb || roadOpen(state, q, level);
}
// Quests an NPC offers you now: the lowest first, then the way on, then what can be done over and over.
const place = q => (q.repeatable ? 200 : q.crumb ? 100 : 0) + q.level;
export const offered = (state, npcId, level, now) => ALL_QUESTS.filter(q => q.giver === npcId && available(state, q, level, now)).sort((a, b) => place(a) - place(b));
export function accept(state, qid, now, prof) {
  const q = quest(qid);
  if (!q || state.active[qid]) return { ok: false, reason: 'not available' };
  const needs = questNeeds(q, prof); if (needs) return { ok: false, reason: `That work needs ${needs.text}.` };
  state.active[qid] = { count: 0, at: now ?? Date.now() };
  if (state.abandoned) delete state.abandoned[qid];
  return { ok: true, quest: q };
}
export function abandon(state, qid) {
  if (!state.active[qid]) return;
  delete state.active[qid];
  (state.abandoned ||= {})[qid] = true;
}

// Events. Returns the ids of quests whose counter moved.
export function onKill(state, monsterId) {
  const moved = [];
  for (const [id, a] of Object.entries(state.active)) { const o = objectiveOf(quest(id)); if (o.type === 'kill' && o.target === monsterId && a.count < o.n) { a.count++; moved.push(id); } }
  return moved;
}
// Places to walk to (visit quests). pois: a field's { id, x, z, r, spot }. Seeing it from its edge is enough.
const VISIT = 20;
export const atPlace = (p, x, z) => Math.hypot(p.x - x, p.z - z) <= Math.max(VISIT, p.r || 0) || !!p.spot && Math.hypot(p.spot[0] - x, p.spot[1] - z) <= VISIT;
export function onVisit(state, pois, x, z) {
  const moved = [];
  for (const id in state.active) {
    const a = state.active[id]; if (a.count) continue;
    const o = objectiveOf(quest(id)); if (o.type !== 'visit') continue;
    const p = pois.find(p => p.id === o.target);
    if (p && atPlace(p, x, z)) { a.count = 1; moved.push(id); }
  }
  return moved;
}
// A keep changed hands or was looked after. ev: { type, keep }: 'taken' (you were there when it fell to your side), 'held' (you
// stand at the flag of a keep your side holds already: as good as taking it, or nobody could go on while the server is winning),
// 'repaired' (one repair of yours), 'raidWon' (a warband you fought is gone; that does for the repairs as well, since a keep
// with nothing broken has nothing to repair).
export function onSiege(state, ev) {
  const moved = [], type = ev?.type === 'held' ? 'taken' : ev?.type;
  for (const [id, a] of Object.entries(state.active)) {
    const o = objectiveOf(quest(id));
    if (o.type !== 'siege' || a.count >= o.n || (o.target !== 'any' && o.target !== ev.keep)) continue;
    if (o.event === type) a.count++; else if (o.event === 'repaired' && type === 'raidWon') a.count = o.n; else continue;
    moved.push(id);
  }
  return moved;
}
export function onSale(state, goodId, qty = 1) {
  const moved = [];
  for (const [id, a] of Object.entries(state.active)) { const o = objectiveOf(quest(id)); if (o.type === 'shop_order' && o.target === goodId && a.count < o.n) { a.count = Math.min(o.n, a.count + qty); moved.push(id); } }
  return moved;
}

// Is this good what an unfinished quest sent you to that monster for?
export function wants(state, monsterId, good, counts = {}) {
  for (const id in state.active) { const o = objectiveOf(quest(id)); if (o.from === monsterId && o.target === good && (counts[good] || 0) < o.n) return true; }
  return false;
}

// Progress against the bag (collect / deliver / gather count what you carry). counts: { id: qty }.
export function progress(state, qid, counts = {}) {
  const q = quest(qid), a = state.active[qid];
  if (!q || !a) return { have: 0, n: 0, done: false };
  const o = objectiveOf(q);
  const have = ['collect', 'deliver', 'gather'].includes(o.type) ? Math.min(o.n, counts[o.target] || 0) : o.type === 'talk' ? 1 : a.count;
  return { have, n: o.n, done: have >= o.n };
}
// Can it be handed in to this NPC? (deliveries and messages go to their recipient, everything else back to the giver)
export function turnInNpc(q) { const o = objectiveOf(q); return o.to || q.giver; }
export function canTurnIn(state, qid, npcId, counts) { const q = quest(qid); return !!q && turnInNpc(q) === npcId && progress(state, qid, counts).done; }
// Hand it in: returns the rewards and the items to take from the bag; the caller pays and removes.
export function turnIn(state, qid, npcId, counts, now) {
  const q = quest(qid);
  if (!canTurnIn(state, qid, npcId, counts)) return { ok: false, reason: 'not finished' };
  const o = objectiveOf(q);
  delete state.active[qid];
  const d = state.done[qid] || { n: 0 };
  state.done[qid] = { n: d.n + 1, day: today(now) };
  return { ok: true, quest: q, gold: q.rewards.gold, goods: q.rewards.goods, consume: ['collect', 'deliver', 'gather'].includes(o.type) ? [{ id: o.target, qty: o.n }] : [] };
}
// Everything an NPC has for you: new quests, ones that wait for a skill you lack (locked), ones in progress, ones to hand in here.
export function npcBoard(state, npcId, level, counts, now, prof) {
  const turnIns = Object.keys(state.active).filter(id => turnInNpc(quest(id)) === npcId);
  const all = offered(state, npcId, level, now).map(q => ({ quest: q, needs: questNeeds(q, prof) }));
  return { offers: all.filter(o => !o.needs).map(o => o.quest), locked: all.filter(o => o.needs), active: turnIns.map(id => ({ quest: quest(id), ...progress(state, id, counts), ready: canTurnIn(state, id, npcId, counts) })) };
}

// ------------------------------------------------------------------ story questlines

const line = id => ALL_QUESTLINES.find(q => q.id === id);
export const storyLine = line;
const worldMonster = id => (id || '').replace(/^mon_/, '');
// The lines that start by themselves once their prerequisites are done: race intros, the main story (Acts 1-5)
// and Grubb's own line (Other Rock), which Act 5 needs.
export const STORY_KINDS = ['race_intro', 'main', 'grubb'];
// The lines a character is offered and accepts: the legendary chains (one for its class, three for everyone),
// from the NPC of their first step, at level 25 with the Spare Key.
export const OFFERED_KINDS = ['legendary'];
// Step types the client can complete with the systems it has (see storyEvent).
export const WIRED_STEPS = ['talk', 'kill', 'dungeon', 'deliver', 'world_boss', 'sell_in_shop', 'buy_from_player', 'gather', 'pvp_kills', 'craft_order'];
// A "week of profit" shop step (profitWeek) is this much gold taken in over what the till paid out in wages.
export const PROFIT_WEEK_GOLD = 1000;
// A PvP step on a PvE server is its pveAlt.
// A step that needs what an earlier gathering step brought in (noSkill) is its other self for a character without that skill.
export const effectiveStep = (step, ruleset, prof) => (step?.type === 'pvp_kills' && ruleset !== 'pvp' && step.pveAlt ? { ...step.pveAlt, id: step.id, text: step.pveAlt.text || step.text }
  : step?.noSkill && prof && !prof.known.includes(step.noSkill.profession) ? { ...step, ...step.noSkill } : step);
// The story starts by itself and must never stop for a skill nobody has to learn: a gathering step the character has no
// skill for is passed over. Returns the ids of the lines that moved. (A legendary chain is not taken without its skill instead: lineNeeds.)
export function storyPass(state, prof) {
  const out = [];
  if (prof) for (const [id, s] of Object.entries(state.story)) {
    const l = line(id); if (s.done || !l || !STORY_KINDS.includes(l.kind)) continue;
    const from = s.step;
    while (s.step < l.steps.length - 1 && l.steps[s.step].type === 'gather' && needOf(l.steps[s.step].item, l.steps[s.step].profession, prof)) { s.step++; s.count = 0; }
    if (s.step !== from) out.push(id);
  }
  return out;
}
export const lineLevel = l => (Array.isArray(l.level) ? l.level[0] : l.level || 1);
const prereqsDone = (state, l) => (l.prereqs || []).every(p => state.story[p]?.done) && (!l.prereqsAny || l.prereqsAny.some(p => state.story[p]?.done));
// Start the lines a character can start: its race intro at once; the rest when their prereqs are done and
// (when a level is given) the character has reached the line's level, the same rule the server's accept_quest has.
export function storyRefresh(state, race, ruleset, level) {
  const out = [];
  if (ruleset) state.ruleset = ruleset;
  for (const l of ALL_QUESTLINES) {
    if (state.story[l.id]) continue;
    if (l.kind === 'race_intro' && l.race !== race) continue;
    if (!STORY_KINDS.includes(l.kind)) continue;
    if (level != null && level < lineLevel(l)) continue;
    if (prereqsDone(state, l)) { state.story[l.id] = { step: 0, count: 0, done: false }; out.push(l.id); }
  }
  return out;
}
// Lines whose earlier chapters are done but which wait for the character's level: [{ line, level }].
export function storyWaiting(state, race, level) {
  return ALL_QUESTLINES.filter(l => STORY_KINDS.includes(l.kind) && !state.story[l.id] && (l.kind !== 'race_intro' || l.race === race) && prereqsDone(state, l) && level < lineLevel(l))
    .map(l => ({ line: l, level: lineLevel(l) }));
}
// The legendary chains this character can take now (not started, right class, level and prerequisites).
export function storyOffers(state, { cls, level } = {}) {
  return ALL_QUESTLINES.filter(l => OFFERED_KINDS.includes(l.kind) && !state.story[l.id] && (!l.class || l.class === cls) && (level == null || level >= lineLevel(l)) && prereqsDone(state, l)); 
}
export const offerNpc = l => l?.steps?.[0]?.npc || null;
export function storyAccept(state, id, who = {}) {
  const l = storyOffers(state, who).find(x => x.id === id);
  if (!l) return { ok: false, reason: 'not on offer' };
  const needs = lineNeeds(l, who.prof); if (needs) return { ok: false, reason: `That work needs ${needs.text}.` };
  state.story[id] = { step: 0, count: 0, done: false };
  return { ok: true, line: l };
}
export function storyActive(state, prof) { return Object.entries(state.story).filter(([, s]) => !s.done).map(([id, s]) => ({ line: line(id), state: s, step: effectiveStep(line(id)?.steps[s.step], state.ruleset, prof) })).filter(x => x.line && x.step); }
export const stepCount = step => step.count || step.gold || step.customers || (step.profitWeek ? PROFIT_WEEK_GOLD : 0) || 1;

// Only counters travel through quest_progress_save. Inventory objectives always use the live bag.
export function checkpoint(state, id) {
  const s = state.story[id];
  if (s && !s.done) return { step: s.step, count: s.count, ...(s.sellers && { sellers: [...s.sellers] }), ...(s.day != null && { day: s.day }) };
  if (state.active[id]) return { count: state.active[id].count };
  if (state.abandoned?.[id]) return { abandoned: true };
}

// Merge once on join. A legacy empty server record still proves acceptance. Keep newer
// local counters from an interrupted save and return their IDs for a write back.
export function restoreProgress(state, rows, ruleset) {
  state.ruleset = ruleset;
  const pending = [];
  const valid = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  const remember = item => { if (item && !state.storyItems.includes(item)) state.storyItems.push(item); };
  for (const row of rows) {
    const { quest: id, progress: p = {} } = row;
    if (row.state !== 'active' && row.state !== 'done') continue;
    const done = row.state === 'done', q = quest(id), l = line(id);
    if (q) {
      const times = valid(row.times), prior = state.done[id]?.n || 0;
      if (done || times > prior) {
        delete state.active[id];
        if (state.abandoned) delete state.abandoned[id];
        state.done[id] = { n: Math.max(1, times, prior), day: today(new Date(row.completed_at).getTime() || Date.now()) };
      }
      if (done) continue;
      if (p.abandoned || state.abandoned?.[id]) {
        delete state.active[id];
        (state.abandoned ||= {})[id] = true;
        if (!p.abandoned) pending.push(id);
        continue;
      }
      const count = Math.min(valid(p.count), objectiveOf(q).n);
      const current = state.active[id] ||= { at: new Date(row.accepted_at).getTime() || Date.now(), count: 0 };
      current.count = Math.max(current.count, count);
      if (current.count > count) pending.push(id);
    } else if (l) {
      const local = state.story[id];
      if (done) {
        state.story[id] = { step: l.steps.length, count: 0, done: true };
        if (state.owed) state.owed = state.owed.filter(o => o.line !== id);
        for (const item of l.rewards?.items || []) if (item.startsWith('qi_')) remember(item);
      } else if (!local?.done) {
        const step = valid(p.step) < l.steps.length ? valid(p.step) : 0;
        const goal = effectiveStep(l.steps[step], ruleset);
        const count = Math.min(valid(p.count), stepCount(goal) - 1);
        const ahead = local && (local.step > step || (local.step === step &&
          (goal.customers && local.day !== p.day ? (local.day ?? -1) > (p.day ?? -1) : local.count > count)));
        if (ahead) pending.push(id);
        else {
          const s = state.story[id] = { step, count, done: false };
          if (goal.customers && Number.isInteger(p.day)) s.day = p.day;
          if (goal.distinctSellers && Array.isArray(p.sellers)) s.sellers = p.sellers.slice(0, count);
        }
      }
      const s = state.story[id];
      for (const past of l.steps.slice(0, s.step)) remember(past.grants);
      if (l.steps[s.step]?.type === 'deliver') remember(l.steps[s.step].item);
    }
  }
  return pending;
}
// Wildcard item ids (story.js ITEM_WILDCARDS) against an item event { id, itemType, crafted, profession }.
function itemMatches(want, ev) {
  if (!want || want === 'any') return true;
  if (want === 'goods_any') return ev.itemType === 'good';
  if (want === 'gear_any') return ev.itemType === 'gear';
  if (want === 'alchemist_any') return ev.itemType === 'consumable' || ev.profession === 'alchemist';
  if (want === 'tailor_any') return ev.profession === 'tailor' || (ev.itemType === 'gear' && ev.armorType === 'cloth' && ev.crafted);
  return ev.id === want;
}
// A gather step for a story material (story.js STORY_ITEMS, e.g. receipt scraps from salvaging): the active step
// tells the game what extra find a salvage, herb pick or ore node yields. Returns { item, profession } or null.
export function storyFindFor(state, profession) {
  for (const { step } of storyActive(state)) if (step.type === 'gather' && step.profession === profession && STORY_ITEMS[step.item]) return { item: step.item, name: STORY_ITEMS[step.item].name || step.item.replace(/^mat_/, '').replace(/_/g, ' ') };
  return null;
}

// A story event: { type: 'talk'|'kill'|'gather'|'sell'|'buy'|'pvp_kill'|'world_boss'|'dungeon'|'craft_order', id,
// qty, phase, itemType, price, fair, wage, seller, mode, deaths, profession, quality, line }. Advances every
// active line whose current step matches. Returns [{ line, finishedStep, finishedLine }] (or { line, progress }).
// Every condition a step names is checked against what the event says about the sale or the purchase:
//   sell_in_shop   maxPricePct / priceWithinPct against the item's fair price; noGuard (no guard on the payroll
//                  when it sold); minStaff (that many staff on the payroll); returns (the thing had come back
//                  over the returns desk and sold again); selfLooted (you looted it yourself); customers counts
//                  the customers who came through the door ('customer' events) in one shop day
//   buy_from_player  overFairPct against fair; listedDays (on that shelf for more than that many days);
//                  sellerMaxLevel (the shop's owner is that level or lower)
// Sell events carry { guard, staff, returned, selfLooted, day }, buy events { listedDays, sellerLevel }.
export function storyEvent(state, ev, prof) {
  const out = [];
  for (const { line: l, state: s, step } of storyActive(state, prof)) {
    let hit = 0;
    switch (step.type) {
      case 'talk': hit = ev.type === 'talk' && ev.id === step.npc ? 1 : 0; break;
      case 'kill': hit = ev.type === 'kill' && ev.id === worldMonster(step.target) && (!step.phase || ev.phase === step.phase) ? ev.qty || 1 : 0; break;
      case 'gather': hit = ev.type === 'gather' && ev.id === step.item ? ev.qty || 1 : 0; break;
      case 'sell_in_shop':
        if (step.customers) {      // footfall, in one shop day: a new day starts the count again
          if (ev.type !== 'customer') break;
          if (ev.day != null && s.day != null && ev.day !== s.day) s.count = 0;
          if (ev.day != null) s.day = ev.day;
          hit = ev.qty || 1; break;
        }
        // orVendor (the race intros): a character with no store yet can sell to the pawnbroker instead
        if (ev.type === 'vendor_sell') { hit = step.orVendor && itemMatches(step.item, ev) ? ev.qty || 1 : 0; break; }
        if (ev.type !== 'sell') break;
        if (step.noGuard && ev.guard) break;
        if (step.minStaff && !((ev.staff || 0) >= step.minStaff)) break;
        if (step.returns && !ev.returned) break;
        if (step.selfLooted && !ev.selfLooted) break;
        if (step.maxPricePct && !(ev.fair > 0 && ev.price <= ev.fair * step.maxPricePct / 100)) break;
        if (step.priceWithinPct && !(ev.fair > 0 && Math.abs(ev.price - ev.fair) <= ev.fair * step.priceWithinPct / 100)) break;
        hit = step.gold ? Math.max(0, Math.round(ev.price || 0)) : step.profitWeek ? Math.max(0, Math.round((ev.price || 0) - (ev.wage || 0)))
          : step.customers ? 1 : itemMatches(step.item, ev) ? ev.qty || 1 : 0;
        break;
      case 'buy_from_player': {
        if (step.fallbackBoss && ev.type === 'world_boss' && ev.id === step.fallbackBoss) { hit = stepCount(step); break; }   // nobody lists it: the boss drops it
        if (ev.type !== 'buy' || !itemMatches(step.item, ev)) break;
        if (step.overFairPct && !(ev.fair > 0 && ev.price >= ev.fair * step.overFairPct / 100)) break;
        if (step.listedDays && !((ev.listedDays || 0) > step.listedDays)) break;
        if (step.sellerMaxLevel && !(ev.sellerLevel != null && ev.sellerLevel <= step.sellerMaxLevel)) break;
        if (step.distinctSellers) {   // count different shops, not purchases
          s.sellers = s.sellers || [];
          if (ev.seller == null || s.sellers.includes(ev.seller)) break;
          s.sellers.push(ev.seller);
        }
        hit = step.distinctSellers ? 1 : ev.qty || 1; break;
      }
      case 'pvp_kills': hit = ev.type === 'pvp_kill' ? 1 : 0; break;
      case 'world_boss': hit = ev.type === 'world_boss' && ev.id === step.boss && (ev.phase || 0) >= (step.phase || 1) ? 1 : 0; break;
      case 'dungeon': hit = ev.type === 'dungeon' && ev.id === step.dungeon && (step.mode !== 'overtime' || ev.mode === 'overtime') && (!step.noDeaths || !ev.deaths) ? 1 : 0; break;
      case 'craft_order': hit = ev.type === 'craft_order' && (!ev.line || ev.line === l.id) && ev.profession === step.profession && (ev.quality || 0) >= (step.minQuality || 94) ? 1 : 0; break;
      case 'deliver': hit = ev.type === 'talk' && ev.id === step.to && state.storyItems.includes(step.item) ? 1 : 0; break;
      default: hit = 0;
    }
    if (!hit) continue;
    s.count += hit;
    if (s.count < stepCount(step)) { out.push({ line: l, progress: s.count }); continue; }
    if (step.grants && !state.storyItems.includes(step.grants)) state.storyItems.push(step.grants);
    if (step.type === 'deliver') state.storyItems = state.storyItems.filter(i => i !== step.item);
    s.step++; s.count = 0; delete s.sellers; delete s.day;
    storyPass(state, prof);
    const next = l.steps[s.step];
    if (next?.type === 'deliver' && next.item && !state.storyItems.includes(next.item)) state.storyItems.push(next.item);   // the step hands you the item to carry
    const done = s.step >= l.steps.length;
    if (done) s.done = true;
    out.push({ line: l, finishedStep: step, finishedLine: done, rewards: done ? l.rewards : null });
  }
  return out;
}
