// Forecast of the Director: a small personal cloud, worn as a hat. It sits in a gold coronet whose points are the marks of a weather front
// (blue teeth for cold, red halves for warm). The umbrella that comes with it covers the cloud, not the wearer, and the cloud knows it.
// The line off the Director's chart falls out of it as lightning. What moves is the rain: past the sides and the back, never the face.
// The seat is the Veil's: heads end anywhere from .37 (bare hair) to .52 (a hood over brass), so the cloud hides every crown, the
// coronet lies at the widest place of the hood, and a band under it closes the gap down to bare hair.
const D = Math.PI / 180, ZC = -.02;
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sum = (...l) => [0, 1, 2].map(i => l.reduce((s, [v, k]) => s + v[i] * k, 0)), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const round = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r + ZC];      // a: 0 in front, 90 degrees at the hero's left

// ---- the cloud: puffs [x, y, z, radius]; the first is the one with the face
const PUFFS = [[0, .6, .13, .18], [.222, .6, .125, .14], [-.218, .59, .125, .133], [.3, .605, -.08, .12], [-.285, .6, -.09, .12], [.14, .6, -.22, .15], [-.13, .595, -.23, .145],
  [.13, .665, -.03, .15], [-.1, .67, -.05, .15], [0, .58, -.05, .24], [0, .555, ZC, .262]];
const FLAT = .54;      // under this a cloud is flat
const RIM = .275, RY = .425;
const SHAFT = unit([.2, .85, -.36]), ROOT = [.07, .69, -.06], TOP = .285;

