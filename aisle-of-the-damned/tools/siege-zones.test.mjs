// The four siege zones and their keeps (docs/SIEGE.md): everything a player or a warband has to reach can be walked to, and
// nothing stands where the keep, its moat or its warband want the ground.   node --test tools/siege-zones.test.mjs   (ZONES=a,b: just these)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { buildZone, zoneAhead, fieldFree, boxDistance, ZONE_LAYOUT } from '../js/zone.js';
import { outdoorSurface, pathTo } from '../js/nav.js';
import { standingIn, fieldSurface } from '../js/game.js';
import { solidsOf } from '../js/solids.js';
import { STEP } from '../js/land.js';
import * as W from '../js/world.js';
import { SIEGE_ZONES, SIEGE_ZONE_IDS, SIEGE_HALF as H, KEEP_IDS, KEEPS } from '../js/siege/data.js';
import { keepPlan } from '../js/siege/keep-plan.js';
import { SIEGE_POIS } from '../js/siege/zones.js';
import { SIEGE_NPCS } from '../js/siege/story.js';
import { portalSpot } from '../js/siege/siege.js';
import * as WATER from '../js/water.js';

const IDS = process.env.ZONES ? process.env.ZONES.split(',') : SIEGE_ZONE_IDS;
const steps = (pts, by, f) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / by)); for (let k = 0; k <= n; k++) f(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); } };
// everywhere a walk from the arrival leads, on a grid of metres
function flood(free, from) {
  const n = 2 * H, seen = new Uint8Array(n * n), q = new Int32Array(n * n), at = (x, z) => Math.floor(z + H) * n + Math.floor(x + H); let head = 0, tail = 1; q[0] = at(...from); seen[q[0]] = 1;
  while (head < tail) { const c = q[head++], i = c % n, j = (c - i) / n, x = i - H + 0.5, z = j - H + 0.5; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, k = v * n + u; if (u < 0 || v < 0 || u >= n || v >= n || seen[k]) continue; if (free(x + a, z + b) && free.clearLine(x, z, x + a, z + b)) { seen[k] = 1; q[tail++] = k; } } }
  return { n: tail, by: (x, z, r = 1.5) => { for (let i = Math.floor(x + H - r); i <= x + H + r; i++) for (let j = Math.floor(z + H - r); j <= z + H + r; j++) if (i >= 0 && j >= 0 && i < n && j < n && seen[j * n + i] && Math.hypot(i - H + 0.5 - x, j - H + 0.5 - z) <= r) return true; return false; } };
}

test('keeps: one a zone, 400 to 900 m from the arrival, walls the server can hold', () => {
  assert.deepEqual(KEEP_IDS, SIEGE_ZONE_IDS); assert.equal(keepPlan('furrowfield'), null);
  for (const id of KEEP_IDS) {
    const k = keepPlan(id), d = Math.hypot(k.x, k.z); assert.ok(d > 400 && d < 900, id + ' ' + d); assert.equal(keepPlan(id), k);
    for (const b of [...k.walls, ...Object.values(k.doors)]) assert.ok(b.hw ** 2 + b.hd ** 2 <= 576 && b.h > 0 && Math.hypot(b.x - k.x, b.z - k.z) < k.r, id);
    assert.ok(k.inside(k.flag.x, k.flag.z) && k.innermost(k.flag.x, k.flag.z) && k.innermost(k.lord.x, k.lord.z)); assert.ok(!k.inside(...k.gateOut) && k.inside(...k.gateIn) && !k.innermost(...k.gateIn));
    assert.ok(k.guards.length >= 10 && k.guards.some(g => g.ring === 'inner')); for (const g of k.guards) assert.ok(k.inside(g.x, g.z) && k.innermost(g.x, g.z) === (g.ring === 'inner'), id);
    for (const w of k.walls) { assert.ok(w.keep && /^(outer|inner|tower)$/.test(w.kind)); for (const [x, z] of [[k.lord.x, k.lord.z], [k.flag.x, k.flag.z], ...k.guards.map(g => [g.x, g.z])]) assert.ok(boxDistance(w, x, z) > 1.2, id + ' in a wall'); }
    // shut doors shut: nobody gets from the road to the flag, nor from the yard to the hall
    const shut = outdoorSurface([], 2000, 2000, { radius: 0.4, boxes: [...k.walls, ...Object.values(k.doors)] }), noGate = outdoorSurface([], 2000, 2000, { radius: 0.4, boxes: [...k.walls, k.doors.inner] });
    const gets = (free, a, b) => { const p = pathTo(free, ...a, ...b, 0.2); return !p || !!p.length && Math.hypot(p.at(-1)[0] - b[0], p.at(-1)[1] - b[1]) < 1; };
    assert.ok(!gets(shut, k.gateOut, k.gateIn), id + ': round the gate'); assert.ok(gets(noGate, k.gateOut, k.gateIn), id); assert.ok(!gets(noGate, k.innerOut, [k.flag.x, k.flag.z]), id + ': round the inner door');
  }
});
test('the way in stands where the rules think it does', () => { const { x, z, rot } = buildZone('middling_wood').siegePortal; assert.deepEqual({ x, z, rot }, portalSpot()); assert.equal(buildZone('siege_depths').indoor, true); for (const id of SIEGE_ZONE_IDS) assert.ok(!ZONE_LAYOUT[id] && !W.ZONES.some(z => z.id === id)); });

