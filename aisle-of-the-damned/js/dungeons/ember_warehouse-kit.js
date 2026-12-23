// The Ember Warehouse's workshop: a small mesh builder and everything made with it (racks, crates, the forklift, the
// furnace ...). ember_warehouse-view.js places the results. Browser only, no Math.random.
//
//   const b = new B(THREE, rng)     b.box(w, h, d, x, y, z, { c, e, bevel, rx, ry, rz })   y is the bottom; colours are sRGB
//   b.at(x, y, z, ry, fn)           everything fn makes, moved and turned
//   b.geo()                         position, normal, colour, aE (heat 0..1: 0 cold steel, 0.4 dull red, 0.8 orange, 1 white-hot)
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t;
const HEX = new Map();

export class B {
  constructor(THREE, r) { this.T = THREE; this.r = r; this.p = []; this.n = []; this.c = []; this.e = []; this.w = null; this.wn = null; this.wo = null; this.m = new THREE.Matrix4(); this.l = new THREE.Matrix4(); this.k = new THREE.Matrix4(); this.v = new THREE.Vector3(); this.u = new THREE.Vector3(); this.eu = new THREE.Euler(); this.heat = null; this.dirt = 0.5; }
  // which way the wall behind it faces and where the piece stands: with it the piece sinks with the wall when seen from above
  wall(nx, nz, x = 0, z = 0) { this.w ||= []; this.wo ||= []; this.wn = [nx, nz, x, z]; return this; }
  at(x, y, z, ry, fn, rx = 0, rz = 0) { const old = this.m.clone(); this.m.multiply(new this.T.Matrix4().makeRotationFromEuler(this.eu.set(rx, ry, rz, 'YXZ')).setPosition(x, y, z)); fn(this); this.m.copy(old); return this; }
  col(hex) { let c = HEX.get(hex); if (!c) { const q = new this.T.Color(hex); HEX.set(hex, c = [q.r, q.g, q.b]); } const j = 1 + (this.r() - 0.5) * 0.16; return [c[0] * j, c[1] * j, c[2] * j]; }
  frame(x, y, z, o) { this.l.makeRotationFromEuler(this.eu.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')).setPosition(x, y, z); this.k.multiplyMatrices(this.m, this.l); }
  // one flat face: corners in turn (seen from outside, anticlockwise), local to the frame
  face(pts, c, e, nrm) {
    const { v, u } = this, q = pts.map(p => { v.set(p[0], p[1], p[2]).applyMatrix4(this.k); return [v.x, v.y, v.z]; }); let N = null;
    if (!nrm) { const [a, b, d] = q, ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], bx = d[0] - a[0], by = d[1] - a[1], bz = d[2] - a[2]; N = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]; const l = Math.hypot(...N) || 1; N = N.map(x => x / l); }
    for (let i = 1; i < q.length - 1; i++) for (const j of [0, i, i + 1]) {
      const s = q[j]; this.p.push(s[0], s[1], s[2]); let nn = N; if (nrm) { u.set(...nrm[j]).transformDirection(this.k); nn = [u.x, u.y, u.z]; } this.n.push(nn[0], nn[1], nn[2]);
      const a = lerp(this.dirt, 1, Math.min(1, Math.max(0, s[1] * 1.6))), h = e ?? 0; this.c.push(c[0] * a, c[1] * a, c[2] * a); this.e.push(this.heat ? Math.max(h, this.heat(s[0], s[1], s[2])) : h); if (this.w) { this.w.push(this.wn[0], this.wn[1]); this.wo.push(this.wn[2], this.wn[3]); }
    }
  }
  box(w, h, d, x, y, z, o = {}) {
    this.frame(x, y + h / 2, z, o); const X = w / 2, Y = h / 2, Z = d / 2, c = this.col(o.c || '#5c6a7a'), e = o.e, b = Math.min(o.bevel || 0, X * 0.8, Y * 0.8, Z * 0.8), tx = o.tx ?? 1, tz = o.tz ?? 1;      // tx, tz: the top is this much narrower
    const P = (a, b2, c2) => [a * (b2 > 0 ? tx : 1), b2, c2 * (b2 > 0 ? tz : 1)];
    if (!b) { const F = (...q) => this.face(q.map(p => P(...p)), c, e);
      F([-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z]); F([X, -Y, -Z], [-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z]); F([X, -Y, Z], [X, -Y, -Z], [X, Y, -Z], [X, Y, Z]); F([-X, -Y, -Z], [-X, -Y, Z], [-X, Y, Z], [-X, Y, -Z]); F([-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z]); if (!o.nb) F([-X, -Y, -Z], [X, -Y, -Z], [X, -Y, Z], [-X, -Y, Z]); return this; }
    const x1 = X - b, y1 = Y - b, z1 = Z - b, lit = c.map(q => q * 1.22), F = (q, k = c) => this.face(q.map(p => P(...p)), k, e);
    for (const s of [1, -1]) { const f = q => s > 0 ? q : q.slice().reverse();
      F(f([[-x1, -y1, s * Z], [x1, -y1, s * Z], [x1, y1, s * Z], [-x1, y1, s * Z]])); F(f([[s * X, -y1, z1], [s * X, -y1, -z1], [s * X, y1, -z1], [s * X, y1, z1]])); if (s > 0 || !o.nb) F(f([[-x1, s * Y, z1], [x1, s * Y, z1], [x1, s * Y, -z1], [-x1, s * Y, -z1]]));
      for (const t of [1, -1]) { const g = q => s * t > 0 ? q : q.slice().reverse();           // the twelve worn edges
        F(g([[s * X, -y1, t * z1], [s * X, y1, t * z1], [s * x1, y1, t * Z], [s * x1, -y1, t * Z]]), lit); if (s > 0 || !o.nb) { F(g([[-x1, s * y1, t * Z], [x1, s * y1, t * Z], [x1, s * Y, t * z1], [-x1, s * Y, t * z1]]), lit); F(g([[t * X, s * y1, z1], [t * X, s * y1, -z1], [t * x1, s * Y, -z1], [t * x1, s * Y, z1]]), lit); }
        for (const u of [1, -1]) { const q = [[s * X, t * y1, u * z1], [s * x1, t * Y, u * z1], [s * x1, t * y1, u * Z]]; F(s * t * u > 0 ? q : q.reverse(), lit); } } }
    return this;
  }
  // a tapered cylinder standing on y (axis 'x' | 'z' lies it down, centred on x, y, z)
  cyl(r0, r1, h, x, y, z, o = {}) {
    const n = o.n || 12, c = this.col(o.c || '#5c6a7a'), e = o.e, ax = o.axis; this.frame(x, ax ? y : y + h / 2, z, ax === 'x' ? { rz: Math.PI / 2, ...o } : ax === 'z' ? { rx: Math.PI / 2, ...o } : o);
    const H = h / 2, sl = (r0 - r1) / h, a0 = o.a0 || 0, arc = o.arc || TAU; const at = i => { const a = a0 + i / n * arc; return [Math.sin(a), Math.cos(a)]; };
    for (let i = 0; i < n; i++) { const [s, k] = at(i), [s2, k2] = at(i + 1), f = o.flat ? null : [[s, sl, k], [s2, sl, k2], [s2, sl, k2], [s, sl, k]]; this.face([[s * r0, -H, k * r0], [s2 * r0, -H, k2 * r0], [s2 * r1, H, k2 * r1], [s * r1, H, k * r1]], c, e, f);
      if (o.cap !== false && r1 > 0) this.face([[0, H, 0], [s * r1, H, k * r1], [s2 * r1, H, k2 * r1]], o.top ? this.col(o.top) : c, o.te ?? e); if (o.foot) this.face([[0, -H, 0], [s2 * r0, -H, k2 * r0], [s * r0, -H, k * r0]], c, e); }
    return this;
  }
  // a ring lying flat (or standing, with rx): r to the middle of the band, t its thickness, h its height
  ring(r, t, h, x, y, z, o = {}) { const n = o.n || 14, c = this.col(o.c || '#5c6a7a'); this.frame(x, y + h / 2, z, o); const H = h / 2, a = r - t / 2, b = r + t / 2; for (let i = 0; i < n; i++) { const p = i / n * TAU, q = (i + 1) / n * TAU, s = Math.sin(p), k = Math.cos(p), s2 = Math.sin(q), k2 = Math.cos(q); this.face([[s * b, -H, k * b], [s2 * b, -H, k2 * b], [s2 * b, H, k2 * b], [s * b, H, k * b]], c, o.e, [[s, 0, k], [s2, 0, k2], [s2, 0, k2], [s, 0, k]]); this.face([[s2 * a, -H, k2 * a], [s * a, -H, k * a], [s * a, H, k * a], [s2 * a, H, k2 * a]], c, o.e); this.face([[s * a, H, k * a], [s * b, H, k * b], [s2 * b, H, k2 * b], [s2 * a, H, k2 * a]], c, o.e); } return this; }
  // a bar from one point to another
  bar(a, b, w, o = {}) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1e-3; return this.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(dx, dz), () => this.box(w, o.h || w, L, 0, -(o.h || w) / 2, 0, o), -Math.asin(dy / L)); }
  // links of chain hanging down from y
  chain(x, y, z, len, o = {}) { const s = o.s || 0.075, n = Math.max(1, Math.round(len / (s * 1.7))); for (let i = 0; i < n; i++) { const yy = y - (i + 1) * len / n; if (i % 2) this.box(s * 0.36, s * 2, s, x, yy, z, { c: '#4a525e', ...o }); else this.box(s, s * 2, s * 0.36, x, yy, z, { c: '#3e454f', ...o }); } return this; }
  geo(keep) {
    const T = this.T, g = new T.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new T.Float32BufferAttribute(a, n)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('aE', this.e, 1); if (this.w) { f('aW', this.w, 2); f('aO', this.wo, 2); }
    g.computeBoundingSphere(); return keep ? keep(g) : g;
  }
}

// ------------------------------------------------------------------ colours
export const C = { steel: '#54657a', steelDark: '#343f4d', steelLight: '#8496a8', beam: '#a8542a', yellow: '#d6a22a', black: '#1c1a1e', red: '#8c2f26', wood: '#a07a52', wood2: '#7e5c3e', card: '#b08a5e', teal: '#3f7480', blue: '#3c5a86', bone: '#cfc9bc', char: '#241c1a' };

// ------------------------------------------------------------------ goods
export function pallet(b, x, y, z, ry = 0, w = 1.1, d = 0.95) { b.at(x, y, z, ry, () => { for (const k of [-1, 0, 1]) b.box(0.09, 0.09, d, k * (w / 2 - 0.06), 0, 0, { c: C.wood2, nb: 1 }); for (let i = 0; i < 5; i++) b.box(w, 0.03, d / 5 * 0.78, 0, 0.09, (i - 2) * d / 5 * 1.05, { c: i % 2 ? C.wood : C.wood2, nb: 1 }); }); return 0.12; }
export function crate(b, x, y, z, s, ry = 0, o = {}) {
  const h = o.h || s; b.at(x, y, z, ry, () => { b.box(s * 0.94, h * 0.96, s * 0.94, 0, h * 0.02, 0, { c: o.c || C.wood, nb: 1 }); const k = s / 2, t = s * 0.09, c = o.c2 || C.wood2;
    for (const a of [-1, 1]) { for (const e of [-1, 1]) b.box(t, h, t, a * (k - t / 2), 0, e * (k - t / 2), { c, nb: 1 }); for (const yy of [0, h - t]) { b.box(s - t * 2, t, t * 0.7, 0, yy, a * (k - t * 0.4), { c, nb: 1 }); b.box(t * 0.7, t, s - t * 2, a * (k - t * 0.4), yy, 0, { c, nb: 1 }); } }
    if (o.brace !== false) b.box(t * 0.9, Math.hypot(h, s) * 0.8, t * 0.5, 0, h / 2 - Math.hypot(h, s) * 0.4, k - t * 0.3, { c, rz: Math.atan2(s, h) * 0.95 }); });
}
export function carton(b, x, y, z, w, h, d, ry = 0) { b.at(x, y, z, ry, () => { b.box(w, h, d, 0, 0, 0, { c: C.card, bevel: 0.015, nb: 1 }); b.box(w * 0.14, h * 0.4 + 0.004, d + 0.012, 0, h * 0.6, 0, { c: '#d6c39a', nb: 1 }); b.box(w * 0.26, h * 0.24, 0.012, w * 0.24, h * 0.18, d / 2, { c: C.bone, nb: 1 }); }); }
export function drum(b, x, y, z, s = 1, o = {}) { const c = o.c || C.blue, r = 0.29 * s, h = 0.86 * s; b.at(x, y, z, o.ry || 0, () => { b.cyl(r, r, h, 0, 0, 0, { c, n: 12, top: C.steelDark }); for (const k of [0.33, 0.66, 0.95]) b.ring(r, 0.05 * s, 0.045 * s, 0, h * k, 0, { c: o.c2 || c, n: 12 }); b.cyl(0.04 * s, 0.04 * s, 0.03, r * 0.55, h, 0, { c: C.steelLight, n: 7 }); if (o.band) b.cyl(r * 1.012, r * 1.012, h * 0.2, 0, h * 0.4, 0, { c: C.yellow, n: 14, cap: false }); }, o.rx || 0, o.rz || 0); }

