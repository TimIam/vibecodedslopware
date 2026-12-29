// Calcium's Own Femur: the healthiest bone there has ever been, swung by the small end. It has grown arms to flex, it holds the
// belt, and it wears a splash of milk for a crown. The rest of the milk is strapped to the haft with a straw in it.
// Everything that moves is a morph on the motion meshes (set up on the first animate), so each hero's own femur flexes alone.
const wave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2, C = [0, .86, 0], PRONGS = 6;                       // middle of the double knuckle; points of the crown
const lean = y => -.155 * wave(.13, .52, y), reach = y => .085 * wave(.13, .52, y);      // the head stands off, clear of hat and helm
const FLASK = [-.074, 0, .066], LOW = -.60;                                  // the bottle: beside the haft, its foot at LOW

// ---- the bone, as a distance: torso and neck, and two knuckles melted into them
const PROFILE = [[.08, .030], [.16, .040], [.26, .047], [.38, .053], [.47, .062], [.57, .086], [.66, .074], [.71, .070], [.86, .09]];
const girth = y => { if (y <= PROFILE[0][0]) return PROFILE[0][1]; for (let i = 1; i < PROFILE.length; i++) if (y < PROFILE[i][0]) { const [a, r] = PROFILE[i - 1], [b, q] = PROFILE[i]; return r + (q - r) * wave(a, b, y); } return .09; };
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; };
const egg = (x, y, z, a, b, c) => (Math.hypot(x / a, y / b, z / c) - 1) * Math.min(a, b, c);
const upper = (x, y, z) => { const a = Math.abs(x) - .168, h = y - .900, u = a * .92 + h * .39, v = h * .92 - a * .39;      // knuckles splayed like the end of any good bone; the front between them stays flat
  return smin(Math.max(Math.hypot(x / 1.08, z) - girth(y), y - .86), smin(egg(u, v, z, .108, .146, .146), egg(x, y - .815, z, .150, .115, .118), .09), .07); };
const seg = (x, y, z, a, b, r) => { const d = [b[0] - a[0], b[1] - a[1]], t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2))); return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z) - r; };
const lower = (x, y, z) => smin(smin(seg(x, y, z, [0, 0], [0, -.72], .040 + .008 * wave(-.55, -.72, y)), seg(x, y, z, [0, -.73], [.05, -.81], .034), .04), smin(Math.hypot(x - .058, y + .835, z) - .066, egg(x + .036, y + .755, z, .046, .058, .05), .012), .03);

