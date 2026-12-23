// node tools/physics-check.mjs [-v]   checks rng, physics and world. Exit code 1 if anything fails.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rng, hash } from '../js/shared/rng.js';
import * as P from '../js/shared/physics.js';
import { makeWorld, dsin, dcos } from '../js/shared/world.js';
import { MOVE, ROLL, WALL, PACK } from '../js/shared/tune.js';

const DT = 1 / 60, verbose = process.argv.includes('-v');
const wind = () => ({ x: 0, y: 0, z: 0 });

// Everything a client would compute, folded into one number: run again in an engine with other optimiser settings.
function fingerprint() {
  const f = new Float64Array(1), u = new Uint32Array(f.buffer);
  let h = 1;
  const eat = (v) => { f[0] = v; h = hash(h, u[0], u[1]); };
  const level = { seed: 99, tempC: -11, wind: { x: 2.1, z: -0.7, gust: 1.7, turb: 0.6 } }, r = rng(4), w = wind();
  for (let k = 0; k < 400; k++) {
    const b = P.makeBall({ x: r() * 20, y: 1.6, z: r() * 20, vx: r() * 40 - 20, vy: r() * 16, vz: r() * 40 - 20, q: r(), seed: k });
    for (let i = 0; i < 150; i++) { P.windAt(level, 1000 + i, b.x, b.y, b.z, r(), w); P.stepBall(b, DT, w); }
    eat(b.x); eat(b.y); eat(b.z); eat(b.vx); eat(b.mass); eat(b.strain); eat(b.wz);
  }
  return h >>> 0;
}
if (process.argv.includes('--fingerprint')) { console.log(fingerprint()); process.exit(0); }

