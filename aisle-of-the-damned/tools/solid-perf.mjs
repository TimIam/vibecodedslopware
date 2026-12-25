// What solid trees cost: the thickest wood with every monster of it awake and after the hero, and the queries they ask.
//   OLD=<file url of another copy's js folder>: its js/nav.js for the first of the two
//   node tools/solid-perf.mjs [--ticks 150]        each line: the zone's own blockers only, then with trees and dressing
import { performance } from 'node:perf_hooks';
import { buildZone } from '../js/zone.js'; import { fieldSurface, standingIn } from '../js/game.js'; import { groundPlan, solidsOf } from '../js/solids.js'; import { outdoorSurface, pathTo, navCache } from '../js/nav.js';
import * as F from '../js/fight.js'; import * as W from '../js/world.js';
const ticks = +(process.argv[process.argv.indexOf('--ticks') + 1] || 0) || 150, z = buildZone('middling_wood'), T = f => { const t = performance.now(), v = f(); return [performance.now() - t, v]; };
const [plan] = T(() => groundPlan(z, standingIn(z))), [solid] = T(() => solidsOf(z)), [build, now] = T(() => fieldSurface(z)), was = (process.env.OLD ? (await import(process.env.OLD + '/nav.js')).outdoorSurface : outdoorSurface)(z.blockers, z.half, z.half, { radius: 0.4, boxes: z.boxes, portals: now.portals });
console.log(`middling_wood: ${z.blockers.length} blockers, ${solidsOf(z).length} more solid; on entering: plan ${plan.toFixed(0)} ms, walls ${solid.toFixed(0)} ms, surface ${build.toFixed(0)} ms`);
const NEAR = 170;                                       // scale.js: camps wake at 150 m and sleep past 220
function run(free, chase, every, ticks) {
  const w = F.newWorld(7); w.canStand = free; const hero = F.makeHero(w, 'bouncer', { x: 0, z: 40, level: 10 }); hero.maxHp = hero.hp = 1e12;
  const move = (e, dx, dz) => { if (free(e.x + dx, e.z + dz)) { e.x += dx; e.z += dz; } else if (free(e.x + dx, e.z)) e.x += dx; else if (free(e.x, e.z + dz)) e.z += dz; };
  for (const c of z.camps) for (const m of c.members) { if (!every && Math.hypot(m.x, m.z) > NEAR) continue; const e = F.makeMonster(w, W.creature(m.def), { x: m.x, z: m.z, level: m.level, camp: c.id }); e.spawn = { camp: c, m }; if (chase && Math.hypot(m.x - hero.x, m.z - hero.z) < 150) e.autoTarget = hero.id; }
  const all = []; for (let i = 0; i < ticks; i++) { const t = performance.now(); w.fx.length = 0; const a = i / 300; hero.x = Math.cos(a) * 60; hero.z = Math.sin(a) * 60; F.gridReset?.(w); for (const e of w.ents) if (e.alive && e.kind === 'monster') F.stepMonster(w, e, 1 / 60, move, {}); F.separateMonsters(w, 1 / 60, move); F.stepWorld(w, 1 / 60); all.push(performance.now() - t); }
  all.sort((x, y) => x - y); return { mean: all.reduce((s, v) => s + v, 0) / ticks, mid: all[ticks >> 1], p99: all[Math.floor(ticks * 0.99)], n: w.ents.length };
}
for (const [name, chase, every, n] of [['the awake ones at home', false, false, ticks], ['the awake ones, all within 150 m after him', true, false, ticks], ['every monster of the zone awake', false, true, ticks / 5]]) {
  const r = [[], []]; run(was, chase, every, 10); for (let k = 0; k < 4; k++) for (const i of k & 1 ? [1, 0] : [0, 1]) r[i].push(run(i ? now : was, chase, every, n));
  const best = l => l.sort((a, b) => a.mean - b.mean)[0], [a, b] = r.map(best);
  console.log(`${name} (${a.n}): ${a.mean.toFixed(2)} -> ${b.mean.toFixed(2)} ms a step (${((b.mean / a.mean - 1) * 100).toFixed(1)} %), median ${a.mid.toFixed(2)} -> ${b.mid.toFixed(2)}, 99 of 100 under ${a.p99.toFixed(1)} -> ${b.p99.toFixed(1)}`);
}
let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647, spot = () => { for (;;) { const x = (r() * 2 - 1) * 600, y = (r() * 2 - 1) * 600; if (now(x, y)) return [x, y]; } }, pairs = Array.from({ length: 12 }, () => [spot(), spot()]);
for (const [name, f] of [['before', was], ['after', now]]) { const c = navCache(), ms = pairs.map(([a, b]) => T(() => pathTo(f, ...a, ...b, 0.15, c))[0]).sort((x, y) => x - y); console.log(`a long walk's way, ${name}: median ${ms[6].toFixed(1)} ms, worst ${ms[11].toFixed(1)} ms`); }
