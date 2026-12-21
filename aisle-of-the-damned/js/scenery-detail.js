// Close-up detail for the outdoor ground (round 3: the camera sits much nearer, a hero is ~100 px tall).
//   - tiling detail tiles painted in code (grass blades, soil, gravel, snow, sand, cracked earth, asphalt), each
//     with a normal map, laid over the painted ground map by world position
//   - groundMaterial(): the terrain material. A splat map (scenery-ground.js splatWindow) says where the ground
//     is worn to dirt; the edge between the two is cut by the detail itself, so a road edge stays crisp however
//     far the painted map is magnified. Steep ground (cliffs, risers) turns to banded rock, mapped from the side.
//   - nearLayer(): thousands of blades / flowers / pebbles / fallen leaves that live in a box round the camera
//     and wrap as it moves (one draw call each, no CPU per frame). They take their colour from the painted map
//     and keep off roads, water and paving through the splat map: the 2 x 2 block of ground tiles round the camera
//     (nearTiles(), kept up to date by scenery-tiles.js; the 46 m box always fits inside it).
//   - contactBlobs(): a soft dark blob under every tree, rock and prop, so things sit on the ground.
// Nothing here knows about zones; scenery.js decides what a theme gets.
// Module workers do not inherit the document's import map. Use the same module URL.
import * as THREE from '../../the-endgame-is-3d/vendor/three/build/three.module.js';
import { bakeTile, replaceTile } from './scenery-bake.js';
import { rng } from './rng.js';

