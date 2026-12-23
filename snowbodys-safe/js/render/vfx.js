// Everything loose: snowballs in the air, what they do when they arrive, powder kicked up by feet, breath, and the rings under your team.
//
//   const vfx = createVfx(engine, level, app)
//   vfx.event(e, ctx)      every event the sim emits        vfx.ball(b)   once a frame for each ball in the air
//   vfx.update(dt, app)    once a frame, after the balls    vfx.clear()   away with all marks (a new round does it by itself)
//   vfx.fx                 the particle systems, for walls.js: see vfx-core.js
//   vfx.stats()            { calls, dust, lumps, splats }   vfx.dispose()
//
// Cost: at most eight draw calls (powder, lumps, balls and their shadow, halos, splats, pockets, rings), each skipped while there is nothing in it.
// Prints in the snow (feet, rolls, craters) belong to main.js; from here only comes the dent left by somebody who has been knocked over.
import * as THREE from 'three';
import { createParticles, airUniforms, rnd, span, clamp, smooth } from './vfx-core.js';
import { createBalls } from './vfx-balls.js';
import { createPatches, createPockets, createRings } from './vfx-marks.js';

const TAU = Math.PI * 2, TREE = /pine|tree|fir|spruce|bush|hedge/i;
// how much loose snow lies on what you walk on
const LOOSE = { snow: 1, road: .4, ice: .3, wood: .35, deck: .35 };

