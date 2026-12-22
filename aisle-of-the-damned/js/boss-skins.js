// Two skins no texture tile can do, for the bosses of the Root Cellar (tools/art/mon_bosses_cellar.py). A model names the
// material, js/models.js hands every loaded model to dressSkins, and anything else goes through untouched.
//   aotd_foil    crumpled kitchen foil: creases from a tile drawn here once, and a room to mirror that is not there, lit by the
//                light that is. UV0 in metres (u round the sheet, v from the waist to the rim); u < -4 is polished steel instead.
//   aotd_jelly   glowing brine: lit from inside, bubbles and dill in it. UV0.x says what a vertex is: 0 her skin (COLOR_0's alpha
//                is the window), 1 the glow seen through it (shells turned inside out), 2 brine behind the seams of a barrel.
import * as THREE from 'three';

const time = { get value() { return performance.now() / 1000 % 3600; } };
const hash = (x, y, k) => { const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

// Foil that has been folded, crushed and pulled straight again, many times: each fold is a long, nearly straight line and tips the
// sheet one way before it and the other way after it. A fold fades out and comes back along its length. rg the slope, b the edges.
let tile = null;
function creases() {
  if (tile) return tile;
  const N = 256, h = new Float32Array(N * N), d = new Uint8Array(N * N * 4), T = Math.PI * 2, folds = [];
  for (let i = 0; i < 17; i++) {                                      // whole numbers of waves each way, so the tile repeats
    const k = i < 4 ? 1 + i % 2 : i < 10 ? 3 + i % 3 : 7 + (i * 3) % 6, m = Math.round((hash(i, 1, 0) - 0.5) * k * 1.9);
    folds.push([k, m, hash(i, 2, 0), (i < 4 ? 0.5 : i < 10 ? 0.62 : 0.5) / Math.hypot(k, m), 1 + Math.floor(hash(i, 3, 0) * 3), 1 + Math.floor(hash(i, 4, 0) * 3), hash(i, 5, 0) * T, 0.035 + 0.05 * hash(i, 6, 0)]);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let z = 0;
    for (const [k, m, ph, amp, a, b, c, w] of folds) {
      const p = u * k + v * m + ph + w * k * 0.5 * Math.sin(T * (v * a + u) + c), t = Math.abs((p - Math.floor(p)) * 2 - 1), g = Math.min(1, Math.max(0, 0.55 + 0.75 * Math.sin(T * (u * b - v * a) + c * 3)));
      z += amp * g * t;
    }
    h[y * N + x] = z;
  }
  const at = (x, y) => h[((y + N) % N) * N + (x + N) % N], c8 = t => Math.max(0, Math.min(255, Math.round(t * 255)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4, z = at(x, y), sx = (at(x + 1, y) - at(x - 1, y)) * N / 2, sy = (at(x, y + 1) - at(x, y - 1)) * N / 2, bend = (4 * z - at(x + 2, y) - at(x - 2, y) - at(x, y + 2) - at(x, y - 2)) * N / 14;
    d[o] = c8(sx * 0.13 + 0.5); d[o + 1] = c8(sy * 0.13 + 0.5); d[o + 2] = c8(bend * 0.5 + 0.5); d[o + 3] = 255;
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

const SKINS = {
  aotd_foil: {
    uniforms: () => ({ uSkTile: { value: creases() } }),
    pars: /* glsl */`uniform sampler2D uSkTile; float skLine = 0.0, skSteel = 0.0;
      vec3 skRoom(vec3 w) {                                    // a kitchen: dark counter, strip lights, a warm floor
        float a = atan(w.z, w.x), e = 0.24 + 0.34 * smoothstep(-0.35, 0.75, w.y);
        e += 0.62 * smoothstep(0.05, 0.30, w.y) * smoothstep(0.62, 0.34, w.y) * smoothstep(-0.15, 0.45, sin(a * 2.0 + 0.7));
        e += 1.05 * smoothstep(0.80, 0.93, dot(w, normalize(vec3(-0.45, 0.62, 0.64)))) + 0.8 * smoothstep(0.86, 0.95, dot(w, normalize(vec3(0.75, 0.40, 0.52)))) + 0.7 * smoothstep(0.80, 0.95, dot(w, normalize(vec3(0.1, 0.55, -0.83))));
        return vec3(1.0, 1.0, 1.02) * e + vec3(0.62, 0.34, 0.12) * smoothstep(-0.10, -0.75, w.y) * (0.45 + 0.3 * sin(a * 3.0));
      }`,
    normal: /* glsl */`
      skSteel = step(vSk.x, -4.0);
      if (skSteel < 0.5) {
        vec2 tc = vSk / vec2(1.6, 3.6); vec4 cr = texture2D(uSkTile, tc); vec2 s = (cr.rg - 0.5) * 2.3; skLine = (cr.b - 0.5) * 2.0;
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), a = cross(q1, normal), b = cross(normal, q0); vec2 s0 = dFdx(vSk), s1 = dFdy(vSk);
        vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float dt = max(dot(T, T), dot(B, B));
        if (dt > 0.0) normal = normalize(normal - (T * s.x + B * s.y) * inversesqrt(dt));
      }`,
    out: /* glsl */`
      vec3 skL = totalDiffuse / max(diffuseColor.rgb, vec3(0.02)); float skG = dot(skL, vec3(0.3, 0.55, 0.15)); skL = mix(vec3(skG), skL, 0.42) * 0.9 + 0.13;
      vec3 skW = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix), skE = skRoom(skW);
      if (skSteel < 0.5) skE = skE * (1.0 + 0.6 * min(skLine, 0.0)) + vec3(0.40, 0.42, 0.45) * max(skLine, 0.0);
      else skE = mix(skE, vec3(0.42, 0.44, 0.47), 0.35);
      outgoingLight = diffuseColor.rgb * skL * min(skE * 1.2, vec3(1.45)) + totalSpecular * 0.35 + totalEmissiveRadiance;`,
  },
  aotd_jelly: {
    uniforms: () => ({ uSkT: time }),
    pars: NOISE + /* glsl */`uniform float uSkT; vec3 skGlow = vec3(0.0); float skIn = 0.0;
      vec4 skBits(vec3 p) {                                    // one bubble (or a frond of dill) to a cell: rgb what it adds, a how much it hides
        vec3 i = floor(p), f = fract(p) - 0.5; float h = skH(i + 0.5), r = 0.07 + 0.15 * fract(h * 7.3); f -= (vec3(fract(h * 13.1), fract(h * 31.7), fract(h * 57.3)) - 0.5) * (1.0 - 2.0 * r);
        if (h < 0.42) { float d = length(f) / r; return vec4(vec3(0.72, 0.85, 0.30) * (smoothstep(0.66, 0.9, d) * smoothstep(1.06, 0.94, d) * 0.22 + smoothstep(0.34, 0.1, length(f / r - vec3(-0.35, 0.45, 0.35)))), 0.0); }
        if (h > 0.80) { float a = h * 60.0, x = f.x * cos(a) + f.y * sin(a), y = -f.x * sin(a) + f.y * cos(a); return vec4(0.0, 0.0, 0.0, smoothstep(0.075, 0.03, abs(y + 0.05 * sin(x * 24.0)) + 0.25 * abs(f.z)) * smoothstep(0.34, 0.25, abs(x))); }
        return vec4(0.0);
      }`,
    colour: /* glsl */`if (vSk.x < 0.5) { float n = skN(vSkP * 3.1); diffuseColor.rgb *= 0.82 + 0.36 * n; }`,
    rough: 'roughnessFactor = mix(0.07, 0.46, smoothstep(0.35, 0.75, skN(vSkP * vec3(4.6, 4.6, 2.2) + 7.0)));',
    out: /* glsl */`
      float skV = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), skBeat = 1.0 + 0.10 * sin(uSkT * 2.1) + 0.05 * sin(uSkT * 5.3 + 1.0) + vSkF;
      if (vSk.x > 0.5) {                                       // the light itself
        float k = vSk.x > 1.5 ? smoothstep(0.12, 0.95, skV) * (0.38 + 0.85 * smoothstep(0.2, 0.8, skN(vec3(vSkP.xz * 3.4, vSkP.y * 2.2 - uSkT * 0.35)))) * smoothstep(1.75, 0.85, vSkP.y) : pow(skV, 1.45) * (0.86 + 0.28 * skN(vec3(vSkP.xz * 2.0, vSkP.y * 2.0 - uSkT * 0.3)));
        outgoingLight = mix(vec3(0.09, 0.19, 0.008), vec3(0.98, 0.93, 0.16), clamp(k, 0.0, 1.0)) * (0.72 * skBeat);
        diffuseColor.a = 1.0;
      } else {
        vec3 up = inverseTransformDirection(normal, viewMatrix); vec4 bits = skBits(vSkP * 4.3);
        float heart = smoothstep(1.75, 0.25, distance(vSkP, vec3(0.0, 2.35, 0.0)));              // how near the glowing belly this bit of her is (glTF axes: y up)
        outgoingLight = outgoingLight * (0.44 + 0.60 * smoothstep(-0.70, 0.75, up.y)) * (1.0 - 0.6 * bits.a) + bits.rgb * dot(totalDiffuse, vec3(0.5)) * skV;
        outgoingLight += vec3(0.62, 0.80, 0.07) * vColor.rgb * skBeat * (0.20 * heart + 0.03) * (0.35 + pow(skV, 2.0));
        outgoingLight += vec3(0.50, 0.68, 0.10) * pow(1.0 - skV, 3.0) * dot(totalDiffuse, vec3(0.45));            // light bends round the edge of her
        diffuseColor.a = mix(1.0, diffuseColor.a, smoothstep(0.26, 0.66, skV));                      // seen aslant, brine is thick
      }`,
  },
};
const after = (s, chunk, add) => add ? s.replace(`#include <${chunk}>`, `#include <${chunk}>\n${add}`) : s;
const done = new WeakSet();

export function dressSkins(root) {
  root.traverse(o => {
    const m = o.isMesh && !Array.isArray(o.material) ? o.material : null, k = m && SKINS[m.name];
    if (!k || done.has(m) || !m.isMeshStandardMaterial || !o.geometry.attributes.uv) return;
    done.add(m);
    if (m.transparent) m.depthWrite = true;                 // all of her but the window is solid
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, k.uniforms());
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