let failed = 0;
const check = (name, ok, note = '') => {
  if (!ok) failed++;
  console.log(`${ok ? ' ok  ' : 'FAIL '} ${name}${note !== '' ? '   ' + note : ''}`);
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const shoot = (q, charge, pitch, extra = {}) => {
  const v = P.throwSpeed(q, charge);
  return P.makeBall({ id: 1, owner: 0, team: 0, tick: 0, x: 0, y: 1.62, z: 0, vx: 0, vy: Math.sin(pitch) * v, vz: Math.cos(pitch) * v, q, seed: 5, ...extra });
};

console.log('--- rng');
{
  const a = rng(7), b = rng(7);
  let same = true, sum = 0;
  for (let i = 0; i < 1e5; i++) { const v = a(); same &&= v === b() && v >= 0 && v < 1; sum += v; }
  const c = rng(a.state);
  check('same seed, same numbers, mean 0.5', same && near(sum / 1e5, 0.5, 0.005), (sum / 1e5).toFixed(4));
  check('carries on from a saved state', c() === a());
  const seen = new Set();
  for (let i = 0; i < 300; i++) for (let j = 0; j < 300; j++) seen.add(hash(i, j));
  check('hash spreads 90,000 pairs', seen.size > 89990 && Number.isInteger(hash(1, 2)) && hash(1, 2) !== hash(2, 1), `${seen.size} distinct`);
}

console.log('--- the ball');
{
  check('pack times reach their grades', P.gradeOf(P.ballFromPack(PACK.powder)) === 'powder' && P.gradeOf(P.ballFromPack(PACK.packed)) === 'packed'
    && P.gradeOf(P.ballFromPack(PACK.ice)) === 'ice' && P.gradeOf(P.ballFromPack(PACK.packed - 0.1)) === 'powder' && P.gradeOf(P.ballFromPack(PACK.ice - 0.15)) === 'packed');
  check('grades survive one byte', [0.2, 0.5, 1].every((q) => P.gradeOf(Math.round(q * 255) / 255) === P.gradeOf(q)));
  let mono = true;
  for (let q = 0.01; q <= 1; q += 0.01) mono &&= P.ballProps(q).mass > P.ballProps(q - 0.01).mass && P.ballProps(q).cohesion > P.ballProps(q - 0.01).cohesion;
  check('longer packing is heavier and stronger', mono);
  // Means read off van den Tillaar & Ettema (2004), figure 2B
  const seen = [[.206, 24.1], [.305, 22.7], [.409, 21.5], [.503, 20.4], [.616, 19.8], [.706, 18.9], [.818, 18.2]];
  const worst = Math.max(...seen.map(([m, v]) => Math.abs(P.armSpeed(m) - v)));
  check('arm model against the measured throws', worst < 0.35, `worst ${worst.toFixed(2)} m/s over 7 masses`);
  const v = [0.2, 0.5, 1].map((q) => P.throwSpeed(q, 1));
  check('full throws are 24 to 28 m/s', v.every((s) => s >= 24 && s <= 28), v.map((s) => s.toFixed(1)).join(' / '));
}

console.log('--- the air');
{
  check('air density and viscosity at 15 C (ISA 1.225, 1.4607e-5)', near(P.airDensity(15), 1.225, 0.0005) && near(P.airViscosity(15), 1.4607e-5, 2e-8));
  // Read off the Munson figure again, separately from the table in the code
  const fig = [[4e4, .2, .495], [8.5e4, .2, .2], [1.3e5, .2, .33], [2e5, .2, .358], [1.0e5, 1, .47], [1.23e5, 1, .15], [2e5, 1, .297]];
  check('drag curve against the figure', fig.every(([re, q, cd]) => near(P.dragCd(re, q), cd, 0.02)), fig.map(([re, q]) => P.dragCd(re, q).toFixed(3)).join(' '));
  let jump = 0;
  for (let q = 0; q <= 1; q += 0.05) for (let re = 0; re < 6e5; re += 200) jump = Math.max(jump, Math.abs(P.dragCd(re + 200, q) - P.dragCd(re, q)));
  check('drag curve has no jumps', jump < 0.03, `largest change per 200 Re: ${jump.toFixed(4)}`);
}

console.log('--- flight');
{
  const b = shoot(0.5, 1, 0.5, { wx: 0, wy: 0, wz: 0 }), vy = b.vy, vz = b.vz;
  b.body = 1e-9;
  let worst = 0;
  for (let i = 1; i <= 180; i++) {
    P.stepBall(b, DT, wind());
    const t = i * DT;
    worst = Math.max(worst, Math.abs(b.z - vz * t), Math.abs(b.y - (1.62 + vy * t - 0.5 * P.G * t * t)));
  }
  check('no air: matches the closed form over 3 s', worst < 1e-9, `off by ${worst.toExponential(1)} m`);

  // Quadratic drag with a fixed coefficient has a closed form for a level shot in no gravity: x = ln(1 + k v t)/k. Read k from
  // the ball's own constants over a short time in which Cd barely moves.
  const c = shoot(0.2, 0.3, 0, { wx: 0, wy: 0, wz: 0 }), v0 = c.vz, rho = P.airDensity(-8), nu = P.airViscosity(-8);
  c.shed = 0; c.cohesion = 1e9;
  const k = 0.5 * rho * Math.PI * c.body ** 2 / c.mass * c.shape * P.dragCd(2 * c.body * v0 / nu, 0.2);
  for (let i = 0; i < 6; i++) P.stepBall(c, DT, wind());
  check('drag matches x = ln(1 + kvt)/k over 0.1 s', near(c.z, Math.log(1 + k * v0 * 0.1) / k, 0.002), `${c.z.toFixed(4)} m`);

  for (const q of [0.2, 0.5, 1]) {
    const d = P.makeBall({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q, seed: 1 });
    d.shed = 0; d.cohesion = 1e9;
    for (let i = 0; i < 60 * 60; i++) P.stepBall(d, DT, wind());
    const v = -d.vy, cd = P.dragCd(2 * d.body * v / nu, q) * d.shape;
    const theory = Math.sqrt(2 * d.mass * P.G / (rho * Math.PI * d.body ** 2 * cd));
    check(`terminal velocity, ${P.gradeOf(q)}`, near(v, theory, 0.01), `${v.toFixed(2)} m/s, theory ${theory.toFixed(2)} at Cd ${cd.toFixed(2)}`);
  }

  // Backspin must lift, and by the published coefficient
  const s = shoot(0.5, 1, 0), S = s.body * P.BACKSPIN * s.vz / 25 / s.vz, v = s.vz;
  const lift = 0.5 * rho * Math.PI * s.body ** 2 * v * v * (S < 0.1 ? 1.5 * S : 0.09 + 0.6 * S) / s.mass;
  P.stepBall(s, 1e-4, wind());
  check('Magnus lift of a full throw', near(s.vy / 1e-4 + P.G, lift, 0.01), `${lift.toFixed(2)} m/s2 up, ${(lift / P.G * 100).toFixed(0)}% of gravity`);

  // Halving the step must change next to nothing
  const land = (n) => { const e = shoot(0.5, 1, 0.3); for (let i = 0; i < 90 * n; i++) P.stepBall(e, DT / n, wind()); return e; };
  const e1 = land(1), e8 = land(8), gap = Math.hypot(e1.x - e8.x, e1.y - e8.y, e1.z - e8.z);
  check('60 steps a second is fine enough', gap < 0.03, `${(gap * 1000).toFixed(1)} mm after 1.5 s against 480 a second`);

  const speedAt = (q, dist) => { const f = shoot(q, 0.75, 0.1); while (f.z < dist) P.stepBall(f, DT, wind()); return Math.hypot(f.vx, f.vy, f.vz) / P.throwSpeed(q, 0.75); };
  const left = [0.2, 0.5, 1].map((q) => speedAt(q, 20));
  check('speed left after 20 m: powder < packed < ice', left[0] < left[1] - 0.05 && left[1] < left[2] - 0.02, left.map((x) => (x * 100).toFixed(0) + '%').join(' / '));

  const share = (q, charge) => {
    let n = 0, sum = 0, lo = 99, hi = 0;
    for (let i = 0; i < 1000; i++) {
      const f = shoot(q, charge, 0.12, { seed: i });
      for (let j = 0; j < 90 && !f.burst; j++) P.stepBall(f, DT, wind());
      if (f.burst) { n++; sum += f.z; lo = Math.min(lo, f.z); hi = Math.max(hi, f.z); }
    }
    return { p: n / 1000, mean: sum / n, lo, hi };
  };
  const hard = share(0.2, 1), soft = share(0.2, 0.7), firm = share(0.35, 1), packed = share(0.5, 1);
  check('over-thrown powder shears apart in the air', hard.p > 0.75, `${(hard.p * 100).toFixed(0)}% burst, ${hard.lo.toFixed(1)} to ${hard.hi.toFixed(1)} m out, mean ${hard.mean.toFixed(1)}`);
  check('powder at 70%, firmer powder and packed hold', soft.p === 0 && firm.p === 0 && packed.p === 0, [soft, firm, packed].map((x) => x.p).join(' '));
  let first = 0; while (share(0.2, first).p === 0) first += 0.02;
  console.log(`      powder first bursts at a wind-up of about ${first.toFixed(2)}`);
}

console.log('--- wind');
{
  const L = { seed: 3, tempC: -6, wind: { x: 2.2, z: 0, gust: 1.6, turb: 0.7 } }, o = wind(), p = wind();
  const stat = (storm) => {
    let sum = 0, max = 0, jump = 0;
    for (let i = 0; i < 20000; i++) {
      P.windAt(L, i * 7, (i * 13) % 34 - 17, 2, (i * 29) % 50 - 25, storm, o);
      P.windAt(L, i * 7 + 1, (i * 13) % 34 - 16.9, 2.05, (i * 29) % 50 - 25, storm, p);
      sum += o.x; max = Math.max(max, Math.hypot(o.x, o.y, o.z)); jump = Math.max(jump, Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z));
    }
    return { mean: sum / 20000, max, jump };
  };
  const calm = stat(0), storm = stat(1);
  check('calm wind: right mean, bounded, smooth', near(calm.mean, 2.4, 0.4) && calm.max < 5.5 && calm.jump < 0.35, `mean ${calm.mean.toFixed(2)}, max ${calm.max.toFixed(1)}, step ${calm.jump.toFixed(2)}`);
  check('storm wind: right mean, bounded, smooth', near(storm.mean, 7.4, 1.3) && storm.max < 17 && storm.jump < 1.2, `mean ${storm.mean.toFixed(2)}, max ${storm.max.toFixed(1)}, step ${storm.jump.toFixed(2)}`);
  let ramp = 0;
  for (let i = 0; i < 1200; i++) { P.windAt(L, 90000 + i, 3, 2, 4, i / 1200, o); P.windAt(L, 90001 + i, 3, 2, 4, (i + 1) / 1200, p); ramp = Math.max(ramp, Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z)); }
  check('a storm building up late in a session stays smooth', ramp < 0.15, `largest change in a tick ${ramp.toFixed(3)} m/s`);
  const drift = (pitch, charge, st) => {
    let sum = 0;
    for (let k = 0; k < 40; k++) { const b = shoot(0.5, charge, pitch); for (let i = 0; b.y > 0; i++) { P.windAt(L, k * 400 + i, b.x, b.y, b.z, st, o); P.stepBall(b, DT, o); } sum += b.x; }
    return sum / 40;
  };
  const flat = drift(0.02, 1, 0), lob = drift(0.9, 0.8, 0), wild = drift(0.9, 0.8, 1);
  check('wind moves long lobs, hardly a flat throw', lob > 0.8 && lob > flat * 3 && wild > lob * 1.8, `flat ${flat.toFixed(2)} m, lob ${lob.toFixed(2)} m, lob in the storm ${wild.toFixed(2)} m`);
  P.windAt(null, 5, 0, 1, 0, 0, o); P.windAt({}, 5, 0, 1, 0, 1, p);
  check('no wind in the level is fine', o.x === 0 && o.y === 0 && Number.isFinite(p.x + p.y + p.z));
}

