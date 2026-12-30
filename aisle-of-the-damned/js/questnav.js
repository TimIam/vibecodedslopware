// The quest arrow (a TomTom-style pointer): which quest objective, hand-in or quest giver the hero should walk to
// next, picked from the character's real quest state. Pure: the caller (main.js) passes what stands where the hero
// is now (NPCs, monsters, ready nodes, exits, dungeon doors), and this answers with one spot to point at.
//
// Order, best first:
//   1. an accepted quest (or story step) with an unfinished objective that is here: the nearest camp, node or NPC
//   2. a finished quest ready to hand in: its NPC, here first, else the road toward it
//   3. a quest you can take whose level suits you, from a giver here (nearest)
//   4. an accepted quest's objective in another zone (fewest zones away): the exit toward it
//      then the way on: a giver here who sends you to the next zone (quests.js roadOpen)
//   5. a suitable quest from a giver in another zone (fewest zones away): the exit toward it; then a way on from there
// "Suits" is quest level within SUIT below to above the hero's level. Repeatables and dailies only count when
// nothing else is left (they never run out).
//
// pickQuestTarget(ctx) -> { kind: 'objective' | 'turnin' | 'offer', x, z, label, quest, questId, zone, via? } or null
//   ctx.pin (from resolvePin) restricts the result to one quest. For an unmapped
//   step it returns {kind:'hint', quest, questId, label} without coordinates.
//   ctx: { level, quests (quests.js state), counts ({ itemId: qty } in the bag), zone ('town', a zone id, or null
//          where there is nothing to point at), x, z (the hero),
//          npcs: [{ id, x, z, name? }], mobs: [{ mon, x, z }], nodes: [{ mat, x, z }], pois: [{ id, x, z, spot }], exits: [{ to, x, z, label? }],
//          dungeons: [{ dungeon, x, z }], store: { x, z } | null, now?,
//          portal: { x, z } | null (the way to the siege zones), keep: { id, x, z } | null (the flag of the keep here) }
//   spot: what stands there ('npc', 'mon', 'node', 'store', 'dungeon', 'profession', 'poi'), name: its name (js/autorun.js)
//   via is set when the spot is an exit on the way: { to, zone } (the next zone and the zone the target is in).
import * as W from './world.js';
import * as Q from './quests.js';
import { STORY_SPOTS, STORY_NPC_NAMES } from './zone.js';
import { SIEGE_ZONE_IDS, DEPTHS, PORTAL, KEEPS, isSiege } from './siege/data.js';

export const SUIT = { below: 3, above: 2 };
const HOP = 1e6;   // a zone away always ranks behind anything here
const LEVEL_M = 20;   // an offer a level off your own counts as this many metres farther away

// Brindlemarket ('town') is its own place, reached from the Middling Wood's road and left by its gate.
export function neighborsOf(z) {
  if (z === 'town') return ['middling_wood'];
  if (isSiege(z)) return [PORTAL.zone, ...SIEGE_ZONE_IDS, DEPTHS.id].filter(x => x !== z);      // the portal leads to all of them
  const out = (W.ZONE[z]?.neighbors || []).map(n => n.zone);
  if (z === 'middling_wood') out.push('town');
  if (z === PORTAL.zone) out.push(...SIEGE_ZONE_IDS, DEPTHS.id);
  return out;
}
// Fewest-hops route: the zone to walk into next and the hop count, or null when unreachable.
export function routeStep(from, to) {
  if (!from || !to) return null;
  if (from === to) return { next: to, hops: 0 };
  const prev = new Map([[from, null]]), q = [from];
  while (q.length) {
    const z = q.shift();
    for (const n of neighborsOf(z)) {
      if (prev.has(n)) continue;
      prev.set(n, z);
      if (n === to) {
        let hops = 1, step = n;
        while (prev.get(step) !== from) { step = prev.get(step); hops++; }
        return { next: step, hops };
      }
      q.push(n);
    }
  }
  return null;
}

