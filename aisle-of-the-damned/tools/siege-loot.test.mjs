// The siege endgame's monsters, loot, merchant and recipes (docs/SIEGE.md). Run: node --test tools/siege-loot.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as W from '../js/world.js';
import * as F from '../js/fight.js';
import * as I from '../js/items.js';
import * as L from '../js/siege/loot.js';
import { SIEGE_MONSTERS } from '../js/siege/monsters.js';
import { SIEGE_ZONE_IDS, DEPTHS, KEEPS, WINGS, CURRENCY, RULES } from '../js/siege/data.js';
import { newBag, addItem } from '../js/bag.js';
import { rng } from '../js/rng.js';

const RANKS = ['poor', 'common', 'uncommon', 'rare', 'epic', 'legendary'];
const COST = { str: 1, agi: 1, int: 1, wis: 1, cha: 1, sta: 0.8, armor: 0.1, attack_power: 0.5, spell_power: 0.6, healing_power: 0.5, crit: 1.6, haste: 1.6, resist_cc: 1.6 };
const SLOT = { head: 0.9, shoulders: 0.75, chest: 1, hands: 0.7, waist: 0.7, legs: 1, feet: 0.7, neck: 0.6, ring: 0.6, trinket: 0.7 };
// the database's aotd.gear_violation, as far as a drop or a crafted piece can break it
function illegal(it) {
  const v = I.statViolation(it); if (v) return v;
  if (!/^[A-Za-z0-9 '.,:!&()-]{1,80}$/.test(it.name)) return 'name ' + it.name;
  if (it.level > 25 || it.level < 1) return 'level';
  const b = I.BASE[it.base], R = I.RARITY[it.rarity], q = it.quality ? I.QUALITY[it.quality] : { mult: 1, extra: 0 }, scale = I.CLASS_GEAR[it.profile].scale || {}, keys = Object.keys(it.stats);
  if (!I.equippersOf(b).includes(it.profile)) return 'profile';
  if (keys.length > R.lines + (q.extra ? 1 : 0) + (q.extra2 ? 1 : 0)) return 'lines';
  const budget = (3 + it.level * 1.6) * (b.kind === 'weapon' ? I.WEAPON_TYPES[b.weaponType].weight : SLOT[b.jewel || b.slot]) * R.budget * q.mult;
  let total = 0, slack = 0;
  for (const k of keys) { const c = COST[k] / (scale[k] || 1); if (!Number.isInteger(it.stats[k]) || it.stats[k] < 1) return 'whole numbers'; total += it.stats[k] * c; slack += c; }
  return total > budget + slack + 1e-9 ? `budget ${total} of ${budget}` : null;
}
const drops = (def, n, opts = {}, seed = 7) => { const r = rng(seed), out = []; for (let i = 0; i < n; i++) out.push(L.siegeDrops({ def, champion: def.rank === 'champion' }, { rng: r, cls: I.CLASS_IDS[i % 10], ...opts })); return out; };
const gearOf = lists => lists.flat().filter(x => x.type === 'gear');
const share = (items, at) => items.filter(x => RANKS.indexOf(x.rarity) >= RANKS.indexOf(at)).length / Math.max(1, items.length);

test('the thirty zones and their monsters are what they were', () => {
  assert.equal(W.ZONES.length, 30); assert.equal(W.MONSTERS.length, 247);
  assert.ok(!W.MONSTERS.some(m => m.siege) && !W.ZONES.some(z => z.siege));
  for (const id of [...SIEGE_ZONE_IDS, DEPTHS.id]) assert.ok(W.ZONE[id]?.gather && Array.isArray(W.ZONE[id].worldBosses), id);
  assert.deepEqual(F.monsterStats(W.MONSTER.weevil_rat, 1), { hp: 82, hit: 10.56 });      // (monsters everywhere hit 10% harder since 2026-12-27)
});

test('every siege monster is whole: its own id, a model that is there, abilities the game knows', () => {
  const ids = new Set(W.MONSTERS.map(m => m.id));
  for (const m of SIEGE_MONSTERS) {
    assert.ok(!ids.has(m.id), 'twice: ' + m.id); ids.add(m.id);
    assert.equal(W.creature(m.id), m); assert.equal(W.monsterById(m.id), m);
    assert.ok(W.FAMILIES[m.family] && W.ZONE[m.zone] && m.text && m.name.length < 60, m.id);
    assert.ok(F.BLOCKOUT_MODELS.has(m.model) && existsSync(new URL(`../assets/blockout/${m.model}.glb`, import.meta.url)), `${m.id}: ${m.model}`);
    for (const a of m.abilities) assert.ok(W.ABILITIES[a] && a !== 'summon' && !(a === 'roar' && m.rank === 'boss'), `${m.id}: ${a}`);
    for (const k of W.CC_KINDS) assert.ok(['normal', 'resist', 'immune'].includes(m.cc[k]), m.id);
    assert.ok(m.water && m.levels[0] >= 25 && m.levels[1] <= 30, m.id);
    const w = F.newWorld(1), e = F.makeMonster(w, m, { level: m.levels[0], champion: m.rank === 'champion' });
    if (m.hp) assert.equal(e.maxHp, m.hp); else assert.ok(e.maxHp > 1000, m.id);
  }
  assert.equal(new Set(SIEGE_MONSTERS.map(m => m.name)).size, SIEGE_MONSTERS.length, 'names');
});

test('each zone and wing has who it needs', () => {
  for (const z of SIEGE_ZONE_IDS) {
    const all = SIEGE_MONSTERS.filter(m => m.zone === z), plain = all.filter(m => m.rank === 'normal' && !m.guard && !m.raider);
    assert.equal(plain.length, 8, z); assert.ok(plain.filter(m => ['beast', 'bird', 'spider', 'insect'].includes(m.family)).length >= 3, z + ' animals');
    assert.deepEqual([all.filter(m => m.rank === 'champion').length, all.filter(m => m.roams).length, all.filter(m => m.guard).length, all.filter(m => m.raider).length], [3, 2, 3, 3], z);
    const lord = W.MONSTER[KEEPS[z].lord]; assert.ok(lord.lord && lord.zone === z && lord.hp === RULES.lordHp);
  }
  for (const w of Object.keys(WINGS)) {
    const all = SIEGE_MONSTERS.filter(m => m.wing === w), bosses = all.filter(m => m.rank === 'boss');
    assert.ok(all.filter(m => m.rank === 'normal').length >= 4 && all.some(m => m.rank === 'champion'), w);
    assert.deepEqual(bosses.map(m => m.order), bosses.map((_, i) => i + 1), w);
    for (let i = 1; i < bosses.length; i++) assert.ok(bosses[i].hp > bosses[i - 1].hp && bosses[i].dmgMult >= bosses[i - 1].dmgMult, w);
  }
  assert.equal(SIEGE_MONSTERS.filter(m => m.endBoss).length, 1);
});

test('drops are legal for the server, and an ordinary monster is not ours', () => {
  assert.equal(L.siegeDrops({ def: W.MONSTER.weevil_rat }, { rng: rng(1) }), null);
  for (const def of SIEGE_MONSTERS) for (const ruleset of ['pve', 'pvp']) for (const list of drops(def, def.rank === 'boss' ? 60 : 120, { ruleset })) for (const it of list) {
    if (it.type === 'gear') assert.equal(illegal(it), null, `${def.id}: ${it.name}`); else assert.ok(I.MATERIALS[it.id] && Number.isInteger(it.qty) && it.qty > 0, def.id);
  }
});

test('further down is better: epics, then legendaries', () => {
  const by = (tier, rank) => gearOf(SIEGE_MONSTERS.filter(m => m.wing && WINGS[m.wing].tier === tier && m.rank === rank && !m.endBoss).flatMap(m => drops(m, 1500)));
  for (const rank of ['normal', 'champion', 'boss']) for (const [a, b] of [[1, 2], [2, 3], [3, 5]]) assert.ok(share(by(b, rank), 'epic') > share(by(a, rank), 'epic'), `${rank} ${a} < ${b}`);
  for (const [a, b] of [[1, 2], [2, 3], [3, 5]]) assert.ok(share(by(b, 'boss'), 'legendary') > share(by(a, 'boss'), 'legendary'), `bosses ${a} < ${b}`);
  const end = drops(SIEGE_MONSTERS.find(m => m.endBoss), 300);
  assert.ok(end.every(l => gearOf([l]).filter(x => x.rarity === 'legendary').length >= 3 && gearOf([l]).length >= 6), 'the last one pays');
  assert.ok(end.every(l => l.some(x => x.id === 'understock_ink')));
});

test('lanyards: from everything in the Understock, from nothing above it, and more with keeps', () => {
  const sum = lists => lists.flat().filter(x => x.id === CURRENCY.id).reduce((n, x) => n + x.qty, 0);
  for (const m of SIEGE_MONSTERS) {
    const lists = drops(m, 40);
    if (!m.wing) { assert.equal(sum(lists), 0, m.id); continue; }
    const [lo, hi] = m.rank === 'boss' ? [15, 60] : m.rank === 'champion' ? [5, 5] : [1, 3];
    for (const l of lists) { const n = sum([l]); assert.ok(n >= lo && n <= hi, `${m.id}: ${n}`); }
  }
  const boss = W.MONSTER.ud_boss_load;
  assert.equal(sum(drops(boss, 200, { bonus: { lanyards: 0.4 } })), 200 * 21); assert.equal(sum(drops(boss, 200, { bonus: 0.4 })), 200 * 21);
});

test("the merchant's goods are legal and fixed, and lanyards buy them", () => {
  assert.equal(new Set(L.MERCHANT_STOCK.map(o => o.id)).size, L.MERCHANT_STOCK.length);
  for (const { id, item, cost } of L.MERCHANT_STOCK) { assert.ok(cost > 0 && cost <= 200 && item.qty !== 0, id); if (item.type === 'gear') assert.equal(illegal(item), null, id); }
  for (const cls of I.CLASS_IDS) assert.ok(L.MERCHANT_STOCK.some(o => o.item.kind === 'weapon' && I.canEquip(cls, o.item)), cls);
  const G = { char: { bag: newBag() } };
  assert.equal(L.buyWithLanyards(G, 'plate_chest').ok, false);
  addItem(G.char.bag, { ...I.makeMat(CURRENCY.id, 55), uid: 'x' });
  const r = L.buyWithLanyards(G, 'plate_chest');
  assert.ok(r.ok && G.char.bag.slots.some(s => s?.uid === r.item.uid));
  assert.equal(G.char.bag.slots.reduce((n, s) => n + (s?.id === CURRENCY.id ? s.qty : 0), 0), 5);
  assert.equal(L.buyWithLanyards(G, 'nothing').ok, false);
});

test('the Understock recipes: the best there is, legal, and made of what drops there', () => {
  const siege = I.RECIPES.filter(x => x.siege), r = rng(5), found = new Set(Object.values(L.WING_MATS).flat().concat('understock_ink'));
  assert.deepEqual([...new Set(siege.map(x => x.profession))].sort(), I.PRIMARY.filter(p => p !== 'alchemist').sort());
  assert.ok(I.RECIPES.slice(I.RECIPES.indexOf(siege[0])).every(x => x.siege), 'nothing old moved');
  for (const rec of siege) {
    assert.ok(rec.mats.every(m => I.MATERIALS[m.id].source === 'salvage' || found.has(m.id)), rec.id);
    for (const cls of I.equippersOf(I.BASE[rec.output.base])) for (let i = 0; i < 30; i++) {
      const cr = I.setPrimary(I.newCrafter('Test'), rec.profession); cr.primarySkill = rec.reqSkill;
      const made = I.craft(rec, cr, r, { forClass: cls });
      assert.ok(made.ok && made.quality >= rec.floor && made.item.rarity === 'masterwork', rec.id); assert.equal(illegal(made.item), null, rec.id);
    }
  }
  const odds = I.qualityOdds(450, 400, 100); assert.ok(Math.abs(Object.values(odds).reduce((a, b) => a + b) - 1) < 1e-9 && odds[99] === 0);
  for (const m of Object.values(I.MATERIALS)) assert.equal(!!m.siege, m.source === 'understock', m.id);
});

test('nodes give the wing its own material', () => {
  for (const n of L.SIEGE_NODES) {
    assert.ok(WINGS[n.wing] && I.GATHERING.includes(n.prof));
    const got = I.gather(n.prof, { tier: n.tier, skill: 240, rng: rng(3), mat: n.mat }); assert.ok(got.ok && got.mats[0].id === n.mat);
    assert.ok(!I.gather(n.prof, { tier: n.tier, skill: 239, rng: rng(3), mat: n.mat }).ok);
  }
});