function canvas(w, h) { if (typeof document === 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
// draw fn at (x, y) and at its wrapped copies, so a texture tiles
function wrapDraw(S, x, y, rad, fn) { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x + ox + rad < 0 || x + ox - rad > S || y + oy + rad < 0 || y + oy - rad > S) continue; fn(x + ox, y + oy); } }
function dataTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
// height (the red channel) -> tangent-space normal map
export function normalFrom(c, strength = 2.2) {
  const S = c.width, src = c.getContext('2d').getImageData(0, 0, S, S).data, out = canvas(S, S), g = out.getContext('2d'), img = g.createImageData(S, S);
  const H = (x, y) => { const i = (((y + S) % S) * S + ((x + S) % S)) * 4; return (src[i] + src[i + 1] + src[i + 2]) / 765; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return out;
}

// ---------------------------------------------------------------- detail tiles
// Every tile is an overlay: mid grey (128) leaves the painted colour alone, lighter and darker (and a little
// warmer / cooler) paint the grain. size = metres one repeat covers.
export const TILE_M = { grass: 3.6, meadow: 3.6, soil: 3.2, gravel: 3.4, snow: 5.0, sand: 4.2, earth: 4.6, asphalt: 4.0, moss: 3.8 };
const grey = (v, a = 1, warm = 0) => `rgba(${Math.max(0, Math.min(255, Math.round(v + warm)))},${Math.max(0, Math.min(255, Math.round(v)))},${Math.max(0, Math.min(255, Math.round(v - warm)))},${a})`;
function speckle(g, S, r, n, lo, hi, a0, a1, s0 = 1, s1 = 2.5) { for (let i = 0; i < n; i++) { const v = r() < 0.5 ? lo : hi; g.fillStyle = grey(v, a0 + r() * (a1 - a0)); const s = s0 + r() * (s1 - s0); g.fillRect(r() * S, r() * S, s, s); } }
function blotches(g, S, r, n, r0, r1, a) {
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, rad = r0 + r() * (r1 - r0), v = r() < 0.5 ? 255 : 0, al = a * (0.5 + r() * 0.5);
    wrapDraw(S, x, y, rad, (px, py) => { const gr = g.createRadialGradient(px, py, 0, px, py, rad); gr.addColorStop(0, grey(v, al)); gr.addColorStop(1, grey(v, 0)); g.fillStyle = gr; g.fillRect(px - rad, py - rad, rad * 2, rad * 2); });
  }
}
function stones(g, S, r, n, r0, r1, lo, hi) {
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, rx = r0 + r() * (r1 - r0), ry = rx * (0.6 + r() * 0.4), a = r() * Math.PI, v = lo + r() * (hi - lo), warm = (r() - 0.5) * 14;
    wrapDraw(S, x, y, rx + 4, (px, py) => {
      g.fillStyle = grey(30, 0.5); g.beginPath(); g.ellipse(px + rx * 0.22, py + rx * 0.28, rx, ry, a, 0, 6.3); g.fill();          // its shadow
      g.fillStyle = grey(v, 1, warm); g.beginPath(); g.ellipse(px, py, rx, ry, a, 0, 6.3); g.fill();
      g.fillStyle = grey(255, 0.22); g.beginPath(); g.ellipse(px - rx * 0.22, py - ry * 0.26, rx * 0.55, ry * 0.5, a, 0, 6.3); g.fill();   // the lit side
    });
  }
}
function cracks(g, S, r, n, len, w, dark = 40, a = 0.7) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    let x = r() * S, y = r() * S, ang = r() * 6.28; const pts = [[x, y]];
    for (let k = 0; k < len; k++) { ang += (r() - 0.5) * 1.3; x += Math.cos(ang) * (7 + r() * 9) * S / 1024; y += Math.sin(ang) * (7 + r() * 9) * S / 1024; pts.push([x, y]); }
    wrapDraw(S, pts[0][0], pts[0][1], len * 18, (px, py) => {
      const ox = px - pts[0][0], oy = py - pts[0][1];
      for (const [d, col, lw] of [[1.4, grey(235, 0.22), w], [0, grey(dark, a), w]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); pts.forEach(([qx, qy], j) => j ? g.lineTo(qx + ox + d, qy + oy + d) : g.moveTo(qx + ox + d, qy + oy + d)); g.stroke(); }
    });
  }
}
function paintTile(kind, S) {
  const c = canvas(S, S), g = c.getContext('2d'), r = rng(9000 + kind.length * 131 + kind.charCodeAt(0)), k = S / 1024;
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  if (kind === 'grass' || kind === 'meadow' || kind === 'moss') {
    blotches(g, S, r, 260, 30 * k, 110 * k, 0.1);
    speckle(g, S, r, 5000 * k * k * 4 / 4, 60, 96, 0.25, 0.5, 1.5 * k, 4 * k);                       // soil showing between the blades
    g.lineCap = 'round';
    const n = (kind === 'moss' ? 9000 : 30000) * k * k;
    for (let i = 0; i < n; i++) {
      const x = r() * S, y = r() * S, ang = -Math.PI / 2 + (r() - 0.5) * 2.6, l = (7 + r() * 17) * k, light = r() < 0.56;
      const v = light ? 150 + r() * 62 : 52 + r() * 50, warm = light ? 5 + r() * 9 : -6;
      g.strokeStyle = grey(v, 0.42 + r() * 0.4, warm); g.lineWidth = (1.1 + r() * 1.7) * k;
      const bx = Math.cos(ang) * l, by = Math.sin(ang) * l, cx = bx * 0.5 + (r() - 0.5) * l * 0.5, cy = by * 0.5;
      wrapDraw(S, x, y, l + 2, (px, py) => { g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + cx, py + cy, px + bx, py + by); g.stroke(); });
    }
    if (kind !== 'grass') {                                        // clover and small leaves (meadow), cushions (moss)
      for (let i = 0; i < (kind === 'moss' ? 2600 : 900) * k * k; i++) {
        const x = r() * S, y = r() * S, rad = (kind === 'moss' ? 3 + r() * 7 : 2.5 + r() * 3.5) * k, v = 130 + r() * 70;
        wrapDraw(S, x, y, rad * 3, (px, py) => { for (let q = 0; q < 3; q++) { const a = q * 2.1 + x; g.fillStyle = grey(v, 0.7, 4); g.beginPath(); g.arc(px + Math.cos(a) * rad * 0.7, py + Math.sin(a) * rad * 0.7, rad, 0, 6.3); g.fill(); } g.fillStyle = grey(60, 0.35); g.beginPath(); g.arc(px, py, rad * 0.35, 0, 6.3); g.fill(); });
      }
    }
  } else if (kind === 'soil') {
    blotches(g, S, r, 200, 24 * k, 90 * k, 0.12);
    speckle(g, S, r, 26000 * k * k, 66, 190, 0.1, 0.3, 1 * k, 3 * k);
    stones(g, S, r, 300 * k * k, 2.5 * k, 8 * k, 120, 200);
    cracks(g, S, r, 34, 5, 1.2 * k, 60, 0.45);
    g.lineCap = 'round';
    for (let i = 0; i < 260 * k * k; i++) { const x = r() * S, y = r() * S, a = r() * 6.28, l = (6 + r() * 12) * k; g.strokeStyle = grey(196, 0.3 + r() * 0.3, 12); g.lineWidth = 1.2 * k; wrapDraw(S, x, y, l, (px, py) => { g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke(); }); }   // straw, twigs
  } else if (kind === 'gravel') {
    g.fillStyle = '#585858'; g.fillRect(0, 0, S, S);
    speckle(g, S, r, 12000 * k * k, 50, 150, 0.2, 0.4, 1 * k, 3 * k);
    stones(g, S, r, 2300 * k * k, 4 * k, 15 * k, 96, 196);
    stones(g, S, r, 900 * k * k, 2 * k, 5 * k, 120, 210);
  } else if (kind === 'snow') {
    blotches(g, S, r, 150, 40 * k, 150 * k, 0.1);
    g.lineCap = 'round';
    for (let i = 0; i < 520 * k * k; i++) {                     // wind ripples, all one way
      const x = r() * S, y = r() * S, l = (40 + r() * 110) * k, a = 0.35 + (r() - 0.5) * 0.3, light = r() < 0.55;
      g.strokeStyle = grey(light ? 186 : 92, 0.1 + r() * 0.14); g.lineWidth = (2 + r() * 5) * k;
      wrapDraw(S, x, y, l, (px, py) => { g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.cos(a) * l * 0.5, py + Math.sin(a) * l * 0.5 + (r() - 0.5) * 14 * k, px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke(); });
    }
    speckle(g, S, r, 9000 * k * k, 104, 150, 0.2, 0.45, 1 * k, 2.4 * k);
    speckle(g, S, r, 2600 * k * k, 250, 255, 0.5, 0.95, 1 * k, 1.8 * k);                              // sparkle
  } else if (kind === 'sand') {
    blotches(g, S, r, 140, 30 * k, 120 * k, 0.09);
    for (let j = 0; j < 46; j++) {                               // ripples
      const y0 = (j + r() * 0.6) * S / 46, ph = r() * 6.28, light = j % 2;
      g.strokeStyle = grey(light ? 172 : 96, 0.2); g.lineWidth = (3 + r() * 4) * k; g.beginPath();
      for (let x = -8; x <= S + 8; x += 8) { const y = y0 + Math.sin(x / S * 6.2832 * 3 + ph) * 7 * k + Math.sin(x / S * 6.2832 * 7 + ph * 2) * 3 * k; x === -8 ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke();
    }
    speckle(g, S, r, 30000 * k * k, 74, 186, 0.12, 0.34, 1 * k, 2.4 * k);
    stones(g, S, r, 110 * k * k, 2 * k, 6 * k, 150, 225);
  } else if (kind === 'earth') {
    blotches(g, S, r, 180, 30 * k, 110 * k, 0.11);
    speckle(g, S, r, 20000 * k * k, 70, 184, 0.1, 0.3, 1 * k, 2.6 * k);
    cracks(g, S, r, 90, 9, 2.2 * k, 44, 0.7);
    cracks(g, S, r, 120, 4, 1.1 * k, 60, 0.5);
    stones(g, S, r, 150 * k * k, 2.5 * k, 7 * k, 110, 190);
  } else {                                                      // asphalt
    blotches(g, S, r, 120, 40 * k, 150 * k, 0.1);
    speckle(g, S, r, 46000 * k * k, 56, 204, 0.12, 0.36, 1 * k, 2.6 * k);
    cracks(g, S, r, 16, 12, 1.6 * k, 30, 0.75);
    blotches(g, S, r, 30, 20 * k, 60 * k, 0.14);
  }
  return c;
}
const tiles = new Map();
const NRM_K = { grass: 2.0, meadow: 2.0, moss: 1.8, soil: 2.4, gravel: 3.4, snow: 1.6, sand: 2.0, earth: 2.8, asphalt: 1.8 };
export function makeDetailImages(kind, size) {
  const map = paintTile(kind, size);
  return [map, normalFrom(map, NRM_K[kind] || 2)];
}
export function detailTile(kind, S = 1024) {
  const key = kind + S;
  if (!tiles.has(key)) {
    const baking = bakeTile('detail', kind, S, images => replaceTile(tiles.get(key), images || makeDetailImages(kind, S)));
    const [c, n] = makeDetailImages(kind, baking ? 128 : S);
    tiles.set(key, { map: dataTex(c), normal: dataTex(n), size: TILE_M[kind] || 4 });
  }
  return tiles.get(key);
}

