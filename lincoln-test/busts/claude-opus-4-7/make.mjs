// Build a Sculta-Pipe source for an Abraham Lincoln bust.
// Coords: Z up. Face looks toward -Y. Units: meters.
// Model name signed: Claude Opus 4.7
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "bust.sculta");

const PI = Math.PI;
const fmt = (n) => (Math.abs(n) < 1e-6 ? 0 : +n.toFixed(5));
const v2 = (x, y) => `(${fmt(x)},${fmt(y)})`;

// ======================================================================
// Geometry conventions
//   X: left/right  (Lincoln's RIGHT ear at +X, since he faces -Y)
//   Y: front/back  (face at -Y; back of head at +Y)
//   Z: vertical
//
// Approximate head landmarks:
//   -0.03 : bottom of jaw line
//    0.00 : chin tip
//    0.03 : mental sulcus (below lip)
//    0.06 : lower lip
//    0.085: upper lip
//    0.11 : nose base
//    0.145: nose tip
//    0.18 : eye level
//    0.205: brow
//    0.23 : forehead middle
//    0.285: crown
//
// Neck:        -0.21 to -0.02
// Shoulders:   -0.33 to -0.10
// Plinth base: -0.41 to -0.33
// ======================================================================

function closedLoop(nPoints, f) {
  const pts = [];
  for (let i = 0; i < nPoints; i++) {
    const t = (i / nPoints) * 2 * PI - PI; // -PI..PI
    pts.push(f(t));
  }
  return pts;
}

function sliceStr([z, pts]) {
  return `(${fmt(z)}, [${pts.map(([x, y]) => v2(x, y)).join(",")}])`;
}

function smoothstep(t) { return t * t * (3 - 2 * t); }
function ramp(u, a, b, atA, atB) {
  if (u <= a) return atA;
  if (u >= b) return atB;
  return atA + (atB - atA) * smoothstep((u - a) / (b - a));
}
function gauss(u, c, w) {
  return Math.exp(-((u - c) * (u - c)) / (2 * w * w));
}

// =============================================================
// HEAD + FACE as one smooth loft, shaped to carry anatomy.
// =============================================================
function headOutline(z) {
  const zMin = -0.03, zMax = 0.302;
  const u = Math.max(0, Math.min(1, (z - zMin) / (zMax - zMin)));

  // ---- Width (half-width radius in X) ----
  // Narrow at chin, broad across cheekbones, small temple pinch, rounded skull,
  // then taper to near-zero at the crown so the top closes to a point.
  let rx = 0.085 * (
    0.42
    + ramp(u, 0.00, 0.08, 0.00, 0.20)     // chin → jaw widens
    + ramp(u, 0.08, 0.36, 0.00, 0.37)     // jaw → cheekbone max
    + ramp(u, 0.36, 0.58, 0.00, -0.05)    // narrows into temple
    - gauss(u, 0.70, 0.08) * 0.07         // temple pinch
    + ramp(u, 0.60, 0.80, 0.00, 0.12)     // crown bulge
    - ramp(u, 0.85, 1.00, 0.00, 0.55)     // soft taper to top
  );

  // ---- Face (front, -Y) depth ----
  let ryF = 0.098 * (
    0.48
    + ramp(u, 0.00, 0.22, 0.00, 0.40)     // chin → mid-face forward
    + ramp(u, 0.22, 0.55, 0.00, 0.12)     // cheek fullness into eye level
    + gauss(u, 0.65, 0.05) * 0.04         // slight brow fullness
    - ramp(u, 0.72, 0.85, 0.00, 0.18)     // forehead slopes back
    - ramp(u, 0.88, 1.00, 0.00, 0.55)     // soft taper to top
  );

  // ---- Back (occiput, +Y) depth ----
  let ryB = 0.108 * (
    0.52
    + ramp(u, 0.00, 0.22, 0.00, 0.38)     // under-jaw rounds in
    + ramp(u, 0.22, 0.68, 0.00, 0.10)     // back of head fills out
    - ramp(u, 0.85, 1.00, 0.00, 0.60)     // soft taper to top
  );

  const nPoints = 80;
  return closedLoop(nPoints, (theta) => {
    const cs = Math.cos(theta), sn = Math.sin(theta);

    // Base asymmetric ellipse.
    let x = rx * cs;
    let y = sn < 0 ? -ryF * Math.abs(sn) : ryB * sn;

    // Jaw corner: around z = 0.02..0.05 (lower face), make the sides square off slightly.
    if (u > 0.08 && u < 0.26) {
      const jawT = Math.sin(((u - 0.08) / 0.18) * PI);
      const cornerStrength = Math.exp(-((Math.abs(theta) - 1.15) ** 2) / 0.07);
      x += 0.004 * Math.sign(cs) * cornerStrength * jawT;
    }

    // Forward cheek bulge (cheekbone level, z ≈ 0.14..0.18)
    if (u > 0.50 && u < 0.68) {
      const cheekT = Math.sin(((u - 0.50) / 0.18) * PI);
      // bulge at sides and front (theta ~ -2.2, -0.94)
      const bulge = Math.exp(-((Math.abs(theta) - 1.9) ** 2) / 0.10) * 0.003;
      if (sn < -0.1) y -= bulge * cheekT * Math.abs(sn);
    }

    // Occipital fullness: back of head z ≈ 0.19..0.28
    if (u > 0.58 && u < 0.95) {
      const t = Math.sin(((u - 0.58) / 0.37) * PI);
      if (sn > 0.2) y += 0.0038 * sn * t;
    }

    // Chin point: sharpen to a point at the very front near u=0
    if (u < 0.1 && sn < -0.3) {
      const taper = Math.pow((0.1 - u) / 0.1, 1.2);
      y -= 0.0055 * Math.pow(Math.abs(sn), 2.5) * taper;
    }

    return [x, y];
  });
}

