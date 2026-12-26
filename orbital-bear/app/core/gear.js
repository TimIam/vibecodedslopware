// Dress-up: hats, face pieces and body gear, all modelled here from geometry. An avatar says where
// its head, eyes, mouth and chest are (`fit`), and every piece goes on by itself.
//   fit.hat   { at, s, lift, clear, up, dome }  hats are modelled for a head one unit wide; lift = how far a helmet raises them;
//     clear = balls [x, y, z, r] no hat may cut into (the eyes): each hat sits just high enough to miss them; up = { hat: extra height }; dome = how far the head comes up through the dish's headband
//   fit.eye, fit.mouth, fit.faceS, fit.strap (points round the head), fit.neck, fit.neckS, fit.chest, fit.back, fit.bodyS
import * as THREE from 'three';
import { SLOTS } from './gear-list.js';
import { createSpring } from './animate.js';
import { clamp } from './state.js';
import { vec, mat, put, ball, rod, surface, sweep, picture } from './toy.js';

const TAU = Math.PI * 2, wave = (x) => Math.exp(-x * x), DOUBLE = { side: THREE.DoubleSide };
const once = (f) => { let v; return () => (v ??= f()); };
const M = () => ({
  brass: once(() => mat(0xd9a441, 0.28, 1)), steel: once(() => mat(0xc3ccd2, 0.3, 1)), dark: once(() => mat(0x23272b, 0.6)), leather: once(() => mat(0x4a2a17, 0.55)), red: once(() => mat(0xc4372c, 0.6)), cream: once(() => mat(0xf0e6cf, 0.6)),
});

// felt: a fine speckle so big plain surfaces do not look like plastic
const felt = (hex, repeat = [6, 3]) => { const t = picture(256, 256, (c) => { c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, 256, 256); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 9000; i++) { const g = 205 + rnd() * 50 | 0; c.fillStyle = `rgba(${g},${g},${g},.55)`; c.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 3, 1); } }, { repeat }); return mat(hex, 0.96, 0, { map: t, ...DOUBLE }); };

// One recipe, three hats: a brim that can curl at the sides and dip in front, and a crown with a crease.
function western(g, { color, brim = 0.42, curl = 0.2, dip = 0.07, high = 0.52, taper = 0.8, crease = 0.13, pinch = 0.08, floppy = 0, band, edge }) {
  const cloth = felt(color), W = 0.5, D = 0.56;
  const brimAt = (a, t) => { const x = Math.cos(a), z = Math.sin(a), out = 1 + t * brim / 0.5 * (1 + 0.12 * Math.abs(z)), up = curl * Math.pow(Math.abs(x), 2.2) * t * t * 1.4 - dip * Math.pow(Math.abs(z), 2) * t + floppy * t * (0.5 * Math.sin(a * 3 + 1) + 0.4 * Math.sin(a * 5)); return [x * W * out * (1 - 0.12 * curl * t * Math.abs(x)), up, z * D * out]; };
  put(g, surface((u, t) => brimAt(-u * TAU, t), 96, 14), cloth);
  put(g, sweep(Array.from({ length: 64 }, (_, i) => vec(...brimAt(i / 64 * TAU, 1))), 0.014, 128, 8, true), edge || cloth);
  put(g, surface((u, t) => {
    const a = -u * TAU, side = Math.min(1, t / 0.62), cap = Math.max(0, (t - 0.62) / 0.38), k = (1 - (1 - taper) * side ** 1.5) * Math.cos(cap * Math.PI / 2) ** 0.8;
    let x = Math.cos(a) * W * k, z = Math.sin(a) * D * k; const h = side * high + Math.sin(cap * Math.PI / 2) * 0.07, top = side ** 4;
    const nip = pinch * top * wave((Math.abs(x) - 0.2) / 0.1) * wave((z - 0.34) / 0.2); // the two thumb dents in front
    return [x * (1 - nip * 2.2), h - crease * top * wave(x / 0.13) - nip + 0.05 * top * z, z];
  }, 96, 48), cloth);
  if (band) put(g, surface((u, t) => { const a = -u * TAU, y = 0.015 + t * 0.085, k = (1 - (1 - taper) * (y / high) ** 1.5) * 1.025; return [Math.cos(a) * W * k, y, Math.sin(a) * D * k]; }, 72, 2), band);
  return { W, D, cloth };
}

