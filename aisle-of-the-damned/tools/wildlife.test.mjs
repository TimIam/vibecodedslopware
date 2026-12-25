// The fields are full (Tim, 2026-12-23: "it feels a little empty"), and cows and sheep can be killed.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/world.js';
import * as I from '../js/items.js';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';
import { buildZone, fieldFree, EYES } from '../js/zone.js';
import { createGame } from '../js/game.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// what the default view from above shows round the hero: 11.5 m to either side, 10 m up and down the screen
const onScreen = (m, x, z) => Math.abs(m.x - x - m.z + z) / 1.414 < 11.5 && Math.abs(m.x - x + m.z - z) / 1.414 < 10;
const roadGap = (f, m) => { let best = 1e9; for (const r of f.roads) for (let i = 1; i < r.pts.length; i++) { const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((m.x - ax) * dx + (m.z - az) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(m.x - ax - dx * t, m.z - az - dz * t) - r.w / 2); } return best; };

test('every zone: monsters on most screens, by the roads too, and only the zone\'s own', () => {
  for (const z of W.ZONES) {
    const f = buildZone(z.id), H = f.half, inner = (f.cityR || 20) + 80, mobs = f.camps.filter(c => !c.herd && !c.water).flatMap(c => c.members), cells = new Map();
    for (const m of mobs) { const k = `${Math.floor(m.x / 20)},${Math.floor(m.z / 20)}`; (cells.get(k) || cells.set(k, []).get(k)).push(m); }
    const near = (x, zz) => { const i = Math.floor(x / 20), j = Math.floor(zz / 20); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const m of cells.get(`${a},${b}`) || []) if (onScreen(m, x, zz)) return true; return false; };
    let n = 0, empty = 0;
    for (let x = -H + 50; x < H - 50; x += 23) for (let zz = -H + 50; zz < H - 50; zz += 23) { if (Math.hypot(x, zz) < inner || f.exits.some(e => Math.hypot(e.x - x, e.z - zz) < 60)) continue; n++; if (!near(x, zz)) empty++; }
    assert.ok(empty / n < 0.36, `${z.id}: ${(100 * empty / n).toFixed(0)}% of the wild is empty`);
    let rn = 0, re = 0; for (const r of f.roads) for (const [x, zz] of r.pts) { if (Math.hypot(x, zz) < inner || Math.max(Math.abs(x), Math.abs(zz)) > H - 60) continue; rn++; if (!near(x, zz)) re++; }
    assert.ok(re / rn < 0.62, `${z.id}: ${(100 * re / rn).toFixed(0)}% of the road is empty`);
    const own = new Set(W.MONSTERS.filter(m => m.zone === z.id || (m.alsoIn || []).includes(z.id)).map(m => m.id));
    for (const c of f.camps) if (c.fill && !c.herd && !c.water) for (const m of c.members) {
      const d = W.MONSTER[m.def]; assert.ok(own.has(m.def), `${m.def} is not of ${z.id}`); assert.ok(m.level >= d.levels[0] && m.level <= d.levels[1]);
      assert.ok(c.eye === EYES.road || c.eye === EYES.wild); assert.ok(roadGap(f, m) > c.eye, `${z.id}: ${m.def} pulls whoever walks the road (${roadGap(f, m).toFixed(1)} m)`);
      assert.ok(fieldFree(f, m.x, m.z, 0.5) && f.npcs.every(p => far(p, m) > c.eye), `${z.id}: ${m.def} stands in something, or on somebody`);
    }
    assert.equal(new Set(f.camps.map(c => c.id)).size, f.camps.length, 'camp ids are their own');
  }
});

