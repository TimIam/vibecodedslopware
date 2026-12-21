// Close-up detail for the outdoor ground (round 3: the camera sits much nearer, a hero is ~100 px tall).
//   - groundMaterial(): the terrain material. The painted ground map carries the colour; painted tiles (js/surfaces.js)
//     give it blades, crumbs, ripples and bumps. A splat map (scenery-ground.js splatWindow) says where the ground is
//     worn to dirt; the edge between the two wanders and is cut by the tiles themselves, so it stays crisp however far
//     the painted map is magnified. Steep ground (cliffs, risers) turns to bedded rock, mapped from the side.
//   - paveSurface(): cobbles, flagstones, boards and asphalt, with worn lanes, mossy joints, damp, blown leaves, inlaid
//     patterns, and edges that lose their stones one by one.
//   - nearLayer(): thousands of blades / flowers / pebbles / fallen leaves that live in a box round the camera
//     and wrap as it moves (one draw call each, no CPU per frame). They take their colour from the painted map
//     and keep off roads, water and paving through the splat map: the 2 x 2 block of ground tiles round the camera
//     (nearTiles(), kept up to date by scenery-tiles.js; the 46 m box always fits inside it).
//   - contactBlobs(): a soft dark blob under every tree, rock and prop, so things sit on the ground.
// Nothing here knows about zones; scenery.js decides what a theme gets.
// Module workers do not inherit the document's import map. Use the same module URL.
import * as THREE from '../../the-endgame-is-3d/vendor/three/build/three.module.js';
import { rng } from './rng.js';
import { GROUND } from './surface-list.js';
import { groundUniforms, groundLayer } from './surfaces.js';

