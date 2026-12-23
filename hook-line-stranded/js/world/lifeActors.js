// Behaviour. An actor owns some animals and writes them into their herds every frame: actor.update(dt, t).
// env (from life.js): { ctx, loc, h(x,z), wave(x,z), player, blocked(x,z,r), spots(n,lo,hi,opts), rnd, herd(name), puffs, perches }
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, TAU } from '../core/util.js';
import * as A from './lifePose.js';

const { sin, cos, hypot, atan2, max, min, PI } = Math;
const wrap = a => a - TAU * Math.round(a / TAU);
const V = new THREE.Vector3();
const slope = (env, x, z, yaw, d) => { const s = sin(yaw), c = cos(yaw); return [atan2(env.h(x + s * d, z + c * d) - env.h(x - s * d, z - c * d), 2 * d), atan2(env.h(x - c * d, z + s * d) - env.h(x + c * d, z - s * d), 2 * d)]; };

// ---- birds ---------------------------------------------------------------------------------------------------------
const BIRD = { // v cruise m/s, hz wingbeat, glide share, feet = body height above the perch, turn rad/s
  gull: { v: 7.5, hz: 2.9, glide: 0.68, feet: 0.17, turn: 0.75, walk: 0.32 },
  frigate: { v: 7, hz: 2.0, glide: 0.93, feet: 0.2, turn: 0.38 },
  puffin: { v: 13, hz: 8, glide: 0, feet: 0.12, turn: 0.8, walk: 0.18 },
  heron: { v: 8, hz: 2.1, glide: 0.12, feet: 0.52, turn: 0.6, walk: 0.22 },
};
export function flock(env, name, n, o = {}) {
  const kind = name === 'egret' ? 'heron' : name, S = BIRD[kind], fly = env.herd(name + 'Fly'), sit = o.perches === false ? null : env.herd(name), r = env.rnd;
  const birds = [];
  const size = () => (o.size || 1) * (0.94 + r() * 0.12);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, R = lerp(o.r0 ?? 14, o.r1 ?? 40, r());
    birds.push({ mode: 'fly', x: (o.cx || 0) + cos(a) * R, z: (o.cz || 0) + sin(a) * R, y: lerp(o.y0 ?? 8, o.y1 ?? 20, r()), yaw: r() * TAU, pitch: 0, roll: 0, ph: r() * TAU, flap: 0, beat: r() * 4, on: true, R, dir: r() < 0.5 ? 1 : -1, alt: lerp(o.y0 ?? 8, o.y1 ?? 20, r()), sz: size(), timer: 4 + r() * 24, shade: 0.93 + r() * 0.1, look: 0, lookT: 0, pit: 0, pitT: 0, idle: 0, wander: r() * 99, dip: 0, spread: 0, start: i < (o.sitting ?? n * 0.5) });
  }
  const sat = env.sat ||= new Set(), elbow = kind === 'heron' ? 2.2 : 0.7; // one bird to a perch, and room round it
  // two of the flock always wheel low where a new arrival is looking
  if (sit && !o.ownPerches && kind !== 'heron') birds.filter(b => !b.start).slice(0, 2).forEach((b, i) => { b.hx = env.view.x + (i ? 4 : -4); b.hz = env.view.z + 2; b.R = 7 + i * 3; b.timer = 50 + r() * 50; b.alt = b.y = 4.6 + i * 1.2; const a = r() * TAU; b.x = b.hx + sin(a) * b.R; b.z = b.hz + cos(a) * b.R; });
  const free = p => { if (p.bird) return false; for (const q of sat) if (Math.abs(p.y - q.y) < 1 && hypot(p.x - q.x, p.z - q.z) < Math.max(elbow, q.elbow)) return false; return true; };
  const claim = (b, far) => { const list = o.perches === false ? [] : (o.ownPerches || env.perches); let best = null, score = 1e9;
    for (let k = 0; k < (far ? 22 : 9) && list.length; k++) { const p = list[Math.floor(r() * list.length)]; if (!free(p)) continue; const dp = hypot(p.x - env.player.x, p.z - env.player.z); if (dp < (o.shy ?? 4) + 2) continue; const d = (far ? hypot(p.x - env.view.x, p.z - env.view.z) : hypot(p.x - b.x, p.z - b.z)) + r() * 12; if (d < score) { score = d; best = p; } }
    if (best) { best.bird = b; best.elbow = elbow; sat.add(best); } return best; };
  const settle = (b, p) => { b.mode = 'sit'; b.p = p; b.x = p.x; b.y = p.y; b.z = p.z; b.yaw = p.yaw ?? r() * TAU; b.timer = (o.stay ?? 22) * (0.5 + r()); b.idle = 0; b.walk = 0; b.gx = b.x; b.gz = b.z; b.act = 1 + r() * 4; b.strike = 0; };
  const leave = b => { b.p.bird = null; sat.delete(b.p); b.mode = 'fly'; b.jump = 0.9; b.y += S.feet; b.timer = (o.fly ?? 24) * (0.6 + r()); b.speed = 2; b.beat = 3; b.on = true; b.flap = 1; b.fold = 1; b.pitch = 0.5; const a = atan2(b.x - env.player.x, b.z - env.player.z); if (hypot(b.x - env.player.x, b.z - env.player.z) < 9) b.yaw = a + (r() - 0.5); };
  return {
    birds,
    update(dt, t) {
      const cx = o.follow ? env.ctx.camera.position.x : o.cx || 0, cz = o.follow ? env.ctx.camera.position.z : o.cz || 0;
      for (const b of birds) {
        if (b.start && sit && !env.casting) { const p = claim(b, true); if (p) { settle(b, p); b.start = false; } else if (t - env.t0 > 9) b.start = false; }
        const dp = hypot(b.x - env.player.x, b.z - env.player.z);
        if (b.mode === 'sit') {
          b.timer -= dt; b.act -= dt;
          if (dp < (o.shy ?? 4) && Math.abs(b.y - env.player.y) < 4 || b.timer < 0) { leave(b); continue; }
          // look about; now and then stroll, preen, stretch or (herons) strike
          if (b.act < 0) {
            const q = r(); b.act = 0.7 + r() * 2.6; b.preen = 0;
            if (dp < (o.shy ?? 4) * 2.2) b.lookT = clamp(wrap(atan2(env.player.x - b.x, env.player.z - b.z) - b.yaw), -1.5, 1.5);
            else if (o.stalk && q < 0.14) { b.strike = 1; b.act = 2.5; b.lookT = 0; }
            else if (q < 0.55) { b.lookT = (r() - 0.5) * 2.6; b.pitT = (r() - 0.6) * 0.4; }
            else if (q < 0.68 && !o.stalk) { b.preen = 1; b.lookT = r() < 0.5 ? 2.1 : -2.1; b.pitT = 0.55; b.act = 2 + r() * 2; }
            else if (b.p.walk && S.walk) { for (let k = 0; k < 5; k++) { const a = b.yaw + (r() - 0.5) * 2.4, d = 0.4 + r() * 1.6, x = b.x + sin(a) * d, z = b.z + cos(a) * d, y = env.h(x, z); if (hypot(x - b.p.x, z - b.p.z) < 3.5 && y > b.p.walk[0] && y < b.p.walk[1] && !env.blocked(x, z, 0.2) && !(o.stalk && env.reedy(x, z, 1.3))) { b.gx = x; b.gz = z; b.act = 5; b.lookT = 0; b.pitT = 0; break; } } }
          }
          const gd = hypot(b.gx - b.x, b.gz - b.z); let amp = 0;
          if (gd > 0.04) { const want = atan2(b.gx - b.x, b.gz - b.z), da = wrap(want - b.yaw); b.yaw += clamp(da, -2.4 * dt, 2.4 * dt); if (Math.abs(da) < 0.6) { const st = min(gd, S.walk * dt); b.x += sin(b.yaw) * st; b.z += cos(b.yaw) * st; b.y = env.h(b.x, b.z); } amp = 0.42; b.walk += dt * S.walk * (kind === 'heron' ? 14 : 34); }
          b.look = damp(b.look, b.lookT, 9, dt); b.pit = damp(b.pit, b.pitT, 7, dt); b.strike = max(0, b.strike - dt / 1.4);
          const st = b.strike > 0 ? smooth(0, 0.12, 1 - b.strike) * smooth(1, 0.35, 1 - b.strike) : 0, bob = kind === 'heron' ? 0.03 * sin(b.walk) * (amp ? 1 : 0) : 0.05 * sin(b.walk * 2) * (amp ? 1 : 0);
          if (st > 0.9 && !b.hit) { b.hit = true; env.ctx.fx?.ripple?.(V.set(b.x + sin(b.yaw) * 0.55, 0, b.z + cos(b.yaw) * 0.55), 0.4); } if (!b.strike) b.hit = false;
          A.percher(sit, { yaw: b.look, pitch: b.pit + (b.preen ? 0.12 * sin(t * 14 + b.wander) : 0), breathe: sin(t * 2.4 + b.wander), walk: b.walk, amp, neck: bob + st * 1.15 + (o.stalk ? 0.12 : 0), lean: (kind === 'heron' ? 0.05 + st * 0.42 : 0) + (b.preen ? 0.06 : 0), tail: b.preen ? 0.1 * sin(t * 9) : 0 });
          sit.put(b.x, b.y, b.z, b.yaw, 0, 0, b.sz, b.shade, b.shade, b.shade);
          continue;
        }
        // --- in the air
        b.timer -= dt; b.jump = max(0, (b.jump || 0) - dt); b.speed = b.speed ?? S.v; b.fold = max(0, (b.fold || 0) - dt * 4);
        let vy = 0, drop = 0, wantYaw, near = 0;
        if (b.mode === 'land') {
          const p = b.p, dx = p.x - b.x, dy = p.y + S.feet * b.sz - b.y, dz = p.z - b.z, d2 = hypot(dx, dz), d = hypot(d2, dy);
          if (hypot(p.x - env.player.x, p.z - env.player.z) < (o.shy ?? 4)) { p.bird = null; b.mode = 'fly'; b.timer = 8 + r() * 10; }
          near = smooth(9, 1.2, d); wantYaw = atan2(dx, dz); b.speed = damp(b.speed, clamp(d * 0.95, 0.9, S.v), 3, dt);
          if (d < 14) { const st = min(1, b.speed * dt / d); b.x += dx * st; b.z += dz * st; b.y += dy * st; b.yaw += clamp(wrap(wantYaw - b.yaw), -3 * dt, 3 * dt); b.pitch = damp(b.pitch, near * 0.75, 5, dt); b.roll = damp(b.roll, 0, 4, dt); drop = near; if (d < 0.07) { settle(b, p); b.yaw = wantYaw; continue; } }
          else { vy = clamp((p.y + 2 + d2 * 0.12 - b.y) * 0.5, -3, 2); }
          if (d < 14) wantYaw = null;
        } else {
          const ox = b.hx ?? cx, oz = b.hz ?? cz, a = atan2(b.x - ox, b.z - oz) + b.dir * 0.7, R = b.R + (b.hx === undefined ? 6 : 2.5) * sin(t * 0.13 + b.wander), tx = ox + sin(a) * R, tz = oz + cos(a) * R;
          wantYaw = atan2(tx - b.x, tz - b.z) + 0.3 * sin(t * 0.31 + b.wander * 3);
          let ty = b.alt + 1.8 * sin(t * 0.21 + b.wander);
          if (o.dip && b.dip <= 0 && b.timer > 6 && r() < dt * 0.018 && env.h(b.x, b.z) < -1.2) b.dip = 6;
          if (b.dip > 0) { b.dip -= dt; ty = b.dip > 2.6 ? 0.22 : b.alt; if (b.y < 0.5 && !b.wet) { b.wet = true; env.ctx.fx?.splash?.(V.set(b.x, 0, b.z), 0.35); } if (b.dip <= 0) b.wet = false; }
          const ground = max(0, env.h(b.x + sin(b.yaw) * 8, b.z + cos(b.yaw) * 8)) + (b.dip > 0 ? 0 : 5); ty = max(ty, b.dip > 0 ? 0.2 : ground);
          vy = clamp((ty - b.y) * (b.dip > 0 ? 1.3 : 0.45), -4.2, 2.2); b.speed = damp(b.speed, S.v, 0.9, dt);
          if (b.jump > 0) vy = max(vy, 2.4);
          if (b.timer < 0) { const p = sit && claim(b, false); if (p) { b.mode = 'land'; b.p = p; } else b.timer = 6 + r() * 10; }
        }
        if (wantYaw !== undefined && wantYaw !== null) {
          const rate = clamp(wrap(wantYaw - b.yaw) * 1.2, -S.turn, S.turn); b.rate = damp(b.rate || 0, rate, 2.2, dt); b.yaw += b.rate * dt;
          b.roll = damp(b.roll, Math.atan(b.speed * b.rate / 9.8) * 1.25, 3, dt); b.vy = damp(b.vy || 0, vy, 2.2, dt); b.pitch = damp(b.pitch, atan2(b.vy, b.speed) * 0.8 + (b.jump > 0 ? 0.35 : 0), 4, dt);
          b.x += sin(b.yaw) * b.speed * dt; b.z += cos(b.yaw) * b.speed * dt; b.y += b.vy * dt;
        }
        b.beat -= dt; if (b.beat < 0) { b.on = r() > S.glide; b.beat = b.on ? 1.2 + r() * 2.2 : 2 + r() * 5; }
        const need = S.glide === 0 || b.on || (b.vy || 0) > 0.5 || b.jump > 0 || near > 0.1, cl = clamp((b.vy || 0) * 0.15, 0, 0.35);
        b.flap = damp(b.flap, need ? 0.72 + cl + near * 0.25 : 0, need ? 5 : 2.2, dt); b.ph += dt * TAU * S.hz * (0.85 + 0.35 * (b.jump > 0 ? 1 : cl + near * 0.4)) * (0.25 + 0.75 * smooth(0, 0.3, b.flap));
        const heave = -0.03 * sin(b.ph) * b.flap * (kind === 'heron' ? 1.6 : 1);
        A.flyer(fly, kind, { ph: b.ph, flap: b.flap, fold: b.fold * 0.7, drop, spread: near, head: -b.pitch * 0.3 + 0.1, tail: -b.pitch * 0.2 });
        fly.put(b.x, b.y + heave, b.z, b.yaw, b.pitch, b.roll, b.sz, b.shade, b.shade, b.shade);
      }
    },
    dispose() { for (const b of birds) if (b.p) b.p.bird = null; },
  };
}

