// make.mjs - computes the marble bust's main loft geometry (head+neck+shoulders)
// as an analytic radial displacement field, and emits a Sculta-Pipe script.
// Run: node make.mjs [--theta N] [--zstep S] [--out bust.sculta]
"use strict";

const args = process.argv.slice(2);
function argVal(name, dflt) {
  const i = args.indexOf("--" + name);
  return i >= 0 ? parseFloat(args[i + 1]) : dflt;
}
const N_THETA = argVal("theta", 72);
const Z_STEP = argVal("zstep", 0.004);
const OUT = (() => {
  const i = args.indexOf("--out");
  return i >= 0 ? args[i + 1] : "bust.sculta";
})();

const PI = Math.PI;
const deg = (d) => (d * PI) / 180;

// ---------- key landmark heights (meters, absolute Z) ----------
const Z_BASE_TOP = 0.07; // shoulders start here
const Z_CHIN = 0.355; // chin bottom / head local origin
const H = 0.24; // head height budget (chin to crown)
const Z_CROWN = Z_CHIN + H;

const h = (frac) => Z_CHIN + frac * H; // helper: fraction of head height -> absolute z
// landmark z's
const Z_MOUTH = Z_CHIN + 0.04; // lower lip line
const Z_UPPERLIP = Z_CHIN + 0.058;
const Z_NOSEBASE = Z_CHIN + 0.075;
const Z_NOSETIP = Z_CHIN + 0.115;
const Z_EYES = Z_CHIN + 0.15;
const Z_CHEEKBONE = Z_CHIN + 0.145;
const Z_BROW = Z_CHIN + 0.168;
const Z_JAWCORNER = Z_CHIN + 0.095;
const Z_HOLLOWCHEEK = Z_CHIN + 0.075;
const Z_CHINTIP = Z_CHIN + 0.012;
const Z_TEMPLE = Z_BROW;

// ---------- baseline profile control points: [z, sx(halfwidth), Rf(frontbase), Rb(backbase)] ----------
const BASE_PTS = [
  [0.07, 0.175, 0.125, 0.105],
  [0.09, 0.185, 0.135, 0.11],
  [0.11, 0.185, 0.135, 0.11],
  [0.14, 0.165, 0.12, 0.1],
  [0.18, 0.125, 0.095, 0.08],
  [0.22, 0.088, 0.072, 0.062],
  [0.26, 0.058, 0.053, 0.05],
  [0.3, 0.049, 0.048, 0.047],
  [0.335, 0.047, 0.047, 0.047],
  [Z_CHIN, 0.043, 0.044, 0.05],
  [Z_CHIN + 0.02, 0.048, 0.046, 0.056],
  [Z_CHIN + 0.045, 0.056, 0.05, 0.064],
  [Z_CHIN + 0.075, 0.064, 0.054, 0.072],
  [Z_CHIN + 0.1, 0.072, 0.059, 0.079],
  [Z_CHIN + 0.13, 0.079, 0.061, 0.083],
  [Z_CHIN + 0.15, 0.081, 0.061, 0.085],
  [Z_CHIN + 0.165, 0.08, 0.059, 0.083],
  [Z_CHIN + 0.185, 0.076, 0.057, 0.08],
  [Z_CHIN + 0.2, 0.071, 0.054, 0.075],
  [Z_CHIN + 0.215, 0.064, 0.049, 0.068],
  [Z_CHIN + 0.228, 0.055, 0.042, 0.059],
  [Z_CHIN + 0.235, 0.044, 0.034, 0.047],
  [Z_CROWN, 0.01, 0.01, 0.01],
];

function smoothstep(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}
// Catmull-Rom cubic through pts[i..i+1], using neighbours for tangents (clamped at ends).
// Gives C1-continuous curves across many control points without the banding smoothstep causes.
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t,
    t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}
function lerpArr(pts, z, idx) {
  const n = pts.length;
  if (z <= pts[0][0]) return pts[0][idx];
  if (z >= pts[n - 1][0]) return pts[n - 1][idx];
  for (let i = 0; i < n - 1; i++) {
    const z0 = pts[i][0],
      z1 = pts[i + 1][0];
    if (z >= z0 && z <= z1) {
      const t = (z - z0) / (z1 - z0);
      const p0 = pts[Math.max(0, i - 1)][idx];
      const p1 = pts[i][idx];
      const p2 = pts[i + 1][idx];
      const p3 = pts[Math.min(n - 1, i + 2)][idx];
      return catmullRom(p0, p1, p2, p3, t);
    }
  }
  return pts[n - 1][idx];
}
const baseSx = (z) => lerpArr(BASE_PTS, z, 1);
const baseRf = (z) => lerpArr(BASE_PTS, z, 2);
const baseRb = (z) => lerpArr(BASE_PTS, z, 3);