const BUILD = {
  drover(g, m) { western(g, { color: 0x9a6a3c, band: m.leather() }); const b = put(g, new THREE.TorusGeometry(0.036, 0.009, 10, 24), m.brass(), 0, 0.06, 0.585); b.scale.x = 1.25;
    const f = new THREE.Group(); f.position.set(-0.5, 0.05, 0.1); f.rotation.set(-0.15, 1.25, 0.3); g.add(f); rod(f, vec(0, 0, 0), vec(0, 0.42, 0), 0.006, m.cream()); // a feather in the band
    const vane = mat(0x3c7f8c, 0.8, 0, DOUBLE); for (const s of [-1, 1]) put(f, surface((u, t) => [0.012 * u * s, 0.08 + t * 0.38 - u * 0.06, s * u * 0.06 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) ** 0.7], 4, 20), vane); },
  outlaw(g, m) { western(g, { color: 0x2b2725, brim: 0.46, curl: 0.05, dip: 0.07, high: 0.44, taper: 0.92, crease: 0.07, pinch: 0.02, band: m.red(), edge: m.leather() });
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + Math.PI / 2, c = put(g, new THREE.CylinderGeometry(0.03, 0.036, 0.014, 20), m.steel(), Math.cos(a) * 0.512, 0.065, Math.sin(a) * 0.573); c.quaternion.setFromUnitVectors(vec(0, 1, 0), vec(Math.cos(a) / 0.5, 0, Math.sin(a) / 0.56).normalize()); } },
  prospector(g, m) { western(g, { color: 0xb8a06e, brim: 0.36, curl: 0.02, dip: -0.2, high: 0.44, taper: 0.7, crease: -0.05, pinch: 0, floppy: 0.05, band: m.dark() }); // the front is folded up, and patched
    const p = put(g, surface((u, t) => { const x = (u - 0.5) * 0.2, y = 0.2 + t * 0.17; return [x + 0.16, y, 0.575 * Math.sqrt(Math.max(0, 1 - ((x + 0.16) / 0.5) ** 2)) * (1 - 0.3 * (y / 0.44) ** 1.5) + 0.012]; }, 10, 8), mat(0x7a4a6b, 0.95, 0, DOUBLE)); p.rotation.z = 0.03; },
  propeller(g, m, tick) {
    const colors = [0x2f7f86, 0xf0e6cf, 0xe0673c].map((c) => mat(c, 0.75, 0, DOUBLE));
    for (let i = 0; i < 6; i++) put(g, surface((u, t) => { const a = -(i + u) / 6 * TAU, e = t * Math.PI / 2, seam = 1 + 0.012 * Math.sin(u * Math.PI); return [Math.cos(a) * 0.53 * Math.cos(e) * seam, Math.sin(e) * 0.42 * seam, Math.sin(a) * 0.58 * Math.cos(e) * seam]; }, 14, 18), colors[i % 3]);
    put(g, surface((u, t) => { const a = Math.PI * (0.12 + 0.76 * u), k = 1 + t * 0.62 * Math.sin((u * 0.86 + 0.07) * Math.PI); return [Math.cos(a) * 0.53 * k, 0.02 - t * 0.07, Math.sin(a) * 0.58 * k]; }, 40, 8), colors[0]);
    rod(g, vec(0, 0.4, 0), vec(0, 0.56, 0), 0.02, m.steel()); const spin = new THREE.Group(); spin.position.y = 0.56; g.add(spin); g.userData.spin = spin; // a Santa hat up here goes round with it
    ball(spin, 0.045, m.red(), 0, 0.01, 0);
    for (const s of [-1, 1]) { const blade = put(spin, new THREE.SphereGeometry(1, 24, 12), s > 0 ? colors[2] : m.cream(), s * 0.19, 0, 0); blade.scale.set(0.18, 0.012, 0.06); blade.rotation.x = s * 0.45; }
    let speed = 0; tick.push((p) => { speed += ((1.5 + 26 * p.mouth + 8 * p.mix) - speed) * (1 - Math.exp(-p.dt * 3)); spin.rotation.y += speed * p.dt; }); }, // he talks, it spins
  nosecone(g, m) {
    const paint = mat(0xf0e6cf, 0.42, 0.1), stripe = mat(0x2f7f86, 0.42, 0.1), shape = (t) => 0.53 * Math.sqrt(Math.max(0, 1 - t ** 1.9));
    const part = (a, b, mt) => put(g, surface((u, t) => { const y = a + t * (b - a), th = -u * TAU; return [Math.cos(th) * shape(y), y * 1.02, Math.sin(th) * shape(y) * 1.08]; }, 64, 24), mt); part(0, 0.3, paint); part(0.3, 0.44, stripe); part(0.44, 0.8, paint); part(0.8, 1, m.red());
    const lip = put(g, new THREE.TorusGeometry(0.535, 0.026, 12, 72), m.steel()); lip.rotation.x = Math.PI / 2; lip.scale.y = 1.08; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; ball(g, 0.014, m.steel(), Math.cos(a) * 0.528, 0.09, Math.sin(a) * 0.57); }
    for (const s of [-1, 1]) { const f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(0.3, -0.08); f.quadraticCurveTo(0.26, 0.12, -0.03, 0.34); const fin = put(g, new THREE.ExtrudeGeometry(f, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01 }), stripe, s * 0.5, 0.03, s * -0.015); fin.rotation.y = s < 0 ? Math.PI : 0; }
    const tape = mat(0x9aa2a6, 0.5, 0.2, DOUBLE); for (const r of [0.5, -0.5]) { const t = put(g, new THREE.PlaneGeometry(0.22, 0.055), tape, 0.17, 0.62, 0.428); t.rotation.set(-0.5, 0.42, r, 'YXZ'); } }, // it was never going to hold without tape
  dish(g, m, tick, fit) { const dome = fit.hat.dome ?? 0;
    const band = put(g, new THREE.TorusGeometry(0.52, 0.035, 12, 72), m.dark(), 0, 0.03, 0); band.rotation.x = Math.PI / 2; band.scale.y = 1.1; put(g, new THREE.CylinderGeometry(0.16, 0.24, 0.12, 32), m.steel(), 0, 0.09 + dome, 0); for (const a of [0, Math.PI / 2]) { const s = put(g, new THREE.TorusGeometry(0.52, 0.02, 10, 48, Math.PI), m.dark(), 0, 0.03, 0); s.rotation.y = a; s.scale.set(a ? 1.1 : 1, 0.16 + dome / 0.52, 1); }
    const turn = new THREE.Group(), tip = new THREE.Group(); turn.position.y = 0.15 + dome; tip.position.y = 0.2; g.add(turn); turn.add(tip); rod(turn, vec(0, 0, 0), vec(0, 0.2, 0), 0.03, m.steel());
    const bowl = put(tip, surface((u, t) => { const a = -u * TAU, r = t * 0.4; return [Math.cos(a) * r, Math.sin(a) * r, r * r * 0.95]; }, 56, 14), mat(0xf0e6cf, 0.5, 0.05, DOUBLE)); const rim = put(tip, new THREE.TorusGeometry(0.4, 0.014, 10, 64), mat(0xe0673c, 0.5), 0, 0, 0.152);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; rod(tip, vec(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.13), vec(0, 0, 0.36), 0.008, m.steel()); } const lamp = new THREE.MeshBasicMaterial({ color: 0xff5a3c }); ball(tip, 0.035, lamp, 0, 0, 0.37); tip.rotation.x = -0.55;
    tick.push((p) => { turn.rotation.y = 0.75 * Math.sin(p.t * 0.5) + p.yaw * 0.4; lamp.color.setHex(p.t % 1.2 < 0.6 ? 0xff5a3c : 0x5a1c12); }); },

  mustache(g, m, tick) { const hair = mat(0x5b3018, 0.75); const sides = [-1, 1].map((s) => { const w = new THREE.Group(); g.add(w); put(w, sweep([vec(0, 0.01, 0), vec(s * 0.1, -0.012, 0.012), vec(s * 0.2, -0.035, 0), vec(s * 0.3, 0, -0.02), vec(s * 0.325, 0.065, -0.025), vec(s * 0.28, 0.085, -0.02)], (t) => 0.004 + 0.05 * Math.sin(Math.PI * Math.min(1, t * 0.78 + 0.2)) ** 1.2 * (1 - t) ** 0.35, 48, 14), hair); return w; }); tick.push((p) => sides.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.22 * p.smile - 0.2 * p.frown + 0.1 * p.mouth * Math.sin(p.t * 22)); })); },
  wheat(g, m, tick) { const straw = mat(0xe2bb58, 0.7), s = new THREE.Group(); s.position.set(-0.12, 0, 0); g.add(s); put(s, sweep([vec(0, 0, -0.02), vec(-0.16, 0.0, 0.09), vec(-0.34, -0.05, 0.13), vec(-0.48, -0.13, 0.14)], 0.01, 24, 8), straw);
    for (let i = 0; i < 9; i++) { const t = i / 9, k = put(s, new THREE.SphereGeometry(1, 12, 10), straw, -0.42 - t * 0.15 + (i % 2 ? 0.014 : -0.014), -0.09 - t * 0.11 + (i % 2 ? 0.02 : -0.02), 0.14); k.scale.set(0.036, 0.015, 0.018); k.rotation.z = 0.65 + (i % 2 ? -0.45 : 0.45); }
    tick.push((p) => { s.rotation.z = 0.06 * Math.sin(p.t * 1.3) + p.mouth * 0.35 * Math.sin(p.t * 11) - 0.2 * p.smile; }); },
  eyepatch(g, m, tick, fit) { const e = new THREE.Vector3(...fit.eye), patch = put(g, new THREE.SphereGeometry(1, 32, 18, 0, TAU, 0, Math.PI / 2), m.dark()); patch.position.copy(e); patch.rotation.x = Math.PI / 2; const r = fit.eyeR * 1.25; patch.scale.set(r, r * (fit.eyeBulge ?? 0.25), r); put(g, sweep(fit.strap.map((p) => vec(...p)), 0.014 * fit.faceS, 90, 8), m.dark()); const s = put(g, new THREE.TorusGeometry(r * 0.86, 0.006, 8, 40), m.leather()); s.position.copy(e); s.position.z += 0.012 + r * (fit.eyeBulge ?? 0.25) * 0.5; },
  monocle(g, m, tick, fit) { const r = fit.eyeR * 1.18, [x, y, z] = fit.eye, ring = put(g, new THREE.TorusGeometry(r, 0.02 * fit.faceS, 14, 56), m.brass(), -x, y, z + (fit.eyeFront ?? 0.03)), turn = ring.rotation.y = fit.eyeTurn ?? 0, deep = fit.eyeDeep, dome = deep && Math.hypot(r, deep), side = ring.position.z - r * Math.sin(turn), out = -x + r * Math.cos(turn); const lens = new THREE.Mesh(deep ? new THREE.SphereGeometry(dome, 40, 12, 0, TAU, 0, Math.atan2(r, deep)).rotateX(Math.PI / 2).translate(0, 0, -deep) : new THREE.CircleGeometry(r, 40), // a round eye gets a round glass, so it never comes through it
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, roughness: 0.03, depthWrite: false })); ring.add(lens); const edge = fit.edge; put(g, sweep([vec(out, y, side), vec(out + 0.05, y - 0.14, side + 0.01), vec((edge[0] + out) / 2, y - 0.24, (edge[2] + side) / 2 + 0.05), vec(...edge)], 0.008 * fit.faceS, 40, 8), m.brass()); },

  bandana(g, m, tick, fit) { const dots = picture(256, 256, (c) => { c.fillStyle = '#b92f26'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#f5ead6'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.beginPath(); c.arc(x * 64 + (y % 2 ? 48 : 16), y * 64 + 32, 8, 0, TAU); c.fill(); } }, { repeat: [2, 1] }), cloth = mat(0xffffff, 0.92, 0, { map: dots, ...DOUBLE }), at = new THREE.Group(); at.position.set(...fit.neck); at.scale.setScalar(fit.neckS); g.add(at);
    const [w, d] = fit.neckHalf; const roll = put(at, sweep(Array.from({ length: 40 }, (_, i) => { const a = i / 40 * TAU; return vec(Math.cos(a) * w, 0.02 * Math.sin(a * 5) - 0.03 * Math.sin(a), Math.sin(a) * d); }), (t) => 0.055 + 0.008 * Math.sin(t * TAU * 9), 120, 12, true), cloth);
    const flap = new THREE.Group(); flap.position.set(0, -0.03, d); at.add(flap); put(flap, surface((u, t) => { const x = (u - 0.5) * 2 * w * 0.95 * (1 - t); return [x, -t * 0.34, 0.055 - 0.5 * d * (x / w) ** 2 + 0.02 * Math.cos(x * 22) * (1 - t * 0.4)]; }, 40, 16), cloth); tick.push((p) => { flap.rotation.x = -0.05 - 0.04 * p.breath * 0.4 - p.body.bob; flap.rotation.z = p.body.roll * 0.8 + p.ears[0].x * 3; }); },
  badge(g, m, tick, fit) { const s = new THREE.Shape(), tips = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? 0.05 : 0.105; if (!(i % 2)) tips.push([Math.cos(a) * r, Math.sin(a) * r]); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const b = new THREE.Group(); b.position.set(...fit.badge); b.rotation.set(0, fit.badgeTurn || 0, 0.12); b.scale.setScalar(fit.bodyS); g.add(b); put(b, new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 3 }), m.brass()); for (const [x, y] of tips) ball(b, 0.02, m.brass(), x, y, 0.014); const c = put(b, new THREE.TorusGeometry(0.036, 0.005, 8, 32), m.leather(), 0, 0, 0.027); },
  poncho(g, m, tick, fit) { const weave = picture(1024, 512, (c, w, h) => { const rows = [['#2c5560', 60], ['#f0e0bd', 18], ['#c8553a', 54], ['#f0e0bd', 12], ['#2c5560', 90], ['#e2a94a', 40], ['#f0e0bd', 14], ['#7a3b2c', 90], ['#e2a94a', 20], ['#2c5560', 114]]; let y = 0; for (const [col, k] of rows) { c.fillStyle = col; c.fillRect(0, y, w, k); y += k; } c.fillStyle = '#f0e0bd'; for (let x = 0; x < w; x += 64) { c.beginPath(); c.moveTo(x, 344); c.lineTo(x + 32, 306); c.lineTo(x + 64, 344); c.lineTo(x + 32, 382); c.fill(); } c.globalAlpha = 0.09; c.fillStyle = '#000'; for (let i = 0; i < h; i += 4) c.fillRect(0, i, w, 1); for (let i = 0; i < w; i += 5) c.fillRect(i, 0, 1, h); }); weave.flipY = false;
    const [w, d] = fit.neckHalf, S = fit.poncho; put(g, surface((u, t) => { const a = -u * TAU + Math.PI / 2, x = Math.cos(a), z = Math.sin(a), e = Math.sin(Math.min(1, t * 1.15) * Math.PI / 2), folds = 1 + 0.05 * t * Math.sin(a * 11), drop = S.drop * (0.72 + 0.38 * Math.abs(z) ** 1.5); return [fit.neck[0] + x * (w * fit.neckS * 0.85 + (S.w - w * fit.neckS * 0.85) * e) * folds, fit.neck[1] + 0.02 - drop * t ** 1.7, fit.neck[2] + z * (d * fit.neckS * 0.85 + (S.d - d * fit.neckS * 0.85) * e) * folds]; }, 132, 30), mat(0xffffff, 0.95, 0, { map: weave, ...DOUBLE })); },
  jetpack(g, m, tick, fit) { const b = new THREE.Group(); b.position.set(...fit.back); b.scale.setScalar(fit.bodyS); g.add(b); const label = picture(512, 256, (c) => { c.fillStyle = '#e0673c'; c.fillRect(0, 0, 512, 256); c.fillStyle = '#f0e6cf'; c.fillRect(0, 96, 512, 70); c.fillStyle = '#1f4a50'; c.font = '900 56px system-ui, "Segoe UI", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FIZZ', 128, 133); c.fillText('FIZZ', 384, 133); }), can = mat(0xffffff, 0.35, 0.35, { map: label }), glow = new THREE.MeshBasicMaterial({ color: 0xffb648, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), core = new THREE.MeshBasicMaterial({ color: 0xfff3c4 }), X = fit.packX / fit.bodyS;
    const jets = [-1, 1].map((s) => { const c = put(b, new THREE.CylinderGeometry(0.15, 0.15, 0.42, 40, 1, true), can, s * X, 0, 0); c.rotation.y = s * 0.4 + Math.PI / 2; for (const y of [-1, 1]) { put(b, new THREE.CylinderGeometry(y > 0 ? 0.12 : 0.15, y > 0 ? 0.15 : 0.12, 0.04, 40), m.steel(), s * X, y * 0.23, 0); } put(b, new THREE.SphereGeometry(0.12, 32, 14, 0, TAU, 0, Math.PI / 2), m.red(), s * X, 0.25, 0); put(b, new THREE.CylinderGeometry(0.06, 0.1, 0.1, 28, 1, true), mat(0x3a4147, 0.4, 0.8, DOUBLE), s * X, -0.3, 0);
      const f = new THREE.Group(); f.position.set(s * X, -0.34, 0); b.add(f); const cone = (r, l, mt) => { const o = new THREE.Mesh(new THREE.ConeGeometry(r, l, 24, 1, true).rotateX(Math.PI).translate(0, -l / 2, 0), mt); f.add(o); }; cone(0.09, 0.3, glow); cone(0.045, 0.18, core); return f; });
    rod(b, vec(-X, 0.05, -0.02), vec(X, 0.05, -0.02), 0.035, m.steel()); for (const s of [-1, 1]) put(g, sweep(fit.harness.map(([x, y, z]) => vec(x * s, y, z)), 0.022 * fit.bodyS, 40, 8), m.leather());
    tick.push((p) => { const on = 0.12 + 1.1 * p.mouth + 0.7 * (p.reaction === 'happy' ? p.mix : 0); jets.forEach((f, i) => { const k = on * (0.85 + 0.15 * Math.sin(p.t * 47 + i * 2) + 0.1 * Math.sin(p.t * 83 + i)); f.scale.set(0.6 + 0.4 * Math.min(1, on), k, 0.6 + 0.4 * Math.min(1, on)); }); }); },
};

