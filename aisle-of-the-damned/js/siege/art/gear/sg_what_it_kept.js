// What It Kept: a plughole made into a monstrance. The rays are lost cutlery, the pool is what is left of the drain, and the saint is a duck.
// The moving meshes share one still pivot and are told apart by their glow: SLIME, DUCK, PLUG, SPLASH.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const D = Math.PI / 180, SLIME = .3, DUCK = .18, PLUG = .02, SPLASH = .4;
const C = [0, .315, 0], R = .134, TOP = -.04;                                 // the window's middle, its radius, how high the pool stands in it
const SAINT = [0, C[1] + TOP, .058], BIG = 1.1, HANG = [.172, C[1] - .012, .012];       // where the duck floats, where the chain is hooked

function build(k) {
  const T = k.THREE, mix = k.mix;
  const patch = (x, y, z) => .5 + .5 * Math.sin(x * 47 + 1.3) * Math.sin(y * 39 + z * 31 + .6);                     // where the verdigris has settled
  const copper = (t, x, y, z, green = .5) => mix(mix(mix('#7a2c1c', '#e08a34', wave(0, .6, t)), '#ffe6a2', wave(.6, 1, t)), '#2fb39a', wave(.62, .95, patch(x, y, z)) * green * (1 - wave(.7, 1, t)));
  const metal = (g, o) => k.add(g, { surface: 'iron', ...o });

  // ---- the frame: a waste flange, deep enough to be a niche
  metal(k.turn([[R, -.044], [R + .02, -.05], [R + .04, -.034], [R + .032, -.01], [R + .044, .012], [R + .024, .05], [R + .002, .038], [R - .002, -.03]], 24), {
    at: C, rot: [90, 0, 0], color: (x, y, z) => { const r = Math.hypot(x, y - C[1]); return copper(z > .03 ? .55 + wave(R + .034, R + .008, r) * .5 : .3 + .5 * wave(R + .022, R + .042, r), x, y, z, .95); } });
  // the grate behind, gone green, with a light in the drain
  const hole = i => { const p = []; for (const [r, w] of [[.05, -.2], [.106, -.27], [.106, .27], [.05, .2]]) { const a = i / 8 * Math.PI * 2 + w * (r < .06 ? 1.2 : 1); p.push([Math.sin(a) * r, Math.cos(a) * r]); } return p; };
  const round = (n, r) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * Math.PI * 2) * r, Math.sin(i / n * Math.PI * 2) * r]);
  metal(k.plate(round(18, R + .003), .024, 0, { holes: Array.from({ length: 8 }, (_, i) => hole(i)) }), { at: [0, C[1], -.032], color: (x, y, z, nx, ny, nz) => mix(mix('#0a3f4c', '#1f8f86', wave(.03, .13, Math.hypot(x, y - C[1]))), '#e0a04c', nz < -.5 ? wave(.112, .128, Math.hypot(x, y - C[1])) : 0) });
  metal(k.rod(.055, .034, 8), { at: [0, C[1], -.032], rot: [90, 22.5, 0], color: (x, y, z) => copper(z < -.03 ? .62 : .2, x, y, z, 1) });
  k.add(k.rod(R - .006, .006, 14), { glow: .75, at: [0, C[1], -.032], rot: [90, 0, 0], color: (x, y) => mix('#8dffe6', '#0f8fa0', wave(.03, .12, Math.hypot(x, y - C[1]))) });
  // four screws
  for (const a of [28, 152]) metal(k.turn([[.014, 0], [.012, .007], [0, .01]], 6), { at: [Math.cos(a * D) * (R + .022), C[1] + Math.sin(a * D) * (R + .022), .046], rot: [90, 0, 0], color: '#fff0bc' });

  // ---- the glory: brass spikes and what went down with the washing up
  const ray = (deg, g, r, color, lift = 0) => metal(g, { at: [Math.cos(deg * D) * r, C[1] + Math.sin(deg * D) * r, lift], rot: [0, 0, deg - 90], color });
  const out = (x, y) => Math.hypot(x, y - C[1]) - R;
  for (let i = 0; i < 6; i++) { const deg = -20 + i * 44, l = i === 2 || i === 3 ? .1 : .085;
    ray(deg, k.plate([[-.021, 0], [.021, 0], [.013, l * .55], [0, l], [-.013, l * .55]], .026, .008), R + .026, (x, y, z) => copper(.2 + out(x, y) * 7, x, y, z, 1)); }
  const silver = (x, y, z, nx, ny) => mix(mix('#4a5a92', '#cfe2f4', wave(.03, .09, out(x, y))), '#ffffff', wave(.08, .13, out(x, y)) * .7 + Math.max(0, ny) * .3);
  const stem = l => k.rod(.013, l, 5, .0085).translate(0, l / 2, 0);
  for (const [deg, big] of [[2, .9], [90, 1.18], [178, .9]]) {
    ray(deg, stem(.052 * big), R + .028, silver);
    ray(deg, k.bend(k.ball(1, 8, 5), p => { const dish = p.z > 0 ? -1.1 * (1 - p.x * p.x - p.y * p.y) : 0; p.x *= .03 * (1 - .16 * p.y); p.y *= .042; p.z = (p.z + dish) * .014; }).scale(big, big, 1.2).translate(0, .076 * big, 0), R + .028, silver);
  }
  ray(46, stem(.05), R + .028, silver);
  ray(46, k.plate([[-.012, 0], [.012, 0], [.026, .018], [.027, .066], [.018, .07], [.013, .03], [.006, .03], [.0045, .073], [-.0045, .073], [-.006, .03], [-.013, .03], [-.018, .07], [-.027, .066], [-.026, .018]], .018, 0), R + .06, silver);
  ray(134, k.plate([[-.012, 0], [.012, 0], [.009, .046], [.016, .066], [.014, .122], [-.014, .122], [-.016, .066], [-.009, .046]], .02, 0), R + .024, (x, y) => mix('#a3195a', '#ff7fae', wave(.02, .1, out(x, y))));
  ray(134, k.box(.026, .046, .022, .004), R + .024 + .09, (x, y, z) => mix('#8fd4ff', '#ffffff', wave(.022, .036, z)), .02);

  // ---- the socket, the grip and the trap
  metal(k.turn([[.026, .088], [.042, .092], [.043, .108], [.034, .116], [.05, .132], [.07, .165]], 10), { scale: [1, 1, .82], color: (x, y, z) => copper(.35 + wave(.088, .104, y) * .4 - wave(.105, .118, y) * .45 + wave(.12, .16, y) * .5, x, y, z, 1) });
  const ribs = []; for (let i = 0; i <= 8; i++) ribs.push([i % 2 ? .027 : .0235, -.1 + i * .024]);
  metal(k.turn(ribs, 8), { color: (x, y, z) => { const r = Math.hypot(x, z); return mix('#146a68', '#5fd9bd', (r - .0225) * 260); } });
  metal(k.tube([[0, -.1, 0], [.002, -.14, 0], [.02, -.18, 0], [.059, -.198, 0], [.098, -.18, 0], [.116, -.14, 0], [.118, -.085, 0]], .029, 10, 7), { color: (x, y, z, nx, ny) => copper(.62 + ny * .12 + nx * .14 - z * 3, x, y, z, 1) });
  const nut = (x, y, n = 6) => metal(k.turn([[.028, y - .021], [.044, y - .015], [.044, y + .015], [.028, y + .021]], n), { at: [x, 0, 0], color: (a, b, c) => copper(.45 + (b - y) * 22, a, b, c, .4) });
  nut(0, -.112); nut(.118, -.082);
  k.add(k.ball(1, 8, 4), { glow: .75, at: [.118, -.063, 0], scale: [.032, .024, .032], color: (x, y) => mix('#057078', '#5ff0c4', wave(-.062, -.04, y)) });      // some more in the trap
  metal(k.turn([[.02, 0], [.027, .012], [0, .014]], 6), { at: [.059, -.224, 0], rot: [180, 0, 0], color: '#e9a647' });      // the bung

  slime(k, T, mix); duck(k, T, mix); plug(k, mix);
  const v = new T.Vector3(), find = (pivot, g) => pivot.children.find(m => m.material.userData.glow === g);
  const about = (m, p, s = [1, 1, 1], lift = 0) => { m.scale.set(...s); v.set(...p).multiply(m.scale).applyEuler(m.rotation); m.position.set(p[0] - C[0] - v.x, p[1] - C[1] - v.y + lift, p[2] - C[2] - v.z); };
  return { pivot: C, animate({ t, walk, hit, cast, pivot }) {
    const gel = find(pivot, SLIME), saint = find(pivot, DUCK), bung = find(pivot, PLUG), ring = find(pivot, SPLASH);
    if (!gel || !saint || !bung || !ring) return;
    if (gel.material.roughness !== .13) { gel.material.roughness = ring.material.roughness = .13; gel.material.metalness = 0; gel.material.side = ring.material.side = T.DoubleSide; gel.material.needsUpdate = ring.material.needsUpdate = true; }      // wet, and seen from behind too
    const beat = t % 7, dab = wave(3.9, 4.3, beat) * wave(5.3, 4.9, beat), dunk = Math.max(hit, cast * (.35 + .35 * Math.sin(t * 6)));
    const slosh = (Math.sin(t * 1.7) * 2.2 + Math.sin(t * 8.5) * walk * 4 + Math.sin(t * 21) * hit * 5) * D, puff = Math.sin(t * 2.6) * .014 + dunk * .07 + dab * .015;
    gel.rotation.set(0, 0, slosh); about(gel, C, [1 + puff * .5, 1 - puff * .6, 1 + puff * 1.6]);
    // the duck bobs and looks about; now and then it dabbles, tail up; on a blow it goes under
    saint.rotation.set((dab * (62 + Math.sin(t * 26) * 4) + Math.sin(t * 2.1) * 3) * D, (-20 + Math.sin(t * .62) * 40) * (1 - dab * .5) * D, slosh * -1.6 + Math.sin(t * 1.7 + .8) * 4 * D, 'YXZ');
    about(saint, SAINT, [1, 1, 1], Math.sin(t * 2.1) * .004 - dunk * .075 - dab * .012);
    const rip = Math.max(dunk, dab * (.6 + .15 * Math.sin(t * 14)));
    ring.visible = rip > .03; ring.rotation.set(0, t * .8, 0); about(ring, SAINT, [.55 + rip * .6, .2 + rip * (hit > 0 ? 1.5 : .8), .5 + rip * .5]);
    bung.rotation.set((Math.sin(t * 2.3) * 6 + Math.sin(t * 9) * walk * 14 - hit * 34) * D, 0, (Math.sin(t * 1.9 + 1) * 5 + 3 + hit * 30 + cast * 12 * Math.sin(t * 7)) * D); about(bung, HANG);
  } };
}