// ------------------------------------------------------------------ what stands in the walls: one bay is 2.5 m long, front at z = 0, back at -1.1
// steel and wood go into two builders, so a bay is two draws whatever is on it
// cool: bent by the heat, but it has gone out
export function rackBay(b, w, r, { melt = 0, deep = 1.0, top = 4.4, end = true, cool = false } = {}) {
  const X = 1.2, lv = [0.14, 1.52, 2.9], col = [C.wood, C.wood2, '#8a7048', '#6c5a4c'], hot = y => melt ? Math.max(0, 0.62 - y * 0.42) * melt : 0; b.heat = melt && !cool ? (x, y) => hot(y) * (0.75 + 0.25 * Math.sin(x * 7)) : null;
  const sag = melt ? 0.16 : 0;
  for (const s of end ? [-1, 1] : [1]) { for (const z of [-0.07, -deep]) { b.box(0.1, top, 0.085, s * X, 0, z, { c: C.steel, rz: s * -sag * 0.35, nb: 1 }); b.box(0.2, 0.035, 0.2, s * X, 0, z, { c: C.steelDark, nb: 1 }); } for (let i = 0; i < 4; i++) b.bar([s * X, 0.25 + i, i % 2 ? -0.09 : -deep], [s * X, 1.2 + i, i % 2 ? -deep : -0.09], 0.04, { c: C.steelDark }); b.box(0.13, 0.55, 0.13, s * X, 0, -0.05, { c: C.yellow, nb: 1 }); }
  for (const [i, y] of lv.entries()) {
    const dy = melt && i ? 0.12 * i : 0;
    if (i) for (const z of [-0.06, -deep]) { if (melt) { b.bar([-X, y - 0.02, z], [0.1, y - 0.3 - dy, z], 0.05, { c: C.beam, h: 0.13 }); b.bar([0.1, y - 0.3 - dy, z], [X, y - 0.05, z], 0.05, { c: C.beam, h: 0.13 }); } else { b.box(X * 2, 0.13, 0.05, 0, y - 0.14, z, { c: C.beam, nb: 0 }); for (const s of [-1, 1]) b.box(0.05, 0.2, 0.07, s * (X - 0.07), y - 0.18, z, { c: C.steelLight }); } }
    if (i && !melt) b.box(0.34, 0.1, 0.014, (r() - 0.5) * 1.6, y - 0.125, -0.03, { c: C.bone, nb: 1 });              // a price rail
    // the goods: two loads a shelf
    for (const s of [-1, 1]) {
      if (r() < (melt ? 0.4 : 0.1)) continue; const x = s * 0.59 + (r() - 0.5) * 0.06, ry = (r() - 0.5) * 0.14, yy = y - (melt ? 0.2 + dy : 0), t = r(), z = -deep / 2 - 0.05, h = yy + pallet(w, x, yy, z, ry, 1.05, 0.86);
      if (t < 0.34) { crate(w, x, h, z, 0.86, ry, { h: 0.7 + r() * 0.2, c: r.pick(col) }); if (r() < 0.5 && i < 2) crate(w, x + (r() - 0.5) * 0.2, h + 0.9, z, 0.36, r() * 2, { brace: false }); }
      else if (t < 0.7) for (let q = 0; q < 5; q++) { const row = q > 2 ? 1 : 0; carton(w, x + ((q % 3) - (row ? 0.5 : 1)) * 0.34, h + row * 0.36, z + (r() - 0.5) * 0.1, 0.32, 0.35, 0.62 + r() * 0.12, (r() - 0.5) * 0.1); }
      else if (t < 0.88) for (const q of [-0.26, 0.26]) drum(b, x + q, h, z + 0.05, 0.86, { c: r.pick([C.blue, C.teal, C.red, C.steel]), band: r() < 0.4 });
      else for (let q = 0; q < 3; q++) w.box(0.96, 0.17, 0.7, x, h + q * 0.18, z, { c: q % 2 ? '#8c8478' : '#a59a88', bevel: 0.06, ry: ry + (r() - 0.5) * 0.1 });       // sacks
    }
  }
  b.box(X * 2, 0.1, 0.05, 0, top - 0.12, -0.07, { c: C.steel }); b.heat = null;
}
// the cavern the building fell into: basalt columns of every width, broken, leaning, with the stock they swallowed
export function basaltBay(b, w, r, i = 0) {
  const tone = ['#45434e', '#393843', '#4f4a52', '#33323c'], col = (x, z, R, h, lean) => { const f = 0.5 + r() * 0.35, c = r.pick(tone), a0 = r() * 1.0, rz = (r() - 0.5) * lean, rx = -r() * lean * 0.5; b.at(x, 0, z, 0, () => { b.cyl(R * 1.06, R, h * f, 0, 0, 0, { c, n: 6, a0, flat: true }); b.cyl(R * 0.98, R * 0.9, h * (1 - f), (r() - 0.5) * 0.06, h * f + 0.02, (r() - 0.5) * 0.05, { c, n: 6, a0: a0 + 0.12, flat: true, rx: (r() - 0.5) * 0.1, rz: (r() - 0.5) * 0.12 }); }, rx, rz); };
  for (let k = 0; k < 4; k++) { const R = 0.36 + r() * 0.1; col(-0.96 + k * 0.64, -0.82 - r() * 0.12, R, 3.9 + r() * 0.8, 0.02); }
  let x = -1.24; while (x < 1.12) { const R = 0.14 + r() * r() * 0.4, gap = r() < 0.22 ? 0.3 : 0; x += R * 0.86; if (x > 1.2) break; col(x, -R - 0.05 - r() * 0.22, R, R > 0.36 ? 2.6 + r() * 1.8 : 0.5 + r() * r() * 3.4, R > 0.36 ? 0.05 : 0.16); x += R * 0.86 + gap; }
  // what it swallowed lies where it fell: on the floor, or a third of the way into the rubble. Nothing hangs in the rock
  const heap = (x, n = 6, S = 1) => { for (let k = 0; k < n; k++) { const s = (0.13 + r() * 0.16) * S, a = r() * 3; b.cyl(s * 1.2, s * 0.6, s * (0.9 + r() * 0.6), x + (r() - 0.5) * 0.9 * S, -0.04, -0.1 - r() * 0.34, { c: r.pick(tone), n: 5, a0: a, flat: true, rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5 }); } }, any = () => r.pick([C.teal, C.red, C.blue, C.steel]);
  if (i === 1) { w.at(0.5, 0.02, -0.16, 0.12, () => pallet(w, 0, 0, 0.45, 0, 1.1, 0.9), -1.16); crate(w, -0.45, 0, -0.34, 0.62, 0.25); carton(w, -0.42, 0.62, -0.34, 0.36, 0.3, 0.32, 0.7); heap(0.55, 5, 0.8); }
  if (i === 2) { drum(b, -0.55, -0.27, -0.26, 0.95, { c: any(), rz: 0.16, rx: 0.06, band: true }); drum(b, 0.98, 0.25, -0.24, 0.92, { c: any(), rz: Math.PI / 2, ry: 0.16 }); heap(-0.5, 6, 0.8); heap(0.5, 4, 0.6); }
  if (i === 3) { for (const [px, l] of [[-0.75, 0.18], [0.5, -0.1]]) { b.box(0.1, 3.7, 0.085, px, -0.06, -0.1, { c: C.steel, rz: l }); b.box(0.13, 0.5, 0.12, px, 0, -0.09, { c: C.yellow, rz: l }); } b.bar([-0.95, 1.9, -0.1], [0.45, 1.5, -0.1], 0.05, { c: C.beam, h: 0.13 }); crate(w, -0.12, 0, -0.36, 0.66, 0.3); carton(w, 0.95, 0, -0.18, 0.4, 0.34, 0.3, 0.4); heap(-0.8, 4, 0.7); heap(0.55, 4, 0.7); }
  if (i === 4) { heap(-0.3, 9, 1.35); heap(0.7, 6, 0.9); }
  if (i === 5) { b.bar([-0.75, -0.15, -0.02], [0.35, 2.7, -0.5], 0.1, { c: C.beam, h: 0.22 }); b.bar([0.9, -0.1, -0.04], [0.2, 1.7, -0.42], 0.06, { c: C.steel, h: 0.12 }); heap(-0.72, 6, 1); heap(0.85, 5, 0.8); }
}
// corrugated siding between two posts, kick plate striped. i 1: a sheet has come off and the fire looks through
export function panelBay(b, r, i = 0) {
  for (const s of [-1, 1]) { b.box(0.16, 4.3, 0.1, s * 1.19, 0, -0.07, { c: C.steelDark }); b.box(0.06, 4.3, 0.18, s * 1.19, 0, -0.08, { c: C.steel }); }
  for (let k = 0; k < 12; k++) { const x = -1.02 + k * 0.186, torn = i === 1 && k > 3 && k < 9; b.box(0.1, torn ? 0.7 + r() * 0.5 : 3.7, 0.05, x, 0.5, -0.1, { c: r() < 0.12 ? '#5a4640' : '#4a5a6c', nb: 1, tx: 0.96, rx: torn ? 0.12 : 0 }); if (torn) b.box(0.1, 1.1 + r() * 0.4, 0.05, x, 2.9, -0.1, { c: '#4a5a6c', nb: 1, e: 0.12 }); }
  b.box(2.3, 3.8, 0.04, 0, 0.45, -0.16, { c: '#303b48', nb: 1, e: i === 1 ? 0.34 : 0 }); b.box(2.3, 0.5, 0.07, 0, 0, -0.08, { c: C.black, nb: 1 }); for (let k = 0; k < 7; k++) b.box(0.16, 0.5, 0.02, -1 + k * 0.33, 0, -0.045, { c: C.yellow, nb: 1 });
  for (const y of [1.45, 2.85, 4.1]) if (i !== 1 || y !== 2.85) b.box(2.4, 0.12, 0.08, 0, y, -0.07, { c: C.steelDark });
  b.box(0.3, 0.42, 0.12, -0.8, 1.62, -0.03, { c: '#6b7784', bevel: 0.03 }); b.box(0.06, 0.12, 0.04, -0.8, 1.76, 0.04, { c: C.red }); b.bar([-0.8, 2.04, -0.04], [-0.8, 4.2, -0.04], 0.05, { c: C.steelLight });      // a fuse box and its conduit
}
// pipes over soot-black sheet: some for steam, some for what the furnace drinks
export function pipesBay(b, r, i = 0) {
  b.box(2.5, 4.3, 0.05, 0, 0, -0.42, { c: '#262b34', nb: 1 }); for (const y of [0.55, 2.0, 3.5]) b.box(2.5, 0.09, 0.09, 0, y, -0.36, { c: C.steelDark });
  const pipe = (x, R, c, e, y0 = 0, y1 = 4.3) => { b.cyl(R, R, y1 - y0, x, y0, -0.36 + R + 0.04, { c, n: 9, cap: false }); for (const y of [y0 + 0.35 + r() * 0.3, y0 + 1.7 + r() * 0.4, y1 - 0.7]) if (y < y1) b.cyl(R * 1.45, R * 1.45, 0.09, x, y, -0.36 + R + 0.04, { c: C.steelDark, n: 9, foot: true, e }); };
  if (i === 0) { pipe(-0.95, 0.13, '#6c3e2a'); pipe(-0.56, 0.17, C.steel); pipe(-0.12, 0.09, '#8a6a3a'); pipe(0.14, 0.09, C.steelLight); pipe(0.98, 0.15, '#6c3e2a', 0.2); b.cyl(0.13, 0.13, 1.0, 0.6, 1.25, -0.2, { axis: 'x', c: C.steel, n: 9, foot: true }); pipe(0.6, 0.12, C.steel, 0, 0, 1.25); }
  else { for (const [y, R, c] of [[0.95, 0.16, '#6c3e2a'], [1.4, 0.1, C.steelLight], [2.55, 0.2, C.steel], [3.05, 0.1, '#8a6a3a']]) { b.cyl(R, R, 2.5, 0, y, -0.36 + R + 0.04, { axis: 'x', c, n: 9 }); for (const x of [-0.85, 0.55]) b.cyl(R * 1.4, R * 1.4, 0.1, x + r() * 0.3, y, -0.36 + R + 0.04, { axis: 'x', c: C.steelDark, n: 9, foot: true }); } pipe(-0.25, 0.12, C.steel, 0, 0, 2.5); }
  b.ring(0.19, 0.045, 0.05, -0.1, 1.95, -0.02, { c: C.red, n: 11, rx: Math.PI / 2 }); for (const a of [0, 1.05, 2.1]) b.box(0.34, 0.03, 0.03, -0.1, 1.94, -0.02, { c: C.red, rz: a }); b.cyl(0.13, 0.13, 0.07, 0.62, 1.8, -0.06, { axis: 'z', c: C.bone, n: 11, foot: true }); b.ring(0.14, 0.04, 0.07, 0.62, 1.765, -0.06, { c: '#8a6a3a', n: 11, rx: Math.PI / 2 });
  b.box(2.5, 0.07, 0.3, 0, 3.86, -0.2, { c: C.steel }); for (let k = 0; k < 4; k++) b.bar([-1.2 + r() * 0.3, 3.95, -0.28 + k * 0.05], [1.2, 3.95 - r() * 0.05, -0.28 + k * 0.05], 0.04, { c: r.pick([C.black, C.red, C.blue]) }); b.bar([0.3, 3.9, -0.06], [0.42, 2.7, -0.04], 0.03, { c: C.black }); b.box(2.5, 0.36, 0.08, 0, 0, -0.34, { c: C.black }); for (let k = 0; k < 7; k++) b.box(0.16, 0.36, 0.02, -1.05 + k * 0.35, 0, -0.29, { c: C.yellow, nb: 1 });
}
// the foreman's office on its stilts; the window (a picture, ember_warehouse-set.js) hangs at y 2.05..3.75
export function officeBay(b, w, r) {
  for (const s of [-1, 1]) { b.box(0.16, 4.35, 0.16, s * 1.17, 0, -0.1, { c: C.steel }); b.box(0.2, 0.5, 0.2, s * 1.17, 0, -0.1, { c: C.yellow }); b.bar([s * 1.1, 1.2, -0.1], [s * 0.5, 1.72, -0.1], 0.08, { c: C.steelDark }); }
  b.box(2.5, 0.16, 1.3, 0, 1.72, -0.55, { c: C.steelDark }); b.box(2.5, 0.12, 0.05, 0, 1.74, 0.1, { c: C.yellow }); b.box(2.3, 2.4, 0.1, 0, 1.88, -0.28, { c: '#46545f', nb: 1 }); b.box(2.5, 0.22, 0.5, 0, 4.2, -0.2, { c: C.steelDark, bevel: 0.04 }); b.box(2.2, 0.1, 0.1, 0, 1.98, -0.17, { c: C.steelLight }); b.box(2.2, 0.1, 0.1, 0, 3.78, -0.17, { c: C.steelLight }); for (const x of [-1.05, 1.05]) b.box(0.09, 1.8, 0.1, x, 1.98, -0.17, { c: C.steelLight });
  for (let k = 0; k < 6; k++) b.box(0.62, 0.05, 0.2, -0.62, 0.22 + k * 0.27, -0.95 + k * 0.14, { c: C.steel }); b.bar([-0.96, 0.2, -1.0], [-0.96, 1.75, -0.2], 0.06, { c: C.yellow }); b.bar([-0.28, 0.2, -1.0], [-0.28, 1.75, -0.2], 0.06, { c: C.yellow }); for (const s of [-1, 1]) b.bar([s * 1.2, 1.85, 0.1], [s * 1.2, 2.5, 0.1], 0.045, { c: C.yellow });
  crate(w, 0.62, 0, -0.6, 0.7, 0.15); carton(w, 0.5, 0.7, -0.6, 0.42, 0.34, 0.4, 0.4); drum(b, 0.1, 0, -0.8, 0.9, { c: C.blue, band: true }); b.cyl(0.09, 0.07, 0.14, 1.0, 4.42, -0.1, { c: '#ff9a20', e: 0.85, n: 8 });
}
// a dock whose lorry backed into the lava and stayed: the shutter is bent out, the load burns, and it is coming in
export function burnBay(b, w, r) {
  for (const s of [-1, 1]) { b.box(0.2, 3.5, 0.24, s * 1.13, 0, -0.08, { c: C.yellow, nb: 1 }); for (let i = 0; i < 5; i++) b.box(0.21, 0.32, 0.25, s * 1.13, 0.2 + i * 0.66, -0.079, { c: C.black }); }
  b.box(2.5, 0.8, 0.4, 0, 3.45, -0.2, { c: C.steelDark, bevel: 0.04 }); b.cyl(0.2, 0.2, 2.2, 0, 3.6, 0.02, { axis: 'x', c: C.steel, n: 10, foot: true });
  b.heat = (x, y, z) => Math.max(0, 0.7 - y * 0.2 - Math.abs(x) * 0.12); for (let i = 0; i < 9; i++) { const u = i / 8, bulge = Math.sin(u * 2.6) * 0.24; for (const s of [-1, 1]) b.box(1.0 - u * 0.1, 0.13, 0.04, s * (0.52 + (1 - u) * 0.09), 2.15 + i * 0.145, -0.1 + bulge * 0.6, { c: i ? C.steelLight : C.red, rz: s * (1 - u) * 0.3, ry: s * (1 - u) * -0.25, nb: 1 }); }
  b.heat = (x, y, z) => 0.3 + 0.35 * Math.max(0, 1 - y * 0.35) + (z < -0.9 ? 0.14 : 0); for (const s of [-1, 1]) b.box(0.05, 2.6, 1.0, s * 1.0, 0.05, -0.62, { c: '#6a5a58' }); b.box(2.0, 2.6, 0.04, 0, 0.05, -1.1, { c: '#3a2020' }); for (let i = 0; i < 4; i++) b.box(0.05, 2.4, 0.05, -0.75 + i * 0.5, 0.1, -1.05, { c: C.black });
  b.heat = null; const top = [[-0.55, 0.3, 0.42], [0.15, 0.36, 0.5], [0.68, 0.24, 0.34], [-0.15, 0.2, 0.3], [0.4, 0.16, 0.26]]; for (const [i, [x, h, R]] of top.entries()) { b.cyl(R * 1.3, R * 0.7, h, x, -0.02, -0.5 + i * 0.08 + (i > 2 ? 0.42 : 0), { c: '#1a1214', n: 9, e: 0.42 + r() * 0.3, te: 0.86 }); }      // what oozes over the sill
  b.box(2.05, 0.3, 0.8, 0, -0.02, -0.72, { c: '#1a1214', e: 0.8 }); crate(w, -0.45, 0.3, -0.72, 0.78, 0.2); crate(w, 0.5, 0.26, -0.8, 0.62, -0.3); crate(w, -0.3, 1.06, -0.78, 0.5, 0.6); pallet(w, 0.1, 0.1, -0.02, 0.4, 0.9, 0.5);
}
// a loading dock: the shutter half up, a cold-lit trailer behind it
export function dockBay(b, w, r) {
  for (const s of [-1, 1]) { b.box(0.2, 3.5, 0.24, s * 1.13, 0, -0.08, { c: C.yellow, nb: 1 }); for (let i = 0; i < 5; i++) b.box(0.21, 0.32, 0.25, s * 1.13, 0.2 + i * 0.66, -0.079, { c: C.black }); b.box(0.24, 0.5, 0.2, s * 0.9, 0, 0.02, { c: '#26242a', bevel: 0.04 }); }
  b.box(2.5, 0.8, 0.4, 0, 3.45, -0.2, { c: C.steelDark, bevel: 0.04 }); b.cyl(0.2, 0.2, 2.2, 0, 3.6, 0.02, { axis: 'x', c: C.steel, n: 10, foot: true });
  for (let i = 0; i < 7; i++) b.box(2.06, 0.15, 0.05, 0, 2.35 + i * 0.165, -0.12 - (i % 2) * 0.012, { c: i ? C.steelLight : C.red, bevel: 0.02 });
  for (const s of [-1, 1]) b.box(0.05, 2.5, 1.0, s * 1.0, 0.05, -0.62, { c: '#8ea0b4' }); b.box(2.05, 0.1, 1.0, 0, 0.02, -0.62, { c: '#4c5a6a' });
  crate(w, -0.5, 0.12, -0.75, 0.8, 0.1); carton(w, 0.42, 0.12, -0.8, 0.6, 0.5, 0.5, -0.1); carton(w, 0.5, 0.62, -0.8, 0.45, 0.4, 0.42, 0.2);
}