function canvas(w, h) { if (typeof document === 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------------------------------------------------------------- the tiles
// Painted by tools/art/surfaces.ground.js, kept in the layers of js/surfaces.js. Colour x 4 is a multiplier that averages
// 1; the other layer holds the slope (xy), roughness (z) and how open the spot lies (w: joints and roots are low).
const kindOf = k => 'gnd_' + (GROUND['gnd_' + k] ? k : 'grass');
const layerOf = name => { const s = GROUND[name]?.size || [9, 9]; return new THREE.Vector4(groundLayer(name), 1 / s[0], 1 / s[1], 0); };
const COMMON = /* glsl */`
  uniform sampler2DArray uSrfC, uSrfN;
  vec4 gC(vec4 L, vec2 p) { vec4 c = texture(uSrfC, vec3(p * L.yz, L.x)); return vec4(c.rgb * 4.0, c.a); }
  vec4 gN(vec4 L, vec2 p) { vec4 n = texture(uSrfN, vec3(p * L.yz, L.x)); return vec4(n.xy * 2.0 - 1.004, n.zw); }`;
// scenery-worker.js still imports this; nothing is painted at run time any more
export const makeDetailImages = () => [];

// ---------------------------------------------------------------- the terrain material
// o: { paint (painted colour map), splat (R dirt, G shore / water bed), surf: [ground kind, worn kind], pathColor,
//      rockColor, edge (how ragged the dirt edge is), gainA, gainB (how strong each tile shows), nrm, pathMix }
export function groundMaterial(o) {
  const mat = new THREE.MeshStandardMaterial({ map: o.paint, roughness: 0.95, metalness: 0 });
  const U = {
    ...groundUniforms, uSplat: { value: o.splat }, uLA: { value: layerOf(kindOf(o.surf[0])) }, uLB: { value: layerOf(kindOf(o.surf[1])) }, uLR: { value: layerOf('gnd_rock') }, uLD: { value: layerOf('_drift') },
    uPathCol: { value: new THREE.Color(o.pathColor) }, uRockCol: { value: new THREE.Color(o.rockColor || '#8a8478') },
    uGain: { value: new THREE.Vector4(o.gainA ?? 0.85, o.gainB ?? 0.8, o.nrm ?? 0.9, o.pathMix ?? 0.3) }, uEdge: { value: o.edge ?? 0.5 },
  };
  mat.userData.uniforms = U;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGPos; varying vec3 vGNrm;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vGPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vGNrm = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGPos; varying vec3 vGNrm;
      uniform sampler2D uSplat; uniform vec4 uLA, uLB, uLR, uLD, uGain; uniform vec3 uPathCol, uRockCol; uniform float uEdge; ${COMMON}
      vec4 gBump = vec4(0.0, 0.0, 0.95, 1.0); float gWet = 0.0;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 wp = vGPos.xz;
        vec3 sp = texture2D(uSplat, vMapUv).rgb;
        // two slow washes of tone, turned against each other, so neither ever reads as a repeat
        vec3 d1 = gC(uLD, wp).rgb, d2 = gC(uLD, vec2(wp.x * 0.27 - wp.y * 0.13, wp.x * 0.13 + wp.y * 0.27) + 3.1).rgb;
        vec4 cA = gC(uLA, wp), cB = gC(uLB, wp + 1.7), nA = gN(uLA, wp), nB = gN(uLB, wp + 1.7);
        // the worn edge wanders with the slow wash, and is cut by the ground itself: what stands high stays longest
        float wander = (d1.g - 1.0) * 1.7 + (d2.r - 1.0) * 1.1;
        float stand = (dot(cA.rgb, vec3(0.333)) - 0.9) * 0.34 - (nB.w - 0.8) * 0.3;
        float k = sp.r + (wander - stand) * uEdge * 1.15;
        float dirt = smoothstep(0.42, 0.56, k);
        vec3 base = diffuseColor.rgb;
        vec3 gA = base * 1.1 * mix(vec3(1.0), cA.rgb, uGain.x);
        vec3 gB = mix(base, uPathCol, uGain.w) * mix(vec3(1.0), cB.rgb, uGain.y);
        gA *= 1.0 - smoothstep(0.24, 0.44, k) * (1.0 - dirt) * 0.24;                        // the last tufts throw a little shade on the bare ground
        gB = mix(gB, gB * vec3(0.9, 0.93, 0.84), (1.0 - smoothstep(0.55, 0.95, k)));          // and the bare ground is duller where they still hold it
        vec3 col = mix(gA, gB, dirt) * mix(vec3(1.0), d1, 0.6) * mix(vec3(1.0), d2, 0.75);
        gWet = smoothstep(0.2, 0.85, sp.g + (d1.g - 1.0) * 0.2);
        col *= mix(vec3(1.0), vec3(0.66, 0.72, 0.75), gWet * 0.8);                               // wet ground by the water: darker, cooler, smoother
        gBump = mix(nA, nB, dirt); gBump.xy *= uGain.z;
        // steep ground is rock: laid in beds, mapped from the side so it never smears
        float rock = smoothstep(0.2, 0.4, 1.0 - clamp(vGNrm.y, 0.0, 1.0) + (nA.w - 0.8) * 0.12);
        if (rock > 0.001) {
          vec3 an = abs(vGNrm); float side = smoothstep(0.35, 0.65, an.x / max(1e-4, an.x + an.z));
          vec3 cR = mix(gC(uLR, vec2(vGPos.x, -vGPos.y)).rgb, gC(uLR, vec2(vGPos.z + 2.3, -vGPos.y)).rgb, side);
          col = mix(col, mix(uRockCol, base, 0.22) * cR * mix(vec3(1.0), d1, 0.7), rock); gBump.xy *= 1.0 - rock;
        }
        diffuseColor.rgb = col;
      }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(normal + mat3(viewMatrix) * vec3(gBump.x, 0.0, gBump.y));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(gBump.z, 0.42, gWet * 0.7);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= gBump.w; reflectedLight.indirectSpecular *= gBump.w;');
  };
  mat.customProgramCacheKey = () => 'aotd-ground4';
  return mat;
}