// ---- crabs ---------------------------------------------------------------------------------------------------------
export function crabs(env, name, n, { lo = 0.03, hi = 1.1, size = [0.75, 1.25], burrow = true } = {}) {
  const H = env.herd(name), r = env.rnd, list = env.spots(n, lo, hi, { clear: 0.35 }).map(p => ({ ...p, y: p.y, dir: r() * TAU, side: r() < 0.5 ? 1 : -1, yaw: r() * TAU, gait: r(), amp: 0, v: 0, mode: 'feed', timer: r() * 5, sz: lerp(size[0], size[1], r()), sink: 0, claw: 0, tint: 0.85 + r() * 0.3, ph: r() * 9 }));
  for (const c of list) { c.off = true; env.check(c, good => { if (good) c.off = false; else list.splice(list.indexOf(c), 1); }); }
  const ok = (x, z) => { const y = env.h(x, z); return y > lo - 0.12 && y < hi + 0.5 && !env.blocked(x, z, 0.12); };
  return {
    list,
    update(dt, t) {
      for (const c of list) {
        const dx = c.x - env.player.x, dz = c.z - env.player.z, d = hypot(dx, dz);
        c.timer -= dt;
        if (c.off || d > 70) continue;
        if (c.mode === 'hide') { // under the sand; comes back up when it is quiet
          c.sink = min(1, c.sink + dt * 1.6);
          if (c.sink >= 1) { if (c.timer < 0 && d > 5) { c.mode = 'feed'; c.timer = 3; } else if (c.timer < -20) { const p = env.spots(1, lo, hi, { clear: 0.35 })[0]; if (p) { c.x = p.x; c.z = p.z; } c.timer = 2; } continue; }
        } else c.sink = max(0, c.sink - dt * 0.9);
        const speedy = env.player.speed > 0.5 ? 1 : 0.55;
        if (c.mode !== 'hide' && d < 3.4 * speedy + 0.4 && c.mode !== 'flee') { c.mode = 'flee'; c.timer = 1.1 + r() * 1.2; c.dir = atan2(dx, dz) + (r() - 0.5) * 0.9; c.side = r() < 0.5 ? 1 : -1; c.runs = (c.runs || 0) + 1; }
        if (c.mode === 'flee' && c.timer < 0) { if (d < 2.6 && burrow && env.h(c.x, c.z) > 0.05) { c.mode = 'hide'; c.timer = 6 + r() * 9; } else if (d < 3) { c.timer = 0.8; c.dir = atan2(dx, dz) + (r() - 0.5); } else { c.mode = 'guard'; c.timer = 1 + r() * 1.6; } }
        else if (c.timer < 0) { if (c.mode === 'feed' || c.mode === 'guard') { c.mode = r() < 0.6 ? 'walk' : 'feed'; c.dir = r() * TAU; c.side = r() < 0.5 ? 1 : -1; c.timer = c.mode === 'walk' ? 0.6 + r() * 1.8 : 2 + r() * 5; } else if (c.mode === 'walk') { c.mode = 'feed'; c.timer = 2 + r() * 6; } }
        const want = c.mode === 'flee' ? 1.75 : c.mode === 'walk' ? 0.28 : 0; c.v = damp(c.v, want, 12, dt);
        if (c.v > 0.01) {
          let nx = c.x + sin(c.dir) * c.v * dt, nz = c.z + cos(c.dir) * c.v * dt;
          if (ok(nx, nz)) { c.x = nx; c.z = nz; } else { c.dir += (c.side * 1.3 + r() * 0.4); }
          // sideways: the body's +X (or -X) side leads
          c.yaw += clamp(wrap(c.dir - c.side * PI / 2 - c.yaw), -9 * dt, 9 * dt); c.gait += c.v * dt / (0.075 * c.sz) * 0.5;
        } else if (c.mode === 'guard') c.yaw += clamp(wrap(atan2(-dx, -dz) - c.yaw), -5 * dt, 5 * dt);
        c.amp = damp(c.amp, c.v > 0.05 ? min(1, 0.6 + c.v) : 0, 14, dt); c.claw = damp(c.claw, c.mode === 'guard' ? 1 : 0, 7, dt);
        const [p, q] = slope(env, c.x, c.z, c.yaw, 0.06), y = env.h(c.x, c.z);
        A.crabWalk(H, { gait: c.gait, amp: c.amp, claw: c.claw, feed: c.mode === 'feed' ? 1 : 0, t: t + c.ph });
        H.put(c.x, y - c.sink * 0.085 * c.sz + 0.002 * c.amp * Math.abs(sin(c.gait * 12.6)), c.z, c.yaw, p + c.sink * 0.3, q, c.sz, c.tint, c.tint, c.tint);
      }
    },
  };
}

