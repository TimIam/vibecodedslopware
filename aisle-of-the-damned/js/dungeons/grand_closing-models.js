// The Grand Closing: its fixtures, made in code. Every fixture is one geometry with its paint in the vertices and one
// shared material: aM is (roughness, metal, glow, 1 where the uv points into the lettering sheet).
import * as THREE from 'three';
import { rng } from '../rng.js';
import { gcU, PARS } from './grand_closing-glsl.js';

const C = c => new THREE.Color(c), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), N3 = new THREE.Matrix3(), v = new THREE.Vector3();
/** Collects painted parts into one geometry. */
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.uv = []; this.l = []; this.base = 0; }
  geo(g, col, { at = [0, 0, 0], rot = [0, 0, 0], s = [1, 1, 1], m = [0.6, 0, 0], shade = 0.25, letter = 0, cell = null, group = null } = {}) {
    if (g.index) g = g.toNonIndexed(); M.compose(new THREE.Vector3(...at), Q.setFromEuler(E.set(...rot)), new THREE.Vector3(...(Array.isArray(s) ? s : [s, s, s]))); if (group) M.premultiply(group); N3.getNormalMatrix(M);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, k = C(col); g.computeBoundingBox(); const y0 = g.boundingBox.min.y, h = g.boundingBox.max.y - y0 || 1;
    for (let i = 0; i < P.count; i++) {
      const t = (P.getY(i) - y0) / h, q = 1 - shade + shade * 1.5 * t; v.fromBufferAttribute(P, i).applyMatrix4(M); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(N3).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(k.r * q, k.g * q, k.b * q); this.m.push(m[0], m[1], m[2], cell ? 1 : 0); this.l.push(letter); if (cell && U) this.uv.push(cell[0] + U.getX(i) * cell[2], cell[1] + U.getY(i) * cell[3]); else this.uv.push(0, 0);
    } return this;
  }
  /** A box with chamfered edges (b). at is the middle of its foot. */
  box(w, h, d, x, y, z, col, o = {}) { return this.geo(cbox(w, h, d, o.b ?? 0.012), col, { ...o, at: [x, y + h / 2, z] }); }
  cyl(r0, r1, h, x, y, z, col, o = {}) { return this.geo(new THREE.CylinderGeometry(r1, r0, h, o.n || 10, 1, !!o.open), col, { ...o, at: [x, y + h / 2, z] }); }
  /** A bar from a to b. */
  bar(a, b, r, col, o = {}) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); const g = new THREE.CylinderGeometry(r, r, l, o.n || 6, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return this.geo(g, col, { shade: 0, ...o, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] }); }
  /** A card with lettering from the sheet. */
  card(w, h, x, y, z, col, cell, o = {}) { return this.geo(new THREE.PlaneGeometry(w, h), col, { shade: 0.1, ...o, at: [x, y, z], cell }); }
  done() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['aM', this.m, 4], ['uv', this.uv, 2], ['aL', this.l, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.computeBoundingSphere(); return g; }
}
const boxes = new Map();
function cbox(w, h, d, b) {
  const key = [w, h, d, b].map(x => x.toFixed(3)).join(); if (boxes.has(key)) return boxes.get(key); let g;
  if (!b || Math.min(w, h, d) < b * 3) g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  else {
    const X = w / 2, Y = h / 2, Z = d / 2, P = [], N = [], uv = [], face = (n, ...q) => { for (let i = 1; i < q.length - 1; i++) { const t = [q[0], q[i], q[i + 1]], u = new THREE.Vector3(...t[1]).sub(new THREE.Vector3(...t[0])), w2 = new THREE.Vector3(...t[2]).sub(new THREE.Vector3(...t[0])); if (u.cross(w2).dot(new THREE.Vector3(...n)) < 0) t.reverse(); const l = Math.hypot(...n); for (const p of t) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); uv.push(0, 0); } } };
    const S = [-1, 1]; for (const s of S) { face([s, 0, 0], [s * X, -Y + b, -Z + b], [s * X, Y - b, -Z + b], [s * X, Y - b, Z - b], [s * X, -Y + b, Z - b]); face([0, s, 0], [-X + b, s * Y, -Z + b], [X - b, s * Y, -Z + b], [X - b, s * Y, Z - b], [-X + b, s * Y, Z - b]); face([0, 0, s], [-X + b, -Y + b, s * Z], [X - b, -Y + b, s * Z], [X - b, Y - b, s * Z], [-X + b, Y - b, s * Z]); }
    for (const s of S) for (const t of S) { face([s, t, 0], [s * X, t * (Y - b), -Z + b], [s * (X - b), t * Y, -Z + b], [s * (X - b), t * Y, Z - b], [s * X, t * (Y - b), Z - b]); face([s, 0, t], [s * X, -Y + b, t * (Z - b)], [s * (X - b), -Y + b, t * Z], [s * (X - b), Y - b, t * Z], [s * X, Y - b, t * (Z - b)]); face([0, s, t], [-X + b, s * Y, t * (Z - b)], [-X + b, s * (Y - b), t * Z], [X - b, s * (Y - b), t * Z], [X - b, s * Y, t * (Z - b)]); for (const q of S) face([s, t, q], [s * X, t * (Y - b), q * (Z - b)], [s * (X - b), t * Y, q * (Z - b)], [s * (X - b), t * (Y - b), q * Z]); }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  boxes.set(key, g); return g;
}

/** The one material of all fixtures. o: tall (shrinks to this share seen from above), wall (backs onto a wall: cut like it), stick (stickers spread over it),
 *  vertex, fragment, glass, hole (false: never seen through), key */
export function material(ctx, o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide, ...(o.params || {}) });
  return ctx.keep(ctx.lit(m, {
    surface: o.surface, key: 'gc' + (o.key || ''), uniforms: { ...gcU, ...(o.uniforms || {}) },
    pars: PARS + `varying vec4 vM; varying vec2 vAu; varying float vL, vSeed;\n#ifdef attribute\nattribute vec4 aM; attribute float aL;\n#endif\n${o.pars || ''}`,
    vertex: `vM = aM; vAu = uv; vL = aL; vSeed = 0.0;
      #ifdef USE_INSTANCING
        vSeed = fract(dot(instanceMatrix[3].xz, vec2(0.731, 0.417)));
        ${o.wall ? 'transformed.y *= caveCut(normalize((instanceMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xz), (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz);' : ''}
      #endif
      ${o.tall ? `transformed.y *= mix(1.0, ${o.tall.toFixed(2)}, uCut);` : ''}\n${o.vertex || ''}`,
    fragment: `${o.hole === false ? '' : 'gcHole(vCave);'} float gInk = 0.0; if (vM.w > 0.5) { gInk = texture2D(uAtlas, vAu).r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.76, 0.66), gInk); }
      ${o.stick ? `{ vec4 q = gcMap(vCave.xz); vec3 an = abs(normalize(cross(dFdx(vCave), dFdy(vCave)))); vec2 su = an.y > 0.6 ? vCave.xz : an.x > an.z ? vCave.zy : vCave.xy; vec4 st = gcStick(su + vSeed, clamp(q.b * ${o.stick.toFixed(2)} - 0.08, 0.0, 0.8) * step(vM.z, 0.05)); diffuseColor.rgb = mix(diffuseColor.rgb, st.rgb, st.a); }` : ''}
      diffuseColor.rgb *= 0.78 + 0.36 * caveNoise(vCave.xz * 2.1 + vCave.y * vec2(1.7, 2.3)) * (1.0 - step(0.5, vM.z)); diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 0.5, vCave.y + step(vCave.y, -0.2) * 9.0));\n${o.fragment || ''}`,
    rough: 'roughnessFactor = clamp(roughnessFactor * vM.x, 0.05, 1.0);',
    emissive: `metalnessFactor = vM.y; { float gl = vM.z; ${o.glow || ''} totalEmissiveRadiance += vColor.rgb * gl; }`,
    light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * gcLight(vCave, caveN);' + (o.light || ''),
  }));
}

