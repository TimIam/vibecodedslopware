// The Endgame is We: the ground, the light and the country round every level, from the map's plan (levels/index.js) and
// one row of a table (index.js here). The ground is one shader: a base (meadow, flagstones, sand or snow) with paths,
// carpet and spring water painted over it from a mask, in the colours of whichever graphics style the page is in.
import * as THREE from 'three';
import generic, { MEADOW_COLS, MEADOW_HEAD, MEADOW_GLSL } from '/the-endgame-is-3d/js/levels3d/generic.js';
import { style } from '/the-endgame-is-3d/js/style3d.js';
import farms from '/the-endgame-is-3d/js/levels3d/farms.js';
import village from '/the-endgame-is-3d/js/levels3d/village.js';
import city from '/the-endgame-is-3d/js/levels3d/city.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, col = c => new THREE.Color(c), hyp = Math.hypot;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
//               flagstones: dark, light, joint           sand: dark, light, wet             snow: shade, light          carpet: main, edge
const GROUND = {
  storybook: ['#8f887c', '#b5ac9a', '#6b6459', '#d9bd84', '#f0dba6', '#b99660', '#c6d6ea', '#f6faff', '#b8385a', '#f0c860'],
  moonrise: ['#28355c', '#465680', '#141c38', '#54577c', '#8a86a0', '#33406a', '#5e78ac', '#a9c0e4', '#8e2f56', '#e8a850'],
  ashen: ['#3b3438', '#625552', '#1e1a1f', '#5e4f49', '#8c7661', '#40353a', '#6d6a72', '#aaa19c', '#722630', '#c08444'],
  sugar: ['#c9b4ea', '#e6d6fb', '#a48ad2', '#ffe2a8', '#fff3cf', '#f7b8a0', '#cfe8ff', '#ffffff', '#ff6fae', '#ffe26a'],
  storm: ['#8a6a58', '#bb9470', '#513c38', '#d89a4c', '#f6cb7a', '#a45f30', '#a9cfe4', '#f2fbff', '#a8283c', '#ffce4a'],
  choir: ['#3d3e3c', '#66645a', '#1f1f20', '#6b6248', '#998c66', '#474131', '#7b7f79', '#b9bba6', '#6e1a1e', '#a89048'],
  brass: ['#4a4c4e', '#767470', '#292a2d', '#8f7450', '#c4a276', '#5c4a38', '#8fa0a8', '#dbe2e0', '#7e2e2a', '#d8a04a'],
  dust: ['#6d6250', '#9a8b6c', '#40382c', '#a88654', '#d2b27a', '#74583a', '#a9a48e', '#dcd6bf', '#8a3428', '#d09a3e'],
}[style];
const M = MEADOW_COLS[style];

const HEAD = MEADOW_HEAD + `uniform sampler2D uMask; uniform vec4 uBox; uniform int uBase; uniform vec3 uG[10]; uniform vec3 uDim;
vec3 weFlags(vec2 p){ vec2 q = p / vec2(15.0, 11.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 id = floor(q), f = fract(q); float h = eg_hash(id + 3.1);
  float e = min(min(f.x, 1.0 - f.x) * 15.0, min(f.y, 1.0 - f.y) * 11.0) + (eg_noise(p * 0.9) - 0.5) * 0.7;
  vec3 c = mix(uG[0], uG[1], 0.25 + 0.6 * h + 0.25 * (eg_fbm(p / 5.0) - 0.5)); c *= 0.96 + 0.1 * smoothstep(0.6, 1.6, e) ; return mix(uG[2], c, smoothstep(0.25, 0.75, e)); }`;
