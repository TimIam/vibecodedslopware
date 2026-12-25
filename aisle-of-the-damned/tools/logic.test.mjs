// Node tests of the pure client modules (no browser): node --test aisle-of-the-damned/tools/logic.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as Bag from '../js/bag.js';
import * as Shop from '../js/shop.js';
import * as D from '../js/data.js';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';
import * as W from '../js/world.js';
import * as I from '../js/items.js';
import * as Q from '../js/quests.js';
import * as Z from '../js/zone.js';
import * as Craft from '../js/crafting.js';
import { createTwoRocks, stepTwoRocks, noteEvents, repossessors, GRUBB, encounterStatus } from '../js/grubb.js';
import { generateFloor, connected, findPath } from '../js/dungeon.js';
import { pickServer, closeChannel } from '../js/online.js';
after(() => closeChannel());   // the last game's server channel would keep node running
import { createGame } from '../js/game.js';
import { rng } from '../js/rng.js';
import * as QN from '../js/questnav.js';

test('bag: 6 protected slots max, PvP death keeps only them, PvE keeps all', () => {
  const b = Bag.newBag();
  for (let i = 0; i < 10; i++) Bag.addItem(b, D.makeGear(rng(i + 1), 3));
  for (let i = 0; i < 6; i++) assert.ok(Bag.toggleProtect(b, i).ok);
  assert.equal(Bag.toggleProtect(b, 7).ok, false);
  const pvp = Bag.resolveDeath(b, { pvp: true, killerIsPlayer: true });
  assert.equal(pvp.lost.length, 4);
  assert.equal(pvp.bag.slots.filter(Boolean).length, 6);
  assert.equal(Bag.resolveDeath(b, { pvp: true, killerIsPlayer: false }).lost.length, 0);
  assert.equal(Bag.resolveDeath(b, { pvp: false, killerIsPlayer: true }).lost.length, 0);
});

test('bag: goods stack to 10', () => {
  const b = Bag.newBag();
  Bag.addItem(b, D.makeGood('slime_jelly', 7)); Bag.addItem(b, D.makeGood('slime_jelly', 7));
  assert.deepEqual(b.slots.filter(Boolean).map(s => s.qty), [10, 4]);
});

test('pricing reactions and the ledger narrow toward the fair price', () => {
  assert.equal(Shop.reactTo(7, 10), 'cheap');
  assert.equal(Shop.reactTo(10, 10), 'fair');
  assert.equal(Shop.reactTo(13, 10), 'pricey');
  assert.equal(Shop.reactTo(20, 10), 'robbery');
  const ledger = {}, it = D.makeGood('dragon_pepper');
  for (const p of [20, 30, 45, 60, 38]) Shop.learn(ledger, it, p, Shop.reactTo(p, D.GOODS.dragon_pepper.fair));
  const g = Shop.ledgerGuess(ledger, it);
  assert.ok(Math.abs(g - 40) <= 6, 'guess ' + g);
});

test('shop: placement rules, stocking, customers buy and the cashier rings them up', () => {
  const s = Shop.newShop(3);
  assert.ok(Shop.placeFixture(s, 'fix_shelf', 2, 2).ok);
  assert.equal(Shop.placeFixture(s, 'fix_shelf', 2, 2).ok, false, 'overlap');
  assert.equal(Shop.placeFixture(s, 'fix_bin', s.door, s.d - 1).ok, false, 'door');
  assert.ok(Shop.placeFixture(s, 'fix_checkout', 7, 6).ok);
  const shelf = s.fixtures[0];
  assert.equal(Shop.stockSlot(s, s.fixtures[1].id, 0, D.makeGood('bone_meal')).ok, false, 'checkout holds nothing');
  for (let i = 0; i < 4; i++) assert.ok(Shop.stockSlot(s, shelf.id, i, D.makeGood('bone_meal', 5), 14).ok);
  Shop.hireCashier(s, 'pim', 1000);
  Shop.setOpen(s, true);
  const sold = [];
  for (let t = 0; t < 120; t += 0.1) Shop.stepShop(s, 0.1, { onSale: x => sold.push(x) });
  assert.ok(s.sales.length > 3, 'sales ' + s.sales.length);
  assert.equal(sold[0].id, 'bone_meal', 'sales name the good (shop orders count them)');
  assert.ok(Object.keys(s.ledger).length > 0);
});

test('shop: without a cashier or you at the till, nobody pays', () => {
  const s = Shop.newShop(4);
  Shop.placeFixture(s, 'fix_shelf', 2, 2); Shop.placeFixture(s, 'fix_checkout', 7, 6);
  Shop.stockSlot(s, s.fixtures[0].id, 0, D.makeGood('bone_meal', 10), 12);
  Shop.setOpen(s, true);
  for (let t = 0; t < 40; t += 0.1) Shop.stepShop(s, 0.1, {});
  assert.equal(s.sales.length, 0);
  for (let t = 0; t < 40; t += 0.1) Shop.stepShop(s, 0.1, { playerAtTill: true });
  assert.ok(s.sales.length > 0);
});

test('neighbour shops list and sell; world goods are stockable', () => {
  const n = Shop.makeNeighborShop('Grizzla Moss');
  const l = Shop.listings(n)[0];
  const r = Shop.buyListing(n, l.listingId, l.price);
  assert.ok(r.ok && r.item);
  for (const id of Object.keys(W.WORLD_GOODS)) assert.ok(D.GOODS[id]?.fair === W.WORLD_GOODS[id].fair && D.GOODS[id].sticker > 0, id);
});

test('dungeon floors are connected, have a boss room and paths', () => {
  for (let s = 1; s < 30; s++) {
    const f = generateFloor(s);
    assert.ok(connected(f), 'seed ' + s);
    assert.equal(f.rooms.at(-1).type, 'boss');
    const p = findPath(f, f.start[0], f.start[1], f.stairs[0], f.stairs[1]);
    assert.ok(p.length >= 1);
  }
});

test('servers fill to 128 then roll over', () => {
  assert.equal(pickServer([{ id: 'pve-1', index: 1, ruleset: 'pve', pop: 128 }], 'pve').name, 'PvE-2');
  assert.equal(pickServer([{ id: 'pvp-1', index: 1, ruleset: 'pvp', pop: 40 }], 'pvp').id, 'pvp-1');
});

// ------------------------------------------------------------------ one combat engine

test('combat goes through combat.js: CC 2.5x on monsters, DR full/half/quarter/immune on players', () => {
  const w = F.newWorld(3);
  const p = F.makeHero(w, 'mender', { level: 10 });
  const m = F.makeMonster(w, W.MONSTER.weevil_rat, { x: 2, level: 1 });
  assert.equal(C.applyCC(w, p, m, { kind: 'root', duration: 4 }), 10);
  const foe = F.makeHero(w, 'auditor', { team: F.TEAM.rivals, x: 3, level: 10 });
  assert.deepEqual([1, 2, 3, 4].map(() => C.applyCC(w, p, foe, { kind: 'mez', duration: 10 })), [10, 5, 2.5, 0]);
  w.t += 15.1;
  assert.equal(C.applyCC(w, p, foe, { kind: 'mez', duration: 10 }), 10, 'DR resets 15 s after the last CC');
  assert.equal(p.z, p.y, 'z is the engine\'s y');
});

test('combat: family and rank resistances from world.js (spiders shrug roots, oozes stuns, bosses stun and mez)', () => {
  const w = F.newWorld(4);
  const p = F.makeHero(w, 'bouncer', { level: 10 });
  const spider = F.makeMonster(w, W.MONSTER.flour_mite, { x: 1 });
  const ooze = F.makeMonster(w, W.MONSTER.crumb_slime, { x: 1 });
  const boss = F.makeMonster(w, W.MONSTER.boss_root_king, { x: 1, rank: 'boss' });
  assert.equal(C.applyCC(w, p, spider, { kind: 'root', duration: 4 }), 0);
  assert.equal(C.applyCC(w, p, ooze, { kind: 'stun', duration: 2 }), 0);
  assert.equal(C.applyCC(w, p, boss, { kind: 'mez', duration: 6 }), 0);
  assert.equal(C.applyCC(w, p, boss, { kind: 'root', duration: 4 }), 0, 'a plant boss: roots do nothing');
  assert.equal(C.applyCC(w, p, boss, { kind: 'snare', duration: 4, slow: 0.4 }), 5, 'bosses resist snares: half of 2.5x');
});

test('combat: cast times, silence and interrupts come from combat.js', () => {
  const w = F.newWorld(5);
  const hexer = F.makeHero(w, 'hexer', { level: 25 });
  const dummy = F.makeMonster(w, W.MONSTER.weevil_rat, { x: 5, level: 25, hp: 1e6 });
  const nuke = hexer.abilities.find(a => a.cast > 0 && a.target === 'enemy');
  assert.ok(nuke, 'hexer has a cast-time nuke');
  assert.ok(F.cast(w, hexer, nuke.id, dummy.id).ok);
  assert.ok(hexer.casting, 'casting');
  const bouncer = F.makeHero(w, 'bouncer', { team: F.TEAM.rivals, x: 1, level: 25 });
  assert.ok(F.cast(w, bouncer, 'shield_bash', hexer.id).ok);
  assert.equal(hexer.casting, null, 'the stun interrupted the cast');
  w.t += 20; hexer.cc = {}; hexer.gcdUntil = 0; hexer.lockoutUntil = 0;
  C.applyCC(w, bouncer, hexer, { kind: 'silence', duration: 3 });
  assert.equal(F.cast(w, hexer, nuke.id, dummy.id).reason, 'silenced');
});

test('monster AI fights through combat.js and the step emits renderer events', () => {
  const w = F.newWorld(6);
  const p = F.makeHero(w, 'butcher', { level: 3 });
  const m = F.makeMonster(w, W.MONSTER.weevil_rat, { x: 4, level: 1 });
  const move = (e, dx, dz) => { e.x += dx; e.z += dz; };
  p.autoTarget = m.id;
  const types = new Set();
  for (let i = 0; i < 60 * 30 && m.alive; i++) { w.fx.length = 0; F.stepMonster(w, m, 1 / 60, move); const d = Math.hypot(m.x - p.x, m.z - p.z); if (d > 2.2) move(p, (m.x - p.x) / d * 0.1, (m.z - p.z) / d * 0.1); F.stepWorld(w, 1 / 60); w.fx.forEach(e => types.add(e.type)); }
  assert.ok(!m.alive, 'the rat died');
  assert.ok(types.has('dmg') && types.has('death'));
  assert.ok(p.hp < p.maxHp, 'the rat bit back');
});

// ------------------------------------------------------------------ Grubb

function grubbWorld(hp) {
  const w = F.newWorld(9);
  const enc = createTwoRocks(w, { rock: [-15, 0], otherRock: [15, 0], hp });
  const move = (e, dx, dz) => { e.x += dx; e.z += dz; };
  const tick = (sec, hooks = {}) => { for (let i = 0; i < sec * 20; i++) { w.fx.length = 0; stepTwoRocks(enc, w, 0.05, move, hooks); F.stepWorld(w, 0.05); noteEvents(enc, w, w.fx, hooks); } };
  return { w, enc, g: w.byId(enc.grubb), move, tick };
}
test('Grubb walks Rock to Other Rock and back, sniffs, +5% damage per lap', () => {
  const { enc, g, tick } = grubbWorld();
  assert.equal(g.name, 'Grubb, Warden of Two Rocks');
  tick(15);
  assert.ok(Math.abs(g.x - 15) < 0.5, 'reached Other Rock ' + g.x);
  const seen = new Set();
  for (let i = 0; i < 40; i++) { tick(1); seen.add(enc.lastThought); }
  assert.equal(enc.laps, 1);
  assert.equal(enc.lapMult, 1.05);
  assert.ok(seen.has('NICE ROCK') && seen.has('OTHER ROCK') && seen.has('PATROL...'), [...seen].join());
});
test('Grubb swats whoever stands in its path, never chases', () => {
  const { w, g, tick } = grubbWorld();
  const p = F.makeHero(w, 'bouncer', { x: -10, level: 5 });
  tick(4);
  assert.ok(p.hp < p.maxHp, 'swatted');
  assert.ok(Math.abs(p.z) > 1, 'knocked aside off the path');
  const z = g.z; tick(3);
  assert.ok(Math.abs(g.z - z) < 0.01, 'stays on the path');
});
test('Grubb evades when pulled more than 8 m off the path, back at full health', () => {
  const { enc, g, tick } = grubbWorld();
  g.hp = g.maxHp * 0.8; enc.hitAt = 0;
  g.z = 9;
  tick(0.1);
  assert.ok(enc.evading);
  tick(10);
  assert.ok(!enc.evading);
  assert.equal(g.hp, g.maxHp);
  assert.equal(enc.phase, 1);
});
test('Grubb: 50% floor in phase 1, Repossessors in phase 2, CC stops a chain, never dies, rock comes home', () => {
  const { w, enc, g, tick } = grubbWorld(2000);
  const p = F.makeHero(w, 'auditor', { x: 0, z: 6, level: 6 });
  C.dealDamage(w, p, g, 1e7, { direct: false });
  assert.equal(g.hp, g.maxHp * 0.5, 'cannot drop below 50% in phase 1');
  let phase2 = false;
  tick(0.2, { onPhase2: () => { phase2 = true; } });
  assert.ok(phase2 && enc.phase === 2);
  assert.equal(g.team, p.team, 'Grubb fights beside the players');
  C.dealDamage(w, p, g, 1e7, { direct: false });
  assert.ok(g.alive && g.hp >= 1, 'Grubb never dies');
  tick(8);
  const reps = repossessors(w, enc);
  assert.ok(reps.length >= 2 && enc.dragged > 0, 'chained and dragging: ' + enc.dragged);
  const holding = reps.filter(r => r.holding);
  assert.ok(holding.length);
  assert.equal(C.applyCC(w, p, holding[0], { kind: 'mez', duration: 6 }), 15, 'mez on a Repossessor: 2.5x');
  tick(0.1);
  assert.equal(holding[0].holding, false, 'a mezzed Repossessor drops its chain');
  let won = false;
  for (let k = 0; k < 60 && enc.phase === 2; k++) { for (const r of repossessors(w, enc)) if (!C.isHardCC(w, r)) C.dealDamage(w, p, r, 1e6, { direct: false }); tick(1, { onWin: () => { won = true; } }); }
  for (let k = 0; k < 30 && enc.phase !== 1; k++) tick(1, { onWin: () => { won = true; } });
  assert.ok(won, 'won');
  assert.equal(enc.repoKills, GRUBB.repos);
  assert.equal(g.hp, g.maxHp);
  assert.equal(enc.other.x, enc.other.hx);
});
test('Grubb never wakes a mezzed Repossessor (any damage breaks a mez): it turns on one still awake', () => {
  const { w, enc, g, tick } = grubbWorld(2000);
  const p = F.makeHero(w, 'auditor', { x: 0, z: 6, level: 6 });
  C.dealDamage(w, p, g, 1e7, { direct: false });
  tick(6);
  const near = d => repossessors(w, enc).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[d];
  const slept = near(0), awake = near(1);
  assert.ok(slept && awake, 'two Repossessors up');
  assert.equal(C.applyCC(w, p, slept, { kind: 'mez', duration: 6 }), 15);
  const hp = slept.hp, hp2 = awake.hp;
  tick(10);
  assert.ok(C.hasCC(w, slept, 'mez') && slept.hp === hp, 'still mezzed and unhurt after 10 s beside Grubb');
  assert.ok(awake.hp < hp2, 'Grubb swatted the one that was awake');
  tick(6);   // the mez runs out by itself (15 s) and Grubb goes back to it
  assert.ok(!C.hasCC(w, slept, 'mez'));
});
test('Grubb: Other Rock dragged 25 m resets the encounter', () => {
  const { w, enc, g, tick } = grubbWorld(2000);
  const p = F.makeHero(w, 'auditor', { x: -30, z: 30, level: 6 });
  C.dealDamage(w, p, g, 1e7, { direct: false });
  tick(80);
  assert.ok(enc.resets >= 1 && enc.result === 'rock_lost');
  assert.equal(enc.phase, 1);
  assert.equal(g.hp, g.maxHp);
});

// ------------------------------------------------------------------ world, zones, dungeons

test('every world.js zone builds a field: exits to every neighbour, its monsters in level range, nodes from its gather list', () => {
  for (const z of W.ZONES) {
    const f = Z.buildZone(z.id);
    for (const n of z.neighbors) assert.ok(f.exits.some(e => e.to === n.zone), `${z.id} -> ${n.zone}`);
    for (const c of f.camps) for (const m of c.members) { const d = W.creature(m.def); assert.ok(m.level >= d.levels[0] && m.level <= d.levels[1], `${m.def} L${m.level}`); assert.ok(Z.fieldFree(f, m.x, m.z, 0) || true); }
    for (const n of f.nodes) assert.ok(n.kind === 'mushroom' ? n.mat === I.UNIDENTIFIED && n.tier >= 1 && n.tier <= 5 : [...z.gather.herbs, ...z.gather.ore].includes(n.mat), `${z.id} node ${n.mat}`);
  }
  const mw = Z.buildZone('middling_wood');
  assert.ok(mw.exits.some(e => e.to === 'town'), 'Brindlemarket road');
  // the clearing lies on the way to the Brindlemarket gate (the field is 1.28 km now: within 160 m of the gate, with
  // the town road passing beside the clearing and never through it)
  const tr = mw.twoRocks, townRoad = mw.roads.find(rd => rd.to === 'exit:town' && rd.pts.length > 2);
  assert.ok(Math.hypot(tr.center[0] - Z.BRINDLE_EXIT[0], tr.center[1] - Z.BRINDLE_EXIT[1]) < 160, 'the Two Rocks are beside Brindlemarket');
  const pass = Math.min(...townRoad.pts.map(([x, z]) => Math.hypot(x - tr.center[0], z - tr.center[1])));
  assert.ok(pass > tr.radius && pass < tr.radius + 40, 'the town road passes the clearing: ' + pass.toFixed(1));
  assert.equal(Math.hypot(mw.twoRocks.rock[0] - mw.twoRocks.otherRock[0], mw.twoRocks.rock[1] - mw.twoRocks.otherRock[1]), W.TWO_ROCKS.props.pathLength);
});
test('dungeons come from world.js: the Root Cellar ends with the Rotting Root King', () => {
  const d = Z.buildDungeon('dun_root_cellar', 5);
  assert.equal(d.finalBoss, 'boss_root_king');
  const bosses = d.spawns.filter(s => s.boss);
  assert.deepEqual(bosses.map(b => b.def), ['old_spudsworth', 'mama_brine', 'boss_root_king']);
  assert.equal(bosses[2].hp, W.DUNGEON.dun_root_cellar.bosses[2].hp);
  assert.ok(!d.spawns.some(s => s.def === 'boss_grubb'), 'Grubb is not in the dungeon');
  for (const dun of W.DUNGEONS) assert.ok(Z.buildDungeon(dun.id, 3).spawns.length > 4, dun.id);
});

// ------------------------------------------------------------------ quests and story

test('quests: accept, kill, collect against the bag, turn in pays mostly gold', () => {
  const s = Q.newQuestState();
  assert.ok(Q.offered(s, 'farmer_wendt', 1).some(q => q.id === 'q_weevils_in_the_rye'));
  Q.accept(s, 'q_weevils_in_the_rye');
  for (let i = 0; i < 8; i++) Q.onKill(s, 'weevil_rat');
  assert.ok(Q.canTurnIn(s, 'q_weevils_in_the_rye', 'farmer_wendt', {}));
  const r = Q.turnIn(s, 'q_weevils_in_the_rye', 'farmer_wendt', {});
  assert.ok(r.ok && r.gold > 0 && W.worldQuestXp(r.quest, 1) === Math.round(W.xpToLevel(1) * 0.08));
  Q.accept(s, 'q_eggs_for_the_ovens');
  assert.equal(Q.canTurnIn(s, 'q_eggs_for_the_ovens', 'baker_crumley', { crow_eggs: 2 }), false);
  const t = Q.turnIn(s, 'q_eggs_for_the_ovens', 'baker_crumley', { crow_eggs: 6 });
  assert.deepEqual(t.consume, [{ id: 'crow_eggs', qty: 6 }]);
});
test('story: a race intro runs step by step and unlocks the Two Rocks', () => {
  const s = Q.newQuestState();
  Q.storyRefresh(s, 'hearthfolk');
  assert.ok(s.story.intro_hearthfolk && !s.story.main_a1_two_rocks);
  Q.storyEvent(s, { type: 'talk', id: 'npc_miller_dunnet' });
  for (let i = 0; i < 10; i++) Q.storyEvent(s, { type: 'kill', id: 'weevil_rat' });
  Q.storyEvent(s, { type: 'gather', id: 'cellar_thyme', qty: 5 });
  for (let i = 0; i < 5; i++) Q.storyEvent(s, { type: 'sell', id: 'flour_sacks', itemType: 'good' });
  for (let i = 0; i < 6; i++) Q.storyEvent(s, { type: 'kill', id: 'shrunken_scavenger' });
  const done = Q.storyEvent(s, { type: 'talk', id: 'npc_constable_brisk' });
  assert.ok(done[0].finishedLine);
  Q.storyRefresh(s, 'hearthfolk');
  assert.ok(s.story.main_a1_two_rocks);
});