const zHeadLevels = [];
const NHEAD = 48;
for (let i = 0; i < NHEAD; i++) {
  const z = -0.03 + (0.302 - -0.03) * i / (NHEAD - 1);
  zHeadLevels.push(z);
}
const headSlices = zHeadLevels.map((z) => [z, headOutline(z)]);
const headLoft = `head = loft([${headSlices.map(sliceStr).join(",")}]) | subsurf(levels=1) | smooth(angle=50)`;

// =============================================================
// BROW RIDGE — small forward ridge above the eye area
// =============================================================
function browShape() {
  // Soft forward bulge spread across a taller Z range so it blends into the
  // forehead and arcs toward the eye sockets.
  const L = [];
  const zBot = 0.175, zTop = 0.235;
  const steps = 14;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const z = zBot + (zTop - zBot) * t;
    // tz: 0 at lower edge, 1 at brow apex (~z=0.21), 0 at upper edge
    const tz = Math.pow(Math.sin(Math.max(0, t) * PI), 0.9);
    const pts = closedLoop(40, (theta) => {
      const cs = Math.cos(theta), sn = Math.sin(theta);
      const xr = 0.062 - 0.010 * (1 - tz);        // narrower at edges
      const yC = -0.080;
      const frontProj = Math.max(0, -sn);
      const ryF = 0.004 + 0.013 * tz * Math.pow(frontProj, 0.7);
      const ryB = 0.005;
      const x = xr * cs;
      const y = sn < 0 ? yC - ryF * Math.abs(sn) : yC + ryB * sn;
      return [x, y];
    });
    L.push([z, pts]);
  }
  return L;
}

