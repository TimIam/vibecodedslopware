// Additional multiplayer coverage. Use three isolated browser identities, then
// re-select the original characters for the final 2v1 and inventory checks.
import assert from 'node:assert/strict';
import { KITS } from '../js/field-kits.js';

async function select(p, spec, join) {
  if (p.spec.name === spec.name) return;
  const { user, server } = p;
  p.qaOpponent = null;
  p.spec = spec;
  p.id = undefined;
  await p.page.reload({ waitUntil: 'domcontentloaded' });
  await join(p);
  assert.equal(p.user, user, 'Changed identity while selecting another character');
  assert.equal(p.server, server, 'Changed server while selecting another character');
}

export async function syncHP(attacker, target, hp) {
  await Promise.all([attacker, target].map(p => p.page.waitForFunction(({ id, hp, side }) => {
    const { G } = window.__ad, s = G.pvp?.state;
    const player = [s?.a, s?.b].find(o => o?.id === id);
    return G.mode === 'field' && G.zoneId === 'furrowfield' && player?.hp === hp &&
      document.querySelector('#pvp-live .' + side + ' header span')?.textContent === hp + ' / 100';
  }, { id: target.id, hp, side: p === target ? 'mine' : 'theirs' }, { timeout: 6500, polling: 80 })
    .catch(() => { throw Error(p.spec.cls + ' did not see ' + target.spec.cls + ' at ' + hp + ' HP'); })));
}

export async function use(p, action) {
  await p.page.bringToFront();
  const target = p.qaOpponent;
  const key = action === 'attack' ? 'basic' : action;
  const ability = KITS[p.spec.cls].find(m => m.id === key);
  assert.ok(ability, p.spec.cls + ' has no ' + key);
  const button = action === 'attack' ? '#pvp-nearby [data-attack="' + target.id + '"]' : '#pvp-live [data-pvp="' + key + '"]';
  const [response] = await Promise.all([
    p.page.waitForResponse(r => new URL(r.url()).pathname === '/rest/v1/rpc/field_combat' &&
      r.request().method() === 'POST' && r.request().postDataJSON().p_action === action, { timeout: 10000 }),
    p.page.locator(button).click({ timeout: 8500 }),
  ]);
  const result = await response.json();
  assert.ok(response.ok(), p.spec.cls + ' ' + action + ' rejected: ' + result.message);
  assert.deepEqual([result.a.id, result.b.id].sort(), [target.id, p.id].sort());
  assert.equal(result.last.action, key);
  assert.equal(result.last.by, p.id);
  return result.last;
}

export async function matchups(players, { join, see, walk, mark, tag, options }) {
  const base = players.map(p => p.spec);
  const used = new Set();
  const spec = (name, cls) => ({ race: 'hearthfolk', ruleset: 'pvp', name: name + tag, cls });

  async function round(lineup, move, defense, secondMove) {
    const group = lineup.map(([p]) => p);
    const [attacker, target, other] = group;
    await Promise.all(lineup.map(([p, s]) => select(p, s, join)));
    assert.equal(new Set(group.map(p => p.user)).size, group.length);
    await Promise.all(group.filter(p => p !== target).flatMap(p => [see(p, target), see(target, p)]));
    for (const p of group) {
      p.qaOpponent = p === target ? attacker : target;
      assert.ok(await p.page.evaluate(() => {
        const { G } = window.__ad;
        return G.zoneId === 'furrowfield' && Math.hypot(G.hero.x, G.hero.z) <= 11 &&
          !document.querySelector('#pvp-nearby [data-attack]');
      }), 'Unsafe spawn for ' + p.spec.cls);
    }
    for (const p of group) {
      await walk(p, 'a', 12);
      await p.page.locator('#pvp-warning[data-danger="true"]').waitFor({ state: 'visible', timeout: 6500 });
    }
    await target.page.waitForTimeout(1500);
    let hp = 100;
    const attack = async (p, action, reduction = 0) => {
      const ability = KITS[p.spec.cls].find(m => m.id === (action === 'attack' ? 'basic' : action));
      const expected = Math.round(ability.damage * (100 - reduction) / 100);
      const event = await use(p, action);
      assert.equal(event.damage, expected, p.spec.cls + ' ' + action);
      hp -= expected;
      await syncHP(p, target, hp);
    };
    await attack(attacker, 'attack');
    await attack(attacker, move);
    const ability = KITS[target.spec.cls].find(m => m.id === defense);
    const defended = await use(target, defense);
    if (ability.heal) {
      const amount = Math.min(100 - hp, ability.heal);
      assert.equal(defended.heal, amount);
      hp += amount;
      await syncHP(attacker, target, hp);
    }
    if (other) {
      assert.equal(ability.effect, 'shield');
      await attack(other, 'attack', ability.power);
      await syncHP(attacker, target, hp);
      await target.page.waitForTimeout(ability.seconds * 1000 + 100);
      await attack(other, secondMove);
      await syncHP(attacker, target, hp);
    }
    if (options.simulate && options.json) await target.page.screenshot({ path: options.json + '.' + target.spec.cls + '.png' });
    for (const p of group) used.add(p.spec.cls);
    mark('classes', group.map(p => p.spec.cls).join(' / ') + ' used ' +
      [move, defense, secondMove].filter(Boolean).join(', ') + '. Synchronized at ' + hp + ' HP');
    for (const p of [target, ...group.filter(q => q !== target)]) await walk(p, 'd', 12);
    await Promise.all(group.map(p => p.page.waitForFunction(() => {
      const { G } = window.__ad;
      return !G.pvp?.active && Math.hypot(G.hero.x, G.hero.z) <= 11 &&
        !document.querySelector('#pvp-warning[data-danger="true"]');
    }, null, { timeout: 5000 })));
    await target.page.waitForTimeout(1300);
  }

  const [a, b, c] = players;
  await round([[a, spec('Day', 'shift_lead')], [b, spec('Moon', 'mender')]], 'lead_by_example', 'quick_bite');
  await round([[a, spec('Rise', 'stocker')], [c, spec('Set', 'greeter')]], 'case_throw', 'have_a_nice_day');
  await round([[a, spec('Star', 'shoplifter')], [b, spec('Sun', 'wrangler')], [c, spec('Sky', 'auditor')]],
    'backstab', 'buddy_system', 'itemized_bill');
  await Promise.all(players.map((p, i) => select(p, base[i], join)));
  assert.deepEqual([...used, ...base.map(s => s.cls)].sort(), Object.keys(KITS).sort());
}

// Negative validation test on our stationary guest only. Select a blocker
// well inside the movement budget so speed checks cannot mask bad terrain.
export async function testTerrain(p, mark) {
  await p.page.waitForTimeout(1000);
  const result = await p.page.evaluate(async id => {
    const { G, net } = window.__ad;
    const api = net._net();
    const get = async () => (await api.loadCharacter(id)).character.pos;
    const before = await get();
    const block = G.zone.blockers.find(b => b.r >= .7 && Math.hypot(b.x - before[0], b.z - before[2]) < 7);
    if (!block) throw Error('No nearby terrain blocker');
    const reply = await api.fieldHeartbeat(id, G.zoneId, block.x, block.z, true);
    return { before, reply, after: await get() };
  }, p.id);
  const details = JSON.stringify(result);
  assert.equal(result.reply.ok, false, details);
  assert.equal(result.reply.reason, 'terrain', details);
  assert.deepEqual(result.after, result.before, details);
  assert.ok(Math.hypot(result.reply.x - result.before[0], result.reply.z - result.before[2]) < .001, details);
  mark('field', 'A terrain blocker within legal speed was rejected. Stored position unchanged');
}
