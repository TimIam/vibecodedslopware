// Jumping up and down cliffs (js/leap.js, docs/TERRAIN.md): the rule, the flight and the game itself. node --test tools/leap.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import { crosses, landing, crossings, low, Leap, CLIMB, FAR } from '../js/leap.js'; import { buildZone } from '../js/zone.js'; import { fieldSurface, createGame } from '../js/game.js'; import { LAND } from '../js/land-data.js';
import { connectField } from '../js/field-session.js';
const DT = 1 / 30, step = (L, e, s = 0.25) => { const x = (e.ax + e.bx) / 2, z = (e.az + e.bz) / 2; return L.at(x - e.nx * s, z - e.nz * s) - L.at(x + e.nx * s, z + e.nz * s); };
const beside = (e, d) => [(e.ax + e.bx) / 2 + e.nx * d, (e.az + e.bz) / 2 + e.nz * d];

for (const id of (process.env.ZONES?.split(',') || Object.keys(LAND))) test(id + ': down off any edge, up only a low one, always onto free ground', () => {
  const Z = buildZone(id), L = Z.land, free = fieldSurface(Z); let down = 0, no = 0, up = 0, tall = 0;
  for (const e of L.edges) {
    if (Math.min(e.ha, e.hb) < 0.3) continue; const h = step(L, e);
    for (const s of [-1, 1]) {
      const [x, z] = beside(e, 1.75 * s); if (!free(x, z)) continue; const y = L.at(x, z), to = landing(L, free, x, z, y, -e.nx * s, -e.nz * s);
      if (to) { assert.ok(free(to.x, to.z), 'free ground'); assert.ok(Math.hypot(to.x - x, to.z - z) <= FAR); assert.ok(crosses(L, x, z, to.x, to.z)); assert.ok(free.clearLine(x, z, to.x, to.z, w => w.cliff)); }
      if (s < 0) { to ? down++ : no++; if (to) { const q = new Leap(); q.start(L, x, z, y, 4, to, 6); let n = 0; while (q.live && ++n < 200) { q.step(DT); assert.ok(q.y >= L.at(q.x, q.z) - 1e-6, 'never under the ground'); } assert.ok(!q.live && q.x === to.x && q.z === to.z && n * DT < 3, 'comes down'); } }
      else if (to) { up++; for (const c of crossings(L.walls, x, z, to.x, to.z)) if (c.up) assert.ok(low(L.lows, c.x, c.z), 'up over a low place'); } else if (h > CLIMB + 0.3) tall++; else if (h < CLIMB) assert.fail(`no way up a step of ${h.toFixed(2)} m at ${x.toFixed(1)},${z.toFixed(1)}`);
    }
  }
  assert.ok(down > 20 && no <= down * 0.02, `down ${down}, not ${no}`); assert.ok(tall > 20 || up > 0, `up ${up}, too tall ${tall}`);
});

// the game itself: a hero put beside a cliff who runs at it, with and without the jump key
const G = createGame({ seed: 5 }); await G.start({ name: 'Alice', race: 'hearthfolk', cls: 'butcher', ruleset: 'pve' }); G.popup = null;
const put = (id, x, z) => { G.enter('field', { zone: id, at: [x, z] }); G.stream = null; for (let i = G.world.ents.length; i--;) if (G.world.ents[i] !== G.hero) G.world.ents.splice(i, 1); G.perch.clear(); return Math.hypot(G.hero.x - x, G.hero.z - z) < 0.05; };
const run = (dx, dz, secs, jump, each) => { [G.input.dx, G.input.dz] = [dx, dz]; if (jump) assert.ok(G.jump()); for (let i = 0; i < secs / DT; i++) { G.step(DT); each?.(i); } [G.input.dx, G.input.dz] = [0, 0]; G.step(DT); };
const L = buildZone('furrowfield').land, edges = L.edges.filter(e => Math.min(e.ha, e.hb) > 0.3 && Math.hypot(e.bx - e.ax, e.bz - e.az) > 2), side = e => { const [x, z] = beside(e, 0); return (G.hero.x - x) * e.nx + (G.hero.z - z) * e.nz; };
const tall = edges.filter(e => step(L, e) > 3 && !L.lows.some(l => Math.hypot(l.x - e.ax, l.z - e.az) < l.hw + 9)), flat = edges.filter(e => step(L, e) < CLIMB);
const some = (list, d, n = 12) => list.filter(e => put('furrowfield', ...beside(e, d))).slice(0, n);