// ---- swimmers ------------------------------------------------------------------------------------------------------
// Wanders inside a band of water depth, turning away from shallows, posts and the far edge.
export function swimmer(env, { lo, hi, range, speed, turn = 0.6, x, z, probe = 4 }) {
  const s = { x, z, yaw: env.rnd() * TAU, rate: 0, n: env.rnd() * 99, speed };
  const cost = a => { const px = s.x + sin(a) * probe, pz = s.z + cos(a) * probe, d = -env.h(px, pz); return max(0, lo - d) * 3 + max(0, d - hi) + max(0, hypot(px, pz) - range) + (env.blocked(px, pz, 0.7) ? 3 : 0); };
  s.step = (dt, t, k = 1) => {
    let want = turn * 0.45 * (sin(t * 0.23 + s.n) + sin(t * 0.61 + s.n * 2));
    if (cost(s.yaw) > 0) { const l = cost(s.yaw + 0.9), rr = cost(s.yaw - 0.9); want = l <= rr ? turn : -turn; if (Math.abs(l - rr) < 1e-3) want = turn * (s.n % 2 < 1 ? 1 : -1); }
    s.rate = damp(s.rate, want, 2, dt); s.yaw += s.rate * dt; s.x += sin(s.yaw) * s.speed * k * dt; s.z += cos(s.yaw) * s.speed * k * dt; s.depth = -env.h(s.x, s.z);
  };
  return s;
}
export function turtle(env, n = 1) {
  const H = env.herd('turtle'), list = env.spots(n, -4.5, -1.6, { wet: true, range: env.R * 1.5 }).map(p => ({ s: swimmer(env, { lo: 1.4, hi: 6, range: env.R * 1.55, speed: 0.55, x: p.x, z: p.z }), y: -1, ph: env.rnd() * 9, up: 5 + env.rnd() * 12, sz: 0.85 + env.rnd() * 0.3 }));
  return { list, update(dt, t) {
    for (const k of list) {
      k.up -= dt; if (k.up < -7) k.up = 16 + env.rnd() * 16; const air = k.up < 0;
      k.s.step(dt, t, air ? 0.6 : 1); const want = air ? env.wave(k.s.x, k.s.z) - 0.13 : max(-k.s.depth + 0.55, -1.7), py = k.y; k.y = damp(k.y, want, 0.55, dt);
      const vy = dt ? (k.y - py) / dt : 0; k.ph += dt * (air ? 1.4 : 2.2);
      if (air && k.y > -0.22 && !k.puff) { k.puff = true; env.ctx.fx?.ripple?.(V.set(k.s.x, 0, k.s.z), 1); } if (!air) k.puff = false;
      A.turtleSwim(H, { ph: k.ph, amp: air ? 0.5 : 0.9, yaw: k.s.rate * 0.8, pitch: air ? 0.45 : 0.05 });
      H.put(k.s.x, k.y + 0.02 * sin(k.ph), k.s.z, k.s.yaw, clamp(vy * 0.9, -0.5, 0.5), k.s.rate * 0.7, k.sz);
    }
  } };
}
export function rays(env, n = 1) {
  const H = env.herd('ray'), list = env.spots(n, -4, -1.3, { wet: true, range: env.R * 1.4 }).map(p => ({ s: swimmer(env, { lo: 1.1, hi: 4.5, range: env.R * 1.5, speed: 1.05, x: p.x, z: p.z }), y: -1, ph: env.rnd() * 9, sz: 0.75 + env.rnd() * 0.35 }));
  return { list, update(dt, t) { for (const k of list) { k.s.step(dt, t); const py = k.y; k.y = damp(k.y, max(-k.s.depth + 0.5, -2.2) + 0.12 * sin(t * 0.5 + k.ph), 0.9, dt); k.ph += dt * 3; A.raySwim(H, { ph: k.ph, amp: 0.75 + 0.2 * sin(t * 0.4), turn: k.s.rate }); H.put(k.s.x, k.y, k.s.z, k.s.yaw, dt ? clamp((k.y - py) / dt * 0.5, -0.3, 0.3) : 0, k.s.rate * 0.9, k.sz); } } };
}
export function gators(env, n = 1) {
  const H = env.herd('gator'), list = env.spots(n, -3.5, -0.9, { wet: true, range: env.R * 1.3, far: 11 }).map(p => ({ s: swimmer(env, { lo: 0.75, hi: 5, range: env.R * 1.35, speed: 0.3, turn: 0.25, x: p.x, z: p.z, probe: 3.4 }), y: -0.6, ph: env.rnd() * 9, rest: 0, sz: 0.95 + env.rnd() * 0.3 }));
  return { list, update(dt, t) {
    for (const k of list) {
      const d = hypot(k.s.x - env.player.x, k.s.z - env.player.z), drift = 0.5 + 0.5 * sin(t * 0.11 + k.ph); k.down = d < 6 ? 5 : max(0, (k.down || 0) - dt);
      const go = k.down > 0 ? 1.4 : smooth(0.35, 0.7, drift); k.s.step(dt, t, go); k.ph += dt * (0.5 + go * 1.9);
      k.y = damp(k.y, env.wave(k.s.x, k.s.z) + (k.down > 0 ? -0.8 : -0.004), k.down > 0 ? 0.8 : 0.5, dt);
      if (go > 0.6 && k.down <= 0 && (k.rip = (k.rip || 0) - dt) < 0) { k.rip = 2.4; env.ctx.fx?.ripple?.(V.set(k.s.x + sin(k.s.yaw) * 1.3, 0, k.s.z + cos(k.s.yaw) * 1.3), 0.5); }
      A.gatorSwim(H, { ph: k.ph, amp: 0.25 + 0.75 * go, yaw: k.s.rate * 0.6 }); H.put(k.s.x, k.y, k.s.z, k.s.yaw, 0, 0, k.sz);
    }
  } };
}
export function seals(env, n = 3, swimmers = 2) {
  const H = env.herd('seal'), r = env.rnd, given = env.hint('haulouts'), spots = given?.length ? given : env.spots(n, 0.06, 0.55, { clear: 1, far: 7 });
  const list = spots.slice(0, n).map(p => ({ ...p, home: p, mode: 'lie', yaw: p.yaw ?? r() * TAU, sz: 0.9 + r() * 0.25, look: 0, lookT: 0, lift: 0, liftT: 0, act: r() * 3, ph: r() * 9, tint: 0.82 + r() * 0.3 }));
  for (const p of env.spots(swimmers, -7, -1.8, { wet: true, range: env.R * 1.35 })) list.push({ mode: 'swim', s: swimmer(env, { lo: 1.5, hi: 14, range: env.R * 1.4, speed: 0.7, x: p.x, z: p.z }), y: -1.5, timer: r() * 6, up: true, sz: 0.9 + r() * 0.25, ph: r() * 9, look: 0, lookT: 0, act: 1, tint: 0.8 + r() * 0.3 });
  return { list, update(dt, t) {
    for (const k of list) {
      const px = k.s ? k.s.x : k.x, pz = k.s ? k.s.z : k.z, d = hypot(px - env.player.x, pz - env.player.z); k.act -= dt;
      const toPlayer = clamp(wrap(atan2(env.player.x - px, env.player.z - pz) - (k.s ? k.s.yaw : k.yaw)), -1.1, 1.1);
      k.look = damp(k.look, k.lookT, 3.5, dt);
      if (k.mode === 'lie') {
        if (k.act < 0) { k.act = 1.5 + r() * 5; k.lookT = d < 11 ? toPlayer : (r() - 0.5) * 1.6; k.liftT = d < 11 ? 1 : r() < 0.4 ? 0.9 : r() < 0.6 ? 0.1 : 0; k.feet = r() < 0.4 ? 1 : 0; k.scr = r() < 0.25 ? 1 : 0; }
        k.lift = damp(k.lift, k.liftT, 2.4, dt); if (d < 3.6 && !given) { k.mode = 'go'; k.tries = 0; }
        const [p, q] = slope(env, k.x, k.z, k.yaw, 0.45), y = k.home.y ?? env.h(k.x, k.z);
        A.sealLying(H, { breathe: sin(t * 1.5 + k.ph), lift: k.lift, yaw: k.look, pitch: k.lift < 0.2 ? 0.12 : 0, feet: k.feet ? sin(t * 2.2 + k.ph) : 0, scratch: k.scr ? 0.6 + 0.4 * sin(t * 6) : 0 });
        H.put(k.x, y - 0.012, k.z, k.yaw, given ? 0 : p, given ? 0 : q, k.sz, k.tint, k.tint, k.tint);
      } else if (k.mode === 'go') { // bounce down to the water
        const e = 0.6, gx = env.h(k.x + e, k.z) - env.h(k.x - e, k.z), gz = env.h(k.x, k.z + e) - env.h(k.x, k.z - e), want = atan2(-gx, -gz); k.yaw += clamp(wrap(want - k.yaw), -2.5 * dt, 2.5 * dt); k.ph += dt * 9;
        const hop = max(0, sin(k.ph)), v = 0.5 + 1.2 * hop; k.x += sin(k.yaw) * v * dt; k.z += cos(k.yaw) * v * dt; const y = env.h(k.x, k.z);
        const [p] = slope(env, k.x, k.z, k.yaw, 0.45); A.sealLying(H, { lift: 0.4 + 0.6 * hop }); H.put(k.x, max(y, -0.32) + 0.05 * hop, k.z, k.yaw, p * smooth(-0.6, 0, y) + 0.08 * sin(k.ph), 0, k.sz, k.tint, k.tint, k.tint);
        k.tries += dt; if (y < -0.9 || k.tries > 14) { env.ctx.fx?.splash?.(V.set(k.x, 0, k.z), 0.9); k.mode = 'swim'; k.s = swimmer(env, { lo: 1.5, hi: 14, range: env.R * 1.4, speed: 0.7, x: k.x, z: k.z }); k.s.yaw = k.yaw; k.y = -0.6; k.up = false; k.timer = 4 + r() * 4; }
      } else { // only the head shows, bottling, then it slips under
        k.timer -= dt; if (k.timer < 0) { k.up = !k.up; k.timer = k.up ? 7 + r() * 9 : 4 + r() * 6; if (!k.up) env.ctx.fx?.ripple?.(V.set(k.s.x, 0, k.s.z), 0.8); }
        k.s.step(dt, t, k.up ? 0.25 : 1.8); k.y = damp(k.y, k.up ? env.wave(k.s.x, k.s.z) : -1.7, k.up ? 1.6 : 1.2, dt); if (k.act < 0) { k.act = 1.5 + r() * 3; k.lookT = d < 26 ? toPlayer : (r() - 0.5) * 2; }
        if (k.y < -1.5) continue; const up = smooth(-1.4, -0.1, k.y), a = 0.95 * up;
        A.sealLying(H, { yaw: k.look, pitch: 0.75 * up }); H.put(k.s.x - sin(k.s.yaw) * 0.25, k.y - 0.57 * k.sz * up + 0.02 * sin(t * 1.3 + k.ph), k.s.z - cos(k.s.yaw) * 0.25, k.s.yaw, a, 0, k.sz, k.tint * 0.55, k.tint * 0.55, k.tint * 0.55, 0.5);
      }
    }
  } };
}