console.log('--- the same on every machine');
{
  const a = fingerprint();
  check('twice in one run', a === fingerprint(), a);
  const me = fileURLToPath(import.meta.url);
  for (const flag of ['--no-opt', '--jitless']) {
    const r = spawnSync(process.execPath, [flag, me, '--fingerprint'], { encoding: 'utf8' });
    check(`with node ${flag}`, Number(r.stdout.trim().split(/\s+/).pop()) === a, r.stdout.trim());
  }
  const src = readFileSync(new URL('../js/shared/physics.js', import.meta.url), 'utf8').split('// ------------------------------------------------------------------ aiming')[0].replace(/\/\/.*$/gm, '');
  const used = [...new Set(src.match(/Math\.\w+/g))], exact = ['Math.sqrt', 'Math.floor', 'Math.abs', 'Math.round', 'Math.imul'];
  check('only exact Math functions before the aiming part, no **', used.every((m) => exact.includes(m)) && !src.includes('**'), used.join(' '));
}

console.log('--- aiming');
{
  const L = { seed: 12, tempC: -9, wind: { x: 1.8, z: 0.4, gust: 1.5, turb: 0.5 } }, r = rng(8), o = wind();
  let solved = 0, asked = 0, worst = 0, sum = 0, ms = 0;
  for (let i = 0; i < 1500; i++) {
    const from = { x: r() * 30 - 15, y: 1.62, z: -2 - r() * 20 }, to = { x: r() * 30 - 15, y: 0.3 + r() * 1.3, z: 2 + r() * 20 };
    const vel = { x: r() * 8 - 4, y: 0, z: r() * 4 - 2 }, q = [0.3, 0.5, 1][i % 3], charge = 0.6 + r() * 0.4, tick = Math.floor(r() * 1e5), lob = i % 5 === 0, storm = i % 7 === 0 ? 0.8 : 0;
    const t0 = performance.now(), a = P.solveAim(from, to, vel, q, charge, L, tick, { lob, storm });
    ms += performance.now() - t0; asked++;
    if (!a) continue;
    solved++;
    const v = P.throwSpeed(q, charge), c = Math.cos(a.pitch);
    const b = P.makeBall({ x: from.x, y: from.y, z: from.z, vx: Math.sin(a.yaw) * c * v, vy: Math.sin(a.pitch) * v, vz: Math.cos(a.yaw) * c * v, q, seed: i });
    let best = 1e9;
    for (let k = 0; k < 400; k++) {
      P.windAt(L, tick + k, b.x, b.y, b.z, storm, o); P.stepBall(b, DT, o);
      const t = (k + 1) * DT, rel = [b.x - to.x - vel.x * t, b.y - to.y, b.z - to.z - vel.z * t], rv = [b.vx - vel.x, b.vy, b.vz - vel.z];
      const s = Math.max(-DT, Math.min(0, -(rel[0] * rv[0] + rel[1] * rv[1] + rel[2] * rv[2]) / (rv[0] ** 2 + rv[1] ** 2 + rv[2] ** 2)));
      best = Math.min(best, Math.hypot(rel[0] + rv[0] * s, rel[1] + rv[1] * s, rel[2] + rv[2] * s));
    }
    worst = Math.max(worst, best); sum += best;
  }
  check('aims at moving targets through the wind', solved / asked > 0.8 && sum / solved < 0.05 && worst < 0.3, `${solved}/${asked} in reach, mean miss ${(sum / solved * 100).toFixed(1)} cm, worst ${(worst * 100).toFixed(0)} cm, ${(ms / asked).toFixed(3)} ms each`);
  check('out of reach gives null', P.solveAim({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 1, z: 200 }, null, 0.5, 1, L, 0) === null);
}

