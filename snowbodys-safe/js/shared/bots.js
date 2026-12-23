// The neighbours who are always free. Bots see with lines of sight, remember where they last saw somebody, react late,
// aim with the real flight model and a human hand, and press the same buttons as everybody else: sim.setInput and nothing more.
//   const bots = createBots(sim, seed);  bots.think();     // once a tick, before sim.step()
// Same sim + same seed = same decisions. Nothing here is saved: after a change of host new minds take over in mid-stride.
import { TICK, DT, TEAMS, MATCH, MOVE, ROLL, THROW, PACK, WALL } from './tune.js';
import { rng, hash } from './rng.js';
import { throwSpeed, ballProps, makeBall, stepBall, windAt, solveAim } from './physics.js';
import { BTN, aimThrow, lookFor, wallSpot, bodyHeight } from './sim.js';

const PI = Math.PI, EYE = 1.6, EYE_LOW = 1.36;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => { a %= PI * 2; return a > PI ? a - PI * 2 : a < -PI ? a + PI * 2 : a; };
const dist2 = (ax, az, bx, bz) => Math.sqrt((ax - bx) * (ax - bx) + (az - bz) * (az - bz));
const T = sec => Math.round(sec * TICK);
const isLive = phase => phase === 'fight' || phase === 'whiteout';

// deep: metres behind the line they like to stand. push: share of that they give up as the fight drags on. pause: seconds
// behind cover between throws. hold: how long they wait, arm back, for a better moment. roam: chance to move house after a
// throw. safe: love of tall cover. sloppy: size of their aiming error. jumpy: reaction time. wrong: extra dodges the wrong way.
const KINDS = {
  camper: { deep: 11.5, push: 0.47, pause: [0.54, 1.47], hold: 0.74, roam: 0.25, wall: 0.95, safe: 0.5, stock: 4, ice: 0.3, quick: 0.05, lob: 0.12, roll: 0.25, emote: 0.12, sloppy: 0.95, jumpy: 1.05, wrong: 0, open: 0.05 },
  rusher: { deep: 4.5, push: 0.52, pause: [0.18, 0.67], hold: 0.23, roam: 0.7, wall: 0.45, safe: 0.1, stock: 2, ice: 0, quick: 0.4, lob: 0.02, roll: 0.6, emote: 0.15, sloppy: 1.15, jumpy: 0.95, wrong: 0.02, open: 0.5 },
  lobber: { deep: 12, push: 0.52, pause: [0.42, 1.1], hold: 0.34, roam: 0.37, wall: 0.8, safe: 0.35, stock: 4, ice: 0.1, quick: 0.1, lob: 0.55, roll: 0.3, emote: 0.15, sloppy: 1.05, jumpy: 1.1, wrong: 0.02, open: 0.08 },
  sniper: { deep: 13, push: 0.57, pause: [0.48, 1.22], hold: 0.94, roam: 0.44, wall: 0.55, safe: 0.3, stock: 3, ice: 0.75, quick: 0, lob: 0.03, roll: 0.35, emote: 0.08, sloppy: 0.7, jumpy: 1, wrong: 0, open: 0.12 },
  panicker: { deep: 12.5, push: 0.62, pause: [0.24, 1.16], hold: 0.08, roam: 0.66, wall: 0.7, safe: 0.4, stock: 3, ice: 0, quick: 0.65, lob: 0.1, roll: 0.8, emote: 0.05, sloppy: 1.4, jumpy: 0.85, wrong: 0.14, open: 0.25 },
  showman: { deep: 7, push: 0.52, pause: [0.24, 0.92], hold: 0.3, roam: 0.59, wall: 0.4, safe: 0.1, stock: 3, ice: 0.1, quick: 0.15, lob: 0.12, roll: 0.75, emote: 0.7, sloppy: 1, jumpy: 1, wrong: 0.04, open: 0.4 },
};
const CREW = ['camper', 'rusher', 'lobber', 'sniper', 'panicker', 'showman', 'rusher', 'camper'];     // eight a side, shuffled

// ------------------------------------------------------------------------------------------------- knowing the ground

const CELL = 0.5;
const fits = (world, x, z) => world.free(x, world.ground(x, z), z, 0.42, MOVE.height);
const maps = new Map();                      // by level id: the same five arenas come round all evening

// Walkable floor in half-metre cells, and the places worth hiding, both worked out from the layout alone.
function makeMap(level, world) {
  const w = level.size.w, l = level.size.l, nx = Math.floor(w / CELL), nz = Math.floor(l / CELL), N = nx * nz;
  const cx = i => (i + 0.5) * CELL - w / 2, cz = j => (j + 0.5) * CELL - l / 2;
  const base = new Uint8Array(N), todo = [], spots = [[], []];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) base[i + j * nx] = fits(world, cx(i), cz(j)) ? 1 : 0;
  // Next to something, as seen by a team that is shot at from the other end
  for (let t = 0; t < 2; t++) {
    const d = -TEAMS[t].side;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (!base[i + j * nx]) continue;
      let hug = false;
      for (let b = 1; b <= 2 && !hug; b++) {
        const jj = j + d * b;
        if (jj >= 0 && jj < nz && !base[i + jj * nx]) hug = true;
      }
      if (hug) todo.push(t, i, j);
    }
  }
  let at = 0;
  const found = [[], []];
  function judge(t, x, z) {
    const d = -TEAMS[t].side, az = z;                        // az: open floor just behind, which is where one walks to first
    for (let k = 0; k < 8 && world.free(x, world.ground(x, z + d * 0.07), z + d * 0.07, 0.36, MOVE.height); k++) z += d * 0.07;
    const y = world.ground(x, z);
    let n = 0, low = 0, high = 0;
    for (const far of [8, 14, 21]) for (const ex of [-13, -6.5, 0, 6.5, 13]) {
      const ez = z + d * far;
      if (Math.abs(ez) > l / 2 - 1) continue;
      const ey = world.ground(ex, ez) + 1.6;
      n++;
      if (world.ray(ex, ey, ez, x, y + 0.72, z)) low++;
      if (world.ray(ex, ey, ez, x, y + 1.4, z)) high++;
    }
    if (n && low / n > 0.45) found[t].push({ x, y, z, ax: x, az, low: low / n, high: high / n });
  }
  return {
    nx, nz, cx, cz, base, spots,
    // The hiding places take some 20 ms: spread over the warm-up unless somebody needs them now. The world must be bare.
    work(count) {
      for (; count > 0 && at < todo.length; count--, at += 3) judge(todo[at], cx(todo[at + 1]), cz(todo[at + 2]));
      if (at < todo.length || this.ready) return;
      for (let t = 0; t < 2; t++) {
        // Whole numbers on purpose: with fractions two equal places never compare equal, and one team gets the better pick.
        const rank = c => Math.round(c.low * 1000 + c.high * 400), mm = v => Math.round(Math.abs(v) * 1000);
        found[t].sort((a, b) => rank(b) - rank(a) || mm(a.z) - mm(b.z) || mm(a.x) - mm(b.x));
        for (const s of found[t]) if (spots[t].length < 60 && spots[t].every(o => dist2(o.x, o.z, s.x, s.z) > 1.25)) spots[t].push(s);
      }
      this.ready = true;
    },
    ready: false,
  };
}

