// Last Chair, everything the layout does not place: the mountain, the lift, and everything that moves.
//
//   mountain   the hill of js/shared/levels/last-chair.js carried on past the drawn ground (72 m) to a summit, with runs cut through the woods
//   corduroy   the groomer's ridges and a few ski tracks, combed into the ground snow's own shader (groomGround) and into the mountain's
//   lift       rope, wheels and chairs, going round for ever. Three chairs are taken
//   groomer    laps the left side of the course. A penguin is driving
//   racers     snowmen on skis. Every one of them finds the net. The boards keep the times, and the score
//   puffs      snow guns, chimneys and spray: quads moved by the graphics card, two draws
// Real lights: eight. Other lamps are pools painted on the snow and halos.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ATMO_FN, atmo } from '../render/sky-fog.js';
import { snowShade, snowKey } from '../render/surface-snow.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vn(x, y) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
const fbm = (x, y, n) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * vn(x, y); const t = x * 1.62 + y * 1.18; y = y * 1.62 - x * 1.18 + 7.3; x = t + 3.1; a *= 0.5; } return s; };
const ridged = (x, y, n) => { let s = 0, a = 0.55, w = 1; for (let i = 0; i < n; i++) { let r = 1 - Math.abs(vn(x, y) * 2 - 1); r *= r; s += a * r * w; w = Math.min(1, r * 1.7); const t = x * 1.62 + y * 1.18; y = y * 1.62 - x * 1.18 + 11.7; x = t + 5.3; a *= 0.5; } return s; };

const EDGE = 72;                                          // render/snow.js draws the ground up to here
const TOP = 232;                                          // the lift ends here, on the shoulder
const HIGH_TOWERS = [104, 138, 172, 204];                 // the layout has the lower ones
// Runs through the woods above the course: middle line and half width, by x.
const RUNS = [[x => 15 * Math.sin((x - 80) / 40) + (x - 80) * 0.10, x => mix(14, 9, smooth(74, 120, x))], [x => -(x - 80) * 0.52 - 9 * Math.sin((x - 80) / 33), x => mix(12, 6.5, smooth(76, 120, x))]];

// Ridges a groomer leaves: run = metres across the run. Returns the slope across it; tone = every second pass lies the other way.
const GROOM = /* glsl */`
  float lcGroom(float run, float on, float px, out float tone) {
    float f = 1.0 - smoothstep(0.07, 0.36, px / 0.24), q = run / 4.3, k = floor(q); q = (q - k - 0.5) * 4.3; float e = abs(q) - 2.02;
    tone = on * (0.12 + 0.34 * mod(k, 2.0)) * (1.0 - smoothstep(0.6, 2.4, px));
    float seam = -sign(q) * e / 0.09 * exp(-e * e / 0.0081) * (1.0 - smoothstep(0.08, 0.35, px));
    return on * (0.22 * f * sin(run * 26.18) + 0.5 * seam); }
  float lcTracks(vec2 p, float px) {
    float s = 0.0; for (int i = 0; i < 4; i++) { float k = float(i), c = -9.5 + 5.7 * k + (2.2 + 0.5 * k) * sin(p.x * (0.20 + 0.035 * k) + k * 2.1); float d = p.y - c; s += d / 0.13 * exp(-d * d / 0.034); }
    return s * 0.42 * (1.0 - smoothstep(0.15, 0.5, px)); }`;