// ---------- angle helpers ----------
function angDiffDeg(a, b) {
  let d = a - b;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}
function raisedCos(d, w) {
  if (w <= 0) return 0;
  const ad = Math.abs(d);
  if (ad >= w) return 0;
  return 0.5 * (1 + Math.cos((PI * ad) / w));
}
// symmetric bump: places amp at +t0 and -t0 (or just t0=0 for a single centered bump)
function bump(thetaDeg, z, t0, wT, z0, wZ, amp, mirror = true) {
  const fz = raisedCos(z - z0, wZ);
  if (fz <= 0) return 0;
  if (t0 === 0) {
    return amp * fz * raisedCos(angDiffDeg(thetaDeg, 0), wT);
  }
  let v = amp * fz * raisedCos(angDiffDeg(thetaDeg, t0), wT);
  if (mirror) v += amp * fz * raisedCos(angDiffDeg(thetaDeg, -t0), wT);
  return v;
}

// piecewise-linear envelope helper: pts = [[z,val], ...] sorted ascending
function envelope(z, pts) {
  // pts given high-z-first or low-z-first; normalize ascending by z for catmullRom lookup.
  const sorted = pts.slice().sort((a, b) => a[0] - b[0]);
  const n = sorted.length;
  if (z <= sorted[0][0]) return sorted[0][1];
  if (z >= sorted[n - 1][0]) return sorted[n - 1][1];
  for (let i = 0; i < n - 1; i++) {
    const z0 = sorted[i][0],
      z1 = sorted[i + 1][0];
    if (z >= z0 && z <= z1) {
      const t = (z - z0) / (z1 - z0);
      const p0 = sorted[Math.max(0, i - 1)][1];
      const p1 = sorted[i][1];
      const p2 = sorted[i + 1][1];
      const p3 = sorted[Math.min(n - 1, i + 2)][1];
      return catmullRom(p0, p1, p2, p3, t);
    }
  }
  return sorted[n - 1][1];
}

