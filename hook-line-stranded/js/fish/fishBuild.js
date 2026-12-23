// The slow half of a fish: paint, bake, mesh. No renderer and no page needed, so it runs in fishWorker.js; fish.js
// runs it on the main thread only where workers cannot draw. Geometry comes out as plain arrays, textures as canvases.
import * as THREE from '../../vendor/three/build/three.core.js'; // by path: a worker has no import map
import { shapeOf, bodyTable, clamp, lerp } from './fishShape.js';
import { painter, headDetail, paintEye, paintFin, parse, makeCanvas } from './fishPaint.js';
import { bakeBody, bakeFins, BAKE_W, BAKE_H } from './fishBake.js';
import { buildGeo } from './fishGeo.js';

const FILES = ['castaway', 'mangrove', 'frostfang', 'lantern', 'ember', 'open'];
export const SPECIES = {};
await Promise.all(FILES.map(f => import(`./species/${f}.js`).then(m => Object.assign(SPECIES, m.default)).catch(e => console.error(`[fish] species/${f}.js`, e))));

const GENERIC = {
  profile: [[0, 0.0, 0.0, 0], [0.05, 0.035, -0.035, 0.025], [0.15, 0.085, -0.08, 0.05], [0.35, 0.14, -0.13, 0.07], [0.6, 0.115, -0.11, 0.055], [0.85, 0.05, -0.048, 0.022], [1, 0.045, -0.045, 0.011]],
  mouth: { line: [[0, 0], [0.09, -0.02]] }, eye: { t: 0.1, y: 0.022, r: 0.02 }, scale: { size: 0.022 },
  fins: { dorsal: { base: [0.3, 0.78], n: 22, spines: 10, rows: [[0, 0.05, 70], [0.25, 0.10, 60], [0.6, 0.07, 45], [1, 0.03, 20]], color: ['#5d6a63', '#8d998c'] }, anal: { base: [0.62, 0.8], n: 11, spines: 3, rows: [[0, 0.06, -70], [0.3, 0.09, -55], [1, 0.03, -15]], color: ['#7d8a80', '#a8b0a4'] }, caudal: { n: 18, rows: [[0, 0.22, 32], [0.5, 0.13, 0], [1, 0.22, -32]], color: ['#5d6a63', '#8d998c'] }, pectoral: { at: [0.29, -0.03], span: 0.035, n: 14, out: 25, rows: [[0, 0.15, 5], [0.5, 0.13, -18], [1, 0.06, -40]], color: ['#a8a894', '#c9c9b8'], alpha: [0.35, 0.8] }, pelvic: { at: [0.33, -0.12], span: 0.02, baseAngle: -10, n: 6, out: 15, rows: [[0, 0.12, -30], [1, 0.05, -10]], color: ['#a8a894', '#c9c9b8'] } },
  paint(p) { p.shade([[0, '#3f5551'], [0.35, '#7c918b'], [0.6, '#b9c2bb'], [1, '#e9e9e2']]); p.shade([[0, '#111111'], [0.3, '#777777'], [0.7, '#aaaaaa'], [1, '#444444']], { on: 'silver' }); },
};
export const specOf = id => SPECIES[id] || GENERIC;

