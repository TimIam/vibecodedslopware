// Lanterns (instanced, swaying), Mei's stall, sampans, crates and harbour clutter for Lantern Harbor.
import * as THREE from 'three';
import { rng } from '../../core/util.js';
import { lanternTexture } from './lantern_kit.js';
import { TIMBER, RED, STONE, TILE, AMBER, GOLD, EMBER, CREAM, JADE, slope, ridge, noren, goods, win } from './lantern_houses.js';

// ---- lanterns ------------------------------------------------------------------------------------------------------
const KINDS = { // radius profile over height 0..1 (from the top), nominal radius and height in metres
  round: { r: 0.21, h: 0.36, f: t => 0.42 + 0.58 * Math.pow(Math.sin(Math.PI * t), 0.55) },
  long: { r: 0.15, h: 0.52, f: t => 0.55 + 0.45 * Math.pow(Math.sin(Math.PI * t), 0.32) },
  gourd: { r: 0.2, h: 0.5, f: t => 0.4 + 0.6 * Math.pow(Math.sin(Math.PI * Math.pow(t, 1.5)), 0.6) },
};
export function createLanterns(kit, clock) {
  const list = { round: [], long: [], gourd: [] }, R = rng(515);
  // hang point (x,y,z) in the current kit frame
  function hang(x, y, z, { kind = 'round', size = 1, color = AMBER, power = 1, art = -1, cord = 0.1, range = 9, bright = 1 } = {}) {
    const p = kit.world(x, y, z); list[kind].push({ p, size, color, art: art < 0 ? Math.floor(R() * 4) : art, cord, bright: bright * (0.8 + R() * 0.4), yaw: R() * 6.3 });
    kit.lamp(x, y - cord - KINDS[kind].h * size * 0.6, z, color, power * size * size * 1.5, range);
  }
  function build(group) {
    const map = lanternTexture(), sway = { uTime: clock };
    const patch = (m, paper) => { m.onBeforeCompile = sh => {
      sh.uniforms.uTime = sway.uTime;
      sh.vertexShader = 'uniform float uTime; attribute vec2 aArt; varying float vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 o = instanceMatrix[3].xyz; float ph = o.x * 1.7 + o.z * 2.3, gust = 0.6 + 0.4 * sin(uTime * 0.31 + o.x * 0.05);
          float a = (sin(uTime * 1.5 + ph) * 0.055 + sin(uTime * 2.7 + ph * 1.9) * 0.02) * gust, b = cos(uTime * 1.2 + ph * 1.3) * 0.045 * gust;
          vH = uv.y; transformed.x += transformed.y * a; transformed.z += transformed.y * b; }`)
        .replace('#include <uv_vertex>', '#include <uv_vertex>' + (paper ? '\n vEmissiveMapUv = vec2(fract(aArt.x) , 0.0) + vec2(uv.x * 0.5, uv.y * 0.5); vEmissiveMapUv.x = mod(aArt.x, 2.0) * 0.5 + uv.x * 0.5; vEmissiveMapUv.y = floor(aArt.x * 0.5) * 0.5 + uv.y * 0.5; vBright = aArt.y;' : ''));
      if (paper) {
        sh.vertexShader = 'varying float vBright;\n' + sh.vertexShader;
        sh.fragmentShader = 'varying float vBright; varying float vH;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float face = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
            vec3 hot = mix(pow(vColor.rgb, vec3(1.45)), vec3(1.0, 0.86, 0.6), 0.26 * pow(face, 2.0) * smoothstep(0.05, 0.5, vH) );
            totalEmissiveRadiance *= hot * vBright * (0.45 + 0.75 * pow(face, 1.3)); }`);
      } else sh.vertexShader = sh.vertexShader;
    }; m.customProgramCacheKey = () => 'lantern-' + paper; return m; };
    const paper = patch(new THREE.MeshStandardMaterial({ color: 0x40302a, roughness: 0.75, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 1.75 }), true);
    const dark = patch(new THREE.MeshStandardMaterial({ color: 0x1c1310, roughness: 0.6 }), false);
    const q = new THREE.Object3D(), c = new THREE.Color();
    for (const [kind, a] of Object.entries(list)) {
      if (!a.length) continue;
      const K = KINDS[kind], prof = [], seg = 15, N = 16;
      for (let i = 0; i <= N; i++) { const t = i / N; prof.push(new THREE.Vector2(K.r * K.f(t) * (i % 2 ? 1 : 0.965), -K.h * t)); }
      const g = new THREE.LatheGeometry(prof.reverse(), seg); // bottom to top
      const cap = new THREE.CylinderGeometry(K.r * K.f(0) * 1.06, K.r * K.f(0) * 1.06, 0.035, 14, 1), foot = cap.clone(); foot.translate(0, -K.h, 0);
      const cord = new THREE.CylinderGeometry(0.006, 0.006, 1, 4).translate(0, 0.5, 0), tas = new THREE.CylinderGeometry(0.006, 0.02, 0.2, 6).translate(0, -K.h - 0.14, 0), knot = new THREE.SphereGeometry(0.022, 8, 6).translate(0, -K.h - 0.045, 0);
      cord.scale(1, 0.14, 1);
      const merged = mergeSimple([cap, foot, cord, tas, knot]);
      const A = new THREE.InstancedMesh(g, paper, a.length), B = new THREE.InstancedMesh(merged, dark, a.length), art = new Float32Array(a.length * 2);
      a.forEach((l, i) => { q.position.set(l.p.x, l.p.y - l.cord * l.size, l.p.z); q.rotation.set(0, l.yaw, 0); q.scale.setScalar(l.size); q.updateMatrix(); A.setMatrixAt(i, q.matrix); B.setMatrixAt(i, q.matrix); A.setColorAt(i, c.setRGB(l.color[0], l.color[1], l.color[2])); art[i * 2] = l.art; art[i * 2 + 1] = l.bright; });
      const at = new THREE.InstancedBufferAttribute(art, 2); g.setAttribute('aArt', at); merged.setAttribute('aArt', at);
      A.frustumCulled = B.frustumCulled = false; A.name = 'lanterns-' + kind; group.add(A, B);
    }
  }
  // a string of lanterns on a sagging cord between two points
  function string(a, b, n, sagm = 0.7, o = {}) {
    const pts = kit.sag(a, b, sagm, 14); kit.tube('rope', pts.map(p => p.clone().applyMatrix4(kit.frame)), 0.011, 4, { col: [0.25, 0.2, 0.17] });
    const cols = o.colors || [AMBER, AMBER, EMBER, GOLD];
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - sagm * 4 * t * (1 - t), z = a[2] + (b[2] - a[2]) * t; hang(x, y, z, { kind: o.kinds ? o.kinds[i % o.kinds.length] : 'round', size: (o.size || 1) * (0.9 + R() * 0.25), color: cols[(i * 7 + (o.shift || 0)) % cols.length], power: o.power ?? 0.8, cord: 0.05 + R() * 0.08 }); }
  }
  return { hang, string, build, list };
}
function mergeSimple(gs) {
  const p = [], n = [], u = [], ix = []; let v = 0;
  for (const g of gs) { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); u.push(...g.attributes.uv.array); for (const i of g.index.array) ix.push(i + v); v += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
}

