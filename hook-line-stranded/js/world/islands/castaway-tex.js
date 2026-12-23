// Castaway Cay: small generated textures (driftwood with a paint mask, rope, pores/polyps, awning cloth, painted signs).
import * as THREE from 'three';
import { rng, clamp, lerp, smooth } from '../../core/util.js';

const perm = (() => { const r = rng(77), a = new Float32Array(4096); for (let i = 0; i < 4096; i++) a[i] = r(); return a; })();
const H = (x, y) => perm[(x * 73 + y * 1471 + (x ^ y) * 13) & 4095];
// value noise, periodic in px,py cells
function pn(x, y, px, py) {
  const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  return lerp(lerp(H(x0, y0), H(x1, y0), u), lerp(H(x0, y1), H(x1, y1), u), v);
}
export const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const finish = (t, srgb) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true; t.needsUpdate = true; return t; };

// fn(u,v,out) fills out = [height, r,g,b,a, rough] (colour in sRGB 0..1)
function bake(w, h, strength, fn) {
  const hh = new Float32Array(w * h), c = new Uint8Array(w * h * 4), n = new Uint8Array(w * h * 4), o = [0, 1, 1, 1, 1, 0.8], ro = new Uint8Array(w * h * 4);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    fn(x / w, y / h, o); hh[i] = o[0];
    for (let k = 0; k < 4; k++) c[i * 4 + k] = clamp(o[k + 1]) * 255;
    ro[i * 4] = ro[i * 4 + 2] = 0; ro[i * 4 + 1] = clamp(o[5]) * 255; ro[i * 4 + 3] = 255;
  }
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const dx = (hh[y * w + (x + 1) % w] - hh[y * w + (x + w - 1) % w]) * strength, dy = (hh[((y + 1) % h) * w + x] - hh[((y + h - 1) % h) * w + x]) * strength, l = Math.hypot(dx, dy, 1);
    n[i * 4] = (-dx / l * 0.5 + 0.5) * 255; n[i * 4 + 1] = (-dy / l * 0.5 + 0.5) * 255; n[i * 4 + 2] = (0.5 / l + 0.5) * 255; n[i * 4 + 3] = 255;
  }
  const T = d => new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  return { map: finish(T(c), true), normalMap: finish(T(n)), roughnessMap: finish(T(ro)) };
}

