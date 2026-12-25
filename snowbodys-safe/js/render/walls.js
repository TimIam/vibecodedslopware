// Snow walls people build, and the curtain on the centre line (vfx-line.js).
//
//   const walls = createWalls(engine, level, app)
//   walls.set(session.walls)   every frame, the live list    walls.event(e)   wants splat, wallHit, wallDown
//   walls.update(dt, app)      after vfx.update              walls.nearest(x, z) -> id of the wall there, or -1
//
// A wall is packed blocks laid like bricks round a core: they go up one by one while somebody builds, get knocked out where they are hit, and
// tumble down at the end. The core keeps it closed, because the wall stops balls over its whole face until it falls. All walls together are one
// instanced mesh; its numbers are only written while something moves.
import * as THREE from 'three';
import { WALL } from '../shared/tune.js';
import { wallSpot } from '../shared/sim.js';
import { snowMaterial, noise3, rnd, span, clamp, smooth } from './vfx-core.js';
import { createLine } from './vfx-line.js';

const ROWS = 4, PARTS = 35, REGIONS = 26, W = WALL.width, H = WALL.height, T = WALL.thick;
// kind 0 block, 1 core, 2 heap on top, 3 drift at the foot. at: when it appears, 0..1 of the building time
const PLAN = (() => {
  const out = [], h = H / ROWS; let n = 0;
  for (let r = 0; r < ROWS; r++) {
    const ws = r % 2 ? [.5, 1, 1, 1, 1, .5] : [1, 1, 1, 1, 1], u = W / 5; let x = -W / 2;
    for (const k of ws) { const w = u * k; out.push({ kind: 0, row: r, x: x + w / 2, y: h * (r + .5), z: 0, sx: w * 1.07, sy: h * 1.10, sz: T * (1.06 - r * .035), at: n / 22 * .96 }); x += w; n++; }
    out.push({ kind: 1, row: r, x: 0, y: h * (r + .5), z: 0, sx: W * .94, sy: h * (r === ROWS - 1 ? .74 : 1.04), sz: T * .50, at: n / 22 * .96 });
  }
  for (let i = 0; i < 3; i++) out.push({ kind: 2, row: 4, x: (i - 1) * .58, y: H - .005, z: 0, sx: .72, sy: .11, sz: .36, at: 1 });
  for (let i = 0; i < 6; i++) out.push({ kind: 3, row: 0, x: ((i % 3) - 1) * .62, y: .02, z: (i < 3 ? -1 : 1) * T * .5, sx: .74, sy: .22, sz: .34, at: .12 + (i % 3) * .06 });
  return out;
})();

// A block with soft shoulders and dents, darker towards its edges, where the joints are.
function blockGeometry(a, b, c) {
  const src = new THREE.BoxGeometry(1, 1, 1, a, b, c), map = new Map(), P = [], C = [], I = [], p = src.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const key = `${Math.round(v.x * 512)},${Math.round(v.y * 512)},${Math.round(v.z * 512)}`;
    if (!map.has(key)) {
      map.set(key, P.length / 3); const e = [v.x, v.y, v.z].map(q => smooth(.28, .5, Math.abs(q))), corner = Math.max(e[0] * e[1], e[1] * e[2], e[0] * e[2]), n = noise3(v.x * 3.4 + 5, v.y * 3.1 + 2, v.z * 3.2) - .5;
      const d = 1 - .15 * corner - .06 * e[0] * e[1] * e[2] + n * .09; P.push(v.x * d, v.y * d, v.z * d); const s = 1 - .34 * corner + n * .14; C.push(s * .96, s * .985, s);
    }
  }
  for (let i = 0; i < src.index.count; i++) { v.fromBufferAttribute(p, src.index.getX(i)); I.push(map.get(`${Math.round(v.x * 512)},${Math.round(v.y * 512)},${Math.round(v.z * 512)}`)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); src.dispose(); return g;
}
// Marks of hands and mittens: fine dents that stick to the block.
const DENTS = /* glsl */`
float wh(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float wn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(wh(i), wh(i + vec3(1., 0., 0.)), f.x), mix(wh(i + vec3(0., 1., 0.)), wh(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(wh(i + vec3(0., 0., 1.)), wh(i + vec3(1., 0., 1.)), f.x), mix(wh(i + vec3(0., 1., 1.)), wh(i + 1.), f.x), f.y), f.z); }`;
const DENT_N = /* glsl */`{ float hh = wn(vSnP * vec3(13., 17., 13.)) * .011 + wn(vSnP * 34.) * .0045; vec3 qx = dFdx(-vViewPosition), qy = dFdy(-vViewPosition); vec2 dh = vec2(dFdx(hh), dFdy(hh));
  vec3 r1 = cross(qy, normal), r2 = cross(normal, qx); float det = dot(qx, r1); vec3 gr = sign(det) * (dh.x * r1 + dh.y * r2); vec3 bn = normalize(abs(det) * normal - gr); normal = normalize(mix(bn, normal, smoothstep(8., 26., length(vViewPosition)))); }`;

