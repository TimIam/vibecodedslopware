// A piece of the oven wyrm called Self-Cleaning Cycle that fits in the hand: the knob off its front. The scale swells from a hair to a
// blaze and stops; the grip is a small red wyrm, and it went on. It has bitten through the rim where nobody had marked anything, and
// the fire comes out there. It is still pushing.
const D = Math.PI / 180, clamp = v => Math.min(1, Math.max(0, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const IRON = 'iron', TRIM = 'gold', FIRE = { glow: 1.1 };
const TILT = -18 * D, YAW = 20 * D;            // it hangs on the slope of the hip and looks a little up and out
const PAST = 27;                               // where the wyrm points, in degrees from three o'clock; the scale ends at 62

function build(k) {
  const T = k.THREE, { mix } = k, M = new T.Matrix4().makeRotationY(YAW).multiply(new T.Matrix4().makeRotationX(TILT)), back = M.clone().invert(), v = new T.Vector3(), n = new T.Vector3();
  // everything is modelled flat, facing +Z round the origin, and leant over here; colours are asked in the flat
  const put = (geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color, ...o }) => {
    const s = Array.isArray(scale) ? scale : [scale, scale, scale], g = geo.clone().applyMatrix4(M.clone().multiply(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot.map(a => a * D))), new T.Vector3(...s))));
    k.add(g, { ...o, color: typeof color === 'function' ? (x, y, z, a, b, c) => { v.set(x, y, z).applyMatrix4(back); n.set(a, b, c).transformDirection(back); return color(v.x, v.y, v.z, n.x, n.y, n.z); } : color });
  };
  const flat = pts => new T.ShapeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p)))), on = (r, a, z) => [Math.cos(a * D) * r, Math.sin(a * D) * r, z];
  const brass = (x, y, z, a, b, c) => mix('#8a3a10', '#ffdc6a', .42 + .5 * b + .3 * c);
  const near = (x, y) => Math.hypot(x - on(.074, PAST)[0], y - on(.074, PAST)[1]);

  // ---- the iron cup, blue where it stayed cool and red round the breach
  const iron = (x, y, z, a, b, c) => { const d = near(x, y); return mix(d < .05 ? '#ff7a1c' : '#c2183a', d < .05 ? '#c2183a' : '#3c2a96', d < .05 ? d / .05 : wave(.05, .125, d)).lerp(new T.Color('#120a24'), .5 * clamp(-b) + .5 * wave(-.004, -.03, z)).lerp(new T.Color('#b9b4ff'), .25 * clamp(b)); };
  put(k.turn([[0, -.05], [.034, -.048], [.062, -.028], [.079, -.004], [.079, .008]], 16), { surface: IRON, rot: [90, 0, 0], color: iron });
  put(k.turn([[.077, .006], [.044, .009]], 16), { surface: IRON, rot: [90, 0, 0], color: (x, y) => mix('#e0341c', '#1a1240', wave(.02, .075, near(x, y))) });
  // ---- the rim: brass, torn open at the breach, its two ends bent outwards
  const R = []; for (let i = 0; i <= 15; i++) { const u = i / 15, a = PAST + 26 + u * 308, e = Math.max(wave(.08, 0, u), wave(.92, 1, u)); R.push(on(.077 + e * .014, a, .008 + e * .012)); }
  put(k.tube(R, u => .0112 * (1 - .8 * Math.max(wave(.07, 0, u), wave(.93, 1, u))), 22, 5), { surface: TRIM, color: brass });
  // ---- the scale
  const wedge = []; const N = 13; for (let i = 0; i < N; i++) for (const [j, w] of [[i, 0], [i + 1, 0], [i, 1], [i, 1], [i + 1, 0], [i + 1, 1]]) { const u = j / N, r = w ? .0695 : .066 - .017 * u ** 1.3; wedge.push(...on(r, -58 - u * 240, .0125)); }
  const W = new T.BufferGeometry(); W.setAttribute('position', new T.Float32BufferAttribute(wedge, 3)); W.computeVertexNormals();
  if (W.attributes.normal.getZ(0) < 0) { const p = W.attributes.position; for (let i = 0; i < p.count; i += 3) { const a = [p.getX(i), p.getY(i), p.getZ(i)]; p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)); p.setXYZ(i + 1, ...a); } W.computeVertexNormals(); }
  put(W, { ...FIRE, color: (x, y) => { const u = (((-58 - Math.atan2(y, x) / D) % 360 + 360) % 360) / 240; return u < .5 ? mix('#fff0a8', '#ffb01e', u * 2) : mix('#ffb01e', '#ff2410', u * 2 - 1); } });
  // ---- the fire at the breach
  const blaze = (pts, z, d, a, b) => put(k.plate(pts, d, 0), { ...FIRE, at: [0, 0, z], color: (x, y) => mix(a, b, wave(.07, .115, Math.hypot(x, y))) });
  blaze([on(.066, 60), on(.066, 0), on(.09, -4), on(.086, 8), on(.112, 14), on(.099, 24), on(.133, 38), on(.104, 40), on(.12, 55), on(.088, 54)], .001, .014, '#ffb01e', '#ff3a10');
  blaze([on(.066, 46), on(.066, 8), on(.086, 15), on(.083, 23), on(.106, 36), on(.085, 37), on(.088, 46)], .011, .008, '#fff3a0', '#ffc021');
  // ---- the clip over the belt, bolted on
  const clip = [[.058, .001], [.092, .011], [.124, .006], [.13, -.022], [.112, -.056]], C = clip.flatMap(([y, z], i) => { const t = [clip[Math.max(0, i - 1)], clip[Math.min(4, i + 1)]], l = Math.hypot(t[1][0] - t[0][0], t[1][1] - t[0][1]), q = [-(t[1][1] - t[0][1]) / l * .005, (t[1][0] - t[0][0]) / l * .005], w = .023; return [[-w, y - q[0], z - q[1]], [w, y - q[0], z - q[1]], [w, y + q[0], z + q[1]], [-w, y + q[0], z + q[1]]]; }).flat(), ix = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4; ix.push(a, b, a + 4, b, b + 4, a + 4); }
  let G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(C, 3)); G.setIndex(ix); G = G.toNonIndexed(); G.computeVertexNormals(); put(G, { surface: TRIM, color: brass });
  put(k.turn([[.0135, 0], [.01, .007], [0, .009]], 6), { surface: IRON, at: [0, .1, .013], rot: [90, 0, 0], color: '#c2183a' });

  // ---- the knob: thick cream enamel, chipped and cracked from the wyrm's teeth back
  const P = { part: 'motion' }, dir = PAST;
  put(k.turn([[.047, .006], [.05, .024], [.043, .036], [0, .038]], 14), { ...P, rot: [90, 0, 0], color: (x, y, z, a, b, c) => mix('#d9925a', '#fff6dc', wave(.008, .03, z)).lerp(new T.Color('#b06a4a'), .4 * clamp(-b)).lerp(new T.Color('#ff8a3a'), .55 * wave(.034, .0, Math.hypot(x - on(.05, dir)[0], y - on(.05, dir)[1]))) });
  // the grip: a wyrm lying across it, tail to snout. [along, half width, height]
  const SPINE = [[-.054, .003, .008], [-.04, .0115, .02], [-.01, .0125, .027], [.026, .0125, .025], [.04, .0255, .033], [.056, .0225, .028], [.072, .0135, .019], [.09, .0125, .013]], tri = [], turned = (x, y) => { const c = Math.cos(dir * D), q = Math.sin(dir * D); return [x * c - y * q, x * q + y * c]; };
  const cut = SPINE.map(([x, w, h]) => [[w, 0], [w * .92, h * .55], [w * .4, h], [-w * .4, h], [-w * .92, h * .55], [-w, 0]].map(([y, z]) => [...turned(x, y), .03 + z]));
  for (let i = 0; i + 1 < cut.length; i++) for (let j = 0; j < 5; j++) tri.push(cut[i][j], cut[i][j + 1], cut[i + 1][j], cut[i][j + 1], cut[i + 1][j + 1], cut[i + 1][j]);
  for (let j = 1; j < 5; j++) { const e = cut.at(-1); tri.push(e[0], e[j], e[j + 1]); }
  const B = new T.BufferGeometry(); B.setAttribute('position', new T.Float32BufferAttribute(tri.flat(), 3)); B.computeVertexNormals();
  const along = (x, y) => x * Math.cos(dir * D) + y * Math.sin(dir * D);
  put(B, { ...P, color: (x, y, z, a, b, c) => { const l = along(x, y); return mix('#3a0a4a', '#f0243a', .1 + .5 * wave(.03, .055, z) + .4 * wave(-.055, .05, l)).lerp(new T.Color('#ff8a2a'), .75 * wave(.06, .09, l)).lerp(new T.Color('#ffc0a0'), .35 * wave(.75, 1, c) * wave(.065, .0, l)); } });
  for (const s of [1, -1]) {
    const at = (x, y, z) => [...turned(x, y * s), z];
    put(k.tube([at(.044, .017, .05), at(.028, .031, .056), at(.004, .036, .062), at(-.012, .033, .07)], u => .0085 * (1 - u) + .0008, 4, 5), { ...P, color: (x, y) => mix('#ffe2a0', '#d8641c', wave(.0, .05, along(x, y))) });
    const eye = [[.044, .005], [.0625, .0075], [.058, .0185], [.046, .02]].map(([x, y]) => [x, y * s]); if (s < 0) eye.reverse();
    put(k.bend(flat(eye), v => { v.z = .03 + .033 + (v.x - .04) * -.3 + .0015 - Math.max(0, Math.abs(v.y) - .009) * .75; const [x, y] = turned(v.x, v.y); v.x = x; v.y = y; }), { ...P, ...FIRE, color: (x, y) => mix('#fffbd0', '#ffd21e', wave(.05, .06, along(x, y))) });
  }
  // the cracks
  const crack = pts => put(flat(pts), { ...P, ...FIRE, at: [0, 0, .0388], color: (x, y) => mix('#ffd23a', '#ff4a10', wave(.0, .05, Math.hypot(x - on(.05, dir)[0], y - on(.05, dir)[1]))) });
  crack([[.02, .037], [.014, .024], [.003, .029], [-.007, .018], [-.026, .025], [-.0075, .012], [.005, .0215], [.016, .0165], [.027, .032]]); crack([[.042, -.006], [.027, -.009], [.023, -.025], [.009, -.024], [-.004, -.038], [.0085, -.0295], [.0275, -.031], [.032, -.0145], [.0425, -.013]]);
  const axis = new T.Vector3(0, 0, 1).transformDirection(M);
  return { pivot: [0, 0, 0], animate({ t, hit, power, pivot }) {
    // it leans on the end of its travel, shakes, slips back and leans again; a blow takes it further
    const u = (t * .42) % 1, push = wave(0, .55, u) * wave(1, .9, u), a = -push * 13 - power * 34 + (push * 1.6 + hit * 5) * Math.sin(t * 38);
    pivot.quaternion.setFromAxisAngle(axis, a * D);
  } };
}

