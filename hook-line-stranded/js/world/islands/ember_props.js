// Ember Atoll: things people made. The charter pier with its weigh-in gantry, Captain Rua's shack under an upturned
// hull, and the carved tide stones.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, noise2, fbm } from '../../core/util.js';
import { Batch, matrix, timber, pole, between, dist, tube, sag, lathe, coil, fishBoard, textBoard } from './ember_kit.js';
import { groundHeight } from './ember_terrain.js';
import { createVendor } from '../../characters/vendors.js';
import { createFish } from '../../fish/fish.js';
import { createBoat } from '../../sea/boats.js';

const FONT = '"Rockwell","Roboto Slab","Georgia",serif';
const paint = c => ['painted', { tint: c }];
const WOOD = 'old_wood', TAR = 0x6a5a50, PALE = 0xd8cdbd;
const tide = (x, y) => lerp(1, 0.42, smooth(1.0, 0.1, y)) * (0.92 + noise2(x * 9, y * 5) * 0.16);
const tideCol = (y) => y;

// a lit chimney: a hot teardrop of flame low in smoky glass, not a light bulb. The glow is worked out from the view.
function lampGlass() {
  const m = new THREE.MeshStandardMaterial({ color: 0x2a1c10, roughness: 0.12, vertexColors: true });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLamp;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvLamp=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLamp;').replace('#include <emissivemap_fragment>', `
  { float y=vLamp.y/.075, f=abs(dot(normalize(vViewPosition),normal)); float side=sqrt(max(0.,1.-f*f)); // 0 in the middle of the glass, 1 at its edge
    float wide=.42*smoothstep(-.95,-.45,y)*(1.-smoothstep(-.45,.62,y)); float flame=1.-smoothstep(wide*.55,wide+.04,side); flame*=step(.001,wide);
    float halo=exp(-side*side*2.2)*exp(-(y+.2)*(y+.2)*1.3); totalEmissiveRadiance+=vec3(1.,.36,.085)*(.55+halo*2.4)+vec3(9.,5.2,1.9)*flame; }`);
  }; m.customProgramCacheKey = () => 'ember-lamp'; return m;
}
export function lantern(b, glass, x, y, z, s = 1) { // storm lantern hanging from its bail at y
  const at = (geo, mat, dy, o = {}) => b.add(geo, mat, { p: [x, y - dy * s, z], s, vary: 0.1, ...o });
  at(new THREE.TorusGeometry(0.075, 0.006, 5, 16, Math.PI), 'iron', 0.09); at(lathe([[0, 0.05], [0.03, 0.05], [0.035, 0.02], [0.085, -0.005], [0.09, -0.02], [0.05, -0.02]], 16), 'copper', 0.14);
  at(lathe([[0.045, 0.075], [0.062, 0.04], [0.066, 0], [0.058, -0.05], [0.045, -0.075]], 16), glass, 0.235, { cast: false });
  at(lathe([[0.05, 0.03], [0.085, 0.02], [0.09, -0.03], [0.075, -0.05], [0, -0.05]], 16), 'copper', 0.335);
  for (let k = 0; k < 4; k++) at(new THREE.CylinderGeometry(0.004, 0.004, 0.17, 5), 'iron', 0.235, { m: matrix({ p: [x + Math.cos(k * 1.571 + 0.78) * 0.078 * s, y - 0.235 * s, z + Math.sin(k * 1.571 + 0.78) * 0.078 * s], s }) });
}
export function barrel(b, x, y, z, { s = 1, color = 0xffffff, ry = 0, tip = 0 } = {}) {
  const base = matrix({ p: [x, y, z], r: [tip, ry, 0], s }), H = 0.86, R = t => 0.27 + 0.065 * (1 - (t * 2 - 1) ** 2);
  for (let k = 0; k < 16; k++) { // staves
    const a0 = k / 16 * 6.283 + 0.015, a1 = (k + 1) / 16 * 6.283 - 0.015, pos = [], uv = [], idx = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8, r = R(t); for (const [a, q] of [[a0, .985], [(a0 + a1) / 2, 1.012], [a1, .985]]) { pos.push(Math.cos(a) * r * q, t * H, Math.sin(a) * r * q); uv.push(a * 0.3 + k * 0.37, t * H); } if (i) for (let j = 0; j < 2; j++) { const c = i * 3 + j; idx.push(c - 3, c, c - 2, c - 2, c, c + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); b.add(g, WOOD, { m: base, color, vary: 0.3 });
  }
  b.add(new THREE.CylinderGeometry(0.262, 0.262, 0.02, 20).translate(0, H - 0.035, 0), WOOD, { m: base, color, vary: 0.1 });
  for (const t of [0.05, 0.27, 0.73, 0.95]) b.add(new THREE.CylinderGeometry(R(t + 0.02) + 0.009, R(t - 0.02) + 0.009, 0.045, 24, 1, true).translate(0, t * H, 0), 'rust', { m: base });
}
export function crate(b, x, y, z, w, h, d, ry = 0, color = PALE) {
  const m0 = matrix({ p: [x, y, z], r: [0, ry, 0] }), put = (g, p, r) => b.add(g, WOOD, { m: m0.clone().multiply(matrix({ p, r })), color });
  const n = Math.max(2, Math.round(h / 0.13)), sh = h / n;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { put(timber(w, sh * 0.9, 0.018), [0, sh * (i + 0.5), s * d / 2]); put(timber(0.018, sh * 0.9, d), [s * w / 2, sh * (i + 0.5), 0]); }
  for (const a of [-1, 1]) for (const c of [-1, 1]) put(timber(0.05, h * 1.02, 0.05), [a * (w / 2 - 0.035), h / 2, c * (d / 2 - 0.035)]);
  put(timber(w * 0.97, 0.018, d * 0.97), [0, 0.03, 0]);
}
export function rod(b, a, dir, len, hue = 0x8a2f1c) { // a big-game rod: butt at a, pointing along dir
  const e = [a[0] + dir[0] * len, a[1] + dir[1] * len, a[2] + dir[2] * len], m = between(a, e), at = (g, mat, o) => b.add(g, mat, { m, vary: 0.1, ...o });
  at(lathe([[0.012, 0], [0.018, 0.02], [0.017, 0.32], [0.022, 0.34], [0.022, 0.6], [0.015, 0.62], [0.013, 0.7], [0.0035, len]], 8), 'glass', { color: hue });
  at(lathe([[0.021, 0.03], [0.024, 0.05], [0.024, 0.28], [0.02, 0.3]], 8), 'rope', { color: 0x3a3230 });
  for (let i = 0; i < 6; i++) { const t = lerp(0.8, len * 0.99, Math.pow(i / 5, 0.8)); at(new THREE.TorusGeometry(0.026 - i * 0.003, 0.004, 5, 10).translate(0, t, 0.03 - i * 0.003), 'brass'); }
  const reel = new THREE.CylinderGeometry(0.075, 0.075, 0.09, 18).rotateZ(Math.PI / 2).translate(0, 0.46, 0.09); at(reel, 'brass'); at(new THREE.CylinderGeometry(0.058, 0.058, 0.1, 14).rotateZ(Math.PI / 2).translate(0, 0.46, 0.09), 'iron'); at(timber(0.012, 0.09, 0.02).translate(0.065, 0.49, 0.09), 'iron');
}
function cleat(b, x, y, z, ry = 0) { const m = matrix({ p: [x, y, z], r: [0, ry, 0] }); b.add(tube([[-0.16, 0.085, 0], [-0.07, 0.075, 0], [0.07, 0.075, 0], [0.16, 0.085, 0]], 0.018, 10, 7), 'iron', { m }); for (const s of [-1, 1]) b.add(pole(0.075, 0.026, 0.018, { crook: 0, seg: 1, sides: 7 }), 'iron', { m: m.clone().multiply(matrix({ p: [s * 0.055, 0, 0] })) }); }

// --- pier -----------------------------------------------------------------------------------------------------------
export const PIER = { x: 0, y: 1.12, w: 3.3, z0: 31.6, z1: 70.4, head: { x: -1.2, z: 75.6, w: 11.4, l: 10.4 } };
export function buildPier(ctx, out) {
  const b = new Batch(ctx, undefined, 21), r = rng(33), glass = lampGlass(), Y = PIER.y, H = PIER.head, dynamic = [];
  const plankRow = (x, z, w, a) => b.add(timber(w, 0.055, 0.186, { wear: 0.006 }), WOOD, { p: [x + (r() - 0.5) * 0.09, Y - 0.028 + (r() - 0.5) * 0.012, z], r: [(r() - 0.5) * 0.012, (r() - 0.5) * 0.012, (r() - 0.5) * 0.006], color: r() < 0.08 ? 0xf2e3c8 : r() < 0.2 ? 0x8d8177 : 0xc2b4a4, vary: 0.4 });
  for (let z = PIER.z0; z < PIER.z1; z += 0.2) plankRow(0, z, PIER.w + r() * 0.12);
  for (let z = PIER.z1; z < H.z + H.l / 2; z += 0.2) { plankRow(H.x - H.w / 4, z, H.w / 2 - 0.02); plankRow(H.x + H.w / 4, z, H.w / 2 - 0.02); }
  // bull rails, stringers
  for (const s of [-1, 1]) for (let z = PIER.z0 + 1.6; z < PIER.z1 - 1; z += 4.2) { b.add(timber(0.2, 0.17, 3.9), WOOD, { p: [s * (PIER.w / 2 - 0.12), Y + 0.12, z + 2], color: 0x9b8c7e }); b.add(timber(0.18, 0.3, 4.3), WOOD, { p: [s * 1.2, Y - 0.22, z + 2], color: TAR }); }
  const hx0 = H.x - H.w / 2, hx1 = H.x + H.w / 2, hz0 = H.z - H.l / 2, hz1 = H.z + H.l / 2;
  for (const x of [hx0 + 0.1, hx1 - 0.1]) b.add(timber(0.22, 0.2, H.l - 0.3), WOOD, { p: [x, Y + 0.12, H.z], color: 0x9b8c7e });
  for (const [x0, x1] of [[hx0 + 0.2, -0.95], [1.05, hx1 - 0.2]]) b.add(timber(x1 - x0, 0.2, 0.22), WOOD, { p: [(x0 + x1) / 2, Y + 0.12, hz1 - 0.12], color: 0x9b8c7e });
  for (let i = 0; i < 6; i++) b.add(timber(H.w - 0.2, 0.3, 0.2), WOOD, { p: [H.x, Y - 0.22, hz0 + 0.5 + i * (H.l - 1) / 5], color: TAR });
  // piles
  const pile = (x, z, above, rad = 0.17) => { const g = Math.max(-9, groundHeight(x, z)) - 0.6, h = Y + above - g; b.add(pole(h, rad * 1.12, rad, { seg: 14, sides: 12, crook: 0.035 }), WOOD, { p: [x, g, z], r: [(r() - 0.5) * 0.03, r() * 6, (r() - 0.5) * 0.03], color: 0xa3968a, shade: tide });
    if (above > 0) { b.add(new THREE.CylinderGeometry(rad * 0.92, rad * 1.02, 0.05, 12).translate(0, 0.02, 0), 'iron', { p: [x, Y + above, z] }); if (g < -0.6) for (let k = 0; k < 9; k++) { const a = r() * 6.28, y = -0.35 + r() * 0.55; b.add(new THREE.ConeGeometry(0.03 + r() * 0.025, 0.045, 6, 1, true), 'stone_block', { p: [x + Math.cos(a) * rad * 1.05, y, z + Math.sin(a) * rad * 1.05], r: [0, -a, -1.45], color: 0xd9d2c4 }); } } return [x, Y + above, z]; };
  let prev = [null, null];
  for (let z = PIER.z0 + 1.2, i = 0; z < PIER.z1 - 1; z += 4.2, i++) {
    const tall = 0.95 + r() * 0.1, tops = [-1, 1].map(s => pile(s * (PIER.w / 2 + 0.12), z, s < 0 || i % 2 === 0 ? tall : 0.32));
    b.add(timber(PIER.w + 0.7, 0.24, 0.2), WOOD, { p: [0, Y - 0.46, z + 0.22], color: TAR });
    const g = groundHeight(0, z); if (g < -0.8) for (const s of [-1, 1]) { const a = [s * 1.75, Y - 0.5, z - 0.14 * s], c = [-s * 1.75, Math.max(g + 0.4, -2.4), z - 0.14 * s]; b.add(pole(dist(a, c), 0.075, 0.07, { sides: 7 }), WOOD, { m: between(a, c), color: 0x8b7f74, shade: tide }); }
    if (prev[0]) b.add(tube(sag([prev[0][0], prev[0][1] - 0.14, prev[0][2]], [tops[0][0], tops[0][1] - 0.14, tops[0][2]], 0.2), 0.022, 16), 'rope');
    prev = tops;
    if (i % 3 === 1) { // lamp post
      const x = PIER.w / 2 + 0.12; b.add(pole(3.1, 0.075, 0.055), WOOD, { p: [x, Y - 0.3, z + 0.5], color: 0xa3968a }); b.add(tube([[x, Y + 2.5, z + 0.5], [x - 0.05, Y + 2.72, z + 0.5], [x - 0.25, Y + 2.78, z + 0.5], [x - 0.45, Y + 2.7, z + 0.5]], 0.016, 14), 'iron'); lantern(b, glass, x - 0.45, Y + 2.7, z + 0.5, 1.35);
    }
  }
  for (const [x, z, a] of [[hx0 - 0.05, hz0, 0.9], [hx0 - 0.05, H.z, 0.4], [hx0 - 0.05, hz1, 1], [hx1 + 0.05, hz0, 0.9], [hx1 + 0.05, H.z - 1, 0.7], [hx1 + 0.05, hz1, 1], [-3.6, hz1 + 0.08, 0.35], [2.2, hz1 + 0.08, 0.35], [H.x, hz0 + 3, -0.4], [H.x, hz1 - 3, -0.4], [-1, hz1 + 0.08, 0.3]]) { pile(x, z, a, 0.2); if (a > 0.2) out.colliders.push({ x, z, r: 0.2 }); }
  for (const [x, z, ry] of [[4.35, 73.4, 0], [4.35, 78.6, 0], [1.5, 47, 0], [1.5, 60, 0], [-6.7, 77.5, 0], [-2.4, 80.55, 1.57]]) cleat(b, x, Y + 0.21, z, ry);
  // rope fenders
  for (const [x, z] of [[4.75, 72.6], [4.75, 76.2], [4.75, 79.4], [1.95, 51], [1.95, 57]]) { b.add(lathe([[0, -0.32], [0.1, -0.28], [0.135, -0.1], [0.135, 0.12], [0.09, 0.27], [0.02, 0.3]], 12), 'rope', { p: [x, 0.62, z], color: 0xb5a48c }); b.add(tube([[x, 0.9, z], [x - 0.1, 1.2, z], [x - 0.35, 1.32, z]], 0.014, 8), 'rope'); }

  // --- weigh-in gantry: straddles the way onto the pier head, scale over the port side
  const gz = 71.4, gy = Y + 4.55, L = -6.1, R = 2.25, tim = (a, c, w = 0.24, col = 0x8f7c6b) => { const len = dist(a, c); b.add(timber(w, len, w, { wear: 0.012, seg: 2 }).translate(0, len / 2, 0), WOOD, { m: between(a, c), color: col }); };
  for (const x of [L, R]) { tim([x, Y - 0.3, gz - 0.95], [x, gy + 0.12, gz - 0.12]); tim([x, Y - 0.3, gz + 0.95], [x, gy + 0.12, gz + 0.12]); tim([x, Y + 1.7, gz - 0.62], [x, Y + 1.7, gz + 0.62], 0.16); for (const s of [-1, 1]) b.add(timber(0.34, 0.3, 0.34, { bevel: 0.03 }), 'iron', { p: [x, Y + 0.12, gz + s * 0.9] }); }
  b.add(timber(R - L + 1.5, 0.34, 0.3, { wear: 0.012, seg: 2 }), WOOD, { p: [(L + R) / 2, gy + 0.2, gz], color: 0x9c8671 });
  for (const x of [L, R]) { const s = x === L ? 1 : -1; tim([x, gy - 0.95, gz], [x + s * 0.95, gy + 0.08, gz], 0.15); for (const f of [-1, 1]) { b.add(timber(0.5, 0.62, 0.02, { bevel: 0.006 }), 'iron', { p: [x, gy + 0.05, gz + f * 0.165] }); for (const q of [[-.17, .2], [.17, .2], [-.17, -.2], [.17, -.2]]) b.add(new THREE.SphereGeometry(0.028, 8, 6), 'iron', { p: [x + q[0], gy + 0.05 + q[1], gz + f * 0.176] }); } }
  // marlin carved from one board rides the beam
  b.add(fishBoard('marlin', 3.5, 0.16), WOOD, { p: [-1.75, gy + 0.95, gz], r: [0, 0, 0.1], color: 0x4d5f70, vary: 0 });
  for (const x of [-2.5, -0.9]) tim([x, gy + 0.3, gz], [x, gy + 0.85, gz], 0.07, 0x5a4a40);
  const sign = textBoard(3.5, 0.62, (g, w, h) => { g.fillStyle = '#23323a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9a24a'; g.lineWidth = h * 0.035; g.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h * 0.84); g.fillStyle = '#f0dcb0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.42}px ${FONT}`; g.fillText('EMBER ATOLL WEIGH-IN', w / 2, h * 0.41, w * 0.9); g.font = `400 ${h * 0.17}px ${FONT}`; g.fillText('RODS UP  ·  LINES WET  ·  NO LIES UNDER THE BEAM', w / 2, h * 0.75, w * 0.88); }, 300);
  sign.position.set(-0.1, gy - 0.36, gz - 0.2); sign.rotation.y = Math.PI; b.extra.add(sign); { const back = textBoard(3.5, 0.62, (g, w, h) => { g.fillStyle = '#23323a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9a24a'; g.lineWidth = h * 0.035; g.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h * 0.84); g.fillStyle = '#f0dcb0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.36}px ${FONT}`; g.fillText('MIND THE MOUNTAIN', w / 2, h * 0.52, w * 0.9); }, 300); back.position.set(-0.1, gy - 0.36, gz - 0.125); b.extra.add(back); } b.add(timber(3.62, 0.74, 0.06), WOOD, { p: [-0.1, gy - 0.36, gz - 0.16], color: 0x5a4a40 });
  // the scale: hoist, dial, chain, and the catch of the day
  const hang = new THREE.Group(), hb = new Batch(ctx, undefined, 8); hang.position.set(-4.15, gy + 0.02, gz);
  b.add(timber(0.34, 0.46, 0.4, { bevel: 0.04 }), 'iron', { p: [-4.15, gy + 0.2, gz] });
  const link = new THREE.TorusGeometry(0.036, 0.011, 6, 12); link.scale(0.72, 1.18, 1);
  const chain = (bt, x, y0, y1, z) => { for (let y = y0, k = 0; y > y1; y -= 0.062, k++) bt.add(link, 'iron', { p: [x, y, z], r: [0, k & 1 ? 1.57 : 0, 0], vary: 0.3 }); };
  chain(hb, 0, 0, -0.42, 0); chain(b, -3.93, gy, Y + 1.2, gz + 0.1);
  hb.add(new THREE.CylinderGeometry(0.33, 0.33, 0.13, 36).rotateX(Math.PI / 2), 'brass', { p: [0, -0.78, 0] }); hb.add(new THREE.TorusGeometry(0.33, 0.022, 8, 40), 'brass', { p: [0, -0.78, 0.066] }); hb.add(new THREE.TorusGeometry(0.33, 0.022, 8, 40), 'brass', { p: [0, -0.78, -0.066] });
  hb.add(new THREE.TorusGeometry(0.05, 0.013, 8, 16), 'iron', { p: [0, -0.43, 0] });
  const dial = (g, w) => { const c = w / 2; g.fillStyle = '#efe6cf'; g.fillRect(0, 0, w, w); g.strokeStyle = g.fillStyle = '#2a2420'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${w * 0.062}px ${FONT}`; for (let i = 0; i <= 50; i++) { const a = -2.36 + i / 50 * 4.71, big = i % 5 === 0; g.lineWidth = w * (big ? 0.009 : 0.004); g.beginPath(); g.moveTo(c + Math.sin(a) * w * 0.46, c - Math.cos(a) * w * 0.46); g.lineTo(c + Math.sin(a) * w * (big ? 0.4 : 0.43), c - Math.cos(a) * w * (big ? 0.4 : 0.43)); g.stroke(); if (big) g.fillText(i * 10, c + Math.sin(a) * w * 0.335, c - Math.cos(a) * w * 0.335); } g.font = `700 ${w * 0.05}px ${FONT}`; g.fillText('KILOGRAMS', c, w * 0.68); const a = -2.36 + 0.68 * 4.71; g.strokeStyle = '#a3271a'; g.lineWidth = w * 0.014; g.beginPath(); g.moveTo(c - Math.sin(a) * w * 0.1, c + Math.cos(a) * w * 0.1); g.lineTo(c + Math.sin(a) * w * 0.38, c - Math.cos(a) * w * 0.38); g.stroke(); g.beginPath(); g.arc(c, c, w * 0.03, 0, 7); g.fill(); };
  for (const s of [0, 1]) { const d = textBoard(0.62, 0.62, dial, 512); d.geometry.dispose(); d.geometry = new THREE.CircleGeometry(0.31, 40); d.position.set(0, -0.78, s ? -0.069 : 0.069); d.rotation.y = s ? Math.PI : 0; hang.add(d); }
  chain(hb, 0, -1.13, -1.42, 0); hb.add(tube([[0, -1.4, 0], [0.015, -1.5, 0], [0.07, -1.56, 0], [0.075, -1.64, 0], [0, -1.7, 0], [-0.075, -1.64, 0], [-0.07, -1.59, 0]], 0.018, 24, 8), 'iron');
  hang.add(hb.build());
  try { const len = 2.55, f = createFish('blue_marlin', { length: len, hi: true }); f.object.rotation.set(Math.PI / 2, 0, 0.5, 'YXZ'); f.object.rotation.set(Math.PI / 2, 0, 0); const h = new THREE.Group(); h.rotation.y = 1.2; h.position.y = -1.62 - len * 0.44; h.add(f.object); hang.add(h); f.update(0.016, { speed: 0 }); hang.userData.noBatch = true; hang.userData.fish = f; } catch (e) { console.warn('ember: no trophy fish', e); }
  b.extra.add(hang);
  dynamic.push(t => { hang.rotation.z = Math.sin(t * 0.8) * 0.012; hang.rotation.x = Math.sin(t * 0.63 + 1) * 0.014; });
  // catch pennants on two halyards
  const pen = []; const PC = ['#c8442c', '#e6b04a', '#e9e1cd', '#2c5b6e', '#1f2a33', '#d9743a'];
  const line = (a, c, n, k) => { b.add(tube(sag(a, c, 0.35, 12), 0.008, 30, 5), 'rope'); const p = sag(a, c, 0.35, n * 2); for (let i = 1; i < n * 2; i += 2) pen.push({ p: p[i], q: p[i + 1], c: PC[(i * 7 + k) % 6], k: i }); };
  // their low ends go up a pole at each far corner: tied off at rail height the flags hung in the angler's face
  for (const x of [hx0 + 0.12, hx1 - 0.12]) { b.add(pole(3.3, 0.075, 0.055), WOOD, { p: [x, Y - 0.05, hz1 - 0.12], color: TAR }); out.colliders.push({ x, z: hz1 - 0.12, r: 0.12 }); }
  line([L, gy + 0.4, gz], [hx0 + 0.12, Y + 3.2, hz1 - 0.12], 11, 1); line([R, gy + 0.4, gz], [hx1 - 0.12, Y + 3.2, hz1 - 0.12], 10, 3); line([R + 0.3, gy + 0.35, gz], [1.77, Y + 2.7, 58.8], 13, 0);
  dynamic.push(pennants(b.extra, pen));

  // fighting chair on its pedestal
  { const cx = 1.9, cz = 75.4, m = (p, rr = [0, 0, 0]) => { const q = matrix({ p: [cx, Y, cz], r: [0, 0.35, 0] }); return q.multiply(matrix({ p, r: rr })); }, put = (g, mat, p, rr, color) => b.add(g, mat, { m: m(p, rr), color, vary: 0.12 });
    put(lathe([[0.3, 0], [0.3, 0.03], [0.12, 0.06], [0.07, 0.12], [0.065, 0.5], [0.12, 0.56], [0, 0.56]], 24), 'iron', [0, 0, 0]); const V1 = 0xd2ab86;
    for (let i = 0; i < 5; i++) put(timber(0.56, 0.035, 0.1), 'wood', [0, 0.6, -0.2 + i * 0.112], [0, 0, 0], V1);
    for (let i = 0; i < 6; i++) put(timber(0.075, 0.62, 0.03), 'wood', [-0.235 + i * 0.094, 0.95, -0.31], [-0.2, 0, 0], V1); put(timber(0.62, 0.09, 0.045), 'wood', [0, 1.27, -0.385], [-0.2, 0, 0], V1);
    for (const s of [-1, 1]) { put(timber(0.085, 0.04, 0.56), 'wood', [s * 0.35, 0.83, -0.02], [0, 0, 0], V1); put(pole(0.23, 0.018, 0.018, { crook: 0, seg: 1 }), 'brass', [s * 0.35, 0.6, 0.18]); put(pole(0.23, 0.018, 0.018, { crook: 0, seg: 1 }), 'brass', [s * 0.35, 0.6, -0.2]); put(tube([[s * 0.2, 0.55, 0.2], [s * 0.21, 0.4, 0.6], [s * 0.21, 0.3, 0.85]], 0.018, 10), 'brass', [0, 0, 0]); put(pole(0.3, 0.03, 0.03, { crook: 0, seg: 1 }), 'brass', [s * 0.38, 0.62, -0.32], [0.35, 0, 0]); }
    for (let i = 0; i < 4; i++) put(timber(0.52, 0.028, 0.075), 'wood', [0, 0.24 + i * 0.075, 0.82 + i * 0.05], [-0.95, 0, 0], V1); put(pole(0.14, 0.035, 0.035, { crook: 0, seg: 1 }), 'brass', [0, 0.6, 0.24], [0.4, 0, 0]);
    out.colliders.push({ x: cx, z: cz, r: 0.5 }); }
  // rail rack with rods at the end, ice chest, bait tub, barrels, coils
  for (const [x, z, dx] of [[-6.55, 74, -0.16], [-6.55, 74.6, -0.18], [-6.55, 75.2, -0.14], [3.3, 80.6, 0.05]]) { const d = new THREE.Vector3(dx, 1, (r() - 0.5) * 0.12).normalize(); b.add(pole(0.36, 0.036, 0.036, { crook: 0, seg: 1 }), 'brass', { p: [x, Y + 0.2, z] }); rod(b, [x, Y + 0.24, z], [d.x, d.y, d.z], 2.3, [0x7a2a1c, 0x24485a, 0xc09040, 0x2b2b30][Math.floor(r() * 4)]); }
  { const x = -5.7, z = 78.9; b.add(timber(0.74, 0.5, 1.25, { bevel: 0.05, seg: 2 }), paint(0xe9eef0), { p: [x, Y + 0.31, z] }); b.add(timber(0.8, 0.09, 1.31, { bevel: 0.035, seg: 2 }), paint(0xf5f2e8), { p: [x, Y + 0.61, z] }); for (const s of [-1, 1]) { b.add(timber(0.7, 0.07, 0.08), WOOD, { p: [x, Y + 0.035, z + s * 0.45], color: TAR }); b.add(timber(0.02, 0.1, 0.05, { bevel: 0.006 }), 'brass', { p: [x + 0.39, Y + 0.55, z + s * 0.35] }); } for (let i = 0; i < 2; i++) out.colliders.push({ x, z: z - 0.35 + i * 0.7, r: 0.42 }); }
  barrel(b, -5.95, Y, 72.9, { color: 0xb09a86 }); barrel(b, -5.3, Y, 73.35, { color: 0xc7b299, s: 0.86, ry: 1 }); out.colliders.push({ x: -5.95, z: 72.9, r: 0.36 }, { x: -5.3, z: 73.35, r: 0.32 });
  crate(b, 3.8, Y, 71.9, 0.8, 0.42, 0.55, 0.15); crate(b, 3.72, Y + 0.44, 71.95, 0.6, 0.32, 0.45, -0.2); out.colliders.push({ x: 3.8, z: 71.9, r: 0.45 });
  b.add(coil(0.26, 5, 4), 'rope', { p: [3.7, Y, 79.6] }); b.add(coil(0.22, 4, 3), 'rope', { p: [-1.2, Y, 36.4] }); b.add(coil(0.24, 5, 3), 'rope', { p: [1.15, Y, 60.9] });
  for (const x of [L, R]) for (const s of [-1, 1]) out.colliders.push({ x, z: gz + s * 0.85, r: 0.24 });
  // season board on the port leg
  const cb = textBoard(1.15, 1.5, (g, w, h) => { g.fillStyle = '#1d2422'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9e4d4'; g.textAlign = 'center'; g.font = `700 ${h * 0.075}px "Segoe Print","Comic Sans MS",cursive`; g.fillText('THIS SEASON', w / 2, h * 0.12); g.fillRect(w * 0.12, h * 0.155, w * 0.76, 3); g.textAlign = 'left'; g.font = `400 ${h * 0.052}px "Segoe Print","Comic Sans MS",cursive`; [['Blue marlin', '341'], ['Yellowfin', '118'], ['Sailfish', '74'], ['Wahoo', '46'], ['Mahi-mahi', '22'], ['Coelacanth', '?? ?']].forEach(([n, k], i) => { g.fillStyle = i === 5 ? '#f0a04a' : '#e9e4d4'; g.fillText(n, w * 0.1, h * (0.26 + i * 0.095)); g.fillText(k, w * 0.72, h * (0.26 + i * 0.095)); }); g.fillStyle = '#b9b3a2'; g.fillText('Boots: we do', w * 0.1, h * 0.87); g.fillText('not talk about it', w * 0.1, h * 0.94); }, 380);
  cb.position.set(L + 1.0, Y + 1.0, gz - 1.32); cb.rotation.set(0, Math.PI + 0.08, 0); b.extra.add(cb); b.add(timber(1.27, 1.62, 0.05), WOOD, { p: [L + 1.0, Y + 1.0, gz - 1.285], r: [0, 0.08, 0], color: 0x77604e }); for (const s of [-1, 1]) b.add(timber(0.07, 1.95, 0.05), WOOD, { p: [L + 1 + s * 0.5, Y + 0.95, gz - 1.2], r: [-0.06, 0, 0], color: 0x77604e });

  // boats
  const tryBoat = (kind, x, z, yaw, opts) => { try { const v = createBoat(ctx, kind, opts); v.object.position.set(x, 0, z); v.object.rotation.y = yaw; b.extra.add(v.object); dynamic.push((t, dt) => { const w = ctx.water, h = w?.heightAt?.(x, z, t) || 0, f = w?.heightAt?.(x, z + 1.5, t) || 0; v.object.position.y = lerp(v.object.position.y, (h + f) / 2, 0.08); v.object.rotation.x = -(f - h) * 0.25; v.object.rotation.z = Math.sin(t * 0.7 + x) * 0.012; v.update?.(dt, t); }); return v; } catch (e) { console.warn('ember boat', kind, e); return null; } };
  const own = tryBoat('raft', 0, 0, 0, { modules: [] }), charter = tryBoat('cruiser', 0, 0, 0, { name: 'Second Wind', port: 'EMBER' });
  if (own) own.object.position.set(hx1 + 0.45 + own.width / 2, 0, 76), own.object.userData.moor = 1;
  if (charter) charter.object.position.set(PIER.w / 2 + 0.75 + charter.width / 2, 0, 54);
  for (const [a, c] of [[[4.35, Y + 0.28, 73.4], [5.3, 0.6, 74.4]], [[4.35, Y + 0.28, 78.6], [5.3, 0.6, 77.6]], [[1.5, Y + 0.28, 47], [2.9, 1.0, 50]], [[1.5, Y + 0.28, 60], [2.9, 1.0, 57.6]]]) b.add(tube(sag(a, c, 0.12, 6), 0.02, 14), 'rope');
  out.mooring = { x: own ? own.object.position.x : 6, z: 76, yaw: 0 };
  // the roped sides of the walkway, so nobody steps off through the piles
  for (const s of [-1, 1]) for (let z = PIER.z0 + 1.2; z < PIER.z1 - 1; z += 0.3) out.colliders.push({ x: s * (PIER.w / 2 + 0.08), z, r: 0.08 });
  out.decks.push({ x: 0, z: (PIER.z0 + PIER.z1) / 2, w: PIER.w, l: PIER.z1 - PIER.z0 + 0.4, yaw: 0, y: Y, surface: 'wood' }, { x: H.x, z: H.z, w: H.w, l: H.l, yaw: 0, y: Y, surface: 'wood' });
  const group = b.build(); return { group, update: (dt, t) => { for (const f of dynamic) f(t, dt); } };
}

function pennants(parent, list) {
  const pos = [], col = [], k = [], idx = []; const N = 6;
  for (const f of list) {
    const dx = f.q[0] - f.p[0], dy = f.q[1] - f.p[1], dz = f.q[2] - f.p[2], c = new THREE.Color(f.c), b = pos.length / 3, L = 0.52;
    for (let i = 0; i <= N; i++) { const t = i / N, w = 1 - t * 0.86; for (const s of [0, 0.5, 1]) { const q = 0.08 + (0.5 + (s - 0.5) * w) * 0.8; pos.push(f.p[0] + dx * q, f.p[1] + dy * q - t * L, f.p[2] + dz * q); const sh = 0.8 + noise2(f.k * 9 + t * 5, s * 4) * 0.35; col.push(c.r * sh, c.g * sh, c.b * sh); k.push(t, f.k * 1.7 + f.p[2]); } if (i) for (let j = 0; j < 2; j++) { const a = b + (i - 1) * 3 + j; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('flap', new THREE.Float32BufferAttribute(k, 2)); g.setIndex(idx); g.computeVertexNormals();
  const T = { value: 0 }, m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  m.onBeforeCompile = s => { s.uniforms.eT = T; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float eT; attribute vec2 flap;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float w=flap.x; float g=.6+.4*sin(eT*.7+flap.y); transformed+=vec3(.55*g+.1*sin(eT*5.+flap.y+w*4.),.16*w*g,.22*g+.12*sin(eT*6.3+flap.y*1.3+w*5.))*w*.55; }'); }; m.customProgramCacheKey = () => 'ember-pennant';
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = false; parent.add(mesh); return t => { T.value = t; };
}

// --- Captain Rua's charter shack: a fishing boat turned over on posts --------------------------------------------------
export const SHACK = { x: 13.4, z: 25, yaw: -1.265, y: 2.12 };
export function buildShack(ctx, out) {
  const base = matrix({ p: [SHACK.x, SHACK.y, SHACK.z], r: [0, SHACK.yaw, 0] }), b = new Batch(ctx, base, 5), r = rng(71), glass = lampGlass();
  const W = (x, z) => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(base); return { x: v.x, z: v.z }; }, solid = (x, z, rad) => out.colliders.push({ ...W(x, z), r: rad });
  // floor and porch on stone footings
  for (let x = -4.1; x <= 4.1; x += 0.2) b.add(timber(0.186, 0.05, 5.5), WOOD, { p: [x, -0.026, 0.05 + (r() - 0.5) * 0.1], color: r() < 0.15 ? 0xe2cfb2 : 0xb3a392, vary: 0.4 });
  for (const z of [-2.5, -0.8, 1, 2.65]) b.add(timber(8.4, 0.2, 0.16), WOOD, { p: [0, -0.15, z], color: TAR });
  for (const x of [-3.9, -1.3, 1.3, 3.9]) for (const z of [-2.5, 0.8, 2.6]) b.add(timber(0.5, 0.5, 0.46, { bevel: 0.1, wear: 0.05, seg: 2 }), 'basalt', { p: [x, -0.42, z], r: [0, r() * 3, 0], color: 0xb0a8a2 });
  // posts
  for (const x of [-3.9, -1.75, 1.95, 3.9]) for (const z of [-2.45, 0.95, 2.45]) { if (z === 0.95 && Math.abs(x) < 3) continue; if (z > 2 && Math.abs(x) < 3) continue; b.add(pole(2.65, 0.1, 0.085), WOOD, { p: [x, -0.05, z], color: 0x9c8b7c }); solid(x, z, 0.12); }
  // board walls: back, ends, and the closed bay by the bow
  const wall = (x0, z0, x1, z1, y0, y1, col) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.19), a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; b.add(timber(L / n * 0.965, y1 - y0 + r() * 0.05, 0.028), paint(col), { p: [lerp(x0, x1, t), (y0 + y1) / 2, lerp(z0, z1, t) + (r() - 0.5) * 0.008], r: [0, a, (r() - 0.5) * 0.006], vary: 0.34, shade: (X, Y) => lerp(0.62, 1, smooth(0.02, 0.8, Y - SHACK.y)) }); } };
  const SEA = 0x6fa3a0, CREAM = 0xd8cba8;
  wall(-3.9, -2.5, 3.9, -2.5, 0, 2.75, SEA); wall(-3.95, -2.45, -3.95, 0.95, 0, 2.7, SEA); wall(3.95, 0.95, 3.95, -2.45, 0, 2.7, SEA);
  wall(2.0, 0.98, 3.9, 0.98, 0, 0.95, SEA); wall(2.0, 0.98, 2.42, 0.98, 0.95, 2.5, SEA); wall(3.5, 0.98, 3.9, 0.98, 0.95, 2.5, SEA); wall(2.4, 0.98, 3.5, 0.98, 2.0, 2.5, SEA);
  for (const [x, y, w, h] of [[2.95, 0.93, 1.24, 0.07], [2.95, 2.02, 1.24, 0.07], [2.4, 1.48, 0.07, 1.1], [3.5, 1.48, 0.07, 1.1], [2.95, 1.48, 0.045, 1.05]]) b.add(timber(w, h, 0.09), paint(CREAM), { p: [x, y, 1.02] });
  b.add(timber(1.05, 0.03, 1.0), 'glass', { p: [2.95, 1.48, 0.97], r: [Math.PI / 2, 0, 0], color: 0x9fb2ac, cast: false });
  wall(-3.9, 0.98, -1.75, 0.98, 0, 1.0, SEA); // knee wall under the port-side rod rack
  // counter: a hatch cover on two casks
  for (let i = 0; i < 4; i++) b.add(timber(3.7, 0.075, 0.185, { seg: 2 }), 'wood', { p: [0.1, 1.02, 0.72 + i * 0.19], color: 0xa5744c, vary: 0.2 });
  for (const x of [-1.6, 1.8]) b.add(timber(0.09, 0.09, 0.76), 'iron', { p: [x, 1.02, 1.0] }); for (let i = 0; i < 19; i++) b.add(timber(0.18, 0.95, 0.03), paint(i % 2 ? 0xb5492f : CREAM), { p: [-1.62 + i * 0.19, 0.5, 1.05], vary: 0.25, shade: (X, Y) => lerp(0.6, 1, smooth(0.02, 0.6, Y - SHACK.y)) });
  for (let i = 0; i < 8; i++) solid(-1.7 + i * 0.5, 0.98, 0.32); for (let i = 0; i < 5; i++) { solid(2.1 + i * 0.45, 0.98, 0.25); solid(-3.8 + i * 0.5, 0.98, 0.25); } for (let i = 0; i < 9; i++) { solid(-4 + i, -2.5, 0.5); if (i < 8) { solid(-3.95, -2.4 + i * 0.45, 0.25); solid(3.95, -2.4 + i * 0.45, 0.25); } }

  // the hull
  const X0 = -5.1, X1 = 5.9, prof = x => { const t = (x - X0) / (X1 - X0), bow = Math.pow(clamp((t - 0.5) / 0.5), 3.6), stern = Math.pow(clamp((0.3 - t) / 0.3), 2); return { b: 3.15 * (1 - bow) * (1 - stern * 0.24) + 0.03, h: 1.95 - stern * 0.35 - bow * 0.35, eave: 2.42 - bow * 0.15 - 0.12 * stern - Math.pow(clamp((t - 0.4) / 0.6), 2) * 0.35, rake: bow * 0.9 }; };
  const STR = 9, NX = 44;
  for (const side of [-1, 1]) for (let s = 0; s < STR; s++) { // lapstrakes from gunwale (s=0) to keel
    const pos = [], uv = [], col = [], idx = [], j0 = s / STR, j1 = (s + 1.12) / STR; let run = 0;
    for (let i = 0; i <= NX; i++) {
      const x = lerp(X0, X1, i / NX), p = prof(x), pt = (j, off) => { j = Math.min(1, j); const a = j * Math.PI / 2, q = Math.pow(Math.cos(a), 0.62), yy = Math.pow(Math.sin(a), 1.08); return [x - (1 - j) * -p.rake * 0.55, p.eave + yy * p.h + off * 0.35 * j, side * (p.b * q + off)]; };
      run = x; const A = pt(j0, 0.034), B = pt((j0 + j1) / 2, 0.02), C = pt(j1, 0.0), D0 = pt(j0, 0.002);
      for (const [q, v] of [[D0, -0.03], [A, 0], [B, 0.14], [C, 0.28]]) { pos.push(...q); uv.push(v + s * 0.31, run); const wear = 0.78 + fbm(x * 1.6 + s * 7, v * 9 + side * 3, 3) * 0.44, lapDark = q === C ? 0.55 : q === D0 ? 0.4 : 1; const c = wear * lapDark; col.push(c, c, c); }
      if (i) for (let k = 0; k < 3; k++) { const a = (i - 1) * 4 + k, c = i * 4 + k; if (side > 0) idx.push(a, c, a + 1, a + 1, c, c + 1); else idx.push(a, a + 1, c, a + 1, c + 1, c); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    b.add(g, ['painted', { tint: s === 0 ? 0xd8c69a : s < 3 ? 0x465552 : s === 3 ? 0xc98a2c : 0x94341f, side: THREE.DoubleSide }], { vary: 0.12 });
  }
  // stern board with her old name, keel, stem, ribs, gunwales, rudder post
  { const p = prof(X0), sh = new THREE.Shape(); for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI, c = Math.cos(a); sh[i ? 'lineTo' : 'moveTo'](Math.sign(c) * Math.pow(Math.abs(c), 0.62) * p.b, p.eave + Math.pow(Math.sin(a), 1.08) * p.h); } const g = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false }); b.add(g, paint(0xb24a34), { p: [X0 - 0.05, 0, 0], r: [0, -Math.PI / 2, 0] });
    const nm = textBoard(2.6, 0.5, (c, w, h) => { c.fillStyle = '#b8b09c'; c.fillRect(0, 0, w, h); c.save(); c.translate(w, h); c.rotate(Math.PI); c.fillStyle = '#26323a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${h * 0.55}px ${FONT}`; c.fillText('SECOND WIND', w / 2, h * 0.52, w * 0.92); c.restore(); }, 260); nm.applyMatrix4(base.clone().multiply(matrix({ p: [X0 - 0.14, 3.25, 0], r: [0, -Math.PI / 2, 0] }))); b.extra.add(nm); }
  const ridge = []; for (let i = 0; i <= 16; i++) { const x = lerp(X0 - 0.1, X1, i / 16), p = prof(x); ridge.push([x, p.eave + p.h + 0.07, 0]); } for (let i = 0; i < 16; i++) { const L = dist(ridge[i], ridge[i + 1]); b.add(timber(0.13, L * 1.04, 0.2).translate(0, L / 2, 0), WOOD, { m: between(ridge[i], ridge[i + 1]), color: 0x8a3324 }); }
  { const p = prof(X1); b.add(timber(0.16, p.h + 0.25, 0.14), WOOD, { p: [X1 + 0.28, p.eave + p.h / 2, 0], r: [0, 0, 0.24], color: 0x5b4a40 }); }
  for (let x = X0 + 0.6; x < 4.6; x += 0.85) { const p = prof(x), pts = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI, c = Math.cos(a); pts.push([x, p.eave + Math.pow(Math.sin(a), 1.08) * (p.h - 0.07), Math.sign(c) * Math.pow(Math.abs(c), 0.62) * (p.b - 0.07)]); } b.add(tube(pts, 0.04, 28, 6), WOOD, { color: 0x9a8877 }); b.add(timber(0.09, 0.12, p.b * 2 - 0.15), WOOD, { p: [x, p.eave + 0.1, 0], color: 0x8d7c6c }); }
  for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 20; i++) { const x = lerp(X0, X1, i / 20), p = prof(x); pts.push([x + p.rake * 0.55, p.eave - 0.02, s * (p.b + 0.03)]); } b.add(tube(pts, 0.062, 50, 8), WOOD, { color: 0xd8c39c }); }
  // sign over the counter, a carved marlin under the eave
  const sign = textBoard(3.3, 0.6, (g, w, h) => { g.fillStyle = '#e4d5ae'; g.fillRect(0, 0, w, h); g.fillStyle = '#a23b24'; g.fillRect(0, h * 0.86, w, h * 0.06); g.fillStyle = '#24323a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.46}px ${FONT}`; g.fillText('CAPTAIN RUA', w / 2, h * 0.34, w * 0.9); g.font = `700 ${h * 0.21}px ${FONT}`; g.fillText('DEEP WATER CHARTERS  &  TACKLE', w / 2, h * 0.7, w * 0.88); }, 320);
  sign.applyMatrix4(base.clone().multiply(matrix({ p: [0.1, 2.06, 3.36], r: [-0.05, 0, 0] }))); b.extra.add(sign); b.add(timber(3.42, 0.72, 0.05), WOOD, { p: [0.1, 2.06, 3.325], r: [-0.05, 0, 0], color: 0x6b5546 });
  for (const x of [-1.4, 1.6]) b.add(tube([[x, 2.4, 3.33], [x, 2.58, 3.2]], 0.012, 4), 'rope');
  // trophies on the back wall
  const plaque = (kind, len, x, y, col, tilt) => { b.add(fishBoard(kind, len, 0.13), WOOD, { p: [x, y, -2.36], r: [0, 0, tilt], color: col, vary: 0 }); };
  plaque('marlin', 2.9, -0.1, 2.1, 0x3d5468, 0.06); plaque('tuna', 1.35, -2.9, 1.75, 0x3b4650, -0.05); plaque('mahi', 1.05, 2.75, 1.95, 0x8c8a3c, 0.1); plaque('tuna', 0.8, -2.8, 2.35, 0x54402e, 0.08);
  // shelves with tackle
  for (const y of [0.75, 1.2]) { b.add(timber(4.6, 0.035, 0.26), WOOD, { p: [0.5, y, -2.32], color: 0xb39a80 }); for (let x = -1.6; x < 2.7; x += 0.16 + r() * 0.16) { const k = r(), z = -2.32 + (r() - 0.5) * 0.06; if (k < 0.4) b.add(lathe([[0, 0], [0.05, 0], [0.052, 0.1], [0.035, 0.13], [0.036, 0.15], [0, 0.15]], 10), 'glass', { p: [x, y + 0.018, z], color: [0x8fb0a0, 0xc08a50, 0xd0c8b0, 0x5a7f90][Math.floor(r() * 4)] }); else if (k < 0.75) b.add(timber(0.14, 0.09 + r() * 0.08, 0.16), paint([0xb8482e, 0x2f5a68, 0xd9ae56, 0xcfc5ad][Math.floor(r() * 4)]), { p: [x, y + 0.07, z] }); else b.add(new THREE.CylinderGeometry(0.055, 0.055, 0.07, 14), 'brass', { p: [x, y + 0.055, z] }); } }
  // rod rack: eight rods upright along the port bay, more inside
  for (const y of [1.06, 2.15]) b.add(timber(2.1, 0.07, 0.1), WOOD, { p: [-2.8, y, 1.12], color: 0x8b745f }); for (let i = 0; i < 8; i++) rod(b, [-3.7 + i * 0.25, 0.04, 1.24], [0.004 * (i - 4), 0.998, -0.03], 2.15 + r() * 0.12, [0x7a2a1c, 0x24485a, 0xc09040, 0x2b2b30, 0x3c5c3c][i % 5]);
  for (let i = 0; i < 5; i++) solid(-3.7 + i * 0.45, 1.25, 0.2);
  // counter dressing: scale, ledger, bowl, lantern
  b.add(lathe([[0, 0], [0.12, 0], [0.12, 0.02], [0.04, 0.05], [0.03, 0.2], [0.1, 0.23], [0.2, 0.26], [0.21, 0.28], [0, 0.265]], 20), 'brass', { p: [1.35, 1.06, 1.0] }); b.add(timber(0.32, 0.05, 0.24, { bevel: 0.012 }), 'paper', { p: [-0.8, 1.085, 1.02], r: [0, 0.3, 0], color: 0xd9c7a0 }); b.add(timber(0.34, 0.02, 0.26, { bevel: 0.006 }), paint(0x7a3022), { p: [-0.8, 1.062, 1.02], r: [0, 0.3, 0] });
  lantern(b, glass, -1.35, 2.42, 1.9, 1.5); lantern(b, glass, 1.7, 2.42, 1.9, 1.5); lantern(b, glass, -1.15, 2.5, -0.9, 1.3); // off to one side, or it sits on Rua's cap from the counter
  // porch clutter
  barrel(b, 3.45, 0, 1.75, { color: 0xbda58d }); solid(3.45, 1.75, 0.36); crate(b, -3.5, 0, 2.2, 0.75, 0.45, 0.5, 0.2); solid(-3.5, 2.2, 0.45); b.add(coil(0.24, 5, 3), 'rope', { p: [-3.5, 0.46, 2.2] }); crate(b, 3.5, 0, 2.45, 0.5, 0.3, 0.4, 0.5);
  // floats and a net along the eave
  for (let i = 0; i < 7; i++) { const x = 2.6 + i * 0.27, y = 2.0 - Math.sin(i / 6 * 3.14) * 0.32 - (i % 2) * 0.05; b.add(new THREE.SphereGeometry(0.095 + r() * 0.035, 16, 12), 'glass', { p: [x, y, 2.75 - i * 0.12], color: [0x5f9a8a, 0x88a860, 0xc98a4c][i % 3] }); b.add(tube([[x, y + 0.09, 2.75 - i * 0.12], [x, 2.3, 2.7 - i * 0.14]], 0.006, 3, 4), 'rope'); }
  const vendor = createVendor(ctx, 'ember'), vp = W(0.25, 0.1); vendor.object.position.set(vp.x, SHACK.y, vp.z); vendor.object.rotation.y = SHACK.yaw; b.extra.add(vendor.object);
  const lp = new THREE.PointLight(0xffb474, 15, 12, 1.7), l = new THREE.Vector3(0.55, 2.3, 1.15).applyMatrix4(base); lp.position.copy(l); b.extra.add(lp);
  out.decks.push({ x: SHACK.x, z: SHACK.z, w: 8.4, l: 5.5, yaw: SHACK.yaw, y: SHACK.y, surface: 'wood' });
  const c = W(0.1, 1.7); out.vendor = { x: vp.x, z: vp.z, yaw: SHACK.yaw }; out.counter = new THREE.Vector3(c.x, SHACK.y, c.z);
  return { group: b.build(), update: (dt, t) => { vendor.update?.(dt, t); lp.intensity = 15 * (0.94 + 0.06 * Math.sin(t * 7) * Math.sin(t * 3.1)); } };
}

// --- tide stones: basalt slabs cut with swell lines, a leaping fish and a cinder sun -----------------------------------
const seg = (x, y, ax, ay, bx, by) => { const px = x - ax, py = y - ay, dx = bx - ax, dy = by - ay, h = clamp((px * dx + py * dy) / (dx * dx + dy * dy)); return Math.hypot(px - dx * h, py - dy * h); };
function groove(u, v, kind) { // u -0.5..0.5 across, v 0..1 up. returns 0..1 depth
  let g = 0; const cut = (d, w) => { g = Math.max(g, 1 - smooth(w * 0.45, w, d)); };
  const sunY = 0.79; const sr = Math.hypot(u, (v - sunY) * 2.4); cut(Math.abs(sr - 0.2), 0.026); cut(Math.abs(sr - 0.11), 0.02);
  if (sr > 0.24 && sr < 0.36) { const a = Math.atan2((v - sunY) * 2.4, u); cut(Math.abs(((a / 6.283 * 16) % 1 + 1) % 1 - 0.5) * 0.12, 0.022); }
  for (let i = 0; i < 6; i++) { const y = 0.07 + i * 0.05, w = 0.026 + i * 0.002; cut(Math.abs(v - y - Math.sin(u * 9 + i * 0.9 + kind) * w * 0.8) * 2.4, 0.026); }
  // the fish: two arcs, a tail, a gill, leaping along a curve
  const t = kind % 2 ? -1 : 1, X = (u * t), Y = (v - 0.51) * 2.4, a = 0.75, fx = X * Math.cos(a) + Y * Math.sin(a), fy = -X * Math.sin(a) + Y * Math.cos(a) + fx * fx * 0.7 - 0.02;
  const half = 0.105 * Math.sqrt(clamp(1 - Math.pow((fx - 0.02) / 0.27, 2))) + 0.004; if (Math.abs(fx) < 0.3) cut(Math.abs(Math.abs(fy) - half), 0.02);
  cut(seg(fx, fy, -0.24, 0.01, -0.36, 0.13), 0.022); cut(seg(fx, fy, -0.24, -0.01, -0.36, -0.11), 0.022); cut(seg(fx, fy, 0.27, 0, 0.43, 0.02), 0.018); if (Math.abs(fy) < half * 0.9) { cut(Math.abs(Math.hypot(fx - 0.24, fy) - 0.13), 0.016); for (let k = 0; k < 4; k++) cut(Math.abs(fx + 0.02 + k * 0.05 + Math.abs(fy) * 0.5), 0.012); } cut(Math.hypot(fx - 0.19, fy - 0.03), 0.018);
  return g;
}
// The slab itself is plain; the carving is a drawing of groove() cut in per pixel, so its lines stay crisp up close.
const carved = new Map();
function carvedStone(ctx, kind) {
  if (carved.has(kind)) return carved.get(kind);
  const W = 256, H = 640, d = new Uint8Array(W * H), S = kind * 17.3;
  for (let y = 4; y < H - 4; y++) for (let x = 4; x < W - 4; x++) { const u = (x + 0.5) / W - 0.5, v = (y + 0.5) / H, wear = 0.72 + fbm(u * 5 + S, v * 12, 2) * 0.5; d[y * W + x] = clamp(groove(u * 1.04 + (noise2(u * 26 + S, v * 60) - 0.5) * 0.007, v, kind) * wear * smooth(0.5, 0.44, Math.abs(u))) * 255; }
  const t = new THREE.DataTexture(d, W, H, THREE.RedFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.unpackAlignment = 1; t.needsUpdate = true; t.userData.shared = true;
  const m = ctx.surfaces.get('basalt', { vertexColors: true, name: 'tide-stone-' + kind }), base = m.onBeforeCompile, k0 = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r); s.uniforms.tCarve = { value: t };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 carve; varying vec3 vCarve;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarve=carve;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tCarve; varying vec3 vCarve; float cutAt(vec2 q){ return texture2D(tCarve,q).r*step(.98,vCarve.z); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
  float cG=cutAt(vCarve.xy); { float n=texture2D(uNoise,vCarve.xy*vec2(.5,1.2)+uTile*.0).r*.6+texture2D(uNoise,vCarve.xy*vec2(2.1,5.)).g*.4; diffuseColor.rgb*=1.-cG*.6; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.32,.25),smoothstep(.35,.9,cG)*smoothstep(.4,.62,n)*.75); }`)
      .replace('#include <emissivemap_fragment>', `{ vec2 qx=dFdx(vCarve.xy),qy=dFdy(vCarve.xy); vec2 dh=-vec2(cutAt(vCarve.xy+qx)-cG,cutAt(vCarve.xy+qy)-cG)*.022; vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition),r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1); normal=normalize(abs(det)*normal+sign(det)*(dh.x*r1+dh.y*r2)*-1.); }