// Weathered wood. Grain runs along V; one repeat = 0.5 m across, 1 m along. Alpha = where old paint still holds.
const woodTex = () => once('wood', () => {
  const r = rng(5), knots = Array.from({ length: 5 }, () => [r(), r(), 0.018 + r() * 0.02]);
  return bake(512, 512, 5, (u, v, o) => {
    let bend = (pn(u * 4, v * 3, 4, 3) - 0.5) * 0.07, ring = 0, core = 0;
    for (const [ku, kv, kr] of knots) {
      let du = u - ku, dv = v - kv; du -= Math.round(du); dv -= Math.round(dv);
      const d = Math.hypot(du, dv * 0.45) / kr; bend += Math.sign(du) * 0.035 * Math.exp(-d * d * 0.22);
      if (d < 1.6) { core = Math.max(core, smooth(1.5, 0.6, d)); ring += Math.sin(d * 16) * smooth(1.6, 0.8, d); }
    }
    const g = u + bend, a = pn(g * 26, v * 2, 26, 2), b = pn(g * 78, v * 4, 78, 4), f = pn(g * 220, v * 12, 220, 12);
    const cr = pn(g * 34 + 9, v * 2.0 + 3, 34, 2), crack = smooth(0.055, 0.0, Math.abs(cr - 0.5)) * smooth(0.5, 0.75, pn(g * 9, v * 3 + 1, 9, 3));
    const wear = pn(u * 5, v * 5, 5, 5), grain = a * 0.45 + b * 0.35 + f * 0.2;
    o[0] = grain * 0.8 - crack * 1.6 + ring * 0.12 - core * 0.2;
    const t = 0.62 + (grain - 0.5) * 0.52 - crack * 0.42 - core * 0.2 + ring * 0.03, warm = clamp(wear * 1.2 - 0.25 + core * 0.4);
    o[1] = t * lerp(0.98, 1.05, warm); o[2] = t * lerp(0.95, 0.9, warm); o[3] = t * lerp(0.89, 0.71, warm);
    // paint lets go in flakes along the grain: a few worn patches, many small chips, hardly any clean ovals
    const m = pn(u * 5 + 3, v * 4, 5, 4) * 0.3 + pn(g * 24, v * 7, 24, 7) * 0.28 + pn(g * 64 + 5, v * 22, 64, 22) * 0.26 + f * 0.16 - core * 0.12;
    o[4] = smooth(0.375, 0.41, m) * (1 - crack); if (o[4] > 0.5) o[0] += 0.5;
    o[5] = 0.9 - f * 0.12;
  });
});
const ropeTex = () => once('rope', () => bake(64, 128, 3.2, (u, v, o) => {
  const p = (u * 1 + v * 3) % 1, s = Math.sin(p * Math.PI), f = pn(u * 18 + v * 22, v * 30 - u * 6, 64, 30), y = (u * 13 + v * 5 + p * 5) % 1;
  o[0] = Math.sqrt(s) * 1.1 + f * 0.18 + Math.sin(y * 6.28) * 0.06; const t = 0.36 + Math.sqrt(s) * 0.36 + (f - 0.5) * 0.18;
  o[1] = t * 1.05; o[2] = t * 0.92; o[3] = t * 0.7; o[4] = 1; o[5] = 0.95;
}));
// Little rounded polyps/pits: coral, starfish, barnacled stone, old bone
const poreTex = () => once('pores', () => {
  const N = 14, pts = []; const r = rng(31); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pts.push([r(), r()]);
  return bake(256, 256, 3, (u, v, o) => {
    const x = u * N, y = v * N, xi = Math.floor(x), yi = Math.floor(y); let d = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = pts[((yi + j + N) % N) * N + (xi + i + N) % N], a = xi + i + p[0] - x, b = yi + j + p[1] - y; d = Math.min(d, a * a + b * b); }
    d = Math.sqrt(d); const f = pn(u * 40, v * 40, 40, 40), k = 1 - smooth(0.1, 0.62, d);
    o[0] = k * 0.9 + f * 0.35; const t = 0.74 + k * 0.22 + (f - 0.5) * 0.16; o[1] = o[2] = o[3] = t; o[4] = 1; o[5] = 0.86;
  });
});

export const woodMat = () => once('m-wood', () => share(new THREE.MeshStandardMaterial({ ...woodTex(), vertexColors: true, roughness: 1 })));
// Same boards with flaking paint: vertex colour is the paint, bare wood shows through the texture's alpha
export const paintMat = () => once('m-paint', () => {
  const m = new THREE.MeshStandardMaterial({ ...woodTex(), vertexColors: true, roughness: 0.85 });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `
    { float pm = sampledDiffuseColor.a; float lum = dot(diffuseColor.rgb, vec3(.33));
      diffuseColor.rgb = mix(diffuseColor.rgb * 1.05, vColor.rgb * (0.72 + lum * 0.75), pm); }`); };
  m.customProgramCacheKey = () => 'castaway-paint'; return share(m);
});
export const ropeMat = () => once('m-rope', () => share(new THREE.MeshStandardMaterial({ ...ropeTex(), vertexColors: true, roughness: 1 })));
export const poreMat = () => once('m-pore', () => share(new THREE.MeshStandardMaterial({ ...poreTex(), vertexColors: true, roughness: 1, side: THREE.DoubleSide })));
// Bleached bone: long fibres, hairline cracks, a scatter of pits, faint yellow and lichen-grey staining
export const boneMat = () => once('m-bone', () => share(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, normalScale: new THREE.Vector2(0.8, 0.8), ...bake(256, 512, 3, (u, v, o) => {
  const f = pn(u * 60, v * 5, 60, 5), g = pn(u * 24, v * 3, 24, 3), st = pn(u * 3, v * 4, 3, 4), pit = smooth(0.8, 0.95, pn(u * 50, v * 90, 50, 90)) * smooth(0.45, 0.7, pn(u * 6, v * 9, 6, 9)), cr = smooth(0.03, 0, Math.abs(pn(u * 9 + 2, v * 2, 9, 2) - 0.5)) * smooth(0.5, 0.7, pn(u * 4, v * 5 + 2, 4, 5));
  o[0] = f * 0.35 + g * 0.3 - pit * 0.8 - cr * 1.2; const t = 0.86 + (f - 0.5) * 0.07 + (g - 0.5) * 0.07 - pit * 0.22 - cr * 0.3; o[1] = t; o[2] = t * lerp(0.985, 0.94, st); o[3] = t * lerp(0.95, 0.83, st); o[4] = 1; o[5] = 0.8 + g * 0.15;
}) })));
export const share = m => { m.userData.shared = true; return m; };

