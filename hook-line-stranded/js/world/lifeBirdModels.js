// Bird bodies: a wings-out model for flight and a folded one for standing, per species. See lifeKit.js.
import { Builder, KIND, hex, mix, chain } from './lifeKit.js';
import { clamp, lerp, smooth, noise2 } from '../core/util.js';

// flight skeleton
export const F = { root: 0, head: 1, armL: 2, foreL: 3, handL: 4, armR: 5, foreR: 6, handR: 7, tail: 8, leg: 9 };
const FM = { 2: 5, 3: 6, 4: 7 };
// standing skeleton
export const P = { root: 0, body: 1, neck: 2, neck2: 3, head: 4, legL: 5, footL: 6, legR: 7, footR: 8, tail: 9 };
const PM = { 5: 7, 6: 8 };

const WHITE = hex('#f1efe8'), BLACK = hex('#17181b'), INK = hex('#0b0c0e');

function eye(b, bone, x, y, z, r, iris, ring) {
  b.mirror(m => {
    if (ring) m.ball({ p: [x - r * 0.3, y, z], r: [r * 0.72, r * 1.2, r * 1.2], color: ring, bone, rough: 0.6 });
    m.ball({ p: [x, y, z], r: [r * 0.75, r, r], color: iris, bone, rough: 0.08 });
    m.ball({ p: [x + r * 0.42, y, z + r * 0.12], r: [r * 0.42, r * 0.55, r * 0.55], color: [0.004, 0.004, 0.005], bone, rough: 0.04 });
  });
}

