// The Ribbon-Cutter: the scissors that opened the first shop, carried as a sword. Two halves cross at a jewelled screw.
// The front half (blade, screw, left loop) hangs on the pivot and opens; the ribbon is the pivot's FIRST mesh and sways by itself.
const PIVOT = [0, .2, 0], SNAG = [0, .42, 0], D = Math.PI / 180;

export default {
  id: 'sg_ribbon_cutter', name: "The Ribbon-Cutter", base: 'sword', slot: 'main_hand', cls: 'bouncer',
  note: 'It opened the first shop. Nobody has been able to close it.',
  hold: { turn: 60, tilt: 0 },
  sky: 'ruby', icon: K => {
    const { path, line, face, group, star, repeat } = K, ring = (x, y, w, h) => 'M' + (x - w) + ' ' + y + 'a' + w + ' ' + h + ' 0 1 0 ' + 2 * w + ' 0a' + w + ' ' + h + ' 0 1 0 ' + -2 * w + ' 0Z';
    const bar = (d, w) => line(d, K.ink, w + 4) + line(d, '#b8560f', w) + line(d, '#ffbe3a', w * .62) + line(d, '#fff3b0', w * .2);
    const side = 'M45 60 L43 53 L32 46 L35 36 L37 18 L34 4 Q38 -9 47 -17 L52 -8 V60Z', flat = 'M45 54 L38 45 L40 36 L42 17 L39.5 5 Q42 -4 47 -11 L50 0 V56Z';
    return group('translate(11 12) scale(.8) rotate(40 50 50)',
      path(side, '#fff3da', 2.8) + path(flat, 'brass', .9) + face('M46 -9 L52 -8 V58 H46 L45 20Z', '#5a1c0e99') +
      group('translate(100 0) scale(-1 1)', path(side, '#fff3da', 2.8) + path(flat, 'gold', .9) + line('M50.5 0V56', '#fff', 2.2)) +
      line('M57 8V44', '#7b2a10', 4.6) + repeat(4, i => face('M57 ' + (5 + i * 10) + 'l2.6 5 -2.6 5 -2.6 -5Z', i % 2 ? '#e3112f' : '#ff3b4e')) +
      path('M46 62H54L55 98H45Z', 'velvet', 2.4) + repeat(4, i => line('M46 ' + (77 + i * 6) + 'L54 ' + (73 + i * 6), '#ffd257', 1.7)) +
      path('M42 98 Q50 94 58 98 L57 104 50 109 43 104Z', 'gold', 2.4) +
      bar('M50 62 L36 72 M50 62 L64 72', 6) + bar('M39 69 Q28 68 25 62 Q24 56 29 57', 3.4) + bar('M61 69 Q72 68 75 62 Q76 56 71 57', 3.4) +
      bar(ring(31, 84, 9.5, 12.5), 6) + bar(ring(69, 84, 9.5, 12.5), 6) +
      group('translate(0 9)',path('M66 21 Q80 13 84 26 Q86 38 81 45 Q90 52 88 66 L83 60 77 65 Q79 55 73 47 Q78 34 74 28 Q71 25 66 31Z', 'velvet', 2.4) + line('M69 20 Q79 17 81 27 Q83 37 78 45 Q86 53 85 60', '#ffd257', 1.5) +
      path('M33 34 Q22 27 17 36 L8 36 13 45 Q22 48 25 41 Q29 39 34 44Z', 'velvet', 2.4) + line('M32 37 Q23 31 19 39 L13 39', '#ffd257', 1.5) +
      path('M31 34 Q50 34 69 19 L70 30 Q52 45 32 45Z', 'velvet', 2.6) + line('M33 36.500 Q51 36 68 22.500 M34 43 Q52 42 68.500 28.500', '#ffd257', 1.3) + face('M40 38 Q53 36 63 28 L62 31 Q53 39 41 41Z', '#ffb0a0aa')) +
      path(repeat(24, i => { const a = i * Math.PI / 12, r = i % 2 ? 11.5 : i % 4 ? 15 : 19; return (i ? 'L' : 'M') + (50 + r * Math.sin(a)).toFixed(1) + ' ' + (60 - r * Math.cos(a)).toFixed(1); }) + 'Z', '#ffc23f', 1.7) +
      K.oval(50, 60, 10, 10, 'rim', 1.6) + K.oval(50, 60, 7.6, 7.6, 'velvet', 1.4) + face('M45 57 Q48 53 53 55 L46 60Z', '#fff9') + line('M45.500 62.500 L54.500 57.500', K.ink, 3.6) + line('M45.500 62.500 L54.500 57.500', '#ffe48c', 2)) +
      star(88, 33, .8) + star(22, 40, .6);
  },
  build(k) {
    const { THREE, mix } = k, V = (x, y, z) => new THREE.Vector3(x, y, z);
    const lerp = (a, b, t) => a + (b - a) * t, clamp = t => Math.min(1, Math.max(0, t));
    const curve = pts => y => { let i = 0; while (i < pts.length - 2 && y > pts[i + 1][0]) i++; const [a, b] = [pts[i], pts[i + 1]], t = clamp((y - a[0]) / (b[0] - a[0])); return lerp(a[1], b[1], t); };
    // rows of points -> a sheet facing (across x along)
    const sheet = rows => {
      const g = new THREE.BufferGeometry(), p = [], ix = [], n = rows[0].length;
      for (const r of rows) for (const q of r) p.push(...q);
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; ix.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
    };
    const gold = (x, y, z, nx, ny, nz) => { const r = clamp(.5 + .32 * ny + .18 * nz), c = mix('#94380c', '#ffb02a', r * 1.5); return (r > .62 ? mix(c, '#fff0a8', (r - .62) * 2.1) : c).multiplyScalar(1.4); };

    const ruby = (x, y, z, nx, ny, nz) => ny > .35 ? '#ff8a7a' : ny < -.35 ? '#8a0020' : nx > .3 ? '#c4002c' : '#f0183a';
    // ---- the ribbon (first in 'motion')
    const ribbon = (pts, w, twist, end, tone = 0, segs = 18) => {
      const path = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), cols = [-1, -.72, .1, .72, 1], faces = [[], []];
      for (let j = 0; j <= segs; j++) for (const f of [0, 1]) faces[f].push(cols.map(s => {
        const u = Math.min(1, j / segs * end(s)), c = path.getPointAt(u), T = path.getTangentAt(u), a = twist(u) * D;
        const W = V(0, 0, 1).cross(T).normalize().applyAxisAngle(T, a), N = T.clone().cross(W).negate(), ww = typeof w === 'function' ? w(u) : w;
        return c.addScaledVector(W, s * ww / 2).addScaledVector(N, (f ? -1 : 1) * .0032 * (1 - s * s)).toArray();
      }));
      faces.forEach((rows, f) => cols.slice(0, -1).forEach((_, i) => {
        const g = sheet(rows.map(r => f ? [r[i], r[i + 1]] : [r[i + 1], r[i]])), hem = i === 0 || i === 3;
        k.add(g, { part: 'motion', color: (x, y, z, nx, ny, nz) => {
          const lit = clamp(.45 + nx * .35 + ny * .55 + Math.abs(nz) * .22 + tone);
          return hem ? mix('#b06a18', '#ffe08a', lit) : lit > .6 ? mix('#e01233', '#ff7a6a', (lit - .6) * 2) : mix('#5c0220', '#e01233', lit * 1.65);
        } });
      }));
    };
    const flat = () => 1;
    ribbon([[-.118, .375, .006], [-.09, .38, .052], [0, .41, .06], [.09, .452, .052], [.114, .465, .004]], .07, () => 0, flat, .1, 8);
    ribbon([[.114, .465, .004], [.09, .455, -.052], [0, .425, -.06], [-.09, .385, -.052], [-.118, .375, .006]], .07, () => 0, flat, 0, 8);
    ribbon([[.105, .455, .01], [.155, .45, .035], [.195, .37, .05], [.19, .275, .04], [.235, .18, .02], [.275, .09, .035], [.262, -.04, .05]], .074, u => 25 * Math.sin(u * 7), s => 1 - .13 * (1 - Math.abs(s)), .05, 16);
    ribbon([[-.11, .385, .01], [-.16, .41, .035], [-.21, .375, .045], [-.245, .3, .03], [-.305, .275, .03]], .07, u => -30 * Math.sin(u * 6), s => 1 - .1 * (s + 1), .05, 11);

    // ---- one half of the shears: a lofted blade, x from the cutting edge (inner) to the outer edge
    const inner = curve([[.2, -.034], [.34, -.036], [.7, -.018], [.97, .02]]), ys = [.2, .25, .28, .315, .36, .5, .62, .7, .77, .83, .885, .93, .97];
    const outer = curve([[.2, .05], [.25, .058], [.28, .098], [.315, .122], [.36, .11], [.5, .094], [.62, .092], [.7, .1], [.77, .102], [.83, .09], [.885, .07], [.93, .046], [.97, .021]]);
    const blade = (part, back) => {
      const rot = [0, back ? 180 : 0, 0], put = (a, b, surface, paint) => {
        const rows = ys.map(y => { const s = section(y); return [s[a], s[b]]; });
        k.add(sheet(rows), { surface, rot, part, color: (x, y, z, nx, ny, nz) => { const f = back ? -1 : 1; return paint(x * f, y, z * f, nx * f, ny, nz * f); } });
      };
      const section = y => {
        const a = inner(y), b = outer(y), w = b - a, t = lerp(.04, .014, clamp((y - .3) / .65)), e = Math.min(.021, w * .3), o = Math.min(.021, w * .3), g0 = a + e + (w - e - o) * .3, g1 = a + e + (w - e - o) * .78, gd = t * .7;
        return [[a, y, .001], [a + e, y, t], [g0, y, t], [lerp(g0, g1, .25), y, gd], [lerp(g0, g1, .75), y, gd], [g1, y, t], [b - o, y, t], [b, y, .009], [b - o, y, .001]];
      };
      const face = (x, y) => mix(mix('#a84d10', '#ffa81c', clamp((y - .2) * 4)), '#ffe27a', clamp((y - .42) * 1.7)).multiplyScalar(1.45);
      const keen = (x, y) => mix(mix('#c58a5a', '#fff3d6', clamp((y - .22) * 4)), '#ffffff', clamp((y - .6) * 3)).multiplyScalar(1.45);
      put(0, 1, 'iron', keen); put(1, 2, 'gold', face); put(2, 3, 'gold', () => '#7a2a0c');
      put(3, 4, 'gold', (x, y) => mix('#5e1c0a', '#a8501a', clamp((y - .3) * 1.8)));
      put(4, 5, 'gold', () => '#ffd97a'); put(5, 6, 'gold', face); put(6, 7, 'iron', keen); put(7, 8, 'iron', keen);
      // the flat side: seen beside the other half's edge, so it is dark under that edge, with one engraved line
      const flat = [y => outer(y) - Math.min(.021, (outer(y) - inner(y)) * .3), y => lerp(flat[0](y), flat[4](y), .3), y => lerp(flat[0](y), flat[4](y), .42), y => lerp(flat[0](y), flat[4](y), .62), y => Math.max(inner(y), -inner(y)) + .001, inner];
      const tone = [[1.1, 1], [.45, .45], [1, .82], [.82, .22], [.2, .15]];
      for (let i = 0; i < 5; i++) k.add(sheet(ys.map(y => [[Math.min(flat[i](y), flat[0](y)), y, .001], [Math.min(flat[i + 1](y), flat[0](y)), y, .001]])), { surface: 'gold', rot, part, color: (() => { let n = 0; const m = [0, 1, 1, 0, 1, 0]; return (x, y) => { const t = tone[i][m[n++ % 6]], lift = i > 2 ? clamp((y - .72) * 5) : 0, l = lerp(t, 1, lift); return mix('#a03c08', '#ffffff', l).multiply(face(x, y)).multiplyScalar(lerp(.55, 1.05, l)); }; })() });
      for (let i = 0; i < 5; i++) { const y = .37 + i * .088 - i * i * .004, s = section(y), m = (s[2][0] + s[5][0]) / 2, z = s[3][2], f = back ? -1 : 1; k.add(k.gem(1), { part: back ? 'body' : 'motion', surface: back ? 'gold' : null, glow: back ? 0 : .35, at: [m * f, y, z * f], scale: [.0135 - i * .0012, .034 - i * .003, .011], color: ruby }); }
      // shank and finger loop, crossing to the other side below the screw
      const loop = [], cx = -.137, cy = -.01, rx = .07, ry = back ? .092 : .108;
      for (let i = 0; i <= 20; i++) { const a = (62 + i / 20 * 360) * D; loop.push([cx + rx * Math.cos(a) * (1 + .12 * Math.sin(a)), cy + ry * Math.sin(a), .014]); }
      const P = { surface: 'gold', part, rot, color: gold }, enamel = (x, y, z, nx, ny, nz) => { const f = back ? -1 : 1, dx = cx - x * f, dy = cy - y, l = Math.hypot(dx, dy); return (nx * f * dx + ny * dy) / l > .55 ? mix('#7a0624', '#e8203c', .5 - dy * 5) : gold(x, y, z, nx, ny, nz); };
      k.add(k.tube(loop, u => .021 + .005 * Math.cos((u - .1) * 6.28), 24, 7), { ...P, color: enamel });
      const crown = [[-.034, -.004], [.034, -.004], [.043, .036], [.017, .016], [0, .046], [-.017, .016], [-.043, .036]];
      k.add(k.plate(crown, .014, 0), { ...P, at: [back ? -cx + rx + .01 : cx - rx - .01, cy, back ? -.014 : .014], rot: [0, 0, back ? -90 : 90], scale: [1.2, 1.2, 1], color: (x, y, z, nx) => mix('#c25c10', '#ffe58a', (Math.abs(x) + cx - rx - .012) * 26).multiplyScalar(1.35) });      // a small crown on each loop
      k.add(k.tube([[.012, .235, .016], [-.03, .165, .018], [-.075, .115, .016], [-.098, .078, .014]], u => .032 - .009 * u, 6, 7), P);
      k.add(k.tube([[-.07, .125, .016], [-.125, .135, .018], [-.178, .15, .016], [-.2, .19, .012], [-.172, .212, .01], [-.158, .19, .01]], u => .019 - .01 * u, 10, 5), P);      // the scrolled guard
      k.add(k.ball(.016, 7, 5), { ...P, at: back ? [.158, .19, -.01] : [-.158, .19, .01] });
    };
    blade('motion', false); blade('body', true);

    // ---- the screw: a sunburst boss, a knurled collar and a slotted ruby, both faces
    for (const f of [1, -1]) {
      const part = f > 0 ? 'motion' : 'body', rays = [];
      for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, r = i % 2 ? .062 : i % 4 ? .08 : .1; rays.push([Math.cos(a) * r, Math.sin(a) * r]); }
      k.add(k.plate(rays, .016, .005), { surface: 'gold', part, at: [0, .2, f * .045], color: (x, y, z, nx, ny, nz) => { const r = Math.hypot(x, y - .2); return mix('#8a3a0c', '#ffdc6e', clamp((r - .05) * 22 + ny * .3)).multiplyScalar(1.35); } });
      k.add(k.turn([[.054, 0], [.059, .008], [.051, .022], [.042, .024], [.038, .014]], 14), { surface: 'gold', part, at: [0, .2, f * .049], rot: [f * 90, 0, 0], color: gold });
      k.add(k.turn([[.04, 0], [.039, .008], [.027, .022], [0, .026]], 8), { part: 'motion', glow: .35, at: [0, .2, f * .062], rot: [f * 90, 22, 0], color: ruby });
      k.add(k.box(.07, .012, .012, .003), { surface: 'gold', part: 'motion', at: [0, .2, f * .085], rot: [0, 0, 28], color: '#ffe48c' });
    }
    // ---- the grip and pommel
    k.add(k.turn([[.02, -.17], [.024, -.1], [.0225, 0], [.024, .1], [.026, .16]], 10), { surface: 'gold', color: (x, y, z, nx) => mix('#6a0624', '#d81a38', .5 + nx * .5).multiplyScalar(1.3) });
    const wire = []; for (let i = 0; i <= 36; i++) { const u = i / 36, a = u * Math.PI * 9; wire.push([Math.cos(a) * .0245, lerp(-.15, .12, u), Math.sin(a) * .0245]); }
    k.add(k.tube(wire, .0036, 38, 3), { surface: 'gold', color: '#ffd166' });
    k.add(k.turn([[0, -.245], [.018, -.24], [.04, -.218], [.043, -.2], [.032, -.182], [.022, -.178], [.032, -.166], [.031, -.156], [.02, -.15]], 12), { surface: 'gold', color: gold });
    return { pivot: PIVOT, animate({ t, walk, hit, cast, pivot }) {
      const open = Math.max(Math.sin(Math.PI * Math.min(1, hit * 1.02)) * 20, cast * 12);      // opens on the way in, shut at the blow, and once more after: snip
      pivot.rotation.set(0, 0, -open * D);
      const r = pivot.children[0]; if (!r) return;
      r.rotation.set((3 * Math.sin(t * 1.7) + walk * 5 * Math.sin(t * 7)) * D, 5 * Math.sin(t * 1.3 + 1) * D, (2.5 * Math.sin(t * 2.1) + hit * 7) * D);
      const p = pivot.position.clone().set(...SNAG).applyEuler(r.rotation);
      r.position.set(SNAG[0] - PIVOT[0] - p.x, SNAG[1] - PIVOT[1] - p.y, SNAG[2] - PIVOT[2] - p.z);
    } };
  },
};