// where a picture sits on the lettering sheet: 16 wide cells above, 8 tall ones below
export const wide = i => [(i % 4) / 4 + 0.004, 1 - (Math.floor(i / 4) + 1) / 8 + 0.004, 0.242, 0.117], tallC = i => [i / 8 + 0.002, 0.004, 0.121, 0.492];
const STEEL = '#7d8a8a', PALE = '#aab4ae', DARK = '#23292c', RED = '#b01208', CREAM = '#c9c5b2';

// ---- shelving: h metres high, both = two-sided
function shelving(h, both) {
  const k = new Kit(), D = both ? 0.98 : 0.5, zs = both ? [1, -1] : [1], z0 = both ? 0 : -0.2;
  k.box(1.5, 0.16, D, 0, 0, both ? 0 : 0.02, DARK, { m: [0.6, 0.3, 0] }); k.box(1.46, h - 0.2, 0.035, 0, 0.16, z0, '#4c5757', { m: [0.7, 0.1, 0], shade: 0.4, b: 0 });
  for (const x of [-0.735, 0.735]) k.box(0.05, h, 0.075, x, 0, z0, '#59666a', { m: [0.45, 0.6, 0] });
  const n = Math.floor((h - 0.5) / 0.52);
  for (const s of zs) for (let i = 0; i < n; i++) { const y = 0.55 + i * 0.52, d = i ? 0.36 : 0.42; k.box(1.44, 0.03, d, 0, y, z0 + s * (d / 2 + 0.02), '#69756f', { m: [0.45, 0.35, 0], shade: 0, b: 0 }); k.box(1.44, 0.075, 0.022, 0, y - 0.03, z0 + s * (d + 0.03), '#8d8b7c', { m: [0.4, 0, 0], shade: 0, b: 0 }); for (const x of [-0.5, -0.12, 0.33]) if ((i * 7 + x * 10 | 0) % 3) k.box(0.13, 0.095, 0.012, x + i * 0.05, y - 0.05, z0 + s * (d + 0.047), RED, { m: [0.5, 0, 0.12], shade: 0, b: 0 }); for (const x of [-0.7, 0.7]) k.box(0.025, 0.1, d * 0.8, x, y - 0.1, z0 + s * d * 0.45, '#59666a', { m: [0.5, 0.5, 0], shade: 0, b: 0 }); }
  k.box(1.5, 0.26, 0.05, 0, h - 0.13, z0, RED, { m: [0.5, 0, 0.05], shade: 0.15 });
  for (const s of zs) k.card(1.3, 0.24, 0, h, z0 + s * 0.028, RED, wide(10 + (both ? 0 : 1)), { rot: [0, s > 0 ? 0 : Math.PI, 0], m: [0.5, 0, 0.05] });
  return k.done();
}
// ---- goods left on a shelf (its own instances, one shelf in three)
function leftovers(seed) { const k = new Kit(), r = rng(seed); for (let i = 0; i < 13; i++) { const lv = r.int(0, 3), y = 0.585 + lv * 0.52, s = r() < 0.5 ? 1 : -1, x = (r() - 0.5) * 1.2, z = s * (0.14 + r() * 0.2), col = r.pick(['#8c2a1c', '#b8a45a', '#3d6a72', '#c9c5b2', '#6a7a3a']); if (r() < 0.55) k.cyl(0.055, 0.055, 0.15, x, y, z, col, { n: 9, m: [0.35, 0.3, 0] }); else k.box(0.14 + r() * 0.08, 0.2 + r() * 0.1, 0.08, x, y, z, col, { rot: r() < 0.25 ? [1.5, 0, 0.3] : [0, r(), 0], m: [0.7, 0, 0] }); } return k.done(); }
function checkout() {
  const k = new Kit(); k.box(0.95, 0.12, 2.0, 0, 0, 0, DARK, { m: [0.6, 0.2, 0] }); k.box(0.86, 0.72, 1.9, 0, 0.1, 0, '#8b9794', { b: 0.03, shade: 0.45 }); k.box(0.88, 0.1, 1.92, 0, 0.42, 0, RED, { m: [0.45, 0, 0.03], shade: 0 }); k.box(1.0, 0.07, 2.04, 0, 0.82, 0, '#5d696b', { m: [0.3, 0.75, 0], b: 0.025 });
  k.box(0.52, 0.02, 1.12, -0.1, 0.885, 0.4, '#101214', { m: [0.35, 0, 0], shade: 0 }); for (let i = 0; i < 6; i++) k.box(0.52, 0.006, 0.02, -0.1, 0.905, -0.1 + i * 0.19, '#24282a', { shade: 0, b: 0, m: [0.5, 0, 0] }); k.box(0.36, 0.03, 0.3, -0.12, 0.885, -0.33, '#16191b', { m: [0.12, 0.2, 0], b: 0 }); k.box(0.26, 0.012, 0.02, -0.12, 0.915, -0.33, '#ff1a10', { m: [0.3, 0, 7], shade: 0, b: 0 });
  k.box(0.34, 0.16, 0.38, 0.28, 0.89, -0.5, '#3a4346', { b: 0.02 }); k.box(0.34, 0.27, 0.05, 0.28, 1.08, -0.42, '#2a3032', { rot: [-0.3, 0, 0], b: 0.015 }); k.box(0.28, 0.19, 0.012, 0.28, 1.13, -0.385, '#6cffb0', { rot: [-0.3, 0, 0], m: [0.3, 0, 0.55], shade: 0, b: 0 }); k.box(0.4, 0.5, 0.36, -0.24, 0.3, -1.06, '#6a7678', { m: [0.4, 0.5, 0] });
  k.cyl(0.03, 0.03, 1.35, 0.4, 0.88, -0.85, '#8a9698', { m: [0.3, 0.8, 0] }); k.box(0.46, 0.3, 0.16, 0.4, 2.2, -0.85, '#dff5e8', { m: [0.4, 0, 3, 0], b: 0.03, shade: 0 }); for (const s of [1, -1]) k.card(0.42, 0.27, 0.4, 2.35, -0.85 + s * 0.083, '#22463a', wide(15), { rot: [0, s > 0 ? 0 : Math.PI, 0], m: [0.5, 0, 2] });
  return k.done();
}
function cart(down) {
  const k = new Kit(), g = new THREE.Matrix4(), W = '#a9b5b6', o = { m: [0.3, 0.85, 0], group: g, n: 4 }; if (down) g.compose(new THREE.Vector3(0.3, 0.28, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, 0.2, 1.62)), new THREE.Vector3(1, 1, 1));
  const y0 = 0.52, y1 = 0.98, P = (u, w, y) => { const t = (y - y0) / (y1 - y0); return [u * (0.21 + 0.06 * t), y, w > 0 ? 0.40 + 0.08 * t : -0.40]; };
  for (let i = 0; i <= 5; i++) { const y = y0 + (y1 - y0) * i / 5, r = i === 5 ? 0.017 : 0.006; k.bar(P(-1, 1, y), P(1, 1, y), r, W, o); k.bar(P(-1, -1, y), P(1, -1, y), r, W, o); for (const s of [-1, 1]) k.bar(P(s, -1, y), P(s, 1, y), r, W, o); }
  for (let i = 0; i <= 8; i++) { const t = i / 8; for (const s of [-1, 1]) { const a = P(s, -1, y0), b = P(s, 1, y0), c = P(s, -1, y1), d = P(s, 1, y1); k.bar([a[0], y0, a[2] + (b[2] - a[2]) * t], [c[0], y1, c[2] + (d[2] - c[2]) * t], 0.006, W, o); } k.bar([-0.21 + 0.42 * t, y0, -0.4], [-0.21 + 0.42 * t, y0, 0.4], 0.006, W, o); if (i < 6) { const u = -1 + i * 0.4; k.bar(P(u, 1, y0), P(u, 1, y1), 0.006, W, o); k.bar(P(u, -1, y0), P(u, -1, y1), 0.006, W, o); } }
  for (const s of [-1, 1]) { k.bar([s * 0.2, 0.14, 0.42], [s * 0.21, 0.5, -0.38], 0.014, W, o); k.bar([s * 0.24, 0.14, -0.42], [s * 0.2, 0.14, 0.42], 0.014, W, o); k.bar([s * 0.24, 0.14, -0.42], [s * 0.26, 1.04, -0.5], 0.014, W, o); for (const z of [-0.4, 0.4]) k.geo(new THREE.CylinderGeometry(0.065, 0.065, 0.035, 10), '#15181a', { at: [s * 0.22, 0.066, z], rot: [0, 0, Math.PI / 2], group: g }); }
  k.bar([-0.28, 1.04, -0.5], [0.28, 1.04, -0.5], 0.024, RED, { ...o, m: [0.4, 0, 0.1] }); return k.done();
}
function heap() { const k = new Kit(), r = rng(41), W = ['#a9b5b6', '#8f9b9d', '#b4bdbb'];
  for (let q = 0; q < 8; q++) { const a = r() * 6.28, d = q < 5 ? 0.95 : 0.35, g = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a + q) * d, q < 5 ? 0.35 : 0.95 + (q - 5) * 0.45, Math.sin(a + q) * d), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 6, 0.8 + r() * 1.6)), new THREE.Vector3(1, 1, 1)), o = { m: [0.32, 0.85, 0], group: g, n: 3 }, c = W[q % 3], P = (u, w, y) => [u * (0.21 + 0.06 * y), y * 0.46 - 0.2, w * (0.4 + 0.06 * y)];
    for (let i = 0; i <= 4; i++) { const y = i / 4, t = i === 4 ? 0.017 : 0.007; k.bar(P(-1, 1, y), P(1, 1, y), t, c, o); k.bar(P(-1, -1, y), P(1, -1, y), t, c, o); for (const s of [-1, 1]) k.bar(P(s, -1, y), P(s, 1, y), t, c, o); } for (let i = 0; i <= 6; i++) { const w = -1 + i / 3; for (const s of [-1, 1]) k.bar(P(s, w, 0), P(s, w, 1), 0.007, c, o); k.bar(P(-1, w, 0), P(1, w, 0), 0.007, c, o); }
    for (const s of [-1, 1]) { k.bar([s * 0.2, -0.55, 0.42], [s * 0.21, -0.2, -0.38], 0.014, c, o); k.bar([s * 0.24, -0.55, -0.42], [s * 0.26, 0.32, -0.5], 0.014, c, o); for (const z of [-0.4, 0.4]) k.geo(new THREE.CylinderGeometry(0.065, 0.065, 0.035, 8), '#15181a', { at: [s * 0.22, -0.6, z], rot: [0, 0, Math.PI / 2], group: g }); } k.bar([-0.28, 0.32, -0.5], [0.28, 0.32, -0.5], 0.024, RED, { ...o, m: [0.4, 0, 0.1] }); }
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 0.3 + r() * 1.3; k.box(0.24, 0.16, 0.2, Math.cos(a) * d, Math.max(0, 0.75 - d * 0.6) * r(), Math.sin(a) * d, r.pick(['#7a6244', '#8c2a1c', '#b8a45a', '#3d6a72', '#7a1410']), { rot: [r(), r() * 6, r()], m: [0.8, 0, 0] }); } k.geo(new THREE.SphereGeometry(0.5, 8, 6), '#ff2416', { at: [0, 0.35, 0], m: [0.8, 0, 0.9], shade: 0 }); return k.done(); }
/** One great roller door of the stage, 3.2 wide and h high; it stopped g above the floor. */
export function bigShutter(h, g) { const k = new Kit(); for (let y = g, i = 0; y < h - 0.5; y += 0.2, i++) { k.box(3.0, 0.19, 0.06, 0, y, i % 2 * 0.014, i % 9 === 4 ? '#55605f' : '#76827f', { m: [0.45, 0.35, 0], shade: 0.55, b: 0 }); } k.box(3.0, 0.16, 0.12, 0, g - 0.1, 0.02, '#c4261a', { m: [0.4, 0, 0.5], b: 0.02 }); k.box(2.9, Math.max(0.1, g - 0.12), 0.02, 0, 0, -0.1, '#ff2414', { m: [0.9, 0, 1.6], shade: 0, b: 0 });
  k.box(3.3, 0.9, 0.62, 0, h - 0.7, 0.04, '#46535a', { m: [0.5, 0.3, 0], b: 0.05 }); k.box(3.1, 0.08, 0.05, 0, h - 0.62, 0.36, '#ff3a22', { m: [0.4, 0, 2.2], shade: 0, b: 0 }); for (const s of [-1, 1]) { k.box(0.34, h + 0.3, 0.42, s * 1.6, 0, 0.06, '#59676a', { m: [0.45, 0.35, 0], b: 0.04, shade: 0.4 }); k.box(0.5, 0.5, 0.56, s * 1.6, 0, 0.08, '#2f3a3e', { m: [0.5, 0.2, 0], b: 0.04 }); for (let i = 0; i < 6; i++) k.box(0.36, 0.13, 0.02, s * 1.6, 0.62 + i * 0.26, 0.28, i % 2 ? '#c9a52a' : '#15181a', { shade: 0, b: 0, m: [0.6, 0, 0] }); }
  k.card(2.5, 1.5, 0, h * 0.52, 0.05, '#8f130b', wide(10), { m: [0.6, 0, 0.1] }); return k.done(); }
