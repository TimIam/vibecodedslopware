// The whole structure as one list of straight members. The 3D scene and the four drawings are both made from it.
// Published: 227 m span, 45 m rise, 35 m clearance. Measured off map data: 54 m between bridge centrelines.
// Shapes depend on the day: has(id) is true once that finding is known. For a change to an existing shape use since("2026-12-30").
// Panel count, rib lean and approach pier spacing are read off satellite images. Section sizes are estimates.
import { has, since } from "./data.js";
const L = 227, X0 = -L / 2, BASE = 35, RISE = 45, N = 19, P = L / N;
export const DIM = { L, X0, BASE, RISE, ROAD: -54, SEABED: -8.5 };
const GAP = 17;                   // missing length of the southwest rib at the Kerch end

let seed = 7;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const k = (x) => { const u = (x - X0) / L; return 4 * u * (1 - u); };
export const rib = (x, s) => [x, BASE + RISE * k(x), s * (9.6 - 4.4 * k(x))];
const node = (i) => X0 + P * i;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const add = (a, x, y, z) => [a[0] + x, a[1] + y, a[2] + z];

let out = [], torn = [], built = [];
export let MEMBERS = out, TORN = torn, ASBUILT = built;
// g: rail, road, wreck, work, sea. o: { f: finding, tone, soot 0..1, ghost, no: hide in drawings }
const m = (g, a, b, w, h, o = {}) => out.push({ g, a, b, w, h, tone: "steel", ...o, f: o.f && has(o.f) ? o.f : 0 });
const was = (a, b, w, h, g = "rail") => built.push({ g, a, b, w, h });
const box = (g, x0, x1, y0, y1, z0, z1, o) => m(g, [x0, (y0 + y1) / 2, (z0 + z1) / 2], [x1, (y0 + y1) / 2, (z0 + z1) / 2], z1 - z0, y1 - y0, o);
const tear = (at, dir, w, h, f) => torn.push({ at, dir, w, h, f });
const sootAt = (x) => Math.max(0, 1 - Math.abs(x + 106) / 24) * (has(6) ? 0.85 : has(8) ? 0.4 : 0) + Math.max(0, 1 - Math.abs(x - 98) / 14) * (has(11) ? 0.35 : 0);

