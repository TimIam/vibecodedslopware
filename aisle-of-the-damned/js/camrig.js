// The camera rig. main.js owns the camera and decides WHAT has to be on screen (the hero, a framed boss fight, the
// shop room); this file decides how the camera gets there, and through which lens.
//
// Three modes: 'classic' (from above, no perspective), 'third' (behind the hero) and 'first' (through its eyes).
// It is one camera object whose lens is swapped, so everything that holds it keeps working: isOrthographicCamera says
// which lens is on, and left / right / top / bottom always say roughly how many metres are in view. rig.mode is what
// the player chose, rig.lens what is on now: a shop, the opening flight and a map shot are always seen from above, and
// the chosen lens comes back after them.
//
// Classic, round 2: the default view is much closer and a little lower than the old one (a hero is ~110 px tall on a
// 1080p screen instead of ~55, and the lower pitch shows faces under hat brims), so the rig also has to do what a wide
// view did for free:
//   - a damped follow instead of a plain lerp (no rubber band at a run, no jitter when the hero stops)
//   - a short look-ahead in the direction of travel
//   - an eased mouse wheel (ZOOM.min .. ZOOM.max)
// The camera stays on the hero whatever is targeted: it used to lean toward a far target and zoom out to fit it, so
// a monster running home (evade) dragged the view away from the player.
// Boss framing (main.js fightFrame) and the shop (shop-view.js framing) keep their old absolute sizes: both
// were tuned against the old view, so they are computed against zoom 1 and are not affected by the closer default.
//
// Third and first are one orbit round the hero's eyes (yaw, pitch, distance; first is distance 0). The player's own
// turning is never smoothed or fought: only after a moment without it does the camera drift (behind a hero who walks
// to a click, toward a boss that is out of the picture).
import * as THREE from 'three';

export const ZOOM = { def: 1.7, min: 0.85, max: 3.4, step: 1.1 };
const PITCH = 1.12;          // camera direction (1, PITCH, 1): ~38 degrees above the ground (was 1.35, ~44)
const SHOP_PITCH = 1.35;     // the shop room is framed whole by shop-view.js at the old pitch
const LEAD = { time: 0.34, max: 2.3, ease: 2.6 };            // look-ahead: seconds of travel, metres, how fast it builds
const DIST = 60;
export const MODES = ['classic', 'third', 'first'];
// eye: how high the point the camera turns round is, if main.js does not say; lo / hi: how far it can look up and down
export const LENS = { third: { fov: 60, dist: 5.4, min: 2.2, max: 11, eye: 1.62, pitch: 0.3, lo: -0.95, hi: 1.3 }, first: { fov: 74, dist: 0, eye: 1.62, pitch: 0.02, lo: -1.3, hi: 1.35 } };
export const FOV = { min: 50, max: 100, def: 74 };        // the field of view the player sets is the one of first person; third person is a little narrower
const YAW0 = Math.PI / 4;       // where the camera stands round the hero: x = sin(yaw), z = cos(yaw)
const VIEW3 = 22;               // roughly how many metres of the world a perspective view shows, for whoever asks the camera's box
const SWOOP = 0.42;             // seconds from one mode to another
const DRIFT = 1.5;              // seconds without the player turning before the camera turns by itself
// Backed against a wall there is no room behind the hero, but there is over its head. The camera climbs just far enough to be NEAR metres
// off (NEAR + HIGH straight above), at most as steep as OVER, or past the hero's head to PAST where a wall leans over it. It climbs
// without turning its eye until the hero would leave the picture (his head SAG below the middle of it); only the rest is a tilt, a slow one.
// Where the wall is not square behind him it slides along it to the open side as well, as far as SLIDE without turning its eye. With less than
// ROOM everywhere it goes farther round to one side, and turns. SOFT: how much it climbs on the way in, for the hero not to fill the picture
const NEAR = 1.35, HIGH = 0.75, OVER = 1.545, PAST = 1.75, SAG = 0.32, ROOM = 0.9, SOFT = 0.24, SLIDE = 0.3, STEEP = 1.5;
const RISE = 0.2, TILT = 0.42, HOLD = 0.3, SOON = 0.35;      // seconds: the climb, the tilt, how long it has to be tight before either is in earnest, and how far ahead of a turn it looks
const SIDES = [[0.12, 0.25], [0.28, 0.55], [0.5, 0.8]];      // feelers left and right of the way back [radians, how much of the way they leave alone]: a corner is seen coming
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t), step01 = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));

