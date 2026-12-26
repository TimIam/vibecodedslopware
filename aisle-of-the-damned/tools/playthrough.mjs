#!/usr/bin/env node
// Headless full-playthrough bot for Aisle of the Damned. Serves the repo, loads the game offline in Chrome
// (playwright-core, like tools/smoke.mjs), makes a character and plays the story from its race intro through
// Acts 1-5 to the Spare Key with window.__ad: it talks to the NPCs the story names, takes the roads zone to
// zone, grinds monsters to the level each chapter asks for (grouped with the three wanderers an offline player
// can invite at the Guild Hall: a healer and two damage), gathers, salvages, stocks and runs its shop, buys
// from the neighbours' shops, fights Grubb at the Two Rocks and clears the five dungeons. It reports every step
// it finished and where it got stuck.
//
//   node aisle-of-the-damned/tools/playthrough.mjs [--race hearthfolk] [--cls butcher] [--seed 7] [--full-group]
//        [--level-assist] [--no-assist] [--over-level 6] [--until main_a2_stocktake] [--legendary] [--budget 1500]
//        [--world-bosses] [--buy-mid-story] [--verbose] [--headed] [--json out.json]
//
//   --full-group    a full group of six (adds a tank and a third damage dealer, as on a busy server)
//   --level-assist  set the character's level to what the next chapter asks for instead of grinding to it
//                   (seconds instead of the full grind; the story logic is what is under test)
//   --over-level n  a boss or dungeon that beats the group twice is tried again one level higher, up to n
//                   levels over (default 6): the honest way past a fight the group is too weak for
//   --no-assist     never help a fight. By default a fight still lost after that is retried with the bot
//                   healing its group, then with its hits made lethal; every assist is reported, so a balance
//                   wall shows up as an assist and the run still reaches the stalls behind it
//   --until <line>  stop after that questline is done
//   --legendary     after the Spare Key, also play the character's class legendary chain to its reward
//   --world-bosses  after the story (and optional legendary), hunt every world boss at level 25
//   --budget <s>    wall-clock seconds for the whole run (default 1500)
//   --buy-mid-story buy the small shop as soon as there is gold for it, not only after the Spare Key
//
// What the bot does that a player cannot: it moves by teleport inside a zone (its group with it), and it
// travels with the map's quick travel (G.travel) hop by hop. Everything else goes through the game's own
// rules: G.interact, G.attack, G.cast, G.gather, G.salvage, G.stock, G.buy, G.craftOrder.
// Exit code 0 when the story was finished (assists are reported, not failures), 1 on a stall or a page error.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const cfg = {
  race: opt('race', 'hearthfolk'), cls: opt('cls', 'butcher'), seed: Number(opt('seed', 7)), levelAssist: !!opt('level-assist', false), assist: !opt('no-assist', false),
  until: opt('until', null), legendary: !!opt('legendary', false), budget: Number(opt('budget', 1500)), name: opt('name', 'Botley'),
  fullGroup: !!opt('full-group', false), overLevel: Number(opt('over-level', 6)), worldBosses: !!opt('world-bosses', false), buyMidStory: !!opt('buy-mid-story', false),
};

async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root, or set NODE_PATH)');
}
const { chromium } = await loadPlaywright();

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(root, u);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(Number(opt('port', 0)), r));
const url = `http://localhost:${server.address().port}/aisle-of-the-damned/?seed=${cfg.seed}&frozen&gfx=soft`;

