// Aisle of the Damned: the wild mushrooms that grow on the ground (Mycology), sculpted and painted in code.
//
//   buildPatch(tier, seed)      -> THREE.Group, a patch growing out of the ground, about 1.6 m across
//   buildMushroom(item)         -> THREE.Group, one picked mushroom lying where it was dropped
//   WILD, wildSpecies(tier, seed), buildSpecies(id, seed)
//
// Three species a tier. Low zones grow mushrooms you could find in a real wood; the higher the ground, the stranger,
// until tiers 4 and 5 grow things no field guide has. A patch shows its zone's tier and nothing else: the species is
// picked from where it stands, never from what the mushroom will turn out to be (the kind is rolled when it is picked,
// js/items.js), so nobody can read a patch for its worth.
//
// A species is one 1024 x 512 sheet (cap seen from above as a disc, gills, stem, eight plain swatches), painted as
// colour, bump and glow, and one merged mesh. Sheets and meshes are made once and shared by every patch.
import * as THREE from 'three';
import { rng, canvas, tex, mix, rgba } from './fish-models.js';
import { MATERIALS, UNIDENTIFIED } from './items.js';

const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wob = (a, s) => Math.sin(a * 2 + s) * 0.5 + Math.sin(a * 3 + s * 2.3) * 0.32 + Math.sin(a * 5 + s * 4.1) * 0.18;

// ------------------------------------------------------------------ the sheet
const W = 1024, H = 512, C = 256, R = 246;                                   // the cap's disc: centre and radius
const UND = { x: 520, y: 4, w: 500, h: 212 }, STM = { x: 520, y: 224, w: 500, h: 212 }, SWY = 446, SWH = 62;
const capUv = (a, s) => [(C + Math.cos(a) * s * R) / W, 1 - (C + Math.sin(a) * s * R) / H];
const boxUv = (b, u, v) => [(b.x + u * b.w) / W, 1 - (b.y + v * b.h) / H];
const swUv = (i, u = 0.5, v = 0.5) => [(520 + (i + 0.2 + 0.6 * u) * 62) / W, 1 - (SWY + SWH * (0.2 + 0.6 * v)) / H];