// ---------------------------------------------------------------- paving
// One material per kind, whatever town or road it lies in: what differs comes with the mesh (scenery-ground.js):
//   aPv (vec4)  a road: metres along it, metres across, half its width, 0
//               a disc: x, z from the middle, its radius, 1        a rectangle: x, z from the middle, half x, 2 + half z
//   aInk (vec4) the colour of the inlaid stones, and the pattern (0 none, 1 rings, 2 rings and spokes, 3 compass)
export const PAVE = {
  cobble: { tile: 'pave_cobble', color: '#94866e', ink: 1 }, pave: { tile: 'pave_flag', color: '#928977', ink: 1 },
  plank: { tile: 'pave_plank', color: '#94704a', ink: 0 }, asphalt: { tile: 'gnd_asphalt', color: '#5a5b60', ink: 0 },
};
// the weakest machines: the tile's colour and nothing else
export function paveSimple(mat, kind) {
  const D = PAVE[kind] || PAVE.cobble, U = { uSrfC: groundUniforms.uSrfC, uLP: { value: layerOf(D.tile) } };
  mat.color.set(D.color);
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPv; varying vec2 vPv;').replace('#include <project_vertex>', `#include <project_vertex>\n  vPv = ${kind === 'plank' ? 'aPv.w < 0.5 ? aPv.yx : aPv.xy' : '(modelMatrix * vec4(transformed, 1.0)).xz'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPv; uniform sampler2DArray uSrfC; uniform vec4 uLP;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= texture(uSrfC, vec3(vPv * uLP.yz, uLP.x)).rgb * 4.0;');
  };
  mat.customProgramCacheKey = () => 'aotd-pave-simple' + (kind === 'plank');
  return mat;
}
export function paveSurface(mat, kind) {
  const D = PAVE[kind] || PAVE.cobble, wood = kind === 'plank', tar = kind === 'asphalt';
  mat.color.set(D.color);
  const U = { ...groundUniforms, uLP: { value: layerOf(D.tile) }, uLK: { value: layerOf('pave_band') }, uLL: { value: layerOf('gnd_litter') }, uLS: { value: layerOf('gnd_soil') }, uLD: { value: layerOf('_drift') } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPv, aInk; varying vec3 vGPos; varying vec4 vPv, vInk;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vGPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vPv = aPv; vInk = aInk;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGPos; varying vec4 vPv, vInk; uniform vec4 uLP, uLK, uLL, uLS, uLD; ${COMMON}
      vec4 gBump = vec4(0.0, 0.0, 0.9, 1.0);`)
      .replace('#include <color_fragment>', `
      {
        vec2 wp = vGPos.xz, p = wp; mat2 turn = mat2(1.0);
        float kind = min(vPv.w, 2.0), edge = vColor.a, wear = 0.0, rad = length(vPv.xy), cut = 0.0;
        vec3 d1 = gC(uLD, wp + 4.0).rgb, d2 = gC(uLD, vec2(wp.x * 0.31 + wp.y * 0.19, wp.y * 0.31 - wp.x * 0.19)).rgb;
        ${wood ? `
        if (kind < 0.5) { p = vPv.yx; vec2 t = normalize(vec2(dFdx(vPv.y), dFdy(vPv.y)) + 1e-6); vec2 ax = normalize(vec2(dot(t, vec2(dFdx(wp.x), dFdy(wp.x))), dot(t, vec2(dFdx(wp.y), dFdy(wp.y)))) + 1e-6); turn = mat2(ax, vec2(-ax.y, ax.x)); }                    // a road's boards lie across it
        else if (kind < 1.5) { float n = 0.785398, a = atan(vPv.y, vPv.x), q = floor(a / n + 0.5) * n, c = cos(q), z = sin(q); turn = mat2(-z, c, -c, -z); p = vPv.xy * turn; p.x += q * 3.0; float off = abs(a - q); cut = smoothstep(0.045, 0.02, rad * sin(max(0.0, n * 0.5 - off))); }   // a round deck: eight fields of boards
        else p = vPv.xy;` : tar ? '' : `
        p += ${kind === 'pave' ? '0.05' : '0.16'} * sin(wp.yx * 0.61 + 1.0) + ${kind === 'pave' ? '0.012' : '0.05'} * sin(wp.yx * 1.9);                          // no mason lays a square to a ruler`}
        vec4 c = gC(uLP, p), n = gN(uLP, p);
        ${tar ? `float id = 0.5;
        { vec2 g = wp / 4.3, i = floor(g), h = fract(sin(vec2(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)))) * 43758.5453), e = abs(g - i - 0.3 - 0.4 * h) - (0.1 + 0.16 * h.yx); float m = max(e.x, e.y) * 4.3 + (c.g - 1.0) * 0.03, on = step(0.8, fract(h.x * 7.3 + h.y * 3.1)), pa = on * smoothstep(0.02, -0.02, m); c.rgb *= mix(vec3(1.0), vec3(0.72, 0.73, 0.76), pa) * (1.0 - on * 0.4 * smoothstep(0.05, 0.0, abs(m))); }      // squares of newer tar`: `
        // every stone has its number: a slow wave runs through them, so the same stone a tile further on has another tone
        float id = c.a, ph = sin(6.2832 * (id * 3.0 + d2.g * 1.7 + wp.x * 0.031)), ph2 = sin(6.2832 * (id * 7.0 + d1.g * 1.3 - wp.y * 0.027));
        c.rgb *= (1.0 + ph * ${wood ? '0.12' : '0.13'}) * (1.0 + vec3(0.05, 0.0, -0.06) * ph2);
        n.xy += vec2(ph, ph2) * ${wood ? '0.02' : '0.045'};`}
        n.xy = turn * n.xy;
        vec3 tone = vec3(1.0);
        ${D.ink ? `
        // inlay: courses of dressed setts bent into rings, borders and spokes, and a compass in the middle
        if (vInk.w > 0.5) {
          vec2 q = vPv.xy; vec2 kuv = vec2(-1.0); vec2 kx = vec2(1.0, 0.0); float R = vPv.z, W = 0.5;
          if (kind > 1.5) {                                                                      // a square's border runs along its sides
            vec2 h = vec2(vPv.z, vPv.w - 2.0), e = h - abs(q); R = min(h.x, h.y);
            float b = e.x < e.y ? e.x : e.y, at = b < 1.7 ? 1.15 : 2.6; if (abs(b - at) < W * 0.5) { kuv = vec2(e.x < e.y ? q.y : q.x, b - at + W * 0.5); kx = e.x < e.y ? vec2(0.0, 1.0) : vec2(1.0, 0.0); }
            R = min(R * 0.56, 9.0);
          }
          float outer = kind > 1.5 ? R : R - 0.9, mid = vInk.w > 2.5 ? outer * 0.66 : outer * 0.7, inr = max(1.7, outer * 0.3), an = atan(q.y, q.x);
          float at = rad > (outer + mid) * 0.5 ? outer : rad > (mid + inr) * 0.5 ? mid : inr;
          if (kuv.x < 0.0 && kuv.y < 0.0) {
            if (abs(rad - at) < W * 0.5) { float N = floor(6.2832 * at / 2.4 + 0.5); kuv = vec2(an / 6.2832 * N * 2.4, rad - at + W * 0.5); kx = vec2(-q.y, q.x) / rad; }
            else if (vInk.w > 1.5 && vInk.w < 2.5 && rad > inr && rad < outer) { float n8 = 0.785398, a = an - floor(an / n8 + 0.5) * n8, o = rad * sin(a); if (abs(o) < W * 0.5) { kuv = vec2(rad, o + W * 0.5); kx = q / rad; } }
          }
          vec3 pale = mix(vec3(1.0), vInk.rgb * 1.6, 0.35);
          if (rad < outer && rad > mid) tone = mix(vec3(1.0), pale, 0.4);
          if (rad < inr) tone = mix(vec3(1.0), vInk.rgb * 1.35, 0.6);
          if (vInk.w > 2.5 && rad < mid && rad > inr) {                                                       // the compass: eight points, each half light, half dark
            float n8 = 0.785398, a8 = floor(an / n8 + 0.5), a = an - a8 * n8, big = mod(a8, 2.0) < 0.5 ? 1.0 : 0.66, tip = (mid - 0.3) * big, w = 0.392699; vec2 v = rad * vec2(cos(a), abs(sin(a))), T = vec2(tip, 0.0), V = (mid * 0.3) * vec2(cos(w), sin(w)), dl = T - V;
            float sd = ((v.x - V.x) * dl.y - (v.y - V.y) * dl.x) / length(dl) * -1.0, inside = smoothstep(-0.012, 0.012, sd * 1.0);
            float line = max(smoothstep(0.045, 0.02, abs(sd)), smoothstep(0.03, 0.012, v.y) * inside) * step(rad, tip + 0.05);
            tone = mix(tone, a > 0.0 ? vec3(1.12) : mix(vec3(0.74), vInk.rgb * 0.7, 0.5), inside); cut = max(cut, line * 0.5);
          }
          if (kuv.y >= 0.0) { vec2 g = vec2(length(dFdx(wp)), length(dFdy(wp))); vec2 kv = kuv * uLK.yz, gx = vec2(g.x, 0.0) * uLK.y, gy = vec2(0.0, g.y) * uLK.y;
            vec4 kc = textureGrad(uSrfC, vec3(kv, uLK.x), gx, gy), kn = textureGrad(uSrfN, vec3(kv, uLK.x), gx, gy);
            c = vec4(kc.rgb * 4.0, kc.a); kn.xy = kn.xy * 2.0 - 1.004; n = vec4(mat2(kx, vec2(-kx.y, kx.x)) * kn.xy, kn.zw); tone = vInk.rgb * (1.0 + 0.14 * sin(kc.a * 40.0 + kuv.x)); cut = 0.0; }
        }` : ''}
        c.rgb *= mix(tone, tone * 0.25, cut);
        // feet and wheels: two lanes down a road, a wandering track over a square. Worn stone is paler and smoother
        float lane = kind < 0.5 ? smoothstep(0.42, 0.1, abs(abs(vPv.y) / vPv.z - 0.34)) : smoothstep(1.02, 1.3, d1.r * 0.6 + d2.r * 0.55);
        float rim = kind < 0.5 ? smoothstep(0.55, 1.05, abs(vPv.y) / vPv.z) : kind < 1.5 ? smoothstep(0.72, 1.02, rad / vPv.z) : smoothstep(3.0, 0.4, min(vPv.z - abs(vPv.x), vPv.w - 2.0 - abs(vPv.y)));
        wear = lane * (1.0 - rim * 0.7);
        c.rgb *= 1.0 + wear * ${tar ? '-0.12' : '0.1'}; n.z -= wear * 0.14;
        float open = smoothstep(0.5, 0.86, n.w), shut = 1.0 - open;
        vec3 col = diffuseColor.rgb * vColor.rgb * c.rgb * mix(vec3(1.0), d1, 0.75) * mix(vec3(1.0), d2, 0.75);
        ${tar ? '' : `
        // the joints: moss where it is quiet, damp in the low places
        float quiet = clamp(rim * 0.8 + (d2.b - 1.0) * 2.4 + (d1.g - 1.0) * 1.2 - wear * 0.5 + 0.1, 0.0, 1.0);
        float mossy = quiet * smoothstep(0.35 + 0.4 * (1.0 - quiet), 0.95, shut + quiet * 0.35 + (d1.g - 1.0));
        col = mix(col, vec3(0.115, 0.15, 0.05) * (0.75 + 0.5 * c.g), mossy * ${wood ? '0.55' : '0.8'});`}
        float damp = smoothstep(0.16, 0.42, (1.0 - d1.r) + (1.0 - d2.b) * 0.7 + shut * 0.12) * (1.0 - wear * 0.6);
        col *= mix(vec3(1.0), vec3(0.68, 0.72, 0.76), damp); n.z = mix(n.z, 0.45, damp * 0.75);
        // leaves and straw that blew in, thickest along the edges
        vec4 l = gC(uLL, wp + 2.0); float lit = l.a * smoothstep(${tar ? '0.72, 1.0' : '0.5, 0.8'}, rim * 0.45 + d2.g * 0.5 + (d1.b - 1.0) * 1.2);
        if (lit > 0.01) { vec4 ln = gN(uLL, wp + 2.0); col = mix(col, vec3(0.27, 0.16, 0.06) * l.rgb, lit); n = mix(n, ln, lit); }
        // the edge: stones go missing one by one and earth lies between the last of them; here and there one is gone further in
        float gone = edge + (id - 0.5) * 0.62 + (open - 0.6) * 0.34 + (d1.g - 1.0) * 0.6;
        ${tar || wood ? '' : `float hole = smoothstep(0.03, 0.02, id) * smoothstep(1.06, 1.17, d2.g) * smoothstep(0.55, 0.7, n.w);
        if (hole > 0.01) { vec3 so = gC(uLS, wp).rgb; col = mix(col, vec3(0.105, 0.07, 0.038) * so, hole); n = mix(n, vec4(0.0, 0.0, 0.95, 0.75), hole); }`}
        diffuseColor.rgb = col; diffuseColor.a *= smoothstep(0.4, 0.62, gone) * smoothstep(0.0, 0.08, edge);
        gBump = n;
      }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(normal + mat3(viewMatrix) * vec3(gBump.x, 0.0, gBump.y));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(gBump.z, 0.2, 1.0);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= gBump.w; reflectedLight.indirectSpecular *= gBump.w;');
  };
  mat.customProgramCacheKey = () => 'aotd-pave4' + kind;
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
