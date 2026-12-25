// Aisle of the Damned: how the collision, path finding and simulation hold up at WoW size (docs/MASSIVE-WORLD.md).
// Node, no browser. Builds a synthetic 1,280 m field (FIELD_HALF 640) with ~10,000 circle blockers (trees, rocks),
// 300 oriented-box blockers (building footprints) and 180 camps, then measures:
//   1. collision queries a second (free, step, clearLine) on js/nav.js outdoorSurface
//   2. A* time for long click-to-walk paths (600 m - 1.2 km)
//   3. the cost of one simulation tick (60 Hz) while a hero walks corner to corner through the camps,
//      with every camp spawned (the old way) and with js/stream.js streaming them
//
//   node aisle-of-the-damned/tools/perf-world.mjs                 the current code
//   node aisle-of-the-damned/tools/perf-world.mjs --js <dir>      another copy of js/ (e.g. `git archive HEAD` of it):
//                                                                 boxes become circles there if it has no box support,
//                                                                 and nothing streams if it has no stream.js
//   --quick   fewer samples
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const quick = process.argv.includes('--quick');
const jsDir = path.resolve(arg('--js') || path.join(here, '..', 'js'));
const imp = f => import(pathToFileURL(path.join(jsDir, f)).href);
const Nav = await imp('nav.js');
const F = await imp('fight.js');
const W = await imp('world.js');
const hasStream = fs.existsSync(path.join(jsDir, 'stream.js'));
const Stream = hasStream ? await imp('stream.js') : null;
const boxAware = /hw/.test(fs.readFileSync(path.join(jsDir, 'nav.js'), 'utf8'));

let seed = 12345;
const R = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2 ** 32);
const HALF = 640;

// ---------------------------------------------------------------- the zone
const circles = [], boxes = [];
while (boxes.length < 300) {
  const x = (R() * 2 - 1) * (HALF - 30), z = (R() * 2 - 1) * (HALF - 30);
  if (Math.hypot(x, z) < 40) continue;
  boxes.push({ x, z, hw: 3 + R() * 11, hd: 2.5 + R() * 7.5, rot: R() * Math.PI });
}
while (circles.length < 10000) {
  const x = (R() * 2 - 1) * (HALF - 2), z = (R() * 2 - 1) * (HALF - 2);
  if (Math.hypot(x, z) < 30) continue;
  circles.push({ x, z, r: 0.35 + R() * R() * 2.6 });
}
const blockers = boxAware ? circles : [...circles, ...boxes.map(b => ({ x: b.x, z: b.z, r: Math.hypot(b.hw, b.hd) }))];
let t0 = performance.now();
const walk = boxAware ? Nav.outdoorSurface(blockers, HALF, HALF, 0.4, { boxes }) : Nav.outdoorSurface(blockers, HALF, HALF, 0.4);
const buildMs = performance.now() - t0;
const normals = W.MONSTERS.filter(m => m.rank === 'normal' && m.levels && m.levels[1] <= 12);
const camps = [];
while (camps.length < 180) {
  const x = (R() * 2 - 1) * (HALF - 10), z = (R() * 2 - 1) * (HALF - 10);
  if (!walk(x, z) || camps.some(c => Math.hypot(c.x - x, c.z - z) < 20)) continue;
  const def = normals[camps.length % normals.length], n = 1 + Math.floor(R() * 3);
  const members = [];
  for (let k = 0; k < n; k++) { const mx = x + Math.cos(k * 2.1) * 2, mz = z + Math.sin(k * 2.1) * 2; if (walk(mx, mz)) members.push({ def: def.id, level: def.levels[0], x: mx, z: mz }); }
  if (members.length) camps.push({ id: camps.length, x, z, members });
}
console.log(`js: ${path.relative(process.cwd(), jsDir) || '.'}  (boxes ${boxAware ? 'native' : 'as circles'}, streaming ${hasStream ? 'yes' : 'no'})`);
console.log(`zone ${HALF * 2} m: ${circles.length} circles + ${boxes.length} boxes, ${camps.length} camps / ${camps.reduce((s, c) => s + c.members.length, 0)} monsters; surface built in ${buildMs.toFixed(1)} ms`);

