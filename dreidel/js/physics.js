// The spin. A small heavy-top model: the tilt is a 2D vector that the spin holds up (gyroscopic
// coupling) until friction slows it below the critical rate, then it wobbles, falls on its side,
// rattles and rolls over an edge or two before settling. No DOM, no three.js: runs under Node.
//
// The spin decides only how it looks. Which letter comes up is picked by the table host before the
// spin starts; the renderer then turns the dreidel a quarter turn or three about its own axis (the
// body is four-way symmetric, so nothing else changes) so that letter is the one facing up.
//
// Units: metres, seconds, radians. y is up. The tip of the dreidel is the body origin.

export const DIM = {
  w: 0.0125,       // half width of the square body
  bodyBot: 0.014,  // pyramid height: where the square body starts above the tip
  bodyTop: 0.044,
  stemTop: 0.066,
  stemR: 0.0042,
  com: 0.026,      // centre of mass height above the tip
};

export const TUNE = {
  K: 150,          // gravity's toppling push (1/s²)
  G: 1.0,          // gyroscopic coupling (I3/I1); stable while G²ω² > 4K, about 24.5 rad/s
  damp: 0.35,      // tilt damping
  fric0: 4.0,      // spin friction, constant part (rad/s²)
  fric1: 0.2,      // spin friction, proportional part (1/s)
  omegaMin: 52,    // spin rate at power 0 (rad/s)
  omegaMax: 128,   // at power 1
  drift: 0.0042,   // how far the tip rolls per radian per radian of tilt
  arena: 0.10,     // soft wall radius around the table centre
  touch: 0.64,     // tilt where the body's edge meets the table and the fall begins
  fallK: 230,
  roll: 26,        // edge-rolling stiffness once on its side
  rollDamp: 2.6,
  maxT: 16,
};

// Small seeded PRNG (mulberry32).
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Quaternions as [x, y, z, w], same conventions as three.js.
const qAxis = (ax, ay, az, ang) => { const s = Math.sin(ang / 2); return [ax * s, ay * s, az * s, Math.cos(ang / 2)]; };
const qMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export function qRot(q, v) {
  const [x, y, z, w] = q, [vx, vy, vz] = v;
  const ix = w * vx + y * vz - z * vy, iy = w * vy + z * vx - x * vz, iz = w * vz + x * vy - y * vx, iw = -x * vx - y * vy - z * vz;
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
// Top tipped by theta toward horizontal direction phi, spun by psi about its own axis.
export function orient(theta, phi, psi) {
  const tilt = qAxis(Math.sin(phi), 0, -Math.cos(phi), theta);
  return qMul(tilt, qAxis(0, 1, 0, psi));
}

const HULL = (() => {
  const { w, bodyBot, bodyTop, stemTop, stemR } = DIM, r = w * 0.9, pts = [[0, 0, 0]];
  for (const y of [bodyBot, bodyTop]) for (const sx of [-1, 1]) for (const sz of [-1, 1]) pts.push([sx * r, y, sz * r]);
  for (let i = 0; i < 4; i++) pts.push([0, bodyBot - 0.002, 0].map((v, k) => (k === 0 ? Math.cos(i * Math.PI / 2) * w * 0.97 : k === 2 ? Math.sin(i * Math.PI / 2) * w * 0.97 : v)));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; pts.push([Math.cos(a) * stemR * 1.6, stemTop, Math.sin(a) * stemR * 1.6]); }
  return pts;
})();
// How far the body must be raised so nothing sinks into the table.
export function lift(q) {
  let min = 0;
  for (const p of HULL) { const y = qRot(q, p)[1]; if (y < min) min = y; }
  return -min;
}
// Face i's outward normal points along angle i·90° in the body's xz plane.
export function downFace(q) {
  let best = 0, by = Infinity;
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; const y = qRot(q, [Math.cos(a), 0, Math.sin(a)])[1]; if (y < by) { by = y; best = i; } }
  return best;
}

export const FRAME = 9; // x, y, z, qx, qy, qz, qw, spin rate (rev/s), phase (0 air, 1 spin, 2 fall, 3 side, 4 rest)