function sheet(S) {
  const c = canvas(W, H), b = canvas(W, H), e = S.glow ? canvas(W, H) : null, r = rng(S.seed || 5);
  const g = c.getContext('2d'), gb = b.getContext('2d'), ge = e?.getContext('2d');
  gb.fillStyle = '#808080'; gb.fillRect(0, 0, W, H); if (ge) { ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H); }
  g.fillStyle = S.cap.at(-1)[1]; g.fillRect(0, 0, W, H);
  const all = f => { f(g, 0); f(gb, 1); if (ge) f(ge, 2); };
  // cap: rings of colour, soft clouds, fibres from the middle out
  const rg = g.createRadialGradient(C, C, 0, C, C, R + 8); for (const [at, col] of S.cap) rg.addColorStop(at, col); g.fillStyle = rg; g.fillRect(0, 0, 512, H);
  g.save(); gb.save(); ge?.save(); for (const q of [g, gb, ge]) if (q) { q.beginPath(); q.arc(C, C, R + 9, 0, TAU); q.clip(); }
  for (let i = 0; i < 70; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R, q = 14 + r() * 60, x = C + Math.cos(a) * d, y = C + Math.sin(a) * d, l = g.createRadialGradient(x, y, 0, x, y, q); l.addColorStop(0, r() < 0.5 ? 'rgba(255,240,215,0.10)' : 'rgba(20,0,30,0.12)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(x - q, y - q, q * 2, q * 2); }
  for (let i = 0; i < (S.fibres ?? 420); i++) { const a = r() * TAU, d0 = R * (0.1 + r() * 0.75), l = R * (0.06 + r() * 0.2), light = r() < 0.5; all((q, k) => { if (k === 2) return; q.strokeStyle = k ? `rgba(${light ? 190 : 60},${light ? 190 : 60},${light ? 190 : 60},0.35)` : light ? 'rgba(255,245,225,0.13)' : 'rgba(25,5,20,0.15)'; q.lineWidth = 1 + (i % 3) * 0.6; q.beginPath(); q.moveTo(C + Math.cos(a) * d0, C + Math.sin(a) * d0); q.lineTo(C + Math.cos(a + 0.03) * (d0 + l), C + Math.sin(a + 0.03) * (d0 + l)); q.stroke(); }); }
  const pen = { g, gb, ge, r, C, R, polar: (a, s) => [C + Math.cos(a) * s * R, C + Math.sin(a) * s * R] };
  S.paint?.(pen);
  for (const q of [g, gb, ge]) q?.restore();
  // gills: hundreds of blades, long and short; pores instead for a bolete
  { const { x, y, w, h } = UND, l = g.createLinearGradient(0, y, 0, y + h); l.addColorStop(0, S.gill[0]); l.addColorStop(1, S.gill[1]); g.fillStyle = l; g.fillRect(x - 4, y - 4, w + 8, h + 8);
    if (S.pores) for (let i = 0; i < 2600; i++) { const px = x + r() * w, py = y + r() * h; g.fillStyle = rgba(S.gillDark, 0.5); g.beginPath(); g.arc(px, py, 1.5, 0, TAU); g.fill(); gb.fillStyle = '#383838'; gb.beginPath(); gb.arc(px, py, 1.7, 0, TAU); gb.fill(); }
    else for (let i = 0; i < 100; i++) { const px = x + i * w / 100, long = i % 2 ? 0 : h * (0.25 + 0.3 * r()); g.fillStyle = rgba(S.gillDark, 0.62); g.fillRect(px, y + long * 0, 2.1, h - long); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(px + 2.6, y, 1.1, h); gb.fillStyle = '#202020'; gb.fillRect(px, y, 2.3, h - long); }
    if (ge && S.gillGlow) { const k = ge.createLinearGradient(0, y, 0, y + h); k.addColorStop(0, rgba(S.glow, 0.35 * S.gillGlow)); k.addColorStop(1, rgba(S.glow, S.gillGlow)); ge.fillStyle = k; ge.fillRect(x - 4, y - 4, w + 8, h + 8); ge.fillStyle = 'rgba(0,0,0,0.55)'; for (let i = 0; i < 100; i++) ge.fillRect(x + i * w / 100, y, 2.1, h); } }
  // stem: foot at the bottom, long fibres, dirt at the foot
  { const { x, y, w, h } = STM, l = g.createLinearGradient(0, y, 0, y + h); l.addColorStop(0, S.stem[0]); l.addColorStop(0.6, S.stem[1]); l.addColorStop(1, S.stem[2]); g.fillStyle = l; g.fillRect(x - 4, y - 4, w + 8, h + 8);
    for (let i = 0; i < 260; i++) { const px = x + r() * w, py = y + r() * h * 0.8, len = 20 + r() * 70, d = r() < 0.5; g.strokeStyle = d ? 'rgba(40,20,10,0.16)' : 'rgba(255,255,255,0.2)'; gb.strokeStyle = d ? 'rgba(50,50,50,0.5)' : 'rgba(200,200,200,0.5)'; for (const q of [g, gb]) { q.lineWidth = 1.6; q.beginPath(); q.moveTo(px, py); q.lineTo(px + 3, Math.min(y + h, py + len)); q.stroke(); } }
    const box = STM; S.stemPaint?.({ ...pen, box });
    const d = g.createLinearGradient(0, y + h * 0.72, 0, y + h); d.addColorStop(0, 'rgba(40,26,14,0)'); d.addColorStop(1, 'rgba(40,26,14,0.5)'); g.fillStyle = d; g.fillRect(x - 4, y, w + 8, h + 4); }
  S.sw.forEach((s, i) => { const [col, gl] = [].concat(s), x = 520 + i * 62; g.fillStyle = col; g.fillRect(x, SWY, 62, SWH); g.fillStyle = 'rgba(0,0,0,0.13)'; for (let k = 0; k < 16; k++) g.fillRect(x + r() * 58, SWY + r() * 56, 5, 5); if (ge && gl) { ge.fillStyle = rgba(gl, 1); ge.fillRect(x, SWY, 62, SWH); } });
  return { map: tex(c), bump: tex(b, false), glow: e && tex(e) };
}
// brushes: a glow line drawn on colour and glow at once; a scale; a crack that wanders
function vein(p, pts, w, core, halo) {
  for (const [q, col, lw] of [[p.g, '#120604', w * 3.2], [p.g, core, w], [p.ge, rgba(halo, 0.3), w * 4], [p.ge, halo, w * 1.3], [p.gb, '#101010', w * 2.6]]) { if (!q) continue; q.strokeStyle = col; q.lineWidth = lw; q.lineCap = q.lineJoin = 'round'; q.beginPath(); pts.forEach((a, i) => i ? q.lineTo(...a) : q.moveTo(...a)); q.stroke(); }
}
function scales(p, col, from, to, rows, size, a = 0.85) {
  for (let i = rows; i >= 0; i--) { const s = lerp(from, to, i / rows), n = Math.max(5, Math.round(s * p.R * TAU / (size * 2.1))); for (let k = 0; k < n; k++) { const an = (k + (i & 1) / 2 + p.r() * 0.3) / n * TAU, [x, y] = p.polar(an, s), z = size * (0.7 + p.r() * 0.5); for (const [q, f] of [[p.g, rgba(col, a * (0.55 + 0.45 * p.r()))], [p.gb, 'rgba(225,225,225,0.9)']]) { q.fillStyle = f; q.beginPath(); q.ellipse(x, y, z, z * 0.62, an, 0, TAU); q.fill(); } } }
}

// ------------------------------------------------------------------ the mesh
class Build {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  // a surface at(u, v) -> [Vector3, uv]; wrap: u closes on itself, so its two edges share normals
  surf(nu, nv, at, M, wrap = true) {
    const o = this.p.length / 3, P = [], cu = nv + 1;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const [p, q] = at(i / nu, j / nv); P.push(M ? p.clone().applyMatrix4(M) : p); this.uv.push(...q); }
    const N = P.map(() => V(0, 0, 0)), a = V(0, 0, 0), b = V(0, 0, 0);
    const tri = (x, y, z) => { a.subVectors(P[y], P[x]); b.subVectors(P[z], P[x]); a.cross(b); N[x].add(a); N[y].add(a); N[z].add(a); this.i.push(o + x, o + y, o + z); };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const k = i * cu + j, l = k + cu; tri(k, l, k + 1); tri(l, l + 1, k + 1); }
    if (wrap) for (let j = 0; j <= nv; j++) { const s = N[j].clone().add(N[nu * cu + j]); N[j].copy(s); N[nu * cu + j].copy(s); }
    for (const j of [0, nv]) if (P[j].distanceToSquared(P[cu * (nu >> 1) + j]) < 1e-10) { const s = V(0, 0, 0); for (let i = 0; i <= nu; i++) s.add(N[i * cu + j]); for (let i = 0; i <= nu; i++) N[i * cu + j].copy(s); }
    for (let k = 0; k < P.length; k++) { const q = N[k].normalize(); this.p.push(P[k].x, P[k].y, P[k].z); this.n.push(q.x, q.y, q.z); }
  }
  blob(at, size, sw, M, { flat = 1, seed = 1, seg = 9, up } = {}) {
    const q = new THREE.Quaternion(); if (up) q.setFromUnitVectors(V(0, 1, 0), up.clone().normalize());
    this.surf(seg, Math.max(4, seg >> 1), (u, v) => { const a = u * TAU, t = v * Math.PI, k = size * (1 + 0.16 * wob(a, seed) * Math.sin(t)); return [V(Math.cos(a) * Math.sin(t) * k, Math.cos(t) * size * flat, Math.sin(a) * Math.sin(t) * k).applyQuaternion(q).add(at), swUv(sw, u, v)]; }, M);
  }
  // a tapering shard, blade or tendril along points; sides 3 = a crystal
  spike(pts, r0, sw, M, sides = 6, taper = t => 1 - t) {
    const cv = new THREE.CatmullRomCurve3(pts), n = pts.length < 3 ? 2 : 10, fr = cv.computeFrenetFrames(n, false);
    this.surf(sides, n, (u, v) => { const k = Math.round(v * n), c = cv.getPointAt(v), a = u * TAU, w = r0 * Math.max(0.02, taper(v)); return [c.addScaledVector(fr.normals[k], Math.cos(a) * w).addScaledVector(fr.binormals[k], Math.sin(a) * w), swUv(sw, u, v)]; }, M);
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.i); g.userData.shared = true; return g; }
}
const spline = pts => { const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), false, 'centripetal'); return t => { const p = c.getPoint(t); return [Math.max(0, p.x), p.y]; }; };

// One mushroom of a species on matrix M. The cap is a profile from its crown to its rim ([radius, height] over the
// top of the stem), then the gills back in to the stem.
function grow(B, S, M, r, k = {}) {
  const h = S.h * (k.h ?? 1), bend = (k.bend ?? 0.12) * h, ba = r() * TAU, sd = r() * 9, open = k.open ?? 1;
  const spine = v => V(Math.cos(ba) * bend * v * v, h * v, Math.sin(ba) * bend * v * v);
  if (S.stemR) B.surf(k.size < 0.7 ? 8 : 12, k.size < 0.7 ? 6 : 9, (u, v) => { const a = u * TAU, w = S.stemR(1 - v) * (1 + 0.05 * wob(a, sd)); return [spine(1 - v).add(V(Math.cos(a) * w, 0, Math.sin(a) * w)), boxUv(STM, u, v)]; }, M);
  const top = spine(1), tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(ba) * (0.1 + r() * 0.12), 0, -Math.cos(ba) * (0.1 + r() * 0.12)));
  const CM = new THREE.Matrix4().compose(top, tilt, V(open, lerp(1.25, 1, open), open)).premultiply(M), prof = spline(S.prof), small = (k.size ?? 1) < 0.7, n = S.facet ? S.seg : Math.round((S.seg || 34) * (small ? 0.62 : 1)), ri = small ? Math.ceil((S.rings || 14) * 0.65) : S.rings || 14, wave = S.wave || 0.03;
  const capAt = (a, s, out = 0) => { const [x, y] = prof(s), [x2, y2] = prof(Math.min(1, s + 0.02)), l = Math.hypot(x2 - x, y2 - y) || 1, f = 1 + 0.045 * wob(a, sd) * s, bump = (S.relief ? S.relief(a, s) : 0) + out; return V(Math.cos(a) * (x * f - (y2 - y) / l * bump), y + (x2 - x) / l * bump + wave * wob(a, sd + 2) * s * s, Math.sin(a) * (x * f - (y2 - y) / l * bump)); };
  if (!S.noCap) B.surf(n, ri, (u, v) => [capAt(u * TAU, v), capUv(u * TAU, v)], CM);
  if (S.under) { const un = spline(S.under); B.surf(n, 5, (u, v) => { const a = u * TAU, [x, y] = un(v), f = 1 + 0.045 * wob(a, sd) * (1 - v); return [V(Math.cos(a) * x * f, y + wave * wob(a, sd + 2) * (1 - v) * (1 - v), Math.sin(a) * x * f), boxUv(UND, u, v)]; }, CM); }
  S.more?.({ B, M, CM, r, capAt, spine, h, sd, k });
}
const skirt = (o, at, r0, r1, drop, sw) => o.B.surf(22, 3, (u, v) => { const a = u * TAU, w = lerp(r0, r1, Math.sqrt(v)) * (1 + 0.07 * Math.sin(a * 7 + o.sd) * v); return [o.spine(at).add(V(Math.cos(a) * w, -drop * v * v + 0.012 * Math.sin(a * 9) * v, Math.sin(a) * w)), swUv(sw, u, v)]; }, o.M);
const nrm = (o, a, s) => { const p = o.capAt(a, s); return o.capAt(a, s, 0.05).sub(p); };

