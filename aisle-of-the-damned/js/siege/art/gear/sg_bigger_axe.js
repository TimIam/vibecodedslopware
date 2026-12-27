// The Bigger Axe: a perfectly good red axe, handle and all, lashed on as the small back blade of a slab of glacier.
// Whatever owned the fur is still in it: two eyes in the collar blink, look about, and go wide on a hit.
// The big blade reaches to -x (away from the hero), the ordinary axe points to +x.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
const along = (pts, u) => { const f = Math.min(.9999, Math.max(0, u)) * (pts.length - 1), i = Math.floor(f), t = f - i; return pts[i].map((v, j) => v + (pts[i + 1][j] - v) * t); };

// The slab, as [reach, y]: its lower and upper outline from haft to edge, and how far the edge bows out.
const LOW = [[0, .555], [.09, .55], [.17, .515], [.24, .455], [.30, .38], [.35, .30]];
const TOP = [[0, .985], [.09, .99], [.18, 1.015], [.27, 1.06], [.35, 1.11], [.415, 1.175]];
const NU = 10, NV = 12, BITES = { 4: .075, 7: .09, 10: .06 };                 // rows of the edge where the claws went through
const slab = (u, v) => { const a = along(LOW, u), b = along(TOP, u), bow = .165 * u * u * Math.pow(4 * v * (1 - v), .8); return [a[0] + (b[0] - a[0]) * v + bow, a[1] + (b[1] - a[1]) * v]; };
const thick = (u, v) => (u < .7 ? .066 - .012 * u : .0576 * Math.pow((1 - u) / .3, .8) + .002) * (.42 + .58 * Math.pow(4 * v * (1 - v), .4));

// The haft is a crooked bough: everything above the fist stands this far out and forward, clear of the Wrangler's hat brim.
const lean = y => -.125 * wave(.09, .4, y), reach = y => .075 * wave(.09, .4, y);