// The pool: level on top, a fat belly over the front of the lip, and drips that grow out of its edge. One sheet, across (i) and over (j).
// DRIPS: [angle from straight down, how long, how thick]. Five columns make one drip; below the edge of the apron (row 6) they close into a rope.
const DRIPS = [[-39, .034, .015], [-15, .1, .0225], [11, .03, .017], [35, .068, .019]], STEP = [-1, -.6, 0, .6, 1], END = 62;
const BELLY = [[.02, 0, 0], [.5, .001, 0], [.93, .003, 0], [1.06, -.009, 0], [1.13, .32, 0], [1.1, .68, 0], [.94, 1, 0]], ROPE = [[.3, .98, 0], [.68, .92, 0], [.92, 1.22, 0], [1, .92, .62], [1, 0, 1.0]];      // [out, down], then [fall, thickness, how far below that in thicknesses]
function pool(d, c, j) {
  const q = STEP[c], [a, len, r] = DRIPS[d], n = DRIPS.length - 1, lo = d ? (DRIPS[d - 1][0] + a) / 2 : -END, hi = d < n ? (a + DRIPS[d + 1][0]) / 2 : END;
  const th = (q < 0 ? a + (a - lo) * q : a + (hi - a) * q) * D, s = Math.sin(th) / Math.sin(END * D), rho = .172 - .022 * wave(.7, 1, Math.abs(s));
  const [out, down] = BELLY[Math.min(j, 6)], half = Math.sqrt(R * R - TOP * TOP) * .985, rim = .032 + .07 * Math.sqrt(Math.max(0, 1 - s * s * .92));
  if (j < 4) return [s * half * (j === 3 ? 1.03 : 1), TOP + down - (j === 3 ? .026 : j === 2 ? .014 : j === 1 ? .004 : 0) * s ** 4, -.022 + (rim + .022) * out];
  const X = Math.sin(th) * rho, Y = -Math.cos(th) * rho - .014 * (1 - q * q), x = (s * half * (1 - down) + X * down) * (1 + .3 * down * (1 - down)), y = TOP + (Y - TOP) * down, z = Math.max(j > 5 ? .066 : 0, rim * out + .004);
  if (j < 7) return [x, y, z];
  const [fall, fat, end] = ROPE[j - 7], w = q * 1.05 * r * fat, base = -Math.cos(a * D) * .172 - .012;
  return [Math.sin(a * D) * .172 + (Math.abs(q) === 1 ? w * .75 : w * 1.45), base - len * fall - r * end, .071 + r * fat * (Math.abs(q) === 1 ? -.75 : q ? .45 : .8)];
}
function slime(k, T, mix) {
  const jelly = (x, y, z, nx, ny, nz) => {
    const h = y - C[1], top = wave(.6, .95, ny), near = Math.hypot(x - SAINT[0], (z - SAINT[2]) * .95);
    const body = mix(mix('#046a8a', '#0dc49c', wave(-.1, -.158, h)), '#b9ffd0', wave(-.155, -.245, h));                       // deep in the middle, thin and bright at the drips
    const lit = mix(mix(body, '#3dedbd', wave(-.092, -.044, h) * .9), '#8dffd2', (1 - wave(.15, .7, Math.abs(nz))) * .5);      // light comes through the edges
    return mix(lit, mix('#06808c', '#6ff8cd', wave(.052, .105, near)), top);
  };
  const add = (g, o) => k.add(g, { glow: SLIME, part: 'motion', color: jelly, ...o });
  const rows = 11, P = [], ix = [], at = (d, c, j) => (d * 5 + c) * (rows + 1) + j;
  for (let d = 0; d < DRIPS.length; d++) for (let c = 0; c < 5; c++) for (let j = 0; j <= rows; j++) {
    const p = pool(d, c, j); P.push(p[0], p[1] + C[1], p[2]); if (j === rows) continue;
    if (c < 4) ix.push(at(d, c, j), at(d, c, j + 1), at(d, c + 1, j), at(d, c + 1, j), at(d, c, j + 1), at(d, c + 1, j + 1)); else if (j > 6) ix.push(at(d, 4, j), at(d, 4, j + 1), at(d, 0, j), at(d, 0, j), at(d, 4, j + 1), at(d, 0, j + 1));
  }
  const sheet = new T.BufferGeometry(); sheet.setAttribute('position', new T.Float32BufferAttribute(P, 3)); sheet.setIndex(ix); sheet.computeVertexNormals();
  const N = sheet.attributes.normal; for (let d = 1; d < DRIPS.length; d++) for (let j = 0; j < 7; j++) { const a = at(d - 1, 4, j), b = at(d, 0, j), v = new T.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }      // no seams
  add(sheet);
  add(k.turn([[0, -.118], [.015, -.112], [.017, -.1], [.0105, -.06], [.014, -.02], [.026, .01], [0, .03]], 5), { at: [.02, C[1] - .085, -.05], color: (x, y) => mix('#b4ffd8', '#0a9c9c', wave(C[1] - .2, C[1] - .1, y)) });      // and one through the grate
  // things it kept, half out of the jelly
  const on = (i, j, sink = 0) => { const d = Math.min(3, Math.floor(i / 4)), a = Math.min(3, Math.floor(i - d * 4)), b = Math.floor(j), u = i - d * 4 - a, w = j - b, f = c => (pool(d, a, b)[c] * (1 - u) + pool(d, a + 1, b)[c] * u) * (1 - w) + (pool(d, a, b + 1)[c] * (1 - u) + pool(d, a + 1, b + 1)[c] * u) * w; return [f(0), f(1) + C[1], f(2) - sink]; };
  const gold = (x, y, z, nx, ny) => mix('#c8601a', '#ffe680', .5 + ny * .5);
  let a = on(3.2, 5, -.001);
  add(k.ring(.026, .008, 11, 5), { at: a, rot: [-10, -30, 12], color: gold });
  add(k.gem(.017), { at: [a[0] - .008, a[1] + .034, a[2] + .001], rot: [0, 20, 12], color: (x, y, z, nx, ny) => ny > 0 ? '#ffffff' : '#ff86c4' });
  a = on(12.4, 4.7, -.006);      // the tooth
  const enamel = (x, y, z, nx, ny) => mix('#ffdc9c', '#ffffff', wave(a[1] - .036, a[1] - .004, y) + Math.max(0, ny) * .3), set = { at: a, rot: [-8, 24, -16], color: enamel };
  add(k.bend(k.ball(1, 8, 4), q => { q.y = q.y * .021 - (q.y > .5 ? .006 * (1 - Math.min(1, Math.abs(q.x) * 1.6)) : 0); q.x *= .026; q.z *= .017; }), set); for (const e of [1, -1]) add(k.rod(.003, .036, 4, .013).rotateZ(e * -.16).translate(e * .0135, -.022, 0), set);
  a = on(8, 4.75, -.006);      // the key
  const key = (g, dx, dy) => add(g.rotateZ(-62 * D).rotateX(22 * D), { at: a, color: gold });
  key(k.ring(.02, .0072, 8, 4).translate(0, .036, 0)); key(new T.BoxGeometry(.013, .06, .012).translate(0, -.008, 0)); key(new T.BoxGeometry(.022, .01, .011).translate(.013, -.032, 0)); key(new T.BoxGeometry(.018, .009, .011).translate(.011, -.015, 0));
  // bubbles and shine
  for (const [i, j, s] of [[5.6, 4.6, .0085], [10.6, 5.7, .0075], [1.2, 4.6, .006]]) add(k.ball(s, 5, 3), { at: on(i, j, s * .2), color: '#d5fff0' });
  for (const [a, b, r] of [[[4.6, 3.6], [7.4, 3.7], .0032], [[5.5, 6.6], [5.5, 8.7], .0036], [[13.5, 6.6], [13.5, 8.6], .0032]]) { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; add(k.tube([on(...a, -.001), on(...m, -.0015), on(...b, -.001)], u => r * Math.sin(u * 3.14) + .0003, 4, 3), { color: '#ffffff' }); }
  // the splash: a crown of slime round the duck
  k.add(k.bend(k.ring(.07, .011, 30, 3).rotateX(90 * D), q => { const s = (.5 + .5 * Math.cos(Math.atan2(q.z, q.x) * 5)) ** 1.2; if (q.y > .005) { q.y += .028 * s; const f = 1 + .26 * s; q.x *= f; q.z *= f; } }), { glow: SPLASH, part: 'motion', at: SAINT, color: (x, y) => mix('#0cae98', '#96ffd8', (y - SAINT[1]) * 20) });
}

