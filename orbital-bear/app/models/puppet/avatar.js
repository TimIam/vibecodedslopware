// The painted bust. One quad: the head is warped by a depth map (ears back, nose front) so a turn
// shows parallax, and eyes and mouth are whole drawn frames picked by core/faces.js.
import { context, program, image, texture, bind, quad, QUAD_VERT, BUST_GLSL, bustView, bustUniforms, bustAnchor, bustCrown, afkTexture } from '../../core/gl.js';
import { FACE, FACE_GLSL, faceConstants, loadFaces, createFrames, url } from '../../core/faces.js';

const A = FACE.size[0] / FACE.size[1], pt = (x, y) => [x * A, y];
const RIG = { uNose: pt(...FACE.nose), uNeck: pt(0.5, 0.63), uRing: pt(0.5, 0.665), uRingRad: [0.385, 0.07], uDome: pt(0.5, 0.335), uDomeR: 0.535, uEarLC: pt(0.352, 0.104), uEarRC: pt(0.646, 0.104) };
const FRAG = `
precision highp float; varying vec2 vUv; uniform sampler2D uBase; uniform float uYaw, uPitch, uRoll; uniform vec2 uNose, uNeck, uEarLC, uEarRC, uEarL, uEarR;
const float A = ${A.toFixed(6)};
${BUST_GLSL}${FACE_GLSL}
float blob(vec2 s, vec2 c, vec2 r){ vec2 d = (s-c)/r; return exp(-dot(d,d)); }
float headW(vec2 s){ return (1.0 - smoothstep(0.47, 0.63, s.y))*(1.0 - smoothstep(0.33, 0.38, abs(s.x-uNeck.x))*smoothstep(0.42, 0.50, s.y)); }
vec2 disp(vec2 s){
  float w = headW(s), c = cos(uRoll), n = sin(uRoll); vec2 r = s-uNeck, dn = s-uNose;
  vec2 rot = vec2(c*r.x - n*r.y, n*r.x + c*r.y)*(1.0+uPop);
  float depth = 0.30 + 0.22*blob(s, uNose-vec2(0.0,0.05), vec2(0.24,0.21)) + 0.30*blob(s, uNose+vec2(0.0,0.05), vec2(0.15,0.12)) + 0.20*blob(s, uNose, vec2(0.07,0.055))
    - 0.50*(blob(s, uEarLC, vec2(0.1)) + blob(s, uEarRC, vec2(0.1)));
  float squeeze = -uYaw*0.20*dn.x*abs(dn.x);
  vec2 ears = uEarL*blob(s, uEarLC, vec2(0.115)) + uEarR*blob(s, uEarRC, vec2(0.115));
  // brows: fur over the eyes rides up when raised, down and inward when he scowls
  float bl = blob(s, uEyeL-vec2(0.0,0.05), vec2(0.07,0.045)), br = blob(s, uEyeR-vec2(0.0,0.05), vec2(0.07,0.045)), dwn = max(0.0,-uBrow)*(1.0-uMood.y);
  vec2 brow = vec2(dwn*0.016*(bl-br), (-0.022*max(0.0,uBrow) + 0.024*dwn)*(bl+br));
  return w*(rot - r + vec2(uYaw*0.13*depth + squeeze, uPitch*0.095*depth) + ears + brow);
}
void main(){
  vec2 p = bodySpace(vUv, A, uYaw), s = p - disp(p); s = p - disp(s); s = p - disp(s); s = p - disp(s);
  vec2 uv = vec2(s.x/A, s.y); vec4 bear = vec4(0.0);

  if(uv.x>0.0 && uv.x<1.0 && uv.y>0.0 && uv.y<1.0){ bear = texture2D(uBase, uv); if(bear.a > 0.98) bear.rgb = paintFace(bear.rgb, s); }
  gl_FragColor = helmet(p, bear);
}`;

export async function create(canvas) {
  const gl = context(canvas), prog = program(gl, QUAD_VERT, FRAG), draw = quad(gl, prog), frames = createFrames();
  const [base, [eyes, mouths, moods]] = await Promise.all([image(url('bust.webp')).then((i) => texture(gl, i)), loadFaces(gl)]);
  prog.use(); prog.set({ ...faceConstants, ...RIG }); ['uBase', 'uEyes', 'uMouths', 'uAfkTex', 'uMoods'].forEach((n, i) => prog.sampler(n, i));
  [base, eyes, mouths, afkTexture(gl), moods].forEach((t, i) => bind(gl, i, t));
  return {
    render(p, w, h) {
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      const k = 1 - 0.35 * Math.max(p.helmet, p.afk); // the glass leaves his ears less room
      prog.set({ ...bustUniforms(p, bustView(p.frame, w, h)), ...frames(p), uYaw: p.yaw * k, uPitch: p.pitch * k, uRoll: p.roll * k, uEarL: [p.ears[0].x, p.ears[0].y], uEarR: [p.ears[1].x, p.ears[1].y] });
      draw();
    },
    anchor: (p, w, h) => bustAnchor(p, bustView(p.frame, w, h), A, [0.5, 0.32], 0.36),
    crown: (p, w, h) => bustCrown(p, w, h, { A, neck: RIG.uNeck, seat: pt(0.5, 0.085), half: 0.17, depth: [0.045, 0.03], dome: RIG.uDome, domeR: RIG.uDomeR, k: 1 - 0.35 * Math.max(p.helmet, p.afk) }),
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
