// Checks js/world.js: reachability, level coverage, dungeons, XP split, monster levels, boss mechanics,
// references, and cross-checks against js/story.js and js/items.js.
// Run:   node aisle-of-the-damned/tools/world-check.mjs            (exits 1 on any failure)
//        node aisle-of-the-damned/tools/world-check.mjs --tables   (also prints the markdown tables for WORLD.md)
//        node aisle-of-the-damned/tools/world-check.mjs --map      (also writes docs/world-map.svg)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const W = await import(pathToFileURL(path.join(root, 'js/world.js')).href);
const fails = [], warns = [];
const fail = m => fails.push(m), warn = m => warns.push(m);
const { ZONES, ZONE, MONSTERS, MONSTER, DUNGEONS, QUESTS, RACES, NPC, WORLD_GOODS, ABILITIES, FAMILIES, TWO_ROCKS } = W;
const nodeIds = new Set(W.ALL_NODES.map(n => n.id));

// ---- ids unique ----
for (const [what, list] of [['zone', ZONES], ['monster', MONSTERS], ['dungeon', DUNGEONS], ['quest', QUESTS], ['npc', W.NPCS]]) {
  const seen = new Set();
  for (const x of list) { if (seen.has(x.id)) fail(`duplicate ${what} id ${x.id}`); seen.add(x.id); }
}
if (RACES.map(r => r.id).join() !== 'hearthfolk,mosskin,brassborn,tuskling,glimmerfae') fail('race ids differ from SHARED-IDS.md');

// ---- zones: levels, regions, connections ----
for (const z of ZONES) {
  if (!(z.levels[0] >= 1 && z.levels[1] <= W.MAX_LEVEL && z.levels[0] <= z.levels[1])) fail(`zone ${z.id} levels ${z.levels}`);
  if (!W.REGIONS.find(r => r.id === z.region)) fail(`zone ${z.id} region ${z.region}`);
  if (!z.neighbors.length) fail(`zone ${z.id} has no connections`);
  for (const n of [...z.gather.herbs, ...z.gather.ore, ...z.gather.skins]) if (!nodeIds.has(n)) fail(`zone ${z.id} gather node ${n}`);
  if (!z.goods.length) fail(`zone ${z.id} drops no goods`);
  if (!MONSTERS.some(m => m.zone === z.id)) fail(`zone ${z.id} has no monsters`);
}
for (const [a, b] of W.CONNECTIONS) if (!ZONE[a] || !ZONE[b]) fail(`connection ${a}-${b} names a missing zone`);
for (const r of RACES) {
  if (ZONE[r.startZone]?.region !== r.region) fail(`race ${r.id} starts outside its home region`);
  if (!W.CITIES.find(c => c.id === r.city && c.zone === r.startZone)) fail(`race ${r.id} city ${r.city} not in its start zone`);
}

// ---- every zone reachable from every race start ----
for (const r of RACES) {
  const all = W.reachableZones(r.id, 999);
  for (const z of ZONES) if (!all.includes(z.id)) fail(`${z.id} unreachable from ${r.id}`);
}

// ---- every level 1-25 has zones in safe reach for every race (two or more from level 4 on) ----
const choice = {};
for (const r of RACES) {
  choice[r.id] = [];
  for (let L = 1; L <= W.MAX_LEVEL; L++) {
    const zs = W.levelingZones(r.id, L);
    choice[r.id].push(zs.length);
    if (!zs.length) fail(`${r.id} has no zone in reach at level ${L}`);
    else if (L >= 4 && zs.length < 2) fail(`${r.id} has only one zone at level ${L} (${zs})`);
  }
  // Act 1 ends at the Two Rocks at level 5: every race walks there safely.
  if (!W.reachableZones(r.id, 5).includes(TWO_ROCKS.zone)) fail(`${r.id} cannot safely reach the Two Rocks at level 5`);
}