function duck(k, T, mix) {
  const [X, Y, Z] = SAINT;
  const put = (g, at, color, o = {}) => k.add(g, { surface: 'rubber', glow: DUCK, part: 'motion', at: [X + at[0] * BIG, Y + at[1] * BIG, Z + at[2] * BIG], scale: BIG, color, ...o });
  const yellow = (x, y, z, nx, ny) => mix(mix('#ef8a10', '#ffd91c', wave(-.03, .035, y - Y) * .75 + ny * .25), '#fff79a', Math.max(0, ny) * .55);
  put(k.bend(k.ball(1, 12, 8), p => { const back = wave(-.1, -1, p.z); p.x *= .06 * (1 - .5 * back); p.y = p.y * .046 * (1 - .4 * back) + back * back * .042; p.z *= .07; }), [0, .012, -.006], yellow);
  put(k.ball(.0465, 10, 8), [0, .078, .022], (x, y, z, nx, ny) => mix(mix('#f59a12', '#ffdf22', wave(-.7, .1, ny)), '#fff9a8', Math.max(0, ny) * .6));
  for (const s of [1, -1]) {
    put(k.bend(k.ball(1, 7, 4), p => { p.y = p.y * .024 + Math.max(0, -p.z) ** 2 * .02; p.x *= .014; p.z *= .038; }), [s * .053, .02, -.012], (x, y, z, nx, ny) => mix('#f08c10', '#ffe64a', .5 + ny * .6), { rot: [0, s * 10, s * -12] });
    put(k.ball(1, 8, 5).scale(.0105, .0135, .008), [s * .0225, .091, .0565], '#1b1030', { rot: [0, s * 24, 0] });
    put(k.gem(.0046), [s * .0225 + .003, .0965, .0655], '#ffffff');
  }
  const bill = (w, h, l, y, z, up) => put(k.bend(k.ball(1, 8, 4), p => { const f = Math.max(0, p.z); p.x *= w * (1 + .18 * f); p.y = p.y * h + f * f * up; p.z *= l; }), [0, y, z], (x, yy, z, nx, ny) => mix('#d8400c', '#ff9a2a', .5 + ny * .7));
  bill(.0235, .0075, .029, .074, .064, .008); bill(.018, .006, .02, .0645, .06, -.002);
  // the halo is on a wire. Nobody mentions it
  put(k.ring(.034, .0066, 14, 4).rotateX(-78 * D), [0, .14, .012], (x, y, z, nx, ny) => mix('#ff9d0a', '#ffe95c', .5 + ny * .7));
  put(k.tube([[0, .108, -.012], [0, .128, -.028], [0, .137, -.022]], .0032, 3, 4), [0, 0, 0], '#ffe9a0');
}