const GLSL = `
  vec4 k = texture2D(uMask, (p - uBox.xy) / uBox.zw); float rag = (eg_noise(p * 0.55) - 0.5) * 0.35 + (eg_noise(p * 0.16 + 9.0) - 0.5) * 0.3;
  if (uBase == 0) ${MEADOW_GLSL}
  else if (uBase == 1) { c = weFlags(p); c = mix(c, c * 0.72, smoothstep(0.45, 0.8, eg_fbm(p / 46.0 + uSeed))); }
  else if (uBase == 2) { float n = eg_fbm(p / 38.0 + uSeed); c = mix(uG[3], uG[4], smoothstep(0.25, 0.7, n)); c = mix(c, uG[5], 0.35 * smoothstep(0.35, 0.65, eg_noise(vec2(p.x * 0.05 + eg_noise(p * 0.05) * 1.6, p.y * 0.42)))); c *= 0.96 + 0.08 * eg_noise(p * 1.7); }
  else if (uBase == 4) {   // (the cow level is made of cow)
    float n = eg_fbm(p / 40.0 + uSeed + 3.0) + (eg_noise(p * 0.5) - 0.5) * 0.03; c = mix(vec3(0.95, 0.92, 0.86), vec3(1.0, 0.98, 0.94), eg_noise(p * vec2(0.5, 1.6))); c = mix(c, vec3(0.13, 0.1, 0.12) + 0.05 * eg_noise(p * vec2(0.6, 1.9)), smoothstep(0.55, 0.565, n)); }
  else { float n = eg_fbm(p / 44.0 + uSeed); c = mix(uG[6], uG[7], smoothstep(0.22, 0.62, n)); c = mix(c, uG[6], 0.3 * smoothstep(0.5, 0.75, eg_noise(vec2(p.x * 0.07, p.y * 0.3)))); }
  { float w = smoothstep(0.36, 0.62, k.r + rag);
    vec3 d = uBase == 1 ? weFlags(p * 1.6 + 50.0) * 1.14 : uBase == 3 ? mix(uGC[5], uG[6], 0.45 + 0.3 * eg_fbm(p / 9.0)) : mix(uGC[5], uGC[7], 0.25 + 0.6 * eg_fbm(p / 13.0 + 7.0));
    if (uBase != 1) { d = mix(d, uGC[4], 0.35 * smoothstep(0.62, 0.8, eg_noise(p * 0.8))); d = mix(d, d * 0.86, smoothstep(0.6, 0.36, k.r + rag)); }
    c = mix(c, d, w * (uBase == 2 ? 0.75 : 0.94)); }
  { float w = smoothstep(0.45, 0.55, k.g), edge = smoothstep(0.62, 0.7, k.g) - smoothstep(0.8, 0.88, k.g);
    vec3 d = uG[8] * (0.92 + 0.12 * eg_noise(vec2(p.x * 2.2, p.y * 0.5))); d = mix(d, uG[9], edge); vec2 r = abs(fract(p / 9.0) - 0.5); d = mix(d, uG[8] * 1.25, 0.5 * smoothstep(0.2, 0.15, r.x + r.y) * smoothstep(0.88, 0.95, k.g)); c = mix(c, d, w); }
  { float w = smoothstep(0.42, 0.56, k.b + rag * 0.3), deep = smoothstep(0.55, 0.95, k.b);
    float rp = eg_noise(p * 0.32 + vec2(uTime * 0.5, uTime * 0.3)) + eg_noise(p * 0.32 - vec2(uTime * 0.36, -uTime * 0.44));
    vec3 d = mix(vec3(0.62, 0.92, 0.93), vec3(0.22, 0.62, 0.74), deep); d = mix(d, vec3(0.96, 1.0, 1.0), smoothstep(1.18, 1.3, rp) * 0.7); d = mix(uG[0], d, smoothstep(0.5, 0.62, k.b + rag * 0.3)); c = mix(c, d, w); }
  c *= uDim;`;