// ---------------------------------------------------------------------------------------------------------
// The bot, run inside the page. window.__bot.run(seconds) plays until the wall-clock slice is used up, the
// story is finished or it is stuck, and returns { done, stuck, events: [...] } (events since the last call).
// ---------------------------------------------------------------------------------------------------------
async function installBot(cfg) {
  const A = window.__ad, G = A.G;
  const base = new URL('./js/', location.href).href;
  const [W, Z, Q, Shop, I, D, S, Bag] = await Promise.all(['world', 'zone', 'quests', 'shop', 'items', 'data', 'story', 'bag'].map(m => import(base + m + '.js')));
  const DT = 1 / 30;
  const B = window.__bot = { cfg, events: [], done: false, stuck: null, sim: 0, assists: [], notes: [], firstTry: {}, deaths: 0, kills: 0, steps: [], lines: [], t0: performance.now(), heal: false, lethal: false, stats: { sold: 0, bought: 0, gathered: 0, travel: 0 } };
  const log = (kind, msg, extra) => { B.events.push({ kind, msg, lvl: G.char?.level, sim: Math.round(G.time), ...extra }); };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const hero = () => G.hero;
  const tidy = () => { G.popup = null; G.deathReport = null; G.dialog = null; G.ui = null; };

  // ---- time
  let lastDeath = null;
  function tick(think) {
    if (think) think();
    G.step(DT);
    if (G.deathReport && G.deathReport !== lastDeath && !G.deathReport.won) { lastDeath = G.deathReport; B.deaths++; G.deathReport = null; G.comeAlive?.(); return 'died'; }
    return null;
  }
  // run the sim for up to `secs`, thinking every 0.2 s; stops when until() is true or the hero died
  function sim(secs, think, until) {
    const n = Math.ceil(secs / DT);
    for (let i = 0; i < n; i++) {
      const r = tick(i % 6 === 0 ? think : null);
      if (r === 'died') return 'died';
      if (until && i % 6 === 0 && until()) return 'ok';
    }
    return until ? (until() ? 'ok' : 'timeout') : 'ok';
  }

  // ---- the group: the wanderers looking for a group in town (what an offline player can invite), who level
  // with you; --full-group adds a tank and one more damage dealer
  const EXTRA = [['Hobb', 'bouncer'], ['Skiv', 'stocker']];
  function crew() {
    for (const o of G.others || []) if (!G.party.some(p => p.id === o.id)) G.invite(o);
    if (cfg.fullGroup) for (const [name, cls] of EXTRA) if (!G.party.some(p => p.name === name)) G.invite({ id: 'bot-' + name, name, cls, level: G.char.level });
    for (const p of G.party) p.level = G.char.level;
  }
  const allies = () => G.world.ents.filter(e => e.kind === 'ally');
  function freeNear(x, z, r = 2) {
    const ok = (px, pz) => !G.world.canStand || G.world.canStand(px, pz);
    for (let k = 0; k < 40; k++) { const a = k * 2.4, d = r + Math.floor(k / 8) * 0.8, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (ok(px, pz)) return [px, pz]; }
    return [x, z];
  }
  function moveGroup(x, z, r = 2) {
    const h = hero(); const [px, pz] = freeNear(x, z, r);
    h.x = px; h.z = pz; G.moveTo = null;
    allies().forEach((a, i) => { if (!a.alive) return; const [ax, az] = freeNear(px + Math.cos(i * 1.3) * 1.5, pz + Math.sin(i * 1.3) * 1.5, 0.6); a.x = ax; a.z = az; });
  }
  // come back to the zone fresh (the fallen get up, like walking back from the graveyard)
  function regroup() { if (G.mode === 'field') { const h = hero(); G.enter('field', { zone: G.zoneId, at: [h.x, h.z], fullHp: true }); } }

  // ---- gear and bag
  const score = it => (it?.type === 'gear' ? (it.level || 1) * (I.RARITY[it.rarity]?.budget || 1) + (it.dps || 0) * 0.3 : 0);
  function manageBag() {
    const bag = G.char.bag;
    for (let i = 0; i < bag.slots.length; i++) {
      const it = bag.slots[i];
      if (!it || it.type !== 'gear') continue;
      if (it.legendary) { G.equip(i); continue; }
      if ((it.reqLevel || 1) <= G.char.level && it.base) {
        const slots = I.fitsSlots(it).filter(s => D.canEquip(G.char.cls, it, s));
        const s = slots.sort((a, b) => score(G.char.equip[a]) - score(G.char.equip[b]))[0];
        if (s && score(it) > score(G.char.equip[s]) + 0.01) { const r = G.equip(i, s); if (r.ok) continue; }
      }
      if (wantSalvage()) continue;                                     // kept for the salvage step
      if (Bag.freeSlots(bag) < 8) bag.slots[i] = null;                 // junk (a player would vendor it)
    }
    for (let i = 0; i < bag.slots.length; i++) { const it = bag.slots[i]; if (it && it.type === 'mat' && Bag.freeSlots(bag) < 6 && !keepMat(it.id)) bag.slots[i] = null; }
    for (let i = 0; i < bag.slots.length; i++) { const it = bag.slots[i]; if (it && it.type === 'consumable' && Bag.freeSlots(bag) < 4) bag.slots[i] = null; }
    if (Bag.freeSlots(bag) < 3) { // too many goods: keep the dearest stacks
      const goods = bag.slots.map((it, i) => [it, i]).filter(([it]) => it?.type === 'good').sort((a, b) => D.fairPriceOf(a[0]) * a[0].qty - D.fairPriceOf(b[0]) * b[0].qty);
      for (const [, i] of goods.slice(0, 3)) bag.slots[i] = null;
    }
  }
  const cur = () => G.questLog().story.filter(s => { const l = Q.storyLine(s.id); return l && l.kind !== 'legendary' || B.legendaryLine === s.id; })[0] || null;
  const wantSalvage = () => cur()?.step.type === 'gather' && cur().step.profession === 'salvaging';
  const keepMat = id => { const s = cur()?.step; return !!s && (s.item === id || (s.type === 'sell_in_shop' && s.item === id)); };
  function loot() {
    const h = hero();
    for (const g of [...G.ground]) {
      if (dist(g, h) > 9 || Bag.freeSlots(G.char.bag) < 2) continue;
      const it = g.item;
      if (it.type === 'good' || keepMat(it.id) || (it.type === 'gear' && (score(it) > 0)) || (wantSalvage() && it.type !== 'mat')) G.pickup(g.id);
    }
    manageBag();
  }

  // ---- fighting
  function fight(want) {
    const h = hero(), w = G.world;
    if (!h || !h.alive) return null;
    if (B.heal && h.hp < h.maxHp * 0.4) { h.hp = h.maxHp; for (const a of allies()) if (a.alive) a.hp = a.maxHp; }
    const hostile = w.ents.filter(e => e.alive && e.kind === 'monster' && e.team !== h.team && !e.grubb);
    const onUs = hostile.filter(e => e.autoTarget != null && dist(e, h) < 22);
    let t = G.target && G.target.alive && G.target.team !== h.team && !G.target.grubb ? G.target : null;
    if (t && want && !want(t) && !onUs.includes(t)) t = null;
    const near = list => list.sort((a, b) => dist(a, h) - dist(b, h))[0] || null;
    // what is on us first: healers, then whatever is weakest (focus fire); else pull the nearest wanted monster
    const first = list => list.sort((a, b) => ((b.def?.abilities || []).includes('heal_other') ? 1 : 0) - ((a.def?.abilities || []).includes('heal_other') ? 1 : 0) || a.hp - b.hp)[0] || null;
    if (!t) t = first(onUs) || near(hostile.filter(e => !want || want(e)));
    if (!t) return null;
    const reach = Math.max(1.6, (h.basic?.range || 2.8) - 0.6);
    if (!onUs.length && G.mode === 'dungeon') {      // between pulls: catch your breath, then walk up to the next pack
      const hurt = [h, ...allies().filter(a => a.alive)].some(e => e.hp < e.maxHp * 0.85);
      if (hurt && (B.rest = (B.rest || 0) + 1) < 150) return null;
      B.rest = 0;
    }
    if (dist(t, h) > reach + 1.5) moveGroup(t.x, t.z, Math.min(reach, 2.2));
    if (G.target !== t) G.attack(t);
    if (B.lethal && t.hp > 0) A.hit(t.id, t.maxHp * 0.05 + 50);
    for (let i = 0; i < G.abilityList().length; i++) G.cast(i, true);
    return t;
  }

  // ---- travel
  const edges = z => (z === 'town' ? ['middling_wood'] : [...W.ZONE[z].neighbors.map(n => n.zone), ...(z === 'middling_wood' ? ['town'] : [])]);
  function route(from, to) {
    const prev = new Map([[from, null]]), q = [from];
    while (q.length) { const z = q.shift(); if (z === to) break; for (const n of edges(z)) if (!prev.has(n)) { prev.set(n, z); q.push(n); } }
    if (!prev.has(to)) return null;
    const out = []; for (let z = to; z !== from; z = prev.get(z)) out.unshift(z);
    return out;
  }
  const here = () => (G.mode === 'town' ? 'town' : G.mode === 'field' ? G.zoneId : null);
  function outdoors() {
    for (let k = 0; k < 4 && !here(); k++) {
      const exit = G.interactables().find(o => ['exit-shop', 'dexit', 'portal', 'leave'].includes(o.kind));
      if (!exit) { G.enter('town'); break; }
      G.interact(exit.id);
    }
    tidy();
  }
  function calm() { // quick travel needs you out of combat: step away to the plaza and wait it out
    if (!G.inCombat()) return true;
    const h = hero(); if (G.mode === 'field') { const p = Z.arrivalPoint(G.zone, null); moveGroup(p[0], p[1], 1); }
    sim(12, () => fight(), () => !G.inCombat());
    if (G.inCombat()) sim(20, () => fight(), () => !G.inCombat());
    return !G.inCombat();
  }
  // everyone invited is standing here (a member invited after you arrived shows up when you come back in)
  function muster() { crew(); if (G.mode === 'field' && allies().length < G.party.length - 1 && !G.inCombat()) regroup(); }
  function go(zone) {
    outdoors();
    if (here() === zone) { muster(); return true; }
    const r = route(here(), zone);
    if (!r) return false;
    for (const z of r) {
      calm();
      let ok = G.travel(z).ok;
      if (!ok) { regroup(); ok = G.travel(z).ok; }
      if (!ok) return false;
      B.stats.travel++; tidy();
    }
    crew();
    return here() === zone;
  }
  function standBy(o) { const h = hero(); const [x, z] = freeNear(o.x, o.z, 1.2); h.x = x; h.z = z; G.moveTo = null; }
  function use(pred) { const o = G.interactables().find(pred); if (!o) return false; standBy(o); const ok = G.interact(o.id); tidy(); return ok; }

  // ---- leveling
  function grindZone(level) {
    const reach = W.levelingZones(G.char.race, level);
    const fits = z => W.ZONE[z].levels[0] <= level && level <= W.ZONE[z].levels[1] && W.MONSTERS.some(m => m.zone === z && m.rank === 'normal');
    const all = [...reach.filter(fits), ...W.ZONES.map(z => z.id).filter(fits)];
    // the zone whose monsters sit closest to this level
    const fitness = z => { const ms = W.MONSTERS.filter(m => m.zone === z && m.rank === 'normal'); return Math.min(...ms.map(m => (level < m.levels[0] ? m.levels[0] - level : level > m.levels[1] ? (level - m.levels[1]) * 1.5 : 0))); };
    return all.sort((a, b) => fitness(a) - fitness(b) || (route(here() || 'town', a)?.length ?? 99) - (route(here() || 'town', b)?.length ?? 99))[0] || W.RACE[G.char.race].startZone;
  }
  const worthXp = e => !e.champion && !e.boss && !e.worldBoss && e.level - G.char.level > (G.char.level <= 5 ? -4 : -5) && e.level <= G.char.level + 2;
  // Fields are 1.28 km and only the camps near a player are spawned (js/stream.js), with levels low by the plaza and
  // the roads and rising into the wilds (zone.js), so the exit you arrive by is often ringed by the zone's top level.
  // When nothing awake is worth fighting, walk over to the nearest sleeping camp that is (a camp is skipped for two
  // minutes after a visit, so a cleared one waiting on its respawn timers is not visited again and again).
  const campHops = new Map();
  const asEnt = (cp, m) => ({ kind: 'monster', alive: true, monId: m.def, def: W.monsterById(m.def) || {}, level: m.level, champion: !!(cp.champion || m.champion) });
  function hopToCamp(want) {
    if (G.mode !== 'field' || !G.zone?.camps) return false;
    const h = hero();
    const cp = G.zone.camps.filter(c => !c.water && (G.time - (campHops.get(c.id) ?? -1e9)) > 120 && !(G.stream?.isAwake(c)) && c.members.some(m => want(asEnt(c, m))))
      .sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0];
    if (!cp) return false;
    campHops.set(cp.id, G.time);
    const d = Math.hypot(cp.x - h.x, cp.z - h.z) || 1;     // stop short of the camp and let fight() pull it
    moveGroup(cp.x + (h.x - cp.x) / d * 14, cp.z + (h.z - cp.z) / d * 14, 1);
    return true;
  }
  function grind(secs, until, want = worthXp) {
    const r = sim(secs, () => {
      const t = fight(want);
      if (!t && (G.time % 3) < 0.25) { // nothing left that is worth it here: go to a camp that is, or wait for respawns
        if (allies().some(a => !a.alive)) regroup();
        else if (!G.world.ents.some(e => e.alive && e.kind === 'monster' && want(e))) hopToCamp(want);
      }
      loot();
    }, until);
    return r;
  }
  function levelTo(n) {
    if (G.char.level >= n) return true;
    if (cfg.levelAssist) { log('assist', `level-assist: ${G.char.level} -> ${n}`); B.assists.push({ what: 'level', from: G.char.level, to: n }); A.setLevel(n); crew(); sim(0.3); return true; }
    let guard = 0;
    while (G.char.level < n && guard++ < 400) {
      const z = grindZone(G.char.level);
      if (here() !== z && !go(z)) return false;
      crew();
      const l0 = G.char.level, x0 = G.char.xp;
      const r = grind(240, () => G.char.level > l0);
      if (r === 'died') { go(z); continue; }
      if (G.char.level === l0 && G.char.xp === x0) { // nothing to kill here now: come back fresh
        regroup(); const r2 = grind(120, () => G.char.xp > x0);
        if (r2 !== 'died' && G.char.xp === x0) return false;
      }
      if (B.outOfTime()) return false;
      keepShop();
    }
    sim(0.3);                      // the story notices the new level on the next frame
    return G.char.level >= n;
  }

  // ---- the shop
  function shopCell(cx, cz) { return [cx + 0.5 - G.shop.w / 2, cz + 0.5 - G.shop.d / 2]; }
  // A new character has no store (docs/MASSIVE-WORLD.md section 5): rent the cheapest market stall in Brindlemarket
  // once there is gold for a few days, and buy a small shop (moving the store in) once there is plenty.
  async function ensureStore() {
    // Auntie Brindle's stall is a server call: a player walks for seconds before needing it, the bot asks in the same tick
    const rc = G.char.quests.story.main_a1_root_cellar;
    if (rc && !rc.done && rc.step === 1) for (let k = 0; k < 100 && G.store?.tier === 'studio'; k++) await new Promise(r => setTimeout(r, 20));
    if (G.store && G.store.tier !== 'stall') return true;
    const props = async () => { await G.loadProps('brindlemarket'); return [...G.props.values()].filter(p => p.city === 'brindlemarket' && p.mode === 'city'); };
    if (!G.store && G.char.gold >= 150) {
      const stall = (await props()).filter(p => p.tier === 'stall' && p.for_rent).sort((a, b) => a.rent - b.rent)[0];
      if (stall && (await G.property.rent(stall.id)).ok) B.stats.rented = stall.id;
    }
    if (G.store?.tier === 'stall' && G.char.gold >= 60000 && (cfg.buyMidStory || G.char.quests.story.main_a5_spare_key?.done)) {   // once the main story is done: the move changes the store's pacing, and the Act 5 fights are tight
      const small = (await props()).filter(p => p.tier === 'small' && p.for_sale).sort((a, b) => a.sale_price - b.sale_price)[0];
      if (small && G.char.gold >= small.sale_price * 3 && (await G.property.buy(small.id)).ok && (await G.property.moveHere(small.id)).ok) B.stats.bought_building = small.id;
    }
    return !!G.store;
  }
  function enterShop() {
    outdoors();
    if (G.mode === 'field' && !G.zone.npcs.some(n => n.kind === 'store')) go('town');
    return use(o => o.kind === 'store') && G.mode === 'shop';
  }
  function stockShelves(only) {
    let n = 0;
    for (const f of G.shop.fixtures) for (let si = 0; si < f.slots.length; si++) {
      if (f.slots[si].item) continue;
      const bi = G.char.bag.slots.findIndex(it => it && (it.type === 'good' || it.type === 'mat') && (!only || only(it)) && D.fixtureAccepts(f.type, it));
      if (bi < 0) continue;
      const it = G.char.bag.slots[bi];
      if (G.stock(f.id, si, bi, Math.max(1, Math.round(D.fairPriceOf(it)))).ok) n++;
    }
    return n;
  }
  // Buy a fixture (data.js FIXTURES price) and put it down on the free spot nearest the door, keeping reserve gold.
  function buyFixture(type, reserve = 0) {
    const s = G.shop, cost = D.FIXTURES[type].cost;
    if (G.char.gold < cost + reserve) return false;
    const spots = [];
    for (let z = 1; z < s.d - 2; z++) for (let x = 1; x < s.w - 1; x++) spots.push([x, z, Math.abs(x + 1 - s.door) + (s.d - z)]);
    spots.sort((a, b) => a[2] - b[2]);
    for (const [x, z] of spots) if (Shop.canPlace(s, type, x, z, 0).ok) { const r = G.placeFixture(type, x, z, 0); if (r?.ok) { B.stats.fixtures_bought = (B.stats.fixtures_bought || 0) + 1; return true; } return false; }
    return false;
  }
  const stocked = () => G.shop.fixtures.reduce((s, f) => s + f.slots.reduce((a, sl) => a + (sl.item ? sl.item.qty || 1 : 0), 0), 0);
  const sellable = only => G.char.bag.slots.filter(it => it && (it.type === 'good' || it.type === 'mat') && (!only || only(it))).reduce((s, it) => s + (it.qty || 1), 0);
  // A store starts with one shelf and the till: buy a second shelf once there is gold, more as the stock outgrows
  // them (up to four), by the door, and stock them.
  function growShop(only) {
    const freeSlots = () => G.shop.fixtures.reduce((n, f) => n + f.slots.filter(sl => !sl.item).length, 0);
    const shelves = () => G.shop.fixtures.filter(f => f.type === 'fix_shelf').length;
    while ((shelves() < 2 || freeSlots() < 4) && shelves() < 4 && buyFixture('fix_shelf', 250)) stockShelves(only);
  }
  // drop by the shop when the bag is heavy with goods: restock, keep the doors open, hire a cashier when there is gold
  function keepShop(force = false) {
    const goods = G.char.bag.slots.filter(it => it?.type === 'good').length;
    if (!force && (goods < 9 || G.inCombat())) return;
    const back = here();
    if (!enterShop()) return;
    stockShelves(it => it.type === 'good' && !keepMat(it.id));
    if (!G.shop.open) G.setOpen(true);
    if (!G.shop.cashier && G.char.gold >= 160) G.hire('pim');
    growShop(it => it.type === 'good' && !keepMat(it.id));
    outdoors();
    if (back && back !== here()) go(back);
  }

  // ---- story steps. Each returns true when the step moved on, false when the bot could not do it.
  const stepState = () => { const c = cur(); return c ? `${c.id}:${c.stepNo}:${c.count}` : 'none'; };
  const moved = s0 => stepState() !== s0;
  function npcZone(npc) { if (npc === 'npc_grubb') return 'middling_wood'; const s = Z.storyNpcSpot(npc); return s ? s[0] : null; }
  function talk(npc) {
    const zone = npcZone(npc);
    if (!zone) return false;
    if (!go(zone)) return false;
    if (npc === 'npc_grubb') {     // Grubb is talked to where it walks, once the fight (if any) has calmed
      for (let k = 0; k < 6; k++) { if (use(o => o.npc === 'npc_grubb')) return true; sim(15, () => fight()); }
      return false;
    }
    return use(o => o.npc === npc);
  }
  function kill(step, c) {
    const id = step.target.replace(/^mon_/, ''), def = W.monsterById(id);
    if (!def) return false;
    const zones = [def.zone, ...(def.alsoIn || [])].filter(z => W.ZONE[z]);
    const z = zones.includes(here()) ? here() : zones.sort((a, b) => (route(here() || 'town', a)?.length ?? 99) - (route(here() || 'town', b)?.length ?? 99))[0];
    if (!z || !go(z)) return false;
    const s0 = c.id + ':' + c.stepNo;
    const same = () => { const x = cur(); return x && x.id + ':' + x.stepNo === s0; };
    for (let round = 0; round < 40 && same(); round++) {
      const r = grind(120, () => !same(), e => e.monId === id);
      if (r === 'died') { if (!go(z)) return false; continue; }
      if (same() && !G.world.ents.some(e => e.alive && e.monId === id)) {
        // none awake: walk to a camp of them (fields are 1.28 km and only camps near a player are spawned), nearest first, a different one each round
        const camps = G.zone.camps.filter(cp => cp.members.some(m => m.def === id)).sort((a, b) => Math.hypot(a.x - G.hero.x, a.z - G.hero.z) - Math.hypot(b.x - G.hero.x, b.z - G.hero.z));
        const p = camps.length ? [camps[round % Math.min(3, camps.length)].x, camps[round % Math.min(3, camps.length)].z] : Z.arrivalPoint(G.zone, null);
        moveGroup(p[0], p[1], 1); sim(50, () => { fight(); loot(); }); regroup();
      }
      if (B.outOfTime()) return false;
    }
    return !same();
  }
  function gather(step, c) {
    const s0 = c.id + ':' + c.stepNo, same = () => { const x = cur(); return x && x.id + ':' + x.stepNo === s0; };
    const prof = step.profession;
    if (!G.char.prof.known.includes(prof)) G.learnSecondary(prof);
    if (prof === 'salvaging') {
      // Pick apart what the bag holds that this salvager can (tier by skill), then go and loot more. Receipt
      // scraps come out of the Shrunken's grey lint at any skill; anything else needs real salvage, and a new
      // salvager can only take tier-1 things apart, so the bot farms a starting zone for those.
      const scraps = step.item === 'mat_receipt_scraps';
      const can = it => it && ((scraps && it.id === 'grey_lint') || (it.type === 'gear' && it.base && (G.char.prof.secondary.salvaging || 0) >= I.gatherSkill(I.tierOf(it.level)) && !it.legendary && score(it) <= score(G.char.equip[it.slot] || null) + 100 && !Object.values(G.char.equip).includes(it))
        || (it.type === 'good' && I.GOOD_REAGENTS[it.id] && (G.char.prof.secondary.salvaging || 0) >= I.gatherSkill(I.MATERIALS[I.GOOD_REAGENTS[it.id]].tier)));
      B.salvaging = true;
      try {
        for (let round = 0; round < 60 && same(); round++) {
          for (let i = 0; i < G.char.bag.slots.length && same(); i++) { while (same() && can(G.char.bag.slots[i]) && G.salvage(i).ok) B.stats.gathered++; }
          if (!same()) break;
          for (let i = 0; i < G.char.bag.slots.length; i++) if (G.char.bag.slots[i]?.type === 'mat' && Bag.freeSlots(G.char.bag) < 10) G.char.bag.slots[i] = null;
          const farm = scraps ? (W.ZONE[here()] && W.MONSTERS.some(m => m.family === 'shrunken' && (m.zone === here() || (m.alsoIn || []).includes(here()))) ? here() : 'middling_wood') : W.RACE[G.char.race].startZone;
          if (!go(farm)) return false;
          const r = grind(120, () => G.char.bag.slots.filter(can).length >= 4 || Bag.freeSlots(G.char.bag) < 3, e => (scraps ? e.def.family === 'shrunken' : !e.champion));
          if (r !== 'died' && !G.world.ents.some(e => e.alive && e.kind === 'monster' && !e.champion)) regroup();
          if (B.outOfTime()) return false;
        }
      } finally { B.salvaging = false; }
      return !same();
    }
    const isGood = !!D.GOODS[step.item], story = !!S.STORY_ITEMS[step.item];
    // where: a zone whose nodes (or monsters, for goods and hides) give it; story materials come with any pick
    const zoneHas = z => { const zz = W.ZONE[z]; return story ? (prof === 'skinning' ? zz.gather.skins.length : (prof === 'mining' ? zz.gather.ore : zz.gather.herbs).some(m => I.MATERIALS[m].tier === 1)) : isGood ? zz.goods.includes(step.item) : prof === 'skinning' ? zz.gather.skins.includes(step.item) : [...zz.gather.herbs, ...zz.gather.ore].includes(step.item) || (I.MATERIALS[step.item]?.use === 'wood' && zz.gather.herbs.some(m => I.MATERIALS[m].tier === I.MATERIALS[step.item].tier)); };
    const zs = W.ZONES.map(z => z.id).filter(zoneHas).sort((a, b) => (route(here() || 'town', a)?.length ?? 99) - (route(here() || 'town', b)?.length ?? 99));
    const z = W.ZONE[here()] && zoneHas(here()) ? here() : zs[0];
    if (!z || !go(z)) return false;
    for (let round = 0; round < 60 && same(); round++) {
      if (isGood || prof === 'skinning') {
        const drops = e => e.kind === 'monster' && (isGood ? (e.def.goods || []).includes(step.item) : !!e.def.skin && (story || e.def.skin === step.item));
        const r = grind(60, () => !same() || (prof === 'skinning' && G.corpses.length > 0), drops);
        if (r === 'died') { go(z); continue; }
        if (prof === 'skinning') for (const cp of [...G.corpses]) { if (!same()) break; if (G.skin(cp.id).ok) B.stats.gathered++; }
        if (same() && !G.world.ents.some(e => e.alive && drops(e))) { sim(50, () => { fight(); loot(); }); regroup(); }
      } else {
        const nodes = G.zone.nodes.filter(n => n.prof === prof && G.nodeReady(n) && (story ? n.tier === 1 || (G.char.prof.secondary[prof] || 0) >= I.gatherSkill(n.tier) : n.mat === step.item))
          .sort((a, b) => (b.mat === step.item) - (a.mat === step.item) || dist(a, hero()) - dist(b, hero()));
        if (!nodes.length) { sim(30, () => { fight(); loot(); }); continue; }
        const n = nodes[0]; moveGroup(n.x, n.z, 1);
        sim(1.5, () => fight());
        const got = G.gather(n.id);
        if (got.chopping) sim(3, () => { if (!G.hero.chopping) fight(); });      // a tree takes a few swings
        if (got.ok && !G.nodeReady(n)) B.stats.gathered++;
        sim(1, () => { fight(); loot(); });
      }
      if (B.outOfTime()) return false;
    }
    return !same();
  }
  function sell(step, c) {
    const s0 = c.id + ':' + c.stepNo, same = () => { const x = cur(); return x && x.id + ':' + x.stepNo === s0; };
    const only = step.item && !/any$/.test(step.item) ? it => it.id === step.item : it => it.type === 'good';
    if (!G.store && step.orVendor) {   // the race intros: no store yet, so sell to the capital's pawnbroker (quests.js orVendor)
      for (let round = 0; round < 12 && same(); round++) {
        const sellable = () => G.char.bag.slots.map((it, i) => [it, i]).filter(([it, i]) => it && only(it) && !G.char.bag.protected.includes(i));
        if (sellable().length) { outdoors(); go(W.RACE[G.char.race].startZone); if (use(o => o.kind === 'vendor') || G.nearVendor()) for (const [, i] of sellable()) { if (!same()) break; G.sellToVendor(i); } }
        if (!same()) break;
        if (!go(grindZone(G.char.level))) return false;
        grind(240, () => sellable().length >= 5);
      }
      return !same();
    }
    if (!G.store) {   // no store yet (a new character starts with 60g and none): earn the stall's rent, ensureStore rents it next step
      if (!go(grindZone(G.char.level))) return false;
      grind(900, () => G.char.gold >= 150);
      return G.char.gold >= 150;
    }
    for (let round = 0; round < 60 && same(); round++) {
      const left = Q.stepCount(step) - (cur()?.count || 0);
      const have = sellable(only) + (step.gold ? 0 : stocked());
      // stock what there is and run the till; when the shelves and the bag run dry, go and get more
      if (sellable(only) > 0 || stocked() > 0) {
        if (!enterShop()) return false;
        stockShelves(only);
        if (step.returns && !G.shop.returnsDesk) G.setReturnsDesk(true);
        if (step.noGuard && Shop.hasGuard(G.shop)) G.fire('guard');
        if (!G.shop.open) G.setOpen(true);
        if (!G.shop.cashier && G.char.gold >= 160) G.hire('pim');
        growShop(only);
        if (step.minStaff && Shop.staffCount(G.shop) < step.minStaff) {
          for (const role of ['barker', 'janitor', 'stocker']) {
            if (!Shop.staffOf(G.shop, role)) G.hire(role);
            if (Shop.staffCount(G.shop) >= step.minStaff) break;
          }
        }
        const co = Shop.checkouts(G.shop)[0], ac = co && Shop.accessCell(G.shop, co);
        if (ac) { const [x, z] = shopCell(ac[0], ac[1]); hero().x = x; hero().z = z; }
        const n0 = G.shop.sales.length;
        sim(240, null, () => !same() || stocked() === 0);
        B.stats.sold += G.shop.sales.length - n0;
        outdoors();
        if (!same()) break;
      }
      if (B.outOfTime()) return false;
      // more stock: the monsters of a zone at our level drop goods (or the one good the step names)
      const need = step.item && !/any$/.test(step.item) ? step.item : null;
      const zone = need ? (D.GOODS[need] ? W.ZONES.map(z => z.id).filter(z => W.ZONE[z].goods.includes(need)) : W.ZONES.map(z => z.id).filter(z => W.ZONE[z].gather.skins.includes(need) || [...W.ZONE[z].gather.herbs, ...W.ZONE[z].gather.ore].includes(need)))
        .sort((a, b) => (route(here() || 'town', a)?.length ?? 99) - (route(here() || 'town', b)?.length ?? 99))[0] : grindZone(G.char.level);
      if (!zone || !go(zone)) return false;
      const target = Math.min(40, Math.max(6, step.gold ? 30 : left + 2));
      if (need && !D.GOODS[need]) { // a material: skin or gather it
        const fake = { ...step, type: 'gather', item: need, profession: I.MATERIALS[need].source };
        if (!G.char.prof.known.includes(fake.profession)) G.learnSecondary(fake.profession);
        const r = grind(120, () => sellable(only) >= target || G.corpses.length > 2, e => !!e.def.skin);
        for (const cp of [...G.corpses]) G.skin(cp.id);
        if (r === 'died') continue;
      } else {
        const r = grind(180, () => sellable(only) >= target || Bag.freeSlots(G.char.bag) < 3, e => (need ? (e.def.goods || []).includes(need) : (e.def.goods || []).length > 0 && worthXp(e)));
        if (r === 'died') continue;
        if (!G.world.ents.some(e => e.alive && e.kind === 'monster' && !e.champion)) regroup();
      }
    }
    return !same();
  }
  async function buy(step, c) {
    const s0 = c.id + ':' + c.stepNo, same = () => { const x = cur(); return x && x.id + ':' + x.stepNo === s0; };
    const fits = it => (step.item === 'alchemist_any' ? it.type === 'consumable' : step.item === 'goods_any' ? it.type === 'good' : step.item === 'gear_any' ? it.type === 'gear'
      : step.item === 'tailor_any' ? it.type === 'gear' && it.armorType === 'cloth' && it.crafted : !step.item || step.item === 'any' ? true : it.id === step.item);
    for (let round = 0; round < 6 && same(); round++) {
      if (!go('town')) return false;
      await new Promise(r => setTimeout(r, 60));          // the street's listings come back from the (offline) server
      const seen = new Set();
      for (const n of [...G.neighbors]) {
        if (!same()) break;
        if (!n.plotId || !(await G.property.visit(n.plotId)) || G.mode !== 'visit') continue;
        for (const l of Shop.listings(G.visit.shop)) {
          if (!same()) break;
          if (step.sellerMaxLevel && (G.visit.shop.ownerLevel ?? n.ownerLevel ?? Infinity) > step.sellerMaxLevel) continue;
          if (step.listedDays && !(G.visit.shop.fixtures.find(f => f.id === l.fixId)?.slots[l.slot]?.listedDays > step.listedDays)) continue;
          if (!fits(l.item) || (step.overFairPct && !(l.price >= D.fairPriceOf(l.item) * (l.item.type === 'gear' ? 1 : l.item.qty || 1) * step.overFairPct / 100))) continue;
          if (step.distinctSellers && seen.has(n.ownerId)) break;
          if (G.char.gold < l.price) { B.needGold = l.price; continue; }
          const r = await G.buy(l.listingId);
          if (r.ok) { B.stats.bought++; seen.add(n.ownerId); manageBag(); }
        }
        outdoors();
      }
      if (same() && B.needGold) { // not enough gold: earn some and come back
        const want = B.needGold + 20; B.needGold = 0;
        if (!go(grindZone(G.char.level))) return false;
        grind(240, () => G.char.gold >= want);
      }
      if (B.outOfTime()) return false;
    }
    if (same() && step.fallbackBoss) return worldBoss({ boss: step.fallbackBoss }, c);
    return !same();
  }
  // A fight with a goal. Two plain tries; if the group loses both, it levels once more and tries again (up to
  // --over-level levels over); then, unless --no-assist, once with the bot healing its group and once with its
  // hits made lethal as well. What it took is reported.
  function attempt(name, setup, play, won) {
    const once = (heal, lethal) => { B.heal = heal; B.lethal = lethal; let r = 'could not get there'; if (setup()) r = play(); B.heal = B.lethal = false; return won() ? null : r; };
    const l0 = (B.firstTry[name] ||= G.char.level);       // remembered across the bot's time slices
    for (let over = 0; ; over++) {
      for (let k = 0; k < 2; k++) {
        const r = once(false, false);
        if (r === null) { if (G.char.level > l0) { B.notes.push(`${name}: lost at level ${l0}, won at ${G.char.level}`); log('note', `${name}: won at level ${G.char.level} (lost at ${l0})`); } return true; }
        log('retry', `${name}: ${r} (level ${G.char.level}, group of ${G.party.length}, wear ${(G.char.wear || 0).toFixed(2)}, ${G.char.gold}g)`);
        if (B.outOfTime()) return false;
      }
      if (cfg.levelAssist || G.char.level >= W.MAX_LEVEL || over >= cfg.overLevel) break;
      if (!levelTo(G.char.level + 1)) { log('note', `${name}: could not level to ${G.char.level + 1} (${G.mode} ${G.zoneId}, ${G.world?.ents.filter(e => e.alive && e.kind === 'monster').length} monsters awake: ${G.world?.ents.filter(e => e.alive && e.kind === 'monster').map(e => `${e.monId} L${e.level}${e.champion ? 'c' : ''} ${Math.round(dist(e, hero()))}m ${worthXp(e) ? 'xp' : '-'}`).join(', ')}; hero at ${Math.round(hero().x)},${Math.round(hero().z)})`); return false; }
    }
    if (!cfg.assist) return false;
    for (const [heal, lethal] of [[true, false], [true, true]]) {
      const r = once(heal, lethal);
      if (r === null) { B.assists.push({ what: name, heal, lethal, level: G.char.level }); log('assist', `${name}: won only with ${lethal ? 'healing and lethal hits' : 'healing'} at level ${G.char.level}`); return true; }
      log('retry', `${name}: ${r} (with ${lethal ? 'healing and lethal hits' : 'healing'})`);
    }
    return false;
  }
  // Kills wear the leader's kit (200 to worn out, economy.js ECON.repair) and worn-out gear gives half its bonus:
  // before a dungeon or a world boss, mend it at the town vendor once it is half worn (repairs cost by wear, so
  // mending early costs nothing extra; the original world-boss mend waited for worn-out and a death could tip it over).
  function mend() {
    if (!(G.char.wear >= 0.5) || G.char.gold < G.repairCost() || !go('town')) return false;
    const vendor = G.interactables().find(o => o.kind === 'vendor');
    if (!vendor) return false;
    standBy(vendor);
    const repair = G.repair();
    if (repair.ok) log('note', 'Gear repaired for ' + repair.cost + 'g');
    return repair.ok;
  }
  function dungeon(step, c) {
    const s0 = c.id + ':' + c.stepNo, same = () => { const x = cur(); return x && x.id + ':' + x.stepNo === s0; };
    const did = step.dungeon, overtime = step.mode === 'overtime';
    const zone = did === 'dun_root_cellar' ? 'town' : W.DUNGEON[did].entrances[0];
    return attempt(`${W.DUNGEON[did].name}${overtime ? ' (Overtime)' : ''}`, () => {
      mend();
      if (!go(zone)) return false;
      crew();
      const ok = use(o => (overtime ? o.kind === 'overtime' && o.dungeon === did : (o.kind === 'dungeon' && o.dungeon === did) || (did === 'dun_root_cellar' && o.kind === 'cellar')));
      return ok && G.mode === 'dungeon';
    }, () => {
      const total = G.world.ents.filter(e => e.kind === 'monster').length, w = G.world;
      const r = sim(1500, () => { fight(); loot(); }, () => !same() || G.dungeonCleared || G.mode !== 'dungeon');
      if (r !== 'died') return r;
      // how far it got (the world it died in is still in hand)
      const left = w.ents.filter(e => e.kind === 'monster' && e.alive && !e.summoned), boss = left.filter(e => e.dungeonBoss).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      return `wiped with ${total - left.length} of ${total} monsters down${boss && boss.hp < boss.maxHp ? `, ${boss.name} at ${Math.round(100 * boss.hp / boss.maxHp)}%${boss.hardEnraged ? ' (enrage timer ran out)' : ''}` : ''}`;
    }, () => !same());
  }
  // The whole encounter in one go (the story's Grubb step, the Repossessor step and the talk with Grubb all
  // finish inside it): bring Grubb to half, then kill the Repossessors dragging Other Rock away.
  function twoRocks() {
    return attempt('Grubb at the Two Rocks', () => { if (!go('middling_wood')) return false; crew(); regroup(); return !!G.grubb(); }, () => {
      const r = sim(1500, () => {
        const h = hero(), g = G.grubb(), repos = G.repossessors();
        if (B.heal && h.hp < h.maxHp * 0.4) { h.hp = h.maxHp; for (const a of allies()) if (a.alive) a.hp = a.maxHp; }
        if (G.enc.phase === 2 && repos.length) { // the ones chained to Other Rock first
          const t = repos.sort((a, b) => (b.holding ? 1 : 0) - (a.holding ? 1 : 0) || dist(a, h) - dist(b, h))[0];
          if (dist(t, h) > 3) moveGroup(t.x, t.z, 1.6);
          if (G.target !== t) G.attack(t);
          if (B.lethal) A.hit(t.id, t.maxHp * 0.2);
        } else if (g && G.enc.phase === 1) {
          if (dist(g, h) > 4.5) { const off = freeNear(g.x, g.z + 3, 0.5); h.x = off[0]; h.z = off[1]; allies().forEach((a, i) => { if (a.alive && dist(a, g) > 7) { a.x = g.x + (i - 2) * 1.2; a.z = g.z + 3.5; } }); }
          if (G.target !== g) { G.target = g; h.autoTarget = g.id; }
          if (B.lethal) A.hit(g.id, g.maxHp * 0.02);
        }
        for (let i = 0; i < G.abilityList().length; i++) G.cast(i, true);
      }, () => (G.enc?.wins || 0) > 0);
      return r === 'died' ? 'wiped' : r;
    }, () => (G.enc?.wins || 0) > 0);
  }
  const clearedBosses = [];
  function worldBoss(step, c) {
    if (step.boss === 'boss_grubb') return twoRocks();
    // Only a new on-kill respawn timer counts for a free hunt. A quest kill may still be cooling down.
    const previous = G.wbDown[step.boss] || 0;
    const same = () => {
      if (!c) return (G.wbDown[step.boss] || 0) <= previous;
      const x = cur();
      return x && x.id === c.id && x.stepNo === c.stepNo;
    };
    const zone = W.WORLD_BOSS_ZONES[step.boss];
    return attempt(W.WORLD_BOSS_MONSTERS[step.boss]?.name || step.boss, () => {
      mend();
      if (here() === zone) regroup(); else if (!go(zone)) return false;
      crew(); regroup();
      for (let k = 0; k < 8 && !G.world.ents.some(e => e.worldBoss === step.boss && e.alive); k++) { const p = Z.arrivalPoint(G.zone, null); moveGroup(p[0], p[1], 1); sim(40, () => fight()); regroup(); }
      return G.world.ents.some(e => e.worldBoss === step.boss && e.alive);
    }, () => {
      const w = G.world, r = sim(900, () => { fight(e => e.worldBoss === step.boss || e.summoned); loot(); }, () => !same());
      if (r !== 'died') return r;
      const boss = w.ents.find(e => e.worldBoss === step.boss), adds = w.ents.filter(e => e.alive && e.kind === 'monster' && !e.worldBoss && e.autoTarget != null);
      return `wiped${boss ? `, ${boss.name} at ${Math.round(100 * Math.max(0, boss.hp) / boss.maxHp)}%` : ''}${adds.length ? `, ${adds.length} other monsters in the fight (${[...new Set(adds.map(e => e.monId))].join(', ')})` : ''}`;
    }, () => !same());
  }
  function craftOrder(step, c) {
    const s0 = c.id + ':' + c.stepNo, same = () => { const x = cur(); return x && x.id + ':' + x.stepNo === s0; };
    for (let k = 0; k < 400 && same(); k++) {
      const r = G.craftOrder(c.id);
      if (!r.ok) { if (r.reason !== 'gold') return false; if (!go(grindZone(G.char.level))) return false; grind(300, () => G.char.gold >= 2000); }
      if (B.outOfTime()) return false;
    }
    return !same();
  }

  B.outOfTime = () => performance.now() - B.sliceStart > B.sliceMs;
  // one step of the story. Returns false when the bot is stuck on it.
  async function advance() {
    if (!(G.others || []).length) sim(0.5);       // the wanderers looking for a group show up on the first frames
    // XP can arrive on the last tick of a grind. The game opens the new chapter on the next tick.
    if (G.char.level !== G.storyLevel) tick();
    muster(); tidy(); manageBag();
    const c = cur();
    if (!c) {
      const goal = B.legendaryLine || cfg.until || 'main_a5_spare_key';
      if (G.char.quests.story[goal]?.done) return 'done';
      B.stuck = { line: goal, why: 'no active step before the requested questline finished' };
      return 'stuck';
    }
    const step = c.step, s0 = stepState();
    await ensureStore();
    let ok = false;
    try {
      switch (step.type) {
        case 'level': ok = levelTo(c.n); break;
        case 'talk': ok = talk(step.npc); break;
        case 'deliver': ok = talk(step.to); break;
        case 'kill': ok = step.phase ? twoRocks() : kill(step, c); break;
        case 'gather': ok = gather(step, c); break;
        case 'sell_in_shop': ok = sell(step, c); break;
        case 'buy_from_player': ok = await buy(step, c); break;
        case 'dungeon': ok = dungeon(step, c); break;
        case 'world_boss': ok = worldBoss(step, c); break;
        case 'craft_order': ok = craftOrder(step, c); break;
        default: ok = false;
      }
    } catch (e) { B.stuck = { line: c.id, step: step.id, type: step.type, text: step.text, why: 'bot error: ' + (e?.stack || e) }; return 'stuck'; }
    tidy();
    if (moved(s0)) {
      const done = !G.char.quests.story[c.id] || G.char.quests.story[c.id].done || step.type === 'level';
      if (step.type !== 'level') { B.steps.push(`${c.id} ${step.id}`); log('step', `${c.title} ${c.stepNo}/${c.steps} ${step.type}: ${step.text.slice(0, 70)}`); }
      if (G.char.quests.story[c.id]?.done) { B.lines.push(c.id); log('line', `${c.title} complete`, { gold: G.char.gold }); if (cfg.until === c.id) return 'done'; }
      B.tries = 0;
      return 'moved';
    }
    if (B.outOfTime()) return 'slice';
    B.tries = (B.tries || 0) + 1;
    if (B.tries < 3 && ok !== false) return 'moved';
    B.stuck = { line: c.id, title: c.title, step: step.id, stepNo: c.stepNo, type: step.type, text: step.text, count: `${cur()?.count}/${cur()?.n}`, level: G.char.level, gold: G.char.gold, mode: G.mode, zone: G.zoneId,
      why: ok === false ? 'the bot found no way to do this step' : 'the step did not advance', log: G.log.slice(-8).map(l => l.msg) };
    return 'stuck';
  }
  B.run = async ms => {
    B.sliceStart = performance.now(); B.sliceMs = ms; B.events = [];
    while (!B.done && !B.stuck && !B.outOfTime()) {
      const r = await advance();
      if (r === 'done') {
        if (cfg.legendary && !B.legendaryLine && G.char.level >= 25) { // the class chain: accept it from its giver
          const offer = G.storyOffers().find(l => l.class === G.char.cls) || null;
          if (offer && talk(Q.offerNpc(offer)) !== false) { const npc = Q.offerNpc(offer); go(npcZone(npc)); const o = G.interactables().find(x => x.npc === npc); if (o) { standBy(o); G.talkTo(npc); } if (G.acceptStory(offer.id).ok) { B.legendaryLine = offer.id; log('line', `accepted ${offer.title}`); tidy(); continue; } }
          if (!B.legendaryLine) { B.stuck = { line: 'legendary', why: 'no legendary chain was offered' }; break; }
        }
        if (cfg.worldBosses) {
          const boss = Object.keys(W.WORLD_BOSS_MONSTERS).find(id => !clearedBosses.includes(id));
          if (boss) {
            if (G.char.level < W.MAX_LEVEL || !worldBoss({ boss })) {
              if (B.outOfTime()) break;
              B.stuck = { line: 'world_bosses', step: boss, type: 'world_boss', why: 'no confirmed kill' };
              break;
            }
            clearedBosses.push(boss);
            log('line', 'World boss defeated: ' + W.WORLD_BOSS_MONSTERS[boss].name);
            continue;
          }
        }
        B.done = true;
      }
    }
    const c = cur();
    return { done: B.done, stuck: B.stuck, events: B.events, level: G.char.level, gold: G.char.gold, sim: Math.round(G.time), deaths: B.deaths, kills: G.char.kills, at: c ? `${c.id} ${c.stepNo}/${c.steps} ${c.step.type} ${c.count}/${c.n}` : 'story finished',
      lines: B.lines, worldBosses: clearedBosses, assists: B.assists, notes: B.notes, party: G.party.map(p => `${p.name} (${p.cls})`), stats: B.stats, legendaries: G.char.flags.legendaries || [], gearLegendary: Object.values(G.char.equip).concat(G.char.bag.slots).filter(x => x?.legendary).map(x => x.name), titles: G.char.titles || [] };
  };
  return true;
}