// A* over the cells, straightened afterwards. One search uses about 0.1 ms, so think() allows one a tick.
function makeWalker(map) {
  const { nx, nz, cx, cz } = map, N = nx * nz;
  const grid = new Uint8Array(N), g = new Int32Array(N), from = new Int32Array(N), stamp = new Int32Array(N), heap = new Int32Array(N * 4), key = new Int32Array(N * 4);
  const DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];
  const ci = x => clamp(Math.floor((x + nx * CELL / 2) / CELL), 0, nx - 1), cj = z => clamp(Math.floor((z + nz * CELL / 2) / CELL), 0, nz - 1);
  let run = 0, size = 0;
  const open = (x, z) => grid[ci(x) + cj(z) * nx] > 0;
  function push(n, k) {
    let i = size++;
    while (i > 0) { const p = (i - 1) >> 1; if (key[p] <= k) break; heap[i] = heap[p]; key[i] = key[p]; i = p; }
    heap[i] = n; key[i] = k;
  }
  function pop() {
    const top = heap[0], n = heap[--size], k = key[size];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= size) break;
      if (c + 1 < size && key[c + 1] < key[c]) c++;
      if (key[c] >= k) break;
      heap[i] = heap[c]; key[i] = key[c]; i = c;
    }
    heap[i] = n; key[i] = k;
    return top;
  }
  function clear(ax, az, bx, bz) {
    const n = Math.ceil(dist2(ax, az, bx, bz) / 0.2);
    for (let k = 1; k <= n; k++) if (!open(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false;
    return true;
  }
  // Nearest walkable cell, or -1
  function snap(x, z, lo, hi) {
    const i0 = ci(x), j0 = cj(z);
    let best = -1, bd = 1e9;
    for (let r = 0; r <= 4 && best < 0; r++) for (let j = Math.max(0, j0 - r); j <= Math.min(nz - 1, j0 + r); j++) for (let i = Math.max(0, i0 - r); i <= Math.min(nx - 1, i0 + r); i++) {
      if (!grid[i + j * nx] || cz(j) < lo || cz(j) > hi) continue;
      const d = dist2(cx(i), cz(j), x, z);
      if (d < bd) { bd = d; best = i + j * nx; }
    }
    return best;
  }
  function refresh(world, walls) {
    for (let n = 0; n < N; n++) grid[n] = map.base[n];
    for (const w of walls) {
      const i0 = ci(w.x - 1.7), i1 = ci(w.x + 1.7), j0 = cj(w.z - 1.7), j1 = cj(w.z + 1.7);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (grid[i + j * nx] && !fits(world, cx(i), cz(j))) grid[i + j * nx] = 0;
    }
  }
  // Points to walk through, flat [x,z, x,z ...], or null. lo..hi: how far along z one may go.
  function path(ax, az, bx, bz, lo, hi) {
    const a = snap(ax, az, lo, hi), b = snap(bx, bz, lo, hi);
    if (a < 0 || b < 0) return null;
    run++; size = 0;
    const bi = b % nx, bj = (b - bi) / nx;
    const h = n => { const i = n % nx, di = Math.abs(i - bi), dj = Math.abs((n - i) / nx - bj); return di > dj ? 10 * di + 4 * dj : 10 * dj + 4 * di; };
    g[a] = 0; from[a] = -1; stamp[a] = run; push(a, h(a));
    let done = false;
    while (size > 0 && size < N * 4 - 9) {
      const k = key[0], n = pop();
      if (n === b) { done = true; break; }
      if (k > g[n] + h(n)) continue;                       // an older, worse way to the same cell
      const i = n % nx, j = (n - i) / nx;
      for (let d = 0; d < 8; d++) {
        const ii = i + DI[d], jj = j + DJ[d];
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const m = ii + jj * nx;
        if (!grid[m] || cz(jj) < lo || cz(jj) > hi) continue;
        if (d > 3 && (!grid[i + jj * nx] || !grid[ii + j * nx])) continue;
        const c = g[n] + (d > 3 ? 14 : 10);
        if (stamp[m] === run && g[m] <= c) continue;
        stamp[m] = run; g[m] = c; from[m] = n; push(m, c + h(m));
      }
    }
    if (!done) return null;
    const back = [];
    for (let n = b; n >= 0; n = from[n]) back.push(n);
    back.reverse();
    const out = [];
    let x = ax, z = az;
    for (let k = 1; k < back.length; k++) {                // keep a corner only where the straight line breaks
      const i = back[k] % nx, j = (back[k] - i) / nx;
      if (!clear(x, z, cx(i), cz(j))) { const q = back[k - 1], qi = q % nx; x = cx(qi); z = cz((q - qi) / nx); out.push(x, z); }
    }
    out.push(bx, bz);
    return out;
  }
  return { clear, open, path, refresh };
}

// ---------------------------------------------------------------------------------------------------------- the minds

export function createBots(sim, seed = 1) {
  const S = seed >>> 0, minds = new Array(16).fill(null), stats = { stuck: 0, paths: 0, lost: 0, solves: 0, dodge: 0, late: 0, wrong: 0 };
  let level = null, world = null, map = null, walk = null, wallKey = '', phase = '', round = -1, matchNo = -1, searches = 0, tick = 0;
  let ps = sim.state.players, live = false, shut = true, progress = 0;
  const kinds = new Array(16);
  // What a team knows of its enemies, by slot; and how fast everybody has been moving lately, which is all an eye can tell.
  const known = [0, 1].map(() => Array.from({ length: 16 }, () => ({ tick: -9999, x: 0, y: 0, z: 0 })));
  const sees = new Int32Array(256).fill(-9999), slowX = new Float64Array(16), slowZ = new Float64Array(16);
  const ease = [0, 0];                       // added to the skill of a team's bots, according to how the people against them do
  const balls = [];                          // enemy snow in the air: { id, team, owner, t0, n, x[], y[], z[] }
  let lastBall = -1;
  const crowd = new Int32Array(16);          // how many bots are aiming at this one
  const air = { x: 0, y: 0, z: 0 }, hand = {}, aimBody = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, view: 0, act: 'windup', crouch: 0, q: 0, charge: 1 };
  const still = { x: 0, y: 0, z: 0 }, goal = { x: 0, y: 0, z: 0 };

  const sideOf = p => TEAMS[p.team].side;
  const gauss = R => (R() + R() + R() - 1.5) * 2;
  const skillOf = p => clamp(p.skill + ease[p.team], 0.05, 0.97);

  function newMind(p) {
    const R = rng(hash(S, p.slot, 31, sim.state.tick));
    return {
      slot: p.slot, R, name: kinds[p.slot], k: KINDS[kinds[p.slot]], seq: p.seq, yaw: p.yaw, pitch: p.pitch, wy: p.yaw, wp: 0, gain: 0.12,
      wx: 0, wz: 0, sprint: false, crouch: false, left: false, btn: 0,
      mode: 'go', spot: null, until: 0, lane: 0, target: -1, fx: 0, fz: 0, fired: false, clear: 0, clearAt: 0, solveAt: 0, want: 1, lob: false, t0: 0,
      ey: 0, ep: 0, lead: 1, fails: 0, path: null, gx: 0, gz: 0, pathAt: -999, px: 0, pz: 0, markAt: 0, detour: 0, flank: 1, jam: 0, still: 0, badX: 99, badZ: 99, dx: 0, dz: 0,
      dodge: 0, dox: 0, doz: 0, dodgeRoll: false, dodgeLow: false, seen: new Map(), sway: 1, swayAt: 0, packTo: 0, hits: p.hits, party: 0, grudge: -1,
      site: null, begin: 0, tried: 0, gaze: R() * 100, glance: 0, glanceAt: 0, idle: 0, moved: 0,
    };
  }

  // Both teams get the same eight characters, so that neither side is the braver one.
  function deal() {
    const R = rng(hash(S, 7, sim.state.matchNo));
    const order = CREW.map(c => [R(), c]).sort((a, b) => a[0] - b[0]).map(a => a[1]), n = [0, 0];
    for (const p of ps) kinds[p.slot] = order[n[p.team]++ % 8];
    for (const m of minds) if (m) { m.name = kinds[m.slot]; m.k = KINDS[m.name]; }
  }

  function newRound() {
    const lanes = [0, 1].map(() => [0, 1, 2, 3, 4, 5, 6, 7]), R = rng(hash(S, 8, sim.state.tick)), n = [0, 0], hw = level.size.w / 2;
    for (const p of ps) {                                    // eight lanes across the arena, near to where one stands
      const mine = lanes[p.team];
      let best = 0, bd = 1e9;
      for (let i = 0; i < mine.length; i++) { const d = Math.abs((mine[i] - 3.5) * hw * 0.23 - p.x) + R() * 5; if (d < bd) { bd = d; best = i; } }
      const lane = mine.splice(best, 1)[0], m = minds[p.slot];
      n[p.team]++;
      if (!m) continue;
      m.lane = (lane - 3.5) * hw * 0.23;
      m.mode = 'go'; m.spot = null; m.site = null; m.dodge = 0; m.target = -1; m.path = null; m.seen.clear(); m.tried = 0; m.fails = 0; m.party = 0; m.idle = 0; m.detour = 0; m.fired = false; m.jam = 0; m.badX = 99;
      m.begin = tick + T(0.1 + m.R() * 1.3); m.yaw = p.yaw; m.pitch = 0; m.wy = p.yaw; m.wp = 0; m.hits = p.hits; m.glanceAt = 0; m.packTo = 0;
    }
    for (const t of known) for (const k of t) k.tick = -9999;
    sees.fill(-9999); balls.length = 0; crowd.fill(0);
  }

  const fell = new Float64Array(16), hitsAt = new Int32Array(16);      // how long into the round each lasted (0..1); hits when it began

  // ------------------------------------------------------------------------------------------------- seeing and hearing

  const range = () => lerp(70, 17, sim.state.storm);        // metres one can see through the blizzard

  function look(p) {
    const ey = p.y + (p.crouch || p.act === 'pack' || p.act === 'build' ? EYE_LOW : EYE), far = range(), team = known[p.team];
    for (const e of ps) {
      if (e.team === p.team || !e.alive) continue;
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d > far || (d > 5 && Math.abs(wrap(Math.atan2(dx, dz) - p.yaw)) > 1.75)) continue;
      const h = bodyHeight(e);
      if (world.ray(p.x, ey, p.z, e.x, e.y + h * 0.62, e.z) && world.ray(p.x, ey, p.z, e.x, e.y + h - 0.12, e.z)) continue;
      sees[p.slot * 16 + e.slot] = tick;
      const k = team[e.slot];
      k.tick = tick; k.x = e.x; k.y = e.y; k.z = e.z;
    }
  }
  const visible = (p, e) => e.alive && tick - sees[p.slot * 16 + e.slot] <= 14;
  const age = (p, slot) => tick - known[p.team][slot].tick;

  // A fresh ball: fly it once for everybody, until it meets the ground or a wall.
  function watchBall(b) {
    const c = { ...b }, rec = { id: b.id, team: b.team, owner: b.owner, t0: tick, n: 0, x: [], y: [], z: [] };
    let x = b.x, y = b.y, z = b.z;
    for (let i = 0; i < 90; i++) {
      rec.x.push(c.x); rec.y.push(c.y); rec.z.push(c.z); rec.n++;
      if (c.burst || (i % 3 === 0 && i && (world.sweep(x, y, z, c.x, c.y, c.z, c.radius)))) break;
      if (i % 3 === 0) { x = c.x; y = c.y; z = c.z; }
      if (i % 4 === 0) windAt(level, tick + i * 2, c.x, c.y, c.z, sim.state.storm, air);
      stepBall(c, 2 * DT, air);
    }
    balls.push(rec);
    // Snow comes from somewhere: the other side now has a fair idea who threw it.
    const o = ps[b.owner], R = minds[b.owner] ? minds[b.owner].R : null, k = known[1 - b.team][b.owner];
    if (o && o.alive && tick - k.tick > 30) { k.tick = tick - 20; k.x = b.x + (R ? R() - 0.5 : 0); k.z = b.z + (R ? R() - 0.5 : 0); k.y = o.y; }
  }

  // -------------------------------------------------------------------------------------------------------------- dodging

  // How this ball will pass: fills pass with the closest moment from now on, as seen from (x, z).
  const pass = { d: 9, t: 0, y: 0, ox: 0, oz: 0, vx: 0, vz: 0 };
  function closest(rec, x, z, vx, vz) {
    let i = Math.max(0, Math.floor((tick - rec.t0) / 2));
    const i0 = i, last = Math.min(rec.n - 1, i + 60);
    let best = 1e9, at = -1;
    for (; i <= last; i++) {
      const t = Math.min(0.3, (i - i0) * 2 * DT), dx = rec.x[i] - x - vx * t, dz = rec.z[i] - z - vz * t, d = dx * dx + dz * dz;
      if (d < best) { best = d; at = i; }
    }
    if (at < 0 || at === i0) { pass.d = 99; return pass; }
    // between the samples: distance to the line of flight
    const a = Math.max(i0, at - 1), b = Math.min(last, at + 1), fx = rec.x[b] - rec.x[a], fz = rec.z[b] - rec.z[a], f = Math.sqrt(fx * fx + fz * fz) || 1;
    const t = Math.min(0.3, (at - i0) * 2 * DT), qx = x + vx * t - rec.x[at], qz = z + vz * t - rec.z[at], along = (qx * fx + qz * fz) / f;
    pass.vx = fx / f; pass.vz = fz / f;
    const beyond = at === last && along > 0 ? along : 0;    // it stops short of us
    pass.ox = qx - pass.vx * (along - beyond); pass.oz = qz - pass.vz * (along - beyond);
    pass.d = Math.sqrt(pass.ox * pass.ox + pass.oz * pass.oz); pass.t = (at - i0) * 2 * DT; pass.y = rec.y[at];
    return pass;
  }

  function notice(m, p) {
    const s = skillOf(p), R = m.R;
    for (const rec of balls) {
      if (rec.team === p.team || m.seen.has(rec.id)) continue;
      const c = closest(rec, p.x, p.z, slowX[p.slot], slowZ[p.slot]);
      if (c.d > 0.95 || c.t > 1.1 || c.y > p.y + 2.3) continue;
      m.grudge = rec.owner;
      const behind = Math.abs(wrap(Math.atan2(-c.vx, -c.vz) - p.yaw)) > 1.7, busy = p.act === 'pack' || p.act === 'windup' || p.act === 'build';
      let sharp = lerp(0.42, 0.95, s);
      if (behind) sharp *= 0.35;
      if (busy) sharp *= 0.8;
      if (c.y > p.y + 2.3) sharp *= 0.7;
      const slow = lerp(0.36, 0.17, s) * m.k.jumpy + R() * 0.12 + (busy ? 0.05 : 0) + sim.state.storm * 0.05;
      m.seen.set(rec.id, R() < sharp ? tick + T(slow) : -1);
    }
  }

  function react(m, p, rec) {
    const s = skillOf(p), R = m.R, c = closest(rec, p.x, p.z, 0, 0);
    if (c.d > 0.8 || p.act === 'release' || p.act === 'follow' || p.act === 'roll') { if (p.act === 'follow') stats.late++; return; }
    const h = c.y - 0.07 - p.y, low = MOVE.crouchHeight;
    if (h > MOVE.height + 0.05 || (h > low + 0.03 && (p.crouch || p.act === 'pack') && m.mode !== 'aim')) return;     // over our heads
    stats.dodge++;
    if (p.act === 'windup') {
      if (R() > lerp(0.35, 0.8, s)) return;                  // too busy winning
      cancel(m); m.mode = 'hide'; m.until = tick + T(0.4 + R() * 0.6);
    }
    const until = tick + T(c.t + 0.07);
    m.dodgeRoll = false; m.dodgeLow = false;
    if (h > low + 0.1 && c.t > 0.05 && R() < 0.75) { m.dodge = until; m.dox = m.doz = 0; m.dodgeLow = true; return; }
    // Sideways, away from the line of flight. How far off the line one stands is an estimate, and some pick wrong anyway.
    const nx = -c.vz, nz = c.vx, off = c.ox * nx + c.oz * nz;
    let sign = off + gauss(R) * lerp(0.2, 0.04, s) >= 0 ? 1 : -1;
    if (R() < lerp(0.14, 0.02, s) + m.k.wrong) { sign = -sign; stats.wrong++; }
    const room = q => { const x = p.x + nx * q * 1.1, z = p.z + nz * q * 1.1; return walk.clear(p.x, p.z, x, z) && (!shut || z * sideOf(p) > 0.5); };
    if (!room(sign)) { if (room(-sign)) sign = -sign; else { m.dodge = until; m.dox = m.doz = 0; m.dodgeLow = true; return; } }
    const need = MOVE.hitRadius + 0.2 - off * sign, quick = need / 4 + 0.09;
    m.dox = nx * sign; m.doz = nz * sign;
    m.dodgeRoll = p.cool === 0 && c.t > 0.04 && (c.t < quick + 0.05 ? R() < 0.45 + m.k.roll * 0.6 : R() < m.k.roll * 0.55);
    m.dodge = m.dodgeRoll ? tick + T(0.3) : until + T(R() * 0.12);
  }

  // ------------------------------------------------------------------------------------------------------------- walking

  const lo = p => (shut && sideOf(p) > 0 ? 0.75 : -99), hi = p => (shut && sideOf(p) < 0 ? -0.75 : 99);

  // Sets the wish to walk to (x, z). Returns the distance left, as the crow flies.
  function go(m, p, x, z, pace = 1) {
    const left = dist2(p.x, p.z, x, z);
    if (left < 0.12) { m.path = null; return left; }
    const moved = dist2(x, z, m.gx, m.gz) > 0.4;
    if (!m.path || moved || (tick - m.pathAt > 50 && m.path.length > 2)) {
      if (left < 0.45 || walk.clear(p.x, p.z, x, z)) { m.path = [x, z]; m.pathAt = tick; m.gx = x; m.gz = z; }
      else if (searches < 1) {
        searches++; stats.paths++;
        m.path = walk.path(p.x, p.z, x, z, lo(p), hi(p)) || [x, z]; m.pathAt = tick; m.gx = x; m.gz = z;
      } else if (!m.path) return left;                       // our turn to look at the map comes next tick
    }
    while (m.path.length > 2 && dist2(p.x, p.z, m.path[0], m.path[1]) < 0.4) m.path.splice(0, 2);
    const wx = m.path[0] - p.x, wz = m.path[1] - p.z, d = Math.sqrt(wx * wx + wz * wz) || 1;
    if (m.path.length <= 2) pace = Math.min(pace, 0.2 + d * 1.6);
    m.wx = wx / d * pace; m.wz = wz / d * pace;
    // Standing against something while wanting to go is being stuck: take a step to the side and look again.
    if (m.moved++ === 0) { m.px = p.x; m.pz = p.z; m.markAt = tick; }
    else if (tick - m.markAt > 40) {
      if (dist2(p.x, p.z, m.px, m.pz) < 0.3 && left > 0.4 && (p.act === 'free') && pace > 0.5) {
        stats.stuck++; m.path = null;
        if (++m.jam > 1) { m.jam = 0; if (m.spot) { m.badX = m.spot.x; m.badZ = m.spot.z; } m.spot = null; m.detour = 0; return left; }      // this place does not want us
        const a = m.R() < 0.5 ? 1 : -1; m.dx = -wz / d * a; m.dz = wx / d * a; m.detour = tick + 18;
      }
      m.px = p.x; m.pz = p.z; m.markAt = tick;
    }
    if (tick < m.detour) { m.wx = m.dx; m.wz = m.dz; }
    return left;
  }

  // To a hiding place: first to the open floor behind it, then close up. Cells are too coarse to tell the two sides of a thin wall.
  function goHome(m, p, c) {
    const d = dist2(p.x, p.z, c.x, c.z);
    if (d < 0.42 && Math.abs(p.vx) + Math.abs(p.vz) < 0.15 && m.moved > 30) return 0.1;      // as close as we get
    if (d < 0.42 || Math.abs(p.vx) + Math.abs(p.vz) > 0.25 || p.act !== 'free') m.still = 0;
    else if (++m.still > 45) { m.still = 0; stats.stuck++; m.badX = c.x; m.badZ = c.z; m.spot = null; m.path = null; return d; }       // no way in: find another
    if (d < dist2(c.x, c.z, c.ax, c.az) + 0.35 && !world.sweep(p.x, p.y + 0.7, p.z, c.x, c.y + 0.7, c.z, 0.2)) return go(m, p, c.x, c.z);
    go(m, p, c.ax, c.az);
    return Math.max(d, 0.45);
  }

  // In the open nobody stands still: sidestep to and fro across the line to the enemy.
  function sway(m, p, pace = 0.9) {
    if (tick >= m.swayAt) { m.swayAt = tick + T((0.25 + m.R() * 0.75) * (level.surface(p.x, p.z) === 'ice' ? 2.2 : 1)); m.sway = m.R() < 0.16 ? 0 : m.sway > 0 ? -1 : 1; }
    const rx = -Math.cos(m.wy), rz = Math.sin(m.wy), x = p.x + rx * m.sway * 0.9, z = p.z + rz * m.sway * 0.9;
    if (!walk.clear(p.x, p.z, x, z) || (shut && z * sideOf(p) < 0.9)) { m.sway = -m.sway; m.swayAt = tick + 20; return; }
    m.wx = rx * m.sway * pace; m.wz = rz * m.sway * pace;
  }

  // ------------------------------------------------------------------------------------------------------ where to be

  // Behind the snow walls people built, on whichever side faces home
  function wallSpots(p, out) {
    const s = sideOf(p);
    for (const w of sim.state.walls) {
      const nx = Math.sin(w.ry), nz = Math.cos(w.ry), q = nz * s > 0 ? 1 : -1, d = WALL.thick / 2 + MOVE.radius + 0.04;
      if (Math.abs(nz) < 0.35) continue;
      const x = w.x + nx * q * d, z = w.z + nz * q * d;
      const ax = w.x + nx * q * 0.95, az = w.z + nz * q * 0.95;
      if (walk.open(ax, az)) out.push({ x, y: w.y, z, ax, az, low: 0.72, high: 0, wall: w.id });
    }
  }

  const deepNow = (m, p) => {
    if (phase === 'whiteout') return lerp(m.k.deep * (1 - m.k.push), -11, clamp(progress * 1.9 - (Math.abs(m.lane) > 7 ? 0 : 0.12), 0, 1));
    let mine = 0, theirs = 0;
    for (const o of ps) if (o.alive) { if (o.team === p.team) mine++; else theirs++; }
    // The emptier the field, the closer everybody comes: a long shot at a lone man is a waste of snow.
    return m.k.deep * (1 - m.k.push * progress) * clamp(1 - 0.12 * (mine - theirs), 0.45, 1) * lerp(0.55, 1, clamp((mine + theirs - 3) / 9, 0, 1));
  };

  const stands = c => world.free(c.x, world.ground(c.x, c.z), c.z, MOVE.radius, MOVE.height);
  const list = [];
  function pickSpot(m, p) {
    const s = sideOf(p), deep = deepNow(m, p), hunt = phase === 'whiteout' ? nearestKnown(p, T(5)) : null, foe = hunt && known[p.team][hunt.slot];
    list.length = 0;
    for (const c of map.spots[p.team]) list.push(c);
    wallSpots(p, list);
    const top = [];
    for (const c of list) {
      const d = c.z * s;
      if (shut && d < 1) continue;
      const far = dist2(p.x, p.z, c.x, c.z);
      let v = c.low + c.high * m.k.safe - far / (phase === 'prep' ? 15 : 24) - Math.abs(c.x - m.lane) / 12 + m.R() * 0.55;
      if (foe) { const f = dist2(c.x, c.z, foe.x, foe.z); v -= Math.abs(f - 8) / 6; if ((c.z - foe.z) * s < 0) v -= 0.4; }
      else v -= Math.abs(d - deep) / 6;
      if (m.spot && Math.abs(c.x - m.spot.x) + Math.abs(c.z - m.spot.z) < 0.6) v -= 0.5;
      if (Math.abs(c.x - m.badX) + Math.abs(c.z - m.badZ) < 0.6) v -= 4;
      for (const o of ps) {                                  // leave room for each other
        if (o === p || !o.alive || o.team !== p.team) continue;
        const q = minds[o.slot] && minds[o.slot].spot;
        let e = !q || Math.abs(o.vx) + Math.abs(o.vz) < 1 ? dist2(o.x, o.z, c.x, c.z) : 99;
        if (q) e = Math.min(e, dist2(q.x, q.z, c.x, c.z));
        if (e < 1.1) v -= 3; else if (e < 3.2) v -= 0.7 * (1 - (e - 1.1) / 2.1);
      }
      if (top.length < 4 || v > top[top.length - 1].v) { top.push({ v, c }); top.sort((a, b) => b.v - a.v); if (top.length > 4) top.pop(); }
    }
    let best = null;
    for (const t of top) {                                   // and does it hide us from the people we know about?
      if (!stands(t.c)) continue;                            // somebody built a wall there
      let n = 0, open = 0;
      for (const e of ps) {
        if (e.team === p.team || !e.alive || n >= 5) continue;
        const k = known[p.team][e.slot];
        if (tick - k.tick > T(6)) continue;
        n++;
        if (!world.ray(k.x, k.y + 1.6, k.z, t.c.x, t.c.y + 0.75, t.c.z)) open++;
      }
      if (n) t.v -= 1.3 * open / n;
      if (!best || t.v > best.v) best = t;
    }
    if (best) return best.c;
    const x = clamp(m.lane, -14, 14), z = s * Math.max(2, deep);
    return { x, y: world.ground(x, z), z, ax: x, az: z, low: 0, high: 0 };
  }

  function nearestKnown(p, within) {
    let best = null, bd = 1e9;
    for (const e of ps) {
      if (e.team === p.team || !e.alive || age(p, e.slot) > within) continue;
      const k = known[p.team][e.slot], d = dist2(p.x, p.z, k.x, k.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // A good place for one's own wall: open ground, some way from other cover and from what the others are building.
  function pickSite(m, p) {
    const s = sideOf(p), R = m.R, hw = level.size.w / 2;
    let best = null, bv = -1e9;
    for (let i = 0; i < 26; i++) {
      const x = clamp(m.lane + (R() - 0.5) * 11, -hw + 1.8, hw - 1.8), depth = clamp(m.k.deep * 0.86 + (R() - 0.5) * 7, 4, 17), z = s * depth;
      let fits = true;
      for (let a = -3; a <= 3 && fits; a += 1.5) for (let b = -1.5; b <= 3 && fits; b += 1.5) if (!walk.open(x + a * 0.55, z - s * b * 0.62)) fits = false;
      if (!fits) continue;
      let near = 9;
      for (const c of map.spots[p.team]) near = Math.min(near, dist2(c.x, c.z, x, z));
      let v = Math.min(near, 4.5) * 0.35 - Math.abs(x - m.lane) * 0.05 + R() * 0.3;
      for (const o of minds) if (o && o !== m && o.site && ps[o.slot].team === p.team) v -= Math.max(0, 4 - dist2(o.site.x, o.site.z, x, z)) * 0.9;
      for (const w of sim.state.walls) if (w.team === p.team) v -= Math.max(0, 4 - dist2(w.x, w.z, x, z)) * 0.9;
      if (level.surface(x, z) === 'ice') v -= 0.6;
      if (v > bv) { bv = v; best = { x, z, yaw: Math.atan2(-x * 0.35, -s * (depth + 9)) }; }
    }
    return best;
  }

  // ------------------------------------------------------------------------------------------------------ whom to throw at

  const pinned = e => e.act === 'release' || e.act === 'follow' || e.act === 'pack' || e.act === 'build' || (e.act === 'windup' && e.charge > 0.35);

  function pickTarget(m, p, mustSee) {
    let best = null, bv = -1e9;
    const far = range() + 3;
    for (const e of ps) {
      if (e.team === p.team || !e.alive) continue;
      const eye = visible(p, e), k = known[p.team][e.slot], old = tick - k.tick;
      if (!eye && (mustSee || old > T(7))) continue;
      const d = dist2(p.x, p.z, k.x, k.z);
      if (d > far) continue;
      let v = -d / 13 + (eye ? 0.9 : -old / T(8)) + m.R() * 0.7;
      if (eye && pinned(e)) v += 0.9;                        // he cannot dodge: everybody, now
      else v -= crowd[e.slot] * 0.45;
      if (e.slot === m.grudge) v += 0.3;
      if (e.slot === m.target) v += 0.25;
      if (!e.bot && ease[p.team] < 0) v += ease[p.team] * 2;
      if (v > bv) { bv = v; best = e; }
    }
    return best;
  }

  // Somewhere within a few steps from where the hand can reach (x, y, z). Fills m.fx, m.fz, m.left.
  function pickStand(m, p, x, y, z) {
    const d = dist2(p.x, p.z, x, z) || 1, ux = (x - p.x) / d, uz = (z - p.z) / d, first = m.R() < 0.5 ? 1 : -1;
    for (let i = 0; i < 12; i++) {
      const o = i === 0 ? 0 : Math.ceil(i / 2) * 0.5 * (i & 1 ? first : -first), sx = p.x - uz * o, sz = p.z + ux * o;
      if (i && (!walk.clear(p.x, p.z, sx, sz) || (shut && sz * sideOf(p) < 0.6))) continue;
      const left = o < 0 ? -1 : 1, hx = sx + ux * THROW.handFwd - uz * THROW.handSide * left, hz = sz + uz * THROW.handFwd + ux * THROW.handSide * left;
      if (world.sweep(hx, world.ground(sx, sz) + THROW.handY, hz, x, y, z, 0.075)) continue;
      m.fx = sx; m.fz = sz; m.left = o < 0;
      return true;
    }
    return false;
  }

  // Yaw and pitch for the throw we have in mind, straight or in a high arc. False when it cannot be done.
  function solve(m, p, e, soon) {
    const q = p.ammo.length ? p.ammo[0] : 0.5, eye = visible(p, e), k = known[p.team][e.slot], h = bodyHeight(e);
    stats.solves++;
    aimBody.x = p.x; aimBody.y = p.y; aimBody.z = p.z; aimBody.view = p.view; aimBody.q = q; aimBody.yaw = m.wy; aimBody.pitch = m.wp;
    if (eye) {
      goal.x = e.x + slowX[e.slot] * soon; goal.z = e.z + slowZ[e.slot] * soon;
      goal.y = e.y + (m.clear === 1 ? h * (e.crouch ? 0.72 : 0.62) : e.act === 'windup' ? 1.35 : e.crouch || pinned(e) ? 1.1 : h - 0.16);      // half hidden: he will stand to throw, or be down again
      still.x = slowX[e.slot] * m.lead; still.z = slowZ[e.slot] * m.lead;
    } else { goal.x = k.x; goal.z = k.z; goal.y = k.y + (m.lob ? 0.6 : 1.3); still.x = still.z = 0; }
    const d = dist2(p.x, p.z, goal.x, goal.z), opts = { storm: sim.state.storm, lob: m.lob }, at = tick + T(soon);
    let a = null;
    if (m.lob) {
      const v2 = 11.6 * d + 6, top = throwSpeed(q, 1);
      let c = (v2 / (top * top) - 0.18) / 0.82;
      for (let i = 0; i < 4 && !a; i++, c += 0.09) {
        if (c > 1) return false;
        aimBody.charge = Math.max(0.12, c); aimThrow(aimBody, q, aimBody.charge, hand);
        a = solveAim(hand, goal, still, q, aimBody.charge, level, at, opts);
      }
    } else {
      const c = aimBody.charge = clamp(p.charge + 0.022, m.want, 1);     // the arm keeps winding while one waits
      aimThrow(aimBody, q, c, hand);
      a = solveAim(hand, goal, still, q, c, level, at, opts);
      if (a && a.burst && p.charge < 0.4 && m.want > 0.45) { m.want = 0.42; aimBody.charge = m.want; a = solveAim(hand, goal, still, q, m.want, level, at, opts) || a; }
      else if (!a && m.want < 0.95) { m.want = 1; return false; }
    }
    if (!a) return false;
    if (m.lob) m.want = aimBody.charge;
    const l = lookFor(p, a.yaw, a.pitch, q, aimBody.charge);
    m.wy = l.yaw + m.ey; m.wp = l.pitch + m.ep;
    return true;
  }

  // Would this throw get there, or end in the hedge in front of our nose? Flies the ball we are about to throw, from the hand
  // the game will really use, until it touches something. Anything that stops it near the target is fair: that keeps heads down.
  function reaches(m, p, charge) {
    const q = p.ammo.length ? p.ammo[0] : p.q, r = ballProps(q).radius, storm = sim.state.storm;
    aimBody.x = p.x; aimBody.y = p.y; aimBody.z = p.z; aimBody.view = p.view; aimBody.q = q; aimBody.yaw = m.wy; aimBody.pitch = m.wp; aimBody.charge = charge;
    aimThrow(aimBody, q, charge, hand);
    if (world.sweep(p.x, hand.y, p.z, hand.x, hand.y, hand.z, r + 0.02)) return false;      // the arm itself is in the hedge
    const v = throwSpeed(q, charge), b = makeBall({ x: hand.x, y: hand.y, z: hand.z, vx: hand.dx * v, vy: hand.dy * v, vz: hand.dz * v, q, seed: 1 });
    const d = dist2(p.x, p.z, goal.x, goal.z), enough = d - Math.min(m.lob ? 3 : 1.6, d * 0.3);
    for (let i = 0; i < 100; i++) {
      const x = b.x, y = b.y, z = b.z;
      stepBall(b, 1 / 20, windAt(level, tick + i * 3, x, y, z, storm, air));
      const hit = world.sweep(x, y, z, b.x, b.y, b.z, r + 0.03);
      if (hit) return dist2(p.x, p.z, x + (b.x - x) * hit.t, z + (b.z - z) * hit.t) >= enough;
      if (dist2(p.x, p.z, b.x, b.z) >= enough && (!m.lob || b.vy < 0)) return true;
    }
    return true;
  }

  // ------------------------------------------------------------------------------------------------------- the fight

  function startAim(m, p, e, lob) {
    const s = skillOf(p), R = m.R, k = known[p.team][e.slot], d = dist2(p.x, p.z, k.x, k.z), wide = lerp(0.048, 0.0155, s) * m.k.sloppy;
    m.mode = 'aim'; m.target = e.slot; m.lob = lob; m.fired = false; m.t0 = tick; m.clear = 0; m.clearAt = 0; m.solveAt = 0; m.blocked = 0;
    m.want = d < 6 ? 0.45 : d < 10 ? 0.75 : 1;
    m.ey = gauss(R) * wide * (d < 7 ? 1.3 : 1); m.ep = gauss(R) * wide * (lob ? 0.35 : 0.5); m.lead = 1 + gauss(R) * lerp(0.5, 0.15, s);
    m.until = tick + T(THROW.chargeTime * m.want + m.k.hold * (0.4 + R() * 0.9));
    m.wy = Math.atan2(k.x - p.x, k.z - p.z);
    crowd[e.slot]++;
  }
  const cancel = m => { m.btn = (m.btn & ~BTN.fire) | BTN.cancel; };   // let go of the ball hand and lower the arm in the same moment
  function endAim(m, p, wait) {
    if (m.target >= 0 && crowd[m.target] > 0) crowd[m.target]--;
    m.target = -1; m.mode = 'hide'; m.lob = false;
    m.until = tick + T(wait);
  }

  function aim(m, p) {
    const e = ps[m.target], act = p.act;
    if (m.fired) {                                           // follow the throw through, then get out of sight
      m.gain = 0.4;
      if (act === 'free' || act === 'roll' || act === 'recover') {
        const [a, b] = m.k.pause;
        endAim(m, p, lerp(a, b, m.R()) * lerp(0.9, 0.5, progress) * lerp(1.25, 0.85, skillOf(p)));
        if (m.R() < m.k.roam || (phase === 'whiteout' && m.R() < 0.6)) m.spot = null;
      }
      return;
    }
    if (!e || !e.alive || !p.ammo.length || tick - m.t0 > T(4.5)) {
      if (act === 'windup') { const n = pickTarget(m, p, true); if (n && p.ammo.length && tick - m.t0 < T(4)) { retarget(m, n); return; } cancel(m); }
      endAim(m, p, 0.2 + m.R() * 0.4); return;
    }
    m.gain = 0.24;
    if (m.lob) { lob(m, p, e); return; }
    m.btn |= BTN.fire;
    const off = dist2(p.x, p.z, m.fx, m.fz), wound = act === 'windup' && p.charge >= Math.min(1, m.want);
    if (off > 0.15 && off < 4) go(m, p, m.fx, m.fz);
    else if (!m.spot || m.spot.low < 0.5) sway(m, p, 1);
    // Behind something waist-high one winds up crouched; letting go stands us up by itself.
    m.crouch = !m.lob && off < 0.4 && !!m.spot && m.spot.high < 0.5 && dist2(p.x, p.z, m.spot.x, m.spot.z) < 0.6 && !wound;
    if (tick >= m.clearAt) {
      m.clearAt = tick + 5;
      m.clear = shotClear(m, p, e);
      if (act === 'windup' && p.charge > 0.5 && !pinned(e) && m.R() < 0.35) { const n = pickTarget(m, p, true); if (n && n !== e && pinned(n)) { retarget(m, n); return; } }
    }
    const soon = 7 * DT;
    if (tick >= m.solveAt) {
      m.solveAt = tick + (wound ? 6 : 12);
      if (!solve(m, p, e, soon)) { if (++m.fails > 2) { cancel(m); m.fails = 0; endAim(m, p, 0.3); m.spot = null; } return; }
      m.fails = 0;
    }
    if (!wound) return;
    const settled = Math.abs(wrap(m.wy - m.yaw)) < 0.03 && Math.abs(m.wp - m.pitch) < 0.03, speed = Math.sqrt(slowX[e.slot] ** 2 + slowZ[e.slot] ** 2);
    let fire = false;
    if (m.clear && visible(p, e)) fire = settled && (pinned(e) || speed < 1.4 || tick > m.until);
    else if (tick > m.until + T(0.35)) {                     // he is not coming out: his problem, or his wall's
      if (m.R() < 0.4 && !mateInWay(p, m.wy, 12)) fire = true;
      else { cancel(m); endAim(m, p, 0.3 + m.R() * 0.8); if (m.R() < 0.5) m.spot = null; return; }
    }
    if (fire) {
      solve(m, p, e, soon);
      if (!reaches(m, p, Math.min(1, p.charge + 0.022))) {   // something is in the way: wait for a better moment, then give it up
        m.blocked = (m.blocked || 0) + 1;
        if (m.blocked > 12 || tick > m.until + T(0.35)) { m.blocked = 0; cancel(m); endAim(m, p, 0.3 + m.R() * 0.5); m.spot = null; }
        return;
      }
      m.blocked = 0;
      m.btn &= ~BTN.fire; m.fired = true; m.gain = 0.4; m.crouch = false;
    }
  }
  // A high arc needs a soft throw, and a soft throw is a short wind-up: look up first, then swing, then let go on time.
  function lob(m, p, e) {
    if (p.act === 'windup') { if (p.charge + 0.024 < m.want) m.btn |= BTN.fire; else if (reaches(m, p, p.charge)) m.fired = true; else { cancel(m); endAim(m, p, 0.3); } return; }
    if (tick >= m.solveAt) {
      m.solveAt = tick + 10;
      if (!solve(m, p, e, 0.4)) { m.lob = false; if (++m.fails > 2) { m.fails = 0; endAim(m, p, 0.3); } return; }
    }
    if (p.act === 'free' && Math.abs(wrap(m.wy - m.yaw)) < 0.012 && Math.abs(m.wp - m.pitch) < 0.012) {
      if (reaches(m, p, m.want)) m.btn |= BTN.fire;
      else { endAim(m, p, 0.2 + m.R() * 0.4); if (m.R() < 0.4) m.spot = null; }      // our own cover is too tall for this arc: something else
    }
  }
  function retarget(m, e) {
    if (crowd[m.target] > 0) crowd[m.target]--;
    m.target = e.slot; crowd[e.slot]++; m.solveAt = 0; m.clearAt = 0; m.lob = false; m.btn |= BTN.fire;
  }

  function mateInWay(p, yaw, reach) {
    const ux = Math.sin(yaw), uz = Math.cos(yaw);
    for (const o of ps) {
      if (o === p || o.team !== p.team || !o.alive) continue;
      const dx = o.x - p.x, dz = o.z - p.z, a = dx * ux + dz * uz;
      if (a > 0.3 && a < reach && Math.abs(dx * uz - dz * ux) < 0.42 + a * 0.012 && bodyHeight(o) > 1.2) return true;
    }
    return false;
  }
  // 0: no, 1: the body, 2: only the head
  function shotClear(m, p, e) {
    if (!visible(p, e)) return 0;
    const yaw = Math.atan2(e.x - p.x, e.z - p.z), ux = Math.sin(yaw), uz = Math.cos(yaw), s = p.view === 2 ? -1 : 1;
    const hx = p.x + ux * THROW.handFwd - uz * THROW.handSide * s, hz = p.z + uz * THROW.handFwd + ux * THROW.handSide * s, hy = p.y + THROW.handY, h = bodyHeight(e);
    if (mateInWay(p, yaw, dist2(p.x, p.z, e.x, e.z))) return 0;
    if (!world.sweep(hx, hy, hz, e.x, e.y + h * 0.62, e.z, 0.07)) return 1;
    return world.sweep(hx, hy, hz, e.x, e.y + h - 0.16, e.z, 0.07) ? 0 : 2;
  }

  // In the blizzard the brave go and get them: round the flank, and throw at whatever comes out of the white.
  function hunt(m, p) {
    const e = ps[m.target], k = e && known[p.team][e.slot];
    if (!e || !e.alive || !p.ammo.length || tick - m.t0 > T(5) || tick - k.tick > T(7)) { leaveHunt(m, tick - m.t0 > T(5)); return; }
    const d = dist2(p.x, p.z, k.x, k.z), ux = (k.x - p.x) / (d || 1), uz = (k.z - p.z) / (d || 1), wide = d > 8 ? 5 * m.flank : d > 5 ? 2 * m.flank : 0;
    const hw = level.size.w / 2 - 0.8, hl = level.size.l / 2 - 0.8;
    if (d < 1.2 && !visible(p, e)) { k.tick = -9999; leaveHunt(m, true); return; }     // gone
    go(m, p, clamp(k.x - uz * wide, -hw, hw), clamp(k.z + ux * wide, -hl, hl));
    m.sprint = d > 9 && !visible(p, e);
    if ((tick + p.slot) % 8 === 0 && p.act === 'free') {
      const n = pickTarget(m, p, true);
      if (n && dist2(p.x, p.z, n.x, n.z) < 13 && shotClear(m, p, n)) { leaveHunt(m, false); m.fx = p.x; m.fz = p.z; m.left = false; startAim(m, p, n, false); m.until = tick + T(0.4); }
    }
  }
  function leaveHunt(m, tired) { if (m.target >= 0 && crowd[m.target] > 0) crowd[m.target]--; m.target = -1; m.mode = 'go'; if (tired) m.spot = null; }

  function attack(m, p) {
    const e = pickTarget(m, p, false);
    if (e && phase === 'whiteout' && m.R() < 0.08 + m.k.open * 0.4 + progress * 0.7) { m.mode = 'hunt'; m.target = e.slot; crowd[e.slot]++; m.t0 = tick; m.flank = m.R() < 0.5 ? 1 : -1; m.path = null; return; }
    if (!e) {                                                // nobody about: move up, or have a look round
      if (phase === 'whiteout' || m.R() < 0.35) m.spot = null;
      m.until = tick + T(0.3 + m.R() * 0.7);
      return;
    }
    const k = known[p.team][e.slot], d = dist2(p.x, p.z, k.x, k.z), eye = visible(p, e);
    const slow = !eye || Math.abs(slowX[e.slot]) + Math.abs(slowZ[e.slot]) < 1;
    if (d > 8 && d < 27 && slow && m.R() < m.k.lob) { m.fx = p.x; m.fz = p.z; m.left = false; startAim(m, p, e, true); return; }
    if (!pickStand(m, p, k.x, k.y + 1.4, k.z)) {
      if (++m.fails > 1) { m.fails = 0; m.spot = null; }
      else if (d > 8 && d < 27 && m.R() < 0.25) { m.fx = p.x; m.fz = p.z; m.left = false; startAim(m, p, e, true); return; }
      m.until = tick + T(0.25 + m.R() * 0.5);
      return;
    }
    m.fails = 0;
    if (dist2(p.x, p.z, m.fx, m.fz) > 1.2) { m.mode = 'peek'; m.target = e.slot; m.t0 = tick; crowd[e.slot]++; } else startAim(m, p, e, false);
  }

  const packTime = (m, p) => {                               // how hard the next ball gets: by range, nerves and time
    const e = nearestKnown(p, T(6)), d = e ? dist2(p.x, p.z, known[p.team][e.slot].x, known[p.team][e.slot].z) : 18, R = m.R;
    const hurry = !p.ammo.length && isLive(phase);
    if (d < 9 ? R() < 0.45 + m.k.quick : R() < m.k.quick * (hurry ? 0.8 : 0.35)) return PACK.powder + 0.04 + R() * 0.15;
    if (d > 13 && !(hurry && R() < 0.6) && R() < m.k.ice) return PACK.ice + 0.02;
    return PACK.packed + 0.02 + R() * 0.22;
  };

  function hide(m, p) {
    const c = m.spot;
    if (!c) { m.mode = 'go'; return; }
    const off = dist2(p.x, p.z, c.x, c.z), covered = c.low > 0.5;
    if (off > 0.25 && p.act !== 'pack') goHome(m, p, c);
    if (!m.spot) { m.mode = 'go'; return; }
    if (off > 2.5) { m.mode = 'go'; return; }
    m.crouch = covered && c.high < 0.6 && off < 0.5;
    if (!covered && p.act !== 'pack') sway(m, p);
    // An enemy who can see us here, crouched as we are, makes this no place to stay.
    if (tick % 20 === p.slot && covered && off < 0.5) {
      const e = nearestKnown(p, 30);
      if (e && visible(p, e) && !world.ray(e.x, e.y + 1.6, e.z, p.x, p.y + 0.6, p.z)) { if (m.R() < 0.35) m.spot = null; else m.until = Math.min(m.until, tick); }
    }
    const want = phase === 'whiteout' ? Math.min(2, m.k.stock) : m.k.stock;
    if (p.act === 'pack') {
      if (p.actT < m.packTo && p.ammo.length < PACK.carry) m.btn |= BTN.pack;
      return;
    }
    if (off < 0.6 && (!p.ammo.length || (p.ammo.length < want && tick < m.until - T(0.5) && covered))) {
      m.packTo = packTime(m, p); m.btn |= BTN.pack;
      return;
    }
    if (m.party && tick > m.party) { m.party = 0; if (covered && p.act === 'free') { m.btn |= m.R() < 0.6 ? BTN.e2 : BTN.e3; m.idle = tick + T(1.1); } }
    if (tick < m.idle) { m.wx = m.wz = 0; m.crouch = false; return; }
    if (tick >= m.until && p.act === 'free') attack(m, p);
  }

  function fight(m, p) {
    if (!m.spot) {
      m.spot = pickSpot(m, p); m.path = null;
      if (m.mode === 'hide') m.mode = 'go';
    } else if (m.spot.wall && !sim.state.walls.some(w => w.id === m.spot.wall)) { m.spot = null; return; }
    switch (m.mode) {
      case 'aim': aim(m, p); return;
      case 'hunt': hunt(m, p); return;
      case 'peek': {
        const e = ps[m.target], left = go(m, p, m.fx, m.fz);
        if (left < 0.9 || tick - m.t0 > T(1.5)) { if (crowd[m.target] > 0) crowd[m.target]--; if (e && e.alive && p.ammo.length && left < 1.5) startAim(m, p, e, false); else endAim(m, p, 0.2); }
        break;
      }
      case 'go': {
        const left = goHome(m, p, m.spot);
        m.sprint = left > 5 || (left > 2.5 && phase === 'whiteout' && m.k.open > 0.3);
        if (!m.spot) return;
        if (left < 0.4) { m.jam = 0; m.mode = 'hide'; m.until = tick + T(lerp(0.15, 0.9, m.R()) * (phase === 'whiteout' ? 0.5 : 1)); m.path = null; }
        else if (p.ammo.length && p.act === 'free' && tick % 24 === p.slot && left > 1.5) {      // a snapshot on the run, if he is asking for it
          const e = pickTarget(m, p, true);
          if (e) {
            const near = dist2(p.x, p.z, e.x, e.z);
            if ((near < 11 || pinned(e)) && m.R() < m.k.open * 0.5 + (near < 8 ? 0.5 : 0)) { m.fx = p.x; m.fz = p.z; m.left = false; if (shotClear(m, p, e)) startAim(m, p, e, false); }
          }
        }
        break;
      }
      default: hide(m, p);
    }
  }

  // ------------------------------------------------------------------------------------------- before and after

  function prep(m, p) {
    const left = (sim.state.phaseEnd - tick) / TICK;
    if (tick < m.begin) { idle(m, p); return; }
    if (!m.spot) {
      if (p.builds > 0 && !m.site && !m.tried && left > 9 && m.R() < m.k.wall) m.site = pickSite(m, p);
      m.tried = m.tried || 1;
      m.spot = m.site ? { x: m.site.x, z: m.site.z, ax: m.site.x, az: m.site.z, y: world.ground(m.site.x, m.site.z), low: 0.7, high: 0 } : pickSpot(m, p);
    }
    if (m.site && p.builds > 0) {
      const off = go(m, p, m.site.x, m.site.z);
      m.sprint = off > 5;
      if (off < 0.35 || p.act === 'build') {
        m.wx = m.wz = 0; m.wy = m.site.yaw; m.wp = -0.12; m.gain = 0.2; m.path = null;
        if (Math.abs(wrap(m.yaw - m.site.yaw)) < 0.06) {
          if (p.act === 'build') { m.btn |= BTN.build; m.idle = tick; }
          else if (wallSpot(p, world).ok) m.btn |= BTN.build;
          else if (++m.tried > 40) { m.site = null; m.spot = null; m.tried = 1; }       // no room after all
        }
        return;
      }
      if (left < 3.5) { m.site = null; m.spot = null; }
      return;
    }
    if (m.site) {                                            // it stands: get in behind it
      m.site = null; list.length = 0; wallSpots(p, list);
      const own = sim.state.walls.find(w => w.slot === p.slot);
      m.spot = (own && list.find(c => c.wall === own.id)) || pickSpot(m, p);
    }
    const c = m.spot, off = goHome(m, p, c);
    if (!m.spot) return;
    m.sprint = off > 5;
    if (off > 0.4 && p.act !== 'pack') return;
    m.wx = m.wz = 0;
    if (p.act === 'pack') { if (p.actT < m.packTo) m.btn |= BTN.pack; return; }
    if (p.ammo.length < PACK.carry && (left > 1.5 || !p.ammo.length)) {
      if (tick >= m.idle) { m.packTo = left > 5 && m.R() < m.k.ice + 0.1 ? PACK.ice + 0.02 : PACK.packed + 0.02 + m.R() * 0.25; m.btn |= BTN.pack; m.idle = tick + T(m.packTo + 0.1 + m.R() * 0.4); }
      return;
    }
    if (left < 2.2) { m.crouch = c.high < 0.6; m.mode = 'hide'; m.until = sim.state.phaseEnd + T(0.2 + m.R() * lerp(2, 0.6, m.k.open)); return; }
    idle(m, p);
  }

  // Nothing to do: look about, wave, show off. Emotes only play while one stands still.
  function idle(m, p) {
    if (tick < m.idle) return;
    const r = m.R();
    if (r < m.k.emote * 0.5) { m.btn |= [BTN.e1, BTN.e2, BTN.e3][Math.floor(m.R() * 3)]; m.idle = tick + T(3 + m.R() * 2); } else if (r < 0.12 && m.k.roll > 0.7 && live === false && p.cool === 0 && phase === 'warmup') { m.btn |= BTN.roll; m.idle = tick + T(1.5); } else m.idle = tick + T(0.5 + m.R() * 1.4);
  }

  function warm(m, p) {                                      // a bit of milling about
    if (tick < m.idle) { if (m.path) go(m, p, m.gx, m.gz, 0.45); return; }
    const r = m.R();
    m.path = null;
    if (r < 0.3) { m.btn |= r < 0.17 ? BTN.e1 : BTN.e3; m.idle = tick + T(2.6); } else {
      const x = clamp(p.x + (m.R() - 0.5) * 3, -15.5, 15.5), z = clamp(p.z + (m.R() - 0.5) * 2.4, -23.8, 23.8);
      if (r < 0.75 && walk.clear(p.x, p.z, x, z)) { m.path = [x, z]; m.gx = x; m.gz = z; m.pathAt = tick; }
      m.idle = tick + T(0.7 + m.R() * 1.3);
    }
    m.glance = (m.R() - 0.5) * 2.4;
  }

  function after(m, p) {                                     // the round is decided
    if (tick < m.idle) return;
    if (!m.party) { m.party = 1; m.idle = tick + T(0.2 + m.R() * 1.1); return; }
    const mine = sim.state.score[p.team] >= sim.state.score[1 - p.team], r = m.R();
    if (r < (mine ? 0.85 : 0.25)) { m.btn |= mine ? (r < 0.5 ? BTN.e3 : r < 0.66 ? BTN.e4 : r < 0.76 ? BTN.e2 : BTN.e1) : BTN.e1; m.idle = tick + T(5.4); } else m.idle = tick + T(1 + m.R() * 2);
  }

  // ----------------------------------------------------------------------------------------------------- where to look

  function gaze(m, p) {
    const s = sideOf(p), moving = Math.abs(m.wx) + Math.abs(m.wz) > 0.3;
    m.gain = 0.13;
    let x = NaN, z = 0, y = 1.2;
    if (m.sprint && moving) { x = p.x + m.wx * 5; z = p.z + m.wz * 5; y = 1.5; m.gain = 0.16; } else {
      if (live) {
        const e = m.target >= 0 && ps[m.target].alive && age(p, m.target) < T(5) ? ps[m.target] : nearestKnown(p, T(4));
        if (e) { const k = known[p.team][e.slot]; x = k.x; z = k.z; y = k.y - world.ground(p.x, p.z) + 1.3; }
      }
      if (x !== x) {
        if (tick >= m.glanceAt) { m.glanceAt = tick + T(0.8 + m.R() * 2.2); m.glance = (m.R() - 0.5) * 1.6; }
        const base = phase === 'whiteout' && moving ? Math.atan2(m.wx, m.wz) : s < 0 ? 0 : PI, a = base + m.glance;
        m.wy = a; m.wp = -0.03;
        return;
      }
    }
    m.gaze += DT;
    m.wy = Math.atan2(x - p.x, z - p.z) + Math.sin(m.gaze * 1.3) * 0.03 + Math.sin(m.gaze * 0.47) * 0.05;
    m.wp = clamp(Math.atan2(y - EYE, dist2(p.x, p.z, x, z)), -0.5, 0.5);
  }

  // ----------------------------------------------------------------------------------------------------------- one tick

  function act(m, p) {
    m.wx = m.wz = 0; m.btn = 0; m.sprint = false; m.crouch = false;
    if (!p.alive) {                                          // on the bench: heckle now and then
      if (m.mode !== 'out') { if (m.target >= 0 && crowd[m.target] > 0 && (m.mode === 'aim' || m.mode === 'peek' || m.mode === 'hunt')) crowd[m.target]--; m.mode = 'out'; m.target = -1; m.idle = tick + T(4 + m.R() * 8); }
      if (tick >= m.idle) { m.btn = m.R() < 0.5 ? BTN.e1 : BTN.e3; m.idle = tick + T(6 + m.R() * 14); }
      send(m, p); return;
    }
    if (m.mode === 'out') m.mode = 'go';
    if (live) {
      if ((tick + p.slot) % 4 === 0) notice(m, p);
      for (const [id, at] of m.seen) {
        if (at === tick) { const rec = balls.find(b => b.id === id); if (rec) react(m, p, rec); }
      }
      if (p.hits > m.hits) { m.hits = p.hits; if (m.R() < m.k.emote) m.party = tick + T(0.5); }
      if (tick < m.dodge) {
        if (m.target >= 0 && (m.mode === 'aim' || m.mode === 'peek' || m.mode === 'hunt') && !(m.btn & BTN.cancel) && p.act !== 'windup') endAim(m, p, 0.3);
        m.wx = m.dox; m.wz = m.doz; m.crouch = m.dodgeLow;
        if (m.dodgeRoll && p.act !== 'roll') m.btn |= BTN.roll;
        if (p.act === 'roll') m.dodge = Math.min(m.dodge, tick + 2);
        m.path = null;
      } else { if (m.mode !== 'aim') gaze(m, p); fight(m, p); }
    } else {
      gaze(m, p);
      if (phase === 'prep') prep(m, p); else if (phase === 'warmup') warm(m, p); else after(m, p);
    }
    if (m.moved && Math.abs(m.wx) + Math.abs(m.wz) < 0.2) m.moved = 0;
    send(m, p);
  }

  function send(m, p) {
    let wx = m.wx, wz = m.wz;
    if (p.alive && (wx || wz)) {
      for (const o of ps) {                                  // do not walk through each other
        if (o === p || o.team !== p.team || !o.alive) continue;
        const dx = p.x - o.x, dz = p.z - o.z;
        if (dx > 0.8 || dx < -0.8 || dz > 0.8 || dz < -0.8) continue;
        const d = Math.sqrt(dx * dx + dz * dz) || 0.01, f = (0.8 - d) * 0.9;
        if (f > 0) { wx += dx / d * f; wz += dz / d * f; }
      }
      if (level.surface(p.x, p.z) === 'ice') {               // lean against the slide
        wx += (wx - p.vx / MOVE.run) * 0.9; wz += (wz - p.vz / MOVE.run) * 0.9;
      }
    } else if (p.alive && p.act === 'free' && level.surface(p.x, p.z) === 'ice' && Math.abs(p.vx) + Math.abs(p.vz) > 0.4) { wx = -p.vx * 0.2; wz = -p.vz * 0.2; }
    // Turn like a wrist does: quickly at first, then settling.
    const most = 0.17;
    m.yaw = wrap(m.yaw + clamp(wrap(m.wy - m.yaw) * m.gain, -most, most));
    m.pitch = clamp(m.pitch + clamp((m.wp - m.pitch) * m.gain, -most, most), -1.3, 1.3);
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), len = Math.sqrt(wx * wx + wz * wz);
    if (len > 1) { wx /= len; wz /= len; }
    let btn = m.btn;
    if (m.crouch) btn |= BTN.crouch;
    if (m.sprint && p.stamina > 0.3) btn |= BTN.sprint;
    if (m.left && (m.mode === 'aim' || m.mode === 'peek')) btn |= BTN.left;
    sim.setInput(p.slot, { seq: ++m.seq, mx: -wx * fz + wz * fx, mz: wx * fx + wz * fz, yaw: m.yaw, pitch: m.pitch, btn });
  }

  function newGround() {
    world = sim.world; level = sim.level;
    map = maps.get(level.id);
    if (!map || map.level !== level) { map = bare(() => makeMap(level, world)); map.level = level; maps.set(level.id, map); }
    walk = makeWalker(map); wallKey = 'none';
  }
  function bare(f) {                                         // look at the place without anybody's snow walls
    world.setWalls([]);
    const r = f();
    world.setWalls(sim.state.walls);
    return r;
  }

  function think() {
    const s = sim.state;
    tick = s.tick; ps = s.players; searches = 0;
    if (sim.world !== world) newGround();
    if (!map.ready) bare(() => map.work(s.phase === 'warmup' && s.phaseEnd - tick > 5 ? 5 : 1e9));
    let key = '';
    for (const w of s.walls) key += w.id + ',';
    if (key !== wallKey) { wallKey = key; walk.refresh(world, s.walls); for (const m of minds) if (m && m.spot && !m.spot.wall && !m.site && !stands(m.spot)) m.spot = null; }
    if (s.matchNo !== matchNo) { matchNo = s.matchNo; deal(); }
    if (s.phase !== phase) {
      const old = phase;
      phase = s.phase; live = isLive(phase); shut = phase !== 'whiteout' && phase !== 'roundEnd' && phase !== 'matchEnd';
      for (const p of ps) if (p.bot && !minds[p.slot]) minds[p.slot] = newMind(p);
      if (phase === 'prep' || phase === 'warmup' || old === '') { newRound(); for (const p of ps) { fell[p.slot] = 1; hitsAt[p.slot] = p.hits; } }
      if (!live) { for (const m of minds) if (m) { m.idle = 0; m.party = 0; m.dodge = 0; if (phase !== 'prep') { m.mode = 'go'; m.target = -1; } } crowd.fill(0); }
      if (live && (old === 'fight')) for (const m of minds) if (m && m.mode === 'hide') m.spot = null;       // the line is open
      if (phase === 'roundEnd' || phase === 'matchEnd') settle();
    }
    progress = live ? clamp(1 - (s.phaseEnd - tick) / T(MATCH[phase]), 0, 1) : 0;

    for (const p of ps) {
      const i = p.slot;
      slowX[i] += (p.vx - slowX[i]) * 0.13; slowZ[i] += (p.vz - slowZ[i]) * 0.13;
      if (!p.bot) { minds[i] = null; continue; }
      if (!minds[i]) minds[i] = newMind(p);
      if (live && p.alive && (tick + i) % 6 === 0) look(p);
    }
    if (live) {
      let up = 0;
      for (const p of ps) if (p.alive) up++;
      for (const p of ps) if (!p.alive && fell[p.slot] === 1) fell[p.slot] = (15 - up) / 16;
      for (const b of s.balls) if (b.id > lastBall) { watchBall(b); }
      for (const b of s.balls) if (b.id > lastBall) lastBall = b.id;
      for (let i = balls.length - 1; i >= 0; i--) if (tick - balls[i].t0 > balls[i].n * 2 + 10) { for (const m of minds) if (m) m.seen.delete(balls[i].id); balls.splice(i, 1); }
      // The storm hides everybody, but boots are loud: now and then a team hears roughly where somebody is.
      if (phase === 'whiteout' && tick % T(4) === 0) {
        const R = rng(hash(S, tick, 55));
        for (const e of ps) { const k = known[1 - e.team][e.slot]; if (e.alive && tick - k.tick > T(3)) { k.tick = tick - T(1.5); k.x = clamp(e.x + (R() - 0.5) * 8, -16, 16); k.z = clamp(e.z + (R() - 0.5) * 8, -24, 24); k.y = world.ground(k.x, k.z); } }
      }
    }
    for (const p of ps) if (p.bot) act(minds[p.slot], p);
  }

  // People who keep being the first one out meet slightly sleepier neighbours, and the other way round.
  function settle() {
    for (let t = 0; t < 2; t++) {
      let n = 0, sum = 0;
      for (const p of ps) if (!p.bot && p.team !== t) { n++; sum += 0.5 * (p.alive ? 1 : fell[p.slot]) + 0.5 * Math.min(1, (p.hits - hitsAt[p.slot]) / 2); }
      ease[t] = n ? clamp(ease[t] + clamp((sum / n - 0.42) * 0.28, -0.1, 0.07), -0.3, 0.25) : 0;
    }
  }

  return { think, stats, ease, minds, kinds };
}
