// The trees. Each builder fills { wood?: Geo, leaf?: Geo } for one level of detail (lo = far away). Owner: flora.
import * as THREE from 'three';
import { Geo, V, C, shade, mixc, tube, card, cell4, lobePoints, grow, chains, rng, clamp, lerp, smooth, TAU } from './floraGeo.js';

const X = V(), Y = V(), Z = V(), P = V(), N = V();
const swayOf = H => y => 0.028 * H * Math.pow(clamp(y / H, 0, 1.3), 2);
const flare = (y, a, k = 0.7, ph = 0, h = 0.22) => 1 + k * Math.exp(-Math.max(0, y) / h) * (0.62 + 0.38 * Math.sin(a * 5 + ph));

/* ---------- coconut palm ---------- */
const PALM = { young: C('#9db35a'), mid: C('#6d8a3a'), deep: C('#4f7030'), old: C('#a79a48'), dead: C('#9a7a4e'), rib: C('#a8aa58'), ribOld: C('#8a6a42'), fibre: C('#6e5436') };
function frond(G, o, r0, lo) { const r = rng(r0() * 1e9); // o: base, az, el, L, droop, age 0..1 (>1 dead), sway, ph
  const n = lo ? 5 : 11, pts = [], fw = V(Math.cos(o.az), 0, Math.sin(o.az)), side = V(-fw.z, 0, fw.x), curl = (r() - 0.5) * 0.5, dead = o.age > 1;
  const p = o.base.clone(); let e = o.el;
  for (let i = 0; i <= n; i++) { pts.push({ p: p.clone(), d: V().addScaledVector(fw, Math.cos(e)).addScaledVector(side, curl * i / n * Math.cos(e)).setY(Math.sin(e)).normalize() }); e = o.el - o.droop * Math.pow((i + 1) / n, 1.25); p.addScaledVector(pts[i].d, o.L / n); }
  const rib = dead ? PALM.ribOld : mixc(PALM.rib, PALM.ribOld, o.age * 0.5), w = t => [o.sway, 0.015 + 0.17 * t * t * (o.L / 3), o.ph + t * 1.6, 1];
  tube(G, pts.map((q, i) => ({ p: q.p, r: lerp(0.036, 0.005, Math.pow(i / n, 0.6)) * (i ? 1 : 1.7) })), { sides: lo ? 3 : 4, col: t => shade(mixc(rib, PALM.fibre, Math.max(0, 1 - t * 9) * 0.8), 0.55 + 0.5 * smooth(0, 0.25, t)), win: w });
  const m = lo ? 16 : 40, tone = dead ? PALM.dead : o.age < 0.2 ? mixc(PALM.young, PALM.mid, o.age * 5) : mixc(PALM.mid, o.age > 0.88 ? PALM.old : PALM.deep, o.age > 0.88 ? 0.55 : (o.age - 0.2) * 1.2);
  const dir = V(), wd = V(), nn = V(), q = V(), up = V(), rt = V(), bend = V();
  const twist = (r() - 0.5) * 0.7;
  for (let k = 0; k < m; k++) for (const s of [-1, 1]) {
    if (r() < (dead ? 0.3 : 0.035)) continue;
    const t = 0.13 + 0.865 * (k + 0.3 * r()) / m, f = t * n, i = Math.min(n - 1, f | 0), u = f - i, d = N.copy(pts[i].d).lerp(pts[i + 1].d, u).normalize();
    rt.crossVectors(d, V(0, 1, 0)); if (rt.lengthSq() < 0.01) rt.copy(side); rt.normalize(); up.crossVectors(rt, d).normalize();
    const tw = twist * t, ct = Math.cos(tw), st = Math.sin(tw); bend.copy(rt).multiplyScalar(ct).addScaledVector(up, st); up.multiplyScalar(ct).addScaledVector(rt, -st); rt.copy(bend);
    P.copy(pts[i].p).lerp(pts[i + 1].p, u);
    const len = o.L * 0.29 * Math.pow(Math.sin(Math.PI * clamp(0.16 + t * 0.8)), 0.75) * (0.86 + r() * 0.24) * (dead ? 0.8 : 1), a = lerp(0.42, 1.2, t * t) + (r() - 0.5) * 0.14, rise = lerp(0.42, 0.12, o.age) + (r() - 0.5) * 0.22;
    dir.copy(rt).multiplyScalar(s * Math.cos(a)).addScaledVector(d, Math.sin(a)).addScaledVector(up, rise).normalize();
    wd.crossVectors(dir, up).normalize().multiplyScalar(s); nn.crossVectors(wd, dir).normalize(); if (nn.dot(up) < 0) { nn.negate(); }
    const W = (lo ? 0.094 : 0.047) * (o.L / 3) * (0.85 + r() * 0.3) * (dead ? 0.6 : 1), fall = (dead ? 1.1 : lerp(0.28, 0.85, o.age)) * (0.75 + r() * 0.5);
    const c = shade(tone, (0.78 + r() * 0.36) * lerp(0.62, 1, smooth(0.05, 0.4, t))), tipc = r() < 0.35 ? mixc(c, PALM.dead, 0.75) : mixc(c, PALM.young, 0.25), wp = o.ph + t * 1.6, b0 = 0.015 + 0.17 * t * t * (o.L / 3), first = G.count;
    const rows = lo ? [[0, 0.7], [0.55, 1], [1, 0]] : [[0, 0.45], [0.3, 1], [0.68, 0.8], [1, 0]];
    for (const [v, ww] of rows) {
      q.copy(P).addScaledVector(dir, len * v); q.y -= fall * len * v * v * 0.8; 
      bend.copy(nn).addScaledVector(dir, fall * v * 0.9).normalize();
      const w4 = [o.sway, b0 + 0.05 * v * v, wp + v * 0.5, 0], cc = v > 0.6 ? mixc(c, tipc, (v - 0.6) * 2.2) : c;
      if (ww) { G.v(X.copy(q).addScaledVector(wd, -W / 2 * ww), bend, 0, v, cc, w4); G.v(X.copy(q).addScaledVector(wd, W / 2 * ww), bend, 1, v, cc, w4); } else G.v(q, bend, 0.5, v, tipc, w4);
    }
    // front face is the upper side
    X.copy(wd).cross(dir); const flip = X.dot(nn) < 0, T3 = (a, b, c) => flip ? G.tri(a, c, b) : G.tri(a, b, c);
    if (lo) { T3(first, first + 1, first + 3); T3(first, first + 3, first + 2); T3(first + 2, first + 3, first + 4); }
    else { for (const j of [0, 2]) { T3(first + j, first + j + 1, first + j + 3); T3(first + j, first + j + 3, first + j + 2); } T3(first + 4, first + 5, first + 6); }
  }
}
export function palm({ height: H, lean, seed }, lo) {
  const r = rng(seed * 31 + 7), wood = new Geo(), leaf = new Geo(), off = lean * H * 0.55, wob = (r() - 0.5) * 0.35, n = lo ? 10 : 30, sway = swayOf(H), pts = [];
  const R = 0.085 + H * 0.0075, ph = r() * 9;
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push({ p: V(off * Math.sin(t * 1.35) / Math.sin(1.35) * Math.pow(t, 0.35), H * t - (i ? 0 : 0.35), wob * Math.sin(t * 2.6)), r: R * lerp(1.22, 0.78, Math.pow(t, 0.7)) * (1 + 0.035 * Math.sin(i * 2.4)) }); }
  tube(wood, pts, { sides: lo ? 6 : 11, uMul: 1.4, vMul: 0.8, cap: true, bump: (t, a, p) => flare(p.y, a, 0.75, ph, 0.28) * (1 + 0.03 * Math.sin(a * 3 + t * 9)),
    col: (t, a, p) => shade([1, 0.97, 0.92], lerp(0.45, 1, smooth(-0.1, 0.9, p.y)) * lerp(1, 0.6, smooth(0.93, 1, t))), win: (t, p) => [sway(p.y), 0, 0, 0] });
  const r2 = rng(seed + 400); if (!lo) for (let i = 0; i < 26; i++) { // skirt of thin roots at the foot
    const a = r2() * TAU, l = R * (1.7 + r2() * 1.1); tube(wood, [0, 1, 2].map(k => ({ p: V(Math.cos(a) * lerp(R * 1.05, l, k / 2), 0.2 + r2() * 0.05 - k * 0.15 - (k === 2 ? 0.12 : 0), Math.sin(a) * lerp(R * 1.05, l, k / 2)), r: 0.022 - k * 0.005 })), { sides: 4, col: () => [0.5, 0.42, 0.34], win: () => [0, 0, 0, 0] });
  }
  const top = pts[n].p, s = sway(H), L0 = clamp(1.35 + H * 0.24, 1.7, 3.9), F = 27, ends = top.clone().sub(pts[n - 2].p).normalize();
  for (let i = 0; i < F; i++) {
    const age = i / (F - 1), az = i * 2.39996 + (r() - 0.5) * 0.3 + seed, el = lerp(1.42, -0.42, Math.pow(age, 0.85)) + (r() - 0.5) * 0.2;
    frond(leaf, { base: top.clone().addScaledVector(ends, 0.16 - age * 0.24).add(V(Math.cos(az) * R * 0.6, 0, Math.sin(az) * R * 0.6)), az, el, L: L0 * lerp(0.72, 1, smooth(0, 0.25, age)) * (0.9 + r() * 0.2), droop: lerp(0.75, 1.55, r() * 0.35 + age * 0.45), age, sway: s, ph: r() * TAU }, r, lo);
  }
  for (let i = 0, m = seed % 3 + 1; i < m; i++) { const az = r() * TAU; frond(leaf, { base: top.clone().add(V(Math.cos(az) * R * 0.7, -0.18, Math.sin(az) * R * 0.7)), az, el: -0.75 - r() * 0.3, L: L0 * 0.78, droop: 0.75, age: 1.2, sway: s, ph: r() * TAU }, r, lo); }
  // nuts and the fibre around the bud
  const nut = (c, rad, col, el = 1.18, ax = null) => {
    const f = leaf.count, a = lo ? 5 : 9, b = lo ? 4 : 7;
    for (let j = 0; j <= b; j++) for (let k = 0; k <= a; k++) { const th = j / b * Math.PI, f2 = k / a * TAU, tri = 1 + 0.05 * Math.cos(f2 * 3); N.set(Math.sin(th) * Math.cos(f2) * tri, Math.cos(th), Math.sin(th) * Math.sin(f2) * tri); X.copy(N).multiply(V(rad, rad * el, rad)); if (ax) { X.applyQuaternion(ax); N.applyQuaternion(ax); } leaf.v(X.add(c), N.normalize(), 0.5, 0.5, shade(col, (0.62 + 0.38 * N.y) * (0.93 + 0.14 * Math.sin(k * 5 + j * 3)) * (j === 0 ? 0.6 : 1)), [s, 0.004, ph, 1]); }
    for (let j = 0; j < b; j++) for (let k = 0; k < a; k++) { const p = f + j * (a + 1) + k; leaf.quad(p, p + 1, p + a + 2, p + a + 1); }
  };
  const green = C('#7d9440'), tan = C('#a87c40'), m = 5 + seed % 5;
  for (let i = 0; i < m; i++) { const a = i * 2.2 + r(), d = R + 0.09 + r() * 0.07; nut(top.clone().add(V(Math.cos(a) * d, -0.2 - r() * 0.16, Math.sin(a) * d)), 0.095 + r() * 0.025, r() < 0.55 ? green : r() < 0.6 ? tan : mixc(green, C('#c89a3c'), 0.5), 1.2, new THREE.Quaternion().setFromEuler(new THREE.Euler(r() - 0.5, 0, r() - 0.5))); }
  nut(top.clone().addScaledVector(ends, 0.02), R * 1.15, PALM.fibre, 1.9);
  return { wood, leaf };
}