function bin() {
  const k = new Kit(), r = rng(77), W = '#99a5a6', o = { m: [0.35, 0.8, 0], n: 5 }; k.box(1.06, 0.1, 1.06, 0, 0, 0, DARK, {}); for (const s of [-0.5, 0.5]) for (const t of [-0.5, 0.5]) k.bar([s, 0, t], [s, 0.86, t], 0.024, W, o);
  for (const y of [0.18, 0.4, 0.62, 0.86]) for (const s of [-0.5, 0.5]) { k.bar([-0.5, y, s], [0.5, y, s], y > 0.8 ? 0.022 : 0.009, W, o); k.bar([s, y, -0.5], [s, y, 0.5], y > 0.8 ? 0.022 : 0.009, W, o); } for (let i = 1; i < 8; i++) for (const s of [-0.5, 0.5]) { const q = -0.5 + i / 8; k.bar([q, 0.1, s], [q, 0.86, s], 0.007, W, o); k.bar([s, 0.1, q], [s, 0.86, q], 0.007, W, o); }
  for (let i = 0; i < 34; i++) { const x = (r() - 0.5) * 0.8, z = (r() - 0.5) * 0.8, y = 0.5 + 0.28 * (1 - Math.hypot(x, z) * 1.6) + r() * 0.08, col = r.pick(['#8c2a1c', '#b8a45a', '#3d6a72', '#c9c5b2', '#58402c', '#7a1410']); if (i % 3) k.box(0.2, 0.09, 0.15, x, y, z, col, { rot: [r() - 0.5, r() * 6, r() - 0.5], m: [0.7, 0, 0] }); else k.geo(new THREE.CylinderGeometry(0.055, 0.055, 0.15, 8), col, { at: [x, y + 0.05, z], rot: [r() * 3, r() * 6, 0], m: [0.35, 0.4, 0] }); }
  k.box(0.9, 0.34, 0.9, 0, 0.12, 0, '#2a2420', { b: 0 }); k.bar([0.5, 0.86, -0.5], [0.5, 1.75, -0.5], 0.018, W, o); k.box(0.7, 0.38, 0.03, 0.2, 1.5, -0.5, RED, { m: [0.5, 0, 0.25], shade: 0.1 }); for (const s of [1, -1]) k.card(0.68, 0.35, 0.2, 1.69, -0.5 + s * 0.02, RED, wide(11), { rot: [0, s > 0 ? 0 : Math.PI, 0], m: [0.5, 0, 0.35] }); return k.done();
}
function pallet() {
  const k = new Kit(), r = rng(31); for (const z of [-0.5, 0, 0.5]) k.box(1.2, 0.1, 0.1, 0, 0, z, '#5a4630', {}); for (let i = 0; i < 6; i++) k.box(0.16, 0.03, 1.16, -0.52 + i * 0.208, 0.1, 0, '#6b5439', { shade: 0 });
  for (let l = 0; l < 3; l++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { if (l === 2 && i && j) continue; const c = r.pick(['#7a6244', '#866c4a', '#6b563c']); k.box(0.53, 0.44, 0.53, -0.28 + i * 0.56 + (r() - 0.5) * 0.04, 0.13 + l * 0.445, -0.28 + j * 0.56 + (r() - 0.5) * 0.04, c, { rot: [0, (r() - 0.5) * 0.1, 0], m: [0.9, 0, 0], shade: 0.35 }); k.box(0.1, 0.445, 0.535, -0.28 + i * 0.56, 0.131 + l * 0.445, -0.28 + j * 0.56, '#a08a5c', { m: [0.35, 0, 0], shade: 0.2, b: 0 }); }
  return k.done();
}
function boxesG() { const k = new Kit(), r = rng(12); for (const [x, y, z, s, a] of [[0, 0, 0, 0.55, 0.1], [0.08, 0.5, 0.03, 0.42, 0.5], [-0.5, 0, 0.22, 0.36, 0.9]]) { k.box(s, s * 0.88, s * 0.9, x, y, z, r.pick(['#7a6244', '#8a7050']), { rot: [0, a, 0], m: [0.9, 0, 0], shade: 0.4 }); k.box(s * 0.18, s * 0.89, s * 0.91, x, y, z, '#a08a5c', { rot: [0, a, 0], m: [0.35, 0, 0], shade: 0.2, b: 0 }); } k.box(0.34, 0.02, 0.2, 0.3, 0.36, 0.3, '#7a6244', { rot: [0.9, 0.1, 0], m: [0.9, 0, 0] }); return k.done(); }
function spill() { const k = new Kit(), r = rng(5); for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 1.3, x = Math.cos(a) * d, z = Math.sin(a) * d, col = r.pick(['#8c2a1c', '#b8a45a', '#3d6a72', '#c9c5b2', '#6a7a3a', '#7a1410']); if (i % 3 === 0) k.geo(new THREE.CylinderGeometry(0.05, 0.05, 0.13, 9), col, { at: [x, 0.05, z], rot: [Math.PI / 2, 0, r() * 6], m: [0.3, 0.5, 0] }); else if (i % 3 === 1) k.box(0.17, 0.06, 0.12, x, 0, z, col, { rot: [0, r() * 6, 0], m: [0.7, 0, 0] }); else k.box(0.12, 0.004, 0.24, x, 0.004 + i * 0.0005, z, '#cfcbbb', { rot: [0, r() * 6, 0], m: [0.9, 0, 0], shade: 0, b: 0 }); } return k.done(); }
function aboard() { const k = new Kit(); for (const s of [1, -1]) { k.box(0.62, 0.98, 0.03, 0, 0, s * 0.17, CREAM, { rot: [s * -0.17, 0, 0], shade: 0.4 }); k.card(0.56, 0.3, 0, 0.72, s * 0.187, RED, wide(s > 0 ? 10 : 12), { rot: [s > 0 ? -0.17 : 0.17, s > 0 ? 0 : Math.PI, 0], m: [0.5, 0, 0.12] }); k.card(0.56, 0.3, 0, 0.38, s * 0.247, RED, wide(s > 0 ? 11 : 13), { rot: [s > 0 ? -0.17 : 0.17, s > 0 ? 0 : Math.PI, 0], m: [0.5, 0, 0.12] }); } return k.done(); }
function planter() {
  const k = new Kit(), r = rng(3); k.geo(new THREE.CylinderGeometry(0.86, 0.72, 0.6, 8), '#59666a', { at: [0, 0.32, 0], m: [0.4, 0, 0], shade: 0.5 }); k.geo(new THREE.CylinderGeometry(0.80, 0.80, 0.14, 8), '#2a3336', { at: [0, 0.05, 0] }); k.geo(new THREE.CylinderGeometry(0.835, 0.79, 0.16, 8), RED, { at: [0, 0.4, 0], s: [1.015, 1, 1.015], m: [0.5, 0, 0.03], shade: 0 }); k.geo(new THREE.TorusGeometry(0.82, 0.075, 6, 8), '#8f9a98', { at: [0, 0.62, 0], rot: [Math.PI / 2, 0, Math.PI / 8], m: [0.35, 0.1, 0] }); k.geo(new THREE.CylinderGeometry(0.76, 0.76, 0.04, 8), '#1f1a16', { at: [0, 0.58, 0], m: [1, 0, 0] });
  for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = 0.2 + r() * 0.45; k.box(0.1, 0.012, 0.18, Math.cos(a) * d, 0.605, Math.sin(a) * d, i % 2 ? '#c9c5b2' : '#6e5c34', { rot: [0, r() * 6, 0.2], b: 0, m: [0.9, 0, 0] }); }
  let p = [0, 0.55, 0]; for (let i = 0; i < 9; i++) { const q = [p[0] + 0.035 * Math.sin(i * 0.7), p[1] + 0.21, p[2] + 0.018 * i * 0.6]; k.bar(p, q, 0.082 - i * 0.004, i % 2 ? '#5a4a38' : '#443729', { n: 7, m: [0.95, 0, 0] }); p = q; }
  // dead fronds: a rib that droops, leaflets hanging off it, some of them gone
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + r() * 0.3, l = 0.75 + r() * 0.45, dr = 0.75 + r() * 0.9, col = r.pick(['#6b5a30', '#574a28', '#4d4a2a', '#7a6534']); let c = [...p]; const n = 9; for (let j = 1; j <= n; j++) { const t = j / n, h = Math.sin(t * 1.45) * l, q = [p[0] + Math.cos(a) * h, p[1] + 0.3 * Math.sin(t * 2.3) - dr * t * t, p[2] + Math.sin(a) * h]; k.bar(c, q, 0.011, col, { n: 3, m: [0.9, 0, 0] });
      for (const s of [-1, 1]) if (r() > 0.14) { const w = 0.3 * Math.sin(0.35 + t * 2.4), ex = [q[0] - Math.sin(a) * s * w * 0.75 + Math.cos(a) * 0.07, q[1] - w * 0.75, q[2] + Math.cos(a) * s * w * 0.75 + Math.sin(a) * 0.07], g = new THREE.BufferGeometry(), wd = 0.034; g.setAttribute('position', new THREE.Float32BufferAttribute([q[0] - Math.cos(a) * wd, q[1], q[2] - Math.sin(a) * wd, q[0] + Math.cos(a) * wd, q[1], q[2] + Math.sin(a) * wd, ...ex, q[0] + Math.cos(a) * wd, q[1], q[2] + Math.sin(a) * wd, q[0] - Math.cos(a) * wd, q[1], q[2] - Math.sin(a) * wd, ...ex], 3)); g.computeVertexNormals(); k.geo(g, col, { m: [0.9, 0, 0], shade: 0.3 }); } c = q; } }
  return k.done();
}
export function fountain() {
  const k = new Kit(), T = '#5d6a68', L = (pts, col, o) => k.geo(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 32), col, o);
  L([[2.2, 0], [2.24, 0.1], [2.1, 0.16], [2.1, 0.46], [2.26, 0.5], [2.26, 0.6], [1.84, 0.6], [1.84, 0.3], [0, 0.3]], T, { m: [0.4, 0, 0], shade: 0.35 }); L([[0.52, 0.3], [0.4, 0.42], [0.26, 0.6], [0.22, 1.1], [0.34, 1.22], [1.05, 1.42], [1.12, 1.5], [1.02, 1.5], [0.3, 1.34], [0.2, 1.4], [0.15, 1.95], [0.24, 2.04], [0.55, 2.16], [0.58, 2.22], [0.1, 2.16], [0, 2.3]], '#6d7976', { m: [0.35, 0.05, 0], shade: 0.4 });
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.28; k.box(0.44, 0.24, 0.04, Math.cos(a) * 2.11, 0.19, Math.sin(a) * 2.11, i % 2 ? '#2f5a5e' : '#7d1a14', { rot: [0, Math.PI / 2 - a, 0], m: [0.25, 0, 0], b: 0 }); } const r = rng(8); for (let i = 0; i < 60; i++) { const a = r() * 6.28, d = 0.6 + r() * 1.15; k.geo(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 8), r() < 0.5 ? '#b08a3a' : '#8c8f90', { at: [Math.cos(a) * d, 0.31, Math.sin(a) * d], rot: [r() * 0.4, 0, 0], m: [0.3, 0.9, 0] }); }
  return k.done();
}
// ---- mannequins: the body here, the head by itself (it turns)
const SK = '#b9bfb6', limb = (k, a, b, r0, r1, col, g) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), l = d.length(), q = new THREE.CylinderGeometry(r1, r0, l, 8, 1, true); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); k.geo(q, col, { at: a.map((x, i) => (x + b[i]) / 2), m: [0.28, 0, 0], shade: 0.1, group: g }); k.geo(new THREE.SphereGeometry(r1 * 1.04, 8, 5), col, { at: b, m: [0.28, 0, 0], shade: 0, group: g }); };
function mannequin(kind) {
  const k = new Kit(); k.geo(new THREE.CylinderGeometry(0.27, 0.29, 0.03, 20), '#4c575a', { at: [0, 0.015, 0], m: [0.2, 0.7, 0] }); k.bar([0, 0.03, -0.09], [0, 0.5, -0.07], 0.014, '#8a9698', { m: [0.3, 0.8, 0] });
  k.geo(new THREE.LatheGeometry([[0.001, 0.86], [0.12, 0.88], [0.165, 0.97], [0.14, 1.1], [0.125, 1.18], [0.16, 1.34], [0.185, 1.44], [0.14, 1.52], [0.06, 1.56], [0.045, 1.62], [0.001, 1.63]].map(p => new THREE.Vector2(...p)), 14), SK, { s: [1, 1, 0.66], m: [0.28, 0, 0], shade: 0.2 }); k.geo(new THREE.TorusGeometry(0.125, 0.012, 5, 16), '#6b7270', { at: [0, 1.16, 0], rot: [Math.PI / 2, 0, 0], s: [1, 0.68, 1], m: [0.5, 0, 0] });
  const legs = kind === 'b' ? [[-0.08, 0.04], [0.1, -0.12]] : [[-0.09, 0.02], [0.1, 0.07]]; for (const [x, z] of legs) { limb(k, [x * 0.85, 0.92, 0], [x, 0.5, z * 0.7 + 0.03], 0.088, 0.06, SK); limb(k, [x, 0.5, z * 0.7 + 0.03], [x * 1.1, 0.07, z], 0.058, 0.036, SK); k.box(0.075, 0.05, 0.2, x * 1.1, 0.03, z + 0.05, SK, { m: [0.28, 0, 0], b: 0.02 }); }
  const arms = { a: [[[-0.27, 1.17, 0.02], [-0.25, 0.92, 0.12]], [[0.27, 1.17, 0], [0.26, 0.9, 0.06]]], b: [[[-0.34, 1.3, 0.12], [-0.3, 1.52, 0.28]], [[0.27, 1.17, -0.03], [0.14, 1.03, 0.16]]], c: [[[-0.28, 1.18, 0], [-0.26, 0.92, 0.1]], null] }[kind]; arms.forEach((a, i) => { const s = i ? 1 : -1; if (!a) { k.geo(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 10), '#2b2f30', { at: [0.185, 1.44, 0], rot: [0, 0, Math.PI / 2] }); return; } limb(k, [s * 0.175, 1.44, 0], a[0], 0.052, 0.04, SK); limb(k, a[0], a[1], 0.038, 0.026, SK); k.geo(new THREE.SphereGeometry(0.036, 8, 6), SK, { at: [a[1][0], a[1][1] - 0.02, a[1][2]], s: [0.8, 1.5, 0.6], m: [0.28, 0, 0] }); });
  // what it was selling: a sash, a price tag on a string
  if (kind !== 'c') { k.geo(new THREE.TorusGeometry(0.205, 0.035, 4, 20), RED, { at: [0, 1.25, 0], rot: [Math.PI / 2, 0.62, 0], s: [1, 0.76, 1.6], m: [0.7, 0, 0.05] }); } k.box(0.1, 0.16, 0.008, 0.08, 1.2, 0.13, CREAM, { rot: [0, 0, 0.12], m: [0.8, 0, 0.05], b: 0 }); return k.done();
}
export function head() { const k = new Kit(); k.geo(new THREE.SphereGeometry(0.112, 14, 10), SK, { at: [0, 0.13, 0.01], s: [0.84, 1.22, 1], m: [0.24, 0, 0], shade: 0.15 }); k.geo(new THREE.ConeGeometry(0.022, 0.07, 5), SK, { at: [0, 0.115, 0.115], rot: [0.25, 0, 0], m: [0.24, 0, 0] }); for (const s of [-1, 1]) k.geo(new THREE.SphereGeometry(0.026, 8, 6), '#4d5553', { at: [s * 0.036, 0.145, 0.095], s: [1, 0.6, 0.55], m: [0.5, 0, 0] }); k.box(0.05, 0.008, 0.01, 0, 0.062, 0.1, '#5d3a36', { b: 0 }); return k.done(); }
/** One fluorescent fitting: aL is 1 on the tubes themselves. */
export function tube() { const k = new Kit(); k.box(0.34, 0.07, 1.62, 0, 0.02, 0, '#8d9894', { m: [0.5, 0.2, 0], b: 0.015 }); for (const x of [-0.085, 0.085]) k.geo(new THREE.CylinderGeometry(0.026, 0.026, 1.5, 8), '#e4fff0', { at: [x, -0.02, 0], rot: [Math.PI / 2, 0, 0], letter: 1, m: [0.4, 0, 1], shade: 0 }); for (const z of [-0.6, 0.6]) k.bar([0, 0.08, z], [0, 1.2, z], 0.006, '#59666a', { n: 4 }); return k.done(); }
/** Glass: seen best at a glance, and it holds the light of what is near. */
export const glass = ctx => ctx.gcGlass ||= ctx.keep(ctx.lit(new THREE.MeshStandardMaterial({ color: '#8fd8cf', transparent: true, opacity: 0.16, roughness: 0.06, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }), { key: 'gcglass', uniforms: gcU, pars: PARS, fragment: 'float gf = 1.0 - abs(dot(normalize(cross(dFdx(vCave), dFdy(vCave))), gcEye(vCave))); diffuseColor.a = 0.10 + 0.45 * gf * gf * gf + 0.35 * smoothstep(0.05, 0.0, abs(vCave.y - 0.94));', light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * gcLight(vCave, caveN) * 0.6;' }));
export function escalator(L, drop) {          // it goes down along +x from (0, 0, 0); the steps are drawn apart
  const k = new Kit(), a = Math.atan2(drop, L), len = Math.hypot(drop, L), g = new THREE.Matrix4().compose(new THREE.Vector3(L / 2, -drop / 2, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -a)), new THREE.Vector3(1, 1, 1));
  k.box(len, 0.5, 1.5, 0, -0.75, 0, '#39454a', { group: g, m: [0.4, 0.5, 0], shade: 0.4, b: 0.03 }); for (const s of [-1, 1]) { k.box(len, 0.62, 0.05, 0, -0.1, s * 0.68, '#425a5e', { group: g, m: [0.1, 0.4, 0.03], shade: 0.2, b: 0 }); k.box(len, 0.035, 0.03, 0, 0.0, s * 0.64, '#7dffc0', { group: g, m: [0.4, 0, 1.6], shade: 0, b: 0 }); k.box(len + 0.3, 0.08, 0.13, 0, 0.62, s * 0.68, '#0d0f10', { group: g, m: [0.3, 0, 0], b: 0.025, shade: 0 }); k.box(len, 0.1, 0.16, 0, -0.18, s * 0.7, '#8a9698', { group: g, m: [0.3, 0.8, 0], shade: 0 }); }
  k.box(2.4, 0.25, 1.5, -1.1, -0.3, 0, '#4f5b5e', { m: [0.4, 0.5, 0] }); return k.done();
}
export function step(w = 1.24) { const k = new Kit(); k.box(0.4, 0.2, w, 0, -0.2, 0, '#4a5558', { m: [0.4, 0.6, 0], shade: 0.3, b: 0 }); for (let i = 0; i < 7; i++) k.box(0.03, 0.012, w - 0.04, -0.17 + i * 0.056, 0, 0, '#8d999a', { m: [0.35, 0.7, 0], shade: 0, b: 0 }); k.box(0.02, 0.014, w, 0.195, 0, 0, '#d8b83a', { b: 0, shade: 0, m: [0.5, 0, 0.1] }); return k.done(); }

// ------------------------------------------------------------------ neon: letters drawn as bent tube, 1 high
const G = {
  A: [[[0, 0], [0.31, 1], [0.62, 0]], [[0.1, 0.34], [0.52, 0.34]]], C: [[[0.6, 0.8], [0.44, 0.98], [0.18, 0.98], [0.01, 0.78], [0.01, 0.22], [0.18, 0.02], [0.44, 0.02], [0.6, 0.2]]], D: [[[0.02, 0], [0.02, 1], [0.34, 1], [0.6, 0.76], [0.6, 0.24], [0.34, 0], [0.02, 0]]], E: [[[0.56, 1], [0.02, 1], [0.02, 0], [0.56, 0]], [[0.02, 0.52], [0.46, 0.52]]],
  G: [[[0.6, 0.8], [0.44, 0.98], [0.18, 0.98], [0.01, 0.78], [0.01, 0.22], [0.18, 0.02], [0.44, 0.02], [0.61, 0.2], [0.61, 0.47], [0.36, 0.47]]], I: [[[0.12, 0], [0.12, 1]]], L: [[[0.02, 1], [0.02, 0], [0.54, 0]]], N: [[[0.02, 0], [0.02, 1], [0.6, 0], [0.6, 1]]], O: [[[0.31, 1], [0.1, 0.92], [0.01, 0.7], [0.01, 0.3], [0.1, 0.08], [0.31, 0], [0.52, 0.08], [0.61, 0.3], [0.61, 0.7], [0.52, 0.92], [0.31, 1]]],
  R: [[[0.02, 0], [0.02, 1], [0.4, 1], [0.58, 0.88], [0.58, 0.62], [0.4, 0.5], [0.02, 0.5]], [[0.3, 0.5], [0.6, 0]]], S: [[[0.57, 0.82], [0.42, 0.98], [0.17, 0.98], [0.02, 0.84], [0.04, 0.64], [0.2, 0.53], [0.42, 0.46], [0.59, 0.34], [0.59, 0.14], [0.43, 0.02], [0.16, 0.02], [0.0, 0.18]]], T: [[[0.31, 0], [0.31, 1]], [[0, 1], [0.62, 1]]], U: [[[0.02, 1], [0.02, 0.24], [0.17, 0.02], [0.45, 0.02], [0.6, 0.24], [0.6, 1]]], P: [[[0.02, 0], [0.02, 1], [0.4, 1], [0.58, 0.88], [0.58, 0.6], [0.4, 0.48], [0.02, 0.48]]], Y: [[[0, 1], [0.31, 0.5], [0.62, 1]], [[0.31, 0.5], [0.31, 0]]], X: [[[0, 0], [0.6, 1]], [[0, 1], [0.6, 0]]],
  '>': [[[0.35, 1.5], [0.35, 0.05]], [[-0.15, 0.55], [0.35, 0], [0.85, 0.55]], [[-0.35, 0.35], [0.35, -0.4], [1.05, 0.35]]], ' ': [], '%': [[[0, 0], [0.6, 1]], [[0.12, 0.98], [0, 0.84], [0.12, 0.7], [0.24, 0.84], [0.12, 0.98]], [[0.48, 0.3], [0.36, 0.16], [0.48, 0.02], [0.6, 0.16], [0.48, 0.3]]], '9': [[[0.57, 0.6], [0.4, 0.46], [0.18, 0.46], [0.02, 0.62], [0.02, 0.82], [0.18, 0.98], [0.42, 0.98], [0.58, 0.82], [0.58, 0.4], [0.4, 0.02], [0.14, 0.02]]],
};
const width = c => c === 'I' ? 0.24 : c === ' ' ? 0.4 : 0.62;
/** lines of text as neon in a Kit: middle at the origin, facing +z, letters h high. Returns { geometry, w, h, cells: [{ x, y, w, h, i, c }] } */
export function neon(lines, h, { gap = 0.26, lead = 1.28, col = '#ff2a18', cols = null, r = 0.045, back = true } = {}) {
  const k = new Kit(), cells = []; let i = 0; const Hh = h * (1 + (lines.length - 1) * lead); let W = 0;
  lines.forEach((t, li) => { const w = [...t].reduce((a, c) => a + width(c) + gap, -gap) * h; W = Math.max(W, w); let x = -w / 2; const y = Hh / 2 - h - li * lead * h;
    for (const c of t) { for (const s of G[c] || []) { const g = curve(s, h);
      if (back) k.geo(new THREE.TubeGeometry(g, s.length * 5, h * 0.125, 6), '#2a1412', { at: [x, y, -h * 0.07], s: [1, 1, 0.45], m: [0.5, 0.3, 0.0], letter: i + 20, shade: 0.2 }); k.geo(new THREE.TubeGeometry(g, s.length * 7, h * r, 7), cols?.[li] || col, { at: [x, y, h * 0.05], m: [0.3, 0, 1], letter: i, shade: 0 }); }
      if (c !== ' ') { cells.push({ x: x + width(c) * h / 2, y: y + h / 2, w: width(c) * h, h, i, c }); i++; } x += (width(c) + gap) * h; } });
  return { geometry: k.done(), w: W, h: Hh, cells };
}
function curve(pts, h) { const q = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], p = pts[i - 1], n = pts[i + 1], V = (x, y) => new THREE.Vector3(x * h, y * h, 0); if (!p || !n) { q.push(V(...a)); continue; } const m = (o, t) => V(a[0] + (o[0] - a[0]) * t, a[1] + (o[1] - a[1]) * t), f = o => Math.min(0.4, 0.07 / Math.hypot(o[0] - a[0], o[1] - a[1])); q.push(m(p, f(p)), m(n, f(n))); } const path = new THREE.CurvePath(); for (let i = 1; i < q.length; i++) path.add(new THREE.LineCurve3(q[i - 1], q[i])); return path; }

