// Checks js/story.js: legendary coverage, chain shape, prerequisites, references.
// Run: node aisle-of-the-damned/tools/story-check.mjs   (exits 1 on any failure)
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const S = await import(pathToFileURL(path.join(here, '../js/story.js')).href);

const fails = [], warns = [];
const fail = m => fails.push(m), warn = m => warns.push(m);
const lines = S.ALL_QUESTLINES, byId = new Map();
for (const q of lines) { if (byId.has(q.id)) fail(`duplicate questline id ${q.id}`); byId.set(q.id, q); }

// ---- shared ids ----
const races = Object.keys(S.RACES);
if (races.join() !== 'hearthfolk,mosskin,brassborn,tuskling,glimmerfae') fail('race ids differ from SHARED-IDS.md');
if (S.CLASSES.length !== 10) fail('expected 10 classes');
const dunLevels = Object.values(S.DUNGEONS).map(d => d.level).join();
if (dunLevels !== '5,10,15,20,25') fail(`dungeon levels ${dunLevels}, expected 5,10,15,20,25`);

// ---- legendary chains ----
const chains = S.LEGENDARY_CHAINS;
for (const c of S.CLASSES) {
  const n = chains.filter(ch => ch.class === c).length;
  if (n < 1) fail(`class ${c} has no legendary chain`);
}
const cross = chains.filter(ch => ch.class === null);
if (cross.length < 3) fail(`need at least 3 cross-class legendary chains, have ${cross.length}`);
const usedLeg = new Set();
for (const ch of chains) {
  const types = ch.steps.map(s => s.type);
  if (ch.level !== 25) fail(`${ch.id}: level ${ch.level}, legendary chains must be level 25`);
  if (ch.steps.length < 5 || ch.steps.length > 10) fail(`${ch.id}: ${ch.steps.length} steps, want 5-10`);
  if (!types.includes('craft_order')) fail(`${ch.id}: no craft_order step`);
  if (!types.includes('sell_in_shop') && !types.includes('buy_from_player')) fail(`${ch.id}: no shop step`);
  if (!types.includes('sell_in_shop')) warn(`${ch.id}: no sell_in_shop step`);
  if (!types.includes('buy_from_player')) warn(`${ch.id}: no buy_from_player step`);
  if (!types.includes('pvp_kills')) warn(`${ch.id}: no PvP variant step`);
  if (!types.some(t => t === 'dungeon' || t === 'world_boss')) fail(`${ch.id}: no dungeon or world boss step`);
  if (!types.includes('gather')) warn(`${ch.id}: no gather step`);
  const leg = S.LEGENDARIES[ch.legendary];
  if (!leg) { fail(`${ch.id}: legendary ${ch.legendary} not defined`); continue; }
  if (usedLeg.has(ch.legendary)) fail(`${ch.legendary} rewarded by two chains`);
  usedLeg.add(ch.legendary);
  if (leg.rarity !== 'legendary') fail(`${ch.legendary}: rarity ${leg.rarity}`);
  if (leg.class !== ch.class) fail(`${ch.id}: chain class ${ch.class} vs item class ${leg.class}`);
  if (!leg.effect?.pvp) fail(`${ch.legendary}: no PvP rule in its effect`);
  if (!ch.rewards?.items?.includes(ch.legendary)) fail(`${ch.id}: rewards do not include ${ch.legendary}`);
  if (!ch.prereqs.includes('main_a5_spare_key')) fail(`${ch.id}: must require the end of the main story`);
}
for (const id of Object.keys(S.LEGENDARIES)) if (!usedLeg.has(id)) fail(`legendary ${id} has no chain`);

// ---- prerequisites resolve, no cycles ----
const pre = q => [...(q.prereqs || []), ...(q.prereqsAny || [])];
for (const q of lines) for (const p of pre(q)) if (!byId.has(p)) fail(`${q.id}: prerequisite ${p} does not exist`);
for (const p of S.CLOSING_TIME.prereqs) if (!byId.has(p)) fail(`closing time: prerequisite ${p} does not exist`);
const state = new Map();   // 1 visiting, 2 done
function visit(id, trail) {
  if (state.get(id) === 2) return;
  if (state.get(id) === 1) { fail(`prerequisite cycle: ${[...trail, id].join(' -> ')}`); return; }
  state.set(id, 1);
  for (const p of pre(byId.get(id) || {})) if (byId.has(p)) visit(p, [...trail, id]);
  state.set(id, 2);
}
for (const q of lines) visit(q.id, []);