function hat(k) {
  const T = k.THREE, { mix } = k, AIR = { surface: 'snow' }, GOLD = { surface: 'gold' }, HOT = { glow: .45 };
  const gold = (x, y, z, nx, ny) => mix('#d0822a', '#ffeb9c', .5 + .55 * ny);
  // a sheet of nu by nv squares through f(u, v); side 1 or -1. color(u, v)
  const skin = (nu, nv, f, color, side = 1, o = AIR) => {
    const p = [], uv = [], ix = [], w = nu + 1; let n = 0;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i / nu, j / nv)); uv.push([i / nu, j / nv]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + w; for (const t of [[a, a + 1, b], [a + 1, b + 1, b]]) { const [q, r, s] = t.map(i => p.slice(i * 3, i * 3 + 3)); if (Math.min(far(q, r), far(r, s), far(q, s)) > 1e-6) ix.push(...(side > 0 ? t : [t[0], t[2], t[1]])); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    k.add(g, { ...o, color: () => color(...uv[ix[n++]]) });
  };

  // ---- puffs: only what can be seen of each, dark in the creases, night underneath and white on top, warm where the sun is
  const sit = ([x, y, z]) => { if (y >= FLAT) return [x, y, z]; const d = FLAT - y, q = wave(0, .09, d); return [x * (1 - .32 * q), FLAT - Math.min(.085, d), ZC + (z - ZC) * (1 - .28 * q)]; };
  PUFFS.forEach(([cx, cy, cz, r], me) => {
    const last = me === PUFFS.length - 1;
    const g = k.ball(r, me ? 11 : 14, me ? 7 : 9).rotateZ(me ? .5 * me : 0).toNonIndexed(), P = g.attributes.position, N = g.attributes.normal, pos = [], nor = [];
    const inside = p => PUFFS.reduce((m, [x, y, z, q], i) => i === me ? m : Math.min(m, far(p, [x, y, z]) - q), 9);
    for (let i = 0; i < P.count; i += 3) {
      const t = [0, 1, 2].map(j => [P.getX(i + j) + cx, P.getY(i + j) + cy, P.getZ(i + j) + cz]);
      if (t.every(p => inside(p) < -.004) || t.every(p => p[1] < (last ? RY : FLAT - .1))) continue;
      const s = last ? t : t.map(sit); if (Math.min(far(s[0], s[1]), far(s[1], s[2]), far(s[0], s[2])) < 1e-5) continue;
      s.forEach((p, j) => { pos.push(...p); nor.push(...unit([N.getX(i + j), N.getY(i + j) - .8 * wave(FLAT + .03, FLAT - .06, t[j][1]), N.getZ(i + j)])); });
    }
    const out = new T.BufferGeometry(); out.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    k.add(out, { ...AIR, color: (x, y, z, nx, ny) => {
      const c = mix(mix('#2c2a8c', '#7f9fff', wave(.46, .61, y + ny * .03)), '#f1f3ff', wave(.55, .72, y + ny * .07));
      c.lerp(new T.Color('#ffc58a'), .6 * wave(.3, .1, far([x, y, z], SUN) - .08)); return c.lerp(new T.Color('#6f78d8'), .75 * wave(.045, -.01, inside([x, y, z])));
    } });
  });

  // ---- its face: pleased. Drawn on the first puff
  const on = (x, y, out = 0) => { const [cx, cy, cz, r] = PUFFS[0], q = r + out; return [cx + x, cy + y, cz + Math.sqrt(q * q - x * x - y * y)]; };
  const INK = { ...AIR, color: '#1c1a52' };
  for (const s of [1, -1]) {
    k.add(k.tube([[-.036, -.008], [-.021, .015], [0, .024], [.021, .015], [.036, -.008]].map(([x, y]) => on(s * .078 + x, .03 + y, .002)), .0125, 5, 3), INK);
    k.add(k.ball(.031, 7, 4), { ...AIR, at: on(s * .118, -.022, -.006), rot: [0, s * 38, 0], scale: [1, .62, .4], color: '#ff8fa8' });
  }
  k.add(k.tube([[-.04, -.03], [-.022, -.05], [0, -.056], [.026, -.047], [.047, -.02]].map(([x, y]) => on(x, y, .002)), .0115, 6, 3), INK);

  // ---- the band, the hoop, and the front along it
  skin(18, 2, (u, v) => round(u * 2 * Math.PI, [.208, .226, RIM][Math.round(v * 2)], [.31, RY - .004, RY][Math.round(v * 2)]), (u, v) => mix('#3350e0', '#171a6e', v * 1.5));
  skin(18, 1, (u, v) => round(u * 2 * Math.PI, .204 + .006 * v, .282 + .03 * v), (u, v) => mix('#d98a2c', '#ffdf80', v));
  skin(16, 1, (u, v) => round(u * 2 * Math.PI, .2 * (1 - v), .285 + .05 * v), () => '#121036', -1);
  k.add(k.ring(RIM, .019, 24, 4), { ...GOLD, at: [0, RY, ZC], rot: [90, 0, 0], color: gold });
  const TOOTH = [[-.06, 0], [.06, 0], [0, .115]], HALF = Array.from({ length: 7 }, (_, i) => [.056 * Math.cos(i / 6 * Math.PI), .08 * Math.sin(i / 6 * Math.PI)]);
  for (let i = 0; i < 12; i++) {
    const a = (i + .5) * 30, cold = i % 2, at = round(a * D, RIM + .006, RY + .006), m = new T.Matrix4().makeRotationFromEuler(new T.Euler(36 * D, a * D, 0, 'YXZ')).setPosition(...at);
    k.add(k.plate(cold ? TOOTH : HALF, .024, .007).applyMatrix4(m), { ...AIR, color: (x, y) => cold ? mix('#0a62e8', '#5fe0ff', wave(.42, .52, y)) : mix('#d8102e', '#ff7448', wave(.42, .5, y)) });
  }

  // ---- the umbrella: eight panels in the Director's stripe, its shaft held by a puff
  const X = unit(cross(SHAFT, [0, 0, 1])), Y = cross(SHAFT, X), RS = .29, crown = sum([ROOT, 1], [SHAFT, TOP - RS]);
  const dome = (a, v, out = 0) => { const th = v * 66 * D, r = (RS + out) * Math.sin(th), c = Math.cos(a * 4) ** 2, b = 1 - .06 * (1 - c) * v; return sum([crown, 1], [X, Math.cos(a) * r * b], [Y, Math.sin(a) * r * b], [SHAFT, (RS + out) * Math.cos(th) + .035 * (1 - c) * v ** 3]); };
  for (let i = 0; i < 8; i++) for (const s of [1, -1]) skin(3, 2, (u, v) => dome((i + u) * 45 * D, v, s * .002), (u, v) => {
    const c = i % 2 ? mix('#fff1d0', '#ffffff', v) : mix('#0f2fa8', '#3f86ff', v); return s > 0 ? c : c.multiplyScalar(.72); }, s);
  for (let i = 0; i < 8; i++) k.add(k.gem(.016), { ...GOLD, at: dome(i * 45 * D, 1.02), color: '#ffdf80' });
  k.add(k.tube([sum([ROOT, 1], [SHAFT, -.06]), sum([ROOT, 1], [SHAFT, TOP * .5]), sum([ROOT, 1], [SHAFT, TOP + .055])], u => u > .95 ? .004 : u > .84 ? .018 : .0135, 7, 4), { ...GOLD, color: gold });

  // ---- the sun, and the falling line
  k.add(k.ball(.092, 11, 7), { ...HOT, at: SUN, color: (x, y) => mix('#ff9a1a', '#ffe65c', wave(SUN[1] - .09, SUN[1] + .08, y)) });
  const Q = new T.Quaternion().setFromEuler(new T.Euler(-8 * D, -28 * D, 0));
  for (let i = 0; i < 10; i++) { const g = k.turn([[.032, .098], [0, .155 + (i % 2) * .03]], 4); g.rotateZ(i * 36 * D).applyQuaternion(Q); k.add(g, { ...HOT, at: SUN, color: i % 2 ? '#ffb52a' : '#ff8a1c' }); }
  const L = [[-.035, .15], [.04, -.085], [-.05, -.12], [-.004, -.245]], W = .031, dir = (a, b) => unit([b[0] - a[0], b[1] - a[1]]), edge = s => L.map((p, i) => { const a = dir(L[Math.max(0, i - 1)], L[Math.max(1, i)]), b = dir(L[Math.min(2, i)], L[Math.min(3, i + 1)]), n = unit([a[1] + b[1], -a[0] - b[0]]), m = W / Math.max(.5, n[0] * a[1] - n[1] * a[0]); return [p[0] + s * n[0] * m, p[1] + s * n[1] * m]; });
  const e = dir(L[2], L[3]), n = [e[1], -e[0]], head = [[1, 0.078, -.014], [0, 0, .115], [-1, 0.078, -.014]].map(([s, w, l]) => [L[3][0] + n[0] * s * w + e[0] * l, L[3][1] + n[1] * s * w + e[1] * l]);
  k.add(k.plate([...edge(1), ...head, ...edge(-1).reverse()].reverse(), .036, .01), { ...HOT, at: [.35, .46, .12], rot: [0, 38, 0], color: (x, y, z, nx, ny, nz) => mix(mix('#ff3a24', '#d80a2c', wave(.12, .45, y)), '#ffb03a', Math.abs(nx * .62 + nz * .79) < .93 ? .55 : 0) });
}
const SUN = [-.295, .715, -.1];