// ------------------------------------------------------------------ props on the floor
export function forklift(b, r) {
  const Y = '#c98f22', Y2 = '#a87418';
  b.box(0.98, 0.5, 1.25, 0, 0.26, -0.18, { c: Y, bevel: 0.07 }); b.box(1.02, 0.78, 0.42, 0, 0.24, -0.86, { c: Y2, bevel: 0.13, tx: 0.92 }); b.box(0.7, 0.24, 0.5, 0, 0.74, -0.52, { c: C.black, bevel: 0.05 }); b.box(0.52, 0.42, 0.12, 0, 0.92, -0.72, { c: C.black, bevel: 0.05, rx: -0.15 });
  for (let i = 0; i < 4; i++) b.box(0.12, 0.16, 0.02, -0.33 + i * 0.22, 0.36, -1.075, { c: C.black, rz: 0.5 });
  for (const s of [-1, 1]) { b.cyl(0.28, 0.28, 0.2, s * 0.5, 0.28, 0.32, { axis: 'x', c: '#201d22', n: 14, foot: true }); b.cyl(0.13, 0.13, 0.22, s * 0.51, 0.28, 0.32, { axis: 'x', c: C.steelLight, n: 8, foot: true }); b.cyl(0.21, 0.21, 0.17, s * 0.48, 0.21, -0.72, { axis: 'x', c: '#201d22', n: 12, foot: true }); b.cyl(0.09, 0.09, 0.19, s * 0.49, 0.21, -0.72, { axis: 'x', c: C.steel, n: 8, foot: true });
    b.bar([s * 0.42, 0.74, 0.34], [s * 0.4, 1.98, 0.12], 0.06, { c: C.steelDark }); b.bar([s * 0.42, 0.8, -0.86], [s * 0.4, 1.98, -0.62], 0.06, { c: C.steelDark }); b.box(0.09, 1.9, 0.12, s * 0.31, 0.1, 0.6, { c: C.steel }); b.box(0.05, 1.5, 0.08, s * 0.2, 0.16, 0.62, { c: C.steelLight }); b.box(0.12, 0.05, 0.95, s * 0.24, 0.1, 1.15, { c: C.steelLight, tx: 0.9, e: 0.18 }); b.box(0.12, 0.5, 0.06, s * 0.24, 0.1, 0.7, { c: C.steelLight }); }
  b.box(0.88, 0.05, 0.86, 0, 1.96, -0.25, { c: C.steelDark }); for (let i = 0; i < 5; i++) b.box(0.84, 0.05, 0.05, 0, 2.0, -0.6 + i * 0.18, { c: Y2 }); b.box(0.74, 0.1, 0.1, 0, 1.94, 0.6, { c: C.steel }); b.box(0.66, 0.4, 0.05, 0, 0.28, 0.68, { c: C.steelDark });
  b.cyl(0.02, 0.02, 0.4, 0, 0.95, 0.12, { c: C.black, n: 6, rx: 0.5 }); b.ring(0.13, 0.03, 0.03, 0, 1.3, 0.0, { c: C.black, n: 10, rx: 0.5 }); b.cyl(0.07, 0.055, 0.12, 0.28, 2.05, -0.45, { c: '#ff9a20', e: 0.85, n: 8 }); b.cyl(0.13, 0.13, 0.62, 0, 1.12, -0.98, { axis: 'x', c: '#8a9aa8', n: 10, foot: true });       // beacon, gas bottle
  for (const s of [-1, 1]) b.cyl(0.075, 0.075, 0.04, s * 0.3, 1.86, 0.38, { axis: 'z', c: '#ffe6b0', e: s > 0 ? 0.95 : 0, n: 8 });
}
export function rackIsland(b, w, r) {              // half a bay of rack standing alone, low enough to see over
  const X = 0.86; for (const s of [-1, 1]) { for (const z of [-0.42, 0.42]) { b.box(0.09, 2.3, 0.08, s * X, 0, z, { c: C.steel, nb: 1 }); b.box(0.18, 0.03, 0.18, s * X, 0, z, { c: C.steelDark }); b.box(0.12, 0.42, 0.11, s * X, 0, z, { c: C.yellow }); } b.bar([s * X, 0.2, -0.42], [s * X, 1.1, 0.42], 0.04, { c: C.steelDark }); b.bar([s * X, 1.1, 0.42], [s * X, 2.1, -0.42], 0.04, { c: C.steelDark }); }
  for (const y of [0.98, 2.02]) for (const z of [-0.42, 0.42]) b.box(X * 2, 0.12, 0.05, 0, y, z, { c: C.beam });
  for (const [y, k] of [[0.02, 1], [1.1, 1]]) for (const s of [-1, 1]) { const h = y + pallet(w, s * 0.42, y, 0, 0, 0.78, 0.8); if (r() < 0.55) crate(w, s * 0.42, h, 0, 0.7, (r() - 0.5) * 0.2, { h: 0.62 * k }); else for (let q = 0; q < 3; q++) carton(w, s * 0.42 + (q - 1) * 0.24 * (q < 2 ? 1 : 0.4), h + (q > 1 ? 0.32 : 0), (r() - 0.5) * 0.1, 0.3, 0.31, 0.6, (r() - 0.5) * 0.2); }
  crate(w, -0.35, 2.14, 0, 0.5, 0.4, { h: 0.4 });
}
export function crates(w, r) { pallet(w, 0, 0, 0, 0.05, 1.25, 1.15); crate(w, -0.26, 0.12, 0.06, 0.72, 0.08); crate(w, 0.42, 0.12, -0.16, 0.5, -0.2, { h: 0.55 }); crate(w, -0.16, 0.84, -0.02, 0.5, 0.5, { h: 0.45 }); carton(w, 0.36, 0.67, -0.14, 0.4, 0.3, 0.36, 0.5); w.box(1.1, 0.05, 0.12, 0.1, 0.02, 0.68, { c: C.wood, ry: 0.35 }); w.box(0.7, 0.05, 0.12, 0.5, 0.0, 0.62, { c: C.wood2, ry: -0.6 }); }
export function crucible(b) {                       // a ladle of molten metal on its stand
  b.cyl(0.5, 0.68, 0.95, 0, 0.42, 0, { c: '#4a4a55', n: 16, cap: false }); b.cyl(0.6, 0.44, 0.9, 0, 0.44, 0, { c: '#2c2226', n: 16, top: '#ffb040', te: 0.92, cap: true }); b.ring(0.66, 0.14, 0.12, 0, 1.3, 0, { c: '#5f6673', n: 16, e: 0.3 }); b.ring(0.6, 0.08, 0.08, 0, 0.82, 0, { c: C.steel, n: 16 }); b.box(0.26, 0.12, 0.34, 0, 1.29, 0.7, { c: '#5f6673', e: 0.55, tx: 0.7 });
  for (const s of [-1, 1]) { b.cyl(0.1, 0.1, 0.3, s * 0.72, 0.98, 0, { axis: 'x', c: C.steelLight, n: 8, foot: true }); b.box(0.12, 1.16, 0.16, s * 0.84, 0, 0, { c: C.yellow }); b.bar([s * 0.84, 0.9, 0], [s * 0.84, 0.05, 0.5], 0.09, { c: C.steelDark }); b.bar([s * 0.84, 0.9, 0], [s * 0.84, 0.05, -0.5], 0.09, { c: C.steelDark }); b.box(0.14, 0.08, 1.2, s * 0.84, 0, 0, { c: C.steelDark }); } b.box(1.7, 0.08, 0.14, 0, 0, 0.5, { c: C.steelDark }); b.box(1.7, 0.08, 0.14, 0, 0, -0.5, { c: C.steelDark });
}
export function ingots(b, r) { b.box(1.15, 0.1, 0.95, 0, 0, 0, { c: C.steelDark }); let h = 0.1; for (const [n, turn] of [[4, 0], [3, 1], [3, 0], [2, 1]]) { for (let i = 0; i < n; i++) { const k = (i - (n - 1) / 2) * 0.255; b.box(turn ? 0.9 : 0.23, 0.16, turn ? 0.23 : 0.82, turn ? 0 : k * 1.05, h, turn ? k : 0, { c: '#6a6470', bevel: 0.035, tx: 0.86, tz: 0.9, e: 0.08 + r() * r() * 0.66, ry: (r() - 0.5) * 0.08 }); } h += 0.165; } }
export function slag(b, r) { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + r(), d = i ? 0.2 + r() * 0.35 : 0, s = i ? 0.24 + r() * 0.2 : 0.46; b.cyl(s, s * 0.45, s * (i ? 1.1 : 1.7), Math.cos(a) * d, -0.05, Math.sin(a) * d, { c: r.pick(['#4a434b', '#3a353e', '#554a4c']), n: 6, a0: r() * 3, flat: true, rx: (r() - 0.5) * 0.7, rz: (r() - 0.5) * 0.7 }); } }
export function rubble(b, r) { for (let i = 0; i < 6; i++) { const s = 0.1 + r() * 0.2; b.box(s * (1 + r()), s * (0.6 + r() * 0.5), s * (1 + r() * 0.6), (r() - 0.5) * 0.9, -0.02, (r() - 0.5) * 0.5, { c: r.pick(['#5e6068', '#4b4d57', '#6b665f']), bevel: s * 0.25, ry: r() * 3, rx: (r() - 0.5) * 0.8, rz: (r() - 0.5) * 0.6 }); } b.bar([-0.3, 0.03, 0.1], [0.42, 0.24, -0.12], 0.025, { c: '#7a4a34' }); }
export function debris(w, r) { for (let i = 0; i < 6; i++) w.box(0.5 + r() * 0.6, 0.03, 0.1, (r() - 0.5) * 0.9, 0.005 + i * 0.012, (r() - 0.5) * 0.9, { c: i % 2 ? C.wood : C.wood2, ry: r() * 3 }); w.box(0.3, 0.03, 0.34, 0.1, 0.05, -0.2, { c: C.card, ry: 0.7, rz: 0.1 }); }
export function girder(b) {                         // a roof column that lost its roof
  b.box(0.7, 0.34, 0.7, 0, 0, 0, { c: '#62646c', bevel: 0.06 }); b.box(0.34, 0.05, 0.34, 0, 0.34, 0, { c: C.steelDark }); b.heat = (x, y) => Math.max(0, Math.min(0.6, (y - 2.45) * 0.62)); for (const [y, h] of [[0.36, 1.8], [2.16, 0.7]]) { b.box(0.06, h, 0.26, 0, y, 0, { c: C.steel, nb: 1 }); for (const s of [-1, 1]) b.box(0.28, h, 0.05, 0, y, s * 0.14, { c: C.steel, nb: 1 }); } b.at(0, 2.8, 0, 0.3, () => { b.box(0.05, 0.6, 0.22, 0, 0, 0, { c: C.steel }); for (const s of [-1, 1]) b.box(0.24, 0.55, 0.05, 0, 0, s * 0.12, { c: C.steel }); }, 0.5, 0.5); b.heat = null;
  for (let i = 0; i < 3; i++) b.box(0.3, 0.13, 0.31, 0, 0.5 + i * 0.27, 0, { c: C.yellow }); for (const [x, z] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) b.cyl(0.035, 0.035, 0.06, x, 0.34, z, { n: 6, c: C.steelLight });
}
export function bollard(b) { b.cyl(0.18, 0.17, 0.05, 0, 0, 0, { c: C.steelDark, n: 10 }); b.cyl(0.105, 0.1, 0.92, 0, 0.03, 0, { c: C.yellow, n: 10 }); b.cyl(0.1, 0.05, 0.05, 0, 0.95, 0, { c: C.yellow, n: 10 }); for (const y of [0.25, 0.6]) b.cyl(0.109, 0.106, 0.15, 0, y, 0, { c: C.black, n: 10, cap: false }); }
export function cone(b) { b.box(0.42, 0.045, 0.42, 0, 0, 0, { c: '#2a2426', bevel: 0.02 }); b.cyl(0.15, 0.1, 0.24, 0, 0.04, 0, { c: '#e0561c', n: 12, cap: false }); b.cyl(0.101, 0.07, 0.14, 0, 0.28, 0, { c: '#e6ddd0', n: 12, cap: false }); b.at(0.0, 0.42, 0, 0.8, () => b.cyl(0.07, 0.035, 0.2, 0.03, 0, 0, { c: '#e0561c', n: 10 }), 0.45); b.cyl(0.24, 0.2, 0.03, 0.1, 0.03, 0.1, { c: '#c8481a', n: 9 }); }          // half melted
export function wetfloor(b) { for (const s of [-1, 1]) b.at(0, 0, 0, 0, () => { b.box(0.34, 0.68, 0.03, 0, 0.02, s * 0.15, { c: '#e2b420', bevel: 0.012, tx: 0.7 }); b.box(0.16, 0.2, 0.034, 0, 0.3, s * 0.15 + s * 0.002, { c: C.black }); b.box(0.2, 0.05, 0.034, 0, 0.16, s * 0.15 + s * 0.002, { c: C.black }); }, s * -0.17); }
export function worklight(b) {                      // stands against the wall; the bulb is a part of its own
  b.box(0.34, 0.05, 0.26, 0, 0, 0, { c: C.steelDark, bevel: 0.015 }); b.box(0.07, 2.3, 0.07, 0, 0.04, -0.02, { c: C.steel }); for (let i = 0; i < 3; i++) b.box(0.085, 0.16, 0.085, 0, 0.35 + i * 0.32, -0.02, { c: C.yellow }); b.bar([0, 2.25, -0.02], [0, 2.62, 0.18], 0.05, { c: C.steel });
  b.box(0.5, 0.24, 0.12, 0, 2.42, 0.13, { c: C.steelDark, bevel: 0.03, rx: 0.35 }); for (const s of [-1, 0, 1]) b.box(0.015, 0.2, 0.02, s * 0.12, 2.42, 0.25, { c: C.steelLight, rx: 0.35 }); b.box(0.44, 0.015, 0.02, 0, 2.52, 0.25, { c: C.steelLight, rx: 0.35 });
}