// ---- the horizon ---------------------------------------------------------------------------------------------------
export function dolphins(env, n = 4, { dist = 60, follow = false, first = 6 } = {}) {
  const H = env.herd('dolphin'), r = env.rnd, pod = []; let wait = first, on = 0, cx = 0, cz = 0, yaw = 0;
  for (let i = 0; i < n; i++) pod.push({ ox: (i % 2 ? 1 : -1) * (1.2 + (i >> 1) * 1.7) + r(), oz: -i * 1.6 + r() * 1.5, ph: r() * TAU, leap: 0, sz: 0.85 + r() * 0.35, y: -2, hz: 0.3 + r() * 0.05 });
  return { pod, call() { wait = 0; }, update(dt, t) {
    if (on <= 0) { wait -= dt; if (wait > 0) return; on = 30 + r() * 20; const c = env.ctx.camera.position, side = r() < 0.5 ? 1 : -1, bx = follow ? c.x : 0, bz = follow ? c.z : env.seaZ; const D = dist * (0.85 + r() * 0.5); cx = bx - side * 75; cz = bz + (follow && r() < 0.5 ? -D : D); yaw = side * (PI / 2) + (r() - 0.5) * 0.3; }
    on -= dt; if (on <= 0) wait = 25 + r() * 45;
    const v = 5.2; cx += sin(yaw) * v * dt; cz += cos(yaw) * v * dt; yaw += 0.02 * sin(t * 0.2) * dt;
    const show = smooth(0, 4, on); let any = false;
    for (const d of pod) {
      const w = TAU * d.hz, px = d.ph; d.ph += dt * w; const s = sin(d.ph), x = cx + cos(yaw) * d.ox + sin(yaw) * d.oz, z = cz - sin(yaw) * d.ox + cos(yaw) * d.oz;
      if (Math.floor((px + PI / 2) / TAU) !== Math.floor((d.ph + PI / 2) / TAU)) d.leap = r() < 0.2 ? 1.5 + r() * 0.7 : 0; // chosen at the bottom of the arc
      const amp = 0.62 + d.leap, y = -0.42 + (s > 0 ? amp : 0.8) * s - (1 - show) * 3, vy = (s > 0 ? amp : 0.8) * cos(d.ph) * w;
      if (env.h(x, z) > -2.5) continue; any = true;
      if ((d.y + 0.1) * (y + 0.1) < 0) env.ctx.fx?.splash?.(V.set(x + sin(yaw) * 0.6, 0, z + cos(yaw) * 0.6), y < d.y ? 0.7 + d.leap * 0.7 : 0.45);
      if (d.y < 0 && y >= 0) for (let i = 0; i < 4; i++) env.puffs.emit(x + sin(yaw) * 0.6, 0.35, z + cos(yaw) * 0.6, (r() - 0.5) * 0.4, 1.7 + r(), (r() - 0.5) * 0.4, 0.3, 0.7, 2);
      d.y = y; if (y < -2.2) continue;
      A.cetacean(H, { ph: d.ph * 2, amp: 0.7, arch: s > 0 ? 0.32 * s : -0.1 }); H.put(x, y + env.wave(x, z), z, yaw, atan2(vy, v) * 1.15, 0.08 * sin(d.ph * 0.5), d.sz);
    }
    if (!any && on > 8 && hypot(cx, cz) > 260) on = 3;
  } };
}
export function whale(env, { dist = 190, first = 14, follow = false } = {}) {
  const H = env.herd('whale'), r = env.rnd, st = { mode: 'away', timer: first, x: 0, z: 0, yaw: 0, t: 0 };
  const spray = (x, z, n, s) => { for (let i = 0; i < n; i++) { const a = r() * TAU, q = r(); env.puffs.emit(x + cos(a) * s * q * 0.5, 0.2, z + sin(a) * s * q * 0.5, cos(a) * s * (0.5 + q), s * (0.7 + r() * 1.1), sin(a) * s * (0.5 + q), s * (0.25 + 0.3 * r()), 1.6 + r() * 1.2, 7); }
    for (let i = 0; i < n; i++) { const a = r() * TAU, q = 0.4 + r(); env.puffs.emit(x + cos(a) * s * 0.3, 0.3, z + sin(a) * s * 0.3, cos(a) * s * q, s * (1 + r() * 1.5), sin(a) * s * q, s * 0.05, 1.8 + r(), 8.5); } };
  return { st, call(kind) { st.mode = 'away'; st.timer = 0; st.force = kind; }, update(dt, t) {
    st.timer -= dt; st.t += dt;
    if (st.mode === 'away') { if (st.timer > 0) return; const c = env.ctx.camera.position, a = (r() - 0.5) * 1.5, D = dist * (0.8 + r() * 0.6); st.x = (follow ? c.x : 0) + sin(a) * D; st.z = (follow ? c.z : env.seaZ) + cos(a) * D; st.yaw = (r() < 0.5 ? 1 : -1) * PI / 2 + (r() - 0.5) * 0.7; st.mode = (st.force || (r() < 0.3 ? 'breach' : 'blow')) === 'breach' ? 'breach' : 'blow'; st.force = null; st.t = 0; st.n = 0; st.blown = -1; st.total = 3 * 8.5; }
    const s = sin(st.yaw), c = cos(st.yaw);
    if (st.mode === 'blow') { // three slow breaths, then the flukes go up
      st.x += s * 1.7 * dt; st.z += c * 1.7 * dt; const k = Math.floor(st.t / 8.5), u = (st.t % 8.5) / 8.5;
      if (k < 3) {
        const a = sin(u * PI), y = -2.1 + 1.55 * a, p = 0.16 * cos(u * PI);
        if (u > 0.3 && st.blown !== k) st.blown = k, st.jet = 1.1;
        if ((st.jet = (st.jet || 0) - dt) > 0) for (let i = 0; i < 3; i++) env.puffs.emit(st.x + s * 4.2, 0.6, st.z + c * 4.2, (r() - 0.5) * 0.9 + 0.5, 7.5 + r() * 3.5, (r() - 0.5) * 0.9, 1.0 + r() * 0.5, 2 + r(), 4.4);
        A.cetacean(H, { ph: u * TAU, amp: 0.35, arch: 0.5 * smooth(0.35, 0.9, u) }); H.put(st.x, y, st.z, st.yaw, p, 0, 1, 1, 1, 1, 0.6);
      } else {
        const q = clamp((st.t - 25.5) / 8), dive = smooth(0, 0.8, q), p = -1.25 * smooth(0, 0.45, q); // nose down, tail follows it over
        A.cetacean(H, { ph: 0, amp: 0, arch: 0.75 * smooth(0, 0.25, q) * (1 - 0.75 * smooth(0.35, 0.6, q)) }); H.put(st.x, -0.9 - 2.2 * smooth(0, 0.5, q) - 9 * smooth(0.45, 1, dive * q), st.z, st.yaw, p, 0, 1, 1, 1, 1, 0.6);
        if (q > 0.35 && q < 0.7 && r() < 0.3) env.puffs.emit(st.x - s * 2, 2.5, st.z - c * 2, r() - 0.5, -0.5, r() - 0.5, 0.35, 0.8, 7);
        if (q >= 1) { st.mode = 'away'; st.timer = 40 + r() * 50; }
      }
    } else { // breach: 3.4 s from rush to crash
      const u = st.t / 3.4, y = -9 + 41 * u - 34 * u * u, p = lerp(1.25, 0.12, smooth(0.25, 1, u)); st.x += s * 2.4 * dt; st.z += c * 2.4 * dt;
      if (u > 0.16 && st.n < 1) { st.n = 1; spray(st.x, st.z, 26, 3); } if (u > 0.84 && st.n < 2) { st.n = 2; spray(st.x, st.z, 110, 6.5); spray(st.x + s * 4, st.z + c * 4, 70, 5); env.ctx.fx?.splash?.(V.set(st.x, 0, st.z), 5); }
      A.cetacean(H, { ph: u * 4, amp: 0.4, arch: -0.35 * sin(u * PI), fin: -0.5 * sin(u * PI) }); H.put(st.x, max(y, -9), st.z, st.yaw, p, 1.5 * smooth(0.2, 0.9, u), 1, 1, 1, 1, 0.6);
      if (u > 1.15) { st.mode = 'away'; st.timer = 30 + r() * 40; }
    }
  } };
}

