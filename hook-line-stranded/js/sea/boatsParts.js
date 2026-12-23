// Reusable fittings: Sculta hardware, wheelhouses, masts, sails, rails, floats, and the bolt-on modules.
import * as THREE from 'three';
import { V, rectProf, col } from './boatsKit.js';
import { lerp, clamp } from '../core/util.js';

/* ---------- Sculta hardware (assets/boats/hardware.json + .bin, made by tools/sculta/boats/build.mjs) ---------- */
const HW = {};
const HWM = { // material name in the .sculta file -> [kit material, colour, paint, wear]
  steel: ['metal', 0x8d9298, 0, 0.22], chrome: ['metal', 0xc9ced2, 0, 0.05], iron: ['metal', 0x3a3d40, 0.7, 0.5], brass: ['metal', 0xb8872e, 0, 0.04], bronze: ['metal', 0x8a5a2e, 0, 0.1],
  black: ['metal', 0x17191b, 1, 0.12], rubber: ['metal', 0x1c1c1c, 1, 0], white: ['metal', 0xe4e2da, 1, 0.22], red: ['metal', 0xa4281d, 1, 0.3], blue: ['metal', 0x1f4a72, 1, 0.3], green: ['metal', 0x2f5c44, 1, 0.35], yellow: ['metal', 0xd59a1c, 1, 0.35], orange: ['metal', 0xd0541a, 1, 0.2],
  teal: ['wood', 0x1d5a58, 1, 0.24], gold: ['metal', 0xd09a30, 0, 0.0],
  cream: ['metal', 0xd8cba4, 1, 0.3], wood: ['wood', 0x8a5228, 0, 0.1], teak: ['wood', 0xb08250, 0, 0.35], rope: ['rope', 0xb99b68, 0, 0], leather: ['metal', 0x5a2c1a, 1, 0], glow: ['glow', 0xffffff, 0, 0], glass: ['glass', 0xffffff, 0, 0],
};
export async function loadHardware() {
  try {
    const base = new URL('../../assets/boats/', import.meta.url), man = await (await fetch(new URL('hardware.json', base))).json(), buf = await (await fetch(new URL('hardware.bin', base))).arrayBuffer();
    for (const [name, parts] of Object.entries(man)) HW[name] = parts.map(p => {
      const q = new Int16Array(buf, p.p, p.n * 3), no = new Int8Array(buf, p.o, p.n * 3), idx = new Uint16Array(buf, p.i, p.t * 3), pos = new Float32Array(p.n * 3), nor = new Float32Array(p.n * 3), uv = new Float32Array(p.n * 2);
      for (let i = 0; i < p.n; i++) { for (let a = 0; a < 3; a++) { pos[i * 3 + a] = q[i * 3 + a] / 32767 * p.s; nor[i * 3 + a] = no[i * 3 + a] / 127; }
        const ax = Math.abs(nor[i * 3]), ay = Math.abs(nor[i * 3 + 1]), az = Math.abs(nor[i * 3 + 2]), [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; const g = ax > ay && ax > az ? [z, y] : ay > az ? [z, x] : [x, y]; uv[i * 2] = g[0]; uv[i * 2 + 1] = g[1]; }
      return { m: p.m, pos, nor, uv, idx };
    });
  } catch (e) { console.warn('boats: hardware missing', e.message); }
}
export function hw(k, name, x, y, z, ry = 0, s = 1, over = {}, rx = 0, rz = 0) {
  if (!HW[name]) return false; k.at(x, y, z, ry, rx, rz, s);
  for (const p of HW[name]) { const key = over[p.m] ?? p.m, d = typeof key === 'string' ? HWM[key] || HWM.steel : key; k.push(d[0], p.pos, p.nor, p.uv, p.idx, { color: d[1], paint: d[2], wear: d[3], jitter: 0.03 }); }
  k.end(); return true;
}

/* ---------- small fittings ---------- */
export function lashing(k, x, y, z, axis, r, o = {}) { // rope turns round a crossing
  const n = o.turns || 4; k.at(x, y, z, axis === 'x' ? 0 : Math.PI / 2); const p = []; for (let i = 0; i <= n * 10; i++) { const a = i / 10 * 6.283; p.push([Math.cos(a) * r * (1 + (o.sq || 0)), Math.sin(a) * r, (i / (n * 10) - 0.5) * n * 0.024]); } k.tube('rope', p, 0.012, { segs: 5, curve: false, color: o.color || 0xa88b5c }); k.end();
}
export function lantern(k, x, y, z, s = 1, hang = true) { if (hw(k, 'lantern', x, y, z, k.r() * 6, s)) return; k.at(x, y, z, 0, 0, 0, s); k.lathe('metal', [[0, 0], [0.07, 0], [0.075, 0.02], [0.05, 0.05]], { color: 0xb8872e, paint: 0, wear: 0.1, segs: 12 }); k.cyl('glow', 0.03, 0.1, {}); k.end(); }
export function crate(k, x, y, z, ry, w, h, l, o = {}) {
  k.at(x, y, z, ry); const c = o.color ?? 0x9b7a50, n = 3, t = 0.022;
  k.box('wood', w - 0.05, h - 0.03, l - 0.05, { color: 0x2a2018, paint: 1, wear: 0 }); k.end(); k.at(x, y, z, ry);
  for (const s of [1, -1]) for (let i = 0; i < n; i++) { const yy = -h / 2 + (i + 0.5) * h / n; k.group(0, yy, s * (l / 2 - t / 2), 0, 0, (k.r() - .5) * .02, 1, () => k.box('wood', w, h / n - 0.012, t, { color: c, wear: 0.6, bevel: 0.005 })); k.group(s * (w / 2 - t / 2), yy, 0, 0, (k.r() - .5) * .02, 0, 1, () => k.box('wood', t, h / n - 0.012, l - 0.05, { color: c, wear: 0.6, bevel: 0.005 })); }
  for (const a of [1, -1]) for (const b of [1, -1]) k.group(a * (w / 2 - 0.035), 0, b * (l / 2 + 0.006), 0, 0, 0, 1, () => k.box('wood', 0.055, h, 0.02, { color: c, wear: 0.7, bevel: 0.005 }));
  if (o.lid !== false) for (let i = 0; i < n; i++) k.group((-0.5 + (i + 0.5) / n) * w, h / 2, 0, 0, 0, 0, 1, () => k.box('wood', w / n - 0.012, t, l + 0.01, { color: c, wear: 0.6, bevel: 0.005 })); k.end();
}
export function coil(k, x, y, z, r = 0.16, n = 5, c = 0xb99b68) { const p = []; for (let i = 0; i <= n * 12; i++) { const a = i / 12 * 6.283, q = i / (n * 12); p.push([Math.cos(a) * r * (1 - 0.12 * Math.sin(q * 9)), 0.014 + q * n * 0.017, Math.sin(a) * r * (1 - 0.12 * Math.sin(q * 9))]); } p.push([r * 1.3, 0.012, r * 0.4], [r * 1.6, 0.012, r * 0.9]); k.at(x, y, z, k.r() * 6); k.tube('rope', p, 0.013, { segs: 5, curve: false, color: c }); k.end(); }
export function fender(k, x, y, z, side = 1, c = 0x2e5f86, top = 0.35) { k.at(x, y, z); k.lathe('metal', [[0, -0.30], [0.045, -0.29], [0.055, -0.25], [0.10, -0.19], [0.112, -0.08], [0.112, 0.10], [0.10, 0.19], [0.055, 0.25], [0.045, 0.29], [0, 0.30]], { color: 0xe6e2d6, paint: 1, wear: 0.16, segs: 12 }); for (const s of [1, -1]) k.lathe('metal', s > 0 ? [[0.102, 0.185], [0.058, 0.252], [0.048, 0.295], [0, 0.305]] : [[0, -0.305], [0.048, -0.295], [0.058, -0.252], [0.102, -0.185]], { color: c, paint: 1, wear: 0.1, segs: 12 }); k.rope([[0, 0.28, 0], [0, 0.5, 0], [-side * 0.06, 0.28 + top, 0]], 0.009); k.end(); }
export function barrel(k, x, y, z, ry, r, l, o = {}) { // lying along z; o.steel or plastic
  k.at(x, y, z, ry, Math.PI / 2, 0); const h = l / 2, p = [[0, -h], [r * 0.9, -h], [r * 0.93, -h - 0.008], [r, -h], [r, -h * 0.94]]; for (const q of [-0.36, 0.36]) p.push([r * 0.985, h * (q - 0.05)], [r * 1.03, h * q], [r * 0.985, h * (q + 0.05)]); p.push([r, h * 0.94], [r, h], [r * 0.93, h + 0.008], [r * 0.9, h], [0, h]);
  k.lathe('metal', p, { color: o.color ?? 0x2b5f8c, paint: 1, wear: o.wear ?? 0.5, segs: 18, crisp: 0.75, surf: [1, o.wear ?? 0.5, 1, 1] }); k.group(r * 0.55, h + 0.012, 0, 0, 0, 0, 1, () => k.cyl('metal', 0.03, 0.015, { color: 0x222222, paint: 1, wear: .2, segs: 8 })); k.end();
}
// stanchions and rails along points (deck edge)
export function rail(k, pts, h, o = {}) {
  const top = pts.map(p => V(p.x, p.y + h, p.z)), n = pts.length - 1, sty = o.style || 'steel', every = o.every || 2, c = o.color ?? 0xd8d8d2;
  if (sty === 'steel') { k.tube('metal', top, 0.017, { color: c, paint: o.paint ?? 0, wear: 0.12, curve: false, segs: 7 }); if (o.mid !== false) k.tube('metal', pts.map(p => V(p.x, p.y + h * 0.52, p.z)), 0.010, { color: c, paint: o.paint ?? 0, wear: 0.12, curve: false, segs: 5 }); for (let i = 0; i <= n; i += every) { k.tube('metal', [pts[i], top[i]], 0.014, { color: c, paint: o.paint ?? 0, wear: 0.2, segs: 6 }); k.at(pts[i].x, pts[i].y, pts[i].z); k.cyl('metal', 0.032, 0.012, { color: c, paint: o.paint ?? 0, wear: 0.3, segs: 8 }); k.end(); } }
  else if (sty === 'wood') { k.sweep('wood', top, rectProf(0.10, 0.045, 0.014), { color: o.cap ?? 0x7a4624, paint: 0, wear: 0.2 }); for (let i = 0; i < n; i++) for (let j = 0; j < (o.bal || 2); j++) { const p = pts[i].clone().lerp(pts[i + 1], (j + 0.5) / (o.bal || 2)); k.at(p.x, p.y, p.z); const q = h - 0.02; k.lathe('wood', [[0.026, 0], [0.026, q * 0.16], [0.016, q * 0.2], [0.03, q * 0.42], [0.034, q * 0.5], [0.016, q * 0.78], [0.026, q * 0.84], [0.026, q]], { color: o.color ?? 0xe4ddca, paint: o.paint ?? 1, wear: o.wear ?? 0.35, segs: 7 }); k.end(); } for (let i = 0; i <= n; i += every) k.group(pts[i].x, pts[i].y + h * 0.5, pts[i].z, 0, 0, 0, 1, () => k.box('wood', 0.09, h + 0.02, 0.09, { color: o.color ?? 0xe4ddca, paint: o.paint ?? 1, wear: 0.4 })); }
  else { for (let i = 0; i <= n; i += every) { const p = pts[i], lean = (k.r() - 0.5) * 0.05; k.tube('wood', [[p.x, p.y - 0.15, p.z], [p.x + lean, p.y + h + 0.06, p.z + lean]], t => 0.036 - t * 0.006, { color: 0x9a8a72, wear: 0.9, segs: 7, rough: 0.12 }); } for (const f of [1, 0.55]) for (let i = 0; i + every <= n; i += every) k.sag([pts[i].x, pts[i].y + h * f, pts[i].z], [pts[i + every].x, pts[i + every].y + h * f, pts[i + every].z], 0.05 + k.r() * 0.04, 0.012); }
}

/* ---------- masts and sails ---------- */
export function mast(k, x, y, z, h, r, o = {}) {
  const c = o.color ?? 0x9c6a36, rk = o.rake || 0; k.tube('wood', [[x, y - 0.1, z], [x, y + h, z - h * rk]], t => r * (1 - t * 0.42), { color: c, wear: o.wear ?? 0.25, segs: 12, steps: 6, curve: false, rough: o.rough || 0 });
  if (!o.crude) { for (const f of [0.02, 0.34, 0.66, 0.97]) { k.at(x, y + h * f, z - h * rk * f); k.cyl('metal', r * (1 - f * 0.42) + 0.007, 0.055, { color: 0x3a3d40, paint: 0.6, wear: 0.4, segs: 12 }); k.end(); } k.at(x, y + h, z - h * rk); k.lathe('wood', [[r * 0.6, 0], [r * 0.95, 0.03], [r * 0.95, 0.06], [r * 0.35, 0.09], [r * 0.5, 0.14], [0, 0.2]], { color: 0xc9a03e, paint: 1, wear: 0.1, segs: 10 }); k.end(); }
  return V(x, y + h, z - h * rk);
}
export function shroud(k, a, b, o = {}) { k.tube(o.mat || 'metal', [a, b], o.r || 0.008, { color: 0x4a4d50, paint: 0.4, wear: 0.2, segs: 5, ...o }); if (!o.plain) { const A = V(...a), B = V(...b), d = B.clone().sub(A).normalize(); k.tube('metal', [B.clone().addScaledVector(d, -0.34), B.clone().addScaledVector(d, -0.06)], 0.017, { color: 0xb8bcc0, paint: 0, wear: 0.15, segs: 6 }); } }
export function ratlines(k, a1, a2, b, n = 12) { // two shrouds a1,a2 (deck) to b (mast), with rope steps
  for (let i = 1; i < n; i++) { const t = i / (n + 1.5), p = V(...a1).lerp(V(...b), t), q = V(...a2).lerp(V(...b), t); k.tube('rope', [p, q], 0.007, { segs: 4, color: 0x5a4a34 }); }
}
// c = corners [bottom fore, bottom aft, top fore, top aft]; belly along dir
export function sail(k, c, o = {}) {
  const [a, b, d, e] = c.map(p => V(...p)), nu = o.nu || 12, nv = o.nv || 14, dir = V(...(o.dir || [1, 0, 0])).normalize(), belly = o.belly ?? 0.4, fl = o.flutter ?? 0.02, W = a.distanceTo(b), H = a.distanceTo(d);
  const P = (u, v) => { const lo = a.clone().lerp(b, u), hi = d.clone().lerp(e, u), p = lo.lerp(hi, v), w = Math.sin(Math.PI * Math.pow(u, o.draft ?? 0.75)) * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.10)), 0.8); p.addScaledVector(dir, w * belly); const roach = o.roach || 0; if (roach) p.addScaledVector(V(...(o.roachDir || [0, -1, 0])), -roach * Math.sin(Math.PI * u) * (1 - v)); return p; };
  k.grid('cloth', nv, nu, (i, j) => { const p = P(j / nu, i / nv); return [p.x, p.y, p.z, j / nu * W, i / nv * H]; }, { color: o.color ?? 0xe6dcc0, jitter: 0.02, uvr: false, surfFn: (i, j) => { const u = j / nu, v = i / nv; return [fl * Math.sin(Math.PI * clamp(v)) * (0.3 + u), u * 1.2 + v * 0.7, 1, 1]; } });
  // patches, sewn on a finger proud of the cloth
  for (const q of o.patches || []) for (const sd of [1, -1]) k.grid('cloth', 4, 4, (i, j) => { const u = q[0] + j / 4 * q[2] / W, v = q[1] + i / 4 * q[3] / H, p = P(u + i * 0.004, v).addScaledVector(dir, 0.012 * sd); return [p.x, p.y, p.z, j * 0.1, i * 0.1]; }, { color: q[4], uvr: false, surfFn: (i, j) => [fl * Math.sin(Math.PI * (q[1] + i / 4 * q[3] / H)) * (0.3 + q[0] + j / 4 * q[2] / W), (q[0] + j / 4 * q[2] / W) * 1.2 + (q[1] + i / 4 * q[3] / H) * 0.7, 0, 1] });
  const edge = (f, r = o.bolt ?? 0.011) => k.tube('rope', Array.from({ length: 15 }, (_, i) => P(...f(i / 14))), r, { segs: 5, curve: false, color: 0xcdb98c });
  edge(t => [t, 0]); edge(t => [0, t]); edge(t => [1, t]); if (d.distanceTo(e) > 0.2) edge(t => [t, 1]);
  if (o.reef) for (const v of o.reef) for (let j = 1; j < nu; j++) { const p = P(j / nu, v); k.rope([[p.x + dir.x * .02, p.y, p.z + dir.z * .02], [p.x + dir.x * .03, p.y - 0.09, p.z + dir.z * .03], [p.x + dir.x * .02, p.y - 0.2, p.z + dir.z * .02 + 0.015]], 0.005, { segs: 4 }); }
  return P;
}
export function furled(k, a, b, r, o = {}) { // sail bundled along a spar, with gaskets
  const A = V(...a), B = V(...b), n = 18, pts = Array.from({ length: n + 1 }, (_, i) => A.clone().lerp(B, i / n).add(V((k.r() - .5) * r * .3, (k.r() - .5) * r * .3, 0))); const sw = Array.from({ length: n + 1 }, () => 0.8 + k.r() * 0.35);
  k.tube('cloth', pts, t => r * (0.55 + 0.45 * Math.sin(Math.PI * clamp(t * 0.94 + 0.03))) * sw[Math.round(t * n)] , { color: o.color ?? 0xdccfae, curve: false, segs: 12, rough: 0.22, surf: [0, 0, 0, 1] });
  for (let i = 1; i < n; i += 2) { const p = pts[i], d = B.clone().sub(A).normalize(); const X = V(0, 1, 0).cross(d).normalize(); const ring = Array.from({ length: 11 }, (_, j) => { const t = j / 10 * 6.283; return p.clone().addScaledVector(X, Math.cos(t) * r * 1.02 * sw[i]).add(V(0, Math.sin(t) * r * 1.02 * sw[i], 0)); }); k.tube('rope', ring, 0.009, { segs: 5, curve: false }); }
}
export function pennant(k, x, y, z, l, h, c, o = {}) { k.grid('cloth', 10, 3, (i, j) => { const t = i / 10, hh = h * (1 - t * (o.taper ?? 0.85)); return [x + Math.sin(t * 5) * 0.03 * t, y + (j / 3 - 0.5) * hh, z - t * l, t * l, j / 3 * h]; }, { color: c, uvr: false, surfFn: i => [i / 10 * (o.amp ?? 0.05), i / 10 * 0.9, 0, 1] }); }