// Simulate a whole spin. Returns 60 fps frames, impact sounds and the face that ends up on top.
export function simulate(seed, power) {
  const T = TUNE, R = rng(seed), dt = 1 / 720, out = [], impacts = [];
  const p = Math.max(0, Math.min(1, power));
  let omega = T.omegaMin + (T.omegaMax - T.omegaMin) * p * (0.94 + R() * 0.12);
  let psi = R() * Math.PI * 2;
  const a0 = R() * Math.PI * 2, t0 = 0.03 + R() * 0.05;
  let tx = Math.cos(a0) * t0, tz = Math.sin(a0) * t0, vx = (R() - 0.5) * 0.6, vz = (R() - 0.5) * 0.6;
  let x = (R() - 0.5) * 0.03, z = (R() - 0.5) * 0.03, ux = (R() - 0.5) * 0.05, uz = (R() - 0.5) * 0.05;
  let y = 0.03, yv = 0, phase = 0, t = 0, nextFrame = 0;
  let theta = 0, thetaV = 0, phi = 0, phiV = 0, psiV = 0, restT = 0, settleFrom = null, settleTo = 0, settleT = 0;

  const frame = () => {
    let th, ph;
    if (phase <= 1) { th = Math.hypot(tx, tz); ph = Math.atan2(tz, tx); } else { th = theta; ph = phi; }
    const q = orient(th, ph, psi);
    const rate = phase <= 1 ? omega : Math.abs(phase === 2 ? omega : psiV);
    out.push(x, y + lift(q), z, q[0], q[1], q[2], q[3], rate / (2 * Math.PI), phase);
  };

  while (t < T.maxT) {
    if (t >= nextFrame) { frame(); nextFrame += 1 / 60; }
    t += dt;
    if (phase === 0) {
      // Dropped from the fingers, already spinning.
      yv -= 9.8 * dt; y += yv * dt; psi += omega * dt;
      if (y <= 0) { y = 0; impacts.push({ t, v: Math.min(1, -yv / 1.2), kind: 'land' }); phase = 1; }
      continue;
    }
    if (phase === 1) {
      omega = Math.max(0, omega - (T.fric0 + T.fric1 * omega) * dt * (1 + 1.4 * Math.hypot(tx, tz)));
      psi += omega * dt;
      const gw = T.G * omega;
      // Gravity and damping as forces; the gyroscopic part turns the tilt velocity without changing
      // its size, so it is applied as an exact rotation (stays stable at any spin rate).
      vx += (T.K * tx - T.damp * vx + (R() - 0.5) * 0.8) * dt;
      vz += (T.K * tz - T.damp * vz + (R() - 0.5) * 0.8) * dt;
      const c = Math.cos(gw * dt), s = Math.sin(gw * dt), nvx = vx * c + vz * s;
      vz = -vx * s + vz * c; vx = nvx;
      tx += vx * dt; tz += vz * dt;
      // The rounded tip rolls sideways to the lean, so a tilted top wanders in loops.
      const drive = T.drift * omega;
      const tgx = -tz * drive, tgz = tx * drive;
      const k = Math.min(1, 6 * dt);
      ux += (tgx - ux) * k; uz += (tgz - uz) * k;
      const r = Math.hypot(x, z);
      if (r > T.arena) { ux -= (x / r) * (r - T.arena) * 40 * dt; uz -= (z / r) * (r - T.arena) * 40 * dt; }
      x += ux * dt; z += uz * dt;
      const th = Math.hypot(tx, tz);
      if (th > T.touch) {
        theta = th; phi = Math.atan2(tz, tx);
        thetaV = (tx * vx + tz * vz) / th;
        phiV = Math.max(-4, Math.min(4, (tx * vz - tz * vx) / (th * th)));
        phase = 2; impacts.push({ t, v: 0.35, kind: 'scrape' });
      }
      continue;
    }
    if (phase === 2) {
      // Toppling over on to a side.
      thetaV += T.fallK * Math.sin(theta) * dt;
      theta += thetaV * dt;
      phiV *= Math.exp(-1.2 * dt); phi += phiV * dt;
      omega *= Math.exp(-1.6 * dt); psi += omega * dt;
      ux *= Math.exp(-4 * dt); uz *= Math.exp(-4 * dt); x += ux * dt; z += uz * dt;
      if (theta >= Math.PI / 2) {
        theta = Math.PI / 2;
        impacts.push({ t, v: Math.min(1, Math.abs(thetaV) / 9), kind: 'hit' });
        thetaV = -Math.abs(thetaV) * 0.28;
        if (Math.abs(thetaV) < 0.9) { thetaV = 0; phase = 3; psiV = (R() < 0.5 ? -1 : 1) * (4 + R() * 9); }
      }
      continue;
    }
    if (phase === 3) {
      // On its side: rolls over edges, skids round, comes to rest on a face.
      const u = psi + phi;
      const before = Math.round(u / (Math.PI / 2));
      psiV += (-T.roll * Math.sin(4 * u) - T.rollDamp * psiV) * dt;
      psi += psiV * dt;
      phiV *= Math.exp(-3.5 * dt); phi += phiV * dt;
      const roll = psiV * dt * DIM.w * 0.9;
      x += -Math.sin(phi) * roll; z += Math.cos(phi) * roll;
      const after = Math.round((psi + phi) / (Math.PI / 2));
      if (after !== before) impacts.push({ t, v: Math.min(1, Math.abs(psiV) / 10), kind: 'clack' });
      if (Math.abs(psiV) < 0.6 && Math.abs(Math.sin(4 * (psi + phi))) < 0.2 && Math.abs(phiV) < 0.3) restT += dt; else restT = 0;
      if (restT > 0.15) { phase = 4; settleFrom = psi; settleTo = Math.round((psi + phi) / (Math.PI / 2)) * (Math.PI / 2) - phi; settleT = 0; }
      continue;
    }
    if (phase === 4) {
      settleT += dt;
      const k = Math.min(1, settleT / 0.25);
      psi = settleFrom + (settleTo - settleFrom) * (1 - (1 - k) * (1 - k));
      if (settleT > 0.35) break;
    }
  }
  frame();
  const nf = out.length / FRAME;
  const qe = [out[out.length - 6], out[out.length - 5], out[out.length - 4], out[out.length - 3]];
  const down = downFace(qe);
  return { frames: new Float32Array(out), n: nf, fps: 60, duration: nf / 60, impacts, down, up: (down + 2) % 4, peak: out[7] };
}