const HEADS = {
  gull(b, bone, [x, y, z]) {
    b.loft({ keys: [{ p: [x, y - 0.012, z - 0.055], w: 0.024, h: 0.026 }, { p: [x, y, z - 0.028], w: 0.0325, h: 0.033 }, { p: [x, y + 0.002, z], w: 0.031, h: 0.032 }, { p: [x, y - 0.002, z + 0.028], w: 0.021, h: 0.022 }, { p: [x, y - 0.006, z + 0.046], w: 0.011, h: 0.012 }],
      seg: 14, nv: 16, color: WHITE, bone, kind: KIND.feather, amt: 0.55, rough: 0.8 });
    const yel = hex('#e8b23a'), red = hex('#c43a22');
    b.loft({ keys: [{ p: [x, y - 0.003, z + 0.036], w: 0.0095, h: 0.0095, d: 0.006 }, { p: [x, y - 0.004, z + 0.06], w: 0.007, h: 0.0085, d: 0.004 }, { p: [x, y - 0.0045, z + 0.08], w: 0.0052, h: 0.0085, d: 0.004 }, { p: [x, y - 0.009, z + 0.094], w: 0.0035, h: 0.008, d: 0.005 }, { p: [x, y - 0.018, z + 0.0985], w: 0.0012, h: 0.003 }], seg: 14, nv: 10, color: yel, bone, rough: 0.35 });
    b.loft({ keys: [{ p: [x, y - 0.012, z + 0.036], w: 0.0075, h: 0.004 }, { p: [x, y - 0.013, z + 0.06], w: 0.0058, h: 0.004 }, { p: [x, y - 0.0155, z + 0.078], w: 0.0046, h: 0.004, d: 0.006 }, { p: [x, y - 0.013, z + 0.091], w: 0.0015, h: 0.002 }], seg: 10, nv: 8, color: t => mix(yel, red, smooth(0.42, 0.6, t) * smooth(0.98, 0.8, t)), bone, rough: 0.35 });
    eye(b, bone, x + 0.0255, y + 0.009, z + 0.012, 0.0056, hex('#e3cf86'), hex('#a8764a'));
  },
  frigate(b, bone, [x, y, z]) {
    b.loft({ keys: [{ p: [x, y - 0.01, z - 0.05], w: 0.026, h: 0.026 }, { p: [x, y, z - 0.02], w: 0.031, h: 0.032 }, { p: [x, y, z + 0.015], w: 0.025, h: 0.026 }, { p: [x, y - 0.004, z + 0.045], w: 0.012, h: 0.013 }], seg: 10, nv: 14, color: INK, bone, kind: KIND.feather, amt: 0.6, rough: 0.55 });
    const horn = hex('#8d8779');
    b.loft({ keys: [{ p: [x, y, z + 0.034], w: 0.01, h: 0.01, d: 0.009 }, { p: [x, y - 0.004, z + 0.08], w: 0.007, h: 0.006, d: 0.007 }, { p: [x, y - 0.004, z + 0.125], w: 0.006, h: 0.006 }, { p: [x, y - 0.009, z + 0.145], w: 0.0045, h: 0.007 }, { p: [x, y - 0.026, z + 0.147], w: 0.0012, h: 0.002 }], seg: 14, nv: 8, color: horn, bone, rough: 0.4 });
    b.loft({ keys: [{ p: [x, y - 0.022, z + 0.05], w: 0.007, h: 0.006 }, { p: [x, y - 0.034, z + 0.02], w: 0.02, h: 0.013 }, { p: [x, y - 0.045, z - 0.03], w: 0.024, h: 0.018 }, { p: [x, y - 0.05, z - 0.08], w: 0.012, h: 0.012 }], seg: 10, nv: 12, color: hex('#b3180f'), bone, kind: KIND.skin, rough: 0.42 });
    eye(b, bone, x + 0.024, y + 0.008, z + 0.01, 0.0055, hex('#1a100b'));
  },
  puffin(b, bone, [x, y, z]) {
    const cheek = hex('#dedbd2');
    b.loft({ keys: [{ p: [x, y - 0.022, z - 0.05], w: 0.03, h: 0.032 }, { p: [x, y, z - 0.026], w: 0.041, h: 0.042 }, { p: [x, y + 0.002, z + 0.006], w: 0.038, h: 0.04 }, { p: [x, y - 0.004, z + 0.032], w: 0.021, h: 0.028 }, { p: [x, y - 0.006, z + 0.046], w: 0.01, h: 0.02 }], seg: 16, nv: 22,
      color: (t, a, q) => { const ly = q[1] - y, lx = Math.abs(q[0] - x), lz = q[2] - z; const face = smooth(0.022, 0.026, lx + 0.012 * smooth(0, 0.03, lz)) * smooth(0.03, 0.022, ly - lz * 0.12) * smooth(-0.036, -0.024, lz + ly * 0.35) * smooth(-0.036, -0.026, ly); return mix(BLACK, mix(cheek, hex('#a9a9a6'), smooth(0.01, -0.03, lz)), face); }, bone, kind: KIND.feather, amt: 0.5, rough: 0.75 });
    const band = t => t < 0.12 ? hex('#d8a83c') : t < 0.46 ? hex('#3f4c5e') : t < 0.54 ? hex('#e6c25c') : hex('#d5481d');
    b.loft({ keys: [{ p: [x, y - 0.001, z + 0.032], w: 0.0125, h: 0.03, d: 0.026 }, { p: [x, y - 0.001, z + 0.05], w: 0.0105, h: 0.03, d: 0.023 }, { p: [x, y - 0.004, z + 0.068], w: 0.0075, h: 0.025, d: 0.018 }, { p: [x, y - 0.012, z + 0.084], w: 0.0045, h: 0.017, d: 0.008 }, { p: [x, y - 0.019, z + 0.093], w: 0.0015, h: 0.004 }], seg: 24, nv: 14, color: (t, a, q, s) => { const c = band(clamp(t + 0.05 * (1 - Math.abs(s)))); return Math.abs(s + 0.1) < 0.12 && t > 0.1 ? mix(c, [0.02, 0.02, 0.02], 0.55) : c; }, bone, rough: 0.32 });
    b.mirror(m => m.ball({ p: [x + 0.0125, y - 0.018, z + 0.035], r: [0.004, 0.0065, 0.0065], color: hex('#e8a02c'), bone, rough: 0.5 }));
    eye(b, bone, x + 0.036, y + 0.01, z + 0.008, 0.0056, hex('#20140e'), hex('#8c3a22'));
  },
  heron: (pal) => (b, bone, [x, y, z]) => {
    b.loft({ keys: [{ p: [x, y - 0.008, z - 0.06], w: 0.018, h: 0.018 }, { p: [x, y, z - 0.03], w: 0.0235, h: 0.022 }, { p: [x, y + 0.002, z], w: 0.022, h: 0.0205 }, { p: [x, y, z + 0.03], w: 0.0135, h: 0.013 }, { p: [x, y - 0.002, z + 0.045], w: 0.009, h: 0.009 }], seg: 14, nv: 14,
      color: (t, a, q) => mix(pal.face, pal.crown, smooth(0.006, 0.011, q[1] - y) * smooth(0.035, 0.0, q[2] - z)), bone, kind: KIND.feather, amt: 0.5, rough: 0.8 });
    b.loft({ keys: [{ p: [x, y - 0.001, z + 0.03], w: 0.0105, h: 0.0085 }, { p: [x, y - 0.002, z + 0.075], w: 0.007, h: 0.0062 }, { p: [x, y - 0.005, z + 0.125], w: 0.0042, h: 0.0038 }, { p: [x, y - 0.0085, z + 0.172], w: 0.0008, h: 0.0008 }], seg: 14, nv: 10, color: (t, a, q, s) => mix(pal.bill, scaleC(pal.bill, 0.45), Math.abs(s + 0.15) < 0.16 ? 1 : 0.4 * smooth(0.1, 0.8, s)), bone, rough: 0.38 });
    if (pal.plume) for (const s of [-1, 1]) b.blade({ from: [x + s * 0.008, y + 0.012, z - 0.03], to: [x + s * 0.016, y - 0.03, z - 0.17], wide: [1, 0, 0], w: t => 0.0035 * (1 - t) + 0.0008, sag: 0.018, seg: 8, nw: 2, color: pal.crown, bone });
    eye(b, bone, x + 0.0195, y + 0.005, z + 0.016, 0.0052, hex('#e8c63e'));
  },
};
const scaleC = (c, s) => c.map(v => v * s);

