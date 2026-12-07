// The Endgame is 3D: effects. Fire Breath, burning ground and its ash, Stomp's shockwave, Swipe's claw arcs, Roar's
// rings and the fear it leaves, the telegraphs (where the boss's next hit lands), frost and shadow bolts and arrows,
// the warlock's drain, heals, hit stars, blood, fur and dust, ghosts rising, loot glints, the sparkle marker at the
// rock the boss walks to, the leash warning, and dust puffs under walking feet.
//
// Every effect is drawn from g each frame with the same areas and timings as the 2D render.js draws them (radii,
// arcs, ring growth over 0.45 s, slash over 0.18 s, fire fade in 0.25 s and out over the last 1.2 s, ghosts rising
// 7 px a second for 3.5 s, and so on). What is added on top is only looks: flames, embers, smoke, puffs, leaves,
// light. Nearly all of it is a function of game time (g.t) and the effect's own clock, so a paused or frozen game
// shows a still frame of it, as in 2D; only the footfall dust and the scorch left behind by a dead fire keep state.
//
// render3d.js calls createFx(scene, helpers) once, fx.update(g, dt, view) every rendered frame, fx.reset() on a new
// run, and skips its own plain version of every effect named in fx.handles. fx.counts holds what was drawn this frame
// (the check tool compares it with g).

import { PAL, hash, coatRamp } from '/the-endgame-is-me/js/art.js';
import { LEASH, zoneFace, beamEnd, destRock, pathNearest, pathDist } from '/the-endgame-is-me/js/world.js';
import { models } from './assets3d.js';
import { view3d } from './hud.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const fract = v => v - Math.floor(v);
const H1 = (a, b = 0) => hash(a | 0, b | 0);

// sprite cells in the atlas
const SOFT = 0, PUFF = 1, FLAME = 2, STAR = 3, DOT = 4, TUFT = 5, DROP = 6, RING = 7, PLUS = 8, FLAKE = 9, WISP = 10, PETAL = 11, GHOST = 12;

