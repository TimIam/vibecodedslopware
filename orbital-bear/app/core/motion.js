// Tracking results in, avatar state out. No DOM here, so the tests can run it in Node.
import { createRecovery } from './recovery.js';
import { oneEuro } from './filter.js';
import { LIMBS, clamp, ramp } from './state.js';

export const SETTINGS = { head: 1.2, mouth: 1, eyes: 1, mirror: true, body: true, autoReact: true };
// joints, named for the bear's own limbs. In a mirror the streamer's right arm is the one on
// screen right, which is the bear's left. MediaPipe landmark ids: 11/12 shoulders, 23/24 hips.
const JOINTS = { LeftArm: [12, 14], LeftForeArm: [14, 16], RightArm: [11, 13], RightForeArm: [13, 15], LeftUpLeg: [24, 26], LeftLeg: [26, 28], RightUpLeg: [23, 25], RightLeg: [25, 27] };
const SWAP = (n) => (n.startsWith('Left') ? n.replace('Left', 'Right') : n.replace('Right', 'Left'));

export function readFace({ matrix: m, shapes: b }) {
  const s = (n) => b[n] || 0, avg = (n) => (s(n + 'Left') + s(n + 'Right')) / 2;
  return {
    // MediaPipe's face axes: x to image right, y up, z toward the camera
    yaw: Math.atan2(m[8], m[10]), pitch: Math.asin(clamp(-m[9], -1, 1)), roll: Math.atan2(m[1], m[5]),
    tx: m[12], ty: m[13], tz: m[14],
    jaw: s('jawOpen'), blinkL: s('eyeBlinkLeft'), blinkR: s('eyeBlinkRight'),
    pucker: Math.max(s('mouthPucker'), s('mouthFunnel')), smile: avg('mouthSmile'), frown: avg('mouthFrown'),
    smirk: Math.abs(s('mouthSmileLeft') - s('mouthSmileRight')), wide: avg('eyeWide'),
    browUp: Math.max(s('browInnerUp'), avg('browOuterUp')), browDown: avg('browDown'),
    // positive = toward the streamer's own left, and down
    lookLeft: (s('eyeLookOutLeft') + s('eyeLookInRight') - s('eyeLookInLeft') - s('eyeLookOutRight')) / 2,
    lookDown: avg('eyeLookDown') - avg('eyeLookUp'),
  };
}
// Which reaction the face is making (0 = none).
export function readReaction(r) {
  if ((r.wide > 0.4 || r.browUp > 0.6) && r.jaw > 0.3) return 3;
  if (r.smirk > 0.3 && r.smile > 0.25) return 5;
  if (r.smile > 0.6 && r.jaw < 0.45) return 1;
  if (r.browDown > 0.4 && r.browUp < 0.2 && r.smile < 0.2) return 2;
  if (r.frown > 0.3 && r.smile < 0.15) return 4;
  return 0;
}

