// A charge, a slip, the pet's rush and a pull stop at what a walk stops at, and nobody is called in inside a wall (js/reach.js).
//   node --test tools/reach.test.mjs      (tools/height-sweep.mjs --part moves,calls does the same at every cliff, house and river there is)
import test from 'node:test'; import assert from 'node:assert/strict';
import { createGame } from '../js/game.js'; import { buildZone } from '../js/zone.js'; import * as F from '../js/fight.js'; import * as W from '../js/world.js'; import { CLASSES } from '../js/classes.js'; import { outdoorSurface } from '../js/nav.js';
const C = F.C, G = createGame({ seed: 5 }); await G.start({ name: 'Alice', race: 'hearthfolk', cls: 'butcher', ruleset: 'pve' }); G.popup = null;
const enter = id => { G.enter('field', { zone: id, at: [0, 30] }); G.stream = null; alone(); }, alone = () => { F.prune(G.world, e => e === G.hero); Object.assign(G.hero, { hp: 1e6, maxHp: 1e6, alive: true, casting: null, cc: {} }); };
const put = (e, x, z) => { e.x = x; e.z = z; e.wet = 0; e.swimming = false; e.deck = e.under = null; G.world.swim?.touch(e, e.def?.water); };
const charger = W.MONSTERS.find(m => m.rank === 'normal' && m.abilities?.some(a => F.monsterAbility(a, 10)?.dash)), clsWith = f => Object.keys(CLASSES).find(c => CLASSES[c].abilities.some(f));
const ally = f => { const e = F.makeHero(G.world, clsWith(f), { x: 0, z: 0, name: 'Bob', kind: 'ally', level: 25 }), ab = e.abilities.find(f); ab.minRange = 0; e.res.cur = e.res.max; return [e, ab.id]; };
// both sides of the first cliffs with room beside them
const sides = (n = 12) => { const out = []; for (const e of G.zone.land.edges) { if (e.ha < 1 || e.hb < 1) continue; const at = d => [(e.ax + e.bx) / 2 + e.nx * d, (e.az + e.bz) / 2 + e.nz * d]; if ([3, -3].every(d => G.world.canStand(...at(d)))) out.push([at(3), at(-3)]); if (out.length >= n) break; } return out; };
const same = (e, at) => Math.hypot(e.x - at[0], e.z - at[1]) < 1e-6;