const hx = c => parse(c).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const KIND = { none: 0, skin: 0, ganoid: 1, cycloid: 2, denticle: 3, plate: 4, ctenoid: 5 };
function skinUniforms(S) {
  const c = S.scale || {}, s = S.skin || {}, l = S.lateral || {};
  return {
    kind: KIND[c.kind ?? 'cycloid'] ?? 2, seed: (S.seed || 1) * 3.7,
    uA: [c.aspect ?? 1.15, c.relief ?? 1, c.glint ?? 0.5, c.quant ?? 0.55],
    uB_: [c.edge ?? 0.4, c.rim ?? 0.08, c.pocket ?? 0.15, c.spot ?? 0],
    uC: [c.vary ?? 0.25, s.speckle ?? 0.25, s.noise ?? 0.35, s.wobble ?? 1],
    uD: [s.rough ?? 0.42, s.silverRough ?? 0.26, S.reliefDepth ?? 0.016, s.bump ?? 1],
    uE: [l.dark ?? 0.35, l.relief ?? 1, c.striae ?? 0.6, c.teeth ?? 1],
    uF: [c.iridVary ?? 0.6, s.hue ?? 0.12, 0, c.streak ?? 0],
    cEdge: hx(c.edgeColor || '#1c1a18'), cEdgeL: hx(c.rimColor || '#ffffff'), cSpeck: hx(s.speckColor || '#120f0d'),
  };
}
function paintBody(id, S, B, other) {
  const p = painter(B, S.seed || 1); (other ? S.paintOther : S.paint)?.(p); if (S.eye) headDetail(p, other ? -1 : 1); S.paintOver?.(p);
  const cf = [].concat(S.fins?.caudal || [])[0], c0 = cf && S.tailBlend !== false && [].concat(cf.color?.[0]).at(-1); if (c0) { const g = p.color, q = g.createLinearGradient(1900, 0, 1990, 0), k = S.tailBlend ?? Math.min(0.85, Math.max(0, (cf.alpha?.[0] ?? 0.5) * 1.3 - 0.2)); q.addColorStop(0, p.rgba(c0, 0)); q.addColorStop(1, p.rgba(c0, k)); g.fillStyle = q; g.fillRect(1900, 0, 100, 1000); }    // the flesh runs into the tail fin
  return p;
}
function layoutFins(S) { // shelf-pack the fins' cells into a 2048x1024 atlas
  const L = []; for (const [key, F0] of Object.entries(S.fins || {})) [].concat(F0).forEach((F, i) => { const cell = F.share || `${key}${i ? '_' + i : ''}`; F._cell = cell; if (!F.share) L.push({ cell, F, w: F.res || (/caudal/.test(key) ? 768 : 512) }); });
  let k = 1; for (;;) { const sh = [0, 0], c = {}; let ok = true; for (const e of [...L].sort((a, b) => b.w - a.w)) { const w = Math.floor(e.w * k / 4) * 4, r = sh[0] + w <= BAKE_W ? 0 : sh[1] + w <= BAKE_W ? 1 : -1; if (r < 0) { ok = false; break; } c[e.cell] = { x: sh[r], y: r * 512, w, h: 512, F: e.F }; sh[r] += w; } if (ok) return c; k *= 0.9; }
}
function finCells(S, B, small) {
  const cells = layoutFins(S), cs = makeCanvas(64, 32); const g = cs.getContext('2d', { willReadFrequently: true }); g.drawImage(small, 0, 0, 64, 32); const px = g.getImageData(0, 0, 64, 32).data;
  const at = (t, v) => { const i = (Math.min(31, Math.floor(clamp(v) * 32)) * 64 + Math.min(63, Math.floor(clamp(t) * 64))) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  return Object.values(cells).map(c => {
    const F = c.F, cols = []; for (let i = 0; i < 8; i++) { const s = (i + 0.5) / 8; cols.push(F.at ? at(F.at[0], B.V(F.at[0], F.at[1])) : F.base ? at(lerp(F.base[0], F.base[1], s), F.side === -1 || /anal/.test(c.F._cell) ? 0.97 : 0.03) : at(0.985, lerp(0.05, 0.95, s))); }
    F._asp = c.w / 512; const al = [].concat(F.alpha ?? [0.55, 0.95]), tail = /caudal/.test(c.F._cell) && al[0] > 0.7; if (tail) al[0] = al[1] = 1; else if (F.at && al[0] < 0.5) al[0] += 0.12;   // out of the water a tail is as good as solid (a bright sky shows through even a tenth), and a thin fin lies wet on the flank
    const nt = [].concat(F.notch ?? [0.25, 0.03]);
    return { ...c, canvas: paintFin(F, B, cols), u: { uA: [F.n || 14, F.spines || 0, nt[0], nt[1] ?? nt[0]], uB: [al[0], al[1] ?? 0.95, F.rayTone ?? 0.6, F.branch ?? 0.4], uC: [F.fray ?? 0.025, F.rayWidth ?? 0.17, F.relief ?? 1, (F.seed || 1) * 5.3], uD: [tail ? 0.02 : F.thin ?? 0.35, F.segments ?? 0.18, c.w / 512, F.solid ?? 0.05], cRay: hx(F.rayColor || (Array.isArray(F.color?.[0]) ? F.color[0][1] : F.color?.[0]) || '#5a564c') } };
  });
}
const geoCells = c => Object.fromEntries(c.map(k => [k.F._cell, [k.x / BAKE_W, k.y / BAKE_H, k.w / BAKE_W, k.h / BAKE_H]]));

// the colours of the loose parts, as swatches: at most 48, the rest go to the nearest; sets the parts' uv to their swatch
function lowPalette(g) {
  const list = ['#808080']; if (!g) return { list }; list.length = 0;
  const c = g.attributes.color.array, uv = g.attributes.uv.array, at = [], rgb = [], s = x => Math.round(17 * Math.round(15 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)));
  for (let i = 0; i < c.length; i += 3) { const k = [s(c[i]), s(c[i + 1]), s(c[i + 2])]; let j = rgb.findIndex(q => q[0] === k[0] && q[1] === k[1] && q[2] === k[2]); if (j < 0 && rgb.length < 48) j = rgb.push(k) - 1; if (j < 0) { let b = 1e9; rgb.forEach((q, n) => { const d = (q[0] - k[0]) ** 2 + (q[1] - k[1]) ** 2 + (q[2] - k[2]) ** 2; if (d < b) { b = d; j = n; } }); } at.push(j); }
  at.forEach((j, i) => { uv[i * 2] = (j + 0.5) / rgb.length; uv[i * 2 + 1] = 0.45; }); for (const q of rgb) list.push('#' + q.map(x => x.toString(16).padStart(2, '0')).join('')); return { list };
}
// geometry as arrays that can be handed between threads
function pack(g) {
  const b = g.boundingBox;
  return { attributes: Object.entries(g.attributes).map(([k, a]) => [k, a.array, a.itemSize]), index: g.index.array, groups: g.groups.map(q => [q.start, q.count, q.materialIndex]), box: b && [...b.min.toArray(), ...b.max.toArray()] };
}
const plain = i => ({ K: i.K, Tm: i.Tm, yc: i.yc, hinge: i.hinge, eye: i.eye, mouth: i.mouth });
const cv = p => ({ color: p.color.canvas, silver: p.silver.canvas, scale: p.scale.canvas, relief: p.relief.canvas, gloss: p.gloss.canvas });

