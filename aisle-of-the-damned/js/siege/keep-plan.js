// The four keeps, wall by wall (docs/SIEGE.md, KeepPlan). Pure: no DOM, no three, no zone (js/zone.js asks this file, never
// the other way round). Everything is a flat box as in js/zone.js: { x, z, hw, hd, rot }, local (lx, lz) at world
// (x + lx cos + lz sin, z - lx sin + lz cos). A keep is drawn here with its gate at the top of the page, looking along its own
// +z; `rot` turns it, and where it stands in its zone is PLACE below.
//
//   keepPlan(zoneId) -> KeepPlan or null        PLACE[zoneId]: { x, z, rot }        KEEP_CLEAR: metres round r where nothing grows or camps
//   besides the contract: plan.gateOut, plan.gateIn: [x, z] in front of the gate and behind it; plan.innerOut, plan.innerIn the same for
//   the inner door; plan.to(lx, lz) -> [x, z] in the world
import { KEEPS } from './data.js';

export const WALL_H = 9, TOWER_H = 14, INNER_H = 11, GATE = 4, INNER_DOOR = 2.5;      // heights; half the width of each doorway
export const KEEP_CLEAR = 16;
const THICK = 1.5, INNER_THICK = 1.1, TOWER = 3.8, LONG = 18;      // half thicknesses; half the longest box (the server takes hw² + hd² <= 576)

const facing = (x, z) => Math.atan2(-x, -z);      // the gate looks at the arrival camp
const at = (x, z, turn = 0) => ({ x, z, rot: facing(x, z) + turn });
export const PLACE = {
  siege_broiler: at(-430, -520, 0.25),
  siege_greens: at(560, -390, -0.2),
  siege_bestby: at(-610, 330, 0.2),
  siege_freezer: at(420, 600, -0.25),
};
// The plan of each, in its own metres. outer / inner: corners in order, the first two are the wall with the gate / door in its middle.
const ngon = (n, r, squash = 1, turn = 0) => Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 - Math.PI / n + i * 2 * Math.PI / n + turn; return [Math.cos(a) * r, Math.sin(a) * r * squash]; });
const rect = (w, z0, z1) => [[-w, z1], [w, z1], [w, z0], [-w, z0]];
const LOOK = {
  // eight sides in a ring of lava; one way over
  siege_broiler: { outer: ngon(8, 44), inner: ngon(4, 23).map(([x, z]) => [x, z - 9]), lord: [0, -17], flag: [0, -9], moat: [55, 66] },
  // a broad farmyard of a castle, a tower half way along every wall
  siege_greens: { outer: rect(43, -38, 38), inner: rect(17, -29, 3), lord: [0, -21], flag: [0, -12], mid: true },
  // long and narrow; its inner door is round the side, so whoever is through the gate has to walk the length of the yard
  siege_bestby: { outer: [[-26, 45], [26, 45], [36, 20], [36, -45], [-36, -45], [-36, 20]], inner: [[17, 6], [17, -30], [-17, -30], [-17, 6]], lord: [-9, -12], flag: [2, -12] },
  // six sides in a ring of black water; one way over
  siege_freezer: { outer: ngon(6, 45), inner: ngon(6, 20).map(([x, z]) => [x, z - 9]), lord: [0, -18], flag: [0, -9], moat: [56, 66] },
};

const made = new Map();
export function keepPlan(id) {
  if (!LOOK[id]) return null;
  if (!made.has(id)) made.set(id, draw(id, PLACE[id], LOOK[id]));
  return made.get(id);
}