export function createVfx(engine, level, app) {
  const group = new THREE.Group(); group.name = 'vfx';
  const ground = (x, z) => { const s = app?.stage?.snow; return s?.heightAt ? s.heightAt(x, z) : level.height(x, z); };
  const fx = createParticles(engine, level, ground), balls = createBalls(engine, fx), patches = createPatches(fx, level), pockets = createPockets(fx), rings = createRings(fx, airUniforms);
  group.add(...fx.meshes, ...balls.meshes, patches.mesh, pockets.mesh, rings.mesh); engine.scene.add(group);
  const off = engine.onFrame?.(() => { fx.flush(); pockets.flush(); });
  const cold = clamp(smooth(5, -14, level.tempC ?? -6), 0, 1), soft = level.tempC > -4 ? 1.2 : 1;

  // ---------------------------------------------------------------- where a splat goes
  // Colliders are plain boxes; the thing you see is not. Look for the real surface along the ball's path, so the snow sits on it and not in front of it.
  const ray = new THREE.Raycaster(), found = [], m4 = new THREE.Matrix4(), spot = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0 }, tv = new THREE.Vector3();
  function surfaceAt(e, sp) {
    spot.x = e.x; spot.y = e.y; spot.z = e.z; spot.nx = e.nx; spot.ny = e.ny; spot.nz = e.nz;
    const props = app?.stage?.props; if (!props || sp < .5 || tv.set(e.x, e.y, e.z).distanceToSquared(engine.camera.position) > 26 * 26) return spot;      // it costs a few milliseconds: not for what nobody sees up close
    ray.ray.direction.set(e.vx / sp, e.vy / sp, e.vz / sp); ray.ray.origin.set(e.x, e.y, e.z).addScaledVector(ray.ray.direction, -.35); ray.near = 0; ray.far = 1.25; found.length = 0;
    for (const o of props.children) if (o.visible && !o.material.transparent) o.raycast(ray, found);
    let best = null; for (const h of found) if (!best || h.distance < best.distance) best = h; if (!best?.face) return spot;
    tv.copy(best.face.normal); if (best.object.isBatchedMesh) best.object.getMatrixAt(best.batchId, m4); else { m4.copy(best.object.matrixWorld); if (best.instanceId !== undefined) { const i = new THREE.Matrix4(); best.object.getMatrixAt(best.instanceId, i); m4.multiply(i); } }
    tv.transformDirection(m4); if (tv.dot(ray.ray.direction) > 0) tv.negate(); tv.multiplyScalar(.75); tv.x += e.nx * .25; tv.y += e.ny * .25; tv.z += e.nz * .25; tv.normalize();
    spot.x = best.point.x; spot.y = best.point.y; spot.z = best.point.z; spot.nx = tv.x; spot.ny = tv.y; spot.nz = tv.z; found.length = 0; return spot;
  }

  // Snow lying on things comes down when they are hit; the third ball finds less of it than the first.
  const solids = (() => {
    const by = new Map(); for (const p of level.props || []) if (p.c != null) by.set(p.c, p);
    return (level.colliders || []).map(c => { const box = c.t === 'box', y1 = box ? c.y + c.hy : c.y + c.h, p = by.get(c.id); return { box, x: c.x, z: c.z, r: c.r || 0, hx: c.hx || 0, hz: c.hz || 0, c: Math.cos(c.ry || 0), s: Math.sin(c.ry || 0), y0: box ? c.y - c.hy : c.y, y1, tree: !!p && TREE.test(p.m), scale: p?.s || 1, left: 1 }; });
  })();
  // A splat near the rim of something would stick out into the air: move it in, and make it smaller when there is no room at all.
  function fit(p, size) {
    if (Math.abs(p.ny) > .6) return size; let hit = null, near = .2;
    for (const o of solids) { if (!o.box || p.y < o.y0 - .1 || p.y > o.y1 + .1) continue; const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(Math.max(0, Math.abs(dx * o.c - dz * o.s) - o.hx), Math.max(0, Math.abs(dx * o.s + dz * o.c) - o.hz)); if (d < near) { near = d; hit = o; } }
    if (!hit) return size; const o = hit, dx = p.x - o.x, dz = p.z - o.z, onX = Math.abs(p.nx * o.c - p.nz * o.s) > Math.abs(p.nx * o.s + p.nz * o.c);
    const half = onX ? o.hz : o.hx, side = onX ? dx * o.s + dz * o.c : dx * o.c - dz * o.s, r = Math.min(size, half * .9, (o.y1 - o.y0) * .45), want = clamp(side, r - half, half - r) - side;
    p.y = Math.min(p.y, o.y1 - r * 1.05); if (onX) { p.x += o.s * want; p.z += o.c * want; } else { p.x += o.c * want; p.z -= o.s * want; } return r;
  }
  function shake(x, y, z, force) {
    let hit = null, near = .3; for (const o of solids) {
      if (y < o.y0 - .3 || y > o.y1 + .3) continue; const dx = x - o.x, dz = z - o.z; let d;
      if (o.box) d = Math.hypot(Math.max(0, Math.abs(dx * o.c - dz * o.s) - o.hx), Math.max(0, Math.abs(dx * o.s + dz * o.c) - o.hz)); else d = Math.max(0, Math.hypot(dx, dz) - o.r);
      if (d < near) { near = d; hit = o; }
    }
    if (!hit) return; const amount = hit.left * force; hit.left *= .72; if (amount < .06) return;
    if (hit.tree && !hit.box) {                                    // from every branch, over the better part of a second
      const R = 1.25 * hit.scale, H = Math.max(hit.y1, hit.y0 + 3.4 * hit.scale);
      for (let k = fx.n(34 * amount); k > 0; k--) { const a = rnd() * TAU, h = rnd(), r = R * (1.05 - h * .8) * Math.sqrt(rnd()), wait = h * .5 + rnd() * .35; fx.lump(hit.x + Math.sin(a) * r, hit.y0 + 1 + (H - hit.y0 - 1.2) * h, hit.z + Math.cos(a) * r, Math.sin(a) * .3, span(-.8, 0), Math.cos(a) * .3, 2.8, span(.018, .055), .5, wait); }
      for (let k = fx.n(30 * amount); k > 0; k--) { const a = rnd() * TAU, h = rnd(), r = R * (1.1 - h * .8) * Math.sqrt(rnd()); fx.dust(hit.x + Math.sin(a) * r, hit.y0 + .9 + (H - hit.y0 - 1) * h, hit.z + Math.cos(a) * r, Math.sin(a) * .3, -.4, Math.cos(a) * .3, span(1.3, 2.4), .15, span(.5, .95), 1.4, span(.8, 1.5), .38, 0, 0, h * .4 + rnd() * .5); }
    } else {
      const top = Math.min(hit.y1, y + 2.2);
      for (let k = fx.n(13 * amount); k > 0; k--) fx.lump(x + span(-.55, .55), top + .03, z + span(-.55, .55), span(-.3, .3), span(-.2, .5), span(-.3, .3), 2.2, span(.012, .036), .5, rnd() * .25);
      for (let k = fx.n(8 * amount); k > 0; k--) fx.dust(x + span(-.5, .5), top, z + span(-.5, .5), span(-.3, .3), 0, span(-.3, .3), span(.8, 1.4), .08, .42, 1.6, .9, .34, 0, 0, rnd() * .25);
    }
  }

  // ---------------------------------------------------------------- impacts
  // A ball ends at (x,y,z) on a surface facing n. Crumbs go on in the direction the ball had, thrown off the surface; the dust hangs behind.
  function splash(x, y, z, nx, ny, nz, vx, vy, vz, q, splat, size, tint) {
    const vn = Math.abs(vx * nx + vy * ny + vz * nz), tx = vx + nx * vn, ty = vy + ny * vn, tz = vz + nz * vn, hard = clamp(vn / 25, 0, 1.2), loose = q < .48 ? 1 : q < .96 ? .6 : .25, sp = Math.hypot(vx, vy, vz), g = Math.abs(ny) > .6;
    const crumbs = fx.n((6 + 34 * splat * (.35 + .65 * hard)) * size * (1.15 - .4 * loose));
    for (let k = crumbs; k > 0; k--) {
      const a = rnd() * TAU, b = span(-1, 1), c = Math.sqrt(1 - b * b), on = span(.12, .62), up = span(.05, .34) * (g ? 1 : .8), scatter = Math.pow(rnd(), 1.6) * (1.6 + 4.4 * splat), big = Math.pow(rnd(), 2.4);
      let wx = Math.cos(a) * c * scatter, wy = b * scatter, wz = Math.sin(a) * c * scatter; const d = wx * nx + wy * ny + wz * nz; if (d < 0) { wx -= 2 * d * nx; wy -= 2 * d * ny; wz -= 2 * d * nz; }
      fx.lump(x + nx * .03, y + ny * .03, z + nz * .03, tx * on + nx * vn * up + wx, ty * on + ny * vn * up + wy + .5, tz * on + nz * vn * up + wz, span(.9, 2.1), (.007 + .026 * big) * (.8 + .35 * size) * (q > .95 ? .8 : 1), span(.4, 1), 0);
    }
    const puff = (6 + 13 * splat * loose + 4 * hard) * size;
    for (let k = fx.n(puff); k > 0; k--) {
      const a = rnd() * TAU, b = span(-1, 1), c = Math.sqrt(1 - b * b), s = span(.5, 3.6) * (.4 + .6 * splat), on = span(.05, .30), up = span(.03, .16);
      let wx = Math.cos(a) * c * s, wy = b * s, wz = Math.sin(a) * c * s; const d = wx * nx + wy * ny + wz * nz; if (d < 0) { wx -= 1.8 * d * nx; wy -= 1.8 * d * ny; wz -= 1.8 * d * nz; }
      fx.dust(x + nx * .06, y + ny * .06, z + nz * .06, tx * on + nx * vn * up + wx, ty * on + ny * vn * up + wy + .25, tz * on + nz * vn * up + wz, span(.55, 1.25) * (.8 + .3 * loose), span(.05, .10), span(.24, .62) * (.7 + .4 * size), 4.2, .35, span(.35, .62) * (.65 + .35 * loose), tint, tint ? .16 : 0);
    }
    if (g) for (let k = fx.n(7 * size * (.4 + .6 * splat)); k > 0; k--) { const w = span(.2, 1.3), a = rnd() * TAU; fx.dust(x, y + .05, z, tx * .12 + Math.sin(a) * w, span(1.2, 4.6) * (.5 + .5 * hard), tz * .12 + Math.cos(a) * w, span(.6, 1.15), .07, span(.26, .52), 3.6, .5, .56, tint, tint ? .12 : 0); }          // a spout straight up out of the crater
    // the instant of contact: one bright dense knot
    for (let k = 0; k < 2; k++) fx.dust(x + nx * .05, y + ny * .05, z + nz * .05, nx * 1.2 + tx * .05, ny * 1.2 + .2, nz * 1.2 + tz * .05, .30, .07, .30 * size + sp * .004, 6, 0, .85, 0, 0, 0, k);
  }

  function splat(e) {
    const sp = Math.hypot(e.vx, e.vy, e.vz), s = e.splat ?? 1, q = e.q ?? .5, t = balls.find(e.id), tint = t ? 1 + t.team : 0;
    if (e.kind === 'ground') {
      splash(e.x, ground(e.x, e.z), e.z, 0, 1, 0, e.vx, e.vy, e.vz, q, s, .92, tint);
      const on = level.surface(e.x, e.z); if (on !== 'snow') patches.add(e.x, ground(e.x, e.z) + .002, e.z, 0, 1, 0, e.vx, e.vy, e.vz, .17 + .10 * s, .11, .8);
      return;
    }
    const p = e.kind === 'prop' ? surfaceAt(e, sp) : spot; if (p === spot && e.kind !== 'prop') { p.x = e.x; p.y = e.y; p.z = e.z; p.nx = e.nx; p.ny = e.ny; p.nz = e.nz; const r = t?.r ?? .06; p.x -= e.nx * r; p.y -= e.ny * r; p.z -= e.nz * r; }
    splash(p.x, p.y, p.z, p.nx, p.ny, p.nz, e.vx, e.vy, e.vz, q, s, 1, tint);
    // the harder the ball the less of it stays: ice bounces off as splinters
    const stick = clamp((.95 - .8 * q * q) * soft, .08, 1), wall = e.kind === 'wall' ? app?.stage?.walls?.nearest?.(e.x, e.z) ?? -1 : -1;
    if (wall < 0 || q < .48) {
      let size = (.13 + .13 * s) * (.55 + .45 * stick); const px = p.x, py = p.y, pz = p.z; if (e.kind === 'prop') size = fit(p, size);
      patches.add(p.x, p.y, p.z, p.nx, p.ny, p.nz, e.vx, e.vy, e.vz, size, .13 + .16 * stick, stick, wall); p.x = px; p.y = py; p.z = pz;
    }
    if (e.kind === 'prop') shake(p.x, p.y, p.z, clamp(sp / 24, .3, 1) * (.6 + .4 * q));
  }

  // ---------------------------------------------------------------- somebody is out
  const later = Array.from({ length: 16 }, () => ({ t: 0, x: 0, z: 0, dx: 0, dz: 0 }));
  function out(e) {
    const v = app?.views?.[e.slot], b = v || e, sp = Math.hypot(e.vx, e.vy, e.vz) || 1, flat = Math.hypot(e.vx, e.vz) || 1, dx = e.vx / flat, dz = e.vz / flat, team = v ? v.team : 0, by = app?.views?.[e.by], y0 = ground(b.x, b.z);
    splash(e.x - e.vx / sp * .1, e.y, e.z - e.vz / sp * .1, -dx * .8, .6, -dz * .8, e.vx, e.vy, e.vz, .3, 1, 1.2, by ? 1 + by.team : 0);
    // straight through: the snow that was on them carries on without them
    for (let k = fx.n(46); k > 0; k--) { const a = span(-.75, .75), c = Math.cos(a), s = Math.sin(a), w = span(2.2, 9.5) * (.6 + .4 * rnd()), h = b.x === undefined ? e.y : y0 + span(.3, 1.7); fx.lump(b.x + span(-.2, .2), h, b.z + span(-.2, .2), (dx * c - dz * s) * w, span(.8, 5.2), (dz * c + dx * s) * w, span(1.3, 2.6), .009 + .034 * Math.pow(rnd(), 2), .5, rnd() * .05); }
    for (let k = fx.n(17); k > 0; k--) { const a = span(-.6, .6), c = Math.cos(a), s = Math.sin(a), w = span(1.5, 7); fx.dust(b.x + span(-.2, .2), y0 + span(.4, 1.6), b.z + span(-.2, .2), (dx * c - dz * s) * w, span(.2, 2.4), (dz * c + dx * s) * w, span(.7, 1.4), .14, span(.5, 1.05), 2.8, .4, span(.36, .6)); }
    // a ghost of them stands there for a moment, made of powder
    for (let k = fx.n(14); k > 0; k--) { const a = rnd() * TAU, h = rnd(); fx.dust(b.x + Math.sin(a) * .16, y0 + .15 + h * 1.55, b.z + Math.cos(a) * .16, Math.sin(a) * .9, span(.1, .8), Math.cos(a) * .9, span(.5, .95), .16, span(.38, .6), 3.4, .25, .46, 1 + team, .10); }
    // a ring of it runs out over the ground
    for (let k = fx.n(28), n = k; k > 0; k--) { const a = k / n * TAU + rnd() * .2, w = span(4.2, 6.4); fx.dust(b.x + Math.sin(a) * .25, y0 + .10, b.z + Math.cos(a) * .25, Math.sin(a) * w, .35, Math.cos(a) * w, span(.65, 1.05), .10, span(.32, .54), 3.1, .1, .42, 0, 0, .03); }
    // and what is left comes down slowly
    for (let k = fx.n(26); k > 0; k--) fx.dust(b.x + span(-.5, .5), y0 + span(1.2, 2.3), b.z + span(-.5, .5), dx * span(0, 2.4) + span(-1.4, 1.4), span(1, 3.4), dz * span(0, 2.4) + span(-1.4, 1.4), span(1.8, 3.4), .011, .016, 2.2, span(.4, .8), .95, 0, 0, rnd() * .15, 3);
    pockets.throw(b.x, y0 + 1.15, b.z, dx, dz, team, 3);
    const p = who[e.slot]; p.shed = 1.5; const l = later[e.slot]; l.t = .62; l.x = b.x; l.z = b.z; l.dx = dx; l.dz = dz;
  }

  // ---------------------------------------------------------------- people: feet, rolls, breath
  const who = Array.from({ length: 16 }, () => ({ x: 0, z: 0, vx: 0, vz: 0, sp: 0, step: 0, side: 1, act: '', rolled: 0, breath: rnd() * 3, effort: .2, shed: 0, tick: 0, on: false, stop: 0 }));
  function person(i, v, dt, cx, cy, cz) {
    const p = who[i]; const dx = v.x - p.x, dz = v.z - p.z, went = Math.hypot(dx, dz);
    if (!p.on || went > 2.5) { p.on = true; p.x = v.x; p.z = v.z; p.vx = v.vx; p.vz = v.vz; p.sp = 0; p.act = v.act; p.shed = v.alive ? 0 : p.shed; if (went > 2.5) return; }
    p.x = v.x; p.z = v.z; const far = Math.hypot(v.x - cx, v.y + 1 - cy, v.z - cz), few = far > 28 ? .4 : 1, y = ground(v.x, v.z);
    // snow keeps dropping off somebody who has just been hit
    if (p.shed > 0) { p.shed -= dt; p.tick -= dt; if (p.tick < 0) { p.tick = .05 / fx.amount; const h = v.alive ? v.height || 1.7 : .5; fx.lump(v.x + span(-.25, .25), v.y + h * span(.4, .95), v.z + span(-.25, .25), span(-.4, .4) + v.vx * .5, span(-.2, .5), span(-.4, .4) + v.vz * .5, 1.5, span(.008, .022), .6); if (rnd() < .3) fx.dust(v.x + span(-.2, .2), v.y + h * span(.4, .9), v.z + span(-.2, .2), span(-.2, .2), -.3, span(-.2, .2), .8, .06, .26, 2, .6, .3); } }
    if (!v.alive) { p.act = v.act; p.sp = 0; return; }
    const on = v.surface || 'snow', loose = LOOSE[on] ?? 1, sp = Math.hypot(v.vx, v.vz), ux = sp > .1 ? v.vx / sp : 0, uz = sp > .1 ? v.vz / sp : 0;

    if (v.act === 'roll') {
      const rx = v.rollX || ux, rz = v.rollZ || uz;
      if (p.act !== 'roll') { p.rolled = 0; dive(v.x, y, v.z, -rx, -rz, loose * few, .8); }
      p.rolled += went; const every = .16 / Math.max(.4, fx.amount * few);
      while (p.rolled > every) {
        p.rolled -= every; const s = rnd() < .5 ? 1 : -1, w = span(1.2, 3);
        fx.dust(v.x + rz * s * .22, y + .08, v.z - rx * s * .22, rz * s * w + rx * 2.2, span(.5, 1.9), -rx * s * w + rz * 2.2, span(.6, 1.15), .10, span(.4, .75), 3, .5, .5 * (.35 + .65 * loose));
        for (let k = 0; k < 2 * loose; k++) { const s2 = rnd() < .5 ? 1 : -1, w2 = span(.8, 3); fx.lump(v.x + rz * s2 * .25, y + .06, v.z - rx * s2 * .25, rz * s2 * w2 + rx * span(1, 5), span(1, 3.4), -rx * s2 * w2 + rz * span(1, 5), span(.8, 1.5), span(.008, .026), .7); }
      }
    } else if (p.act === 'roll') dive(v.x, y, v.z, ux || v.rollX, uz || v.rollZ, loose * few * .8, 1);
    else {
      // a step every 0.8 m or so: a flick of snow backwards off the toes
      p.step += went; if (sp > 2.6 && p.step > .62 + sp * .045) {
        p.step = 0; p.side = -p.side; const f = clamp((sp - 2) / 4.7, .2, 1) * few, x = v.x + uz * .1 * p.side - ux * .08, z = v.z - ux * .1 * p.side - uz * .08;
        for (let k = fx.n(5 * f * loose); k > 0; k--) fx.lump(x, y + .03, z, -ux * span(.2, 2) + span(-.7, .7) + v.vx * .25, span(.7, 2.3) * (.6 + .4 * f), -uz * span(.2, 2) + span(-.7, .7) + v.vz * .25, span(.6, 1.1), span(.006, .018), .8);
        for (let k = fx.n(2.6 * f * (.3 + .7 * loose)); k > 0; k--) fx.dust(x, y + .05, z, v.vx * .3 + span(-.4, .4), span(.2, .8), v.vz * .3 + span(-.4, .4), span(.5, .95), .06, span(.22, .42), 3, .3, .34 * f);
      }
      // braking or being turned round: the feet push a wave of snow ahead of them. On ice it is a fine white spray
      const ax = p.vx - v.vx, az = p.vz - v.vz, lost = Math.hypot(ax, az); p.stop = Math.max(0, p.stop - dt);
      if (dt > 0 && lost / dt > (on === 'ice' ? 4 : 14) && Math.hypot(p.vx, p.vz) > 3 && p.stop === 0) {
        p.stop = on === 'ice' ? .05 : .22; const s0 = Math.hypot(p.vx, p.vz), dx0 = p.vx / s0, dz0 = p.vz / s0, ice = on === 'ice', k0 = ice ? .5 : 1;
        for (let k = fx.n(9 * k0 * few); k > 0; k--) { const a = span(-.7, .7), c = Math.cos(a), s = Math.sin(a), w = span(1.2, 4.6); fx.lump(v.x + dx0 * .15, y + .04, v.z + dz0 * .15, (dx0 * c - dz0 * s) * w, span(.6, 2.6), (dz0 * c + dx0 * s) * w, span(.6, 1.2), ice ? span(.004, .010) : span(.007, .022) * (.5 + .5 * loose), .8, 0, ice ? 3 : 0, .5); }
        for (let k = fx.n(6 * k0 * few); k > 0; k--) { const a = span(-.6, .6), c = Math.cos(a), s = Math.sin(a), w = span(1, 3.6); fx.dust(v.x + dx0 * .1, y + .06, v.z + dz0 * .1, (dx0 * c - dz0 * s) * w, span(.3, 1.2), (dz0 * c + dx0 * s) * w, span(.6, 1.1), .07, span(.3, .55), 3, .3, .40 * (.4 + .6 * loose)); }
      }
    }
    if (v.act === 'pack' || v.act === 'build') {                     // both hands in the snow
      p.tick -= dt; if (p.tick < 0) {
        p.tick = v.act === 'build' ? .10 : v.actT > .85 ? .26 : .13; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), f = v.act === 'build' ? .75 : .42, x = v.x + s * f + c * span(-.2, .2), z = v.z + c * f - s * span(-.2, .2), hy = v.act === 'build' ? y + .1 : y + span(.1, .55);
        fx.lump(x, hy, z, span(-.9, .9), span(.5, 1.8), span(-.9, .9), .9, span(.006, .017), .8); if (rnd() < .6 * few) fx.dust(x, hy, z, span(-.4, .4), span(.1, .6), span(-.4, .4), .7, .05, .24, 3, .3, .3);
      }
    }
    // breath: rests at about 18 a minute, 60 after a sprint
    p.effort += (clamp((sp - 2) / 4.6, 0, 1) * 1.1 + (v.act === 'roll' ? .5 : 0) - p.effort + .12) * dt * (sp > 3 ? .5 : .16); p.breath -= dt;
    if (p.breath < 0) {
      const f = clamp(p.effort, 0, 1); p.breath = 3.3 - 2.2 * f + rnd() * .3;
      if (cold > .02 && far < 24 && v.act !== 'roll') {
        const s = Math.sin(v.yaw), c = Math.cos(v.yaw), w = .55 + .8 * f, cp = Math.cos(v.pitch || 0), h = v.y + (v.height || 1.74) - .20;
        for (let k = 0, n = far < 12 ? 5 : 3; k < n; k++) { const d = k * .06; fx.dust(v.x + s * .2 + v.vx * d, h, v.z + c * .2 + v.vz * d, v.vx * .75 + s * w * cp + span(-.08, .08), span(.0, .14) + .3 * w * Math.sin(v.pitch || 0), v.vz * .75 + c * w * cp + span(-.08, .08), span(.9, 1.3) + .5 * cold, .03, span(.15, .26) + .08 * f, 2.4, -.13, (.13 + .13 * cold) * (1 - k * .1), 0, 0, d); }
      }
    }
    p.vx = v.vx; p.vz = v.vz; p.act = v.act;
  }
  // going down into the snow, or coming up out of it
  function dive(x, y, z, dx, dz, k, size) {
    for (let n = fx.n(12 * k); n > 0; n--) { const a = span(-1.1, 1.1), c = Math.cos(a), s = Math.sin(a), w = span(1.2, 4.4); fx.lump(x, y + .06, z, (dx * c - dz * s) * w, span(1, 3.4), (dz * c + dx * s) * w, span(.7, 1.4), span(.008, .028), .7); }
    for (let n = fx.n(4 + 8 * k); n > 0; n--) { const a = span(-1, 1), c = Math.cos(a), s = Math.sin(a), w = span(.8, 3.6); fx.dust(x, y + .1, z, (dx * c - dz * s) * w, span(.4, 1.7), (dz * c + dx * s) * w, span(.7, 1.3), .12, span(.42, .8) * size, 3, .4, .5 * (.4 + .6 * k)); }
  }

  const fresh = () => { patches.clear(); pockets.clear(); for (const o of solids) o.left = 1; for (const l of later) l.t = 0; };
  let gone = false;
  const api = {
    fx, group,
    event(e) {
      switch (e.type) {
        case 'throw': {
          const b = e.ball, sp = Math.hypot(b.vx, b.vy, b.vz) || 1, loose = b.q < .48 ? 1 : b.q < .96 ? .6 : .3;
          for (let k = fx.n(3 + 6 * loose); k > 0; k--) fx.dust(b.x + span(-.04, .04), b.y + span(-.04, .04), b.z + span(-.04, .04), b.vx / sp * span(.6, 4) + span(-.7, .7), b.vy / sp * 2 + span(-.4, .7), b.vz / sp * span(.6, 4) + span(-.7, .7), span(.35, .7), .05, span(.16, .34), 5, .3, .46);
          for (let k = fx.n(5); k > 0; k--) fx.lump(b.x, b.y, b.z, b.vx / sp * span(.5, 3.5) + span(-.8, .8), span(-.3, 1.4), b.vz / sp * span(.5, 3.5) + span(-.8, .8), 1.1, span(.005, .014), .9);
          break;
        }
        case 'splat': splat(e); break;
        case 'burst': {
          const t = balls.find(e.id), tint = t ? 1 + t.team : 0;
          for (let k = fx.n(26); k > 0; k--) { const a = rnd() * TAU, b = span(-1, 1), c = Math.sqrt(1 - b * b), s = span(.3, 2.8), f = span(.12, .5); fx.dust(e.x, e.y, e.z, e.vx * f + Math.cos(a) * c * s, e.vy * f + b * s, e.vz * f + Math.sin(a) * c * s, span(.7, 1.5), .07, span(.28, .6), 4, .5, span(.4, .65), tint, .12); }
          for (let k = fx.n(26); k > 0; k--) { const a = rnd() * TAU, b = span(-1, 1), c = Math.sqrt(1 - b * b), s = span(.3, 2.6), f = span(.3, .72); fx.lump(e.x, e.y, e.z, e.vx * f + Math.cos(a) * c * s, e.vy * f + b * s, e.vz * f + Math.sin(a) * c * s, span(1, 2.2), .006 + .022 * Math.pow(rnd(), 2), .8); }
          break;
        }
        case 'hit': out(e); break;
        case 'friendly': { const s = Math.hypot(e.vx, e.vz) || 1; splash(e.x, e.y, e.z, -e.vx / s, .25, -e.vz / s, e.vx, e.vy, e.vz, e.q ?? .4, .85, 1.05, 0); who[e.slot].shed = 1.1; break; }
        case 'emote': if (e.n === 4) { const v = app?.views?.[e.slot]; if (v) for (let k = fx.n(26); k > 0; k--) { const s = rnd() < .5 ? 1 : -1, d = span(.4, 2.2), a = v.yaw + s * span(1, 2.1), r = span(.4, .85), y = ground(v.x, v.z); fx.lump(v.x + Math.sin(a) * r, y + .05, v.z + Math.cos(a) * r, Math.sin(a) * span(.3, 1.5), span(.5, 1.6), Math.cos(a) * span(.3, 1.5), .9, span(.007, .02), .8, d); if (k & 1) fx.dust(v.x + Math.sin(a) * r, y + .06, v.z + Math.cos(a) * r, Math.sin(a), .4, Math.cos(a), .9, .08, .36, 3, .3, .35, 0, 0, d); } } break;
        case 'packed': { const v = app?.views?.[e.slot]; if (v) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); for (let k = fx.n(4); k > 0; k--) fx.dust(v.x + s * .4, v.y + .75, v.z + c * .4, span(-.8, .8), span(0, .8), span(-.8, .8), .5, .04, .2, 4, .2, .42, e.q > .95 ? 3 : 0, .6); } break; }
        case 'roundWon': case 'matchWon': {                         // whoever is still standing on the winning side goes off like a firework, in their colours
          if (e.team < 0) break; const loud = e.type === 'matchWon' ? 3 : 1;
          for (const v of app?.views || []) if (v && v.alive && v.team === e.team) for (let s = 0; s < loud; s++) { const d = s * .8 + rnd() * .5, x = v.x, z = v.z, y = ground(x, z);
            for (let k = fx.n(15); k > 0; k--) { const a = rnd() * TAU, w = span(.4, 2.2); fx.dust(x + Math.sin(a) * .5, y + .2, z + Math.cos(a) * .5, Math.sin(a) * w, span(4, 9), Math.cos(a) * w, span(1.2, 2.1), .12, span(.45, .9), 2.4, .7, .55, 1 + e.team, .72, d); }
            for (let k = fx.n(9); k > 0; k--) { const a = rnd() * TAU, w = span(.5, 2.4); fx.lump(x + Math.sin(a) * .5, y + .2, z + Math.cos(a) * .5, Math.sin(a) * w, span(4, 8), Math.cos(a) * w, 2.4, span(.01, .03), .5, d, 1 + e.team, .5); } }
          break;
        }
        case 'wallDown': patches.dropWall(e.id); break;
        case 'phase': if (e.phase === 'prep' || e.phase === 'warmup') fresh(); break;
      }
    },
    ball(b) { balls.ball(b); },
    update(dt, a = app) {
      if (gone) return; if (a?.paused) dt = 0; fx.update(dt, a);
      const m = engine.camera.matrixWorld.elements; if (dt > 0) for (let i = 0; i < 16; i++) { const v = a?.views?.[i]; if (v) person(i, v, dt, m[12], m[13], m[14]); else who[i].on = false; }
      for (const l of later) if (l.t > 0 && (l.t -= dt) <= 0) {     // down they go
        const x = l.x + l.dx * .75, z = l.z + l.dz * .75, y = ground(x, z); a?.stage?.snow?.stamp?.(x, z, .82, .07, l.dx, l.dz, 'body');
        for (let k = fx.n(22), n = k; k > 0; k--) { const q = k / n * TAU + rnd() * .3, w = span(1.4, 3.8); fx.dust(x + Math.sin(q) * .35, y + .08, z + Math.cos(q) * .35, Math.sin(q) * w, span(.3, 1.2), Math.cos(q) * w, span(.7, 1.3), .10, span(.36, .66), 3.2, .3, .5); }
        for (let k = fx.n(18); k > 0; k--) { const q = rnd() * TAU, w = span(.8, 3.2); fx.lump(x + Math.sin(q) * .3, y + .05, z + Math.cos(q) * .3, Math.sin(q) * w, span(1.2, 3.2), Math.cos(q) * w, 1.3, span(.008, .026), .7); }
      }
      balls.update(dt, a); patches.update(); rings.update(dt, a);
    },
    clear() { fresh(); fx.clear(); },
    stats: () => ({ calls: group.children.filter(o => o.visible).length + (balls.meshes[0].visible ? 1 : 0), time: fx.time }),
    dispose() { if (gone) return; gone = true; off?.(); fx.dispose(); balls.dispose(); patches.dispose(); pockets.dispose(); rings.dispose(); group.removeFromParent(); },
  };
  return api;
}
