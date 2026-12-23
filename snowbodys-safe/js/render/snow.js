// The snow underfoot: terrain mesh, snow depth, ice, road, wood, painted lines, and prints that stay.
//
//   const snow = createSnow(engine, level)
//   scene.add(snow.mesh)                       it is NOT added for you
//   snow.stamp(x, z, r, depth, dx, dz, kind)   metres; (dx, dz) is a direction of any length. kind is optional:
//       'boot'    r about 0.11, depth 0.05     left and right are worked out from the previous print
//       'furrow'  r about 0.30, depth 0.07     stamp every 0.15 m along a roll; stamps merge
//       'crater'  r about 0.18, depth 0.06     round, with thrown powder (also whitens ice, road and wood)
//       'body'    r about 0.9 (half the height), a sprawled player, head towards (dx, dz)
//       'angel'   the same with swept arms and legs
//     Without kind: no direction = crater, r < 0.17 = boot, r < 0.6 = furrow, larger = body.
//   snow.update(dt, camera, storm)             once a frame, before rendering. storm 0..1 refills the prints (default engine.fx.storm)
//   snow.heightAt(x, z)                        y of the snow you SEE; world.ground is a few cm lower (boots sink in)
//   snow.clear()  snow.dispose()               clear() = fresh snow, call it when a round starts
//
// How it works: a quadtree of small grid patches (one instanced draw) that blend into the next coarser size, so there are
// no cracks and no popping. Prints live in one half-float target over the court (R hollow, G rim, B pressed, A thrown
// powder), written with MAX blending, so walking over the same spot never digs a hole through the world.
import * as THREE from 'three';
import { TEAMS } from '../shared/tune.js';
import { SURFACES, layerOf } from './surface-list.js';
import { snowKey } from './surface-snow.js';
import * as G from './snow-glsl.js';

const QUALITY = {
  low:    { q: 0, patch: 5,   cells: 16, long: 1280 },
  medium: { q: 1, patch: 2.5, cells: 20, long: 2048 },
  high:   { q: 2, patch: 2.5, cells: 32, long: 2560 },
  ultra:  { q: 3, patch: 2.5, cells: 40, long: 3072 },
};
const RADIUS = 72;                    // the ground ends here; the backdrop takes over at about 70
const FAR = 160, FAR_STEP = 0.5;      // coarse map of everything
const NEAR_STEP = 0.125, NEAR_MARGIN = 5;
const MAX_STAMPS = 192, MAX_PATCHES = 900;
const KIND = { crater: 0, boot: 1, furrow: 2, body: 3, angel: 4 };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const qualityOf = engine => {
  let q = engine.quality;
  if (q && typeof q === 'object') q = q.name || q.id || q.level;
  return QUALITY[q] ? q : 'medium';
};

// value noise for the baked maps
const h2 = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b;
}