// ---- the rain, in two turns
const FROM = .54, FALL = .48;
function rain(k) {
  [104, 138, 172, -154, -120, -86, -58].forEach((a, i) => k.add(k.turn([[0, -.03], [.0225, -.006], [0, .066]], 5), { part: 'motion', surface: i % 2 ? 'glass' : null, glow: .35, at: round(a * D, .385, FROM + .03 * ((i * 5) % 3 - 1)), color: (x, y) => k.mix('#38b8ff', '#e2fbff', wave(FROM - .05, FROM + .06, y)) }));
}

export default {
  id: 'sg_director_forecast', name: "Forecast of the Director", base: 'cloth_head', slot: 'head', cls: 'auditor',
  note: 'The umbrella covers the cloud. You were never covered.',
  sky: 'ocean',
  icon(K) {
    const { path, face, line, oval, repeat, star, group } = K;
    const drop = (x, y, s) => group('translate(' + x + ' ' + y + ') scale(' + s + ')', path('M0 -9Q6.4 0 5 4.4Q3.4 8 0 8Q-3.4 8 -5 4.4Q-6.4 0 0 -9Z', '#4cc4ff', 2.4) + face('M-2.6 1Q-2 -3 0 -5.6Q-.6 0 -1 4.6Q-3 4 -2.6 1Z', '#e8fbff'));
    const puffs = (g, c) => [[19, 53, 12.5], [80, 53, 12.5], [32, 42, 14], [67, 42, 14.5], [50, 50, 20.5]].map(([x, y, r]) => oval(x, y, r + g, r + g, c, 0)).join('');
    return group('translate(0 1)',
      // the umbrella, over the cloud and nobody else
      group('translate(60 32) rotate(15)', line('M0 8V-26', K.ink, 6.4) + line('M0 8V-27', '#ffc23a', 3) +
        path('M-32 2Q-30 -23 0 -24Q30 -23 32 2Q26.5 -3 21 1.5Q15.5 -4 10.5 1Q5 -4 0 1Q-5 -4 -10.5 1Q-15.5 -4 -21 1.5Q-26.5 -3 -32 2Z', '#2f6cf2', 3) +
        face('M-21 0Q-22 -15 -1 -22.600Q-11 -14 -10.5 -.8Q-15.5 -5 -21 0ZM0 -1Q0 -14 .4 -22.600Q11 -14 10.5 -.8Q5 -5 0 -1ZM30.400 -.6Q28 -18 5 -22.400Q22 -14 21.400 -.4Q26 -4 30.400 -.6Z', '#fff4d8') +
        line('M-10.5 0Q-11 -14 0 -23M0 0V-23M10.5 0Q11 -14 0 -23M-21 0Q-22 -16 0 -23M21 0Q22 -16 0 -23', K.ink, 1.3) + oval(0, -25, 2.6, 2.6, '#ffd76e', 1.8)) +
      // the sun
      group('translate(20 27)', path(repeat(10, i => { const a = i * Math.PI / 5 - .3, p = (r, b) => (Math.cos(b) * r).toFixed(1) + ' ' + (Math.sin(b) * r).toFixed(1); return (i ? 'L' : 'M') + p(17.5, a) + 'L' + p(11, a + .314); }) + 'Z', '#ff9d1e', 2.8) + oval(0, 0, 9.6, 9.6, '#ffdc48', 2) + face('M-6 -1Q-5 -6 1 -6.400Q-3 -4 -3.600 1Z', '#fffbd6')) +
      // the band and the hoop
      path('M27 70H73L69 87Q50 92 31 87Z', '#2a45d0', 3) + face('M30 72H40L41 88Q35 87.5 32 86Z', '#5f86ff') + line('M31.5 85Q50 89.5 68.5 85', '#ffc93e', 3.4) +
      // the cloud
      puffs(2.8, K.ink) + path('M20 62H80L74 71H26Z', '#3d3cae', 3) + puffs(0, '#8fa8ff') +
      [[17, 50, 9], [82, 50, 8.5], [31, 39.5, 11], [68.5, 39.5, 11]].map(([x, y, r]) => oval(x, y, r, r, '#f4f6ff', 0)).join('') + face('M23 34Q29 28 38 32Q30 36 28 46Q18 44 12 53Q10 42 20 41Q20 37 23 34Z', '#ffd9b0') + oval(50, 50, 20.5, 20.5, '#8fa8ff', 0) + oval(50, 47.5, 18.5, 18.5, '#fbfcff', 0) +
      // pleased
      line('M37.5 49Q42 41.5 46 48M55 48Q59 41.5 63.5 49', '#1c1a52', 3.4) + line('M44 54.5Q51 61.5 58 53.5', '#1c1a52', 3) + oval(37.5, 55, 3.8, 2.5, '#ff8fa8', 0) + oval(64.5, 55, 3.8, 2.5, '#ff8fa8', 0) +
      // the front: cold, warm, cold
      repeat(5, i => group('translate(' + [23, 36.5, 50, 63.5, 77][i] + ' ' + [71, 73, 73.600, 73, 71][i] + ') rotate(' + (i - 2) * 11 + ')', i % 2 ? path('M-6.600 0Q-6.600 -9.600 0 -9.600Q6.600 -9.600 6.600 0Z', '#f0303a', 2.2) : path('M-7 0L0 -13L7 0Z', '#35b8ff', 2.2))) +
      line('M17 69.5Q50 78.5 83 69.5', K.ink, 7) + line('M17 69.5Q50 78.5 83 69.5', '#ffc93e', 3.6) +
      // the falling line
      path('M80 57L89 59L87.5 69.5L93.5 73L89 82L94 84.5L81.5 95L79 79.5L83.5 81L85 76L78 72Z', '#ff2f2a', 2.8) + face('M82.5 60L86 60.800L84.5 70.5L89.5 73.5L87 78.5L87.400 74.5L81 71Z', '#ff9a4a') +
      drop(11, 76, .95) + drop(21, 88, .8)) + star(92, 14, .6) + star(7, 46, .5);
  },
  wear: [{ on: 'head', at: [0, -.01, 0], build(k) { hat(k); return {}; } },
    { on: 'head', at: [0, -.01, 0], build(k) { rain(k); return { pivot: [0, 0, 0], animate({ t, power, pivot }) {
      pivot.children.forEach((m, i) => { const f = (t * .8 + i * .5) % 1, land = wave(.93, 1, f), long = wave(0, .12, f) * (1 - land) * (1 + power) + .02;      // grows out of the cloud, falls, goes flat where it lands
        m.scale.set(1 + .04 * land, long, 1 + .04 * land); m.visible = f < .97; m.position.y = FROM * (1 - long) - FALL * f ** 1.5; });
    } }; } }],
};