// ------------------------------------------------------------------ the lettering sheets
const FONT = '"Barlow Condensed", Impact, "Arial Narrow", sans-serif';
function sheet(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); draw(g); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
const fit = (g, t, x, y, w, h) => { let s = h; g.font = `700 ${s}px ${FONT}`; const m = g.measureText(t).width; if (m > w) { s *= w / m; g.font = `700 ${s}px ${FONT}`; } g.fillText(t, x, y + s * 0.04); };
export function lettering() {      // red: the ink, green: its glow
  const WIDE = ['CUT RATE', 'LAST ORDERS', 'BARGAIN PIT', 'NO REFUNDS', 'PENNYWORTH', 'SHELF LIFE', 'THE RETURNS', 'DEAD STOCK', 'VANE & SON', 'PRICE DROP', 'EVERYTHING|MUST GO', '90% OFF', 'FINAL DAYS', 'ALL SALES|FINAL', 'WE ARE|CLOSING', 'LANE 13'], TALL = ['EVERY|THING|MUST|GO', 'LAST|DAY|EVER', '90%|OFF|YOU', 'FINAL|SALE', 'CLOSED|FOR|GOOD', 'BYE|BYE', 'NO|LIMIT|NO|EXIT', 'SOLD'];
  return sheet(1024, 1024, g => { g.textAlign = 'center'; g.textBaseline = 'middle';
    const put = (t, x, y, w, h, blur) => { const L = t.split('|'); g.shadowColor = '#0f0'; g.shadowBlur = blur; g.fillStyle = '#ff0'; g.globalCompositeOperation = 'lighter'; L.forEach((s, i) => fit(g, s, x + w / 2, y + h * (i + 0.5) / L.length, w * 0.88, h / L.length * (L.length > 1 ? 1.0 : 0.86))); g.shadowBlur = 0; g.globalCompositeOperation = 'source-over'; };
    WIDE.forEach((t, i) => put(t, (i % 4) * 256, Math.floor(i / 4) * 128, 256, 128, 14)); TALL.forEach((t, i) => put(t, i * 128 + 6, 530, 116, 420, 0)); g.strokeStyle = '#f00'; g.lineWidth = 3; for (let i = 0; i < 8; i++) g.strokeRect(i * 128 + 8, 522, 112, 492); });
}
export function floorPrint() {     // red: red paint, green: white paint. 0 the burst, 1 the ring, 2 the mat, 3 the arrow
  return sheet(1024, 1024, g => { g.textAlign = 'center'; g.textBaseline = 'middle'; const R = '#f00', W = '#0f0';
    const at = (i, f) => { g.save(); g.beginPath(); g.rect((i % 2) * 512, (1 - (i >> 1)) * 512, 512, 512); g.clip(); g.translate((i % 2) * 512 + 256, (1 - (i >> 1)) * 512 + 256); f(); g.restore(); };
    at(0, () => { g.fillStyle = R; g.beginPath(); for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2, q = k % 2 ? 205 : 248; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); g.strokeStyle = W; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 184, 0, 7); g.stroke(); g.fillStyle = W; fit(g, 'EVERYTHING', 0, -72, 316, 96); fit(g, 'MUST GO', 0, 34, 330, 140); fit(g, 'INCLUDING YOU', 0, 122, 220, 40); });
    at(1, () => { g.strokeStyle = R; g.lineWidth = 34; g.beginPath(); g.arc(0, 0, 226, 0, 7); g.stroke(); g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 192, 0, 7); g.stroke(); for (let k = 0; k < 4; k++) { g.save(); g.rotate(k * Math.PI / 2); g.fillStyle = R; g.beginPath(); g.moveTo(-26, -196); g.lineTo(26, -196); g.lineTo(0, -140); g.fill(); g.restore(); } g.fillStyle = W; fit(g, 'DOORBUSTER', 0, -24, 268, 100); g.fillStyle = R; fit(g, 'LIMIT ONE PER LIFE', 0, 44, 240, 44); });
    at(2, () => { g.fillStyle = R; g.fillRect(-244, -136, 488, 272); g.strokeStyle = W; g.lineWidth = 6; g.strokeRect(-228, -120, 456, 240); g.fillStyle = W; fit(g, 'THANK YOU', 0, -48, 400, 120); fit(g, 'FOR SHOPPING HERE', 0, 38, 400, 62); fit(g, 'WHILE YOU COULD', 0, 90, 260, 34); });
    at(3, () => { g.fillStyle = R; g.beginPath(); for (const [x, y] of [[-90, -240], [90, -240], [90, 20], [200, 20], [0, 240], [-200, 20], [-90, 20]]) g.lineTo(x, y); g.fill(); g.fillStyle = W; fit(g, '90%', 0, -90, 160, 110); fit(g, 'OFF', 0, 10, 150, 100); }); });
}
/** What the great sign looks like in the wax: red its glow, green which letter. */
export function signSheet(s) { return sheet(512, 256, g => { const X = x => (x / s.w + 0.5) * 512, Y = y => (0.5 - y / s.h) * 256, d = g.getImageData(0, 0, 512, 256); for (let j = 0; j < 256; j++) for (let i = 0; i < 512; i++) { let b = null, bd = 1e9; const x = (i / 512 - 0.5) * s.w, y = (0.5 - j / 256) * s.h; for (const c of s.cells) { const q = Math.max(Math.abs(x - c.x) - c.w / 2, Math.abs(y - c.y) - c.h / 2); if (q < bd) { bd = q; b = c; } } let m = 1e9; for (const st of G[b.c]) for (let k = 1; k < st.length; k++) { const ax = b.x - b.w / 2 + st[k - 1][0] * b.h, ay = b.y - b.h / 2 + st[k - 1][1] * b.h, ex = b.x - b.w / 2 + st[k][0] * b.h - ax, ey = b.y - b.h / 2 + st[k][1] * b.h - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey))); m = Math.min(m, Math.hypot(x - ax - ex * t, y - ay - ey * t)); } const o = (j * 512 + i) * 4; d.data[o] = 255 * Math.min(1, Math.exp(-m * m * 14) + 0.25 * Math.exp(-m * 2.2)); d.data[o + 1] = Math.round((b.i + 0.5) * 16); d.data[o + 3] = 255; } g.putImageData(d, 0, 0); }); }