// ---- dungeons ----
for (const L of [5, 10, 15, 20, 25]) if (!DUNGEONS.some(d => d.level === L && d.kind === 'dungeon')) fail(`no dungeon at level ${L}`);
if (DUNGEONS.filter(d => d.level === 25 && d.kind === 'dungeon').length < 2) fail('need two level-25 dungeons');
if (!DUNGEONS.some(d => d.kind === 'raid')) fail('no raid');
const NEEDS = ['tank', 'healer', 'cc'];
const checkMechanics = (label, mechanics) => {
  const have = new Set(mechanics.flatMap(m => m.needs));
  for (const n of NEEDS) if (!have.has(n)) fail(`${label} has no mechanic that needs a ${n}`);
  for (const m of mechanics) {
    for (const n of m.needs) if (!NEEDS.includes(n)) fail(`${label} mechanic ${m.name}: unknown need ${n}`);
    if (m.adds) {
      const a = MONSTER[m.adds];
      if (!a) { fail(`${label} mechanic ${m.name}: add ${m.adds} missing`); continue; }
      if (m.ccKind && a.cc[m.ccKind] === 'immune') fail(`${label} mechanic ${m.name}: add ${a.id} is immune to ${m.ccKind}`);
    }
  }
};
for (const d of DUNGEONS) {
  for (const e of d.entrances) if (!ZONE[e]) fail(`${d.id} entrance ${e}`);
  for (const e of d.entrances) if (ZONE[e] && ZONE[e].levels[1] < d.level - 2) fail(`${d.id} entrance zone ${e} is far below the dungeon level`);
  if (d.groupSize !== (d.kind === 'raid' ? W.RAID_SIZE : W.GROUP_SIZE)) fail(`${d.id} group size ${d.groupSize}`);
  const rec = d.recommended; if (!(rec.tank >= 1 && rec.healer >= 1)) fail(`${d.id} recommends no tank or healer`);
  const roomMons = d.rooms.flatMap(r => r.encounters.flatMap(e => e.monsters.map(x => x[0])));
  for (const id of roomMons) if (MONSTER[id]?.zone !== d.id) fail(`${d.id} room monster ${id} does not live in the dungeon`);
  if (!roomMons.some(id => MONSTER[id] && MONSTER[id].cc.mez !== 'immune')) warn(`${d.id} has no mezzable trash`);
  for (const b of d.bosses) {
    const m = MONSTER[b.monster];
    if (!m || m.rank !== 'boss' || m.zone !== d.id) { fail(`${d.id} boss ${b.monster} missing or not a boss of this dungeon`); continue; }
    if (!d.rooms.some(r => r.boss === b.monster)) fail(`${d.id} boss ${b.monster} has no room`);
    checkMechanics(`${d.id}/${b.monster}`, b.mechanics);
    // Not soloable: one player at the dungeon level can't do the HP before the enrage timer.
    const soloSec = b.hp / W.playerDps(d.level), f = d.kind === 'raid' ? W.RAID_DPS_FACTOR : W.GROUP_DPS_FACTOR;
    const groupSec = b.hp / (W.playerDps(d.level) * f);
    if (soloSec < b.enrageSec * 1.5) fail(`${d.id}/${b.monster} soloable: solo ${soloSec | 0}s vs enrage ${b.enrageSec}s`);
    if (groupSec > b.enrageSec * 0.9) fail(`${d.id}/${b.monster} too tough for its group: ${groupSec | 0}s vs enrage ${b.enrageSec}s`);
  }
}

// ---- the Two Rocks (Grubb) ----
{
  const g = MONSTER[TWO_ROCKS.monster];
  if (!g || g.zone !== TWO_ROCKS.zone || g.levels[1] !== 5) fail('Grubb is not the level-5 boss of the Middling Wood');
  if (TWO_ROCKS.canDie !== false || !g.unkillable) fail('Grubb must never die');
  if (g.model !== 'reuse_endgame_boss') fail('Grubb must use reuse_endgame_boss');
  if (TWO_ROCKS.ai.join() !== 'walk_to:rock,sniff,walk_to:other_rock,sniff,repeat') fail('Grubb AI must stay rock, sniff, other rock, sniff');
  checkMechanics('two_rocks', TWO_ROCKS.mechanics);
  if (!MONSTER[TWO_ROCKS.adds.monster]) fail('Two Rocks adds missing');
  const soloLaps = (TWO_ROCKS.hp / 2) / W.playerDps(5) / TWO_ROCKS.lapSec, trioLaps = (TWO_ROCKS.hp / 2) / (W.playerDps(5) * 2.6) / TWO_ROCKS.lapSec;
  if (soloLaps < TWO_ROCKS.softEnrageLaps) fail(`Grubb phase 1 soloable in ${soloLaps.toFixed(1)} laps`);
  if (trioLaps > TWO_ROCKS.softEnrageLaps * 0.8) fail(`Grubb phase 1 too long for 3 players (${trioLaps.toFixed(1)} laps)`);
}

