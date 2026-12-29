// Any Other Business: the last item on the agenda, so nobody has ever left. The Board's own meeting room, worn at the belt: two padded
// doors in green baize under a gold pediment, the In Session lamp lit, the oxblood carpet hanging out like a tongue. The doors are kept
// ajar. Twelve pairs of eyes; one of them is against. When it is quiet they pull the doors to, and at a blow they all want the floor.
const D = Math.PI / 180, clamp = v => Math.min(1, Math.max(0, v)), wave = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- hanging from the belt (sg_loyalty_card.js hangs here too), where the other trinkets do: on the slope of the hip, looking a little up
// and out. wear.js finds the place and widens the piece to fit; this takes the widening back, so a square stays square.
export function hang(pivot) {
  const node = pivot.parent, holder = node.parent; node.rotation.set(-18 * D, 20 * D, 0, 'YXZ');
  if (holder?.parent?.isBone) holder.scale.setScalar(holder.scale.y);
}

// ---- the joinery. Drawn in millimetres from the hook down, made at nine tenths; across, up, out: where the hook is, in metres
const MM = .0009, PAINT = 'rubber';      // the smoothest of the surfaces: enamel, wood and card
export function joiner(k, across, up, out) {
  const { mix } = k, spot = ([x, y, z]) => [x * MM + across, y * MM + up, z * MM + out];
  const tris = (list, o) => { const p = [], c = []; for (const [q, col] of list) { p.push(...spot(q)); c.push(col); } const g = new k.THREE.BufferGeometry(); g.setAttribute('position', new k.THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); let i = 0; k.add(g, { ...o, color: () => c[i++] }); };
  const quad = (a, b, c, d) => [a, b, c, a, c, d];      // each [point, colour], turning left as you look at its face
  // an outline [[x, y], ...] (turning left) carried through rings [[inset, z, colour], ...]; cap closes the last one
  const loft = (line, rings, cap = true) => {
    const N = line.length, area = line.reduce((s, p, i) => { const q = line[(i + 1) % N]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1, out = [];
    const at = (i, [e, z, c]) => { const a = line[(i + N - 1) % N], b = line[i], d = line[(i + 1) % N], n1 = [b[1] - a[1], a[0] - b[0]], n2 = [d[1] - b[1], b[0] - d[0]], l1 = Math.hypot(...n1), l2 = Math.hypot(...n2), n = [n1[0] / l1 + n2[0] / l2, n1[1] / l1 + n2[1] / l2], q = 2 / Math.max(.6, n[0] ** 2 + n[1] ** 2); const P = [b[0] - n[0] * q * e * area, b[1] - n[1] * q * e * area, z]; return [P, typeof c === 'function' ? c(...P) : c]; };
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < N; i++) { const q = quad(at(i, rings[r]), at((i + 1) % N, rings[r]), at((i + 1) % N, rings[r + 1]), at(i, rings[r + 1])); out.push(...(area > 0 ? q : q.reverse())); }
    if (cap) { const last = line.map((_, i) => at(i, rings.at(-1))); for (const f of k.THREE.ShapeUtils.triangulateShape(last.map(([p]) => new k.THREE.Vector2(p[0], p[1])), [])) { const q = f.map(i => last[i]), s = (q[1][0][0] - q[0][0][0]) * (q[2][0][1] - q[0][0][1]) - (q[2][0][0] - q[0][0][0]) * (q[1][0][1] - q[0][0][1]); out.push(...(s > 0 ? q : q.reverse())); } }
    return out;
  };
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const brass = (x, y, z, nx, ny, nz) => mix('#a84c12', '#ffe07a', .35 + .45 * ny + .25 * Math.abs(nz)), rod = (pts, r, n, m) => k.tube(pts.map(spot), typeof r === 'function' ? u => r(u) * MM : r * MM, n, m), spun = (pts, n) => k.turn(pts.map(p => p.map(q => q * MM)), n);
  return { mix, spot, rod, spun, tris, quad, loft, box, brass };
}

const HOOK = .098, BACK = -.01, LEAF = { w: 41, y0: -127, y1: -39, hinge: 42, z: 35 };
function room(k) {
  const { mix, tris, quad, loft, box, brass, rod, spun, spot } = joiner(k, 0, HOOK, BACK), WOOD = { surface: PAINT }, GOLD = WOOD;
  const wood = (x, y, z) => mix(mix('#7c1c10', '#d8572a', clamp((y + 140) / 120) * .7 + .12 * Math.sin(y * .5 + x * .16)), '#ff9a58', .5 * wave(36, 41, z));
  const gild = l => mix('#a84c12', '#ffd75c', l);
  // ---- the frame, open in the middle, and the dark behind the doors
  const post = s => loft(box(...(s > 0 ? [43, -131, 59, -34] : [-59, -131, -43, -34])), [[0, 0, '#4a0f0c'], [0, 34, wood], [3, 40, wood]]);
  tris([...post(1), ...post(-1)], WOOD);
  tris(quad(...[[-44, -131], [44, -131], [44, -34], [-44, -34]].map(([x, y]) => [[x, y, 9], mix('#0a3a2c', '#0c0716', clamp((y + 131) / 70))])), WOOD);
  tris(quad(...[[-59, -34], [59, -34], [59, -131], [-59, -131]].reverse().map(([x, y]) => [[-x, y, 0], '#3a0a10'])), WOOD);
  for (const s of [1, -1]) for (const [y, a] of [[-39, 0], [-126, 1]]) tris(loft(box(s * 51 - 11, y - 5, s * 51 + 11, y + 5), [[0, 6, gild(.1)], [0, 39, gild(a ? .55 : .7)], [3, 44, gild(.95)]]), GOLD);
  tris([[-69, -34], [0, -34], [-22, 2], [0, -34], [22, 2], [-22, 2], [0, -34], [69, -34], [22, 2]].map(([x, y]) => [[-x, y, 3], '#3a0a10']).reverse().map((q, i, a) => a[i - i % 3 + 2 - i % 3]), WOOD);
  // ---- the step
  tris(loft([[-66, -145], [66, -145], [66, -138], [61, -131], [-61, -131], [-66, -138]], [[0, 0, gild(.1)], [0, 46, gild(.5)], [3, 51, gild(.95)]]), GOLD);
  // ---- the pediment: a beam, two swan necks, and the lamp between them
  tris(loft([[-68, -35], [68, -35], [71, -25], [-71, -25]], [[0, 0, gild(.1)], [0, 43, gild(.6)], [3, 48, gild(1)]]), GOLD);
  for (const s of [1, -1]) {
    const neck = [[69, -25], [60, -14], [46, -8], [31, 3], [19, 6], [11, 0], [13, -9], [20, -12], [16, -25]].map(([x, y]) => [x * s, y]);
    tris(loft(neck, [[0, 4, '#4a0f0c'], [0, 35, (x, y) => mix('#a02c16', '#e0602c', clamp((y + 25) / 30))]]), WOOD);
    k.add(rod([[68, -24], [58, -12], [44, -6], [30, 4], [17, 5], [12, -3], [18, -8]].map(([x, y]) => [x * s, y, 34]), 5, 7, 3), { ...GOLD, color: brass });
  }
  k.add(spun([[13, -26], [13, -17], [9, -13]], 7), { ...GOLD, at: spot([0, 0, 24]), color: brass });
  k.add(spun([[9.5, -14], [13.5, -3], [8.5, 6], [0, 9]], 7), { glow: .9, at: spot([0, 0, 24]), color: (x, y) => mix('#e8102c', '#ff8a6a', wave(-.008, .008, y - HOOK)) });
  // ---- the hook over the belt
  k.add(rod([[0, -20, 6], [0, 2, 10], [0, 14, 2], [0, 13, -18], [0, -8, -24]], 5.5, 6, 4), { ...GOLD, color: brass });
  // ---- the carpet: over the step and down, its end curling up
  const run = [[-129, 12], [-129.5, 52], [-136, 56], [-150, 53], [-163, 55], [-172, 63], [-172, 72]], C = [];
  for (let i = 0; i + 1 < run.length; i++) { const w = j => 21 + 2.4 * j * .9, c = (j, e) => e ? (j > 5 ? '#fff0a4' : '#ffc648') : mix('#8a0c30', '#ff4256', [.1, .85, 1, .55, .5, .8, 1][j]); for (const [a, b, e] of [[-1, -.72, 1], [-.72, .72, 0], [.72, 1, 1]]) { const P = (j, u) => [[u * w(j), ...run[j]], c(j, e)]; C.push(...quad(P(i + 1, a), P(i + 1, b), P(i, b), P(i, a)), ...(i > 2 ? quad(...[P(i, a), P(i, b), P(i + 1, b), P(i + 1, a)].map(([p]) => [[p[0], p[1], p[2] - 1.6], '#5a0820'])) : [])); } }
  tris(C, WOOD);
  // ---- the twelve
  const E = [], look = [[-29, 0], [0, 4], [29, -1]];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const against = r === 1 && c === 1, X = look[c][0] + (r % 2 ? 3 : -3), Y = -52 - r * 21.5 + look[c][1], z = 14 + (r % 2) * 5;
    for (const s of [1, -1]) {
      const O = Array.from({ length: 6 }, (_, i) => [X + s * 6.6 + Math.sin((i * 60 + 30) * D) * 6.2, Y + Math.cos((i * 60 + 30) * D) * 6.8 - (against && (s > 0 ? i === 5 : i === 0) ? 6 : 0), z]), col = against ? '#ff5a3a' : '#ffe65a', p = [X + s * 5.4, Y - .4];
      for (let i = 1; i < 5; i++) E.push([O[0], col], [O[i + 1], col], [O[i], col]); E.push(...quad(...[[-1.7, -2.4], [1.7, -2.4], [1.7, 2.4], [-1.7, 2.4]].map(([x, y]) => [[p[0] + x, p[1] + y, z + .8], '#14060a'])));
    }
  }
  tris(E, { glow: .9 });
  // ---- the doors: buttoned baize in a gold edge. The two are told apart by their glow
  for (const s of [1, -1]) {
    const M = { part: 'motion', glow: s > 0 ? 0 : .01 }, { w, y0, y1, hinge, z } = LEAF, f = z + 4, X = u => s * (hinge - w * u), Y = v => y0 + (y1 - y0) * v, L = [];
    const nu = 2, nv = 4, m0 = 5 / w, m1 = 5 / (y1 - y0), P = (i, j) => [X(m0 + (1 - 2 * m0) * i / (2 * nu)), Y(m1 + (1 - 2 * m1) * j / (2 * nv)), f];
    const put = (a, b, c) => { const q = (b[0][0] - a[0][0]) * (c[0][1] - a[0][1]) - (c[0][0] - a[0][0]) * (b[0][1] - a[0][1]); L.push(...(q > 0 ? [a, b, c] : [a, c, b])); };
    for (let j = 0; j <= 2 * nv; j++) for (let i = 0; i <= 2 * nu; i++) if (!((i + j) % 2)) {
      const l = .55 + .45 * j / 2 / nv, edge = !i || !j || i === 2 * nu || j === 2 * nv, mid = [P(i, j).map((q, n) => n === 2 ? q + (edge ? 3 : 6) : q), mix('#17a052', '#7dfb8c', l)], C = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => [i + a, j + b]);
      for (let n = 0; n < 4; n++) { const a = C[n], b = C[(n + 1) % 4]; if ([a, b].some(q => q[0] < 0 || q[1] < 0 || q[0] > 2 * nu || q[1] > 2 * nv)) continue; put(mid, [P(...a), mix('#053c24', '#0f7a42', l)], [P(...b), mix('#053c24', '#0f7a42', l)]); }
    } else if (i && j && i < 2 * nu && j < 2 * nv) { const [x, y] = P(i, j), q = [[0, -2.6], [2.4, 1.6], [-2.4, 1.6]].map(([a, b]) => [[x + a, y + b, f + .6], '#d88a24']), top = [[x, y, f + 4], '#fff3b8']; for (let n = 0; n < 3; n++) put(q[n], q[(n + 1) % 3], top); }
    const O = box(Math.min(X(0), X(1)), y0, Math.max(X(0), X(1)), y1);
    L.push(...loft(O, [[0, z - 2, '#7a3410'], [0, z + 5, '#e89a2c'], [2.5, z + 7, '#fff0a4'], [5.5, z + 4, '#b8601a']], false));
    L.push(...quad(...[O[0], O[3], O[2], O[1]].map(([x, y]) => [[x, y, z - 2], '#8a1034'])));
    tris(L, { ...M, surface: PAINT });
    k.add(k.gem(7 * MM), { ...M, surface: PAINT, at: spot([s * 8, -86, f + 7]), scale: [.9, 1.5, 1], color: (x, y) => mix('#d87a1c', '#fff6c0', wave(-.086, -.07, y - HOOK)) });
  }
  return { pivot: [0, 0, 0], animate({ t, hit, power, pivot }) {
    hang(pivot);
    const u = (t / 7.3) % 1, shy = wave(.62, .635, u) * wave(.9, .8, u), look = .5 + .5 * Math.sin(t * .9), knock = Math.exp(-(((u - .645) * 90) ** 2)) * 5;
    pivot.children.forEach((leaf, i) => {      // each on its own hinge
      const s = leaf.material.userData.glow ? -1 : 1, open = (46 + 10 * (s > 0 ? look : 1 - look)) * (1 - shy) + 3 * shy + knock, a = s * (open + (112 - open) * power + hit * 6 * Math.sin(t * 40)) * D, x = s * LEAF.hinge * MM, z = LEAF.z * MM + BACK;
      leaf.rotation.y = a; leaf.position.set(x - (x * Math.cos(a) + z * Math.sin(a)), 0, z - (z * Math.cos(a) - x * Math.sin(a)));
    });
  } };
}