export function build() {
seed = 7; MEMBERS = out = []; TORN = torn = []; ASBUILT = built = [];
const JAN1 = since("2027-01-01");   // the rib heel was never missing, and the portal strut kept its southwest half
const CUT = has(1) && !JAN1 ? GAP : 0;
// ---------- rail arch ----------
for (const s of [1, -1]) {
  const xs = []; for (let i = 0; i <= N * 2; i++) xs.push(X0 + P * i / 2);
  if (s > 0 && CUT) { xs.push(X0 + CUT); xs.sort((a, b) => a - b); }
  for (let i = 1; i < xs.length; i++) {
    const a = rib(xs[i - 1], s), b = rib(xs[i], s), mid = (xs[i - 1] + xs[i]) / 2;
    if (b[0] - a[0] < 0.01) continue;
    if (s > 0 && mid < X0 + CUT) { was(a, b, 2, 2.9); continue; }
    m("rail", a, b, 2, 2.9, { soot: sootAt(mid), role: "rib", f: mid < -70 ? 6 : 0, soft: 1 });
    // inspection walkway along the top of each rib
    if (mid < -88 && mid > -101 && s < 0 && has(7)) {
      m("rail", add(a, 0, 1.9 - rnd(), -0.9 - rnd()), add(b, -1, 1.2 - rnd() * 1.5, -1.6 - rnd()), 0.1, 0.1, { f: 7, no: 1 });
      continue;
    }
    for (const e of [-0.9, 0.9]) {
      m("rail", add(a, 0, 2.6, e), add(b, 0, 2.6, e), 0.07, 0.07, { no: 1 });
      m("rail", add(a, 0, 1.4, e), add(a, 0, 2.6, e), 0.07, 0.07, { no: 1 });
    }
  }
}
if (has(7)) m("rail", [-95, 51.5, -9.3], [-93, 51.1, -12.2], 2.4, 0.15, { f: 7, soot: 0.7 });
if (has(7)) m("rail", [-96, 51.6, -12.2], [-92.4, 50.2, -12.6], 0.12, 0.12, { f: 7, soot: 0.7 });
if (CUT) tear(rib(X0 + CUT, 1), [-1, -0.7, 0], 2, 2.9, 1);

// struts between the ribs
for (let i = 1; i < N; i++) {
  const x = node(i), a = rib(x, 1), b = rib(x, -1), big = i === 9 || i === 10 ? 1.3 : 1.05;
  if (i === 1 && JAN1) {
    was(a, b, 1.5, 1.5);
    const e = mix(a, b, 0.5), q = mix(b, a, 0.04);
    m("rail", a, e, 1.5, 1.5, { f: 5, soot: 1 }); tear(e, [0.1, -0.3, -1], 1.5, 1.5, 5); tear(q, [0.1, -0.3, 1], 1.5, 1.5, 5);
  } else if (i === 2 && JAN1) { // hole right through, nearer the road bridge
    const c = mix(b, a, 0.29), d = mix(b, a, 0.41), o = { f: 5, soot: 1 };
    was(a, b, big, big); m("rail", b, c, big, big, o); m("rail", d, a, big, big, o);
    for (const y of [-0.43, 0.43]) m("rail", add(c, 0, y, 0), add(d, 0, y, 0), big, 0.18, o);
  } else if (i === 1 && has(5)) { // Kerch portal, lower strut: only the northeast stub is left, the other rib is gone here
    was(a, b, 1.5, 1.5);
    const e = mix(b, a, 0.3); e[1] -= 0.5;
    m("rail", b, e, 1.5, 1.5, { f: 5, soot: 1 }); tear(e, [0.1, -0.3, 1], 1.5, 1.5, 5);
  } else if ((i === 11 && has(9)) || (i === N - 1 && has(11))) {
    const f = i === 11 ? 9 : 11, c = mix(a, b, 0.32), d = mix(b, a, 0.3); c[1] -= 1.1; d[1] -= 0.7;
    was(a, b, big, big);
    m("rail", a, c, 1.3, 1.3, { f, soot: 0.7 }); tear(c, [0.1, -0.5, -1], 1.3, 1.3, f);
    m("rail", b, d, 1.3, 1.3, { f, soot: 0.6 }); tear(d, [-0.1, -0.4, 1], 1.3, 1.3, f);
  } else m("rail", a, b, big, big, { soot: sootAt(x) });
}
// X-bracing in the first bay at each end
const K1 = rib(node(1), 1), K1n = rib(node(1), -1), K2 = rib(node(2), 1), K2n = rib(node(2), -1);
if (!has(5) || JAN1) { const o = { soot: JAN1 ? 1 : sootAt(-100), f: JAN1 ? 5 : 0 }; m("rail", K1, K2n, 0.7, 0.7, o); m("rail", K1n, K2, 0.7, 0.7, o); }
else { was(K1, K2n, 0.7, 0.7); was(K1n, K2, 0.7, 0.7); const j = mix(K2, K1n, 0.4); j[1] -= 1.6; m("rail", K2, j, 0.7, 0.7, { f: 5, soot: 1 }); tear(j, [-0.6, -0.8, -0.4], 0.7, 0.7, 5);
  const q = mix(K2n, K1, 0.3), r = [q[0] - 1.5, q[1] - 5, q[2] + 1]; m("rail", K2n, q, 0.7, 0.7, { f: 5, soot: 1 }); m("rail", q, r, 0.7, 0.7, { f: 5, soot: 1 }); tear(r, [-0.2, -1, 0.1], 0.7, 0.7, 5);
  const t = mix(K1n, K2, 0.22); m("rail", K1n, t, 0.7, 0.7, { f: 5, soot: 1 }); tear(t, [0.8, 0.1, 0.5], 0.7, 0.7, 5); }
const T1 = rib(node(N - 1), 1), T1n = rib(node(N - 1), -1), T2 = rib(node(N - 2), 1), T2n = rib(node(N - 2), -1);
m("rail", T1n, T2, 0.7, 0.7, { soot: has(11) ? 0.3 : 0 });
if (!has(11)) m("rail", T1, T2n, 0.7, 0.7);
else { was(T1, T2n, 0.7, 0.7); const j = mix(T2n, T1, 0.42); j[1] -= 1; m("rail", T2n, j, 0.7, 0.7, { f: 11, soot: 0.7 }); tear(j, [0.7, -0.6, 0.3], 0.7, 0.7, 11); }

// stiffening truss the trains run through, and hangers up to the ribs
const TZ = 8, BOT = 36, TOP = 47.4;
const HURT = has(10) ? { 11: 10, 6: 10 } : {};   // hangers drawn as broken beside the two mid-span hit marks
for (const s of [1, -1]) {
  const z = s * TZ;
  m("rail", [X0, BOT, z], [-X0, BOT, z], 1, 1.7);
  m("rail", [node(0.5), TOP, z], [node(N - 0.5), TOP, z], 0.9, 1);
  for (let i = 0; i < N; i++) {
    const t = [node(i + 0.5), TOP, z];
    m("rail", [node(i), BOT, z], t, 0.7, 0.7, { soot: sootAt(node(i)) });
    m("rail", t, [node(i + 1), BOT, z], 0.7, 0.7, { soot: sootAt(node(i)) });
    const r = rib(t[0], s);
    if (r[1] > TOP + 4) {
      if (s < 0 && HURT[i]) {
        const c = mix(t, r, 0.36), d = mix(t, r, 0.5); c[0] += 1.6; c[2] -= 1.4;
        was(t, r, 0.5, 0.5);
        m("rail", t, c, 0.5, 0.5, { f: 10, soot: 0.6 }); m("rail", d, r, 0.5, 0.5, { f: 10, soot: 0.3 });
        tear(c, [0.3, 0.8, -0.4], 0.5, 0.5, 10); tear(d, [0, -1, 0], 0.5, 0.5, 10);
      } else m("rail", t, r, 0.5, 0.5);
    }
  }
}
for (let i = 0; i < N; i++) {
  const x = node(i + 0.5);
  if (i) m("rail", [x, TOP, TZ], [x, TOP, -TZ], 0.5, 0.6);
  if (i && i < N - 1) { m("rail", [x, TOP, TZ], [x + P, TOP, -TZ], 0.35, 0.35); m("rail", [x, TOP, -TZ], [x + P, TOP, TZ], 0.35, 0.35); }
}
// deck, cross-beams, edge walkways, tracks
box("rail", X0, -X0, 35.2, 35.9, -7.6, 7.6, { tone: "deck" });
for (let i = 0; i <= N * 2; i++) m("rail", [node(i / 2), 34.8, 10.6], [node(i / 2), 34.8, -10.6], 0.5, 1, { no: 1 });
for (const s of [1, -1]) {
  box("rail", X0, -X0, 35.3, 35.5, Math.min(s * 8.8, s * 10.8), Math.max(s * 8.8, s * 10.8), { tone: "deck", no: 1 });
  m("rail", [X0, 36.7, s * 10.8], [-X0, 36.7, s * 10.8], 0.08, 0.08, { no: 1 });
  for (let x = X0; x <= -X0; x += 3) m("rail", [x, 35.4, s * 10.8], [x, 36.7, s * 10.8], 0.08, 0.08, { no: 1 });
}

// ---------- supports at the ends of the arch ----------
for (const e of [-1, 1]) {
  const cx = e * (L / 2 + 2);
  for (const s of [1, -1]) {
    const f = e < 0 && s < 0 ? 4 : 0;
    m("rail", [cx, 3, s * 9], [cx, 29, s * 9], 6.4, 5.6, { tone: "conc", soot: e < 0 && has(4) ? 0.45 : 0, f, soft: 1 });
    box("rail", cx - 2, cx + 2, 34, 35, s * 9.6 - 2, s * 9.6 + 2, { tone: "conc" });
  }
  box("rail", cx - 8, cx + 8, -8, 3, -17, 17, { tone: "conc", f: e < 0 ? 4 : 0, soft: 1 });
  box("rail", cx - 2, cx + 2, 0, 2.6, -40, -17, { tone: "conc" });
  if (e > 0 || !has(2)) box("rail", cx - 4, cx + 4, 29, 34, -15, 15, { tone: "conc" });
}
// Kerch crossbeam, built around its two holes
if (has(2)) { const c = -(L / 2 + 2), C = { tone: "conc", soot: 0.35 }, H = { tone: "conc", soot: 0.8, f: 2 };
  box("rail", c - 4, c + 4, 29, 34, -15, 9.8, C);
  box("rail", c + 1.5, c + 4, 29, 34, 9.8, 15, H);
  box("rail", c - 1.5, c + 1.5, 33.6, 34, 9.8, 15, H); box("rail", c - 1.5, c + 1.5, 29, 29.6, 9.8, 15, H);
  const J = { ...H, f: 3 };
  box("rail", c - 4, c - 1.5, 29, 31.2, 9.8, 15, H); box("rail", c - 4, c - 1.5, 32.7, 34, 9.8, 15, H);
  box("rail", c - 4, c - 1.5, 31.2, 32.7, 9.8, 10.8, J); box("rail", c - 4, c - 1.5, 31.2, 32.7, 12.3, 15, J);
  for (let i = 0; i < 9; i++) { const y = 29.9 + i * 0.42; m("rail", [c - 1.5, y, 14.6], [c - 0.9 + rnd() * 0.7, y - 0.2, 15.2 + rnd() * 0.5], 0.09, 0.09, { tone: "rust", f: 2, no: 1 }); }
  was([c, 31.5, 9.8], [c, 31.5, 15], 8, 5);
}

// ---------- approaches ----------
for (const e of [-1, 1]) {
  const s0 = e * (L / 2 + 0.6), s1 = e * 372, a = Math.min(s0, s1), b = Math.max(s0, s1);
  box("rail", a, b, 34.9, 35.9, -6.2, 6.2, { tone: "deck" });
  box("rail", a, b, 31.6, 34.9, -4, 4, { tone: "steel" });
  box("road", a, b, 35, 36, -67.6, -40.4, { tone: "asphalt" });
  for (const z of [-61, -47]) box("road", a, b, 32, 35, z - 3.6, z + 3.6, { tone: "steel" });
  for (const z of [-67.4, -54, -40.6]) box("road", a, b, 36, 36.9, z - 0.2, z + 0.2, { tone: "conc" });
  for (const z of [-6, 6]) { m("rail", [a, 37, z], [b, 37, z], 0.08, 0.08, { no: 1 }); }
  for (let i = 1; i <= 4; i++) {
    const x = e * (L / 2 + 4 + i * 63);
    m("rail", [x, 2, 0], [x, 31.6, 0], 7, 3.4, { tone: "conc" }); box("rail", x - 5, x + 5, -8, 2, -7, 7, { tone: "conc" });
    m("road", [x, 2, -54], [x, 28.5, -54], 11, 3.4, { tone: "conc" }); box("road", x - 2.2, x + 2.2, 28.5, 32, -66, -42, { tone: "conc" });
    box("road", x - 5, x + 5, -8, 2, -63, -45, { tone: "conc" });
  }
  // road supports that carried the fallen arch
  const cx = e * (L / 2 + 5);
  for (const z of [-67, -41]) m("road", [cx, 3, z], [cx, 28, z], 8, 6, { tone: "conc", soot: e < 0 ? 0.3 : 0.1 });
  box("road", cx - 4.5, cx + 4.5, 28, 32, -74, -34, { tone: "conc", soot: e < 0 ? 0.3 : 0.1 });
  box("road", cx - 8, cx + 8, -8, 3, -75, -33, { tone: "conc" });
}

// ---------- the road arch as it was ----------
const rr = (x, s) => [x, BASE + RISE * k(x), -54 + s * (15.5 - 2 * k(x))];
for (const s of [1, -1]) for (let i = 0; i < N; i++) {
  was(rr(node(i), s), rr(node(i + 1), s), 2.4, 3, "road");
  if (i > 1) was(rr(node(i), s), [node(i), 36, -54 + s * 15], 0.3, 0.3, "road");
}
for (let i = 2; i < N - 1; i++) was(rr(node(i), 1), rr(node(i), -1), 1.2, 1.2, "road");
for (const s of [1, -1]) was([X0, 35, -54 + s * 15], [-X0, 35, -54 + s * 15], 2, 3, "road");

// ---------- the road arch as it lies ----------
const W = { tone: "steel", soot: 0.25 };
if (has(14)) { const f = { ...W, f: 14 }, a = [-106, 0.5, -36], b = [-71, 7.5, -44], c = [-105, 0, -66], d = [-78, 6, -73];
  m("wreck", a, b, 2.6, 3.2, f); m("wreck", c, d, 2.6, 3.2, f); m("wreck", b, d, 2.2, 2.4, f);
  tear(b, [0.9, -0.5, -0.2], 2.6, 3, 14); tear(d, [0.9, -0.5, -0.2], 2.6, 3, 14);
  m("wreck", [-107, 8, -51], [-88, -0.6, -56], 23, 1.4, { tone: "asphalt", f: 14 });
  for (const s of [-8, 0, 8]) m("wreck", [-107, 8.8, -51 + s], [-88, 0.2, -56 + s], 0.3, 0.1, { tone: "paint", f: 14, no: 1 });
  tear([-88, -0.2, -56], [1, -0.2, 0], 18, 1.4, 14); }
if (has(15)) { const f = { ...W, f: 15 }, a = [107, 1.2, -38], b = [80, 5, -43], c = [109, 0.4, -73], d = [73, 0.6, -69.5];
  m("wreck", a, b, 2.2, 2.6, f); m("wreck", b, [77, 3.6, -68], 2, 2.2, f); m("wreck", c, d, 5.4, 1.6, f);
  tear(d, [-1, 0, 0.1], 5, 1.4, 15); tear(b, [-0.9, -0.5, 0], 2.2, 2.4, 15); }
// underwater: inferred
if (has(16)) { const G = { f: 16, ghost: 1 }; let x = -86, z = -57, y = -4;
  for (const [len, dz, dy] of [[34, -3, -2.4], [38, 4, 0.6], [30, -1, -0.4], [40, 3, 0.8], [26, -3, 0.6]]) {
    m("wreck", [x, y, z], [x + len, y + dy, z + dz], 27, 2.2, { ...G, tone: "asphalt" }); x += len + 1.5; z += dz + (rnd() - 0.5) * 3; y = Math.max(-6.4, Math.min(-4, y + dy)); }
  for (const s of [1, -1]) { let p = s > 0 ? [-70, 4, -45] : [-77, 3, -74];
    for (let i = 1; i <= 8; i++) { const q = [-72 + i * 18.5, -3.6 - Math.sin(i * 2.1 + s) * 1.2, -56 + s * (17 + 4 * Math.sin(i / 8 * Math.PI)) + (rnd() - 0.5) * 3]; m("wreck", p, q, 2.4, 3, G); p = q; } } }

// ---------- repair work ----------
const tower = (cx, cz, w, y0, y1) => {
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + a * w / 2, cz + b * w / 2]), Y = { tone: "work", f: 17 };
  for (const [x, z] of c) m("work", [x, y0, z], [x, y1, z], 0.45, 0.45, Y);
  const n = Math.max(1, Math.round((y1 - y0) / 5)), h = (y1 - y0) / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
    const a = c[j], b = c[(j + 1) % 4], y = y0 + i * h;
    m("work", [a[0], y, a[1]], [b[0], y + h, b[1]], 0.22, 0.22, Y); m("work", [a[0], y + h, a[1]], [b[0], y + h, b[1]], 0.22, 0.22, Y); }
};
if (has(17)) {
tower(-94, 15, 5.5, -1, 45);
m("work", [-96.5, 45.4, 17], [-94.5, 46.2, 8], 1.4, 1, { tone: "work", f: 17 });
m("work", [-91.5, 45.4, 17], [-92.5, 47, 8], 1.4, 1, { tone: "work", f: 17 });
for (const z of [5, -5]) tower(-86, z, 4, -1, 34);
box("work", -89, -83, 34, 34.4, -9, 9, { tone: "work", f: 17 });
}
if (has(18)) {
for (const e of [-1, 1]) box("work", e * 253.5 - 6, e * 253.5 + 6, 35.7, 36.4, -40.6, -6, { tone: "conc", f: 18 });
box("work", -253, 253, 35.95, 36.12, -4.4, -0.6, { tone: "asphalt", f: 18, no: 1, soft: 1 });
}
}
build();

// ---------- in the water: round fenders that shield the supports ----------
export const RINGS = []; for (const e of [-1, 1]) for (const [z, r] of [[36, 7.5], [54, 10], [-21, 7.5], [-86, 7.5], [-104, 10]]) RINGS.push([e * 109, z, r]);
