// The camera: over the shoulder, through the eyes, watching a teammate, circling the best player of the round, drifting behind the menu.
//
//   const rig = createCameraRig(engine, app)      rig.update(dt, app)  once a frame, after the bodies. Moves engine.camera, sets app.watching
//   rig.event(e, ctx)                              throws, hits, near misses, round starts and ends
//   rig.first      the eye is in your own head     rig.mode   'play' | 'out' | 'watch' | 'mvp' | 'menu'
//   rig.next(+1 | -1)   watch somebody else (a click does it too)
//   For the HUD:  rig.aimDist  metres to whatever is under the crosshair     rig.blocked  the ball would hit something close by instead
//                 rig.mark(m)  { x, y } from the crosshair to where a full throw of your next ball is at m metres, wind and all: right and
//                 down, as parts of the picture's height. null if it never gets that far. Made for range marks under the crosshair
//
// THE CROSSHAIR IS HONEST because of one rule: while you play, the camera only slides along the sight line of aimRay() in sim.js.
// Wind-up, sprint, bumps and walls behind you change how far back it sits, the field of view and the lean, and none of those move the
// middle of the picture. If there is no room beside your shoulder it moves in and turns towards the point the arm aims at.
import { AIM, MOVE, ROLL, DT, PACK } from '../shared/tune.js';
import { VIEW, aimThrow, flyBall } from '../shared/sim.js';
import { makeBall, throwSpeed, ballProps, ballFromPack } from '../shared/physics.js';

const BACK = { stand: 2.6, crouch: 2.3, sprint: 2.8, roll: 2.95, windup: 2.2, aim: 2.35, out: 3.7, watch: 3.1 };      // metres behind the shoulder
const EYE = .19, NEXT = .16;                  // the camera is a ball this big; so is the way from the head out to the shoulder
const PAST = { 'stuck-fast': [.1, .1], 'last-chair': [.1, .7], frostmarket: [.3, .7] };       // see fence(): sides, ends
const DOTS = 44;
const { sin, cos, exp, min, max, abs, hypot, sqrt, atan2, asin, PI } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ease = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t));
const wrap = a => { a %= PI * 2; return a > PI ? a - PI * 2 : a < -PI ? a + PI * 2 : a; };
const toward = (a, b, dt, tau) => a + (b - a) * (1 - exp(-dt / tau));