/* ---------- trees with branching crowns ---------- */
function crowned({ sk, H, centre, lobes, cards, size, soft = 0.62, tint, lo, r, woodCol, rootFlare = 0.7, minR = 0.0095, faceUp = 0.5, spread = 0.85, bump }) {
  const wood = new Geo(), leaf = new Geo(), sway = swayOf(H), ph = r() * 9;
  for (const c of chains(sk)) {
    if (c[Math.min(1, c.length - 1)].r < (lo ? minR * 3.6 : minR)) continue;
    const thick = c[0].r, skip = lo ? (thick > 0.05 ? 2 : 3) : thick > 0.03 ? 1 : 2, pts = c.filter((_, i) => i % skip === 0 || i === c.length - 1);
    tube(wood, pts, { sides: lo ? 4 : thick > 0.06 ? 11 : thick > 0.03 ? 6 : 4, uMul: 1.5, vMul: 0.7,
      bump: thick > 0.05 ? (t, a, p) => flare(p.y, a, rootFlare, ph) * (1 + 0.07 * Math.sin(a * 3 + p.y * 2.1 + ph)) * (bump ? bump(p, a) : 1) : null,
      col: (t, a, p) => woodCol(p), win: (t, p) => [sway(p.y), 0.012 * smooth(0.03, 0.005, thick), p.x + p.z, 0] });
  }
  if (!cards) return { wood };
  const tips = sk.nodes.filter(n => n.parent && n.s <= 3 && n.l > sk.far * 0.3), depthOf = p => { let m = 9; for (const l of lobes) m = Math.min(m, Math.hypot(p.x - l.x, (p.y - l.y) / (l.sy ?? 0.75), p.z - l.z) / l.r); return m; };
  const total = lo ? cards * 0.34 : cards, big = lo ? 1.6 : 1, d = V(), o = V(), f = V(), sn = V();
  for (let i = 0; i < total; i++) {
    const n = tips[(i * 0.61803 % 1) * tips.length | 0];
    d.subVectors(n.p, n.parent.p).normalize(); o.subVectors(n.p, centre).normalize();
    d.multiplyScalar(0.45).addScaledVector(o, 0.4).add(V((r() - 0.5) * 2 * spread, (r() - 0.5) * 1.6 * spread - 0.05, (r() - 0.5) * 2 * spread)).normalize();
    f.set((r() - 0.5) * 1.5, faceUp + r(), (r() - 0.5) * 1.5).addScaledVector(o, 0.5).normalize();
    const w = size * big * (0.75 + r() * 0.5); P.copy(n.p).addScaledVector(d, -w * 0.25).add(X.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(w * 0.7));
    let near = lobes[0], nd = 9; for (const l of lobes) { const q = Math.hypot(P.x - l.x, P.y - l.y, P.z - l.z) / l.r; if (q < nd) { nd = q; near = l; } }
    sn.set(P.x - near.x, (P.y - near.y) * 1.5, P.z - near.z).normalize().multiplyScalar(0.7).addScaledVector(o, 0.45).add(V(0, 0.28, 0)).normalize();
    const out = depthOf(P), ao = lerp(0.3, 1, smooth(0.35, 1.05, out)) * lerp(0.72, 1.06, smooth(-0.7, 0.8, sn.y));
    card(leaf, P, d, f, w, w, cell4(r() * 4 | 0), sn, soft, tint(r, ao, sn.y), [sway(P.y), 0.03, i * 0.7], 0.12 + r() * 0.25);
  }
  return { wood, leaf };
}
const path = (from, to, n, wob, r) => { const a = V((r() - 0.5) * wob, 0, (r() - 0.5) * wob), out = []; for (let i = 0; i <= n; i++) { const t = i / n; out.push(V().lerpVectors(from, to, t).addScaledVector(a, Math.sin(t * Math.PI))); } return out; };