// ---- monsters ----
for (const m of MONSTERS) {
  if (!FAMILIES[m.family]) fail(`${m.id} family ${m.family}`);
  if (!['normal', 'champion', 'boss'].includes(m.rank)) fail(`${m.id} rank ${m.rank}`);
  for (const a of m.abilities) if (!ABILITIES[a]) fail(`${m.id} ability ${a}`);
  for (const g of m.goods || []) if (!WORLD_GOODS[g]) fail(`${m.id} good ${g}`);
  for (const k of W.CC_KINDS) if (!['normal', 'resist', 'immune'].includes(m.cc[k])) fail(`${m.id} cc ${k}`);
  const home = ZONE[m.zone] || W.DUNGEON[m.zone];
  if (!home) { fail(`${m.id} zone ${m.zone}`); continue; }
  for (const zid of [m.zone, ...(m.alsoIn || [])]) {
    const z = ZONE[zid] || W.DUNGEON[zid];
    if (!z) { fail(`${m.id} alsoIn ${zid}`); continue; }
    const [lo, hi] = z.levels;
    if (m.levels[0] < lo || m.levels[1] > hi) fail(`${m.id} levels ${m.levels} outside ${zid} ${lo}-${hi}`);
  }
}

// ---- quests ----
const isRepeat = q => q.repeatable || q.daily;
for (const q of QUESTS) {
  if (!ZONE[q.zone]) fail(`${q.id} zone ${q.zone}`);
  if (!NPC[q.giver]) fail(`${q.id} giver ${q.giver}`);
  else if (NPC[q.giver].zone !== q.zone) fail(`${q.id} giver ${q.giver} lives in ${NPC[q.giver].zone}`);
  const o = q.objective;
  if (o.kill && !MONSTER[o.kill[0]]) fail(`${q.id} kill ${o.kill[0]}`);
  if (o.bounty && !(MONSTER[o.bounty]?.rank === 'champion')) fail(`${q.id} bounty ${o.bounty} is not a champion`);
  if (o.collect && (!WORLD_GOODS[o.collect[0]] || !(MONSTER[o.collect[2]]?.goods || []).includes(o.collect[0]))) fail(`${q.id} collect ${o.collect}`);
  if (o.visit && !(W.ZONE_POIS[q.zone] || []).some(p => p.id === o.visit)) fail(`${q.id} visit ${o.visit}`);
  if (o.talk && !NPC[o.talk]) fail(`${q.id} talk ${o.talk}`);
  if (o.deliver && (!WORLD_GOODS[o.deliver[0]] || !NPC[o.deliver[2]] || (o.deliver[3] && !(MONSTER[o.deliver[3]]?.goods || []).includes(o.deliver[0])))) fail(`${q.id} deliver ${o.deliver}`);
  if (o.gather && !nodeIds.has(o.gather[0])) fail(`${q.id} gather ${o.gather[0]}`);
  if (o.shop_order && !WORLD_GOODS[o.shop_order[0]]) fail(`${q.id} shop_order ${o.shop_order[0]}`);
  if (isRepeat(q) && q.rewards.xpPct) fail(`${q.id} repeatable but gives XP`);
  if (q.daily && q.minLevel < W.MAX_LEVEL) fail(`${q.id} daily below max level`);
  if (q.rewards.gold <= 0) fail(`${q.id} pays no gold`);
}
if (!QUESTS.some(q => q.daily)) fail('no level-25 dailies');
for (const t of ['kill', 'collect', 'deliver', 'gather', 'bounty', 'shop_order', 'visit', 'talk']) if (!QUESTS.some(q => q.type === t)) fail(`no ${t} quests`);

