import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEGENDARIES, LEGENDARY_CHAINS } from '../js/story.js';
import { ensureDefs, legendaryIcon, itemIcon, abilityIcon } from '../js/ui-icons.js';
import { makeLegendary } from '../js/items.js';
import { encodeLook, decodeLook, encodeLegends } from '../js/online.js';

test('each story legendary has a unique icon in the Handbook, loot, gear and ability slots', () => {
  const mount = {};
  ensureDefs({ body: { appendChild() {} }, createElement() { return mount; } });
  const defs = mount.innerHTML;
  const ids = new Set();
  for (const [id,def] of Object.entries(LEGENDARIES)) {
    assert.ok(LEGENDARY_CHAINS.some(q => q.legendary === id));
    const svg = legendaryIcon(id);
    assert.ok(svg.includes('#art-' + id + '"'));
    assert.equal(defs.split('id="art-' + id + '"').length,2);
    assert.ok(!ids.has(svg));
    ids.add(svg);
    assert.equal(legendaryIcon(def.name),svg);
    assert.equal(itemIcon({ rarity:'legendary', id:'unique-instance', name:def.name }),svg);
    if (def.base) {
      const item = makeLegendary(() => .4, { id, ...def }, { cls:def.class });
      assert.equal(itemIcon(item),svg);
      assert.equal(abilityIcon({ legendary:id }),svg);
    }
  }
  assert.equal(legendaryIcon('__proto__'),'');
  assert.doesNotMatch(itemIcon({type:'gear',weaponType:'dagger',rarity:'common'}),/relic/);
});

test('the Sculta pack has two complete rigid meshes for every item', () => {
  const b = readFileSync(new URL('../assets/blockout/legends.glb',import.meta.url));
  assert.equal(b.toString('ascii',0,4),'glTF');
  assert.equal(b.readUInt32LE(8),b.length);
  const scene = JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  const nodes = new Map(scene.nodes.map(n=>[n.name,n]));
  for (const id of Object.keys(LEGENDARIES)) for (const part of ['body','motion']) {
    const n = nodes.get(id+'__'+part);
    assert.ok(n,id+' '+part);
    const [p] = scene.meshes[n.mesh].primitives;
    const pos = scene.accessors[p.attributes.POSITION];
    assert.ok(pos.count > 0 && pos.min.every(Number.isFinite) && pos.max.every(Number.isFinite));
    assert.equal(scene.accessors[p.attributes.NORMAL].count,pos.count);
    assert.equal(scene.accessors[p.attributes.COLOR_0].count,pos.count);
    assert.equal(scene.accessors[p.indices].count % 3,0);
  }
  // A missing instance transform in the packer can collapse every haft to a ring.
  for (const id of ['leg_corralbreaker','leg_best_before','leg_final_cut']) {
    const mesh = scene.meshes[nodes.get(id+'__body').mesh];
    const pos = scene.accessors[mesh.primitives[0].attributes.POSITION];
    assert.ok(pos.max[1]-pos.min[1] > 1.2, id);
  }
});

test('remote appearances round-trip, keeping the original outfit format for older clients', () => {
  for (const [id,d] of Object.entries(LEGENDARIES)) {
    if (!d.base) continue;
    const gear = { [d.slot]:{base:d.base,rarity:'legendary',legendary:id}, legendBag:true };
    const s = encodeLook(gear);
    assert.equal(s.length,15);
    assert.deepEqual(decodeLook(s,undefined,encodeLegends(gear)),gear);
    assert.equal(decodeLook(s)[d.slot]?.legendary,undefined);
  }
  const plain = { main_hand:{base:'dagger',rarity:'rare'} };
  assert.deepEqual(decodeLook(encodeLook(plain),undefined,'leg_final_cut,leg_five_finger_discount,toString'),plain);
  assert.equal(decodeLook('invalid',undefined,'leg_override_key'),null);
});
