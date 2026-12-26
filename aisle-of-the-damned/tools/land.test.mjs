// Hills and cliffs (docs/TERRAIN.md, js/land.js): the ground holds together, a cliff is solid just where it is steep, and
// nothing and nobody is cut off by one.   node --test tools/land.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildZone, arrivalPoint, ZONE_LAYOUT } from '../js/zone.js';
import { outdoorSurface, pathTo } from '../js/nav.js';
import { landOf, STEP } from '../js/land.js';
import { LAND } from '../js/land-data.js';
import { stableGround } from '../js/travel.js';
import { solidsOf } from '../js/solids.js';
import { fieldSurface, standingIn } from '../js/game.js';
import { worldRows, surface } from './gen-field-terrain.mjs';
import { PLANS } from './gen-land.mjs';

const ALL = Object.keys(LAND), IDS = process.env.ZONES ? process.env.ZONES.split(',') : ALL, H = 640;      // ZONES=a,b: just these
const wall = (w, x, z, pad = 0) => { const c = Math.cos(w.rot), s = Math.sin(w.rot), dx = x - w.x, dz = z - w.z; return Math.abs(dx * c - dz * s) <= w.hw + pad && Math.abs(dx * s + dz * c) <= w.hd + pad; };
const stopped = (L, pad) => { const g = new Map(), k = (i, j) => i * 4096 + j; for (const w of L.walls) { const r = Math.hypot(w.hw, w.hd) + 1; for (let i = Math.floor((w.x - r) / 16); i <= (w.x + r) / 16; i++) for (let j = Math.floor((w.z - r) / 16); j <= (w.z + r) / 16; j++) (g.get(k(i, j)) || g.set(k(i, j), []).get(k(i, j))).push(w); } return (x, z) => (g.get(k(Math.floor(x / 16), Math.floor(z / 16))) || []).some(w => wall(w, x, z, pad)); };

test('every zone with land has a plan, and flat zones have none', () => {
  assert.ok(ALL.length); for (const id of ALL) { assert.ok(PLANS[id], id); assert.ok(landOf(id).walls.length > 20, id); }
  assert.equal(landOf('town'), null); for (const id of Object.keys(ZONE_LAYOUT)) if (!LAND[id]) assert.ok(!buildZone(id).boxes.some(b => b.cliff), id);
});