// ---------------------------------------------------------------- the terrain material
// o: { paint (painted colour map), splat (R dirt, G shore / water bed), surf: [ground kind, worn kind], pathColor,
//      rockColor, res (tile px), edge (how ragged the dirt edge is) }
export function groundMaterial(o) {
  const A = detailTile(o.surf[0], o.res), B = detailTile(o.surf[1], o.res), R = detailTile('gravel', o.res);
  const mat = new THREE.MeshStandardMaterial({ map: o.paint, roughness: 0.95, metalness: 0 });
  const U = {
    uSplat: { value: o.splat }, uDetA: { value: A.map }, uDetB: { value: B.map }, uNrmA: { value: A.normal }, uNrmB: { value: B.normal }, uDetR: { value: R.map },
    uTile: { value: new THREE.Vector4(1 / A.size, 1 / B.size, 1 / R.size, o.edge ?? 0.5) },
    uPathCol: { value: new THREE.Color(o.pathColor) }, uRockCol: { value: new THREE.Color(o.rockColor || '#8a8478') },
    uGain: { value: new THREE.Vector4(o.gainA ?? 1, o.gainB ?? 1, o.nrm ?? 0.55, o.pathMix ?? 0.3) },
  };
  mat.userData.uniforms = U;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGPos; varying vec3 vGNrm;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vGPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vGNrm = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGPos; varying vec3 vGNrm;
      uniform sampler2D uSplat, uDetA, uDetB, uNrmA, uNrmB, uDetR; uniform vec4 uTile, uGain; uniform vec3 uPathCol, uRockCol;
      float gDirt = 0.0, gRock = 0.0;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 wp = vGPos.xz;
        vec3 sp = texture2D(uSplat, vMapUv).rgb;
        vec3 dA = texture2D(uDetA, wp * uTile.x).rgb, dM = texture2D(uDetA, wp * uTile.x * 0.21 + 0.37).rgb, dB = texture2D(uDetB, wp * uTile.y).rgb;
        float lumA = dot(dA, vec3(0.333));
        // the worn edge: the splat value pushed about by the blades themselves and by a slower clump noise
        gDirt = smoothstep(0.44, 0.56, sp.r + (lumA - 0.5) * uTile.w + (dM.g - 0.5) * uTile.w * 0.8);
        vec3 base = diffuseColor.rgb;
        vec3 cA = base * mix(vec3(1.0), dA * 2.0, uGain.x) * mix(1.0, dM.g * 2.0, 0.42);
        vec3 cB = mix(base, uPathCol, uGain.w) * mix(vec3(1.0), dB * 2.0, uGain.y) * mix(1.0, dM.g * 2.0, 0.22);
        // the blades at the edge stand a little dark against the dirt (their own shadow)
        float lip = smoothstep(0.3, 0.5, sp.r) * (1.0 - gDirt);
        cA *= 1.0 - lip * 0.2;
        vec3 col = mix(cA, cB, gDirt);
        // wet ground by the water: darker, cooler
        col *= mix(vec3(1.0), vec3(0.72, 0.78, 0.8), smoothstep(0.25, 0.9, sp.g) * 0.7);
        // steep ground is rock: banded, mapped from the side so it never smears
        float slope = 1.0 - clamp(vGNrm.y, 0.0, 1.0);
        gRock = smoothstep(0.2, 0.42, slope + (dM.r - 0.5) * 0.12);
        if (gRock > 0.001) {
          vec3 an = abs(vGNrm); float wx = an.x / max(1e-4, an.x + an.z);
          vec3 dR = mix(texture2D(uDetR, vGPos.xy * uTile.z).rgb, texture2D(uDetR, vGPos.zy * uTile.z).rgb, wx);
          float band = 0.86 + 0.14 * sin(vGPos.y * 3.1 + dM.g * 5.0) + 0.08 * sin(vGPos.y * 9.7 + wp.x * 0.3);
          vec3 rock = mix(uRockCol, base, 0.25) * (dR * 2.0) * band;
          col = mix(col, rock, gRock);
        }
        diffuseColor.rgb = col;
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec2 wp = vGPos.xz;
        vec2 nA = texture2D(uNrmA, wp * uTile.x).xy * 2.0 - 1.0, nB = texture2D(uNrmB, wp * uTile.y).xy * 2.0 - 1.0;
        vec2 dn = mix(nA, nB, gDirt) * (1.0 - gRock) * uGain.z;
        normal = normalize(normal + mat3(viewMatrix) * vec3(dn.x, 0.0, dn.y));
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.82, gDirt * 0.5);');
  };
  mat.customProgramCacheKey = () => 'aotd-ground3';
  return mat;
}