export async function build(engine, level, kit) {
  const { THREE, app } = kit, { Vector3, Vector4, Matrix4, Quaternion, Euler, Color } = THREE;
  const rand = kit.rng ? kit.rng(level.seed) : Math.random, detail = engine.preset?.level ?? 2, stage = app?.stage;
  const group = new THREE.Group(); group.name = 'last-chair';
  const snow = stage?.snow, sky = stage?.sky, ground = level.height, hill = level.hill, lift = level.lift, course = level.course;
  const top = (x, z) => (Math.hypot(x, z) < EDGE - 2 && snow?.heightAt ? snow.heightAt(x, z) : land(x, z));
  const clock = { value: 0 }, storm = { value: 0 }, own = [];
  const m4 = new Matrix4(), m4b = new Matrix4(), q4 = new Quaternion(), q5 = new Quaternion(), e3 = new Euler(), v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
  const at = (x, y, z, ry = 0, s = 1) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(Y, ry), new Vector3(s, s, s));

  // ---------------------------------------------------------------- building with code: parts by material name, merged, then dressed
  const G = {
    box: (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z),
    cyl: (r0, r1, h, n = 10, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z),
    ball: (r, x = 0, y = 0, z = 0, sy = 1, n = 12) => new THREE.SphereGeometry(r, n, Math.max(6, n >> 1)).scale(1, sy, 1).translate(x, y, z),
    // a soft cap of snow on something w wide and d deep
    cap: (w, d, h, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d, 6, 2, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { const u = Math.abs(p.getX(i)) / (w / 2), v = Math.abs(p.getZ(i)) / (d / 2), k = 1 - 0.55 * u ** 6 - 0.6 * v ** 3; p.setY(i, h * (k - 0.5) + Math.sin(p.getX(i) * 5 + y) * h * 0.09); } g.computeVertexNormals(); return g.translate(x, y + h / 2, z); },
  };
  function soup() {
    const by = new Map();
    const o = {
      add(mat, geo, hex = 0xffffff, m = null, shade = 0, tall = 3) {       // shade: how dark the foot gets, over `tall` metres
        const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new Color(hex), arr = new Float32Array(n * 3), p = g.attributes.position;
        for (let i = 0; i < n; i++) { const k = 1 - shade * (1 - clamp(p.getY(i) / tall, 0, 1)); arr[i * 3] = c.r * k; arr[i * 3 + 1] = c.g * k; arr[i * 3 + 2] = c.b * k; }
        g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); if (m) g.applyMatrix4(m);
        (by.get(mat) || by.set(mat, []).get(mat)).push(g); return o;
      },
      done(name, { cast = false, receive = true } = {}) {
        const g = new THREE.Group(); g.name = name;
        for (const [mat, list] of by) {
          const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }); material.name = mat;
          const mesh = new THREE.Mesh(mergeGeometries(list), material); mesh.name = name + ':' + mat; const glow = mat.startsWith('glow');
          mesh.castShadow = cast && !glow; mesh.receiveShadow = receive && !glow; g.add(mesh); for (const x of list) x.dispose();
        }
        kit.dress?.(g); return g;
      },
    };
    return o;
  }
  const yard = soup();                                    // all that stands still in code goes in here: one draw call per material
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, engine.preset?.anisotropy ?? 4); return { c, g, t }; };
  try { await document.fonts?.load?.('48px "Snowbody Stencil"', 'LAST CHAIR 0123'); } catch { }
  const fit = (g, text, x, y, px, wide) => { const f = p => `${p}px "Snowbody Stencil", "Arial Black", sans-serif`; g.font = f(px); const w = g.measureText(text).width; if (w > wide) g.font = f(px * wide / w); g.fillText(text, x, y); };

  // ---------------------------------------------------------------- the mountain
  const farAt = (x, z) => sky?.far?.at?.(x, z) ?? -2.2;
  const PEAKS = [[322, -86, 84, 60], [352, 62, 70, 74], [300, -190, 52, 66], [338, 190, 40, 70]];        // x, z, height over the shoulder, breadth
  function land(x, z) {
    const r = Math.hypot(x, z), t = smooth(EDGE - 2, 128, r), base = ground(x, z); if (t <= 0) return base;
    const far = farAt(x, z), h = hill(x, z); let up = h;
    if (x > 60) {
      const rough = smooth(130, 260, r), open = 1 - smooth(6, 30, Math.min(Math.abs(z), ...RUNS.map(([c, w]) => Math.abs(z - c(x)) - w(x) + 6))) * 0.9;
      up += h * 0.018 * (1 - open) * (fbm(x * 0.05, z * 0.05, 3) - 0.45) * 12 * smooth(EDGE, 100, r) * 0.6;
      let peak = 0; for (const [px, pz, ph, b] of PEAKS) { const d = Math.hypot((x - px) * 1.15, z - pz) / b; peak = Math.max(peak, ph * Math.exp(-d * d * 0.9) * (0.62 + 0.62 * ridged(x * 0.012 + 3, z * 0.012, 4))); }
      up += peak * smooth(228, 290, x) + rough * smooth(236, 300, x) * 26 * (ridged(x * 0.016, z * 0.016 + 9, 5) - 0.35);
      up *= 1 - smooth(345, 430, r);
    }
    const k = clamp(h / 14, 0, 1);
    return Math.max(mix(base, up + far * (1 - 0.9 * k), t), far + 0.25 + 0.004 * r * t);
  }
  const forest = (x, z) => {                              // 0..1, how thick the wood is
    if (Math.abs(z) < 8.5 && x > 0) return 0;
    let gap = 99; if (x > 74) for (const [c, w] of RUNS) gap = Math.min(gap, Math.abs(z - c(x)) - w(x)); else if (x > 17) gap = Math.abs(z) - 16.5;
    return smooth(0, 5, gap) * smooth(0.36, 0.56, fbm(x * 0.021 + 11, z * 0.021 + 4, 3) + (x > 60 ? 0.10 : 0)) * (1 - smooth(92, 112, land(x, z)));
  };
  let mountain;
  {
    const segs = [120, 168, 224, 264][detail], rows = [26, 34, 46, 54][detail], A = [], D = [], I = [], rad = []; rad.push(EDGE - 3.5); for (let j = 1; j < rows; j++) rad.push((EDGE + 0.6) * Math.pow(436 / (EDGE + 0.6), (j - 1) / (rows - 2)));
    // more columns where the mountain is
    const ang = i => { const t = i / segs * 2 - 1; return PI / 2 + PI * (0.55 * t + 0.45 * t ** 3); }, H = new Float32Array((segs + 1) * rows);
    for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i <= segs; i++, k++) {
      const a = ang(i % segs === 0 ? 0 : i), r = rad[j], x = Math.sin(a) * r, z = Math.cos(a) * r, sink = j === 0 ? -0.55 : j === rows - 1 ? -7 : j === 1 ? 0.02 : 0.04;
      H[k] = land(x, z); A.push(x, H[k] + sink, z);
    }
    const [lx, ly, lz] = sky?.sunDir?.toArray?.() || [-0.87, 0.36, 0.35], ll = Math.hypot(lx, lz);
    for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i <= segs; i++, k++) {
      const x = A[k * 3], y = H[k], z = A[k * 3 + 2]; let lit = 1, on = 0, run = z;
      if (x > 60) { for (let d = 9, n = 0; n < 7; n++, d *= 1.5) lit = Math.min(lit, 1 - (land(x + lx / ll * d, z + lz / ll * d) - y - d * ly / ll) / (3 + d * 0.07));
        for (const [c, w] of RUNS) { const g = smooth(w(x) + 1.5, w(x) - 1, Math.abs(z - c(x))) * smooth(238, 215, x); if (g > on) { on = g; run = z - (x > 80 ? c(x) : 0); } } }
      D.push(on, run, forest(x, z), clamp(lit, 0, 1));
      if (j < rows - 1 && i < segs) { const b = k + segs + 1; I.push(k, b, k + 1, k + 1, b, b + 1); }
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(A, 3)).setAttribute('aData', new THREE.Float32BufferAttribute(D, 4)); g.setIndex(I); g.computeVertexNormals();
    // the angle runs the other way round from what three expects when it goes up: check one face and turn them all if needed
    if (g.attributes.normal.getY((segs + 1) * 3 + 5) < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.setIndex(I); g.computeVertexNormals(); }
    const n = g.attributes.normal; for (let j = 0; j < rows; j++) { const a = j * (segs + 1), b = a + segs; v1.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, ...v1.toArray()); n.setXYZ(b, ...v1.toArray()); }
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), noise = sky?.dome?.noise || null; mat.name = 'mountain';
    mat.defines = { ...(noise ? { LC_NOISE: 1 } : {}) };
    mat.onBeforeCompile = s => {
      if (noise) s.uniforms.uLcN = { value: noise };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aData; varying vec4 vLcD; varying vec3 vLcP, vLcNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLcD = aData; vLcP = position; vLcNo = normal;');
      snowShade(s, { pos: 'vLcP', amount: 'lcSnow', packed: 'lcPack', hollow: 'lcOpen' });
      const add = (chunk, code) => { s.fragmentShader = s.fragmentShader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`); };
      add('common', `varying vec4 vLcD; varying vec3 vLcP, vLcNo; float lcSnow = 1.0, lcPack = 0.0, lcOpen = 1.0; vec3 lcLean = vec3(0.0);
        #ifdef LC_NOISE
          uniform highp sampler3D uLcN;
        #endif
        ${GROOM}`);
      add('color_fragment', /* glsl */`{
        float far = length(vLcP - cameraPosition), px = fwidth(vLcD.y), tone; vec3 N = normalize(vLcNo); vec4 a = vec4(.5), b = vec4(.5), c = vec4(.5);
        #ifdef LC_NOISE
          a = texture(uLcN, vLcP * .0052); b = texture(uLcN, vLcP * .021); c = texture(uLcN, vLcP * .09);
        #endif
        float on = smoothstep(.35, .65, vLcD.x + (b.g - .5) * .5), wild = 1. - on, wood = vLcD.z;
        lcLean = (vec3(a.g, .5, a.b) - .5) * .7 * wild * smoothstep(90., 200., far) + (vec3(b.g, .5, b.b) - .5) * .75 * wild + (vec3(c.g, .5, c.b) - .5) * .5 * wild;
        lcLean.z -= lcGroom(vLcD.y, on, px, tone) + 1.8 * lcTracks(vLcP.xz, fwidth(vLcP.z)) * on * step(vLcP.x, 80.);
        vec3 M = normalize(N + lcLean); float rock = smoothstep(.66, .50, M.y + (b.r - .5) * .30 + (a.r - .5) * .22) * wild * smoothstep(60., 84., vLcP.y + b.g * 20.);
        // between the trunks the ground is dark: needles, shade and blue hollows
        float under = smoothstep(.30, .75, wood + (c.g - .5) * .7); lcOpen = 1. - .55 * under; lcPack = max(tone, under * .4);
        diffuseColor.rgb = mix(vec3(.34, .29, .32) * (.5 + .9 * b.r) * (.75 + .5 * c.r), vec3(.16, .19, .25), under * .8 * (1. - rock)); lcSnow = 1. - max(rock * .95, under * .42);
      }`);
      add('normal_fragment_maps', 'normal = normalize(normal + (viewMatrix * vec4(lcLean, 0.0)).xyz);');
      add('lights_fragment_end', '{ float s = smoothstep(.1, .7, vLcD.w) * mix(1., lcOpen, .6); reflectedLight.directDiffuse *= s; reflectedLight.directSpecular *= s; }');
    };
    mat.customProgramCacheKey = () => 'last-chair-mountain' + snowKey; own.push(mat);
    mountain = new THREE.Mesh(g, mat); mountain.name = 'mountain'; mountain.matrixAutoUpdate = false; mountain.castShadow = mountain.receiveShadow = false; mountain.renderOrder = 3; group.add(mountain);
  }

  // The ridges on the ground itself. render/snow.js makes a new material when the quality changes, so this looks again every frame.
  let combed = null;
  function groomGround() {
    const m = snow?.mesh?.material; if (!m || m === combed) return; combed = m;
    const was = m.onBeforeCompile, key = m.customProgramCacheKey;
    m.onBeforeCompile = function (s, r) {
      was.call(this, s, r); const f = s.fragmentShader, a = 'void snLook() {', b = 'snSlHard = S.rg * 0.6;'; if (!f.includes(a) || !f.includes(b)) return;      // snow.js has changed: plain snow will do
      s.fragmentShader = f.replace(a, GROOM + '\n' + a).replace(b, b + /* glsl */`
        { vec2 g = vSn.xz; float ax = abs(g.x), az = abs(g.y), wob = (g2.b - .5) * 1.6, tone;
          float on = g.x < 17.2 ? smoothstep(16.4, 15.2, ax + wob) * smoothstep(20.6, 19.9, az) : smoothstep(15.2, 13.8, az + wob);
          on *= 1. - hard; float open = on * (1. - press) * (1. - .8 * powder) * smoothstep(.10, .045, S.b);
          float px = fwidth(g.y); vec2 lean = vec2(0., lcGroom(g.y, open, px, tone)); if (g.x > 18.2) lean.y += lcTracks(g, px) * on * 1.8; snSl = mix(snSl, snSl - vec2(rp.r - .5, 0.) * .5, open * .5) + lean; snPk = max(snPk, tone * (1. - powder)); }`);
    };
    m.customProgramCacheKey = () => key.call(m) + '|last-chair'; m.needsUpdate = true;
  }
  groomGround();

  // ---------------------------------------------------------------- the still models, and the woods
  const still = level.backdrop.map(p => (!detail && /^pine_/.test(p.m) ? { ...p, m: 'pine_far', s: p.s * (p.m === 'pine_c' ? 0.55 : 1.1) } : p));
  const batches = kit.batch(still).then(g => { g.name = 'backdrop'; group.add(g); });
  {
    const busy = level.backdrop.map(p => [p.x, p.z, /lodge/.test(p.m) ? 15 : /patrol/.test(p.m) ? 9.5 : /pine/.test(p.m) ? 3.2 : 4.5]), want = [230, 420, 680, 860][detail], parts = [[], [], []];                 // the hill, and either side of the valley
    busy.push([21.5, -9.8, 6], [21.5, 9.8, 6]);
    for (let i = 0, tries = 0; i < want && tries < 24000; tries++) {
      const up = i < want * 0.62; let x, z;
      if (up) { x = 24 + 214 * Math.pow(rand(), 0.8); z = (rand() * 2 - 1) * (34 + x * 0.62); if (x < 40 && Math.abs(z) < 30) continue; }
      else { const a = rand() * TAU, r = 36 + 72 * Math.pow(rand(), 0.8); x = Math.sin(a) * r; z = Math.cos(a) * r; if (x > 30 || Math.abs(x) < 20 && Math.abs(z) < 34 || x < -20 && Math.abs(z) < 7 + r * 0.13) continue; }      // the west stays open: that is where the sun is
      const thick = up ? forest(x, z) : smooth(0.38, 0.55, fbm(x * 0.03 + 5, z * 0.03, 3) + 0.06); if (rand() > thick) continue;
      let ok = true; for (const b of busy) if ((b[0] - x) ** 2 + (b[1] - z) ** 2 < b[2] ** 2) { ok = false; break; } if (!ok) continue;
      busy.push([x, z, up && x > 90 ? 2.1 : 2.7]); i++;
      parts[up ? 0 : z < 0 ? 1 : 2].push({ x, y: land(x, z) - 0.35, z, ry: rand() * TAU, s: (0.85 + rand() * 0.7) * (up ? 1 - 0.35 * smooth(60, 100, land(x, z)) : 1) });
    }
    // Woods of the far country too: the sky's own trees are made for a hundred metres and more, and here you see them from closer. Its mesh goes with the sky.
    for (const o of sky?.far?.group?.children || []) if (o.geometry?.attributes?.form && o.geometry.attributes.at) o.visible = false;
    const more = [260, 480, 760, 960][detail];
    for (let i = 0, tries = 0; i < more && tries < 20000; tries++) {
      const a = rand() * TAU, r = 84 + 230 * Math.pow(rand(), 1.35), x = Math.sin(a) * r, z = Math.cos(a) * r; if (x > 40 && Math.abs(z) < 40 + x * 0.6 || vn(x * 0.022 + 9, z * 0.022) < 0.40 + 0.25 * rand()) continue;
      parts[z < 0 ? 1 : 2].push({ x, y: land(x, z) - 0.5, z, ry: rand() * TAU, s: 1 + rand() * 0.8 }); i++;
    }
    for (const list of parts) if (list.length) { const g = kit.instanced('pine_far', list, { cast: false }); g.name = 'woods'; group.add(g); }
  }

  // ---------------------------------------------------------------- the lift
  const WX = lift.wheel.x, R = lift.wheel.r, topY = land(TOP, 0) + 5.4, path = [];      // up on +z, back on -z
  const near = kit.loadProp(lift.wheel.m).then(o => { o.position.set(WX, lift.wheel.y, 0); group.add(o); return o; }), wheels = [];
  near.then(o => { o.traverse(m => { if (m.isMesh) m.castShadow = detail > 0; }); wheels.push(o); });
  {
    const posts = [...lift.rope, ...HIGH_TOWERS.map(x => ({ x, y: land(x, 0) + 6.95 })), { x: TOP, y: topY }], line = [];
    for (let i = 0; i + 1 < posts.length; i++) { const a = posts[i], b = posts[i + 1], L = b.x - a.x, n = Math.max(6, Math.round(L / 3)), sag = i ? L * L * 0.00055 : 0.05; for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n; line.push([mix(a.x, b.x, t), mix(a.y, b.y, t) - sag * 4 * t * (1 - t)]); } }
    for (const [x, y] of line) path.push([x, y, R]);
    for (let i = 1; i < 12; i++) { const a = i / 12 * PI; path.push([TOP + Math.sin(a) * R, topY, Math.cos(a) * R]); }
    for (const [x, y] of line.slice().reverse()) path.push([x, y, -R]);
    for (let i = 1; i < 16; i++) { const a = i / 16 * PI; path.push([WX - Math.sin(a) * R, lift.wheel.y, -Math.cos(a) * R]); }
    path.push(path[0]);
    // the rope: a thin pipe where you can see that it is one, a line further up
    const P = [], N = [], I = [], L = []; const at4 = (p, d, r) => { const s = v1.set(d[2], 0, -d[0]).normalize(); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, c = Math.cos(a), t = Math.sin(a); P.push(p[0] + s.x * c * r, p[1] + t * r, p[2] + s.z * c * r); N.push(s.x * c, t, s.z * c); } };
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i], b = path[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      if (Math.max(a[0], b[0]) < 100) { const k = P.length / 3; at4(a, d, 0.027); at4(b, d, 0.027); for (let j = 0; j < 5; j++) { const u = k + j, w = k + (j + 1) % 5; I.push(u, w, u + 5, w, w + 5, u + 5); } } else L.push(...a, ...b);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    const rope = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3a3a44, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide })); rope.name = 'rope'; rope.castShadow = detail > 1; group.add(rope);
    const thin = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(L, 3)), new THREE.LineBasicMaterial({ color: 0x34323e, transparent: true, opacity: 0.55 })); thin.name = 'rope far'; group.add(thin);
    // towers higher up, and the station at the end
    for (const x of HIGH_TOWERS) { const m = at(x, land(x, 0), 0), y = 6.9; yard.add('srfw_paint', G.cyl(0.42, 0.28, y + 0.6, 8, 0, -0.6), 0x8f98a4, m).add('srfw_paint', G.box(0.45, 0.4, 5, 0, y - 0.3), 0x9aa3ae, m).add('srfw_snow', G.cap(0.6, 5.1, 0.3, 0, y - 0.1), 0xffffff, m).add('srfw_paint', G.cyl(0.62, 0.62, 2, 10, 0, -0.1), 0xd8742c, m); }
    const m = at(TOP + 1, land(TOP, 0), 0), C = 0xa82a22;
    yard.add('srfw_paint', G.box(1.6, 6, 1.6, -1, 2.4), C, m, 0.4).add('srfw_paint', G.cyl(2.3, 2.3, 0.4, 20, -1, 5.2), 0x7e2019, m).add('srfw_paint', G.box(4, 1.3, 3.2, -0.6, 6.4), C, m).add('srfw_snow', G.cap(4.5, 3.7, 0.7, -0.6, 7), 0xffffff, m)
      .add('srfw_paint', G.box(9, 4.2, 6.4, 7, 1.6), 0x6a4632, m, 0.3).add('srfw_snow', G.cap(10.4, 7.8, 1.5, 7, 3.6), 0xffffff, m).add('glow_ffb35c', G.box(0.1, 1.3, 3.6, 2.45, 2.1), 0xffffff, m);
  }
  const mark = [0]; for (let i = 1; i < path.length; i++) mark.push(mark[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]));
  const LOOP = mark[mark.length - 1], CHAIRS = Math.round(LOOP / lift.spacing), GAP = LOOP / CHAIRS;
  function along(s, out) {                                // place on the rope, and which way it goes there
    s = ((s % LOOP) + LOOP) % LOOP; let a = 0, b = mark.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (mark[m] <= s) a = m; else b = m; }
    const p = path[a], q = path[b], t = (s - mark[a]) / (mark[b] - mark[a]); out.set(mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)); return Math.atan2(q[0] - p[0], q[2] - p[2]);
  }
  const NEAR = 30, full = [44, 72, 96, 96][detail]; let chairs = [], small;
  const chairsReady = kit.instanced(lift.chair, Array.from({ length: NEAR }, () => ({ x: 0, y: -50, z: 0 }))).ready.then(g => {
    // Dressed materials take their stains from where a copy stands; these move, so the stains would crawl over them.
    for (const m of g.children) { const c = m.material.clone(), was = c.onBeforeCompile; c.onBeforeCompile = function (s, r) { was.call(this, s, r); s.vertexShader = s.vertexShader.replace('so = instanceMatrix[3].xyz;', ''); }; const key = c.customProgramCacheKey; c.customProgramCacheKey = () => key.call(c) + '|rides'; own.push(c); m.material = c; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = true; }
    g.name = 'chairs'; group.add(g); chairs = g.children;
  });
  {
    const S = soup(); S.add('x', G.box(0.07, 2.1, 0.07, 0, -1.05, -0.1), 0x5a6068).add('x', G.box(1.5, 0.1, 0.5, 0, -1.8, 0.1), 0x9a6238).add('x', G.box(1.5, 0.55, 0.08, 0, -1.45, -0.28), 0x9a6238).add('x', G.box(1.45, 0.14, 0.2, 0, -1.13, -0.28), 0xf0f4fa).add('x', G.box(1.6, 0.05, 0.05, 0, -0.9, 0), 0x5a6068);
    const g = S.done('far chairs', { receive: false }), m = g.children[0]; small = new THREE.InstancedMesh(m.geometry, m.material, CHAIRS); small.name = 'chairs far'; small.frustumCulled = false; small.castShadow = false; small.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(small);
  }
  // Three chairs are taken: the last passenger of the night, two penguins from another arena, and three garden gnomes on the run from Maple Court.
  const riders = [];
  const ride = (chair, name, list) => { const inst = kit.instanced(name, list.map(([x, y, z, ry, s]) => ({ x, y, z, ry, s })), { team: 0, cast: false }); inst.name = 'riders ' + name; group.add(inst); riders.push({ chair, g: inst, list, hop: 0, seed: chair * 1.7 }); return inst.ready; };
  const boarded = [ride(lift.passenger.chair, lift.passenger.m, [[0, -1.76, 0.12, 0, lift.passenger.s]]), ride(4, 'sf_penguin', [[-0.32, -1.76, 0.08, 0.15, 0.95], [0.33, -1.76, 0.08, -0.35, 0.8]]), ride(CHAIRS - 4, 'mc_gnome', [[-0.45, -1.76, 0.05, 0.2, 1.25], [0, -1.76, 0.07, 0, 1.4], [0.45, -1.76, 0.05, -0.3, 1.15]])];
  let way = 0;                                            // metres the rope has run
  function runLift(dt, t) {
    way = (way + dt * lift.speed) % LOOP; for (const w of wheels) w.rotation.y = way / R; let n = 0, f = 0;
    for (let i = 0; i < CHAIRS; i++) {
      const s = way + i * GAP + 14, ry = along(s, v1), sway = Math.sin(t * 1.15 + i * 2.4) * 0.035 + Math.sin(t * 0.53 + i) * 0.03 * (1 + storm.value * 4) - 0.05 * storm.value;
      q4.setFromAxisAngle(Y, ry).multiply(q5.setFromAxisAngle(X, sway)); m4.compose(v1, q4, v2.set(1, 1, 1));
      for (const r of riders) if (r.chair === i) { r.g.position.copy(v1); r.g.quaternion.copy(q4); r.hop = Math.max(0, r.hop - dt); r.g.visible = v1.x < 150; r.list.forEach(([x, y, z, a, k], j) => { q5.setFromEuler(e3.set(0, a, Math.sin(t * 1.7 + r.seed + j * 2) * 0.05)); m4b.compose(v2.set(x, y + Math.abs(Math.sin(r.hop * 9 + j)) * 0.16 * Math.min(1, r.hop), z), q5, v3.set(k, k, k)); for (const c of r.g.children) if (c.isInstancedMesh) { c.setMatrixAt(j, m4b); c.instanceMatrix.needsUpdate = true; } else { c.position.copy(v2); c.quaternion.copy(q5); c.scale.copy(v3); } }); }
      if (v1.x < full && n < NEAR && chairs.length) { for (const c of chairs) c.setMatrixAt(n, m4); n++; } else small.setMatrixAt(f++, m4);
    }
    for (const c of chairs) { c.count = n; c.instanceMatrix.needsUpdate = true; } small.count = f; small.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- puffs: smoke, snow guns and spray
  const lit = { uT: clock, uStorm: storm, uWind: { value: new THREE.Vector2(level.wind.x, level.wind.z) }, uSun: { value: new Vector3() }, uWarm: { value: new Color() }, uCool: { value: new Color() } };
  const PUFF_V = once => /* glsl */`
    attribute vec3 aFrom, aVel; attribute vec4 aForm, aMore; uniform float uT, uStorm; uniform vec2 uWind; varying vec2 vQ; varying vec4 vK; varying vec2 vU;
    #include <common>
    #include <fog_pars_vertex>
    void main(){
      ${once ? 'float age = clamp((uT - aForm.x) / aForm.y, 0., 1.);' : 'float age = pow(fract(uT / aForm.y + aForm.x), 1.7);'}
      float s = age * aForm.y, k = aMore.y, run = (1. - exp(-k * s)) / k; vec3 p = aFrom + aVel * run; p.y += aMore.w * s * s * .5 + .25 * uStorm * s * aMore.z;
      vec2 w = uWind * (1. + uStorm * 4.); p.xz += w * (s - run) * .8 + vec2(-w.y, w.x) * .16 * sin(uT * .43 + age * 6. + aMore.x * 19.) * age;
      p += (vec3(fract(aMore.x * 7.3), fract(aMore.x * 13.7), fract(aMore.x * 29.1)) - .5) * mix(aForm.z, aForm.w, age) * .9;
      vec4 mvPosition = viewMatrix * vec4(p, 1.); float size = mix(aForm.z, aForm.w, pow(age, .75)), a = aMore.x * 6.28 + age * (aMore.x - .5) * 2.5; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
      vQ = position.xy; vU = q; mvPosition.xy += q * size; vK = vec4(smoothstep(0., .012, age) * pow(1. - age, 1.3) * aMore.z * smoothstep(.4, 2.2, -mvPosition.z) * (1. - .6 * uStorm), aMore.x, age, 0.); if (age >= 1.) mvPosition.xyz = vec3(0., 0., 9.);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`;
  const PUFF_F = /* glsl */`
    varying vec2 vQ, vU; varying vec4 vK; uniform vec3 uSun, uWarm, uCool;
    #include <common>
    #include <fog_pars_fragment>
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
    void main(){
      float r = length(vQ), k = n(vQ * 2.1 + vK.y * 37.) * .65 + n(vQ * 5. + vK.y * 11.) * .35, a = (1. - smoothstep(.1, 1., r + (k - .5) * .95)) * vK.x; if (a < .004) discard;
      vec3 N = vec3(vU, sqrt(max(0., 1. - min(r * r, 1.)))); float l = clamp(dot(normalize(N + vec3(0., 0., .001)), normalize(mat3(viewMatrix) * uSun)) * .5 + .5 + (k - .5) * .5, 0., 1.);
      gl_FragColor = vec4(mix(uCool, uWarm, l * l), a);
      #include <fog_fragment>
    }`;
  const quad = new THREE.PlaneGeometry(2, 2);
  function puffs(n, once, name) {
    const g = new THREE.InstancedBufferGeometry(); g.index = quad.index.clone(); g.setAttribute('position', quad.attributes.position.clone()); const a = {};
    for (const [k, s] of [['aFrom', 3], ['aVel', 3], ['aForm', 4], ['aMore', 4]]) { a[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); if (once) a[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a[k]); } g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ vertexShader: PUFF_V(once), fragmentShader: PUFF_F, fog: true, transparent: true, depthWrite: false, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]) }); Object.assign(m.uniforms, lit);
    const mesh = new THREE.Mesh(g, m); mesh.name = name; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.renderOrder = 6; group.add(mesh);
    return { set(i, f, v, form, more) { a.aFrom.setXYZ(i, ...f); a.aVel.setXYZ(i, ...v); a.aForm.setXYZW(i, ...form); a.aMore.setXYZW(i, ...more); }, flush() { for (const k in a) a[k].needsUpdate = true; } };
  }
  {
    const chimneys = [[level.backdrop[0], [2.2, 12.1, 1.5], 1.25], [level.backdrop[0], [10.4, 11.7, 2.9], 1], [level.backdrop[1], [-1.9, 5.4, 0.4], 0.75], [level.props.find(p => p.m === 'lc_lift_hut'), [-0.3, 2.85, -0.1], 0.35]];
    const guns = [...level.backdrop, ...level.props].filter(p => p.m === 'lc_snow_gun'), a = [7, 10, 14, 18][detail], b = [18, 30, 44, 56][detail], list = [];
    for (const [p, o, s] of chimneys) { const f = new Vector3(...o).applyMatrix4(at(p.x, p.y, p.z, p.ry)).toArray(), off = rand(); for (let i = 0; i < a; i++) list.push([f, [0, 0.7 + 0.8 * s, 0], [(i + off) / a, 5 + 6 * s, 0.06 + 0.2 * s, 0.35 + 1.5 * s], [rand(), 0.35, 0.85, 0]]); }
    for (const p of guns) {
      // The two on the court only clear their throats, so that nobody loses a target in it.
      const small = p.c !== null && p.c !== undefined, f = new Vector3(0, 1.6, 1.02).applyMatrix4(at(p.x, p.y, p.z, p.ry)).toArray(), n = small ? Math.round(b * 0.4) : b, off = rand(), k = small ? 3.2 : 11.5, up = small ? 0.35 : 0.52;
      for (let i = 0; i < n; i++) { const w = (rand() - 0.5) * 0.16, r = p.ry + w; list.push([f, [Math.sin(r) * k, k * (up + (rand() - 0.5) * 0.08), Math.cos(r) * k], [(i + off) / n, small ? 1.5 : 5.4, small ? 0.2 : 0.5, small ? 0.7 : 3.4], [rand(), small ? 1.4 : 0.85, small ? 0.25 : 0.8, small ? -0.4 : -1.1]]); }
    }
    const P = puffs(list.length, false, 'smoke and snow guns'); list.forEach((l, i) => P.set(i, ...l)); P.flush();
  }
  const SPRAY = 72, spray = puffs(SPRAY, true, 'spray'); let next = 0; for (let i = 0; i < SPRAY; i++) spray.set(i, [0, -99, 0], [0, 0, 0], [-99, 1, 0, 0], [0, 1, 0, 0]);
  const kick = (x, y, z, vx, vy, vz, life, s0, s1, a = 0.8) => { spray.set(next++ % SPRAY, [x, y, z], [vx, vy, vz], [clock.value, life, s0, s1], [rand(), 1.6, a, -3.2]); spray.flush(); };

  // ---------------------------------------------------------------- the racers
  const HQ = { bib: 13, last: 'DNF', state: 'up', t: 3, x: 0, trail: 0 }, racer = new THREE.Group(), START = 148, SPEED = 10.5; let body = null;
  const lineAt = x => { const i = (x - course.first) / course.gap, gates = course.line * Math.cos(clamp(i, 0, course.gates - 1) * PI) * -1, low = gates * smooth(20, course.first, x), run = RUNS[0][0](x); return mix(low, run * smooth(84, 100, x), smooth(course.first + course.gap * (course.gates - 1), 96, x)); };
  {
    const S = soup(); for (const s of [-1, 1]) S.add('srfw_paint', G.box(0.12, 0.035, 1.75, s * 0.19, 0.02, 0), 0xffb52e).add('srfw_paint', new THREE.BoxGeometry(0.12, 0.03, 0.36).rotateX(-0.6).translate(s * 0.19, 0.11, 1.02), 0xe8542f).add('srfw_paint', G.box(0.125, 0.04, 0.3, s * 0.19, 0.022, 0.4), 0x26304a);
    S.add('srfw_paint', G.box(0.42, 0.34, 0.03, 0, 0.72, 0.52), 0xfff4e0).add('srfw_paint', G.box(0.035, 0.2, 0.012, -0.07, 0.72, 0.54), 0x26304a).add('srfw_paint', G.box(0.1, 0.035, 0.012, 0.06, 0.8, 0.54), 0x26304a).add('srfw_paint', G.box(0.1, 0.035, 0.012, 0.06, 0.72, 0.54), 0x26304a).add('srfw_paint', G.box(0.1, 0.035, 0.012, 0.06, 0.64, 0.54), 0x26304a).add('srfw_paint', G.box(0.035, 0.2, 0.012, 0.11, 0.72, 0.54), 0x26304a);
    racer.add(S.done('skis', { cast: true })); racer.name = 'racer'; racer.visible = false; group.add(racer);
  }
  const racerReady = kit.loadProp('snowman', { team: 0 }).then(o => { o.scale.setScalar(0.8); o.position.y = 0.05; racer.add(o); body = o; });
  function race(dt, t) {
    HQ.t -= dt;
    if (HQ.state === 'up') { racer.visible = false; if (HQ.t <= 0) { HQ.state = 'run'; HQ.x = START; } return; }
    if (HQ.state === 'run') {
      HQ.x -= SPEED * dt * (0.85 + 0.15 * smooth(20, 60, HQ.x)); const x = HQ.x, z = lineAt(x), z2 = lineAt(x - 0.5), slide = (z2 - z) / 0.5, bend = (lineAt(x - 0.8) - 2 * z + lineAt(x + 0.8)) / 0.64, y = top(x, z), y2 = top(x - 0.7, z2);
      racer.visible = x < 145; racer.position.set(x, y + 0.02, z); racer.rotation.set(Math.atan2(y - y2, 0.7), Math.atan2(-1, slide), clamp(-bend * 1.5, -0.85, 0.85), 'YXZ');
      HQ.trail -= dt; if (HQ.trail < 0 && x < 110) { HQ.trail = detail ? 0.07 : 0.14; const s = Math.sign(bend) || 1; kick(x + 0.6, y + 0.1, z - s * 0.4, -1.5, 1.2 + rand(), -s * (1.5 + 3 * Math.min(1, Math.abs(bend) * 2)), 1.1, 0.15, 0.75); }
      if (x < 19.3) {
        HQ.state = 'stuck'; HQ.t = 11; HQ.bib++; HQ.last = 'DNF'; writeBoard(null, true); const h = top(18.9, 0.25) + 0.9;
        for (let i = 0; i < 26; i++) { const a = rand() * TAU, v = 1 + rand() * 3; kick(18.9, h, 0.3, Math.sin(a) * v - 0.8, 1.5 + rand() * 3.5, Math.cos(a) * v, 1.2 + rand() * 0.9, 0.3, 1.2, 0.95); }
      }
      return;
    }
    // head first in the pile, skis in the air, thinking about it
    const wig = Math.sin(t * 11) * 0.09 * smooth(0.2, 1, Math.sin(t * 1.3)); racer.position.set(18.95, top(18.95, 0.3) + 2.25 - 0.9 * smooth(2, 0, HQ.t), 0.3); racer.rotation.set(PI - 0.28 + wig, PI / 2 + 0.3, wig * 1.3, 'YXZ');
    if (HQ.t <= 0) { HQ.state = 'up'; HQ.t = 5 + rand() * 6; racer.visible = false; for (let i = 0; i < 8; i++) kick(18.9, racer.position.y - 0.5, 0.3, (rand() - 0.5) * 2, 1 + rand(), (rand() - 0.5) * 2, 1, 0.3, 0.9); }
  }

  // ---------------------------------------------------------------- the boards: the score, and the race nobody is winning
  const board = canvas(1024, 512); let shown = '', score = [0, 0];
  function writeBoard(st, force) {
    if (st?.score) score = st.score; const key = score[0] + ':' + score[1]; if (key === shown && !force) return; shown = key;
    const { g } = board; g.fillStyle = '#16202f'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#c8372a'; g.fillRect(0, 0, 1024, 92); g.textAlign = 'center'; g.fillStyle = '#fff6e6'; fit(g, 'LAST CHAIR INVITATIONAL', 512, 68, 62, 940);
    g.fillStyle = '#ff8a57'; fit(g, 'EMBER', 190, 220, 84, 260); g.fillStyle = '#7cc4ff'; fit(g, 'FROST', 834, 220, 84, 260); g.fillStyle = '#ffe9b0'; fit(g, `${score[0]}`, 412, 246, 170, 120); fit(g, `${score[1]}`, 612, 246, 170, 120); g.fillRect(502, 150, 20, 22); g.fillRect(502, 204, 20, 22);
    g.fillStyle = '#31425c'; g.fillRect(40, 284, 944, 4); g.textAlign = 'left'; const row = (y, a, b, c) => { g.fillStyle = '#9fb6d6'; fit(g, a, 60, y, 44, 330); g.fillStyle = '#ffe9b0'; fit(g, b, 420, y, 44, 260); g.fillStyle = '#ff7a5c'; fit(g, c, 760, y, 44, 220); };
    row(346, 'ON COURSE', `BIB ${HQ.bib}`, 'HOPEFUL'); row(406, 'LAST RUN', `BIB ${HQ.bib - 1}`, 'NET'); row(466, 'THE ONE BEFORE', `BIB ${HQ.bib - 2}`, 'ALSO NET'); board.t.needsUpdate = true;
  }
  {
    const mat = new THREE.MeshStandardMaterial({ map: board.t, roughness: 0.6, emissive: 0xffffff, emissiveMap: board.t, emissiveIntensity: 0.55 }), face = new THREE.PlaneGeometry(4.5, 2.25);
    for (const s of [-1, 1]) {
      const x = 21.2, z = s * 9.7, y = ground(x, z), m = at(x, y, z, -PI / 2 + s * 0.42);
      for (const u of [-1.9, 1.9]) yard.add('srfw_wood', G.box(0.2, 4.9, 0.2, u, 1.85, -0.18), 0x7a5438, m, 0.35).add('srfw_paint', G.cyl(0.32, 0.32, 1.3, 12, u, -0.1, -0.18), 0xe0632c, m);
      yard.add('srfw_wood', G.box(4.8, 2.55, 0.14, 0, 3.05, -0.05), 0x5e4030, m).add('srfw_snow', G.cap(5.1, 0.55, 0.34, 0, 4.28, -0.05), 0xffffff, m).add('srfw_snow', G.ball(0.7, -1.9, -0.05, 0, 0.4), 0xffffff, m).add('srfw_snow', G.ball(0.6, 1.9, -0.05, 0, 0.4), 0xffffff, m);
      const f = new THREE.Mesh(face, mat); f.applyMatrix4(m.clone().multiply(at(0, 3.05, 0.03))); f.name = 'score'; group.add(f);
    }
    writeBoard(null);
  }

  // ---------------------------------------------------------------- signs: one sheet of paint, one mesh
  {
    const A = canvas(1024, 1024), g = A.g, P = [], UV = [], N = [], I = [];
    const paint = (x, y, w, h, bg, fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.fillStyle = bg; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${i & 1 ? '255,255,255' : '30,20,40'},.03)`; g.fillRect(0, hash(i, x + y) * h, w, 1 + i % 4); } g.textAlign = 'center'; fn(w, h); g.restore(); };
    const hang = (m, w, h, [x, y, a, b]) => { const k = P.length / 3; v3.set(0, 0, 1).transformDirection(m); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { v1.set((u - 0.5) * w, (v - 0.5) * h, 0).applyMatrix4(m); P.push(v1.x, v1.y, v1.z); N.push(v3.x, v3.y, v3.z); UV.push((x + 2 + u * (a - 4)) / 1024, 1 - (y + b - 2 - v * (b - 4)) / 1024); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    // on two posts, or on one
    const stand = (x, z, ry, y, w, h, r, posts = 2, frame = 0x7a5438) => { const m = at(x, ground(x, z), z, ry); for (const u of posts > 1 ? [-w * 0.42, w * 0.42] : [0]) yard.add('srfw_wood', G.box(0.13, y + h / 2 + 0.6, 0.13, u, (y + h / 2) / 2 - 0.3, -0.1), 0x6e4e38, m, 0.35, 1.5).add('srfw_snow', G.ball(0.3, u, 0.02, -0.05, 0.45, 10), 0xffffff, m); yard.add('srfw_wood', G.box(w + 0.12, h + 0.12, 0.07, 0, y, -0.02), frame, m).add('srfw_snow', G.cap(w + 0.22, 0.24, 0.17, 0, y + h / 2 + 0.02, -0.02), 0xffffff, m); hang(m.clone().multiply(at(0, y, 0.022)), w, h, r); };
    // the piste map
    const MAP = [0, 0, 640, 512]; paint(...MAP, '#eaf2fb', (w, h) => {
      const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#7fb2e6'); s.addColorStop(0.5, '#cfe2f6'); s.addColorStop(1, '#f6fbff'); g.fillStyle = s; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, 330); g.lineTo(120, 210); g.lineTo(190, 250); g.lineTo(330, 90); g.lineTo(420, 180); g.lineTo(470, 150); g.lineTo(640, 330); g.lineTo(640, h); g.fill(); g.fillStyle = '#c3d3ea'; g.beginPath(); g.moveTo(330, 90); g.lineTo(420, 180); g.lineTo(400, 250); g.lineTo(350, 190); g.fill();
      const run = (c, pts, wd = 9) => { g.strokeStyle = c; g.lineWidth = wd; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], pts[i][2], pts[i][3]); g.stroke(); };
      run('#2f9e55', [[320, 120], [200, 210, 300, 290], [380, 340, 320, 430]]); run('#2f6fd0', [[330, 120], [430, 230, 380, 300], [330, 370, 330, 430]]); run('#d03a2c', [[190, 250], [150, 330, 220, 350], [290, 380, 310, 430]]); run('#222', [[470, 160], [560, 280, 470, 330], [400, 370, 345, 430]]); g.setLineDash([14, 10]); run('#e8542f', [[320, 440], [325, 280, 328, 110]], 5); g.setLineDash([]);
      g.fillStyle = '#2c6b45'; for (let i = 0; i < 46; i++) { const x = hash(i, 3) * w, y = 330 + hash(i, 8) * 130; if (Math.abs(x - 320) > 70) { g.beginPath(); g.moveTo(x, y - 20); g.lineTo(x + 8, y); g.lineTo(x - 8, y); g.fill(); } }
      g.fillStyle = '#26304a'; g.fillRect(0, 0, w, 60); g.fillStyle = '#ffe9b0'; fit(g, 'LAST CHAIR  -  PISTE MAP', w / 2, 44, 40, 580); g.textAlign = 'left';
      const say = (c, t, x, y) => { g.fillStyle = 'rgba(255,255,255,.82)'; g.fillRect(x - 6, y - 21, 226, 28); g.fillStyle = c; g.beginPath(); g.arc(x + 8, y - 8, 8, 0, 7); g.fill(); g.fillStyle = '#26304a'; fit(g, t, x + 24, y, 20, 192); };
      say('#2f9e55', 'EASY (IT LIED)', 16, 170); say('#2f6fd0', "DENISE'S SHORTCUT", 400, 250); say('#d03a2c', 'REGRET', 20, 320); say('#222', 'STRAIGHT INTO THE LODGE', 404, 400); g.fillStyle = '#d03a2c'; g.textAlign = 'center'; g.beginPath(); g.arc(318, 462, 13, 0, 7); g.fill(); fit(g, 'YOU ARE HERE. DUCK.', 318, 500, 26, 300);
    });
    const two = (r, bg, fg, a, b, c, pa = 0.3) => paint(...r, bg, (w, h) => { g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = fg; fit(g, a, w / 2, h * (c ? 0.4 : 0.48), h * pa, w * 0.86); fit(g, b, w / 2, h * (c ? 0.64 : 0.8), h * 0.19, w * 0.84); if (c) fit(g, c, w / 2, h * 0.86, h * 0.19, w * 0.84); });
    const S = { closed: [640, 0, 384, 200], line: [640, 200, 384, 200], slow: [640, 400, 384, 160], expert: [0, 512, 384, 200], lost: [0, 712, 384, 312], hq: [384, 560, 640, 150], soup: [384, 710, 320, 314], two: [704, 710, 106, 156], one: [810, 710, 106, 156], three: [916, 710, 106, 156], days: [704, 866, 320, 158] };
    two(S.closed, '#c8372a', '#fff4e0', 'LIFT CLOSED', 'WE HAVE TOLD EVERYBODY', 'EXCEPT THE LIFT', 0.27); two(S.line, '#2d4d7c', '#f4f8ff', 'SINGLES LINE', 'FOR SINGLE PEOPLE', 'IT HAS BEEN YEARS', 0.24); two(S.slow, '#ffc23c', '#26304a', 'SLOW', 'THE SNOWMEN WILL NOT', null, 0.42); two(S.expert, '#20242e', '#ffe9b0', 'EXPERTS ONLY', 'WE WILL ASK QUESTIONS', null, 0.27);
    paint(...S.lost, '#efe2c2', (w, h) => { g.fillStyle = '#c8372a'; fit(g, 'LOST', w / 2, 74, 66, 300); g.fillStyle = '#33291f'; fit(g, 'ONE MITTEN. LEFT.', w / 2, 126, 36, 320); fit(g, 'ONE CHAIRLIFT OPERATOR.', w / 2, 168, 30, 330); g.fillStyle = '#2f7a4c'; fit(g, 'FOUND', w / 2, 230, 56, 300); g.fillStyle = '#33291f'; fit(g, 'ONE MITTEN. ALSO LEFT.', w / 2, 282, 34, 330); });
    paint(...S.hq, '#c8372a', (w, h) => { g.fillStyle = '#fff4e0'; for (let i = 0; i < 24; i++) if (i & 1) { g.fillRect(i * w / 24, 0, w / 24, 13); g.fillRect((i - 1) * w / 24, h - 13, w / 24, 13); } fit(g, 'LAST CHAIR INVITATIONAL', w / 2, 80, 58, 590); fit(g, 'YOU WERE NOT INVITED', w / 2, 122, 30, 500); });
    paint(...S.soup, '#2b3a33', (w, h) => { g.strokeStyle = '#8a6244'; g.lineWidth = 16; g.strokeRect(0, 0, w, h); g.fillStyle = '#f2ead6'; fit(g, 'LODGE', w / 2, 74, 54, 240); fit(g, "TODAY'S SOUP: SNOW", w / 2, 132, 30, 260); fit(g, 'SALAD: SNOW, COLD', w / 2, 176, 30, 260); fit(g, 'HOT CHOCOLATE: WAR ONLY', w / 2, 220, 28, 262); g.fillStyle = '#ffb35c'; fit(g, 'NO SNOWBALLS INDOORS', w / 2, 272, 28, 262); });
    for (const [k, n, c] of [['two', '2', '#aeb9c8'], ['one', '1', '#f0b83a'], ['three', '3', '#c07a45']]) paint(...S[k], '#f4f1ea', (w, h) => { g.fillStyle = c; g.beginPath(); g.arc(w / 2, 74, 42, 0, 7); g.fill(); g.fillStyle = '#26304a'; fit(g, n, w / 2, 100, 74, 80); });
    two(S.days, '#1f5a46', '#f4fff4', '0 DAYS', 'SINCE LAST AVALANCHE JOKE', null, 0.4);

    stand(-18.7, 2.95, PI / 2 + 0.16, 2.4, 1.75, 0.92, S.closed); stand(-18.7, -2.95, PI / 2 - 0.16, 2.4, 1.75, 0.92, S.line); stand(-19.0, -7.3, PI / 2 - 0.1, 2.95, 2.9, 2.32, MAP); stand(-18.9, 7.2, PI / 2 + 0.12, 2.4, 1.5, 1.22, S.lost);
    stand(20.2, -5.3, -PI / 2 - 0.2, 2.45, 1.9, 0.8, S.slow); stand(20.2, 5.4, -PI / 2 + 0.2, 2.5, 1.75, 0.92, S.expert); stand(13.6, -26.6, 0.25, 1.35, 1.15, 1.13, S.soup, 2, 0x8a6244); stand(-10.4, 27.0, PI + 0.2, 1.4, 1.5, 0.74, S.days);
    // race headquarters: a banner on two masts, and the podium the snowmen stand on
    const m = at(8.4, ground(8.4, 29.3), 29.3, PI);
    for (const s of [-1, 1]) yard.add('srfw_paint', G.cyl(0.07, 0.06, 4.7, 8, s * 3.5), 0xdfe5ec, m).add('srfw_paint', G.cyl(0.24, 0.2, 0.3, 10, s * 3.5), 0x3a4152, m).add('srfw_paint', G.ball(0.12, s * 3.5, 4.75, 0), 0xf0b83a, m);
    yard.add('srfw_canvas', G.box(6.7, 1.62, 0.05, 0, 3.7), 0xb83226, m).add('srfw_snow', G.cap(6.8, 0.2, 0.14, 0, 4.5), 0xffffff, m); hang(m.clone().multiply(at(0, 3.7, 0.03)), 6.6, 1.55, S.hq);
    for (const [x, h, r] of [[6.4, 0.42, S.two], [8.4, 0.7, S.one], [10.4, 0.24, S.three]]) { const p = at(x, ground(x, 28), 28, PI); yard.add('srfw_wood', G.box(1.9, h + 0.1, 1.7, 0, h / 2 - 0.05), 0xe9e2d4, p, 0.25, 0.6); hang(p.clone().multiply(at(0, h / 2, 0.855)), Math.min(0.5, h * 0.66), h * 0.94, r); }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geo.setIndex(I);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: A.t, roughness: 0.8 })); mesh.name = 'signs'; mesh.receiveShadow = true; group.add(mesh); A.t.needsUpdate = true;
  }

  // ---------------------------------------------------------------- bunting: Ember colours over the lodge terrace, Frost over headquarters
  {
    const P = [], C = [], W = [], I = [], L = []; const col = [[0xe8542f, 0xffc266, 0xfff0d8], [0x2f86d6, 0xa9ecff, 0xf4fbff]].map(l => l.map(h => new Color(h)));
    const string = (a, b, sag, team) => {
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(len / 0.42), dx = (b[0] - a[0]) / len, dz = (b[2] - a[2]) / len, spot = t => [mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * 4 * t * (1 - t), mix(a[2], b[2], t)];
      for (let i = 0; i < 14; i++) L.push(...spot(i / 14), ...spot((i + 1) / 14));
      for (let i = 0; i < n; i++) { const p = spot((i + 0.5) / n), k = P.length / 3, c = col[team][i % 3], ph = i * 1.3 + a[0]; P.push(p[0] - dx * 0.15, p[1], p[2] - dz * 0.15, p[0] + dx * 0.15, p[1], p[2] + dz * 0.15, p[0], p[1] - 0.42, p[2]); W.push(0, ph, 0, ph, 1, ph); for (let j = 0; j < 3; j++) C.push(c.r, c.g, c.b); I.push(k, k + 1, k + 2); }
    };
    string([-16, 2.95, -28.6], [-6.2, 3.35, -31.2], 0.4, 0); string([16, 2.95, -28.6], [6.4, 3.35, -31.2], 0.4, 0); string([-6.2, 3.35, -31.2], [6.4, 3.35, -31.2], 0.35, 0);
    string([-16, 2.95, 28.6], [-2.4, 3.1, 31.6], 0.5, 1); string([4.9, 4.55, 29.3], [-2.4, 3.1, 31.6], 0.4, 1); string([11.9, 4.55, 29.3], [16, 2.95, 28.6], 0.2, 1);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('color', new THREE.Float32BufferAttribute(C, 3)).setAttribute('sway', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }); m.onBeforeCompile = s => { s.uniforms.uT = clock; s.uniforms.uStorm = storm; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 sway; uniform float uT, uStorm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fl = sin(uT * (5. + 5. * uStorm) + sway.y * 2.) * .5 + sin(uT * 2.3 + sway.y * .7) * .5; transformed += vec3(-(.16 + .3 * uStorm) + fl * .08, sway.x * (.03 + .16 * uStorm) + fl * .02, fl * (.10 + .14 * uStorm)) * sway.x;'); }; m.customProgramCacheKey = () => 'lc-bunting';
    const mesh = new THREE.Mesh(g, m); mesh.name = 'bunting'; mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh);
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(L, 3)), new THREE.LineBasicMaterial({ color: 0x2a2630, transparent: true, opacity: 0.8 })); lines.name = 'strings'; group.add(lines);
  }

  // ---------------------------------------------------------------- windsocks, one a side: they show the wind the snowballs feel
  const socks = [];
  {
    const n = 9, r = 7, I = [], C = [], a = new Color(0xff5a1f), b = new Color(0xfff2e2); for (let j = 0; j <= r; j++) for (let i = 0; i < n; i++) { const c = (j >> 1) & 1 ? b : a; C.push(c.r, c.g, c.b); if (j < r) { const p = j * n + i, q = j * n + (i + 1) % n; I.push(p, q, p + n, q, q + n, p + n); } }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, emissive: 0xff5a1f, emissiveIntensity: 0.08 });
    for (const s of [-1, 1]) {
      const x = -18.6, z = s * 14.6, y = ground(x, z), g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((r + 1) * n * 3), 3).setUsage(THREE.DynamicDrawUsage)).setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new Vector3(0, 0, 0), 3);
      const mesh = new THREE.Mesh(g, mat); mesh.position.set(x, y + 5.1, z); mesh.castShadow = true; mesh.name = 'windsock'; group.add(mesh); socks.push({ mesh, n, r, ang: Math.atan2(level.wind.x, level.wind.z), lift: 0.4, seed: s });
      const m = at(x, y, z); yard.add('srfw_paint', G.cyl(0.075, 0.05, 5.6, 8, 0, -0.4), 0xe8ecf0, m).add('srfw_paint', G.cyl(0.08, 0.075, 0.5, 8, 0, 1.6), 0xd2402c, m).add('srfw_paint', G.cyl(0.075, 0.07, 0.5, 8, 0, 3), 0xd2402c, m).add('srfw_paint', new THREE.TorusGeometry(0.27, 0.02, 5, 14).translate(0, 5.1, 0), 0x3a4152, m.clone().multiply(new Matrix4().makeRotationY(PI / 2))).add('srfw_snow', G.ball(0.35, 0, 0, 0, 0.4), 0xffffff, m);
    }
  }
  function blow(dt, t) {
    const w = sky?.windNow || level.wind, sp = Math.hypot(w.x, w.z);
    for (const s of socks) {
      const want = Math.atan2(w.x, w.z); let d = want - s.ang; d -= Math.round(d / TAU) * TAU; s.ang += d * (1 - Math.exp(-dt * 1.6)); s.lift += (clamp(sp / 5.5, 0.12, 1) - s.lift) * (1 - Math.exp(-dt * 1.4));
      const p = s.mesh.geometry.attributes.position, sn = Math.sin(s.ang), cs = Math.cos(s.ang); let x = sn * 0.05, y = 0, z = cs * 0.05;
      for (let j = 0; j <= s.r; j++) { const u = j / s.r, droop = (1 - s.lift) * (0.35 + 1.1 * Math.min(1, u * 2)) + Math.sin(t * (4 + 5 * s.lift) - u * 5 + s.seed) * 0.13 * u, yaw = Math.sin(t * 3.1 - u * 4 + s.seed * 2) * 0.16 * u, cy = Math.cos(droop), sy = -Math.sin(droop), fx = (sn * Math.cos(yaw) + cs * Math.sin(yaw)) * cy, fz = (cs * Math.cos(yaw) - sn * Math.sin(yaw)) * cy, rad = 0.27 - 0.13 * u;
        for (let i = 0; i < s.n; i++) { const a = i / s.n * TAU, c = Math.cos(a) * rad, e = Math.sin(a) * rad; p.setXYZ(j * s.n + i, x + cs * c - sn * sy * e, y + e * cy, z - sn * c - cs * sy * e); }
        x += fx * 0.26; y += sy * 0.26; z += fz * 0.26; }
      p.needsUpdate = true; s.mesh.geometry.computeVertexNormals();
    }
  }

  // ---------------------------------------------------------------- the groomer
  const cat = new THREE.Group(), LANE = { x0: 30, x1: 64, z0: 7.4, z1: 12, v: 1.7 }; let lap = 12, puffAt = 0; cat.name = 'groomer'; group.add(cat);
  const catReady = kit.loadProp('lc_snowcat').then(o => { cat.add(o); });
  const catAt = (s, o) => {                               // up the outer lane, round, down the inner one
    const L = LANE.x1 - LANE.x0, r = (LANE.z1 - LANE.z0) / 2, c = PI * r, all = 2 * (L + c), mid = (LANE.z0 + LANE.z1) / 2; s = ((s % all) + all) % all;
    if (s < L) return [o.set(LANE.x0 + s, 0, LANE.z1), PI / 2][1]; s -= L;
    if (s < c) { const a = s / r; o.set(LANE.x1 + Math.sin(a) * r, 0, mid + Math.cos(a) * r); return PI / 2 + a; } s -= c;
    if (s < L) { o.set(LANE.x1 - s, 0, LANE.z0); return PI * 1.5; } s -= L; const a = s / r; o.set(LANE.x0 - Math.sin(a) * r, 0, mid - Math.cos(a) * r); return PI * 1.5 + a;
  };
  function groom(dt, t) {
    lap += dt * LANE.v; const ry = catAt(lap, v1), fx = Math.sin(ry), fz = Math.cos(ry), x = v1.x, z = v1.z, a = top(x + fx * 2, z + fz * 2), b = top(x - fx * 2, z - fz * 2), l = top(x + fz * 1.2, z - fx * 1.2), r = top(x - fz * 1.2, z + fx * 1.2);
    cat.position.set(x, (a + b) / 2 - 0.02 + Math.sin(t * 23) * 0.006, z); cat.rotation.set(Math.atan2(b - a, 4), ry, Math.atan2(l - r, 2.4), 'YXZ');
    puffAt -= dt; if (puffAt < 0) { puffAt = 0.16; const s = rand() < 0.5 ? -1 : 1; kick(x + fx * 3 + fz * s * 1.4, a + 0.35, z + fz * 3 - fx * s * 1.4, fz * s * 1.2 + fx, 0.7, -fx * s * 1.2 + fz, 1, 0.2, 0.7, 0.55); }
  }

  // ---------------------------------------------------------------- light: pools on the snow, eight lamps, halos
  const posts = level.backdrop.filter(p => p.m === 'lantern_post').map(l => [l.x + 0.4 * Math.cos(l.ry), l.y + 2.17, l.z - 0.4 * Math.sin(l.ry)]), lodge = level.backdrop[0], hut = level.backdrop[1], lamp = (x, y, z, hex, i, d) => { const p = new THREE.PointLight(hex, i, d, 2); p.position.set(x, y, z); group.add(p); return p; };
  {
    const P = [], C = [], I = [], pool = (x, z, w, d, ry, hex, k) => {
      const c = new Color(hex).multiplyScalar(k), n = 8, base = P.length / 3, cs = Math.cos(ry), sn = Math.sin(ry);
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, x1 = x + u * w * cs + v * d * sn, z1 = z - u * w * sn + v * d * cs, f = Math.pow(Math.max(0, 1 - u * u - v * v), 1.6); P.push(x1, top(x1, z1) + 0.035, z1); C.push(c.r * f, c.g * f, c.b * f); }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    };
    for (const [lx, w] of [[-9.5, 2], [-6.2, 2], [-2.9, 2], [1.9, 2.6], [6.6, 2.2], [9.8, 1.8]]) pool(lodge.x + lx, lodge.z + 8.9, w, 2.4, 0, 0xffa64d, 0.5);
    for (const [lx, w] of [[-3.1, 2.8], [3.5, 1.6]]) pool(hut.x - lx, hut.z - 6.6, w, 2, 0, 0xffb869, 0.4);
    for (const [x, , z] of posts) pool(x, z, 2.7, 2.7, 0, 0xffa048, 0.5); pool(-13.3, 0, 2.2, 1.7, 0, 0xffa64d, 0.42);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false })); mesh.name = 'pools'; mesh.renderOrder = 4; group.add(mesh);
    for (const p of posts) lamp(...p, 0xff9a40, 10, 9); lamp(-14.2, 1.6, 0, 0xffa050, 6, 7); lamp(lodge.x + 0.9, 2.5, lodge.z + 8.4, 0xffa050, 9, 9); lamp(lodge.x - 6, 2.2, lodge.z + 8.4, 0xffa050, 8, 9); lamp(hut.x + 3.1, 2.2, hut.z - 6, 0xffb060, 8, 9);
  }
  let halos, haloAt;
  {
    const list = [], add = (x, y, z, s, hex, k = 1, beat = 0) => list.push([x, y, z, s, new Color(hex).multiplyScalar(k), beat]);
    add(0, 0, 0, 1.5, 0xffc987, 1.2); add(0, 0, 0, 1.5, 0xffc987, 1.2); add(0, 0, 0, 1.0, 0xff9a1c, 1.4, 5);      // the groomer's, moved every frame
    for (const p of posts) add(...p, 1.1, 0xffa048, 0.7); for (const s of [-0.8, 0.8]) add(WX + 1.62, ground(WX, 0) + 6.27, s, 0.9, 0xffa648, 0.8);
    for (const x of HIGH_TOWERS) add(x, land(x, 0) + 7.7, 0, 2.6, 0xffb257, 0.7); add(TOP + 1, land(TOP, 0) + 9, 0, 4.5, 0xff3a22, 1.2, 1.6); add(TOP + 3.4, land(TOP, 0) + 2, 0, 5, 0xffa648, 0.8);
    const g = new THREE.BufferGeometry(), n = list.length; haloAt = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); const c = new Float32Array(n * 3), k = new Float32Array(n * 2); list.forEach((l, i) => { haloAt.setXYZ(i, l[0], l[1], l[2]); c.set([l[4].r, l[4].g, l[4].b], i * 3); k.set([l[3], l[5]], i * 2); });
    g.setAttribute('position', haloAt).setAttribute('tint', new THREE.BufferAttribute(c, 3)).setAttribute('form', new THREE.BufferAttribute(k, 2)); g.boundingSphere = new THREE.Sphere(new Vector3(), 400);
    halos = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAtmo: { value: atmo }, uT: clock, uPx: { value: 900 } },
      vertexShader: /* glsl */`attribute vec3 tint; attribute vec2 form; varying vec3 vC; uniform float uT, uPx; uniform vec4 uAtmo[7]; ${ATMO_FN}
        void main(){ vec3 rel = position - cameraPosition; float d = length(rel); vec2 t = skSeen(rel, cameraPosition.y); float b = form.y > 0. ? pow(max(0., sin(uT * form.y * 2.)), 3.) : 1.; vC = tint * b * sqrt(t.x) * t.y; vec4 p = viewMatrix * vec4(position, 1.); p.z += .35; gl_Position = projectionMatrix * p; gl_PointSize = clamp(uPx * form.x / max(d, .5), 3., 220.); }`,
      fragmentShader: /* glsl */`varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = exp(-r * r * 9.) * .9 + .22 * pow(max(0., 1. - r), 2.); gl_FragColor = vec4(vC * a, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    halos.name = 'halos'; halos.renderOrder = 7; halos.frustumCulled = false; group.add(halos);
  }

  // ---------------------------------------------------------------- choughs, riding the air over the hill
  {
    const n = [6, 9, 13, 16][detail], P = [], K = [], B = [[0, 0, 0.34, 0], [0.16, 0.02, 0.05, 0], [-0.16, 0.02, 0.05, 0], [0, 0, -0.42, 0], [0.62, 0, 0.10, 1], [-0.62, 0, 0.10, 1], [0.5, 0, -0.16, 0.8], [-0.5, 0, -0.16, 0.8], [0.12, 0, -0.14, 0], [-0.12, 0, -0.14, 0]], T = [0, 2, 1, 1, 2, 9, 1, 9, 8, 8, 9, 3, 1, 8, 4, 8, 6, 4, 2, 5, 9, 9, 5, 7];
    for (let i = 0; i < n; i++) { const k = [rand(), rand(), rand(), 0]; for (const j of T) { P.push(B[j][0], B[j][1], B[j][2]); K.push(k[0], k[1], k[2], B[j][3]); } }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('bird', new THREE.Float32BufferAttribute(K, 4));
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), vertexShader: /* glsl */`attribute vec4 bird; uniform float uT, uStorm;
      #include <common>
      #include <fog_pars_vertex>
      vec3 where(float t){ float r = 13. + 17. * bird.y + 5. * sin(t * .31 + bird.z * 9.); float a = t * (.34 - .12 * bird.y) + bird.x * 6.28; return vec3(34. + 26. * sin(uT * .021) + sin(a) * r * 1.5, 25. + 9. * bird.z + 2.5 * sin(a * 1.7 + bird.x * 5.), -4. + 22. * sin(uT * .017 + 1.) + cos(a) * r); }
      void main(){ vec3 c = where(uT), f = normalize(where(uT + .1) - c), s = normalize(cross(vec3(0., 1., 0.), f)); vec3 u = normalize(cross(f, s) + s * -.45);
        float beat = sin(uT * (10. + 3. * bird.x) + bird.z * 20.) * smoothstep(-.2, .5, sin(uT * .7 + bird.x * 20.)); s = normalize(cross(u, f)); vec3 p = c + (s * position.x + f * position.z + u * (position.y + abs(position.x) * bird.w * (.22 + .75 * beat))) * 1.5 * step(uStorm, .35);
        vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`, fragmentShader: /* glsl */`#include <common>
      #include <fog_pars_fragment>
      void main(){ gl_FragColor = vec4(.022, .020, .030, 1.);
        #include <fog_fragment>
      }` }); m.uniforms.uT = clock; m.uniforms.uStorm = storm;
    const mesh = new THREE.Mesh(g, m); mesh.name = 'choughs'; mesh.frustumCulled = false; group.add(mesh);
  }
  group.add(yard.done('yard', { cast: detail > 0 }));

  // ---------------------------------------------------------------- once a frame
  function update(dt, t, st) {
    clock.value = t % 4096; storm.value += ((st?.storm || 0) - storm.value) * (1 - Math.exp(-dt * 2)); const s = storm.value;
    lit.uSun.value.copy(engine.sun.position).sub(engine.sun.target.position).normalize(); lit.uWarm.value.setRGB(mix(1.75, 0.66, s), mix(1.36, 0.74, s), mix(1.30, 0.88, s)); lit.uCool.value.setRGB(mix(0.56, 0.5, s), mix(0.58, 0.58, s), mix(0.88, 0.74, s));
    groomGround(); runLift(dt, t); race(dt, t); groom(dt, t); blow(dt, t); writeBoard(st);
    cat.updateMatrixWorld(); for (let i = 0; i < 3; i++) { v1.set(...[[-0.88, 1.2, 2.6], [0.88, 1.2, 2.6], [0, 2.85, 1.2]][i]).applyMatrix4(cat.matrixWorld); haloAt.setXYZ(i, v1.x, v1.y, v1.z); } haloAt.needsUpdate = true;
    halos.material.uniforms.uPx.value = (engine.size?.rh || 900) / (2 * Math.tan(engine.camera.fov * PI / 360));
  }
  function event(e) {
    if (e.type === 'hit') for (const r of riders) r.hop = Math.max(r.hop, 1.4);
    else if (e.type === 'roundWon' || e.type === 'matchWon') for (const r of riders) r.hop = 4;
  }
  await Promise.all([batches, near, chairsReady, racerReady, catReady, ...boarded]);
  update(0, 0, null);
  return { group, update, event, race: HQ, dispose() { quad.dispose(); for (const m of own) m.dispose(); riders.length = socks.length = wheels.length = 0; chairs = []; } };
}