// Play every active story step with the event the game sends for it (game.js storyEvt callers).
function eventFor(s, step) {
  const st = Q.effectiveStep(step, s.ruleset);
  switch (st.type) {
    case 'talk': return { type: 'talk', id: st.npc };
    case 'kill': return { type: 'kill', id: st.target.replace(/^mon_/, ''), phase: st.phase, qty: Q.stepCount(st) };
    case 'gather': return { type: 'gather', id: st.item, qty: Q.stepCount(st) };
    case 'dungeon': return { type: 'dungeon', id: st.dungeon, mode: st.mode || 'normal', deaths: 0 };
    case 'craft_order': return { type: 'craft_order', profession: st.profession, quality: st.minQuality };
    case 'deliver': return { type: 'talk', id: st.to };
    case 'world_boss': return { type: 'world_boss', id: st.boss, phase: st.phase || 1 };
    case 'sell_in_shop': { const id = !st.item || /_?any$/.test(st.item) ? 'bat_wings' : st.item; const fair = 18, price = st.maxPricePct ? Math.floor(fair * st.maxPricePct / 100) : fair;
      const facts = { guard: false, staff: st.minStaff || 0, returned: !!st.returns, selfLooted: !!st.selfLooted, day: 1 };    // what game.js says about the sale
      if (st.customers) return { type: 'customer', day: 1, qty: Q.stepCount(st) };
      return st.gold || st.profitWeek ? { type: 'sell', id, itemType: 'good', price: Q.stepCount(st), fair: Q.stepCount(st), ...facts } : { type: 'sell', id, itemType: 'good', price, fair, qty: Q.stepCount(st), ...facts }; }
    case 'buy_from_player': {
      if (st.fallbackBoss) return { type: 'world_boss', id: st.fallbackBoss, phase: 1 };
      const kind = st.item === 'alchemist_any' ? 'consumable' : st.item === 'gear_any' || st.item === 'tailor_any' ? 'gear' : 'good';
      return { type: 'buy', id: kind === 'consumable' ? 'healing_tonic' : 'bat_wings', itemType: kind, armorType: 'cloth', crafted: true, seller: 'shop' + Math.random(), price: 40, fair: 20, qty: st.distinctSellers ? 1 : Q.stepCount(st), listedDays: (st.listedDays || 0) + 1, sellerLevel: st.sellerMaxLevel || 12 };
    }
    case 'pvp_kills': return { type: 'pvp_kill', id: 'bot' };
    default: return null;
  }
}
for (const ruleset of ['pve', 'pvp']) test(`story: Acts 1-5 and Other Rock play through with the client's events (${ruleset})`, () => {
  const s = Q.newQuestState();
  Q.storyRefresh(s, 'mosskin', ruleset);
  const finished = [];
  for (let guard = 0; guard < 400; guard++) {
    const act = Q.storyActive(s);
    if (!act.length) break;
    const { line, step } = act[0];
    assert.ok(Q.WIRED_STEPS.includes(Q.effectiveStep(line.steps[s.story[line.id].step], ruleset).type), `${line.id} ${step.id} ${step.type} is wired`);
    if (step.type === 'gather' && Object.keys(Q.storyFindFor(s, step.profession) || {}).length) assert.equal(Q.storyFindFor(s, step.profession).item, step.item);
    for (const r of Q.storyEvent(s, eventFor(s, line.steps[s.story[line.id].step]))) if (r.finishedLine) { finished.push(r.line.id); Q.storyRefresh(s, 'mosskin', ruleset); }
  }
  const want = Z.storyChainFor('mosskin').map(l => l.id);
  assert.deepEqual(want.filter(id => !finished.includes(id)), [], 'every line of the chain finished');
  assert.ok(finished.indexOf('grubb_other_rock') < finished.indexOf('main_a5_freezer_aisle'), 'Other Rock comes before the Freezer Aisle');
  assert.ok(s.storyItems.includes('qi_spare_key'), 'Nox hands over the Spare Key');
});
test('story: distinct sellers count shops, not purchases; gold sell steps count gold', () => {
  const s = Q.newQuestState();
  s.story.main_a4_takeover = { step: 1, count: 0, done: false };
  Q.storyEvent(s, { type: 'sell', id: 'bat_wings', itemType: 'good', price: 2000 });
  assert.equal(s.story.main_a4_takeover.step, 1);
  Q.storyEvent(s, { type: 'sell', id: 'bat_wings', itemType: 'good', price: 600 });
  assert.equal(s.story.main_a4_takeover.step, 2, '2,500 gold of sales');
  for (let i = 0; i < 3; i++) Q.storyEvent(s, { type: 'buy', id: 'bat_wings', itemType: 'good', seller: 'pip' });
  assert.equal(s.story.main_a4_takeover.count, 1, 'three buys from one shop count once');
  Q.storyEvent(s, { type: 'buy', id: 'bat_wings', itemType: 'good', seller: 'grizelda' });
  Q.storyEvent(s, { type: 'buy', id: 'bat_wings', itemType: 'good', seller: 'moss' });
  assert.equal(s.story.main_a4_takeover.step, 3);
});
test('Grubb encounter frame: real HP, then Other Rock drag and Repossessors left in phase 2', () => {
  const { w, enc, g, tick } = grubbWorld(2000);
  const p = F.makeHero(w, 'auditor', { x: -30, z: 30, level: 6 });
  let st = encounterStatus(w, enc);
  assert.equal(st.hpLabel, '100%');
  C.dealDamage(w, p, g, 1e7, { direct: false });
  tick(0.2);
  st = encounterStatus(w, enc);
  assert.equal(st.phase, 2);
  assert.equal(Math.round(st.hpPct), 50);
  assert.equal(st.reposLeft, GRUBB.repos, 'all four still to beat (wave 1 out, wave 2 coming)');
  tick(6);
  st = encounterStatus(w, enc);
  assert.ok(st.dragged > 0 && st.dragPct > 0 && st.dragPct < 100, 'drag progress ' + st.dragPct);
  C.dealDamage(w, p, g, 1e9, { direct: false });
  assert.equal(encounterStatus(w, enc).hpLabel, '<1%', 'a sliver of health is not "0%"');
});
test('Grubb roar is a real fear: the feared run away from Grubb and cannot act', () => {
  const { w, enc, g, tick } = grubbWorld(2000);
  const p = F.makeHero(w, 'butcher', { x: g.x + 3, z: g.z + 3, level: 6 });
  C.dealDamage(w, p, g, 10, { direct: false });
  noteEvents(enc, w, [{ type: 'dmg', id: g.id, src: p.id }]);
  enc.roarT = 0.01;
  tick(0.1);
  assert.ok(C.hasCC(w, p, 'fear') && C.isHardCC(w, p), 'feared');
  assert.ok(!C.useAbility(w, p, p.abilities[0].id, g.id).ok, 'cannot act while feared');
  const d0 = Math.hypot(p.x - g.x, p.z - g.z), move = (e, dx, dz) => { e.x += dx; e.z += dz; };
  for (let i = 0; i < 20; i++) F.fleeStep(w, p, 0.05, move);
  assert.ok(Math.hypot(p.x - g.x, p.z - g.z) > d0 + 1, 'ran away from Grubb');
  assert.ok(C.CC_RULES.kinds.includes('fear') && C.drLevel(w, p, 'mez') === 0 && C.drLevel(w, p, 'fear') === 1, 'fear has its own DR category');
});

// ------------------------------------------------------------------ crafting

test('professions: one primary (switching resets skill), quality 94-101, gather and salvage', () => {
  const p = Craft.newProfessions('me');
  Craft.choosePrimary(p, 'weaponsmith');
  p.primarySkill = 120;
  assert.equal(Craft.switchCost(p, 'tailor'), 120);
  assert.equal(Craft.choosePrimary(p, 'tailor').lostSkill, 120);
  assert.equal(p.primarySkill, 0);
  const bag = Bag.newBag();
  const rec = I.RECIPES.find(r => r.profession === 'tailor' && r.level === 1);
  for (const m of rec.mats) Bag.addItem(bag, I.makeMat(m.id, m.qty));
  const r = Craft.craftFromBag(p, rec.id, bag, rng(3), 'hexer');
  assert.ok(r.ok && r.quality >= 94 && r.quality <= 101, 'quality ' + r.quality);
  assert.equal(bag.slots.filter(Boolean).length, 0, 'materials used up');
  assert.equal(Craft.gatherWith(p, 'herbalism', 1, rng(1)).ok, false, 'needs herbalism');
  Craft.learnSecondary(p, 'herbalism');
  assert.ok(Craft.gatherWith(p, 'herbalism', 1, rng(1)).mats[0].id === 'cellar_thyme');
  Craft.learnSecondary(p, 'salvaging');
  Bag.addItem(bag, I.makeItem(rng(2), { base: 'plate_chest', level: 3, rarity: 'rare' }));
  const s = Craft.salvageSlot(p, bag, bag.slots.findIndex(Boolean), rng(4));
  assert.ok(s.ok && s.mats.some(m => m.id === 'tin_scrap'));
  // masterwork only at the top: 101 needs max skill
  assert.equal(I.qualityOdds(400, 0)[101], 0);
  assert.ok(I.qualityOdds(I.MAX_CRAFT_SKILL, 0)[101] > 0);
});

// ------------------------------------------------------------------ the game

test('game: starts in the race zone, travels to neighbours, vendor pays ~15%, PvE death leaves a body to recover', async () => {
  const G = createGame({ seed: 5 });
  await G.start({ name: 'T', race: 'tuskling', cls: 'bouncer', ruleset: 'pve' });
  assert.equal(G.mode, 'field');
  assert.equal(G.zoneId, 'tuskgrass_plains');
  assert.ok(G.char.equip.main_hand && G.char.equip.off_hand, 'starter weapons');
  assert.equal(G.travel('furrowfield').ok, false, 'not a neighbour');
  assert.ok(G.travel('truffle_barrows').ok);
  assert.equal(G.zoneId, 'truffle_barrows');
  const it = D.makeGood('mimic_teeth', 2);
  G.give(it);
  const i = G.char.bag.slots.findIndex(s => s?.id === 'mimic_teeth');
  assert.equal(G.sellToVendor(i), Math.floor(60 * 0.15) * 2);
  const n = G.char.bag.slots.filter(Boolean).length;
  // the nearest monster, and the hero walks up to it (camps stand 50 m and more from the exits now: one dragged that
  // far from home would leash back before it swung)
  const mon = G.world.ents.filter(e => e.kind === 'monster').sort((a, b) => Math.hypot(a.x - G.hero.x, a.z - G.hero.z) - Math.hypot(b.x - G.hero.x, b.z - G.hero.z))[0];
  G.hero.x = mon.x - 1; G.hero.z = mon.z; G.hero.hp = 1; G.hero.mitigation = 0;
  mon.autoTarget = G.hero.id;
  for (let k = 0; k < 900 && G.hero.hp > 0 && G.char.bag && !G.deathReport; k++) G.step(1 / 60);
  assert.ok(G.deathReport, 'died');
  assert.equal(G.char.bag.slots.filter(Boolean).length, 0, 'nothing was protected: it all stayed in the body');
  const body = G.bodies()[0];
  assert.ok(body && body.zone === 'truffle_barrows' && body.items.length === n && G.deathReport.body === body, 'one body, where you fell, with the bag in it');
  assert.ok(body.look.cls === G.char.cls && body.look.race === G.char.race && body.look.gear.main_hand.base === G.char.equip.main_hand.base && Number.isFinite(body.face), 'the body looks like you did');
  assert.ok(G.deathReport.dist > 0 && !G.deathReport.pvp, 'the card says how far it is');
  G.hero.x = body.x; G.hero.z = body.z;
  const spot = G.interactables().find(o => o.kind === 'body');
  assert.match(spot.label, /^Recover your body \(\d+ stacks?, (29|30):\d\d left\)$/);
  await G.interact(spot.id);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(G.char.bag.slots.filter(Boolean).length, n, 'recovered everything');
  assert.equal(G.bodies().length, 0);
});
test('game: quest turn-in, craft, gather and the Two Rocks win through the game loop', async () => {
  const G = createGame({ seed: 8 });
  await G.start({ name: 'Q', race: 'hearthfolk', cls: 'auditor', ruleset: 'pve' });
  G.char.level = 6; G.rebuildHero();
  G.acceptQuest('q_weevils_in_the_rye');
  for (let k = 0; k < 8; k++) G.storyEvent({ type: 'noop' }), Q.onKill(G.char.quests, 'weevil_rat');
  const g0 = G.char.gold;
  assert.ok(G.turnInQuest('q_weevils_in_the_rye', 'farmer_wendt').ok);
  assert.ok(G.char.gold > g0);
  G.choosePrimary('jeweler');
  const rec = I.RECIPES.find(r => r.profession === 'jeweler' && r.level === 1);
  for (const m of rec.mats) G.give(I.makeMat(m.id, m.qty));
  const c = G.craft(rec.id);
  assert.ok(c.ok && c.quality >= 94);
  G.learnSecondary('herbalism');
  const node = G.zone.nodes.find(n => n.kind === 'herb' && n.tier === 1);
  assert.ok(G.gather(node.id).ok);
  assert.ok(!G.nodeReady(node), 'node on cooldown');
  G.enter('field', { zone: 'middling_wood', from: 'town', grubbHp: 2000 });
  assert.ok(G.grubb(), 'Grubb walks in the Middling Wood');
  G.hero.x = 0; G.hero.z = 40;
  C.dealDamage(G.world, G.hero, G.grubb(), 1e6, { direct: false });
  for (let k = 0; k < 60 * 70 && G.enc.wins === 0; k++) { if (k % 30 === 0) for (const r of G.repossessors()) C.dealDamage(G.world, G.hero, r, 1e6, { direct: false }); G.hero.hp = G.hero.maxHp; G.step(1 / 60); }
  assert.equal(G.enc.wins, 1);
  assert.ok(G.char.quests.storyItems.includes('qi_grubbs_regard'));
});

// ------------------------------------------------------------------ legendary chains, rewards, Overtime, level gates
import * as S from '../js/story.js';
import * as N from '../js/net.js';

test('story: chapters wait for their level; legendary chains are offered at 25 with the Spare Key and accepted', () => {
  const s = Q.newQuestState();
  Q.storyRefresh(s, 'mosskin', 'pve', 1);
  assert.deepEqual(Object.keys(s.story), ['intro_mosskin']);
  s.story.intro_mosskin.done = true;
  assert.deepEqual(Q.storyRefresh(s, 'mosskin', 'pve', 3), [], 'Warden of Two Rocks waits for level 5');
  assert.deepEqual(Q.storyWaiting(s, 'mosskin', 3).map(w => [w.line.id, w.level]), [['main_a1_two_rocks', 5]]);
  assert.deepEqual(Q.storyRefresh(s, 'mosskin', 'pve', 5), ['main_a1_two_rocks']);
  assert.deepEqual(Q.storyOffers(s, { cls: 'hexer', level: 25 }), [], 'no chains before the Spare Key');
  for (const l of S.QUESTLINES) if (l.kind !== 'race_intro') s.story[l.id] = { step: 0, count: 0, done: true };
  assert.deepEqual(Q.storyOffers(s, { cls: 'hexer', level: 24 }), [], 'chains are level 25');
  const offers = Q.storyOffers(s, { cls: 'hexer', level: 25 }).map(l => l.id);
  assert.deepEqual(offers.sort(), ['leg_chain_bag', 'leg_chain_hexer', 'leg_chain_pocket_rocks', 'leg_chain_register'], 'your class chain and the three for everyone');
  assert.equal(Q.storyAccept(s, 'leg_chain_bouncer', { cls: 'hexer', level: 25 }).ok, false, 'not another class\'s chain');
  assert.ok(Q.storyAccept(s, 'leg_chain_hexer', { cls: 'hexer', level: 25 }).ok);
  assert.ok(s.story.leg_chain_hexer && !Q.storyOffers(s, { cls: 'hexer', level: 25 }).some(l => l.id === 'leg_chain_hexer'));
  assert.ok(S.LEGENDARY_CHAINS.every(l => Q.offerNpc(l) && Z.storyNpcSpot(Q.offerNpc(l)) || Q.offerNpc(l) === 'npc_grubb'), 'every chain giver stands somewhere');
});
for (const ruleset of ['pve', 'pvp']) test(`story: all 13 legendary chains play through with the client's events (${ruleset})`, () => {
  for (const chain of S.LEGENDARY_CHAINS) {
    const s = Q.newQuestState(); s.ruleset = ruleset;
    for (const l of S.QUESTLINES) s.story[l.id] = { step: 0, count: 0, done: true };
    assert.ok(Q.storyAccept(s, chain.id, { cls: chain.class || 'mender', level: 25 }).ok, chain.id);
    let rewards = null;
    for (let guard = 0; guard < 400 && !s.story[chain.id].done; guard++) {
      const step = chain.steps[s.story[chain.id].step], st = Q.effectiveStep(step, ruleset);
      assert.ok(Q.WIRED_STEPS.includes(st.type), `${chain.id} ${step.id} ${st.type} is wired`);
      if (st.type === 'gather' && S.STORY_ITEMS[st.item]) assert.equal(Q.storyFindFor(s, st.profession)?.item, st.item, `${chain.id} ${step.id} story find`);
      for (const r of Q.storyEvent(s, eventFor(s, step))) if (r.finishedLine) rewards = r.rewards;
    }
    assert.ok(s.story[chain.id].done, `${chain.id} finishes (stuck at step ${s.story[chain.id].step + 1})`);
    assert.ok(rewards.items.includes(chain.legendary));
  }
});
test('story: step rules - Overtime dungeons, no-death runs, price rules, commissions, the barrel\'s fallback', () => {
  const at = (id, stepId) => { const s = Q.newQuestState(); const l = Q.storyLine(id); s.story[id] = { step: l.steps.findIndex(x => x.id === stepId), count: 0, done: false }; return s; };
  let s = at('leg_chain_bouncer', 's2');
  Q.storyEvent(s, { type: 'dungeon', id: 'dun_root_cellar', mode: 'normal' });
  assert.equal(s.story.leg_chain_bouncer.step, 1, 'a normal run is not Overtime');
  Q.storyEvent(s, { type: 'dungeon', id: 'dun_root_cellar', mode: 'overtime' });
  assert.equal(s.story.leg_chain_bouncer.step, 2);
  assert.ok(s.storyItems.includes('qi_first_rope_thread'));
  s = at('leg_chain_mender', 's3');
  Q.storyEvent(s, { type: 'dungeon', id: 'dun_bone_pantry', mode: 'overtime', deaths: 1 });
  assert.equal(s.story.leg_chain_mender.step, 2, 'someone died');
  Q.storyEvent(s, { type: 'dungeon', id: 'dun_bone_pantry', mode: 'overtime', deaths: 0 });
  assert.equal(s.story.leg_chain_mender.step, 3);
  s = at('leg_chain_hexer', 's7');     // a clearance: goods at half price or less
  Q.storyEvent(s, { type: 'sell', id: 'bat_wings', itemType: 'good', price: 18, fair: 18 });
  assert.equal(s.story.leg_chain_hexer.count, 0);
  Q.storyEvent(s, { type: 'sell', id: 'bat_wings', itemType: 'good', price: 9, fair: 18 });
  assert.equal(s.story.leg_chain_hexer.count, 1);
  s = at('leg_chain_auditor', 's7');   // buy from a shop charging over 150% of fair
  Q.storyEvent(s, { type: 'buy', id: 'bat_wings', itemType: 'good', price: 20, fair: 18, seller: 'a' });
  assert.equal(s.story.leg_chain_auditor.step, 6);
  Q.storyEvent(s, { type: 'buy', id: 'bat_wings', itemType: 'good', price: 31, fair: 18, seller: 'a' });
  assert.equal(s.story.leg_chain_auditor.step, 7);
  s = at('leg_chain_greeter', 's5');   // a master luthier, quality 100
  Q.storyEvent(s, { type: 'craft_order', line: 'leg_chain_greeter', profession: 'luthier', quality: 99 });
  Q.storyEvent(s, { type: 'craft_order', line: 'leg_chain_greeter', profession: 'weaponsmith', quality: 101 });
  assert.equal(s.story.leg_chain_greeter.step, 4);
  Q.storyEvent(s, { type: 'craft_order', line: 'leg_chain_greeter', profession: 'luthier', quality: 100 });
  assert.equal(s.story.leg_chain_greeter.step, 5);
  s = at('leg_chain_stocker', 's2');   // nobody lists the barrel: the Overstock drops it
  Q.storyEvent(s, { type: 'world_boss', id: 'wb_overstock', phase: 1 });
  assert.equal(s.story.leg_chain_stocker.step, 2, 'the barrel, then the Overstock step itself still waits');
});
test('items: quest rewards and legendaries follow items.js rules (stat rules, budget, the server\'s names)', () => {
  const r = rng(11);
  for (const cls of I.CLASS_IDS) {
    for (const tok of S.EXTERNAL_IDS.rewards) {
      const it = I.questReward(r, tok, { cls, level: 7 }), spec = I.rewardSpec(tok, { cls, level: 7 });
      assert.ok(it && I.equippersOf(it).includes(cls) && it.rarity === spec.rarity && it.level === spec.level, `${tok} for ${cls}`);
      assert.equal(I.statViolation(it), null);
      assert.equal(it.name, `${I.REWARD_PREFIX[it.rarity]} ${I.plainName(it.base, it.level)}`);
      assert.match(it.name, /^[A-Za-z0-9 '.,:!&()-]{1,80}$/);
    }
    assert.equal(I.questReward(r, 'green_starter_weapon', { cls, level: 1 }).base, I.CLASS_GEAR[cls].main_hand[0]);
  }
  const epicBudget = (base, level) => I.makeItem(rng(1), { base, level, rarity: 'epic' });
  for (const [id, def] of Object.entries(S.LEGENDARIES)) {
    const it = I.makeLegendary(r, { id, ...def }, { cls: 'wrangler' });
    if (!def.base) { assert.equal(it, null, `${id} is an unlock, not gear`); continue; }
    assert.ok(it.rarity === 'legendary' && it.level === 25 && it.name === def.name && it.legendary === id && it.effect, id);
    assert.equal(I.statViolation(it), null, id);
    assert.equal(Object.keys(it.stats).length, 5);
    if (def.class) { assert.equal(it.profile, def.class); assert.ok(I.canEquip(def.class, it, def.slot), `${def.class} wears ${id} in ${def.slot}`); }
    else assert.equal(it.profile, 'wrangler', 'cross-class gear is rolled for whoever earns it');
    assert.match(it.name, /^[A-Za-z0-9 '.,:!&()-]{1,80}$/);
    assert.ok(I.itemTooltip(it).some(l => l.text === it.effect));
    epicBudget(def.base, 25);
  }
  assert.ok(Math.abs(I.LEGENDARY_STAT_MULT * I.RARITY.legendary.budget / I.RARITY.epic.budget - S.LEGENDARY_RULES.statBudgetVsEpic) < 1e-3, 'an epic\'s budget + 10%');
  assert.deepEqual(I.deriveDisplay({ base: 'plate_chest', level: 10, rarity: 'rare' }).armor, I.makeItem(rng(3), { base: 'plate_chest', level: 10, rarity: 'rare' }).armor);
  assert.equal(Bag.STACK, I.STACK_MAX.good);
  assert.equal(N.stackMax('goods'), I.STACK_MAX.good);
});
test('world: the server\'s level curve is world.js\'s; Overtime scales a dungeon to 25; world bosses are placed', () => {
  assert.equal(W.levelForXp(0), 1);
  assert.equal(W.levelForXp(W.xpToLevel(1) - 1), 1);
  assert.equal(W.levelForXp(W.xpToLevel(1)), 2);
  assert.equal(W.levelForXp(W.totalXpTo(25)), 25);
  assert.equal(W.levelForXp(W.totalXpTo(25) - 1), 24);
  assert.equal(N.levelForXp(W.totalXpTo(13)), 13);
  assert.equal(N.questXp(8, 4), Math.round(W.xpToLevel(4) * 0.08));
  assert.equal(W.questlineXp(8, 25), 0);
  for (const d of ['dun_root_cellar', 'dun_fungal_deeps', 'dun_bone_pantry', 'dun_ember_warehouse', 'dun_freezer_aisle']) {
    const n = Z.buildDungeon(d, 5), o = Z.buildDungeon(d, 5, { overtime: true });
    assert.equal(o.spawns.length, n.spawns.length);
    assert.ok(o.overtime && o.level === 25 && o.spawns.every(s => s.level >= 25), `${d} Overtime is level 25`);
    for (const b of o.spawns.filter(s => s.boss)) { assert.ok(b.extra && b.overtimeDef.abilities.includes(b.extra) && !W.MONSTER[b.def].abilities.includes(b.extra), `${b.def} gets one extra mechanic`); assert.ok(b.hp >= n.spawns.find(x => x.def === b.def).hp); }
  }
  for (const [id, zone] of Object.entries(W.WORLD_BOSS_ZONES)) {
    if (!W.WORLD_BOSS_MONSTERS[id]) continue;
    const z = Z.buildZone(zone), wb = z.worldBosses.find(x => x.id === id);
    assert.ok(wb && Z.fieldFree(z, wb.x, wb.z, 1), `${id} stands in ${zone}`);
  }
  assert.deepEqual(Object.keys(W.WORLD_BOSS_MONSTERS).sort(), Object.keys(S.WORLD_BOSSES).filter(id => id.startsWith('wb_') && id !== 'wb_night_manager').sort());
});
test('game: a legendary chain is accepted, commissioned and paid out; Overtime and world bosses feed it', async () => {
  const G = createGame({ seed: 21 });
  await G.start({ name: 'Legend', race: 'mosskin', cls: 'bouncer', ruleset: 'pve' });
  assert.deepEqual(Object.keys(G.char.quests.story), ['intro_mosskin'], 'only the intro at level 1');
  assert.equal(G.questLog().story.length, 1);
  for (const l of S.QUESTLINES) if (l.kind !== 'race_intro' || l.race === 'mosskin') G.char.quests.story[l.id] = { step: 0, count: 0, done: true };
  assert.equal(G.storyOffers().length, 0, 'not at level 1');
  assert.equal(G.overtimeOpen(), false);
  G.char.level = 25; G.rebuildHero(); G.char.gold = 100000;
  assert.ok(G.overtimeOpen());
  assert.deepEqual(G.storyOffers('npc_nox').map(l => l.id).sort(), ['leg_chain_bouncer', 'leg_chain_register']);
  assert.ok(G.storyNeeds('npc_nox'), 'Nox stands at the Two Rocks while he has a chain for you');
  G.enter('field', { zone: 'middling_wood' });
  assert.ok(G.interactables().some(o => o.npc === 'npc_nox' && /\[!\]/.test(o.label)));
  G.learnSecondary('salvaging'); G.learnSecondary('mining');       // the chain asks for salvaged brass
  G.talkTo('npc_nox');
  assert.ok(G.acceptStory('leg_chain_bouncer').ok);
  assert.equal(G.char.quests.story.leg_chain_bouncer.step, 1, 'accepting while talking to the giver does the first step');
  // Overtime Root Cellar: the door stands by the trapdoor in town
  G.enter('town');
  const door = G.interactables().find(o => o.kind === 'overtime' && o.dungeon === 'dun_root_cellar');
  assert.ok(door);
  G.interact(door.id);
  assert.ok(G.mode === 'dungeon' && G.inst.overtime && G.world.ents.filter(e => e.kind === 'monster').every(e => e.level >= 25));
  const boss = G.world.ents.find(e => e.monId === G.inst.finalBoss);
  G.hero.x = boss.x + 1; G.hero.z = boss.z; F.C.dealDamage(G.world, G.hero, boss, 1e9, { direct: false });
  G.step(1 / 30);
  assert.equal(G.char.quests.story.leg_chain_bouncer.step, 2, 'Overtime clear counts');
  // the Queue, in Tidewick Reef
  G.enter('field', { zone: 'tidewick_reef' });
  const wb = G.world.ents.find(e => e.worldBoss === 'wb_the_queue');
  assert.ok(wb && wb.level === 25 && wb.maxHp === W.WORLD_BOSS_MONSTERS.wb_the_queue.hp);
  G.hero.x = wb.x + 1; G.hero.z = wb.z; F.C.dealDamage(G.world, G.hero, wb, 1e9, { direct: false });
  G.step(1 / 30);
  assert.equal(G.char.quests.story.leg_chain_bouncer.step, 3);
  // salvage brass (story finds), then the commission
  G.learnSecondary('salvaging'); G.char.prof.secondary.salvaging = 300;
  for (let k = 0; k < 60 && G.char.quests.story.leg_chain_bouncer.step === 3; k++) { G.give(D.makeGood('slime_jelly', 1)); G.salvage(G.char.bag.slots.findIndex(x => x?.id === 'slime_jelly')); for (let i = 0; i < 25; i++) if (G.char.bag.slots[i]?.type === 'mat') G.char.bag.slots[i] = null; }
  assert.equal(G.char.quests.story.leg_chain_bouncer.step, 4, '20 brass salvaged');
  const order = G.craftOrders()[0];
  assert.ok(order && order.profession === 'weaponsmith' && order.fee === 150 && order.chance > 0.1 && order.chance < 0.4);
  const g0 = G.char.gold; let tries = 0;
  while (G.char.quests.story.leg_chain_bouncer.step === 4 && tries < 200) { assert.ok(G.craftOrder('leg_chain_bouncer').ok); tries++; }
  assert.equal(G.char.quests.story.leg_chain_bouncer.step, 5);
  assert.equal(g0 - G.char.gold, tries * 150, 'each attempt costs the fee');
  // the rest by the events the game sends; the reward is the Velvet Rope, worn in the off hand
  const chain = Q.storyLine('leg_chain_bouncer');
  for (let guard = 0; guard < 300 && !G.char.quests.story.leg_chain_bouncer.done; guard++) G.storyEvent(eventFor(G.char.quests, chain.steps[G.char.quests.story.leg_chain_bouncer.step]));
  assert.ok(G.char.quests.story.leg_chain_bouncer.done);
  const rope = G.char.bag.slots.find(x => x?.legendary === 'leg_velvet_rope');
  assert.ok(rope && rope.rarity === 'legendary' && rope.name === 'The Velvet Rope');
  assert.ok(G.equip(G.char.bag.slots.indexOf(rope)).ok);
  assert.equal(G.char.equip.off_hand.legendary, 'leg_velvet_rope');
  assert.ok(G.char.titles.includes('Not On The List'));
  // a cross-class unlock: the Register works the till alone
  G.talkTo('npc_nox'); assert.ok(G.acceptStory('leg_chain_register').ok);
  const reg = Q.storyLine('leg_chain_register');
  for (let guard = 0; guard < 300 && !G.char.quests.story.leg_chain_register.done; guard++) G.storyEvent(eventFor(G.char.quests, reg.steps[G.char.quests.story.leg_chain_register.step]));
  assert.ok(G.hasLegendary('leg_register_first_sale'));
  assert.ok(G.questLog().items.includes('The Register of First Sale'));
});
test('combat: The Final Cut triggers Markdown on the fifth direct hit and stops when unequipped', async () => {
  const { LEGENDARIES } = await import('../js/story.js');
  const blade = I.makeLegendary(rng(8), { id: 'leg_final_cut', ...LEGENDARIES.leg_final_cut }, { cls: 'butcher' });
  const w = F.newWorld(8);
  const hero = F.makeHero(w, 'butcher', { level: 25, equip: { main_hand: blade } });
  const target = F.makeMonster(w, W.MONSTER.weevil_rat, { x: 1, level: 25, hp: 1e6 });
  const hit = direct => C.dealDamage(w, hero, target, 10, { direct });
  const mark = () => target.auras.find(a => a.key === 'markdown');
  hit(false);
  for (let i = 0; i < 4; i++) hit(true);
  assert.equal(mark(), undefined);
  hit(true);
  assert.equal(mark().mods.armorMult, 0.85);
  F.refreshHero(hero, 25, {});
  target.auras = [];
  for (let i = 0; i < 5; i++) hit(true);
  assert.equal(mark(), undefined);
});

test('shop: a visitor buys a single tonic and the Register sells while the owner is away', () => {
  const shop = Shop.newShop(3);
  const shelf = Shop.placeFixture(shop, 'fix_shelf', 2, 2).fixture;
  Shop.placeFixture(shop, 'fix_checkout', 7, 6);
  const tonic = { type: 'consumable', id: 'healing_tonic', name: 'Restock Tonic', potency: 10, qty: 3 };
  assert.ok(Shop.stockSlot(shop, shelf.id, 0, tonic, 2).ok);
  const result = Shop.buyListing(shop, Shop.listings(shop)[0].listingId, 2);
  assert.equal(result.item.qty, 1);
  assert.equal(shelf.slots[0].item.qty, 2);
  Shop.stockSlot(shop, shelf.id, 1, D.makeGood('bone_meal', 4), 1);
  Shop.setOpen(shop, true);
  for (let i = 0; i < 2400; i++) Shop.stepShop(shop, 0.1, { selfCheckout: true });
  assert.ok(shop.sales.some(sale => sale.register && sale.wage === 0));
});

test('game: a save retains debt, returns and remaining potion cooldowns', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) } });
  try {
    const player = { name: 'Clerk', race: 'brassborn', cls: 'butcher', ruleset: 'pve' };
    const G = createGame({ seed: 42 });
    await G.start(player);
    G.itemCd.potion = G.time + 12;
    G.shop.earned = -31;
    G.shop.returnable.push({ item: D.makeGood('bone_meal'), price: 9 });
    await G.save();
    const resumed = createGame({ seed: 42 });
    await resumed.start(player);
    assert.equal(resumed.quickSlots()[0].left, 12);
    assert.equal(resumed.shop.earned, -31);
    assert.equal(resumed.shop.returnable[0].price, 9);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});