// every questline reachable from a fresh character (any race)
const done = new Set();
for (let changed = true; changed;) {
  changed = false;
  for (const q of lines) {
    if (done.has(q.id)) continue;
    const all = (q.prereqs || []).every(p => done.has(p));
    const any = !q.prereqsAny?.length || q.prereqsAny.some(p => done.has(p));
    if (all && any) { done.add(q.id); changed = true; }
  }
}
for (const q of lines) if (!done.has(q.id)) fail(`${q.id} can never be started`);

// ---- story shape ----
for (const r of races) {
  const intro = lines.find(q => q.kind === 'race_intro' && q.race === r);
  if (!intro) { fail(`race ${r} has no intro`); continue; }
  if (intro.level[1] > 5) fail(`${intro.id}: intro should end by level 5`);
  if (!byId.get('main_a1_two_rocks')?.prereqsAny?.includes(intro.id)) fail(`${intro.id} does not lead to the Two Rocks`);
}
const grubbStep = byId.get('main_a1_two_rocks')?.steps.find(s => s.boss === 'boss_grubb');
if (!grubbStep) fail('main_a1_two_rocks has no Grubb encounter');
for (const d of Object.keys(S.DUNGEONS)) {
  if (!lines.some(q => q.kind === 'main' && q.steps.some(s => s.type === 'dungeon' && s.dungeon === d && s.mode === 'normal')))
    fail(`dungeon ${d} is not on the main story`);
}
for (const q of lines) if (q.rewards?.xpPct > 10) fail(`${q.id}: quest XP ${q.rewards.xpPct}% of a level (quests are not the main XP source)`);

// ---- js/items.js, when present: professions and base materials must match ----
let itemsMats = null;
const itemsPath = path.join(here, '../js/items.js');
if (existsSync(itemsPath)) {
  try {
    const I = await import(pathToFileURL(itemsPath).href);
    if (I.PROFESSIONS) {
      for (const p of S.PRIMARY_PROFESSIONS) if (I.PROFESSIONS[p]?.kind !== 'primary') fail(`items.js: ${p} is not a primary profession there`);
      for (const p of S.GATHERING_PROFESSIONS) if (I.PROFESSIONS[p]?.kind !== 'secondary') fail(`items.js: ${p} is not a secondary profession there`);
    }
    if (I.MATERIALS) {
      itemsMats = I.MATERIALS;
      for (const m of S.EXTERNAL_IDS.materials) if (!I.MATERIALS[m] && !S.EXTERNAL_IDS.goods.includes(m)) fail(`items.js has no material ${m}`);
    }
    if (I.RARITY && !I.RARITY.legendary) fail('items.js has no legendary rarity');
  } catch (e) { warn(`could not load js/items.js for cross-check: ${e.message}`); }
} else warn('js/items.js not present: materials unchecked');

