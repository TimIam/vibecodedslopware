// Where two tiles of the ground meet, each builds its own piece of a cliff: both must end on the very same points, or there is a
// hole in the rock. All zones, or those named:   node tools/cliff-seams.mjs [zone ...]
import { open } from './cam-page.mjs';
const c = await open({ level: 12, query: '&frozen' }), want = process.argv.slice(2), from = process.env.CLIFFS || 'scenery-cliffs.js';
const r = await c.p.evaluate(async ([want, from]) => {
  const at = f => new URL('js/' + f, location.href).href, [{ LAND }, { landOf }, { cliffMeshes }, { CHUNK }, { buildZone }] = await Promise.all(['land-data.js', 'land.js', from, 'scale.js', 'zone.js'].map(f => import(at(f))));
  const out = { zones: 0, seams: 0, bad: 0, worst: 0, where: [] };
  for (const id of want.length ? want : Object.keys(LAND)) {
    const L = landOf(id), theme = buildZone(id).theme, made = new Map(); out.zones++;
    const key = e => Math.floor((e.ax + e.bx) / 2 / CHUNK) + ',' + Math.floor((e.az + e.bz) / 2 / CHUNK);
    const mesh = k => { if (!made.has(k)) { const [i, j] = k.split(',').map(Number), M = cliffMeshes(L, theme, { key: k, x0: i * CHUNK, z0: j * CHUNK, mat: null }); made.set(k, M[0].geometry.attributes.position.array); } return made.get(k); };
    for (let k = 1; k < L.edges.length; k++) {
      const a = L.edges[k - 1], b = L.edges[k]; if (a.mesa !== b.mesa || Math.hypot(a.bx - b.ax, a.bz - b.az) > 1e-6 || key(a) === key(b) || b.ha < 0.3) continue;
      out.seams++; const n = [a.nx + b.nx, a.nz + b.nz], m = Math.hypot(...n); n[0] /= m; n[1] /= m;
      const ends = [key(a), key(b)].map(t => { const P = mesh(t), have = []; for (let i = 0; i < P.length; i += 3) { const x = P[i] - b.ax, z = P[i + 2] - b.az, d = x * n[0] + z * n[1]; if (Math.abs(d) < 1.6 && Math.abs(x * n[1] - z * n[0]) < 2e-3) have.push([d, P[i + 1]]); } return have; });
      const y0 = L.at(b.ax + n[0] * 1.3, b.az + n[1] * 1.3), y1 = L.at(b.ax - n[0] * 0.7, b.az - n[1] * 0.7); let gap = 0;
      for (const [A, B] of [ends, [ends[1], ends[0]]]) for (const [d, y] of A) if (y > y0 + 0.05 && y < y1 - 0.4) gap = Math.max(gap, Math.min(9, ...B.map(q => Math.hypot(q[0] - d, q[1] - y))));
      if (!ends[0].length || !ends[1].length) gap = 9;
      if (gap > 0.01) { out.bad++; out.worst = Math.max(out.worst, gap); if (out.where.length < 8) out.where.push(`${id} ${b.ax.toFixed(0)},${b.az.toFixed(0)} ${gap.toFixed(2)} m`); }
    }
  }
  return out;
}, [want, from]);
await c.close(); console.log(`${r.seams} seams in ${r.zones} zones, ${r.bad} open${r.bad ? `, the widest ${r.worst.toFixed(2)} m` : ''}`); for (const w of r.where) console.log('  BAD', w);
process.exitCode = r.bad || !r.seams ? 1 : 0;