// Closed-eye almond bulges — fill the shadowed sockets and read as eyes in marble
function eyeShape(side) {
  const L = [];
  const zBot = 0.172, zTop = 0.198;
  const steps = 7;
  // cx = centers at ±0.028 (about one eye-width from nose)
  const cx = 0.030 * side;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const z = zBot + (zTop - zBot) * t;
    const bulge = Math.sin(t * PI);
    const rx = 0.018 * (0.5 + 0.5 * bulge);     // eye width
    const ry = 0.014 * (0.5 + 0.5 * bulge);     // eye front-back thickness
    const yC = -0.078;
    const pts = closedLoop(20, (theta) => {
      const cs = Math.cos(theta), sn = Math.sin(theta);
      const x = cx + rx * cs;
      // Slight almond: steeper on the back side (nearer to brow)
      const y = yC + ry * sn;
      return [x, y];
    });
    L.push([z, pts]);
  }
  return L;
}
const eyeR = `eye_r = loft([${eyeShape(1).map(sliceStr).join(",")}]) | smooth(angle=50)`;
const eyeL = `eye_l = loft([${eyeShape(-1).map(sliceStr).join(",")}]) | smooth(angle=50)`;
const browLoft = `brow = loft([${browShape().map(sliceStr).join(",")}]) | smooth(angle=55)`;

// =============================================================
// NOSE — long, slightly aquiline
// =============================================================
function noseShape() {
  const L = [];
  // samples: [z, yOff, rF, rB, hx, pointiness]
  const samples = [
    [0.108, -0.085, 0.015, 0.008, 0.018, 1.1],   // nostril wings
    [0.120, -0.095, 0.015, 0.006, 0.015, 1.1],
    [0.131, -0.100, 0.015, 0.005, 0.012, 1.15],  // just below tip
    [0.142, -0.102, 0.013, 0.005, 0.011, 1.2],   // tip (most forward)
    [0.152, -0.100, 0.011, 0.005, 0.010, 1.1],
    [0.163, -0.094, 0.009, 0.005, 0.009, 1.0],   // soft indent above tip
    [0.173, -0.098, 0.010, 0.005, 0.0095, 1.0],  // aquiline bridge bump
    [0.184, -0.093, 0.009, 0.005, 0.010, 1.0],
    [0.196, -0.086, 0.008, 0.006, 0.011, 1.0],
    [0.208, -0.078, 0.007, 0.007, 0.012, 1.0],
    [0.218, -0.075, 0.005, 0.008, 0.012, 1.0],
  ];
  for (const [z, yOff, rF, rB, hx, p] of samples) {
    const pts = closedLoop(32, (theta) => {
      const cs = Math.cos(theta), sn = Math.sin(theta);
      const x = hx * cs;
      const y = sn < 0
        ? yOff + rF * -Math.pow(Math.abs(sn), 1.3) * p
        : yOff + rB * sn;
      return [x, y];
    });
    L.push([z, pts]);
  }
  return L;
}
const noseLoft = `nose = loft([${noseShape().map(sliceStr).join(",")}]) | smooth(angle=50)`;

// =============================================================
// MOUTH (closed thin lips) — a flat elongated ellipsoid bump below the nose,
// visible between nose and beard.
// =============================================================
function mouthShape() {
  const L = [];
  // z range: 0.065 to 0.095
  const samples = [
    [0.063, -0.082, 0.025, 0.003, 0.004],  // lower lip wide, thin
    [0.072, -0.088, 0.025, 0.004, 0.005],  // lip corners
    [0.080, -0.091, 0.024, 0.004, 0.005],  // lip join
    [0.088, -0.088, 0.022, 0.004, 0.005],
    [0.096, -0.084, 0.018, 0.003, 0.004],
  ];
  for (const [z, yC, rx, ryF, ryB] of samples) {
    const pts = closedLoop(18, (theta) => {
      const cs = Math.cos(theta), sn = Math.sin(theta);
      const x = rx * cs;
      const y = yC - ryF * Math.max(0, -sn) + ryB * Math.max(0, sn);
      return [x, y];
    });
    L.push([z, pts]);
  }
  return L;
}
const mouthLoft = `mouth = loft([${mouthShape().map(sliceStr).join(",")}]) | smooth(angle=50)`;