console.log('--- impact');
{
  const i = (q, c, kind = 'prop', nz = -1, ny = 0) => P.impact(shoot(q, c, 0), 0, ny, nz, kind);
  const a = i(0.5, 1), soft = i(0.2, 0.6), ice = i(1, 1);
  check('energy, splat, stick, pieces make sense', near(a.energy, 0.5 * P.ballProps(0.5).mass * P.throwSpeed(0.5, 1) ** 2, 1e-9) && a.splat > ice.splat && soft.stick > ice.stick
    && [a, soft, ice].every((e) => e.splat >= 0 && e.splat <= 1 && e.stick >= 0 && e.stick <= 1 && Number.isInteger(e.fragments)),
  [soft, a, ice].map((e) => `${e.energy.toFixed(0)}J s${e.splat.toFixed(2)} k${e.stick.toFixed(2)} n${e.fragments}`).join('  '));
}

// ---------------------------------------------------------------- world
const shapes = rng(21);
const made = {
  id: 'made-up', size: { w: 34, l: 50 }, seed: 5, tempC: -8, wind: { x: 2, z: 0.5, gust: 1.5, turb: 0.5 },
  height: (x, z) => 0.5 * Math.sin(x * 0.31) * Math.cos(z * 0.23), surface: () => 'snow', colliders: [],
};
for (let i = 0; i < 60; i++) {
  const x = shapes() * 32 - 16, z = shapes() * 48 - 24, y = made.height(x, z);
  if (i % 3 === 0) made.colliders.push({ id: 'c' + i, t: 'cyl', x, y: y - 0.2, z, r: 0.15 + shapes() * 1.2, h: 0.4 + shapes() * 3 });
  else {
    const hy = 0.15 + shapes() * 1.4;
    made.colliders.push({ id: 'b' + i, t: 'box', x, y: y + hy - 0.2, z, hx: 0.08 + shapes() * 2, hy, hz: 0.08 + shapes() * 1.2, ry: shapes() * 7 - 3 });
  }
}
const levels = [made];
try {
  const { LEVELS } = await import('../js/shared/levels/index.js');
  levels.push(...Object.values(LEVELS));
} catch (e) {                                              // before all levels exist, take the ones that do
  for (const id of ['maple-court', 'frostmarket', 'black-ice', 'last-chair', 'stuck-fast']) {
    try { levels.push((await import(`../js/shared/levels/${id}.js`)).default); } catch { console.log(`      (level ${id} is not there yet)`); }
  }
}