export function broadleaf({ height: H, seed }, lo) {
  const r = rng(seed * 131 + 5), R = H * 0.37, cy = H * 0.66, lobes = [{ x: 0, y: cy + H * 0.12, z: 0, r: R * 0.72 }];
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + r() * 0.5, d = R * (0.55 + r() * 0.3); lobes.push({ x: Math.cos(a) * d, y: cy + (r() - 0.55) * H * 0.26, z: Math.sin(a) * d, r: R * (0.4 + r() * 0.2), sy: 0.78 }); }
  const lx = (r() - 0.5) * H * 0.1, sk = grow({ trunks: [path(V(0, -0.3, 0), V(lx, H * 0.32, lx * 0.4), 7, H * 0.05, r)], points: lobePoints(lobes, 1100, r), step: H * 0.03, reach: H * 0.4, kill: H * 0.04, seed, base: H * 0.027, tip: 0.005 });
  return crowned({ sk, H, centre: V(0, cy - H * 0.08, 0), lobes, cards: 1900, size: 0.24 + H * 0.038, lo, r, woodCol: p => shade([1, 1, 1], lerp(0.5, 0.95, smooth(0, 0.7, p.y))), tint: (r, ao, y) => { const k = ao * (0.78 + r() * 0.44); return [k * (0.92 + r() * 0.25 + y * 0.1), k, k * (0.75 + r() * 0.3)]; } });
}
export function mangrove({ height: H, seed }, lo) {
  const r = rng(seed * 71 + 13), hub = H * 0.3, R = H * 0.46, lobes = [];
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + r(), d = i ? R * (0.42 + r() * 0.48) : 0; lobes.push({ x: Math.cos(a) * d, y: H * (0.74 + (r() - 0.5) * 0.2), z: Math.sin(a) * d, r: R * (0.36 + r() * 0.2), sy: 0.55 }); }
  const lx = (r() - 0.5) * H * 0.12, fork = V(lx, H * 0.46, -lx * 0.6), sk = grow({ trunks: [path(V(0, hub * 0.5, 0), fork, 6, H * 0.08, r)], points: lobePoints(lobes, 1000, r), step: H * 0.03, reach: H * 0.42, kill: H * 0.042, jitter: 0.38, seed, base: H * 0.026 + 0.02, tip: 0.005 });
  const wet = p => shade([1, 0.96, 0.9], lerp(0.34, 0.95, smooth(-0.05, 0.75, p.y)));
  const out = crowned({ sk, H, centre: V(0, H * 0.56, 0), lobes, cards: 1700, size: 0.25 + H * 0.038, lo, r, woodCol: wet, rootFlare: 0, spread: 0.8, tint: (r, ao, y) => { const k = ao * (0.76 + r() * 0.42), old = r() < 0.05 ? 1.5 : 1; return [k * (0.9 + r() * 0.2) * old, k, k * (0.7 + r() * 0.25) / old]; } });
  // stilt roots: arch out of the trunk, dive into the mud, some fork half way
  const sway = swayOf(H), n = 19, col = (t, a, p) => wet(p), win = (t, p) => [sway(Math.max(0, p.y)), 0, 0, 0];
  const arch = (from, a, reach, rad, lift, depth = 0, r = rng(Math.floor(a * 1e5))) => {
    const to = V(from.x + Math.cos(a) * reach, -0.75, from.z + Math.sin(a) * reach), pts = [], m = lo ? 5 : 11, kink = (r() - 0.5) * 0.5;
    for (let i = 0; i <= m; i++) { const t = i / m, h = Math.pow(t, 0.72), y = lerp(from.y, to.y, t * t * 0.75 + t * 0.25) + lift * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t); pts.push({ p: V(lerp(from.x, to.x, h) - Math.sin(a) * kink * Math.sin(t * 3), y, lerp(from.z, to.z, h) + Math.cos(a) * kink * Math.sin(t * 3)), r: rad * lerp(1.15, 0.62, t) * (1 + 0.08 * Math.sin(i * 1.9 + a)) }); }
    tube(out.wood, pts, { sides: lo ? 3 : rad > 0.03 ? 6 : 4, uMul: 1.5, vMul: 0.7, col, win });
    if (depth < 2 && r() < 0.72 && !lo) { const q = pts[4 + (r() * 4 | 0)]; arch(q.p.clone(), a + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.6), reach * (0.35 + r() * 0.3), rad * 0.62, lift * 0.4, depth + 1); }
  };
  for (let i = 0; i < n; i++) { const r = rng(seed * 50 + i), t = i / n, y = lerp(hub * 0.52, H * 0.44, t * t), a = i * 2.39996 + r() * 0.5, k = clamp((y - hub * 0.5) / (H * 0.46 - hub * 0.5)); arch(V(fork.x * k, y, fork.z * k), a, H * (0.13 + 0.2 * t + r() * 0.1), (0.02 + H * 0.0062) * (0.75 + r() * 0.5), 0.12 + r() * 0.28); }
  // roots let down from the limbs: they wander, thin to nothing and sometimes fork on the way to the water
  if (!lo) for (let i = 0; i < 4; i++) {
    const q = sk.nodes[Math.floor(sk.nodes.length * (0.25 + r() * 0.6))]; if (!q || q.p.y < H * 0.5) continue;
    const l = q.p.y * (0.5 + r() * 0.6), bx = (r() - 0.5) * 0.3, bz = (r() - 0.5) * 0.3, ph = r() * 6.28;
    const drop = (from, len, dx, dz, r0, t0, ph) => {
      const pts = Array.from({ length: 8 }, (_, k) => { const t = k / 7, w = (Math.sin(t * 7.5 + ph) - Math.sin(ph)) * 0.05 * Math.sqrt(t) + (r() - 0.5) * 0.04 * t; return { p: V(from.x + dx * t + w, from.y - len * t, from.z + dz * t + w * Math.cos(ph)), r: r0 * (1 - 0.75 * t) * (0.85 + r() * 0.3) }; });
      tube(out.wood, pts, { sides: 4, col, win: t => [sway(q.p.y), 0.02 * (t0 + t * (1 - t0)), i, 0] });
      return pts;
    };
    const main = drop(q.p, l, bx, bz, 0.019, 0, ph);
    if (r() < 0.6) { const k = 2 + Math.floor(r() * 3), f = main[k]; drop(f.p, l * (1 - k / 7) * (0.6 + r() * 0.5), (r() - 0.5) * 0.45, (r() - 0.5) * 0.45, f.r * 0.7, 0.4, ph + 2); }
  }
  return out;
}
export function blossom({ height: H, seed }, lo) {
  const r = rng(seed * 57 + 3), R = H * 0.5, lobes = [];
  for (let i = 0; i < 11; i++) { const a = i * 2.39996 + r() * 0.4, d = i ? R * Math.sqrt(i / 11) * 0.86 : 0; lobes.push({ x: Math.cos(a) * d, y: H * (0.84 - 0.2 * (d / R) ** 2 + (r() - 0.5) * 0.12), z: Math.sin(a) * d, r: R * (0.3 + r() * 0.13), sy: 0.6 }); }
  const lx = (r() < 0.5 ? -1 : 1) * H * (0.06 + r() * 0.07), sk = grow({ trunks: [path(V(0, -0.3, 0), V(lx, H * 0.3, lx * 0.5), 7, H * 0.12, r)], points: lobePoints(lobes, 1100, r, 0.3), step: H * 0.03, reach: H * 0.45, kill: H * 0.04, jitter: 0.32, up: 0.05, seed, base: H * 0.034, tip: 0.0045 });
  return crowned({ sk, H, centre: V(0, H * 0.55, 0), lobes, cards: 1900, size: 0.22 + H * 0.036, lo, r, spread: 0.95, soft: 0.5, woodCol: p => shade([1, 0.95, 0.95], lerp(0.55, 1, smooth(0, 0.6, p.y))), tint: (r, ao) => { const k = lerp(0.5, 1, ao) * (0.86 + r() * 0.2), d = r(); return [k * 1.02, k * lerp(0.84, 1, d), k * lerp(0.9, 1.02, d)]; } });
}
export function deadTree({ height: H, seed }, lo) {
  const r = rng(seed * 91 + 1), lobes = []; let lx = (r() - 0.5) * H * 0.3;
  for (let i = 0; i < 5; i++) { const a = i * 2.4 + r(), d = H * (0.12 + r() * 0.2); lobes.push({ x: lx + Math.cos(a) * d, y: H * (0.6 + r() * 0.3), z: Math.sin(a) * d, r: H * (0.12 + r() * 0.07), sy: 1.1 }); }
  const sk = grow({ trunks: [path(V(0, -0.3, 0), V(lx * 0.6, H * 0.5, lx * 0.2), 10, H * 0.14, r)], points: lobePoints(lobes, 130, r, 0.2), step: H * 0.036, reach: H * 0.6, kill: H * 0.06, jitter: 0.6, up: 0.02, seed, base: H * 0.03, tip: 0.007 });
  return crowned({ sk, H, centre: V(0, H * 0.5, 0), lobes, cards: 0, lo, r, rootFlare: 1.1, minR: 0.001, woodCol: p => shade([1, 0.98, 0.95], lerp(0.5, 1, smooth(0, 0.6, p.y))), bump: (p, a) => 1 + 0.12 * Math.sin(a * 2 + p.y * 3.4) });
}