// Spread wing on +X. S.wing: { sh, el, wr, hd, chord:[sh,el,wr,hd], y }, prim: { n, len(i01), a0, a1, w }, colours by callbacks.
function wing(b, S) {
  const W = S.wing, pts = [W.sh, W.el, W.wr, W.hd], bone = chain(0, 1, [[W.sh[0], F.root], [W.sh[0] + 0.001, F.armL], [W.el[0], F.foreL], [W.wr[0], F.handL]], W.soft || 0.022);
  const along = x => { let i = 0; while (i < 2 && x > pts[i + 1][0]) i++; const f = clamp((x - pts[i][0]) / (pts[i + 1][0] - pts[i][0])); return { y: lerp(pts[i][1], pts[i + 1][1], f), z: lerp(pts[i][2], pts[i + 1][2], f), c: lerp(W.chord[i], W.chord[i + 1], f), u: (i + f) / 3 }; };
  // the arm: bone, muscle and coverts as one soft aerofoil
  const keys = [];
  for (let i = 0; i <= 9; i++) { const x = lerp(W.sh[0] - 0.02, W.hd[0], i / 9), q = along(x), th = W.thick * (1 - 0.72 * i / 9); keys.push({ p: [x, q.y, q.z - q.c * 0.3], w: q.c * 0.31, h: th, d: th * 0.75, n: 1.7 }); }
  b.loft({ keys, seg: 20, nv: 18, ref: [0, 0, -1], color: (t, a, q, s) => s > -0.05 ? S.top(q[0] / W.span, 0, q) : S.under(q[0] / W.span, 0, q), bone, kind: KIND.feather, amt: S.fs || 1, rough: 0.75 });
  // secondaries and tertials
  const ns = S.ns || 15;
  for (let i = 0; i < ns; i++) {
    const f = i / (ns - 1), x = lerp(W.sh[0] - 0.012, W.wr[0] + 0.012, f), q = along(x), sp = (W.wr[0] - W.sh[0]) / ns, jit = (noise2(i * 3.1, 7) - 0.5) * 0.008;
    b.blade({ from: [x, q.y - i * 0.00022, q.z - q.c * 0.34], to: [x + lerp(-0.012, 0.012, f), q.y - 0.006 - i * 0.00022, q.z - q.c * 1.0 + jit], wide: [1, 0, 0], w: t => sp * 1.25 * Math.sqrt(1 - Math.pow(t, 5) * 0.9), sag: 0.004, seg: 5, nw: 4, color: t => S.flight(x / W.span, t, 0), bone: () => bone([x, 0, 0]), rough: 0.62 });
  }
  // primaries fan out of the hand
  const pr = S.prim;
  for (let i = 0; i < pr.n; i++) {
    const f = i / (pr.n - 1), rx = lerp(W.wr[0] - 0.006, W.hd[0], f), q = along(rx), ang = lerp(pr.a0, pr.a1, Math.pow(f, pr.pow || 0.8)), L = pr.len(f), dx = Math.cos(ang), dz = -Math.sin(ang), z0 = q.z - q.c * lerp(0.34, 0.12, f);
    b.blade({ from: [rx, q.y - 0.0025 + i * 0.0003, z0], to: [rx + dx * L, q.y - 0.004 + i * 0.0003, z0 + dz * L], wide: [-dz, 0, dx], w: t => pr.w * Math.pow(1 - Math.pow(t, 2.6), 0.75) * (0.6 + 0.4 * smooth(0, 0.3, t)) + 0.0006, sag: 0.004, up: [0, 1, 0], seg: 8, nw: 4, color: t => S.flight((rx + dx * L * t) / W.span, t, f + 0.001), bone: F.handL, rough: 0.58 });
  }
  // thumb feather softens the wrist corner
  b.blade({ from: [W.wr[0] - 0.01, W.wr[1] + 0.003, W.wr[2] - 0.005], to: [W.wr[0] + 0.05, W.wr[1] + 0.002, W.wr[2] - 0.022], wide: [0, 0, 1], w: t => 0.009 * (1 - t * t) + 0.001, seg: 4, nw: 2, color: S.top(W.wr[0] / W.span, 0, W.wr), bone: F.handL });
}
function tailFan(b, S, base, bone, y = 0) {
  const T = S.tail;
  for (let i = 0; i < T.n; i++) {
    const s = i / (T.n - 1) * 2 - 1, a = s * T.spread, L = T.len(Math.abs(s));
    b.blade({ from: [s * T.root, base[1] + y - Math.abs(s) * 0.004, base[2]], to: [s * T.root + Math.sin(a) * L, base[1] + y - 0.004 - Math.abs(s) * 0.006, base[2] - Math.cos(a) * L], wide: [Math.cos(a), 0, Math.sin(a)], w: t => T.w * Math.sqrt(1 - Math.pow(t, T.pt || 6) * 0.95) * (0.7 + 0.3 * t), seg: 6, nw: 4, color: t => T.color(t, s), bone, rough: 0.6 });
  }
}
export function flyBird(S) {
  const b = new Builder(), B = S.body;
  b.loft({ keys: B.keys, seg: 26, nv: 20, color: B.color, bone: P0 => { const w = smooth(B.neck - 0.03, B.neck + 0.03, P0[2]); return [F.root, F.head, w]; }, kind: KIND.feather, amt: S.fs || 1, rough: 0.8 });
  S.head(b, F.head, B.head);
  tailFan(b, S, B.tail, F.tail);
  b.mirror(m => wing(m, S), FM);
  if (S.legs) b.mirror(m => {
    const L = S.legs;
    m.loft({ keys: [{ p: [L.x, L.y, L.z], w: L.r * 1.5 }, { p: [L.x, L.y - 0.004, L.z - L.len * 0.5], w: L.r }, { p: [L.x, L.y - 0.002, L.z - L.len], w: L.r }], seg: 5, nv: 6, ref: [1, 0, 0], color: L.color, bone: F.leg, rough: 0.55, kind: KIND.scales, amt: 0.2 });
    for (const a of [-0.3, 0, 0.3]) m.blade({ from: [L.x, L.y - 0.002, L.z - L.len], to: [L.x + Math.sin(a) * L.foot, L.y + 0.002, L.z - L.len - Math.cos(a) * L.foot], wide: [1, 0, 0], w: t => L.toe * (1 - t * 0.6), seg: 3, nw: 2, color: L.color, bone: F.leg, kind: 0 });
  });
  const W = S.wing, R = p => [-p[0], p[1], p[2]];
  const bones = [{ p: [0, 0, 0] }, { parent: 0, p: [0, B.head[1] - 0.01, B.neck] }, { parent: 0, p: W.sh }, { parent: 2, p: W.el }, { parent: 3, p: W.wr }, { parent: 0, p: R(W.sh) }, { parent: 5, p: R(W.el) }, { parent: 6, p: R(W.wr) }, { parent: 0, p: B.tail }, { parent: 0, p: S.legs ? [0, S.legs.y, S.legs.z] : [0, 0, 0] }];
  return { geometry: b.geometry(), bones };
}