// ---- XP: a zone's quests take you through it (Tim, 2026-12-25), and killing stays a real part of it: the quests' own XP is
// under four fifths of what the zone's line gives in all. No character does every zone, so the sums over the whole world
// below are only shown. (How far each zone's line takes you: tools/quest-lines.test.mjs.)
const worldShare = W.questXpShare();
const { nominal } = await import('./quest-sim.mjs');
for (const z of ZONES) { const n = nominal(z.id); if (n.share >= 0.8) fail(`${z.id}: quest XP ${(n.share * 100).toFixed(1)}% of its line >= 80%`); }
let S = null;
const storyPath = path.join(root, 'js/story.js');
if (existsSync(storyPath)) S = await import(pathToFileURL(storyPath).href);
const storyXp = raceId => {   // XP from story questlines a race does while leveling (rewards.xpPct of a level)
  if (!S) return 0;
  return S.ALL_QUESTLINES.filter(q => (!q.race || q.race === raceId) && q.rewards?.xpPct)
    .map(q => ({ L: Array.isArray(q.level) ? q.level[1] : q.level, pct: q.rewards.xpPct }))
    .filter(x => x.L < W.MAX_LEVEL).reduce((s, x) => s + W.xpToLevel(x.L) * x.pct / 100, 0);
};
const raceShares = {};
for (const r of RACES) {
  const s = W.questXpShare(r.id), st = storyXp(r.id);
  raceShares[r.id] = { quests: s.share, story: st / s.totalXp, total: (s.questXp + st) / s.totalXp };
  if (raceShares[r.id].story >= 0.2) fail(`${r.id}: story XP ${(raceShares[r.id].story * 100).toFixed(1)}% >= 20%`);
}
for (let n = 1; n < W.MAX_LEVEL; n++) if (W.xpToLevel(n + 1) && W.xpToLevel(n + 1) <= W.xpToLevel(n)) fail(`xpToLevel not increasing at ${n}`);
if (W.xpForKill(10, 10) <= W.xpForKill(5, 10) || W.xpForKill(1, 10) < 1 || W.xpForKill(1, 10) > W.xpForKill(10, 10) * 0.1) fail('xpForKill level scaling wrong (gray kills pay a little, not nothing)');

// ---- models: new ones must be listed in MODELS.md ----
const modelsMd = readFileSync(path.join(root, 'docs/MODELS.md'), 'utf8');
const newModels = [...new Set(MONSTERS.map(m => m.model).filter(x => !W.EXISTING_MODELS.includes(x)))];
for (const id of [...newModels, 'rock_a', 'rock_b']) if (!modelsMd.includes('`' + id + '`') && !modelsMd.includes('| ' + id + ' |')) fail(`model ${id} not listed in MODELS.md`);

// ---- cross-checks ----
if (S) {
  for (const id of S.EXTERNAL_IDS.monsters) if (!W.monsterById(id)) fail(`story monster ${id} not in world.js`);
  for (const [id, d] of Object.entries(S.DUNGEONS)) {
    const w = W.DUNGEON[id];
    if (!w) { fail(`story dungeon ${id} not in world.js`); continue; }
    if (w.level !== d.level) fail(`dungeon ${id} level ${w.level} vs story ${d.level}`);
    if (!w.bosses.some(b => b.monster === d.bossId)) fail(`dungeon ${id} lacks story boss ${d.bossId}`);
  }
  for (const id of Object.keys(S.WORLD_BOSSES)) if (!ZONE[W.WORLD_BOSS_ZONES[id]]) fail(`story world boss ${id} not placed`);
  for (const r of RACES) if (S.RACES[r.id] && S.RACES[r.id].start !== W.CITIES.find(c => c.id === r.city).name) fail(`${r.id} city name differs from story.js (${S.RACES[r.id].start})`);
} else warn('js/story.js not found: story cross-check skipped');
const itemsPath = path.join(root, 'js/items.js');
if (existsSync(itemsPath)) {
  const I = await import(pathToFileURL(itemsPath).href);
  for (const n of W.ALL_NODES) if (!I.MATERIALS[n.id]) fail(`gather node ${n.id} not in items.js MATERIALS`);
  for (const n of W.ALL_NODES) if (I.MATERIALS[n.id] && I.MATERIALS[n.id].tier !== n.tier) fail(`gather node ${n.id} tier ${n.tier} vs items.js ${I.MATERIALS[n.id].tier}`);
} else warn('js/items.js not found: material cross-check skipped');