function plug(k, mix) {
  const [X, Y, Z] = HANG, add = (g, o) => k.add(g, { surface: 'rubber', glow: PLUG, part: 'motion', ...o });
  add(k.ring(.016, .0058, 8, 3), { at: [X, Y - .006, Z], rot: [0, 90, 0], color: '#ffe9ae' });
  for (let i = 0; i < 6; i++) add(k.ball(.0105, 5, 3), { at: [X, Y - .032 - i * .0195, Z], color: (x, y, z, nx, ny) => mix('#6f86b4', '#ffffff', .5 + ny * .6) });
  add(k.ring(.013, .0055, 7, 3), { at: [X, Y - .158, Z], color: '#ffd56a' });
  add(k.turn([[0, -.05], [.032, -.05], [.04, -.02], [.051, -.015], [.049, -.003], [.014, .003], [0, .013]], 10), { at: [X, Y - .175, Z], color: (x, y, z) => mix(mix('#3a1030', '#d42a48', wave(-.05, -.012, y - Y + .175)), '#ff9a90', wave(-.012, .0, y - Y + .175) * .6) });
}

export default {
  id: 'sg_what_it_kept', name: 'What It Kept', base: 'relic', slot: 'off_hand', cls: 'mender',
  note: 'The duck forgives you. The slime is still thinking about it.',
  hold: { turn: 0, tilt: -15, grip: 'lute' }, sky: 'ocean',
  icon: K => {
    const { path, face, line, oval, star, repeat, group } = K, INK = '#140c1f', Y = '#ffdc1f';
    const ray = (deg, body) => group('translate(50 41) rotate(' + deg + ')', body), spike = path('M-5.5 -25 L0 -40 5.5 -25Z', 'brass', 2.4) + line('M-1.5 -28 L0 -35', '#fff3b8', 1.6);
    const spoon = path('M-2.4 -25V-33H2.4V-25Z', '#b9cdea', 2) + oval(0, -38, 5.4, 6.6, '#dfeefb', 2.4) + line('M-2 -35Q-3 -39 0 -42', '#ffffff', 1.8);
    const fork = path('M-2.4 -25V-31Q-6 -32 -6 -36V-43H-3V-36H-1.5V-43H1.5V-36H3V-43H6V-36Q6 -32 2.4 -31V-25Z', '#dfeefb', 2.2), brush = path('M0 -47H-7.5V-36H0Z', '#f4fbff', 2) + line('M-5 -44V-39 M-2.6 -44V-39', '#9cc4e8', 1.2) + path('M-2.8 -25 -2 -34V-48Q0 -50 3 -48V-34L2.8 -25Z', '#ff5c97', 2.2);
    const pipe = 'M49 68V87Q49 98 61.5 98Q74 98 74 87V85';
    return group('translate(4.5 6.5) scale(.885) rotate(-5 50 50)',
      // the trap
      line(pipe, INK, 14) + line(pipe, '#d5752a', 9) + line('M47.5 88Q48 97 58 98.6', '#ffc873', 2.4) + line('M66 99.6Q73 97 75.500 91', '#8f3a1a', 2.2) + path('M44.500 70H53.500V85H44.500Z', '#35c0a4', 2) + line('M45.500 78H52.500 M45.500 82H52.500', '#0b6b68', 2) +
      path('M41 85H57V91H41Z', 'brass', 2.4) + path('M66 82H82V88H66Z', 'brass', 2.4) + path('M68 82Q69 77 74 77Q79 77 80 82Z', '#4deec4', 2.2) + path('M40 61H60L57 70H43Z', 'brass', 2.4) +
      // the glory
      [-68, -22, 22, 68].map(d => ray(d, spike)).join('') + [-110, 110].map(d => ray(d, spike)).join('') + [-90, 0, 90].map(d => ray(d, spoon)).join('') + ray(-45, brush) + ray(45, fork) +
      // the frame and the lit grate
      oval(50, 41, 28.5, 28.5, 'brass', 3) + oval(50, 41, 26, 26, '#e8923a', 0) + line('M27 34Q31 20 46 16', '#fff0b4', 3) + line('M74 47Q75 36 69 28', '#3cc0a2', 3.4) +
      oval(50, 41, 20.5, 20.5, '#083a4a', 2.6) + repeat(8, i => group('translate(50 41) rotate(' + (i * 45 + 22.5) + ')', face('M-3 -8 -5.6 -18Q0 -20 5.6 -18L3 -8Z', '#49e6da'))) +
      // the saint
      path('M33 49Q30 41 33 36Q38 41 45 41L62 40Q70 46 66 55H36Q33 53 33 49Z', Y, 2.6) + face('M36 50Q45 57 65 51L64 56H37Z', '#f09a12') + path('M40 46Q47 43 54 47Q50 53 43 51Z', '#ffc414', 1.8) +
      oval(55, 33, 10.8, 10.6, Y, 2.6) + face('M46.5 31Q48 24.5 55 24.3Q51 27 50 31Z', '#fffbb0') + path('M62 34Q70 32 73 35.5Q68 39.5 61.5 38.5Z', '#ff7a1a', 2) + line('M64 36.4 70.5 35.8', '#a32a08', 1.3) +
      oval(58.6, 30.5, 2.5, 3.2, '#1b1030', 0) + oval(59.5, 29.4, 1, 1.1, '#ffffff', 0) + oval(51.6, 30.8, 1.7, 2.8, '#1b1030', 0) + oval(52.2, 29.8, .7, .9, '#ffffff', 0) +
      '<ellipse cx="54" cy="19" rx="10" ry="3.3" fill="none" stroke="' + INK + '" stroke-width="5.4"/><ellipse cx="54" cy="19" rx="10" ry="3.3" fill="none" stroke="#ffd83a" stroke-width="2.8"/>' + line('M46 17.6Q50 15.8 55 15.9', '#fffde0', 1.4) +
      // the pool and its drips
      path('M27 50Q38 46 50 50Q62 54 74 49Q78 56 74 63Q75 75 70 76Q65 76 66 68Q61 66 60 71Q57 75 54.500 70Q52 68 51 72Q51 84 46 84.500Q40 84 41 72Q39 66 36 69Q34 74 30.500 71Q28 66 28 61Q23 56 27 50Z', '#0fb59c', 2.8) +
      face('M29 55Q40 58 50 60Q62 62 73 56Q72 62 64 64Q50 67 36 64Q29 61 29 55Z', '#057a8c') + face('M28 51Q38 47.500 50 51.500Q62 55.500 73.500 50.500Q73 54 63 55.800Q54 56 46 53.600Q36 51.500 28.500 54Z', '#62f7cf') +
      line('M44.500 72V79', '#e4fff2', 2.4) + line('M69.500 67V72', '#e4fff2', 1.9) + line('M31 65V68', '#c4ffe4', 1.8) +
      // what else it kept
      oval(37, 61, 4.2, 4.6, 'none', 5) + '<ellipse cx="37" cy="61" rx="4.200" ry="4.600" fill="none" stroke="#ffd34d" stroke-width="2.600"/>' + path('M34.500 53.500H39.500L41 56 37 59 33 56Z', '#ffd0ee', 1.5) +
      group('translate(62 60.500) rotate(14)', path('M-4.500 -4Q-2 -5.500 0 -3.800Q2 -5.500 4.500 -4Q6 0 3.500 6.500Q1.500 5.500 0 2.500Q-1.500 5.500 -3.500 6.500Q-6 0 -4.500 -4Z', '#fffdf2', 1.7)) +
      // the plug
      line('M85 47Q88 55 87 64', INK, 4.6) + line('M85 47Q88 55 87 64', '#eaf3ff', 2.6).replace('/>', ' stroke-dasharray="2.600 1.500"/>') + path('M78 66Q87 63 96 66V70L93 71 91 79H83L81 71 78 70Z', '#e33a52', 2.6) + face('M79.500 66.800Q87 64.500 94.500 66.800V68Q87 66 79.500 68Z', '#ffa79c')) +
      star(14, 72, .85) + star(88, 15, .6);
  },
  build,
};
