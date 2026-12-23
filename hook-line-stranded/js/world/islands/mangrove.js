// MANGROVE HOLLOW. Mud banks cut by tidal creeks, a crooked mossy pier under an arch of boughs, a bait shack on
// stilts, a boardwalk through the root maze, and the Old Lady: an ancient tree standing on a cage of roots.
import * as THREE from 'three';
import { ISLAND_BY_ID } from '../../data/islands.js';
import { rng, fbm, noise2, lerp, clamp, smooth } from '../../core/util.js';
import { createVendor } from '../../characters/vendors.js';
import { Batch, V, xf, along, curve, canvasTex, instanced } from './mangrove_kit.js';
import { createTrees, geom } from './mangrove_trees.js';
import { boardwalk, shack, lantern, crabTrap, bucket, buoy, barrel, skiff, sign, signTexture, post, ropeWrap, ropeCoil, WOOD } from './mangrove_build.js';
import { horizon } from './mangrove_far.js';

// ---- the lie of the land -----------------------------------------------------------------------------------------
// banks: x, z, rx, rz, turn, top
const BANKS = [
  [0, 11, 15, 12, 0, 1.0], [-18, 13, 10, 8, 0.4, 0.75], [19, 9, 9, 13, -0.2, 0.85], [-4, -17, 18, 13, 0.15, 1.5], [16, -20, 11, 9, 0.5, 0.95],
  [-28, -6, 9, 8, 0.3, 0.7], [31, -8, 7, 9, 0, 0.6], [-30, 24, 6, 5, 0.6, 0.45], [31, 26, 6, 5, -0.4, 0.4], [-14, 34, 4.5, 3.2, 0.2, 0.25], [15, 35, 4.5, 3, 0.5, 0.28],
];
const CREEKS = [
  [[-44, 3], [-30, 5], [-19, 1.5], [-9, -2.5], [0, -3.2], [8, -3.5], [15, -7], [24, -8], [33, 3], [44, 4]],
  [[9, -3.5], [10.6, 3], [10.2, 10], [11.6, 17], [12, 26], [10, 36]],
  [[-9, -2.5], [-13, 4], [-10, 8]],
  [[-9.5, 27], [-12, 22.5], [-15, 19.5]],
];
function segDist(x, z, pts) {
  let d = 1e9;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], bx = pts[i + 1][0] - ax, bz = pts[i + 1][1] - az, t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz));
    d = Math.min(d, Math.hypot(x - ax - bx * t, z - az - bz * t));
  }
  return d;
}
function shape(x0, z0) {
  const x = x0 + (fbm(x0 * 0.09 + 3, z0 * 0.09 + 8, 3) - 0.5) * 7, z = z0 + (fbm(x0 * 0.09 + 31, z0 * 0.09 + 17, 3) - 0.5) * 7, r = Math.hypot(x0, z0);
  const bed = -1.0 - 0.5 * fbm(x0 * 0.12, z0 * 0.12, 3) - 3.0 * smooth(38, 57, r) - 1.4 * smooth(54, 76, r) - 8 * smooth(75, 210, r);
  let h = bed;
  for (const [bx, bz, rx, rz, a, top] of BANKS) {
    const c = Math.cos(a), s = Math.sin(a), dx = x - bx, dz = z - bz, q = Math.hypot((dx * c + dz * s) / rx, (-dx * s + dz * c) / rz);
    const e = top - (top + 2.6) * smooth(0.62, 1.42, q) - 6 * Math.max(0, q - 1.4), k = 0.5, m = clamp(0.5 + 0.5 * (e - h) / k); h = lerp(h, e, m) + k * m * (1 - m);
  }
  let w = 2.7; for (const c of CREEKS) { const d = segDist(x, z, c); h -= (h + 1.25) * (1 - smooth(w * 0.35, w * 1.35, d)) * (h > -1.25 ? 1 : 0); w = 2.1; }
  const land = smooth(-1.6, 0.2, h);
  h += (fbm(x0 * 0.35, z0 * 0.35, 4) - 0.5) * 0.62 * land + (fbm(x0 * 1.7 + 9, z0 * 1.7, 2) - 0.5) * 0.13 * land;
  h += 0.018 * Math.sin((x0 * 0.7 + z0 * 0.72 + fbm(x0 * 0.4, z0 * 0.4, 2) * 4) * 9) * (1 - smooth(0.1, 0.45, h)) * land;   // rippled mud
  h += (fbm(x0 * 0.2 + 70, z0 * 0.2, 4) - 0.5) * 0.8 * (1 - land);
  const flat = (cx, cz, rr, y) => { const k = 1 - smooth(rr * 0.5, rr, Math.hypot(x0 - cx, z0 - cz)); h = lerp(h, y + (h - y) * 0.15, k); };
  flat(0, 14, 5, 0.86); flat(0, 20.5, 3.6, 0.72); flat(-4, 17.5, 3.4, 0.84); flat(-4, -14, 6.5, 1.1); flat(-0.5, 4, 3, 0.8); flat(18, 6, 3.5, 0.72);
  return h;
}
// Baked on a grid: fine over the island, stretching out to sea. heightAt reads the same grid the mesh is made of.
function terrainGrid() {
  const ax = []; for (let v = 0; v <= 56; v += 0.5) ax.push(v); let v = 56, d = 0.7; while (v < 460) { v += d; d *= 1.17; ax.push(v); }
  const A = [...ax.slice(1).reverse().map(q => -q), ...ax], n = A.length, h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = shape(A[i], A[j]);
  const mid = (n - 1) / 2, find = q => { const s = Math.abs(q); if (s < 56) { const k = Math.floor(q / 0.5) + mid; return Math.min(n - 2, Math.max(0, k)); } let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; A[m] <= q ? lo = m : hi = m; } return lo; };
  const heightAt = (x, z) => { const i = find(x), j = find(z), u = clamp((x - A[i]) / (A[i + 1] - A[i])), w = clamp((z - A[j]) / (A[j + 1] - A[j])), k = j * n + i; return lerp(lerp(h[k], h[k + 1], u), lerp(h[k + n], h[k + n + 1], u), w); };
  return { A, n, h, heightAt };
}