export function buildLow(id) {
  const S = specOf(id), B = shapeOf(S), p = paintBody(id, S, B), E = S.eye;
  for (const e of E ? [E, ...(S.moreEyes || [])] : []) {                       // the disc only, as seen from the side
    const g = p.color, [x, y] = p.xy(e.t, e.y), rx = e.r * 2000, d = e.r * 0.5, ry = clamp((B.V(e.t, e.y - d) - B.V(e.t, e.y + d)) * 1000, rx * 0.3, rx * 4);
    g.save(); g.beginPath(); g.ellipse(x, y, rx * 0.97, ry * 0.97, 0, 0, 7); g.clip(); g.translate(x, y); g.scale(-1, 1); g.drawImage(paintEye({ ...E, ...e }).map, 0, 0, 256, 256, -rx, -ry, 2 * rx, 2 * ry); g.restore();
    for (const [m, c] of [[p.silver, '#ffffff'], [p.scale, '#000000'], [p.relief, '#808080']]) { m.fillStyle = c; m.beginPath(); m.ellipse(x, y, rx * 0.97, ry * 0.97, 0, 0, 7); m.fill(); }   // black metal mirrors nothing: that is what keeps a pupil black
  }
  const fc = finCells(S, B, p.color.canvas), body = bakeBody(cv(p), bodyTable(B), skinUniforms(S), 1024, 512), fins = bakeFins(fc, 1024, 512);
  const G = buildGeo(B, { hi: false, cells: geoCells(fc) }), pal = lowPalette(G.bits);
  // the atlas: skin on the top half, fins below it, and a strip of flat colours for spines, whiskers and streamers
  const FH = 0.48, strip = (g, w, fn) => pal.list.forEach((c, i) => { g.fillStyle = fn(c); g.fillRect(Math.floor(i * w / pal.list.length), w * 0.98, Math.ceil(w / pal.list.length) + 1, w); });
  // a clear fin cannot be see-through in the cheap model, so it is drawn paler: the light that would come through it
  const stack = (a, b, w, fillB, flat) => { const c = makeCanvas(w, w); const g = c.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, w, w / 2); g.drawImage(b, 0, w / 2, w, w * FH); if (fillB) { g.globalCompositeOperation = 'multiply'; g.fillStyle = fillB; g.fillRect(0, w / 2, w, w / 2); g.globalCompositeOperation = 'source-over'; for (const f of fc) { const k = 0.9 * (1 - f.u.uB[0]); if (k < 0.12) continue; g.fillStyle = `rgba(138,160,170,${Math.min(0.38, k)})`; g.fillRect(f.x / BAKE_W * w, w / 2 + f.y / BAKE_H * w * FH, f.w / BAKE_W * w, f.h / BAKE_H * w * FH); } } strip(g, w, flat); return c; };
  // aux: g = alpha (1 on the body), b = metalness
  const ax = makeCanvas(512, 512); { const g = ax.getContext('2d', { alpha: false }); g.drawImage(body.orm, 0, 0, 512, 256); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#0000ff'; g.fillRect(0, 0, 512, 256); g.globalCompositeOperation = 'lighter'; g.fillStyle = '#00ff00'; g.fillRect(0, 0, 512, 256); g.globalCompositeOperation = 'source-over'; g.drawImage(fins.aux, 0, 256, 512, 512 * FH); g.globalCompositeOperation = 'lighter'; g.drawImage(fins.aux, 0, 256, 512, 512 * FH); g.globalCompositeOperation = 'source-over'; strip(g, 512, () => '#4cff00'); }
  // merge skin and fins into the atlas
  const parts = [[G.skin, 0, 0.5], [G.fins, 0.5, FH], [G.bits, 0.98, 0.02]].filter(q => q[0]), n = parts.reduce((s, q) => s + q[0].attributes.position.count, 0), geo = new THREE.BufferGeometry(), A = { position: 3, normal: 3, uv: 2, aW: 4 }, idx = []; let off = 0;
  for (const k in A) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * A[k]), A[k]));
  for (const [q, v0, vh] of parts) { for (const k in A) { const s = q.attributes[k].array, d = geo.attributes[k].array; d.set(s, off * A[k]); if (k === 'uv') for (let i = 1; i < s.length; i += 2) d[off * 2 + i] = 1 - (v0 + (1 - s[i]) * vh); } for (const i of q.index.array) idx.push(i + off); off += q.attributes.position.count; q.dispose(); }
  geo.setIndex(idx); geo.boundingBox = G.skin.boundingBox.clone().union(G.fins?.boundingBox || G.skin.boundingBox).union(G.bits?.boundingBox || G.skin.boundingBox); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.75);
  return { geo: pack(geo), info: plain(G.info), tex: { map: stack(body.map, fins.map, 1024, '#cfd4d4', c => c), aux: ax, normal: stack(body.normal, fins.normal, 512, null, () => '#8080ff') } };
}

