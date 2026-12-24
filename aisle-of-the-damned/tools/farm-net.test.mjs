// js/online.js's farm calls against js/net.js's offline world: what the game gets back, the stale offline copy, and an
// older server. The rules themselves are tested in tools/backend-farming.mjs.      node --test tools/farm-net.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as Net from '../js/online.js';
import * as NetMod from '../js/net.js';

after(() => Net.closeChannel());
test('the farm calls answer the farm, what was used and what was given', async () => {
  await Net.init();
  await Net.joinServer({ ruleset: 'pve', name: 'Clover', cls: 'bouncer', race: 'hearthfolk' });
  assert.ok(Net.hasServerCharacter()); const n = Net._net(), Wd = n._world(), me = Net.selfId(), D0 = Date.now;
  const s = await Net.farmState(); assert.ok(s.ok); assert.deepEqual([s.farm.yard.beds, s.farm.plots, s.farm.animals, s.got], [4, [], [], []]);
  assert.deepEqual([(await Net.farmPlant('bed', 0, 'crop_lumpy_potato')).reason], ['learn farming first']);
  // the client is the truth offline: its skill and the potato in its bag
  Net.trustClient({ skills: { farming: 12 }, netIds: [], has: ['crop_lumpy_potato', 'not_a_thing'] });
  const p = await Net.farmPlant('bed', 0, 'crop_lumpy_potato'); assert.ok(p.ok, p.reason); assert.equal(p.took.left, 0); assert.equal(p.farm.plots[0].crop, 'crop_lumpy_potato');
  assert.equal((await Net.farmPlant('bed', 1, 'crop_lumpy_potato')).reason, 'you need a Lumpy Potato in your bag');
  try {
    Date.now = () => D0() + 21 * 60e3; await n.heartbeat(me, [0, 0, 0]);
    const h = await Net.farmHarvest('bed', 0); assert.ok(h.ok, h.reason);
    const [g] = h.got; assert.deepEqual([g.def, g.item.type, g.item.id, g.item.netId, g.slot, h.farm.plots.length], ['crop_lumpy_potato', 'mat', 'crop_lumpy_potato', h.data.got[0].item.id, h.data.got[0].item.slot, 0]);
    assert.ok(g.item.qty >= 3); assert.equal(g.item.lootedBy, 'Clover'); assert.equal(typeof h.skillUp, 'boolean'); assert.ok(h.skill >= 12);
  } finally { Date.now = D0; }
  Net.trustClient({ has: ['livestock_lead'] });
  const c = await Net.farmCatch('sheep'); assert.equal(c.farm.animals[0].state, 'led');
  assert.equal((await Net.farmHouse(c.farm.animals[0].id, 'Shaun')).farm.animals[0].name, 'Shaun'); assert.ok(Wd.farms[me]);
  assert.equal((await Net.farmRename(c.farm.animals[0].id, 'Bo')).farm.animals[0].name, 'Bo'); assert.equal((await Net.farmRelease(c.farm.animals[0].id)).farm.animals.length, 0);
  // a server without the migration (PostgREST's answer to an unknown function)
  const real = n.farmState; n.farmState = () => Promise.reject(new NetMod.NetError(404, 'Could not find the function aotd.farm_state(p_character) in the schema cache', 'PGRST202'));
  try { const o = await Net.farmState(); assert.deepEqual([o.ok, o.reason], [false, 'this server has no farms yet: try again in a moment']); } finally { n.farmState = real; }
  assert.equal(Net.itemFromNet({ id: 5, kind: 'material', def: 'from_the_future', qty: 1 }), null);
});