// A second opinion, written differently from world.js: straight distance from a point to a solid, over all of them
function gap3(c, x, y, z) {
  if (c.t === 'cyl') {
    const a = Math.hypot(x - c.x, z - c.z) - c.r, b = Math.max(c.y - y, y - c.y - c.h);
    return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b);
  }
  const s = c.sin ??= Math.sin(c.ry || 0), k = c.cos ??= Math.cos(c.ry || 0), dx = x - c.x, dz = z - c.z;
  const a = Math.abs(dx * k - dz * s) - c.hx, b = Math.abs(dx * s + dz * k) - c.hz, d = Math.abs(y - c.y) - c.hy;
  return Math.max(a, b, d) <= 0 ? Math.max(a, b, d) : Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0));
}
const flat = new Map();
const gap2 = (c, x, z) => { if (!flat.has(c)) flat.set(c, { ...c, y: c.t === 'cyl' ? -50 : 0, hy: 50, h: 100 }); return gap3(flat.get(c), x, 0, z); };
const reach = (c) => (c.t === 'cyl' ? Math.hypot(c.r, c.h) : Math.hypot(c.hx, c.hy, c.hz));
const topOf = (c) => (c.t === 'cyl' ? c.y + c.h : c.y + c.hy), footOf = (c) => (c.t === 'cyl' ? c.y : c.y - c.hy);
const asBox = (w) => ({ t: 'box', x: w.x, y: w.y + WALL.height / 2 - 0.15, z: w.z, hx: WALL.width / 2, hy: WALL.height / 2 + 0.15, hz: WALL.thick / 2, ry: w.ry });

check('own sine agrees with the built-in one', [...Array(2000)].every((_, i) => near(dsin(i * 0.013 - 13), Math.sin(i * 0.013 - 13), 1e-14) && near(dcos(i * 0.013 - 13), Math.cos(i * 0.013 - 13), 1e-14)));

