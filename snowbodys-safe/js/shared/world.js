// Collision: players slide around cover, balls and sight lines are swept against it. No three.js, no DOM.
//
// Rotated boxes and upright cylinders sit in a 2 m grid; the ground is sampled once into a height field.
// Box rotation is three.js rotation.y: a box's own +Z ends up pointing along (sin ry, 0, cos ry), like a player's yaw.
import { WALL } from './tune.js';

const STEP = 0.45;                 // highest ledge you walk up without noticing
const RISE = 0.12, FALL = 0.11;    // most the feet go up or down in one call (one tick), so steps do not pop
const CELL = 2, PAD = 0.65;        // colliders are filed with this margin, so a body up to PAD wide needs one cell only
const HSTEP = 0.25, HMARGIN = 10;  // height field spacing, and how far past the arena it reaches
const SKIN = 1e-5;

// sin and cos from plain arithmetic, so a turned box is the same box on every machine
function sinTaylor(x) {
  const x2 = x * x;
  let s = 1;
  for (let n = 20; n >= 2; n -= 2) s = 1 - s * x2 / (n * (n + 1));
  return s * x;
}
const HALF_PI = 1.5707963267948966;
export function dsin(a) {
  const k = Math.round(a / HALF_PI), r = a - k * HALF_PI, m = ((k % 4) + 4) % 4;
  if (m === 0) return sinTaylor(r);
  if (m === 2) return -sinTaylor(r);
  const h = sinTaylor(r / 2), c = 1 - 2 * h * h;
  return m === 1 ? c : -c;
}
export const dcos = (a) => dsin(a + HALF_PI);

const num = (v, d) => (Number.isFinite(v) ? v : d);

function makeBox(id, kind, x, z, y0, y1, hx, hz, ry) {
  const c = dcos(ry), s = dsin(ry), ac = Math.abs(c), as = Math.abs(s);
  return { id, kind, cyl: false, x, z, y0, y1, hx, hz, c, s, r: 0, ex: hx * ac + hz * as, ez: hx * as + hz * ac, seen: 0 };
}
const makeCyl = (id, kind, x, z, y0, y1, r) =>
  ({ id, kind, cyl: true, x, z, y0, y1, hx: r, hz: r, c: 1, s: 0, r, ex: r, ez: r, seen: 0 });