// ---------- facial feature bump field ----------
function featureDelta(thetaDeg, z) {
  let d = 0;
  // brow ridge (wide, centered) + glabella
  d += bump(thetaDeg, z, 0, 60, Z_BROW, 0.02, 0.0085);
  // glabella bump removed for smoothness
  // eye socket hollows (deep-set)
  d += bump(thetaDeg, z, 23, 13, Z_EYES - 0.004, 0.038, -0.0115);

  // ---- nose: dedicated vertical projection ramp (root -> tip -> base -> philtrum) ----
  // control points use clean, well-separated offsets from Z_CHIN to avoid any ordering collisions.
  {
    const proj = envelope(z, [
      [Z_CHIN + 0.048, 0.0],
      [Z_CHIN + 0.062, 0.12],
      [Z_CHIN + 0.078, 0.45],
      [Z_CHIN + 0.098, 0.78],
      [Z_CHIN + 0.115, 1.0],
      [Z_CHIN + 0.13, 0.78],
      [Z_CHIN + 0.145, 0.52],
      [Z_CHIN + 0.16, 0.28],
      [Z_CHIN + 0.175, 0.12],
      [Z_CHIN + 0.19, 0.0],
    ]);
    const wT = envelope(z, [
      [Z_CHIN + 0.05, 9],
      [Z_CHIN + 0.08, 15],
      [Z_CHIN + 0.098, 13],
      [Z_CHIN + 0.115, 12],
      [Z_CHIN + 0.14, 10.5],
      [Z_CHIN + 0.17, 10],
    ]);
    d += proj * 0.026 * raisedCos(angDiffDeg(thetaDeg, 0), wT);
  }
  // nose ala (wings) flare just above the base, beside the narrow tip ramp
  d += bump(thetaDeg, z, 11, 9, Z_NOSEBASE + 0.004, 0.015, 0.0042);
  // nostril shadow
  d += bump(thetaDeg, z, 7, 8, Z_NOSEBASE - 0.008, 0.01, -0.0022);
  // philtrum groove (kept wide in theta so it stays well-sampled, not a single-vertex notch)
  d += bump(thetaDeg, z, 0, 10, (Z_NOSEBASE + Z_UPPERLIP) / 2 - 0.004, 0.012, -0.0017);
  // upper + lower lip
  d += bump(thetaDeg, z, 0, 17, Z_UPPERLIP, 0.015, 0.0072);
  d += bump(thetaDeg, z, 0, 19, Z_MOUTH + 0.002, 0.017, 0.0082);
  // downturned mouth corners
  d += bump(thetaDeg, z, 16, 9, Z_MOUTH + 0.006, 0.016, -0.0018);

  // ---- chin: dedicated projection ramp, strong forward boss. Eases up gently through the
  // neck (no undercut dip) then recedes smoothly toward the mouth. ----
  {
    const proj = envelope(z, [
      [0.3, 0.0],
      [Z_CHIN - 0.03, 0.4],
      [Z_CHIN - 0.012, 0.72],
      [Z_CHINTIP, 1.0],
      [Z_CHIN + 0.002, 0.9],
      [Z_CHIN + 0.025, 0.5],
      [Z_CHIN + 0.038, 0.15],
      [Z_CHIN + 0.048, 0.0],
    ]);
    const wT = envelope(z, [
      [Z_CHIN - 0.01, 17],
      [Z_CHINTIP, 21],
      [Z_CHIN + 0.025, 19],
    ]);
    d += proj * 0.0255 * raisedCos(angDiffDeg(thetaDeg, 0), wT);
  }
  // jaw angle / angular jawline
  d += bump(thetaDeg, z, 41, 16, Z_JAWCORNER, 0.03, 0.0088);
  // cheekbone ridge
  d += bump(thetaDeg, z, 39, 14, Z_CHEEKBONE, 0.024, 0.0062);
  // hollow / gaunt cheek
  d += bump(thetaDeg, z, 42, 20, Z_HOLLOWCHEEK, 0.038, -0.0085);
  // temple hollow
  d += bump(thetaDeg, z, 57, 15, Z_TEMPLE, 0.03, -0.0038);
  // nasolabial fold (approx, fixed t0 near mouth/cheek junction)
  d += bump(thetaDeg, z, 15, 8, (Z_NOSEBASE + Z_MOUTH) / 2, 0.02, -0.0024);

  // ---- beard mass (jaw/chin/upper-neck, excludes mouth & cheeks) ----
  const bz0 = Z_CHIN - 0.012,
    bz1 = Z_CHIN + 0.015,
    bz2 = Z_CHIN + 0.125,
    bz3 = Z_CHIN + 0.158;
  let zAmp = 0;
  if (z >= bz0 && z < bz1) zAmp = 0.5 * (1 - Math.cos((PI * (z - bz0)) / (bz1 - bz0)));
  else if (z >= bz1 && z <= bz2) zAmp = 1;
  else if (z > bz2 && z <= bz3) zAmp = 0.5 * (1 + Math.cos((PI * (z - bz2)) / (bz3 - bz2)));
  if (zAmp > 0) {
    const thetaWide = raisedCos(0, 1); // placeholder unused
    const thetaMaskVal = (() => {
      const ad = Math.abs(angDiffDeg(thetaDeg, 0));
      if (ad >= 100) return 0;
      if (ad <= 90) return 1;
      return 0.5 * (1 + Math.cos((PI * (ad - 90)) / 10));
    })();
    // mouth exclusion window (keeps lips & mustache area bare)
    const mz0 = Z_MOUTH - 0.01,
      mz1 = Z_UPPERLIP + 0.022;
    let mouthMask = 0;
    if (z >= mz0 && z <= mz1) {
      const ad = Math.abs(angDiffDeg(thetaDeg, 0));
      mouthMask = raisedCos(ad, 26) * raisedCos(z - (mz0 + mz1) / 2, (mz1 - mz0) / 2 + 0.001);
    }
    const beardThick = 0.0115;
    d += zAmp * thetaMaskVal * (1 - mouthMask) * beardThick;
  }

  return d;
}