// ---- what the ground is made of, sampled once from the level ----
function makeMap(level, x0, z0, nx, nz, step, solids, windX, windZ) {
  const n = nx * nz, base = new Float32Array(n), lift = new Float32Array(n), ao = new Float32Array(n).fill(1);
  const ice = new Float32Array(n), road = new Float32Array(n), wood = new Float32Array(n);
  const hw = level.size.w / 2, hl = level.size.l / 2;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const x = x0 + i * step, z = z0 + j * step;
    const y = level.height(x, z), s = level.surface(x, z), d = Math.max(0, level.snow(x, z) || 0);
    base[k] = Number.isFinite(y) ? y : 0;
    if (s === 'ice') ice[k] = 1; else if (s === 'road') road[k] = 1; else if (s === 'wood' || s === 'deck') wood[k] = 1;
    const out = smooth(1.5, 9, Math.max(Math.abs(x) - hw, Math.abs(z) - hl));
    if (s === 'snow') {
      // Feet stand on `height`, so inside the court the snow may only be boot deep. Outside it can pile up.
      const u = (x * windX + z * windZ) * 0.34, v = (x * -windZ + z * windX) * 0.85;     // long soft waves, stretched with the wind
      const wave = noise(u + 40, v + 9) * 0.65 + noise(u * 2.3, v * 2.3 + 77) * 0.35;
      lift[k] = Math.min(d * 0.42, 0.072) * (0.55 + 0.75 * wave) + out * (Math.min(d, 0.3) * 0.35 + wave * 0.16);
    } else lift[k] = Math.min(d * 0.6, 0.03);
  }
  // snow blown against anything that stands on the ground, higher on the lee side
  for (const c of solids) {
    const R = 1.5, x1 = clamp(Math.floor((c.x - c.reach - R - x0) / step), 0, nx), x2 = clamp(Math.ceil((c.x + c.reach + R - x0) / step), 0, nx);
    const z1 = clamp(Math.floor((c.z - c.reach - R - z0) / step), 0, nz), z2 = clamp(Math.ceil((c.z + c.reach + R - z0) / step), 0, nz);
    for (let j = z1; j < z2; j++) for (let i = x1; i < x2; i++) {
      const k = j * nx + i, x = x0 + i * step, z = z0 + j * step, dx = x - c.x, dz = z - c.z;
      let sd;
      if (c.t === 'cyl') sd = Math.hypot(dx, dz) - c.r;
      else {
        const ax = Math.abs(dx * c.cos - dz * c.sin) - c.hx, az = Math.abs(dx * c.sin + dz * c.cos) - c.hz;
        sd = Math.hypot(Math.max(ax, 0), Math.max(az, 0)) + Math.min(Math.max(ax, az), 0);
      }
      if (sd > R) continue;
      const len = Math.hypot(dx, dz) || 1, lee = 0.72 + 0.42 * (dx * windX + dz * windZ) / len;
      const hard = Math.max(ice[k], road[k], wood[k]);
      const wob = 0.6 + 0.8 * noise(x * 1.7 + 11, z * 1.7 + 5);
      const w = 0.26 + 0.24 * lee * wob, top = Math.min(0.21, c.tall * 0.19) * (hard ? 0.4 : 1) * lee * wob;
      const bump = sd > 0 ? top * Math.exp(-(sd * sd) / (w * w)) : top * (0.45 + 0.55 * Math.exp(sd * 5));
      lift[k] = Math.max(lift[k], Math.min(lift[k] * 0.6 + bump, 0.19));          // corners add up; never deeper than a boot
      ao[k] = Math.min(ao[k], 0.62 + 0.38 * smooth(-0.05, 0.55, sd));
    }
  }
  blur(lift, nx, nz, 1); blur(ice, nx, nz, step < 0.2 ? 4 : 1); blur(road, nx, nz, step < 0.2 ? 3 : 1);     // wide edges, broken up by noise when drawn
  const top = new Float32Array(n);
  for (let k = 0; k < n; k++) top[k] = base[k] + lift[k];
  // slopes of the visible surface, its depth and contact shade; and what lies beneath
  const a = new Uint16Array(n * 4), m = new Uint8Array(n * 4), F = THREE.DataUtils.toHalfFloat;
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
    const l = i ? k - 1 : k, r = i < nx - 1 ? k + 1 : k, u = j ? k - nx : k, d = j < nz - 1 ? k + nx : k;
    a[k * 4] = F((top[r] - top[l]) / (step * Math.max(1, r - l)));
    a[k * 4 + 1] = F((top[d] - top[u]) / (step * Math.max(1, (d - u) / nx)));
    a[k * 4 + 2] = F(lift[k]); a[k * 4 + 3] = F(ao[k]);
    m[k * 4] = ice[k] * 255; m[k * 4 + 1] = road[k] * 255; m[k * 4 + 2] = wood[k] * 255; m[k * 4 + 3] = 255;
  }
  const tex = (data, type, format, filter) => {
    const t = new THREE.DataTexture(data, nx, nz, format, type);
    t.minFilter = t.magFilter = filter; t.generateMipmaps = false; t.needsUpdate = true; return t;
  };
  return {
    x0, z0, nx, nz, step, top,
    height: tex(top, THREE.FloatType, THREE.RedFormat, THREE.NearestFilter),       // filtered by hand: phones cannot filter floats
    shape: tex(a, THREE.HalfFloatType, THREE.RGBAFormat, THREE.LinearFilter),
    kinds: tex(m, THREE.UnsignedByteType, THREE.RGBAFormat, THREE.LinearFilter),
    at(x, z) {
      const u = clamp((x - x0) / step, 0, nx - 1.001), v = clamp((z - z0) / step, 0, nz - 1.001), i = u | 0, j = v | 0, p = u - i, q = v - j, k = j * nx + i;
      return (top[k] * (1 - p) + top[k + 1] * p) * (1 - q) + (top[k + nx] * (1 - p) + top[k + nx + 1] * p) * q;
    },
    inside: (x, z) => x > x0 && z > z0 && x < x0 + (nx - 1) * step && z < z0 + (nz - 1) * step,
    dispose() { this.height.dispose(); this.shape.dispose(); this.kinds.dispose(); },
  };
}
function blur(f, nx, nz, times) {
  const t = new Float32Array(f.length);
  while (times--) {
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; t[k] = (f[i ? k - 1 : k] + f[k] * 2 + f[i < nx - 1 ? k + 1 : k]) / 4; }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; f[k] = (t[j ? k - nx : k] + t[k] * 2 + t[j < nz - 1 ? k + nx : k]) / 4; }
  }
}
function solidsOf(level) {
  const out = [];
  for (const c of level.colliders || []) {
    const box = c.t === 'box', bottom = box ? c.y - c.hy : c.y, tall = box ? c.hy * 2 : c.h, ground = level.height(c.x, c.z);
    if (bottom > ground + 0.35 || bottom + tall < ground + 0.2) continue;               // hanging in the air, or flat
    if (box && Math.max(c.hx, c.hz) > 14) continue;                                     // the fence, not a thing
    out.push({ t: c.t, x: c.x, z: c.z, r: c.r, hx: c.hx, hz: c.hz, cos: Math.cos(c.ry || 0), sin: Math.sin(c.ry || 0), tall: bottom + tall - ground, reach: box ? Math.hypot(c.hx, c.hz) : c.r });
  }
  return out;
}

