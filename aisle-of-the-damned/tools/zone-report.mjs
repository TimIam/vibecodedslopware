#!/usr/bin/env node
// Zone report: for every field zone, its size, camps, how levels rise with distance from the plaza, gathering
// nodes, named places, road length and generation time, and a top-down SVG map of the layout in
// docs/art/zones/<zone>.svg (gitignored) to eyeball for clumps and gaps.
//   node aisle-of-the-damned/tools/zone-report.mjs [zone ...] [--no-svg] [--quiet]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as W from '../js/world.js';
import { lakeRadius } from '../js/water.js';

const args = process.argv.slice(2), only = args.filter(a => !a.startsWith('--'));
const svg = !args.includes('--no-svg'), quiet = args.includes('--quiet');
const t0 = performance.now();
const Z = await import('../js/zone.js');
const importMs = performance.now() - t0;
const dir = fileURLToPath(new URL('../docs/art/zones/', import.meta.url));
if (svg) fs.mkdirSync(dir, { recursive: true });

const ids = only.length ? only : W.ZONES.map(z => z.id);
const rows = [];
let worst = 0;
for (const id of ids) {
  const a = performance.now(), f = Z.buildZone(id), ms = performance.now() - a;
  worst = Math.max(worst, ms);
  const H = f.half, km2 = (2 * H) ** 2 / 1e6;
  const members = f.camps.flatMap(c => c.members.map(m => ({ ...m, champion: c.champion, d: Math.hypot(c.x, c.z) })));
  const rings = [0, 200, 350, 500, 1e9], spread = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const ms2 = members.filter(m => !m.champion && m.d >= rings[i] && m.d < rings[i + 1]);
    spread.push(ms2.length ? (ms2.reduce((s, m) => s + m.level, 0) / ms2.length).toFixed(1) : '-');
  }
  const roadLen = f.roads.filter(r => r.pts.length > 2).reduce((s, r) => { for (let i = 1; i < r.pts.length; i++) s += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]); return s; }, 0);
  const maxGap = f.roads.filter(r => r.pts.length > 2).reduce((g, r) => { for (let i = 1; i < r.pts.length; i++) g = Math.max(g, Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1])); return g; }, 0);
  rows.push({ id, ms, km2, camps: f.camps.length, champions: f.camps.filter(c => c.champion).length, nodes: f.nodes.length, pois: f.pois.length, roadLen, maxGap, spread, f });
  if (!quiet) {
    console.log(`\n${f.name} (${id}) levels ${f.levels.join('-')}${f.cityR ? `, capital (city r ${f.cityR})` : ''}: ${(2 * H)} m square (${km2.toFixed(2)} km²), built in ${ms.toFixed(1)} ms`);
    console.log(`  camps ${f.camps.length} (${(f.camps.length / km2).toFixed(0)}/km², ${rows.at(-1).champions} champions), monsters ${members.length}, nodes ${f.nodes.length} (${(f.nodes.length / km2).toFixed(0)}/km²), blockers ${f.blockers.length}, boxes ${f.boxes.length}, props ${f.props.length}`);
    console.log(`  mean level by distance from the plaza  <200: ${spread[0]}  200-350: ${spread[1]}  350-500: ${spread[2]}  500+: ${spread[3]}`);
    console.log(`  roads ${f.roads.length} (${(roadLen / 1000).toFixed(2)} km, widest point gap ${maxGap.toFixed(1)} m), exits ${f.exits.length}, dungeons ${f.dungeons.map(d => d.dungeon).join(', ') || '-'}, world bosses ${f.worldBosses.map(w => w.id).join(', ') || '-'}`);
    for (const p of f.pois) console.log(`    ${p.name.padEnd(30)} ${p.kind.padEnd(10)} at ${p.x.toFixed(0).padStart(5)},${p.z.toFixed(0).padStart(5)}  levels ${p.level.join('-')}${p.dungeon ? '  dungeon ' + p.dungeon : ''}`);
  }
  if (svg) fs.writeFileSync(dir + id + '.svg', mapSvg(f));
}
const all = rows.reduce((s, r) => s + r.ms, 0);
console.log(`\n${rows.length} zones, ${all.toFixed(0)} ms in all (zone.js import ${importMs.toFixed(0)} ms), slowest ${worst.toFixed(1)} ms; camps ${Math.min(...rows.map(r => r.camps))}-${Math.max(...rows.map(r => r.camps))}, nodes ${Math.min(...rows.map(r => r.nodes))}-${Math.max(...rows.map(r => r.nodes))}, places ${Math.min(...rows.map(r => r.pois))}-${Math.max(...rows.map(r => r.pois))}${svg ? `; maps in ${dir}` : ''}`);