export function createCameraRig(engine, app) {
  const { THREE, camera } = engine, look = { yaw: 0, pitch: 0 };                    // look: used when there is no input.js
  let mode = '', side = AIM.side, h = AIM.y, back = BACK.stand, room = 1, fov = 60, lean = 0, blend = 0, footY = null, arrive = 0, bump = 0, bumpFov = 0, bumpLean = 0, shake = 0, clock = 0;
  let trailX = 0, trailZ = 0, target = -1, targetGone = 0, outFor = 0, mvp = null, shot = null, shots = 0, speed = 0, spin = 0, lastYaw = 0, px = 0, py = 0, pz = 0;
  const gone = new Float64Array(16).fill(-1);                                       // when each player went out, on our clock: 3.3 s later rig.js has them on the bench
  const input = () => app.input, motion = () => app.input?.settings?.motion ?? 1, option = (k, d) => app.input?.settings?.[k] ?? d;
  const ray = {}, aim = {}, me = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, view: 0, act: 'windup', crouch: 0, q: 0, charge: 1 };

  // ---- putting it there ----
  // Turns the camera to look along (dx, dy, dz), leaning by `roll`.
  function put(x, y, z, dx, dy, dz, roll, v) {
    const snow = app.stage?.snow?.heightAt, floor = snow ? snow(x, z) + .13 : -1e9; if (y < floor) y = floor;        // the snow you see lies a little above the ground of the sim
    camera.up.set(0, 1, 0); camera.position.set(x, y, z); const l = hypot(dx, dy, dz) || 1; camera.rotation.set(asin(clamp(dy / l, -1, 1)), atan2(-dx, -dz), roll, 'YXZ');
    v = framed(v); if (abs(camera.fov - v) > .001) { camera.fov = v; camera.updateProjectionMatrix(); }
  }
  // Tall phones see enough to the sides, very wide screens do not turn into a fish eye.
  function framed(v) { const a = camera.aspect || 16 / 9, t = Math.tan(v * PI / 360); return 2 * Math.atan(clamp(t, Math.tan(27 * PI / 180) / a, max(Math.tan(27 * PI / 180) / a, Math.tan(58 * PI / 180) / a))) * 180 / PI; }

  // How much of the way from (x,y,z) along (dx,dy,dz) is free for a ball of radius r, in metres.
  function free(x, y, z, dx, dy, dz, len, r) { len = min(len, fence(x, z, dx, dz)); const s = app.world?.sweep(x, y, z, x + dx * len, y + dy * len, z + dz * len, r); return s ? max(0, s.t * len - .01) : len; }
  // Nothing outside the arena is in the collision world: nets, banks of snow, lamp posts. So with your back to the fence the lens goes only this far
  // past it, close enough to look over the top. Metres to there; Infinity for whoever is outside already (the bench).
  function fence(x, z, dx, dz) {
    const s = app.level?.size; if (!s) return Infinity; const m = PAST[app.level.id] || [.6, .7], X = s.w / 2 + m[0], Z = s.l / 2 + m[1]; if (abs(x) > X || abs(z) > Z) return Infinity;
    return min(dx > 1e-9 ? (X - x) / dx : dx < -1e-9 ? (-X - x) / dx : Infinity, dz > 1e-9 ? (Z - z) / dz : dz < -1e-9 ? (-Z - z) / dz : Infinity);
  }
  const FEEL = [[.2, 0, .3], [-.2, 0, .3], [.42, 0, .62], [-.42, 0, .62], [0, .22, .45]];                          // yaw, pitch, how much of it to forgive
  const stuck = (x, y, z, dx, dy, dz) => !!app.world?.sweep(x, y, z, x + dx * .03, y + dy * .03, z + dz * .03, EYE - .03);
  // The boom behind (x,y,z). Feelers to both sides see a wall coming, so it is already gliding in when something gets in the way. What passes
  // between you and the lens is glided past as well; only the lens itself may never be inside anything, and that is checked last.
  function boom(x, y, z, dx, dy, dz, want, dt, vx = 0, vz = 0) {
    const yaw = atan2(dx, dz), rate = dt > 0 ? wrap(yaw - lastYaw) / dt : 0; lastYaw = yaw; spin = toward(spin, clamp(rate, -9, 9), dt, .03);
    const hard = free(x, y, z, -dx, -dy, -dz, want, EYE); let soft = hard;
    if (app.world) for (const [a, b, give] of FEEL) {
      const c = cos(a), s = sin(a), ux = -(dx * c + dz * s), uz = -(dz * c - dx * s), uy = -dy + b, l = hypot(ux, uy, uz), d = free(x, y, z, ux / l, uy / l, uz / l, want, EYE * .8);
      if (d < want) soft = min(soft, mix(d, want, give));
    }
    // and where turning and running will have taken it in a moment
    if (app.world && (abs(spin) > .8 || vx || vz)) for (const t of [.05, .1, .16]) {
      const a = clamp(spin * t, -1.1, 1.1), c = cos(a), s = sin(a), d = free(x + vx * t, y, z + vz * t, -(dx * c + dz * s), -dy, -(dz * c - dx * s), want, EYE); if (d < want && d > 0) soft = min(soft, mix(d, want, t * .8));
    }
    if (back > want + 1.5) { back = min(want, hard); speed = 0; }
    const w = hard < back - .02 ? 22 : soft < back ? 17 : 7, e = exp(-w * dt), gap = back - soft, k = speed + w * gap; back = max(0, soft + (gap + k * dt) * e); speed = (speed - w * k * dt) * e;      // a critically damped spring
    if (back > hard && stuck(x - dx * back, y - dy * back, z - dz * back, dx, dy, dz)) {
      let a = hard, b = back; for (let d = back - .1; d > hard; d -= .1) if (!stuck(x - dx * d, y - dy * d, z - dz * d, dx, dy, dz)) { a = d; b = d + .1; break; }        // the nearest free place on the way in
      for (let i = 0; i < 4 && a > hard; i++) { const m = (a + b) / 2; if (stuck(x - dx * m, y - dy * m, z - dz * m, dx, dy, dz)) b = m; else a = m; } back = a; speed = min(speed, 0);
    }
    return back;
  }

  // ---- your own shoulder ----
  function play(dt, v) {
    const inp = input(), auto = app.autoplay || !inp, yaw = auto ? v.yaw : inp.yaw, pitch = auto ? v.pitch : inp.pitch, first = auto ? v.view === VIEW.first : inp.first, left = auto ? v.view === VIEW.left : inp.left;
    const arm = v.act === 'windup' || v.act === 'release' || v.act === 'follow', rolling = v.act === 'roll', low = !arm && (v.crouch || v.act === 'pack' || v.act === 'build' || rolling);
    const tight = !!inp?.aiming && !rolling, m = motion();
    blend = clamp(blend + (first ? dt : -dt) / .2, 0, 1); const f = ease(blend), rx = -cos(yaw), rz = sin(yaw);
    side = toward(side, left ? -AIM.side : AIM.side, dt, .065); h = toward(h, low ? AIM.crouchY : AIM.y, dt, .045);
    footY = footY === null || abs(footY - v.y) > .8 ? v.y : toward(footY, v.y, dt, .045);
    // In a roll the body runs ahead of the camera a little and is caught up with in the recovery, well before you could throw.
    const k = .3 * m * (1 - f); trailX = (trailX - (rolling ? v.vx * k * dt : 0)) * exp(-dt / .085); trailZ = (trailZ - (rolling ? v.vz * k * dt : 0)) * exp(-dt / .085);
    const cp = cos(pitch), dx = sin(yaw) * cp, dy = sin(pitch), dz = cos(yaw) * cp;
    const s = side * (1 - f), y = footY + h + (AIM.firstY - AIM.y) * f, ox = v.x + trailX, oz = v.z + trailZ;
    // out to the shoulder, as far as there is room
    const len = abs(s), sg = s < 0 ? -1 : 1, ok = len > .01 ? free(v.x, y, v.z, rx * sg, 0, rz * sg, len + .02, NEXT) : len; const open = len > .01 ? min(1, ok / len) : 1;
    let easy = open; if (open === 1 && len > .1) for (const a of [.3, -.3]) { const c = cos(a), n = sin(a); easy = min(easy, mix(min(1, free(v.x, y, v.z, (rx * c + rz * n) * sg, 0, (rz * c - rx * n) * sg, len + .02, NEXT) / len), 1, .4)); }
    room = toward(room, easy, dt, easy < room ? .05 : .16); if (room > open) room = open;
    const tx = ox + rx * s + dx * AIM.converge, ty = y + dy * AIM.converge, tz = oz + rz * s + dz * AIM.converge;
    const ax = ox + rx * s * room, az = oz + rz * s * room; let ux = tx - ax, uy = ty - y, uz = tz - az; const l = hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
    // back from there
    const fast = hypot(v.vx, v.vz), run = v.act === 'free' ? ease((fast - 5.5) / 1.1) : 0; arrive = max(0, arrive - dt / 1.1);
    let want = tight ? BACK.aim : arm ? BACK.windup : rolling ? mix(BACK.stand, BACK.roll, m) : v.crouch || low ? BACK.crouch : mix(BACK.stand, BACK.sprint, run);
    want = (want + 3.4 * ease(arrive) * m) * (1 - f); reach = reach < 0 || want <= .001 ? want : toward(reach, want, dt, arm || tight ? .1 : .13);
    const d = f > .995 ? (back = 0) : boom(ax, y, az, ux, uy, uz, reach, dt, v.vx, v.vz);
    // lens and lean
    const base = mix(option('fov', 60), option('fovFirst', 74), f), wish = base * (tight ? mix(.76, .72, f) : arm ? .95 : 1) + (run * 5 + (rolling ? 4 : 0)) * m;
    fov = toward(fov, wish, dt, tight || arm ? .08 : .14);
    let over = 0; if (rolling) over = -(v.rollX * rx + v.rollZ * rz) * sin(PI * clamp(v.actT / ROLL.time, 0, 1)) * mix(.05, .085, f);
    lean = toward(lean, over * m, dt, .07);
    bob(dt, v, fast, f, arm);
    const near = max(0, d - bump * m * .16 * (1 - f));
    put(ax - ux * near, y - uy * near + bobY * f * m, az - uz * near, ux, uy, uz, lean + (bumpLean + jitter(shake, 9)) * m, fov + bumpFov * m);
    rig.first = f > .55; app.watching = app.me; px = v.x; py = footY; pz = v.z;
    aimHelp(dt, v, yaw, pitch, first ? VIEW.first : left ? VIEW.left : VIEW.right, arm, tight, tx, ty, tz);
  }
  let reach = -1, bobY = 0, step = 0;
  function bob(dt, v, fast, f, arm) { step += fast * dt * 2.35; bobY = toward(bobY, f > 0 && v.act === 'free' && fast > .6 && !arm ? sin(step * 2) * .014 * min(1, fast / 5) : 0, dt, .05); }      // up and down only
  const jitter = (a, w) => a * (sin(clock * w * 6.1) * .6 + sin(clock * w * 9.7 + 1) * .4);

  // ---- where will it land ----
  const dotAt = new Float32Array(DOTS * 3), dotA = new Float32Array(DOTS), path = [];
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(dotAt, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('a', new THREE.BufferAttribute(dotA, 1).setUsage(THREE.DynamicDrawUsage));
  const dots = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { size: { value: 1 }, all: { value: 0 } },
    vertexShader: 'attribute float a; uniform float size; varying float k; void main(){ k = a; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = clamp(size * .05 * projectionMatrix[1][1] / -p.z, 2., 11.); }',
    fragmentShader: 'uniform float all; varying float k; void main(){ float d = length(gl_PointCoord - .5) * 2.; float f = smoothstep(1., .55, d); float rim = smoothstep(.45, .8, d); gl_FragColor = vec4(mix(vec3(1.35, 1.4, 1.5), vec3(.12, .22, .42), rim * .75), f * k * all); }' }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(.105, .15, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  for (const o of [dots, ring]) { o.name = 'aim hint'; o.frustumCulled = false; o.visible = false; o.renderOrder = 8; o.userData.keep = true; o.castShadow = o.receiveShadow = false; engine.scene.add(o); }
  let hint = 0, ringA = 0; const nowhere = { x: 0, z: 0, gust: 0, turb: 0 }, still = { wind: nowhere }, up = new THREE.Vector3(0, 0, 1), nrm = new THREE.Vector3();

  // Flies the ball you would throw right now with the same code the match uses. Fills `path`; returns what it hits, or null.
  function fly(charge, seconds) {
    const w = app.world, q = me.q, r = ballProps(q).radius, v = throwSpeed(q, charge); me.charge = charge; aimThrow(me, q, charge, aim);
    const block = w?.sweep(me.x, aim.y, me.z, aim.x, aim.y, aim.z, r + .02); if (block) { const t = max(0, block.t - .03); aim.x = me.x + (aim.x - me.x) * t; aim.z = me.z + (aim.z - me.z) * t; }
    const b = makeBall({ id: 0, owner: 0, team: 0, tick: 0, x: aim.x, y: aim.y, z: aim.z, vx: aim.dx * v, vy: aim.dy * v, vz: aim.dz * v, wy: 0, q, seed: 1 }), tick = app.state?.tick || 0, storm = app.state?.storm || 0; path.length = 0; path.push(b.x, b.y, b.z);
    for (let i = 1, n = seconds * 60; i <= n; i++) {
      const x = b.x, y = b.y, z = b.z; flyBall(b, app.level || still, tick + i, storm); const s = w?.sweep(x, y, z, b.x, b.y, b.z, r);
      if (s) { path.push(x + (b.x - x) * s.t, y + (b.y - y) * s.t, z + (b.z - z) * s.t); return { ...s, x: x + (b.x - x) * s.t, y: y + (b.y - y) * s.t, z: z + (b.z - z) * s.t, r }; }
      path.push(b.x, b.y, b.z); if (b.burst) return null;
    }
    return null;
  }
  function aimHelp(dt, v, yaw, pitch, view, arm, tight, tx, ty, tz) {
    const live = app.state?.phase === 'fight' || app.state?.phase === 'whiteout', has = v.act === 'windup' || v.act === 'release' ? true : !!v.ammo?.length;
    me.x = v.x; me.y = v.y; me.z = v.z; me.yaw = yaw; me.pitch = pitch; me.view = view; me.act = 'windup'; me.q = v.act === 'windup' || v.act === 'release' ? v.q : v.ammo?.[0] ?? ballFromPack(PACK.packed);
    const c = cos(pitch), dx = sin(yaw) * c, dy = sin(pitch), dz = cos(yaw) * c, x = tx - dx * AIM.converge, y = ty - dy * AIM.converge, z = tz - dz * AIM.converge, w = app.world;
    const seen = w?.ray(x, y, z, x + dx * 60, y + dy * 60, z + dz * 60); rig.aimDist = seen ? seen.t * 60 : 60;
    const busy = v.act === 'follow' || v.act === 'roll' || v.act === 'recover', wantArc = tight && has && !busy, wantBlock = has && !busy && (tight || v.act === 'windup');
    let end = null; rig.blocked = false;
    if (wantArc || wantBlock) {
      end = fly(v.act === 'windup' ? max(.12, v.charge) : 1, 2.2);
      if (end) { const d = hypot(end.x - v.x, end.z - v.z); rig.blocked = end.kind !== 'ground' && d < 3.2 && rig.aimDist > d + 1.6; }
    }
    hint = toward(hint, wantArc && option('arc', true) ? 1 : 0, dt, .06); ringA = toward(ringA, end && (rig.blocked || (wantArc && option('arc', true))) ? 1 : 0, dt, .05);
    dots.visible = hint > .02; ring.visible = ringA > .02 && !!end;
    if (dots.visible && path.length > 6) {
      // evenly spaced as you see them, not along the way: far off they would run together into a line. Faint at the hand and towards the end
      const n = path.length / 3, eye = camera.position; let k = 0, lx = 0, ly = 0, lz = 0, far = 0;
      for (let i = 2; i < n && k < DOTS; i++) {
        const a = i * 3, vx = path[a] - eye.x, vy = path[a + 1] - eye.y, vz = path[a + 2] - eye.z, l = hypot(vx, vy, vz) || 1; far = hypot(path[a] - me.x, path[a + 2] - me.z);
        if (far < 2.4) continue; const c = (vx * lx + vy * ly + vz * lz) / l; if (k && c > .99996 - (.00006 * 16) / (far + 6)) continue; lx = vx / l; ly = vy / l; lz = vz / l;
        dotAt[k * 3] = path[a]; dotAt[k * 3 + 1] = path[a + 1]; dotAt[k * 3 + 2] = path[a + 2]; dotA[k] = clamp((far - 2) / 3, 0, 1) * mix(.62, .3, i / n); k++;
      }
      geo.setDrawRange(0, k); geo.attributes.position.needsUpdate = geo.attributes.a.needsUpdate = true; dots.material.uniforms.all.value = hint * (live ? 1 : .8); dots.material.uniforms.size.value = engine.renderer?.domElement?.height || 1080;
    }
    if (ring.visible) { nrm.set(end.nx, end.ny, end.nz); ring.position.set(end.x - end.nx * (end.r - .015), end.y - end.ny * (end.r - .015), end.z - end.nz * (end.r - .015)); if (end.kind === 'ground') { const top = app.stage?.snow?.heightAt?.(end.x, end.z); if (top !== undefined) ring.position.y = max(ring.position.y, top + .02); } ring.quaternion.setFromUnitVectors(up, nrm); ring.scale.setScalar(clamp(hypot(end.x - x, end.z - z) / 7, .55, 2.6)); ring.material.opacity = ringA * (rig.blocked ? .95 : .4); ring.material.color.setHex(rig.blocked ? 0xff6a4d : 0xeaf4ff); }
  }
  function noHint() { hint = ringA = 0; dots.visible = ring.visible = false; rig.blocked = false; }

  // Flown once a frame at most, and only if somebody asks.
  let markAt = -1; const line = [], spotV = new THREE.Vector3(), marks = new Map();
  function mark(m) {
    if (markAt !== clock) {
      markAt = clock; marks.clear(); line.length = 0; const q = me.q, v = throwSpeed(q, 1), a = aimThrow(me, q, 1, {}), b = makeBall({ id: 0, owner: 0, team: 0, tick: 0, x: a.x, y: a.y, z: a.z, vx: a.dx * v, vy: a.dy * v, vz: a.dz * v, wy: 0, q, seed: 1 });
      for (let i = 1; i < 130 && !b.burst; i++) { line.push(b.x, b.y, b.z); flyBall(b, app.level || still, (app.state?.tick || 0) + i, app.state?.storm || 0); } camera.updateMatrixWorld();
    }
    if (marks.has(m)) return marks.get(m); let r = null;
    for (let i = 3; i < line.length; i += 3) {
      const d1 = hypot(line[i] - me.x, line[i + 2] - me.z); if (d1 < m) continue; const d0 = hypot(line[i - 3] - me.x, line[i - 1] - me.z), t = clamp((m - d0) / (d1 - d0 || 1), 0, 1);
      spotV.set(mix(line[i - 3], line[i], t), mix(line[i - 2], line[i + 1], t), mix(line[i - 1], line[i + 2], t)).project(camera); r = { x: spotV.x * camera.aspect / 2, y: -spotV.y / 2 }; break;
    }
    marks.set(m, r); return r;
  }

  // ---- after you are out ----
  // Where to look for somebody: on the court, or on the bench where rig.js sends whoever is out.
  function spot(slot, o = {}) {
    const v = app.views[slot]; if (!v) return null; o.x = v.x; o.y = v.y; o.z = v.z; o.yaw = v.yaw; o.alive = v.alive; o.v = v; o.bench = false; const b = !v.alive && (v.bench || app.level?.bench?.[v.team]);
    if (b && gone[slot] >= 0 && clock - gone[slot] > 3.3) { const q = (slot % 8 - 3.5) * .64; o.x = b.x + cos(b.ry) * q; o.z = b.z - sin(b.ry) * q; o.y = b.y; o.yaw = b.ry; o.bench = true; }
    return o;
  }
  const at = {}, lookNow = () => (input() && !app.autoplay ? input() : look), turn = (yaw, pitch) => { const i = input(); if (i && !app.autoplay) i.setLook(yaw, pitch); else { look.yaw = wrap(yaw); look.pitch = pitch; } };
  // Orbits (x, y, z) at `want` metres, looking where the player looks.
  function circle(dt, x, y, z, want, lens, sideways) {
    const o = lookNow(), cp = cos(o.pitch), dx = sin(o.yaw) * cp, dy = sin(o.pitch), dz = cos(o.yaw) * cp, rx = -cos(o.yaw), rz = sin(o.yaw);
    side = toward(side, sideways, dt, .18); const ok = abs(side) > .02 ? free(x, y, z, rx * Math.sign(side), 0, rz * Math.sign(side), abs(side), NEXT) : abs(side), s = Math.sign(side) * min(abs(side), ok);
    reach = toward(max(0, reach), want, dt, .22); const d = boom(x + rx * s, y, z + rz * s, dx, dy, dz, reach, dt); fov = toward(fov, lens, dt, .2); lean = toward(lean, 0, dt, .1);
    put(x + rx * s - dx * d, y - dy * d, z + rz * s - dz * d, dx, dy, dz, lean + (bumpLean + jitter(shake, 7)) * motion(), fov);
  }
  function out(dt, v) {                       // first your own misfortune
    outFor += dt; blend = max(0, blend - dt / .2); const o = lookNow(); if (outFor < .7 && !(performance.now() - (input()?.lookedAt ?? -1e9) < 250)) turn(o.yaw, toward(o.pitch, -.3, dt, .25));
    footY = toward(footY ?? v.y, v.y, dt, .1); h = toward(h, 1.05, dt, .22); px = v.x; py = v.y; pz = v.z; circle(dt, v.x + trailX, footY + h, v.z + trailZ, BACK.out, 56, 0); trailX *= exp(-dt / .1); trailZ *= exp(-dt / .1); app.watching = app.me;
  }
  function pick(dir) {                         // the next one standing on your side; if nobody is, anybody
    const mine = app.myView?.team ?? app.views[app.me]?.team, can = t => app.views.filter(v => v && v.alive && v.slot !== app.me && (t < 0 || v.team === t)); let list = can(mine); if (!list.length) list = can(-1); if (!list.length) return -1;
    if (!dir) { let best = list[0], d = 1e9; for (const v of list) { const k = hypot(v.x - px, v.z - pz); if (k < d) { d = k; best = v; } } return best.slot; }
    const after = list.filter(v => (dir > 0 ? v.slot > target : v.slot < target)); return (after.length ? (dir > 0 ? after[0] : after[after.length - 1]) : dir > 0 ? list[0] : list[list.length - 1]).slot;
  }
  let calm = 0;
  // Somebody with their back to a wall is watched from above it.
  function clearPitch(x, y, z, yaw, wish) { let best = wish, most = 0; for (const p of [wish, -.5, -.85, -1.15]) { const c = cos(p), f = free(x, y, z, -sin(yaw) * c, -sin(p), -cos(yaw) * c, BACK.watch, EYE); if (f > 2) return p; if (f > most + .25) { most = f; best = p; } } return best; }
  function follow(slot) { if (slot < 0) return; target = slot; targetGone = 0; const v = app.views[slot]; px = v.x; py = v.y; pz = v.z; turn(v.yaw, clearPitch(v.x, v.y + 1.62, v.z, v.yaw, -.14)); calm = 9; reach = 4.1; back = 4.1; side = .42; fov = 60; room = 1; }
  function watch(dt) {
    const i = input(); if (i && !app.autoplay) { if (i.tapped('throw') || i.tapped('roll')) follow(pick(1)); else if (i.tapped('aim')) follow(pick(-1)); }
    let v = app.views[target]; if (!v) { follow(pick(0)); v = app.views[target]; if (!v) return out(dt, app.myView); }
    if (!v.alive) { targetGone += dt; if (targetGone > 1.3) { const n = pick(0); if (n >= 0 && n !== target) { follow(n); v = app.views[n]; } } }
    const moved = hypot(v.x - px, v.z - pz); if (moved > 3) { px = v.x; py = v.y; pz = v.z; } else { px = toward(px, v.x, dt, .07); pz = toward(pz, v.z, dt, .07); py = toward(py, v.y, dt, .1); }
    // left alone, the camera drifts round behind them; touch the mouse and it is yours for a while
    calm = i && performance.now() - i.lookedAt < 2600 ? 0 : calm + dt; if (calm > 0 && v.alive) { const o = lookNow(), k = min(1, calm); turn(o.yaw + wrap(v.yaw - o.yaw) * (1 - exp(-dt * k / .45)), toward(o.pitch, clearPitch(px, py + h, pz, o.yaw, clamp(v.pitch * .5 - .14, -.5, .25)), dt, .45)); }
    const low = v.crouch || v.act === 'pack' || v.act === 'roll' ? .4 : 0; h = toward(h, 1.62 - low, dt, .16); circle(dt, px, py + h, pz, BACK.watch, option('fov', 60) - 2, .42); app.watching = target;
  }

  // ---- the round is over ----
  function honour(slot, wait) { mvp = { slot, wait, t: 0, a: null, turn: 1, r: 3 }; }
  function parade(dt) {
    const m = mvp; m.t += dt; if (m.t < m.wait) return false;
    let p = m.slot >= 0 ? spot(m.slot, at) : null; if (!p) { const v = app.views.find(v => v && v.alive) || app.views.find(v => v); if (!v) return false; m.slot = v.slot; p = spot(v.slot, at); }
    const eye = p.y + 1.34; if (m.a !== null && m.bench !== p.bench) m.a = null;
    if (m.a === null) {                        // start from the front, on the side with the most room, and turn the way that stays clear
      m.bench = p.bench; let best = -1; for (const off of [.55, -.55, .2, -.2, 1, -1, 1.6, -1.6, 2.4, -2.4]) for (const way of [1, -1]) { let clear = 0; for (let k = 0; k < 4; k++) { const a = p.yaw + off + way * k * .3; clear += free(p.x, eye, p.z, sin(a), 0, cos(a), 3.6, EYE); } const s = clear - abs(off) * 1.2 - (way * off > 0 ? 0 : .3); if (s > best) { best = s; m.off = off; m.a = 0; m.yaw = p.yaw; m.turn = way; } }
      px = p.x; py = p.y; pz = p.z; m.r = 3.7; back = 3.7; m.from = m.t;
    }
    const age = m.t - m.from; m.a += m.turn * dt * .17 * (motion() ? 1 : .3); m.yaw += wrap(p.yaw - m.yaw) * (1 - exp(-dt / .9)); m.r = 3.3 + .9 * exp(-age / .8); px = toward(px, p.x, dt, .12); py = toward(py, p.y, dt, .12); pz = toward(pz, p.z, dt, .12);
    const a = m.yaw + m.off + m.a, sx = sin(a), sz = cos(a), d = boom(px, eye, pz, -sx, 0, -sz, m.r, dt);
    // from the chest and a little up: the head stays below the banner the HUD puts across the top
    put(px + sx * d, eye, pz + sz * d, -sx, .33 / max(d, 1.2), -sz, 0, 46); fov = 46; app.watching = m.slot; return true;
  }

  // ---- behind the menu ----
  // Long slow takes: a crane over the court, a dolly past cover at knee height, a walk behind somebody who is busy. Every take is checked for
  // room and for something to look at before it is used.
  const dice = n => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
  let roll0 = 1 + ((performance.now() * 997) | 0); const rnd = () => dice(roll0++);
  function take() {
    const { w, l } = app.level.size, W = app.world, kind = ['crane', 'dolly', 'walk', 'crane', 'dolly'][shots++ % 5], y0 = (x, z) => (W ? W.ground(x, z) : app.level.height(x, z));
    if (kind === 'walk') { const list = app.views.filter(v => v && v.alive); if (list.length) { const v = list[(rnd() * list.length) | 0]; px = v.x; py = v.y; pz = v.z; back = reach = 3.6; return { kind, t: 0, dur: 9, slot: v.slot, a: (rnd() < .5 ? -1 : 1) * (.35 + rnd() * .5), yaw: v.yaw }; } }
    let best = null, top = -1e9;
    for (let i = 0; i < 48; i++) {
      const high = kind !== 'dolly', sz = rnd() < .5 ? -1 : 1, sx = rnd() < .5 ? -1 : 1, x = high ? sx * (w / 2 - 1.5 - rnd() * 3) : (rnd() - .5) * (w - 5), z = high ? sz * (l * .12 + rnd() * l * .3) : sz * (3 + rnd() * (l / 2 - 7)), up = high ? 3.2 + rnd() * 2.2 : .75 + rnd() * .75;
      const lx = high ? -sx * rnd() * 4 : (rnd() - .5) * 10, lz = high ? -sz * rnd() * 5 : -sz * rnd() * 4, a = atan2(lx - x, lz - z), way = rnd() < .5 ? 1 : -1, len = high ? 3.6 : 2.8, mx = -cos(a) * way * len, mz = sin(a) * way * len, dy = high ? -.7 : .12;
      const x1 = x + mx, z1 = z + mz; if (abs(x1) > w / 2 - .8 || abs(z1) > l / 2 - .8) continue; const y = y0(x, z) + up, y1 = max(y + dy, y0(x1, z1) + .6), ly = y0(lx, lz) + (high ? .8 : 1.3);
      let s = rnd(); if (W) { if (W.sweep(x, y, z, x1, y1, z1, .45) || W.sweep(x, y + .02, z, x, y - .3, z, .42)) continue; for (const t of [0, .5, 1]) for (const e of [-.35, 0, .35]) { const ex = mix(x, x1, t), ez = mix(z, z1, t), b = atan2(lx - ex, lz - ez) + e; s += min(16, free(ex, mix(y, y1, t), ez, sin(b), 0, cos(b), 16, .1)) / 16 * (e ? .5 : 1); } }
      for (const v of app.views) if (v?.alive) { const vx = v.x - x, vz = v.z - z, d = hypot(vx, vz); if (d > 3 && d < 22 && abs(wrap(atan2(vx, vz) - a)) < .5) s += .35; }
      if (s > top) { top = s; best = { kind, t: 0, dur: high ? 13 : 10, x, y, z, x1, y1, z1, lx, ly, lz, lens: high ? 48 : 44 }; }
    }
    return best || { kind: 'crane', t: 0, dur: 12, x: -w * .4, y: y0(-w * .4, -l * .3) + 5.4, z: -l * .3, x1: -w * .4 + 3, y1: y0(-w * .4, -l * .3) + 4.9, z1: -l * .3 - 2, lx: 0, ly: 1, lz: 0, lens: 50 };
  }
  let shotLevel = null;
  function menu(dt) {
    if (!app.level) return; if (!shot || shot.t > shot.dur || shotLevel !== app.stage) { shot = take(); shotLevel = app.stage; }
    const s = shot; s.t += dt; const breathe = motion() * .006, bx = sin(clock * .5) * breathe, by = sin(clock * .37 + 2) * breathe;
    if (s.kind === 'walk') {
      const v = app.views[s.slot]; if (!v || !v.alive || hypot(v.x - px, v.z - pz) > 4) { s.t = s.dur + 1; if (!v) return; if (!v.alive) s.t = max(s.dur - 1.2, s.t - s.dur); }
      px = toward(px, v.x, dt, .25); py = toward(py, v.y, dt, .25); pz = toward(pz, v.z, dt, .25); s.yaw += wrap(v.yaw - s.yaw) * (1 - exp(-dt / 1.4)); const a = s.yaw + s.a, dx = sin(a), dz = cos(a), d = boom(px, py + 1.45, pz, dx, -.1, dz, 3.3, dt);
      put(px - dx * d, py + 1.45 + .1 * d, pz - dz * d, dx + bx, -.1 + by, dz, 0, 48); return;
    }
    const t = s.t / s.dur, x = mix(s.x, s.x1, t), y = mix(s.y, s.y1, t), z = mix(s.z, s.z1, t), dx = s.lx - x, dy = s.ly - y, dz = s.lz - z, l = hypot(dx, dy, dz); put(x, y, z, dx / l + bx, dy / l + by, dz / l, 0, s.lens);
  }

  // Somebody's face right in front of the lens is not a view: bodies the camera is standing in are not drawn.
  const hidden = new Set();
  function step_aside() {
    const c = camera.position, v = app.myView, scene = engine.scene.children;
    for (let i = 0; i < scene.length; i++) {
      const g = scene[i]; if (!g.name.startsWith('char:')) continue; const p = g.position, d = hypot(c.x - p.x, c.z - p.z), eyes = mode === 'play' && rig.first && v, mine = eyes && g.userData.slot === app.me, near = eyes ? .6 : .46;      // by slot: a mate can stand right where you do
      const hide = !mine && d < near + (hidden.has(g) ? .06 : 0) && c.y > p.y - .3 && c.y < p.y + 2.1; if (hide === !g.visible) continue; if (hide) { g.visible = false; hidden.add(g); } else if (hidden.delete(g)) g.visible = true;
    }
  }

  function enter(m) {
    if (m === mode) return; const was = mode; mode = rig.mode = m; if (m !== 'play') { noHint(); rig.first = false; }
    if (m === 'play') { trailX = trailZ = 0; footY = null; room = 1; reach = -1; back = 99; lean = shake = 0; blend = input()?.first ? 1 : 0; side = input()?.left ? -AIM.side : AIM.side; h = AIM.y; fov = option('fov', 60); if (was !== 'play') arrive = 1; }
    if (m === 'out') { outFor = 0; h = max(.6, py ? camera.position.y - (footY ?? py) : AIM.y); h = min(h, AIM.y); reach = back; }
    if (m === 'watch') follow(pick(0));
    if (m === 'menu') { shot = null; arrive = 0; }
  }
  const rig = {
    first: false, mode: '', aimDist: 60, blocked: false, mark,
    next(dir = 1) { if (mode === 'watch') follow(pick(dir)); },
    event(e) {
      if (e.type === 'hit') { gone[e.slot] = clock; if (e.slot === app.me) { shake = .05; bumpLean += (e.vx * cos(lookNow().yaw) - e.vz * sin(lookNow().yaw) > 0 ? 1 : -1) * .07; } }
      else if (e.type === 'throw') { if (e.slot === app.me || e.ball?.owner === app.me) { const k = .45 + .55 * (me.charge || 1); bump = 1 * k; bumpFov = 2.2 * k; bumpLean += (input()?.left ? -1 : 1) * .011 * k; input()?.rumble?.(.15 * k, .45 * k, 70); } }
      else if (e.type === 'near') { if (e.slot === app.me) { bumpLean += (dice(e.tick) < .5 ? -1 : 1) * .014; bumpFov += 1; input()?.rumble?.(0, .3, 60); } }
      else if (e.type === 'friendly') { if (e.slot === app.me) { bumpLean += .03; shake = max(shake, .012); input()?.rumble?.(.3, .3, 90); } }
      else if (e.type === 'roundWon') honour(e.mvp >= 0 ? e.mvp : -1, 1.1);
      else if (e.type === 'matchWon') honour(e.mvp >= 0 ? e.mvp : mvp?.slot ?? -1, 1.1);
      else if (e.type === 'phase' && (e.phase === 'prep' || e.phase === 'warmup')) { gone.fill(-1); mvp = null; if (mode !== 'menu') { input()?.resync?.(); if (e.phase === 'warmup' || mode !== 'play' || e.round > 1) { mode = ''; arrive = 1; } } }
      if (e.type === 'hit' && e.slot === app.me) input()?.rumble?.(.9, .6, 260);
    },
    update(dt) {
      clock += dt; bump *= exp(-dt / .085); bumpFov *= exp(-dt / .11); bumpLean *= exp(-dt / .13); shake *= exp(-dt / .16); if (shake < .0003) shake = 0;
      for (let i = 0; i < 16; i++) { const v = app.views[i]; if (v && !v.alive) { if (gone[i] < 0) gone[i] = clock - 9; } else gone[i] = -1; }
      const v = app.myView;
      if (!app.playing || !v) { enter('menu'); menu(dt); }
      else {
        const over = app.state?.phase === 'roundEnd' || app.state?.phase === 'matchEnd'; if (over && !mvp) honour(-1, 0); if (!over) mvp = null;
        if (mvp && parade(dt)) { if (mode !== 'mvp') { enter('mvp'); } }
        else if (v.alive) { enter('play'); play(dt, v); }
        else { if (mode !== 'watch' && mode !== 'out') { enter('out'); } if (mode === 'out' && (outFor > 2.1 || (outFor > .5 && input()?.tapped?.('throw')))) { if (pick(0) >= 0) { enter('watch'); watch(0); step_aside(); return; } } if (mode === 'watch') watch(dt); else out(dt, v); }
      }
      step_aside();
    },
    dispose() { for (const o of [dots, ring]) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } for (const g of hidden) g.visible = true; },
  };
  return rig;
}