// ---------------------------------------------------------------- 1. collision queries
const pts = Array.from({ length: 4096 }, () => [(R() * 2 - 1) * (HALF - 1), (R() * 2 - 1) * (HALF - 1), R() * Math.PI * 2, R()]);
function rate(label, fn, n) {
  let k = 0; const t = performance.now();
  for (let i = 0; i < n; i++) k += fn(pts[i & 4095]) ? 1 : 0;
  const ms = performance.now() - t;
  console.log(`  ${label.padEnd(34)} ${(n / ms * 1000 / 1e6).toFixed(2).padStart(7)} M/s   (${(ms / n * 1e6).toFixed(0)} ns each, ${k} true)`);
}
const nq = quick ? 20000 : 200000;
console.log('1. collision queries');
rate('free(x, z)', ([x, z]) => walk(x, z), nq);
rate('step(x, z, 0.1 m)', ([x, z, a]) => walk.step(x, z, Math.cos(a) * 0.1, Math.sin(a) * 0.1)[0] !== x, nq);
rate('clearLine 1.4 m (an A* edge)', ([x, z, a]) => walk.clearLine(x, z, x + Math.cos(a) * 1.4, z + Math.sin(a) * 1.4), nq);
rate('clearLine 0-30 m (line of sight)', ([x, z, a, l]) => walk.clearLine(x, z, x + Math.cos(a) * l * 30, z + Math.sin(a) * l * 30), nq / 4);

// ---------------------------------------------------------------- 2. long paths
console.log('2. long click-to-walk paths');
const freePt = () => { for (;;) { const x = (R() * 2 - 1) * (HALF - 5), z = (R() * 2 - 1) * (HALF - 5); if (walk(x, z)) return [x, z]; } };
const np = quick ? 4 : 12;
const times = [];
let found = 0, blocked = 0;
for (let i = 0; i < np; i++) {
  let a, b;
  do { a = freePt(); b = freePt(); } while (Math.hypot(a[0] - b[0], a[1] - b[1]) < 600 || Math.hypot(a[0] - b[0], a[1] - b[1]) > 1200);
  const cache = Nav.navCache ? Nav.navCache() : new Map();
  const t = performance.now();
  const p = Nav.pathTo(walk, a[0], a[1], b[0], b[1], 0.15, cache);
  const ms = performance.now() - t;
  times.push(ms);
  if (p === null) found++;
  else if (p.length) {
    found++;
    // every leg must be walkable
    let cur = a; for (const q of p) { if (!walk.clearLine(cur[0], cur[1], q[0], q[1])) { blocked++; break; } cur = q; }
  }
  const t2 = performance.now(); Nav.pathTo(walk, a[0], a[1], b[0], b[1], 0.15, cache); const again = performance.now() - t2;
  console.log(`  ${Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(0).padStart(5)} m: ${ms.toFixed(1).padStart(7)} ms (again ${again.toFixed(1)} ms) -> ${p === null ? 'straight' : p.length ? p.length + ' legs' : 'NO PATH'}`);
}
times.sort((x, y) => x - y);
console.log(`  found ${found}/${np}, median ${times[times.length >> 1].toFixed(1)} ms, worst ${times.at(-1).toFixed(1)} ms${blocked ? `, ${blocked} WITH A BLOCKED LEG` : ''}`);