for (const L of levels) {
  console.log(`--- world: ${L.id}`);
  const r = rng(31), t0 = performance.now(), W = makeWorld(L, []), built = performance.now() - t0;
  const walls = [];
  for (let i = 0; i < 16; i++) { const x = r() * 28 - 14, z = r() * 44 - 22; walls.push({ id: 100 + i, x, y: W.ground(x, z), z, ry: r() * 6.3, hp: 4 }); }
  W.setWalls(walls);
  const all = [...L.colliders.map((c) => ({ ...c })), ...walls.map(asBox)];

  let worst = 0;
  for (let i = 0; i < 5000; i++) { const x = (r() - 0.5) * L.size.w, z = (r() - 0.5) * L.size.l; worst = Math.max(worst, Math.abs(W.ground(x, z) - L.height(x, z))); }
  check('ground matches the level', worst < 0.03, `within ${(worst * 1000).toFixed(0)} mm, world made in ${built.toFixed(0)} ms`);

  // Sixteen people running, rolling and changing their minds for 10,000+ moves
  const R = MOVE.radius;
  let bad = 0, stuck = 0, moves = 0, deepest = 0, jerk = 0, off = 0;
  for (let n = 0; n < 16; n++) {
    let x, z; do { x = (r() - 0.5) * 33; z = (r() - 0.5) * 49; } while (!W.free(x, W.ground(x, z), z, R + 0.05, 1.74));
    const p = { x, y: W.ground(x, z), z };
    let a = 0, sp = 0;
    for (let i = 0; i < 1500; i++) {
      if (i % 40 === 0) { a = r() * 6.283; sp = r() < 0.3 ? ROLL.speed : r() < 0.1 ? 35 : MOVE.sprint; }
      const ox = p.x, oz = p.z;
      W.move(p, R, MOVE.height, Math.sin(a) * sp * DT, Math.cos(a) * sp * DT); moves++;
      jerk = Math.max(jerk, Math.hypot(p.x - ox, p.z - oz) - sp * DT);
      for (const c of all) if (topOf(c) > p.y + 0.46 && footOf(c) < p.y + MOVE.height - 0.03) { const d = R - gap2(c, p.x, p.z); if (d > 1e-3) { bad++; deepest = Math.max(deepest, d); } }
      if (Math.abs(p.x) > L.size.w / 2 || Math.abs(p.z) > L.size.l / 2 || !Number.isFinite(p.y)) off++;
    }
    // Wherever they end up there must be a way out
    let out = false;
    for (let k = 0; k < 16 && !out; k++) {
      const s = { ...p }; for (let i = 0; i < 30; i++) W.move(s, R, MOVE.height, Math.sin(k * 0.3927) * 0.087, Math.cos(k * 0.3927) * 0.087);
      out = Math.hypot(s.x - p.x, s.z - p.z) > 0.8;
    }
    if (!out) stuck++;
  }
  check(`${moves} random moves, nobody inside anything`, bad === 0 && off === 0, `${bad} overlaps, deepest ${(deepest * 1000).toFixed(1)} mm, ${off} out of bounds, largest push ${(jerk * 100).toFixed(1)} cm`);
  check('nobody stuck', stuck === 0, stuck);

  // Leaning into every corner must hold still
  let shiver = 0;
  for (let n = 0; n < 400; n++) {
    let x, z; do { x = (r() - 0.5) * 33; z = (r() - 0.5) * 49; } while (!W.free(x, W.ground(x, z), z, R + 0.05, 1.74));
    const p = { x, y: W.ground(x, z), z }, a = r() * 6.283, dx = Math.sin(a) * 0.1, dz = Math.cos(a) * 0.1;
    for (let i = 0; i < 700; i++) W.move(p, R, 1.74, dx, dz);
    let back = 0;
    for (let i = 0; i < 20; i++) { const ox = p.x, oy = p.y, oz = p.z; W.move(p, R, 1.74, dx, dz); back = Math.max(back, -((p.x - ox) * dx + (p.z - oz) * dz) / 0.1, Math.hypot(p.x - ox, p.z - oz) < 1e-6 ? Math.abs(p.y - oy) : 0); }
    shiver = Math.max(shiver, back);
  }
  check('no jitter when pushed into corners', shiver < 1e-3, `${(shiver * 1000).toFixed(3)} mm`);

  // Swept balls and rays against the second opinion, sampled finely along the path
  let through = 0, early = 0, hits = 0, badN = 0, wrongId = 0, detail = '';
  const count = 12000, kinds = {};
  for (let n = 0; n < count; n++) {
    const rad = n % 3 === 0 ? 0 : P.ballProps(r()).radius, long = n % 4 === 0;
    const x0 = (r() - 0.5) * 34, z0 = (r() - 0.5) * 50, y0 = W.ground(x0, z0) + rad + 0.02 + r() * 3;
    if (all.some((c) => gap3(c, x0, y0, z0) < rad + 1e-3)) continue;
    const len = long ? 4 + r() * 30 : 35 / 60, a = r() * 6.283, e = (r() - 0.6) * 1.2;
    const x1 = x0 + Math.sin(a) * Math.cos(e) * len, y1 = y0 + Math.sin(e) * len, z1 = z0 + Math.cos(a) * Math.cos(e) * len;
    const h = rad ? W.sweep(x0, y0, z0, x1, y1, z1, rad) : W.ray(x0, y0, z0, x1, y1, z1), end = h ? h.t : 1, steps = Math.ceil(len * end / 0.02);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2, close = all.filter((c) => Math.hypot(c.x - mx, c.y - my, c.z - mz) < reach(c) + len / 2 + 0.2);
    for (let i = 0; i <= steps; i++) {
      const t = end * i / steps, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
      if (close.some((c) => gap3(c, x, y, z) < rad - 2e-3) || y - W.ground(x, z) < (rad - 0.004) * 0.9 - 0.012) { through++; detail ||= JSON.stringify({ rad, x0, y0, z0, x1, y1, z1, h }); break; }
    }
    if (h) {
      hits++; kinds[h.kind] = (kinds[h.kind] || 0) + 1;
      if (!near(Math.hypot(h.nx, h.ny, h.nz), 1, 1e-6) || h.nx * (x1 - x0) + h.ny * (y1 - y0) + h.nz * (z1 - z0) > 1e-6) { badN++; detail ||= JSON.stringify({ rad, x0, y0, z0, x1, y1, z1, h }); }
      const x = x0 + (x1 - x0) * h.t, y = y0 + (y1 - y0) * h.t, z = z0 + (z1 - z0) * h.t;
      if (h.kind === 'ground') { if (y - W.ground(x, z) > rad * 1.2 + 0.02) { early++; detail ||= JSON.stringify({ rad, x0, y0, z0, x1, y1, z1, h }); } }
      else {
        const c = h.kind === 'wall' ? asBox(walls.find((w) => w.id === h.id)) : L.colliders.find((k) => k.id === h.id);
        if (!c) wrongId++; else if (Math.abs(gap3(c, x, y, z) - rad) > 2e-3) { early++; detail ||= JSON.stringify({ rad, x0, y0, z0, x1, y1, z1, h }); }
      }
    }
  }
  check(`${count} sweeps at up to 34 m: nothing passed through`, through === 0, `${through}`);
  check('every hit is really touching, with a sane normal and id', early === 0 && badN === 0 && wrongId === 0, `${hits} hits ${JSON.stringify(kinds)}, ${early} early, ${badN} normals, ${wrongId} ids`);
  if (detail && verbose) console.log(detail);

  // One busy tick: 16 players moving, 40 balls with wind, flight and sweep
  const ps = [...Array(16)].map((_, i) => ({ x: L.spawns ? L.spawns[i & 1][i >> 1].x : i * 2 - 16, y: 0, z: L.spawns ? L.spawns[i & 1][i >> 1].z : i % 2 * 30 - 15 }));
  const w = wind(), balls = [];
  let tick = 0;
  const run = (n) => {
    for (let i = 0; i < n; i++, tick++) {
      for (let k = 0; k < 16; k++) W.move(ps[k], R, 1.74, dsin(tick * 0.01 + k) * 0.11, dcos(tick * 0.01 + k) * 0.11);
      for (let k = 0; k < 40; k++) {
        let b = balls[k];
        if (!b || b.age > 70) { const a = r() * 6.28; b = balls[k] = P.makeBall({ x: r() * 30 - 15, y: 1.6, z: r() * 44 - 22, vx: Math.sin(a) * 25, vy: 3, vz: Math.cos(a) * 25, q: r(), seed: k }); }
        const x = b.x, y = b.y, z = b.z;
        P.windAt(L, tick, x, y, z, 0.5, w); P.stepBall(b, DT, w); W.sweep(x, y, z, b.x, b.y, b.z, b.radius);
      }
    }
  };
  run(1500);
  let per = 1e9;                                           // best of several: other programs may be busy too
  for (let k = 0; k < 8; k++) { const t1 = performance.now(); run(500); per = Math.min(per, (performance.now() - t1) / 500); }
  check('16 players and 40 balls in under a quarter of a millisecond', per < 0.25, `${per.toFixed(4)} ms a tick`);
}

