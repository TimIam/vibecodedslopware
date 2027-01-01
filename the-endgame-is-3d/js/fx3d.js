// The Endgame is 3D: effects. Fire Breath, burning ground and its ash, Stomp's shockwave, Swipe's claw arcs, Roar's
// rings and the fear it leaves, the telegraphs (where the boss's next hit lands), frost and shadow bolts and arrows,
// the warlock's drain, heals, hit stars, blood, fur and dust, ghosts rising, loot glints, the marker at the rock the
// boss walks to (all five styles), the leash warning, and dust puffs under walking feet.
//
// And the rest of the game's abilities: Tail Sweep's arcs behind (and back again), the double Swipe and Stomp, the
// last Fire Breath's fireballs and the steam they make of water, the Lightning Beam (charge, core, sheath, side
// columns, forks), Ice Floor (the snowflake, glints, chunks and their pools), Stun Charge (dust, impacts, the skid,
// the leap), Zoomies (the gold afterimage) and being trampled, Call Adds and what the adds throw (spit and its
// poison, the soul steal, shadow bolts), the bone priests' ward, the cutscenes' pits and the drop into a level.
// docs/fx.md lists every effect, what in g triggers it, the function that draws it and how to stage it.
//
// Every effect is drawn from g each frame with the same areas and timings as the 2D render.js draws them (radii,
// arcs, ring growth over 0.45 s, slash over 0.18 s, fire fade in 0.25 s and out over the last 1.2 s, ghosts rising
// 7 px a second for 3.5 s, and so on). What is added on top is only looks: flames, embers, smoke, puffs, leaves,
// light. Nearly all of it is a function of game time (g.t) and the effect's own clock, so a paused or frozen game
// shows a still frame of it, as in 2D; only the footfall dust and the scorch left behind by a dead fire keep state.
//
// render3d.js calls createFx(scene, helpers) once, fx.update(g, dt, view) every rendered frame, fx.reset() on a new
// run, and skips its own plain version of every effect named in fx.handles. fx.counts holds what was drawn this frame
// (the check tool compares it with g). One instance per game state (render3d keeps up to four): nothing here is
// module-level state. Dust, leaves and cracks take the level's colours (levelPal); nothing is drawn for an effect
// far outside the view (far()).

import { PAL, hash, coatRamp, drawText } from '/the-endgame-is-me/js/art.js';
import { LEASH, zoneFace, beamEnd, destRock, pathNearest, pathDist, BALL, SCENE, WARD_MAX } from '/the-endgame-is-me/js/world.js';
import { style as artStyle } from './style3d.js';
import { models } from './assets3d.js';
import { view3d } from './hud.js';
import { level3dFor } from './levels3d/index.js';
import { REAL } from './look3d.js';
import { smokeLayer } from './smoke3d.js';