for (const id of IDS) {
  const t0 = performance.now(), Z = buildZone(id), took = performance.now() - t0, S = Z.siege, K = S.keep, L = Z.land;
  test(id + ': its size, its places, quickly made', () => {
    assert.ok(took < 2500, took + ' ms'); assert.equal(Z.half, H); assert.equal(Z.name, SIEGE_ZONES.find(z => z.id === id).name); assert.ok(zoneAhead(id));
    assert.equal(Z.pois.length, SIEGE_POIS[id].length); assert.ok(Z.pois.length >= 10); assert.equal(new Set(Z.pois.map(p => p.id)).size, Z.pois.length);
    for (const p of Z.pois) { assert.ok(Math.hypot(p.x - K.x, p.z - K.z) > K.r + 60, p.name); assert.ok(p.spot && p.level[0] === 25); }
    const packs = Z.camps.length / ((2 * H) ** 2 / 1e6); assert.ok(packs > 90 && packs < 140, packs + ' packs per km²'); assert.ok(Z.nodes.length > 300 && Z.props.length > 300);
    const kinds = new Set(Z.camps.flatMap(c => c.members.map(m => m.def))); for (const k of kinds) { const d = W.MONSTER[k]; assert.ok(d && d.zone === id && !d.guard && !d.raider && !d.roams && d.rank !== 'boss', k); } assert.ok(kinds.size >= 8);
    for (const n of SIEGE_NPCS.filter(n => n.zone === id)) assert.ok(Z.npcs.some(q => q.id === n.id && q.x === n.x && q.z === n.z), n.id);
    for (const g of K.guards) assert.ok(W.MONSTER[g.def]?.guard, g.def); assert.ok(W.MONSTER[KEEPS[id].lord]); assert.ok(L.top > 20 && L.mesas.length > 80);
    assert.equal(!!S.lava, id === 'siege_broiler'); console.log(`    ${id}: ${took | 0} ms, ${Z.camps.length} packs, ${Z.nodes.length} nodes, ${Z.boxes.length} boxes, ${Z.blockers.length} blockers, highest ${Math.max(...L.mesas.map(m => L.at(m.x, m.z))) | 0} m`);
  });
  test(id + ': nothing stands on the keep\'s ground, in its walls or in its moat', () => {
    const bad = [], look = (what, x, z, r = 0) => { if (Math.hypot(x - K.x, z - K.z) < K.r + 4 + r) bad.push(`${what} ${x | 0}, ${z | 0}`); };
    for (const c of Z.camps) for (const m of c.members) { look('monster', m.x, m.z); assert.ok(fieldFree(Z, m.x, m.z, 0.3) || c.water, m.def); } for (const n of Z.nodes) look(n.kind, n.x, n.z); for (const p of Z.props) look(p.name, p.x, p.z, 1); for (const d of Z.decor) look(d.type, d.x, d.z);
    for (const l of Z.landmarks) look(l.model, l.x, l.z, 8); for (const p of Z.ponds) look('pond', p.x, p.z, p.r); for (const q of Z.rares) for (const [x, z] of q.spots) look('rare', x, z); for (const s of solidsOf(Z, standingIn(Z))) look('tree or rock', s.x, s.z, s.r || 0);
    for (const b of Z.boxes) if (!b.keep) { const moat = b.low && Math.abs(Math.hypot(b.x - K.x, b.z - K.z) - (K.moat ? (K.moat.r0 + K.moat.r1) / 2 : -99)) < 12; if (!moat) look(b.cliff ? 'cliff' : 'box', b.x, b.z); }
    assert.deepEqual(bad.slice(0, 10), []); for (const w of K.walls) assert.ok(Z.boxes.includes(w)); for (const d of Object.values(K.doors)) assert.ok(!Z.boxes.includes(d));
    for (const b of Z.boxes) assert.ok(b.hw ** 2 + b.hd ** 2 <= 576, 'a box too long for the server');
    if (K.moat) { const m = (K.moat.r0 + K.moat.r1) / 2; for (let a = 0; a < 6.28; a += 0.05) { const x = K.x + Math.cos(a) * m, z = K.z + Math.sin(a) * m, on = Z.water.bridges.some(b => WATER.deckDistance(b, x, z, 1) < 1.5); assert.ok(Z.water.depth(x, z) > 4); assert.ok(on || !fieldFree(Z, x, z), 'a gap in the moat'); } }
  });
  test(id + ': the ground is level under the keep, and one piece everywhere', () => {
    const y = L.at(K.x, K.z); for (const w of [...K.walls, ...Object.values(K.doors)]) assert.ok(Math.abs(L.at(w.x, w.z) - y) < 0.05, 'a wall on a slope'); assert.ok(K.moat ? y < 0.05 : y > 8, y);
    const at = b => { const c = Math.cos(b.rot), s = Math.sin(b.rot); return (x, z) => Math.abs((x - b.x) * c - (z - b.z) * s) <= b.hw && Math.abs((x - b.x) * s + (z - b.z) * c) <= b.hd; }, g = new Map(); for (const w of L.walls) { const r = Math.hypot(w.hw, w.hd) + 1, f = at(w); for (let i = Math.floor((w.x - r) / 16); i <= (w.x + r) / 16; i++) for (let j = Math.floor((w.z - r) / 16); j <= (w.z + r) / 16; j++) { const k = i * 4096 + j; g.get(k)?.push(f) || g.set(k, [f]); } }
    const wall = (x, z) => (g.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)) || []).some(f => f(x, z)); let steep = 0, n = 0; const bad = [];
    for (let x = 2 - H; x < H - 2; x += 1.7) for (let z = 2 - H; z < H - 2; z += 1.7) { const h = L.at(x, z); for (const [u, v] of [[x + 0.3, z], [x, z + 0.3]]) { const d = Math.abs(L.at(u, v) - h); if (d > STEP + 0.5 && !wall(x, z) && !wall(u, v)) bad.push([x, z, d]); else if (d < STEP && !wall(x, z)) { n++; if (d > 0.3 * 0.85) steep++; } } }
    assert.deepEqual(bad.slice(0, 5), []); assert.ok(steep / n < 0.004, 'too steep: ' + steep / n);
    for (const rv of Z.water.rivers) for (const [x, z] of rv.pts) assert.ok(L.at(x, z) < 0.05, 'a river uphill'); for (const l of Z.water.lakes) assert.ok(L.at(l.x, l.z) < 0.05 && L.at(l.x + l.r, l.z) < 0.05);
    for (let t = -H; t <= H; t += 8) for (const p of [[t, H - 1], [t, 1 - H], [H - 1, t], [1 - H, t]]) assert.ok(L.at(...p) < 0.05, 'the edge ' + p);
  });
  test(id + ': on foot from the arrival to the portal, every place, the gate, the flag and the lord; the warband and the big two on their rounds', () => {
    const free = fieldSurface(Z), all = flood(free, Z.arrive), miss = [], goal = (what, x, z, r) => { if (!all.by(x, z, r)) miss.push(`${what} ${x | 0}, ${z | 0}`); };
    goal('portal', S.portal.x, S.portal.z + 3, 1.5); for (const n of Z.npcs) goal(n.id, n.x, n.z, 2); for (const p of Z.pois) goal(p.name, ...p.spot, 2);
    goal('before the gate', ...K.gateOut); goal('yard', ...K.gateIn); goal('before the inner door', ...K.innerOut); goal('hall', ...K.innerIn); goal('flag', K.flag.x, K.flag.z); goal('lord', K.lord.x, K.lord.z); for (const g of K.guards) goal('guard', g.x, g.z);
    goal('warband', ...S.raid.spawn); for (const m of L.mesas) goal('hilltop', m.x, m.z, 9); let far = 0, lost = 0; for (const c of Z.camps) if (!c.water) for (const m of c.members) { far++; if (!all.by(m.x, m.z)) lost++; }
    assert.deepEqual(miss, []); assert.ok(lost / far < 0.01, `${lost} of ${far} monsters cut off`);
    const walk = (what, pts, r) => { const bad = []; steps(pts, 1, (x, z) => { if (!free(x, z) || !fieldFree(Z, x, z, r)) bad.push([x | 0, z | 0]); }); assert.deepEqual(bad.slice(0, 5), [], what); };
    assert.ok(S.raid.path.length > 15); walk('warband', [S.raid.spawn, ...S.raid.path], 0.8); assert.ok(Math.hypot(S.raid.path.at(-1)[0] - K.doors.gate.x, S.raid.path.at(-1)[1] - K.doors.gate.z) < 9, 'the path ends at the gate');
    assert.equal(S.bosses.length, 2); for (const b of S.bosses) { assert.ok(W.MONSTER[b.def]?.roams, b.def); walk(b.def, [...b.path, b.path[0]], 0.8); let l = 0; b.path.forEach((p, i) => { const q = b.path[(i + 1) % b.path.length], d = Math.hypot(p[0] - q[0], p[1] - q[1]); assert.ok(d < 25); l += d; assert.ok(Math.hypot(...p) > 200, 'too near the arrival'); }); assert.ok(l > 600, 'a short round'); }
  });
  test(id + ': always the same', () => {      // made again by another process
    const sum = `const { buildZone } = await import(${JSON.stringify(new URL('../js/zone.js', import.meta.url).href)}), { createHash } = await import('node:crypto'), z = buildZone('${id}'); process.stdout.write(createHash('sha1').update(JSON.stringify([z.camps, z.nodes, z.props, z.boxes, z.blockers, z.roads, z.siege])).digest('hex'));`;
    assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', sum]).toString(), createHash('sha1').update(JSON.stringify([Z.camps, Z.nodes, Z.props, Z.boxes, Z.blockers, Z.roads, Z.siege])).digest('hex'));
  });
}