/** name -> (ctx) => parts, for the tables of js/dungeons/grand_closing.js */
export const MODELS = {
  gondola: ctx => [{ geometry: ctx.keep(shelving(2.75, true)), material: ctx.gcTall ||= material(ctx, { key: 'tall', tall: 0.6, stick: 0.8, surface: 'srfw_plaster' }) }],
  wallshelf: ctx => [{ geometry: ctx.keep(shelving(3.2, false)), material: ctx.gcWall ||= material(ctx, { key: 'wall', wall: true, stick: 1.0, surface: 'srfw_plaster' }) }],
  checkout: ctx => [{ geometry: ctx.keep(checkout()), material: material(ctx, { key: 'lane', surface: 'srfw_plaster', stick: 0.4, glow: 'if (vCave.y > 2.0) { float q = caveNoise(vec2(uTimeC * 6.0 + vSeed * 50.0, vSeed * 9.0)); gl *= vSeed > 0.35 ? step(0.38, q) * (0.7 + 0.3 * q) : 0.03; } else if (gl > 5.0) gl *= smoothstep(6.0, 3.0, distance(vCave.xz, uHero.xy)) * (0.7 + 0.3 * sin(uTimeC * 30.0)) + 0.05;' }) }],
  cart: ctx => [{ geometry: ctx.keep(cart(false)), material: ctx.gcMain ||= material(ctx, { key: 'main' }) }],
  cart_down: ctx => [{ geometry: ctx.keep(cart(true)), material: ctx.gcMain ||= material(ctx, { key: 'main' }), cast: false }],
  heap: ctx => [{ geometry: ctx.keep(heap()), material: ctx.gcMain ||= material(ctx, { key: 'main' }) }],
  bin: ctx => [{ geometry: ctx.keep(bin()), material: ctx.gcMain ||= material(ctx, { key: 'main' }) }],
  aboard: ctx => [{ geometry: ctx.keep(aboard()), material: ctx.gcMain ||= material(ctx, { key: 'main' }), cast: false }],
  planter: ctx => [{ geometry: ctx.keep(planter()), material: ctx.gcMain ||= material(ctx, { key: 'main' }) }],
  spill: ctx => [{ geometry: ctx.keep(spill()), material: ctx.gcMain ||= material(ctx, { key: 'main' }), cast: false }],
  pallet: ctx => [{ geometry: ctx.keep(pallet()), material: ctx.gcBox ||= material(ctx, { key: 'box', stick: 0.7, surface: 'srfw_paper' }) }],
  boxes: ctx => [{ geometry: ctx.keep(boxesG()), material: ctx.gcBox ||= material(ctx, { key: 'box', stick: 0.7, surface: 'srfw_paper' }), cast: false }],
  fountain: ctx => [{ geometry: ctx.keep(fountain()), material: ctx.gcStone ||= material(ctx, { key: 'stone', stick: 0.35, surface: 'srfw_stone_smooth' }) }],
  mannequin_a: ctx => [{ geometry: ctx.keep(mannequin('a')), material: ctx.gcMain ||= material(ctx, { key: 'main' }) }],
  mannequin_b: ctx => [{ geometry: ctx.keep(mannequin('b')), material: ctx.gcMain ||= material(ctx, { key: 'main' }) }],
  mannequin_c: ctx => [{ geometry: ctx.keep(mannequin('c')), material: ctx.gcMain ||= material(ctx, { key: 'main' }) }],
  lamp: ctx => { const k = new Kit(); k.box(1.3, 0.1, 0.07, 0, 2.85, -0.14, '#8d9894', { m: [0.5, 0.2, 0] }); k.geo(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 8), '#ffffff', { at: [0, 2.9, -0.06], rot: [0, 0, Math.PI / 2], m: [0.4, 0, 1], shade: 0, letter: 1 }); return [{ geometry: ctx.keep(k.done()), material: material(ctx, { key: 'lamp', wall: true, hole: false, glow: 'if (vL > 0.5) { gl = 2.4 * (0.9 + 0.1 * sin(uTimeC * 41.0 + vSeed * 90.0)); }' }), cast: false }]; },
  _leftovers: leftovers, _mannequin: mannequin,
};