// a casting bed: an iron tray of sand with moulds in it. The metal itself is a mesh of its own (it heats and cools)
export function mould(b, r) {
  b.box(2.3, 0.1, 1.72, 0, 0, 0, { c: C.steelDark }); for (const s of [-1, 1]) { b.box(2.3, 0.5, 0.14, 0, 0.02, s * 0.8, { c: '#4d5866', bevel: 0.035, e: 0.06 }); b.box(0.14, 0.5, 1.5, s * 1.08, 0.02, 0, { c: '#4d5866', bevel: 0.035, e: 0.06 }); for (const x of [-1, 0, 1]) { b.box(0.12, 0.44, 0.1, x * 0.85, 0.02, s * 0.9, { c: C.steelDark }); b.box(0.2, 0.505, 0.146, x * 0.7 + 0.12, 0.02, s * 0.8, { c: C.yellow, nb: 1 }); } }
  b.box(2.04, 0.26, 1.48, 0, 0.08, 0, { c: '#5b4a40', nb: 1 }); for (let i = 0; i < 9; i++) b.box(0.14 + r() * 0.2, 0.06, 0.1 + r() * 0.12, (r() - 0.5) * 1.7, 0.33, (r() - 0.5) * 1.2, { c: '#6b584a', bevel: 0.02, ry: r() * 3 });
  for (const s of [-1, 1]) { b.cyl(0.07, 0.07, 0.62, s * 1.08, 0.02, 0.8, { c: C.yellow, n: 8 }); b.cyl(0.07, 0.07, 0.62, s * 1.08, 0.02, -0.8, { c: C.yellow, n: 8 }); }
}
// racks that went into the moat: two half-melted bays leaning on each other, up to their knees in it (y 0 is the floor)
export function sunkRacks(b, w, r, i = 0, cool = false) {
  b.at(-0.35, -1.55, 0.35, 0.3 * (i - 1), () => rackBay(b, w, r, { melt: 0.62, deep: 0.8, top: 4.1 + i * 0.5, cool }), -0.13, 0.13 + i * 0.05); if (i === 2) b.at(1.35, -2.1, 0.55, -0.5, () => rackBay(b, w, r, { melt: 0.62, deep: 0.75, top: 3.8, cool }), -0.1, -0.3);
  b.heat = (x, y) => Math.max(0, (cool ? 0.12 : 0.6) - (y + 0.9) * 0.6); for (let k = 0; k < 6; k++) b.cyl(0.24 + r() * 0.24, 0.1, 0.3 + r() * 0.5, -1.2 + k * 0.52, -1.3, (r() - 0.5) * 1.2, { c: '#2c2830', n: 7, flat: true }); b.heat = null;
}
// the one that went over: a tower of rack, two bays wide and twice as tall as the wall, on its way down along it. Its foot is white-hot
export function fallenTower(b, w, r) {
  b.at(-2.6, -2.0, 0.1, 0.1, () => {
    b.heat = (x, y) => Math.max(0, 0.74 - (y + 0.4) * 0.42); for (const x of [0, 2.5, 5.0]) { for (const z of [0, -0.95]) b.box(0.15, 8.6, 0.13, x, 0, z, { c: C.steel, nb: 1 }); for (let i = 0; i < 6; i++) b.bar([x, 0.4 + i * 1.35, i % 2 ? 0 : -0.95], [x, 1.7 + i * 1.35, i % 2 ? -0.95 : 0], 0.05, { c: C.steelDark }); }
    for (let k = 1; k < 6; k++) for (const x of [1.25, 3.75]) { if (k === 4 && x > 2) continue; const y = k * 1.55, dip = (r() - 0.5) * 0.3; for (const z of [0.02, -0.97]) b.bar([x - 1.25, y + dip, z], [x + 1.25, y - dip, z], 0.06, { c: C.beam, h: 0.16 });
      for (const s of [-0.6, 0.55]) { if (r() < 0.36) continue; w.at(x + s, y + 0.1, -0.48, 0, () => { pallet(w, 0, 0, 0, 0, 1.0, 0.86); if (r() < 0.6) crate(w, 0, 0.12, 0, 0.8, 0, { h: 0.72, c: r.pick([C.wood, C.wood2, '#6c5a4c']) }); else for (let q = 0; q < 3; q++) carton(w, (q - 1) * 0.32, 0.12, 0, 0.3, 0.36, 0.7); }); } }
    b.box(0.5, 1.0, 0.03, 2.5, 6.4, 0.08, { c: C.yellow }); b.box(0.34, 0.12, 0.035, 2.5, 6.8, 0.08, { c: C.black }); b.heat = null;
  }, -0.03, -0.46);
}
// what the roof left on top of the walls: bent sheets, a truss, a fan, a pallet that was never missed
export function roofBits(b, r, i = 0) {
  const sheet = (x, y, z, ry, rx, rz, L = 2.2) => b.at(x, y, z, ry, () => { const c = r.pick(['#39465a', '#2f3a4b', '#4a3a38', '#41506a']); for (let k = 0; k < 7; k++) b.box(0.13, 0.035, L, (k - 3) * 0.2, k % 2 * 0.05, 0, { c, nb: 1 }); b.box(1.4, 0.02, L * 0.98, 0, 0.0, 0, { c, nb: 1 }); }, rx, rz);
  if (i === 0) { sheet(-0.4, 0.12, 0, 0.3, 0.05, 0.12); sheet(0.8, 0.3, 0.3, -0.4, -0.12, -0.2, 1.9); sheet(0.2, 0.5, -0.8, 1.3, 0.1, 0.16, 1.7); }
  if (i === 1) { b.at(0, 0.1, 0, 0.25, () => { for (const k of [-1, 0, 1]) b.at(k * 1.3, 0, 0, 0, () => truss(b, 1.3)); }, 0.5, 0.06); b.box(2.6, 0.06, 0.34, 0.2, 0.05, 0.9, { c: C.steel, ry: -0.2 }); for (let k = 0; k < 3; k++) b.bar([-1.1, 0.13, 0.75 + k * 0.1], [1.5, 0.13, 1.1 + k * 0.1], 0.05, { c: r.pick([C.black, C.red]) }); }
  if (i === 2) { b.box(1.3, 0.75, 1.1, 0, 0, 0, { c: '#46566a', bevel: 0.05 }); b.cyl(0.46, 0.46, 0.16, 0, 0.74, 0, { c: C.steelDark, n: 14 }); for (let k = 0; k < 4; k++) b.box(0.8, 0.03, 0.12, 0, 0.9, 0, { c: C.steelLight, ry: k * 0.785 }); b.cyl(0.2, 0.2, 1.5, 1.2, 0.35, 0.1, { axis: 'x', c: '#6c3e2a', n: 9, foot: true }); b.box(0.5, 0.3, 0.02, 0, 0.2, 0.56, { c: C.yellow }); }
  if (i === 3) { b.at(0, 0, 0, 0.4, () => { for (const k of [-1, 0, 1]) b.box(0.09, 0.09, 1.0, k * 0.5, 0, 0, { c: C.wood2, nb: 1 }); for (let k = 0; k < 5; k++) b.box(1.15, 0.03, 0.15, 0, 0.09, (k - 2) * 0.21, { c: k % 2 ? '#5e4a36' : '#4e3c2c', nb: 1 }); b.box(0.62, 0.5, 0.6, -0.2, 0.12, 0, { c: '#5a4836', ry: 0.2 }); b.box(0.4, 0.3, 0.4, 0.35, 0.12, 0.1, { c: '#6a553c', ry: -0.3 }); }); sheet(1.2, 0.2, -0.4, 0.9, 0.1, 0.2, 1.6); }
  if (i === 4) { for (const [z, R, c] of [[-0.25, 0.16, '#6c3e2a'], [0.16, 0.1, C.steelLight]]) { b.cyl(R, R, 3.4, 0, 0.36, z, { axis: 'x', c, n: 9, foot: true }); for (const x of [-1.2, 0.1, 1.3]) b.cyl(R * 1.4, R * 1.4, 0.1, x, 0.36, z, { axis: 'x', c: C.steelDark, n: 9, foot: true }); } for (const x of [-1.0, 0.9]) { b.box(0.08, 0.3, 0.8, x, -0.05, 0, { c: C.yellow }); } b.cyl(0.16, 0.16, 0.6, 1.62, 0.1, -0.25, { c: '#6c3e2a', n: 9 }); b.ring(0.2, 0.05, 0.05, -0.4, 0.62, -0.25, { c: C.red, n: 11 }); }
  if (i === 5) { b.at(0, 0.08, 0, 0.35, () => { b.box(2.5, 0.9, 0.14, 0, 0, 0, { c: '#7c2a1e', bevel: 0.04 }); b.box(2.3, 0.7, 0.02, 0, 0.1, 0.08, { c: '#8f7a52' }); const T1 = 0.075, L = { O: [[0, 0, T1, 0.46], [0.27, 0, T1, 0.46], [0.135, 0, 0.34, T1], [0.135, 0.385, 0.34, T1]], P: [[0, 0, T1, 0.46], [0.135, 0.385, 0.3, T1], [0.135, 0.19, 0.3, T1], [0.25, 0.19, T1, 0.27]], E: [[0, 0, T1, 0.46], [0.135, 0, 0.32, T1], [0.11, 0.19, 0.26, T1], [0.135, 0.385, 0.32, T1]], N: [[0, 0, T1, 0.46], [0.27, 0, T1, 0.46], [0.135, 0, T1, 0.46, 0.52]] }; [...'OPEN'].forEach((k, i) => { for (const [u, v, W, H, rz = 0] of L[k]) b.box(W, H, 0.02, -0.92 + i * 0.52 + u, 0.22 + v, 0.095, { c: '#241612', rz, nb: 1 }); }); }, -1.15, 0.06); b.bar([-0.9, 0, -0.5], [-0.8, 0.55, 0.3], 0.07, { c: C.steelDark }); b.bar([0.9, 0, -0.5], [1.05, 0.4, 0.4], 0.07, { c: C.steelDark }); }
  if (i === 6) { b.box(1.2, 0.34, 1.0, 0, 0, 0, { c: '#4a5668', bevel: 0.05 }); b.cyl(0.4, 0.4, 0.62, 0, 0.3, 0, { c: '#56657a', n: 14, cap: false }); b.cyl(0.36, 0.36, 0.04, 0, 0.72, 0, { c: '#5a1a08', n: 14, e: 0.5 }); b.ring(0.4, 0.07, 0.07, 0, 0.88, 0, { c: C.steelLight, n: 14 }); b.at(0.95, 0.1, 0.5, 0.5, () => b.cyl(0.55, 0.06, 0.24, 0, 0, 0, { c: '#3f4b5c', n: 12 }), 0.5, 0.2); }
}
// (roofBits, on:) 4 a run of pipe on its trestles, 5 the sign that used to say OPEN, 6 a vent with its cowl off, still hot
// ways through: uprights of rack bent toward each other under a beam (a lair), a blast door with forks for teeth (the boss). w: from wall to wall
export function gate(b, r, w, boss) {
  const H = boss ? 3.7 : 3.1, X = w / 2 + 0.02; b.heat = (x, y, z) => boss ? Math.max(0, 0.5 - Math.abs(y - H + 0.35) * 1.3) : Math.max(0, 0.55 - y * 0.35);
  for (const s of [-1, 1]) {
    if (boss) { b.box(0.62, H + 0.3, 1.0, s * X, 0, 0, { c: C.steelDark, bevel: 0.08 }); b.box(0.3, H, 1.14, s * (X - 0.3), 0, 0, { c: C.yellow, bevel: 0.03 }); for (let i = 0; i < 5; i++) b.box(0.31, 0.32, 1.15, s * (X - 0.3), 0.15 + i * 0.68, 0, { c: C.black }); for (const z of [-0.6, 0.6]) b.cyl(0.09, 0.09, H, s * (X + 0.12), 0, z, { c: '#8a9aa8', n: 8 }); }
    else { for (const z of [-0.36, 0.36]) { b.box(0.11, 1.9, 0.1, s * X, 0, z, { c: C.steel, rz: s * 0.03 }); b.box(0.11, H - 1.7, 0.1, s * (X - 0.13), 1.82, z, { c: C.steel, rz: s * 0.16 }); b.box(0.16, 0.6, 0.15, s * X, 0, z, { c: C.yellow }); } for (let i = 0; i < 3; i++) b.bar([s * X, 0.3 + i * 0.9, i % 2 ? -0.36 : 0.36], [s * (X - i * 0.08), 1.1 + i * 0.9, i % 2 ? 0.36 : -0.36], 0.045, { c: C.steelDark }); b.box(0.5, 0.12, 0.9, s * (X + 0.04), 1.36, 0, { c: C.beam }); }
  }
  b.heat = null; b.box(w + 0.5, boss ? 0.62 : 0.3, boss ? 0.9 : 0.62, 0, H - 0.08, 0, { c: boss ? C.steelDark : C.beam, bevel: 0.05 }); const n = Math.round(w / 0.5); for (let i = 0; i < n; i++) b.box(0.22, boss ? 0.34 : 0.2, boss ? 0.94 : 0.65, (i - (n - 1) / 2) * 0.5, H + (boss ? 0.06 : -0.03), 0, { c: C.yellow, rz: 0.0 });
  if (boss) { for (let i = 0; i < 4; i++) b.box(w - 0.5, 0.2, 0.08, 0, H - 0.32 - i * 0.05, 0.1 - i * 0.05, { c: i ? C.steelLight : C.red }); const k = Math.max(4, Math.round(w / 0.6)); for (let i = 0; i < k; i++) { const x = (i - (k - 1) / 2) * (w - 0.7) / (k - 1), L = 0.6 + (i % 2) * 0.28; b.box(0.15, 0.06, L, x, H - 0.5, 0, { c: C.steelLight, tx: 0.9, rx: Math.PI / 2, e: 0.22 }); } for (const s of [-1, 1]) { b.box(0.5, 0.5, 0.3, s * (X - 0.05), H + 0.32, 0.36, { c: C.steelDark, bevel: 0.05 }); b.cyl(0.15, 0.12, 0.2, s * (X - 0.05), H + 0.82, 0.36, { c: '#ff5a20', e: 0.9, n: 10 }); } }
  else for (const s of [-1, 1]) b.cyl(0.09, 0.07, 0.15, s * (X - 0.35), H + 0.22, 0, { c: '#ff9a20', e: 0.88, n: 8 });
}
// the fire exit: a steel frame, the stairs behind it, a green lamp nobody believed
export function exitFrame(b) {
  const Z = -0.35; for (const s of [-1, 1]) { b.box(0.5, 3.1, 0.7, s * 1.5, 0, Z, { c: C.steelDark, bevel: 0.05 }); b.box(0.16, 3.0, 0.76, s * 1.26, 0, Z, { c: '#2f7a4e' }); b.box(0.56, 0.16, 0.86, s * 1.5, 0, Z, { c: '#62646c', bevel: 0.04 }); b.cyl(0.05, 0.05, 1.1, s * 2.0, 0, 0.35, { c: C.yellow, n: 8 }); b.bar([s * 2.0, 1.05, 0.35], [s * 1.55, 1.05, Z + 0.3], 0.05, { c: C.yellow }); }
  b.box(3.6, 0.62, 0.8, 0, 3.0, Z, { c: C.steelDark, bevel: 0.06 }); b.cyl(0.2, 0.2, 2.5, 0, 3.0, Z + 0.3, { axis: 'x', c: C.steel, n: 10, foot: true }); for (let i = 0; i < 6; i++) b.box(2.3, 0.1, 0.42, 0, 0.12 + i * 0.36, -0.75 - i * 0.36, { c: C.steel }); for (const s of [-1, 1]) b.bar([s * 1.15, 0.1, -0.7], [s * 1.15, 2.2, -2.8], 0.09, { c: C.steelDark, h: 0.2 }); b.box(2.7, 0.06, 0.9, 0, 0, 0.2, { c: C.steelDark }); for (let i = 0; i < 7; i++) b.box(0.18, 0.064, 0.9, -1.2 + i * 0.4, 0, 0.2, { c: C.yellow });
}

