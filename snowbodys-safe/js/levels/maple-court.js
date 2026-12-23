// Maple Court, everything outside the fence, and everything that moves.
// Layout and list of backdrop models: js/shared/levels/maple-court.js. Built here in code: the rest of the neighbourhood, poles and
// wires, the water tower, the notice board (it keeps the real score), two inflatable dancers who take the match personally, chimney
// smoke, falling leaves, birds, a plane with something to say, and a robot mower that nobody has told about winter.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const BANNERS = ['SORRY ABOUT THE MAILBOX', 'RETURN MY LADDER, DOUGLAS', 'THE GOOSE HAS A PERMIT', 'IT WAS ALWAYS OUR HEDGE', 'BOOK CLUB IS CANCELLED'];

// Chimney mouths in each house's own metres, and which way its walls get tinted when there are several.
const CHIMNEY = { mc_house_ember: [-4.9, 9.7, -0.8], mc_house_frost: [1.65, 9.5, -1.3], mc_house_neighbour: [4, 8.2, -0.5] };
const SIDING = [0x84aab4, 0xd6e8c4, 0xffe3ae, 0xf3c6b4, 0xbcd6e8, 0xe9d2f0, 0xf6efe0];
const CAR = { mc_wagon: 0xb8d4ff, mc_hatchback: 0xff9d86 };

