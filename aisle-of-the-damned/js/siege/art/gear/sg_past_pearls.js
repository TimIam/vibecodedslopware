// Baroness Bestbefore's pearls: three strands, fresh at one shoulder and well past it at the other, where they have gone green and a
// toadstool has moved in. The biggest one, in the cameo's place, turned out to be an egg. The chick is what moves.
const D = Math.PI / 180;
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = i => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };

// ---- lying on the chest (sg_poor_match.js uses this too). Two things a rigid part cannot know: what else is worn there, and that it was
// widened to fit. So on the first frame on a hero a few rays find how far a chest piece stands out where the pendant hangs.
//   pendant: moves out by that much, and gets its own proportions back (back: the depth of its underside)
//   strands: stretch forwards from the nape by that much, and get half of theirs back
let T;
const NAPE = -.1, LIFT = .17;
export const useThree = three => { T = three; };
export function lie(pivot, { pendant = false, back = .225 } = {}) {
  const node = pivot.parent, holder = node?.parent, bone = holder?.parent; if (!bone?.isBone || pivot.userData.lies) return;
  bone.updateWorldMatrix(true, true); if (Math.abs(holder.matrixWorld.determinant()) < 1e-12) return;      // not on show yet
  pivot.userData.lies = true;
  const own = node.name.split('#')[0], others = bone.children.filter(c => c !== holder && /^sg_/.test(c.children[0]?.name) && !c.children[0].name.startsWith(own));
  let out = others[0]?.userData.standsOut ?? 0;      // one part of the necklace asks for all
  if (others.length && !out) {
    for (const x of [-.055, 0, .055]) for (const y of [.05, .09, .13, .17]) {
      const from = holder.localToWorld(new T.Vector3(x, y, .8)), to = holder.localToWorld(new T.Vector3(x, y, 0)), hit = new T.Raycaster(from, to.sub(from).normalize()).intersectObjects(others, true)[0];
      if (hit) out = Math.max(out, holder.worldToLocal(hit.point).z);
    }
    others[0].userData.standsOut = out;
  }
  const dz = Math.min(LIFT, Math.max(0, out - back - .012)), { x: sx, y: h, z: sz } = holder.scale, wide = h / Math.abs(sx), deep = h / sz;
  if (pendant) { node.scale.set(wide, 1, deep); node.position.z = back * (1 - deep) + dz; }
  else { const s = (back + dz - NAPE) / (back - NAPE); node.scale.set(Math.sqrt(wide), 1, s); node.position.z = NAPE * (1 - s); }
}

// ---- the strands, from the middle of the chest to the hero's left shoulder; the right one is the same
const STRANDS = [
  { r: .033, n: 4, first: 0, path: [[0, .222, .185], [.066, .236, .172], [.118, .262, .11], [.134, .286, .03], [.122, .296, -.03]] },
  { r: .041, n: 4, first: 1.27, path: [[0, .125, .232], [.08, .146, .224], [.146, .196, .172], [.176, .25, .08], [.158, .284, .0]] },
];
function strands(k) {
  const V = k.THREE, { mix } = k; useThree(V);
  const pearl = (p, r, age, seed) => {      // a cap that faces out: the rest is never seen
    const out = new V.Vector3(p.x * .75, .05, p.z + .02).normalize(), g = new V.SphereGeometry(r, 10, 2, 0, Math.PI * 2, 0, Math.PI * .56); g.rotateY(seed); g.applyQuaternion(new V.Quaternion().setFromUnitVectors(new V.Vector3(0, 1, 0), out));
    const tone = (a, b, c) => age < .5 ? mix(a, b, wave(.2, .5, age)) : mix(b, c, wave(.5, .72, age)), lit = tone('#fffaf4', '#fff0b4', '#d6f59a'), mid = tone('#f9d6de', '#f8d684', '#8ed268'), low = tone('#b0709e', '#c07c3c', '#238060');
    k.add(g, { at: [p.x + out.x * r * .3, p.y, p.z + out.z * r * .3], color: (x, y, z, nx, ny, nz) => { const q = .5 + .55 * ny + .2 * (nx * out.z - nz * out.x); return q > .5 ? mix(mid, lit, (q - .5) * 2.2) : mix(low, mid, q * 2); } });
  };
  STRANDS.forEach(({ r, n, first, path }, s) => { for (const side of [1, -1]) {
    const curve = new V.CatmullRomCurve3(path.map(p => new V.Vector3(side * p[0], p[1], p[2]))), long = curve.getLength();
    for (let i = side < 0 && !first ? 1 : 0; i < n; i++) { const d = (i + first) * r * 1.9; if (d > long - .02) continue; const p = curve.getPointAt(d / long); pearl(p, r * (1 - .06 * i), .5 + p.x * 2.4 + .14 * (hash(i + s * 7 + side) - .5), i + s); }
  } });
  // round the nape, and the clasp the strands run into
  const GOLD = { surface: 'gold', color: (x, y, z, nx, ny) => mix('#d8741a', '#ffdd62', .45 + .55 * ny) };
  k.add(k.tube([[.15, .286, -.01], [.12, .302, -.075], [0, .302, -.13], [-.12, .302, -.075], [-.15, .286, -.01]], .013, 6, 3), GOLD);
  for (const s of [1, -1]) k.add(k.ball(.032, 5, 3), { ...GOLD, at: [s * .15, .286, .002], scale: [1.1, .7, 1] });
  // the toadstool
  const at = [.134, .27, .185]; k.add(new V.CylinderGeometry(.007, .01, .04, 4, 1, true), { at, rot: [14, 0, -8], color: '#fff0d2' });
  k.add(k.turn([[.034, -.004], [.028, .016], [0, .028]], 7), { at: [at[0] + .003, at[1] + .022, at[2] + .006], rot: [20, 0, -10], color: (x, y) => mix('#9a1034', '#ff5e48', wave(at[1] + .015, at[1] + .05, y)) });
}

