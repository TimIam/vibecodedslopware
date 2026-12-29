// The Tube of Saint Fluorescent: a strip light torn out of the ceiling and kept as a relic, in a gothic window of cream enamel.
// Gold hands pray with the tube between them; the guard is a shop shelf used as an altar. The moth is the moving part.
// The boss's one joke is the weapon's too: every time the light goes out, the moth is closer when it comes back.
const R = 0.05, HOME = [0, 0.62, 0], LOOP = 9;
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// The enamel frame, bottom to top: [y, outer x, inner x]
const RAIL = [[.128, .1, .064], [.2, .116, .076], [.34, .13, .088], [.47, .141, .098], [.57, .147, .104], [.65, .138, .096], [.72, .117, .077], [.785, .086, .05], [.835, .056, .034]];
const rail = y => { let i = 1; while (i < RAIL.length - 1 && RAIL[i][0] < y) i++; const a = RAIL[i - 1], b = RAIL[i], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))); return a.map((v, j) => v + (b[j] - v) * t); };
const RIBS = [.375, .565];

function build(k) {
  const T = k.THREE, mix = k.mix;
  // rings of points joined into a skin, closed at both ends, hard edged, always facing out
  const loft = rings => {
    const out = [], mid = r => r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length, s[2] + p[2] / r.length], [0, 0, 0]), M = rings.map(mid);
    const tri = (a, b, c, m) => {
      const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const d = n[0] * ((a[0] + b[0] + c[0]) / 3 - m[0]) + n[1] * ((a[1] + b[1] + c[1]) / 3 - m[1]) + n[2] * ((a[2] + b[2] + c[2]) / 3 - m[2]);
      out.push(...a, ...(d < 0 ? c : b), ...(d < 0 ? b : c));
    };
    for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1], m = M[i].map((v, j) => (v + M[i + 1][j]) / 2); for (let j = 0; j < a.length; j++) { const n = (j + 1) % a.length; tri(a[j], a[n], b[n], m); tri(a[j], b[n], b[j], m); } }
    const all = mid(M); for (const [r, m] of [[rings[0], M[0]], [rings.at(-1), M.at(-1)]]) for (let j = 1; j < r.length - 1; j++) tri(r[0], r[j], r[j + 1], all);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out, 3)); g.computeVertexNormals(); return g;
  };
  const GLOW = { glow: 2.1 }, ENAMEL = 'paint_worn';
  const gold = (y0, h) => (x, y, z, nx, ny, nz) => mix(mix('#c25a04', '#ffb70a', (y - y0) / h * .8 + .3), '#ffe35a', Math.max(0, ny) * .7 + Math.max(0, Math.abs(nz) - .7) * .9).multiplyScalar(1.45);      // bare gold is dark without a sky to mirror

  // ---- the tube: pale at the heart, greener to the sides, burnt violet and black at both ends, a hot filament showing through
  const tube = (x, y, z, nx) => {
    const end = Math.min(y - .19, .812 - y), swirl = Math.sin(Math.atan2(z, x) * 2 + y * 30) * .5 + .5;
    const c = mix(mix('#a6a17c', '#a5955a', swirl), '#7f7a34', Math.pow(Math.abs(nx), 2.4) * .8);
    return c.lerp(new T.Color('#5c8030'), .75 * wave(.14, .1, end)).lerp(new T.Color('#5a2c82'), .95 * wave(.1, .07, end)).lerp(new T.Color('#160b1e'), wave(.056, .025, end));
  };
  k.add(k.turn([.14, .215, .248, .256, .29, .36, .5, .64, .71, .746, .754, .787, .815].map(y => [R, y]), 12), { ...GLOW, color: tube });
  k.add(k.ring(R + .0005, .0045, 12, 3), { ...GLOW, at: [0, .748, 0], rot: [90, 0, 0], color: '#d85206' });

  // ---- the gothic frame: two enamel blades leaning together over the tube, spurred like a steeple, chipped to bare metal
  const chip = (y, s) => .5 + .5 * Math.sin(y * 71 + s * 2) * Math.sin(y * 29 + s);
  const EDGE = [[.128, 0], [.2, 0], [.262, 0], [.3, .034], [.306, .002], [.38, 0], [.44, 0], [.482, .038], [.489, .002], [.555, 0], [.61, 0], [.655, .036], [.662, .002], [.72, 0], [.785, 0], [.835, 0]];
  for (const s of [1, -1]) {
    k.add(loft(EDGE.map(([y, spur]) => { const [, o, n] = rail(y), w = o - n, p = (q, z) => [(n + w * q) * s, y, z]; return [p(0, .017), p(.35, .028), p(.74, .022), [(o + spur) * s, y + spur * .35, 0], p(.74, -.022), p(.35, -.028), p(0, -.017)]; })),
      { surface: ENAMEL, color: (x, y, z, nx, ny, nz) => {
        const [, o, n] = rail(y), u = (Math.abs(x) - n) / (o - n), rim = u > .6 && (Math.abs(nx) > .72 || Math.abs(ny) > .3);
                if (rim) return mix(mix('#d06400', '#ffae00', wave(.1, .5, y)), '#ffe04a', u > .9 ? .7 : 0);      // gilt along the edge and the spurs
        if (u > 1.1) return '#ffb81e';
        if (u < .1) return mix('#7d3f24', '#e0983a', wave(.2, .8, y));                    // the fold behind the glass
        return mix(mix('#c08c50', '#fff4cc', wave(.12, .28, y)), '#b9824e', wave(.86, 1, chip(y, s)) * .55);
      } });
    // stained glass between frame and tube, swept up like the veins of a leaf: violet at the hands, green at the point
    const panes = [[.14, .235, '#2c1080'], [.245, .33, '#5c1cc0'], [.34, .42, '#9a2290'], [.43, .51, '#4c1cbe'], [.52, .59, '#0b6a6a'], [.6, .665, '#1a8a48'], [.675, .75, '#6e9a22']];
    panes.forEach(([a, b, hue], i) => {
      const q = (y, u) => { const [, , n] = rail(y), x0 = R - .01; return [(x0 + (n + .008 - x0) * u) * s, y + .035 * (.5 - u), 0]; }, A = q(a, 0), B = q(a, 1), C = q(b, 1), D = q(b, 0), m = [0, 1, 2].map(j => (A[j] + B[j] + C[j] + D[j]) / 4), P = [];
      for (const f of [1, -1]) { const M = [m[0], m[1], f * .013], c = [A, B, C, D].map(v => [v[0], v[1], f * .004]); for (let j = 0; j < 4; j++) { const u = c[j], v = c[(j + 1) % 4]; P.push(...u, ...(f * s > 0 ? v : M), ...(f * s > 0 ? M : v)); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
      k.add(g, { ...GLOW, color: (x, y, z) => mix(hue, '#ffe08a', Math.abs(z) > .006 ? .22 : 0).multiplyScalar(.72) });
      if (i) { const [, , n] = rail(a - .005), w = n - R + .02; k.add(new T.BoxGeometry(w, .0105, .02), { surface: 'iron', at: [(R - .008 + w / 2) * s, a - .005, 0], rot: [0, 0, -35 * s], color: '#4f3f66' }); }
    });
  }

  // ---- two broad gold hoops, pointed over the tube like church windows, a violet stone at each point
  for (const y of RIBS) {
    const [, o] = rail(y), x = o * .86;
    for (const f of [1, -1]) {
      for (const s of [1, -1]) k.add(loft([[x, y - .03, .02, .011], [x * .72, y - .014, .046, .013], [x * .34, y + .014, .062, .014], [0, y + .046, .067, .017]].map(([a, b, c, h]) => [[a * s, b - h, f * (c - .006)], [a * s, b - h * .5, f * (c + .006)], [a * s, b + h * .5, f * (c + .006)], [a * s, b + h, f * (c - .006)]])), { surface: 'gold', color: gold(y - .05, .11) });
      k.add(k.gem(.019), { surface: 'gold', at: [0, y + .05, f * .07], scale: [1, 1.5, .7], color: (a, b) => mix('#6a1fd0', '#f0b8ff', (b - y - .03) * 22) });
    }
  }

  // ---- the hands: cupped round the tube, eight fingers up the front of it, the thumbs behind
  const around = (deg, r, y) => { const a = deg * Math.PI / 180; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  for (const s of [1, -1]) {
    const skin = (x, y, z, nx, ny, nz) => { const l = Math.hypot(x, z) || 1, side = Math.abs(nx * -z + nz * Math.abs(x) * Math.sign(x || 1)) / l; return mix(mix('#c96206', '#ffbe14', wave(.13, .26, y)), '#ffd23a', Math.max(0, ny) * .5 + wave(.26, .33, y) * .4).lerp(new T.Color('#7e2c06'), .8 * wave(.5, .95, side)).multiplyScalar(1.4); };
    const HAND = { surface: 'gold', color: skin, scale: [s, 1, 1] };
    // the palm: a thick curved slab hugging the glass
    k.add(loft([[.128, 50, .064], [.16, 62, .07], [.215, 68, .071]].map(([y, w, r]) => [...[-1, -.4, .4, 1].map(u => around(u * w + 18, r, y)), ...[1, -1].map(u => around(u * w + 18, .045, y))])), HAND);
    const digit = (deg, y0, h, r, tip) => k.add(loft([0, .5, .9, 1].map((u, i) => { const w = r * [1, 1.04, .84, .34][i], a = (deg + (tip - deg) * u), c = around(a, .061 - .002 * u, y0 + h * u), d = a * Math.PI / 180; return [0, 1, 2, 3, 4].map(j => { const q = j / 5 * Math.PI * 2, e = Math.cos(q) * w, g = Math.sin(q) * w; return [c[0] + Math.cos(d) * e - Math.sin(d) * g, c[1], c[2] + Math.sin(d) * e + Math.cos(d) * g]; }); })), HAND);
    for (const [deg, h] of [[2, .072], [27, .1], [52, .125], [77, .14]]) digit(deg, .205, h, .0145, deg * .97);
    digit(-34, .16, .1, .018, -62);
  }
  // one cuff for both
  k.add(k.turn([[.06, .1], [.086, .12], [.083, .138], [.066, .144]], 9), { surface: 'gold', color: gold(.11, .035) });
  // ---- the plug end for a point: a crimped cap and two long pins
  k.add(k.turn([[.052, .79], [.063, .797], [.063, .815], [.054, .821], [.052, .845], [.04, .868], [0, .872]], 10), { surface: 'iron', color: (x, y, z, nx) => mix(mix('#77749a', '#f6f8ff', wave(.79, .86, y)), '#ffffff', Math.max(0, -nx) * .3) });
  for (const s of [1, -1]) k.add(k.turn([[.019, 0], [.018, .014], [.013, .02], [.0145, .084], [0, .128]], 5), { surface: 'gold', at: [.0225 * s, .862, 0], color: gold(.85, .13) });

  // ---- the altar: one shop shelf, its ticket rails, and the slotted uprights it was torn from
  k.add(k.plate([[-.166, .112], [-.09, .1], [.09, .1], [.166, .112], [.168, .128], [.09, .122], [-.09, .122], [-.168, .128]], .112, .006), { surface: ENAMEL, color: (x, y, z, nx, ny) => mix(mix('#9a6a38', '#fff0cc', Math.max(0, ny) * .7 + .3), '#7a4a24', wave(.09, .05, Math.abs(x)) * .5) });
  for (const f of [1, -1]) {
    k.add(k.plate([[-.166, .1], [-.09, .088], [.09, .088], [.166, .1], [.168, .132], [.09, .121], [-.09, .121], [-.168, .132]], .012, .004), { surface: ENAMEL, at: [0, 0, f * .058], color: (x, y, z, nx, ny) => mix(mix('#3a1378', '#8a3fe0', (y - .09) * 26), '#d9a8ff', Math.max(0, ny) * .7) });
    // three tickets; one has been let go
    for (const [x, y, r, c] of [[-.112, .106, 6, '#fff3cf'], [.1, .102, -13, '#ffd23a']]) k.add(new T.BoxGeometry(.05, .03, .006), { surface: ENAMEL, at: [x * f, y, f * .066], rot: [0, 0, r * f], color: (a, b) => mix('#c98a3a', c, (b - y + .013) * 70) });
  }
  // (the one on the hero's side snapped off short, which also keeps it out of his helmet)
  for (const s of [1, -1]) {
    const lean = s > 0 ? -11 : -19, slot = y => [[-.007, y], [.008, y], [.008, y + .034], [-.007, y + .034]].reverse();
    k.add(k.plate([[-.017, -.052], [0, -.066], [.017, -.052], ...(s > 0 ? [[.017, .034], [.004, .05], [-.004, .04], [-.017, .06]] : [[.017, .056], [.042, .068], [.04, .09], [.012, .104], [-.017, .096]])], .07, .005, { holes: (s > 0 ? [] : [-.034, .026]).map(slot) }), { surface: 'iron', at: [.178 * s, .112, 0], rot: [0, 0, lean * s], scale: [s * 1.12, 1.1, 1.05], color: (x, y, z, nx, ny) => mix(mix('#4b4a72', '#c9d2ee', wave(.05, .2, y)), '#ffffff', Math.max(0, ny) * .5) });
  }
  // candles, burnt down unevenly, and what has run off the shelf
  for (const [x, z, h] of [[.143, .025, .084], [.13, -.028, .046], [-.13, .027, .05], [-.142, -.024, .098]]) {
    const y = .122;
    k.add(k.turn([[.025, 0], [.019, .013], [.0175, h * .7], [.0215, h * .86], [.017, h], [0, h - .008]], 7), { surface: ENAMEL, at: [x, y, z], color: (a, b) => mix('#c0601c', '#ffd98c', wave(-.02, h, b - y)) });
    k.add(k.turn([[0, -.004], [.0145, .014], [.0095, .036], [0, .066]], 6), { ...GLOW, at: [x, y + h, z], rot: [0, 0, x * 60], color: (a, b) => mix('#e04a08', '#d8b04a', wave(.044, .01, b - y - h)) });
    const f = Math.sign(z); k.add(k.turn([[0, -.05], [.011, -.04], [.008, -.02], [.013, .018]], 5), { surface: ENAMEL, at: [x - .004, y, f * .068], color: (a, b) => mix('#d9822a', '#ffdf98', (b - y + .05) * 20) });
  }

  // ---- grip wound in violet flex; the starter can for a pommel; the light's own pull chain, with its bead
  const coil = []; for (let i = 0; i <= 10; i++) coil.push([i % 2 ? .0264 : .0212, -.108 + i * .02]);
  k.add(k.turn(coil, 7), { surface: ENAMEL, color: (x, y, z) => mix('#2a0f5c', '#8f58e6', (Math.hypot(x, z) - .0205) * 200) });
  k.add(k.turn([[.024, -.121], [.036, -.114], [.036, -.104], [.025, -.096]], 9), { surface: 'gold', color: gold(-.122, .03) });
  k.add(k.turn([[0, -.19], [.027, -.19], [.033, -.184], [.033, -.128], [.026, -.118]], 8), { surface: 'iron', color: (x, y, z, nx) => (y > -.172 && y < -.14 ? mix('#fff0c4', '#ffffff', -nx) : mix('#66708f', '#f2f6ff', (y + .19) * 12 - nx * .2)) });
  for (const s of [1, -1]) k.add(k.turn([[0, -.018], [.008, -.016], [.006, 0]], 6), { surface: 'gold', at: [.014 * s, -.188, 0], color: '#ffd070' });
  const chain = new T.CatmullRomCurve3([[-.16, .08, 0], [-.158, .02, 0], [-.135, -.07, 0], [-.085, -.135, 0], [-.036, -.158, 0]].map(p => new T.Vector3(...p)));
  for (let i = 0; i <= 9; i++) { const p = chain.getPointAt(i / 9); k.add(k.gem(.0175), { surface: 'gold', at: p.toArray(), color: gold(p.y - .01, .02) }); }
  k.add(k.tube([[-.085, -.135, 0], [-.088, -.165, 0], [-.088, -.185, 0]], .0045, 2, 5), { surface: 'gold', color: '#d98a2c' });
  k.add(k.turn([[0, -.066], [.014, -.058], [.021, -.038], [.016, -.014], [.008, 0], [0, 0]], 9), { surface: ENAMEL, at: [-.088, -.178, 0], color: (x, y) => mix('#c21f5a', '#ff9ac0', (y + .24) * 17) });

  // ---- the moth, built around HOME with its back to +z: pink wings barred yellow, a yellow fur coat, enormous feelers
  const wing = (s, root, rim, z0, col) => {
    const P = [], at = (j, q) => { const x = root[0] + (rim[j][0] - root[0]) * q, y = root[1] + (rim[j][1] - root[1]) * q; return [x * s, HOME[1] + y, z0 + Math.abs(x) * .42]; }, qs = [0, .45, .72, 1], C = [];
    for (let j = 0; j < rim.length - 1; j++) for (let i = 0; i < 3; i++) for (const t of i ? [[[j, i], [j, i + 1], [j + 1, i + 1]], [[j, i], [j + 1, i + 1], [j + 1, i]]] : [[[j, 0], [j, 1], [j + 1, 1]]]) for (const f of [1, -1]) for (const [a, b] of f * s > 0 ? t : [t[0], t[2], t[1]]) { const p = at(a, qs[b]); p[2] += f * .0012; P.push(...p); C.push(b); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); let i = 0;
    k.add(g, { surface: 'feather', part: 'motion', color: () => col[C[i++]] });
  };
  for (const s of [1, -1]) {
    wing(s, [.004, .012], [[.02, .03], [.06, .078], [.098, .098], [.116, .09], [.112, .062], [.088, .024], [.05, .002], [.012, .0]].reverse(), .006, ['#ff2f88', '#ffe98a', '#ffd23c', '#f0206e']);
    wing(s, [.004, .004], [[.02, .008], [.062, .006], [.082, -.016], [.078, -.048], [.052, -.066], [.026, -.052], [.006, -.02]].reverse(), .001, ['#ffe07a', '#ffef9e', '#ff7ab4', '#e01e74']);
    k.add(k.gem(.0105), { surface: 'feather', part: 'motion', at: [.076 * s, HOME[1] + .056, .041], scale: [1, 1.2, .5], color: '#5a1070' });
  }
  const FUR = { surface: 'fur', part: 'motion' };
  k.add(k.turn([[0, -.056], [.012, -.046], [.019, -.022], [.017, -.002], [.025, .016], [.017, .036]], 7), { ...FUR, at: [0, HOME[1], .004], color: (x, y) => mix(Math.sin((y - HOME[1]) * 330) > .2 && y < HOME[1] - .004 ? '#f08a2a' : '#ffd23a', '#fff6b0', wave(0, .03, y - HOME[1])) });
  k.add(k.ball(.0185, 7, 5), { ...FUR, at: [0, HOME[1] + .046, .003], color: '#ffe26a' });
  for (const s of [1, -1]) {
    k.add(k.ball(.009, 5, 3), { ...FUR, at: [.0135 * s, HOME[1] + .049, .011], color: '#2a0d3a' });
    k.add(k.tube([[.006 * s, HOME[1] + .06, .006], [.022 * s, HOME[1] + .086, .012], [.046 * s, HOME[1] + .098, .016]], u => .0032 + .0055 * Math.sin(u * 3), 3, 3), { ...FUR, color: '#c9468a' });
  }

  // Where the moth is through one LOOP: [until, bearing (degrees round the tube, 90 = front), bearing speed, distance, height]
  // (it keeps to the front and the outside: the hero's own head is on the other)
  const STAGE = [[3.2, 215, -50, .245, .0], [4.7, 122, -22, .175, .03], [6.0, 262, 16, .125, -.03], [7.9, 90, 0, .068, .01], [LOOP, 110, 80, .26, .06]];
  return { pivot: HOME, animate({ t, hit, power, pivot }) {
    const u = ((t % LOOP) + LOOP) % LOOP; let i = 0; while (u >= STAGE[i][0]) i++;
    const from = i ? STAGE[i - 1][0] : 0, s = u - from, [until, a0, da, dist, dy] = STAGE[i], left = until - u;
    const dark = i < 4 ? wave(.17, .1, left) * (left < .17) + wave(.09, .03, s) * (s < .09 && i > 0) : wave(.12, .04, s);      // the light goes just before each jump
    const stutter = (left < .42 && left > .34 ? .55 : 0) + (i === 3 ? .35 * Math.max(0, Math.sin(s * 9)) ** 6 : 0);
    const a = (a0 + da * s) * Math.PI / 180, knock = i === 3 ? .022 * Math.abs(Math.cos(s * 4.5)) : 0;                          // it bumps, and bumps
    const r = dist + knock + power * .16, bob = .012 * Math.sin(t * 5.3);
    pivot.position.set(Math.cos(a) * r, HOME[1] + dy + bob + power * .1, Math.sin(a) * r);
    pivot.rotation.set(-.25 + power * .5, Math.PI / 2 - a, .22 * Math.sin(t * 2.7) + power * .7, 'YXZ');
    pivot.children.forEach(m => { if (m.material?.name === 'srfw_feather') m.scale.z = (i === 3 ? .75 : .35) + (i === 3 ? .5 : 1.25) * Math.sin(t * (i === 3 ? 9 : 17 + hit * 20)); });
    // the light itself: the kit has just set its brightness, so this only takes some away
    const light = Math.max(.12, 1 - Math.max(dark, stutter) * (1 - hit));
    for (const m of pivot.parent?.children[0]?.children || []) if (m.material?.userData.glow) m.material.emissiveIntensity *= light;
  } };
}

export default {
  id: 'sg_saint_tube', name: 'The Tube of Saint Fluorescent', base: 'sword', slot: 'main_hand', cls: 'shift_lead',
  note: 'Every time it flickers, the moth is a little closer.',
  hold: { turn: 15, tilt: 8 }, sky: 'orchid',
  icon: K => {
    const { path, face, line, oval, gem, star, repeat, mirror, group } = K;
    const tip = 'M30 74 25 52 14 42 24 42 22 20 11 9 22 9 Q25 -9 41 -20';
    return group('translate(22 28.5) scale(.62) rotate(40 50 50)',
      // pull chain and its bead, grip, starter can
      line('M18 78Q20 106 45 111', '#5c2a10', 4.6) + '<path d="M18 78Q20 106 45 111" fill="none" stroke="#ffd45e" stroke-width="4" stroke-dasharray=".1 5"/>' + path('M27 105Q33 114 28.500 119 24 121 21 116 21 110 27 105Z', '#ff5c98', 1.8) +
      path('M45 82H55V107H45Z', '#6a35c8', 2.2) + repeat(4, i => line('M46.500 ' + (89 + i * 4.6) + ' 53.500 ' + (86 + i * 4.6), '#2a0f5c', 1.9)) + path('M43 104H57V108H43Z', 'gold', 1.6) + path('M43.500 108H56.500V122H43.500Z', 'steel', 2) + face('M44.500 111H55.500V117H44.500Z', '#fff0c4') +
      // the plug pins and cap
      path('M43 -26V-40L45.500 -46 48 -40V-26Z M52 -26V-40L54.500 -46 57 -40V-26Z', 'gold', 2) +
      // the frame, its glass and the tube
      path(tip + 'H59Q75 -9 78 9L89 9 78 20 76 42 86 42 75 52 70 74Z', 'gold', 3) + mirror(face('M31 74 27 51 26.500 20Q28 -5 42 -17V-10Q33 -2 31.500 20V51L34 74Z', '#fffaf0') + face('M34 74 31.500 51V20Q33 -2 42 -11V74Z', '#1d1030') +
        repeat(6, i => { const b = 79 - i * 14, l = [34.5, 32.5, 32, 32, 32.5, 35], [w, v] = [l[i], l[i + 1] || 39]; return face('M' + w + ' ' + b + ' 41 ' + (b - 8) + 'V' + (b - 20) + 'L' + v + ' ' + (b - 12) + 'Z', ['#5420cc', '#a42be0', '#f0409c', '#6a34f0', '#13a88a', '#6ad84a'][i]) + face('M' + w + ' ' + b + ' 41 ' + (b - 8) + 'V' + (b - 11) + 'L' + w + ' ' + (b - 3) + 'Z', '#ffffff55'); })) +
      path('M40 74V-14H60V74Z', '#ffe37a', 2.2) + face('M43.500 74V-13H52V74Z', '#fffbdc') + face('M56 74V-13H59V74Z', '#e0a02e') + face('M41 -13H59V-7Q50 -3 41 -7Z', '#7a3f9a') + face('M41 -14H59V-10H41Z', '#1d1026') + line('M42 -2.500Q50 .5 58 -2.500', '#ff8a1e', 1.8) +
      path('M38 -14H62V-20L58 -27H42L38 -20Z', 'steel', 2.2) +
      // the pointed hoops
      repeat(2, i => group('translate(0 ' + (i * -28 - 8) + ')', path('M28 47 50 31 72 47 70 52.500 50 39 30 52.500Z', '#ffb62a', 1.9) + line('M30 48.500 50 34 70 48.500', '#fff0a0', 1.3) + path('M50 27 53.500 34 50 41 46.500 34Z', 'violet', 1.3))) +
      // the hands
      mirror(path('M31 78Q29 66 32 58Q34 55 36 59L37 53Q39.500 49 41 54L42 50Q44.500 46.500 46 51V54Q49 52 49.800 57V78Z', '#ffc93f', 2) + line('M36.500 61V69 M41 58V69 M45.800 58V69', '#8a3c10', 1.3)) +
      // the altar shelf, candles and uprights
      mirror(path('M21 74V59Q24 56 27 59V74Z', '#ffc766', 1.7) + path('M24 58Q18.500 52 24.500 43Q29 52 24 58Z', '#ff8a1e', 1.5) + face('M24 57Q21.500 53 24.500 49Q26.500 53 24 57Z', '#fff3a8')) +
      path('M9 84 5 62 -1 58 1 50 12 53 17 82Z', 'steel', 2.2) + path('M8 62H11.500L12.500 68H9Z M10 72H13.500L14.500 78H11Z', 'ink', .8) + group('translate(100 0) scale(-1 1)', path('M9 84 6 66 9.500 68 11 62 15 65 17 82Z', 'steel', 2.2)) +
      path('M14 74 34 77H66L86 74V83L66 87H34L14 83Z', '#7a35dc', 2.6) + line('M17 76.500 35 79.500H65L83 76.500', '#d9a8ff', 1.6) + path('M22 77 33 79 32 87 21 85Z', '#fff3cf', 1.2) + path('M66 79.500 77 77 79 85 68 88Z', '#ffd23a', 1.2)) +
      // the moth
      group('translate(25 27) rotate(-18) scale(.8)',
        line('M-2 -11Q-5 -19 -11 -20 M2 -11Q5 -19 11 -20', '#140c1f', 3.4) + line('M-2 -11Q-5 -19 -11 -20 M2 -11Q5 -19 11 -20', '#ff7ab4', 1.6) +
        repeat(2, i => group('scale(' + (i ? -1 : 1) + ' 1)', path('M2 2Q12 1 18 7Q18 17 10 18Q4 14 2 2Z', '#ff5a9c', 2) + face('M3 3Q9 3 13 7Q12 12 8 13Q4 10 3 3Z', '#ffe98a') + path('M2 -3Q9 -17 24 -17Q25 -5 16 2Q8 5 2 1Z', '#ff2f88', 2) + face('M4 -3Q11 -13 20 -13.500Q19 -5 13 -1Q8 2 4 0Z', '#ffd84a') + oval(14.500, -8, 2.300, 2.300, '#5a1070', 0))) +
        path('M0 -13Q5 -12 4.500 -6Q6 2 0 13Q-6 2 -4.500 -6Q-5 -12 0 -13Z', '#ffd93e', 2) + line('M-3 3H3 M-2.300 7H2.300', '#f08a2a', 1.6) + oval(-2.400, -9, 1.500, 1.500, '#2a0d3a', 0) + oval(2.400, -9, 1.500, 1.500, '#2a0d3a', 0)) +
      star(84, 70, .8) + star(12, 60, .5);
  },
  build,
};