// ---- tiling detail textures, drawn once on the GPU ----
let bakes = null;                     // shared by every level on the same renderer
function bakeDetails(renderer) {
  if (bakes && bakes.renderer === renderer) return bakes;
  const make = (size, fragment) => {
    const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
    const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: G.QUAD_VS, fragmentShader: G.BAKE_HEAD + fragment, depthTest: false, depthWrite: false });
    drawTo(renderer, rt, mat); mat.dispose(); return rt;
  };
  bakes = { renderer, detail: make(1024, G.BAKE_DETAIL), ice: make(1024, G.BAKE_ICE), ground: make(1024, G.BAKE_GROUND) };
  return bakes;
}
let quad = null;
const flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
// Draw something into a target and put the renderer back exactly as it was.
function drawTo(renderer, rt, matOrScene) {
  let scene = matOrScene;
  if (matOrScene.isMaterial) {
    if (!quad) { quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matOrScene); quad.frustumCulled = false; quad.parentScene = new THREE.Scene(); quad.parentScene.add(quad); }
    quad.material = matOrScene; scene = quad.parentScene;
  }
  const was = renderer.getRenderTarget(), clear = renderer.autoClear, info = renderer.info.autoReset;
  renderer.autoClear = false; renderer.info.autoReset = false;
  renderer.setRenderTarget(rt); renderer.render(scene, flatCam); renderer.setRenderTarget(was);
  renderer.autoClear = clear; renderer.info.autoReset = info;
}