// ---- standing ------------------------------------------------------------------------------------------------------
function legs(b, L) {
  b.mirror(m => {
    const bone = chain(1, -1, [[L.hip[1], P.legL], [0.012, P.footL]], 0.004);
    if (L.thigh) m.loft({ keys: L.thigh.map(([y, z, w]) => ({ p: [L.hip[0], y, z], w, h: w * 1.1 })), seg: 7, nv: 12, color: L.thighColor, bone: P.legL, kind: KIND.feather, amt: 0.6, rough: 0.85 });
    m.loft({ keys: [{ p: [L.hip[0], L.hip[1], L.hip[2]], w: L.r * 1.3 }, { p: [L.hip[0], lerp(L.knee[0], L.hip[1], 0.25), lerp(L.knee[1], L.hip[2], 0.25)], w: L.r }, { p: [L.hip[0], L.knee[0], L.knee[1]], w: L.r * 1.5 }, { p: [L.hip[0], L.knee[0] * 0.6, lerp(L.knee[1], L.foot, 0.4)], w: L.r * 0.95 }, { p: [L.hip[0], 0.006, L.foot], w: L.r * 1.2 }], seg: 14, nv: 8, color: L.color, bone, rough: 0.5, kind: KIND.scales, amt: 0.22 });
    const T = L.toe;
    [-0.42, 0, 0.42].forEach(a => m.loft({ keys: [{ p: [L.hip[0], 0.008, L.foot], w: L.r * 1.1 }, { p: [L.hip[0] + Math.sin(a) * T * 0.5, 0.0075, L.foot + Math.cos(a) * T * 0.5], w: L.r * 0.8 }, { p: [L.hip[0] + Math.sin(a) * T, 0.003, L.foot + Math.cos(a) * T], w: L.r * 0.35 }], seg: 5, nv: 6, color: L.color, bone: P.footL, rough: 0.5 }));
    m.loft({ keys: [{ p: [L.hip[0], 0.008, L.foot], w: L.r }, { p: [L.hip[0], 0.003, L.foot - T * (L.back || 0.35)], w: L.r * 0.4 }], seg: 3, nv: 6, color: L.color, bone: P.footL, rough: 0.5 });
    if (L.web) [-0.21, 0.21].forEach(a => m.blade({ from: [L.hip[0], 0.006, L.foot], to: [L.hip[0] + Math.sin(a) * T * 0.88, 0.003, L.foot + Math.cos(a) * T * 0.88], wide: [Math.cos(a), 0, -Math.sin(a)], w: t => T * 0.21 * t + 0.001, seg: 4, nw: 3, color: scaleC(L.color, 0.82), bone: P.footL, kind: KIND.skin, amt: 0.3, rough: 0.5 }));
  }, PM);
}
// folded wing hugging the flank, feather tips crossing over the rump
function folded(b, W) {
  b.mirror(m => {
    m.loft({ keys: W.keys, seg: 18, nv: 14, ref: [1, 0, 0], color: W.color, bone: P.body, kind: KIND.feather, amt: W.fs || 1.15, rough: 0.72 });
    const n = W.tips.length;
    W.tips.forEach((q, i) => m.blade({ from: q.from, to: q.to, wide: [0.35, 0.93, 0.1], w: t => (q.w || 0.012) * (0.75 + 0.25 * t) * Math.sqrt(1 - Math.pow(t, 3)) + 0.0006, up: [1, 0, 0], sag: q.sag ?? 0.004, seg: 6, nw: 3, color: t => q.color(t, i / n), bone: P.body, rough: 0.6 }));
  });
}
function perchBones({ body, neck, neck2, head, hip, tail }) {
  return [{ p: [0, 0, 0] }, { parent: 0, p: body }, { parent: 1, p: neck }, { parent: 2, p: neck2 || neck }, { parent: 3, p: head }, { parent: 0, p: hip }, { parent: 5, p: [hip[0], 0.012, hip[2]] }, { parent: 0, p: [-hip[0], hip[1], hip[2]] }, { parent: 7, p: [-hip[0], 0.012, hip[2]] }, { parent: 1, p: tail }];
}