// a paving material gets grit and a slow change of tone, so cobbles hold up close and never show their repeat
export function paveDetail(mat, res = 1024) {
  const D = detailTile('gravel', res), M = detailTile('soil', res);
  mat.onBeforeCompile = s => {
    s.uniforms.uDetP = { value: D.map }; s.uniforms.uDetM = { value: M.map };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vGPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGPos; uniform sampler2D uDetP, uDetM;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 wp = vGPos.xz; float fine = texture2D(uDetP, wp * 1.9).g, slow = texture2D(uDetM, wp * 0.047 + 0.21).g, mid = texture2D(uDetM, wp * 0.31).g;
        diffuseColor.rgb *= mix(1.0, fine * 2.0, 0.2) * mix(1.0, slow * 2.0, 0.55) * mix(1.0, mid * 2.0, 0.3); }`);
  };
  mat.customProgramCacheKey = () => 'aotd-pave3';
  return mat;
}

// ---------------------------------------------------------------- near-field layers
// Shared uniforms: scenery.js moves uNear.center to where the camera looks on the ground.
export const uNear = { center: { value: new THREE.Vector2() } };
// The four tiles under the near box: block = (x, z of the block's corner, tile size), p0..p3 / s0..s3 the paint and
// splat of tiles (0,0) (1,0) (0,1) (1,1) of the block, half = the playable half-size (x, z). One holder per zone.
export function nearTiles(paint, splat, half = [60, 60], size = 128) {
  const t = { block: { value: new THREE.Vector3(-size, -size, size) }, half: { value: new THREE.Vector2(half[0], half[1]) }, p: [], s: [] };
  for (let i = 0; i < 4; i++) { t.p.push({ value: paint }); t.s.push({ value: splat }); }
  return t;
}
const NEAR_BOX = 46;
function seeds(n, seed) { const a = new Float32Array(n * 4), r = rng(seed); for (let i = 0; i < n * 4; i++) a[i] = r(); return a; }
function baseGeometry(kind) {
  const pos = [], col = [], nor = [], head = [], idx = [];
  const v = (x, y, z, c, nx = 0, ny = 1, nz = 0, h = 0) => { pos.push(x, y, z); col.push(c, c, c); nor.push(nx, ny, nz); head.push(h); return pos.length / 3 - 1; };
  if (kind === 'grass') {
    const blades = 4;
    for (let b = 0; b < blades; b++) {
      const a = b / blades * Math.PI * 2 + b * 0.9, rr = b ? 0.035 + (b % 3) * 0.022 : 0, h = 0.2 + ((b * 7) % 4) * 0.045, lean = 0.05 + (b % 3) * 0.045;
      const bx = Math.cos(a) * rr, bz = Math.sin(a) * rr, dx = Math.cos(a), dz = Math.sin(a), px = -dz * 0.026, pz = dx * 0.026;
      const k = v(bx - px, 0, bz - pz, 0.62, dx * 0.15, 1, dz * 0.15); v(bx + px, 0, bz + pz, 0.62, dx * 0.15, 1, dz * 0.15);
      v(bx - px * 0.7 + dx * lean * 0.4, h * 0.55, bz - pz * 0.7 + dz * lean * 0.4, 0.9, dx * 0.15, 1, dz * 0.15); v(bx + px * 0.7 + dx * lean * 0.4, h * 0.55, bz + pz * 0.7 + dz * lean * 0.4, 0.9, dx * 0.15, 1, dz * 0.15);
      v(bx + dx * lean, h, bz + dz * lean, 1.12, dx * 0.15, 1, dz * 0.15);
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
    }
  } else if (kind === 'flowers') {
    for (let f = 0; f < 3; f++) {
      const a = f * 2.2, rr = f ? 0.07 : 0, h = 0.2 + f * 0.05, bx = Math.cos(a) * rr, bz = Math.sin(a) * rr, w = 0.008;
      const k = v(bx - w, 0, bz, 0.7); v(bx + w, 0, bz, 0.7); v(bx - w, h, bz, 0.9); v(bx + w, h, bz, 0.9);
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      const c0 = v(bx, h + 0.012, bz, 1.25, 0, 1, 0, 0.5), R = 0.042;                       // the eye of the flower
      for (let p = 0; p < 6; p++) { const pa = p / 6 * Math.PI * 2; v(bx + Math.cos(pa) * R, h + 0.002 + (p % 2) * 0.006, bz + Math.sin(pa) * R, 1.0, Math.cos(pa) * 0.3, 1, Math.sin(pa) * 0.3, 1); }
      for (let p = 0; p < 6; p++) idx.push(c0, c0 + 1 + p, c0 + 1 + (p + 1) % 6);
    }
  } else if (kind === 'pebbles') {
    const R = 0.05, top = v(0, R * 0.62, 0, 1.08), ring = [];
    for (let p = 0; p < 5; p++) { const pa = p / 5 * Math.PI * 2 + 0.3, q = 0.8 + (p % 2) * 0.3; ring.push(v(Math.cos(pa) * R * q, R * 0.2, Math.sin(pa) * R * q, 0.86, Math.cos(pa), 0.5, Math.sin(pa))); }
    for (let p = 0; p < 5; p++) { const a = ring[p], b = ring[(p + 1) % 5]; idx.push(top, b, a); }
    const base = []; for (let p = 0; p < 5; p++) { const pa = p / 5 * Math.PI * 2 + 0.3, q = 0.95 + (p % 2) * 0.3; base.push(v(Math.cos(pa) * R * q, -0.01, Math.sin(pa) * R * q, 0.6, Math.cos(pa), 0.2, Math.sin(pa))); }
    for (let p = 0; p < 5; p++) { const a = ring[p], b = ring[(p + 1) % 5], c2 = base[p], d = base[(p + 1) % 5]; idx.push(a, b, c2, b, d, c2); }
  } else {                                                        // leaves: a small folded leaf lying flat
    const L = 0.07, W = 0.032;
    const a = v(-L, 0.012, 0, 0.9), b = v(0, 0.02, -W, 1.0), c2 = v(L, 0.012, 0, 0.82), d = v(0, 0.02, W, 1.08);
    idx.push(a, d, b, b, d, c2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aHead', new THREE.Float32BufferAttribute(head, 1)); g.setIndex(idx);
  return g;
}
// o: { kind, count, seed, tiles (nearTiles()), colors: [c, c, c], own (0 = the ground's colour, 1 = its own), size: [min, max], height,
//      density (0..1), patch: [frequency, strength], dirt: [from, to] (splat values it fades over; from > to = likes dirt), wind, uTime, uWind, lift }
export function nearLayer(o) {
  const g = baseGeometry(o.kind);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds(o.count, o.seed || 1), 4));
  g.instanceCount = o.count;
  const flat = o.kind === 'leaves' || o.kind === 'pebbles';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.kind === 'pebbles' ? 0.85 : 1, metalness: 0, side: flat ? THREE.FrontSide : THREE.DoubleSide });
  const cols = (o.colors || ['#ffffff']).map(c => new THREE.Color(c)); while (cols.length < 3) cols.push(cols[cols.length - 1]);
  const U = {
    uNfCenter: uNear.center, uNfBlock: o.tiles.block, uNfHalf: o.tiles.half,
    uNfP0: o.tiles.p[0], uNfP1: o.tiles.p[1], uNfP2: o.tiles.p[2], uNfP3: o.tiles.p[3], uNfS0: o.tiles.s[0], uNfS1: o.tiles.s[1], uNfS2: o.tiles.s[2], uNfS3: o.tiles.s[3],
    uNfA: { value: new THREE.Vector4(NEAR_BOX, 0, 0, o.own ?? 0.3) },
    uNfB: { value: new THREE.Vector4(o.size[0], o.size[1], o.height ?? 1, o.density ?? 1) },
    uNfC: { value: new THREE.Vector4(o.patch?.[0] ?? 0.12, o.patch?.[1] ?? 0.8, o.dirt?.[0] ?? 0.3, o.dirt?.[1] ?? 0.5) },
    uNfD: { value: new THREE.Vector4(o.wind ?? 0, o.lift ?? 1.06, o.kind === 'flowers' ? 1 : 0, o.shore ? 1 : 0) },
    uNfCol: { value: cols }, uTime: o.uTime, uWind: o.uWind,
  };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aSeed; attribute float aHead;
      uniform vec2 uNfCenter, uNfHalf; uniform vec3 uNfBlock; uniform sampler2D uNfP0, uNfP1, uNfP2, uNfP3, uNfS0, uNfS1, uNfS2, uNfS3; uniform vec4 uNfA, uNfB, uNfC, uNfD; uniform vec3 uNfCol[3]; uniform float uTime, uWind;
      float nfHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float nfNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(nfHash(i), nfHash(i + vec2(1, 0)), f.x), mix(nfHash(i + vec2(0, 1)), nfHash(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_vertex>', `#include <color_vertex>
      vec2 nfO = uNfCenter - uNfA.x * 0.5;
      vec2 nfP = mod(aSeed.xy * uNfA.x - nfO, vec2(uNfA.x)) + nfO;                      // where this one stands: it wraps round the view
      vec2 nfL = nfP - uNfBlock.xy, nfQ = clamp(floor(nfL / uNfBlock.z), 0.0, 1.0);         // which tile of the block, and where in it
      vec2 nfUv = (nfL - nfQ * uNfBlock.z) / uNfBlock.z; nfUv.y = 1.0 - nfUv.y;
      vec3 nfSp, nfPa; float nfI = nfQ.x + nfQ.y * 2.0;
      if (nfI < 0.5) { nfSp = texture2D(uNfS0, nfUv).rgb; nfPa = texture2D(uNfP0, nfUv).rgb; }
      else if (nfI < 1.5) { nfSp = texture2D(uNfS1, nfUv).rgb; nfPa = texture2D(uNfP1, nfUv).rgb; }
      else if (nfI < 2.5) { nfSp = texture2D(uNfS2, nfUv).rgb; nfPa = texture2D(uNfP2, nfUv).rgb; }
      else { nfSp = texture2D(uNfS3, nfUv).rgb; nfPa = texture2D(uNfP3, nfUv).rgb; }
      float nfR = fract(aSeed.w * 17.31 + aSeed.z * 3.7), nfR2 = fract(aSeed.w * 71.7 + aSeed.x * 9.1);
      float nfN = nfNoise(nfP * uNfC.x) * 0.65 + nfNoise(nfP * uNfC.x * 2.7 + 5.3) * 0.35;
      float nfK = step(aSeed.w, uNfB.w + (nfN - 0.5) * uNfC.y * 2.0);
      nfK *= clamp((nfSp.r - uNfC.w) / (uNfC.z - uNfC.w), 0.0, 1.0);                       // roads, paving, trampled ground
      nfK *= 1.0 - smoothstep(0.1, 0.34, nfSp.g) * (1.0 - uNfD.w);                         // water and its shore (uNfD.w lets shore things through)
      vec2 nfE = abs(nfP) - uNfHalf; nfK *= 1.0 - smoothstep(-0.5, 2.5, max(nfE.x, nfE.y)); // the playable square only
      vec2 nfF = abs(nfP - uNfCenter) / (uNfA.x * 0.5); nfK *= 1.0 - smoothstep(0.8, 1.0, max(nfF.x, nfF.y));
      float nfS = nfK * mix(uNfB.x, uNfB.y, nfR);
      vec3 nfOwn = nfR2 < 0.34 ? uNfCol[0] : nfR2 < 0.67 ? uNfCol[1] : uNfCol[2];
      vec3 nfCol = mix(nfPa, nfOwn, uNfA.w) * (0.9 + nfR * 0.22) * uNfD.y;
      if (uNfD.z > 0.5) nfCol = mix(nfPa * vec3(0.8, 1.0, 0.7), aHead > 0.75 ? nfOwn : mix(nfOwn, vec3(1.0, 0.86, 0.3), 0.8), step(0.25, aHead));
      vColor.rgb *= nfCol;`)
      .replace('#include <begin_vertex>', `
      float nfAng = aSeed.z * 6.2831853, nfc = cos(nfAng), nfs = sin(nfAng);
      vec3 transformed = vec3(position.x * nfc - position.z * nfs, position.y * uNfB.z, position.x * nfs + position.z * nfc) * nfS;
      { float hgt = max(0.0, transformed.y);
        float sw = sin(uTime * 1.3 + nfP.x * 0.31 + nfP.y * 0.23) * 0.6 + sin(uTime * 2.7 + nfP.x * 0.83 - nfP.y * 0.57) * 0.3 + 0.25;
        float amt = (0.05 * hgt + 0.9 * hgt * hgt) * uWind * sw * uNfD.x; transformed.x += amt; transformed.z += amt * 0.6; }
      transformed.xz += nfP;`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  { float na = aSeed.z * 6.2831853; objectNormal = vec3(objectNormal.x * cos(na) - objectNormal.z * sin(na), objectNormal.y, objectNormal.x * sin(na) + objectNormal.z * cos(na)); }');
    if (!flat) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  mat.customProgramCacheKey = () => flat ? 'aotd-near-flat' : 'aotd-near-plant';
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = 'near:' + o.kind;
  mesh.userData.uniforms = U;
  return mesh;
}

// ---------------------------------------------------------------- contact blobs
let blobTex = null;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function blobTexture() {
  if (!blobTex) {
    const c = canvas(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.62)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); blobTex = new THREE.CanvasTexture(c);
  }
  return blobTex;
}
// one material many blob sets can share (a zone's tiles all use their zone's)
export function contactMaterial(opacity = 0.36) {
  return new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x0a0d12, transparent: true, depthWrite: false, opacity, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
}
export function contactBlobs(list, opacity = 0.36, material = null) {           // [{ x, y, z, r }]
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const im = new THREE.InstancedMesh(geo, material || contactMaterial(opacity), Math.max(1, list.length));
  list.forEach((l, i) => im.setMatrixAt(i, _m.compose(_p.set(l.x, (l.y || 0) + 0.03, l.z), _q.identity(), _s.set(l.r * 2, 1, l.r * 2))));
  im.count = list.length; im.renderOrder = 2; im.frustumCulled = false; im.name = 'contact';
  return im;
}