/* ---------- wheelhouse ---------- */
export function wheelhouse(k, o) {
  const { x = 0, y, z0, z1, w, h = 2.1, rake = 0.22, color = 0xeae4d4, wear = 0.35, door = 'aft', doorW = 0.95, trim = 0x7a4624, mat = 'wood', low, open } = o, L = z1 - z0, X = w / 2, cols = [], t = 0.055;
  const wo = { color, paint: 1, wear, t, frameColor: trim, frameMat: 'wood', uvr: true }, vb = o.sill ?? 1.02, vt = h - 0.2;
  const shear = r => { k.stack.push(k.m.clone().multiply(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, r, 1, 0, 0, 0, 0, 1))); };
  // front, leaning
  k.at(x, y, z1); shear(rake / h); const n = o.front || 3, gap = 0.11, ww = (w - gap * (n + 1)) / n; k.wall(mat, [-X, 0, 0], [X, 0, 0], h, Array.from({ length: n }, (_, i) => [gap + i * (ww + gap), vb, gap + i * (ww + gap) + ww, vt, 0.07]), wo); k.end(); k.end();
  // sides
  for (const s of [1, -1]) { k.at(x + s * X, y, z0); const nn = o.side ?? 2, sw = (L - gap * (nn + 1)) / nn, isDoor = door === 'side' && s === 1; const holes = []; for (let i = 0; i < nn; i++) { if (isDoor && i === 0) holes.push([gap, 0.10, gap + doorW, h - 0.18, 0.05, 'door']); else { const q = isDoor ? gap * 2 + doorW : gap + i * (sw + gap), e = gap + i * (sw + gap) + sw; if (e - q > 0.2) holes.push([q, vb, e, vt, 0.07]); } }
    k.wall(mat, [0, 0, 0], [0, 0, L], h, holes, { ...wo, outline: (l, hh) => [[0, 0], [l, 0], [l + rake, hh], [0, hh]] }); k.end(); }
  // aft
  if (!open) { k.at(x, y, z0); const d0 = (w - doorW) / 2 + (o.doorX || 0); const H = door === 'aft' ? [[d0, 0.10, d0 + doorW, h - 0.18, 0.05, 'door']] : []; if (door === 'aft') { if (d0 > 0.5) H.push([gap, vb, d0 - gap, vt, 0.07]); if (w - d0 - doorW > 0.5) H.push([d0 + doorW + gap, vb, w - gap, vt, 0.07]); } else H.push([gap, vb, w - gap, vt, 0.07]);
    k.wall(mat, [-X, 0, 0], [X, 0, 0], h, H, wo);
    if (door === 'aft') { k.at(-X + d0, 0.1, -0.03, -1.9 * (o.doorSwing ?? 1)); k.wall(mat, [0, 0, 0], [doorW, 0, 0], h - 0.29, [[0.17, 1.0, doorW - 0.17, h - 0.5, 0.06]], { ...wo, t: 0.04, color: o.doorColor ?? trim, paint: o.doorColor ? 1 : 0, wear: 0.25 }); k.group(doorW - 0.09, 0.95, 0.05, 0, 0, 0, 1, () => k.ball('metal', 0.03, { color: 0xb8872e, paint: 0, wear: 0, segs: 8 })); k.end(); }
    k.end(); }
  // corner posts, base moulding
  for (const s of [1, -1]) { k.beam('wood', [x + s * X, y, z0], [x + s * X, y + h, z0], 0.08, 0.08, { color: trim, wear: 0.2 }); k.beam('wood', [x + s * X, y, z1], [x + s * X, y + h, z1 + rake], 0.08, 0.08, { color: trim, wear: 0.2 }); k.beam('wood', [x + s * (X + 0.03), y + 0.05, z0], [x + s * (X + 0.03), y + 0.05, z1], 0.05, 0.10, { color: trim, wear: 0.3 }); k.beam('wood', [x + s * (X + 0.03), y + vb - 0.12, z0], [x + s * (X + 0.03), y + vb - 0.12, z1 + rake * 0.45], 0.035, 0.05, { color: trim, wear: 0.3 }); }
  k.beam('wood', [x - X, y + 0.05, z1 + 0.04], [x + X, y + 0.05, z1 + 0.04], 0.05, 0.10, { color: trim, wear: 0.3 });
  // roof with camber, overhang and a painted edge
  const ov = o.over ?? 0.2, rz0 = z0 - (o.overAft ?? ov), rz1 = z1 + rake + (o.visor ?? 0.32), RX = X + ov * 0.8, cam = o.camber ?? 0.09, ry = y + h, rc = o.roof ?? 0xd9d4c4, yt = u => ry + 0.055 + cam * (1 - u * u);
  for (const f of [0, 1]) k.grid(mat, 8, 10, (i, j) => { const zz = lerp(rz0, rz1, i / 8), u = j / 5 - 1, bow = o.bowRoof ? (i === 8 ? -0.12 * u * u : 0) : 0; return [x + u * RX, yt(u) - (f ? 0.065 : 0), zz + bow, zz, u * RX]; }, { flip: !!f, color: f ? 0xe8e0cc : rc, paint: 1, wear: f ? 0.1 : 0.45 });
  const rim = (a, b) => k.sweep('wood', a, rectProf(0.045, 0.095, 0.012), { color: trim, wear: 0.25 }); for (const s of [1, -1]) rim([V(x + s * RX, yt(1) - 0.03, rz0), V(x + s * RX, yt(1) - 0.03, rz1)]); for (const zz of [rz0, rz1]) rim(Array.from({ length: 11 }, (_, i) => V(x + (i / 5 - 1) * RX, yt(i / 5 - 1) - 0.03, zz)));
  if (o.floor !== false) { k.at(x, y + 0.004, (z0 + z1) / 2); k.box('wood', w - 0.06, 0.02, L - 0.04, { color: 0x6b4a2e, wear: 0.3, bevel: 0.003 }); k.end(); }
  if (o.console !== false) { const cw = w - 0.24, cz = z1 - 0.22; k.at(x, y, cz); k.group(0, 0.42, 0, 0, 0, 0, 1, () => k.box('wood', cw, 0.84, 0.36, { color: 0x7a4624, wear: 0.15 })); k.group(0, 0.89, 0.03, 0, -0.18, 0, 1, () => k.box('wood', cw + 0.04, 0.04, 0.5, { color: 0x8d5630, wear: 0.08 }));
    for (let i = 0; i < 4; i++) k.group(-cw * 0.42 + i * 0.13, 0.94, -0.03, 0, -0.5, 0, 1, () => { k.cyl('metal', 0.048, 0.035, { color: 0xb8872e, paint: 0, wear: 0, segs: 14 }); k.at(0, 0.0355, 0); k.cyl('metal', 0.04, 0.002, { color: 0xf0ecdd, paint: 1, wear: 0, segs: 14 }); k.end(); });
    hw(k, 'throttle', cw * 0.30, 0.91, -0.03, 0, 1); hw(k, 'compass', cw * 0.02, 0.92, 0.10, 0, 1); k.end(); }
  if (cols) { const cr = 0.10, step = 0.3, line = (ax, az, bx, bz, skip) => { const l = Math.hypot(bx - ax, bz - az), m = Math.ceil(l / step); for (let i = 0; i <= m; i++) { const px = lerp(ax, bx, i / m), pz = lerp(az, bz, i / m); if (skip && skip(px, pz)) continue; cols.push({ x: px, z: pz, r: cr }); } }; const dx = x + (o.doorX || 0); line(x - X, z1 - 0.2, x + X, z1 - 0.2); if (!open) line(x - X, z0, x + X, z0, door === 'aft' ? px => Math.abs(px - dx) < doorW / 2 + 0.03 : null); if (door === 'aft' && !open) for (const s of [1, -1]) cols.push({ x: dx + s * (doorW / 2 + 0.06), z: z0, r: 0.08 }); line(x - X, z0, x - X, z1); line(x + X, z0, x + X, z1, door === 'side' ? (px, pz) => pz > z0 + 0.12 && pz < z0 + gap + doorW : null); }
  return { cols, roofY: ry + 0.055 + cam, wheel: V(x, y + 1.02, z1 - 0.52), helm: { x, y, z: z1 - 1.05 }, rz0, rz1, RX, roofAt: px => yt(clamp((px - x) / RX, -1, 1)) };
}

/* ---------- lettering ---------- */
export function nameBoard(text, o = {}) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'); g.clearRect(0, 0, 1024, 256); g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 150; const font = () => `${o.style || '700'} ${px}px ${o.font || 'Georgia, serif'}`; g.font = font(); while (g.measureText(text).width > 960) { px -= 6; g.font = font(); }
  if (o.shadow !== null) { g.fillStyle = o.shadow || 'rgba(20,12,6,.75)'; g.fillText(text, 517, 122); } g.fillStyle = o.color || '#f2e6c4'; g.fillText(text, 512, 116); if (o.port) { g.font = `600 52px ${o.font || 'Georgia, serif'}`; g.fillText(o.port, 512, 218); }
  g.globalCompositeOperation = 'destination-out'; let s = text.length * 977; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < (o.worn ?? 1) * 900; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.6})`; g.beginPath(); g.ellipse(r() * 1024, r() * 256, 1 + r() * 7, 0.6 + r() * 1.6, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false });
}