/* ---------- conifer: whorls of drooping boughs, each a spine spray with side sprays; snow lies on top ---------- */
export function pine({ height: H, seed, snow }, lo) {
  const r = rng(seed * 17 + 29), wood = new Geo(), leaf = new Geo(), sway = swayOf(H), lx = (r() - 0.5) * H * 0.05, at = y => V(lx * Math.sin(y / H * 3), y, lx * 0.6 * Math.sin(y / H * 4)), R0 = 0.05 + H * 0.0165, ph = r() * 9;
  const n = lo ? 6 : 16, rad = y => R0 * Math.max(0.05, 1 - y / H * 0.96);
  tube(wood, Array.from({ length: n + 1 }, (_, i) => { const y = i ? H * 0.985 * i / n : -0.3; return { p: at(y), r: rad(Math.max(0, y)) }; }), { sides: lo ? 5 : 9, uMul: 1.6, vMul: 0.8, bump: (t, a, p) => flare(p.y, a, 0.6, ph), col: (t, a, p) => shade([1, 1, 1], lerp(0.3, 0.6, smooth(0, 0.8, p.y))), win: (t, p) => [sway(p.y), 0, 0, 0] });
  const face = V(), dirs = V();
  // a strip of spray following pts, sagging across its width like a loaded bough
  const strip = (pts, w0, col, v, wy) => { const r = rng(Math.floor(v * 1e6));
    const m = pts.length - 1, first = leaf.count, row = r() < 0.5 ? 0 : 0.5, sag = snow ? 0.2 : 0.12;
    for (let i = 0; i <= m; i++) {
      const t = i / m; X.subVectors(pts[Math.min(m, i + 1)], pts[Math.max(0, i - 1)]).normalize(); Y.crossVectors(X, V(0, 1, 0)).normalize(); Z.crossVectors(Y, X);
      for (let k = -1; k <= 1; k++) { P.copy(pts[i]).addScaledVector(Y, k * w0 / 2).addScaledVector(Z, -Math.abs(k) * sag * w0); N.copy(Z).addScaledVector(Y, k * 0.6).normalize(); leaf.v(P, N, 0.25 + k * 0.246, row + 0.004 + t * 0.49, shade(col, lerp(0.5, 1.12, t) * (k ? 1 : 0.92)), [wy, 0.012 + 0.05 * t, v + t, 0]); }
    }
    for (let i = 0; i < m; i++) for (let k = 0; k < 2; k++) { const a = first + i * 3 + k; leaf.quad(a, a + 1, a + 4, a + 3); }
  };
  const pillow = (pts, w0, th, wy, v) => { // a soft ridge of lying snow
    const m = pts.length - 1, first = leaf.count, K = 6;
    for (let i = 0; i <= m; i++) { const t = i / m, e = Math.sqrt(Math.sin(Math.PI * clamp(0.04 + t * 0.92))) * (0.9 + 0.2 * Math.sin(i * 1.3 + v)); X.subVectors(pts[Math.min(m, i + 1)], pts[Math.max(0, i - 1)]).normalize(); Y.crossVectors(X, V(0, 1, 0)).normalize(); Z.crossVectors(Y, X); for (let k = 0; k <= K; k++) { const a = k / K * Math.PI, c = -Math.cos(a), s = Math.sin(a); P.copy(pts[i]).addScaledVector(Y, c * w0 / 2 * e).addScaledVector(Z, s * th * e - 0.015 - Math.abs(c) * 0.05 * w0); N.copy(Y).multiplyScalar(c).addScaledVector(Z, s + 0.25).normalize(); leaf.v(P, N, 0.5, 0.5, shade([0.86, 0.9, 0.95], 0.8 + 0.2 * s), [wy, 0.012 + 0.05 * t, v + t, 1]); } }
    for (let i = 0; i < m; i++) for (let k = 0; k < K; k++) { const a = first + i * (K + 1) + k; leaf.quad(a, a + 1, a + K + 2, a + K + 1); }
  };
  const wh = Math.round(H * 3.4 + 2), y0 = H * 0.1;
  for (let i = 0; i < wh; i++) {
    const t = Math.pow(i / (wh - 1), 0.92), y = lerp(y0, H * 0.965, t), len = H * 0.25 * Math.pow(1 - t, 0.8) + 0.14, cnt = Math.max(3, Math.round(8 - t * 3)), a0 = i * 1.13 + rng(seed * 70 + i)();
    for (let b = 0; b < cnt; b++) {
      const r = rng(seed * 9000 + i * 40 + b);
      const a = a0 + b / cnt * TAU + (r() - 0.5) * 0.45, L = len * (0.72 + r() * 0.45), yb = y + (r() - 0.5) * H * 0.02, fw = V(Math.cos(a), 0, Math.sin(a)), sd = V(-fw.z, 0, fw.x), el = lerp(-0.12, snow ? 0.32 : 0.7, t * t) + (r() - 0.5) * 0.15, dr = (snow ? 0.66 : 0.42) * (1 - t * 0.55), c = at(yb), wy = sway(yb), k = (0.78 + r() * 0.44) * (snow ? 0.95 : 1), hv = snow ? 0.25 : 1, col = [k * (1 + (r() - 0.5) * 0.2 * hv), k, k * (1 + (r() - 0.5) * 0.3 * hv)], v = r() * 9;
      const pt = (u, s = 0) => c.clone().addScaledVector(fw, L * u).addScaledVector(sd, s).add(V(0, L * (el * u - dr * u * u + 0.2 * u * u * u) + 0, 0));
      if (!lo && L > 0.5) tube(wood, [0, 0.35, 0.75].map(u => ({ p: pt(u).add(V(0, -0.012, 0)), r: 0.007 + L * 0.011 * (1 - u) })), { sides: 4, col: () => [0.42, 0.4, 0.38], win: (q) => [wy, 0.012 + 0.0375 * q, v + q * 0.75, 0] });
      const seg = lo ? 2 : L > 1.2 ? 4 : 3, w = clamp(L * 0.62, 0.22, 0.75) * (lo ? 1.45 : 1);
      strip(Array.from({ length: seg + 1 }, (_, j) => pt(j / seg)), w, col, v, wy);
      const S = lo ? 0 : L > 1.5 ? 4 : L > 0.55 ? 3 : L > 0.35 ? 1 : 0;
      for (let j = 0; j < S; j++) for (const s of [-1, 1]) { const u = 0.2 + 0.55 * j / Math.max(1, S), l = L * (0.52 - 0.3 * u) * (0.8 + r() * 0.4), an = 0.75 + r() * 0.25, o = pt(u), e = u + Math.cos(an) * l / L, q = pt(e, s * Math.sin(an) * l); q.y -= l * (snow ? 0.24 : 0.14); const mid = o.clone().lerp(q, 0.5); mid.y += l * 0.05; strip([o, mid, q], l * 0.62, shade(col, 0.85 + r() * 0.25), v + j, wy); }
      if (snow && !lo && L > 0.4) for (let q = 0, u0 = 0.12; q < 3 && u0 < 0.8; q++) { const u1 = u0 + 0.16 + r() * 0.16, side = (r() - 0.5) * w * 0.34; if (r() < 0.3) pillow(Array.from({ length: 7 }, (_, j) => pt(lerp(u0, u1, j / 6), side * (1 + 0.4 * Math.sin(j * 1.1 + v)))), w * (0.16 + r() * 0.17), 0.018 + r() * 0.022, wy, v + q); u0 = u1 + r() * 0.08; }
    }
  }
  // the leader
  for (let k = 0; k < (lo ? 2 : 5); k++) { const a = k * 1.3, b = at(H * 0.93); strip([b, b.clone().add(V(Math.cos(a) * 0.03, H * 0.045, Math.sin(a) * 0.03)), b.clone().add(V(Math.cos(a) * 0.08, H * 0.085, Math.sin(a) * 0.08))], 0.24, [0.9, 1, 0.9], k, sway(H)); }
  return { wood, leaf };
}