// ---- fish in the shallows ------------------------------------------------------------------------------------------
// One tight shoal: a wandering centre, fish strung round it, all flinching from the player's feet.
export function shoal(env, name, n, { len = 0.09, lo = 0.5, hi = 2.6, spread = 1 } = {}) {
  const H = env.herd(name), r = env.rnd, p = env.spots(1, -hi * 0.8, -lo * 1.3, { wet: true, near: true })[0]; if (!p) return null;
  const s = swimmer(env, { lo, hi, range: env.R * 1.35, speed: 0.38, turn: 0.8, x: p.x, z: p.z, probe: 2.2 }); let scare = 0;
  const fish = Array.from({ length: n }, () => ({ a: r() * TAU, R: Math.sqrt(r()), h: r() - 0.5, ph: r() * TAU, w: 0.7 + r() * 0.6, sz: len * (0.8 + r() * 0.45), x: p.x, z: p.z, yaw: 0 }));
  return { s, update(dt, t) {
    const dp = hypot(s.x - env.player.x, s.z - env.player.z); scare = dp < 3.5 ? min(1, scare + dt * 5) : max(0, scare - dt * 0.5); s.step(dt, t, 1 + scare * 4);
    if (hypot(s.x - env.ctx.camera.position.x, s.z - env.ctx.camera.position.z) > 65) return;
    const pulse = 1 + 0.25 * sin(t * 0.4 + s.n) + scare * 0.9, fx = sin(s.yaw), fz = cos(s.yaw);
    for (const f of fish) {
      f.a += dt * 0.16 * f.w; const l = cos(f.a) * f.R * 1.7 * spread * pulse, q = sin(f.a * 1.3 + f.ph) * f.R * 0.75 * spread * pulse, tx = s.x + fx * l + fz * q, tz = s.z + fz * l - fx * q, ox = f.x, oz = f.z;
      f.x = damp(f.x, tx, 2.4, dt); f.z = damp(f.z, tz, 2.4, dt); const vx = f.x - ox, vz = f.z - oz, sp = dt ? hypot(vx, vz) / dt : 0; if (sp > 0.05) f.yaw += clamp(wrap(atan2(vx, vz) - f.yaw), -6 * dt, 6 * dt);
      const bed = s.depth, y = -clamp(bed * (0.5 + f.h * 0.5 * min(1, spread)), 0.16, bed - 0.1); f.ph += dt * (7 + sp * 16); A.minnowSwim(H, f.ph, 0.55 + min(0.6, sp)); H.put(f.x, y + 0.02 * sin(t + f.ph * 0.1), f.z, f.yaw, 0, 0.25 * sin(t * 0.9 + f.a * 9), f.sz);
    }
  } };
}
// A few of the location's real catchable fish, cruising where the player can see them.
export async function realFish(env, ids, groups = 3, per = 4) {
  const { createFish } = await import('../fish/fish.js'), r = env.rnd, all = [], group = new THREE.Group();
  const spots = env.spots(groups, -3.2, -1, { wet: true, near: true });
  spots.forEach((p, g) => {
    const [id, len] = ids[g % ids.length], s = swimmer(env, { lo: 0.8, hi: 4.2, range: env.R * 1.45, speed: 0.55, x: p.x, z: p.z, probe: 2.6 }); s.fish = [];
    for (let i = 0; i < per; i++) { const f = createFish(id, { length: len * (0.8 + r() * 0.4), castShadow: false }); group.add(f.object); s.fish.push({ f, l: -i * len * 1.7 + r() * 0.3, q: (r() - 0.5) * 1.6, h: r() - 0.5, x: p.x, z: p.z, yaw: s.yaw, n: r() * 99 }); }
    all.push(s);
  });
  return { object: group, all, update(dt, t) {
    for (const s of all) {
      const dp = hypot(s.x - env.player.x, s.z - env.player.z), k = dp < 3 ? 3 : 1; s.step(dt, t, k);
      const far = hypot(s.x - env.ctx.camera.position.x, s.z - env.ctx.camera.position.z) > 55, fx = sin(s.yaw), fz = cos(s.yaw);
      for (const q of s.fish) {
        q.f.object.visible = !far; if (far) { q.x = s.x; q.z = s.z; continue; }
        const l = q.l + 0.25 * sin(t * 0.3 + q.n), w = q.q + 0.2 * sin(t * 0.43 + q.n * 2), ox = q.x, oz = q.z; q.x = damp(q.x, s.x + fx * l + fz * w, 1.6, dt); q.z = damp(q.z, s.z + fz * l - fx * w, 1.6, dt);
        const vx = q.x - ox, vz = q.z - oz, sp = dt ? hypot(vx, vz) / dt : 0, py = q.yaw; if (sp > 0.05) q.yaw += clamp(wrap(atan2(vx, vz) - q.yaw), -3.5 * dt, 3.5 * dt);
        q.f.object.position.set(q.x, -clamp(s.depth * (0.62 + q.h * 0.3), 0.3, max(0.32, s.depth - 0.18)), q.z); q.f.object.rotation.set(0, q.yaw, 0); q.f.update(dt, { speed: 0.6 + sp * 0.8, turn: dt ? clamp((q.yaw - py) / dt * 0.4, -1, 1) : 0 });
      }
    }
  }, dispose() { for (const s of all) for (const q of s.fish) q.f.dispose?.(); } };
}