// walks the leash outline (a stadium round the straight path), as levels/clearing.js and render3d.js do
function leashRing(m, leash, step) {
  const { A, B } = m, len = B.x - A.x, arc = Math.PI * leash, per = 2 * len + 2 * arc, out = [];
  for (let s = 0; s < per; s += step) {
    let x, y, nx, ny;
    if (s < len) { x = A.x + s; y = A.y - leash; nx = 0; ny = -1; }
    else if (s < len + arc) { const k = (s - len) / leash - Math.PI / 2; x = B.x + Math.cos(k) * leash; y = B.y + Math.sin(k) * leash; nx = Math.cos(k); ny = Math.sin(k); }
    else if (s < 2 * len + arc) { x = B.x - (s - len - arc); y = A.y + leash; nx = 0; ny = 1; }
    else { const k = (s - 2 * len - arc) / leash + Math.PI / 2; x = A.x + Math.cos(k) * leash; y = A.y + Math.sin(k) * leash; nx = Math.cos(k); ny = Math.sin(k); }
    out.push({ x, y, nx, ny, s });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the sprite atlas

// 4×4 cells of 128 px, white shapes with soft painted shading (the particle colour multiplies them)
function makeAtlas(THREE) {
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S * 4;
  const X = c.getContext('2d');
  const cell = (i, draw) => { X.save(); X.translate((i % 4) * S, Math.floor(i / 4) * S); X.beginPath(); X.rect(0, 0, S, S); X.clip(); draw(X); X.restore(); };
  const rad = (x, cx, cy, r, stops) => { const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r); for (const [o, col] of stops) gr.addColorStop(o, col); return gr; };
  cell(SOFT, x => { x.fillStyle = rad(x, 64, 64, 62, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,0.65)'], [0.7, 'rgba(255,255,255,0.18)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(0, 0, S, S); });
  // a cumulus puff, lit from the upper left, darker underneath: reads as a soft painted volume
  cell(PUFF, x => {
    x.filter = 'blur(3px)';
    for (const [bx, by, r] of [[64, 74, 30], [42, 66, 22], [86, 64, 24], [62, 46, 24], [40, 84, 15], [90, 84, 17], [78, 40, 14]]) {
      x.fillStyle = rad(x, bx - r * 0.4, by - r * 0.45, r * 1.45, [[0, '#ffffff'], [0.55, '#f2f2f2'], [1, '#a8a8a8']]);
      x.beginPath(); x.arc(bx, by, r, 0, TAU); x.fill();
    }
  });
  cell(FLAME, x => {
    x.filter = 'blur(2.5px)';
    x.beginPath(); x.moveTo(64, 6); x.bezierCurveTo(76, 38, 100, 60, 98, 86); x.arc(64, 86, 34, 0, Math.PI); x.bezierCurveTo(28, 60, 52, 38, 64, 6); x.closePath();
    x.fillStyle = rad(x, 64, 90, 64, [[0, '#ffffff'], [0.5, '#f4f4f4'], [1, '#c8c8c8']]); x.fill();
  });
  cell(STAR, x => {
    x.fillStyle = rad(x, 64, 64, 40, [[0, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(0, 0, S, S);
    x.filter = 'blur(1px)';
    x.beginPath(); x.moveTo(64, 4); x.quadraticCurveTo(69, 59, 124, 64); x.quadraticCurveTo(69, 69, 64, 124); x.quadraticCurveTo(59, 69, 4, 64); x.quadraticCurveTo(59, 59, 64, 4);
    x.fillStyle = '#ffffff'; x.fill();
  });
  cell(DOT, x => { x.filter = 'blur(2px)'; x.fillStyle = rad(x, 56, 54, 50, [[0, '#ffffff'], [1, '#d0d0d0']]); x.beginPath(); x.arc(64, 64, 40, 0, TAU); x.fill(); });
  cell(TUFT, x => {
    x.filter = 'blur(1px)';
    x.beginPath(); x.moveTo(64, 6); x.quadraticCurveTo(100, 60, 64, 122); x.quadraticCurveTo(28, 60, 64, 6);
    const gr = x.createLinearGradient(30, 0, 100, 0); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b0b0b0');
    x.fillStyle = gr; x.fill();
    x.strokeStyle = 'rgba(120,120,120,0.6)'; x.lineWidth = 3; x.beginPath(); x.moveTo(64, 14); x.quadraticCurveTo(62, 64, 64, 116); x.stroke();
  });
  cell(DROP, x => {
    x.filter = 'blur(1.5px)';
    x.beginPath(); x.moveTo(64, 10); x.bezierCurveTo(70, 40, 96, 60, 96, 82); x.arc(64, 82, 32, 0, Math.PI); x.bezierCurveTo(32, 60, 58, 40, 64, 10); x.closePath();
    x.fillStyle = rad(x, 64, 84, 40, [[0, '#ffffff'], [1, '#b8b8b8']]); x.fill();
    x.fillStyle = 'rgba(255,255,255,1)'; x.beginPath(); x.ellipse(54, 78, 6, 10, -0.4, 0, TAU); x.fill();
  });
  cell(RING, x => { x.filter = 'blur(3px)'; x.strokeStyle = '#ffffff'; x.lineWidth = 10; x.beginPath(); x.arc(64, 64, 48, 0, TAU); x.stroke(); });
  cell(PLUS, x => {
    x.fillStyle = rad(x, 64, 64, 56, [[0, 'rgba(255,255,255,0.6)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(0, 0, S, S);
    x.filter = 'blur(2px)'; x.strokeStyle = '#ffffff'; x.lineCap = 'round'; x.lineWidth = 24;
    x.beginPath(); x.moveTo(64, 22); x.lineTo(64, 106); x.moveTo(22, 64); x.lineTo(106, 64); x.stroke();
  });
  cell(FLAKE, x => {
    x.filter = 'blur(1px)'; x.beginPath();
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, r = 26 + H1(i, 3) * 26; x[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * r, 64 + Math.sin(a) * r * 0.7); }
    x.closePath(); x.fillStyle = '#e8e8e8'; x.fill();
  });
  cell(WISP, x => {
    x.filter = 'blur(5px)';
    for (let i = 0; i < 9; i++) { const t = i / 8, cx = 64 + Math.sin(t * 5) * 22, cy = 112 - t * 96, r = 22 - t * 13; x.fillStyle = `rgba(255,255,255,${0.75 - t * 0.4})`; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); }
  });
  cell(PETAL, x => { x.filter = 'blur(1px)'; x.fillStyle = rad(x, 56, 50, 50, [[0, '#ffffff'], [1, '#cfcfcf']]); x.beginPath(); x.ellipse(64, 64, 24, 42, 0.5, 0, TAU); x.fill(); });
  // a little spirit of our own: a round soft head, a body that trails off into a curl, two dark dot eyes
  cell(GHOST, x => {
    x.filter = 'blur(1.5px)';
    x.beginPath(); x.arc(64, 46, 30, Math.PI, 0);
    x.bezierCurveTo(94, 74, 82, 92, 76, 104); x.bezierCurveTo(72, 114, 82, 124, 92, 118);
    x.bezierCurveTo(80, 128, 60, 120, 60, 102); x.bezierCurveTo(50, 92, 34, 76, 34, 46); x.closePath();
    x.fillStyle = rad(x, 58, 40, 70, [[0, '#ffffff'], [0.6, '#f0f0f0'], [1, '#bcbcbc']]); x.fill();
    x.filter = 'none'; x.fillStyle = '#26324a';
    x.beginPath(); x.ellipse(53, 50, 3.6, 5.4, 0, 0, TAU); x.ellipse(75, 50, 3.6, 5.4, 0, 0, TAU); x.fill();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  return tex;
}

// ------------------------------------------------------------------------------------------------ shader bits

const NOISE = /* glsl */`
float fx_h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float fx_n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(fx_h(i), fx_h(i + vec2(1, 0)), u.x), mix(fx_h(i + vec2(0, 1)), fx_h(i + vec2(1, 1)), u.x), u.y); }
float fx_fbm(vec2 p){ return fx_n(p) * 0.55 + fx_n(p * 2.1 + 3.1) * 0.3 + fx_n(p * 4.3 + 7.7) * 0.15; }
`;

// ------------------------------------------------------------------------------------------------ the effects

export function createFx(scene, helpers) {
  const { THREE, camera, renderer, quality } = helpers;
  const hi = quality !== 'low';
  const root = new THREE.Group(); root.name = 'fx'; scene.add(root);
  const COL = {};
  const C = hex => COL[hex] || (COL[hex] = new THREE.Color(hex));
  const FIRE = [C(PAL.fire0), C(PAL.fire1), C(PAL.fire2), C(PAL.fire3)];
  const atlas = makeAtlas(THREE);

  // ---------------------------------------------------------------------------------------------- particles

  function pointLayer(cap, additive, order) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(cap * 3), colA = new Float32Array(cap * 4), size = new Float32Array(cap), misc = new Float32Array(cap * 2);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(colA, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aMisc', new THREE.BufferAttribute(misc, 2).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uAtlas: { value: atlas }, uScale: { value: 400 } },
      vertexShader: /* glsl */`
        attribute vec4 aCol; attribute float aSize; attribute vec2 aMisc; uniform float uScale;
        varying vec4 vC; varying vec2 vCell; varying vec2 vRot;
        void main(){
          vC = aCol; vCell = vec2(mod(aMisc.x, 4.0), floor(aMisc.x / 4.0)); vRot = vec2(cos(aMisc.y), sin(aMisc.y));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uScale / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uAtlas; varying vec4 vC; varying vec2 vCell; varying vec2 vRot;
        void main(){
          vec2 q = gl_PointCoord - 0.5;
          q = vec2(vRot.x * q.x - vRot.y * q.y, vRot.y * q.x + vRot.x * q.y) * 1.0 + 0.5;
          if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) discard;
          vec2 uv = vec2((vCell.x + 0.015 + q.x * 0.97) / 4.0, 1.0 - (vCell.y + 0.015 + q.y * 0.97) / 4.0);
          vec4 t = texture2D(uAtlas, uv);
          float a = t.a * vC.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vC.rgb * t.rgb, a);
          #include <colorspace_fragment>
        }`,
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false; pts.renderOrder = order;
    root.add(pts);
    let n = 0;
    return {
      mat,
      begin() { n = 0; },
      // world x, height, world y; a THREE.Color; alpha; diameter (world px); sprite cell; rotation
      add(x, h, y, c, a, s, cell = SOFT, rot = 0) {
        if (n >= cap || a <= 0.003 || s <= 0) return;
        const i3 = n * 3, i4 = n * 4;
        pos[i3] = x; pos[i3 + 1] = h; pos[i3 + 2] = y;
        colA[i4] = c.r; colA[i4 + 1] = c.g; colA[i4 + 2] = c.b; colA[i4 + 3] = a > 1 ? 1 : a;
        size[n] = s; misc[n * 2] = cell; misc[n * 2 + 1] = rot;
        n++;
      },
      end() {
        g.setDrawRange(0, n);
        for (const k of ['position', 'aCol', 'aSize', 'aMisc']) { const at = g.attributes[k]; at.needsUpdate = true; at.clearUpdateRanges?.(); at.addUpdateRange?.(0, n * at.itemSize); }
      },
      get count() { return n; },
    };
  }
  const NORM = pointLayer(hi ? 3000 : 1600, false, 6);   // painted puffs: dust, smoke, fur, blood, leaves, ghosts
  const ADD = pointLayer(hi ? 3000 : 1600, true, 7);     // light: flames, embers, sparkles, glows

  // ---------------------------------------------------------------------------------------------- ground decals

  // one instanced quad per decal, lying on the ground; the style picks what the fragment paints
  const D_RING = 0, D_DISC = 1, D_SCORCH = 2, D_FIREBED = 3, D_SECTOR = 4, D_CRACKS = 5;
  function decalLayer(cap, additive, order) {
    const base = new THREE.PlaneGeometry(2, 2); base.rotateX(-Math.PI / 2);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute('position', base.getAttribute('position'));
    const mk = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    const A = { iPos: mk(4), iA: mk(4), iB: mk(4), iC0: mk(3), iC1: mk(3) };
    for (const k in A) g.setAttribute(k, A[k]);
    g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      uniforms: { uTime: { value: 0 }, f0: { value: FIRE[0] }, f1: { value: FIRE[1] }, f2: { value: FIRE[2] }, f3: { value: FIRE[3] } },
      vertexShader: /* glsl */`
        attribute vec4 iPos; attribute vec4 iA; attribute vec4 iB; attribute vec3 iC0; attribute vec3 iC1;
        varying vec2 vL; varying float vR; varying float vStyle; varying vec4 vA; varying vec4 vB; varying vec3 vC0; varying vec3 vC1;
        void main(){
          vL = position.xz * iPos.z; vR = iPos.z; vStyle = iPos.w; vA = iA; vB = iB; vC0 = iC0; vC1 = iC1;
          gl_Position = projectionMatrix * viewMatrix * vec4(iPos.x + vL.x, 0.14 + iPos.w * 0.01, iPos.y + vL.y, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform vec3 f0, f1, f2, f3;
        varying vec2 vL; varying float vR; varying float vStyle; varying vec4 vA; varying vec4 vB; varying vec3 vC0; varying vec3 vC1;
        ${NOISE}
        void main(){
          float d = length(vL), seed = vA.x, a = 0.0; vec3 col = vC0;
          int st = int(vStyle + 0.5);
          float ang = atan(vL.y, vL.x);
          if (st == 0) {
            // a ring: a band at radius p1, p2 wide, ragged like a brush stroke, and a faint wash inside it (p3)
            float r = vA.z, w = vA.w;
            float n = fx_n(vec2(ang * 5.0 + seed, d * 0.25 + seed));
            float band = 1.0 - smoothstep(w * 0.3, w, abs(d - r) + (n - 0.5) * w * 0.7);
            float fill = vB.x * smoothstep(r * 0.25, r, d) * (1.0 - smoothstep(r - w * 0.3, r + w * 0.2, d));
            a = max(band, fill * (0.6 + 0.4 * n));
            col = mix(vC1, vC0, band);
          } else if (st == 1) {
            // a soft pool of light, flickering by p1
            float k = d / vR;
            a = pow(max(0.0, 1.0 - k), 1.7) * (1.0 - vA.z * fx_n(vec2(uTime * 9.0 + seed, seed)));
          } else if (st == 2) {
            // a scorch: a ragged dark blotch with ash flecks (c1); p1 makes the flecks glow like embers
            float n = fx_fbm(vL * 0.22 + seed);
            float k = d / vR + (n - 0.5) * 0.6;
            a = smoothstep(0.9, 0.35, k) * (0.75 + 0.25 * fx_fbm(vL * 0.4 + seed * 1.7));
            float fl = fx_fbm(vL * 0.42 + seed * 2.3);
            col = mix(vC0, vC1, smoothstep(0.5, 0.72, fl) * 0.55);
            if (vA.z > 0.0) col = mix(col, mix(f1, f2, smoothstep(0.62, 0.75, fl)), vA.z * smoothstep(0.48, 0.66, fl) * (0.6 + 0.4 * fx_n(vec2(uTime * 6.0, seed))));
          } else if (st == 3) {
            // burning ground, as 2D drawFires: hot in the middle, ragged and darker toward the rim, thinning as it fades
            float fade = vA.z, k = d / vR;
            float h = fx_n(vL * 0.85 + vec2(seed, -uTime * 2.6)) * 0.62 + fx_n(vL * 2.0 - vec2(uTime * 2.1, seed)) * 0.38;
            if (k > 1.0 || h < 0.12 + k * 0.42 * (2.0 - fade)) discard;
            col = k < 0.35 && h > 0.58 ? f3 : k < 0.62 ? f2 : h > 0.62 ? f1 : f0;
            a = fade;
          } else if (st == 4) {
            // a cone of light on the ground: facing p1, half-arc p2, reach p3
            float ad = abs(mod(ang - vA.z + 3.14159265, 6.2831853) - 3.14159265);
            a = (1.0 - smoothstep(vA.w * 0.6, vA.w * 1.25, ad)) * (1.0 - smoothstep(vB.x * 0.35, vB.x, d)) * smoothstep(3.0, 14.0, d);
            a *= 0.8 + 0.2 * fx_n(vec2(uTime * 11.0, seed)) + 0.15 * (fx_n(vL * 0.15 + vec2(0.0, -uTime * 3.0)) - 0.5);
          } else if (st == 5) {
            // cracks and a scuff where a foot came down
            float n = fx_n(vec2(d * 0.22, seed * 3.0));
            float f = abs(fract(ang * 7.0 / 6.2831853 + n * 0.55 + seed) - 0.5);
            float cr = (1.0 - smoothstep(0.012, 0.04, f * (0.6 + d / vR))) * smoothstep(vR * 0.8, vR * 0.3, d) * step(4.5, d);
            float scuff = 0.55 * (1.0 - smoothstep(vR * 0.15, vR * 0.6, d + (fx_n(vL * 0.4 + seed) - 0.5) * 6.0));
            a = max(cr, scuff);
            col = mix(vC1, vC0, step(scuff, cr));
          }
          a *= vA.y;
          if (a < 0.004) discard;
          gl_FragColor = vec4(col, a);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.renderOrder = order;
    root.add(mesh);
    let n = 0;
    return {
      mat,
      begin() { n = 0; },
      // x, y (world), R (outer radius of the quad), style, seed, alpha, p1..p6, c0, c1
      add(x, y, R, style, seed, a, p1 = 0, p2 = 0, p3 = 0, p4 = 0, c0 = null, c1 = null) {
        if (n >= cap || a <= 0.003) return;
        A.iPos.setXYZW(n, x, y, R, style); A.iA.setXYZW(n, seed, a, p1, p2); A.iB.setXYZW(n, p3, p4, 0, 0);
        const k0 = c0 || FIRE[2], k1 = c1 || k0;
        A.iC0.setXYZ(n, k0.r, k0.g, k0.b); A.iC1.setXYZ(n, k1.r, k1.g, k1.b);
        n++;
      },
      end() { g.instanceCount = n; for (const k in A) A[k].needsUpdate = true; },
      get count() { return n; },
    };
  }
  const DEC = decalLayer(hi ? 400 : 240, false, 2);
  const DECA = decalLayer(hi ? 160 : 100, true, 3);

  // ---------------------------------------------------------------------------------------------- flame tongues

  // camera-facing flames standing on the ground, painted in flat bands (cream core, gold, orange, a dark red edge)
  const FLAMES = (() => {
    const cap = hi ? 360 : 200;
    const base = new THREE.PlaneGeometry(1, 1, 1, 6); base.translate(0, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute('position', base.getAttribute('position'));
    const iF = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const iG = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iF', iF); g.setAttribute('iG', iG); g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, f0: { value: FIRE[0] }, f1: { value: FIRE[1] }, f2: { value: FIRE[2] }, f3: { value: FIRE[3] } },
      vertexShader: /* glsl */`
        attribute vec4 iF; attribute vec4 iG; uniform float uTime;
        varying vec2 vUv; varying vec2 vS;
        void main(){
          vUv = position.xy; vS = iG.xy;
          vec3 base = vec3(iF.x, iG.w, iF.y);
          vec3 toCam = cameraPosition - base; toCam.y = 0.0;
          vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-4, 0.0, 0.0));
          float y = position.y;
          float sway = sin(uTime * 6.0 + iG.x * 9.0) * 0.1 * y * y + iG.z * y * y;
          vec3 w = base + right * (position.x + sway) * iF.w + vec3(0.0, y * iF.z, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform vec3 f0, f1, f2, f3; varying vec2 vUv; varying vec2 vS;
        ${NOISE}
        void main(){
          float y = vUv.y, x = vUv.x, s = vS.x * 17.0;
          float n = fx_n(vec2(x * 2.5 + s, y * 2.2 - uTime * 3.4));
          x += (n - 0.5) * 0.42 * y;
          float w = 0.47 * pow(max(0.0, 1.0 - y), 0.7) * sqrt(clamp(y * 7.0 + 0.12, 0.0, 1.0));
          float e = abs(x) / max(w, 1e-3);
          float cut = fx_n(vec2(x * 3.5 + s, y * 3.0 - uTime * 4.5));
          if (e > 1.0 || y > 0.5 + cut * 0.55) discard;
          float core = e * 0.85 + y * 0.95 + (0.5 - cut) * 0.35;
          vec3 c = core < 0.5 ? f3 : core < 0.88 ? f2 : core < 1.25 ? f1 : f0;
          float a = vS.y * smoothstep(1.0, 0.82, e);
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 5;
    root.add(mesh);
    let n = 0;
    return {
      mat,
      begin() { n = 0; },
      // world x, y; height; width; seed; alpha; lean; base height
      add(x, y, h, w, seed, a, lean = 0, base = 0) {
        if (n >= cap || a <= 0.01 || h <= 0.05) return;
        iF.setXYZW(n, x, y, h, w); iG.setXYZW(n, seed, a, lean, base); n++;
      },
      end() { g.instanceCount = n; iF.needsUpdate = true; iG.needsUpdate = true; },
    };
  })();

  // ---------------------------------------------------------------------------------------------- telegraphs

  // where the boss's attack will land, exactly the 2D area: from 8 px out to the range, inside the arc (Stomp: all
  // round), or a lane for the charge and the beam. Filled with brushed hatching up to how far the wind-up has got,
  // a ragged brush edge, blinking faster in the last 40% of the wind-up.
  function teleMat() {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      uniforms: { uR: { value: 30 }, uHalf: { value: 1 }, uFace: { value: 0 }, uProg: { value: 0 }, uChannel: { value: 0 }, uBlink: { value: 0 },
        uLane: { value: 0 }, uWidth: { value: 5 }, uDim: { value: 1 }, uCol: { value: C(PAL.tele) }, uHot: { value: C('#ffd0a0') }, uTime: { value: 0 } },
      vertexShader: 'varying vec2 vL; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vL = w.xz - modelMatrix[3].xz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`
        uniform float uR, uHalf, uFace, uProg, uChannel, uBlink, uLane, uWidth, uDim, uTime; uniform vec3 uCol, uHot; varying vec2 vL;
        ${NOISE}
        float angD(float a, float b){ return mod(a - b + 3.14159265, 6.2831853) - 3.14159265; }
        void main(){
          float dist = length(vL), edge = 0.0, filled = 0.0, inside = 0.0;
          float paper = fx_n(vL * 0.6) * 0.5 + fx_n(vL * 1.7 + 4.0) * 0.5;
          float wob = (fx_n(vL * 0.35 + 9.0) - 0.5) * 0.9;
          if (uLane > 0.5) {
            float c = cos(uFace), s = sin(uFace);
            float lx = vL.x * c + vL.y * s, ly = -vL.x * s + vL.y * c;
            if (lx < 8.0 || lx > uR || abs(ly) > uWidth) discard;
            float ed = min(uR - lx, uWidth - abs(ly));
            edge = 1.0 - smoothstep(0.6, 1.5, ed + wob * 0.5);
            filled = step(lx, 8.0 + (uR - 8.0) * uProg);
          } else {
            if (dist > uR || dist < 8.0) discard;
            float ed = uR - dist;
            if (uHalf < 3.1) {
              float ad = abs(angD(atan(vL.y, vL.x), uFace));
              if (ad > uHalf) discard;
              ed = min(ed, (uHalf - ad) * dist);
            }
            ed = min(ed, dist - 8.0 + 2.0);
            edge = 1.0 - smoothstep(0.6, 1.6, ed + wob * 0.5);
            filled = step(dist, 8.0 + (uR - 8.0) * uProg);
          }
          // brushed hatching: diagonal strokes that swap places as it blinks
          float hatch = fract((vL.x + vL.y) * 0.22 + uBlink * 0.5 + (paper - 0.5) * 0.35);
          float stroke = smoothstep(0.18, 0.32, hatch) * (1.0 - smoothstep(0.58, 0.72, hatch));
          float on = uChannel > 0.5 ? 0.35 : 0.85;
          float fillA = uChannel > 0.5 ? mix(0.04, 0.13, stroke) : mix(0.15, 0.44, stroke);
          float a = filled > 0.5 ? fillA : 0.05 + 0.06 * stroke;
          a = max(a, edge * on);
          a *= 0.85 + 0.3 * paper;
          vec3 col = mix(uCol, uHot, edge * 0.25 * (1.0 - uChannel) + filled * stroke * 0.1);
          gl_FragColor = vec4(col, a * uDim);
          #include <colorspace_fragment>
        }`,
    });
  }
  const tele = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), teleMat());
    m.rotation.x = Math.PI / 2; m.renderOrder = 3; m.visible = false; m.frustumCulled = false;
    root.add(m);
    return m;
  });

  // ---------------------------------------------------------------------------------------------- slash arcs

  // a claw stroke: a crescent ribbon round the boss that sweeps across the arc in 0.18 s like 2D drawSlash, thick
  // at its head and tapering away behind it, dipping as it goes (the paw comes down through the swing)
  function slashArc() {
    const N = 40, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) for (const v of [-1, 1]) { pos.push(0, 0, 0); uv.push(i / N, v); }
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uC: { value: new THREE.Vector3() }, uFace: { value: 0 }, uDir: { value: 1 }, uSweep: { value: 1.9 }, uRad: { value: 17 }, uWidth: { value: 2 }, uK: { value: 0 },
        uJ: { value: 0 }, uH: { value: 6 }, uA: { value: 1 }, uCol0: { value: C('#ffffff') }, uCol1: { value: C(PAL.cream) }, uEdge: { value: C('#e8b070') } },
      vertexShader: /* glsl */`
        attribute vec2 aUV; uniform vec3 uC; uniform float uFace, uDir, uSweep, uRad, uWidth, uK, uJ, uH; varying vec2 vUV;
        void main(){
          vUV = aUV;
          float head = uK * 1.6 + 0.2, u = aUV.x;
          float ang = uFace + uDir * (-uSweep * 0.5 + u * uSweep + uJ * 0.08);
          float behind = clamp((head - u) / 1.25, 0.0, 1.0);
          float prof = (1.0 - behind) * smoothstep(-0.02, 0.06, head - u);
          float r = uRad + aUV.y * uWidth * 0.5 * max(prof, 0.04);
          float h = uH + 2.2 - u * 4.4;
          gl_Position = projectionMatrix * viewMatrix * vec4(uC + vec3(cos(ang) * r, h, sin(ang) * r), 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uK, uA; uniform vec3 uCol0, uCol1, uEdge; varying vec2 vUV;
        void main(){
          float head = uK * 1.6 + 0.2;
          if (vUV.x > head) discard;
          float behind = (head - vUV.x) / 1.25;
          if (behind > 1.0) discard;
          float v = abs(vUV.y);
          float a = uA * (1.0 - uK) * (1.0 - behind * behind) * (1.0 - smoothstep(0.55, 1.0, v));
          vec3 c = mix(uCol0, uCol1, smoothstep(0.0, 0.6, v + behind * 0.5));
          c = mix(c, uEdge, smoothstep(0.55, 0.95, v) * 0.6);
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.renderOrder = 8; m.visible = false;
    root.add(m);
    return m;
  }
  const slashes = Array.from({ length: hi ? 18 : 12 }, slashArc);

  // ---------------------------------------------------------------------------------------------- ribbons (drains)

  function ribbon(N) {
    const pos = new Float32Array((N + 1) * 2 * 3), uv = [], idx = [];
    for (let i = 0; i <= N; i++) for (const v of [-1, 1]) uv.push(i / N, v);
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
  const drainMat = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 1 }, cDark: { value: C('#3a1260') }, cMid: { value: C('#8a3ad0') }, cHi: { value: C('#e0a0ff') } },
    vertexShader: 'attribute vec2 aUV; varying vec2 vUV; void main(){ vUV = aUV; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uT, uA; uniform vec3 cDark, cMid, cHi; varying vec2 vUV;
      ${NOISE}
      void main(){
        float s = vUV.x, v = abs(vUV.y);
        float wob = (fx_n(vec2(s * 14.0 + uT * 9.0, 1.0)) - 0.5) * 0.5;
        v = abs(vUV.y + wob * 0.6);
        float body = 1.0 - smoothstep(0.45, 1.0, v), core = 1.0 - smoothstep(0.0, 0.35, v);
        float flow = fract(s * 7.0 + uT * 6.6 + wob);
        float hl = smoothstep(0.7, 0.9, flow) * (1.0 - smoothstep(0.9, 1.0, flow));
        vec3 c = mix(cDark, cMid, body * 0.8 + core * 0.2);
        c = mix(c, cHi, max(core * 0.45, hl * body * 0.9));
        float a = uA * body * (0.7 + 0.3 * hl) * smoothstep(0.0, 0.05, s) * smoothstep(1.0, 0.92, s);
        if (a < 0.005) discard;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  });
  const DRN = 30;
  const drains = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(ribbon(DRN), drainMat()); m.frustumCulled = false; m.renderOrder = 8; m.visible = false; root.add(m); return m; });

  // ---------------------------------------------------------------------------------------------- the leash line

  // the edge of the boss's leash, painted on the ground: faint where the boss nears it, blinking red-orange all the
  // way round while it evades (the 2D boss blinks at 12 a second then)
  const leashMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    uniforms: { uT: { value: 0 }, uB: { value: new THREE.Vector2() }, uEvade: { value: 0 }, uNear: { value: 0 }, uCol: { value: C('#ff5a2a') }, uHot: { value: C('#ffd27a') } },
    vertexShader: 'attribute vec2 aUV; varying vec2 vUV; varying vec2 vW; void main(){ vUV = aUV; vW = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uT, uEvade, uNear; uniform vec2 uB; uniform vec3 uCol, uHot; varying vec2 vUV; varying vec2 vW;
      void main(){
        float v = abs(vUV.y);
        float dash = smoothstep(0.35, 0.45, fract(vUV.x / 7.0 - uT * 0.8)) * (1.0 - smoothstep(0.8, 0.9, fract(vUV.x / 7.0 - uT * 0.8)));
        float near = uNear * (1.0 - smoothstep(18.0, 60.0, distance(vW, uB)));
        float k = max(uEvade, near);
        float a = k * (0.35 + 0.65 * dash) * (1.0 - smoothstep(0.4, 1.0, v));
        if (a < 0.005) discard;
        gl_FragColor = vec4(mix(uCol, uHot, (1.0 - v) * 0.5 * dash), a);
        #include <colorspace_fragment>
      }`,
  });
  let leashMesh = null, leashFor = null;
  function buildLeash(m) {
    if (leashMesh) { root.remove(leashMesh); leashMesh.geometry.dispose(); leashMesh = null; }
    leashFor = m;
    if (!m?.A || !m?.B || m.mode !== 'patrol') return;
    const pts = leashRing(m, LEASH, 1.5), w = 1.3, pos = [], uv = [], idx = [];
    pts.push({ ...pts[0], s: pts[pts.length - 1].s + 1.5 });
    pts.forEach((p, i) => {
      pos.push(p.x - p.nx * w, 0.25, p.y - p.ny * w, p.x + p.nx * w, 0.25, p.y + p.ny * w);
      uv.push(p.s, -1, p.s, 1);
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    leashMesh = new THREE.Mesh(g, leashMat);
    leashMesh.frustumCulled = false; leashMesh.renderOrder = 3;
    root.add(leashMesh);
  }

  // ---------------------------------------------------------------------------------------------- lights

  // fire lights the meadow and whoever stands in it: one light for the breath, one for the burning ground
  const breathLight = new THREE.PointLight(C('#ff9a3c'), 0, 150, 1.25);
  const fireLight = new THREE.PointLight(C('#ff8a30'), 0, 130, 1.3);
  root.add(breathLight, fireLight);

  // ---------------------------------------------------------------------------------------------- bolt models

  const boltPool = {};
  function boltModel(kind, i) {
    const name = kind === 'frost' ? 'frost_bolt' : kind === 'shadow' ? 'shadow_bolt' : kind === 'arrow' ? 'arrow' : null;
    const rec = name && models.props?.[name];
    if (!rec) return null;
    const pool = boltPool[kind] ||= [];
    if (!pool[i]) {
      const o = rec.scene.clone(true);
      o.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } });
      o.scale.setScalar(kind === 'arrow' ? 1.15 : 1.7);
      root.add(o); pool[i] = o;
    }
    return pool[i];
  }

  // ---------------------------------------------------------------------------------------------- state

  const partInfo = new WeakMap();   // g.parts entry → where and how it started
  const boltPrev = new WeakMap();   // bolt → last position (for homing bolts without a velocity yet)
  let fireSeen = new Map();         // fire → { x, y, r } (to leave a scorch where one goes out)
  const scorches = [];              // { x, y, r, t0 }
  const scuffs = [];                // { x, y, r, t0 }: where a Stomp landed
  const seenRings = new WeakSet();
  const local = [];                 // footfall dust: { x, h, y, vx, vh, vy, t, life, s0, s1, a0, c }
  let lastT = 0, lastWalk = null, lastRun = null;
  const unitWalk = new WeakMap();
  const counts = {};
  const cnt = k => { counts[k] = (counts[k] || 0) + 1; };

  // ---------------------------------------------------------------------------------------------- per frame

  const tmpV = new THREE.Vector3();
  function update(g, dt, view = {}) {
    for (const k in counts) delete counts[k];
    const T = g.t || 0;
    if (g !== lastRun || T < lastT) { reset(); lastRun = g; }
    const dtg = clamp(T - lastT, 0, 0.1);
    lastT = T;
    NORM.begin(); ADD.begin(); DEC.begin(); DECA.begin(); FLAMES.begin();
    DEC.mat.uniforms.uTime.value = T; DECA.mat.uniforms.uTime.value = T; FLAMES.mat.uniforms.uTime.value = T;
    breathLight.intensity = 0; fireLight.intensity = 0;
    if (leashFor !== g.map) buildLeash(g.map);

    const b = g.boss;
    doTelegraph(g, T);
    doBreath(g, T);
    doFires(g, T);
    doRings(g, T);
    doParts(g, T);
    doBolts(g, T);
    doDrains(g, T);
    doGhosts(g, T);
    doMarker(g, T);
    doUnits(g, T);
    doLoot(g, T);
    doFeet(g, T, dtg);
    doLeash(g, T);

    NORM.end(); ADD.end(); DEC.end(); DECA.end(); FLAMES.end();
    const sc = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    NORM.mat.uniforms.uScale.value = sc; ADD.mat.uniforms.uScale.value = sc;
  }

  // ---------------------------------------------------------------------------------------------- telegraph

  function doTelegraph(g, T) {
    for (const m of tele) m.visible = false;
    const b = g.boss, a = b.act;
    if (!a || b.dead) return;
    const k = a.kind, d = g.abil[k];
    if (!d || k === 'shake' || k === 'summon' || k === 'ice' || k === 'haste') return;
    const set = (m, R, u) => {
      m.visible = true; m.position.set(b.x, 0.16, b.y); m.scale.set(R + 2, R + 2, 1);
      const U = m.material.uniforms;
      for (const n in u) U[n].value = u[n];
      U.uTime.value = T;
    };
    if (k === 'roar') {
      if (a.fired) return;
      // the 2D ring growing from 6 to 14 px over the wind-up, and the air pulled in toward the mouth
      const rr = 6 + a.t / d.wind * 8;
      DEC.add(b.x, b.y, rr + 3, D_RING, 3, 0.6, rr, 1.4, 0, 0, C(PAL.cream), C(PAL.cream));
      const m = helpers.mouth(g);
      for (let i = 0; i < 10; i++) {
        const s = fract(T * 2.2 + i / 10), ang = i * 2.4 + 0.5, r = (1 - s) * 12;
        NORM.add(m.x + Math.cos(ang) * r, m.y + Math.sin(i * 1.7) * r * 0.5, m.z + Math.sin(ang) * r, C('#ffffff'), 0.35 * s, 1.6 + s, WISP, ang);
      }
      cnt('telegraph');
      return;
    }
    if (k === 'charge' || k === 'beam') {
      if (a.fired) return;
      const len = k === 'beam' ? beamEnd(g).len : d.range, prog = a.t / d.wind;
      const blink = Math.floor(T * (prog > 0.6 ? 24 : 10)) & 1;
      if (k === 'beam' && d.side) set(tele[1], len + 4, { uR: len, uLane: 1, uWidth: d.width * 3, uFace: b.face, uProg: prog, uBlink: blink, uDim: 0.5, uChannel: 0 });
      set(tele[0], len + 4, { uR: len, uLane: 1, uWidth: d.width, uFace: b.face, uProg: prog, uBlink: blink, uDim: 1, uChannel: 0 });
      cnt('telegraph');
      return;
    }
    if (a.fired && k !== 'breath') return;
    const prog = a.fired ? 1 : a.t / d.wind;
    const blink = Math.floor(T * (prog > 0.6 ? 24 : 10)) & 1;
    set(tele[0], d.range, { uR: d.range, uLane: 0, uHalf: k === 'stomp' ? 4 : d.arc / 2, uFace: zoneFace(g, k), uProg: prog, uChannel: a.fired ? 1 : 0, uBlink: blink, uDim: 1 });
    cnt('telegraph');
  }

  // ---------------------------------------------------------------------------------------------- Fire Breath

  // While the breath winds up the mouth glows and sparks gather in it; once it fires, a stream of painted flame
  // pours along the 2D cone (the arc and the reach), cream-hot at the mouth, gold, orange, red, then a little dark
  // smoke at the far end; the ground glows under it and a warm light falls on everything near.
  function doBreath(g, T) {
    const b = g.boss, a = b.act;
    if (!a || a.kind !== 'breath' || b.dead) return;
    const d = g.abil.breath, m = helpers.mouth(g), face = b.face;
    if (!a.fired) {
      const k = sat(a.t / d.wind);
      ADD.add(m.x, m.y, m.z, FIRE[2], 0.5 * k, 3 + 6 * k, SOFT);
      ADD.add(m.x, m.y, m.z, FIRE[3], 0.7 * k, 1.5 + 2.5 * k, SOFT);
      for (let i = 0; i < 9; i++) {
        const s = fract(T * 2.4 + i / 9), ang = i * 2.399 + T, r = (1 - s) * (5 + 4 * k);
        ADD.add(m.x + Math.cos(ang) * r, m.y + Math.sin(ang * 1.3) * r * 0.6, m.z + Math.sin(ang) * r, i % 3 ? FIRE[2] : FIRE[3], 0.9 * k * s, 0.7 + 0.6 * s, STAR, ang);
      }
      for (let i = 0; i < 3; i++) {
        const s = fract(T * 1.3 + i / 3);
        NORM.add(m.x - Math.cos(face) * 2 + Math.sin(T * 3 + i) * s, m.y + 1 + s * 5, m.z - Math.sin(face) * 2, C('#8a8078'), 0.35 * (1 - s) * k, 1.5 + s * 3, PUFF, i);
      }
      breathLight.position.set(m.x, m.y + 2, m.z);
      breathLight.intensity = 12 * k;
      return;
    }
    const ft = a.t - d.wind, front = sat(ft / 0.3), left = d.wind + d.dur - a.t, tail = sat(left / 0.25);
    const flick = 0.85 + 0.15 * Math.sin(T * 37) * Math.sin(T * 23 + 1);
    const range = d.range, half = d.arc / 2, ca = Math.cos(face), sa = Math.sin(face);
    // the ground glows orange under the cone
    DECA.add(b.x, b.y, range * 1.15, D_SECTOR, 5, 0.55 * front * tail, face, half, range * 1.1, 0, C('#ff7a2a'));
    DECA.add(b.x + ca * range * 0.4, b.y + sa * range * 0.4, range * 0.45, D_DISC, 7, 0.25 * front * tail, 0.4, 0, 0, 0, C('#ffb050'));
    // the stream
    const N = hi ? 46 : 30, rate = 1 / 0.55;
    for (let i = 0; i < N; i++) {
      const ph = T * rate + i / N, s = fract(ph), cyc = Math.floor(ph);
      if (s > front) continue;
      const ang = face + (H1(i * 7 + 1, cyc) - 0.5) * 2 * half * 0.92;
      const e = 1 - Math.pow(1 - s, 1.7);
      const ex = b.x + Math.cos(ang) * range * 0.98, ey = b.y + Math.sin(ang) * range * 0.98;
      const x = lerp(m.x, ex, e), y = lerp(m.z, ey, e);
      const h = lerp(m.y, 1.6, smooth(0, 0.75, s)) + Math.sin(T * 9 + i) * s * 1.2;
      const sz = (2.4 + 16 * s) * (0.8 + 0.4 * H1(i, cyc + 5));
      const rot = H1(i + 3, cyc) * TAU + s * 2;
      const fade = (1 - smooth(0.72, 1, s)) * tail;
      // the painted body of the flame (orange and gold, not see-through), then the glow over it
      if (s > 0.08) NORM.add(x, h, y, s < 0.35 ? FIRE[2] : s < 0.7 ? FIRE[1] : FIRE[0], 0.55 * fade, sz * 0.85, FLAME, rot * 0.3 - 0.0);
      ADD.add(x, h + 0.4, y, s < 0.14 ? C('#fff6d8') : s < 0.4 ? FIRE[3] : s < 0.65 ? FIRE[2] : FIRE[1], 0.5 * fade * flick, sz * 0.75, s < 0.5 ? FLAME : PUFF, rot);
      if (s > 0.78 && i % 2 === 0) NORM.add(x, h + (s - 0.78) * 18, y, C('#5a4e48'), 0.32 * tail * (1 - smooth(0.85, 1, s)) + 0.05, sz * 0.8, PUFF, rot);
    }
    // embers thrown wide of the cone
    for (let i = 0; i < (hi ? 20 : 10); i++) {
      const ph = T * 1.4 + i / 20, s = fract(ph), cyc = Math.floor(ph);
      if (s > front) continue;
      const ang = face + (H1(i * 3 + 7, cyc) - 0.5) * 2 * half * 1.3, dist = 10 + s * range * 1.05;
      ADD.add(b.x + Math.cos(ang) * dist, lerp(m.y, 0.8, s) + Math.sin(s * Math.PI) * 6, b.y + Math.sin(ang) * dist, i % 3 ? C(PAL.ember) : FIRE[3], (1 - s) * tail, 0.55 + H1(i, cyc) * 0.5, DOT);
    }
    // the white-hot mouth
    ADD.add(m.x, m.y, m.z, FIRE[3], 0.8 * tail * flick, 6, SOFT);
    ADD.add(m.x + ca * 2, m.y, m.z + sa * 2, C('#ffffff'), 0.6 * tail, 2.8, SOFT);
    breathLight.position.set(b.x + ca * range * 0.35, 9, b.y + sa * range * 0.35);
    breathLight.intensity = 70 * front * tail * flick;
  }

  // ---------------------------------------------------------------------------------------------- burning ground

  function doFires(g, T) {
    let wx = 0, wy = 0, wsum = 0;
    const next = new Map();
    const wind = g.map?.wind || { x: 6, y: -3 };
    for (const f of g.fires) {
      cnt('fire');
      const fade = f.t < 0.25 ? f.t / 0.25 : f.t > f.life - 1.2 ? Math.max(0, (f.life - f.t) / 1.2) : 1;
      const sd = (Math.round(f.x * 7 + f.y * 13) & 63);
      next.set(f, { x: f.x, y: f.y, r: f.r });
      // scorched earth under it, darkening as it burns
      DEC.add(f.x, f.y, f.r * 1.35, D_SCORCH, sd, 0.42 * sat(f.t / 1.2), 0, 0, 0, 0, C('#2c221c'), C('#6a6058'));
      // the burning ground itself, then a soft glow round it
      DEC.add(f.x, f.y, f.r, D_FIREBED, sd * 0.37, 1, fade);
      DECA.add(f.x, f.y, f.r * 2.6, D_DISC, sd, 0.3 * fade, 0.35, 0, 0, 0, C('#ff8a2a'));
      // flame tongues
      const n = 2 + Math.round(f.r * 0.6), dying = f.t > f.life - 1.2;
      for (let j = 0; j < n; j++) {
        const ang = H1(j, sd) * TAU, rr = f.r * 0.55 * Math.sqrt(H1(j + 9, sd));
        const fl = 0.8 + 0.25 * Math.sin(T * (7 + j) + j * 2.1);
        const h = f.r * (1.0 + 0.9 * H1(j + 3, sd)) * fade * fl * (j === 0 ? 1.35 : 1);
        FLAMES.add(f.x + Math.cos(ang) * rr, f.y + Math.sin(ang) * rr, h, f.r * (0.5 + 0.25 * H1(j + 5, sd)) * (0.5 + 0.5 * fade), H1(j, sd + 1), 0.95 * Math.min(1, fade * 1.5), wind.x * 0.004);
      }
      // a bloom of warm light over it
      ADD.add(f.x, f.r * 0.6, f.y, FIRE[2], 0.22 * fade, f.r * 3.2, SOFT);
      // embers rising, and soft grey smoke drifting off with the wind
      for (let j = 0; j < (hi ? 4 : 2); j++) {
        const per = 1.1 + H1(j, sd + 3) * 0.7, s = fract(T / per + H1(j, sd + 4)), ang = H1(j + 2, sd) * TAU;
        ADD.add(f.x + Math.cos(ang) * f.r * 0.5 + Math.sin(T * 3 + j) * s * 1.5 + wind.x * s * 0.2, 1 + s * 15, f.y + Math.sin(ang) * f.r * 0.4 + wind.y * s * 0.2, j % 2 ? C(PAL.ember) : FIRE[3], (1 - s) * fade, 0.55, DOT);
      }
      for (let j = 0; j < (hi ? 2 : 1); j++) {
        const s = fract(T / 2.4 + H1(j, sd + 6));
        NORM.add(f.x + wind.x * s * 0.9, f.r + 2 + s * 18, f.y + wind.y * s * 0.9, C('#7d746c'), 0.22 * (1 - s) * (0.3 + 0.7 * fade), 3 + s * 9, PUFF, j + s);
      }
      // dying down: grey ash flecks lifting off it
      if (dying) for (let j = 0; j < 4; j++) {
        const s = fract(T * 0.7 + j / 4);
        NORM.add(f.x + Math.cos(j * 1.7 + sd) * f.r * 0.6 + Math.sin(T * 2 + j) * 1.2, 0.5 + s * 7, f.y + Math.sin(j * 1.7 + sd) * f.r * 0.5, C('#9a948c'), (1 - s) * (1 - fade), 0.7, FLAKE, T * 2 + j);
      }
      wx += f.x * f.r * fade; wy += f.y * f.r * fade; wsum += f.r * fade;
    }
    // where a fire went out it leaves a scorch, cooling over a few seconds
    for (const [f, o] of fireSeen) if (!next.has(f)) scorches.push({ ...o, t0: g.t });
    fireSeen = next;
    for (let i = scorches.length - 1; i >= 0; i--) {
      const s = scorches[i], age = g.t - s.t0;
      if (age > 6 || age < 0) { scorches.splice(i, 1); continue; }
      DEC.add(s.x, s.y, s.r * 1.35, D_SCORCH, (Math.round(s.x * 7 + s.y * 13) & 63), 0.42 * (1 - smooth(1, 6, age)), Math.max(0, 1 - age / 1.5), 0, 0, 0, C('#2c221c'), C('#6a6058'));
    }
    if (wsum > 0) {
      fireLight.position.set(wx / wsum, 7, wy / wsum);
      fireLight.intensity = Math.min(45, 4 * Math.sqrt(wsum * 4)) * (0.88 + 0.12 * Math.sin(T * 17) * Math.sin(T * 11));
    }
  }

  // ---------------------------------------------------------------------------------------------- rings

  const RING_C = { dust: [PAL.dust, PAL.dirt3 || '#8a6a44', 0.9, 0.5], poison: ['#9ae03a', '#4a8a1a', 0.8, 0.5], ice: ['#ffffff', PAL.ice0, 0.9, 0.6] };
  const LEAF_C = ['#7fb069', '#a7c957', '#4f772d', '#fffaf0', '#f7c6d4', '#fff1a8'];
  let slashN = 0;
  function doRings(g, T) {
    slashN = 0;
    for (const r of g.rings) {
      if (r.col === 'slash') { doSlash(g, r); continue; }
      cnt('ring');
      const k = sat(r.t / 0.45), rr = r.r + (r.max - r.r) * (1 - (1 - k) * (1 - k)), sd = (Math.round(r.x * 3 + r.y * 5) & 255);
      const [c0, c1, a0, a1] = RING_C[r.col] || [PAL.cream, PAL.cream, 0.8, 0.45];
      DEC.add(r.x, r.y, rr + 5, D_RING, sd, (1 - k) * a0, rr, 2.6 + k * 2.5, r.col === 'dust' ? 0.35 : 0.15, 0, C(c0), C(c1));
      DEC.add(r.x, r.y, rr * (r.col === 'ice' ? 0.85 : r.col === 'dust' ? 0.8 : 0.7) + 4, D_RING, sd + 9, (1 - k) * a1, rr * (r.col === 'ice' ? 0.85 : r.col === 'dust' ? 0.8 : 0.7), 1.6, 0, 0, C(c1), C(c1));
      if (r.col === 'dust') {
        // a Stomp: a wall of dust rolling out on the ring, clods and grass thrown up, cracks where it landed
        if (!seenRings.has(r)) { seenRings.add(r); if (r.max >= 25) scuffs.push({ x: r.x, y: r.y, r: 13, t0: g.t - r.t }); }
        const n = hi ? 34 : 22;
        for (let i = 0; i < n; i++) {
          const ang = i / n * TAU + H1(i, sd) * 0.3, q = rr * (0.92 + 0.12 * H1(i + 4, sd));
          const hh = 0.8 + k * 3 + H1(i + 7, sd) * 2;
          NORM.add(r.x + Math.cos(ang) * q, hh, r.y + Math.sin(ang) * q, i % 3 ? C('#d2c29c') : C(PAL.dust), (1 - k) * 0.7, 4 + k * 6 + H1(i, sd + 2) * 2, PUFF, ang);
        }
        for (let i = 0; i < (hi ? 16 : 8); i++) {
          const ang = H1(i, sd + 11) * TAU, q = r.r + 6 + (rr - r.r) * (0.5 + 0.5 * H1(i, sd + 12)), hop = (6 + 6 * H1(i, sd + 13)) * 4 * k * (1 - k);
          const leaf = i % 2;
          NORM.add(r.x + Math.cos(ang) * q, 0.4 + hop, r.y + Math.sin(ang) * q, leaf ? C(LEAF_C[i % 3]) : C('#7a5a3a'), 1 - k * k, leaf ? 1.4 : 0.9, leaf ? TUFT : DOT, ang + k * 9);
        }
      } else if (r.col === 'roar' || !r.col) {
        // a Roar: the shout rolls out as a ring of moving air, blowing leaves and petals along with it
        const n = hi ? 40 : 24;
        for (let i = 0; i < n; i++) {
          const ang = i / n * TAU + H1(i, sd) * 0.2, q = rr * (0.96 + 0.08 * H1(i + 3, sd));
          NORM.add(r.x + Math.cos(ang) * q, 2 + H1(i, sd + 5) * 7, r.y + Math.sin(ang) * q, C('#ffffff'), (1 - k) * 0.28, 3 + k * 5, WISP, ang + Math.PI / 2);
        }
        for (let i = 0; i < (hi ? 36 : 20); i++) {
          const ang = H1(i, sd + 21) * TAU, q = rr * (0.55 + 0.45 * H1(i, sd + 22)), cc = C(LEAF_C[i % LEAF_C.length]);
          NORM.add(r.x + Math.cos(ang) * q, 1 + H1(i, sd + 23) * 6 + Math.sin(k * 7 + i) * 1.5, r.y + Math.sin(ang) * q, cc, 1 - k * k, i % 3 === 2 ? 1.6 : 2.2, i % 3 === 2 ? PETAL : TUFT, ang + k * 12 * (i % 2 ? 1 : -1));
        }
      } else if (r.col === 'ice') {
        for (let i = 0; i < 24; i++) { const ang = i / 24 * TAU, q = rr * (0.9 + 0.1 * H1(i, sd)); ADD.add(r.x + Math.cos(ang) * q, 1 + H1(i, sd + 1) * 3, r.y + Math.sin(ang) * q, C(PAL.ice1), (1 - k) * 0.8, 1.5, STAR, ang); }
      }
    }
    for (let i = slashN; i < slashes.length; i++) slashes[i].visible = false;
    // where the Stomp landed: cracks and a scuffed patch, fading over 3 s
    for (let i = scuffs.length - 1; i >= 0; i--) {
      const s = scuffs[i], age = g.t - s.t0;
      if (age > 3 || age < -0.01) { scuffs.splice(i, 1); continue; }
      DEC.add(s.x, s.y, s.r * 1.4, D_CRACKS, (Math.round(s.x + s.y * 3) & 63) * 0.13, 0.75 * (1 - smooth(1.5, 3, age)), 0, 0, 0, 0, C('#4a3624'), C('#6a5034'));
    }
  }

  function doSlash(g, r) {
    cnt('slash');
    const k = sat(r.t / 0.18), far = r.big && r.reach ? r.reach : 0;
    for (let j = 0; j < 3; j++) {
      const m = slashes[slashN++];
      if (!m) return;
      m.visible = true;
      const u = m.material.uniforms;
      u.uC.value.set(r.x, 0, r.y);
      u.uFace.value = r.face; u.uDir.value = r.flip ? -1 : 1; u.uSweep.value = r.big ? 2.2 : 1.9; u.uK.value = k; u.uJ.value = j;
      u.uRad.value = far ? far * (0.55 + j * 0.2) : (r.big ? 16 : 17) + j * (r.big ? 5 : 4);
      u.uWidth.value = [3.4, 2.6, 1.9][j];
      u.uH.value = 6.5 - j * 1.4;
      u.uA.value = 1;
      u.uCol1.value = k < 0.5 ? C('#ffffff') : C(PAL.cream);
    }
    // a glint at the head of each arc
    if (k < 0.85) {
      const dir = r.flip ? -1 : 1, sw = r.big ? 2.2 : 1.9, f = Math.min(1, k * 1.6 + 0.2);
      for (let j = 0; j < 3; j++) {
        const rad = far ? far * (0.55 + j * 0.2) : (r.big ? 16 : 17) + j * (r.big ? 5 : 4);
        const a = r.face + dir * (-sw / 2 + f * sw + j * 0.08), h = 6.5 - j * 1.4 + 2.2 - f * 4.4;
        ADD.add(r.x + Math.cos(a) * rad, h, r.y + Math.sin(a) * rad, C('#ffffff'), (1 - k) * 0.9, 2.6 - j * 0.5, STAR, k * 3);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- g.parts

  const PART_H = { dust: 0.8, blood: 3.2, fur: 8, frost: 4, shadow: 7, spark: 4, heal: 4.5, smoke: 3, splash: 0.6, ghost: 4, bone: 3, splinter: 2, leaf: 3, needle: 3 };
  const HOP = { blood: 3, fur: 4, bone: 3, frost: 2.5, spark: 2.5, splinter: 3, leaf: 2, needle: 2 };
  function doParts(g, T) {
    const b = g.boss, coat = coatRamp(g.look || {});
    const furC = C(coat[2] || PAL.fur), furL = C(coat[3] || PAL.fur);
    const m = b.act?.kind === 'breath' ? helpers.mouth(g) : null;
    for (const p of g.parts) {
      if (p.horse) continue;
      cnt('part');
      let I = partInfo.get(p);
      if (!I) {
        const sp = Math.hypot(p.vx || 0, p.vy || 0), fire = p.kind === 'flame' || p.kind === 'ember';
        let mode = 'burst';
        if (fire && sp > 45 && m) mode = 'breath';
        else if (fire || p.kind === 'heal' || p.kind === 'smoke' || p.kind === 'ghost' || p.kind === 'splash') mode = 'rise';
        I = { x0: p.x, y0: p.y, mode, h0: mode === 'breath' ? m.y : PART_H[p.kind] ?? 2, sd: (Math.random() * 1000) | 0, rot: Math.random() * TAU };
        if (mode === 'rise') I.y0 = p.y + 2;
        partInfo.set(p, I);
      }
      const k = sat(p.t / p.life), kind = p.kind;
      if (I.mode === 'breath') {
        const dist = Math.hypot(p.x - I.x0, p.y - I.y0), h = lerp(I.h0, 1.4, sat(dist / 55)), c = kind === 'flame' ? (k < 0.3 ? FIRE[3] : k < 0.6 ? FIRE[2] : FIRE[1]) : C(PAL.ember);
        if (kind === 'flame') { ADD.add(p.x, h, p.y, c, 0.55 * (1 - k * 0.5), 2.5 + k * 7, FLAME, I.rot); NORM.add(p.x, h, p.y, k < 0.5 ? FIRE[2] : FIRE[1], 0.35 * (1 - k), 2 + k * 6, FLAME, I.rot); }
        else ADD.add(p.x, h + k * 3, p.y, c, 1, 0.7, DOT);
        continue;
      }
      if (I.mode === 'rise') {
        const h = Math.max(0.3, I.h0 + (I.y0 - 2 - p.y)), x = p.x, z = I.y0;
        if (kind === 'heal') { ADD.add(x, h + k * 3, z, C(PAL.heal), 1 - k, 1.8, PLUS, 0); ADD.add(x, h + k * 3, z, C('#d8ffc0'), (1 - k) * 0.4, 3.5, SOFT); }
        else if (kind === 'flame') ADD.add(x, h, z, k < 0.3 ? FIRE[3] : k < 0.6 ? FIRE[2] : FIRE[1], 0.9, 1.8, FLAME, 0);
        else if (kind === 'ember') ADD.add(x, h, z, C(PAL.ember), 1 - k * 0.5, 0.7, DOT);
        else if (kind === 'smoke') NORM.add(x, h + k * 4, z, C(PAL.smoke), 0.5 * (1 - k), 2.5 + k * 5, PUFF, I.rot);
        else if (kind === 'ghost') { ADD.add(x, h, z, C(PAL.ghost), 0.8 * (1 - k), 2.2, SOFT); }
        else NORM.add(x, h, z, C(PAL[kind] || kind), 1 - k, 1, DROP, 0);
        continue;
      }
      const h = (PART_H[kind] ?? 2) + (HOP[kind] || 0) * 4 * k * (1 - k) - (kind === 'blood' || kind === 'fur' ? k * k * 2.5 : 0);
      switch (kind) {
        case 'dust': NORM.add(p.x, 0.8 + k * 2.5, p.y, k < 0.4 ? C('#d8c8a4') : C(PAL.dust), 0.75 * (1 - k), 2.4 + k * 4.5, PUFF, I.rot); break;
        case 'blood': NORM.add(p.x, Math.max(0.2, h), p.y, C(PAL.blood), 1, 1.0, DROP, Math.atan2(p.vy, p.vx) + Math.PI / 2); break;
        case 'fur': NORM.add(p.x, Math.max(0.3, h), p.y, I.sd & 1 ? furC : furL, 1, 2.2, TUFT, I.rot + k * 8); break;
        case 'frost': ADD.add(p.x, h, p.y, C(PAL.frost), 1 - k * 0.6, 1.6, I.sd & 1 ? STAR : FLAKE, I.rot + k * 4); break;
        case 'shadow': NORM.add(p.x, h, p.y, C('#4a2470'), 0.6 * (1 - k), 2.2 + k * 2, PUFF, I.rot); ADD.add(p.x, h, p.y, C(PAL.shadow), 0.8 * (1 - k), 1, DOT); break;
        case 'spark': ADD.add(p.x, h, p.y, C(PAL.spark), 1 - k, 1.5, STAR, I.rot); break;
        case 'bone': NORM.add(p.x, Math.max(0.3, h), p.y, C(PAL.bone), 1, 1.2, TUFT, I.rot + k * 9); break;
        default: {
          const c = C(PAL[kind] || (typeof kind === 'string' && kind[0] === '#' ? kind : '#ffffff'));
          NORM.add(p.x, Math.max(0.3, h), p.y, c, 1 - k * 0.5, 1.2, DOT);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- bolts

  function doBolts(g, T) {
    const used = {};
    for (const o of g.bolts) {
      cnt('bolt');
      let vx = o.vx || 0, vy = o.vy || 0;
      if (!vx && !vy) { const p = boltPrev.get(o); const tgt = o.ally ? o.tgt : o.foe || g.boss; if (p && (p.x !== o.x || p.y !== o.y)) { vx = o.x - p.x; vy = o.y - p.y; } else if (tgt) { vx = tgt.x - o.x; vy = tgt.y - o.y; } }
      boltPrev.set(o, { x: o.x, y: o.y });
      const l = Math.hypot(vx, vy) || 1, ux = vx / l, uy = vy / l, ang = Math.atan2(uy, ux);
      const x = o.x, h = 4.5, y = o.y + 3, kind = o.kind;
      const i = used[kind] = (used[kind] || 0) + 1;
      const mdl = boltModel(kind, i - 1);
      if (mdl) { mdl.visible = true; mdl.position.set(x, h, y); mdl.rotation.set(kind === 'frost' ? T * 9 : kind === 'shadow' ? T * 6 : 0, -ang, 0, 'YXZ'); }
      if (kind === 'frost') {
        ADD.add(x, h, y, C(PAL.frost), 0.75, 9, SOFT); ADD.add(x, h, y, C('#ffffff'), 0.7, 3, SOFT);
        if (!mdl) ADD.add(x, h, y, C('#ffffff'), 1, 2.6, STAR, T * 6);
        for (let j = 1; j <= 7; j++) {
          const q = j * 1.3, sp = T * 10 + j;
          ADD.add(x - ux * q + Math.cos(sp) * 0.5 * j * 0.3, h + Math.sin(sp) * 0.4 * j * 0.3, y - uy * q, j % 2 ? C('#ffffff') : C(PAL.frost), 0.9 - j * 0.11, 1.5 - j * 0.12, j % 2 ? STAR : FLAKE, sp);
        }
        NORM.add(x - ux * 4, h, y - uy * 4, C('#e8f6ff'), 0.25, 4, PUFF, T);
      } else if (kind === 'shadow') {
        ADD.add(x, h, y, C(PAL.shadow), 0.55, 7, SOFT);
        if (!mdl) { NORM.add(x, h, y, C('#2a1040'), 0.9, 2.6, DOT); ADD.add(x, h, y, C('#e0a0ff'), 0.8, 1.2, SOFT); }
        for (let j = 1; j <= 6; j++) {
          const q = j * 1.4, wv = Math.sin(T * 14 + j * 1.3) * 0.5 * j * 0.25;
          NORM.add(x - ux * q - uy * wv, h + wv * 0.5, y - uy * q + ux * wv, j < 3 ? C('#5a2f86') : C('#3a1a5a'), 0.55 - j * 0.07, 2.4 + j * 0.35, PUFF, T * 3 + j);
          if (j % 2) ADD.add(x - ux * q, h, y - uy * q, C('#e0a0ff'), 0.6 - j * 0.08, 0.8, DOT);
        }
      } else if (kind === 'arrow') {
        if (!mdl) { for (let j = 0; j < 4; j++) NORM.add(x - ux * j * 0.9, h, y - uy * j * 0.9, j === 0 ? C('#c8ccd4') : C('#8a5a36'), 1, 0.8, DOT); }
        for (let j = 1; j <= 4; j++) ADD.add(x - ux * (2 + j * 1.5), h, y - uy * (2 + j * 1.5), C('#ffffff'), 0.22 - j * 0.04, 1.2, SOFT);
      } else if (kind === 'fireball') {
        ADD.add(x, h, y, C(PAL.fireball), 0.9, 6, SOFT); ADD.add(x, h, y, FIRE[3], 1, 2.8, FLAME, 0);
      } else if (kind === 'spit') {
        NORM.add(x, h, y, C('#2e5a10'), 1, 2, DOT); ADD.add(x, h, y, C('#9ae03a'), 0.9, 3, SOFT);
      } else if (kind === 'ghost') {
        NORM.add(x, h, y, C(PAL.ghost), 0.8, 3, GHOST, 0); ADD.add(x, h, y, C(PAL.ghost), 0.5, 6, SOFT);
      } else {
        ADD.add(x, h, y, C(PAL[kind] || '#ffffff'), 1, 3, SOFT);
      }
    }
    for (const k in boltPool) boltPool[k].forEach((m, i) => { if (i >= (used[k] || 0)) m.visible = false; });
  }

  // ---------------------------------------------------------------------------------------------- drains

  const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3(), toC = new THREE.Vector3();
  function doDrains(g, T) {
    const b = g.boss;
    let n = 0;
    for (const d of g.drains || []) {
      cnt('drain');
      const mesh = drains[n++];
      if (!mesh) break;
      const u = d.u, k = d.t / d.life, a = k < 0.2 ? k / 0.2 : k > 0.7 ? (1 - k) / 0.3 : 1;
      P0.set(u.x + Math.cos(Math.atan2(b.y - u.y, b.x - u.x)) * 1.5, 5.2, u.y + Math.sin(Math.atan2(b.y - u.y, b.x - u.x)) * 1.5);
      P1.set(b.x, 9, b.y);
      const dx = P1.x - P0.x, dz = P1.z - P0.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
      const pos = mesh.geometry.attributes.position.array;
      const pts = [];
      for (let i = 0; i <= DRN; i++) {
        const s = i / DRN, w = Math.sin(s * 9 + T * 30 + d.seed) * 1.2 * Math.sin(s * Math.PI);
        pts.push([P0.x + dx * s + nx * w, lerp(P0.y, P1.y, s) + Math.sin(s * Math.PI) * 3 + Math.sin(s * 7 + T * 20) * 0.5, P0.z + dz * s + nz * w]);
      }
      for (let i = 0; i <= DRN; i++) {
        const p = pts[i], q = pts[Math.min(DRN, i + 1)], o = pts[Math.max(0, i - 1)];
        tan.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
        toC.set(camera.position.x - p[0], camera.position.y - p[1], camera.position.z - p[2]).normalize();
        side.crossVectors(tan, toC).normalize().multiplyScalar(0.95 * (0.7 + 0.3 * Math.sin(i * 0.9 + T * 25)));
        pos.set([p[0] - side.x, p[1] - side.y, p[2] - side.z, p[0] + side.x, p[1] + side.y, p[2] + side.z], i * 6);
      }
      mesh.geometry.attributes.position.needsUpdate = true;
      mesh.visible = true;
      mesh.material.uniforms.uT.value = T; mesh.material.uniforms.uA.value = a;
      // life flowing out of the boss into the warlock: motes along the beam, a dark glow where it bites
      for (let j = 0; j < 7; j++) {
        const s = 1 - fract(T * 1.3 + j / 7), p = pts[Math.round(s * DRN)];
        ADD.add(p[0], p[1], p[2], j % 2 ? C('#e0a0ff') : C(PAL.shadow), a * 0.9, 1.1, DOT);
      }
      NORM.add(P1.x, P1.y, P1.z, C('#4a1a7a'), 0.35 * a, 7, PUFF, T * 2);
      ADD.add(P0.x, P0.y, P0.z, C('#8a3ad0'), 0.45 * a, 2.4, SOFT);
    }
    for (let i = n; i < drains.length; i++) drains[i].visible = false;
  }

  // ---------------------------------------------------------------------------------------------- ghosts

  // a little spirit lifting out of each fallen hero at 7 px a second, swaying as in 2D, fading over 3.5 s
  function doGhosts(g, T) {
    // (the halos add up: past ~8 ghosts at once each one's halo and sparkles are turned down, so a whole raid dying
    // together reads as a crowd of spirits, not one white glare)
    const haloK = Math.min(1, 8 / Math.max(1, g.ghosts.length));
    for (const o of g.ghosts) {
      cnt('ghost');
      const a = sat((1 - o.t / 3.5) * 0.7 / 0.7) * 0.85, x = o.x + Math.sin(o.t * 4) * 1.2, z = o.y + 7 * o.t + 2, h = 3 + 7 * o.t;
      const rise = sat(o.t / 0.4);
      NORM.add(x, h, z, C('#e6f6ff'), Math.min(1, a * 1.25) * rise, 6.2, GHOST, Math.sin(o.t * 4) * 0.25);
      ADD.add(x, h + 0.5, z, C(PAL.ghost), a * 0.5 * haloK, 11, SOFT);
      for (let j = 0; j < 3; j++) { const s = fract(o.t * 1.5 + j / 3); ADD.add(x + Math.sin(o.t * 5 + j * 2) * 1.4, h - 2 - s * 4, z, C('#ffffff'), a * (1 - s) * 0.8 * Math.sqrt(haloK), 0.6, STAR, j); }
    }
  }

  // ---------------------------------------------------------------------------------------------- marker

  function doMarker(g, T) {
    const m = g.map, patrol = m?.mode === 'patrol' && !m.plain;
    view3d.markerLabel = null;
    if (!patrol || g.clear) return;
    cnt('marker');
    const R = destRock(g), style = g.look?.marker || 0, x = R.x, y = R.y;
    if (style === 1) {
      // a little black hole over the rock, things swirling into it
      for (let i = 0; i < 28; i++) { const a = T * (2.4 - (i % 3) * 0.4) + i * 0.7, rr = 5.5 + (i % 3) * 1.4; ADD.add(x + Math.cos(a) * rr, 16 + Math.sin(a * 0.5), y + Math.sin(a) * rr, i % 4 === 0 ? C('#ffffff') : i % 2 ? C(PAL.orange) : C(PAL.purple), 1, 1.4, STAR, a); }
      NORM.add(x, 16, y, C('#000000'), 1, 7, DOT);
      NORM.add(x, 16, y, C('#1a0a2a'), 0.5, 13, SOFT);
      DEC.add(x, y, 13, D_DISC, 1, 0.3, 0, 0, 0, 0, C('#120a18'));
      return;
    }
    if (style === 2) {
      const by = 18 + Math.sin(T * 4) * 1.5;
      for (let i = 0; i < 4; i++) for (let j = -3 + i; j <= 3 - i; j++) ADD.add(x + j * 0.9, by - i * 0.9, y, i === 0 ? C('#ffffff') : C('#3a7bff'), 1, 1.6, DOT);
      const b = g.boss, here = pathNearest(m, b.x, b.y), left = Math.max(0, Math.round(R === m.B ? m.len - here.s : here.s));
      view3d.markerLabel = { x, y, s: left < 20 ? 'ARRIVE' : `${left} M` };
      return;
    }
    if (style === 4) {
      const cols = [PAL.pink, PAL.blue, PAL.gold, PAL.green, PAL.purple];
      ADD.add(x, 20, y, (Math.floor(T * 8) % 3) ? C(PAL.rock3 || '#9a9a9a') : C('#ffffff'), 1, 4, DOT);
      for (let i = 0; i < 14; i++) { const a = T * 1.3 + i * 2.1, rr = 6 + (i * 7 % 13); DECA.add(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 2.4, D_DISC, i, 0.8, 0, 0, 0, 0, C(cols[i % cols.length])); }
      return;
    }
    // 0 (and the cross, which keeps the sparkles in 3D): six four-point sparkles circling the rock, twinkling, and a
    // gold ring pulsing under them, as 2D markerAt; and a few motes of gold drifting up off the rock
    for (let i = 0; i < 6; i++) {
      const a = T * 0.8 + i * TAU / 6, rr = 9 + Math.sin(T * 2 + i) * 2;
      const tw = (Math.sin(T * 6 + i * 1.7) + 1) / 2;
      const sx = x + Math.cos(a) * rr, sz = y + Math.sin(a) * rr, sh = 5 + Math.sin(T * 2.3 + i) * 1.5;
      ADD.add(sx, sh, sz, tw > 0.7 ? C('#ffffff') : C(PAL.gold), 0.4 + tw * 0.6, tw > 0.45 ? 2.2 + tw * 2.4 : 1.3, tw > 0.45 ? STAR : DOT, tw * 0.6);
      ADD.add(sx, sh, sz, C(PAL.gold), 0.12 + tw * 0.12, 3.2, SOFT);
    }
    const pulse = 0.35 + 0.25 * Math.sin(T * 3);
    DECA.add(x, y, 9, D_RING, 2, pulse, 7, 1.0, 0, 0, C(PAL.gold), C(PAL.gold));
    for (let i = 0; i < 6; i++) {
      const s = fract(T * 0.35 + i / 6), a = i * 2.3 + 1;
      ADD.add(x + Math.cos(a) * (3 + i % 3 * 2), 2 + s * 14, y + Math.sin(a) * (3 + i % 3 * 2), C('#fff1a8'), Math.sin(s * Math.PI) * 0.8, 0.6, DOT);
    }
  }

  // ---------------------------------------------------------------------------------------------- units: hit stars, fear

  function doUnits(g, T) {
    for (const u of g.units) {
      if (u.gone || u.dead) continue;
      const head = u.role === 'rider' && u.mounted ? 11 : u.role === 'rider' && u.state === 'climb' ? 14 : 7.5;
      // hit: a white star where the blow landed, shrinking over the 0.12 s the 2D flash lasts
      if (u.hit > 0) {
        const k = 1 - u.hit / 0.12;
        ADD.add(u.x, head * 0.55, u.y + 0.5, C('#ffffff'), 1 - k, 3.6 * (1 - k * 0.6), STAR, u.id || 0);
        for (let j = 0; j < 4; j++) { const a = j * TAU / 4 + (u.id || 0); ADD.add(u.x + Math.cos(a) * (1 + k * 3), head * 0.55 + Math.sin(a) * (1 + k * 2), u.y + 0.5, C('#fff3c0'), 1 - k, 0.8, DOT); }
      }
      // scared: sweat drops flicking off the head while the fear lasts
      if (u.fear > 0 && u.state !== 'climb') {
        for (let j = 0; j < 2; j++) {
          const s = fract(T * 2.2 + j * 0.5 + (u.id || 0) * 0.37), sd = j ? 1 : -1;
          NORM.add(u.x + sd * (1.6 + s * 1.2), head + 1 - s * 2 + Math.sin(s * Math.PI) * 1.2, u.y, C('#cfeaff'), (1 - s) * Math.min(1, u.fear), 1.8, DROP, sd * (0.5 + s));
        }
      }
    }
    for (const a of g.adds) if (a.hit > 0 && !a.dead) { const k = 1 - a.hit / 0.1; ADD.add(a.x, 3, a.y + 0.5, C('#ffffff'), 1 - k, 3 * (1 - k * 0.6), STAR, a.id || 0); }
  }

  // ---------------------------------------------------------------------------------------------- loot glints

  // the 2D glint timings: a coin now and then, the other things less often (render3d.js draws the loot itself)
  function doLoot(g, T) {
    for (const l of g.loot || []) {
      // in the air: a short trail of gold dust behind each piece, so the spray reads as a gold fountain
      if (l.z > 0) {
        const coin = l.kind === 'coin';
        for (let i = 1; i <= 4; i++) {
          const k = i * 0.022, h = l.z - (l.vz || 0) * k - 130 * k * k;
          if (h < 0) break;
          ADD.add(l.x - (l.vx || 0) * k, h + 1.2, l.y - (l.vy || 0) * k, C(coin ? '#ffd75a' : '#fff0b0'), 0.5 * (1 - i / 5), (coin ? 1.6 : 1.9) * (1 - i * 0.12), SOFT, l.seed * 7 + i);
        }
        continue;
      }
      const coin = l.kind === 'coin', ph = coin ? (T * 0.7 + l.seed * 9) % 3 : (T * 0.5 + l.seed * 7) % 4, len = coin ? 0.12 : 0.1;
      if (ph >= len * 2.5) continue;
      const k = ph / (len * 2.5), s = Math.sin(k * Math.PI);
      ADD.add(l.x, coin ? 1.4 : 1.9, l.y, C('#fff8d0'), s, 3.2 * s + 0.4, STAR, 0.3);
    }
  }

  // ---------------------------------------------------------------------------------------------- dust under feet

  function puff(x, y, s0, s1, life, a0, c, vx = 0, vy = 0) {
    if (local.length > 160) return;
    local.push({ x, y, h: 0.5, vx, vy, vh: 1.6, t: 0, life, s0, s1, a0, c, rot: Math.random() * TAU });
  }
  function doFeet(g, T, dtg) {
    const b = g.boss;
    if (b && !b.dead) {
      const step = Math.floor((b.walk || 0) / 1.6);
      if (lastWalk != null && step !== lastWalk && b.moving) {
        const c = Math.cos(b.face), s = Math.sin(b.face), fore = step & 1 ? 7 : -6, side = step & 2 ? 4.5 : -4.5;
        const x = b.x + c * fore - s * side, y = b.y + s * fore + c * side;
        puff(x, y, 3, 8, 0.8, 0.75, C('#f3ead2'), -c * 4 - s * side * 0.5, -s * 4 + c * side * 0.5);
        if (b.evade || b.haste > 0) puff(x - c * 3, y - s * 3, 3.5, 9, 0.7, 0.7, C('#f3ead2'), -c * 8, -s * 8);
      }
      lastWalk = step;
    }
    if (hi) for (const u of g.units) {
      if (u.dead || u.gone || !u.moving) continue;
      const st = Math.floor((u.walk || 0) * 1.6 / Math.PI), prev = unitWalk.get(u);
      unitWalk.set(u, st);
      if (prev != null && st !== prev && (st & 1) && (u.state === 'flee' || u.fear > 0 || u.role === 'rider' || (st % 4 === 1))) puff(u.x + (Math.random() - 0.5) * 1.5, u.y + 0.5, 1.2, 3, 0.5, 0.55, C('#f3ead2'));
    }
    for (let i = local.length - 1; i >= 0; i--) {
      const p = local[i];
      p.t += dtg;
      if (p.t >= p.life) { local.splice(i, 1); continue; }
      p.x += p.vx * dtg; p.y += p.vy * dtg; p.h += p.vh * dtg;
      const k = p.t / p.life;
      NORM.add(p.x, p.h, p.y, p.c, p.a0 * (1 - k) * Math.min(1, p.t * 12 + 0.3), lerp(p.s0, p.s1, Math.sqrt(k)), PUFF, p.rot);
    }
  }

  // ---------------------------------------------------------------------------------------------- the leash

  function doLeash(g, T) {
    if (!leashMesh) return;
    const b = g.boss, m = g.map;
    const ev = b.evade && !b.dead ? ((Math.floor(T * 12) % 2) ? 0.55 : 0.9) : 0;
    let near = 0;
    if (!b.dead && !g.clear && pathDist) { const d = pathDist(m, b.x, b.y); near = smooth(LEASH - 18, LEASH - 2, d) * 0.7; }
    const U = leashMat.uniforms;
    U.uT.value = T; U.uB.value.set(b.x, b.y); U.uEvade.value = ev; U.uNear.value = near;
    leashMesh.visible = ev > 0 || near > 0.01;
  }

  function reset() {
    scorches.length = 0; scuffs.length = 0; local.length = 0; fireSeen = new Map();
    lastWalk = null; lastT = 0;
  }

  return {
    handles: new Set(['fires', 'rings', 'slash', 'telegraph', 'parts', 'bolts', 'drains', 'ghosts', 'marker', 'breath']),
    counts,
    update,
    reset,
  };
}
