// The camera rig. main.js owns the orthographic camera and decides WHAT has to be on screen (the hero, a framed
// boss fight, the shop room); this file decides how the camera gets there.
//
// Round 2: the default view is much closer and a little lower than the old one (a hero is ~110 px tall on a 1080p
// screen instead of ~55, and the lower pitch shows faces under hat brims), so the rig also has to do what a wide
// view did for free:
//   - a damped follow instead of a plain lerp (no rubber band at a run, no jitter when the hero stops)
//   - a short look-ahead in the direction of travel
//   - an eased mouse wheel (ZOOM.min .. ZOOM.max)
// The camera stays on the hero whatever is targeted: it used to lean toward a far target and zoom out to fit it, so
// a monster running home (evade) dragged the view away from the player.
// Boss framing (main.js fightFrame) and the shop (shop-view.js framing) keep their old absolute sizes: both
// were tuned against the old view, so they are computed against zoom 1 and are not affected by the closer default.
import * as THREE from 'three';

export const ZOOM = { def: 1.7, min: 0.85, max: 3.4, step: 1.1 };
const PITCH = 1.12;          // camera direction (1, PITCH, 1): ~38 degrees above the ground (was 1.35, ~44)
const SHOP_PITCH = 1.35;     // the shop room is framed whole by shop-view.js at the old pitch
const LEAD = { time: 0.34, max: 2.3, ease: 2.6 };            // look-ahead: seconds of travel, metres, how fast it builds
const DIST = 60;
// The three cameras: 'classic' (from above, no perspective), 'third' (behind the hero) and 'first' (through its eyes).
// It is one camera object whose lens is swapped, so everything that holds it keeps working: isOrthographicCamera says
// which lens is on, and left / right / top / bottom always say roughly how many metres are in view.
export const MODES = ['classic', 'third', 'first'];
const LENS = { third: { fov: 58, dist: 5.6, min: 2.6, max: 11, eye: 1.55, pitch: 0.36, lo: -0.35, hi: 1.25 }, first: { fov: 72, dist: 0, eye: 1.62, pitch: 0.04, lo: -1.2, hi: 1.2 } };
const YAW0 = Math.PI / 4;       // where the camera stands round the hero: x = sin(yaw), z = cos(yaw)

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
  let mode = 'classic', yaw = YAW0, pitch = LENS.third.pitch, dist = LENS.third.dist, room = 1;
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
  let zoom = ZOOM.def, zoomWant = ZOOM.def, fit = 1, inShop = false, last = null, started = false;

  const rig = {
    dir, fwd, right, up, clear: null,          // clear(x0, z0, x1, z1): how much of that line is open, 0..1 (main.js), so walls do not hide the hero
    get mode() { return mode; }, get yaw() { return yaw; }, get pitch() { return pitch; }, get dist() { return dist; },
    /** The way "forward" is on the ground: [x, z]. */
    get heading() { return [-Math.sin(yaw), -Math.cos(yaw)]; },
    setMode(m) {
      if (!MODES.includes(m) || m === mode) return; mode = m; const o = m === 'classic';
      camera.isOrthographicCamera = o; camera.isPerspectiveCamera = !o; camera.near = 0.1;
      if (!o) { camera.fov = LENS[m].fov; pitch = LENS[m].pitch; } else { yaw = YAW0; basis(); }
      nowDir.copy(dir); rig.project();
    },
    /** Turn the camera: dx, dy in radians. */
    look(dx, dy) { yaw -= dx; if (mode === 'classic') { basis(); nowDir.copy(dir); } else pitch = Math.max(LENS[mode].lo, Math.min(LENS[mode].hi, pitch + dy)); },
    face(y, p) { yaw = y; if (p != null) pitch = p; basis(); nowDir.copy(dir); },
    get zoom() { return zoom; },                 // the player's wheel zoom (eased)
    get fightZoom() { return fit; },             // extra zoom-out for a framed fight / the shop
    get effective() { return (inShop ? zoom / ZOOM.def : zoom) * fit; },
    wheel(deltaY) { if (mode === 'third') { dist = Math.max(LENS.third.min, Math.min(LENS.third.max, dist * (deltaY > 0 ? 1.12 : 1 / 1.12))); return; } if (mode === 'first') return; zoomWant = Math.max(ZOOM.min, Math.min(ZOOM.max, zoomWant * (deltaY > 0 ? 1 / ZOOM.step : ZOOM.step))); },
    setZoom(z, snap) { zoomWant = Math.max(ZOOM.min, Math.min(ZOOM.max, z)); if (snap) { zoom = zoomWant; rig.project(); } },
    project() {
      const a = innerWidth / innerHeight, v = mode === 'classic' ? view / rig.effective : 22;
      camera.left = -v * a / 2; camera.right = v * a / 2; camera.top = v / 2; camera.bottom = -v / 2;
      camera.updateProjectionMatrix();
    },
    // s: { hero, frame: { pts: [{ x, y, z }], bias, margin, minZoom } | null, shop: { x, z, zoom } | null, snap }
    follow(dt, s) {
      const h = s.hero;
      if (mode !== 'classic' && !s.shop) {
        const L = LENS[mode], cp = Math.cos(pitch), sp = Math.sin(pitch), k = s.snap ? 1 : 1 - Math.exp(-dt * 22);
        if (s.snap || !started || Math.hypot(focus.x - h.x, focus.z - h.z) > 8) { focus.set(h.x, 0, h.z); started = true; } else { focus.x += (h.x - focus.x) * k; focus.z += (h.z - focus.z) * k; }
        if (mode === 'first') { camera.position.set(h.x, L.eye, h.z); camera.lookAt(h.x - Math.sin(yaw) * cp, L.eye - sp, h.z - Math.cos(yaw) * cp); return; }
        const far = dist * cp, want = rig.clear ? Math.max(0.18, rig.clear(focus.x, focus.z, focus.x + Math.sin(yaw) * far, focus.z + Math.cos(yaw) * far)) : 1;
        room = s.snap ? want : room + (want - room) * Math.min(1, dt * (want < room ? 18 : 4));
        const D = dist * room; camera.position.set(focus.x + Math.sin(yaw) * cp * D, Math.max(0.35, L.eye + sp * D), focus.z + Math.cos(yaw) * cp * D);
        camera.lookAt(focus.x, L.eye, focus.z); return;
      }
      const z0 = rig.effective;
      zoom = s.snap ? zoomWant : zoom + (zoomWant - zoom) * (1 - Math.exp(-dt * 12));
      if (Math.abs(zoom - zoomWant) < 1e-4) zoom = zoomWant;
      inShop = !!s.shop;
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
  return rig;
}