test('nobody charges through a cliff: a monster, a companion, and the golem', () => {
  enter('furrowfield'); const S = sides(); assert.ok(S.length > 8);
  for (const [a, b] of S) {
    alone(); const m = F.makeMonster(G.world, charger, { x: 0, z: 0, level: 9 }), ab = m.abilities.find(x => x.dash); ab.minRange = 0; put(m, ...a); put(G.hero, ...b); assert.equal(C.useAbility(G.world, m, ab.id, G.hero.id).reason, 'no way'); assert.ok(same(m, a));
    const [e, id] = ally(x => x.dash); put(e, ...b); put(m, ...a); assert.equal(C.useAbility(G.world, e, id, m.id).reason, 'no way'); assert.ok(same(e, b));
  }
});
test('in the open they do, to a metre and a half before whom they go for; a trunk is no cover, and nobody ends in one', () => {
  enter('furrowfield'); alone(); const m = F.makeMonster(G.world, charger, { x: 0, z: 0, level: 9 }), ab = m.abilities.find(x => x.dash); const full = G.world.canStand;
  const wood = outdoorSurface([{ x: 6, z: 0, r: 0.4, thin: true }, { x: 8.5, z: 0, r: 0.5, thin: true }], 100, 100, { radius: 0.4 }); G.world.canStand = wood; const swim = G.world.swim; G.world.swim = null;
  put(m, 0, 0); put(G.hero, 10, 0); assert.ok(C.useAbility(G.world, m, ab.id, G.hero.id).ok); assert.ok(m.x > 7 && m.x < 7.7 && wood(m.x, m.z), 'before the second trunk: ' + m.x);
  const house = outdoorSurface([{ x: 5, z: 0, hw: 1, hd: 4 }], 100, 100, { radius: 0.4 }); G.world.canStand = house; m.cooldowns = {}; m.gcdUntil = 0; put(m, 0, 0); assert.equal(C.useAbility(G.world, m, ab.id, G.hero.id).reason, 'no way');
  G.world.canStand = full; G.world.swim = swim;
});
test('the golem of a rancher does not rush through a cliff either, and it is not called into one', () => {
  enter('furrowfield'); for (const [a, b] of sides(6)) {
    alone(); const [e, id] = ally(x => x.petCommand?.dash), call = e.abilities.find(x => x.summon && !x.summon.stationary); put(e, ...b); C.useAbility(G.world, e, call.id, e.id); for (let i = 0; i < 400 && e.casting; i++) C.step(G.world, 0.02); F.dressPets(G.world); const p = G.world.byId(e.petId); assert.ok(p && G.world.canStand(p.x, p.z) && G.world.canStand.clearLine(e.x, e.z, p.x, p.z));
    const m = F.makeMonster(G.world, charger, { x: 0, z: 0, level: 9 }); put(m, ...a); put(p, ...b); e.gcdUntil = 0; assert.equal(C.useAbility(G.world, e, id, m.id).reason, 'no way'); assert.ok(same(p, b));
  }
});
test('whoever is pulled across a cliff comes as far as the cliff', () => {
  enter('furrowfield'); for (const [a, b] of sides()) { alone(); const [e, id] = ally(x => x.pull), m = F.makeMonster(G.world, charger, { x: 0, z: 0, level: 9 }); put(e, ...b); put(m, ...a); assert.ok(C.useAbility(G.world, e, id, m.id).ok); assert.ok(G.world.canStand(m.x, m.z) && G.world.canStand.clearLine(...a, m.x, m.z), 'on its own side'); assert.ok(!G.world.canStand.clearLine(m.x, m.z, ...b)); }
});
test('a golem does not charge over a river, a wolf does; nobody through the rail of a bridge', () => {
  enter('furrowfield'); const w = G.zone.water; let n = 0;
  for (const rv of w.rivers) for (let i = 5; i < rv.pts.length && n < 6; i++) {
    const [x, z, hw] = rv.pts[i], [px, pz] = rv.pts[i - 1], l = Math.hypot(x - px, z - pz), a = [x - (z - pz) / l * (hw + 1.2), z + (x - px) / l * (hw + 1.2)], b = [2 * x - a[0], 2 * z - a[1]]; if (!G.world.canWalk(...a) || !G.world.canWalk(...b) || !G.world.canStand.clearLine(...a, ...b, t => t.thin) || w.bridges.some(q => Math.hypot(q.x - x, q.z - z) < 30)) continue; n++;
    for (const [water, ok] of [['avoid', false], ['swim', true]]) { alone(); const m = F.makeMonster(G.world, { ...charger, water }, { x: 0, z: 0, level: 9 }), ab = m.abilities.find(q => q.dash); ab.minRange = 0; ab.range = 30; put(m, ...a); put(G.hero, ...b); assert.equal(C.useAbility(G.world, m, ab.id, G.hero.id).ok, ok, water); }
  }
  assert.ok(n > 2); const q = w.bridges[0], side = [q.x - q.uz * (q.w / 2 + 4), q.z + q.ux * (q.w / 2 + 4)]; alone(); const m = F.makeMonster(G.world, { ...charger, water: 'swim' }, { x: 0, z: 0, level: 9 }), ab = m.abilities.find(x => x.dash); ab.minRange = 0; put(m, ...side); put(G.hero, q.x, q.z); assert.ok(m.wet > 0 && G.hero.deck); assert.equal(C.useAbility(G.world, m, ab.id, G.hero.id).reason, 'no way');
});
test('called in next to a wall: beside whoever called, on the same side, and that is its home', () => {
  enter('furrowfield'); const caller = W.MONSTERS.find(m => m.abilities?.some(a => F.monsterAbility(a, 10)?.special === 'summon')); let n = 0;
  for (const b of G.zone.boxes.filter(q => q.cliff && q.hw > 2).slice(0, 60)) { const x = b.x + Math.sin(b.rot) * (b.hd + 0.6), z = b.z + Math.cos(b.rot) * (b.hd + 0.6); if (!G.world.canStand(x, z)) continue; alone(); put(G.hero, x, z); const m = F.makeMonster(G.world, caller, { x, z, level: 9 }); m.hp = m.maxHp / 2; m.autoTarget = G.hero.id; G.step(0.001); for (const e of G.world.ents) if (e.summoned && e !== m) { n++; assert.ok(G.world.canStand(e.x, e.z) && G.world.canStand.clearLine(x, z, e.x, e.z)); assert.ok(Math.hypot(e.home[0] - e.x, e.home[1] - e.z) < 0.1); } }
  assert.ok(n > 40, n + ' adds');
});
test('in a cave a charge does not go through the rock', () => {
  G.enter('dungeon', { dungeon: W.DUNGEONS[0].id, seed: 7 }); alone(); const f = G.world.canStand; let n = 0;
  const free = []; for (let x = -60; x < 60; x += 1.5) for (let z = -60; z < 60; z += 1.5) { const p = [G.floor.start[0] + x, G.floor.start[1] + z]; if (f(...p)) free.push(p); }
  for (let i = 0; i < free.length && n < 12; i += 7) for (const b of free) { const a = free[i], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < 6 || d > 12 || f.clearLine(...a, ...b)) continue; alone(); const m = F.makeMonster(G.world, charger, { x: 0, z: 0, level: 9 }), ab = m.abilities.find(q => q.dash); put(m, ...a); put(G.hero, ...b); const k = (d - 1.5) / d; if (f.clearLine(...a, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)) continue; n++; assert.equal(C.useAbility(G.world, m, ab.id, G.hero.id).reason, 'no way'); assert.ok(same(m, a)); break; }
  assert.ok(n > 5, n + ' places');
});
test('a rare never turns up inside a tree', () => {
  for (const id of ['the_tollroad', 'furrowfield']) { enter(id); for (const r of G.zone.rares) for (const s of r.spots) { alone(); const e = G.spawnRare(r, s); assert.ok(G.world.canStand(e.x, e.z), `${id} ${r.name} at ${s}`); } }
});
