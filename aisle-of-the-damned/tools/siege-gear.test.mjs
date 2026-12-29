import test from 'node:test';
import assert from 'node:assert/strict';
import { SIEGE_GEAR, siegeArt, lookId } from '../js/siege/art/gear/index.js';
import { NAMED, siegeDrops } from '../js/siege/loot.js';
import { rng } from '../js/rng.js';
import { BASE, makeItem } from '../js/items.js';
import { legendaryIds } from '../js/fight.js';
import { ensureDefs, itemIcon } from '../js/ui-icons.js';
import { encodeLook, encodeTiers, encodeLegends, decodeLook } from '../js/online.js';
import { toDrop, fromServer } from '../js/net.js';
import * as Corpse from '../js/corpse.js';

const bossOf = p => Object.keys(NAMED).find(id => NAMED[id].some(([base, name]) => base === p.base && name === p.name));
const all = Object.values(SIEGE_GEAR), slotOf = p => p.slot === 'ring' ? 'ring_2' : p.slot;

test('every look belongs to a piece that a boss really drops, and the drop is recognised without the powers of a story legendary', () => {
  for (const p of all) {
    const boss = bossOf(p); assert.ok(boss, p.id + ' is in NAMED');
    const e = { def: { id: boss, siege: true, rank: 'boss', lord: true } }; let got = 0;
    for (let seed = 1; seed < 400 && got < 3; seed++) for (const it of siegeDrops(e, { rng: rng(seed), cls: p.cls })) if (it.name === p.name) {
      got++; assert.equal(siegeArt(it), p.id); assert.equal(it.legendary, undefined); assert.deepEqual(legendaryIds({ main_hand: it }), []);
      const back = fromServer({ kind: 'gear', id: 7, qty: 1, ...toDrop(it) }); assert.equal(lookId(back), p.id, 'and off the server');
    }
    assert.ok(got, p.name + ' drops');
  }
});

test('only the real thing: not another base, a lower rarity or a made-up name', () => {
  const p = all[0], it = { name: p.name, base: p.base, rarity: 'epic' };
  assert.equal(siegeArt(it), p.id);
  for (const no of [{ ...it, base: p.base === 'neck' ? 'ring' : 'neck' }, { ...it, rarity: 'rare' }, { ...it, name: 'constructor' }, {}, null]) assert.equal(siegeArt(no), null);
  assert.equal(lookId({ ...it, legendary: 'leg_final_cut' }), 'leg_final_cut');
});

test('each has its own icon, epic or legendary', () => {
  const mount = {}; ensureDefs({ body: { appendChild() {} }, createElement: () => mount });
  for (const p of all) for (const rarity of ['epic', 'legendary']) {
    const it = makeItem(() => 0.4, { base: p.base, level: 25, rarity, profile: p.cls, name: p.name });
    assert.ok(itemIcon(it).includes(`#art-${p.id}"`)); assert.equal(mount.innerHTML.split(`id="art-${p.id}"`).length, 2);
  }
});

test('other players and bodies show them; a client that does not know them still reads the outfit', () => {
  for (const p of all) for (const rarity of ['epic', 'legendary']) {
    assert.equal(BASE[p.base].slot.replace(/_\d$/, ''), p.slot, p.id); assert.ok(!!p.wear === !BASE[p.base].weaponType, 'armour and jewellery are worn, weapons are held');
    const slot = slotOf(p), gear = { [slot]: { name: p.name, base: p.base, rarity, level: 25 } }, wire = encodeLook(gear), v = encodeLegends(gear);
    assert.equal(decodeLook(wire, encodeTiers(gear), v)[slot].art, p.id); assert.equal(decodeLook(wire)[slot]?.art, undefined);
    assert.equal(encodeLegends(decodeLook(wire, undefined, v)), v, 'passed on as it came');
    assert.equal(Corpse.lookOf({ cls: p.cls, equip: gear }).gear[slot].art, p.id);
    assert.equal(Corpse.lookFromNet({ class: p.cls, gear }).gear[slot].art, p.id);
  }
  const two = { main_hand: { base: 'dagger', rarity: 'epic' }, off_hand: { base: 'dagger', rarity: 'epic', name: 'Something From the Gap' } }, d = decodeLook(encodeLook(two), undefined, encodeLegends(two));
  assert.equal(d.off_hand.art, 'sg_gap_dagger'); assert.equal(d.main_hand.art, undefined);
  assert.deepEqual(decodeLook(encodeLook(two), undefined, 'sg_noon_wand:0,sg_gap_dagger,sg_gap_dagger:9,toString:0'), decodeLook(encodeLook(two)));
});

test('a full set of looks fits in one message', () => {
  const gear = {}, v = () => encodeLegends(gear);
  for (const p of all) { const slot = slotOf(p), it = { name: p.name, base: p.base, rarity: 'epic', level: 25 }; gear[slot] = it; }
  assert.ok(v().length <= 400); const d = decodeLook(encodeLook(gear), undefined, v()); for (const slot in gear) assert.ok(d[slot].art, slot);
});

test('every piece a boss can drop by name has a look, a line and an icon of its own', () => {
  const names = [...new Set(Object.values(NAMED).flat().map(([, name]) => name))], have = new Map(all.map(p => [p.name, p]));
  assert.equal(names.length, 79); assert.deepEqual(names.filter(n => !have.has(n)), []); assert.equal(all.length, 79);
  for (const p of all) assert.ok(p.note && p.note.length < 90 && p.sky, p.id);
  assert.equal(new Set(all.map(p => p.note)).size, 79);
});