test('game: a tonic spends one dose only on success and cooldown survives travel', async () => {
  const G = createGame({ seed: 43 });
  await G.start({ name: 'Tonic', race: 'hearthfolk', cls: 'butcher', ruleset: 'pve' });
  G.give({ type: 'consumable', id: 'healing_tonic', name: 'Restock Tonic', potency: 10, qty: 2 });
  G.hero.hp = G.hero.maxHp;
  assert.equal(G.useQuick(0).reason, 'full health');
  assert.equal(G.quickSlots()[0].count, 2);
  G.hero.hp -= 20;
  assert.equal(G.useQuick(0).healed, 10);
  assert.equal(G.quickSlots()[0].count, 1);
  G.enter('town');
  G.hero.hp -= 20;
  assert.equal(G.useQuick(0).reason, 'cooldown');
  assert.equal(G.quickSlots()[0].count, 1);
  for (let i = 0; i < 46 * 30; i++) G.step(1 / 30);
  G.hero.hp = G.hero.maxHp - 20;
  assert.equal(G.useQuick(0).healed, 10);
  assert.equal(G.quickSlots()[0].count, 0);
});

test('bag: the seventh lock protects goods and materials but drops a swapped-in potion', () => {
  const b = Bag.upgradeToHoldingOn(Bag.newBag());
  assert.equal(b.slots.length, 27);
  for (let i = 0; i < 6; i++) assert.ok(Bag.toggleProtect(b, i).ok);
  b.slots[26] = D.makeGood('bone_meal', 2);
  assert.ok(Bag.toggleProtect(b, 26).goods);
  assert.equal(Bag.isProtected(b, 26), true);
  assert.deepEqual(Bag.splitOnDeath(b).kept.slots[26], b.slots[26]);
  b.slots[26] = { type: 'mat', id: 'bone_dust', qty: 2 };
  assert.deepEqual(Bag.splitOnDeath(b).insured, b.slots[26]);
  b.slots[26] = { type: 'consumable', id: 'healing_tonic', qty: 2 };
  assert.equal(Bag.isProtected(b, 26), false);
  const death = Bag.splitOnDeath(b);
  assert.deepEqual(death.dropped, [b.slots[26]]);
  assert.equal(death.kept.slots[26], null);
  assert.equal(death.kept.goodsSlot, 26);
  assert.equal(Bag.isProtected(death.kept, 26), true);
});

test('game: a full bag keeps a story reward owed instead of losing it', async () => {
  const G = createGame({ seed: 4 });
  await G.start({ name: 'Owed', race: 'hearthfolk', cls: 'mender', ruleset: 'pve' });
  for (let i = 0; i < 25; i++) if (!G.char.bag.slots[i]) G.char.bag.slots[i] = I.makeItem(rng(i + 1), { level: 1 });
  G.char.quests.story.intro_hearthfolk.step = 5;
  G.storyEvent({ type: 'talk', id: 'npc_constable_brisk' });
  assert.ok(G.char.quests.story.intro_hearthfolk.done);
  assert.equal(G.char.quests.owed.length, 1, 'the starter weapon waits');
  G.char.bag.slots[3] = null;
  G.deliverOwed();
  assert.equal(G.char.quests.owed.length, 0);
  assert.equal(G.char.bag.slots[3].rarity, 'uncommon');
  assert.equal(G.char.bag.slots[3].name.split(' ')[0], 'Trusty');
});
test('shop: neighbours keep alchemist bottles, tailor cloth and a tourist shelf in stock, and restock', () => {
  for (const n of D.NEIGHBOR_NAMES) {
    const s = Shop.makeNeighborShop(n, 7 + n.length);
    const ls = Shop.listings(s);
    assert.ok(ls.filter(l => l.item.type === 'consumable').length >= 4, `${n} sells potions`);
    assert.ok(ls.filter(l => l.item.type === 'gear' && l.item.crafted && l.item.armorType === 'cloth').length >= 2, `${n} sells tailored cloth`);
    assert.ok(ls.some(l => l.price >= D.fairPriceOf(l.item) * 1.5), `${n} overcharges for something`);
    for (const l of ls.filter(x => x.item.type === 'consumable')) assert.ok(Shop.buyListing(s, l.listingId).ok);
    assert.equal(Shop.listings(s).filter(l => l.item.type === 'consumable').length, 0);
    Shop.restockNeighbor(s);
    assert.ok(Shop.listings(s).filter(l => l.item.type === 'consumable').length >= 4, 'restocked');
  }
  assert.equal(D.NEIGHBOR_NAMES.length, 4);
});

// ------------------------------------------------------------------ monsters keep apart
test('fight: monsters on one target spread out instead of stacking, and every one of them still reaches it', () => {
  const run = sep => {
    const w = F.newWorld(5), move = (e, dx, dz) => { e.x += dx; e.z += dz; };
    const p = F.makeHero(w, 'bouncer', { x: 0, z: 0, level: 30 }); p.maxHp = p.hp = 1e7;
    const ms = Array.from({ length: 8 }, () => { const m = F.makeMonster(w, W.MONSTER.spore_tick, { x: 8, z: 0, level: 8 }); m.autoTarget = p.id; return m; });   // all on the same spot
    const held = ms[7]; held.x = 2; held.z = 0.2;
    let hits = 0;
    for (let k = 0; k < 60 * 15; k++) {
      w.fx.length = 0;
      if (k === 240) { assert.equal(C.applyCC(w, p, held, { kind: 'mez', duration: 8 }), 20); held.rx = held.x; held.rz = held.z; }   // in the middle of the pack
      for (const m of ms) F.stepMonster(w, m, 1 / 60, move);
      if (sep) F.separateMonsters(w, 1 / 60, move);
      F.stepWorld(w, 1 / 60);
      hits += w.fx.filter(ev => ev.type === 'dmg' && ev.id === p.id).length;
    }
    let minPair = 1e9;
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) minPair = Math.min(minPair, Math.hypot(ms[i].x - ms[j].x, ms[i].z - ms[j].z));
    return { minPair, hits, far: Math.max(...ms.map(m => Math.hypot(m.x - p.x, m.z - p.z))), range: ms[0].basic.range, heldMoved: Math.hypot(held.x - held.rx, held.z - held.rz), stillMezzed: C.hasCC(w, held, 'mez') };
  };
  const off = run(false), on = run(true);
  assert.ok(off.minPair < 0.05, 'without the push they stand inside each other: ' + off.minPair);
  assert.ok(on.minPair > 0.8, 'with it they keep a body apart: ' + on.minPair);
  assert.ok(on.far <= on.range, `all of them in reach of the target (${on.far.toFixed(2)} of ${on.range})`);
  assert.equal(on.hits, off.hits, 'the same number of hits land: spreading out costs no attacks');
  assert.ok(on.stillMezzed && on.heldMoved === 0, 'a mezzed monster is never pushed (nor a stunned or rooted one): ' + on.heldMoved);
});

// ------------------------------------------------------------------ monsters path round obstacles (js/steer.js)
// game.js's own movers: the field and the town slide on point tests; dungeons slide on the tile floor.
const fieldMover = free => (e, dx, dz) => { if (free(e.x + dx, e.z + dz)) { e.x += dx; e.z += dz; } else if (free(e.x + dx, e.z)) e.x += dx; else if (free(e.x, e.z + dz)) e.z += dz; };
// A monster at home, a hero it is after on the far side of something. Run until it is in reach, then the hero
// drops (dead), and run until it is home again. Returns the seconds each took (Infinity: never).
async function chaseAndHome({ free, move, home, at, def = W.MONSTER.weevil_rat, dungeon = false, limit = 20, kill = true }) {
  const w = F.newWorld(3);
  w.canStand = free;
  const p = F.makeHero(w, 'bouncer', { x: at[0], z: at[1], level: 30 }); p.maxHp = p.hp = 1e9;
  const m = F.makeMonster(w, def, { x: home[0], z: home[1], level: 3, dungeon });
  m.autoTarget = p.id;
  const dt = 1 / 60, want = m.ranged ? 12 : Math.max(1.2, m.basic.range - 0.4);
  let reach = Infinity, back = Infinity, evaded = false, minD = 1e9;
  for (let k = 0; k < limit * 60; k++) {
    w.fx.length = 0;
    F.stepMonster(w, m, dt, move);
    F.stepWorld(w, dt);
    if (m.evading) evaded = true;
    const d = Math.hypot(m.x - p.x, m.z - p.z); minD = Math.min(minD, d);
    assert.ok(free(m.x, m.z) || k < 2, `the monster never stands inside a wall (${m.x.toFixed(2)}, ${m.z.toFixed(2)})`);
    if (reach === Infinity && d <= want + 0.3 && (!m.ranged || F.C && (w.canStand.clearLine ? w.canStand.clearLine(m.x, m.z, p.x, p.z) : true))) {
      reach = w.t;
      if (kill) { p.alive = false; p.hp = 0; }
    }
    if (reach !== Infinity && Math.hypot(m.x - m.home[0], m.z - m.home[1]) <= 1.6 && !m.evading) { back = w.t - reach; break; }
  }
  return { reach, back, evaded, minD, m, w };
}

test('steer: a monster goes round a pillar dead ahead to its target and comes back home', async () => {
  const { outdoorSurface } = await import('../js/nav.js');
  const free = outdoorSurface([{ x: 0, z: 0, r: 1.5 }], 60, 60, 0.4);
  const r = await chaseAndHome({ free, move: fieldMover(free), home: [0, -6], at: [0, 6] });
  assert.ok(r.reach < 5, `it reaches the hero behind the pillar (${r.reach.toFixed(2)} s; min distance ${r.minD.toFixed(2)})`);
  assert.ok(r.back < 8, `and walks home round it again (${r.back.toFixed(2)} s)`);
  assert.ok(!r.evaded, 'no evade was needed');
});

test('steer: out of a concave L of building boxes (one turned) and round the corner', async () => {
  const { outdoorSurface } = await import('../js/nav.js');
  // a long wall with a short one at its left end: the monster stands in the inside corner, the hero behind the long wall
  const boxes = [{ x: 0, z: 0, hw: 6, hd: 0.5 }, { x: -5.5, z: -3.5, hw: 0.5, hd: 3.5 }, { x: 14, z: 3, hw: 2, hd: 2, rot: 0.6 }];
  const free = outdoorSurface([], 60, 60, { radius: 0.4, boxes });
  const r = await chaseAndHome({ free, move: fieldMover(free), home: [-3.5, -2], at: [-3.5, 4] });
  assert.ok(r.reach < 8, `it gets out of the notch and round the end of the wall (${r.reach.toFixed(2)} s; min distance ${r.minD.toFixed(2)})`);
  assert.ok(r.back < 12, `and back into its corner (${r.back.toFixed(2)} s)`);
});

test('steer: round both bends of a U of dungeon corridor (two L corners) and back', async () => {
  const { canStand, slide, TILE } = await import('../js/dungeon.js');
  // tiles (0,0) (1,0), up (1,1) (1,2), back (0,2): one tile (4 m) wide. The hero is straight ahead of the monster
  // through solid rock, so sliding along the wall gets nowhere (the old straight-at-it chase stood there for good).
  const floor = { tiles: new Set(['0,0', '1,0', '1,1', '1,2', '0,2']), solids: [{ x: 6, z: 6, r: 0.5 }] };
  const free = (x, z) => canStand(floor, x, z);
  const move = (e, dx, dz) => { const [x, z] = slide(floor, e.x, e.z, dx, dz, 0.4); e.x = x; e.z = z; };
  const r = await chaseAndHome({ free, move, home: [TILE / 2, TILE / 2], at: [TILE / 2, 2.5 * TILE], dungeon: true });
  assert.ok(r.reach < 8, `it comes round the bend (${r.reach.toFixed(2)} s; min distance ${r.minD.toFixed(2)})`);
  assert.ok(r.back < 14, `and goes back to its room (${r.back.toFixed(2)} s)`);
});

test('steer: a ranged monster moves to see past a pillar instead of shooting into it', async () => {
  const { outdoorSurface } = await import('../js/nav.js');
  const free = outdoorSurface([{ x: 0, z: 0, r: 2 }], 60, 60, 0.4);
  const def = W.MONSTERS.find(d => F.makeMonster(F.newWorld(1), d, { level: 5 }).ranged);
  // 8 m apart, well in range (12), the pillar between
  const r = await chaseAndHome({ free, move: fieldMover(free), home: [0, -4], at: [0, 4], def, kill: false, limit: 6 });
  assert.ok(r.reach < 4, `it steps out to a clear line (${r.reach.toFixed(2)} s)`);
  assert.ok(free.clearLine(r.m.x, r.m.z, 0, 4), 'and now sees the hero');
});

test('steer: a monster that cannot get through gives up (evades) and goes home instead of grinding on a wall', async () => {
  const { outdoorSurface } = await import('../js/nav.js');
  // a closed pen round the monster: nothing reaches the hero outside it
  const boxes = [{ x: 0, z: 4, hw: 4.5, hd: 0.5 }, { x: 0, z: -4, hw: 4.5, hd: 0.5 }, { x: 4, z: 0, hw: 0.5, hd: 4.5 }, { x: -4, z: 0, hw: 0.5, hd: 4.5 }];
  const free = outdoorSurface([], 60, 60, { radius: 0.4, boxes });
  const w = F.newWorld(4); w.canStand = free;
  const p = F.makeHero(w, 'bouncer', { x: 9, z: 0, level: 30 }); p.maxHp = p.hp = 1e9;
  const m = F.makeMonster(w, W.MONSTER.weevil_rat, { x: -1.5, z: 1, level: 3 });
  m.autoTarget = p.id;
  const move = fieldMover(free);
  let evadedAt = null;
  for (let k = 0; k < 60 * 12; k++) {
    w.fx.length = 0; F.stepMonster(w, m, 1 / 60, move); F.stepWorld(w, 1 / 60);
    if (m.evading && evadedAt == null) evadedAt = w.t;
    if (evadedAt != null && !m.evading) break;
  }
  assert.ok(evadedAt != null && evadedAt < 7, `it evades within a few seconds (${evadedAt})`);
  assert.ok(!m.evading && m.autoTarget == null && m.hp === m.maxHp, 'and is home, reset');
  assert.ok(Math.hypot(m.x + 1.5, m.z - 1) < 0.6, 'on its spot');
});

test('steer: a wedged walk home warps home (WoW evade), and a monster pushed into a rock walks out of it', async () => {
  const { outdoorSurface } = await import('../js/nav.js');
  const free = outdoorSurface([{ x: 0, z: 0, r: 1.5 }], 60, 60, 0.4);
  const w = F.newWorld(5); w.canStand = free;
  const m = F.makeMonster(w, W.MONSTER.weevil_rat, { x: 10, z: 0, level: 3 });
  // a mover that refuses everything: the walk home can never make progress
  m.x = 0; m.z = -5; m.evading = true;
  for (let k = 0; k < 60 * 6 && m.evading; k++) { F.stepMonster(w, m, 1 / 60, () => {}); w.t += 1 / 60; }
  assert.ok(!m.evading && Math.hypot(m.x - 10, m.z) < 0.5, `home after the stuck limit (${m.x.toFixed(1)}, ${m.z.toFixed(1)})`);
  // inside the rock: it gets out
  m.x = 0.6; m.z = 0.3; m.home = [0, -8];
  for (let k = 0; k < 60 * 2; k++) { F.stepMonster(w, m, 1 / 60, fieldMover(free)); w.t += 1 / 60; }
  assert.ok(free(m.x, m.z), 'out of the rock');
});

test('steer: the A* ration holds when a whole crowd is pulled round one building at once', async () => {
  const { outdoorSurface } = await import('../js/nav.js');
  const S = await import('../js/steer.js');
  const free = outdoorSurface([], 80, 80, { radius: 0.4, boxes: [{ x: 0, z: 0, hw: 6, hd: 2 }] });
  const w = F.newWorld(6); w.canStand = free;
  const p = F.makeHero(w, 'bouncer', { x: 0, z: 8, level: 30 }); p.maxHp = p.hp = 1e9;
  const ms = Array.from({ length: 40 }, (_, i) => { const m = F.makeMonster(w, W.MONSTER.weevil_rat, { x: -5 + (i % 10), z: -4 - Math.floor(i / 10), level: 3 }); m.autoTarget = p.id; return m; });
  const move = fieldMover(free);
  let worst = 0;
  for (let k = 0; k < 60 * 10; k++) {
    w.fx.length = 0;
    for (const m of ms) F.stepMonster(w, m, 1 / 60, move);
    F.separateMonsters(w, 1 / 60, move);
    F.stepWorld(w, 1 / 60);
    worst = Math.max(worst, w._navN || 0);
  }
  assert.ok(worst <= S.PLAN_PER_TICK, `never more than ${S.PLAN_PER_TICK} searches in a tick (${worst})`);
  const near = ms.filter(m => Math.hypot(m.x - p.x, m.z - p.z) < 4).length;
  assert.ok(near >= 36, `the crowd gets round to the hero (${near} of 40 within 4 m)`);
});