// ---------------------------------------------------------------- 3. simulation ticks
console.log('3. simulation, 60 Hz, a hero walking corner to corner at 6 m/s');
function sim(streaming) {
  const w = F.newWorld(7);
  w.canStand = walk;
  const move = (e, dx, dz) => { const [x, z] = walk.step(e.x, e.z, dx, dz); e.x = x; e.z = z; };
  const hero = F.makeHero(w, 'bouncer', { x: -HALF + 20, z: -HALF + 20, level: 10 });
  hero.maxHp = hero.hp = 1e12;
  const spawn = (camp, m) => { const e = F.makeMonster(w, W.MONSTER[m.def], { x: m.x, z: m.z, level: m.level, camp: camp.id }); e.spawn = { camp, m }; return e; };
  let S = null;
  if (streaming) {
    S = Stream.createStream(camps, {
      spawn, sleep: (camp, ents) => { const g = new Set(ents); F.prune(w, e => !g.has(e)); },
      busy: e => e.autoTarget != null || e.evading || w.t - e.lastCombatAt < 6,
    });
    S.update([[hero.x, hero.z]]);
  } else for (const c of camps) for (const m of c.members) spawn(c, m);
  const dt = 1 / 60, goal = [HALF - 20, HALF - 20];
  const ticks = quick ? 1200 : 6000;
  let ms = 0, worst = 0, peak = 0, sum = 0;
  for (let i = 0; i < ticks; i++) {
    const t = performance.now();
    w.fx.length = 0;
    const dx = goal[0] - hero.x, dz = goal[1] - hero.z, d = Math.hypot(dx, dz) || 1;
    hero.x += dx / d * 6 * dt; hero.z += dz / d * 6 * dt;   // the hero ghosts through: this measures the camps, not his steering
    if (F.gridReset) F.gridReset(w);
    if (S && i % 15 === 0) S.update([[hero.x, hero.z]]);
    for (const e of [...w.ents]) if (e.alive && e.kind === 'monster') F.stepMonster(w, e, dt, move, {});
    F.separateMonsters(w, dt, move);
    F.stepWorld(w, dt);
    F.prune(w, e => e === hero || e.alive);
    const one = performance.now() - t;
    ms += one; if (i > 60) worst = Math.max(worst, one);
    const live = w.ents.length; peak = Math.max(peak, live); sum += live;
  }
  console.log(`  ${(streaming ? 'streamed' : 'every camp spawned').padEnd(20)} ${(ms / ticks).toFixed(3).padStart(7)} ms/tick (worst ${worst.toFixed(2)} ms), entities avg ${(sum / ticks).toFixed(0)} peak ${peak}; hero walked ${(Math.hypot(hero.x + HALF - 20, hero.z + HALF - 20)).toFixed(0)} m`);
}
sim(false);
if (hasStream) sim(true);

// ---------------------------------------------------------------- 4. townsfolk and gate guards (js/townsfolk.js)
if (fs.existsSync(path.join(jsDir, 'townsfolk.js'))) {
  const T = await imp('townsfolk.js'), Z = await imp('zone.js'), City = await imp('city.js');
  console.log('4. townsfolk and gate guards, 60 Hz (every walker and guard of the place, drawn or not)');
  for (const p of [T.placeFor({ zone: Z.buildZone('gillshade_glen') }), T.placeFor({ town: City.buildCity('brindlemarket') }), T.placeFor({ zone: Z.buildZone('millbrook_downs') })]) {
    let t = performance.now(); T.buildPlan(p); const built = performance.now() - t;
    const s = T.createFolk(p), hero = { x: 20, z: 20, team: 1 }, ticks = quick ? 1200 : 6000;
    let ms = 0, worst = 0;
    for (let i = 0; i < ticks; i++) { t = performance.now(); s.step(1 / 60, { hero }); const one = performance.now() - t; ms += one; if (i > 60) worst = Math.max(worst, one); }
    console.log(`  ${p.id.padEnd(20)} ${(ms / ticks).toFixed(3).padStart(7)} ms/tick (worst ${worst.toFixed(2)} ms), ${s.walkers.length} walkers + ${s.guards.length} guards; walk graph ${T.buildPlan(p).nodes.length} nodes built in ${built.toFixed(1)} ms`);
  }
}
