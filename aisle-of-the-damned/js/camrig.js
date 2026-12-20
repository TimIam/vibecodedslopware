// The camera rig. main.js owns the orthographic camera and decides WHAT has to be on screen (the hero, a framed
// boss fight, the shop room); this file decides how the camera gets there.
//
// Round 2: the default view is much closer and a little lower than the old one (a hero is ~110 px tall on a 1080p
// screen instead of ~55, and the lower pitch shows faces under hat brims), so the rig also has to do what a wide
// view did for free:
//   - a damped follow instead of a plain lerp (no rubber band at a run, no jitter when the hero stops)
//   - a short look-ahead in the direction of travel
//   - a lean toward the current target, and a zoom-out when the target is too far to fit (ranged classes reach
//     25-30 m; the view is ~25 m wide), never wider than the old default
//   - an eased mouse wheel (ZOOM.min .. ZOOM.max)
// Boss framing (main.js fightFrame) and the shop (shop-view.js framing) keep their old absolute sizes: both
// were tuned against the old view, so they are computed against zoom 1 and are not affected by the closer default.
import * as THREE from 'three';

export const ZOOM = { def: 1.7, min: 0.85, max: 3.4, step: 1.1 };
const PITCH = 1.12;          // camera direction (1, PITCH, 1): ~38 degrees above the ground (was 1.35, ~44)
const SHOP_PITCH = 1.35;     // the shop room is framed whole by shop-view.js at the old pitch
const LEAD = { time: 0.34, max: 2.3, ease: 2.6 };            // look-ahead: seconds of travel, metres, how fast it builds
const LEAN = { from: 5, full: 20, share: 0.45, margin: 3 };   // target lean: starts / is full at these distances
const FIT_MIN = 1.0;         // the target fit never zooms out past the old default view
const DIST = 60;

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
  let zoom = ZOOM.def, zoomWant = ZOOM.def, fit = 1, inShop = false, last = null, started = false;

  const rig = {
    dir, fwd, right, up,
    get zoom() { return zoom; },                 // the player's wheel zoom (eased)
    get fightZoom() { return fit; },             // extra zoom-out for a framed fight / a far target / the shop
    get effective() { return (inShop ? zoom / ZOOM.def : zoom) * fit; },
    wheel(deltaY) { zoomWant = Math.max(ZOOM.min, Math.min(ZOOM.max, zoomWant * (deltaY > 0 ? 1 / ZOOM.step : ZOOM.step))); },
    setZoom(z, snap) { zoomWant = Math.max(ZOOM.min, Math.min(ZOOM.max, z)); if (snap) { zoom = zoomWant; rig.project(); } },
    project() {
      const a = innerWidth / innerHeight, v = view / rig.effective;
      camera.left = -v * a / 2; camera.right = v * a / 2; camera.top = v / 2; camera.bottom = -v / 2;
      camera.updateProjectionMatrix();
    },
    // s: { hero, target, frame: { pts: [{ x, y, z }], bias, margin, minZoom } | null, shop: { x, z, zoom } | null, snap }
    follow(dt, s) {
      const h = s.hero;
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
        const t = s.target;
        if (t && t !== h && t.alive !== false) {
          const tx = t.x - h.x, tz = t.z - h.z, len = Math.hypot(tx, tz);
          const k = Math.min(1, Math.max(0, (len - LEAN.from) / (LEAN.full - LEAN.from)));
          const share = k * k * (3 - 2 * k) * LEAN.share;
          aim.x += tx * share; aim.z += tz * share;
          if (len > LEAN.from) {
            let half = 0;
            for (const p of [[h.x, 1.2, h.z], [t.x, 1.4, t.z]]) { d.set(p[0] - aim.x, p[1], p[2] - aim.z); half = Math.max(half, Math.abs(d.dot(up)) + LEAN.margin, (Math.abs(d.dot(right)) + LEAN.margin) / aspect); }
            want = Math.max(Math.min(1, FIT_MIN / zoom), Math.min(1, (view / zoom / 2) / half));
          }
          time = 0.2;
        }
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