export default {
  id: 'sg_other_business', name: "Any Other Business", base: 'trinket', slot: 'trinket', cls: 'shift_lead',
  note: 'The meeting ended years ago. Somebody should tell the twelve inside.',
  sky: 'orchid',
  icon({ path, face, line, oval, star, mirror, group, ink }) {
    const GREEN = '#1c9a52', LIT = '#5fe884', DEEP = '#0a5230', WOOD = '#b03a1c';
    const pad = (x, y) => face('M' + x + ' ' + (y - 6.4) + 'L' + (x + 4.6) + ' ' + y + 'L' + x + ' ' + (y + 6.4) + 'L' + (x - 4.6) + ' ' + y + 'Z', GREEN) + face('M' + x + ' ' + (y - 5.6) + 'L' + (x + 3.6) + ' ' + (y - .6) + 'L' + (x - 3.6) + ' ' + (y - .6) + 'Z', LIT);
    const eyes = (x, y, c = '#ffe94a', against) => [-1, 1].map(s => (against ? path('M' + (x + s * 9.2) + ' ' + (y - 4.4) + 'L' + (x + s * 1.2) + ' ' + (y - .4) + 'Q' + (x + s * 1) + ' ' + (y + 4.6) + ' ' + (x + s * 5) + ' ' + (y + 4.6) + 'Q' + (x + s * 9.6) + ' ' + (y + 4) + ' ' + (x + s * 9.2) + ' ' + (y - 4.4) + 'Z', c, 0) : oval(x + s * 5, y, 4.3, 5, c, 0)) + oval(x + s * 4, y + 1, 1.7, 2.4, ink, 0)).join('');
    // one half of it: the door on its hinge, the post, half the pediment
    const half = path('M15 38H26V80H15Z', WOOD, 2.6) + face('M16.6 40H20V78H16.6Z', '#f0713c') + path('M13 36H28V42H13ZM13 76H28V82H13Z', 'gold', 2.2) +
      path('M25 39 41 43.5V85L25 79Z', 'gold', 2.6) + face('M27.4 42.4 38.6 45.6V81L27.4 77Z', DEEP) + pad(33, 50.500) + pad(33, 61.800) + pad(33, 73) + oval(38.6, 63.5, 3.1, 3.900, '#ffe88e', 2) +
      path('M14 29Q22 27 28 20Q35 11 43 15Q46 18 44 21Q41 21 41 25L43 29Z', WOOD, 2.6) + line('M14 27.500Q22 25 28 18.500Q35 10 43 14Q46.500 17.500 42.500 20.500', ink, 7) + line('M14 27.500Q22 25 28 18.500Q35 10 43 14Q46.500 17.500 42.500 20.500', '#ffc648', 3.4);
    return group('translate(4.5 2) scale(.91)', path('M24 34H76V82H24Z', '#0c1a1c', 2.6) + eyes(50, 44) + eyes(50, 56.500, '#ff5a3a', 1) + eyes(50, 69) +
      path('M9 80H91V89H9Z', 'gold', 2.8) + line('M12 83H88', '#fff3b8', 1.600) +
      // the carpet
      path('M38 78H62L65 92Q66 97 71 97.500H29Q34 97 35 92Z', '#d8203e', 2.8) + face('M39.600 79.400H43L40.500 96H34Q37 94 37.400 91ZM60.400 79.400H57L59.500 96H66Q63 94 62.600 91Z', '#ffc648') + face('M44 80H56L56.600 85H43.400Z', '#ff6a70') +
      mirror(half) + path('M9 28H91L88 36H12Z', 'gold', 2.8) + line('M14 31H86', '#fff3b8', 1.600) +
      // in session
      path('M44 28V22H56V28Z', 'gold', 2.4) + path('M42.500 22Q40 9 50 7Q60 9 57.500 22Z', '#ff2a3c', 2.8) + face('M46 17Q45.500 12 50 10.500Q48.500 13.500 49 18Z', '#ffc0b0')) + star(88, 14, .7) + star(12, 13, .5);
  },
  wear: [{ on: 'hips', at: [.13, -.045, .215], build: room }],
};
