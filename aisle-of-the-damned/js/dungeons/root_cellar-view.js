// How the Root Cellar looks (docs/DUNGEONS-2.md, "A dungeon's look"). Browser only.
// A brick cellar full of candles and pickle jars that is being eaten by a root. One number does it all: wildAt (0 = the
// cellar as it was built, 1 = nothing but root), painted into a small texture the walls, ground and ceiling read, and
// asked by everything that grows here. Shapes: root_cellar-kit.js. Props: root_cellar-models.js.
import * as THREE from 'three';
import { sample, rockAt, pitAt, ceilingAt, gradient, segDist } from '../cave.js';
import { rng } from '../rng.js';
import { wildAt } from './root_cellar.js';
import { Build, WET, skin, propMaterial, eyeMaterial, tile, uWild, WILD } from './root_cellar-kit.js';
import { MODELS, ROOT, ROOTPALE, EARTH, DARKOAK, OAK, STONE, BRINE, IRON, rootTo, hung, jar, candle, bottle, pickle } from './root_cellar-models.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const BAY = 4.2;                                 // from pier to pier along a brick wall
const L = {}, layers = () => { for (const n of ['pave_cobble', 'gnd_soil', 'gnd_earth', 'brick', 'stone_block', 'stone_rubble', 'stone_smooth', 'bark']) { const t = tile(n); L[n] = [t.layer.toFixed(1), t.size.map(v => (1 / v).toFixed(4)).join(', ')]; } return L; };
const T = (n, uv) => `tC(${L[n][0]}, (${uv}) * vec2(${L[n][1]}))`, N = (n, uv) => `tN(${L[n][0]}, (${uv}) * vec2(${L[n][1]}))`;

