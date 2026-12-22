// Paints the chart of the Long Counter that js/ui-map.js lays its markers over: land, relief, woods, towns, sea,
// a sign and a compass. Everything stands where js/world.js says (the geometry comes from js/ui-map.js itself),
// so moving a zone means running tools/art/ui-map.mjs again and nothing else. Units are the chart's own, 1000 x 800.
import * as W from '../../../js/world.js';
import { GEO } from '../../../js/ui-map.js';
import { glyphs } from './glyphs.js';
const { WD, HT, layout, roadPath, terrainFor, isle, segDist, boxHit } = GEO;
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
let seed = 20261221; const R = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), rr = (a, b) => a + R() * (b - a);
const { G, curve, at: place } = glyphs(R);

// ---------------------------------------------------------------- noise
const H = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 306783378); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const vn = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(H(i, j, s), H(i + 1, j, s), a), mix(H(i, j + 1, s), H(i + 1, j + 1, s), a), b); };
const fbm = (x, y, s, o = 5) => { let v = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { v += a * vn(x, y, s + i); n += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= .5; } return v / n; };

// ---------------------------------------------------------------- the ground each kind of zone is made of: low colour, high colour, relief
const SOIL = [[/farmland/, '#d8b04c', '#f0d684', .35], [/mill/, '#c4b85c', '#e2d488', .5], [/ridge/, '#cf9a48', '#ecc878', .8], [/glowing fungal/, '#8a6aa8', '#c0a0d0', .5], [/spore/, '#74709a', '#aa98c4', .55], [/fungal swamp/, '#687c74', '#9da78e', .25],
  [/foundry/, '#a5825e', '#cfae86', 1.1], [/slag/, '#94806c', '#c6ae92', 1.2], [/mines/, '#9a8468', '#cbb48e', 1.1], [/foothill/, '#b3966a', '#d9bf90', .8], [/steppe/, '#d09c46', '#ecc87c', .35], [/mounds/, '#b98a4e', '#dcb478', .55], [/mesa/, '#c4683a', '#e89e66', .9],
  [/tidepool/, '#7fae7c', '#bcd69a', .4], [/night-bloom/, '#6f98a4', '#b0c8b4', .4], [/coral/, '#d0a080', '#ecd2ac', .3], [/mossy/, '#54844a', '#94b46e', .55], [/drained/, '#a39c8a', '#cbc4b0', .35], [/toll/, '#aca07e', '#d0c4a0', .4], [/salt/, '#cfc9b8', '#f0ebdc', .12],
  [/orchard/, '#998c6c', '#c2b48e', .45], [/frozen valley/, '#9fb8c0', '#dbe8ea', .6], [/plateau/, '#b2c6d0', '#eaf2f4', .5], [/glacier/, '#a4bccc', '#f4fafc', 1.25], [/ruined market/, '#c4a266', '#e6cb94', .4], [/bazaar/, '#8c9068', '#b8b488', .2],
  [/burned/, '#7c6c5e', '#a89684', .45], [/half-there/, '#8a6478', '#b896a2', .5], [/crater/, '#785048', '#a88070', 1], [/megastore/, '#ac6050', '#d0907c', .35]];
const soil = z => { const s = SOIL.find(s => s[0].test(z.biome)) || [0, '#b8aa78', '#d8cc9c', .4]; return { lo: hex(s[1]), hi: hex(s[2]), k: s[3] }; };

