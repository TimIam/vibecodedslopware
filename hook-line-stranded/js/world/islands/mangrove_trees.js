// The Hollow's own trees: arching mangroves you walk under, the ancient one on its cathedral of roots, hanging moss.
import * as THREE from 'three';
import { rng, lerp, clamp, noise2 } from '../../core/util.js';
import { V, curve, canvasTex, instanced } from './mangrove_kit.js';

// ---- painted cards ---------------------------------------------------------------------------------------------
function leafTexture() {
  return canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(77); g.clearRect(0, 0, w, h);
    const leaf = (x, y, a, L, W, hue, sat, lit) => {
      g.save(); g.translate(x, y); g.rotate(a);
      const gr = g.createLinearGradient(0, -W, 0, W); gr.addColorStop(0, `hsl(${hue} ${sat}% ${lit + 7}%)`); gr.addColorStop(0.49, `hsl(${hue} ${sat}% ${lit}%)`); gr.addColorStop(0.51, `hsl(${hue + 4} ${sat}% ${lit - 5}%)`); gr.addColorStop(1, `hsl(${hue + 6} ${sat - 4}% ${lit - 1}%)`);
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.25, -W * 1.05, L * 0.75, -W * 1.1, L, 0); g.bezierCurveTo(L * 0.75, W * 1.1, L * 0.25, W * 1.05, 0, 0); g.fill();
      g.strokeStyle = `hsl(${hue - 14} ${sat}% ${lit + 20}%)`; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.97, 0); g.stroke();
      g.globalAlpha = 0.3; g.lineWidth = 1; for (let i = 1; i < 8; i++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(L * i / 9, 0); g.lineTo(L * (i / 9 + 0.09), s * W * 0.7 * Math.sin(Math.PI * i / 9)); g.stroke(); }
      g.globalAlpha = 1;
      if (r() < 0.25) { g.fillStyle = `hsla(38 55% 38% / .55)`; g.beginPath(); g.arc(L * (0.4 + r() * 0.5), (r() - 0.5) * W, 3 + r() * 9, 0, 7); g.fill(); }
      g.restore();
    };
    // a spray: a few twigs fanning from the bottom centre, whorls of leaves at their ends (red mangrove habit)
    const twig = (x, y, a, len, depth) => {
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
      g.strokeStyle = 'hsl(24 26% 26%)'; g.lineWidth = 3 + depth * 3.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + ex) / 2 + (r() - 0.5) * 40, (y + ey) / 2 + (r() - 0.5) * 40, ex, ey); g.stroke();
      if (depth) for (let i = 0; i < 3; i++) twig(lerp(x, ex, 0.45 + i * 0.27), lerp(y, ey, 0.45 + i * 0.27), a + (i - 1) * 0.75 + (r() - 0.5) * 0.5, len * (0.5 + r() * 0.2), depth - 1);
      const n = 7; for (let i = 0; i < n; i++) leaf(ex, ey, a + (i / (n - 1) - 0.5) * 4.6 + (r() - 0.5) * 0.3, 78 + r() * 44, 19 + r() * 9, 78 + r() * 26, 44 + r() * 16, 21 + r() * 15);
      if (r() < 0.12) leaf(ex, ey, a + (r() - 0.5) * 2, 90, 22, 48, 62, 44);
    };
    for (let i = 0; i < 5; i++) twig(w / 2 + (i - 2) * 26, h - 8, -Math.PI / 2 + (i - 2) * 0.44 + (r() - 0.5) * 0.15, 330 + r() * 110 - Math.abs(i - 2) * 30, 1);
  });
}
function mossTexture() {
  return canvasTex(512, 1024, (g, w, h) => {
    const r = rng(12); g.clearRect(0, 0, w, h); g.lineCap = 'round';
    // seven locks of different length, each a bundle of curling grey-green threads that thins to a wisp
    const locks = [[0.5, 0.98], [0.36, 0.7], [0.64, 0.8], [0.24, 0.46], [0.77, 0.56], [0.43, 0.88], [0.58, 0.6]];
    for (const [cx, len] of locks) for (let i = 0; i < 17; i++) {
      const off = (r() - 0.5) * 0.13, ph = r() * 6, L = h * len * (0.5 + 0.5 * Math.sqrt(r())), hue = 66 + r() * 26, lit = 40 + r() * 24, sat = 9 + r() * 12; let x = w * (0.5 + (cx - 0.5) * 0.55 + off * 0.4), y = r() * 26;
      while (y < L) {
        const t = y / L, nx = w * (0.5 + (cx - 0.5) * (0.55 + 0.6 * Math.min(1, y / h * 2.4)) + off * (0.5 + 0.9 * Math.sin(Math.min(1, t * 1.3) * 2.6))) + Math.sin(y * 0.03 + ph) * 7 + (r() - 0.5) * 7, ny = y + 11;
        g.strokeStyle = `hsl(${hue} ${sat}% ${lit * (0.5 + 0.5 * Math.min(1, y / h * 3))}%)`; g.lineWidth = lerp(4.2, 2, t); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        if (r() < 0.34) { const s = r() < 0.5 ? -1 : 1; g.lineWidth = 2; g.beginPath(); g.moveTo(nx, ny); g.quadraticCurveTo(nx + s * 11, ny + 3, nx + s * (7 + r() * 9), ny + 15 + r() * 13); g.stroke(); }
        x = nx; y = ny;
      }
    }
  });
}