export async function build(ctx) {
  const T0 = performance.now(), island = ISLAND_BY_ID.mangrove, group = new THREE.Group(); group.name = 'mangrove';
  const S = ctx.surfaces, F = ctx.flora, r = rng(2024), time = { value: 0 };
  const { A, n, h, heightAt: H } = terrainGrid();
  const decks = [], colliders = [], lights = [], ticks = [];

  // ---- structures ------------------------------------------------------------------------------------------------
  const b = new Batch(5);
  const PIER = [[0, 21, 1.02], [-0.7, 28.5, 1.1], [0.9, 36, 1.04], [-0.5, 44.5, 1.14], [0.7, 52.5, 1.06], [0.2, 60]];
  boardwalk(b, PIER, 2.3, H, { decks, seed: 4, moss: 0.62, rail: (s, sd, t) => (s === 1 && sd > 0) || (s === 2 && sd < 0) || (s === 3 && sd > 0) });
  boardwalk(b, [[-2.6, 62.1, 1.12], [2.9, 61.9]], 4.4, H, { decks, seed: 8, moss: 0.4, missing: 0, tall: 0.25 });           // the end platform
  boardwalk(b, [[-0.6, 5, 0.86], [-1.7, -2.6, 0.92], [-3.4, -9.4]], 1.7, H, { decks, seed: 11, moss: 0.7 });                 // over the creek to the Old Lady
  boardwalk(b, [[2.5, -13, 1.02], [8.5, -11.5, 0.94], [14.3, -7.8, 0.98], [17.6, -1.6, 0.92], [18.4, 4.4]], 1.6, H, { decks, seed: 15, moss: 0.8, missing: 0.06, rail: (s, sd) => s === 1 && sd > 0 });  // the tunnel
  boardwalk(b, [[14.6, 8.6, 0.88], [6.6, 10.4]], 1.6, H, { decks, seed: 19, moss: 0.5 });

  // shack: counter faces +X (the pier). Vendor at the listed spot, a step up from the mud.
  const FL = 1.36, SM = xf(-9.0, FL, 18.0, 0, Math.PI / 2, 0.006), sPorch = 2.7;
  decks.push({ x: -9.0 + sPorch / 2 - 0.05, z: 18, w: 6.4, l: sPorch + 0.1, yaw: Math.PI / 2, y: FL, surface: 'wood' });
  const { flames } = shack(group, b, SM, H, lights);
  boardwalk(b, [[-6.9, 21.6, 1.24], [-0.9, 27.2]], 1.5, H, { decks, seed: 23, moss: 0.5 });
  b.board('plank', xf(-5.75, FL - 0.22, 18.4, 0, 0, 0.12), 0.6, 0.05, 1.5, { tint: WOOD }); for (const z of [17.8, 19]) b.board('beam', xf(-5.75, FL - 0.69, z, 0, Math.PI / 2), 0.14, 0.9, 0.42);                                                 // step
  decks.push({ x: -5.75, z: 18.4, w: 0.6, l: 1.5, yaw: 0, y: FL - 0.19, surface: 'wood' });
  for (let i = 0; i < 9; i++) colliders.push({ x: -8.85, z: 15.0 + i * 0.75, r: 0.34 });
  for (let i = 0; i < 6; i++) for (const z of [14.9, 21.1]) colliders.push({ x: -9.2 - i * 0.8, z, r: 0.42 }); for (let i = 0; i < 8; i++) colliders.push({ x: -13.2, z: 15 + i * 0.85, r: 0.45 });
  colliders.push({ x: -6.9, z: 15.4, r: 0.42 }, { x: -7.7, z: 15.4, r: 0.35 }, { x: -7.0, z: 20.7, r: 0.3 }, { x: -8.3, z: 20.7, r: 0.3 });

  // pier end furniture: lantern post, bollards, tackle, crab-pot line
  const flamesAll = [...flames], lampPost = (x, z, y, arm, hgt = 2.3) => {
    const g = H(x, z), top = y + hgt; post(b, V(x, Math.max(g - 0.8, -7), z), V(x + 0.05, top, z), 0.085, r);
    b.board('beam', along(V(x - arm.x * 0.12, top - 0.18, z - arm.z * 0.12), V(x + arm.x, top - 0.12, z + arm.z)), 0.06, 0.08, arm.length() + 0.12); b.board('beam', along(V(x, top - 0.62, z), V(x + arm.x * 0.62, top - 0.2, z + arm.z * 0.62)), 0.04, 0.05, 0.6);
    const f = lantern(b, x + arm.x * 0.86, top - 0.17, z + arm.z * 0.86, 1.2); flamesAll.push(f); return f;
  };
  lights.push({ p: lampPost(-2.75, 60.2, 1.12, V(0.6, 0, 0.15)), i: 7, d: 9 });
  lampPost(1.35, 23.4, 1.02, V(-0.55, 0, 0)); lampPost(-1.9, 40.4, 1.1, V(0.5, 0, 0.1), 2.0); lampPost(13.3, -9.6, 0.95, V(-0.4, 0, 0.4), 2.1); lampPost(-2.9, -3.2, 0.92, V(0.5, 0, 0), 2.0);
  colliders.push({ x: -2.75, z: 60.2, r: 0.15 });
  crabTrap(b, xf(-2.35, 1.1, 63.6, 0, 0.3)); crabTrap(b, xf(-2.3, 1.53, 63.65, 0, 0.1)); crabTrap(b, xf(-1.6, 1.1, 63.8, 0, -0.2)); colliders.push({ x: -2.3, z: 63.6, r: 0.42 }, { x: -1.6, z: 63.8, r: 0.35 });
  bucket(b, xf(2.5, 1.1, 63.6, 0, 0.7)); bucket(b, xf(2.1, 1.1, 63.85, 0, 2), 0.8, false); ropeCoil(b, 2.35, 1.1, 60.5, 0.22); 
  buoy(b, xf(-1.45, 1.2, 63.35, 1.4, 0.4), [1.3, 0.45, 0.2], [1.2, 1.1, 0.9]);
  // crab-pot floats out on the water, one of them stolen by the tide
  const floats = []; for (const [x, z, a] of [[-9, 50, 0], [-12.5, 53.5, 1], [-16, 57, 0], [11, 42, 1]]) { const q = new Batch(x * 7 + 900); buoy(q, xf(0, 0, 0, 0.25, 0, 0.2), a ? [1.3, 1.0, 0.35] : [1.3, 0.42, 0.18], a ? [0.2, 0.3, 0.35] : [1.2, 1.1, 0.95]); floats.push({ q, x, z }); }

  // half-sunk skiff on the east flat, a pirogue tied under the shack, a hull rotting on the mud
  skiff(b, xf(8.9, -0.62, 25.6, 0.16, 0.75, 0.42), { broken: true, tint: [0.72, 0.86, 0.86] });
  skiff(b, xf(-6.0, -0.16, 23.9, 0, 1.25, 0.02), { L: 4.0, W: 1.05, D: 0.42, tint: [0.7, 0.45, 0.3], mat: 'plank' });
  b.tube('rope', curve([V(-4.2, 0.35, 24.5), V(-3.7, 0.12, 24.6), V(-3.3, 0.8, 24.9)], 8), 0.013, { sides: 5, uv: 0.1 });

  // signs
  const gator = signTexture(1024, 640, '#d8c79a', g => {
    g.fillStyle = '#a8321f'; g.textAlign = 'center'; g.font = '900 150px Impact, "Arial Black", sans-serif'; g.fillText("NO SWIMMIN'", 512, 168, 930);
    g.save(); g.translate(512, 330); g.scale(1.08, 1.0); g.fillStyle = '#31462c'; g.beginPath(); g.moveTo(-430, 18);                                  // the gator, by somebody's cousin
    g.bezierCurveTo(-330, -8, -260, -50, -150, -58); for (let i = 0; i < 9; i++) { g.lineTo(-140 + i * 24, -84 + Math.abs(i - 4) * 3); g.lineTo(-128 + i * 24, -60); }
    g.bezierCurveTo(130, -58, 150, -62, 176, -66); g.bezierCurveTo(190, -96, 222, -92, 228, -58); g.bezierCurveTo(300, -44, 380, -44, 424, -30); g.lineTo(428, -12); g.lineTo(250, 6); g.lineTo(420, 26); g.lineTo(414, 44); g.bezierCurveTo(320, 50, 230, 60, 150, 58);
    g.lineTo(168, 100); g.lineTo(108, 100); g.lineTo(92, 60); g.bezierCurveTo(0, 70, -60, 68, -110, 58); g.lineTo(-96, 100); g.lineTo(-158, 100); g.lineTo(-170, 46); g.bezierCurveTo(-280, 40, -350, 34, -430, 18); g.fill();
    g.fillStyle = '#f3ead0'; for (let i = 0; i < 10; i++) { const x = 262 + i * 16; g.beginPath(); g.moveTo(x, 2 - i * 1.4); g.lineTo(x + 8, 16 - i * 1.4); g.lineTo(x + 14, 1 - i * 1.4); g.fill(); g.beginPath(); g.moveTo(x, 9 + i * 1.8); g.lineTo(x + 7, -4 + i * 1.8); g.lineTo(x + 14, 11 + i * 1.8); g.fill(); }
    g.beginPath(); g.arc(206, -70, 11, 0, 7); g.fill(); g.fillStyle = '#1b1510'; g.beginPath(); g.arc(209, -69, 5, 0, 7); g.fill(); g.restore();
    g.fillStyle = '#33271c'; g.font = 'bold 62px Georgia, serif'; g.fillText('his name is Kevin', 512, 520); g.font = 'italic 44px Georgia, serif'; g.fillText('he does not know that', 512, 584);
  }, 14);
  const gx = 3.7, gz = 20.9, gy = H(gx, gz), GM = xf(gx, gy + 1.42, gz, 0.03, Math.PI + 0.32, 0);
  for (const s of [-0.42, 0.42]) { const q = V(s, 0, -0.085).applyMatrix4(GM); post(b, V(q.x, gy - 0.5, q.z), V(q.x, gy + 1.92 + s * 0.1, q.z), 0.048, r); }
  // it must be read from land: face it back toward the spawn
  sign(group, b, xf(gx, gy + 1.42, gz, 0.03, Math.PI + 0.32, 0), 1.35, 0.84, gator, { tilt: 0.045 }); colliders.push({ x: gx, z: gz, r: 0.5 });
  const wayTex = (s, seed) => signTexture(640, 110, '#4a3a28', g => { g.fillStyle = '#fff4d6'; g.font = 'bold 66px Georgia, serif'; g.textAlign = 'center'; g.fillText(s, 320, 78, 590); }, seed);
  { const x = 1.9, z = 7.6, y = H(x, z); post(b, V(x, y - 0.5, z), V(x + 0.06, y + 2.2, z), 0.065, r); b.cushion('moss', xf(x + 0.045, y + 2.212, z + 0.02, 0.1), 0.045, 0.024, 0.038); colliders.push({ x, z, r: 0.2 });
    sign(group, b, xf(x - 0.12, y + 1.95, z + 0.09, 0, 0.18), 1.0, 0.18, wayTex('THE OLD LADY  >', 21), { tilt: 0.04 }); sign(group, b, xf(x + 0.14, y + 1.68, z + 0.09, 0, -0.12), 0.96, 0.18, wayTex('<  ROOT WALK', 22), { tilt: -0.06 }); sign(group, b, xf(x, y + 1.42, z + 0.09, 0, 0.1), 0.9, 0.17, wayTex('sea, behind you', 23), { tilt: 0.02 });
    sign(group, b, xf(x + 0.06, y + 1.8, z - 0.09, 0, Math.PI + 0.1), 0.9, 0.18, wayTex('PIER  ·  SUPPER', 24), { tilt: -0.03 }); }

  // ---- trees -----------------------------------------------------------------------------------------------------
  // borrow flora's bark and leaf pictures so that these trees belong with the rest
  const FM = await import('../floraMat.js').catch(() => null), FT = await import('../floraTex.js').catch(() => null);
  const T = createTrees(ctx, b, H, 41, FM?.leaves?.mangrove?.() || null);
  const OL = { x: -5.5, z: -19 }, { y0: olTop } = T.ancient(OL.x, OL.z, { gap: Math.PI / 2 - 0.25 });
  // the arch at the head of the pier
  T.mangrove(-3.6, 24.4, { height: 6.4, lean: V(2.7, 0, 0.8), rad: 0.25, reach: 1.8, spread: 1.25, moss: 0.75, mossLen: 1.5 });
  T.mangrove(4.4, 25.6, { height: 6.9, lean: V(-2.9, 0, 0.3), rad: 0.27, reach: 1.9, spread: 1.3, moss: 0.75, mossLen: 1.6 });
  // the root walk: trees on alternate sides, crowns closing over the boards
  for (const [x, z, lx, lz, hh] of [[5.2, -14.6, 0.6, 2.4, 5.6], [8.1, -8.9, 0.5, -2.4, 5.2], [11.6, -12.9, -0.4, 2.6, 5.8], [12.6, -6.5, 1.0, -2.0, 5.0], [17.1, -8.2, -2.4, 1.0, 5.9], [14.7, -2.7, 2.2, 0.2, 5.1], [20.3, -3.0, -2.5, 0.4, 5.7], [16.1, 2.2, 1.9, 0.4, 4.9], [21.2, 2.6, -2.4, 0, 5.4]])
    T.mangrove(x, z, { height: hh, lean: V(lx, 0, lz), rad: 0.17 + r() * 0.06, reach: 1.35, spread: 1.15, moss: 0.7, mossLen: 1.15 });
  // beside the shack and out on the flats, seen from the pier
  T.mangrove(-15.4, 11.2, { height: 8.2, lean: V(0.4, 0, -1.4), rad: 0.3, reach: 2.4, spread: 1.5, moss: 0.8, mossLen: 1.8 });
  T.mangrove(-13.8, 33.5, { height: 5.4, lean: V(1.0, 0, 1.2), rad: 0.22, reach: 2.6, roots: 13, spread: 1.4, moss: 0.6, mossLen: 1.2 });
  T.mangrove(14.8, 34.6, { height: 6.0, lean: V(-1.6, 0, 0.8), rad: 0.24, reach: 2.8, roots: 14, spread: 1.45, moss: 0.6, mossLen: 1.3 });
  // extra root tangles beside the walk
  for (let i = 0; i < 46; i++) { const t = r() * 3.99, s = Math.floor(t), W = [[2.5, -13], [8.5, -11.5], [14.3, -7.8], [17.6, -1.6], [18.4, 4.4]], f = t - s, x = lerp(W[s][0], W[s + 1][0], f), z = lerp(W[s][1], W[s + 1][1], f), a = r() * 6.28, d = 1.7 + r() * 2.4, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (W.some((_, k) => k < 4 && segDist(px, pz, [W[k], W[k + 1]]) < 1.35)) continue; const L = 0.8 + r() * 1.3, q = a + (r() - 0.5) * 2; const ex = px + Math.cos(q) * L, ez = pz + Math.sin(q) * L; if (segDist(ex, ez, W) < 1.25) continue; const st = V(px, Math.max(0, H(px, pz)) + 0.5 + r() * 0.9, pz), w0 = 0.035 + r() * 0.05; T.root(st, V(ex, 0, ez), w0, 0.5, 6); r(); T.root(st, V(px - Math.cos(q) * L * 0.8, 0, pz - Math.sin(q) * L * 0.8), w0 * (0.98 + r() * 0.04), 0.5, 6);   // both feet of one arch
    }

  // the Old Lady's parlour: gar skull, the hat of ninety-eight, bottles, candles and lamps left by fishermen
  shrine(b, OL, H, r, flamesAll, lights, olTop, group);
  for (let k = -2; k <= 2; k++) colliders.push({ x: OL.x + k * 0.46, z: OL.z - 0.7, r: 0.3 }); colliders.push({ x: OL.x + 0.2, z: OL.z - 0.4, r: 0.25 }); // the altar and the skull's jaws

  // bottle tree by the shack
  bottleTree(b, -4.6, 13.4, H, r); colliders.push({ x: -4.6, z: 13.4, r: 0.35 });
  // fallen logs, mossy
  for (const [x, z, a, L, R] of [[5.6, 14.6, 0.9, 3.4, 0.2], [-9.5, -12.5, 0.3, 4.6, 0.3], [22.5, 12, 2, 3.6, 0.22], [6.6, 21.8, -0.5, 2.8, 0.16], [3.5, -19, 1.2, 4, 0.26]]) {
    const dx = Math.sin(a) * L / 2, dz = Math.cos(a) * L / 2, p = curve([V(x - dx, H(x - dx, z - dz) + R * 0.5, z - dz), V(x + 0.15, Math.max(H(x, z), 0) + R * 0.75, z), V(x + dx, H(x + dx, z + dz) + R * 0.6, z + dz)], 9);
    b.tube('bark', p, p.map((_, i) => R * (1.05 - i * 0.04)), { sides: 12, lump: 0.16, ridge: 0.05, tint: [0.85, 0.75, 0.62] }); for (let i = 0; i < 9; i++) { const q = p[1 + Math.floor(r() * 8)]; b.cushion('moss', xf(q.x + (r() - 0.5) * 0.12, q.y + R * 0.78, q.z + (r() - 0.5) * 0.2, 0, r() * 6), 0.12 + r() * 0.2, 0.05, 0.1 + r() * 0.12); }
    for (let i = 0; i < 7; i++) { const q = p[1 + Math.floor(r() * 8)], sd = r() < 0.5 ? 1 : -1; b.lathe('fungus', xf(q.x + Math.cos(a) * R * sd * 0.98, q.y + (r() - 0.3) * R * 0.7, q.z - Math.sin(a) * R * sd * 0.98, 0.1, r() * 6), [[0, -0.012], [0.05, -0.006], [0.075, 0.006], [0.06, 0.016], [0, 0.022]], { sides: 10, tint: [1, 0.8 + r() * 0.2, 0.62] }); }
    for (const t of [-0.35, 0, 0.35]) colliders.push({ x: x + Math.sin(a) * L * t, z: z + Math.cos(a) * L * t, r: R + 0.1 });
  }
  colliders.push(...T.colliders);

  const rusted = [0.52, 0.36, 0.26];
  const wood = (nm, o = {}) => S.get(nm, { vertexColors: true, ...o });
  const meshTex = canvasTex(128, 128, g => { g.clearRect(0, 0, 128, 128); g.strokeStyle = '#8b6b4c'; g.lineWidth = 3.4; for (let i = 0; i <= 8; i++) { const q = i * 16; g.beginPath(); g.moveTo(q, 0); g.lineTo(q, 128); g.moveTo(0, q); g.lineTo(128, q); g.stroke(); } }, { repeat: true });
  const barkT = FT?.bark?.('mangrove');
  const M = {
    plank: { material: wood('old_wood'), age: 1 }, beam: { material: wood('old_wood', { color: 0xb8a48c }), age: 1 }, post: { material: wood('old_wood', { color: 0xa8937c }), age: 1 },
    wall: { material: wood('painted', { color: 0x6f9a86 }), age: 0.6 }, hull: { material: wood('painted', { color: 0x86a7a8 }), age: 1 }, paint: { material: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xc9b9a4, roughness: 0.62 }), age: 0.25 },
    bark: { material: barkT ? new THREE.MeshStandardMaterial({ map: barkT.map, normalMap: barkT.normalMap, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.86, vertexColors: true, color: 0xffffff }) : wood('bark', { repeat: 1.6 }), age: 0.8 }, moss: { material: wood('moss'), age: 0 },
    oldbark: { material: softBark(t => t ? new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.9, vertexColors: true, color: 0xe2ddd4 }) : wood('bark'), FT?.bark?.('broadleaf')), age: 0.8 }, endgrain: { material: new THREE.MeshStandardMaterial({ map: endGrain(), roughness: 0.9, vertexColors: true }), age: 0.5 }, rope: { material: wood('rope'), age: 0.5 }, rust: { material: wood('rust', { color: 0x9c8a7c }), age: 0 }, iron: { material: wood('iron', { color: new THREE.Color(...rusted).getHex() }), age: 0 },
    tin: { material: wood('iron', { color: 0xb9b8b0, metalness: 0.55, roughness: 0.62, side: THREE.DoubleSide }), age: 0 }, brass: { material: wood('brass'), age: 0 }, nail: { material: new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.8, metalness: 0.3 }), age: 0, cast: false },
    lamp: { material: new THREE.MeshPhysicalMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.3, roughness: 0.08, emissive: 0xff9a3c, emissiveIntensity: 1.1, depthWrite: false }), cast: false }, flame: { material: new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.7, 0.75) }), cast: false },
    pane: { material: new THREE.MeshStandardMaterial({ color: 0x6a4a22, emissive: 0xffc88c, emissiveIntensity: 1.0, roughness: 0.25, side: THREE.DoubleSide, emissiveMap: grimyPane() }), cast: false }, mesh: { material: new THREE.MeshStandardMaterial({ map: meshTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, metalness: 0.4 }), cast: false },
    jar: { material: new THREE.MeshPhysicalMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.12, transparent: true, opacity: 0.72, emissive: 0x2a1606 }), cast: false }, bottle: { material: glass(), cast: false, receive: false },
    slime: { material: new THREE.MeshStandardMaterial({ color: 0x2c3318, roughness: 0.08 }), cast: false }, cane: { material: new THREE.MeshStandardMaterial({ color: 0x9c7a3e, roughness: 0.5 }) }, bone: { material: S.get('plaster', { vertexColors: true, color: 0xb7a88c, repeat: 3, roughness: 0.7 }), age: 0 }, fungus: { material: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xd99a5c, roughness: 0.8 }), age: 0 },
    felt: { material: S.get('canvas', { vertexColors: true, color: 0x6b5138 }), age: 0 }, wax: { material: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xeadcb8, roughness: 0.5, emissive: 0x552a08, emissiveIntensity: 0.5 }), age: 0 },
  };
  const look = nm => M[nm] || (console.warn('mangrove: no look for', nm), M.paint);
  const built = b.finish(look); group.add(built);
  for (const f of floats) { f.o = f.q.finish(nm => ({ ...look(nm), age: 0 })); f.o.position.set(f.x, 0, f.z); group.add(f.o); }
  const wild = T.finish(time); group.add(wild.group); ticks.push(wild.tick);

  // ---- terrain mesh ------------------------------------------------------------------------------------------------
  {
    const pos = new Float32Array(n * n * 3), splat = new Float32Array(n * n * 4), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx = [];
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
      const x = A[i], z = A[j], y = h[k]; pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; uv[k * 2] = x; uv[k * 2 + 1] = z;
      const f = fbm(x * 0.22 + 5, z * 0.22 + 5, 4), g2 = noise2(x * 0.9, z * 0.9);
      let moss = smooth(0.42, 0.95, y + (f - 0.5) * 1.2) * smooth(0.42, 0.62, f * 0.7 + g2 * 0.3), grass = smooth(0.75, 1.25, y + (f - 0.5)) * smooth(0.5, 0.64, fbm(x * 0.17 + 60, z * 0.17, 3)), soil = smooth(0.4, 0.9, y + (g2 - 0.5) * 0.4) * 0.35 * smooth(0.45, 0.6, f);
      const path = Math.min(segDist(x, z, [[0, 21], [0, 13], [-0.5, 5]]), segDist(x, z, [[0, 16], [-5, 18]]), segDist(x, z, [[-3.4, -9], [-5, -15]]), segDist(x, z, [[-3.4, -9], [2.5, -13]]), segDist(x, z, [[0, 11], [7, 10.4]]), segDist(x, z, [[14.6, 8.6], [18.4, 4.4]])), pt = 1 - smooth(0.45, 1.35, path + (g2 - 0.5) * 0.7);
      moss *= 1 - pt; grass *= 1 - pt; const mud = 1; let w = [mud * (1 - soil), soil * (1 - Math.max(moss, grass)), moss * (1 - grass), grass]; const sm = w[0] + w[1] + w[2] + w[3] || 1; for (let q = 0; q < 4; q++) splat[k * 4 + q] = w[q] / sm;
      const under = smooth(0, -2.5, y), damp = 1 - smooth(0.05, 0.5, y); let sh = lerp(0.84 + 0.32 * f, 0.62, damp * 0.6) * lerp(1, 0.75, under); const alg = under * smooth(0.45, 0.65, f) * 0.35;
      const stp = i && j && i < n - 1 && j < n - 1 ? Math.hypot((h[k + 1] - h[k - 1]) / (A[i + 1] - A[i - 1]), (h[k + n] - h[k - n]) / (A[j + 1] - A[j - 1])) : 0; sh *= 1 - 0.34 * smooth(0.35, 0.9, stp) * smooth(-0.4, 0.1, y) * (0.7 + 0.6 * g2);   // cut banks are raw and damp
      col[k * 3] = sh * lerp(1.04, 0.9, alg) - pt * 0.06; col[k * 3 + 1] = sh * lerp(1, 1.06, alg) - pt * 0.07; col[k * 3 + 2] = sh * lerp(0.94, 0.75, alg) - pt * 0.08;
      if (i && j) idx.push(k - n - 1, k - 1, k - n, k - n, k - 1, k);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('splat', new THREE.BufferAttribute(splat, 4)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const land = new THREE.Mesh(g, S.terrain({ layers: ['mud', 'soil', 'moss', 'grass'], vertexColors: true })); land.receiveShadow = true; land.name = 'terrain'; group.add(land);
  }

  // ---- scattered growth ----------------------------------------------------------------------------------------------
  const KEEP = [[[0, 21], [0, 5]], [[0, 16], [-6, 18]], [[-3.4, -9], [-5.5, -19]], [[-3.4, -9], [2.5, -13]], [[0, 11], [7, 10.4]], [[14.6, 8.6], [18.4, 4.4]], ...decks.map(d => { const s = Math.sin(d.yaw) * d.l / 2, c = Math.cos(d.yaw) * d.l / 2; return [[d.x - s, d.z - c], [d.x + s, d.z + c]]; })];
  const clear = (x, z) => { let d = 1e9; for (const k of KEEP) d = Math.min(d, segDist(x, z, k)); return d; };
  const inShack = (x, z) => x > -13.8 && x < -5.6 && z > 14.4 && z < 21.6;
  const pts = (N, test, R = 46, s0 = 0.7, s1 = 0.6) => { const out = []; for (let i = 0; i < N * 14 && out.length < N; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R, x = Math.cos(a) * d, z = Math.sin(a) * d, y = H(x, z); if (inShack(x, z) || Math.hypot(x - OL.x, z - OL.z) < 5.2) continue; if (test(x, y, z)) out.push({ x, y, z, s: s0 + r() * s1 }); } return out; };

  // mangroves in quantity: a few prototypes drawn as instances. They crowd the creeks and hide the horizon behind the player.
  // flora gathers single plants into batches with distant models by itself, so they are placed one by one
  const place = (o, x, y, z, s = 1, tilt = 0.08, sy = s, far = 0) => { o.position.set(x, y, z); o.rotation.set((r() - 0.5) * tilt * 2, r() * 6.28, (r() - 0.5) * tilt * 2); o.scale.set(s, sy, s); if (far) o.traverse(m => { if (m.userData.far) m.userData.far = far; }); group.add(o); }, placed = [];
  for (let i = 0; i < 2600 && placed.length < 56; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 45, x = Math.cos(a) * d, z = Math.sin(a) * d, y = H(x, z);
    if (y < -1.15 || y > 0.75 || clear(x, z) < 3.1 || inShack(x + 1, z) || inShack(x - 1.5, z) || Math.hypot(x - OL.x, z - OL.z) < 9) continue;
    if (Math.abs(x) < 9 && z > 21) continue; if (x < -4 && x > -13 && z > 20 && z < 30) continue; if (Math.hypot(x - 9, z - 25.5) < 4) continue;
    if (Math.hypot(x, z - 14) < 6 || Math.hypot(x + 10, z - 18) < 8.2) continue;
    if (placed.some(p => Math.hypot(p.x - x, p.z - z) < 3.5) || T.colliders.some(p => Math.hypot(p.x - x, p.z - z) < 2.6)) continue;
    const s = 0.75 + r() * 0.5; placed.push({ x, z }); place(F.mangrove({ height: [5, 7, 6, 8][placed.length % 4], seed: Math.floor(r() * 5) }), x, y - 0.05, z, s, 0.08, s * (0.9 + r() * 0.25), 15); if (y > -0.4) colliders.push({ x, z, r: 0.45 * s });
  }
  const many = (make, list, sink = 0.03) => list.forEach((p, i) => place(make(i), p.x, p.y - sink, p.z, p.s, 0.08, p.s, 11));
  many(i => F.fern({ size: 0.75, seed: i }), pts(80, (x, y, z) => y > 0.42 && clear(x, z) > 1.25));
  many(i => F.bush({ size: 0.9, seed: i }), pts(30, (x, y, z) => y > 0.45 && clear(x, z) > 2.4));
  many(i => F.rock({ size: 0.5, seed: i, kind: 'mossy' }), pts(18, (x, y, z) => y > -0.9 && clear(x, z) > 1.6, 44, 0.5, 1), 0.1);
  { const L = []; for (const [x, z, s] of [[-24, 30, 1], [25, 19, 1.15], [-34, 10, 0.9], [34, -14, 1.2], [-20, -26, 1.1], [9.5, 31.5, 0.8]]) L.push({ x, z, y: H(x, z), s }); many(i => F.deadTree({ height: 6, seed: i }), L, 0.3); }
  const grassP = pts(1500, (x, y, z) => y > 0.45 && clear(x, z) > 0.75 && fbm(x * 0.3, z * 0.3, 3) > 0.45), reedP = pts(620, (x, y, z) => y > -0.42 && y < 0.16 && clear(x, z) > 1.1 && noise2(x * 0.23 + 9, z * 0.23) > 0.5);
  group.add(F.grass({ points: grassP, height: 0.42, color: 0x7d8f3c, seed: 5 }), F.reeds({ points: reedP, seed: 6 }));
  group.add(F.flowers({ points: pts(60, (x, y, z) => y > 0.5 && clear(x, z) > 0.9 && noise2(x * 0.3, z * 0.3 + 40) > 0.6), seed: 3, color: 0xd8c4ee }));

  // pencil roots: thousands of breathing spikes standing out of the mud
  {
    const g = new THREE.CylinderGeometry(0.004, 0.013, 1, 4, 2, true).translate(0, 0.38, 0), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); P.setX(i, P.getX(i) + Math.sin(y * 5) * 0.012); } g.computeVertexNormals();
    const list = []; for (const p of pts(330, (x, y, z) => y > -0.4 && y < 0.36 && clear(x, z) > 0.8)) for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 0.75, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, s = 0.1 + r() * 0.24; list.push({ m: new THREE.Matrix4().compose(V(x, H(x, z), z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.35, r() * 6, (r() - 0.5) * 0.35)), V(0.8 + r(), s, 0.8 + r())), c: new THREE.Color().setHSL(0.07 + r() * 0.06, 0.18, 0.2 + r() * 0.16) }); }
    const im = instanced(g, new THREE.MeshStandardMaterial({ roughness: 0.75 }), list, { cast: false }); im.name = 'breathers'; im.layers.set(ctx.LAYER_NOREFLECT ?? 0); group.add(im);
  }
  // fallen leaves
  {
    const lp = [], lc = [], li = []; for (const [t, w] of [[-1, 0.02], [-0.45, 0.86], [0.25, 0.92], [1, 0]]) for (const s of [-1, 0, 1]) { lp.push(t * 0.056, Math.abs(s) * w * 0.007 + t * t * 0.011 + 0.002 * s, s * w * 0.021); const v = s ? 0.92 - 0.12 * Math.abs(t) : 1.5; lc.push(v, v, v * 0.9); }
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k; li.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } const g = geom(lp, null, null, lc, li);
    const list = []; for (let i = 0; i < 2600; i++) { const deck = r() < 0.2 && decks[Math.floor(r() * decks.length)]; let x, z, y; if (deck) { const u = (r() - 0.5) * deck.w * 0.96, w = (r() - 0.5) * deck.l * 0.96, c = Math.cos(deck.yaw), s = Math.sin(deck.yaw); x = deck.x + u * c + w * s; z = deck.z - u * s + w * c; y = deck.y + 0.004; } else { const a = r() * 6.28, d = Math.sqrt(r()) * 27; x = Math.cos(a) * d; z = Math.sin(a) * d; y = H(x, z) + 0.008; if (y < 0.12) continue; }
      list.push({ m: new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.35, r() * 6, (r() - 0.5) * 0.35)), V(0.7 + r() * 0.8, 1, 0.7 + r() * 0.8)), c: new THREE.Color().setHSL(0.05 + r() * r() * 0.13, 0.38 + r() * 0.3, 0.07 + r() * 0.13) }); }
    const im = instanced(g, new THREE.MeshStandardMaterial({ roughness: 0.62, side: THREE.DoubleSide, vertexColors: true }), list, { cast: false }); im.name = 'litter'; im.layers.set(ctx.LAYER_NOREFLECT ?? 0); group.add(im);
  }
  group.add(bankRoots(H, clear));
  const pads = lilies(ctx, group, H, clear, r);
  group.add(horizon(ctx, time));

  // ---- lights, people, boat -----------------------------------------------------------------------------------------
  const lamps = lights.map(l => { const p = new THREE.PointLight(0xffa552, l.i, l.d, 1.8); p.position.copy(l.p); group.add(p); return { p, i: l.i, k: r() * 9 }; });
  const vendor = createVendor(ctx, 'mangrove'), vx = -9.75, vz = 18.0; vendor.object.position.set(vx, FL, vz); vendor.object.rotation.y = Math.PI / 2; group.add(vendor.object);
  const mooring = { x: 4.9, z: 58.2, yaw: 0.1 }; let boat = null;
  try { const { createBoat } = await import('../../sea/boats.js'); boat = await createBoat(ctx, 'skiff'); boat.object.position.set(mooring.x, 0, mooring.z); boat.object.rotation.y = mooring.yaw; group.add(boat.object); } catch (e) { console.warn('mangrove: no boat', e); }
  { const q = new Batch(77); post(q, V(3.05, -6, 60.4), V(3.05, 1.85, 60.4), 0.1, r); ropeWrap(q, V(3.05, 1.45, 60.4), 0.12, 4); q.tube('rope', curve([V(3.1, 1.45, 60.4), V(3.6, 0.75, 60.4), V(4.5, 0.75, 60.2)], 8), 0.016, { sides: 5, uv: 0.1 }); group.add(q.finish(look)); colliders.push({ x: 3.05, z: 60.4, r: 0.16 }); }
  console.log(`mangrove built in ${Math.round(performance.now() - T0)} ms, clumps/moss ${wild.counts}, trees ${placed.length}`);

  return {
    group, heightAt: H, decks, colliders,
    spawn: { x: 0, z: 14, yaw: Math.PI }, vendor: { x: vx, z: vz, yaw: Math.PI / 2 }, mooring,
    interactables: [
      { id: 'vendor', pos: new THREE.Vector3(vx + 0.5, FL, vz), radius: 3.6, label: `Talk to ${island.vendorName}`, action: () => ctx.events.emit('vendor:open') },
      { id: 'boat', pos: new THREE.Vector3(3.0, 1.1, 60.2), radius: 3.2, label: 'Boat passage', action: () => ctx.events.emit('passage:open') },
    ],
    update(dt, t) {
      time.value = t; for (const f of ticks) f();
      for (const l of lamps) l.p.intensity = l.i * (0.86 + 0.1 * Math.sin(t * 7.3 + l.k) * Math.sin(t * 3.1 + l.k * 2) + 0.06 * Math.sin(t * 17 + l.k));
      vendor.update?.(dt, t); pads.update(t);
      const wy = (x, z) => ctx.water?.heightAt?.(x, z, t) || 0;
      for (const f of floats) { const y = wy(f.x, f.z); f.o.position.y = y + 0.02; f.o.rotation.set((wy(f.x, f.z + 0.4) - y) * -1.5 + 0.1, 0, (wy(f.x + 0.4, f.z) - y) * 1.5); }
      if (boat) { const o = boat.object, y = wy(mooring.x, mooring.z); o.position.y = y; o.rotation.set(-(wy(mooring.x, mooring.z + 1.6) - y) * 0.5, mooring.yaw + Math.sin(t * 0.3) * 0.015, (wy(mooring.x + 0.9, mooring.z) - y) * 0.7 + Math.sin(t * 0.8) * 0.012); boat.update?.(dt, t); }
    },
    dispose() { boat?.dispose?.(); vendor.dispose?.(); },
  };
}