// ---- species -------------------------------------------------------------------------------------------------------
const mantle = hex('#8e979f');
const GULL = {
  body: {
    keys: [{ p: [0, 0.006, -0.17], w: 0.022, h: 0.012 }, { p: [0, 0.002, -0.12], w: 0.046, h: 0.03, d: 0.034 }, { p: [0, 0, -0.05], w: 0.066, h: 0.05, d: 0.058 }, { p: [0, 0, 0.04], w: 0.072, h: 0.056, d: 0.064 }, { p: [0, 0.003, 0.11], w: 0.06, h: 0.05, d: 0.054 }, { p: [0, 0.012, 0.165], w: 0.043, h: 0.04 }, { p: [0, 0.018, 0.205], w: 0.033, h: 0.033 }, { p: [0, 0.02, 0.232], w: 0.02, h: 0.02 }],
    color: (t, a, q, s) => mix(WHITE, mantle, smooth(0.25, 0.6, s) * smooth(0.13, 0.08, q[2]) * smooth(-0.13, -0.09, q[2])), neck: 0.13, head: [0, 0.02, 0.232], tail: [0, 0.006, -0.13],
  },
  head: HEADS.gull, wing: { sh: [0.05, 0.022, 0.085], el: [0.2, 0.03, 0.075], wr: [0.36, 0.03, 0.115], hd: [0.47, 0.027, 0.095], chord: [0.165, 0.155, 0.13, 0.07], thick: 0.017, span: 0.72 },
  top: u => mix(mantle, scaleC(BLACK, 1.4), smooth(0.6, 0.68, u)), under: u => mix(WHITE, hex('#b9bcbe'), smooth(0.6, 0.7, u)),
  flight: (u, t, prim) => { if (!prim) return mix(mix(WHITE, mantle, 0.7), WHITE, smooth(0.78, 0.86, t)); const blk = smooth(0.58, 0.7, u - (1 - prim) * 0.02) * smooth(0.12, 0.4, t + prim * 0.5); return mix(mix(mantle, WHITE, 0.45), t > 0.95 ? WHITE : BLACK, Math.max(blk, 0)); },
  prim: { n: 10, a0: 1.32, a1: 0.32, pow: 0.72, len: f => lerp(0.13, 0.262, Math.pow(f, 0.9)), w: 0.0165 }, ns: 16,
  tail: { n: 11, spread: 0.3, root: 0.022, w: 0.016, len: s => 0.135 - 0.008 * s, color: () => WHITE },
  legs: { x: 0.018, y: -0.026, z: -0.07, len: 0.06, r: 0.0042, foot: 0.045, toe: 0.009, color: hex('#cf9a94') },
};
const FRIGATE = {
  body: {
    keys: [{ p: [0, 0.004, -0.22], w: 0.02, h: 0.014 }, { p: [0, 0, -0.14], w: 0.04, h: 0.032 }, { p: [0, 0, -0.02], w: 0.062, h: 0.052, d: 0.056 }, { p: [0, 0, 0.09], w: 0.06, h: 0.05, d: 0.056 }, { p: [0, 0.006, 0.17], w: 0.038, h: 0.036 }, { p: [0, 0.01, 0.22], w: 0.028, h: 0.028 }],
    color: (t, a, q, s) => mix(INK, hex('#1d2430'), smooth(0, 1, s) * 0.8), neck: 0.15, head: [0, 0.012, 0.255], tail: [0, 0.003, -0.19],
  },
  head: HEADS.frigate, wing: { sh: [0.045, 0.02, 0.1], el: [0.28, 0.05, 0.13], wr: [0.5, 0.06, 0.24], hd: [0.66, 0.05, 0.18], chord: [0.2, 0.2, 0.17, 0.08], thick: 0.018, span: 1.12, soft: 0.03 }, fs: 1.3,
  top: u => mix(INK, hex('#3a3029'), smooth(0.12, 0.25, u) * smooth(0.5, 0.35, u) * 0.6), under: () => scaleC(BLACK, 1.1), flight: (u, t) => mix(hex('#101115'), hex('#24221f'), t * 0.6),
  prim: { n: 10, a0: 1.25, a1: 0.42, pow: 0.75, len: f => lerp(0.17, 0.49, Math.pow(f, 1.05)), w: 0.022 }, ns: 18,
  tail: { n: 10, spread: 0.23, root: 0.02, w: 0.017, pt: 2.5, len: s => 0.13 + 0.27 * Math.pow(s, 1.3), color: () => hex('#0d0e11') },
};
const PUFFIN = {
  body: {
    keys: [{ p: [0, 0.004, -0.13], w: 0.022, h: 0.016 }, { p: [0, 0, -0.09], w: 0.046, h: 0.038, d: 0.042 }, { p: [0, -0.002, -0.02], w: 0.066, h: 0.058, d: 0.064 }, { p: [0, 0, 0.05], w: 0.064, h: 0.056, d: 0.06 }, { p: [0, 0.004, 0.1], w: 0.05, h: 0.048 }, { p: [0, 0.006, 0.125], w: 0.042, h: 0.042 }],
    color: (t, a, q, s) => mix(WHITE, BLACK, Math.max(smooth(-0.1, 0.1, s), smooth(0.068, 0.078, q[2]))), neck: 0.09, head: [0, 0.012, 0.155], tail: [0, 0.006, -0.11],
  },
  head: HEADS.puffin, wing: { sh: [0.048, 0.016, 0.05], el: [0.105, 0.02, 0.045], wr: [0.17, 0.02, 0.06], hd: [0.215, 0.017, 0.045], chord: [0.085, 0.082, 0.075, 0.045], thick: 0.012, span: 0.31, soft: 0.014 }, fs: 0.8,
  top: () => BLACK, under: () => hex('#77787a'), flight: () => hex('#1b1c1f'),
  prim: { n: 9, a0: 1.25, a1: 0.35, len: f => lerp(0.06, 0.1, f), w: 0.0105 }, ns: 10,
  tail: { n: 7, spread: 0.45, root: 0.018, w: 0.012, len: () => 0.045, color: () => BLACK },
  legs: { x: 0.022, y: -0.026, z: -0.09, len: 0.03, r: 0.0045, foot: 0.038, toe: 0.012, color: hex('#dd5f1c') },
};
export const HERON_BLUE = { face: hex('#e9e8e2'), crown: hex('#1a1d26'), bill: hex('#cf9d3a'), plume: true, back: hex('#6d7c8c'), neck: hex('#a9a19a'), belly: hex('#c9ccce'), flight: hex('#2b313c'), leg: hex('#5a5140') };
export const HERON_WHITE = { face: hex('#f3f1ea'), crown: hex('#f3f1ea'), bill: hex('#e2ae35'), plume: false, back: hex('#f1efe9'), neck: hex('#f3f1ea'), belly: hex('#f0eee8'), flight: hex('#f1efe9'), leg: hex('#1c1b1d') };
const heronFly = c => ({
  body: {
    keys: [{ p: [0, 0.004, -0.2], w: 0.03, h: 0.02 }, { p: [0, 0, -0.1], w: 0.066, h: 0.05, d: 0.056 }, { p: [0, 0, 0.03], w: 0.082, h: 0.07, d: 0.076 }, { p: [0, -0.012, 0.15], w: 0.056, h: 0.062, d: 0.066 }, { p: [0, -0.03, 0.235], w: 0.03, h: 0.044, d: 0.05 }, { p: [0, 0.012, 0.27], w: 0.022, h: 0.03 }, { p: [0, 0.036, 0.262], w: 0.02, h: 0.022 }],
    color: (t, a, q, s) => q[2] > 0.17 ? c.neck : mix(c.belly, c.back, smooth(-0.1, 0.3, s)), neck: 0.2, head: [0, 0.045, 0.292], tail: [0, 0.004, -0.16],
  },
  head: HEADS.heron(c), wing: { sh: [0.06, 0.03, 0.12], el: [0.27, 0.05, 0.12], wr: [0.5, 0.055, 0.17], hd: [0.62, 0.05, 0.15], chord: [0.31, 0.32, 0.29, 0.15], thick: 0.024, span: 0.95, soft: 0.035 }, fs: 1.6,
  top: u => mix(c.back, c.flight, smooth(0.5, 0.62, u)), under: () => scaleC(c.back, 0.85), flight: (u, t, p) => mix(c.back, c.flight, p ? 0.95 : 0.35 + 0.6 * smooth(0.25, 0.6, u)),
  prim: { n: 10, a0: 1.42, a1: 0.5, len: f => lerp(0.24, 0.35, Math.sin(f * 2.4)), w: 0.027 }, ns: 16,
  tail: { n: 9, spread: 0.3, root: 0.03, w: 0.021, len: () => 0.15, color: () => c.back },
  legs: { x: 0.02, y: -0.03, z: -0.12, len: 0.4, r: 0.006, foot: 0.09, toe: 0.007, color: c.leg },
});
export const flyers = { gull: () => flyBird(GULL), frigate: () => flyBird(FRIGATE), puffin: () => flyBird(PUFFIN), heron: () => flyBird(heronFly(HERON_BLUE)), egret: () => flyBird(heronFly(HERON_WHITE)) };

