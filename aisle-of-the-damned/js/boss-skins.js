// Two skins no texture tile can do, for the bosses of the Root Cellar (tools/art/mon_bosses_cellar.py). A model names the
// material, js/models.js hands every loaded model to dressSkins, and anything else goes through untouched.
//   aotd_lint    dryer lint: matted fibres, stray threads, a loose fringe round the outline (two more skins, drawn from the same geometry)
//   aotd_foil    crumpled kitchen foil: flat facets, small ones from a tile drawn here once on top of the model's own, in three
//                tones (the bottom of a fold, its sides, its ridge). The vertex colour says how high in the fold a bit is. UV0 in
//                metres (u round the sheet, v from the waist to the rim); u < -4 is polished steel instead, with a room to mirror.
//   aotd_spud    the skin of an old russet potato: netting, pores, peeling, soil in the creases, green where the sun got in, all from
//                the rest position. UV0.x = 5: something growing on him that is not his skin.
//   aotd_jelly   glowing brine: lit from inside, bubbles and dill in it. UV0.x says what a vertex is: 0 her skin (with a window in
//                the belly, front and back), 1 the glow seen through it (shells turned inside out), 2 brine behind the seams of a
//                barrel, 3 a splash (UV0.y 0 its foot, clear, .. 1 the tips), 4 what floats inside her: the deeper in, the more brine is
//                over it, 6 what has run out on the floor (UV0.y 1 at its edge).
import * as THREE from 'three';