for (const id of IDS) {
  const Z = buildZone(id), L = Z.land, inWall = stopped(L, 0);
  test(id + ': the ground is one piece, and every step in it is behind a wall', () => {
    let steep = 0, bad = [], n = 0;
    for (let x = -H + 2; x < H - 2; x += 0.9) for (let z = -H + 2; z < H - 2; z += 0.9) {
      const h = L.at(x, z); assert.ok(h > -0.5 && h < L.top && Number.isFinite(h));
      for (const [u, v] of [[x + 0.3, z], [x, z + 0.3]]) { const d = Math.abs(L.at(u, v) - h); if (d > STEP + 0.3 && !(inWall(x, z) || inWall(u, v))) bad.push([x, z, d]); else if (d < STEP && !inWall(x, z)) { n++; if (d > 0.3 * 0.85) steep++; } }
    }
    assert.deepEqual(bad.slice(0, 5), []); assert.ok(steep / n < 0.002, 'too steep to walk: ' + steep / n);
  });
  test(id + ': level where it must be: water, the city, the exits, the edge of the world', () => {
    for (const e of Z.exits) assert.ok(L.at(e.x, e.z) < 0.05, 'exit ' + e.to); for (let a = 0; a < 6.28; a += 0.1) { const r = Z.cityR ? Z.cityR + 6 : 24; assert.ok(L.at(Math.cos(a) * r, Math.sin(a) * r) < 0.05, 'city'); }
    for (const rv of Z.water?.rivers || []) for (const [x, z, w] of rv.pts) for (const [i, j] of [[0, 0], [w, 0], [-w, 0], [0, w], [0, -w]]) assert.ok(L.at(x + i, z + j) < 0.05, `river ${x},${z}`);
    for (const p of [...(Z.water?.lakes || []), ...Z.ponds]) assert.ok(L.at(p.x, p.z) < 0.05 && L.at(p.x + p.r, p.z) < 0.05, 'lake');
    for (let t = -H; t <= H; t += 8) for (const p of [[t, H - 1], [t, 1 - H], [H - 1, t], [1 - H, t]]) assert.ok(L.at(...p) < 0.05, 'edge ' + p);
  });
  test(id + ': nothing stands or grows in a cliff', () => {
    const near = stopped(L, 0.4), bad = [], check = (what, x, z) => { if (near(x, z)) bad.push(`${what} ${x.toFixed(1)}, ${z.toFixed(1)}`); };
    for (const c of Z.camps) for (const m of c.members) check('monster', m.x, m.z);
    for (const n of Z.nodes) check(n.kind, n.x, n.z); for (const n of Z.npcs) check(n.id, n.x, n.z); for (const p of Z.props) check(p.name, p.x, p.z); for (const d of Z.dungeons) check('door ' + d.id, d.x, d.z);
    for (const r of Z.rares) for (const [x, z] of r.spots) check('rare', x, z); for (const p of Z.pois) if (p.spot) check(p.name, ...p.spot);
    for (const e of Z.exits) { check('exit', e.x, e.z); check('arrival', ...arrivalPoint(Z, e.to)); } check('spawn', ...arrivalPoint(Z));
    for (const p of stableGround(id)) check('stable', p.x, p.z); for (const w of solidsOf(Z, standingIn(Z))) check('tree or rock', w.x, w.z);
    for (const rd of Z.roads) for (let i = 1; i < rd.pts.length; i++) { const [a, b] = [rd.pts[i - 1], rd.pts[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k <= n; k++) check('road', a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); }
    assert.deepEqual(bad.slice(0, 12), []);
  });
  test(id + ': whatever could be walked to still can, and every hilltop too', () => {
    const now = fieldSurface(Z), boxes = Z.boxes.splice(0); Z.boxes.push(...boxes.filter(b => !b.cliff)); const was = fieldSurface(Z); Z.boxes.splice(0); Z.boxes.push(...boxes);
    const flood = free => {
      const n = 2 * H, seen = new Uint8Array(n * n), q = new Int32Array(n * n), s = pathTo(free, ...arrivalPoint(Z), 0, 30, 0.15)?.at(-1) || arrivalPoint(Z), at = (x, z) => Math.floor(z + H) * n + Math.floor(x + H); let head = 0, tail = 1; q[0] = at(...s); seen[q[0]] = 1;
      while (head < tail) { const c = q[head++], i = c % n, j = (c - i) / n, x = i - H + 0.5, z = j - H + 0.5; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, k = v * n + u; if (u < 0 || v < 0 || u >= n || v >= n || seen[k]) continue; if (free(x + a, z + b) && free.clearLine(x, z, x + a, z + b)) { seen[k] = 1; q[tail++] = k; } } }
      return { n: tail, by: (x, z, r) => { for (let i = Math.floor(x + H - r); i <= x + H + r; i++) for (let j = Math.floor(z + H - r); j <= z + H + r; j++) if (i >= 0 && j >= 0 && i < n && j < n && seen[j * n + i] && Math.hypot(i - H + 0.5 - x, j - H + 0.5 - z) <= r) return true; return false; } };
    };
    const a = flood(now), b = flood(was), out = [], goal = (what, x, z, r) => { if (b.by(x, z, r) && !a.by(x, z, r)) out.push(`${what} ${x.toFixed(1)}, ${z.toFixed(1)}`); };
    for (const c of Z.camps) for (const m of c.members) goal('monster', m.x, m.z, 1.5); for (const n of Z.nodes) goal(n.kind, n.x, n.z, 2.2); for (const n of Z.npcs) goal(n.id, n.x, n.z, 2.6); for (const e of Z.exits) goal('exit ' + e.to, e.x, e.z, 2);
    for (const d of Z.dungeons) goal(d.id, d.x, d.z, 3); for (const r of Z.rares) for (const [x, z] of r.spots) goal('rare', x, z, 2); for (const p of Z.pois) if (p.spot) goal(p.name, ...p.spot, 3); for (const p of stableGround(id)) goal('stable', p.x, p.z, 3); for (const m of L.mesas) goal('hilltop', m.x, m.z, 6);
    assert.deepEqual(out, []); assert.ok(a.n > b.n * 0.98 - L.walls.reduce((s, w) => s + 4 * (w.hw + 0.9) * (w.hd + 0.9), 0), `${a.n} of ${b.n} square metres left`);
  });
  test(id + ': a cliff stops a body, a shot and a look, here and on the server alike; a walk round it is found', async () => {
    const free = fieldSurface(Z), bare = outdoorSurface(Z.blockers, H, H, { radius: 0.4, boxes: Z.boxes }), rows = surface(await worldRows(), id); let across = 0, round = 0, tried = 0;
    for (const w of L.walls) {
      const s = Math.sin(w.rot), c = Math.cos(w.rot), a = [w.x + s * 2.2, w.z + c * 2.2], b = [w.x - s * 2.2, w.z - c * 2.2]; if (w.hw < 1 || !bare(...a) || !bare(...b)) continue; across++;
      assert.ok(!bare.clearLine(...a, ...b), 'walked through at ' + a); assert.ok(!rows.walk(...a, ...b) && !rows.shot(...a, ...b), 'the server lets through at ' + a);
      if (across % 40 === 0 && free(...a) && free(...b)) { tried++; const p = pathTo(free, ...a, ...b, 0.5); if (p) { round++; let q = a; for (const v of p) { assert.ok(free.clearLine(...q, ...v), 'the way round goes through'); q = v; } } }
    }
    assert.ok(across > L.walls.length * 0.5, `${across} of ${L.walls.length}`); console.log(`    ${id}: ${across} cliffs tried, ${round} of ${tried} ways round found`);
  });
}
test('js/land-data.js is what tools/gen-land.mjs makes of the world as it is', () => { execFileSync(process.execPath, [fileURLToPath(new URL('gen-land.mjs', import.meta.url)), '--check'], { stdio: 'pipe' }); });