// ---- foliage material: spherical normals, light through the leaf, wind ------------------------------------------
export function foliageMaterial(ctx, map, time, { hang = false, glow = 1, rough = 0.55, color = 0xffffff, alphaTest = 0.42 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest, side: THREE.DoubleSide, roughness: rough, color });
  const sun = { value: V(0, 1, 0) }, sunCol = { value: new THREE.Color(1, 0.8, 0.5) };
  m.userData.tick = () => {
    if (ctx.sky?.sunDir) sun.value.copy(ctx.sky.sunDir).transformDirection(ctx.camera.matrixWorldInverse);
    if (ctx.sky?.sunColor) sunCol.value.copy(ctx.sky.sunColor);
  };
  m.onBeforeCompile = s => {
    s.uniforms.uT = time; s.uniforms.uSunV = sun; s.uniforms.uSunC = sunCol;
    s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
      #else
        vec3 ip = modelMatrix[3].xyz;
      #endif
      float ph = ip.x*.7+ip.z*.9;
      ${hang ? `float k = -position.y; k*=k; transformed.x += k*(.10*sin(uT*.9+ph)+.035*sin(uT*2.3+ph*2.)); transformed.z += k*(.08*sin(uT*.7+ph*1.7)+.03*sin(uT*1.9+ph));`
    : `float k = length(position); transformed += vec3(sin(uT*1.1+ph+position.y), .5*sin(uT*1.7+ph*1.3+position.x*2.), cos(uT*.9+ph+position.x))*.035*k;`}`);
    s.fragmentShader = 'uniform vec3 uSunV; uniform vec3 uSunC;\n' + s.fragmentShader
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float through = pow(clamp(dot(normalize(-vViewPosition), uSunV)*.5+.5, 0., 1.), 5.);
        float back = clamp(-dot(normal, uSunV)*.6+.5, 0., 1.);
        reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * vec3(1.15,1.05,.45) * (through*.62 + back*.10) * ${glow.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => 'mg' + hang + glow;
  return m;
}
function clumpGeometry(cards, seed, own) {          // a loose head of leaf sprays; own = no flora texture, use the painted one
  const r = rng(seed), pos = [], nor = [], uv = [], col = [], win = [], idx = [], q = new THREE.Quaternion(), e = new THREE.Euler(), v = V(), n = V();
  for (let i = 0; i < cards; i++) {
    const yaw = i * 2.4 + r() * 0.7, tilt = lerp(-0.55, 1.45, (i * 0.618 + r() * 0.2) % 1), roll = (r() - 0.5) * 1.1, L = 0.62 + r() * 0.4, w = L * 0.96, b = pos.length / 3, k = Math.floor(r() * 4), st = 0.05 + r() * 0.2;
    const u0 = own ? 0 : (k & 1) * 0.5 + 0.004, v0 = own ? 0 : (k >> 1) * 0.5 + 0.004, us = own ? 1 : 0.492, ph = r() * 6, tone = 0.86 + r() * 0.3; q.setFromEuler(e.set(0, yaw, 0, 'YXZ'));
    for (let j = 0; j <= 2; j++) for (const s of [-1, 1]) {
      const t = j / 2, out = Math.cos(tilt) * (t * L + st), up = Math.sin(tilt) * (t * L + st) - t * t * 0.2 * L * Math.cos(tilt);
      v.set(s * w / 2 * Math.cos(roll), up + s * w / 2 * Math.sin(roll) * Math.cos(tilt), out - s * w / 2 * Math.sin(roll) * Math.sin(tilt)).applyQuaternion(q);
      pos.push(v.x, v.y, v.z); n.copy(v).add(V(0, 0.3, 0)).normalize(); nor.push(n.x, n.y, n.z); uv.push(u0 + (s * 0.5 + 0.5) * us, v0 + t * us);
      const sh = lerp(0.5, 1.12, clamp(v.length() * 1.0)) * tone; col.push(sh, sh, sh); win.push(0, 0.012 + 0.03 * t, ph, 0);
    }
    for (let j = 0; j < 2; j++) { const z = b + j * 2; idx.push(z, z + 1, z + 2, z + 1, z + 3, z + 2); }
  }
  const g = geom(pos, nor, uv, col, idx); g.setAttribute('aWind', new THREE.Float32BufferAttribute(win, 4)); return g;
}
function mossGeometry() {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  for (let c = 0; c < 3; c++) {
    const a = c / 3 * Math.PI + 0.2, ca = Math.cos(a), sa = Math.sin(a), b = pos.length / 3;
    for (let j = 0; j <= 4; j++) for (const s of [-1, 1]) {
      const t = j / 4, w = 0.27 * Math.min(1, 0.55 + t * 2) * (1 - 0.25 * t), bulge = 0.05 * Math.sin(t * 5 + c * 2);
      pos.push(ca * w * s - sa * bulge, -t, sa * w * s + ca * bulge); nor.push(-sa * 0.5, 0.75, ca * 0.5); uv.push(s * 0.5 + 0.5, 1 - t); const sh = lerp(0.62, 1.1, t); col.push(sh, sh, sh);
    }
    for (let j = 0; j < 4; j++) { const k = b + j * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  return geom(pos, nor, uv, col, idx);
}
export function geom(pos, nor, uv, col, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  if (!nor) g.computeVertexNormals(); return g;
}

// flora's leaf picture and wind, minus the grey sky glare: a canopy normal pointing away from the eye reads as a grazing
// mirror, which bleached the undersides of the arch to paper
function noGlare(src) {
  const m = src.clone(); m.userData = { depth: src.userData.depth };
  m.customProgramCacheKey = () => src.customProgramCacheKey() + '_mg';
  m.onBeforeCompile = (sh, rend) => {
    src.onBeforeCompile(sh, rend);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', `{ float fr = smoothstep(0.05, 0.6, dot(normal, normalize(vViewPosition))); material.specularColor *= fr; material.specularColorBlended *= fr; material.specularF90 *= fr; }
      #include <lights_fragment_begin>`);
  };
  return m;
}
// ---- trees ------------------------------------------------------------------------------------------------------
export function createTrees(ctx, batch, H, seed = 9, floraLeaf = null) {
  const r = rng(seed), leaves = [], moss = [], colliders = [], BARK = [0.98, 0.96, 0.93]; let bark = 'bark';
  const hang = (p, L) => moss.push({ p: p.clone(), L });
  // Small circles along a root wherever it crosses the body of a walker. `top` lets boards laid over it stay walkable.
  const solidRoot = (pts, radius) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.24));
      for (let k = 0; k < n; k++) {
        const t = k / n, x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t), z = lerp(a.z, b.z, t), q = lerp(radius(i), radius(i + 1), t), g = H(x, z);
        if (y + q - g > 0.4 && y - q - g < 1.6) colliders.push({ x, z, r: Math.max(0.03, q * 0.6), top: y + q - 0.25 });
      }
    }
  };
  const root = (from, to, rad, lift = 0.35, sides = 7) => {                       // one arching prop root, foot buried in the mud
    const g = H(to.x, to.z), a = from, d = to.clone().sub(a); d.y = 0;
    const rise = Math.max(0.3, a.y - g);
    const L = Math.hypot(d.x, d.z) || 0.1, sx = -d.z / L, sz = d.x / L, wob = (r() - 0.5) * L * 0.22, ph = r() * 6, pw = 1.5 + r() * 0.7, pts = [];
    for (let i = 0; i <= 13; i++) { const t = i / 13, th = t * Math.PI / 2, k = Math.pow(Math.sin(th), 0.9), w = wob * Math.sin(t * 3.14) + 0.03 * Math.sin(t * 9 + ph) * L; pts.push(V(a.x + d.x * k + sx * w, g - 0.35 + (rise + 0.35) * Math.pow(Math.cos(th), 2 / pw) + rise * lift * 0.5 * Math.sin(t * 3.14) * (1 - t), a.z + d.z * k + sz * w)); }
    batch.tube(bark, pts, pts.map((_, i) => rad * lerp(1, 0.5, i / 13) * (i > 11 ? 1.2 : 1)), { sides, lump: 0.22, tint: BARK, cap: false });
    solidRoot(pts, i => rad * lerp(1, 0.5, i / 13));
    return pts;
  };
  const crown = (c, spread, n, s = 1) => {
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * spread;
      leaves.push({ p: V(c.x + Math.cos(a) * d, c.y + (r() - 0.35) * spread * 0.55, c.z + Math.sin(a) * d), s: s * (0.75 + r() * 0.55), y: r() * 6.28 });
    }
  };
  function limb(start, dir, len, rad, depth, o) {
    const p1 = start.clone().addScaledVector(dir, len * 0.4).add(V((r() - 0.5) * len * 0.2, (r() - 0.3) * len * 0.12, (r() - 0.5) * len * 0.2));
    const end = start.clone().addScaledVector(dir, len).add(V(0, (r() - 0.25) * len * 0.22, 0)), pts = curve([start, p1, end], 7);
    batch.tube(bark, pts, pts.map((_, i) => rad * lerp(1, 0.45, i / 7)), { sides: depth > 1 ? 9 : 6, lump: 0.16, tint: BARK, cap: false });
    if (r() < o.moss) { const q = pts[2 + Math.floor(r() * 5)]; hang(q, o.mossLen * (0.5 + r())); }
    if (depth <= 0) { crown(end, o.spread, o.tuft, o.leaf); if (r() < o.moss) hang(end, o.mossLen * (0.6 + r() * 0.8)); return; }
    const n = depth > 1 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + r(), d = dir.clone().multiplyScalar(0.8).add(V(Math.cos(a) * 0.85, 0.18 + r() * 0.25 - o.droop, Math.sin(a) * 0.85)).normalize();
      limb(pts[Math.min(7, 4 + i)], d, len * (0.55 + r() * 0.25), rad * 0.5, depth - 1, o);
    }
  }
  // A mangrove whose trunk follows `to` (a direction it leans in, metres sideways) so its crown closes over a path.
  function mangrove(x, z, { height = 5, lean = V(), rad = 0.2, roots = 9, spread = 1.0, reach = 1.7, moss: mo = 0.4, mossLen = 1, solid = true } = {}) {
    const g = H(x, z), y0 = Math.max(g, -0.1) + height * 0.24, base = V(x, y0, z), top = V(x + lean.x, Math.max(g, 0) + height * 0.78, z + lean.z);
    const pts = curve([base, V(x + lean.x * 0.12, lerp(y0, top.y, 0.45), z + lean.z * 0.12), V(x + lean.x * 0.55, lerp(y0, top.y, 0.86), z + lean.z * 0.55), top], 11);
    batch.tube(bark, pts, pts.map((_, i) => rad * (i ? lerp(1.0, 0.6, i / 11) : 1.15)), { sides: 10, lump: 0.18, ridge: 0.05, tint: BARK });
    const a0 = r() * 6;
    for (let i = 0; i < roots; i++) { const a = a0 + i / roots * 6.283 + (r() - 0.5) * 0.5, d = reach * (0.55 + r() * 0.6); const st = pts[i % 3 === 0 ? 1 : 0].clone(); st.y += (r() - 0.6) * 0.3; const q = root(st, V(x + Math.cos(a) * d, 0, z + Math.sin(a) * d), rad * (0.3 + r() * 0.18), 0.3 + r() * 0.3); if (r() < 0.45) root(q[4], q[4].clone().add(V(Math.cos(a + 0.9) * d * 0.45, 0, Math.sin(a + 0.9) * d * 0.45)), rad * 0.22, 0.2, 5); }
    const o = { spread, tuft: 4, leaf: 0.95, moss: mo, mossLen, droop: 0.05 }, n = 5;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r(), k = 6 + Math.floor(r() * 6); limb(pts[Math.min(11, k)], V(Math.cos(a), 0.35 + r() * 0.5, Math.sin(a)).normalize(), height * 0.3 * (0.8 + r() * 0.4), rad * 0.5, 1, o); }
    if (solid) colliders.push({ x, z, r: rad + 0.4 });
    return pts;
  }
  // The Old Lady: a trunk that starts above head height, held up by a cage of roots you can walk into. gap = open side.
  function ancient(x, z, { height = 17, gap = Math.PI / 2, h0 = 4.1, reach = 5.4 } = {}) {
    bark = 'oldbark';
    const g = H(x, z), y0 = g + h0, pts = curve([V(x, y0 - 0.2, z), V(x + 0.5, y0 + 2.2, z - 0.3), V(x - 0.5, y0 + 5, z + 0.3), V(x + 0.6, g + height * 0.72, z)], 14);
    pts.unshift(V(x + 0.1, y0 - 1.0, z + 0.05), V(x, y0 - 0.55, z));
    const RT = i => i < 2 ? [0.16, 0.62][i] : lerp(1.3, 0.55, Math.pow((i - 2) / 14, 0.7)) * (i > 13 ? [0.86, 0.62, 0.22][i - 14] : 1);
    batch.tube(bark, pts, pts.map((_, i) => RT(i)), { sides: 24, lump: 0.2, ridge: 0.1, ridges: 7, tint: BARK });
    // braided strands climbing the trunk
    for (let k = 0; k < 13; k++) { const a0 = k / 13 * 6.283, tw = 0.5 + r() * 0.9, q = pts.slice(2).map((p, i) => { const a = a0 + i / 14 * tw * 2, R = RT(i + 2) * (i > 9 ? lerp(0.98, 0.45, (i - 9) / 5) : 0.98); return V(p.x + Math.cos(a) * R, p.y, p.z + Math.sin(a) * R); }), w = 0.14 + r() * 0.16; batch.tube(bark, q, q.map((_, i) => w * lerp(1, 0.3, i / 14)), { sides: 7, lump: 0.3, tint: BARK, cap: false }); }
    // flying roots: they peel off the trunk high up, bow outward, wander, fork and dive into the mud
    const N = 23;
    for (let i = 0; i < N; i++) {
      const big = i % 3 === 0, a = gap + 0.46 + (i + 0.5) / N * (6.283 - 0.92) + (r() - 0.5) * 0.16, d = reach * (big ? 0.95 + r() * 0.35 : 0.5 + r() * 0.5), up = big ? 1.6 + r() * 1.6 : 0.1 + r() * 1.4, tw = (r() - 0.5) * 0.7;
      const at = (R, aa, y) => V(x + Math.cos(aa) * R, y, z + Math.sin(aa) * R), fx = at(d, a + tw, 0), fy = H(fx.x, fx.z), R0 = 1.1;
      const q = curve([at(R0 * 0.78, a - 0.16, y0 + up + 1.7), at(R0 * 1.12, a, y0 + up * 0.55), at(lerp(R0, d, 0.3), a + tw * 0.15, y0 - 0.3 + up * 0.1), at(lerp(R0, d, 0.62), a + tw * 0.75, lerp(fy, y0, 0.5 + r() * 0.12)), at(lerp(R0, d, 0.86), a + tw * 0.8, lerp(fy, y0, 0.2)), at(d * 0.98, a + tw, fy + 0.12), at(d * 1.05, a + tw, fy - 0.5)], 17);
      const w = big ? 0.27 + r() * 0.13 : 0.1 + r() * 0.1; batch.tube(bark, q, q.map((_, k) => w * lerp(1.05, 0.55, k / 17) * (k > 14 ? 1.3 : 1) * Math.min(1, 0.22 + k * 0.17)), { sides: big ? 11 : 8, lump: 0.28, ridge: big ? 0.08 : 0, ridges: 4, tint: BARK, cap: false });
      solidRoot(q, k => w * lerp(1.05, 0.55, k / 17));
      colliders.push({ x: fx.x, z: fx.z, r: w * 0.7 + 0.12 });
      for (let f = 0; f < (big ? 3 : 1); f++) { const s = q[8 + f * 2], b2 = a + tw + (r() - 0.5) * 0.9, dd = d * (0.85 + r() * 0.5); if (Math.abs(((b2 - gap + 9.42) % 6.283) - 3.1415) < 0.5) continue; root(s, at(dd, b2, 0), w * 0.42, 0.3, 7); }
      hang(q[4 + i % 6], 0.6 + r() * 1.3); if (big) hang(q[7], 1 + r());
    }
    // young roots still on their way down from the underside
    for (let i = 0; i < 130; i++) r();
    const r2 = rng(71); for (let i = 0; i < 20; i++) {
      const a = r2() * 6.28, d = 0.15 + r2() * 0.95, L = 0.5 + r2() * 1.5, w = 0.016 + r2() * r2() * 0.05, wob = 0.05 + r2() * 0.11, ph = r2() * 6, q = [];
      let px = x + Math.cos(a) * d * 0.7, pz = z + Math.sin(a) * d * 0.7; const py = y0 - 0.15 - (1 - d) * 0.4;
      for (let k = 0; k <= 14; k++) { const t = k / 14; q.push(V(px + Math.sin(t * 7 + ph) * wob * t, py - t * (L + 0.4), pz + Math.cos(t * 5.3 + ph * 2) * wob * t)); px += Math.cos(a) * d * 0.03; pz += Math.sin(a) * d * 0.03; }
      batch.tube(bark, q, q.map((_, k) => w * lerp(1, 0.3, k / 14) * (0.85 + r2() * 0.35)), { sides: 6, lump: 0.3, tint: BARK });
      for (let f = 0; f < 3; f++) { const s = q[7 + f * 2], b2 = r2() * 6.28, l = 0.16 + r2() * 0.4, e = curve([s, V(s.x + Math.cos(b2) * l * 0.2, s.y - l * 0.22, s.z + Math.sin(b2) * l * 0.2), V(s.x + Math.cos(b2) * l * 0.27, s.y - l * 0.6, s.z + Math.sin(b2) * l * 0.3), V(s.x + Math.cos(b2) * l * 0.2, s.y - l, s.z + Math.sin(b2) * l * 0.34)], 6); batch.tube(bark, e, e.map((_, k) => w * lerp(0.42, 0.1, k / 6)), { sides: 4, tint: BARK, cap: false }); }
    }
    const o = { spread: 1.9, tuft: 5, leaf: 1.5, moss: 0.95, mossLen: 2.4, droop: 0.02 };
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + r() * 0.4; limb(pts[10 + i % 7], V(Math.cos(a), 0.12 + (i % 3) * 0.28, Math.sin(a)).normalize(), 4.6 + r() * 1.8, 0.42, 2, o); }
    bark = 'bark'; return { y0 };
  }
  function finish(time) {
    const group = new THREE.Group(), q = new THREE.Quaternion(), up = V(0, 1, 0), c = new THREE.Color();
    const leafMat = floraLeaf ? noGlare(floraLeaf) : foliageMaterial(ctx, leafTexture(), time, { glow: 1.1 }); if (!floraLeaf) leafMat.vertexColors = true;
    const mossMat = foliageMaterial(ctx, mossTexture(), time, { hang: true, glow: 0.5, rough: 0.95, alphaTest: 0.3 }); mossMat.vertexColors = true;
    for (let v = 0; v < 3; v++) {
      const list = leaves.filter((_, i) => i % 3 === v).map(l => ({ m: new THREE.Matrix4().compose(l.p, q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.7, l.y, (r() - 0.5) * 0.7)), V(l.s, l.s * 0.9, l.s)), c: c.clone().setHSL(0.16 + noise2(l.p.x * 0.3, l.p.z * 0.3) * 0.1, 0.25, 0.78 + noise2(l.p.x, l.p.z) * 0.2) }));
      const im = instanced(clumpGeometry(15, 5 + v, !floraLeaf), leafMat, list); if (leafMat.userData.depth) im.customDepthMaterial = leafMat.userData.depth; group.add(im);
    }
    group.add(instanced(mossGeometry(), mossMat, moss.map(l => ({ m: new THREE.Matrix4().compose(l.p, q.setFromAxisAngle(up, r() * 6), V(0.7 + l.L * 0.4, l.L, 0.7 + l.L * 0.4)), c: c.clone().setHSL(0.18 + r() * 0.06, 0.15, 0.56 + r() * 0.26) }))));
    return { group, tick() { leafMat.userData.tick?.(); mossMat.userData.tick(); }, leafMat, mossMat, counts: [leaves.length, moss.length] };
  }
  return { mangrove, ancient, root, limb, hang, crown, finish, colliders };
}
