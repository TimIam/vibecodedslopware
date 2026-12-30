#!/usr/bin/env node
// Does everything stand on the ground? The real game in a headless Chrome: in every zone (its capital too) and in Brindlemarket
// each building, landmark, stall, prop, tree, rock and dungeon door is measured as it is drawn, in the middle of a picture,
// when js/land-view.js has put everything on its hill. The lowest part of its shape is held against the drawn ground under it.
//   node tools/ground-check.mjs [--part 1/6] [--zones a,b] [--pages 3] [--all] [--json out.json]        exit 1 when something floats, is sunk or stands in a building
// A part takes about a minute on a quiet machine; the parts do not depend on each other. --all lists more than the worst of a kind.
import fs from 'node:fs';
import { open } from './cam-page.mjs';
import { ZONES } from '../js/world.js';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
let places = opt('zones') ? opt('zones').split(',') : ['town', ...ZONES.map(z => z.id)];
if (opt('part')) { const [i, n] = opt('part').split('/').map(Number); places = places.filter((_, k) => k % n === i - 1); }

// metres: FLOAT nothing of it touches the ground; HANG a side of its base is this far up, as it is on a steep bank (HOUSE: of a building); SUNK deeper than js/stand.js lets anything into a slope, and a third of it is gone
const TOL = { FLOAT: 0.15, HANG: 0.8, HOUSE: 0.2, SUNK: 1.05 };
// Meant to hang, float, fly or lie in the water, by the name of the model or the thing.
const EXCEPT = [
  [/^(lilypad|reeds|rowboat|buoy|gull|crab|net_rack|person mon_w_|bld_ferry_dock|wreck|coral)/, 'in or on the water'],
  [/^city (\?$|street\/(lights|laundry|aisle|bunting|canopy|sign)|walls\/(gate|para|rail))/, 'strung over a street, or the arch of a gate'],
  [/^(grass|tuft|flowers|pebbles|shells|leaves|fern|litter)/, 'small plants and litter: nobody sees a hand\'s breadth'],
];
// Looked at and left as they are: somebody has to decide (they are listed, and are no failure).
const LEFT = [['town', 'city lamp_post', 169.7, -59.5], ['tinker_terraces', 'city hedge', 34.5, -49.3], ['thornback_mesa', 'node_herb', -50.1, 191.7]];
const left = (place, o) => LEFT.some(([p, n, x, z]) => p === place && n === o.name && Math.hypot(o.x - x, o.z - z) < 1);
const except = n => EXCEPT.find(([rx]) => rx.test(n));