// Where the patch's mushrooms stand: [x, z, size, lean out, openness]
const TRIO = [[0, 0, 1, 0.05, 1], [0.44, 0.24, 0.66, 0.2, 0.86], [-0.4, 0.3, 0.52, 0.24, 0.7], [0.1, -0.46, 0.42, 0.22, 0.6], [-0.36, -0.28, 0.3, 0.2, 0.5]];
const TROOP = [[0, 0, 1, 0.04, 1], [0.24, 0.12, 0.82, 0.2, 1], [-0.22, 0.14, 0.74, 0.22, 0.95], [0.04, -0.26, 0.68, 0.2, 0.9], [-0.27, -0.16, 0.5, 0.26, 0.8], [0.3, -0.18, 0.44, 0.26, 0.75], [0.1, 0.36, 0.46, 0.28, 0.75], [-0.5, 0.3, 0.34, 0.2, 0.6]];
const PAIR = [[0, 0, 1, 0.05, 1], [0.52, 0.2, 0.62, 0.2, 0.95], [-0.42, 0.34, 0.42, 0.24, 0.8]];

// ------------------------------------------------------------------ the species
export const WILD = {
  // ---- tier 1: an ordinary wood
  fly_agaric: { tier: 1, seed: 3, h: 0.5, at: TRIO, cap: [[0, '#d8301a'], [0.55, '#c81e14'], [0.88, '#dc4a1c'], [1, '#f08a3a']], gill: ['#fffaf0', '#e9dcc2'], gillDark: '#b8a888', stem: ['#fffaf0', '#f6ecd6', '#d8c8a4'], sw: ['#fff6e2', '#f4e6c4', '#46602a', '#a8622c'], rough: 0.34,
    prof: [[0, 0.2], [0.16, 0.18], [0.3, 0.1], [0.37, 0], [0.36, -0.03]], under: [[0.36, -0.03], [0.24, 0], [0.06, 0.02]], stemR: v => 0.052 + 0.045 * Math.exp(-v * 9),
    more: o => { skirt(o, 0.7, 0.05, 0.13, 0.07, 0); for (let i = 0; i < 3; i++) skirt(o, 0.1 + i * 0.05, 0.08, 0.105 - i * 0.012, 0.012, 1); const n = o.k.size < 0.7 ? 20 : 34; for (let i = 0; i < n; i++) { const s = Math.sqrt((i + 0.4) / n) * 0.97, a = i * 2.39996 + o.r() * 0.4; o.B.blob(o.capAt(a, s, 0.004), 0.014 + o.r() * 0.024, i % 3 ? 0 : 1, o.CM, { flat: 0.62, seed: i, seg: 6, up: nrm(o, a, s) }); } } },
  penny_bun: { tier: 1, seed: 14, h: 0.32, at: TRIO, cap: [[0, '#7a4218'], [0.5, '#94551f'], [0.86, '#b5762f'], [0.97, '#e8cd98'], [1, '#f2e2b8']], gill: ['#f4eab8', '#d8c878'], gillDark: '#9a8a40', pores: true, stem: ['#d8b888', '#efdfc0', '#e2cda4'], sw: ['#f4eab8', '#7a4218', '#46602a', '#a8622c'], rough: 0.42,
    paint: p => { for (let i = 0; i < 26; i++) { const [x, y] = p.polar(p.r() * TAU, 0.2 + p.r() * 0.65); p.g.fillStyle = 'rgba(60,26,6,0.16)'; p.g.beginPath(); p.g.ellipse(x, y, 10 + p.r() * 20, 6 + p.r() * 10, p.r() * 3, 0, TAU); p.g.fill(); } },
    stemPaint: ({ g, gb, box }) => { for (let x = -40; x < box.w; x += 17) for (const d of [30, -30]) for (const q of [g, gb]) { q.save(); q.beginPath(); q.rect(box.x, box.y, box.w, box.h * 0.7); q.clip(); q.strokeStyle = q === g ? 'rgba(255,250,232,0.75)' : '#d8d8d8'; q.lineWidth = 2; q.beginPath(); q.moveTo(box.x + x, box.y); q.bezierCurveTo(box.x + x + d, box.y + 50, box.x + x - d * 0.3, box.y + 90, box.x + x + d, box.y + box.h * 0.7); q.stroke(); q.restore(); } },
    prof: [[0, 0.21], [0.16, 0.19], [0.29, 0.11], [0.345, 0.01], [0.31, -0.05]], under: [[0.31, -0.05], [0.2, -0.055], [0.07, -0.02]], stemR: v => 0.085 + 0.055 * Math.sin(Math.min(1, (1 - v) * 1.05) * 2.2) ** 2 },
  parasol: { tier: 1, seed: 22, h: 0.78, at: PAIR, cap: [[0, '#5a3418'], [0.1, '#7a4a24'], [0.17, '#d9c09a'], [0.8, '#efe0c2'], [1, '#f6ecd6']], gill: ['#fffaf0', '#f0e4cc'], gillDark: '#c0ae8c', stem: ['#dcc6a0', '#c0a078', '#a88a60'], sw: ['#fff6e6', '#8a5a30', '#46602a', '#a8622c'], rough: 0.75,
    paint: p => scales(p, '#7e4c26', 0.2, 0.97, 8, 13), stemPaint: ({ g, box, r }) => { for (let i = 0; i < 130; i++) { g.fillStyle = 'rgba(96,58,28,0.5)'; g.beginPath(); g.ellipse(box.x + r() * box.w, box.y + 20 + r() * box.h * 0.85, 10, 3, 0, 0, TAU); g.fill(); } },
    prof: [[0, 0.17], [0.05, 0.155], [0.12, 0.11], [0.3, 0.075], [0.42, 0.02], [0.44, -0.03]], under: [[0.44, -0.03], [0.26, 0.03], [0.05, 0.06]], stemR: v => 0.03 + 0.045 * Math.exp(-v * 12),
    more: o => { skirt(o, 0.72, 0.03, 0.085, 0.03, 0); skirt(o, 0.705, 0.03, 0.08, -0.015, 1); } },

  // ---- tier 2: real, but you would stop and look
  indigo_milkcap: { tier: 2, seed: 31, h: 0.3, at: TRIO, wave: 0.055, cap: [[0, '#1c3a78'], [0.2, '#3a68b4'], [1, '#6a98d8']], gill: ['#3a6ad0', '#2446a0'], gillDark: '#142a70', stem: ['#5a88d0', '#7aa4e0', '#8aa0b8'], sw: ['#2f5cc4', '#9ac0f0', '#46602a', '#6a5a3a'], rough: 0.4,
    paint: ({ g, gb, r, C, R }) => { for (let i = 0; i < 9; i++) { const s = 0.2 + i * 0.092; for (const q of [g, gb]) { q.strokeStyle = q === g ? (i % 2 ? 'rgba(20,44,110,0.5)' : 'rgba(190,220,250,0.5)') : i % 2 ? '#585858' : '#b0b0b0'; q.lineWidth = 9; q.beginPath(); for (let a = 0; a <= 64; a++) { const an = a / 64 * TAU, d = R * (s + 0.012 * wob(an, i)); q.lineTo(C + Math.cos(an) * d, C + Math.sin(an) * d); } q.stroke(); } } for (let i = 0; i < 24; i++) { const a = r() * TAU, d = R * (0.3 + r() * 0.6); g.fillStyle = 'rgba(60,120,100,0.28)'; g.beginPath(); g.ellipse(C + Math.cos(a) * d, C + Math.sin(a) * d, 8 + r() * 14, 7, a, 0, TAU); g.fill(); } },
    prof: [[0, 0.015], [0.09, 0.02], [0.2, 0.085], [0.33, 0.13], [0.4, 0.1], [0.4, 0.075]], under: [[0.4, 0.075], [0.22, 0.02], [0.07, -0.06]], stemR: v => 0.062 + 0.012 * (1 - v) },
  violet_webcap: { tier: 2, seed: 37, h: 0.42, at: TROOP, cap: [[0, '#54208a'], [0.4, '#7436b4'], [0.85, '#9a5cd4'], [1, '#cfa6f0']], gill: ['#a864d8', '#6a2a98'], gillDark: '#3a1060', stem: ['#a884d8', '#8a5cc0', '#6a4488'], sw: ['#e8d4fa', '#b04a28', '#46602a', '#7a4a5a'], rough: 0.5, seg: 28, rings: 12,
    prof: [[0, 0.17], [0.05, 0.155], [0.15, 0.115], [0.225, 0.03], [0.215, -0.015]], under: [[0.215, -0.015], [0.13, 0.03], [0.035, 0.04]], stemR: v => 0.03 + 0.03 * Math.exp(-v * 7),
    more: o => skirt(o, 0.8, 0.028, 0.046, 0.02, 1) },
  shaggy_inkcap: { tier: 2, seed: 41, h: 0.36, at: [[0, 0, 1, 0.05, 1], [0.28, 0.16, 0.78, 0.18, 1], [-0.24, 0.2, 0.62, 0.2, 1], [0.06, -0.3, 0.52, 0.2, 1], [-0.3, -0.16, 0.36, 0.22, 1]], cap: [[0, '#c89a5c'], [0.16, '#e6d2ae'], [0.3, '#fffaf0'], [0.78, '#f4eadc'], [0.9, '#7a5a68'], [1, '#15101c']], gill: ['#2a2030', '#e8b8b8'], gillDark: '#0c0810', stem: ['#fffaf2', '#f6eee0', '#dccdb0'], sw: ['#fffaf0', '#0d0a14', '#46602a', '#c0a070'], rough: 0.55, seg: 30, rings: 20,
    paint: p => scales(p, '#c8a478', 0.2, 0.8, 7, 12, 0.6), prof: [[0, 0.3], [0.05, 0.29], [0.115, 0.22], [0.14, 0.08], [0.15, -0.06], [0.19, -0.13]], under: [[0.19, -0.13], [0.12, -0.05], [0.04, 0.1]], stemR: v => 0.034 + 0.02 * (1 - v),
    more: o => { for (let i = 0; i < 40; i++) { const s = 0.24 + 0.52 * (i / 40), a = i * 2.39996, p = o.capAt(a, s, 0.002), q = o.capAt(a + 0.05, s - 0.07, 0.035); o.B.spike([p, q], 0.017, i % 4 ? 0 : 3, o.CM, 4); } for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + o.r() * 0.3, p = o.capAt(a, 1); o.B.spike([p, p.clone().add(V(0, -0.03 - o.r() * 0.06, 0))], 0.011, 1, o.CM, 5, t => 0.6 + 0.6 * t); } } },

  // ---- tier 3: real, and hard to believe
  veiled_lady: { tier: 3, seed: 53, h: 0.62, at: PAIR, cap: [[0, '#f2ead2'], [0.1, '#8a7a3a'], [0.4, '#6a6428'], [1, '#524e20']], gill: ['#fffaf0', '#efe4d0'], gillDark: '#c8b898', stem: ['#fffdf8', '#fff6ea', '#f0dcd4'], sw: ['#fffaf0', '#e8b8a8', '#4a6a2c', '#7a5a3a'], rough: 0.5, lace: '#fff6dc', wave: 0.01,
    paint: ({ g, gb, r, C, R }) => { for (let i = 0; i < 210; i++) { const s = Math.sqrt((i + 12) / 224), a = i * 2.39996, x = C + Math.cos(a) * s * R, y = C + Math.sin(a) * s * R; g.fillStyle = 'rgba(30,28,6,0.7)'; g.strokeStyle = 'rgba(214,196,120,0.75)'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, 8, 7, a, 0, TAU); g.fill(); g.stroke(); gb.fillStyle = '#080808'; gb.beginPath(); gb.arc(x, y, 8, 0, TAU); gb.fill(); } },
    prof: [[0.02, 0.13], [0.05, 0.135], [0.085, 0.08], [0.12, -0.02], [0.13, -0.07]], under: [[0.13, -0.07], [0.08, -0.03], [0.04, 0]], stemR: v => 0.05 + 0.012 * Math.sin(v * 3), foot: 1,
    more: o => { o.B.surf(14, 5, (u, v) => { const a = u * TAU, w = 0.06 + 0.055 * Math.sin(v * 2.4); return [V(Math.cos(a) * w, 0.12 - 0.13 * v + 0.012 * Math.sin(a * 5) * (1 - v), Math.sin(a) * w), swUv(1, u, v)]; }, o.M); } },
  bleeding_tooth: { tier: 3, seed: 59, h: 0.09, at: [[0, 0, 1, 0, 1], [0.5, 0.16, 0.6, 0.1, 1], [-0.42, 0.32, 0.46, 0.12, 1], [0.1, -0.5, 0.4, 0.1, 1]], cap: [[0, '#f8e4e0'], [0.5, '#fff6f2'], [0.85, '#f6d8d4'], [1, '#c8908a']], gill: ['#e0b0a8', '#a87870'], gillDark: '#6a4038', stem: ['#d8a8a0', '#b88880', '#8a6050'], sw: ['#fff4f0', '#a80a14', '#4a6a2c', '#7a5a3a'], rough: 0.7, wet: '#b80814', wave: 0.05, rings: 20, seg: 44,
    relief: (a, s) => 0.05 * Math.sin(s * 9 + a * 2) * Math.sin(a * 3 + s * 5) * smooth(0.05, 0.4, s) + 0.02 * Math.sin(a * 11 + s * 17), prof: [[0, 0.2], [0.14, 0.2], [0.32, 0.17], [0.42, 0.07], [0.38, -0.02]], under: [[0.38, -0.02], [0.2, -0.03], [0.1, -0.05]], stemR: () => 0.13 },
  ghost_lantern: { tier: 3, seed: 61, h: 0.42, at: TROOP, glow: '#5affa0', cap: [[0, '#4a7a62'], [0.25, '#8ac8a4'], [0.8, '#c8f4d8'], [1, '#f0fff4']], gill: ['#d8ffe4', '#a0ffc4'], gillDark: '#3a9a68', gillGlow: 1, stem: ['#d8ffe6', '#a8dcbc', '#5a7a68'], sw: [['#c8ffd8', '#2a9a58'], '#5a7a68', '#3a5a40', '#4a4a3a'], rough: 0.25, seg: 28, rings: 12,
    paint: ({ g, ge, gb, C, R }) => { for (let i = 0; i < 44; i++) { const a = i / 44 * TAU; for (const [q, col, w] of [[g, 'rgba(50,110,80,0.45)', 3], [ge, 'rgba(90,255,160,0.5)', 5], [gb, '#404040', 4]]) { q.strokeStyle = col; q.lineWidth = w; q.beginPath(); q.moveTo(C + Math.cos(a) * R * 0.34, C + Math.sin(a) * R * 0.34); q.lineTo(C + Math.cos(a) * R, C + Math.sin(a) * R); q.stroke(); } } const l = ge.createRadialGradient(C, C, R * 0.25, C, C, R); l.addColorStop(0, 'rgba(60,255,150,0.05)'); l.addColorStop(1, 'rgba(90,255,170,0.5)'); ge.fillStyle = l; ge.fillRect(0, 0, 512, 512); },
    prof: [[0, 0.13], [0.06, 0.125], [0.16, 0.09], [0.23, 0.02], [0.235, -0.02]], under: [[0.235, -0.02], [0.13, 0.03], [0.022, 0.06]], stemR: v => 0.02 + 0.014 * (1 - v) },

  // ---- tier 4: no field guide has these
  emberheart: { tier: 4, seed: 71, h: 0.46, at: TRIO, glow: '#ff6a1a', cap: [[0, '#3a2420'], [0.6, '#2a1a1c'], [0.9, '#4a2018'], [1, '#c84818']], gill: ['#ffb040', '#ff5a14'], gillDark: '#7a1a06', gillGlow: 0.95, stem: ['#5a2a1c', '#33201e', '#1c1416'], sw: ['#221618', ['#ffa030', '#ff6a14'], '#3a2c28', '#1a1214'], rough: 0.62, motes: '#ff9a3a', rise: 1,
    paint: p => { for (let i = 0; i < 13; i++) { let a = i / 13 * TAU + p.r() * 0.3, s = 0.1 + p.r() * 0.14; const pts = [p.polar(a, s)]; while (s < 1.03) { s += 0.07 + p.r() * 0.06; a += (p.r() - 0.5) * 0.42 / (0.4 + s); pts.push(p.polar(a, s)); if (p.r() < 0.34) { let b = a, t = s; const q = [p.polar(b, t)], d = p.r() < 0.5 ? 1 : -1; for (let k = 0; k < 3; k++) { t += 0.045; b += d * (0.08 + p.r() * 0.1); q.push(p.polar(b, t)); } vein(p, q, 2.2, '#ffc860', '#ff5a14'); } } vein(p, pts, 4.4, '#ffe08a', '#ff6a18'); } },
    stemPaint: p => { const { box: b, r } = p; for (let i = 0; i < 8; i++) { let x = b.x + (i + 0.3) / 8 * b.w; const q = [[x, b.y]]; for (let y = 24; y <= b.h; y += 24) q.push([x += (r() - 0.5) * 22, b.y + y]); vein(p, q, 3, '#ffb850', '#ff5a14'); } },
    relief: (a, s) => 0.014 * Math.abs(Math.sin(a * 6.5 + Math.sin(s * 8))) * smooth(0.1, 0.5, s), prof: [[0, 0.25], [0.1, 0.23], [0.25, 0.14], [0.37, 0.04], [0.41, 0.05]], under: [[0.41, 0.05], [0.26, 0.05], [0.055, 0.05]], stemR: v => 0.05 + 0.065 * Math.exp(-v * 5),
    more: o => { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + o.r() * 0.6, l = 0.16 + o.r() * 0.14; o.B.spike([V(Math.cos(a) * 0.07, 0.06, Math.sin(a) * 0.07), V(Math.cos(a + 0.2) * l * 0.7, 0.035, Math.sin(a + 0.2) * l * 0.7), V(Math.cos(a - 0.1) * l * 1.3, -0.03, Math.sin(a - 0.1) * l * 1.3)], 0.035, 0, o.M, 6); } } },
  watchers_eye: { tier: 4, seed: 79, h: 0.4, at: PAIR, glow: '#ffc82a', cap: [[0, '#ffd23a'], [0.36, '#e08a14'], [0.44, '#5a1c10'], [0.5, '#6a2470'], [0.85, '#46145a'], [1, '#2a0c38']], gill: ['#d85a9a', '#7a1c5a'], gillDark: '#3a0a2c', gillGlow: 0.18, stem: ['#a85a9a', '#6a2c6a', '#38183c'], sw: ['#f4e0c0', '#7a2a7a', '#3a2c38', '#24121f'], rough: 0.16, wave: 0.02,
    paint: ({ g, ge, gb, r, C, R }) => { for (let i = 0; i < 260; i++) { const a = i / 260 * TAU, i0 = R * 0.08, i1 = R * (0.3 + r() * 0.12); for (const [q, c] of [[g, ['#fff0a0', '#c85a10', '#ffb020', '#8a3408'][i % 4]], [ge, i % 3 ? 'rgba(255,170,20,0.6)' : 'rgba(255,90,10,0.5)']]) { q.strokeStyle = c; q.lineWidth = 2.4; q.beginPath(); q.moveTo(C + Math.cos(a) * i0, C + Math.sin(a) * i0); q.lineTo(C + Math.cos(a + 0.05) * i1, C + Math.sin(a + 0.05) * i1); q.stroke(); } }
      for (const [q, c] of [[g, '#0c0408'], [ge, '#000']]) { q.fillStyle = c; q.beginPath(); q.moveTo(C, C - R * 0.36); q.quadraticCurveTo(C + R * 0.13, C, C, C + R * 0.36); q.quadraticCurveTo(C - R * 0.13, C, C, C - R * 0.36); q.fill(); } g.strokeStyle = '#1c0610'; g.lineWidth = 11; g.beginPath(); g.arc(C, C, R * 0.44, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(C - R * 0.17, C - R * 0.2, 15, 10, -0.7, 0, TAU); g.fill();
      for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, s = 0.53; g.strokeStyle = 'rgba(214,90,170,0.55)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(C + Math.cos(a) * R, C + Math.sin(a) * R); g.quadraticCurveTo(C + Math.cos(a + 0.09) * R * 0.75, C + Math.sin(a + 0.09) * R * 0.75, C + Math.cos(a + (r() - 0.5) * 0.2) * R * s, C + Math.sin(a) * R * s); g.stroke(); } gb.strokeStyle = '#d0d0d0'; gb.lineWidth = 12; gb.beginPath(); gb.arc(C, C, R * 0.47, 0, TAU); gb.stroke(); },
    relief: (a, s) => 0.035 * Math.exp(-(((s - 0.47) / 0.05) ** 2)), prof: [[0, 0.24], [0.13, 0.215], [0.27, 0.13], [0.36, 0.02], [0.34, -0.04]], under: [[0.34, -0.04], [0.2, 0], [0.06, 0.02]], stemR: v => 0.06 + 0.05 * Math.exp(-v * 5),
    more: o => { for (let i = 0; i < 15; i++) { const a = i / 15 * TAU, p = o.capAt(a, 0.97), q = V(Math.cos(a), 0, Math.sin(a)); o.B.spike([p, p.clone().addScaledVector(q, 0.06).add(V(0, 0.005, 0)), p.clone().addScaledVector(q, 0.1).add(V(0, 0.07, 0))], 0.02, 0, o.CM, 5); } } },
  skybreaker: { tier: 4, seed: 83, h: 0.46, at: PAIR, glow: '#3ae0ff', cap: [[0, '#1a4a5a'], [0.5, '#17606a'], [0.86, '#2aa8a0'], [1, '#ffd878']], gill: ['#b0fff8', '#30c8e8'], gillDark: '#0c5a78', gillGlow: 1, stem: ['#3a8a90', '#1c4a58', '#122c38'], sw: ['#ffcf6a', ['#a8f8ff', '#30c8f0'], '#2a3a40', '#1a2428'], rough: 0.3, motes: '#7af0ff', wave: 0.012, seg: 32, rings: 12,
    paint: p => { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; vein(p, [p.polar(a, 0.3), p.polar(a + 0.12, 0.45), p.polar(a, 0.52), p.polar(a + 0.12, 0.7), p.polar(a + 0.02, 0.76), p.polar(a + 0.1, 0.9)], 3.2, '#d8ffff', '#30d0ff'); } p.g.strokeStyle = '#ffd878'; p.g.lineWidth = 6; p.g.beginPath(); p.g.arc(p.C, p.C, p.R * 0.22, 0, TAU); p.g.stroke(); },
    prof: [[0, 0.13], [0.03, 0.1], [0.13, 0.06], [0.29, 0.02], [0.38, 0.05], [0.385, 0.04]], under: [[0.385, 0.04], [0.2, -0.02], [0.012, -0.12]], stemR: v => 0.036 + 0.06 * Math.exp(-v * 5) + 0.02 * smooth(0.8, 1, v),
    // the stem stops short: its caps hang in the air above it, one over the other
    more: o => { const { B, M, h, r } = o; for (const [y, w, t] of [[0.27, 0.66, 0.1], [0.46, 0.36, -0.14]]) { const pf = spline(WILD.skybreaker.prof), un = spline(WILD.skybreaker.under), Q = new THREE.Matrix4().compose(o.spine(1).add(V(0, y, 0)), new THREE.Quaternion().setFromEuler(new THREE.Euler(t, 0, -t)), V(w, w, w)).premultiply(M); B.surf(28, 10, (u, v) => { const [x, z] = pf(v); return [V(Math.cos(u * TAU) * x, z, Math.sin(u * TAU) * x), capUv(u * TAU, v)]; }, Q); B.surf(28, 4, (u, v) => { const [x, z] = un(v); return [V(Math.cos(u * TAU) * x, z, Math.sin(u * TAU) * x), boxUv(UND, u, v)]; }, Q); }
      for (let i = 0; i < 7; i++) { const a = i * 2.4, d = 0.22 + r() * 0.2, p = V(Math.cos(a) * d, h * (0.25 + r() * 0.75), Math.sin(a) * d); B.spike([p, p.clone().add(V(0.01, 0.05 + r() * 0.04, 0))], 0.022, i % 3 ? 2 : 1, M, 4, t => Math.sin((t * 0.9 + 0.05) * Math.PI)); } }, gap: 0.09 },

  // ---- tier 5: older than the shelves
  rimeglass: { tier: 5, seed: 97, h: 0.44, at: TRIO, glow: '#6ad0ff', cap: [[0, '#e8fbff'], [0.12, '#8ad4fa'], [0.45, '#2f86d4'], [0.85, '#1c5cb0'], [1, '#c8f0ff']], gill: ['#d8f8ff', '#5ab0f4'], gillDark: '#2a6ac0', gillGlow: 0.85, stem: ['#e8fbff', '#a8dcf8', '#6a9cc8'], sw: [['#e8fbff', '#2a78b0'], ['#8ad8ff', '#3aa8f0'], '#8ab8d8', '#c8e4f4'], rough: 0.08, wave: 0.01, seg: 9, rings: 5, motes: '#d8f6ff', fibres: 120, facet: 1,
    paint: p => { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; for (const [q, c, w] of [[p.g, '#f4fdff', 6], [p.ge, 'rgba(120,220,255,0.9)', 8]]) { q.strokeStyle = c; q.lineCap = 'round'; const L = (s0, a0, s1, a1, z) => { q.lineWidth = w * z; q.beginPath(); q.moveTo(...p.polar(a0, s0)); q.lineTo(...p.polar(a1, s1)); q.stroke(); }; L(0, a, 0.94, a, 1); for (const [s, l] of [[0.3, 0.16], [0.5, 0.24], [0.72, 0.17]]) for (const d of [-1, 1]) L(s, a, s + l * 0.75, a + d * l * 1.15 / (s + 0.2), 0.7); } } const g = p.g; for (let i = 0; i < 500; i++) { const [x, y] = p.polar(p.r() * TAU, 0.55 + 0.47 * Math.sqrt(p.r())); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x, y, 2.5, 2.5); } },
    prof: [[0, 0.24], [0.13, 0.2], [0.27, 0.11], [0.37, -0.01], [0.37, -0.03]], under: [[0.37, -0.03], [0.2, 0.02], [0.05, 0.05]], stemR: v => 0.055 + 0.05 * Math.exp(-v * 5),
    more: o => { for (let i = 0; i < 15; i++) { const top = i < 6, a = i * 2.39996, s = top ? 0.12 + i * 0.09 : 0.9, p = o.capAt(a, s), d = top ? nrm(o, a, s).normalize().add(V(0, 0.6, 0)).normalize() : V(Math.cos(a) * 0.15, -1, Math.sin(a) * 0.15); o.B.spike([p.clone().addScaledVector(d, -0.02), p.clone().addScaledVector(d, top ? 0.1 + o.r() * 0.1 : 0.06 + o.r() * 0.08)], top ? 0.034 : 0.016, i % 2, o.CM, 5, t => t < 0.6 ? 1 - t * 0.25 : (1 - t) * 2.1); } for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, l = 0.1 + o.r() * 0.13, p = V(Math.cos(a) * 0.13, -0.03, Math.sin(a) * 0.13); o.B.spike([p, p.clone().add(V(Math.cos(a) * l * 0.6, l, Math.sin(a) * l * 0.6))], 0.035, i % 2, o.M, 5, t => t < 0.6 ? 1 - t * 0.25 : (1 - t) * 2.1); } } },
  nightsky: { tier: 5, seed: 101, h: 0.56, at: PAIR, glow: '#b08aff', cap: [[0, '#2a1a6a'], [0.45, '#141040'], [0.9, '#0c0a2c'], [1, '#e8b84a']], gill: ['#ffe9a8', '#e0a030'], gillDark: '#7a4a10', gillGlow: 0.55, stem: ['#e8c878', '#4a3a78', '#1c1640'], sw: [['#ffdf8a', '#c08a20'], ['#d8c8ff', '#9a7aff'], '#2a2450', '#181430'], rough: 0.2, wave: 0.02, motes: '#ffe6a0', orbit: 1,
    paint: ({ g, ge, r, C, R }) => { for (const q of [g, ge]) { q.save(); q.globalCompositeOperation = 'lighter'; for (let arm = 0; arm < 2; arm++) for (let i = 0; i < 90; i++) { const t = i / 90, a = arm * Math.PI + t * 4.4, d = R * (0.05 + t * 0.85), x = C + Math.cos(a) * d + (r() - 0.5) * 30, y = C + Math.sin(a) * d + (r() - 0.5) * 30, z = 16 + r() * 34, l = q.createRadialGradient(x, y, 0, x, y, z); l.addColorStop(0, rgba(['#7a3aff', '#ff4ac8', '#2a8aff', '#ffb0e0'][i % 4], 0.22 * (1.1 - t))); l.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = l; q.fillRect(x - z, y - z, z * 2, z * 2); } q.restore(); }
      for (let i = 0; i < 330; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R * 0.95, z = r() < 0.08 ? 4.4 : 0.9 + r() * 1.6, x = C + Math.cos(a) * d, y = C + Math.sin(a) * d; for (const q of [g, ge]) { q.fillStyle = ['#ffffff', '#ffeec0', '#c8dcff'][i % 3]; q.beginPath(); q.arc(x, y, z, 0, TAU); q.fill(); if (z > 4) { q.fillRect(x - 13, y - 0.8, 26, 1.6); q.fillRect(x - 0.8, y - 13, 1.6, 26); } } } g.strokeStyle = '#ffd878'; g.lineWidth = 14; g.beginPath(); g.arc(C, C, R * 0.985, 0, TAU); g.stroke(); ge.strokeStyle = '#a87420'; ge.lineWidth = 12; ge.beginPath(); ge.arc(C, C, R * 0.985, 0, TAU); ge.stroke(); },
    prof: [[0, 0.24], [0.14, 0.225], [0.3, 0.14], [0.41, 0.01], [0.4, -0.03]], under: [[0.4, -0.03], [0.24, 0.02], [0.05, 0.05]], stemR: v => 0.042 + 0.055 * Math.exp(-v * 5),
    more: o => { skirt(o, 0.72, 0.04, 0.1, 0.045, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, p = o.capAt(a, 0.99); o.B.spike([p, p.clone().add(V(0, -0.055, 0))], 0.0045, 0, o.CM, 4, () => 1); o.B.blob(p.clone().add(V(0, -0.07, 0)), 0.018, i % 2, o.CM, { seg: 6 }); } } },
  moon_medusa: { tier: 5, seed: 103, h: 0.62, at: PAIR, glow: '#ff9ae8', cap: [[0, '#fff0ff'], [0.35, '#e8b8f8'], [0.75, '#b478e8'], [1, '#ffd8f4']], gill: ['#ffe8fc', '#ff8ae0'], gillDark: '#a83aa0', gillGlow: 1, stem: ['#ffe0fa', '#d8a8f0', '#7a5aa8'], sw: [['#ffc8f4', '#e85ac8'], ['#c8b0ff', '#8a5aff'], '#5a4a78', '#3a3050'], rough: 0.12, wave: 0.03, motes: '#ffc8f6',
    paint: ({ g, ge, r, C, R }) => { for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4, x = C + Math.cos(a) * R * 0.3, y = C + Math.sin(a) * R * 0.3; for (const [q, c] of [[g, '#ff9ae8'], [ge, '#ff70dc']]) { q.strokeStyle = c; q.lineWidth = 11; q.beginPath(); q.arc(x, y, R * 0.13, a - 2.3, a + 2.3); q.stroke(); } } for (let i = 0; i < 90; i++) { const a = r() * TAU, d = R * (0.55 + r() * 0.42); for (const q of [g, ge]) { q.fillStyle = q === g ? '#fff4ff' : 'rgba(255,170,240,0.85)'; q.beginPath(); q.arc(C + Math.cos(a) * d, C + Math.sin(a) * d, 2 + r() * 4, 0, TAU); q.fill(); } } const l = ge.createRadialGradient(C, C, 0, C, C, R); l.addColorStop(0, 'rgba(200,110,255,0.35)'); l.addColorStop(1, 'rgba(150,60,220,0.12)'); ge.fillStyle = l; ge.fillRect(0, 0, 512, 512); },
    prof: [[0, 0.26], [0.13, 0.25], [0.27, 0.17], [0.345, 0.03], [0.31, -0.06], [0.33, -0.08]], under: [[0.33, -0.08], [0.2, 0.04], [0.04, 0.12]], stemR: v => 0.03 + 0.05 * Math.exp(-v * 5),
    more: o => { for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + o.r() * 0.2, p = o.capAt(a, 0.98), l = 0.16 + o.r() * 0.2, s = o.r() * 6, at = t => p.clone().add(V(Math.cos(a + 1.5) * 0.035 * Math.sin(t * 7 + s) + Math.cos(a) * 0.05 * t, -l * t, Math.sin(a + 1.5) * 0.035 * Math.sin(t * 7 + s) + Math.sin(a) * 0.05 * t)); o.B.spike([0, 0.25, 0.5, 0.75, 1].map(at), 0.011, i % 2, o.CM, 5, t => 1 - 0.6 * t); o.B.blob(at(1), 0.017, (i + 1) % 2, o.CM, { seg: 6 }); } } },
};
const BY_TIER = [1, 2, 3, 4, 5].map(t => Object.keys(WILD).filter(id => WILD[id].tier === t));
export const wildSpecies = (tier, seed) => { const l = BY_TIER[clamp(tier | 0, 1, 5) - 1]; return l[Math.floor(rng(seed)() * l.length)]; };