function build(kit) {
  const T = kit.THREE, mix = kit.mix, D = Math.PI / 180, V = (x, y, z) => new T.Vector3(x, y, z), tags = {}, count = {};
  // everything is drawn on a straight haft, then leaned; colours are asked on the straight one. tag: a name to move it by.
  const add = (geo, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, color, tag, ...o }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), s = Array.isArray(scale) ? scale : [scale, scale, scale]; if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new T.Matrix4().compose(V(...at), new T.Quaternion().setFromEuler(new T.Euler(rot[0] * D, rot[1] * D, rot[2] * D)), V(...s)));
    const p = g.attributes.position, was = p.array.slice(); for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + lean(y)); p.setZ(i, p.getZ(i) + reach(y)); }
    if (o.part) { const key = o.surface, from = count[key] || 0; count[key] = from + p.count; (tags[key] ||= []).push({ tag, from, n: p.count, was }); }
    kit.add(g, { ...o, color: typeof color === 'function' ? (x, y, z, ...n) => color(x - lean(y), y, z - reach(y), ...n) : color });
  };
  // a sheet from f(i 0..n, j 0..m) -> [x, y, z] or [x, y, z, nx, ny, nz]
  const sheet = (n, m, f, joined = false) => {
    const p = [], q = [], ix = [], off = (a, b) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]) > 1e-5;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const v = f(i, j); p.push(v[0], v[1], v[2]); if (v.length > 3) q.push(v[3], v[4], v[5]); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; if (off(a, a + 1) && off(a, b)) ix.push(a, a + 1, b); if (off(b, b + 1) && off(a + 1, b + 1)) ix.push(b, a + 1, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    if (q.length) { g.setAttribute('normal', new T.Float32BufferAttribute(q, 3)); return g; }
    g.computeVertexNormals();
    if (joined) { const N = g.attributes.normal; for (let j = 0; j <= m; j++) { const e = n * (m + 1) + j, v = V(N.getX(j) + N.getX(e), N.getY(j) + N.getY(e), N.getZ(j) + N.getZ(e)).normalize(); N.setXYZ(j, v.x, v.y, v.z); N.setXYZ(e, v.x, v.y, v.z); } }
    return g;
  };
  // from far out along (azimuth, elevation) back towards o until it meets the bone: the point, lifted, and its normal
  const meet = (sd, o, az, el, lift = 0) => {
    const d = [Math.cos(az * D) * Math.cos(el * D), Math.sin(el * D), Math.sin(az * D) * Math.cos(el * D)]; let t = .45, p;
    for (let i = 0; i < 90; i++) { p = d.map((v, c) => o[c] + v * t); const e = sd(...p); if (e < 1e-4) break; t -= Math.max(e * .75, 1e-4); if (t < 0) { t = 0; break; } }
    const e = .002, n = [0, 1, 2].map(c => { const a = [...p], b = [...p]; a[c] += e; b[c] -= e; return sd(...a) - sd(...b); }), l = Math.hypot(...n) || 1;
    return [...p.map((v, c) => v + n[c] / l * lift), ...n.map(v => v / l)];
  };

  const BONE = { surface: 'bone', part: 'motion' }, GOLD = { surface: 'gold', part: 'motion' }, MILK = { surface: 'wax', part: 'motion', glow: .12 }, HIDE = { surface: 'leather' };
  const ivory = (x, y, z, nx, ny, nz) => {
    const t = ny * .55 + Math.abs(nz) * .5 - nx * .28;
    let c = mix(mix('#3348cc', '#8f9ff2', wave(-.85, -.25, t)), '#f8e0a6', wave(-.36, .12, t)).lerp(new T.Color('#fff8e8'), wave(.1, .5, t));
    c = c.lerp(new T.Color('#4a5cd0'), .4 * wave(.22, .17, Math.abs(x)) * wave(.66, .72, y) * wave(.83, .76, y) + .3 * wave(.53, .47, y) * wave(.36, .4, y));      // shade under the head and behind the belt
    return c.lerp(new T.Color('#ffffff'), wave(.62, .8, t));
  };

  // ---- the bone itself
  { const rows = [[.11], [.17], [.24], [.32], [.40], [.47], [.55], [.63], [.69], [.73]].map(([y]) => [y, 0]).concat([-52, -36, -20, -4, 12, 28, 46, 66, 90].map(e => [C[1], e]));
    add(sheet(16, rows.length - 1, (i, j) => { const [y, e] = rows[j]; return meet(upper, [0, y, 0], i * 22.5, e); }), { ...BONE, color: ivory }); }
  { const rows = [[-.79, -90], [-.79, -62], [-.79, -38], [-.79, -14], [-.79, 10], [-.79, 34], [-.70, 0], [-.63, 0], [-.45, 0], [-.27, 0], [-.11, 0]];
    add(sheet(9, rows.length - 1, (i, j) => { const [y, e] = rows[j]; return meet(lower, [.012 * wave(-.7, -.79, y), y, 0], i * 40, e); }), { ...BONE, color: ivory }); }

  // ---- arms, flexed: a path in the plane of the head, a biceps on the inside of it
  const ARM = new T.CatmullRomCurve3([[.03, .555, 0], [.10, .580, .004], [.19, .572, .014], [.278, .556, .026], [.312, .604, .036], [.308, .668, .044], [.296, .712, .048]].map(p => V(...p)));
  const limb = u => .038 + .010 * Math.exp(-(((u - .12) / .105) ** 2)) - .008 * Math.exp(-(((u - .62) / .10) ** 2)) + .008 * Math.exp(-(((u - .74) / .1) ** 2)) - .004 * wave(.8, 1, u), biceps = u => Math.exp(-(((u - .36) / .105) ** 2));
  const arm = (u, a) => { const t = ARM.getTangentAt(u), f = V(0, 0, 1), inn = V().crossVectors(f, t).normalize(), c = Math.cos(a), s = Math.sin(a), r = limb(u) + (biceps(u) * .062 * Math.max(0, c) ** 1.2 + biceps(u) * .012 * Math.max(0, -c)); return ARM.getPointAt(u).addScaledVector(inn, c * r).addScaledVector(f, s * r); };
  const AT = [0, .15, .245, .33, .415, .50, .59, .69, 1];
  for (const s of [1, -1]) {
    add(sheet(8, AT.length - 1, (i, j) => { const p = arm(AT[j], -i / 8 * TAU * s); return [p.x * s, p.y, p.z]; }, true), { ...BONE, tag: 'arm', color: ivory });
    for (const [x, y, z, r] of [[.266, .738, .050, .048], [.331, .742, .052, .048]]) add(k3(r), { ...BONE, tag: 'arm', at: [x * s, y, z], color: ivory });
    const t = ARM.getTangentAt(.87), at = ARM.getPointAt(.87); add(kit.turn([[.036, -.028], [.052, -.022], [.047, 0], [.052, .022], [.036, .028]], 9), { ...GOLD, tag: 'arm', at: [at.x * s, at.y, at.z], rot: [Math.atan2(t.z, t.y) / D, 0, Math.atan2(-t.x * s, t.y) / D], color: gilt });
  }
  function k3(r) { return kit.ball(r, 7, 4); }
  function gilt(x, y, z, nx, ny, nz) { return mix(mix('#8a3c10', '#ffb52e', wave(-1, .1, ny * .7 + Math.abs(nz) * .5)), '#fff7b8', wave(.35, 1, ny * .75 + Math.abs(nz) * .35)); }

  // ---- old cracks, run full of gold
  const crack = pts => add(sheet(2, pts.length - 1, (i, j) => { const [az, el, w, y] = pts[j]; return meet(upper, [0, y ?? C[1], 0], az - (i - 1) * w, el, i === 1 ? .006 : -.002).slice(0, 3); }), { ...MILK, color: (x, y, z, nx, ny) => mix('#f59a0a', '#ffe67a', ny * .6 + .5) });
  crack([[138, 20, .5], [149, 9, 3.2], [137, -2, 3.6], [149, -14, 3.6], [139, -26, 3], [148, -38, .5]]); crack([[137, -2, .4], [126, 3, 2.8], [115, -7, .3]]);
  crack([[318, 22, .5], [306, 8, 3.4], [320, -6, 3.6], [308, -20, 3], [318, -34, .5]]);
  crack([[70, 0, 1, .36], [96, 0, 7, .33], [76, 0, 8, .295], [104, 0, 8, .26], [84, 0, 7, .225], [100, 0, 1, .19]]);

  // ---- the milk: poured over the knuckles, thrown up into a crown
  const white = (x, y, z, nx, ny) => mix(mix('#4f8df0', '#c4e0ff', wave(-.6, .1, ny)), '#ffffff', wave(0, .5, ny));
  const edge = az => 40 - 34 * Math.pow(.5 + .5 * Math.cos((az * 4 + 40 + 30 * Math.sin(az * D)) * D), 1.6) * (.72 + .28 * Math.sin(az * 2.4 * D + .6));
  add(sheet(30, 3, (i, j) => { const az = i * 12 + 6, e = edge(az % 360); return meet(upper, C, az, [e - 3, e + 4, (e + 70) / 2, 78][j], [-.008, .024, .022, .014][j]).slice(0, 3); }, true), { ...MILK, color: white });
  const crown = (i, j) => {
    const f = i % 5, a = (Math.floor(i / 5) + [0, .13, .22, .41, .63][f]) / PRONGS * TAU, h = .062 + .118 * [1, 1, .34, 0, .34][f], [v, thick] = [[-1, 0], [.42, .018], [1, .007], [.42, -.012], [-.3, -.014]][j];
    const y = 1.03 + (v < 0 ? .11 : h) * v, r = .118 + .32 * (y - 1.03) + (y > 1.03 ? 1.2 : 0) * (y - 1.03) ** 2 + thick; return [Math.cos(a) * r * 1.06, y, Math.sin(a) * r * .98];
  };
  add(sheet(PRONGS * 5, 4, crown, true), { ...MILK, tag: 'crown', color: (x, y, z, nx, ny, nz) => { const out = (nx * x + nz * z) > 0; return mix(out ? '#7db4ff' : '#3f7cf0', '#ffffff', wave(1.03, out ? 1.13 : 1.20, y)); } });
  for (let i = 0; i < PRONGS; i++) { const [x, y, z] = [0, 1, 2].map(c => (crown(i * 5, 2)[c] + crown(i * 5 + 1, 2)[c]) / 2); add(kit.ball(.031, 6, 4), { ...MILK, tag: 'bead', at: [x * 1.03, y + .012, z * 1.03], color: white }); }
  add(kit.turn([[.05, .98], [.017, 1.08], [.019, 1.135], [.036, 1.17], [.026, 1.205], [0, 1.216]], 6), { ...MILK, tag: 'jet', color: white });
  // the circlet it stands in
  add(kit.turn([[.118, 1.010], [.146, 1.012], [.142, 1.036], [.158, 1.066], [.130, 1.066]], 14), { ...GOLD, scale: [1.05, 1, .97], color: gilt });
  const jewel = (x, y, z, nx, ny, nz) => mix('#0b2fb0', '#5fc8ff', ny * .7 + .4);
  for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * TAU; add(kit.gem(.034), { ...HIDE, at: [Math.cos(a) * .148, 1.037, Math.sin(a) * .137], rot: [0, -a / D, 0], scale: [.7, .95, 1.1], color: jewel }); }

  // ---- the belt: royal blue, gold at the edges, a plate before and behind
  const W = .425, royal = (x, y, z, nx, ny) => mix('#0a1f86', '#2f74ff', wave(W - .05, W + .05, y) * .8 + ny * .3);
  add(kit.turn([[.060, W - .052], [.074, W - .050], [.078, W + .050], [.060, W + .052]], 12), { ...HIDE, color: royal });
  for (const y of [W - .047, W + .047]) add(kit.turn([[.066, -.012], [.086, 0], [.066, .012]], 12), { ...GOLD, at: [0, y, 0], color: gilt });
  for (const f of [1, -1]) {
    const o = { at: [0, W, f * .088], rot: [0, f > 0 ? 0 : 180, 0] }, curl = (g, m = 2.2) => kit.bend(g, v => { v.z -= m * v.x * v.x; });
    add(curl(kit.plate([[-.145, 0], [-.120, .046], [-.076, .066], [-.046, .108], [0, .090], [.046, .108], [.076, .066], [.120, .046], [.145, 0], [.120, -.046], [.068, -.070], [0, -.108], [-.068, -.070], [-.120, -.046]].reverse(), .026, .007)), { ...GOLD, ...o, color: gilt });
    add(kit.turn([[.062, -.004], [.058, .012], [.047, .006], [0, .006]], 12), { ...GOLD, at: [0, W, f * .098], rot: [f * 90, 0, 0], color: (x, y, z) => Math.hypot(x, y - W) < .049 ? '#1746e8' : mix('#ffcf4a', '#fffbd0', (y - W) * 9 + .5) });
    add(kit.turn([[0, -.036], [.022, -.028], [.029, -.010], [.012, .022], [0, .044]], 7), { ...MILK, at: [0, W, f * .106], scale: [1, 1, .6], color: (x, y, z, nx, ny) => mix('#7fc0ff', '#ffffff', wave(-.5, .4, ny - nx * .5)) });
    for (const s of [1, -1]) add(kit.turn([[.030, 0], [.026, .010], [0, .013]], 8), { ...GOLD, at: [s * .079, W, f * .030], rot: [f * 90, s * 68 * f, 0], color: gilt });
  }

  // ---- the grip, and the dumbbell collars that keep it
  add(kit.turn([[.028, -.135], [.0265, -.095], [.0235, -.088], [.0265, -.035], [.0235, -.028], [.0265, .025], [.0235, .032], [.0265, .085], [.0235, .092], [.028, .135]], 7), { ...HIDE, color: (x, y, z) => mix('#0c1440', '#3f5cc0', .5 + .5 * Math.sin(y * 160 + Math.atan2(z, x))) });
  for (const y of [.158, -.158, -.665]) { const r = y < -.5 ? .060 : .064; add(kit.turn([[.030, -.026], [.042, -.024], [r, -.012], [r, .012], [.042, .024], [.030, .026]], 9), { ...GOLD, at: [0, y, 0], color: gilt }); }

  // ---- the bottle, strapped on
  const F = (r, y) => [r, LOW + y], g0 = { at: [FLASK[0], 0, FLASK[2]] };
  add(kit.turn([F(0, .012), F(.052, .014), F(.056, .10), F(.054, .165), F(.0, .172)], 11), { ...MILK, ...g0, tag: 'pour', color: (x, y, z, nx, ny) => mix('#9cc4f8', '#ffffff', wave(LOW, LOW + .11, y) + Math.max(0, ny)) });
  add(kit.turn([F(.0, 0), F(.058, 0), F(.066, .014), F(.066, .17), F(.057, .20), F(.033, .235), F(.031, .27)], 11), { surface: 'glass', part: 'motion', ...g0, color: (x, y, z, nx, ny) => mix('#8fd0ff', '#ffffff', wave(.0, .8, -nx * .6 + ny * .7)) });
  add(kit.turn([F(.043, .262), F(.047, .268), F(.046, .286), F(.034, .300), F(.0, .302)], 9), { ...HIDE, ...g0, color: (x, y, z, nx, ny) => mix('#0c2aa8', '#4f9aff', ny * .6 + .4) });
  add(kit.tube([[0, .27, 0], [0, .34, 0], [-.004, .385, .002], [-.03, .412, .018], [-.075, .425, .045]].map(([x, y, z]) => [FLASK[0] + x, LOW + y, FLASK[2] + z]), .0135, 8, 5), { ...BONE, color: (x, y, z) => Math.sin((y - (x + z) * .5) * 150) > 0 ? '#ffffff' : '#1f5cf0' });
  for (const y of [.052, .148]) add(sheet(12, 3, (i, j) => { const a = i * 30 * D, n = [Math.cos(a), Math.sin(a)], b = n[0] * FLASK[0] + n[1] * FLASK[2] + .069 > .034, r = (b ? .069 : .034) + [0, .008, .008, 0][j]; return [(b ? FLASK[0] : 0) + n[0] * r, LOW + y + [-.017, -.014, .014, .017][j], (b ? FLASK[2] : 0) + n[1] * r]; }, true), { ...HIDE, color: (x, yy) => mix('#0c1b70', '#3d74f4', (yy - LOW - y) * 30 + .5) });

  // ---- how it moves: offsets for every vertex of a motion mesh, by the name of the part it belongs to
  const bend = (x, y, z) => {                       // one good pump: the biceps rises, the forearm comes in
    const s = Math.sign(x) || 1, p = V(Math.abs(x), y, z); let u = 0, m = 9; for (let i = 0; i <= 30; i++) { const d = ARM.getPointAt(i / 30).distanceToSquared(p); if (d < m) { m = d; u = i / 30; } }
    const q = ARM.getPointAt(u), t = ARM.getTangentAt(u), inn = V().crossVectors(V(0, 0, 1), t).normalize(), o = p.clone().sub(q), c = Math.max(0, o.dot(inn) / (o.length() || 1)), out = V();
    out.addScaledVector(inn, biceps(u) * .034 * c); const w = wave(.48, .62, u), a = .30 * w, e = [.292, .568], dx = p.x - e[0], dy = p.y - e[1];
    out.x += dx * Math.cos(a) - dy * Math.sin(a) - dx; out.y += dx * Math.sin(a) + dy * Math.cos(a) - dy + .012 * wave(.1, .4, u); out.z += .03 * w; return [out.x * s, out.y, out.z];
  };
  const high = y => Math.max(0, y - 1.10) / .12, ring = (x, z, r) => { const l = Math.hypot(x, z) || 1; return [x / l * r, z / l * r]; };
  const ripple = f => (tag, x, y, z) => { if (tag !== 'crown' && tag !== 'bead') return [0, 0, 0]; const w = high(y) * f(Math.atan2(z, x) * 2), [a, b] = ring(x, z, .012 * w); return [a, .034 * w, b]; };
  const slosh = axis => (tag, x, y, z) => tag === 'pour' && y > LOW + .12 ? [0, (axis ? z - FLASK[2] : x - FLASK[0]) * .55, 0] : [0, 0, 0];
  const MOVES = {
    bone: [(tag, x, y, z) => tag === 'arm' ? bend(x, y, z) : [0, 0, 0]], gold: [(tag, x, y, z) => tag === 'arm' ? bend(x, y, z) : [0, 0, 0]],
    wax: [ripple(Math.cos), ripple(Math.sin), slosh(0), slosh(1),
      (tag, x, y, z) => { if (tag === 'jet') return [0, wave(1.02, 1.16, y) * .20, 0]; if (tag !== 'crown' && tag !== 'bead') return [0, 0, 0]; const w = high(y) * (tag === 'bead' ? 1.9 : 1), [a, b] = ring(x, z, .075 * w); return [a, .085 * w, b]; },
      (tag, x, y, z) => tag === 'jet' ? [0, wave(1.02, 1.16, y) * .022, 0] : [0, 0, 0]],
  };
  const ready = mesh => {
    const name = mesh.material.name.replace('srfw_', ''), g = mesh.geometry;
    if (name === 'glass') { mesh.material.transparent = true; mesh.material.opacity = .42; mesh.material.depthWrite = false; mesh.castShadow = false; mesh.renderOrder = 1; return; }
    const moves = MOVES[name]; if (!moves) return;
    if (!g.morphAttributes.position) { g.computeBoundingBox(); g.computeBoundingSphere(); g.boundingSphere.radius += .3; g.morphTargetsRelative = true; g.morphAttributes.position = moves.map(f => { const a = new Float32Array(g.attributes.position.count * 3); for (const { tag, from, n, was } of tags[name]) if (tag) for (let i = 0; i < n; i++) a.set(f(tag, was[i * 3], was[i * 3 + 1], was[i * 3 + 2]), (from + i) * 3); return new T.BufferAttribute(a, 3); }); }
    mesh.updateMorphTargets(); mesh.userData.moves = name;
  };
  return { pivot: [0, 0, 0], animate({ t, walk, power, pivot }) {
    if (!pivot.userData.ready) { pivot.userData.ready = true; pivot.children.forEach(ready); }
    const c = t % 5.2, show = (wave(0, .25, c) * wave(.75, .5, c) + wave(.8, 1.05, c) * wave(1.9, 1.4, c)) * .8 * (1 - power), flex = Math.max(show, Math.min(1, power * 1.3)) + .06 * Math.sin(t * 2.1);
    const calm = 1 - power * .7, lap = 1 + walk * 1.2 + power * 1.5;
    for (const m of pivot.children) { const v = m.morphTargetInfluences; if (!v) continue;
      if (m.userData.moves === 'wax') { v[0] = Math.cos(t * 2.6) * calm; v[1] = Math.sin(t * 2.6) * calm; v[2] = Math.sin(t * 3.1) * .42 * lap; v[3] = Math.cos(t * 2.3 + 1) * .34 * lap; v[4] = power + show * .16; v[5] = Math.sin(t * 2.6 + 1) * calm; }
      else v[0] = flex;
    }
  } };
}