// Where an NPC lives: 'town' for Brindlemarket's townsfolk, else its zone.
export function npcHome(id) {
  const n = W.NPC[id];
  if (n) return n.city === 'brindlemarket' ? 'town' : n.zone;
  const s = STORY_SPOTS[id];
  return s ? s[0] : null;
}
const npcName = id => W.NPC[id]?.name || STORY_NPC_NAMES[id] || id;
// A monster's zone (a dungeon boss: the zone of the dungeon's door).
function monHome(mon) {
  const m = W.monsterById(mon);
  if (!m) return null;
  return W.DUNGEON[m.zone] ? W.DUNGEON[m.zone].entrances?.[0] || null : m.zone;
}

// One objective as "something to walk to": { type: 'npc'|'mon'|'node'|'store'|'dungeon', id, name, home }.
function objectiveSpot(q) {
  const o = Q.objectiveOf(q);
  switch (o.type) {
    case 'kill': return { type: 'mon', id: W.monsterById(o.target)?.id || o.target, name: W.monsterById(o.target)?.name || o.target, home: q.zone };
    case 'visit': return { type: 'poi', id: o.target, name: Q.poi(o.target)?.name || o.target, home: q.zone };
    case 'deliver': if (!o.from) return null;   // a delivery you do not carry yet: nothing on the map to walk to
    // falls through
    case 'collect': return { type: 'mon', id: o.from, name: W.monsterById(o.from)?.name || o.from, home: q.zone };
    case 'gather': return { type: 'node', id: o.target, name: W.ALL_NODES.find(n => n.id === o.target)?.name || o.target, home: q.zone };
    case 'shop_order': return { type: 'store', id: 'store', name: 'Your store', home: null };
    // a keep: its flag. 'any' keep is the one here if there is one here, else the quest's own zone's.
    case 'siege': return { type: 'keep', id: o.target, name: KEEPS[o.target]?.name || 'A keep', home: o.target !== 'any' ? o.target : KEEPS[q.zone] ? q.zone : null };
    default: return null;
  }
}
function storySpot(step,ctx) {
  if (!step) return null;
  if (step.type === 'gather') {
    const material = Q.storyFindFor(ctx.quests,step.profession);
    if (material?.item === step.item) return { type:'profession', id:step.profession, name:material.name };
    return { type:'node', id:step.item, name:W.ALL_NODES.find(n=>n.id===step.item)?.name || step.item.replaceAll('_',' ') };
  }
  if (step.type === 'sell_in_shop') {
    if (step.orVendor && !ctx.store && ctx.npcs?.some(n=>n.id==='vendor')) return {type:'npc',id:'vendor',name:'Pawnbroker'};
    return {type:'store', name:'Your store', home:ctx.storeZone};
  }
  if (step.type === 'talk' || step.type === 'deliver') { const id = step.npc || step.to; return id ? { type: 'npc', id, name: npcName(id), home: npcHome(id) } : null; }
  if (step.type === 'kill' && step.target) { const m = W.monsterById(step.target); return m ? { type: 'mon', id: m.id, name: m.name, home: monHome(m.id) } : null; }
  if (step.type === 'dungeon' && step.dungeon && W.DUNGEON[step.dungeon]) return { type: 'dungeon', id: step.dungeon, name: W.DUNGEON[step.dungeon].name, home: W.DUNGEON[step.dungeon].entrances?.[0] || null };
  return null;
}

