// The ground's rules (js/hazards.js), pure:   node aisle-of-the-damned/tools/hazards.test.mjs [--feel]
// --feel prints the numbers the feel is judged by: time and way to stop, turn radius, reversing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/fight.js';
import * as Z from '../js/zone.js';
import * as W from '../js/world.js';
import * as Cave from '../js/cave.js';
import { rng } from '../js/rng.js';
import * as C from '../js/combat.js';
import { CLASSES } from '../js/classes.js';
import { createGround, glide, placePuffs, placeCarts, hasDash, TUNE, WORDS } from '../js/hazards.js';

const D = { ice: 'dun_freezer_aisle', mud: 'dun_root_cellar', spores: 'dun_fungal_deeps', bones: 'dun_bone_pantry', embers: 'dun_ember_warehouse', lint: 'dun_lost_and_found', wax: 'raid_grand_closing' };
// an open field of one ground, 100 m a side, walls at the rim; `pit` puts a drop at x > 10
function field(kind, { pit = false } = {}) {
  const w = 201, h = 201, mk = f => { const a = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) a[j * w + i] = f(i * 0.5 - 50, j * 0.5 - 50); return a; };
  const rock = mk((x, z) => Math.min(50 - Math.abs(x), 50 - Math.abs(z)) - 0.5), pt = mk(x => pit ? 10 - x : 99), walk = mk((x, z) => Math.min(50 - Math.abs(x), 50 - Math.abs(z), pit ? 10 - x + 0.5 : 99) - 0.5);
  return { w, h, ox: -50, oz: -50, rock, pit: pt, walk, surf: mk(() => 9), surface: { kind }, bridges: [], rooms: [{ type: 'den', cx: 0, cz: 0, r: 30 }], busy: [], seed0: 5 };
}
function rig(kind, { floor = field(kind), monsters = [], opts = {} } = {}) {
  const w = F.newWorld(3); w.canStand = (x, z) => Cave.canStand(floor, x, z);
  const h = F.makeHero(w, 'bouncer', { x: 0, z: 0, level: 10 });
  const ms = monsters.map(([x, z, more]) => Object.assign(F.makeMonster(w, W.MONSTER.weevil_rat, { x, z, level: 10, dungeon: true }), { ai: 'scripted' }, more));
  const g = createGround(floor, w, { seed: 5, monsters: ms, ...opts }), log = [];
  const run = (secs, ix = 0, iz = 0, { dt = 1 / 60, left = 0, sp = null, each } = {}) => {
    for (let k = 0, n = Math.round(secs / dt); k < n; k++) {
      w.fx.length = 0; const s = sp ?? F.moveSpeed(w, h);
      if (!g.walk(h, ix, iz, s, dt, { left: typeof left === 'function' ? left() : left })) { const [x, z] = Cave.slide(floor, h.x, h.z, ix * s * dt, iz * s * dt, 0.4); h.x = x; h.z = z; }
      h.face = ix || iz ? Math.atan2(ix, iz) : h.face;
      g.step(dt); F.stepWorld(w, dt); g.after(dt);
      for (const e of w.fx) if (e.type === 'ground' || e.type === 'dmg') log.push({ ...e, at: w.t });
      each?.();
    }
  };
  return { w, h, ms, g, run, log, floor, of: what => log.filter(e => e.what === what), dmg: id => log.filter(e => e.type === 'dmg' && e.id === id).reduce((a, e) => a + e.amount, 0) };
}
const speed = g => { const b = [...g.g.bodies.values()][0]; return Math.hypot(b.vx, b.vz); };

function feel(kind) {
  const a = rig(kind), sp = F.moveSpeed(a.w, a.h); a.run(2, 1, 0); const v = speed(a) || sp, x0 = a.h.x; let t = 0;
  a.run(4, 0, 0, { each: () => { if (speed(a) > 0.05) t += 1 / 60; } }); const stop = a.h.x - x0;
  const b = rig(kind); b.run(2, 1, 0); const bx = b.h.x; b.run(2, 0, 1); const wide = b.h.x - bx;
  const c = rig(kind); c.run(2, 1, 0); const cx = c.h.x; let far = 0, tr = 0; c.run(2, -1, 0, { each: () => { if (c.h.x - cx > far) { far = c.h.x - cx; tr += 1 / 60; } } });
  const d = rig(kind); let ts = 0; d.run(3, 1, 0, { each: () => { const u = speed(d); if (u < sp * 0.9) ts += 1 / 60; } });
  return { 'top m/s': +v.toFixed(2), 'to 90% of a walk, s': +ts.toFixed(2), 'stop, s': +t.toFixed(2), 'stop, m': +stop.toFixed(2), 'right turn drifts, m': +wide.toFixed(2), 'reversing takes, m': +far.toFixed(2), 'and, s': +tr.toFixed(2) };
}
if (process.argv.includes('--feel')) console.table({ ice: feel('ice'), wax: feel('wax') });