async function measure({ place, TOL }) {
  const A = window.__ad, G = A.G, S = () => A.env.S, wait = ms => new Promise(r => setTimeout(r, ms)), out = [], seen = new Set(), counts = {}, houses = [], stood = [];
  if (place === 'town') A.teleport('town'); else A.teleport('field', { zone: place }); A.freeze(true); A.closeModals(); A.render();
  let scene = S().group; while (scene.parent) scene = scene.parent;
  const V = scene.position.constructor, M4 = scene.matrixWorld.constructor, v = new V(), m = new M4(), shapes = new Map();
  // the foot of a model: the points of its lowest 30 cm, one for each 20 cm, and how tall it is; box: what stands between knee and head
  function shapeOf(key, parts) {
    let q = shapes.get(key); if (q) return q; let lo = 1e9, hi = -1e9; const all = [];
    for (const { geo, mat, from = 0, count = Infinity } of parts) { const p = geo.attributes.position, idx = geo.index, n = Math.min(count, (idx ? idx.count : p.count) - from); for (let i = 0; i < n; i++) { const k = idx ? idx.getX(from + i) : from + i; v.fromBufferAttribute(p, k); if (mat) v.applyMatrix4(mat); all.push(v.x, v.y, v.z); if (v.y < lo) lo = v.y; if (v.y > hi) hi = v.y; } }
    const foot = new Map(), box = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < all.length; i += 3) { const [x, y, z] = [all[i], all[i + 1], all[i + 2]]; if (y < lo + 0.3) { const k = Math.round(x * 5) + ',' + Math.round(z * 5), o = foot.get(k); if (!o || y < o[1]) foot.set(k, [x, y, z]); } if (y > lo + 0.2 && y < lo + 1.8) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], z); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], z); } }
    let f = [...foot.values()]; if (f.length > 60) f = f.filter((_, i) => i % Math.ceil(f.length / 60) === 0); const seg = []; if (/bld_|town_|dun_ent/.test(key)) for (let i = 0; i < all.length; i += 9) for (const y of [lo + 0.9, lo + 1.2]) { const P = []; for (let a = 0; a < 3; a++) { const A = i + a * 3, B = i + (a + 1) % 3 * 3, p = all[A + 1] - y, w = all[B + 1] - y; if (p * w < 0) { const k = p / (p - w); P.push(all[A] + (all[B] - all[A]) * k, all[A + 2] + (all[B + 2] - all[A + 2]) * k); } } if (P.length === 4) seg.push(P); }
    shapes.set(key, q = { foot: f, lo, tall: hi - lo, box, seg }); return q;
  }
  const { WATER_Y } = await import('/aisle-of-the-damned/js/scenery-ground.js'), LEAST = /^(grass|tuft|flowers|pebbles|shells|leaves|fern|litter)/, had = new Set(), H = G.zone ? G.zone.half : 300;
  const ground = (x, z) => Math.max(WATER_Y, S().ctx.heightAt(x, z));      // what lies in the sea lies on the water
  function judge(name, key, parts, mat) {
    { const x = mat.elements[12], z = mat.elements[14], id = name + x.toFixed(2) + ',' + z.toFixed(2); if (Math.max(Math.abs(x), Math.abs(z)) > H + 2 || had.has(id)) return; had.add(id); }      // (the woods and hills outside the border are scenery nobody can walk to)
    const q = shapeOf(key, parts); if (!q.foot.length) return; const e = mat.elements, x = e[12], z = e[14], tall = q.tall * Math.hypot(e[4], e[5], e[6]); if (tall < 1e-3) return;
    const trunk = /tree_/.test(name); let gap = 1e9, hang = -1e9, deep = 1e9; for (const [a, b, c] of q.foot) { v.set(a, b, c).applyMatrix4(mat); const d = v.y - ground(v.x, v.z); if (d < gap) gap = d; if (d > hang && !(trunk && Math.hypot(a, c) > 0.7)) hang = d; } deep = S().ctx.heightAt(x, z) - e[13];      // (a model's own zero is where it wants the ground: half a cogwheel is made to be buried)
    counts[name] = (counts[name] || 0) + 1; const at = { name, x: +x.toFixed(1), z: +z.toFixed(1), land: +(G.zone?.land?.at(x, z) || 0).toFixed(2), tall: +tall.toFixed(1) };
    if (gap > TOL.FLOAT) out.push({ ...at, what: 'floats', by: +gap.toFixed(2) }); else if (hang > (/^(bld_|town_|dun_|crypt)/.test(name) ? TOL.HOUSE : TOL.HANG * (Math.max(Math.abs(x), Math.abs(z)) > H ? 1.7 : 1)) + 0.3) out.push({ ...at, what: 'hangs', by: +(hang - 0.3).toFixed(2) }); else if (deep > Math.max(TOL.SUNK, tall / 3)) out.push({ ...at, what: 'sunk', by: +deep.toFixed(2) });
    if (/^(bld_|town_(store|smithy|guildhall)|dun_entrance)/.test(name)) houses.push({ ...at, inv: mat.clone().invert(), box: q.box, seg: q.seg }); else stood.push({ ...at, wx: x, wz: z, wy: e[13] });
  }
  function look() {
    const top = [...scene.children, ...S().group.children, ...(scene.getObjectByName('wild')?.children || [])];
    for (const o of top) {
      if (seen.has(o) || !o.visible || o.isLight || !o.position.x && !o.position.z) continue; const name = o.userData.model || o.name || o.children[0]?.userData?.model || '?'; const parts = []; o.updateWorldMatrix(true, true); const inv = o.matrixWorld.clone().invert(); let skin = false;
      o.traverse(c => { if (c.isSkinnedMesh) skin = true; if (c.isMesh && c.visible && !c.isInstancedMesh && !c.isBatchedMesh && c.name !== 'shadow' && c.name !== 'simple' && !/Ring|Circle|Plane/.test(c.geometry.type) && c.geometry.attributes.position?.count > 8) parts.push({ geo: c.geometry, mat: inv.clone().multiply(c.matrixWorld) }); });
      if (!parts.length && !skin) continue; seen.add(o);
      if (skin) { counts.people = (counts.people || 0) + 1; const e = o.matrixWorld.elements, d = e[13] - Math.max(0, ground(e[12], e[14])); if (d > TOL.FLOAT || d < -TOL.SUNK) out.push({ name: 'person ' + name, x: +e[12].toFixed(1), z: +e[14].toFixed(1), land: 0, what: d > 0 ? 'floats' : 'sunk', by: +Math.abs(d).toFixed(2) }); stood.push({ name: 'person ' + name, x: +e[12].toFixed(1), z: +e[14].toFixed(1), wx: e[12], wz: e[14], wy: e[13] }); continue; }
      judge(name, 'one:' + (o.userData.model || o.uuid), parts, o.matrixWorld);
    }
    // instances: every part of a scattered thing is a mesh of its own, all with the same matrices
    S().group.traverse(g => {
      if (!/^scatter:/.test(g.name) || seen.has(g) || !g.children.length || LEAST.test(g.name.slice(8))) return; seen.add(g); const name = g.name.slice(8), cells = new Map(); g.updateWorldMatrix(true, true);
      for (const c of g.children) if (c.isInstancedMesh && c.count) { c.getMatrixAt(0, m); const k = c.count + ':' + m.elements[12].toFixed(2) + ',' + m.elements[14].toFixed(2); (cells.get(k) || cells.set(k, []).get(k)).push(c); }
      for (const list of cells.values()) for (let i = 0; i < list[0].count; i++) { list[0].getMatrixAt(i, m); m.premultiply(list[0].matrixWorld); judge(name, 'many:' + name + ':' + list.length, list.map(c => ({ geo: c.geometry })), m); }
    });
    // a city's furniture is drawn in batches, one for each material: the parts of a thing stand at the same place
    const city = scene.getObjectByName('city'); if (city && !seen.has(city) && city.children.some(b => b.isBatchedMesh)) {
      seen.add(city); const things = new Map(); city.updateWorldMatrix(true, true);
      for (const b of city.children) if (b.isBatchedMesh && b.name === 'batch') for (let i = 0; i < b.instanceCount; i++) { b.getMatrixAt(i, m); const e = m.elements, g = b.getGeometryIdAt(i), q = b.getGeometryRangeAt(g), k = [e[12], e[13], e[14], e[0], e[2]].map(n => n.toFixed(3)).join(); (things.get(k) || things.set(k, { mat: m.clone().premultiply(b.matrixWorld), parts: [], sig: [] }).get(k)).parts.push({ geo: b.geometry, from: q.start, count: q.count }); things.get(k).sig.push(q.count + ':' + q.vertexCount); }
      for (const t of things.values()) judge('city ' + (t.sig.map(k => names.get(k)).find(n => n) || '?'), 'batch:' + t.sig.sort().join(), t.parts, t.mat);
    }
  }
  const during = f => { const was = scene.onBeforeRender; let done = false; scene.onBeforeRender = () => { if (!done) { done = true; f(); } }; A.render(); scene.onBeforeRender = was; };
  const far = [-0.75, -0.25, 0.25, 0.75].map(k => k * H), stops = far.flatMap((x, i) => (i % 2 ? [...far].reverse() : far).map(z => [x, z, 1]));
  for (const l of G.zone?.landmarks || []) stops.push([l.x, l.z + 9, 0]); for (let k = 0; k < 6; k++) stops.push([Math.cos(k * 1.05) * 16, Math.sin(k * 1.05) * 16, 0]);
  const t0 = performance.now(), names = new Map(); let late = 0;
  { const kit = await import('/aisle-of-the-damned/js/scenery-kit.js'), told = (list, n) => { for (const p of list) { const k = (p.geometry.index?.count ?? p.geometry.attributes.position.count) + ':' + p.geometry.attributes.position.count; names.set(k, names.has(k) && names.get(k) !== n ? '?' : n); } };
    for (const f of ['street', 'monuments', 'bridge', ...['brindle', 'brassborn', 'glimmerfae', 'hearthfolk', 'mosskin', 'tuskling'].map(r => 'walls_' + r)]) for (const [n, list] of await kit.loadParts('cty_' + f)) told(list, f.split('_')[0] + '/' + n);
    const { SOLID } = await import('/aisle-of-the-damned/js/solid-data.js'); for (const [n, list] of await kit.propParts(Object.keys(SOLID).filter(n => !n.startsWith('cty_')))) told(list || [], n);
    for (const [n, k] of names) if (k === '?') names.delete(n); }
  for (const [x, z, tiles] of stops) {
    G.hero.x = x; G.hero.z = z; G.hero.hp = G.hero.maxHp; A.render();
    const t = performance.now(); while (performance.now() - t < 9000 && (tiles && !A.env.tiles.idle() || A.models.pending)) { A.render(); await wait(8); } if (tiles && !A.env.tiles.idle()) late++;
    during(look);
  }
  // who or what stands in a building: a wall runs through its middle (nearer than 25 cm at the height of a belt), or there are walls all round it
  const inWalls = (seg, x, z) => { let near = 9; const hit = new Set(); for (const [ax, az, bx, bz] of seg) { const ux = bx - ax, uz = bz - az, l = ux * ux + uz * uz, t = l ? Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / l)) : 0; near = Math.min(near, Math.hypot(ax + ux * t - x, az + uz * t - z)); for (let k = 0; k < 12; k++) { if (hit.has(k)) continue; const c = Math.cos(k * 0.5236), s = Math.sin(k * 0.5236), d = c * uz - s * ux; if (Math.abs(d) < 1e-9) continue; const f = ((ax - x) * uz - (az - z) * ux) / d, u = ((ax - x) * s - (az - z) * c) / d; if (f > 0 && u >= 0 && u <= 1) hit.add(k); } } return near < 0.25 || hit.size > 11; };
  for (const h of houses) for (const o of stood) { if (Math.hypot(o.wx - h.x, o.wz - h.z) > 14) continue; v.set(o.wx, o.wy, o.wz).applyMatrix4(h.inv); const [a, b, c, d] = h.box; if (v.x > a + 0.25 && v.x < c - 0.25 && v.z > b + 0.25 && v.z < d - 0.25 && Math.abs(v.y) < 1.2 && inWalls(h.seg, v.x, v.z)) out.push({ name: o.name, x: o.x, z: o.z, land: 0, what: 'is inside', by: 0, of: h.name + ' ' + h.x + ', ' + h.z }); }
  return { place, out, counts, late, buildings: houses.length, s: Math.round((performance.now() - t0) / 1000) };
}
const queue = [...places], results = [];
await Promise.all(Array.from({ length: Math.min(+opt('pages', 3), places.length) }, async () => {
  const g = await open({ size: '480x300' });
  for (let place; (place = queue.shift());) { try { results.push(await g.p.evaluate(`(${measure})(${JSON.stringify({ place, TOL })})`)); } catch (e) { results.push({ place, error: String(e.message).slice(0, 300), out: [], counts: {}, buildings: 0, s: 0 }); } if (process.stderr.isTTY) process.stderr.write(`${place} `); }
  await g.close();
}));
let bad = 0, n = 0, let_ = 0; const known = [];
for (const r of results.sort((a, b) => places.indexOf(a.place) - places.indexOf(b.place))) {
  const wrong = r.out.filter(o => o.what === 'is inside' ? !/^(pebbles|grass|tuft)/.test(o.name) : !except(o.name)).filter(o => { if (!left(r.place, o)) return true; known.push(`${r.place}: ${o.name} ${o.what} ${o.by || ''} at ${o.x}, ${o.z}`); return false; }), some = Object.entries(r.counts).reduce((s, [, c]) => s + c, 0); let_ += r.out.length - wrong.length; n += some; bad += wrong.length + (r.error || r.late ? 1 : 0);
  console.log(`${wrong.length || r.error || r.late ? 'BAD' : 'ok '} ${r.place}: ${some} things, ${r.buildings} buildings, ${wrong.length} wrong (${r.s} s)${r.late ? `, the ground did not finish at ${r.late} places` : ''}${r.error ? ' ' + r.error : ''}`);
  const kinds = new Map(); for (const o of wrong) { const k = o.name + ' ' + o.what; (kinds.get(k) || kinds.set(k, []).get(k)).push(o); }
  for (const [k, list] of [...kinds].sort((a, b) => b[1].length - a[1].length)) { list.sort((a, b) => b.by - a.by); console.log(`      ${list.length} x ${k}: ` + list.slice(0, args.includes('--all') ? 99 : 3).map(o => `${o.by ? o.by + ' m ' : ''}at ${o.x}, ${o.z}${o.of ? ' in ' + o.of : ''}`).join('; ')); }
}
if (known.length) console.log('left for somebody to decide: ' + known.join('; '));
console.log(`${n} things checked in ${results.length} places: ${bad} wrong, ${let_} more are meant to be so (EXCEPT)`);
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(results));
process.exit(bad ? 1 : 0);