// The nearest spot here that matches, or null.
function findHere(spot, ctx) {
  const d = p => Math.hypot(p.x - ctx.x, p.z - ctx.z);
  let list = [];
  if (spot.type === 'npc') list = (ctx.npcs || []).filter(n => n.id === spot.id);
  else if (spot.type === 'mon') {
    list = (ctx.mobs || []).filter(m => m.mon === spot.id);
    if (list.some(m => !m.respawn)) list = list.filter(m => !m.respawn);
    // a dungeon boss: its door, when it is here
    const m = W.monsterById(spot.id);
    if (!list.length && m && W.DUNGEON[m.zone]) list = (ctx.dungeons || []).filter(x => x.dungeon === m.zone);
  } else if (spot.type === 'node') list = (ctx.nodes || []).filter(n => n.mat === spot.id);
  else if (spot.type === 'profession') list = (ctx.nodes || []).filter(n=>n.prof === spot.id);
  else if (spot.type === 'dungeon') list = (ctx.dungeons || []).filter(x => x.dungeon === spot.id);
  else if (spot.type === 'store' && ctx.store) list = [ctx.store];
  else if (spot.type === 'poi') list = (ctx.pois || []).filter(p => p.id === spot.id).map(p => (p.spot ? { x: p.spot[0], z: p.spot[1] } : p));
  // a keep: its flag, else the keep's place on the map
  else if (spot.type === 'keep') {
    const any = spot.id === 'any', k = ctx.keep;
    list = k && (any || k.id === spot.id) ? [k] : any || spot.id === ctx.zone ? (ctx.pois || []).filter(p => p.kind === 'keep') : [];
  }
  let best = null, bd = Infinity;
  for (const p of list) { const k = d(p); if (k < bd) { bd = k; best = p; } }
  return best ? { x: best.x, z: best.z, dist: bd, ...(best.respawn && { respawn:best.respawn }) } : null;
}
// The exit toward a zone, with the hop count, or null.
export function exitToward(home, ctx) {
  const r = routeStep(ctx.zone, home);
  if (!r || r.hops === 0) return null;
  // Through the portal: not a road, a thing to walk up to and choose from, so there is no via for the auto-run to take.
  if (isSiege(r.next) || isSiege(ctx.zone)) return ctx.portal ? { x: ctx.portal.x, z: ctx.portal.z, dist: Math.hypot(ctx.portal.x - ctx.x, ctx.portal.z - ctx.z), hops: r.hops, portal: true } : null;
  const e = (ctx.exits || []).find(x => x.to === r.next);
  if (!e) return null;
  return { x: e.x, z: e.z, dist: Math.hypot(e.x - ctx.x, e.z - ctx.z), hops: r.hops, via: { to: r.next, zone: home } };
}
const wayOut = ex => (ex.portal ? { spot: 'dungeon', name: PORTAL.name, portal: true } : { via: ex.via });      // the portal is reached like a dungeon's door
const placeName = z => (z === 'town' ? 'Brindlemarket' : W.ZONE[z]?.name || z);

