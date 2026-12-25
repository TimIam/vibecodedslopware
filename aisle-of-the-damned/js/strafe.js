// Running another way than he faces: how the drawn body turns. No DOM, no three; it changes nothing but the picture.
//
// While the mouse turns the camera a hero faces where the player looks (main.js faceAhead: his skills, Backstab and the
// server go by that), and runs wherever the keys say. So the model is turned under him: hips and legs go round to the way
// he runs and stride along it, the head looks after where he faces. Behind him he does not turn: he steps backward.
//
//   off    radians from where he faces to where he runs (+ to his left), 0 while they agree or he stands
//   turn   how far his legs are turned, always by way of his front, never through his back: -BACK..BACK
//   back   0 he strides forward, 1 he steps backward (the stride plays the other way round)
//   aim    0 running, 1 striking or casting: then the chest stays square to where he faces
// main.js gives userData.strafe (off) for the hero, and userData.travel for other players (a Track of where they were seen).
export const RATE = 12;                          // a second: as fast as a model turns to its facing (main.js), so the button going down or up shows nothing
export const BACK = 120 * Math.PI / 180, FRONT = 105 * Math.PI / 180;      // past BACK he steps backward, inside FRONT he runs forward again
const HIPS = 0.35;                               // of the turn the hips leave to the legs in a blow
const CHEST = 0.12, HEAD = 0.32, NECK = 45 * Math.PI / 180;               // how much of the turn the chest and the head take back on the run
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export const fresh = () => ({ turn: 0, back: 0, aim: 0, rear: false, on: false, hips: 0, legs: 0, chest: 0, head: 0 });
/** Where the legs should be for a run `off` from the facing, with what they do now: [turn, backward?]. */
export function legsFor(off, rear = false) {
  off = wrap(off); const r = Math.abs(off) > (rear ? FRONT : BACK);
  return [r ? off - Math.sign(off) * Math.PI : off, r];
}
/** One frame. aim: 0..1. hips, legs (past the hips), chest and head (on the hips): radians for js/chars.js. */
export function step(S, dt, off, aim = 0) {
  const [to, rear] = legsFor(off || 0, S.rear), k = Math.min(1, dt * RATE); S.rear = rear;
  S.turn += (to - S.turn) * k; S.back += ((rear ? 1 : 0) - S.back) * k; S.aim += (aim - S.aim) * Math.min(1, dt * (aim > S.aim ? 18 : 7));
  if (!off && Math.abs(S.turn) < 0.002 && S.back < 0.004) S.turn = S.back = 0;
  S.on = S.turn !== 0 || S.back !== 0;
  S.hips = S.turn * (1 - HIPS * S.aim); S.legs = S.turn - S.hips;
  S.chest = -S.hips * (CHEST + (1 - CHEST) * S.aim); S.head = clamp(-S.turn * HEAD, -NECK, NECK) * (1 - S.aim);
  return S;
}

// Another player is seen five times a second, a step behind: which way he runs is told by where he was. Only two sightings that agree
// count, or everybody would twist for a moment in every turn; and somebody who faces about where he runs is left alone.
const FAR = 30 * Math.PI / 180, STALE = 0.35;
export class Track {
  constructor() { this.x = null; this.z = 0; this.t = 0; this.off = 0; this.was = 0; this.seen = false; }
  /** x, z, face as they arrived. Returns off. */
  see(dt, x, z, face) {
    this.t += dt;
    if (this.x == null) { this.x = x; this.z = z; return 0; }
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz);
    if (d > 5) { this.x = x; this.z = z; this.t = 0; this.off = this.was = 0; this.seen = false; return 0; }      // a door, not a run
    if (d > 0.3 && this.t > 0.08) {
      const o = wrap(Math.atan2(dx, dz) - face), wide = Math.abs(o) > FAR && d / this.t > 1; this.x = x; this.z = z; this.t = 0;
      this.off = wide && this.seen && Math.abs(wrap(o - this.was)) < 0.7 ? o : 0; this.was = o; this.seen = wide;
    } else if (this.t > STALE) { this.x = x; this.z = z; this.t = 0; this.off = 0; this.seen = false; }
    return this.off;
  }
}