// ---- posts, stone lanterns -------------------------------------------------------------------------------------------
export function lampPost(K, L, x, y, z, yaw = 0, { h = 2.7, color = AMBER, kind = 'long', two = false, wood = TIMBER, power = 1.5, size = 1.15 } = {}) {
  K.push({ x, y, z, ry: yaw }); K.box('stone', 0.34, 0.3, 0.34, { y: 0.1 }, STONE, 0.04); K.box('timber', 0.13, h + 0.11, 0.13, { y: h / 2 + 0.255 }, K.tint(wood, 0.15), 0.02);
  for (const s of two ? [-1, 1] : [1]) { K.box('timber', 0.08, 0.08, 0.72, { y: h - 0.02, z: s * 0.3 }, wood, 0.015); K.box('timber', 0.05, 0.05, 0.5, { y: h - 0.24, z: s * 0.2, rx: -s * 0.8 }, wood, 0.01); L.hang(0, h - 0.06, s * 0.56, { kind, color, power, size, cord: 0.08 }); }
  for (const s of [1, -1]) { K.box('timber', 0.27, 0.03, 0.62, { y: h + 0.27, x: s * 0.115, z: 0.06, rz: -s * 0.5 }, wood, 0.01); K.box('timber', 0.05, 0.05, 0.62, { y: h + 0.34, z: 0.06 }, wood, 0.01); }
  K.pop();
}
export function stoneLantern(K, x, y, z, k = 1, yaw = 0) {
  K.push({ x, y, z, ry: yaw }); const c = K.tint(STONE.map(a => a * 0.9), 0.1);
  K.lathe('stone', [[0, 0], [0.42 * k, 0], [0.42 * k, 0.12 * k], [0.3 * k, 0.2 * k], [0.16 * k, 0.26 * k], [0.14 * k, 0.6 * k], [0.17 * k, 0.64 * k], [0.14 * k, 0.68 * k], [0.15 * k, 1.0 * k], [0.34 * k, 1.14 * k], [0.34 * k, 1.22 * k], [0, 1.22 * k]], 6, { col: c });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; K.box('stone', 0.07 * k, 0.36 * k, 0.07 * k, { x: Math.sin(a) * 0.27 * k, z: Math.cos(a) * 0.27 * k, y: 1.4 * k, ry: a }, c); K.push({ ry: i * Math.PI / 2 }); win(K, 0.32 * k, 0.34 * k, 0, 1.4 * k, 0.165 * k, 0, 1.25, { frame: false, power: 0, u0: 0.2, u1: 0.8 }); K.pop(); }
  K.lathe('stone', [[0, 0], [0.5 * k, 0.02 * k], [0.52 * k, 0.1 * k], [0.3 * k, 0.24 * k], [0.12 * k, 0.4 * k], [0.13 * k, 0.48 * k], [0.09 * k, 0.6 * k], [0, 0.68 * k]], 6, { at: { y: 1.57 * k }, col: c, rFn: (u, j) => j > 0 && j < 4 ? 1 + 0.08 * Math.cos(u * 6 * Math.PI * 2) : 1 });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; K.lamp(Math.sin(a) * 0.5 * k, 1.35 * k, Math.cos(a) * 0.5 * k, GOLD, 0.7 * k, 6); }
  K.pop();
}

