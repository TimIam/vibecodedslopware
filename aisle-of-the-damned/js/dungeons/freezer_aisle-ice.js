// What the Freezer Aisle is made of: three small textures painted once (cracks, chipped faces, things frozen deep in the
// ice) and the GLSL that looks INTO ice instead of at it. Used by freezer_aisle-view.js. Browser only.
import * as THREE from 'three';
import { rng } from '../rng.js';

let data = null;                                       // painted once, kept for the next visit
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round'; return [c, g]; };

// One tile of ice. r: fracture lines (long, straight, forking, with a faint sheet beside them), g: slow clouds, b: strings of bubbles.
function paintIce(N) {
  const r = rng(2501), [, g] = canvas(N, N), [, b] = canvas(N, N), k = N / 1024;
  const wrap = (ctx, draw) => { for (const x of [-N, 0, N]) for (const y of [-N, 0, N]) { ctx.setTransform(1, 0, 0, 1, x, y); draw(); } ctx.setTransform(1, 0, 0, 1, 0, 0); };
  const crack = (x, y, a, len, w, deep) => {
    const pts = [[x, y]], kids = []; for (let d = 0; d < len; d += 34 * k) { a += (r() - 0.5) * 0.5; if (r() < 0.14) a += (r() - 0.5) * 1.5; x += Math.cos(a) * 34 * k; y += Math.sin(a) * 34 * k; pts.push([x, y]); if (deep && r() < 0.13) kids.push([x, y, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.8), len * (0.2 + r() * 0.3), w * 0.62, deep - 1]); }
    const line = (ww, al, ox = 0) => { g.lineWidth = ww; g.strokeStyle = `rgba(255,255,255,${al})`; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] + ox, p[1] + ox)); g.stroke(); };
    wrap(g, () => { line(w * 9, 0.05, w * 3); line(w * 4, 0.1, w * 1.4); line(w, 0.95); }); for (const c of kids) crack(...c);
  };
  for (let i = 0; i < 5; i++) crack(r() * N, r() * N, r() * 6.283, (380 + r() * 620) * k, (2.4 + r() * 2.4) * k, 2);
  for (let i = 0; i < 9; i++) crack(r() * N, r() * N, r() * 6.283, (60 + r() * 160) * k, 1.1 * k, 1);
  for (let i = 0; i < 26; i++) { let x = r() * N, y = r() * N, q = (3 + r() * 9) * k; const n = r.int(3, 11); for (let m = 0; m < n; m++) { const X = x, Y = y, Q = q; wrap(b, () => { b.fillStyle = 'rgba(255,255,255,0.28)'; b.beginPath(); b.arc(X, Y, Q, 0, 7); b.fill(); b.strokeStyle = 'rgba(255,255,255,0.8)'; b.lineWidth = Math.max(1, Q * 0.22); b.stroke(); }); x += (r() - 0.5) * 12 * k; y += q * 2.1 + 5 * k; q *= 0.72 + r() * 0.3; } }
  const lat = Float32Array.from({ length: 1024 }, () => r()), at = (i, j, m) => lat[((i % m + m) % m) + ((j % m + m) % m) * 32], sm = t => t * t * (3 - 2 * t);
  const cloud = (x, y, m) => { const i = Math.floor(x * m), j = Math.floor(y * m), u = sm(x * m - i), v = sm(y * m - j); return (at(i, j, m) * (1 - u) + at(i + 1, j, m) * u) * (1 - v) + (at(i, j + 1, m) * (1 - u) + at(i + 1, j + 1, m) * u) * v; };
  const A = g.getImageData(0, 0, N, N).data, B = b.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N * 4), q = 4, M = N / q, C = new Float32Array(M * M);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) C[y * M + x] = cloud(x / M, y / M, 4) * 0.5 + cloud(x / M, y / M, 9) * 0.3 + cloud(x / M, y / M, 23) * 0.2;
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) { out[o] = A[o]; out[o + 1] = C[(y >> 2) * M + (x >> 2)] * 255; out[o + 2] = B[o]; out[o + 3] = 255; }
  return out;
}
// Chipped faces: every cell leans its own way (r, g), b: how near its edge is. The filter bevels them.
function paintFacets(N) {
  const r = rng(77), P = Array.from({ length: 46 }, () => [r() * N, r() * N, r() * 2 - 1, r() * 2 - 1]), out = new Uint8Array(N * N * 4);
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) {
    let a = 1e9, b = 1e9, w = P[0]; for (const p of P) { let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]) * 0.62; if (dx > N / 2) dx = N - dx; if (dy > N * 0.31) dy = N * 0.62 - dy; const d = dx * dx + dy * dy; if (d < a) { b = a; a = d; w = p; } else if (d < b) b = d; }
    out[o] = 127.5 + w[2] * 127; out[o + 1] = 127.5 + w[3] * 127; out[o + 2] = Math.max(0, 255 - (Math.sqrt(b) - Math.sqrt(a)) * 44); out[o + 3] = 255;
  }
  return out;
}
// Eight things held for later, 256 px each, as dark shapes. r: the shape, soft; g: far softer (its shade in the ice); b: what is warm-coloured.
function paintShapes() {
  const [c, g] = canvas(1024, 512), [cw, h] = canvas(1024, 512);
  const S = (i, fn) => { for (const q of [g, h]) { q.setTransform(120, 0, 0, 120, (i % 4) * 256 + 128, (i >> 2) * 256 + 128); q.strokeStyle = q.fillStyle = '#fff'; } fn(); };
  const limb = (w, ...p) => { g.lineWidth = w; g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...q)); g.stroke(); }, ball = (x, y, a, b = a) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
  const folk = (dx = 0) => { ball(dx, -0.62, 0.13, 0.16); g.beginPath(); g.moveTo(dx - 0.2, -0.4); g.quadraticCurveTo(dx, -0.52, dx + 0.2, -0.4); g.lineTo(dx + 0.24, 0.3); g.lineTo(dx - 0.24, 0.3); g.closePath(); g.fill(); limb(0.13, [dx - 0.1, 0.2], [dx - 0.12, 0.62], [dx - 0.14, 0.92], [dx - 0.22, 0.93]); limb(0.13, [dx + 0.1, 0.2], [dx + 0.14, 0.6], [dx + 0.12, 0.92], [dx + 0.22, 0.93]); };
  const cart = (dx, dy, s) => { g.lineWidth = 0.035 * s; g.beginPath(); g.moveTo(dx - 0.62 * s, dy - 0.45 * s); g.lineTo(dx - 0.45 * s, dy - 0.42 * s); g.lineTo(dx - 0.3 * s, dy + 0.2 * s); g.lineTo(dx + 0.5 * s, dy + 0.2 * s); g.lineTo(dx + 0.66 * s, dy - 0.34 * s); g.lineTo(dx - 0.43 * s, dy - 0.38 * s); for (let i = 1; i < 6; i++) { g.moveTo(dx + (-0.43 + i * 0.18) * s, dy - 0.37 * s); g.lineTo(dx + (-0.3 + i * 0.13) * s, dy + 0.2 * s); } g.moveTo(dx - 0.36 * s, dy - 0.1 * s); g.lineTo(dx + 0.58 * s, dy - 0.08 * s); g.moveTo(dx - 0.3 * s, dy + 0.2 * s); g.lineTo(dx - 0.34 * s, dy + 0.42 * s); g.lineTo(dx + 0.46 * s, dy + 0.42 * s); g.stroke(); ball(dx - 0.28 * s, dy + 0.52 * s, 0.09 * s); ball(dx + 0.42 * s, dy + 0.52 * s, 0.09 * s); };
  const finger = (x, y, a, l = 0.3) => { for (const q of [g, h]) { q.save(); q.translate(x, y); q.rotate(a); q.beginPath(); q.roundRect(-l / 2, -0.055, l, 0.11, 0.035); q.fill(); q.restore(); } };
  S(0, () => { folk(); limb(0.1, [-0.18, -0.34], [-0.4, -0.5], [-0.42, -0.84]); limb(0.1, [0.18, -0.34], [0.42, -0.46], [0.46, -0.8]); ball(-0.42, -0.88, 0.075); ball(0.47, -0.85, 0.075); });       // both palms on the glass
  S(1, () => { folk(-0.1); limb(0.1, [0.06, -0.34], [0.34, -0.06], [0.42, 0.02]); limb(0.1, [-0.28, -0.34], [-0.4, 0], [-0.3, 0.2]); g.beginPath(); g.moveTo(0.22, 0.12); g.lineTo(0.74, 0.12); g.lineTo(0.66, 0.42); g.lineTo(0.3, 0.42); g.fill(); limb(0.035, [0.24, 0.12], [0.45, -0.16], [0.72, 0.12]); limb(0.07, [0.4, 0.12], [0.36, -0.08]); });       // with a basket
  S(2, () => cart(0, 0.1, 1.25));
  S(3, () => { const r = rng(31); for (let i = 0; i < 17; i++) finger((r() - 0.5) * 1.6, (r() - 0.5) * 1.7, r() * 3.1, 0.24 + r() * 0.12); });
  S(4, () => { folk(-0.42); limb(0.1, [-0.24, -0.34], [-0.02, -0.12], [0.1, -0.16]); limb(0.1, [-0.6, -0.34], [-0.72, -0.6], [-0.6, -0.86]); cart(0.45, 0.32, 0.78); });     // still pushing
  S(5, () => { ball(-0.1, 0.1, 0.42, 0.3); ball(-0.44, 0.02, 0.16, 0.2); limb(0.14, [0.2, 0], [0.52, -0.22], [0.62, -0.26]); limb(0.14, [0.18, 0.2], [0.5, 0.06]); ball(0.66, -0.28, 0.09); for (const [x, y] of [[-0.7, -0.6], [0.55, 0.65], [0.1, -0.72]]) { g.save(); g.translate(x, y); g.rotate(x * 2); g.fillRect(-0.13, -0.18, 0.26, 0.36); g.restore(); } finger(-0.5, 0.7, 0.4); finger(0.1, 0.62, 1.4); });      // one turkey, some peas
  S(6, () => { ball(0, 0.1, 0.3, 0.52); ball(0, -0.5, 0.21, 0.22); limb(0.1, [-0.24, -0.16], [-0.44, 0.2]); limb(0.1, [0.24, -0.16], [0.44, 0.2]); limb(0.06, [0, -0.5], [0.34, -0.46]); ball(-0.14, 0.64, 0.14, 0.06); ball(0.14, 0.64, 0.14, 0.06); });       // it is not staff
  S(7, () => { const r = rng(8); for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * 1.5, y = (r() - 0.5) * 1.6, a = r() * 6; g.save(); g.translate(x, y); g.rotate(a); ball(0, 0, 0.2, 0.075); g.beginPath(); g.moveTo(0.16, 0); g.lineTo(0.32, -0.1); g.lineTo(0.32, 0.1); g.fill(); g.restore(); } });      // fish, before
  // softened by drawing small and large again (no canvas filter: Safari has none)
  const soft = (src, w) => { const [a, ga] = canvas(w, w / 2), [, gb] = canvas(1024, 512); ga.imageSmoothingQuality = gb.imageSmoothingQuality = 'high'; ga.drawImage(src, 0, 0, w, w / 2); gb.drawImage(a, 0, 0, 1024, 512); return gb.getImageData(0, 0, 1024, 512).data; };
  const A = soft(c, 256), B = soft(c, 64), W = soft(cw, 128), out = new Uint8Array(1024 * 512 * 4); for (let o = 0; o < out.length; o += 4) { out[o] = A[o]; out[o + 1] = B[o]; out[o + 2] = W[o]; out[o + 3] = 255; }
  return out;
}
export const SIGNS = { frozen: [0, 0], held: [0, 1], door: [1, 0], month: [1, 1] };         // cells of the sign sheet, 2 x 2
function paintSigns() {
  const [c, g] = canvas(512, 256); g.textAlign = 'center'; g.textBaseline = 'middle';
  const put = (x, y, bg, fg, lines) => { g.fillStyle = bg; g.fillRect(x, y, 256, 128); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(x + 7, y + 7, 242, 114); g.fillStyle = fg; for (const [t, dy, s] of lines) { g.font = `900 ${s}px "Arial Black", Arial, sans-serif`; g.fillText(t, x + 128, y + 64 + dy, 226); } };
  put(0, 0, '#0d4f8c', '#eaf8ff', [['FROZEN', 2, 58]]); put(0, 128, '#f2efe2', '#a3231c', [['HELD', -26, 44], ['FOR LATER', 26, 34]]);
  put(256, 0, '#f3c53a', '#1d1a16', [['KEEP DOOR', -24, 36], ['CLOSED', 24, 46]]); put(256, 128, '#f6f2ea', '#27507e', [['EMPLOYEE', -26, 36], ['OF THE MONTH', 20, 28]]);
  return c;
}

