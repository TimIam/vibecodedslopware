// Slippers of the Wet Floor: soaked bath slippers with a lifebelt round the ankle, a squeegee under the toe and, for a pompom, the cone
// that warns about them. The cone blows bubbles: one swells at its tip, wobbles and bursts; a blow bursts it early.
// The toe is long on purpose: a Hexer's robe hangs to the ankle, a hand in front of it, and the cone has to stand clear of the hem.
// So it is a slipper that bends: whatever the foot is doing, the toe lies back until its blade is on the floor, not under it.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const jag = i => { const s = Math.sin(i * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };

const FLOOR = -.09, HINGE = [0, -.066, .205], BLADE = .458;      // the ground, from the ankle; where the toe bends; where the squeegee hangs
const CONE = { at: [.006, .054, .374], lean: 16, out: 9, tall: .165 };
const R = Math.PI / 180, along = l => [CONE.at[0] + l * Math.sin(CONE.out * R), CONE.at[1] + l * Math.cos(CONE.out * R) * Math.cos(CONE.lean * R), CONE.at[2] + l * Math.cos(CONE.out * R) * Math.sin(CONE.lean * R)];
const TIP = along(CONE.tall), BUBBLE = .056, MID = along(CONE.tall + BUBBLE * .86);
const curl = z => .036 * wave(.27, .45, z);          // how far the toe turns up
// [forwards, half width, top]: heel to instep, and the toe, which starts inside it and goes low under a hem before it gets fat
const HEEL = [[-.148, .058, .0], [-.12, .1, .04], [-.05, .13, .05], [.06, .132, .054], [.19, .117, .038], [.245, .1, .01]];
const TOE = [[.178, .119, .042], [.23, .118, .036], [.29, .121, .036], [.36, .128, .052], [.415, .112, .045], [.452, .07, .012]];

// a skin over rows of points, smooth all over; pick(j) says which strips to give, so that one skin can have two colours. inside: a point
// it faces away from (its own middle by itself, which a flat one does not have)
function skin(T, rows, loop, pick = () => true, inside = null) {
  const n = rows[0].length, P = rows.flat().map(p => new T.Vector3(...p)), N = P.map(() => new T.Vector3()), mid = inside ? new T.Vector3(...inside) : P.reduce((s, p) => s.add(p), new T.Vector3()).divideScalar(P.length), tri = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < (loop ? n : n - 1); j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; tri.push([j, a, b, c], [j, b, d, c]); }
  const u = new T.Vector3(), w = new T.Vector3(); let out = 0;
  for (const [, a, b, c] of tri) { u.subVectors(P[b], P[a]); w.subVectors(P[c], P[a]); u.cross(w); out += u.dot(w.subVectors(P[a], mid)); for (const q of [a, b, c]) N[q].add(u); }
  const s = out < 0 ? -1 : 1, pos = [], nor = [];
  for (const [j, a, b, c] of tri) if (pick(j)) for (const q of s < 0 ? [a, c, b] : [a, b, c]) { pos.push(...P[q].toArray()); const v = N[q].clone().normalize().multiplyScalar(s); nor.push(v.x, v.y, v.z); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); return g;
}
const flat = g => { g = g.toNonIndexed(); g.deleteAttribute('normal'); return g; };      // hard edges