// ---- points of interest (ZONE_POIS, placed by js/zone.js): 4-7 a field zone, known kinds, unique ids,
// favoured monsters that live in the zone, dungeon entrances that open in the zone
const poiIds = new Set();
for (const z of W.ZONES) {
  const ps = W.ZONE_POIS?.[z.id] || [];
  if (ps.length < 4 || ps.length > 7) fail(`${z.id} has ${ps.length} points of interest (want 4-7)`);
  for (const p of ps) {
    if (poiIds.has(p.id)) fail(`point of interest id ${p.id} used twice`); poiIds.add(p.id);
    if (!W.POI_KINDS.includes(p.kind)) fail(`${p.id}: unknown kind ${p.kind}`);
    for (const m of p.mons) if (!W.MONSTER[m] || !(W.MONSTER[m].zone === z.id || (W.MONSTER[m].alsoIn || []).includes(z.id))) fail(`${p.id}: monster ${m} does not live in ${z.id}`);
    if (p.dungeon && !z.dungeons.includes(p.dungeon)) fail(`${p.id}: ${p.dungeon} has no entrance in ${z.id}`);
  }
}
for (const id of Object.keys(W.ZONE_POIS || {})) if (!W.ZONE[id]) fail(`ZONE_POIS: unknown zone ${id}`);

// ---- report ----
const pct = x => (x * 100).toFixed(1) + '%';
console.log(`world-check: ${ZONES.length} zones (${ZONES.filter(z => z.contested).length} contested), ${MONSTERS.length} monsters, ${DUNGEONS.length} instances, ${QUESTS.length} quests (${QUESTS.filter(isRepeat).length} repeatable/daily), new models ${newModels.length}`);
console.log(`quest XP on offer against the XP of 1 to 25 (nobody does every zone): all one-off quests ${pct(worldShare.share)}; per race (world quests + story):`);
for (const r of RACES) console.log(`  ${r.id.padEnd(11)} ${pct(raceShares[r.id].quests)} + ${pct(raceShares[r.id].story)} = ${pct(raceShares[r.id].total)}`);
console.log('zones to choose from per level (L1..25):');
for (const r of RACES) console.log(`  ${r.id.padEnd(11)} ${choice[r.id].join(' ')}`);
for (const w of warns) console.log('WARN ' + w);
for (const f of fails) console.log('FAIL ' + f);

const args = process.argv.slice(2);
if (args.includes('--tables')) printTables();
if (args.includes('--map')) writeMap();
console.log(fails.length ? `${fails.length} failure(s)` : 'OK');
process.exit(fails.length ? 1 : 0);

function printTables() {
  console.log('\n| Level | XP to next | XP per same-level kill | Kills to level | One-off quests | Quest XP on offer |\n|---|---|---|---|---|---|');
  for (const r of W.xpTable()) console.log(`| ${r.level} | ${r.xp} | ${r.killXp} | ${r.kills} | ${r.quests} | ${r.questXp} |`);
  console.log('\n| Zone | Region | Levels | Contested | Dungeon | Goods | Herbs / ore / skins |\n|---|---|---|---|---|---|---|');
  for (const z of [...ZONES].sort((a, b) => a.levels[0] - b.levels[0] || a.levels[1] - b.levels[1])) {
    const reg = W.REGIONS.find(r => r.id === z.region).name;
    console.log(`| ${z.name} | ${reg} | ${z.levels.join('-')} | ${z.contested ? 'yes' : ''} | ${z.dungeons.map(d => W.DUNGEON[d].name).join(', ')} | ${z.goods.join(', ')} | ${[...z.gather.herbs, ...z.gather.ore, ...z.gather.skins].join(', ')} |`);
  }
  console.log('\n| Dungeon | Level | Entrance | Bosses (HP, enrage) |\n|---|---|---|---|');
  for (const d of DUNGEONS) console.log(`| ${d.name}${d.kind === 'raid' ? ' (raid, 12)' : ''} | ${d.level} | ${d.entrances.map(e => ZONE[e].name).join(', ')} | ${d.bosses.map(b => `${MONSTER[b.monster].name} (${b.hp}, ${b.enrageSec}s)`).join('; ')} |`);
}

