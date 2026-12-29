// Lord Broiler's Tongs: smith's tongs that never put the coal down. The hinge is the five-minute oven timer he was asked to
// mind, and like every pair of tongs they go click-click before they are used.
const COAL = [0, 0.735, 0], HINGE = [0, 0.21, 0], R = 0.158;

export default {
  id: 'sg_broiler_tongs', name: "Lord Broiler's Tongs", base: 'mace', slot: 'main_hand', cls: 'bouncer',
  note: 'Always click them twice. Nobody knows why. He knew why.',
  hold: { turn: 0, tilt: 0 },
  sky: 'ember', icon: K => {
    const { path, line, face, oval, mirror, group } = K, arm = 'M53 70 Q43 60 33 47 Q26 37 29 20', lip = 'Q32 0 38 5 Q29 9 35 15 Q27 20 34 25 Q28 30 35 35 Q33 40 40 44';
    const chunk = d => path(d, 'ink', 1.8, '#a81c0a');
    return group('translate(9.5 21.5) scale(.7) rotate(39 50 50)',
      mirror(line('M49 92 Q49 101 39 107', K.ink, 9) + line('M49 92 Q49 101 39 107', '#6f7cb4', 4.6) + oval(37, 109, 5.4, 5.4, 'gold', 2.4)) +
      group('translate(0 1)', K.handle(76, 94)) +
      mirror(line(arm, K.ink, 14) + line(arm, '#4a6cc4', 9.4) + line('M36 51 Q26 38 29 20', '#a83f9a', 9.4) + line('M29.5 38 Q28 30 29 20', '#f0862e', 9.4) + line('M48 62 Q32 46 29 33', '#ffffff99', 1.8) +
        path('M20 28 36 27 37 35 21 37Z', 'gold', 2.2)) +
      group('translate(5 -15) scale(.9)', oval(50, 18, 20, 23, '#f5500c', 2.8) + oval(50, 19, 15, 18, '#ffab20', 0) + oval(48, 19, 8, 10, '#fff0a0', 0) +
      chunk('M35 2 46 -5 51 4 46 12 38 13 33 9Z') + chunk('M54 -4 62 0 66 9 57 8 54 3Z') + chunk('M51 10 57 12 67 13 67 22 60 26 51 20Z') + chunk('M32 17 44 16 47 23 43 31 34 28Z') + chunk('M50 26 60 30 58 38 50 40 42 35Z') +
      mirror(path('M18 8 5 5 16 19Z M16 25 5 30 21 35Z M27 -5 19 -14 36 -10Z', 'gold', 2.4) +
        path('M40 44 C10 40 4 2 40 -9 L42 -5 ' + lip + 'Z', 'ink', 3) +
        line('M39 -4 ' + lip.replace('Q33 40 40 44', ''), '#ff8a24', 3.2) +
        line('M31 -2 C15 8 16 28 29 36', '#9aa8e2', 2.3) + line('M23 2 C10 14 14 30 23 37', '#e4eaff', 1.8))) +
      oval(50, 66, 14, 14, 'rim', 3) + oval(50, 66, 9.8, 9.8, '#fff3cf', 1.6) + face('M50 66 V57 L56 59Z', '#ff9a3c') +
      line('M50 59V60 M50 72V73 M43 66H44 M56 66H57', K.ink, 2) + path('M47 67 55.5 57.5 53 69Z', '#f0202c', 1.2) + K.star(41, 58, .7));
  },
  build(k) {
    const { THREE } = k, mix = k.mix;
    const near = (x, y, z) => Math.hypot(x - COAL[0], y - COAL[1], z - COAL[2]);
    // ---- paint
    // steel cooked too often: orange at the coal, then straw, plum and blue down the arms, then scorched black
    const HEAT = [[0.22, '#33344c'], [0.255, '#7a3a3a'], [0.29, '#e08a38'], [0.335, '#c2456a'], [0.39, '#5b50b8'], [0.45, '#4a6a9c'], [0.53, '#474c66'], [0.7, '#3d4058']].map(([d, c]) => [d, new THREE.Color(c)]);
    const heat = d => { let i = 1; while (i < HEAT.length - 1 && d > HEAT[i][0]) i++; const [a, p] = HEAT[i - 1], [b, q] = HEAT[i]; return mix(p, q, (d - a) / (b - a)); };
    const lit = (nx, ny, nz) => 0.5 + ny * 0.3 + nz * 0.2;
    const iron = (x, y, z, nx, ny, nz) => {
      const l = lit(nx, ny, nz), d = near(x, y, z), bevel = Math.abs(nz) > 0.4 && Math.abs(nz) < 0.9 ? 0.5 : 0, inward = -(x * nx + (y - COAL[1]) * ny + z * nz) / (d || 1);
      let c = mix(mix(heat(d), '#0f0c1c', 0.5 - l * 0.6), '#e8ecff', bevel * (0.2 + l * 0.55));      // bright worn edges
      if (d < 0.3) c = mix(c, '#ff6a1a', Math.max(0, inward - 0.2) * 0.9);
      return c;
    };
    // the jaws: hot inside and at the lip, black in the folds, worn bright along the ribs
    const shell = (x, y, z, nx, ny, nz) => {
      const ry = (y - COAL[1]) / 1.1, d = Math.hypot(x, ry, z), inward = -(x * nx + ry * ny + z * nz) / (d || 1);
      if (inward > 0.3) return mix('#ff7418', '#ffc040', inward - 0.4);
      const rib = Math.min(1, Math.max(0, (d - R - 0.018) / 0.014));
      return mix(mix('#1d1a2c', '#8e9dcc', rib * (0.55 + lit(nx, ny, nz) * 0.5)), '#ff4e0a', Math.max(0, (Math.abs(z) - 0.112) / 0.022) * 0.85);
    };
    const brass = (x, y, z, nx, ny, nz) => mix('#8a4210', '#ffd468', 0.5 + ny * 0.3 + nz * 0.3);
    // ---- forged bars: a centre line, a width along it, a thickness; eight sided, creased at the bevels. lift(y): sideways in z
    const bar = (pts, w, d, n = 20, e = 0.011, lift = () => 0) => {
      const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0))), pos = [], idx = [], h = d / 2, rings = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n, p = c.getPointAt(u), t = c.getTangentAt(u), q = w(u) / 2, z = lift(p.y);
        rings.push([[q, h - e], [q - e, h], [e - q, h], [-q, h - e], [-q, e - h], [e - q, -h], [q - e, -h], [q, e - h]].map(([a, b]) => [p.x + t.y * a, p.y - t.x * a, z + b]));
      }
      for (let k = 0; k < 8; k++) { const o = pos.length / 3; for (const g of rings) pos.push(...g[k], ...g[(k + 1) % 8]); for (let i = 0; i < n; i++) { const a = o + i * 2; idx.push(a, a + 3, a + 1, a, a + 2, a + 3); } }
      for (const [g, f] of [[rings[0], 1], [rings[n], 0]]) { const o = pos.length / 3; g.forEach(v => pos.push(...v)); for (let k = 1; k < 7; k++) idx.push(o, ...(f ? [o + k, o + k + 1] : [o + k + 1, o + k])); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    // ---- one scalloped jaw: five pleats fanning up from the hinge end, a wavy lip, real thickness
    const jaw = s => {
      const cols = 10, rows = 11, pos = [], idx = [];
      const at = (u, v, out) => {
        const lip = Math.abs(Math.sin(v * Math.PI * 3.5));
        const wide = (24 + 30 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.62)) * (0.8 + 0.24 * lip);
        const pleat = Math.abs(Math.cos(u * Math.PI * 2.5));
        const th = u * wide * Math.PI / 180, ph = (-60 + v * (100 + 13 * pleat)) * Math.PI / 180;
        const r = R + (out ? 0.017 + 0.013 * pleat * Math.sin(Math.min(1, v * 1.4) * Math.PI / 2) : 0) - 0.012 * Math.max(0, v - 0.8) * 5;
        return [COAL[0] + s * r * Math.cos(ph) * Math.cos(th), COAL[1] + r * Math.sin(ph) * 1.1, COAL[2] + r * Math.cos(ph) * Math.sin(th)];
      };
      const quad = (a, b, c, d) => { const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); idx.push(...(s > 0 ? [o, o + 2, o + 1, o, o + 3, o + 2] : [o, o + 1, o + 2, o, o + 2, o + 3])); };
      for (let i = 0; i < cols; i++) for (const out of [1, 0]) {
        const o = pos.length / 3, u0 = i / cols * 2 - 1, u1 = (i + 1) / cols * 2 - 1;
        for (let j = 0; j <= rows; j++) pos.push(...at(u0, j / rows, out), ...at(u1, j / rows, out));
        for (let j = 0; j < rows; j++) { const a = o + j * 2, f = [a, a + 1, a + 3, a, a + 3, a + 2], turn = (s > 0) === !!out; idx.push(...(turn ? [f[0], f[2], f[1], f[3], f[5], f[4]] : f)); }
      }
      for (let j = 0; j < rows; j++) { const v = j / rows, w = (j + 1) / rows; quad(at(1, v, 1), at(1, v, 0), at(1, w, 0), at(1, w, 1)); quad(at(-1, v, 0), at(-1, v, 1), at(-1, w, 1), at(-1, w, 0)); }
      for (let i = 0; i < cols; i++) { const a = i / cols * 2 - 1, b = (i + 1) / cols * 2 - 1; quad(at(a, 1, 1), at(b, 1, 1), at(b, 1, 0), at(a, 1, 0)); quad(at(a, 0, 0), at(b, 0, 0), at(b, 0, 1), at(a, 0, 1)); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      return g;
    };
    const facet = g => { g = g.toNonIndexed(); g.deleteAttribute('normal'); g.computeVertexNormals(); return g; };
    // ---- the two arms cross at the hinge, bow out, and run up the backs of the jaws as spines
    for (const s of [1, -1]) {
      const part = s > 0 ? 'body' : 'motion', lift = s > 0 ? -0.023 : 0.023;
      const back = [-38, -18, 2, 22, 40, 55].map(a => { const q = a * Math.PI / 180, r = R + 0.031 - Math.max(0, a - 35) * 0.0006; return [s * r * Math.cos(q), COAL[1] + r * Math.sin(q) * 1.1]; });
      const arm = bar([[-0.012 * s, 0.108], [-0.012 * s, 0.155], [0.014 * s, 0.235], [0.09 * s, 0.34], [0.122 * s, 0.44], [0.12 * s, 0.53], ...back],
        u => 0.05 - 0.02 * Math.max(0, 1 - u * 9) + 0.016 * Math.sin(Math.min(1, u * 1.1) * Math.PI) - 0.028 * Math.max(0, u - 0.86) / 0.14, 0.046, 24, 0.011, y => lift * Math.min(1, Math.max(0, (0.46 - y) / 0.14), 0.45 + Math.max(0, y - 0.115) * 12));
      k.add(arm, { surface: 'iron', color: iron, part });
      k.add(jaw(s), { surface: 'iron', color: shell, part });
      // a brass strap where arm meets jaw
      k.add(bar([[0.121 * s, 0.473], [0.1225 * s, 0.4865], [0.121 * s, 0.5]], () => 0.077, 0.06, 2, 0.012), { surface: 'iron', color: brass, part });
      // brass knuckles on the spine: where the hitting happens
      for (const [a, r] of [[-20, 0.031], [9, 0.036], [37, 0.03]]) {
        const q = a * Math.PI / 180, x = R + 0.054;
        k.add(facet(k.turn([[r, -0.008], [r, 0.006], [r * 0.72, 0.016], [0, 0.05]], 5)), { surface: 'iron', color: brass, part, at: [s * x * Math.cos(q), COAL[1] + x * Math.sin(q) * 1.08, 0], rot: [0, 0, s * (a - 90)] });
      }
    }
    // ---- the coal: a white-hot heart in a broken black crust. The crust glows on its inner sides
    const hot = (x, y, z) => { const d = near(x, y, z); return d < 0.127 ? mix('#ffd23c', '#ff7a14', (d - 0.095) / 0.032) : d < 0.143 ? mix('#ff7a14', '#a81c0c', (d - 0.127) / 0.016) : mix('#4a1410', '#1b1418', (d - 0.143) / 0.008); };
    k.add(new THREE.IcosahedronGeometry(0.126, 1), { color: '#ffb428', at: COAL, part: 'motion', glow: 1.1 });
    for (let i = 0, n = 20; i < n; i++) {
      const y = 1 - (i + 0.5) * 2 / n, a = i * 2.39996 + Math.sin(i * 5.1) * 0.22, f = Math.sqrt(1 - y * y), h = Math.sin(i * 12.9898) * 43758.5453, q = h - Math.floor(h);
      const g = new THREE.IcosahedronGeometry(0.042 + 0.02 * q, 0);
      k.add(g, { color: hot, part: 'motion', glow: 1.1, at: [COAL[0] + f * Math.cos(a) * 0.119, COAL[1] + y * 0.119, COAL[2] + f * Math.sin(a) * 0.119], rot: [q * 300, q * 700, q * 170], scale: [1.12 - q * 0.2, 0.75 + (q * 7 % 1) * 0.45, 1] });
    }
    // ---- the hinge is an oven timer, set to five minutes
    const dial = (g, o) => k.add(g, { rot: [90, 0, 0], ...o });
    dial(k.turn([[0, 0.04], [0.076, 0.04], [0.084, 0.049], [0.084, 0.074], [0.075, 0.087], [0.064, 0.087], [0.061, 0.078], [0, 0.078]], 18), { surface: 'brass', color: brass, at: HINGE });
    dial(k.rod(0.062, 0.004, 18), { color: (x, y) => mix('#fffbea', '#ffd79a', Math.hypot(x, y - HINGE[1]) / 0.065), at: [0, HINGE[1], 0.079] });
    k.add(k.plate([[0, 0], [0, 0.056], [0.015, 0.054], [0.028, 0.0485]], 0.004, 0), { color: '#ff9a3c', at: [0, HINGE[1], 0.0815] });
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; k.add(k.box(i % 3 ? 0.006 : 0.011, 0.015, 0.004, 0), { color: '#3a1c1c', at: [Math.sin(a) * 0.05, HINGE[1] + Math.cos(a) * 0.05, 0.0835], rot: [0, 0, -i * 30] }); }
    k.add(k.plate([[-0.014, -0.014], [0.014, -0.014], [0.008, 0.02], [0, 0.048], [-0.008, 0.02]], 0.012, 0.003), { surface: 'iron', color: '#ff2a1c', at: [0, HINGE[1], 0.092], rot: [0, 0, -30], part: 'motion' });
    dial(k.turn([[0, -0.07], [0.022, -0.068], [0.04, -0.056], [0.04, -0.042]], 10), { surface: 'brass', color: brass, at: HINGE });
    // ---- grip, ferrules, and the two rein ends kicking out below the fist
    k.add(k.turn(Array.from({ length: 15 }, (_, i) => [0.022 + (i % 2) * 0.004, -0.095 + i * 0.0136]), 8), { surface: 'leather', color: (x, y, z, nx, ny) => mix('#5a2418', '#b4552c', 0.5 + ny * 0.5) });
    for (const [y, r] of [[0.111, 0.046], [-0.107, 0.037]]) k.add(k.turn([[0, -0.016], [r * 0.8, -0.016], [r, -0.008], [r, 0.008], [r * 0.8, 0.016], [0, 0.016]], 10), { surface: 'brass', color: brass, at: [0, y, 0] });
    for (const s of [1, -1]) {
      k.add(bar([[0.012 * s, -0.1], [0.02 * s, -0.14], [0.05 * s, -0.185], [0.066 * s, -0.225]], u => 0.034 - 0.006 * u, 0.034, 6, 0.008), { surface: 'iron', color: iron });
      k.add(k.ball(0.026, 9, 6), { surface: 'brass', color: brass, at: [0.07 * s, -0.236, 0] });
    }
    // ---- click-click, always twice; and on a blow they open, bite at the moment it lands, and bite again
    const pulse = u => (u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0);
    let ember = null;
    return { pivot: HINGE, animate({ t, hit, cast, power, pivot, home }) {
      const u = t % 3.4, idle = Math.max(pulse(u / 0.2), pulse((u - 0.26) / 0.2)), snap = Math.sin(hit * Math.PI);
      const open = Math.max(idle * 0.13, snap * 0.24, cast * 0.1), hop = idle * 0.008 + snap * 0.02, s = 1 + power * 0.07 + Math.sin(t * 2.3) * 0.008;
      pivot.rotation.set(0, 0, open);
      ember = pivot.children.find(m => m.material.userData.glow); if (!ember) return;
      // the coal stays in the fixed jaw, so take the hinge's turn back out of it
      const x = COAL[0] * (1 - s) - home[0], y = COAL[1] * (1 - s) + hop - home[1], c = Math.cos(open), n = Math.sin(open);
      ember.rotation.z = -open; ember.scale.setScalar(s); ember.position.set(x * c + y * n, y * c - x * n, COAL[2] * (1 - s) - home[2]);
    } };
  },
};