function slipper(k) {
  const mix = k.mix, T = k.THREE, C = c => new T.Color(c), RUBBER = { surface: 'rubber' }, FRONT = { part: 'motion' };
  const side = (x, w) => x < 0 ? x * w * .92 : x * w;      // the inner side is a little slimmer: the other foot goes past it

  // ---- the slipper: sodden dark at the sole, bright on top
  const M = 8, hoop = ([z, w, top]) => Array.from({ length: M + 1 }, (_, j) => { const a = j / M * Math.PI, c = Math.cos(a), y0 = -.064 + curl(z); return [side(Math.sign(c) * Math.abs(c) ** .75, w), y0 + (top - y0) * Math.max(0, Math.sin(a)) ** .72, z]; });
  const lid = row => skin(T, [row.slice(0, M / 2 + 1), row.slice(M / 2).reverse()], false, undefined, [0, 0, .15]);      // closes an end
  const teal = (x, y, z, nx, ny) => {
    const wet = y - curl(z), c = mix('#033a78', '#06a9b4', wave(-.066, .0, wet)); c.lerp(C('#4ffbd6'), wave(.1, .95, ny) * wave(-.03, .035, wet) * .9);
    return c.lerp(C('#04587c'), .8 * wave(.088, .055, Math.hypot(x - CONE.at[0], z - CONE.at[2])) * wave(.4, .8, ny));      // under the cone
  };
  const back = HEEL.map(hoop), front = TOE.map(hoop);
  k.add(skin(T, back, false), { ...RUBBER, color: teal }).add(lid(back[0]), { ...RUBBER, color: teal });
  k.add(skin(T, front, false), { ...RUBBER, ...FRONT, color: teal }).add(lid(front[front.length - 1]), { ...RUBBER, ...FRONT, color: teal });

  // ---- a lifebelt round the ankle, with the wet dark inside
  const S = 12, belt = [[.127, .055], [.123, .108], [.144, .134], [.165, .1], [.143, .012]].map(([r, y]) => Array.from({ length: S }, (_, i) => { const a = i / S * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [c * (c < 0 ? r * .92 : r), y + .008 * s, .006 + s * r * .97]; }));
  for (const red of [true, false]) k.add(skin(T, belt, true, j => (j % 3 === 1) === red), { ...RUBBER, color: (x, y, z, nx, ny) => (red ? mix('#a80f3c', '#ff5a5c', .5 + ny * .6) : mix('#c8a0ac', '#fffdf0', .7 + ny * .5)).lerp(C('#0a3560'), wave(.137, .122, Math.hypot(x, z)) * .8) });
  k.add(new T.CircleGeometry(.13, 8), { ...RUBBER, at: [0, .062, .006], rot: [-90, 0, 0], color: (x, y, z) => mix('#04304e', '#0b6a80', wave(-.1, .12, z)) });

  // ---- the sole: thick rubber, turned up in front, the blade across the toe
  const sole = (L, M) => { const ring = (s, y) => [...L.map(([z, w]) => [w, z]), ...L.map(([z, w]) => [-w * .92, z]).reverse()].map(([x, z]) => [x * s, y + curl(z), .15 + (z - .15) * (1 + (s - 1) * .5)]), low = ring(1, FLOOR), n = L.length;
    k.add(skin(T, [ring(1, -.054), ring(1.1, -.068), low], true), { ...M, color: navy }).add(skin(T, [low.slice(0, n), low.slice(n).reverse()], false, undefined, [0, 1, .1]), { ...M, color: navy }); };
  const navy = (x, y, z, nx, ny) => mix('#1b1552', '#6a5ae6', wave(-.09, -.055, y - curl(z)) * .7 + Math.max(0, ny) * .5);
  sole(HEEL.slice(0, 5), RUBBER); sole([TOE[0], ...TOE.slice(2)], { ...RUBBER, ...FRONT });
  k.add(k.plate([[-.1, 0], [.128, 0], [.122, .028], [-.094, .028]], .036, 0), { ...RUBBER, ...FRONT, at: [0, -.057, BLADE + .004], color: (x, y, z, nx, ny) => mix('#e08a00', '#ffe04a', .45 + ny * .5) });
  k.add(k.plate([[-.108, 0], [.138, 0], [.122, .04], [-.094, .04]], .016, 0), { ...RUBBER, ...FRONT, at: [0, FLOOR, BLADE], rot: [-10, 0, 0], color: (x, y) => mix('#d61a4c', '#ff6468', wave(FLOOR, -.05, y)) });

  // ---- the cone
  const put = { ...RUBBER, ...FRONT, at: CONE.at, rot: [CONE.lean, 0, -CONE.out] }, cone = prof => k.turn(prof, 8);
  const yellow = (x, y, z, nx, ny) => mix('#e88a00', '#ffe52e', .55 + nx * .25 + ny * .3 + wave(.03, .2, y) * .25), foot = flat(k.turn([[.09, -.018], [.09, .006], [.076, .015], [.04, .015]], 4));
  k.add(foot.rotateY(Math.PI / 4), { ...put, color: (x, y, z, nx, ny) => mix('#d87400', '#ffd21a', .3 + ny * .7) });
  k.add(cone([[.053, .008], [.0425, .054]]), { ...put, color: yellow });
  k.add(cone([[.0435, .054], [.0345, .096]]), { ...put, color: (x, y, z, nx) => mix('#1b1552', '#3c34a0', .4 + nx * .4) });
  k.add(cone([[.033, .096], [.021, .143]]), { ...put, color: yellow });
  k.add(cone([[.02, .142], [.027, .15], [.016, CONE.tall]]), { ...put, color: '#ff4d5e' });

  // ---- suds and drips
  const film = (x, y, z, nx, ny, nz) => { const c = mix('#38b8f0', '#b8fbff', .5 + ny * .5); c.lerp(C('#ff9df0'), wave(.1, -.7, ny + nx * .4) * .7); return c.lerp(C('#ffffff'), wave(.8, .95, nx * .35 + ny * .75 + nz * .55)); };
  for (const [x, y, z, r] of [[.1, .012, .318, .037], [.124, -.014, .268, .026]]) k.add(k.ball(r, 7, 5), { ...RUBBER, ...FRONT, at: [x, y, z], color: film });
  const tear = k.bend(k.ball(1, 4, 3), v => { if (v.y > .3) v.set(v.x * .5, v.y * 1.5 + .1, v.z * .5); });
  for (const [x, z, r] of [[.147, .065, .021], [.146, -.05, .017], [.05, -.15, .02]]) k.add(tear, { ...RUBBER, at: [x, .044 - r * 1.8, z], scale: [r, r * 1.35, r], color: (a, y, c, nx, ny) => mix('#f4ffff', '#36b8f4', wave(.04 - r * 3, .05, y) - ny * .2) });

  // ---- the bubble in the making, and what is left of it
  k.add(k.ball(BUBBLE, 9, 6), { surface: 'glass', glow: .35, ...FRONT, at: MID, color: film });
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, e = i % 2 ? .6 : -.1, c = Math.cos(e) * .062; k.add(k.gem(.0135), { glow: .7, ...FRONT, at: [MID[0] + Math.cos(a) * c, MID[1] + Math.sin(e) * .062, MID[2] + Math.sin(a) * c], scale: [1, 1.4, 1], color: '#b8fbff' }); }
}

