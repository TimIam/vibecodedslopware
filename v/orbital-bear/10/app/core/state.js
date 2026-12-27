// The one state every avatar understands. The studio makes it from the camera and mic,
// the relay carries it as JSON, and the overlay feeds it to whichever avatar is on screen.
// Directions are SCREEN directions in a mirror: x and yaw positive = screen right,
// pitch and gazeY positive = down, roll positive = clockwise, L = the eye on screen left.
export const NEUTRAL = Object.freeze({
  live: 0,                                   // 1 = a face is driving, 0 = idle on his own
  yaw: 0, pitch: 0, roll: 0,                 // head, radians
  x: 0, y: 0, z: 0,                          // body sway, rise, lean in
  tYaw: 0, tRoll: 0,                         // shoulders, radians
  mouth: 0, pucker: 0, smile: 0, frown: 0,   // 0..1
  brow: 0,                                   // -1 scowl .. 1 raised
  gazeX: 0, gazeY: 0, blinkL: 0, blinkR: 0,
  expr: 0,                                   // index into REACTIONS
  helmet: 0, afk: 0, shades: 0, frame: 1,
  hat: 0, prop: 0, wear: 0,                  // what he has on, see gear-list.js
  skin: 0xbaca62, // Sprig, packed sRGB
  santa: 0,                                  // how many Santa hats, see santa.js
});
export const LIMBS = ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'];
export const REACTIONS = ['none', 'happy', 'angry', 'shocked', 'sad', 'smug',
  'pog', 'laugh', 'cry', 'nervous', 'dance', 'love', 'sleepy']; // from here on only the avatars that do 'emotes'; add new ones at the end
// what an avatar without them does instead
export const PLAIN = { pog: 'shocked', laugh: 'happy', cry: 'sad', nervous: 'shocked', dance: 'happy', love: 'happy', sleepy: 'none' };
export const FRAMINGS = ['Full', 'Waist up', 'Close'];

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);

// Copy only known, finite values. Anything can post to a local port, so never trust the shape.
export function merge(into, from) {
  if (!from || typeof from !== 'object') return into;
  for (const k in NEUTRAL) if (typeof from[k] === 'number' && Number.isFinite(from[k])) into[k] = k === 'skin' ? clamp(Math.round(from[k]), 0, 0xffffff) : clamp(from[k], -10, k === 'expr' ? REACTIONS.length - 1 : 10);
  if ('limbs' in from) {
    into.limbs = {};
    for (const n of LIMBS) {
      const d = from.limbs?.[n];
      into.limbs[n] = Array.isArray(d) && d.length === 3 && d.every(Number.isFinite) && Math.hypot(...d) > 0.01 ? d : null;
    }
  }
  return into;
}
export function pack(state) {
  const out = {};
  for (const k in NEUTRAL) out[k] = Math.round((state[k] ?? 0) * 1000) / 1000;
  out.limbs = state.limbs ? Object.fromEntries(LIMBS.map((n) => [n, state.limbs[n]?.map((c) => Math.round(c * 1000) / 1000) ?? null])) : null;
  return out;
}
