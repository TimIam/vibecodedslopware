import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import { ZONES } from '../js/world.js';
import { buildZone, fieldFree, PLAZA_R } from '../js/zone.js';
import { makeHeight, WATER_Y } from '../js/scenery-ground.js';
import { THEMES } from '../js/scenery-themes.js';
import { directions } from '../js/map-coast.js';

async function start() {
  const g = createGame({ seed: 2 });
  await g.start({ name: 'Barn', race: 'hearthfolk', cls: 'butcher', ruleset: 'pve' });
  g.popup = null;
  return g;
}

test('every zone edge meets the sea or a raised or broken bank, with dry usable exits', () => {
  assert.deepEqual(buildZone('furrowfield').coasts, [true, true, true, false]);
  assert.ok(buildZone('dewdrop_isle').coasts.every(Boolean));
  for (const { id } of ZONES) {
    const zone = buildZone(id);
    const { half, coasts, roads, water, bays } = zone;
    const spec = { half, coasts, border: THEMES[zone.theme].border, seed: 8 };
    const height = makeHeight(spec);
    for (const [side,[dx,dz]] of directions.entries()) {
      const at = d => height(dx*d,dz*d);
      assert.equal(at(half-4), 0, id);
      assert.ok(!fieldFree(zone,dx*half,dz*half), id);
      if (coasts[side]) {
        assert.ok(at(half-.4) <= WATER_Y, id + ' has water at the walking limit');
        assert.ok(at(half+6) < -1, id);
      } else {
        assert.ok(Math.abs(at(half+3)) > .8, id + ' has a visible bank');
      }
    }
    const terrain = makeHeight({ ...spec, roads, bays, water });
    for (const e of zone.exits) {
      assert.ok(fieldFree(zone,e.x,e.z), id + ' ' + e.id);
      assert.ok(terrain(e.x,e.z) > WATER_Y, id + ' ' + e.id);
    }
    for (const c of zone.camps) if (c.herd) for (const m of c.members) assert.ok(fieldFree(zone,m.x,m.z) && terrain(m.x,m.z) > WATER_Y);
  }
});

test('the road prompt and interaction still work at the far side of the gate', async () => {
  const g = await start();
  const exit = g.zone.exits.find(e => e.to === 'millbrook_downs');
  g.hero.x = g.zone.half - .5;
  g.hero.z = exit.z;
  assert.equal(g.nearest()?.to, exit.to);
  g.interact(g.nearest().id);
  assert.equal(g.zoneId, exit.to);
  g.enter('town', { at: [0,239.5] });
  assert.equal(g.nearest()?.kind, 'gate');
  g.interact(g.nearest().id);
  assert.equal(g.zoneId, 'middling_wood');
});
