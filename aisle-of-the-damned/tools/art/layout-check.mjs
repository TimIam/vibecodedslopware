#!/usr/bin/env node
// Scenery layout check: in every zone, every camp, node, NPC, exit and dungeon door must be free of blockers and
// reachable on foot from the arrival point (fences, ponds and buildings must never wall anything off).
import * as Z from '../../js/zone.js';
import * as W from '../../js/world.js';
import { FISH_DEPTH } from '../../js/swim.js';
let bad = 0;
for (const z of W.ZONES) {
  const f = Z.buildZone(z.id), H = f.half, N = H * 2 + 1, seen = new Uint8Array(N * N);
  const free = (x, zz) => Z.fieldFree(f, x, zz, 0.45), id = (x, zz) => (Math.round(zz) + H) * N + Math.round(x) + H;
  const [sx, sz] = Z.arrivalPoint(f, null).map(Math.round), q = [[sx, sz]];
  seen[id(sx, sz)] = 1;
  while (q.length) { const [x, zz] = q.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, ZZ = zz + dz; if (Math.abs(X) > H || Math.abs(ZZ) > H || seen[id(X, ZZ)] || !free(X, ZZ)) continue; seen[id(X, ZZ)] = 1; q.push([X, ZZ]); } }
  const reach = (x, zz) => { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const X = Math.round(x) + dx, ZZ = Math.round(zz) + dz; if (Math.abs(X) <= H && Math.abs(ZZ) <= H && seen[id(X, ZZ)]) return true; } return false; };
  const chk = (x, zz, what) => { if (!Z.fieldFree(f, x, zz, 0.4)) { bad++; console.log('BLOCKED    ', z.id, what); } else if (!reach(x, zz)) { bad++; console.log('UNREACHABLE', z.id, what, x.toFixed(1), zz.toFixed(1)); } };
  for (const c of f.camps) for (const m of c.members) {
    if (!c.water) chk(m.x, m.z, 'camp ' + c.id);
    else if (!(f.water.depth(m.x, m.z) >= FISH_DEPTH)) { bad++; console.log('SHALLOW    ', z.id, 'camp', c.id, f.water.depth(m.x, m.z)); }      // what swims must have the water for it
  }
  for (const n of f.nodes) chk(n.x, n.z, n.id);
  for (const n of f.npcs) chk(n.x, n.z, 'npc ' + n.id);
  for (const e of f.exits) { chk(e.x, e.z, e.id); const p = Z.arrivalPoint(f, e.to); chk(p[0], p[1], 'arrival from ' + e.to); }
  for (const d of f.dungeons) chk(d.x, d.z, d.id);
}
console.log(bad ? `layout-check: ${bad} problems` : `layout-check: ${W.ZONES.length} zones ok`);
process.exit(bad ? 1 : 0);