function build(kit) {
  const T = kit.THREE, mix = kit.mix, D = Math.PI / 180;
  const k = { ...kit, add(geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color, ...o }) {
    const g = geo.clone(), s = Array.isArray(scale) ? scale : [scale, scale, scale];
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(rot[0] * D, rot[1] * D, rot[2] * D)), new T.Vector3(...s)));
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + lean(y)); p.setZ(i, p.getZ(i) + reach(y)); }
    return kit.add(g, { ...o, color: typeof color === 'function' ? (x, y, z, ...q) => color(x - lean(y), y, z - reach(y), ...q) : color });      // colours are asked in the straight axe
  } };
  const mesh = (p, smooth, idx) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (smooth) g.setIndex(idx); g.computeVertexNormals(); return g; };
  const hard = g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('normal'); g.computeVertexNormals(); return g; };
  const ICE = { surface: 'ice', glow: .3 };

  // ---- the slab
  const spot = (i, j, f) => {
    const u = i / NU, v = j / NV, [d, y] = slab(u, v), inner = i > 0 && i < NU && j > 0 && j < NV;
    const bite = (BITES[j] || 0) * (i === NU ? 1 : i === NU - 1 ? .45 : 0), chip = i === NU && j > 0 && j < NV ? .013 * hash(j, 3) : 0;
    const rim = (j === 0 || j === NV) && i > 1 && i < NU ? .011 * hash(i, j) : 0;
    return [-(d - bite + chip + (inner ? .008 * hash(i, j + 40) : 0)), y + rim + (inner ? .009 * hash(i + 20, j) : 0), f * (thick(u, v) + (inner && u < .75 ? .0085 * hash(i, j) : 0)), u, v];
  };
  const tint = (u, v, n) => {
    const rim = Math.min(v, 1 - v) * 2, core = wave(1, .3, Math.hypot((u - .4) / .46, (v - .5) / .48));
    let c = mix('#38b2f2', '#082f94', core);
    c = c.lerp(new T.Color('#9fe6ff'), wave(.7, .84, u) * .7).lerp(new T.Color('#ffffff'), Math.max(wave(.84, .9, u), wave(.14, .0, rim) * .85));
    return c.lerp(new T.Color(n > 0 ? '#d4f6ff' : '#062a7c'), Math.abs(n) * .2);
  };
  { const p = [], c = [], put = (a, b, e, w) => { const n = hash(a[3] * 90 + e[4] * 31, b[4] * 70 + a[2] * 9) * w; for (const q of [a, b, e]) { p.push(q[0], q[1], q[2]); c.push(tint(q[3], q[4], n)); } };
    for (const f of [1, -1]) for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a = spot(i, j, f), b = spot(i + 1, j, f), d = spot(i + 1, j + 1, f), e = spot(i, j + 1, f), s = i < NU * .75 ? 1 : .35;
      const two = (i + j) % 2 ? [[a, b, d], [a, d, e]] : [[a, b, e], [b, d, e]];
      for (const [x, y, z] of two) f > 0 ? put(x, z, y, s) : put(x, y, z, s);
    }
    for (let i = 0; i < NU; i++) for (const j of [0, NV]) { const a = spot(i, j, 1), b = spot(i + 1, j, 1), d = spot(i + 1, j, -1), e = spot(i, j, -1); for (const [x, y, z] of [[a, b, d], [a, d, e]]) j ? put(x, y, z, .3) : put(x, z, y, .3); }
    for (let j = 0; j < NV; j++) { const a = spot(NU, j, 1), b = spot(NU, j + 1, 1), d = spot(NU, j + 1, -1), e = spot(NU, j, -1); put(a, d, b, 0); put(a, e, d, 0); }
    let i = 0; k.add(mesh(p), { ...ICE, color: () => c[i++] }); }

  // things that lie on the slab: a strip of [u, v, half width] laid just proud of the ice
  const laid = (pts, lift, color, o = ICE) => {
    for (const f of [1, -1]) { const p = [], Q = pts.map(([u, v, w], i) => { const a = slab(...pts[Math.max(0, i - 1)]), b = slab(...pts[Math.min(pts.length - 1, i + 1)]), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, m = slab(u, v), n = [-(b[1] - a[1]) / L * w, (b[0] - a[0]) / L * w], z = f * (thick(u, v) + lift); return [[-(m[0] + n[0]), m[1] + n[1], z], [-m[0], m[1], z - f * .005], [-(m[0] - n[0]), m[1] - n[1], z]]; });
      for (let i = 0; i < Q.length - 1; i++) for (const s of [0, 1]) { const [a, b, c, d] = [Q[i][s], Q[i + 1][s], Q[i + 1][s + 1], Q[i][s + 1]]; for (const [x, y, z] of [[a, b, c], [a, c, d]]) f > 0 ? p.push(...x, ...y, ...z) : p.push(...x, ...z, ...y); }
      k.add(mesh(p), { ...o, color }); }
  };
  // three claw marks, dark in the cut, white along the lip, running out through the bites in the edge
  for (const [v0, v1, u0, w] of [[.5, 4 / NV, .5, .012], [.72, 7 / NV, .4, .015], [.93, 10 / NV, .5, .011]]) {
    const run = g => [0, .3, .62, 1].map((t, i) => [u0 + (.9 - u0) * t, v0 + (v1 - v0) * t, w * [.1, .9, 1, .45][i] * g]);
    laid(run(1.5), .005, '#f4feff'); laid(run(1), .0105, (x, y, z, nx, ny) => ny > 0 ? '#2c86ea' : '#04104a');
  }
  // cracks
  for (const c of [[[.3, .2, .003], [.42, .27, .004], [.47, .2, .004], [.6, .22, .0035], [.72, .14, .002]], [[.3, .84, .002], [.4, .9, .004], [.55, .88, .0035]]]) laid(c, .009, '#dff8ff');

  // ---- a lost mitten, in there for good (both faces)
  for (const f of [1, -1]) {
    const o = { surface: 'cloth', at: [-.222, .665, f * .055], rot: [0, 0, 24] };
    k.add(k.plate([[-.036, -.035], [.034, -.035], [.044, .01], [.036, .062], [.008, .08], [-.024, .072], [-.04, .034], [-.058, .05], [-.075, .04], [-.066, .012], [-.04, -.008]], .044, .014), { ...o, color: (x, y, z, nx, ny) => mix('#8d0f3c', '#ff4a34', wave(.6, .75, y + (x + .22) * .3) + ny * .25) });
    k.add(k.plate([[-.045, -.068], [.043, -.068], [.046, -.032], [-.048, -.032]], .056, .01), { ...o, color: (x, y) => mix('#b9b2d8', '#fff4e2', (y - .6) * 22) });
  }

  // ---- the haft
  k.add(k.turn([[.028, -.84], [.031, -.6], [.029, -.4], [.032, -.2], [.0255, -.13], [.0255, .11], [.031, .18], [.034, .27], [.036, .4], [.038, .7], [.038, .95], [0, .955]], 9), { surface: 'wood', color: (x, y, z) => mix(mix('#4a2030', '#a4583a', .5 + .5 * Math.sin(y * 23 + Math.atan2(z, x) * 2)), '#26112e', wave(.2, .42, y) * .55) });

  for (const [y, w, c] of [[-.16, .034, '#2fc9b4'], [-.45, .034, '#2fc9b4']]) k.add(k.turn([[.03, -w], [.0395, -w * .8], [.0395, w * .8], [.03, w]], 9), { surface: 'cloth', at: [0, y, 0], color: (x, yy) => mix('#0a5c6c', c, (yy - y) / w * .6 + .5) });

  // ---- the frosted steel that holds the slab
  k.add(k.plate([[.062, .57], [-.05, .555], [-.20, .565], [-.115, .62], [-.10, .70], [-.225, .775], [-.10, .835], [-.115, .925], [-.235, 1.0], [-.05, .985], [.062, .965]].reverse(), .152, .016), { surface: 'iron', color: (x, y, z, nx, ny, nz) => mix(mix('#1b2f6c', '#7ba4e0', wave(.55, 1, y)), '#f2fbff', Math.max(wave(.07, .26, -x) * .75, Math.max(0, ny) * .7, Math.abs(nz) < .9 ? .35 : 0)) });
  for (const f of [1, -1]) for (const [x, y] of [[-.085, .6], [-.115, .772], [-.085, .945]]) k.add(k.turn([[.021, 0], [.016, .012], [0, .016]], 6), { surface: 'iron', at: [x, y, f * .074], rot: [f * 90, 0, 0], color: (a, b) => mix('#a85a1c', '#ffe9a0', (b - y) * 26 + .6) });
  // ice standing on the top of it
  for (const [x, y, z, h, r, rz, rx] of [[-.03, 1.0, .01, .17, .036, -6, 4], [.03, 1.0, .02, .11, .027, -26, 14], [-.09, .985, -.015, .11, .027, 22, -10], [0, 1.0, -.04, .1, .025, -10, -24]])
    k.add(hard(k.turn([[r * .6, -.02], [r, h * .25], [r * .7, h * .68], [0, h]], 5)), { ...ICE, at: [x, y, z], rot: [rx, 0, rz], color: (a, b, c, nx, ny) => mix(mix('#1a5cc0', '#8fe2ff', (b - y) / h * 1.4), '#ffffff', wave(.6, 1, (b - y) / h)) });

  // ---- the ordinary axe
  const honey = (x, y, z) => mix('#b5622a', '#ffd07c', .5 + .5 * Math.sin(y * 31 + z * 30) * .6 + z * 5);
  k.add(k.tube([[.082, .985, 0], [.082, .8, 0], [.084, .6, 0], [.083, .4, 0], [.07, .27, 0], [.07, .19, 0], [.1, .125, 0]], u => u < .8 ? .022 : .022 + .05 * (u - .8), 10, 6), { surface: 'wood', color: honey });
  k.add(k.ball(.031, 7, 5), { surface: 'wood', at: [.102, .122, 0], scale: [1, .55, .95], color: '#e59a4c' });
  { // head: poll, red cheeks, steel bit
    const R = [[.045, .77, .89, .042], [.112, .775, .885, .042], [.155, .782, .882, .03], [.205, .762, .9, .022], [.225, .742, .922, .018], [.275, .70, .955, .002]], p = [];
    const ring = ([x, a, b, t]) => [[x, a, t], [x, b, t], [x, b, -t], [x, a, -t]], quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < R.length - 1; i++) { const a = ring(R[i]), b = ring(R[i + 1]); for (let j = 0; j < 4; j++) { const n = (j + 1) % 4; quad(a[j], b[j], b[n], a[n]); } }
    const e = ring(R[0]), h = ring(R.at(-1)); quad(e[0], e[1], e[2], e[3]); quad(h[3], h[2], h[1], h[0]);
    k.add(mesh(p), { surface: 'iron', color: (x, y, z, nx, ny) => x > .226 ? mix('#b4cdea', '#ffffff', (x - .22) * 22) : x > .206 ? '#8da5c4' : mix(mix('#a80f22', '#ff4a30', (y - .76) * 7), '#ffb58c', Math.max(0, ny) * .6) });
  }

  // ---- lashings: rope over both handles, a strap with a buckle low down
  const coil = (y, n, step, rx, rz, r, seg) => k.add(k.tube(Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * n * Math.PI * 2 + 2.4; return [.036 + Math.cos(a) * rx, y + i / seg * n * step, Math.sin(a) * rz]; }), r, seg, 5), { surface: 'cloth', color: (x, yy, z) => mix('#d2641a', '#ffd95a', .5 + .5 * Math.sin((x + yy * 1.4 + z) * 120)) });
  coil(.625, 2, .034, .088, .096, .0175, 20); coil(.925, 1.5, .034, .088, .096, .0175, 15);
  k.add(k.tube([[.1, .65, .06], [.128, .6, .07], [.135, .54, .06], [.16, .47, .055], [.165, .38, .05], [.18, .33, .05]], .014, 7, 5), { surface: 'cloth', color: (x, y) => mix('#d2641a', '#ffd95a', .5 + .5 * Math.sin(y * 170)) });
  k.add(k.turn([[.052, -.03], [.06, -.03], [.06, .03], [.052, .03]], 14), { surface: 'cloth', at: [.032, .225, 0], scale: [1.25, 1, .82], color: (x, y) => mix('#0a6a78', '#3fe0c0', (y - .195) * 16) });
  for (const f of [1, -1]) k.add(k.plate([[-.03, -.04], [.03, -.04], [.03, .04], [-.03, .04]], .02, .005, { holes: [[[-.016, -.024], [-.016, .024], [.016, .024], [.016, -.024]]] }), { surface: 'iron', at: [.03, .225, f * .054], color: (x, y) => mix('#8aa3c4', '#ffffff', (y - .19) * 14) });

  // ---- fur: rows of bent locks, blue at the root, cream at the tip
  const tuft = (cx, y, r, n, len, drop, w, off, cz = 0, sx = 1) => {
    const p = [], ix = [], L = [];
    for (let i = 0; i < n; i++) {
      const a = (i + off) / n * Math.PI * 2, l = len * (1 + .28 * hash(i, y * 50)), ca = Math.cos(a), sa = Math.sin(a), sway = .35 * hash(i + 7, y * 90), o = p.length / 3;
      const mid = [r * .55, r + l * .34, r + l * .5, r + l * .58], yy = [y + .02, y - drop * l * .1, y - drop * l * .55, y - drop * l], ww = [w * .8, w, w * .62, 0];
      for (let q = 0; q < 4; q++) for (let s = 0; s < 4; s++) { const e = [1, 0, -1, 0][s] * ww[q] + sway * l * (q / 3) ** 2, h = [0, 1, 0, -1][s] * ww[q] * .6, R = mid[q] + h; p.push(cx + (ca * R - sa * e) * sx, yy[q] + h * .5, cz + sa * R + ca * e); L.push(q / 3); }
      for (let q = 0; q < 3; q++) for (let s = 0; s < 4; s++) { const A = o + q * 4 + s, B = o + q * 4 + (s + 1) % 4; ix.push(A, B + 4, B); if (q < 2) ix.push(A, A + 4, B + 4); }
    }
    const g = mesh(p, true, ix), order = []; for (const q of ix) order.push(L[q]); let i = 0;
    k.add(g, { surface: 'fur', color: (x, yy, z, nx, ny) => { const t = order[i++]; return mix(mix('#8f9fe0', '#ffffff', wave(0, .5, t)), '#fff6e2', wave(.6, 1, t)); } });
  };
  k.add(k.ball(.09, 10, 6), { surface: 'fur', at: [.02, .435, 0], scale: [1.18, .95, 1.05], color: (x, y) => mix('#7d8dcc', '#eef3ff', wave(.36, .5, y)) });
  tuft(.02, .545, .07, 11, .13, .3, .046, 0); tuft(.02, .4, .078, 12, .135, 1.05, .048, .5);
  tuft(0, -.71, .024, 8, .12, .95, .036, 0); tuft(0, -.63, .022, 7, .105, .6, .036, .5);
  k.add(k.turn([[0, -.99], [.013, -.93], [.034, -.86], [.036, -.835], [.026, -.81]], 7), { surface: 'iron', color: (x, y) => mix('#ffffff', '#5f7ba6', wave(-.98, -.84, y)) });

  // ---- who is in there
  for (const f of [1, -1]) for (const s of [1, -1]) {
    const x = .02 + s * .04, z = f * .092;
    k.add(k.turn([[.043, 0], [.03, .006], [0, .008]], 9), { surface: 'fur', at: [x, .447, z], rot: [f * 90, 0, 0], color: '#16103a' });
    k.add(k.ball(.031, 9, 5), { part: 'motion', glow: .35, at: [x, .447, f * .094], scale: [1, 1.05, .6], color: '#fff3b0' });
    k.add(k.ball(.0145, 6, 4), { part: 'motion', glow: .35, at: [x - f * .004, .447, f * .109], scale: [1, 1.2, .5], color: '#120a2a' });
  }
  return { pivot: [.02 + lean(.447), .447, reach(.447)], animate({ t, power, pivot }) {
    const b = t % 3.7, shut = Math.max(0, 1 - Math.abs(b - .12) / .11, 1 - Math.abs(b - .42) / .11) * (1 - power);
    const g = Math.sin(t * .9) + Math.sin(t * .37 + 1); pivot.rotation.y = (g > .5 ? 1 : g < -.6 ? -1 : 0) * .07;
    pivot.scale.set(1 + power * .12, (1 - .9 * shut) * (1 + power * .42), 1 + power * .1);
  } };
}