console.log('--- world: small cases');
{
  const L = { size: { w: 20, l: 20 }, height: () => 0, surface: () => 'snow', colliders: [
    { id: 'curb', t: 'box', x: 3, y: 0.2, z: 0, hx: 1, hy: 0.2, hz: 3, ry: 0 }, { id: 'wall', t: 'box', x: -3, y: 1, z: 0, hx: 0.05, hy: 1, hz: 4, ry: 0 }] };
  const W = makeWorld(L), p = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 32; i++) W.move(p, 0.34, 1.74, 0.09, 0);
  check('walks up a 0.4 m curb', near(p.y, 0.4, 1e-9) && p.x > 2.5, `x ${p.x.toFixed(2)}, y ${p.y.toFixed(2)}`);
  for (let i = 0; i < 40; i++) W.move(p, 0.34, 1.74, 0.05, 0);
  check('and down the other side', p.y === 0 && p.x > 4.5);
  const s = { x: -2, y: 0, z: 0 };
  for (let i = 0; i < 60; i++) W.move(s, 0.34, 1.74, -0.08, 0.05);
  check('slides along a wall', near(s.x, -2.61, 1e-3) && near(s.z, 3, 0.02), `x ${s.x.toFixed(3)}, z ${s.z.toFixed(2)}`);
  const q = { x: 0, y: 0, z: 5 };
  W.setWalls([{ id: 9, x: 0.1, y: 0, z: 5.1, ry: 0.4, hp: 4 }]);
  for (let i = 0; i < 5; i++) W.move(q, 0.34, 1.74, 0, 0);
  check('a wall built on top of someone lets them out', W.free(q.x, 0, q.z, 0.34, 1.74), `moved ${Math.hypot(q.x, q.z - 5).toFixed(2)} m`);
  const hit = W.sweep(0.1, 0.6, 3, 0.1, 0.6, 7, 0.06);
  check('balls hit a built wall, not a broken one', hit?.kind === 'wall' && hit.id === 9 && (W.setWalls([{ id: 9, x: 0.1, z: 5.1, ry: 0.4, hp: 0 }]), W.sweep(0.1, 0.6, 3, 0.1, 0.6, 7, 0.06) === null));
  // yaw: a wall facing yaw 0 is wide along x
  W.setWalls([{ id: 1, x: 0, y: 0, z: 5, yaw: 0, hp: 1 }]);
  check('a wall is wide across the way it faces', W.ray(0.9, 0.5, 3, 0.9, 0.5, 7)?.id === 1 && W.ray(0, 0.5, 3, 0, 0.5, 7).nz === -1);
  check('a ray that starts inside answers t = 0, zero length and NaN answer null', W.ray(-3, 1, 0, 5, 1, 0).t === 0 && W.ray(0, 1, 0, 0, 1, 0) === null && W.ray(NaN, 1, 0, 5, 1, 0) === null);
}