export async function build(engine, level, kit) {
  const { THREE } = kit, { Vector3, Matrix4, Quaternion, Euler, Color } = THREE;
  const rand = kit.rng ? kit.rng(level.seed) : Math.random, detail = engine.preset?.level ?? 2;
  const group = new THREE.Group(); group.name = 'maple-court';
  const snow = kit.app?.stage?.snow, top = (x, z) => snow?.heightAt?.(x, z) ?? level.height(x, z), ground = level.height;
  const wind = { x: level.wind.x, z: level.wind.z }, storm = { value: 0 }, clock = { value: 0 };
  const m4 = new Matrix4(), q4 = new Quaternion(), e3 = new Euler(), v1 = new Vector3(), v2 = new Vector3(), one = new Vector3(1, 1, 1);
  const at = (x, y, z, ry = 0, s = 1) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), ry), new Vector3(s, s, s));

  // ---------------------------------------------------------------- building with code: parts by material name, merged, then dressed
  const G = {
    box: (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z),
    cyl: (r0, r1, h, n = 10, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z),
    ball: (r, x = 0, y = 0, z = 0, sy = 1, n = 12) => new THREE.SphereGeometry(r, n, Math.max(6, n >> 1)).scale(1, sy, 1).translate(x, y, z),
    // a shape in the (z, y) plane pushed along x, with soft edges when `soft` > 0
    along: (pts, len, soft = 0) => {
      const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
      return new THREE.ExtrudeGeometry(s, { depth: len - soft * 2, steps: 1, bevelEnabled: soft > 0, bevelSize: soft, bevelThickness: soft, bevelSegments: 2, bevelOffset: -soft }).translate(0, 0, -(len / 2 - soft)).rotateY(-PI / 2);
    },
  };
  function soup() {
    const by = new Map();
    const o = {
      // shade: how dark the foot gets (0..1), over `tall` metres from y = 0
      add(mat, geo, hex = 0xffffff, m = null, shade = 0, tall = 3) {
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
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, engine.preset?.anisotropy ?? 4); return { c, g, t }; };
  try { await document.fonts?.load?.('48px "Snowbody Stencil"', 'MAPLE 0123'); } catch { }
  const sign = px => `${px}px "Snowbody Stencil", "Arial Black", sans-serif`;
  const fit = (g, text, x, y, px, wide) => { g.font = sign(px); const w = g.measureText(text).width; if (w > wide) g.font = sign(px * wide / w); g.fillText(text, x, y); };

  // ---------------------------------------------------------------- the models
  const goose = level.backdrop.find(p => p.m === 'mc_goose_titan'), still = level.backdrop.filter(p => p !== goose);
  const batches = await kit.batch(still); batches.name = 'backdrop'; group.add(batches);
  // One model, seven households: every house and car gets a paint of its own.
  const tints = new Map(); let houses = 0;
  for (const p of still) { if (p.m === 'mc_house_neighbour') tints.set(p.x + ',' + p.z, SIDING[houses++ % SIDING.length]); if (CAR[p.m]) tints.set(p.x + ',' + p.z, CAR[p.m]); }
  const own = [];                                        // materials cloned here; the originals belong to assets.js
  const flicker = { glow_ff3a22: 'chase', glow_a9ecff: 'shimmer' };
  for (const b of batches.children) {
    if (!b.isBatchedMesh) continue;
    if (/^srf_paint/.test(b.material.name)) for (let i = 0; i < b.instanceCount; i++) { b.getMatrixAt(i, m4); const t = tints.get(+m4.elements[12].toFixed(4) + ',' + +m4.elements[14].toFixed(4)); if (t) b.setColorAt(i, new Color(t)); }
    const how = flicker[b.material.name];
    if (how) {                                           // strings of lights that run (Embers) or shimmer (Frosts)
      const m = b.material.clone(); m.name = b.material.name; m.userData = {}; own.push(m);
      m.onBeforeCompile = s => {
        s.uniforms.uT = clock; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTw; uniform float uT;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>\n${how === 'chase' ? 'vTw = .42 + 1.05 * smoothstep(-.1, .7, sin((position.x + position.y * .7 + position.z) * 2.1 - uT * 3.2));'
            : 'vec3 bulb = floor(position * 1.9 + .37); vTw = .55 + .9 * pow(.5 + .5 * sin(uT * (1.1 + fract(sin(dot(bulb, vec3(12.99, 78.23, 37.7))) * 43758.5) * 1.9) + dot(bulb, vec3(3.1, 1.7, 5.3))), 2.);'}`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTw;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTw;');
      };
      m.customProgramCacheKey = () => 'mc-' + how; b.material = m;
    }
  }
  const big = await kit.loadProp('mc_goose_titan'); big.position.set(goose.x, goose.y, goose.z); big.rotation.set(0, goose.ry, 0, 'YXZ'); group.add(big);

  // ---------------------------------------------------------------- the rest of the neighbourhood: plain houses, one mesh per material
  const yard = soup();                                   // all that stands still in code goes in here: one draw call per material
  {
    const S = yard, WALL = [0x8c5a4a, 0x6f7f86, 0xb9a27c, 0x5f7466, 0x9a8f86, 0x7a5d70, 0xa86f4c, 0x566a86], TRIM = 0xe6ddd0, LIT = [0xffffff, 0xffe6d8, 0xffd0a0, 0xffffc8];
    const pane = (m, x, y, z, w, h, face) => {            // face 0: +z, 1: +x, 2: -x, 3: -z
      const r = new Matrix4().makeRotationY([0, PI / 2, -PI / 2, PI][face]); r.setPosition(x, y, z); const mm = m.clone().multiply(r);
      S.add('srfw_paint', G.box(w + 0.3, h + 0.3, 0.12), TRIM, mm);
      if (rand() < 0.8) S.add('glow_ffc98a', new THREE.PlaneGeometry(w, h).translate(0, 0, 0.07), LIT[rand() * 4 | 0], mm).add('srfw_paint', G.box(0.09, h, 0.05, 0, 0, 0.09), TRIM, mm);
      else S.add('srfw_paint', new THREE.PlaneGeometry(w, h).translate(0, 0, 0.07), 0x39465e, mm);
    };
    const roof = (m, w, d, y, rise, x = 0, z = 0, turn = 0) => {
      const o = 0.55, M = m.clone().multiply(at(x, y, z, turn)), hd = d / 2 + o, t = 0.42;
      S.add('srfw_snow', G.along([[-hd, -0.02], [-hd - 0.05, t * 0.7], [-0.45, rise + t], [0.45, rise + t], [hd + 0.05, t * 0.7], [hd, -0.02], [0, rise - 0.1]], w + o * 2, 0.13), 0xffffff, M);
      S.add('srfw_paint', G.along([[-hd + 0.1, -0.16], [-hd + 0.1, 0.02], [0, rise + 0.02], [hd - 0.1, 0.02], [hd - 0.1, -0.16], [0, rise - 0.2]], w + o * 2 - 0.12), 0x57483f, M);
    };
    const house = (x, z, ry, k) => {
      const m = at(x, ground(x, z) - 0.2, z, ry), c = WALL[k % WALL.length], tall = k % 3 === 1 ? 5.4 : 3.1, w = 10 + rand() * 3, d = 7.6 + rand(), rise = 2.9 + rand() * 1.1;
      S.add('srfw_paint', G.along([[-d / 2, 0], [-d / 2, tall], [0, tall + rise], [d / 2, tall], [d / 2, 0]], w), c, m, 0.45);
      roof(m, w, d, tall, rise);
      const side = rand() < 0.5 ? -1 : 1, gx = side * (w / 2 + 2.3), wx = -side * w * 0.22;
      S.add('srfw_paint', G.along([[-2.3, 0], [-2.3, 2.5], [0, 4.1], [2.3, 2.5], [2.3, 0]], 5.6).rotateY(PI / 2), c, m.clone().multiply(at(gx, 0, 0.5)), 0.45);       // garage, gable to the street
      roof(m, 5.6, 4.6, 2.5, 1.6, gx, 0.5, PI / 2);
      S.add('srfw_paint', G.box(3.1, 1.9, 0.1, gx, 1.05, 3.33), TRIM, m, 0.3).add('srfw_paint', G.box(2.8, 0.05, 0.14, gx, 0.9, 3.33), 0x8b8a88, m).add('srfw_paint', G.box(2.8, 0.05, 0.14, gx, 1.45, 3.33), 0x8b8a88, m);
      S.add('srfw_paint', G.along([[-1.5, 0], [-1.5, tall - 0.4], [0, tall + 1.6], [1.5, tall - 0.4], [1.5, 0]], 2.4).rotateY(PI / 2), c, m.clone().multiply(at(wx, 0, d / 2 - 0.2)), 0.45);     // a front gable
      roof(m, 2.4, 3, tall - 0.4, 2, wx, d / 2 - 0.2, PI / 2);
      for (let f = 0; f < (tall > 4 ? 2 : 1); f++) {
        const y = 1.65 + f * 2.7; pane(m, wx, y, d / 2 + 1.05, 1.7, 1.2, 0);
        for (const u of [0.05, 0.34]) pane(m, side * w * u, y, d / 2 + 0.05, 1.1, 1.2, 0);
        pane(m, -side * (w / 2 + 0.03), y, -0.6, 1.2, 1.2, side > 0 ? 2 : 1); pane(m, w * 0.2, y, -d / 2 - 0.05, 1.3, 1.1, 3); pane(m, -w * 0.25, y, -d / 2 - 0.05, 1.3, 1.1, 3);
      }
      pane(m, side * w / 2 + side * 0.03, tall + 0.7, 0, 0.9, 0.9, side > 0 ? 1 : 2);
      S.add('srfw_paint', G.box(0.9, 2.2, 0.8, side * w * 0.22, tall + rise + 0.1, -0.9), 0x7b4a3c, m).add('srfw_snow', G.ball(0.62, side * w * 0.22, tall + rise + 1.2, -0.9, 0.4, 10), 0xffffff, m);
      if (k % 4 === 0) chimneys.push(v1.set(side * w * 0.22, tall + rise + 1.3, -0.9).applyMatrix4(m).clone());
    };
    const chimneys = []; let k = 0;
    // The second row looks through the gaps of the first; the street runs on to the sunset.
    for (const [x, z, a] of [[-16, -59, 0.1], [17, -61, -0.1], [-37, -55, 0.5], [41, -52, -0.35], [-47, -40, 0.8], [-15, 60, PI + 0.1], [17.5, 59, PI], [38.5, 54, PI + 0.4], [-34, 57, PI - 0.4],
      [-59, -22, PI / 2 + 0.2], [-61, 17, PI / 2], [-56, 34, PI / 2 + 0.6], [59, -16.5, 0.02], [59.5, 17.5, PI], [57, -35, -0.5], [56, 37, PI + 0.5]]) house(x, z, a, k++);
    group.userData.chimneys = chimneys;
    // The church at the end of the street, where the sun goes down. It has asked both families to sit at the back.
    const m = at(67, ground(67, -3.5) - 0.3, -3.5, -PI / 2), W = 0xb9aa9a;
    S.add('srfw_paint', G.along([[-3.6, 0], [-3.6, 5], [0, 9.2], [3.6, 5], [3.6, 0]], 9).rotateY(PI / 2).translate(0, 0, -3), W, m, 0.4); roof(m, 9, 7.2, 5, 4.2, 0, -3, PI / 2);
    S.add('srfw_paint', G.box(3.2, 12, 3.2, 0, 6, 2.6), W, m, 0.4).add('srfw_paint', G.box(3.7, 0.35, 3.7, 0, 9.3, 2.6), TRIM, m).add('srfw_paint', G.box(3.7, 0.35, 3.7, 0, 12, 2.6), TRIM, m)
      .add('srfw_snow', new THREE.CylinderGeometry(0.06, 2.35, 7.6, 4).rotateY(PI / 4).translate(0, 16, 2.6), 0xe8ecf4, m).add('srfw_paint', G.cyl(0.05, 0.03, 1.5, 5, 0, 19.6, 2.6), 0x57483f, m).add('srfw_paint', G.box(0.9, 0.09, 0.09, 0, 20.5, 2.6), 0x57483f, m);
    for (const f of [0, 1, 2]) { const r = m.clone().multiply(at(0, 0, 2.6, [0, PI / 2, -PI / 2][f])); S.add('srfw_paint', G.box(1.2, 1.9, 0.1, 0, 10.6, 1.6), 0x3a3038, r); }
    S.add('glow_ffc98a', new THREE.CircleGeometry(0.75, 18).translate(0, 7.2, 4.24), 0xffe2b0, m).add('glow_ffc98a', new THREE.CircleGeometry(0.62, 10, 0, PI).translate(0, 2.2, 4.24), 0xffffff, m).add('glow_ffc98a', new THREE.PlaneGeometry(1.24, 2.2).translate(0, 1.1, 4.24), 0xffffff, m);
  }

  // woods between the gardens
  {
    const busy = [...level.backdrop.map(p => [p.x, p.z, /house/.test(p.m) ? 9.5 : 3.4]), [-16, -59, 10], [17, -61, 10], [-37, -55, 10], [41, -52, 10], [-47, -40, 10], [-15, 60, 10], [17.5, 59, 10], [38.5, 54, 10], [-34, 57, 10], [-59, -22, 10], [-61, 17, 10], [-56, 34, 10], [59, -16.5, 10], [59.5, 17.5, 10], [57, -35, 10], [56, 37, 10], [-45, 47, 7]];
    const near = { pine_a: [], pine_b: [], pine_c: [] }, far = [], want = [46, 70, 96, 120][detail];
    for (let i = 0, tries = 0; i < want && tries < 4000; tries++) {
      const a = rand() * TAU, r = 41 + 29 * Math.sqrt(rand()), x = Math.sin(a) * r, z = Math.cos(a) * r;
      if ((x > 0 && Math.abs(z) < 11) || busy.some(b => (b[0] - x) ** 2 + (b[1] - z) ** 2 < b[2] ** 2)) continue;
      busy.push([x, z, 2.6]); i++;
      const t = { x, y: ground(x, z) - 0.25, z, ry: rand() * TAU, s: 0.8 + rand() * 0.55 };
      if (r < 50 && detail && i % 3 === 0) near[['pine_a', 'pine_b', 'pine_c'][i % 7 % 3]].push(t); else far.push({ ...t, m: 'pine_far' });
    }
    const woods = await kit.batch([...far, ...Object.entries(near).flatMap(([m, l]) => l.map(t => ({ ...t, m })))]);
    woods.name = 'woods'; for (const o of woods.children) o.castShadow = false; group.add(woods);
  }

  // ---------------------------------------------------------------- poles, wires, water tower
  const lines = [], POLES = [[19.7, -27.6], [19.7, -9.2], [19.7, 9.2], [19.7, 27.6], [37, 8.4], [54, 8.4], [69, 8.4]], arms = [];
  {
    const S = yard;
    POLES.forEach(([x, z], i) => {
      const y = ground(x, z), east = i > 3, tilt = (rand() - 0.5) * 0.05, m = at(x, y, z, east ? 0 : PI / 2).multiply(new Matrix4().makeRotationX(tilt));
      S.add('srfw_wood', G.cyl(0.17, 0.12, 8.6, 9, 0, -0.4), 0x6b4d38, m, 0.35).add('srfw_wood', G.box(0.13, 0.15, 2.3, 0.14, 7.6), 0x5d4231, m).add('srfw_snow', G.ball(0.2, 0, 8.2, 0, 0.7, 10), 0xffffff, m).add('srfw_snow', G.along([[-0.08, 0], [-0.07, 0.09], [0, 0.13], [0.07, 0.09], [0.08, 0]], 2.28).rotateY(PI / 2).translate(0.14, 7.67, 0), 0xffffff, m);
      for (const s of [-1, 0.0, 1]) S.add('srfw_paint', G.cyl(0.045, 0.035, 0.16, 7, 0.14, 7.66, s), 0x5b8478, m);
      if (i === 2 || i === 0) S.add('srfw_paint', G.cyl(0.27, 0.27, 0.8, 12, -0.4, 6.2), 0x8f979c, m).add('srfw_snow', G.ball(0.27, -0.4, 7, 0, 0.45, 12), 0xffffff, m);
      arms[i] = [-1, 0, 1].map(s => v1.set(0.14, 7.82, s).applyMatrix4(m).clone());
    });
    const hang = (a, b, sag, n = 16) => { for (let i = 0; i < n; i++) for (const k of [i, i + 1]) { const t = k / n; lines.push(mix(a.x, b.x, t), mix(a.y, b.y, t) - sag * 4 * t * (1 - t), mix(a.z, b.z, t)); } };
    for (const [a, b, sag] of [[0, 1, 0.55], [1, 2, 0.6], [2, 3, 0.55], [2, 4, 0.5], [4, 5, 0.5], [5, 6, 0.45]]) for (let k = 0; k < 3; k++) hang(arms[a][k], arms[b][a === 2 && b === 4 ? 2 - k : k], sag * (1 + k * 0.05));
    hang(arms[0][1], new Vector3(18.85, 6.1, -33.54), 0.3, 8); hang(arms[3][1], new Vector3(18.85, 6.1, 33.54), 0.3, 8);
    // somebody lost a pair of skates over the middle of the street
    const hx = 19.7, hy = arms[1][1].y - 0.62; lines.push(hx, hy, 0.6, hx - 0.03, hy - 0.42, 0.5, hx, hy, 0.6, hx + 0.03, hy - 0.62, 0.72);
    for (const [dy, z, r] of [[-0.42, 0.5, 0.5], [-0.62, 0.72, -0.7]]) { const m = at(hx, hy + dy - 0.3, z, r, 1.25); S.add('srfw_wood', G.box(0.1, 0.24, 0.13, 0, 0.16, -0.04), 0x9c3428, m).add('srfw_wood', G.box(0.1, 0.1, 0.27, 0, 0.06, 0.03), 0x9c3428, m).add('srfw_paint', G.box(0.015, 0.06, 0.34, 0, -0.02, 0.03), 0xd9e2ea, m); }

    // the water tower, on the sunny side of the sky, with an honest label
    const tx = -45, tz = 47, ty = ground(tx, tz) - 0.3, T = at(tx, ty, tz);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, m = T.clone().multiply(new Matrix4().makeRotationY(a)); S.add('srfw_paint', G.cyl(0.24, 0.2, 16, 7).rotateZ(0.09).translate(4.9, 0, 0), 0xb9c4c6, m);
      for (const y of [4.6, 9.4]) S.add('srfw_paint', G.box(0.12, 0.12, 4.7 - y * 0.09, 4.9 - y * 0.09 - 0.55, y, 0).rotateY(PI / 6), 0x9aa6a9, m); }
    S.add('srfw_paint', new THREE.LatheGeometry([[0, 14.4], [1.4, 14.5], [3.6, 15.5], [4.7, 17.2], [4.9, 18.6], [4.9, 21], [5.15, 21.05], [5.15, 21.3], [0.01, 24]].map(p => new THREE.Vector2(...p)), 28), 0xc6d3d2, T, 0).add('srfw_paint', G.cyl(0.8, 0.8, 15, 12), 0xaab6b8, T)
      .add('srfw_paint', new THREE.TorusGeometry(5.35, 0.07, 5, 32).rotateX(PI / 2).translate(0, 17.9, 0), 0x9aa6a9, T).add('srfw_paint', new THREE.CylinderGeometry(5.4, 5.4, 0.12, 32, 1).translate(0, 17, 0), 0x9aa6a9, T)
      .add('srfw_snow', new THREE.LatheGeometry([[5.25, 21.2], [5.45, 21.5], [5.1, 21.95], [2.8, 23.3], [0.9, 24.3], [0.01, 24.5]].map(p => new THREE.Vector2(...p)), 28), 0xffffff, T).add('glow_ffc98a', G.ball(0.22, 0, 24.7, 0, 1, 8), 0xff6a50, T);

    const L = canvas(1024, 320), g = L.g; g.clearRect(0, 0, 1024, 320); g.textAlign = 'center'; g.fillStyle = '#a8371f'; fit(g, 'MAPLE COURT', 512, 170, 170, 960); g.fillStyle = '#39506b'; fit(g, 'POPULATION: DISPUTED', 512, 265, 74, 800);
    const arc = 2.1, label = new THREE.Mesh(new THREE.CylinderGeometry(4.95, 4.95, 3.3, 24, 1, true, -arc / 2, arc), new THREE.MeshStandardMaterial({ map: L.t, transparent: true, roughness: 0.6, depthWrite: false }));
    label.position.set(tx, ty + 19.55, tz); label.rotation.y = Math.atan2(-tx, -tz); label.name = 'tower label'; group.add(label);

    const wires = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)), new THREE.LineBasicMaterial({ color: 0x2a2430, transparent: true, opacity: 0.8 })); wires.name = 'wires'; group.add(wires);
  }

  // ---------------------------------------------------------------- the homeowners' notice board: it keeps the score
  const board = canvas(1024, 512); let shown = '';
  function writeBoard(st) {
    const s = st?.score || [0, 0], key = s[0] + ':' + s[1]; if (key === shown) return; shown = key;
    const { g } = board; g.fillStyle = '#23483c'; g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(${i & 1 ? '255,255,255' : '0,20,10'},.028)`; g.fillRect(0, (i * 97 % 512), 1024, 1 + i % 3); }
    g.strokeStyle = '#d9cba4'; g.lineWidth = 7; g.strokeRect(22, 22, 980, 468); g.textAlign = 'center'; g.fillStyle = '#efe4c4';
    fit(g, 'MAPLE COURT HOMEOWNERS ASSOCIATION', 512, 92, 54, 910); g.fillRect(70, 112, 884, 4);
    g.fillStyle = '#ff8a57'; fit(g, 'EMBER', 200, 262, 92, 250); g.fillStyle = '#7cc4ff'; fit(g, 'FROST', 824, 262, 92, 250);
    g.fillStyle = '#fff6dc'; fit(g, `${s[0]}`, 412, 292, 190, 130); fit(g, `${s[1]}`, 612, 292, 190, 130); g.fillRect(500, 200, 24, 24); g.fillRect(500, 256, 24, 24);
    g.fillStyle = '#efe4c4'; g.fillRect(70, 326, 884, 4); fit(g, 'DAYS SINCE LAST INCIDENT: 0', 512, 396, 58, 860); g.fillStyle = '#a9c9b4'; fit(g, 'PLEASE STOP MEASURING THE HEDGE', 512, 456, 38, 700);
    board.t.needsUpdate = true;
  }
  {
    const x = -18.75, z = 5.6, y = ground(x, z), m = at(x, y, z, PI / 2 + 0.12), S = yard;
    for (const s of [-1, 1]) S.add('srfw_wood', G.box(0.17, 3.7, 0.17, s * 2.0, 1.55, -0.12), 0x6e4e38, m, 0.3).add('srfw_snow', G.ball(0.15, s * 2.0, 3.42, -0.12, 0.6, 8), 0xffffff, m);
    S.add('srfw_wood', G.box(4.16, 2.16, 0.1, 0, 2.35, 0), 0x5e4331, m); for (const [w, h, X, Y] of [[4.3, 0.13, 0, 3.42], [4.3, 0.13, 0, 1.28], [0.13, 2.2, -2.1, 2.35], [0.13, 2.2, 2.1, 2.35]]) S.add('srfw_wood', G.box(w, h, 0.17, X, Y, 0.02), 0x8a6244, m);
    S.add('srfw_snow', G.along([[-0.16, 0], [-0.17, 0.1], [-0.04, 0.22], [0.09, 0.2], [0.17, 0.08], [0.15, 0]], 4.36, 0.05).translate(0, 3.47, 0.02), 0xffffff, m);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(4.06, 2.03), new THREE.MeshStandardMaterial({ map: board.t, roughness: 0.75 })); face.applyMatrix4(m.clone().multiply(at(0, 2.35, 0.056))); face.receiveShadow = true; face.name = 'score'; group.add(face); writeBoard(null);
  }

  let glowPools;
  // ---------------------------------------------------------------- warm light on the snow: cheap patches, and three real lamps
  {
    const P = [], C = [], I = [], pool = (x, z, w, d, ry, hex, k) => {
      const c = new Color(hex).multiplyScalar(k), n = 8, base = P.length / 3, cs = Math.cos(ry), sn = Math.sin(ry);
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, X = x + u * w * cs + v * d * sn, Z = z - u * w * sn + v * d * cs, f = Math.pow(Math.max(0, 1 - u * u - v * v), 1.6); P.push(X, top(X, Z) + 0.035, Z); C.push(c.r * f, c.g * f, c.b * f); }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    };
    for (const h of level.backdrop) {
      if (!/house/.test(h.m)) continue; const e = h.m === 'mc_house_ember', f = h.m === 'mc_house_frost', s = Math.sin(h.ry), c = Math.cos(h.ry);
      for (const [lx, lz, w, d] of e ? [[-5.5, 8.6, 3, 2.2], [1.6, 8.8, 3, 2.4], [6, 6.4, 2.4, 2.4]] : f ? [[-6, 7.4, 2.4, 2.2], [0, 7.2, 3.4, 2.4], [5.4, 6.6, 2.6, 2]] : [[-3.7, 7, 2.5, 2.2], [3.7, 7, 2.2, 2.2], [0.4, 7.6, 1.6, 1.4]]) pool(h.x + lx * c + lz * s, h.z - lx * s + lz * c, w, d, h.ry, f ? 0xffd9a0 : 0xffa64d, 0.42);
    }
    for (const l of level.backdrop) if (l.m === 'lantern_post') pool(l.x + 0.4 * Math.cos(l.ry), l.z - 0.4 * Math.sin(l.ry), 2.5, 2.5, 0, 0xffa048, 0.5);
    pool(-24, 0, 4, 4.4, 0, 0xffc98a, 0.35);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false })); mesh.name = 'pools'; mesh.renderOrder = 3; group.add(mesh); glowPools = mesh;
    for (const l of level.backdrop) if (l.m === 'lantern_post' && l.x > 0) { const p = new THREE.PointLight(0xff9a40, 9, 9, 2); p.position.set(l.x + 0.4 * Math.cos(l.ry), l.y + 2.1, l.z - 0.4 * Math.sin(l.ry)); group.add(p); }
  }
  // The plough is dead, its beacons have not been told.
  const plough = level.props.find(p => p.m === 'mc_plough'), beacon = new THREE.PointLight(0xff9a1c, 0, 13, 2), halos = [];
  {
    const c = canvas(64, 64), r = c.g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,190,90,.5)'); r.addColorStop(1, 'rgba(255,120,0,0)'); c.g.fillStyle = r; c.g.fillRect(0, 0, 64, 64);
    const mat = new THREE.SpriteMaterial({ map: c.t, color: new Color(2.2, 1.5, 0.7), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    for (const s of [-0.8, 0.8]) { const h = new THREE.Sprite(s < 0 ? mat : mat.clone()); h.position.set(plough.x + s * Math.cos(plough.ry) + 2.42 * Math.sin(plough.ry), plough.y + 3.0, plough.z - s * Math.sin(plough.ry) + 2.42 * Math.cos(plough.ry)); halos.push(h); group.add(h); }
    group.add(beacon);
  }

  // ---------------------------------------------------------------- the dancers
  // Every corner is stored as (which limb, how far along, angle, distance from the skin); the limbs are bent on the processor, so shadows follow.
  const LEN = 5.4, dancers = [];
  function dancer(team, x, z, face) {
    const main = new Color(team ? 0x2f86d6 : 0xe8542f), light = new Color(team ? 0xcdf3ff : 0xffd98c), dark = new Color(0x1c1620), white = new Color(0xffffff), V = [], C = [], I = [];
    const put = (limb, s, a, r, c) => { V.push(limb, s, a, r); C.push(c.r, c.g, c.b); return V.length / 4 - 1; };
    const tube = (limb, rings, n, col) => { const b = V.length / 4; for (let j = 0; j <= rings; j++) for (let i = 0; i <= n; i++) put(limb, j / rings, i / n * TAU, 0, col(j / rings)); for (let j = 0; j < rings; j++) for (let i = 0; i < n; i++) { const p = b + j * (n + 1) + i, q = p + n + 1; I.push(p, p + 1, q, p + 1, q + 1, q); } };
    tube(0, 30, 16, s => (s > 0.52 && s < 0.6 ? light : main)); tube(1, 9, 9, () => main); tube(2, 9, 9, () => main);
    // face: patches lying on the skin (angle 0 looks forward)
    const patch = (s0, a0, rs, ra, c, r, cut = null) => { const o = put(0, s0, a0, r, c), n = 14; for (let i = 0; i <= n; i++) { const t = i / n * TAU; let v = Math.sin(t); if (cut) v = cut(v, Math.cos(t)); put(0, s0 + v * rs, a0 + Math.cos(t) * ra, r, c); } for (let i = 1; i <= n; i++) I.push(o, o + i, o + i + 1); };
    for (const s of [-1, 1]) { patch(0.885, s * 0.52, 0.026, 0.34, white, 0.014, team ? null : (v, u) => Math.min(v, 0.45 - s * u * 0.55)); patch(0.882, s * 0.45, 0.012, 0.13, dark, 0.026); }
    patch(0.80, 0, 0.026, 0.62, dark, 0.014, (v, u) => (team ? Math.min(v, 0.1) : v * 0.75 + 0.35 * u * u)); patch(0.788, 0, 0.009, 0.3, new Color(0xf08a8a), 0.022);
    // streamers: hair on the head, fingers on the hands
    const ribbon = (limb, a, len, w, c) => { const b = V.length / 4; for (let j = 0; j <= 4; j++) for (const k of [-1, 1]) put(limb, 1 + j / 4 * len, a + k * w * (1 - j * 0.12), -1, c); for (let j = 0; j < 4; j++) { const p = b + j * 2; I.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); } };
    for (let i = 0; i < 9; i++) ribbon(0, i / 9 * TAU, 0.13, 0.26, i % 2 ? light : main); for (const l of [1, 2]) for (let i = 0; i < 5; i++) ribbon(l, i / 5 * TAU, 0.3, 0.4, i % 2 ? main : light);
    const g = new THREE.BufferGeometry(), n = V.length / 4, P = new THREE.BufferAttribute(new Float32Array(n * 3), 3), N = new THREE.BufferAttribute(new Float32Array(n * 3), 3); P.setUsage(THREE.DynamicDrawUsage); N.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', P); g.setAttribute('normal', N); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new Vector3(0, 2.6, 0), 5.5);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide, emissive: main, emissiveIntensity: 0.16 }); mat.shadowSide = THREE.DoubleSide; mat.name = 'dancer';
    const mesh = new THREE.Mesh(g, mat); mesh.position.set(x, ground(x, z) + 0.55, z); mesh.rotation.y = face; mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'dancer ' + team; group.add(mesh);
    const cs = Math.cos(face), sn = Math.sin(face);
    dancers.push({ team, mesh, V: new Float32Array(V), P, N, n, t: team * 7.3, air: 1, want: 1, wild: 0, joy: 0, wx: wind.x * cs - wind.z * sn, wz: wind.x * sn + wind.z * cs, rings: [0, 1, 2].map(() => new Float32Array(41 * 12)) });
    const m = at(x, ground(x, z), z, face); yard.add('srfw_paint', G.cyl(0.56, 0.5, 0.62, 18), 0x2b2d33, m).add('srfw_paint', new THREE.TorusGeometry(0.47, 0.05, 6, 20).rotateX(PI / 2).translate(0, 0.62, 0), 0xaab2b8, m).add('srfw_paint', G.box(0.42, 0.34, 0.3, 0.55, 0.2, 0.1), team ? 0x2f86d6 : 0xe8542f, m).add('srfw_snow', G.ball(0.66, 0.1, 0.02, -0.4, 0.4, 12), 0xffffff, m);
  }
  dancer(0, -12.4, -28.8, 0.25); dancer(1, 12.6, 28.8, PI + 0.25); group.add(yard.done('yard', { cast: true }));

  // A limb's middle line, bent by waves that run up it. Each ring: place (3), direction (3), across (3), front (3).
  function bendLimb(d, limb, n, len, start, k0) {
    const R = d.rings[limb], ds = len / n, wild = Math.min(1, d.wild), air = d.air, limp = 1 - air, t = d.t; let x = start[0], y = start[1], z = start[2];
    for (let j = 0; j <= n; j++) {
      const s = j / n, grow = limb ? 0.35 + s : Math.pow(s, 1.25); let ax, az, tx, ty, tz;      // ax: lean sideways, az: lean forwards
      if (!limb) {
        ax = grow * ((0.34 + 0.3 * wild) * Math.sin(6.4 * s - t * 4.1) + 0.3 * Math.sin(3.1 * s - t * 2.3 + 1) + d.wx * 0.06 + d.gust * d.wx * 0.1) + limp * grow * 2.1;
        az = grow * ((0.26 + 0.22 * wild) * Math.sin(5.2 * s - t * 3.3 + 2) + 0.22 * Math.sin(2.4 * s - t * 1.7) + d.wz * 0.06 + d.gust * d.wz * 0.1) + limp * grow * 1.5;
        const c = Math.cos(az); tx = Math.sin(ax) * c; ty = Math.cos(ax) * c; tz = Math.sin(az);
      } else {
        const side = limb === 1 ? 1 : -1, up = 0.35 + d.joy * 0.7 - limp * 1.9 + (0.85 + 0.5 * wild) * Math.sin(3.4 * s - t * 5.3 + limb * 2) * (0.4 + s), fw = 0.7 * Math.sin(2.8 * s - t * 4.4 + limb) * s, c = Math.cos(fw);
        const u = Math.cos(up) * side * c, v = Math.sin(up) * c, w = Math.sin(fw); tx = k0[6] * u + k0[3] * v + k0[9] * w; ty = k0[7] * u + k0[4] * v + k0[10] * w; tz = k0[8] * u + k0[5] * v + k0[11] * w;
      }
      const o = j * 12; R[o] = x; R[o + 1] = y; R[o + 2] = z; R[o + 3] = tx; R[o + 4] = ty; R[o + 5] = tz;
      // across = x axis made square to the direction (for arms: the body's front), front = the rest
      let rx = limb ? k0[9] : 1, ry = limb ? k0[10] : 0, rz = limb ? k0[11] : 0; const dt = rx * tx + ry * ty + rz * tz; rx -= tx * dt; ry -= ty * dt; rz -= tz * dt; const l = Math.hypot(rx, ry, rz) || 1; rx /= l; ry /= l; rz /= l;
      R[o + 6] = rx; R[o + 7] = ry; R[o + 8] = rz; R[o + 9] = ry * tz - rz * ty; R[o + 10] = rz * tx - rx * tz; R[o + 11] = rx * ty - ry * tx;
      x += tx * ds; y = Math.max(0.12, y + ty * ds); z += tz * ds;
    }
    return R;
  }
  function dance(d, dt) {
    d.wild = Math.max(0, d.wild - dt * 0.45); d.air += (d.want - d.air) * (1 - Math.exp(-dt * (d.want > d.air ? 1.3 : 2.2))); d.joy += ((d.wild > 0.05 ? 1 : 0) - d.joy) * (1 - Math.exp(-dt * 5)); d.t += dt * (1 + Math.min(1.2, d.wild) * 1.1 + storm.value * 0.8); d.gust = storm.value * 1.6;
    // now and then the fan coughs
    const cough = smooth(0.93, 1, Math.sin(d.t * 0.37 + d.team * 2)) * 0.45, air = d.air; d.air = Math.max(0.03, air - cough * (d.wild > 0 ? 0 : 1));
    const body = bendLimb(d, 0, 40, LEN, [0, 0, 0], null), k = 26 * 12, K = body.subarray(k, k + 12);
    for (const l of [1, 2]) { const s = l === 1 ? 1 : -1; bendLimb(d, l, 12, 1.75, [K[0] + K[6] * 0.22 * s, K[1] + K[7] * 0.22 * s, K[2] + K[8] * 0.22 * s], K); }
    const { V, P, N } = d, p = P.array, q = N.array, thin = 0.35 + 0.65 * d.air;
    for (let i = 0, a = 0, o = 0; i < d.n; i++, a += 4, o += 3) {
      const limb = V[a], s = V[a + 1], an = V[a + 2], skin = V[a + 3], R = d.rings[limb], n = limb ? 12 : 40, sc = Math.min(s, 1), f = sc * n, j = Math.min(n - 1, f | 0), w = f - j, A = j * 12, B = A + 12;
      const e = c => R[A + c] + (R[B + c] - R[A + c]) * w; let r = limb ? 0.155 - 0.045 * sc : 0.37 - 0.05 * sc; r *= thin * (1 + (limb ? 0.05 : 0.07) * Math.sin(sc * 17 - d.t * 9)); if (!limb && sc > 0.955) r *= Math.sqrt(Math.max(0, 1 - ((sc - 0.955) / 0.045) ** 2)) * 0.75 + 0.25;
      const ribbon = skin < 0; if (ribbon) r *= 0.95; else r += skin; const ca = Math.sin(an), sa = Math.cos(an);
      const nx = e(6) * ca + e(9) * sa, ny = e(7) * ca + e(10) * sa, nz = e(8) * ca + e(11) * sa; let x = e(0) + nx * r, y = e(1) + ny * r, z = e(2) + nz * r;
      if (ribbon && s > 1) { const h = (s - 1) * (limb ? 1.75 : LEN), fl = Math.sin(d.t * 11 + an * 3 - h * 5) * h * 0.4, out = h * 0.45; x += e(3) * h * 0.8 + nx * out + e(6) * fl; y += e(4) * h * 0.8 + ny * out + e(7) * fl - h * h * 0.5; z += e(5) * h * 0.8 + nz * out + e(8) * fl; }
      p[o] = x; p[o + 1] = y; p[o + 2] = z; q[o] = nx; q[o + 1] = ny; q[o + 2] = nz;
    }
    d.air = air; P.needsUpdate = N.needsUpdate = true;
  }

  // ---------------------------------------------------------------- drifting things: smoke and leaves, moved by the graphics card
  const lit = { uT: clock, uStorm: storm, uWind: { value: new THREE.Vector2(wind.x, wind.z) }, uSun: { value: new Vector3() }, uWarm: { value: new Color(1.35, 0.78, 0.5) }, uCool: { value: new Color(0.36, 0.36, 0.58) } };
  const drift = (geo, vertexShader, fragmentShader, o = {}) => { const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), ...o }); Object.assign(m.uniforms, lit); const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; group.add(mesh); return mesh; };
  const many = (base, attrs, n) => { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(attrs[k]), attrs[k].length / n)); g.instanceCount = n; return g; };
  {
    const from = level.backdrop.filter(p => CHIMNEY[p.m]).map(p => { const c = CHIMNEY[p.m]; return [v1.set(...c).applyMatrix4(at(p.x, p.y, p.z, p.ry, p.s)).clone(), p.m === 'mc_house_neighbour' ? 0.8 : 1.2]; }).concat(group.userData.chimneys.map(c => [c, 0.9]));
    const each = [7, 10, 14, 18][detail], a = [], b = []; for (const [c, s] of from) { const off = rand(); for (let i = 0; i < each; i++) { a.push(c.x, c.y, c.z); b.push((i + off) / each, s, rand()); } }
    drift(many(new THREE.PlaneGeometry(2, 2), { aFrom: a, aForm: b }, b.length / 3), /* glsl */`
      attribute vec3 aFrom, aForm; uniform float uT, uStorm; uniform vec2 uWind; varying vec2 vQ; varying vec3 vK; varying vec3 vR, vU;
      #include <common>
      #include <fog_pars_vertex>
      void main(){
        float age = fract(uT * .085 + aForm.x), blow = 1. + uStorm * 5.; vec3 p = aFrom;
        p.y += (5.6 * age - 1.6 * age * age) * aForm.y / (1. + uStorm * 2.); p.xz += uWind * (pow(age, 1.35) * 2.3 * blow + .12 * sin(uT * .7 + age * 9. + aForm.z * 6.) * age);
        p.xz += vec2(-uWind.y, uWind.x) * .16 * sin(uT * .43 + age * 6. + aForm.z * 3.) * age;
        float size = (.16 + 1.25 * pow(age, .8)) * aForm.y; vec4 mvPosition = viewMatrix * vec4(p, 1.); float a = aForm.z * 6.28 + age * (aForm.z - .5) * 3.; mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
        vQ = position.xy; vec2 q = r * position.xy; mvPosition.xy += q * size; vR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * 1.; vU = vec3(q, 0.);
        vK = vec3(smoothstep(0., .06, age) * pow(1. - age, 1.5) * (1. - .75 * uStorm), aForm.z, age); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`, /* glsl */`
      varying vec2 vQ; varying vec3 vK, vR, vU; uniform vec3 uSun, uWarm, uCool;
      #include <common>
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
      void main(){
        float r = length(vQ), k = n(vQ * 2.1 + vK.y * 37.) * .65 + n(vQ * 5. + vK.y * 11.) * .35, a = smoothstep(1., .15, r + (k - .5) * .95) * vK.x * .55; if (a < .004) discard;
        vec3 N = vec3(vU.xy, sqrt(max(0., 1. - min(r * r, 1.)))); float l = clamp(dot(normalize(N + vec3(0., 0., .001)), normalize(mat3(viewMatrix) * uSun)) * .5 + .5 + (k - .5) * .5, 0., 1.);
        gl_FragColor = vec4(mix(uCool, uWarm, l * l), a);
        #include <fog_fragment>
      }`, { transparent: true, depthWrite: false }).renderOrder = 6;
  }
  {
    // two crossed halves of a five-pointed maple leaf, folded along the middle
    const base = new THREE.BufferGeometry(), o = [[0, -1], [0.28, -0.42], [0.95, -0.35], [0.55, 0.05], [0.8, 0.62], [0.3, 0.4], [0, 1.05]], P = []; for (const s of [1, -1]) for (let i = 1; i < o.length; i++) for (const [u, v] of [[0, 0], o[i - 1], o[i]]) P.push(u * s, v, Math.abs(u) * 0.35); base.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    const trees = level.backdrop.filter(p => p.m === 'mc_maple_tree'), n = [14, 24, 40, 56][detail], a = [], b = [], hues = [0xd9541e, 0xe89a22, 0xb8321c, 0xf0b83a]; for (let i = 0; i < n; i++) { const t = trees[i % trees.length], r = 3 * Math.sqrt(rand()), k = rand() * TAU, c = new Color(hues[i % 4]); a.push(t.x + Math.sin(k) * r, t.y + 5.2 + rand() * 2.6, t.z + Math.cos(k) * r); b.push(rand(), 0.085 + rand() * 0.05, rand(), c.r, c.g, c.b); }
    const A = [], B = []; for (let i = 0; i < n; i++) { A.push(b[i * 6], b[i * 6 + 1], b[i * 6 + 2]); B.push(b[i * 6 + 3], b[i * 6 + 4], b[i * 6 + 5]); }
    drift(many(base, { aFrom: a, aForm: A, aHue: B }, n), /* glsl */`
      attribute vec3 aFrom, aForm, aHue; uniform float uT, uStorm; uniform vec2 uWind; uniform vec3 uSun; varying vec3 vC;
      #include <common>
      #include <fog_pars_vertex>
      mat2 rot(float a){ return mat2(cos(a), -sin(a), sin(a), cos(a)); }
      void main(){
        float cyc = uT * (.055 + .03 * aForm.z) + aForm.x, age = fract(cyc), lap = floor(cyc), fall = age * 11., sway = uT * 1.7 + aForm.z * 40.; vec3 p = position * aForm.y * smoothstep(0., .04, age), N = vec3(0., 0., 1.);
        float a = sway * 1.3, b = sin(sway) * 1.1 + .6; p.xy = rot(a) * p.xy; p.yz = rot(b) * p.yz; N.yz = rot(b) * N.yz; p.xz = rot(sway * .6) * p.xz; N.xz = rot(sway * .6) * N.xz;
        vec3 at = aFrom; float down = min(fall, at.y - .5); at.y -= down; at.xz += uWind * down * (.32 + uStorm * 1.4) * (.7 + .6 * fract(aForm.z * 7. + lap * .37)); at.x += sin(sway) * .38; at.z += cos(sway * .83) * .34; at.y += sin(sway * 2.) * .06;
        vC = aHue * (.42 + 1.5 * pow(abs(dot(N, uSun)), 1.2)); vec4 mvPosition = viewMatrix * vec4(at + p, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`, /* glsl */`
      varying vec3 vC;
      #include <common>
      #include <fog_pars_fragment>
      void main(){ gl_FragColor = vec4(vC, 1.);
        #include <fog_fragment>
      }`, { side: THREE.DoubleSide });
  }

  // ---------------------------------------------------------------- birds on the wire, until something happens
  const birds = [], BIRDS = detail ? 11 : 7; let birdBody, birdWing, scared = 0;
  {
    const parts = [G.ball(0.1, 0, 0.11, 0, 1, 10).scale(0.8, 0.95, 1.25), G.ball(0.066, 0, 0.215, 0.1, 1, 8), new THREE.ConeGeometry(0.022, 0.07, 5).rotateX(PI / 2).translate(0, 0.21, 0.185), G.box(0.06, 0.012, 0.17, 0, 0.09, -0.19)].map(g => { g = g.toNonIndexed(); g.deleteAttribute('uv'); return g; });
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 }); mat.name = 'bird'; birdBody = new THREE.InstancedMesh(mergeGeometries(parts), mat, BIRDS); for (const g of parts) g.dispose();
    const w = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0.03, 0, 0.09, 0.2, 0.08, 0.07, 0.03, 0, -0.08, 0.2, 0.08, 0.07, 0.36, 0.13, -0.06, 0.03, 0, -0.08, -0.03, 0, 0.09, -0.03, 0, -0.08, -0.2, 0.08, 0.07, -0.2, 0.08, 0.07, -0.03, 0, -0.08, -0.36, 0.13, -0.06], 3)); w.computeVertexNormals();
    birdWing = new THREE.InstancedMesh(w, new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), BIRDS);
    for (const b of [birdBody, birdWing]) { b.frustumCulled = false; b.castShadow = false; b.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(b); } birdBody.name = 'birds'; birdWing.name = 'wings';
    for (let i = 0; i < BIRDS; i++) {
      const k = i % 3, t = 0.2 + 0.055 * i + rand() * 0.03 + (i > 5 ? 0.12 : 0), a = arms[1][k], b = arms[2][k], home = new Vector3(mix(a.x, b.x, t), mix(a.y, b.y, t) - 0.6 * (1 + k * 0.05) * 4 * t * (1 - t) - 0.005, mix(a.z, b.z, t));
      birds.push({ home, face: (rand() < 0.6 ? -PI / 2 : PI / 2) + (rand() - 0.5) * 0.7, s: 1.15 + rand() * 0.3, r: rand(), off: 0, p: home.clone(), turn: 0 }); birdBody.setColorAt(i, new Color(i === 4 ? 0xc22a1c : [0x2a2630, 0x3a3540, 0x4a3b34][i % 3])); birdWing.setColorAt(i, new Color(i === 4 ? 0x9c1f16 : 0x25212b));
    }
  }
  function flutter(dt, t) {
    scared = Math.max(0, scared - dt); const away = scared > 0 || storm.value > 0.12;
    birds.forEach((b, i) => {
      b.off = clamp(b.off + dt * (away ? 0.5 + b.r * 0.35 : -0.14 - b.r * 0.05), 0, 1);     // 0 on the wire, 1 far off
      let sx = 1, wing = 0.02, yaw = b.face, pitch = 0;
      if (b.off > 0) {
        const f = b.off, a = f * (4 + b.r * 2) + i, R = Math.pow(f, 1.3) * (22 + b.r * 14); v2.set(b.home.x + Math.sin(a) * R * 0.8 + f * f * 30, b.home.y + Math.pow(f, 0.8) * (9 + b.r * 7), b.home.z + (Math.cos(a) - Math.cos(i)) * R * 0.7);
        v1.copy(v2).sub(b.p); if (v1.lengthSq() > 1e-7) { b.turn = Math.atan2(v1.x, v1.z); pitch = clamp(-v1.y / (v1.length() + 1e-6), -0.6, 0.6); } yaw = b.turn; b.p.copy(v2); wing = Math.sin(t * (21 + b.r * 6) + i) * 2.4 + 0.5; sx = f > 0.97 ? 0 : 1;
      } else { b.p.copy(b.home); const peck = smooth(0.965, 1, Math.sin(t * (0.6 + b.r) + i * 9)); pitch = peck * 0.7; yaw += Math.round(Math.sin(t * 0.31 + i * 5) * 1.4) * 0.35; if (Math.sin(t * 0.8 + i * 3) > 0.985) wing = Math.abs(Math.sin(t * 24)) * 1.6; }
      e3.set(pitch, yaw, 0, 'YXZ'); q4.setFromEuler(e3); m4.compose(b.p, q4, v1.setScalar(b.s * sx)); birdBody.setMatrixAt(i, m4);
      m4.compose(v2.set(b.p.x, b.p.y + 0.14 * b.s, b.p.z), q4, v1.set(b.s * sx * (Math.abs(wing) < 0.05 ? 0.3 : 1), b.s * sx * wing, b.s * sx)); birdWing.setMatrixAt(i, m4);
    });
    birdBody.instanceMatrix.needsUpdate = birdWing.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the plane
  const plane = new THREE.Group(), words = canvas(2048, 160), CIRCLE = 96, HIGH = 35, TOW = 9, WIDE = 34; let lap = -1, prop, cloth;
  function writeBanner(i) {
    const { g } = words; g.fillStyle = '#f6ead0'; g.fillRect(0, 0, 2048, 160); g.fillStyle = '#c23b22'; g.fillRect(0, 0, 2048, 12); g.fillRect(0, 148, 2048, 12); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#26304a'; fit(g, BANNERS[i % BANNERS.length], 1024, 84, 128, 1960); words.t.needsUpdate = true;
  }
  {
    const S = soup(), RED = 0xc8371f, CREAM = 0xf3e6c8, m = at(0, 0, 0, 0, 1.5);        // flies along +z
    S.add('srfw_paint', new THREE.LatheGeometry([[0.01, -3.1], [0.16, -3], [0.34, -1.6], [0.56, 0.2], [0.6, 1.2], [0.5, 1.9], [0.2, 2.1], [0.01, 2.12]].map(p => new THREE.Vector2(...p)), 14).rotateX(PI / 2), RED, m).add('srfw_paint', G.box(8.6, 0.13, 1.35, 0, 0.78, 0.7), CREAM, m).add('srfw_paint', G.box(8.7, 0.15, 0.2, 0, 0.78, 1.3), RED, m)
      .add('srfw_paint', G.box(2.7, 0.08, 0.75, 0, 0.12, -2.75), CREAM, m).add('srfw_paint', G.box(0.09, 1.15, 0.85, 0, 0.62, -2.8), RED, m).add('srfw_paint', G.box(0.86, 0.55, 1.3, 0, 0.5, 0.75), 0x31435c, m);
    for (const s of [-1, 1]) S.add('srfw_paint', G.cyl(0.05, 0.05, 2.5, 5).rotateZ(s * 1.0).translate(s * 2.7, -0.1, 0.8), RED, m).add('srfw_paint', G.cyl(0.05, 0.05, 1, 5).rotateZ(s * 0.7).translate(s * 0.72, -0.92, 0.9), 0x57483f, m).add('srfw_paint', new THREE.CylinderGeometry(0.27, 0.27, 0.16, 12).rotateZ(PI / 2).translate(s * 0.72, -0.95, 0.9), 0x23242a, m);
    const craft = S.done('plane', { receive: false }); plane.add(craft);
    prop = new THREE.Mesh(new THREE.CircleGeometry(1.75, 20), new THREE.MeshBasicMaterial({ color: 0x3a3040, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })); prop.position.z = 3.25; plane.add(prop); group.add(plane);
    const g = new THREE.PlaneGeometry(WIDE, 3.1, 40, 1); g.attributes.position.setUsage(THREE.DynamicDrawUsage); cloth = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: words.t, side: THREE.DoubleSide, roughness: 0.9, emissive: 0xffffff, emissiveMap: words.t, emissiveIntensity: 0.22 })); cloth.frustumCulled = false; cloth.name = 'banner'; group.add(cloth);
  }
  function fly(t) {
    const a = t * 0.105 + 0.6, n = Math.floor(a / TAU + 0.5), seen = storm.value < 0.45; if (n !== lap) { lap = n; writeBanner(n < 0 ? 0 : n); }      // the words change behind the west houses
    plane.visible = cloth.visible = seen; if (!seen) return;
    const spot = (b, o) => o.set(Math.sin(b) * CIRCLE, HIGH + Math.sin(b * 3 + 1) * 2.2, Math.cos(b) * CIRCLE);
    spot(a, plane.position); plane.rotation.set(Math.sin(t * 0.7) * 0.03, a + PI / 2, -0.12 + Math.sin(t * 0.9) * 0.05, 'YXZ'); prop.material.opacity = 0.18 + 0.05 * Math.sin(t * 90);
    const p = cloth.geometry.attributes.position, no = cloth.geometry.attributes.normal;
    for (let i = 0; i <= 40; i++) {                        // the text starts right behind the plane
      const s = TOW + i / 40 * WIDE; spot(a - s / CIRCLE, v1); const w = Math.sin(s * 0.62 + t * 5) * 0.55 * (0.25 + i / 40), r = 1 + w / CIRCLE, dy = Math.sin(s * 0.33 + t * 2.6) * 0.35 - 0.3, sl = Math.cos(s * 0.62 + t * 5) * 0.34, th = a - s / CIRCLE;
      for (const k of [0, 1]) { const j = i + k * 41; p.setXYZ(j, v1.x * r, v1.y + dy + (k ? -1.55 : 1.55), v1.z * r); no.setXYZ(j, -Math.sin(th) + Math.cos(th) * sl, 0.1, -Math.cos(th) - Math.sin(th) * sl); }
    }
    p.needsUpdate = no.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the robot mower: it has a schedule
  const mower = new THREE.Group(), led = new THREE.Color(); let lamp = null, mz = -7, way = -1, spin = 0, last = 0;
  {
    const S = soup(); S.add('srfw_paint', G.ball(0.42, 0, 0.16, 0, 0.55, 18).scale(0.82, 1, 1.1), 0x3f8f4a).add('srfw_paint', G.cyl(0.4, 0.37, 0.14, 18, 0, 0.06).scale(0.86, 1, 1.12), 0x24272b).add('srfw_snow', G.ball(0.3, 0, 0.32, -0.04, 0.34, 14), 0xffffff).add('srfw_paint', G.cyl(0.012, 0.01, 1.35, 5, 0, 0.3, -0.3), 0xc7ced4).add('srfw_paint', G.box(0.012, 0.2, 0.32, 0, 1.55, -0.47), 0xff7a1c);
    for (const s of [-1, 1]) S.add('srfw_paint', new THREE.CylinderGeometry(0.17, 0.17, 0.09, 14).rotateZ(PI / 2).translate(s * 0.36, 0.16, -0.18), 0x1d1e22); S.add('glow_ff3a22', G.box(0.2, 0.05, 0.03, 0, 0.23, 0.44), 0xffffff);
    const g = S.done('mower', { cast: true }); mower.add(g); lamp = g.children.find(c => /^glow/.test(c.material.name)); if (lamp) led.copy(lamp.material.color); group.add(mower);
  }
  function mow(dt, t) {
    // Up and down the west verge, along the fence. It stops to think at both ends.
    if (spin > 0) { spin -= dt; if (spin <= 0) way = -way; } else { mz += way * dt * 0.34; if (mz < -23.4 && way < 0 || mz > -6.4 && way > 0) spin = 2.4; }
    const x = -18.72 + Math.sin(mz * 0.9) * 0.14, turn = spin > 0 ? smooth(1.9, 0.4, spin) : 0, y = top(x, mz); mower.position.set(x, y - 0.03, mz); mower.rotation.set((top(x, mz - way * 0.3) - top(x, mz + way * 0.3)) * way * -0.0 + Math.sin(t * 9) * 0.012, (way > 0 ? 0 : PI) + turn * PI, Math.sin(t * 7.3) * 0.015, 'YXZ');
    if (lamp) lamp.material.color.copy(led).multiplyScalar(t % 1.4 < 0.7 ? 1 : 0.12);
    if (Math.abs(mz - last) > 0.2) { last = mz; snow?.stamp?.(x, mz, 0.27, 0.05, 0, way, 'furrow'); }
  }

  // ---------------------------------------------------------------- once a frame
  let odd = 0;
  function update(dt, t, st) {
    clock.value = t % 4096; storm.value += ((engine.fx?.storm ?? st?.storm ?? 0) - storm.value) * (1 - Math.exp(-dt * 2)); const s = storm.value;
    lit.uSun.value.copy(engine.sun.position).sub(engine.sun.target.position).normalize(); lit.uWarm.value.setRGB(mix(1.35, 0.62, s), mix(0.78, 0.70, s), mix(0.5, 0.86, s)); lit.uCool.value.setRGB(mix(0.36, 0.5, s), mix(0.36, 0.58, s), mix(0.58, 0.72, s));
    odd += dt; if (detail || odd > 0.031) { for (const d of dancers) dance(d, odd); odd = 0; }
    // the goose breathes, and leans on the wind
    const gust = Math.sin(t * 0.83) * 0.6 + Math.sin(t * 1.9 + 1) * 0.4; big.rotation.z = -0.012 * (1 + s * 3) + gust * 0.011 * (1 + s * 2); big.rotation.x = Math.sin(t * 0.61 + 2) * 0.012 * (1 + s * 2); const puff = 1 + Math.sin(t * 1.3) * 0.006; big.scale.set(puff, 1 + Math.sin(t * 1.3 + 0.8) * 0.005, puff);
    glowPools.material.opacity = Math.max(0, 1 - s * 1.15); glowPools.visible = s < 0.86;
    const a = t * 5.2, l = Math.max(0, Math.sin(a)) ** 3, r = Math.max(0, -Math.sin(a)) ** 3; halos.forEach((h, i) => { const k = i ? r : l; h.scale.setScalar(0.35 + 1.15 * k); h.material.opacity = 0.12 + 0.75 * k; });
    const h = halos[l > r ? 0 : 1].position; beacon.position.set(h.x + Math.sin(a * 0.5) * 0.7, h.y + 0.5, h.z + Math.cos(a * 0.5) * 0.7); beacon.intensity = 16 * Math.max(l, r);
    flutter(dt, t); fly(t); mow(dt, t); writeBoard(st);
  }
  function event(e) {
    const st = kit.app?.state;
    if (e.type === 'hit') { const by = st?.players?.[e.by]?.team; const d = dancers[by]; if (d) d.wild = Math.min(1.5, d.wild + 0.9); if (Math.abs(e.x - 17) + Math.abs(e.z) < 26) scared = Math.max(scared, 9); }
    else if (e.type === 'phase' && e.phase === 'fight') scared = 14;
    else if (e.type === 'roundWon' || e.type === 'matchWon') { for (const d of dancers) { d.want = d.team === e.team ? 1 : 0.06; if (d.team === e.team) d.wild = 3; } }
    else if (e.type === 'phase' && (e.phase === 'prep' || e.phase === 'warmup')) for (const d of dancers) d.want = 1;
  }
  update(0, 0, null);
  return { group, update, event, dispose() { for (const m of own) m.dispose(); birds.length = dancers.length = 0; } };
}