export function iceTextures(ctx) {
  const N = ctx.low ? 512 : 1024; if (!data || data.N !== N) data = { N, ice: paintIce(N), facets: paintFacets(256), shapes: paintShapes(), signs: paintSigns() };
  const tex = (d, w, h, wrap) => { const t = ctx.keep(new THREE.DataTexture(d, w, h)); t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ctx.low ? 2 : 6; t.needsUpdate = true; return t; };
  const signs = ctx.keep(new THREE.CanvasTexture(data.signs)); signs.colorSpace = THREE.SRGBColorSpace; signs.anisotropy = 4;
  return { uIce: { value: tex(data.ice, N, N, true) }, uFacet: { value: tex(data.facets, 256, 256, true) }, uShapes: { value: tex(data.shapes, 1024, 512, false) }, uBoss: { value: new THREE.Vector4(0, 0, 1, 0) }, signs };
}

// GLSL for every ice material here. Goes into both shaders, so nothing in it may use a derivative.
// All of it works on the point p on the surface, its normal n (world) and e, the way to the eye.
export const ICE_GLSL = /* glsl */`
  uniform sampler2D uIce, uFacet, uShapes; uniform vec4 uBoss;
  vec3 iceEye(vec3 p) { return isOrthographic ? normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])) : normalize(cameraPosition - p); }
  float iceLum(vec3 c) { return dot(c, vec3(0.25, 0.55, 0.2)); }
  // the light over the ice: ribbons that sift through the cracks of the roof, strongest over the boss's lake
  vec3 iceSky(vec3 p, vec3 d) {
    float up = max(d.y, 0.0); vec2 q = p.xz * 0.045 + d.xz / (0.35 + up) * 0.9; float w = caveNoise(q * 0.9 + uTimeC * 0.035), b = caveNoise(vec2(dot(q, vec2(0.8, 0.6)) * 3.1 + w * 2.6 - uTimeC * 0.06, dot(q, vec2(-0.6, 0.8)) * 0.7));
    vec3 hue = mix(vec3(0.03, 0.62, 0.42), mix(vec3(0.05, 0.4, 0.85), vec3(0.34, 0.14, 0.8), smoothstep(0.45, 0.85, caveNoise(q * 1.3 + 7.0))), smoothstep(0.25, 0.7, w));
    float boss = smoothstep(uBoss.z * 1.1, uBoss.z * 0.7, distance(p.xz, uBoss.xy));
    return vec3(0.004, 0.014, 0.034) + hue * pow(smoothstep(0.42, 0.95, b), 1.6) * up * mix(0.32, 0.7, boss);
  }
  // cracks (r), clouds (g), bubbles (b) inside something round: seen from the side it faces
  vec3 iceIn(vec3 q, vec3 n, float s) { vec3 w = pow(abs(n), vec3(3.0)) + vec3(0.001); w /= w.x + w.y + w.z; vec3 c = texture2D(uIce, q.zy * s).rgb * w.x + texture2D(uIce, q.xy * s).rgb * w.z; return w.y > 0.05 ? c + texture2D(uIce, q.xz * s).rgb * w.y : c / max(0.001, w.x + w.z); }
  // what a lump of ice sends back: L is the lamp light that reaches it, thin 0..1 how much gets through
  vec3 iceBody(vec3 p, vec3 n, vec3 e, vec3 L, float thin) {
    vec3 d = normalize(-e * 0.8 - n * 0.75); float ne = max(dot(n, e), 0.0), lum = iceLum(L);
    vec3 a = iceIn(p + d * 0.12, n, 0.42), b = iceIn(p + d * 0.6, n, 0.27); float cloud = b.g * 0.65 + a.g * 0.35;
    vec3 deep = vec3(0.004, 0.022, 0.062), blue = vec3(0.012, 0.115, 0.23), turq = vec3(0.05, 0.42, 0.5);
    vec3 c = mix(deep, blue, smoothstep(0.25, 0.75, cloud)) * (0.75 + 0.5 * thin);
    c += (mix(blue, turq, smoothstep(0.35, 0.8, cloud + thin * 0.35)) * lum * 1.25 + L * vec3(0.10, 0.16, 0.16)) * (0.3 + 0.9 * thin + 0.5 * cloud);
    c += vec3(0.36, 0.72, 0.85) * (a.r * 0.5 + b.r * 0.26 + a.b * 0.16) * (0.05 + lum * 0.5);
    return c + pow(max(0.0, 1.0 - ne), 3.0) * (vec3(0.02, 0.10, 0.16) + vec3(0.25, 0.6, 0.7) * lum * 0.7);
  }
  float iceSpark(vec3 p, vec3 e) { vec2 g = p.xz * 13.0 + p.y * 5.0, i = floor(g); float h = caveHash(i); return step(0.93, h) * smoothstep(0.17, 0.05, length(fract(g) - vec2(0.3 + 0.4 * fract(h * 91.0), 0.3 + 0.4 * fract(h * 57.0)))) * 2.0 * pow(max(0.0, sin(h * 7000.0 + dot(e.xz, vec2(31.0, 47.0)) + p.y + uTimeC * 0.9)), 14.0); }`;
// Things that stand in front of the hero are lowered like the walls are: those with a wall behind them by the way it faces,
// those in the open by where the hero is. Vertex GLSL: iceLow() is how much of the height stays.
export const LOW_GLSL = /* glsl */`
  float iceLow(vec2 q) {
    vec3 f = caveField(q); vec2 g = vec2(caveField(q + vec2(0.6, 0.0)).r - caveField(q - vec2(0.6, 0.0)).r, caveField(q + vec2(0.0, 0.6)).r - caveField(q - vec2(0.0, 0.6)).r);
    float w = f.r < 2.4 && dot(g, g) > 0.01 ? caveCut(normalize(g), q) : 1.0; vec2 h = q - uHero.xy; float a = dot(h, uCam), s = abs(dot(h, vec2(-uCam.y, uCam.x)));
    return min(w, mix(1.0, 0.24, uCut * smoothstep(0.2, 1.0, a) * smoothstep(7.5, 5.5, a) * smoothstep(2.2, 1.3, s)));
  }`;