// ---- small materials ---
// old bottle glass: the body lets the background through and holds the colour, the edges go dark and shiny
function glass() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x2a2a2a, roughness: 0.08, transparent: true, envMapIntensity: 1.3 });
  m.customProgramCacheKey = () => 'mg_glass';
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))), rim = pow(1. - nv, 1.8);
    vec3 gn = normalize(vNormal); float bend = smoothstep(.4, .72, abs(gn.x)) * (1. - smoothstep(.8, .97, abs(gn.x)));   // sky bent round the inside of the wall
    outgoingLight += vColor.rgb * vColor.rgb * (.13 + .55 * bend + .3 * smoothstep(.1, -.7, gn.y)) + vColor.rgb * .02; diffuseColor.a = mix(.7, .98, max(rim, bend * .6));
    #include <opaque_fragment>`); };
  return m;
}
// the ancient trunk is weathered: its fissures are less black than a young tree's
function softBark(make, tex) {
  const m = make(tex); if (!tex) return m;
  m.customProgramCacheKey = () => 'mg_oldbark';
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.235, .2, .16), .46);'); };
  return m;
}
function endGrain() {
  return canvasTex(256, 256, g => {
    const r = rng(15); g.fillStyle = '#7d6a55'; g.fillRect(0, 0, 256, 256);
    for (let i = 26; i > 0; i--) { const R = i * 5 + r() * 2; g.strokeStyle = `rgba(${50 + r() * 30},${36 + r() * 22},${24 + r() * 12},${0.35 + r() * 0.4})`; g.lineWidth = 1 + r() * 2; g.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * 6.283, q = R * (1 + 0.05 * Math.sin(a * 3 + 1) + 0.02 * Math.sin(a * 7 + i * 0.2)); g.lineTo(122 + Math.cos(a) * q, 133 + Math.sin(a) * q); } g.stroke(); }
    g.fillStyle = '#1d140d'; for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + r() * 0.5, L = 45 + r() * 80, w = 0.02 + r() * 0.035; g.beginPath(); g.moveTo(122 + Math.cos(a) * 8, 133 + Math.sin(a) * 8); g.lineTo(122 + Math.cos(a + w) * L, 133 + Math.sin(a + w) * L); g.lineTo(122 + Math.cos(a - w) * L, 133 + Math.sin(a - w) * L); g.fill(); }
    for (let i = 0; i < 700; i++) { g.fillStyle = r() < 0.6 ? 'rgba(35,26,18,.35)' : 'rgba(150,145,110,.25)'; g.fillRect(r() * 256, r() * 256, 1 + r() * 4, 1 + r() * 4); }
  });
}
// lamplight behind a window nobody has washed since the hat of ninety-eight
function grimyPane() {
  return canvasTex(256, 208, (g, w, h) => {
    const r = rng(52), gr = g.createRadialGradient(w * 0.42, h * 0.3, 6, w * 0.45, h * 0.4, w * 0.62); gr.addColorStop(0, '#fff0c4'); gr.addColorStop(0.35, '#e8b978'); gr.addColorStop(1, '#5a3a20'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(40,20,8,.62)'; g.fillRect(0, h * 0.8, w, h * 0.2); for (let x = 8; x < w - 10;) { const q = 12 + r() * 16, H = 18 + r() * 40; g.beginPath(); g.roundRect(x, h * 0.8 - H, q, H + 2, 4); g.fill(); g.fillRect(x + q * 0.25, h * 0.8 - H - 6, q * 0.5, 8); x += q + 5 + r() * 26; }
    for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, e = Math.min(x % (w / 2), w / 2 - x % (w / 2), y % (h / 2), h / 2 - y % (h / 2)), q = 5 + r() * 16; g.fillStyle = `rgba(52,34,18,${e < 16 ? 0.16 : 0.045})`; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
    for (let i = 0; i < 24; i++) { const x = r() * w, y = r() * h * 0.6; g.strokeStyle = 'rgba(60,40,22,.16)'; g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y + 20 + r() * 80); g.stroke(); }
    g.strokeStyle = 'rgba(255,240,205,.5)'; g.lineWidth = 0.8; for (let i = 0; i < 6; i++) { const a = i / 5 * 1.57; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 44, Math.sin(a) * 44); g.stroke(); } for (let q = 10; q < 44; q += 8) { g.beginPath(); g.arc(0, 0, q, 0, 1.57); g.stroke(); }
  });
}
// ---- small set pieces -------------------------------------------------------------------------------------------------
function bottle(b, m, tint, s = 1) { b.lathe('bottle', m, [[0, 0], [0.036, 0], [0.038, 0.01], [0.038, 0.15], [0.03, 0.18], [0.014, 0.21], [0.0135, 0.27], [0.017, 0.272], [0.017, 0.285], [0.012, 0.287]].map(q => [q[0] * s, q[1] * s]), { sides: 14, tint }); }
const GLASS = [[0.08, 0.2, 0.95], [0.1, 0.62, 0.32], [0.95, 0.42, 0.06], [0.15, 0.55, 0.8], [0.75, 0.12, 0.1], [0.5, 0.75, 0.2]];
function bottleTree(b, x, z, H, r) {
  const y = H(x, z), T = [V(x, y - 0.3, z), V(x + 0.08, y + 0.7, z), V(x - 0.05, y + 1.5, z + 0.05), V(x + 0.06, y + 2.3, z)], tr = curve(T, 10), BT = [0.95, 0.86, 0.76];
  b.tube('bark', tr, tr.map((_, i) => 0.085 - i * 0.0058), { sides: 9, lump: 0.2, tint: BT });
  for (let i = 0; i < 17; i++) {
    const p = tr[3 + Math.floor(i / 17 * 7.99)], a = i * 2.4, L = 0.34 + (1 - i / 17) * 0.5 + r() * 0.12, d = V(Math.cos(a), 0.55 + r() * 0.35, Math.sin(a)).normalize(), e = p.clone().addScaledVector(d, L), q = curve([p, p.clone().addScaledVector(d, L * 0.5).add(V(0, -0.04, 0)), e], 5);
    b.tube('bark', q, q.map((_, k) => 0.02 - k * 0.0022), { sides: 5, lump: 0.2, tint: BT });
    const m = new THREE.Matrix4().compose(e.clone().addScaledVector(d, 0.16), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().negate()), V(1, 1, 1)); bottle(b, m, GLASS[Math.floor(r() * GLASS.length)], 0.95 + r() * 0.25);
  }
}
// The skull of a gar longer than the pier is wide: flat plated cranium, sunken orbits, a bill full of needles.
function garSkull(b, m) {
  const r = rng(98), loft = (rows, sides, sec) => {
    const pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= rows; i++) for (let k = 0; k <= sides; k++) { const q = sec(i / rows, (k % sides) / sides * 6.28318); pos.push(q[0], q[1], q[2]); uv.push(k / sides * 0.6, q[2]); const v = q[3]; col.push(v * 1.02, v * lerp(0.84, 0.97, v), v * lerp(0.6, 0.86, v)); if (i && k) { const e = i * (sides + 1) + k, d = e - sides - 1; idx.push(d - 1, d, e - 1, d, e, e - 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); b.geo('bone', xf(), g);
  };
  const key = (t, K) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const [a, u] = K[i], [c, w] = K[i + 1]; return lerp(u, w, smooth(a, c, t)); };
  // half width, height above and below the jaw line, along t = 0 (nape) .. 1 (tip of the bill)
  const W = [[0, 0.1], [0.06, 0.155], [0.2, 0.172], [0.34, 0.135], [0.46, 0.072], [0.62, 0.05], [0.9, 0.036], [0.96, 0.044], [1, 0.012]], T = [[0, 0.07], [0.1, 0.115], [0.24, 0.12], [0.36, 0.088], [0.48, 0.052], [0.9, 0.03], [0.96, 0.036], [1, 0.012]], B = [[0, 0.03], [0.12, 0.05], [0.34, 0.035], [0.5, 0.016], [1, 0.01]];
  b.at(m.clone().multiply(new THREE.Matrix4().makeScale(1.22, 1.22, 1.12)), () => {
    loft(44, 32, (t, a) => {
      const z = lerp(-0.36, 1.0, t), c = Math.cos(a), s = Math.sin(a), sq = Math.pow(Math.max(Math.abs(c), Math.abs(s)), -0.45); let x = c * key(t, W) * sq, y = (s > 0 ? s * key(t, T) : s * key(t, B)) * sq, v = 0.86;
      const up = Math.max(0, s), side = Math.abs(c), g = noise2(x * 26 + 9, z * 9 + 4), f = noise2(x * 70, z * 40 + 7);
      y += up * (0.006 * Math.cos(x * 95) + (g - 0.5) * 0.012) * (t < 0.5 ? 1 : 0.4);                                    // plated, ridged roof
      const orbit = Math.exp(-(((z - 0.075) / 0.052) ** 2 + ((s - 0.5) / 0.34) ** 2) * 1.5) * smooth(0.3, 0.6, side), gill = Math.exp(-(((z + 0.17) / 0.055) ** 2 + ((s + 0.02) / 0.3) ** 2)) * smooth(0.5, 0.8, side), nos = Math.exp(-(((t - 0.945) / 0.012) ** 2 + ((s - 0.72) / 0.2) ** 2));
      x *= 1 - orbit * 0.46 - gill * 0.24; y -= orbit * 0.03; x += Math.sign(c) * 0.008 * Math.exp(-(((z - 0.075) / 0.085) ** 2)) * smooth(0.2, 0.5, side) * (1 - orbit);
      v -= orbit * 1.1 + gill * 0.6 + nos * 0.6; v -= smooth(0.44, 0.5, Math.abs(((x * 7 + z * 11 + g * 1.6) % 1 + 1) % 1 - 0.0) < 0.05 ? 0.5 : 0) * 0.28 * up;                  // sutures
      v *= 0.74 + g * 0.3 + f * 0.14; v *= lerp(0.62, 1, smooth(-0.7, 0.3, s)); return [x, y + 0.075 + t * t * 0.06, z, Math.max(0.05, v)];
    });
    for (const s of [-1, 1]) loft(26, 12, (t, a) => {                                                                       // the two halves of the lower jaw, meeting at the chin
      const z = lerp(-0.12, 0.97, t), cx = s * lerp(0.135, 0.017, Math.pow(t, 0.62)), h = key(t, [[0, 0.014], [0.12, 0.05], [0.35, 0.034], [0.8, 0.018], [0.96, 0.022], [1, 0.004]]), w = key(t, [[0, 0.01], [0.15, 0.018], [0.9, 0.018], [1, 0.004]]), g = noise2(z * 14 + s * 4, a * 2);
      return [cx + Math.cos(a) * w, 0.022 + h * 0.55 + Math.sin(a) * h - t * 0.004, z, (0.7 + g * 0.3) * lerp(0.6, 1, smooth(-0.8, 0.4, Math.sin(a)))];
    });
    for (const up of [1, 0]) for (const s of [-1, 1]) for (let i = 0; i < 25; i++) {                                          // needles, a fang every few
      const t = 0.42 + (i + r() * 0.5) / 25 * 0.55, fang = i % 4 === 1, L = (fang ? 0.05 : 0.021) * (0.75 + r() * 0.5), z = up ? lerp(-0.36, 1.0, t) : lerp(-0.12, 0.97, t * 1.05 - 0.05), x = up ? key(t, W) * 0.86 : lerp(0.135, 0.017, Math.pow(t, 0.62)) + 0.006, y = up ? 0.075 + t * t * 0.06 - 0.004 : 0.055;
      if (r() < 0.08) continue; b.geo('bone', xf(s * x, y + (up ? -L / 2 : L / 2 - 0.004), z, up ? Math.PI : 0, 0, s * (up ? 0.16 : -0.1) + (r() - 0.5) * 0.12), new THREE.ConeGeometry(fang ? 0.0068 : 0.0042, L, 5, 1, true), { tint: [1.12, 1.06, 0.92] });
    }
  });
}
function shrine(b, o, H, r, flames, lights, top, group) {
  const y = H(o.x, o.z), cx = o.x, cz = o.z;
  // an altar of crates and a plank
  b.board('plank', xf(cx, y + 0.62, cz - 0.7, 0, Math.PI / 2 + 0.04), 0.62, 0.06, 2.3, { segs: 4, sag: 0.03, tint: WOOD });
  for (const s of [-0.8, 0.75]) { b.board('plank', xf(cx + s, y + 0.3, cz - 0.7, 0, s * 0.2), 0.42, 0.6, 0.42, { tint: [0.8, 0.68, 0.52] }); for (const yy of [0.08, 0.3, 0.52]) b.board('beam', xf(cx + s, y + yy, cz - 0.47, 0, Math.PI / 2 + s * 0.2), 0.02, 0.13, 0.46); }
  garSkull(b, xf(cx - 0.25, y + 0.715, cz - 0.72, -0.02, 0.95));
  // the hat, still worn at an angle
  b.at(xf(cx - 0.36, y + 0.925, cz - 0.8, -0.1, 0.4, 0.13), () => { b.lathe('felt', xf(), [[0.23, 0.0], [0.24, 0.012], [0.21, 0.004], [0.12, 0.012], [0.105, 0.03], [0.1, 0.1], [0.085, 0.135], [0.05, 0.142], [0, 0.125]], { sides: 26 }); b.lathe('felt', xf(0, 0.028, 0), [[0.107, 0], [0.108, 0.012], [0.104, 0.028]], { sides: 26, tint: [0.35, 0.2, 0.18] }); });
  for (let i = 0; i < 17; i++) { const a = r() * 6.28, on = i < 9, x = on ? cx + (i / 8 - 0.5) * 2.1 : cx + Math.cos(a) * (0.8 + r() * 1.3), z = on ? cz - 0.7 + (i % 2 ? 0.2 : -0.18) : cz - 0.3 - Math.abs(Math.sin(a)) * 1.4, yy = on ? y + 0.65 : H(x, z), L = 0.06 + r() * 0.13; if (on ? i > 1 && i < 7 : Math.abs(x - cx) < 1.25 && Math.abs(z - cz + 0.7) < 0.42) continue; b.lathe('wax', xf(x, yy, z), [[0, 0], [0.034, 0], [0.028, 0.012], [0.022, 0.03], [0.021, L], [0.016, L + 0.004], [0, L - 0.006]], { sides: 10 }); b.lathe('flame', xf(x, yy + L, z), [[0, 0], [0.007, 0.008], [0.008, 0.018], [0.003, 0.038], [0, 0.05]], { sides: 7 }); }
  for (let i = 0; i < 12; i++) { const a = 3.3 + i * 0.26, d = 1.5 + r() * 0.9, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; bottle(b, xf(x, H(x, z) - 0.02, z, (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3), GLASS[i % 6], 1 + r() * 0.4); }
  for (const [dx, dz, L] of [[-0.9, 0.6, 1.5], [0.8, 0.3, 1.1], [0.1, -0.6, 1.9], [-0.5, -1.0, 1.0]]) { const yy = top - L; b.tube('rope', [V(cx + dx, top + 0.6, cz + dz), V(cx + dx, yy, cz + dz)], 0.009, { sides: 5, uv: 0.06 }); flames.push(lantern(b, cx + dx, yy + 0.02, cz + dz, 1.1)); }
  lights.push({ p: V(cx, y + 2.0, cz - 0.1), i: 9, d: 10 });
}

// Where a creek has cut the bank the raw face shows: fringes of torn roots and turf hang down it, laid on the ground itself.
function bankRoots(H, clear) {
  const r = rng(303), pos = [], nor = [], uv = [], col = [], idx = [], n = V();
  const tex = canvasTex(512, 256, (g, w, h) => {
    const q = rng(8); g.clearRect(0, 0, w, h); g.lineCap = 'round';
    for (let i = 0; i < 120; i++) { let x = q() * w, y = 4 + q() * 44, a = 1.57 + (q() - 0.5) * 0.8; const L = 14 + q() * q() * 46, W0 = 1.6 + q() * q() * 6, li = 30 + q() * 30; for (let k = 0; k < L / 2.4; k++) { const t = k / (L / 2.4), nx = x + Math.cos(a) * 10, ny = y + Math.sin(a) * 10; for (const s of [-7, 0]) { g.strokeStyle = `hsl(${24 + q() * 12} ${22 + q() * 12}% ${s ? li * 0.35 : li}%)`; g.lineWidth = Math.max(1.3, W0 * (1 - t * 0.8)) * (s ? 1.25 : 0.8); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); } x = nx; y = ny; a += (q() - 0.5) * 0.7 + (1.57 - a) * 0.12; if (y > h - 6 || x < 4 || x > w - 4) break; } }
    for (let i = 0; i < 520; i++) { const c = Math.floor(q() * 13), x = (c + 0.5 + (q() - 0.5) * (q() + 0.35)) / 13 * w, L = 10 + q() * q() * 52; g.strokeStyle = `hsl(${62 + q() * 28} ${32 + q() * 20}% ${20 + q() * 24}%)`; g.lineWidth = 1.4 + q() * 1.6; g.beginPath(); const y0 = (Math.sin(c * 2.7) * 0.5 + 0.5) * 46 + q() * 20; g.moveTo(x, y0); g.quadraticCurveTo(x + (q() - 0.5) * 14, y0 + L * 0.4, x + (q() - 0.5) * 22, y0 + L); g.stroke(); }
  });
  let made = 0; const used = [];
  for (let tries = 0; tries < 16000 && made < 230; tries++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 40, x = Math.cos(a) * d, z = Math.sin(a) * d, y = H(x, z); if (y < 0.3 || y > 1.0 || clear(x, z) < 0.5) continue;
    const gx = (H(x + 0.3, z) - H(x - 0.3, z)) / 0.6, gz = (H(x, z + 0.3) - H(x, z - 0.3)) / 0.6, s = Math.hypot(gx, gz); if (s < 0.6 || (x < -2 && z > 14)) continue;
    const dx = -gx / s, dz = -gz / s, w = 0.8 + r() * 0.8, run = Math.min(1.5, (y + 0.05) / s) * (0.7 + r() * 0.35), b = pos.length / 3, u0 = r() * 0.6, tone = 0.7 + r() * 0.5; if (H(x - dx * 0.5, z - dz * 0.5) < y + 0.1 || used.some(p => Math.hypot(p[0] - x, p[1] - z) < 0.42)) continue; used.push([x, z]);
    for (let j = 0; j <= 3; j++) for (let i = 0; i <= 4; i++) {
      const f = (i / 4 - 0.5) * w, edge = [0.22, 0.75, 1, 0.8, 0.3][i], t = (1 - edge) * run * 0.3 + (noise2(x * 3 + i * 1.7, z * 3) - 0.5) * 0.3 - 0.16 + j / 3 * run * (0.35 + 0.65 * edge), px = x + dx * t - dz * f, pz = z + dz * t + dx * f, e = 0.25; n.set(H(px - e, pz) - H(px + e, pz), 2 * e, H(px, pz - e) - H(px, pz + e)).normalize();
      const off = 0.035 + 0.02 * (j === 1); pos.push(px + n.x * off, H(px, pz) + n.y * off, pz + n.z * off); nor.push(n.x, n.y, n.z); uv.push(u0 + i / 4 * 0.4 * w, 1 - j / 3); const v = tone * lerp(1.6, 0.8, j / 3); col.push(v, v, v);
      if (i && j) { const q = b + j * 5 + i; idx.push(q - 6, q - 1, q - 5, q - 5, q - 1, q); }
    }
    made++;
  }
  tex.wrapS = THREE.RepeatWrapping;
  const m = new THREE.Mesh(geom(pos, nor, uv, col, idx), new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); m.name = 'bank-roots'; m.receiveShadow = true; return m;
}

