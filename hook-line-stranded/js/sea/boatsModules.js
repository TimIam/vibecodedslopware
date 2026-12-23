// The bolt-on modules. Each takes (k, spot, env): k the module Kit, spot {x,y,z,ry,s}, env from the hull builder.
import { V, rectProf } from './boatsKit.js';
import { hw, lantern, crate, coil, mast, shroud, pennant, rail } from './boatsParts.js';
import { lerp, clamp } from '../core/util.js';

const at = (k, s, fn) => k.group(s.x, s.y, s.z, s.ry || 0, 0, 0, s.s || 1, fn);
export const box = (k, mat, x, y, z, w, h, l, o) => k.group(x, y, z, o?.ry || 0, o?.rx || 0, o?.rz || 0, 1, () => k.box(mat, w, h, l, o));

export function livewell(k, s, env) {
  at(k, s, () => {
    const w = 1.05, l = 0.66, h = 0.62, c = 0xe3e6e2;
    for (const q of [1, -1]) { box(k, 'metal', 0, h / 2, q * (l / 2 - 0.03), w, h, 0.06, { color: c, paint: 1, wear: 0.2, bevel: 0.02 }); box(k, 'metal', q * (w / 2 - 0.03), h / 2, 0, 0.06, h, l - 0.1, { color: c, paint: 1, wear: 0.2 }); }
    box(k, 'metal', 0, 0.05, 0, w - 0.05, 0.05, l - 0.05, { color: 0x2f6f86, paint: 1, wear: 0 }); box(k, 'metal', 0, h * 0.42, l / 2 + 0.004, w * 0.96, 0.10, 0.012, { color: 0x1f5f86, paint: 1, wear: 0.3 });
    k.push('water', [-w / 2 + .05, h - .10, -l / 2 + .05, -w / 2 + .05, h - .10, l / 2 - .05, w / 2 - .05, h - .10, l / 2 - .05, w / 2 - .05, h - .10, -l / 2 + .05], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 0, 0, 1, 1, 1, 1, 0], [0, 1, 2, 0, 2, 3]);
    k.group(-w * 0.27, h + 0.14, -l / 2 + 0.05, 0, -1.05, 0, 1, () => box(k, 'metal', 0, 0, 0.28, w * 0.5, 0.035, l - 0.06, { color: c, paint: 1, wear: 0.15, bevel: 0.014 }));
    k.tube('metal', [[w / 2 - 0.12, 0.1, l / 2 + 0.03], [w / 2 - 0.12, h + 0.12, l / 2 + 0.03], [w / 2 - 0.16, h + 0.16, l / 2 - 0.06], [w / 2 - 0.2, h + 0.02, l / 2 - 0.14]], 0.022, { color: 0xc9ced2, paint: 0, wear: 0.05 }); k.tube('metal', [[w / 2 - 0.12, 0.12, l / 2 + 0.03], [w / 2 + 0.06, 0.03, l / 2 + 0.12], [w / 2 + 0.3, 0.025, 0.05], [w / 2 + 0.42, 0.025, -0.3]], 0.02, { color: 0x20303a, paint: 1, wear: 0 });
    // landing net leaning on it
    k.tube('wood', [[-w / 2 - 0.05, 0.0, l / 2 + 0.12], [-w / 2 + 0.05, 1.25, l / 2 - 0.02]], 0.014, { color: 0xa87840, wear: 0.3 }); const R = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * 6.283; R.push([-w / 2 + 0.07 + Math.cos(a) * 0.2, 1.47 + Math.sin(a) * 0.23, l / 2 - 0.05]); } k.tube('metal', R, 0.009, { color: 0xb9bec2, paint: 0, wear: 0.1, segs: 5 }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; k.rope([R[i * 2], [-w / 2 + 0.07 + Math.cos(a) * 0.13, 1.40 + Math.sin(a) * 0.15, l / 2 - 0.2], [-w / 2 + 0.07, 1.28, l / 2 - 0.33]], 0.0035, { segs: 3, color: 0x39704f }); }
  }); env.col(s.x, s.z, 0.52);
}
export function cold_hold(k, s, env) {
  at(k, s, () => {
    const w = 1.35, l = 0.8, h = 0.68, c = 0xeef0ec; box(k, 'metal', 0, h / 2, 0, w, h, l, { color: c, paint: 1, wear: 0.26, bevel: 0.05 }); box(k, 'metal', 0, h + 0.075, 0, w + 0.05, 0.13, l + 0.05, { color: 0x2c6f8d, paint: 1, wear: 0.28, bevel: 0.045 }); box(k, 'metal', 0, h + 0.004, 0, w - 0.03, 0.025, l - 0.03, { color: 0x111111, paint: 1, wear: 0 });
    for (const q of [-0.36, 0.36]) { box(k, 'metal', q * w, h - 0.02, l / 2 + 0.02, 0.055, 0.17, 0.03, { color: 0x17191b, paint: 1, wear: 0.05 }); box(k, 'metal', q * w, h + 0.06, l / 2 + 0.038, 0.07, 0.06, 0.03, { color: 0xc9ced2, paint: 0, wear: 0.05 }); }
    for (const q of [1, -1]) { k.tube('rope', [[q * (w / 2 + .02), h * .72, -.16], [q * (w / 2 + .10), h * .55, -.08], [q * (w / 2 + .10), h * .55, .08], [q * (w / 2 + .02), h * .72, .16]], 0.014, { segs: 6, color: 0xdad5c2 }); for (const f of [1, -1]) box(k, 'metal', q * w * 0.42, 0.02, f * l * 0.4, 0.12, 0.05, 0.1, { color: 0x1c1c1c, paint: 1, wear: 0 }); }
    box(k, 'metal', 0, h * 0.52, l / 2 + 0.006, 0.46, 0.17, 0.012, { color: 0x2c6f8d, paint: 1, wear: 0.4 }); k.tube('metal', [[-w / 2 + .1, .1, l / 2], [-w / 2 + .1, .1, l / 2 + .05]], 0.025, { color: 0x222222, paint: 1, wear: 0 });
  }); env.col(s.x - Math.cos(s.ry || 0) * 0.35, s.z + Math.sin(s.ry || 0) * 0.35, 0.42); env.col(s.x + Math.cos(s.ry || 0) * 0.35, s.z - Math.sin(s.ry || 0) * 0.35, 0.42);
}
export function galley(k, s, env) {
  at(k, s, () => {
    const w = 1.25, l = 0.62, h = 0.84; box(k, 'wood', 0, h / 2, 0, w, h, l, { color: 0x3f6b62, paint: 1, wear: 0.45 }); for (const q of [-0.25, 0.25]) { box(k, 'wood', q * w, h * 0.45, l / 2 + 0.008, w * 0.44, h * 0.72, 0.02, { color: 0x4f7f74, paint: 1, wear: 0.4 }); k.group(q * w * 0.4, h * 0.6, l / 2 + 0.035, 0, 0, 0, 1, () => k.ball('metal', 0.017, { color: 0xb8872e, paint: 0, wear: 0, segs: 7 })); }
    box(k, 'wood', 0, h + 0.022, 0, w + 0.06, 0.044, l + 0.06, { color: 0xb98a55, wear: 0.25 }); if (!hw(k, 'stove', -0.3, h + 0.044, 0)) box(k, 'metal', -0.3, h + 0.09, 0, 0.5, 0.1, 0.42, { color: 0x222426, paint: 0.6, wear: 0.3 });
    // pot, pan, board, mug
    k.at(-0.42, h + 0.155, 0.0); k.lathe('metal', [[0, 0], [0.105, 0], [0.115, 0.02], [0.115, 0.15], [0.122, 0.155], [0.108, 0.155], [0.106, 0.03], [0, 0.03]], { color: 0xa4563a, paint: 0, wear: 0.08, segs: 18 }); k.at(0, 0.10, 0); k.cyl('metal', 0.105, 0.012, { color: 0x8a4a1c, paint: 1, wear: 0, segs: 16 }); k.end(); k.end();
    box(k, 'wood', 0.3, h + 0.058, 0.02, 0.36, 0.025, 0.24, { color: 0xd0a66c, wear: 0.15, ry: 0.15 }); k.at(0.5, h + 0.044, -0.18); k.lathe('metal', [[0, 0], [0.042, 0], [0.044, 0.09], [0.038, 0.09], [0.036, 0.01], [0, 0.01]], { color: 0x2d5f8a, paint: 1, wear: 0.1, segs: 12 }); k.end();
    // back board with a shelf, pans on hooks, flue
    for (const q of [-1, 1]) k.beam('wood', [q * (w / 2 - 0.03), h, -l / 2 + 0.03], [q * (w / 2 - 0.03), h + 1.0, -l / 2 + 0.03], 0.05, 0.05, { color: 0x8a6a44, wear: 0.4 }); box(k, 'wood', 0, h + 0.62, -l / 2 + 0.08, w, 0.025, 0.17, { color: 0xa98254, wear: 0.4 }); k.beam('wood', [-w / 2, h + 0.98, -l / 2 + 0.03], [w / 2, h + 0.98, -l / 2 + 0.03], 0.05, 0.05, { color: 0x8a6a44, wear: 0.4 });
    for (let i = 0; i < 5; i++) { k.at(-0.45 + i * 0.2, h + 0.635, -l / 2 + 0.09); k.lathe('metal', [[0, 0], [0.036, 0], [0.036, 0.09], [0.026, 0.11], [0.03, 0.115], [0.03, 0.135], [0, 0.135]], { color: [0xa4281d, 0xd59a1c, 0x3c5a34, 0xdedacb, 0x5a2c1a][i], paint: 1, wear: 0.1, segs: 10 }); k.end(); }
    for (let i = 0; i < 3; i++) { const r = 0.09 + i * 0.022; k.at(-0.02 + i * 0.27, h + 0.42 - i * 0.02, -l / 2 + 0.07, 0, Math.PI / 2); k.lathe('metal', [[0, 0], [r * 0.8, 0], [r, 0.035], [r - 0.006, 0.035], [r * 0.78, 0.007], [0, 0.007]], { color: i ? 0x26282a : 0xa4563a, paint: i ? 0.7 : 0, wear: 0.12, segs: 16 }); k.end(); k.beam('metal', [-0.02 + i * 0.27, h + 0.42 + r, -l / 2 + 0.07], [-0.02 + i * 0.27, h + 0.605, -l / 2 + 0.07], 0.018, 0.008, { color: 0x26282a, paint: 0.7, wear: 0.1 }); }
    k.tube('metal', [[-w / 2 + 0.1, h + 0.04, -0.2], [-w / 2 + 0.1, h + 1.25, -0.2]], 0.05, { color: 0x4a4d50, paint: 0.5, wear: 0.5, segs: 10 }); k.at(-w / 2 + 0.1, h + 1.25, -0.2); k.lathe('metal', [[0.05, 0], [0.05, 0.05], [0.10, 0.06], [0.02, 0.13], [0, 0.13]], { color: 0x4a4d50, paint: 0.5, wear: 0.5, segs: 10 }); k.end();
  }); env.col(s.x - Math.cos(s.ry || 0) * 0.32, s.z + Math.sin(s.ry || 0) * 0.32, 0.36); env.col(s.x + Math.cos(s.ry || 0) * 0.32, s.z - Math.sin(s.ry || 0) * 0.32, 0.36);
}
export function fish_finder(k, s, env) {
  at(k, s, () => {
    const h = s.h ?? 1.18; if (h > 0.2) { k.at(0, 0, 0); k.lathe('metal', [[0, 0], [0.12, 0], [0.12, 0.015], [0.035, 0.05], [0.026, 0.1], [0.026, h], [0, h]], { color: 0x8d9298, paint: 0, wear: 0.15, segs: 12 }); k.end(); env.col(s.x, s.z, 0.1); }
    k.group(0, h + 0.13, 0, Math.PI, -0.22, 0, 1, () => { box(k, 'metal', 0, 0, 0, 0.42, 0.28, 0.09, { color: 0x1b1f22, paint: 1, wear: 0.06, bevel: 0.022 }); k.push('screen', [-.165, -.095, .0465, .115, -.095, .0465, .115, .105, .0465, -.165, .105, .0465], Array(4).fill([0, 0, 1]).flat(), [0, 0, 1, 0, 1, 1, 0, 1], [0, 1, 2, 0, 2, 3], { uvr: false }); for (let i = 0; i < 4; i++) k.group(.16, .08 - i * .05, .045, 0, Math.PI / 2, 0, 1, () => k.cyl('metal', .013, .012, { color: i ? 0x9aa0a4 : 0xc4431c, paint: 1, wear: 0, segs: 8 })); });
    k.tube('metal', [[0, h + 0.02, 0], [0.04, h - 0.2, 0.05], [0.03, 0.05, 0.05], [0.2, 0.02, 0.2]], 0.008, { color: 0x111111, paint: 1, wear: 0, segs: 5 });
  });
  if (s.pod) { const p = s.pod; k.tube('metal', [[p[0], p[1] + 0.35, p[2]], [p[0], -0.45, p[2]]], 0.02, { color: 0xc9ced2, paint: 0, wear: 0.05 }); k.at(p[0], -0.5, p[2]); k.ball('metal', 0.07, { color: 0x17191b, paint: 1, wear: 0, sy: 0.6 }); k.end(); }
}
export function outriggers(k, s, env) { // s.x half-breadth of the mounts
  const L = s.len || 6; for (const q of [1, -1]) { const b = V(q * s.x, s.y, s.z), d = V(q * 0.66, 0.70, -0.30).normalize(), e = b.clone().addScaledVector(d, L), P = t => b.clone().addScaledVector(d, L * t).add(V(0, -0.35 * t * t, 0));
    k.at(b.x, b.y - 0.02, b.z); k.lathe('metal', [[0, 0], [0.09, 0], [0.09, 0.02], [0.05, 0.05], [0.045, 0.16], [0, 0.17]], { color: 0xc9ced2, paint: 0, wear: 0.06, segs: 12 }); k.end(); k.tube('metal', [P(0), P(0.12)], 0.034, { color: 0xc9ced2, paint: 0, wear: 0.06, segs: 9 }); k.tube('metal', Array.from({ length: 10 }, (_, i) => P(0.02 + i / 9 * 0.98)), t => 0.026 - t * 0.017, { color: 0xe8e6dc, paint: 1, wear: 0.04, segs: 7, curve: false });
    for (const f of [0.33, 0.62, 0.97]) { const p = P(f); k.at(p.x, p.y, p.z); k.ball('metal', 0.026, { color: f > 0.9 ? 0xc4431c : 0xb8872e, paint: f > 0.9 ? 1 : 0, wear: 0, segs: 7 }); k.end(); }
    k.sag([b.x, b.y + 0.12, b.z], P(0.62).toArray(), 0.28, 0.004, { segs: 4, color: 0xd8d8c8 }); k.sag(P(0.62).toArray(), P(0.97).toArray(), 0.12, 0.004, { segs: 4, color: 0xd8d8c8 }); k.tube('metal', [P(0.42), [b.x * 0.86, b.y + 1.0, b.z + 0.8], [b.x * 0.86, b.y - 0.0, b.z + 0.9]].slice(0, 2), 0.005, { color: 0x4a4d50, paint: .3, wear: 0, segs: 4 }); k.tube('metal', [[b.x * 0.86, b.y - 0.04, b.z + 0.8], [b.x * 0.86, b.y + 1.0, b.z + 0.8]], 0.02, { color: 0xc9ced2, paint: 0, wear: 0.05, segs: 7 }); }
}
export function rod_holders(k, s, env) {
  at(k, s, () => {
    const n = s.n || 4, w = 0.26 * (n - 1); for (const q of [-1, 1]) k.beam('metal', [q * (w / 2 + 0.05), 0, 0], [q * (w / 2 + 0.05), 0.84, 0], 0.035, 0.035, { color: 0xc9ced2, paint: 0, wear: 0.1, bevel: 0.008 }); for (const y of [0.42, 0.80]) k.beam('metal', [-w / 2 - 0.1, y, 0], [w / 2 + 0.1, y, 0], 0.035, 0.035, { color: 0xc9ced2, paint: 0, wear: 0.1, bevel: 0.008 });
    for (let i = 0; i < n; i++) { const x = -w / 2 + i * 0.26, lean = -0.16; k.group(x, 0.34, 0.04, 0, lean, 0, 1, () => { k.tube('metal', [[0, 0, 0], [0, 0.55, 0]], 0.031, { color: 0x24282b, paint: 1, wear: 0.1, segs: 10 }); const c = [0x1f4a72, 0xa4281d, 0x24282b, 0x2f5c44, 0x8a5a14][i % 5], bend = (k.r() - 0.5) * 0.1;
        k.tube('metal', [[0, 0.06, 0], [0, 0.95, 0]], 0.017, { color: 0x2a221c, paint: 1, wear: 0, segs: 8 }); k.tube('metal', [[0, 0.95, 0], [bend * 0.3, 1.9, 0], [bend, 2.75, -0.05]], t => 0.0105 - t * 0.0075, { color: c, paint: 1, wear: 0.02, segs: 6 }); for (const f of [1.15, 1.5, 1.85, 2.2, 2.55]) { k.at(bend * (f - 1) * 0.4, f, 0.018, 0, Math.PI / 2); k.lathe('metal', [[0.014, 0], [0.017, 0], [0.017, 0.004], [0.014, 0.004]], { color: 0xc9ced2, paint: 0, wear: 0, segs: 8 }); k.end(); }
        if (!hw(k, 'reel', 0, 0.72, 0.02, 0, 1)) { k.at(-0.045, 0.72, 0.07, 0, 0, -Math.PI / 2); k.cyl('metal', 0.045, 0.09, { color: 0xb8872e, paint: 0, wear: 0.05, segs: 12 }); k.end(); } }); }
  }); const c = Math.cos(s.ry || 0), q = Math.sin(s.ry || 0); for (const o of [-0.3, 0, 0.3]) env.col(s.x + c * o, s.z - q * o, 0.12);
}
export function fighting_chair(k, s, env) { at(k, s, () => { if (!hw(k, 'chair', 0, 0, 0)) { box(k, 'wood', 0, 0.5, 0, 0.6, 0.08, 0.55, { color: 0xb08250 }); k.cyl('metal', 0.06, 0.5, { color: 0xc9ced2, paint: 0 }); } }); env.col(s.x, s.z, 0.42); }
export function crane(k, s, env) {
  const h = s.h || 2.6, r = s.reach || 2.6; at(k, s, () => {
    k.lathe('metal', [[0, 0], [0.24, 0], [0.24, 0.03], [0.13, 0.06], [0.12, 0.35], [0.10, 0.42], [0.085, h], [0.10, h + 0.02], [0.10, h + 0.1], [0, h + 0.12]], { color: 0xd59a1c, paint: 1, wear: 0.42, segs: 14 }); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; k.at(Math.cos(a) * 0.2, 0.03, Math.sin(a) * 0.2); k.cyl('metal', 0.018, 0.022, { color: 0x6a6d70, paint: 0, wear: 0.4, segs: 6 }); k.end(); }
    const e = V(0, h + 0.55, r), a = V(0, h - 0.12, 0.05), d = e.clone().sub(a), P = t => a.clone().addScaledVector(d, t), oo = { color: 0xd59a1c, paint: 1, wear: 0.42 }; k.beam('metal', a.clone(), e.clone(), 0.09, 0.15, { ...oo, bevel: 0.012 }); k.beam('metal', [0, h - 0.95, 0.09], P(0.48).toArray(), 0.055, 0.055, oo); k.tube('metal', [[0, h - 0.85, 0.12], P(0.40).add(V(0, -0.05, 0))], 0.022, { color: 0xc9ced2, paint: 0, wear: 0.03 }); for (const f of [0.3, 0.55, 0.8]) k.beam('metal', P(f).add(V(-.06, 0, 0)), P(f).add(V(.06, 0, 0)), 0.05, 0.17, { color: 0x1b1d1f, paint: 1, wear: 0.3 });
    k.at(-0.03, e.y - 0.02, e.z - 0.03, 0, 0, -Math.PI / 2); k.lathe('metal', [[0, 0], [0.10, 0], [0.10, 0.012], [0.08, 0.02], [0.08, 0.04], [0.10, 0.048], [0.10, 0.06], [0, 0.06]], { color: 0x3a3d40, paint: 0.4, wear: 0.4, segs: 14 }); k.end();
    if (!hw(k, 'winch', 0, 0.72, -0.24, 0, 0.42)) { k.at(-0.15, 0.9, -0.2, 0, 0, -Math.PI / 2); k.cyl('metal', 0.09, 0.3, { color: 0x8d9298, paint: 0 }); k.end(); }
    k.tube('metal', [[0, 0.95, -0.24], [0, h + 0.14, -0.11], P(0.04).add(V(0, .12, 0)), e.clone().add(V(0, 0.09, 0)), e.clone().add(V(0, 0, 0.09))], 0.007, { color: 0x7a7d80, paint: 0, wear: 0.3, segs: 5, curve: false }); const drop = s.drop || 1.35, hy = e.y - drop; k.tube('metal', [e.clone().add(V(0, 0, 0.09)), [0, hy, e.z + 0.09]], 0.007, { color: 0x7a7d80, paint: 0, wear: 0.3, segs: 5 }); if (!hw(k, 'hook', 0, hy, e.z + 0.09)) { k.at(0, hy - 0.1, e.z + 0.09); k.cyl('metal', 0.05, 0.12, { color: 0x3a3d40, paint: .5 }); k.end(); }
    if (s.net) { const y0 = hy - 0.3, z = e.z + 0.09; for (let i = 0; i < 12; i++) { const A = i / 12 * 6.283, c = Math.cos(A), q = Math.sin(A); k.rope([[0, y0, z], [c * 0.16, y0 - 0.25, z + q * 0.16], [c * 0.27, y0 - 0.55, z + q * 0.27], [c * 0.16, y0 - 0.82, z + q * 0.16], [0, y0 - 0.88, z]], 0.006, { segs: 4, color: 0x2f7a62 }); } for (const [q, R] of [[0.25, 0.16], [0.42, 0.235], [0.58, 0.27], [0.73, 0.23]]) k.rope(Array.from({ length: 13 }, (_, i) => [Math.cos(i / 12 * 6.283) * R, y0 - q, z + Math.sin(i / 12 * 6.283) * R]), 0.005, { segs: 4, curve: false, color: 0x2f7a62 }); }
  }); env.col(s.x, s.z, 0.26);
}
export function trophy_mast(k, s, env) {
  const h = s.h || 4.2; const top = mast(k, s.x, s.y, s.z, h, 0.055, { color: 0x6a3f20 }); env.col(s.x, s.z, 0.1);
  const cs = [0xc23a24, 0xe0a72a, 0x2c6f8d, 0xeee6d2, 0x2f7a55]; k.at(s.x, s.y + h * 0.60, s.z, s.ry || 0); k.tube('wood', [[-0.75, 0, 0.07], [0.75, 0, 0.07]], 0.028, { color: 0x6a3f20, wear: 0.2 }); k.tube('rope', [[-0.06, -0.05, 0], [0.06, 0.05, 0.10], [-0.06, 0.05, 0.10], [0.06, -0.05, 0]], 0.012, { segs: 5 });
  // dried tails of the big ones, and a bill
  for (let q = 0; q < 4; q++) { const x = -0.6 + q * 0.4, S = [0.34, 0.46, 0.40, 0.30][q], c = [0x2d4152, 0x3b3a45, 0x5a4a34, 0x37505a][q]; k.rope([[x, 0, 0.07], [x, -0.16, 0.08]], 0.006, { segs: 4 }); for (const m of [1, -1]) k.grid('metal', 9, 4, (i, j) => { const t = i / 9, u = j / 4, w = (0.36 * (1 - t) + 0.05) * S, y = -0.16 - S * 0.30 - t * S * 0.72 - u * w * (1 - t * 0.2) * 0 + (u - 0.5) * w * 0.5; return [x + m * (0.02 + t * S * 0.78 + (u - .5) * -w * 0.75), y - t * t * 0.02 + (1 - t) * 0.12 * S, 0.08 + Math.sin(u * Math.PI) * 0.012 * (1 - t), t * S, u * w]; }, { color: c, paint: 1, wear: 0, flip: m < 0 });
    for (const m of [1, -1]) k.grid('metal', 9, 4, (i, j) => { const t = i / 9, u = j / 4, w = (0.36 * (1 - t) + 0.05) * S, y = -0.16 - S * 0.30 - t * S * 0.72 + (u - 0.5) * w * 0.5; return [x + m * (0.02 + t * S * 0.78 + (u - .5) * -w * 0.75), y - t * t * 0.02 + (1 - t) * 0.12 * S, 0.08 - Math.sin(u * Math.PI) * 0.012 * (1 - t), t * S, u * w]; }, { color: c, paint: 1, wear: 0, flip: m > 0 });
    k.tube('metal', [[x, -0.15, 0.08], [x, -0.17 - S * 0.4, 0.08]], t => 0.022 + t * 0.05 * S, { color: c, paint: 1, wear: 0, segs: 8 }); }
  k.end(); // pennant string to a point below
  const e = s.to || [s.x, s.y + 0.9, s.z - 2.4], n = 9; k.sag([top.x, top.y - 0.1, top.z], e, 0.12, 0.006, { segs: 4 }); for (let i = 1; i < n; i++) { const t = i / n, x = lerp(top.x, e[0], t), y = lerp(top.y - 0.1, e[1], t) - 0.48 * t * (1 - t), z = lerp(top.z, e[2], t), dz = (e[2] - top.z) / n * 0.62, dx = (e[0] - top.x) / n * 0.62, dy = (e[1] - top.y) / n * 0.62; k.grid('cloth', 3, 4, (a, b) => { const u = b / 4 - 0.5, v = a / 3; return [x + dx * u * (1 - v), y + dy * u * (1 - v) - v * 0.26, z + dz * u * (1 - v), b * 0.05, v * 0.2]; }, { color: cs[i % 5], uvr: false, surfFn: (a, b) => [a / 3 * 0.03, i * 0.37 + a * 0.1, 0, 1] }); }
  pennant(k, top.x, top.y - 0.02, top.z - 0.05, 0.9, 0.3, 0xc23a24);
}
export function lanterns(k, s, env) { // s.lines: [[a,b,n],...] strings; s.posts: hanging points
  for (const [a, b, n, d = 0.25] of s.lines || []) { k.sag(a, b, d, 0.008, { segs: 5, color: 0x3a3024 }); for (let i = 1; i <= n; i++) { const t = i / (n + 1), p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - d * 4 * t * (1 - t), lerp(a[2], b[2], t)]; lantern(k, p[0], p[1] - 0.32, p[2], 0.95); env.lamps.push(p); } }
  for (const p of s.posts || []) { lantern(k, p[0], p[1] - 0.32, p[2], p[3] || 1.1); env.lamps.push(p); }
}
// A carved and gilded anglerfish that lights the way with its own lure.
export function figurehead(k, s, env) {
  if (hw(k, 'angler', s.x, s.y, s.z, 0, s.s || 1, {}, s.rx || 0)) { const S = s.s || 1; env.lamps.push([s.x, s.y + 0.75 * S, s.z + 0.95 * S]); return; }
  at(k, s, () => { k.at(0, 0, 0.3, 0, Math.PI / 2); k.lathe('wood', [[0, -.5], [.12, -.4], [.3, -.1], [.34, .15], [.2, .4], [0, .45]], { color: 0xc79a3a, paint: 1, wear: 0.3 }); k.end(); });
}
