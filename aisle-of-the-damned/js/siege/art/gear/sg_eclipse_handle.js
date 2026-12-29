// The umbrella that was opened indoors. The canopy IS the eclipse: a black disc with the corona burning all round its hem,
// one bead of sun left over (the diamond ring), and the night sky for a lining. It breathes half open; on a hit or a cast it
// pulls itself nearly shut and then snaps wide open at whoever is in front.
// The motion pivot is the runner, on the end of a bent neck. Everything on it is modelled upright round its own axis (+Y).
const NECK = [-.235, .71, .18], LEAN = [46, 0, 17];      // where the runner sits; degrees: top towards the front, top outward
const RIBS = 8, R = .31, H = .28;                       // canopy: radius at the rib tips, height of the crown over the runner

export default {
  id: 'sg_eclipse_handle', name: "The Handle of the Eclipse", base: 'staff', slot: 'main_hand', cls: 'hexer',
  note: 'Opened indoors, on purpose. Stand behind it.',
  hold: { turn: 0, tilt: 0 },
  sky: 'orchid',
  icon(K) {
    const { path, line, face, oval, group, repeat } = K, ink = K.ink, D = Math.PI / 180, CX = 50, CY = 38;
    const pt = (a, r, f = .88) => (CX + Math.sin(a * D) * r).toFixed(1) + ' ' + (CY - Math.cos(a * D) * r * f).toFixed(1);
    const fire = (r0, len) => 'M' + pt(0, r0) + repeat(12, i => { const a = i * 30, l = len * [1, .6, .82][i % 3]; return 'Q' + pt(a + 6, r0 + l * .5) + ' ' + pt(a + 31, r0 + l) + ' Q' + pt(a + 24, r0 + l * .4) + ' ' + pt(a + 30, r0); }) + 'Z';
    const tip = i => pt(i * 45 + 22.5, 30.5), dip = i => pt(i * 45 + 45, 24), top = [CX, CY - 5], rib = i => 'M' + top.join(' ') + ' Q' + pt(i * 45 + 22.5, 17, 1.12) + ' ' + tip(i);
    const crook = 'M50 60 V98 Q50 113 36 113 Q22 113 22 99';
    return group('translate(4.5 4) rotate(36 50 50) scale(.8) translate(8 6)',
      line(crook, ink, 15) + line(crook, '#c4500e', 9.6) + line('M48 60 V98 Q48 110.6 36 110.6 Q25 110.6 24.4 100', '#ffb440', 4) + line('M45.4 98H54.6 M36 108V117.6', '#5a1420', 3) +
      path('M41.5 82H58.5V90H41.5Z', 'gold', 2.4) + oval(22, 97, 7.8, 7.8, 'gold', 2.6) +
      path(fire(32, 21), '#ff2a86', 2.6) + face(fire(32, 14.5), '#ff7a14') + face(fire(32, 8), '#ffc42e') + oval(CX, CY, 33, 29.4, '#fff8d4', 0) +
      path('M' + tip(0) + repeat(8, i => 'Q' + dip(i) + ' ' + tip((i + 1) % 8)) + 'Z', '#0c0618', 2.4) +
      repeat(4, i => face(rib(i * 2) + ' Q' + dip(i * 2) + ' ' + tip(i * 2 + 1) + ' Q' + pt(i * 90 + 67.5, 17, 1.12) + ' ' + top.join(' ') + 'Z', '#3a1488')) +
      repeat(8, i => line(rib(i), ink, 4.4) + line(rib(i), '#ffc040', 2.2)) + oval(top[0], top[1], 5.6, 5.4, 'gold', 2.2) +
      group('translate(' + pt(-72, 36) + ') rotate(-36) scale(1.25)', path('M0 -12 Q1.6 -1.6 10 0 Q1.6 1.6 0 12 Q-1.6 1.6 -10 0 Q-1.6 -1.6 0 -12Z', '#ffffff', 1.6)));
  },
  build(k) {
    const T = k.THREE, { mix } = k, D = Math.PI / 180, TAU = Math.PI * 2, clamp = v => Math.min(1, Math.max(0, v)), sm = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
    const M = { part: 'motion' }, IR = 'iron', CL = 'cloth';
    const facet = g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('normal'); g.computeVertexNormals(); return g; };
    const lit = (nx, ny, nz) => .5 + ny * .32 + nz * .2 - nx * .12;
    // ---- paint
    const gold = (x, y, z, ...n) => mix(mix('#8a3a10', '#ffc440', sm(.05, .75, lit(...n))), '#fff8d0', .85 * sm(.7, 1, lit(...n)));
    const silver = (x, y, z, ...n) => mix(mix('#3a4a80', '#b8d4f4', sm(.1, .8, lit(...n))), '#ffffff', .8 * sm(.74, 1.02, lit(...n)));
    const hot = (x, y, z, ...n) => mix(mix('#7a0a50', '#ff3a9c', sm(.05, .75, lit(...n))), '#ffc0e0', .6 * sm(.76, 1.02, lit(...n)));

    // ---- the cane: polished whangee, knuckle after knuckle, with the classic crook for a foot
    const NODES = [-.24, -.36, -.47, -.585, -.69];
    const cane = (x, y, z, ...n) => { const l = lit(...n), d = Math.min(...NODES.map(q => Math.abs(y - q))); let c = mix(mix('#8a3208', '#ff9c30', sm(.05, .75, l)), '#fff0b0', .75 * sm(.72, 1, l)); return mix(c, '#5a1420', .85 * (1 - sm(.004, .016, d))); };
    const stalk = (y0, y1) => { const p = [[.027, y0]]; for (const q of NODES.filter(q => q > y0 && q < y1).sort((a, b) => a - b)) p.push([.026, q - .028], [.037, q], [.026, q + .028]); p.push([.027, y1]); return k.turn(p, 8); };
    k.add(stalk(-.76, -.14), { color: cane });
    const cd = [-.86, .5], cr = .105, crook = [[0, -.74, 0]]; for (let i = 0; i <= 7; i++) { const a = Math.PI + i / 7 * 205 * D; crook.push([cd[0] * cr * (1 + Math.cos(a)), -.86 + cr * Math.sin(a), cd[1] * cr * (1 + Math.cos(a))]); }
    k.add(k.tube(crook, u => .028 + .012 * u, 12, 7), { color: (x, y, z, ...n) => { const f = Math.hypot(x, z) + (y + 1) * .3; return mix(cane(x, 9, z, ...n), '#5a1420', .8 * Math.max(0, Math.sin(f * 62)) ** 8); } });
    const end = crook[crook.length - 1]; k.add(k.ball(.05, 9, 6), { surface: IR, color: gold, at: end });
    // the neck swings out and forward: a straight one goes through the hood when the arm draws back
    const swan = [[0, .12, 0], [-.004, .21, .012], [-.045, .315, .065], [-.13, .415, .135], [-.19, .54, .165], NECK], knots = [.3, .345, .56, .605];
    k.add(k.tube(swan, u => .029 + .009 * knots.reduce((m, q) => Math.max(m, 1 - Math.abs(u - q) / .035), 0) - .003 * u, 16, 6), { color: (x, y, z, ...n) => cane(x, 9, z, ...n) });
    // the grip: magenta silk between gold collars
    k.add(k.turn([[.024, -.14], ...Array.from({ length: 9 }, (_, i) => [.021 + (i % 2) * .006, -.12 + i * .03]), [.024, .14]], 8), { color: (x, y, z, ...n) => mix(hot(x, y, z, ...n), '#4a0838', Math.hypot(x, z) < .0225 ? .75 : 0) });
    const collar = (y, r, h) => k.add(k.turn([[r - .02, -h / 2], [r, -h / 4], [r, h / 4], [r - .02, h / 2]], 9), { surface: IR, color: gold, at: [0, y, 0] });
    collar(-.145, .046, .044); collar(.145, .046, .044); collar(-.745, .048, .05);

    // ---- bad luck, as worn: a horseshoe hung the wrong way up, the salt it spilt, and seven years of mirror
    const S0 = [-.138, .305, .188], shoe = [], n = 11, a0 = -56, a1 = 236; for (const [w, h, back] of [[.098, .108, 0], [.052, .062, 1]]) for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * (back ? n - i : i) / n) * D; shoe.push([Math.cos(a) * w, Math.sin(a) * h]); }
    k.add(k.plate(shoe, .036, .009), { surface: IR, color: silver, at: S0, rot: [0, -14, 0] });
    k.add(k.turn([[.02, -.03], [.045, -.018], [.045, .018], [.02, .03]], 8), { color: hot, at: [-.128, .412, .134], rot: [28, 0, 42] });      // the strap it hangs by
    // in its arch the salt cellar, going over; off its heel a shard of the mirror
    const jar = [S0[0] + .002, S0[1] - .075, S0[2] + .004], J = { at: jar, rot: [0, 0, 16] };
    k.add(k.turn([[0, -.062], [.04, -.062], [.046, -.036], [.032, .03], [.028, .034]], 7), { ...J, color: (x, y, z, ...n) => mix(mix('#4a78cc', '#e0f6ff', lit(...n)), '#ffffff', y < jar[1] - .004 ? .75 : 0) });
    k.add(k.turn([[.033, .03], [.038, .038], [.034, .054], [.02, .072], [0, .077]], 7), { ...J, surface: IR, color: gold });
    k.add(k.ring(.02, .006, 7, 3), { surface: IR, color: gold, at: [S0[0] - .068, S0[1] - .102, S0[2] - .012] });
    k.add(facet(k.plate([[-.03, .05], [.018, .064], [.038, .01], [.01, -.09], [-.012, -.02], [-.04, -.004]], .022, .007)), { color: (x, y, z, nx, ny, nz) => nz > .8 ? (Math.abs((x - S0[0] + .068) * .8 - (y - S0[1] + .175)) < .016 ? '#ffffff' : mix('#2aa8ec', '#c8f6ff', sm(-.24, -.1, y - S0[1]))) : mix('#1c4a9a', '#9ae0ff', lit(nx, ny, nz)), at: [S0[0] - .07, S0[1] - .175, S0[2] - .012] });

    // ==== the canopy, upright round its own axis. s: -1..1 across a gore, u: 0 crown .. 1 hem, off: out from the cloth
    const at = (g, s, u, off = 0) => {
      const b = 1 - s * s, v = u * (1 - .13 * b * u * u), f = v * 1.3, flick = .05 * Math.max(0, u - .8) / .2 * (1 - b);
      const r = (R * Math.sin(f) / Math.sin(1.3) + flick * .5) * (1 - .085 * b * sm(0, .3, u)) + off * Math.sin(f), a = (g + s / 2 + .5) / RIBS * TAU;
      return [Math.cos(a) * r, H * (Math.cos(f) - Math.cos(1.3)) * 1.05 + off * Math.cos(f) + .02 * (1 - u) ** 6, Math.sin(a) * r];
    };
    const sheet = (g, nx, ny, off, inside, u0 = 0) => {
      const p = [], q = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) p.push(...at(g, i / nx * 2 - 1, u0 + (1 - u0) * j / ny, off));
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; for (const t of j || u0 ? [[a, b, d], [a, d, c]] : [[a, d, c]]) q.push(...(inside ? [t[0], t[2], t[1]] : t)); }
      const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(p, 3)); o.setIndex(q); o.computeVertexNormals(); return o;
    };
    for (let g = 0; g < RIBS; g++) {
      const base = g % 2 ? ['#0a0514', '#3a147c'] : ['#06030c', '#1c0c3a'];
      k.add(sheet(g, 5, 6, 0, false), { ...M, surface: CL, color: (x, y, z, ...m) => { const r = Math.hypot(x, z) / R; return mix(mix(base[0], base[1], sm(.25, 1, lit(...m)) * (1 - .6 * sm(.6, .95, r))), '#ff4a2a', .5 * sm(.9, 1, r)); } });
      // the lining: the same eclipse, seen from the dry side
      k.add(sheet(g, 4, 6, -.007, true), { ...M, glow: .7, color: (x, y, z) => { const r = Math.hypot(x, z) / R; let c = mix('#fffbe6', '#ff7a1c', sm(.36, .5, r)); c = mix(c, '#d0208c', sm(.46, .6, r)); c = mix(c, '#3c1490', sm(.58, .8, r)); return r < .3 ? '#060210' : mix(c, '#160838', sm(.8, 1, r)); } });
    }
    // ribs outside (gold seams), stretchers and runner inside, a star on every tip
    for (let g = 0; g < RIBS; g++) {
      const a = g / RIBS * TAU, up = [0, .25, .5, .75, 1].map(u => at(g, -1, u, .003));
      k.add(k.tube(up, u => .008 + .004 * u, 5, 3), { ...M, surface: IR, color: (x, y, z, ...n) => mix('#7a3a18', gold(x, y, z, ...n), sm(.1, .8, Math.hypot(x, z) / R)) });
      const tip = at(g, -1, 1), knee = at(g, -1, .55, -.012), run = [Math.cos(a) * .03, .03, Math.sin(a) * .03];
      k.add(k.tube([run, knee], .008, 1, 3), { ...M, surface: IR, color: gold });
      const star = [], S = 5; for (let i = 0; i < S * 2; i++) { const q = i / S * Math.PI, r = i % 2 ? .024 : .056; star.push([Math.cos(q) * r, Math.sin(q) * r]); }
      k.add(starGeo(star), { ...M, surface: IR, color: hot, at: [tip[0] * 1.07, tip[1] + .012, tip[2] * 1.07], rot: [0, -a / D, -20] });
    }
    function starGeo(o, hi = .018) {      // lies flat (normal +Y), first point outward, a ridge on both sides
      const p = []; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; p.push(0, hi, 0, b[0], 0, b[1], a[0], 0, a[1], 0, -hi, 0, a[0], 0, a[1], b[0], 0, b[1]); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
    }
    // the stick goes on through, and ends in a cat's paw
    k.add(k.rod(.018, H * .9, 6), { ...M, surface: IR, color: gold, at: [0, H * .45, 0] });
    k.add(k.turn([[.02, -.02], [.044, -.01], [.044, .014], [.02, .024]], 9), { ...M, surface: IR, color: gold, at: [0, .02, 0] });
    k.add(k.turn([[.064, 0], [.05, .024], [.026, .04]], 9), { ...M, surface: IR, color: gold, at: [0, H * .8, 0] });
    const paw = (g, x, y, z, color, scale = 1) => k.add(g, { ...M, surface: IR, color, at: [x, H * .8 + y, z], scale });
    paw(k.turn([[.03, .03], [.034, .06], [.05, .085], [.052, .11], [.03, .13], [0, .134]], 9), 0, 0, 0, gold);
    for (let i = 0; i < 4; i++) { const a = (205 + i * 43.3) * D, x = Math.cos(a), z = Math.sin(a); paw(k.ball(.021, 6, 5), x * .04, .128, z * .04, gold); paw(k.ball(.0125, 5, 4), x * .042, .143, z * .042, hot); }
    paw(k.ball(.025, 7, 4), 0, .13, .012, hot, [1.15, .7, .85]);

    // ---- the corona: a white-hot band that fills the scallops of the hem, and tongues of sun off it, all swept one way
    const N = RIBS * 8, ry = at(0, -1, 1)[1], band = [], outer = [], rnd = i => { const v = Math.sin(i * 91.7 + 3) * 4375.5; return v - Math.floor(v); };
    const out = (a, r) => [Math.cos(a) * r, ry - .27 * (r - R) - .004, Math.sin(a) * r];
    for (let i = 0; i < N; i++) { band.push(at(Math.floor(i / 8), (i % 8) / 4 - 1, .93, -.0035)); outer.push(out(i / N * TAU, R * (i % 2 ? 1.17 : 1.12))); }
    const fire = (x, y, z) => { const e = (Math.hypot(x, z) / R - .93) / .55; return mix(mix(mix('#ffe88c', '#ff9c08', sm(0, .2, e)), '#ff5208', sm(.2, .5, e)), '#f0107a', sm(.45, .85, e)); };
    const soup = q => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(q.flat(), 3)); g.computeVertexNormals(); return g; };
    const q = [], both = (a, b, c, th = .012) => { q.push(...a, ...b, ...c); const d = p => [p[0], p[1] - th, p[2]]; q.push(...d(a), ...d(c), ...d(b)); };
    for (let i = 0; i < N; i++) { const o = (i + 1) % N; both(band[i], outer[o], outer[i]); both(band[i], band[o], outer[o]); }
    const flat = q.length;      // the band is lit as one flat sheet, or every scallop shows its fan of triangles
    for (let i = 0; i < 32; i++) {
      const a = (i + .5) / 32 * TAU, len = R * [.24, .5, .34, .2][i % 4] * (.85 + .35 * rnd(i)), w = TAU / 64 * 1.25, r0 = R * 1.07;
      const p = (side, u, y = 0) => { const v = out(a + side * w * (1 - u * .72) + (.05 + len * 1.5) * u ** 1.7, r0 + len * u); v[1] += y; return v; };
      const l = p(-1, 0), m = p(1, 0), c = p(0, .3, .024), l2 = p(-1, .55, .008), m2 = p(1, .55, .008), e = p(0, 1, .02);
      both(l, c, m, .02); both(l, l2, c, .02); both(m, c, m2, .02); both(l2, e, c, .02); both(m2, c, e, .02);
    }
    const sun = soup(q), nn = sun.attributes.normal; for (let i = 0; i < flat; i++) { const up = Math.sign(nn.getY(i)) || 1; nn.setXYZ(i, 0, up, 0); }
    k.add(sun, { ...M, glow: .85, color: fire });
    // the diamond ring: the last bead of sun before it all goes dark
    const ba = -112 * D, bp = out(ba, R * 1.1), ray = [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const v = i / 8 * TAU, l = i % 2 ? .03 : i % 4 ? .11 : .17; return [Math.cos(v) * l, Math.sin(v) * l]; });
    k.add(starGeo(ray, .03), { ...M, glow: .85, color: (x, y, z) => mix('#ffffff', '#ffe27a', sm(.03, .12, Math.hypot(x - bp[0], y - bp[1], z - bp[2]))), at: [bp[0], bp[1] + .02, bp[2]], rot: [0, -ba / D, -15] });
    k.add(k.ball(.046, 8, 5), { ...M, glow: .85, color: '#ffffff', at: [bp[0], bp[1] + .02, bp[2]] });

    return {
      pivot: [0, 0, 0],
      animate({ t, power, pivot }) {
        const shut = sm(.02, .3, power) * (1 - sm(.4, .7, power)), wide = sm(.5, .85, power), breath = Math.sin(t * 1.5);
        const o = .92 + .04 * breath - .4 * shut + .28 * wide;
        pivot.position.fromArray(NECK); pivot.scale.set(o, 1.14 - .07 * breath + .3 * shut - .42 * wide, o);
        pivot.rotation.set((LEAN[0] + 22 * wide) * D, 0, (LEAN[2] + 1.5 * Math.sin(t * .9)) * D);
        const f = 1.008 + .012 * Math.sin(t * 11) + .01 * Math.sin(t * 17.3) + .03 * wide;      // the fire licks in and out from under the hem
        pivot.children[3]?.scale.set(f, 1, f);
      },
    };
  },
};
