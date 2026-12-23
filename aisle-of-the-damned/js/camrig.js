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
const LEVEL = -0.05, UP = -0.3;   // it goes up over a hero who looks level or down, and once up it stays until he looks up on purpose: the two apart, or a pixel of the mouse at the edge would throw it to and fro
const KEEP = 1.7, ROOM = 1.1, OVER = 1.545, PAST = 1.95;   // with less room than this behind the hero (metres) the camera goes up over it instead of into it, at most this steep; a wall that leans over its head pushes the camera a little past it, if there would not even be ROOM otherwise
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t);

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
  let over = 0, lift = 0, up3 = false, side = 0, go = null;                // a swoop in progress: { t, to, p0, d0, f0 (where it started), out }
  const eyeAt = new THREE.Vector3(), prev = new THREE.Vector3();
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
    // main.js: how much of the way from the eyes to the camera is open, 0..1 (cave walls, buildings), and how high the ground is
    clear: null, ground: null,
    onMode: null,                              // (mode) => {}: the wheel went in or out of first person
    shoulder: 0,                               // third person: metres the camera stands to the right, so the crosshair is not on the hero's back
    turn: true, bob: 1,                        // settings: may the camera drift by itself, and how much the head bobs
    get mode() { return mode; }, get lens() { return lens; }, get yaw() { return yaw; }, get pitch() { return pitch; }, get dist() { return dist; }, get swooping() { return !!go; },
    get reach() { return dist * room; },       // how far from the eyes the camera really is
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
      camera.position.copy(focus).addScaledVector(nowDir, DIST);
      camera.lookAt(focus);
    },
  };
  // third and first: round the hero's eyes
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
    let sx = Math.sin(yaw), cz = Math.cos(yaw); const y0 = eye + (s.y || 0); let sp = Math.sin(p), cp = Math.cos(p);
    if (D < 0.02) { lift = side = 0; camera.position.set(eyeAt.x + cz * bx, y0 + by, eyeAt.z - sx * bx); d.set(camera.position.x - sx * cp, camera.position.y - sp, camera.position.z - cz * cp); camera.lookAt(d); room = 1; return; }
    // the way out from the eyes to the camera: shorter where a wall, a roof or the ground is in it. In at once, out again gently
    const ox = cz * over * Math.min(1, D / 3), oz = -sx * over * Math.min(1, D / 3);
    const way = q => {
      const sq = Math.sin(q), cq = Math.cos(q); let o = 1;
      if (sq < 0) { const g = (rig.ground?.(eyeAt.x + sx * cq * D, eyeAt.z + cz * cq * D) || 0) + 0.3; if (y0 + sq * D < g) o = Math.max(0.05, (y0 - g) / (-sq * D)); }
      return rig.clear ? Math.min(o, rig.clear(eyeAt.x, y0, eyeAt.z, eyeAt.x + sx * cq * D + ox, y0 + sq * D, eyeAt.z + cz * cq * D + oz)) : o;
    };
    // backed against a wall (a door taken backwards, a corner) there is no room behind the hero, but there is over its head: it stays
    // in the picture, low in it, for the way ahead has to be there too. Not for somebody who looks up on purpose, and not with a
    // crosshair, which has to go on pointing at the enemy
    let open = way(p), want = 0, look = 0, round = 0;
    if (!go && p > (up3 ? UP : LEVEL) && p < OVER && !rig.shoulder && open * D < Math.min(KEEP, D * 0.9)) { let most = open * D + 0.2; for (let q = p; q < (most < ROOM ? PAST : OVER) && most < KEEP;) { q = Math.min(q < OVER ? OVER : PAST, q + 0.15); const r = Math.min(way(q), way(q - 0.05)) * D;      /* (not a gap it would only just fit) */ if (r > most) { most = r; want = q - p; } } if (most < (side ? ROOM + 0.3 : ROOM)) { want = 0;
      // no room overhead either (under a root, in the last hand of a tunnel): a little round to one side of it then, the nearest that is open. "Forward" stays where it was
      for (let a = 0.25; a < 1.1 && !round; a += 0.25) for (const y of side < 0 ? [-a, a] : [a, -a]) { sx = Math.sin(yaw + y); cz = Math.cos(yaw + y); if (way(Math.max(p, 0.3)) * D > ROOM + 0.3) { round = y; break; } }
    } }
    side = s.snap ? round : side + (round - side) * (1 - Math.exp(-dt * (round ? 14 : 5))); if (Math.abs(side) < 0.004) side = 0;
    sx = Math.sin(yaw + side); cz = Math.cos(yaw + side);
    up3 = want > 0; lift = s.snap ? want : lift + (want - lift) * (1 - Math.exp(-dt * (want > lift ? 26 : 5))); if (lift < 0.004) lift = 0;
    if (side) open = way(p);
    if (lift) { look = Math.min(0.3, lift * 0.4); p = Math.min(PAST, p + lift); look = Math.max(look, p - OVER); sp = Math.sin(p); cp = Math.cos(p); open = way(p); }
    open = clamp(open, Math.min(1, 0.55 / D), 1);
    room = s.snap || !(dt > 0) ? open : room + (open - room) * (1 - Math.exp(-dt * (open < room ? 45 : 3.2)));
    const R = D * room;
    camera.position.set(eyeAt.x + sx * cp * R + ox * room, y0 + sp * R, eyeAt.z + cz * cp * R + oz * room);
    if (sp > 0) { const g = (rig.ground?.(camera.position.x, camera.position.z) || 0) + 0.3; if (camera.position.y < g) camera.position.y = g; }
    if (look) { sp = Math.sin(p - look); cp = Math.cos(p - look); }
    camera.lookAt(d.set(camera.position.x - sx * cp, camera.position.y - sp, camera.position.z - cz * cp));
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