export function questCandidates(ctx) {
  const st = ctx.quests || Q.newQuestState(), level = ctx.level || 1, counts = ctx.counts || {};
  const out = [];
  const add = (tier, spot, base) => {
    if (!spot) return;
    base = { ...base, spot: spot.type, id: spot.id, name: spot.name };
    const here = findHere(spot, ctx);
    if (here) { out.push({ ...base, tier, x: here.x, z: here.z, rank: here.dist, label: base.label || spot.name, zone: ctx.zone,
      ...(here.respawn && { respawn:here.respawn }) }); return; }
    const home = spot.type === 'store' ? ctx.storeZone : spot.home;
    if (!home || home === ctx.zone) return;
    const ex = exitToward(home, ctx);
    if (ex) out.push({ ...base, tier: tier + 3, x: ex.x, z: ex.z, rank: ex.hops * HOP + ex.dist, label: `${base.label || spot.name} (${placeName(home)})`, zone: home, ...wayOut(ex) });
  };
  // accepted world quests: objectives (tier 1) and hand-ins (tier 2)
  for (const id of Object.keys(st.active || {})) {
    const q = Q.quest(id);
    if (!q) continue;
    const p = Q.progress(st, id, counts);
    if (p.done) {
      const npc = Q.turnInNpc(q), verb = q.crumb ? 'Talk to' : 'Hand in to';
      const spot = { type: 'npc', id: npc, name: npcName(npc), home: npcHome(npc) };
      const here = findHere(spot, ctx);
      if (here) out.push({ kind: 'turnin', spot: 'npc', name: spot.name, tier: 2, quest: q.title, questId: id, x: here.x, z: here.z, rank: here.dist, label: `${verb} ${spot.name}`, zone: ctx.zone });
      else if (spot.home && spot.home !== ctx.zone) { const ex = exitToward(spot.home, ctx); if (ex) out.push({ kind: 'turnin', spot: 'npc', name: spot.name, tier: 2, quest: q.title, questId: id, x: ex.x, z: ex.z, rank: ex.hops * HOP + ex.dist, label: `${verb} ${spot.name} (${placeName(spot.home)})`, zone: spot.home, ...wayOut(ex) }); }
      continue;
    }
    const spot = objectiveSpot(q);
    if (spot) add(1, spot, { kind: 'objective', quest: q.title, questId: id, label: `${spot.name}${p.n > 1 ? ` ${p.have}/${p.n}` : ''}` });
  }
  // the story: the step you are on
  for (const s of Q.storyActive(st, ctx.prof)) {
    const spot = storySpot(s.step,ctx);
    if (spot) add(1, spot, { kind: 'objective', quest: s.line.title, questId: s.line.id, label: spot.type === 'npc' ? `Talk to ${spot.name}` : spot.name });
  }
  if (ctx.offers === false && !ctx.pin) return out.sort((a, b) => a.tier - b.tier || a.rank - b.rank);      // only the ones you have (js/group-plan.js)
  // quests on offer that suit the level (tier 3 here, tier 5 elsewhere); repeatables trail by a tier band
  if (ctx.pin) return out.filter(o=>o.questId === ctx.pin.id);
  for (const q of Q.ALL_QUESTS) {
    if (!q.crumb && (q.level > level + SUIT.above || q.level < level - SUIT.below) || !Q.available(st, q, level, ctx.now)) continue;
    const spot = { type: 'npc', id: q.giver, name: npcName(q.giver), home: npcHome(q.giver) };
    const before = out.length;
    add(3, spot, { kind: 'offer', quest: q.title, questId: q.id, label: `${spot.name}: ${q.title}` });
    for (let i = before; i < out.length; i++) {
      if (q.repeatable) out[i].tier += 10;
      if (q.crumb) { out[i].tier += 0.5; out[i].rank += LEVEL_M * (level - q.level); continue; }   // the way on, when nothing else here suits; elsewhere the hub you left last
      out[i].rank += Math.abs(q.level - level) * LEVEL_M;   // a quest nearer your level wins over a slightly nearer giver
    }
  }
  return out.sort((a, b) => a.tier - b.tier || a.rank - b.rank);
}

export function pickQuestTarget(ctx) {
  if (!ctx || !ctx.zone) return null;
  if (ctx.pin?.goal?.zone === ctx.zone) { const g = ctx.pin.goal; return { kind: 'turnin', spot: 'npc', name: g.name, quest: ctx.pin.title, questId: ctx.pin.id, x: g.x, z: g.z, label: g.label, zone: ctx.zone }; }      // a crafting order to hand in (js/commission-play.js)
  const c = questCandidates(ctx)[0];
  // A shop task, a depleted node or a level gate has no point to aim at.
  // Keep the player's objective visible without sending them on a different quest.
  if (!c) return ctx.pin ? { kind:'hint', questId:ctx.pin.id, quest:ctx.pin.title, label:ctx.pin.hint } : null;
  const { tier, rank, ...t } = c;
  return t;
}

// Resolve against the current log on every quest update so a pin follows the
// whole chain, including hand-ins, and expires on completion or abandonment.
export function resolvePin(log, id) {
  if (!id) return null;
  const s = log.story.find(s=>s.id === id);
  if (s) return {id, title:s.title, hint:s.step.text};
  const q = log.quests.find(q=>q.quest.id === id);
  return q ? {id, title:q.quest.title, hint:q.done ? 'Hand in to '+q.turnIn : q.text} : null;
}