export function makeWorld(level, walls) {
  // ---------------------------------------------------------------- ground
  const halfW = level.size.w / 2, halfL = level.size.l / 2;
  const gx0 = -halfW - HMARGIN, gz0 = -halfL - HMARGIN;
  const gnx = Math.ceil((level.size.w + 2 * HMARGIN) / HSTEP), gnz = Math.ceil((level.size.l + 2 * HMARGIN) / HSTEP);
  const H = new Float64Array((gnx + 1) * (gnz + 1));
  let topGround = -Infinity;
  for (let j = 0, k = 0; j <= gnz; j++) {
    for (let i = 0; i <= gnx; i++, k++) {
      const y = num(level.height ? level.height(gx0 + i * HSTEP, gz0 + j * HSTEP) : 0, 0);
      H[k] = Math.round(y * 65536) / 65536;                // hides last-digit differences between browsers
      if (H[k] > topGround) topGround = H[k];
    }
  }
  let gY = 0, gDx = 0, gDz = 0;                            // answer of terrain(): height and slope
  function terrain(x, z) {
    let u = (x - gx0) / HSTEP, v = (z - gz0) / HSTEP;
    u = u > 0 ? (u < gnx - 1e-9 ? u : gnx - 1e-9) : 0;
    v = v > 0 ? (v < gnz - 1e-9 ? v : gnz - 1e-9) : 0;
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, k = i + j * (gnx + 1);
    const a = H[k], b = H[k + 1], c = H[k + gnx + 1], d = H[k + gnx + 2];
    const lo = a + (b - a) * fu, hi = c + (d - c) * fu;
    gY = lo + (hi - lo) * fv;
    gDx = ((b - a) * (1 - fv) + (d - c) * fv) / HSTEP;
    gDz = (hi - lo) / HSTEP;
    return gY;
  }
  // Distance from a sphere's surface to the ground, near enough for gentle slopes
  const clearance = (x, y, z, r) => { const g = terrain(x, z); return (y - g) / Math.sqrt(1 + gDx * gDx + gDz * gDz) - r; };

  // ---------------------------------------------------------------- fixed cover, filed by cell
  const solids = [];
  for (const c of level.colliders || []) {
    if (c.t === 'cyl') solids.push(makeCyl(c.id, 'prop', c.x, c.z, num(c.y, 0), num(c.y, 0) + c.h, c.r));
    else solids.push(makeBox(c.id, 'prop', c.x, c.z, c.y - c.hy, c.y + c.hy, c.hx, c.hz, num(c.ry, 0)));
  }
  let bx0 = 0, bz0 = 0, bx1 = 1, bz1 = 1;
  for (const o of solids) {
    bx0 = Math.min(bx0, o.x - o.ex - PAD); bx1 = Math.max(bx1, o.x + o.ex + PAD);
    bz0 = Math.min(bz0, o.z - o.ez - PAD); bz1 = Math.max(bz1, o.z + o.ez + PAD);
  }
  const cnx = Math.floor((bx1 - bx0) / CELL) + 1, cnz = Math.floor((bz1 - bz0) / CELL) + 1;
  const cells = Array.from({ length: cnx * cnz }, () => []);
  const NONE = [];
  for (const o of solids) {
    const i0 = Math.floor((o.x - o.ex - PAD - bx0) / CELL), i1 = Math.floor((o.x + o.ex + PAD - bx0) / CELL);
    const j0 = Math.floor((o.z - o.ez - PAD - bz0) / CELL), j1 = Math.floor((o.z + o.ez + PAD - bz0) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[i + j * cnx].push(o);
  }
  const cellAt = (i, j) => (i >= 0 && j >= 0 && i < cnx && j < cnz ? cells[i + j * cnx] : NONE);
  const near = (x, z) => cellAt(Math.floor((x - bx0) / CELL), Math.floor((z - bz0) / CELL));

  // ---------------------------------------------------------------- snow walls built by players
  let built = [];
  // A wall is { id, x, z, y: its foot, ry or yaw: the way it faces, hp }; sizes come from tune.js unless it brings its own.
  function setWalls(list) {
    built = [];
    for (const w of list || []) {
      if (!w || w.hp <= 0) continue;
      const y = num(w.y, terrain(w.x, w.z));
      built.push(makeBox(w.id, 'wall', w.x, w.z, y - 0.3, y + num(w.height, WALL.height),
        num(w.width, WALL.width) / 2, num(w.thick, WALL.thick) / 2, num(w.ry, num(w.yaw, 0))));
    }
  }
  setWalls(walls);

  // ---------------------------------------------------------------- bodies
  let pen = 0, pnx = 0, pnz = 0;                           // answer of overlap(): depth and the way out

  // How deep a disc reaches into a solid's footprint (negative: clear)
  function overlap(o, x, z, r) {
    const dx = x - o.x, dz = z - o.z;
    if (dx > o.ex + r || dx < -o.ex - r || dz > o.ez + r || dz < -o.ez - r) return -1;
    if (o.cyl) {
      const d = Math.sqrt(dx * dx + dz * dz);
      pen = o.r + r - d;
      if (d > 1e-9) { pnx = dx / d; pnz = dz / d; } else { pnx = 1; pnz = 0; }
      return pen;
    }
    const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
    const qx = lx > o.hx ? o.hx : lx < -o.hx ? -o.hx : lx, qz = lz > o.hz ? o.hz : lz < -o.hz ? -o.hz : lz;
    let nx = lx - qx, nz = lz - qz;
    const d2 = nx * nx + nz * nz;
    if (d2 > 1e-18) {
      const d = Math.sqrt(d2);
      pen = r - d; nx /= d; nz /= d;
    } else {                                               // centre inside: leave by the nearest side
      const fx = o.hx - Math.abs(lx), fz = o.hz - Math.abs(lz);
      if (fx < fz) { pen = r + fx; nx = lx < 0 ? -1 : 1; nz = 0; } else { pen = r + fz; nx = 0; nz = lz < 0 ? -1 : 1; }
    }
    pnx = nx * o.c + nz * o.s; pnz = -nx * o.s + nz * o.c;
    return pen;
  }

  let worst = 0, wnx = 0, wnz = 0;
  function deepestIn(list, x, z, r, feet, head) {
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o.y1 <= feet + STEP + 1e-6 || o.y0 >= head) continue;        // low enough to step on, or overhead
      if (overlap(o, x, z, r) > worst) { worst = pen; wnx = pnx; wnz = pnz; }
    }
  }
  function deepest(x, z, r, feet, head) {
    worst = 0;
    deepestIn(near(x, z), x, z, r, feet, head);
    deepestIn(built, x, z, r, feet, head);
    return worst;
  }

  let sup = 0;
  function supportIn(list, x, z, r, feet) {
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o.y1 > sup && o.y1 <= feet + STEP + 1e-6 && overlap(o, x, z, r) > 0) sup = o.y1;
    }
  }
  // The highest thing the feet could stand on here
  function support(x, z, r, feet) {
    sup = terrain(x, z);
    supportIn(near(x, z), x, z, r, feet);
    supportIn(built, x, z, r, feet);
    return sup;
  }

  // Slides a standing cylinder. Call once a tick, also with dx = dz = 0: the feet settle over a few calls.
  function move(p, r, h, dx, dz) {
    if (!Number.isFinite(p.y)) p.y = terrain(p.x, p.z);
    if (!Number.isFinite(dx) || !Number.isFinite(dz)) dx = dz = 0;
    const limX = Math.max(0, halfW - r), limZ = Math.max(0, halfL - r);
    const n = Math.max(1, Math.min(64, Math.ceil(Math.sqrt(dx * dx + dz * dz) / (r * 0.5))));
    const sx = dx / n, sz = dz / n, head = p.y + h - 0.02;
    let x = p.x, z = p.z;
    for (let k = 0; k < n; k++) {
      const ox = x, oz = z;
      x += sx; z += sz;
      let left = 0;
      for (let it = 0; it < 40; it++) {
        if (x > limX) x = limX; else if (x < -limX) x = -limX;
        if (z > limZ) z = limZ; else if (z < -limZ) z = -limZ;
        left = deepest(x, z, r, p.y, head);
        if (left <= SKIN) break;
        x += wnx * (left + SKIN); z += wnz * (left + SKIN);
        left = 1;
      }
      // Wedged between two things, or pushed back further than it came: stay where it was fine, rather than shiver
      const lost = (x - ox) * sx + (z - oz) * sz < -1e-9;
      if ((lost || (left > SKIN && deepest(x, z, r, p.y, head) > SKIN)) && (sx !== 0 || sz !== 0)
        && deepest(ox, oz, r, p.y, head) <= 2 * SKIN) {
        x = ox; z = oz;
        break;
      }
    }
    p.x = x > limX ? limX : x < -limX ? -limX : x;
    p.z = z > limZ ? limZ : z < -limZ ? -limZ : z;
    const want = support(p.x, p.z, r * 0.7, p.y), dy = want - p.y;
    p.y = dy > STEP * 2 ? want : dy > RISE ? p.y + RISE : dy < -FALL ? p.y - FALL : want;
    return p;
  }

  // Would a standing cylinder fit here?
  const free = (x, y, z, r, h) => Math.abs(x) <= halfW - r && Math.abs(z) <= halfL - r && deepest(x, z, r, y, y + h - 0.02) <= 2 * SKIN;

  // ---------------------------------------------------------------- sweeps
  let hitT = 0, hnx = 0, hny = 0, hnz = 0;                 // nearest hit so far
  let hitO = null;

  // Signed distance from a point (in the solid's own frame, y up from its middle) to the solid; leaves the direction in sd*
  let sdx = 0, sdy = 0, sdz = 0;
  function distance(o, hy, x, y, z) {
    if (o.cyl) {
      const q = Math.sqrt(x * x + z * z), a = q - o.r, b = Math.abs(y) - hy, ux = q > 1e-9 ? x / q : 1, uz = q > 1e-9 ? z / q : 0;
      const sy = y < 0 ? -1 : 1;
      if (a > 0 && b > 0) { const d = Math.sqrt(a * a + b * b); sdx = ux * a / d; sdz = uz * a / d; sdy = sy * b / d; return d; }
      if (a > b) { sdx = ux; sdz = uz; sdy = 0; return a; }
      sdx = sdz = 0; sdy = sy; return b;
    }
    const ax = Math.abs(x) - o.hx, ay = Math.abs(y) - hy, az = Math.abs(z) - o.hz;
    const gx = x < 0 ? -1 : 1, gy = y < 0 ? -1 : 1, gz = z < 0 ? -1 : 1;
    if (ax <= 0 && ay <= 0 && az <= 0) {
      sdx = sdy = sdz = 0;
      if (ax >= ay && ax >= az) { sdx = gx; return ax; }
      if (ay >= az) { sdy = gy; return ay; }
      sdz = gz; return az;
    }
    const px = ax > 0 ? ax : 0, py = ay > 0 ? ay : 0, pz = az > 0 ? az : 0, d = Math.sqrt(px * px + py * py + pz * pz);
    sdx = gx * px / d; sdy = gy * py / d; sdz = gz * pz / d;
    return d;
  }

  // Sphere of radius r from (x0,y0,z0) along (dx,dy,dz), length len, against one solid. Exact on faces and sides; edges and
  // corners are walked up to by the distance to them, which can never step through.
  function sweepSolid(o, x0, y0, z0, dx, dy, dz, len, r) {
    const wx = x0 - o.x, wz = z0 - o.z;
    // quick reject on the ground plan
    const ex = o.ex + r, ez = o.ez + r;
    if ((wx > ex && wx + dx * hitT > ex) || (wx < -ex && wx + dx * hitT < -ex)) return;
    if ((wz > ez && wz + dz * hitT > ez) || (wz < -ez && wz + dz * hitT < -ez)) return;
    const hy = (o.y1 - o.y0) / 2, y = y0 - (o.y0 + o.y1) / 2;
    const x = wx * o.c - wz * o.s, z = wx * o.s + wz * o.c, ux = dx * o.c - dz * o.s, uz = dx * o.s + dz * o.c;
    let t0 = 0, t1 = hitT, axis = 0, sign = 0;             // the way through the shape grown by r

    const Y = hy + r;
    if (dy > 1e-12 || dy < -1e-12) {
      let a = (-Y - y) / dy, b = (Y - y) / dy;
      if (a > b) { const s = a; a = b; b = s; }
      if (a > t0) { t0 = a; axis = 2; sign = dy > 0 ? -1 : 1; }
      if (b < t1) t1 = b;
    } else if (y > Y || y < -Y) return;
    if (o.cyl) {
      const R = o.r + r, A = ux * ux + uz * uz, B = x * ux + z * uz, C = x * x + z * z - R * R;
      if (A > 1e-18) {
        const disc = B * B - A * C;
        if (disc < 0) return;
        const q = Math.sqrt(disc), a = (-B - q) / A, b = (-B + q) / A;
        if (a > t0) { t0 = a; axis = 1; }
        if (b < t1) t1 = b;
      } else if (C > 0) return;
    } else {
      const X = o.hx + r, Z = o.hz + r;
      if (ux > 1e-12 || ux < -1e-12) {
        let a = (-X - x) / ux, b = (X - x) / ux;
        if (a > b) { const s = a; a = b; b = s; }
        if (a > t0) { t0 = a; axis = 1; sign = ux > 0 ? -1 : 1; }
        if (b < t1) t1 = b;
      } else if (x > X || x < -X) return;
      if (uz > 1e-12 || uz < -1e-12) {
        let a = (-Z - z) / uz, b = (Z - z) / uz;
        if (a > b) { const s = a; a = b; b = s; }
        if (a > t0) { t0 = a; axis = 3; sign = uz > 0 ? -1 : 1; }
        if (b < t1) t1 = b;
      } else if (z > Z || z < -Z) return;
    }
    if (t0 > t1) return;

    let t = t0, d = distance(o, hy, x + ux * t, y + dy * t, z + uz * t) - r;
    if (axis === 0 && d < 0) {                             // starts inside; let it go only if it is just leaving the skin
      if (d > -0.02 && sdx * ux + sdy * dy + sdz * uz >= 0) return;
    } else {
      for (let i = 0; i < 80 && d > 1e-5; i++) {
        t += d / len;
        if (t > t1) return;
        d = distance(o, hy, x + ux * t, y + dy * t, z + uz * t) - r;
      }
      // only grazed it, or slides along or away from a surface it touches
      if (d > 1e-3 || sdx * ux + sdy * dy + sdz * uz >= 0) return;
    }
    if (t >= hitT && hitO) return;
    if (r === 0 && axis && t === t0) {                     // a ray has no size, so take the side it came in by
      if (axis === 2) { sdx = sdz = 0; sdy = sign; }
      else if (!o.cyl) { sdx = axis === 1 ? sign : 0; sdy = 0; sdz = axis === 3 ? sign : 0; }
    }
    hitT = t; hitO = o;
    hnx = sdx * o.c + sdz * o.s; hny = sdy; hnz = -sdx * o.s + sdz * o.c;
  }

  let stamp = 0;
  function sweep(x0, y0, z0, x1, y1, z1, r) {
    r = r > 0 ? r : 0;
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(len < 1e5)) return null;
    hitT = 1; hitO = null;
    let ground = false;

    if (len > 1e-9) {
      for (let i = 0; i < built.length; i++) sweepSolid(built[i], x0, y0, z0, dx, dy, dz, len, r);
      // Walk the cells under the path, nearest first
      stamp++;
      let i = Math.floor((x0 - bx0) / CELL), j = Math.floor((z0 - bz0) / CELL);
      const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
      const ti = dx !== 0 ? Math.abs(CELL / dx) : Infinity, tj = dz !== 0 ? Math.abs(CELL / dz) : Infinity;
      let ni = dx !== 0 ? (bx0 + (i + (dx > 0 ? 1 : 0)) * CELL - x0) / dx : Infinity;
      let nj = dz !== 0 ? (bz0 + (j + (dz > 0 ? 1 : 0)) * CELL - z0) / dz : Infinity;
      for (let guard = 0; guard < 4000; guard++) {
        const list = r <= PAD ? cellAt(i, j) : solids;
        for (let k = 0; k < list.length; k++) {
          const o = list[k];
          if (o.seen === stamp) continue;
          o.seen = stamp;
          sweepSolid(o, x0, y0, z0, dx, dy, dz, len, r);
        }
        const next = ni < nj ? ni : nj;
        if (next > hitT) break;
        if (ni < nj) { ni += ti; i += si; } else { nj += tj; j += sj; }
      }

      // The ground: step along, then home in on the crossing
      if ((y0 < y1 ? y0 : y0 + dy * hitT) - r * 1.2 <= topGround) {
        const n = Math.max(1, Math.ceil(len * hitT / 0.3));
        let a = 0;
        const start = clearance(x0, y0, z0, r);
        if (start < 0) {
          const s = Math.sqrt(1 + gDx * gDx + gDz * gDz);
          if (start < -0.02 || dy - gDx * dx - gDz * dz < 0) {
            hitT = 0; ground = true; hnx = -gDx / s; hny = 1 / s; hnz = -gDz / s;
          }
        }
        for (let k = 1; k <= n && !ground; k++) {
          const b = hitT * k / n;
          if (clearance(x0 + dx * b, y0 + dy * b, z0 + dz * b, r) < 0 && dy - gDx * dx - gDz * dz < 0) {
            let lo = a, hi = b;
            for (let it = 0; it < 18; it++) {
              const m = (lo + hi) / 2;
              if (clearance(x0 + dx * m, y0 + dy * m, z0 + dz * m, r) < 0) hi = m; else lo = m;
            }
            terrain(x0 + dx * lo, z0 + dz * lo);
            const s = Math.sqrt(1 + gDx * gDx + gDz * gDz);
            hitT = lo; ground = true; hnx = -gDx / s; hny = 1 / s; hnz = -gDz / s;
          }
          a = b;
        }
      }
    }
    if (ground) return { t: hitT, nx: hnx, ny: hny, nz: hnz, kind: 'ground', id: null };
    if (hitO) return { t: hitT, nx: hnx, ny: hny, nz: hnz, kind: hitO.kind, id: hitO.id };
    return null;
  }

  return {
    level,
    ground: terrain,
    surface: (x, z) => (level.surface ? level.surface(x, z) : 'snow'),
    move, sweep, free, setWalls,
    ray: (x0, y0, z0, x1, y1, z1) => sweep(x0, y0, z0, x1, y1, z1, 0),
  };
}