// ---------- hair volume (subtle, above hairline) ----------
function hairDelta(thetaDeg, z) {
  const Z_HAIRLINE = Z_CHIN + 0.225;
  if (z < Z_HAIRLINE - 0.01) return 0;
  const f = raisedCos(z - Z_CROWN * 0 - (Z_HAIRLINE + (Z_CROWN - Z_HAIRLINE) / 2), (Z_CROWN - Z_HAIRLINE) / 2 + 0.01);
  // bare face strip stays bare (no hair volume over the face itself, only sides/top/back)
  const faceMask = 1 - raisedCos(angDiffDeg(thetaDeg, 0), 48);
  return f * 0.006 * Math.max(faceMask, 0.25);
}

// a single soft diagonal drape-fold groove running from (zBot,thetaBot) to (zTop,thetaTop),
// mirrored left/right. Reads as a classical cloak fold across the chest, not damage.
function drapeFold(thetaDeg, z, zBot, thetaBot, zTop, thetaTop, wT, amp, edge) {
  if (z < zBot - edge || z > zTop + edge) return 0;
  const tt = Math.max(0, Math.min(1, (z - zBot) / (zTop - zBot)));
  const t0 = thetaBot + tt * (thetaTop - thetaBot);
  let edgeMask = 1;
  if (z < zBot) edgeMask = 1 - (zBot - z) / edge;
  else if (z > zTop) edgeMask = 1 - (z - zTop) / edge;
  edgeMask = smoothstep(edgeMask);
  const shape = raisedCos(angDiffDeg(thetaDeg, t0), wT);
  return amp * edgeMask * shape;
}
function drapeDelta(thetaDeg, z) {
  let d = 0;
  // two folds per side, draping from the base of the neck out toward the shoulder seam
  d += drapeFold(thetaDeg, z, 0.11, 60, 0.3, 26, 9, -0.007, 0.03);
  d += drapeFold(thetaDeg, z, 0.11, -60, 0.3, -26, 9, -0.007, 0.03);
  d += drapeFold(thetaDeg, z, 0.13, 95, 0.27, 48, 10, -0.0055, 0.03);
  d += drapeFold(thetaDeg, z, 0.13, -95, 0.27, -48, 10, -0.0055, 0.03);
  return d;
}

function radiusAt(thetaDeg, z) {
  const t = deg(thetaDeg);
  const sx = baseSx(z);
  const rf = baseRf(z);
  const rb = baseRb(z);
  const c = Math.cos(t);
  const baseR = Math.sqrt(0); // unused, kept for clarity
  // elliptical blend using (x = sx*sin t), with front/back radius chosen by sign of cos(t)
  const rUsed = c >= 0 ? rf : rb;
  // Build via superellipse-like param: treat as ellipse with radii (sx, rUsed) directly on unit circle param t
  // x = sx*sin(t); y = -rUsed*cos(t) satisfies ellipse eq automatically.
  const delta = featureDelta(thetaDeg, z) + hairDelta(thetaDeg, z) + drapeDelta(thetaDeg, z);
  return { sx, rUsed, delta };
}

function pointAt(thetaDeg, z) {
  const t = deg(thetaDeg);
  const { sx, rUsed, delta } = radiusAt(thetaDeg, z);
  // scale the delta onto both axes proportionally to keep a consistent "outward normal" push
  const sxEff = sx + delta;
  const rEff = rUsed + delta;
  const x = sxEff * Math.sin(t);
  const y = -rEff * Math.cos(t);
  return [x, y];
}

function fmt(n) {
  let s = n.toFixed(6);
  if (s === "-0.000000") s = "0.000000";
  return s;
}

if (args.includes("--probe")) {
  const z = argVal("z", 0.52);
  for (let th = -6; th <= 6; th += 0.5) {
    const [x, y] = pointAt(th, z);
    console.log(th.toFixed(2), x.toFixed(6), y.toFixed(6), featureDelta(th, z).toFixed(6));
  }
  process.exit(0);
}
if (args.includes("--scanz")) {
  const z0 = argVal("z0", 0.4);
  const z1 = argVal("z1", 0.46);
  const stepz = argVal("stepz", 0.001);
  let prevY = null,
    prevDy = null;
  for (let z = z0; z <= z1 + 1e-9; z += stepz) {
    const [x, y] = pointAt(0, z);
    const dy = prevY === null ? null : (y - prevY) / stepz;
    const ddy = prevDy === null || dy === null ? null : (dy - prevDy) / stepz;
    console.log(
      z.toFixed(5),
      y.toFixed(7),
      dy === null ? "" : dy.toFixed(5),
      ddy === null ? "" : ddy.toFixed(5)
    );
    prevY = y;
    prevDy = dy;
  }
  process.exit(0);
}