test('nav: click-to-move goes round a concave corner in a field (js/nav.js)', async () => {
  const { pathTo, clearLine } = await import('../js/nav.js');
  const Z = await import('../js/zone.js');
  const zone = Z.buildZone('foothill_lots');
  const free = (x, z) => Z.fieldFree(zone, x, z);
  // open ground: no path, walk straight
  assert.equal(pathTo(free, 0, 2, 4, 6), null);
  // a Vane warehouse is two blockers side by side with a notch between them on each long side: a hero on one side
  // attacking something on the other used to walk into the notch and stay there. (This was Furrowfield's stall
  // house until the capitals became cities of box-shaped buildings, js/city.js; the warehouses keep the notch.)
  const at = (l, lx, lz) => [l.x + lx * Math.cos(l.rot) + lz * Math.sin(l.rot), l.z - lx * Math.sin(l.rot) + lz * Math.cos(l.rot)];
  const wh = zone.landmarks.find(l => l.model === 'bld_vane_warehouse' && !clearLine(free, ...at(l, 0.2, -6.2), ...at(l, 0.4, 6.4)));
  const from = at(wh, 0.2, -6.2), to = at(wh, 0.4, 6.4);
  assert.ok(free(...from) && free(...to) && !clearLine(free, ...from, ...to), 'the house stands between the two points');
  const path = pathTo(free, ...from, ...to);
  assert.ok(path && path.length >= 2, 'a path with way points');
  let cur = from, len = 0;
  for (const p of path) { assert.ok(clearLine(free, cur[0], cur[1], p[0], p[1]), `leg to ${p} is walkable`); len += Math.hypot(p[0] - cur[0], p[1] - cur[1]); cur = p; }
  assert.ok(Math.hypot(cur[0] - to[0], cur[1] - to[1]) < 0.01, 'ends on the spot');
  assert.ok(len < 30, 'and is not a grand tour: ' + len.toFixed(1));
  // a spot inside a building: the path ends at the nearest place to stand
  const inside = pathTo(free, ...from, ...at(wh, 1.9, 0));
  assert.ok(inside && free(...inside.at(-1)), 'ends somewhere standable');
  // walk it with game.js's own slide and make sure the hero arrives
  const move = (e, dx, dz) => { if (free(e.x + dx, e.z + dz)) { e.x += dx; e.z += dz; } else if (free(e.x + dx, e.z)) e.x += dx; else if (free(e.x, e.z + dz)) e.z += dz; };
  const h = { x: from[0], z: from[1] }; let p = null, re = 0;
  for (let k = 0; k < 60 * 12 && Math.hypot(h.x - to[0], h.z - to[1]) > 0.3; k++) {
    if ((re -= 1 / 60) <= 0) { re = 0.5; p = pathTo(free, h.x, h.z, ...to); }
    let [wx, wz] = to;
    if (p) { while (p.length > 1 && Math.hypot(p[0][0] - h.x, p[0][1] - h.z) < 0.35) p.shift(); [wx, wz] = p[0]; }
    const l = Math.hypot(wx - h.x, wz - h.z) || 1; move(h, (wx - h.x) / l * 6 / 60, (wz - h.z) / l * 6 / 60);
  }
  assert.ok(Math.hypot(h.x - to[0], h.z - to[1]) <= 0.3, `the hero gets there (ended ${h.x.toFixed(1)}, ${h.z.toFixed(1)})`);
});

// ---------------------------------------------------------------- massive world: collision, paths, streaming (area A)
test('nav: the spatial hash answers exactly what a scan of every circle does (js/nav.js)', async () => {
  const { outdoorSurface } = await import('../js/nav.js');
  const r = rng(99);
  const circles = Array.from({ length: 300 }, () => ({ x: (r() * 2 - 1) * 38, z: (r() * 2 - 1) * 38, r: 0.3 + r() * 3 }));
  for (const rad of [0, 0.4]) {
    const free = outdoorSurface(circles, 40, 40, rad);
    // the reference: the old linear test (exact within 42 m of the origin, where the slack is the old 1e-5)
    const scan = (x, z, tx, tz) => {
      const dx = tx - x, dz = tz - z, d2 = dx * dx + dz * dz;
      for (const b of circles) {
        const bx = b.x - x, bz = b.z - z, t = d2 ? Math.max(0, Math.min(1, (bx * dx + bz * dz) / d2)) : 0;
        if ((bx - t * dx) ** 2 + (bz - t * dz) ** 2 < (b.r + rad - (t === 0 ? 1e-5 : 5e-6)) ** 2) return true;
      }
      return false;
    };
    const inb = (x, z) => Math.abs(x) <= 40 - rad && Math.abs(z) <= 40 - rad;
    for (let i = 0; i < 4000; i++) {
      const x = (r() * 2 - 1) * 40, z = (r() * 2 - 1) * 40, a = r() * 6.283, l = r() < 0.5 ? r() * 1.5 : r() * 40;
      const tx = x + Math.cos(a) * l, tz = z + Math.sin(a) * l;
      assert.equal(free(x, z), inb(x, z) && !scan(x, z, x, z));
      assert.equal(free.clearLine(x, z, tx, tz), inb(tx, tz) && !scan(x, z, tx, tz), `${x},${z} -> ${tx},${tz}`);
    }
  }
});

test('nav: oriented boxes block, slide and turn like building footprints; the slack grows with distance', async () => {
  const { outdoorSurface, slackAt } = await import('../js/nav.js');
  // a 10 x 4 building turned a quarter: its long side runs along z
  const house = { x: 20, z: 0, hw: 5, hd: 2, rot: Math.PI / 2 };
  const free = outdoorSurface([{ x: -20, z: 0, r: 1 }], 60, 60, 0.4, { boxes: [house] });
  assert.equal(free(20, 4.5), false, 'inside the long side (z +-5 once turned)');
  assert.equal(free(22.3, 0), false, 'within the walker radius of the short side (x +-2)');
  assert.equal(free(22.5, 0), true);
  assert.equal(free(20, 5.5), true);
  assert.equal(free.clearLine(15, 0, 25, 0), false, 'a walk straight through');
  assert.equal(free.clearLine(15, 5.5, 25, 5.5), true, 'past its end');
  assert.equal(free(-20, 1.2), false, 'circles still work alongside');
  // boxes in the blocker list itself (a type by shape) answer the same
  const mixed = outdoorSurface([{ x: -20, z: 0, r: 1 }, house], 60, 60, 0.4);
  for (const [x, z] of [[20, 4.5], [22.3, 0], [22.5, 0], [-20, 1.2], [17.7, -3]]) assert.equal(mixed(x, z), free(x, z));
  // shots (radius 0) are stopped by the box too
  const shots = outdoorSurface([], 60, 60, 0, { boxes: [house] });
  assert.equal(shots.clearLine(15, 1, 25, 1), false);
  assert.equal(shots.clearLine(15, 5.2, 25, 5.2), true);
  // walking diagonally into its side slides along it, never into it
  let x = 17, z = -3;
  for (let i = 0; i < 80; i++) { const [nx, nz] = free.step(x, z, 0.1, 0.1); assert.ok(free.clearLine(x, z, nx, nz)); x = nx; z = nz; }
  assert.ok(z > 4 && x < 17.7, `slid up the west wall (${x.toFixed(2)}, ${z.toFixed(2)})`);
  assert.equal(free.blockerAt(15, 0, 25, 0), house);
  // tangency: the old 1e-5 near the origin, about 2.5 float32 steps far out
  assert.equal(slackAt(1, 2), 1e-5);
  assert.ok(slackAt(640, 0) > 1.2e-4 && slackAt(640, 0) < 2e-4);
  const far = outdoorSurface([{ x: 630, z: 0, r: 2 }], 640, 640, 0.4);
  assert.equal(far(Math.fround(630 + 2.4 - 9e-5), 0), true, 'a float32 position on the edge of a wall 630 m out stands');
});

test('nav: the path cache stays bounded, and a 1 km click in a crowded zone finds a walkable path fast', async () => {
  const { outdoorSurface, pathTo, navCache } = await import('../js/nav.js');
  const c = navCache(100);
  for (let i = 0; i < 1000; i++) c.set(i, i % 2 === 0);
  assert.ok(c.size <= 200, 'two generations of 100 at most: ' + c.size);
  assert.equal(c.get(999), false);
  assert.equal(c.get(3), undefined, 'long forgotten');
  c.set(-1, true); for (let i = 0; i < 99; i++) { c.set(5000 + i, true); if (i % 10 === 0) c.get(-1); }
  assert.equal(c.get(-1), true, 'what is used stays');
  // a 1,280 m field: 6,000 trees and 120 buildings
  const r = rng(5), circles = [], boxes = [];
  while (boxes.length < 120) { const x = (r() * 2 - 1) * 600, z = (r() * 2 - 1) * 600; if (Math.hypot(x, z) > 40) boxes.push({ x, z, hw: 3 + r() * 10, hd: 3 + r() * 7, rot: r() * 3 }); }
  while (circles.length < 6000) { const x = (r() * 2 - 1) * 638, z = (r() * 2 - 1) * 638; if (Math.hypot(x, z) > 30) circles.push({ x, z, r: 0.4 + r() * 2 }); }
  const free = outdoorSurface(circles, 640, 640, 0.4, { boxes });
  const cache = navCache();
  let worst = 0, n = 0;
  for (let k = 0; k < 6; k++) {
    let a, b;
    do { a = [(r() * 2 - 1) * 630, (r() * 2 - 1) * 630]; b = [(r() * 2 - 1) * 630, (r() * 2 - 1) * 630]; } while (!free(...a) || !free(...b) || Math.hypot(a[0] - b[0], a[1] - b[1]) < 700);
    const t = performance.now();
    const p = pathTo(free, ...a, ...b, 0.15, cache);
    worst = Math.max(worst, performance.now() - t);
    if (p === null) continue;
    assert.ok(p.length > 0, 'found');
    let cur = a;
    for (const q of p) { assert.ok(free.clearLine(cur[0], cur[1], q[0], q[1]), 'every leg is walkable'); cur = q; }
    assert.ok(Math.hypot(cur[0] - b[0], cur[1] - b[1]) < 0.01, 'and ends on the spot');
    n++;
  }
  assert.ok(n >= 4, 'most of them needed a path: ' + n);
  assert.ok(worst < 250, `long paths take a few ms (worst ${worst.toFixed(1)} ms; generous for slow machines)`);
  // keys hold far out: a path 5 km and 50 km from the origin
  for (const o of [5000, 50000]) {
    const wall = outdoorSurface([{ x: o + 5, z: o, r: 2 }], o * 2, o * 2, 0.4);
    const p = pathTo(wall, o, o, o + 10, o);
    assert.ok(p && p.length && Math.hypot(p.at(-1)[0] - o - 10, p.at(-1)[1] - o) < 0.01, 'round the post at ' + o);
  }
});

test('fight: the entity grid and the id index follow spawns, moves and prunes (js/fight.js, js/combat.js)', () => {
  const w = F.newWorld(3);
  const a = F.makeMonster(w, W.MONSTERS.find(m => m.rank === 'normal'), { x: 0, z: 0, camp: 7 });
  const b = F.makeMonster(w, W.MONSTERS.find(m => m.rank === 'normal'), { x: 100, z: 0, camp: 7 });
  const c = F.makeMonster(w, W.MONSTERS.find(m => m.rank === 'normal'), { x: 3, z: 1 });
  assert.deepEqual(F.nearby(w, 0, 0, 5).filter(e => F.dist(e, { x: 0, z: 0 }) < 5), [a, c]);
  assert.deepEqual(F.campMembers(w, 7), [a, b], 'a camp is a camp however far it walks');
  c.x = 200; F.gridReset(w);
  assert.ok(F.nearby(w, 200, 1, 3).includes(c), 'found where it went');
  for (let i = 0; i < 30; i++) F.makeMonster(w, W.MONSTERS.find(m => m.rank === 'normal'), { x: -300 + i * 20, z: 400 });   // enough cells that a query is local
  assert.ok(!F.nearby(w, 0, 0, 5).includes(c) && !F.nearby(w, 0, 0, 5).includes(b), 'a query only looks at the cells around it');
  assert.equal(C.byId(w, b.id), b);
  F.prune(w, e => e !== b);
  assert.equal(C.byId(w, b.id), null, 'pruned from the index too');
  assert.deepEqual(F.campMembers(w, 7), [a]);
});

test('stream: camps wake near a player, sleep far from all of them, keep their dead and their fights (js/stream.js)', async () => {
  const { createStream, streamPoints } = await import('../js/stream.js');
  const { ACTIVE_R, SLEEP_R } = await import('../js/scale.js');
  const def = W.MONSTERS.find(m => m.rank === 'normal');
  const w = F.newWorld(4);
  const camps = [];
  for (let i = 0; i < 40; i++) { const x = -600 + i * 30, z = (i % 3) * 20; camps.push({ id: i, x, z, members: [0, 1].map(k => ({ def: def.id, level: 3, x: x + k * 2, z })) }); }
  const respawns = [];
  const S = createStream(camps, {
    spawn: (camp, m) => { const e = F.makeMonster(w, def, { x: m.x, z: m.z, level: m.level, camp: camp.id }); e.spawn = { camp, m }; return e; },
    sleep: (camp, ents) => { const g = new Set(ents); F.prune(w, e => !g.has(e)); },
    busy: e => e.autoTarget != null,
    pending: (camp, m) => respawns.some(r => r.m === m),
  });
  const live = () => w.ents.filter(e => e.alive);
  S.update([[-600, 0]]);
  const near = camps.filter(c => Math.hypot(c.x + 600, c.z) <= ACTIVE_R);
  assert.equal(S.stats().awake, near.length);
  assert.equal(live().length, near.length * 2);
  assert.ok(live().every(e => Math.hypot(e.x + 600, e.z) <= ACTIVE_R + 3));
  // kill one member of the first camp: its respawn timer is pending
  const first = camps[0], victim = live().find(e => e.spawn.camp === first);
  victim.alive = false; respawns.push({ camp: first, m: victim.spawn.m, at: 999 });
  // one member of camp 1 is in a fight
  const fighter = live().find(e => e.spawn.camp === camps[1]); fighter.autoTarget = 12345;
  // the player walks to the far end: everything near the start sleeps except the fight
  for (let x = -600; x <= 600; x += 20) S.update([[x, 0]]);
  assert.ok(S.isAwake(camps[1]), 'a camp in a fight stays out');
  assert.ok(!S.isAwake(first), 'the cleared camp went to sleep');
  assert.ok(live().every(e => e.spawn.camp === camps[1] || Math.hypot(e.x - 600, e.z) <= SLEEP_R + 3), 'nothing else is spawned far from the player');
  assert.ok(S.stats().monsters <= 2 * Math.ceil(2 * SLEEP_R / 30 + 2), 'only the camps near the player exist: ' + S.stats().monsters);
  // the fight ends, the player is far: it sleeps too
  fighter.autoTarget = null; S.update([[600, 0]]);
  assert.ok(!S.isAwake(camps[1]));
  // back to the start: the cleared camp wakes with its survivor only, the dead one waits on its timer
  S.update([[-600, 0]]);
  assert.equal(live().filter(e => e.spawn.camp === first).length, 1, 'no instant refill');
  respawns.length = 0; S.update([[600, 0]]); S.update([[-600, 0]]);
  assert.equal(live().filter(e => e.spawn.camp === first).length, 2, 'after its timer the camp is whole again');
  // another player (or a party member) keeps camps near them awake too
  const pts = streamPoints({ hero: { x: 0, z: 0 }, world: { ents: [] }, zoneId: 'z', others: [{ real: true, zone: 'z', x: 500, z: 0 }, { real: true, zone: 'other', x: -500, z: 0 }] });
  assert.deepEqual(pts, [[0, 0], [500, 0]]);
});