function mapSvg(f) {
  const H = f.half, S = 900 / (2 * H), P = v => ((v + H) * S).toFixed(1), R = v => (v * S).toFixed(2);
  const [lo, hi] = f.levels, lvColor = L => { const t = hi > lo ? (L - lo) / (hi - lo) : 0; return `hsl(${(120 - 120 * t).toFixed(0)},85%,${(45 - 5 * t).toFixed(0)}%)`; };
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 900" width="900" height="900" font-family="sans-serif">`,
    `<rect width="900" height="900" fill="${f.ground}"/>`, `<rect width="900" height="900" fill="#000" opacity="0.18"/>`];
  if (f.cityR) o.push(`<circle cx="${P(0)}" cy="${P(0)}" r="${R(f.cityR)}" fill="#d8c8a0" opacity="0.5" stroke="#5a4a30" stroke-width="2"/>`);
  o.push(`<circle cx="${P(0)}" cy="${P(0)}" r="${R(Z.PLAZA_R)}" fill="#e8dcc0" stroke="#7a6a50"/>`);
  for (const b of f.bays) o.push(`<circle cx="${P(b.x)}" cy="${P(b.z)}" r="${R(b.r)}" fill="#4a7ab0"/>`);
  for (const p of f.ponds) o.push(`<circle cx="${P(p.x)}" cy="${P(p.z)}" r="${R(p.r)}" fill="#4a8ac0"/>`);
  if (f.water) {
    for (const rv of f.water.rivers) { const side = k => rv.pts.map((p, i) => { const a = rv.pts[Math.max(0, i - 1)], b = rv.pts[Math.min(rv.pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return P(p[0] - (b[1] - a[1]) / l * p[2] * k) + ',' + P(p[1] + (b[0] - a[0]) / l * p[2] * k); }); o.push(`<polygon points="${[...side(1), ...side(-1).reverse()].join(' ')}" fill="#3f86c8"/>`); }
    for (const l of f.water.lakes) o.push(`<polygon points="${Array.from({ length: 48 }, (_, i) => { const a = i / 48 * Math.PI * 2, R = lakeRadius(l, a); return P(l.x + Math.cos(a) * R) + ',' + P(l.z + Math.sin(a) * R); }).join(' ')}" fill="#3f86c8"/>`);
  }
  for (const p of f.pois) o.push(`<circle cx="${P(p.x)}" cy="${P(p.z)}" r="${R(p.r)}" fill="#fff" opacity="0.12" stroke="#fff" stroke-dasharray="3 3"/>`);
  for (const rd of f.roads) o.push(`<polyline points="${rd.pts.map(([x, z]) => P(x) + ',' + P(z)).join(' ')}" fill="none" stroke="${rd.kind === 'path' ? '#c8b088' : '#e0cca0'}" stroke-width="${Math.max(1, rd.w * S).toFixed(1)}" stroke-linejoin="round" opacity="0.95"/>`);
  for (const b of f.water?.bridges || []) o.push(`<line x1="${P(b.x - b.ux * b.len / 2)}" y1="${P(b.z - b.uz * b.len / 2)}" x2="${P(b.x + b.ux * b.len / 2)}" y2="${P(b.z + b.uz * b.len / 2)}" stroke="${b.kind === 'foot' ? '#ffd070' : '#ff8030'}" stroke-width="${R(b.w + 2)}"/>`);
  if (f.cityLayout) for (const st of f.cityLayout.streets) o.push(`<polyline points="${st.pts.map(([x, z]) => P(x) + ',' + P(z)).join(' ')}" fill="none" stroke="#bfae88" stroke-width="${(st.w * S).toFixed(1)}"/>`);
  for (const d of f.decor) o.push(d.type === 'tree' ? `<circle cx="${P(d.x)}" cy="${P(d.z)}" r="${R(1.6 * d.s)}" fill="#2f5a2a" opacity="0.7"/>` : `<circle cx="${P(d.x)}" cy="${P(d.z)}" r="${R(1.1 * d.s)}" fill="#777"/>`);
  for (const b of f.boxes) if (!b.low) o.push(`<rect x="${R(-b.hw)}" y="${R(-b.hd)}" width="${R(2 * b.hw)}" height="${R(2 * b.hd)}" fill="#8a6a4a" transform="translate(${P(b.x)},${P(b.z)}) rotate(${(-(b.rot || 0) * 180 / Math.PI).toFixed(1)})"/>`);
  for (const b of f.blockers) if (!b.low) o.push(`<circle cx="${P(b.x)}" cy="${P(b.z)}" r="${Math.max(0.6, b.r * S).toFixed(2)}" fill="#3a3530" opacity="0.8"/>`);
  for (const l of f.landmarks) o.push(`<rect x="${(+P(l.x) - 4)}" y="${(+P(l.z) - 4)}" width="8" height="8" fill="#a05030" stroke="#000" stroke-width="0.5"/>`);
  for (const n of f.nodes) o.push(`<rect x="${(+P(n.x) - 1.6).toFixed(1)}" y="${(+P(n.z) - 1.6).toFixed(1)}" width="3.2" height="3.2" fill="${({ herb: '#9f6', ore: '#cde', mushroom: '#c8f', tree: '#a62', crop: '#fe4', fruit: '#f64' })[n.kind]}" stroke="#000" stroke-width="0.4"/>`);
  for (const c of f.camps) {
    const L = Math.max(...c.members.map(m => m.level));
    if (c.champion) o.push(`<polygon points="${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => { const rr = k % 2 ? 3 : 7, a = k * Math.PI / 5 - Math.PI / 2; return (+P(c.x) + Math.cos(a) * rr).toFixed(1) + ',' + (+P(c.z) + Math.sin(a) * rr).toFixed(1); }).join(' ')}" fill="${lvColor(L)}" stroke="#000"/>`);
    else o.push(`<circle cx="${P(c.x)}" cy="${P(c.z)}" r="${(2.2 + c.members.length * 0.7).toFixed(1)}" fill="${lvColor(L)}" stroke="#000" stroke-width="0.6"><title>${c.members.map(m => m.def + ' ' + m.level).join(', ')}</title></circle>`);
  }
  for (const n of f.npcs) o.push(`<circle cx="${P(n.x)}" cy="${P(n.z)}" r="1.8" fill="#ff0"/>`);
  if (f.twoRocks) { const t = f.twoRocks; o.push(`<circle cx="${P(t.center[0])}" cy="${P(t.center[1])}" r="${R(t.radius)}" fill="none" stroke="#ffb040" stroke-width="2"/><line x1="${P(t.rock[0])}" y1="${P(t.rock[1])}" x2="${P(t.otherRock[0])}" y2="${P(t.otherRock[1])}" stroke="#ffb040" stroke-width="3"/>`); }
  for (const d of f.dungeons) o.push(`<rect x="${+P(d.x) - 6}" y="${+P(d.z) - 6}" width="12" height="12" fill="#8040c0" stroke="#fff"/><text x="${+P(d.x) + 9}" y="${+P(d.z) + 4}" font-size="11" fill="#e0c0ff">${W.DUNGEON[d.dungeon].name}</text>`);
  for (const w of f.worldBosses) o.push(`<circle cx="${P(w.x)}" cy="${P(w.z)}" r="8" fill="none" stroke="#f00" stroke-width="2.5"/><text x="${+P(w.x) + 10}" y="${+P(w.z)}" font-size="10" fill="#f88">${w.id}</text>`);
  for (const e of f.exits) o.push(`<circle cx="${P(e.x)}" cy="${P(e.z)}" r="6" fill="#fff" stroke="#000"/><text x="${Math.min(800, Math.max(4, +P(e.x) - 40))}" y="${Math.min(892, Math.max(12, +P(e.z) + (e.z > 0 ? -10 : 18)))}" font-size="10" fill="#fff" stroke="#000" stroke-width="0.25">${e.to}</text>`);
  for (const g of f.cityGates || []) o.push(`<rect x="${+P(g.x) - 3}" y="${+P(g.z) - 3}" width="6" height="6" fill="#fff"/>`);
  for (const p of f.pois) o.push(`<text x="${P(p.x)}" y="${+P(p.z) - R(p.r) - 3}" font-size="12" text-anchor="middle" fill="#fff" stroke="#000" stroke-width="0.35" font-weight="bold">${p.name.replace(/&/g, '&amp;')} (${p.level.join('-')})</text>`);
  o.push(`<text x="8" y="18" font-size="15" fill="#fff" stroke="#000" stroke-width="0.4" font-weight="bold">${f.name.replace(/&/g, '&amp;')} ${f.levels.join('-')} · ${f.camps.length} camps · ${f.nodes.length} nodes · green low, red high</text></svg>`);
  return o.join('\n');
}