// =============================================================
// HAIR — skullcap, carefully blended, with receding front
// =============================================================
function hairShape() {
  // Hair hugs head to z ≈ 0.28 then tapers into a hemisphere.
  const L = [];
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const z = 0.192 + (0.302 - 0.192) * Math.pow(t, 0.95);

    // Rounded cap top using sphere-like taper for last 25% of slices.
    // scalpScale: 1.00 at hairline → smoothly down to ~0 at the crown.
    let scalpScale;
    if (t < 0.70) {
      scalpScale = 1.0 - 0.05 * t;
    } else {
      const u = (t - 0.70) / 0.30;
      // sqrt(1 - u^2) scaled from 0.95 → 0
      scalpScale = 0.95 * Math.sqrt(Math.max(0, 1 - u * u));
    }

    // Hair volume thickness (above the head surface):
    const edgeTaper = Math.sin(Math.min(1, t * 1.3) * PI); // 0 at ends, 1 in middle-ish
    const thickness = 0.0020 + 0.005 * edgeTaper;

    const u = Math.max(0, Math.min(1, (z - -0.03) / (0.288 - -0.03)));

    const pts = closedLoop(56, (theta) => {
      const cs = Math.cos(theta), sn = Math.sin(theta);
      // Head radius at this z (same formula as head loft)
      let rxHead = 0.085 * (
        0.42
        + ramp(u, 0.00, 0.08, 0.00, 0.20)
        + ramp(u, 0.08, 0.38, 0.00, 0.37)
        + ramp(u, 0.38, 0.60, 0.00, -0.05)
        - gauss(u, 0.72, 0.08) * 0.07
        + ramp(u, 0.65, 1.00, 0.00, 0.12)
      );
      let ryHeadF = 0.098 * (
        0.48
        + ramp(u, 0.00, 0.22, 0.00, 0.40)
        + ramp(u, 0.22, 0.55, 0.00, 0.12)
        + gauss(u, 0.66, 0.05) * 0.04
        - ramp(u, 0.75, 1.00, 0.00, 0.18)
      );
      let ryHeadB = 0.108 * (
        0.52
        + ramp(u, 0.00, 0.22, 0.00, 0.38)
        + ramp(u, 0.22, 0.68, 0.00, 0.10)
        - ramp(u, 0.85, 1.00, 0.00, 0.14)
      );
      // Apply crown shrink to the head radii (hair tapers to a point)
      rxHead  *= scalpScale;
      ryHeadF *= scalpScale;
      ryHeadB *= scalpScale;

      // Add hair volume above the scalp
      let rx = rxHead + thickness;
      let ryF = ryHeadF + thickness;
      let ryB = ryHeadB + thickness + 0.002 * edgeTaper;

      // Receding hairline: pull front of hair back on the lowest slices
      if (t < 0.30) {
        const h = (0.30 - t) / 0.30;
        if (sn < -0.2) {
          const retreat = 0.007 * h;
          ryF -= retreat * Math.pow(Math.abs(sn), 1.3);
        }
      }

      // Waviness
      const wave = 0.0022 * Math.sin(theta * 5 + t * 1.4) * edgeTaper;
      rx += wave;
      ryB += wave * 0.6;

      // Small asymmetric parting ridge on -X side
      if (cs < -0.15 && sn < -0.05 && t < 0.5) {
        const ridge = 0.004 * Math.exp(-((cs + 0.42) ** 2) / 0.04) * (0.5 - t) / 0.5;
        ryF += ridge;
      }

      let x = rx * cs;
      let y = sn < 0 ? -ryF * Math.abs(sn) : ryB * sn;
      return [x, y];
    });
    L.push([z, pts]);
  }
  return L;
}
const hairLoft = `hair = loft([${hairShape().map(sliceStr).join(",")}]) | subsurf(levels=1) | smooth(angle=50)`;

// A sphere "crown cap" to visibly round the hair top where the loft
// cannot close to a true point. Fully spherical, well-covered by hair top.
const crownCap = `crown = sphere(0.058, segs=24) | move(0,0.005,0.25) | smooth(angle=50)`;