// for each hat, how high a Santa hat sits on it and how wide it is there, in hat widths
const CROWNS = { drover: [0.43, 0.36], outlaw: [0.38, 0.4], prospector: [0.36, 0.33], propeller: [0.63, 0.24], nosecone: [0.86, 0.2], dish: [0.70, 0.26] };
export function createGear({ head, body, fit }) {
  const m = M(), spots = { hat: new THREE.Group(), prop: new THREE.Group(), wear: new THREE.Group() }; head.add(spots.hat, spots.prop); body.add(spots.wear);
  spots.hat.scale.set(...fit.hat.s);
  const domeOn = () => (SLOTS[0].items[slots[0].on - 1]?.[0] === 'dish' ? fit.hat.dome ?? 0 : 0);
  // how much higher than usual a hat has to sit so that no part of it cuts into the eyes, however it rocks
  function seat(g, id) {
    let up = 0; const q = new THREE.Vector3(), into = new THREE.Matrix4(), rock = new THREE.Matrix4(), size = new THREE.Matrix4().makeScale(...fit.hat.s); g.position.y = 0; g.scale.setScalar(1); g.updateMatrixWorld(true); const home = g.matrixWorld.clone().invert();
    if (fit.hat.clear) g.traverse((o) => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (const tilt of [0.02, 0.07, 0.12]) { into.copy(rock.makeRotationX(tilt)).multiply(size).multiply(home).multiply(o.matrixWorld);
      for (let i = 0; i < a.count; i++) { q.fromBufferAttribute(a, i).applyMatrix4(into); for (const [x, y, z, r] of fit.hat.clear) { const d = r * r - (q.x + fit.hat.at[0] - x) ** 2 - (q.z + fit.hat.at[2] - z) ** 2; if (d > 0) up = Math.max(up, y + Math.sqrt(d) - q.y - fit.hat.at[1]); } } } });
    return up + (fit.hat.up?.[id] ?? 0);
  }
  const slots = SLOTS.map((s) => ({ ...s, spot: spots[s.id], built: [], on: 0, spring: createSpring(210, 17), grown: 0 }));
  function build(s, n) { const g = new THREE.Group(), tick = [], id = s.items[n - 1][0]; if (id === 'mustache' || id === 'wheat') { g.position.set(...(id === 'wheat' ? fit.mouth : fit.lip)); g.scale.setScalar(fit.faceS); } BUILD[id](g, m, tick, fit); s.spot.add(g); return { g, tick, up: s.id === 'hat' ? seat(g, id) : 0 }; }
  return { hat: spots.hat,
    // how tall the hat now stands above the top of the head, so the camera can make room
    get tall() { const s = slots[0]; return s.on ? [0, 0.62, 0.55, 0.52, 0.64, 1.06, 0.82][s.on] * fit.hat.s[1] + domeOn() * fit.hat.s[1] + (s.built[s.on]?.up ?? 0) : 0; },
    // the top of whatever hat is on, in head space, for a Santa hat to sit on; null when bareheaded
    get crown() { const s = slots[0], c = s.on && CROWNS[SLOTS[0].items[s.on - 1][0]]; if (!c) return null; const at = spots.hat.position; return { x: at.x, y: at.y + (c[0] + domeOn()) * fit.hat.s[1], half: c[1] * fit.hat.s[0], turn: s.built[s.on]?.g.userData.spin?.rotation.y || 0 }; },
    // and the shape of that hat, for the same reason a head has one (see santa.js); null for the propeller and the dish, where it sits on something thin
    get block() { const s = slots[0], id = s.on && SLOTS[0].items[s.on - 1][0], top = id && { drover: 0.46, outlaw: 0.41, prospector: 0.41, nosecone: 1 }[id]; if (!top) return null; const at = spots.hat.position, [a, b, c] = fit.hat.s; return { at: [at.x, at.y, at.z], size: [0.47 * a, top * b, 0.52 * c] }; },
    update(p, helmet = 0) {
      for (const s of slots) {
        const want = clamp(Math.round(p[s.id]) || 0, 0, s.items.length);
        if (want !== s.on) { if (s.built[s.on]) s.built[s.on].g.visible = false; s.on = want; s.grown = 0; s.spring = createSpring(210, 17); if (want) (s.built[want] ??= build(s, want)).g.visible = true; }
        const b = s.built[s.on]; if (!b) continue; s.grown = s.spring(1, p.dt); // pops on, and lands with a bounce
        if (s.id === 'hat') { b.g.position.y = (1 - s.grown) * 0.5; b.g.scale.setScalar(Math.max(0.01, 0.6 + 0.4 * s.grown)); } else if (s.id === 'prop') b.g.visible = s.grown > 0.3;
        for (const f of b.tick) f(p);
      }
      const nod = p.ears[0].y * 1.6, sway = p.ears[0].x * 2, tip = Math.abs(Math.sin(nod)) * 0.6 * fit.hat.s[2] + Math.abs(Math.sin(sway)) * 0.55 * fit.hat.s[0]; // it rocks on its edge, not through his head
      spots.hat.position.set(fit.hat.at[0], fit.hat.at[1] + (slots[0].built[slots[0].on]?.up ?? 0) * (1 - helmet) + fit.hat.lift * helmet + tip + p.squash * 0.6 + Math.max(0, p.pop) * 0.9, fit.hat.at[2]); // a shout lifts his hat
      spots.hat.rotation.set((fit.hat.tilt ?? 0.07) + nod, 0, (fit.hat.lean ?? 0.05) * (1 - helmet) + sway);
    },
  };
}