test('herds: on the farms and downs only, on open ground, never in MONSTERS', () => {
  for (const z of W.ZONES) {
    const herds = buildZone(z.id).camps.filter(c => c.herd);
    assert.equal(herds.length > 0, !!W.HERDS[z.id], z.id);
    if (!herds.length) continue;
    const kinds = new Set(herds.map(c => c.members[0].def)); assert.deepEqual([...kinds].sort(), ['cow', 'sheep']); assert.ok(herds.length > 30, `${z.id}: ${herds.length} herds`);
    for (const c of herds) { assert.ok(c.members.length >= 2); for (const m of c.members) assert.ok(fieldFree(buildZone(z.id), m.x, m.z, 0.6)); }
  }
  for (const id of ['cow', 'sheep']) { assert.ok(!W.MONSTER[id]); assert.equal(W.creature(id).id, id); for (let t = 1; t <= 2; t++) assert.equal(I.MATERIALS[I.matOf(W.LIVESTOCK[id].drops[0], t)].source, 'drop', 'the server grants it to anybody'); }
});
test('no two monsters of a camp stand in one spot, and none of the new ones in a pond', () => {
  let twins = 0;
  for (const z of W.ZONES) { const f = buildZone(z.id); for (const c of f.camps) { c.members.forEach((m, i) => { if (c.members.some((o, j) => j < i && far(o, m) < 0.3)) twins++; }); if (c.fill) for (const m of c.members) assert.ok(f.ponds.every(p => far(p, m) > p.r * 1.25), z.id); } }
  assert.ok(twins < 60, twins + ' pairs');
});