export function createMotion(saved) {
  const recovery = createRecovery(saved?.pose);
  let shoulders = saved?.shoulders || null, latest = null, fresh = false, pose = null, poseAt = -1e9, sampleShoulders = false;
  let pending = 0, pendingAt = 0, reaction = 0;
  const filters = {}, seen = {};
  const smooth = (k, v, now, cut, beta) => (filters[k] ||= oneEuro(cut, beta))(v, now);
  const visible = (i) => (seen[i] = (pose[i]?.[3] ?? 0) > (seen[i] ? 0.45 : 0.65)); // sticky, so a limb on the edge does not flap

  function torso() {
    if (!pose || !visible(11) || !visible(12)) return null;
    const [ax, ay, az] = pose[11], [bx, by, bz] = pose[12]; // 11 = the streamer's left shoulder, at image right
    return { roll: Math.atan2(by - ay, ax - bx), yaw: Math.atan2(az - bz, ax - bx) };
  }
  return {
    begin(now) { sampleShoulders = true; recovery.begin(now); },
    reset() { recovery.reset(); latest = pose = null; for (const k in filters) filters[k].reset(); },
    dismiss: () => recovery.dismiss(),
    get calibrated() { return !!recovery.neutral; },
    feed(result, now) { // one camera frame
      if (!result.keep) { latest = result.face ? readFace(result.face) : null; fresh = true; }
      if ('pose' in result) { pose = result.pose; if (pose) poseAt = now; }
    },
    update(now, settings = SETTINGS) {
      const f = recovery.tick(now, latest, fresh); fresh = false;
      const st = { live: 0, limbs: null }, side = settings.mirror ? 1 : -1;
      const bodyOn = settings.body && pose && now - poseAt < 500, t = bodyOn ? torso() : null;
      let store = null;
      if (f.savedPose) { if (t) shoulders = t; sampleShoulders = false; store = { pose: f.savedPose, shoulders }; }
      if (f.raw && f.neutral) {
        const r = f.raw, n = f.neutral, k = settings.head;
        // A mirror flips left and right: turning to the image's right turns the bear to screen left.
        st.yaw = clamp(-smooth('yaw', r.yaw - n.yaw, now, 1.6, 3) * k * side, -0.9, 0.9);
        st.pitch = clamp(smooth('pitch', r.pitch - n.pitch, now, 1.6, 3) * k, -0.7, 0.7);
        st.roll = clamp(smooth('roll', r.roll - n.roll, now, 1.6, 3) * k * side, -0.5, 0.5);
        st.x = clamp(-smooth('tx', r.tx - n.tx, now, 1.2, 0.1) * 0.006 * k * side, -0.12, 0.12);
        st.y = clamp(smooth('ty', r.ty - n.ty, now, 1.2, 0.1) * 0.004 * k, -0.04, 0.05);
        st.z = clamp(smooth('tz', r.tz - n.tz, now, 1.0, 0.1) * 0.006 * k, -0.03, 0.07);
        st.mouth = clamp((r.jaw - 0.04) * 2.2 * settings.mouth, 0, 1);
        st.pucker = ramp(r.pucker, 0.3, 0.8) * (1 - ramp(r.jaw, 0.3, 0.6)); st.smile = ramp(r.smile, 0.2, 0.75); st.frown = ramp(r.frown, 0.15, 0.6);
        st.brow = clamp(ramp(r.browUp, 0.2, 0.7) - ramp(r.browDown, 0.25, 0.7), -1, 1);
        const gx = smooth('gx', r.lookLeft, now, 2, 4), gy = smooth('gy', r.lookDown, now, 2, 4);
        // at rest the tracker reads slightly off centre, so small glances are ignored
        const look = Math.sign(gx - 0.1) * Math.max(0, Math.abs(gx - 0.1) - 0.1);
        st.gazeX = clamp(-look * 1.8 * side, -1, 1); st.gazeY = clamp(Math.sign(gy) * Math.max(0, Math.abs(gy) - 0.12) * 1.8, -1, 1);
        // Both lids leak into each other. When they clearly disagree it is a wink: believe the difference.
        const lo = 0.32 / settings.eyes, hi = 0.58 / settings.eyes, wink = r.blinkL - r.blinkR;
        let l = ramp(r.blinkL, lo, hi), rr = ramp(r.blinkR, lo, hi);
        const sure = ramp(Math.abs(wink), 0.22, 0.36);
        if (wink > 0) { l = Math.max(l, sure); rr *= 1 - sure; } else { rr = Math.max(rr, sure); l *= 1 - sure; }
        // looking down lowers the lids without a blink
        const droop = 1 - 0.55 * (1 - sure) * ramp(r.lookDown, 0.35, 0.8) * (1 - ramp(Math.min(r.blinkL, r.blinkR), 0.6, 0.75));
        [st.blinkL, st.blinkR] = side > 0 ? [l * droop, rr * droop] : [rr * droop, l * droop];
        st.live = 1;
        const cand = readReaction(r); // hold it a moment before he takes it, let it linger after
        if (cand !== pending) { pending = cand; pendingAt = now; }
        if (now - pendingAt > (pending ? 180 : 450)) reaction = pending;
        st.expr = settings.autoReact ? reaction : 0;
      } else reaction = pending = 0;
      if (bodyOn) {
        st.limbs = {};
        for (const n of LIMBS) {
          const [a, b] = JOINTS[n], out = side > 0 ? n : SWAP(n);
          if (!visible(a) || !visible(b)) { st.limbs[out] = null; continue; }
          // depth from one camera is the shakiest number here, so it counts for less
          const d = [-(pose[b][0] - pose[a][0]) * side, -(pose[b][1] - pose[a][1]), -(pose[b][2] - pose[a][2]) * 0.7], len = Math.hypot(...d) || 1;
          const v = d.map((c, i) => smooth(n + i, c / len, now, 1.3, 1.5)), vl = Math.hypot(...v) || 1;
          st.limbs[out] = v.map((c) => c / vl);
        }
        if (t) {
          const z = shoulders || { roll: 0, yaw: 0 };
          st.tRoll = clamp(smooth('tRoll', t.roll - z.roll, now, 1.2, 1.5) * side, -0.5, 0.5);
          st.tYaw = clamp(smooth('tYaw', t.yaw - z.yaw, now, 1.0, 1.0) * 0.7 * side, -0.6, 0.6);
        }
      }
      return { state: st, store, warning: f.warning, calibrating: f.calibrating, face: !!f.raw, body: !!(t || (st.limbs && Object.values(st.limbs).some(Boolean))) };
    },
  };
}