export async function paint(w = 2000) {
  const S = w / WD, h = Math.round(HT * S), canvas = (a, b) => Object.assign(document.createElement('canvas'), { width: a, height: b }), c = canvas(w, h), g = c.getContext('2d'), L = layout();
  const zones = W.ZONES.map(z => ({ ...z, x: z.pos[0], y: z.pos[1], s: soil(z), isle: isle(z) }));
  // ---- the shape of the land: lobes, necks and the hull, blurred to round them off, then roughened with noise
  const K = 2, mw = WD / K, mh = HT / K, one = canvas(mw, mh), o = one.getContext('2d'), m = canvas(mw, mh).getContext('2d', { willReadFrequently: true });
  o.scale(1 / K, 1 / K); o.fillStyle = o.strokeStyle = '#fff'; o.fill(new Path2D('M' + L.land.map(p => p.join(' ')).join('L') + 'Z'));
  for (const z of zones) { o.beginPath(); if (z.isle) o.ellipse(z.x, z.y, /reef/.test(z.biome) ? 46 : 58, /reef/.test(z.biome) ? 34 : 46, 0, 0, 7); else o.arc(z.x, z.y, 74, 0, 7); o.fill(); }
  o.lineWidth = 58; o.lineCap = 'round'; for (const [a, b, k] of W.CONNECTIONS) if (k !== 'ferry') o.stroke(new Path2D(roadPath(a, b).d));
  m.filter = `blur(${15 / K}px)`; m.drawImage(one, 0, 0); const md = m.getImageData(0, 0, mw, mh).data;
  const samp = (x, y) => { x = clamp(x / K, 0, mw - 1.01); y = clamp(y / K, 0, mh - 1.01); const i = x | 0, j = y | 0, u = x - i, v = y - j, q = (a, b) => md[(b * mw + a) * 4 + 3]; return mix(mix(q(i, j), q(i + 1, j), u), mix(q(i, j + 1), q(i + 1, j + 1), u), v) / 255; };
  const landAt = (x, y) => { const dx = (fbm(x * .013, y * .013, 11) - .5) * 60, dy = (fbm(x * .013, y * .013, 31) - .5) * 60, e = 30, edge = Math.min(x, y, WD - x, HT - y); return samp(x + dx, y + dy) - .5 + (fbm(x * .06, y * .06, 5, 4) - .5) * .16 - (edge < e ? (e - edge) / e * .9 : 0); };
  const F = new Float32Array(WD * HT); for (let y = 0; y < HT; y++) for (let x = 0; x < WD; x++) F[y * WD + x] = landAt(x + .5, y + .5);
  const isLand = (x, y, k = .06) => x > 0 && y > 0 && x < WD && y < HT && F[(y | 0) * WD + (x | 0)] > k;
  // how far each point is from the coast, on either side of it
  const dist = land => { const D = new Float32Array(WD * HT); for (let i = 0; i < D.length; i++) D[i] = (F[i] > 0) === land ? 1e4 : 0; const st = (i, j, d) => { if (D[j] + d < D[i]) D[i] = D[j] + d; };
    for (let y = 1; y < HT; y++) for (let x = 1; x < WD - 1; x++) { const i = y * WD + x; st(i, i - 1, 1); st(i, i - WD, 1); st(i, i - WD - 1, 1.414); st(i, i - WD + 1, 1.414); }
    for (let y = HT - 2; y >= 0; y--) for (let x = WD - 2; x > 0; x--) { const i = y * WD + x; st(i, i + 1, 1); st(i, i + WD, 1); st(i, i + WD - 1, 1.414); st(i, i + WD + 1, 1.414); } return D; };
  const Dl = dist(true), Ds = dist(false), at = (A, x, y) => { x = clamp(x - .5, 0, WD - 1.01); y = clamp(y - .5, 0, HT - 1.01); const i = x | 0, j = y | 0, u = x - i, v = y - j, p = j * WD + i; return mix(mix(A[p], A[p + 1], u), mix(A[p + WD], A[p + WD + 1], u), v); };
  // ---- the ground and the sea, painted point by point: soil by zone, low relief lit from the upper left, brushwork along the slope
  const im = g.createImageData(w, h), px = im.data, elev = (x, y, k) => (fbm(x * .022, y * .022, 71, 5) * 26 + (1 - Math.abs(fbm(x * .03, y * .03, 91, 4) * 2 - 1)) * 16) * k;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (i + .5) / S, y = (j + .5) / S, p = (j * w + i) * 4; let r, gg, b;
    if (at(F, x, y) > 0) {
      const wx = x + (fbm(x * .03, y * .03, 41, 3) - .5) * 46, wy = y + (fbm(x * .03, y * .03, 43, 3) - .5) * 46, lo = [0, 0, 0], hi = [0, 0, 0]; let sw = 0, k = 0;
      for (const z of zones) { const d = (z.x - wx) ** 2 + (z.y - wy) ** 2; if (d > 60000) continue; const q = Math.exp(-d / 2300) + 1e-7; sw += q; k += q * z.s.k; for (let n = 0; n < 3; n++) { lo[n] += q * z.s.lo[n]; hi[n] += q * z.s.hi[n]; } }
      if (!sw) { sw = 1; k = .4; lo.splice(0, 3, 184, 170, 120); hi.splice(0, 3, 216, 204, 156); } k /= sw;
      const e = elev(x, y, k), sl = clamp(.5 + (elev(x + 1.6, y, k) + elev(x, y + 1.6, k) - 2 * e) * .17), br = fbm(x * .09 + y * .05, y * .28 - x * .06, 57, 3), t = clamp(sl * .8 + (br - .5) * .8 + .08), edge = step(0, 13, at(Dl, x, y)), wash = .93 + (fbm(x * .008, y * .008, 77, 3) - .5) * .3;
      const col = (n, beach, s) => mix(beach, mix(lo[n] / sw * .86, hi[n] / sw * 1.04, t) * wash, s + (1 - s) * edge); r = col(0, 244, .25); gg = col(1, 226, .25); b = col(2, 176, .3);
    } else {
      const d = at(Ds, x, y), deep = step(2, 95, d + (fbm(x * .02, y * .02, 21, 4) - .5) * 44), br = fbm(x * .03, y * .16, 23, 4) - .5; r = mix(150, 38, deep) + br * 26; gg = mix(202, 98, deep) + br * 30; b = mix(192, 112, deep) + br * 30;
      const foam = s => { r = mix(r, 240, s); gg = mix(gg, 248, s); b = mix(b, 234, s); }, wob = (fbm(x * .04, y * .04, 29, 2) - .5) * 4;
      for (const [ring, a] of [[5, .5], [11, .32], [19, .2], [30, .11]]) { const q = Math.abs(d - ring - wob); if (q < .9) foam(a * (1 - q / .9)); } if (d < 2.4) foam((1 - d / 2.4) * .6);
    }
    const paper = (H(i, j, 1) - .5) * 8 + (vn(x * 1.6, y * .5, 88) - .5) * 9; px[p] = r + paper; px[p + 1] = gg + paper; px[p + 2] = b + paper; px[p + 3] = 255;
  }
  g.putImageData(im, 0, 0); g.setTransform(S, 0, 0, S, 0, 0);
  // the coast in ink: marching squares over the same field
  g.strokeStyle = '#3a2614d8'; g.lineWidth = 1.05; g.lineCap = 'round'; g.beginPath();
  for (let y = 0; y < HT - 1; y++) for (let x = 0; x < WD - 1; x++) {
    const a = F[y * WD + x], b = F[y * WD + x + 1], d = F[(y + 1) * WD + x], e = F[(y + 1) * WD + x + 1], q = [];
    if (a > 0 !== b > 0) q.push([x + a / (a - b), y]); if (d > 0 !== e > 0) q.push([x + d / (d - e), y + 1]); if (a > 0 !== d > 0) q.push([x, y + a / (a - d)]); if (b > 0 !== e > 0) q.push([x + 1, y + b / (b - e)]);
    if (q.length > 1) { g.moveTo(q[0][0] + .5, q[0][1] + .5); g.lineTo(q[1][0] + .5, q[1][1] + .5); }
  }
  g.stroke();
  // ---- the Middle River under the ferry line (only where there is land), then the roads
  const wind = (a, b) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', roadPath(a, b).d); const n = e.getTotalLength(), p = new Path2D(); for (let i = 0; i <= n; i += 3) { const q = e.getPointAtLength(i), u = Math.sin(Math.PI * i / n) ** .5; p[i ? 'lineTo' : 'moveTo'](q.x + (fbm(i * .03, a.length, 61, 3) - .5) * 30 * u, q.y + (fbm(i * .03, b.length, 67, 3) - .5) * 30 * u); } return p; };
  const river = W.CONNECTIONS.filter(q => q[2] === 'ferry').map(([a, b]) => wind(a, b)), rc = canvas(w, h), rg = rc.getContext('2d', { willReadFrequently: true }); rg.setTransform(S, 0, 0, S, 0, 0); rg.lineCap = 'round';
  for (const [col, lw] of [['#e8d8a480', 12], ['#3f5244', 9.6], ['#2f7088', 8.2], ['#5fa6b8', 5.2], ['#a4d4d6', 1.2]]) { rg.strokeStyle = col; rg.lineWidth = lw; river.forEach(q => rg.stroke(q)); }
  const islets = zones.filter(z => z.isle && [...Array(24)].filter((_, i) => isLand(z.x + Math.cos(i / 3.82) * 80, z.y + Math.sin(i / 3.82) * 80, 0)).length < 8), islet = (x, y) => Math.min(...islets.map(z => Math.hypot(z.x - x, z.y - y)), 1e3);      // no river runs across an island
  const id = rg.getImageData(0, 0, w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = (j * w + i) * 4 + 3; if (id.data[p]) id.data[p] *= step(-.02, .05, at(F, i / S, j / S)) * step(66, 84, islet(i / S, j / S)); } rg.putImageData(id, 0, 0);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(rc, 0, 0); g.restore();
  const KIND = { road: ['#5e3c1c', 2.5, [7, 4.6]], pass: ['#5e3c1c', 2.3, [2.6, 4.4]], 'rail lift': ['#38302a', 2.4, [1, 3.4]], ferry: ['#f4ecd2', 1.7, [1.4, 5.6]] };
  for (const [a, b, k] of W.CONNECTIONS) { const p = new Path2D(roadPath(a, b).d), [col, lw, dash] = KIND[k] || KIND.road; g.lineCap = 'round'; if (k !== 'ferry') { g.strokeStyle = '#f8ecc8a8'; g.lineWidth = lw + 3; g.stroke(p); } g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash); g.stroke(p); g.setLineDash([]); }
  // ---- what grows and stands on it, back to front, kept clear of names, markers and roads
  const segs = W.CONNECTIONS.map(([a, b, k]) => { const m = roadPath(a, b).mid; return { A: W.ZONE[a].pos, B: W.ZONE[b].pos, M: m, k }; }), road = (x, y, r) => segs.some(({ A, B, M }) => segDist(x, y, ...A, ...M) < r || segDist(x, y, ...M, ...B) < r);
  const BIG = { mount: 18, snow: 18, mesa: 14, store: 15, crater: 17, mine: 15, field: 13, pond: 15, hill: 13, tower: 9, ruin: 10 }, FEW = { store: 4, pond: 4, tower: 4, stack: 4, crater: 1 }, put = [];
  const clear = (b, a, n) => !L.boxes.some(q => boxHit(b, q, a)) && !L.nodes.some(q => boxHit(b, q, n));
  for (let t = 0; t < 26000 && put.length < 900; t++) {
    const x = rr(24, WD - 24), y = rr(36, HT - 20), z = zones.reduce((m, q) => (Math.hypot(q.x - x, q.y - y) < Math.hypot(m.x - x, m.y - y) ? q : m)), kinds = terrainFor(z), k = kinds[Math.floor(R() * kinds.length)], r = BIG[k] || 7;
    if (!isLand(x - r, y) || !isLand(x + r, y) || !isLand(x, y - 4) || road(x, y - 4, 9) || road(x, y - (BIG[k] ? 11 : 6), 9)) continue;
    if (put.some(q => Math.abs(q.x - x) < (r + q.r) * .74 && Math.abs(q.y - y) < (r + q.r) * .4) || !clear({ x: x - r, y: y - (BIG[k] ? 20 : 13), w: r * 2, h: BIG[k] ? 21 : 14 }, 1, 5)) continue;
    if ((Math.hypot(z.x - x, z.y - y) > 95 && R() < .5) || (FEW[k] && put.filter(q => q.k === k && q.z === z.id).length >= FEW[k])) continue;
    put.push({ x, y, k, r, z: z.id });
  }
  for (const q of put.sort((a, b) => a.y - b.y)) place(g, q.x, q.y, () => G[q.k](g), rr(.86, 1.06));
  g.fillStyle = '#fbeccb26'; g.fillRect(0, 0, WD, HT);     // a thin wash of paper over the land, so the names printed on top come first
  // ---- the sea's furniture: a sign, a compass, ships, a serpent and the swell, wherever there is room for them
  const sea = (x, y, a, b) => { for (let i = 0; i < 20; i++) for (const k of [.4, .75, 1]) if (x - a < 20 || y - b < 20 || x + a > WD - 20 || y + b > HT - 20 || isLand(x + Math.cos(i / 20 * 6.283) * a * k, y + Math.sin(i / 20 * 6.283) * b * k, -.04)) return false; return clear({ x: x - a, y: y - b, w: a * 2, h: b * 2 }, 2, 4) && !segs.some(q => q.k === 'ferry' && segDist(x, y, ...q.A, ...q.B) < b + 5); };
  const taken = [], where = {}, free = (x, y, a, b) => !taken.some(q => Math.abs(q.x - x) < a + q.a && Math.abs(q.y - y) < b + q.b), spot = (n, a, b) => { for (let t = 0; t < 14000; t++) { const x = rr(20 + a, WD - 20 - a), y = rr(20 + b, HT - 20 - b); if (sea(x, y, a, b) && free(x, y, a, b)) { taken.push({ x, y, a, b }); where[n] = [x | 0, y | 0]; return place(g, x, y, () => G[n.replace(/\d/, '')](g, S), n === 'ship2' ? .72 : 1.1); } } where[n] = null; };
  spot('sign', 62, 32); spot('compass', 40, 44); spot('ship', 22, 24); spot('serpent', 30, 17); spot('ship2', 16, 18);
  for (let i = 0; i < 300; i++) { const x = rr(30, WD - 30), y = rr(30, HT - 30); if (!sea(x, y, 9, 6) || !free(x, y, 8, 5)) continue; g.globalAlpha = rr(.25, .6); curve(g, '#d8efe6', 1, `M${x - 6} ${y}q3 -3.4 6 0q3 3.4 6 0`); g.globalAlpha = 1; }
  // ---- the sheet itself: worn edge, folds, a border ruled like a tape measure
  const v = g.createRadialGradient(WD / 2, HT / 2, 330, WD / 2, HT / 2, 660); v.addColorStop(0, '#2a180600'); v.addColorStop(1, '#2a180680'); g.fillStyle = v; g.fillRect(0, 0, WD, HT);
  const fold = (f, ...q) => { f.addColorStop(0, '#ffffff00'); f.addColorStop(.46, '#ffffff1c'); f.addColorStop(.54, '#2a18062c'); f.addColorStop(1, '#2a180600'); g.fillStyle = f; g.fillRect(...q); };
  for (const x of [250, 500, 750]) fold(g.createLinearGradient(x - 9, 0, x + 9, 0), x - 9, 0, 18, HT); fold(g.createLinearGradient(0, 391, 0, 409), 0, 391, WD, 18);
  const B = 11; g.fillStyle = '#f2e2b4'; for (const q of [[0, 0, WD, B], [0, HT - B, WD, B], [0, 0, B, HT], [WD - B, 0, B, HT]]) g.fillRect(...q); g.fillStyle = '#3a2614';
  for (let i = 0; i < WD / 10; i++) { const l = i % 5 ? 3.2 : 6; g.fillRect(i * 10, 1.4, .8, l); g.fillRect(i * 10, HT - 1.4 - l, .8, l); if (i * 10 < HT) { g.fillRect(1.4, i * 10, l, .8); g.fillRect(WD - 1.4 - l, i * 10, l, .8); } }
  g.strokeStyle = '#3a2614'; g.lineWidth = 1.4; g.strokeRect(B, B, WD - B * 2, HT - B * 2); g.lineWidth = .6; g.strokeStyle = '#3a2614a0'; g.strokeRect(B + 3, B + 3, WD - B * 2 - 6, HT - B * 2 - 6);
  console.log('placed', put.length, JSON.stringify(where)); return c;
}
