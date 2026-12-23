// The painted bear's face: whole drawn frames for eyes and mouth, picked with a little stickiness
// so they never flicker, and swapped in about 50 ms so a half-open mouth is a drawn one, not a ghost.
import { image, texture } from './gl.js';
const ART = new URL('../art/painted/', import.meta.url).href;
export const FACE = {
  size: [1280, 720],                                        // units all positions below are in
  eyeBox: [460, 100, 360, 150], mouthBox: [480, 235, 320, 270], moodBox: [410, 85, 460, 430], rows: 6,
  eyeL: [0.4345, 0.2535], eyeR: [0.5635, 0.2535], eyeRad: [0.05, 0.04], browRad: [0.085, 0.08],
  mouth: [0.5, 0.515], mouthRad: [0.2, 0.175], nose: [0.5, 0.37],
};
const A = FACE.size[0] / FACE.size[1], pt = (v) => [v[0] * A, v[1]];
export const url = (f) => ART + f;
export const loadFaces = (gl) => Promise.all(['eyes.webp', 'mouths.webp', 'moods.webp'].map(async (f) => texture(gl, await image(url(f)))));
export const faceConstants = { uEyeBox: FACE.eyeBox, uMouthBox: FACE.mouthBox, uMoodBox: FACE.moodBox, uEyeL: pt(FACE.eyeL), uEyeR: pt(FACE.eyeR), uEyeRad: FACE.eyeRad, uBrowRad: FACE.browRad, uMouthC: pt(FACE.mouth), uMouthRad: FACE.mouthRad };

// rows in the sheets. eyes: open, sleepy, shut, look left, look right, brows up. mouths: closed, half, talk, wide, oo, smile
export function pickMouth(now, open, pucker, smile) {
  const H = 0.035, at = now >= 1 && now <= 3 ? now : 0, cuts = [0.1, 0.38, 0.72];
  let lvl = 0; for (let i = 0; i < 3; i++) if (open > cuts[i] + (at > i ? -H : H)) lvl = i + 1;
  if (lvl >= 2) return lvl;
  if (pucker > (now === 4 ? 0.35 : 0.5)) return 4;
  if (lvl === 1) return 1;
  return smile > (now === 5 ? 0.35 : 0.5) ? 5 : 0;
}
export function pickEye(now, shut, gaze) {
  if (shut > (now === 2 ? 0.5 : 0.62)) return 2;
  if (shut > (now === 1 || now === 2 ? 0.2 : 0.3)) return 1;
  if (gaze < (now === 3 ? -0.3 : -0.45)) return 3;
  if (gaze > (now === 4 ? 0.3 : 0.45)) return 4;
  return 0;
}
export function createFrames() {
  const make = () => ({ a: 0, b: 0, t: 1 }), m = make(), l = make(), r = make();
  const step = (f, want, dt) => { f.t = Math.min(1, f.t + dt / 0.05); if (want !== f.b && f.t >= 1) { f.a = f.b; f.b = want; f.t = 0; } return [f.a, f.b, f.t]; };
  let mood = 0;
  return (p) => { const on = (p.reaction === 'angry' || p.reaction === 'sad') && p.mix > 0.05; if (on) mood = p.reaction === 'sad' ? 1 : 0; const want = pickMouth(m.b, p.mouth, p.pucker, p.smile); return {
    uMood: [mood, on ? Math.min(1, p.mix * 1.3) : 0],
    // a snarl or a frown is a whole face, so only a properly open mouth is drawn over it
    uMouthF: step(m, on && want !== 2 && want !== 3 ? 0 : want, p.dt),
    uEyeFL: step(l, pickEye(l.b, p.blinkL, p.gazeX), p.dt), uEyeFR: step(r, pickEye(r.b, p.blinkR, p.gazeX), p.dt), uBrow: on ? 0 : p.brow,
  }; };
}
// s = position on the art in art heights (x 0..1.78, y 0..1 down)
export const FACE_GLSL = `
uniform sampler2D uEyes, uMouths, uMoods; uniform vec4 uEyeBox, uMouthBox, uMoodBox; uniform vec2 uMood; uniform vec3 uEyeFL, uEyeFR, uMouthF; uniform float uBrow;
uniform vec2 uEyeL, uEyeR, uEyeRad, uBrowRad, uMouthC, uMouthRad;
float fell(vec2 s, vec2 c, vec2 rad, float edge){ return 1.0 - smoothstep(edge, 1.0, length((s-c)/rad)); }
vec3 cell(sampler2D tex, vec2 s, vec4 box, float row){ vec2 l = clamp((s*720.0 - box.xy)/box.zw, vec2(0.006), vec2(0.994)); return texture2D(tex, vec2(l.x, (row+l.y)/6.0)).rgb; }
vec3 shown(vec3 base, sampler2D tex, vec2 s, vec4 box, vec3 f){ return mix(f.x < 0.5 ? base : cell(tex, s, box, f.x), f.y < 0.5 ? base : cell(tex, s, box, f.y), f.z); }
vec3 paintFace(vec3 c, vec2 s){
  if(uMood.y > 0.0){ vec2 l = clamp((s*720.0 - uMoodBox.xy)/uMoodBox.zw, vec2(0.004), vec2(0.996)); c = mix(c, texture2D(uMoods, vec2(l.x, (uMood.x+l.y)/2.0)).rgb, uMood.y*fell(s, (uMoodBox.xy+0.5*uMoodBox.zw)/720.0, 0.5*uMoodBox.zw/720.0, 0.72)); }
  float brow = max(fell(s, uEyeL-vec2(0.0,0.02), uBrowRad, 0.55), fell(s, uEyeR-vec2(0.0,0.02), uBrowRad, 0.55));
  c = mix(c, cell(uEyes, s, uEyeBox, 5.0), brow*clamp(uBrow, 0.0, 1.0));
  c = mix(c, shown(c, uEyes, s, uEyeBox, uEyeFL), fell(s, uEyeL, uEyeRad, 0.55));
  c = mix(c, shown(c, uEyes, s, uEyeBox, uEyeFR), fell(s, uEyeR, uEyeRad, 0.55));
  return mix(c, shown(c, uMouths, s, uMouthBox, uMouthF), fell(s, uMouthC, uMouthRad, 0.72));
}`;