// lily pads and their flowers on the still creeks; they ride the water
function lilies(ctx, group, H, clear, r) {
  const R = 1, seg = 22, pos = [0, 0.004, 0], uv = [0.5, 0.5], col = [0.8, 0.9, 0.6], idx = [];
  for (let ring = 1; ring <= 3; ring++) for (let i = 0; i <= seg; i++) { const a = 0.16 + i / seg * (6.283 - 0.32), q = ring / 3, rr = R * q * (1 + 0.025 * Math.sin(a * 7)); pos.push(Math.cos(a) * rr, q > 0.9 ? 0.035 + 0.02 * Math.sin(a * 5) : 0.006, Math.sin(a) * rr); uv.push(0.5 + Math.cos(a) * q / 2, 0.5 + Math.sin(a) * q / 2); const s = q > 0.9 ? 0.86 : 1; col.push(s, s, s); if (i < seg) { const k = 1 + (ring - 1) * (seg + 1) + i; if (ring === 1) idx.push(0, k + 1, k); else { const p = k - seg - 1; idx.push(p, p + 1, k, p + 1, k + 1, k); } } }
  const g = geom(pos, null, uv, col, idx);
  const tex = canvasTex(256, 256, c => { const gr = c.createRadialGradient(128, 128, 4, 128, 128, 128); gr.addColorStop(0, '#a9b85c'); gr.addColorStop(0.25, '#6d8c36'); gr.addColorStop(0.85, '#4b702c'); gr.addColorStop(1, '#7a5a30'); c.fillStyle = gr; c.fillRect(0, 0, 256, 256); const q = rng(4); for (let i = 0; i < 20; i++) { const a = 0.16 + i / 19 * (6.283 - 0.32); c.strokeStyle = 'rgba(190,205,120,.55)'; c.lineWidth = 2; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82); c.lineTo(128 + Math.cos(a + 0.09) * 122, 128 + Math.sin(a + 0.09) * 122); c.moveTo(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82); c.lineTo(128 + Math.cos(a - 0.09) * 122, 128 + Math.sin(a - 0.09) * 122); c.stroke(); } for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(${90 + q() * 60},${60 + q() * 40},30,${q() * 0.4})`; c.beginPath(); c.arc(q() * 256, q() * 256, 1 + q() * 5, 0, 7); c.fill(); } });
  const list = []; const beds = [[-4.5, -3, 3.4], [4.5, -4, 3.2], [-17, 2.5, 4], [10.6, 5, 2.4], [10.8, 13.5, 2.5], [6.4, 27.5, 2.6], [-10.5, 25, 2.6], [-3.8, 30.5, 2], [21, -8.6, 2.6], [11.6, 20, 2.4]];
  for (const [bx, bz, br] of beds) for (let i = 0, k = 0; i < 160 && k < 24; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * br, x = bx + Math.cos(a) * d, z = bz + Math.sin(a) * d, s = 0.12 + r() * r() * 0.3; if (H(x, z) > -0.24 || list.some(p => Math.hypot(p.x - x, p.z - z) < (p.s + s) * 0.93)) continue; if (clear(x, z) < 0.9 && r() < 0.6) continue; list.push({ x, z, s, y: r() * 6.28, ph: r() * 6 }); k++; }
  const c = new THREE.Color(), im = instanced(g, new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.38, side: THREE.DoubleSide }), list.map(p => ({ m: new THREE.Matrix4().makeScale(p.s, 1, p.s).setPosition(p.x, 0.03, p.z), c: c.clone().setHSL(0.2 + r() * 0.08, 0.25, 0.68 + r() * 0.25) })), { cast: false });
  im.frustumCulled = false; group.add(im);
  // blossoms
  const fp = [], fn = [], fc = [], fi = []; for (let w = 0; w < 3; w++) for (let i = 0; i < 9; i++) { const a = (i + w * 0.33) / 9 * 6.283, L = 0.105 - w * 0.022, up = 0.35 + w * 0.55, ca = Math.cos(a), sa = Math.sin(a), k = fp.length / 3; for (const [t, wd, lift] of [[0, 0.006, 0], [0.5, 0.021, 0.5], [0.5, -0.021, 0.5], [1, 0, 1.08]]) { const o = Math.cos(up) * L * t, y = Math.sin(up) * L * lift + 0.012; fp.push(ca * o - sa * wd, y, sa * o + ca * wd); fn.push(ca * 0.3, 0.9, sa * 0.3); fc.push(1, 0.72 + t * 0.26 - w * 0.04, 0.85 + t * 0.12 - w * 0.12); } fi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const cg = new THREE.SphereGeometry(0.02, 8, 5).translate(0, 0.03, 0), k0 = fp.length / 3, CP = cg.attributes.position; for (let i = 0; i < CP.count; i++) { fp.push(CP.getX(i), CP.getY(i), CP.getZ(i)); fn.push(cg.attributes.normal.getX(i), cg.attributes.normal.getY(i), cg.attributes.normal.getZ(i)); fc.push(1, 0.62, 0.08); } for (let i = 0; i < cg.index.count; i++) fi.push(k0 + cg.index.getX(i));
  const fl = list.filter((_, i) => i % 9 === 4), fm = instanced(geom(fp, fn, null, fc, fi), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide, emissive: 0x3a2a30 }), fl.map(p => new THREE.Matrix4().makeTranslation(p.x, 0.04, p.z)), { cast: false }); fm.frustumCulled = false; group.add(fm);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), v = V(), s = V(); let turn = 0;
  return { update(t) {
    const W = ctx.water?.heightAt; if (!W) return; turn = (turn + 1) % 2;
    for (let i = turn; i < list.length; i += 2) { const p = list[i], y = W(p.x, p.z, t) || 0; e.set((y - (W(p.x, p.z + 0.4, t) || 0)) * 2, p.y + Math.sin(t * 0.2 + p.ph) * 0.06, ((W(p.x + 0.4, p.z, t) || 0) - y) * 2); m.compose(v.set(p.x + Math.sin(t * 0.35 + p.ph) * 0.03, y + 0.022, p.z), q.setFromEuler(e), s.set(p.s, 1, p.s)); im.setMatrixAt(i, m); }
    im.instanceMatrix.needsUpdate = true;
    if (!turn) { fl.forEach((p, i) => { m.makeScale(1.25, 1.25, 1.25).setPosition(p.x, (W(p.x, p.z, t) || 0) + 0.03, p.z); fm.setMatrixAt(i, m); }); fm.instanceMatrix.needsUpdate = true; }
  } };
}