export default {
  id: 'sg_past_max', name: "Knob That Goes Past Max", base: 'trinket', slot: 'trinket', cls: 'butcher',
  note: 'There is one more setting. It found it by itself.',
  sky: 'ruby',
  icon(K) {
    const { path, face, line, oval, star, group } = K, horn = s => path('M6 ' + 11 * s + 'Q4 ' + 25 * s + ' -22 ' + 23 * s + 'Q-9 ' + 18 * s + ' -5 ' + 8 * s + 'Z', '#ffc24a', 2.4) + face('M4 ' + 12 * s + 'Q1 ' + 20 * s + ' -10 ' + 21.5 * s + 'Q-4 ' + 16 * s + ' -2.5 ' + 9 * s + 'Z', '#ef7a1c');
    return group('translate(1 4) scale(.94)',
      // the clip
      path('M34 28V8Q34 4 38 4H54Q58 4 58 8V28Z', 'gold', 2.8) + line('M38 24V9H45', '#fffbd0', 2) + oval(46, 15.5, 4, 4, '#d61f36', 2) +
      // the fire at the breach
      path('M62 25 71 17 72 25 89 6 86 24 100 20 91 34 104 40 90 45 97 56 80 56Z', '#ff5a14', 2.8) + face('M64 28 73 24 74 30 86 15 83 30 93 27 86 37 95 41 84 45 87 52 74 50Z', '#ffc021') +
      // the cup, the rim torn open, the scale
      oval(46, 57, 35, 35, '#241a5e', 2.8) + face('M61 26Q82 38 80 62Q70 58 60 48Z', '#d61f36') +
      line('M61.500 26A35 35 0 1 0 79.500 68L86 66', '#140c1f', 12) + line('M63 24.500 61.500 26A35 35 0 1 0 79.500 68L84.500 66.500', '#f7a92a', 7.4) + line('M56 24.500A34.500 34.500 0 0 0 13 48', '#fff3b0', 2.4) + line('M24 84A35 35 0 0 0 71 82', '#a04a10', 2.2) +
      face('M58.500 83A29.500 29.500 0 0 1 16.800 52L20.500 53A25.500 25.500 0 0 0 57 80Z', '#ffe27a') + face('M16.800 52A29.500 29.500 0 0 1 38 28.600L40.500 37A21 21 0 0 0 20.500 53Z', '#ffab1e') + face('M38 28.600A29.500 29.500 0 0 1 60.500 31.200L54.500 40.500A19 19 0 0 0 40.500 37Z', '#ff3a14') +
      // the knob, cracked
      oval(46, 57, 21, 21, '#fff3d6', 2.6) + face('M29 68A20 20 0 0 0 65 63Q62 73 48 73Q36 73 29 68Z', '#e0a070') + face('M58 40 53 46 45 43 39 47 33 44 40 51 46 47.500 54 50.500 62 45Z', '#ff5a14') + face('M66 60 59 63 58 71 51 71 46 77 54 74.500 61 74.500 62.500 66 66.500 65Z', '#ff5a14') +
      // the wyrm, going on
      group('translate(46 57) rotate(-27) translate(16 0) scale(.96)', horn(1) + horn(-1) + path('M-46 0-38-6.500-24-7H-9Q-7-16 5-15.500 14-14 19-8H28L31-5V5L28 8H19Q14 14 5 15.500-7 16-9 7H-24L-38 6.500Z', '#e0203c', 2.8) +
        face('M-43 0-37 5H-7.500Q-5 14 5 13.500 12.500 12 18 6.500H27.500L29.500 4V1.500H-10Q-30 1.500-43 0Z', '#8c0f3e') + line('M-36-3.500H-11M20-5H26', '#ff9a7a', 2.2) + face('M21-6.500H27.500L29.500-4.500V4.500L27.500 6.500H21Z', '#ff8a2a') + line('M26-3.500V-2M26 2V3.500', '#5a0a1c', 2.4) +
        path('M-1-3 14-4.500 9-11.500 0-11Z', '#fff27a', 1.8) + path('M-1 3 14 4.500 9 11.500 0 11Z', '#fff27a', 1.8) + line('M7-4V-10M7 4V10', '#140c1f', 2.4))) + star(15, 20, .7) + star(87, 84, .8);
  },
  wear: [{ on: 'hips', at: [.13, -.03, .205], build }],
};