// distance from a point to one shape's edge, positive inside
function inside(s, x, y) {
  if (s.t === 'disc') return s.r - hyp(x - s.x, y - s.y);
  if (s.t === 'rect') return Math.min(x - s.x0, s.x1 - x, y - s.y0, s.y1 - y);
  let d = 1e9;
  for (let i = 1; i < s.pts.length; i++) {
    const [ax, ay] = s.pts[i - 1], [bx, by] = s.pts[i], vx = bx - ax, vy = by - ay, k = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1), ex = x - ax - vx * k, ey = y - ay - vy * k + Math.sin(x / 23) * 2;
    d = Math.min(d, ex * ex + ey * ey);
  }
  return s.w - Math.sqrt(d);
}
const CH = { path: 0, carpet: 1, spring: 2 }, BASE = { stone: 1, sand: 2, snow: 3, cow: 4 };
function maskOf(m) {
  const pad = 60, cell = 1.5, w = Math.ceil((m.w + pad * 2) / cell), h = Math.ceil((m.h + pad * 2) / cell), data = new Uint8Array(w * h * 4);
  for (const s of m.plan?.shapes || []) {
    const ch = CH[s.m], soft = s.m === 'path' ? 10 : 6;
    let x0 = 0, x1 = w, y0 = 0, y1 = h;
    if (s.t === 'disc') { x0 = (s.x - s.r - 14 + pad) / cell; x1 = (s.x + s.r + 14 + pad) / cell; y0 = (s.y - s.r - 14 + pad) / cell; y1 = (s.y + s.r + 14 + pad) / cell; }
    for (let j = Math.max(0, y0 | 0); j < Math.min(h, y1); j++) for (let i = Math.max(0, x0 | 0); i < Math.min(w, x1); i++) {
      // (what reaches the edge of the map goes on past it)
      const x = clamp((i + 0.5) * cell - pad, 0.5, m.w - 0.5), y = clamp((j + 0.5) * cell - pad, 0.5, m.h - 0.5), v = clamp(0.5 + inside(s, s.t === 'disc' ? (i + 0.5) * cell - pad : x, s.t === 'disc' ? (j + 0.5) * cell - pad : y) / (soft * 2), 0, 1) * 255, o = (j * w + i) * 4 + ch;
      if (v > data[o]) data[o] = v;
    }
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { t, at: (x, y) => { const i = clamp(((x + pad) / cell) | 0, 0, w - 1), j = clamp(((y + pad) / cell) | 0, 0, h - 1), o = (j * w + i) * 4; return [data[o] / 255, data[o + 1] / 255, data[o + 2] / 255]; }, box: new THREE.Vector4(-pad, -pad, w * cell, h * cell) };
}

const mixHex = (a, b, k) => '#' + col(a).lerp(col(b), k).getHexString();
const dim = (c, k) => '#' + col(c).multiplyScalar(k).getHexString();

export function land(id, T) {
  let pal = null;
  return {
    id, assets: T.assets,
    get palette() {
      if (pal) return pal;
      const P = { ...generic.palette }, [mc, k] = T.mood || ['#ffffff', 0], d = T.dim || 1;
      const base = { storybook: { background: '#cfe0e6', fog: '#d6e6e0', sky: ['#6aa6d8', '#9ec9e2', '#e9f0e2'], hemi: ['#cfe6f5', '#6f8f45', 1.18], sun: ['#fff0cc', 2.72], fill: ['#b8d4ff', 0.45] } }[style] || {};
      const Q = { ...base, ...P };
      for (const f of ['hemi', 'sun', 'fill']) if (Q[f]) Q[f] = Q[f].map((v, i, a) => typeof v === 'string' ? mixHex(v, mc, k * 0.8) : i === a.length - 1 ? v * (f === 'sun' ? d : (1 + d) / 2) : v);
      for (const f of ['background', 'fog', 'beyond']) if (Q[f]) Q[f] = dim(mixHex(Q[f], mc, k), d);
      if (Q.sky) Q.sky = Q.sky.map((c, i) => dim(mixHex(c, mc, k * (0.6 + i * 0.2)), d));
      if (T.cave) { Q.beyond = dim(GROUND[2], 0.55); Q.hills = false; }
      if (T.sea) { Q.hills = false; Q.beyond = dim(mixHex(GROUND[5], '#20406a', 0.75), d); }
      if (id === 'retreat') Q.beyond = GROUND[6];
      return pal = Q;
    },
    ground(m, ctx) {
      const mask = (ctx.state.mask = maskOf(m));
      return { key: 'we-land', programKey: 'ground-we-land', paving: 0, setts: 0, fragmentHead: HEAD, color: GLSL,
        uniforms: { uSeed: { value: ((m.seed ?? id.length * 37) % 1000) / 37 }, uGC: { value: M.map(col) }, uMask: { value: mask.t }, uBox: { value: mask.box }, uBase: { value: BASE[m.plan?.base] || 0 }, uG: { value: GROUND.map(col) }, uDim: { value: new THREE.Vector3(...(T.shade || (T.cave ? [0.92, 0.92, 0.94] : [1, 1, 1]))) } } };
    },
    decorate(m, ctx) {
      let s = 977 + id.length * 131; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const names = T.ring.filter(n => ctx.has(n)), N = Math.round((m.w + m.h) / (T.cave ? 20 : 11)), wet = (x, y) => T.sea && (y < 40 || x < 24 && id === 'lighthouse' || x > m.w - 24 && id === 'lighthouse');
      const put = (x, y, big) => { if (!names.length || wet(x, y)) return; const n = names[Math.floor(r() * names.length)], own = /^we_|^city_/.test(n); ctx.place(n, { x, y, rot: r() * 6.28, s: (own ? 0.9 : 1) * (big || 1) * (0.85 + r() * 0.4) }); };
      for (let i = 0; i < N; i++) {                          // a belt round the map: thick behind it, low in front
        const back = r() < 0.62;
        if (back) put(-70 + r() * (m.w + 140), -12 - r() * r() * 110, 1.1);
        else if (r() < 0.75) { const L = r() < 0.5; put(L ? -14 - r() * 90 : m.w + 14 + r() * 90, r() * m.h, 1); }
      }
      if (!T.cave && !T.sea) for (let i = 0; i < m.w / 18; i++) { const n = 'bush_' + (1 + Math.floor(r() * 3)); if (ctx.has(n)) ctx.place(n, { x: -30 + r() * (m.w + 60), y: m.h + 14 + r() * 26, rot: r() * 6, s: 1.8 + r() * 0.6 }); }
      const bits = T.bits.filter(n => ctx.has(n));
      if (bits.length) for (let i = 0; i < m.w * m.h / 900; i++) { const x = r() * m.w, y = r() * m.h, k = ctx.state.mask?.at(x, y) || [0, 0, 0]; if (k[0] + k[1] + k[2] > 0.25 || wet(x, y)) continue; ctx.place(bits[Math.floor(r() * bits.length)], { x, y, rot: r() * 6.28, s: 0.9 + r() * 0.6 }, { shadows: false }); }
      if (T.moon) { const moon = new THREE.Mesh(new THREE.SphereGeometry(46, 32, 20), new THREE.MeshBasicMaterial({ color: '#fff3c8', fog: false })); moon.position.set(m.w / 2, 60, -330); ctx.add(moon, { tiled: false }); }
      for (const q of m.springs || []) for (let i = 0; i < 17; i++) { const a = i / 17 * 6.283 + r() * 0.2, n = r() < 0.5 ? 'we_rock_1' : 'we_rock_2'; if (ctx.has(n)) ctx.place(n, { x: q.x + Math.cos(a) * (q.r + 4), y: q.y + Math.sin(a) * (q.r + 4), h: -0.6, rot: r() * 6, s: 0.26 + r() * 0.16 }); }
    },
    grass(m, ctx) {
      if (m.plan?.base === 'stone' || m.plan?.base === 'snow' || m.plan?.base === 'cow') return;
      const thin = m.plan?.base === 'sand' ? 0.12 : 1;
      ctx.scatterGrass((x, y) => { const k = ctx.state.mask?.at(x, y) || [0, 0, 0]; return T.sea && y < 50 ? 0 : k[0] + k[1] + k[2] > 0.3 ? 0 : thin * (id === 'wedding' ? 0.55 : 1); });
    },
    // petals over the orchard and the wedding, snow at the retreat
    over(g, ctx, dt, t) {
      const L = ctx.fx, see = ctx.seen; if (!L) return;
      const n = id === 'retreat' ? 90 : T.blossom || id === 'wedding' ? 46 : 0; if (!n) return;
      const w = see.x1 - see.x0, h = see.y1 - see.y0, P = L.cells.PETAL, snow = id === 'retreat', c = [L.C(snow ? '#ffffff' : '#ffb3d0'), L.C(snow ? '#e6f0ff' : '#ffe3ee')];
      for (let i = 0; i < n; i++) { const k = (t * (snow ? 0.1 : 0.07) + i * 0.6180339) % 1, x = see.x0 + ((i * 0.7548776 * w + t * 7 + Math.sin(t + i) * 5) % w + w) % w, y = see.y0 + ((i * 0.5698402 * h) % h); L.NORM.add(x, (1 - k) * 46, y, c[i & 1], 0.85 * Math.min(1, (1 - k) * 5, k * 8), snow ? 1 : 1.5, snow ? L.cells.DOT : P, t * 1.6 + i); }
    },
    dispose(ctx) { ctx.state.mask?.t.dispose(); },
    props: {
      ...farms.props, ...village.props, ...city.props, wheat: undefined, cabbage: undefined,
      oak: T.blossom ? { model: p => (p.seed || 0) % 2 ? 'we_blossom_1' : 'we_blossom_2' } : {}, pine: id === 'retreat' ? { tint: '#dfeaff' } : {},
      we_rock: { model: p => (p.seed || 0) % 2 ? 'we_rock_1' : 'we_rock_2', yaw: p => (p.seed || 0) % 6 }, we_gate: { fade: false, yaw: 0, scale: p => [1, 1, (p.h || 20) / 20] }, we_cage: { fade: false }, we_lighthouse: { tall: 60 }, we_table: { fade: false, yaw: 0 }, we_picnic: { fall: 'squash', fade: false }, we_chair: { fade: false, yaw: p => (p.seed || 0) % 7 }, we_banner: { fade: false, fall: 'tip' }, we_column: { fall: 'tip' }, we_cake: { fall: 'squash' }, we_snowman: { fall: 'squash', yaw: 0 },
    },
    critters: { ...farms.critters, ...village.critters, ...city.critters, plus_one: { model: 'evil_cow', scale: 1.05 }, moo_cow: { model: 'evil_cow' }, moo_mino: { model: 'fen_mino', scale: 1.05, clip: c => c.windT > 0 ? { clip: 'wind', alt: ['swing'], loop: false } : c.swing > 0 ? { clip: 'swing', loop: false } : { clip: c.moving ? 'walk' : 'idle', loop: true } } },
    corpses: { ...farms.corpses, ...village.corpses, ...city.corpses }, adds: { ...farms.adds },
  };
}
