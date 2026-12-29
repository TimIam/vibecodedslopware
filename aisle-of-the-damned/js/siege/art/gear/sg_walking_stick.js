// An ebony cane grown to staff size. Its crook is her arm: lace cuff, bare bone hand, little finger out, and between finger
// and thumb the pocket watch that has your date on it. The watch swings; its hand ticks backwards, and a cast runs it out.
// Modelled with the crook to +x and mirrored on the way in (add), so in the fist the watch hangs away from her face.
const W = [.362, .985], PINCH = [.252, .812, .014], R = .15, WATCH = [.252, .572, .014];
const CROOK = [[0, .38, 0], [-.008, .54, 0], [-.062, .72, 0], [-.078, .91, 0], [-.004, 1.085, 0], [.14, 1.162, 0], [.29, 1.118, 0], [.36, 1.0, 0]];

export default {
  id: 'sg_walking_stick', name: "Baroness Bestbefore's Walking Stick", base: 'staff', slot: 'main_hand', cls: 'hexer',
  note: 'She holds the watch. You are the one running late.',
  hold: { turn: 0, tilt: 0 },
  sky: 'ember',
  icon(K) {
    const { path, line, face, oval, group, repeat, star } = K, ink = K.ink;
    const crook = 'M27 95 L27 52 Q17 34 24 20 Q34 5 54 9 Q70 13 73 27';
    const finger = d => line(d, ink, 7.4) + line(d, '#cbb48f', 4.6) + line(d, '#fff3d2', 2.4);
    return group('translate(100 0) scale(-1 1)', line(crook, ink, 13.5) + line(crook, '#24143a', 9.6) + line(crook, '#4b3176', 5) +
      line('M23 34 Q22 25 27 19 Q36 9 52 12', '#c79af0', 1.8) +
      repeat(3, i => line(['M18 36 27 31', 'M27 12 34 19', 'M47 5 46 14'][i], ink, 5.4) + line(['M18 36 27 31', 'M27 12 34 19', 'M47 5 46 14'][i], '#dfe9fb', 3)) +
      path('M18 57 16 44 22 49 27 42 32 49 38 44 36 57Z', 'steel', 2) + oval(16, 43, 2.8, 2.8, '#fff3d2', 1.3) + oval(27, 41, 3.2, 3.2, '#fff3d2', 1.3) + oval(38, 43, 2.8, 2.8, '#fff3d2', 1.3) +
      path('M64 26 82 24 85 34 79 32 75 37 70 33 65 37 62 32Z', '#7d3f9e', 2) + line('M64 27 82 25', '#e8f0ff', 2.6) +
      finger('M77 35 Q83 39 86 45 L91 41') + finger('M75 36 Q82 44 80 52') + finger('M72 36 Q75 45 70 51') +
      line('M60 50V54', ink, 6) + line('M60 49V54', '#dfe9fb', 3) +
      finger('M69 36 Q58 38 56 44 L60 50') +
      oval(60, 73, 20.5, 20.5, 'steel', 2.8) + oval(60, 73, 15.6, 15.6, 'violet', 2) +
      face('M60 73 60 58 A15 15 0 0 1 73 65.5Z', '#ff3f86') +
      repeat(12, i => group('rotate(' + i * 30 + ' 60 73)', line('M60 60.4V' + (i % 3 ? 62 : 64), i ? '#33105c' : '#fff', i % 3 ? 1.5 : 2.4))) +
      line('M60 73 51 65', '#fff', 5.4) + line('M63 75.6 51 65', ink, 3.6) + oval(60, 73, 2.6, 2.6, 'gold', 1) +
      line('M44 65 Q49 56 58 55', '#fff', 2) +
      path('M27 63 Q12 55 10 63 Q10 71 27 66 Q41 72 42 64 Q40 56 27 63Z', '#a02f73', 2) + oval(27, 64.5, 3.6, 4, '#e6639f', 1.4) +
      group('rotate(14 17 78)', path('M12 73 17 68 22 73V90H12Z', 'page', 2) + line('M14.5 75.5H19.5', '#4a2140', 2) + line('M14 80 20 87 M20 80 14 87', '#d5124f', 2.2)) +
      star(45, 60, .55) + star(78, 14, .7));
  },
  build(k) {
    const T = k.THREE, { mix } = k, clamp = v => Math.min(1, Math.max(0, v)), sm = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
    const EB = 'chitin', AG = 'iron', BO = 'bone';
    const add = (g, surface, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, ...o } = {}) => {
      const s = Array.isArray(scale) ? scale : [scale, scale, scale];
      return k.add(g, { surface, color: typeof color === 'function' ? (x, y, z, a, b, c) => color(-x, y, z, -a, b, c) : color, at: [-at[0], at[1], at[2]], rot: [rot[0], -rot[1], -rot[2]], scale: [-s[0], s[1], s[2]], ...o });
    };
    // ---- paint
    const ebony = (x, y, z, nx, ny, nz) => mix(mix('#160d24', '#66509a', sm(-.15, 1, ny * .75 + nz * .3 - nx * .25)), '#8a2f74', .22 * sm(.2, 1, nx - ny * .4) + .1 * Math.sin(y * 31 + x * 17) ** 2);
    const silver = (x, y, z, nx, ny, nz) => mix(mix('#2e2c58', '#f1f6ff', sm(-.35, 1.05, ny * .8 + nz * .42 - nx * .35)), '#5f8f86', .42 * Math.sin(x * 47 + y * 39 + z * 53) ** 2);
    const bone = (x, y, z, nx, ny, nz) => mix(mix('#a5795a', '#fff6dc', sm(-.75, .5, ny * .55 + nz * .6)), '#d08fa0', .2 * Math.sin(x * 60 + y * 44) ** 2);

    // ---- the shaft: ebony, a carved bone shin, silver between
    add(k.turn([[.024, -.5], [.034, -.46], [.036, -.38], [.029, -.27], [.025, -.12], [.024, 0], [.025, .11], [.033, .2], [.031, .32], [.037, .4]], 9), EB, ebony);
    add(k.turn([[.02, -.9], [.03, -.865], [.026, -.81], [.026, -.7], [.036, -.59], [.052, -.54], [.05, -.505], [.026, -.475]], 9), BO, (x, y, z, ...n) => mix(bone(x, y, z, ...n), '#7d5168', .5 * sm(-.79, -.9, y) + .35 * sm(-.525, -.49, y) + .35 * sm(.6, 1, Math.sin(Math.atan2(z, x) * 3 + 1)) * sm(-.86, -.8, y) * sm(-.56, -.62, y)));
    add(k.turn([[0, -1.0], [.016, -.985], [.026, -.95], [.034, -.94], [.034, -.91], [.026, -.9], [.036, -.88], [.022, -.86]], 9), AG, silver);
    for (const [y, r, h] of [[-.468, .047, .036], [-.12, .037, .03], [.118, .037, .03]]) add(k.turn([[r - .014, -h / 2], [r, -h / 5], [r, h / 5], [r - .014, h / 2]], 9), AG, silver, { at: [0, y, 0] });

    // ---- the crook, thick at the shoulder, with a silver thread wound up it
    const path = new T.CatmullRomCurve3(CROOK.map(p => new T.Vector3(...p))), rad = u => .037 + .024 * Math.sin(Math.PI * clamp(u * 1.05)) ** 1.5 - .004 * u;
    add(k.tube(CROOK, rad, 22, 8), EB, ebony);
    const thread = []; for (let i = 0; i <= 56; i++) { const u = .2 + .72 * i / 56, p = path.getPointAt(u), t = path.getTangentAt(u), a = u * 30, r = rad(u) + .001; thread.push([p.x - t.y * Math.cos(a) * r, p.y + t.x * Math.cos(a) * r, Math.sin(a) * r]); }
    add(k.tube(thread, u => .011 * Math.min(1, u * 14, (1 - u) * 14) + .001, 58, 4), AG, silver);

    // ---- a baroness's coronet for a collar
    add(k.turn([[.036, .365], [.056, .375], [.06, .392], [.05, .402], [.066, .424], [.06, .436], [.036, .43]], 12), AG, silver);
    for (let i = 0; i < 6; i++) {
      const a = (i + .5) * 60, q = a * Math.PI / 180;
      add(k.bend(k.plate([[-.033, 0], [.033, 0], [.01, .062], [-.01, .062]], .016, .005), v => { v.z += .06 + v.y * .5; v.y += .42; }), AG, silver, { rot: [0, a, 0] });
      add(k.ball(.0215, 6, 4), BO, bone, { at: [Math.sin(q) * .096, .493, Math.cos(q) * .096] });
    }

    // ---- the bow, and the tag she is too polite to read out
    const silk = (x, y, z, nx, ny, nz) => mix(mix('#6b1450', '#f0569c', sm(-.4, .9, ny * .5 + nz * .6)), '#2d0d3a', .55 * sm(.05, .02, Math.abs(x)) * sm(.07, .055, z));
    for (const s of [-1, 1]) {
      add(k.bend(k.plate([[0, -.014], [.06, -.045], [.118, -.048], [.13, 0], [.118, .056], [.06, .042], [0, .014]], .034, .012), v => { v.z += .014 * Math.sin(v.x * 28); v.y += v.x * .24; }), EB, silk, { at: [0, .322, .046], scale: [s, 1, 1] });
      add(k.bend(k.plate([[-.012, 0], [.014, 0], [.036, -.14], [.014, -.12], [-.012, -.146]], .012, .004), v => { v.x += v.y * v.y * 1.4; }), EB, silk, { at: [s * .008, .312, .05], rot: [4, 0, s * 13], scale: [s, 1, 1] });
    }
    add(k.ball(.027, 8, 5), EB, silk, { at: [0, .322, .06], scale: [1, 1.15, .8] });
    const tag = { at: [-.082, .172, .062], rot: [-4, -8, -14] }, card = (x, y, z, nx, ny, nz) => nz > .5 ? mix('#fff2c9', '#d79f63', sm(.02, .075, Math.abs(y - .172)) * .8) : '#8f5b3c';
    add(k.plate([[-.042, -.07], [.042, -.07], [.042, .042], [.02, .07], [-.02, .07], [-.042, .042]], .014, .004), BO, card, tag);
    const onTag = (g, c, x, y, r = 0) => { g.rotateZ(r * Math.PI / 180); g.translate(x, y, .009); add(g, BO, c, tag); };
    onTag(k.plate([[-.028, -.006], [.028, -.006], [.028, .006], [-.028, .006]], .004, 0), '#4a2140', 0, .012);
    onTag(k.plate([[-.028, -.006], [.012, -.006], [.012, .006], [-.028, .006]], .004, 0), '#4a2140', 0, -.012);
    for (const r of [28, -28]) onTag(k.plate([[-.034, -.006], [.034, -.006], [.034, .006], [-.034, .006]], .005, 0), '#d5124f', .004, -.034, r);
    add(k.tube([[-.012, .322, .06], [-.045, .275, .07], [-.068, .23, .068]], .0055, 4, 4), EB, '#e2589a');

    // ---- her cuff and her hand
    add(k.turn([[.036, -.008], [.053, 0], [.05, .024], [.034, .032]], 10), AG, silver, { at: [W[0] - .006, W[1] + .024, 0], rot: [0, 0, 24] });
    for (const inner of [0, 1]) {
      const lace = new T.CylinderGeometry(.036, .084, .075, 20, 1, true);
      k.bend(lace, v => { const a = Math.atan2(v.z, v.x), low = v.y < 0 ? 1 : 0; v.y -= .02 * low * Math.cos(a * 10); const w = 1 + .1 * low * Math.cos(a * 10); v.x *= w; v.z *= w; });
      if (inner) { const n = lace.index.array; for (let i = 0; i < n.length; i += 3) [n[i], n[i + 1]] = [n[i + 1], n[i]]; }
      add(lace, EB, (x, y) => inner ? '#1b0a28' : mix('#1c0a2a', '#d79cf0', sm(.945, .9, y)), { at: [W[0] + .008, W[1] - .02, 0], rot: [0, 0, 18], scale: inner ? .97 : 1 });
    }
    const digit = (pts, r) => add(k.tube(pts.map(([x, y, z]) => [W[0] + (x - .324) * 1.2, W[1] + (y - .985) * 1.2, z * 1.2]), u => r * 1.32 * (.6 + .56 * Math.exp(-(((u - .42) / .1) ** 2)) + .46 * Math.exp(-(((u - .74) / .09) ** 2)) - .42 * sm(.86, 1, u)), 11, 5), BO, (x, y, z, ...n) => mix(bone(x, y, z, ...n), '#8d5a66', .6 * sm(.955, .985, y)));
    digit([[.318, .985, 0], [.27, .925, .01], [.216, .893, .016], [.228, .838, .014]], .0165);
    digit([[.32, .975, .012], [.305, .925, .038], [.268, .885, .038], [.24, .844, .022]], .0165);
    digit([[.326, .975, 0], [.33, .905, .004], [.325, .855, .012], [.298, .82, .018]], .0165);
    digit([[.332, .975, -.004], [.366, .91, 0], [.386, .862, .006], [.378, .815, .014]], .0155);
    digit([[.336, .98, -.006], [.395, .935, -.002], [.436, .918, .002], [.476, .952, .008]], .0145);
    add(k.ball(.036, 7, 5), BO, bone, { at: [W[0], W[1] - .036, 0], scale: [1.05, 1, .75] });

    // ---- the watch
    const [wx, wy, wz] = WATCH, M = { part: 'motion' }, flat = [90, 0, 0];
    for (const [i, y] of [[0, .797], [1, .766]]) add(k.ring(.0185, .0066, 8, 4), AG, silver, { ...M, at: [wx, y, wz], rot: [0, i ? 90 : 0, 0], scale: [.85, 1.2, 1] });
    add(k.turn([[.016, 0], [.029, .005], [.029, .026], [.016, .034]], 8), AG, silver, { ...M, at: [wx, wy + R, wz] });
    add(k.turn([[R - .036, -.022], [R - .024, -.034], [R - .006, -.03], [R + .008, 0], [R - .006, .03], [R - .024, .034], [R - .036, .022]], 24), AG, (x, y, z, ...n) => mix(silver(x, y, z, ...n), '#3f3563', .85 * sm(R - .024, R - .036, Math.hypot(x - wx, y - wy)) + .22 * sm(.2, 1, Math.sin(Math.atan2(y - wy, x - wx) * 12))), { ...M, at: WATCH, rot: flat });
    const dial = (x, y) => { const dx = x - wx, dy = y - wy, r = Math.hypot(dx, dy) / R, a = (Math.atan2(dx, dy) / Math.PI * 180 + 360) % 360; return mix(mix('#eab4ff', '#a743ff', sm(.05, .55, r)), '#5a18cc', sm(.55, .8, r)).lerp(new T.Color('#ff1f68'), a > 1 && a < 61 ? .9 * sm(.1, .4, r) : 0); };
    for (const s of [-1, 1]) {
      const g = new T.RingGeometry(.0001, R - .03, 24, 3, Math.PI / 2); if (s < 0) g.rotateY(Math.PI);
      add(g, null, dial, { ...M, at: [wx, wy, wz + s * .018], glow: .85 });
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, big = i % 3 === 0, m = new T.PlaneGeometry(big ? .016 : .009, big ? .036 : .022); if (s < 0) m.rotateY(Math.PI); add(m, null, i ? '#1d0733' : '#fff6df', { ...M, glow: .85, at: [wx + Math.sin(a) * .097, wy + Math.cos(a) * .097, wz + s * .0195], rot: [0, 0, -i * 30] }); }
    }
    add(k.plate([[-.009, -.038], [.009, -.038], [.008, .036], [.021, .054], [0, .102], [-.021, .054], [-.008, .036]], .054, .004), EB, '#160821', { ...M, at: WATCH });
    add(k.turn([[0, -.033], [.014, -.03], [.017, 0], [.014, .03], [0, .033]], 8), EB, '#f6d9ff', { ...M, at: WATCH, rot: flat });

    const mid = new T.Vector3(-wx, wy, wz), c = mid.clone().sub(new T.Vector3(-PINCH[0], PINCH[1], PINCH[2])), q = new T.Vector3(), Z = new T.Vector3(0, 0, 1);
    return {
      pivot: [-PINCH[0], PINCH[1], PINCH[2]],
      animate({ t, walk, power, pivot }) {
        const beat = Math.floor(t), f = t - beat, u = Math.min(1, f * 2.6), tick = Math.min(1, f * 7) + Math.sin(u * Math.PI * 3) * .22 * (1 - u);
        pivot.rotation.set(power * .3 + .03 * Math.sin(t * 1.3), 0, .07 * Math.sin(t * Math.PI) * (1 + walk * .5) - power * .45);
        // the hand is the only motion mesh in ebony (the third): turn it about the middle of the dial, backwards
        const hand = pivot.children[2], a = (beat + tick) * Math.PI / 6 + power * Math.PI * 4;
        if (hand) { hand.rotation.z = a; hand.position.copy(c).sub(q.copy(mid).applyAxisAngle(Z, a)); }
      },
    };
  },
};