// =============================================================
// BEARD — chin curtain, wraps jawline, no mustache
// =============================================================
function beardShape() {
  const L = [];
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const z = -0.065 + (0.095 - -0.065) * t;
    const pts = closedLoop(60, (theta) => {
      const cs = Math.cos(theta), sn = Math.sin(theta);
      let rx = 0.092;
      let ryF = 0.112;
      let ryB = 0.102;

      // Taper beard to narrow at bottom (pointed chin curtain)
      if (z < 0.0) {
        const down = (0.0 - z) / 0.065;
        rx  *= 1 - down * 0.55;
        ryF *= 1 - down * 0.50;
        ryB *= 1 - down * 0.60;
      }
      // Narrow to sideburns as rises
      if (z > 0.05) {
        const up = (z - 0.05) / 0.045;
        rx  *= 1 - up * 0.10;
        ryF *= 1 - up * 0.08;
        ryB *= 1 - up * 0.20;
      }

      // No mustache: upper front cut back toward face
      if (z > 0.04 && sn < -0.2) {
        const f = (z - 0.04) / 0.055;
        const front = Math.max(0, -sn);
        const pull = Math.min(1, f * front * 1.4);
        ryF *= 1 - 0.78 * pull;
      }

      // Soft waviness
      const wave = 0.0032 * Math.sin(theta * 8 + z * 30) * Math.sin(t * PI);
      rx += wave;

      let x = rx * cs;
      let y = sn < 0 ? -0.012 - ryF * Math.abs(sn) : -0.012 + ryB * sn;
      return [x, y];
    });
    L.push([z, pts]);
  }
  return L;
}
const beardLoft = `beard = loft([${beardShape().map(sliceStr).join(",")}]) | subsurf(levels=1) | smooth(angle=40)`;

// =============================================================
// EARS — simple ovoid ears on each side
// =============================================================
function earShape(side) {
  const L = [];
  const zBot = 0.135, zTop = 0.210;
  const steps = 10;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const z = zBot + (zTop - zBot) * t;
    const bulge = Math.sin(t * PI);
    const rx = 0.006 + 0.013 * bulge;
    const ry = 0.018 + 0.007 * bulge;
    const cx = (0.082 + 0.012 * bulge) * side;
    const yC = -0.006;
    const pts = closedLoop(20, (theta) => {
      const cs = Math.cos(theta), sn = Math.sin(theta);
      const x = cx + rx * cs;
      const y = yC + ry * sn;
      return [x, y];
    });
    L.push([z, pts]);
  }
  return L;
}
const earR = `ear_r = loft([${earShape(1).map(sliceStr).join(",")}]) | smooth(angle=50)`;
const earL = `ear_l = loft([${earShape(-1).map(sliceStr).join(",")}]) | smooth(angle=50)`;

// =============================================================
// NECK — tapering into shoulders
// =============================================================
function neckShape() {
  const L = [];
  const zBot = -0.22, zTop = -0.015;
  const steps = 10;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const z = zBot + (zTop - zBot) * t;
    const n = 40;
    // Widen significantly toward the bottom (as it joins shoulders)
    const widen = 1 + 0.65 * Math.pow(1 - t, 1.5);
    const rx = 0.038 * widen;
    const ryF = 0.034 * widen;
    const ryB = 0.047 * widen;
    const pts = closedLoop(n, (theta) => {
      const cs = Math.cos(theta), sn = Math.sin(theta);
      const x = rx * cs;
      const y = sn < 0 ? -0.015 - ryF * Math.abs(sn) : -0.015 + ryB * sn;
      return [x, y];
    });
    L.push([z, pts]);
  }
  return L;
}
const neckLoft = `neck = loft([${neckShape().map(sliceStr).join(",")}]) | smooth(angle=60)`;