function smoothDamp(cur, tgt, vel, time, dt) {     // critically damped spring (Game Programming Gems 4, 1.10)
  const o = 2 / Math.max(1e-4, time), x = o * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const ch = cur - tgt, tmp = (vel.v + o * ch) * dt;
  vel.v = (vel.v - o * tmp) * e;
  return tgt + (ch + tmp) * e;
}

export function createRig({ camera, view }) {
  const dir = new THREE.Vector3(1, PITCH, 1).normalize(), shopDir = new THREE.Vector3(1, SHOP_PITCH, 1).normalize();
  const fwd = dir.clone().negate();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
  const focus = new THREE.Vector3(), aim = new THREE.Vector3(), lead = new THREE.Vector3(), d = new THREE.Vector3(), nowDir = dir.clone();
  const vx = { v: 0 }, vz = { v: 0 };
  let mode = 'classic', lens = 'classic', yaw = YAW0, pitch = LENS.third.pitch, dist = LENS.third.dist, room = 1, eye = LENS.third.eye, still = 9, stride = 0, step = 0, fovUser = FOV.def, fov = 60;
  let over = 0, lift = 0, tilt = 0, side = 0, arm = 1, tight = 0, ownPitch = 0, near = 9, found = null, helping = false, faced = null, veer = 0, go = null;                // a swoop in progress: { t, to, p0, d0, f0 (where it started), out }
  const eyeAt = new THREE.Vector3(), prev = new THREE.Vector3(), push = new THREE.Vector3(), vLift = { v: 0 }, vTilt = { v: 0 }, vSide = { v: 0 }, vRoom = { v: 0 };
  const flat = camera.updateProjectionMatrix;
  camera.updateProjectionMatrix = function () {
    if (this.isOrthographicCamera) return flat.call(this);
    const t = this.near * Math.tan(this.fov * Math.PI / 360), a = innerWidth / innerHeight;
    this.projectionMatrix.makePerspective(-t * a, t * a, t, -t, this.near, this.far, this.coordinateSystem, this.reversedDepth);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  };
  function basis() {            // the classic camera's axes at this yaw
    const h = Math.SQRT2; dir.set(Math.sin(yaw) * h, PITCH, Math.cos(yaw) * h).normalize(); fwd.copy(dir).negate();
    right.crossVectors(fwd, d.set(0, 1, 0)).normalize(); up.crossVectors(right, fwd).normalize();
  }
  const ELEV = Math.atan2(PITCH, Math.SQRT2);        // the classic camera's own angle: a swoop starts and ends there
  const fovOf = m => (m === 'first' ? fovUser : clamp(fovUser - 14, 40, 90));
  const above = () => (view / rig.effective) / 2 / Math.tan(fovOf('third') * Math.PI / 360);      // how far off the third person lens sees as much as classic does
  function setLens(l) {
    if (l === lens) return; lens = l; const o = l === 'classic';
    camera.isOrthographicCamera = o; camera.isPerspectiveCamera = !o; camera.near = o ? 0.1 : 0.08; nowDir.copy(dir); room = 1; started = started && !o;
    if (!o) camera.fov = fov = fovOf(l);
    rig.project();
  }
  let zoom = ZOOM.def, zoomWant = ZOOM.def, fit = 1, inShop = false, last = null, started = false, spin = 0, distWant = LENS.third.dist, held = false, heldYaw = YAW0;

  const rig = {
    dir, fwd, right, up,
    /** Over a border (js/crossing.js): the world has moved under the hero from (x0, z0) to (x, z) and turned by a. Nothing on the screen moves. */
    shift(x0, z0, x, z, a = 0) {
      const s = Math.sin(a), c = Math.cos(a), rot = v => { const vx = v.x, vz = v.z; v.x = vx * c + vz * s; v.z = vz * c - vx * s; };
      for (const v of [focus, eyeAt, prev, last]) if (v) { v.x -= x0; v.z -= z0; rot(v); v.x += x; v.z += z; }
      if (!a) return;
      rot(lead); rot(push); const v = { x: vx.v, z: vz.v }; rot(v); vx.v = v.x; vz.v = v.z;
      yaw = wrap(yaw + a); heldYaw = wrap(heldYaw + a); if (faced !== null) faced = wrap(faced + a); if (go?.out) { go.y0 += a; go.y1 += a; }
      found = null; basis(); nowDir.copy(dir);
    },
    // main.js: how much of the way from the eyes to the camera is open, 0..1 (cave walls, buildings), and how high the ground is
    clear: null, ground: null,
    // main.js: is there wall at this very spot?, and which way is out of one that is too near ([x, z] metres)
    inside: null, off: null,
    onMode: null,                              // (mode) => {}: the wheel went in or out of first person
    shoulder: 0,                               // third person: metres the camera stands to the right, so the crosshair is not on the hero's back
    turn: true, bob: 1,                        // settings: may the camera drift by itself, and how much the head bobs
    get mode() { return mode; }, get lens() { return lens; }, get yaw() { return yaw; }, get pitch() { return pitch; }, get dist() { return dist; }, get swooping() { return !!go; },
    get reach() { return dist * room; },       // how far from the eyes the camera really is
    get near() { return near; },               // and how far from the hero's body (its axis, feet to head)
    get tilt() { return tilt; },               // how much of the view's pitch is the camera's own help, not the player's
    get fov() { return fovUser; }, set fov(v) { fovUser = clamp(+v || FOV.def, FOV.min, FOV.max); if (lens !== 'classic' && !go) { camera.fov = fov = fovOf(lens); rig.project(); } },
    /** The way "forward" is on the ground: [x, z]. */
    get heading() { return [-Math.sin(yaw), -Math.cos(yaw)]; },
    /** The keys as a step on the ground: sx right, sy back (toward the player). */
    step(sx, sy) { const [fx, fz] = rig.heading; return [-fz * sx - fx * sy, fx * sx - fz * sy]; },
    /** Which way on the screen something lies: a step (dx, dz) on the ground as a direction [right, down], length 1. */
    onScreen(dx, dz) {
      const s = Math.sin(yaw), c = Math.cos(yaw), r = dx * c - dz * s, f = (dx * s + dz * c) * (lens === 'classic' ? Math.sin(ELEV) : 1), l = Math.hypot(r, f) || 1; return [r / l, f / l];
    },
    setMode(m, snap = true) {
      if (!MODES.includes(m) || m === mode) return; const was = mode; mode = m; still = 9;
      if (m === 'classic') heldYaw = YAW0; else if (snap || lens === 'classic') pitch = LENS[m].pitch;
      if (snap || held) { go = null; if (m === 'classic') yaw = YAW0; if (m === 'third') dist = distWant = LENS.third.dist; basis(); if (!held) setLens(m); return; }
      const low = lens === 'classic';
      if (m === 'classic') go = { t: 0, p0: pitch, d0: lens === 'first' ? 0 : dist, f0: fov, p1: ELEV, d1: above(), f1: fovOf('third'), out: true, y0: yaw, y1: yaw + wrap(YAW0 - yaw) };
      else {
        const p1 = low ? LENS[m].pitch : clamp(pitch, LENS[m].lo, LENS[m].hi); 
        go = { t: 0, p0: low ? ELEV : pitch, d0: low ? above() : was === 'first' ? 0 : dist * room, f0: low ? fovOf('third') : fov, p1, d1: m === 'first' ? 0 : distWant, f1: fovOf(m), out: false };
        if (m === 'third') dist = distWant; setLens(m); fov = go.f0; pitch = p1;
      }
    },
    /** Turn the camera: dx, dy in radians (right, down). */
    look(dx, dy) { if (held) return; still = 0; spin = 0; yaw = wrap(yaw - dx); if (lens === 'classic') { basis(); nowDir.copy(dir); } else if (!go) pitch = clamp(pitch + dy, LENS[mode].lo, LENS[mode].hi); if (go?.out) go.y0 = go.y1 = yaw; },
    face(y, p) { yaw = wrap(y); if (p != null) pitch = p; still = 9; basis(); nowDir.copy(dir); },
    /** Classic: back to the north-west, the way the game was made to be seen. */
    north() { if (lens === 'classic' && !held) spin = wrap(YAW0 - yaw); },
    get zoom() { return zoom; },                 // the player's wheel zoom (eased)
    get fightZoom() { return fit; },             // extra zoom-out for a framed fight / the shop
    get effective() { return (inShop ? zoom / ZOOM.def : zoom) * fit; },
    wheel(deltaY) {
      const out = deltaY > 0;
      if (lens === 'classic') { zoomWant = clamp(zoomWant * (out ? 1 / ZOOM.step : ZOOM.step), ZOOM.min, ZOOM.max); return; }
      if (mode === 'first') { if (out) { distWant = LENS.third.min * 1.15; rig.setMode('third', false); rig.onMode?.(mode); } return; }
      if (!out && distWant <= LENS.third.min + 0.01) { rig.setMode('first', false); rig.onMode?.(mode); return; }
      distWant = clamp(distWant * (out ? 1.14 : 1 / 1.14), LENS.third.min, LENS.third.max);
    },
    setZoom(z, snap) { zoomWant = clamp(z, ZOOM.min, ZOOM.max); if (snap) { zoom = zoomWant; rig.project(); } },
    project() {
      const a = innerWidth / innerHeight, v = lens === 'classic' ? view / rig.effective : VIEW3;
      camera.left = -v * a / 2; camera.right = v * a / 2; camera.top = v / 2; camera.bottom = -v / 2;
      camera.updateProjectionMatrix();
    },
    // s: { hero, eye (metres up), speed, travel (walking to a click: the way it goes, [x, z]), frame: { pts: [{ x, y, z }], bias, margin, minZoom } | null, shop: { x, z, zoom } | null, flat, snap }
    follow(dt, s) {
      const h = s.hero, low = !!s.shop || !!s.flat, z0 = rig.effective;
      // a shop and the opening have their own framing, always from the south-east: the player's turn and lens wait until it is over
      if (low !== held) { held = low; if (low) { go = null; heldYaw = yaw; yaw = YAW0; } else yaw = heldYaw; spin = 0; basis(); }
      inShop = !!s.shop;
      if (!go) setLens(low ? 'classic' : mode);
      if (lens !== 'classic') { orbit(dt, s); return; }
      if (spin) { const k = Math.abs(spin) < 0.004 ? spin : spin * (1 - Math.exp(-dt * 11)); yaw = wrap(yaw + k); spin -= k; basis(); nowDir.copy(dir); }
      zoom = s.snap ? zoomWant : zoom + (zoomWant - zoom) * (1 - Math.exp(-dt * 12));
      if (Math.abs(zoom - zoomWant) < 1e-4) zoom = zoomWant;
      aim.set(h.x, 0, h.z);
      let want = 1, time = 0.13;
      const aspect = innerWidth / innerHeight;
      // how fast the hero is really moving (for the look-ahead)
      if (last && dt > 0) { d.set(h.x - last.x, 0, h.z - last.z); if (d.length() > 3) d.set(0, 0, 0); d.multiplyScalar(LEAD.time / dt); if (d.length() > LEAD.max) d.setLength(LEAD.max); }
      else d.set(0, 0, 0);
      (last || (last = new THREE.Vector3())).set(h.x, 0, h.z);
      if (s.shop) { aim.set(s.shop.x, 0, s.shop.z); want = s.shop.zoom; lead.set(0, 0, 0); time = 0.2; }
      else if (s.frame) {
        const f = s.frame, pts = f.pts;
        let x0 = h.x, x1 = h.x, zz0 = h.z, zz1 = h.z;
        for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); zz0 = Math.min(zz0, p.z); zz1 = Math.max(zz1, p.z); }
        aim.set(h.x + ((x0 + x1) / 2 - h.x) * f.bias, 0, h.z + ((zz0 + zz1) / 2 - h.z) * f.bias);
        let half = Math.max(Math.abs(d.set(h.x - aim.x, 1, h.z - aim.z).dot(up)) + f.margin, (Math.abs(d.dot(right)) + f.margin) / aspect);
        for (const p of pts) { d.set(p.x - aim.x, p.y, p.z - aim.z); half = Math.max(half, Math.abs(d.dot(up)) + f.margin, (Math.abs(d.dot(right)) + f.margin) / aspect); }
        want = Math.max(f.minZoom / zoom, Math.min(1, (view / zoom / 2) / half));     // minZoom is absolute (the old view = 1)
          if (f.at) { aim.set(f.at.x, 0, f.at.z); want = Math.max(f.minZoom / zoom, Math.min(1, (view / zoom / 2) / f.at.half)); }      // a look that knows exactly where it wants the camera: the spot and half the height of the picture, in metres
        lead.multiplyScalar(Math.exp(-dt * 3)); time = 0.3;
      } else {
        lead.lerp(d, 1 - Math.exp(-dt * LEAD.ease));
        aim.add(lead);
      }
      fit = s.snap ? want : fit + (want - fit) * Math.min(1, dt * 2.5);
      if (Math.abs(fit - want) < 1e-4) fit = want;
      if (Math.abs(rig.effective - z0) > 1e-5 || s.snap) rig.project();
      if (s.snap || !started || focus.distanceTo(aim) > 16) { focus.copy(aim); vx.v = vz.v = 0; lead.set(0, 0, 0); started = true; }
      else { focus.x = smoothDamp(focus.x, aim.x, vx, time, dt); focus.z = smoothDamp(focus.z, aim.z, vz, time, dt); }
      const want3 = inShop ? shopDir : dir;
      if (s.snap) nowDir.copy(want3); else nowDir.lerp(want3, Math.min(1, dt * 4)).normalize();
      focus.y = settle(dt, s);
      camera.position.copy(focus).addScaledVector(nowDir, DIST);
      camera.lookAt(focus); focus.y = 0;
    },
  };
  // third and first: round the hero's eyes
  // the ground the hero stands on (s.land, metres above the plain): followed softly, so that a bump moves nothing. Over the edge of a
  // cliff s.land goes down with him and s.fall says how closely it is followed (1/s): then nothing is too far to be followed
  let base = 0;
  const settle = (dt, s) => { const to = s.land || 0; base = s.snap || !(dt > 0) && !started || !s.fall && Math.abs(to - base) > 4 ? to : base + (to - base) * (1 - Math.exp(-dt * (s.fall || 14))); return base; };
  function orbit(dt, s) {
    const h = s.hero, first = mode === 'first'; still += dt; over += (rig.shoulder - over) * (s.snap ? 1 : Math.min(1, dt * 7));
    if (s.eye) eye = s.snap || !started ? s.eye : eye + (s.eye - eye) * Math.min(1, dt * 8);
    if (s.snap || !started || Math.hypot(eyeAt.x - h.x, eyeAt.z - h.z) > 8) { eyeAt.set(h.x, 0, h.z); prev.copy(eyeAt); started = true; if (s.snap) { go = null; dist = distWant; room = 1; } }
    else { const k = first ? 1 : 1 - Math.exp(-dt * 24); eyeAt.x += (h.x - eyeAt.x) * k; eyeAt.z += (h.z - eyeAt.z) * k; }
    const moved = Math.min(1, Math.hypot(eyeAt.x - prev.x, eyeAt.z - prev.z)); prev.copy(eyeAt);
    if (rig.turn && !go && !first && still > DRIFT && dt > 0) drift(dt, s);
    let p = pitch, D = first ? 0 : dist, f = fovOf(mode);
    if (!go) dist = D = first ? dist : dist + (distWant - dist) * (1 - Math.exp(-dt * 12));
    if (first) D = 0;
    if (go) {
      go.t = Math.min(1, go.t + dt / SWOOP); const k = ease(go.t);
      p = go.p0 + ((go.out ? go.p1 : pitch) - go.p0) * k; D = go.d0 + (go.d1 - go.d0) * k; f = go.f0 + (go.f1 - go.f0) * k;
      if (go.out) { yaw = wrap(go.y0 + (go.y1 - go.y0) * k); }
      if (go.t >= 1) { const o = go.out; go = null; if (o) { yaw = YAW0; basis(); focus.set(eyeAt.x, 0, eyeAt.z); vx.v = vz.v = 0; lead.set(0, 0, 0); setLens('classic'); started = true; last = null; rig.follow(0, { ...s, snap: true }); return; } }
    }
    basis();
    if (Math.abs(f - camera.fov) > 0.01) { camera.fov = fov = f; rig.project(); }
    // a stride is about 2.4 m: two steps, down and up with each, a little to the side with every other
    let by = 0, bx = 0;
    if (first && rig.bob > 0) { stride += moved / 2.4 * Math.PI * 2; const on = dt > 0 ? clamp(moved / dt / 4, 0, 1.2) : step; step += (on - step) * Math.min(1, dt * 8); by = -Math.abs(Math.sin(stride)) * 0.045 * step * rig.bob; bx = Math.cos(stride) * 0.022 * step * rig.bob; }
    let sx = Math.sin(yaw), cz = Math.cos(yaw); const level = eye + (s.y || 0) + settle(dt, s), y0 = level, now = s.snap || !(dt > 0), sp0 = Math.sin(p), cp0 = Math.cos(p);
    if (D < 0.02) { lift = tilt = side = tight = veer = vLift.v = vTilt.v = vSide.v = 0; faced = null; near = 0; push.set(0, 0, 0); camera.position.set(eyeAt.x + cz * bx, y0 + by, eyeAt.z - sx * bx); d.set(camera.position.x - sx * cp0, camera.position.y - sp0, camera.position.z - cz * cp0); camera.lookAt(d); room = 1; return; }
    // a wall that leans over the hero has his eyes in it: the camera turns round a point beside them, in the open
    const [ax, az] = rig.off?.(eyeAt.x, y0, eyeAt.z) || [0, 0], kp = now ? 1 : 1 - Math.exp(-dt * (Math.hypot(ax, az) > Math.hypot(push.x, push.z) ? 18 : 5)); push.x += (ax - push.x) * kp; push.z += (az - push.z) * kp;
    const ex = eyeAt.x + push.x, ez = eyeAt.z + push.z;
    // metres of open way from the eyes, at this height and this much round to the side; k: how much of the shoulder it is over, L: as far as anybody asks
    const way = (q, turn = 0, k = arm, L = D, y0 = level) => {
      const S = Math.sin(yaw + turn), C = Math.cos(yaw + turn), sq = Math.sin(q), cq = Math.cos(q), o = over * k * Math.min(1, D / 3) * L / D; let m = 1;
      if (sq < 0) { const g = (rig.ground?.(ex + S * cq * L, ez + C * cq * L) || 0) + 0.3; if (y0 + sq * L < g) m = Math.max(0.05, (y0 - g) / (-sq * L)); }
      return (rig.clear ? Math.min(m, rig.clear(ex, y0, ez, ex + S * cq * L + C * o, y0 + sq * L, ez + C * cq * L - S * o)) : m) * L;
    };
    // over the shoulder only where there is room for it on that side, and not from above
    if (over > 0.01) { const free = way(p, 0, 1) > way(p, 0, 0) - 0.1; arm += ((free ? 1 - step01(SOFT, 0.9, lift) : 0) - arm) * (now ? 1 : 1 - Math.exp(-dt * 5)); } else arm = 1;
    if (now || faced === null) veer = 0; else veer += (wrap(yaw - faced) / dt - veer) * (1 - Math.exp(-dt * 10)); faced = yaw;
    const back = way(p), soon = Math.abs(veer) < 0.3 ? 0 : clamp(veer * SOON, -0.6, 0.6), then = soon ? Math.min(back, way(p, soon)) : back;      // (then: the room there will be in a moment, if he goes on turning)
    const need = q => NEAR + HIGH * clamp((q - p) / (OVER - p), 0, 1) ** 2; let want = 0, round = 0, far = then;
    // the first height with room enough (and not a gap it would only just fit), or the best there is; and what it costs to go there
    const seek = on => {
      const L = Math.min(D, NEAR + HIGH + 0.3); let cost = 1e9, most = 0, best = 0, round = 0;
      for (const turn of [0, SLIDE / 2, -SLIDE / 2, SLIDE, -SLIDE]) {
        const at = q => Math.min(way(q, turn + on, arm, L), way(q + 0.08, turn + on, arm, L)); let got = at(p), to = p, q = p;
        if (got < need(p)) for (got += 0.2; q < PAST;) { const from = q; q = Math.min(q < OVER ? OVER : PAST, q + 0.16); const r = at(q); if (r >= need(q)) { for (let i = 0, a = from, b = q; i < 4; i++) { const m = (a + b) / 2; if (at(m) >= need(m)) q = b = m; else a = m; } got = 9; to = q; break; } if (r > got) { got = r; to = q; } }
        const c = Math.max(0, to - p - SAG) + Math.abs(turn) * 0.8 + Math.max(0, NEAR - got) * 2 + (turn * side < -0.01 ? 0.2 : 0); if (c < cost - 0.02) { cost = c; most = got; best = to - p; round = turn; }
        if (cost < 0.05) break;
      }
      // no room overhead either (under a root, in the last hand of a tunnel): well round to one side of him then, the nearest that is open. "Forward" stays where it was
      if (most < ROOM + (Math.abs(side) > SLIDE ? 0.25 : 0)) for (let a = SLIDE + 0.2; a < 1.1; a += 0.2) for (const y of side < 0 ? [-a, a] : [a, -a]) if (way(Math.max(p, 0.3), y + on, arm, L) > NEAR) return { to: Math.max(p, 0.3), round: y, far: NEAR, t: 0.05 };
      return { to: p + best, round, far: Math.min(most, need(p + best) * 1.1), t: 0.05 };
    };
    if (!go && then < Math.min(2.6, D) - 0.05) {
      const soft = SOFT * (1 - step01(NEAR, Math.min(2.6, D), then));
      if (then < NEAR && p < OVER) {      // (a search twenty times a second will do: what comes of it is smoothed anyway)
        if (!found || now || (found.t -= dt) <= 0) { const a = back < NEAR ? seek(0) : null, b = then < back || soon && a ? seek(soon) : null; found = a && b ? (b.to > a.to ? b : a) : a || b || seek(0); }
        round = found.round; want = Math.max(0, found.to - p); far = found.far;
      } else found = null;
      if (want < soft && way(p + soft, round) > (round ? way(p, round) : back) - 0.1) want = soft;      // (not into a low roof)
    }
    // a bump of the wall that is gone in a moment moves nothing
    tight = now ? 1 : clamp(tight + (want > SOFT || round ? dt : -dt) / HOLD, 0, 1); const sure = ease(tight); want = Math.min(want, SOFT) + Math.max(0, want - SOFT) * sure; round *= sure;
    // where his head is, seen from there: so far below the way ahead. The tilt is worked out from where he looked when it began, and his mouse moves the view as it always does
    const w = p + want, low = go ? 0 : Math.atan2(Math.sin(w) * far + 0.2, Math.cos(w) * Math.cos(round) * far + push.x * sx + push.z * cz) - SAG - 0.06 * step01(0.3, 1.2, want);
    if (tilt < 0.01 && !helping) ownPitch = p;
    const help = Math.max(0, Math.min(low, STEEP) - ownPitch) * step01(-0.55, -0.15, ownPitch);      // (somebody who looks up on purpose is not turned down again)
    helping = help > 0.01;
    if (now) { lift = want; tilt = help; side = round; vLift.v = vTilt.v = vSide.v = 0; }
    else { lift = smoothDamp(lift, want, vLift, want > lift ? RISE : TILT, dt); tilt = smoothDamp(tilt, help, vTilt, TILT, dt); side = smoothDamp(side, round, vSide, TILT, dt); if (!want && lift < 1e-3) lift = 0; if (!help && tilt < 1e-4) tilt = 0; if (!round && Math.abs(side) < 1e-3) side = 0; }
    sx = Math.sin(yaw + side); cz = Math.cos(yaw + side); const q = Math.min(PAST, p + lift), sq = Math.sin(q), cq = Math.cos(q), o = over * arm * Math.min(1, D / 3);
    let open = lift || side ? way(q, side) : back; const hard = open, high = step01(SOFT, 0.9, lift); open = Math.min(open, D + (need(q) * 1.1 - D) * high);
    if (!go && high < 1) for (const [a, leave] of SIDES) for (const y of [-a, a]) { const r = way(q, side + y); if (r < D - 0.05) open = Math.min(open, Math.max(Math.min(hard, r), r + (D - r) * (leave + (1 - leave) * high))); }
    // down a cliff the brow he left comes between them all at once: the camera is on its way in before it does
    if (!s.fall) vRoom.v = 0; else if (s.vy < 2) for (const t of [0.12, 0.24, 0.36, 0.48]) open = Math.min(open, way(q, side, arm, D, Math.max(eye + s.floor, y0 + Math.min(0, s.vy * t - 10 * t * t))));
    open = clamp(open / D, Math.min(1, 0.12 / D), 1);
    // in at a glide, but never through a wall: whatever of the way lies in one is skipped. Out again gently
    const put = r => camera.position.set(ex + sx * cq * D * r + cz * o * r, y0 + sq * D * r, ez + cz * cq * D * r - sx * o * r);
    if (now) room = open;
    else { if (s.fall) room = smoothDamp(room, open, vRoom, 0.12, dt); else room += (open - room) * (1 - Math.exp(-dt * (open < room ? (hard < room * D - 0.02 ? 16 : 8) : 3.2 + 5 * high))); if (rig.inside) for (put(room); room > open && rig.inside(camera.position.x, camera.position.y, camera.position.z); put(room)) room = Math.max(open, room - 0.08 / D); }
    put(room);
    if (sq > 0) { const g = (rig.ground?.(camera.position.x, camera.position.z) || 0) + 0.3; if (camera.position.y < g) camera.position.y = g; }
    near = Math.hypot(camera.position.x - eyeAt.x, Math.max(0, camera.position.y - y0 + 0.15), camera.position.z - eyeAt.z);
    const eyeTurn = yaw + side - clamp(side, -SLIDE, SLIDE); sx = Math.sin(eyeTurn); cz = Math.cos(eyeTurn);
    const v = tilt ? Math.min(Math.max(OVER, p), p + tilt) : p, sv = Math.sin(v), cv = Math.cos(v);
    camera.lookAt(d.set(camera.position.x - sx * cv, camera.position.y - sv, camera.position.z - cz * cv));
  }
  // nobody has touched the camera for a while: get round behind a hero on its way to a click, and keep a boss in the picture
  function drift(dt, s) {
    const f = s.frame?.pts?.[0]; let want = null, slack = 0, rate = 0;
    if (f && Math.hypot(f.x - eyeAt.x, f.z - eyeAt.z) > 1.5) { want = Math.atan2(eyeAt.x - f.x, eyeAt.z - f.z); slack = Math.atan(Math.tan(camera.fov * Math.PI / 360) * innerWidth / innerHeight) * 0.55; rate = 1.7; }
    else if (s.travel) { want = Math.atan2(-s.travel[0], -s.travel[1]); slack = 0.25; rate = 1.3; }
    if (want == null) return;
    const off = wrap(want - yaw), over = Math.abs(off) - slack; if (over <= 0) return;
    yaw = wrap(yaw + Math.sign(off) * over * (1 - Math.exp(-dt * rate * Math.min(1, (still - DRIFT) * 1.2))));
  }
  return rig;
}