#include <emissivemap_fragment>`);
  };
  m.customProgramCacheKey = () => k0.call(m) + 'tide'; carved.set(kind, m); return m;
}
export function tideStone(ctx, kind, h, w, d) {
  // walk round a rounded rectangle
  const edge = q => { const F = 0.6, k = 0.93; if (q < F) { const t = q / F * 2 - 1; return [-t * k, 1 - Math.pow(Math.abs(t), 10) * 0.05]; } const t = (q - F) / (1 - F); if (t < 0.25) return [-lerp(k, 1, Math.sin(t * 4 * 3.14159)), lerp(0.95, -0.95, t * 4)]; if (t < 0.75) return [lerp(-k, k, (t - 0.25) * 2), -1]; return [lerp(k, 1, Math.sin((t - 0.75) * 4 * 3.14159)), lerp(-0.95, 0.95, (t - 0.75) * 4)]; };
  const A = 60, B = 56, pos = [], col = [], uv = [], cv = [], idx = [], S = kind * 17.3;
  for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
    const v = 1 - Math.pow(1 - j / B, 1.35), [sx, sz] = edge(i / A), front = i / A <= 0.6001;
    const taper = (1 - v * 0.16) * Math.pow(clamp((1.0 - v) / 0.05), 0.35), lean = noise2(v * 2 + S, 3) - 0.5, n = fbm(sx * 1.6 + S, v * 5 + sz * 1.3, 4) - 0.5, top = 1 - 0.08 * (sx * Math.min(1, taper) * 0.5 + 0.5) * smooth(0.6, 1, v);
    const x = sx * w / 2 * taper + n * 0.09 + lean * 0.08, z = sz * d / 2 * taper + n * 0.12 * (front ? 0.35 : 1); pos.push(x, v * h * top - 0.3, z); uv.push(x + (Math.abs(sx) > 0.99 ? z : 0), v * h); cv.push(sx * 0.5 + 0.5, v, front ? 1 : 0);
    const li = smooth(0.62, 0.74, fbm(sx * 3 + S, v * 6 + sz * 2, 3)), k = (0.95 + n * 0.8) * lerp(0.6, 1, smooth(0, 0.18, v)); col.push(lerp(k * 1.35, 1.9, li * 0.5), lerp(k * 1.3, 2.0, li * 0.5), lerp(k * 1.28, 1.25, li * 0.5));
  }
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + 1, c = a + A + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('carve', new THREE.Float32BufferAttribute(cv, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, carvedStone(ctx, kind)); m.castShadow = m.receiveShadow = true; m.name = 'ember-tide-stone'; return m;
}