function perchGull() {
  const b = new Builder();
  const neckW = q => { const v = smooth(0.225, 0.285, q[1] + (q[2] - 0.1) * 0.4); return q[2] > 0.02 ? [P.body, P.neck, v] : P.body; };
  b.loft({ keys: [{ p: [0, 0.152, -0.2], w: 0.02, h: 0.014 }, { p: [0, 0.158, -0.15], w: 0.045, h: 0.034, d: 0.036 }, { p: [0, 0.165, -0.07], w: 0.069, h: 0.055, d: 0.061 }, { p: [0, 0.178, 0.01], w: 0.077, h: 0.062, d: 0.069 }, { p: [0, 0.204, 0.076], w: 0.07, h: 0.058, d: 0.06 }, { p: [0, 0.245, 0.111], w: 0.049, h: 0.045, d: 0.044 }, { p: [0, 0.288, 0.123], w: 0.037, h: 0.037 }, { p: [0, 0.32, 0.136], w: 0.032, h: 0.032 }, { p: [0, 0.336, 0.145], w: 0.016, h: 0.018 }],
    seg: 30, nv: 24, color: (t, a, q, s) => mix(WHITE, mantle, smooth(0.35, 0.65, s) * smooth(0.075, 0.03, q[2]) * smooth(-0.17, -0.13, q[2])), bone: neckW, kind: KIND.feather, amt: 1.05, rough: 0.82 });
  HEADS.gull(b, P.head, [0, 0.327, 0.15]);
  const grey = i => t => mix(scaleC(mantle, 0.94 + 0.1 * i), WHITE, smooth(0.86, 0.96, t)), blk = t => t > 0.93 ? WHITE : BLACK;
  folded(b, {
    keys: [{ p: [0.046, 0.228, 0.094], w: 0.004, h: 0.006 }, { p: [0.057, 0.221, 0.078], w: 0.014, h: 0.027 }, { p: [0.066, 0.21, 0.05], w: 0.02, h: 0.042, d: 0.046 }, { p: [0.068, 0.198, -0.01], w: 0.02, h: 0.05, d: 0.044 }, { p: [0.056, 0.19, -0.09], w: 0.017, h: 0.042, d: 0.034 }, { p: [0.036, 0.182, -0.16], w: 0.012, h: 0.026, d: 0.022 }, { p: [0.02, 0.177, -0.21], w: 0.006, h: 0.012 }],
    color: (t, a, q, s) => mix(mantle, WHITE, smooth(0.62, 0.7, t) * smooth(0.82, 0.74, t) * smooth(0.2, -0.3, s) * 0.9),
    tips: [
      ...[0, 1, 2, 3].map(i => ({ from: [0.06 - i * 0.004, 0.205 - i * 0.012, -0.06], to: [0.034 - i * 0.003, 0.186 - i * 0.006, -0.19 - i * 0.012], w: 0.017, sag: 0.008, color: grey(i / 4) })),
      ...[0, 1, 2, 3, 4].map(i => ({ from: [0.034, 0.18 - i * 0.003, -0.13], to: [0.004 + i * 0.002, 0.171 - i * 0.004, -0.315 + i * 0.021], w: 0.0105, sag: 0.007, color: blk })),
    ],
  });
  tailFan(b, { tail: { n: 9, spread: 0.14, root: 0.02, w: 0.014, len: () => 0.11, color: () => WHITE } }, [0, 0.154, -0.16], P.tail);
  legs(b, { hip: [0.03, 0.115, -0.012], knee: [0.066, -0.03], foot: 0.0, r: 0.0046, toe: 0.052, web: true, color: hex('#d39d96'), thigh: [[0.15, -0.012, 0.026], [0.122, -0.012, 0.021], [0.098, -0.018, 0.009]], thighColor: WHITE });
  return { geometry: b.geometry(), bones: perchBones({ body: [0, 0.16, 0], neck: [0, 0.225, 0.095], neck2: [0, 0.275, 0.12], head: [0, 0.305, 0.13], hip: [0.03, 0.115, -0.012], tail: [0, 0.154, -0.16] }) };
}
function perchPuffin() {
  const b = new Builder();
  b.loft({ keys: [{ p: [0, 0.062, -0.095], w: 0.022, h: 0.016 }, { p: [0, 0.075, -0.062], w: 0.05, h: 0.036, d: 0.038 }, { p: [0, 0.105, -0.018], w: 0.067, h: 0.054, d: 0.058 }, { p: [0, 0.145, 0.012], w: 0.067, h: 0.055, d: 0.058 }, { p: [0, 0.185, 0.026], w: 0.054, h: 0.048 }, { p: [0, 0.215, 0.032], w: 0.043, h: 0.041 }, { p: [0, 0.235, 0.036], w: 0.036, h: 0.036 }],
    seg: 26, nv: 26, color: (t, a, q, s) => mix(WHITE, BLACK, Math.max(smooth(-0.05, 0.12, s), smooth(0.188, 0.198, q[1] - q[2] * 0.12))), bone: q => [P.body, P.neck, smooth(0.18, 0.22, q[1])], kind: KIND.feather, amt: 0.8, rough: 0.8 });
  HEADS.puffin(b, P.head, [0, 0.25, 0.058]);
  folded(b, {
    keys: [{ p: [0.04, 0.186, 0.018], w: 0.004, h: 0.005 }, { p: [0.05, 0.174, 0.008], w: 0.009, h: 0.018 }, { p: [0.0585, 0.152, -0.008], w: 0.0105, h: 0.026, d: 0.024 }, { p: [0.06, 0.122, -0.036], w: 0.0105, h: 0.025, d: 0.022 }, { p: [0.045, 0.094, -0.076], w: 0.009, h: 0.018, d: 0.015 }, { p: [0.02, 0.076, -0.12], w: 0.004, h: 0.008 }], color: (t, a, q, s) => mix(BLACK, hex('#2c2a2a'), smooth(0.3, -0.6, s)), fs: 0.8,
    tips: [0, 1, 2, 3].map(i => ({ from: [0.046, 0.098 - i * 0.004, -0.066], to: [0.006 + i * 0.004, 0.07 - i * 0.003, -0.146 + i * 0.013], w: 0.0095, color: () => hex('#202125') })),
  });
  tailFan(b, { tail: { n: 7, spread: 0.3, root: 0.016, w: 0.011, len: () => 0.045, color: () => BLACK } }, [0, 0.064, -0.085], P.tail);
  legs(b, { hip: [0.028, 0.062, -0.012], knee: [0.034, -0.012], foot: 0.002, r: 0.0056, toe: 0.042, web: true, back: 0.2, color: hex('#e2601a') });
  return { geometry: b.geometry(), bones: perchBones({ body: [0, 0.09, -0.01], neck: [0, 0.195, 0.028], neck2: [0, 0.215, 0.032], head: [0, 0.232, 0.04], hip: [0.028, 0.062, -0.012], tail: [0, 0.064, -0.085] }) };
}
function perchHeron(c) {
  const b = new Builder();
  b.loft({ keys: [{ p: [0, 0.47, -0.22], w: 0.02, h: 0.016 }, { p: [0, 0.495, -0.16], w: 0.05, h: 0.036, d: 0.042 }, { p: [0, 0.535, -0.06], w: 0.077, h: 0.062, d: 0.07 }, { p: [0, 0.59, 0.04], w: 0.074, h: 0.066, d: 0.074 }, { p: [0, 0.65, 0.105], w: 0.05, h: 0.05, d: 0.058 }, { p: [0, 0.69, 0.13], w: 0.034, h: 0.034 }],
    seg: 26, nv: 20, color: (t, a, q, s) => mix(c.belly, c.back, smooth(-0.1, 0.3, s)), bone: P.body, kind: KIND.feather, amt: 1.4, rough: 0.8 });
  // the S of the neck
  b.loft({ keys: [{ p: [0, 0.655, 0.105], w: 0.04, h: 0.044 }, { p: [0, 0.71, 0.15], w: 0.03, h: 0.034 }, { p: [0, 0.765, 0.172], w: 0.024, h: 0.026 }, { p: [0, 0.82, 0.155], w: 0.021, h: 0.022 }, { p: [0, 0.875, 0.118], w: 0.019, h: 0.02 }, { p: [0, 0.93, 0.098], w: 0.0175, h: 0.018 }, { p: [0, 0.975, 0.112], w: 0.017, h: 0.0175 }, { p: [0, 1.0, 0.14], w: 0.018, h: 0.018 }],
    seg: 34, nv: 16, color: (t, a, q, s) => c.plume && s < -0.55 ? mix(c.belly, c.crown, noise2(q[1] * 90, 3) > 0.55 ? 0.85 : 0) : mix(c.neck, c.belly, 0.15), bone: q => q[1] < 0.77 ? [P.body, P.neck, smooth(0.665, 0.735, q[1])] : q[1] < 0.93 ? [P.neck, P.neck2, smooth(0.8, 0.87, q[1])] : [P.neck2, P.head, smooth(0.955, 0.99, q[1])], kind: KIND.feather, amt: 0.9, rough: 0.82 });
  HEADS.heron(c)(b, P.head, [0, 1.006, 0.165]);
  // breast plumes
  for (let i = 0; i < 7; i++) { const s = i - 3; b.blade({ from: [s * 0.007, 0.7 - Math.abs(s) * 0.006, 0.165 - Math.abs(s) * 0.004], to: [s * 0.011, 0.57 + Math.abs(s) * 0.012, 0.158], wide: [1, 0, 0], up: [0, 0, 1], sag: 0.012, w: t => 0.0055 * (1 - t) + 0.0006, seg: 6, nw: 2, color: c.belly, bone: P.body }); }
  const g = i => t => mix(c.back, scaleC(c.back, 0.75 + 0.1 * i), t);
  folded(b, {
    keys: [{ p: [0.036, 0.665, 0.118], w: 0.005, h: 0.007 }, { p: [0.05, 0.65, 0.1], w: 0.014, h: 0.027 }, { p: [0.068, 0.625, 0.065], w: 0.02, h: 0.046 }, { p: [0.073, 0.58, -0.02], w: 0.021, h: 0.058 }, { p: [0.06, 0.535, -0.11], w: 0.018, h: 0.047 }, { p: [0.036, 0.5, -0.19], w: 0.011, h: 0.027 }, { p: [0.018, 0.482, -0.235], w: 0.005, h: 0.01 }], fs: 1.7,
    color: (t, a, q, s) => mix(c.back, c.flight, smooth(-0.35, -0.7, s) * smooth(0.15, 0.4, t) * 0.9),
    tips: [...[0, 1, 2, 3, 4].map(i => ({ from: [0.064 - i * 0.004, 0.57 - i * 0.012, -0.06], to: [0.034 - i * 0.003, 0.5 - i * 0.012, -0.22 - i * 0.004], w: 0.019, sag: 0.01, color: g(i) })), ...[0, 1, 2].map(i => ({ from: [0.034, 0.51 - i * 0.006, -0.14], to: [0.01, 0.462 - i * 0.004, -0.27 + i * 0.02], w: 0.014, color: () => c.flight }))],
  });
  tailFan(b, { tail: { n: 7, spread: 0.12, root: 0.02, w: 0.016, len: () => 0.1, color: () => c.back } }, [0, 0.475, -0.2], P.tail);
  legs(b, { hip: [0.032, 0.5, -0.03], knee: [0.235, -0.055], foot: -0.02, r: 0.0062, toe: 0.085, back: 0.7, color: c.leg, thigh: [[0.54, -0.03, 0.036], [0.47, -0.033, 0.026], [0.41, -0.042, 0.015], [0.365, -0.047, 0.007]], thighColor: mix(c.back, c.belly, 0.5) });
  return { geometry: b.geometry(), bones: perchBones({ body: [0, 0.54, -0.02], neck: [0, 0.69, 0.13], neck2: [0, 0.835, 0.145], head: [0, 0.98, 0.118], hip: [0.032, 0.5, -0.03], tail: [0, 0.475, -0.2] }) };
}
export const perchers = { gull: perchGull, puffin: perchPuffin, heron: () => perchHeron(HERON_BLUE), egret: () => perchHeron(HERON_WHITE) };