// ------------------------------------------------------------------ overhead
// what hangs or gapes on the iron above the walls, seen from behind the hero and through his eyes. The wall is at z = 0, y = 0 its top, h what there is up to the eaves
export const HIGH = {
  // sheets torn off: the studs, the fire of the cave behind them, what is left curling out into the room
  tear(b, r, h) {
    const H = Math.min(3.1, h - 0.15), n = 7, W = 2.8; b.heat = (x, y) => Math.max(0.12, 0.60 - y / H * 0.42 - Math.abs(x) * 0.12); for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) b.box(W / 6, H / 4, 0.03, (i - 2.5) * W / 6, k * H / 4, 0.03, { c: '#140b0c', nb: 1 });
    b.heat = (x, y) => Math.max(0, 0.30 - y / H * 0.3); for (const x of [-1.38, -0.5, 0.45, 1.38]) b.box(0.09, H, 0.10, x, 0, 0.05, { c: C.steelDark, nb: 1 }); for (const y of [0, H * 0.52, H - 0.08]) b.box(W, 0.09, 0.08, 0, y, 0.06, { c: C.steelDark, nb: 1 }); b.heat = null;
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * W / n, top = (0.12 + 0.42 * Math.abs(i - 3) / 3 + r() * 0.16) * H, low = (0.08 + 0.30 * Math.abs(i - 3.4) / 3.4 + r() * 0.14) * H, c = r() < 0.4 ? '#5a4640' : '#4a5a6c'; for (const k of [0, 1, 2]) { b.at(x + (k - 1) * W / n / 3, H, 0.14, 0, () => b.box(W / n / 3 * 0.72, top, 0.04, 0, -top, 0, { c, nb: 1 }), -(0.1 + 0.5 * (1 - Math.abs(i - 3) / 3) * r())); b.at(x + (k - 1) * W / n / 3, 0, 0.14, 0, () => b.box(W / n / 3 * 0.72, low, 0.04, 0, 0, 0, { c, nb: 1 }), 0.15 + 0.7 * (1 - Math.abs(i - 3) / 3) * r()); } }
    b.at(1.0, H * 0.96, 0.2, -0.3, () => { for (let k = 0; k < 6; k++) b.box(0.1, H * 0.7, 0.04, (k - 2.5) * 0.14, -H * 0.7, 0, { c: '#4a5a6c', nb: 1 }); b.box(0.86, 0.06, 0.06, 0, -H * 0.36, 0.03, { c: C.steelDark }); }, -0.42, 0.24);
  },
  // the night outside: a long factory window, half its panes gone (they and their light: highWalls, ember_warehouse-set.js)
  pane(b, r, h) {
    const H = Math.min(2.1, h - 0.4); b.box(2.9, 0.14, 0.24, 0, 0.12, 0.1, { c: C.steelLight }); b.box(2.9, 0.14, 0.2, 0, 0.18 + H, 0.08, { c: C.steelDark }); for (const x of [-1.38, 1.38]) b.box(0.14, H, 0.2, x, 0.2, 0.08, { c: C.steelDark }); for (let i = 1; i < 4; i++) b.box(0.05, H, 0.09, -1.38 + i * 0.69, 0.2, 0.09, { c: C.steelDark, nb: 1 }); for (const k of [1, 2]) b.box(2.7, 0.05, 0.09, 0, 0.2 + H * k / 3, 0.09, { c: C.steelDark, nb: 1 });
    b.at(-0.72, 0.2 + H * 0.36, 0.2, 0, () => { b.box(1.3, 0.05, 0.05, 0, 0, 0, { c: C.steelDark }); b.box(1.3, 0.05, 0.05, 0, 0.62, 0, { c: C.steelDark }); for (const x of [-0.63, 0, 0.63]) b.box(0.05, 0.66, 0.05, x, 0, 0, { c: C.steelDark }); }, 0.42);
  },
  // the cable tray, one of its hangers gone, and all that ran in it hanging out
  tray(b, r, h) {
    const y0 = Math.min(1.5, h - 0.7), slope = -0.16; b.at(0, y0, 0.55, 0, () => { for (const z of [-0.22, 0.22]) b.box(5.2, 0.14, 0.04, 0, 0, z, { c: C.steelLight }); for (let i = 0; i < 13; i++) b.box(0.06, 0.03, 0.44, (i - 6) * 0.42, 0, 0, { c: C.steel, nb: 1 }); for (const [z, c] of [[-0.12, '#23262e'], [-0.02, '#7c2a1e'], [0.1, '#23262e']]) b.cyl(0.05, 0.05, 5.2, 0, 0.07, z, { axis: 'x', c, n: 6, foot: true }); }, 0, slope);
    for (const x of [-2.2, -0.4]) for (const z of [0.33, 0.77]) b.box(0.035, h - y0 + x * slope * -1 + 0.4, 0.035, x, y0 + x * slope, z, { c: C.steelDark, nb: 1 });
    for (let k = 0; k < 6; k++) { const x0 = -1.6 + k * 0.72 + r() * 0.2, x1 = x0 + 0.7 + r() * 0.9, sag = 0.55 + r() * 0.75, z = 0.45 + r() * 0.3, c = k % 3 === 1 ? '#7c2a1e' : k % 3 ? '#2f4d74' : '#20232b', q = t => [x0 + (x1 - x0) * t, y0 + (x0 + (x1 - x0) * t) * slope - sag * 4 * t * (1 - t), z]; for (let i = 0; i < 7; i++) b.bar(q(i / 7), q((i + 1) / 7), 0.055, { c, nb: 1 }); }
    b.bar([2.5, y0 - 0.4, 0.55], [2.62, y0 - 1.75, 0.62], 0.055, { c: '#20232b', nb: 1 }); b.bar([2.35, y0 - 0.38, 0.5], [2.22, y0 - 1.35, 0.42], 0.055, { c: '#7c2a1e', nb: 1 });
  },
  // a duct as thick as a man, its elbow fallen open, soot round the mouth
  duct(b, r, h) {
    const y = Math.min(1.5, h * 0.5), c = '#66748a'; b.cyl(0.52, 0.52, 3.6, -0.5, y, 0.62, { axis: 'x', c, n: 14, foot: true }); for (let i = 0; i < 4; i++) b.cyl(0.57, 0.57, 0.09, -2.1 + i * 1.05, y, 0.62, { axis: 'x', c: C.steelDark, n: 14, foot: true }); b.at(1.35, y - 0.06, 0.62, 0, () => { b.cyl(0.54, 0.54, 0.7, 0.3, 0, 0, { axis: 'x', c, n: 14, foot: true }); b.cyl(0.46, 0.46, 0.04, 0.66, 0, 0, { axis: 'x', c: '#0c0a0e', n: 14, foot: true }); }, 0, -0.42);
    for (const x of [-1.6, 0.5]) { b.box(0.1, 0.1, 0.8, x, y - 0.64, 0.4, { c: C.yellow }); b.bar([x, y - 1.25, 0.04], [x, y - 0.6, 0.72], 0.06, { c: C.yellow }); } b.box(0.9, 0.5, 0.06, -1.1, y - 0.26, 1.13, { c: '#1a1c22' }); for (let i = 0; i < 5; i++) b.box(0.86, 0.05, 0.05, -1.1, y - 0.22 + i * 0.1, 1.17, { c: C.steelLight, rx: 0.5, nb: 1 });
  },
  // the cab of the crane, on its rail, its door open: nobody in
  cab(b, r, h) {
    const y = Math.min(0.5, h - 2.0); b.box(3.6, 0.22, 0.3, 0, y + 1.75, 0.6, { c: C.yellow }); for (const x of [-1.4, 1.4]) b.bar([x, y + 1.9, 0.02], [x, y + 1.85, 0.7], 0.14, { c: C.steelDark }); b.box(1.7, 0.14, 1.3, 0, y, 0.8, { c: C.steelDark }); b.box(1.7, 0.62, 1.24, 0, y + 0.12, 0.8, { c: '#b9862a', bevel: 0.05 }); b.box(1.8, 0.16, 1.4, 0, y + 1.6, 0.8, { c: '#b9862a', bevel: 0.05 }); for (const x of [-0.8, 0, 0.8]) b.box(0.08, 0.95, 0.08, x, y + 0.7, 1.38, { c: '#b9862a', nb: 1 }); for (const x of [-0.8, 0.8]) b.box(0.08, 0.95, 0.08, x, y + 0.7, 0.24, { c: '#b9862a', nb: 1 });
    b.box(1.5, 0.86, 0.04, 0, y + 0.74, 0.3, { c: '#ffb060', e: 0.34 }); b.box(0.5, 0.7, 0.4, 0.1, y + 0.7, 0.6, { c: '#1c1f26', bevel: 0.06 }); for (let i = 0; i < 5; i++) b.box(0.17, 0.3, 0.02, -0.66 + i * 0.33, y + 0.22, 1.425, { c: '#17181d', rz: 0.4, nb: 1 }); b.at(0.86, y + 0.12, 1.36, -0.9, () => b.box(0.06, 1.4, 0.6, 0, 0, -0.3, { c: '#8f6720' })); b.cyl(0.13, 0.1, 0.16, -0.62, y - 0.16, 1.2, { c: '#ffd9a0', n: 9, e: 0.8 }); b.chain(0.55, y, 1.1, 0.9);
  },
};
export function truss(b, L = 1.5) { b.box(L, 0.1, 0.12, 0, 0, 0, { c: C.steelDark }); b.box(L, 0.1, 0.12, 0, 0.72, 0, { c: C.steelDark }); b.bar([-L / 2, 0.08, 0], [0, 0.74, 0], 0.06, { c: C.steel }); b.bar([0, 0.74, 0], [L / 2, 0.08, 0], 0.06, { c: C.steel }); }
export function hook(b) { b.box(0.16, 0.22, 0.12, 0, -0.22, 0, { c: C.yellow, bevel: 0.03 }); for (let i = 0; i < 7; i++) { const a = -0.3 + i * 0.62, a2 = a + 0.62, q = t => [Math.sin(t) * 0.15, -0.42 + Math.cos(t) * 0.15, 0]; b.bar(q(a), q(a2), 0.055 - i * 0.004, { c: C.steelLight }); } }
export function chainHook(b, len) { b.chain(0, 0, 0, len); b.at(0, -len, 0, 0, () => hook(b)); }
const r9 = i => { const q = Math.sin(i * 91.7 + 3) * 4375.5; return q - Math.floor(q); };
export function ladle(b) {                          // the crucible that hangs from the crane, its rim at y = 0
  b.heat = (x, y) => Math.max(0.03, 0.60 - (y + 1.5) * 1.05, 0.50 - Math.abs(y + 0.05) * 1.7); for (let i = 0; i < 5; i++) b.cyl(0.62 + i * 0.066, 0.62 + (i + 1) * 0.066, 0.3, 0, -1.5 + i * 0.3, 0, { c: '#4c4d59', n: 18, cap: false, foot: !i }); b.cyl(0.9, 0.86, 0.1, 0, -0.22, 0, { c: '#ffb040', n: 18, e: 0.95 }); b.ring(0.95, 0.16, 0.16, 0, -0.1, 0, { c: '#666c78', n: 18, e: 0.5 }); b.heat = null; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r9(i), h = 0.25 + r9(i + 4) * 0.7; b.box(0.09 + r9(i) * 0.08, h, 0.05, Math.sin(a) * (0.99 - h * 0.09), -0.12 - h, Math.cos(a) * (0.99 - h * 0.09), { c: '#2a1a18', ry: a, e: 0.62 + r9(i + 2) * 0.22, nb: 1 }); }      // (what ran over the lip and down)
  b.ring(0.84, 0.1, 0.14, 0, -0.85, 0, { c: C.yellow, n: 18 });
  for (const s of [-1, 1]) { b.cyl(0.14, 0.14, 0.32, s * 1.02, -0.5, 0, { axis: 'x', c: C.steelLight, n: 10, foot: true }); b.box(0.12, 1.5, 0.22, s * 1.12, -0.6, 0, { c: C.steelDark }); } b.box(2.4, 0.2, 0.26, 0, 0.85, 0, { c: C.yellow, bevel: 0.05 }); b.box(0.4, 0.3, 0.36, 0, 0.98, 0, { c: C.steelDark, bevel: 0.05 });
}