export function createWalls(engine, level, app) {
  const detail = engine.preset?.detail ?? 2, geo = blockGeometry(...(detail > 1 ? [5, 4, 5] : [3, 3, 3])), seeds = new THREE.InstancedBufferAttribute(new Float32Array(PARTS * REGIONS), 1); for (let i = 0; i < seeds.count; i++) seeds.array[i] = rnd() * 60; geo.setAttribute('iSeed', seeds);
  const mat = snowMaterial('wall' + (detail > 0 ? 'd' : ''), { pars: 'attribute float iSeed;', fragPars: detail > 0 ? DENTS : '', packed: '.55', hollow: 'clamp(vColor.r * 1.05, 0., 1.)', normal: detail > 0 ? DENT_N : '' });
  const own = mat.onBeforeCompile; mat.onBeforeCompile = sh => { own(sh); sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSnP = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) + iSeed;'); };
  const mesh = new THREE.InstancedMesh(geo, mat, PARTS * REGIONS); mesh.name = 'walls'; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.raycast = () => { };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), eul = new THREE.Euler(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, zero); mesh.setMatrixAt(0, m4.makeTranslation(0, -400, 0)); mesh.count = 1;
  const shade = new THREE.Color(); for (let i = 0; i < PARTS * REGIONS; i++) mesh.setColorAt(i, PLAN[i % PARTS].kind === 1 ? shade.setRGB(.66, .76, .90) : shade.setRGB(1, 1, 1));          // inside it is in its own shade
  const group = new THREE.Group(); group.name = 'walls'; group.add(mesh); engine.scene.add(group);

  // mode: '' free, 'build' going up in somebody's hands, 'up', 'fall' tumbling, 'melt'
  const regions = Array.from({ length: REGIONS }, (_, i) => ({ i, mode: '', id: -1, slot: -1, team: 0, x: 0, y: 0, z: 0, ry: 0, hp: WALL.hp, done: 0, idle: 0, age: 0, wob: 0, wt: 0, seen: false, missing: 0, owe: 0, moving: false, hx: 0, hz: 1,
    parts: PLAN.map(p => ({ p, s: 0, want: 0, jx: 0, jy: 0, jz: 0, rx: 0, ry: 0, rz: 0, kx: 1, ky: 1, kz: 1, ox: 0, oy: 0, oz: 0, broken: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, ax: 0, az: 0, down: 0 })) }));
  const line = createLine(engine, level, app); group.add(...line.meshes);
  const P = () => app?.stage?.vfx?.fx || null;
  const byId = id => { for (let i = 0; i < REGIONS; i++) { const r = regions[i]; if (r.id === id && (r.mode === 'up' || r.mode === 'build')) return r; } return null; };
  const hands = new Array(16).fill(null);          // who is building which

  function take() { let best = null; for (const r of regions) { if (!r.mode) { best = r; break; } if ((r.mode === 'fall' || r.mode === 'melt') && (!best || r.age > best.age)) best = r; } best ||= regions[0]; reset(best); return best; }
  function reset(r) {
    r.mode = ''; r.id = -1; r.slot = -1; r.hp = WALL.hp; r.done = 0; r.idle = 0; r.age = 0; r.wob = 0; r.missing = 0; r.owe = 0; r.moving = true;
    for (const b of r.parts) { const j = b.p.kind === 0 ? 1 : b.p.kind === 1 ? 0 : 2; b.s = b.want = 0; b.jx = span(-.012, .012) * j; b.jy = span(-.008, .008) * (b.p.kind === 3 ? 3 : 1); b.jz = span(-.020, .020) * j; b.rx = span(-.045, .045) * j + (rnd() < .5 && b.p.kind === 0 ? Math.PI : 0); b.ry = span(-.05, .05) * j; b.rz = span(-.035, .035) * j; b.kx = span(.97, 1.04); b.ky = span(.96, 1.05); b.kz = span(.96, 1.06); b.ox = b.oy = b.oz = 0; b.broken = false; b.down = 0; }
  }
  const place = (r, w) => { r.x = w.x; r.y = w.y; r.z = w.z; r.ry = w.ry; };
  // from the wall's own axes to the world
  const wx = (r, x, z) => r.x + Math.cos(r.ry) * x + Math.sin(r.ry) * z, wz = (r, x, z) => r.z - Math.sin(r.ry) * x + Math.cos(r.ry) * z;

  function puff(r, x, y, z, k, size = 1) {
    const fx = P(); if (!fx) return; const X = wx(r, x, z), Y = r.y + y, Z = wz(r, x, z);
    for (let n = fx.n(3 * k); n > 0; n--) fx.lump(X + span(-.12, .12), Y, Z + span(-.12, .12), span(-1, 1), span(.2, 1.4), span(-1, 1), 1.1, span(.007, .02) * size, .8);
    for (let n = fx.n(1.5 * k); n > 0; n--) fx.dust(X, Y, Z, span(-.6, .6), span(0, .5), span(-.6, .6), .7, .08, .32 * size, 3, .3, .36);
  }

  function set(list) {
    for (let i = 0; i < REGIONS; i++) regions[i].seen = false;
    for (let i = 0, n = list ? list.length : 0; i < n; i++) {
      const w = list[i]; let r = byId(w.id);
      if (!r) {
        for (const o of regions) if (o.mode === 'build' && o.slot === w.slot) { r = o; break; }
        const made = !!r && r.done > .5; if (!r) r = take(); r.mode = 'up'; r.id = w.id; r.slot = w.slot; r.team = w.team; r.hp = WALL.hp; r.age = 0; r.missing = 0; r.moving = true; place(r, w); r.done = 1; if (made) r.wob = .4;
        for (const b of r.parts) b.want = 1;
        if (made) for (let i = -2; i <= 2; i++) puff(r, i * .4, H, 0, 1.2, 1.2);
      }
      r.seen = true; r.owe = r.hp - w.hp;
    }
  }

  function damage(r, hx, hy, hz, loud) {
    const c = Math.cos(r.ry), s = Math.sin(r.ry), dx = hx - r.x, dz = hz - r.z, x = dx * c - dz * s, y = hy - r.y, z = dx * s + dz * c, side = z < 0 ? -1 : 1; let best = null, near = 1e9;
    for (const b of r.parts) if (b.p.kind === 0 && !b.broken) { const d = Math.hypot(b.p.x - x, (b.p.y - y) * 1.2); if (d < near) { near = d; best = b; } }
    if (!best) return; best.broken = true; const bx = best.p.x, by = best.p.y;
    best.kx *= .78; best.ky *= .46; best.kz *= .46; best.oy -= .085; best.oz -= side * .06; best.rz += span(-.3, .3); best.ry += span(-.3, .3);
    for (const b of r.parts) {
      if (b === best || b.p.kind === 1) continue; const d = Math.hypot(b.p.x - bx, b.p.y - by);
      if (b.p.kind === 3) { if (Math.abs(b.p.x - bx) < .5 && Math.sign(b.p.z) === side) { b.kx *= 1.1; b.ky *= 1.35; b.kz *= 1.22; } continue; }     // what falls off lies at the foot
      if (b.p.kind === 2) { if (Math.abs(b.p.x - bx) < .5 && by > H * .6) b.want = 0; continue; }
      if (d < .46) { const k = 1 - d / .46; b.kz *= 1 - .34 * k; b.kx *= 1 - .16 * k; b.ky *= 1 - .10 * k; b.oz -= side * .05 * k; b.rx += span(-.10, .10) * k; b.ry += span(-.14, .14) * k; b.rz += span(-.10, .10) * k; }
      if (b.p.row > best.p.row && Math.abs(b.p.x - bx) < .3) b.oy -= .035;
    }
    r.wob = 1; r.wt = 0; r.moving = true; if (!loud) return;
    puff(r, bx, by, side * T * .55, 3.5, 1.6); const fx = P(); if (fx) for (let n = fx.n(9); n > 0; n--) fx.lump(wx(r, bx + span(-.15, .15), side * .25), r.y + by, wz(r, bx + span(-.15, .15), side * .25), Math.sin(r.ry) * side * span(.3, 2) + span(-.6, .6), span(0, 1.6), Math.cos(r.ry) * side * span(.3, 2) + span(-.6, .6), 4, span(.025, .06), .5);
  }

  function collapse(r) {
    const fx = P(), c = Math.cos(r.ry), s = Math.sin(r.ry); r.mode = 'fall'; r.id = -1; r.age = 0; r.moving = true; q.setFromAxisAngle(pos.set(0, 1, 0), r.ry);
    for (const b of r.parts) {
      const x = b.p.x + b.jx + b.ox, y = b.p.y + b.jy + b.oy, z = b.p.z + b.jz + b.oz; b.x = r.x + c * x + s * z; b.y = r.y + y; b.z = r.z - s * x + c * z; b.ax = b.az = 0; b.down = 0;
      const push = span(.5, 2.4) * (.4 + y); b.vx = r.hx * push + span(-.5, .5) + c * b.p.x * .5; b.vz = r.hz * push + span(-.5, .5) - s * b.p.x * .5; b.vy = b.p.row ? span(-.2, 1.1) : 0; b.wx = span(-3, 3); b.wz = span(-4, 4);
      const crumbles = b.p.kind === 1 || b.p.kind === 2 || b.broken || (b.p.kind === 0 && rnd() < .45); if (crumbles) { b.want = 0; b.s = 0; }
      if (fx && b.p.kind !== 3) {
        const big = b.p.kind === 1; for (let n = fx.n(big ? 9 : crumbles ? 5 : 1); n > 0; n--) fx.lump(b.x + (big ? c * span(-.8, .8) : span(-.15, .15)), b.y + span(-.1, .1), b.z + (big ? -s * span(-.8, .8) : span(-.15, .15)), b.vx * span(.6, 1.6) + span(-1, 1), span(.2, 2.6), b.vz * span(.6, 1.6) + span(-1, 1), span(2.5, 5), span(.02, .075), .5);
        for (let n = fx.n(big ? 6 : 1.4); n > 0; n--) fx.dust(b.x + (big ? c * span(-.9, .9) : 0), b.y, b.z + (big ? -s * span(-.9, .9) : 0), b.vx * .7 + span(-1, 1), span(-.4, 1.4), b.vz * .7 + span(-1, 1), span(.9, 1.9), .18, span(.55, 1.05), 2.8, .5, .52, 0, 0, rnd() * .12);
      }
    }
    const snow = app?.stage?.snow; for (let i = -1; i <= 1; i++) snow?.stamp?.(wx(r, i * .6, 0) + r.hx * .35, wz(r, i * .6, 0) + r.hz * .35, span(.16, .24), .05, 0, 0, 'crater');
  }

  // Somebody has their hands in it: pieces appear as the time goes by, and follow where they look.
  function builders(dt, a) {
    const views = a?.views; let mine = null; hands.fill(null); for (let i = 0; i < REGIONS; i++) { const o = regions[i]; if (o.mode === 'build' && o.slot >= 0 && o.slot < 16) hands[o.slot] = o; }
    for (let i = 0; i < 16; i++) {
      const v = views ? views[i] : null; let r = hands[i];
      if (v && v.alive && v.act === 'build' && a.world) {
        const spot = wallSpot(v, a.world), k = clamp(v.actT / WALL.build, 0, 1); if (i === a.me && a.playing) { mine = spot; mine.k = k; }
        if (!r) { r = take(); r.mode = 'build'; r.slot = i; r.team = v.team; place(r, spot); }
        const f = 1 - Math.exp(-dt * 18); if (Math.hypot(spot.x - r.x, spot.z - r.z) > .8) place(r, spot); else { r.x += (spot.x - r.x) * f; r.y += (spot.y - r.y) * f; r.z += (spot.z - r.z) * f; r.ry = spot.ry; }
        r.idle = 0; r.moving = true; r.done = k;
        for (const b of r.parts) { const w = spot.ok && b.p.at < k && b.p.kind !== 2 ? 1 : 0; if (w && !b.want) puff(r, b.p.x, b.p.y, 0, b.p.kind ? .3 : .7); b.want = w; }
      } else if (r) {                                               // stopped: wait a moment for word that it is finished, else it falls apart
        r.idle += dt; if (r.idle > (r.done > .93 ? .6 : .12)) { r.hx = Math.sin(r.ry) * .4; r.hz = Math.cos(r.ry) * .4; if (r.done > .08) fold(r); else reset(r); }
      }
    }
    line.ghost(mine, dt);
  }
  function fold(r) { r.mode = 'melt'; r.id = -1; r.age = 0; r.moving = true; for (const b of r.parts) { if (b.want && b.p.kind === 0) puff(r, b.p.x, b.p.y, 0, .8, 1.3); b.want = 0; } }

  function write(r, dt) {
    const base = r.i * PARTS; let busy = r.wob > .01 || r.mode === 'build' || r.mode === 'fall' || r.mode === 'melt', any = false; r.wt += dt; r.wob *= Math.exp(-dt * 7); const rock = r.wob * .045 * Math.sin(r.wt * 34);
    q.setFromAxisAngle(pos.set(0, 1, 0), r.ry); const c = Math.cos(r.ry), s = Math.sin(r.ry);
    for (let i = 0; i < PARTS; i++) {
      const b = r.parts[i], p = b.p;
      if (b.s !== b.want) { b.s += (b.want - b.s) * (1 - Math.exp(-dt * (b.want ? 15 : r.mode === 'melt' ? 6 : 10))); if (Math.abs(b.s - b.want) < .004) b.s = b.want; busy = true; }
      if (b.s <= 0) { mesh.setMatrixAt(base + i, zero); continue; } any = true;
      if (r.mode === 'fall' && p.kind !== 3) {
        const g = level.height(b.x, b.z), rest = g + p.sy * .30;
        if (!b.down) { b.vy -= 9.81 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.ax += b.wx * dt; b.az += b.wz * dt; if (b.y < rest) { b.y = rest; b.down = 1; b.kx *= 1.04; b.ky *= .74; puffAt(b.x, g + .05, b.z); } }
        else if (r.age > 6 + (i % 7) * .5) b.want = 0;
        q2.setFromEuler(eul.set(b.rx + b.ax, b.ry, b.rz + b.az)).premultiply(q); pos.set(b.x, b.y - (1 - b.s) * .12, b.z); scl.set(p.sx * b.kx * .9, p.sy * b.ky * .9, p.sz * b.kz * .9).multiplyScalar(Math.max(b.s, .001));
      } else {
        if (r.mode === 'fall' && r.age > 8) b.want = 0;
        const y = p.y + b.jy + b.oy, x = p.x + b.jx + b.ox, z = p.z + b.jz + b.oz + rock * y, pop = b.want ? Math.sin(Math.min(b.s, 1) * Math.PI) : 0;          // a pat: down onto its place, a touch too wide, then right
        q2.setFromEuler(eul.set(b.rx, b.ry, b.rz)).premultiply(q); pos.set(r.x + c * x + s * z, r.y + y + (b.want ? (1 - b.s) * .10 : -(1 - b.s) * y * .9), r.z - s * x + c * z);
        scl.set(p.sx * b.kx * (b.s + pop * .10), p.sy * b.ky * (b.want ? .55 + .45 * b.s : b.s), p.sz * b.kz * (b.s + pop * .10));
      }
      mesh.setMatrixAt(base + i, m4.compose(pos, q2, scl));
    }
    if (!any && (r.mode === 'melt' || r.mode === 'fall') && r.age > .3) { reset(r); r.moving = false; } else r.moving = busy;
  }
  function puffAt(x, y, z) { const fx = P(); if (!fx) return; for (let n = fx.n(2); n > 0; n--) fx.dust(x, y, z, span(-1.2, 1.2), span(.1, .6), span(-1.2, 1.2), .9, .1, .42, 3, .3, .4); for (let n = fx.n(3); n > 0; n--) fx.lump(x, y, z, span(-1.6, 1.6), span(.5, 1.8), span(-1.6, 1.6), 1.6, span(.01, .035), .7); }

  let frames = 0, gone = false;
  return {
    group, set,
    nearest(x, z) { let id = -1, near = 1.5; for (const r of regions) if (r.mode === 'up') { const d = Math.hypot(x - r.x, z - r.z); if (d < near) { near = d; id = r.id; } } return id; },
    event(e) {
      if (e.type === 'splat' && e.kind === 'wall') { const id = this.nearest(e.x, e.z), r = id >= 0 && byId(id), f = Math.hypot(e.vx, e.vz) || 1; if (r) { r.hx = e.vx / f; r.hz = e.vz / f; r.wob = Math.max(r.wob, .35); r.wt = 0; r.moving = true; } }
      else if (e.type === 'wallHit') { const r = byId(e.id); if (r) { while (r.hp > e.hp) { r.hp--; damage(r, e.x, e.y, e.z, true); } r.owe = 0; } }
      else if (e.type === 'wallDown') { const r = byId(e.id); if (r) collapse(r); }
    },
    update(dt, a = app) {
      if (gone) return; if (a?.paused) dt = 0; frames++;
      for (let i = 0; i < REGIONS; i++) {
        const r = regions[i]; if (!r.mode) continue; r.age += dt;
        if (r.mode === 'up') {
          if (!r.seen) { r.missing += dt; if (r.missing > .3) fold(r); } else r.missing = 0;          // no word of a fall: it is a new round, away with it
          // hits we only know from the count (we joined later, or the news got lost)
          if (r.owe > 0 && (r.late = (r.late || 0) + dt) > .5) { r.late = 0; r.hp--; r.owe--; damage(r, wx(r, span(-.8, .8), T / 2), r.y + span(.3, 1), wz(r, span(-.8, .8), T / 2), false); } else if (r.owe <= 0) r.late = 0;
        }
      }
      builders(dt, a); let top = 0, dirty = false;
      for (let i = 0; i < REGIONS; i++) { const r = regions[i]; if (r.moving) { write(r, dt); dirty = true; } if (r.mode) top = r.i + 1; }
      if (dirty) mesh.instanceMatrix.needsUpdate = true; mesh.count = top * PARTS || (frames < 4 ? 1 : 0); mesh.visible = mesh.count > 0;
      line.update(dt, a, P());
    },
    dispose() { if (gone) return; gone = true; line.dispose(); group.removeFromParent(); geo.dispose(); mat.dispose(); mesh.dispose(); },
  };
}