// how far the toe must lie back for the blade to stay on the floor; by itself (no hero over it) the slipper lies flat
const wearer = new WeakMap();
function bend(k, node, h = HINGE) {
  let hero = wearer.get(node); if (!hero) { hero = node.parent; while (hero && !hero.userData.char) hero = hero.parent; if (!hero) return 0; wearer.set(node, hero); }
  node.updateWorldMatrix(true, false);
  const E = node.matrixWorld.elements, A = E[9], B = E[5], y = E[1] * h[0] + E[5] * h[1] + E[9] * h[2] + E[13] - hero.matrixWorld.elements[13];      // world height of a point: y + B up + A forwards
  const f = BLADE - h[2], u = FLOOR - h[1], r = Math.hypot(A, B) * Math.hypot(f, u), now = Math.atan2(B * u + A * f, B * f - A * u), want = Math.asin(Math.min(1, Math.max(-1, -y / r)));      // the blade stands at r sin(now + turn)
  return Math.min(1.15, Math.max(0, want - now));
}

export default {
  id: 'sg_wet_slippers', name: "Slippers of the Wet Floor", base: 'cloth_feet', slot: 'feet', cls: 'auditor',
  note: 'The floor was dry until these came in.',
  sky: 'ocean',
  icon(K) {
    const { path, face, oval, group } = K;
    const cone = group('rotate(13 71 50)',
      path('M54 47 88 47 92 55H50Z', '#ffb41e', 3) + face('M55 48.6H87L88 50.6H54Z', '#ffe98e') +
      path('M60 48 67 14H75L82 48Q71 52 60 48Z', '#ffd91e', 3) + face('M74 15.5 80.5 47.4 74 49Z', '#f29a10') +
      path('M62.6 36 65 24.5H77L79.4 36Q71 39 62.6 36Z', '#2b2188', 1.6) + path('M65 9H77V16H65Z', '#ff4058', 2.6));
    const shoe = path('M5 66Q0 80 10 82H66Q82 82 92 72L88 62H8Z', '#4a3cc8', 3) + face('M6 74Q6 80 11 80.4H66Q78 80 87 74L85 71Q76 75 66 75Z', '#241a74') +
      path('M6 70Q-1 46 20 42L46 43Q56 50 66 49Q88 47 91 66Q80 73 66 73H12Q7 73 6 70Z', '#10b9b6', 3) + face('M6.6 69Q5 62 7 57Q30 66 60 63Q80 62 90 65Q79 71.5 66 71.5H12Q8 71.5 6.6 69Z', '#0675a0') + face('M50 47.6Q56 51.4 66 50.6Q82 49 87.6 58Q76 53 64 55Q55 56 50 47.6Z', '#7dffe0') +
      // the lifebelt
      path('M1 32Q1 20 26 20 51 20 51 32V40Q51 53 26 53 1 53 1 40Z', '#fff6e0', 3) + face('M2.4 40Q8 48 26 48 44 48 49.6 40 49.6 51.6 26 51.6 2.4 51.6 2.4 40Z', '#e3b9b4') +
      face('M19 38.6H33L34 51.8H18Z M2.4 31 9 36.4 8 48.4Q2.6 45.4 2.4 40Z M49.6 31 43 36.4 44 48.4Q49.4 45.4 49.6 40Z M19 21.3H33L32 25.4H20Z', '#ff4058') + path('M7 32Q8 25 26 25 44 25 45 32 42 39 26 39 10 39 7 32Z', '#0b2a62', 2.4) +
      // the blade
      path('M80 71 98 63 100 69 82 78Z', '#ffc21e', 2.6) + path('M83 78 100 69.5 104 82 86 91Z', '#ff4058', 2.6);
    const bubble = oval(80, 0, 13, 13, '#8fe9ff', 2.8) + face('M69.5 4Q74 11.6 82 11.4 90 10 91.4 2 86 8 80 7.6 74 7.4 69.5 4Z', '#ff9df0') + oval(76, -5, 4, 3, '#ffffff', 0);
    return group('translate(5 9) scale(.54)', shoe + cone) + group('translate(7 23) scale(.8)', shoe + cone + bubble);
  },
  wear: [{ on: 'foot_L', build(k) {
    slipper(k);
    const put = (mesh, c, x, y = x) => { mesh.scale.set(x, y, x); mesh.position.set(c[0] * (1 - x) - HINGE[0], c[1] * (1 - y) - HINGE[1], c[2] * (1 - x) - HINGE[2]); };      // sized about a point of its own
    return { pivot: HINGE, animate({ t, hit, cast, pivot }) {
      const [, ball, spray] = pivot.children; if (!spray) return;
      const node = pivot.parent, right = node.scale.x * (node.parent?.scale.x ?? 1) < 0, u = (t / 4.6 + (right ? .45 : 0)) % 1;      // the feet take turns
      pivot.rotation.x = -bend(k, node);
      const struck = wave(.05, .4, Math.max(hit, cast * .6)), grown = u < .84 ? .22 + .78 * wave(0, .7, u) : 0, s = Math.max(.001, grown * (1 - struck)), wob = .06 * Math.sin(t * 7) * grown;
      put(ball, TIP, s * (1 + wob), s * (1 - wob));
      const b = u >= .84 ? (u - .84) / .07 : 0; put(spray, MID, struck > .02 && u < .84 ? struck * 1.1 : b > 0 && b < 1 ? .7 + b * .9 : .001);
    } };
  } }],
};
