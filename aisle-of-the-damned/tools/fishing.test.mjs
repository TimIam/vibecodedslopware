// Fishing, cooking and eating in the game itself (js/game.js, js/fight.js, js/net.js, js/shop.js; the rules are
// js/items.js "Fishing and Cooking"): node --test aisle-of-the-damned/tools/fishing.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as Bag from '../js/bag.js';
import * as Shop from '../js/shop.js';
import * as D from '../js/data.js';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';
import * as W from '../js/world.js';
import * as I from '../js/items.js';
import * as Z from '../js/zone.js';
import * as Craft from '../js/crafting.js';
import * as Water from '../js/water.js';
import * as Net from '../js/online.js';
import * as NetMod from '../js/net.js';
import { createGame, CITY } from '../js/game.js';
import { rng } from '../js/rng.js';

// an open channel and its beat would keep node running
globalThis.BroadcastChannel = undefined;
const SI = globalThis.setInterval; globalThis.setInterval = (...a) => { const t = SI(...a); t.unref?.(); return t; };
console.warn = () => {};      // online.js logs every refusal, and these tests ask for many
after(() => Net.closeChannel());

const DT = 1 / 20;
const run = (G, secs) => { for (let t = 0; t < secs - 1e-9; t += DT) G.step(DT); };
const said = (G, re) => G.log.some(l => re.test(l.msg));
const count = (G, id) => G.char.bag.slots.reduce((n, s) => n + (s?.id === id ? s.qty || 1 : 0), 0);
const calm = G => { G.world.ents = G.world.ents.filter(e => e === G.hero); if (G.world.entities !== G.world.ents) G.world.entities = G.world.ents; G.stream = null; G.respawns = []; G.rareDown = Object.fromEntries((G.zone?.rares || []).map(r => [r.id, 1e9])); G.zone && (G.zone = { ...G.zone, rares: [] }); };
// a dry spot by water of this kind, with no person, door or node within reach of the E key
function bank(G, kind = 'river', minD = 0) {
  const Zn = G.zone, f = Water.fishingWater({ water: Zn.water, ponds: Zn.ponds, bays: Zn.bays }), at = [];
  if (kind === 'river') for (const rv of Zn.water.rivers) for (const [x, z, hw] of rv.pts) at.push([x, z, hw]);
  else for (const l of Zn.water.lakes) at.push([l.x, l.z, l.r]);
  for (const [x, z, r] of at) for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2, px = x + Math.cos(a) * (r + 3 + minD), pz = z + Math.sin(a) * (r + 3 + minD), s = Water.castSpot(f, px, pz, I.FISHING.reach);
    if (!s || s.water !== kind || s.d < minD || !G.world.canStand(px, pz)) continue;
    G.hero.x = px; G.hero.z = pz;
    if (!G.interactables().some(o => o.kind !== 'fish' && Math.hypot(o.x - px, o.z - pz) < 4)) return s;
  }
  assert.fail('no bank of a ' + kind);
}
async function angler({ seed = 5, name = 'Izaak', zone = 'furrowfield', skill = 0, kind = 'river', learn = true, minD = 0 } = {}) {
  const G = createGame({ seed });
  await G.start({ name, race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  if (learn) { G.learnSecondary('fishing'); G.learnSecondary('cooking'); G.char.prof.secondary.fishing = skill; }
  G.enter('field', { zone });
  calm(G);
  bank(G, kind, minD);
  return G;
}
const toBite = G => { for (let i = 0; i < 400 && G.fishing?.phase === 'wait'; i++) G.step(DT); assert.equal(G.fishing?.phase, 'bite'); };

// ---------------------------------------------------------------- with no server character: the client's own rolls

test('the odds: no lake fish in a river, no river fish anywhere else, less junk with skill', () => {
  for (let t = 1; t <= 5; t++) {
    const lo = I.fishOdds(t, 'river', I.gatherSkill(t)), hi = I.fishOdds(t, 'river', I.gatherSkill(t) + 60);
    assert.ok(!('lake' in lo) && !('river' in I.fishOdds(t, 'lake', 300)));
    assert.ok(hi.junk < lo.junk && hi.prize > lo.prize && hi.trophy > lo.trophy);
  }
  const r = rng(3), n = {};
  for (let i = 0; i < 4000; i++) { const c = I.catchFish({ tier: 2, water: 'river', skill: 60, rng: r }); n[c.cls] = (n[c.cls] || 0) + 1; assert.equal(I.MATERIALS[c.mat.id].tier, 2); }
  assert.ok(Math.abs(n.junk / 4000 - 0.16) < 0.03 && Math.abs(n.trophy / 4000 - 0.04) < 0.015, JSON.stringify(n));
});

test('water: a line lands on the water, off the bridge you stand on, in every kind of water', () => {
  const seen = { river: 0, lake: 0, pond: 0, bay: 0, bridge: 0 };
  for (const id of ['furrowfield', 'dewdrop_isle', 'mycelmere_bog']) {
    const Zn = Z.buildZone(id), f = Water.fishingWater({ water: Zn.water, ponds: Zn.ponds, bays: Zn.bays });
    const ask = (x, z, k, kind) => { const s = Water.castSpot(f, x, z, I.FISHING.reach); if (!s) return; seen[k]++; assert.ok(f.depth(s.x, s.z) >= 1, 'on the water'); assert.equal(s.water, kind, k); assert.ok(Math.hypot(s.x - x, s.z - z) < I.FISHING.reach + 5); assert.ok(Zn.water.bridges.every(b => Water.deckDistance(b, s.x, s.z) >= 1), 'not under a bridge'); };
    for (const rv of Zn.water.rivers) { const [x, z, hw] = rv.pts[rv.pts.length >> 1]; ask(x, z + hw + 2, 'river', 'river'); }
    const river = Water.waterField({ rivers: Zn.water.rivers });
    for (const l of Zn.water.lakes) for (let k = 0; k < 12; k++) {       // all round it, but for where a river runs in
      const a = k / 12 * Math.PI * 2, r = Water.lakeRadius(l, a) + 3, x = l.x + Math.cos(a) * r, z = l.z + Math.sin(a) * r;
      if (river(x, z) < -9) ask(x, z, 'lake', 'lake');
    }
    for (const p of Zn.ponds) ask(p.x + p.r, p.z, 'pond', 'lake');
    for (const e of Zn.exits.filter(e => e.kind === 'ferry')) ask(e.x, e.z, 'bay', 'lake');
    for (const b of Zn.water.bridges) { ask(b.x, b.z, 'bridge', 'river'); assert.equal(Water.castSpot(f, b.x, b.z, I.FISHING.reach).d, 0); }
  }
  assert.ok(Object.values(seen).every(n => n > 0), JSON.stringify(seen));
});

test('the town: its river takes a line, tier 1; the square does not', async () => {
  const G = createGame({ seed: 2 });
  await G.start({ name: 'Dock', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  G.enter('town');
  assert.equal(G.waterNear(), null);
  const w = CITY.water[0]; G.hero.x = w.x - w.hw - 3; G.hero.z = 1;
  const s = G.waterNear();
  assert.ok(s && s.water === 'river' && s.tier === 1 && s.x > w.x - w.hw + 1.9, JSON.stringify(s));
});

test('the E key: unlearned water says so up close, needs its skill, and never outranks what you stand by', async () => {
  const G = await angler({ learn: false });
  const s = G.waterNear();
  assert.ok(s.d <= 4);
  let o = G.interactables().find(x => x.id === 'fish');
  assert.equal(o.label, 'Water: learn Fishing to cast a line');
  assert.equal(G.castLine().ok, false);
  G.ui = null; assert.ok(G.interact('fish')); assert.equal(G.ui, 'craft');
  bank(G, 'river', 4.5);
  assert.ok(G.waterNear().d > 4 && !G.interactables().some(x => x.id === 'fish'), 'quiet further off');
  G.learnSecondary('fishing');
  assert.equal(G.nearest().label, 'Cast a line (Fishing)');
  G.zone.nodes.push({ id: 'node:t', kind: 'herb', mat: 'x', tier: 1, name: 'Herb', prof: 'herbalism', x: G.hero.x + 2, z: G.hero.z });
  assert.equal(G.nearest().id, 'node:t', 'the herb at your feet first');
  const H = await angler({ zone: 'mycelmere_bog', name: 'Bogged' });
  assert.equal(H.waterNear().tier, 2);
  assert.equal(H.interactables().find(x => x.id === 'fish').label, 'This water needs Fishing 60');
  assert.equal(H.castLine().ok, false);
  H.char.prof.secondary.fishing = 60;
  assert.ok(H.castLine().ok);
  const V = await angler({ zone: 'vanishing_quarter', name: 'Tooearly', skill: 300 });
  assert.equal(V.castLine().ok, false, 'level 1 in tier 5 water'); assert.match(V.nearest().label, /needs level 16/);
});

test('a cast: the wait, the bite, the catch, XP for the work and for junk too', async () => {
  const G = await angler({ seed: 9 });
  assert.equal(G.reelIn().ok, false);
  const xp = () => W.totalXpTo(G.char.level) + G.char.xp, x0 = xp();
  assert.ok(G.interact('fish'));
  const f = G.fishing;
  assert.ok(f.phase === 'wait' && f.biteAt - f.startedAt >= 4 && f.biteAt - f.startedAt <= 8 && Math.abs(f.until - f.biteAt - 2.5) < 1e-9);
  assert.equal(G.nearest().label, 'Reel in');
  assert.equal(G.castLine().ok, false, 'one line at a time');
  toBite(G);
  assert.equal(G.nearest().label, 'Reel in!');
  const r = G.reelIn();
  assert.ok(r.ok && I.isFish(r.item.id) && r.item.lootedBy === 'Izaak');
  assert.equal(G.fishing, null);
  assert.equal(count(G, r.item.id), 1);
  assert.equal(xp() - x0, W.xpForWork('fish', W.TIER_LEVEL(1), 1), 'XP'); assert.equal(xp() - x0, 32);
  for (const re of [/^You cast your line\.$/, /^A bite! Reel it in!$/, /^Caught an? .+\.( \(fishing \d+\))?$/]) assert.ok(said(G, re), String(re));
  assert.deepEqual(G.fx.filter(e => e.type === 'fish').map(e => e.phase), ['cast', 'bite', 'catch']);
  // sixty casts: skill rises, stacks merge, junk pays the same XP
  let junk = 0;
  for (let i = 0; i < 60; i++) {
    assert.ok(G.castLine().ok); toBite(G); const b = xp(), k = G.reelIn();
    if (I.MATERIALS[k.item.id].fish === 'junk') { junk++; assert.ok(xp() > b, 'junk is work'); }
  }
  assert.ok(junk > 0 && G.char.prof.secondary.fishing > 20);
  const mine = G.char.bag.slots.filter(s => s && I.isFish(s.id));
  assert.equal(mine.reduce((n, s) => n + s.qty, 0), 61);
  assert.ok(mine.length < 15, 'stacked');
  assert.ok(mine.every(s => I.MATERIALS[s.id].fish !== 'lake'), 'a river has no lake fish');
});

test('misses and early reeling lose the fish, a full bag is refused before the cast', async () => {
  const G = await angler({ seed: 11 });
  G.castLine(); toBite(G); run(G, 2.6);
  assert.equal(G.fishing, null); assert.ok(said(G, /^It got away\.$/));
  G.castLine(); run(G, 1);
  assert.equal(G.reelIn().ok, false); assert.equal(G.fishing, null); assert.ok(said(G, /^You reel in an empty line\.$/));
  assert.ok(!G.char.bag.slots.some(s => s && I.isFish(s.id)));
  for (let i = 0; i < Bag.BAG_SIZE; i++) G.char.bag.slots[i] ||= { ...D.makeGood('bone_meal', 10), uid: 'x' + i };
  assert.equal(G.castLine().reason, 'bag full'); assert.equal(G.fishing, null);
});

test('what takes the line out of the water', async () => {
  const G = await angler({ seed: 13 }), h = () => G.hero;
  const cast = () => { h().lastCombatAt = -999; h().hp = h().maxHp; h().casting = null; h().cc = {}; bank(G); assert.ok(G.castLine().ok, G.log.at(-1).msg); G.step(DT); assert.ok(G.fishing); };
  const gone = why => { G.step(DT); assert.equal(G.fishing, null, why); assert.equal(G.fx.filter(e => e.type === 'fish').at(-1).phase, 'cancel', why); };
  cast(); h().x += 0.5; gone('moving');
  cast(); h().stats.dmgTaken += 1; gone('damage');
  const foe = F.makeMonster(G.world, W.MONSTER.weevil_rat, { x: h().x + 60, z: h().z + 60 });
  cast(); C.applyCC(G.world, foe, h(), { kind: 'stun', duration: 3 }); gone('a stun');
  cast(); h().casting = { until: 1e9 }; gone('casting'); h().casting = null;
  cast(); G.enter('town'); assert.equal(G.fishing, null, 'leaving');
  G.enter('field', { zone: 'furrowfield' }); calm(G);
  cast(); G.enter('dungeon', { dungeon: 'dun_root_cellar' }); assert.equal(G.fishing, null, 'a building');
  G.enter('field', { zone: 'furrowfield' }); calm(G);
  h().lastCombatAt = G.world.t; assert.equal(G.castLine().reason, 'combat');
  // a skill that goes off at once
  cast(); const mob = F.makeMonster(G.world, W.MONSTER.weevil_rat, { x: h().x + 1.5, z: h().z, level: 1 }); G.target = mob;
  let k = -1; for (let i = 0; i < 8 && k < 0; i++) { h().res.cur = h().res.max; if (G.cast(i, true).ok) k = i; }
  assert.ok(k >= 0); assert.equal(G.fishing, null, 'a skill');
});

test('a click on the bobber or the water casts from where you stand', async () => {
  const G = await angler({ seed: 15 }), x = G.hero.x, o = G.interactables().find(i => i.id === 'fish');
  G.pending = { interact: 'fish' }; G.moveTo = { x: o.x, z: o.z, range: 1.6 };
  G.step(DT);
  assert.ok(G.fishing && G.moveTo === null && G.hero.x === x);
});

test('waterNear is cheap: asked again and again in one spot it looks once', async () => {
  const G = await angler();
  G.waterNear();
  const t = performance.now(); for (let i = 0; i < 20000; i++) G.waterNear();
  assert.ok(performance.now() - t < 200, (performance.now() - t).toFixed(0) + ' ms');
});

const dishOf = (kind, tier = 1) => Object.values(I.DISHES).find(d => d.dish === kind && d.tier === tier);
const recipeOf = d => I.RECIPES.find(r => r.output.kind === 'dish' && r.output.id === d.id);
const pantry = (G, rec, times = 1) => { for (const m of rec.mats) for (let left = m.qty * times; left > 0; left -= 10) G.give(I.makeMat(m.id, Math.min(10, left))); };

test('cooking: gates, no quality, stacks of ten, cook XP; a boxed lunch is a trade order', async () => {
  const G = await angler({ seed: 17 }), stew = dishOf('stew'), rec = recipeOf(stew);
  assert.equal(G.craft(rec.id).ok, false, 'no ingredients');
  G.char.bag = Bag.newBag();
  pantry(G, rec, 12);
  G.fx.length = 0;
  let r;
  for (let i = 0; i < 12; i++) { r = G.craft(rec.id); assert.ok(r.ok, r.reason); assert.equal(r.quality, null); assert.equal(r.xp, W.xpForWork('cook', rec.level, G.char.level)); }
  assert.deepEqual(G.char.bag.slots.filter(Boolean).map(s => [s.id, s.qty]).sort((a, b) => b[1] - a[1]), [[stew.id, 10], [stew.id, 2]]);
  assert.ok(G.char.prof.secondary.cooking > 3);
  assert.ok(said(G, /^Cooked Cellar Carp Stew\. \(cooking \d+\)$/) && !said(G, /quality|MASTERWORK/));
  assert.ok(G.fx.some(e => e.type === 'cook' && e.item.id === stew.id));
  const feast = recipeOf(dishOf('feast')); G.char.prof.secondary.cooking = 0; pantry(G, feast);
  const held = feast.mats.map(m => count(G, m.id)); assert.equal(G.craft(feast.id).ok, false); assert.deepEqual(feast.mats.map(m => count(G, m.id)), held, 'nothing used up');
  const lunch = I.RECIPES.find(x => x.trade && x.profession === 'cooking'); pantry(G, lunch, 2);
  r = G.craft(lunch.id); assert.ok(r.ok); assert.equal(r.xp, W.xpForWork('craft', lunch.level, G.char.level));
  assert.equal(count(G, lunch.output.id), 1); assert.ok(G.vendorPrice(r.item) >= I.MATERIALS[lunch.output.id].fair);
  assert.equal(G.craft(lunch.id).ok, false, 'the trade clock');
});

test('cooking with no room: refused before the ingredients go; on a stack of the same it fits', async () => {
  const G = await angler({ seed: 19 }), stew = dishOf('stew'), rec = recipeOf(stew);
  G.char.bag = Bag.newBag(); pantry(G, rec, 3);                                     // three stacks of three: cooking one frees nothing
  for (let i = 0; i < Bag.BAG_SIZE; i++) G.char.bag.slots[i] ||= { ...D.makeGood('bone_meal', 10), uid: 'x' + i };
  assert.equal(G.craft(rec.id).reason, 'bag full'); assert.ok(rec.mats.every(m => count(G, m.id) === 3 * m.qty));
  G.char.bag.slots[Bag.BAG_SIZE - 1] = { ...I.makeDish(stew.id, 4), uid: 'd' };
  assert.ok(G.craft(rec.id).ok); assert.equal(count(G, stew.id), 5); assert.equal(G.ground.length, 0);
});

test('eating: eight seconds of peace, then Well Fed beside an elixir; it crosses zones, is saved, and runs out', async () => {
  const G = await angler({ seed: 21 }), pie = dishOf('supper'), h = () => G.hero;
  G.char.bag = Bag.newBag(); G.give(I.makeDish(pie.id, 3)); assert.ok(G.setQuick(0, pie.id));
  assert.equal(G.quickSlots()[0].count, 3); assert.equal(G.quickSlots()[0].effect, 'meal');
  h().lastCombatAt = G.world.t; assert.equal(G.useQuick(0).reason, 'combat'); assert.equal(count(G, pie.id), 3, 'not used up');
  h().lastCombatAt = -999; h().moving = true; assert.equal(G.useQuick(0).reason, 'moving'); h().moving = false;
  h().hp = 1; const base = { ...G.gearStats() };
  assert.ok(G.useQuick(0).ok); assert.equal(count(G, pie.id), 2, 'gone from the first bite');
  assert.ok(G.eating && Math.abs(G.eating.until - G.time - 8) < 1e-9 && G.eating.heal === Math.round(h().maxHp * pie.heal) && G.eating.id === pie.id);
  assert.ok(said(G, new RegExp(`^${pie.name}: eating\\.\\.\\.$`)) && G.fx.some(e => e.type === 'eat'));
  run(G, 4); const half = h().hp; assert.ok(half > 1 + G.eating.heal * 0.4 && G.char.buffs.length === 0, 'half the healing, no buff yet');
  h().x += 1; G.step(DT); assert.equal(G.eating, null); assert.ok(h().hp >= half, 'what you ate stays'); assert.equal(G.char.buffs.length, 0);
  run(G, 1); assert.equal(G.useQuick(0).reason, 'cooldown'); run(G, 6);
  h().hp = h().maxHp; assert.ok(G.useQuick(0).ok, 'at full health too'); run(G, 8.2);
  assert.equal(G.eating, null);
  const rec = G.char.buffs[0]; assert.deepEqual(rec.item, { id: pie.id, name: pie.name, effect: 'meal', stats: pie.stats, level: pie.level });
  assert.ok(Math.abs(rec.until - G.time - 900) < 1);
  for (const [s, v] of Object.entries(pie.stats)) assert.equal(G.gearStats()[s], (base[s] || 0) + v, s);
  const aura = () => h().auras.filter(a => a.wellFed); assert.equal(aura().length, 1); assert.equal(aura()[0].name, 'Well Fed'); assert.match(aura()[0].text, /Composure.*Stamina/);
  assert.ok(said(G, /^Well Fed: \+\d+ Composure, \+\d+ Stamina for 15 min\.$/));
  const elixir = Object.entries(I.CONSUMABLES).find(([, c]) => c.effect === 'buff' && c.stat === 'sta')[0], c = I.CONSUMABLES[elixir];
  G.give({ type: 'consumable', id: elixir, name: c.name, level: 5, effect: 'buff', stat: 'sta', potency: 5, qty: 1, quality: 96, fair: 9 });
  assert.ok(G.useConsumable(G.char.bag.slots.findIndex(s => s?.id === elixir)).ok);
  assert.equal(G.gearStats().sta, (base.sta || 0) + pie.stats.sta + 5, 'both');
  G.enter('town'); assert.equal(aura().length, 1); assert.equal(G.char.buffs.length, 2); assert.equal(h().maxHp > 0, true);
  const saved = JSON.parse(JSON.stringify(G.snapshot())); assert.ok(saved.buffs.some(b => b.item.effect === 'meal' && b.left > 880 && b.item.stats.sta === pie.stats.sta));
  // another dish takes the first one's place, not the elixir's
  const stew = dishOf('fry'); G.give(I.makeDish(stew.id)); run(G, 3); G.itemCd = {}; h().itemCd = {};
  assert.ok(G.useConsumable(G.char.bag.slots.findIndex(s => s?.id === stew.id)).ok, G.log.at(-1).msg); run(G, 8.2);
  assert.deepEqual(G.char.buffs.map(b => b.item.effect).sort(), ['buff', 'meal']); assert.equal(aura()[0].key, stew.id);
  assert.equal(G.gearStats().attack_power, (base.attack_power || 0) + stew.stats.attack_power);
  G.char.buffs.forEach(b => { b.until = G.time + 1; }); h().auras.forEach(a => { a.until = G.world.t + 1; }); run(G, 2.2);
  assert.equal(G.char.buffs.length, 0); assert.equal(aura().length, 0); assert.equal(G.gearStats().attack_power || 0, base.attack_power || 0);
});

test('damage, a fight and casting a line all end a meal; Well Fed outlives a death as an elixir does', async () => {
  const G = await angler({ seed: 23 }), d = dishOf('stew');
  const eat = () => { G.itemCd = {}; G.hero.itemCd = {}; G.hero.lastCombatAt = -999; G.char.bag.slots[0] = { ...I.makeDish(d.id, 5), uid: 'e' }; assert.ok(G.useConsumable(0).ok, G.log.at(-1).msg); G.step(DT); assert.ok(G.eating); };
  eat(); G.hero.stats.dmgTaken += 1; G.step(DT); assert.equal(G.eating, null);
  eat(); G.hero.lastCombatAt = G.world.t; G.step(DT); assert.equal(G.eating, null);
  eat(); assert.ok(G.castLine().ok); assert.equal(G.eating, null); assert.ok(G.fishing);
  eat(); assert.equal(G.fishing, null, 'and a meal ends the cast'); G.enter('town'); assert.equal(G.eating, null);
  eat(); run(G, 8.2); assert.equal(G.char.buffs.length, 1);
  G.enter('field', { zone: 'furrowfield' }); calm(G);
  const mon = F.makeMonster(G.world, Object.values(D.MONSTERS)[0], { x: G.hero.x + 1, z: G.hero.z, level: 1 });
  G.hero.hp = 1; G.hero.mitigation = 0; C.dealDamage(G.world, mon, G.hero, 1e6, { direct: false }); G.step(DT);
  assert.ok(G.deathReport); assert.equal(G.char.buffs.filter(b => b.item.effect === 'meal').length, 1); assert.ok(G.hero.auras.some(a => a.wellFed));
});

test('neighbours sell a little fish and a dish beside what the story needs', () => {
  for (const [seed, grid] of [[5], [9], [31, [18, 16]]]) {
    const s = Shop.makeNeighborShop('Mags ' + seed, seed, grid ? { grid } : {}), all = () => s.fixtures.flatMap(f => f.slots.map(x => x.item)).filter(Boolean);
    const potions = () => all().filter(i => i.type === 'consumable' && !I.isDish(i)).length;
    assert.equal(potions(), Shop.NEIGHBOR_STOCK.consumable);
    for (const f of s.fixtures) for (const x of f.slots) if (x.item && !potions.done && x.item.type === 'consumable' && !I.isDish(x.item)) { x.item = null; potions.done = true; }
    Shop.restockNeighbor(s);
    assert.equal(potions(), Shop.NEIGHBOR_STOCK.consumable, 'a dish does not count as a potion');
    if (grid) assert.ok(all().filter(i => I.isFish(i.id)).length === Shop.NEIGHBOR_STOCK.fish && all().filter(I.isDish).length === Shop.NEIGHBOR_STOCK.dishes);
  }
});

// ---------------------------------------------------------------- against a server (js/net.js offline world)

const rows = me => Object.values(Net._net()._world().items).filter(i => i.owner_id === me && i.container === 'bag').sort((a, b) => a.slot - b.slot);
// both bags, as { slot, id, qty, row } of the fish, dishes and ingredients
const same = (G, me, why) => assert.deepEqual(
  G.char.bag.slots.flatMap((s, i) => (s && s.netId && s.type !== 'gear' && s.type !== 'good' ? [[i, s.id, s.qty, s.netId]] : [])),
  rows(me).filter(i => ['material', 'consumable'].includes(i.kind)).map(i => [i.slot, i.def, i.qty, i.id]), why);
const unbound = G => G.char.bag.slots.filter(s => s && !s.netId && (s.type === 'mat' || I.isDish(s)));

test('the offline server: catch_fish and its refusals, craft_item, use_consumable and what claim_loot turns away', async () => {
  await Net.init();
  const G = await angler({ name: 'Rowan', learn: false }), n = Net._net(), Wd = n._world(), me = Net.selfId(), again = () => { Wd.fishAt[me] = 0; };
  assert.equal(Net.netMode(), 'offline'); assert.ok(Net.hasServerCharacter());
  const no = async (p, status, re) => { await assert.rejects(p, e => e.status === status && re.test(e.message)); };
  await no(n.catchFish(me, 1, 'river'), 409, /learn fishing/);
  await n.learnProfession(me, 'fishing'); await n.learnProfession(me, 'cooking');
  await no(n.catchFish(me, 0, 'river'), 400, /no such water/); await no(n.catchFish(me, 6, 'river'), 400, /no such water/);
  await no(n.catchFish(me, 2, 'river'), 409, /needs fishing 60/);
  Wd.profs[me].fishing = 300; await no(n.catchFish(me, 5, 'river'), 409, /too wild/); Wd.profs[me].fishing = 0;
  let r = await n.catchFish(me, 1, 'river');
  assert.deepEqual(Object.keys(r).sort(), ['cls', 'def', 'item', 'skill', 'skill_up']);
  assert.ok(I.isFish(r.def) && r.item.looted_by === me && r.item.def === r.def && r.skill === 1 && r.skill_up);
  await no(n.catchFish(me, 1, 'river'), 429, /still out/);
  for (let i = 0; i < 30; i++) { again(); r = await n.catchFish(me, 1, 'lake'); assert.notEqual(r.cls, 'river'); assert.equal(Wd.items[r.item.id].qty, r.item.qty); }
  assert.ok(rows(me).filter(i => I.isFish(i.def)).length <= 8, 'stacked');
  const free = []; for (let s = 0; s < NetMod.RULES.bagSlots; s++) if (!rows(me).some(i => i.slot === s)) { const id = ++Wd.seq; free.push(id); Wd.items[id] = { id, kind: 'goods', def: 'bone_meal', name: 'Bone Meal', level: 1, rarity: 'common', qty: 10, stats: {}, owner_id: me, container: 'bag', slot: s }; }
  again(); await no(n.catchFish(me, 1, 'river'), 409, /bag is full/); for (const id of free) delete Wd.items[id];
  // cooking on the server
  const stew = dishOf('stew'), rec = recipeOf(stew), chars = Wd.chars[me]; chars.gold = 9999;
  await no(n.craftItem(me, rec.id), 409, /you need/);
  const put = (def, qty) => { const id = ++Wd.seq; const used = new Set(rows(me).map(i => i.slot)); let slot = 0; while (used.has(slot)) slot++; Wd.items[id] = { id, kind: 'material', def, name: def, level: 1, rarity: 'common', qty, stats: {}, owner_id: me, container: 'bag', slot }; };
  for (const m of rec.mats) put(m.id, 10);
  const a = await n.craftItem(me, rec.id), b = await n.craftItem(me, rec.id);
  assert.ok(a.quality === null && a.skill >= 1 && b.item.id === a.item.id && b.item.qty === 2);
  assert.ok(b.item.kind === 'consumable' && b.item.level === rec.level && b.item.potency === stew.base && b.item.quality === null && !b.item.looted_by && b.item.fair === stew.fair * 2);
  const it = Net.itemFromNet(b.item); assert.ok(I.isDish(it) && it.fair === stew.fair && it.effect === 'meal' && !('crafted' in it) && !('quality' in it) && Bag.merges(it));
  assert.equal(NetMod.vendorValue(b.item), Math.round(stew.fair * 2 * I.VENDOR_RATE));
  const u = await n.useConsumable(me, b.item.id); assert.ok(u.effect === 'meal' && u.category === 'meal' && u.cooldown_secs === 10 && u.duration_secs === 900 && u.left === 1);
  await no(n.useConsumable(me, b.item.id), 409, /not ready/);
  Wd.chars[me].loot_claimed_at -= 600000;
  const claim = await n.claimLoot(me, [{ kind: 'material', id: I.FISH[4], qty: 1 }, { kind: 'consumable', id: stew.id, qty: 1 }, { kind: 'material', id: stew.id }, { kind: 'material', id: 'trade_cooking_1' }], 0, 0);
  assert.equal(claim.items.length, 0); assert.match(claim.refused[0].why, /catch_fish/);
  assert.equal(NetMod.RULES.fishCastSecs, I.FISHING.castSecs);
  // the street's neighbours carry it too
  const bots = Object.values(Wd.items).filter(i => i.container === 'shelf');
  await n.listHouses(me).catch(() => {}); assert.ok(bots.some(i => I.isFish(i.def)) && bots.some(i => I.DISHES[i.def]) && bots.filter(i => i.kind === 'consumable' && !I.DISHES[i.def]).length >= 16);
});

test('fishing and cooking against the offline world: one fish a catch, and both bags end the same', async () => {
  const G = await angler({ name: 'Wren', seed: 31 }), Wd = Net._net()._world(), me = Net.selfId();
  G.char.bag = Bag.newBag(); for (const i of rows(me)) delete Wd.items[i.id];
  let fish = 0;
  for (let i = 0; i < 25; i++) {
    (Wd.fishAt ||= {})[me] = 0;
    assert.ok(G.castLine().ok, G.log.at(-1).msg); toBite(G);
    const r = G.reelIn(); assert.ok(r.ok && G.fishing.phase === 'reel' && !r.item);
    assert.equal(G.reelIn().ok, false);
    await r.server; fish++;
    assert.ok(r.item && G.fishing === null);
  }
  assert.equal(G.char.bag.slots.reduce((n, s) => n + (s && I.isFish(s.id) ? s.qty : 0), 0), fish);
  assert.equal(unbound(G).length, 0); same(G, me, 'after fishing');
  assert.equal(G.char.prof.secondary.fishing, Wd.profs[me].fishing);
  // the offline world refuses (a second cast in no time by the wall clock): the client is the truth there
  G.castLine(); toBite(G); const r = G.reelIn(); await r.server; assert.ok(r.ok && r.item, 'still one fish'); fish++;
  assert.equal(G.char.bag.slots.reduce((n, s) => n + (s && I.isFish(s.id) ? s.qty : 0), 0), fish);
  // buy salt, cook at once, three pots without waiting
  G.char.bag = Bag.newBag(); for (const i of rows(me)) delete Wd.items[i.id];
  const stew = dishOf('stew'), rec = recipeOf(stew); G.char.gold = Wd.chars[me].gold = 5000;
  for (const m of rec.mats) if (m.id !== 'cooking_salt') { const d = I.makeMat(m.id, 5); d.lootedBy = 'Wren'; const id = ++Wd.seq; Wd.items[id] = { id, kind: 'material', def: m.id, name: d.name, level: 1, rarity: 'common', qty: 5, stats: {}, owner_id: me, container: 'bag', slot: rows(me).length, looted_by: me }; }
  G.char.bag.slots = [...rows(me).map(i => Net.itemFromNet(Net._net()._world().items[i.id])), ...new Array(23).fill(null)];
  G.buySupply('cooking_salt', 6);
  const pots = [G.craft(rec.id), G.craft(rec.id), G.craft(rec.id)]; assert.ok(pots.every(p => p.ok));
  assert.equal(count(G, stew.id), 3); await Promise.all(pots.map(p => p.server));
  assert.ok((await pots[2].server).ok); assert.equal(count(G, stew.id), 3); assert.equal(unbound(G).length, 0); same(G, me, 'after cooking');
  assert.equal(G.char.prof.secondary.cooking, Wd.profs[me].cooking); assert.ok(G.craftResult.fromServer);
  assert.ok(G.useConsumable(G.char.bag.slots.findIndex(s => s?.id === stew.id)).ok); await new Promise(f => setTimeout(f, 5)); same(G, me, 'after a meal');
});

test('against a live server: its roll is the only truth, whatever it answers or does not', async () => {
  const n = Net._net(), real = { catchFish: n.catchFish, craftItem: n.craftItem, useConsumable: n.useConsumable };
  n.mode = 'online';            // the same calls, played by the offline world; now the server's bag wins every time
  try {
    const G = await angler({ name: 'Marlin', seed: 41 }), Wd = n._world(), me = Net.selfId();
    assert.ok(Net.isOnline()); await G.syncServer();
    const total = () => G.char.bag.slots.reduce((t, s) => t + (s && I.isFish(s.id) ? s.qty : 0), 0), theirs = () => rows(me).filter(i => I.isFish(i.def)).reduce((t, i) => t + i.qty, 0);
    const go = async () => { (Wd.fishAt ||= {})[me] = 0; bank(G); assert.ok(G.castLine().ok, G.log.at(-1).msg); toBite(G); const r = G.reelIn(); return { r, res: await r.server }; };
    Wd.profs[me].fishing = 0;
    for (let i = 0; i < 12; i++) await go();
    assert.equal(total(), 12); assert.equal(theirs(), 12); same(G, me); assert.equal(G.char.prof.secondary.fishing, Wd.profs[me].fishing);
    // refused: no fish, no XP, and it says why
    G.netPending.xp = 0;
    n.catchFish = async () => { const e = new Error('your line is still out'); e.status = 429; throw e; };
    let { r } = await go(); assert.equal(r.ok, false); assert.equal(total(), 12); assert.ok(said(G, /^It got away: your line is still out\.$/)); assert.equal(G.netPending.xp, 0);
    // no answer, and it never got there
    n.catchFish = async () => { throw new TypeError('Failed to fetch'); };
    ({ r } = await go()); assert.equal(r.ok, false); assert.equal(total(), 12);
    // no answer, but it had been landed: found in the bag, once
    n.catchFish = async (...a) => { await real.catchFish(...a); throw new TypeError('Failed to fetch'); };
    ({ r } = await go()); assert.ok(r.item, 'counted'); assert.equal(total(), 13); assert.equal(theirs(), 13); assert.ok(G.netPending.xp > 0);
    // walking off while it reels: the fish still comes, and into another zone too
    let open; n.catchFish = async (...a) => { await new Promise(f => { open = f; }); return real.catchFish(...a); };
    Wd.fishAt[me] = 0; bank(G); G.castLine(); toBite(G); r = G.reelIn(); await new Promise(f => setTimeout(f, 0));
    G.hero.x += 1; G.step(DT); assert.equal(G.fishing, null); G.enter('town'); open(); await r.server; assert.ok(r.item); assert.equal(total(), 14); same(G, me);
    n.catchFish = real.catchFish; G.enter('field', { zone: 'furrowfield' }); calm(G);
    // cooking: the word waits for the server, and its skill is the skill
    const stew = dishOf('stew'), rec = recipeOf(stew);
    for (const m of rec.mats) { const id = ++Wd.seq, used = new Set(rows(me).map(i => i.slot)); let slot = 0; while (used.has(slot)) slot++; Wd.items[id] = { id, kind: 'material', def: m.id, name: I.MATERIALS[m.id].name, level: 1, rarity: 'common', qty: 9, stats: {}, owner_id: me, container: 'bag', slot }; }
    Wd.profs[me].cooking = 0; await G.syncServer(); const log0 = G.log.length;
    const p = [G.craft(rec.id), G.craft(rec.id)]; assert.ok(p.every(x => x.ok)); assert.ok(!G.log.slice(log0).some(l => /^Cooked/.test(l.msg)), 'not cooked yet');
    await Promise.all(p.map(x => x.server)); assert.ok(said(G, /^Cooked /)); assert.equal(count(G, stew.id), 2); same(G, me); assert.equal(G.char.prof.secondary.cooking, Wd.profs[me].cooking);
    assert.ok(!G.log.some(l => /didn't have/.test(l.msg)));
    const mats = rec.mats.map(m => count(G, m.id));
    n.craftItem = async () => { const e = new Error('needs skill 60'); e.status = 409; throw e; };
    const bad = G.craft(rec.id); await bad.server; assert.equal(count(G, stew.id), 2); assert.deepEqual(rec.mats.map(m => count(G, m.id)), mats, 'the ingredients are back'); assert.equal(G.craftResult.ok, false); assert.ok(said(G, /did not get cooked: needs skill 60/));
    n.craftItem = real.craftItem;
    // eating: a dish the server will not take off the stack is not eaten
    const at = () => G.char.bag.slots.findIndex(s => s?.id === stew.id);
    n.useConsumable = async () => { const e = new Error('not ready yet (4 s)'); e.status = 409; throw e; };
    let m = G.useConsumable(at()); assert.ok(m.ok && G.eating); await m.server; assert.equal(G.eating, null); assert.equal(count(G, stew.id), 2);
    n.useConsumable = real.useConsumable; G.itemCd = {}; G.hero.itemCd = {};
    m = G.useConsumable(at()); await m.server; assert.ok(G.eating); await G.syncServer(); assert.equal(count(G, stew.id), 1); same(G, me);
    // buying a dish and a fish off a shelf keeps their shape
    const shelf = Object.values(Wd.listings).find(l => I.DISHES[Wd.items[l.item_id].def]); Wd.chars[me].gold = 9999;
    const got = await n.buyFromShop(me, shelf.id); assert.ok(I.isDish(Net.itemFromNet(got.item)));
  } finally { Object.assign(n, real, { mode: 'offline' }); }
});

// Time passes when a sleep is asked for: Date.now() jumps ahead by it. Returns the way back.
function fastSleep() {
  const D0 = Date.now, T0 = globalThis.setTimeout; let skew = 0;
  Date.now = () => D0() + skew;
  globalThis.setTimeout = (f, ms = 0, ...a) => T0(() => { skew += ms; f(...a); }, 0);
  return () => { Date.now = D0; globalThis.setTimeout = T0; };
}
const seat = async (name, seed) => { const G = await angler({ name, seed }); assert.ok(Net.hasServerCharacter()); const Wd = Net._net()._world(), me = Net.selfId(); await 0; Wd.fishAt ||= {}; return { G, Wd, me }; };
const row = (Wd, me, def, qty, slot, extra = {}) => { const id = ++Wd.seq; Wd.items[id] = { id, kind: 'material', def, name: I.MATERIALS[def].name, level: 1, rarity: 'common', qty, stats: {}, owner_id: me, container: 'bag', slot, ...extra }; return id; };
const online = async f => { await Net.init(); const n = Net._net();      // a world of its own (four characters a server is the limit)
  n.mode = 'online'; const back = { catchFish: n.catchFish, craftItem: n.craftItem, claimLoot: n.claimLoot, learnProfession: n.learnProfession, loadCharacter: n.loadCharacter, sellToVendor: n.sellToVendor, mode: 'offline' }; try { await f(n); } finally { Object.assign(n, back); } };

test('herbs fresh from the field: the pot waits for their claim, and drops claimed too fast are never lost', () => online(async n => {
  const { G, Wd, me } = await seat('Sorrel', 51), undo = fastSleep();
  try {
    for (const i of rows(me)) delete Wd.items[i.id];
    const soup = I.RECIPE['cooking:cellar_thyme_soup:3'], herb = soup.mats.find(m => m.id !== 'cooking_salt').id, need = soup.mats.find(m => m.id === herb).qty;
    G.learnSecondary('herbalism'); Wd.profs[me].cooking = 20; await G.syncServer(); row(Wd, me, 'cooking_salt', 9, 0); await G.syncServer();
    const pick = k => { for (let i = 0; i < k; i++) { const m = I.makeMat(herb, need); m.lootedBy = 'Sorrel'; G.give(m); G.netPending.items.push(m); } };
    // four picks at once, and the server has just been claimed from: it grants none, and none is lost
    G.netPending = { items: [], gold: 0, xp: 1, t: 0 }; await G.flushClaim();
    pick(4); G.netPending.gold = 500; const g0 = G.char.gold;
    await G.syncServer(); assert.equal(G.netPending.items.length, 4); assert.equal(count(G, herb), 4 * need, 'still in the bag'); assert.equal(G.char.gold + 0, g0 + 500, 'gold held back is not lost either');
    const r = G.craft(soup.id), dish = soup.output.id; assert.ok(r.ok, r.reason);
    await new Promise(f => setImmediate(f)); await G.syncServer({ flush: false });
    assert.equal(count(G, dish), 1, 'the pot is still on after a sync'); assert.equal(count(G, herb), 3 * need); assert.ok(!said(G, /^Cooked/));
    const res = await r.server; assert.ok(res.ok, res.error);
    assert.ok(said(G, /is simmering/) && said(G, /^Cooked Cellar Thyme Soup\./)); assert.ok(!said(G, /did not get cooked|didn't have/));
    assert.equal(count(G, dish), 1); assert.equal(count(G, herb), 3 * need);
    for (let i = 0; i < 8 && G.netPending.items.length; i++) { await new Promise(f => setTimeout(f, 10000)); await G.flushClaim(); }
    assert.equal(G.netPending.items.length, 0); assert.equal(rows(me).filter(i => i.def === herb).reduce((s, i) => s + i.qty, 0), 3 * need, 'every herb arrived'); same(G, me);
    // a claim that never gets an answer: the pot gives up, the herbs stay
    G.char.bag = Bag.newBag(); for (const i of rows(me)) delete Wd.items[i.id]; row(Wd, me, 'cooking_salt', 9, 0); await G.syncServer(); pick(1);
    n.claimLoot = async () => { throw new TypeError('Failed to fetch'); };
    const bad = G.craft(soup.id); await bad.server;
    assert.ok(said(G, /did not get cooked: your herbs are still being put away/)); assert.equal(count(G, herb), need); assert.equal(count(G, dish), 0); assert.equal(G.netPending.items.length, 1);
  } finally { undo(); }
}));

test('a skill the server never heard of is taught to it again, a few times and no more', () => online(async n => {
  const { G, Wd, me } = await seat('Bram', 53), real = n.learnProfession, undo = fastSleep();
  try {
    delete Wd.profs[me].fishing; delete Wd.profs[me].cooking;
    let asked = 0; n.learnProfession = async () => { asked++; throw new TypeError('Failed to fetch'); };
    for (let i = 0; i < 40; i++) { await G.syncServer(); await new Promise(f => setTimeout(f, 20000)); }
    assert.ok(asked >= 4 && asked <= 12, `${asked} tries for two skills`);
    assert.ok(G.char.prof.known.includes('fishing'));
  } finally { undo(); }
  n.learnProfession = real;
  const { G: H, Wd: Wh, me: mh } = await seat('Bramble', 54); delete Wh.profs[mh].fishing;
  await H.syncServer(); await new Promise(f => setImmediate(f)); assert.equal(Wh.profs[mh].fishing, 0, 'taught');
  Wh.fishAt[mh] = 0; bank(H); assert.ok(H.castLine().ok); toBite(H); const r = H.reelIn(); await r.server; assert.ok(r.item, 'and it can fish');
}));

test('a bag asked for before a sale and sent after it does not bring the sold thing back', () => online(async n => {
  const { G, Wd, me } = await seat('Tansy', 55);
  for (const i of rows(me)) delete Wd.items[i.id]; row(Wd, me, 'cooking_salt', 4, 3); row(Wd, me, 'flour', 2, 5); await G.syncServer();
  const real = n.loadCharacter; let gate, held = 0;
  n.loadCharacter = async (...a) => { const d = structuredClone(await real(...a)); if (!held++) await new Promise(f => { gate = f; }); return d; };      // read first, then slow on its way back
  const s = G.syncServer({ flush: false }); await new Promise(f => setImmediate(f));
  G.sellToVendor(3); await new Promise(f => setImmediate(f)); gate(); await s;
  assert.equal(count(G, 'cooking_salt'), 0); assert.equal(held, 2, 'asked again'); assert.equal(G.char.gold, Wd.chars[me].gold); same(G, me);
}));

test('two pots, and the first one\'s answer lost: both were cooked, both count', () => online(async n => {
  const { G, Wd, me } = await seat('Dill', 57), real = n.craftItem, stew = dishOf('stew'), rec = recipeOf(stew);
  for (const i of rows(me)) delete Wd.items[i.id]; rec.mats.forEach((m, k) => row(Wd, me, m.id, 10, k)); await G.syncServer();
  const both = async () => { const p = [G.craft(rec.id), G.craft(rec.id)]; await Promise.all(p.map(x => x.server)); return p.filter(x => x.xp > 0).length; };      // paid XP: the log says two alike only once
  let c = 0; n.craftItem = async (...a) => { const lost = c++ === 0, d = await real(...a); if (lost) throw new TypeError('Failed to fetch'); return d; };
  assert.equal(await both(), 2); assert.ok(!said(G, /did not get cooked/)); assert.equal(count(G, stew.id), 2); same(G, me);
  // the first never got there: one is cooked, and only one is said to be
  c = 0; n.craftItem = async (...a) => { if (c++ === 0) throw new TypeError('Failed to fetch'); return real(...a); };
  assert.equal(await both(), 1); assert.equal(G.log.filter(l => /did not get cooked/.test(l.msg)).length, 1); assert.equal(count(G, stew.id), 3); same(G, me);
}));

test('offline, a fish that lands on a full stack starts a new one', async () => {
  await Net.init();
  const { G, Wd, me } = await seat('Finn', 59), id = I.fishOf(1, 'river');
  G.char.bag = Bag.newBag(); for (const i of rows(me)) delete Wd.items[i.id];
  const net = row(Wd, me, id, 7, 0, { looted_by: me }); G.char.bag.slots[0] = { ...Net.itemFromNet(Wd.items[net]), qty: 10 };      // the world's copy lags behind
  const n = Net._net(), real = n.catchFish;
  n.catchFish = async () => { Wd.items[net].qty = 8; return { item: { ...Wd.items[net] }, def: id, cls: 'river', skill: 3, skill_up: false }; };
  try { G.castLine(); toBite(G); const r = G.reelIn(); await r.server; assert.ok(r.item); assert.equal(count(G, id), 11); assert.deepEqual(G.char.bag.slots.filter(Boolean).map(s => s.qty), [10, 1]); }
  finally { n.catchFish = real; }
});

test('held keys, a trolley on its way and a double tap do not cost you a cast or a meal', async () => {
  const G = await angler({ seed: 61, name: 'Reed' }), d = dishOf('stew');
  G.input.dx = 1; assert.equal(G.castLine().reason, 'moving'); assert.equal(G.fishing, null); assert.ok(said(G, /^Stand still to fish\.$/)); G.input.dx = 0;
  assert.ok(G.mountUp().summoning); assert.ok(G.castLine().ok); run(G, 2.5); assert.ok(G.fishing && !G.riding(), 'the trolley was sent back');
  G.stopFishing(null); G.char.bag.slots[0] = { ...I.makeDish(d.id, 2), uid: 'e', netId: null };
  assert.ok(G.mountUp().summoning); assert.ok(G.useConsumable(0).ok); run(G, 8.2); assert.ok(!G.riding() && G.char.buffs.some(b => b.item.effect === 'meal'), 'and the meal was finished');
  G.interact('fish'); const f = G.fishing; assert.ok(f); G.step(DT); G.interact('fish'); assert.equal(G.fishing, f, 'the second tap'); assert.ok(!said(G, /empty line/));
  run(G, 0.5); G.interact('fish'); assert.equal(G.fishing, null, 'a real one, later');
});

test('a world boss strips spells, not what you ate', async () => {
  const WB = await import('../js/worldboss.js'), G = await angler({ seed: 63, name: 'Fed' }), d = dishOf('feast', 5);
  F.addConsumableAura(G.world, G.hero, { ...I.makeDish(d.id), stats: d.stats }, 900);
  G.hero.auras.push({ key: 'spell', src: G.hero.id, until: G.world.t + 900, mods: {} });
  const b = F.makeMonster(G.world, W.MONSTER.weevil_rat, { x: G.hero.x + 3, z: G.hero.z, level: 25, hp: 1e9, dmgMult: 0 }); WB.armWorldBoss(b, 'wb_repossessor_prime');
  for (let t = 0; t < 60 && G.hero.auras.some(a => a.key === 'spell'); t += DT) { G.hero.hp = G.hero.maxHp; b.autoTarget = G.hero.id; b.hp = b.maxHp; G.step(DT); }
  assert.ok(!G.hero.auras.some(a => a.key === 'spell'), 'it did strip'); assert.ok(G.hero.auras.some(a => a.wellFed));
});

test('an before a vowel', async () => {
  await Net.init();
  const G = await angler({ seed: 65, name: 'Vow', zone: 'furrowfield' });
  const net = Net._net(), real = net.catchFish, id = I.FISH.find(x => I.MATERIALS[x].name === 'Emberscale Dace');
  net.catchFish = async () => ({ item: { id: 9e6, kind: 'material', def: id, name: 'Emberscale Dace', level: 1, rarity: 'common', qty: 1, slot: 20 }, def: id, cls: 'river', skill: 1, skill_up: false });
  try { G.castLine(); toBite(G); await G.reelIn().server; assert.ok(said(G, /^Caught an Emberscale Dace\.$/)); } finally { net.catchFish = real; }
});

test('the smallest stacks go into the pot first, as on the server', () => {
  const b = Bag.newBag(); b.slots[0] = I.makeMat('cooking_salt', 10); b.slots[3] = I.makeMat('cooking_salt', 2);
  assert.equal(Craft.takeFromBag(b, 'cooking_salt', 3), 3); assert.equal(b.slots[3], null); assert.equal(b.slots[0].qty, 9);
  // equals: the first slot, whichever row is older (take_stack: qty, container, slot)
  b.slots[2] = { ...I.makeMat('flour', 5), netId: 9 }; b.slots[7] = { ...I.makeMat('flour', 5), netId: 4 };
  Craft.takeFromBag(b, 'flour', 5); assert.equal(b.slots[2], null); assert.equal(b.slots[7].netId, 4);
});

test('looted gear reaches the server, stays on when put on at once, and fresh loot cannot be sold before it is counted', () => online(async n => {
  const { G, Wd, me } = await seat('Juniper', 61), undo = fastSleep();
  try {
    for (const i of rows(me)) delete Wd.items[i.id]; await G.syncServer();
    let gear; for (let k = 0; k < 400 && !gear; k++) gear = I.rollLoot({ monsterLevel: 1, monsterRank: 'champion', ruleset: 'pve', rng: G.r, forClass: G.char.cls }).drops.find(d => d.type === 'gear' && d.slot === 'chest' && (d.reqLevel || 1) <= G.char.level);
    assert.ok(gear, 'a chest piece dropped');
    let sent; const real = n.claimLoot; n.claimLoot = async (c, drops, ...a) => { sent = drops; return real(c, drops, ...a); };
    const pick = item => { const id = 'g' + Math.random(); G.ground.push({ id, x: 0, z: 0, looted: true, item }); assert.ok(G.pickup(id)); return G.char.bag.slots.findIndex(s => s?.uid === item.uid); };
    G.netPending.xp = 1; await G.flushClaim();                      // the claim clock starts now
    const at = pick(gear), g0 = G.char.gold;
    assert.equal(G.sellToVendor(at), 0); assert.equal(G.char.gold, g0); assert.ok(said(G, /still being put away/));
    const r = G.equip(at); assert.ok(r.ok, r.reason);
    await G.syncServer({ flush: false }); assert.equal(G.char.equip[r.slot]?.name, gear.name, 'still on after a sync');
    for (let i = 0; i < 6 && G.netPending.items.length; i++) { await new Promise(f => setTimeout(f, 10000)); await G.flushClaim(); }
    assert.equal(sent.find(d => d.type === 'gear' || d.kind === 'gear')?.base, gear.base, 'its base goes with it: the server refuses gear without one');
    assert.ok(G.char.equip[r.slot]?.netId, 'the server has it, worn'); assert.ok(!said(G, /didn't have/));
  } finally { undo(); }
}));