// ------------------------------------------------------------------ what is where (made first: the walls ask for it)
let W = null;                                     // { floor, wild(x, z), jars: where the great jar pours, grates: where daylight falls through a grating, hall: the throne hall's painted floor }
// (caveHash and caveNoise again, in numbers: a hole in the brick is the same hole for the shader and for the mesh)
const fr = v => v - Math.floor(v), hash2 = (x, y) => { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
const noise2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v); };
const goneBy = (w, al, y) => w * 1.55 - 0.42 + (noise2(al * 0.45 + 3, y * 0.6 + 3) - 0.5) * 1.05 + (y < 0.5 ? -0.1 : 0);      // > 0: the bricks have fallen out here
const CAM = 0.7071;
// Out in the lake, on the far side of the bridge as the camera sees it and ahead of whoever steps onto it: the spot the great jar pours on.
function jarSpot(floor, n) {
  const b = floor.bridges.find(b => b.room === n.i); if (!b) return null; const mx = (b.a[0] + b.b[0]) / 2, mz = (b.a[1] + b.b[1]) / 2, L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), fx = (b.b[0] - b.a[0]) / L, fz = (b.b[1] - b.a[1]) / L; let best = null, bs = -1e9;
  for (let i = 0; i < 40; i++) for (let d = 4.5; d < 9.5; d += 0.5) {
    const a = i / 40 * 6.283, ux = Math.cos(a), uz = Math.sin(a), x = mx + ux * d, z = mz + uz * d; if (pitAt(floor, x, z) > -1.5 || rockAt(floor, x, z) < 1.2) continue;
    let hid = 0; for (let q = 1.5; q < 6; q += 0.75) if (rockAt(floor, x - CAM * q, z - CAM * q) > 0.3 && pitAt(floor, x - CAM * q, z - CAM * q) > 0.3) hid++;      // ground it would hide from above
    const s = -(ux + uz) * CAM * 3.2 + (ux * fx + uz * fz) * 0.9 - Math.abs(d - 5.6) * 0.6 - hid * 0.3; if (s > bs) { bs = s; best = [x, z, -ux, -uz]; }
  }
  if (!best) return null; const [x, z, ux, uz] = best; let way = null, ws = -1e9;
  for (const k of [-1, 1]) { let gx = CAM * (0.42 + k) + ux * 0.3, gz = CAM * (0.42 - k) + uz * 0.3; const l = Math.hypot(gx, gz); gx /= l; gz /= l; const s = -Math.min(1.5, pitAt(floor, x - gx * 3.4, z - gz * 3.4)) - Math.max(0, rockAt(floor, x - gx * 5, z - gz * 5)) * 0.15 + (gx * ux + gz * uz) * 0.8; if (s > ws) { ws = s; way = [gx, gz]; } }
  return { x, z, gx: way[0], gz: way[1] };       // it lies across the picture, over the lake and into the wall
}
// The throne hall's floor, painted once: r the shadow of the ribs overhead, g the cracks the rot shows through (across from the throne: that half is the candles').
function hallMap(floor, r) {
  const n = floor.rooms.at(-1), S = 768, span = 2 * (n.r + 3), k = S / span, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
  const at = (a, d) => [S / 2 + Math.cos(a) * d * k, S / 2 + Math.sin(a) * d * k], line = (p, W, color, soft, grow = 1.6) => { for (let q = 0; q < soft; q++) { const f = (soft > 1 ? 1 + q / (soft - 1) * grow : 1) * k / 2, A = [], B = []; p.forEach((o, i) => { const u = p[Math.max(0, i - 1)], v = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, w = W(i / (p.length - 1), i) * f, x = -(v[1] - u[1]) / l * w, y = (v[0] - u[0]) / l * w; A.push([o[0] + x, o[1] + y]); B.unshift([o[0] - x, o[1] - y]); }); g.fillStyle = color; g.beginPath(); for (const o of A.concat(B)) g.lineTo(...o); g.fill(); } };
  for (const p of floor.props) if (p.name === 'rib') {
    const a0 = p.rot + 0.1, D = Math.hypot(p.x - n.cx, p.z - n.cz), way = (o, tw, d1) => { const q = []; for (let i = 0; i <= 10; i++) { const t = i / 10; q.push(at(a0 + o * t + Math.sin(t * 4 + p.v) * 0.05 + tw * t * t, lerp(D, d1, t))); } return q; };
    const taper = (a, b) => t => lerp(a, b, t); line(way(0, 0, 3.2), taper(0.8, 0.3), '#1a0000', 7, 2.4); line(way(0.12, 0.3, 6.2), taper(0.4, 0.1), '#160000', 6, 2.4); line(way(-0.1, -0.35, 5.2), taper(0.36, 0.1), '#160000', 6, 2.4);
  }
  const king = floor.props.find(p => p.name === 'throne'), far = king ? Math.atan2(n.cz - king.z, n.cx - king.x) : 0;
  for (let q = 0; q < 6; q++) {
    let a = far + (q - 2.5) * 0.62 + (r() - 0.5) * 0.3, d = n.r * (0.29 + r() * 0.06), bend = 0; const p = [at(a, d)], end = n.r * (0.55 + r() * 0.34), kids = [];
    while (d < end) { d += 0.13 + r() * 0.06; bend = clamp(bend * 0.90 + (r() - 0.5) * 0.17, -0.2, 0.2); a += (bend + (r() - 0.5) * 0.09) / d; p.push(at(a, d)); if (r() < 0.05 && p.length > 6) kids.push([a, d, r() < 0.5 ? 1 : -1]); }
    const w = 0.13 + r() * 0.13, wide = 0.22 + r() * 0.3, j = p.map(() => 0.45 + 0.75 * r()); line(p, (t, i) => (w * Math.exp(-(((t - wide) / 0.24) ** 2)) * j[i] + 0.05 * j[i]) * Math.min(1, t * 7) * Math.min(1, (1 - t) * 3), '#002600', 7, 3.2);
    for (const [a0, d0, sd] of kids) { let e = a0, f2 = d0, b2 = 0.10; const o = [at(e, f2)]; for (let i = 0, m = 9 + r() * 12; i < m; i++) { f2 += 0.10 + r() * 0.06; b2 = b2 * 0.93 + (r() - 0.5) * 0.05; e += sd * b2 / f2; o.push(at(e, f2)); } line(o, t => 0.085 * (1 - t) * (0.6 + 0.6 * r()), '#002600', 6, 2.8); }
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; return { tex: t, x: n.cx, z: n.cz, span };
}
function survey(floor, r) {
  const step = 2, w = Math.ceil(floor.w / step), h = Math.ceil(floor.h / step), d = new Uint8Array(w * h * 4), g = new Float32Array(w * h), mx = floor.w * floor.cell / w, mz = floor.h * floor.cell / h, x0 = floor.ox - floor.cell / 2, z0 = floor.oz - floor.cell / 2;
  for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i], R = 2.4; for (let j = Math.max(0, Math.floor((Math.min(a[1], b[1]) - R - z0) / mz)); j <= Math.min(h - 1, (Math.max(a[1], b[1]) + R - z0) / mz); j++) for (let q = Math.max(0, Math.floor((Math.min(a[0], b[0]) - R - x0) / mx)); q <= Math.min(w - 1, (Math.max(a[0], b[0]) + R - x0) / mx); q++) { const k = (j * w + q) * 4 + 2; d[k] = Math.max(d[k], 255 * clamp(1 - segDist(x0 + (q + 0.5) * mx, z0 + (j + 0.5) * mz, a, b) / R, 0, 1)); } }
  const wet = floor.props.filter(p => ['vat', 'brokenjar', 'crushed', 'shelfruin', 'tunruin'].includes(p.name)).map(p => { const [f, R] = { vat: [2.6, 4.4], crushed: [1.4, 3.2], shelfruin: [0.4, 1.5], tunruin: [1.2, 1.9] }[p.name] || [0, 1.7]; return [p.x + Math.sin(p.rot) * f, p.z + Math.cos(p.rot) * f, R]; });
  W = { floor };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = x0 + (i + 0.5) * mx, z = z0 + (j + 0.5) * mz, k = j * w + i; g[k] = wildAt(floor, x, z); const q = rockAt(floor, x, z); if (q < -7) { d[k * 4] = Math.round(g[k] * 255); continue; } if (g[k] < 0.48) { if (q < 0.9 && q > -3.5 && isle(x, z)) g[k] *= 0.15; } let s = 0; for (const [X, Z, R] of wet) { const a = x - X, b = z - Z, e = a * a + b * b; if (e < R * R) s = Math.max(s, 1 - Math.sqrt(e) / R); } d[k * 4] = Math.round(g[k] * 255); d[k * 4 + 1] = Math.round(clamp(s, 0, 1) * 255); let m = 0; for (const n of floor.rooms) { const a = x - n.cx, b = z - n.cz, R = n.r * 1.02 + 1.5, e = a * a + b * b; if (e < R * R) m = Math.max(m, Math.min(1, (R - Math.sqrt(e)) / 3)); } d[k * 4 + 3] = Math.round(m * 255); }
  const t = new THREE.DataTexture(d, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; uWild.value?.dispose(); uWild.value = t;
  const grates = []; for (const n of floor.rooms) { if (grates.length > 4 || n.act > 0 || n.type === 'gulf' || n.type === 'boss') continue; let best = null, bs = -9; for (let i = 0; i < 40; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * n.r * 0.72, x = n.cx + Math.cos(a) * q, z = n.cz + Math.sin(a) * q; if (rockAt(floor, x, z) < 2.4 || pitAt(floor, x, z) < 2.2 || floor.props.some(p => p.r > 0.3 && Math.hypot(p.x - x, p.z - z) < p.r + 1.5) || Math.hypot(x - floor.portal[0], z - floor.portal[1]) < 4) continue; const s = -(x - n.cx + z - n.cz) / n.r + r() * 0.8; if (s > bs) { bs = s; best = [x, z, r() * 3.14, r()]; } } if (n.i === 0) best = [n.cx, n.cz, r() * 3.14, r()]; if (best) grates.push(best); }
  const jars = []; for (const n of floor.rooms) if (n.type === 'gulf') { const j = jarSpot(floor, n); if (j) jars.push(j); }
  W = { floor, grates, jars, hall: hallMap(floor, r), wild: (x, z) => { const u = clamp((x - x0) / mx - 0.5, 0, w - 1.001), v = clamp((z - z0) / mz - 0.5, 0, h - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * w + i; return lerp(lerp(g[k], g[k + 1], a), lerp(g[k + w], g[k + w + 1], a), b); }, noise: null };
}
// How the wall stands: piers and shallow arches where the brick holds, bulging and leaning earth where it does not.
const lumpy = (x, y, z) => Math.sin(x * 0.83 + z * 0.51 + y * 1.7) * 0.5 + Math.sin(x * 0.37 - z * 0.94 + y * 0.9 + 2) * 0.5, fine = (x, y, z) => Math.sin(x * 2.3 + y * 3.1 + Math.sin(z * 1.9) * 1.3) * Math.sin(z * 2.1 - y * 2.2);
// Is this the skin of a small island of rock? Holes and arches would eat it through, so it stays a plain pillar.
let isleX = NaN, isleZ = NaN, isleV = 0;
function isle(x, z) {
  if (x === isleX && z === isleZ) return isleV;
  isleX = x; isleZ = z; isleV = 1;
  for (let i = 0; i < 12 && isleV; i++) { const c = Math.cos(i * 0.5236), s = Math.sin(i * 0.5236); let d = 1; while (d < 7.5 && rockAt(W.floor, x + c * d, z + s * d) < 0.05) d += 1.1; if (d >= 7.5) isleV = 0; }
  return isleV;
}
function wallOut(x, y, z, along) {
  const w = sm(0.3, 0.52, W.wild(x, z)), u = Math.abs(((along + BAY * 1.5) % BAY + BAY) % BAY - BAY / 2), top = y * 4.2, arch = top < 1.9 ? 1.6 - u : 1.6 - Math.hypot(u, top - 1.9);
  const gone = w > 0.99 ? 1 : goneBy(W.wild(x, z), along, top), brick = -0.36 * sm(0.0, 0.13, gone) + (y > 0.92 ? 0.14 : 0) + (y < 0.06 ? 0.07 : 0) - 0.3 * sm(-0.05, 0.25, arch), earth = lumpy(x, y * 2, z) * 0.42 + fine(x, y * 3, z) * 0.15 - 0.1 + 0.55 * y * y - 0.22 * Math.sin(y * 3.1) + 0.25 * (1 - sm(0, 0.2, y));
  if (isle(x, z)) return lerp((y > 0.86 ? 0.16 : 0) + (y < 0.09 ? 0.1 : 0) - 0.06 * sm(-0.05, 0.25, arch), Math.max(-0.2, Math.min(0.6, earth * 0.7)), w);
  return lerp(brick, Math.max(-0.7, Math.min(0.75, earth)), w);
}

// ------------------------------------------------------------------ the big surfaces
function floorMaterial(ctx) {
  layers();
  const boss = ctx.floor.rooms.at(-1), G = Array.from({ length: 5 }, (_, i) => new THREE.Vector4(...(W.grates[i] || [1e4, 1e4, 0, 0])));
  return skin(ctx, { key: 'floor', uniforms: { uBoss: { value: new THREE.Vector4(boss.cx, boss.cz, boss.r * 0.7, W.hall.span) }, uGrate: { value: G }, uHall: { value: ctx.keep(W.hall.tex) }, uRun: { value: new THREE.Vector4(...(ctx.floor.runner?.king || [1e4, 1e4]), ...(ctx.floor.runner?.door || [1e4, 1e4])) } }, pars: `uniform vec4 uBoss, uGrate[5], uRun; uniform sampler2D uHall;
    vec3 strip(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, q = p - a; float L = max(length(d), 0.01); d /= L; float t = dot(q, d); return vec3(q.x * d.y - q.y * d.x, t, max(-t, t - L)); }      // across, along, past its ends
    // a winding line drawn by noise: how far off it p is, in metres, and the way across it. Where the noise is flat it would spread out into webs: there it thins away to nothing (w)
    vec4 vein(vec2 q, float f, float s) { float e = 0.07, a = caveNoise(q * f + s); vec2 g = vec2(caveNoise((q + vec2(e, 0.0)) * f + s), caveNoise((q + vec2(0.0, e)) * f + s)) - a; float l = length(g) / e; return vec4((a - 0.5) / max(l, 0.2 * f), g / max(l * e, 1e-5), smoothstep(0.28 * f, 0.85 * f, l)); }
    // the roots at p: the way their round back leans (x, y), how high it stands (z), and how near the ground beside them is (w)
    vec4 rootMat(vec2 p, float w) { vec2 q = p + (vec2(caveNoise(p * 0.33 + 5.0), caveNoise(p * 0.33 + 27.0)) - 0.5) * 2.0; vec4 o = vec4(0.0);
      for (int i = 0; i < 2; i++) { float fi = float(i); vec4 v = vein(q, i == 0 ? 0.40 : 0.83, 7.0 + fi * 12.0); float R = (i == 0 ? 0.135 : 0.062) * w * v.w * (0.75 + 0.5 * caveNoise(p * 1.3 + fi * 9.0)) * smoothstep(0.36, 0.66, caveNoise(p * (0.31 + 0.16 * fi) + 71.0 - 38.0 * fi)); if (R < 0.006) continue; float a = v.x / R, h = sqrt(max(0.0, 1.0 - a * a)) * min(1.0, R / 0.05); if (h > o.z) o.xyz = vec3(v.yz * a, h); o.w = max(o.w, smoothstep(R + 0.03 + R * 0.9, R * 0.8, abs(v.x)) * min(1.0, R / 0.04)); }
      return o; }
    float stump(vec2 od) { return uBoss.z * 0.38 + (caveNoise(od * 1.9 + 11.0) - 0.5) * 1.1; }      // how far out the sawn middle of the hall reaches (the mesh of its bark asks the same)`, body: /* glsl */`
    vec2 p = vCave.xz; vec3 cf = caveField(p); vec4 wl = wildMap(p); float n1 = caveNoise(p * 0.42), n2 = caveNoise(p * 1.7 + 9.0), n3 = caveNoise(p * 5.3), beatN = heart();
    // small cobbles in the halls and along the walls; big worn flagstones out in the rooms
    vec2 pr = mat2(0.8, -0.6, 0.6, 0.8) * p; vec4 cob = ${T('pave_cobble', 'pr * 1.3')}, cobN = ${N('pave_cobble', 'pr * 1.3')}, fl = ${T('stone_block', 'pr.yx * 0.62')}, flN = ${N('stone_block', 'pr.yx * 0.62')};
    float flag = wl.a * 1.5 - 0.75 + (n1 - 0.5) * 1.5 + smoothstep(1.4, 3.0, cf.r) * 0.35, seam = smoothstep(0.10, 0.0, abs(flag)); flag = smoothstep(-0.03, 0.03, flag); cob = mix(cob, fl, flag); cobN = mix(cobN, flN, flag);
    float tread = smoothstep(0.15, 0.85, wl.b + (n2 - 0.5) * 0.3); vec4 soil = ${T('gnd_soil', 'p')}, soilN = ${N('gnd_soil', 'p')}, ea = ${T('gnd_earth', 'p')}, eaN = ${N('gnd_earth', 'p')};
    float lum = dot(cob.rgb, vec3(0.33));
    float k = smoothstep(0.30, 0.66, wl.r * 1.12 + (n1 - 0.5) * 0.62 + (n2 - 0.5) * 0.22 + 0.16 * smoothstep(0.9, 0.0, cf.r) + (0.5 - cobN.w) * 0.35 - (lum - 1.0) * 0.12);
    vec3 cc = mix(cob.rgb, vec3(1.0), 0.42) * mix(vec3(0.072, 0.062, 0.064), vec3(0.125, 0.096, 0.082), n1 * 0.6 + tread * 0.4) * (0.75 + 0.5 * n2) * mix(1.0, 0.45, seam);
    float lost = smoothstep(0.86, 0.89, caveNoise(pr * vec2(1.15, 1.4) + 50.0) + (n3 - 0.5) * 0.10) * (1.0 - tread); k = max(k, lost); cc *= 1.0 - 0.5 * smoothstep(0.78, 0.86, caveNoise(pr * vec2(1.15, 1.4) + 50.0)) * (1.0 - tread);      // stones are missing, and what grows below is coming up
    vec3 ec = mix(soil.rgb, ea.rgb, smoothstep(0.35, 0.65, n2)) * mix(mix(vec3(0.062, 0.040, 0.027), vec3(0.118, 0.072, 0.045), n1 * 0.7 + n3 * 0.3), mix(vec3(0.030, 0.026, 0.036), vec3(0.070, 0.056, 0.074), n1 * 0.7 + n3 * 0.3), smoothstep(0.5, 0.8, wl.r));      // (deep down the ground is damp and cold, so that the roots stand out of it)
    ec = mix(ec, ec * vec3(0.72, 1.02, 0.5) * 1.1, smoothstep(0.55, 0.8, caveNoise(p * 0.7 + 31.0)) * 0.55);
    // stones trodden into the bare earth, big and small, each with a lit back and the ground dark beside it: without them it is a smear between the paving and the roots
    vec3 peb = vec3(0.0); if (k > 0.02) { ec *= (0.84 + 0.32 * n3) * (0.88 + 0.24 * caveNoise(p * 13.0)); for (int i = 0; i < 2; i++) { float fi = float(i), f = i == 0 ? 1.55 : 3.7; vec2 g = p * f + fi * 17.0, id = floor(g); float h = caveHash(id + 3.0), h2 = caveHash(id + 41.0), R = (0.13 + 0.17 * h2); vec2 q = fract(g) - 0.5 - (vec2(h2, fract(h2 * 7.7)) - 0.5) * (1.0 - 2.0 * R - 0.12); q *= mat2(cos(h * 40.0), -sin(h * 40.0), sin(h * 40.0), cos(h * 40.0)); q.y *= 1.35; float d = mix(length(q), max(abs(q.x) * 0.95 + abs(q.y) * 0.45, abs(q.y) * 1.05), 0.55) + (n3 - 0.5) * 0.10, on = step(0.80 + 0.12 * fi, h * (0.45 + 1.1 * caveNoise((id + 0.5) / f * 0.8 + 77.0))) * smoothstep(0.5, 0.8, k), in0 = smoothstep(R, R - 0.045, d) * on; ec *= 1.0 - 0.55 * on * smoothstep(R + 0.12, R - 0.02, d); ec = mix(ec, mix(ec * 1.25 + 0.012, vec3(0.108, 0.086, 0.074), 0.35 + 0.4 * h2) * (0.55 + 0.75 * soil.r) * (1.0 - 0.35 * smoothstep(0.3, 1.0, d / R)), in0); vec2 bq = q / R; bq = vec2(bq.x * cos(h * 40.0) + bq.y * -sin(h * 40.0), bq.x * sin(h * 40.0) + bq.y * cos(h * 40.0)); peb = mix(peb, vec3(bq * smoothstep(0.2, 1.0, d / R) * 0.9, 1.0), in0); } }
    float grit = smoothstep(1.3, 0.1, cf.r + (n2 - 0.5) * 0.8) * (1.0 - k);                                          // dust and straw gather by the walls
    diffuseColor.rgb = mix(mix(cc, ec * 1.15, grit * 0.65), ec, k); gB = mix(cobN.xy, mix(soilN.xy, eaN.xy, 0.5), max(k, grit * 0.5)); gU = p; gH = mix(mix(cobN.w, 1.0, 0.45), soilN.w, k); gR = mix(cobN.z * mix(0.85, 0.6, tread), 0.95, k); gB *= mix(0.65, 1.0, k) * mix(1.0, 0.7, tread * (1.0 - k)); gB = mix(gB, peb.xy, peb.z * k); gR = mix(gR, 0.7, peb.z * k);
    // where the cellar has gone to earth the ground is woven through with roots: worn down, but they stand out of it
    float mat0 = smoothstep(0.52, 0.72, wl.r) * k;
    if (mat0 > 0.01) { vec4 rt = rootMat(p, 1.0 - 0.45 * tread); float on = smoothstep(0.0, 0.30, rt.z) * mat0; vec4 bk = ${T('bark', 'p * 1.3')};
      diffuseColor.rgb *= 1.0 - 0.62 * rt.w * mat0; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.050, 0.033, 0.024), vec3(0.205, 0.138, 0.082), rt.z * rt.z) * (0.45 + 0.6 * bk.r), on); gB = mix(gB, rt.xy * 1.25, on); gR = mix(gR, 0.75, on); gH = mix(gH, 1.0, on); }
    // the gutter that runs round every brick room, and what runs in it
    { float gd = cf.r - 0.92 - (n1 - 0.5) * 0.12, ch = smoothstep(0.17, 0.12, abs(gd)) * (1.0 - smoothstep(0.35, 0.5, wl.r + (n2 - 0.5) * 0.2)) * step(1.2, cf.g) * (1.0 - smoothstep(0.6, 0.9, wl.b)), wet = ch * smoothstep(0.13, 0.07, abs(gd)) * smoothstep(0.10, 0.22, wl.r + (n1 - 0.5) * 0.3); diffuseColor.rgb *= 1.0 - 0.72 * ch; gB += vec2(0.0); gR = mix(gR, 0.25, wet); gE += brineGlow(p * 0.9 + vec2(uTimeC * 0.12, 0.0), 0.10 * wet * smoothstep(0.35, 0.6, caveNoise(p * 0.45 + 3.0))); }
    // puddles on the brick: black, and they hold the candles
    float pud = smoothstep(0.70, 0.78, caveNoise(p * 0.55 + 71.0) + (n3 - 0.5) * 0.05) * (1.0 - k) * smoothstep(0.5, 1.4, cf.r); diffuseColor.rgb *= 1.0 - 0.62 * pud; gR = mix(gR, 0.2, pud); gB *= 1.0 - pud; gH = mix(gH, 1.0, pud);
    // daylight through a grating in the market's floor. Now and then somebody walks over it
    float day = 0.0; for (int i = 0; i < 5; i++) { vec2 d = p - uGrate[i].xy; if (dot(d, d) < 12.0) { float a = uGrate[i].z, c = cos(a), s = sin(a); d = mat2(c, -s, s, c) * d; float so = 0.10 + 0.05 * abs(d.y), box = smoothstep(1.0 + so, 1.0 - so, abs(d.x)) * smoothstep(1.7 + so, 1.7 - so, abs(d.y)), bars = smoothstep(0.13, 0.30, abs(fract(d.x * 2.5) - 0.5)) * smoothstep(0.04, 0.12, abs(abs(d.y) - 0.56)), wk = fract(uTimeC / 11.0 + uGrate[i].w), f = (wk - 0.5) * 16.0; vec2 q = d - vec2(sin(f * 4.0) * 0.18, f); day += box * mix(1.0, bars, 0.85) * (1.0 - 0.85 * smoothstep(0.75, 0.35, length(q * vec2(1.0, 0.55)))); } }
    gE += (diffuseColor.rgb * 0.8 + 0.012) * vec3(0.95, 1.25, 1.9) * day * 1.5;
    // the throne hall stands on the root's own wood: in the middle the sawn stump of it, split and mossy, inside a rim of bark; round that two worn terraces. Over it the shadow of the ribs, and rot in the cracks
    vec2 bp = p - uBoss.xy; float bd = length(bp) + (caveNoise(p * 0.5) - 0.5) * 1.3, ring = smoothstep(uBoss.z * 1.12 + 0.3, uBoss.z * 1.12 - 0.3, bd + (n3 - 0.5) * 0.8);
    if (bd < uBoss.w * 0.5) { vec2 hu = bp / uBoss.w + 0.5, jit = (vec2(caveNoise(p * 2.7 + 3.0), caveNoise(p * 2.7 + 43.0)) - 0.5) * 0.30 + (vec2(caveNoise(p * 9.0 + 13.0), caveNoise(p * 9.0 + 53.0)) - 0.5) * 0.13; vec4 hm = texture2D(uHall, hu); float shade = smoothstep(0.05, 0.75, hm.r) * smoothstep(uBoss.z * 0.24, uBoss.z * 0.72, bd); vec2 ey = isOrthographic ? uCam : normalize(cameraPosition.xz - p); vec2 cr = vec2(texture2D(uHall, hu + jit / uBoss.w).g, texture2D(uHall, hu + (jit + ey * 0.05) / uBoss.w).g);
      vec2 od = normalize(bp + 1e-4); if (ring > 0.0) { float bl = length(bp), sx = bl - stump(od), ba = atan(bp.y, bp.x), rg = bd * 0.62 + (caveNoise(p * 0.33) - 0.5) * 1.6, w1 = abs(fract(rg) - 0.5) * 2.0; vec4 bk = ${T('bark', `vec2(bd * 0.55, ba * ${(Math.round(2.5 * 6.2832 / tile('bark').size[1]) * tile('bark').size[1] / 6.2832).toFixed(5)})`)};      // (a whole number of repeats round the circle: no seam)
        float grain = caveNoise(vec2(bl * 5.0 + n2 * 1.5, ba * 5.0 + 40.0)), plate = caveNoise(vec2(rg * 0.9, 3.0) + od * 2.4); vec3 wood = mix(vec3(0.058, 0.040, 0.034), vec3(0.122, 0.080, 0.055), smoothstep(0.0, 0.8, w1) * (0.35 + 0.65 * plate)) * (0.70 + 0.30 * bk.r) * (0.72 + 0.5 * n2) * (0.75 + 0.45 * grain); vec2 lean2 = vec2(0.0);
        for (int i = 1; i < 3; i++) { float R = uBoss.z * (0.38 + 0.31 * float(i)) + (caveNoise(od * 2.2 + float(i) * 7.0) - 0.5) * 1.1 + (n3 - 0.5) * 0.16, x = bd - R; wood *= mix(1.0, 0.26, smoothstep(0.0, 0.06, x) * smoothstep(0.95, 0.08, x)) * (1.0 + 0.9 * smoothstep(-0.24, -0.05, x) * smoothstep(0.03, -0.01, x) * (0.4 + n2)); lean2 += od * smoothstep(-0.20, 0.0, x) * smoothstep(0.10, 0.04, x) * 0.7; }
        float moss = 0.0, wetS = 0.0;
        if (sx < 1.3) { float rr = bl * 3.1 + (caveNoise(od * 1.6 + 21.0) - 0.5) * 2.6 + (caveNoise(p * 1.1) - 0.5) * 0.5, id = floor(rr), f = fract(rr), hh = caveHash(vec2(id, 5.0)), line = smoothstep(0.62, 0.90, f) * smoothstep(1.0, 0.93, f) * (0.35 + 0.65 * hh), inK = smoothstep(uBoss.z * 0.36, 0.3, bl);
          vec3 cut = mix(vec3(0.158, 0.103, 0.060), vec3(0.074, 0.042, 0.028), inK) * (0.72 + 0.30 * hh) * (1.0 - 0.62 * line) * (0.80 + 0.40 * grain) * (0.82 + 0.36 * n1);      // sapwood outside, dark heart, a line for every year and no two years alike
          cut *= 1.0 - 0.25 * smoothstep(0.50, 0.58, caveNoise(p * vec2(0.9, 5.0) + 60.0)) * smoothstep(0.5, 0.7, caveNoise(p * 0.8 + 90.0));      // the marks of the saw
          float dk = 0.0, u = (ba / 6.28318 + 0.5) * 11.0, ci = floor(u), h1 = caveHash(vec2(ci, 17.0)), a1 = (0.5 + (h1 - 0.5) * 0.5 - fract(u)) / 11.0 * 6.28318 * bl + (caveNoise(vec2(bl * 1.3, ci * 7.0)) - 0.5) * 0.42 + (caveNoise(vec2(bl * 5.0, ci * 7.0)) - 0.5) * 0.10, from = uBoss.z * mix(0.05, 0.26, caveHash(vec2(ci, 31.0))), wd = 0.19 * (0.45 + 0.8 * h1) * smoothstep(from, uBoss.z * 0.40, bl); dk = smoothstep(wd, wd * 0.45, abs(a1)) * step(0.004, wd); float lipS = smoothstep(wd + 0.10, wd, abs(a1)) * (1.0 - dk) * step(0.004, wd);
          moss = smoothstep(wd + 0.55, wd * 0.8, abs(a1) + (n3 - 0.5) * 0.5) * smoothstep(0.42, 0.62, caveNoise(p * 0.9 + 33.0)) * (1.0 - dk) * smoothstep(from, from + 1.0, bl); wetS = dk; cut *= 1.0 + 0.45 * lipS; cut = mix(cut, vec3(0.010, 0.012, 0.004), dk);
          float bark = smoothstep(-0.05, 0.05, sx + (n3 - 0.5) * 0.10); vec3 rim = mix(vec3(0.034, 0.023, 0.019), vec3(0.150, 0.096, 0.060), smoothstep(0.35, 0.75, caveNoise(vec2(ba * 9.0 * 2.0, bl * 2.0)) * 0.7 + bk.r * 0.25)); cut *= 1.0 - 0.45 * smoothstep(-0.55, 0.0, sx); cut = mix(cut, rim, bark);
          float outK = smoothstep(0.42, 0.50, sx + (n2 - 0.5) * 0.25); wood = mix(cut, wood * mix(0.22, 1.0, smoothstep(0.40, 1.3, sx)), outK); wetS *= 1.0 - bark; moss *= 1.0 - bark; lean2 = mix(od * (f - 0.5) * 0.10, lean2, outK); }
        wood = mix(wood, vec3(0.040, 0.062, 0.018) * (0.5 + n3), moss * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, wood, ring); gB = mix(gB, lean2 + vec2(grain - 0.5, n3 - 0.5) * 0.12, ring); gR = mix(gR, 0.72, ring); gH = mix(gH, 1.0, ring); gE += vec3(0.20, 0.30, 0.025) * wetS * ring * smoothstep(0.35, 0.75, caveNoise(p * 1.7 + uTimeC * 0.12)) * (0.55 + 1.2 * heart()); }
      // a runner from the door over the middle to the throne: whoever comes in follows it with his eyes. Worn, torn, and burnt away where the light falls
      { vec3 s1 = strip(p, uRun.xy, uBoss.xy), s2 = strip(p, uRun.zw, uBoss.xy), s0 = s1.z < s2.z || (s1.z == s2.z && abs(s1.x) < abs(s2.x)) ? s1 : s2; if (max(s1.z, 0.0) + abs(s1.x) < max(s2.z, 0.0) + abs(s2.x)) s0 = s1; else s0 = s2;
        float ax = abs(s0.x) + (n3 - 0.5) * 0.10 + (n2 - 0.5) * 0.10, on = smoothstep(1.02, 0.98, ax) * smoothstep(0.15, 0.0, s0.z + (n3 - 0.5) * 0.7) * smoothstep(uBoss.z * 0.34, uBoss.z * 0.42, bd + (n3 - 0.5) * 1.4), worn = smoothstep(0.66, 0.74, caveNoise(p * 1.1 + 90.0) + (n3 - 0.5) * 0.22); on *= (1.0 - worn) * smoothstep(0.42, 0.55, length(bp) - stump(od));
        float weave = 0.82 + 0.18 * sin(s0.x * 62.0) * sin(s0.y * 62.0), hem = smoothstep(0.70, 0.73, ax) * smoothstep(0.88, 0.85, ax), dia = smoothstep(0.10, 0.06, abs(abs(fract(s0.y * 0.55) - 0.5) * 1.6 + abs(s0.x) - 0.42)); vec3 cl = mix(vec3(0.200, 0.026, 0.030), vec3(0.110, 0.014, 0.022), n2) * weave; cl = mix(cl, vec3(0.34, 0.20, 0.055) * weave, max(hem, dia * 0.8) * 0.85);
        float sh = smoothstep(1.35, 1.0, ax) * (1.0 - on) * step(s0.z, 0.2); diffuseColor.rgb *= 1.0 - 0.30 * sh; diffuseColor.rgb = mix(diffuseColor.rgb, cl, on); gR = mix(gR, 0.95, on); gB *= 1.0 - 0.6 * on; }
      diffuseColor.rgb *= 1.0 - 0.72 * shade; float lipC = smoothstep(0.16, 0.46, cr.x), halo = smoothstep(0.0, 0.40, texture2D(uHall, hu).g), live = 0.10 + 0.90 * smoothstep(0.30, 0.72, caveNoise(p * 0.55 + vec2(3.0, uTimeC * 0.05))), core = pow(smoothstep(0.45, 1.25, cr.y), 1.3) * smoothstep(0.45, 0.95, cr.x) * live * (0.15 + 1.1 * caveNoise(p * 4.1 + uTimeC * 0.2)); diffuseColor.rgb *= 1.0 - 0.45 * halo; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.010, 0.011, 0.003), lipC * 0.92); gB = mix(gB, vec2(0.0), lipC);
      gE += mix(vec3(0.13, 0.33, 0.02), vec3(0.70, 0.74, 0.14), core) * core * (0.40 + 0.10 * sin(uTimeC * 0.9 - bd * 0.8) + 2.0 * heart() * smoothstep(1.0, 0.2, bd / uBoss.w * 1.6)); }
    float mud = smoothstep(-0.25, 0.35, cf.b + (n2 - 0.5) * 0.7), pool = smoothstep(0.35, 0.8, cf.b + (n1 - 0.5) * 1.4 + (n3 - 0.5) * 0.25) * mud; mud *= 1.0 - ring; pool *= 1.0 - ring;
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.58, 0.48), mud); gR = mix(gR, 0.42, mud);
    // (the mud is churned: lumps that stand up and catch the light, hollows with black water in them, and a drying rim)
    float e1 = 0.06, m0 = caveNoise(p * 2.6 + n2) * 0.65 + caveNoise(p * 6.5) * 0.35, mx = caveNoise((p + vec2(e1, 0.0)) * 2.6 + n2) * 0.65 + caveNoise((p + vec2(e1, 0.0)) * 6.5) * 0.35 - m0, mz = caveNoise((p + vec2(0.0, e1)) * 2.6 + n2) * 0.65 + caveNoise((p + vec2(0.0, e1)) * 6.5) * 0.35 - m0, water = smoothstep(0.37, 0.31, m0 + (n1 - 0.5) * 0.25) * pool, lipM = smoothstep(0.05, 0.35, pool) * smoothstep(0.75, 0.4, pool);
    if (pool > 0.0) { vec3 mc = mix(vec3(0.046, 0.030, 0.019), vec3(0.098, 0.062, 0.036), smoothstep(0.25, 0.80, m0)) * (0.7 + 0.5 * soil.r) * (1.0 + 0.35 * lipM); mc = mix(mc, vec3(0.022, 0.017, 0.014), water); diffuseColor.rgb = mix(diffuseColor.rgb, mc, pool * 0.92); gR = mix(gR, mix(0.48, 0.12, water), pool); gH = mix(gH, 1.0, pool); }
    gB = mix(gB, mix(-vec2(mx, mz) * 3.6, vec2(sin(p.x * 3.0 + uTimeC * 0.8 + n2 * 6.0), cos(p.y * 3.4 - uTimeC * 0.7 + n2 * 5.0)) * 0.035, water), pool);
    float slick = max(wl.g * 1.1 - (n2 - 0.3) * 0.7, smoothstep(0.8, 0.0, cf.g + (n2 - 0.5) * 0.7) * 0.55); slick = smoothstep(0.12, 0.3, slick) * step(cf.g, 40.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.7, 0.18), slick * 0.8); gR = mix(gR, 0.42, slick * 0.9); gE += vec3(0.08, 0.12, 0.008) * slick * (0.45 + 0.55 * caveNoise(p * 2.2 + uTimeC * 0.25)) * smoothstep(0.0, 0.7, max(wl.g, 0.45 * smoothstep(0.9, 0.0, cf.g)));
    diffuseColor.rgb *= mix(0.35, 1.0, smoothstep(-0.1, 1.3, cf.r)) * mix(0.55, 1.0, smoothstep(0.0, 0.35, cf.g));
    `, light: '{ float h = distance(vCave.xz, uHero.xy); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.020, 0.024, 0.050); }' });
}
// Coursed brick with blind arches, that has fallen away brick by brick to show the earth behind.
function wallMaterial(ctx) {
  layers();
  return skin(ctx, { key: 'wall', cut: true, pars: 'varying vec2 vW;', vertex: 'vW = uv;', body: /* glsl */`
    vec2 q = vW; vec2 wl = wildAt(vCave.xz - vCaveN * 0.2); float al = q.x, y = q.y, y0 = y, tall = 1.0;
    // (seen from above the wall is cut lower than the rock behind it, and the last row of the mesh is drawn out between the two: how many metres of it there are to one of uv. That piece is cut earth, laid out in true metres)
    { vec3 px = dFdx(vCave), pz = dFdy(vCave); vec2 qx = dFdx(q), qz = dFdy(q); float dt = qx.x * qz.y - qz.x * qx.y; tall = length(pz * qx.x - px * qz.x) / max(abs(dt), 1e-7); } float drawn = smoothstep(1.25, 1.7, tall) * step(3.9, y);
    float u = mod(al + ${(BAY / 2).toFixed(2)}, ${BAY.toFixed(2)}) - ${(BAY / 2).toFixed(2)}, bay = floor((al + ${(BAY / 2).toFixed(2)}) / ${BAY.toFixed(2)});
    float d = y < 1.9 ? abs(u) - 1.55 : length(vec2(u, y - 1.9)) - 1.55, ring = step(0.0, d) * step(d, 0.3) * step(1.9, y), band = step(3.86, y);
    vec2 uvB = vec2(al, -y); float an = atan(u, y - 1.9) * 1.7; if (ring > 0.5) uvB = vec2(d + 0.02, an); 
    vec2 cell = ring > 0.5 ? vec2(floor(an / 0.15), 7.0) : vec2(floor(al / 0.25 + step(0.5, fract(y / 0.3)) * 0.5), floor(y / 0.15)); float hb = caveHash(cell + bay * 3.7), n1 = caveNoise(vec2(al * 0.45, y * 0.6) + 3.0), n2 = caveNoise(vec2(al, y) * 1.6);
    float gone = wl.r * 1.55 - 0.42 + (n1 - 0.5) * 1.05 + (hb - 0.5) * 0.10 + (caveNoise(vec2(al, y) * 11.0) - 0.5) * 0.07 + (y < 0.5 ? -0.1 : 0.0) + band * (caveHash(vec2(floor(al / 0.56), 23.0)) - 0.6) * 0.3, e = smoothstep(-0.02, 0.03, gone), lip = smoothstep(-0.10, 0.0, gone) * (1.0 - e), under = smoothstep(0.24, 0.0, gone) * e;
    vec4 b = tC(${L.brick[0]}, uvB * vec2(${L.brick[1]})), bn = tN(${L.brick[0]}, uvB * vec2(${L.brick[1]})), st = ${T('stone_block', 'vec2(al, -y)')}, sn = ${N('stone_block', 'vec2(al, -y)')};
    vec3 bc = b.rgb * mix(vec3(0.215, 0.105, 0.068), vec3(0.34, 0.185, 0.112), hb) * mix(0.75, 1.15, n1); if (ring > 0.5) bc *= 1.18;
    if (d < 0.0 && band < 0.5) { bc = mix(bc * 0.62, st.rgb * vec3(0.15, 0.115, 0.088), 0.0) * mix(0.30, 0.85, smoothstep(0.0, 0.8, -d)); }
    if (band > 0.5) { float cu = al / 0.56, ci = floor(cu), cf0 = min(fract(cu), 1.0 - fract(cu)) * 0.56, ch = caveHash(vec2(ci, 9.0)), ce = 4.60 + (ch - 0.5) * 0.14, yy = y - 3.86; vec4 sm = ${T('stone_smooth', 'vec2(al, -y)')};
      vec3 cs = sm.rgb * mix(vec3(0.150, 0.110, 0.080), vec3(0.240, 0.178, 0.126), ch) * mix(0.35, 1.0, smoothstep(0.004, 0.035, cf0)) * mix(0.35, 1.0, smoothstep(0.0, 0.05, yy)) * (1.0 + 0.35 * smoothstep(0.07, 0.0, abs(y - 4.20)));      // (the edge where front turns to top is worn pale)
      float past = smoothstep(ce - 0.02, ce + 0.02, y + (n2 - 0.5) * 0.10); past = max(past, drawn); vec4 so2 = ${T('gnd_soil', 'vCave.xz')}; if (drawn > 0.01) so2 = ${T('gnd_soil', 'vec2(al, -vCave.y)')}; bc = mix(cs, so2.rgb * vec3(0.092, 0.060, 0.042) * mix(mix(0.35, 1.0, smoothstep(ce, ce + 0.35, y)), 0.75 + 0.6 * smoothstep(0.35, 0.7, caveNoise(vec2(al * 0.5, vCave.y * 2.2))), drawn), past); bn = mix(vec4(0.0, 0.0, 0.9, 1.0), bn, 0.0); }
    float lime = smoothstep(0.62, 0.85, caveNoise(vec2(al * 0.8, y * 0.35) + 17.0)) * 0.45; bc = mix(bc, vec3(0.36, 0.31, 0.24) * (0.6 + 0.4 * b.rgb), lime * (1.0 - ring));
    y = mix(y, vCave.y, drawn); vec2 uvE = vec2(al, -y) + (n2 - 0.5) * 0.12; vec4 so = ${T('gnd_soil', 'uvE')}, son = ${N('gnd_soil', 'uvE')}, ea = ${T('gnd_earth', 'uvE.yx')}, ean = ${N('gnd_earth', 'uvE.yx')};
    float strat = caveNoise(vec2(al * 0.25, y * 2.1 + n1)); vec3 ec = mix(so.rgb, ea.rgb, smoothstep(0.4, 0.6, strat)) * mix(mix(vec3(0.105, 0.060, 0.036), vec3(0.27, 0.165, 0.092), strat), mix(vec3(0.074, 0.050, 0.048), vec3(0.185, 0.115, 0.088), strat), smoothstep(0.5, 0.8, wl.r));
    { float deepW = smoothstep(0.45, 0.7, wl.r), yb = y + (n1 - 0.5) * 1.5 + sin(al * 0.37) * 0.3, clay = smoothstep(0.34, 0.24, abs(yb - 1.55 - (n2 - 0.5) * 0.12)), mould = smoothstep(0.30, 0.22, abs(yb - 2.75 - (n2 - 0.5) * 0.15)) + smoothstep(0.16, 0.10, abs(yb - 0.75)); ec *= mix(vec3(1.0), vec3(1.75, 1.45, 1.10), clay * deepW * 0.8) * (1.0 - 0.62 * min(1.0, mould) * deepW);
      vec2 g = vec2(al / 2.6, y / 1.9) + vec2(0.0, caveHash(vec2(floor(al / 2.6), 3.0))), id = floor(g); float h1 = caveHash(id + 57.0), h2 = caveHash(id + 91.0); vec2 sq = (fract(g) - 0.5 - (vec2(h2, fract(h2 * 7.7)) - 0.5) * 0.4) * vec2(2.6, 1.9); float sr = 0.13 + 0.22 * h2, sd = length(sq * vec2(1.0, 0.85)) + (n2 - 0.5) * 0.12, on = step(0.52, h1) * deepW; ec = mix(ec, vec3(0.17, 0.11, 0.065) * (0.65 + 0.5 * sin(sd * 60.0) * sin(sd * 23.0)), on * smoothstep(sr + 0.11, sr + 0.07, sd)); ec *= 1.0 - 0.93 * on * smoothstep(sr + 0.02, sr - 0.05, sd) - 0.45 * on * smoothstep(sr + 0.26, sr + 0.12, sd) * step(sr + 0.10, sd); }
    vec4 ru = ${T('stone_rubble', 'uvE * 0.8')}, run = ${N('stone_rubble', 'uvE * 0.8')}; float stones = smoothstep(0.56, 0.66, caveNoise(vec2(al * 0.5, y * 0.8) + 40.0) + (ru.r - 1.0) * 0.10) * smoothstep(0.45, 0.65, wl.r); ec *= mix(1.0, 0.72, stones) * mix(0.62, 1.12, smoothstep(0.25, 0.75, caveNoise(vec2(al * 0.7 + y, y * 1.6) + 60.0))); son = mix(son, run, stones * 0.35);
    float hair = smoothstep(0.045, 0.0, abs(caveNoise(vec2(al * 2.6 + sin(y * 2.0) * 0.4, y * 0.7) + 5.0) - 0.5)) * smoothstep(0.3, 0.8, wl.r); ec = mix(ec, vec3(0.30, 0.21, 0.13), hair * 0.55);
    y = y0; diffuseColor.rgb = mix(bc * (1.0 - lip * 0.35), ec * (1.0 - under * 0.88), e); gB = mix(bn.xy, mix(son.xy, ean.xy, 0.5), e); gU = vec2(al, -y); gH = mix(bn.w, son.w, e) * (1.0 - under * 0.5); gR = mix(mix(bn.z, 0.9, 0.5), 0.95, e);
    float wet = smoothstep(0.7, 0.0, y - 0.25 + n2 * 0.6); diffuseColor.rgb *= mix(1.0, 0.5, wet) * mix(1.0, 0.72, smoothstep(2.6, 4.2, y)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 1.05, 0.55), wet * 0.6);
    `, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * brineUp(vCave, caveN);' }, { side: THREE.DoubleSide });
}
function capMaterial(ctx) {
  layers();
  return skin(ctx, { key: 'cap', cut: true, vertex: '{ float back = smoothstep(-0.45, -0.8, dot(aN, uCam)) * smoothstep(4.8, 2.8, -caveField(position.xz).r); transformed.y = min(transformed.y, position.y * mix(1.0, uLow, uCut * back)); }',      // (the kerb on the camera's side stays level well into the rock, so it has a clean edge)
    body: /* glsl */`
    vec2 p = vCave.xz; float r = -caveField(p).r; vec2 wl = wildAt(p); vec4 so = ${T('gnd_soil', 'p')}, sn = ${N('gnd_soil', 'p')}, fx = vec4(0.0); vec3 dx = dFdx(vCave), dy = dFdy(vCave), up = cross(dx, dy); float flatK = abs(up.y) / max(length(up), 1e-9), steep = smoothstep(0.80, 0.62, flatK); float n1 = caveNoise(p * 0.6), n2 = caveNoise(p * 2.0);
    vec3 c = so.rgb * mix(vec3(0.045, 0.029, 0.021), vec3(0.090, 0.056, 0.036), n1); float cope = 0.0; { vec4 sv = ${T('gnd_soil', 'vec2(abs(up.x) > abs(up.z) ? p.y : p.x, -vCave.y * 1.4)')}; c = mix(c, sv.rgb * mix(vec3(0.060, 0.040, 0.030), vec3(0.110, 0.072, 0.050), caveNoise(vec2((p.x + p.y) * 0.5, vCave.y * 3.0))), steep * 0.8); flatK = clamp(flatK + (n2 - 0.5) * 0.5 + (n1 - 0.5) * 0.3, 0.0, 1.0); }
    float rt = smoothstep(0.05, 0.0, abs(caveNoise(p * 0.55 + n2 * 0.25) - 0.5)) * smoothstep(0.35, 0.7, wl.r); c = mix(c, vec3(0.12, 0.08, 0.05), rt * 0.6);
    // The first metres round a room can be read: packed earth with stones in it, footings of old brick, cut ends of root, and far down the roots themselves running on.
    // (no lamp reaches here, so it carries a little light of its own, dying away in patches and never along the mesh)
    float nearC = smoothstep(-0.2, -0.7, dot(vCaveN, uCam)) * uCut, rr0 = r + (n1 - 0.5) * mix(2.0, 1.1, nearC) + (n2 - 0.5) * 0.9, seenK = smoothstep(mix(4.4, 1.9, nearC), 0.2, rr0), deepK = smoothstep(0.42, 0.75, wl.r); vec3 mat1 = so.rgb * mix(vec3(0.050, 0.036, 0.034), vec3(0.092, 0.064, 0.050), n2);
    { vec2 g = p * 1.25, id = floor(g), f = fract(g) - 0.5; float h = caveHash(id + 3.0) * smoothstep(0.30, 0.62, caveNoise(p * 0.55 + 14.0)), h2 = caveHash(id + 41.0); vec2 o = (vec2(h2, fract(h2 * 7.7)) - 0.5) * 0.45, q = f - o; float d = length(q) + (n2 - 0.5) * 0.08, R = 0.08 + 0.24 * h2 * h2, in0 = smoothstep(R, R - 0.05, d) * step(0.45, h), sha = smoothstep(R + 0.12, R, d) * step(0.45, h); vec3 thing = h > 0.80 ? mix(vec3(0.30, 0.20, 0.11), vec3(0.13, 0.08, 0.045), 0.5 + 0.5 * sin(d * 70.0)) : vec3(0.082, 0.070, 0.066) * (0.6 + 0.9 * clamp(dot(q, vec2(-0.7)) / R + 0.5, 0.0, 1.0)); mat1 *= 1.0 - 0.6 * sha; mat1 = mix(mat1, thing, in0); }
    { float cou = smoothstep(0.62, 0.68, caveNoise(p * 0.33 + 60.0)) * (1.0 - deepK); mat1 = mix(mat1, ${T('brick', 'p')}.rgb * vec3(0.135, 0.070, 0.048), cou); }
    { vec2 w0 = p + (vec2(caveNoise(p * 0.4 + 5.0), caveNoise(p * 0.4 + 27.0)) - 0.5) * 2.6; float e0 = 0.06, a0 = caveNoise(w0 * 0.42 + 7.0) - 0.5, wd = 0.075 * deepK + 1e-4, h0 = sqrt(max(0.0, 1.0 - a0 * a0 / (wd * wd))), a1 = caveNoise((w0 + vec2(-e0)) * 0.42 + 7.0) - 0.5, h1 = sqrt(max(0.0, 1.0 - a1 * a1 / (wd * wd))), rim = clamp(0.62 + (h0 - h1) * 1.6, 0.25, 1.4); float grain = 0.75 + 0.35 * caveNoise(p * vec2(7.0, 3.0)); mat1 *= 1.0 - 0.55 * smoothstep(0.0, 0.05, sqrt(max(0.0, 1.0 - a0 * a0 / (wd * wd * 2.4)))) * deepK; mat1 = mix(mat1, vec3(0.235, 0.155, 0.090) * grain * rim, smoothstep(0.05, 0.3, h0) * deepK); }
    // (all that is laid out as seen from above: down a cut face it would be drawn out into stripes that show every facet of the mesh. There it is beds of earth, lying level)
    { float st = smoothstep(0.90, 0.60, abs(up.y) / max(length(up), 1e-9)), yb = vCave.y + (n1 - 0.5) * 1.3 + (n2 - 0.5) * 0.25, along = (p.x - p.y) * 0.7; vec4 sv = ${T('gnd_soil', 'vec2((p.x - p.y) * 0.7, -vCave.y)')}; vec3 bed = sv.rgb * mix(vec3(0.050, 0.035, 0.032), vec3(0.088, 0.060, 0.046), caveNoise(vec2(along * 0.4, yb * 1.6))) * (1.0 - 0.45 * smoothstep(0.30, 0.18, abs(fract(yb * 0.62) - 0.5))); mat1 = mix(mat1, bed, st); flatK = mix(flatK, 0.62, st); }
    gE += mat1 * seenK * mix(vec3(0.62, 0.52, 0.62), vec3(0.72, 0.50, 0.40), n1) * mix(0.55, 1.0, smoothstep(0.2, 0.9, flatK)) * uCut;
    // (where the cut makes a step in the rock, its steep side is a little darker: cut earth, not a stretched picture of the top)
    diffuseColor.rgb = c * (smoothstep(2.7, 0.3, r) * 0.96 + 0.04) * mix(0.50, 1.0, smoothstep(0.15, 0.9, flatK)); gB = sn.xy; gU = p; gH = sn.w; gR = 0.95;` });
}
function ceilingMaterial(ctx) {
  layers();
  const boss = ctx.floor.rooms.at(-1);
  return skin(ctx, { key: 'ceil', uniforms: { uBoss: { value: new THREE.Vector4(boss.cx, boss.cz, boss.r, 0) } }, pars: 'uniform vec4 uBoss;', body: /* glsl */`
    vec2 p = vCave.xz; vec2 wl = wildAt(p); float n1 = caveNoise(p * 0.42), n2 = caveNoise(p * 1.6), hb = caveHash(floor(p / vec2(0.25, 0.15))); vec4 b = ${T('brick', 'p')}, bn = ${N('brick', 'p')}, so = ${T('gnd_soil', 'p')}, son = ${N('gnd_soil', 'p')};
    float gone = wl.r * 1.55 - 0.42 + (n1 - 0.5) * 1.05 + (hb - 0.5) * 0.14, e = smoothstep(-0.015, 0.015, gone), under = smoothstep(0.16, 0.0, gone) * e;
    diffuseColor.rgb = mix(b.rgb * mix(vec3(0.17, 0.08, 0.05), vec3(0.27, 0.135, 0.08), hb), so.rgb * mix(vec3(0.07, 0.043, 0.028), vec3(0.14, 0.085, 0.052), n2) * (1.0 - under * 0.7), e); gB = mix(bn.xy, son.xy, e); gU = p; gH = mix(bn.w, son.w, e); gR = 0.95;
    vec2 bp = p - uBoss.xy; float bd = length(bp), dome = smoothstep(uBoss.z + 1.5, uBoss.z - 1.5, bd);                        // over the throne the roof is root all through, and the light from the crack runs down its folds
    if (dome > 0.0) { float ba = atan(bp.y, bp.x) + sin(bd * 0.55 + vCave.y * 0.4) * 0.05, f1 = abs(sin(ba * 13.0 + n1 * 0.9)), f2 = abs(sin(ba * 37.0 + n1 * 2.0)); vec4 bk = ${T('bark', 'vec2(ba * 9.0, bd * 0.7 - vCave.y * 0.7)')}; float fold = pow(f1, 0.7) * (0.6 + 0.4 * f2);
      vec3 rt = mix(vec3(0.030, 0.018, 0.011), vec3(0.20, 0.125, 0.070), fold) * (0.75 + 0.35 * bk.r); diffuseColor.rgb = mix(diffuseColor.rgb, rt, dome); gB = mix(gB, vec2(0.0), dome * 0.7);
      gE += rt * vec3(1.15, 1.0, 0.45) * dome * (3.2 * exp(-bd * 0.42) + 0.22); }`, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * brineUp(vCave, vec3(0.0, -1.0, 0.0)) * 0.8;' });
}
const PIT = { level: -0.55 };
// The bank down to the brine: earth and rubble, wet, lit green from below.
function bankMaterial(ctx) {
  layers();
  return skin(ctx, { key: 'bank', body: /* glsl */`
    vec2 p = vCave.xz + vCave.y * vec2(0.5, 0.35); float y = -vCave.y, n1 = caveNoise(p * 0.8), n2 = caveNoise(p * 3.1); vec4 so = ${T('gnd_soil', 'p')}, sn = ${N('gnd_soil', 'p')}, ru = ${T('stone_rubble', 'p * 0.9')}, run = ${N('stone_rubble', 'p * 0.9')}; float st = smoothstep(0.42, 0.54, n1 + (ru.r - 1.0) * 0.12);
    diffuseColor.rgb = mix(so.rgb * vec3(0.105, 0.066, 0.040), ru.rgb * vec3(0.150, 0.120, 0.085), st) * mix(1.0, 0.55, smoothstep(0.15, 0.5, y)); gB = mix(sn.xy, run.xy, st); gU = p; gH = mix(sn.w, run.w, st); gR = mix(0.9, 0.3, smoothstep(0.05, 0.4, y));
    gE += diffuseColor.rgb * vec3(1.0, 1.5, 0.14) * smoothstep(-0.12, 0.55, y) * (0.7 + 0.5 * caveNoise(p * 1.4 + uTimeC * 0.3)); gE += brineGlow(p, 0.35) * smoothstep(0.50, 0.545, y + (n2 - 0.5) * 0.06);` }, { side: THREE.DoubleSide });
}
// Brine: bottle green and deep. Things hang in it; it is bright only at the bank, in a few drifting patches, and where the jar pours.
function brineMaterial(ctx) {
  const j = W.jars[0]; return skin(ctx, { key: 'brine', uniforms: { uJar: { value: j ? new THREE.Vector4(j.x, j.z, j.gx, j.gz) : new THREE.Vector4(1e4, 1e4, 1, 0) } }, pars: /* glsl */`uniform vec4 uJar;
    float gherkin(vec2 p, float cell, float seed) { vec2 id = floor(p / cell); float h = caveHash(id + seed), h2 = caveHash(id * 1.7 + seed + 5.0); if (h < 0.45) return 0.0; vec2 q = (fract(p / cell) - 0.5) * cell; float a = h2 * 6.28 + uTimeC * 0.05 * (h - 0.7), c = cos(a), s = sin(a); q = mat2(c, -s, s, c) * q; q.y += q.x * q.x * 0.35; float L = cell * 0.22; return smoothstep(0.10, -0.03, length(vec2(max(abs(q.x) - L, 0.0), q.y)) - cell * 0.10) * (0.75 + 0.25 * sin(q.x * 16.0) * sin(q.y * 14.0)); }`, body: /* glsl */`
    vec2 p = vCave.xz; float t = uTimeC, g = -caveField(p).g; vec3 ev = isOrthographic ? vec3(uCam.x, uPitch, uCam.y) : normalize(cameraPosition - vCave); vec2 par = -ev.xz / max(0.22, ev.y); par *= min(1.0, 2.2 / max(length(par), 0.01));
    vec2 fj = p - uJar.xy; float fd = length(fj), pour = exp(-fd * 0.55), rings = sin(fd * 6.5 - t * 7.0) * exp(-fd * 0.5);
    vec2 q = p + vec2(caveNoise(p * 0.6 + t * 0.10), caveNoise(p * 0.6 - t * 0.08 + 7.0)) * 1.1; float a = abs(caveNoise(q * 1.1 + t * 0.09) - 0.5), a2 = abs(caveNoise(mat2(0.8, -0.6, 0.6, 0.8) * q * 1.5 - t * 0.11 + 40.0) - 0.5), web = pow(max(0.0, 1.0 - a * 2.6) * max(0.0, 1.0 - a2 * 2.6), 3.5), patchy = smoothstep(0.60, 0.80, caveNoise(p * 0.16 + t * 0.02 + 21.0));
    float deep = smoothstep(0.1, 2.6, g); vec3 c = mix(vec3(0.060, 0.094, 0.008), vec3(0.004, 0.019, 0.006), deep); c += vec3(0.040, 0.072, 0.006) * patchy * (0.35 + 0.65 * caveNoise(p * 0.7 - t * 0.1)) + vec3(0.21, 0.29, 0.030) * pour * (0.75 + 0.25 * sin(t * 1.3));
    // what lies in it, dimmer the deeper: roots along the bottom, a sunken thing or two, great pickles nearer the top
    vec2 p2 = p + par * 1.5; float rt = smoothstep(0.075, 0.02, abs(caveNoise(p2 * 0.42 + 13.0) - 0.5)) * 0.55; c *= 1.0 - rt * deep; vec2 pk = p + par * 0.75 + vec2(sin(t * 0.13), cos(t * 0.11)) * 0.4; float g1 = gherkin(pk, 2.7, 3.0), g2 = gherkin(p + par * 1.25 + 1.3, 1.9, 11.0); c = mix(c, c * 0.42 + vec3(0.004, 0.010, 0.001), g2 * 0.7 * deep); c = mix(c, vec3(0.016, 0.034, 0.004) + vec3(0.09, 0.13, 0.012) * (pour + patchy * 0.4), g1 * 0.85 * smoothstep(0.6, 1.4, g));
    c += (vec3(0.30, 0.36, 0.035) * web * (0.22 + 0.75 * patchy + 1.3 * pour)) * mix(1.0, 0.7, deep);
    float hd = distance(p, uHero.xy); c += vec3(0.30, 0.38, 0.05) * max(0.0, sin(hd * 5.0 - t * 5.0)) * exp(-hd * 0.75) * 0.35 + vec3(0.42, 0.50, 0.10) * max(0.0, rings) * 0.55;       // it shivers as you pass
    float foam = smoothstep(0.34, 0.0, g + (caveNoise(p * 4.0 + t * 0.2) - 0.5) * 0.35), froth = smoothstep(1.35, 0.5, fd + (caveNoise(p * 5.0 - t * 1.6) - 0.5) * 1.1); c = mix(c, vec3(0.34, 0.40, 0.10), foam * 0.55); c = mix(c, vec3(0.72, 0.80, 0.30) * (0.6 + 0.6 * caveNoise(p * 9.0 + t * 2.0)), froth * 0.85);
    vec2 bc = p * 1.5; float bh = caveHash(floor(bc)), bt = fract(t * (0.10 + bh * 0.16) + bh * 9.0), bd = length(fract(bc) - 0.5 - (vec2(bh, fract(bh * 7.3)) - 0.5) * 0.5); c += vec3(0.30, 0.36, 0.10) * (smoothstep(0.035, 0.0, abs(bd - 0.03 - bt * 0.22)) * (1.0 - bt) + smoothstep(0.08, 0.05, bd) * step(bt, 0.12) * 1.5) * step(0.66, bh);      // bubbles come up, burst, and leave a ring
    gE = c; diffuseColor.rgb = vec3(0.02, 0.03, 0.004); gU = p; gB = vec2(a - 0.2, caveNoise(q * 1.6 - t * 0.2) - 0.5) * 0.45 + fj / max(fd, 0.1) * rings * 0.35; gR = 0.36;`, light: 'reflectedLight.indirectSpecular *= 0.35; reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.10));' });
}

// ------------------------------------------------------------------ light that is not a lamp
function extraLights(floor, r) {
  survey(floor, r); const out = [];
  // the brine lights its banks
  const at = []; for (let k = 0; k < floor.w * floor.h; k += 3) if (floor.pitKind && floor.pit[k] < -0.7 && floor.rock[k] > 0.3) at.push(k);
  for (let i = at.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[at[i], at[j]] = [at[j], at[i]]; }
  for (const k of at) { const x = floor.ox + (k % floor.w) * floor.cell, z = floor.oz + Math.floor(k / floor.w) * floor.cell; if (!out.some(l => Math.hypot(l.x - x, l.z - z) < 5.5)) out.push({ x, z, y: 0.4, color: '#9cc42c', power: 0.26, reach: 6, steady: true, seed: k % 100, real: false }); }
  for (const j of W.jars) out.push({ x: j.x, z: j.z, y: 1.9, color: '#c2de3a', power: 1.5, reach: 9.5, steady: true, seed: 3 });
  for (const [x, z] of W.grates) out.push({ x, z, y: 4.5, color: '#a9c0f0', power: 1.25, reach: 5.5, steady: true, seed: 2 });
  const front = (p, f) => [p.x + Math.sin(p.rot) * f, p.z + Math.cos(p.rot) * f];
  const lit = { shrine: [0.9, 1.3, '#ffa040', 2.3, 9], throne: [4.9, 1.8, '#ffae48', 2.2, 9.5], crushed: [1.5, 1.0, '#b4da28', 2.4, 8.5], nest: [1.4, 1.5, '#ffa040', 2.6, 9.5], avenue: [0.2, 0.7, '#ff9a3c', 1.25, 5], shelfruin: [0.6, 0.6, '#a8d020', 0.7, 4], tunruin: [1.7, 1.2, '#ffa850', 1.35, 6], vat: [2.4, 1.2, '#b4da28', 2.2, 9.5], press: [1.3, 1.2, '#e0c860', 1.5, 7], mound: [2.9, 2.5, '#ffa040', 4.6, 11.5], offering: [0.2, 0.7, '#ff9a3c', 1.0, 4.6], candlefloor: [0.25, 0.6, '#ff9a3c', 1.3, 5.5], brokenjar: [0.3, 0.7, '#a8d020', 1.2, 5.5], tun: [1.6, 0.9, '#ffb050', 1.0, 5], column: [1.8, 1.5, '#a0e040', 2.7, 10.5], shelf: [0.7, 1.1, '#c8c040', 0.55, 3.6], spudfall: [1.6, 2.2, '#ff9c50', 1.0, 6] };
  // (the strong ones are baked only, and light people through a weaker real one that hangs over the piece: a real lamp at breast height burns whoever steps in front of it white)
  for (const p of floor.props) { const l = lit[p.name]; if (l) { const [x, z] = front(p, l[0] * (p.s || 1)), big = l[3] > 1.4, c = { x, z, color: l[2], reach: l[4], steady: p.name === 'vat' || p.name === 'crushed', seed: p.v }; out.push({ ...c, y: l[1], power: l[3], real: !big && !/shelf|spudfall|avenue|tunruin|offering/.test(p.name) }); if (big) { const [X, Z] = front(p, Math.min(l[0] * 0.5, 1.2)); out.push({ ...c, x: X, z: Z, y: 3.3, power: 0.62, reach: 7 }); } } }
  const boss = floor.rooms.at(-1), king = floor.props.find(p => p.name === 'throne'); let q = 0;
  if (king) { const [x, z] = front(king, 2.4); out.push({ x, z, y: 4.6, color: '#ffc070', power: 1.7, reach: 8, steady: false, seed: 5, real: false }); }      // up on the back of it: a king's vegetables, not a black fan
  // (and its glow runs out over the floor to the middle: whoever cannot see the throne sees where it is)
  if (king) { const dx = boss.cx - king.x, dz = boss.cz - king.z, L = Math.hypot(dx, dz) || 1; for (const [d, w] of [[6.5, 1.9], [10, 1.3], [13.5, 0.8]]) out.push({ x: king.x + dx / L * d, z: king.z + dz / L * d, y: 2.4, color: '#ff9a40', power: w, reach: 8.5, steady: false, seed: 5, real: false }); }
  // In a deep room one light leads; the wall the camera looks at gets a weak one of the other hue, so that the roots stand out from the earth behind them
  for (const n of floor.rooms) if (n.act > 0 && /den|lair|side/.test(n.type)) {
    const green = (n.type === 'den' && n.act > 1) || (n.type === 'side' && n.act > 1); for (const da of n.type === 'side' ? [0] : [-0.55, 0.55]) { const a = Math.PI * 1.25 + da, ux = Math.cos(a), uz = Math.sin(a); let d = 1.5; while (d < n.r + 3 && rockAt(floor, n.cx + ux * d, n.cz + uz * d) > 1.3) d += 0.3; out.push({ x: n.cx + ux * d, z: n.cz + uz * d, y: 2.9, color: green ? '#8fc23a' : '#ff8a4a', power: 1.5, reach: 8, steady: true, seed: n.i, real: false }); }
    out.push({ x: n.cx, z: n.cz, y: 5, color: '#8070a0', power: 0.75, reach: n.r * 1.35, steady: true, seed: n.i, real: false });
  }
  for (const p of floor.props) if (p.name === 'rib') { const k = p.big > 1 ? 1.25 : 1, da = king ? p.rot - Math.atan2(king.z - boss.cz, king.x - boss.cx) : q++, warm = Math.cos(da) > 0.05; out.push({ x: p.x - Math.cos(p.rot) * 1.6, z: p.z - Math.sin(p.rot) * 1.6, y: 0.8, color: warm ? '#ff9240' : '#7ed23c', power: (warm ? 1.9 : 1.05) * k, reach: 7 * k, steady: !warm, seed: p.v, real: false }); }      // each rib lit from its foot: amber round the throne, brine across from it
  out.push({ x: boss.cx, z: boss.cz, y: 8, color: '#e6e2b0', power: 2.5, reach: 11, steady: true, seed: 1 });
  return out;
}

// ------------------------------------------------------------------ bridges: planks on pickle barrels, tied with rope and root
function bridge(ctx, b) {
  const { floor } = ctx, r = rng(Math.round(b.a[0] * 31 + b.a[1] * 17) | 0), dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], len = Math.hypot(dx, dz), B = new Build(r), w = b.w;
  B.at(b.a[0], 0, b.a[1], [0, Math.atan2(dx, dz), 0], 1, () => {
    for (let z = 0.05; z < len; z += 0.29) if (pitAt(floor, b.a[0] + dx * z / len, b.a[1] + dz * z / len) < 0.75) B.at((r() - 0.5) * 0.12, -0.075 - r() * 0.012, z, [0, (r() - 0.5) * 0.07, (r() - 0.5) * 0.014], 1, () => B.box(w + (r() - 0.4) * 0.35, 0.075, 0.262, { ...OAK, c: '#4a2c1a', c2: '#74482a', k: 0.5 + r() * 0.35 }, { b: 0.014, warp: 0.012 }));
    for (const s of [-1, 1]) B.at(s * (w / 2 - 0.25), -0.3, len / 2, null, 1, () => B.box(0.2, 0.22, len, DARKOAK));
    for (let z = 2.4; z < len - 1.5; z += 2.1) B.at(-w / 2 - 0.1, -0.52, z + r() * 0.4, [0, 0, -Math.PI / 2], 1, () => { const pr = []; for (let i = 0; i <= 6; i++) pr.push([0.36 * (0.82 + 0.18 * Math.sin(i / 6 * 3.14)), i / 6 * (w + 0.2)]); B.lathe([[0.001, 0], ...pr, [0.001, w + 0.2]], 12, { ...OAK, sw: true }); for (const t of [0.1, 0.9]) B.lathe([[0.3, t * w], [0.36, t * w + 0.02], [0.36, t * w + 0.08], [0.3, t * w + 0.1]], 12, IRON); });
    for (const s of [-1, 1]) {
      const X = s * (w / 2 + 0.12), post = []; for (let z = 0.2, n = Math.max(2, Math.round(len / 2.6)); post.length <= n; z += (len - 0.4) / n) post.push(z);
      post.forEach((z, i) => { B.at(X, -0.35, z, [0, r() * 0.3, (r() - 0.5) * 0.1], 1, () => { B.box(0.13, 1.25, 0.13, DARKOAK); if (i % 2 === 0 || i === post.length - 1) B.at(0, 1.25, 0, null, 1.25, () => bottle(B, 0.28)); }); if (i) { const p = post[i - 1], q = []; for (let k = 0; k <= 7; k++) { const t = k / 7; q.push([X, 0.76 - Math.sin(t * 3.14) * 0.2, lerp(p, z, t), 0.026]); } B.tube(q, 5, { c: '#6a5232', c2: '#a08450', s: 'cloth' }); } });
      const q = []; for (let k = 0; k <= 16; k++) { const t = k / 16; q.push([X * (1 + 0.1 * Math.sin(t * 9 + s)), -0.16 + Math.sin(t * 14 + s) * 0.14, -0.7 + t * (len + 1.4), 0.09 - 0.03 * t]); } B.tube(q, 7, ROOT, { knob: 0.12 });
    }
  });
  const m = new THREE.Mesh(ctx.keep(B.done()), propMaterial(ctx)); m.castShadow = m.receiveShadow = true; m.name = 'cave-bridge'; return m;
}

const GLSL = ctx => `#define CAVE_STEPS 0\n#define CAVE_CUT 1\n${ctx.GLSL}\n${WILD}`;      // the cave's helpers for a shader of our own
// a run of the wall's foot as [x, z, the way it faces x, z, metres along]
const walk = ({ v, g, at, closed }, O) => at.map((al, i) => { const q = v[i % v.length], n = g[i % v.length]; return [O[q * 2], O[q * 2 + 1], n[0], n[1], al]; });
// Where the brick has fallen out: loose bricks round the edge of every hole, a root through some, and the heap below (returned: props without a footprint).
function holes(ctx, near, wild) {
  const { floor, r, low } = ctx, { runs, O } = ctx.wallRuns, heaps = [], BR = { s: 'stone_smooth', g: 0.95 }, tone = ['#6e3a28', '#7e4630', '#5c3024', '#8a5238']; let n = 0;
  for (const run of runs) {
    const P = walk(run, O), L = P.at(-1)[4]; let c = 0, rested = -9, k = 0;
    for (let a = 0.12; a < L - 0.2; a += 0.25) {
      while (c < P.length - 2 && P[c + 1][4] <= a) c++; const p = P[c], q = P[c + 1], t = clamp((a - p[4]) / Math.max(1e-6, q[4] - p[4]), 0, 1), x = lerp(p[0], q[0], t), z = lerp(p[1], q[1], t), w = wild(x, z); if (w > 0.62) continue;
      let gx = lerp(p[2], q[2], t), gz = lerp(p[3], q[3], t); const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l; let low1 = 9;
      for (let y = 0.075, row = 0; y < 4; y += 0.15, row++) {
        const A = a + (row % 2) * 0.125, g = goneBy(w, A, y); if (g > 0.03) low1 = Math.min(low1, y); if (g < -0.075 || g > 0.10 || r() < (g > 0.02 ? 0.62 : 0.32) || n > (low ? 1500 : 4600)) continue; n++;
        const o = wallOut(x, clamp(y / floor.wallH, 0, 1), z, A), loose = g > 0.02, b = near(x, z); b.face = [gx, gz]; b.sink = 0; const deep = loose ? Math.min(0.06, o) + 0.02 + r() * 0.05 : o + r() * 0.045;
        b.at(x + gx * deep, y, z + gz * deep, [(r() - 0.5) * (loose ? 0.7 : 0.12), Math.atan2(gx, gz) + (r() - 0.5) * (loose ? 0.8 : 0.16), (r() - 0.5) * (loose ? 0.6 : 0.08)], 1, () => b.block(r() < 0.3 ? 0.12 : 0.235, 0.13, 0.16, { ...BR, c: tone[Math.floor(r() * 4)], k: 0.42 + r() * 0.42 }));
      }
      if (low1 < 2.6 && a - rested > 2.4 && w < 0.55) {
        rested = a; if (rockAt(floor, x + gx * 0.5, z + gz * 0.5) > 0.2 && pitAt(floor, x, z) > 0.8) heaps.push({ name: 'bricks', x: x + gx * 0.45, z: z + gz * 0.45, rot: Math.atan2(gx, gz), s: 0.9 + r() * 0.6, v: r.int(0, 9) });
        if (k++ % 2 === 0) { const b = near(x, z), y = Math.max(0.9, low1 + 0.5), o = wallOut(x, y / floor.wallH, z, a), sx = -gz, sz = gx, d = (r() - 0.5) * 1.4; b.face = [gx, gz]; b.sink = 0; b.tube([[x + gx * (o - 0.3), y + 0.35, z + gz * (o - 0.3), 0.13], [x + gx * (o + 0.22), y + 0.25, z + gz * (o + 0.22), 0.12], [x + gx * 0.26 + sx * d * 0.4, y - 0.25, z + gz * 0.26 + sz * d * 0.4, 0.09], [x + gx * 0.18 + sx * d * 0.8, y * 0.42, z + gz * 0.18 + sz * d * 0.8, 0.06], [x + gx * 0.34 + sx * d, 0.03, z + gz * 0.34 + sz * d, 0.02]], 7, r() < 0.3 ? ROOTPALE : ROOT, { knob: 0.12 }); }
      }
    }
  }
  return heaps;
}

// ------------------------------------------------------------------ everything else
function build(ctx) {
  const { floor, r, low } = ctx, wild = W.wild, boss = floor.rooms.at(-1), eyes = [], mine = [], add = (o, name) => { o.name = 'cave:' + name; ctx.add(ctx.own(o)); mine.push(o); return o; };
  const inst = propMaterial(ctx), fixed = propMaterial(ctx, { inst: false }), high = propMaterial(ctx, { inst: false, over: true });
  // Meshes built in place, a chunk of the map to each so that what is out of sight is not drawn.
  const chunks = new Map(), CH = 30, near = (x, z, x3 = '') => { const k = x3 + Math.floor(x / CH) + ',' + Math.floor(z / CH); if (!chunks.has(k)) chunks.set(k, new Build(r)); const b = chunks.get(k); b.sink = 0; b.face = null; return b; };

  // ---- the props: one geometry for each variant of a model, instanced; their eyes are gathered up
  const groups = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), d3 = new THREE.Vector3();
  const heaps = holes(ctx, near, wild);
  for (const p of [...floor.props, ...heaps, ...floor.lights.map(l => ({ ...l, y: 0, s: 1, v: l.seed }))]) { const list = MODELS[p.name]; if (!list?.length) continue; const k = p.name + '|' + (p.v || 0) % list.length; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
  for (const [k, items] of groups) {
    const [name, v] = k.split('|'), b = new Build(rng(name.length * 977 + name.charCodeAt(1) * 31 + +v)); MODELS[name][+v](b);
    const small = /sprouts|bricks|rubble|stray|candle|lamp|hamrack|avenue|offering/.test(name); mine.push(...ctx.instances(name, [{ geometry: ctx.keep(b.done()), material: inst, cast: !small && !low && !/shelf|spudcrate|sack|straw|rubble/.test(name) }], items.map(({ x, z, rot, s }) => ({ x, z, rot, s, y: 0 })), { chunk: small ? 40 : 44 }));
    for (const p of items) { M.compose(v3.set(p.x, 0, p.z), Q.setFromAxisAngle(Y, p.rot || 0), d3.set(p.s, p.s, p.s)); for (const e of b.eyes || []) { const a = new THREE.Vector3(e[0], e[1], e[2]).applyMatrix4(M), n = new THREE.Vector3(e[3], e[4], e[5]).transformDirection(M); eyes.push([a, n, e[6] * p.s, p.rot || 0, b.sink]); } }
  }

  // ---- the walls: piers where the brick stands, roots where it does not, and potatoes looking out of the earth
  const { runs: wallRuns, O } = ctx.wallRuns, WH = floor.wallH;
  for (const run of wallRuns) {
    const P = walk(run, O), al = P.at(-1)[4];
    if (al < 3) continue; let c = 0;
    const on = a => { a = run.closed ? ((a % al) + al) % al : clamp(a, 0, al - 0.01); if (P[c][4] > a) c = 0; while (c < P.length - 2 && P[c + 1][4] <= a) c++; const p = P[c], q = P[c + 1], t = clamp((a - p[4]) / Math.max(1e-6, q[4] - p[4]), 0, 1), gx = lerp(p[2], q[2], t), gz = lerp(p[3], q[3], t), l = Math.hypot(gx, gz) || 1; return [lerp(p[0], q[0], t), lerp(p[1], q[1], t), gx / l, gz / l]; };
    for (let a = BAY / 2; a < al - 0.4; a += BAY) {
      const [x, z, gx, gz] = on(a), w = wild(x, z); if (w > 0.44 || rockAt(floor, x + gx * 0.9, z + gz * 0.9) < 0.55) continue; const b = near(x, z); b.face = [gx, gz];
      const h = w > 0.33 ? 1 + r() * 2.4 : WH - 0.1; b.at(x + gx * 0.02, 0, z + gz * 0.02, [0, Math.atan2(gx, gz), 0], 1, () => { const S2 = { ...STONE, s: 'brick', c: '#553624', c2: '#8f6242' }; b.at(0, 0, 0, null, 1, () => b.box(0.86, 0.32, 0.62, STONE, { b: 0.04 })); b.at(0, 0.3, 0, null, 1, () => b.box(0.66, h - 0.3, 0.46, S2, { b: 0.03, grain: 'x' })); if (h > 3) { b.at(0, h - 0.62, 0.02, null, 1, () => b.box(0.84, 0.2, 0.64, STONE, { b: 0.05 })); b.at(0, h - 0.42, 0.04, null, 1, () => b.box(0.98, 0.42, 0.8, STONE, { b: 0.06 })); } else for (let k = 0; k < 4; k++) b.at((r() - 0.5) * 1.2, k < 2 ? h - 0.06 : 0, (r() - 0.2) * 0.6 + (k < 2 ? -0.2 : 0.3), [0, r() * 3, (r() - 0.5) * 0.5], 1, () => b.box(0.28, 0.12, 0.2, S2, { warp: 0.03 })); });
    }
    for (let a = r() * 2; a < al; a += (low ? 2.4 : 1.2) * (0.4 + r() * 1.4)) {           // stones that sit in the earth, half out of it
      const [x, z, gx, gz] = on(a), w = wild(x, z); if (w < 0.46 || r() > 0.35 + w * 0.6) continue; const b = near(x, z); b.face = [gx, gz]; b.sink = 0;
      for (let k = 0, y = 0.15 + r() * r() * 2.6, A = a; k < 1 + r() * 3; k++, A += 0.3 + r() * 0.35, y = Math.max(0.1, y + (r() - 0.5) * 0.7)) { const q = on(A), s = (0.14 + r() * r() * 0.42) * (y < 0.8 ? 1.15 : 0.85), o = wallOut(q[0], y / WH, q[1], A); b.at(q[0] + q[2] * (o - s * 0.18), y, q[1] + q[3] * (o - s * 0.18), [(r() - 0.5) * 0.6, Math.atan2(q[2], q[3]) + (r() - 0.5) * 0.6, (r() - 0.5) * 0.9], s, () => b.lump(1, 0.72, 0.6, 7, { c: '#33291f', c2: r() < 0.5 ? '#6e5f4c' : '#5c4c3e', s: 'stone_smooth', g: 0.95 }, { n: 0.2 })); }
    }
    for (let a = r() * 3; a < al - 1; a += 2.6 + r() * 2.4) {           // where the earth meets the roof, roots run along the top of it
      const [x, z, gx, gz] = on(a); if (wild(x, z) < 0.42 + r() * 0.1) continue; const len = Math.min(5 + r() * 5, run.closed ? al * 0.45 : al - a), R0 = 0.13 + r() * 0.24, ph = r() * 6, pts = []; for (let k = 0; k <= 11; k++) { const t = k / 11, A = a + len * t, q = on(A), y = 4.02 + Math.sin(t * 9 + ph) * 0.24 - 0.5 * Math.pow(Math.abs(t * 2 - 1), 6), o = wallOut(q[0], clamp(y / WH, 0, 1), q[1], A) + R0 * 0.2; pts.push([q[0] + q[2] * o, y, q[1] + q[3] * o, R0 * (0.35 + 0.65 * Math.sin(0.25 + t * 2.6))]); }
      const b = near(x, z); b.face = [gx, gz]; b.sink = 0; b.tube(pts, low ? 5 : 7, r() < 0.25 ? ROOTPALE : ROOT, { knob: 0.13, twist: 0.6 });
    }
    for (let a = r() * 2; a < al;) {
      let [x, z] = on(a); const w = wild(x, z), s0 = a; a += lerp(7, low ? 1.9 : 0.95, sm(0.12, 0.85, w)) * (0.5 + r()); if (w < 0.16 || (w < 0.4 && r() < 0.45)) continue;
      const big = r() < 0.36 * w, R0 = big ? 0.2 + r() * 0.26 * w : 0.045 + r() * 0.1 * (0.5 + w), pts = [], n1 = 8 + (big ? 3 : 0), drift = (r() - 0.5) * 3.4, ph = r() * 6, y0 = r() < 0.75 ? WH + 0.15 : 1.4 + r() * 2; let gg = null, ok = true;
      for (let k = 0; k <= n1; k++) { const t = k / n1, A = s0 + drift * t + Math.sin(t * 6 + ph) * 0.28, q = on(A), y = y0 * (1 - Math.pow(t, 1.25)), o = wallOut(q[0], clamp(y / WH, 0, 1), q[1], A) + R0 * (k ? 0.35 : -0.5) + (y0 < WH && !k ? -0.4 : 0); gg = q; pts.push([q[0] + q[2] * o, y + 0.02, q[1] + q[3] * o, R0 * (1 - 0.45 * t)]); }
      const run2 = 0.35 + r() * (0.5 + 0.5 * w) + R0 * 1.5, side = (r() - 0.5) * 1.4; let e = pts.at(-1); for (let k = 1; k <= 5; k++) { const t = k / 5, X = e[0] + (gg[2] + -gg[3] * side * t) * run2 * t, Z = e[2] + (gg[3] + gg[2] * side * t) * run2 * t; if (rockAt(floor, X, Z) < 0.1 || pitAt(floor, X, Z) < 0.15) break; pts.push([X, 0.01 - t * R0 * 0.4, Z, R0 * 0.55 * (1 - 0.85 * t)]); }
      const b = near(x, z); b.face = [gg[2], gg[3]]; b.sink = 0; b.tube(pts, big ? 9 : low ? 5 : 6, big ? (w > 0.75 && R0 > 0.3 ? { ...ROOT, e: -0.5 } : ROOT) : r() < 0.3 ? ROOTPALE : ROOT, { knob: 0.13, twist: 0.6 });
      if (!low && r() < 0.6) { const i = 2 + Math.floor(r() * 4), p = pts[i], q = on(s0 + drift * 0.6 + (r() - 0.5) * 3), y = Math.max(0.1, p[1] - 0.6 - r() * 1.6), o = wallOut(q[0], y / WH, q[1], s0) + 0.02; b.tube([[p[0], p[1], p[2], p[3] * 0.6], [lerp(p[0], q[0] + q[2] * o, 0.5) + gg[2] * 0.12, lerp(p[1], y, 0.4), lerp(p[2], q[1] + q[3] * o, 0.5) + gg[3] * 0.12, p[3] * 0.42], [q[0] + q[2] * o, y, q[1] + q[3] * o, 0.01]], 5, ROOTPALE); }
      if (r() < 0.42 * w) { const A = s0 + (r() - 0.5) * 2, q = on(A), y = 0.5 + r() * 2.3, o = wallOut(q[0], y / WH, q[1], A); b.at(q[0] + q[2] * (o + 0.02), y, q[1] + q[3] * (o + 0.02), [0, Math.atan2(q[2], q[3]), 0], 1.2 + r() * 1.1, () => { b.lump(0.2, 0.15, 0.11, 9, { c: '#5a3a22', c2: '#a87c4a', s: 'hide', g: 0.75 }, { n: 0.14 }); b.eye((r() - 0.5) * 0.1, 0.03, 0.1, 0, 0.12, 1, 0.055 + r() * 0.02); if (r() < 0.5) b.eye(0.1 * (r() < 0.5 ? -1 : 1), -0.03, 0.075, 0.5, 0, 0.8, 0.035); }); }
    }
  }

  // ---- the boss room: ribs of root up to a crack in the roof, more of them creeping in over the ground
  const ground = (b, pts, R, P) => b.tube(pts.map(([x, z], i) => { const t = i / (pts.length - 1); return [x, -R * (0.1 + 0.95 * t), z, R * (1 - 0.35 * t)]; }), 8, P, { knob: 0.12 });      // they go down into the floor: nobody trips on them
  // the great roots: out of the wall (or a rib's foot), down, half sunk along the floor and into it, with thinner ones wound round
  for (const p of floor.props) if (p.name === 'greatroot') {
    const b = near(p.x, p.z, 'h'), P = p.pts, n = P.length - 1, at = t => { const u = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(u)), f = u - i; return [lerp(P[i][0], P[i + 1][0], f), lerp(P[i][1], P[i + 1][1], f)]; }, fall = p.y0 > 2 ? 0.27 : 0.24, rad = t => lerp(p.R0, p.R1, t) * (1 + 0.35 * Math.exp(-t * 9)), high = t => { const R = rad(t); return t < fall ? lerp(p.y0, R * 0.28, 1 - Math.pow(1 - t / fall, 1.7)) : R * 0.26 - sm(0.52, 1, t) * (R * 1.3 + 0.10) + Math.sin(t * 13 + p.v) * R * 0.26 * (1 - t); }, [a0, a1] = [P[0], P[1]], L0 = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) || 1, bx = (a1[0] - a0[0]) / L0, bz = (a1[1] - a0[1]) / L0, side = t => { const u = at(t - 0.04), v = at(t + 0.04), l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l]; };
    const main = [[a0[0] - bx * 0.9, p.y0 + 0.25, a0[1] - bz * 0.9, p.R0 * 1.25]]; for (let i = 0; i <= 17; i++) { const t = i / 17, [x, z] = at(t); main.push([x, high(t), z, rad(t)]); } main.at(-1)[3] = 0.02; b.tube(main, low ? 9 : 14, { ...ROOT, c: '#7a5834', c2: '#b48c5a' }, { knob: 0.08, twist: 0.25 });
    for (let k = 0; k < (low ? 1 : 3); k++) { const q = [], o = k * 2.1 + p.v, R2 = [0.16, 0.11, 0.13][k]; for (let i = 0; i <= 17; i++) { const t = i / 17 * 0.94, [x, z] = at(t), [sx, sz] = side(t), a = o + t * (4.5 + k), R = rad(t) * 0.98; q.push([x + sx * Math.cos(a) * R, Math.max(-0.1, high(t) + Math.sin(a) * R * 0.95), z + sz * Math.cos(a) * R, R2 * (1 - 0.6 * t) * (i ? 1 : 0.4)]); } b.tube(q, 7, k === 1 ? { ...ROOT, e: -0.6 } : ROOTPALE, { knob: 0.13 }); }
    // (what branches off it leaves along it and winds away over the ground, half in the earth)
    for (let k = 0; k < 8; k++) { const t = 0.2 + k / 8 * 0.55, [x, z] = at(t), [sx, sz] = side(t), s = k % 2 ? 1 : -1, R = rad(t), l = 1.0 + r() * 1.5, fx = sz, fz = -sx, R3 = 0.17 - 0.09 * t, ph = r() * 6, q = [[x, high(t), z, R3 * 1.5]]; for (let i = 1; i <= 8; i++) { const u = i / 8, out = R * Math.min(1, u * 5) * 0.9 + l * Math.pow(u, 1.5) * 0.75, along = l * u * 0.95, wv = Math.sin(u * 7 + ph) * 0.16 * u, X = x + sx * s * (out + wv) + fx * along, Z = z + sz * s * (out + wv) + fz * along; if (rockAt(floor, X, Z) < 0.2 || pitAt(floor, X, Z) < 0.3) break; q.push([X, lerp(high(t) * 0.7, -R3 * 0.25, sm(0, 0.3, u)) - (R3 + 0.03) * 0.7 * u * u, Z, R3 * (1.1 - 0.85 * u)]); } if (q.length > 4) b.tube(q, 6, k % 3 ? ROOT : ROOTPALE, { knob: 0.14 }); }
    { const [x, z] = at(0.80), u = at(0.72), v = at(0.9), dir = Math.atan2(v[1] - u[1], v[0] - u[0]); for (let k = 0; k < 7; k++) { let a = dir + (k - 3) * 0.33 + (r() - 0.5) * 0.2, X = x, Z = z; const q = [], l = 0.9 + r() * 1.3, w = (r() - 0.5) * 0.35; for (let i = 0; i <= 7; i++) { const t = i / 7; q.push([X, high(0.80) * (1 - sm(0, 0.35, t)) + 0.05 - t * t * 0.14, Z, 0.085 * (1.1 - t)]); X += Math.cos(a) * l / 7; Z += Math.sin(a) * l / 7; a += w * 0.5 + (r() - 0.5) * 0.3; } b.tube(q, 6, k % 2 ? ROOT : ROOTPALE, { knob: 0.13 }); } }      // it frays out into the ground
    // the ground heaves up where it goes in, and a little along its sides
    for (let k = 0; k < 17; k++) { const t = k < 11 ? 0.78 + k * 0.02 : 0.3 + (k - 11) * 0.09, [x, z] = at(t), [sx, sz] = side(t), s = k % 2 ? 1 : -1, R = rad(t), o = k < 11 ? r() * 0.75 : R * (0.75 + r() * 0.35); b.at(x + sx * s * o, -0.04, z + sz * s * o, [0, r() * 6, 0], 1, () => { const g = k < 11 ? 0.10 + r() * r() * 0.30 : 0.3 + r() * 0.26; b.lump(g, k < 11 ? g * 0.62 : 0.09 + r() * 0.06, g * 0.8, 8, { ...EARTH, c: '#33261f', c2: '#6a4e3c' }, { n: 0.3, half: true }); }); }
    if (p.y0 > 2) for (let k = 0; k < 12; k++) { const a = k * 0.55 - 0.3, s = 0.16 + r() * 0.22, R = p.R0 * 1.35, X = a0[0] - bz * Math.cos(a) * R + bx * (0.05 + r() * 0.15), Z = a0[1] + bx * Math.cos(a) * R + bz * (0.05 + r() * 0.15), brick = wild(a0[0], a0[1]) < 0.6; b.at(k > 7 ? X + bx * (0.4 + r()) : X, k > 7 ? s * 0.3 : p.y0 - 0.25 + Math.sin(a) * R, k > 7 ? Z + bz * (0.4 + r()) : Z, [r(), r() * 6, r()], s, () => b.lump(1, 0.7, 0.8, 7, brick ? { c: '#5a3222', c2: '#8a5238', s: 'stone_smooth', g: 0.95 } : { c: '#3a2c26', c2: '#6e5a48', s: 'stone_smooth', g: 0.95 }, { n: 0.2 })); }      // what it broke on its way in
  }
  { const way = floor.runner ? [floor.runner.king, floor.runner.door].filter(Boolean).map(q => Math.atan2(q[1] - boss.cz, q[0] - boss.cx)) : [], b = near(boss.cx, boss.cz, 'g'), R = a => boss.r * 0.7 * 0.38 + (noise2(Math.cos(a) * 1.9 + 11, Math.sin(a) * 1.9 + 11) - 0.5) * 1.1; b.sink = 0;      // (the shader's stump(), in numbers)
    for (let a = r() * 0.4, k = 0; a < 6.3; k++) { const l = 0.42 + r() * 0.4, q = [], R0 = 0.17 + r() * 0.07; for (let i = 0; i <= 7; i++) { const t = i / 7, u = a + l * t, d = R(u) + 0.22 + (k % 2) * 0.10 + Math.sin(t * 9 + k) * 0.04; q.push([boss.cx + Math.cos(u) * d, -0.07 + 0.03 * Math.sin(t * 7 + k), boss.cz + Math.sin(u) * d, R0 * (0.35 + 0.65 * Math.sin(0.2 + t * 2.75))]); } const mid = a + l / 2; if (!way.some(w => Math.abs(Math.atan2(Math.sin(w - mid), Math.cos(w - mid))) < 0.36)) b.tube(q, 7, { ...ROOT, c: '#3e2a1c', c2: '#8a6440' }, { knob: 0.22 }); a += l * (0.72 + r() * 0.2); } }
  for (const p of floor.props) if (p.name === 'rib') {
    const thick = p.big || 1, ux = Math.cos(p.rot), uz = Math.sin(p.rot), D = Math.hypot(p.x - boss.cx, p.z - boss.cz), b = near(p.x, p.z), [gx, gz] = gradient(floor, floor.rock, p.x, p.z, 0.8), kind = p.v % 3, path = (o, R, tw, n = 15) => { const q = []; for (let i = 0; i <= n; i++) { const t = i / n, d = t < 0.28 ? D + 0.25 + 0.5 * Math.sin(t / 0.28 * 3.14) * 0.9 : lerp(D + 0.25, 1.9, Math.pow((t - 0.28) / 0.72, 1.35)), y = t < 0.28 ? -0.35 + t / 0.28 * 4.6 : 4.25 + Math.sin((t - 0.28) / 0.72 * 1.571) * 8.3, a = o + t * tw, rad = R * 1.1 * (1 - 0.4 * t), sx = -uz * Math.cos(a) * rad, sz = ux * Math.cos(a) * rad, si = Math.sin(a) * rad * 0.7, dd = i === 0 ? d - 0.35 : d; q.push([boss.cx + ux * (dd - si) + sx, y, boss.cz + uz * (dd - si) + sz, 0]); } return q; };
    b.face = [gx, gz]; b.sink = -7.4; const main = path(0, 0, 0); main.forEach((q, i) => { const t = i / 15; q[3] = 0.58 * thick * (1 - 0.45 * t) + 0.62 * thick * Math.exp(-t * 14) + (kind === 1 ? 0.1 : 0); }); b.tube(main, 13, { ...ROOT, c: '#7a5834', c2: '#a88254', e: -0.5 }, { knob: 0.1, twist: 0.3 });
    for (let k = 0; k < (low ? 1 : 3); k++) { const q = path(k * 2.1 + p.v, 0.78 * thick, 5 + k * 1.3); q.forEach((e, i) => { e[3] = 0.27 * thick * (1 - 0.55 * i / 15) + 0.12 * Math.exp(-i); }); b.tube(q, 7, k === 1 ? ROOTPALE : ROOT, { knob: 0.12 }); }
    b.sink = 0; b.face = null; const g = near(p.x, p.z, 'g'); for (let k = 0; k < 3; k++) { const q = [], L2 = 2.2 + r() * 2.6, a0 = p.rot + (k - 1) * 0.12, tw = (k - 1) * (0.2 + r() * 0.25); for (let i = 0; i <= 9; i++) { const t = i / 9, a = a0 + tw * t * t + Math.sin(t * 8 + p.v) * 0.03, d = D + 0.2 - L2 * t, X = boss.cx + Math.cos(a) * d, Z = boss.cz + Math.sin(a) * d; if (pitAt(floor, X, Z) < 0.3) break; q.push([X, Z]); } if (q.length > 3) ground(g, q, 0.2 + r() * 0.14, r() < 0.5 ? { ...ROOT, e: -0.6 } : ROOT); }
  }

  // the roof of the ball: roots off every wall that run together at the crack, and the light runs down them
  { const b = near(boss.cx, boss.cz, 'o'), N = low ? 14 : 26; b.sink = 0; for (let k = 0; k < N; k++) {
    const a0 = (k + (r() - 0.5) * 0.5) / N * 6.283, tw = (r() - 0.5) * 0.7, R0 = k % 3 ? 0.16 + r() * 0.16 : 0.34 + r() * 0.2, pts = []; let D = 2; while (D < boss.r + 6 && rockAt(floor, boss.cx + Math.cos(a0) * D, boss.cz + Math.sin(a0) * D) > -0.2) D += 0.4;
    for (let i = 0; i <= 15; i++) { const t = i / 15, d = lerp(D, 1.7, t), a = a0 + tw * t * t + Math.sin(t * 9 + k) * 0.035, x = boss.cx + Math.cos(a) * d, z = boss.cz + Math.sin(a) * d; pts.push([x, ceilingAt(floor, x, z) - R0 * 0.35 - Math.max(0, Math.sin(t * 5 + k * 2)) * 0.3, z, R0 * (1.1 - 0.55 * t)]); }
    b.tube(pts, R0 > 0.3 ? 9 : 6, k % 4 === 1 ? ROOTPALE : k % 5 === 2 ? { ...ROOT, e: -0.8 } : ROOT, { knob: 0.1, twist: 0.3 }); } }

  // ---- overhead: beams with things hanging from them, then roots. Only there for eyes on the ground
  const roof = near(0, 0, 'roof'); {
    const reachTo = (x, z, dx, dz) => { let d = 0; while (d < 24 && rockAt(floor, x + dx * d, z + dz * d) > 0.05) d += 0.25; return d; };
    const beam = (x, z, dx, dz, w, room = false) => { const a = reachTo(x, z, dx, dz), c = reachTo(x, z, -dx, -dz), len = a + c; if (len < 2.2 || len > 24) return; const X = x + dx * (a - c) / 2, Z = z + dz * (a - c) / 2, yaw = Math.atan2(dx, dz), b = near(X, Z, 'o'), y = room ? 4.75 : 4.02, WOOD = { ...DARKOAK, c: '#7a5232', c2: '#54382a', e: 0.10 };      // (lit from below: its underside is the warm side)
      const mouth = (X2, Z2) => floor.links.some(l => l.pts.some(o => Math.hypot(o[0] - X2, o[1] - Z2) < 2.5));
      b.at(X, y, Z, [0, yaw, (r() - 0.5) * 0.02], 1, () => { b.box(0.24, 0.26, len + 0.5, WOOD, { b: 0.05 }); if (!room) for (const s of [-1, 1]) b.at(0, -0.78, s * (len / 2 + 0.05), [-s * 0.8, 0, 0], 1, () => b.box(0.15, 0.98, 0.15, WOOD));
        // what hangs does so in bunches by the walls, out of the way of the eye
        if (room && len > 6) for (const s of [-1, 1]) { if (r() > 0.95 - w) continue; for (let q = 0.75 + r() * 0.3, k = 0; k < 3 && q < Math.min(2.4, len / 2 - 2.5); k++, q += 0.42 + r() * 0.25) { const Q2 = s * (len / 2 - q), hx = X + Math.sin(yaw) * Q2, hz = Z + Math.cos(yaw) * Q2, top = Math.min(y, ceilingAt(floor, hx, hz) - 0.1); if (mouth(hx, hz)) continue; b.at((r() - 0.5) * 0.3, top - y - 0.33, Q2, [0, r() * 6, 0], 1.1, () => hung(b)); } } }); };
    for (const n of floor.rooms) {
      const w = wild(n.cx, n.cz), dx = Math.cos(n.dir + 1.57), dz = Math.sin(n.dir + 1.57);
      if (w < 0.42) for (let q = -n.r + 2; q < n.r - 1; q += 4.4) { const x = n.cx + Math.cos(n.dir) * q, z = n.cz + Math.sin(n.dir) * q; if (rockAt(floor, x, z) > 0.8) beam(x, z, dx, dz, w, true); }
      if (w > 0.22 && n !== boss) for (let k = 0; k < n.r * 1.5 * w; k++) { const a = r() * 6.28, c = a + 2.2 + r() * 1.9, A = reachTo(n.cx, n.cz, Math.cos(a), Math.sin(a)), D = reachTo(n.cx, n.cz, Math.cos(c), Math.sin(c)), R0 = r() < 0.35 ? 0.3 + r() * 0.35 * w : 0.1 + r() * 0.12, pts = []; for (let i = 0; i <= 13; i++) { const t = i / 13, x = n.cx + lerp(Math.cos(a) * A, Math.cos(c) * D, t) * 1.04 + Math.sin(t * 7 + k) * 0.4, z = n.cz + lerp(Math.sin(a) * A, Math.sin(c) * D, t) * 1.04 + Math.cos(t * 6 + k) * 0.4; pts.push([x, Math.max(3.55 + R0, ceilingAt(floor, x, z) - 0.25 - R0 * 0.5 - Math.sin(t * 3.14) * r() * 0.35), z, R0 * (1 - 0.45 * t)]); } near(n.cx, n.cz, 'o').tube(pts, R0 > 0.25 ? 10 : 6, R0 > 0.25 && w > 0.6 ? { ...ROOT, e: -0.9 } : ROOT, { knob: 0.12, twist: 0.4 }); }
    }
    for (const n of floor.rooms) if (n.type === 'gulf') for (let k = 0; k < 3; k++) { const a = n.dir + 1.57 + (k - 1) * 0.5, sx = Math.cos(n.dir) * (k - 1) * 4.2, sz = Math.sin(n.dir) * (k - 1) * 4.2, X = n.cx + sx, Z = n.cz + sz, A = reachTo(X, Z, Math.cos(a), Math.sin(a)) + 0.8, D = reachTo(X, Z, -Math.cos(a), -Math.sin(a)) + 0.8; for (let m = 0; m < 3; m++) { const pts = [], R0 = m ? 0.24 : 0.75 + k * 0.12; for (let i = 0; i <= 16; i++) { const t = i / 16, d = lerp(-D, A, t), w = m ? 0.75 : 0, o = m * 3.1 + t * 7; pts.push([X + Math.cos(a) * d - Math.sin(a) * (Math.sin(t * 5 + k) * 0.8 + Math.cos(o) * w), 2.6 + Math.sin(t * 3.14) * (2.9 + k * 0.5) + Math.sin(o) * w, Z + Math.sin(a) * d + Math.cos(a) * (Math.sin(t * 5 + k) * 0.8 + Math.cos(o) * w), R0 * (1.15 - 0.4 * Math.sin(t * 3.14))]); } near(X, Z, 'o').tube(pts, m ? 7 : 13, m ? ROOTPALE : { ...ROOT, e: -0.35 }, { knob: 0.12, twist: 0.3 }); } }
    for (const l of floor.links) for (let i = 1; i < l.pts.length - 1; i++) { const [x, z] = l.pts[i], p = l.pts[i - 1], q = l.pts[i + 1], a = Math.atan2(q[1] - p[1], q[0] - p[0]) + 1.57; if (wild(x, z) < 0.4) beam(x, z, Math.cos(a), Math.sin(a), 0.5); else { const D = reachTo(x, z, Math.cos(a), Math.sin(a)), E = reachTo(x, z, -Math.cos(a), -Math.sin(a)), R0 = 0.16 + r() * 0.22, pts = []; if (D + E > 14) continue; for (let k = 0; k <= 9; k++) { const t = k / 9, d = lerp(-E - 0.3, D + 0.3, t); pts.push([x + Math.cos(a) * d + Math.sin(t * 5) * 0.4, 3.0 + Math.sin(t * 3.14) * 1.05, z + Math.sin(a) * d + Math.cos(t * 5) * 0.4, R0]); } near(x, z, 'o').tube(pts, 8, ROOT, { knob: 0.12 }); } }
    // rootlets and drips from every bare ceiling
    const n = low ? 200 : 520; for (let k = 0; k < n; k++) { const m = floor.rooms[Math.floor(r() * floor.rooms.length)], a = r() * 6.28, q = Math.sqrt(r()) * m.r, x = m.cx + Math.cos(a) * q, z = m.cz + Math.sin(a) * q, w = wild(x, z); if (r() > w * 1.1 || rockAt(floor, x, z) < 0.5) continue; const y = ceilingAt(floor, x, z) + 0.3, h = 0.6 + r() * r() * 2.2, o = r() * 6; near(x, z, 'o').tube([[x, y, z, 0.05], [x + Math.sin(o) * 0.08, y - h * 0.4, z + Math.cos(o) * 0.08, 0.03], [x + Math.sin(o + 1) * 0.12, y - h * 0.75, z, 0.018], [x + Math.sin(o + 2) * 0.16, y - h, z + 0.05, 0.004]], 4, { ...ROOTPALE, w: h * 0.6 }); }
  }

  // ---- the gulf: a pickle jar as big as a cart, held out over the lake by the root that took it, and still pouring
  const pours = [];                                 // { x, z, yaw, y0, y1, out, w0, w1 }: sheets of falling brine
  for (const { x, z, gx, gz } of W.jars) {
    const b = near(x, z, 'g'), yaw = Math.atan2(gx, gz), px = x - gx * 4.6, pz = z - gz * 4.6, tilt = [1.83, 0, 0]; b.sink = -9;
    b.at(px, 3.55, pz, [0, yaw, 0], 1, () => {
      b.at(0, 0, 0, tilt, 1, () => { jar(b, 1.85, 4.7, '#8fbc16', 0.8, { seg: 34, lid: false, rep: 1.6 }); b.lathe([[1.36, 4.05], [0.001, 4.02]], 26, { c: '#7ea80e', s: WET, e: 1.25 }); b.lathe([[1.37, 4.02], [1.5, 4.12], [1.5, 4.4], [1.36, 4.46]], 30, { c: '#5a7a3a', c2: '#b0d080', g: 0.12, e: 0.2 }); b.lathe([[1.9, 1.3], [1.93, 1.36], [1.93, 2.65], [1.9, 2.7]], 34, { c: '#7c6638', c2: '#c8b078', s: 'paper', g: 0.9 }); });
      // the root: a trunk up out of the brine, and arms round the glass
      rootTo(b, [-1.0, -5.2, -1.6], [0.4, -2.35, 0.9], 1.15, 0.8, ROOT, { n: 9, wig: 0.4, seg: 12 });
      for (const [q, R, P] of [[0.6, 0.42, { ...ROOT, e: -1 }], [1.9, 0.5, ROOT], [3.2, 0.34, { ...ROOT, e: -1 }]]) { const pts = []; for (let i = 0; i <= 15; i++) { const t = i / 15, a = -2.2 + t * 4.6 + q, rad = 1.95 + R * 0.45, lift = q * 0.98; pts.push([Math.sin(a) * rad, -Math.cos(a) * rad - q * 0.26 + 0.05, lift + Math.sin(t * 5 + q) * 0.25, R * (1.1 - 0.75 * t) * Math.min(1, 0.04 + t * 7)]); } b.tube(pts, 9, P, { knob: 0.13, twist: 0.4 }); }
      for (let k = 0; k < 5; k++) rootTo(b, [Math.sin(k * 1.3) * 0.9, -1.6, -0.5 + k * 0.5], [Math.sin(k * 1.3 + 0.7) * 2.6, -4.3, -1.6 + k * 1.1], 0.3, 0.13, k % 2 ? ROOT : ROOTPALE, { n: 8, wig: 0.35, sag: 0.3 });
      for (let k = 0; k < 4; k++) rootTo(b, [Math.cos(k * 1.7) * 1.2, 1.2, -0.6], [Math.cos(k * 1.7 + 0.5) * 3, 1 + k * 0.7, -4.5 - k * 0.6], 0.36, 0.5, ROOT, { n: 9, wig: 0.5 });
    });
    b.sink = 0; pours.push({ x: px, z: pz, yaw, y0: 2.55, y1: PIT.level, z0: 4.35, out: 0.85, w0: 1.5, w1: 2.1 });
  }
  for (const p of floor.props) if (p.name === 'vat') pours.push({ x: p.x, z: p.z, yaw: p.rot, y0: 1.5, y1: 0.03, z0: 1.3, out: 1.5, w0: 0.95, w1: 1.9, pool: true });
  if (pours.length) {
    const b = new Build(r); for (const q of pours) b.at(q.x, 0, q.z, [0, q.yaw, 0], 1, () => { b.sheet(14, 18, (i, j) => { const X = (i - 0.5) * lerp(q.w0, q.w1, j), bow = 0.25 - Math.pow(i - 0.5, 2), lip = Math.min(1, j / 0.12); return [X, j < 0.12 ? q.y0 + 0.05 * Math.sin(lip * 3.14) - lip * 0.05 : lerp(q.y0, q.y1, Math.pow((j - 0.12) / 0.88, 1.75)), q.z0 + q.out * Math.pow(j, 0.62) + bow * 1.3, i, j * 2, j]; }, { c: '#ffffff' }); if (q.pool) b.sheet(16, 10, (i, j) => { const a = (i - 0.5) * 3.1, d = 0.2 + j * 1.75 * (0.85 + 0.2 * Math.sin(a * 3)); return [Math.sin(a) * d * 1.15, 0.035 - j * 0.012, q.z0 + q.out - 0.1 + Math.cos(a) * d, i, 2 + j, j]; }, { c: '#ffffff' }, { flip: true }); });
    const m = skin(ctx, { key: 'fall', pars: 'varying vec2 vF;', vertex: 'vF = uv; transformed.xz += sin(uTimeC * 3.0 + uv.y * 6.0) * 0.03 * uv.y;', body: `float pooled = step(2.0, vF.y), y = vF.y, s = caveNoise(vec2(vF.x * 10.0 + sin(y * 3.0), y * 1.3 - uTimeC * 2.6)), s2 = caveNoise(vec2(vF.x * 26.0 + 3.0, y * 2.6 - uTimeC * 4.4));
      vec3 c = mix(vec3(0.085, 0.13, 0.010), vec3(0.62, 0.70, 0.12), smoothstep(0.35, 0.85, s) * 0.75 + s2 * s2 * 0.35); vec2 pc = vec2(vF.x * 3.2, y * 1.5 - uTimeC * 0.85), id = floor(pc); float h = caveHash(id + 4.0); vec2 q = fract(pc) - 0.5; q.x += (h - 0.5) * 0.4; c = mix(c, vec3(0.020, 0.040, 0.004), smoothstep(0.04, -0.04, length(vec2(q.x, max(abs(q.y) - 0.16, 0.0))) - 0.13) * step(0.55, h) * (1.0 - pooled) * 0.85);
      c += vec3(0.42, 0.46, 0.14) * smoothstep(0.30, 0.0, y); float foam = smoothstep(1.55, 2.0, y + s2 * 0.35) * (1.0 - pooled); c = mix(c, vec3(0.80, 0.86, 0.42), foam * 0.75); float ed = smoothstep(0.0, 0.10, vF.x) * smoothstep(1.0, 0.90, vF.x), al = ed * (0.80 + 0.2 * s);
      if (pooled > 0.5) { float d = y - 2.0; c = mix(brineGlow(vCave.xz, 0.75), vec3(0.72, 0.78, 0.36), smoothstep(0.26, 0.05, d + s2 * 0.12) * 0.8) + vec3(0.30, 0.34, 0.09) * max(0.0, sin(d * 26.0 - uTimeC * 6.0)) * (1.0 - d); al = smoothstep(1.0, 0.86, d + (caveNoise(vCave.xz * 4.0) - 0.5) * 0.25); }
      gE = c; diffuseColor = vec4(vec3(0.03, 0.04, 0.0), al); gR = 0.3;` }, { transparent: true, side: THREE.DoubleSide, depthWrite: false }); add(new THREE.Mesh(ctx.keep(b.done()), m), 'fall');
  }

  // ---- what floats: pickles, in every pool
  if (floor.pitKind) {
    { const taken = []; for (let k = 0, t = 0; t < 5000 && k < (low ? 30 : 80); t++) { const x = floor.ox + r() * floor.w * 0.5, z = floor.oz + r() * floor.h * 0.5, d = pitAt(floor, x, z); if (d < 0.05 || d > 0.5 || rockAt(floor, x, z) < 0.5 || taken.some(q => Math.hypot(q[0] - x, q[1] - z) < 1.1) || floor.bridges.some(b => [b.a, b.b].some(e => Math.hypot(x - e[0], z - e[1]) < 3.4))) continue; k++; taken.push([x, z]); const [gx, gz] = gradient(floor, floor.pit, x, z, 0.6), R = 0.06 + r() * 0.13, s1 = (r() - 0.5) * 1.6, b = near(x, z, 'g'); b.sink = 0; b.tube([[x + gx * 0.7, -R, z + gz * 0.7, R], [x + gx * 0.2, 0.02, z + gz * 0.2, R], [x - gx * 0.45 - gz * s1 * 0.2, -0.12, z - gz * 0.45 + gx * s1 * 0.2, R * 0.9], [x - gx * 0.9 - gz * s1 * 0.6, -0.42, z - gz * 0.9 + gx * s1 * 0.6, R * 0.7], [x - gx * 1.4 - gz * s1, -0.75, z - gz * 1.4 + gx * s1, R * 0.4]], 6, r() < 0.3 ? ROOTPALE : ROOT, { knob: 0.13 }); } }
    const its = []; for (let t = 0; t < 4000 && its.length < (low ? 50 : 130); t++) { const x = floor.ox + r() * floor.w * 0.5, z = floor.oz + r() * floor.h * 0.5; if (pitAt(floor, x, z) > -0.75 || rockAt(floor, x, z) < 0.6 || floor.bridges.some(b => Math.hypot(x - (b.a[0] + b.b[0]) / 2, z - (b.a[1] + b.b[1]) / 2) < 1.6)) continue; its.push({ x, z, y: PIT.level + 0.02, rot: r() * 6.28, s: 1.2 + r() * r() * 2.2 }); }
    const b = new Build(r); pickle(b, 0.36, 0.085); const m = skin(ctx, { key: 'afloat', vertex: 'float bo = instanceMatrix[3].x * 2.1 + instanceMatrix[3].z; transformed.y += (sin(uTimeC * 0.9 + bo) * 0.022 - 0.01); transformed.y += position.x * sin(uTimeC * 0.7 + bo) * 0.16;', body: 'float ln = caveNoise(vCave.xz * 9.0); diffuseColor.rgb = mix(vec3(0.018, 0.034, 0.005), vec3(0.085, 0.13, 0.018), ln); gR = 0.22; gE = vec3(0.05, 0.07, 0.005) * smoothstep(-0.25, -0.6, vCave.y);' });
    if (its.length) mine.push(...ctx.instances('afloat', [{ geometry: ctx.keep(b.done()), material: m, cast: false }], its));
    // a warm breath over the brine
    const f = ctx.fill(k => Math.min(-floor.pit[k] + 0.7, floor.rock[k] + 0.2)), P = []; for (let i = 0; i < f.pos.length; i += 2) P.push(f.pos[i], 0.35, f.pos[i + 1]);
    ctx.mesh(P, f.tri, null, null, ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: ctx.U, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 vP;\n${GLSL(ctx)}\nvoid main() { vec2 p = vP.xz; float g = caveField(p).g, n = caveNoise(p * 0.35 + uTimeC * 0.08) * 0.6 + caveNoise(p * 0.9 - uTimeC * vec2(0.13, 0.05)) * 0.4; gl_FragColor = vec4(vec3(0.42, 0.52, 0.10) * smoothstep(0.38, 0.85, n) * smoothstep(0.8, -0.9, g) * 0.05, 1.0); }` })), { receive: false, name: 'cave:steam' });
  }

  // ---- light from above: the hatch the hero came down, and the crack over the throne
  const shaft = (x, z, top, R0, R1, color, power, tilt) => { const g = ctx.keep(new THREE.CylinderGeometry(R0, R1, top, 40, 1, true)); g.translate(0, top / 2, 0); const m = ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) }, t: ctx.U.uTimeC }, vertexShader: 'varying vec2 vV; varying vec3 vN, vE; varying float vO; void main() { vV = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vE = -p.xyz; vO = projectionMatrix[3][3]; gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform vec3 c; uniform float t; varying vec2 vV; varying vec3 vN, vE; varying float vO; void main() { vec3 e = vO > 0.5 ? vec3(0.0, 0.0, 1.0) : normalize(vE); float f = pow(abs(dot(normalize(vN), e)), 1.8), a = vV.x * 6.283; float s = 0.55 + 0.25 * sin(a * 5.0 + t * 0.21) + 0.2 * sin(a * 13.0 - t * 0.33); f *= vO > 0.5 ? 1.0 : smoothstep(1.5, 7.0, length(vE)); gl_FragColor = vec4(c * f * s * smoothstep(0.0, 0.35, vV.y) * smoothstep(1.0, 0.7, vV.y), 1.0); }' })), o = new THREE.Mesh(g, m); o.position.set(x, 0, z); o.rotation.set(tilt, 0, tilt); o.renderOrder = 5; add(o, 'shaft'); return o; };
  const motes = (x, z, R, H, n, color) => { const p = [], s = []; for (let i = 0; i < n; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * R; p.push(x + Math.cos(a) * q, r() * H, z + Math.sin(a) * q); s.push(r()); } const g = ctx.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(s, 1)); const m = ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, t: ctx.U.uTimeC }, vertexShader: `attribute float s; uniform float t; varying float vA; void main() { vec3 p = position; p.y = mod(p.y - t * (0.08 + s * 0.12), ${H.toFixed(1)}); p.x += sin(t * 0.4 + s * 40.0) * 0.4; p.z += cos(t * 0.33 + s * 30.0) * 0.4; vA = 0.4 + 0.6 * sin(t * (0.6 + s) + s * 60.0); vec4 q = modelViewMatrix * vec4(p, 1.0); gl_PointSize = projectionMatrix[3][3] > 0.5 ? 2.0 + s * 2.0 : clamp(26.0 * (0.5 + s) / -q.z, 1.0, 9.0); gl_Position = projectionMatrix * q; }`, fragmentShader: 'uniform vec3 c; varying float vA; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(c * max(vA, 0.0) * smoothstep(0.5, 0.1, d), 1.0); }' })); const o = new THREE.Points(g, m); o.frustumCulled = false; add(o, 'motes'); };
  shaft(boss.cx, boss.cz, 14, 1.4, 3.6, '#dfe6a8', 0.26, 0.035); shaft(boss.cx, boss.cz, 14, 0.5, 1.7, '#f4f0c8', 0.24, 0.035); motes(boss.cx, boss.cz, 6, 9, low ? 60 : 160, '#e8e8a0');
  for (const [x, z, rot] of W.grates) { const o = shaft(x, z, 5.2, 1.05, 1.5, '#a8c4ff', 0.34, 0.0); o.scale.set(0.95, 1, 1.45); o.rotation.set(0, rot, 0); } if (W.grates[0]) motes(W.grates[0][0], W.grates[0][1], 2, 4.5, 40, '#dfe8ff');
  { // the gratings themselves, up in the vault
    const b = near(W.grates[0]?.[0] || 0, W.grates[0]?.[1] || 0, 'o'); for (const [x, z, rot] of W.grates) b.at(x, ceilingAt(floor, x, z) - 0.12, z, [0, rot, 0], 1, () => { b.sheet(1, 1, (i, j) => [(i - 0.5) * 2, 0.1, (j - 0.5) * 3.4, i, j, j], { c: '#aac8ff', e: 2.2 }, {}); for (const k of [-1, 1]) { b.at(k * 1.1, -0.05, 0, null, 1, () => b.box(0.24, 0.3, 3.8, STONE, { b: 0.04 })); b.at(0, -0.05, k * 1.8, null, 1, () => b.box(2.4, 0.3, 0.24, STONE, { b: 0.04 })); b.at(0, 0, k * 0.56, null, 1, () => b.box(2, 0.09, 0.09, IRON)); } for (let k = -2; k <= 2; k++) b.at(k * 0.4, 0, 0, null, 1, () => b.box(0.08, 0.08, 3.4, IRON)); });
  }
  // the gold behind the throne: it burns up with every knock of the heart
  for (const p of floor.props) if (p.name === 'throne') {
    const g = ctx.keep(new THREE.PlaneGeometry(11, 10)), m = ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: ctx.U, vertexShader: 'varying vec2 vV; varying float vF; void main() { vV = uv * 2.0 - 1.0; vec4 q = modelViewMatrix * vec4(position, 1.0); vec3 e = projectionMatrix[3][3] > 0.5 ? vec3(0.0, 0.0, 1.0) : normalize(-q.xyz); vF = smoothstep(0.12, 0.55, dot(normalMatrix * vec3(0.0, 0.0, 1.0), e)); gl_Position = projectionMatrix * q; }', fragmentShader: `varying vec2 vV; varying float vF;\n${GLSL(ctx)}\nvoid main() { vec2 q = vV - vec2(0.0, -0.10); float d = length(q * vec2(1.0, 0.95)), a = atan(q.x, q.y), ray = 0.55 + 0.45 * caveNoise(vec2(a * 7.0 + 20.0, uTimeC * 0.12)) + 0.35 * caveNoise(vec2(a * 17.0 + 50.0, -uTimeC * 0.17)); float b = 0.8 + 0.12 * sin(uTimeC * 0.9) + 0.45 * heart(); gl_FragColor = vec4(mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.74, 0.28), smoothstep(0.6, 0.1, d)) * pow(max(0.0, 1.0 - d), 1.6) * ray * b * 0.62 * vF, 1.0); }` })), o = new THREE.Mesh(g, m); o.position.set(p.x - Math.sin(p.rot) * 1.3, 4.7, p.z - Math.cos(p.rot) * 1.3); o.rotation.y = p.rot; o.renderOrder = 4; add(o, 'halo');
  }
  // drips, and crumbs of earth that come off the ceiling as you walk under it: one box of them that goes along with the hero
  { const n = low ? 60 : 170, pos = [], sd = []; for (let i = 0; i < n; i++) { pos.push(r() * 26, r(), r() * 26); sd.push(r(), r()); } const g = ctx.keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(sd, 2));
    const m = ctx.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...ctx.U, uWild }, vertexShader: `attribute vec2 s; varying vec4 vC;\n${GLSL(ctx)}\nvoid main() { vec2 c = uHero.xy; vec3 p = position; p.xz = mod(p.xz - c, 26.0) - 13.0 + c; float w = wildAt(p.xz).r, drip = step(0.62, s.x), T = 3.5 + 5.0 * s.y, t = mod(uTimeC + s.x * 37.0, T), y = 4.4 - 4.9 * t * t; p.y = max(y, 0.03); p.x += sin(s.y * 40.0) * 0.1 * t; float on = step(0.4, caveField(p.xz).r) * smoothstep(0.25, 0.5, w + 0.15 * drip) * step(-0.6, y); vC = mix(vec4(0.20, 0.13, 0.08, 1.0), vec4(0.62, 0.78, 0.20, 0.8), drip); vC.a *= on; vec4 q = viewMatrix * vec4(p, 1.0); gl_PointSize = on * (projectionMatrix[3][3] > 0.5 ? 2.5 : clamp((14.0 + 22.0 * s.x) / -q.z, 1.0, 6.0)) * step(1.6, -q.z + 9.0 * projectionMatrix[3][3]); gl_Position = projectionMatrix * q; }`, fragmentShader: 'varying vec4 vC; void main() { float d = length((gl_PointCoord - 0.5) * vec2(1.6, 1.0)); if (d > 0.45) discard; gl_FragColor = vec4(vC.rgb, vC.a); }' })), o = new THREE.Points(g, m); o.frustumCulled = false; add(o, 'crumbs'); }
  // the crack itself, a ring of torn root round a bright sky
  { const b = near(boss.cx, boss.cz, 'o'); b.at(boss.cx, 12.9, boss.cz, null, 1, () => { b.lathe([[1.9, 0], [0.001, -0.02]], 20, { c: '#f0f4d0', e: 4.5 }); for (let k = 0; k < 3; k++) { const q = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * 6.283; q.push([Math.cos(a) * (1.9 + k * 0.3 + Math.sin(a * 5 + k * 2) * 0.2), -0.35 + Math.sin(a * 4 + k * 2) * 0.25, Math.sin(a) * (1.9 + k * 0.3), 0.26]); } b.tube(q, 7, ROOT, { knob: 0.14 }); } }); }

  const over = [], tris = {}; for (const [k, b] of chunks) if (!b.empty) { const up = k[0] === 'o' || k[0] === 'r'; if (b.face === null && !up && b.n.length && b.n.length < b.p.length / 3 * 2) throw new Error('root cellar: mixed faces'); const m = new THREE.Mesh(ctx.keep(b.done()), up ? high : k[0] === 'g' || k[0] === 'h' ? inst : fixed); m.castShadow = !up && k[0] !== 'g'; m.receiveShadow = true; m.matrixAutoUpdate = false; add(m, up ? 'roof' : 'roots'); if (up) over.push(m); for (const e of b.eyes || []) eyes.push([new THREE.Vector3(e[0], e[1], e[2]), new THREE.Vector3(e[3], e[4], e[5]), e[6], 0, 0]); }

  // ---- all the eyes
  if (eyes.length) {
    const g = ctx.keep(new THREE.SphereGeometry(1, low ? 7 : 9, low ? 4 : 5)), m = eyeMaterial(ctx), cells = new Map(), c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = 0.2; c[i + 1] = 0.115; c[i + 2] = 0.055; } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    for (const e of eyes) { const k = Math.floor(e[0].x / 40) + ',' + Math.floor(e[0].z / 40); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(e); }
    for (const a of cells.values()) { const im = new THREE.InstancedMesh(g, m, a.length); a.forEach(([p, n, R], i) => { Q.setFromUnitVectors(Y, n); im.setMatrixAt(i, M.compose(p, Q, v3.set(R, R * 0.8, R))); }); im.matrixAutoUpdate = false; im.computeBoundingSphere(); add(im, 'eyes'); }
  }
  // what the fog has swallowed is not drawn (nor its shadow): checked as the hero moves
  const seen = mine.filter(o => o.isMesh).map(o => { if (!o.isInstancedMesh && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const s = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere; return { o, x: s.center.x + o.position.x, z: s.center.z + o.position.z, r: s.radius, up: over.includes(o), cast: o.castShadow, little: /bricks|rubble|sprouts|stray|straw|eyes/.test(o.name) }; });
  return {
    update(dt, { above, hero }) { ctx.parts.cap.visible = above;      // (the ceiling hides the rock's top from the ground)
      const x = hero?.x ?? 0, z = hero?.z ?? 0, far = above ? 30 : low ? 25 : 36; for (const q of seen) { const d = Math.hypot(q.x - x, q.z - z) - q.r; q.o.visible = d < (q.little ? far * 0.7 : far) && !(q.up && above); q.o.castShadow = q.cast && d < 15; } },
    dispose() { uWild.value?.dispose(); uWild.value = null; W = null; },
  };
}

const none = () => [];
export default {
  look: {
    theme: { hemi: ['#6a669c', '#30283c', 0.5], key: ['#b0b4dc', 0.5], exposure: 1.6, sat: 1.06, contrast: 1.07, vignette: 0.36, bloom: 0.75, bg: '#0a0705', fog: '#120c08', shade: '#3a2c4c', glow: '#ffcf8c', fogNear: 9, fogFar: 46, weather: [['motes', '#ffd890', 70]] },
    hero: ['#ffdcae', 4.6],
    light: { power: 2.7, reach: 8, ambient: '#12101c', real: 15, realReach: 10, shafts: false },
  },
  surfaces: { floor: { material: floorMaterial }, wall: { material: wallMaterial, profile: wallOut, uv: true, skirt: 0 }, cap: { material: capMaterial, rough: 0.35 }, ceiling: { material: ceilingMaterial }, pit: { level: PIT.level, material: bankMaterial, fluid: brineMaterial } },
  models: Object.fromEntries(Object.keys(MODELS).map(k => [k, none])),          // build() stands them itself, by variant
  bridge, extraLights, build,
};