// ---------- build z samples ----------
const zs = [];
for (let z = Z_BASE_TOP; z < Z_CROWN - 1e-9; z += Z_STEP) zs.push(z);
zs.push(Z_CROWN);

// Phase-shift so the ring's wrap seam (between its last and first points) lands at the
// BACK of the head (theta=180) rather than across the face -- avoids a lit shading seam
// running down the nose/lips/chin.
const thetas = [];
for (let i = 0; i < N_THETA; i++) thetas.push(-180 + (360 * i) / N_THETA);

const lines = [];
lines.push(`# Generated by make.mjs -- analytic radial-displacement bust loft`);
lines.push(`# theta samples: ${N_THETA}, z samples: ${zs.length}`);
lines.push(`bust_pts = [`);
for (let zi = 0; zi < zs.length; zi++) {
  const z = zs[zi];
  const pts = thetas.map((th) => {
    const [x, y] = pointAt(th, z);
    return `(${fmt(x)},${fmt(y)})`;
  });
  const comma = zi < zs.length - 1 ? "," : "";
  lines.push(`  (${fmt(z)}, [${pts.join(",")}])${comma}`);
}
lines.push(`]`);

lines.push(``);
lines.push(`bust = loft(bust_pts, segs=${N_THETA}) | smooth(angle=89)`);

// ---------- ears: simple flattened, smoothly-embedded ovals (stylized, classical-marble
// treatment -- no sharp inner bowl, so they read as part of the stone, not a bolt-on). ----------
const Z_EAR = Z_CHIN + 0.135;
const EAR_HALF_H = 0.038;
const sxEar = baseSx(Z_EAR);
// most of the ear overlaps the head; only a modest lip stands proud of the surface.
const xEar = sxEar + 0.001;
function earPart(name, xSign) {
  const x = xSign * xEar;
  lines.push(``);
  lines.push(`${name} = sphere(${EAR_HALF_H.toFixed(4)}, segs=28)`);
  lines.push(`  | scale(0.48, 0.52, 1.0)`);
  lines.push(`  | rot(13, 0, 0)`);
  lines.push(`  | move(${fmt(x)}, 0.002, ${fmt(Z_EAR)})`);
  // shallow lobe: a small flattened bump added at the bottom, not a separate dangling ball
  lines.push(
    `  | add(sphere(0.016, segs=16) | scale(0.6,0.62,0.7), at=(${fmt(x * 0.97)},0.001,${fmt(Z_EAR - EAR_HALF_H + 0.007)}))`
  );
  lines.push(`  | smooth(angle=60)`);
}
earPart("ear_r", 1);
earPart("ear_l", -1);

// ---------- base / plinth: a flat-backed rounded block (classic square plinth), so the
// signature can sit flush on a true flat back face instead of a curved cylinder wall. ----------
const BASE_SX = 0.185; // half-width (x) -- a touch wider than the shoulders so they don't overhang
const BASE_SY = 0.145; // half-depth (y)
const BASE_H = 0.07;
lines.push(``);
lines.push(
  `base = box(${(2 * BASE_SX).toFixed(4)}, ${(2 * BASE_SY).toFixed(4)}, ${BASE_H}, z0=0.0)` +
    ` | bevel(vertical, 0.022, segs=3) | bevel(top_rim, 0.012) | bevel(bottom_rim, 0.016, segs=2) | smooth(angle=35)`
);

// ---------- signature (raised text on the BACK of the base, readable from behind) ----------
const SIGNER_NAME = "Claude Sonnet 5";
const SIG_HEIGHT = 0.02;
const SIG_DEPTH = 0.006;
const sigY = BASE_SY - 0.002; // sits flush with the flat back face, raised letters poke outward past it
const sigZ = BASE_H / 2;
lines.push(``);
lines.push(
  `signature = text3d("${SIGNER_NAME}", height=${SIG_HEIGHT}, depth=${SIG_DEPTH}) | rot(-90,180,0) | move(0.0, ${fmt(sigY)}, ${fmt(sigZ)})`
);

const fs = await import("node:fs");
fs.writeFileSync(OUT, lines.join("\n") + "\n");
console.error(`wrote ${OUT}: ${zs.length} rings x ${N_THETA} pts = ${zs.length * N_THETA} points`);