export function buildHero(id) {
  const S = specOf(id), B = shapeOf(S), tb = bodyTable(B), u = skinUniforms(S), p = paintBody(id, S, B), fc = finCells(S, B, p.color.canvas), body = bakeBody(cv(p), tb, u), fins = bakeFins(fc), eye = paintEye(S.eye || {}), G = buildGeo(B, { hi: true, cells: geoCells(fc) });
  const tex = { map: body.map, orm: body.orm, nrm: body.normal, fmap: fins.map, faux: fins.aux, fnrm: fins.normal, eye: eye.map, eaux: eye.aux };
  if (S.paintOther) { const q = bakeBody(cv(paintBody(id, S, B, true)), tb, u); Object.assign(tex, { map2: q.map, orm2: q.orm, nrm2: q.normal }); splitSides(G.skin); }
  return { geos: Object.fromEntries(['skin', 'fins', 'bits'].filter(k => G[k]).map(k => [k, pack(G[k])])), info: plain(G.info), tex };
}
function splitSides(g) { // two material groups: +x flank, -x flank
  const p = g.attributes.position.array, ix = g.index.array, a = [], b = []; for (let i = 0; i < ix.length; i += 3) (p[ix[i] * 3] + p[ix[i + 1] * 3] + p[ix[i + 2] * 3] >= 0 ? a : b).push(ix[i], ix[i + 1], ix[i + 2]);
  g.setIndex([...a, ...b]); g.addGroup(0, a.length, 0); g.addGroup(a.length, b.length, 1);
}