function draw(id, P, L) {
  const c = Math.cos(P.rot), s = Math.sin(P.rot), to = (lx, lz) => [P.x + lx * c + lz * s, P.z - lx * s + lz * c], own = (x, z) => [(x - P.x) * c - (z - P.z) * s, (x - P.x) * s + (z - P.z) * c];
  const walls = [], flags = [], put = (lx, lz, hw, hd, turn, h, kind) => { const [x, z] = to(lx, lz); walls.push({ x, z, hw, hd, rot: P.rot + turn, h, kind, keep: true }); };
  // one ring of wall: a doorway in the middle of its first side, long sides in several boxes
  const ring = (pts, half, thick, h, kind) => {
    const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, mz = pts.reduce((a, p) => a + p[1], 0) / pts.length; let door = null;
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
      let nx = -uz, nz = ux; if (nx * (a[0] - mx) + nz * (a[1] - mz) < 0) { nx = -nx; nz = -nz; }      // out of the ring
      const turn = Math.atan2(nx, nz), piece = (t0, t1) => { const n = Math.ceil((t1 - t0) / (2 * LONG)); for (let k = 0; k < n; k++) { const u = t0 + (t1 - t0) * (k + 0.5) / n; put(a[0] + ux * u, a[1] + uz * u, (t1 - t0) / n / 2 + (n > 1 ? 0.05 : 0), thick, turn, h, kind); } };
      if (i) return piece(0, l);
      piece(0, l / 2 - half); piece(l / 2 + half, l);
      const [x, z] = to(a[0] + ux * l / 2, a[1] + uz * l / 2), wx = nx * c + nz * s, wz = -nx * s + nz * c;
      door = { box: { x, z, hw: half, hd: thick * 0.7, rot: P.rot + turn, h: h - 2 }, out: d => [x + wx * d, z + wz * d], lx: a[0] + ux * l / 2, lz: a[1] + uz * l / 2, ux, uz };
    });
    return door;
  };
  const gate = ring(L.outer, GATE, THICK, WALL_H, 'outer'), inner = ring(L.inner, INNER_DOOR, INNER_THICK, INNER_H, 'inner');
  const tower = (lx, lz, turn, h = TOWER_H, hw = TOWER) => { put(lx, lz, hw, hw, turn, h, 'tower'); const [x, z] = to(lx, lz); flags.push({ x, z, h }); };
  for (const [lx, lz] of L.outer) tower(lx, lz, Math.atan2(lx, lz));
  for (const side of [-1, 1]) tower(gate.lx + gate.ux * side * (GATE + 3), gate.lz + gate.uz * side * (GATE + 3), 0, TOWER_H + 2, 3);      // either side of the gate
  if (L.mid) L.outer.forEach((a, i) => { if (i) { const b = L.outer[(i + 1) % L.outer.length]; tower((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, TOWER_H - 1, 3.2); } });
  const [fx, fz] = to(...L.flag), [lx, lz] = to(...L.lord);
  const within = (pts, x, z) => { const [u, v] = own(x, z); let on = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, az] = pts[i], [bx, bz] = pts[j]; if (az > v !== bz > v && u < (bx - ax) * (v - az) / (bz - az) + ax) on = !on; } return on; };
  const reach = Math.max(...L.outer.map(p => Math.hypot(...p))) + TOWER * 1.42;
  let moat = null;
  if (L.moat) {
    const [r0, r1] = L.moat, m = (r0 + r1) / 2, [x, z] = to(0, m);
    moat = { r0, r1, bridges: [{ x, z, len: r1 - r0 + 3, w: 7, rot: P.rot }] };      // len runs along its own z, from the gate outwards
  }
  // defenders: four behind the gate, the rest spread about the yard; the best in the hall
  const guards = [], G = `siege_guard_${KEEPS[id].lord.replace('siege_lord_', '')}`;
  const stand = (x, z, ring) => { if (walls.every(w => boxGap(w, x, z) > 1.4)) guards.push({ def: G, x, z, ring }); };
  const [gx, gz] = [gate.lx, gate.lz];
  for (const [dx, dz] of [[-6, -11], [6, -11], [-13, -17], [13, -17]]) stand(...to(gx + dx, gz + dz), 'yard');
  for (const [dx, dz] of [[-4, 6], [4, 6]]) stand(...inner.out(dz).map((v, i) => v + (i ? -Math.sin(inner.box.rot) : Math.cos(inner.box.rot)) * dx), 'yard');
  for (const k of [-1, 1]) for (const v of [-4, -24]) stand(...to(k * 29, v), 'yard');
  for (const [dx, dz] of [[-7, 2], [7, 2], [-6, -6], [6, -6]]) { const [x, z] = to(L.flag[0] + dx, L.flag[1] + dz); if (Math.hypot(x - lx, z - lz) > 5) stand(x, z, 'inner'); }
  return { id, x: P.x, z: P.z, rot: P.rot, r: moat ? moat.r1 + 2 : reach, walls, doors: { gate: gate.box, inner: inner.box }, moat,
    lord: { x: lx, z: lz }, flag: { x: fx, z: fz }, flags, guards, inside: (x, z) => within(L.outer, x, z), innermost: (x, z) => within(L.inner, x, z),
    gateOut: gate.out(moat ? moat.r1 - gate.lz + 6 : 12), gateIn: gate.out(-7), innerOut: inner.out(5), innerIn: inner.out(-4.5), to };
}
const boxGap = (b, x, z) => { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; return Math.hypot(Math.max(0, Math.abs(c * dx - s * dz) - b.hw), Math.max(0, Math.abs(s * dx + c * dz) - b.hd)); };