if (verbose) {
  console.log('\n--- table for docs/PHYSICS.md');
  for (const q of [0.2, 0.5, 1]) {
    const p = P.ballProps(q), v = P.throwSpeed(q, 1), re = 2 * p.body * v / P.airViscosity(-8);
    const at = (d) => { const b = shoot(q, 1, 0); b.cohesion = 1e9; while (b.z < d) P.stepBall(b, DT, wind()); return { t: b.age * DT, drop: 1.62 - b.y, v: b.vz }; };
    const a = at(20);
    let best = 0, ang = 0;
    for (let e = 0.2; e < 1; e += 0.02) { const b = shoot(q, 1, e); b.cohesion = 1e9; while (b.y > 0) P.stepBall(b, DT, wind()); if (b.z > best) { best = b.z; ang = e; } }
    console.log(P.gradeOf(q), { mass: +p.mass.toFixed(4), density: p.density, body: p.body, radius: +p.radius.toFixed(4), cohesion: Math.round(p.cohesion), v: +v.toFixed(1), re: Math.round(re), cd: +(P.dragCd(re, q)).toFixed(3), t20: +a.t.toFixed(2), drop20: +a.drop.toFixed(2), v20: +a.v.toFixed(1), range: +best.toFixed(1), deg: Math.round(ang * 57.3) });
  }
}
console.log(failed ? `\n${failed} FAILED` : '\nall good');
process.exit(failed ? 1 : 0);