// ------------------------------------------------------------------ what grows round the foot of a patch
function litter(B, S, r) {
  const t = S.tier;
  for (let i = 0; i < 9; i++) { const a = r() * TAU, d = 0.25 + r() * 0.5, z = 0.05 + r() * 0.08; const c = V(Math.cos(a) * d, t < 4 ? -0.025 : -0.01, Math.sin(a) * d); B.blob(c, z, t < 4 ? 2 : i % 2 ? 2 : 3, null, { flat: 0.5, seed: i, seg: t < 4 ? 8 : 5 }); if (t < 4) for (let k = 0; k < 9; k++) { const b = r() * TAU, e = z * Math.sqrt(r()) * 1.05, q = c.clone().add(V(Math.cos(b) * e, 0.01, Math.sin(b) * e)), l = 0.05 + r() * 0.075; B.spike([q, q.clone().add(V(Math.cos(b) * l * 0.25, l * 0.6, Math.sin(b) * l * 0.25)), q.clone().add(V(Math.cos(b) * l * 0.7, l, Math.sin(b) * l * 0.7))].slice(0, 2), 0.011, 2, null, 3); } }
  if (t < 4) for (let i = 0; i < 7; i++) { const a = r() * TAU, d = 0.3 + r() * 0.45, f = r() * TAU, c = V(Math.cos(a) * d, 0.02 + r() * 0.02, Math.sin(a) * d), l = 0.075 + r() * 0.05; B.surf(4, 2, (u, v) => { const x = u * 2 - 1, w = Math.sqrt(Math.max(0, 1 - x * x)) * 0.45 * (v * 2 - 1); return [c.clone().add(V((Math.cos(f) * x - Math.sin(f) * w) * l, 0.35 * l * (Math.abs(v * 2 - 1) + x * x * 0.7), (Math.sin(f) * x + Math.cos(f) * w) * l)), swUv(3, u, v)]; }, null, false); }
}

