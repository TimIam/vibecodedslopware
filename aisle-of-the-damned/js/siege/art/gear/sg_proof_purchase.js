// A bishop's crozier wound from one endless till receipt. The spiral is a true logarithmic one: turning it while shrinking it by the
// matching amount slides the paper along itself, so it feeds out of the brass mouth for ever and vanishes under the wax heart.
// Every printed line sits on that rule: the pattern repeats each PER degrees, and the paint may not depend on where a line is.
// Everything above the neck sits OX out and OZ forward of the haft, or it would go through the hood when the arm winds up.
const D = Math.PI / 180, OX = -.1, OZ = .16, APEX = [OX - .275, .8, OZ + .12], R = .265, B = .078, PER = 45, KZ = .5, LEAN = 58 * D;
const MOUTH = [APEX[0] + R, APEX[1], APEX[2] - KZ * R];

export default {
  id: 'sg_proof_purchase', name: "Proof of Purchase", base: 'staff', slot: 'main_hand', cls: 'hexer',
  note: 'Still printing. You bought more than you remember.',
  hold: { turn: -14, tilt: 0 }, sky: 'ocean',
  icon(K) {
    const { path, line, face, group, repeat, star } = K, ink = K.ink, P = [];
    for (let a = -26; a <= 660; a += 11) { const r = 34 * Math.exp(-.0021 * a), q = a * D; P.push((44 + Math.cos(q) * r).toFixed(1) + ' ' + (39 - Math.sin(q) * r).toFixed(1)); }
    const coil = 'M' + P.join(' L'), dash = (c, w, d, o) => '<path d="' + coil + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-dasharray="' + d + '" stroke-dashoffset="' + o + '" stroke-linecap="butt"/>';
    const bill = (y, c, w, t) => group('translate(75 ' + y + ') rotate(' + t + ')', path('M' + -w + ' -3 L0 -7 ' + w + ' -4 ' + (w - 2) + ' 4 0 7 ' + (2 - w) + ' 4Z', c, 2.4));
    return group('rotate(8 50 50)',
      path('M71 76 78 97 85 76Z', 'steel', 2.4) + path('M76 60 H91 L90 1Z', 'steel', 2.4) +
      path('M70 78 Q52 71 40 79 Q29 87 15 80 L18 85 10 87 17 90 12 95 Q34 99 45 91 Q54 85 70 91Z', '#fff6dc', 2.6) + line('M56 77V84 M49.5 78 50.5 85 M43 80 45 88 M35.5 84.5 38 92.5', '#43308f', 3.4) +
      line(coil, ink, 15.4) + line(coil, '#fff4d6', 11) + dash('#4a35a0', 6.4, '3 9 3 21', 0) + dash('#e01c44', 7.6, '4 32', -26) +
      path('M69 42 H86 Q87 60 77 68 L68 60 Q71 54 70 47Z', '#12a3a0', 2.6) + line('M81 49 Q80 57 76 62', '#8ff5dc', 2.6) + path('M68 37 H87.5 V47 H69Z', 'gold', 2.6) + path('M68.5 38 71 32 74 38 77.5 32 81 38 84 32 86 38Z', 'gold', 2) +
      bill(83, '#ff7fa6', 17, 4) + bill(77, '#ffd23c', 15, -7) + bill(70.5, '#58dcc0', 16, 6) +
      path('M44 59 Q22 46 23 33 Q25 21 36 23 Q42 24 44 30 Q46 24 52 23 Q63 21 65 33 Q66 46 44 59Z', '#d3123a', 3) + face('M44 54 Q28 44 28.5 34 Q30 26 36 28 Q41 30 44 37 Q47 30 52 28 Q58 26 59.5 34 Q60 44 44 54Z', '#ff4058') + line('M27.5 32 Q29 26 35 25.5', '#ffc8b8', 2.4) +
      line('M34 39 42 46.5 55 32.5', ink, 9.4) + line('M34 39 42 46.5 55 32.5', '#fff8dc', 5.6)) + star(13, 14, .7) + star(90, 88, .55);
  },
  build(k) {
    const T = k.THREE, { mix } = k, clamp = v => Math.min(1, Math.max(0, v)), sm = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
    const V = (x, y, z) => new T.Vector3(x, y, z), lit = (nx, ny, nz) => .5 + ny * .32 + nz * .22 - nx * .1;
    const INK = '#43308f', TEAL = '#0b8f98', RED = '#d8173f';

    // ---- paper: painted quad by quad, so a printed line has a hard edge
    const sheet = () => {
      const pos = [], col = [];
      return {
        quad(a, b, c, d, n, ca, cb = ca, cc = cb, cd = ca) {      // round the edge; n says which side is out
          const f = b.clone().sub(a).cross(c.clone().sub(a)).dot(n) < 0, l = f ? [[a, ca], [c, cc], [b, cb], [a, ca], [d, cd], [c, cc]] : [[a, ca], [b, cb], [c, cc], [a, ca], [c, cc], [d, cd]];
          for (const [p, q] of l) { pos.push(p.x, p.y, p.z); col.push(new T.Color(q)); }
        },
        done(o) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); let i = 0; k.add(g, { surface: 'paper', ...o, color: () => col[i++] }); },
      };
    };
    const ivory = v => mix('#fffaea', '#fff4dc', Math.abs(v)), under = v => mix('#ffeac2', '#dca876', sm(-1, 1, v));
    // at(u) -> { p, e: across the paper, n: out of its printed face, w: half width, t: half thickness }; rows: [[u0, u1, cells], ...], cells: [[from, to, ink], ...]
    const ribbon = (s, at, rows, { back = null } = {}) => {
      const P = (f, v, side) => f.p.clone().addScaledVector(f.e, v * f.w).addScaledVector(f.n, side * f.t);
      for (const [u0, u1, cells = []] of rows) {
        const f = at(u0), g = at(u1), n = f.n.clone().add(g.n), e = f.e.clone().add(g.e);
        const cuts = [-1]; for (const [a, b] of cells) cuts.push(a, b); cuts.push(1);
        for (let i = 0; i < cuts.length - 1; i++) { const a = cuts[i], b = cuts[i + 1]; if (b - a < .001) continue; const c = i % 2 ? cells[(i - 1) / 2][2] : null; s.quad(P(f, a, 1), P(f, b, 1), P(g, b, 1), P(g, a, 1), n, c || ivory(a), c ? mix(c, '#ffffff', .12) : ivory(b)); }
        s.quad(P(f, -1, -1), P(f, 1, -1), P(g, 1, -1), P(g, -1, -1), n.clone().negate(), back && cells.length ? back : under(-1), back && cells.length ? back : under(1));
        for (const q of [-1, 1]) s.quad(P(f, q, -1), P(f, q, 1), P(g, q, 1), P(g, q, -1), e.clone().multiplyScalar(q), q > 0 ? '#fffbe8' : '#e2ad74');
      }
    };

    // ---- the spiral: th in degrees, 0 at the mouth, growing inward
    const snail = (wide = 1, thick = 1) => th => {
      const a = th * D, r = R * Math.exp(-B * a), c = Math.cos(a), q = Math.sin(a), sl = Math.sin(LEAN), cl = Math.cos(LEAN);
      return { p: V(APEX[0] + c * r, APEX[1] + q * r, APEX[2] - KZ * r), e: V(c * sl, q * sl, cl), n: V(-c * cl, -q * cl, sl), w: r * .232 * wide, t: r * .032 * thick };
    };
    const reel = sheet(), rows = [], END = 830, LINES = [[[-.68, .1, INK], [.42, .7, INK]], [[-.68, -.12, INK], [.42, .7, INK]], [[-.74, .74, RED]]];
    for (let th = -PER, i = 0; th < END; th += 15, i++) { const h = i % 3 === 2 ? 7.5 : 5.2; rows.push([th, th + 15 - h], [th + 15 - h, th + 15, LINES[i % 3]]); };
    ribbon(reel, snail(), rows, { back: '#f0c898' });
    reel.done({ part: 'motion' });

    // ---- the mouth it feeds from: a brass horn with a tear bar
    const brass = (x, y, z, nx, ny, nz) => mix(mix('#b4601c', '#ffe06a', sm(.05, .7, lit(nx, ny, nz))), '#fffbd8', .85 * sm(.68, .98, lit(nx, ny, nz)));
    const iron = (x, y, z, nx, ny, nz) => mix(mix(mix('#1d1840', '#7484d6', sm(.05, .9, lit(nx, ny, nz))), '#e6eeff', .7 * sm(.7, .98, lit(nx, ny, nz))), '#f4f7ff', .75 * Math.max(sm(.7, 1.1, y), sm(-.86, -1.02, y)));
    const G = { surface: 'gold', color: brass }, I = { surface: 'iron', color: iron };
    const hAt = snail(1.16, 2.5), hp = (th, v, s, m = 1) => { const f = hAt(th); return f.p.addScaledVector(f.e, v * f.w * m).addScaledVector(f.n, s * f.t * m); };
    const solid = (list, o) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(list.flatMap(p => [p.x, p.y, p.z]), 3)); g.computeVertexNormals(); k.add(g, o); };
    const enamel = (x, y, z, nx, ny, nz) => { const l = lit(nx, ny, nz), up = sm(.52, .76, y); return mix(mix(mix('#0a3f6e', '#0f8f9a', up), mix('#1b86b4', '#4fe6cd', up), sm(.1, .85, l)), '#eafff4', .7 * sm(.8, 1.02, l)); };
    // one length of it, th from .. to, m its girth at each end; closed at both ends
    const horn = (list, o) => {
      const q = list.map(([th, m]) => [[-1, -.4], [-.8, -1], [.8, -1], [1, -.4], [1, .4], [.8, 1], [-.8, 1], [-1, .4]].map(([v, s]) => hp(th, v, s, m))), out = [], e = q.length - 1;
      for (let i = 0; i < e; i++) for (let j = 0; j < 8; j++) { const a = q[i][j], b = q[i][(j + 1) % 8], c = q[i + 1][(j + 1) % 8], d = q[i + 1][j]; out.push(b, a, c, c, a, d); }
      for (let j = 1; j < 7; j++) out.push(q[0][0], q[0][j], q[0][j + 1], q[e][0], q[e][j + 1], q[e][j]);
      const m = q[0].reduce((s, p) => s.add(p), V(0, 0, 0)).multiplyScalar(1 / 8), n = out[1].clone().sub(out[0]).cross(out[2].clone().sub(out[0]));
      if (n.dot(out[0].clone().sub(m)) < 0) for (let j = 0; j < out.length; j += 3) [out[j], out[j + 1]] = [out[j + 1], out[j]];
      solid(out, o);
    };
    horn([[-66, .55], [-54, .78], [-40, .92], [-26, .98], [-9, 1]], { surface: 'paper', color: enamel });
    horn([[-72, .3], [-64, .72], [-61, .72]], G); horn([[-46, 1.02], [-40, 1.08]], G); horn([[-27, 1.1], [-21, 1.14]], G); horn([[-10, 1.2], [1, 1.26], [2, 1.04]], G);
    for (let i = 0; i < 4; i++) { const v = -.72 + i * .48, a = hp(1, v - .22, 1, 1.2), b = hp(1, v + .22, 1, 1.2), c = hp(9, v, 1, 1.1), a2 = hp(1, v - .22, .4, 1.2), b2 = hp(1, v + .22, .4, 1.2); solid([a, b, c, b2, a2, c, a2, a, c, b, b2, c], G); }      // the tear bar

    // ---- the spike: haft, needle and foot
    k.add(k.turn([[.034, -.8], [.038, -.6], [.028, -.16], [.026, -.13], [.026, .13]], 8), I);
    k.add(k.tube([[0, .11, 0], [0, .165, 0], [OX * .45, .215, OZ * .4], [OX * .95, .27, OZ * .92], [OX, .33, OZ], [OX, .54, OZ]], u => .027 + .009 * sm(.1, .5, u), 12, 8), I);
    k.add(k.tube([[0, .5, 0], [.012, .62, -.03], [.03, .8, -.045], [.05, 1.0, -.05], [.062, 1.13, -.05]].map(([x, y, z]) => [x + OX, y, z + OZ]), u => .036 * (1 - u * .97) + .003, 8, 7), I);
    k.add(k.turn([[0, -1.03], [.022, -.92], [.03, -.83], [.03, -.79]], 7), I);
    const knob = (y, r, h, n = 10, at = [0, y, 0]) => k.add(k.turn([[r * .55, -h / 2], [r * .95, -h * .3], [r, 0], [r * .95, h * .3], [r * .55, h / 2]], n), { ...G, at });
    knob(-.79, .056, .07); knob(-.148, .046, .04); knob(.148, .046, .04);
    k.add(k.turn([[.03, .232], [.05, .245], [.108, .268], [.118, .282], [.108, .288], [.03, .278]], 14), { ...G, at: [OX, 0, OZ] });      // the dish under the bills
    knob(.51, .06, .09, 10, [OX, .51, OZ]);

    // the grip, bound in the same receipt
    k.add(k.turn([[.024, -.135], ...Array.from({ length: 9 }, (_, i) => [.0235 + (i % 2) * .004, -.12 + i * .03]), [.024, .135]], 8), { surface: 'paper', color: (x, y, z, nx, ny, nz) => mix(mix('#b77a52', '#fff0cc', sm(.1, .8, lit(nx, ny, nz))), RED, .75 * (Math.sin(y * 105 + Math.atan2(z, x)) > .75)) });
    // and wound on down the haft
    const wrap = sheet(), W = [], TURNS = 3, helix = u => { const a = u * TURNS * 2 * Math.PI + 1, c = Math.cos(a), s = Math.sin(a), r = .046; return { p: V(c * r, -.215 - u * .48, s * r), e: V(-s * .25, .97, c * .25).normalize(), n: V(c, 0, s), w: .062, t: .007 }; };
    for (let i = 0; i < 30; i++) W.push([i / 30, (i + 1) / 30, i % 3 === 2 ? [[-.64, .64, i % 9 === 8 ? RED : INK]] : []]);
    ribbon(wrap, helix, W);

    // ---- the bills on the spike: carbon copies, none of them straight
    const slip = (y, w, a, tint, ink, lift, x0 = 0, z0 = 0) => {
      const c = Math.cos(a * D), s = Math.sin(a * D), dark = mix(tint, '#5a2a50', .4), P = (u, v, t) => { const q = u * u * v * v; return V(x0 + (u * c - v * s) * w, y + lift * q + .009 * u * (v > 0 ? 1 : -1) + t, z0 + (u * s + v * c) * w * 1.15); }, g = [-1, -.45, .45, 1];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const q = [[g[i], g[j]], [g[i + 1], g[j]], [g[i + 1], g[j + 1]], [g[i], g[j + 1]]], col = i === 1 && j !== 1 ? ink : tint; wrap.quad(...q.map(e => P(...e, .008)), V(0, 1, 0), col); wrap.quad(...q.map(e => P(...e, -.008)), V(0, -1, 0), dark); }
      for (let i = 0; i < 3; i++) for (const e of [-1, 1]) { wrap.quad(P(g[i], e, -.008), P(g[i + 1], e, -.008), P(g[i + 1], e, .008), P(g[i], e, .008), V(-s * e, 0, c * e), mix(tint, '#ffffff', .5)); wrap.quad(P(e, g[i], -.008), P(e, g[i + 1], -.008), P(e, g[i + 1], .008), P(e, g[i], .008), V(c * e, 0, s * e), mix(tint, '#ffffff', .5)); }
    };
    for (const [i, w, a, tint, ink, lift] of [[0, .112, 8, '#ff7fa6', '#8c1240', .012], [1, .103, 31, '#ffd23c', '#a8480c', .02], [2, .108, -12, '#5fe0bc', '#0a5f68', .015], [3, .097, 22, '#fff6dc', RED, .025], [4, .101, 50, '#6cbcff', '#1c3a9c', .02], [5, .09, 6, '#ff7fa6', '#8c1240', .032]]) slip(.302 + i * .033, w, a, tint, ink, lift, OX, OZ);
    slip(-.9, .08, 25, '#ffd23c', '#a8480c', -.03);
    wrap.done({});

    // ---- the torn end, streaming from under the dish: a barcode and a zigzag
    const tail = sheet(), L = .5, HANG = V(OX - .03, .236, OZ - .01);
    const flow = u => { const x = -u * L, y = -.05 * u - .2 * u * u + .035 * Math.sin(u * 7), z = -.03 * Math.sin(u * 6) - .1 * u, a = .35 * Math.sin(u * 5 + .5); return { p: HANG.clone().add(V(x, y, z)), e: V(-.28 * u, Math.cos(a), Math.sin(a)).normalize(), n: V(0, -Math.sin(a), Math.cos(a)), w: .03 + .044 * sm(0, .35, u), t: .006 }; };
    const bars = [.05, .03, .06, .025, .04, .065, .03, .05], TR = [[0, .1], [.1, .16, [[-.6, .6, RED]]], [.16, .22], [.22, .28, [[-.7, .1, INK], [.4, .7, INK]]], [.28, .4]];
    { let u = .4; bars.forEach((b, i) => { TR.push([u, u + b, i % 2 ? [] : [[-.72, .72, '#2a1c5c']]]); u += b; }); TR.push([u, .86]); }
    ribbon(tail, flow, TR, { back: '#c9a0a0' });
    { const f = flow(.86), P = (v, s, d) => f.p.clone().addScaledVector(f.e, v * f.w).addScaledVector(f.n, s * f.t).add(V(-d, -d * .45, 0)); for (let i = 0; i < 4; i++) { const a = -1 + i * .5, b = a + .5, m = a + .25, l = i % 2 ? .045 : .065; for (const s of [1, -1]) tail.quad(P(a, s, 0), P(b, s, 0), P(m, s * .3, l), P(m, s * .3, l), f.n.clone().multiplyScalar(s), s > 0 ? '#fff6dc' : '#d8a878'); } }
    tail.done({ part: 'motion', surface: 'canvas' });

    // ---- the seal: a heart of wax, pressed with a tick on both sides
    // the outline is a soft heart that has run a little; three rings puff it up, and a sunk panel holds the tick
    const HC = [APEX[0], APEX[1], APEX[2] + .0], WAX = { surface: 'wax', part: 'motion' }, HN = 26;
    const edge = (i, m) => { const a = i / HN * 2 * Math.PI, x = Math.sin(a) ** 3 * .122, y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * .0078 + .012, run = [0, .004, 0, -.004, .003, .01, 0, 0, .006, 0, .012, .002, 0][i % 13]; const lo = y < .02 ? run : 0; return [x * m * (1 + lo * 5), (y - .012) * m + .012 - lo * 1.6 * m]; };
    const RIB = [[1, 0], [.95, .034], [.8, .05], [.7, .034], [0, .036]];
    for (const s of [1, -1]) {
      const p = [], ix = []; RIB.forEach(([m, z]) => { for (let i = 0; i < HN; i++) p.push(...edge(i, m), z * s); });
      for (let r = 0; r < RIB.length - 1; r++) for (let i = 0; i < HN; i++) { const a = r * HN + i, b = r * HN + (i + 1) % HN, c = b + HN, d = a + HN; ix.push(...(s > 0 ? [a, c, b] : [a, b, c])); if (r < RIB.length - 2) ix.push(...(s > 0 ? [a, d, c] : [a, c, d])); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
      k.add(g, { ...WAX, at: HC, color: (x, y, z, nx, ny, nz) => mix(mix('#8a0428', '#ff3a52', sm(.1, .95, .55 + ny * .4 + (y - APEX[1]) * 1.6)), '#ff9a90', .55 * sm(.55, 1, ny) * sm(0, .06, y - APEX[1])) });
    }
    for (const s of [1, -1]) k.add(k.plate([[-.058, .008], [-.035, .031], [-.012, .008], [.034, .054], [.057, .031], [-.012, -.038]], .036, .007), { ...WAX, at: [HC[0], HC[1], HC[2] + s * .046], rot: [0, s > 0 ? 0 : 180, 0], color: (x, y, z, nx, ny) => mix('#ffd772', '#fffdf0', .5 + ny * .5) });

    return {
      pivot: MOUTH,
      animate({ t, walk, power, pivot, home }) {
        const [reel, tail, seal] = pivot.children, q = t * .3 + power * 3, f = (q - Math.floor(q)) * PER * D, s = Math.exp(-B * f), c = Math.cos(f), n = Math.sin(f);
        // paper slides along its own spiral; on a hit the coil springs forward like a party blower
        const z = 1 + .55 * power, zo = home[2];
        if (reel) { reel.rotation.z = f; reel.scale.set(s, s, s * z); reel.position.set(APEX[0] - s * (c * APEX[0] - n * APEX[1]) - home[0], APEX[1] - s * (n * APEX[0] + c * APEX[1]) - home[1], (APEX[2] * (1 - s)) * z + zo * (1 - z) - home[2]); }
        if (seal) { const b = 1 + .035 * Math.max(0, Math.sin(t * 2.6)) ** 6 + .22 * power; seal.scale.setScalar(b); seal.position.set(HC[0] * (1 - b) - home[0], HC[1] * (1 - b) - home[1], HC[2] * (1 - b) + (HC[2] - zo) * (z - 1) + .05 * power - home[2]); }
        if (tail) { const a = .16 * Math.sin(t * 2.1) + .1 * walk * Math.sin(t * 7) + power * .5 * Math.sin(t * 24), r = .07 * Math.sin(t * 1.4 + 1) - .35 * power; tail.rotation.set(0, a, r); tail.position.copy(HANG).applyEuler(tail.rotation).negate().add(HANG); tail.position.x -= home[0]; tail.position.y -= home[1]; tail.position.z -= home[2]; }
      },
    };
  },
};
