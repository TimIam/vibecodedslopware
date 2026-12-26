// What stands on the hills makes sense there (js/stand.js, js/solids.js, docs/TERRAIN.md): fields and parking bays on level
// ground with nothing in them, roads cut level into a hillside, nothing hanging in the air.   node --test tools/stand.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZone } from '../js/zone.js';
import { groundPlan } from '../js/solids.js';
import { standingIn } from '../js/game.js';
import { LAND } from '../js/land-data.js';
import { levelOver, fall, footOf, standOn, FIELD_FALL, UPRIGHT } from '../js/stand.js';

const zones = Object.keys(LAND).map(id => buildZone(id)), plan = z => groundPlan(z, standingIn(z)), at = (z, o) => `${z.id} ${o.name || ''} ${o.x.toFixed(0)}, ${o.z.toFixed(0)}`;
const bay = l => ({ x: l.x, z: l.z, w: l.n * 2.6, d: 5.2, rot: l.rot });
const inside = (f, x, z, pad = 0) => { const dx = Math.abs(x - f.x), dz = Math.abs(z - f.z); return (f.rot ? dz : dx) < f.w / 2 + pad && (f.rot ? dx : dz) < f.d / 2 + pad; };

test('crop fields and parking bays lie on level, dry ground, and there are still plenty', () => {
  assert.equal(zones.length, 30); let rows = 0, lots = 0;
  for (const z of zones) { const P = plan(z); rows += P.rows.length; lots += P.lots.length;
    for (const f of [...P.rows, ...P.lots.map(bay)]) { assert.ok(levelOver(z.land, f, 0) <= FIELD_FALL, at(z, f)); assert.ok(!z.land.edges.some(e => e.ha + e.hb > 0.5 && inside(f, (e.ax + e.bx) / 2, (e.az + e.bz) / 2)), at(z, f)); if (z.water) assert.ok(z.water.depth(f.x, f.z) < 0, at(z, f)); } }
  assert.ok(rows > 1000, rows + ' fields'); assert.ok(lots > 3000, lots + ' lots');
});
test('no tree, rock, building, road or dressing in a crop field, but the sheaves cut there', () => {
  for (const z of zones) { const P = plan(z); if (!P.rows.length) continue;
    const things = [...P.trees, ...P.rocks, ...P.clutter.filter(c => c.name !== 'wheat_sheaf'), ...z.props, ...z.nodes.filter(n => n.kind === 'tree' || n.kind === 'fruit'), ...z.roads.flatMap(r => r.pts.map(([x, z]) => ({ name: 'road', x, z })))];
    for (const o of things) assert.ok(!P.rows.some(f => inside(f, o.x, o.z)), 'in a field: ' + at(z, o)); }
});
test('a road is level from side to side (where two fork on a slope they lean to each other a little)', () => {
  for (const z of zones) for (const rd of z.roads) for (let i = 1; i + 1 < rd.pts.length; i++) {
    const [x, y] = rd.pts[i], [ax, az] = rd.pts[i - 1], [bx, bz] = rd.pts[i + 1], l = Math.hypot(bx - ax, bz - az), u = -(bz - az) / l * rd.w / 2, v = (bx - ax) / l * rd.w / 2;
    assert.ok(Math.abs(z.land.at(x + u, y + v) - z.land.at(x - u, y - v)) < (z.roads.some(o => o !== rd && o.pts.some(p => Math.hypot(p[0] - x, p[1] - y) < 9)) ? 0.9 : 0.35), `${z.id} road ${x.toFixed(0)}, ${y.toFixed(0)}`); }
});
test('nothing hangs in the air: the loose lies along its slope, the upright is let into it', () => {
  for (const z of zones) { const P = plan(z), L = z.land;
    for (const o of [...z.props.filter(p => p.y === undefined), ...P.clutter, ...P.rocks, ...P.trees]) {
      const r = footOf(o.name, o.s), s = standOn(L, o.name, o.x, o.z, o.rot, o.s); if (UPRIGHT.test(o.name)) assert.ok(!s.tilt && !s.tiltZ, at(z, o));
      // the underside, as the scenery turns it: YXZ
      const [ca, sa, cb, sb, cr, sr] = [Math.cos(s.tilt), Math.sin(s.tilt), Math.cos(s.tiltZ), Math.sin(s.tiltZ), Math.cos(o.rot || 0), Math.sin(o.rot || 0)]; let hang = 0;
      for (let k = 0; k < 8; k++) { const lx = Math.cos(k * 0.785) * r, lz = Math.sin(k * 0.785) * r, x1 = lx * cb, y1 = lx * sb, y2 = y1 * ca - lz * sa, z2 = y1 * sa + lz * ca, x = x1 * cr + z2 * sr, zz = z2 * cr - x1 * sr; hang = Math.max(hang, s.y + y2 - L.at(o.x + x, o.z + zz)); }
      assert.ok(hang < 0.45, `${hang.toFixed(2)} m in the air: ${at(z, o)}`); } }
});
test('water, bridges, people and ways out are on level ground; dressing is never on a steep bank', () => {
  for (const z of zones) { const L = z.land;
    for (const b of z.water?.bridges || []) assert.ok(fall(L, b.x, b.z, b.len / 2) < 0.2, at(z, b)); for (const p of z.ponds) assert.ok(fall(L, p.x, p.z, p.r * 1.3) < 0.1, at(z, p));
    for (const n of z.npcs) assert.ok(fall(L, n.x, n.z, 1) < 0.2, at(z, n)); for (const e of z.exits) assert.ok(fall(L, e.x, e.z, 5) < 0.2, at(z, e));
    for (const c of plan(z).clutter) assert.ok(fall(L, c.x, c.z, 1) < 0.8, at(z, c)); }
});