test('down a tall one: he falls as long as it takes, and is as well as before', () => {
  const es = some(tall, -1.8); assert.ok(es.length > 5);
  for (const e of es) { put('furrowfield', ...beside(e, -1.8)); const hp = G.hero.hp = G.hero.maxHp - 7; let air = 0, last = 1e9; run(e.nx, e.nz, 1.6, true, () => { if (G.leap.live && !G.leap.down) air++; });
    assert.ok(side(e) > 1.4, 'below'); assert.ok(air * DT > 0.4 && air * DT < 1.6, 'falls ' + air * DT); assert.ok(G.hero.hp >= hp && G.hero.alive); assert.ok(!Object.values(G.hero.cc || {}).some(Boolean) && G.world.canStand(G.hero.x, G.hero.z)); assert.equal(G.leap.live, false); }
});
test('up where it is low, and on up the hill', () => {
  const es = some(flat, 1.8); assert.ok(es.length > 0, 'a low edge'); for (const e of es) { put('furrowfield', ...beside(e, 1.8)); run(-e.nx, -e.nz, 1.2, true); assert.ok(side(e) < -1.4, 'on top'); assert.ok(G.world.canStand(G.hero.x, G.hero.z)); }
});
test('not up a tall one, and never over an edge on foot', () => {
  for (const e of some(tall, 1.8)) { put('furrowfield', ...beside(e, 1.8)); for (let i = 0; i < 3; i++) run(-e.nx, -e.nz, 1.1, true, () => assert.equal(G.leap.live, false)); assert.ok(side(e) > 1.2, 'still below'); }
  for (const [d, k] of [[-1.8, 1], [1.8, -1]]) for (const e of some([...tall.slice(0, 40), ...flat], d)) { put('furrowfield', ...beside(e, d)); run(e.nx * k, e.nz * k, 1, false, () => assert.equal(G.leap.live, false)); }
  for (const e of some(tall, -1.8, 4)) { put('furrowfield', ...beside(e, -1.8)); G.input.dx = e.nx; G.input.dz = e.nz; for (let i = 0; i < 20; i++) G.step(DT); assert.ok(side(e) < -1.2, 'walking into the edge stops him'); }
});
test('nowhere to come down: the edge holds', () => {
  const e = some(tall, -1.8)[0]; put('furrowfield', ...beside(e, -1.8)); const full = G.world.canStand; const [cx, cz] = beside(e, 4.5);
  const shut = (x, z) => full(x, z) && Math.hypot(x - cx, z - cz) > 8 || full(x, z) && (x - beside(e, 0)[0]) * e.nx + (z - beside(e, 0)[1]) * e.nz < 0; Object.assign(shut, full); G.world.canStand = shut;
  run(e.nx, e.nz, 1, true, () => assert.equal(G.leap.live, false)); assert.ok(side(e) < 0);
});
test('a pen among trees is no place to come down', () => {
  const Lx = { walls: [{ x: 0, z: 0, hw: 20, hd: 1.1, rot: 0, cliff: true }], lows: [], at: (x, z) => (z > 0 ? 5 : 0) }, ring = (x, z) => Math.hypot(x, z + 3) < 2.2 || z > 1.5, free = Object.assign((x, z) => ring(x, z) && Math.abs(z) > 1.5, { clearLine: (a, b, c, d, pass) => !!pass || free(c, d) });
  assert.equal(landing(Lx, free, 0, 2, 5, 0, -1), null); const open = Object.assign((x, z) => Math.abs(z) > 1.5, { clearLine: (a, b, c, d, pass) => !!pass || open(c, d) }); assert.ok(landing(Lx, open, 0, 2, 5, 0, -1)); assert.equal(landing(Lx, open, 0, -2, 0, 0, 1), null, 'five metres up');
});
test('what is asked of a hero in the air waits, and a door ends it', () => {
  const e = some(tall, -1.8)[0]; put('furrowfield', ...beside(e, -1.8)); [G.input.dx, G.input.dz] = [e.nx, e.nz]; G.jump(); for (let i = 0; i < 40 && !G.leap.live; i++) G.step(DT); assert.ok(G.leap.live); G.step(DT); const to = G.leap.to;
  assert.equal(G.move(G.hero, 1, 0), false); G.enter('town'); assert.equal(G.leap.live, false); assert.deepEqual([G.input.dx, G.input.dz] = [0, 0], [0, 0]); assert.ok(to);
});
test('the walk that is told the server: a leap is one marked step, its end is where he is said to be', async () => {
  const e = some(tall, -3)[0], sent = []; put('furrowfield', ...beside(e, -3)); const net = { selfId: () => 1, onCombatHint: () => () => {}, fieldCombat: async () => ({ status: 'idle' }), markField: async (zone, x, z, w, move, bends) => { sent.push({ x, z, bends: structuredClone(bends || []) }); return { ok: true }; } };
  const real = Date.now; let clock = real(); Date.now = () => clock; const S = connectField(G, net, () => ({ update() {}, tick() {} }), { ready: () => true, warn() {}, onFight() {} });
  try { run(e.nx, e.nz, 2.2, true, () => { clock += 1000 * DT; S.tick(); }); for (let i = 0; i < 5; i++) { clock += 400; S.tick(); await new Promise(r => setImmediate(r)); } } finally { Date.now = real; S.stop(); }
  // (the replies come after the walk here, so the whole walk is in one or two packets)
  const marks = sent.flatMap(p => p.bends).filter(b => b[2] === 1); assert.equal(marks.length, 1); assert.ok(crosses(L, ...before(sent, marks[0]), marks[0][0], marks[0][1])); for (const p of sent) assert.ok(G.world.canStand(p.x, p.z), 'never said to be inside the wall');
});
function before(sent, m) { let last = null; for (const p of sent) { for (const b of p.bends) { if (b === m) return last; last = [b[0], b[1]]; } last = [p.x, p.z]; } }