// Marker families and loose fur follow the selected edition. A custom
// coat or the spotted skin still supplies its own colours.
const accents = {
  brass: { light:'#ffb648', halo:'#58d3c2', arrow:'#ffd27a', wood:'#6f4630', fur:['#6d3c2a','#a8694a'] },
  dust: { light:'#c4ff37', halo:'#ffb337', arrow:'#f3dc89', wood:'#715032', fur:['#513126','#a87b47'] },
  storm: { light:'#58d4ff', halo:'#ffd440', arrow:'#0eb8fb', wood:'#844122', fur:['#274389','#5073cc'] },
  choir: { light:'#bdff59', halo:'#ff2a29', arrow:'#c6ff5f', wood:'#48392a', fur:['#a79980','#eedfc1'] },
  sugar: { light:'#ff59ad', halo:'#80f3ed', arrow:'#ef2a91', wood:'#995998', fur:['#eb8567','#ffbc8e'] },
  moonrise: { light:'#ff9e53', halo:'#2fcccc', arrow:'#4bded9', wood:'#774557', fur:['#db4521','#ff813e'] },
  ashen: { light:'#ff8e21', halo:'#d23417', arrow:'#f55020', wood:'#54312c', fur:['#302531','#674c52'] },
  storybook: { light:PAL.gold, halo:PAL.purple, arrow:'#3a7bff', wood:PAL.horse },
};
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
    if (REAL) {   // (the real look: smoke and dust are a soft lit cloud with no drawn lobes)
      let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 40; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * 29, bx = 64 + Math.cos(a) * d, by = 66 + Math.sin(a) * d * 0.85, rr = 14 + r() * 18;
        const v = Math.round(150 + 105 * sat(0.5 + (66 - by + (64 - bx) * 0.5) / 70));
        x.fillStyle = rad(x, bx, by, rr, [[0, `rgba(${v},${v},${v},0.32)`], [0.6, `rgba(${v},${v},${v},0.13)`], [1, `rgba(${v},${v},${v},0)`]]); x.fillRect(0, 0, S, S);
      }
      return;
    }
    x.filter = 'blur(3px)';
    for (const [bx, by, r] of [[64, 74, 30], [42, 66, 22], [86, 64, 24], [62, 46, 24], [40, 84, 15], [90, 84, 17], [78, 40, 14]]) {
      x.fillStyle = rad(x, bx - r * 0.4, by - r * 0.45, r * 1.45, [[0, '#ffffff'], [0.55, '#f2f2f2'], [1, '#a8a8a8']]);
      x.beginPath(); x.arc(bx, by, r, 0, TAU); x.fill();
    }
  });
  cell(FLAME, x => {
    if (REAL) {   // (a soft tongue: bright at the root, thinning out)
      for (let i = 0; i < 16; i++) { const t = i / 15, cy = 98 - t * 84, rr = 30 * Math.pow(1 - t, 0.75) + 5, al = 0.5 * (1 - t * 0.6);
        x.fillStyle = rad(x, 64 + Math.sin(t * 6) * 5 * t, cy, rr, [[0, `rgba(255,255,255,${al})`], [0.55, `rgba(240,240,240,${al * 0.4})`], [1, 'rgba(230,230,230,0)']]); x.fillRect(0, 0, S, S); }
      return;
    }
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

  // every PUFF (smoke, steam, dust) goes to the smoke layer, whoever adds it: its rotation is the smoke's seed there, so
  // it may turn slowly but must not jump
  const SMOKE = smokeLayer(renderer, { cap: hi ? 4000 : 1800, order: 6, crisp: REAL ? 0 : 0.45, size: hi ? 2048 : 1024 });
  root.add(SMOKE.mesh);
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
          // (sampled before the discard: a lookup after it has no defined derivatives, and some drivers then read the
          // smallest mip, a flat square)
          vec2 uv = vec2((vCell.x + 0.015 + q.x * 0.97) / 4.0, 1.0 - (vCell.y + 0.015 + q.y * 0.97) / 4.0);
          vec4 t = texture2D(uAtlas, uv);
          if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) discard;
          float a = t.a * vC.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vC.rgb * t.rgb${additive && REAL ? ' * 0.62' : ''}, a);   // (the real look blooms: additive light is turned down so fire keeps its colour)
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
        if (cell === PUFF && !additive) { SMOKE.add(x, h, y, c, a, s * 1.12, rot); return; }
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
  const NORM = pointLayer(hi ? 6000 : 2800, false, 6);   // painted puffs: dust, smoke, fur, blood, leaves, ghosts
  const ADD = pointLayer(hi ? 6000 : 2800, true, 7);     // light: flames, embers, sparkles, glows

  // ---------------------------------------------------------------------------------------------- ground decals

  // one instanced quad per decal, lying on the ground; the style picks what the fragment paints
  const D_RING = 0, D_DISC = 1, D_SCORCH = 2, D_FIREBED = 3, D_SECTOR = 4, D_CRACKS = 5, D_FLAKE = 6, D_BLOT = 7, D_SWIRL = 8;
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
      uniforms: { uTime: { value: 0 }, f0: { value: FIRE[0] }, f1: { value: FIRE[1] }, f2: { value: FIRE[2] }, f3: { value: FIRE[3] }, uIce2: { value: C(PAL.ice2) } },
      vertexShader: /* glsl */`
        attribute vec4 iPos; attribute vec4 iA; attribute vec4 iB; attribute vec3 iC0; attribute vec3 iC1;
        varying vec2 vL; varying float vR; varying float vStyle; varying vec4 vA; varying vec4 vB; varying vec3 vC0; varying vec3 vC1;
        void main(){
          vL = position.xz * iPos.z; vR = iPos.z; vStyle = iPos.w; vA = iA; vB = iB; vC0 = iC0; vC1 = iC1;
          gl_Position = projectionMatrix * viewMatrix * vec4(iPos.x + vL.x, 0.14 + iPos.w * 0.01, iPos.y + vL.y, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime; uniform vec3 f0, f1, f2, f3, uIce2;
        varying vec2 vL; varying float vR; varying float vStyle; varying vec4 vA; varying vec4 vB; varying vec3 vC0; varying vec3 vC1;
        ${NOISE}
        // Ice Floor's snowflake, as 2D flakeCanvas: one arm along +x (tapering 2.1 to 0.6 px half-width) with five pairs
        // of branches at 60 degrees and three twigs on each; the caller folds the plane into that arm's sector.
        // Returns the distance to the nearest stroke less its half-width (px).
        float fx_seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; float t = clamp(dot(p - a, d) / max(dot(d, d), 1e-4), 0.0, 1.0); return length(p - a - d * t); }
        float fx_jit(float seed, float k){ return 0.85 + fx_h(vec2(seed + k * 1.7, 3.0)) * 0.3; }
        float fx_flake(vec2 p, float R, float seed){
          float best = fx_seg(p, vec2(0.0), vec2(R * 0.97, 0.0)) - (0.6 + 1.5 * (1.0 - clamp(p.x / R, 0.0, 1.0)));
          for (int j = 0; j < 5; j++) {
            float f = j == 0 ? 0.28 : j == 1 ? 0.45 : j == 2 ? 0.6 : j == 3 ? 0.74 : 0.86;
            float L = R * (0.36 * (1.0 - f) + 0.05) * fx_jit(seed, float(j));
            vec2 o = vec2(R * f, 0.0), dir = vec2(0.5, 0.866);
            best = min(best, fx_seg(p, o, o + dir * L) - (0.5 + 0.6 * (1.0 - f)));
            float jt = fx_jit(seed, float(j) + 7.0);
            vec2 q = o + dir * L * 0.45;
            best = min(best, fx_seg(p, q, q + vec2(1.0, 0.0) * L * 0.34 * jt) - 0.45);
            best = min(best, fx_seg(p, q, q + vec2(-0.5, 0.866) * L * 0.22 * jt) - 0.45);
            q = o + dir * L * 0.75;
            best = min(best, fx_seg(p, q, q + vec2(1.0, 0.0) * L * 0.2 * jt) - 0.45);
          }
          return best;
        }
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
          } else if (st == 6) {
            // Ice Floor: a faint sheet of frost (c1 and ice2, ragged past 88% of the radius) under a six-armed snowflake:
            // white core, c0 edge, a c1 halo, and a hexagonal plate in the middle
            float k = d / vR;
            if (k > 1.0) discard;
            float sec = 1.0471976, aa = abs(mod(ang + sec * 0.5, sec) - sec * 0.5);
            float best = min(fx_flake(vec2(cos(aa), sin(aa)) * d, vR, seed), fx_flake(vec2(cos(sec - aa), sin(sec - aa)) * d, vR, seed));
            float hx = max(abs(vL.y), max(abs(vL.x * 0.866 + vL.y * 0.5), abs(vL.x * 0.866 - vL.y * 0.5)));
            float plate = vR * 0.15;
            float n = fx_fbm(vL * 0.35 + seed);
            float rag = 1.0 - smoothstep(0.86, 1.0, k + (fx_fbm(vL * 0.9 + seed * 3.0) - 0.5) * 0.2);
            col = mix(vC1, uIce2, smoothstep(0.35, 0.65, n)); a = (0.2 + 0.1 * n) * rag;
            a += 0.22 * smoothstep(0.8, 0.98, k) * rag;                                    // a brighter lip round the sheet
            float halo = 1.0 - smoothstep(0.0, 0.9, best);
            col = mix(col, vC1, halo); a = max(a, 0.42 * halo);
            if (hx < plate) { col = uIce2; a = 0.5; }
            float rim = 1.0 - smoothstep(0.5, 0.9, abs(hx - plate));
            col = mix(col, vC0, rim); a = max(a, 0.6 * rim);
            float edge = 1.0 - smoothstep(-0.25, 0.1, best), core = 1.0 - smoothstep(-0.95, -0.55, best);
            col = mix(col, vC0, edge); a = max(a, 0.74 * edge);
            col = mix(col, vec3(1.0), core); a = max(a, 0.88 * core);
          } else if (st == 7) {
            // a ragged flat blot (a pool of blood, a puddle of poison, a shadow): c0 in the middle to c1 at its edge by p1
            float n = fx_fbm(vL * 0.5 + seed);
            float k = d / vR + (n - 0.5) * 0.4;
            a = 1.0 - smoothstep(0.72, 0.9, k);
            col = mix(vC0, vC1, smoothstep(0.3, 0.9, k) * vA.z);
          } else if (st == 8) {
            // a cutscene's pit, as 2D drawScene: a dark middle, two rings of swirl turning by p1, a bright rim
            float k = d / vR;
            if (k > 1.0) discard;
            float sw = ang + vA.z + k * 4.0;
            vec3 cB = mix(vC0, vC1, 0.45), cD = mix(vC1, vec3(1.0), 0.6);
            col = k > 0.85 ? cD : k > 0.6 ? mix(cB, vC1, smoothstep(-0.15, 0.15, sin(sw * 3.0))) : k > 0.3 ? mix(vC0, cB, smoothstep(0.3, 0.5, sin(sw * 2.0))) : vC0;
            a = 1.0 - smoothstep(0.94, 1.0, k);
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
  const DEC = decalLayer(hi ? 700 : 400, false, 2);
  const DECA = decalLayer(hi ? 360 : 200, true, 3);

  // ---------------------------------------------------------------------------------------------- flame tongues

  // camera-facing flames standing on the ground, painted in flat bands (cream core, gold, orange, a dark red edge)
  const FLAMES = (() => {
    const cap = hi ? 900 : 420;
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
          ${REAL ? `vec3 c = mix(mix(f3, f2, smoothstep(0.3, 0.75, core)), mix(f1, f0, smoothstep(1.05, 1.45, core)), smoothstep(0.7, 1.1, core));
          float a = vS.y * smoothstep(1.0, 0.55, e) * smoothstep(0.5 + cut * 0.55, 0.3 + cut * 0.45, y);` : `vec3 c = core < 0.5 ? f3 : core < 0.88 ? f2 : core < 1.25 ? f1 : f0;
          float a = vS.y * smoothstep(1.0, 0.82, e);`}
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
  const BREATH_C = C('#ff9a3c');
  const breathLight = new THREE.PointLight(BREATH_C.clone(), 0, 150, 1.25);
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

  // ---------------------------------------------------------------------------------------------- the Lightning Beam

  // Three ribbons from the mouth to where beamEnd(g) says it stops. The core faces the camera: white inside 1.2 px,
  // the cyan sheath to 60% of the beam's half-width, blue to its edge, wobbling at 30 a second as 2D drawBeam; a
  // flat one at the same height carries the last level's side columns (a crackling checker from the beam's width out
  // to three times it); and one lying on the ground lights the lane it burns.
  const beamMat = mode => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: mode ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uW: { value: 8 }, uHalf: { value: 5 }, uMode: { value: mode }, uFr: { value: 0 },
      uFade: { value: 1 }, uSide: { value: 0 }, cBeam: { value: C(PAL.beam) }, cBlue: { value: C(PAL.blue) }, cSpark: { value: C(PAL.spark) } },
    vertexShader: /* glsl */`
      attribute vec2 aUV; uniform vec3 uA, uB; uniform float uW, uMode; varying vec2 vUV; varying float vL; varying float vLen;
      void main(){
        vUV = aUV;
        vec3 ax = uB - uA, p = uA + ax * aUV.x;
        vLen = length(ax); vL = aUV.x * vLen;
        vec3 side = uMode < 0.5 ? normalize(cross(ax, cameraPosition - p)) : normalize(vec3(-ax.z, 0.0, ax.x));
        gl_Position = projectionMatrix * viewMatrix * vec4(p + side * aUV.y * uW, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uW, uHalf, uMode, uFr, uFade, uSide; uniform vec3 cBeam, cBlue, cSpark; varying vec2 vUV; varying float vL; varying float vLen;
      ${NOISE}
      void main(){
        float y = vUV.y * uW, a = 0.0; vec3 c = cBeam;
        float ends = smoothstep(0.0, 2.5, vL) * (1.0 - smoothstep(vLen - 2.5, vLen, vL));
        if (uMode < 0.5) {
          float wob = sin(vL * 0.3 + uFr) * 0.6 + (fx_n(vec2(vL * 0.5, uFr * 1.7)) - 0.5) * 1.3;
          float k = abs(y + wob);
          float edge = uHalf * (0.92 + 0.16 * fx_n(vec2(vL * 0.8 + uFr * 3.1, 2.0)));
          if (k > edge) discard;
          float core = 1.0 - smoothstep(1.0, 1.5, k), sheath = 1.0 - smoothstep(uHalf * 0.55, uHalf * 0.65, k);
          c = mix(cBlue, cBeam, sheath); c = mix(c, vec3(1.0), core);
          a = mix(0.42, 0.85, sheath); a = mix(a, 1.0, core);
        } else {
          float k = abs(y);
          if (k < uHalf) {
            if (uMode < 1.5) discard;
            a = 0.5 * (1.0 - k / uHalf) * (0.8 + 0.2 * fx_n(vec2(vL * 0.3, uFr)));
          } else {
            if (uSide < 0.5 || k > uHalf * 3.0) discard;
            // (2D: a checker of blue at 0.34 that swaps 30 times a second, a brighter outer edge, a few sparks. Here
            // the checker is a crackling haze of about the same cover, re-rolled as often)
            vec2 cell = floor(vec2(vL, y) / 1.25);
            float h = fx_h(cell + vec2(uFr * 7.0, uFr));
            float hz = fx_n(vec2(vL * 0.42 + uFr * 3.7, y * 0.55 - uFr * 1.9)) * 0.65 + fx_n(vec2(vL * 1.1 - uFr * 2.3, y * 1.3 + uFr)) * 0.35;
            float rim = smoothstep(uHalf * 3.0 - 2.2, uHalf * 3.0 - 0.6, k) * (1.0 - smoothstep(uHalf * 3.0 - 0.4, uHalf * 3.0, k));
            float spark = step(0.975, h);
            if (uMode < 1.5) {
              a = 0.5 * smoothstep(0.4, 0.58, hz);
              c = mix(cBlue, cBeam, smoothstep(0.55, 0.75, hz));
              c = mix(c, cBeam, rim); a = max(a, 0.5 * rim * (0.6 + 0.4 * hz));
              c = mix(c, cSpark, spark); a = max(a, 0.7 * spark);
            } else {
              a = 0.22 * (1.0 - (k - uHalf) / (uHalf * 2.0)) * (0.6 + 0.8 * hz) + 0.18 * rim;
              c = cBlue;
            }
          }
        }
        a *= ends * uFade;
        if (a < 0.004) discard;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  });
  const beams = [0, 1, 2].map(mode => { const m = new THREE.Mesh(ribbon(24), beamMat(mode)); m.frustumCulled = false; m.renderOrder = mode ? 4 : 8; m.visible = false; root.add(m); return m; });

  // ---------------------------------------------------------------------------------------------- the ward bubble

  // the bone priests' ward round the boss, as 2D wardSprite: a see-through blue ball 18 px round, its fill thickening
  // toward a thin bright rim, a highlight upper left and a soft halo; white for the 0.15 s after it soaks a hit
  const wardMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uA: { value: 1 }, uHit: { value: 0 }, uT: { value: 0 }, cFill: { value: C('#5b8cff') }, cRim: { value: C('#9fd8ff') }, cHi: { value: C('#ebf6ff') } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vO; void main(){ vO = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */`
      uniform float uA, uHit, uT; uniform vec3 cFill, cRim, cHi; varying vec3 vN; varying vec3 vV; varying vec3 vO;
      ${NOISE}
      void main(){
        vec3 n = normalize(vN);
        float ndv = clamp(dot(n, normalize(vV)), 0.0, 1.0), d = sqrt(1.0 - ndv * ndv);   // 0 in the middle of the disc, 1 at its edge
        float a = 0.1 + 0.22 * d * d * d;
        vec3 c = cFill;
        float rim = smoothstep(0.9, 0.97, d);
        c = mix(c, cRim, rim); a = mix(a, 0.8, rim);
        float hl = (1.0 - smoothstep(0.03, 0.06, abs(d - 0.78))) * smoothstep(0.25, 0.6, dot(n.xy, normalize(vec2(-1.0, 1.0))));
        c = mix(c, cHi, hl); a = max(a, 0.7 * hl);
        // a slow shimmer crawling over it
        a += 0.06 * (fx_n(vO.xy * 3.0 + vec2(uT * 0.4, -uT * 0.6)) - 0.5);
        c = mix(c, vec3(1.0), uHit * 0.75); a = a * uA + uHit * 0.3 * (0.35 + 0.65 * d);
        if (a < 0.004) discard;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  }));
  wardMesh.frustumCulled = false; wardMesh.renderOrder = 9; wardMesh.visible = false; root.add(wardMesh);

  // ---------------------------------------------------------------------------------------------- marker props

  // the two markers that are things, not lights: the victim on a cross (3) and the disco ball (4). Built on first use.
  const mkMat = hex => helpers.toon ? helpers.toon({ color: C(hex).clone() }) : new THREE.MeshLambertMaterial({ color: C(hex).clone() });
  const accent = accents[artStyle], classic = artStyle === 'storybook';
  let crossV = null, discoV = null, arrowV = null;
  function arrowModel() {
    if (arrowV) return arrowV;
    const g3 = new THREE.Group();
    const flat = hex => new THREE.MeshBasicMaterial({ color: C(hex).clone(), side: THREE.DoubleSide });
    const tri = (w, h, hex, y, z) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, -h); sh.closePath(); const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), flat(hex)); m.position.set(0, y, z); g3.add(m); };
    // (2D: 7 px wide and 4 tall, point down, a white rim round a blue fill, an ink bar 9 wide over it; a fifth bigger here)
    tri(8.6, 5.2, '#ffffff', 0, 0); tri(5.4, 3.1, accent.arrow, -0.95, 0.06);
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 1.2), flat(PAL.ink)); bar.position.set(0, 0.6, 0.03); g3.add(bar);
    g3.renderOrder = 9;
    root.add(g3);
    return arrowV = { root: g3 };
  }
  function crossModel() {
    if (crossV) return crossV;
    const g3 = new THREE.Group();
    const box = (w, h, d, hex, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mkMat(hex)); m.position.set(x, y, z); m.castShadow = true; g3.add(m); return m; };
    // (2D: a cross 15 tall and 9 wide whose top is 22 px above the rock; the figure is a head, white rags, two hands, a foot)
    box(1.3, 16, 1.3, accent.wood, 0, 14, 0);                       // the post, footed in the rock
    box(9.6, 1.3, 1.3, accent.wood, 0, 18.4, 0);                    // the bar
    box(1.6, 1.0, 1.6, '#3a281b', 0, 22.3, 0);                    // a cap
    const body = new THREE.Group(); body.position.set(0, 18.4, 0.9); g3.add(body);
    const part = (geo, hex, x, y, z) => { const m = new THREE.Mesh(geo, mkMat(hex)); m.position.set(x, y, z); m.castShadow = true; body.add(m); return m; };
    part(new THREE.BoxGeometry(2.6, 4.4, 1.2), PAL.white, 0, -2.6, 0.2);                      // rags
    part(new THREE.BoxGeometry(3.6, 0.8, 0.8), PAL.skin, -2.9, -0.1, 0.1);                    // arms along the bar
    part(new THREE.BoxGeometry(3.6, 0.8, 0.8), PAL.skin, 2.9, -0.1, 0.1);
    part(new THREE.SphereGeometry(0.75, 8, 6), PAL.skin, -4.4, 0, 0.2); part(new THREE.SphereGeometry(0.75, 8, 6), PAL.skin, 4.4, 0, 0.2);   // hands
    part(new THREE.BoxGeometry(0.9, 2.6, 0.9), PAL.skin, -0.5, -6.0, 0.3); part(new THREE.BoxGeometry(0.9, 2.6, 0.9), PAL.skin, 0.5, -6.0, 0.3);   // legs
    const head = new THREE.Group(); head.position.set(0, 0.4, 0.3); body.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(1.35, 12, 9), mkMat(PAL.skin)); skull.position.y = 1.2; skull.castShadow = true; head.add(skull);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(1.42, 12, 6, 0, TAU, 0, 1.3), mkMat(PAL.hair)); hair.position.y = 1.25; head.add(hair);
    // HELP, in the game's own letters, on a little card above him
    const cv = document.createElement('canvas'); cv.width = 20; cv.height = 8;
    try { drawText(cv.getContext('2d'), 'HELP', 2, 1, PAL.cream); } catch { /* no letters, no card */ }
    const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
    const help = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.85 }));
    help.scale.set(17.5, 7, 1); help.position.set(10, 25.5, 0); help.renderOrder = 9; g3.add(help);
    root.add(g3);
    return crossV = { root: g3, head, help };
  }
  function discoModel() {
    if (discoV) return discoV;
    const g3 = new THREE.Group();
    const geo = new THREE.IcosahedronGeometry(2.3, 1);   // (flat faces: three corners each, not shared)
    const n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const ball = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
    ball.position.y = 18; g3.add(ball);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6, 5), new THREE.MeshBasicMaterial({ color: C(PAL.rock2) }));
    str.position.y = 18 + 2.2 + 3; g3.add(str);
    root.add(g3);
    return discoV = { root: g3, ball, faces: n / 3, fr: -1 };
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
  // (render3d calls begin() before the level's under() and world3d's sync(), which may add to the layers through
  // fx.layers; update() then adds its own and ends them. Without a begin() first, update() begins them itself.)
  let begun = false;
  // one effect that throws is reported once and left out from then on; the rest go on being drawn
  const broken = new Set();
  function run(fn, g, T, dtg) {
    if (broken.has(fn)) return;
    try { fn(g, T, dtg); } catch (err) { broken.add(fn); console.error('fx3d: ' + fn.name + ' failed and is off: ' + (err?.stack || err)); }
  }
  function beginLayers() { SMOKE.begin(); NORM.begin(); ADD.begin(); DEC.begin(); DECA.begin(); FLAMES.begin(); begun = true; }
  function update(g, dt, view = {}) {
    for (const k in counts) delete counts[k];
    const T = g.t || 0;
    if (g !== lastRun || T < lastT) { reset(); lastRun = g; }
    const dtg = clamp(T - lastT, 0, 0.1);
    lastT = T;
    if (!begun) beginLayers();
    begun = false;
    DEC.mat.uniforms.uTime.value = T; DECA.mat.uniforms.uTime.value = T; FLAMES.mat.uniforms.uTime.value = T;
    breathLight.intensity = 0; fireLight.intensity = 0; breathLight.color.copy(BREATH_C);
    if (leashFor !== g.map) buildLeash(g.map);
    levelPal(g);
    setCull();

    // (ground things first: the decals draw in the order they are added)
    run(doTelegraph, g, T);
    run(doScene, g, T);
    run(doIce, g, T);
    run(doEnter, g, T);
    run(doBreath, g, T);
    run(doBeam, g, T);
    run(doFires, g, T);
    run(doBalls, g, T);
    run(doSteam, g, T);
    run(doRings, g, T);
    run(doParts, g, T);
    run(doBolts, g, T);
    run(doDrains, g, T);
    run(doGhosts, g, T);
    run(doMarker, g, T);
    run(doSummon, g, T);
    run(doCharge, g, T, dtg);
    run(doHaste, g, T, dtg);
    run(doWard, g, T);
    run(doUnits, g, T);
    run(doLoot, g, T);
    run(doBursts, g, T);
    if (artStyle === 'brass') run(doStacks, g, T, dtg);
    run(doFeet, g, T, dtg);
    run(doLeash, g, T);

    SMOKE.end(T); NORM.end(); ADD.end(); DEC.end(); DECA.end(); FLAMES.end();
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
      if (far(f.x, f.y)) continue;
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
  let slashN = 0;
  function doRings(g, T) {
    slashN = 0;
    for (const r of g.rings) {
      if (r.col === 'slash') { doSlash(g, r); continue; }
      cnt('ring');
      if (far(r.x, r.y)) continue;
      const k = sat(r.t / 0.45), rr = r.r + (r.max - r.r) * (1 - (1 - k) * (1 - k)), sd = (Math.round(r.x * 3 + r.y * 5) & 255);
      const [h0, h1, a0, a1] = RING_C[r.col] || [PAL.cream, PAL.cream, 0.8, 0.45];
      // (the dust ring takes the level's own dust: pale stone on the wall, mud in the fen)
      const c0 = r.col === 'dust' ? P.d1 : C(h0), c1 = r.col === 'dust' ? P.d0 : C(h1);
      DEC.add(r.x, r.y, rr + 5, D_RING, sd, (1 - k) * a0, rr, 2.6 + k * 2.5, r.col === 'dust' ? 0.35 : 0.15, 0, c0, c1);
      DEC.add(r.x, r.y, rr * (r.col === 'ice' ? 0.85 : r.col === 'dust' ? 0.8 : 0.7) + 4, D_RING, sd + 9, (1 - k) * a1, rr * (r.col === 'ice' ? 0.85 : r.col === 'dust' ? 0.8 : 0.7), 1.6, 0, 0, c1, c1);
      if (r.col === 'dust') {
        // a Stomp: a wall of dust rolling out on the ring, clods and grass thrown up, cracks where it landed
        if (!seenRings.has(r)) { seenRings.add(r); if (r.max >= 25) scuffs.push({ x: r.x, y: r.y, r: 13, t0: g.t - r.t }); }
        const n = hi ? 34 : 22;
        for (let i = 0; i < n; i++) {
          const ang = i / n * TAU + H1(i, sd) * 0.3, q = rr * (0.92 + 0.12 * H1(i + 4, sd));
          const hh = 0.8 + k * 3 + H1(i + 7, sd) * 2;
          NORM.add(r.x + Math.cos(ang) * q, hh, r.y + Math.sin(ang) * q, i % 3 ? P.d2 : P.d1, (1 - k) * 0.7, 4 + k * 6 + H1(i, sd + 2) * 2, PUFF, ang);
        }
        for (let i = 0; i < (hi ? 16 : 8); i++) {
          const ang = H1(i, sd + 11) * TAU, q = r.r + 6 + (rr - r.r) * (0.5 + 0.5 * H1(i, sd + 12)), hop = (6 + 6 * H1(i, sd + 13)) * 4 * k * (1 - k);
          const leaf = i % 2;
          NORM.add(r.x + Math.cos(ang) * q, 0.4 + hop, r.y + Math.sin(ang) * q, leaf ? P.leaves[i % Math.min(3, P.leaves.length)] : P.clod, 1 - k * k, leaf ? 1.4 : 0.9, leaf ? (P.grit ? FLAKE : TUFT) : DOT, ang + k * 9);
        }
      } else if (r.col === 'roar' || !r.col) {
        // a Roar: the shout rolls out as a ring of moving air, blowing leaves and petals along with it
        const n = hi ? 40 : 24;
        for (let i = 0; i < n; i++) {
          const ang = i / n * TAU + H1(i, sd) * 0.2, q = rr * (0.96 + 0.08 * H1(i + 3, sd));
          NORM.add(r.x + Math.cos(ang) * q, 2 + H1(i, sd + 5) * 7, r.y + Math.sin(ang) * q, C('#ffffff'), (1 - k) * 0.28, 3 + k * 5, WISP, ang + Math.PI / 2);
        }
        for (let i = 0; i < (hi ? 36 : 20); i++) {
          const ang = H1(i, sd + 21) * TAU, q = rr * (0.55 + 0.45 * H1(i, sd + 22)), cc = P.leaves[i % P.leaves.length];
          NORM.add(r.x + Math.cos(ang) * q, 1 + H1(i, sd + 23) * 6 + Math.sin(k * 7 + i) * 1.5, r.y + Math.sin(ang) * q, cc, 1 - k * k, P.grit ? 1.2 : i % 3 === 2 ? 1.6 : 2.2, P.grit ? FLAKE : i % 3 === 2 ? PETAL : TUFT, ang + k * 12 * (i % 2 ? 1 : -1));
        }
      } else if (r.col === 'ice') {
        // Ice Floor forming: frost racing out along the ring, a cold white breath lifting off behind it
        for (let i = 0; i < 24; i++) { const ang = i / 24 * TAU, q = rr * (0.9 + 0.1 * H1(i, sd)); ADD.add(r.x + Math.cos(ang) * q, 1 + H1(i, sd + 1) * 3, r.y + Math.sin(ang) * q, C(PAL.ice1), (1 - k) * 0.8, 1.5, STAR, ang); }
        for (let i = 0; i < (hi ? 14 : 8); i++) { const ang = i / 14 * TAU + H1(i, sd + 2), q = rr * (0.55 + 0.4 * H1(i, sd + 3)); NORM.add(r.x + Math.cos(ang) * q, 1 + k * 4, r.y + Math.sin(ang) * q, C('#eaf7ff'), (1 - k) * 0.4, 4 + k * 5, PUFF, ang); }
      } else if (r.col === 'poison') {
        // a spit landing: the splash thrown up off it, a sick green puddle spreading to the ring, bubbles
        DEC.add(r.x, r.y, rr * 1.05, D_BLOT, sd * 0.31, (1 - k) * 0.5, 1, 0, 0, 0, C('#5aa024'), C('#2e5a10'));
        DECA.add(r.x, r.y, rr * 1.5, D_DISC, sd, (1 - k) * 0.2, 0.2, 0, 0, 0, C('#9ae03a'));
        for (let i = 0; i < 10; i++) { const ang = i / 10 * TAU + H1(i, sd), q = rr * (0.5 + 0.5 * H1(i, sd + 1)); NORM.add(r.x + Math.cos(ang) * q, 0.4 + (4 + 5 * H1(i, sd + 2)) * 4 * k * (1 - k), r.y + Math.sin(ang) * q, i % 3 ? C('#9ae03a') : C('#4a8a1a'), 1 - k * k, 1.2, DROP, 0); }
        for (let i = 0; i < 5; i++) { const s2 = fract(k * 1.7 + i / 5), ang = H1(i, sd + 7) * TAU, q = rr * 0.7 * H1(i, sd + 8); ADD.add(r.x + Math.cos(ang) * q, 0.6 + s2 * 2, r.y + Math.sin(ang) * q, C('#c8ff7a'), (1 - k) * (1 - s2), 0.9 + s2, RING, 0); }
      }
    }
    for (let i = slashN; i < slashes.length; i++) slashes[i].visible = false;
    // where the Stomp landed: cracks and a scuffed patch, fading over 3 s
    for (let i = scuffs.length - 1; i >= 0; i--) {
      const s = scuffs[i], age = g.t - s.t0;
      if (age > 3 || age < -0.01) { scuffs.splice(i, 1); continue; }
      DEC.add(s.x, s.y, s.r * 1.4, D_CRACKS, (Math.round(s.x + s.y * 3) & 63) * 0.13, 0.75 * (1 - smooth(1.5, 3, age)), 0, 0, 0, 0, P.cr0, P.cr1);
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
      u.uWidth.value = [3.4, 2.6, 1.9][j] * (far ? Math.max(1, far / 30) : 1);
      u.uH.value = far ? 4.6 - j * 0.9 : 6.5 - j * 1.4;
      u.uA.value = 1;
      u.uCol1.value = k < 0.5 ? C('#ffffff') : C(PAL.cream);
    }
    // a glint at the head of each arc
    if (k < 0.85) {
      const dir = r.flip ? -1 : 1, sw = r.big ? 2.2 : 1.9, f = Math.min(1, k * 1.6 + 0.2);
      for (let j = 0; j < 3; j++) {
        const rad = far ? far * (0.55 + j * 0.2) : (r.big ? 16 : 17) + j * (r.big ? 5 : 4);
        const a = r.face + dir * (-sw / 2 + f * sw + j * 0.08), h = (far ? 4.6 - j * 0.9 : 6.5 - j * 1.4) + 2.2 - f * 4.4;
        ADD.add(r.x + Math.cos(a) * rad, Math.max(0.6, h), r.y + Math.sin(a) * rad, C('#ffffff'), (1 - k) * 0.9, 2.6 - j * 0.5, STAR, k * 3);
      }
    }
    // the Tail Sweep drags along the ground: dust and torn grass (or grit) flung off the outer arc where it has passed
    if (far) {
      const dir = r.flip ? -1 : 1, sw = 2.2, head = Math.min(1, k * 1.6 + 0.2), sd = (Math.round(r.x * 3 + r.y * 5) & 255) + (r.flip ? 31 : 0);
      for (let i = 0; i < (hi ? 14 : 8); i++) {
        const u = (i + 0.5) / 14;
        if (u > head) break;
        const a = r.face + dir * (-sw / 2 + u * sw), q = far * (0.8 + 0.22 * H1(i, sd)), age = (head - u) / 1.25;
        NORM.add(r.x + Math.cos(a) * q, 0.8 + age * 4, r.y + Math.sin(a) * q, i % 2 ? P.d2 : P.d1, 0.6 * (1 - k) * (1 - age * 0.5), 3 + age * 5, PUFF, a);
        if (i % 3 === 0) NORM.add(r.x + Math.cos(a) * (q + 3 * age), 0.5 + 5 * age * (1 - age) * 4, r.y + Math.sin(a) * (q + 3 * age), P.leaves[i % P.leaves.length], 1 - k, 1.3, P.grit ? FLAKE : TUFT, a + k * 9);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- g.parts

  const PART_H = { dust: 0.8, blood: 3.2, fur: 8, frost: 4, shadow: 7, spark: 4, heal: 4.5, smoke: 3, splash: 0.6, ghost: 4, bone: 3, splinter: 2, leaf: 3, needle: 3 };
  const HOP = { blood: 3, fur: 4, bone: 3, frost: 2.5, spark: 2.5, splinter: 3, leaf: 2, needle: 2 };
  const SPIT = '#9ae03a';   // world.js SPIT_COL
  function doParts(g, T) {
    const b = g.boss, coat = coatRamp(g.look || {});
    const fur = !g.look?.cow && !g.look?.fur && accent.fur;
    const furC = C(fur ? fur[0] : coat[2] || PAL.fur), furL = C(fur ? fur[1] : coat[3] || PAL.fur);
    const m = b.act?.kind === 'breath' ? helpers.mouth(g) : null;
    const scn = g.scene ? (g.scene.kind === 'cow' ? '#3a5aff' : '#b04aff') : null;
    for (const p of g.parts) {
      if (p.horse) continue;
      cnt('part');
      if (far(p.x, p.y)) continue;
      let I = partInfo.get(p);
      if (!I) {
        const sp = Math.hypot(p.vx || 0, p.vy || 0), fire = p.kind === 'flame' || p.kind === 'ember';
        let mode = 'burst';
        if (p.float) mode = 'float';
        else if (fire && sp > 45 && m) mode = 'breath';
        else if (p.kind === 'ghost' && sp > 12) mode = 'stream';
        else if (p.kind === scn) mode = 'mote';
        else if (p.kind === SPIT) mode = 'poison';
        else if (fire || p.kind === 'heal' || p.kind === 'smoke' || p.kind === 'ghost' || p.kind === 'splash') mode = 'rise';
        I = { x0: p.x, y0: p.y, mode, h0: mode === 'breath' ? m.y : PART_H[p.kind] ?? 2, sd: (Math.random() * 1000) | 0, rot: Math.random() * TAU };
        if (mode === 'rise') I.y0 = p.y + 2;
        partInfo.set(p, I);
      }
      const k = sat(p.t / p.life), kind = p.kind;
      if (I.mode === 'float') {
        // a feather: puffed out of the bird, then rocking slowly down (the game sinks it 2D-south: that is its fall)
        const col = kind === 'ember' ? C(PAL.ember) : kind === 'flame' ? FIRE[2] : C(typeof kind === 'string' && kind[0] === '#' ? kind : '#f2efe2');
        const h = Math.max(0.3, 1.2 + (p.drop || 0) * 1.6), a = k > 0.8 ? (1 - k) / 0.2 : 1;
        (kind === 'ember' || kind === 'flame' ? ADD : NORM).add(p.x, h, p.y + (p.drop || 0), col, a, 1.7, PETAL, Math.sin(p.t * 3 + (p.seed || 0)) * 0.9 + I.rot);
        continue;
      }
      if (I.mode === 'stream') {
        // the soul a necromancer has stolen, streaming from its victim to whoever it mends
        const a = Math.atan2(p.vy, p.vx), h = 4 + Math.sin(k * Math.PI) * 3;
        ADD.add(p.x, h, p.y, C(PAL.ghost), 0.85 * (1 - k * 0.6), 2.6, SOFT);
        ADD.add(p.x, h, p.y, cWhite, 0.9 * (1 - k), 1.5, STAR, I.rot);
        for (let j = 1; j <= 3; j++) NORM.add(p.x - Math.cos(a) * j * 1.6, h, p.y - Math.sin(a) * j * 1.6, C('#d8f0ff'), 0.35 * (1 - k) / j, 2.4, WISP, I.rot + j);
        continue;
      }
      if (I.mode === 'mote') {
        // a cutscene's energy: motes of the pit's own light, lifting as they go, whirling in once it pulls
        const h = 1.5 + k * 9 + Math.sin(k * Math.PI) * 3;
        ADD.add(p.x, h, p.y, C(kind), 1 - k * 0.5, 1.5, I.sd & 1 ? STAR : DOT, I.rot + k * 4);
        ADD.add(p.x, h, p.y, C(kind), 0.3 * (1 - k), 4.5, SOFT);
        continue;
      }
      if (I.mode === 'poison') {
        // poison: droplets off a splash, and the green motes rising off whoever is poisoned
        const h = Math.max(0.3, 3 + (I.y0 - p.y) * 0.9);
        NORM.add(p.x, h, I.y0 + 1, C(I.sd & 1 ? '#9ae03a' : '#6ab82a'), 1 - k * 0.6, 1.25, I.sd & 2 ? DROP : DOT, 0);
        ADD.add(p.x, h, I.y0 + 1, C('#9ae03a'), 0.35 * (1 - k), 2.6, SOFT);
        continue;
      }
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
        case 'dust': NORM.add(p.x, 0.8 + k * 2.5, p.y, k < 0.4 ? P.d2 : P.d1, 0.75 * (1 - k), 2.4 + k * 4.5, PUFF, I.rot); break;
        case 'blood': NORM.add(p.x, Math.max(0.2, h), p.y, C(PAL.blood), 1, 1.0, DROP, Math.atan2(p.vy, p.vx) + Math.PI / 2); break;
        case 'fur': NORM.add(p.x, Math.max(0.3, h), p.y, I.sd & 1 ? furC : furL, 1, 2.2, TUFT, I.rot + k * 8); break;
        case 'frost': ADD.add(p.x, h, p.y, C(PAL.frost), 1 - k * 0.6, 1.6, I.sd & 1 ? STAR : FLAKE, I.rot + k * 4); break;
        case 'shadow': NORM.add(p.x, h, p.y, C('#4a2470'), 0.6 * (1 - k), 2.2 + k * 2, PUFF, I.rot); ADD.add(p.x, h, p.y, C(PAL.shadow), 0.8 * (1 - k), 1, DOT); break;
        case 'spark': ADD.add(p.x, h, p.y, C(PAL.spark), 1 - k, 1.5, STAR, I.rot); break;
        case 'bone': NORM.add(p.x, Math.max(0.3, h), p.y, C(PAL.bone), 1, 1.2, TUFT, I.rot + k * 9); break;
        case 'leaf': NORM.add(p.x, Math.max(0.3, h), p.y, I.sd & 1 ? C(PAL.leaf) : P.leaves[I.sd % P.leaves.length], 1 - k * k * 0.6, 1.7, TUFT, I.rot + k * 7); break;
        case 'needle': NORM.add(p.x, Math.max(0.3, h), p.y, C(I.sd & 1 ? PAL.needle : '#3f6f44'), 1 - k * k * 0.6, 1.3, TUFT, I.rot + k * 9); break;
        case 'splinter': NORM.add(p.x, Math.max(0.3, h), p.y, C(I.sd & 1 ? PAL.splinter : '#9a7448'), 1, 1.4, FLAKE, I.rot + k * 10); break;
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
      if (far(o.x, o.y)) continue;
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
        // a Spitter's gob (2D: a 3 px dark green blob with a bright middle): wobbling, stringy, dripping as it flies
        const wob = 1 + 0.18 * Math.sin(T * 22 + (o.flown || 0));
        NORM.add(x, h, y, C('#2e5a10'), 1, 3.3 * wob, DOT);
        NORM.add(x + ux * 0.3, h + 0.25, y + uy * 0.3, C('#4a8a1a'), 1, 2.3 / wob, DOT);
        NORM.add(x + ux * 0.5, h + 0.45, y + uy * 0.5, C('#9ae03a'), 1, 1.15, DOT);
        ADD.add(x, h, y, C('#9ae03a'), 0.4, 5, SOFT);
        for (let j = 1; j <= 4; j++) { const q = fract(T * 3 + j / 4); NORM.add(x - ux * (1.2 + j * 1.3), h - q * 2.2 * (j / 4), y - uy * (1.2 + j * 1.3), j % 2 ? C('#6ab82a') : C('#2e5a10'), 0.85 - j * 0.15, 1.3 - j * 0.2, j === 4 ? DROP : DOT, 0); }
      } else if (kind === 'ghost') {
        // the soul steal: a pale wisp torn loose, a tail of light streaming behind it
        NORM.add(x, h, y, C('#e6f6ff'), 0.9, 3.4, GHOST, Math.sin(T * 9) * 0.3);
        ADD.add(x, h, y, C(PAL.ghost), 0.55, 6.5, SOFT);
        for (let j = 1; j <= 6; j++) {
          const q = j * 1.25, wv = Math.sin(T * 12 + j * 1.1) * 0.35 * j * 0.3;
          ADD.add(x - ux * q - uy * wv, h + wv * 0.6, y - uy * q + ux * wv, j % 2 ? C(PAL.ghost) : cWhite, 0.7 - j * 0.1, 1.5 - j * 0.15, j % 3 ? DOT : STAR, T * 4 + j);
        }
        NORM.add(x - ux * 3.5, h, y - uy * 3.5, C('#d8f0ff'), 0.3, 3.4, WISP, T * 2);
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
      if (far(o.x, o.y)) continue;
      const a = sat((1 - o.t / 3.5) * 0.7 / 0.7) * 0.85, x = o.x + Math.sin(o.t * 4) * 1.2, z = o.y + 7 * o.t + 2, h = 3 + 7 * o.t;
      const rise = sat(o.t / 0.4);
      NORM.add(x, h, z, C('#e6f6ff'), Math.min(1, a * 1.25) * rise, 6.2, GHOST, Math.sin(o.t * 4) * 0.25);
      ADD.add(x, h + 0.5, z, C(PAL.ghost), a * 0.5 * haloK, 11, SOFT);
      for (let j = 0; j < 3; j++) { const s = fract(o.t * 1.5 + j / 3); ADD.add(x + Math.sin(o.t * 5 + j * 2) * 1.4, h - 2 - s * 4, z, C('#ffffff'), a * (1 - s) * 0.8 * Math.sqrt(haloK), 0.6, STAR, j); }
    }
  }

  // ---------------------------------------------------------------------------------------------- marker

  // The marker over the rock the boss is walking to, in the style picked in Phenotype (g.look.marker), as 2D markerAt:
  // 0 sparkles, 1 a black hole, 2 a sat-nav arrow with the distance left, 3 a victim on a cross, 4 a disco ball.
  function doMarker(g, T) {
    const m = g.map, patrol = m?.mode === 'patrol' && !m.plain;
    view3d.markerLabel = null;
    if (crossV) crossV.root.visible = false;
    if (discoV) discoV.root.visible = false;
    if (arrowV) arrowV.root.visible = false;
    if (!patrol || g.clear) return;
    cnt('marker');
    const R = destRock(g), style = g.look?.marker || 0, x = R.x, y = R.y;
    if (style === 1) {
      // a little black hole 13 px over the rock: 28 specks of light in three orbits (white, orange, purple) falling
      // round a black disc with a purple ring, a dark halo behind it eating the light, its shadow on the rock
      const hy = 15;
      DEC.add(x, y, 12, D_BLOT, 1, 0.34, 0, 0, 0, 0, C('#120a18'), C('#120a18'));
      NORM.add(x, hy, y, C('#14100c'), 0.42, 22, SOFT);
      for (let i = 0; i < 28; i++) {
        const a = T * (2.4 - (i % 3) * 0.4) + i * 0.7, rr = 5.5 + (i % 3) * 1.4;
        if (Math.sin(a) < 0) ADD.add(x + Math.cos(a) * rr, hy + Math.sin(a) * rr * 0.18, y + Math.sin(a) * rr, i % 4 === 0 ? C('#ffffff') : i % 2 ? C(PAL.orange) : C(accent.halo), 1, 1.3, i % 4 === 0 ? STAR : DOT, a);
      }
      NORM.add(x, hy, y, C('#000000'), 1, 6.6, DOT);
      NORM.add(x, hy, y, C('#000000'), 1, 5.2, DOT);
      ADD.add(x, hy, y, C(accent.halo), 0.6, 10.5, RING);
      for (let i = 0; i < 28; i++) {
        const a = T * (2.4 - (i % 3) * 0.4) + i * 0.7, rr = 5.5 + (i % 3) * 1.4;
        if (Math.sin(a) >= 0) ADD.add(x + Math.cos(a) * rr, hy + Math.sin(a) * rr * 0.18, y + Math.sin(a) * rr, i % 4 === 0 ? C('#ffffff') : i % 2 ? C(PAL.orange) : C(accent.halo), 1, 1.3, i % 4 === 0 ? STAR : DOT, a);
      }
      // motes off the rock, pulled up into it
      for (let i = 0; i < 5; i++) { const q = fract(T * 0.6 + i / 5), a = i * 2.4; ADD.add(x + Math.cos(a) * 5 * (1 - q), 4 + q * (hy - 5), y + Math.sin(a) * 5 * (1 - q), C(accent.halo), Math.sin(q * Math.PI) * 0.7, 0.8, DOT); }
      return;
    }
    if (style === 2) {
      // the sat-nav arrow, 7 wide and 4 tall, point down, white rim and blue fill, an ink bar over it; it bobs at
      // 16 px up, and hud.js writes the distance left along the path over it (view3d.markerLabel)
      const by = 19 + Math.sin(T * 4) * 1.5, v = arrowModel();
      v.root.visible = true; v.root.position.set(x, by, y); v.root.quaternion.copy(camera.quaternion);
      ADD.add(x, by - 2, y, C(accent.arrow), 0.3, 13, SOFT);
      DECA.add(x, y, 9, D_RING, 2, 0.3 + 0.15 * Math.sin(T * 4), 6.5, 1, 0, 0, C(accent.arrow), C(accent.arrow));
      const b = g.boss, here = pathNearest(m, b.x, b.y), left = Math.max(0, Math.round(R === m.B ? m.len - here.s : here.s));
      view3d.markerLabel = { x, y, s: left < 20 ? 'ARRIVE' : `${left} M` };
      return;
    }
    if (style === 3) {
      // a poor soul tied to a wooden cross over the rock, its head lolling; every 12 s it calls HELP for 1.6 s
      const v = crossModel();
      v.root.visible = true; v.root.position.set(x, 0, y - 1.5);
      v.head.rotation.z = Math.sin(T * 1.5) * 0.35; v.head.rotation.x = 0.35 + Math.sin(T * 0.7) * 0.08;
      v.help.visible = Math.floor(T / 4) % 3 === 0 && (T % 4) < 1.6;
      return;
    }
    if (style === 4) {
      // a mirror ball on a string 18 px up, its facets catching the light 8 times a second, and 14 spots of coloured
      // light sweeping round the rock at 1.3 rad/s
      const cols = classic ? [PAL.pink, PAL.blue, PAL.gold, PAL.green, PAL.purple] : [PAL.pink, accent.arrow, accent.light, PAL.green, accent.halo];
      const v = discoModel();
      v.root.visible = true; v.root.position.set(x, 0, y);
      v.ball.rotation.y = T * 1.3;
      const fr = Math.floor(T * 8);
      if (fr !== v.fr) {
        v.fr = fr;
        const ca = v.ball.geometry.attributes.color, hiC = C('#ffffff'), a = C(classic ? PAL.rock3 : accent.light), d = C(classic ? PAL.rock2 : accent.halo);
        for (let f = 0; f < v.faces; f++) { const c = (f + fr) % 3 === 0 ? hiC : f & 1 ? a : d; for (let k = 0; k < 3; k++) ca.setXYZ(f * 3 + k, c.r, c.g, c.b); }
        ca.needsUpdate = true;
      }
      ADD.add(x, 18, y, C('#ffffff'), 0.35, 9, SOFT);
      for (let i = 0; i < 3; i++) { const a = T * 2.1 + i * 2.1; ADD.add(x + Math.cos(a) * 2.2, 18 + Math.sin(a * 1.3) * 1.6, y + Math.sin(a) * 2.2, C('#ffffff'), 0.5 + 0.5 * Math.sin(T * 8 + i), 2.4, STAR, a); }
      for (let i = 0; i < 14; i++) {
        const a = T * 1.3 + i * 2.1, rr = 6 + (i * 7 % 13), c = C(cols[i % cols.length]);
        DECA.add(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 2.6, D_DISC, i, 0.75, 0, 0, 0, 0, c);
        // the beam that throws it, faintly
        if (i % 2 === 0) for (let j = 1; j < 4; j++) ADD.add(lerp(x, x + Math.cos(a) * rr, j / 4), lerp(18, 0.5, j / 4), lerp(y, y + Math.sin(a) * rr, j / 4), c, 0.1, 1.6, SOFT);
      }
      return;
    }
    // 0: six four-point sparkles circling the rock, twinkling, and a gold ring pulsing under them, as 2D markerAt;
    // and a few motes of gold drifting up off the rock
    for (let i = 0; i < 6; i++) {
      const a = T * 0.8 + i * TAU / 6, rr = 9 + Math.sin(T * 2 + i) * 2;
      const tw = (Math.sin(T * 6 + i * 1.7) + 1) / 2;
      const sx = x + Math.cos(a) * rr, sz = y + Math.sin(a) * rr, sh = 5 + Math.sin(T * 2.3 + i) * 1.5;
      ADD.add(sx, sh, sz, tw > 0.7 ? C('#ffffff') : C(accent.light), 0.4 + tw * 0.6, tw > 0.45 ? 2.2 + tw * 2.4 : 1.3, tw > 0.45 ? STAR : DOT, tw * 0.6);
      ADD.add(sx, sh, sz, C(accent.light), 0.12 + tw * 0.12, 3.2, SOFT);
    }
    const pulse = 0.35 + 0.25 * Math.sin(T * 3);
    DECA.add(x, y, 9, D_RING, 2, pulse, 7, 1.0, 0, 0, C(accent.light), C(accent.light));
    for (let i = 0; i < 6; i++) {
      const s = fract(T * 0.35 + i / 6), a = i * 2.3 + 1;
      ADD.add(x + Math.cos(a) * (3 + i % 3 * 2), 2 + s * 14, y + Math.sin(a) * (3 + i % 3 * 2), C('#fff1a8'), Math.sin(s * Math.PI) * 0.8, 0.6, DOT);
    }
  }

  // ---------------------------------------------------------------------------------------------- units: hit stars, fear

  const trampSeen = new WeakMap(), squishSeen = new WeakSet();
  function doUnits(g, T) {
    for (const u of g.units) {
      if (u.gone || u.dead || far(u.x, u.y)) continue;
      // run over and somehow alive (a tank): the dust squeezed out from under it
      if ((u.trampT || 0) > (trampSeen.get(u) || 0)) { if (u.trampT - g.t > 0.6) burst('squish', u.x, u.y, g.t); trampSeen.set(u, u.trampT); }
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
    // flattened outright: the same, where the body lies
    for (const c of g.corpses || []) if (c.squish && !squishSeen.has(c)) { squishSeen.add(c); if ((c.t || 0) < 0.25) burst('squish', c.x, c.y, g.t - (c.t || 0)); }
    for (const a of g.adds) if (a.hit > 0 && !a.dead) { const k = 1 - a.hit / 0.1; ADD.add(a.x, 3, a.y + 0.5, C('#ffffff'), 1 - k, 3 * (1 - k * 0.6), STAR, a.id || 0); }
  }

  // ---------------------------------------------------------------------------------------------- loot glints

  // the 2D glint timings: a coin now and then, the other things less often (render3d.js draws the loot itself)
  function doLoot(g, T) {
    for (const l of g.loot || []) {
      if (far(l.x, l.y)) continue;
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
    if (local.length > (hi ? 320 : 160)) return;
    local.push({ x, y, h: 0.5, vx, vy, vh: 1.6, t: 0, life, s0, s1, a0, c, rot: Math.random() * TAU });
  }
  // Brasswick: the boiler on the boss's back chuffs out of its two stacks, harder when it runs or acts, and burns
  // dirtier the worse it is hurt
  let chuff = 0, chuffs = 0;
  function doStacks(g, T, dtg) {
    const b = g.boss;
    if (!b || b.dead || dtg <= 0) return;
    const tops = helpers.stacks?.();
    if (!tops) return;
    const work = b.evade || b.haste > 0 ? 3 : b.act ? 2.4 : b.moving ? 1.5 : 0.8;
    chuff += dtg * work * (hi ? 5 : 3);
    while (chuff >= 1) {
      chuff -= 1;
      const p = tops[chuffs++ & 1], hurt = 1 - sat(b.hp / b.maxhp), n = chuffs;
      if (local.length > (hi ? 260 : 120)) continue;
      const c = C('#e4ddd0').clone().lerp(C('#3a3430'), sat(0.18 + hurt * 0.8 + 0.2 * H1(n, 3)));
      local.push({ x: p.x, y: p.z, h: p.y, vx: -Math.cos(b.face) * 3 * work + (H1(n, 1) - 0.5) * 3, vy: -Math.sin(b.face) * 3 * work + (H1(n, 2) - 0.5) * 3, vh: 9 + 4 * H1(n, 4), t: 0, life: 0.9 + 0.5 * H1(n, 5), s0: 1.6, s1: 6.5, a0: 0.5, c, rot: H1(n, 6) * TAU });
    }
    cnt('stacks');
  }
  function doFeet(g, T, dtg) {
    const b = g.boss;
    if (b && !b.dead) {
      const step = Math.floor((b.walk || 0) / 1.6);
      if (lastWalk != null && step !== lastWalk && b.moving) {
        const c = Math.cos(b.face), s = Math.sin(b.face), fore = step & 1 ? 7 : -6, side = step & 2 ? 4.5 : -4.5;
        const x = b.x + c * fore - s * side, y = b.y + s * fore + c * side;
        puff(x, y, 3, 8, 0.8, 0.75, P.foot, -c * 4 - s * side * 0.5, -s * 4 + c * side * 0.5);
        if (b.evade || b.haste > 0) puff(x - c * 3, y - s * 3, 3.5, 9, 0.7, 0.7, P.foot, -c * 8, -s * 8);
      }
      lastWalk = step;
    }
    if (hi) for (const u of g.units) {
      if (u.dead || u.gone || !u.moving || far(u.x, u.y)) continue;
      const st = Math.floor((u.walk || 0) * 1.6 / Math.PI), prev = unitWalk.get(u);
      unitWalk.set(u, st);
      if (prev != null && st !== prev && (st & 1) && (u.state === 'flee' || u.fear > 0 || u.role === 'rider' || (st % 4 === 1))) puff(u.x + (Math.random() - 0.5) * 1.5, u.y + 0.5, 1.2, 3, 0.5, 0.55, P.foot);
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

  // ---------------------------------------------------------------------------------------------- the level's colours

  // What the ground throws up differs by level: meadow dust and leaves in the clearing, straw on the farms, grit and
  // stone dust on the wall and in the city, mud in the fen. A level module overrides any of it in its palette:
  // dust (one hex, or [dark, mid, light]), foot, clod, crack ([dark, light]), leaves ([hex, …]), grit (true: the
  // "leaves" are chips of stone, drawn as flakes).
  const LEVEL_FX = {
    clearing: { dust: ['#8f7d58', PAL.dust, '#d8c8a4'], foot: '#f3ead2', clod: '#7a5a3a', crack: ['#4a3624', '#6a5034'], leaves: ['#7fb069', '#a7c957', '#4f772d', '#fffaf0', '#f7c6d4', '#fff1a8'] },
    forest: { dust: ['#6f6248', '#9c8c68', '#c4b690'], foot: '#d8ceb0', clod: '#5a4128', crack: ['#33281a', '#54422c'], leaves: ['#4f772d', '#6a8f3a', '#8a6a3a', '#c9a24a', '#3d5f2a', '#a7c957'] },
    farms: { dust: ['#9a7f4c', '#c2a56e', '#e2cf9a'], foot: '#eadcb0', clod: '#6a4a2a', crack: ['#4a3420', '#6e5232'], leaves: ['#e0c060', '#c9a640', '#a7c957', '#7fb069', '#f0dc8a', '#b8903a'] },
    village: { dust: ['#8c7858', '#b89f78', '#dcc8a0'], foot: '#eadfc4', clod: '#6a5238', crack: ['#42321f', '#665038'], leaves: ['#a7c957', '#7fb069', '#c8a070', '#e8d8b0', '#4f772d', '#d8c39a'] },
    wall: { dust: ['#7c786c', '#a9a498', '#d0ccc0'], foot: '#dedad0', clod: '#55564f', crack: ['#33322e', '#55534c'], leaves: ['#8a8574', '#b8b09a', '#6b6c63', '#d2cfbd'], grit: true },
    city: { dust: ['#7f786a', '#aca292', '#d4ccbc'], foot: '#e0d8ca', clod: '#5a554c', crack: ['#35322c', '#57524a'], leaves: ['#8a8574', '#b8b09a', '#7a5a3a', '#d2cfbd', '#6b6c63'], grit: true },
    castle: { dust: ['#77756e', '#a3a19a', '#cfcdc6'], foot: '#dcdad4', clod: '#55564f', crack: ['#30302e', '#52524e'], leaves: ['#8a8574', '#aeac9b', '#6b6c63', '#d2cfbd'], grit: true },
    fen: { dust: ['#4c4c36', '#6f7050', '#96987a'], foot: '#a8aa8c', clod: '#3a3424', crack: ['#24241a', '#44422e'], leaves: ['#5a7a3a', '#7a8a4a', '#3d5f2a', '#8a7a4a', '#9aa86a'] },
  };
  let palFor = null, palMod = null, P = null;
  function levelPal(g) {
    const m = g.map;
    let L3 = null;
    try { L3 = level3dFor(m) || null; } catch { L3 = null; }
    // (per map, and again when the level's own module arrives: they are loaded as they are needed)
    if (palFor === m && palMod === L3?.palette && P) return P;
    palFor = m; palMod = L3?.palette;
    const base = LEVEL_FX[m?.level?.id] || LEVEL_FX.clearing;
    const lp = L3?.palette || null;
    const hexes = v => Array.isArray(v) ? v.filter(h => typeof h === 'string') : null;
    let dust = base.dust;
    if (typeof lp?.dust === 'string') { const mid = new THREE.Color(lp.dust); dust = ['#' + mid.clone().multiplyScalar(0.72).getHexString(), lp.dust, '#' + mid.clone().lerp(new THREE.Color('#ffffff'), 0.38).getHexString()]; }
    else if (hexes(lp?.dust)?.length >= 3) dust = hexes(lp.dust);
    const crack = hexes(lp?.crack)?.length >= 2 ? hexes(lp.crack) : base.crack;
    const leaves = hexes(lp?.leaves)?.length ? hexes(lp.leaves) : base.leaves;
    return P = {
      d0: C(dust[0]), d1: C(dust[1]), d2: C(dust[2]),
      foot: C(typeof lp?.foot === 'string' ? lp.foot : lp?.dust ? dust[2] : base.foot),
      clod: C(typeof lp?.clod === 'string' ? lp.clod : base.clod),
      cr0: C(crack[0]), cr1: C(crack[1]),
      leaves: leaves.map(C), grit: lp?.grit ?? !!base.grit,
    };
  }

  // ---------------------------------------------------------------------------------------------- far things

  // nothing is drawn for an effect well outside what the camera sees: a circle round the point on the ground the
  // camera looks at, as wide as the view is deep (the big maps hold fires and rings a long way off screen)
  let cullX = 0, cullY = 0, cullR2 = Infinity;
  const _cd = new THREE.Vector3();
  function setCull() {
    _cd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const cp = camera.position;
    if (_cd.y < -0.08) { const s = -cp.y / _cd.y, R = Math.max(300, s * 0.95); cullX = cp.x + _cd.x * s; cullY = cp.z + _cd.z * s; cullR2 = R * R; }
    else cullR2 = Infinity;
  }
  const far = (x, y) => { const dx = x - cullX, dy = y - cullY; return dx * dx + dy * dy > cullR2; };

  // ---------------------------------------------------------------------------------------------- short bursts

  // one-off puffs that g holds no entry for: a fireball going out, the Stun Charge bowling somebody over, its skid at
  // the turn, a hero flattened underfoot. { kind, x, y, t0, face, sd }; drawn from the time since t0.
  const bursts = [];
  const BURST_LIFE = { ball: 0.45, hit: 0.28, skid: 0.5, squish: 0.45 };
  function burst(kind, x, y, t0, face = 0) { if (bursts.length < 48) bursts.push({ kind, x, y, t0, face, sd: (Math.random() * 997) | 0 }); }
  function doBursts(g, T) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const o = bursts[i], age = g.t - o.t0, life = BURST_LIFE[o.kind] || 0.4;
      if (age > life || age < -0.01) { bursts.splice(i, 1); continue; }
      if (far(o.x, o.y)) continue;
      cnt('burst');
      const k = sat(age / life), sd = o.sd;
      if (o.kind === 'ball') {
        // a fireball burning out: a last flash, embers thrown off it, a curl of dark smoke
        ADD.add(o.x, 3, o.y, FIRE[3], (1 - k) * 0.9, 5 + 12 * k, SOFT);
        ADD.add(o.x, 3, o.y, FIRE[2], (1 - k) * 0.7, 9 * (1 - k * 0.5), STAR, sd);
        for (let j = 0; j < 10; j++) { const a = j / 10 * TAU + H1(j, sd), r = (3 + 9 * H1(j, sd + 1)) * (1 - (1 - k) * (1 - k)); ADD.add(o.x + Math.cos(a) * r, 3 + 9 * H1(j, sd + 2) * 4 * k * (1 - k), o.y + Math.sin(a) * r, j % 2 ? C(PAL.ember) : FIRE[2], 1 - k, 0.8, DOT); }
        for (let j = 0; j < 3; j++) NORM.add(o.x + (H1(j, sd + 4) - 0.5) * 4, 4 + k * (8 + j * 3), o.y, C('#4a403a'), 0.4 * (1 - k), 3 + k * 6, PUFF, j + sd);
        DEC.add(o.x, o.y, 5, D_SCORCH, sd & 63, 0.4 * (1 - k), 1 - k, 0, 0, 0, C('#2c221c'), C('#6a6058'));
      } else if (o.kind === 'hit') {
        // bowled over: a white crack of impact and sparks off it, dust from under their feet
        ADD.add(o.x, 4.5, o.y, C('#ffffff'), 1 - k, 9 * (1 - k * 0.5), STAR, sd);
        ADD.add(o.x, 4.5, o.y, C(PAL.gold), (1 - k) * 0.5, 8, SOFT);
        for (let j = 0; j < 7; j++) { const a = j / 7 * TAU + sd, r = 2 + 9 * k; ADD.add(o.x + Math.cos(a) * r, 4.5 + Math.sin(a * 2 + j) * 2 + 5 * k * (1 - k), o.y + Math.sin(a) * r, j % 2 ? C(PAL.gold) : C('#ffffff'), 1 - k, 1.1, j % 2 ? STAR : DOT, a); }
        for (let j = 0; j < 4; j++) { const a = o.face + (j - 1.5) * 0.5; NORM.add(o.x + Math.cos(a) * (2 + 7 * k), 1 + k * 3, o.y + Math.sin(a) * (2 + 7 * k), j % 2 ? P.d2 : P.d1, 0.6 * (1 - k), 3 + k * 4, PUFF, j + sd); }
      } else if (o.kind === 'skid') {
        // the turn: the boss digs in and the ground goes on ahead of it
        const c = Math.cos(o.face), s = Math.sin(o.face);
        for (let j = 0; j < 12; j++) { const sp = (H1(j, sd) - 0.5) * 1.5, r = 9 + (6 + 14 * H1(j, sd + 1)) * (1 - (1 - k) * (1 - k)), a = o.face + sp; NORM.add(o.x + Math.cos(a) * r, 1 + k * (2 + 3 * H1(j, sd + 2)), o.y + Math.sin(a) * r, j % 3 ? P.d1 : P.d2, 0.7 * (1 - k), 3.5 + k * 6, PUFF, j + sd); }
        for (let j = 0; j < 8; j++) { const a = o.face + (H1(j, sd + 5) - 0.5) * 1.2, r = 10 + 18 * k * (0.5 + 0.5 * H1(j, sd + 6)); NORM.add(o.x + Math.cos(a) * r, 0.4 + (5 + 5 * H1(j, sd + 7)) * 4 * k * (1 - k), o.y + Math.sin(a) * r, j % 2 ? P.clod : P.leaves[j % P.leaves.length], 1 - k * k, j % 2 ? 0.9 : 1.3, j % 2 ? DOT : P.grit ? FLAKE : TUFT, a + k * 9); }
        DEC.add(o.x + c * 7, o.y + s * 7, 10, D_CRACKS, (sd & 63) * 0.13, 0.5 * (1 - k), 0, 0, 0, 0, P.cr0, P.cr1);
      } else if (o.kind === 'squish') {
        // flattened: dust squeezed out flat all round, low to the ground
        for (let j = 0; j < 10; j++) { const a = j / 10 * TAU + H1(j, sd) * 0.4, r = 2 + 8 * (1 - (1 - k) * (1 - k)); NORM.add(o.x + Math.cos(a) * r, 0.7 + k * 1.2, o.y + Math.sin(a) * r, j % 2 ? P.d2 : P.d1, 0.7 * (1 - k), 2.4 + k * 3.5, PUFF, a); }
        ADD.add(o.x, 1.5, o.y, C('#ffffff'), (1 - k) * (1 - k) * 0.8, 6, STAR, sd);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- the Lightning Beam

  // The wind-up (0.9 s): light gathers at the mouth, sparks spiral in from 11 px and little arcs snap about it, as the
  // 2D boss flickers cyan. Fired (1.4 s): the beam itself from the mouth to beamEnd(g), its glow on the ground along
  // the lane it burns, four forks crawling along it re-rolled 30 times a second, a flare where it ends; all of it
  // fades over the last 0.25 s. With g.abil.beam.side the side columns run from the beam's width out to three times it.
  const cBeam = C(PAL.beam), cSpark = C(PAL.spark), cWhite = C('#ffffff');
  function setBeam(mesh, ax, ay, az, bx, by, bz, W, half, fade, fr, side) {
    const u = mesh.material.uniforms;
    u.uA.value.set(ax, ay, az); u.uB.value.set(bx, by, bz); u.uW.value = W; u.uHalf.value = half; u.uFade.value = fade; u.uFr.value = fr % 1024; u.uSide.value = side ? 1 : 0;
    mesh.visible = true;
  }
  function doBeam(g, T) {
    for (const m of beams) m.visible = false;
    const b = g.boss, a = b.act;
    if (!a || a.kind !== 'beam' || b.dead) return;
    const d = g.abil.beam, m = helpers.mouth(g), c = Math.cos(b.face), s = Math.sin(b.face), w = d.width;
    if (!a.fired) {
      cnt('beamcharge');
      const k = sat(a.t / d.wind), fl = 0.6 + 0.4 * Math.sin(T * 40), fr = Math.floor(T * 24);
      ADD.add(m.x, m.y, m.z, cBeam, 0.55 * k * fl, 4 + 11 * k, SOFT);
      ADD.add(m.x, m.y, m.z, cWhite, 0.9 * k, 1.5 + 3.5 * k, SOFT);
      ADD.add(m.x, m.y, m.z, cSpark, k, 2 + 4 * k, STAR, fr);
      for (let i = 0; i < 14; i++) {
        const q = fract(T * 2.6 + i / 14), ang = i * 2.399 + T * 5, r = (1 - q) * 11;
        ADD.add(m.x + Math.cos(ang) * r, m.y + Math.sin(ang * 1.7) * r * 0.5, m.z + Math.sin(ang) * r, i % 3 ? cSpark : cWhite, k * q, 0.8 + q * 0.9, STAR, ang);
      }
      for (let f = 0; f < 3; f++) {
        let px = m.x, py = m.y, pz = m.z;
        const th = H1(fr, f) * TAU, up = H1(fr, f + 5) - 0.3, n = 2 + Math.round(5 * k);
        for (let i = 0; i < n; i++) { const j = (H1(fr + i, f + 11) - 0.5) * 1.6; px += Math.cos(th + j) * 1.3; pz += Math.sin(th + j) * 1.3; py += up * 0.9 + (H1(fr + i, f + 3) - 0.5); ADD.add(px, Math.max(0.5, py), pz, cSpark, 0.9 * k, 1.0, DOT); }
      }
      DECA.add(b.x + c * 9, b.y + s * 9, 14 + 8 * k, D_DISC, 2, 0.4 * k * fl, 0.3, 0, 0, 0, cBeam);
      breathLight.color.copy(cBeam); breathLight.position.set(m.x, m.y + 2, m.z); breathLight.intensity = 16 * k * fl;
      return;
    }
    cnt('beam');
    const e = beamEnd(g), fr = Math.floor(T * 30), fade = sat((d.wind + d.dur - a.t) / 0.25);
    const hEnd = Math.min(m.y, 5.5), len = Math.max(1, e.len);
    setBeam(beams[0], m.x, m.y, m.z, e.x, hEnd, e.y, w * 1.12, w, fade, fr, false);
    if (d.side) setBeam(beams[1], b.x + c * 10, m.y, b.y + s * 10, e.x, hEnd, e.y, w * 3, w, fade, fr, true);
    setBeam(beams[2], b.x + c * 10, 0.24, b.y + s * 10, e.x, 0.24, e.y, w * 3, w, fade, fr, !!d.side);
    // its glow, strung along it; a flare at the mouth and another where it ends
    const flick = 0.85 + 0.15 * Math.sin(T * 61) * Math.sin(T * 37);
    for (let l = 6; l < len; l += 11) { const q = l / len; ADD.add(lerp(m.x, e.x, q), lerp(m.y, hEnd, q), lerp(m.z, e.y, q), cBeam, 0.2 * fade * flick, w * 3.4, SOFT); }
    ADD.add(m.x, m.y, m.z, cWhite, 0.9 * fade, 7, SOFT); ADD.add(m.x, m.y, m.z, cSpark, fade, 8, STAR, fr);
    ADD.add(e.x, hEnd, e.y, cWhite, 0.9 * fade, 5, SOFT); ADD.add(e.x, hEnd, e.y, cSpark, fade, 7 + 2 * H1(fr, 3), STAR, fr * 1.3);
    DECA.add(e.x, e.y, 12, D_DISC, 5, 0.5 * fade, 0.5, 0, 0, 0, cBeam);
    // forks: each starts somewhere along the beam and wanders off it, sideways and up, 10 steps of 1.5 px
    for (let f = 0; f < 4; f++) {
      let l = (H1(fr, f) * 0.9 + 0.05) * len, k = 0;
      const sd = H1(fr, f + 9) < 0.5 ? -1 : 1, th = H1(fr, f + 20) * 1.3 - 0.15, ct = Math.cos(th), st = Math.sin(th);
      for (let i = 0; i < 10; i++) {
        l += 1.5; k += sd * (0.5 + H1(fr + i, f) * 1.5);
        if (l > len) break;
        const q = l / len;
        ADD.add(lerp(m.x, e.x, q) - s * k * ct, Math.max(0.4, lerp(m.y, hEnd, q) + Math.abs(k) * st), lerp(m.z, e.y, q) + c * k * ct, i % 3 === 2 ? cWhite : cSpark, 0.85 * fade, i % 3 === 2 ? 1.7 : 1.15, i % 3 === 2 ? STAR : DOT, f + i);
      }
    }
    // sparks leaping in the side columns
    if (d.side) for (let i = 0; i < (hi ? 16 : 8); i++) {
      const l = 10 + H1(fr, i + 40) * (len - 10), sd = i % 2 ? 1 : -1, k = sd * w * (1 + 2 * H1(fr, i + 60)), q = l / len;
      ADD.add(b.x + c * l - s * k, lerp(m.y, hEnd, q) * H1(fr, i + 80), b.y + s * l + c * k, cSpark, 0.7 * fade, 1.3, STAR, i);
    }
    breathLight.color.copy(cBeam);
    breathLight.position.set(lerp(m.x, e.x, 0.3), 10, lerp(m.z, e.y, 0.3));
    breathLight.intensity = 60 * fade * flick;
  }

  // ---------------------------------------------------------------------------------------------- Ice Floor

  // each patch (g.ice, at most three): the snowflake decal the size of the patch, in over 0.2 s and out over the
  // last 1.2 s; six glints that move four times a second; a breath of cold mist; and the chunks of whoever was
  // shattered on it, going from ice blue to blood red over what is left of the patch's life, each with its pool
  const _mixC = new THREE.Color();
  function doIce(g, T) {
    for (const i of g.ice || []) {
      cnt('ice');
      if (far(i.x, i.y)) continue;
      const life = i.life ?? 7, t = i.t ?? 0, R = i.r || 30, sd = i.seed | 0;
      const fade = t < 0.2 ? t / 0.2 : t > life - 1.2 ? Math.max(0, (life - t) / 1.2) : 1;
      DEC.add(i.x, i.y, R, D_FLAKE, (sd % 997) * 0.013, fade, 0, 0, 0, 0, C(PAL.ice1), C(PAL.ice0));
      const fr = Math.floor(T * 4);
      for (let k = 0; k < 6; k++) {
        if ((fr + k) % 3) continue;
        const an = k * Math.PI / 3, dd = (0.3 + H1(sd + fr, k) * 0.6) * R, tw = Math.sin(fract(T * 4) * Math.PI);
        ADD.add(i.x + Math.cos(an) * dd, 0.7, i.y + Math.sin(an) * dd, cWhite, fade * (0.5 + 0.5 * tw), 1.6 + 1.6 * tw, STAR, k);
      }
      for (let k = 0; k < (hi ? 5 : 2); k++) {
        const q = fract(T * 0.22 + k / 5 + H1(k, sd)), an = H1(k, sd + 3) * TAU, dd = R * 0.7 * Math.sqrt(H1(k, sd + 5));
        NORM.add(i.x + Math.cos(an) * dd + q * 4, 0.8 + q * 3.5, i.y + Math.sin(an) * dd, C('#eaf7ff'), 0.16 * fade * Math.sin(q * Math.PI), 6 + q * 6, PUFF, k + q);
      }
      if (i.chunks) for (const c of i.chunks) {
        const x = i.x + c.dx, y = i.y + c.dy, k = sat((t - c.t0) / Math.max(0.5, life - c.t0)), sz = c.sz || 1, z = Math.max(0, c.z || 0);
        if (c.pool > 0) DEC.add(x, y + 0.4, c.pool * (1.5 + sz) * 0.72 + 0.3, D_BLOT, ((c.seed | 0) & 63) * 0.37, fade * 0.88, 0.7, 0, 0, 0, C('#8a1a16'), C('#5a100e'));
        NORM.add(x, z + sz * 0.55, y, _mixC.copy(C('#9fd8ee')).lerp(C('#8a1a14'), k), fade, sz * 1.5 + 0.5, FLAKE, (c.seed | 0) * 0.7);
        NORM.add(x - sz * 0.2, z + sz * 0.8, y, _mixC.copy(C('#e8f8ff')).lerp(C('#c8302a'), k), fade, sz * 0.55 + 0.2, DOT);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- fireballs, steam

  // the last Fire Breath's fireballs (g.balls): a roiling ball 3 px round, white-hot inside a dark red rind as 2D
  // ballSprite (four frames, 14 a second), rolling; warm light on the ground 15 px round it; embers and a lick of
  // flame trailing; and a burst where it burns out after its 4 s. In water it leaves steam (g.steam) instead.
  let ballSeen = new Map();
  function doBalls(g, T) {
    const next = new Map();
    for (const o of g.balls || []) {
      cnt('ball');
      next.set(o, o);
      if (far(o.x, o.y)) continue;
      const fade = Math.max(0, Math.min(1, (BALL.life - o.t) / 0.5, o.t / 0.08 + 0.4)), sd = (o.seed | 0) & 1023;
      const fr = Math.floor(T * 14) + sd, r = o.r || BALL.r, h = r, x = o.x, y = o.y;
      const sp = Math.hypot(o.vx || 0, o.vy || 0), ux = sp > 1 ? o.vx / sp : 1, uy = sp > 1 ? o.vy / sp : 0;
      const roll = Math.hypot(o.x - (o.ox ?? o.x), o.y - (o.oy ?? o.y)) / r;
      DECA.add(x, y, 15, D_DISC, sd & 63, 0.55 * fade * (0.8 + 0.2 * H1(Math.floor(T * 12), sd)), 0, 0, 0, 0, C('#ff9a3c'));
      DEC.add(x, y, r * 1.5, D_SCORCH, sd & 63, 0.3 * fade, 1, 0, 0, 0, C('#2c221c'), C('#6a6058'));
      const jx = (H1(fr, 1) - 0.5) * 0.9, jh = (H1(fr, 2) - 0.5) * 0.9;
      NORM.add(x, h, y, C('#4a0e08'), fade, r * 2.55, DOT);
      NORM.add(x, h, y, FIRE[0], fade, r * 2.3, DOT, roll);
      NORM.add(x + jx * 0.3, h + jh * 0.3, y, FIRE[1], fade, r * 1.95, DOT, roll);
      NORM.add(x + jx * 0.6, h + jh * 0.6, y, FIRE[2], fade, r * 1.45, DOT, -roll);
      NORM.add(x + jx, h + jh, y, FIRE[3], fade, r * 0.9, DOT);
      NORM.add(x + jx, h + jh, y, cWhite, fade, r * 0.42, DOT);
      // dark flecks of the rind going round as it rolls
      for (let j = 0; j < 3; j++) { const a = roll * (ux >= 0 ? 1 : -1) + j * 2.1; NORM.add(x + Math.cos(a) * r * 0.72, h + Math.sin(a) * r * 0.72, y + 0.05, j ? FIRE[0] : C('#4a0e08'), fade * 0.9, r * 0.5, DOT); }
      ADD.add(x, h, y, FIRE[2], 0.3 * fade, r * 4.2, SOFT);
      FLAMES.add(x - ux * 0.8, y - uy * 0.8 - 0.1, (3.2 + 1.2 * H1(fr, 5)) * fade, r * 1.5, H1(sd, 7), 0.85 * fade, -ux * Math.min(1, sp / 80) * 0.6, r * 1.35);
      const mv = Math.min(1, sp / 25);
      for (let j = 0; j < (hi ? 6 : 3); j++) {
        const q = fract(T * 2.6 + j / 6 + sd * 0.137), back = 2 + q * (5 + sp * 0.12);
        ADD.add(x - ux * back + (H1(j, sd) - 0.5) * 2, h + 1 + q * (3 + 5 * (1 - mv)), y - uy * back + (H1(j, sd + 1) - 0.5) * 2, j % 2 ? C(PAL.ember) : FIRE[2], (1 - q) * fade, 0.75, DOT);
      }
    }
    for (const [o] of ballSeen) if (!next.has(o)) burst('ball', o.x, o.y, g.t);
    ballSeen = next;
  }

  // a fireball met water: six white billows that swell, spread and rise 10 px over the 2 s, as 2D drawSteam
  function doSteam(g, T) {
    for (const s of g.steam || []) {
      cnt('steam');
      if (far(s.x, s.y)) continue;
      const k = sat(s.t / (s.life || 2)), a = (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88) * 0.85, sd = (s.seed | 0) & 1023;
      for (let i = 0; i < 6; i++) {
        const ang = i / 6 * TAU + H1(i, sd) * 1.2, out = (1.5 + H1(sd, i * 3) * 4) * (0.5 + k * 1.6), want = 2.5 + i % 3 + k * 4.5;
        const al = Math.max(0, a) * (0.6 + 0.4 * H1(i * 5, sd));
        NORM.add(s.x + Math.cos(ang) * out, 1.5 + k * 10 + i, s.y + Math.sin(ang) * out, i % 2 ? C('#f4f9fb') : C('#dfe9ee'), al, want * 2.3, PUFF, i + k * 1.5);
      }
      // a hiss of droplets off the water in its first moments
      if (k < 0.3) for (let i = 0; i < 6; i++) { const ang = i * 1.05 + sd, q = k / 0.3; NORM.add(s.x + Math.cos(ang) * (2 + 5 * q), 0.5 + 16 * q * (1 - q), s.y + Math.sin(ang) * (2 + 5 * q), C(PAL.splash), 1 - q, 0.9, DROP, 0); }
    }
  }

  // ---------------------------------------------------------------------------------------------- Call Adds

  // the call (0.5 s, the 2D boss tinted shadow purple): a ring of shadow light closing in under it and motes rising
  // into its mouth; then each add comes up through a glowing circle of its own for its first 0.6 s (bone green for
  // the necromancer and whatever he raises, shadow purple for the rest)
  function doSummon(g, T) {
    const b = g.boss, a = b.act;
    if (a && a.kind === 'summon' && !b.dead) {
      cnt('summon');
      const d = g.abil.summon, k = a.fired ? 1 : sat(a.t / d.wind), out = a.fired ? sat((a.t - d.wind) / (d.dur || 0.3)) : 0, al = k * (1 - out);
      const cS = C(PAL.shadow), m = helpers.mouth(g);
      DEC.add(b.x, b.y, 27, D_RING, 4, 0.55 * al, 21 - 7 * k + 10 * out, 2.6, 0.35, 0, C('#5a2a8a'), C('#3a1a5a'));
      DECA.add(b.x, b.y, 26, D_RING, 4, 0.6 * al, 21 - 7 * k + 10 * out, 1.6, 0.2, 0, cS, C('#4a1a7a'));
      DECA.add(b.x, b.y, 24, D_DISC, 3, 0.35 * al, 0.3, 0, 0, 0, cS);
      for (let i = 0; i < 16; i++) {
        const q = fract(T * 1.7 + i / 16), ang = i * 2.399 + T * 1.5, r = 17 * (1 - q * 0.75);
        ADD.add(lerp(b.x + Math.cos(ang) * r, m.x, q * q), 0.8 + q * (m.y - 0.8), lerp(b.y + Math.sin(ang) * r, m.z, q * q), i % 3 ? cS : C('#e0a0ff'), al * Math.sin(q * Math.PI), 1.3, i % 2 ? STAR : DOT, ang);
      }
      ADD.add(m.x, m.y, m.z, cS, 0.6 * al, 5 + 4 * k, SOFT);
      NORM.add(m.x, m.y, m.z, C('#3a1a5a'), 0.35 * al, 5, PUFF, T * 2);
    }
    for (const ad of g.adds || []) {
      if (ad.dead || !(ad.t < 0.6) || far(ad.x, ad.y)) continue;
      cnt('summonglow');
      const k = sat(ad.t / 0.6), bone = ad.kind === 'necro' || /^skel/.test(ad.kind), c0 = C(bone ? PAL.heal : PAL.shadow), c1 = C(bone ? '#d8ffc0' : '#e0a0ff'), R = (ad.r || 2.5) + 3.5;
      DEC.add(ad.x, ad.y, R + 3, D_BLOT, (ad.id || 1) * 0.37, 0.5 * (1 - k), 1, 0, 0, 0, C(bone ? '#1f5a2a' : '#3a1a5a'), C(bone ? '#2f8a3a' : '#5a2a8a'));
      DECA.add(ad.x, ad.y, R + 3, D_RING, ad.id || 1, 0.9 * (1 - k), R * (0.5 + 0.5 * k), 1.3, 0.5, 0, c0, c0);
      DECA.add(ad.x, ad.y, R * 2.2, D_DISC, ad.id || 1, 0.5 * (1 - k), 0.3, 0, 0, 0, c0);
      for (let j = 0; j < 7; j++) { const q = fract(k * 1.5 + j / 7), ang = j * 2.4 + (ad.id || 0); ADD.add(ad.x + Math.cos(ang) * R * 0.7 * (1 - q * 0.5), 0.5 + q * 11, ad.y + Math.sin(ang) * R * 0.7 * (1 - q * 0.5), j % 2 ? c0 : c1, (1 - k) * (1 - q), 1.2, j % 2 ? STAR : DOT, ang); }
      ADD.add(ad.x, 3, ad.y, c0, 0.45 * (1 - k), 9, SOFT);
    }
  }

  // ---------------------------------------------------------------------------------------------- the ward

  function doWard(g, T) {
    wardMesh.visible = false;
    const b = g.boss;
    if (!(b.ward > 0) || b.dead || (b.scale ?? 1) < 0.05) return;
    cnt('ward');
    const k = Math.min(1, b.ward / (b.maxhp * WARD_MAX)), beat = 0.85 + 0.15 * Math.sin(T * 3), hit = b.wardHit > 0 ? 1 : 0;
    const lift = (b.z > 0 ? b.z : 0) + (b.act?.kind === 'charge' && b.act.z > 0 ? b.act.z : 0), R = 18 * (b.scale ?? 1), cy = 7 + lift;
    wardMesh.visible = true; wardMesh.position.set(b.x, cy, b.y); wardMesh.scale.setScalar(R);
    const U = wardMesh.material.uniforms;
    U.uA.value = (0.55 + 0.45 * k) * beat; U.uHit.value = hit; U.uT.value = T;
    // where it meets the ground, and its halo
    const foot = Math.sqrt(Math.max(1, R * R - cy * cy));
    if (lift < 1) DECA.add(b.x, b.y, foot + 4, D_RING, 6, (0.3 + 0.3 * k) * beat, foot, 1.4, 0.12, 0, C('#9fd8ff'), C('#5b8cff'));
    for (let i = 0; i < 8; i++) {
      const ang = T * 0.5 + i * TAU / 8, el = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(T * 0.7 + i * 1.3)), ce = Math.cos(el);
      ADD.add(b.x + Math.cos(ang) * ce * R, cy + Math.sin(el) * R, b.y + Math.sin(ang) * ce * R, i % 2 ? C('#9fd8ff') : cWhite, (0.25 + 0.5 * k) * beat, 1.2, STAR, ang);
    }
    if (hit) for (let i = 0; i < 10; i++) { const ang = i * 0.63 + T * 9, el = H1(i, Math.floor(T * 30)) * 1.3; ADD.add(b.x + Math.cos(ang) * Math.cos(el) * R, cy + Math.sin(el) * R, b.y + Math.sin(ang) * Math.cos(el) * R, cWhite, 0.9, 2, STAR, ang); }
  }

  // ---------------------------------------------------------------------------------------------- Stun Charge, Zoomies

  // The charge once it goes (the wind-up is the lane telegraph): dust torn up behind it flat out, a crack of impact on
  // everyone it bowls over (b.act.hitIds), a skid of thrown earth at the turn, and under the last level's leap back
  // its shadow on the ground it will land on. The landing itself is the game's own dust ring (doRings).
  const chargeSeen = new WeakMap();
  let puffAcc = 0;
  function doCharge(g, T, dtg) {
    const b = g.boss, a = b.act;
    if (!a || a.kind !== 'charge' || !a.fired || b.dead) return;
    cnt('charge');
    const c = Math.cos(b.face), s = Math.sin(b.face);
    let st = chargeSeen.get(a);
    if (!st) chargeSeen.set(a, st = { set: null, ids: new Set(), back: false });
    if (st.set !== a.hitIds) { st.set = a.hitIds; st.ids.clear(); }
    if (a.hitIds) for (const id of a.hitIds) {
      if (st.ids.has(id)) continue;
      st.ids.add(id);
      const o = typeof id === 'string' ? (g.props || []).find(p => 'p' + p.id === id) : g.units.find(u => u.id === id);
      if (o) burst('hit', o.x, o.y, g.t, b.face);
    }
    if (a.back && !st.back) { st.back = true; burst('skid', b.x, b.y, g.t, b.face); }
    const leap = a.z > 0, dir = a.back ? -1 : 1;
    if (b.moving && !leap) {
      puffAcc += dtg;
      while (puffAcc > 0.03) {
        puffAcc -= 0.03;
        const sd = Math.random() < 0.5 ? 1 : -1;
        puff(b.x - dir * c * 9 - s * sd * 5, b.y - dir * s * 9 + c * sd * 5, 3.5, 10, 0.6, 0.75, Math.random() < 0.5 ? P.d2 : P.d1, -dir * c * 14 - s * sd * 8, -dir * s * 14 + c * sd * 8);
      }
      // the air it tears through: streaks down both flanks
      for (let i = 0; i < 8; i++) {
        const q = fract(T * 6 + i / 8), sd = i % 2 ? 1 : -1, back = -6 + q * 26;
        ADD.add(b.x - dir * c * back - s * sd * (7.5 + (i % 3)), 3 + (i % 4) * 2.2, b.y - dir * s * back + c * sd * (7.5 + (i % 3)), cWhite, 0.3 * Math.sin(q * Math.PI), 1.6 - q, DOT);
      }
    }
    if (leap) {
      DEC.add(b.x, b.y, 11, D_BLOT, 3, 0.32, 0, 0, 0, 0, C('#0a0e08'), C('#0a0e08'));
      for (let i = 0; i < 6; i++) { const q = fract(T * 5 + i / 6), ang = i * 1.05; NORM.add(b.x + Math.cos(ang) * 8, a.z * 0.6 + 2 + q * 6, b.y + Math.sin(ang) * 8, cWhite, 0.25 * (1 - q), 2 + q * 2, WISP, ang); }
    }
  }

  // Zoomies (b.haste counts down): the 2D boss leaves a gold afterimage 6 px behind it while it moves (alpha 0.18)
  // and kicks dust back; here the afterimage is the boss's own shape in gold light (see afterimage()), with gold
  // motes shaken off behind it and a faint gold shimmer under its feet for as long as it lasts
  let hasteAcc = 0;
  function doHaste(g, T, dtg) {
    const b = g.boss, on = b.haste > 0 && !b.dead;
    afterimage(g, on && b.moving);
    if (!on) return;
    cnt('haste');
    const c = Math.cos(b.face), s = Math.sin(b.face), gold = C(PAL.gold);
    DECA.add(b.x, b.y, 16, D_RING, 8, 0.22 + 0.1 * Math.sin(T * 9), 11.5, 1.2, 0.25, 0, gold, gold);
    if (!b.moving) return;
    if (!ghostOK) for (const j of [-9, -3, 3, 9]) ADD.add(b.x - c * (6 - j), 8, b.y - s * (6 - j), gold, 0.16, 13, SOFT);
    for (let i = 0; i < (hi ? 12 : 6); i++) {
      const ph = T * 2.4 + i / 12, q = fract(ph), cyc = Math.floor(ph), back = 8 + q * 26, sd = (H1(i, cyc) - 0.5) * 14;
      ADD.add(b.x - c * back - s * sd, 1.5 + H1(i, cyc + 3) * 11 * (1 - q * 0.6), b.y - s * back + c * sd, i % 3 ? gold : cWhite, (1 - q) * 0.85, 1.0, i % 2 ? STAR : DOT, ph);
    }
    hasteAcc += dtg;
    while (hasteAcc > 0.045) { hasteAcc -= 0.045; const sd = (Math.random() - 0.5) * 9; puff(b.x - c * 10 - s * sd, b.y - s * 10 + c * sd, 3, 8, 0.55, 0.65, Math.random() < 0.5 ? P.d2 : P.foot, -c * 12, -s * 12); }
  }

  // The afterimage: every visible skinned mesh of the boss drawn once more, 6 px behind, in see-through gold, on the
  // same skeleton (so it costs no second animation). A detached-bind copy takes its place from its own matrix times
  // the inverse of the bind matrix, so its matrix is the bind matrix shifted back. The copies are remade when the
  // boss view changes (a new look). Any surprise in the boss's model turns it off and doHaste's plain glow stands in.
  let ghostOK = false, ghostSrc = null, ghostG = null, ghostBroken = false;
  const ghostMat = new THREE.MeshBasicMaterial({ color: C(PAL.gold).clone(), transparent: true, opacity: 0.18, depthWrite: false });
  const _gm = new THREE.Matrix4();
  function afterimage(g, on) {
    ghostOK = false;
    if (ghostG) ghostG.visible = false;
    if (!on || ghostBroken || !helpers.bossObject) return;
    try {
      const src = helpers.bossObject();
      if (!src) return;
      if (src !== ghostSrc) {
        if (ghostG) { root.remove(ghostG); ghostG = null; }
        ghostSrc = src;
        const list = [];
        src.traverse(o => { if (o.isSkinnedMesh && !o.userData.outline && !o.material?.userData?.outline) list.push(o); });
        if (!list.length) return;
        ghostG = new THREE.Group();
        ghostG.userData.pairs = list.map(o => {
          const m = new THREE.SkinnedMesh(o.geometry, ghostMat);
          m.bindMode = 'detached'; m.bind(o.skeleton, o.bindMatrix);
          m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.matrixAutoUpdate = false; m.renderOrder = 4;
          ghostG.add(m);
          return [o, m];
        });
        root.add(ghostG);
      }
      if (!ghostG) return;
      const b = g.boss;
      _gm.makeTranslation(-Math.cos(b.face) * 6, 0, -Math.sin(b.face) * 6);
      for (const [o, m] of ghostG.userData.pairs) {
        let vis = o.visible;
        for (let p = o.parent; vis && p && p !== src.parent; p = p.parent) vis = p.visible;
        m.visible = vis;
        if (!vis) continue;
        m.matrix.multiplyMatrices(_gm, o.bindMatrix);
        m.matrixWorldNeedsUpdate = true;
      }
      ghostG.visible = true; ghostOK = true;
    } catch (err) {
      ghostBroken = true; ghostOK = false;
      if (ghostG) ghostG.visible = false;
      console.warn('fx3d: no afterimage (' + (err?.message || err) + ')');
    }
  }

  // ---------------------------------------------------------------------------------------------- cutscenes, the drop in

  // g.scene (the evil cow on the wall, the Minotaur in the fen), as 2D drawScene: the pit that opens on the ground
  // (cow 2.2 to 3.4 s, Minotaur 1.8 to 3.2 s) to 18 px across, its swirl turning at 1.5 (3) rad a second, the
  // glowing ball in the middle of it and its pulsing ring; the cow's six streams of dark energy pouring down once it
  // splits (2.1 s on) and the glow where they land; the puddle of purple light the Minotaur sinks into; and, once the
  // pull starts (SCENE[kind].suck), light whirling down into the middle. The motes are the game's own parts.
  const SCENE_COL = { cow: ['#0a1040', '#1a2a9a', '#3a5aff', '#a8c0ff'], mino: ['#200a30', '#5a1a8a', '#b04aff', '#f0c0ff'] };
  function doScene(g, T) {
    const sc = g.scene;
    if (!sc) return;
    cnt('scene');
    const cow = sc.kind === 'cow', S = SCENE[sc.kind] || SCENE.cow, t = sc.t || 0, x = sc.x, y = sc.y;
    const col = (SCENE_COL[sc.kind] || SCENE_COL.cow).map(C);
    const open = cow ? sat((t - 2.2) / 1.2) : sat((t - 1.8) / 1.4);
    if (open > 0) {
      const R = 4 + 14 * open, br = 2 + open * 2 + Math.sin(t * 8);
      DECA.add(x, y, R * 2.1, D_DISC, 2, 0.4 * open, 0.2, 0, 0, 0, col[2]);
      DEC.add(x, y, R, D_SWIRL, 1, 1, t * (cow ? 1.5 : 3), 0, 0, 0, col[0], col[2]);
      DECA.add(x, y, br + 6, D_RING, 3, 0.5 + 0.3 * Math.sin(t * 10), br + 3, 1.3, 0, 0, col[2], col[2]);
      ADD.add(x, 1.0, y, col[3], 0.95, br * 2.8, SOFT); ADD.add(x, 1.2, y, cWhite, 1, 2.6, SOFT);
      for (let i = 0; i < 10; i++) { const q = fract(t * 0.8 + i / 10), ang = i * 2.399 + t; ADD.add(x + Math.cos(ang) * R * 0.6 * (1 - q), 1 + q * 18, y + Math.sin(ang) * R * 0.6 * (1 - q), col[i % 2 ? 2 : 3], (1 - q) * 0.7 * open, 1.3, i % 2 ? STAR : DOT, ang); }
    }
    if (cow) {
      const split = sat((t - 2.1) / 1.6);
      if (split > 0) {
        const top = 12 + 22 * 0.7, al = 0.6 * (1 - split * 0.5);
        for (let i = 0; i < 6; i++) {
          const bx = x - 3 + Math.sin(t * 7 + i) * 3 + i;
          for (let j = 0; j < 10; j++) { const q = fract(j / 10 + t * 1.9 + i * 0.13); ADD.add(bx + Math.sin(q * 9 + i) * 0.5, top * (1 - q) + 0.5, y + (i - 2.5) * 0.5, col[i % 2 ? 2 : 1], al * (0.5 + 0.5 * q), 1.5, DOT); }
        }
        DECA.add(x, y, 13, D_DISC, 4, 0.55 * (1 - split * 0.4), 0.25, 0, 0, 0, col[2]);
      }
    } else if (t < S.suck) {
      const k = sat(t / 2.2);
      DECA.add(x, y, 10 + 5 * k, D_DISC, 5, 0.75 * k, 0.25, 0, 0, 0, col[2]);
      DEC.add(x, y, 6 + 5 * k, D_BLOT, 6, 0.55 * k, 1, 0, 0, 0, col[1], col[2]);
      for (let i = 0; i < 8; i++) { const q = fract(t * 0.9 + i / 8), ang = i * 2.399; ADD.add(x + Math.cos(ang) * (3 + i % 3 * 2), 0.5 + q * 13, y + Math.sin(ang) * (3 + i % 3 * 2), col[i % 2 ? 2 : 3], k * Math.sin(q * Math.PI), 1.2, i % 2 ? STAR : DOT, ang); }
    }
    if (t > S.suck) {
      const k = sat((t - S.suck) / (S.end - S.suck - 0.4));
      for (let i = 0; i < (hi ? 22 : 12); i++) {
        const q = fract(t * 1.4 + i / 22), ang = i * 2.399 + t * (3 + 6 * k) + q * 5, r = (1 - q) * (24 + 8 * k);
        ADD.add(x + Math.cos(ang) * r, 0.8 + (1 - q) * 7, y + Math.sin(ang) * r, col[i % 3 ? 2 : 3], q * 0.9, 1.7 - q * 0.6, i % 2 ? STAR : DOT, ang);
      }
    }
  }

  // dropping into a level out of the sky (g.entering.drop, b.z 90 → 0 in 0.85 s): its shadow gathering where it will
  // land (2D: alpha max(0.1, 0.4 - z/200)) and the air streaming up past it; the landing is the game's dust ring
  function doEnter(g, T) {
    const b = g.boss;
    if (!g.entering?.drop || !(b.z > 0)) return;
    cnt('dropin');
    const k = sat(1 - b.z / 90);
    DEC.add(b.x, b.y, 9 + 5 * k, D_BLOT, 7, Math.max(0.1, 0.4 - b.z / 200) + 0.15 * k, 0, 0, 0, 0, C('#0a0e08'), C('#0a0e08'));
    for (let i = 0; i < 8; i++) { const q = fract(T * 4 + i / 8), ang = i * 2.399; NORM.add(b.x + Math.cos(ang) * 7, b.z + 12 + q * 28, b.y + Math.sin(ang) * 7, cWhite, 0.3 * (1 - q), 2 + q * 2.5, WISP, 0); }
  }

  function reset() {
    scorches.length = 0; scuffs.length = 0; local.length = 0; fireSeen = new Map();
    bursts.length = 0; ballSeen = new Map(); puffAcc = 0; hasteAcc = 0; palFor = null;
    lastWalk = null; lastT = 0;
  }

  return {
    handles: new Set(['fires', 'rings', 'slash', 'telegraph', 'parts', 'bolts', 'drains', 'ghosts', 'marker', 'breath', 'balls', 'ice', 'beam', 'steam', 'ward', 'scene']),
    counts,
    // the particle and decal layers, for level modules and world3d.js (ctx.fx): they add to them from a level's
    // under()/over() and from world3d's sync(), between render3d's fx.begin() and fx.update() (docs/engine-core.md)
    begin: beginLayers,
    layers: { NORM, ADD, DEC, DECA, FLAMES, C, cells: { SOFT, PUFF, FLAME, STAR, DOT, TUFT, DROP, RING, PLUS, FLAKE, WISP, PETAL, GHOST }, decals: { D_RING, D_DISC, D_SCORCH, D_FIREBED, D_SECTOR, D_CRACKS, D_FLAKE, D_BLOT, D_SWIRL } },
    // the level's effect colours (dust, leaves…) as THREE.Colors, and whether a ground point is too far off to draw
    palette: g => levelPal(g),
    far,
    update,
    reset,
  };
}