function writeMap() {
  const regionColor = { breadbasket_vale: '#e8c86a', sporewood: '#9a7ac8', cogspire: '#b0a090', rootlands: '#c88a5a', lanternmere: '#7ac0e0',
    middling_wood: '#5aa05a', shrinking_marches: '#a0a0a0', cold_chain: '#d8ecf8', the_clearance: '#c8b090', last_aisle: '#c86a5a' };
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, '&#39;');
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 850" font-family="Georgia, serif">`);
  out.push(`<rect width="1000" height="850" fill="#3a6a8a"/>`);
  out.push(`<path d="M30 60 Q200 0 500 20 Q800 -10 970 60 L980 560 Q900 790 640 720 Q500 680 330 690 Q250 560 40 520 Z" fill="#d8cfa8" stroke="#5a4a30" stroke-width="3"/>`);
  out.push(`<text x="500" y="790" text-anchor="middle" font-size="18" fill="#f0e8d0" font-style="italic">${esc(W.CONTINENT)}</text>`);
  // region washes
  for (const reg of W.REGIONS) {
    const zs = ZONES.filter(z => z.region === reg.id);
    for (const z of zs) out.push(`<circle cx="${z.pos[0]}" cy="${z.pos[1]}" r="62" fill="${regionColor[reg.id]}" opacity="0.45"/>`);
  }
  for (const [a, b, kind] of W.CONNECTIONS) {
    const A = ZONE[a].pos, B = ZONE[b].pos;
    out.push(`<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="${kind === 'ferry' ? '#1a4a6a' : '#6a4a2a'}" stroke-width="2" ${kind === 'road' ? '' : 'stroke-dasharray="6 4"'}/>`);
  }
  for (const z of ZONES) {
    const [x, y] = z.pos;
    out.push(`<circle cx="${x}" cy="${y}" r="17" fill="${regionColor[z.region]}" stroke="${z.contested ? '#b0202a' : '#3a2a1a'}" stroke-width="${z.contested ? 4 : 2}"/>`);
    out.push(`<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="12" font-weight="bold" fill="#1a1a1a">${z.levels.join('-')}</text>`);
    out.push(`<text x="${x}" y="${y - 22}" text-anchor="middle" font-size="12" fill="#1a1a1a" stroke="#f4efe0" stroke-width="3" paint-order="stroke">${esc(z.name)}</text>`);
    const tags = [];
    if (z.city) tags.push(W.CITIES.find(c => c.id === z.city).name);
    for (const d of z.dungeons) tags.push(`${W.DUNGEON[d].name} (${W.DUNGEON[d].level}${W.DUNGEON[d].kind === 'raid' ? ' raid' : ''})`);
    tags.forEach((t, i) => out.push(`<text x="${x}" y="${y + 32 + i * 13}" text-anchor="middle" font-size="10" fill="#3a1a0a" stroke="#f4efe0" stroke-width="3" paint-order="stroke">${esc(t)}</text>`));
  }
  const rocks = ZONE.middling_wood.landmarks[0].pos;
  out.push(`<g transform="translate(${rocks[0] + 30},${rocks[1] - 5})"><ellipse cx="-10" cy="0" rx="8" ry="6" fill="#7a7a70" stroke="#222"/><ellipse cx="14" cy="2" rx="7" ry="5" fill="#6a7a60" stroke="#222"/><path d="M-2 0 L6 1" stroke="#222" stroke-dasharray="2 2"/></g>`);
  out.push(`<text x="${rocks[0] + 32}" y="${rocks[1] + 16}" text-anchor="middle" font-size="10" font-style="italic" fill="#1a3a1a" stroke="#f4efe0" stroke-width="3" paint-order="stroke">the Two Rocks</text>`);
  // legend: a strip under the map
  out.push(`<g transform="translate(0,805)" font-size="12"><rect width="1000" height="45" fill="#f4efe0"/>`);
  out.push(`<circle cx="30" cy="22" r="8" fill="#ddd" stroke="#3a2a1a" stroke-width="2"/><text x="44" y="26">zone (level range)</text>`);
  out.push(`<circle cx="200" cy="22" r="8" fill="#ddd" stroke="#b0202a" stroke-width="4"/><text x="214" y="26">contested: PvP hotspot</text>`);
  out.push(`<line x1="380" y1="22" x2="410" y2="22" stroke="#6a4a2a" stroke-width="2"/><text x="418" y="26">road</text>`);
  out.push(`<line x1="470" y1="22" x2="500" y2="22" stroke="#1a4a6a" stroke-width="2" stroke-dasharray="6 4"/><text x="508" y="26">ferry, pass, rail lift, skyrail</text>`);
  out.push(`<text x="985" y="26" text-anchor="end" font-style="italic">generated by tools/world-check.mjs --map</text></g>`);
  out.push(`</svg>`);
  writeFileSync(path.join(root, 'docs/world-map.svg'), out.join('\n') + '\n');
  console.log('wrote docs/world-map.svg');
}