/* ---------- low plants ---------- */
export function bush({ size, seed }, lo) {
  const r = rng(seed * 23 + 11), lobes = [], S = size;
  for (let i = 0; i < 6; i++) { const a = i * 1.2 + r(), d = i ? S * (0.35 + r() * 0.3) : 0; lobes.push({ x: Math.cos(a) * d, y: S * (0.4 + (i ? r() * 0.2 - 0.12 : 0.22)), z: Math.sin(a) * d, r: S * (0.4 + r() * 0.15), sy: 0.85 }); }
  const trunks = Array.from({ length: 5 }, (_, i) => { const a = i * 1.3 + r(); return path(V(Math.cos(a) * S * 0.05, -0.1, Math.sin(a) * S * 0.05), V(Math.cos(a) * S * 0.28, S * 0.22, Math.sin(a) * S * 0.28), 3, S * 0.05, r); });
  const sk = grow({ trunks, points: lobePoints(lobes, 420, r), step: S * 0.07, reach: S, kill: S * 0.085, seed, base: S * 0.028, tip: 0.004, max: 900 });
  return crowned({ sk, H: Math.max(1, S * 1.4), centre: V(0, S * 0.1, 0), lobes, cards: 280 + S * 520, size: 0.21 + S * 0.075, lo, r, rootFlare: 0, spread: 0.95, minR: 0.005, woodCol: p => shade([0.8, 0.76, 0.7], lerp(0.45, 0.9, smooth(0, S, p.y))), tint: (r, ao, y) => { const k = ao * (0.75 + r() * 0.5); return [k * (0.9 + r() * 0.3), k, k * (0.7 + r() * 0.35)]; } });
}
export function fern({ size: S, seed }, lo) {
  const r = rng(seed * 13 + 3), leaf = new Geo(), n = lo ? 7 : 12 + seed % 4;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.4, inner = i / n, L = S * (0.85 + r() * 0.35) * (1.1 - inner * 0.3), el = lerp(0.62, 1.32, inner) + (r() - 0.5) * 0.15, dr = lerp(1.7, 1.25, inner) + r() * 0.3, fw = V(Math.cos(a), 0, Math.sin(a)), sd = V(-fw.z, 0, fw.x), m = lo ? 3 : 7, w = L * 0.34, tone = mixc(C('#d8e0a8'), C('#ffffff'), r()), first = leaf.count, tw = (r() - 0.5) * 0.5;
    P.set(fw.x * 0.02, -0.02, fw.z * 0.02); let e = el;
    for (let j = 0; j <= m; j++) {
      const t = j / m; X.copy(fw).multiplyScalar(Math.cos(e)).setY(Math.sin(e)); Y.copy(sd).multiplyScalar(Math.cos(tw * t)).addScaledVector(Z.crossVectors(sd, X).negate(), Math.sin(tw * t)); Z.crossVectors(X, Y).negate(); if (Z.y < 0) Z.negate();
      for (let k = -1; k <= 1; k++) { const q = P.clone().addScaledVector(Y, k * w / 2).addScaledVector(Z, Math.abs(k) * w * 0.1); N.copy(Z).addScaledVector(Y, -k * 0.25).normalize(); leaf.v(q, N, 0.5 + k * 0.49, 0.005 + t * 0.985, shade(tone, lerp(0.32, 1.1, smooth(0, 0.6, t))), [0, 0.006 + 0.04 * t * t, i + t, 0]); }
      P.addScaledVector(X, L / m); e = el - dr * Math.pow((j + 1) / m, 1.3);
    }
    for (let j = 0; j < m; j++) for (let k = 0; k < 2; k++) { const q = first + j * 3 + k; leaf.quad(q, q + 3, q + 4, q + 1); }
  }
  return { leaf };
}