// ---- small wings ---------------------------------------------------------------------------------------------------
export function butterflies(env, name, n, { lo = 0.7, hi = 9, size = 1.25 } = {}) {
  const H = env.herd(name), r = env.rnd, list = env.spots(n, lo, hi, { clear: 0.1 }).map(p => ({ hx: p.x, hz: p.z, x: p.x, z: p.z, y: p.y + 1, yaw: 0, n: r() * 99, ph: r() * 9, rest: 0, timer: 3 + r() * 9, sz: size * (0.85 + r() * 0.3) }));
  return { list, update(dt, t) {
    for (const b of list) {
      if (hypot(b.x - env.ctx.camera.position.x, b.z - env.ctx.camera.position.z) > 28) { b.ph += dt; if (hypot(b.hx - b.x, b.hz - b.z) < 9) continue; }
      b.timer -= dt; const T = t * 0.55 + b.n, tx = b.hx + 2.6 * sin(T * 0.7) + 1.3 * sin(T * 1.9 + 1), tz = b.hz + 2.6 * cos(T * 0.6 + 2) + 1.2 * sin(T * 1.7);
      const g = max(0, env.h(b.x, b.z)); if (b.timer < 0) { b.sit = !b.sit; b.timer = b.sit ? 3 + r() * 5 : 7 + r() * 10; } if (b.sit && hypot(b.x - env.player.x, b.z - env.player.z) < 1.4) { b.sit = false; b.timer = 8; }
      const ty = b.sit ? g + 0.012 : g + 0.85 + 0.5 * sin(T * 1.3) + 0.16 * sin(t * 7 + b.n), ox = b.x, oz = b.z; b.y = damp(b.y, ty, b.sit ? 1.6 : 2.5, dt); const down = b.y < g + 0.03;
      if (!down) { b.x = damp(b.x, tx, 0.9, dt); b.z = damp(b.z, tz, 0.9, dt); const w = atan2(b.x - ox, b.z - oz); b.yaw += clamp(wrap(w - b.yaw), -5 * dt, 5 * dt); b.ph += dt * TAU * (8 + 3 * sin(T * 3)); } else b.ph += dt * 1.8;
      A.wings2(H, down ? 0.75 + 0.6 * sin(b.ph) : 0.42 + 0.95 * sin(b.ph), 0.05); H.put(b.x, b.y - (down ? 0 : 0.02 * sin(b.ph)), b.z, b.yaw, down ? 0 : 0.25, 0, b.sz);
    }
  } };
}
export function moths(env, lamps, per = 4) {
  const H = env.herd('moth'), r = env.rnd, list = [];
  for (const p of lamps) for (let i = 0; i < per; i++) list.push({ p, R: 0.16 + r() * 0.4, w: (2 + r() * 2.6) * (r() < 0.5 ? 1 : -1), n: r() * 99, h: r() - 0.4, sz: 0.8 + r() * 0.5, lx: 0, lz: 0 });
  return { list, update(dt, t) {
    for (const m of list) {
      const cam = env.ctx.camera.position; if (hypot(m.p.x - cam.x, m.p.z - cam.z) > 24) continue;
      const a = t * m.w + m.n, R = m.R * (1 + 0.45 * sin(t * 1.7 + m.n)), x = m.p.x + cos(a) * R + 0.06 * sin(t * 9 + m.n), z = m.p.z + sin(a * 1.13) * R, y = m.p.y + m.h * 0.35 + 0.14 * sin(t * 2.3 + m.n * 3);
      A.wings2(H, 0.3 + 0.95 * sin(t * 62 + m.n), 0); H.put(x, y, z, atan2(x - m.lx, z - m.lz), 0.3, 0, m.sz, 0.45, 0.42, 0.4); m.lx = x; m.lz = z;
    }
  } };
}
export function dragonflies(env, n) {
  const H = env.herd('dragonfly'), r = env.rnd, list = env.spots(n, -0.9, 0.5, {}).map(p => ({ hx: p.x, hz: p.z, x: p.x, y: 0.8, z: p.z, tx: p.x, ty: 0.8, tz: p.z, yaw: r() * TAU, timer: r() * 3, ph: r() * 9 }));
  return { update(dt, t) {
    for (const d of list) {
      d.timer -= dt; if (d.timer < 0) { d.timer = 0.7 + r() * 2.6; const a = r() * TAU, R = r() * 3; d.tx = d.hx + cos(a) * R; d.tz = d.hz + sin(a) * R; d.ty = max(0, env.h(d.tx, d.tz)) + 0.35 + r() * 1.1; d.want = atan2(d.tx - d.x, d.tz - d.z); }
      d.x = damp(d.x, d.tx, 5, dt); d.y = damp(d.y, d.ty, 5, dt); d.z = damp(d.z, d.tz, 5, dt); d.yaw += clamp(wrap((d.want ?? 0) - d.yaw), -9 * dt, 9 * dt); A.wings2(H, 0.5 * sin(t * 150 + d.ph), 0); H.put(d.x, d.y + 0.015 * sin(t * 3 + d.ph), d.z, d.yaw, 0, 0, 1.5);
    }
  } };
}