test('ice: you slide on, but never far; wax: a short glide', () => {
  const i = feel('ice'), x = feel('wax');
  assert.ok(i['stop, m'] > 1.6 && i['stop, m'] < 3.6, `ice stops in ${i['stop, m']} m`); assert.ok(i['stop, s'] < 2, `${i['stop, s']} s`);
  assert.ok(i['right turn drifts, m'] > 1.5 && i['right turn drifts, m'] < 3.2, `ice drifts ${i['right turn drifts, m']} m`); assert.ok(i['reversing takes, m'] < 1.4);
  assert.ok(x['stop, m'] > 0.5 && x['stop, m'] < 1.8 && x['stop, m'] < i['stop, m'], `wax stops in ${x['stop, m']} m`);
});
test('ice: the same slide at 30, 60 and 144 steps a second', () => {
  const ends = [30, 60, 144].map(f => { const a = rig('ice'), o = { dt: 1 / f }; a.run(1.5, 1, 0, o); a.run(1, 0.6, 0.8, o); a.run(1, 0, -1, o); a.run(3, 0, 0, o); return [a.h.x, a.h.z]; });
  for (const e of ends) assert.ok(Math.hypot(e[0] - ends[1][0], e[1] - ends[1][1]) < 0.12, `ends ${JSON.stringify(ends)}`);
});
test('ice: a wall gives a little back and says so; a drop only grips', () => {
  const a = rig('ice'); a.h.x = 44; let back = 0; a.run(2, 1, 0, { each: () => { back = Math.min(back, [...a.g.bodies.values()][0].vx); } });
  assert.ok(a.of('bump').length >= 1 && back < -1, `bump, ${back}`); assert.ok(a.h.x < 49.2);
  const f = field('ice', { pit: true }), b = rig('ice', { floor: f }); b.h.x = 0; b.run(0.9, 1, 0); b.run(3); assert.ok(b.h.x < 9.7); assert.equal(b.of('bump').length, 0);
  const c = rig('ice', { floor: f }); c.h.x = 2; let min = 0; c.run(3, 1, 0, { each: () => { min = Math.min(min, [...c.g.bodies.values()][0].vx); } }); assert.ok(min > -0.05, 'no bounce off an edge'); assert.ok(Cave.pitAt(f, c.h.x, c.h.z) > 0);
});
test('ice: click-to-move arrives and stands still; the keys let go of the brake', () => {
  for (const kind of ['ice', 'wax']) {
    const a = rig(kind), to = [9, 6]; let left = () => Math.hypot(to[0] - a.h.x, to[1] - a.h.z), done = null;
    for (let k = 0; k < 400 && done == null; k++) { const l = left(); if (l <= 0.15) { done = k / 60; break; } a.run(1 / 60, (to[0] - a.h.x) / l, (to[1] - a.h.z) / l, { left }); }
    assert.ok(done != null && done < 3.2, `${kind} arrives in ${done}`); a.run(2); assert.ok(left() < 0.5, `${kind} rests ${left()} m off`);
  }
});
test('ice: a dash goes further, a held foot does not slide', () => {
  const a = rig('ice'); a.run(0.1); a.h.x = 5; a.g.dashed(a.h, 0, 0, { dash: true }); a.run(2); assert.ok(a.h.x > 6.5 && a.h.x < 9.5, `slid to ${a.h.x}`);
  const b = rig('ice'); b.run(1, 1, 0); const x = b.h.x; for (let k = 0; k < 30; k++) b.g.walk(b.h, 0, 0, 0, 1 / 60, { held: true }); assert.equal(b.h.x, x);
});
for (const [kind, id] of [['ice', D.ice], ['wax', D.wax]]) test(`${id}: 200k random steps, never in a wall, never over a drop`, () => {
  const r = rng(77); let n = 0, worst = 9;
  for (let s = 1; s <= 4; s++) {
    const inst = Z.buildDungeon(id, s * 31), f = inst.floor, a = rig(kind, { floor: f });
    [a.h.x, a.h.z] = f.start; let ix = 0, iz = 0;
    const seen = Cave.reach(f, 0.3);      // (a grid of points: a gap that just lets you through can fall between two of them at 0.4)
    for (let k = 0; k < 50000; k++, n++) {
      if (k % 40 === 0) { const q = r() * 6.283; [ix, iz] = r() < 0.25 ? [0, 0] : [Math.cos(q), Math.sin(q)]; }
      if (k % 2500 === 0) { const m = f.rooms[Math.floor(r() * f.rooms.length)], p = Cave.nearest(f, m.cx, m.cz, 0.8); if (p && Cave.reached(f, seen, ...p)) [a.h.x, a.h.z] = p; a.g.bodies.clear(); }
      if (k % 700 === 0) { const b = a.g.body(a.h); b.vx = ix * 12; b.vz = iz * 12; b.slid = true; }     // a dash now and then
      const sp = 6.4, dt = [1 / 30, 1 / 60, 1 / 144][k % 3];
      if (!a.g.walk(a.h, ix, iz, sp, dt)) { const [x, z] = Cave.slide(f, a.h.x, a.h.z, ix * sp * dt, iz * sp * dt, 0.4); a.h.x = x; a.h.z = z; }
      worst = Math.min(worst, Cave.walkAt(f, a.h.x, a.h.z)); if (k % 50 === 0) assert.ok(Cave.reached(f, seen, a.h.x, a.h.z), 'still somewhere you can walk to');
    }
  }
  assert.equal(n, 200000); assert.ok(worst > 0.36, `closest to an edge ${worst.toFixed(3)} m (0.4 is the hero's own radius)`);
});
test('ice: bodies of companions glide, pets and monsters do not', () => {
  const a = rig('ice'), ally = F.makeHero(a.w, 'greeter' in F ? 'greeter' : 'bouncer', { x: 3, z: 3, level: 10, kind: 'ally' });
  a.g.step(1 / 60); const s = a.g.carry(ally, 0.1, 0); assert.ok(s && s[0] < 0.03 && s[0] > 0); assert.equal(a.g.carry({ id: 99, kind: 'pet', x: 0, z: 0 }, 0.1, 0), null); assert.equal(a.g.carry({ id: 98, kind: 'monster', x: 0, z: 0 }, 0.1, 0), null);
  assert.equal(a.g.carry(Object.assign(ally, { puppet: true }), 0.1, 0), null, 'somebody else\'s companion is theirs to move');
});
test('ice: a monster that charges slides past you', () => {
  const a = rig('ice', { monsters: [[8, 0]] }), m = a.ms[0]; m.abilities.push({ id: 'gore', dash: true });
  m.x = 1.5; a.w.fx.push({ type: 'use', id: m.id, tgt: a.h.id, ability: 'gore' }); a.g.after(1 / 60);
  for (let k = 0; k < 60; k++) { a.w.fx.length = 0; a.g.step(1 / 60); F.stepWorld(a.w, 1 / 60); a.g.after(1 / 60); }
  assert.ok(m.x < -1 && m.x > -5, `past to ${m.x}`);
});
test('mud: slow, a dash pulls you out for a moment', () => {
  const a = rig('mud'), sp = F.moveSpeed(a.w, a.h); a.run(1, 1, 0); assert.ok(Math.abs(F.moveSpeed(a.w, a.h) / sp - TUNE.mud.speed) < 0.01);
  a.g.dashed(a.h, a.h.x - 6, a.h.z, { dash: true }); a.run(1, 1, 0); assert.equal(F.moveSpeed(a.w, a.h), sp); a.run(1, 1, 0); assert.ok(F.moveSpeed(a.w, a.h) < sp);
  a.g.leave(a.h); assert.equal(a.h.auras.length, 0);
});
test('embers: a warning first, then small burns; a dash puts you out; it never kills', () => {
  const a = rig('embers'); a.run(TUNE.embers.warn - 0.1); assert.equal(a.dmg(a.h.id), 0, 'nothing hurts out of nowhere'); assert.ok(a.h.auras.some(q => q.name === 'Hot soles'));
  a.run(3); const d = a.dmg(a.h.id) / a.h.maxHp; assert.ok(d > 0.03 && d < 0.12, `3 s: ${(d * 100).toFixed(1)}%`); assert.ok(a.h.auras.some(q => q.name === 'Burning'));
  const n = a.log.filter(e => e.type === 'dmg').length; a.g.dashed(a.h, a.h.x - 5, 0, { dash: true }); a.run(1); const doused = a.of('douse').length === 1; assert.equal(a.log.filter(e => e.type === 'dmg').length, n); assert.ok(doused);
  a.run(120); assert.ok(a.h.alive && a.h.hp >= a.h.maxHp * 0.04);
});
test('spores: swell first, sting you a little, hurt a monster more, set each other off, grow back', () => {
  const f = Z.buildDungeon(D.spores, 9).floor, p = placePuffs(f, 9); assert.ok(p.length > 10, `${p.length} puffs`); assert.deepEqual(p, placePuffs(f, 9), 'the same for everybody');
  for (const q of p) assert.ok(Cave.canStand(f, q.x, q.z, 0.4) && Cave.surfaceAt(f, q.x, q.z) === 'spores');
  const a = rig('spores', { monsters: [[2, 0]] }), P = a.g.puffs; P.length = 0; P.push({ x: 0.5, z: 0, s: 1, state: 'ready', t: 0 }, { x: 2.4, z: 0, s: 0.7, state: 'ready', t: 0 });
  a.run(TUNE.spores.fuse - 0.1); assert.equal(a.of('swell').length, 1); assert.equal(a.dmg(a.h.id), 0); a.run(1);
  assert.equal(a.of('burst').length, 2, 'the second one follows'); const me = a.dmg(a.h.id) / a.h.maxHp; assert.ok(me > 0.03 && me < 0.06, `${me}`);
  assert.ok(a.dmg(a.ms[0].id) > 20 && a.ms[0].alive); assert.ok(F.moveSpeed(a.w, a.ms[0]) < a.ms[0].speed * 0.7); assert.equal(P[0].state, 'grow'); a.h.x = 20; a.run(TUNE.spores.grow); assert.equal(P[0].state, 'ready');
});
test('bones: running wakes the pack, slow feet and pauses do not', () => {
  const nap = { camp: 'a' }, mk = () => rig('bones', { monsters: [[8, 6, nap], [30, 30, { ...nap, camp: 'a' }], [30, 32, { ...nap, camp: 'b' }]] });
  const a = mk(); a.ms.forEach(m => { m.sleeping = true; m.wakeR = 9; m.aggroR = 1.6; }); a.run(1, 1, 0); assert.ok(a.ms[0].sleeping && a.of('stir').length === 1, 'it stirs first'); a.run(1.2, 0, 1); assert.ok(!a.ms[0].sleeping && a.ms[0].aggroR === 9 && a.ms[0].autoTarget === a.h.id); assert.ok(!a.ms[1].sleeping, 'its pack gets up too'); assert.ok(a.ms[2].sleeping, 'another pack sleeps on');
  const b = mk(); b.ms.forEach(m => { m.sleeping = true; m.wakeR = 9; m.aggroR = 1.6; }); b.run(5, 1, 0, { sp: 6.2 * TUNE.careful }); assert.ok(b.ms[0].sleeping && b.g.noise === 0);
  const c = mk(); c.ms.forEach(m => { m.sleeping = true; m.wakeR = 9; m.aggroR = 1.6; }); for (let k = 0; k < 6; k++) { c.run(0.6, k % 2 ? -1 : 1, 0); c.run(0.6); } assert.ok(c.ms[0].sleeping, 'stop and go');
  const inst = Z.buildDungeon(D.bones, 4), w = F.newWorld(1), ms = inst.spawns.filter(s => W.MONSTER[s.def]).map(s => Object.assign(F.makeMonster(w, W.MONSTER[s.def], { x: s.x, z: s.z, level: s.level, dungeon: true, rank: s.boss ? 'boss' : 'normal', camp: s.pack }), { dungeonBoss: s.boss })), g = createGround(inst.floor, w, { seed: 4, monsters: ms });
  assert.ok(g.naps > 0 && ms.some(m => !m.sleeping) && ms.every(m => !(m.sleeping && m.boss)), `${g.naps} packs asleep`);
});
test('lint: slow, five steps of static, then one blow jumps along', () => {
  const a = rig('lint', { monsters: [[10, 2], [12, 4], [15, 4], [18, 5], [40, 40]] }); a.run(3.4, 1, 0); const b = a.g.body(a.h); assert.equal(b.charge, 5); assert.equal(a.of('charged').length, 1);
  const hp = a.ms.map(m => m.hp); a.w.fx.length = 0; a.w.fx.push({ type: 'dmg', id: a.ms[0].id, src: a.h.id, direct: true, amount: 5 }); a.g.after(1 / 60);
  const hit = a.ms.map((m, i) => m.hp < hp[i]); assert.deepEqual(hit, [true, true, true, true, false]); assert.equal(b.charge, 0); assert.ok(a.w.fx.some(e => e.what === 'zap' && e.pts.length === 5));
});
test('lint and spores leave crowd control alone; the static stops at walls and at packs that have not noticed you', () => {
  const zapAt = (monsters, floor) => { const a = rig('lint', { monsters, floor }); a.g.step(1 / 60); a.g.body(a.h).charge = 5; return a; };
  const hit = a => { const hp = a.ms.map(m => m.hp); a.w.fx.length = 0; a.w.fx.push({ type: 'dmg', id: a.ms[0].id, src: a.h.id, direct: true, amount: 5 }); a.g.after(1 / 60); return a.ms.map((m, i) => m.hp < hp[i]); };
  const a = zapAt([[2, 0], [4, 0], [6, 0]]); C.applyCC(a.w, a.h, a.ms[1], { kind: 'mez', duration: 8 }); assert.ok(C.hasCC(a.w, a.ms[1], 'mez'));
  assert.deepEqual(hit(a), [true, false, true], 'jumps over the mezzed one'); assert.ok(C.hasCC(a.w, a.ms[1], 'mez'), 'still mezzed');
  const f = field('lint'); for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) f.rock[j * f.w + i] = Math.min(f.rock[j * f.w + i], Math.abs(i * 0.5 - 50 - 3) - 0.3);      // a wall at x = 3
  assert.deepEqual(hit(zapAt([[2, 0], [4, 0]], f)), [true, false], 'not through a wall');
  const b = zapAt([[2, 0, { camp: 'a' }], [3, 1, { camp: 'a' }], [4, 0, { camp: 'b' }], [5, 1, { camp: 'c' }]]); b.ms[3].autoTarget = b.h.id;
  assert.deepEqual(hit(b), [true, true, false, true], 'its own pack and whoever is in the fight');
  const s = rig('spores', { monsters: [[1.5, 0], [0.5, 1.5]] }); s.g.puffs.length = 0; s.g.puffs.push({ x: 0.5, z: 0, s: 1, state: 'ready', t: 0 }); C.applyCC(s.w, s.h, s.ms[0], { kind: 'mez', duration: 8 });
  s.run(1.5); assert.equal(s.of('burst').length, 1); assert.ok(C.hasCC(s.w, s.ms[0], 'mez') && s.dmg(s.ms[0].id) === 0 && s.dmg(s.ms[1].id) > 0);
});
test('careful feet are quiet at any speed', () => {
  for (const sp of [6.1, 7.9, 12]) { const a = rig('bones', { opts: { careful: () => true } }); a.run(4, 1, 0, { sp: a.g.pace(sp) }); assert.equal(a.g.noise, 0, `${sp} m/s`); assert.equal(a.of('racket').length, 0); }
  assert.ok(TUNE.carefulTop < TUNE.bones.quiet);
});
test('somebody without a dash is told another way out', () => {
  const text = (cls, kind) => { const w = F.newWorld(3), h = F.makeHero(w, cls, { x: 0, z: 0, level: 30 }), g = createGround(field(kind), w, { seed: 5 }); for (let k = 0; k < 90; k++) { w.fx.length = 0; g.step(1 / 60); F.stepWorld(w, 1 / 60); g.after(1 / 60); } return h.auras.find(q => q.ground).text; };
  for (const cls of Object.keys(CLASSES)) for (const kind of ['mud', 'embers']) assert.equal(/dash/i.test(text(cls, kind)), hasDash(CLASSES[cls].abilities), `${cls} on ${kind}`);
  assert.ok(!hasDash(CLASSES.mender.abilities) && hasDash(CLASSES.stocker.abilities) && WORDS.mud.slowText);
});
test('wax: a loose cart you walk into rolls far and floors what it meets', () => {
  const f = Z.buildDungeon(D.wax, 3).floor, c = placeCarts(f, 3); assert.ok(c.length >= 2, `${c.length} carts`);
  const a = rig('wax', { monsters: [[14, 0.2]] }), K = a.g.carts; K.length = 0; K.push({ x: 4, z: 0, vx: 0, vz: 0, yaw: 0, spin: 0, by: null, dist: 0 });
  a.run(0.8, 1, 0); a.run(3); assert.equal(a.of('crash').length, 1); assert.ok(a.dmg(a.ms[0].id) > 20 && a.ms[0].cc.stun, 'hit and stunned'); assert.ok(K[0].dist > 8, `rolled ${K[0].dist}`);
});
// leaning on a cart (against a boss, a wall, a monster at a wall) is not a machine gun: one player's walking stays a nudge
const cart = (x, z = 0) => ({ x, z, vx: 0, vz: 0, yaw: 0, spin: 0, by: null, dist: 0 });
for (const fps of [30, 60, 144]) test(`wax: walking a cart into things for 20 s stays a nudge at ${fps} steps a second`, () => {
  const dt = 1 / fps, tough = { hp: 1e6, maxHp: 1e6 }, load = (a, ...c) => { a.g.carts.length = 0; a.g.carts.push(...c); return a; };
  let a = load(rig('wax', { monsters: [[10, 0, { ...tough, boss: true }]] }), cart(4), cart(5, 0.6), cart(6, -0.6));
  for (let k = 0; k < 20 * fps; k++) a.run(dt, a.h.x < 9 ? 1 : 0, 0, { dt });
  let n = a.of('crash').length; assert.ok(n >= 1 && n <= 3, `three carts hit the boss ${n} times`); assert.ok(a.dmg(a.ms[0].id) < 280 * TUNE.cart.dmg * 1.2 * 3 + 1);
  a = load(rig('wax', { monsters: [[48.2, 0, tough]] }), cart(46)); a.h.x = 42; a.run(20, 1, 0, { dt });
  n = a.of('crash').length; assert.ok(n >= 1 && n <= 7, `${n} crashes at a wall`);
  a = load(rig('wax'), cart(47)); a.h.x = 42; a.run(5, 1, 0, { dt });
  assert.ok(a.of('shove').length <= 2 && a.of('clang').length >= 1 && a.of('clang').length <= 3, `pinned: ${a.of('shove').length} shoves, ${a.of('clang').length} clangs`);
});
test('wax: let go for a moment and the same cart can be shoved again', () => {
  const a = rig('wax'); a.g.carts.length = 0; a.g.carts.push(cart(3)); a.run(0.7, 1, 0); assert.equal(a.of('shove').length, 1);
  a.run(12); const c = a.g.carts[0]; a.h.x = c.x - 2.5; a.h.z = c.z; a.run(0.1); a.run(1, 1, 0); assert.equal(a.of('shove').length, 2);
});
test('the real game: a cart is no weapon against the raid boss, even with somebody tanking it', async () => {
  const { createGame } = await import('../js/game.js');
  for (const seed of [3, 4, 5]) {
    const G = createGame({ seed: 21 }); await G.start({ name: 'Dasher', race: 'mosskin', cls: 'stocker', ruleset: 'pve' }); G.char.level = 25; G.rebuildHero();
    G.enter('dungeon', { dungeon: D.wax, seed }); const f = G.floor, h = G.hero, b = G.world.ents.find(m => /Loss Leader/.test(m.name)), spot = (a, d) => [b.x + Math.sin(a) * d, b.z + Math.cos(a) * d];
    F.prune(G.world, e => e === h || e === b); h.maxHp = h.hp = 1e7; let a = 0; while (a < 6.3 && !Cave.clearLine(f, ...spot(a, 7), b.x, b.z, 0.6)) a += 0.1;
    const [tx, tz] = spot(a, -2), t = F.makeHero(G.world, 'bouncer', { x: tx, z: tz, level: 25, kind: 'ally' }); t.maxHp = t.hp = 1e7; t.threatMult = 50;
    [h.x, h.z] = spot(a, 7); const c = G.haz.carts[0]; G.haz.carts.splice(1); [c.x, c.z] = spot(a, 4);
    let hits = 0, dmg = 0;
    for (let k = 0; k < 1200; k++) {
      const x = b.x - h.x, z = b.z - h.z, l = Math.hypot(x, z); G.input.dx = l > 1 ? x / l : 0; G.input.dz = l > 1 ? z / l : 0; G.step(1 / 60);
      for (const e of G.world.fx) if (e.type === 'dmg' && e.id === b.id && e.ability === 'loose_cart') { hits++; dmg += e.amount; }
    }
    if (process.argv.includes('--feel')) console.log(`raid boss, seed ${seed}: ${hits} cart hits in 20 s, ${Math.round(dmg)} damage, ${(dmg / b.maxHp * 100).toFixed(2)}% of it`);
    assert.ok(hits <= 3 && dmg < b.maxHp * 0.004, `seed ${seed}: ${hits} hits, ${dmg}`);
  }
});
test('clear bridges creak and take footprints', () => {
  const f = field('ice'); f.bridges = [{ a: [5, 0], b: [15, 0], w: 3, kind: 'clear' }, { a: [5, 20], b: [15, 20], w: 3, kind: 'solid' }];
  const a = rig('ice', { floor: f }); a.run(2.6, 1, 0); assert.equal(a.of('creak').length, 1); assert.ok(a.of('print').length > 10 && f.steps.length > 10); assert.ok(a.of('crackle').length > 1);
  const b = rig('ice', { floor: field('ice') }); b.floor.bridges = [f.bridges[1]]; b.h.z = 20; b.run(2.6, 1, 0); assert.equal(b.of('creak').length, 0);
});
test('a puppet (somebody else\'s) is never moved or hurt here', () => {
  const sent = [], a = rig('spores', { monsters: [[1, 0, { puppet: true }]], opts: { remote: (e, n, ab) => sent.push(ab) } }), hp = a.ms[0].hp; a.g.puffs.length = 0; a.g.puffs.push({ x: 0.5, z: 0, s: 1, state: 'ready', t: 0 }); a.run(2);
  assert.equal(a.ms[0].hp, hp); assert.equal(a.ms[0].auras.length, 0); assert.deepEqual(sent, ['spore_burst']);
});
test('a shared run: a blow on somebody else\'s monster goes to its owner, and so does waking it', () => {
  const a = rig('wax', { monsters: [[8, 0, { puppet: true }]] }), acts = [], m = a.ms[0], hp = m.hp; a.w.share = { act: (k, s, t, d) => acts.push([k, s.id, t.id, d.ability || d.kind]) };
  a.g.carts.length = 0; a.g.carts.push(cart(4)); a.run(1.5, 1, 0); assert.equal(m.hp, hp); assert.deepEqual(acts, [['hurt', a.h.id, m.id, 'loose_cart'], ['cc', a.h.id, m.id, 'stun']]);
  const b = rig('bones', { monsters: [[3, 5, { puppet: true }]] }), up = []; b.ms[0].sleeping = true; b.w.share = { act: (k, s, t) => up.push(k + t.id) }; b.run(3, 1, 0); assert.ok(up.includes('wake' + b.ms[0].id));
});
test('the real game: a dash from the skill key is seen and heard, once, on ice, embers and mud', async () => {
  const { createGame } = await import('../js/game.js');
  for (const cls of ['stocker', 'bouncer', 'butcher']) {
    const G = createGame({ seed: 21 }); await G.start({ name: 'Dasher', race: 'mosskin', cls, ruleset: 'pve' }); G.char.level = 30; G.rebuildHero();
    for (const [kind, what] of [['ice', 'dash'], ['embers', 'douse'], ['mud', 'free']]) {
      G.enter('dungeon', { dungeon: D[kind], seed: 3 }); const f = G.floor, h = G.hero, m = G.world.ents.find(e => e.kind === 'monster' && !e.dungeonBoss);
      F.prune(G.world, e => e === h || e === m); m.ai = 'scripted';
      let a = 0; const open = (a, d) => Cave.clearLine(f, h.x, h.z, h.x + Math.sin(a) * d, h.z + Math.cos(a) * d, 0.4); 
      const by = [...f.surf.keys()].map(k => [Math.min(f.surf[k], f.walk[k]), k]).filter(q => q[0] > 0.8).sort((p, q) => q[0] - p[0]);      // the widest patch with 6 m of open ground before and behind
      for (const [, k] of by) { h.x = f.ox + (k % f.w) * 0.5; h.z = f.oz + Math.floor(k / f.w) * 0.5; for (a = 0; a < 6.28 && !(open(a, 6.6) && open(a + Math.PI, 6)); a += 0.1); if (a < 6.28) break; }
      m.x = h.x + Math.sin(a) * 6.5; m.z = h.z + Math.cos(a) * 6.5; h.face = a;
      const i = G.abilityList().findIndex(q => q.leapBack || q.dash), ab = G.abilityList()[i]; if (ab.range && ab.range < 6) { m.x = h.x + Math.sin(a) * 2; m.z = h.z + Math.cos(a) * 2; }
      for (let k = 0; k < 70; k++) G.step(1 / 60);
      G.target = m; h.res.cur = h.res.max; h.cooldowns = {}; G.fx.length = 0; const r = G.cast(i); assert.ok(r.ok, `${cls} ${kind}: ${r.reason}`);
      for (let k = 0; k < 40; k++) G.step(1 / 60);
      assert.equal(G.fx.filter(e => e.type === 'ground' && e.what === what).length, 1, `${cls}: '${what}' on ${kind}`);
      // a dash cast while the world steps (a click that walked into range) as well
      if (kind === 'mud') { G.haz.body(h).free = 0; for (let k = 0; k < 10; k++) G.step(1 / 60); }
    }
  }
});
test('the real game: click your way through all seven dungeons with a companion; both arrive, nothing sticks to you', async () => {
  const { createGame } = await import('../js/game.js');
  const G = createGame({ seed: 21 });
  await G.start({ name: 'Skater', race: 'mosskin', cls: 'bouncer', ruleset: 'pve' }); G.char.level = 25; G.rebuildHero();
  for (const [kind, id] of Object.entries(D)) {
    G.enter('dungeon', { dungeon: id, seed: 12 }); assert.ok(G.haz && G.haz.kind === kind);
    F.prune(G.world, e => e.kind !== 'monster');
    const ally = F.makeHero(G.world, 'bouncer', { x: G.hero.x + 1, z: G.hero.z, level: 25, kind: 'ally' }), f = G.floor; let secs = 0, seen = 0;
    for (const r of [f.rooms.find(r => r.type === 'lair'), f.rooms.at(-1)]) {
      const [x, z] = Cave.nearest(f, r.cx, r.cz, 0.8); G.moveTo = { x, z }; let t = 0;
      while (G.moveTo && t < 90) { G.step(1 / 60); t += 1 / 60; if (G.haz.under === kind) seen++; assert.ok(Cave.walkAt(f, G.hero.x, G.hero.z) > 0.3, `${id}: at ${G.hero.x}, ${G.hero.z}`); }
      assert.ok(t < 90 && Math.hypot(G.hero.x - x, G.hero.z - z) < 0.6, `${id}: got to the ${r.type}`); secs += t;
    }
    for (let k = 0; k < 240; k++) G.step(1 / 60);
    assert.ok(Math.hypot(ally.x - G.hero.x, ally.z - G.hero.z) < 6 && Cave.walkAt(f, ally.x, ally.z) > 0.3, `${id}: the companion came along`);
    assert.ok(G.hero.alive && G.hero.hp > G.hero.maxHp * 0.3, `${id}: ${Math.round(G.hero.hp / G.hero.maxHp * 100)}% left`);
    if (process.argv.includes('--feel')) console.log(id.padEnd(22), `${secs.toFixed(1)} s, ${(seen / 60).toFixed(1)} s of it on ${kind}, ${Math.round(G.hero.hp / G.hero.maxHp * 100)}% health left`);
    G.enter('town'); assert.equal(G.haz, null); assert.ok(!G.hero.auras.some(a => a.ground), 'the ground stays behind');
  }
  G.enter('duel'); assert.equal(G.haz, null);
});