// ------------------------------------------------------------------ materials and the living parts
let laceMap = null;
function lace() {                      // the veil of the veiled lady: a net, wide holes at the hem
  if (laceMap) return laceMap;
  const c = canvas(512, 256), g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineCap = 'round';
  for (let j = 0; j < 7; j++) for (let i = -1; i < 17; i++) { const x = (i + (j & 1) / 2) * 32, y = 18 + j * 36; g.lineWidth = 7.5; g.beginPath(); g.ellipse(x + 16, y + 4, 15, 20, 0, 0, TAU); g.stroke(); }
  g.lineWidth = 12; g.beginPath(); g.moveTo(0, 3); g.lineTo(512, 3); g.stroke(); laceMap = tex(c); laceMap.wrapS = THREE.RepeatWrapping; return laceMap;
}
let dot = null;
const dotMap = () => { if (dot) return dot; const c = canvas(64, 64), g = c.getContext('2d'), l = g.createRadialGradient(32, 32, 0, 32, 32, 32); l.addColorStop(0, '#fff'); l.addColorStop(0.25, 'rgba(255,255,255,0.7)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, 64, 64); return dot = tex(c); };
const mats = {}, geos = new Map();
function material(id) {
  if (mats[id]) return mats[id];
  const S = WILD[id], s = sheet(S), body = new THREE.MeshStandardMaterial({ map: s.map, bumpMap: s.bump, bumpScale: 1.6, roughness: S.rough, side: THREE.DoubleSide, flatShading: !!S.facet, ...(s.glow ? { emissive: '#ffffff', emissiveMap: s.glow, emissiveIntensity: 1.1 } : {}) });
  return mats[id] = { body, lace: S.lace && new THREE.MeshStandardMaterial({ color: S.lace, map: lace(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7, emissive: '#6a5c40', emissiveIntensity: 0.35 }),
    wet: S.wet && new THREE.MeshStandardMaterial({ color: S.wet, roughness: 0.04, emissive: '#5a0008', emissiveIntensity: 0.6 }),
    motes: S.motes && new THREE.PointsMaterial({ color: S.motes, map: dotMap(), size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }) };
}
function geometry(id, v) {
  const key = id + v; if (geos.has(key)) return geos.get(key);
  const S = WILD[id], r = rng(S.seed * 31 + v * 977), B = new Build(), L = new Build(), D = new Build(), turn = r() * TAU, single = v === 'one' || v < 0;
  const spots = single ? [[0, 0, 1, 0, 1]] : S.at;
  for (const [x0, z0, s0, lean, open] of spots) {
    const x = x0 * Math.cos(turn) - z0 * Math.sin(turn), z = x0 * Math.sin(turn) + z0 * Math.cos(turn), s = s0 * (0.92 + r() * 0.16), out = Math.atan2(z, x);
    const M = new THREE.Matrix4().compose(V(x, -0.02, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(out) * lean, r() * TAU, -Math.cos(out) * lean)), V(s, s, s));
    grow(B, S, M, r, { open, size: s });
    if (S.lace) L.surf(40, 8, (u, q) => { const a = u * TAU, w = 0.07 + 0.27 * Math.pow(q, 0.8) * (1 + 0.05 * Math.sin(a * 6)); return [V(Math.cos(a) * w, S.h - 0.03 - 0.47 * q * q - 0.04 * q + 0.02 * Math.sin(a * 5) * q, Math.sin(a) * w), [u * 2, 1 - q]]; }, M);
    if (S.wet) { const pf = spline(S.prof); const n = s < 0.7 ? 13 : 26; for (let i = 0; i < n; i++) { const t = 0.08 + 0.78 * Math.sqrt(i / n), a = i * 2.39996, [px, py] = pf(t); D.blob(V(Math.cos(a) * px, py + S.h + 0.012 + S.relief(a, t), Math.sin(a) * px), 0.017 + r() * 0.026, 0, M, { seed: i, seg: 8, flat: 0.95 }); } }
  }
  if (!single) litter(B, S, r);
  const g = { body: B.geo(), lace: S.lace && L.geo(), wet: S.wet && D.geo() }; geos.set(key, g); return g;
}
function assemble(id, v) {
  const S = WILD[id], m = material(id), q = geometry(id, v), g = new THREE.Group();
  const add = (geo, mat, cast) => { const o = new THREE.Mesh(geo, mat); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
  const body = add(q.body, m.body, true);
  if (q.lace) add(q.lace, m.lace, true); if (q.wet) add(q.wet, m.wet, false);
  // glow breathes slowly; one clock for every patch, touched only while one is on screen
  if (S.glow && S.tier > 2) body.onBeforeRender = () => { m.body.emissiveIntensity = 1.1 + 0.25 * Math.sin(performance.now() * 0.0016 + S.seed); };
  return g;
}
function motes(g, id, seed) {          // embers, frost, stars: a handful of lights drifting over the mythical ones
  const S = WILD[id]; if (!S.motes) return;
  const n = 12, r = rng(seed), P = new Float32Array(n * 3), k = Array.from({ length: n }, () => [r() * TAU, 0.25 + r() * 0.4, r(), 0.5 + r()]), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.boundingSphere = new THREE.Sphere(V(0, 0.6, 0), 1.2);
  const o = new THREE.Points(geo, material(id).motes), move = () => { const t = performance.now() * 0.001; k.forEach(([a, d, y, s], i) => { const b = a + t * (S.orbit ? 0.5 : 0.12) * s, q = S.rise ? (y + t * 0.16 * s) % 1 : y; P[i * 3] = Math.cos(b) * d; P[i * 3 + 1] = S.orbit ? 0.66 + 0.16 * Math.sin(b * 2 + y * 6) : 0.12 + q * 0.95 + 0.04 * Math.sin(t * s + a); P[i * 3 + 2] = Math.sin(b) * d; }); geo.attributes.position.needsUpdate = true; };
  move(); o.onBeforeRender = move; g.add(o);
}
export function buildSpecies(id, seed = 1) { const g = assemble(id, seed & 1); g.rotation.y = rng(seed + 9)() * TAU; motes(g, id, seed); g.name = 'wild_' + id; return g; }
// Sized to be spotted from the game's camera among the small toadstools of the scenery; the mythical ones stand taller.
const SIZE = [1.35, 1.35, 1.45, 1.6, 1.7];
export const buildPatch = (tier, seed) => { const g = buildSpecies(wildSpecies(tier, seed), seed); g.scale.setScalar(SIZE[WILD[wildSpecies(tier, seed)].tier - 1]); return g; };

// A picked mushroom on the ground. An unidentified one looks the same whatever it is; a known kind wears one of its
// tier's species.
export function buildMushroom(item) {
  const m = MATERIALS[item.id], known = item.id !== UNIDENTIFIED && m?.myco, id = known ? BY_TIER[m.tier - 1][Object.values(MATERIALS).filter(x => x.myco && x.tier === m.tier).indexOf(m) % 3] : 'penny_bun';
  const g = new THREE.Group(), o = assemble(id, 'one'); o.rotation.set(0.5, 0.6, 1.15); o.position.set(0.18, 0.2, 0); o.scale.setScalar(0.85); g.add(o); return g;
}