const time = { get value() { return performance.now() / 1000 % 3600; } };
const hash = (x, y, k) => { const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

// Foil that has been crushed and pulled flat again: a net of crooked triangles, each its own height at the corners, so each is one
// flat facet with an edge to the next; a finer net on top of a coarse one. rg the slope, b the edges (light on a ridge, dark in a fold).
let tile = null;
function creases() {
  if (tile) return tile;
  const N = 512, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  [[7, 5, 0.052], [17, 11, 0.016]].forEach(([nx, ny, amp], o) => {                                    // whole numbers of cells, so the tile repeats
    const pt = (i, j) => { const a = (i + nx) % nx, b = (j + ny) % ny; return [(i + 0.5 + 0.72 * (hash(a, b, o) - 0.5) + 0.35 * (j % 2)) / nx * N, (j + 0.5 + 0.72 * (hash(a, b, o + 7) - 0.5)) / ny * N, amp * (hash(a, b, o + 13) - 0.5) * 2]; };
    const tri = (A, B, C) => {
      const D = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (Math.abs(D) < 1e-6) return;
      for (let y = Math.floor(Math.min(A[1], B[1], C[1])); y <= Math.max(A[1], B[1], C[1]); y++) for (let x = Math.floor(Math.min(A[0], B[0], C[0])); x <= Math.max(A[0], B[0], C[0]); x++) {
        const u = ((x - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / D, v = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / D;
        if (u >= 0 && v >= 0 && u + v <= 1) lay[((y % N + N) % N) * N + (x % N + N) % N] = A[2] + u * (B[2] - A[2]) + v * (C[2] - A[2]);
      }
    };
    const lay = new Float32Array(N * N);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = pt(i, j), b = pt(i + 1, j), c = pt(i, j + 1), e = pt(i + 1, j + 1); if (hash(i, j, o + 21) < 0.5) { tri(a, b, e); tri(a, e, c); } else { tri(a, b, c); tri(b, e, c); } }
    for (let i = 0; i < N * N; i++) h[i] += lay[i];
  });
  const at = (x, y) => h[((y + N) % N) * N + (x + N) % N], c8 = t => Math.max(0, Math.min(255, Math.round(t * 255)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4, bend = (4 * at(x, y) - at(x + 2, y) - at(x - 2, y) - at(x, y + 2) - at(x, y - 2)) * N;
    d[o] = c8((at(x + 1, y) - at(x - 1, y)) * N / 2 * 0.45 + 0.5); d[o + 1] = c8((at(x, y + 1) - at(x, y - 1)) * N / 2 * 0.45 + 0.5); d[o + 2] = c8(bend * 0.16 + 0.5); d[o + 3] = 255;
  }
  tile = new THREE.DataTexture(d, N, N); tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.magFilter = THREE.LinearFilter; tile.minFilter = THREE.LinearMipmapLinearFilter; tile.generateMipmaps = true; tile.anisotropy = 4; tile.needsUpdate = true;
  return tile;
}

const NOISE = /* glsl */`
  float skH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float skN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(skH(i), skH(i + vec3(1, 0, 0)), f.x), mix(skH(i + vec3(0, 1, 0)), skH(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(skH(i + vec3(0, 0, 1)), skH(i + vec3(1, 0, 1)), f.x), mix(skH(i + vec3(0, 1, 1)), skH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
const VERT = ['varying vec2 vSk; varying vec3 vSkP; varying float vSkF;', `vSk = uv; vSkP = position; vSkF = 0.0;
  #ifdef USE_SKINNING
    vSkF = clamp((length((skinMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz) - 1.0) * 5.0, -0.5, 1.0);
  #endif`];

const LINT = /* glsl */`vec4 skLint(vec3 p, out vec3 w) {        // x a pale fibre, y the dark between them, z how matted, w a stray thread of colour w
    vec3 q = p + 0.05 * vec3(skN(p * 9.0), skN(p * 9.0 + 17.0), skN(p * 9.0 + 41.0)); float a = abs(skN(q * vec3(52.0, 30.0, 46.0)) - 0.5), b = abs(skN(q * vec3(34.0, 62.0, 38.0) + 23.0) - 0.5), c = skN(q * 26.0 + 7.0);
    float brk = smoothstep(0.42, 0.66, skN(p * vec3(21.0, 27.0, 19.0) + 71.0)), t = abs(skN(q * vec3(13.0, 11.0, 14.0) + 61.0) - 0.5); w = mix(vec3(0.75, 0.10, 0.08), vec3(0.06, 0.42, 0.44), step(0.5, skN(p * 5.0 + 3.0))); w = mix(w, vec3(0.85, 0.55, 0.10), step(0.62, skN(p * 5.0 + 29.0)));
    return vec4(max(smoothstep(0.10, 0.0, a), smoothstep(0.09, 0.0, b)) * brk, smoothstep(0.55, 0.2, c), 0.55 * skN(p * 6.5 + 13.0) + 0.27 * skN(p * 14.0) + 0.18 * skN(p * 31.0), smoothstep(0.022, 0.006, t) * smoothstep(0.70, 0.78, skN(p * 9.0 + 90.0)));      // short broken fibres over soft clumps; a whole loop reads as a vein
  }`;
const LINT_H = globalThis.matchMedia?.('(pointer: coarse)').matches ? [0.012] : [0.008, 0.019];      // how far out the loose fringe stands, metres
const SKINS = {
  aotd_foil: {
    uniforms: () => ({ uSkTile: { value: creases() } }),
    pars: NOISE + /* glsl */`uniform sampler2D uSkTile; float skLine = 0.0, skSteel = 0.0;
      vec3 skRoom(vec3 w) {                                    // a cellar out of focus: dim warm floor, soft pale vault, one lamp. Big quiet shapes, so a fold is one gradient
        float a = atan(w.z, w.x), e = 0.46 + 0.36 * smoothstep(-0.55, 0.85, w.y) + 0.30 * sin(a * 2.0 + 0.7) * smoothstep(1.0, 0.3, abs(w.y));
        e += 0.42 * smoothstep(0.55, 0.97, dot(w, normalize(vec3(-0.45, 0.62, 0.64)))) + 0.26 * smoothstep(0.60, 0.97, dot(w, normalize(vec3(0.1, 0.55, -0.83))));
        return mix(vec3(0.52, 0.40, 0.29), vec3(1.0, 0.985, 0.95), smoothstep(0.25, 0.95, e)) * e;
      }`,
    normal: /* glsl */`
      skSteel = step(vSk.x, -4.0);
      if (skSteel < 0.5) {
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), fl = cross(q0, q1); normal = normalize(fl) * (dot(fl, vViewPosition) < 0.0 ? -1.0 : 1.0);   // the sheet itself is facets too
        vec4 cr = texture2D(uSkTile, vSk / vec2(1.55, 2.0)); vec2 s = (cr.rg - 0.5) * 1.9; skLine = (cr.b - 0.5) * 2.0;
        vec3 a = cross(q1, normal), b = cross(normal, q0); vec2 s0 = dFdx(vSk), s1 = dFdy(vSk);
        vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float dt = max(dot(T, T), dot(B, B));
        if (dt > 0.0) normal = normalize(normal - (T * s.x + B * s.y) * inversesqrt(dt));
      }`,
    out: /* glsl */`
      vec3 skL = totalDiffuse / max(diffuseColor.rgb, vec3(0.02)); float skG = dot(skL, vec3(0.3, 0.55, 0.15)); skL = min(mix(vec3(skG), skL, 0.55) * 0.80 + 0.14, vec3(1.0));
      vec3 skV = -normalize(vViewPosition), skE = skRoom(inverseTransformDirection(reflect(skV, normal), viewMatrix));
      if (skSteel < 0.5) {
        float h = dot(vColor.rgb, vec3(0.34, 0.40, 0.26)), t = 0.92 * h + 0.42 * (skE.g - 0.62) + 0.02; vec3 burn = clamp(vColor.rgb / max(vColor.r, 0.02), 0.0, 1.0);
        skE = mix(vec3(0.050, 0.062, 0.095), vec3(0.290, 0.310, 0.350), smoothstep(0.20, 0.40, t)); skE = mix(skE, vec3(0.74, 0.75, 0.76), smoothstep(0.70, 0.84, t));
        skE *= 0.88 + 0.24 * clamp(t, 0.0, 1.0) + 0.45 * min(skLine, 0.0); skE += vec3(0.42) * smoothstep(0.25, 0.80, skLine) * smoothstep(0.15, 0.55, t);
        outgoingLight = skE * burn * skL * 1.22 + totalSpecular * 0.10;
      }
      else {
        float sc = smoothstep(0.80, 0.97, skN(vec3(dot(vSkP, vec3(17.0, 5.0, 9.0)), dot(vSkP, vec3(-70.0, 118.0, 30.0)), 3.0))) + smoothstep(0.84, 0.98, skN(vec3(dot(vSkP, vec3(90.0, 40.0, -66.0)), dot(vSkP, vec3(6.0, -12.0, 9.0)), 8.0)));
        skE = mix(skE, vec3(0.62, 0.61, 0.60), 0.25) * (0.80 + 0.30 * skN(vSkP * 9.0)) + vec3(0.30) * min(sc, 1.0) + vec3(0.22) * pow(1.0 - max(dot(normal, -skV), 0.0), 2.0);
      }
      if (skSteel > 0.5) outgoingLight = diffuseColor.rgb * skL * min(skE * 1.22, vec3(1.5)) + totalSpecular * 0.34 + totalEmissiveRadiance;`,
  },
  aotd_lint: {                                                 // dryer lint (the Dust Bunnies): matted fibres over soft lumps, no shine, and a loose fringe (LINT_FUZZ, a second skin)
    pars: NOISE + LINT,
    colour: /* glsl */`
      { vec3 w; vec4 k = skLint(vSkP, w); float far = smoothstep(0.004, 0.014, fwidth(vSkP.x) + fwidth(vSkP.y) + fwidth(vSkP.z));
        float ear = smoothstep(0.0, 0.05, min(vColor.r * 0.5, vColor.b) - vColor.g), fib = (1.0 - 0.7 * far) * (1.0 - 0.9 * ear);      // the pink of an ear is bare
        diffuseColor.rgb *= 0.66 + 0.68 * smoothstep(0.2, 0.8, k.z); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.30 + 0.035, 0.42 * k.x * fib); diffuseColor.rgb *= 1.0 - 0.22 * k.y * fib;
        diffuseColor.rgb = mix(diffuseColor.rgb, w, 0.80 * k.w * (1.0 - ear)); }`,
    rough: 'roughnessFactor = 1.0;',
    normal: /* glsl */`{ vec3 e = vec3(0.012, 0.0, 0.0), q = vSkP * 11.0; float h0 = skN(q); vec3 g = vec3(skN(q + vec3(0.2, 0, 0)) - h0, skN(q + vec3(0, 0.2, 0)) - h0, skN(q + vec3(0, 0, 0.2)) - h0); normal = normalize(normal - 1.1 * normalize(vec3(1e-4) + g) * length(g) * 1.6); }`,
    out: `{ float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 1.7); outgoingLight += (diffuseColor.rgb * 0.95 + 0.10) * rim * (0.7 + 0.5 * skN(vSkP * 24.0)) * (0.35 + dot(totalDiffuse, vec3(0.5))); }`,
  },
  aotd_spud: {
    pars: NOISE + /* glsl */`float skH1 = 0.0, skFl = 0.0, skPor = 0.0;
      float skNet(vec3 p) {                                    // russet netting: a mesh of fine raised corky lines, broken up
        float a = abs(skN(p * vec3(1.0, 0.45, 1.0)) - 0.5), b = abs(skN(p * vec3(0.7, 1.9, 0.7) + 31.0) - 0.5), c = abs(skN(p * vec3(2.3, 1.9, 2.3) + 57.0) - 0.5);
        return max(max(smoothstep(0.11, 0.0, a), 0.8 * smoothstep(0.11, 0.0, b)), 0.6 * smoothstep(0.13, 0.0, c));
      }
      vec2 skPore(vec3 p) {                                    // a lenticel: x the pale dot, y the dark ring it sits in
        vec3 i = floor(p), f = fract(p) - 0.5; float h = skH(i + 0.5); if (h > 0.55) return vec2(0.0);
        f -= (vec3(fract(h * 13.1), fract(h * 31.7), fract(h * 57.3)) - 0.5) * 0.5; float d = length(f * vec3(1.0, 1.7, 1.0)) / (0.10 + 0.13 * fract(h * 7.3)); return vec2(smoothstep(0.85, 0.45, d), smoothstep(1.7, 1.0, d));
      }`,
    colour: /* glsl */`
      if (vSk.x < 4.0) {
        float lum = dot(vColor.rgb, vec3(0.3, 0.55, 0.15)), peelC = smoothstep(0.40, 0.62, lum) * smoothstep(0.9, 1.6, vColor.r / max(vColor.b * 1.5, 0.02));       // where the paint says he is already peeled there is no skin to draw
        float net = skNet(vSkP * 23.0) * smoothstep(0.25, 0.70, skN(vSkP * 2.1 + 5.0) + 0.12); vec2 po = skPore(vSkP * 9.0);
        float fl = skN(vSkP * 2.5 + 91.0) + 0.20 * (skN(vSkP * 13.0) - 0.5); skFl = smoothstep(0.835, 0.862, fl); float curl = smoothstep(0.77, 0.835, fl) * (1.0 - skFl);
        net *= 1.0 - peelC; po *= 1.0 - peelC; skFl *= 1.0 - peelC;
        diffuseColor.rgb *= 0.80 + 0.42 * skN(vSkP * vec3(5.0, 3.0, 5.0) + 3.0);                                       // blotches
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.42, 1.36, 1.26) + vec3(0.030, 0.022, 0.012), 0.78 * net);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45, 0.8 * po.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.42, 0.20), 0.85 * po.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.38, 0.85 * curl); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.47, 0.20) * (0.80 + 0.35 * skN(vSkP * 21.0)), 0.92 * skFl);
        float soil = smoothstep(0.62, 0.30, skN(vSkP * 6.5 + 80.0) + 1.6 * lum + 0.10 * vSkP.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.030, 0.016) * (0.7 + 0.8 * skN(vSkP * 40.0)), 0.60 * soil);
        skH1 = 0.40 * net - 0.45 * po.y + 0.5 * po.x + 0.35 * curl - 0.35 * skFl + 0.45 * skN(vSkP * 17.0); skPor = 1.0;
      }`,
    rough: 'if (skPor > 0.5) roughnessFactor = clamp(mix(0.93, 0.58, smoothstep(0.30, 0.55, dot(vColor.rgb, vec3(0.3, 0.55, 0.15)))) - 0.18 * skFl, 0.3, 1.0); else roughnessFactor = 0.55;',
    normal: /* glsl */`
      if (skPor > 0.5) {
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), r1 = cross(q1, normal), r2 = cross(normal, q0); float dt = dot(q0, r1), px = length(q0) + length(q1); vec2 dh = vec2(dFdx(skH1), dFdy(skH1)) * 0.009 * smoothstep(0.024, 0.005, px);
        normal = normalize(abs(dt) * normal - sign(dt) * (dh.x * r1 + dh.y * r2));
      }`,
    out: 'outgoingLight -= 0.5 * totalSpecular;',
  },
  aotd_jelly: {
    uniforms: () => ({ uSkT: time }),
    pars: NOISE + /* glsl */`uniform float uSkT; const vec3 skBC = vec3(0.0, 2.40, 0.16), skBR = vec3(1.09, 0.72, 1.09);       // her belly (glTF axes)
      float skWindow(vec3 p, float g) {                        // the window, front and back: an oval whose edge the rolled lip follows. 1 inside, 0 outside, g how soft
        vec3 q = p - skBC; float az = atan(q.x, abs(q.z)); return smoothstep(1.0 + g, 1.0 - g, length(vec2(az / 1.02, (q.y - 0.07) / 0.39)));
      }
      vec4 skBits(vec3 p) {                                    // one bubble (or a frond of dill) to a cell: rgb what it adds, a how much it hides
        vec3 i = floor(p), f = fract(p) - 0.5; float h = skH(i + 0.5), r = 0.07 + 0.15 * fract(h * 7.3); f -= (vec3(fract(h * 13.1), fract(h * 31.7), fract(h * 57.3)) - 0.5) * (1.0 - 2.0 * r);
        if (h < 0.42) { float d = length(f) / r; return vec4(vec3(0.72, 0.85, 0.30) * (smoothstep(0.66, 0.9, d) * smoothstep(1.06, 0.94, d) * 0.22 + smoothstep(0.34, 0.1, length(f / r - vec3(-0.35, 0.45, 0.35)))), 0.0); }
        if (h > 0.80) { float a = h * 60.0, x = f.x * cos(a) + f.y * sin(a), y = -f.x * sin(a) + f.y * cos(a); return vec4(0.0, 0.0, 0.0, smoothstep(0.075, 0.03, abs(y + 0.05 * sin(x * 24.0)) + 0.25 * abs(f.z)) * smoothstep(0.34, 0.25, abs(x))); }
        return vec4(0.0);
      }`,
    colour: /* glsl */`if (vSk.x < 0.5) { float n = skN(vSkP * 3.1); diffuseColor.rgb *= 0.82 + 0.36 * n; }`,
    rough: 'roughnessFactor = vSk.x > 5.5 ? 0.10 : vSk.x > 3.5 ? 0.6 : vSk.x > 2.5 ? 0.12 : mix(0.09, 0.50, smoothstep(0.35, 0.75, skN(vSkP * vec3(4.6, 4.6, 2.2) + 7.0)));',
    out: /* glsl */`
      float skV = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), skBeat = 1.0 + 0.10 * sin(uSkT * 2.1) + 0.05 * sin(uSkT * 5.3 + 1.0) + max(vSkF, -0.5);
      vec3 skDeep = vec3(0.020, 0.060, 0.004), skMid = vec3(0.30, 0.42, 0.015), skCore = vec3(1.25, 0.98, 0.20);
      if (vSk.x > 5.5) {                                       // what has run out on the floor: deep and dark in the middle, thin at the edge, where the light gets through it
        float r = vSk.y + 0.05 * (skN(vSkP * 7.0) - 0.5), lt = dot(totalDiffuse / max(diffuseColor.rgb, vec3(0.05)), vec3(0.33));
        vec3 c = mix(vec3(0.030, 0.072, 0.008), vec3(0.150, 0.240, 0.018), smoothstep(0.78, 0.94, r) * 0.75 + 0.25 * skN(vSkP * 2.6)); c = mix(c, vec3(0.50, 0.62, 0.09), smoothstep(0.91, 0.965, r) * smoothstep(1.02, 0.975, r));
        vec4 b = skBits(vSkP * vec3(5.0, 1.0, 5.0)); outgoingLight = (c + b.rgb * 0.12) * (0.35 + 0.75 * min(lt, 1.3)) + min(totalSpecular * 0.45, vec3(0.5)); diffuseColor.a = mix(1.0, 0.35, smoothstep(0.975, 1.0, vSk.y));
      } else if (vSk.x > 3.5) {                                       // afloat in her: soft light, no shine, and brine between it and you
        float in_ = 1.0 - clamp(vSkF, 0.0, 1.0), e = length((vSkP - skBC) / skBR), dp = clamp((0.98 - e) / 0.55, 0.0, 1.0), low = smoothstep(2.34, 2.02, vSkP.y); vec3 lit = diffuseColor.rgb * (0.55 + 0.75 * skV);
        lit += skCore * 0.20 * pow(1.0 - skV, 2.5) * in_;                                                                    // the light behind comes round the edge
        lit = mix(lit, lit * vec3(0.50, 0.62, 0.24), in_ * dp); lit = mix(lit, skMid * 1.15 * skBeat, in_ * clamp(0.26 * dp + 0.50 * low, 0.0, 0.62));
        outgoingLight = mix(outgoingLight, lit, in_); diffuseColor.a = 1.0;
      } else if (vSk.x > 2.5) {                                // a splash: thin in the middle, thick and bright where it turns away from you
        float edge = pow(1.0 - skV, 1.5), v = vSk.y, lt = 0.45 + 0.60 * min(dot(totalDiffuse / max(diffuseColor.rgb, vec3(0.05)), vec3(0.33)), 1.3);
        vec3 c = mix(vec3(0.085, 0.165, 0.010), vec3(0.230, 0.340, 0.020), clamp(0.35 + 0.65 * v, 0.0, 1.0)); c = mix(c, vec3(0.52, 0.66, 0.10), clamp(0.75 * edge * v + 0.45 * smoothstep(0.80, 1.0, v) * edge, 0.0, 1.0));
        outgoingLight = c * lt + totalSpecular * 1.1;                                                                         // the same brine as the rest of her
        diffuseColor.a = smoothstep(0.02, 0.42, v) * clamp(0.50 + 0.38 * smoothstep(0.45, 0.95, v) + 0.35 * edge, 0.0, 0.96);
      } else if (vSk.x > 0.5) {                                // the light itself
        float k = vSk.x > 1.5 ? smoothstep(0.12, 0.95, skV) * (0.38 + 0.85 * smoothstep(0.2, 0.8, skN(vec3(vSkP.xz * 3.4, vSkP.y * 2.2 - uSkT * 0.35)))) * smoothstep(1.75, 0.85, vSkP.y) : pow(skV, 2.1) * (0.80 + 0.40 * skN(vec3(vSkP.xz * 2.0, vSkP.y * 2.0 - uSkT * 0.3))) * mix(0.55, 1.0, smoothstep(1.95, 2.45, vSkP.y));
        k = clamp(k, 0.0, 1.0); outgoingLight = mix(mix(skDeep, skMid, smoothstep(0.0, 0.42, k)), skCore, smoothstep(0.24, 0.85, k)) * skBeat;
        if (vSk.x < 1.5) { vec4 b = skBits(vSkP * vec3(3.4, 3.4, 3.4) - vec3(0.0, uSkT * 0.55, 0.0)); outgoingLight += b.rgb * 0.7; }                 // bubbles going up, far side
        diffuseColor.a = 1.0;
      } else {
        vec3 up = inverseTransformDirection(normal, viewMatrix); float win = skWindow(vSkP, 0.10) * step(0.78, length((vSkP - skBC) / skBR)) * step(length((vSkP - skBC) / skBR), 1.22), rim = skWindow(vSkP, 0.34);
        vec4 bits = skBits(vSkP * 4.3), rise = skBits(vSkP * vec3(5.2, 5.2, 5.2) - vec3(0.0, uSkT * 0.9, 0.0));
        float heart = smoothstep(1.35, 0.25, distance(vSkP, skBC));                               // how near the glowing belly this bit of her is
        outgoingLight = outgoingLight * (0.40 + 0.50 * smoothstep(-0.70, 0.75, up.y)) * (1.0 - 0.6 * bits.a) + bits.rgb * dot(totalDiffuse, vec3(0.4)) * skV;
        outgoingLight += vec3(0.62, 0.74, 0.07) * vColor.rgb * skBeat * (0.16 * heart + 0.02) * (0.35 + pow(skV, 2.0));
        outgoingLight += vec3(0.50, 0.68, 0.10) * pow(1.0 - skV, 3.0) * dot(totalDiffuse, vec3(0.40));            // light bends round the edge of her
        float dn = smoothstep(0.35, 0.62, inverseTransformDirection(normalize(vViewPosition), viewMatrix).y) * skWindow(vSkP, 0.50);          // from high up the glass is seen edge on: there it is clearer, or nobody would see the little ones
        float hz = smoothstep(2.40, 2.04, vSkP.y), aw = clamp(0.10 + 0.42 * hz * (0.6 + 0.6 * skN(vec3(vSkP.xz * 3.0, vSkP.y * 4.0 - uSkT * 0.12))) + 0.75 * pow(1.0 - skV, 1.5) + 0.55 * (1.0 - skWindow(vSkP, 0.42)) + 0.60 * smoothstep(2.78, 2.96, vSkP.y), 0.0, 0.97);
        vec3 glass = mix(mix(skMid * 0.95, skDeep * 1.6, clamp(pow(1.0 - skV, 1.2) + 0.75 * (1.0 - skWindow(vSkP, 0.42)) + 0.35 * smoothstep(2.78, 2.96, vSkP.y), 0.0, 1.0)), skCore * 0.62, 0.30 * hz * skV) * skBeat + totalSpecular * 0.9 + rise.rgb * 0.55 * skV; aw *= 1.0 - 0.72 * dn;
        outgoingLight = mix(outgoingLight, glass, win); diffuseColor.a = mix(1.0, clamp(aw + dot(rise.rgb, vec3(0.3)), 0.0, 1.0), win);
      }`,
  },
};
const after = (s, chunk, add) => add ? s.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`) : s;
const done = new WeakSet();
function lintFuzz(o, h, i) {            // the same skin a little further out, with most of it missing: only loose fibres, thickest where it turns away from you
  const m = o.material.clone(); m.name = 'aotd_lintfuzz'; m.side = THREE.FrontSide;
  m.onBeforeCompile = s => {
    s.vertexShader = after(after(after(s.vertexShader, 'common', VERT[0]), 'begin_vertex', `transformed += normal * ${h.toFixed(4)};`), 'skinning_vertex', VERT[1]);
    s.fragmentShader = after(after(s.fragmentShader, 'common', VERT[0] + NOISE + LINT), 'color_fragment', `
      { vec3 p = vSkP + 0.02 * vec3(skN(vSkP * 21.0), skN(vSkP * 21.0 + 9.0), skN(vSkP * 21.0 + 31.0)); float g = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), px = min(length(dFdx(vSkP)), length(dFdy(vSkP)));
        float n = 0.62 * skN(p * vec3(24.0, 24.0, 15.0) + ${(i * 3.7).toFixed(1)}) + 0.38 * skN(p * vec3(58.0, 58.0, 34.0) + 5.0);      // long soft tufts, not single hairs: a hair is thinner than a pixel and breaks into dashes
        if (n < ${(0.52 + 0.09 * i).toFixed(2)} + 0.55 * (1.0 - smoothstep(0.35, 0.92, g)) + smoothstep(0.004, 0.009, px) + 0.6 * smoothstep(0.075, 0.03, dot(vColor.rgb, vec3(0.3, 0.55, 0.15)))) discard;      // gone before a tuft is a pixel and a half wide
        diffuseColor.rgb *= ${(0.84 - 0.08 * i).toFixed(2)} * (0.8 + 0.4 * n); }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 1.0;');
  };
  m.customProgramCacheKey = () => 'lintfuzz' + i;
  const f = o.clone(); f.material = m; f.name = o.name + '_fuzz'; f.castShadow = false; f.receiveShadow = true; f.userData.noPortrait = false; if (o.isSkinnedMesh) f.bind(o.skeleton, o.bindMatrix); o.parent.add(f);
}

export function dressSkins(root) {
  const lint = []; root.traverse(o => { if (o.isMesh && o.material?.name === 'aotd_lint' && !done.has(o.material)) lint.push(o); }); for (const o of lint) LINT_H.forEach((h, i) => lintFuzz(o, h, i));
  root.traverse(o => {
    const m = o.isMesh && !Array.isArray(o.material) ? o.material : null, k = m && SKINS[m.name];
    if (!k || done.has(m) || !m.isMeshStandardMaterial ) return;
    done.add(m);
    if (m.transparent) { m.depthWrite = true; o.renderOrder = 3; }     // all of her but the window is solid, and she is drawn after the rings on the floor
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, k.uniforms?.() || {});
      s.vertexShader = after(after(s.vertexShader, 'common', VERT[0]), 'skinning_vertex', VERT[1]);
      let f = after(s.fragmentShader, 'common', VERT[0] + '\n' + k.pars);
      f = after(f, 'color_fragment', k.colour); f = after(f, 'roughnessmap_fragment', k.rough); f = after(f, 'normal_fragment_maps', k.normal);
      s.fragmentShader = f.replace('#include <opaque_fragment>', k.out + '\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'skin|' + m.name;
    m.needsUpdate = true;
  });
  return root;
}