// ---- step references ----
const ext = S.EXTERNAL_IDS;
const itemIds = new Set([...Object.keys(S.STORY_ITEMS), ...Object.keys(S.LEGENDARIES), ...ext.materials, ...ext.goods, ...ext.rewards, ...Object.keys(S.ITEM_WILDCARDS)]);
const monsters = new Set(ext.monsters);
const bosses = new Set([...Object.keys(S.WORLD_BOSSES), ...Object.values(S.DUNGEONS).map(d => d.bossId)]);
function checkStep(q, s, where) {
  const at = `${q.id}.${where}`;
  if (!S.STEP_TYPES.includes(s.type)) fail(`${at}: unknown step type ${s.type}`);
  if (!s.text) fail(`${at}: no text`);
  switch (s.type) {
    case 'kill': if (!monsters.has(s.target)) fail(`${at}: monster ${s.target} not listed`); if (!(s.count > 0)) fail(`${at}: count`); break;
    case 'dungeon':
      if (!S.DUNGEONS[s.dungeon]) fail(`${at}: dungeon ${s.dungeon}`);
      else if (s.boss && S.DUNGEONS[s.dungeon].bossId !== s.boss) fail(`${at}: boss ${s.boss} is not in ${s.dungeon}`);
      if (!S.DUNGEON_MODES[s.mode]) fail(`${at}: mode ${s.mode}`);
      if (q.kind === 'legendary' && s.mode !== 'overtime') fail(`${at}: legendary dungeon steps must be overtime`);
      break;
    case 'world_boss': if (!S.WORLD_BOSSES[s.boss]) fail(`${at}: world boss ${s.boss}`); break;
    case 'craft_order':
      if (!S.PRIMARY_PROFESSIONS.includes(s.profession)) fail(`${at}: ${s.profession} is not a primary profession`);
      if (!(s.minQuality >= 94 && s.minQuality <= 101)) fail(`${at}: minQuality ${s.minQuality} outside 94-101`);
      if (!itemIds.has(s.item)) fail(`${at}: item ${s.item}`);
      break;
    case 'gather':
      if (!S.GATHERING_PROFESSIONS.includes(s.profession)) fail(`${at}: ${s.profession} is not a gathering profession`);
      if (!itemIds.has(s.item)) fail(`${at}: item ${s.item}`);
      { const own = S.STORY_ITEMS[s.item]?.profession || itemsMats?.[s.item]?.source;
        const src = own === 'salvage' ? 'salvaging' : own;
        if (src && ['herbalism', 'mining', 'skinning', 'lumberjacking', 'farming', 'salvaging'].includes(src) && src !== s.profession) fail(`${at}: ${s.item} comes from ${src}, not ${s.profession}`); }
      break;
    case 'sell_in_shop':
      if (!(s.item || s.gold || s.customers || s.profitWeek)) fail(`${at}: sell step needs item, gold, customers or profitWeek`);
      if (s.item && !itemIds.has(s.item)) fail(`${at}: item ${s.item}`);
      break;
    case 'buy_from_player': if (!itemIds.has(s.item)) fail(`${at}: item ${s.item}`); break;
    case 'deliver':
      if (!itemIds.has(s.item)) fail(`${at}: item ${s.item}`);
      if (!S.NPCS[s.to]) fail(`${at}: npc ${s.to}`);
      break;
    case 'talk': if (!S.NPCS[s.npc]) fail(`${at}: npc ${s.npc}`); break;
    case 'pvp_kills':
      if (s.ruleset !== 'pvp') fail(`${at}: pvp_kills must be ruleset pvp`);
      if (!s.pveAlt) fail(`${at}: PvP step has no PvE alternative`);
      else if (s.pveAlt.type === 'pvp_kills') fail(`${at}: PvE alternative cannot be PvP`);
      else checkStep(q, { ...s.pveAlt }, `${where}.pveAlt`);
      break;
  }
  if (s.grants && !itemIds.has(s.grants)) fail(`${at}: grants unknown item ${s.grants}`);
}
for (const q of lines) {
  const ids = new Set();
  for (const s of q.steps) { if (ids.has(s.id)) fail(`${q.id}: duplicate step ${s.id}`); ids.add(s.id); checkStep(q, s, s.id); }
}
for (const e of S.WORLD_EVENTS) if (!e.id || !e.desc) fail(`world event missing id or desc`);
for (const p of S.CLOSING_TIME.phases) if (p.boss && !S.WORLD_BOSSES[p.boss]) fail(`closing time boss ${p.boss}`);

// ---- optional cross-check against js/world.js once it exists (warnings only) ----
const worldPath = path.join(here, '../js/world.js');
if (existsSync(worldPath)) {
  try {
    const W = await import(pathToFileURL(worldPath).href);
    const blob = JSON.stringify(Object.fromEntries(Object.entries(W).filter(([, v]) => typeof v !== 'function')));
    for (const m of ext.monsters) if (!blob.includes(m) && !blob.includes(m.replace(/^mon_/, ''))) warn(`world.js does not mention monster ${m} (map it)`);
    for (const d of Object.keys(S.DUNGEONS)) if (!blob.includes(d) && !blob.includes(d.replace(/^dun_/, ''))) warn(`world.js does not mention dungeon ${d} (map it)`);
  } catch (e) { warn(`could not load js/world.js for cross-check: ${e.message}`); }
} else warn('js/world.js not present yet: monster and dungeon ids unmapped');

// ---- report ----
const nSteps = lines.reduce((n, q) => n + q.steps.length, 0);
console.log(`story-check: ${lines.length} questlines (${chains.length} legendary chains, ${cross.length} cross-class), ${nSteps} steps, ${Object.keys(S.LEGENDARIES).length} legendaries`);
for (const w of warns) console.log('  warn:', w);
for (const f of fails) console.log('  FAIL:', f);
console.log(fails.length ? `FAILED (${fails.length})` : 'OK');
process.exit(fails.length ? 1 : 0);