// ---- clutter -----------------------------------------------------------------------------------------------------------
export function crate(K, x, y, z, yaw = 0, s = 0.62, fill = null) {
  const h = s * 0.62, w = s * 1.25, c = K.tint([0.95, 0.75, 0.55], 0.25); K.push({ x, y, z, ry: yaw });
  for (let r = 0; r < 3; r++) for (const q of [1, -1]) { K.box('timber', w, h / 3 - 0.02, 0.022, { y: (r + 0.5) * h / 3, z: q * s / 2 }, K.tint(c, 0.15), 0.005); K.box('timber', 0.022, h / 3 - 0.02, s, { y: (r + 0.5) * h / 3, x: q * w / 2 }, K.tint(c, 0.15), 0.005); }
  for (const a of [1, -1]) for (const b of [1, -1]) K.box('timber', 0.05, h + 0.02, 0.05, { x: a * (w / 2 - 0.03), y: h / 2, z: b * (s / 2 - 0.03) }, c, 0.008);
  if (fill === 'fish') { K.box('ice', w - 0.06, 0.1, s - 0.06, { y: h * 0.72 }, [0.9, 0.95, 1], 0.03, 0.012); for (let i = 0; i < 7; i++) fishBody(K, (i / 6 - 0.5) * (w - 0.24), h * 0.87, (K.R() - 0.5) * 0.08, Math.PI / 2 + (K.R() - 0.5) * 0.5, s * 0.72, [[0.6, 0.7, 0.8], [0.9, 0.45, 0.35], [0.45, 0.55, 0.62]][i % 3]); }
  else for (let i = 0; i < 6; i++) K.box('timber', w / 6 - 0.01, 0.02, s, { x: ((i + 0.5) / 6 - 0.5) * w, y: h + 0.01 }, K.tint(c, 0.2), 0.004);
  K.pop(); return h;
}
export function fishBody(K, x, y, z, yaw, L, col, rx = 0) { // market fish lying on its side: length X (head at -X), back at +Z
  K.push({ x, y, z, ry: yaw, rx }); const f = t => 0.132 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.966 + 0.001), 0.66)), 0.78) + 0.006;
  const around = u => u < 0.5 ? u * 2 : 2 - u * 2;
  K.grid('fishskin', 10, 9, (u, v) => { const a = -u * Math.PI * 2; return [(v - 0.5) * L * 0.86, Math.sin(a) * f(v) * L * 0.4, Math.cos(a) * f(v) * L]; }, { col, uvf: (u, v) => [0.01 + v * 0.8, 1 - around(u)] });
  const fin = (fn, nu, nv) => K.grid('fishskin', nu, nv, fn, { col: col.map(c => c * 0.75), both: true, uvf: (u, v) => [0.83 + v * 0.16, u] });
  fin((u, v) => { const q = u * 2 - 1; return [(0.41 + v * (0.08 + 0.11 * Math.abs(q))) * L, 0.004, q * (0.022 + v * 0.15) * L]; }, 6, 2);
  fin((u, v) => { const t = 0.3 + u * 0.42; return [(t - 0.5 + v * 0.05) * L * 0.86, 0, (f(t) * 0.94 + v * 0.075 * Math.sin(Math.PI * Math.pow(u, 0.6) * 0.96 + 0.06)) * L]; }, 6, 1);
  fin((u, v) => { const t = 0.56 + u * 0.2; return [(t - 0.5 + v * 0.05) * L * 0.86, 0, -(f(t) * 0.94 + v * 0.06 * Math.sin(Math.PI * u * 0.8 + 0.4)) * L]; }, 4, 1); K.pop();
}
export function fishTexture() { // side view: back at the top, belly at the bottom, fins at the right edge
  const c = document.createElement('canvas'), R = rng(66); c.width = 1024; c.height = 256; const g = c.getContext('2d'), d = g.createLinearGradient(0, 0, 0, 256); d.addColorStop(0, '#30353d'); d.addColorStop(0.16, '#5c636c'); d.addColorStop(0.4, '#a9adb2'); d.addColorStop(0.55, '#d8d6d2'); d.addColorStop(0.7, '#f4eee6'); d.addColorStop(1, '#fffaf4'); g.fillStyle = d; g.fillRect(0, 0, 1024, 256);
  for (let y = 0; y < 230; y += 8) for (let x = 215 + (y / 8 % 2) * 6; x < 800; x += 12) { g.strokeStyle = `rgba(40,40,50,${0.32 - y * 0.001})`; g.beginPath(); g.arc(x, y, 6.5, 1.8, 4.5, false); g.stroke(); if (R() < 0.3) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x - 3, y - 2, 4, 3); } }
  for (let i = 0; i < 420; i++) { g.fillStyle = R() < 0.6 ? 'rgba(20,26,34,.16)' : 'rgba(255,255,255,.14)'; g.beginPath(); g.ellipse(R() * 830, Math.pow(R(), 1.5) * 200, 2 + R() * 9, 1 + R() * 5, 0, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(30,32,40,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(205, 92); g.bezierCurveTo(400, 70, 600, 112, 820, 118); g.stroke();
  // head: gill plate as a soft crease, cheek sheen, blood at the gill edge, a closed mouth
  const hd = g.createLinearGradient(0, 0, 200, 0); hd.addColorStop(0, 'rgba(60,62,70,.5)'); hd.addColorStop(1, 'rgba(120,122,130,.05)'); g.fillStyle = hd; g.fillRect(0, 0, 205, 200); g.filter = 'blur(4px)'; g.strokeStyle = 'rgba(30,16,18,.6)'; g.lineWidth = 8; g.beginPath(); g.arc(112, 140, 90, -0.95, 0.95); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 6; g.beginPath(); g.arc(103, 140, 88, -0.8, 0.8); g.stroke(); g.strokeStyle = 'rgba(140,30,25,.35)'; g.lineWidth = 6; g.beginPath(); g.arc(119, 140, 90, -0.5, 0.8); g.stroke(); g.strokeStyle = 'rgba(40,30,32,.35)'; g.lineWidth = 4; g.beginPath(); g.arc(70, 138, 62, -0.6, 0.9); g.stroke(); g.filter = 'none'; g.strokeStyle = 'rgba(30,18,18,.65)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(4, 146); g.quadraticCurveTo(30, 150, 48, 164); g.stroke();
  g.fillStyle = 'rgba(25,20,22,.6)'; g.beginPath(); g.ellipse(76, 104, 14, 20, 0, 0, 7); g.fill(); const ey = g.createRadialGradient(76, 104, 4, 76, 104, 17); ey.addColorStop(0, '#5a5038'); ey.addColorStop(1, '#c9b98a'); g.fillStyle = ey; g.beginPath(); g.ellipse(76, 104, 11.5, 17, 0, 0, 7); g.fill(); g.fillStyle = '#07070a'; g.beginPath(); g.ellipse(76, 104, 7, 11, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(73.5, 98, 2, 3, 0, 0, 7); g.fill();
  g.fillStyle = '#b9aca4'; g.fillRect(835, 0, 189, 256); g.strokeStyle = 'rgba(60,40,40,.55)'; g.lineWidth = 2.5; for (let y = 4; y < 256; y += 11) { g.beginPath(); g.moveTo(835, y); g.lineTo(1024, y + 3); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function barrel(K, x, y, z, s = 1, col = [0.8, 0.6, 0.45]) {
  const c = K.tint(col, 0.2); K.lathe('timber', [[0, 0], [0.24 * s, 0], [0.285 * s, 0.2 * s], [0.3 * s, 0.38 * s], [0.285 * s, 0.56 * s], [0.25 * s, 0.76 * s], [0.225 * s, 0.76 * s], [0.225 * s, 0.7 * s], [0, 0.7 * s]], 18, { at: { x, y, z }, col: c, colf: u => 0.8 + 0.35 * Math.abs(Math.sin(Math.floor(u * 18) * 5.3)) });
  for (const [h, r] of [[0.1, 0.268], [0.26, 0.297], [0.52, 0.294], [0.68, 0.27]]) K.lathe('metal', [[r * s, 0], [(r + 0.008) * s, 0.01], [(r + 0.008) * s, 0.04 * s], [r * s, 0.05 * s]], 18, { at: { x, y: y + h * s, z }, col: [0.35, 0.3, 0.26] });
}
export function jar(K, x, y, z, s = 1, col = [0.5, 0.33, 0.24]) { // thrown stoneware: raw clay foot, a glaze line that ran, throwing rings, a cord round the neck
  const ph = K.R() * 9, P = [[0, 0], [0.19, 0], [0.205, 0.03], [0.255, 0.11], [0.3, 0.2], [0.328, 0.31], [0.336, 0.42], [0.318, 0.53], [0.27, 0.63], [0.2, 0.7], [0.172, 0.735], [0.19, 0.775], [0.212, 0.8], [0.19, 0.812], [0.155, 0.78], [0.13, 0.7], [0, 0.58]];
  K.lathe('ceramic', P.map((a, i) => [a[0] * s * (1 + (i > 2 && i < 10 ? 0.008 * (i % 2 ? 1 : -1) : 0)), a[1] * s]), 22, { at: { x, y, z }, col: K.tint(col, 0.2), colf: (u, v, p) => { const h = p[1] / s, line = 0.24 + 0.05 * Math.sin(u * 12.57 + ph) + 0.05 * Math.sin(u * 31.4 + ph * 2), k = Math.min(1, Math.max(0, (h - line) / 0.05)), up = 0.75 + 0.7 * Math.max(0, h - 0.45); return v > 0.93 ? 0.25 : [0.95 * (1 - k) + up * k, 0.62 * (1 - k) + up * k, 0.48 * (1 - k) + up * k]; } });
  K.lathe('rope', [[0.176, 0.7], [0.196, 0.715], [0.196, 0.735], [0.176, 0.75]].map(a => [a[0] * s, a[1] * s]), 14, { at: { x, y, z }, col: [0.6, 0.45, 0.3] }); }
export function basket(K, x, y, z, s = 1) { K.lathe('straw', [[0, 0], [0.2, 0], [0.27, 0.3], [0.29, 0.31], [0.27, 0.33], [0.24, 0.3], [0.18, 0.04], [0, 0.04]].map(a => [a[0] * s, a[1] * s]), 20, { at: { x, y, z }, col: K.tint([0.85, 0.65, 0.45], 0.2), colf: (u, v) => 0.75 + 0.3 * ((Math.floor(u * 20) + Math.floor(v * 14)) % 2) }); }
export function coil(K, x, y, z, r = 0.3, n = 4, col = [0.8, 0.7, 0.55]) { const p = []; for (let i = 0; i <= n * 14; i++) { const a = i / 14 * Math.PI * 2, l = i / 14; p.push(K.world(x + Math.cos(a) * (r + 0.012 * Math.sin(a * 3.1)), y + 0.025 + l * 0.042, z + Math.sin(a) * (r - 0.02 * l))); } K.tube('rope', p, 0.026, 5, { col }); }
export function netPile(K, x, y, z, s = 0.8) { const ph = K.R() * 9; K.grid('straw', 18, 8, (u, v) => { const a = -u * Math.PI * 2, r = s * (1 - v) * (1 + 0.14 * Math.sin(a * 3 + ph) + 0.06 * Math.sin(a * 7)); return [x + Math.cos(a) * r, y + s * 0.42 * Math.pow(v, 0.7) * (1 + 0.15 * Math.sin(a * 2 + ph)) + 0.03 * Math.sin(a * 9 + v * 20), z + Math.sin(a) * r * 0.8]; }, { col: [0.17, 0.25, 0.24], uv: [4, 2] }); for (let i = 0; i < 9; i++) { const a = i * 2.4 + ph + K.R(), q = 0.2 + 0.7 * K.R(), r = s * q; K.lathe(i % 4 ? 'timber' : 'ceramic', [[0, 0], [0.04, 0.008], [0.056, 0.03], [0.056, 0.05], [0.04, 0.072], [0, 0.08]], 9, { at: { x: x + Math.cos(a) * r, y: y + s * 0.42 * Math.pow(1 - q, 0.7) - 0.02, z: z + Math.sin(a) * r * 0.8, rx: K.R() * 1.6 - 0.8, rz: K.R() * 1.6 - 0.8 }, col: i % 4 ? K.tint([0.75, 0.5, 0.3], 0.3) : [0.08, 0.26, 0.2] }); } }
export function dryRack(K, L, x, y, z, yaw = 0, w = 2.6) {
  K.push({ x, y, z, ry: yaw }); for (const s of [-1, 1]) for (const q of [-1, 1]) K.box('timber', 0.06, 2.1, 0.06, { x: s * w / 2, y: 1, z: q * 0.22, rx: -q * 0.2 }, TIMBER, 0.01);
  for (const h of [1.35, 1.95]) { K.box('timber', w + 0.4, 0.045, 0.045, { y: h, z: 0 }, [0.7, 0.52, 0.36], 0.01); const n = Math.floor(w / 0.2); for (let i = 0; i < n; i++) if (K.R() < 0.86) { const L2 = 0.28 + K.R() * 0.14; K.push({ x: ((i + 0.5) / n - 0.5) * w, y: h - 0.05 - L2 * 0.72, z: 0, rz: Math.PI / 2 + (K.R() - 0.5) * 0.14, ry: (K.R() - 0.5) * 0.7 }); fishBody(K, 0, 0, 0, 0, L2 * 1.15, K.tint([0.85, 0.62, 0.42], 0.3), Math.PI / 2); K.pop(); } } K.pop();
}
export function bench(K, x, y, z, yaw, w = 1.6) { K.push({ x, y, z, ry: yaw }); K.box('timber', w, 0.07, 0.4, { y: 0.44 }, [0.85, 0.62, 0.42], 0.015); for (const s of [-1, 1]) K.box('timber', 0.07, 0.42, 0.34, { x: s * (w / 2 - 0.18), y: 0.21 }, TIMBER); K.box('timber', w - 0.4, 0.06, 0.05, { y: 0.2 }, TIMBER); K.pop(); }
export function bollard(K, x, y, z) { K.lathe('metal', [[0, 0], [0.24, 0], [0.24, 0.05], [0.15, 0.1], [0.13, 0.32], [0.22, 0.42], [0.22, 0.49], [0.12, 0.54], [0, 0.55]].slice(0), 14, { at: { x, y, z }, col: [0.42, 0.38, 0.36] }); }

// ---- Mei's night-market stall. Front (customers) at +Z in the local frame ------------------------------------------------
export function meiStall(K, L) {
  const W = 4.4, D = 2.6, r = rng(88);
  K.box('timber', W + 0.3, 0.12, D + 0.2, { y: 0.03 }, [0.6, 0.45, 0.33], 0.02);
  for (const x of [-1, 1]) { K.box('red', 0.13, 2.75, 0.13, { x: x * W / 2, y: 1.4, z: 0.85 }, RED); K.box('red', 0.13, 3.1, 0.13, { x: x * W / 2, y: 1.55, z: -1.1 }, RED); K.box('red', 0.1, 0.1, 2.3, { x: x * W / 2, y: 2.55, z: -0.1 }, RED); }
  for (const z of [0.85, -1.1]) K.box('red', W + 0.5, 0.15, 0.12, { y: z > 0 ? 2.62 : 2.98, z }, RED);
  // canopy: striped cloth, sagging between battens
  K.grid('canopy', 32, 10, (u, v) => { const s = Math.abs(Math.sin(u * Math.PI * 4)); return [(u - 0.5) * (W + 0.9), 2.62 + v * 0.6 - s * 0.0 - (1 - s) * 0.0 - 0.09 * Math.sin(u * Math.PI * 4) ** 2 * Math.sin(v * Math.PI), 1.75 - v * 3.1]; }, { both: true, uvf: (u, v) => [u, v], col: [1, 1, 1] });
  for (let i = 0; i < 16; i++) { const p = i / 16, c = i % 2; K.grid('canopy', 3, 3, (u, v) => [(p + u / 16 - 0.5) * (W + 0.9), 2.62 - v * (0.26 + 0.09 * Math.sin(u * Math.PI)), 1.76 + 0.03 * Math.sin(v * 3 + i)], { flip: true, both: true, uvf: (u) => [(i + 0.05 + u * 0.9) / 16, 0.02], col: [1, 1, 1] }); }
  // counter: slatted front, thick top, ice bed with the night's catch on one half
  K.box('timber', W - 0.1, 0.08, 0.85, { y: 0.98, z: 0.62 }, [0.56, 0.41, 0.3], 0.025);
  for (let i = 0; i < 26; i++) K.box('timber', 0.11, 0.9, 0.045, { x: (i / 25 - 0.5) * (W - 0.35), y: 0.5, z: 0.94 }, K.tint([0.4, 0.27, 0.2], 0.24), 0.012);
  K.box('timber', W - 0.2, 0.9, 0.05, { y: 0.5, z: 0.89 }, [0.2, 0.14, 0.1]); for (const x of [-1, 1]) K.box('timber', 0.06, 0.92, 0.7, { x: x * (W / 2 - 0.1), y: 0.5, z: 0.6 }, [0.5, 0.34, 0.24]);
  // a shallow wooden tray heaped with crushed ice
  for (const q of [-1, 1]) { K.box('timber', 1.62, 0.13, 0.03, { x: -1.2, y: 1.085, z: 0.64 + q * 0.34 }, [0.5, 0.36, 0.26], 0.008); K.box('timber', 0.03, 0.13, 0.66, { x: -1.2 + q * 0.8, y: 1.085, z: 0.64 }, [0.5, 0.36, 0.26], 0.008); }
  K.grid('ice', 26, 12, (u, v) => { const e = Math.min(1, 6 * Math.min(u, 1 - u, v, 1 - v)); return [-1.2 + (u - 0.5) * 1.57 + (r() - 0.5) * 0.035 * e, 1.085 + 0.045 * e + r() * 0.03 * e, 0.64 - (v - 0.5) * 0.65 + (r() - 0.5) * 0.03 * e]; }, { col: [0.4, 0.49, 0.55], colf: () => 0.65 + r() * 0.5 }); for (let i = 0; i < 34; i++) K.box('ice', 0.03 + r() * 0.035, 0.028, 0.035, { x: -1.2 + (r() - 0.5) * 1.44, y: 1.15, z: 0.64 + (r() - 0.5) * 0.58, rx: r() * 3, ry: r() * 3 }, K.tint([0.62, 0.72, 0.78], 0.2), 0.008);
  const FC = [[0.6, 0.2, 0.15], [0.32, 0.4, 0.5], [0.52, 0.55, 0.58], [0.24, 0.31, 0.35]]; for (let i = 0; i < 6; i++) fishBody(K, -1.78 + i * 0.235, 1.175, 0.62 + (r() - 0.5) * 0.04, Math.PI / 2 + 0.78 + (r() - 0.5) * 0.16, 0.52 + r() * 0.1, FC[i % 4]);
  // tackle: rods standing in a rack, floats, reels in a tray, noodle pot
  for (let i = 0; i < 7; i++) { const x = 1.25 + i * 0.12; K.tube('timber', [K.world(x, 0.15, -0.95), K.world(x + 0.02, 1.2, -1.0), K.world(x + 0.06 * (i - 3) * 0.3, 2.45, -1.02)], 0.012, 5, { col: [[0.9, 0.55, 0.25], [0.3, 0.2, 0.15], [0.8, 0.25, 0.15]][i % 3], rf: v => 0.017 - 0.012 * v }); }
  K.box('timber', 1.0, 0.06, 0.12, { x: 1.6, y: 1.25, z: -1.0 }, TIMBER);
  for (let i = 0; i < 9; i++) K.lathe('ceramic', [[0, 0], [0.028, 0.02], [0.038, 0.055], [0.02, 0.1], [0.006, 0.12], [0.005, 0.2], [0, 0.2]], 8, { at: { x: 0.75 + (i % 5) * 0.14, y: 1.025, z: 0.5 + Math.floor(i / 5) * 0.22 }, col: [[0.6, 0.06, 0.03], [0.62, 0.36, 0.05], [0.55, 0.52, 0.45], [0.06, 0.26, 0.2]][i % 4], colf: (u, v) => v > 0.36 && v < 0.6 ? [0.95, 0.9, 0.8] : 1 });
  // between the ice and the floats: a scarred cutting board with the knife still on it, a stack of bowls, line spools
  K.box('timber', 0.46, 0.045, 0.3, { x: 0.02, y: 1.045, z: 0.62, ry: 0.12 }, [0.95, 0.78, 0.6], 0.012); fishBody(K, 0.02, 1.095, 0.56, 0.3, 0.34, [0.34, 0.42, 0.5]); K.box('metal', 0.2, 0.004, 0.035, { x: 0.02, y: 1.072, z: 0.7, ry: 0.35 }, [1.2, 1.25, 1.3], 0); K.box('timber', 0.11, 0.022, 0.026, { x: 0.165, y: 1.078, z: 0.647, ry: 0.35 }, [0.2, 0.12, 0.08], 0.006);
  for (let i = 0; i < 4; i++) K.lathe('ceramic', [[0, 0], [0.035, 0], [0.04, 0.014], [0.075, 0.04], [0.085, 0.07], [0.08, 0.071], [0.03, 0.022], [0, 0.02]], 16, { at: { x: 0.45, y: 1.02 + i * 0.024, z: 0.43 }, col: K.tint([0.2, 0.28, 0.36], 0.12), colf: (u, v) => v > 0.55 ? 1.5 : 1 });
  for (let i = 0; i < 4; i++) { const c = [[0.5, 0.12, 0.08], [0.6, 0.5, 0.3], [0.1, 0.2, 0.32], [0.16, 0.3, 0.2]][i], at = { x: 1.42 + (i % 2) * 0.1, y: 1.022 + (i > 1 ? 0.075 : 0), z: 0.42 }; K.lathe('timber', [[0, 0], [0.048, 0], [0.048, 0.012], [0.03, 0.014], [0.03, 0.058], [0.048, 0.06], [0.048, 0.072], [0, 0.072]], 12, { at, col: [0.7, 0.5, 0.34] }); K.lathe('rope', [[0.03, 0.013], [0.042, 0.018], [0.042, 0.054], [0.03, 0.059]], 12, { at, col: c }); }
  K.lathe('metal', [[0, 0], [0.2, 0], [0.24, 0.05], [0.24, 0.3], [0.26, 0.31], [0.2, 0.36], [0.05, 0.4], [0.05, 0.44], [0, 0.45]], 18, { at: { x: 1.85, y: 1.02, z: 0.62 }, col: [0.7, 0.62, 0.5] });
  // back shelves full of jars
  for (let s = 0; s < 3; s++) { K.box('timber', W - 1.6, 0.04, 0.3, { x: -0.65, y: 0.95 + s * 0.55, z: -1.02 }, TIMBER, 0.01); for (let i = 0; i < 10; i++) if (r() < 0.88) goods(K, -0.65 + (i / 9 - 0.5) * (W - 1.95) + (r() - 0.5) * 0.09, 0.97 + s * 0.55, -0.99 + r() * 0.08, r); for (let i = 0; i < 3; i++) K.grid('cloth', 1, 2, (u, v) => [-1.9 + (i + s * 0.35) * 0.85 + u * 0.13, 0.93 + s * 0.55 - v * 0.27, -0.862 + v * 0.02], { flip: true, uvf: (u, v) => [0.505 + u * 0.03, 0.96 - v * 0.05], col: K.tint([0.8, 0.72, 0.58], 0.15) }); }
  for (let i = 0; i < 17; i++) K.box('timber', W / 17 - 0.012, 2.9 - r() * 0.05, 0.03, { x: ((i + 0.5) / 17 - 0.5) * W, y: 1.45, z: -1.165 + r() * 0.012 }, K.tint([0.4, 0.3, 0.23], 0.3), 0.006);
  // the back is seen from the pier: battens, a dyed cloth, nets, stock waiting to be opened
  for (let i = 0; i <= 5; i++) K.box('timber', 0.08, 2.9, 0.05, { x: (i / 5 - 0.5) * (W - 0.1), y: 1.45, z: -1.2 }, [0.4, 0.28, 0.2], 0.012); for (const y of [0.35, 1.5, 2.7]) K.box('timber', W + 0.1, 0.1, 0.05, { y, z: -1.23 }, [0.4, 0.28, 0.2], 0.012);
  K.push({ ry: Math.PI }); noren(K, 1.9, 1.15, 0.2, 2.35, 1.3, 1, 3); crate(K, -1.7, 0, 1.75, 0.1, 0.64); crate(K, -1.62, 0.41, 1.75, -0.12, 0.58, 'fish'); barrel(K, 1.75, 0, 1.65, 1); jar(K, 1.15, 0, 1.7, 0.75); K.pop();
  L.hang(1.9, 2.72, -1.45, { kind: 'long', size: 1.1, color: EMBER, power: 1.6 }); L.hang(-1.9, 2.72, -1.45, { kind: 'long', size: 1.1, color: AMBER, power: 1.6 }); for (const x of [-1.9, 1.9]) K.box('red', 0.07, 0.07, 0.5, { x, y: 2.76, z: -1.3 }, RED);
  // lights
  for (let i = 0; i < 5; i++) L.hang((i / 4 - 0.5) * (W + 0.2), 2.5, 1.35, { kind: i % 2 ? 'long' : 'round', size: 0.74, color: i % 2 ? JADE : AMBER, power: 1.15, art: i % 2 ? 2 : 1, bright: 0.85 });
  L.hang(-0.9, 2.65, 0.05, { size: 0.62, color: CREAM, power: 1.7 }); L.hang(1.0, 2.65, 0.05, { size: 0.62, color: CREAM, power: 1.7 });
  // clutter at the feet
  crate(K, -2.75, 0, 0.7, 0.2, 0.62, 'fish'); crate(K, -2.8, 0, -0.2, -0.1, 0.66); crate(K, -2.76, 0.42, -0.24, 0.25, 0.58, 'fish'); barrel(K, 2.75, 0, 0.2, 1.05); basket(K, 2.7, 0, 0.9, 1.1); jar(K, 2.8, 0, -0.55, 0.9);
  for (const x of [-0.9, 0.3, 1.4]) { K.cyl('timber', 0.17, 0.17, 0.05, 12, { x, y: 0.5, z: 1.75 }, [0.8, 0.5, 0.35]); for (let a = 0; a < 3; a++) K.box('timber', 0.04, 0.52, 0.04, { x: x + Math.cos(a * 2.1) * 0.12, y: 0.25, z: 1.75 + Math.sin(a * 2.1) * 0.12, rx: Math.sin(a * 2.1) * -0.16, rz: Math.cos(a * 2.1) * 0.16 }, TIMBER, 0.008); }
}
export function canopyTexture() { // hand-dyed stripes
  const c = document.createElement('canvas'), R = rng(3); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#d9c9a2' : '#8d2417'; g.fillRect(i * 64, 0, 64, 512); }
  for (let i = 0; i < 5000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,240,210,.05)' : 'rgba(30,10,0,.07)'; g.fillRect(R() * 1024, R() * 512, 1.5, 10 + R() * 60); }
  for (let i = 0; i < 26; i++) { const x = R() * 1024, y = 260 + R() * 260, r = 20 + R() * 80, d = g.createRadialGradient(x, y, 2, x, y, r); d.addColorStop(0, 'rgba(50,25,10,.2)'); d.addColorStop(1, 'rgba(50,25,10,0)'); g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// the giant koi lantern over the stall: lit paper skin over hoops. Length along X, head at +X
export function koiLantern(K, x, y, z, len = 2.6, yaw = 0) {
  K.push({ x, y, z, ry: yaw });
  const f = t => 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(0.06 + t * 0.86, 0.62)), 0.85) + 0.02, bend = t => 0.14 * Math.sin(t * 5.2 + 0.6);
  K.grid('koi', 24, 28, (u, v) => { const a = -u * Math.PI * 2, r = f(v) * (len / 2.6) * (1 + 0.012 * Math.cos(v * 28 * Math.PI)); return [-(v - 0.42) * len, Math.sin(a) * r * 1.12, Math.cos(a) * r * 0.8 + bend(v)]; }, { flip: true, uvf: (u, v) => [v * 0.8, u] });
  const fin = (fn, nu = 8, nv = 4) => K.grid('koi', nu, nv, fn, { both: true, uvf: (u, v) => [0.82 + v * 0.17, u] });
  for (const s of [1, -1]) fin((u, v) => { const X = -0.56 * len - v * 0.3 * len, h = (0.03 + 0.24 * v) * len * (0.35 + 0.65 * u); return [X - u * u * 0.07 * len, s * h, bend(1) + Math.sin(v * 3 + u) * 0.09 * v]; });
  fin((u, v) => [(0.16 - u * 0.42) * len, (f(0.28 + u * 0.4) * 1.05 + v * 0.13 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.22))) * len / 2.6 * 1.05 + 0.02, bend(0.28 + u * 0.4) - v * 0.04], 10, 3);
  for (const s of [1, -1]) fin((u, v) => [(0.17 - u * 0.13 - v * 0.15) * len, -0.17 - v * 0.17, s * (0.2 + v * 0.34) + bend(0.3)], 6, 4);
  for (const s of [1, -1]) K.lathe('metal', [[0, -0.05], [0.055, -0.03], [0.07, 0.01], [0.05, 0.04], [0, 0.05]], 12, { at: { x: 0.345 * len, y: 0.09, z: s * 0.155 + bend(0.08), rx: s * 1.35 }, col: [0.06, 0.04, 0.03] });
  for (const v of [0.25, 0.62]) K.tube('rope', [K.world(-(v - 0.42) * len, f(v) * 1.1, bend(v)), K.world(-(v - 0.42) * len * 0.9, 1.1, 0)], 0.01, 4, { col: [0.25, 0.2, 0.17] });
  for (const v of [0.15, 0.45, 0.8]) K.lamp(-(v - 0.42) * len, -0.25, 0, AMBER, 1.3, 10);
  K.pop();
}
export function koiTexture() {
  const c = document.createElement('canvas'), R = rng(12); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#ffcf8e'; g.fillRect(0, 0, 1024, 512);
  g.filter = 'blur(3px)'; for (const [x, y, a, b, r] of [[70, 128, 60, 90, 0], [230, 100, 110, 85, 0.3], [430, 150, 120, 80, -0.3], [640, 110, 90, 80, 0], [250, 190, 60, 60, 0], [560, 200, 50, 50, 0], [160, 330, 90, 60, 0.2], [360, 400, 100, 70, -0.2], [600, 370, 100, 60, 0.1], [80, 440, 70, 60, 0], [250, 490, 80, 40, 0], [500, 490, 70, 40, 0]]) { g.fillStyle = R() < 0.25 ? '#c8260c' : '#f2541c'; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); } g.filter = 'none';
  g.strokeStyle = 'rgba(120,40,10,.45)'; g.lineWidth = 2; for (let x = 110; x < 800; x += 22) for (let y = (x / 22 % 2) * 11; y < 520; y += 22) { g.beginPath(); g.arc(x, y, 12, -1.3, 1.3); g.stroke(); }
  for (let i = 0; i < 27; i++) { g.fillStyle = 'rgba(70,25,8,.5)'; g.fillRect(i / 28 * 819 + 14, 0, 3, 512); }
  const d = g.createLinearGradient(830, 0, 1024, 0); d.addColorStop(0, '#f2541c'); d.addColorStop(1, '#ffe2b4'); g.fillStyle = d; g.fillRect(830, 0, 194, 512); g.strokeStyle = 'rgba(120,40,10,.6)'; for (let i = 0; i < 24; i++) { g.beginPath(); g.moveTo(832, i * 22); g.lineTo(1024, i * 22 + 6); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---- sampan: lofted plank hull, woven hoop canopy, stern oar, lantern on a bow pole. Bow +Z, waterline y=0 -------------
export function sampan(K, L, { canopy = true, len = 5.4, col = [0.62, 0.45, 0.33], trim = [1, 0.4, 0.28], color = AMBER, load = true } = {}) {
  const hw = t => 0.78 * Math.pow(Math.sin(Math.PI * (0.1 + 0.8 * t)), 0.55), sheer = t => 0.42 + 0.62 * Math.pow(Math.abs(t - 0.45) / 0.55, 2.4), keel = t => -0.24 + 0.62 * Math.pow(Math.abs(t - 0.45) / 0.55, 3.2);
  const sec = (u, t, off = 0) => { const a = u * 2 - 1, s = Math.sign(a), k = Math.abs(a), w = hw(t) - off, yk = keel(t) + off, yt = sheer(t); const x = k < 0.55 ? w * 0.68 * k / 0.55 : w * (0.68 + 0.32 * (k - 0.55) / 0.45), y = k < 0.55 ? yk + 0.05 * k : yk + 0.03 + (yt - yk - 0.03) * (k - 0.55) / 0.45; return [s * x, y, (t - 0.5) * len]; };
  const pl = (u, v) => 0.8 + 0.3 * Math.abs(Math.sin(Math.floor(Math.abs(u * 2 - 1) * 9) * 7.7));
  K.grid('timber', 20, 22, (u, v) => sec(u, v), { flip: false, uvf: (u, v) => [v * len, u * 2.4], col: col, colf: (u, v, r) => pl(u, v) * (r[1] < 0.1 ? 0.55 : 1) });
  K.grid('timber', 20, 22, (u, v) => sec(u, v, 0.04), { flip: true, uvf: (u, v) => [v * len, u * 2.4], col: col.map(c => c * 0.8), colf: pl });
  for (const s of [-1, 1]) K.tube('red', Array.from({ length: 17 }, (_, i) => { const t = i / 16; return K.world(s * (hw(t) + 0.01), sheer(t) + 0.02, (t - 0.5) * len); }), 0.045, 6, { col: trim });
  for (const t of [0, 1]) K.box('red', hw(t) * 2 + 0.14, 0.12, 0.12, { y: sheer(t) - 0.03, z: (t - 0.5) * len }, trim, 0.03);
  for (const t of [0.0, 1]) K.grid('timber', 6, 3, (u, v) => { const a = sec(0.225 + u * 0.55, t), y1 = sheer(t); return [(u - 0.5) * 2 * hw(t) * (0.7 + 0.3 * v), a[1] + (y1 - a[1]) * v, a[2]]; }, { both: true, col, uv: [1, 1] });
  for (const [a, b] of [[0.03, 0.26], [0.74, 0.97]]) { const n = 7; for (let i = 0; i < n; i++) { const t = a + (b - a) * (i + 0.5) / n; K.box('timber', hw(t) * 1.86, 0.035, (b - a) * len / n - 0.012, { y: 0.34 + 0.35 * Math.pow(Math.abs(t - 0.45) / 0.55, 3), z: (t - 0.5) * len }, K.tint(col.map(c => c * 1.25), 0.2), 0.008); } }
  for (let i = 0; i < 9; i++) K.box('timber', 1.15, 0.03, 0.25, { y: 0.03, z: (0.29 + i * 0.053 - 0.5) * len }, K.tint(col, 0.2), 0.006);
  if (canopy) {
    const z0 = -0.24 * len, z1 = 0.17 * len; K.grid('straw', 14, 10, (u, v) => { const a = Math.PI * u, w = 0.82 * (1 + 0.015 * Math.cos(v * 10 * Math.PI)); return [-Math.cos(a) * w, 0.52 + Math.sin(a) * 0.88, z0 + (z1 - z0) * v]; }, { both: true, uv: [2.8, 2.2], col: [0.78, 0.62, 0.45], colf: (u, v) => 0.8 + 0.25 * ((Math.floor(u * 14) + Math.floor(v * 10)) % 2) });
    for (const z of [z0, (z0 + z1) / 2, z1]) K.tube('timber', Array.from({ length: 13 }, (_, i) => { const a = Math.PI * i / 12; return K.world(-Math.cos(a) * 0.85, 0.45 + Math.sin(a) * 0.93, z); }), 0.026, 5, { col: [0.8, 0.6, 0.35] });
    L && K.lamp(0, 0.95, z1 + 0.2, color, 0.9, 4); K.lamp(0, 0.9, 0, color, 0.9, 2.5);
  } else if (load) { crate(K, 0, 0.05, -0.3, 0.2, 0.55, 'fish'); basket(K, 0.1, 0.05, 0.5, 1); coil(K, -0.1, 0.38, 1.9, 0.2, 3); }
  K.tube('timber', [K.world(0.35, 0.95, -len * 0.42), K.world(0.55, 0.55, -len * 0.62), K.world(0.75, -0.2, -len * 0.85)], 0.03, 6, { col: [0.9, 0.7, 0.5] });
  K.box('timber', 0.05, 1.5, 0.05, { y: 1.35, z: len * 0.42, rx: 0.12 }, TIMBER, 0.01); K.box('timber', 0.04, 0.04, 0.4, { y: 2.08, z: len * 0.42 + 0.22 }, TIMBER, 0.008);
  K.lamp(0, 1.7, len * 0.42 + 0.3, color, 1.6, 6);
  return { lantern: [0, 2.06, len * 0.42 + 0.34], sheer };
}

// ---- street furniture that breaks up the open quay ----------------------------------------------------------------------
export function banner(K, x, y, z, yaw, k, h = 4.1) { // tall dyed cloth laced to a bamboo pole
  K.push({ x, y, z, ry: yaw }); K.box('stone', 0.42, 0.26, 0.42, { y: 0.1 }, STONE, 0.05); K.tube('timber', [K.world(0, 0, 0), K.world(0.015, h * 0.5, 0), K.world(0, h, 0)], 0.035, 7, { col: [0.72, 0.6, 0.36], rf: v => 0.04 - 0.012 * v }); K.box('timber', 0.74, 0.035, 0.035, { x: 0.32, y: h - 0.12 }, [0.66, 0.52, 0.32], 0.008);
  const ph = K.R() * 6, H = 2.7, W = 0.62; K.grid('banner', 5, 12, (u, v) => { const f = Math.pow(u, 1.2) * (0.35 + 0.65 * v); return [0.045 + u * W * (1 - 0.05 * v), h - 0.14 - v * H, Math.sin(v * 5.2 + ph + u * 1.4) * 0.085 * f + 0.1 * f]; }, { flip: true, both: true, uvf: (u, v) => [(k + 0.01 + 0.98 * u) / 4, 1 - v], col: K.tint([0.9, 0.88, 0.84], 0.1) });
  for (let i = 0; i < 7; i++) K.box('rope', 0.05, 0.02, 0.09, { x: 0.025, y: h - 0.2 - i * H / 6.4 }, [0.6, 0.5, 0.36], 0.005);
  K.pop();
}
export function parasol(K, x, y, z, k = 1, col = [0.42, 0.1, 0.07], tilt = 0.06) { // oiled paper on forty bamboo ribs
  K.push({ x, y, z, rz: tilt }); K.cyl('stone', 0.24, 0.2, 0.16, 12, {}, STONE); K.cyl('timber', 0.032, 0.026, 2.65 * k, 8, {}, [0.42, 0.28, 0.18]);
  const n = 20, R = 1.45 * k, P = t => 2.6 * k - 0.5 * k * Math.pow(t, 1.25); K.grid('paperred', n * 2, 5, (u, v, i) => { const a = -u * Math.PI * 2, r = 0.04 + v * R * (i % 2 ? 0.985 : 1); return [Math.cos(a) * r, P(v) - (i % 2 ? 0.022 * v : 0), Math.sin(a) * r]; }, { flip: true, both: true, uv: [6, 1.4], col, colf: (u, v) => v > 0.7 && v < 0.85 ? [1.9, 3.6, 3.4] : 0.8 + 0.3 * v });
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); K.tube('timber', [K.world(c * 0.05, P(0) - 0.03, s * 0.05), K.world(c * R * 0.5, P(0.5) - 0.02, s * R * 0.5), K.world(c * R * 0.98, P(0.98) - 0.015, s * R * 0.98)], 0.008, 3, { col: [0.66, 0.5, 0.3] }); if (i % 2) K.tube('timber', [K.world(c * 0.05, 1.95 * k, s * 0.05), K.world(c * R * 0.52, P(0.52) - 0.03, s * R * 0.52)], 0.007, 3, { col: [0.6, 0.45, 0.28] }); }
  K.lathe('metal', [[0, 0], [0.06, 0], [0.05, 0.06], [0.02, 0.12], [0, 0.16]], 8, { at: { y: P(0) }, col: [0.6, 0.45, 0.25] }); K.pop();
}
export function strawCask(K, x, y, z, k = 0) { // sake cask: straw wrap, rope lacing, painted mark
  K.lathe('straw', [[0, 0.02], [0.27, 0], [0.31, 0.06], [0.325, 0.3], [0.31, 0.54], [0.27, 0.6], [0, 0.585]], 18, { at: { x, y, z, ry: k }, col: K.tint([0.8, 0.68, 0.46], 0.14) });
  for (const h of [0.09, 0.3, 0.51]) K.lathe('rope', [[0.318, h - 0.018], [0.338, h - 0.006], [0.338, h + 0.008], [0.318, h + 0.02]], 14, { at: { x, y, z }, col: [0.5, 0.36, 0.2] });
}
export function cart(K, L, x, y, z, yaw, k = 0) { // wheeled supper stall with its own little roof
  K.push({ x, y, z, ry: yaw }); const T = [0.36, 0.25, 0.18], W = 2.1, D = 1.0, r = rng(610 + k);
  K.box('timber', W, 0.07, D, { y: 0.92 }, [0.66, 0.47, 0.32], 0.018); K.box('timber', W - 0.06, 0.06, D - 0.06, { y: 0.42 }, T); for (const q of [-1, 1]) { for (let i = 0; i < 12; i++) K.box('timber', (W - 0.1) / 12 - 0.01, 0.46, 0.03, { x: ((i + 0.5) / 12 - 0.5) * (W - 0.1), y: 0.67, z: q * (D / 2 - 0.05) }, K.tint(T, 0.28), 0.006); for (let i = 0; i < 6; i++) K.box('timber', 0.03, 0.46, (D - 0.1) / 6 - 0.01, { x: q * (W / 2 - 0.05), y: 0.67, z: ((i + 0.5) / 6 - 0.5) * (D - 0.1) }, K.tint(T, 0.28), 0.006); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) K.box('timber', 0.07, 2.25, 0.07, { x: a * (W / 2 - 0.05), y: 1.2, z: b * (D / 2 - 0.05) }, T, 0.012); for (const b of [-1, 1]) K.box('timber', W + 0.3, 0.09, 0.08, { y: 2.28, z: b * (D / 2 - 0.05) }, T, 0.012);
  for (const s of [1, -1]) slope(K, { W: W + 0.55, run: D / 2 + 0.36, rise: 0.36, y: 2.27, s, lift: 0.08, courses: 3, verge: true }); for (const q of [-1, 1]) K.grid('timber', 6, 1, (u, v) => { const z = (u - 0.5) * (D + 0.5); return [q * (W / 2 + 0.02), 2.27 + v * 0.36 * (1 - Math.abs(z) / (D / 2 + 0.36)), z]; }, { both: true, uv: [1.5, 0.3], col: T }); K.box('tile', W + 0.5, 0.12, 0.18, { y: 2.7 }, [0.45, 0.5, 0.58], 0.03);
  for (const s of [-1, 1]) { const R = 0.44, cx = s * (W / 2 + 0.07), p = Array.from({ length: 25 }, (_, i) => K.world(cx, 0.45 + Math.cos(i / 12 * Math.PI) * R, Math.sin(i / 12 * Math.PI) * R)); K.tube('timber', p, 0.036, 6, { col: [0.3, 0.2, 0.14] }); K.push({ x: cx, y: 0.45, rz: Math.PI / 2 }); K.cyl('timber', 0.075, 0.075, 0.12, 10, { y: -0.06 }, [0.3, 0.2, 0.14]); K.pop(); for (let i = 0; i < 6; i++) K.box('timber', 0.032, R * 2 - 0.05, 0.045, { x: cx, y: 0.45, rx: i * Math.PI / 6 }, [0.4, 0.27, 0.18], 0.008); K.box('timber', 0.06, 0.06, 0.95, { x: s * (W / 2 - 0.12), y: 0.42, z: -D / 2 - 0.4 }, T, 0.012); K.box('timber', 0.06, 0.4, 0.06, { x: s * (W / 2 - 0.12), y: 0.2, z: -D / 2 - 0.1 }, T); }
  noren(K, W - 0.2, 0.42, 0, 2.22, D / 2 + 0.02, k ? 1 : 0, 4);
  // two pots let into the counter, skewers on a grill, bowls, a rack of jars behind
  for (const px of [-0.68, -0.18]) { K.lathe('metal', [[0, 0.02], [0.17, 0], [0.2, 0.03], [0.2, 0.13], [0.215, 0.14], [0.19, 0.15], [0.18, 0.1], [0, 0.09]], 18, { at: { x: px, y: 0.95, z: 0.05 }, col: [0.42, 0.36, 0.3] }); } K.lathe('timber', [[0, 0.17], [0.19, 0.165], [0.2, 0.18], [0.19, 0.195], [0, 0.2]], 18, { at: { x: -0.18, y: 0.95, z: 0.05 }, col: [0.75, 0.55, 0.38] }); K.box('timber', 0.3, 0.03, 0.03, { x: -0.18, y: 1.165, z: 0.05 }, T, 0.008);
  K.box('metal', 0.62, 0.1, 0.26, { x: 0.55, y: 1.0, z: 0.16 }, [0.25, 0.22, 0.2], 0.015); K.grid('lamp', 1, 1, (u, v) => [0.55 + (u - 0.5) * 0.54, 1.053, 0.16 - (v - 0.5) * 0.19], { col: [0.75, 0.12, 0.02] }); for (let i = 0; i < 8; i++) { const X = 0.31 + i * 0.068; K.box('timber', 0.008, 0.008, 0.4, { x: X, y: 1.08, z: 0.2 }, [0.8, 0.65, 0.45], 0); for (let j = 0; j < 3; j++) K.lathe('ceramic', [[0, 0], [0.022, 0.008], [0.025, 0.02], [0.018, 0.036], [0, 0.04]], 7, { at: { x: X, y: 1.066, z: 0.09 + j * 0.055 }, col: K.tint([[0.34, 0.12, 0.04], [0.42, 0.24, 0.1], [0.16, 0.22, 0.06]][j], 0.25) }); }
  for (let i = 0; i < 5; i++) goods(K, -0.8 + i * 0.4, 0.955, -0.33 + r() * 0.06, r);
  for (const s of [-1, 1]) L.hang(s * (W / 2 + 0.12), 2.2, D / 2 + 0.1, { kind: 'long', size: 0.95, color: k ? EMBER : AMBER, power: 1.5, art: 1 }); K.lamp(0, 1.95, 0.15, GOLD, 2.2, 6); K.lamp(0.55, 1.25, 0.2, EMBER, 0.5, 2.5);
  K.pop();
}