const world = () => { const w = F.newWorld(5), h = F.makeHero(w, 'butcher', { x: 0, z: 0 }), mv = (e, dx, dz) => { e.x += dx; e.z += dz; }; return { w, h, run(list, s) { for (let i = 0; i < s * 20; i++) { for (const m of list) F.stepMonster(w, m, 0.05, mv); w.fx.length = 0; F.stepWorld(w, 0.05); } } }; };
test('left alone they graze near home and mind nobody; monsters and guards leave them alone', () => {
  const { w, h, run } = world(), cow = F.makeMonster(w, W.LIVESTOCK.cow, { x: 1.5, z: 0, level: 3, camp: 1 }), sheep = F.makeMonster(w, W.LIVESTOCK.sheep, { x: -2, z: 1, level: 3, camp: 2 });
  let grazed = 0, walked = 0; for (let i = 0; i < 90; i++) { const x = cow.x, z = cow.z; run([cow, sheep], 1); if (cow.graze) grazed++; if (Math.hypot(cow.x - x, cow.z - z) > 0.2) walked++; assert.equal(cow.autoTarget, null); assert.equal(sheep.autoTarget, null); assert.ok(Math.hypot(cow.x - 1.5, cow.z) < 6 && Math.hypot(sheep.x + 2, sheep.z - 1) < 6); }
  assert.equal(h.hp, h.maxHp); assert.ok(grazed > 20 && walked > 8, `grazed ${grazed}, walked ${walked}`);
});
test('a cow that is hit fights back and its herd scatters; a sheep bolts first, then butts', () => {
  const { w, h, run } = world(), cow = F.makeMonster(w, W.LIVESTOCK.cow, { x: 2, z: 0, level: 3, camp: 1 }), mate = F.makeMonster(w, W.LIVESTOCK.cow, { x: 5, z: 0, level: 3, camp: 1 }), sheep = F.makeMonster(w, W.LIVESTOCK.sheep, { x: 0, z: 40, level: 3, camp: 2 });
  C.dealDamage(w, h, cow, 1, { school: 'physical', direct: true }); run([cow, mate], 1.2);
  assert.equal(cow.autoTarget, h.id); assert.equal(mate.autoTarget, null); assert.ok(mate.x > 7, 'the other one ran: ' + mate.x);
  run([cow, mate], 6); assert.ok(h.hp < h.maxHp, 'it butted');
  h.z = 38; C.dealDamage(w, h, sheep, 1, { school: 'physical', direct: true }); run([sheep], 2); assert.ok(far(sheep, h) > 8, 'it bolted: ' + far(sheep, h)); run([sheep], 7); assert.ok(far(sheep, h) < 4, 'and came back for it: ' + far(sheep, h));
});
test('a rooted cow stays put; leaping back minds the monster and not the cow; a sheep does not butt on the run', () => {
  let moved = 0;
  for (let i = 0; i < 12; i++) { const { w, h, run } = world(), cow = F.makeMonster(w, W.LIVESTOCK.cow, { x: 3, z: 0, level: 3, camp: 1 }); cow.strollAt = 0; cow.face = i; C.applyCC(w, h, cow, { kind: 'root', duration: 8 }); assert.ok(C.hasCC(w, cow, 'root')); run([cow], 1.5); if (Math.hypot(cow.x - 3, cow.z) > 0.01) moved++; }
  assert.equal(moved, 0);
  { const { w, run } = world(), s = F.makeHero(w, 'stocker', { x: 0, z: 0, level: 30 }), rat = F.makeMonster(w, W.MONSTERS[0], { x: 5, z: 0, level: 3, camp: 3 }), cow = F.makeMonster(w, W.LIVESTOCK.cow, { x: -3, z: 0, level: 3, camp: 1 });
    s.resource = s.maxResource; const r = C.useAbility(w, s, 'back_stock', rat.id); assert.ok(r.ok, r.reason); run([cow], 1.5); assert.ok(s.x < -6, 'away from the monster, over the cow: ' + s.x); }
  const { w, h, run } = world(), sheep = F.makeMonster(w, W.LIVESTOCK.sheep, { x: 1.8, z: 0, level: 3, camp: 2 });
  C.dealDamage(w, h, sheep, 1, { school: 'physical', direct: true }); run([sheep], 1.5); assert.equal(h.hp, h.maxHp);
});
test('in the game: a herd wakes, a kill pays XP at level 1, no coins, a hide to skin, and it comes back', async () => {
  const G = createGame({ seed: 11 }); await G.start({ name: 'Herder', race: 'hearthfolk', cls: 'butcher', ruleset: 'pve' }); G.popup = null;
  const c = buildZone('furrowfield').camps.find(c => c.herd && c.members[0].def === 'cow'), h = G.hero; h.x = c.x + 3; h.z = c.z; G.stream.update([[h.x, h.z]]);
  const cow = G.world.ents.find(e => e.spawn?.camp === c); assert.ok(cow, 'the herd is out'); assert.equal(cow.model, 'mon_cow');
  assert.notEqual(G.world.ents.find(e => e.def?.livestock && e.autoTarget != null)?.id, cow.id);
  const gold = G.char.gold, xp0 = G.char.xp; cow.hp = 1; C.dealDamage(G.world, h, cow, 9, { school: 'physical', direct: true }); G.step(0.05);
  const xp = G.char.xp - xp0, full = W.xpForKill(cow.level, 1); assert.equal(cow.level, 1); assert.ok(!cow.alive); assert.equal(xp, full); assert.equal(G.char.gold, gold);
  assert.ok(G.corpses.some(o => o.skin === 'scrappy_hide' && far(o, cow) < 1)); assert.ok(G.ground.every(g => g.item.type === 'mat'));
  h.x += 60; const again = () => G.world.ents.some(e => e.alive && e.spawn?.m === cow.spawn.m); assert.ok(!again()); for (let i = 0; i < 50 * 20 && !again(); i++) G.step(0.05); assert.ok(again(), 'back after a while');
});
test('cows and sheep are level 1, and pay a level 1 character only (Tim)', async () => {
  for (const id of Object.keys(W.HERDS)) for (const c of buildZone(id).camps) if (c.herd) for (const m of c.members) assert.equal(m.level, 1, id);
  const G = createGame({ seed: 12 }); await G.start({ name: 'Drover', race: 'hearthfolk', cls: 'butcher', ruleset: 'pve' }); G.popup = null;
  const kill = kind => { const c = buildZone('furrowfield').camps.find(c => c.herd && c.members[0].def === kind && G.world.ents.every(e => e.spawn?.camp !== c || e.alive)), h = G.hero; h.x = c.x + 3; h.z = c.z; G.stream.update([[h.x, h.z]]); const e = G.world.ents.find(e => e.alive && e.spawn?.camp === c); e.hp = 1; C.dealDamage(G.world, h, e, 9, { school: 'physical', direct: true }); G.step(0.05); assert.ok(!e.alive); };
  G.char.xp = W.xpToLevel(1) - 1; kill('cow'); assert.equal(G.char.level, 2, 'the last one it learns from');
  const xp = G.char.xp, owed = G.netPending.xp; assert.ok(owed > 0); kill('cow'); kill('sheep'); assert.equal(G.char.xp, xp); assert.equal(G.netPending.xp, owed);
});