function canvasTex(key, w, h, draw) {
  return once(key, () => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h, rng(key.length * 97 + w)); const t = new THREE.CanvasTexture(c); finish(t, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; });
}
// Sun-bleached striped sailcloth with stains, seams and sewn patches
export const awningTex = (key, a, b) => canvasTex('awn-' + key, 1024, 512, (g, w, h, r) => {
  const n = 11;
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * w / n, 0, w / n + 1, h); }
  for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, s = 30 + r() * 150, q = g.createRadialGradient(x, y, 0, x, y, s), k = r() < 0.6; q.addColorStop(0, k ? 'rgba(255,248,228,.09)' : 'rgba(92,70,40,.055)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); }
  g.lineWidth = 2; for (let i = 1; i < n; i++) { g.strokeStyle = 'rgba(70,52,34,.35)'; g.setLineDash([9, 5]); g.beginPath(); g.moveTo(i * w / n, 0); g.lineTo(i * w / n, h); g.stroke(); }
  for (const [x, y, pw, ph, col, an] of [[170, 300, 120, 96, '#8fa39a', 0.1], [640, 90, 92, 120, '#c9a46a', -0.13], [800, 340, 130, 80, '#a4583f', 0.06]]) {
    g.save(); g.translate(x, y); g.rotate(an); g.fillStyle = 'rgba(40,30,20,.3)'; g.fillRect(-3, -1, pw + 7, ph + 6); g.fillStyle = col; g.fillRect(0, 0, pw, ph); g.setLineDash([10, 6]); g.lineWidth = 3; g.strokeStyle = 'rgba(245,232,200,.85)'; g.strokeRect(6, 6, pw - 12, ph - 12); g.restore();
  }
  g.setLineDash([]); for (let i = 0; i < 26000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(40,25,10,.06)'; g.fillRect(r() * w, r() * h, 1 + r() * 5, 1); }
  const q = g.createLinearGradient(0, h, 0, h * 0.7); q.addColorStop(0, 'rgba(80,58,34,.4)'); q.addColorStop(1, 'rgba(80,58,34,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
});
// Brush lettering, one wobbly letter at a time, then worn away. lines: [{t, y, s, color?, x?, strike?}] in 0..1 of height
export const signTex = (key, w, h, lines, color = '#f3ead2') => canvasTex('sign-' + key, w, h, (g, W, HH, r) => {
  g.textBaseline = 'middle';
  for (const L of lines) {
    const px = L.s * HH; g.font = `900 ${px}px "Segoe Print","Chalkboard SE","Marker Felt","Comic Neue",cursive`;
    const full = [...L.t].reduce((s, c) => s + g.measureText(c).width, 0), k = Math.min(1, W * 0.92 / full); let x = (L.x ?? 0.5) * W - full * k / 2; const x0 = x;
    for (const c of L.t) {
      const cw = g.measureText(c).width * k; g.save(); g.translate(x + cw / 2, L.y * HH + (r() - 0.5) * px * 0.09); g.rotate((r() - 0.5) * 0.09); g.scale(k, 1);
      g.textAlign = 'center'; g.fillStyle = L.color || color; g.fillText(c, 0, 0); g.restore(); x += cw;
    }
    if (L.strike) { g.strokeStyle = L.strike; g.lineWidth = px * 0.13; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0 - 6, L.y * HH + px * 0.12); g.quadraticCurveTo((x0 + x) / 2, L.y * HH - px * 0.18, x + 8, L.y * HH + px * 0.05); g.stroke(); }
  }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < W * HH / 260; i++) { const x = r() * W, y = r() * HH; g.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.6})`; g.fillRect(x, y, 2 + r() * r() * 34, 0.6 + r() * 1.8); }
});
export const signMat = tex => { const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }); return m; };
// Dried palm thatch: one course of leaflets hanging from the top edge, dense above, split into single tips below.
// Tiles across. Height and normal come from the painted strips themselves.
export const thatchTex = () => once('thatch', () => {
  const W = 1024, H2 = 512, c = document.createElement('canvas'); c.width = W; c.height = H2; const g = c.getContext('2d', { willReadFrequently: true }), r = rng(4242), n = 330;
  for (let i = 0; i < n; i++) {
    const back = 1 - i / n, x0 = r() * W, w = 9 + r() * 13, L = H2 * (back > 0.6 ? 0.55 + r() * 0.2 : 0.6 + r() * 0.39), lean = (r() - 0.5) * 70, bow = (r() - 0.5) * 40, q = r();
    const old = r() < 0.2, hue = q < 0.07 ? [118, 116, 62] : q < 0.3 ? [150, 112, 62] : q < 0.72 ? [196, 158, 98] : [218, 186, 126], k = (0.62 + (1 - back) * 0.4) * (old ? 0.72 : 1) * (0.88 + r() * 0.2), col = (f, a = 1) => `rgba(${hue.map(v => Math.min(255, v * k * f) | 0)},${a})`;
    for (const o of [-W, 0, W]) {
      if (x0 + o < -90 || x0 + o > W + 90) continue;
      const P = (t, s) => [x0 + o + lean * t * t + bow * Math.sin(t * 3) * t + s * w * 0.5 * (t < 0.55 ? 1 : 1 - ((t - 0.55) / 0.45) ** 1.6), t * L];
      const side = (s0, s1, fill) => { g.beginPath(); for (let j = 0; j <= 10; j++) g.lineTo(...P(j / 10, s0)); for (let j = 10; j >= 0; j--) g.lineTo(...P(j / 10, s1)); g.closePath(); g.fillStyle = fill; g.fill(); };
      g.globalCompositeOperation = 'source-atop'; side(-1.35, 1.35, 'rgba(46,30,14,.5)'); g.globalCompositeOperation = 'source-over'; // its shadow, only on what lies beneath
      const gr = g.createLinearGradient(0, 0, 0, L); gr.addColorStop(0, col(0.72)); gr.addColorStop(0.5, col(1)); gr.addColorStop(1, col(1.12)); side(-1, 1, gr); side(-1, -0.15, col(0.74, 0.55)); side(-0.12, 0.12, col(1.28, 0.7));
      for (let j = 0; j < 3; j++) { const s = (r() - 0.5) * 1.5; side(s, s + 0.1, col(0.6, 0.4)); }
    }
  }
  const d = g.getImageData(0, 0, W, H2).data, nm = new Uint8Array(W * H2 * 4), hh = (x, y) => { const i = (Math.min(H2 - 1, Math.max(0, y)) * W + (x + W) % W) * 4; return (d[i] + d[i + 1]) / 510; };
  for (let y = 0, i = 0; y < H2; y++) for (let x = 0; x < W; x++, i += 4) { const dx = (hh(x + 1, y) - hh(x - 1, y)) * 1.9, dy = (hh(x, y - 1) - hh(x, y + 1)) * 1.9, l = Math.hypot(dx, dy, 1); nm[i] = (-dx / l * 0.5 + 0.5) * 255; nm[i + 1] = (-dy / l * 0.5 + 0.5) * 255; nm[i + 2] = (0.5 / l + 0.5) * 255; nm[i + 3] = 255; }
  // transparent texels keep a straw colour so the tips do not grow dark edges in the distance
  const px = new Uint8Array(W * H2 * 4); for (let i = 0; i < px.length; i += 4) { const a = d[i + 3] / 255; px[i] = lerp(168, d[i], a); px[i + 1] = lerp(132, d[i + 1], a); px[i + 2] = lerp(78, d[i + 2], a); px[i + 3] = d[i + 3]; }
  const T = (a, srgb) => { const t = finish(new THREE.DataTexture(a, W, H2, THREE.RGBAFormat), srgb); t.wrapT = THREE.ClampToEdgeWrapping; return t; };
  return { map: T(px, true), normalMap: T(nm) };
});
export const thatchMat = () => once('m-thatch', () => share(new THREE.MeshStandardMaterial({ ...thatchTex(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, roughness: 0.92 })));
// Four faded tin labels side by side
export const tinMat = () => once('m-tin', () => share(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, map: canvasTex('tins', 1024, 160, (g, W, H2, r) => {
  const L = [['BEANS', '#a8442f', '#f0dfb4', '#e2b04a'], ['HOOKS', '#2f6f78', '#efe3c2', '#c8523a'], ['TACK', '#d2a646', '#3b2c20', '#7c3527'], ['NOT BAIT', '#e6d8b4', '#7c2f28', '#3f7f86']], w = W / 4;
  L.forEach(([t, bg, ink, trim], i) => { g.save(); g.beginPath(); g.rect(i * w, 0, w, H2); g.clip(); g.translate(i * w, 0); g.fillStyle = bg; g.fillRect(0, 0, w, H2); g.fillStyle = trim; g.fillRect(0, 10, w, 9); g.fillRect(0, H2 - 19, w, 9); g.beginPath(); g.ellipse(w / 2, H2 / 2, w * 0.4, H2 * 0.3, 0, 0, 7); g.lineWidth = 4; g.strokeStyle = trim; g.stroke(); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${t.length > 6 ? 36 : 50}px Georgia, serif`; g.fillText(t, w / 2, H2 / 2 + 2); g.restore(); });
  for (let i = 0; i < 70; i++) { const x = r() * W, y = r() < 0.6 ? (r() < 0.5 ? r() * 26 : H2 - r() * 26) : r() * H2, s = 3 + r() * r() * 26, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, `rgba(96,50,24,${0.35 + r() * 0.4})`); q.addColorStop(1, 'rgba(96,50,24,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); }
  for (let i = 0; i < 5000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,246,220,.12)' : 'rgba(50,30,14,.12)'; g.fillRect(r() * W, r() * H2, 1 + r() * 7, 1); }
}) })));
// A footprint: rgb unused, alpha = soft mask, plus its normal map (pressed-in sand with a pushed-up rim)
export const footTex = () => once('foot', () => bake(64, 128, 5, (u, v, o) => {
  const el = (cx, cy, rx, ry) => Math.hypot((u - cx) / rx, (v - cy) / ry);
  let d = Math.min(el(0.5, 0.22, 0.23, 0.15), el(0.46, 0.62, 0.28, 0.2), el(0.56, 0.42, 0.17, 0.2));
  for (let i = 0; i < 5; i++) d = Math.min(d, el(0.24 + i * 0.125, 0.885 - i * i * 0.007, 0.062 + (i === 0) * 0.03, 0.045 + (i === 0) * 0.018));
  o[0] = smooth(0.7, 1.05, d) * 2.4 + smooth(1.0, 1.15, d) * smooth(1.5, 1.15, d) * 0.7;
  o[1] = o[2] = o[3] = 1; o[4] = smooth(1.45, 1.0, d); o[5] = 0.95;
}));
export const netMat = () => once('m-net', () => {
  const tex = canvasTex('net', 128, 128, (g, w) => { g.strokeStyle = '#fff'; g.lineWidth = 7; for (const s of [1, -1]) for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * w / 2, s > 0 ? 0 : w); g.lineTo(i * w / 2 + w, s > 0 ? w : 0); g.stroke(); } g.fillStyle = '#fff'; for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]]) { g.beginPath(); g.arc(x * w, y * w, 8, 0, 7); g.fill(); } });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return share(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, vertexColors: true, side: THREE.DoubleSide, roughness: 1 }));
});
