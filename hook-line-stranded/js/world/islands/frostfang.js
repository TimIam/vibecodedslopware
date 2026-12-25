// Frostfang Fjord. A granite skerry in a deep northern fjord: red chandlery and boathouse, a log pier behind a gate of
// whale jawbones, cod on the racks, a beacon on the hill, and eroded mountains all round. Owner: island:frostfang.
import * as THREE from 'three';
import { ISLAND_BY_ID } from '../../data/islands.js';
import { createVendor } from '../../characters/vendors.js';
import { rng, noise2, clamp, smooth } from '../../core/util.js';
import { Kit } from './frostfang_kit.js';
import { heightAt, buildTerrain, buildRocks, rockList, buildFloes, pathD, FLATS, shoreR, FALL } from './frostfang_land.js';
import { buildShop, buildBoathouse, buildPier, buildGate, buildRack, buildBeacon, buildIcefall, PIER, SHOP } from './frostfang_built.js';
import { createMountains } from './frostfang_mountains.js';

const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function interiorTex() { // two lamplit rooms seen through the panes
  return canvasTex(1024, 512, (g, W, H) => { const R = rng(12); for (const o of [0, 512]) {
    g.save(); g.beginPath(); g.rect(o, 0, 512, H); g.clip(); g.translate(o, 0);
    g.fillStyle = '#7a4218'; g.fillRect(0, 0, 512, H); for (let k = 0; k < 22; k++) { g.fillStyle = `rgba(${k % 2 ? 40 : 150},${k % 2 ? 18 : 84},${k % 2 ? 6 : 34},.28)`; g.fillRect(0, k * 24, 512, 22); }
    const lx = o ? 330 : 190, l = g.createRadialGradient(lx, 150, 8, lx, 170, 420); l.addColorStop(0, 'rgba(255,226,150,1)'); l.addColorStop(0.14, 'rgba(255,186,92,.85)'); l.addColorStop(0.5, 'rgba(236,128,46,.38)'); l.addColorStop(1, 'rgba(30,10,2,.55)'); g.fillStyle = l; g.fillRect(0, 0, 512, H);
    for (const y of [250, 340, 430]) { g.fillStyle = '#2c1406'; g.fillRect(0, y, 512, 12); let x = 10; while (x < 500) { const w = 14 + R() * 34, h = 20 + R() * 54; if (R() < 0.8) { g.fillStyle = ['#4a1d0c', '#6b3412', '#23211c', '#7d5a26', '#3a2a18', '#5e1f16', '#26343a'][R() * 7 | 0]; if (R() < 0.45) { g.beginPath(); g.ellipse(x + w / 2, y - h / 2, w / 2, h / 2, 0, 0, 7); g.fill(); } else g.fillRect(x, y - h, w, h); g.fillStyle = 'rgba(255,196,110,.25)'; g.fillRect(x + (x < lx ? w - 4 : 0), y - h, 4, h); } x += w + 5; } }
    g.strokeStyle = '#1c0d04'; g.lineWidth = 4; g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx, 110); g.stroke(); g.fillStyle = '#fff1c4'; g.beginPath(); g.ellipse(lx, 150, 26, 32, 0, 0, 7); g.fill(); g.fillStyle = '#2a1608'; g.beginPath(); g.moveTo(lx - 44, 124); g.lineTo(lx + 44, 124); g.lineTo(lx + 14, 100); g.lineTo(lx - 14, 100); g.fill();
    for (const [x, s] of [[0, 1], [512, -1]]) { g.fillStyle = '#8f3a22'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + s * 120, 0); g.quadraticCurveTo(x + s * 96, 200, x + s * 40, 300); g.lineTo(x, 320); g.fill(); g.strokeStyle = 'rgba(40,8,2,.5)'; g.lineWidth = 5; for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(x + s * k * 22, 0); g.quadraticCurveTo(x + s * k * 19, 160, x + s * k * 9, 300); g.stroke(); } }
    g.restore(); } });
}
function signTex() { return canvasTex(1024, 146, (g, W, H) => { g.fillStyle = '#14242c'; g.fillRect(0, 0, W, H); for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(${k % 2 ? 0 : 120},${k % 2 ? 0 : 140},${k % 2 ? 0 : 150},.07)`; g.fillRect(0, (k * 37) % H, W, 1 + k % 3); } g.strokeStyle = '#c9a457'; g.lineWidth = 4; g.strokeRect(14, 12, W - 28, H - 24); g.fillStyle = '#e8dcc0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 70px Georgia, serif'; if ('letterSpacing' in g) g.letterSpacing = '10px'; g.fillText('HALVARD', 300, H / 2 + 4); g.fillStyle = '#c9a457'; g.font = 'italic 46px Georgia, serif'; if ('letterSpacing' in g) g.letterSpacing = '3px'; g.fillText('ship chandler', 812, H / 2 + 2); g.beginPath(); g.moveTo(622, 73); g.quadraticCurveTo(594, 46, 562, 73); g.quadraticCurveTo(594, 100, 622, 73); g.moveTo(614, 73); g.lineTo(642, 54); g.lineTo(634, 73); g.lineTo(642, 92); g.fill(); g.globalCompositeOperation = 'destination-out'; g.globalCompositeOperation = 'source-over'; const R = rng(4); for (let k = 0; k < 700; k++) { g.fillStyle = 'rgba(20,36,44,.55)'; g.fillRect(R() * W, R() * H, 1 + R() * 9, 1 + R() * 1.5); } }); }
function boneTex() { // weathered whalebone: ivory, grey grain along its length, pits and hairline checks. [colour, height]
  const W = 512, R = rng(77), pits = Array.from({ length: 260 }, () => [R() * W, R() * W, 1 + R() ** 3 * 5, R()]), checks = Array.from({ length: 34 }, () => [R() * W, R() * W, 50 + R() * 190, R() * 9]);
  const col = canvasTex(W, W, g => { const d = g.createImageData(W, W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const gr = noise2(x / 3.2, y / 60) * 0.5 + noise2(x / 9, y / 130 + 9) * 0.5, b = noise2(x / 90 + 4, y / 90) * 0.6 + noise2(x / 30, y / 34 + 5) * 0.4, v = 0.78 + gr * 0.24, st = clamp((b - 0.52) * 2.2); d.data.set([(214 - st * 52) * v, (205 - st * 50) * v, (184 - st * 56) * v, 255], (y * W + x) * 4); } g.putImageData(d, 0, 0);
    for (const [x, y, r, a] of pits) { g.fillStyle = `rgba(66,56,44,${0.25 + a * 0.4})`; g.beginPath(); g.ellipse(x, y, r * 0.6, r * 1.6, 0, 0, 7); g.fill(); } g.strokeStyle = 'rgba(58,48,38,.55)'; g.lineWidth = 1.3; for (const [x, y, l, s] of checks) { g.beginPath(); for (let k = 0; k <= 12; k++) g.lineTo(x + (noise2(k * 0.7, s) - 0.5) * 16, y + l * k / 12); g.stroke(); } });
  const bump = canvasTex(W, W, g => { const d = g.createImageData(W, W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const v = 150 + noise2(x / 3.2, y / 60) * 60 + noise2(x / 26, y / 40) * 44; d.data.set([v, v, v, 255], (y * W + x) * 4); } g.putImageData(d, 0, 0); g.fillStyle = 'rgba(20,20,20,.7)'; for (const [x, y, r] of pits) { g.beginPath(); g.ellipse(x, y, r * 0.6, r * 1.6, 0, 0, 7); g.fill(); } g.strokeStyle = 'rgba(20,20,20,.8)'; g.lineWidth = 1.6; for (const [x, y, l, s] of checks) { g.beginPath(); for (let k = 0; k <= 12; k++) g.lineTo(x + (noise2(k * 0.7, s) - 0.5) * 16, y + l * k / 12); g.stroke(); } }, false);
  for (const t of [col, bump]) t.wrapS = t.wrapT = THREE.RepeatWrapping; return [col, bump];
}
function iceTex() { // rippled, rimed ice: bright = high and rough, streaked down the fall
  const W = 256, w = (x, y, a, b, o) => { const u = x / W * a, v = y / W * b, i = Math.floor(u), j = Math.floor(v), f = smooth(0, 1, u - i), g = smooth(0, 1, v - j), n = (p, q) => noise2(((p % a) + a) % a + o, ((q % b) + b) % b + o); return (n(i, j) * (1 - f) + n(i + 1, j) * f) * (1 - g) + (n(i, j + 1) * (1 - f) + n(i + 1, j + 1) * f) * g; };
  const t = canvasTex(W, W, g => { const d = g.createImageData(W, W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const v = 70 + 185 * clamp(w(x, y, 26, 5, 3) * 0.4 + w(x, y, 9, 14, 40) * 0.35 + w(x, y, 64, 40, 80) * 0.25); d.data.set([v, v, v, 255], (y * W + x) * 4); } g.putImageData(d, 0, 0); }, false); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function netTex() { const t = canvasTex(256, 256, (g, W) => { g.clearRect(0, 0, W, W); g.strokeStyle = '#5d6b58'; g.lineWidth = 3.4; for (let k = -8; k <= 16; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 256, 256); g.moveTo(k * 32, 0); g.lineTo(k * 32 - 256, 256); g.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

function createSmoke(ctx, at) {
  const n = 34, tex = canvasTex(128, 128, (g, W) => { const d = g.createImageData(W, W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const r = Math.hypot(x - 64, y - 64) / 64, v = clamp(1 - r) ** 1.4 * clamp(0.1 + 1.5 * (noise2(x / 17, y / 17) * 0.6 + noise2(x / 7 + 9, y / 7) * 0.4)); d.data.set([255, 255, 255, v * 255], (y * W + x) * 4); } g.putImageData(d, 0, 0); });
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv; const seed = new Float32Array(n * 2), R = rng(3); for (let k = 0; k < n; k++) { seed[k * 2] = k / n; seed[k * 2 + 1] = R(); } g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 2)); g.instanceCount = n;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, map: { value: tex }, col: { value: new THREE.Color(0.6, 0.64, 0.7) }, lit: { value: new THREE.Color(1, 0.85, 0.7) } },
    vertexShader: `attribute vec2 seed; uniform float t; varying vec2 vU; varying float vA; varying float vL; void main(){ float l = fract(seed.x + t * 0.055), a = seed.y * 6.28 + l * (seed.y - 0.5) * 4.0; float s = 0.28 + l * 2.6 + l * l * 1.8; vec3 c = vec3(l * l * 4.2 + l * 0.7 + sin(t * 0.35 + l * 7.0) * 0.3 * l, l * 7.5 - l * l * 1.8, l * l * 1.3 + (seed.y - 0.5) * l * 0.9);
      vU = uv; vA = smoothstep(0.0, 0.06, l) * pow(1.0 - l, 1.5) * 0.42; vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy; vL = clamp(0.5 - p.x * 0.6 + position.y * 0.3, 0.0, 1.0); vec4 m = modelViewMatrix * vec4(c, 1.0); m.xy += p * s; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 col, lit; varying vec2 vU; varying float vA, vL; void main(){ float a = texture2D(map, vU).a * vA; if (a < 0.003) discard; gl_FragColor = vec4(mix(col, lit, vL * 0.55), a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const m = new THREE.Mesh(g, mat); m.position.copy(at); m.frustumCulled = false; m.layers.set(ctx.LAYER_NOREFLECT); m.renderOrder = 5; m.name = 'smoke'; m.userData.t = mat.uniforms.t; return m;
}

export async function build(ctx) {
  const info = ISLAND_BY_ID.frostfang, group = new THREE.Group(); group.name = 'frostfang';
  const S = ctx.surfaces, R = rng(61), colliders = [], own = [];
  const mine = m => { own.push(m); return m; };
  // ---- materials ----
  const vc = { vertexColors: true }, cache = {};
  const iceT = iceTex(); own.push(iceT); const LAMP = 4.2, bone = boneTex(); own.push(...bone);
  const interior = interiorTex(), sign = signTex(), netT = netTex();
  const make = {
    deck: () => S.get('old_wood', vc), plank: () => S.get('old_wood', vc), timber: () => S.get('old_wood', { ...vc, tint: 0xc9b89f }), wood: () => S.get('wood', vc), cut: () => S.get('wood', { ...vc, tint: 0xf0d9b0 }), bark: () => S.get('bark', vc),
    red: () => S.get('painted', { ...vc, tint: 0xa12a1e }), white: () => S.get('painted', { ...vc, tint: 0xe9e6dc }), green: () => S.get('painted', { ...vc, tint: 0x25453a }), blue: () => S.get('painted', { ...vc, tint: 0x3c5f70 }), dark: () => S.get('painted', { ...vc, tint: 0x1b2b33 }),
    snow: () => S.get('snow', vc), stone: () => S.get('granite', vc), slate: () => S.get('roof_tile', vc), iron: () => S.get('iron', vc), brass: () => S.get('brass', vc), rope: () => S.get('rope', vc),
    ice: () => mine(new THREE.MeshPhysicalMaterial({ ...vc, color: 0xcfe6f0, roughness: 0.08, transparent: true, opacity: 0.62, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: true })),
    icefall: () => mine(new THREE.MeshPhysicalMaterial({ ...vc, color: 0xe6f1f6, roughness: 0.3, bumpMap: iceT, bumpScale: 2.2, roughnessMap: iceT, clearcoat: 0.6, clearcoatRoughness: 0.12, emissive: 0x2a5568, emissiveIntensity: 0.22 })),
    bone: () => mine(new THREE.MeshStandardMaterial({ ...vc, map: bone[0], bumpMap: bone[1], bumpScale: 1.6, roughness: 0.62 })),
    lampiron: () => S.get('iron', { ...vc, color: 0x2a2826 }),
    glow: () => mine(new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1, emissive: 0xffffff, emissiveMap: interior, emissiveIntensity: 1.7 })),
    pane: () => mine(new THREE.MeshPhysicalMaterial({ color: 0x0a0d10, roughness: 0.05, transparent: true, opacity: 0.16, clearcoat: 1 })),
    lamp: () => { const m = mine(new THREE.MeshStandardMaterial({ color: 0x3a2208, emissive: 0xff9434, emissiveIntensity: LAMP, roughness: 0.2 })); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'float core = pow(abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.5); totalEmissiveRadiance *= mix(vec3(0.16, 0.1, 0.05), vec3(1.15, 1.25, 1.3), core);'); }; return m; }, // a flame behind glass: hot in the middle, amber at the rim
    sign: () => mine(new THREE.MeshStandardMaterial({ map: sign, roughness: 0.75 })),
    net: () => mine(new THREE.MeshStandardMaterial({ ...vc, map: netT, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.95 })),
    float: () => mine(new THREE.MeshPhysicalMaterial({ ...vc, color: 0xffffff, roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.86 })),
    fish: () => mine(new THREE.MeshPhysicalMaterial({ ...vc, color: 0x8b98a0, roughness: 0.28, metalness: 0.25, clearcoat: 0.7 })),
  };
  const mat = n => cache[n] ||= make[n]();

  // ---- ground ----
  const ground = S.terrain({ layers: ['granite', 'snow', 'rock', 'soil'], tints: [0x9ba0a9, 0xffffff, 0x8b9096, 0xd9d4d2], scale: [0.6, 1, 1, 1], vertexColors: true });
  group.add(buildTerrain(ground));
  const rocks = rockList(); group.add(buildRocks(rocks, ground));
  for (const r of rocks) { const top = r.y + r.s * r.sy * 0.75; if (r.s > 0.45 && top > 0.2 && heightAt(r.x, r.z) > -0.6) colliders.push({ x: r.x, z: r.z, r: r.s * 0.82 * Math.max(1, (r.sx || 1) * 0.92), top: top - 0.35 }); }
  const iceMat = mine(new THREE.MeshPhysicalMaterial({ vertexColors: true, color: 0xe8f4fa, roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.15, side: THREE.DoubleSide, emissive: 0x0d3040, emissiveIntensity: 0.25 }));
  const floes = buildFloes(ctx, S.get('snow', { ...vc }), iceMat); group.add(floes.group);

  // ---- built things ----
  const K = new Kit(71), gyShop = heightAt(13.5, 19) - 0.02, shop = buildShop(K, gyShop, heightAt), shed = buildBoathouse(K), pier = buildPier(K, heightAt), gateY = heightAt(0, 30.1), gateLamp = buildGate(K, gateY);
  colliders.push(...pier.colliders, { x: -2.45, z: 30.1, r: 0.3 }, { x: 2.45, z: 30.1, r: 0.3 });
  const fishes = []; buildRack(K, -17.5, 11.2, 0.35, heightAt, fishes); buildRack(K, -16.2, 15.6, 0.28, heightAt, fishes);
  for (const [x, z, a] of [[-17.5, 11.2, 0.35], [-16.2, 15.6, 0.28]]) for (let k = -3; k <= 3; k++) colliders.push({ x: x + Math.cos(a) * k * 0.85, z: z - Math.sin(a) * k * 0.85, r: 0.8 });
  const bx = -7, bz = -19, beacon = buildBeacon(K, heightAt(bx, bz), bx, bz); colliders.push({ x: bx, z: bz, r: 1.1 });
  buildIcefall(K, heightAt, FALL);
  for (let z = -3.1; z > -12; z -= 0.9) for (const x of [3, 4, 5, 6]) colliders.push({ x, z, r: 0.55 }); // nobody climbs a frozen waterfall
  K.build(mat, group);

  // walls and counter as rows of circles
  const c = Math.cos(SHOP.yaw), s = Math.sin(SHOP.yaw), L = (x, z) => [SHOP.x + x * c + z * s, SHOP.z - x * s + z * c], row = (x0, z0, x1, z1, r) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (r * 1.1))); for (let k = 0; k <= n; k++) { const [x, z] = L(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n); colliders.push({ x, z, r }); } };
  row(-3.2, 1.95, 3.2, 1.95, 0.5); row(-3.2, -2, 3.2, -2, 0.5); row(-3.2, -2, -3.2, 2, 0.5); row(3.2, -2, 3.2, 2, 0.5); row(0, 0, 0, 0, 1.6); row(-3.35, 4.36, 0.55, 4.36, 0.16); row(-3.7, 2.7, -3.7, 4.6, 0.2); row(3.65, 2.7, 3.65, 4.6, 0.16); row(4.1, 0, 4.1, 1.6, 0.4);
  for (let z = 29.6; z <= 37.4; z += 0.7) for (const x of [-16.4, -14, -11.6]) colliders.push({ x, z, r: x === -14 ? 1.2 : 0.62 });

  { // stockfish, one instanced body
    // headless cod, split and dried stiff, tied by the tail: a fan above the string, a wrist, a flat wrinkled body, a ragged neck
    const seg = 9, prof = [[0.075, 0.05, 0.003], [0.035, 0.03, 0.004], [-0.01, 0.013, 0.01], [-0.09, 0.02, 0.012], [-0.2, 0.038, 0.018], [-0.32, 0.054, 0.024], [-0.44, 0.063, 0.027], [-0.54, 0.055, 0.024], [-0.6, 0.041, 0.018], [-0.585, 0.02, 0.008]], P = [], C = [], I = [];
    prof.forEach(([y, w, d], r) => { for (let k = 0; k <= seg; k++) { const a = (k % seg) / seg * 6.283, cx = Math.cos(a), sz = Math.sin(a), nz = noise2(cx * 2 + r * 1.7, sz * 2 + 5), open = clamp((sz - 0.35) * 2) * smooth(-0.12, -0.3, y), wr = 1 + (nz - 0.5) * 0.35; P.push(cx * w * wr + 0.012 * Math.sin(y * 11), y + (r === 0 ? -0.028 * (1 - Math.abs(cx)) : r >= 8 ? (nz - 0.5) * 0.05 : 0), sz * d * wr * (1 - open * 1.5) + 0.016 * Math.sin(y * 7)); const v = (0.62 + 0.5 * nz) * (1 - open * 0.55) * (r === 9 ? 0.4 : 1) * (sz < -0.5 ? 0.78 : 1); C.push(v, v * (r < 2 ? 0.86 : 0.95), v * (r < 2 ? 0.68 : 0.86)); } });
    for (let r = 0; r < prof.length - 1; r++) for (let k = 0; k < seg; k++) { const o = r * (seg + 1) + k, e = o + seg + 1; I.push(o, o + 1, e, o + 1, e + 1, e); }
    for (const [y0, y1, z, h] of [[-0.16, -0.27, -0.014, -0.035], [-0.31, -0.45, -0.024, -0.04]]) { const o = P.length / 3; P.push(0.01, y0, z, 0.01, y1, z, 0.012, y1 - 0.03, z + h, 0.012, (y0 + y1) / 2, z + h * 0.8); for (let k = 0; k < 4; k++) C.push(0.5, 0.42, 0.33); I.push(o, o + 1, o + 2, o, o + 2, o + 3); } // dried back fins
    const src = { geometry: new THREE.BufferGeometry(), material: mine(new THREE.MeshPhysicalMaterial({ vertexColors: true, color: 0xc09a63, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5, side: THREE.DoubleSide })) }; src.geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); src.geometry.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); src.geometry.setIndex(I); src.geometry.computeVertexNormals();
    const im = new THREE.InstancedMesh(src.geometry, src.material, fishes.length), o = new THREE.Object3D(), col = new THREE.Color(); im.castShadow = im.receiveShadow = true; im.name = 'stockfish';
    fishes.forEach((f, i) => { o.position.set(f.x, f.y, f.z); o.rotation.set(f.t, f.ry, 0, 'YXZ'); o.scale.setScalar(f.s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.setHSL(0.09 + R() * 0.03, 0.2 + R() * 0.25, 0.55 + R() * 0.25)); }); im.computeBoundingSphere(); group.add(im);
  }

  // ---- plants ----
  { const spots = [], ok = (x, z, r) => pathD(x, z) > r + 1.2 && FLATS.every(f => Math.hypot(x - f[0], z - f[1]) > f[2] * 0.82 + r) && !rocks.some(q => q.s > 0.8 && Math.hypot(q.x - x, q.z - z) < q.s * 0.75) && Math.hypot(x - bx, z - bz) > 4 && !(Math.abs(x - 4.5) < 3.2 && z > -14 && z < 1) && !(z > 26 && x > -20 && x < 5) && Math.hypot(x + 17, z - 13.5) > 6.5 && !(z > 17 && x > 1 && x < 17) && !(z > 4 && z < 20 && Math.abs(x) < 8);
    for (let k = 0; k < 6000 && spots.length < 60; k++) { const a = R() * 6.283, r = Math.sqrt(R()) * 42, x = Math.cos(a) * r, z = Math.sin(a) * r, y = heightAt(x, z); if (y < 1.25 || !ok(x, z, 1.6) || noise2(x / 11 + 30, z / 11) < 0.36) continue; const sl = Math.hypot(heightAt(x + 0.6, z) - heightAt(x - 0.6, z), heightAt(x, z + 0.6) - heightAt(x, z - 0.6)) / 1.2; if (sl > 1.1) continue; const s = 0.55 + R() * 0.65; if (spots.some(q => Math.hypot(q.x - x, q.z - z) < 1.7 * (q.s + s) * 0.8)) continue; spots.push({ x, z, y: y - 0.12 - sl * 0.15, s, rot: R() * 6.28, rx: (R() - 0.5) * 0.05, rz: (R() - 0.5) * 0.05 }); }
    for (const q of spots) { const t = ctx.flora.pine({ height: 4 + q.s * 5.5, seed: 1 + (q.rot * 3 | 0) % 5, snow: true }); t.position.set(q.x, q.y, q.z); t.rotation.set(q.rx, q.rot, q.rz); group.add(t); }
    for (const q of spots) colliders.push({ x: q.x, z: q.z, r: Math.max(0.4, Math.min(0.16 * (4 + q.s * 5.5), pathD(q.x, q.z) - 1)) }); // out at the boughs, not the trunk: nobody wants a face full of needles
    for (const [x, z, h, sd] of [[7.5, 27.5, 4.2, 3], [-9, 21, 3.6, 5], [22, 24, 4.6, 8], [-24, 20, 3.8, 9]]) { const t = ctx.flora.deadTree({ height: h, seed: sd }); t.position.set(x, heightAt(x, z) - 0.08, z); group.add(t); colliders.push({ x, z, r: 0.25 }); }
    const tuft = []; for (let k = 0; k < 9000 && tuft.length < 900; k++) { const a = R() * 6.283, r = Math.sqrt(R()) * 40, x = Math.cos(a) * r, z = Math.sin(a) * r, y = heightAt(x, z); if (y < 0.8 || y > 6 || pathD(x, z) < 1.0 || noise2(x / 3.5 + 50, z / 3.5) < 0.62) continue; if (Math.abs(x + 14) < 3.4 && z > 28.5) continue; const lx = (x - SHOP.x) * c - (z - SHOP.z) * s, lz = (x - SHOP.x) * s + (z - SHOP.z) * c; if (Math.abs(lx) < 4.6 && lz > -3.2 && lz < 5.4) continue; tuft.push({ x, y: y - 0.04, z, s: 0.6 + R() * 0.7 }); }
    group.add(ctx.flora.grass({ points: tuft, height: 0.42, color: 0xa08a58, seed: 4 }));
  }

  // ---- two flat ice pans off the landing, where the seals haul out ----
  const pans = [[-10.5, 47, 2.6, 0.4], [12.5, 41, 2.1, 2.3]].map(([x, z, rad, ph], n) => {
    const geo = new THREE.LatheGeometry([[0.001, -0.42], [0.55, -0.4], [0.9, -0.2], [1, 0.05], [0.95, 0.14], [0.82, 0.19], [0.4, 0.195], [0.001, 0.2]].map(([u, v]) => new THREE.Vector2(u * rad, v)), 40);
    const p = geo.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 0.82 + 0.36 * noise2(Math.cos(a) * 2.2 + n * 7, Math.sin(a) * 2.2), y = p.getY(i), t = clamp((y + 0.3) / 0.45); p.setXYZ(i, p.getX(i) * k * 1.15, y, p.getZ(i) * k * 0.85); col.set([0.2 + 0.78 * t, 0.46 + 0.53 * t, 0.56 + 0.45 * t], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, S.get('snow', { ...vc })); m.position.set(x, 0, z); m.rotation.y = ph; m.castShadow = m.receiveShadow = true; m.name = 'ice-pan'; group.add(m);
    return { m, x, z, ph };
  });
  const haulouts = [[0, -0.9, 0.3, 1.9], [0, 0.8, -0.35, 4.4], [1, 0, 0.1, 5.3]].map(([i, dx, dz, yaw]) => ({ x: pans[i].x + dx, y: 0.19, z: pans[i].z + dz, yaw, pan: pans[i] }));

  // ---- people, boats, light, smoke ----
  const vendor = createVendor(ctx, 'frostfang'); vendor.object.position.set(info.vendor.x, shop.floor, info.vendor.z); vendor.object.rotation.y = SHOP.yaw; group.add(vendor.object);
  const boats = [], addBoat = async (kind, x, y, z, yaw, pitch = 0, float = true) => { try { const { createBoat } = await import('../../sea/boats.js'); const b = await createBoat(ctx, kind, {}); b.object.position.set(x, y, z); b.object.rotation.set(pitch, yaw, 0, 'YXZ'); group.add(b.object); boats.push({ b, x, z, yaw, float }); } catch (e) { console.warn('frostfang boat', kind, e); } };
  await addBoat('rowboat', -14, 0.72, 38.6, 0, 0.36, false); await addBoat('cruiser', 6.9, 0, 63.5, 0);
  const lights = [[shop.lamps[0], 7, 9], [gateLamp, 9, 11], [pier.lamp, 6, 9], [shed.lamp, 5, 8]].map(([p, i, d]) => { const l = new THREE.PointLight(0xffa65c, i, d, 1.8); l.position.copy(p); l.userData.i = i; group.add(l); return l; });
  const smoke = createSmoke(ctx, shop.smoke); group.add(smoke);
  const mountains = await createMountains(ctx); group.add(mountains.group);

  const lamp = mat('lamp'), o3 = new THREE.Vector3();
  return {
    group, heightAt,
    decks: [
      { x: 0, z: (PIER.z0 - 0.4 + PIER.z1) / 2, w: PIER.w, l: PIER.z1 - PIER.z0 + 0.4, yaw: 0, y: PIER.y, surface: 'wood' },
      { x: 0, z: PIER.head.z, w: PIER.head.w, l: PIER.head.l, yaw: 0, y: PIER.y, surface: 'wood' },
      { x: L(0, 3.68)[0], z: L(0, 3.68)[1], w: SHOP.w + 0.3, l: 2.36, yaw: SHOP.yaw, y: shop.floor, surface: 'wood' },
      { x: L(2.3, 5.1)[0], z: L(2.3, 5.1)[1], w: 1.6, l: 0.55, yaw: SHOP.yaw, y: shop.floor - 0.18, surface: 'wood' },
    ],
    colliders, life: { haulouts },
    spawn: { x: info.spawn.x, z: info.spawn.z, yaw: Math.PI }, vendor: { x: info.vendor.x, z: info.vendor.z, yaw: SHOP.yaw }, mooring: { x: 6.9, z: 63.5, yaw: 0 },
    interactables: [
      { id: 'vendor', pos: new THREE.Vector3(info.vendor.x, shop.floor, info.vendor.z), radius: 3.6, label: `Talk to ${info.vendorName}`, action: () => ctx.events.emit('vendor:open') },
      { id: 'boat', pos: new THREE.Vector3(4.2, PIER.y, 64), radius: 3.2, label: 'Boat passage', action: () => ctx.events.emit('passage:open') },
    ],
    update(dt, t) {
      vendor.update(dt, t); mountains.update(); floes.update(t); smoke.userData.t.value = t;
      for (const q of pans) q.m.position.y = (ctx.water.heightAt(q.x, q.z) || 0) * 0.8;
      for (const h of haulouts) h.y = h.pan.m.position.y + 0.19; // the seals ride their ice
      const f = 1 + 0.07 * Math.sin(t * 9.1) * Math.sin(t * 3.7) + 0.05 * Math.sin(t * 17.3); for (const l of lights) l.intensity = l.userData.i * f; lamp.emissiveIntensity = LAMP * f;
      for (const q of boats) { q.b.update?.(dt, t); if (q.float) { q.b.object.position.y = ctx.water.heightAt(q.x, q.z) * 0.8; ctx.water.normalAt?.(q.x, q.z, o3); q.b.object.rotation.set((o3.z || 0) * 0.4 + Math.sin(t * 0.8) * 0.008, q.yaw, -(o3.x || 0) * 0.4 + Math.sin(t * 0.63) * 0.015, 'YXZ'); } }
    },
    dispose() { smoke.material.uniforms.map.value.dispose(); for (const q of boats) q.b.dispose?.(); mountains.dispose(); interior.dispose(); netT.dispose(); for (const m of own) m.dispose(); },
  };
}