export function createSnow(engine, level) {
  const renderer = engine.renderer;
  const wl = Math.hypot(level.wind?.x || 0, level.wind?.z || 0), wx = wl ? level.wind.x / wl : 0.8, wz = wl ? level.wind.z / wl : 0.6;
  const w = level.size.w, l = level.size.l, solids = solidsOf(level);
  const nx = Math.ceil((w + NEAR_MARGIN * 2) / NEAR_STEP) + 1, nz = Math.ceil((l + NEAR_MARGIN * 2) / NEAR_STEP) + 1;
  const near = makeMap(level, -w / 2 - NEAR_MARGIN, -l / 2 - NEAR_MARGIN, nx, nz, NEAR_STEP, solids, wx, wz);
  const fn = FAR / FAR_STEP + 1, far = makeMap(level, -FAR / 2, -FAR / 2, fn, fn, FAR_STEP, solids, wx, wz);
  let yMin = Infinity, yMax = -Infinity;
  for (const y of far.top) { if (y < yMin) yMin = y; if (y > yMax) yMax = y; }
  const details = bakeDetails(renderer);
  const canStamp = !!(renderer.extensions.get('EXT_color_buffer_float') || renderer.extensions.get('EXT_color_buffer_half_float'));

  const area = new THREE.Vector4(-w / 2 - 3, -l / 2 - 3, w + 6, l + 6);
  const vec = m => new THREE.Vector4(m.x0, m.z0, 1 / m.step, 0);
  const uniforms = {
    snNearH: { value: near.height }, snNearS: { value: near.shape }, snNearK: { value: near.kinds }, snNearO: { value: vec(near) },
    snFarH: { value: far.height }, snFarS: { value: far.shape }, snFarK: { value: far.kinds }, snFarO: { value: vec(far) },
    snNearN: { value: new THREE.Vector2(near.nx, near.nz) }, snFarN: { value: new THREE.Vector2(far.nx, far.nz) },
    snPrint: { value: null }, snArea: { value: area }, snTexel: { value: 0.03 },
    snDetail: { value: details.detail.texture }, snIce: { value: details.ice.texture }, snGround: { value: details.ground.texture },
    snFocus: { value: new THREE.Vector2() }, snCells: { value: 16 }, snCourt: { value: new THREE.Vector2(w / 2, l / 2) },
    snWind: { value: new THREE.Vector2(wx, wz) }, snSun: { value: new THREE.Vector3(0.4, 0.5, 0.3).normalize() }, snSunCol: { value: new THREE.Color(1, 1, 1) },
    snSky: { value: new THREE.Color(0.35, 0.5, 0.7) }, // what 'road' and boards look like: level.road 'cobbles' | 'asphalt', level.planks 'x' | 'z' (the way boards run); both optional
    snRoad: { value: (level.road || (level.id === 'frostmarket' ? 'cobbles' : 'asphalt')) === 'cobbles' ? new THREE.Vector2(-1, 1) : new THREE.Vector2(layerOf('asphalt'), 1 / SURFACES.asphalt.size[0]) },
    snPlankX: { value: level.planks === 'x' ? 1 : 0 },
    snTime: { value: 0 }, snStorm: { value: 0 },
    snTeam0: { value: new THREE.Color(TEAMS[0].color) }, snTeam1: { value: new THREE.Color(TEAMS[1].color) },
  };

  const mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), null);
  mesh.name = 'snow'; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.matrixAutoUpdate = false;
  mesh.raycast = () => {};                          // the vertices only exist on the GPU
  const iPatch = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PATCHES * 4), 4); iPatch.setUsage(THREE.DynamicDrawUsage);

  let preset = null, presetName = '', prints = null;
  // --- stamps ---
  const quadGeo = new THREE.InstancedBufferGeometry();
  quadGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); quadGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const sA = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STAMPS * 4), 4), sB = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STAMPS * 4), 4), sC = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STAMPS * 4), 4);
  for (const [n, a] of [['sA', sA], ['sB', sB], ['sC', sC]]) { a.setUsage(THREE.DynamicDrawUsage); quadGeo.setAttribute(n, a); }
  const stampMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: G.STAMP_VS, fragmentShader: G.STAMP_FS, uniforms: { snArea: { value: area }, snTexel: uniforms.snTexel }, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const stampMesh = new THREE.Mesh(quadGeo, stampMat); stampMesh.frustumCulled = false;
  const stampScene = new THREE.Scene(); stampScene.add(stampMesh);
  const fadeMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: G.QUAD_VS, fragmentShader: G.FADE_FS, uniforms: { keep: { value: new THREE.Vector4() } }, depthTest: false, depthWrite: false,
    transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor });
  let queue = [], history = [], mipAge = 0, mipDirty = false, faded = 0, count = 0;

  function wipe() {
    if (!prints) return;
    const was = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
    prints.texture.generateMipmaps = true;
    renderer.setRenderTarget(prints); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false);
    renderer.setRenderTarget(was); renderer.setClearColor(col, al);
    queue.length = 0; history.length = 0; mipDirty = true; mipAge = 9; faded = 0;
  }
  function makePrints() {
    prints?.dispose();
    const k = preset.long / Math.max(area.z, area.w), pw = canStamp ? Math.round(area.z * k) : 4, ph = canStamp ? Math.round(area.w * k) : 4;
    prints = new THREE.WebGLRenderTarget(pw, ph, { type: canStamp ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    uniforms.snPrint.value = prints.texture; uniforms.snTexel.value = area.z / pw;
    wipe();
  }
  function makeGrid() {
    const N = preset.cells, pos = new Float32Array((N + 1) * (N + 1) * 3), idx = [];
    for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++) { pos[k++] = i; pos[k++] = 0; pos[k++] = j; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, d, a, d, b); }
    mesh.geometry.dispose();
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('iPatch', iPatch);
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), RADIUS + 10);
    mesh.geometry = g; uniforms.snCells.value = N;
  }
  function makeMaterial() {
    mesh.material?.dispose();
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
    m.name = 'snow-ground'; m.defines = { ...m.defines, SN_Q: preset.q, SN_PLANKS: layerOf('planks') };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = G.patchVertex(s.vertexShader); G.patchFragment(s);
    };
    m.customProgramCacheKey = () => 'snow-ground-' + preset.q + snowKey;
    mesh.material = m;
  }
  function setPreset(name) {
    const old = preset; presetName = name; preset = QUALITY[name];
    if (!old || old.cells !== preset.cells) makeGrid();
    if (!old || old.long !== preset.long) makePrints();
    makeMaterial();
  }
  setPreset(qualityOf(engine));
  if (canStamp) { fadeMat.uniforms.keep.value.set(1, 1, 1, 1); drawTo(renderer, prints, fadeMat); quadGeo.instanceCount = 0; drawTo(renderer, prints, stampScene); }      // builds both shaders now, not at the first snowfall or step

  function stamp(x, z, r, depth, dx = 0, dz = 0, kind) {
    if (!canStamp || !(r > 0) || !Number.isFinite(x + z + depth + dx + dz)) return;
    if (x < area.x || z < area.y || x > area.x + area.z || z > area.y + area.w) return;
    const len = Math.hypot(dx, dz), dir = len > 1e-4;
    const k = KIND[kind] ?? (!dir ? 0 : r < 0.17 ? 1 : r < 0.6 ? 2 : 3);
    const a = h2(count, 71) * 6.2832, fx = dir ? dx / len : Math.sin(a), fz = dir ? dz / len : Math.cos(a);
    let side = 1;
    if (k === 1) {                                   // left or right boot: which side of the line of walk is it on?
      let best = 1.3, prev = null;
      for (const p of history) { const d = Math.hypot(x - p.x, z - p.z); if (d < best && d > 0.02) { best = d; prev = p; } }
      if (prev) { const across = (x - prev.x) * -fz + (z - prev.z) * fx; side = Math.abs(across) > 0.03 ? Math.sign(across) : -prev.side; }
      history.push({ x, z, side }); if (history.length > 48) history.shift();
    }
    queue.push([x, z, fx, fz, r, clamp(depth || 0.05, 0.005, 0.25), k, side, count++ % 997]);
    if (queue.length > MAX_STAMPS * 4) queue.shift();
  }

  function drawPrints(dt, storm) {
    // Fresh snow falls into the prints: slowly on a clear day, in well under a minute in the blizzard.
    faded += dt * Math.LN2 / (260 + (24 - 260) * Math.sqrt(sat(storm)));
    if (faded > 0.012) {
      const f = Math.exp(-faded); faded = 0;
      fadeMat.uniforms.keep.value.set(f, f * f, f, f * f);           // rims are loose and go first
      prints.texture.generateMipmaps = false; drawTo(renderer, prints, fadeMat); mipDirty = true;
    }
    mipAge += dt;
    const wantMips = mipAge > (preset.q > 1 ? 0.08 : 0.2);
    while (queue.length) {
      const n = Math.min(queue.length, MAX_STAMPS);
      for (let i = 0; i < n; i++) {
        const [x, z, fx, fz, r, d, k, side, seed] = queue[i];
        const reach = k === 0 ? r * 2.7 : k === 1 ? 0.30 : k === 2 ? r * 1.9 : r * 1.5;
        sA.setXYZW(i, x, z, reach, r); sB.setXYZW(i, fx, fz, d, k); sC.setXYZW(i, side, seed, 0, 0);
      }
      sA.needsUpdate = sB.needsUpdate = sC.needsUpdate = true; quadGeo.instanceCount = n; queue.splice(0, n);
      prints.texture.generateMipmaps = wantMips && !queue.length; if (prints.texture.generateMipmaps) { mipDirty = false; mipAge = 0; } else mipDirty = true;
      drawTo(renderer, prints, stampScene);
    }
    if (mipDirty && wantMips) { quadGeo.instanceCount = 0; prints.texture.generateMipmaps = true; drawTo(renderer, prints, stampScene); mipDirty = false; mipAge = 0; }
  }

  // --- which patches to draw ---
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3();
  let used = 0, fx = 0, fz = 0;
  function visit(x, z, size, range, floor) {
    // the ground is a disc: skip what lies outside it
    const nxp = clamp(0, x, x + size), nzp = clamp(0, z, z + size);
    if (nxp * nxp + nzp * nzp > (RADIUS + 1) * (RADIUS + 1)) return;
    box.min.set(x, yMin - 3, z); box.max.set(x + size, yMax + 0.5, z + size);
    if (!frustum.intersectsBox(box)) return;
    const cx = clamp(fx, x, x + size) - fx, cz = clamp(fz, z, z + size) - fz, half = range / 2;
    if (size > floor * 1.01 && cx * cx + cz * cz < half * half) {
      const s = size / 2;
      visit(x, z, s, half, floor); visit(x + s, z, s, half, floor); visit(x, z + s, s, half, floor); visit(x + s, z + s, s, half, floor);
    } else if (used < MAX_PATCHES) iPatch.setXYZW(used++, x, z, size, range);
  }

  // The graphics card was reset: everything drawn on it is gone. Draw the tiles again and start with fresh snow.
  const restored = () => { bakes = null; const d = bakeDetails(renderer); uniforms.snDetail.value = d.detail.texture; uniforms.snIce.value = d.ice.texture; uniforms.snGround.value = d.ground.texture; wipe(); };
  engine.events?.addEventListener?.('restored', restored);

  const v3 = new THREE.Vector3(), v3b = new THREE.Vector3();
  const api = {
    mesh, stamp,
    heightAt: (x, z) => (near.inside(x, z) ? near : far).at(x, z),
    update(dt, camera, storm) {
      const name = qualityOf(engine); if (name !== presetName) setPreset(name);
      const s = sat(storm ?? engine.fx?.storm ?? 0);
      uniforms.snTime.value = (uniforms.snTime.value + dt) % 3600; uniforms.snStorm.value = s;
      const sun = engine.sun;
      if (sun) {
        sun.getWorldPosition(v3); if (sun.target) v3.sub(sun.target.getWorldPosition(v3b));
        if (v3.lengthSq() > 1e-6) uniforms.snSun.value.copy(v3).normalize();
        if (sun.color) uniforms.snSunCol.value.copy(sun.color).multiplyScalar(sun.intensity ?? 1);
      }
      const fog = engine.scene?.fog; if (fog?.color) uniforms.snSky.value.copy(fog.color);
      if (canStamp) drawPrints(Math.min(dt, 0.25), s);
      if (!camera) return;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      v3.setFromMatrixPosition(camera.matrixWorld); fx = v3.x; fz = v3.z; uniforms.snFocus.value.set(fx, fz);
      used = 0;
      let range = preset.patch * 4.3; for (let size = preset.patch; size < FAR; size *= 2) range *= 2;
      visit(-FAR / 2, -FAR / 2, FAR, range, preset.patch);
      iPatch.clearUpdateRanges(); iPatch.addUpdateRange(0, used * 4); iPatch.needsUpdate = true; mesh.geometry.instanceCount = used;
    },
    clear: wipe,
    stats: () => ({ patches: used, triangles: used * preset.cells * preset.cells * 2, quality: presetName, texel: uniforms.snTexel.value }),
    dispose() {
      engine.events?.removeEventListener?.('restored', restored); mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); quadGeo.dispose(); stampMat.dispose(); fadeMat.dispose();
      prints?.dispose(); near.dispose(); far.dispose();
    },
  };
  return api;
}