// =============================================================
// SHOULDERS / BUST DRAPE — classical truncated bust
// =============================================================
function shouldersShape() {
  // Classical bust silhouette:
  //  - top (near neck): narrow width, like a shirt opening
  //  - just below top: shoulders flare out to full width (the bust "shoulder line")
  //  - lower truncation: moderate width
  // Front/back depth stays fairly constant (classical busts are shallower than wide).
  const L = [];
  const zBot = -0.330, zTop = -0.08;
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);                // 0 bottom .. 1 top
    const z = zBot + (zTop - zBot) * t;

    // Width (half-width in X):
    //   t = 1.00 : small (matches neck)
    //   t = 0.85 : peak (shoulder line)
    //   t = 0.00 : moderate (truncation)
    let w;
    if (t > 0.85) {
      const u = (t - 0.85) / 0.15;
      // Shoulder-peak (0.165) → neck (0.055)
      w = 0.055 + (0.165 - 0.055) * (1 - u);
    } else {
      // Shoulder-peak (0.165) down to bottom (0.148), gentle decrease
      const u = (0.85 - t) / 0.85;
      w = 0.165 - 0.017 * u * u;
    }
    // Front/back depth smaller and more uniform
    let dF = 0.052;
    let dB = 0.072;
    // At the top (near neck join) the depth shrinks to match neck
    if (t > 0.90) {
      const u = (t - 0.90) / 0.10;
      dF -= 0.015 * u;
      dB -= 0.020 * u;
    }

    const pts = closedLoop(56, (theta) => {
      const cs = Math.cos(theta), sn = Math.sin(theta);
      const x = w * cs;
      const y = sn < 0 ? -0.015 - dF * Math.abs(sn) : -0.015 + dB * sn;
      return [x, y];
    });
    L.push([z, pts]);
  }
  return L;
}
const shouldersLoft = `shoulders = loft([${shouldersShape().map(sliceStr).join(",")}]) | subsurf(levels=1) | smooth(angle=55)`;

// =============================================================
// COLLAR — a shallow raised ring at the base of the neck
// (looks like a shirt collar top edge)
// =============================================================
function collarShape() {
  const L = [];
  const zBot = -0.15, zTop = -0.095;
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const z = zBot + (zTop - zBot) * t;
    const bulge = Math.sin(t * PI);
    const w  = 0.072 + 0.004 * bulge;
    const dF = 0.057 + 0.005 * bulge;
    const dB = 0.072 + 0.003 * bulge;
    const pts = closedLoop(40, (theta) => {
      const cs = Math.cos(theta), sn = Math.sin(theta);
      const x = w * cs;
      const y = sn < 0 ? -0.015 - dF * Math.abs(sn) : -0.015 + dB * sn;
      return [x, y];
    });
    L.push([z, pts]);
  }
  return L;
}
const collarLoft = `collar = loft([${collarShape().map(sliceStr).join(",")}]) | smooth(angle=50)`;

// =============================================================
// BASE (plinth) — revolved monotone profile
// =============================================================
function baseProfile() {
  return [
    [0.000, -0.410],
    [0.175, -0.410],
    [0.175, -0.372],
    [0.167, -0.366],
    [0.158, -0.358],
    [0.148, -0.346],
    [0.140, -0.334],
    [0.138, -0.322],
    [0.000, -0.322],
  ];
}
const baseStr = `base = revolve([${baseProfile().map(([r, z]) => v2(r, z)).join(",")}], segs=64) | smooth(angle=35)`;

// =============================================================
// SIGNATURE — raised letters on the back of the base.
// rot(90, 0, 180) makes letters stand upright and face +Y (confirmed).
// =============================================================
// Centered on the back of the base, readable from behind.
const signatureStr = `signature = text3d("Claude Opus 4.7", height=0.013, depth=0.005) | rot(90,0,180) | move(0.001,0.162,-0.360)`;

// =============================================================
// Assemble the Sculta source
// =============================================================
const header = `# Abraham Lincoln portrait bust — "The Lincoln Test"
# Model: Claude Opus 4.7
# Units: meters. Z up. Face looks toward -Y.
units("m")
`;

const parts = [
  headLoft,
  browLoft,
  eyeR,
  eyeL,
  noseLoft,
  mouthLoft,
  hairLoft,
  crownCap,
  beardLoft,
  earR,
  earL,
  neckLoft,
  collarLoft,
  shouldersLoft,
  baseStr,
  signatureStr,
];

const src = header + "\n" + parts.join("\n") + "\n";
fs.writeFileSync(OUT, src);
console.log(`wrote ${OUT} (${src.length} bytes)`);