// ---------------------------------------------------------------------------------------------------------
const report = { cfg, url, errors: [], warnings: 0, events: [], result: null };
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
let code = 0;
const t0 = Date.now();
try {
  const page = await (await browser.newContext({ viewport: { width: 480, height: 320 } })).newPage();
  page.on('pageerror', e => report.errors.push('pageerror: ' + String(e.message || e).slice(0, 500)));
  page.on('console', m => { const t = m.type(), s = m.text(); if (/GPU stall|swiftshader|WebGL/i.test(s)) return; if (t === 'error' && !/Failed to load resource: .*404/.test(s)) report.errors.push('console: ' + s.slice(0, 400)); else if (t === 'warning') report.warnings++; });
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await page.evaluate(async c => { localStorage.clear(); await window.__ad.newChar({ name: c.name, race: c.race, cls: c.cls, ruleset: 'pve' }); window.__ad.freeze(true); window.__ad.closeModals(); }, cfg);
  await page.evaluate(installBot, cfg);
  console.log(`playthrough: ${cfg.name}, ${cfg.race} ${cfg.cls}, seed ${cfg.seed}${cfg.levelAssist ? ', level-assist' : ', grinding its levels'}${cfg.assist ? '' : ', no fight assists'}`);
  let res = null;
  while (true) {
    res = await page.evaluate(ms => window.__bot.run(ms), 8000);
    for (const e of res.events) { report.events.push(e); if (e.kind !== 'step' || opt('verbose', false)) console.log(`  [L${String(e.lvl).padStart(2)} ${String(e.sim).padStart(6)}s] ${e.kind === 'line' ? '== ' : e.kind === 'assist' ? 'ASSIST ' : e.kind === 'retry' ? 'retry ' : e.kind === 'note' ? 'note ' : ''}${e.msg}`); }
    if (res.done || res.stuck) break;
    if ((Date.now() - t0) / 1000 > cfg.budget) { res.stuck = { why: `out of time (${cfg.budget} s wall clock)`, at: res.at }; break; }
    if (report.errors.length) { res.stuck = { why: 'page error', errors: report.errors.slice(0, 3), at: res.at }; break; }
  }
  report.result = res;
  const wall = ((Date.now() - t0) / 1000).toFixed(0);
  console.log(`\n${res.done ? 'FINISHED' : 'STUCK'}: level ${res.level}, ${res.lines.length} questlines done, ${res.kills} kills, ${res.deaths} deaths, ${res.stats.sold} shop sales, ${res.stats.bought} bought, ${Math.round(res.sim / 60)} min of game time, ${wall} s wall clock.`);
  console.log(`questlines: ${res.lines.join(', ') || 'none'}`);
  console.log(`group: ${res.party.join(', ')}`);
  if (res.notes.length) console.log(`fights that needed more levels: ${res.notes.join('; ')}`);
  if (res.titles.length) console.log(`titles: ${res.titles.join(', ')}`);
  console.log(`property: ${res.stats.rented ? 'rented ' + res.stats.rented : 'never rented'}${res.stats.bought_building ? ', bought and moved into ' + res.stats.bought_building : ''}`);
  if (res.gearLegendary.length || res.legendaries.length) console.log(`legendaries: ${[...res.gearLegendary, ...res.legendaries].join(', ')}`);
  console.log(res.assists.length ? `assists (${res.assists.length}): ${res.assists.map(a => (a.what === 'level' ? `level ${a.from}->${a.to}` : `${a.what} at L${a.level} (${a.lethal ? 'heal + lethal' : 'heal'})`)).join('; ')}` : 'assists: none');
  if (res.stuck) { console.log('stuck at: ' + (res.stuck.line ? `${res.stuck.line} step ${res.stuck.step} (${res.stuck.type}) ${res.stuck.count || ''} - ${res.stuck.text || ''}` : res.at)); console.log('why: ' + res.stuck.why); if (res.stuck.log) console.log('game log: ' + res.stuck.log.join(' | ')); }
  if (report.errors.length) { console.log('page errors:'); for (const e of report.errors.slice(0, 10)) console.log('  ' + e); }
  code = res.done && !report.errors.length ? 0 : 1;
} catch (e) {
  console.error('playthrough crashed:', e?.message || e);
  report.errors.push(String(e?.stack || e));
  code = 1;
} finally {
  if (opt('json', null)) fs.writeFileSync(path.resolve(String(opt('json'))), JSON.stringify(report, null, 1));
  await browser.close();
  server.close();
}
process.exit(code);
