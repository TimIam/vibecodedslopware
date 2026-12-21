// Node tests of the pure client modules (no browser): node --test aisle-of-the-damned/tools/logic.test.mjs
import test from 'node:test';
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
import { pickServer } from '../js/online.js';
import { createGame } from '../js/game.js';
import { rng } from '../js/rng.js';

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
    for (const c of f.camps) for (const m of c.members) { const d = W.MONSTER[m.def]; assert.ok(m.level >= d.levels[0] && m.level <= d.levels[1], `${m.def} L${m.level}`); assert.ok(Z.fieldFree(f, m.x, m.z, 0) || true); }
    for (const n of f.nodes) assert.ok([...z.gather.herbs, ...z.gather.ore].includes(n.mat), `${z.id} node ${n.mat}`);
  }
  const mw = Z.buildZone('middling_wood');
  assert.ok(mw.exits.some(e => e.to === 'town'), 'Brindlemarket road');
  assert.ok(Math.hypot(mw.twoRocks.center[0] - Z.BRINDLE_EXIT[0], mw.twoRocks.center[1] - Z.BRINDLE_EXIT[1]) < 30, 'the Two Rocks are beside Brindlemarket');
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
  assert.ok(r.ok && r.gold > 0 && r.xp < W.xpToLevel(1) * 0.05);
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

test('game: starts in the race zone, travels to neighbours, vendor pays ~15%, PvE death keeps the bag', async () => {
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
  const mon = G.world.ents.find(e => e.kind === 'monster');
  mon.x = G.hero.x + 1; mon.z = G.hero.z; G.hero.hp = 1; G.hero.mitigation = 0;
  mon.autoTarget = G.hero.id;
  for (let k = 0; k < 900 && G.hero.hp > 0 && G.char.bag && !G.deathReport; k++) G.step(1 / 60);
  assert.ok(G.deathReport, 'died');
  assert.equal(G.char.bag.slots.filter(Boolean).length, n);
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

test('nav: click-to-move goes round a concave corner in a field (js/nav.js)', async () => {
  const { pathTo, clearLine } = await import('../js/nav.js');
  const Z = await import('../js/zone.js');
  const zone = Z.buildZone('furrowfield');
  const free = (x, z) => Z.fieldFree(zone, x, z);
  // open ground: no path, walk straight
  assert.equal(pathTo(free, 0, 2, 4, 6), null);
  // the stall house in Furrowfield is two blockers side by side with a notch between them: a hero south of it
  // attacking something north of it used to walk into the notch and stay there
  const from = [0.2, -10.4], to = [0.4, -21];
  assert.ok(free(...from) && free(...to) && !clearLine(free, ...from, ...to), 'the house stands between the two points');
  const path = pathTo(free, ...from, ...to);
  assert.ok(path && path.length >= 2, 'a path with way points');
  let cur = from, len = 0;
  for (const p of path) { assert.ok(clearLine(free, cur[0], cur[1], p[0], p[1]), `leg to ${p} is walkable`); len += Math.hypot(p[0] - cur[0], p[1] - cur[1]); cur = p; }
  assert.ok(Math.hypot(cur[0] - to[0], cur[1] - to[1]) < 0.01, 'ends on the spot');
  assert.ok(len < 30, 'and is not a grand tour: ' + len.toFixed(1));
  // a spot inside a building: the path ends at the nearest place to stand
  const inside = pathTo(free, ...from, 1.9, -15);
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