export default {
  id: 'sg_calcium_femur', name: "Calcium's Own Femur", base: 'great_weapon', slot: 'main_hand', cls: 'butcher',
  note: 'He drank his milk. It shows.',
  hold: { turn: -22, tilt: 3 }, sky: 'ocean',
  icon: K => {
    const { path, face, line, oval, group, repeat, mirror, star } = K, cream = '#fff0c4', shade = '#8f9ff0', gold = '#ffc02e';
    const bead = (x, y, r = 4.4) => oval(x, y, r, r, '#ffffff', 2.2) + oval(x + r * .25, y + r * .35, r * .5, r * .4, '#9fcdff', 0);
    const armR = path('M54 57Q58 54 61 50Q67 44 73 51L76 55Q77.500 53 77.500 47H89V56Q89 69 77 69Q66 69 54 67Z', cream, 2.8) + face('M55 63Q66 65.500 77 65Q86 64 87.500 55V57Q87.500 67.500 77 67.500Q66 67.500 55.500 65.500Z', shade) + face('M61 53Q66 47.500 71 52Q66 51 61 55Z', '#ffffff') +
      oval(78.500, 38.500, 6.2, 6.2, cream, 2.6) + oval(88, 38.500, 6.2, 6.2, cream, 2.6) + oval(77.500, 37, 2.6, 2.2, '#ffffff', 0) + oval(87, 37, 2.6, 2.2, '#ffffff', 0) + path('M75.500 43.500H91V50H75.500Z', 'gold', 2.2);
    return group('translate(8 13) scale(.83) rotate(9 50 50)',
      // the bottle, then the haft it is strapped to
      line('M31 79 31 68 24 63', K.ink, 6.4) + line('M31 79 31 68 24 63', '#ffffff', 3.6) + line('M31 77V74.500M31 70.500 30 67.500M27.500 65.600 25.500 64.200', '#2a6cf5', 3.6) +
      path('M27 78H36V82Q42 85 42 91V108H21V91Q21 85 27 82Z', '#a9dcff', 2.8) + face('M22.600 91H40.400V108H22.600Z', '#ffffff') + face('M22.600 91Q27 88.500 31.500 91Q36 93.500 40.400 90.500V93.500Q36 96 31.500 93.500Q27 91 22.600 93.500Z', '#9fcdff') + path('M25.500 74.500H37.500V80H25.500Z', '#2a5cf0', 2.2) +
      path('M44 70H56V108H44Z', cream, 2.8) + face('M52 72H54.600V108H52Z', shade) + path('M43.500 90H56.500V108H43.500Z', '#2a47b0', 2.4) + line('M45 97 55 93M45 103 55 99', '#0c1650', 2) + path('M40 84H60V91H40Z', 'gold', 2.4) +
      group('translate(0 3)', mirror(armR)) +
      // the double knuckle
      group('translate(0 -4)', path('M41 72Q43 59 37 54Q21 51 22 36Q24 23 36 23Q45 23 50 30Q55 23 64 23Q76 23 78 36Q79 51 63 54Q57 59 59 72Z', cream, 3.2) + face('M24 40Q27 48 38 49Q46 51 50 51Q62 50 68 47Q74 44 76.300 38Q76 49 63 52.300Q55.500 57 57 70H53.500Q54 58 50 56Q41 55 37 52Q25 49 24 40Z', shade) + face('M27 41Q26 33 30 29Q28 37 33 44Q29 44 27 41Z', '#ffffff') +
      line('M60 33 66 38 61 42 68 47', '#a8570c', 4.2) + line('M60 33 66 38 61 42 68 47', '#ffc83a', 2.4) +
      // milk over the top, then the crown of it
      path('M22.500 33Q25 22 36 21.500H64Q76 23 77.500 34Q74 38 71 32Q67 27 63 31Q59 36 56 32Q50 28 45 33Q43 45 38.500 44Q34.500 43 35.500 34Q31 28 28 34Q25 39 22.500 33Z', '#ffffff', 2.2) + face('M36.800 38Q37 42 39 42.500Q42 42 43.600 32Q41 38 36.800 38ZM60 32.500Q66 25 72 31.500Q74 35 76 33Q74 27 68 26Z', '#9fcdff') +
      path('M33 23 24 7Q35 9 38.500 14L42 -1Q50 4 50 12Q50 4 58 -1L61.500 14Q65 9 76 7L67 23Z', '#ffffff', 2.8) + face('M35 21 30 12Q38 13 40 19L44.500 5Q49 9 50 19Q48 21 44 21ZM60 21 63 15Q67 12 71 10L65 21Z', '#9fcdff') +
      bead(24, 6) + bead(42, -1.500) + bead(58, -1.500) + bead(76, 6) +
      path('M30.500 18.500Q50 26 69.500 18.500L68 26.500Q50 33.500 32 26.500Z', 'gold', 2.4) + path('M50 20.500 55 26 50 31.500 45 26Z', '#2f8cff', 1.8) + face('M50 22 53 25.500H47Z', '#bfe6ff') + oval(38, 25, 1.8, 1.8, '#2f8cff', 1) + oval(62, 25, 1.8, 1.8, '#2f8cff', 1)) +
      // the belt
      path('M38 67H62V80H38Z', '#2456ee', 2.6) + path('M50 61 56 65.500H64L69 73.500 64 81.500H56L50 87 44 81.500H36L31 73.500 36 65.500H44Z', 'gold', 2.8) + oval(50, 74, 8.2, 8.2, '#1c47da', 2) + path('M50 67.500Q55.500 74 54.600 76.500Q53.500 80 50 80Q46.500 80 45.400 76.500Q44.500 74 50 67.500Z', '#ffffff', 1.2)) +
      star(13, 20, .8) + star(84, 84, .95);
  },
  build,
};