// ------------------------------------------------------------------ the furnace: 11 m wide, 9 m high, its face at z = 0, a face indeed
export const FURN = { mouthY: 1.0, mouthW: 5.6, mouthH: 3.0, eyeX: 2.3, eyeY: 5.75, eyeR: 0.72 };
export function furnace(b, r) {
  const F = FURN, dark = '#39363f', plate = '#4d5563', hot = (x, y, z) => { const dx = Math.abs(x) / (F.mouthW / 2 + 0.2), dy = (y - F.mouthY - 1.0) / (F.mouthH / 2 + 0.55), d = Math.hypot(dx, dy); return z > -0.7 ? Math.max(0, 0.62 - (d - 1) * 2.1) : 0; };
  // the body, in tiers that lean back; the mouth is a hole in the first
  const side = (F.mouthW / 2 + 5.1) / 2, sw = 5.1 - F.mouthW / 2; b.heat = hot;
  for (const s of [-1, 1]) { b.box(sw, 5.0, 2.6, s * side, -1.3, -1.3, { c: plate, bevel: 0.16 }); for (let i = 0; i < 4; i++) b.box(sw + 0.1, 0.14, 0.12, s * side, -0.4 + i * 1.2, 0.02, { c: dark, bevel: 0.03 }); }
  b.box(F.mouthW + 0.5, 1.95, 2.4, 0, -1.3, -1.25, { c: dark, bevel: 0.12 });
  b.box(10.6, 0.5, 2.9, 0, 3.7, -1.35, { c: dark, bevel: 0.14 }); b.box(9.6, 3.2, 2.5, 0, 4.1, -1.35, { c: plate, bevel: 0.2, tx: 0.82, tz: 0.8 }); b.box(8.2, 0.42, 2.4, 0, 7.2, -1.35, { c: dark, bevel: 0.12 }); b.box(6.4, 1.2, 1.9, 0, 7.55, -1.4, { c: plate, bevel: 0.2, tx: 0.72 });
  // the arch: wedge stones round the mouth, glowing on the inside
  const n = 13; for (let i = 0; i <= n; i++) { const a = -0.12 + i / n * (Math.PI + 0.24), x = -Math.cos(a) * (F.mouthW / 2 + 0.18), y = F.mouthY + 0.55 + Math.sin(a) * (F.mouthH - 0.4); b.at(x, y, 0.06, 0, () => b.box(0.66, 0.78, 0.62, 0, -0.39, 0, { c: i % 2 ? '#5b4a46' : '#4b4148', bevel: 0.09, tx: 0.86 }), 0, Math.atan2(-x, (y - F.mouthY) * 1.3)); }
  // what it is eating: racks, black against the fire at the back of its throat
  b.heat = (x, y) => Math.max(0.16, 0.62 - (y - F.mouthY) * 0.2); for (const [x, z, l] of [[-1.5, -1.7, 0.16], [0.35, -1.9, -0.1], [1.75, -1.55, -0.24]]) b.at(x, F.mouthY - 0.5, z, l * 2, () => { for (const s of [-1, 1]) b.box(0.09, 2.7, 0.09, s * 0.46, 0, 0, { c: '#1a1214' }); for (let k = 0; k < 3; k++) { b.box(1.0, 0.08, 0.3, 0, 0.55 + k * 0.72, 0, { c: '#1a1214' }); b.box(0.36, 0.34, 0.3, (k - 1) * 0.22, 0.63 + k * 0.72, 0, { c: '#1a1214', ry: k }); } }, 0, l); b.heat = hot;
  // corners above the arch, so no hole shows behind it
  for (const s of [-1, 1]) b.box(1.5, 1.35, 1.2, s * 2.45, 2.75, -0.75, { c: dark, bevel: 0.1 }); b.box(F.mouthW, 0.5, 1.2, 0, 3.5, -0.75, { c: dark });
  // teeth: bars of a grate, bent by the heat, black against it
  b.heat = null;
  for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.76, up = Math.sqrt(Math.max(0, 1 - (x / 3.1) ** 2)); b.at(x, F.mouthY + 0.55 + up * (F.mouthH - 0.55), 0.12, 0, () => b.cyl(0.03, 0.25, 0.95 + (i % 2) * 0.3, 0, -0.95 - (i % 2) * 0.3, 0, { c: '#3c3a44', n: 5, flat: true }), (r() - 0.5) * 0.2, (r() - 0.5) * 0.14); if (i % 2 === 0) b.at(x * 0.98, F.mouthY - 0.4, 0.2, 0, () => b.cyl(0.27, 0.04, 0.95 + (i % 4) * 0.12, 0, 0, 0, { c: '#3c3a44', n: 5, flat: true }), (r() - 0.5) * 0.2, (r() - 0.5) * 0.2); }
  b.heat = hot;
  b.box(F.mouthW + 0.9, 0.34, 1.1, 0, F.mouthY - 0.66, 0.3, { c: '#585a66', bevel: 0.08 });                                     // the lip
  b.heat = null;
  // eyes: portholes with a hood drawn down over them
  for (const s of [-1, 1]) { const x = s * F.eyeX, y = F.eyeY; for (const [R, t, z, c] of [[F.eyeR + 0.24, 0.3, 0.02, '#5f6673'], [F.eyeR + 0.08, 0.14, 0.14, '#8a6a3a']]) b.ring(R, t, 0.3, x, y - 0.15, z, { c, n: 18, rx: Math.PI / 2 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.cyl(0.06, 0.05, 0.1, x + Math.cos(a) * (F.eyeR + 0.26), y + Math.sin(a) * (F.eyeR + 0.26), 0.22, { axis: 'z', c: C.steelLight, n: 6 }); }
    b.box(2.5, 0.42, 0.85, x, y + 0.5, 0.18, { c: dark, bevel: 0.1, rz: s * 0.36 }); b.box(0.62, 0.42, 0.5, x + s * 1.5, y - 0.9, 0.1, { c: C.steel, bevel: 0.08 }); }
  b.box(0.9, 1.5, 0.5, 0, 4.35, 0.0, { c: dark, bevel: 0.12, tx: 0.6 }); b.cyl(0.36, 0.36, 0.2, 0, 5.05, 0.3, { axis: 'z', c: '#8a6a3a', n: 16, foot: true }); b.cyl(0.29, 0.29, 0.22, 0, 5.05, 0.31, { axis: 'z', c: C.bone, n: 16 }); b.box(0.035, 0.3, 0.03, 0.06, 5.0, 0.44, { c: C.red, rz: -0.9 });      // its nose is a pressure gauge, in the red
  // chimneys with bands, pipes down the sides
  for (const [x, R, h] of [[-3.1, 0.62, 5.2], [0.2, 0.8, 4.4], [3.2, 0.55, 5.8]]) { b.cyl(R * 1.1, R, h, x, 6.6, -1.6, { c: '#4a4650', n: 14 }); for (let i = 0; i < 4; i++) b.ring(R * 1.06, 0.14, 0.16, x, 7.4 + i * h * 0.2, -1.6, { c: i % 2 ? C.steel : '#7c4028', n: 14 }); b.ring(R + 0.1, 0.24, 0.3, x, 6.5 + h, -1.6, { c: dark, n: 14, e: 0.35 }); }
  for (const s of [-1, 1]) { b.cyl(0.32, 0.32, 5.4, s * 5.35, -1.2, -0.7, { c: '#6c3e2a', n: 12 }); b.cyl(0.32, 0.32, 1.5, s * 4.75, 4.3, -0.7, { axis: 'x', c: '#6c3e2a', n: 12, foot: true }); b.cyl(0.44, 0.44, 0.24, s * 5.35, 3.7, -0.7, { c: C.steelDark, n: 12, foot: true }); b.cyl(0.44, 0.44, 0.24, s * 5.35, 1.2, -0.7, { c: C.steelDark, n: 12, foot: true }); b.ring(0.34, 0.07, 0.08, s * 5.35, 2.35, -0.28, { c: C.red, n: 12, rx: Math.PI / 2 }); b.cyl(0.18, 0.18, 4.6, s * 4.55, -1.2, 0.18, { c: C.steel, n: 10 }); }
  for (let i = 0; i < 17; i++) b.cyl(0.07, 0.05, 0.08, -4.8 + i * 0.6, 3.95, 0.13, { axis: 'z', c: C.steelLight, n: 6 });
}
// a dozen pallets somebody stacked and lit: the den's bonfire
export function pyre(b, w, r) {
  for (let i = 0; i < 5; i++) pallet(w, (r() - 0.5) * 0.18, 0.02 + i * 0.13, (r() - 0.5) * 0.18, r() * 0.7, 1.3, 1.15);
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + r() * 0.3, R = 0.98; w.at(Math.cos(a) * R, 0.62, Math.sin(a) * R, Math.atan2(-Math.cos(a), -Math.sin(a)), () => { for (let k = 0; k < 3; k++) w.box(0.15, 1.7, 0.035, (k - 1) * 0.24, -0.72, 0, { c: k % 2 ? C.wood : C.wood2, nb: 1 }); for (const y of [-0.5, 0.4]) w.box(0.72, 0.1, 0.05, 0, y, -0.03, { c: C.wood2 }); }, 0.42 + r() * 0.12, (r() - 0.5) * 0.2); }
  crate(w, 0.1, 0.72, 0, 0.6, 0.6); for (let i = 0; i < 8; i++) { const a = r() * TAU; b.cyl(0.13, 0.05, 0.16, Math.cos(a) * 1.0, -0.02, Math.sin(a) * 1.0, { c: '#3a3036', n: 5, flat: true, e: 0.25 + r() * 0.35 }); } b.cyl(1.2, 1.15, 0.03, 0, 0, 0, { c: '#1c181c', n: 18, e: 0.12 });
}
// two bays of rack that came down along the wall they stood at (the wall is 1.2 m behind the middle): the far end still stands, the near one has
// folded over, everything on it has slid into the low corner and burns there. Drawn round LEADS.spill (ember_warehouse.js): 4.6 m by 2.1
export function spill(b, w, r) {
  const fall = 0.40, up = (x, h, z, lean, o = {}) => b.box(0.12, h, 0.1, x, 0, z, { c: C.steel, rz: -lean, nb: 1, ...o });
  b.heat = (x, y) => Math.max(0, 0.72 - Math.abs(x - 0.35) * 0.34 - y * 0.24);
  // posts: upright at the left, further over with every one to the right; braces; feet torn out of the floor
  const posts = [[-1.95, 3.5, 0.06], [-0.75, 3.35, fall * 0.72], [0.5, 2.9, fall * 1.5]]; for (const [x, h, l] of posts) { for (const z of [-0.12, -0.92]) up(x, h, z, l); const q = (t, z) => [x + Math.sin(l) * h * t, Math.cos(l) * h * t, z]; for (let i = 0; i < 4; i++) b.bar(q(0.06 + i * 0.23, i % 2 ? -0.12 : -0.92), q(0.27 + i * 0.23, i % 2 ? -0.92 : -0.12), 0.045, { c: C.steelDark }); b.box(0.15, 0.5, 0.14, x + Math.sin(l) * 0.2, 0, -0.1, { c: C.yellow, rz: -l, nb: 1 }); }
  // beams hang between them, the ones at the right let go at one end and stab the floor
  const at = (i, t) => { const [x, h, l] = posts[i]; return [x + Math.sin(l) * h * t, Math.cos(l) * h * t]; };
  for (const z of [-0.08, -0.96]) { for (const [t, u] of [[0.42, 0.40], [0.84, 0.80]]) { const p = at(0, t), q = at(1, u); b.bar([p[0], p[1], z], [q[0], q[1], z], 0.06, { c: C.beam, h: 0.15 }); } { const p = at(1, 0.82), q = at(2, 0.92); b.bar([p[0], p[1], z], [q[0], q[1], z], 0.06, { c: C.beam, h: 0.15 }); } { const p = at(1, 0.38); b.bar([p[0], p[1], z], [1.35, 0.12, z + 0.35], 0.06, { c: C.beam, h: 0.15 }); } }
  b.bar([1.5, 0.05, 0.35], [2.15, 1.55, -0.75], 0.07, { c: C.beam, h: 0.15 }); b.bar([0.9, 0.1, 0.55], [2.2, 0.35, -0.1], 0.07, { c: C.steel, h: 0.12 });
  b.heat = null;
  // what is still up there, sliding
  for (const [i, t, k, sz] of [[0, 0.44, 0.35, 0.72], [0, 0.86, 0.3, 0.66], [0, 0.86, 0.82, 0.5]]) { const p = at(i, t), q = at(i + 1, t * 0.95), x = p[0] + (q[0] - p[0]) * k, y = p[1] + (q[1] - p[1]) * k, a = Math.atan2(q[1] - p[1], q[0] - p[0]); w.at(x, y + 0.08, -0.52, 0, () => { pallet(w, 0, 0, 0, 0, 1.0, 0.86); crate(w, 0, 0.12, 0, sz, 0.1, { h: sz * 0.85, c: r.pick([C.wood, C.wood2]) }); }, 0, a); }
  for (const x of [-1.6, -1.05]) drum(b, x, 0, -0.5, 0.95, { c: x < -1.3 ? C.blue : C.red, band: true });
  // the heap at the low end: crates on their corners, pallets on edge, charred through (the flames stand on it: air(), ember_warehouse-view.js)
  for (const [x, y, z, sz, a, rx, rz] of [[0.2, 0, 0.1, 0.8, 0.3, 0.1, 0.15], [1.0, 0, -0.25, 0.86, -0.4, 0.05, -0.3], [0.55, 0.62, -0.35, 0.7, 0.9, 0.3, 0.45], [1.6, 0, 0.2, 0.6, 0.7, 0, 0.3], [-0.45, 0, 0.32, 0.56, 1.1, 0.2, 0]]) w.at(x, y, z, a, () => crate(w, 0, 0, 0, sz, 0, { c: r.pick([C.wood, C.wood2, '#6c5a4c']) }), rx, rz);
  for (const [x, y, z, a, rx, rz] of [[-0.15, 0.1, 0.45, 0.2, -1.1, 0.1], [0.9, 0.35, 0.35, -0.3, -0.75, 0.2], [1.75, 0.05, -0.4, 1.2, -1.0, 0.3]]) w.at(x, y, z, a, () => pallet(w, 0, 0, 0, 0, 1.15, 0.95), rx, rz);
  for (let i = 0; i < 9; i++) carton(w, -1.1 + i * 0.32 + (r() - 0.5) * 0.3, 0, 0.55 + r() * 0.5, 0.26 + r() * 0.14, 0.18 + r() * 0.14, 0.26 + r() * 0.12, r() * 3);
  for (let i = 0; i < 12; i++) { const a = r() * TAU, d = 0.4 + r() * 0.9; b.cyl(0.14, 0.05, 0.15 + r() * 0.12, 0.45 + Math.cos(a) * d * 1.3, -0.02, 0.05 + Math.sin(a) * d * 0.8, { c: '#3a3036', n: 5, flat: true, e: 0.3 + r() * 0.42 }); }
}
// the night shift's last delivery: a forklift nose first in a rack, the rack folded over its roof, its fuel burning under it. The wall is 2.35 m behind the middle
export function ram(b, w, r) {
  for (const [R, x, z] of [[1.35, 0.1, -0.5], [0.8, -0.75, 0.75], [0.42, 0.95, 0.6], [0.6, 1.1, -0.7], [0.5, -1.2, -0.2]]) b.cyl(R, R * 0.94, 0.02 + R * 0.004, x, 0, z, { c: '#0d0b0f', n: 17 });
  b.at(0, 0.16, 0.12, Math.PI + 0.1, () => forklift(b, r), -0.09, 0.05);
  b.heat = (x, y, z) => Math.max(0, 0.66 - y * 0.30 - Math.abs(x) * 0.16);
  // posts bent outward from the blow; the beams folded into a V over the mast
  for (const s of [-1, 1]) { for (const z of [-1.18, -2.02]) { b.bar([s * 1.28, 0, z], [s * 1.12, 1.35, z - (z > -1.5 ? 0.12 : 0)], 0.1, { c: C.steel }); b.bar([s * 1.12, 1.35, z - (z > -1.5 ? 0.12 : 0)], [s * 1.34, 3.3, z + 0.1], 0.1, { c: C.steel }); } b.box(0.14, 0.45, 0.14, s * 1.27, 0, -1.17, { c: C.yellow }); for (let i = 0; i < 3; i++) b.bar([s * 1.2, 0.3 + i * 0.95, i % 2 ? -1.2 : -2.0], [s * 1.22, 1.15 + i * 0.95, i % 2 ? -2.0 : -1.2], 0.045, { c: C.steelDark }); }
  for (const [y, dip] of [[1.45, 0.55], [2.95, 0.5]]) for (const z of [-1.2, -2.0]) { b.bar([-1.2, y, z], [0.1, y - dip, z + 0.18], 0.06, { c: C.beam, h: 0.15 }); b.bar([0.1, y - dip, z + 0.18], [1.2, y + 0.05, z], 0.06, { c: C.beam, h: 0.15 }); }
  b.heat = null;
  // goods slid to the middle of the V, some of them onto the roof of the truck, some past it
  for (const [x, y, z, sz, a, rz] of [[-0.5, 2.62, -1.6, 0.72, 0.1, -0.36], [0.42, 2.6, -1.55, 0.62, 0.4, 0.42], [-0.05, 3.1, -1.55, 0.46, 0.8, 0.1], [-0.72, 1.24, -1.65, 0.6, 0, -0.38], [0.78, 1.2, -1.6, 0.66, 0.2, 0.4], [0.05, 2.2, -0.05, 0.5, 0.5, 0.12]]) w.at(x, y, z, a, () => crate(w, 0, 0, 0, sz, 0, { c: r.pick([C.wood, C.wood2]) }), 0, rz);
  for (const s of [-1, 1]) { pallet(w, s * 0.72, 0, -1.6, 0, 0.9, 0.86); crate(w, s * 0.74, 0.12, -1.6, 0.66, 0.1 * s, { h: 0.7 }); } drum(b, 0.98, 0.28, -0.25, 0.92, { c: C.red, band: true, rz: Math.PI / 2, ry: 0.7 });
  for (let i = 0; i < 6; i++) carton(w, (i % 2 ? 1 : -1) * (0.75 + r() * 0.3), 0, -0.85 + i * 0.24, 0.26, 0.2 + r() * 0.1, 0.3, r() * 3);
}
// where a room has space for nothing else: half a drum on bricks, burning, with a pallet leaned over it
export function blaze(b, w, r) {
  for (let i = 0; i < 4; i++) b.box(0.24, 0.16, 0.14, (i % 2 ? 1 : -1) * 0.24, 0, i > 1 ? 0.24 : -0.24, { c: '#6b4a40' }); b.heat = (x, y) => Math.max(0, 0.72 - Math.abs(y - 0.35) * 1.1); b.cyl(0.42, 0.46, 0.72, 0, 0.16, 0, { c: '#5a3a30', n: 14, top: '#ffb040', te: 0.9 }); b.heat = null; for (const y of [0.3, 0.6, 0.86]) b.ring(0.46, 0.05, 0.05, 0, y, 0, { c: '#3a3036', n: 14 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.4; w.bar([Math.cos(a) * 0.3, 0.7, Math.sin(a) * 0.3], [-Math.cos(a) * 0.12, 1.5 + r() * 0.3, -Math.sin(a) * 0.12], 0.09, { c: C.wood2 }); } w.at(-0.1, 0, -0.52, 0.1, () => pallet(w, 0, 0, 0, 0, 1.05, 1.1), -1.3);
}
// a smaller furnace that is still learning the trade. Fire shows all the way round it (seams, a hot band, vents, a red flue): from
// whichever side one comes, it is the light of its room
export function kiln(b, r) {
  const n = 20, ang = (a, R, y, fn) => b.at(Math.sin(a) * R, y, Math.cos(a) * R, a, fn);
  b.box(1.95, 0.24, 1.75, 0, 0, 0, { c: '#4a4f5a', bevel: 0.06 }); for (let i = 0; i < 8; i++) b.box(0.14, 0.245, 1.76, -0.84 + i * 0.24, 0, 0, { c: i % 2 ? C.yellow : C.black, nb: 1 });
  b.cyl(0.95, 1.0, 0.78, 0, 0.24, 0, { c: '#525c6b', n, cap: false }); b.cyl(0.93, 0.93, 0.16, 0, 1.0, 0, { c: '#5a1a08', n, e: 0.62, cap: false }); b.cyl(1.02, 0.66, 0.96, 0, 1.14, 0, { c: '#66707f', n }); b.cyl(0.6, 0.56, 0.1, 0, 2.08, 0, { c: '#5a1a08', n, e: 0.6, cap: false }); b.cyl(0.66, 0.34, 0.32, 0, 2.17, 0, { c: '#4f5663', n });
  // the flue: red at the root, elbowed into the wall behind it
  b.heat = (x, y) => Math.max(0, 0.7 - Math.max(0, y - 2.4) * 0.42); b.cyl(0.26, 0.25, 1.25, 0, 2.42, 0, { c: '#7a4028', n: 14 }); b.ring(0.29, 0.12, 0.12, 0, 2.95, 0, { c: C.steelDark, n: 14 }); b.heat = (x, y) => Math.max(0, 0.7 - Math.max(0, y - 2.4) * 0.5); b.cyl(0.25, 0.25, 0.95, 0, 3.6, -0.36, { axis: 'z', c: '#7a4028', n: 14, foot: true }); b.ring(0.3, 0.12, 0.12, 0, 3.6, 0.08, { c: C.steelDark, n: 14, rx: Math.PI / 2 }); b.heat = null; b.ring(0.33, 0.14, 0.14, 0, 3.6, -0.72, { c: C.steelDark, n: 14, rx: Math.PI / 2 });
  for (const [y, R] of [[0.3, 1.0], [0.94, 1.02], [1.17, 1.04], [2.03, 0.7]]) b.ring(R, 0.1, 0.09, 0, y, 0, { c: '#96743c', n });
  // plates with fire between them, rivets, and louvred vents
  for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * TAU; if (Math.cos(a) > 0.8) continue; b.bar([Math.sin(a) * 1.022, 1.2, Math.cos(a) * 1.022], [Math.sin(a) * 0.675, 2.04, Math.cos(a) * 0.675], 0.035, { c: '#5a1a08', e: 0.55 }); ang(a, 0.985, 0.4, () => { b.box(0.34, 0.34, 0.05, 0, 0, 0, { c: '#5a1a08', e: 0.7 }); for (let k = 0; k < 3; k++) b.box(0.38, 0.05, 0.1, 0, 0.04 + k * 0.12, 0.02, { c: '#3c424d', rx: 0.5 }); }); }
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; b.cyl(0.03, 0.03, 0.06, Math.sin(a) * 1.05, 1.25, Math.cos(a) * 1.05, { c: C.steelLight, n: 5 }); }
  // the mouth: a stone arch, the fire, bars of teeth
  b.box(1.34, 0.86, 0.26, 0, 0.2, 0.92, { c: '#5b4a46', bevel: 0.12 }); b.box(1.06, 0.6, 0.28, 0, 0.32, 0.94, { c: '#ff9a30', e: 0.84, nb: 1 }); b.box(0.7, 0.3, 0.29, 0, 0.32, 0.942, { c: '#ff9a30', e: 0.94, nb: 1 }); for (let i = 0; i < 5; i++) { b.cyl(0.025, 0.1, 0.26, -0.42 + i * 0.21, 0.67, 1.1, { c: '#2c2a33', n: 4, flat: true }); if (i < 4) b.cyl(0.09, 0.02, 0.2, -0.32 + i * 0.21, 0.31, 1.1, { c: '#2c2a33', n: 4, flat: true }); } b.box(1.3, 0.1, 0.42, 0, 0.22, 1.06, { c: C.steel, bevel: 0.03, e: 0.16 });
  for (const s of [-1, 1]) { b.cyl(0.19, 0.19, 0.12, s * 0.36, 1.5, 0.86, { axis: 'z', c: '#96743c', n: 14, foot: true }); b.cyl(0.145, 0.145, 0.13, s * 0.36, 1.5, 0.87, { axis: 'z', c: '#ffd080', n: 14, e: 0.93 }); b.box(0.055, 0.16, 0.02, s * 0.36, 1.42, 0.945, { c: '#120a0a' }); b.box(0.4, 0.08, 0.16, s * 0.36, 1.7, 0.88, { c: C.steelDark, rz: s * -0.3 }); b.cyl(0.11, 0.11, 0.6, s * 1.08, 0.9, 0.05, { c: C.steel, n: 9, rz: s * 0.45 }); }
  b.box(0.5, 0.18, 0.03, 0, 1.08, 1.04, { c: C.bone, bevel: 0.01 }); b.box(0.36, 0.045, 0.034, 0, 1.15, 1.04, { c: C.red }); b.at(0.98, 0, 0.72, 0.6, () => { b.box(0.05, 1.3, 0.05, 0, 0.1, 0, { c: C.wood2, rz: 0.25 }); b.box(0.3, 0.36, 0.04, 0.16, 0.05, 0, { c: C.steelLight, rz: 0.25, tx: 0.8 }); });
}
// a floodlight on a mast, for the night shift: two cold lamps (the bulbs are a mesh of their own), its cable, its battery
export const FLOOD = { y: 2.86, x: 0.36, z: 0.2 };
export function flood(b) {
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; b.bar([Math.sin(a) * 0.42, 0, Math.cos(a) * 0.42], [0, 0.85, 0], 0.05, { c: C.yellow }); } b.cyl(0.05, 0.04, 2.7, 0, 0.1, 0, { c: C.steel, n: 8 }); b.cyl(0.07, 0.07, 0.1, 0, 0.8, 0, { c: C.yellow, n: 8 }); b.box(1.24, 0.07, 0.07, 0, 2.7, 0.02, { c: C.steelDark });
  for (const s of [-1, 1]) { b.box(0.6, 0.4, 0.17, s * FLOOD.x, FLOOD.y - 0.2, 0.1, { c: '#3d4652', bevel: 0.04, rx: 0.3 }); b.box(0.64, 0.05, 0.24, s * FLOOD.x, FLOOD.y + 0.19, 0.12, { c: C.yellow, rx: 0.3 }); } b.box(0.42, 0.3, 0.28, 0.02, 0, -0.16, { c: C.steelDark, bevel: 0.03 }); b.box(0.2, 0.05, 0.03, 0.02, 0.2, -0.01, { c: '#7fd0ff' });
}
// a lamp on a chain, over the bends of the halls
export function pendant(b) { b.chain(0, 1.25, 0, 0.95, { s: 0.06 }); b.cyl(0.42, 0.1, 0.26, 0, 0.06, 0, { c: '#4a5564', n: 14 }); b.ring(0.42, 0.05, 0.05, 0, 0.04, 0, { c: C.yellow, n: 14 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; b.bar([Math.sin(a) * 0.38, 0.06, Math.cos(a) * 0.38], [Math.sin(a) * 0.12, -0.2, Math.cos(a) * 0.12], 0.02, { c: C.steelDark }); } }