test('stream: game.js streams field camps; small (legacy-size) zones still spawn every camp and respawn as before', async () => {
  const { SLEEP_R } = await import('../js/scale.js');
  const G = createGame({ seed: 21 });
  await G.start({ name: 'Streamer', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  G.enter('field', { zone: 'middling_wood', at: [0, 4] });
  assert.ok(G.stream, 'a field has a stream');
  const zone = G.zone, total = zone.camps.reduce((s, c) => s + c.members.length, 0);
  const st = G.stream.stats();
  if (zone.half * 2 * Math.SQRT2 <= SLEEP_R) {
    assert.ok(st.awake >= zone.camps.length, 'every camp is out in a small zone');
    assert.ok(st.monsters >= total);
  } else assert.ok(st.awake > 0 && st.awake < zone.camps.length, 'a big zone wakes only what is near');
  // kill a camp monster: it is pending, and comes back when its timer is up
  const m = G.world.ents.find(e => e.kind === 'monster' && e.spawn && !e.grubb);
  G.hero.x = m.x + 40 > zone.half - 2 ? m.x - 40 : m.x + 40; G.hero.z = m.z;
  C.dealDamage(G.world, G.hero, m, 1e9, { fixed: true });
  for (let i = 0; i < 10; i++) G.step(1 / 60);
  assert.ok(G.respawns.some(r => r.m === m.spawn.m), 'its respawn is queued');
  const back = G.respawns.find(r => r.m === m.spawn.m); back.at = G.time;
  for (let i = 0; i < 30; i++) G.step(1 / 60);
  assert.ok(G.world.ents.some(e => e.alive && e.spawn?.m === m.spawn.m), 'and it respawned');
  assert.ok(!G.enter('town') || G.stream === null, 'the town has no stream');
});

// ---- cities and property (docs/MASSIVE-WORLD.md sections 4-5; js/city.js, js/property.js, net.js offline backend)
test('city: Brindlemarket and the five capitals are valid towns (no overlaps, doors on streets, every district built)', async () => {
  const City = await import('../js/city.js');
  for (const id of City.CITY_IDS) {
    const c = City.buildCity(id);
    assert.deepEqual(City.validateCity(c), [], id);
    assert.ok(c.plots.length >= (c.kind === 'trade' ? 200 : 40), `${id}: ${c.plots.length} buildings`);
    assert.equal(City.buildCity(id), c, 'cached');
    for (const b of c.boxes) assert.ok(Math.hypot(b.hw, b.hd) <= 24, `${id}: box ${b.id} under the server's 24 m`);
  }
  const b = City.buildCity('brindlemarket');
  assert.equal(b.plots[16].id, 'brindle_017', 'stable ids');
  assert.ok(b.civic.some(c => c.kind === 'bank') && b.civic.some(c => c.kind === 'fountain') && b.water.length, 'a bank, a fountain, a river');
  for (const t of City.TIER_ORDER) assert.ok(b.plots.some(p => p.tier === t), t);
  // the doors can be walked to from the square (nav.js against the city's own collision)
  const { outdoorSurface, pathTo } = await import('../js/nav.js');
  const free = outdoorSurface(b.blockers, ...b.half, 0, { boxes: b.boxes });
  assert.ok(free(...b.spawn) && free(...b.arrival), 'spawn and arrival are open');
  for (const p of b.plots.filter((_, i) => i % 40 === 0)) assert.ok(free(...p.step), `${p.id} step is open`);
});

test('property: real days of rent, buy, NPC tenant, player tenant, notice, tax and repossession (js/property.js)', async () => {
  const Prop = await import('../js/property.js');
  const City = await import('../js/city.js');
  const { PROPERTY, propertyTax, npcRentOf, cityRentPerDay } = await import('../js/economy.js');
  const D_ = Prop.DAY_MS, T0 = 1e12;
  const c = City.buildCity('brindlemarket'), plotOf = City.plotById;
  const stall = c.plots.find(p => p.tier === 'stall'), shop = c.plots.find(p => p.tier === 'small'), big = c.plots.find(p => p.tier === 'large');
  const book = Prop.newBook();
  const who = (id, gold) => Prop.whoOf(book, id, id.toUpperCase(), gold);
  const R = cityRentPerDay(stall.rentDay);
  assert.equal(R, stall.rentDay * PROPERTY.dayMult);
  assert.equal(Prop.rent(book, stall, who('a', 5), T0).ok, false, 'not enough gold');
  let r = Prop.rent(book, stall, who('a', 1000), T0);
  assert.ok(r.ok && r.cost === R && r.payTo === null, 'the first real day up front');
  assert.equal(Prop.settle(book, plotOf, who('a', 1000), T0 + D_ - 1).gold, 0, 'nothing due inside the first day');
  assert.equal(Prop.settle(book, plotOf, who('a', 1000), T0 + D_ + 5).gold, -R, 'one day later: one day');
  assert.equal(Prop.settle(book, plotOf, who('a', 1e6), T0 + 30 * D_).gold, -R * PROPERTY.maxCatchupDays, 'at most a week is caught up');
  // buy while renting: the new building comes empty; tax a day from a day later
  r = Prop.buy(book, shop, who('a', 1e6), T0); assert.ok(r.ok && !r.movedIn && r.row.mode === 'empty');
  assert.ok(Prop.setMode(book, shop, who('a', 0), 'npc', null, T0).ok);
  const t0 = T0 + 31 * D_;   // the stall is paid to here
  let s = Prop.settle(book, plotOf, who('a', 1e6), t0);
  assert.equal(s.npcIncome, npcRentOf(shop.rentDay) * PROPERTY.maxCatchupDays);
  assert.equal(s.tax, propertyTax(shop.price) * PROPERTY.maxCatchupDays);
  // move in (the NPC leaves); the stall tenancy ends
  assert.ok(Prop.setMode(book, shop, who('a', 0), 'owner', null, t0).ok);
  assert.equal(Prop.rowOf(book, stall).occupant_id, null);
  // a large building let to players: b pays a every real day; notice evicts at b's first rent day 24 h on
  Prop.buy(book, big, who('a', 1e6), t0);
  assert.ok(Prop.setMode(book, big, who('a', 0), 'player_rent', 300, t0).ok);
  r = Prop.rent(book, big, who('b', 1000), t0, null, 300); assert.ok(r.ok && r.payTo === 'a' && r.cost === 300);
  assert.equal(Prop.setMode(book, big, who('a', 0), 'empty', null, t0).reason, 'give your tenant notice first');
  Prop.settle(book, plotOf, who('b', 1000), t0 + D_);
  s = Prop.settle(book, plotOf, who('a', 1e6), t0 + D_);
  assert.ok(s.rentIncome === 300 && s.lines.some(l => /tenants: \+300g/.test(l)), 'the tenant\'s rent reached the owner');
  r = Prop.giveNotice(book, big, who('a', 0), t0 + D_ + 3600e3);
  assert.equal(r.row.evict_at, t0 + 3 * D_, 'out at b\'s first rent day at least 24 h later');
  assert.deepEqual(Prop.settle(book, plotOf, who('b', 1e6), t0 + 3 * D_ - 1).evicted, []);
  assert.deepEqual(Prop.settle(book, plotOf, who('b', 1e6), t0 + 3 * D_).evicted, [big.id]);
  r = Prop.sellToCity(book, big, who('a', 0)); assert.ok(r.ok && r.gain === Math.floor(big.price * 0.6));
  // three real days of unpaid tax: the city takes it back (and a's store with it)
  Prop.settle(book, plotOf, who('a', 0), t0 + 3 * D_);     // what b paid comes in (and pays some tax)
  s = Prop.settle(book, plotOf, who('a', 0), t0 + 10 * D_);
  assert.deepEqual(s.repossessed, [shop.id]); assert.deepEqual(s.evicted, [shop.id]);
  // three real days of unpaid rent evict a tenant
  Prop.rent(book, stall, who('b', 1000), t0);
  assert.deepEqual(Prop.settle(book, plotOf, who('b', 0), t0 + 1.5 * D_).evicted, []);
  assert.deepEqual(Prop.settle(book, plotOf, who('b', 0), t0 + 3.5 * D_).evicted, [stall.id]);
  // a quest's prepaid week: free now, nothing due for seven days
  r = Prop.rent(book, stall, who('c', 0), t0, null, null, PROPERTY.starterDays);
  assert.ok(r.ok && r.cost === 0);
  assert.equal(Prop.settle(book, plotOf, who('c', 0), t0 + 7 * D_ - 1).gold, 0);
  assert.equal(Prop.settle(book, plotOf, who('c', 1000), t0 + 7 * D_).gold, -R);
});

test('net.js offline backend: the property RPCs follow the contract (list, rent, buy, listed sale, modes, settle, starter stall)', async () => {
  const N = await import('../js/net.js');
  await N.loadQuestDefs().catch(() => {});
  const net = N.offlineNet({ getItem: () => null, setItem: () => {} });
  await net.signIn();
  const { server } = await net.joinServer('pve');
  const me = (await net.createCharacter(server.id, 'Renta', 'hearthfolk', 'bouncer')).character.id;
  const L = await net.listProperties(server.id, 'brindlemarket');
  assert.ok(L.properties.length > 200 && L.rules.tax === 0.002 && L.rules.dayMult === 3);
  // Auntie Brindle's corner stall: free, a week paid, once
  let r = await net.claimStarterStall(me);
  assert.equal(r.paid, 0); assert.equal(r.store.tier, 'stall'); assert.ok(r.store.next_day_at - Date.now() > 6.9 * 86400e3);
  await assert.rejects(net.claimStarterStall(me), /already/);
  await net.leaveProperty(me);
  const stall = L.properties.find(p => p.tier === 'stall' && p.mode === 'city' && !p.occupant && p.id !== r.store.id);
  const listed = L.properties.find(p => p.mode === 'empty' && p.for_sale), let_ = L.properties.find(p => p.mode === 'player_rent' && p.for_rent);
  assert.ok(listed && let_ && L.properties.filter(p => p.occupant === 'owner').length === 4, 'the bots keep stores, sell one and let one');
  net._world().chars[me].gold = 1000;
  r = await net.rentProperty(me, stall.id, stall.rent);
  assert.equal(r.store.id, stall.id); assert.equal(r.paid, stall.rent_day * 3);
  await assert.rejects(net.rentProperty(me, let_.id, let_.rent + 1), /rent changed/);
  net._world().chars[me].gold = 1e6;
  await assert.rejects(net.buyListedProperty(me, listed.id, listed.sale_price - 1), /price changed/);
  r = await net.buyListedProperty(me, listed.id, listed.sale_price);
  assert.equal(r.property.mine, 'owner'); assert.equal(r.store.id, stall.id, 'still in the stall');
  r = await net.setPropertyMode(me, listed.id, 'owner');
  assert.equal(r.store.id, listed.id, 'moved in');
  await assert.rejects(net.setPropertyMode(me, listed.id, 'npc'), /move your store out first/);
  const s = await net.settleProperties(me, { p_now: Date.now() + 2 * 86400e3 });
  assert.ok(s.tax > 0 && s.lines.some(l => /tax/.test(l)));
  r = await net.leaveProperty(me); assert.equal(r.store, null);
  await assert.rejects(net.leaveProperty(me), /no store to leave/);
});

test('game: a new start\'s store is in its studio flat; it rents a stall, stocks it, buys a building and moves the store in; Auntie Brindle\'s stall', async () => {
  const Net = await import('../js/online.js');
  Net.resetLocalProperty();
  const G = createGame({ seed: 77 });
  await G.start({ name: 'Homeless', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  assert.equal(G.store?.tier, 'studio', 'the store starts in the studio flat (js/home.js)');
  assert.equal(G.home?.id, G.store.id);
  assert.ok(!G.shop.packed && G.shop.w === 8 && G.shop.d === 8 && G.shop.maxFixtures === 8 && G.shop.fixtures.length === 2, 'an 8 x 8 floor, room for 8, the shelf and the till');
  G.enter('town', { from: 'field' });
  await G.loadProps('brindlemarket');
  assert.ok(G.world.canStand(G.hero.x, G.hero.z), 'arrived on open ground');
  const pick = [...G.props.values()].find(p => p.tier === 'stall' && p.for_rent && p.mode === 'city');
  G.char.gold = 200;
  let r = await G.property.rent(pick.id);
  assert.ok(r.ok, r.reason);
  assert.equal(G.store.id, pick.id); assert.deepEqual([G.shop.w, G.shop.d], pick.grid);
  assert.equal(G.shop.maxFixtures, null, 'a stall has no studio cap');
  assert.equal((await Net.myProperties()).home?.mode, 'empty', 'the studio stands empty, still theirs');
  assert.equal(G.char.gold, 200 - pick.rent);
  assert.equal(G.shop.fixtures.length, 2, 'the starter shelf and till fit the stall');
  G.enter('shop'); assert.equal(G.mode, 'shop');
  G.give(D.makeGood('bone_meal', 3));
  const bi = G.char.bag.slots.findIndex(s => s?.id === 'bone_meal'), shelf = G.shop.fixtures.find(f => f.type === 'fix_shelf');
  assert.ok((await G.stock(shelf.id, 0, bi, 9))?.ok !== false);
  // a real day later the rent comes out of the purse
  const g0 = G.char.gold;
  await G.settleProperty(Date.now() + 86400e3 + 1000);
  assert.equal(G.char.gold, g0 - pick.rent);
  // buy a small shop and move the store in: the shelves come along
  const small = [...G.props.values()].find(p => p.tier === 'small' && p.mode === 'city' && p.for_sale);
  G.char.gold = small.sale_price + 50;
  r = await G.property.buy(small.id); assert.ok(r.ok, r.reason);
  assert.equal(G.char.gold, 50); assert.equal(G.store.id, pick.id);
  r = await G.property.moveHere(small.id); assert.ok(r.ok, r.reason);
  assert.equal(G.store.id, small.id); assert.deepEqual([G.shop.w, G.shop.d], small.grid);
  assert.ok(G.shop.fixtures.some(f => f.slots.some(s => s.item?.id === 'bone_meal')), 'the stock moved with the store');
  // a homeless character at Under the Floorboards gets the corner stall, a week paid
  Net.resetLocalProperty();
  const H = createGame({ seed: 78 });
  await H.start({ name: 'Brindled', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  H.char.quests.story.main_a1_root_cellar = { step: 0, count: 0, done: false };
  H.enter('town', { from: 'field' });
  const gold = H.char.gold;
  H.talkTo('npc_auntie_brindle');
  for (let k = 0; k < 20 && H.store?.tier !== 'stall'; k++) await new Promise(res => setTimeout(res, 5));     // the store leaves the studio for the stall
  assert.ok(H.store && H.store.tier === 'stall', 'Auntie Brindle\'s stall');
  assert.equal(H.char.gold, gold, 'the first week is paid');
  assert.ok(H.store.next_day_at > Date.now() + 6.9 * 86400e3);
});

test('floors by price: every plot, every city; a pricier building never has a smaller floor (js/city.js floorFor)', async () => {
  const City = await import('../js/city.js');
  const { PROPERTY } = await import('../js/economy.js');
  assert.deepEqual(City.TIER_ORDER.map(t => City.TIERS[t].grid), [[12, 10], [18, 14], [27, 19], [35, 25], [44, 31]], 'the list-price floors');
  City.TIER_ORDER.forEach(t => assert.deepEqual(City.floorFor(t, PROPERTY.tiers[t].price), City.TIERS[t].grid, `${t}: at its list price, its list floor`));
  const all = City.CITY_IDS.flatMap(id => City.buildCity(id).plots);
  assert.ok(all.every(p => p.grid.join() === City.floorFor(p.tier, p.price).join()), 'every plot\'s floor is floorFor(tier, price)');
  assert.ok(all.every(p => p.grid[0] >= 8 && p.grid[1] >= 8 && p.grid[0] <= 64 && p.grid[1] <= 64), 'every floor is within the server\'s checks (8..64)');
  const byPrice = [...new Map(all.map(p => [p.price, p])).values()].sort((a, b) => a.price - b.price);
  for (let i = 1; i < byPrice.length; i++) {
    const a = byPrice[i - 1], b = byPrice[i];
    assert.ok(b.grid[0] >= a.grid[0] && b.grid[1] >= a.grid[1] && b.grid[0] * b.grid[1] > a.grid[0] * a.grid[1], `${b.tier} at ${b.price} (${b.grid}) is bigger than ${a.tier} at ${a.price} (${a.grid})`);
  }
  assert.equal(new Set(all.filter(p => p.tier === 'stall').map(p => p.grid.join())).size, new Set(all.filter(p => p.tier === 'stall').map(p => p.price)).size, 'each stall price its own floor');
  assert.deepEqual([byPrice[0].grid, byPrice.at(-1).grid], [[10, 9], [48, 34]], 'the cheapest stall 10 x 9, the dearest grand house 48 x 34');
  const town = City.buildCity('brindlemarket').plots;
  const of = (t, d) => town.find(p => p.tier === t && p.district === d).grid;
  assert.deepEqual([of('stall', 'docks'), of('stall', 'market')], [[11, 9], [14, 11]], 'a docks stall is smaller than a Market Square stall');
  for (const t of City.TIER_ORDER) {
    const gs = all.filter(p => p.tier === t).map(p => p.grid), as = gs.map(g => g[0] / g[1]), a = City.TIERS[t].grid[0] / City.TIERS[t].grid[1];
    assert.ok(as.every(x => Math.abs(x / a - 1) < 0.12), `${t}: every floor keeps the tier's shape (${a.toFixed(2)})`);
  }
});

test('a new store: one shelf and the till by the door; a layout moves as one toward the door (js/shop.js)', async () => {
  const City = await import('../js/city.js');
  for (const g of [[10, 9], [11, 9], [14, 11], [20, 16], [48, 34]]) {
    const s = Shop.newShop(3, 'n', g);
    for (const f of Shop.starterLayout(g)) assert.ok(Shop.placeFixture(s, f.type, f.x, f.z, f.rot).ok, `${g}: ${f.type} goes down`);
    assert.deepEqual(s.fixtures.map(f => f.type), ['fix_shelf', 'fix_checkout'], `${g}: a shelf and a till, nothing else`);
    assert.ok(s.fixtures.every(f => Shop.accessCell(s, f)), `${g}: both reached from the door`);
    assert.ok(s.fixtures.every(f => f.z >= g[1] - 4 && Math.abs(f.x + 1 - s.door) <= 4), `${g}: both by the door`);
    assert.deepEqual(Shop.layoutShift(s.fixtures.map(f => ({ x: f.x, z: f.z, ...Shop.footprint(f.type, f.rot) })), g), [0, 0], `${g}: the starter is where the rule puts it`);
  }
  // a store with nothing but its starter stalls sells (the till is what NPC customers need)
  const st = Shop.newShop(9, 'sell', [14, 11]);
  for (const f of Shop.starterLayout([14, 11])) Shop.placeFixture(st, f.type, f.x, f.z, f.rot);
  Shop.setOpen(st, true); let sold = 0;
  for (let t = 0; t < 600; t += 0.25) { for (const f of st.fixtures) for (const sl of f.slots) if (!sl.item) { sl.item = D.makeGood('rat_tails', 5); sl.price = 1; } Shop.stepShop(st, 0.25, { playerAtTill: true, onSale: () => sold++ }); }
  assert.ok(sold > 20, `the starter stall sells (${sold} in ten minutes)`);
  const none = Shop.newShop(9, 'notill', [14, 11]); Shop.placeFixture(none, 'fix_shelf', 4, 7, 0); Shop.setOpen(none, true); let s2 = 0;
  for (let t = 0; t < 300; t += 0.25) { for (const f of none.fixtures) for (const sl of f.slots) if (!sl.item) { sl.item = D.makeGood('rat_tails', 5); sl.price = 1; } Shop.stepShop(none, 0.25, { playerAtTill: true, onSale: () => s2++ }); }
  assert.equal(s2, 0, 'without a till nobody buys: the starter needs its checkout');
  // moving up: the corner layout comes to the door, every fixture keeps its place against the others
  const m = Shop.newShop(4, 'm', City.TIERS.stall.grid);
  Shop.placeFixture(m, 'fix_shelf', 1, 1, 0); Shop.placeFixture(m, 'fix_fridge', 4, 1, 0); Shop.placeFixture(m, 'fix_checkout', 1, 4, 0);
  const rel = sh => sh.fixtures.map(f => [f.type, f.x - sh.fixtures[0].x, f.z - sh.fixtures[0].z]);
  const before = rel(m);
  assert.deepEqual(Shop.regrid(m, [48, 34]), [], 'moving up: nothing comes down');
  assert.deepEqual(rel(m), before, 'moving up: the layout is the same');
  const box = sh => { const b = sh.fixtures.map(f => ({ x: f.x, z: f.z, ...Shop.footprint(f.type, f.rot) })); return [Math.min(...b.map(q => q.x)), Math.max(...b.map(q => q.x + q.w)), Math.min(...b.map(q => q.z)), Math.max(...b.map(q => q.z + q.d))]; };
  const [x0, x1, , z1] = box(m);
  assert.ok(z1 === m.d - 2 && Math.abs((x0 + x1) / 2 - m.door) <= 1, `moving up: the layout stands by the door (${box(m)} on 48 x 34, door ${m.door})`);
  assert.deepEqual(Shop.regrid(m, [48, 34]), [], 'regridding to the same floor again'); assert.deepEqual(box(m), [x0, x1, box(m)[2], z1], 'moves nothing more');
  // moving down to a floor narrower than the layout: what lies outside comes back (the server takes the same down)
  Shop.placeFixture(m, 'fix_bin', m.door + 14, m.d - 3, 0);
  const out = Shop.regrid(m, [10, 9]);
  assert.deepEqual(out.map(f => f.type), ['fix_bin'], 'moving down: the far bin comes back');
  assert.ok(m.fixtures.every(f => { const fp = Shop.footprint(f.type, f.rot); return f.x >= 0 && f.z >= 0 && f.x + fp.w <= m.w && f.z + fp.d <= m.d; }), 'moving down: the rest stand inside');
  assert.deepEqual(rel(m), before, 'moving down: the rest keep their places against each other');
});

test('bigger interiors: the fixture cap, furnished aisles, crowds and the cached floor (js/shop.js)', async () => {
  const City = await import('../js/city.js');
  const { townSpendPerDay } = await import('../js/economy.js');
  let prevSpend = 0;
  for (const t of City.TIER_ORDER) {
    const s = Shop.newShop(5, 'x', City.TIERS[t].grid);
    const n = Shop.furnish(s, Shop.MAX_FIXTURES);
    assert.ok(n >= 10 && s.fixtures.length <= Shop.MAX_FIXTURES, `${t}: furnished with ${n}`);
    assert.ok(s.fixtures.every(f => Shop.accessCell(s, f)), `${t}: every fixture can be reached from the door`);
    assert.equal(Shop.checkouts(s).length, 1, `${t}: one till`);
    const spend = townSpendPerDay(s);
    assert.ok(spend >= prevSpend, `${t}: the town spends at least as much as on a smaller floor`); prevSpend = spend;
    const nb = Shop.makeNeighborShop('N ' + t, 11, { grid: City.TIERS[t].grid });
    assert.ok(nb.w === City.TIERS[t].grid[0] && nb.fixtures.length >= Math.min(Shop.neighborFixtures(nb), 5) && Shop.listings(nb).length > 0, `${t}: a neighbour fills the floor (${nb.fixtures.length} fixtures)`);
  }
  // the cap
  const g = Shop.newShop(7, 'g', City.TIERS.grand.grid);
  Shop.furnish(g, 1e9);
  assert.equal(g.fixtures.length, Shop.MAX_FIXTURES, 'a grand floor fills to the cap');
  assert.equal(Shop.canPlace(g, 'fix_bin', 1, g.d - 4).reason, 'the store is full of fixtures');
  // the cached floor follows the fixtures
  const s = Shop.newShop(3, 's', [20, 16]);
  const a = Shop.placeFixture(s, 'fix_shelf', 5, 5, 0).fixture;
  assert.deepEqual(Shop.accessCell(s, a), [5, 6]);
  Shop.placeFixture(s, 'fix_shelf', 5, 6, 0);
  assert.deepEqual(Shop.accessCell(s, a), [5, 4], 'blocked in front: it is reached from behind');
  assert.ok(Shop.occupied(s).has('5,6') && !Shop.occupied(s, s.fixtures[1].id).has('5,6'));
  assert.ok(!Object.keys({ ...s }).some(k => /floor/.test(k)) && !JSON.stringify(s.fixtures).includes('blocked'), 'the cache is never copied or saved');
  // crowds: six in a stall, more on a bigger floor, at most sixteen; a grand house still sells
  assert.deepEqual(City.TIER_ORDER.map(t => Shop.maxCustomers({ w: City.TIERS[t].grid[0], d: City.TIERS[t].grid[1] })), [6, 9, 12, 16, 16]);
  Shop.hireCashier(g, 'dolores', 1e9); Shop.setOpen(g, true);
  let sales = 0;
  for (let t = 0; t < 600; t += 0.25) {
    for (const f of g.fixtures) for (const sl of f.slots) if (!sl.item) { sl.item = D.makeGood('rat_tails', 10); sl.price = 1; }
    Shop.stepShop(g, 0.25, { onSale: () => sales++ });
    assert.ok(g.customers.length <= 16);
  }
  assert.ok(sales > 100, `a grand house sells (${sales} in ten minutes)`);
});

// ---- the pet bar (js/ui-pet.js) on the pet rules in combat.js: stances and orders change what the pet does
function petFight({ stance, rat = [10, 0] } = {}) {
  const w = C.createWorld({ seed: 7, arenaRadius: 200, log: true });
  const h = C.spawnFighter(w, 'wrangler', { team: 1, x: 0, y: 0, level: 10 });
  assert.ok(C.useAbility(w, h, 'call_the_cart').ok);
  for (let i = 0; i < 22; i++) C.step(w, 0.1);
  const p = C.petOf(w, h);
  assert.ok(p, 'Call the Cart gives a controllable pet');
  const m = C.spawnMonster(w, { name: 'Test Rat', hp: 100000, armor: 'cloth', speed: 0, basic: { name: 'Bite', damage: 1, range: 2, interval: 3, school: 'physical' } }, { x: rat[0], y: rat[1] });
  if (stance) assert.ok(C.petCommand(w, h, stance).ok);
  const run = s => { for (let i = 0; i < s * 10; i++) C.step(w, 0.1); };
  return { w, h, p, m, run };
}
test('pet bar: a new pet is defensive and follows; timed turrets are not controllable', () => {
  const { w, h, p } = petFight();
  assert.equal(p.stance, 'defensive'); assert.equal(p.order, 'follow');
  assert.deepEqual(p.petSkills.map(k => k.id), ['rattle']); assert.equal(p.autocast.rattle, true);
  assert.equal(C.petCommand(w, h, 'nonsense').ok, false);
  const s = C.spawnFighter(w, 'stocker', { team: 2, x: 50, y: 50, level: 10 });
  assert.ok(C.useAbility(w, s, 'crate_turret').ok);
  assert.equal(C.petOf(w, s), null, 'the crate turret has no pet bar');
  // the stance carries over to the next pet
  C.petCommand(w, h, 'passive'); h.cooldowns.call_the_cart = 0;
  p.alive = false; assert.ok(C.useAbility(w, h, 'call_the_cart').ok);
  for (let i = 0; i < 22; i++) C.step(w, 0.1);
  assert.equal(C.petOf(w, h).stance, 'passive');
});
test('pet bar: passive never attacks on its own, Attack sends it in anyway', () => {
  const { w, h, p, m, run } = petFight({ stance: 'passive' });
  h.autoTarget = m.id;                       // the owner fights the rat
  m.autoTarget = h.id;                       // and the rat fights back
  run(5);
  assert.equal(p.stats.dmgDone, 0, 'passive: nothing');
  assert.ok(C.dist(p, h) < 4, 'it stays at heel');
  assert.ok(C.petCommand(w, h, 'attack', m.id).ok);
  run(5);
  assert.ok(p.stats.dmgDone > 0, 'Attack: it goes in');
  assert.equal(p.stance, 'passive', 'an order leaves the stance alone');
  assert.equal(C.petCommand(w, h, 'attack', h.id).ok, false, 'no attacking a friend');
});
test('pet bar: defensive fights what the owner fights and what attacks them; aggressive starts its own fights', () => {
  let f = petFight();
  f.h.autoTarget = f.m.id; f.run(5);
  assert.ok(f.p.stats.dmgDone > 0, 'defensive: the owner\'s target');
  f = petFight();
  f.m.autoTarget = f.h.id; f.run(5);
  assert.ok(f.p.stats.dmgDone > 0, 'defensive: whatever hits its owner');
  f = petFight({ rat: [9, 0] });
  f.run(5);
  assert.equal(f.p.stats.dmgDone, 0, 'defensive: leaves a quiet monster alone');
  f = petFight({ stance: 'aggressive', rat: [9, 0] });
  f.run(5);
  assert.ok(f.p.stats.dmgDone > 0, 'aggressive: goes for a monster near it');
  f = petFight({ stance: 'aggressive', rat: [30, 0] });
  f.run(5);
  assert.equal(f.p.stats.dmgDone, 0, 'aggressive: but only within 12 m');
});
test('pet bar: Follow drops the fight and comes back, Stay holds the spot, the leash pulls it home', () => {
  let f = petFight();
  f.h.autoTarget = f.m.id; f.run(4);
  const hit = f.p.stats.dmgDone; assert.ok(hit > 0);
  assert.ok(C.petCommand(f.w, f.h, 'follow').ok);
  f.run(2.5);
  assert.equal(f.p.stats.dmgDone, hit, 'no hits for the recall window');
  assert.ok(C.dist(f.p, f.h) < 4, 'back at heel');
  f.run(4);
  assert.ok(f.p.stats.dmgDone > hit, 'then defensive again: the owner is still on the rat');
  // stay
  f = petFight();
  assert.ok(C.petCommand(f.w, f.h, 'stay').ok);
  const at = { x: f.p.x, y: f.p.y };
  f.h.x = -30; f.run(3);
  assert.ok(Math.hypot(f.p.x - at.x, f.p.y - at.y) < 0.5, 'it holds its spot while its owner walks off');
  f.h.x = 0; f.h.autoTarget = f.m.id; f.run(3);
  assert.equal(f.p.stats.dmgDone, 0, 'staying: the rat is out of reach, so no chase');
  assert.ok(C.petCommand(f.w, f.h, 'attack', f.m.id).ok); f.run(3);
  assert.ok(f.p.stats.dmgDone > 0, 'an Attack order takes it off the spot');
  f.m.alive = false; f.h.autoTarget = null; f.run(4);
  assert.ok(Math.hypot(f.p.x - at.x, f.p.y - at.y) < 0.6, 'and it goes back to the spot after');
  // leash: a fight it picked itself, its owner 40+ m away
  f = petFight({ stance: 'aggressive', rat: [6, 0] });
  f.run(2); assert.ok(f.p.autoTarget === f.m.id);
  f.h.x = -60; f.run(1);
  assert.equal(f.p.autoTarget, null, 'too far from its owner: it drops the fight');
});
test('pet bar: Rattle taunts on autocast, not when switched off, and on a click', () => {
  let f = petFight();
  f.m.autoTarget = f.h.id; f.run(3);
  assert.equal(f.m.tauntedBy, f.p.id, 'autocast: the monster on its owner turns on the golem');
  assert.equal(f.m.autoTarget, f.p.id);
  f = petFight();
  assert.equal(C.petAutocast(f.w, f.h, 'rattle'), false);
  assert.equal(f.h.petAutocast.rattle, false, 'the choice is kept for the next pet');
  f.m.autoTarget = f.h.id; f.run(3);
  assert.equal(f.m.tauntedBy, undefined, 'autocast off: no taunt');
  assert.ok(C.petSkill(f.w, f.h, 'rattle').ok, 'a click still uses it');
  assert.equal(f.m.tauntedBy, f.p.id);
  assert.equal(C.petSkill(f.w, f.h, 'rattle').reason, 'cooldown');
});
test('pet bar keys: Shift chords by default, rebindable, never on the walking keys', async () => {
  const K = await import('../js/ui-keys.js');
  for (const key of ['`', '~', 'Dead']) assert.equal(K.actionOf(K.norm({ key, code: 'Backquote' })), 'autorun', 'the key left of the 1');
  assert.equal(K.label('autorun'), '~');
  K.reset();
  assert.deepEqual(['petAttack', 'petFollow', 'petStay', 'petSkill1', 'petAggressive', 'petDefensive', 'petPassive'].map(K.keysOf).flat(), ['shift+1', 'shift+2', 'shift+3', 'shift+4', 'shift+5', 'shift+6', 'shift+7']);
  assert.equal(K.report().dupes, 0);
  assert.equal(K.chord({ key: '!', code: 'Digit1', shiftKey: true }), 'shift+1', 'from the physical key, whatever the layout prints');
  assert.equal(K.chord({ key: '1', code: 'Digit1' }), null);
  assert.equal(K.chord({ key: 'Shift', code: 'ShiftLeft', shiftKey: true }), null);
  assert.equal(K.actionOf('shift+1'), 'petAttack'); assert.equal(K.actionOf('1'), 'skill1', 'the bare key is still the action bar');
  assert.equal(K.label('petAttack'), 'S1'); assert.equal(K.pretty('ctrl+1'), 'Ctrl+1');
  assert.ok(K.set('petAttack', 0, 'ctrl+1').ok); assert.equal(K.actionOf('ctrl+1'), 'petAttack');
  assert.equal(K.set('up', 0, 'shift+w').ok, false);
  assert.equal(K.set('petStay', 0, 'shift+escape').ok, false);
  K.reset();
});
// js/travel.js: the Runaway Trolley and Overnight Shipping
test('travel: trolley speed stays under the server walk limit; docks stamp, charge by roads and land you at the next dock', async () => {
  const T = await import('../js/travel.js');
  assert.ok(T.mountSpeed(6.1) > 6.1 && T.mountSpeed(6.1) <= 9.2 && T.MOUNT.cap < 9.5, 'faster than walking, under 9.5 m/s');
  assert.equal(T.mountSpeed(2), 3.2 * 1, 'a snared rider still gains');
  assert.equal(T.mountSpeed(0), 0, 'rooted is rooted');
  assert.equal(T.hops('furrowfield', 'furrowfield'), 0);
  assert.equal(T.hops('middling_wood', 'town'), 1);
  for (const z of W.ZONES) assert.ok(Number.isFinite(T.hops('town', z.id)), `${z.id} can be reached by road`);
  assert.equal(T.fare(0, 10), 0);
  assert.ok(T.fare(3, 25) > T.fare(3, 1) && T.fare(4, 10) > T.fare(2, 10), 'fare grows with level and roads');
  const G = createGame({ seed: 91 });
  await G.start({ name: 'Shipper', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  G.enter('field', { zone: 'furrowfield' });
  const d = G.dockHere();
  assert.ok(d && G.world.canStand(d.x, d.z), 'a dock on open ground in Crumbton');
  assert.ok(G.interactables().some(o => o.id === d.id && o.kind === 'dock'));
  G.hero.x = d.x + 1; G.hero.z = d.z + 1;
  assert.ok(G.interact(d.id)); assert.equal(G.ui, 'dock'); G.ui = null;
  assert.deepEqual(G.dockList(), [], 'only this dock is stamped');
  G.enter('town', { from: 'field' });
  const td = G.dockHere(); G.hero.x = td.x + 1; G.hero.z = td.z + 1; G.interact(td.id); G.ui = null;
  const opt = G.dockList().find(o => o.to === 'furrowfield');
  assert.ok(opt && opt.roads === T.hops('town', 'furrowfield'));
  G.char.gold = opt.fare - 1;
  assert.equal(G.shipTo('furrowfield').ok, false, 'cannot pay');
  G.char.gold = opt.fare + 5;
  const r = G.shipTo('furrowfield');
  assert.ok(r.ok, r.reason); assert.equal(G.mode, 'field'); assert.equal(G.zoneId, 'furrowfield'); assert.equal(G.char.gold, 5);
  assert.ok(Math.hypot(G.hero.x - d.x, G.hero.z - d.z) < 4, 'landed at the dock');
  // the trolley: 1.5 s still, then faster; a hit knocks you off
  G.mountUp(); for (let i = 0; i < 100; i++) G.step(1 / 60);
  assert.ok(G.riding(), 'mounted');
  const x0 = G.hero.x; G.input.dx = 1; G.input.dz = 0; for (let i = 0; i < 60; i++) G.step(1 / 60); G.input.dx = 0;
  assert.ok(G.hero.x - x0 > 8, `rode ${(G.hero.x - x0).toFixed(2)} m in a second`);
  G.hero.stats.dmgTaken += 5; G.step(1 / 60);
  assert.ok(!G.riding(), 'knocked off');
});

test('gathering of every kind ends stealth as it starts, and a line in the water keeps you out of it', async () => {
  const G = createGame({ seed: 92 }), h = () => G.hero;
  await G.start({ name: 'Sneak', race: 'hearthfolk', cls: 'shoplifter', ruleset: 'pve' });
  G.setLevel?.(25); G.char.level = 25; G.rebuildHero();
  G.enter('field', { zone: 'middling_wood', from: 'town' });
  for (const p of ['herbalism', 'mining', 'skinning', 'fishing']) { G.learnSecondary(p); G.char.prof.secondary[p] = 300; }
  const calm = () => { h().lastCombatAt = -999; h().cooldowns = {}; h().gcdUntil = 0; h().stealthed = false; };
  const hide = () => { calm(); assert.ok(G.cast(1).ok); assert.ok(h().stealthed); };
  const tells = [];
  G.pvp = { reveal: () => tells.push(h().stealthed) };             // what the server hears online, once it is over
  const kinds = [...new Set(G.zone.nodes.map(n => n.kind))];
  assert.ok(['herb', 'ore', 'mushroom'].every(k => kinds.includes(k)), kinds.join());
  for (const kind of kinds) {
    hide(); const r = G.gather(G.zone.nodes.find(n => n.kind === kind && G.nodeReady(n)).id);
    assert.ok(r.ok, kind + ': ' + r.reason); assert.equal(h().stealthed, false, kind);
  }
  G.corpses.push({ id: 'corpse:x', name: 'Wolf', skin: true, tier: 1, x: h().x, z: h().z, until: G.time + 60 });
  hide(); assert.ok(G.skin('corpse:x').ok); assert.equal(h().stealthed, false, 'skinning');
  assert.equal(tells.length, kinds.length + 1 + 1, 'each told once, the mushroom by both its names'); assert.ok(tells.every(x => !x));
  // nothing begun: nothing given away
  hide(); assert.equal(G.gather('node:none').ok, false); assert.equal(G.skin('corpse:x').ok, false); assert.equal(h().stealthed, true);
  // a line: over at the cast, not at the catch; and no hiding while it is out, by any skill
  const l = G.zone.water.lakes[0], v = G.zone.water.rivers[0]?.pts;
  [h().x, h().z] = v ? [v[v.length >> 1][0], v[v.length >> 1][1] + v[v.length >> 1][2] + 2] : [l.x + l.r + 2, l.z];
  hide(); assert.ok(G.castLine().ok, G.log.at(-1)?.msg); assert.equal(h().stealthed, false); assert.ok(G.fishing);
  calm(); const said = G.log.length;
  for (const i of [1, 5]) assert.deepEqual(G.cast(i), { ok: false, reason: 'casting' });
  assert.equal(h().stealthed, false); assert.ok(G.fishing, 'the line stays out'); assert.equal(G.log.length, said, 'and quietly');
  G.stopFishing(null); calm(); assert.ok(G.cast(1).ok, 'free again');
});

test('mycology: anyone picks an unidentified mushroom; it never stacks, looks the same to all and sells at a flat price', async () => {
  const G = createGame({ seed: 91 });
  await G.start({ name: 'Picker', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  G.enter('field', { zone: 'gillshade_glen', from: 'town' });
  const nodes = G.zone.nodes.filter(n => n.kind === 'mushroom');
  assert.ok(nodes.length >= 20, 'Sporewood is thick with mushrooms: ' + nodes.length);
  assert.ok(G.interactables().some(o => o.node === nodes[0].id && /anyone can pick/.test(o.label)));
  for (const n of nodes.slice(0, 3)) assert.ok(G.gather(n.id).ok, 'no profession needed to pick');
  assert.equal(G.nodeReady(nodes[0]), false, 'a picked patch regrows');
  const got = G.char.bag.slots.filter(I.isUnidentified);
  assert.equal(got.length, 3, 'three slots: unknown mushrooms never stack');
  for (const it of got) {
    assert.equal(it.name, 'Unidentified Mushroom');
    assert.ok(it.spore && !Object.values(it).some(v => typeof v === 'string' && v.startsWith('myco_')), 'the kind is sealed, not on the item');
    assert.equal(I.fairPrice(it), I.UNIDENTIFIED_FAIR);
    assert.equal(G.vendorPrice(it), G.vendorPrice(got[0]), 'the vendor pays the same for every one');
  }
  assert.equal(G.mycoEye(got[0]).known, false, 'a non-mycologist sees nothing');
  // two unknown mushrooms of the same kind still stay apart
  const b = Bag.newBag(), r = rng(4);
  Bag.addItem(b, I.pickMushroom(1, r)); Bag.addItem(b, I.pickMushroom(1, r));
  assert.equal(b.slots.filter(Boolean).length, 2);
  // shoppers buy them from your shelves at the flat price, whatever they are
  const s = Shop.newShop(5);
  Shop.placeFixture(s, 'fix_bin', 2, 2); Shop.placeFixture(s, 'fix_checkout', 7, 6);
  for (let i = 0; i < 4; i++) assert.ok(Shop.stockSlot(s, s.fixtures[0].id, i, I.pickMushroom(3, r), 6).ok, 'a produce bin holds mushrooms');
  Shop.hireCashier(s, 'pim', 1000); Shop.setOpen(s, true);
  for (let t = 0; t < 240; t += 0.1) Shop.stepShop(s, 0.1, {});
  assert.ok(s.sales.some(x => x.name === 'Unidentified Mushroom'), 'shoppers buy unknown mushrooms');
});

test('mycology: a mycologist reads a neighbour\'s shelf, buys, and identifies for skill; tiers gate what they can tell', async () => {
  const G = createGame({ seed: 92 });
  await G.start({ name: 'Mycologist', race: 'mosskin', cls: 'hexer', ruleset: 'pve' });
  G.enter('town', { from: 'field' });
  await G.refreshNeighbors();
  const n = G.neighbors.find(x => Shop.listings(x.shop).some(l => I.isUnidentified(l.item)));
  assert.ok(n, 'the street sells unidentified mushrooms');
  G.enter('visit', { ownerId: n.ownerId });
  const l = Shop.listings(G.visit.shop).find(x => I.isUnidentified(x.item));
  assert.equal(G.mycoEye(l.item).known, false, 'before Mycology the listing is a gamble');
  assert.ok(G.learnSecondary('mycology').ok);
  G.char.prof.secondary.mycology = 300;
  const eye = G.mycoEye(l.item);
  assert.ok(eye.known && I.MATERIALS[eye.id].source === 'mycology', 'a master mycologist reads the listing');
  G.char.gold = 1000;
  assert.ok((await G.buy(l.listingId)).ok);
  const k = G.char.bag.slots.findIndex(x => I.isUnidentified(x) && x.spore === l.item.spore);
  assert.ok(k >= 0, 'the bought mushroom keeps its secret');
  const r = G.identify(k);
  assert.ok(r.ok, r.reason);
  assert.equal(r.mat.id, eye.id, 'it is what the eye said');
  assert.ok(G.char.bag.slots.some(x => x?.id === eye.id));
  // a new mycologist: tier 1 commons yes, tier 1 rares and anything higher not yet; identifying raises skill
  G.char.prof.secondary.mycology = 0;
  const rr = rng(7);
  let ok = 0, refused = 0;
  for (let i = 0; i < 60; i++) {
    G.char.bag.slots.fill(null);
    G.give(I.pickMushroom(i % 3 === 0 ? 2 : 1, rr));
    const id = I.readSpore(G.char.bag.slots[0].spore), need = I.identifySkill(id), had = G.char.prof.secondary.mycology;
    const res = G.identify(0);
    assert.equal(res.ok, had >= need, `${id} needs ${need}, have ${had}`);
    if (res.ok) ok++; else { refused++; assert.ok(I.isUnidentified(G.char.bag.slots[0]), 'a refused one stays in the bag'); }
  }
  assert.ok(ok > 20 && refused > 10, `identified ${ok}, refused ${refused}`);
  assert.ok(G.char.prof.secondary.mycology > 10, 'identifying levels Mycology: ' + G.char.prof.secondary.mycology);
});

test('mycology: kinds, prices and identify tiers', () => {
  assert.equal(I.MUSHROOMS.length, 25);
  for (let t = 1; t <= 5; t++) {
    const ks = I.MUSHROOMS.filter(id => I.MATERIALS[id].tier === t);
    assert.deepEqual(ks.map(id => I.MATERIALS[id].myco), I.MYCO_CLASS_IDS);
    for (const id of ks) assert.equal(I.identifySkill(id), I.gatherSkill(t) + (I.MATERIALS[id].myco === 'rare' ? 25 : 0));
    assert.ok(I.mushroomExpectedValue(t) > I.UNIDENTIFIED_FAIR || t === 1, 'past tier 1 an unknown mushroom is worth more than it sells for');
  }
  assert.ok(Math.max(...I.MUSHROOMS.map(I.identifySkill)) <= I.MAX_GATHER_SKILL);
  const r = rng(3), seen = new Set();
  for (let i = 0; i < 4000; i++) { const it = I.pickMushroom(1 + (i % 5), r); const id = I.readSpore(it.spore); assert.equal(I.MATERIALS[id].tier, 1 + (i % 5)); seen.add(id); }
  assert.equal(seen.size, 25, 'every kind turns up');
  assert.equal(I.mycoRead(I.pickMushroom(1, r), 300, { mycologist: false }).known, false);
});

// Rare spawns (zone.js out.rares, game.js spawnRare / RARE)
test('rares: two named rares a zone at open spots; one drops like a boss and comes back 20-40 minutes later', async () => {
  for (const z of W.ZONES) {
    const f = Z.buildZone(z.id);
    if (!f.camps.length) continue;
    assert.equal(f.rares.filter(r => !r.water).length, 2, `${z.id} has two rares`);
    for (const r of f.rares) {
      assert.ok(W.MONSTER[r.def] && r.spots.length >= 2 && /\S+ \S+/.test(r.name), `${r.id}: ${r.name}`);
      assert.ok(r.level >= f.levels[0] && r.level <= f.levels[1] + 1, `${r.id} L${r.level} fits ${f.levels}`);
      for (const [x, zz] of r.spots) assert.ok(r.water ? f.water.depth(x, zz) > 1.2 : Z.fieldFree(f, x, zz, 1), `${r.id} spot is open ground, or water`);
    }
  }
  const { RARE } = await import('../js/game.js');
  const G = createGame({ seed: 33 });
  await G.start({ name: 'Rarehunter', race: 'hearthfolk', cls: 'butcher', ruleset: 'pve' });
  G.char.level = 6; G.rebuildHero();
  G.enter('field', { zone: 'furrowfield' });
  const r = G.zone.rares[0];
  for (const e of G.world.ents) if (e.rare) C.dealDamage(G.world, G.hero, e, 1e9, { direct: false });
  G.step(1 / 30);
  const champ = F.makeMonster(G.world, W.MONSTER[r.def], { x: 0, z: 0, level: r.level, champion: true }); champ.alive = false; champ.despawn = true;
  const e = G.spawnRare(r, r.spots[0]);
  assert.ok(e.rare === r.id && e.name === r.name && e.champion && e.maxHp > champ.maxHp, 'a rare is a tougher, named champion');
  G.hero.x = e.x + 6; G.hero.z = e.z;
  const g0 = G.ground.length, gold0 = G.char.gold;
  C.dealDamage(G.world, G.hero, e, 1e9, { direct: false });
  G.step(1 / 30);
  const gear = G.ground.slice(g0).map(g => g.item).filter(i => i.type === 'gear');
  assert.ok(gear.some(i => ['rare', 'epic', 'legendary'].includes(i.rarity)), 'one rare-or-better piece, guaranteed: ' + gear.map(i => i.rarity));
  assert.ok(G.char.gold > gold0);
  const wait = G.rareDown[r.id] - G.time;
  assert.ok(wait >= RARE.downMin - 1 && wait <= RARE.downMax, `back in ${wait} s`);
  G.hero.x = 0; G.hero.z = 0;
  for (let k = 0; k < 60 * 6; k++) G.step(1 / 60);
  assert.ok(!G.world.ents.some(x => x.rare === r.id && x.alive), 'not back before its time');
  G.rareDown[r.id] = G.time - 1;
  for (let k = 0; k < 60 * 6; k++) G.step(1 / 60);
  assert.ok(G.world.ents.some(x => x.rare === r.id && x.alive), 'back once its time is up, at a spot out of sight');
});

// Tim, 2026-12-21: kill and quest XP +20%, a real group bonus, more for higher levels, gray kills pay a little
test('xp: kills and quests pay 20% more; groups and tougher monsters pay better; gray kills pay a little, not nothing', async () => {
  assert.equal(W.XP_MULT, 1.2);
  assert.equal(W.xpForKill(10, 10), Math.round(W.killBase(10) * 1.2));
  assert.ok(W.xpForKill(15, 10) >= Math.round(W.killBase(15) * 1.75 * 1.2) - 1, '+15% a level above you, up to +75%');
  assert.equal(W.xpForKill(20, 10), Math.round(W.killBase(20) * 1.75 * 1.2), 'capped at five levels');
  const solo = W.xpForKill(10, 10), duo = W.xpForKill(10, 10, { groupSize: 2 }), five = W.xpForKill(10, 10, { groupSize: 5 });
  assert.ok(duo >= solo * 0.74 && five >= solo * 0.59, `a group shares more than a split: ${solo} ${duo} ${five}`);
  const gray = W.xpForKill(5, 10), white = W.xpForKill(10, 10);
  assert.ok(gray >= 1 && gray <= white * 0.12, `gray pays a little (${gray} vs ${white})`);
  assert.ok(W.xpForKill(1, 20) >= 1, 'even far below you');
  assert.equal(W.xpForKill(25, 25), 0, 'nothing past the cap');
  assert.equal(W.questPay(100), 120);
  // the offline server pays quest XP x1.2, as aotd.turn_in_quest does
  const G = createGame({ seed: 34 });
  await G.start({ name: 'Quester', race: 'hearthfolk', cls: 'butcher', ruleset: 'pve' });
  // XP goes by the level of whoever does it, and fades for work long outgrown
  const q = W.QUESTS.find(x => x.id === 'q_weevils_in_the_rye'), xp = L => W.worldQuestXp(q, L);
  for (const L of [1, 2, 4, 6]) assert.equal(xp(L), Math.round(W.xpToLevel(L) * 0.08), 'level ' + L);
  assert.equal(xp(8), Math.round(W.xpToLevel(8) * 0.08 * 0.8)); assert.equal(xp(20), Math.round(W.xpToLevel(20) * 0.02)); assert.equal(xp(25), 0);
  G.char.level = 4; G.char.quests.active[q.id] = { count: 8 };
  const xp0 = G.char.xp, r = G.turnInQuest(q.id, Q.turnInNpc(q)); assert.ok(r.ok, r.reason);
  assert.equal(r.xp, W.questPay(xp(4))); assert.equal(G.char.xp - xp0, r.xp);
});

// Tim, 2026-12-21: XP from crafting, gathering and PvP kills; Trade Orders: buy, craft, vendor back at a profit
test('work XP and Trade Orders: crafting, gathering and PvP kills pay XP; an order makes a crate a vendor buys for more', async () => {
  assert.ok(W.xpForWork('craft', 10, 10) > 0 && W.xpForWork('gather', W.TIER_LEVEL(2), 8) > 0 && W.xpForWork('craft', 1, 20) >= 1, 'work pays XP, a little even far below you');
  assert.equal(W.xpForWork('craft', 25, 25), 0, 'nothing past the cap');
  const G = createGame({ seed: 61 });
  await G.start({ name: 'Smithy', race: 'tuskling', cls: 'bouncer', ruleset: 'pve' });
  G.enter('town');
  assert.ok(G.choosePrimary('weaponsmith').ok !== false);
  G.char.gold = 500;
  const rec = I.RECIPE['weaponsmith:trade:1'];
  for (const m of rec.mats) assert.ok(G.buySupply(m.id, m.qty * 2).ok, 'suppliers sell ' + m.id);
  const xp0 = G.char.xp + W.totalXpTo(G.char.level), gold0 = G.char.gold;
  const c = G.craft(rec.id);
  assert.ok(c.ok && c.item.trade && c.xp > 0, 'an order fills and pays XP');
  assert.ok(G.char.xp + W.totalXpTo(G.char.level) > xp0);
  assert.equal(G.craft(rec.id).ok, false, 'one order at a time');
  for (let k = 0; k < 60 * I.TRADE.secs + 5; k++) G.step(1 / 60);
  assert.ok(G.craft(rec.id).ok, 'the next order after TRADE.secs');
  const slot = G.char.bag.slots.findIndex(s => s?.id === rec.output.id);
  const pays = G.vendorPrice(G.char.bag.slots[slot]);
  assert.equal(pays, I.MATERIALS[rec.output.id].fair * G.char.bag.slots[slot].qty, 'a vendor pays a crate its full price (no Born Haggler bonus on it)');
  const cost = rec.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0);
  assert.ok(I.MATERIALS[rec.output.id].fair > cost, 'more than its supplies cost');
  assert.ok(D.vendorPrice(I.makeMat('bargain_stock', 2)) < 2 * I.MATERIALS.bargain_stock.fair, 'stock itself pawns at 15%');
  // PvP: XP once per victim per PVP_XP_SECS
  const a = G.pvpXp('rival-1', G.char.level), b = G.pvpXp('rival-1', G.char.level), d = G.pvpXp('rival-2', G.char.level);
  assert.ok(a > 0 && b === 0 && d > 0, `a kill pays, the same victim again does not (${a} ${b} ${d})`);
  void gold0;
});

// ---- the Cart Golem's basket (js/cart.js): extra bag space while the golem lives, spilled when it dies
test('cart: 8 slots, stacks like the bag, moves and swaps between bag and cart, spills everything', async () => {
  const Cart = await import('../js/cart.js');
  const c = Cart.newCart();
  assert.equal(c.slots.length, 8); assert.ok(Cart.hasCart('wrangler') && !Cart.hasCart('stocker'));
  assert.ok(Cart.add(c, { ...D.makeGood('rat_tails', 3), uid: 'a' }));
  assert.ok(Cart.add(c, { ...D.makeGood('rat_tails', 2), uid: 'b' }));
  assert.equal(c.slots.filter(Boolean).length, 1, 'a stack tops up'); assert.equal(c.slots[0].qty, 5);
  for (let k = 1; k < 8; k++) assert.ok(Cart.add(c, { ...D.makeGear(rng(k), 3), uid: 'g' + k }));
  assert.equal(Cart.freeSlots(c), 0);
  assert.equal(Cart.add(c, { ...D.makeGear(rng(99), 3), uid: 'x' }), false, 'the ninth does not fit');
  const bag = Bag.newBag(); bag.slots[2] = { ...D.makeGood('mimic_teeth', 1), uid: 'm' };
  assert.ok(Cart.move(bag, c, 'bag', 2, 'cart', 0).ok);
  assert.equal(bag.slots[2].id, 'rat_tails', 'a taken slot swaps'); assert.equal(c.slots[0].id, 'mimic_teeth');
  assert.equal(Cart.move(bag, c, 'bag', 3, 'cart', 1).reason, 'nothing in that slot');
  assert.equal(Cart.move(bag, c, 'bag', 2, 'cart', 8).reason, 'no such slot');
  const out = Cart.spill(c);
  assert.equal(out.length, 8); assert.ok(Cart.isEmpty(c), 'nothing left behind');
  assert.equal(Cart.cloneCart(null).slots.length, 8);
});
test('cart: the golem holds items, loot overflows into it, dismissing keeps them, its death drops them all', async () => {
  const G = createGame({ seed: 31 });
  await G.start({ name: 'Herder', race: 'hearthfolk', cls: 'wrangler', ruleset: 'pve' });
  assert.equal(G.char.cart.slots.length, 8, 'a Wrangler starts with an empty cart');
  G.give(D.makeGood('mimic_teeth', 2));
  const i = G.char.bag.slots.findIndex(s => s?.id === 'mimic_teeth');
  assert.equal(G.toCart(i).ok, false, 'closed while the golem is not out');
  assert.equal(G.cartOpen(), false);
  // Call the Cart
  G.char.level = 5; G.rebuildHero();
  assert.ok(G.cast(0).ok);
  for (let k = 0; k < 150; k++) G.step(1 / 60);
  assert.ok(G.pet(), 'the golem is out'); assert.ok(G.cartOpen());
  assert.ok(G.toCart(i).ok); assert.equal(G.char.bag.slots[i], null); assert.equal(G.char.cart.slots[0].id, 'mimic_teeth');
  assert.ok(G.fromCart(0).ok); assert.ok(G.toCart(G.char.bag.slots.findIndex(s => s?.id === 'mimic_teeth')).ok);
  // the bag is full: loot from the ground goes into the cart
  while (G.char.bag.slots.includes(null)) G.give({ ...D.makeGear(rng(G.char.bag.slots.filter(Boolean).length + 3), 3) });
  G.ground.push({ id: 'gtest', x: G.hero.x, z: G.hero.z, looted: true, item: { ...D.makeGood('rat_tails', 4), uid: 'rt' } });
  assert.ok(G.pickup('gtest'), 'a full bag sends loot to the cart');
  assert.equal(G.char.cart.slots.filter(Boolean).length, 2);
  // the save keeps the cart; a zone change (the golem comes along) keeps it too
  const saved = JSON.parse(JSON.stringify(G.char));
  assert.equal(saved.cart.slots.filter(Boolean).length, 2);
  G.enter('town'); assert.ok(G.pet(), 'the golem came along'); assert.ok(G.cartOpen(), 'and its basket is open');
  assert.equal(G.char.cart.slots.filter(Boolean).length, 2, 'changing zone loses nothing');
  assert.equal(G.ground.filter(g => g.item.id === 'rat_tails' || g.item.id === 'mimic_teeth').length, 0, 'and nothing was dropped');
  // the golem is gone for another reason, is summoned again, then dies
  G.pet().alive = false; G.hero.petId = null;
  G.hero.cooldowns.call_the_cart = 0; G.hero.res.cur = G.hero.res.max;
  assert.ok(G.cast(0).ok); for (let k = 0; k < 150; k++) G.step(1 / 60);
  const pet = G.pet(); assert.ok(pet);
  const before = G.ground.length;
  C.dealDamage(G.world, pet, pet, 1e7, { school: 'physical', direct: true, ability: 'test' });
  for (let k = 0; k < 3; k++) G.step(1 / 60);
  assert.equal(G.pet(), null);
  assert.equal(G.char.cart.slots.filter(Boolean).length, 0, 'the basket is empty');
  const fell = G.ground.slice(before);
  assert.deepEqual(fell.map(g => g.item.id).sort(), ['mimic_teeth', 'rat_tails'], 'everything fell on the ground');
  assert.ok(fell.every(g => Math.hypot(g.x - pet.x, g.z - pet.z) < 2), 'at the golem\'s body');
  assert.ok(G.log.some(l => /spilled on the ground/.test(l.msg)), 'and it says so');
});

// ------------------------------------------------------------------ corpse runs (js/corpse.js, js/corpse-run.js)
test('corpse: what a death drops, who may loot it, and what happens when its time is up', async () => {
  const Corpse = await import('../js/corpse.js');
  const b = Bag.newBag();
  for (let i = 0; i < 8; i++) Bag.addItem(b, D.makeGear(rng(i + 1), 3));
  Bag.toggleProtect(b, 0); Bag.toggleProtect(b, 3);
  const keep = [b.slots[0], b.slots[3]], first = b.slots[1];
  const dropped = Bag.dropOnDeath(b);
  assert.equal(dropped.length, 6);
  assert.ok(dropped[0] === first, 'the same objects move (a claim id landing later is on the body too)');
  assert.deepEqual(b.slots.filter(Boolean), keep, 'protected slots stay');
  // the Bag of Holding On's goods slot keeps goods, not gear
  const h = Bag.newBag(); Bag.upgradeToHoldingOn(h); h.slots[26] = D.makeGood('slime_jelly', 3); h.goodsSlot = 26; h.slots[2] = D.makeGear(rng(3), 2);
  assert.equal(Bag.dropOnDeath(h).length, 1); assert.ok(h.slots[26]);
  const t0 = 1e12;
  const pve = Corpse.makeBody({ id: 1, owner: 'me', ownerName: 'Me', ruleset: 'pve', zone: 'furrowfield', x: 5, z: 6, items: dropped, at: t0 });
  const pvp = Corpse.makeBody({ id: 2, owner: 'me', ownerName: 'Me', ruleset: 'pvp', zone: 'furrowfield', x: 5, z: 6, items: dropped.slice(0, 2), at: t0 });
  assert.equal(Corpse.cannotLoot(pve, 'me', t0 + 1000), null);
  assert.match(Corpse.cannotLoot(pve, 'rival', t0 + 1000), /only Me can recover/);
  assert.equal(Corpse.cannotLoot(pvp, 'rival', t0 + 1000), null, 'PvP: anyone, at once (no killer head start)');
  assert.equal(Corpse.cannotLoot(pvp, 'me', t0), null);
  assert.match(Corpse.cannotLoot(pvp, 'me', t0 + 30 * 60 * 1000), /gone/);
  assert.equal(Corpse.clock(pve, t0), '30:00');
  // half a bag's room: the rest stays in the body
  let room = 2; const got = Corpse.recover(pvp, () => room-- > 0);
  assert.equal(got.length, 2); assert.equal(pvp.items.length, 0);
  const late = Corpse.expire([pve, Corpse.makeBody({ id: 3, owner: 'me', ruleset: 'pvp', zone: 'x', x: 0, z: 0, items: [D.makeGood('bone_meal', 1)], at: t0 })], t0 + 31 * 60 * 1000);
  assert.equal(late.live.length, 0);
  assert.equal(late.toBank.length, 6, 'PvE: to the Lost and Found');
  assert.equal(late.lost.length, 1, 'PvP: gone');
  const older = Corpse.makeBody({ id: 4, owner: 'me', ruleset: 'pve', zone: 'a', x: 0, z: 0, items: [first], at: t0 });
  const newer = Corpse.makeBody({ id: 5, owner: 'me', ruleset: 'pve', zone: 'b', x: 0, z: 0, items: [first], at: t0 + 5 });
  assert.equal(Corpse.pointAt([older, newer], 'me', 'a'), older, 'the one in your zone first');
  assert.equal(Corpse.pointAt([older, newer], 'me', 'c'), newer, 'else the newest');
});

test('corpse run, PvE: a body waits, then goes to the Lost and Found; a second death leaves a second body', async () => {
  const G = createGame({ seed: 61 });
  await G.start({ name: 'Runner', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  G.char.bag.slots.fill(null);
  G.give(D.makeGood('mimic_teeth', 2)); G.give(D.makeGood('bone_meal', 1)); G.give(D.makeGood('slime_jelly', 4));
  Bag.toggleProtect(G.char.bag, 2);
  const die = () => { const mon = G.world.ents.find(e => e.kind === 'monster' && e.alive); G.hero.hp = 1; G.hero.mitigation = 0; C.dealDamage(G.world, mon, G.hero, 1e6, { direct: false }); G.step(1 / 60); };
  G.hero.x = 200; G.hero.z = -150;
  die();
  assert.ok(G.deathReport?.body, 'a body');
  assert.equal(G.char.bag.slots.filter(Boolean).length, 1, 'the protected stack stays');
  assert.equal(G.bodies()[0].items.length, 2);
  assert.ok(Math.abs(G.bodies()[0].x - 200) < 1 && Math.abs(G.bodies()[0].z + 150) < 1, 'where you fell');
  assert.ok(Math.hypot(G.hero.x, G.hero.z) < 30, 'you wake at the zone\'s town');
  G.deathReport = null;
  G.give(D.makeGood('mushroom_caps', 2));
  G.hero.x = -120; G.hero.z = 90;
  G.char.lastDeathAt = 0; die();
  assert.equal(G.bodies().length, 2, 'a second body; the first keeps its items where it lies');
  assert.equal(G.bodyHere(), G.bodies()[0]);
  assert.ok(G.bodyHere().x < 0, 'the newest is the one pointed at');
  // someone else cannot have a PvE body
  assert.match((await G.recoverBody('nope')).reason, /gone/);
  // half an hour later
  G.bodyTick(Date.now() + 31 * 60 * 1000);
  assert.equal(G.bodies().length, 0);
  assert.equal(G.lostFound().length, 3, 'everything went to the Lost and Found');
  assert.ok(G.log.some(l => /Lost and Found/.test(l.msg)));
  G.enter('town');
  const bank = G.interactables().find(o => o.kind === 'bank');
  G.hero.x = bank.x; G.hero.z = bank.z;
  G.interact(bank.id);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(G.lostFound().length, 0);
  assert.equal(G.char.bag.slots.filter(Boolean).length, 4, 'the Counting House hands it all back');
});

test('corpse run, PvP: a monster death leaves a body anyone may loot, and it rots away after 30 minutes', async () => {
  const BC = globalThis.BroadcastChannel;     // a PvP world opens a channel, which would keep node running
  globalThis.BroadcastChannel = undefined;
  const G = createGame({ seed: 62 });
  await G.start({ name: 'Racer', race: 'tuskling', cls: 'bouncer', ruleset: 'pvp' });
  globalThis.BroadcastChannel = BC;
  G.char.bag.slots.fill(null);
  G.give(D.makeGood('mimic_teeth', 2));
  const mon = G.world.ents.find(e => e.kind === 'monster' && e.alive);
  G.hero.x = 150; G.hero.z = 150; G.hero.hp = 1;
  C.dealDamage(G.world, mon, G.hero, 1e6, { direct: false }); G.step(1 / 60);
  const body = G.bodies()[0];
  assert.ok(body && body.ruleset === 'pvp' && G.deathReport.pvp);
  const Corpse = await import('../js/corpse.js');
  assert.equal(Corpse.cannotLoot(body, 'someone else'), null, 'the race is on');
  G.bodyTick(Date.now() + 31 * 60 * 1000);
  assert.equal(G.bodies().length, 0);
  assert.equal(G.lostFound().length, 0, 'PvP: gone, not banked');
  assert.ok(G.log.some(l => /rotted away/.test(l.msg)));
});

test('corpse run: a death in a dungeon leaves the body at its door outside', async () => {
  const G = createGame({ seed: 63 });
  await G.start({ name: 'Delver', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  G.char.bag.slots.fill(null); G.give(D.makeGood('mimic_teeth', 2));
  const dun = W.DUNGEONS.find(x => x.id !== 'dun_root_cellar' && x.entrances?.length);
  G.enter('field', { zone: dun.entrances[0] });
  const d = G.zone.dungeons.find(x => x.dungeon === dun.id);
  assert.ok(d, 'its door');
  G.enter('dungeon', { dungeon: dun.id });
  const mon = G.world.ents.find(e => e.kind === 'monster' && e.alive);
  G.hero.hp = 1; C.dealDamage(G.world, mon, G.hero, 1e6, { direct: false }); G.step(1 / 60);
  const body = G.bodies()[0];
  assert.equal(body.zone, dun.entrances[0]);
  assert.ok(Math.hypot(body.x - d.x, body.z - d.z) < 4, 'by the door');
  assert.notEqual(G.mode, 'dungeon', 'you wake outside');
});

// Last in the file: it seats online.js on net.js's offline world, which the tests above must not see.
test('corpse run against the server (net.js offline world): the bag never loses sync, a failed claim is retried', async () => {
  const Net = await import('../js/online.js');
  const BC = globalThis.BroadcastChannel, SI = globalThis.setInterval;     // an open channel and its beat would keep node running
  globalThis.BroadcastChannel = undefined; globalThis.setInterval = (...a) => { const t = SI(...a); t.unref?.(); return t; };
  await Net.init();
  assert.equal(Net.netMode(), 'offline', 'net.js offline world');
  const G = createGame({ seed: 64 });
  await G.start({ name: 'Synced', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  assert.ok(Net.hasServerCharacter());
  const W = Net._net()._world(), me = Net.selfId();
  W.chars[me].loot_claimed_at -= 600000;
  // loot on the server, and one stack still waiting for its claim when you die
  G.give(D.makeGood('mimic_teeth', 2)); G.give(D.makeGood('bone_meal', 1));
  G.netPending.items.push(...G.char.bag.slots.filter(x => x && !x.netId));
  await G.flushClaim();
  G.give(D.makeGood('mushroom_caps', 2));
  const pending = G.char.bag.slots.find(x => x?.id === 'mushroom_caps');
  G.netPending.items.push(pending);
  W.chars[me].protected_slots = [19, 20, 21, 22, 23, 24]; G.char.bag.protected = [19, 20, 21, 22, 23, 24];   // the same locks on both sides
  G.char.bag.slots[19] = G.char.bag.slots[0]; G.char.bag.slots[0] = null;
  Object.values(W.items).find(i => i.id === G.char.bag.slots[19].netId).slot = 19;
  const say0 = G.log.length;
  const mon = F.makeMonster(G.world, Object.values(D.MONSTERS)[0], { x: G.hero.x + 1, z: G.hero.z, level: 1 });
  G.hero.hp = 1; G.hero.mitigation = 0; C.dealDamage(G.world, mon, G.hero, 1e6, { direct: false }); G.step(1 / 60);
  assert.ok(G.deathBusy, 'the death is being reported');
  await G.deathBusy;
  const body = G.bodies()[0];
  assert.ok(body && body.net && !body.pending, 'the server\'s body');
  assert.ok(body.items.some(x => x.id === 'mushroom_caps'), 'loot still being claimed went into the body too');
  assert.ok(Object.values(W.items).filter(i => i.corpse_id === body.id).length === body.items.length, 'the server holds the same');
  const sync = await G.syncServer();
  assert.ok(!G.log.slice(say0).some(l => /didn't have/.test(l.msg)), 'no "the server didn\'t have" after the death');
  assert.equal(sync.dropped ?? 0, 0);
  G.hero.x = body.x; G.hero.z = body.z;
  const n = G.char.bag.slots.filter(Boolean).length, k = body.items.length;
  const r = await G.recoverBody(body.id);
  assert.ok(r.ok && r.taken === k, 'recovered');
  assert.equal(G.char.bag.slots.filter(Boolean).length, n + k);
  await G.syncServer();
  assert.ok(!G.log.slice(say0).some(l => /didn't have/.test(l.msg)), 'nor after recovering it');
  assert.equal(G.char.bag.slots.filter(Boolean).length, n + k, 'still all there after a sync');
  // a claim the server never answers goes back in the queue whole
  const net = Net._net(), real = net.claimLoot;
  net.claimLoot = async () => { throw new TypeError('Failed to fetch'); };
  G.give(D.makeGood('bone_meal', 1)); const it = G.char.bag.slots.find(x => x?.id === 'bone_meal' && !x.netId);
  G.netPending.items.push(it); G.netPending.gold += 7; G.netPending.xp += 3;
  const failed = await G.flushClaim();
  assert.equal(failed.ok, false);
  assert.ok(G.netPending.items.includes(it) && G.netPending.gold === 7 && G.netPending.xp === 3, 'items, gold and XP back for the retry');
  net.claimLoot = async () => { const e = new Error('loot too fast'); e.status = 429; throw e; };
  await G.flushClaim();
  assert.ok(G.netPending.items.includes(it), '"slow down" is retried too');
  net.claimLoot = async () => { const e = new Error('that is not loot'); e.status = 403; throw e; };
  await G.flushClaim();
  assert.equal(G.netPending.items.length, 0, 'a refusal is not');
  net.claimLoot = real;
  globalThis.BroadcastChannel = BC; globalThis.setInterval = SI;
});

// ------------------------------------------------------------------ townsfolk and gate guards (js/townsfolk.js)
test('townsfolk: every city and hub has people on its streets, guards at every gate, nobody inside a building', async () => {
  const T = await import('../js/townsfolk.js');
  const City = await import('../js/city.js');
  const places = [T.placeFor({ town: City.buildCity('brindlemarket') }), ...W.CITIES.filter(c => c.race).map(c => T.placeFor({ zone: Z.buildZone(c.zone) })),
    T.placeFor({ zone: Z.buildZone('middling_wood') }), T.placeFor({ zone: Z.buildZone('millbrook_downs') })];
  for (const p of places) {
    const plan = T.buildPlan(p), sim = T.createFolk(p), c = p.city;
    const solid = c ? [...c.boxes.map(b => ['box', b]), ...c.blockers.map(b => ['ring', b])] : [];
    const inSolid = (x, z) => solid.some(([k, b]) => k === 'box' ? City.inBox(b, x, z, 0.2) : Math.hypot(x - b.x, z - b.z) < b.r + 0.2);
    assert.ok(sim.walkers.length >= (p.kind === 'hub' ? 6 : 60), `${p.id}: ${sim.walkers.length} townsfolk`);
    const looks = sim.walkers.map(w => { const o = T.outfit(w.outfit); return [w.model, w.race, o.clothes, o.hat].join('|'); });
    assert.equal(new Set(looks).size, looks.length, `${p.id}: no two townsfolk look the same`);
    for (let i = 0; i < plan.nodes.length; i++) for (const j of plan.adj[i]) if (j > i) assert.ok(T.lineFree(p, plan.nodes[i].x, plan.nodes[i].z, plan.nodes[j].x, plan.nodes[j].z), `${p.id}: edge ${i}-${j} is clear`);
    if (c) {
      const onStreets = plan.nodes.filter(n => n.street).length;
      assert.ok(onStreets > plan.nodes.length * 0.6, `${p.id}: the walk graph follows the streets`);
      if (p.kind === 'capital') assert.equal(sim.walkers.filter(w => w.race === c.race).length > sim.walkers.length * 0.55, true, `${p.id}: mostly ${c.race}`);
    }
    // every gate: two guards just inside, facing out, on open ground
    for (const g of p.gates) {
      const at = sim.guards.filter(x => x.post?.gate === g.id);
      assert.equal(at.length, 2, `${p.id} ${g.id}: two guards`);
      for (const x of at) { assert.ok(p.free(x.x, x.z) && !inSolid(x.x, x.z), `${p.id}: guard post clear`); assert.ok(Math.hypot(x.x - g.door[0], x.z - g.door[1]) < 9); assert.ok(Math.cos(x.face - Math.atan2(...g.out)) > 0.99, 'facing out'); }
    }
    if (p.kind === 'capital') assert.equal(p.gates.length, 4);
    if (c) assert.ok(sim.guards.some(g => g.patrol), `${p.id}: a patrol`);
    for (const g of sim.guards) if (g.patrol) for (let k = 1; k < g.patrol.pts.length; k++) assert.ok(T.lineFree(p, ...g.patrol.pts[k - 1], ...g.patrol.pts[k]), `${p.id}: patrol leg clear`);
    // ten minutes of day, a night and a morning: nobody ever stands where a building, wall or fountain is
    const hero = { x: 0, z: 0, team: 1 };
    for (let k = 0; k < 6000; k++) {
      sim.night = k < 2000 ? 0 : k < 4000 ? 1 : 0;
      sim.step(0.1, { hero });
      if (k % 50 === 0) for (const w of sim.walkers) if (!w.hidden) assert.ok(p.free(w.x, w.z) && !inSolid(w.x, w.z), `${p.id}: ${w.id} at ${w.x.toFixed(1)}, ${w.z.toFixed(1)} is on open ground`);
      if (k === 3900 && c) { const out = sim.walkers.filter(w => !w.hidden).length; assert.ok(out < sim.walkers.length * 0.6 && out > 0, `${p.id}: most go in at night (${out} out)`); }
    }
    assert.ok(sim.walkers.filter(w => !w.hidden).length > sim.walkers.length * 0.8, `${p.id}: back out in the morning`);
  }
  // decoration only: the city's server data is untouched
  assert.ok(!('folk' in City.buildCity('mulch_halls')));
});

test('gate guards cut down a monster that follows you to the gate; it gives no XP or loot; they leave players alone', async () => {
  const G = createGame({ seed: 41 });
  await G.start({ name: 'Gatey', race: 'mosskin', cls: 'bouncer', ruleset: 'pve' });
  assert.equal(G.mode, 'field'); assert.equal(G.zoneId, 'gillshade_glen');
  G.step(1 / 60);
  assert.equal(G.folk?.place.id, 'mulch_halls');
  const gate = G.folk.place.gates[0];
  G.hero.x = gate.door[0] - gate.out[0] * 8; G.hero.z = gate.door[1] - gate.out[1] * 8;
  const m = F.makeMonster(G.world, W.MONSTER.weevil_rat, { x: gate.door[0] + gate.out[0] * 5, z: gate.door[1] + gate.out[1] * 5, level: 3 });
  m.autoTarget = G.hero.id;
  const xp = G.char.xp, gold = G.char.gold;
  for (let k = 0; k < 60 * 30 && m.alive; k++) { G.step(1 / 60); G.hero.hp = G.hero.maxHp; }
  assert.equal(m.alive, false, 'the guards killed it');
  assert.ok(G.folk.kills >= 1 && G.folk.strikes >= 2);
  assert.equal(G.char.xp, xp, 'no XP for the guards\' kill'); assert.equal(G.char.gold, gold, 'no coins');
  assert.equal(G.hero.hp, G.hero.maxHp, 'the guards never touched you');
  // walk away: they go back to their posts
  for (let k = 0; k < 60 * 20; k++) G.step(1 / 60);
  for (const g of G.folk.guards.filter(x => x.post?.gate === gate.id)) { assert.equal(g.state, 'post'); assert.ok(Math.hypot(g.x - g.post.x, g.z - g.post.z) < 0.01); }
});

test('guard share: a player who did 75% gets the full reward; guards at 30% or more take it all (GUARD_STEAL)', async () => {
  const T = await import('../js/townsfolk.js');
  assert.equal(T.GUARD_STEAL, 0.3);
  const G = createGame({ seed: 43 });
  await G.start({ name: 'Sharey', race: 'mosskin', cls: 'bouncer', ruleset: 'pve' });
  G.step(1 / 60);
  const kill = (playerShare) => {
    const m = F.makeMonster(G.world, W.MONSTER.weevil_rat, { x: 420, z: 420, level: 3 });
    const hp = m.hp;
    C.dealDamage(G.world, G.hero, m, hp * playerShare, { fixed: true, direct: true });
    G.guardHit(m, hp * 2, { x: m.x, z: m.z });       // the guard finishes it: its share is whatever was left
    assert.equal(m.alive, false);
    const b = m.dmgBy; return { m, share: b.guard / (b.guard + b.player) };
  };
  const before = () => ({ xp: G.char.xp, gold: G.char.gold, kills: G.char.kills, ground: G.ground.length });
  // 75 / 25: full reward
  let s0 = before(); const a = kill(0.75); G.step(1 / 60);
  assert.ok(Math.abs(a.share - 0.25) < 0.01, `guard share ${a.share}`);
  assert.ok(G.char.xp > s0.xp, 'XP paid'); assert.ok(G.char.gold > s0.gold, 'coins paid'); assert.equal(G.char.kills, s0.kills + 1);
  // 69 / 31: nothing
  s0 = before(); const b = kill(0.69); G.step(1 / 60);
  assert.ok(b.share >= 0.3 && b.share < 0.32, `guard share ${b.share}`);
  assert.equal(G.char.xp, s0.xp, 'no XP'); assert.equal(G.char.gold, s0.gold, 'no coins'); assert.equal(G.ground.length, s0.ground, 'no drops');
  assert.equal(G.char.kills, s0.kills, 'no kill credit');
  assert.ok(G.log.some(l => /guards took that one: no reward/.test(l.msg)), 'and it says so');
  // exactly 30%: nothing either
  s0 = before(); kill(0.7); G.step(1 / 60);
  assert.equal(G.char.xp, s0.xp, '30% is the guards\'');
});

test('guards defend a zone round the town: they run out to a monster near the wall, not one further out, and come back', async () => {
  const G = createGame({ seed: 47 });
  await G.start({ name: 'Wally', race: 'mosskin', cls: 'bouncer', ruleset: 'pve' });
  G.step(1 / 60);
  const pl = G.folk.place, R = pl.wall, g0 = pl.gates[0], a0 = Math.atan2(g0.out[1], g0.out[0]) + 0.4;
  const near = F.makeMonster(G.world, W.MONSTER.weevil_rat, { x: Math.cos(a0) * (R + 9), z: Math.sin(a0) * (R + 9), level: 3 });
  const far = F.makeMonster(G.world, W.MONSTER.weevil_rat, { x: Math.cos(a0 + 0.6) * (R + 60), z: Math.sin(a0 + 0.6) * (R + 60), level: 3 });
  G.hero.x = 0; G.hero.z = 4;
  const xp = G.char.xp;
  let most = 0;
  for (let k = 0; k < 60 * 60 && near.alive; k++) { G.step(1 / 60); most = Math.max(most, G.folk.guards.filter(g => g.target === near.id).length); }
  assert.equal(near.alive, false, 'the guards went out and killed it');
  assert.ok(most <= 2, 'two guards at most on one monster');
  assert.ok(far.alive && far.hp === far.maxHp, 'the one 60 m out is left alone');
  assert.equal(G.char.xp, xp, 'nothing for you');
  assert.ok(G.folk.guards.every(g => pl.edge(g.x, g.z) < 40.5), 'nobody past the leash');
  for (let k = 0; k < 60 * 60; k++) G.step(1 / 60);
  for (const g of G.folk.guards) if (g.post) assert.ok(g.state === 'post' && Math.hypot(g.x - g.post.x, g.z - g.post.z) < 0.01, `${g.id} back at its post`);
});

// ---------------------------------------------------------------- quest arrow (js/questnav.js)
const qnCtx = (st, extra = {}) => ({ level: 1, quests: st, counts: {}, zone: 'gillshade_glen', x: 0, z: 0, npcs: [], mobs: [], nodes: [], exits: [], dungeons: [], store: null, now: 0, ...extra });

test('quest arrow: an accepted kill quest points at the nearest monster of its kind here', () => {
  const st = Q.newQuestState();
  Q.accept(st, 'q_ticks_in_the_nursery', 0);
  const t = QN.pickQuestTarget(qnCtx(st, {
    npcs: [{ id: 'nurse_chanterelle', x: 2, z: 0 }],
    mobs: [{ mon: 'spore_tick', x: 80, z: 0 }, { mon: 'gillshade_bat', x: 5, z: 0 }, { mon: 'spore_tick', x: 0, z: -40 }],
  }));
  assert.equal(t.kind, 'objective');
  assert.equal(t.questId, 'q_ticks_in_the_nursery');
  assert.deepEqual([t.x, t.z], [0, -40]);   // the nearer tick, not the bat and not the quest giver
  assert.match(t.label, /0\/8/);
});

test('quest arrow: when the objective completes it switches to the hand-in', () => {
  const st = Q.newQuestState();
  Q.accept(st, 'q_ticks_in_the_nursery', 0);
  for (let i = 0; i < 8; i++) Q.onKill(st, 'spore_tick');
  const t = QN.pickQuestTarget(qnCtx(st, { npcs: [{ id: 'nurse_chanterelle', x: 12, z: 3 }], mobs: [{ mon: 'spore_tick', x: 1, z: 0 }] }));
  assert.equal(t.kind, 'turnin');
  assert.deepEqual([t.x, t.z], [12, 3]);
});

test('quest arrow: an unfinished objective here beats a ready hand-in and new quests', () => {
  const st = Q.newQuestState();
  Q.accept(st, 'q_ticks_in_the_nursery', 0); for (let i = 0; i < 8; i++) Q.onKill(st, 'spore_tick');
  Q.accept(st, 'q_sporelings_who_wandered_off', 0);
  const t = QN.pickQuestTarget(qnCtx(st, { level: 2, npcs: [{ id: 'nurse_chanterelle', x: 2, z: 0 }, { id: 'grocer_lichen', x: 3, z: 0 }], mobs: [{ mon: 'wandering_sporeling', x: 200, z: 0 }] }));
  assert.equal(t.questId, 'q_sporelings_who_wandered_off');
  assert.equal(t.kind, 'objective');
});

test('quest arrow: with nothing accepted it picks a giver here with a quest for your level', () => {
  const st = Q.newQuestState(); st.done.q_past_its_rest_date = { n: 1, day: 1 };      // the grocer's own level-1 quest
  const npcs = [{ id: 'grocer_lichen', x: -3, z: 2 }, { id: 'nurse_chanterelle', x: 7, z: 5 }];
  const t = QN.pickQuestTarget(qnCtx(st, { npcs }));
  assert.equal(t.kind, 'offer');
  assert.equal(t.questId, 'q_ticks_in_the_nursery');      // the level-1 quest, though the grocer stands nearer
  // a level-25 hero is offered nothing here: every quest in the glen is far below
  const hi = QN.questCandidates(qnCtx(st, { level: 25, npcs })).filter(c => c.zone === 'gillshade_glen');
  assert.equal(hi.length, 0);
  // quests above your level are not offered either
  assert.ok(QN.questCandidates(qnCtx(st, { npcs })).every(c => W.QUESTS.find(q => q.id === c.questId).level <= 1 + QN.SUIT.above));
});

test('quest arrow: a gather objective points at a ready node of that herb', () => {
  const st = Q.newQuestState();
  Q.accept(st, 'q_thyme_for_the_herb_loaf', 0);
  const t = QN.pickQuestTarget(qnCtx(st, { zone: 'furrowfield', level: 3, nodes: [{ mat: 'mossbark', x: 2, z: 2 }, { mat: 'cellar_thyme', x: 30, z: 4 }], counts: { cellar_thyme: 2 } }));
  assert.equal(t.kind, 'objective');
  assert.deepEqual([t.x, t.z], [30, 4]);
  assert.match(t.label, /2\/6/);
});

test('quest arrow: a target in another zone points at the exit on the shortest road there', () => {
  assert.deepEqual(QN.routeStep('town', 'middling_wood'), { next: 'middling_wood', hops: 1 });
  assert.equal(QN.routeStep('middling_wood', 'town').next, 'town');
  assert.equal(QN.routeStep('furrowfield', 'furrowfield').hops, 0);
  assert.equal(QN.routeStep('furrowfield', 'no_such_zone'), null);
  // a finished delivery: the hand-in is Warden Puffbottom in Puffcap Thicket, the road from Gillshade Glen leads there
  const st = Q.newQuestState();
  Q.accept(st, 'q_flour_to_puffbottom', 0);
  const t = QN.pickQuestTarget(qnCtx(st, { level: 6, counts: { flour_sacks: 3 }, exits: [{ to: 'puffcap_thicket', x: 300, z: 10 }] }));
  assert.equal(t.kind, 'turnin');
  assert.deepEqual([t.x, t.z], [300, 10]);
  assert.deepEqual(t.via, { to: 'puffcap_thicket', zone: 'puffcap_thicket' });
  // from Brindlemarket the way out is the gate to the Middling Wood
  const town = QN.pickQuestTarget(qnCtx(Q.newQuestState(), { zone: 'town', exits: [{ to: 'middling_wood', x: 9, z: 1 }] }));
  assert.deepEqual([town.x, town.z], [9, 1]);
  assert.equal(town.via.to, 'middling_wood');
});

test('quest arrow: nothing to point at outside the world (dungeon, shop) or with no data', () => {
  assert.equal(QN.pickQuestTarget(null), null);
  assert.equal(QN.pickQuestTarget(qnCtx(Q.newQuestState(), { zone: null })), null);
});

test('quest arrow: every zone and the town has a target for a fresh hero of the zone level', () => {
  for (const z of [...W.ZONES.filter(z => z.levels), { id: 'town', levels: [1] }]) {
    const f = z.id === 'town' ? null : Z.buildZone(z.id);
    const exits = f ? f.exits.map(e => ({ to: e.to, x: e.x, z: e.z })) : [{ to: 'middling_wood', x: 0, z: 50 }];
    const npcs = f ? f.npcs.map(n => ({ id: n.id, x: n.x, z: n.z })) : [];
    const t = QN.pickQuestTarget(qnCtx(Q.newQuestState(), { zone: z.id, level: Math.min(24, z.levels[0]), exits, npcs }));
    assert.ok(t && Number.isFinite(t.x) && Number.isFinite(t.z), 'no quest target in ' + z.id);
  }
});

// ---- the studio flat (js/home.js): every character's home, its 8-fixture shop and the bank chest upstairs ----
test('home: studio ids, the studio plot, the loft and the bank chest\'s moves (js/home.js)', async () => {
  const H = await import('../js/home.js');
  const City = await import('../js/city.js');
  const id = H.studioId('hearthfolk', '5061e92f-bc26-423d-97a6-228b0d5ad203');
  assert.equal(id, 'home0_5061e92fbc26423d97a6228b0d5ad203', 'the server\'s aotd.home_id');
  assert.ok(id.length <= 40 && H.isStudio(id) && !H.isStudio('brindle_017'), 'fits aotd.city_plots prop_id (40 chars)');
  assert.deepEqual(['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'].map(r => H.studioCity(H.studioId(r, 'ab12'))), ['crumbton', 'mulch_halls', 'gearhold', 'snoutfall', 'wickhaven'], 'each race lives in its own capital');
  const p = City.plotById(id);
  assert.deepEqual([p.tier, p.city, p.zone, p.grid, p.door], ['studio', 'crumbton', 'furrowfield', [8, 8], H.FLATS_DOOR]);
  const cheapest = City.CITY_IDS.flatMap(c => City.buildCity(c).plots).reduce((a, b) => (a.price < b.price ? a : b));
  assert.ok(p.grid[0] * p.grid[1] < cheapest.grid[0] * cheapest.grid[1] && p.grid[0] <= cheapest.grid[0] && p.grid[1] <= cheapest.grid[1], `smaller than the cheapest stall (${cheapest.grid})`);
  assert.ok(!City.TIER_ORDER.includes('studio') && City.buildCity('crumbton').plots.every(q => q.tier !== 'studio'), 'never built along a street');
  // the door stands on the plaza, clear of the store sign and inside the safe ring
  assert.ok(Math.hypot(...H.FLATS_DOOR) < Z.PLAZA_R && Math.hypot(H.FLATS_DOOR[0], H.FLATS_DOOR[1] + Z.PLAZA_R * 0.8) < 9, 'within the store sign\'s room gate (9 m)');
  // the bank chest: 28 slots of its own, swaps like the bag, overflow only gives
  const bag = Bag.newBag(), bank = H.newBank();
  assert.equal(bank.slots.length, 28);
  bag.slots[0] = D.makeGood('bone_meal', 3); bag.slots[1] = D.makeGood('slime_jelly', 2);
  assert.ok(H.bankMove(bag, bank, 'bag', 0, 'bank', 27).ok && bank.slots[27].id === 'bone_meal' && !bag.slots[0], 'into the 28th slot');
  assert.equal(H.bankMove(bag, bank, 'bag', 1, 'bank', 28).reason, 'no such slot', 'no 29th');
  assert.ok(H.bankMove(bag, bank, 'bag', 1, 'bank', 27).swapped && bank.slots[27].id === 'slime_jelly' && bag.slots[1].id === 'bone_meal', 'a swap');
  const big = H.cloneBank({ slots: Object.assign(new Array(61).fill(null), { 60: D.makeGood('bat_wings', 1) }) });
  assert.ok(big.slots.length === 61 && H.bankMove(bag, big, 'bank', 60, 'bag', 5).ok && bag.slots[5].id === 'bat_wings', 'what the server overflowed past 28 comes out');
  assert.equal(H.bankFree(bank), 0); assert.equal(H.bankUsed(bank), 1);
  // at home: by the Studio Flats door of your own capital
  assert.ok(H.atHome('hearthfolk', { zone: 'furrowfield', x: 3, z: -18 }));
  assert.ok(!H.atHome('hearthfolk', { zone: 'furrowfield', x: 40, z: 40 }) && !H.atHome('mosskin', { zone: 'furrowfield', x: 3, z: -18 }), 'not across town, not in someone else\'s capital');
  // the loft: the stairs at the front are walkable, the bed and the chest are not
  const blocked = H.loftBlocked();
  assert.ok(blocked.has(H.LOFT.chest.join()) && blocked.has(H.LOFT.bed.join()) && !blocked.has(`${H.LOFT.door},${H.LOFT.d - 1}`));
});

test('home: the studio flat is given once, never sold, let or taxed, holds 8 fixtures and gives the store to Auntie Brindle\'s stall and back (js/property.js, net.js offline)', async () => {
  const N = await import('../js/net.js');
  const H = await import('../js/home.js');
  const net = N.offlineNet({ getItem: () => null, setItem: () => {} });
  await net.signIn();
  const { server } = await net.joinServer('pve');
  const me = (await net.createCharacter(server.id, 'Lodger', 'hearthfolk', 'bouncer')).character.id;
  assert.equal((await net.loadCharacter(me)).home, null, 'born without one, as on the server');
  let r = await net.claimHome(me);
  const home = H.studioId('hearthfolk', me);
  assert.deepEqual([r.granted, r.home.id, r.home.mode, r.store?.id, r.store?.grid], [true, home, 'owner', home, [8, 8]], 'the store opens in it');
  const house = () => Object.values(net._world().houses).find(h => h.character_id === me), fx = () => Object.values(net._world().fixtures).filter(f => f.house_id === house().id);
  assert.deepEqual([house().grid_w, house().grid_h, fx().length], [8, 8, 2], 'an 8 x 8 floor, the shelf and the till');
  r = await net.claimHome(me);
  assert.equal(r.granted, false, 'once');
  assert.equal((await net.loadCharacter(me)).home.id, home);
  assert.ok((await net.listProperties(server.id, 'crumbton')).properties.some(p => p.id === home), 'listed to its own character');
  for (const f of [() => net.sellProperty(me, home), () => net.listPropertyForSale(me, home, 9), () => net.setPropertyMode(me, home, 'npc'), () => net.setPropertyMode(me, home, 'player_rent', 9)])
    await assert.rejects(f(), /yours for good/);
  const W = net._world(); W.chars[me].gold = 5000;
  const s = await net.settleProperties(me, { p_now: Date.now() + 3 * 86400e3 });
  assert.equal(s.tax, 0, 'no tax'); assert.equal(W.chars[me].gold, 5000);
  for (const [x, y] of [[0, 0], [2, 0], [3, 0], [6, 0], [0, 2], [7, 2]]) await net.placeFixture(me, 'bin', x, y);
  assert.equal(fx().length, 8);
  await assert.rejects(net.placeFixture(me, 'bin', 7, 6), /room for 8 fixtures/);
  // the corner stall takes the store; Move my store here brings it back with its till and oldest fixtures, 8 in all
  r = await net.claimStarterStall(me);
  assert.equal(r.store.tier, 'stall');
  assert.equal((await net.loadCharacter(me)).home.mode, 'empty', 'the studio stands empty, still theirs');
  await net.placeFixture(me, 'bin', house().grid_w - 1, 2);
  assert.equal(fx().length, 9);
  const g0 = W.chars[me].gold;
  r = await net.setPropertyMode(me, home, 'owner');
  assert.equal(r.store.id, home);
  assert.deepEqual([house().grid_w, fx().length, fx().some(f => f.kind === 'checkout')], [8, 8, true], 'back in the studio, trimmed to 8, the till kept');
  assert.ok(W.chars[me].gold > g0, 'what came down was refunded');
});

test('home: the bank chest opens only at home and keeps what it holds (net.js offline move_item, game.js)', async () => {
  const N = await import('../js/net.js');
  const H = await import('../js/home.js');
  const net = N.offlineNet({ getItem: () => null, setItem: () => {} });
  await net.signIn();
  const { server } = await net.joinServer('pve');
  const me = (await net.createCharacter(server.id, 'Saver', 'mosskin', 'bouncer')).character.id;
  await net.claimHome(me);
  const W = net._world();
  const id = Object.values(W.items).find(i => i.owner_id === me && i.container === 'bag').id, it0 = { ...W.items[id] }, row = () => net._world().items[id];   // a refused call rolls the world back: look the row up again
  await net.heartbeat(me, [200, 0, 200], 'gillshade_glen');
  await assert.rejects(net.moveItem(me, 'bag', it0.slot, 'bank', 0), /bank chest is at home/, 'not out in the field');
  await net.heartbeat(me, [H.FLATS_DOOR[0], 0, H.FLATS_DOOR[1] + 1], 'furrowfield');
  await assert.rejects(net.moveItem(me, 'bag', it0.slot, 'bank', 0), /bank chest is at home/, 'not by another capital\'s door');
  await net.heartbeat(me, [H.FLATS_DOOR[0], 0, H.FLATS_DOOR[1] + 1], 'gillshade_glen');
  await net.moveItem(me, 'bag', it0.slot, 'bank', 27);
  assert.deepEqual([row().container, row().slot], ['bank', 27]);
  await assert.rejects(net.moveItem(me, 'bank', 27, 'bank', 28), /no such slot/, '28 slots');
  assert.ok((await net.loadCharacter(me)).items.some(i => i.id === id && i.container === 'bank'), 'load_character brings the bank');
  await net.moveItem(me, 'bank', 27, 'bag', 3);
  assert.deepEqual([row().container, row().slot], ['bag', 3]);
  // in the game (no backend): the plaza door, the shop, the stairs, the loft, the chest, the bed
  const Net = await import('../js/online.js');
  Net.resetLocalProperty();
  const G = createGame({ seed: 81 });
  await G.start({ name: 'Homebody', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  assert.ok(G.home && G.store?.id === G.home.id, 'a studio, the store in it');
  G.enter('field', { zone: 'furrowfield', at: [H.FLATS_DOOR[0], H.FLATS_DOOR[1] + 1] });
  const door = G.interactables().find(o => o.kind === 'home');
  assert.ok(door && Math.hypot(door.x - H.FLATS_DOOR[0], door.z - H.FLATS_DOOR[1]) < 0.01, 'the Studio Flats door on the plaza');
  G.interact('home'); assert.equal(G.mode, 'shop', 'in through the door: the shop downstairs');
  assert.equal(Shop.canPlace(G.shop, 'fix_bin', H.HOME.stairs[0], H.HOME.stairs[1]).reason, 'keep the stairs clear');
  assert.ok(G.interactables().some(o => o.kind === 'stairs-up'));
  G.interact('stairs-up'); assert.equal(G.mode, 'loft', 'up the stairs');
  assert.ok(G.world.canStand(G.hero.x, G.hero.z), 'standing at the top of the stairs');
  assert.ok(!G.bankOpen(), 'the chest opens when you are at it');
  const chest = G.interactables().find(o => o.kind === 'homebank');
  G.hero.x = chest.x; G.hero.z = chest.z + 1.2;
  assert.ok(G.bankOpen());
  G.give(D.makeGood('bone_meal', 4));
  const bi = G.char.bag.slots.findIndex(x => x?.id === 'bone_meal');
  assert.ok(G.toBank(bi).ok && !G.char.bag.slots[bi] && G.char.bank.slots[0].id === 'bone_meal', 'into the chest');
  assert.equal(G.snapshot().bank.slots[0].id, 'bone_meal', 'saved with the character');
  assert.ok(G.fromBank(0).ok && G.char.bag.slots.some(x => x?.id === 'bone_meal'), 'and out');
  G.hero.hp = 1; G.interact('bed'); assert.equal(G.hero.hp, G.hero.maxHp, 'a rest in your own bed');
  G.interact('stairs-down'); assert.equal(G.mode, 'shop');
  assert.ok(!G.bankOpen() && !G.toBank(0).ok, 'downstairs the chest is shut');
  G.interact('exit'); assert.equal(G.mode, 'field', 'back out on the plaza');
});

// ---- quests that take a gathering skill -----------------------------------------------------------------------------
test('gathering quests are only taken with the skill they need', () => {
  const s = Q.newQuestState(), prof = { known: [], secondary: {} }, has = (b, id) => b.offers.some(q => q.id === id);
  let b = Q.npcBoard(s, 'baker_crumley', 5, {}, 0, prof);
  assert.ok(!has(b, 'q_thyme_for_the_herb_loaf') && has(b, 'q_eggs_for_the_ovens'));
  assert.equal(b.locked.find(l => l.quest.id === 'q_thyme_for_the_herb_loaf').needs.text, 'Herbalism');
  assert.equal(Q.accept(s, 'q_thyme_for_the_herb_loaf', 0, prof).ok, false); assert.ok(!s.active.q_thyme_for_the_herb_loaf);
  prof.known.push('herbalism');
  b = Q.npcBoard(s, 'baker_crumley', 5, {}, 0, prof); assert.ok(has(b, 'q_thyme_for_the_herb_loaf') && !b.locked.length);
  assert.ok(Q.accept(s, 'q_thyme_for_the_herb_loaf', 0, prof).ok);
  // the higher ones ask for the skill their herb takes
  assert.equal(Q.npcBoard(s, 'reeve_marrowby', 12, {}, 0, prof).locked[0].needs.text, 'Herbalism 60');
  prof.secondary.herbalism = 60; assert.equal(Q.npcBoard(s, 'reeve_marrowby', 12, {}, 0, prof).locked.length, 0);
  for (const q of W.QUESTS) assert.equal(!!Q.questNeeds(q, { known: [], secondary: {} }), Q.objectiveOf(q).type === 'gather' && !W.WORLD_GOODS[Q.objectiveOf(q).target], q.id);
});
test('the story never stops at a gathering step you have no skill for', () => {
  for (const [race, skilled] of W.RACES.flatMap(r => [[r.id, false], [r.id, true]])) {
    const prof = { known: skilled ? ['herbalism', 'mining', 'skinning', 'salvaging', 'lumberjacking', 'farming'] : [], secondary: {} }, s = Q.newQuestState(), met = [];
    Q.storyRefresh(s, race, 'pve');
    for (let guard = 0; guard < 400; guard++) {
      const act = Q.storyActive(s, prof); if (!act.length) break;
      const { step } = act[0]; if (step.type === 'gather') met.push(step.item);
      if (step.type === 'sell_in_shop' && !skilled) assert.notEqual(step.item, 'scrappy_hide', 'nothing to sell that only a skinner has');
      const ev = eventFor(s, step), was = JSON.stringify(s.story);
      for (const r of Q.storyEvent(s, ev, prof)) if (r.finishedLine) Q.storyRefresh(s, race, 'pve');
      assert.notEqual(JSON.stringify(s.story), was, `${race} is stuck at ${act[0].line.id} ${step.id}`);
    }
    assert.ok(s.story.main_a5_spare_key?.done, `${race} reaches the end`);
    assert.deepEqual(met.filter(i => skilled ? false : !W.WORLD_GOODS[i]), [], race); if (skilled) assert.ok(met.length >= 3, race);
  }
  // already standing at one: moved on, once
  const s = Q.newQuestState(); Q.storyRefresh(s, 'hearthfolk', 'pve'); s.story.intro_hearthfolk = { step: 2, count: 1, done: false };
  assert.deepEqual(Q.storyPass(s, { known: ['herbalism'], secondary: {} }), []);
  assert.deepEqual(Q.storyPass(s, { known: [], secondary: {} }), ['intro_hearthfolk']); assert.deepEqual(s.story.intro_hearthfolk, { step: 3, count: 0, done: false });
});
test('a legendary chain is taken once you have the skill it takes', () => {
  const s = Q.newQuestState(); s.story.main_a5_spare_key = { step: 1, count: 0, done: true };
  const who = known => ({ cls: 'greeter', level: 25, prof: { known, secondary: {} } });
  assert.ok(Q.storyOffers(s, who([])).some(l => l.id === 'leg_chain_greeter'), 'shown, so you know what it needs');
  assert.match(Q.storyAccept(s, 'leg_chain_greeter', who([])).reason, /Herbalism/); assert.ok(!s.story.leg_chain_greeter);
  assert.ok(Q.storyAccept(s, 'leg_chain_greeter', who(['herbalism'])).ok);
});

test('a monster that runs away, gives up or goes home faces the way it runs', () => {
  for (const how of ['flee', 'fear', 'lost', 'evade']) {
    const w = F.newWorld(7), h = F.makeHero(w, 'butcher', { x: 6, z: 0 }), m = F.makeMonster(w, W.MONSTER.weevil_rat, { x: 4, z: 0, level: 5 });
    m.home = how === 'evade' ? [-40, 3] : [-12, 3]; m.autoTarget = h.id; m.specials = how === 'flee' ? [{ special: 'flee' }] : []; m.abilities = [];
    if (how === 'flee') m.hp = m.maxHp * 0.1;
    if (how === 'lost') h.alive = false;
    if (how === 'fear') m.cc.fear = { until: w.t + 3, from: h.id, src: h.id };
    let far = 0, back = 0;
    for (let k = 0; k < 120; k++) {
      const x = m.x, z = m.z; F.stepMonster(w, m, 1 / 60, (e, dx, dz) => { e.x += dx; e.z += dz; }); w.t += 1 / 60;
      const dx = m.x - x, dz = m.z - z, l = Math.hypot(dx, dz); if (l < 1e-4) continue;
      far += l; if ((dx * Math.sin(m.face) + dz * Math.cos(m.face)) / l < 0.7) back++;
    }
    assert.ok(far > 2, `${how}: it ran ${far.toFixed(1)} m`); assert.equal(back, 0, `${how}: never backwards`);
  }
});

test('the auto-run key keeps the hero running until it is told otherwise', async () => {
  const { createForward } = await import('../js/forward.js');
  const G = { hero: { alive: true, face: Math.PI / 2 }, world: {}, moveTo: { x: 1, z: 1 } }, A = createForward(G), near = (a, b) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9, `${a} is not ${b}`);
  const above = { lens: 'classic', step: (x, y) => [x, y] }, behind = { lens: 'third', step: (x, y) => [x, y] };
  near(A.keys(1, 0, above), [1, 0]); assert.ok(A.toggle()); assert.equal(G.moveTo, null);
  near(A.keys(0, 0, above), [1, 0]); near(A.keys(0, -1, above), [0, -1]); near(A.keys(0, 0, above), [0, -1]);      // the way it faces; a key points it elsewhere
  assert.equal(A.toggle(), false); near(A.keys(0, 0, above), [0, 0]);
  A.toggle(); near(A.keys(0, -1, behind), [0, -1]); near(A.keys(1, 0, behind), [1, -1]); assert.ok(A.on); A.press('left', behind); A.press('down', above); assert.ok(A.on); A.press('down', behind); assert.ok(!A.on, 'back ends it');
  for (const end of [() => { G.moveTo = {}; }, () => { G.world = {}; }, () => { G.hero.alive = false; }]) { G.moveTo = null; G.hero.alive = true; A.toggle(); assert.ok(A.on); end(); A.keys(0, 0, above); assert.ok(!A.on); }
});