// ---- the hatched one, in a gold frame on plum velvet
const EGG = [0, .074, .284];
function pendant(k) {
  const V = k.THREE, { mix } = k, GOLD = { surface: 'gold', color: (x, y, z, nx, ny, nz) => mix('#d8741a', '#ffdd62', .4 + .5 * ny + .25 * nz) };
  k.add(k.bend(k.ring(1, .19, 12, 4), p => { p.x *= .072; p.y *= .088; p.z *= .1; }), { ...GOLD, at: [0, .1, .24] });
  k.add(new V.CircleGeometry(1, 10), { at: [0, .1, .24], scale: [.068, .084, 1], color: (x, y) => mix('#a02a7c', '#2b0a34', wave(.06, .18, y)) });
  k.add(k.ball(.019, 5, 3), { ...GOLD, at: [0, .2, .24], scale: [1.2, 1, .9] });
  // the shell: a cup with a broken rim
  const N = 12, R = .056, p = [], n = [], ring = (j, i) => { const a = i / N * 2 * Math.PI, t = [180, 138, 98, i % 2 ? 60 : 84][j] * D; return [Math.sin(t) * Math.sin(a), Math.cos(t) * 1.02, Math.sin(t) * Math.cos(a)]; };
  for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const a = ring(j, i), b = ring(j, i + 1), c = ring(j + 1, i), d = ring(j + 1, i + 1); for (const t of j ? [[a, b, d], [a, d, c]] : [[a, d, c]]) for (const v of t) { p.push(...v.map(q => q * R)); n.push(...v); } }
  const g = new V.BufferGeometry(); g.setAttribute('position', new V.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new V.Float32BufferAttribute(n, 3));
  k.add(g, { at: EGG, color: (x, y, z, nx, ny) => y > EGG[1] + .004 ? '#fffaf0' : mix('#b06a9c', '#fff0e6', .62 + .62 * ny) });
}
function chick(k) {
  const { mix } = k, M = { part: 'motion' }, [x0, y0, z0] = EGG, Y = y0 + .041;
  k.add(k.ball(.046, 8, 5), { ...M, at: [x0, Y, z0], color: (x, y) => mix('#f08a1c', '#ffe14a', wave(Y - .03, Y + .012, y)) });
  k.add(k.gem(.019), { ...M, at: [x0, Y - .004, z0 + .048], scale: [1, .7, 1], color: (x, y) => y > Y - .004 ? '#ff8a2a' : '#c8481c' });
  for (const s of [1, -1]) k.add(new k.THREE.SphereGeometry(.0125, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1.25, .5), { ...M, at: [x0 + s * .0225, Y + .01, z0 + .039], rot: [-10, s * 28, 0], color: '#160a1e' }), k.add(new k.THREE.CircleGeometry(.0042, 4), { ...M, at: [x0 + s * .021 + .004, Y + .0165, z0 + .0475], rot: [-20, 0, 0], color: '#ffffff' });
  // the lid, worn as a hat
  const N = 8, V = k.THREE, p = []; for (let i = 0; i < N; i++) { const q = j => { const a = j / N * 2 * Math.PI, t = (j % 2 ? 58 : 84) * D; return [Math.sin(t) * Math.sin(a), Math.cos(t), Math.sin(t) * Math.cos(a)]; }, m = j => { const a = j / N * 2 * Math.PI; return [.6 * Math.sin(a), .84, .6 * Math.cos(a)]; }; p.push(...q(i), ...q(i + 1), ...m(i + 1), ...q(i), ...m(i + 1), ...m(i), ...m(i), ...m(i + 1), 0, 1.04, 0); }
  const g = new V.BufferGeometry(); g.setAttribute('position', new V.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  k.add(g, { ...M, at: [x0, Y + .014, z0 - .004], rot: [-10, 0, -12], scale: .045, color: (x, y) => mix('#d79ab8', '#fff6ea', wave(Y + .02, Y + .045, y)) });
}

export default {
  id: 'sg_past_pearls', name: "Pearls Past Their Prime", base: 'neck', slot: 'neck', cls: 'hexer',
  note: 'One has hatched. The Baroness calls it an heirloom.',
  sky: 'orchid',
  icon({ path, face, line, oval, repeat, star, group, ink }) {
    const FRESH = ['#fff3ee', '#e0a0c0', '#ffffff'], OLD = ['#ffe9a0', '#d8923e', '#fffbe0'], GREEN = ['#b8ec78', '#3a9a60', '#f2ffd0'];
    const pearl = (x, y, r, [c, low, hi]) => oval(x, y, r, r, c, 2.6) + face('M' + (x - r * .86) + ' ' + (y + r * .1) + 'A' + r * .87 + ' ' + r * .87 + ' 0 0 0 ' + (x + r * .86) + ' ' + (y + r * .1) + 'Q' + x + ' ' + (y + r * .85) + ' ' + (x - r * .86) + ' ' + (y + r * .1) + 'Z', low) + face('M' + (x - r * .55) + ' ' + (y - r * .2) + 'Q' + (x - r * .45) + ' ' + (y - r * .75) + ' ' + (x + r * .1) + ' ' + (y - r * .7) + 'Q' + (x - r * .3) + ' ' + (y - r * .5) + ' ' + (x - r * .55) + ' ' + (y - r * .2) + 'Z', hi);
    const tooth = 'L34 63L40 70L46 62L52 70L58 62L64 70L70 63';
    return line('M17 14Q50 2 83 14', ink, 7.5) + line('M17 14Q50 2 83 14', '#ffc648', 3.6) +
      pearl(31, 19, 6.6, FRESH) + pearl(43, 25, 7, FRESH) + pearl(57, 25, 7, OLD) + pearl(69, 19, 6.6, GREEN) +
      pearl(15, 20, 8.4, FRESH) + pearl(12.5, 37, 9, FRESH) + pearl(20, 53.5, 9.6, FRESH) + pearl(85, 20, 8.4, GREEN) + pearl(87.5, 37, 9, GREEN) + pearl(80, 53.5, 9.6, GREEN) +
      // the frame, its velvet
      path('M50 30Q60 29 65 36Q77 41 77 53Q82 63 76 73Q74 85 63 88Q50 97 37 88Q26 85 24 73Q18 63 23 53Q23 41 35 36Q40 29 50 30Z', 'gold', 2.8) + path('M50 38Q71 40 71 63Q71 86 50 88Q29 86 29 63Q29 40 50 38Z', '#6d1a5e', 2) + face('M50 40Q69 42 69 60Q60 46 50 46Q40 46 31 60Q31 42 50 40Z', '#a83288') +
      // the chick, its hat, its shell
      oval(52, 58, 16.5, 16.5, '#ffd638', 2.6) + face('M37 64Q45 74 52 74Q64 74 68 62Q60 70 52 70Q44 70 37 64Z', '#f59a1e') +
      oval(45.5, 57.5, 3.3, 4.2, ink, 0) + oval(59, 57.5, 3.3, 4.2, ink, 0) + oval(46.6, 56, 1.2, 1.4, '#ffffff', 0) + oval(60.1, 56, 1.2, 1.4, '#ffffff', 0) + path('M47.5 62.5Q52.3 58.5 57 62.5L52.3 67.5Z', '#ff7a24', 1.8) +
      group('rotate(12 54 44)', path('M39 50Q39 34 54 34Q69 34 69 50L63 45L58.5 50L54 45L49.5 50L45 45Z', '#fff3ee', 2.6) + face('M61 37.5Q67 41 67.4 47L63.5 43.5Z', '#e0a0c0')) +
      path('M30 66' + tooth + 'Q71 89 50 89Q29 89 30 66Z', '#fff3ee', 2.8) + face('M69 68Q68 87 50 87.5Q40 87.5 35 82Q58 86 69 68Z', '#e0a0c0') + line('M34 71Q34.5 76 37 79', '#ffffff', 2.6) +
      // the toadstool
      group('translate(-3 6)', path('M83 8L82 18L88 18L87 8Z', '#fff0d2', 1.8) + path('M75 9.5Q77 1.5 86 2Q95 3 95 11Q85 14 75 9.5Z', '#f0403c', 2.2) + oval(82, 6.5, 1.5, 1.3, '#fff0d2', 0) + oval(89, 7.5, 1.6, 1.3, '#fff0d2', 0)) + star(28, 38, .55);
  },
  wear: [
    { on: 'chest', build(k) { strands(k); return { animate({ pivot }) { lie(pivot); } }; } },
    { on: 'chest', build(k) { useThree(k.THREE); pendant(k); chick(k); const [x, y, z] = EGG; return { pivot: [x, y, z], animate({ t, power, pivot, home }) {
      lie(pivot, { pendant: true });
      const duck = wave(.72, .95, Math.sin(t * .8)) * (1 - power), peep = Math.max(0, Math.sin(t * 2.3)) ** 8;      // looks about, now and then ducks, and is all for a fight
      pivot.position.y = home[1] - .03 * duck + .012 * power + .004 * peep; pivot.rotation.set(-.12 * power, .5 * Math.sin(t * .9) * (1 - duck), .1 * Math.sin(t * 1.7) + .2 * power * Math.sin(t * 22));
    } }; } },
  ],
};