export default {
  id: 'sg_bigger_axe', name: 'Bigger Axe', base: 'great_weapon', slot: 'main_hand', cls: 'wrangler',
  note: 'The other axe is still on it. It was the bigger one.',
  hold: { turn: -6, tilt: 2 }, sky: 'ocean',
  icon: K => {
    const { path, face, line, oval, repeat, mirror, star, group } = K;
    const lock = (x, y, a, l, w) => group('translate(' + x + ' ' + y + ') rotate(' + a + ')', path('M' + -w + ' -3Q' + (-w - 1) + ' ' + l * .5 + ' 0 ' + l + 'Q' + (w + 1) + ' ' + l * .5 + ' ' + w + ' -3Z', '#ffffff', 1.7) + face('M' + -w * .7 + ' -2Q' + -w * .6 + ' ' + l * .4 + ' 0 ' + l * .7 + 'Q-1 ' + l * .3 + ' 0 -2Z', '#b9c6f2'));
    return group('translate(23 22.5) scale(.64) rotate(33 50 50)',
      // big haft and its tail
      path('M45.5 40H54.5V108H45.5Z', '#8a4226', 2.6) + face('M46.8 40H49.6V107H46.8Z', '#c97743') + path('M44 88H56V95H44Z', '#1fb39f', 1.8) + path('M46 116 50 130 54 116Z', 'steel', 2) +
      lock(43, 108, 28, 15, 4) + lock(57, 108, -28, 15, 4) + lock(50, 108, 0, 17, 4.6) +
      // the ordinary axe, handle and all
      path('M58 4H65V72Q66 79 71 84L64 88Q58 82 58 74Z', '#f0a551', 2.4) + face('M59.2 5H61.4V74H59.2Z', '#ffd692') +
      path('M52 13 74 13Q80 11 85 4Q92 21 86 40Q80 32 74 31L52 32Z', '#f0301f', 2.8) + face('M54 14.5H74Q78 13.5 80 11.5L81 16Q66 20 54 19Z', '#ff9a6e') + face('M79.5 11 84.8 5.5Q90.5 21 85.6 38Q82 33.5 79.5 32.6Q82 21 79.5 11Z', '#eaf6ff') +
      // ice on top
      path('M38 14 32 0 41 5 44 -13 51 3 57 -5 56 14Z', 'azure', 2.2) + face('M41 12 44 -9 46.5 12Z', '#ffffffb0') +
      // the slab, bitten three times
      path('M48 11Q22 8 -2 -10Q-10 -1 -13 8L-4 12 -15 17Q-20 24 -20 31L-9 34 -21 39Q-21 47 -19 53L-8 54 -17 61Q-12 72 -3 82Q12 60 48 55Z', '#ffffff', 3.4) +
      face('M46 14Q22 12 2 -2Q-4 4 -5 8L4 13 -7 19Q-11 26 -11 30L-1 34 -12 41Q-12 46 -10 50L0 54 -8 62Q-5 70 -1 73Q14 55 46 51Z', '#37b4f5') + face('M46 17Q26 16 12 8L6 20 11 34 7 46 14 56Q26 50 46 48Z', '#1462cf') + face('M46 20Q30 19 22 16L18 34 22 48Q32 46 46 45Z', '#0a2f92') +
      face('M4 0 16 9 6 9ZM2 60 14 52 4 53Z', '#c9f4ff') +
      // claw marks
      repeat(3, i => group('translate(' + [2, -2, 0][i] + ' ' + [0, 0, 0][i] + ')', face(['M-9 12Q10 9 24 14Q8 15 -9 14Z', 'M-9 32Q10 24 26 24Q10 30 -9 34.5Z', 'M-9 51Q6 39 20 34Q8 45 -9 53.5Z'][i], '#ffffff') + face(['M-8 11Q10 8 24 13Q8 13 -8 13Z', 'M-8 31Q10 22.5 26 23Q10 27.5 -8 33Z', 'M-8 50Q6 37 20 33Q7 42 -8 52Z'][i], '#061254'))) +
      // the mitten
      group('translate(23 43) rotate(-24) scale(.92)', path('M-7 6V-6Q-6 -14 1 -14Q8 -13 8 -4L7.5 6Z M-7 1Q-14 0 -13 -5Q-10 -9 -6 -4Z', '#ff3a2c', 2) + path('M-8.5 5H9V11H-8.5Z', '#fff1e0', 1.8)) +
      // the steel that holds it
      path('M56 11 44 10 27 7 37 17 38 25 25 33 38 39 37 48 28 56 44 55 56 55Z', '#5f86bf', 2.8) + face('M44 12 31 9.5 39 16.5 40 26 30 32.7 40 38 39 48 33 53.6 42 53Q47 33 44 12Z', '#a9cdf4') + repeat(3, i => oval(46, 16 + i * 17, 2.7, 2.7, 'gold', 1.4)) +
      // rope
      repeat(4, i => path('M39 ' + [18, 23.5, 42, 47.5][i] + 'Q54 ' + [23, 28.5, 47, 52.5][i] + ' 68 ' + [17, 22.5, 41, 46.5][i], 'none', 6.6) + line('M39 ' + [18, 23.5, 42, 47.5][i] + 'Q54 ' + [23, 28.5, 47, 52.5][i] + ' 68 ' + [17, 22.5, 41, 46.5][i], '#ffb52e', 3.8)) +
      // the fur, and who is in it
      lock(37, 69, 38, 20, 5.5) + lock(71, 69, -38, 20, 5.5) + lock(45, 73, 14, 21, 6) + lock(63, 73, -14, 21, 6) + lock(54, 74, 0, 22, 6) + path('M36 66Q36 53 54 53Q72 53 72 66Q72 79 54 79Q36 79 36 66Z', '#ffffff', 2.2) + face('M38 68Q40 78 54 78Q68 78 70 68Q64 74 54 74Q44 74 38 68Z', '#b9c6f2') +
      oval(46.4, 66, 7.2, 7.8, '#fff3a6', 2.8) + oval(61.6, 66, 7.2, 7.8, '#fff3a6', 2.8) + oval(47.4, 66.4, 2.7, 3.5, '#140c1f', 0) + oval(60.6, 66.4, 2.7, 3.5, '#140c1f', 0) +
      lock(41, 55, 24, 7, 4) + lock(50, 54, 6, 7, 4) + lock(58, 54, -6, 7, 4) + lock(67, 55, -24, 7, 4)) +
      star(83, 76, .8) + star(17, 74, .6);
  },
  build,
};
